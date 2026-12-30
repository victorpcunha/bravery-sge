# Data Model: Ajustes de Campos, Colunas e Agrupamento nos Relatórios Customizados

**Feature**: `069-relatorios-ajustes-campos`  
**Date**: 2026-12-30  
**Spec**: [spec.md](./spec.md) · **Plan**: [plan.md](./plan.md)

## 1. Visão geral

Esta feature não cria tabelas novas. As mudanças de dados são:

1. Nova coluna em `relatorios_preferencias`: `exibir_coluna_agrupamento BOOLEAN NOT NULL DEFAULT FALSE`.
2. Colunas adicionais nas views de relatório (acrescentadas ao final, mantendo as existentes):
   - `relatorios_vw_matriculas`: `aluno_telefone_secundario`, `turma_situacao`, `subetapa_id`, `subetapa_nome`.
   - `relatorios_vw_turmas`: `turma_situacao`, `subetapas_nomes`.
   - `relatorios_vw_profissionais`: `pessoa_telefone_secundario`.
   - `relatorios_vw_responsaveis`: `subetapa_id`, `subetapa_nome`.
3. Sem remoção de colunas/tabelas/linhas; sem alteração de dados existentes.

Nenhuma view de Ocorrências, Entregas de Uniformes ou Mensalidades é alterada.

---

## 2. Alterações de schema (migration `patch_relatorios_ajustes.sql`)

### 2.1 Tabela `relatorios_preferencias`

| Coluna | Tipo | Nulo | Default | Descrição |
|---|---|---|---|---|
| `exibir_coluna_agrupamento` | `BOOLEAN` | `NOT NULL` | `FALSE` | Quando `true`, a coluna do campo de agrupamento é exibida também nas linhas de detalhe (pré-visualização/PDF). Quando `false` (padrão), aparece apenas no cabeçalho do grupo. |

- Adicionada com `ADD COLUMN IF NOT EXISTS`.
- Preferências existentes recebem `FALSE` automaticamente (equivalente ao novo padrão de ocultar a coluna no detalhe).
- `COMMENT ON COLUMN` documenta a semântica.

### 2.2 `relatorios_vw_matriculas` (linha = matrícula)

Colunas novas (append ao final):

| Coluna | Expressão SQL | Uso no catálogo |
|---|---|---|
| `aluno_telefone_secundario` | `a.telefone_secundario` (`people a`) | Campo "Telefone Secundário" (grupo Aluno) |
| `turma_situacao` | `CASE WHEN COALESCE(t.fechada, false) THEN 'fechada' ELSE 'ativa' END` | Campo enum "Situação da Turma" (grupo Turma) |
| `subetapa_id` | `m.subetapa_id` | Filtro do campo Subetapa (`colunaFiltro`) |
| `subetapa_nome` | `sb.nome` via `LEFT JOIN public.academico_subetapas sb ON sb.id = m.subetapa_id` | Exibição/ordenação/agrupamento do campo Subetapa (grupo Etapa) |

Colunas existentes mantidas: `aluno_whatsapp`, `aluno_telefone_celular`, `matricula_ativa`, `turma_ativa` etc. (não expostas para os campos removidos do catálogo).

### 2.3 `relatorios_vw_turmas` (linha = turma)

| Coluna | Expressão SQL | Uso no catálogo |
|---|---|---|
| `turma_situacao` | `CASE WHEN COALESCE(t.fechada, false) THEN 'fechada' ELSE 'ativa' END` | Campo enum "Situação da Turma" (substitui `turma_ativa`/`turma_fechada`) |
| `subetapas_nomes` | `(SELECT string_agg(sb.nome, ', ' ORDER BY sb.nome) FROM public.academico_subetapas sb WHERE sb.id = ANY(COALESCE(t.multietapa_subetapas_ids, '{}'::uuid[])))` | Campo texto "Subetapas" (grupo Etapa) |

- `turmas.multietapa_subetapas_ids` é `UUID[]` (migration `patch_turmas_subetapas.sql`); contém as Subetapas selecionadas tanto em etapa única quanto em multietapa (spec 068).
- `subetapas_nomes` retorna `NULL` quando não há subetapas; formatação exibe `—`.

### 2.4 `relatorios_vw_profissionais` (linha = vínculo profissional)

| Coluna | Expressão SQL | Uso no catálogo |
|---|---|---|
| `pessoa_telefone_secundario` | `p.telefone_secundario` (`people p`) | Campo "Telefone Secundário" (grupo Pessoa) |

