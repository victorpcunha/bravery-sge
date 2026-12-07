# Contracts: Plano de Ensino — Fluxo de Acesso e Organização das Telas

**Feature**: `specs/048-plano-ensino-fluxo-telas/spec.md`

**Date**: 2026-12-07

**Tipo de contrato**: Server Action ajustada + contrato de navegação entre telas (abas internas) + contrato de UI (componentes oficiais). Não há API Route.

## 1. Server Action ajustada

### 1.1 `getTurmaEtapaEnsino` (`src/lib/actions/plano-ensino.ts`)

Usada pelo cadastro para resolver o contexto exibido (turma) e a etapa no salvamento.

```ts
// ANTES
export async function getTurmaEtapaEnsino(turmaId: string): Promise<{
  etapa_id: string
}>

// DEPOIS
export async function getTurmaEtapaEnsino(turmaId: string): Promise<{
  etapa_id: string
  nome: string
}>
```

**Regras**:
- Leitura por `id` em `turmas` (`etapa_ensino_id`, `nome`); nenhuma consulta adicional.
- Sem turma encontrada: `{ etapa_id: '', nome: '' }`.
- Contrato aditivo: `etapa_id` preservado; nenhum chamador quebrado.

**Consumidores**: `src/app/(app)/gestao-pedagogica/plano-ensino/criar/page.tsx` (único).

### 1.2 Actions não alteradas

`listarPlanosEnsino`, `listarPlanosEnsino` (filtros), `listarPeriodosPlanoEnsino`, `listarPlanoAulaComQuadro`, `criarPlanoEnsino`, `excluirPlanoEnsino`, `excluirPlanoAula`, `criarPlanoAula`, `editarPlanoAula`, `getDisciplinasDiario`, `getAnosLetivosAtivos` mantêm assinatura e comportamento.

## 2. Contrato de navegação (abas internas)

Entradas de aba são identificadas por `key = pathname + search`. Focar uma entrada existente preserva estado, filtros e scroll.

### 2.1 Entrada da tela da turma

```text
pathname: /gestao-pedagogica/plano-ensino/turma/{turmaId}
search:   ?ano={anoLetivoId}                       (usuário comum)
          ?escola={schoolId}&ano={anoLetivoId}      (superadmin)
```

Origem: `abrirTurma` em `plano-ensino/page.tsx`.

### 2.2 Entrada do cadastro

```text
pathname: /gestao-pedagogica/plano-ensino/criar
search:   ?turma={turmaId}&ano={anoLetivoId}                  (usuário comum)
          ?escola={schoolId}&turma={turmaId}&ano={anoLetivoId} (superadmin)
```

**Pré-condições**:
- `turma` e `ano` obrigatórios; ausência → tela bloqueada com `EmptyState` e ação "Voltar".
- `escola` obrigatória apenas para superadmin; ausência → estado "Selecione uma escola".

**Leitura no cliente**: `useTabSearchParams()`.

### 2.3 Entrada da tela do plano

```text
pathname: /gestao-pedagogica/plano-ensino/{planoId}
search:   (vazia)
```

**Retorno ("Voltar")**:

```text
/gestao-pedagogica/plano-ensino/turma/{plano.turma_id}?ano={plano.ano_letivo_id}
# superadmin acrescenta &escola={plano.school_id}
```

**Invariante**: o retorno deve reconstruir exatamente a `key` da entrada de origem (§2.1). Não usar `router.back()`.

## 3. Contrato de UI

### 3.1 Card Plano de Ensino (tela da turma)

| Elemento | Contrato |
|---|---|
| Componente | `PageSection variant="flush"` |
| Título | `Plano de Ensino` |
| Ações | Um único `Button` "Novo plano de ensino" com ícone `Plus` (oculto apenas nos estados de seleção de escola/ano) |
| Corpo | `div p-4 sm:p-6` com exatamente um de: skeleton, empty state ou grid de cards |
| Estado vazio (filtro) | `EmptyState icon={SearchX}` + "Limpar filtros" |
| Estado vazio (sem planos) | `EmptyState icon={FileText}` sem `action` |
| Estado de carregamento | Grid de `Skeleton h-52` dentro do card |

### 3.2 Card Identificação (cadastro)

| Campo | Contrato |
|---|---|
| Ano Letivo | `Input disabled` com `aria-label="Ano letivo (fixo)"`; valor = `descricao \|\| ano` |
| Turma | `Input disabled` com `aria-label="Turma (fixa)"`; valor = `nome` |
| Apoio | Texto `text-[13px] text-muted-foreground`: turma definida na etapa anterior |
| Ação primária | `Button` "Criar Plano", desabilitado sem disciplina |

### 3.3 Pills

| Elemento | Contrato |
|---|---|
| Componente | `ClickablePill` (`aria-pressed`, ícone `Check` quando ativo) |
| Interdisciplinar | `label="Plano interdisciplinar"`, `active={isInterdisciplinar}` |
| Disciplina | `label={d.nome}` (sem sigla/subtítulo), `active={selectedDiscs.includes(id)}` |
| Container | `div className="flex flex-wrap gap-2"` |

### 3.4 Card de período (tela do plano)

| Elemento | Contrato |
|---|---|
| Componente | `PageSection variant="flush"` por período |
| Título | `Plano de Aula - {N}º Período` (hífen com espaços, dentro do card) |
| Ações | `Button` "Novo Plano de Aula" com ícone `Plus` no topo direito |
| Corpo | `div p-4 sm:p-6 space-y-3` com os cards de plano de aula existentes |
| Estado vazio | `EmptyState icon={BookOpen}` sem `action`; descrição aponta o botão do cabeçalho |
| Ações por plano de aula | Visualizar / Editar / Excluir preservadas |

### 3.5 Formulário de Plano de Aula

- Componente `src/components/plano-ensino/plano-aula-form.tsx` **não é alterado**.
- Contrato de abertura: `setEditingAula(null); setShowForm(true)` para criação e `setEditingAula(aula); setShowForm(true)` para edição.

## 4. Permissões e erros

| Situação | Comportamento |
|---|---|
| Sem permissão de leitura | Action `listarPlanosEnsino` lança erro; UI mostra toast (comportamento existente). |
| Sem permissão de escrita | `criarPlanoEnsino`/`excluirPlanoEnsino` recusam no servidor; UI mostra a mensagem do erro. |
| Superadmin sem escola | `EmptyState` "Selecione uma escola" + "Voltar". |
| Cadastro sem turma/ano | `EmptyState` "Selecione uma turma" + "Voltar". |
| Turma sem disciplinas | Texto informativo no card Disciplinas; "Criar Plano" desabilitada. |
| Falha ao salvar | Toast de erro; permanece no cadastro com os dados preenchidos. |
| Plano inexistente | Texto "Plano não encontrado" (comportamento existente). |
