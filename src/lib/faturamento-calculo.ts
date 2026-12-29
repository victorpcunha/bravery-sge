// Helpers puros do domÃ­nio financeiro (spec 043).
// MÃ³dulo neutro: sem 'use server' â€” apenas funÃ§Ãµes sÃ­ncronas testÃ¡veis.

import type {
  Configuracao,
  DashboardFinanceiroKpis,
  DashboardFinanceiroProximoItem,
  DashboardFinanceiroSerieItem,
  DashboardFinanceiroVencidaItem,
  DashboardFinanceiroVisaoGlobal,
  DashboardFinanceiroVisaoLinha,
  FiltroSituacaoCobranca,
  FiltroTipoCobranca,
  MensalidadePainel,
  ParcelaFinanceira,
  ResumoFinanceiroPainel,
  SituacaoMatriculaFat,
  SituacaoMensalidade,
  SituacaoMensalidadeDerivada,
  TipoCobranca,
} from './faturamento-tipos'
import type { PeriodoReferencia } from './faturamento-periodo'
import { classificarTurma } from './matriculas-regras'

export function ultimoDiaDoMes(ano: number, mes: number): number {
  return new Date(ano, mes, 0).getDate()
}

export function competenciaDe(ano: number, mes: number): string {
  return `${ano}-${String(mes).padStart(2, '0')}-01`
}

export function mesDeCompetencia(competencia: string): number {
  return Number(competencia.slice(5, 7))
}

export function anoDeCompetencia(competencia: string): number {
  return Number(competencia.slice(0, 4))
}

export function calcularVencimento(ano: number, mes: number, dia: number): string {
  const diaAjustado = Math.min(dia, ultimoDiaDoMes(ano, mes))
  return `${ano}-${String(mes).padStart(2, '0')}-${String(diaAjustado).padStart(2, '0')}`
}

export function gerarCompetencias(ano: number, mesInicial: number, mesFinal: number): string[] {
  const lista: string[] = []
  for (let mes = mesInicial; mes <= mesFinal; mes++) {
    lista.push(competenciaDe(ano, mes))
  }
  return lista
}

export function hojeISO(): string {
  const agora = new Date()
  const ano = agora.getFullYear()
  const mes = String(agora.getMonth() + 1).padStart(2, '0')
  const dia = String(agora.getDate()).padStart(2, '0')
  return `${ano}-${mes}-${dia}`
}

/** Ãšltimo dia do mÃªs de referÃªncia em ISO (YYYY-MM-DD). */
export function ultimoDiaDoMesISO(referencia: string = hojeISO()): string {
  const data = textoDataISO(referencia)
  const [ano, mes] = data.split('-').map(Number)
  if (!ano || !mes || mes < 1 || mes > 12) return data
  const ultimo = new Date(ano, mes, 0).getDate()
  return `${ano}-${String(mes).padStart(2, '0')}-${String(ultimo).padStart(2, '0')}`
}

function diaDaSemanaISO(dataISO: string): number {
  const [ano, mes, dia] = dataISO.split('-').map(Number)
  return new Date(ano, (mes || 1) - 1, dia || 1).getDay()
}

function proximoDiaUtilISO(dataISO: string): string {
  const diaSemana = diaDaSemanaISO(dataISO)
  if (diaSemana === 6) return somarDiasISO(dataISO, 2) // sÃ¡bado -> segunda
  if (diaSemana === 0) return somarDiasISO(dataISO, 1) // domingo -> segunda
  return dataISO
}

/**
 * Primeira parcela com carÃªncia de 5 dias corridos a partir da matrÃ­cula:
 * vence na data mais tardia entre o vencimento normal do mÃªs e
 * (data da matrÃ­cula + 5 dias), ajustada para o prÃ³ximo dia Ãºtil se cair em
 * sÃ¡bado ou domingo. Se a carÃªncia cair no mÃªs seguinte, a data Ã© mantida
 * (ex.: matrÃ­cula 28/12 -> vencimento em janeiro). Demais parcelas seguem o
 * dia de vencimento configurado.
 */
