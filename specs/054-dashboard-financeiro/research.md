# Research: Aba Financeiro do Dashboard

**Feature**: `specs/054-dashboard-financeiro/spec.md`

**Date**: 2026-12-15

## Sumário de decisões

| # | Tema | Decisão |
|---|------|---------|
| 1 | Persistência | Sem migrations; reutilizar `dashboard_preferencias` e tabelas existentes de Faturamento |
| 2 | Fonte de cálculo | Funções puras compartilhadas em `src/lib/faturamento-calculo.ts` |
| 3 | Tipo de cobrança | Classificar pela categoria da turma da matrícula (`classificarTurma`) |
| 4 | Carga de dados | Action única com leitura paginada/chunked e cálculo no servidor |
| 5 | Permissões | Aba/visualizações por `permissoesPorRecurso`; action valida no servidor e omite blocos sem permissão |
| 6 | Datas e janelas | Strings `YYYY-MM-DD` locais; janela de próximos = hoje..hoje+6 inclusive |
| 7 | Navegação "Ver todas" | Query params em `/faturamento/cobrancas` lidos via `useTabSearchParams` |
| 8 | Cobranças | Novo filtro Tipo, situação "A vencer", validação de permissão/escopo e helpers compartilhados |
| 9 | Gráfico | Recharts barras agrupadas; `var(--muted-foreground)` e `var(--primary)`; zero → `null` |
| 10 | Faixa de KPIs | `DashboardKpiStrip` estendido para 5 itens e valores formatados |
| 11 | Abas e configuração | Registry único estendido; aba Financeiro filtrada por permissão no Dashboard e no modal |
| 12 | Dependências | Nenhuma dependência nova |

---

## 1. Persistência: sem migrations

**Decision**: Não criar tabelas, colunas ou recursos de permissão. As preferências das novas visualizações usam `dashboard_preferencias` com `visualizacao_id` textual (`financeiro.*`); os dados vêm das tabelas existentes de Faturamento e Matrículas.

**Rationale**:
- `dashboard_preferencias.visualizacao_id` já é `VARCHAR(120)` sem CHECK de valores; a validação de ids válidos é feita em `salvarDashboardPreferencias` via `DASHBOARD_VISUALIZATION_IDS`, que passa a incluir os novos ids automaticamente.
- Nenhum dado novo precisa ser persistido: todos os indicadores são derivados de `faturamento_planos`, `faturamento_mensalidades`, `academico_matriculas` e `turmas`.
- Reutilizar recursos existentes de Faturamento (`faturamento.visao-geral` e `faturamento.cobrancas`) atende à spec e evita seed/migração.

**Alternatives considered**:
- Criar tabela/RPC de agregação financeira: mais complexidade e duplicação de regra; o volume por escola/ano é absorvível em memória e o requisito exige fonte única com Cobranças.
- Criar novos recursos de permissão: rejeitado pela spec (FR-013) e pelo padrão do sistema.

---

## 2. Fonte única de cálculo

**Decision**: Estender `src/lib/faturamento-calculo.ts` (módulo neutro) com:
- `TipoCobranca` (`'curricular' | 'aee_complementar'`), `FiltroTipoCobranca` (`'todas' | TipoCobranca`) e `classificarTipoCobranca(tiposTurma)`.
- `ParcelaFinanceira` (visão interna da parcela com dados de aluno/turma/tipo) e `situacaoDerivadaParcela(parcela, hoje)` reutilizando `derivarSituacaoMensalidade`.
- `calcularResumoFinanceiro(parcelas, { hoje, ano, mesReferencia, tipo })` → KPIs, série mensal, visão global, vencidas e próximos vencimentos.
- `filtrarParcelasCobrancas(parcelas, filtros)` usado por `listarCobrancas` para situação/tipo/busca.
- Helpers de data local (`somarDiasISO`, `diferencaDiasISO`, `mesAnoDeISO`).

