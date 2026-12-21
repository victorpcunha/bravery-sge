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
import { derivarSituacaoMensalidade } from '@/lib/faturamento-calculo'
import type {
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
  vencimento: string
  situacao: SituacaoMensalidade
  pago_em: string | null
  forma_baixa: string | null
  asaas_payment_id: string | null
  asaas_ambiente: string | null
  asaas_status: string | null
  invoice_url: string | null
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
  await exigirModuloVisivel(effectiveSchoolId, 'financeiro')

  const [alunoRes, matriculasRes] = await Promise.all([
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

  const planosTodos: PlanoRow[] = []
  for (const lote of chunks(matriculaIds)) {
    const { data } = await supabase
      .from('faturamento_planos')
      .select('id, matricula_id, ano_letivo_id, valor_mensalidade, config_origem_id, situacao, created_at')
      .in('matricula_id', lote)
    planosTodos.push(...((data || []) as PlanoRow[]))
  }
  if (planosTodos.length === 0) {
    return {
      aluno: { id: alunoId, nome: alunoNome, turmaNome: ctx.turmaNome || null },
      planos: [],
      temPreparoEmAndamento: false,
    }
  }

  const planIds = planosTodos.map((p) => p.id)
  const mensalidades: MensalidadeRow[] = []
  for (const lote of chunks(planIds)) {
    const { data } = await supabase
      .from('faturamento_mensalidades')
      .select(
        'id, plano_id, competencia, valor, vencimento, situacao, pago_em, forma_baixa, asaas_payment_id, asaas_ambiente, asaas_status, invoice_url'
      )
      .in('plano_id', lote)
      .order('vencimento', { ascending: true })
    mensalidades.push(...((data || []) as MensalidadeRow[]))
  }

  const anoIds = [...new Set(matriculas.map((m) => m.ano_letivo_id).filter(Boolean))]
  const { data: anosData } = anoIds.length
    ? await supabase
        .from('academico_anos_letivos')
        .select('id, descricao, status')
        .in('id', anoIds)
    : { data: [] }
  const anoMap = new Map<string, AnoLetivoRow>(
    ((anosData || []) as AnoLetivoRow[]).map((a) => [String(a.id), a])
  )
  const matriculaMap = new Map(matriculas.map((m) => [m.id, m]))

  const mensalidadeIds = mensalidades.filter((m) => m.situacao === 'pendente').map((m) => m.id)
  const operacoesAbertas = new Set<string>()
  for (const lote of chunks(mensalidadeIds)) {
    const { data } = await supabase
      .from('faturamento_asaas_operacoes')
      .select('mensalidade_id')
      .in('mensalidade_id', lote)
      .eq('acao', 'enviar')
      .in('situacao', ['pendente', 'processando'])
    for (const op of (data || []) as Array<{ mensalidade_id?: string | null }>) {
      if (op.mensalidade_id) operacoesAbertas.add(String(op.mensalidade_id))
    }
  }

  const responsavel = await obterResponsavelFinanceiroAtivo(alunoId)
  const responsavelValido = validarResponsavelParaCobranca(responsavel).ok
  const ambienteAtual = (() => {
    try {
      return obterConfigAsaas(effectiveSchoolId).ambiente
    } catch {
      return null
    }
  })()

  const porPlano = new Map<string, MensalidadeFinanceiraPortal[]>()
  for (const m of mensalidades) {
    const vencimento = String(m.vencimento || '').slice(0, 10)
    const derivada = derivarSituacaoMensalidade(m.situacao, vencimento)
    let estado: EstadoFaturaPortal = 'nao_aplicavel'
    let invoiceUrl: string | null = null

    if (m.situacao === 'pendente') {
      const faturaDisponivel =
        Boolean(m.invoice_url) &&
        m.asaas_status !== 'DELETED' &&
        (!m.asaas_ambiente || !ambienteAtual || m.asaas_ambiente === ambienteAtual)
      if (faturaDisponivel) {
        estado = 'disponivel'
        invoiceUrl = m.invoice_url
      } else if (operacoesAbertas.has(m.id)) {
        estado = 'preparando'
      } else if (!responsavelValido) {
        estado = 'indisponivel_cadastro'
      } else {
        estado = 'sob_demanda'
      }
    }

    const lista = porPlano.get(m.plano_id) || []
    lista.push({
      id: m.id,
      competencia: String(m.competencia || '').slice(0, 10),
      vencimento,
      valor: Number(m.valor) || 0,
      situacao: m.situacao,
      derivada,
      pagoEm: m.pago_em ? String(m.pago_em).slice(0, 10) : null,
      formaBaixa: m.forma_baixa ?? null,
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
    temPreparoEmAndamento: planos.some((p) =>
      p.mensalidades.some((m) => m.fatura.estado === 'preparando')
    ),
  }
}

export async function prepararFaturaPortal(
  responsavelId: string,
  alunoId: string,
  mensalidadeId: string,
  schoolId?: string
): Promise<{ estado: EstadoFaturaPortal; invoiceUrl: string | null }> {
  const ctx = await validarVinculoPortal(responsavelId, alunoId, schoolId)
  const effectiveSchoolId = schoolId || ctx.schoolId
  await exigirModuloVisivel(effectiveSchoolId, 'financeiro')

  if (!mensalidadeId) throw new Error('Mensalidade não informada')
  const { data: mensRaw } = await supabase
    .from('faturamento_mensalidades')
    .select('id, plano_id, competencia, vencimento, valor, situacao, asaas_payment_id, asaas_ambiente, asaas_status, invoice_url')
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
