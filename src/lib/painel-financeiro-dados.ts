// Leitura bruta do financeiro por matrícula do Painel do Aluno (spec 059).
// Módulo neutro: sem 'use server' e sem validação de permissão — o chamador
// (Server Action) é responsável por validar sessão, permissões e escopo.

import { getSupabaseAdmin } from '@/lib/auth'
import { calcularResumoMensalidades, derivarSituacaoMensalidade } from '@/lib/faturamento-calculo'
import type {
  FinanceiroMatriculaPainel,
  MensalidadePainel,
  SituacaoMensalidade,
} from '@/lib/faturamento-tipos'
import { obterResponsavelFinanceiroAtivo } from '@/lib/asaas-integracao'

const supabase = getSupabaseAdmin()

type MatriculaRow = {
  id: string
  aluno_id: string
  school_id: string
  turma_id: string
  ano_letivo_id: string
  turma: { nome?: string | null; etapa_ensino_id?: string | null } | null
  ano: { descricao?: string | null } | null
}

type PlanoRow = {
  id: string
  matricula_id: string
  responsavel_id: string | null
  valor_mensalidade: number | string | null
  config_origem_id: string | null
  situacao: string | null
}

type MensalidadeRow = {
  id: string
  competencia: string
  numero_parcela: number | null
  valor: number | string | null
  valor_original: number | string | null
  desconto_valor: number | string | null
  desconto_percentual: number | string | null
  vencimento: string
  situacao: SituacaoMensalidade
  pago_em: string | null
  forma_baixa: string | null
  cobranca_antecipada_id: string | null
}

export type FinanceiroMatriculaCarregado = {
  schoolId: string
  dados: FinanceiroMatriculaPainel
}

export async function carregarFinanceiroMatriculaRaw(
  matriculaId: string
): Promise<FinanceiroMatriculaCarregado | null> {
  if (!matriculaId) return null

  const { data: matRaw, error: errMat } = await supabase
    .from('academico_matriculas')
    .select(
      'id, aluno_id, school_id, turma_id, ano_letivo_id, turma:turma_id(nome, etapa_ensino_id), ano:ano_letivo_id(descricao)'
    )
    .eq('id', matriculaId)
    .maybeSingle()

  if (errMat) throw errMat
  const mat = matRaw as MatriculaRow | null
  if (!mat) return null

  const [etapaRes, planoRes] = await Promise.all([
    mat.turma?.etapa_ensino_id
      ? supabase
          .from('academico_etapas_ensino')
          .select('nome')
          .eq('id', mat.turma.etapa_ensino_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from('faturamento_planos')
      .select('id, matricula_id, responsavel_id, valor_mensalidade, config_origem_id, situacao')
      .eq('matricula_id', matriculaId)
      .maybeSingle(),
  ])

  const etapaNome: string | null = etapaRes.data?.nome || null

  if (planoRes.error) throw planoRes.error
  const plano = planoRes.data as PlanoRow | null

  const matricula = {
    id: mat.id,
    aluno_id: mat.aluno_id,
    turma_id: mat.turma_id,
    turma_nome: mat.turma?.nome || '—',
    ano_letivo_id: mat.ano_letivo_id,
    ano_letivo_descricao: mat.ano?.descricao || String(mat.ano_letivo_id).slice(0, 4),
    etapa_nome: etapaNome,
  }

  if (!plano) {
    return {
      schoolId: mat.school_id,
      dados: { matricula, plano: null, resumo: null, mensalidades: [] },
    }
  }

  const [mensRes, responsavelNome] = await Promise.all([
    supabase
      .from('faturamento_mensalidades')
      .select(
        'id, competencia, numero_parcela, valor, valor_original, desconto_valor, desconto_percentual, vencimento, situacao, pago_em, forma_baixa, cobranca_antecipada_id'
      )
      .eq('plano_id', plano.id)
      .order('vencimento', { ascending: true })
      .order('competencia', { ascending: true }),
    (async () => {
      if (plano.responsavel_id) {
        const { data: resp } = await supabase
          .from('people')
          .select('nome_completo')
          .eq('id', plano.responsavel_id)
          .maybeSingle()
        if (resp?.nome_completo) return resp.nome_completo as string
      }
      const responsavelAtivo = await obterResponsavelFinanceiroAtivo(mat.aluno_id).catch(() => null)
      return responsavelAtivo?.nome_completo || null
    })(),
  ])

  if (mensRes.error) throw mensRes.error

  const mensalidades: MensalidadePainel[] = ((mensRes.data || []) as unknown as MensalidadeRow[]).map((m) => {
    const competencia = String(m.competencia || '').slice(0, 10)
    const vencimento = String(m.vencimento || '').slice(0, 10)
    const situacao = m.situacao
    return {
      id: m.id,
      competencia,
      numero_parcela: Number(m.numero_parcela) || 0,
      vencimento,
      valor: Number(m.valor) || 0,
      valor_original:
        m.valor_original === null || m.valor_original === undefined
          ? null
          : Number(m.valor_original) || 0,
      desconto_valor: Number(m.desconto_valor) || 0,
      desconto_percentual:
        m.desconto_percentual === null || m.desconto_percentual === undefined
          ? null
          : Number(m.desconto_percentual) || null,
      situacao,
      situacao_derivada: derivarSituacaoMensalidade(situacao, vencimento),
      pago_em: m.pago_em ? String(m.pago_em).slice(0, 10) : null,
      forma_baixa: m.forma_baixa ?? null,
      cobranca_antecipada: Boolean(m.cobranca_antecipada_id),
    }
  })

  return {
    schoolId: mat.school_id,
    dados: {
      matricula,
      plano: {
        id: plano.id,
        origem: plano.config_origem_id ? 'padrao' : 'individual',
        situacao: String(plano.situacao || '').toLowerCase() === 'encerrado' ? 'encerrado' : 'ativo',
        valor_mensalidade: Number(plano.valor_mensalidade) || 0,
        responsavel_nome: responsavelNome,
      },
      resumo: calcularResumoMensalidades(mensalidades),
      mensalidades,
    },
  }
}
