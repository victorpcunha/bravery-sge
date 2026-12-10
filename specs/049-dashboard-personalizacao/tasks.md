# Tasks: Dashboard — Aba Fixa, Cabeçalho Enxuto e Personalização por Profissional

**Input**: Design documents from `/specs/049-dashboard-personalizacao/`

**Prerequisites**: `plan.md` (required), `spec.md` (required), `research.md`, `data-model.md`, `contracts/dashboard-ui.md`, `specs/049-dashboard-personalizacao/quickstart.md`

**Tests**: não solicitados. O repositório não possui runner de testes; a validação é feita por gates (`tsc`, `next build`, `eslint`) e pelo roteiro manual de `specs/049-dashboard-personalizacao/quickstart.md`.

**Organization**: tarefas agrupadas por user story para implementação e validação independentes. As histórias P1 formam o núcleo; as P2 completam a remoção da Frequência, o Risco de Evasão e a responsividade.

## Path Conventions

Projeto único Next.js (App Router): telas em `src/app/(app)/...`, lógica em `src/lib/actions/`, componentes oficiais em `src/components/`, migrations em `supabase-migrations/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: registrar a linha de base e confirmar contratos antes de editar.

- [ ] T001 [P] Registrar a linha de base de qualidade (executar `npx tsc --noEmit`, `npx next build` e `npx eslint "src/app/(app)/(auth)/page.tsx" "src/components/dashboard" "src/components/tabs" "src/lib/actions/dashboard.ts" "src/lib/tab-routes.tsx"`) e anotar os achados pré-existentes para comparação ao final
- [x] T002 [P] Revisar `specs/049-dashboard-personalizacao/contracts/dashboard-ui.md`, `specs/049-dashboard-personalizacao/data-model.md` e `specs/049-dashboard-personalizacao/quickstart.md`, confirmando IDs canônicos das 14 visualizações, o mapa de permissões e os textos de tooltip antes de alterar o código
- [x] T003 [P] Confirmar os padrões reutilizáveis — `ClickablePill` (`src/components/ui/clickable-pill.tsx`), `Tooltip` (`src/components/ui/tooltip.tsx`), `ModernTabs` (`src/components/ui/modern-tabs.tsx`), `TabProvider` (`src/components/tabs/tab-provider.tsx`) e `PageSection` (`src/components/layout/page-section.tsx`) — sem introduzir dependência npm nova

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: migration, registry, acumulador de frequência e contratos de action compartilhados por várias histórias.

**⚠️ CRITICAL**: nenhuma story que dependa de dados/configuração pode começar sem T004–T009. T010–T011 são independentes.

- [x] T004 Criar `supabase-migrations/dashboard_personalizacao.sql` com a tabela `dashboard_preferencias` (unique `pessoa_id, visualizacao_id`, índice, trigger `update_updated_at_column`, RLS habilitado) e as funções `dashboard_kpis`, `dashboard_alunos_por_etapa`, `dashboard_aniversariantes` e `dashboard_ocupacao_por_turma`, conforme `data-model.md` §1–§2
- [ ] T005 Aplicar `supabase-migrations/dashboard_personalizacao.sql` no SQL Editor do Supabase e validar as 4 funções com `SELECT * FROM dashboard_kpis('<ESCOLA>', '<ANO>')`, `dashboard_alunos_por_etapa(...)`, `dashboard_aniversariantes(..., <MES>)` e `dashboard_ocupacao_por_turma(...)`; registrar os totais para o quickstart
- [x] T006 [P] Criar `src/lib/dashboard-config.ts` com `DashboardTabId`, `DASHBOARD_TABS` (Visão Geral, Acadêmico, Alertas), `DASHBOARD_VISUALIZATIONS` (14 itens), `DASHBOARD_VISUALIZATION_IDS`, permissões por recurso e tooltips, conforme `contracts/dashboard-ui.md` §2
- [x] T007 [P] Criar `src/lib/frequencia-calculo.ts` com `acumularRegistrosFrequencia(registros, criterio, horariosAtivos)` (P/FJ presença; F/FJ falta; FJ nos dois) e refatorar `calcularFrequenciaBoletim` em `src/lib/actions/boletim.ts` para usá-lo sem alterar o retorno
- [x] T008 Adicionar `getDashboardPreferencias(pessoaId)` e `salvarDashboardPreferencias(pessoaId, itens)` em `src/lib/actions/dashboard.ts`, validando IDs contra `DASHBOARD_VISUALIZATION_IDS`, pessoa existente, `ativo` booleano e `revalidatePath('/')` no sucesso (depende de T006)
- [x] T009 Refatorar `getDashboardData(schoolId, pessoaId)` em `src/lib/actions/dashboard.ts` para resolver o ano letivo ativo, resolver permissões no servidor (`people.is_super_admin` / `getPermissoesPorPessoa`), retornar vazio sem escola/ano e remover `frequenciaMedia`/`frequenciaPorTurma` do DTO (depende de T004 e T006)
- [x] T010 [P] Remover o `getDashboardData` duplicado/morto de `src/lib/actions/schools.ts` (linhas 235–251) e confirmar que nenhum arquivo o importa de `schools.ts`
- [x] T011 [P] Em `src/components/dashboard/chart-helpers.tsx`, adicionar `ChartInfoTooltip` (ícone `Info` + `Tooltip`) e remover `CHART_SINGLE_BAR_GRADIENT_ID`; manter `SemanticLegend`, `truncateLabel` e `useIsMobile`

**Checkpoint**: migration aplicada, registry pronto, preferências persistíveis, acumulador de frequência compartilhado e `getDashboardData` com recorte de ano/permissão.

---

## Phase 3: User Story 1 - Dashboard fixo e limite de 7 abas (Priority: P1) 🎯 MVP

**Goal**: Dashboard sempre presente, sem fechar e fora do limite; 6 abas de trabalho + Dashboard.

**Independent Test**: abrir 6 módulos, tentar o 7º e fechar todas as abas de trabalho; o Dashboard permanece e não tem X.

### Implementation for User Story 1

- [x] T012 [P] [US1] Substituir `MAX_TABS = 6` por `MAX_WORK_TABS = 6` em `src/lib/tab-routes.tsx`, mantendo `HOME_MODULE` exportado
- [x] T013 [US1] Atualizar `src/components/tabs/tab-provider.tsx` para contar apenas abas com `module !== HOME_MODULE`, bloquear a 7ª aba de trabalho com toast ("Limite de 6 abas de trabalho atingido. Feche uma aba para abrir outra.") e fazer `closeTab(HOME_MODULE)` retornar `null` sem alterar o estado (depende de T012)
- [x] T014 [P] [US1] Atualizar `src/components/tabs/tab-bar.tsx` para renderizar o botão de fechar apenas quando `tab.module !== HOME_MODULE`, mantendo o foco/aria da aba
- [ ] T015 [US1] Validar US1 em `specs/049-dashboard-personalizacao/quickstart.md` §3: abrir 6 módulos, tentar o 7º, fechar uma aba, fechar todas e reabrir o Dashboard pelo menu

**Checkpoint**: US1 funcional e testável isoladamente.

---

## Phase 4: User Story 2 - Cabeçalho enxuto e configuração acessível (Priority: P1)

**Goal**: cabeçalho plano com data, nome do profissional, escola em destaque, ano letivo, botão de configuração e filtro de escola apenas para superadmin.

**Independent Test**: abrir o Dashboard em desktop/mobile e conferir ausência de card lilás, sombra, subcards e atalhos; presença da linha divisória, do destaque da escola, do botão e do select de superadmin.

### Implementation for User Story 2

- [x] T016 [P] [US2] Reescrever `src/components/dashboard/dashboard-hero.tsx` como `<header>` plano (`border-b border-border pb-5 mb-6`), sem `bg-secondary`, `rounded-2xl`, `shadow-sm` e sem `QUICK_ACTIONS`; exibir data, "Olá, {nome}", escola em destaque, ano letivo/aviso, `Select` de escola para superadmin e `Button variant="outline"` "Configuração do Dashboard" com `Settings2` e `min-h-[44px]`
- [x] T017 [P] [US2] Atualizar `src/app/(app)/(auth)/page.tsx` para usar `nomeCompleto` do `useAuth` (não o prefixo do e-mail), remover os imports/renderização dos atalhos e passar `onOpenConfig` ao cabeçalho
- [x] T018 [US2] Revisar os estados do cabeçalho em `src/components/dashboard/dashboard-hero.tsx` e `src/app/(app)/(auth)/page.tsx`: superadmin sem escola, escola única, escola sem ano letivo ativo e mobile/desktop
- [ ] T019 [US2] Validar US2 em `specs/049-dashboard-personalizacao/quickstart.md` §4, incluindo a abertura do modal de configuração (o conteúdo do modal é validado na US3)

**Checkpoint**: US2 funcional; o botão de configuração abre o modal (placeholder até a US3).

---

## Phase 5: User Story 3 - Configuração individual por abas, com permissão prevalecendo (Priority: P1)

**Goal**: modal por abas gerado do registry, pills Ativo/Inativo, pendências preservadas, salvar/cancelar e bloqueio por permissão.

**Independent Test**: desativar itens em abas diferentes, navegar, salvar, recarregar, cancelar e conferir item bloqueado em perfil parcial.

### Implementation for User Story 3

- [x] T020 [US3] Criar `src/components/dashboard/dashboard-config-dialog.tsx` com `Dialog` (`max-w-2xl`, `p-0 gap-0`, header/body/footer), `Tabs` geradas de `DASHBOARD_TABS`, `draft` único, `ClickablePill` Ativo/Inativo, item bloqueado com `Lock` + `Tooltip`, Salvar/Cancelar e estados de erro/carregamento
- [x] T021 [US3] Integrar o modal em `src/app/(app)/(auth)/page.tsx`: carregar `getDashboardPreferencias(pessoaId)`, abrir/fechar, salvar via `salvarDashboardPreferencias`, atualizar o estado e exibir toast de sucesso/erro
- [x] T022 [US3] Calcular permissões no cliente em `src/app/(app)/(auth)/page.tsx` com `usePermissoes(schoolId)` + `DASHBOARD_VISUALIZATIONS` (`permissions.every(p => pode.visualizar(p.recurso))`), passando o mapa ao modal e aplicando `visivel(id) = (preferencias[id] ?? defaultActive) && permissao[id]`
- [ ] T023 [US3] Validar US3 em `specs/049-dashboard-personalizacao/quickstart.md` §5: primeira configuração, pendências entre abas, salvar, recarregar, cancelar, item bloqueado, perfil parcial e isolamento entre profissionais

**Checkpoint**: US3 funcional; a configuração individual está persistida e a permissão prevalece.

---

## Phase 6: User Story 4 - Visão Geral enxuta, com KPIs em faixa única e aniversariantes completos (Priority: P1)

**Goal**: remover os cards de frequência, criar a faixa única de KPIs com tooltips, aniversariantes top 5 + modal e ocupação sem "taxa".

**Independent Test**: abrir a Visão Geral e conferir ausência dos cards de frequência, faixa única com 4 KPIs e tooltips, top 5 + modal pesquisável/ordenável e gráfico de ocupação sem "taxa" com espaçamento/tooltip.

### Implementation for User Story 4

- [x] T024 [P] [US4] Criar `src/components/dashboard/dashboard-kpi-strip.tsx` com um card único (`grid grid-cols-2 lg:grid-cols-4 gap-px bg-border`), células `bg-card`, ícone, valor `text-[28px] font-bold tabular-nums`, label e info tooltip; renderizar apenas os KPIs ativos/permitidos na ordem Alunos, Matrículas Ativas, Docentes, Turmas Ativas
- [x] T025 [P] [US4] Atualizar `src/components/dashboard/aniversariantes-list.tsx` para receber a lista completa, exibir no máximo 5 ordenados por dia, abrir `Dialog` "Ver todos" com nome/turma/data, `SearchInput` por nome, ordenação por dia (asc/desc) e estados vazios distintos
- [x] T026 [P] [US4] Atualizar `src/components/dashboard/ocupacao-por-turma-chart.tsx`: remover `<Legend>` "taxa", mover `SemanticLegend` para fora da área fixa com `mt-4`, adicionar `ChartInfoTooltip` e domínio X dinâmico (`max(120, dataMax arredondado)`)
- [x] T027 [US4] Em `src/lib/actions/dashboard.ts`, implementar os dados da Visão Geral: `dashboard_kpis` via RPC, `dashboard_aniversariantes` via RPC (mês atual), `dashboard_ocupacao_por_turma` via RPC, calcular `ocupacao` (soma capacidade/matrículas) e retornar a lista completa de aniversariantes
- [x] T028 [US4] Atualizar `src/app/(app)/(auth)/page.tsx` (Visão Geral): remover `FrequenciaHeroCard`, compor `DashboardKpiStrip`, `AniversariantesList`, `OcupacaoCard` e `OcupacaoPorTurmaChart`, aplicando a visibilidade da US3
- [ ] T029 [US4] Validar US4 em `specs/049-dashboard-personalizacao/quickstart.md` §6 e §10.1–§10.4: KPIs, tooltips, top 5, modal, busca, ordenação, ocupação e comparativo SQL

**Checkpoint**: US4 funcional; a Visão Geral está enxuta e os números conferem com o SQL.

---

## Phase 7: User Story 5 - Aba Acadêmico com leitura única e contagem correta (Priority: P1)

**Goal**: cor única sem degradê, tooltip em todos os gráficos e Alunos por Etapa baseado em matrículas curriculares ativas.

**Independent Test**: abrir a aba Acadêmico, conferir cor única/tooltips e comparar a soma de Alunos por Etapa com o total de matrículas curriculares ativas.

### Implementation for User Story 5

- [x] T030 [P] [US5] Atualizar `src/components/dashboard/alunos-por-etapa-chart.tsx`: remover `linearGradient`, usar `fill="var(--primary)"` e adicionar `ChartInfoTooltip` com o texto do registry
- [x] T031 [P] [US5] Atualizar `src/components/dashboard/alunos-por-tipo-chart.tsx`: remover `linearGradient`, usar `fill="var(--primary)"` e adicionar `ChartInfoTooltip`
- [x] T032 [P] [US5] Atualizar `src/components/dashboard/alunos-por-deficiencia-chart.tsx`: remover `linearGradient`, usar `fill="var(--primary)"` e adicionar `ChartInfoTooltip`
- [x] T033 [P] [US5] Atualizar `src/components/dashboard/alunos-por-transtorno-chart.tsx`: remover `linearGradient`, usar `fill="var(--primary)"` e adicionar `ChartInfoTooltip`
- [x] T034 [P] [US5] Atualizar `src/components/dashboard/alunos-por-turno-chart.tsx`: manter a pizza, usar `var(--primary)` com opacidades por fatia (sem degradê) e adicionar `ChartInfoTooltip`
- [x] T035 [US5] Em `src/lib/actions/dashboard.ts`, implementar `alunosPorEtapa` via `dashboard_alunos_por_etapa` e adicionar `.eq('school_id', schoolId)` + `.eq('ano_letivo_id', anoId)` nas queries de Tipo, Deficiência, Transtorno e Turno, garantindo que `aluno_id` seja selecionado quando usado em `Set`
- [x] T036 [US5] Atualizar `src/app/(app)/(auth)/page.tsx` (Acadêmico): renderizar somente os gráficos ativos/permitidos e passar o `tooltip` correspondente do registry
- [ ] T037 [US5] Validar US5 em `specs/049-dashboard-personalizacao/quickstart.md` §7 e §10.2: cor única, tooltips, caso 1º/3º ano e igualdade `SUM(dashboard_alunos_por_etapa) = total curricular`

**Checkpoint**: US5 funcional; a aba Acadêmico está consistente e a contagem corrigida.

---

## Phase 8: User Story 6 - Aba Frequência removida (Priority: P2)

**Goal**: remover a aba Frequência do Dashboard e do modal, sem apagar dados.

**Independent Test**: abrir Dashboard e modal e confirmar que Frequência não existe; acessar `?tab=frequencia` e cair em aba válida.

### Implementation for User Story 6

- [x] T038 [US6] Remover `FrequenciaTab`, os imports de frequência e o valor `'frequencia'` de `TabValue` em `src/app/(app)/(auth)/page.tsx` e `src/components/dashboard/dashboard-tabs.tsx` (depende da US4)
- [x] T039 [P] [US6] Excluir `src/components/dashboard/frequencia-hero-card.tsx`, `src/components/dashboard/frequencia-media-card.tsx` e `src/components/dashboard/frequencia-por-turma-chart.tsx`
- [x] T040 [US6] Remover `frequenciaMedia`/`frequenciaPorTurma` do tipo `DashboardData` e das queries de `src/lib/actions/dashboard.ts`, garantindo que não restem referências no Dashboard
- [x] T041 [US6] Verificar em `src/components/ui/modern-tabs.tsx` e `src/app/(app)/(auth)/page.tsx` que `?tab=frequencia` cai na primeira aba válida e que nenhum indicador de frequência aparece na Visão Geral
- [ ] T042 [US6] Validar US6 em `specs/049-dashboard-personalizacao/quickstart.md` §8

**Checkpoint**: US6 funcional; a aba Frequência não existe e nenhum dado foi apagado.

---

## Phase 9: User Story 7 - Risco de Evasão considera Aula Dada (Priority: P2)

**Goal**: incluir turmas `por_aula`, usar a mesma regra de frequência das demais telas e preservar os limites atuais.

**Independent Test**: selecionar escola com turmas `por_dia` e `por_aula` com faltas e conferir que ambas aparecem no alerta; turma sem lançamentos não aparece.

### Implementation for User Story 7

- [x] T043 [US7] Implementar `getRiscoEvasao` em `src/lib/actions/dashboard.ts`: resolver critério por turma (matriz da etapa → método), separar `por_dia`/`por_aula`, consultar `academico_frequencias_dia` e `academico_frequencias_aula` em lote, carregar horários ativos com `carregarHorariosAtivosPorQuadro` uma vez, filtrar pela janela `data_matricula`/`data_saida`, acumular com `acumularRegistrosFrequencia`, aplicar `taxa > 0.25` e retornar top 10
- [x] T044 [P] [US7] Atualizar a descrição de `src/components/dashboard/risco-evasao-table.tsx` para "Turmas com alunos acima de 25% de faltas (Por Dia e Por Aula Dada)", preservando o layout mobile/desktop
- [x] T045 [US7] Atualizar a query de Turmas sem Professor em `src/lib/actions/dashboard.ts` para filtrar `turmas.ano_letivo_id` e `turmas.ativo`, mantendo o join de disciplinas/profissionais
- [ ] T046 [US7] Validar US7 em `specs/049-dashboard-personalizacao/quickstart.md` §9: turmas `por_dia` e `por_aula`, horários inativos, turma sem lançamentos e comparação com o Diário

**Checkpoint**: US7 funcional; o alerta reflete Aula Dada e a regra compartilhada.

---

## Phase 10: User Story 8 - Dashboard responsivo, sem rolagem horizontal (Priority: P2)

**Goal**: funcionar de 360 px a 1920 px sem rolagem horizontal e com acessibilidade.

**Independent Test**: abrir em 360/768/1366/1920 px, conferir ausência de overflow, KPIs legíveis, gráficos sem corte e modais operáveis.

### Implementation for User Story 8

- [x] T047 [US8] Revisar `src/components/dashboard/dashboard-hero.tsx`, `dashboard-kpi-strip.tsx`, `alunos-*.tsx`, `ocupacao-por-turma-chart.tsx`, `aniversariantes-list.tsx` e `dashboard-config-dialog.tsx` em 360/768/1366/1920 px, aplicando `min-w-0`, truncamento com tooltip, grids responsivos e abas roláveis
- [x] T048 [US8] Revisar acessibilidade de `src/components/dashboard/dashboard-hero.tsx`, `src/components/dashboard/dashboard-kpi-strip.tsx`, `src/components/dashboard/dashboard-config-dialog.tsx`, `src/components/dashboard/aniversariantes-list.tsx` e `src/components/dashboard/chart-helpers.tsx`: `Tooltip` acionável por foco/toque, `ClickablePill` com `aria-pressed` + texto de estado, ordem de foco, áreas de toque ≥ 44 px e `EmptyState` nos estados sem escola/ano/dados/busca/aba
- [ ] T049 [US8] Validar US8 em `specs/049-dashboard-personalizacao/quickstart.md` §11 e registrar evidências de cada breakpoint

**Checkpoint**: US8 funcional; o Dashboard é responsivo e acessível.

---

## Phase 11: Polish & Cross-Cutting Concerns

**Purpose**: gates, regressão, documentação e validação final.

- [x] T050 [P] Executar `npx tsc --noEmit` e corrigir qualquer erro de tipo introduzido em `src/app/(app)/(auth)/page.tsx`, `src/components/dashboard/`, `src/components/tabs/`, `src/lib/actions/dashboard.ts`, `src/lib/dashboard-config.ts`, `src/lib/frequencia-calculo.ts` e `src/lib/tab-routes.tsx`
- [x] T051 [P] Executar `npx next build` e confirmar build verde (mesmo número de rotas, sem erro de Server Action) para as alterações em `src/app/(app)/(auth)/page.tsx`, `src/components/dashboard/`, `src/components/tabs/` e `src/lib/actions/dashboard.ts`
- [x] T052 [P] Executar `npx eslint` em `src/app/(app)/(auth)/page.tsx`, `src/components/dashboard/`, `src/components/tabs/`, `src/lib/actions/dashboard.ts`, `src/lib/actions/boletim.ts`, `src/lib/actions/schools.ts`, `src/lib/dashboard-config.ts`, `src/lib/frequencia-calculo.ts` e `src/lib/tab-routes.tsx`, confirmando ausência de novos achados frente à linha de base de T001
- [ ] T053 Percorrer `specs/049-dashboard-personalizacao/quickstart.md` §3–§11 e registrar os resultados; marcar as pendências de ambiente (banco/usuários reais) se houver
- [x] T054 Atualizar o bloco de progresso em `AGENTS.md` e o status em `specs/049-dashboard-personalizacao/spec.md` para refletir a implementação
- [x] T055 [P] Revisar `git diff` em `supabase-migrations/`, `src/lib/actions/`, `src/lib/dashboard-config.ts`, `src/lib/frequencia-calculo.ts`, `src/components/dashboard/`, `src/components/tabs/`, `src/lib/tab-routes.tsx` e `src/app/(app)/(auth)/page.tsx`, confirmando que nenhum dado acadêmico/matrícula/turma/frequência foi alterado, que a migration é a única alteração de banco e que nenhum recurso de permissão novo foi criado
- [ ] T056 Confirmar que `supabase-migrations/dashboard_personalizacao.sql` foi aplicado e que as 4 funções existem no ambiente validado

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sem dependências; T001–T003 podem rodar em paralelo.
- **Foundational (Phase 2)**: T004, T006, T007, T010 e T011 podem rodar em paralelo. T005 depende de T004; T008 depende de T006; T009 depende de T004/T006.
- **US1 (Phase 3)**: depende apenas do Setup; T012 antes de T013.
- **US2 (Phase 4)**: depende do Setup; T016/T017 podem rodar em paralelo. A validação do botão de configuração (T019) depende da US3.
- **US3 (Phase 5)**: depende de T006/T008; T020 antes de T021; T022 pode ser feita junto de T021.
- **US4 (Phase 6)**: depende de T004/T009; T024, T025, T026 e T027 podem rodar em paralelo; T028 depende de T024–T027; T029 depende de T028.
- **US5 (Phase 7)**: depende de T006/T009; T030–T034 podem rodar em paralelo; T035 depende de T004; T036 depende de T030–T035; T037 depende de T036.
- **US6 (Phase 8)**: depende da US4 para evitar conflito no `page.tsx`; T039 é independente; T040 depende de T009.
- **US7 (Phase 9)**: depende de T007/T009; T043 antes de T046; T044 é independente; T045 é independente de T043.
- **US8 (Phase 10)**: depende de US1–US5.
- **Polish (Phase 11)**: depende de todas as histórias.

### User Story Dependencies

- **US1**: independente; menor incremento (MVP de navegação).
- **US2**: independente na implementação; a validação do modal depende da US3.
- **US3**: depende do registry e das preferências (Foundational); não depende de US1/US2/US4.
- **US4**: depende do registry, RPCs e `getDashboardData`; entrega a Visão Geral.
- **US5**: depende do registry e `getDashboardData`; entrega a aba Acadêmico.
- **US6**: depende da US4 para remover a aba/cards sem conflito de `page.tsx`.
- **US7**: depende do acumulador de frequência e de `getDashboardData`; entrega o alerta.
- **US8**: depende das histórias visuais (US1–US5).

### Within Each User Story

- Modelos/registry antes das actions.
- Actions antes das telas.
- Componentes antes da composição da página.
- Validação manual da história antes de avançar para a próxima prioridade.

### Parallel Opportunities

- Setup: T001, T002, T003.
- Foundational: T004, T006, T007, T010, T011.
- US1: T012 e T014.
- US2: T016 e T017.
- US4: T024, T025, T026, T027.
- US5: T030, T031, T032, T033, T034.
- US6: T039.
- US7: T044 e T045.
- Polish: T050, T051, T052.

---

## Parallel Example: User Story 4

```bash
# Componentes independentes da Visão Geral:
Task: "Criar src/components/dashboard/dashboard-kpi-strip.tsx"
Task: "Atualizar src/components/dashboard/aniversariantes-list.tsx"
Task: "Atualizar src/components/dashboard/ocupacao-por-turma-chart.tsx"

