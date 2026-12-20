export type DashboardTabId = 'visao-geral' | 'academico' | 'alertas' | 'financeiro'

export type DashboardPermission = {
  recurso: string
  label: string
}

export type DashboardVisualization = {
  id: string
  tabId: DashboardTabId
  label: string
  description: string
  type: 'kpi' | 'card' | 'chart'
  defaultActive: boolean
  permissions: DashboardPermission[]
  tooltip: string
}

export type DashboardTabDefinition = {
  id: DashboardTabId
  label: string
  order: number
  visualizations: DashboardVisualization[]
}

const MATRICULAS: DashboardPermission = {
  recurso: 'gestao-academica.matriculas',
  label: 'Alunos Matriculados',
}

const TURMAS: DashboardPermission = {
  recurso: 'gestao-turmas.turmas',
  label: 'Turmas',
}

const DIARIO: DashboardPermission = {
  recurso: 'gestao-pedagogica.diario-classe',
  label: 'Diário de Classe',
}

const FATURAMENTO_VISAO_GERAL: DashboardPermission = {
  recurso: 'faturamento.visao-geral',
  label: 'Faturamento — Visão Geral',
}

const FATURAMENTO_COBRANCAS: DashboardPermission = {
  recurso: 'faturamento.cobrancas',
  label: 'Faturamento — Cobranças',
}

const VISAO_GERAL: DashboardVisualization[] = [
  {
    id: 'visao-geral.alunos',
    tabId: 'visao-geral',
    label: 'Alunos',
    description: 'Pessoas distintas com matrícula ativa na escola.',
    type: 'kpi',
    defaultActive: true,
    permissions: [MATRICULAS],
    tooltip:
      'Aluno (pessoa) com matrícula ativa na escola. Se tiver mais de uma matrícula (Turma Curricular e Turma Atividade Complementar), é contabilizado apenas 1 vez.',
  },
  {
    id: 'visao-geral.matriculas',
    tabId: 'visao-geral',
    label: 'Matrículas Ativas',
    description: 'Matrículas ativas no ano letivo selecionado.',
    type: 'kpi',
    defaultActive: true,
    permissions: [MATRICULAS],
    tooltip:
      'Matrículas ativas no ano letivo selecionado. Um aluno com mais de uma matrícula é contado em cada uma.',
  },
  {
    id: 'visao-geral.docentes',
    tabId: 'visao-geral',
    label: 'Docentes',
    description: 'Profissionais vinculados a turmas ativas.',
    type: 'kpi',
    defaultActive: true,
    permissions: [TURMAS],
    tooltip:
      'Profissionais vinculados a pelo menos uma turma ativa. Cada profissional é contado uma vez, mesmo que atue em mais de uma turma.',
  },
  {
    id: 'visao-geral.turmas',
    tabId: 'visao-geral',
    label: 'Turmas Ativas',
    description: 'Turmas ativas no ano letivo selecionado.',
    type: 'kpi',
    defaultActive: true,
    permissions: [TURMAS],
    tooltip: 'Turmas ativas no ano letivo selecionado.',
  },
  {
    id: 'visao-geral.aniversariantes',
    tabId: 'visao-geral',
    label: 'Aniversariantes do Mês',
    description: 'Alunos com matrícula ativa que fazem aniversário no mês.',
    type: 'card',
    defaultActive: true,
    permissions: [MATRICULAS],
    tooltip:
      'Alunos com matrícula ativa no ano letivo e aniversário no mês corrente. A lista mostra até 5; use "Ver todos" para buscar e ordenar a lista completa.',
  },
  {
    id: 'visao-geral.ocupacao-card',
    tabId: 'visao-geral',
    label: 'Taxa de Ocupação',
    description: 'Percentual de vagas preenchidas nas turmas ativas.',
    type: 'card',
    defaultActive: true,
    permissions: [TURMAS, MATRICULAS],
    tooltip:
      'Percentual de vagas preenchidas nas turmas ativas. Calculado por matrículas ativas ÷ capacidade total das turmas.',
  },
  {
    id: 'visao-geral.ocupacao-turma',
    tabId: 'visao-geral',
    label: 'Ocupação por Turma',
    description: 'Matrículas ativas em relação à capacidade de cada turma.',
    type: 'chart',
    defaultActive: true,
    permissions: [TURMAS, MATRICULAS],
    tooltip:
      'A ocupação é a quantidade de alunos matriculados em relação à capacidade da turma. Faixas: Saudável até 80%, Atenção de 80% a 100%, Lotada acima de 100%.',
  },
]

