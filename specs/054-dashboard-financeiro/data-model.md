# Data Model: Aba Financeiro do Dashboard

**Feature**: `specs/054-dashboard-financeiro/spec.md`

**Date**: 2026-12-15

## 1. Migrations

**Nenhuma migration nesta feature.**

- `dashboard_preferencias` já possui `visualizacao_id VARCHAR(120)` sem constraint de lista; ids `financeiro.*` podem ser gravados sem alteração de schema.
- Nenhuma tabela/coluna nova em Faturamento, Matrículas ou Turmas.
- A validação de ids de visualização continua sendo feita pela action `salvarDashboardPreferencias` contra `DASHBOARD_VISUALIZATION_IDS` em `src/lib/dashboard-config.ts` (que passa a incluir as 9 novas visualizações).

## 2. Tabelas existentes utilizadas

### 2.1 `dashboard_preferencias` (spec 049)

| Campo | Uso nesta feature |
|-------|-------------------|
| `pessoa_id` | Profissional dono da preferência individual |
| `visualizacao_id` | Passa a aceitar `financeiro.*` (9 novos ids) |
| `ativo` | Estado Ativo/Inativo por visualização; ausência de linha → `defaultActive` (`true`) |

### 2.2 `faturamento_planos` (spec 043/044)

| Campo | Uso |
|-------|-----|
| `id` | Identificador do plano; liga `faturamento_mensalidades.plano_id` |
| `school_id`, `ano_letivo_id` | Recorte multi-tenant e ano letivo |
| `matricula_id` | Liga à matrícula → aluno/turma (nome para cards, `tipos_turma` para tipo de cobrança) |
| `responsavel_id`, `situacao` | Não usados diretamente nos cálculos da aba (o filtro de situação é por parcela) |

### 2.3 `faturamento_mensalidades` (spec 043)

| Campo | Uso |
|-------|-----|
| `id` | Identificador da parcela |
| `plano_id` | Liga ao plano |
| `competencia` | Mantida no DTO de Cobranças; não define o mês de referência da aba |
| `numero_parcela` | Mantida no DTO de Cobranças |
| `valor` (`NUMERIC(10,2)`) | Valor somado em previsto/recebido/vencido/em aberto/inadimplência e exibido nos cards |
| `vencimento` (`DATE`) | Define mês de referência (previsto/vencidas/inadimplência), vencido, em aberto, próximos vencimentos e série mensal de previsto |
| `situacao` (`pendente\|pago\|cancelado\|isento`) | Base das regras; `cancelado`/`isento` são excluídos de todos os cálculos |
| `pago_em` (`DATE`) | Data efetiva de pagamento; define a série/Recebido no mês de referência (inclusive baixas retroativas) |

### 2.4 `academico_matriculas`, `turmas`, `people`

| Campo | Uso |
|-------|-----|
| `academico_matriculas.id` | Liga plano → matrícula |
| `academico_matriculas.aluno_id` → `people.id`, `people.nome_completo` | Nome do aluno nos cards operacionais |
| `academico_matriculas.turma_id` → `turmas.id`, `turmas.nome` | Nome da turma nos cards operacionais |
| `turmas.tipos_turma` (JSONB/texto) | Classificação do tipo de cobrança via `classificarTurma` |
| `academico_matriculas.school_id` | Confirmação de escopo (as matrículas dos planos são da escola do plano) |

**Dados proibidos**: CPF, dados de saúde, endereço, contato, responsável financeiro e qualquer outro dado pessoal restrito não entram nos DTOs da aba Financeiro (apenas aluno, turma, tipo, valor, data/dias).

## 3. Classificação de tipo de cobrança

```ts
export type TipoCobranca = 'curricular' | 'aee_complementar'
export type FiltroTipoCobranca = 'todas' | TipoCobranca
```

Regra única (`classificarTipoCobranca(tiposTurma)`):

1. `classificarTurma(tiposTurma)`:
   - `'aee'` ou `'complementar'` → `'aee_complementar'`
   - `'curricular'` ou `'outra'` → `'curricular'`

Rótulos de interface:

