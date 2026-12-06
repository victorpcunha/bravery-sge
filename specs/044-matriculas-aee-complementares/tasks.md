# Tasks: Matrículas em AEE e Atividades Complementares

**Input**: Design documents from `/specs/044-matriculas-aee-complementares/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/matriculas-actions.md`, `quickstart.md`

**Tests**: No test framework is configured for this feature and no tests were requested. Validation is manual via `quickstart.md`, `npx tsc --noEmit`, and `npx next build`.

**Organization**: Tasks are grouped by user story. US1, US2, and US3 are P1; US4 is P2. Apply `supabase-migrations/patch_matriculas_aee_complementares.sql` via SQL Editor before runtime validation.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no incomplete dependency)
- **[Story]**: US1, US2, US3, US4
- Every task includes the exact repository file path(s)

## Path Conventions

Single Next.js app: `src/`, `supabase-migrations/`, and `specs/044-matriculas-aee-complementares/` at repository root.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Create the migration and shared pure domain rules used by all stories.

- [X] T001 Create `supabase-migrations/patch_matriculas_aee_complementares.sql` with: `ALTER TABLE academico_matriculas ALTER COLUMN etapa_ensino_id DROP NOT NULL`; partial index `idx_matriculas_aluno_ano_ativa (aluno_id, ano_letivo_id, situacao) WHERE ativo = true`; and a `DO $$` block that finds the existing `faturamento_planos.valor_mensalidade >= 0` check via `pg_get_constraintdef`, drops it, and adds `valor_mensalidade > 0 NOT VALID`.
- [X] T002 [P] Create `src/lib/matriculas-regras.ts` with `CategoriaTurma`, `VinculoAtivoAluno`, `classificarTurma`, `exigeEtapa`, `permitePlanoIndividual`, `ehCurricular`, `nomesTurnos`, `listaDias`, `turnosConflitam`, `diasSobrepostos`, `descreverConflito`, and `validarPlanoMatricula`; classify all `tipos_turma` labels with `TIPO_TURMA_ROTULO_PARA_CODIGO`, precedence curricular (`6`/`9`) > AEE (`5`) > complementar (`4`) > `outra`, and keep legacy substring fallback.

**Checkpoint**: Migration and neutral rules exist; no UI or action imports them yet.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Server data shape and validations required before any story UI can work.

**⚠️ CRITICAL**: Complete before US1–US4. Do not duplicate turno/dia or classification logic in actions.

- [X] T003 Update `src/lib/actions/matriculas.ts`: make `Matricula.etapa_ensino_id` `string | null`; add `tipos_turma` and `dias_funcionamento` to the `Matricula.turma` type; select both in `getMatricula`; add `dias_funcionamento` to `getTurmasAtivas` (it already selects `tipos_turma`).
- [X] T004 Update `src/lib/actions/matriculas.ts`: replace local `classificarTurma`/turno/dia helpers with imports from `src/lib/matriculas-regras.ts`; change `createMatricula.etapa_ensino_id` to `string | null` and `updateMatricula.etapa_ensino_id` to `string | null | undefined`; in both, derive stage applicability, require stage only when `exigeEtapa`, and force `etapa_ensino_id`/`subetapa_id` to `null` when not applicable; in `validarRegraGeralMatricula`, add an explicit error when the new or existing turma has no turno, use `descreverConflito` in the error message, and keep same-turma + second-curricular blocks.
- [X] T005 Update `src/lib/actions/matriculas.ts`: add `getVinculosAtivosAluno(alunoId, anoLetivoId, ignoreMatriculaId?)` returning `VinculoAtivoAluno[]` from `src/lib/matriculas-regras.ts`, filtering `ativo=true`/`situacao='Ativo'`, including category, type code, turnos, dias, stage name, and ordering curricular first then turma name.
- [X] T006 [P] Update `src/lib/actions/faturamento.ts`: add `getResponsaveisDoAluno(alunoId)` reading `responsavel_alunos` with `principal`, and make `getResponsaveisDaMatricula(matriculaId)` delegate to it after resolving `aluno_id`.
- [X] T007 Update `src/lib/actions/faturamento.ts`: make `validarPlanoInput(input, dataInicio?)` delegate the pure rules to `validarPlanoMatricula` and require `valor_mensalidade > 0`, `dia_vencimento` 1–31, `mes_inicial`/`mes_final` 1–12 with final ≥ initial, and competências inside the calendar year of `dataInicio`; `criarPlanoIndividual` and `atualizarPlano` pass the matrícula's `data_inicio`; return field-specific Portuguese errors for the card.

