'use server'

import { getSupabaseAdmin } from '@/lib/auth'
import {
  exigirSessaoInterna,
  montarContextoPorSessao,
} from '@/lib/sessoes/sessao-interna'
import { SessaoError } from '@/lib/sessoes/erros'
import { hojeISO, rotuloTipoCobranca } from '@/lib/faturamento-calculo'
import { normalizarPeriodo } from '@/lib/faturamento-periodo'
import type {
  DashboardFinanceiroData,
  DashboardFinanceiroFiltros,
  FiltroTipoCobranca,
  TipoCobranca,
} from '@/lib/faturamento-tipos'

const RECURSO_VISAO_GERAL = 'faturamento.visao-geral'
const RECURSO_COBRANCAS = 'faturamento.cobrancas'

type AnoLetivoRow = {
  id: string
  descricao: string | null
  status: string | null
  data_inicio: string | null
}

type RpcKpis = {
  previstoPeriodo?: number | string
  recebidoPeriodo?: number | string
  emAberto?: number | string
  vencido?: number | string
  inadimplencia?: number | string | null
}

type RpcVisaoLinha = {
  tipo: TipoCobranca
  previstoPeriodo?: number | string
  recebidoPeriodo?: number | string
  vencido?: number | string
}

type RpcResposta = {
  kpis?: RpcKpis
  serieMensal?: {
    mes: number
    previsto: number | null
    recebido: number | null
    temPrevisto: boolean
    temRecebido: boolean
  }[]
  visaoGlobal?: {
    linhas?: RpcVisaoLinha[]
    total?: { previstoPeriodo?: number | string; recebidoPeriodo?: number | string; vencido?: number | string }
  }
  vencidas?: DashboardFinanceiroData['vencidas']
  proximosVencimentos?: DashboardFinanceiroData['proximosVencimentos']
  pendenciaResponsavelFinanceiro?: number | string
}

const MESES_ABREV = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

function num(valor: unknown): number {
  const n = Number(valor)
  return Number.isFinite(n) ? n : 0
}