const ACADEMICO: DashboardVisualization[] = [
  {
    id: 'academico.alunos-etapa',
    tabId: 'academico',
    label: 'Alunos por Etapa de Ensino',
    description: 'Matrículas curriculares ativas agrupadas por etapa.',
    type: 'chart',
    defaultActive: true,
    permissions: [MATRICULAS],
    tooltip:
      'Matrículas curriculares ativas no ano letivo, agrupadas por etapa. Não inclui AEE nem Atividades Complementares sem etapa. Por isso, a soma pode ser menor que o KPI Matrículas Ativas, que inclui esses vínculos.',
  },
  {
    id: 'academico.alunos-tipo',
    tabId: 'academico',
    label: 'Alunos por Tipo de Turma',
    description: 'Alunos ativos por tipo de turma.',
    type: 'chart',
    defaultActive: true,
    permissions: [MATRICULAS, TURMAS],
    tooltip:
      'Alunos com matrícula ativa no ano letivo, contados uma vez por tipo de turma (uma turma pode ter mais de um tipo).',
  },
  {
    id: 'academico.alunos-deficiencia',
    tabId: 'academico',
    label: 'Alunos por Deficiência',
    description: 'Alunos ativos por condição de saúde cadastrada.',
    type: 'chart',
    defaultActive: true,
    permissions: [MATRICULAS],
    tooltip:
      'Alunos com matrícula ativa no ano letivo e cada condição de deficiência marcada. Um aluno pode aparecer em mais de uma condição.',
  },
  {
    id: 'academico.alunos-transtorno',
    tabId: 'academico',
    label: 'Alunos por Transtorno',
    description: 'Alunos ativos por transtorno cadastrado.',
    type: 'chart',
    defaultActive: true,
    permissions: [MATRICULAS],
    tooltip:
      'Alunos com matrícula ativa no ano letivo e cada transtorno marcado. Um aluno pode aparecer em mais de um transtorno.',
  },
  {
    id: 'academico.alunos-turno',
    tabId: 'academico',
    label: 'Alunos por Turno',
    description: 'Alunos ativos por turno da turma.',
    type: 'chart',
    defaultActive: true,
    permissions: [MATRICULAS, TURMAS],
    tooltip:
      'Alunos com matrícula ativa no ano letivo, contados uma vez por turno da turma. Turmas sem turno definido aparecem como "Não definido".',
  },
]

const ALERTAS: DashboardVisualization[] = [
  {
    id: 'alertas.risco-evasao',
    tabId: 'alertas',
    label: 'Risco de Evasão',
    description: 'Turmas com alunos acima de 25% de faltas.',
    type: 'card',
    defaultActive: true,
    permissions: [TURMAS, DIARIO],
    tooltip:
      'Turmas com alunos acima de 25% de faltas, considerando a frequência por dia letivo e por aula dada, dentro do período ativo da matrícula.',
  },
  {
    id: 'alertas.turmas-sem-professor',
    tabId: 'alertas',
    label: 'Turmas sem Professor',
    description: 'Disciplinas de turmas ativas sem profissional vinculado.',
    type: 'card',
    defaultActive: true,
    permissions: [TURMAS],
    tooltip:
      'Turmas ativas no ano letivo com disciplinas que ainda não possuem profissional vinculado.',
  },
]