**Rationale**:
- A spec exige que os valores usem a mesma regra de cálculo da tela de Cobranças, sem lógica separada.
- Funções puras são testáveis e não dependem de Supabase; a action apenas carrega dados e delega o cálculo.
- `faturamento-calculo.ts` já é o módulo neutro oficial do domínio financeiro, usado por actions e client.

**Alternatives considered**:
- RPCs SQL no banco: duplicariam regras de data/status derivado e exigiriam migration; também dificultariam a construção simultânea da visão global (Todas) e do recorte filtrado.
- Calcular no cliente a partir de parcelas cruas: exporia dados desnecessários e aumentaria o payload; rejeitado por segurança e performance.

---

## 3. Classificação do tipo de cobrança

**Decision**: Classificar cada plano pela matrícula/turma:
- `classificarTurma(turma.tipos_turma)` retorna `'aee'` ou `'complementar'` → `aee_complementar`;
- qualquer outra categoria (incluindo `'curricular'` e `'outra'`) → `curricular`.

Aplicar a mesma função na action do Dashboard e em `listarCobrancas`.

**Rationale**:
- O enunciado define Curricular como planos gerados pela configuração da escola e AEE e Complementares como planos criados por matrícula para AEE/Atividades Complementares.
- `faturamento_planos.config_origem_id` fica `NULL` quando um plano gerado é editado (`atualizarPlano` limpa a origem ao mudar valores financeiros) e também em planos individuais, então usá-lo classificaria erroneamente planos curriculares editados como AEE/Complementares.
- A categoria da turma é a fonte já usada em `gerarPlanosEmMassa`/`matriculas-regras` para separar AEE/Complementar do currículo e é estável.
- Planos de AEE/Complementar só existem em turmas dessas categorias, seguindo as mesmas regras de cálculo dos curriculares.

**Alternatives considered**:
- Usar apenas `config_origem_id IS NOT NULL`: quebra após edição de plano curricular e em exceções individuais.
- Persistir coluna `tipo_cobranca` no plano: exigiria migration/backfill e ainda precisaria da regra de origem; desnecessário.

---

## 4. Carga de dados e cálculo no servidor

**Decision**: Criar `src/lib/actions/dashboard-financeiro.ts` com `getDashboardFinanceiro(schoolId, pessoaId, filtros)`:
1. Validar `pessoaId`, `schoolId` e escopo via `validarEscolaDaPessoa`.
2. Resolver permissões de visualização (`validarPermissao`) para `faturamento.visao-geral` e `faturamento.cobrancas`; exigir ao menos uma.
3. Listar anos letivos da escola e resolver o ano selecionado (filtro válido na escola → senão ano ativo → senão primeiro; sem ano retorna estrutura vazia).
4. Validar `mesReferencia` (1–12, default mês atual) e `tipo` (`todas|curricular|aee_complementar`, default `todas`).
5. Carregar planos do ano/escola; matrículas com aluno e turma (`nome`, `tipos_turma`); mensalidades em blocos paginados.
6. Montar `ParcelaFinanceira[]` apenas no servidor e chamar `calcularResumoFinanceiro`.
7. Retornar apenas os blocos permitidos: `visaoGeral`/KPIs/gráfico somente com `faturamento.visao-geral`; cards operacionais somente com `faturamento.cobrancas`.

Paginação: usar função interna `buscarTodasAsPaginas` ( mesma estratégia de `uniformes.ts`, blocos de 1.000 com `.range(from, to)`) para mensalidades e chunks de `.in()` para ids (ex.: 200 por lote).

**Rationale**:
- Evita truncamento silencioso do PostgREST (limite padrão de 1.000 linhas).
- Minimiza idas ao banco: uma carga de planos/matrículas/mensalidades serve KPIs, gráfico, visão global e cards operacionais.
- Não envia linhas cruas nem dados pessoais ao cliente; somente DTOs agregados e os campos permitidos dos cards.

**Alternatives considered**:
- Múltiplas actions por bloco: mais latência e risco de inconsistência entre indicadores e cards.
- Devolver parcelas cruas para filtros no cliente: payload maior, risco de exposição e retrabalho de cálculo.

---

## 5. Permissões e visibilidade

