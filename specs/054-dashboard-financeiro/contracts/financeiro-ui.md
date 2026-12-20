# Contracts: UI — Aba Financeiro do Dashboard

**Feature**: `specs/054-dashboard-financeiro/spec.md`

**Date**: 2026-12-15

**Tipo de contrato**: UI do Dashboard e da tela de Cobranças. Não há API pública HTTP nova.

---

## 1. Aba Financeiro no Dashboard

### 1.1 Visibilidade

- A aba aparece em `DashboardTabs` somente se o profissional tiver permissão de visualizar ao menos uma das 9 visualizações financeiras (`faturamento.visao-geral` ou `faturamento.cobrancas`).
- No modal **Configuração do Dashboard**, a aba Financeiro aparece sob a mesma condição; sem permissão financeira, não aparece no modal.
- Usuário com permissão parcial vê a aba e apenas as visualizações permitidas/ativas; itens sem permissão nunca são exibidos e aparecem bloqueados no modal com tooltip `Requer acesso a <recursos faltantes>`.
- Superadmin/setup visualiza todas as visualizações (respeitada a configuração individual).
- Se o estado/URL apontar `?tab=financeiro` sem permissão, `ModernTabs` ignora o valor inválido e mantém a primeira aba válida.
- A aba Financeiro é posicionada após Alertas (ordem 4), preservando a ordem existente das abas (Visão Geral, Acadêmico, Alertas).

### 1.2 Estrutura da aba (componente `FinanceiroTab`)

```
FinanceiroTab
├── (sem escola) EmptyState "Selecione uma escola"
├── (carregando inicial) TabLoading
├── (erro) EmptyState com "Tentar novamente"
├── (sem ano letivo) EmptyState informando ausência de ano letivo
├── FinanceiroFiltros (Ano Letivo, Mês de Referência, pills Tipo de cobrança)
├── (nenhuma visualização ativa) TabVazia com botão "Configurar Dashboard"
├── FinanceiroKpis (se alguma visualização de KPI visível)
├── FinanceiroPrevistoRecebidoChart (se visível na configuração)
├── FinanceiroVisaoGlobalCard (se visível)
├── FinanceiroVencidasCard (se visível)
└── FinanceiroProximosCard (se visível)
```

- A aba só é montada quando ativa (Radix desmonta `TabsContent` inativa); a carga dos dados ocorre na montagem/ao alterar filtros.
- Layout em `space-y-6` dentro do `PageContainer maxWidth="dashboard"` já existente no Dashboard.

### 1.3 Filtros (`FinanceiroFiltros`)

| Filtro | Controle | Regra |
|--------|----------|-------|
| Ano Letivo | `Select` shadcn | Lista `anosLetivos` da escola; valor inicial = ano ativo (`status === 'ativo'`) se houver, senão o primeiro; troca dispara nova consulta e preserva mês/tipo |
| Mês de Referência | `Select` shadcn | 12 meses (Janeiro..Dezembro); valor inicial = mês atual; troca mantém ano/tipo e afeta KPIs de mês, Inadimplência e card Vencidas |
| Tipo de cobrança | `ClickablePill` em grupo único (`aria-pressed`) | Opções: **Todas** (padrão), **Curricular**, **AEE e Complementares**; troca recalcula todos os blocos (exceto card Visão global) e mantém ano/mês |

- Rótulos visíveis com `<Label className="text-[14px] font-medium">` e `aria-label` nos selects.
- Pills com `min-h-[44px]` no mobile e foco visível (padrão `ClickablePill`).
- Layout responsivo: grid 1 coluna no mobile, 2–3 no desktop; pills com `flex-wrap`, sem rolagem horizontal.
- Ao alterar filtros: atualizar estado, exibir indicador discreto de atualização (`Loader2`/opacity) e ignorar respostas fora de ordem (`requestSeq`/`useRef` ou padrão de fila/requisição única); erros exibem toast/estado com "Tentar novamente".

### 1.4 Faixa única de KPIs (`FinanceiroKpis` + `DashboardKpiStrip`)

