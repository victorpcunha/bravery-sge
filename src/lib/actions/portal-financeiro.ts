'use server'

import { getSupabaseAdmin } from '@/lib/auth'
import { validarVinculoPortal } from './portal'
import { exigirModuloVisivel } from './portal-escola'
import { obterConfigAsaas } from '@/lib/asaas'
import {
  obterResponsavelFinanceiroAtivo,
  validarResponsavelParaCobranca,
} from '@/lib/asaas-integracao'
import {
  enfileirarCobrancasAutomaticas,
  processarFilaAsaas,
} from '@/lib/asaas-fila'
import {
  dataDisponibilidadeEnvio,
  derivarSituacaoMensalidade,
  estaProgramada,
} from '@/lib/faturamento-calculo'
import type {
  CobrancaAntecipadaPortal,
  EstadoFaturaPortal,
  FinanceiroAlunoPortal,
  MensalidadeFinanceiraPortal,
  PlanoFinanceiroPortal,
  SituacaoMensalidade,
} from '@/lib/faturamento-tipos'

const supabase = getSupabaseAdmin()
const CHUNK = 200

function chunks<T>(lista: T[], tamanho = CHUNK): T[][] {
  const out: T[][] = []
  for (let i = 0; i < lista.length; i += tamanho) out.push(lista.slice(i, i + tamanho))
  return out
}

type MensalidadeRow = {
  id: string
  plano_id: string
  competencia: string
  valor: number | string
  valor_original: number | string | null
  desconto_valor: number | string | null
  desconto_percentual: number | string | null
  cobranca_antecipada_id: string | null
  vencimento: string
  situacao: SituacaoMensalidade
  pago_em: string | null
  forma_baixa: string | null
  asaas_payment_id: string | null
  asaas_ambiente: string | null
  asaas_status: string | null
  invoice_url: string | null
}

type GrupoPortalRow = {
  id: string
  plano_id: string
  valor_original: number | string
  desconto_valor: number | string | null
  valor_final: number | string
  quantidade_mensalidades: number
  competencia_inicial: string
  competencia_final: string
  vencimento: string
  situacao: 'pendente' | 'preparando' | 'enviada' | 'paga' | 'cancelada' | 'erro'
  invoice_url: string | null
  erro: string | null
}

type PlanoRow = {
  id: string
  matricula_id?: string | null
  ano_letivo_id: string
  valor_mensalidade: number | string
  config_origem_id: string | null
  situacao: 'ativo' | 'encerrado'
  created_at?: string | null
}

type MatriculaRow = {
  id: string
  ano_letivo_id: string
  ativo: boolean | null
  situacao: string | null
}

type AnoLetivoRow = {
  id: string
  descricao?: string | null
  status?: string | null
}