**Decision**:
- Mapa de permissões por visualização em `dashboard-config.ts`:
  - KPI Previsto/Recebido/Em aberto/Vencido/Inadimplência, gráfico e card Visão global → `faturamento.visao-geral`.
  - Cards Vencidas e Próximos vencimentos → `faturamento.cobrancas`.
- `permissõesPorRecurso` no Dashboard já é calculado a partir de todas as permissões das visualizações; basta adicionar as novas ao registry.
- A aba Financeiro aparece no Dashboard e no modal somente se ao menos uma visualização dela for permitida (para superadmin/setup todas).
- A action valida permissões no servidor e omite dados de blocos sem permissão; nenhum dado proibido trafega.
- Visualizações sem permissão no modal seguem o padrão existente: pill "Bloqueado" com cadeado e tooltip "Requer acesso a ...".

**Rationale**:
- Cumpre FR-001 a FR-015 e o padrão da spec 049 (permissão prevalece sobre preferência, configuração individual).
- Ocultar a aba no Dashboard e no modal para quem não tem nenhuma permissão financeira evita expor a existência de dados financeiros.

**Alternatives considered**:
- Mostrar a aba sempre com itens bloqueados: rejeitado pela spec ("aba aparece somente para operadores com permissão de Faturamento").
- Exigir permissão de `faturamento.configuracao`: não corresponde a visualização de indicadores/cobranças.

---

## 6. Datas, janelas e regras derivadas

**Decision**:
- Usar `hojeISO()` existente (data local do servidor) e helpers puros de string `YYYY-MM-DD`.
- `somarDiasISO(iso, dias)` constrói `new Date(ano, mes-1, dia + dias)` local e devolve `YYYY-MM-DD`.
- `diferencaDiasISO(de, ate)` usa `Date.UTC` apenas com os componentes extraídos para contar dias inteiros sem horário de verão.
- Próximos vencimentos: `vencimento >= hoje && vencimento <= somarDiasISO(hoje, 6)` e `situacao === 'pendente'`.
- Vencidas: `situacao === 'pendente' && vencimento < hoje && vencimento` pertence ao mês/ano de referência; ordenação `vencimento` crescente (mais antigo primeiro) e empate por `id`/nome.
- Vencido do mês (numerador da Inadimplência): mesma condição de vencida + mês de referência; Inadimplência = `previstoMes > 0 ? round((vencidoMes / previstoMes) * 1000) / 10 : null` (`null` exibe "—").
- Recebido no mês: `situacao === 'pago'`, `pago_em` no mês/ano de referência, plano no ano letivo selecionado.
- Em aberto: `situacao === 'pendente' && vencimento >= hoje` (todo o ano).
- Vencido (KPI): `situacao === 'pendente' && vencimento < hoje` (todo o ano).
- Canceladas/isentas nunca entram em nenhum cálculo.

**Rationale**:
- Evita bugs de fuso (ex.: `new Date('2026-12-15')` interpretado como UTC virando dia 14 no fuso local).
- Todas as definições ficam explícitas e testáveis em funções puras, alinhadas às respostas de clarificação.

**Alternatives considered**:
- `date-fns` (instalado): poderia ser usado, mas os helpers são simples e o módulo financeiro já usa strings; manter consistência e reduzir dependência de import no bundle do servidor/cliente.

---

## 7. Navegação "Ver todas" e parâmetros de URL

**Decision**:
- `FinanceiroVencidasCard` navega para `/faturamento/cobrancas?situacao=vencidas&tipo=<tipo>&ano=<anoLetivoId>&escola=<schoolId>` (escola apenas quando superadmin/selecionada).
- `FinanceiroProximosCard` navega com `situacao=a_vencer` e demais parâmetros.
- Usar `useRouter().push(...)`; o `TabWorkspace` já intercepta mudança de pathname/query e abre/foca a aba do módulo `faturamento-cobrancas` na entrada correspondente.
- `CobrancasClient` lê `useTabSearchParams()` apenas na montagem para inicializar `situacao`, `tipo`, `selectedSchoolId` (superadmin) e a preferência de `anoId` a aplicar quando a lista de anos carregar; ajustar o efeito de carga de anos para honrar o `ano` da URL se pertencer à escola, senão usar o ano ativo.

