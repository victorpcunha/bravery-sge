# Data Model: Plano de Ensino — Fluxo de Acesso e Organização das Telas

**Feature**: `specs/048-plano-ensino-fluxo-telas/spec.md`

**Date**: 2026-12-07

**Escopo**: documentação das entidades **já existentes** e do estado derivado usado pelas telas. Não há DDL, migration, coluna nova ou alteração de tipos.

## 1. Entidades persistidas (sem alteração de schema)

### 1.1 `turmas`

| Campo | Uso nesta feature |
|---|---|
| `id` | Identifica a turma selecionada na listagem e na rota da tela da turma. |
| `nome` | Nome exibido no card Identificação (contexto herdado) e na identificação da tela do plano. |
| `school_id` | Escopo do plano; base da resolução de escola do cadastro. |
| `ano_letivo_id` | Ano letivo herdado pelo cadastro. |
| `etapa_ensino_id` | Usado por `getTurmaEtapaEnsino` para preencher `etapa_id` no plano. |

### 1.2 `academico_anos_letivos`

| Campo | Uso |
|---|---|
| `id` | Parâmetro `ano` da entrada do cadastro. |
| `descricao` / `ano` | Rótulo exibido no campo bloqueado "Ano Letivo". |
| `status` | Seleção do ano ativo na listagem e na tela da turma (comportamento existente). |

### 1.3 `planos_ensino`

| Campo | Uso |
|---|---|
| `id` | Destino do redirecionamento após "Criar Plano". |
| `school_id`, `turma_id`, `ano_letivo_id`, `etapa_id`, `subetapa_id` | Contexto do plano criado (inalterado). |
| `is_interdisciplinar` | Define se a seleção aceita múltiplas disciplinas e o rótulo "Interdisciplinar" na tela do plano. |
| `created_by`, `updated_by` | Auditoria/autoria (inalterado). |

### 1.4 `planos_ensino_disciplinas`

| Campo | Uso |
|---|---|
| `plano_ensino_id` | Vínculo plano ↔ disciplina. |
| `matriz_disciplina_id` | Identifica a disciplina da turma selecionada nas pills. |

### 1.5 `academico_matriz_disciplinas` + `academico_disciplinas`

Fornece `matriz_disciplina_id` e `nome` para as pills. O campo `nome_abreviado` (sigla) **deixa de ser exibido** no cadastro, mas continua disponível no retorno da action (sem remoção de contrato).

### 1.6 `planos_aula`

| Campo | Uso |
|---|---|
| `id`, `plano_ensino_id` | Identidade e vínculo com o plano. |
| `periodos` | Define em qual card de período o plano de aula é listado. |
| `tema`, `conteudo`, `data_inicio`, `data_fim` | Conteúdo do card existente (inalterado). |
| `bncc_fields` | Contagem de habilidades exibida no card (inalterada). |

## 2. Estado derivado (somente UI)

| Estado | Origem | Regra |
|---|---|---|
| **Contexto do cadastro** | `turma` + `ano` + `escola` da entrada da aba | Obrigatório. Sem `turma`/`ano`, a criação é bloqueada. `escola` é obrigatória apenas para superadmin. |
| **Rótulo do ano** | `getAnosLetivosAtivos(schoolId)` ∩ `ano` da entrada | Exibe `descricao || ano`; fallback `—` enquanto carrega. |
| **Nome da turma** | `getTurmaEtapaEnsino(turmaId).nome` | Somente leitura; fallback `—` enquanto carrega. |
| **Disciplinas disponíveis** | `getDisciplinasDiario(turmaId, pessoaId)` | Lista de `matriz_disciplina_id` + `nome`; renderizadas como pills. |
| **Disciplinas selecionadas** | Estado local do cadastro | Vazio; 1 item no modo simples; N itens no interdisciplinar. Selecionar outra no modo simples substitui a anterior. |
| **Modo interdisciplinar** | Estado local (pill) | Ao desativar com N > 1 selecionadas, mantém apenas a primeira. |
| **Planos da turma** | `listarPlanosEnsino(schoolId, pessoaId, { anoLetivoId, turmaId, matrizDisciplinaId?, periodos? })` | Filtros da tela da turma (disciplina e períodos) inalterados. |
| **Períodos** | `listarPeriodosPlanoEnsino(turmaId)` | Lista usada nas abas e nos cards de período. |
| **Planos de aula do período** | `listarPlanoAulaComQuadro(planoId, turmaId, matrizIds, periodoAtivo, pessoaId)` | Listados dentro do card do período ativo. |
| **Estado do card Plano de Ensino** | `loading`, `planos.length`, filtros ativos | `loading` → skeleton; filtros ativos e vazio → "Nenhum plano com esses filtros"; sem filtros e vazio → "Nenhum Plano de Ensino encontrado"; caso contrário → grid. |

## 3. Regras de validação (derivadas da spec)

| ID | Regra | Onde é aplicada |
|---|---|---|
| V-01 | Listagem não oferece criação de plano | `plano-ensino/page.tsx` |
| V-02 | Ação de criação existe apenas no cabeçalho do card Plano de Ensino | `turma/[turmaId]/page.tsx` |
| V-03 | Cadastro exige `turma` e `ano` na entrada | `criar/page.tsx` |
| V-04 | Ano Letivo e Turma não são editáveis | `criar/page.tsx` |
| V-05 | "Criar Plano" exige ≥ 1 disciplina | `criar/page.tsx` (já existente) |
| V-06 | Seleção simples: 1 disciplina; interdisciplinar: N | `criar/page.tsx` (regra existente preservada) |
| V-07 | Cada período renderiza um card com título e ação no topo direito | `[id]/page.tsx` |
| V-08 | Estado vazio não duplica a ação de criação | `turma/[turmaId]/page.tsx` e `[id]/page.tsx` |
| V-09 | Retorno reconstrói a chave da entrada de origem | `criar/page.tsx` e `[id]/page.tsx` |

## 4. Transições de estado (navegação)

```text
/gestao-pedagogica/plano-ensino                     (lista de turmas, sem criação)
        │ selecionar turma (?escola?, ?ano)
        ▼
/gestao-pedagogica/plano-ensino/turma/{turmaId}      (Filtros + card Plano de Ensino)
        │ "Novo plano de ensino" (?escola?, ?ano, ?turma)
        ▼
/gestao-pedagogica/plano-ensino/criar                (contexto bloqueado + pills)
        │ "Criar Plano" (persiste e redireciona)
        ▼
/gestao-pedagogica/plano-ensino/{planoId}            (abas de período + cards "Plano de Aula - Nº Período")
        │ "Voltar"
        ▼
/gestao-pedagogica/plano-ensino/turma/{turmaId}      (mesma chave → filtros preservados)
```

## 5. Invariantes

- Nenhum plano é criado sem `turma`, `ano_letivo` e `etapa` (validação existente + contexto bloqueado).
- A turma do plano é sempre a turma de origem da navegação; o usuário não pode trocá-la no cadastro.
- A tela do plano continua exibindo o plano persistido (nada muda no snapshot de disciplinas/períodos).
- Excluir plano de aula continua isolado ao registro (`plano_aula`) e não afeta o plano de ensino.
- Nenhum dado histórico é migrado, recalculado ou removido.
