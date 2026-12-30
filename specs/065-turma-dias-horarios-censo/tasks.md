---

description: "Task list for Dias e Horários de Funcionamento da Turma e Regra do Censo (Campos 7 a 13)"
---

# Tasks: Dias e Horários de Funcionamento da Turma e Regra do Censo (Campos 7 a 13)

**Input**: Design documents from `/specs/065-turma-dias-horarios-censo/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/

**Tests**: O projeto não possui suíte automatizada e a spec não solicitou TDD; não há tarefas de teste automatizado. A verificação usa `tsc`, `eslint`, `next build`, smoke Node dos helpers puros e o QA manual do [quickstart.md](./quickstart.md).

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

- **Single project**: `src/` at repository root; migrations em `supabase-migrations/`; docs em `specs/065-turma-dias-horarios-censo/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Migration da coluna/backfill e base documental de execução

- [x] T001 Create migration `supabase-migrations/patch_turma_dias_horarios_censo.sql` with `ALTER TABLE turmas ADD COLUMN IF NOT EXISTS dias_mesmo_horario BOOLEAN NOT NULL DEFAULT TRUE;` and idempotent legacy backfill of `horario_domingo..horario_sabado` from `turnos[0]` + `dias_funcionamento` only when all seven `horario_*` columns are NULL and turno times are valid (`HH:MM`, hours 00–23, minutes multiple of 5, start < end), normalizing day labels (case/accents/`-feira`), preserving existing `horario_*` values, per [data-model.md](./data-model.md) §2
- [ ] T002 Apply `supabase-migrations/patch_turma_dias_horarios_censo.sql` via Supabase SQL Editor (or confirm it is applied in the target environment) and verify column `turmas.dias_mesmo_horario` and backfilled `horario_*` values using the SQL in [quickstart.md](./quickstart.md) §1.1; note this environment prerequisite in the delivery

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Módulo neutro de regras/cálculos, persistência validada nas actions de Turma, cópia e acessibilidade base das pills — MUST complete before any user story UI/Censo work

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [x] T003 [P] Create the pure neutral module `src/lib/turma-horarios.ts` (no `'use server'`, no Supabase/React) with types (`DiaSemanaChave`, `HorarioDia`, `HorariosPorDia`, `CampoHorarioTurma`, `CamposHorarioTurma`, `EntradaConfiguracaoHorarios`, `ErroConfiguracaoHorario`, `ErroHorarioCenso`, `TurmaHorarioResumo`), constants `DIAS_HORARIO` (Domingo→Sábado, fields 7→13), `CAMPOS_HORARIO_TURMA`, `REGEX_INTERVALO_HORARIO`, `MENSAGENS_HORARIO`, and functions `normalizarDiaHorario`, `validarHorarioHora`, `validarIntervaloHorario`, `validarIntervaloTexto`, `montarIntervalo`, `separarIntervalo`, `turnoPrincipal`, `calcularDuracaoMinutos`, `formatarMinutosHHMM`, `validarConfiguracaoHorarios`, `montarCamposHorarioTurma`, `resolverConfiguracaoHorarios`, `resolverResumoHorarios`, per [contracts/actions-turmas-horarios.md](./contracts/actions-turmas-horarios.md) §1 and [data-model.md](./data-model.md) §§3–5
- [x] T004 Update `src/app/(app)/gestao-turmas/turmas/TurmaForm.tsx` state/types to add `dias_mesmo_horario: boolean` (default `true`), `horarios_por_dia: HorariosPorDia`, loading via `resolverConfiguracaoHorarios(turma)` in `useEffect` getTurma, and reset on new form (extend `FormData`/`emptyForm` in `TurmaForm.tsx`; keep `turnos`/`dias_funcionamento` labels intact)
- [x] T005 Update `src/lib/actions/turmas.ts`: import neutral helpers; extend `Turma` type/createTurma/updateTurma payload types with `dias_mesmo_horario?: boolean` and `horario_domingo..horario_sabado?: string | null`; validate/normalize via `montarCamposHorarioTurma` in `createTurma` (before insert/auditoria) and `updateTurma` (merged `{ ...anterior, ...data }` before update), throwing the first canonical error message and persisting `dias_mesmo_horario` + all seven normalized `horario_*` fields (`null` for unselected days); preserve permissions, year validation (spec 064), existing matrix/activities validation, and audit behavior per [contracts/actions-turmas-horarios.md](./contracts/actions-turmas-horarios.md) §2
- [x] T006 [P] Update `src/lib/actions/turmas-copia.ts`: add `dias_mesmo_horario: boolean | null` to `TurmaRow` and copy `dias_mesmo_horario: turma.dias_mesmo_horario ?? true` in the insert payload (keep existing `horario_*` copies) per [contracts/actions-turmas-horarios.md](./contracts/actions-turmas-horarios.md) §5
- [x] T007 [P] Update `src/components/ui/pill-toggle.tsx` to expose `aria-pressed={active}` on each pill `<button>` (no visual change) so day and Sim/Não selections communicate accessible state per [contracts/ui-dias-horarios.md](./contracts/ui-dias-horarios.md) §4
- [x] T008 [P] Create smoke script/commands (Node/`npx tsx`, not committed as new framework) validating the contract assertions for `src/lib/turma-horarios.ts` listed in [quickstart.md](./quickstart.md) §2.1 (duration/HH:MM, invalid times, Sim/Não field assembly, weekly load, prefill, legacy default) and run `npx tsc --noEmit` + `npx eslint src/lib/turma-horarios.ts src/lib/actions/turmas.ts src/lib/actions/turmas-copia.ts src/components/ui/pill-toggle.tsx` until clean (baseline pre-existing findings only)