- `pessoa_whatsapp` existente é mantido no catálogo.
- `pessoa_telefone_celular` e `pessoa_telefone_fixo` permanecem na view, mas não no catálogo de Profissionais.

### 2.5 `relatorios_vw_responsaveis` (linha = vínculo responsável × aluno)

Subquery `LATERAL mr` passa a selecionar também `m.subetapa_id`. Novas colunas append:

| Coluna | Expressão SQL | Uso no catálogo |
|---|---|---|
| `subetapa_id` | `mr.subetapa_id` | Filtro do campo Subetapa |
| `subetapa_nome` | `sbr.nome` via `LEFT JOIN public.academico_subetapas sbr ON sbr.id = mr.subetapa_id` | Exibição/ordenação/agrupamento do campo Subetapa (grupo Etapa) |

### 2.6 Permissões/invariantes das views

- `ALTER VIEW ... SET (security_invoker = true);`
- `REVOKE ALL ON TABLE ... FROM anon, authenticated;`
- `GRANT SELECT ON TABLE ... TO service_role;`
- `CREATE OR REPLACE VIEW` idempotente; nenhuma coluna existente é removida/reordenada.

---

## 3. Configuração de relatório (domínio)

```ts
type ConfigRelatorio = {
  entidade: string
  filtros: FiltroRelatorio[]
  colunas: string[]                 // IDs de campos selecionados, na ordem escolhida
  ordenacao: { campo: string; direcao: 'asc' | 'desc' } | null
  agrupamento: string | null        // ID de campo agrupável (não precisa estar em colunas)
  exibirColunaAgrupamento: boolean  // default false
}
```

### Regras de validação (`validarConfigRelatorio`)

| Regra | Antes | Agora |
|---|---|---|
| `entidade` existe/coincide | obrigatório | mantido |
| `colunas` não vazia | obrigatório | mantido |
| `colunas` sem duplicatas e todos os IDs existem no catálogo | obrigatório | mantido |
| `ordenacao` | campo deve existir em `colunas` e ser ordenável | mantido |
| `agrupamento` | campo deve existir **em `colunas`** e ser agrupável | campo deve existir no catálogo da entidade e `agrupar === true`; **não exige** estar em `colunas` |
| filtros | separados em aplicáveis/ignorados; completos ao salvar preferência | mantido |

### Regras de exibição

| Situação | `preview.colunas` (visíveis) | Linhas de detalhe | Cabeçalho do grupo |
|---|---|---|---|
| Sem agrupamento | todas as `colunas` | todas as colunas | não há |
| Agrupamento ativo, `exibirColunaAgrupamento = false` | `colunas` sem o campo de agrupamento | apenas colunas visíveis; valor do grupo ainda presente em `linha[campoGrupo]` (não renderizado) | valor do grupo + contagem |
| Agrupamento ativo, `exibirColunaAgrupamento = true` | todas as `colunas` (campo do grupo incluído se selecionado) | todas as colunas selecionadas | valor do grupo + contagem |
| Agrupamento ativo, `false`, e nenhuma coluna visível restante | `[]` | nenhuma linha de detalhe | resumo por grupo (tabela sem cabeçalho/linhas de detalhe) |

- Contagem de grupo (`contagensGrupo`) continua calculada sobre todos os registros filtrados do grupo (teto de 10.000 linhas existente), independentemente da coluna estar visível.
- Ordenação do servidor: primeiro pelo campo de agrupamento, depois pela ordenação configurada (dentro de cada grupo) — comportamento atual mantido.

---

## 4. Catálogo de campos por entidade (estado final)

### 4.1 Alunos Matriculados (`alunos_matriculados`)

| Grupo | Campo (id) | Rótulo | Situação | Observação |
|---|---|---|---|---|
| Aluno | `aluno` | Aluno | mantido | referência |
| Aluno | `aluno_whatsapp` | WhatsApp | mantido | `a.whatsapp` |
| Aluno | `aluno_telefone_secundario` | Telefone Secundário | **novo** (substitui `aluno_telefone_celular`) | `a.telefone_secundario` |
| Matrícula | `matricula_situacao` | Situação da Matrícula | mantido | enum |
| Matrícula | `matricula_ativa` | Matrícula Ativa | **removido** | redundante com Situação |
| Matrícula | demais campos (`matricula_data`, `matricula_data_saida`, `matricula_forma_ingresso`, `matricula_codigo_inep`, `matricula_codigo`, `matricula_numero_chamada`) | — | mantidos | — |
| Turma | `turma` | Turma | mantido | referência |
| Turma | `turma_situacao` | Situação da Turma | **novo** (substitui `turma_ativa`) | valores `ativa`/`fechada` |
| Turma | `turma_codigo_inep`, `turma_turnos` | — | mantidos | `turma_turnos` com formatação corrigida |
| Etapa | `etapa` | Etapa | mantido | referência |
| Etapa | `subetapa` | Subetapa | **novo** | referência dinâmica `subetapas`; `coluna=subetapa_nome`, `colunaFiltro=subetapa_id`; depende de `ano_letivo` e `etapa` |
| Outros grupos | Ano Letivo, Escola | — | mantidos | — |

