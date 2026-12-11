---
description: "Task list — Faltas Justificadas (catálogo, Diário e lançamento em lote)"
---

# Tasks: Faltas Justificadas — Catálogo, Diário e Lançamento em Lote

**Input**: Design documents from `/specs/051-faltas-justificadas/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: Não há suíte automatizada no projeto e a spec não solicita TDD. A validação é por `npx tsc --noEmit`, `npx next build`, eslint e os cenários do `quickstart.md`.

**Organization**: tarefas agrupadas por história de usuário (P1 catálogo, P1 Diário, P2 lote, P3 cálculos) para implementação e teste independentes.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: pode rodar em paralelo (arquivos diferentes, sem dependência de tarefa incompleta)
- **[Story]**: história de usuário (US1–US4)
- Todas as tarefas incluem o caminho exato do arquivo

## Path Conventions

Projeto único Next.js: `src/` e `supabase-migrations/` na raiz do repositório.

---

## Phase 1: Setup (Infraestrutura compartilhada)

**Purpose**: helpers neutros e schema base que todas as histórias usam

- [X] T001 [P] Criar `src/lib/frequencia-regras.ts` com `classificarRegistroFrequencia(status, abonada)` (`P` = presença; `F` = falta; `FJ` + abono `true` = presença; `FJ` + `false`/`null` = falta justificada) e o tipo `FrequenciaAcumulada` reutilizável.
- [X] T002 [P] Criar `src/lib/justificativas-regras.ts` com utilitários puros: chave de aula/dia, interseção de intervalos (`periodosSobrepostos`), normalização/leitura de `snapshot_anterior`, montagem do snapshot a partir de um registro e resumo de impacto.
- [X] T003 Criar `supabase-migrations/justificativas_falta.sql` (parte 1): tabelas `academico_justificativas_falta` e `academico_justificativas_periodo`, colunas `justificativa_id`, `justificativa_observacao`, `justificativa_origem`, `justificativa_abonada`, `justificativa_periodo_id` e `snapshot_anterior` em `academico_frequencias_dia` e `academico_frequencias_aula`, checks, índices e trigger `updated_at`, conforme `data-model.md`.
- [X] T004 Editar `supabase-migrations/justificativas_falta.sql` (parte 2): funções `aplicar_justificativa_periodo(...)` e `remover_justificativa_periodo(...)` com advisory lock por aluno+turma, validação de sobreposição, snapshot do registro anterior e restauração, conforme `data-model.md` (depende de T003).
- [X] T005 [P] Criar `supabase-migrations/patch_recursos_justificativas.sql` com `INSERT INTO recursos` para `configuracoes.justificativas-falta` (módulo `Configurações`) e `gestao-academica.faltas-justificadas` (módulo `Gestão Acadêmica`), `ON CONFLICT DO NOTHING`.

---

## Phase 2: Foundational (Pré-requisitos bloqueantes)

**Purpose**: leitura compartilhada do catálogo e schema aplicado — precisa estar pronto antes de qualquer história

**⚠️ CRITICAL**: nenhuma história começa antes desta fase

- [X] T006 [P] Criar `src/lib/actions/justificativas-falta.ts` com `listarJustificativasAtivas(schoolId, pessoaId?)` e o helper de permissão que aceita **qualquer** um dos recursos `configuracoes.justificativas-falta`, `gestao-pedagogica.diario-classe.frequencia` ou `gestao-academica.faltas-justificadas` (visualizar), retornando `{ id, descricao, abona_falta }` ordenado por descrição.
- [ ] T007 Aplicar `supabase-migrations/justificativas_falta.sql` e `supabase-migrations/patch_recursos_justificativas.sql` no SQL Editor e registrar no `AGENTS.md` a pendência/estado (depende de T003–T005).

**Checkpoint**: schema aplicado e catálogo legível pelas três telas.

---

## Phase 3: User Story 1 — Catálogo de justificativas (Priority: P1) 🎯

**Goal**: manter o catálogo por escola com descrição, abono e situação, sem exclusão.

**Independent Test**: criar três justificativas (abonada, não abonada, inativa), filtrar por tipo/situação, editar abono com confirmação, inativar/reativar e conferir a lista e as permissões.

### Implementation

- [X] T008 [US1] Implementar em `src/lib/actions/justificativas-falta.ts` as actions `listarJustificativasFalta`, `criarJustificativaFalta`, `atualizarJustificativaFalta`, `inativarJustificativaFalta` e `reativarJustificativaFalta`, com `validarPermissaoEstrita`, validação de descrição, escopo de escola e auditoria (`registrarAuditoria`), conforme `contracts/justificativas-catalogo.md` (depende de T006).
- [X] T009 [P] [US1] Criar `src/components/justificativas/justificativa-form-dialog.tsx` com react-hook-form + zod, pills “Abona falta”/“Ativa”, textos informativos, botões Cancelar/Salvar/Salvar e continuar e `ConfirmDialog` ao alterar o abono.
- [X] T010 [P] [US1] Criar `src/components/justificativas/justificativa-filtros.tsx` com Select de escola (somente superadmin), pills de Tipo e Situação (`ClickablePill`, seleção única) e busca por descrição.
- [X] T011 [P] [US1] Criar `src/components/justificativas/justificativa-tabela.tsx` com tabela em `≥md` (Descrição, Tipo, Situação, Ações) e cartões em `<md`, `StatusBadge`, ações Editar/Inativar e `EmptyState` contextual.
- [X] T012 [US1] Criar `src/app/(app)/configuracoes/justificativas-falta/page.tsx` com `PageContainer`/`PageHeader`, filtros, card “Justificativas” com “Nova Justificativa” no topo direito, `Pagination` 10/pág e estados de carregamento/vazio, usando `useListagem`.
- [X] T013 [US1] Registrar o módulo em `src/lib/tab-routes.tsx` (`TAB_MODULES`, `MODULES`, `ROUTES` com `/configuracoes/justificativas-falta`) e o grupo “Configurações” em `src/lib/navegacao.tsx` com o recurso `configuracoes.justificativas-falta` (depende de T012).
- [X] T014 [US1] Ajustar em `src/app/(app)/configuracoes/justificativas-falta/page.tsx` e componentes de `src/components/justificativas/` a visibilidade por permissão (criar/editar), o estado “nenhuma justificativa” × “filtro sem resultado” e a confirmação de alteração de abono.

**Checkpoint**: catálogo funcional e auditado, independente do Diário e do lote.

---

## Phase 4: User Story 2 — Falta justificada no Diário (Priority: P1)

**Goal**: professor informa justificativa (ou deixa pendente), edita/exclui, e a coordenação pode ser somente leitura.

**Independent Test**: marcar FJ e cancelar (pendente), informar justificativa abonada e não abonada, excluir e conferir restauração do tipo anterior, reabrir justificativa inativa e de coordenação (somente leitura), testar em dia e em aula.

### Implementation

- [X] T015 [US2] Estender em `src/lib/actions/diario-classe.ts` os tipos `FrequenciaDia`/`FrequenciaAula` e as queries `listarFrequenciasDia`/`listarFrequenciasAula` para trazer justificativa, descrição, `inativa`, origem, abono, período, `pendente` e `bloqueada` (join com o catálogo).
- [X] T016 [US2] Ajustar `registrarFrequenciaDia` e `registrarFrequenciaAula` em `src/lib/actions/diario-classe.ts`: ao marcar FJ gravar `snapshot_anterior` (vazio ou `{status}`), manter pendência; ao sair de FJ limpar justificativa/snapshot; bloquear origem coordenação/secretaria; retornar `bloqueados`.
- [X] T017 [US2] Ajustar `registrarFrequenciaDiaLote` e `registrarFrequenciaAulaLote` em `src/lib/actions/diario-classe.ts` para particionar itens bloqueados, gravar somente os livres e devolver `{ quantidade, bloqueados }` com aula/dia.
- [X] T018 [P] [US2] Criar `src/lib/actions/diario-justificativas.ts` com `salvarJustificativaFrequencia` e `excluirJustificativaFrequencia` (restauração via snapshot, permissão `gestao-pedagogica.diario-classe.frequencia` editar, turma aberta e auditoria agregada), conforme `contracts/diario-justificativas.md`.
- [X] T019 [P] [US2] Criar `src/components/diario-classe/justificativa-dialog.tsx` com Select de ativas (atual inativa rotulada), Observação, prévia do tratamento, Salvar Justificativa/Excluir Justificativa e modo somente leitura “Justificada pela coordenação/secretaria”.
- [X] T020 [P] [US2] Criar `src/components/diario-classe/frequencia-bloqueada-dialog.tsx` listando aulas (disciplina, data, nº da aula) e dias (data) não alterados, com orientação para procurar a coordenação/secretaria.
- [X] T021 [US2] Integrar em `src/components/diario-classe/frequencia-por-dia.tsx`: item “Informar justificativa” no popover quando FJ, abertura automática do modal ao marcar FJ, indicador de pendência e diálogo de bloqueio no retorno dos salvamentos (depende de T015–T020).
- [X] T022 [US2] Integrar em `src/components/diario-classe/frequencia-por-aula.tsx` o mesmo fluxo de justificativa, pendência e bloqueio (depende de T015–T020).
- [X] T023 [US2] Estender `src/components/diario-classe/lista-presenca-mobile.tsx` com a ação “Justificativa” abaixo dos status quando FJ, exibindo pendência/descrição e respeitando `disabled` e origem coordenação.
- [X] T024 [US2] Ajustar `src/app/(app)/gestao-pedagogica/diario-classe/[turmaId]/page.tsx` (e componentes de frequência) para recarregar a célula após salvar/excluir justificativa e para exibir o alerta de itens bloqueados.

**Checkpoint**: professor justifica pelo Diário e não consegue alterar lançamentos da coordenação.

---

## Phase 5: User Story 3 — Lançamento por período (Priority: P2)

**Goal**: coordenação/secretaria justifica faltas por intervalo, com impacto, sobreposição e restauração.

**Independent Test**: lançar período em turma de Aula Dada e de Dia Letivo, incluindo feriado/fim de semana e data futura; conferir a confirmação com todas as aulas/dias e valores atuais; editar reduzindo o intervalo; excluir e conferir a restauração.

### Implementation

- [X] T025 [US3] Implementar em `src/lib/actions/faltas-justificadas.ts` as leituras `listarTurmasFaltas` (critério via matriz→método, escopo/vínculo), `listarAlunosFaltas` (somente matrícula ativa) e `listarPeriodosJustificativa` (descrição + inativa, sem N+1), com `validarPermissaoServer` e escopo de escola.
- [X] T026 [US3] Implementar no mesmo `src/lib/actions/faltas-justificadas.ts` o cálculo de elegibilidade e `simularPeriodoJustificativa`/`simularExclusaoPeriodo` (calendário ∩ funcionamento ∩ matrícula; aulas = quadro vigente ∩ horários ativos + extras; listas com valor atual), reaproveitando `carregarContextoCalendarioTurma`, `listarDiasDoIntervalo` e `carregarExtrasDoPeriodo`.
- [X] T027 [US3] Implementar no mesmo `src/lib/actions/faltas-justificadas.ts` `salvarPeriodoJustificativa` e `excluirPeriodoJustificativa`, recalculando no servidor, validando justificativa ativa (ou a atual do período), turma aberta e chamando as RPCs; registrar auditoria agregada com contagens (depende de T026).
- [X] T028 [P] [US3] Criar `src/components/faltas-justificadas/faltas-filtros.tsx` com escola (superadmin), ano letivo (padrão ativo), turma obrigatória e aluno opcional.
- [X] T029 [P] [US3] Criar `src/components/faltas-justificadas/justificar-faltas-dialog.tsx` com justificativa (ativas; atual inativa permitida na edição), observação, `DatePicker` inicial/final e validação de datas.
- [X] T030 [P] [US3] Criar `src/components/faltas-justificadas/impacto-substituicao-dialog.tsx` com contadores e listas completas roláveis (aulas com disciplina/data/nº e valor atual; dias com data e valor atual) e confirmação.
- [X] T031 [P] [US3] Criar `src/components/faltas-justificadas/periodos-aluno-lista.tsx` exibindo intervalo, justificativa (com “(inativa)”), observação, tipo (`StatusBadge`) e ações Editar/Excluir.
- [X] T032 [P] [US3] Criar `src/components/faltas-justificadas/aluno-faltas-card.tsx` com nome, número de chamada, ação “Justificar faltas” e a lista de períodos do aluno.
- [X] T033 [US3] Criar `src/app/(app)/gestao-academica/faltas-justificadas/page.tsx` com filtros, listagem apenas após turma, critério da turma visível, `EmptyState` por cenário, confirmações e `useListagem`.
- [X] T034 [US3] Registrar o módulo em `src/lib/tab-routes.tsx` (`faltas-justificadas`, rota `/gestao-academica/faltas-justificadas`) e o item no submenu de `src/lib/navegacao.tsx` com o recurso `gestao-academica.faltas-justificadas` (depende de T033).
- [X] T035 [US3] Ajustar a visibilidade por permissão (justificar/editar/excluir) e as mensagens de erro de sobreposição, período sem aulas/dias e turma fechada em `src/app/(app)/gestao-academica/faltas-justificadas/page.tsx` e componentes de `src/components/faltas-justificadas/`.

**Checkpoint**: coordenação lança, edita e exclui períodos com impacto completo e restauração.

---

## Phase 6: User Story 4 — Tratamento nos cálculos (Priority: P3)

**Goal**: abonada = presença; não abonada/pendente/legada = falta justificada, em todos os indicadores.

**Independent Test**: para o mesmo aluno, uma FJ abonada e uma não abonada; conferir totais iguais e corretos no Diário, Boletim, Rendimento, Painel do Aluno, Dashboard, Fechamento e Conselho; conferir o legado como falta até receber justificativa.

### Implementation

- [X] T036 [US4] Refatorar `src/lib/frequencia-calculo.ts` para usar `classificarRegistroFrequencia`, acrescentando `justificativa_abonada` ao tipo `RegistroFrequencia` e mantendo a assinatura pública de `acumularRegistrosFrequencia`.
- [X] T037 [P] [US4] Atualizar `src/lib/actions/boletim.ts` para selecionar `justificativa_abonada` em `calcularFrequenciaBoletim` e classificar via regra única.
- [X] T038 [P] [US4] Atualizar `src/lib/actions/dashboard.ts` (risco de evasão) para incluir `justificativa_abonada` nos selects e na classificação.
- [X] T039 [P] [US4] Atualizar `src/lib/actions/rendimento.ts` (frequência por período/aluno) para incluir `justificativa_abonada` nas consultas em lote e na janela.
- [X] T040 [P] [US4] Atualizar `src/lib/actions/fechamento-turma.ts` (`resolverFrequencias`) para classificar com abono.
- [X] T041 [P] [US4] Atualizar `src/lib/actions/conselho-classe.ts` (frequência por disciplina e por aluno) para classificar com abono.
- [X] T042 [P] [US4] Atualizar `src/lib/actions/painel-pessoa.ts` (`getFrequenciaGeral`, `getFrequenciaPorDisciplina`, `getHistoricoSistema`, `getResumoAluno`, `getIndicadoresAvaliados`) trocando contagens por `status` por agregação de linhas com a regra única.
- [X] T043 [US4] Atualizar `src/lib/actions/diario-classe.ts` (`agruparFrequencia`, usado pela aba Alunos) para classificar com abono (depende de T015–T017, mesmo arquivo).
- [X] T044 [P] [US4] Revisar `src/lib/actions/portal.ts` (comentário e agregação do Boletim) para refletir a nova semântica de FJ, sem lógica paralela.
- [X] T045 [US4] Varrer `src/` por `'FJ'`, `.in('status'` e contagens de presença para garantir que nenhum ponto ficou com a regra antiga; validar o comportamento legado (FJ sem justificativa = falta) conforme `research.md` D5.

**Checkpoint**: os seis indicadores coincidem e o legado é tratado como falta.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: acessibilidade, documentação e validação final

- [ ] T046 [P] Passar pelas telas novas e modais em 320/768/1366 px conferindo `PageHeader`, `ClickablePill`, `StatusBadge`, `EmptyState`, foco por teclado, `aria-pressed`/labels e ausência de rolagem horizontal (`src/app/(app)/configuracoes/justificativas-falta/page.tsx`, `src/app/(app)/gestao-academica/faltas-justificadas/page.tsx`, `src/components/diario-classe/justificativa-dialog.tsx`).
- [X] T047 [P] Atualizar o resumo do projeto em `AGENTS.md` com as decisões implementadas (tabelas, RPCs, regra de cálculo, módulos e recursos) e o estado das migrations.
- [X] T048 Executar `npx tsc --noEmit`, `npx next build` e eslint no repositório e corrigir o que for introduzido por esta feature.
- [ ] T049 Executar os cenários §1–§5 de `specs/051-faltas-justificadas/quickstart.md` e registrar os resultados.
- [X] T050 Revisar `supabase-migrations/justificativas_falta.sql` (índices, checks, grants das funções e idempotência) antes da aplicação final.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sem dependências.
- **Foundational (Phase 2)**: depende de T003–T005; bloqueia todas as histórias.
- **US1 (Phase 3)**: depende de T006 (leitura compartilhada) e de T001/T002.
- **US2 (Phase 4)**: depende de T006 e do schema; não depende de US1 (usa o catálogo já existente).
- **US3 (Phase 5)**: depende de T006, T001/T002 e das RPCs (T004); não depende de US1/US2.
- **US4 (Phase 6)**: depende de T001 e do schema; T043 depende de US2 (mesmo arquivo).
- **Polish (Phase 7)**: depende das histórias entregues.

### User Story Dependencies

- **US1 (P1)**: independente; entrega o catálogo.
- **US2 (P1)**: independente de US1; depende apenas do catálogo existir (pode ser semeado por SQL).
- **US3 (P2)**: independente de US1/US2; depende das RPCs e da leitura compartilhada.
- **US4 (P3)**: independente, exceto T043 (arquivo compartilhado com US2).

### Within Each Story

- Actions antes dos componentes; componentes antes da página; página antes do registro da navegação.
- T015 → T016 → T017 (mesmo arquivo); T018–T020 paralelos; T021–T023 depois de T018–T020.
- T025 → T026 → T027 (mesmo arquivo); T028–T032 paralelos; T033 depois deles; T034 depois de T033.

### Parallel Opportunities

- Setup: T001 ∥ T002; T005 ∥ T003.
- US1: T009 ∥ T010 ∥ T011.
- US2: T018 ∥ T019 ∥ T020.
- US3: T028 ∥ T029 ∥ T030 ∥ T031 ∥ T032.
- US4: T037 ∥ T038 ∥ T039 ∥ T040 ∥ T041 ∥ T042 ∥ T044.
- Polish: T046 ∥ T047.

---

## Parallel Example: User Story 3

```text
Task: "Criar src/components/faltas-justificadas/faltas-filtros.tsx"
Task: "Criar src/components/faltas-justificadas/justificar-faltas-dialog.tsx"
Task: "Criar src/components/faltas-justificadas/impacto-substituicao-dialog.tsx"
Task: "Criar src/components/faltas-justificadas/periodos-aluno-lista.tsx"
Task: "Criar src/components/faltas-justificadas/aluno-faltas-card.tsx"
```

## Parallel Example: User Story 4

```text
Task: "Atualizar src/lib/actions/boletim.ts"
Task: "Atualizar src/lib/actions/dashboard.ts"
Task: "Atualizar src/lib/actions/rendimento.ts"
Task: "Atualizar src/lib/actions/fechamento-turma.ts"
Task: "Atualizar src/lib/actions/conselho-classe.ts"
Task: "Atualizar src/lib/actions/painel-pessoa.ts"
```

---

## Implementation Strategy

### MVP First

1. Setup + Foundational (T001–T007).
2. US1 (T008–T014) + US2 (T015–T024).
3. **STOP e VALIDE**: catálogo e Diário independentes (quickstart §1–§2).
4. Para os critérios de aceite de cálculo, incluir US4 (T036–T045) antes de demonstrar números.

> O catálogo isolado (US1) já é um incremento entregável, mas o valor de negócio aparece com US1 + US2; US4 é obrigatório para os critérios de aceite de frequência e US3 para o lançamento em lote.

### Incremental Delivery

1. Setup + Foundational → schema e helpers.
2. US1 → catálogo (demo).
3. US2 → Diário com justificativa (demo).
4. US4 → indicadores corretos (validação de negócio).
5. US3 → lançamento em lote (coordenação/secretaria).
6. Polish → quickstart completo.

### Parallel Team Strategy

1. Time conclui Setup + Foundational.
2. US1 e US3 podem ser paralelas (arquivos distintos), com US2 em paralelo após T006.
3. US4 entra após T001 + schema; T043 aguarda US2.

---

## Notes

- [P] = arquivos diferentes e sem dependência de tarefa incompleta.
- Sem testes automatizados nesta feature; a validação é `tsc` + build + quickstart.
- Migrations são aplicadas manualmente via SQL Editor (T007) — registrar a data no `AGENTS.md`.
- Não criar exclusão definitiva de justificativa (apenas ativo/inativo).
- Não usar regra paralela de FJ: todo cálculo novo deve chamar `classificarRegistroFrequencia`.