**Checkpoint**: Migration, neutral module and server-side validation/normalization ready — user story UI/Censo implementation can begin.

---

## Phase 3: User Story 1 - Configurar dias com um único horário para todos (Sim) (Priority: P1) 🎯 MVP

**Goal**: Consolidated card "Turnos e Dias de funcionamento" + subcard "Dias e Horários de Funcionamento" with Turno selection (time inputs via TimePicker), day pills, exclusive Sim/Não pills defaulting Sim, Sim highlight with shared Turno schedule, daily total and weekly load in HH:MM, and validated save.

**Independent Test**: In a new Turma, select Turno Matutino 07:00–11:30, mark Segunda–Sexta with Sim, verify highlight shows 07:00 às 11:30, Total por dia 04:30, Carga horária semanal 22:30; change end time to 12:00 and see 05:00/25:00 immediately; save, reopen and confirm persisted mode/days/totals and `horario_*` via SQL.

- [x] T009 [US1] Create `src/components/turmas/dias-horarios-funcionamento.tsx` (`'use client'`) with the subcard "Dias e Horários de Funcionamento" (tokens `border-border rounded-lg p-4 bg-card space-y-4`), day pills from `DIAS_HORARIO` (`PillToggleGroup multiple`, values `Domingo`, `Segunda-feira`, ...), title "Todos os dias com mesmo horário?" with exclusive pills `Sim`/`Não` (default Sim) and accessible grouping (`role="group"`/`aria-labelledby`), per [contracts/ui-dias-horarios.md](./contracts/ui-dias-horarios.md) §§2–3
- [x] T010 [US1] Implement the Sim branch in `src/components/turmas/dias-horarios-funcionamento.tsx`: compute summary with `resolverResumoHorarios`; render highlighted box (`bg-primary/5 border border-primary/20`, icon `aria-hidden`) stating "Todos os dias selecionados terão o mesmo horário de funcionamento: {início} às {fim}." with **Total por dia** and **Carga horária semanal** in `HH:MM` (`tabular-nums`); when no day or Turno time empty/invalid, show `bg-warning/10 border-warning/40` pending message and no numeric totals; handle no-days helper text "Selecione ao menos um dia de funcionamento para definir os horários." per [contracts/ui-dias-horarios.md](./contracts/ui-dias-horarios.md) §3.3
- [x] T011 [US1] Integrate in `src/app/(app)/gestao-turmas/turmas/TurmaForm.tsx`: replace the two cards "Turno da Turma" and "Dias de Funcionamento" with one card "Turnos e Dias de funcionamento" keeping Turno pills (`TURNOS_OPCOES`) and Horário Inicial/Final using official `TimePicker` (`aria-label` "Horário inicial do turno"/"Horário final do turno", required `*`, inline errors via neutral validation), and embed `<DiasHorariosFuncionamento>` below; lift `horarios_por_dia`/`dias_mesmo_horario` state and callbacks per [contracts/ui-dias-horarios.md](./contracts/ui-dias-horarios.md) §§2, 3.5
- [x] T012 [US1] Implement save integration in `src/app/(app)/gestao-turmas/turmas/TurmaForm.tsx` `handleSave`: call `montarCamposHorarioTurma` with current state (Turno, days, mode, per-day map); on error show `toast.error(erros[0].mensagem)`, reveal inline errors, and keep modal open; on success add `dias_mesmo_horario` and the seven normalized `horario_*` fields to the `payload` sent to `updateTurma`/`createTurma`; preserve existing validations (name, tipo, etapa, capacidade, dias, turno, matriz, atividades, disciplinas, formação técnica) per [contracts/ui-dias-horarios.md](./contracts/ui-dias-horarios.md) §3.6
- [ ] T013 [US1] Verify `src/lib/actions/turmas.ts` persistence path for Sim: save/reopen a Sim turma and confirm `dias_mesmo_horario = true`, selected days' `horario_*` equal `turno.horario_inicial-turno.horario_final`, unselected days are `null`, and audit entry includes diffs; inspect via SQL in [quickstart.md](./quickstart.md) §1.1 and fix any gaps in `TurmaForm.tsx`/`turmas.ts`

