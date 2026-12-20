# Implementation Plan: Aba Financeiro do Dashboard

**Branch**: `054-dashboard-financeiro` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/054-dashboard-financeiro/spec.md`

## Summary

Adicionar a aba **Financeiro** ao Dashboard, com:

1. **Visibilidade por permissão e configuração individual** — a aba aparece somente para quem tem permissão de visualizar Faturamento — Visão Geral ou Faturamento — Cobranças; cada uma das 9 visualizações (5 KPIs, gráfico, card de composição e 2 cards operacionais) tem permissão própria e é configurável no modal já existente de Configuração do Dashboard.
2. **Filtros e indicadores** — Ano Letivo (padrão ativo), Mês de Referência (padrão mês atual) e Tipo de cobrança em pills (Todas, Curricular, AEE e Complementares). Faixa única de 5 KPIs com tooltips: Previsto no mês, Recebido no mês (pela data efetiva de pagamento), Em aberto, Vencido e Inadimplência (Vencido do mês ÷ Previsto no mês, 0–100%, "—" quando previsto = 0).
3. **Gráfico mensal Previsto x Recebido** — 12 meses do ano letivo, duas séries com cores distintas (neutra cinza-azulada e destaque do sistema), legenda e tooltip; meses sem parcelas sem barra nem rótulo "0".
4. **Card Visão global e por tipo** — linhas Curricular, AEE e Complementares (agrupadas) e Total, colunas Previsto no mês, Recebido no mês e Vencido; sempre mostra a visão global, independente do filtro de tipo; linha Total destacada e soma das duas linhas de tipo.
5. **Cards operacionais** — Vencidas em destaque (até 5 parcelas vencidas do mês de referência, ordenadas pelo maior atraso, sem dados restritos) e Próximos vencimentos (pendentes vencendo de hoje até hoje + 6 dias); botões "Ver todas" abrem Cobranças com `situacao=vencidas|a_vencer`, tipo, ano (e escola para superadmin) aplicados.
6. **Paridade com Cobranças** — a tela de Cobranças ganha o filtro Tipo de cobrança e a situação "A vencer" e passa a ler os filtros iniciais da URL; cálculos da aba e filtros de Cobranças compartilham funções puras da mesma fonte, garantindo valores idênticos para o mesmo filtro e período.

Abordagem técnica resumida: (a) estender `src/lib/faturamento-calculo.ts` e `src/lib/faturamento-tipos.ts` com classificação de tipo, regras de resumo/série/composição e filtro de cobranças compartilhados; (b) criar `src/lib/actions/dashboard-financeiro.ts` com uma action de leitura que valida permissão/escola no servidor, carrega dados em lote (com paginação) e devolve apenas os blocos permitidos; (c) estender `src/lib/dashboard-config.ts` com a aba e as 9 visualizações; (d) integrar a aba e filtrar a aba no Dashboard/Modal; (e) criar os componentes visuais da aba reutilizando o Design System; (f) estender `listarCobrancas`/`CobrancasClient` com tipo, "A vencer" e leitura de query params. Nenhuma migration e nenhuma dependência nova.

## Technical Context

**Language/Version**: TypeScript 5.x + React 19.2, Next.js 16.2.4 (App Router; seguir `node_modules/next/dist/docs/`)

**Primary Dependencies**: Next.js, React, shadcn/ui (Radix), Tailwind CSS v4, Recharts 3.8 (já instalado), Sonner, lucide-react, `getSupabaseAdmin()` (service role). Nenhuma dependência nova.

**Storage**: PostgreSQL (Supabase). **Sem migrations**: reutiliza `dashboard_preferencias` (aceita novos `visualizacao_id` sem constraint de lista), `faturamento_planos`, `faturamento_mensalidades`, `faturamento_configuracoes`, `academico_matriculas`, `turmas`, `people`, `academico_anos_letivos`.

**Testing**: `npx tsc --noEmit`, `npx eslint` nos arquivos novos/alterados, `npx next build`; QA manual guiado por [quickstart.md](./quickstart.md) (o projeto não possui suíte automatizada). Verificações de cálculo podem ser apoiadas por consultas SQL do quickstart.

**Target Platform**: Web responsivo de 360 px a telas maiores; desktop predominante 1366×768; sem rolagem horizontal da página.

**Project Type**: Web application single project (Next.js full-stack: Server Actions + client components), arquitetura feature-based.

**Performance Goals**: primeira carga da aba Financeiro em até 2 s para uma escola típica (centenas de matrículas / até alguns milhares de parcelas no ano); troca de filtro com retorno em até 1,5 s; nenhum recálculo pesado no cliente (cálculo no servidor + funções puras); filtros de Cobranças respondem em até 1,5 s.

**Constraints**: permissão e escopo de escola validados no servidor; uma única action de leitura da aba; não retornar blocos sem permissão nem dados restritos (CPF/saúde); leituras de parcelas/planos com paginação em blocos de 1.000 para não truncar no limite PostgREST; zero hex hardcoded em componentes (usar CSS vars/tokens); datas tratadas como `YYYY-MM-DD` locais (sem deslocamento UTC); sem rolagem horizontal em 360–1920 px; sem novos recursos de permissão.

**Scale/Scope**: 1 action nova; ~2 módulos neutros estendidos (`faturamento-calculo.ts`, `faturamento-tipos.ts`); 1 registry estendido (`dashboard-config.ts`); 1 página existente estendida (`(auth)/page.tsx`); 1 tela existente estendida (`cobrancas-client.tsx` + `listarCobrancas`); ~7 componentes novos em `src/components/dashboard/financeiro/`; 0 migrations; 0 dependências.

## Constitution & Product Experience Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Constitution

| Princípio | Conformidade |
|-----------|--------------|
| I. Server Actions First | Toda leitura financeira da aba ocorre em `src/lib/actions/dashboard-financeiro.ts` (`'use server'`); a action existente `listarCobrancas` em `src/lib/actions/faturamento.ts` é estendida. Helpers em `src/lib/faturamento-calculo.ts`/`faturamento-tipos.ts` são neutros e puros. Nenhuma API Route. |
| II. Security First | A action exige `pessoaId`, valida permissão de visualização de `faturamento.visao-geral` e/ou `faturamento.cobrancas` via `validarPermissao`, valida escola via `validarEscolaDaPessoa` e só computa/retorna os blocos permitidos. `listarCobrancas` valida `faturamento.cobrancas` + escola. Validação server-side é autoritativa. |
| III. Multi-Tenant by Design | Todas as consultas filtram `school_id` e `ano_letivo_id` da escola selecionada; plano/matrícula/turma são carregados apenas no escopo da escola; superadmin seleciona a escola no cabeçalho e o ano/escola viajam nos parâmetros de navegação. |
| IV. Design Tokens | Componentes usam exclusivamente tokens (`bg-card`, `bg-muted`, `text-foreground`, `text-muted-foreground`, `border-border`, `bg-primary/10`, etc.) e CSS vars para gráfico (`var(--primary)`, `var(--muted-foreground)`). Zero hex. |
| V. Dark Mode | Uso exclusivo de tokens/vars CSS; gráfico, pills, cards e tabelas herdam variáveis do tema. |
| VI. shadcn/ui | Reutiliza `Card`/`PageSection`, `Select`, `Button`, `ClickablePill`, `Table` (ou composição responsiva), `Tooltip`, `EmptyState`, `Skeleton`/loading oficial e Recharts (biblioteca oficial de gráficos). Nenhum controle nativo estilizado. |
| VII. Migrations | Nenhuma alteração estrutural necessária: preferências usam `dashboard_preferencias.visualizacao_id` (texto); dados financeiros já existem. Sem schema novo. |
| VIII. Auditability | Feature é somente leitura; não gera escrita nem auditoria. A navegação para Cobranças usa a tela existente, que mantém sua auditoria nas mutações. |
| IX. Feature-Based | Novos componentes em `src/components/dashboard/financeiro/`; action em `src/lib/actions/dashboard-financeiro.ts`; regras puras em `src/lib/faturamento-calculo.ts`; integrações em Dashboard, `dashboard-config.ts` e módulo Faturamento. |
| X. No New Patterns | Reutiliza registry do Dashboard, `DashboardKpiStrip`, `ChartInfoTooltip`, `ClickablePill`, `SemanticLegend`, `useTabSearchParams`, sistema de abas, `useListagem` e padrão de action com `getSupabaseAdmin()`. Sem libs novas. |
| XI. Design System First | Layouts oficiais: Dashboard (`PageContainer maxWidth="dashboard"`, `PageSection`, cards), gráficos com `ChartInfoTooltip` e legenda, estados vazios/erro/loading oficiais, pills com área de toque e foco visível; consistência visual com as abas existentes. |

Nenhuma violação; nenhuma exceção constitucional necessária.

### Product Experience

| Princípio | Decisão de implementação |
|-----------|--------------------------|
| PE-101 | Aba com objetivo único de monitorar faturamento; modal continua com objetivo único de configurar visualizações. |
| PE-102 | Título de aba "Financeiro", filtros identificáveis, títulos explícitos nos cards e tooltips nas definições. |
| PE-103 | KPIs e gráfico são o foco; "Ver todas" são ações secundárias (`variant="link"`/ghost/outline discreto) e "Salvar" segue principal no modal. |
| PE-201 | Ordem: filtros → faixa de KPIs → gráfico → Visão global → Vencidas → Próximos vencimentos. |
| PE-202 | Filtros e faixa de KPIs ficam no topo da aba; cards operacionais abaixo da dobra no desktop. |
| PE-203 | Linha Total destacada (fundo/peso), Inadimplência com peso apropriado; Vencidas destaca valor e dias de atraso sem competir com KPIs. |
| PE-204 | Cada bloco em seu próprio card/seção (faixa de KPIs, gráfico, visão global, vencidas, próximos). |
| PE-205 | Vencidas limitada a 5; Próximos limitados à janela de 7 dias; listas completas via "Ver todas" em Cobranças. |
| PE-301 | Layout de monitoramento dentro do Dashboard, não listagem completa. |
| PE-402 | Erro de carregamento com `EmptyState` + botão "Tentar novamente"; mensagens de falha da action exibidas em toast/estado com orientação. |
| PE-403 | Salvar configuração mantém `toast.success('Configuração do Dashboard salva')` existente; filtros têm feedback visual imediato. |
| PE-404 | Skeleton/`TabLoading` na primeira carga; indicador discreto de atualização ao trocar filtro; desabilitar ações enquanto carrega, se necessário. |
| PE-501 | Estados vazios contextuais: sem escola ("Selecione uma escola"), sem ano letivo, sem parcelas no período, sem vencidas, sem próximos vencimentos, aba sem visualizações ativas. |
| PE-502 | Mensagens distintas para "nenhuma parcela no período" e "nenhuma parcela para o tipo selecionado" nos cards/gráfico. |
| PE-601 | Filtros, KPIs, gráfico, tabela de composição e cards operacionais funcionam em 360 px sem rolagem horizontal. |
| PE-602 | `DashboardKpiStrip` adapta 5 colunas em breakpoints; gráfico `ResponsiveContainer`; Visão global vira linhas/cards empilhados no mobile; cards operacionais usam listas flexíveis com `min-w-0`/truncamento. |
| PE-603 | Pills de tipo com `min-h-[44px]` no mobile; ícones de informação `ChartInfoTooltip` (h-9 w-9 no mobile); botões "Ver todas" com altura de toque adequada. |
| PE-604 | KPIs permanecem acima de gráfico/cards; cards operacionais preservam aluno, turma, tipo, valor e prazo/atraso no mobile. |
| PE-701 | Fluxo: filtros → leitura de KPIs → comparação mensal → composição → ações urgentes → "Ver todas" em Cobranças. |
| PE-703 | Filtros sempre visíveis com valores atuais; Cobranças mostra nos controles a situação e o tipo recebidos do Dashboard. |
| PE-704 | Ano ativo, mês atual e tipo "Todas" pré-selecionados; filtros agrupados em um card compacto. |
| PE-801 | Barras agrupadas por mês para comparar Previsto x Recebido. |
| PE-802 | Vencidas e Próximos destacam atraso/prazo e valor com tipografia tabular. |
| PE-803 | Duas séries com cores distintas e legenda visível (exceção justificada à cor única da aba Acadêmico). |
| PE-804 | Eixo de 12 meses do ano letivo evidencia evolução mensal. |
| PE-805 | Listas operacionais resumidas com limite/janela e acesso ao restante em Cobranças. |
| PE-901 | Pills usam texto + check (`ClickablePill`), séries do gráfico têm legenda, estados de atraso/prazo usam texto, não só cor. |
| PE-902 | Selects, pills, tooltips, gráfico e "Ver todas" operáveis por teclado com foco visível. |
| PE-904 | Pills com `aria-pressed`, itens bloqueados no modal com tooltip e cadeado, loading/refresh anunciados. |
| PE-905 | Rótulos e mensagens do domínio: "Previsto no mês", "Recebido no mês", "Em aberto", "Vencido", "Inadimplência", "Visão global e por tipo", "Vencidas em destaque", "Próximos vencimentos", "Ver todas". |

Nenhuma decisão do plano contradiz os princípios; nenhum trade-off pendente.

## Project Structure

### Documentation (this feature)

```text
specs/054-dashboard-financeiro/
├── plan.md              # Este arquivo
├── research.md          # Decisões técnicas (Phase 0)
├── data-model.md        # Entidades, regras de cálculo e invariantes
├── contracts/
│   ├── dashboard-financeiro-actions.md
│   └── financeiro-ui.md
├── quickstart.md        # Validação end-to-end
├── checklists/
│   └── requirements.md
└── tasks.md             # Gerado por /speckit.tasks (não criado aqui)
```

### Source Code (repository root)

```text
src/
├── lib/
│   ├── faturamento-tipos.ts                      # ESTENDIDO: tipo de cobrança, situação 'a_vencer', DTOs
│   ├── faturamento-calculo.ts                    # ESTENDIDO: classificação, resumo/KPIs, série mensal, composição, filtro de cobranças, datas locais
│   ├── dashboard-config.ts                       # ESTENDIDO: DashboardTabId 'financeiro' + 9 visualizações com permissões/tooltips
│   ├── actions/
│   │   ├── dashboard-financeiro.ts               # NOVO: getDashboardFinanceiro (validação permissão/escola, carga paginada, DTO)
│   │   └── faturamento.ts                        # ESTENDIDO: listarCobrancas (tipo, a_vencer, permissão/escopo, helper compartilhado)
│   └── tab-routes.tsx                            # sem alteração (rota /faturamento/cobrancas já existe)
├── app/(app)/(auth)/page.tsx                     # ESTENDIDO: aba Financeiro, abas filtradas por permissão, children alinhados
└── components/
    ├── dashboard/
    │   ├── dashboard-kpi-strip.tsx               # ESTENDIDO: suporta 5 KPIs e valores formatados (string)
    │   ├── dashboard-config-dialog.tsx           # ESTENDIDO: oculta aba Financeiro sem permissão; mantém padrão das demais
    │   └── financeiro/                           # NOVO
    │       ├── financeiro-tab.tsx                # estado de filtros/carga, orquestração dos blocos
    │       ├── financeiro-filtros.tsx            # ano letivo, mês de referência, pills de tipo
    │       ├── financeiro-kpis.tsx               # monta itens da faixa única (5 KPIs, moeda/percentual, tooltips)
    │       ├── financeiro-previsto-recebido-chart.tsx
    │       ├── financeiro-visao-global-card.tsx
    │       ├── financeiro-vencidas-card.tsx
    │       └── financeiro-proximos-card.tsx
    └── faturamento/
        └── cobrancas-client.tsx                  # ESTENDIDO: filtro tipo, situação A vencer, leitura de query params, passa pessoaId
