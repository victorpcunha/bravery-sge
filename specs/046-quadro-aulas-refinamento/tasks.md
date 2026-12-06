---
description: "Task list for Quadro de Aulas — Refinamento"
---

# Tasks: Quadro de Aulas — Refinamento

**Input**: Design documents from `/specs/046-quadro-aulas-refinamento/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md`

**Tests**: Nenhuma tarefa de teste automatizado. A spec não solicita TDD e o repositório não possui framework de testes; a validação é feita via `quickstart.md`, `npx tsc --noEmit` e `npx next build`.

**Organization**: Tarefas agrupadas por user story para implementação e validação independentes.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: pode rodar em paralelo (arquivos diferentes, sem dependência de tarefa incompleta)
- **[Story]**: user story correspondente (`US1`–`US6`)
- Todos os caminhos são relativos à raiz do repositório

## Path Conventions

- Aplicação Next.js em `src/`
- Actions em `src/lib/actions/`
- Componentes de UI em `src/components/ui/`
- Componentes de feature em `src/components/quadro-aulas/`
- Páginas em `src/app/(app)/gestao-turmas/quadro-aulas/`
- Specs em `specs/046-quadro-aulas-refinamento/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Criar a base de tipos/arquivos sem alterar comportamento.

- [x] T001 Create `src/lib/quadro-calendario.ts` with exported types `OrigemFaixa`/`ContextoCalendarioTurma` and helper signatures (`normalizarData`, `intersectaEtapas`, `resolverFaixaCalendario`, `filtrarSabadosLetivos`).
- [x] T002 [P] Add `calendario_inconsistente?: boolean` to the `getQuadrosAulas` return shape/type in `src/lib/actions/quadro-aulas.ts` (no calculation yet).

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Infraestrutura compartilhada que bloqueia todas as user stories.

**CRITICAL**: Nenhuma user story começa antes desta fase.

- [x] T003 [P] Implement pure calendar helpers in `src/lib/quadro-calendario.ts`: date normalization, etapa intersection, min/max range resolution, Saturday filtering, and fallback metadata (no Supabase I/O).
- [x] T004 Implement `getContextoCalendarioTurma(turmaId, schoolId?)` in `src/lib/actions/quadro-aulas.ts`: load turma, `turmas_multietapa`, applicable `academico_calendarios`, `dia_letivo` events, fallback to `academico_anos_letivos`, and optional `school_id` guard (depends T003).
- [x] T005 Refactor `getDiasExtrasDoCalendario` in `src/lib/actions/quadro-aulas.ts` to delegate to T004 and return **only Saturdays**, preserving the optional date-range filter and current call signature (depends T004).
- [x] T006 Add internal `sincronizarHorarios` in `src/lib/actions/quadro-aulas.ts`: diff current vs payload by `dia_semana|horario_inicial|horario_final`, preserve matching IDs, update changed rows, insert new rows, deactivate absent rows.
- [x] T007 Integrate `sincronizarHorarios` into `updateQuadroAula` in `src/lib/actions/quadro-aulas.ts`, replacing the current inactivate-all/reinsert-all flow (depends T006).
- [x] T008 Add frequency guard helper in `src/lib/actions/quadro-aulas.ts`: check `academico_frequencias_aula` by `horario_id` before removing/changing a row; block with the Diário message (depends T007).
- [x] T009 Add `validarRemocaoAula(horarioId)` in `src/lib/actions/quadro-aulas.ts` returning `{ bloqueado, motivo? }` for the popover pre-check (depends T008).

**Checkpoint**: calendário, sábados, preservação de IDs e bloqueio por frequência prontos.

---

## Phase 3: User Story 1 — Novo Quadro sempre começa limpo (Priority: P1) — MVP base

**Goal**: Resetar o formulário de criação ao sair da entrada de cadastro, sem apagar edição.

**Independent Test**: Executar `quickstart.md §1`; abrir criação, preencher, sair e reabrir; repetir após salvar e após editar.

- [x] T010 [US1] Import `useTabActive` in `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx` and add `isEditingRef`/`wasTabActiveRef` initialized from `editId`/`tabActive`.
- [x] T011 [US1] Implement `resetCreateForm` in `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx`: clear turma, datas, tempo, intervalos, grade, células, conflitos, extras, calendário e flags; preserve listas de apoio (`anosLetivos`, `turmasAtivas`).
- [x] T012 [US1] Add the reset `useEffect` in `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx` using `wasTabActiveRef.current && !tabActive && pathname === '/gestao-turmas/quadro-aulas' && !isEditing`; trocar de módulo não apaga mais o formulário (correção pós-QA).
- [x] T013 [US1] Adjust initial/creation state in `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx` so `tempoAula` starts empty and `init` does not repopulate creation after reset; keep edit untouched.

**Checkpoint**: US1 funcional e testável isoladamente.

---

## Phase 4: User Story 2 — Preencher a grade em até dois cliques (Priority: P1)

**Goal**: Substituir selects inline por popover compacto com disciplina, professor condicional e lixeira.

**Independent Test**: Executar `quickstart.md §2`; preencher célula com professor único em 2 cliques, testar múltiplos/sem professor, editar, remover, Esc e conflito.

- [x] T014 [US2] Add `horario_id` to the grid cell state in `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx` and populate it from `getQuadroAula` rows; generated cells receive `null`.
- [x] T015 [P] [US2] Create `src/components/quadro-aulas/celula-aula-popover.tsx` with `Popover`, discipline Select, conditional professor Select, trash action, conflict display, and keyboard/focus behavior per `contracts/quadro-aulas-components.md`.
- [x] T016 [US2] Replace the inline cell editing block (`editingCell`/Selects/buttons) in `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx` with `CelulaAulaPopover`; remove “Atribuir”/“Concluir” remnants.
- [x] T017 [US2] Implement discipline selection logic in `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx`: auto-fill one professor, keep popover for multiple, save without professor for zero, and call `validarConflitosProfessor` with the current vigência.
- [x] T018 [US2] Wire the popover trash in `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx` to call `validarRemocaoAula` when `horario_id` exists, show the block toast, and close only after successful removal.
- [x] T019 [US2] Include `horario_id` and only filled cells in the `updateQuadroAula` payload built in `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx`; preserve the conflict save block.
- [x] T020 [US2] Render the cell states (empty, filled, sem professor, conflict, truncation) in `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx` using Design Tokens and Accessible labels.

**Checkpoint**: US2 funcional e testável isoladamente.

---

## Phase 5: User Story 6 — Vigência limitada ao calendário (Priority: P1)

**Goal**: Validar datas contra o calendário da etapa, com fallback para o ano letivo e sinalização de legados.

**Independent Test**: Executar `quickstart.md §5`; testar faixa, datas invertidas, fallback, multietapa, legado fora da faixa e badge na listagem.

- [x] T021 [US6] Add server-side date validation to `createQuadroAula` and `updateQuadroAula` in `src/lib/actions/quadro-aulas.ts` using `getContextoCalendarioTurma`; reject missing/reversed/out-of-range dates (depends T004).
- [x] T022 [P] [US6] Load `getContextoCalendarioTurma` on turma change and edit load in `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx`; store `faixa`/`origem`/`temSabadoTurma`.
- [x] T023 [US6] Pass `min`/`max` from the calendar context to the `DatePicker` fields and render the allowed-range/origin hint in `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx` (depends T022).
- [x] T024 [US6] Add client save validation in `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx` for missing/reversed/out-of-range dates with the exact messages from `data-model.md §4`.
- [x] T025 [US6] Add the legacy inconsistency warning and save block in `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx` when loaded dates are outside the calendar or missing.
- [x] T026 [US6] Implement the batch `calendario_inconsistente` enrichment in `getQuadrosAulas` in `src/lib/actions/quadro-aulas.ts` using T003; no per-row queries.
- [x] T027 [US6] Add the “Fora do calendário” badge in `src/app/(app)/gestao-turmas/quadro-aulas/page.tsx` next to the calculated status (depends T026).

**Checkpoint**: US6 funcional e testável isoladamente.

---

## Phase 6: User Story 3 — Grade sem rolagem lateral (Priority: P2)

**Goal**: Fazer a grade caber em 1366×768, truncar conteúdo e manter tooltip/coluna fixa.

**Independent Test**: Executar `quickstart.md §3`; validar 1366×768 sem scroll horizontal, tooltip em nomes longos, coluna de horário sticky e rolagem apenas em viewport estreita.

- [x] T028 [US3] Convert the grid table in `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx` to `table-fixed w-full` with `<colgroup>` (92px time column, equal day columns, `min-w-[720px]`).
- [x] T029 [US3] Remove `min-w-[180px]` from cells and apply `min-w-0`, `max-w-full`, and `truncate` in `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx`.
- [x] T030 [US3] Add `Tooltip` around truncated discipline/professor content in `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx`, including full names and accessible trigger.
- [x] T031 [US3] Verify/adjust sticky time column/header, interval `rowSpan`, separators, and narrow-viewport scrolling in `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx`.

**Checkpoint**: US3 funcional e testável isoladamente.

---

## Phase 7: User Story 4 — Aulas Extras somente em sábado (Priority: P2)

**Goal**: Exibir o card apenas com sábado na turma e sábado letivo no calendário, dentro da vigência.

**Independent Test**: Executar `quickstart.md §4`; validar a matriz turma×calendário, mudança de calendário, sábado fora da vigência e coluna de sábado.

- [x] T032 [US4] Replace `loadExtrasCalendario` in `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx` with `getContextoCalendarioTurma` and compute `sabadosNoPeriodo` from `sabadosLetivos`.
- [x] T033 [US4] Gate the “Aulas Extras” `FormCard` in `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx` on `temSabadoTurma && sabadosNoPeriodo.length > 0`; add the discreet hint when the turma has Saturday but no letivo Saturday.
- [x] T034 [US4] Filter the Saturday column in `diasPresentes` in `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx` when `!temSabadoTurma`, even if legacy Saturday slots exist.
- [x] T035 [US4] Recompute calendar/extras state on turma or date changes in `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx`; discard previous turma configuration and keep only Saturdays within the current vigência.
- [x] T036 [US4] Preserve add/edit/remove/`ConfirmDialog`/frequency-block behavior and ensure the save payload contains only visible Saturday dates in `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx`.

**Checkpoint**: US4 funcional e testável isoladamente.

---

## Phase 8: User Story 5 — Horário como combobox digitável (Priority: P3)

**Goal**: Reescrever o `TimePicker` para aceitar digitação e seleção em listas, mantendo a API.

**Independent Test**: Executar `quickstart.md §6`; digitar `08:15`, rejeitar `25:00`, selecionar pela lista, usar apenas teclado e repetir em Aulas Extras.

- [x] T037 [US5] Rewrite `src/components/ui/time-picker.tsx` with the `DatePicker` pattern: masked `Input` as `PopoverTrigger` + `Popover` content, keeping `value`/`onChange`/`disabled`/`placeholder`/`ariaLabel`.
- [x] T038 [US5] Implement the `HH:MM` mask, valid-range check (`00:00`–`23:59`), `onChange` only for valid values, and `aria-invalid`/format hint in `src/components/ui/time-picker.tsx`.
- [x] T039 [US5] Implement hour/minute lists (minutes in 5-step plus the current non-multiple minute), selection behavior, and keyboard support (`Enter`/`Esc`/arrows) in `src/components/ui/time-picker.tsx`.
- [x] T040 [P] [US5] Document the `TimePicker` contract in `specs/002-design-system/catalog.md` (form components section).

**Checkpoint**: US5 funcional e testável isoladamente; `TimePicker` continua compatível com os usos existentes.

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: Validar o conjunto e evitar regressões.

- [x] T041 Run `npx tsc --noEmit` for the repository (`tsconfig.json`) and fix all type errors introduced by T001–T040.
- [x] T042 Run `npx next build` (`next.config.*`) and fix build errors introduced by T001–T040.
- [ ] T043 Execute `specs/046-quadro-aulas-refinamento/quickstart.md` §1–§10 and record evidence for each checklist item.
- [ ] T044 Validate regressions in `src/lib/actions/diario-classe.ts`, `src/lib/actions/boletim.ts`, `src/lib/actions/rendimento.ts`, and `src/lib/auditoria.ts`: no orphan frequency records, extras still available for attendance, and the quadro edit is audited.
- [x] T045 Search the module for `min-w-[180px]`, inline cell selects, native `type="date"`, and hardcoded hex; remove remaining occurrences in `src/app/(app)/gestao-turmas/quadro-aulas/`.
- [ ] T046 Final review in 1366×768 and dark mode of `src/app/(app)/gestao-turmas/quadro-aulas/`, confirming Design Tokens, permissions, no new npm dependency and the migration below applied.

---

## Phase 10: Correções pós-QA (2026-12-06)

**Purpose**: Corrigir os três bugs encontrados no teste manual e cobrir atividades complementares no quadro.

- [x] T047 [US1] Restringir o reset de criação à rota de listagem (`pathname === '/gestao-turmas/quadro-aulas'`), preservando o formulário ao alternar para outros módulos e voltar.
- [x] T048 [US6] Limpar o estado interno do `DatePicker` quando `value` vira vazio e propagar `onChange('')` ao apagar o texto, evitando datas visíveis com estado vazio.
- [x] T049 [P] Criar `supabase-migrations/patch_quadro_aulas_atividades_complementares.sql` com `atividade_complementar_codigo VARCHAR(5)` em `quadro_aulas_horarios`/`quadro_aulas_extras_horarios`, formato de 5 dígitos e exclusividade com `disciplina_id` (aplicar via SQL Editor).
- [x] T050 [US2] Adicionar `getItensQuadroDaTurma` em `src/lib/actions/quadro-aulas.ts`: turma puramente de Atividade Complementar usa `atividade_complementar_1..6` + catálogo INEP; demais usam disciplinas.
- [x] T051 [US2] Propagar `atividade_complementar_codigo` por `HorarioRow`, `AulaExtra`, `createQuadroAula`, `sincronizarHorarios`, `getExtrasDoQuadro` e `saveExtrasDoQuadro`, aceitando disciplina **ou** atividade por aula.
- [x] T052 [US2] Adaptar `celula-aula-popover.tsx` e `cadastro/page.tsx` para itens/tipo dinâmicos, professores por `atividades_ids` em complementar pura, rótulos “Atividade complementar/Selecione uma atividade” e persistência/reabertura das aulas.
- [x] T053 Validar `npx tsc --noEmit` e `npx next build` após as correções (build verde, 56 rotas).

---

## Phase 11: Correção pós-QA — encoding e Aulas Extras (2026-12-06)

**Purpose**: Restaurar o encoding de `quadro-aulas.ts` e tornar a detecção de sábado resiliente a variações de rótulo.

- [x] T054 [US4] Reverter o duplo encoding (UTF-8 ↔ Windows-1252) de `src/lib/actions/quadro-aulas.ts`, restaurando `Sábado`, `Terça-feira` e as mensagens de erro.
- [x] T055 [US4] Adicionar `normalizarRotuloDia`, `indiceDiaSemana` e `temDiaSemana` em `src/lib/quadro-calendario.ts` e usá-los em `gerarGradeHorarios` e `getContextoCalendarioTurma`.
- [x] T056 [US4] Usar `temDiaSemana` como fallback no cadastro e derivar `sabadosNoPeriodo`, `mostrarExtras` e `mostrarDicaSabado` do `temSabadoTurma` local.
- [x] T057 [US4] Validar `npx tsc --noEmit`, `npx next build` (56 rotas) e o cenário da turma 3º Ano A (Sábado letivo de 14/03/2026 dentro da vigência).

---

## Phase 12: Correção pós-QA — sábado fixo e frequência de extras (2026-12-06)

**Purpose**: Tornar a coluna de sábado uma programação fixa para sábados letivos, permitir exceções por data nas Aulas Extras e integrar a frequência das extras.

- [x] T058 [US4] Adicionar aviso no card da grade com a regra de precedência, tooltip no cabeçalho de sábado e badges “Substitui a grade”/“Segue a grade” por data no card de extras.
- [x] T059 [US4] Filtrar a grade de sábado por sábados letivos em `getAulasDaTurma` e `listarDiasComAula`; adicionar `datasComExtras` para substituição por data.
- [x] T060 [US4] Incluir sábados letivos e extras em `getEstatisticasFrequencia`; corrigir prioridade de eventos de calendário (recesso/não letivo vencem).
- [x] T061 [US4] Criar `quadro-aulas-consulta.ts` com resolução de disciplina grade/extras, horários ativos e extras do período; usar em Boletim e Rendimento.
- [x] T062 [US4] Reescrever `saveExtrasDoQuadro` para preservar IDs e bloquear alteração/remoção de aula extra com frequência.
- [x] T063 [US4] Exibir badge “Extra” na Frequência por Aula e validar `npx tsc --noEmit` + `npx next build`.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: T001–T002; sem dependências.
- **Foundational (Phase 2)**: T003–T009; depende do Setup e bloqueia todas as user stories.
- **User Stories (Phase 3–8)**: dependem de T009.
- **Polish (Phase 9)**: depende de todas as user stories concluídas.

### User Story Dependencies

| Story | Prioridade | Depende de | Observação |
|---|---|---|---|
| US1 — Reset | P1 | T009 | Só `cadastro/page.tsx` |
| US2 — Popover | P1 | T006, T007, T008, T009 | Cria componente novo + altera página |
| US6 — Calendário | P1 | T003, T004 | Compartilha página/action com US2; executar após US2 |
| US3 — Tabela | P2 | T020 | Depende da grade já editável do US2 |
| US4 — Aulas Extras | P2 | T005, T022 | Compartilha página com US6/US3 |
| US5 — TimePicker | P3 | T003 | Arquivo independente; pode rodar em paralelo |

**Ordem sugerida (single developer)**: T001 → T002 → T003 → T004 → T005 → T006 → T007 → T008 → T009 → T010–T013 → T014–T020 → T021–T027 → T028–T031 → T032–T036 → T037–T040 → T041–T046.

### Within Each User Story

- US1: T010 → T011 → T012 → T013.
- US2: T014 and T015 can start together; T016 depends T015; T017 → T018 → T019 → T020.
- US6: T021 and T022 can start together; T023 depends T022; T024/T025 depend T023; T026 → T027.
- US3: T028 → T029 → T030 → T031 (same file).
- US4: T032 → T033 → T034 → T035 → T036 (same file).
- US5: T037 → T038 → T039; T040 can run in parallel.

---

## Parallel Opportunities

- T002 and T003: different files after Setup.
- T014 and T015: page state vs new component.
- T021 (action) and T022 (page context): different files.
- T040 (catalog) with T037–T039 (component) — different files.
- US5 (T037–T040) can run in parallel with US1–US4 after T009; it does not change the `TimePicker` API.
- After all code: T041 and T045 can be started independently; T042 after T041; T043/T044 after T042.

## Parallel Example: User Story 2

```text
T014: Add horario_id to grid cell state in src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx
T015: Create src/components/quadro-aulas/celula-aula-popover.tsx
```

## Parallel Example: User Story 6

```text
T021: Add server date validation in src/lib/actions/quadro-aulas.ts
T022: Load calendar context in src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx
```

---

## Implementation Strategy

### MVP First

- **MVP estrito**: Phase 1 + Phase 2 + US1 (T001–T013). Entrega o reset confiável, mas ainda sem o ganho principal de preenchimento.
- **MVP recomendado**: adicionar US2 (T014–T020) para entregar o fluxo central de edição em até 2 cliques.
- **Antes de produção**: incluir US6 (T021–T027), pois a vigência incorreta afeta Diário/Fechamento/Rendimento.

### Incremental Delivery

1. Setup + Foundational → base de calendário, sincronização e bloqueio por frequência.
2. US1 → validar reset.
3. US2 → validar popover e conflito.
4. US6 → validar datas e badge.
5. US3 → validar layout 1366×768.
6. US4 → validar matriz de sábados.
7. US5 → validar `TimePicker`.
8. Polish → `tsc`, `build`, quickstart e regressões.

### Parallel Team Strategy

- **Dev A (página)**: US1 → US2 → US6 → US3 → US4, em sequência, por compartilharem `cadastro/page.tsx`.
- **Dev B (actions/helpers)**: T003–T009 e T021/T026; depois apoia revisão.
- **Dev C (UI independente)**: US5 (`time-picker.tsx`) + T040.
- **Dev D (validação)**: preparar dados do quickstart, evidências e regressões; executar após cada story.

---

## Notes

- A feature original não tinha migration; a correção pós-QA exige `supabase-migrations/patch_quadro_aulas_atividades_complementares.sql` (aplicar via SQL Editor). Nenhuma dependência npm nova.
- Atividades complementares são suportadas **somente** em turmas complementares puras; turmas curriculares/mistas seguem por disciplinas.
- O Diário de Classe/Frequência não foi estendido para atividades (escopo restrito ao Quadro).
- `useSearchParams` permanece para `editId`; não trocar por `useTabParams`.
- Comparar datas sempre por string `YYYY-MM-DD`.
- `horario_id` deve chegar ao payload para preservar IDs e evitar frequências órfãs.
- A coluna de sábado e o card são independentes: coluna depende da turma; card depende da turma + calendário + vigência.
- O `TimePicker` mantém a API atual; não alterar os tipos `Intervalo`/`AulaExtra`.
- Não há tarefas de teste automatizado; a validação autoritativa é `quickstart.md` + `tsc` + `next build`.