### 4.2 Turmas (`turmas`)

| Grupo | Campo (id) | Rótulo | Situação |
|---|---|---|---|
| Turma | `turma_ativa` | Turma Ativa | **removido** |
| Turma | `turma_fechada` | Turma Fechada | **removido** |
| Turma | `turma_situacao` | Situação da Turma | **novo** enum `ativa`/`fechada` |
| Etapa | `subetapas_nomes` | Subetapas | **novo** texto agregado |
| Turma | `turma_dias_funcionamento` | Dias de Funcionamento | mantido; formato `dias_funcionamento` (nomes canônicos) |
| Turma | `turma_turnos` | Turnos | mantido; formatação de objetos corrigida |
| Demais | nome, código INEP, capacidade, tipos, data cadastro, ano letivo, etapa, escola, profissionais | — | mantidos |

### 4.3 Profissionais (`profissionais`)

| Grupo | Campo (id) | Rótulo | Situação |
|---|---|---|---|
| Pessoa | `pessoa_whatsapp` | WhatsApp | mantido |
| Pessoa | `pessoa_telefone_secundario` | Telefone Secundário | **novo** (`p.telefone_secundario`) |
| Pessoa | `pessoa_telefone_celular` | Telefone Celular | **removido do catálogo** |
| Pessoa | `pessoa_telefone_fixo` | Telefone Fixo | **removido do catálogo** |
| Demais | nome, CPF, nascimento, sexo, e-mail, vínculo, função, escola | — | mantidos |

### 4.4 Responsáveis (`responsaveis`)

| Grupo | Campo (id) | Rótulo | Situação |
|---|---|---|---|
| Responsável | `responsavel_whatsapp`, `responsavel_telefone_celular`, `responsavel_telefone_fixo` | WhatsApp, Telefone Celular, Telefone Fixo do Responsável | mantidos |
| Etapa | `subetapa` | Subetapa | **novo** (mesma definição de Matrículas, via matrícula de referência) |
| Demais | responsável, financeiro, vínculo, aluno, turma, ano letivo, etapa, escola | — | mantidos |

### 4.5 Ocorrências (`ocorrencias`)

| Campo | Rótulo/valores | Situação |
|---|---|---|
| `ocorrencia_tipo` | Positiva (`positiva`) / Negativa (`negativa`) | mantido; nenhum valor/label `disciplinar`/`pedagogica` |
| Demais | título, data, detalhes, apresentar portal, aluno, CPF, profissionais, registrado por, turma, escola | mantidos |

### 4.6 Entregas de Uniformes e Mensalidades

- Sem alteração de campos/labels funcionais nesta feature; sem campos de "ativo" redundantes. Views e catálogos permanecem como na spec 060.

---

## 5. Fonte dinâmica `subetapas`

```ts
type FonteOpcoesDinamica =
  | 'anos_letivos' | 'turmas' | 'alunos' | 'etapas'
  | 'funcoes' | 'responsaveis' | 'profissionais_nomes'
  | 'subetapas' // novo
```

**Contrato de opções** (`consultarOpcoesFiltro`):

1. Resolver `aplicaveis` via `separarFiltrosAplicaveis(filtros, camposPublicos)`.
2. Carregar `academico_etapas_ensino` (`id, ano_letivo_id`) com `.eq('school_id', schoolId)`.
3. Aplicar dependências:
   - `ano_letivo`: `valoresPorFiltroDeDependencia(aplicaveis, 'ano_letivo')` → incluir/excluir por `ano_letivo_id`;
   - `etapa`: `valoresPorFiltroDeDependencia(aplicaveis, 'etapa')` → incluir/excluir por `id` da etapa (os valores do filtro `etapa` são UUIDs da etapa).
4. Se não houver etapas permitidas, retornar `[]`.
5. Buscar `academico_subetapas` (`id, nome, etapa_ensino_id`) com `.in('etapa_ensino_id', idsPermitidos)`.
6. Ordenar/filtrar/buscar via `ordenarEfiltrarOpcoes` (reaproveitado; prioriza valores já selecionados).
7. `buscarOpcoesPorIds('subetapas', schoolId, ids)`: buscar subetapas por IDs e validar que `etapa_ensino_id` pertence a uma etapa da escola; retornar `{ valor: id, rotulo: nome }`.