```

**Structure Decision**: manter o padrão feature-based: regras puras/classificação em `src/lib/faturamento-calculo.ts` (importável por servidor e cliente, sem `'use server'`), action da aba em `src/lib/actions/dashboard-financeiro.ts`, componentes visuais em `src/components/dashboard/financeiro/`, integração do Dashboard em `src/app/(app)/(auth)/page.tsx` + `dashboard-config.ts`/`dashboard-config-dialog.tsx`, e extensão da tela de Cobranças em `src/components/faturamento/cobrancas-client.tsx` + `src/lib/actions/faturamento.ts`. Sem novas rotas, abas de navegação ou migrations.

## Complexity Tracking

Nenhuma violação constitucional. Não há exceções a justificar.

## Phase 0 — Research (resumo)

Decisões completas em [research.md](./research.md). Principais:

1. **Sem migrations**: `dashboard_preferencias` guarda `visualizacao_id` livre; as 9 novas visualizações entram só no registry `DASHBOARD_TABS`/`DASHBOARD_VISUALIZATIONS` e passam automaticamente pela validação de `salvarDashboardPreferencias`.
2. **Fonte única de cálculo**: estender `src/lib/faturamento-calculo.ts` com funções puras usadas pela action do Dashboard e por `listarCobrancas`; a tela de Cobranças usa a mesma função de filtro/situação derivada, garantindo paridade.
3. **Classificação de tipo de cobrança**: classificar o plano pela categoria da turma da matrícula (`classificarTurma(tipos_turma)`): `aee`/`complementar` → `aee_complementar`; demais → `curricular`. Evita depender de `config_origem_id`, que vira `NULL` ao editar valores de plano curricular. Regra idêntica na aba e em Cobranças.
4. **Cálculo no servidor**: a action carrega planos, matrículas/turmas/alunos e mensalidades do ano em lote (paginação `.range()` em blocos de 1.000 e chunks de `in`), monta parcelas internamente e devolve somente agregados/DTOs permitidos; nenhum dado restrito (CPF/saúde) sai do servidor.
5. **Permissões**: visibilidade da aba e das visualizações usa o mesmo mapa `permissoesPorRecurso` já derivado no Dashboard; a action valida permissão/escola no servidor e devolve apenas os blocos permitidos; o modal oculta a aba Financeiro quando nenhuma de suas visualizações é permitida.
6. **Datas locais**: helpers `hojeISO`, `somarDiasISO`, `diferencaDiasISO` e comparação por strings `YYYY-MM-DD` (mesmo padrão do módulo financeiro), evitando deslocamento UTC; janela de próximos vencimentos = hoje até hoje + 6 dias inclusive.
7. **Navegação "Ver todas"**: `router.push('/faturamento/cobrancas?...')` com `situacao`, `tipo`, `ano` e `escola` (superadmin); o `TabWorkspace` abre/foca a aba de Cobranças e `CobrancasClient` lê os parâmetros uma vez via `useTabSearchParams()`, aplicando-os aos controles visíveis.
8. **Cobranças**: `listarCobrancas` ganha `tipo`, `situacao='a_vencer'`, validação de permissão/escopo e usa os helpers compartilhados; "A vencer" = parcelas pendentes com vencimento hoje ou no futuro (`derivada === 'pendente'`).
9. **Gráfico**: Recharts `BarChart` agrupado com 12 categorias; `Previsto` = `var(--muted-foreground)` (neutro cinza-azulado), `Recebido` = `var(--primary)`; `Legend`/`SemanticLegend` visível; valores zero convertidos em `null` para não desenhar barra/rótulo e o tooltip omite séries sem valor; `ChartInfoTooltip` explica o gráfico; `ResponsiveContainer` sem rolagem horizontal.
10. **Faixa de KPIs**: estender `DashboardKpiStrip` para aceitar valor `number | string` (moeda/percentual já formatados) e layout de 5 itens (ex.: `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5`), mantendo o comportamento de 4 itens da Visão Geral.
11. **Navegação/abas**: `DashboardTabId` ganha `'financeiro'`; a aba só entra em `tabs`/children se ao menos uma visualização dela for permitida; `TabVazia` cobre aba com todas as visualizações desativadas; URL `?tab=financeiro` inválida cai na primeira aba válida (`ModernTabs.isValid`).
12. **Sem novas dependências**: Recharts, Radix/shadcn, lucide e helpers existentes cobrem toda a UI.

## Phase 1 — Design & Contracts

Artefatos:

- [data-model.md](./data-model.md): tabelas existentes usadas, DTOs, classificação de tipo, regras de cálculo (KPIs, série mensal, visão global, vencidas, próximos vencimentos), invariantes e formatação.
- [contracts/dashboard-financeiro-actions.md](./contracts/dashboard-financeiro-actions.md): contrato da action `getDashboardFinanceiro`, helpers puros compartilhados e extensão de `listarCobrancas`.
- [contracts/financeiro-ui.md](./contracts/financeiro-ui.md): contrato da aba no Dashboard, modal de configuração, componentes, filtros, navegação "Ver todas", Cobranças (novos filtros/query params), responsividade e acessibilidade.
- [quickstart.md](./quickstart.md): cenários de validação end-to-end, comandos de verificação e consultas SQL de apoio.

### Ordem de implementação sugerida

1. Estender `faturamento-tipos.ts` e `faturamento-calculo.ts` (tipos, classificação, datas, resumo/KPIs, série mensal, visão global, vencidas/próximos, filtro de cobranças) e cobrir com `tsc`.
2. Estender `listarCobrancas` (tipo, `a_vencer`, permissão/escopo, helper compartilhado) e `CobrancasClient` (filtros, query params, pessoaId).
3. Criar `src/lib/actions/dashboard-financeiro.ts` com `getDashboardFinanceiro` (resolução de escola/ano/permissões, carga paginada, DTO por permissão).
4. Estender `dashboard-config.ts` com aba e 9 visualizações e registrar permissões/tooltips exatos.
5. Estender `DashboardKpiStrip` e criar componentes em `src/components/dashboard/financeiro/`.
6. Integrar a aba e a filtragem de abas em `(auth)/page.tsx` e `dashboard-config-dialog.tsx`.
7. Verificação: `npx tsc --noEmit`, `npx eslint` nos arquivos alterados, `npx next build` e quickstart.

## Riscos e Mitigações

| Risco | Mitigação |
|-------|-----------|
| Números da aba divergirem de Cobranças | Funções puras únicas em `faturamento-calculo.ts` para classificação, situação derivada, resumo e filtro; quickstart compara os dois recortes com dados conhecidos. |
| Classificação errada de planos curriculares editados (config_origem_id = NULL) | Classificar pela categoria da turma da matrícula (`classificarTurma`), não por `config_origem_id`; mesma função em aba e Cobranças. |
| Parcelas truncadas pelo limite do PostgREST (1.000 linhas) | Leitura paginada em blocos de 1.000 com `.range()` e chunks de ids; helper de paginação reutilizável na action. |
| Fuso horário alterar vencimento/atraso/dia atual | Comparações e cálculos por strings `YYYY-MM-DD` com data local (helpers `hojeISO`/`somarDiasISO`/`diferencaDiasISO`), sem `new Date(string)` para datas puras. |
| Vazamento de dados para perfil sem permissão | Aba/visualizações filtradas no cliente por `permissoesPorRecurso`; action valida `pessoaId` + permissão + escola e só retorna blocos permitidos; item sem permissão bloqueado no modal. |
| Modal/Dashboard exibindo aba sem permissão | Filtro explícito da aba `financeiro` no Dashboard e no modal quando nenhuma visualização dela for permitida; `ModernTabs` ignora `?tab=financeiro` inválido. |
| Desalinhamento entre `tabs` e `children` no `DashboardTabs` | Construir `abasVisiveis` e children a partir da mesma lista filtrada, mantendo um child por aba visível. |
| Gráfico exibir "0" em meses sem parcelas | Converter valores zero em `null` nos dados do gráfico e tooltip omitir valores nulos; nenhum `LabelList`; estado vazio quando não há nenhuma parcela no ano. |
| "Ver todas" abrir Cobranças sem refletir filtros | Query params padronizados (`situacao`, `tipo`, `ano`, `escola`), leitura via `useTabSearchParams`, inicialização dos estados dos filtros e controles visíveis refletindo os valores; quickstart valida cada botão. |
| Layout estourar no celular (5 KPIs, tabela de composição, valores longos) | `DashboardKpiStrip` com breakpoints progressivos; Visão global em linhas/cards no mobile; listas operacionais flexíveis com quebra de texto/truncamento; `ResponsiveContainer` no gráfico; teste em 360/768/1366/1920. |
| `DashboardKpiStrip` quebrar a Visão Geral existente | Manter o comportamento atual para 4 itens e apenas adicionar suporte a string e ao caso de 5 itens; verificar aba Visão Geral no quickstart. |

## Post-Design Constitution Re-check

- Nenhuma migration e nenhuma dependência nova; nenhuma tabela existente alterada.
- Toda leitura em Server Actions com `pessoaId`, validação de permissão e escopo de escola; helpers neutros apenas para lógica pura. Sem escrita/auditoria (feature somente leitura).
- Design System reutilizado (PageSection/Card, Select, ClickablePill, Tooltip, EmptyState, Recharts, tokens oficiais), responsivo de 360 px a 1920 px sem rolagem horizontal, Dark Mode preservado.
- Regras de negócio centralizadas e compartilhadas com Cobranças; permissões e configuração individual seguem o padrão do Dashboard (spec 049).
- Gate aprovado.