export function ajustarVencimentoPrimeiraParcela(
  vencimento: string,
  dataMatricula?: string | null
): string {
  const venc = textoDataISO(vencimento)
  const mat = textoDataISO(dataMatricula || '')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(venc) || !/^\d{4}-\d{2}-\d{2}$/.test(mat)) return venc
  const carencia = somarDiasISO(mat, 5)
  const alvo = venc >= carencia ? venc : carencia
  return proximoDiaUtilISO(alvo)
}

/** AntecedÃªncia (dias corridos) para enviar automaticamente a fatura antes do vencimento (spec 057). */
export const DIAS_ANTECEDENCIA_ENVIO = 15

/**
 * Data (ISO) a partir da qual a fatura pode ser enviada automaticamente:
 * vencimento âˆ’ 15 dias corridos.
 */
export function dataDisponibilidadeEnvio(vencimento: string): string {
  const data = textoDataISO(vencimento)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return data
  return somarDiasISO(data, -DIAS_ANTECEDENCIA_ENVIO)
}

/**
 * Elegibilidade automÃ¡tica de emissÃ£o (spec 057): a partir de 15 dias antes do vencimento
 * (inclui vencidas). Mensalidades futuras fora da janela ficam "Programada".
 */
export function estaNaJanelaAutomatica(
  vencimento: string,
  hoje: string = hojeISO()
): boolean {
  const data = textoDataISO(vencimento)
  const ref = textoDataISO(hoje)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || !/^\d{4}-\d{2}-\d{2}$/.test(ref)) return false
  return ref >= dataDisponibilidadeEnvio(data)
}

/** Mensalidade pendente ainda fora da janela de envio (hoje < vencimento âˆ’ 15 dias). */
export function estaProgramada(
  vencimento: string,
  hoje: string = hojeISO()
): boolean {
  const data = textoDataISO(vencimento)
  const ref = textoDataISO(hoje)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || !/^\d{4}-\d{2}-\d{2}$/.test(ref)) return false
  return ref < dataDisponibilidadeEnvio(data)
}

/** Primeiro dia do mÃªs de referÃªncia em ISO (YYYY-MM-DD). */
export function primeiroDiaDoMesISO(referencia: string = hojeISO()): string {
  const data = textoDataISO(referencia)
  const [ano, mes] = data.split('-')
  if (!ano || !mes) return data
  return `${ano}-${mes}-01`
}

function somenteData(iso: string): string {
  return iso.slice(0, 10)
}

export function derivarSituacaoMensalidade(
  situacao: SituacaoMensalidade,
  vencimento: string,
  hoje: string = hojeISO()
): SituacaoMensalidadeDerivada {
  if (situacao === 'pendente' && somenteData(vencimento) < somenteData(hoje)) return 'vencida'
  return situacao
}

export function derivarSituacaoMatricula(
  temPlano: boolean,
  mensalidades: { situacao: SituacaoMensalidade; vencimento: string }[],
  hoje: string = hojeISO()
): SituacaoMatriculaFat {
  if (!temPlano) return 'sem_plano'
  const hojeDia = somenteData(hoje)
  let temPendente = false
  for (const m of mensalidades) {
    if (m.situacao !== 'pendente') continue
    if (somenteData(m.vencimento) < hojeDia) return 'vencida'
    temPendente = true
  }
  return temPendente ? 'pendente' : 'em_dia'
}

/**
 * Resumo financeiro de uma matrícula (spec 059). Canceladas/isentas ficam fora
 * dos totais; pendentes com vencimento anterior a hoje compõem "vencido";
 * as demais pendentes compõem "em aberto" (a vencer).
 */