**Checkpoint**: US1 fully functional and testable independently (Sim mode highlight, totals, validation, persistence).

---

## Phase 4: User Story 2 - Configurar horários diferentes por dia (Não) (Priority: P1)

**Goal**: Mode "Não" lists only selected days with mandatory Horário Inicial/Final (`TimePicker`), shows each day's Duração, computes Carga Horária Semanal as sum in HH:MM (read-only field), validates all Censo time rules inline + save, and supports Sim↔Não prefill.

**Independent Test**: In a Turma, select "Não", mark Segunda/Quarta/Sexta, inform 07:00–11:30, 07:00–11:30, 07:00–10:00; verify Durações 04:30/04:30/03:00 and Carga Horária Semanal 12:00; delete one Fim and confirm save blocked with day-specific message; switch Sim→Não and confirm Turno time prefilled; save/reopen and confirm all values restored.

- [x] T014 [US2] Implement the Não branch in `src/components/turmas/dias-horarios-funcionamento.tsx`: list only selected days in Sunday→Saturday order with full label (`Segunda-feira`) + `*`, `TimePicker` Horário Inicial/Final per day (`aria-label` includes day/field, `aria-invalid` on invalid), inline errors (`role="alert"`) with canonical messages, `Duração` per day (`HH:MM` or `—`), and final **Carga Horária Semanal** as `Input readOnly` (`aria-label="Carga horária semanal"`, `font-mono tabular-nums`) showing `HH:MM` or pending `—` with helper text listing pending days; responsive stacking `<sm` and aligned grid `sm+` per [contracts/ui-dias-horarios.md](./contracts/ui-dias-horarios.md) §3.4
- [x] T015 [US2] Implement mode switching and day toggle behavior in `src/components/turmas/dias-horarios-funcionamento.tsx` + state wiring in `TurmaForm.tsx`: Sim→Não prefills each selected day with current Turno `horario_inicial`/`horario_final` when empty (editable); Não→Sim adopts Turno time for all selected days and hides per-day list, ignores per-day values in summary/payload; unchecking a day removes its row/contribution, rechecking preserves previously typed time if present; update summary immediately on every change; error handling when turno missing/invalid per [contracts/ui-dias-horarios.md](./contracts/ui-dias-horarios.md) §§3.2–3.5
- [x] T016 [US2] Verify client-side validation coverage for both Turno and per-day times in `TurmaForm.tsx`/`dias-horarios-funcionamento.tsx` against §4 of [data-model.md](./data-model.md): reject empty required fields, `7:00`/`07:0`, hours outside 00–23, minutes not multiple of 5 (`07:03`, `07:58`), start ≥ end (`11:30`–`07:00`, equal times), midnight crossing; show specific field/day messages and block save with zero persistence; ensure `TimePicker` accepts only 00–23 hours and 5-minute steps
- [ ] T017 [US2] Verify Não persistence/reopen and authoritative server validation: save a Não turma with distinct days, reopen and confirm exact mode/days/times/durations/weekly load; assert server `createTurma`/`updateTurma` rejects invalid/missing per-day times via smoke/direct action call without writing; confirm unselected `horario_*` saved as `null` and `dias_mesmo_horario = false` via SQL in [quickstart.md](./quickstart.md) §1.1

