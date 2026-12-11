'use server'

import { getSupabaseAdmin } from '@/lib/auth'
import { registrarAuditoria } from '@/lib/auditoria'
import { validarEscolaDaPessoa, validarPermissao, validarPermissaoEstrita, validarPermissaoServer } from './perfis'

const supabase = getSupabaseAdmin()

const RECURSO = 'configuracoes.justificativas-falta'
const RECURSOS_LEITURA = [
  'configuracoes.justificativas-falta',
  'gestao-pedagogica.diario-classe.frequencia',
  'gestao-academica.faltas-justificadas',
]
const MODULO_AUDITORIA = 'Configurações — Justificativas de Falta'

export type JustificativaFalta = {
  id: string
  school_id: string
  descricao: string
  abona_falta: boolean
  ativo: boolean
  created_at: string
  updated_at: string
}

export type FiltrosJustificativas = {
  tipo?: 'todas' | 'abonadas' | 'nao_abonadas'
  situacao?: 'todas' | 'ativas' | 'inativas'
}

export type JustificativaAtiva = {
  id: string
  descricao: string
  abona_falta: boolean
}

export type JustificativaInput = {
  schoolId: string
  descricao: string
  abona_falta: boolean
  ativo?: boolean
}

export type JustificativaUpdateInput = {
  id: string
  descricao: string
  abona_falta: boolean
  ativo: boolean
}

async function validarLeituraLancamentos(pessoaId?: string | null) {
  if (!pessoaId) return
  for (const recurso of RECURSOS_LEITURA) {
    if (await validarPermissao(pessoaId, recurso, 'visualizar')) return
  }
  throw new Error('Acesso negado: permissão insuficiente')
}

function validarDescricao(descricao: string | null | undefined): string {
  const valor = (descricao || '').trim()
  if (!valor) throw new Error('Informe a descrição da justificativa')
  if (valor.length > 500) throw new Error('A descrição deve ter no máximo 500 caracteres')
  return valor
}

async function buscarJustificativa(id: string): Promise<JustificativaFalta> {
  const { data, error } = await supabase
    .from('academico_justificativas_falta')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (error) throw error
  if (!data) throw new Error('Justificativa não encontrada')
  return data as JustificativaFalta
}

async function validarEscopoDaJustificativa(justificativa: JustificativaFalta, pessoaId?: string | null) {
  if (!pessoaId) return

  const { data: pessoa } = await supabase
    .from('people')
    .select('school_id, is_super_admin')
    .eq('id', pessoaId)
    .maybeSingle()

  if (!pessoa) return
  if (pessoa.is_super_admin) return
  if (pessoa.school_id !== justificativa.school_id) {
    throw new Error('Justificativa não encontrada')
  }
}

export async function listarJustificativasAtivas(
  schoolId: string,
  pessoaId?: string | null
): Promise<JustificativaAtiva[]> {
  await validarLeituraLancamentos(pessoaId)
  if (!schoolId) return []

  const { data, error } = await supabase
    .from('academico_justificativas_falta')
    .select('id, descricao, abona_falta')
    .eq('school_id', schoolId)
    .eq('ativo', true)
    .order('descricao')

  if (error) throw error
  return (data || []) as JustificativaAtiva[]
}

export async function listarJustificativasFalta(
  schoolId: string | null,
  filtros: FiltrosJustificativas = {},
  pessoaId?: string | null
): Promise<JustificativaFalta[]> {
  if (pessoaId) {
    await validarPermissaoServer(pessoaId, RECURSO, 'visualizar')
  }
  if (!schoolId) throw new Error('Escola não informada')
  await validarEscolaDaPessoa(pessoaId, schoolId)

  const { data, error } = await supabase
    .from('academico_justificativas_falta')
    .select('*')
    .eq('school_id', schoolId)
    .order('descricao')

  if (error) throw error

  const tipo = filtros.tipo || 'todas'
  const situacao = filtros.situacao || 'todas'

  return ((data || []) as JustificativaFalta[]).filter(j => {
    if (tipo === 'abonadas' && !j.abona_falta) return false
    if (tipo === 'nao_abonadas' && j.abona_falta) return false
    if (situacao === 'ativas' && !j.ativo) return false
    if (situacao === 'inativas' && j.ativo) return false
    return true
  })
}

