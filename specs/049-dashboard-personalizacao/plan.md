# Implementation Plan: Dashboard — Aba Fixa, Cabeçalho Enxuto e Personalização por Profissional

**Branch**: `049-dashboard-personalizacao` | **Date**: 2026-12-09 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/049-dashboard-personalizacao/spec.md`

## Summary

Reorganizar o Dashboard em três frentes:

1. **Navegação**: o Dashboard passa a ser aba fixa, sem fechamento e fora do limite; o sistema permite 6 abas de trabalho + Dashboard = 7.
2. **Apresentação**: o cabeçalho deixa de ser um card lilás com atalhos e passa a ser uma faixa plana com data, saudação, escola em destaque, ano letivo e o botão "Configuração do Dashboard"; a Visão Geral perde os cards de frequência, ganha KPIs em faixa única com tooltips, aniversariantes com modal completo e ocupação sem a legenda "taxa"; a aba Acadêmico usa cor única, tooltips explicativos e a contagem correta de Alunos por Etapa; a aba Frequência é removida.
3. **Personalização**: um modal por abas, gerado do mesmo registry do Dashboard, permite ativar/inativar cada KPI/card/gráfico por profissional. A configuração é individual, persiste entre dispositivos e nunca sobrepõe a permissão do perfil.

A abordagem exige **1 migration** (tabela de preferências + 4 funções SQL de agregação), **0 novas dependências npm**, **0 novos recursos de permissão** e a extração de um acumulador de frequência compartilhado para o Risco de Evasão considerar turmas de Aula Dada. Nenhum dado acadêmico, de matrícula, turma ou frequência é alterado.

## Technical Context

**Language/Version**: TypeScript 5 + Next.js 16.2.4 (App Router) + React 19.2.4

**Primary Dependencies**: Server Actions (`'use server'`) com `getSupabaseAdmin()`, Supabase JS, shadcn/ui (`Dialog`, `Tabs`, `Tooltip`, `Select`, `Button`, `Input`, `Label`, `Card`), componentes oficiais (`PageContainer`, `PageSection`, `EmptyState`, `ClickablePill`, `SearchInput`, `StatCard`), Tailwind v4, `lucide-react`, `sonner`, `recharts`. Nenhuma biblioteca nova.

**Storage**: PostgreSQL (Supabase).
- Nova tabela: `dashboard_preferencias`.
- Novas funções: `dashboard_kpis`, `dashboard_alunos_por_etapa`, `dashboard_aniversariantes`, `dashboard_ocupacao_por_turma`.
- Leitura existente: `academico_matriculas`, `academico_anos_letivos`, `academico_etapas_ensino`, `turmas`, `turmas_profissionais`, `turmas_disciplinas`, `people`, `academico_matrizes_curriculares`, `academico_metodos_avaliacao`, `academico_frequencias_dia`, `academico_frequencias_aula`, `quadro_aulas`, `quadro_aulas_horarios`, `quadro_aulas_datas_extras`, `quadro_aulas_extras_horarios`.
- Nenhuma coluna/tabela existente é alterada.

**Testing**: o repo não possui runner de testes. Gates: `npx tsc --noEmit`, `npx next build`, `npx eslint` (comparar com achados pré-existentes) e o roteiro manual `quickstart.md` em 360 px, 768 px, 1366 px e 1920 px.

**Target Platform**: Web responsiva (desktop 1366×768 como breakpoint principal; mobile a partir de 360 px, sem rolagem horizontal).

**Project Type**: Aplicação web full-stack Next.js (feature-based, Server Actions, navegação por abas internas com keep-alive).

**Performance Goals**:
- KPIs e Alunos por Etapa em uma chamada RPC cada, sem N+1 e sem depender do limite de linhas do PostgREST.
- Risco de Evasão com consultas em lote por tabela de frequência (1 consulta para `por_dia`, 1 para `por_aula` + 1 para horários ativos), em vez de N+1 por aluno.
- Aniversariantes e ocupação em uma chamada RPC cada.
- Configuração carregada em uma consulta por `pessoa_id`; salvamento em um único `upsert` em lote.
- Interações do modal (abas, pills, busca, ordenação) puramente locais, sem round-trip.

**Constraints**:
- Toda leitura/escrita via Server Actions; nenhuma API Route.
- Permissão validada no servidor; a configuração nunca concede acesso.
- Multi-tenant: toda consulta filtra `school_id` e `ano_letivo_id`; nenhum hardcode.
- Ano letivo = `status = 'ativo'` da escola; sem seletor de ano nesta feature.
- Design tokens (sem hex), dark mode, componentes oficiais.
- Sistema de abas com keep-alive preservado; Dashboard é `HOME_MODULE`.
- Migration aplicada manualmente no SQL Editor (convenção do repo), antes do uso do Dashboard.
- Nenhuma dependência npm nova; nenhum recurso de permissão novo.

**Scale/Scope**:
- 3 abas no Dashboard: Visão Geral, Acadêmico, Alertas.
- 14 visualizações configuráveis (7 + 5 + 2).
- 1 página principal, 1 modal novo, 1 faixa de KPIs, 5 gráficos ajustados, 1 card de aniversariantes ajustado, 1 card/gráfico de ocupação ajustado.
- ~1–5 escolas por rede, ~10–100 turmas por escola, ~100–5.000 matrículas por ano.
- Limite de 7 abas totais (6 de trabalho + Dashboard).

## Constitution & Product Experience Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Constitution

- **I. Server Actions First** — `getDashboardData`, `getDashboardPreferencias` e `salvarDashboardPreferencias` ficam em `src/lib/actions/dashboard.ts`; todas as leituras/escritas do Dashboard passam por elas. Nenhuma API Route. ✅
- **II. Security First** — a action recebe `pessoaId`, resolve `people.is_super_admin` e `getPermissoesPorPessoa` no servidor e retorna vazio para grupos sem permissão. A configuração não altera permissões. Superadmin e setup preservam o comportamento atual. ✅
- **III. Multi-Tenant by Design** — todas as queries/RPCs recebem `school_id` e `ano_letivo_id`; nenhuma consulta global. O superadmin seleciona a escola; o profissional comum usa a escola do contexto. ✅
- **IV. Design Tokens over Hardcoded Styles** — apenas tokens (`bg-card`, `bg-background`, `bg-muted`, `text-foreground`, `text-muted-foreground`, `border-border`, `text-primary`, `var(--primary)` nos gráficos). Nenhum hex. ✅
- **V. Dark Mode Compatibility** — cabeçalho, faixa de KPIs, modal, pills e tooltips usam tokens semânticos; `var(--primary)` acompanha o tema. ✅
- **VI. shadcn/ui as UI Standard** — `Dialog`, `Tabs`, `Tooltip`, `Select`, `Button`, `Input`, `Label`, `Card`, `Table` e `ClickablePill` oficial. Nenhum controle nativo estilizado. ✅
- **VII. Database Through Migrations** — nova tabela e quatro funções SQL em `supabase-migrations/dashboard_personalizacao.sql`. Nenhuma alteração manual em produção. ✅
- **VIII. Auditability First** — a feature não cria/edita/exclui dados acadêmicos, financeiros, de matrícula, turma ou permissão. Preferência de visualização é estado de UI individual e não é auditada (não é operação crítica). A remoção da aba Frequência não apaga dados. ✅
- **IX. Feature-Based Architecture** — registry em `src/lib/dashboard-config.ts`, componentes em `src/components/dashboard/`, actions em `src/lib/actions/dashboard.ts`; reuso de `src/components/tabs/` e `src/lib/tab-routes.tsx`. Nenhuma estrutura paralela. ✅
- **X. No New Patterns Without Approval** — nenhuma lib nova de estado/UI/autenticação/persistência; reutiliza tabs, dialogs, tooltips, pills e o padrão de Server Actions. A única novidade é a tabela de preferências, exigida pela spec. ✅
- **XI. Design System First** — reutiliza `PageContainer`, `PageSection`, `EmptyState`, `ClickablePill`, `SearchInput`, `Button`, `Dialog`, `Tabs`, `Tooltip`; o novo `DashboardKpiStrip` e o `DashboardConfigDialog` são componentes da feature, com contrato documentado em `contracts/dashboard-ui.md`. ✅

### Product Experience

| Princípio | Como o plano atende |
|---|---|
| **PE-101** | O Dashboard continua sendo o painel de monitoramento; o modal tem um único objetivo (escolher visualizações). |
| **PE-102** | Cabeçalho plano comunica profissional, escola e ano; o botão de configuração fica evidente ao lado. |
| **PE-103** | "Configuração do Dashboard" é a única ação principal do cabeçalho; atalhos removidos. |
| **PE-201** | KPIs no topo; aniversariantes/ocupação depois; frequência sai da Visão Geral. |
| **PE-202** | KPIs e aniversariantes acima da dobra no desktop 1366×768. |
| **PE-203** | Nome da escola com peso maior que o ano; KPIs com peso uniforme. |
| **PE-204** | Um único bloco de KPIs; gráficos agrupados por aba; cada visualização é um item do registry. |
| **PE-205** | "Ver todos" dos aniversariantes e o modal de configuração usam divulgação progressiva. |
| **PE-301** | O Dashboard permanece layout de monitoramento, não de listagem/cadastro. |
| **PE-302** | Lista completa de aniversariantes e configuração ficam em modais próprios, sem substituir o layout. |
| **PE-403** | `salvarDashboardPreferencias` retorna sucesso e o modal exibe toast; o Dashboard reflete imediatamente. |
| **PE-501** | Estados vazios de aniversariantes, gráficos, risco e abas sem visualizações usam `EmptyState` com orientação. |
| **PE-502** | Busca de aniversariante sem resultado tem mensagem distinta de "nenhum aniversariante no mês". |
| **PE-601** | Layout funciona de 360 px a 1920 px, sem rolagem horizontal. |
| **PE-602** | Faixa de KPIs 2×2 no mobile e 4 colunas no desktop; gráficos usam `ResponsiveContainer` e rótulos truncados. |
| **PE-603** | Ícones de informação, pills, botões e abas têm área de toque adequada. |
| **PE-604** | Ordem KPIs → aniversariantes/ocupação preservada; no modal, a ordem das abas é a mesma do Dashboard. |
| **PE-701** | Dashboard é o ponto de partida fixo; 6 abas de trabalho + 1 fixa. |
| **PE-703** | Aba ativa do Dashboard e aba ativa do modal são sempre visíveis. |
| **PE-704** | Modal e Dashboard iteram o mesmo `DASHBOARD_TABS`. |
| **PE-705** | O `draft` do modal preserva alterações entre abas; Cancelar descarta. |
| **PE-801** | RPCs garantem contagens corretas de Alunos, Matrículas, Docentes, Turmas e Alunos por Etapa. |
| **PE-803** | Barras dos gráficos usam uma única cor primária, sem degradê. |
| **PE-805** | Modal de aniversariantes oferece busca por nome e ordenação por dia. |
| **PE-901** | Pills "Ativo"/"Inativo" comunicam estado por texto + preenchimento + ícone. |
| **PE-902** | Modal, abas, pills, tooltips e busca são operáveis por teclado; foco visível. |
| **PE-904** | Item bloqueado exibe `Lock` + tooltip e não pode ser alterado. |
| **PE-905** | Rótulos do domínio: "Configuração do Dashboard", "Ver todos", "Alunos por Etapa de Ensino", "Risco de Evasão", "Aula Dada". |

**Trade-offs documentados**:
- **RPCs em vez de agregação em JS**: adiciona 4 funções SQL, mas corrige contagens distintas e evita o limite de linhas do PostgREST. Justificado pela falha relatada em Alunos por Etapa.
- **Configuração global por profissional**: a mesma preferência vale para todas as escolas. Decisão de produto; simplifica a chave e evita configurações divergentes por unidade.
- **Pizza de turno com uma cor e opacidades**: mantém o tipo de gráfico atual e a leitura das fatias sem degradê nem múltiplas cores.
- **Limites de risco preservados**: a feature não define novos limites (pendência do produto); apenas inclui `por_aula` e reutiliza a regra de frequência.
- **Permissão no servidor retorna vazio em vez de erro**: a página não quebra; o item simplesmente não aparece, e o modal mostra o bloqueio.

**Reavaliação pós-Phase 1**: migration, registry, contratos, DTOs e consultas foram revisados contra a Constituição e os princípios PE. Nenhuma violação nova; o gate permanece aprovado. ✅

## Project Structure

### Documentation (this feature)

```text
specs/049-dashboard-personalizacao/
├── plan.md              # Este arquivo
├── spec.md              # Especificação
├── research.md          # Decisões e alternativas (Phase 0)
├── data-model.md        # Tabela, funções SQL e DTOs (Phase 1)
├── quickstart.md        # Roteiro de validação manual
├── contracts/
│   └── dashboard-ui.md  # Contratos de actions, registry e UI
├── checklists/
│   └── requirements.md  # Checklist da spec
└── tasks.md             # (/speckit.tasks — não criado aqui)
```

### Source Code (repository root)

```text
src/
├── app/(app)/(auth)/
│   └── page.tsx                                      # MOD: orquestra dados, preferências, header e 3 abas
├── components/dashboard/
│   ├── dashboard-hero.tsx                            # MOD: cabeçalho plano + botão de configuração
│   ├── dashboard-tabs.tsx                            # MOD: tipos derivados do registry; sem Frequência
│   ├── dashboard-config-dialog.tsx                   # NEW: modal por abas, pills, pendências e bloqueios
│   ├── dashboard-kpi-strip.tsx                       # NEW: faixa única de KPIs com tooltips
│   ├── aniversariantes-list.tsx                      # MOD: top 5 + modal "Ver todos" com busca/ordenação
│   ├── ocupacao-por-turma-chart.tsx                  # MOD: sem Legend "taxa", tooltip, espaçamento, domínio dinâmico
│   ├── alunos-por-etapa-chart.tsx                    # MOD: cor única, sem gradiente, ChartInfoTooltip
│   ├── alunos-por-tipo-chart.tsx                     # MOD: cor única, sem gradiente, ChartInfoTooltip
│   ├── alunos-por-deficiencia-chart.tsx              # MOD: cor única, sem gradiente, ChartInfoTooltip
│   ├── alunos-por-transtorno-chart.tsx               # MOD: cor única, sem gradiente, ChartInfoTooltip
│   ├── alunos-por-turno-chart.tsx                    # MOD: uma cor com opacidade, ChartInfoTooltip
│   ├── chart-helpers.tsx                             # MOD: ChartInfoTooltip; remove CHART_SINGLE_BAR_GRADIENT_ID
│   ├── risco-evasao-table.tsx                        # MOD: descrição reflete por_dia + por_aula (sem mudar layout)
│   ├── frequencia-hero-card.tsx                      # DELETE: não usado após remoção da Frequência
│   ├── frequencia-media-card.tsx                     # DELETE: não usado após remoção da Frequência
│   └── frequencia-por-turma-chart.tsx                # DELETE: não usado após remoção da Frequência
├── components/tabs/
│   ├── tab-provider.tsx                              # MOD: 6 abas de trabalho + Dashboard fixo; closeTab no-op
│   └── tab-bar.tsx                                   # MOD: sem X no Dashboard
├── lib/
│   ├── dashboard-config.ts                           # NEW: registry único de abas/visualizações/permissões/tooltips
│   ├── frequencia-calculo.ts                         # NEW: acumulador compartilhado extraído do Boletim
│   └── actions/
│       ├── dashboard.ts                              # MOD: RPCs, filtro de ano, risco em lote, preferências
│       ├── boletim.ts                                # MOD: usa o acumulador compartilhado (sem mudança de retorno)
│       └── schools.ts                                # MOD: remove getDashboardData duplicado/morto
└── lib/tab-routes.tsx                                # MOD: MAX_WORK_TABS = 6 (Dashboard fora do limite)