**Checkpoint**: US1 and US2 both work independently (Sim and Não configurations validated, calculated, persisted).

---

## Phase 5: User Story 3 - Impacto no Censo Escolar (Registro 20, campos 7 a 13) (Priority: P1)

**Goal**: Censo export/validation use exclusively the Turma's Dias e Horários de Funcionamento configuration; Presencial requires ≥1 valid day and validates sql time rules; Semipresencial/EAD exports all fields 7–13 null and never errors for internal config; duplicate-turma check uses same source; Quadro de Aulas no longer derives these fields.

**Independent Test**: Export Censo for a Presencial Sim turma (fields 7/13 empty, 8–12 `07:00-11:30`) and a Presencial Não turma (only configured days); export EAD with configured days/times and see fields 7–13 all empty and no validation error; remove all `horario_*` from a Presencial and confirm validation error on fields 7–13 pointing to Dias e Horários de Funcionamento; verify invalid legacy values (`7:00-11:30`, `07:03-11:30`, `11:30-07:00`, `07:00-25:00`) yield day/rule-specific errors; verify Quadro de Aulas changes do not affect fields 7–13.

- [x] T018 [US3] Extend `src/lib/turma-horarios.ts` with Censo helpers `ehMediacaoPresencial(tipoMediacao)`, `horariosParaCenso(turma)` (Presencial reads `horario_*` normalized non-empty, otherwise 7×null; non-Presencial always 7×null) and `validarHorariosCenso(turma)` (returns `ErroHorarioCenso[]` with `dia`, `campo`, `numeroCampo` 7–13, `regra`, `mensagem`, `valor`; general missing error on field 7 `horario_domingo` rule `Horários da turma`; per-day errors for format/hour/minutes/order) per [contracts/actions-turmas-horarios.md](./contracts/actions-turmas-horarios.md) §1 and [data-model.md](./data-model.md) §4
- [x] T019 [US3] Update `src/lib/actions/censo.ts`: remove the `quadro_aulas_horarios` query and `horariosPorTurma` map; update `buildRegistro20` signature/body to fill fields 7–13 from `horariosParaCenso(turma)` (empty string for null), keeping field order/count/separators and all other registrations unchanged per [contracts/actions-turmas-horarios.md](./contracts/actions-turmas-horarios.md) §3
- [x] T020 [US3] Update `src/lib/actions/censo-regras.ts` `validarRegistro20`: remove `quadroResult`/`horariosDerivados`/`DIA_MAP_TO_INEP`/old `HORARIO_REGEX` derivation; in each turma loop call `validarHorariosCenso(turma)` and add errors via `addErro(turma, erro.campo, erro.numeroCampo, erro.regra, erro.mensagem, erro.valor, 'horarios', erro.campo)`; remove the non-Presencial "Horários devem ser nulos" error branch; update duplicate-turma key (regra 12) to use `horariosParaCenso(turma).map(v => v ?? '').join(';')`; keep correction URL `/gestao-turmas/turmas?edit=<id>` per [contracts/actions-turmas-horarios.md](./contracts/actions-turmas-horarios.md) §4
- [ ] T021 [US3] Verify Censo export/validation end-to-end scenarios 3.9–3.11 of [quickstart.md](./quickstart.md): check Registro 20 line field positions (7–13) for Presencial Sim/Não and EAD; run validation for missing schedule and invalid legacy values via SQL; verify duplicate-turma rule uses configured horários; confirm `validarHorariosCoincidentes` reads populated `horario_*` (no code change) and `tsc`/`eslint` pass on altered Censo files

