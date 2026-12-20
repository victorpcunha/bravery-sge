# Tasks: Aba Financeiro do Dashboard

**Input**: Design documents from `specs/054-dashboard-financeiro/`

**Prerequisites**: [plan.md](./plan.md) (required), [spec.md](./spec.md) (required), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: A spec não solicita TDD e o projeto não possui suíte automatizada. Não há tasks de teste automatizado; a verificação é feita por `npx tsc --noEmit`, `npx eslint`, `npx next build` e pelos cenários do [quickstart.md](./quickstart.md).

**Organization**: Tasks agrupadas por história de usuário (US1–US8), com fase de fundação compartilhada (Phase 2) e polimento final. Cada história entrega um incremento testável.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: pode rodar em paralelo (arquivos diferentes, sem dependência de task incompleta)
- **[Story]**: US1, US2, US3, US4, US5, US6, US7 ou US8
- Todos os caminhos são relativos à raiz do repositório

## Path Conventions

Projeto único Next.js: `src/`, `specs/` e `supabase-migrations/` na raiz. **Nenhuma migration será criada** nesta feature.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Não há infraestrutura nova a inicializar (0 migrations, 0 dependências npm, 0 novas rotas de navegação). A fundação de domínio/registry está na Phase 2.

**Checkpoint**: Nenhuma tarefa de setup necessária.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Tipos, funções puras compartilhadas, registry do Dashboard e action de leitura da aba. Deve estar completo antes das histórias.

**⚠️ CRITICAL**: Nenhuma história pode começar antes desta fase.

- [X] T001 [P] Estender `src/lib/faturamento-tipos.ts`: adicionar `TipoCobranca = 'curricular' | 'aee_complementar'`, `FiltroTipoCobranca = 'todas' | TipoCobranca`, `'a_vencer'` em `FiltroSituacaoCobranca`; adicionar `ParcelaFinanceira` e os DTOs do contrato (`DashboardFinanceiroFiltros`, `DashboardFinanceiroKpis`, `DashboardFinanceiroSerieItem`, `DashboardFinanceiroVisaoLinha`, `DashboardFinanceiroVisaoGlobal`, `DashboardFinanceiroVencidaItem`, `DashboardFinanceiroProximoItem`, `DashboardFinanceiroData`) com `tipo_cobranca`, `dias_atraso`, `inadimplencia: number | null` e campos opcionais de permissão conforme [data-model.md](./data-model.md) §4.
- [X] T002 [P] Estender `src/lib/dashboard-config.ts`: incluir `'financeiro'` em `DashboardTabId`; adicionar permissões nomeadas `FATURAMENTO_VISAO_GERAL` (`faturamento.visao-geral`, label `Faturamento — Visão Geral`) e `FATURAMENTO_COBRANCAS` (`faturamento.cobrancas`, label `Faturamento — Cobranças`); cadastrar as 9 visualizações `financeiro.*` com `defaultActive: true`, tipos (`kpi`/`chart`/`card`), permissões e tooltips exatos do contrato [dashboard-financeiro-actions.md](./contracts/dashboard-financeiro-actions.md) §4; adicionar a aba `{ id: 'financeiro', label: 'Financeiro', order: 4, visualizations: FINANCEIRO }` mantendo Visão Geral, Acadêmico e Alertas inalterados.
- [X] T003 Estender `src/lib/faturamento-calculo.ts` (módulo neutro): implementar `classificarTipoCobranca(tiposTurma)` usando `classificarTurma` de `src/lib/matriculas-regras.ts` (`aee`/`complementar` → `aee_complementar`; demais → `curricular`) e `rotuloTipoCobranca`; helpers de data local `partesDataISO`, `somarDiasISO`, `diferencaDiasISO`; `situacaoDerivadaParcela(parcela, hoje)` reutilizando `derivarSituacaoMensalidade`; e `filtrarParcelasCobrancas(parcelas, filtros)` com situação `todas|pagas|em_aberto|vencidas|a_vencer|canceladas|isentas`, tipo, busca (aluno + responsável), faixa de competência e `hoje`, preservando a ordem de entrada (contrato §2.2–2.4). Exportar utilitários sem `'use server'`.
- [X] T004 Estender `src/lib/faturamento-calculo.ts` (mesmo arquivo de T003): implementar `calcularResumoFinanceiro(parcelas, { hoje, ano, mesReferencia, tipo })` retornando `kpis` (Previsto no mês, Recebido pela data efetiva `pago_em`, Em aberto, Vencido, Inadimplência = vencido do mês ÷ previsto do mês, `null` quando previsto = 0), `serieMensal` de 12 meses com `previsto`/`recebido` nulos quando sem movimento, `visaoGlobal` sempre com todas as parcelas (linhas Curricular, AEE e Complementares e Total somado), `vencidas` (pendentes vencidas com vencimento no mês de referência, ordenadas por vencimento asc, limite 5, `dias_atraso`) e `proximosVencimentos` (pendentes com vencimento entre hoje e hoje + 6 dias inclusive, ordenados por vencimento asc); excluir canceladas/isentas de todos os cálculos e aplicar arredondamento monetário/inadimplência de 1 casa conforme [data-model.md](./data-model.md) §5.
- [X] T005 Criar `src/lib/actions/dashboard-financeiro.ts` (`'use server'`) com `getDashboardFinanceiro(schoolId, pessoaId, filtros)` conforme [dashboard-financeiro-actions.md](./contracts/dashboard-financeiro-actions.md) §1: exigir `pessoaId` e `schoolId`; validar `validarEscolaDaPessoa`; resolver `validarPermissao` para `faturamento.visao-geral` e `faturamento.cobrancas` (lançar `Acesso negado: permissão insuficiente` se nenhuma); listar anos letivos da escola e resolver ano selecionado (filtro válido → ano ativo → `null`); validar `mesReferencia` (1–12, default mês atual) e `tipo` (default `todas`); carregar planos, matrículas com aluno/turma(`nome`, `tipos_turma`) e mensalidades com paginação `.range()` em blocos de 1.000 e chunks de `.in()` (até 200 ids); montar `ParcelaFinanceira[]` no servidor; chamar `calcularResumoFinanceiro`; devolver `anosLetivos`, `anoLetivoSelecionado`, `filtrosAplicados`, `permitido` e apenas os blocos permitidos (`kpis/serieMensal/visaoGlobal` para visão geral; `vencidas/proximosVencimentos` para cobranças); nunca retornar CPF/saúde/responsável; mensagens de erro do contrato.