export async function getFinanceiroPortal(
  responsavelId: string,
  alunoId: string,
  schoolId?: string
): Promise<FinanceiroAlunoPortal> {
  const ctx = await validarVinculoPortal(responsavelId, alunoId, schoolId)
  const effectiveSchoolId = schoolId || ctx.schoolId

  const [, alunoRes, matriculasRes] = await Promise.all([
    exigirModuloVisivel(effectiveSchoolId, 'financeiro'),
    supabase.from('people').select('nome_completo').eq('id', alunoId).maybeSingle(),
    supabase
      .from('academico_matriculas')
      .select('id, ano_letivo_id, ativo, situacao')
      .eq('aluno_id', alunoId)
      .eq('school_id', effectiveSchoolId),
  ])

  const alunoNome =
    (alunoRes.data as { nome_completo?: string | null } | null)?.nome_completo || 'Aluno'
  const matriculas = (matriculasRes.data || []) as MatriculaRow[]
  const matriculaIds = matriculas.map((m) => m.id)
  if (matriculaIds.length === 0) {
    return {
      aluno: { id: alunoId, nome: alunoNome, turmaNome: ctx.turmaNome || null },
      planos: [],
      temPreparoEmAndamento: false,
    }
  }

  const anoIds = [...new Set(matriculas.map((m) => m.ano_letivo_id).filter(Boolean))]
  const anosPromise: Promise<{ data: AnoLetivoRow[] }> = anoIds.length
    ? Promise.resolve(
      supabase
        .from('academico_anos_letivos')
        .select('id, descricao, status')
        .in('id', anoIds)
    ).then((r) => ({ data: (r.data || []) as AnoLetivoRow[] }))
    : Promise.resolve({ data: [] as AnoLetivoRow[] })

  const [planosChunks, anosRes] = await Promise.all([
    Promise.all(
      chunks(matriculaIds).map((lote) =>
        supabase
          .from('faturamento_planos')
          .select('id, matricula_id, ano_letivo_id, valor_mensalidade, config_origem_id, situacao, created_at')
          .in('matricula_id', lote)
      )
    ),
    anosPromise,
  ])
  const planosTodos: PlanoRow[] = []
  for (const r of planosChunks) planosTodos.push(...((r.data || []) as PlanoRow[]))
  const anoMap = new Map<string, AnoLetivoRow>(
    anosRes.data.map((a) => [String(a.id), a])
  )
  const matriculaMap = new Map(matriculas.map((m) => [m.id, m]))
  if (planosTodos.length === 0) {
    return {
      aluno: { id: alunoId, nome: alunoNome, turmaNome: ctx.turmaNome || null },
      planos: [],
      temPreparoEmAndamento: false,
    }
  }

  const planIds = planosTodos.map((p) => p.id)
  const [mensalidadesChunks, gruposChunks] = await Promise.all([
    Promise.all(
      chunks(planIds).map((lote) =>
        supabase
          .from('faturamento_mensalidades')
          .select(
            'id, plano_id, competencia, valor, valor_original, desconto_valor, desconto_percentual, cobranca_antecipada_id, vencimento, situacao, pago_em, forma_baixa, asaas_payment_id, asaas_ambiente, asaas_status, invoice_url'
          )
          .in('plano_id', lote)
          .order('vencimento', { ascending: true })
      )
    ),
    Promise.all(
      chunks(planIds).map((lote) =>
        supabase
          .from('faturamento_cobrancas_antecipadas')
          .select(
            'id, plano_id, valor_original, desconto_valor, valor_final, quantidade_mensalidades, competencia_inicial, competencia_final, vencimento, situacao, invoice_url, erro'
          )
          .in('plano_id', lote)
          .order('created_at', { ascending: false })
      )
    ),
  ])
  const mensalidades: MensalidadeRow[] = []
  for (const r of mensalidadesChunks) {
    mensalidades.push(...((r.data || []) as unknown as MensalidadeRow[]))
  }

  const gruposTodos: GrupoPortalRow[] = []
  const gruposPorPlano = new Map<string, GrupoPortalRow[]>()
  for (const r of gruposChunks) {
    for (const g of (r.data || []) as GrupoPortalRow[]) {
      if (g.situacao === 'cancelada') continue
      gruposTodos.push(g)
      const lista = gruposPorPlano.get(String(g.plano_id)) || []
      lista.push(g)
      gruposPorPlano.set(String(g.plano_id), lista)
    }
  }
  const gruposAtivosPorId = new Map<string, GrupoPortalRow>()
  for (const g of gruposTodos) {
    if (g.situacao === 'pendente' || g.situacao === 'preparando' || g.situacao === 'enviada' || g.situacao === 'erro') {
      gruposAtivosPorId.set(String(g.id), g)
    }
  }

  const mensalidadeIds = mensalidades.filter((m) => m.situacao === 'pendente').map((m) => m.id)
  const [opsChunks, responsavel] = await Promise.all([
    Promise.all(
      chunks(mensalidadeIds).map((lote) =>
        supabase
          .from('faturamento_asaas_operacoes')
          .select('mensalidade_id')
          .in('mensalidade_id', lote)
          .eq('acao', 'enviar')
          .in('situacao', ['pendente', 'processando'])
      )
    ),
    obterResponsavelFinanceiroAtivo(alunoId),
  ])
  const operacoesAbertas = new Set<string>()
  for (const r of opsChunks) {
    for (const op of (r.data || []) as Array<{ mensalidade_id?: string | null }>) {
      if (op.mensalidade_id) operacoesAbertas.add(String(op.mensalidade_id))
    }
  }

  const responsavelValido = validarResponsavelParaCobranca(responsavel).ok
  const ambienteAtual = (() => {
    try {
      return obterConfigAsaas(effectiveSchoolId).ambiente
    } catch {
      return null
    }
  })()

  const porPlano = new Map<string, MensalidadeFinanceiraPortal[]>()
  const grupoAtivo = (m0: string | null) => (m0 ? gruposAtivosPorId.get(m0) || null : null)
  for (const m of mensalidades) {
    const vencimento = String(m.vencimento || '').slice(0, 10)
    const derivada = derivarSituacaoMensalidade(m.situacao, vencimento)
    let estado: EstadoFaturaPortal = 'nao_aplicavel'
    let invoiceUrl: string | null = null
    let disponivelEm: string | null = null
    const grupo = grupoAtivo(m.cobranca_antecipada_id || null)

    if (m.situacao === 'pendente') {
      const faturaDisponivel =
        Boolean(m.invoice_url) &&
        m.asaas_status !== 'DELETED' &&
        (!m.asaas_ambiente || !ambienteAtual || m.asaas_ambiente === ambienteAtual)
      if (grupo) {
        estado = 'cobranca_antecipada'
      } else if (faturaDisponivel) {
        estado = 'disponivel'
        invoiceUrl = m.invoice_url
      } else if (operacoesAbertas.has(m.id)) {
        estado = 'preparando'
      } else if (!responsavelValido) {
        estado = 'indisponivel_cadastro'
      } else if (estaProgramada(vencimento)) {
        estado = 'programada'
        disponivelEm = dataDisponibilidadeEnvio(vencimento)
      } else {
        estado = 'sob_demanda'
      }
    }

    const valorOriginal =
      m.valor_original === null || m.valor_original === undefined
        ? null
        : Number(m.valor_original) || 0
    const descontoValor = Number(m.desconto_valor) || 0
    const lista = porPlano.get(m.plano_id) || []
    lista.push({
      id: m.id,
      competencia: String(m.competencia || '').slice(0, 10),
      vencimento,
      valor: Number(m.valor) || 0,
      valorOriginal,
      descontoValor,
      descontoPercentual:
        m.desconto_percentual === null || m.desconto_percentual === undefined
          ? null
          : Number(m.desconto_percentual) || null,
      situacao: m.situacao,
      derivada,
      pagoEm: m.pago_em ? String(m.pago_em).slice(0, 10) : null,
      formaBaixa: m.forma_baixa ?? null,
      disponivelEm,
      fatura: { estado, invoiceUrl },
    })
    porPlano.set(m.plano_id, lista)
  }

  const planos: PlanoFinanceiroPortal[] = planosTodos.map((p) => {
    const ano = anoMap.get(String(p.ano_letivo_id))
    const matricula = p.matricula_id ? matriculaMap.get(p.matricula_id) : null
    const mens = (porPlano.get(p.id) || []).sort((a, b) => {
      if (a.vencimento !== b.vencimento) return a.vencimento < b.vencimento ? -1 : 1
      return a.competencia < b.competencia ? -1 : a.competencia > b.competencia ? 1 : 0
    })
    const pago = mens.filter((m) => m.situacao === 'pago').reduce((s, m) => s + m.valor, 0)
    const emAberto = mens.filter((m) => m.situacao === 'pendente').reduce((s, m) => s + m.valor, 0)
    const ativoNoAno =
      String(ano?.status || '').toLowerCase() === 'ativo' ||
      (Boolean(matricula?.ativo) && String(matricula?.situacao || 'Ativo') === 'Ativo')
    const descricao = ano?.descricao
      ? String(ano.descricao)
      : String(p.ano_letivo_id).slice(0, 4)

    const grupos = gruposPorPlano.get(String(p.id)) || []
    const cobrancasAntecipadas: CobrancaAntecipadaPortal[] = grupos.map((g) => {
      const estadoAtivo =
        g.situacao === 'pendente' || g.situacao === 'preparando' || g.situacao === 'erro'
      return {
        id: String(g.id),
        valorOriginal: Number(g.valor_original) || 0,
        descontoValor: Number(g.desconto_valor) || 0,
        valorFinal: Number(g.valor_final) || 0,
        quantidadeMensalidades: Number(g.quantidade_mensalidades) || 0,
        competenciaInicial: String(g.competencia_inicial || '').slice(0, 10),
        competenciaFinal: String(g.competencia_final || '').slice(0, 10),
        vencimento: String(g.vencimento || '').slice(0, 10),
        situacao: g.situacao,
        invoiceUrl:
          g.invoice_url && (g.situacao === 'enviada' || g.situacao === 'paga')
            ? g.invoice_url
            : null,
        erro:
          g.situacao === 'erro' || estadoAtivo && Boolean(g.erro)
            ? 'Não foi possível preparar a fatura. Procure a secretaria.'
            : null,
        mensalidadeIds: mens
          .filter((m) => {
            const raw = mensalidades.find((x) => x.id === m.id)
            return raw?.cobranca_antecipada_id === g.id
          })
          .map((m) => m.id),
      }
    })

    return {
      id: p.id,
      anoLetivoId: String(p.ano_letivo_id),
      anoLetivoDescricao: descricao,
      ativoNoAno,
      origem: p.config_origem_id ? 'padrao' : 'individual',
      valorMensalidade: Number(p.valor_mensalidade) || 0,
      situacao: p.situacao,
      totais: {
        previsto: Math.round((pago + emAberto) * 100) / 100,
        pago: Math.round(pago * 100) / 100,
        emAberto: Math.round(emAberto * 100) / 100,
      },
      mensalidades: mens,
      cobrancasAntecipadas,
    }
  })

  planos.sort((a, b) => {
    if (a.ativoNoAno !== b.ativoNoAno) return a.ativoNoAno ? -1 : 1
    if (a.anoLetivoDescricao !== b.anoLetivoDescricao) {
      return a.anoLetivoDescricao < b.anoLetivoDescricao ? 1 : -1
    }
    return a.id < b.id ? -1 : 1
  })

  return {
    aluno: { id: alunoId, nome: alunoNome, turmaNome: ctx.turmaNome || null },
    planos,
    temPreparoEmAndamento: planos.some(
      (p) =>
        p.mensalidades.some((m) => m.fatura.estado === 'preparando') ||
        p.cobrancasAntecipadas.some(
          (g) => g.situacao === 'pendente' || g.situacao === 'preparando'
        )
    ),
  }
}