**Checkpoint**: US3 independently validated through Censo export/validation using the Turma configuration with Presencial and non-Presencial rules.

---

## Phase 6: User Story 4 - Preservar comportamento existente, dados herdados e cópia de turmas (Priority: P2)

**Goal**: Legacy turmas open as Sim with Turno times without retyping; saved Sim/Não restore exactly; Cópia de Turmas copies complete config (`dias_mesmo_horario` + `horario_*`); calendar/days and Quadro de Aulas remain intact; permissions/audit preserved.

**Independent Test**: Open a legacy turma (days + Turno filled, no per-day config after backfill or re-run migration) and see Sim/highlight/totals; save; copy a Não turma to another year and see preserved mode/days/times/load; confirm days work in calendar, Quadro de Aulas unchanged, audit logs diffs, unauthorized/unedited flows unchanged.

- [ ] T022 [US4] Verify legacy loading and backfill behavior per [quickstart.md](./quickstart.md) §3.8: run migration twice and confirm idempotency/no overwrite of existing `horario_*`; open legacy turma with days + valid Turno and confirm Sim + highlight/totals; simulate empty `horario_*` + valid Turno and confirm Sim pending/pre-fill behavior and save normalization; confirm legacy without Turno time shows pending message and blocks save until valid times are provided; fix `resolverConfiguracaoHorarios`/`TurmaForm` loading if any gap
- [ ] T023 [US4] Verify Cópia de Turmas per §3.12 of [quickstart.md](./quickstart.md) (`src/lib/actions/turmas-copia.ts`): copy a Não turma and a Sim turma between school years; confirm copied rows have identical `dias_mesmo_horario`, `dias_funcionamento`, `turnos`, and all seven `horario_*`; reopen copied turma and check mode/days/times/durations/weekly load; confirm Censo export of copy has same fields 7–13 (when applicable)
- [ ] T024 [US4] Verify preservation/integration per §3.13 and §3.15 of [quickstart.md](./quickstart.md): `dias_funcionamento` consumers (calendar/diário) still recognize days with unchanged labels; saving config does not write `quadro_aulas`/`quadro_aulas_horarios`; changing Quadro de Aulas does not change Censo fields 7–13; editing turma records audit diff on new columns; `toggleTurmaAtiva`/delete do not alter schedule; unauthorized/permission checks remain intact; existing create/edit flows (spec 064 year rule, matrix, activities, disciplines, professionals) show no regression

**Checkpoint**: All four user stories independently functional; legacy, copy and integrations preserved.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Accessibility/responsiveness, audit/cleanup and final quality gates

- [ ] T025 Validate responsive/dark mode/keyboard behavior on `src/components/turmas/dias-horarios-funcionamento.tsx` and `TurmaForm.tsx` per [contracts/ui-dias-horarios.md](./contracts/ui-dias-horarios.md) §§4 and [quickstart.md](./quickstart.md) §3.14: 320 px–1440 px without horizontal scroll, stacked Não rows on `<sm`, `flex-wrap`/`break-words` in Sim highlight, only design tokens compatible with `.dark`, focus-visible/tab order, `aria-pressed`/`aria-required`/`aria-invalid`/`role="alert"`/`aria-label` labels, keyboard operation of pills/TimePicker/readOnly field semantics; fix any issues found
- [ ] T026 Review accessibility/UX copy consistency (PE-905): ensure all labels/messages match the canonical texts in [data-model.md](./data-model.md) §4 and [contracts/ui-dias-horarios.md](./contracts/ui-dias-horarios.md) (card/subcard titles, Sim/Não question, "Total por dia", "Carga horária semanal", error/pending texts) and no hardcoded colors/hex or native styled controls were introduced in changed files
- [x] T027 Run final verification suite from [quickstart.md](./quickstart.md) §2/§2.1: `npx tsc --noEmit`, `npx eslint` on all new/changed files (`src/lib/turma-horarios.ts`, `src/components/turmas/dias-horarios-funcionamento.tsx`, `src/components/ui/pill-toggle.tsx`, `src/lib/actions/turmas.ts`, `src/lib/actions/turmas-copia.ts`, `src/lib/actions/censo.ts`, `src/lib/actions/censo-regras.ts`, `src/app/(app)/gestao-turmas/turmas/TurmaForm.tsx`), `npx next build`, and smoke Node assertions of the pure helpers; fix all new issues (baseline pre-existing lint findings only) and confirm build green
- [x] T028 Record completion notes/delivery prerequisites in feature docs if any assumption changed during implementation: migration `supabase-migrations/patch_turma_dias_horarios_censo.sql` must be applied via SQL Editor before test/deploy, QA scenarios 3.1–3.15 outcome, and update `AGENTS.md` summary only if implementation reveals a required deviation (keep scope minimal)

