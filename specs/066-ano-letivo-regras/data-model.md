# Data Model: Regras de Situação e Encerramento do Ano Letivo

**Feature**: `specs/066-ano-letivo-regras`  
**Date**: 2026-12-30  
**Refs**: [spec.md](./spec.md) · [plan.md](./plan.md) · [research.md](./research.md)

> Sem alteração estrutural de tabelas. Este documento descreve as entidades existentes usadas pelas regras, invariantes, transições, retornos das funções SQL (RPC) e mensagens canônicas.

## 1. Entidades existentes

### 1.1 `academico_anos_letivos` (Ano Letivo)

| Campo | Tipo | Regra de uso nesta feature |
|-------|------|----------------------------|
| `id` | UUID PK | Identificador do ano letivo |
| `school_id` | UUID FK `schools` | Escola do ano letivo; unicidade de ativo e lock são por escola |
| `descricao` | VARCHAR(50) NOT NULL | Nome exibido (ex.: `2026`), usado nas mensagens |
| `data_inicio` | DATE NOT NULL | Informativa para a situação; validação de criação mantém `data_termino >= data_inicio` |
| `data_termino` | DATE NOT NULL | **Apenas informativa**: a passagem da data não altera `status`; não impede encerramento manual |
| `status` | VARCHAR(20) NOT NULL DEFAULT `'planejamento'` | CHECK `IN ('ativo','planejamento','encerrado')` |

**Invariantes de negócio**:
- Após a correção, no máximo **1** ano `ativo` por `school_id`.
- No máximo **1** ano `planejamento` por `school_id` (regra existente de criação preservada e validada no servidor).
- Dados legados podem ter **2+** anos `ativo` na mesma escola; o sistema **não corrige automaticamente**: sinaliza na tela, bloqueia novas ativações/criações como `ativo` enquanto houver ativo e permite encerrar os ativos excedentes conforme a regra de turmas.
- `status` só muda por ação explícita (criar, ativar, encerrar, reativar); nunca por data, rotina, trigger ou carregamento de tela.

### 1.2 `turmas` (Turma — recorte para encerramento)

| Campo | Tipo | Regra de uso nesta feature |
|-------|------|----------------------------|
| `id` | UUID PK | Identificador usado na lista de turmas abertas |
| `school_id` | UUID FK | Isolamento por escola |
| `ano_letivo_id` | UUID FK `academico_anos_letivos` | Vínculo da turma ao ano letivo |
| `nome` | VARCHAR(200) NOT NULL | Nome exibido no alerta de bloqueio |
| `fechada` | BOOLEAN NOT NULL DEFAULT false | `true` = turma fechada (Fechamento de Turma); `false` = **aberta** |
| `ativo` | BOOLEAN NOT NULL DEFAULT true | Não altera a classificação aberta/fechada; turma inativa não fechada continua aberta para fins de encerramento |

**Definição de turma aberta**: `turma.ano_letivo_id = ano.id AND COALESCE(turma.fechada, false) = false`. Não são consideradas turmas inexistentes/excluídas. Ano sem turmas tem conjunto de turmas abertas vazio → encerramento permitido.

## 2. Transições de situação

| Operação | De | Para | Pré-condições | Bloqueio (código) |
|----------|----|------|---------------|-------------------|
| Criar (planejamento) | — | `planejamento` | Nenhum ano `planejamento` na escola; status escolhido `planejamento` | `status_invalido`, `ano_planejamento_existente`, `dados_invalidos` |
| Criar (ativo) | — | `ativo` | Nenhum ano `ativo` na escola; status escolhido `ativo` | `status_invalido`, `ano_ativo_existente`, `dados_invalidos` |
| Ativar | `planejamento` | `ativo` | Nenhum outro ano `ativo` na escola | `ano_nao_encontrado`, `status_invalido` (se não for planejamento), `ano_ativo_existente` (retorna `anos_ativos`) |
| Encerrar | `ativo` | `encerrado` | Nenhuma turma aberta no ano (`fechada = false`) | `ano_nao_encontrado`, `ano_nao_ativo`, `turmas_abertas` (retorna `turmas_abertas[]`) |
| Reativar (existente) | `encerrado` | `planejamento` | Nenhum outro ano `planejamento` (regra existente); não afeta unicidade de ativo | `status_invalido` (se origem `ativo`), `ano_planejamento_existente` |
| Qualquer | — | — | Passagem da data de término não dispara transição | — |