**Checkpoint**: Server read/write contracts and plan validation are ready; stories can start.

---

## Phase 3: User Story 1 - Matricular aluno em turma sem etapa (Priority: P1) 🎯 MVP

**Goal**: AEE/complementar enrollments save without Etapa; curricular types still require it; the field communicates “Não Aplicável”.

**Independent Test**: Create one AEE turma and one complementar turma without etapa, enroll a student in each, confirm success; try a curricular turma without etapa and confirm the blocking message.

- [X] T008 [US1] Update `src/app/(app)/gestao-academica/matriculas/cadastro/content.tsx`: derive `exigeEtapa` from `classificarTurma`/`exigeEtapa` for the selected turma; only load etapas when required; clear `etapa_ensino_id`/`subetapa_id` when not required; disable both fields with placeholder “Não Aplicável” and omit the required asterisk; in `handleSave`, validate stage only when required and submit `null` for both otherwise.
- [X] T009 [US1] Update `src/app/(app)/gestao-academica/matriculas/page.tsx`: render `etapa || 'Não Aplicável'` in the list/card stage cell so AEE/complementar rows no longer display blank or `-`; keep curricular rows unchanged.

**Checkpoint**: US1 is independently testable and is the MVP.

---

## Phase 4: User Story 2 - Manter múltiplos vínculos sem conflito (Priority: P1)

**Goal**: Show the student's current links clearly and block only real turno + dias conflicts, with the same rule on client and server.

**Independent Test**: With CUR-MAT (seg/ter, Matutino), create AEE-VES (qua, Vespertino), COMP-MAT (qui, Matutino), COMP-VES (sex, Vespertino); then try COMP-SEG (seg, Matutino) and confirm the visible block and message; call the action directly to confirm the server also blocks.

- [X] T010 [P] [US2] Create `src/components/matriculas/resumo-vinculos-aluno.tsx` using `VinculoAtivoAluno[]`: group “Escolarização regular” (curricular) and “Atendimento complementar” (AEE/complementar), show turma, turno, dias and etapa, render `conflito` in a `role="alert"` block with icon + text, and stack cleanly at 360 px.
- [X] T011 [US2] Update `src/app/(app)/gestao-academica/matriculas/cadastro/content.tsx`: load `getVinculosAtivosAluno` when aluno/ano changes, render `ResumoVinculosAluno`, compute `descreverConflito` for the selected turma against current links, disable “Salvar”/“Salvar e continuar” while a known conflict exists, refresh links after create/update, and keep the server as the final barrier.

**Checkpoint**: US2 works with US1; existing curricular + AEE + two complementares coexist.

---

## Phase 5: User Story 3 - Configurar o faturamento por matrícula (Priority: P1)

**Goal**: AEE/complementar enrollment can create, edit, and remove its own plan without touching school billing config; paid installments are immutable.

**Independent Test**: Create AEE enrollment with pill Não and confirm no plan; repeat with Sim and confirm installments; edit value after marking one installment paid and confirm the paid row is unchanged while pending/overdue rows change; remove the plan and confirm the paid guard.

