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

/** Estado de sincronização com o provedor (spec 055/056). */
export type SincronizacaoAsaas =
  | 'nao_enviada'
  | 'programada'
  | 'preparando'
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
  acao_pendente:
    | 'enviar'
    | 'atualizar'
    | 'cancelar'
    | 'enviar_antecipada'
    | 'cancelar_antecipada'
    | null
  /** Data (ISO) a partir da qual a fatura será enviada automaticamente (estado "programada"). */
  disponivel_em: string | null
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
  acao: 'enviar' | 'atualizar' | 'cancelar' | 'enviar_antecipada' | 'cancelar_antecipada'
  situacao: 'pendente' | 'processando' | 'erro'
  erro: string | null
  tentativas: number
  origem?: 'automatica' | 'manual'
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
  periodo?: number | 'ano' | null
  /** @deprecated usar periodo */
  mesReferencia?: number | null
  tipo?: FiltroTipoCobranca | null
  /** Quando informado, devolve apenas os blocos necessários ao card/serviço. */
  blocos?: ('kpis' | 'serieMensal' | 'visaoGlobal' | 'vencidas' | 'proximosVencimentos' | 'pendenciaResponsavelFinanceiro')[]
}

export interface DashboardFinanceiroKpis {
  previstoPeriodo: number
  recebidoPeriodo: number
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
  previstoPeriodo: number
  recebidoPeriodo: number
  vencido: number
}

