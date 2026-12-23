// Operações server-only de cobrança antecipada consolidada (spec 057).
// Módulo neutro (sem 'use server'): reutilizado por Server Actions de faturamento,
// pessoas e matrículas, sem exigir a permissão específica de desconto em fluxos
// internos (baixa manual, isenção, exclusão de plano, troca de responsável etc.).

import { getSupabaseAdmin } from '@/lib/auth'
import { registrarAuditoria } from '@/lib/auditoria'
import { obterConfigAsaas } from '@/lib/asaas'
import { enfileirarOperacaoAsaas, executarOperacaoAsaas } from '@/lib/asaas-integracao'
import { statusPermiteAtualizarOuCancelar } from '@/lib/asaas-status'

const supabase = getSupabaseAdmin()

const SITUACOES_GRUPO_ATIVO = ['pendente', 'preparando', 'enviada', 'erro'] as const

function agoraISO(): string {
  return new Date().toISOString()
}

function mensagemErro(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message
  return fallback
}

type GrupoRow = {
  id: string
  school_id: string
  plano_id: string
  situacao: string
  asaas_payment_id: string | null
  asaas_status: string | null
  valor_final: number | string
  desconto_valor: number | string | null
  competencia_inicial: string
  competencia_final: string
  vencimento: string
}

async function carregarGrupo(id: string): Promise<GrupoRow | null> {
  const { data } = await supabase
    .from('faturamento_cobrancas_antecipadas')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  return (data as GrupoRow | null) || null
}

async function nomeAlunoDoGrupo(grupo: GrupoRow): Promise<string | null> {
  const { data: plano } = await supabase
    .from('faturamento_planos')
    .select('matricula_id')
    .eq('id', grupo.plano_id)
    .maybeSingle()
  if (!plano?.matricula_id) return null
  const { data: mat } = await supabase
    .from('academico_matriculas')
    .select('aluno:aluno_id(nome_completo)')
    .eq('id', plano.matricula_id)
    .maybeSingle()
  return (mat as { aluno?: { nome_completo?: string } } | null)?.aluno?.nome_completo || null
}

export async function cancelarCobrancaAntecipadaInterna(input: {
  id: string
  motivo: string
  pessoaId?: string | null
  asaasPaymentIdManual?: string | null
}): Promise<{ ok: boolean; estado: 'cancelada'; mensalidades_desvinculadas: number }> {
  const grupo = await carregarGrupo(input.id)
  if (!grupo) throw new Error('Cobrança antecipada não encontrada')
  if (grupo.situacao === 'paga') {
    throw new Error('Cobrança antecipada paga não pode ser cancelada')
  }
  if (grupo.situacao === 'cancelada') {
    const { data: vinculadas } = await supabase
      .from('faturamento_mensalidades')
      .update({ cobranca_antecipada_id: null })
      .eq('cobranca_antecipada_id', input.id)
      .select('id')
    return {
      ok: true,
      estado: 'cancelada',
      mensalidades_desvinculadas: Array.isArray(vinculadas) ? vinculadas.length : 0,
    }
  }

  const schoolId = String(grupo.school_id)
  const paymentId = grupo.asaas_payment_id
    ? String(grupo.asaas_payment_id)
    : input.asaasPaymentIdManual || null
  const status = (grupo.asaas_status as string | null) || null

  if (paymentId && statusPermiteAtualizarOuCancelar(status) && status !== 'DELETED') {
    let ambiente: 'sandbox' | 'producao' | null = null
    try {
      ambiente = obterConfigAsaas(schoolId).ambiente
    } catch {
      ambiente = null
    }
    if (!ambiente) {
      throw new Error('Integração Asaas não configurada para cancelar a cobrança antecipada')
    }
    try {
      const operacao = await enfileirarOperacaoAsaas({
        schoolId,
        planoId: String(grupo.plano_id),
        cobrancaAntecipadaId: input.id,
        prioridade: 0,
        vencimento: String(grupo.vencimento || '').slice(0, 10),
        ambiente,
        acao: 'cancelar_antecipada',
        payload: {
          cobranca_antecipada_id: input.id,
          plano_id: String(grupo.plano_id),
          asaas_payment_id: paymentId,
          motivo: input.motivo,
        },
      })
      const resultado = await executarOperacaoAsaas(operacao, input.pessoaId || null)
      if (!resultado.ok) {
        throw new Error(
          `Não foi possível cancelar a cobrança antecipada no Asaas: ${
            resultado.motivo || 'falha no provedor'
          }`
        )
      }
    } catch (e) {
      if (e instanceof Error && /Não foi possível cancelar/.test(e.message)) throw e
      throw new Error(
        `Não foi possível cancelar a cobrança antecipada no Asaas: ${mensagemErro(
          e,
          'falha no provedor'
        )}`
      )
    }
  }

  const agora = agoraISO()
  await supabase
    .from('faturamento_cobrancas_antecipadas')
    .update({
      situacao: 'cancelada',
      asaas_status: paymentId ? 'DELETED' : grupo.asaas_status || null,
      erro: null,
      updated_at: agora,
    })
    .eq('id', input.id)

  const { data: desvinculadas } = await supabase
    .from('faturamento_mensalidades')
    .update({ cobranca_antecipada_id: null })
    .eq('cobranca_antecipada_id', input.id)
    .select('id')

  const alunoNome = await nomeAlunoDoGrupo(grupo)
  try {
    await registrarAuditoria({
      school_id: schoolId,
      pessoa_id: input.pessoaId || null,
      modulo: 'Faturamento',
      entidade: 'faturamento_cobrancas_antecipadas',
      entidade_id: input.id,
      registro_nome: alunoNome,
      acao: 'excluir',
      dados_novos: {
        operacao: 'cobranca_antecipada_cancelada',
        motivo: input.motivo,
        valor_final: Number(grupo.valor_final) || 0,
        desconto_valor: Number(grupo.desconto_valor) || 0,
        competencia_inicial: grupo.competencia_inicial,
        competencia_final: grupo.competencia_final,
        mensalidades_desvinculadas: Array.isArray(desvinculadas) ? desvinculadas.length : 0,
        asaas_payment_id: paymentId,
      },
    })
  } catch {
    // Auditoria best-effort
  }

  return {
    ok: true,
    estado: 'cancelada',
    mensalidades_desvinculadas: Array.isArray(desvinculadas) ? desvinculadas.length : 0,
  }
}

