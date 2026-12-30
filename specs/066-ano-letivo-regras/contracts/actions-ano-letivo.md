# Contract: Módulo Neutro, RPCs e Server Actions — Ano Letivo

**Feature**: `specs/066-ano-letivo-regras`  
**Date**: 2026-12-30  
**Refs**: [spec.md](../spec.md) · [data-model.md](../data-model.md) · [research.md](../research.md)

## 1. Módulo neutro `src/lib/ano-letivo-regras.ts`

Arquivo **sem `'use server'`** e sem acesso a banco; importável por cliente, server e Node.

### 1.1 Tipos

```ts
export type SituacaoAnoLetivo = 'ativo' | 'planejamento' | 'encerrado'
export type AnoLetivoResumo = { id: string; descricao: string; status: SituacaoAnoLetivo }
export type TurmaAbertaResumo = { id: string; nome: string }

export type ResultadoCriacaoAno =
  | { ok: true }
  | { ok: false; codigo: 'status_invalido' | 'dados_invalidos' | 'ano_ativo_existente' | 'ano_planejamento_existente'; mensagem: string; anoAtivo?: AnoLetivoResumo; anoPlanejamento?: AnoLetivoResumo }

export type ResultadoAtivacaoAno =
  | { ok: true }
  | { ok: false; codigo: 'ano_nao_encontrado' | 'status_invalido' | 'ano_ativo_existente'; mensagem: string; anosAtivos: AnoLetivoResumo[] }

export type ResultadoEncerramentoAno =
  | { ok: true }
  | { ok: false; codigo: 'ano_nao_encontrado' | 'ano_nao_ativo' | 'turmas_abertas'; mensagem: string; turmasAbertas: TurmaAbertaResumo[] }
```

### 1.2 Funções exportadas (puras e determinísticas)

| Função | Entrada | Saída / comportamento |
|--------|---------|-----------------------|
| `rotuloSituacaoAnoLetivo(status)` | `SituacaoAnoLetivo \| string` | `Ativo` / `Em planejamento` / `Encerrado` (fallback seguro para valor desconhecido) |
| `listarAnosAtivos(anos)` | `AnoLetivoResumo[]` | Anos com `status === 'ativo'` |
| `outroAnoAtivo(anos, ignorarId?)` | `anos`, id opcional | Primeiro ano ativo com `id !== ignorarId` (ou `null`) |
| `detectarAnosAtivosDuplicados(anos)` | `anos` | Lista de ativos quando `length > 1`; senão `[]` |
| `temAnoPlanejamento(anos)` | `anos` | `boolean` |
| `opcoesSituacaoCriacao(anos)` | `anos` | `['planejamento']` se há ativo; `['planejamento','ativo']` caso contrário |
| `validarCriacaoAnoLetivo({ status, anos })` | status e anos atuais | Resultado com código/mensagem canônica; bloqueia `ativo` com ativo existente e `planejamento` com planejamento existente; `status` fora de `ativo|planejamento` → `status_invalido` |
| `validarAtivacaoAnoLetivo({ ano, anos })` | ano alvo + anos | Exige status `planejamento`; bloqueia se houver qualquer outro ativo; mensagem específica para 1 ativo ou 2+ (legado); retorna `anosAtivos` |
| `analisarEncerramentoAnoLetivo({ ano, turmas })` | ano + `{ id, nome, fechada }[]` | Exige `status === 'ativo'`; abertas = `fechada !== true`, ordenadas por `nome` (`pt-BR`); se houver abertas → `turmas_abertas` + lista; senão `ok: true` |
| `mensagemTurmasAbertas(quantidade)` | número | `Ainda existem {n} turma(s) aberta(s) no ano letivo. Feche todas as turmas antes de encerrar o ano letivo.` |
| `mensagemAnosAtivosDuplicados(ativos)` | ativos | Mensagem de inconsistência legada com quantidade + descrições + próximo passo |
| `mensagemResultadoAnoLetivo(resultado, contexto?)` | código/dados | Mapeia códigos das RPC/ações para as mensagens canônicas da seção 5 do [data-model.md](../data-model.md) |

