// Sincronização entre o responsável financeiro do aluno e os planos/cobranças.
// Módulo neutro (sem 'use server'): consumido por server actions de Usuários e Faturamento.

import { getSupabaseAdmin } from '@/lib/auth'
import { registrarAuditoria } from '@/lib/auditoria'
import { enfileirarOperacaoAsaas, executarOperacaoAsaas } from '@/lib/asaas-integracao'
import { enfileirarCobrancasAutomaticasDoAluno } from '@/lib/asaas-fila'
import { obterConfigAsaas } from '@/lib/asaas'
import { statusPermiteAtualizarOuCancelar } from '@/lib/asaas-status'
import { cancelarGruposAtivosDoPlano } from '@/lib/faturamento-grupos'

const supabase = getSupabaseAdmin()

export type DadosSyncResponsavelFinanceiro = {
  alunoId: string
  planos: any[]
  alunoNome: string | null
}

export type SincronizacaoResponsavelFinanceiro = {
  auditar: () => Promise<void>
}

export type CobrancaAsaasPendente = {
  id: string
  plano_id: string
  school_id?: string | null
  asaas_payment_id?: string | null
  asaas_status?: string | null
  asaas_ambiente?: string | null
}

export async function cancelarCobrancasAsaasPendentes(
  pendentes: CobrancaAsaasPendente[],
  motivo: 'troca_responsavel_financeiro' | 'remocao_responsavel_financeiro',
  pessoaId?: string | null,
  alunoNome?: string | null
): Promise<void> {
  for (const m of pendentes) {
    if (!m.asaas_payment_id || !m.plano_id || !m.school_id) continue
    if (!statusPermiteAtualizarOuCancelar(m.asaas_status)) continue
    let ambiente: 'sandbox' | 'producao' = m.asaas_ambiente === 'producao' ? 'producao' : 'sandbox'
    if (!m.asaas_ambiente) {
      try {
        ambiente = obterConfigAsaas(m.school_id).ambiente
      } catch {
        continue
      }
    }
    try {
      const operacao = await enfileirarOperacaoAsaas({
        schoolId: m.school_id,
        mensalidadeId: m.id,
        planoId: m.plano_id,
        ambiente,
        acao: 'cancelar',
        payload: {
          mensalidade_id: m.id,
          plano_id: m.plano_id,
          asaas_payment_id: m.asaas_payment_id,
          aluno_nome: alunoNome || null,
          motivo,
        },
      })
      if (operacao.situacao !== 'concluida') {
        await executarOperacaoAsaas(operacao, pessoaId || null)
      }
    } catch {
      // Falha ao enfileirar/executar é registrada como erro de sincronização quando possível.
    }
  }
}

/**
 * Carrega em uma única consulta (com joins embutidos) as matrículas ativas do aluno,
 * seus planos ativos e as mensalidades de cada plano.
 */
export async function carregarDadosSyncResponsavelFinanceiro(
  alunoId: string,
  nomeAlunoConhecido?: string | null
): Promise<DadosSyncResponsavelFinanceiro> {
  const alunoPromise = nomeAlunoConhecido !== undefined
    ? Promise.resolve({ data: { nome_completo: nomeAlunoConhecido }, error: null })
    : supabase
        .from('people')
        .select('nome_completo')
        .eq('id', alunoId)
        .maybeSingle()

  const [{ data: aluno }, { data: matriculas }] = await Promise.all([
    alunoPromise,
    supabase
      .from('academico_matriculas')
      .select('id, planos:faturamento_planos(*, mensalidades:faturamento_mensalidades(id, plano_id, situacao, asaas_payment_id, asaas_status, asaas_ambiente, competencia))')
      .eq('aluno_id', alunoId),
  ])

  const planos: any[] = []
  for (const mat of ((matriculas || []) as any[])) {
    const lista = Array.isArray(mat.planos) ? mat.planos : mat.planos ? [mat.planos] : []
    for (const plano of lista) {
      if (!plano || plano.situacao !== 'ativo') continue
      planos.push(plano)
    }
  }

  return {
    alunoId,
    planos,
    alunoNome: (aluno as { nome_completo?: string | null } | null)?.nome_completo ?? null,
  }
}

/**
 * Atualiza os planos ativos para o novo responsável e processa cancelamentos externos
 * pendentes. As auditorias são devolvidas em `auditar()` para poderem rodar em paralelo
 * com a auditoria do vínculo chamadora.
 */