| Valor | Rótulo |
|-------|--------|
| `todas` | Todas |
| `curricular` | Curricular |
| `aee_complementar` | AEE e Complementares |

A mesma classificação é aplicada na action do Dashboard e em `listarCobrancas`/Cobranças.

## 4. Entidades derivadas (DTOs)

### 4.1 `ParcelaFinanceira` (interno do servidor/helpers)

```ts
export interface ParcelaFinanceira {
  id: string
  plano_id: string
  matricula_id: string
  competencia: string        // YYYY-MM-DD
  numero_parcela: number
  valor: number
  vencimento: string         // YYYY-MM-DD
  situacao: 'pendente' | 'pago' | 'cancelado' | 'isento'
  pago_em: string | null     // YYYY-MM-DD
  aluno_nome: string
  turma_nome: string
  tipo_cobranca: TipoCobranca
}
```

- `derivarSituacaoParcela(parcela, hoje)` → `'pendente' | 'pago' | 'cancelado' | 'isento' | 'vencida'` (usa `derivarSituacaoMensalidade` existente).
- Helpers puros recebem `hoje` e `mesReferencia` como parâmetros; nunca dependem do relógio dentro da função de cálculo.

### 4.2 `DashboardFinanceiroFiltros`

```ts
export interface DashboardFinanceiroFiltros {
  anoLetivoId?: string | null   // deve pertencer à escola; ausente/inválido → ano ativo
  mesReferencia?: number | null // 1..12; ausente/inválido → mês atual
  tipo?: FiltroTipoCobranca | null // default 'todas'
}
```

### 4.3 `DashboardFinanceiroData` (retorno da action)

```ts
export interface DashboardFinanceiroKpis {
  previstoMes: number
  recebidoMes: number
  emAberto: number
  vencido: number
  inadimplencia: number | null // percentual 0..100, 1 casa decimal; null = "—"
}

export interface DashboardFinanceiroSerieItem {
  mes: number          // 1..12
  label: string        // Jan..Dez
  previsto: number | null   // null quando não há previsto no mês
  recebido: number | null   // null quando não há recebido no mês
  temPrevisto: boolean
  temRecebido: boolean
}

export interface DashboardFinanceiroVisaoLinha {
  tipo: TipoCobranca
  label: string
  previstoMes: number
  recebidoMes: number
  vencido: number
}

export interface DashboardFinanceiroVisaoGlobal {
  linhas: DashboardFinanceiroVisaoLinha[] // sempre Curricular e AEE e Complementares
  total: {
    previstoMes: number
    recebidoMes: number
    vencido: number
  }
}

export interface DashboardFinanceiroVencidaItem {
  id: string
  aluno_nome: string
  turma_nome: string
  tipo_cobranca: TipoCobranca
  tipo_label: string
  valor: number
  vencimento: string
  dias_atraso: number
}

export interface DashboardFinanceiroProximoItem {
  id: string
  aluno_nome: string
  turma_nome: string
  tipo_cobranca: TipoCobranca
  tipo_label: string
  valor: number
  vencimento: string
}

export interface DashboardFinanceiroData {
  permitido: {
    visaoGeral: boolean   // faturamento.visao-geral
    cobrancas: boolean    // faturamento.cobrancas
  }
  anosLetivos: { id: string; descricao: string; status: string }[]
  anoLetivoSelecionado: { id: string; descricao: string } | null
  filtrosAplicados: {
    anoLetivoId: string | null
    mesReferencia: number
    tipo: FiltroTipoCobranca
  }
  // Presentes somente quando permitido.visaoGeral === true:
  kpis?: DashboardFinanceiroKpis
  serieMensal?: DashboardFinanceiroSerieItem[]
  visaoGlobal?: DashboardFinanceiroVisaoGlobal
  // Presentes somente quando permitido.cobrancas === true:
  vencidas?: DashboardFinanceiroVencidaItem[] // até 5
  proximosVencimentos?: DashboardFinanceiroProximoItem[]
}
```

### 4.4 `CobrancaItem` (extensão)