- Um único bloco branco com bordas/divisórias (padrão `DashboardKpiStrip`), contendo os KPIs ativos na configuração, na ordem:
  1. `Previsto no mês` — moeda BRL
  2. `Recebido no mês` — moeda BRL
  3. `Em aberto` — moeda BRL
  4. `Vencido` — moeda BRL
  5. `Inadimplência` — percentual com 1 casa + `%`; `null` → `—`
- Cada item tem `ChartInfoTooltip` com o texto exato da spec/registry e `ariaLabel="Sobre <label>"`.
- Valores em reais: `formatarMoeda` existente (`R$ 1.234,56`); percentual: `valor.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%'`.
- `DashboardKpiStrip` passa a aceitar `value: number | string`; para números mantém `toLocaleString('pt-BR')`; para string exibe diretamente. `tabular-nums` preservado.
- Layout de 5 itens: 1 coluna no mobile, 2 em `sm`, 3 em `lg`, 5 em `xl` (ou breakpoint equivalente que evite overflow em 360–1366 px). Para 1–4 itens mantém exatamente o layout atual da Visão Geral.
- Ícones lucide sugeridos: `Wallet`, `CheckCircle2`, `Clock`, `AlertTriangle`, `Percent`.

### 1.5 Gráfico (`FinanceiroPrevistoRecebidoChart`)

- Card com título **"Previsto x Recebido por mês"** e `ChartInfoTooltip` com o tooltip do registry.
- Recharts `ResponsiveContainer` + `BarChart` agrupado:
  - 12 categorias de mês (Jan..Dez do ano letivo selecionado).
  - Série **Previsto**: `fill="var(--muted-foreground)"` (neutro cinza-azulado).
  - Série **Recebido**: `fill="var(--primary)"` (destaque do sistema).
  - `CartesianGrid strokeDasharray="3 3" stroke="var(--border)"`, eixos com `fill: var(--muted-foreground)`/`var(--foreground)`, `Tooltip` com `chartTooltipContentStyle`/`chartTooltipWrapperStyle` existentes formatando valores em BRL.
  - Valores ausentes/sem movimento chegam como `null` (não desenhar barra); tooltip não exibe R$ 0,00 para série sem valor. Nenhum `LabelList`/rótulo "0".
  - Legenda visível (`Legend` do Recharts e/ou `SemanticLegend`) com as duas séries e as mesmas cores.
  - Tooltip do Recharts indica valores de previsto/recebido do mês; `ChartInfoTooltip` explica o que o gráfico mostra, período e exclusões.
  - Altura `h-72 sm:h-80`; margens responsivas; sem rolagem horizontal da página.
- Estado vazio: quando nenhum mês tem previsto nem recebido no recorte, exibir `EmptyState` dentro do card ("Sem movimentação no ano letivo" / descrição contextual) sem eixos vazios.
- Respeita o filtro Tipo de cobrança; meses com somente uma série mostram apenas a barra existente.

### 1.6 Card Visão global e por tipo (`FinanceiroVisaoGlobalCard`)

- Card com título **"Visão global e por tipo"** e tooltip do registry.
- Exibe sempre as linhas **Curricular**, **AEE e Complementares** e **Total** (não muda com o filtro de tipo).
- Colunas: **Previsto no mês**, **Recebido no mês**, **Vencido**.
- Valores em BRL (`formatarMoeda`), `tabular-nums`, alinhados à direita.
- Linha **Total** destacada (ex.: `bg-muted/60 font-semibold text-foreground`, borda superior) e calculada como soma das duas linhas de tipo.
- Desktop: `Table` shadcn com cabeçalho `bg-muted`; mobile (`<md`): linhas em cartões/grade vertical com rótulo do tipo e os 3 valores com labels ("Previsto no mês", "Recebido no mês", "Vencido"), sem rolagem horizontal da página.
- Estado vazio: se todos os valores forem zero, exibir as linhas com R$ 0,00 ou estado informativo? **Contrato**: exibir a tabela com zeros (composição continua legível) e tooltip; não ocultar o card por ausência de dados.

### 1.7 Card Vencidas em destaque (`FinanceiroVencidasCard`)