**Transições não permitidas** (via `updateAnoLetivo`): `ativo → planejamento` (código `status_invalido`); `ativo → encerrado` só pelos caminhos validados (RPC de encerramento); `planejamento → encerrado` (código `ano_nao_ativo` / `status_invalido` no encerramento).

## 3. RPCs transacionais (migration `patch_ano_letivo_regras.sql`)

Todas as funções: `LANGUAGE plpgsql`, retorno `JSONB`, serializadas por `pg_advisory_xact_lock(hashtext('academico_ano_letivo:' || v_school_id::text))`, `GRANT EXECUTE ... TO service_role`. Textos de mensagem não ficam no SQL (o TS mapeia `codigo` + dados para mensagem canônica).

### 3.1 `academico_ano_letivo_criar(p_school_id UUID, p_descricao TEXT, p_data_inicio DATE, p_data_termino DATE, p_status TEXT) RETURNS JSONB`

- Valida `p_status IN ('ativo','planejamento')`; senão `{ ok: false, codigo: 'status_invalido' }`.
- Valida `p_descricao` não vazia, datas não nulas e `data_termino >= data_inicio`; senão `{ ok: false, codigo: 'dados_invalidos' }`.
- Lock por `p_school_id`.
- Se `p_status = 'ativo'` e existir ativo na escola:
  ```json
  { "ok": false, "codigo": "ano_ativo_existente", "anos_ativos": [{ "id": "...", "descricao": "2026" }] }
  ```
- Se `p_status = 'planejamento'` e existir planejamento na escola:
  ```json
  { "ok": false, "codigo": "ano_planejamento_existente", "ano_planejamento": { "id": "...", "descricao": "2027" } }
  ```
- Caso contrário, insere (`school_id`, `descricao`, `data_inicio`, `data_termino`, `status = p_status`) e retorna:
  ```json
  { "ok": true, "ano": { "...linha completa de academico_anos_letivos..." } }
  ```

### 3.2 `academico_ano_letivo_ativar(p_id UUID) RETURNS JSONB`

- Busca o ano; inexistente → `{ ok: false, codigo: 'ano_nao_encontrado' }`.
- Lock pelo `school_id` do ano; relê o ano para dentro da transação.
- Se status atual ≠ `planejamento` → `{ ok: false, codigo: 'status_invalido', status_atual: 'ativo' | 'encerrado' }`.
- Se existir outro ano ativo na mesma escola (`id <> p_id`, `status = 'ativo'`):
  ```json
  { "ok": false, "codigo": "ano_ativo_existente", "anos_ativos": [{ "id": "...", "descricao": "2026" }] }
  ```
- Senão atualiza `status = 'ativo'` e retorna:
  ```json
  { "ok": true, "anterior": { "...snapshot antes..." }, "ano": { "...linha atualizada..." } }
  ```

### 3.3 `academico_ano_letivo_encerrar(p_id UUID) RETURNS JSONB`

- Busca o ano; inexistente → `{ ok: false, codigo: 'ano_nao_encontrado' }`.
- Lock pelo `school_id`; relê o ano.
- Se status atual ≠ `ativo` → `{ ok: false, codigo: 'ano_nao_ativo', status_atual: '...' }`.
- Consulta turmas do ano: `SELECT id, nome FROM turmas WHERE ano_letivo_id = p_id AND COALESCE(fechada, false) = false ORDER BY nome`.
- Se existir ao menos uma:
  ```json
  { "ok": false, "codigo": "turmas_abertas", "turmas_abertas": [{ "id": "...", "nome": "1º Ano A" }, { "id": "...", "nome": "2º Ano B" }] }
  ```
- Senão atualiza `status = 'encerrado'` e retorna:
  ```json
  { "ok": true, "anterior": { "...snapshot antes..." }, "ano": { "...linha atualizada..." } }
  ```

## 4. Módulo neutro `src/lib/ano-letivo-regras.ts`

Tipos e helpers puros (sem `'use server'`/Supabase):

