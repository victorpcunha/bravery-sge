# Implementation Plan: Plano de Ensino — Fluxo de Acesso e Organização das Telas

**Branch**: `main` | **Date**: 2026-12-07 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/048-plano-ensino-fluxo-telas/spec.md`

## Summary

Reorganizar o fluxo de acesso ao Plano de Ensino em quatro telas: a **listagem** passa a apenas selecionar a turma (sem criação de plano); a **tela da turma** mantém Filtros + card Plano de Ensino com o botão "Novo plano de ensino" no topo direito em todos os estados; o **cadastro** herda ano letivo e turma da turma de origem, bloqueia esses campos e troca checkbox/subcards por `ClickablePill`; e a **tela do plano** passa a envolver cada período em um card com título "Plano de Aula - [N]º Período" e o botão "Novo Plano de Aula" no cabeçalho.

A abordagem é exclusivamente de navegação e apresentação: **0 migrations, 0 novas dependências, 0 alterações no formulário de Plano de Aula**. O único ajuste de contrato é a action `getTurmaEtapaEnsino`, que passa a devolver também o nome da turma para o cabeçalho de contexto do cadastro.

## Technical Context

**Language/Version**: TypeScript 5 + Next.js 16.2.4 (App Router) + React 19.2.4

**Primary Dependencies**: Server Actions (`'use server'`) com `getSupabaseAdmin()`, Supabase JS, shadcn/ui (`Button`, `Input`, `Label`, `Card`, `Tabs`, `Select`), componentes oficiais (`PageContainer`, `PageHeader`, `PageSection`, `FormCard`, `FilterBar`, `EmptyState`, `ConfirmDialog`, `ClickablePill`), Tailwind v4, `lucide-react`, `sonner`, `recharts` (não usado aqui). Nenhuma biblioteca nova.

**Storage**: PostgreSQL (Supabase). Leitura existente de `planos_ensino`, `planos_ensino_disciplinas`, `planos_aula`, `turmas`, `academico_anos_letivos`, `academico_matriz_disciplinas`, `academico_disciplinas`, `turmas_disciplinas`. Nenhuma escrita nova; nenhuma alteração de schema.

**Testing**: o repo não possui runner de testes. Gates: `npx tsc --noEmit`, `npx next build`, `npx eslint` (comparar com achados pré-existentes) e o roteiro manual `quickstart.md` em 1366×768 e mobile.

**Target Platform**: Web responsiva (desktop 1366×768 como breakpoint principal; mobile com abas roláveis e botões de card no cabeçalho).

**Project Type**: Aplicação web full-stack Next.js (feature-based, Server Actions, navegação por abas internas).

**Performance Goals**:
- Nenhuma consulta nova no caminho crítico: o cadastro deixa de chamar `listarTurmasDiario` (remove uma listagem completa) e passa a resolver o nome da turma pelo `getTurmaEtapaEnsino` já chamado no salvamento.
- Nenhuma mudança no número de consultas da listagem e da tela do plano.
- Interações de UI (pills, abas, cards) puramente locais, sem round-trip.

**Constraints**:
- Navegação por abas internas com keep-alive: entradas são identificadas por `pathname + search`; retornos que preservam filtros devem reutilizar exatamente a mesma chave da entrada de origem.
- Leitura de query string das entradas deve usar `useTabSearchParams()` (nunca `useSearchParams()` global dentro de uma aba).
- Toda leitura via Server Actions; nenhuma API Route.
- Multi-tenant: escola resolvida por `useAuth()` ou pelo parâmetro `escola` do superadmin; nenhum hardcode.
- Design tokens (sem hex), dark mode, componentes oficiais.
- Nenhuma migration; nenhuma dependência nova; formulário de Plano de Aula intocado.
- `PageSection` é a fonte canônica de card com título + ações (topo direito).

**Scale/Scope**:
- 4 telas: listagem, tela da turma, cadastro e tela do plano.
- 4 arquivos de tela + 1 action + 1 componente de rótulo reutilizado (`ClickablePill`, sem alteração).
- 1 action ajustada (`getTurmaEtapaEnsino`), 0 actions novas.
- ~1–6 períodos por plano, ~0–30 planos de aula por período, ~10–60 disciplinas por turma.

## Constitution & Product Experience Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Constitution

- **I. Server Actions First** — toda leitura continua via Server Actions existentes (`listarPlanosEnsino`, `listarPeriodosPlanoEnsino`, `listarPlanoAulaComQuadro`, `getDisciplinasDiario`, `getAnosLetivosAtivos`, `criarPlanoEnsino`, `excluirPlanoEnsino`). Nenhuma API Route. ✅
- **II. Security First** — `criarPlanoEnsino`/`excluirPlanoEnsino` mantêm `validarPermWrite` (`gestao-pedagogica.plano-ensino`); o cadastro continua server-authoritative, mesmo com contexto herdado. A tela do plano continua validando escopo pela action. ✅
- **III. Multi-Tenant** — escola via `useAuth()` (usuário comum) ou `?escola=` (superadmin); a turma fixa o `school_id` do plano. Nenhuma consulta global nova. ✅
- **IV. Design Tokens** — somente tokens (`bg-card`, `bg-muted/40`, `text-muted-foreground`, `border-border`, `bg-primary/10`); nenhum hex. ✅
- **V. Dark Mode** — pills, cards, estados desabilitados e vazios usam tokens semânticos; nenhuma cor fixa. ✅
- **VI. shadcn/ui** — `Input`, `Button`, `Label`, `Card`, `Tabs`, `Select` e `EmptyState`; `ClickablePill` é o componente oficial de pill. Nenhum controle nativo estilizado. ✅
- **VII. Database Through Migrations** — nenhuma alteração estrutural; nenhuma migration. ✅
- **VIII. Auditability** — `criarPlanoEnsino`/`excluirPlanoEnsino` continuam auditando (`registrarPlano`); a feature não cria operações de escrita novas. ✅
- **IX. Feature-Based Architecture** — alterações em `app/(app)/gestao-pedagogica/plano-ensino/**`, `lib/actions/plano-ensino.ts` e reuso de `components/ui/clickable-pill.tsx`; nenhuma estrutura paralela. ✅
- **X. No New Patterns** — sem nova lib de estado, UI, autenticação ou persistência; reutiliza o sistema de abas e os componentes oficiais. ✅
- **XI. Design System First** — `PageSection` (card com título + ações), `FormCard`, `EmptyState`, `ClickablePill` e `FilterBar`; nenhum componente oficial novo. ✅

### Product Experience

| Princípio | Como o plano atende |
|---|---|
| **PE-101** | Listagem só seleciona turma; tela da turma gerencia planos; cadastro cria o plano da turma herdada; tela do plano organiza planos de aula por período. |
| **PE-102** | Cabeçalho do cadastro mostra ano letivo e turma herdados; a tela do plano mantém "Plano de Ensino - [Disciplina] - [Turma]". |
| **PE-103** | Uma única ação principal por tela, no topo direito do card (`PageSection.actions`): "Novo plano de ensino" e "Novo Plano de Aula". |
| **PE-201** | Filtros antes da lista; título do período antes dos planos de aula. |
| **PE-202** | Ação de criação sempre no cabeçalho do card, visível acima da dobra sem rolagem até o fim da lista. |
| **PE-204** | `PageSection` agrupa título do período + botão + planos de aula em um único card. |
| **PE-301** | Listagem de turmas mantém layout de listagem (localizar e selecionar). |
| **PE-302** | Tela da turma mantém layout de listagem com filtros e ação no card. |
| **PE-304** | Cadastro em layout de cadastro com contexto herdado e bloqueado. |
| **PE-403** | `criarPlanoEnsino` já retorna confirmação via toast e redireciona ao plano criado; o retorno à turma atualiza a lista (keep-alive). |
| **PE-501** | Estados vazios com `EmptyState` oficial: turma sem planos, filtro sem resultado e período sem planos de aula; descrição aponta a ação do cabeçalho. |
| **PE-502** | Três estados vazios distintos (sem planos na turma, filtro sem resultado, período sem planos de aula) com mensagens próprias. |
| **PE-601** | Grid/pills responsivos; botões do card no cabeçalho; abas já roláveis no mobile. |
| **PE-902** | `ClickablePill` é `<button aria-pressed>`; alternância por teclado preservada. |
| **PE-904** | Pill ativa tem preenchimento + ícone `Check`; campos herdados usam `Input disabled` com `aria-label "... (fixo)"` e texto de apoio. |
| **PE-905** | Rótulos do domínio: "Novo plano de ensino", "Novo Plano de Aula", "Criar Plano", "Ano Letivo", "Turma". |

**Trade-off documentado**: a navegação "Voltar" usa a chave da entrada da aba (`pathname + search`) em vez de histórico do navegador. Isso preserva filtros e posição, mas exige que o cadastro e a tela do plano reconstruam exatamente os parâmetros de origem (`escola` apenas para superadmin, `ano` sempre). Alternativa descartada: `router.back()` — no sistema de abas o histórico pode apontar para outra entrada ou para fora do módulo.

## Project Structure

### Documentation (this feature)

```text
specs/048-plano-ensino-fluxo-telas/
├── plan.md              # This file
├── research.md          # Decisões e alternativas (Phase 0)
├── data-model.md        # Entidades existentes e estado derivado (Phase 1, sem DDL)
├── quickstart.md        # Roteiro de validação manual
├── contracts/
│   └── plano-ensino-fluxo-ui.md
├── checklists/
│   └── requirements.md
└── tasks.md             # (/speckit.tasks — não criado aqui)
```

### Source Code (repository root)

```text
src/
├── app/(app)/gestao-pedagogica/plano-ensino/
│   ├── page.tsx                              # MOD: remove ação de criação do card Turmas (e goCriar)
│   ├── turma/[turmaId]/page.tsx              # MOD: um único card Plano de Ensino com ação no header em todos os estados
│   ├── criar/page.tsx                        # MOD: contexto herdado/bloqueado, pills, "Criar Plano"
│   └── [id]/page.tsx                         # MOD: card por período, "Novo Plano de Aula", retorno com escola só p/ superadmin
└── lib/actions/
    └── plano-ensino.ts                       # MOD: getTurmaEtapaEnsino devolve também o nome da turma
```

**Structure Decision**: manter a feature nos arquivos existentes do módulo. Não se cria componente novo: `PageSection` já entrega card + título + ação no topo direito, e `ClickablePill` já é o padrão oficial de seleção por pill. O único componente reutilizado fora do módulo é `src/components/ui/clickable-pill.tsx`, sem alteração. Nenhuma alteração no formulário `src/components/plano-ensino/plano-aula-form.tsx`.

## Phases

### Phase 1 — Listagem e tela da turma (US1, US2)

**Objetivo**: a listagem apenas seleciona; a tela da turma concentra a criação no cabeçalho do card.

- `plano-ensino/page.tsx`:
  - remover o `actions` do `PageSection` "Turmas" (botão "Novo Plano de Ensino");
  - remover `goCriar` e imports não utilizados (`Plus`);
  - manter `abrirTurma` com `escola` (superadmin) e `ano`, preservando a chave da entrada.
- `plano-ensino/turma/[turmaId]/page.tsx`:
  - unificar o conteúdo em um único `PageSection variant="flush" title="Plano de Ensino"`, com `description` condicional e `actions={<Button onClick={goCriar}><Plus/>Novo plano de ensino</Button>}`;
  - renderizar dentro do corpo: skeleton durante `loading`, `EmptyState` (filtro sem resultado com "Limpar filtros"; sem planos com orientação) ou grid de cards;
  - manter os estados de contexto (superadmin sem escola) como cards sem ação;
  - remover o CTA centralizado do estado vazio (a ação passa a existir só no cabeçalho);
  - manter `useTabActive` para recarregar ao voltar do cadastro/detalhe.

### Phase 2 — Cadastro com contexto herdado e Pills (US3)

**Objetivo**: eliminar a troca de turma/ano e alinhar a seleção ao padrão do sistema.

- `lib/actions/plano-ensino.ts`:
  - `getTurmaEtapaEnsino(turmaId)` passa a retornar `{ etapa_id, nome }` (mesma consulta, campo `nome` adicionado ao `select`).
- `plano-ensino/criar/page.tsx`:
  - trocar `useSearchParams()` por `useTabSearchParams()` (mantendo o `Suspense`);
  - ler `turma`, `ano` e `escola` da entrada; remover os estados editáveis de ano/turma e a lista de turmas;
  - resolver o rótulo do ano em `getAnosLetivosAtivos` e o nome da turma em `getTurmaEtapaEnsino` (guardar `etapa_id` para o salvamento);
  - bloquear a tela com `EmptyState` + "Voltar" quando faltar `turma`/`ano` (e manter o estado de superadmin sem escola);
  - no card Identificação, exibir `Input disabled` para Ano Letivo e Turma com `aria-label "... (fixo)"` e texto de apoio de que a turma foi escolhida na etapa anterior;
  - trocar o `Checkbox` por `ClickablePill label="Plano interdisciplinar"` e os subcards por `ClickablePill label={d.nome}` em `flex flex-wrap gap-2`;
  - preservar as regras de seleção (uma disciplina; múltiplas no interdisciplinar; desativar mantém a primeira);
  - renomear a ação para "Criar Plano" e manter o redirecionamento para `/gestao-pedagogica/plano-ensino/{id}`;
  - ajustar `voltarDestino` para reproduzir a chave da entrada da turma (escola só para superadmin).

### Phase 3 — Tela do plano por período em cards (US4)

**Objetivo**: agrupar período + ação + planos de aula em um card e corrigir o retorno.

- `plano-ensino/[id]/page.tsx`:
  - em cada `TabsContent`, substituir o `div` de cabeçalho por `PageSection variant="flush" title={`Plano de Aula - ${p}º Período`} actions={<Button onClick={abrirCriacao}><Plus/>Novo Plano de Aula</Button>}`;
  - corpo com `div p-4 sm:p-6` contendo os cards de plano de aula existentes;
  - estado vazio com `EmptyState` oficial (sem ação), descrição apontando "Novo Plano de Aula";
  - manter visualizar/editar/excluir e o diálogo de detalhe;
  - corrigir `voltarHref` para incluir `escola` apenas quando `isSuperAdmin`, garantindo foco da entrada original da turma (filtros preservados);
  - manter o formulário de Plano de Aula acionado por `abrirCriacao`/`abrirEdicao`, sem alterações.

### Phase 4 — Verificação e regressão

**Objetivo**: fechar os gates e validar os critérios de aceite.

- `npx tsc --noEmit` limpo.
- `npx next build` verde (número de rotas inalterado).
- `npx eslint` sem novos achados em relação à linha de base.
- Percorrer `quickstart.md` nos quatro fluxos, incluindo superadmin, turma sem planos, filtro sem resultado, período sem planos de aula e retorno com filtros preservados.
- Confirmar que `plano-aula-form.tsx` não foi alterado e que nenhum dado, permissão ou auditoria mudou.

## Complexity Tracking

> Sem violações constitucionais. Nenhuma complexidade adicional a justificar.