export async function aplicarSincronizacaoResponsavelFinanceiro(
  dados: DadosSyncResponsavelFinanceiro,
  novoResponsavelId: string | null,
  pessoaId?: string | null
): Promise<SincronizacaoResponsavelFinanceiro> {
  const { planos, alunoNome } = dados
  const auditorias: {
    planoId: string
    schoolId: string | null
    registroNome: string | null
    dadosAnteriores: Record<string, unknown>
    dadosNovos: Record<string, unknown>
  }[] = []

  const removerMensalidades = (plano: any) => {
    const copia = { ...plano }
    delete copia.mensalidades
    return copia
  }

  const planosParaAtualizar = planos.filter(
    (p) => (p.responsavel_id || null) !== (novoResponsavelId || null)
  )

  if (planosParaAtualizar.length > 0) {
    const { data: atualizados, error: erroAtualizacao } = await supabase
      .from('faturamento_planos')
      .update({ responsavel_id: novoResponsavelId || null })
      .in('id', planosParaAtualizar.map((p) => p.id))
      .select('*')

    if (!erroAtualizacao && atualizados) {
      const atualizadosPorId = new Map<string, any>(
        (atualizados as any[]).map((row) => [String(row.id), row])
      )
      for (const plano of planosParaAtualizar) {
        const atualizado = atualizadosPorId.get(String(plano.id))
        const anterior = removerMensalidades(plano)
        const novo = atualizado
          ? removerMensalidades(atualizado)
          : { ...anterior, responsavel_id: novoResponsavelId || null }
        plano.responsavel_id = novoResponsavelId || null
        auditorias.push({
          planoId: plano.id,
          schoolId: plano.school_id || null,
          registroNome: alunoNome || null,
          dadosAnteriores: anterior,
          dadosNovos: novo,
        })
      }
    } else {
      // Fallback individual se o lote falhar.
      for (const plano of planosParaAtualizar) {
        const anterior = removerMensalidades(plano)
        const { data: atualizado, error } = await supabase
          .from('faturamento_planos')
          .update({ responsavel_id: novoResponsavelId || null })
          .eq('id', plano.id)
          .select('*')
          .single()
        if (error || !atualizado) continue
        plano.responsavel_id = novoResponsavelId || null
        auditorias.push({
          planoId: plano.id,
          schoolId: plano.school_id || null,
          registroNome: alunoNome || null,
          dadosAnteriores: anterior,
          dadosNovos: removerMensalidades(atualizado),
        })
      }
    }
  }

  // Cancela cobranças antecipadas consolidadas pendentes (o bloco volta a mensalidades
  // individuais, que serão reenviadas ao novo responsável ou bloqueadas quando removido).
  for (const plano of planos) {
    if (!plano?.id) continue
    await cancelarGruposAtivosDoPlano(
      String(plano.id),
      novoResponsavelId ? 'troca_responsavel_financeiro' : 'remocao_responsavel_financeiro',
      pessoaId || null
    ).catch(() => undefined)
  }

  // Cancela cobranças externas pendentes para reenvio ao novo responsável (ou bloqueio quando removido).
  const mensalidadesPendentes: CobrancaAsaasPendente[] = []
  for (const plano of planos) {
    const lista = Array.isArray(plano.mensalidades)
      ? plano.mensalidades
      : plano.mensalidades
        ? [plano.mensalidades]
        : []
    for (const m of lista) {
      if (!m || m.situacao !== 'pendente' || !m.asaas_payment_id) continue
      mensalidadesPendentes.push({
        id: m.id,
        plano_id: m.plano_id || plano.id,
        school_id: plano.school_id || null,
        asaas_payment_id: m.asaas_payment_id,
        asaas_status: m.asaas_status || null,
        asaas_ambiente: m.asaas_ambiente || null,
      })
    }
  }

  await cancelarCobrancasAsaasPendentes(
    mensalidadesPendentes,
    novoResponsavelId ? 'troca_responsavel_financeiro' : 'remocao_responsavel_financeiro',
    pessoaId || null,
    alunoNome || null
  )

  if (novoResponsavelId && dados.alunoId) {
    try {
      await enfileirarCobrancasAutomaticasDoAluno(dados.alunoId, {
        origemAuditoria: 'troca_responsavel_financeiro',
      })
    } catch {
      // A emissão externa é retomada pela varredura/cron.
    }
  }

  return {
    auditar: async () => {
      await Promise.all(auditorias.map((a) => registrarAuditoria({
        school_id: a.schoolId,
        pessoa_id: pessoaId || null,
        modulo: 'Faturamento',
        entidade: 'faturamento_planos',
        entidade_id: a.planoId,
        registro_nome: a.registroNome,
        acao: 'editar',
        dados_anteriores: a.dadosAnteriores,
        dados_novos: a.dadosNovos,
      })))
    },
  }
}

export async function sincronizarResponsavelFinanceiroDoAluno(
  alunoId: string,
  novoResponsavelId: string | null,
  pessoaId?: string | null,
  nomeAluno?: string | null
): Promise<SincronizacaoResponsavelFinanceiro> {
  const dados = await carregarDadosSyncResponsavelFinanceiro(alunoId, nomeAluno)
  return aplicarSincronizacaoResponsavelFinanceiro(dados, novoResponsavelId, pessoaId)
}