**Checkpoint**: All quality gates green; feature ready for QA/deploy after migration application.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: T001 → T002. T001 can start immediately; T002 requires T001 and target environment access.
- **Foundational (Phase 2)**: Depends on T001 (migration) for database operations; T003 starts after T001 (pure module can be written before apply). T004/T005 depend on T003; T006/T007/T008 parallelizable where noted. **Blocks all user stories** (especially T003/T004/T005; T006/T007/T008 can complete before/during early story work but are prerequisites for story 3/4 verification).
- **User Story 1 (Phase 3)**: Depends on Phase 2 (T003–T005, T007). T009 → T010, T011; T012 depends on T009–T011; T013 after T012.
- **User Story 2 (Phase 4)**: Depends on Phase 2 + US1 component/state shell (T009–T012) since both modes share the same subcard. T014–T017 sequential on same files (`dias-horarios-funcionamento.tsx`, `TurmaForm.tsx`).
- **User Story 3 (Phase 5)**: Depends on Phase 2 (T003); T018 → T019/T020 (T019 and T020 touch different files and can run in parallel after T018); T021 depends on T019/T020.
- **User Story 4 (Phase 6)**: Depends on Phase 2 + US1/US2 (for component verification) + US3 (for Censo copy verification T023/T024); T022–T024 can be done after respective story code; T024 depends on T021 for Censo independence check.
- **Polish (Phase 7)**: Depends on all desired user stories (T009–T024) and migration applied (T002).

### User Story Dependencies

- **User Story 1 (P1)**: after Foundational; no dependency on US2/US3 code for Sim MVP (Censo helpers T018 not required for US1 highlight/save, but migration T001/T002 + actions T005 are needed for persistence).
- **User Story 2 (P1)**: integrates into the same subcard created by US1 (T009–T012), so expects US1 component present; its own Não behavior/validation is independently testable.
- **User Story 3 (P1)**: depends only on Foundational (`turma-horarios.ts` base + persistence/backfill); can be developed in parallel with US1/US2 by another developer after T003/T005/T006/T001/T002 (Censo export/validation reading persisted `horario_*`).
- **User Story 4 (P2)**: verification of legacy/copy/integrations spans US1–US3; legacy open/backfill and copy can be tested after Phase 2 + US1, full verification after US3.

### Within Each User Story

- T003 pure module before T004/T005/T008; T009 subcard shell before T010/T011/T014/T015.
- T011/T012 parent integration after subcard props/callbacks exist.
- Censo helpers T018 before T019/T020; verify T021 after both.
- T027 final checks only after T028 docs? T027 before T028 (run tests then record).

### Parallel Opportunities

- **Setup/Foundational**: T001 and T003 can start together (migration file vs pure TS module). After T003: T004, T005, T006, T007 can be developed in parallel (different files) — T005/T004 both depend on T003 only; T006/T007 independent.
- **Parallel example (Foundational)**:
  - Task T004: `TurmaForm.tsx` state/loading
  - Task T005: `src/lib/actions/turmas.ts`
  - Task T006: `src/lib/actions/turmas-copia.ts`
  - Task T007: `src/components/ui/pill-toggle.tsx`