export function calcularResumoMensalidades(
  mensalidades: Array<Pick<MensalidadePainel, 'valor' | 'vencimento' | 'situacao'>>,
  hoje: string = hojeISO()
): ResumoFinanceiroPainel {
  const hojeDia = textoDataISO(hoje)
  let previsto = 0
  let pago = 0
  let emAberto = 0
  let vencido = 0

  for (const m of mensalidades) {
    if (m.situacao === 'cancelado' || m.situacao === 'isento') continue
    const valor = Number(m.valor) || 0
    previsto += valor
    if (m.situacao === 'pago') {
      pago += valor
      continue
    }
    const derivada = derivarSituacaoMensalidade(m.situacao, m.vencimento, hojeDia)
    if (derivada === 'vencida') vencido += valor
    else emAberto += valor
  }

  return {
    previsto: arredondarValor(previsto),
    pago: arredondarValor(pago),
    emAberto: arredondarValor(emAberto),
    vencido: arredondarValor(vencido),
  }
}

export function resolverConfiguracao(
  etapaEnsinoId: string,
  configuracoes: Pick<Configuracao, 'id' | 'etapa_ids'>[]
): { configId: string | null; ambigua: boolean } {
  const cobre = configuracoes.filter(
    c => c.etapa_ids !== null && c.etapa_ids.includes(etapaEnsinoId)
  )
  if (cobre.length === 1) return { configId: cobre[0].id, ambigua: false }
  if (cobre.length > 1) {
    const ordenadas = [...cobre].sort((a, b) => (a.etapa_ids?.length ?? 0) - (b.etapa_ids?.length ?? 0))
    const menor = ordenadas[0].etapa_ids?.length ?? 0
    const empatadas = ordenadas.filter(c => (c.etapa_ids?.length ?? 0) === menor)
    if (empatadas.length > 1) return { configId: null, ambigua: true }
    return { configId: ordenadas[0].id, ambigua: false }
  }
  const geral = configuracoes.find(c => c.etapa_ids === null)
  return { configId: geral ? geral.id : null, ambigua: false }
}

export function mesDeDataISO(dataISO: string): number {
  return Number(somenteData(dataISO).slice(5, 7))
}

export function anoDeDataISO(dataISO: string): number {
  return Number(somenteData(dataISO).slice(0, 4))
}

export function formatarMoeda(valor: number): string {
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export function formatarCompetencia(competencia: string): string {
  const nomes = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
  const mes = mesDeCompetencia(competencia)
  const ano = anoDeCompetencia(competencia)
  return `${nomes[mes - 1]}/${ano}`
}

export const MESES_PT = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
]

export function somenteDigitos(texto: string, max = 12): string {
  return texto.replace(/\D/g, '').slice(0, max).replace(/^0+(?=\d)/, '')
}

export function formatarCentavosParaBRL(digitos: string): string {
  const n = Number(digitos === '' ? '0' : digitos) / 100
  return n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function centavosDeValor(valor: number): string {
  return String(Math.round(valor * 100))
}

// ---------------------------------------------------------------------------
// Helpers da aba Financeiro do Dashboard (spec 054) e classificaÃ§Ã£o de cobranÃ§a
// ---------------------------------------------------------------------------

export type {
  DashboardFinanceiroKpis,
  DashboardFinanceiroProximoItem,
  DashboardFinanceiroSerieItem,
  DashboardFinanceiroVencidaItem,
  DashboardFinanceiroVisaoGlobal,
  DashboardFinanceiroVisaoLinha,
  FiltroSituacaoCobranca,
  FiltroTipoCobranca,
  ParcelaFinanceira,
  TipoCobranca,
}

const MESES_ABREVIADOS = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
]

function textoDataISO(dataISO: string): string {
  return String(dataISO || '').slice(0, 10)
}

function arredondarValor(valor: number): number {
  return Math.round(valor * 100) / 100
}

export function classificarTipoCobranca(tiposTurma: unknown): TipoCobranca {
  const categoria = classificarTurma(tiposTurma)
  return categoria === 'aee' || categoria === 'complementar' ? 'aee_complementar' : 'curricular'
}

export function rotuloTipoCobranca(tipo: TipoCobranca): 'Curricular' | 'AEE e Complementares' {
  return tipo === 'aee_complementar' ? 'AEE e Complementares' : 'Curricular'
}