export async function listarGruposAtivosDoPlano(planoId: string): Promise<string[]> {
  if (!planoId) return []
  const { data } = await supabase
    .from('faturamento_cobrancas_antecipadas')
    .select('id')
    .eq('plano_id', planoId)
    .in('situacao', [...SITUACOES_GRUPO_ATIVO])
  return ((data || []) as Array<{ id: string }>).map((g) => String(g.id))
}

export async function cancelarGruposAtivosDoPlano(
  planoId: string,
  motivo: string,
  pessoaId?: string | null
): Promise<number> {
  const ids = await listarGruposAtivosDoPlano(planoId)
  let cancelados = 0
  for (const id of ids) {
    const grupo = await carregarGrupo(id)
    if (!grupo) continue
    if (grupo.situacao === 'paga') continue
    await cancelarCobrancaAntecipadaInterna({ id, motivo, pessoaId })
    cancelados++
  }
  return cancelados
}

export async function cancelarGruposAtivosDoAluno(
  alunoId: string,
  motivo: string,
  pessoaId?: string | null
): Promise<number> {
  if (!alunoId) return 0
  const { data: matriculas } = await supabase
    .from('academico_matriculas')
    .select('id')
    .eq('aluno_id', alunoId)
  const matriculaIds = ((matriculas || []) as Array<{ id: string }>).map((m) => m.id)
  if (matriculaIds.length === 0) return 0
  const { data: planos } = await supabase
    .from('faturamento_planos')
    .select('id')
    .in('matricula_id', matriculaIds)
  let cancelados = 0
  for (const p of (planos || []) as Array<{ id: string }>) {
    cancelados += await cancelarGruposAtivosDoPlano(p.id, motivo, pessoaId)
  }
  return cancelados
}

export async function cancelarGruposAtivosDasMensalidades(
  mensalidadeIds: string[],
  motivo: string,
  pessoaId?: string | null
): Promise<number> {
  const ids = [...new Set((mensalidadeIds || []).filter(Boolean))]
  if (ids.length === 0) return 0
  const grupoIds = new Set<string>()
  for (let i = 0; i < ids.length; i += 200) {
    const lote = ids.slice(i, i + 200)
    const { data } = await supabase
      .from('faturamento_mensalidades')
      .select('cobranca_antecipada_id')
      .in('id', lote)
      .not('cobranca_antecipada_id', 'is', null)
    for (const m of (data || []) as Array<{ cobranca_antecipada_id?: string | null }>) {
      if (m.cobranca_antecipada_id) grupoIds.add(String(m.cobranca_antecipada_id))
    }
  }
  let cancelados = 0
  for (const grupoId of grupoIds) {
    const grupo = await carregarGrupo(grupoId)
    if (!grupo) continue
    if (grupo.situacao === 'paga') continue
    if (!(SITUACOES_GRUPO_ATIVO as readonly string[]).includes(String(grupo.situacao))) continue
    await cancelarCobrancaAntecipadaInterna({ id: grupoId, motivo, pessoaId })
    cancelados++
  }
  return cancelados
}