- **After Foundational**:
  - Developer/agent A: US1+US2 UI in `TurmaForm.tsx`/`dias-horarios-funcionamento.tsx` (T009–T017)
  - Developer/agent B: US3 Censo in `turma-horarios.ts` (helpers T018), `censo.ts` (T019), `censo-regras.ts` (T020)
  - Developer/agent C: US4 legacy/copy checks after relevant code (T022–T024) and docs verification
- **Parallel example (US3)**: after T018, run T019 (`censo.ts`) and T020 (`censo-regras.ts`) in parallel; T021 waits for both.
- **Polishing**: T025/T026 can run in parallel after UI complete; T027 after all code; T028 after T027.

---

## Parallel Example: User Story 1

```bash
# After Foundational (T003–T005, T007):
Task T009: Subcard shell `src/components/turmas/dias-horarios-funcionamento.tsx` (days + Sim/Não)
Task T011: Card consolidation + Turno TimePicker in `TurmaForm.tsx`
# T010 then completes Sim highlight in the subcard; T012 wires save payload in TurmaForm.
```

## Parallel Example: Foundational Phase

```bash
# After T003 (`src/lib/turma-horarios.ts`):
Task T004: TurmaForm.tsx state/loading types
Task T005: src/lib/actions/turmas.ts validation/persistence
Task T006: src/lib/actions/turmas-copia.ts copy field
Task T007: src/components/ui/pill-toggle.tsx aria-pressed
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1 (T001–T002): migration file and apply in test environment.
2. Complete Phase 2 (T003–T008): neutral helpers, form state, server validation, copy field optional, aria-pressed, smoke.
3. Complete Phase 3 (T009–T013): consolidated card + subcard Sim + TimePicker + save/persist.
4. **STOP and VALIDATE**: Run US1 quickstart scenarios 3.1, 3.2, 3.5 (Sim parts), 3.6, 3.7 (Sim), 3.8 (legacy Sim view) and confirm highlight/totals/save.
5. Demo/deploy with migration applied.

### Incremental Delivery

1. Setup + Foundational → foundation ready (`T001`–`T008`).
2. Add US1 (Sim) → test independently → MVP (T009–T013).
3. Add US2 (Não + per-day validation) → test independently → deploy/demo (T014–T017).
4. Add US3 (Censo export/validation) → test independently (T018–T021) → deploy/demo.
5. Add US4 (legacy/copy/integrations verification) → test independently (T022–T024).
6. Polish (T025–T028) → responsive/dark/keyboard checks, lint/tsc/build, smoke, delivery notes.

### Parallel Team Strategy

1. Team completes Setup + Foundational together (T001–T008).
2. Once Foundational is done:
   - Developer A: US1 + US2 UI (`dias-horarios-funcionamento.tsx`, `TurmaForm.tsx`)
   - Developer B: US3 Censo (`turma-horarios.ts` Censo helpers, `censo.ts`, `censo-regras.ts`)
   - Developer C: US4 legacy/copy/integration verification after UI/Censo blocks complete
3. Stories complete and integrate independently; polish/QA at end.

---

## Notes

- [P] tasks = different files, no dependencies; respect dependencies listed above.
- [Story] label maps task to the specific user story; Setup/Foundational/Polish have no story label.
- The migration `supabase-migrations/patch_turma_dias_horarios_censo.sql` must be applied via SQL Editor before runtime tests (project has no Supabase CLI); without it inserts/updates with `dias_mesmo_horario` fail.
- Keep `dias_funcionamento` values (`Domingo`, `Segunda-feira`, ...) and `turnos` JSON shape unchanged to avoid regressions in calendar/matriculas/diario/relatorios.
- Censo export and validation must call the same `src/lib/turma-horarios.ts` helpers; never derive fields 7–13 from `quadro_aulas_horarios`.
- No new npm deps, no new routes/permissions/tables, no new styled native controls; use design tokens and official components only.
- Run `npx tsc --noEmit`, targeted `npx eslint`, `npx next build`, Node smoke of pure helpers and quickstart QA scenarios before declaring done.
