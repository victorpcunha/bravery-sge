'use server'

import { getSupabaseAdmin } from '@/lib/auth'
import { registrarAuditoriaAgregada } from '@/lib/auditoria'
import { snapshotVazio, type SnapshotFrequencia } from '@/lib/justificativas-regras'
import { verificarTurmaFechada } from './fechamento-turma'
import { validarEscolaDaPessoa, validarPermissaoServer } from './perfis'

const supabase = getSupabaseAdmin()

const RECURSO = 'gestao-pedagogica.diario-classe.frequencia'
const MODULO_AUDITORIA = 'Diário de Classe — Justificativas'

export type JustificativaFrequenciaInput =
  | {
      tipo: 'dia'
      turmaId: string
      alunoId: string
      diaLetivo: string
      justificativaId: string
      observacao?: string | null
    }
  | {
      tipo: 'aula'
      turmaId: string
      alunoId: string
      horarioId: string
      dataAula: string
      justificativaId: string
      observacao?: string | null
    }

export type ExclusaoJustificativaInput =
  | { tipo: 'dia'; turmaId: string; alunoId: string; diaLetivo: string }
  | { tipo: 'aula'; turmaId: string; alunoId: string; horarioId: string; dataAula: string }

type LinhaFrequencia = {
  id: string
  status: 'P' | 'F' | 'FJ' | null
  justificativa_id: string | null
  justificativa_observacao: string | null
  justificativa_origem: 'professor' | 'coordenacao' | 'secretaria' | null
  justificativa_abonada: boolean | null
  justificativa_periodo_id: string | null
  snapshot_anterior: SnapshotFrequencia | null
}

async function carregarLinha(input: JustificativaFrequenciaInput | ExclusaoJustificativaInput): Promise<LinhaFrequencia> {
  const colunas =
    'id, status, justificativa_id, justificativa_observacao, justificativa_origem, justificativa_abonada, justificativa_periodo_id, snapshot_anterior'

  if (input.tipo === 'dia') {
    const { data, error } = await supabase
      .from('academico_frequencias_dia')
      .select(colunas)
      .eq('turma_id', input.turmaId)
      .eq('aluno_id', input.alunoId)
      .eq('dia_letivo', input.diaLetivo)
      .maybeSingle()

    if (error) throw error
    if (!data) throw new Error('Marque a falta justificada antes de informar a justificativa')
    return data as unknown as LinhaFrequencia
  }

  const { data, error } = await supabase
    .from('academico_frequencias_aula')
    .select(colunas)
    .eq('turma_id', input.turmaId)
    .eq('aluno_id', input.alunoId)
    .eq('horario_id', input.horarioId)
    .eq('data_aula', input.dataAula)
    .maybeSingle()

  if (error) throw error
  if (!data) throw new Error('Marque a falta justificada antes de informar a justificativa')
  return data as unknown as LinhaFrequencia
}

async function registrarAuditoria(input: {
  turmaId: string
  alunoId: string
  quando: string
  acao: 'salvar' | 'excluir'
  justificativa?: string | null
  pessoaId?: string | null
}) {
  const { data: turma } = await supabase
    .from('turmas')
    .select('school_id, nome')
    .eq('id', input.turmaId)
    .maybeSingle()

  const { data: aluno } = await supabase
    .from('people')
    .select('nome_completo')
    .eq('id', input.alunoId)
    .maybeSingle()

  await registrarAuditoriaAgregada({
    school_id: turma?.school_id || null,
    pessoa_id: input.pessoaId || null,
    modulo: MODULO_AUDITORIA,
    entidade: 'academico_frequencias_justificativa',
    entidade_id: input.turmaId,
    registro_nome: aluno?.nome_completo || turma?.nome || null,
    resumo: {
      turma: turma?.nome || null,
      turma_id: input.turmaId,
      periodo: input.quando,
      quantidade: 1,
      aluno: aluno?.nome_completo || null,
      justificativa: input.justificativa || null,
      acao: input.acao,
    },
    dados_novos: {
      aluno_id: input.alunoId,
      data: input.quando,
      justificativa: input.justificativa || null,
    },
  })
}