```ts
export type FiltroSituacaoCobranca =
  | 'todas' | 'pagas' | 'em_aberto' | 'vencidas' | 'a_vencer' | 'canceladas' | 'isentas'

export type CobrancaItem = {
  // ...campos existentes (id, plano_id, matricula_id, competencia, numero_parcela,
  // valor, vencimento, situacao, derivada, pago_em, forma_baixa,
  // aluno_nome, turma_nome, responsavel_nome)
  tipo_cobranca: TipoCobranca
}

export type FiltrosCobrancas = {
  anoLetivoId: string
  turmaId?: string
  busca?: string
  responsavelId?: string
  situacao: FiltroSituacaoCobranca
  tipo?: FiltroTipoCobranca
  competenciaDe?: string
  competenciaAte?: string
  page: number
}
```

## 5. Regras de cálculo (fonte única)

Todas as regras valem para parcelas de planos do ano letivo selecionado e da escola selecionada. Parcelas `cancelado` e `isento` são descartadas antes de qualquer cálculo.

Sejam:
- `hoje`: data local atual `YYYY-MM-DD`.
- `ano`/`mesRef`: ano do ano letivo selecionado (4 dígitos) e mês de referência `1..12`.
- `tipo` ∈ `{todas, curricular, aee_complementar}`; `todas` agrega os dois tipos.

### 5.1 KPIs

| Indicador | Regra | Observação |
|-----------|-------|------------|
| **Previsto no mês** | Soma de `valor` onde `vencimento` está em `ano-mesRef` (situação `pendente` ou `pago`) | Inclui pagas; exclui canceladas/isentas |
| **Recebido no mês** | Soma de `valor` onde `situacao = 'pago'` e `pago_em` está em `ano-mesRef` | Pela data efetiva de pagamento, independente do vencimento (baixas retroativas entram no mês do pagamento) |
| **Em aberto** | Soma de `valor` onde `situacao = 'pendente'` e `vencimento >= hoje` | Todo o ano letivo selecionado (não depende do mês de referência) |
| **Vencido** | Soma de `valor` onde `situacao = 'pendente'` e `vencimento < hoje` | Todo o ano letivo selecionado |
| **Vencido do mês** (interno) | Soma de `valor` onde `situacao = 'pendente'`, `vencimento < hoje` e `vencimento` em `ano-mesRef` | Numerador da Inadimplência; não é exibido como KPI separado |
| **Inadimplência** | `previstoMes > 0 ? arredondar1((vencidoMes / previstoMes) * 100) : null` | Faixa 0–100%; `null` → exibe "—" |

**Formatação**: moeda `R$` com separador de milhar brasileiro e duas casas decimais (`formatarMoeda` existente); percentual com uma casa decimal + `%`; dias de atraso inteiro.

### 5.2 Série mensal (gráfico)

Para cada mês `m` de 1 a 12 do ano letivo selecionado:

| Série | Regra |
|-------|-------|
| `previsto[m]` | Soma de `valor` (pendente/pago) onde `vencimento` em `ano-m` |
| `recebido[m]` | Soma de `valor` (`pago`) onde `pago_em` em `ano-m` |

- Respeita o filtro `tipo` (Todas, Curricular ou AEE e Complementares).
- Exclui canceladas/isentas.
- `temPrevisto = previsto[m] > 0` e `temRecebido = recebido[m] > 0`; valores sem movimento (zero) viram `null` no gráfico para não exibir barra/rótulo "0".
- Um mês é considerado vazio quando não tem previsto nem recebido.

### 5.3 Card Visão global e por tipo

- **Sempre ignora o filtro `tipo`** (usa todas as parcelas do ano/escola).
- Linhas:
  - `curricular`: KPIs homônimos calculados só com `tipo_cobranca = 'curricular'`.
  - `aee_complementar`: KPIs homônimos calculados só com `tipo_cobranca = 'aee_complementar'`.
  - `total`: soma das duas linhas coluna a coluna (`previstoMes`, `recebidoMes`, `vencido`).
- Usa as mesmas definições de Previsto no mês, Recebido no mês e Vencido (5.1), com o `mesRef` e `hoje` atuais.
- A linha Total recebe destaque visual; colunas exibidas: Previsto no mês, Recebido no mês, Vencido.