export async function criarJustificativaFalta(
  input: JustificativaInput,
  pessoaId?: string | null
): Promise<JustificativaFalta> {
  await validarPermissaoEstrita(pessoaId || '', RECURSO, 'criar')

  if (!input.schoolId) throw new Error('Escola não informada')
  await validarEscolaDaPessoa(pessoaId, input.schoolId)
  const descricao = validarDescricao(input.descricao)

  const { data, error } = await supabase
    .from('academico_justificativas_falta')
    .insert({
      school_id: input.schoolId,
      descricao,
      abona_falta: !!input.abona_falta,
      ativo: input.ativo ?? true,
      created_by: pessoaId || null,
      updated_by: pessoaId || null,
    })
    .select()
    .single()

  if (error) throw error

  await registrarAuditoria({
    school_id: input.schoolId,
    pessoa_id: pessoaId || null,
    modulo: MODULO_AUDITORIA,
    entidade: 'academico_justificativas_falta',
    entidade_id: data.id,
    registro_nome: descricao,
    acao: 'criar',
    dados_novos: data as Record<string, unknown>,
  })

  return data as JustificativaFalta
}

export async function atualizarJustificativaFalta(
  input: JustificativaUpdateInput,
  pessoaId?: string | null
): Promise<JustificativaFalta> {
  await validarPermissaoEstrita(pessoaId || '', RECURSO, 'editar')

  const anterior = await buscarJustificativa(input.id)
  await validarEscopoDaJustificativa(anterior, pessoaId)

  const descricao = validarDescricao(input.descricao)

  const { data, error } = await supabase
    .from('academico_justificativas_falta')
    .update({
      descricao,
      abona_falta: !!input.abona_falta,
      ativo: !!input.ativo,
      updated_by: pessoaId || null,
    })
    .eq('id', input.id)
    .select()
    .single()

  if (error) throw error

  await registrarAuditoria({
    school_id: anterior.school_id,
    pessoa_id: pessoaId || null,
    modulo: MODULO_AUDITORIA,
    entidade: 'academico_justificativas_falta',
    entidade_id: input.id,
    registro_nome: descricao,
    acao: 'editar',
    dados_anteriores: anterior as unknown as Record<string, unknown>,
    dados_novos: data as Record<string, unknown>,
  })

  return data as JustificativaFalta
}

export async function inativarJustificativaFalta(
  id: string,
  pessoaId?: string | null
): Promise<{ success: true }> {
  await validarPermissaoEstrita(pessoaId || '', RECURSO, 'editar')

  const anterior = await buscarJustificativa(id)
  await validarEscopoDaJustificativa(anterior, pessoaId)

  const { data, error } = await supabase
    .from('academico_justificativas_falta')
    .update({ ativo: false, updated_by: pessoaId || null })
    .eq('id', id)
    .select()
    .single()

  if (error) throw error

  await registrarAuditoria({
    school_id: anterior.school_id,
    pessoa_id: pessoaId || null,
    modulo: MODULO_AUDITORIA,
    entidade: 'academico_justificativas_falta',
    entidade_id: id,
    registro_nome: anterior.descricao,
    acao: 'editar',
    dados_anteriores: anterior as unknown as Record<string, unknown>,
    dados_novos: data as Record<string, unknown>,
  })

  return { success: true }
}

export async function reativarJustificativaFalta(
  id: string,
  pessoaId?: string | null
): Promise<{ success: true }> {
  await validarPermissaoEstrita(pessoaId || '', RECURSO, 'editar')

  const anterior = await buscarJustificativa(id)
  await validarEscopoDaJustificativa(anterior, pessoaId)

  const { data, error } = await supabase
    .from('academico_justificativas_falta')
    .update({ ativo: true, updated_by: pessoaId || null })
    .eq('id', id)
    .select()
    .single()

  if (error) throw error

  await registrarAuditoria({
    school_id: anterior.school_id,
    pessoa_id: pessoaId || null,
    modulo: MODULO_AUDITORIA,
    entidade: 'academico_justificativas_falta',
    entidade_id: id,
    registro_nome: anterior.descricao,
    acao: 'editar',
    dados_anteriores: anterior as unknown as Record<string, unknown>,
    dados_novos: data as Record<string, unknown>,
  })

  return { success: true }
}