**Checkpoint**: Fundação pronta — tipos, cálculo compartilhado, registry com 9 visualizações e action segura com dados permitidos.

---

## Phase 3: User Story 1 - Acesso à aba Financeiro e configuração individual das visualizações (Priority: P1) 🎯 MVP

**Goal**: Exibir a aba Financeiro somente para perfis com permissão financeira aplicável, ocultá-la no Dashboard e no modal quando não houver permissão, e permitir configurar individualmente as 9 visualizações com bloqueio por permissão.

**Independent Test**: Entrar com perfis A–D (ver quickstart §1): conferir aba/ausência da aba no Dashboard e na Configuração do Dashboard, pills das 9 visualizações, itens bloqueados com tooltip em permissão parcial, salvar/recarregar preservando preferências e fallback de `?tab=financeiro` inválido.

### Implementation for User Story 1

- [X] T006 [US1] Atualizar `src/components/dashboard/dashboard-config-dialog.tsx`: filtrar as abas exibidas para ocultar `financeiro` quando `!tab.visualizations.some(permitido)` (mantendo o comportamento atual das demais abas); exibir as 9 visualizações financeiras com descrição, pill Ativo/Inativo ou bloqueada com cadeado/tooltip; manter pendências entre abas, Salvar de todas e Cancelar descartando; continuar enviando todas as `DASHBOARD_VISUALIZATIONS` (novos ids já validados por `salvarDashboardPreferencias`).
- [X] T007 [US1] Criar o shell de `src/components/dashboard/financeiro/financeiro-tab.tsx` e integrar em `src/app/(app)/(auth)/page.tsx`: derivar `abasVisiveis` de `DASHBOARD_TABS` (Financeiro só se alguma visualização financeira estiver permitida por `permissaoPorVisualizacao`; visão geral/acadêmico/alertas preservadas), montar `tabs` e children alinhados a partir de `abasVisiveis`, renderizar `FinanceiroTab` com props de escola/pessoa/permissões/`visivel`/`onOpenConfig`; no shell, exibir `SemEscola`/`TabVazia`/estado inicial e `TabVazia` quando nenhuma visualização financeira estiver visível; não carregar dados financeiros para usuários sem permissão nem alterar as abas existentes; `ModernTabs` já ignora `?tab=financeiro` inválido ao filtrar tabs.