export async function salvarJustificativaFrequencia(
  input: JustificativaFrequenciaInput,
  pessoaId?: string | null
): Promise<{ success: true; abonada: boolean }> {
  if (pessoaId) await validarPermissaoServer(pessoaId, RECURSO, 'editar')

  if (await verificarTurmaFechada(input.turmaId)) {
    throw new Error('A turma está fechada. Não é possível registrar frequência.')
  }

  const linha = await carregarLinha(input)

  if (linha.justificativa_origem === 'coordenacao' || linha.justificativa_origem === 'secretaria') {
    throw new Error('Esta falta foi justificada pela coordenação/secretaria e não pode ser alterada')
  }
  if (linha.status !== 'FJ') {
    throw new Error('Marque a falta justificada antes de informar a justificativa')
  }

  const { data: turma, error: erroTurma } = await supabase
    .from('turmas')
    .select('school_id')
    .eq('id', input.turmaId)
    .maybeSingle()
  if (erroTurma) throw erroTurma
  if (!turma) throw new Error('Turma não encontrada')
  await validarEscolaDaPessoa(pessoaId, turma.school_id)

  const { data: justificativa, error: erroJustificativa } = await supabase
    .from('academico_justificativas_falta')
    .select('id, descricao, abona_falta, ativo, school_id')
    .eq('id', input.justificativaId)
    .maybeSingle()

  if (erroJustificativa) throw erroJustificativa
  if (!justificativa || justificativa.school_id !== turma?.school_id) {
    throw new Error('Selecione uma justificativa ativa da escola')
  }
  if (!justificativa.ativo && justificativa.id !== linha.justificativa_id) {
    throw new Error('Selecione uma justificativa ativa da escola')
  }

  const tabela = input.tipo === 'dia' ? 'academico_frequencias_dia' : 'academico_frequencias_aula'

  const { error } = await supabase
    .from(tabela)
    .update({
      justificativa_id: justificativa.id,
      justificativa_observacao: input.observacao?.trim() || null,
      justificativa_origem: 'professor',
      justificativa_abonada: justificativa.abona_falta,
      updated_by: pessoaId || null,
    })
    .eq('id', linha.id)

  if (error) throw error

  const quando = input.tipo === 'dia' ? input.diaLetivo : input.dataAula
  await registrarAuditoria({
    turmaId: input.turmaId,
    alunoId: input.alunoId,
    quando,
    acao: 'salvar',
    justificativa: justificativa.descricao,
    pessoaId,
  })

  return { success: true, abonada: !!justificativa.abona_falta }
}

export async function excluirJustificativaFrequencia(
  input: ExclusaoJustificativaInput,
  pessoaId?: string | null
): Promise<{ success: true; status: 'P' | 'F' | 'FJ' | null }> {
  if (pessoaId) await validarPermissaoServer(pessoaId, RECURSO, 'editar')

  if (await verificarTurmaFechada(input.turmaId)) {
    throw new Error('A turma está fechada. Não é possível registrar frequência.')
  }

  const { data: turma } = await supabase
    .from('turmas')
    .select('school_id')
    .eq('id', input.turmaId)
    .maybeSingle()
  if (!turma) throw new Error('Turma não encontrada')
  await validarEscolaDaPessoa(pessoaId, turma.school_id)

  const linha = await carregarLinha(input)

  if (linha.justificativa_origem === 'coordenacao' || linha.justificativa_origem === 'secretaria') {
    throw new Error('Esta falta foi justificada pela coordenação/secretaria e não pode ser alterada')
  }
  if (!linha.justificativa_id) {
    throw new Error('Não há justificativa para excluir')
  }

  const tabela = input.tipo === 'dia' ? 'academico_frequencias_dia' : 'academico_frequencias_aula'
  const snapshot = linha.snapshot_anterior
  let statusFinal: 'P' | 'F' | 'FJ' | null = 'FJ'

  if (snapshot === null) {
    // Legado sem snapshot: apenas limpa a justificativa e mantém FJ pendente.
    const { error } = await supabase
      .from(tabela)
      .update({
        justificativa_id: null,
        justificativa_observacao: null,
        justificativa_origem: null,
        justificativa_abonada: null,
        updated_by: pessoaId || null,
      })
      .eq('id', linha.id)
    if (error) throw error
  } else if (snapshotVazio(snapshot)) {
    const { error } = await supabase.from(tabela).delete().eq('id', linha.id)
    if (error) throw error
    statusFinal = null
  } else {
    const { error } = await supabase
      .from(tabela)
      .update({
        status: snapshot.status,
        justificativa_id: snapshot.justificativa_id ?? null,
        justificativa_observacao: snapshot.justificativa_observacao ?? null,
        justificativa_origem: snapshot.justificativa_origem ?? null,
        justificativa_abonada: snapshot.justificativa_abonada ?? null,
        justificativa_periodo_id: snapshot.justificativa_periodo_id ?? null,
        snapshot_anterior: null,
        updated_by: pessoaId || null,
      })
      .eq('id', linha.id)
    if (error) throw error
    statusFinal = snapshot.status
  }

  const quando = input.tipo === 'dia' ? input.diaLetivo : input.dataAula
  await registrarAuditoria({
    turmaId: input.turmaId,
    alunoId: input.alunoId,
    quando,
    acao: 'excluir',
    pessoaId,
  })

  return { success: true, status: statusFinal }
}