- Card com título **"Vencidas em destaque"**, tooltip do registry e ação **"Ver todas"** à direita do título (visível apenas quando `vencidas.length > 0`).
- Lista no máximo 5 itens (já limitados no servidor), ordenados do maior para o menor atraso.
- Cada item: aluno (nome, `font-medium text-foreground truncate`), turma (`text-muted-foreground`), tipo de cobrança (rótulo ou badge textual), valor em BRL (`tabular-nums text-right`) e dias de atraso (ex.: `12 dias de atraso`; `1 dia de atraso`).
- **Não** exibe CPF, dados de saúde ou dados restritos.
- Layout em lista (`ul/li`) com `flex-wrap`/`min-w-0`, sem tabela com rolagem horizontal; em mobile empilha aluno/turma/tipo e valor/dias.
- Estado vazio: `EmptyState` informativo ("Nenhuma parcela vencida no mês de referência") sem botão "Ver todas".
- Ação "Ver todas":
  - `situacao=vencidas`, `tipo=<tipo selecionado>`, `ano=<anoLetivoId>`, e `escola=<schoolId>` quando superadmin/selecionado.
  - Navega com `useRouter().push('/faturamento/cobrancas?' + qs)`.

### 1.8 Card Próximos vencimentos (`FinanceiroProximosCard`)

- Card com título **"Próximos vencimentos"**, tooltip do registry e ação **"Ver todas"** (visível apenas quando há itens).
- Lista parcelas pendentes com vencimento entre hoje e hoje + 6 dias (inclusive), ordenadas pela data de vencimento; sem limite artificial na janela.
- Cada item: data de vencimento (`dd/mm/aaaa`, `font-mono tabular-nums`), aluno, turma, tipo de cobrança e valor em BRL.
- Sem CPF/dados restritos.
- Layout em lista flexível, sem rolagem horizontal; no mobile data/valor em destaque e aluno/turma/tipo em bloco.
- Estado vazio: `EmptyState` ("Nenhuma parcela vence nos próximos 7 dias") sem botão "Ver todas".
- Ação "Ver todas":
  - `situacao=a_vencer`, `tipo=<tipo selecionado>`, `ano=<anoLetivoId>`, e `escola=<schoolId>` quando superadmin/selecionado.
  - Navega com `useRouter().push('/faturamento/cobrancas?' + qs)`.

### 1.9 Estados e feedbacks

| Estado | Exibição |
|--------|----------|
| Sem escola (superadmin sem unidade) | `EmptyState` com ícone `School`, título "Selecione uma escola", descrição orientando o cabeçalho |
| Carregando inicial | `TabLoading` (spinner central) ou skeleton no card |
| Atualizando filtros | Indicador discreto `Loader2` + `aria-label="Atualizando"`; dados anteriores permanecem visíveis até a resposta (evita piscar) |
| Erro de carga | `EmptyState` com ícone `AlertTriangle`, título "Não foi possível carregar os dados financeiros", descrição e botão "Tentar novamente" |
| Sem ano letivo | `EmptyState` informando que a escola não possui ano letivo ativo/selecionável |
| Sem ano selecionado/ano sem dados | KPIs zerados? Não: estado vazio/zeros conforme `anoLetivoSelecionado = null` (estado vazio) e, com ano sem parcelas, KPIs R$ 0,00, gráfico vazio, cards vazios |
| Nenhuma visualização ativa | `TabVazia` com botão "Configurar Dashboard" (padrão das outras abas) |
| Visualização individual desativada | Apenas aquele bloco não é renderizado; demais permanecem |

---

## 2. Tela de Cobranças (extensão)

### 2.1 Novos filtros e opções

- **Situação**: adicionar `A vencer` (`a_vencer`) às opções existentes (`Todas`, `Pagas`, `Em aberto`, `Vencidas`, `Canceladas`, `Isentas`). "A vencer" = pendentes com vencimento hoje ou no futuro.
- **Tipo de cobrança**: novo `Select` shadcn com `Todas` (padrão), `Curricular`, `AEE e Complementares`.
- O filtro de tipo entra na chave de `useListagem` e na chamada de `listarCobrancas`; `pessoaId` do auth é passado como terceiro argumento.
- Filtros atuais (escola, ano, turma, busca) permanecem iguais.