**Checkpoint**: US1 funcional e testável isoladamente — visibilidade por permissão e configuração individual das 9 visualizações.

---

## Phase 4: User Story 2 - Filtros e indicadores financeiros do mês (Priority: P1)

**Goal**: Entregar os filtros Ano Letivo, Mês de Referência e Tipo de cobrança (pills) e a faixa única dos 5 KPIs com tooltips e regras de cálculo corretas.

**Independent Test**: Abrir a aba com dados conhecidos, conferir ano ativo/mês atual/Todas, ordens e tooltips dos KPIs, alternar mês e tipo e validar Previsto no mês, Recebido pela data efetiva de pagamento, Em aberto, Vencido e Inadimplência (incluindo previsto 0 → "—" e exclusão de canceladas/isentas) contra o SQL do quickstart §2.

### Implementation for User Story 2

- [X] T008 [P] [US2] Estender `src/components/dashboard/dashboard-kpi-strip.tsx`: aceitar `value: number | string` (números continuam com `toLocaleString('pt-BR')`; strings são exibidas diretamente); adicionar layout para 5 itens (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5`) preservando exatamente o comportamento atual para 1–4 itens; manter `tabular-nums`, `min-w-0` e legibilidade de valores monetários longos no mobile.
- [X] T009 [P] [US2] Criar `src/components/dashboard/financeiro/financeiro-filtros.tsx` (client): card/`PageSection` compacto com `Select` shadcn de Ano Letivo (lista `anosLetivos`, valor do ano ativo/primeiro), `Select` de Mês de Referência (Janeiro..Dezembro, default mês atual) e grupo de `ClickablePill` single-select de Tipo de cobrança (`Todas`, `Curricular`, `AEE e Complementares`) com `aria-pressed`; props de valores e callbacks; `aria-label` nos selects, labels visíveis, `flex-wrap`, área de toque `min-h-[44px]` no mobile, sem rolagem horizontal.
- [X] T010 [US2] Criar `src/components/dashboard/financeiro/financeiro-kpis.tsx` (client): montar `DashboardKpiItem[]` na ordem Previsto no mês, Recebido no mês, Em aberto, Vencido, Inadimplência, com ícones (`Wallet`, `CheckCircle2`, `Clock`, `AlertTriangle`, `Percent`), tooltips lidos de `DASHBOARD_VISUALIZATIONS` pelos ids `financeiro.*`, valores em BRL via `formatarMoeda` e percentual com 1 casa + `%` (ou `—` quando `null`); filtrar pelos ids visíveis via `visivel(id)` e renderizar `DashboardKpiStrip`; não renderizar nada se nenhum KPI estiver visível.
- [X] T011 [US2] Integrar filtros e KPIs em `src/components/dashboard/financeiro/financeiro-tab.tsx`: estado `anosLetivos`/`anoId` (default ativo), `mesReferencia` (default `new Date().getMonth() + 1`), `tipo` (default `'todas'`), `dados`/`loading`/`erro`/`atualizando`; chamar `getDashboardFinanceiro(schoolId, pessoaId, { anoLetivoId, mesReferencia, tipo })` na montagem e a cada troca de filtro, com guarda de resposta fora de ordem (`requestSeq`/ref) e indicador discreto de atualização; renderizar `FinanceiroFiltros` + `FinanceiroKpis` (quando houver KPI visível); tratar `sem escola`, `sem ano letivo`, `erro` com botão "Tentar novamente", `carregando` e `TabVazia` com botão "Configurar Dashboard" seguindo o padrão das outras abas; manter dados anteriores durante recarga quando aplicável.

**Checkpoint**: US2 funcional e testável isoladamente — filtros, KPIs e tooltips corretos; aba com valor real para o gestor.

---

## Phase 5: User Story 3 - Gráfico Previsto x Recebido por mês (Priority: P1)

**Goal**: Exibir o gráfico de barras agrupadas com Previsto (neutro cinza-azulado) e Recebido (destaque do sistema), legenda, tooltip explicativo e meses sem parcelas vazios.

**Independent Test**: Conferir 12 meses, duas séries com cores distintas e legenda visível, tooltip do ícone de informação e do gráfico, meses sem movimento sem barra/rótulo "0", recálculo ao alternar tipo e exclusão de canceladas/isentas (quickstart §3).

### Implementation for User Story 3

- [X] T012 [P] [US3] Criar `src/components/dashboard/financeiro/financeiro-previsto-recebido-chart.tsx` (client): card com título "Previsto x Recebido por mês" e `ChartInfoTooltip`; Recharts `ResponsiveContainer` + `BarChart` agrupado com 12 meses (`Jan..Dez`), série Previsto `fill="var(--muted-foreground)"` e Recebido `fill="var(--primary)"`, `CartesianGrid`/eixos com tokens, `Tooltip` formatando valores em BRL e omitindo séries nulas; converter `previsto`/`recebido` zero em `null` e não usar `LabelList` (sem rótulo "0"); legenda visível com as duas séries (`Legend`/`SemanticLegend`); estado vazio com `EmptyState` quando nenhum mês tem movimento; altura responsiva e sem rolagem horizontal; props `data: DashboardFinanceiroSerieItem[]`, `tooltip?: string`.
- [X] T013 [US3] Integrar o gráfico em `src/components/dashboard/financeiro/financeiro-tab.tsx`: renderizar quando `visivel('financeiro.grafico-mensal')` e `dados.serieMensal` existir, passando a série e o tooltip do registry; manter o gráfico fora quando a visualização estiver desativada/sem permissão e exibir estado vazio/erro conforme o recorte.

**Checkpoint**: US3 funcional e testável isoladamente — gráfico comparativo mensal com cores distintas, legenda e tooltip.

---

## Phase 6: User Story 4 - Card Visão global e por tipo (Priority: P1)

**Goal**: Exibir a composição Curricular, AEE e Complementares e Total com colunas Previsto no mês, Recebido no mês e Vencido, sempre global independentemente do filtro de tipo.

**Independent Test**: Alternar o filtro de tipo e conferir que o card permanece igual; validar que Total = soma das duas linhas em cada coluna e que a linha Total tem destaque; conferir atualização por mês/ano e ausência de canceladas/isentas (quickstart §4).

### Implementation for User Story 4

- [X] T014 [P] [US4] Criar `src/components/dashboard/financeiro/financeiro-visao-global-card.tsx` (client): card com título "Visão global e por tipo" e tooltip do registry; exibir linhas Curricular, AEE e Complementares e Total com colunas Previsto no mês, Recebido no mês e Vencido formatadas em BRL (`tabular-nums`); destacar a linha Total (`bg-muted/60 font-semibold`/borda superior) que já chega somada do servidor; desktop com `Table` shadcn e mobile com linhas/cartões empilhados contendo labels e valores, sem rolagem horizontal; exibir a tabela com zeros quando o recorte não tiver movimento; props `data: DashboardFinanceiroVisaoGlobal`, `tooltip?: string`.
- [X] T015 [US4] Integrar o card em `src/components/dashboard/financeiro/financeiro-tab.tsx`: renderizar quando `visivel('financeiro.visao-global')` com `dados.visaoGlobal` (visão sempre global, independente de `filtrosAplicados.tipo`), mantendo o card inalterado ao alternar as pills de tipo e atualizado ao trocar ano/mês.

**Checkpoint**: US4 funcional e testável isoladamente — composição por tipo e Total sempre globais e destacados.

---

## Phase 7: User Story 5 - Card Vencidas em destaque e navegação para Cobranças (Priority: P1)

**Goal**: Exibir até 5 parcelas vencidas do mês de referência ordenadas pelo maior atraso, sem dados restritos, com "Ver todas" abrindo Cobranças filtrada por Vencidas e tipo.

**Independent Test**: Com dados de vencidas de tipos e meses diferentes, validar limite 5, ordenação, campos aluno/turma/tipo/valor/dias de atraso, ausência de CPF/saúde, recorte por mês/tipo, estado vazio e navegação para Cobranças com os filtros refletidos (quickstart §5).

### Implementation for User Story 5

- [X] T016 [P] [US5] Criar `src/components/dashboard/financeiro/financeiro-vencidas-card.tsx` (client): card com título "Vencidas em destaque", tooltip do registry e botão "Ver todas" à direita (apenas quando `itens.length > 0`); listar itens em `ul/li` flexível com aluno, turma, tipo de cobrança, valor em BRL (`tabular-nums`) e dias de atraso (singular/plural); nunca exibir CPF, saúde ou dados restritos; `EmptyState` "Nenhuma parcela vencida no mês de referência" sem botão quando vazio; layout empilhado no mobile sem rolagem horizontal; props `itens: DashboardFinanceiroVencidaItem[]`, `tooltip?: string`, `onVerTodas?: () => void`, `className?`.
- [X] T017 [US5] Integrar o card em `src/components/dashboard/financeiro/financeiro-tab.tsx`: renderizar quando `visivel('financeiro.vencidas')`; montar `onVerTodas` com `useRouter().push('/faturamento/cobrancas?' + qs)` usando `situacao=vencidas`, `tipo` selecionado, `ano` do ano letivo selecionado e `escola` apenas para superadmin/selecionada; passar `dados.vencidas` e tooltip do registry; repassar loading/erro do recorte sem exibir lista antiga incorreta; a leitura dos filtros em Cobranças é concluída por T021.

**Checkpoint**: US5 funcional e testável isoladamente no card; navegação completa validada em conjunto com US7/T021.

---

## Phase 8: User Story 6 - Card Próximos vencimentos e navegação para Cobranças (Priority: P1)

**Goal**: Exibir parcelas pendentes com vencimento de hoje até hoje + 6 dias (7 datas), ordenadas por vencimento, com "Ver todas" abrindo Cobranças filtrada por A vencer e tipo.

**Independent Test**: Com parcelas vencendo hoje, amanhã, em 6 dias, em 7 dias e no passado, confirmar janela inclusiva, ordenação, campos data/aluno/turma/tipo/valor, ausência de dados restritos, estado vazio e navegação para Cobranças com situação A vencer e tipo refletidos (quickstart §6).

### Implementation for User Story 6

- [X] T018 [P] [US6] Criar `src/components/dashboard/financeiro/financeiro-proximos-card.tsx` (client): card com título "Próximos vencimentos", tooltip do registry e botão "Ver todas" (apenas quando `itens.length > 0`); listar itens em `ul/li` flexível com data de vencimento `dd/mm/aaaa` (`font-mono tabular-nums`), aluno, turma, tipo de cobrança e valor em BRL; sem CPF/saúde/dados restritos; `EmptyState` "Nenhuma parcela vence nos próximos 7 dias" sem botão quando vazio; layout mobile empilhado sem rolagem horizontal; props `itens: DashboardFinanceiroProximoItem[]`, `tooltip?: string`, `onVerTodas?: () => void`, `className?`.
- [X] T019 [US6] Integrar o card em `src/components/dashboard/financeiro/financeiro-tab.tsx`: renderizar quando `visivel('financeiro.proximos-vencimentos')`; montar `onVerTodas` com `useRouter().push('/faturamento/cobrancas?' + qs)` usando `situacao=a_vencer`, `tipo` selecionado, `ano` do ano letivo selecionado e `escola` apenas para superadmin/selecionada; passar `dados.proximosVencimentos` e tooltip do registry; a leitura dos filtros em Cobranças é concluída por T021.

**Checkpoint**: US6 funcional e testável isoladamente no card; navegação completa validada em conjunto com US7/T021.

---

## Phase 9: User Story 7 - Consistência com a tela de Cobranças (Priority: P1)

**Goal**: Garantir a mesma regra de cálculo/classificação entre Dashboard e Cobranças e estender Cobranças com filtro de Tipo de cobrança, situação "A vencer" e leitura dos filtros recebidos via URL.

**Independent Test**: Para o mesmo ano/escola/tipo/mês, comparar totais/contagens da aba Financeiro com Cobranças (Vencidas, A vencer, pagas/retroativas, todos os tipos) e conferir que os botões "Ver todas" abrem Cobranças com situação/tipo/ano/escola refletidos nos controles (quickstart §7).

### Implementation for User Story 7

- [X] T020 [US7] Estender `src/lib/actions/faturamento.ts` (`listarCobrancas`): adicionar `tipo` ao `FiltrosCobrancas` e `'a_vencer'` à situação; exigir/validar `pessoaId` com `validarPermissaoServer(pessoaId || '', 'faturamento.cobrancas', 'visualizar')` e `validarEscolaDaPessoa`; incluir `tipo_cobranca` em `CobrancaItem`; carregar planos, matrículas com `aluno(nome_completo)`/`turma(nome, tipos_turma)` e mensalidades, montar `ParcelaFinanceira[]` via `classificarTipoCobranca`, ordenar por `vencimento` asc, aplicar `filtrarParcelasCobrancas` (situação, tipo, busca, competência, `hojeISO()`), paginar 10 e preservar retorno `{ total, itens }`; atualizar a chamada em `src/components/faturamento/cobrancas-client.tsx` para passar `pessoaId || null`.
- [X] T021 [US7] Estender `src/components/faturamento/cobrancas-client.tsx`: adicionar `A vencer` (`a_vencer`) em `SITUACOES`; adicionar `Select` shadcn de Tipo de cobrança (`Todas`, `Curricular`, `AEE e Complementares`) no card de filtros; incluir `tipo` na chave de `useListagem` e na chamada de `listarCobrancas`; ler `useTabSearchParams()` na inicialização para `situacao` (validada contra `SITUACOES`), `tipo` (`todas|curricular|aee_complementar`), `escola` (superadmin, validada contra `allSchools`) e `ano` (aplicado quando a lista de anos carregar se existir nela; senão ano ativo/primeiro); manter controles visíveis refletindo os valores aplicados, comportamento de paginação/seleção e guarda de permissão existente; não alterar a tabela além do necessário.
- [X] T022 [US7] Revisar a consistência de ponta a ponta entre `src/lib/actions/dashboard-financeiro.ts`, `src/lib/faturamento-calculo.ts`, `src/lib/actions/faturamento.ts` e `src/components/faturamento/cobrancas-client.tsx`: confirmar que classificação, `a_vencer`, situação derivada, exclusão de canceladas/isentas nos KPIs/totais, baixa retroativa por `pago_em` e filtros recebidos via URL produzem os mesmos recortes/valores; ajustar eventuais divergências encontradas antes do quickstart §7.

**Checkpoint**: US7 funcional e testável isoladamente — Cobranças com Tipo e A vencer, query params aplicados e paridade de números com a aba Financeiro.

---

## Phase 10: User Story 8 - Responsividade e acessibilidade da aba Financeiro (Priority: P2)

**Goal**: Garantir uso pleno de 360 px a 1920 px sem rolagem horizontal e operação por toque e teclado em toda a aba.

**Independent Test**: Percorrer a aba Financeiro em 360, 768, 1366 e 1920 px em Light/Dark Mode, conferindo filtros, faixa de KPIs, gráfico, Visão global, cards operacionais, tooltips, pills e "Ver todas" sem rolagem horizontal e com foco visível/teclado (quickstart §8).

### Implementation for User Story 8

- [X] T023 [P] [US8] Passagem responsiva em `src/components/dashboard/financeiro/financeiro-filtros.tsx`, `src/components/dashboard/financeiro/financeiro-kpis.tsx` e `src/components/dashboard/dashboard-kpi-strip.tsx`: ajustar breakpoints/grid, `min-w-0`, quebra/truncamento de valores monetários longos, pills com `flex-wrap` e área de toque ≥ 44 px no mobile, sem overflow horizontal em 360–1920 px e sem regressão da faixa de 4 KPIs da Visão Geral.
- [X] T024 [P] [US8] Passagem responsiva em `src/components/dashboard/financeiro/financeiro-previsto-recebido-chart.tsx`, `src/components/dashboard/financeiro/financeiro-visao-global-card.tsx`, `src/components/dashboard/financeiro/financeiro-vencidas-card.tsx`, `src/components/dashboard/financeiro/financeiro-proximos-card.tsx` e `src/components/dashboard/financeiro/financeiro-tab.tsx`: gráfico com `ResponsiveContainer`/margens/eixos adaptados; Visão global em tabela no desktop e blocos no mobile; listas operacionais com aluno/turma/tipo/valor/prazo visíveis em 360 px; `page` sem rolagem horizontal.
- [X] T025 [US8] Passagem de acessibilidade em `src/components/dashboard/financeiro/financeiro-filtros.tsx`, `financeiro-kpis.tsx`, `financeiro-previsto-recebido-chart.tsx`, `financeiro-visao-global-card.tsx`, `financeiro-vencidas-card.tsx`, `financeiro-proximos-card.tsx` e `financeiro-tab.tsx`: labels/`aria-label` nos selects, `aria-pressed` nas pills, tooltips por mouse/teclado/toque com `ariaLabel="Sobre <label>"`, foco visível em todos os interativos, ordem de tabulação (filtros → KPIs → gráfico → cards → "Ver todas"), botões com altura de toque adequada, textos alternativos/legenda no gráfico e estados de loading/erro vazios semânticos.

**Checkpoint**: US8 verificada — aba utilizável e acessível em todos os breakpoints, Light e Dark Mode.

---

## Phase 11: Polish & Cross-Cutting Concerns

**Purpose**: Verificação estática, build, quickstart end-to-end, documentação do contexto e revisão final.

- [X] T026 [P] Rodar `npx tsc --noEmit` e corrigir erros de tipos nos arquivos novos/alterados (`src/lib/faturamento-tipos.ts`, `src/lib/faturamento-calculo.ts`, `src/lib/dashboard-config.ts`, `src/lib/actions/dashboard-financeiro.ts`, `src/lib/actions/faturamento.ts`, `src/app/(app)/(auth)/page.tsx`, `src/components/dashboard/dashboard-kpi-strip.tsx`, `src/components/dashboard/dashboard-config-dialog.tsx`, `src/components/dashboard/financeiro/`, `src/components/faturamento/cobrancas-client.tsx`).
- [X] T027 [P] Rodar `npx eslint` nos mesmos caminhos de T026 e corrigir apenas os achados novos (não regredir o baseline pré-existente do projeto).
- [X] T028 [P] Rodar `npx next build` e confirmar build verde com as mesmas rotas existentes (nenhuma rota nova; `/faturamento/cobrancas` e `/` presentes).
- [ ] T029 Executar os cenários §1–§8 do [quickstart.md](./quickstart.md) (`specs/054-dashboard-financeiro/quickstart.md`): permissões A–D, configuração individual, filtros/KPIs com tooltips, gráfico, Visão global independente do filtro, Vencidas/Próximos (limites, janelas, navegação), paridade com Cobranças, responsividade/Dark Mode/acessibilidade e regressão das abas existentes; registrar resultados e pendências de ambiente. **(Pendente de ambiente: exige app/Supabase com dados e perfis de teste; funções puras validadas por smoke com asserts.)**
- [X] T030 [P] Atualizar `AGENTS.md` (bloco `<!-- BEGIN:project-summary -->`): registrar a feature 054 (aba Financeiro, 9 visualizações, action `getDashboardFinanceiro`, helpers compartilhados, Cobranças com Tipo/A vencer/query params, 0 migrations, 0 novas deps, resultados de `tsc`/`eslint`/`next build` e pendências de QA).
- [X] T031 Revisar `git diff` nos arquivos de `src/lib/faturamento-*.ts`, `src/lib/actions/dashboard-financeiro.ts`, `src/lib/actions/faturamento.ts`, `src/lib/dashboard-config.ts`, `src/app/(app)/(auth)/page.tsx`, `src/components/dashboard/` e `src/components/faturamento/cobrancas-client.tsx`: confirmar 0 migrations, 0 dependências novas, 0 hex hardcoded, validação de permissão/escola nas actions, ausência de dados restritos nos DTOs, invariantes de cálculo (Total = soma das linhas, Inadimplência 0–100%, canceladas/isentas fora), navegação com filtros e nenhuma regressão nas abas/Visão Geral/Configuração do Dashboard.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sem tarefas; nenhuma infraestrutura nova.
- **Foundational (Phase 2)**: T001 e T002 são paralelos; T003 depende de T001; T004 depende de T003 (mesmo arquivo); T005 depende de T001, T003 e T004. **Bloqueia todas as histórias.**
- **US1 (Phase 3)**: T006 depende de T002; T007 depende de T002, T005 e T006 (importa o shell/registry no page).
- **US2 (Phase 4)**: T008 e T009 são paralelos; T010 depende de T008 e T002; T011 depende de T007, T009, T010 e T005.
- **US3 (Phase 5)**: T012 depende de T001; T013 depende de T011 e T012.
- **US4 (Phase 6)**: T014 depende de T001; T015 depende de T011 e T014.
- **US5 (Phase 7)**: T016 depende de T001; T017 depende de T011 e T016 (navegação completa depende de T021).
- **US6 (Phase 8)**: T018 depende de T001; T019 depende de T011 e T018 (navegação completa depende de T021).
- **US7 (Phase 9)**: T020 depende de T001 e T003; T021 depende de T020; T022 depende de T005, T017, T019, T020 e T021.
- **US8 (Phase 10)**: T023 e T024 podem rodar em paralelo após US2–US6; T025 depende de T023 e T024.
- **Polish (Phase 11)**: T026–T028 podem rodar em paralelo após todas as histórias; T029 depende de T026–T028; T030 pode rodar em paralelo; T031 ao final.

### User Story Dependencies

- **US1 (P1)**: independente após a fundação; entrega visibilidade/configuração da aba.
- **US2 (P1)**: depende do shell da US1 e da action/fundação; entrega filtros e KPIs (primeiro incremento com dados reais).
- **US3 (P1)**: depende de US2 (orquestrador/filtros) para integrar o gráfico; pode ser desenvolvida em paralelo com US4–US6 depois do componente próprio.
- **US4 (P1)**: depende de US2 para integração; componente próprio pode ser paralelo a US3/US5/US6.
- **US5 (P1)**: depende de US2 para integração; navegação completa depende de US7 (leitura dos query params em Cobranças).
- **US6 (P1)**: depende de US2 para integração; navegação completa depende de US7 (leitura dos query params em Cobranças).
- **US7 (P1)**: depende de T001/T003 (helpers) e complementa US5/US6; pode ser iniciada em paralelo com as UIs das histórias 3–6 após a fundação.
- **US8 (P2)**: depende das UIs das histórias 2–6 para passagem responsiva/acessível.

### Within Each User Story

- Helpers/tipos antes das actions que os consomem.
- Action/contrato antes dos componentes que a chamam.
- Componente de UI antes da integração no `financeiro-tab.tsx`/page.
- Estados de erro/vazio/carregamento e acessibilidade junto da integração.
- Verificação estática e manual no polimento.

### Parallel Opportunities

- **Phase 2**: T001 (`faturamento-tipos.ts`) e T002 (`dashboard-config.ts`) em paralelo.
- **US2**: T008 (`dashboard-kpi-strip.tsx`) e T009 (`financeiro-filtros.tsx`) em paralelo; T010 depois de T008.
- **US3/US4/US5/US6**: T012, T014, T016 e T018 (componentes independentes) podem ser desenvolvidos em paralelo após a fundação/US2 inicial.
- **US7**: T020/T021 podem rodar em paralelo com T012–T019 (arquivos distintos), desde que a fundação esteja pronta.
- **US8**: T023 e T024 em paralelo; T025 depois.
- **Polish**: T026, T027, T028 e T030 em paralelo.

---

## Parallel Example: Fundação e Componentes

```text
# Phase 2:
Task: "T001 [P] Estender src/lib/faturamento-tipos.ts"
Task: "T002 [P] Estender src/lib/dashboard-config.ts"

# Após T011 (US2) e T001:
Task: "T012 [P] [US3] Criar financeiro-previsto-recebido-chart.tsx"
Task: "T014 [P] [US4] Criar financeiro-visao-global-card.tsx"
Task: "T016 [P] [US5] Criar financeiro-vencidas-card.tsx"
Task: "T018 [P] [US6] Criar financeiro-proximos-card.tsx"
Task: "T020 [US7] Estender listarCobrancas em src/lib/actions/faturamento.ts"
```

---

## Implementation Strategy

### MVP First (US1 + US2)

1. Completar Phase 2 (Fundação): tipos, cálculo compartilhado, registry, action.
2. Completar US1 (Phases 3): visibilidade/configuração da aba.
3. Completar US2 (Phases 4): filtros e faixa de KPIs com dados reais.
4. **STOP and VALIDATE**: testar US1+US2 com os perfis A–D e os dados do quickstart §1–§2; a aba já entrega valor gerencial (previsto, recebido, em aberto, vencido e inadimplência).
5. Seguir incrementalmente com US3–US7 (gráfico, composição, cards operacionais e paridade de Cobranças) e US8 (responsividade/acessibilidade).

### Incremental Delivery

1. Fundação → tipos/cálculo/action/registry prontos.
2. US1 → aba visível e configurável (sem dados ainda).
3. US2 → filtros + KPIs (primeiro incremento útil; MVP recomendado).
4. US3 → gráfico comparativo mensal.
5. US4 → composição global por tipo.
6. US5 + US6 → cards operacionais e atalhos para Cobranças.
7. US7 → Cobranças com Tipo/A vencer/query params e paridade total.
8. US8 → polimento responsivo/acessível.
9. Polish → tsc, eslint, build, quickstart e documentação.

---

## Notes

- [P] tasks = arquivos diferentes, sem dependência de task incompleta.
- [Story] label mapeia a task à história de usuário para rastreabilidade.
- Nenhum teste automatizado é gerado (projeto sem suíte; spec não pede TDD); a validação é estática + manual pelo quickstart.
- Não há migrations nem dependências novas; qualquer desvio deve ser justificado antes de implementar.
- A missão de `financeiro-tab.tsx` aparece em várias histórias de propósito (orquestrador incremental); execute as tasks dessa história em ordem e evite editar o arquivo em paralelo entre desenvolvedores.
- Pare em cada checkpoint para validar a história independentemente antes de avançar.