- `SituacaoAnoLetivo = 'ativo' | 'planejamento' | 'encerrado'`
- `AnoLetivoResumo = { id: string; descricao: string; status: SituacaoAnoLetivo }` (campos extras aceitos estruturalmente)
- `TurmaAbertaResumo = { id: string; nome: string }`
- `CodigoBloqueioCriacao = 'status_invalido' | 'ano_ativo_existente' | 'ano_planejamento_existente' | 'dados_invalidos'`
- `CodigoBloqueioAtivacao = 'ano_nao_encontrado' | 'status_invalido' | 'ano_ativo_existente'`
- `CodigoBloqueioEncerramento = 'ano_nao_encontrado' | 'ano_nao_ativo' | 'turmas_abertas'`
- Helpers: `rotuloSituacaoAnoLetivo`, `listarAnosAtivos`, `outroAnoAtivo`, `detectarAnosAtivosDuplicados`, `temAnoPlanejamento`, `opcoesSituacaoCriacao`, `validarCriacaoAnoLetivo`, `validarAtivacaoAnoLetivo`, `analisarEncerramentoAnoLetivo`, `mensagemTurmasAbertas`, `mensagemAnosAtivosDuplicados`, `mensagemResultadoAnoLetivo`.

## 5. Mensagens canônicas (referência)

| Situação | Mensagem |
|----------|----------|
| Criar como ativo com ativo existente | `Já existe um ano letivo ativo ({descricao}). Só é possível criar um novo ano letivo em planejamento.` |
| Criar planejamento com planejamento existente | `Já existe um ano letivo em planejamento ({descricao}). Ative-o ou exclua-o antes de criar outro.` |
| Status inválido na criação | `Situação inválida para criação de ano letivo.` |
| Dados inválidos | `Informe descrição, data de início e data de término válidas (término não pode ser anterior ao início).` |
| Ativar com 1 ano ativo | `Já existe um ano letivo ativo ({descricao}). Encerre o ano ativo antes de ativar o novo ano.` |
| Ativar com 2+ anos ativos (legado) | `Existem {n} anos letivos ativos ({descrições}). Encerre os anos ativos excedentes antes de ativar outro ano letivo.` |
| Ativar ano não planejamento | `Somente anos letivos em planejamento podem ser ativados.` |
| Encerrar ano não ativo | `Somente um ano letivo ativo pode ser encerrado.` |
| Encerrar com turmas abertas (texto base) | `Ainda existem {n} turma(s) aberta(s) no ano letivo. Feche todas as turmas antes de encerrar o ano letivo.` (a lista de nomes é exibida em componente próprio) |
| Legado duplicado (aviso) | `Foram encontrados {n} anos letivos ativos: {descrições}. Encerre os anos letivos excedentes para manter apenas um ano ativo.` |
| Ano não encontrado | `Ano letivo não encontrado.` |

## 6. Consultas de leitura

- `getPendenciasEncerramentoAnoLetivo(id, pessoaId?)`:
  - `academico_anos_letivos`: `.select('id, school_id, descricao, status').eq('id', id).maybeSingle()`
  - `turmas`: `.select('id, nome, fechada').eq('ano_letivo_id', id).order('nome', { ascending: true })`
  - Classificação via `analisarEncerramentoAnoLetivo`.
- `getAnosLetivos(schoolId)` permanece inalterado (ordenação `descricao` desc, `select('*')`), agora consumido pela UI com helpers de detecção de duplicidade/opções de criação.

## 7. Exemplos

- Escola com `2026: ativo` e `2027: planejamento`:
  - criar novo ano → somente `planejamento`; opção `ativo` ausente; RPC `status='ativo'` → `ano_ativo_existente` com `{2026}`.
  - ativar `2027` → `ano_ativo_existente` com `{2026}`; permanece `planejamento`.
- Escola sem ativo, com `2027: planejamento`:
  - criar `2028: ativo` → permitido, persiste `ativo`.
  - ou ativar `2027` → permitido.
- Ano `2026: ativo` com turmas `1º A (fechada=false)`, `2º B (fechada=true)`:
  - encerrar → `turmas_abertas` com `[{ nome: '1º A' }]`; status permanece `ativo`.
  - após fechar `1º A` → encerrar sucesso (`encerrado`).
- Ano `2026: ativo` sem turmas → encerrar sucesso.
- Legado `2025: ativo`, `2026: ativo`: aviso de 2 ativos; ativar `2027: planejamento` bloqueado (mensagem de 2 ativos); encerrar `2025` (com todas turmas fechadas) → permitido; depois encerrar `2026` ou manter 1 ativo.