const FINANCEIRO: DashboardVisualization[] = [
  {
    id: 'financeiro.previsto-mes',
    tabId: 'financeiro',
    label: 'Previsto no mês',
    description: 'Valor que deveria ser recebido com vencimento no mês.',
    type: 'kpi',
    defaultActive: true,
    permissions: [FATURAMENTO_VISAO_GERAL],
    tooltip:
      'Total que deveria ser recebido com vencimento neste mês, sem contar parcelas canceladas ou isentas.',
  },
  {
    id: 'financeiro.recebido-mes',
    tabId: 'financeiro',
    label: 'Recebido no mês',
    description: 'Valor efetivamente pago no mês pela data de pagamento.',
    type: 'kpi',
    defaultActive: true,
    permissions: [FATURAMENTO_VISAO_GERAL],
    tooltip:
      'Total efetivamente pago neste mês, pela data em que o pagamento ocorreu. Baixas retroativas entram no mês do pagamento real.',
  },
  {
    id: 'financeiro.em-aberto',
    tabId: 'financeiro',
    label: 'Em aberto',
    description: 'Parcelas pendentes ainda não vencidas.',
    type: 'kpi',
    defaultActive: true,
    permissions: [FATURAMENTO_VISAO_GERAL],
    tooltip: 'Total pendente, com vencimento ainda por vir.',
  },
  {
    id: 'financeiro.vencido',
    tabId: 'financeiro',
    label: 'Vencido',
    description: 'Parcelas pendentes com vencimento já passado.',
    type: 'kpi',
    defaultActive: true,
    permissions: [FATURAMENTO_VISAO_GERAL],
    tooltip: 'Total pendente com vencimento já passado.',
  },
  {
    id: 'financeiro.inadimplencia',
    tabId: 'financeiro',
    label: 'Inadimplência',
    description: 'Percentual do previsto do mês que está vencido.',
    type: 'kpi',
    defaultActive: true,
    permissions: [FATURAMENTO_VISAO_GERAL],
    tooltip: 'Percentual do previsto do mês que está vencido e não foi pago.',
  },
  {
    id: 'financeiro.grafico-mensal',
    tabId: 'financeiro',
    label: 'Previsto x Recebido por mês',
    description: 'Comparação mensal do previsto com o efetivamente recebido.',
    type: 'chart',
    defaultActive: true,
    permissions: [FATURAMENTO_VISAO_GERAL],
    tooltip:
      'Compara, mês a mês do ano letivo, o valor previsto por vencimento e o valor recebido pela data efetiva de pagamento. Parcelas canceladas ou isentas não entram.',
  },
  {
    id: 'financeiro.visao-global',
    tabId: 'financeiro',
    label: 'Visão global e por tipo',
    description: 'Composição da cobrança por tipo, sempre global.',
    type: 'card',
    defaultActive: true,
    permissions: [FATURAMENTO_VISAO_GERAL],
    tooltip:
      'Composição da cobrança da escola por tipo (Curricular e AEE e Complementares) e Total, sempre considerando todos os tipos, independentemente do filtro. Parcelas canceladas ou isentas não entram.',
  },
  {
    id: 'financeiro.pendencia-responsavel',
    tabId: 'financeiro',
    label: 'Alunos sem responsável financeiro',
    description: 'Alunos com matrícula ativa sem responsável financeiro definido.',
    type: 'card',
    defaultActive: true,
    permissions: [FATURAMENTO_VISAO_GERAL],
    tooltip:
      'Alunos com matrícula ativa no ano letivo selecionado que ainda não possuem responsável financeiro ativo. Use "Ver alunos" para abrir a lista e vincular responsáveis.',
  },
  {
    id: 'financeiro.vencidas',
    tabId: 'financeiro',
    label: 'Vencidas em destaque',
    description: 'Até 5 parcelas vencidas com maior atraso no mês de referência.',
    type: 'card',
    defaultActive: true,
    permissions: [FATURAMENTO_COBRANCAS],
    tooltip:
      'Até 5 parcelas vencidas com vencimento no mês de referência, ordenadas pelo maior tempo de atraso. Use "Ver todas" para abrir Cobranças filtradas.',
  },
  {
    id: 'financeiro.proximos-vencimentos',
    tabId: 'financeiro',
    label: 'Próximos vencimentos',
    description: 'Parcelas pendentes com vencimento nos próximos 7 dias.',
    type: 'card',
    defaultActive: true,
    permissions: [FATURAMENTO_COBRANCAS],
    tooltip:
      'Parcelas pendentes com vencimento entre hoje e os próximos 6 dias (7 datas, incluindo hoje), ordenadas pela data de vencimento.',
  },
]

export const DASHBOARD_TABS: DashboardTabDefinition[] = [
  { id: 'visao-geral', label: 'Visão Geral', order: 1, visualizations: VISAO_GERAL },
  { id: 'academico', label: 'Acadêmico', order: 2, visualizations: ACADEMICO },
  { id: 'alertas', label: 'Alertas', order: 3, visualizations: ALERTAS },
  { id: 'financeiro', label: 'Financeiro', order: 4, visualizations: FINANCEIRO },
]

export const DASHBOARD_VISUALIZATIONS: DashboardVisualization[] = DASHBOARD_TABS.flatMap(
  (tab) => tab.visualizations
)

export const DASHBOARD_VISUALIZATION_IDS: ReadonlySet<string> = new Set(
  DASHBOARD_VISUALIZATIONS.map((visualization) => visualization.id)
)