supabase-migrations/
└── dashboard_personalizacao.sql                      # NEW: tabela + 4 funções SQL
```

**Structure Decision**: manter a feature nos diretórios existentes do Dashboard (`src/components/dashboard/`, `src/app/(app)/(auth)/page.tsx`, `src/lib/actions/dashboard.ts`) e no sistema de abas (`src/components/tabs/`). O registry `src/lib/dashboard-config.ts` é a única fonte de definição. O único artefato de banco é uma migration com uma tabela de preferências e funções de leitura. Nenhuma nova biblioteca ou padrão de estado é introduzido.

## Phases

### Phase 1 — Fundação de dados, registry e preferências (US3)

**Objetivo**: persistir a configuração individual e ter uma fonte única de abas/visualizações/permissões.

- Criar `supabase-migrations/dashboard_personalizacao.sql`:
  - tabela `dashboard_preferencias` (RLS, trigger, índice, unique);
  - funções `dashboard_kpis`, `dashboard_alunos_por_etapa`, `dashboard_aniversariantes`, `dashboard_ocupacao_por_turma`.
- Criar `src/lib/dashboard-config.ts`:
  - `DASHBOARD_TABS` (Visão Geral, Acadêmico, Alertas);
  - `DASHBOARD_VISUALIZATIONS` (14 itens) com IDs, labels, descrições, `defaultActive`, permissões e tooltips;
  - `DASHBOARD_VISUALIZATION_IDS` para validação server-side.
- Criar `src/lib/frequencia-calculo.ts`:
  - `acumularRegistrosFrequencia(registros, criterio, horariosAtivos)` com a semântica atual do Boletim (`P`/`FJ` presença; `F`/`FJ` falta);
  - ajustar `calcularFrequenciaBoletim` para usá-lo, sem alterar o retorno.
- Em `src/lib/actions/dashboard.ts`:
  - adicionar `getDashboardPreferencias(pessoaId)` e `salvarDashboardPreferencias(pessoaId, itens)` com validação de IDs e `revalidatePath('/')`;
  - preparar `getDashboardData(schoolId, pessoaId)` para resolver ano letivo e permissões.
- Remover `getDashboardData` duplicado de `src/lib/actions/schools.ts`.

**Validação**: aplicar a migration, chamar as RPCs no SQL Editor e conferir os números; salvar/ler preferências via action.

---

### Phase 2 — Dashboard fixo e cabeçalho (US1, US2)

**Objetivo**: Dashboard não fecha e não consome vaga; cabeçalho plano e com configuração.

- `src/lib/tab-routes.tsx`: substituir `MAX_TABS` por `MAX_WORK_TABS = 6`.
- `src/components/tabs/tab-provider.tsx`:
  - contar apenas abas com `module !== HOME_MODULE` no limite;
  - bloquear a 7ª aba de trabalho com toast;
  - `closeTab(HOME_MODULE)` retorna `null` sem alterar o estado;
  - manter `openOrFocus` focando o Dashboard existente.
- `src/components/tabs/tab-bar.tsx`: renderizar o botão X apenas para `module !== HOME_MODULE`.
- `src/components/dashboard/dashboard-hero.tsx`:
  - remover `bg-secondary`, `rounded-2xl`, `shadow-sm` e os quick actions;
  - `<header>` com `border-b border-border pb-5 mb-6`;
  - data, "Olá, {nomeCompleto}", escola em destaque, ano letivo, aviso de ausência;
  - `Select` de escola apenas para superadmin;
  - `Button variant="outline"` "Configuração do Dashboard" com `Settings2`, `min-h-[44px]`;
  - layout `flex-col` → `sm:flex-row`.
- `src/app/(app)/(auth)/page.tsx`: usar `nomeCompleto` do `useAuth` (não derivar do e-mail) e passar `onOpenConfig`.

**Validação**: 6 abas + Dashboard = 7; 7ª bloqueada; X ausente no Dashboard; cabeçalho sem card/atalhos; botão abre o modal (placeholder até a Phase 3).

---

### Phase 3 — Modal, Visão Geral e aniversariantes (US3, US4)

**Objetivo**: personalização funcional e Visão Geral enxuta.

- Criar `src/components/dashboard/dashboard-config-dialog.tsx`:
  - `Dialog` `max-w-2xl`, `p-0 gap-0`, header/body/footer;
  - `Tabs` geradas de `DASHBOARD_TABS`;
  - `draft` único inicializado ao abrir; pills `ClickablePill` "Ativo"/"Inativo";
  - item bloqueado: `Lock` + `Tooltip` "Requer acesso a ...", sem alteração;
  - Salvar chama `salvarDashboardPreferencias`; Cancelar descarta; erro mantém o modal.
- Criar `src/components/dashboard/dashboard-kpi-strip.tsx`:
  - card único com `grid grid-cols-2 lg:grid-cols-4 gap-px bg-border`;
  - células `bg-card`, ícone, valor `text-[28px] font-bold tabular-nums`, label e info tooltip;
  - ordem Alunos, Matrículas Ativas, Docentes, Turmas Ativas; só renderiza ativos/permitidos.
- `src/components/dashboard/aniversariantes-list.tsx`:
  - receber a lista completa e mostrar 5;
  - `Dialog` "Ver todos" com nome, turma, data;
  - `SearchInput` por nome; `Select`/toggle de ordenação por dia (asc/desc);
  - estados vazios distintos.
- `src/components/dashboard/ocupacao-por-turma-chart.tsx`:
  - remover `<Legend>` "taxa";
  - mover `SemanticLegend` para fora da área fixa, com `mt-4`;
  - adicionar `ChartInfoTooltip`;
  - domínio X dinâmico (`max(120, ...)`).
- `src/app/(app)/(auth)/page.tsx`:
  - remover `FrequenciaHeroCard`;
  - renderizar `DashboardKpiStrip`, `AniversariantesList` e `OcupacaoCard`/`OcupacaoPorTurmaChart`;
  - calcular `visivel(id) = (preferencias[id] ?? defaultActive) && permissao[id]`;
  - buscar `getDashboardPreferencias` e `getDashboardData`;
  - card de ocupação calculado a partir de `ocupacaoPorTurma` (soma capacidade/matrículas).

**Validação**: salvar/reabrir configuração; cancelar; item bloqueado; KPIs com tooltips; top 5 + modal; ocupação sem "taxa".

---

### Phase 4 — Aba Acadêmico (US5)

**Objetivo**: cor única, tooltips e contagem correta.

- `src/components/dashboard/chart-helpers.tsx`:
  - remover `CHART_SINGLE_BAR_GRADIENT_ID`;
  - adicionar `ChartInfoTooltip({ text })` com `Info` + `Tooltip` (global provider já existe).
- `alunos-por-etapa-chart.tsx`, `alunos-por-tipo-chart.tsx`, `alunos-por-deficiencia-chart.tsx`, `alunos-por-transtorno-chart.tsx`:
  - remover `<defs><linearGradient>`;
  - `fill="var(--primary)"`;
  - adicionar `ChartInfoTooltip` com o texto do registry.
- `alunos-por-turno-chart.tsx`:
  - manter a pizza, usar `var(--primary)` com opacidades por fatia (sem degradê);
  - adicionar `ChartInfoTooltip`.
- `src/lib/actions/dashboard.ts`:
  - `alunosPorEtapa` via `rpc('dashboard_alunos_por_etapa')`;
  - tipo/deficiência/transtorno/turno com `.eq('ano_letivo_id', anoId)` e `.eq('school_id', schoolId)`;
  - não usar `row.aluno_id` sem selecioná-lo (correção do defeito).
- `src/app/(app)/(auth)/page.tsx`: passar `tooltip` do registry para cada gráfico.

**Validação**: comparar `SUM(dashboard_alunos_por_etapa)` com o total de matrículas curriculares ativas (§10.2 do quickstart); conferir cor única e tooltips.

---

### Phase 5 — Remoção da Frequência e Risco de Evasão (US6, US7)

**Objetivo**: remover a aba Frequência e fazer o risco considerar Aula Dada.

- Remover do `page.tsx`, `dashboard-tabs.tsx` e do registry:
  - `FrequenciaTab`, `TabValue` `'frequencia'`, `FrequenciaHeroCard`, `FrequenciaMediaCard`, `FrequenciaPorTurmaChart`.
- Excluir os 3 componentes de frequência não usados.
- Em `src/lib/actions/dashboard.ts`:
  - remover `frequenciaMedia`/`frequenciaPorTurma` do DTO e das queries;
  - implementar `getRiscoEvasao` com:
    - critério por turma (matriz da etapa → método);
    - consultas em lote por `academico_frequencias_dia` e `academico_frequencias_aula`;
    - `carregarHorariosAtivosPorQuadro` uma vez para `por_aula`;
    - janela `data_matricula`/`data_saida`;
    - `acumularRegistrosFrequencia`;
    - limite atual de 25% e top 10 preservados.
  - `turmasSemProfessor` com filtro de ano.
- `risco-evasao-table.tsx`: atualizar a descrição para "Turmas com alunos acima de 25% de faltas (Por Dia e Por Aula Dada)" e manter o layout.
- Atualizar `riscoEvasao` no DTO e no badge da aba Alertas.

**Validação**: turmas `por_dia` e `por_aula` com faltas aparecem; turma sem lançamentos não aparece; horários inativos ignorados; `?tab=frequencia` cai em aba válida.

---

### Phase 6 — Responsividade, acessibilidade e verificação final (US8)

**Objetivo**: fechar os critérios de aceite e os gates.

- Revisar cabeçalho, faixa de KPIs, gráficos, aniversariantes e modal em 360/768/1366/1920 px.
- Garantir `min-w-0`, `truncateLabel` e `ResponsiveContainer` sem overflow.
- Garantir `Tooltip` acionável por teclado/toque (trigger é um `<button>` focado).
- Garantir pills com `aria-pressed`, foco visível e texto de estado.
- Garantir `EmptyState` para: sem escola, sem ano letivo, sem aniversariantes, busca sem resultado, gráfico sem dados, aba sem visualizações, risco vazio.
- Rodar:
  - `npx tsc --noEmit`
  - `npx next build`
  - `npx eslint` (sem novos achados)
- Percorrer `quickstart.md` §3–§11.
- Conferir que nenhum dado existente foi alterado (contagens de matrículas/frequência antes/depois).

**Validação**: todos os critérios de aceite do `quickstart.md` §12 marcados.

---

## Risks & Mitigations

| Risco | Mitigação |
|---|---|
| Migration não aplicada antes do deploy | Aplicar `dashboard_personalizacao.sql` no SQL Editor; validar as 4 RPCs no quickstart §10 antes de liberar. |
| Refactor do acumulador de frequência regride Boletim/Rendimento | O acumulador é puro e mantém a semântica atual; comparar resultados do Boletim antes/depois no quickstart §9. |
| Divergência entre permissão do cliente e do servidor | Ambos usam `getPermissoesPorPessoa`; o registry é a única fonte de recursos; o servidor retorna vazio para grupos sem permissão. |
| Limite de linhas do PostgREST nos gráficos secundários | Os agregados críticos usam RPC; os gráficos secundários mantêm o padrão atual e o recorte de escola/ano reduz o volume. |
| Pizza de turno com uma única cor ficar ilegível | Opacidades distintas por fatia + legenda com rótulos; sem degradê. |
| Off-by-one no limite de abas | Contar apenas `module !== HOME_MODULE`; teste explícito de 6 + Dashboard e 7ª bloqueada. |
| Tooltip em item bloqueado não abrir por estar `disabled` | Envolver o pill em um wrapper focável (`span tabIndex={0}`) com `Tooltip`; o `ClickablePill` desabilitado permanece sem ação. |
| Modal aberto antes dos dados/permissões carregarem | O modal usa `usePermissoes` (independente de `getDashboardData`) e mostra loading/skeleton nos itens até resolver. |

## Complexity Tracking

> Sem violações constitucionais. A única complexidade adicional é a migration com uma tabela e quatro funções de leitura, justificada por:
> - corrigir contagens distintas que o query builder do Supabase não expressa com precisão;
> - evitar o limite de linhas do PostgREST em Alunos por Etapa e KPIs;
> - centralizar as definições de Alunos, Matrículas, Docentes, Turmas, Aniversariantes e Ocupação.
>
> Nenhuma nova dependência npm, nenhum novo recurso de permissão e nenhum novo padrão de estado/UI foram introduzidos.