### 5.4 Vencidas em destaque

- Filtro: `situacao = 'pendente'`, `vencimento < hoje`, `vencimento` dentro de `ano-mesRef`, e `tipo_cobranca` conforme filtro `tipo`.
- Ordenação: `vencimento` crescente (mais antigo primeiro); empate por `aluno_nome`/`id`.
- Limite: 5 itens.
- `dias_atraso = diferencaDiasISO(vencimento, hoje)` (inteiro ≥ 1).
- Campos expostos: `aluno_nome`, `turma_nome`, `tipo_cobranca`/rótulo, `valor`, `dias_atraso`, `vencimento` (para cálculo/ordem; a UI pode exibir dias).
- Sem CPF/saúde/dados restritos.

### 5.5 Próximos vencimentos

- Janela: `vencimento >= hoje && vencimento <= somarDiasISO(hoje, 6)` (7 datas contando hoje, inclusive).
- Filtro: `situacao = 'pendente'` e `tipo_cobranca` conforme filtro `tipo`.
- Não restringe o ano de vencimento ao ano letivo selecionado (a janela pode cruzar mês/ano); os planos considerados são do ano letivo/escola selecionados.
- Ordenação: `vencimento` crescente; empate por `aluno_nome`/`id`.
- Sem limite de quantidade (janela curta); campos: `vencimento`, `aluno_nome`, `turma_nome`, `tipo_cobranca`/rótulo, `valor`.
- Sem dados restritos.

### 5.6 Filtro de Cobranças (compartilhado)

`filtrarParcelasCobrancas(parcelas, filtros)`:
- `tipo`: quando `curricular` ou `aee_complementar`, mantém apenas parcelas do tipo.
- `situacao` (após derivar situação com `derivarSituacaoParcela(parcela, hoje)`):
  - `todas`: todas (canceladas/isentas permanecem visíveis, como hoje);
  - `pagas`: `derivada = 'pago'`;
  - `em_aberto`: `derivada ∈ {'pendente', 'vencida'}` (comportamento atual preservado);
  - `vencidas`: `derivada = 'vencida'`;
  - `a_vencer`: `derivada = 'pendente'` (pendente e vencimento >= hoje);
  - `canceladas`: `situacao = 'cancelado'`;
  - `isentas`: `situacao = 'isento'`.
- `busca`: case-insensitive em `aluno_nome + responsavel_nome` (como hoje).
- `competenciaDe`/`competenciaAte`: faixa de `competencia` (como hoje).
- A ordenação por `vencimento` crescente e a paginação de 10 itens são aplicadas após o filtro.

## 6. Invariantes

1. `visaoGlobal.total[campo] === visaoGlobal.linhas[curricular][campo] + visaoGlobal.linhas[aee_complementar][campo]` para todo campo (`previstoMes`, `recebidoMes`, `vencido`).
2. `inadimplencia === null` quando `previstoMes === 0`; caso contrário `0 <= inadimplencia <= 100`.
3. `resultado do filtro tipo 'todas'` = soma de `curricular` + `aee_complementar` em KPIs, gráfico e cards (exceto card Visão global, que é sempre todos os tipos).
4. `vencidas.length <= 5`; todos os itens têm `vencimento < hoje` e no mês de referência; ordenados por `dias_atraso` decrescente.
5. Todos os itens de `proximosVencimentos` têm `vencimento` entre `hoje` e `hoje + 6`; ordenados por `vencimento` crescente.
6. Parcelas `cancelado`/`isentas` não aparecem em KPIs, série, visão global, vencidas nem próximos.
7. `serieMensal` tem exatamente 12 posições (meses 1..12 do ano letivo); `previsto`/`recebido` nulos quando sem movimento.
8. Nenhum DTO carrega CPF, dados de saúde ou outros campos restritos.
9. Todos os valores são números (não strings monetárias) e só são formatados na UI.
10. A mesma parcela/filtro produz o mesmo valor em Dashboard e Cobranças (fonte única de classificação/regras).