**Rationale**:
- Aproveita o sistema de abas existente (spec 016) sem criar rota nova.
- Os filtros chegam já visíveis nos controles de Cobranças, cumprindo FR-073/FR-083/FR-092.
- Levar `ano` e `escola` garante que os números da tela de Cobranças correspondam ao mesmo contexto do Dashboard.

**Alternatives considered**:
- Navegação com estado em memória/contexto: perderia o filtro ao recarregar e não ficaria refletida na URL.
- Abrir Cobranças em nova aba do navegador: quebraria o padrão de abas internas do sistema.

---

## 8. Extensão da tela de Cobranças

**Decision**:
- `FiltroSituacaoCobranca` ganha `'a_vencer'`; `FiltrosCobrancas.situacao` aceita o novo valor; `CobrancaItem` ganha `tipo_cobranca: TipoCobranca`.
- `listarCobrancas(schoolId, filtros, pessoaId)`:
  - valida `pessoaId` e `faturamento.cobrancas` (visualizar) + `validarEscolaDaPessoa` quando `pessoaId` informado? **Contrato**: `pessoaId` será obrigatório na chamada do client (`pessoaId || null`); a action exige pessoa e permissão, mantendo o padrão `validarPermissaoServer`/`validarEscolaDaPessoa` das actions novas.
  - carrega planos do ano/escola, matrículas com aluno/turma (`nome`, `tipos_turma`), mensalidades; monta `ParcelaFinanceira[]` com tipo classificado; aplica `filtrarParcelasCobrancas` (situação, tipo, busca, competência) e pagina.
  - `a_vencer`: derivada `'pendente'` (pendente e vencimento >= hoje).
- `CobrancasClient`:
  - adiciona opção "A vencer" em `SITUACOES`;
  - adiciona filtro `Tipo de cobrança` (Select com Todas, Curricular, AEE e Complementares);
  - inclui `tipo` na chave de `useListagem` e nos parâmetros de `listarCobrancas`; passa `pessoaId`;
  - inicializa estados com `useTabSearchParams()` (validação de valores permitidos);
  - mantém a tabela atual (sem nova coluna obrigatória) e o comportamento de paginação/seleção.

**Rationale**:
- Unifica classificação/filtro com a aba Financeiro (paridade garantida).
- "A vencer" como derivada pendente cobre exatamente vencimento hoje ou futuro, complementando "Vencidas" (vencimento passado).

**Alternatives considered**:
- Mapear "A vencer" para "Em aberto" existente: "Em aberto" hoje inclui vencidas e pendentes; não atende ao botão do card.
- Filtrar por `vencimento` direto no banco sem helper: duplicaria a regra de data/status derivada.

---

## 9. Gráfico Previsto x Recebido

**Decision**:
- Componente `financeiro-previsto-recebido-chart.tsx` com Recharts `ResponsiveContainer` + `BarChart` agrupado (`barGap` pequeno), 12 categorias (Jan..Dez).
- Cores: Previsto `var(--muted-foreground)` (cinza-azulado neutro), Recebido `var(--primary)` (destaque do sistema). Legenda visível via `Legend`/`SemanticLegend` com as mesmas vars.
- DTO mensal contém `{ mes: 1..12, label: 'Jan'..., previsto, recebido, temPrevisto, temRecebido }`; no gráfico, valores sem movimento são `null` para não desenhar barra nem rótulo; tooltip formata apenas séries com valor (não mostra R$ 0,00 para série ausente).
- `ChartInfoTooltip` com tooltip aprovado; estado vazio quando nenhum mês tem previsto/recebido no recorte.
- Sem `LabelList`; eixo Y com valores em reais compactos ou formatados; margens/altura responsivas (`h-72 sm:h-80`), rótulos truncados se necessário.