- [X] T012 [P] [US3] Create `src/components/matriculas/plano-cobranca-card.tsx` from `contracts/matriculas-actions.md`: render only when `permitePlanoIndividual`; pill Sim/Não; required Valor, Vencimento, Responsável, Mês inicial, Mês final; defaults from matrícula month, year-end month, and principal responsável; field errors with `aria-invalid` + `role="alert"`; `readOnly` for view-only; existing plan shows a summary and “Não” requires `ConfirmDialog`, blocked when any installment is paid; one column at 360 px.
- [X] T013 [US3] Rewrite `atualizarPlano` in `src/lib/actions/faturamento.ts`: merge the patch with the current plan and validate the merged input with `validarPlanoInput(merged, matricula.data_inicio)`; never update `pago`; preserve `isento`/`cancelado`; update plan-level `valor_mensalidade`, `dia_vencimento`, `responsavel_id`, `mes_inicial`, `mes_final`, `qtd_mensalidades`; update pending in-range rows (including derived “vencida”); cancel pending out-of-range rows; insert missing competencies as pending; number new rows after the highest existing `numero_parcela`; set `config_origem_id = null` when financial terms change; audit before/after.
- [X] T014 [US3] Update `src/lib/actions/faturamento.ts` with `excluirPlano(planoId, pessoaId?)`: require `faturamento.cobrancas` `excluir`, block when any installment is `pago`, audit `excluir` with plan + installments, and delete the plan (cascade). Also update `deleteMatricula` in `src/lib/actions/matriculas.ts` to query `faturamento_mensalidades` first and block deletion when any `pago` exists, including the plan snapshot in the audit.
- [X] T015 [US3] Update `carregarMatriculasElegiveis` in `src/lib/actions/faturamento.ts` to select `turma.tipos_turma` and exclude categories `aee`/`complementar` (codes `4`/`5`); keep curricular `6`/`9` following school config so `simularGeracao` and `gerarPlanosEmMassa` never create AEE/complementar plans in bulk.
- [X] T016 [US3] Create `src/lib/actions/matriculas-plano.ts` with `salvarMatriculaComPlano(input, pessoaId?)` per `contracts/matriculas-actions.md`: validate matrícula permission (create/edit), validate `faturamento.cobrancas` `criar`/`editar`/`excluir` only when `plano` is present, pre-validate type eligibility and all plan fields with `validarPlanoMatricula`, call `createMatricula`/`updateMatricula`, then `criarPlanoIndividual`/`atualizarPlano`/`excluirPlano`; `plano.configurar=false` in edit removes an existing plan with the paid guard; `plano` absent leaves an existing plan untouched; compensate a failed plan on create by deleting the new matrícula; on update failure keep the matrícula and return the retry warning.
- [X] T017 [US3] Update `src/app/(app)/gestao-academica/matriculas/cadastro/content.tsx`: render `PlanoCobrancaCard` after “Dados da Matrícula” only for eligible types and only when `faturamento.cobrancas.visualizar`; load `getPlanoPorMatricula` + `getResponsaveisDoAluno`; submit through `salvarMatriculaComPlano`; add “Salvar e continuar” (outline, create only) beside “Salvar”, which resets the form, links and card (pill Não, fields hidden) after success without navigating; keep edit navigation unchanged.
- [X] T018 [P] [US3] Update `src/components/faturamento/plano-dialog.tsx`: enforce `valor_mensalidade > 0` in the client (min/step and error text), surface `validarPlanoInput` messages, and keep the dialog usable for curricular exception plans created from Faturamento.
- [X] T019 [US3] Audit `src/app/(app)/gestao-academica/matriculas/cadastro/content.tsx` and `src/components/matriculas/plano-cobranca-card.tsx` at 360 px: one-column layout, visible labels, action buttons with minimum 44 px touch height, card after “Dados da Matrícula”, no horizontal overflow, and “Não Aplicável”/plan labels readable in light and dark modes.

**Checkpoint**: US3 creates/edits/removes per-enrollment plans and never changes paid rows or bulk generation.