export async function prepararFaturaPortal(
  responsavelId: string,
  alunoId: string,
  mensalidadeId: string,
  schoolId?: string
): Promise<{ estado: EstadoFaturaPortal; invoiceUrl: string | null; disponivelEm?: string | null }> {
  const ctx = await validarVinculoPortal(responsavelId, alunoId, schoolId)
  const effectiveSchoolId = schoolId || ctx.schoolId
  await exigirModuloVisivel(effectiveSchoolId, 'financeiro')

  if (!mensalidadeId) throw new Error('Mensalidade não informada')
  const { data: mensRaw } = await supabase
    .from('faturamento_mensalidades')
    .select('id, plano_id, competencia, vencimento, valor, situacao, asaas_payment_id, asaas_ambiente, asaas_status, invoice_url, cobranca_antecipada_id')
    .eq('id', mensalidadeId)
    .maybeSingle()
  const mens = mensRaw as MensalidadeRow | null
  if (!mens) throw new Error('Acesso negado')

  const { data: planoRaw } = await supabase
    .from('faturamento_planos')
    .select('id, school_id, matricula_id, situacao')
    .eq('id', mens.plano_id)
    .maybeSingle()
  const plano = planoRaw as { id: string; school_id: string; matricula_id: string; situacao: string } | null
  if (!plano || plano.school_id !== effectiveSchoolId) throw new Error('Acesso negado')

  const { data: matRaw } = await supabase
    .from('academico_matriculas')
    .select('id, aluno_id, school_id')
    .eq('id', plano.matricula_id)
    .maybeSingle()
  const matricula = matRaw as { id: string; aluno_id: string; school_id: string } | null
  if (!matricula || matricula.aluno_id !== alunoId || matricula.school_id !== effectiveSchoolId) {
    throw new Error('Acesso negado')
  }

  if (mens.situacao !== 'pendente') {
    return { estado: 'nao_aplicavel', invoiceUrl: null }
  }

  if (mens.cobranca_antecipada_id) {
    const { data: grupo } = await supabase
      .from('faturamento_cobrancas_antecipadas')
      .select('id, situacao')
      .eq('id', mens.cobranca_antecipada_id)
      .maybeSingle()
    if (
      grupo &&
      ['pendente', 'preparando', 'enviada', 'erro'].includes(String(grupo.situacao))
    ) {
      return { estado: 'cobranca_antecipada', invoiceUrl: null }
    }
  }

  let ambiente: 'sandbox' | 'producao' | null = null
  try {
    ambiente = obterConfigAsaas(effectiveSchoolId).ambiente
  } catch {
    ambiente = null
  }
  if (!ambiente) return { estado: 'sob_demanda', invoiceUrl: null }

  const faturaAtualDisponivel =
    Boolean(mens.invoice_url) &&
    mens.asaas_status !== 'DELETED' &&
    (!mens.asaas_ambiente || mens.asaas_ambiente === ambiente)
  if (faturaAtualDisponivel) {
    return { estado: 'disponivel', invoiceUrl: mens.invoice_url }
  }

  const vencimento = String(mens.vencimento || '').slice(0, 10)
  if (estaProgramada(vencimento)) {
    return {
      estado: 'programada',
      invoiceUrl: null,
      disponivelEm: dataDisponibilidadeEnvio(vencimento),
    }
  }

  const responsavel = await obterResponsavelFinanceiroAtivo(alunoId)
  if (!validarResponsavelParaCobranca(responsavel).ok) {
    return { estado: 'indisponivel_cadastro', invoiceUrl: null }
  }

  try {
    await enfileirarCobrancasAutomaticas({
      schoolId: effectiveSchoolId,
      mensalidadeIds: [mensalidadeId],
      origemAuditoria: 'portal_fatura_sob_demanda',
    })
    await processarFilaAsaas({
      schoolId: effectiveSchoolId,
      apenasMensalidadeId: mensalidadeId,
      limiteItens: 1,
      orcamentoMs: 15000,
      origemAuditoria: 'portal_fatura_sob_demanda',
    })
  } catch {
    // Estado atual será derivado abaixo; erro técnico não é exposto ao responsável.
  }

  const { data: atualRaw } = await supabase
    .from('faturamento_mensalidades')
    .select('situacao, invoice_url, asaas_ambiente, asaas_payment_id, asaas_status')
    .eq('id', mensalidadeId)
    .maybeSingle()
  const atual = atualRaw as {
    situacao: string
    invoice_url: string | null
    asaas_ambiente: string | null
    asaas_payment_id: string | null
    asaas_status: string | null
  } | null
  if (!atual) return { estado: 'sob_demanda', invoiceUrl: null }
  if (atual.situacao !== 'pendente') return { estado: 'nao_aplicavel', invoiceUrl: null }

  if (
    atual.invoice_url &&
    atual.asaas_status !== 'DELETED' &&
    (!atual.asaas_ambiente || atual.asaas_ambiente === ambiente)
  ) {
    return { estado: 'disponivel', invoiceUrl: atual.invoice_url }
  }

  const { data: opAberta } = await supabase
    .from('faturamento_asaas_operacoes')
    .select('id')
    .eq('mensalidade_id', mensalidadeId)
    .eq('acao', 'enviar')
    .in('situacao', ['pendente', 'processando'])
    .limit(1)
    .maybeSingle()
  if (opAberta) return { estado: 'preparando', invoiceUrl: null }

  return { estado: 'sob_demanda', invoiceUrl: null }
}