### 2.2 Leitura de parâmetros iniciais

- `CobrancasClient` importa `useTabSearchParams()` de `@/lib/tab-params` e lê uma vez na inicialização:
  - `situacao`: se estiver em `SITUACOES` (incluindo `vencidas` e `a_vencer`), usa; senão `'todas'`.
  - `tipo`: se estiver em `['todas','curricular','aee_complementar']`, usa; senão `'todas'`.
  - `escola` (apenas superadmin): se estiver em `allSchools`, inicializa `selectedSchoolId`; senão usa o padrão atual.
  - `ano`: guardado como preferência; quando a lista de anos da escola carregar, se o `ano` existir na lista, seleciona-o; senão seleciona o ano ativo/primeiro. Ao trocar de escola manualmente, volta ao comportamento padrão (ano ativo).
- Os controles visíveis devem refletir os valores aplicados (situação, tipo, ano, escola).
- Não é necessário sincronizar mudanças manuais dos filtros de volta para a URL (comportamento atual das listagens); a navegação do Dashboard cria uma entrada com a query e o componente a lê ao montar.

### 2.3 Permissão

- Continua exibindo `EmptyState` "Sem permissão" se `!pode.visualizar('faturamento.cobrancas')`.
- A action `listarCobrancas` valida permissão/escopo no servidor e lança erro de acesso se chamada indevidamente.

---

## 3. Configuração do Dashboard (modal existente)

- `DashboardConfigDialog` continua recebendo `permissoesPorRecurso`, `preferencias`, `preferenciasProntas`, `pessoaId` e `onSaved`.
- Abas exibidas: `DASHBOARD_TABS` filtradas apenas para ocultar `financeiro` quando `!tab.visualizations.some(permitido)`; as demais abas mantêm o comportamento atual.
- Para a aba Financeiro, cada uma das 9 visualizações aparece com descrição e pill Ativo/Inativo (ou bloqueada com tooltip quando sem permissão), preservando alterações pendentes entre abas, Salvar tudo junto e Cancelar descartando.
- Valores padrão: todas as 9 visualizações ativas para quem tem permissão.
- `salvarDashboardPreferencias` continua enviando `DASHBOARD_VISUALIZATIONS` completo (inclui as novas), sem alteração de assinatura nem migration.

---

## 4. Acessibilidade e responsividade

- Todos os controles interativos são shadcn/Radix ou `ClickablePill` com foco visível (`focus-visible:ring-2 ring-ring`).
- Pills de tipo têm `aria-pressed`; ícones de informação têm `aria-label`; selects têm `aria-label`/`label` associada.
- Ordem de tabulação segue a ordem visual: filtros → KPIs (tooltips) → gráfico → cards → "Ver todas".
- Áreas de toque: pills `min-h-[44px]` no mobile; ícones de info `h-9 w-9` no mobile (já no `ChartInfoTooltip`); botões "Ver todas" `min-h-[44px]` no mobile.
- Sem rolagem horizontal da página em 360, 768, 1366 e 1920 px; textos longos com `truncate`/`min-w-0` e `title`/tooltip quando necessário.
- Dark Mode: apenas tokens/vars CSS (`var(--primary)`, `var(--muted-foreground)`, `var(--border)`, `var(--muted)`, `var(--card)`, `var(--foreground)`), sem hex.

---

## 5. Query params de "Ver todas"

| Origem | Query string |
|--------|--------------|
| Vencidas em destaque | `situacao=vencidas&tipo=<todas\|curricular\|aee_complementar>&ano=<anoLetivoId>` + `&escola=<schoolId>` (se superadmin) |
| Próximos vencimentos | `situacao=a_vencer&tipo=<todas\|curricular\|aee_complementar>&ano=<anoLetivoId>` + `&escola=<schoolId>` (se superadmin) |

- `tipo=todas` pode ser enviado explicitamente; Cobranças o trata como sem restrição de tipo.
- Valores inválidos na URL caem no padrão (`todas`); `ano`/`escola` inexistentes caem no ano/escola padrão.