# Dados da Visão Geral em paralelo com os componentes:
Task: "Implementar RPCs de KPIs, aniversariantes e ocupação em src/lib/actions/dashboard.ts"
```

## Parallel Example: User Story 5

```bash
# Os cinco gráficos estão em arquivos distintos:
Task: "Atualizar alunos-por-etapa-chart.tsx"
Task: "Atualizar alunos-por-tipo-chart.tsx"
Task: "Atualizar alunos-por-deficiencia-chart.tsx"
Task: "Atualizar alunos-por-transtorno-chart.tsx"
Task: "Atualizar alunos-por-turno-chart.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Concluir Setup (T001–T003).
2. Concluir Foundational (T004–T011).
3. Concluir US1 (T012–T015).
4. **STOP and VALIDATE**: abrir 6 abas + Dashboard, tentar a 7ª e fechar todas.
5. Deploy/demo do comportamento de navegação.

### Incremento demonstrável recomendado

Para valor visível ao usuário, entregar **US1 + US2 + US4** como primeiro incremento:
- US1 garante a aba fixa;
- US2 entrega o cabeçalho plano e o acesso à configuração;
- US4 entrega a Visão Geral enxuta com KPIs, aniversariantes e ocupação.

### Incremental Delivery

1. Setup + Foundational → base pronta.
2. US1 → navegação fixa (MVP).
3. US2 → cabeçalho.
4. US3 → configuração individual.
5. US4 → Visão Geral.
6. US5 → Acadêmico.
7. US6 → remoção da Frequência.
8. US7 → Risco de Evasão com Aula Dada.
9. US8 → responsividade/acessibilidade.
10. Polish → gates e quickstart.

### Parallel Team Strategy

1. Time conclui Setup + Foundational.
2. Depois:
   - Dev A: US1 + US2 (abas/cabeçalho).
   - Dev B: US3 (modal/preferências).
   - Dev C: US4 (Visão Geral).
   - Dev D: US5 (Acadêmico).
3. US6/US7/US8 depois das histórias de base; Polish no final.

---

## Notes

- [P] tasks = arquivos diferentes, sem dependência de tarefa incompleta.
- [Story] label mapeia a tarefa à user story para rastreabilidade.
- A migration é a única alteração de banco; deve ser aplicada antes de validar US4, US5 e US7.
- Nenhum dado acadêmico, de matrícula, turma ou frequência deve ser alterado.
- Os limites do Risco de Evasão permanecem os atuais (25%) até confirmação do produto.
- Validar cada história com o trecho correspondente do `specs/049-dashboard-personalizacao/quickstart.md` antes de avançar.