---

## Phase 6: User Story 4 - Matrícula de referência em Documentos e Portal (Priority: P2)

**Goal**: Every document/Portal consumer chooses the curricular active enrollment first, then an active link, and renders a missing stage as “Não Aplicável”.

**Independent Test**: For a student with curricular + AEE + complementar, emit Declaração, Ficha and Boletim and open the Portal; confirm turma/etapa/ano are from the curricular. Repeat with AEE-only and confirm “Não Aplicável”.

- [X] T020 [US4] Create `src/lib/actions/matricula-referencia.ts` with `buscarMatriculaReferencia({ alunoId, anoLetivoId?, schoolId?, apenasAtivas? })` and `buscarMatriculasReferencia(alunoIds, anoLetivoId, schoolId)`: select all candidates with turma `tipos_turma`, active flag, `dias_funcionamento`, and `etapa.etapa_nome`; classify with `classificarTurma`; sort curricular first, then active, then `data_matricula DESC`, then `created_at DESC`; return `etapa_nome: string | null`.
- [X] T021 [P] [US4] Update `src/lib/actions/documentos.ts`: use `buscarMatriculasReferencia` in `buscarAlunosPorAnoLetivo` dedupe, `getDadosDeclaracaoMatricula`, and `getDadosFichaIndividual`; keep error propagation; do not select an AEE link when a curricular exists.
- [X] T022 [P] [US4] Update `src/lib/actions/boletim.ts`: resolve the enrollment with `buscarMatriculaReferencia` in `getPeriodosBoletim` and `getDadosBoletim`; keep the existing numeric-evaluation block on the referenced curricular instead of falling back to another link.
- [X] T023 [P] [US4] Update `src/lib/actions/historico-escolar.ts`: choose one representative per ano using `buscarMatriculaReferencia` with `apenasAtivas: false`, prioritizing curricular and preserving closed/inactive history rows.
- [X] T024 [P] [US4] Update `src/lib/actions/portal.ts`: use `buscarMatriculaReferencia` in `validarVinculoPortal`/`getSessaoPortal`/`buscarMatriculaVigente` after filtering by the slug school, so a newer link in another school cannot hide an active local link; accept AEE/complementar-only students with null stage.
- [X] T025 [P] [US4] Update PDF renderers `src/components/documentos/declaracao-matricula.tsx`, `src/components/documentos/ficha-individual-aluno.tsx`, `src/components/documentos/boletim-escolar.tsx`, and `src/components/documentos/historico-escolar.tsx` to render `etapa_nome || 'Não Aplicável'` and never print `undefined`, `null`, or an empty stage.
- [X] T026 [P] [US4] Update `src/app/(app)/gestao-academica/matriculas/page.tsx`, `src/components/painel-pessoa/card-historico.tsx`, and `src/components/portal/trocar-aluno-modal.tsx` to use the same “Não Aplicável” fallback for stage and to keep school-scoped reference data.

**Checkpoint**: US4 is independent after Foundational and does not change Documentos/Portal permission behavior.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Censo consistency, static validation, and end-to-end acceptance.