export interface DashboardFinanceiroVisaoGlobal {
  linhas: DashboardFinanceiroVisaoLinha[]
  total: {
    previstoPeriodo: number
    recebidoPeriodo: number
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
    periodo: number | 'ano'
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

/** Resumo retornado ao salvar configuração/gerar planos automaticamente (spec 056). */
export type ResumoGeracaoAutomatica = {
  planosCriados: number
  mensalidadesCriadas: number
  preservados: number
  naoAfetadas: number
  semResponsavel: number
  inconsistencias: InconsistenciaGeracao[]
  cobrancasEnfileiradas: number
  falha?: string
}

/** Resultado de um ciclo de varredura/processamento da fila Asaas (spec 056). */
export type ResultadoCicloFilaAsaas = {
  enfileiradas: number
  processadas: number
  sucesso: number
  falhas: number
  restantes: number
}

export type EstadoFaturaPortal =
  | 'disponivel'
  | 'preparando'
  | 'programada'
  | 'cobranca_antecipada'
  | 'sob_demanda'
  | 'indisponivel_cadastro'
  | 'nao_aplicavel'

export type MensalidadeFinanceiraPortal = {
  id: string
  competencia: string
  vencimento: string
  valor: number
  valorOriginal: number | null
  descontoValor: number
  descontoPercentual: number | null
  situacao: SituacaoMensalidade
  derivada: SituacaoMensalidadeDerivada
  pagoEm: string | null
  formaBaixa: string | null
  /** Preenchido quando fatura.estado = 'programada'. */
  disponivelEm: string | null
  fatura: {
    estado: EstadoFaturaPortal
    invoiceUrl: string | null
  }
}

export type CobrancaAntecipadaPortal = {
  id: string
  valorOriginal: number
  descontoValor: number
  valorFinal: number
  quantidadeMensalidades: number
  competenciaInicial: string
  competenciaFinal: string
  vencimento: string
  situacao: 'pendente' | 'preparando' | 'enviada' | 'paga' | 'cancelada' | 'erro'
  invoiceUrl: string | null
  erro: string | null
  mensalidadeIds: string[]
}

export type PlanoFinanceiroPortal = {
  id: string
  anoLetivoId: string
  anoLetivoDescricao: string
  ativoNoAno: boolean
  origem: 'padrao' | 'individual'
  valorMensalidade: number
  situacao: SituacaoPlano
  totais: { previsto: number; pago: number; emAberto: number }
  mensalidades: MensalidadeFinanceiraPortal[]
  cobrancasAntecipadas: CobrancaAntecipadaPortal[]
}

export type FinanceiroAlunoPortal = {
  aluno: { id: string; nome: string; turmaNome: string | null }
  planos: PlanoFinanceiroPortal[]
  temPreparoEmAndamento: boolean
}

// ------- Desconto manual e cobrança antecipada (spec 057) -------

export type ModoDesconto = 'percentual' | 'valor'

export type FormatoCobranca = 'mensal' | 'consolidada'

export type DescontoInfo = {
  valor_original: number
  desconto_valor: number
  desconto_percentual: number | null
  valor_final: number
  motivo: string | null
  aplicado_por_nome: string | null
  aplicado_em: string | null
}

export type SituacaoCobrancaAntecipada =
  | 'pendente'
  | 'preparando'
  | 'enviada'
  | 'paga'
  | 'cancelada'
  | 'erro'

export type CobrancaAntecipadaResumo = {
  id: string
  plano_id: string
  valor_original: number
  desconto_valor: number
  desconto_percentual: number | null
  valor_final: number
  quantidade_mensalidades: number
  competencia_inicial: string
  competencia_final: string
  vencimento: string
  motivo: string
  situacao: SituacaoCobrancaAntecipada
  asaas_status: string | null
  invoice_url: string | null
  erro: string | null
  criado_por_nome: string | null
  created_at: string
  mensalidade_ids?: string[]
}

export type MensalidadeElegivelAjuste = {
  id: string
  competencia: string
  vencimento: string
  valor: number
  valor_original: number | null
  desconto_valor: number
  situacao: SituacaoMensalidade
  derivada: SituacaoMensalidadeDerivada
  programada: boolean
  disponivel_em: string | null
  elegivel_desconto: boolean
  motivo_inelegivel: string | null
  cobranca_antecipada_id: string | null
}

export type PreviaDesconto = {
  total_original: number
  desconto_total: number
  total_final: number
  itens: Array<{
    mensalidade_id: string
    competencia: string
    valor_original: number
    desconto_valor: number
    valor_final: number
    percentual: number | null
  }>
  vencimento_sugerido: string | null
}

export type ResultadoDesconto = {
  ok: boolean
  formato: FormatoCobranca
  atualizadas: number
  desconto_total: number
  valor_final_total: number
  falhas_sincronizacao: Array<{ mensalidade_id: string; motivo: string }>
  cobranca?: CobrancaAntecipadaResumo
  erro?: string
}

export type ResultadoAntecipacao = {
  ok: boolean
  itens: Array<{
    mensalidade_id: string
    ok: boolean
    estado: 'enviada' | 'preparando' | 'erro'
    invoice_url: string | null
    motivo?: string
    proximoPasso?: string
  }>
}

// ------- Painel do Aluno — leitura financeira por matrícula (spec 059) -------

export type FiltroSituacaoMensalidadePainel =
  | 'todas'
  | 'pagas'
  | 'em_aberto'
  | 'vencidas'
  | 'isentas'
  | 'canceladas'

export type ResumoFinanceiroPainel = {
  previsto: number
  pago: number
  emAberto: number
  vencido: number
}

export type MensalidadePainel = {
  id: string
  competencia: string
  numero_parcela: number
  vencimento: string
  valor: number
  valor_original: number | null
  desconto_valor: number
  desconto_percentual: number | null
  situacao: SituacaoMensalidade
  situacao_derivada: SituacaoMensalidadeDerivada
  pago_em: string | null
  forma_baixa: string | null
  cobranca_antecipada: boolean
}

export type FinanceiroMatriculaPainel = {
  matricula: {
    id: string
    aluno_id: string
    turma_id: string
    turma_nome: string
    ano_letivo_id: string
    ano_letivo_descricao: string
    etapa_nome: string | null
  }
  plano: {
    id: string
    origem: 'padrao' | 'individual'
    situacao: 'ativo' | 'encerrado'
    valor_mensalidade: number
    responsavel_nome: string | null
  } | null
  resumo: ResumoFinanceiroPainel | null
  mensalidades: MensalidadePainel[]
}