export async function getDashboardFinanceiro(
  schoolId: string | null,
  pessoaId: string | null,
  filtros?: DashboardFinanceiroFiltros
): Promise<DashboardFinanceiroData> {
  if (!schoolId) throw new Error('Selecione uma unidade escolar')
  if (!pessoaId) throw new Error('Usuário não identificado')

  const sessao = await exigirSessaoInterna({ tocarPresenca: false })
  if (pessoaId && sessao.pessoaId && pessoaId !== sessao.pessoaId) {
    throw new SessaoError('PERMISSAO_NEGADA')
  }
  const contexto = await montarContextoPorSessao(sessao)
  const escolaPermitida =
    contexto.isSuperAdmin || contexto.escolas.some((escola) => escola.id === schoolId)
  if (!escolaPermitida) {
    throw new SessaoError('ESCOLA_NAO_PERMITIDA')
  }
  const podeVisaoGeral =
    contexto.isSuperAdmin || contexto.permissoes[RECURSO_VISAO_GERAL]?.visualizar === true
  const podeCobrancas =
    contexto.isSuperAdmin || contexto.permissoes[RECURSO_COBRANCAS]?.visualizar === true
  if (!podeVisaoGeral && !podeCobrancas) {
    throw new Error('Acesso negado: permissão insuficiente')
  }

  const supabase = getSupabaseAdmin()
  const { data: anosData, error: erroAnos } = await supabase
    .from('academico_anos_letivos')
    .select('id, descricao, status, data_inicio')
    .eq('school_id', schoolId)
    .order('descricao', { ascending: false })
  if (erroAnos) {
    console.error('[dashboard-financeiro] anos letivos', erroAnos)
    throw new Error('Não foi possível carregar os dados financeiros')
  }
  const anos = (anosData || []) as AnoLetivoRow[]

  const filtroAnoValido =
    filtros?.anoLetivoId && anos.some((ano) => ano.id === filtros.anoLetivoId)
      ? filtros.anoLetivoId
      : null
  const anoSelecionado =
    (filtroAnoValido ? anos.find((ano) => ano.id === filtroAnoValido) : null) ||
    anos.find((ano) => ano.status === 'ativo') ||
    null

  const periodo = normalizarPeriodo(
    filtros?.periodo ?? (filtros?.mesReferencia != null ? filtros.mesReferencia : undefined)
  )
  const tiposValidos: FiltroTipoCobranca[] = ['todas', 'curricular', 'aee_complementar']
  const tipo: FiltroTipoCobranca =
    filtros?.tipo && tiposValidos.includes(filtros.tipo) ? filtros.tipo : 'todas'

  const base: DashboardFinanceiroData = {
    permitido: { visaoGeral: podeVisaoGeral, cobrancas: podeCobrancas },
    anosLetivos: anos.map((ano) => ({
      id: ano.id,
      descricao: String(ano.descricao || ''),
      status: String(ano.status || ''),
    })),
    anoLetivoSelecionado: anoSelecionado
      ? { id: anoSelecionado.id, descricao: String(anoSelecionado.descricao || '') }
      : null,
    filtrosAplicados: {
      anoLetivoId: anoSelecionado?.id ?? null,
      periodo,
      tipo,
    },
  }

  if (!anoSelecionado) {
    if (podeVisaoGeral) {
      base.kpis = { previstoPeriodo: 0, recebidoPeriodo: 0, emAberto: 0, vencido: 0, inadimplencia: null }
      base.serieMensal = []
      base.visaoGlobal = {
        linhas: [
          { tipo: 'curricular', label: 'Curricular', previstoPeriodo: 0, recebidoPeriodo: 0, vencido: 0 },
          { tipo: 'aee_complementar', label: 'AEE e Complementares', previstoPeriodo: 0, recebidoPeriodo: 0, vencido: 0 },
        ],
        total: { previstoPeriodo: 0, recebidoPeriodo: 0, vencido: 0 },
      }
      base.pendenciaResponsavelFinanceiro = {
        quantidade: 0,
        href: `/faturamento?pendencia=sem-responsavel&escola=${schoolId}`,
      }
    }
    if (podeCobrancas) {
      base.vencidas = []
      base.proximosVencimentos = []
    }
    return base
  }

  let rpc: RpcResposta | null = null
  try {
    const { data, error } = await supabase.rpc('dashboard_financeiro_agregado', {
      p_school_id: schoolId,
      p_ano_letivo_id: anoSelecionado.id,
      p_mes_ref: periodo === 'ano' ? null : periodo,
      p_tipo: tipo,
      p_hoje: hojeISO(),
    })
    if (error) throw error
    rpc = (Array.isArray(data) ? data[0] : data) as RpcResposta | null
  } catch (error) {
    console.error('[dashboard-financeiro] agregado', error)
    throw new Error('Não foi possível carregar os dados financeiros')
  }
  if (!rpc) {
    throw new Error('Não foi possível carregar os dados financeiros')
  }

  if (podeVisaoGeral) {
    base.kpis = {
      previstoPeriodo: num(rpc.kpis?.previstoPeriodo),
      recebidoPeriodo: num(rpc.kpis?.recebidoPeriodo),
      emAberto: num(rpc.kpis?.emAberto),
      vencido: num(rpc.kpis?.vencido),
      inadimplencia:
        rpc.kpis?.inadimplencia === null || rpc.kpis?.inadimplencia === undefined
          ? null
          : num(rpc.kpis.inadimplencia),
    }
    base.serieMensal = (rpc.serieMensal || []).map((item) => ({
      mes: Number(item.mes),
      label: MESES_ABREV[Number(item.mes) - 1] || String(item.mes),
      previsto: item.previsto === null ? null : num(item.previsto),
      recebido: item.recebido === null ? null : num(item.recebido),
      temPrevisto: item.temPrevisto === true,
      temRecebido: item.temRecebido === true,
    }))
    const linhas = (rpc.visaoGlobal?.linhas || []).map((linha) => ({
      tipo: linha.tipo,
      label: rotuloTipoCobranca(linha.tipo),
      previstoPeriodo: num(linha.previstoPeriodo),
      recebidoPeriodo: num(linha.recebidoPeriodo),
      vencido: num(linha.vencido),
    }))
    base.visaoGlobal = {
      linhas,
      total: {
        previstoPeriodo: num(rpc.visaoGlobal?.total?.previstoPeriodo),
        recebidoPeriodo: num(rpc.visaoGlobal?.total?.recebidoPeriodo),
        vencido: num(rpc.visaoGlobal?.total?.vencido),
      },
    }
    const params = new URLSearchParams()
    params.set('pendencia', 'sem-responsavel')
    params.set('escola', schoolId)
    params.set('ano', anoSelecionado.id)
    base.pendenciaResponsavelFinanceiro = {
      quantidade: num(rpc.pendenciaResponsavelFinanceiro),
      href: `/faturamento?${params.toString()}`,
    }
  }

  if (podeCobrancas) {
    base.vencidas = rpc.vencidas || []
    base.proximosVencimentos = rpc.proximosVencimentos || []
  }

  if (Array.isArray(filtros?.blocos) && filtros.blocos.length > 0) {
    const incluir = new Set(filtros.blocos)
    if (!incluir.has('kpis')) delete base.kpis
    if (!incluir.has('serieMensal')) delete base.serieMensal
    if (!incluir.has('visaoGlobal')) delete base.visaoGlobal
    if (!incluir.has('vencidas')) delete base.vencidas
    if (!incluir.has('proximosVencimentos')) delete base.proximosVencimentos
    if (!incluir.has('pendenciaResponsavelFinanceiro')) delete base.pendenciaResponsavelFinanceiro
  }

  return base
}