- [X] T027 Update `src/lib/actions/censo-regras.ts` so `validarVinculosAluno` classifies escolarização by `classificarTurma`/type code (excluding `4`/`5`) instead of “etapa não vazia”; keep the 4 escolarizações / 2 não técnicas / 4 AEE-complementar limits, and smoke-check `src/lib/actions/censo.ts` R60 stage derivation without changing the layout.
- [X] T028 Run `npx tsc --noEmit` against `tsconfig.json` after all `src/` changes; fix type errors without changing the contracts in `specs/044-matriculas-aee-complementares/contracts/matriculas-actions.md`.
- [X] T029 Run `npx next build` using `package.json`; confirm all routes compile with the new nullable stage, `matriculas-plano.ts`, and `matricula-referencia.ts`.
- [ ] T030 Execute `specs/044-matriculas-aee-complementares/quickstart.md` §1–§6 against the applied migration; record pass/fail, SQL checks, and any environment blockers in the feature notes.
- [X] T031 Update `AGENTS.md` project summary with the completed 044 behavior, migration name, new actions/components, and verification commands; keep the SPECKIT block pointing to `specs/044-matriculas-aee-complementares/`.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies; T001 and T002 can run in parallel.
- **Foundational (Phase 2)**: Depends on T001/T002; T003–T005 are sequential in `src/lib/actions/matriculas.ts`; T006 can run parallel with T003; T007 follows T006 in `src/lib/actions/faturamento.ts`.
- **US1 (Phase 3)**: Depends on T003/T004; T008 then T009 (T008 is the MVP UI).
- **US2 (Phase 4)**: Depends on T005 and US1 for end-to-end AEE creation; T010 can be built while T011 waits for T005/T008.
- **US3 (Phase 5)**: Depends on T004/T006/T007 and US1; order T013/T014 before T016; T017 depends on T012/T016; T018 can run after T013/T014; T019 follows T017.
- **US4 (Phase 6)**: Depends only on T003/T005; T021–T026 can run in parallel after T020, independently of US1–US3.
- **Polish (Phase 7)**: Depends on all desired stories; T028/T029 after T027 and code changes; T030 after migration + build; T031 last.

### User Story Dependencies

- **US1 (P1)**: No dependency on US2–US4; MVP.
- **US2 (P1)**: Conflict core is independent; end-to-end needs US1 to create AEE/complementar rows.
- **US3 (P1)**: Needs US1 for eligible enrollment; plan card is hidden without `faturamento.cobrancas.visualizar`.
- **US4 (P2)**: Independent after Foundational; can be developed in parallel with US2/US3 by a different developer.

### Within Each Story

- Types/helpers before actions.
- Server validation before UI wiring.
- Components before page integration.
- Client validation is complementary; server remains authoritative.

---

## Parallel Opportunities

- `T001` + `T002`: migration and neutral rules.
- `T003` + `T006`: matrícula types and responsáveis action (different files).
- `T010` + `T011`: US2 component and page wiring can overlap after T005, but T011 needs T010.
- `T012` + `T013`: plan card and plan-update rewrite (different files).
- `T021`–`T024`: Documentos, Boletim, Histórico, and Portal consumers (different files).
- `T025` + `T026`: PDFs and list/Portal UI fallbacks (different files).
- `T028` + `T029` only after code freeze; run sequentially if machine resources are limited.

## Parallel Example: User Story 4

```text
Task: "Update documentos.ts reference resolver"
Task: "Update boletim.ts reference resolver"
Task: "Update historico-escolar.ts reference resolver"
Task: "Update portal.ts reference resolver"
```

## Parallel Example: User Story 3

```text
Task: "Create plano-cobranca-card.tsx"
Task: "Rewrite atualizarPlano in faturamento.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. Complete Phase 1 + Phase 2.
2. Complete US1 (T008–T009).
3. Stop and validate T008 against the AEE/complementar/curricular scenarios.
4. Deploy/demo the unblocked enrollment flow.

### Incremental Delivery

1. Foundation + US1 → AEE/complementar enrollment works.
2. US2 → multiple links are safe and visible.
3. US3 → per-enrollment billing with paid-installment protection.
4. US4 → documents/Portal always use the correct reference.
5. Polish → Censo consistency, build, and quickstart acceptance.

### Notes

- No new npm dependencies, tables, permission resources, or migrations beyond T001.
- Apply T001 via SQL Editor before T030; legacy zero-value plans remain readable but cannot be newly created.
- Keep the unrelated working-tree changes in `src/app/(app)/gestao-turmas/turmas/TurmaForm.tsx` and `src/lib/actions/turmas.ts` out of this feature's commits.