---

## 6. Formatação de valores

| Formato | Entrada | Saída |
|---|---|---|
| `turnos` | JSONB array de objetos `{turno, horario_inicial, horario_final}` ou array de strings | Nomes capitalizados separados por vírgula (ex.: `Manhã, Tarde`); vazio → `—`; nunca `[object Object]` |
| `dias_funcionamento` | JSONB array de rótulos (`"Segunda-feira"`) ou chaves (`"segunda"`) ou valores legados reconhecidos | Rótulos canônicos na ordem de `DIAS_HORARIO` (Domingo … Sábado); não reconhecidos preservados; vazio → `—` |
| `enum` `turma_situacao` | `'ativa'` / `'fechada'` | `Ativa` / `Fechada` |
| `enum` `tipo_ocorrencia` | `'positiva'` / `'negativa'` | `Positiva` / `Negativa` |

---

## 7. Compatibilidade de preferências antigas

Módulo puro `src/lib/relatorios/compatibilidade.ts`:

```ts
type AliasCampos = Record<string, string | null> // null = descartar
const ALIASES_POR_ENTIDADE: Record<string, AliasCampos> = {
  alunos_matriculados: {
    aluno_telefone_celular: 'aluno_telefone_secundario',
    turma_ativa: 'turma_situacao',
    matricula_ativa: null,
  },
  turmas: {
    turma_ativa: 'turma_situacao',
    turma_fechada: 'turma_situacao',
  },
  profissionais: {
    pessoa_telefone_celular: 'pessoa_telefone_secundario',
    pessoa_telefone_fixo: null,
  },
}
```

Algoritmo `sanitizarConfigRelatorio(entidadeId, config)`:

1. Obter entidade/campos via `getEntidadeCatalogo`; se entidade inexistente, retornar `configInicial()`? (manter `entidade` e campos vazios com flag default para não quebrar DTO; ver contrato).
2. `mapearCampo(id)` = alias (se string) ou `id`; se alias `null` ou campo não existe no catálogo → descartar.
3. `filtros`: mapear `filtro.campo`; descartar os que apontam para campo inexistente/descartado; preservar demais propriedades.
4. `colunas`: mapear + filtrar existentes + deduplicar preservando a primeira ocorrência na ordem original.
5. `ordenacao`: mapear `campo`; se inválido, não existe no catálogo, não está em `colunas` ou campo não é ordenável → `null`; senão manter `{ campo, direcao }`.
6. `agrupamento`: mapear; se inválido, não existe no catálogo ou campo não é agrupável → `null`; senão manter.
7. `exibirColunaAgrupamento`: `config.exibirColunaAgrupamento === true` (default `false` para preferências antigas).
8. Retornar `{ entidade, filtros, colunas, ordenacao, agrupamento, exibirColunaAgrupamento }`.

Garantias:
- Preferência antiga com `aluno_telefone_celular` vira `aluno_telefone_secundario`;
- `matricula_ativa` e `pessoa_telefone_fixo` somem silenciosamente;
- Duplicidade criada por alias (ex.: `turma_ativa` + `turma_fechada` → `turma_situacao`) é deduplicada;
- Ordenação/agrupamento vinculados a campo removido são limpos;
- Nenhum erro de validação ao abrir/editar preferência legada.

---

## 8. Entidades de domínio (visão de negócio)

- **Configuração de relatório**: entidade, filtros, colunas ordenadas, ordenação, agrupamento e flag de exibição da coluna do grupo.
- **Preferência de relatório da escola**: persistência nomeada da configuração, com autores/datas e auditoria (tabela `relatorios_preferencias`).
- **Situação da Turma**: `ativa` (turma não fechada) ou `fechada` (turma fechada via Fechamento de Turma). Único estado de negócio visível.
- **Subetapa**: registro de `academico_subetapas` pertencente a uma Etapa da escola; associada à matrícula (`academico_matriculas.subetapa_id`) e/ou à composição da turma (`turmas.multietapa_subetapas_ids`).
- **Coluna exibida**: coluna selecionada que será mostrada no detalhe; difere de `colunas` selecionadas apenas quando o campo do agrupamento está oculto no detalhe.
- **Grupo**: conjunto de linhas com mesmo valor formatado do campo de agrupamento, com cabeçalho e contagem.
