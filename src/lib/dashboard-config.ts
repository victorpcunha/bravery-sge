export type DashboardTabId = 'visao-geral' | 'academico' | 'alertas'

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

export const DASHBOARD_TABS: DashboardTabDefinition[] = [
  { id: 'visao-geral', label: 'Visão Geral', order: 1, visualizations: VISAO_GERAL },
  { id: 'academico', label: 'Acadêmico', order: 2, visualizations: ACADEMICO },
  { id: 'alertas', label: 'Alertas', order: 3, visualizations: ALERTAS },
]

export const DASHBOARD_VISUALIZATIONS: DashboardVisualization[] = DASHBOARD_TABS.flatMap(
  (tab) => tab.visualizations
)

export const DASHBOARD_VISUALIZATION_IDS: ReadonlySet<string> = new Set(
  DASHBOARD_VISUALIZATIONS.map((visualization) => visualization.id)
)