**Garantias**:
- Sem effects colaterais, sem `Date.now()`/data corrente (regra não depende de data).
- Ordenação determinística de listas nas mensagens (por `nome` para turmas; por `descricao` para anos ativos, conforme convenção do módulo).
- Nenhuma importação de Supabase/Next; utilizável em smoke Node (TypeScript transpilado/`tsx`).

## 2. RPCs (migration `supabase-migrations/patch_ano_letivo_regras.sql`)

Funções `LANGUAGE plpgsql`, retorno `JSONB`, `GRANT EXECUTE ... TO service_role`; lock por escola com `pg_advisory_xact_lock(hashtext('academico_ano_letivo:' || v_school_id::text))`.

| RPC | Parâmetros | Sucesso | Falhas (código + dados) |
|-----|-----------|---------|--------------------------|
| `academico_ano_letivo_criar` | `p_school_id UUID`, `p_descricao TEXT`, `p_data_inicio DATE`, `p_data_termino DATE`, `p_status TEXT` | `{ ok: true, ano }` | `status_invalido`; `dados_invalidos`; `ano_ativo_existente` + `anos_ativos[]`; `ano_planejamento_existente` + `ano_planejamento` |
| `academico_ano_letivo_ativar` | `p_id UUID` | `{ ok: true, anterior, ano }` | `ano_nao_encontrado`; `status_invalido` (+ `status_atual`); `ano_ativo_existente` + `anos_ativos[]` |
| `academico_ano_letivo_encerrar` | `p_id UUID` | `{ ok: true, anterior, ano }` | `ano_nao_encontrado`; `ano_nao_ativo` (+ `status_atual`); `turmas_abertas` + `turmas_abertas[]` (`{ id, nome }` ordenado por `nome`) |

**Invariantes do banco**:
- Nenhuma alteração de schema/tabela/coluna; nenhum índice único parcial (compatível com duplicados legados).
- `academico_ano_letivo_criar` nunca cria segundo `ativo` nem segundo `planejamento` na mesma escola.
- `academico_ano_letivo_ativar` nunca resulta em dois `ativo` na mesma escola.
- `academico_ano_letivo_encerrar` nunca altera `status` se houver turma com `COALESCE(fechada, false) = false`.
- Operações de escolas diferentes não se bloqueiam mutuamente (lock por `school_id`).
- Funções idempotentes na instalação (`CREATE OR REPLACE FUNCTION`).

## 3. Server Actions (`src/lib/actions/calendarios.ts`)

Todas exigem `exigirSessaoInterna({ tocarPresenca: false })`; `pessoaId` continua opcional na assinatura (UI passa `useAuth().pessoaId`) e é usado na auditoria/escopo. Escopo de escola validado com `validarEscolaDaPessoa(pessoaId, schoolId)` nas mutações e na leitura nova de pendências (não altera permissões existentes).

### 3.1 `createAnoLetivo(ano: Partial<AnoLetivo>, pessoaId?: string | null): Promise<AnoLetivo>`

- Pré-condições: `ano.school_id` presente; `descricao` não vazia; `data_inicio`/`data_termino` válidas com término ≥ início; `status` em `'ativo' | 'planejamento'` (default `'planejamento'` se omitido? contrato exige status explícito na criação; UI sempre envia).
- Chama `academico_ano_letivo_criar`; em sucesso registra auditoria `criar` (módulo `Estrutura Acadêmica — Anos Letivos`, entidade `academico_anos_letivos`, `dados_novos = ano`) e retorna `AnoLetivo`.
- Em bloqueio (`ok: false`): lança `Error` com mensagem canônica, sem auditoria e sem gravar.
- **Nunca** altera silenciosamente o status escolhido.

### 3.2 `ativarAnoLetivo(id: string, pessoaId?: string | null): Promise<AnoLetivo>` **(nova)**

- Busca o ano para escopo/auditoria (`id, school_id`); inexistente → `Error('Ano letivo não encontrado.')`.
- `validarEscolaDaPessoa(pessoaId, school_id)`.
- Chama `academico_ano_letivo_ativar`; falha → lança `Error` canônico sem auditoria; sucesso → auditoria `editar` (anterior/novo do retorno da RPC) e retorna `ano`.

### 3.3 `getPendenciasEncerramentoAnoLetivo(id: string, pessoaId?: string | null)` **(nova)**