**Rationale**:
- Atende à exceção justificada de duas cores (PE-803) e ao requisito de meses vazios sem "0".
- Tokens/vars garantem Light/Dark Mode sem hex.

**Alternatives considered**:
- Gráfico de linhas: enunciado pede duas barras por mês; barras agrupadas comparam melhor valores absolutos.
- Ocultar meses sem movimento do eixo: prejudicaria a leitura da linha do ano letivo.

---

## 10. Faixa única de KPIs com 5 itens

**Decision**:
- Estender `DashboardKpiItem` para `value: number | string` e `DashboardKpiStrip` para formatar números com `toLocaleString('pt-BR')` e renderizar strings já formatadas (R$ / % / "—"), mantendo `tabular-nums`.
- Layout: para 5 itens usar `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5`; manter regras atuais para 1–4 itens (Visão Geral intacta).
- Texto dos KPIs com `truncate`/`break-words` leve e `min-w-0` para valores longos; tipografia responsiva.

**Rationale**:
- Reutiliza o componente oficial em vez de criar outra faixa de KPIs (Constituição XI).
- 5 indicadores com valores monetários precisam de mais largura que os números inteiros da Visão Geral; breakpoints progressivos evitam overflow em 360–1366 px.

**Alternatives considered**:
- Criar `FinanceiroKpiStrip` separado: duplicaria o componente oficial.
- Reduzir fonte no mobile: manter legibilidade e permitir quebra de linhas do bloco.

---

## 11. Abas, registry e modal de configuração

**Decision**:
- `dashboard-config.ts`: `DashboardTabId` inclui `'financeiro'`; adicionar `FINANCEIRO` com 9 visualizações (ids `financeiro.*`, `defaultActive: true`, tooltips exatos da spec, permissões mapeadas) e a aba `{ id: 'financeiro', label: 'Financeiro', order: 4 }` (após Alertas, preservando a ordem existente).
- `(auth)/page.tsx`: derivar `abasVisiveis` de `DASHBOARD_TABS` mantendo as atuais e incluindo Financeiro apenas se `tab.visualizations.some(v => permissaoPorVisualizacao[v.id])`; montar `tabs` e children a partir de `abasVisiveis` (um child por aba visível). FinanceiroTab só é renderizado quando a aba está ativa (Radix desmonta conteúdo inativo), carregando dados sob demanda.
- `DashboardConfigDialog`: mostrar abas normalmente, exceto ocultar `financeiro` quando nenhuma visualização dela estiver permitida (`tab.id === 'financeiro' && !tab.visualizations.some(permitido)`); itens individuais sem permissão continuam bloqueados com tooltip. Salvar continua enviando todas as visualizações do registry (incluindo as novas) e a validação server-side já aceita os novos ids.
- `TabVazia`: quando todas as visualizações visíveis da aba Financeiro estiverem desativadas, exibir estado vazio com botão "Configurar Dashboard" (mesmo padrão das outras abas).

**Rationale**:
- Registry único garante que o modal gere as abas automaticamente (FR-007/FR-008) e que novas visualizações entrem ativas por padrão.
- Ocultar a aba no modal apenas quando nenhuma permissão financeira existe cumpre a spec sem alterar o comportamento das abas existentes.

**Alternatives considered**:
- Filtrar todas as abas por permissão no modal: alteraria comportamento consolidado da spec 049 para abas atuais (todas bloqueadas vs. ocultas); evitado.
- Carregar dados financeiros junto com `getDashboardData`: aumentaria o custo do Dashboard para todos os usuários, inclusive sem permissão; rejeitado.

---

## 12. Dependências e verificação

**Decision**: Nenhuma dependência nova. Usar `recharts` (já em `package.json`), `lucide-react`, componentes shadcn/Radix e helpers existentes. Verificação com `npx tsc --noEmit`, `npx eslint` nos arquivos alterados, `npx next build` e QA do quickstart.

**Rationale**: reduz risco de bundle e segue a Constituição X.

**Alternatives considered**: bibliotecas de gráfico adicionais ou tabelas virtuais: desnecessárias para 12 pontos mensais e listas limitadas a 5.
