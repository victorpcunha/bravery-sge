// Tipos compartilhados do módulo Gestão de Faturamento (spec 043).
// Módulo neutro: sem 'use server' (apenas tipos).

export type SituacaoMensalidade = 'pendente' | 'pago' | 'cancelado' | 'isento'

export type SituacaoMensalidadeDerivada = SituacaoMensalidade | 'vencida'

export type SituacaoMatriculaFat = 'em_dia' | 'pendente' | 'vencida' | 'sem_plano'

export type SituacaoPlano = 'ativo' | 'encerrado'

export type FiltroSituacaoCobranca =
  | 'todas'
  | 'pagas'
  | 'em_aberto'
  | 'vencidas'
  | 'a_vencer'
  | 'canceladas'
  | 'isentas'

export type FiltroAsaasSituacao = 'todos' | 'estorno_chargeback'

/** Classificação agregada da cobrança (spec 054). */
export type TipoCobranca = 'curricular' | 'aee_complementar'

export type FiltroTipoCobranca = 'todas' | TipoCobranca

/** Estado de sincronização com o provedor (spec 055). */
export type SincronizacaoAsaas =
  | 'nao_enviada'
  | 'enviada'
  | 'paga'
  | 'estornada_chargeback'
  | 'erro_sincronizacao'
  | 'removida'

export type StatusSincronizacaoAsaas = {
  estado: SincronizacaoAsaas
  rotulo: string
  invoice_url: string | null
  asaas_payment_id: string | null
  asaas_status: string | null
  sincronizado_em: string | null
  erro: string | null
  acao_pendente: 'enviar' | 'atualizar' | 'cancelar' | null
}

export type ResponsavelFinanceiroResumo = {
  id: string
  nome_completo: string
  cpf: string | null
  ativo: boolean
}

export type ResultadoEnvioAsaas = {
  enviadas: number
  ignoradas: { id: string; nome: string; motivo: string }[]
  falhas: { id: string; nome: string; motivo: string; proximoPasso: string }[]
}

export type OperacaoAsaasPendente = {
  id: string
  mensalidade_id: string | null
  aluno_nome: string | null
  plano_id: string | null
  acao: 'enviar' | 'atualizar' | 'cancelar'
  situacao: 'pendente' | 'processando' | 'erro'
  erro: string | null
  tentativas: number
  created_at: string
}

export type AlunoSemResponsavelFinanceiro = {
  aluno_id: string
  aluno_nome: string
  matricula_id: string
  turma_id: string
  turma_nome: string
  plano_id: string | null
  valor_mensalidade: number | null
  mes_inicial: number | null
  mes_final: number | null
}

export type EventoWebhookComErro = {
  id: string
  asaas_event_id: string
  evento: string
  asaas_payment_id: string | null
  erro: string | null
  school_id: string | null
  recebido_em: string
}

/** Parcela financeira com os dados necessários aos cálculos da aba Financeiro e de Cobranças. */
export interface ParcelaFinanceira {
  id: string
  plano_id: string
  matricula_id: string
  competencia: string
  numero_parcela: number
  valor: number
  vencimento: string
  situacao: SituacaoMensalidade
  pago_em: string | null
  forma_baixa?: string | null
  aluno_nome: string
  turma_nome: string
  tipo_cobranca: TipoCobranca
  responsavel_nome?: string | null
}

export interface DashboardFinanceiroFiltros {
  anoLetivoId?: string | null
  mesReferencia?: number | null
  tipo?: FiltroTipoCobranca | null
}

export interface DashboardFinanceiroKpis {
  previstoMes: number
  recebidoMes: number
  emAberto: number
  vencido: number
  inadimplencia: number | null
}

export interface DashboardFinanceiroSerieItem {
  mes: number
  label: string
  previsto: number | null
  recebido: number | null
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
  linhas: DashboardFinanceiroVisaoLinha[]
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
    visaoGeral: boolean
    cobrancas: boolean
  }
  anosLetivos: { id: string; descricao: string; status: string }[]
  anoLetivoSelecionado: { id: string; descricao: string } | null
  filtrosAplicados: {
    anoLetivoId: string | null
    mesReferencia: number
    tipo: FiltroTipoCobranca
  }
  kpis?: DashboardFinanceiroKpis
  serieMensal?: DashboardFinanceiroSerieItem[]
  visaoGlobal?: DashboardFinanceiroVisaoGlobal
  vencidas?: DashboardFinanceiroVencidaItem[]
  proximosVencimentos?: DashboardFinanceiroProximoItem[]
  pendenciaResponsavelFinanceiro?: { quantidade: number; href: string }
}

export type TipoPendencia =
  | 'sem_plano'
  | 'vencidas'
  | 'sem_responsavel'
  | 'config_incompleta'

export interface Configuracao {
  id: string
  school_id: string
  ano_letivo_id: string
  titulo: string | null
  etapa_ids: string[] | null
  valor_mensalidade: number
  dia_vencimento: number
  mes_inicial: number
  mes_final: number
  ativo: boolean
}

export interface ConfigInput {
  ano_letivo_id: string
  titulo: string
  etapa_ids?: string[] | null
  valor_mensalidade: number
  dia_vencimento: number
  mes_inicial: number
  mes_final: number
}

export interface Abrangencia {
  anoLetivoId: string
  turmaId?: string
  etapaId?: string
  matriculaIds?: string[]
}

export interface InconsistenciaGeracao {
  matriculaId: string
  alunoNome: string
  motivo: string
  proximoPasso: string
}

export interface ResumoGeracao {
  totalMatriculas: number
  seguirãoPadrao: number
  jaConfiguradas: number
  inconsistentes: InconsistenciaGeracao[]
  naoAfetadas: number
  semResponsavel: number
  mensalidadesEstimadas: number
  valorTotalPrevisto: number | null
}

export interface FalhaLote {
  id: string
  nome: string
  motivo: string
  proximoPasso: string
}

export interface ResultadoLote {
  criados: string[]
  falhas: FalhaLote[]
  preservados: number
}

export interface BaixaInput {
  pagoEm: string
  forma: string
  observacao?: string
}

export interface PendenciaGeral {
  tipo: TipoPendencia
  quantidade: number
  acao: string
  href: string
}

export interface VisaoGeral {
  previsto: number
  recebido: number
  emAberto: number
  vencido: number
  pendencias: PendenciaGeral[]
}