```ts
export type ResultadoPendenciasEncerramento =
  | { ok: true; ano: AnoLetivoResumo }
  | { ok: false; codigo: 'ano_nao_encontrado' | 'ano_nao_ativo' | 'turmas_abertas'; mensagem: string; ano?: AnoLetivoResumo; turmasAbertas: TurmaAbertaResumo[] }
```

- Somente leitura; carrega ano e turmas do ano; valida escopo quando `pessoaId` informado; usa `analisarEncerramentoAnoLetivo`; não grava dados nem auditoria.

### 3.4 `encerrarAnoLetivo(id: string, pessoaId?: string | null)` **(contrato alterado)**

```ts
export type ResultadoEncerramentoAnoLetivo =
  | { ok: true; ano: AnoLetivo }
  | { ok: false; codigo: 'ano_nao_encontrado' | 'ano_nao_ativo'; mensagem: string }
  | { ok: false; codigo: 'turmas_abertas'; mensagem: string; turmasAbertas: TurmaAbertaResumo[] }
```

- Busca ano para escopo; `validarEscolaDaPessoa`; chama `academico_ano_letivo_encerrar`.
- Sucesso: auditoria `editar` (anterior/novo), retorna `{ ok: true, ano }`.
- Bloqueio (`turmas_abertas`, `ano_nao_ativo`, `ano_nao_encontrado`): retorna `{ ok: false, codigo, mensagem, ... }` **sem auditoria e sem alteração**.
- Erro de infraestrutura (rede/banco): lança (UI trata como erro genérico com toast).

### 3.5 `updateAnoLetivo(id, ano, pessoaId?)` (compatibilidade e anti-bypass)

- Edições sem `status` (ou com o mesmo status atual): mantêm o comportamento atual com auditoria `editar`.
- `status === 'ativo'`: delega ao mesmo caminho de `ativarAnoLetivo` (RPC + regras); não permite segundo ativo.
- `status === 'encerrado'`: delega à validação/RPC de encerramento; se bloqueado (turmas abertas/ano não ativo), lança `Error` com mensagem canônica sem gravar.
- `status === 'planejamento'`: permitido somente a partir de `encerrado` (Reativar Ano existente) e desde que não exista outro ano em planejamento na escola; origem `ativo` → `Error` de transição inválida (`status_invalido`); já em `planejamento` → no-op/retorno atual.
- Nenhuma transição de status pode ocorrer por caminho fora dessas validações.

### 3.6 Ações preservadas

`getAnosLetivos`, `getAnoLetivo`, `deleteAnoLetivo`, `getCalendarios`, `createCalendario`, `updateCalendario`, `deleteCalendario`, `getEventos`, `createEvento`, `updateEvento`, `deleteEvento` mantêm assinatura/retorno/comportamento atuais.

## 4. Auditoria

- Módulo: `Estrutura Acadêmica — Anos Letivos`; entidade: `academico_anos_letivos`; `registro_nome` derivado por `nomearRegistro` (usa `descricao`).
- Operações concluídas: `criar` → `dados_novos = ano`; `editar` (ativar/encerrar/reativar) → `dados_anteriores`/`dados_novos` reais, diff de `status` registrado automaticamente.
- Bloqueios e leituras (`getPendencias...`) não geram auditoria nem alteram dados.
- Falha de auditoria continua best-effort (não bloqueia a operação concluída), como no restante do sistema.

## 5. Permissões e isolamento

- Nenhum recurso de permissão novo; a tela continua condicionada a `gestao-academica.estrutura-academica.calendarios` (`visualizar`) no cliente.
- Ações continuam exigindo sessão interna válida (`exigirSessaoInterna`).
- Mutação/leitura nova validam `validarEscolaDaPessoa(pessoaId, school_id)` (superadmin livre; usuário comum apenas a própria escola).
- Unicidade de ativo e regra de encerramento são por `school_id`; operações em uma escola não afetam outra.

## 6. Erros e mapeamento

- Ação de criação/ativação: lança `Error` com o texto canônico (UI captura `error.message` e mostra `toast.error`).
- Encerramento: retorno discriminado para bloqueios de negócio; a UI renderiza o diálogo com `turmasAbertas` quando `codigo === 'turmas_abertas'`.
- `getPendencias...`: retorno discriminado para a pré-checagem da UI.
- Nenhuma mensagem de erro expõe stack/SQL/detalhes de autenticação.
