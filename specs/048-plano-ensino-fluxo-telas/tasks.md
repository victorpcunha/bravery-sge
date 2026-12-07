# Tasks: Plano de Ensino — Fluxo de Acesso e Organização das Telas

**Input**: Design documents from `/specs/048-plano-ensino-fluxo-telas/`

**Prerequisites**: `plan.md` (required), `spec.md` (required), `research.md`, `data-model.md`, `contracts/plano-ensino-fluxo-ui.md`, `quickstart.md`

**Tests**: não solicitados. O repositório não possui runner de testes; a validação é feita por gates (`tsc`, `build`, `eslint`) e pelo roteiro manual de `quickstart.md`.

**Organization**: tarefas agrupadas por user story para implementação e validação independentes. Todas as histórias são P1 e compartilham o mesmo fluxo.

## Path Conventions

Projeto único Next.js (App Router): telas em `src/app/(app)/...`, lógica em `src/lib/actions/`, componentes oficiais em `src/components/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: registrar a linha de base e confirmar os contratos antes de editar.

- [x] T001 [P] Registrar a linha de base de qualidade (executar `npx tsc --noEmit`, `npx next build` e `npx eslint "src/app/(app)/gestao-pedagogica/plano-ensino" "src/lib/actions/plano-ensino.ts"`) e anotar os achados pré-existentes para comparação ao final
- [x] T002 [P] Revisar `specs/048-plano-ensino-fluxo-telas/contracts/plano-ensino-fluxo-ui.md` e `specs/048-plano-ensino-fluxo-telas/data-model.md` confirmando rótulos ("Novo plano de ensino", "Novo Plano de Aula", "Criar Plano"), chaves de rota e estados vazios antes de alterar as telas

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: contrato de contexto compartilhado necessário ao cadastro (US3).

**⚠️ CRITICAL**: T003 bloqueia apenas a US3; US1, US2 e US4 não dependem desta fase.

- [x] T003 Estender `getTurmaEtapaEnsino` em `src/lib/actions/plano-ensino.ts` para retornar `{ etapa_id, nome }`, incluindo `nome` no `select` de `turmas` e mantendo `etapa_id: ''` / `nome: ''` quando a turma não existir
- [x] T004 [P] Confirmar que `useTabSearchParams` (`src/lib/tab-params.tsx`), `ClickablePill` (`src/components/ui/clickable-pill.tsx`) e o slot `actions` de `PageSection` (`src/components/layout/page-section.tsx`) atendem ao contrato — nenhuma alteração de código esperada

**Checkpoint**: contrato de contexto disponível; US3 pode começar.

---

## Phase 3: User Story 1 - Selecionar a turma é a única ação da listagem (Priority: P1) 🎯 MVP

**Goal**: remover a criação de plano da listagem para que a única ação por turma seja acessar o plano daquela turma.

**Independent Test**: abrir a listagem, conferir que o card Turmas não tem ação de criação e que cada turma abre a tela da turma com escola/ano preservados.

### Implementation for User Story 1

- [x] T005 [US1] Remover o `actions` (botão "Novo Plano de Ensino") do `PageSection` "Turmas", eliminar `goCriar` e o import não utilizado `Plus` em `src/app/(app)/gestao-pedagogica/plano-ensino/page.tsx`
- [x] T006 [US1] Auditar os estados da listagem (superadmin sem escola, sem ano letivo, nenhuma turma) em `src/app/(app)/gestao-pedagogica/plano-ensino/page.tsx`, garantindo que nenhum deles exponha criação e que `abrirTurma` continue enviando `escola` (superadmin) e `ano`

**Checkpoint**: US1 funcional e testável isoladamente.

---

## Phase 4: User Story 2 - Criar o plano dentro da turma, com o botão no cabeçalho do card (Priority: P1)

**Goal**: garantir Card de Filtros + Card Plano de Ensino com a criação no topo direito do card em todos os estados.

**Independent Test**: acessar uma turma com planos e uma sem planos e confirmar o botão no topo direito do card, sem CTA centralizado duplicado.

### Implementation for User Story 2

- [x] T007 [US2] Unificar o conteúdo em um único `PageSection variant="flush" title="Plano de Ensino"` com `description` condicional e `actions={<Button onClick={goCriar}><Plus/>Novo plano de ensino</Button>}` em `src/app/(app)/gestao-pedagogica/plano-ensino/turma/[turmaId]/page.tsx`
- [x] T008 [US2] Mover o grid de `Skeleton` para dentro do corpo do card unificado e remover o bloco de skeleton externo em `src/app/(app)/gestao-pedagogica/plano-ensino/turma/[turmaId]/page.tsx`
- [x] T009 [US2] Remover o CTA centralizado do estado vazio "Nenhum Plano de Ensino encontrado" e manter o estado "Nenhum plano com esses filtros" com "Limpar filtros", sem duplicar a ação de criação, em `src/app/(app)/gestao-pedagogica/plano-ensino/turma/[turmaId]/page.tsx`
- [x] T010 [US2] Revisar os estados de contexto (superadmin sem escola) e o `goCriar` em `src/app/(app)/gestao-pedagogica/plano-ensino/turma/[turmaId]/page.tsx`, mantendo-os sem ação de criação e com os parâmetros `escola`/`ano`/`turma` corretos

**Checkpoint**: US2 funcional; US1 e US2 formam a navegação coerente.

---

## Phase 5: User Story 3 - Cadastro herda o contexto e usa Pills no padrão do sistema (Priority: P1)

**Goal**: impedir troca de ano/turma, exibir contexto bloqueado e trocar checkbox/subcards por Pills.

**Independent Test**: abrir o cadastro pela turma e confirmar campos bloqueados, pills (interdisciplinar e disciplinas só com nome), criação e redirecionamento ao plano.

### Implementation for User Story 3

- [x] T011 [US3] Trocar `useSearchParams()` por `useTabSearchParams()`, ler `turma`, `ano` e `escola` da entrada e remover os estados editáveis de ano/turma e a listagem de turmas (`listarTurmasDiario`) em `src/app/(app)/gestao-pedagogica/plano-ensino/criar/page.tsx`
- [x] T012 [US3] Resolver os rótulos do contexto — ano via `getAnosLetivosAtivos` e nome/etapa da turma via `getTurmaEtapaEnsino` (guardando `etapa_id` em estado) — em `src/app/(app)/gestao-pedagogica/plano-ensino/criar/page.tsx`
- [x] T013 [US3] Bloquear a tela quando faltar `turma` ou `ano`, exibindo `EmptyState` "Selecione uma turma" com ação "Voltar" e mantendo o estado existente de superadmin sem escola, em `src/app/(app)/gestao-pedagogica/plano-ensino/criar/page.tsx`
- [x] T014 [US3] Substituir os `Select` de Ano Letivo e Turma por `Input disabled` com `aria-label="Ano letivo (fixo)"` / `"Turma (fixa)"` e texto de apoio sobre a escolha na etapa anterior, em `src/app/(app)/gestao-pedagogica/plano-ensino/criar/page.tsx`
- [x] T015 [US3] Substituir o `Checkbox` por `ClickablePill label="Plano interdisciplinar"` e os subcards de disciplina por `ClickablePill label={d.nome}` em container `flex flex-wrap gap-2`, sem sigla, em `src/app/(app)/gestao-pedagogica/plano-ensino/criar/page.tsx`
- [x] T016 [US3] Renomear a ação principal para "Criar Plano", usar o `etapa_id` resolvido (com fallback para `getTurmaEtapaEnsino`) no salvamento e manter o redirecionamento para `/gestao-pedagogica/plano-ensino/{id}` em `src/app/(app)/gestao-pedagogica/plano-ensino/criar/page.tsx`
- [x] T017 [US3] Ajustar `voltarDestino` para reproduzir a chave da entrada da turma (`escola` só para superadmin, `ano` sempre) e remover imports/variáveis órfãos (`Checkbox`, `cn`, `Check`, `Select`, `listarTurmasDiario`) em `src/app/(app)/gestao-pedagogica/plano-ensino/criar/page.tsx`

**Checkpoint**: US3 funcional; criação entrega o usuário na tela do plano correto.

---

## Phase 6: User Story 4 - Tela do plano organizada por período em cards (Priority: P1)

**Goal**: envolver cada período em um card com título e "Novo Plano de Aula" no topo direito, preservando o formulário existente.

**Independent Test**: percorrer as abas de um plano e confirmar, em cada uma, o card do período com título, botão no cabeçalho e o cadastro de Plano de Aula abrindo sem alterações.

### Implementation for User Story 4

- [x] T018 [US4] Substituir o cabeçalho solto de cada aba por um `PageSection variant="flush"` com título "Plano de Aula - {N}º Período" e `actions` contendo o botão "Novo Plano de Aula" (`abrirCriacao`), em `src/app/(app)/gestao-pedagogica/plano-ensino/[id]/page.tsx`
- [x] T019 [US4] Envolver a lista de planos de aula em `div className="p-4 sm:p-6 space-y-3"` dentro do card do período, preservando os cards e as ações visualizar/editar/excluir, em `src/app/(app)/gestao-pedagogica/plano-ensino/[id]/page.tsx`
- [x] T020 [US4] Substituir o estado vazio customizado por `EmptyState` oficial (`icon={BookOpen}`) sem `action`, com descrição apontando o botão do cabeçalho, em `src/app/(app)/gestao-pedagogica/plano-ensino/[id]/page.tsx`
- [x] T021 [US4] Corrigir `voltarHref` para incluir `escola` apenas quando `isSuperAdmin` (obtido de `useAuth`), garantindo foco da entrada original da turma e filtros preservados, em `src/app/(app)/gestao-pedagogica/plano-ensino/[id]/page.tsx`
- [x] T022 [US4] Revisar a troca de aba e a abertura do formulário (`onValueChange`, `abrirCriacao`, `abrirEdicao`, `cancelarForm`, `aoSalvar`) em `src/app/(app)/gestao-pedagogica/plano-ensino/[id]/page.tsx`, sem alterar `src/components/plano-ensino/plano-aula-form.tsx`

**Checkpoint**: todas as histórias funcionais de ponta a ponta.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: gates, regressão e documentação.

- [x] T023 [P] Executar `npx tsc --noEmit` e corrigir qualquer erro de tipo introduzido nas telas de `src/app/(app)/gestao-pedagogica/plano-ensino/` e em `src/lib/actions/plano-ensino.ts`
- [x] T024 [P] Executar `npx next build` e confirmar build verde com o mesmo número de rotas
- [x] T025 [P] Executar `npx eslint "src/app/(app)/gestao-pedagogica/plano-ensino" "src/lib/actions/plano-ensino.ts"` e confirmar ausência de novos achados frente à linha de base de T001
- [ ] T026 Percorrer os cenários 1–7 de `specs/048-plano-ensino-fluxo-telas/quickstart.md` (listagem, turma com/sem planos, cadastro, plano por período, retorno com filtros, superadmin, mobile/dark) e registrar os resultados — **pendente de ambiente** (sem acesso a banco/usuários reais nesta execução)
- [x] T027 Atualizar o bloco de progresso em `AGENTS.md` e o status em `specs/048-plano-ensino-fluxo-telas/spec.md` para refletir a implementação
- [x] T028 Confirmar por `git diff` que `src/components/plano-ensino/plano-aula-form.tsx` não foi alterado e que nenhuma migration, dependência ou permissão foi modificada

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sem dependências.
- **Foundational (Phase 2)**: depende do Setup; T003 bloqueia a US3. US1, US2 e US4 não dependem da Phase 2.
- **US1 (Phase 3)**: independente.
- **US2 (Phase 4)**: independente de US1 (arquivo diferente), mas o fluxo completo se beneficia de US1.
- **US3 (Phase 5)**: depende de T003.
- **US4 (Phase 6)**: independente; o retorno (T021) pressupõe o contrato de chaves documentado em US1/US2.
- **Polish (Phase 7)**: depende de todas as histórias concluídas.

### Within Each User Story

- Alterações de arquivo único são sequenciais dentro da história.
- Implementação antes da validação.
- Cada história termina com checkpoint testável.

### Story Dependencies

- **US1**: pode começar logo após o Setup.
- **US2**: pode começar logo após o Setup; não exige US1.
- **US3**: exige T003 (Foundational).
- **US4**: pode começar logo após o Setup; T021 usa o mesmo contrato de navegação de US1/US2.

### Parallel Opportunities

- T001 e T002 em paralelo (Setup).
- T004 em paralelo com T003 (arquivos diferentes).
- Após o Setup, US1, US2 e US4 podem ser executadas em paralelo (arquivos distintos); US3 entra após T003.
- US3 e US4 são arquivos distintos e podem correr em paralelo após T003.
- T023, T024 e T025 são independentes entre si, mas devem rodar após T005–T022.

---

## Parallel Example: User Story 3 + User Story 4

```bash
# Duas frentes em arquivos diferentes após T003:
Task: "T011–T017 [US3] Cadastro com contexto herdado e Pills em src/app/(app)/gestao-pedagogica/plano-ensino/criar/page.tsx"
Task: "T018–T022 [US4] Card por período em src/app/(app)/gestao-pedagogica/plano-ensino/[id]/page.tsx"
```

```bash
# Gates finais em paralelo:
Task: "T023 npx tsc --noEmit"
Task: "T024 npx next build"
Task: "T025 npx eslint ..."
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. Concluir Phase 1 (Setup) e Phase 2 (Foundational, T003/T004).
2. Concluir Phase 3 (US1).
3. **PARAR e VALIDAR**: listagem sem criação, turma acessível com contexto preservado.
4. Como todas as histórias são P1 e pequenas, seguir imediatamente para US2, US3 e US4 — o fluxo só fica completo com as quatro.

### Incremental Delivery

1. Setup + Foundational → base pronta.
2. US1 → listagem coerente (MVP da navegação).
3. US2 → criação no cabeçalho do card.
4. US3 → cadastro com contexto bloqueado e Pills (fecha o fluxo até a tela do plano).
5. US4 → tela do plano por período em cards.
6. Polish → gates e quickstart.

### Parallel Team Strategy

1. Time conclui Setup + T003.
2. Developer A: US1 (`page.tsx`) e US2 (`turma/[turmaId]/page.tsx`).
3. Developer B: US3 (`criar/page.tsx` + action).
4. Developer C: US4 (`[id]/page.tsx`).
5. Integração no Polish, validando o fluxo completo.

---

## Notes

- `[P]` = arquivos diferentes, sem dependência de tarefa incompleta.
- Nenhuma tarefa cria migration, dependência ou permissão.
- Nenhuma tarefa altera `src/components/plano-ensino/plano-aula-form.tsx`.
- O contrato de retorno (`pathname + search`) é a chave da preservação de filtros; validar no cenário 5 do quickstart.
- Commit após cada tarefa ou grupo lógico.