export function partesDataISO(dataISO: string): { ano: number; mes: number; dia: number } {
  const data = textoDataISO(dataISO)
  return {
    ano: Number(data.slice(0, 4)),
    mes: Number(data.slice(5, 7)),
    dia: Number(data.slice(8, 10)),
  }
}

export function somarDiasISO(dataISO: string, dias: number): string {
  const { ano, mes, dia } = partesDataISO(dataISO)
  const data = new Date(ano, mes - 1, dia + dias)
  const y = data.getFullYear()
  const m = String(data.getMonth() + 1).padStart(2, '0')
  const d = String(data.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function diferencaDiasISO(deISO: string, ateISO: string): number {
  const de = partesDataISO(deISO)
  const ate = partesDataISO(ateISO)
  const deUTC = Date.UTC(de.ano, de.mes - 1, de.dia)
  const ateUTC = Date.UTC(ate.ano, ate.mes - 1, ate.dia)
  return Math.round((ateUTC - deUTC) / 86400000)
}

export function situacaoDerivadaParcela(
  parcela: Pick<ParcelaFinanceira, 'situacao' | 'vencimento'>,
  hoje: string = hojeISO()
): SituacaoMensalidadeDerivada {
  return derivarSituacaoMensalidade(parcela.situacao, parcela.vencimento, hoje)
}

export function filtrarParcelasCobrancas(
  parcelas: ParcelaFinanceira[],
  filtros: {
    situacao: FiltroSituacaoCobranca
    tipo?: FiltroTipoCobranca
    busca?: string
    competenciaDe?: string
    competenciaAte?: string
    hoje?: string
  }
): ParcelaFinanceira[] {
  const hoje = filtros.hoje ?? hojeISO()
  const busca = (filtros.busca || '').toLowerCase().trim()
  const tipo = filtros.tipo && filtros.tipo !== 'todas' ? filtros.tipo : null

  return parcelas.filter((parcela) => {
    if (tipo && parcela.tipo_cobranca !== tipo) return false

    const competencia = textoDataISO(parcela.competencia)
    if (filtros.competenciaDe && competencia < textoDataISO(filtros.competenciaDe)) return false
    if (filtros.competenciaAte && competencia > textoDataISO(filtros.competenciaAte)) return false

    const derivada = situacaoDerivadaParcela(parcela, hoje)
    switch (filtros.situacao) {
      case 'todas':
        break
      case 'pagas':
        if (derivada !== 'pago') return false
        break
      case 'em_aberto':
        if (derivada !== 'pendente' && derivada !== 'vencida') return false
        break
      case 'vencidas':
        if (derivada !== 'vencida') return false
        break
      case 'a_vencer':
        if (derivada !== 'pendente') return false
        break
      case 'canceladas':
        if (parcela.situacao !== 'cancelado') return false
        break
      case 'isentas':
        if (parcela.situacao !== 'isento') return false
        break
      default:
        break
    }

    if (busca) {
      const alvo = `${parcela.aluno_nome} ${parcela.responsavel_nome || ''}`.toLowerCase()
      if (!alvo.includes(busca)) return false
    }

    return true
  })
}

type ResumoFinanceiroOpcoes = {
  hoje: string
  ano: number
  periodo: PeriodoReferencia
  tipo: FiltroTipoCobranca
}

type SomaLinha = {
  previstoPeriodo: number
  recebidoPeriodo: number
  vencido: number
}

function dentroDoPeriodo(ano: number, mes: number, anoRef: number, periodo: PeriodoReferencia): boolean {
  if (ano !== anoRef) return false
  return periodo === 'ano' ? mes >= 1 && mes <= 12 : mes === periodo
}

function somarLinha(
  parcelas: ParcelaFinanceira[],
  opcoes: { hoje: string; ano: number; periodo: PeriodoReferencia }
): SomaLinha {
  const { hoje, ano, periodo } = opcoes
  let previstoPeriodo = 0
  let recebidoPeriodo = 0
  let vencido = 0

  for (const parcela of parcelas) {
    if (parcela.situacao === 'cancelado' || parcela.situacao === 'isento') continue
    const valor = Number(parcela.valor) || 0
    const vencimento = textoDataISO(parcela.vencimento)
    const pagoEm = parcela.pago_em ? textoDataISO(parcela.pago_em) : null

    const venc = partesDataISO(vencimento)
    const venceNoPeriodo = dentroDoPeriodo(venc.ano, venc.mes, ano, periodo)

    if (
      (parcela.situacao === 'pendente' || parcela.situacao === 'pago') &&
      venceNoPeriodo
    ) {
      previstoPeriodo += valor
    }

    if (parcela.situacao === 'pago' && pagoEm) {
      const pag = partesDataISO(pagoEm)
      if (dentroDoPeriodo(pag.ano, pag.mes, ano, periodo)) recebidoPeriodo += valor
    }

    if (parcela.situacao === 'pendente' && vencimento < hoje && venceNoPeriodo) {
      vencido += valor
    }
  }

  return {
    previstoPeriodo: arredondarValor(previstoPeriodo),
    recebidoPeriodo: arredondarValor(recebidoPeriodo),
    vencido: arredondarValor(vencido),
  }
}

export function calcularResumoFinanceiro(
  parcelas: ParcelaFinanceira[],
  opcoes: ResumoFinanceiroOpcoes
): {
  kpis: DashboardFinanceiroKpis
  serieMensal: DashboardFinanceiroSerieItem[]
  visaoGlobal: DashboardFinanceiroVisaoGlobal
  vencidas: DashboardFinanceiroVencidaItem[]
  proximosVencimentos: DashboardFinanceiroProximoItem[]
} {
  const { hoje, ano, periodo, tipo } = opcoes
  const ativas = parcelas.filter(
    (parcela) => parcela.situacao !== 'cancelado' && parcela.situacao !== 'isento'
  )
  const filtradas = tipo === 'todas' ? ativas : ativas.filter((p) => p.tipo_cobranca === tipo)

  let previstoPeriodo = 0
  let recebidoPeriodo = 0
  let emAberto = 0
  let vencido = 0
  let vencidoPeriodo = 0

  const previstosPorMes = Array<number>(12).fill(0)
  const recebidosPorMes = Array<number>(12).fill(0)

  for (const parcela of filtradas) {
    const valor = Number(parcela.valor) || 0
    const vencimento = textoDataISO(parcela.vencimento)
    const pagoEm = parcela.pago_em ? textoDataISO(parcela.pago_em) : null
    const venc = partesDataISO(vencimento)
    const venceNoAno = venc.ano === ano && venc.mes >= 1 && venc.mes <= 12
    const venceNoPeriodo = dentroDoPeriodo(venc.ano, venc.mes, ano, periodo)

    if (parcela.situacao === 'pendente' || parcela.situacao === 'pago') {
      if (venceNoPeriodo) previstoPeriodo += valor
      if (venceNoAno) previstosPorMes[venc.mes - 1] += valor
    }

    if (parcela.situacao === 'pago' && pagoEm) {
      const pag = partesDataISO(pagoEm)
      if (pag.ano === ano && pag.mes >= 1 && pag.mes <= 12) {
        recebidosPorMes[pag.mes - 1] += valor
        if (dentroDoPeriodo(pag.ano, pag.mes, ano, periodo)) recebidoPeriodo += valor
      }
    }

    if (parcela.situacao === 'pendente') {
      if (vencimento < hoje) {
        vencido += valor
        if (venceNoPeriodo) vencidoPeriodo += valor
      } else if (venceNoPeriodo) {
        emAberto += valor
      }
    }
  }

  const previstoPeriodoFinal = arredondarValor(previstoPeriodo)
  const inadimplencia =
    previstoPeriodoFinal > 0
      ? Math.min(
          100,
          Math.max(0, Math.round((vencidoPeriodo / previstoPeriodoFinal) * 1000) / 10)
        )
      : null

  const serieMensal: DashboardFinanceiroSerieItem[] = previstosPorMes.map((prev, i) => {
    const rec = recebidosPorMes[i]
    const temPrevisto = prev > 0
    const temRecebido = rec > 0
    return {
      mes: i + 1,
      label: MESES_ABREVIADOS[i],
      previsto: temPrevisto ? arredondarValor(prev) : null,
      recebido: temRecebido ? arredondarValor(rec) : null,
      temPrevisto,
      temRecebido,
    }
  })

  const linhaPorTipo = (t: TipoCobranca): DashboardFinanceiroVisaoLinha => {
    const soma = somarLinha(
      ativas.filter((p) => p.tipo_cobranca === t),
      { hoje, ano, periodo }
    )
    return {
      tipo: t,
      label: rotuloTipoCobranca(t),
      previstoPeriodo: soma.previstoPeriodo,
      recebidoPeriodo: soma.recebidoPeriodo,
      vencido: soma.vencido,
    }
  }

  const linhasVisao = [linhaPorTipo('curricular'), linhaPorTipo('aee_complementar')]
  const visaoGlobal: DashboardFinanceiroVisaoGlobal = {
    linhas: linhasVisao,
    total: {
      previstoPeriodo: arredondarValor(
        linhasVisao.reduce((soma, linha) => soma + linha.previstoPeriodo, 0)
      ),
      recebidoPeriodo: arredondarValor(
        linhasVisao.reduce((soma, linha) => soma + linha.recebidoPeriodo, 0)
      ),
      vencido: arredondarValor(
        linhasVisao.reduce((soma, linha) => soma + linha.vencido, 0)
      ),
    },
  }

  const ordenarPorVencimento = (a: ParcelaFinanceira, b: ParcelaFinanceira) => {
    const va = textoDataISO(a.vencimento)
    const vb = textoDataISO(b.vencimento)
    if (va !== vb) return va < vb ? -1 : 1
    const na = (a.aluno_nome || '').localeCompare(b.aluno_nome || '', 'pt-BR')
    if (na !== 0) return na
    return a.id.localeCompare(b.id)
  }

  const vencidas: DashboardFinanceiroVencidaItem[] = filtradas
    .filter((parcela) => {
      if (parcela.situacao !== 'pendente') return false
      const venc = textoDataISO(parcela.vencimento)
      if (venc >= hoje) return false
      const partes = partesDataISO(venc)
      return dentroDoPeriodo(partes.ano, partes.mes, ano, periodo)
    })
    .sort(ordenarPorVencimento)
    .slice(0, 5)
    .map((parcela) => ({
      id: parcela.id,
      aluno_nome: parcela.aluno_nome,
      turma_nome: parcela.turma_nome,
      tipo_cobranca: parcela.tipo_cobranca,
      tipo_label: rotuloTipoCobranca(parcela.tipo_cobranca),
      valor: arredondarValor(Number(parcela.valor) || 0),
      vencimento: textoDataISO(parcela.vencimento),
      dias_atraso: Math.max(1, diferencaDiasISO(parcela.vencimento, hoje)),
    }))

  const limiteProximos = somarDiasISO(hoje, 6)
  const proximosVencimentos: DashboardFinanceiroProximoItem[] = filtradas
    .filter((parcela) => {
      if (parcela.situacao !== 'pendente') return false
      const venc = textoDataISO(parcela.vencimento)
      return venc >= hoje && venc <= limiteProximos
    })
    .sort(ordenarPorVencimento)
    .map((parcela) => ({
      id: parcela.id,
      aluno_nome: parcela.aluno_nome,
      turma_nome: parcela.turma_nome,
      tipo_cobranca: parcela.tipo_cobranca,
      tipo_label: rotuloTipoCobranca(parcela.tipo_cobranca),
      valor: arredondarValor(Number(parcela.valor) || 0),
      vencimento: textoDataISO(parcela.vencimento),
    }))

  return {
    kpis: {
      previstoPeriodo: previstoPeriodoFinal,
      recebidoPeriodo: arredondarValor(recebidoPeriodo),
      emAberto: arredondarValor(emAberto),
      vencido: arredondarValor(vencido),
      inadimplencia,
    },
    serieMensal,
    visaoGlobal,
    vencidas,
    proximosVencimentos,
  }
}
