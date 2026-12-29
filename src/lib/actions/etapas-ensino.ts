'use server'

import { exigirSessaoInterna } from '@/lib/sessoes/sessao-interna'

import { getSupabaseAdmin } from '@/lib/auth'
import { registrarAuditoria } from '@/lib/auditoria'

const supabase = getSupabaseAdmin()

const MODULO_ETAPAS = 'Estrutura Acadêmica — Etapas'

async function registrarEtapa(
  acao: 'criar' | 'editar' | 'excluir',
  entidade: string,
  entidade_id: string,
  pessoaId: string | null | undefined,
  school_id: string | null | undefined,
  registro_nome?: string | null,
  dados_anteriores?: Record<string, unknown> | null,
  dados_novos?: Record<string, unknown> | null
) {
  await registrarAuditoria({
    school_id,
    pessoa_id: pessoaId || null,
    modulo: MODULO_ETAPAS,
    entidade,
    entidade_id,
    registro_nome: registro_nome || null,
    acao,
    dados_anteriores: dados_anteriores || null,
    dados_novos: dados_novos || null,
  })
}

export type EtapaEnsino = {
  id: string
  school_id: string
  etapa_codigo: number
  etapa_nome: string
  etapa_tipo: string
  ativa: boolean
  ano_letivo_id: string | null
  created_at?: string
  updated_at?: string
}

export type Subetapa = {
  id: string
  etapa_ensino_id: string
  nome: string
  created_at: string
}

export async function getEtapasEnsino(schoolId: string | null, anoLetivoId?: string | null, skipDedup?: boolean) {
  await exigirSessaoInterna({ tocarPresenca: false })
  let query = supabase
    .from('academico_etapas_ensino')
    .select('*')
    .eq('ativa', true)
    .order('etapa_codigo')

  if (schoolId) query = query.eq('school_id', schoolId)
  if (anoLetivoId) query = query.eq('ano_letivo_id', anoLetivoId)

  const { data, error } = await query

  if (error) throw error

  // Deduplicar por etapa_codigo quando não filtrado por ano letivo.
  // Critério determinístico: registro do ano letivo ativo primeiro,
  // depois registro vinculado a algum ano letivo, depois o mais recente.
  if (!anoLetivoId && !skipDedup) {
    let anoAtivoId: string | null = null
    if (schoolId) {
      const { data: anoAtivo } = await supabase
        .from('academico_anos_letivos')
        .select('id')
        .eq('school_id', schoolId)
        .eq('status', 'ativo')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      anoAtivoId = anoAtivo?.id ?? null
    }

    const ordenadas = [...((data ?? []) as EtapaEnsino[])].sort((a, b) => {
      if (a.etapa_codigo !== b.etapa_codigo) return a.etapa_codigo - b.etapa_codigo
      const score = (e: EtapaEnsino) => {
        if (e.ano_letivo_id && e.ano_letivo_id === anoAtivoId) return 0
        if (e.ano_letivo_id) return 1
        return 2
      }
      const diff = score(a) - score(b)
      if (diff !== 0) return diff
      const updatedA = a.updated_at || a.created_at || ''
      const updatedB = b.updated_at || b.created_at || ''
      return String(updatedB).localeCompare(String(updatedA))
    })

    const seen = new Set<number>()
    return ordenadas.filter(e => {
      if (seen.has(e.etapa_codigo)) return false
      seen.add(e.etapa_codigo)
      return true
    })
  }

  return (data ?? []) as EtapaEnsino[]
}

function nomeEtapaCanonico(etapaCodigo: number, etapaNome: string): string {
  if (etapaCodigo === 25) return '1ª Série'
  if (etapaCodigo === 26) return '2ª Série'
  if (etapaCodigo === 27) return '3ª Série'
  return etapaNome
}

export async function getSubetapas(etapaEnsinoId: string) {
  await exigirSessaoInterna({ tocarPresenca: false })
  const { data, error } = await supabase
    .from('academico_subetapas')
    .select('*')
    .eq('etapa_ensino_id', etapaEnsinoId)
    .order('nome')

  if (error) throw error
  return (data ?? []) as Subetapa[]
}

export async function getTodasEtapasEnsino(schoolId: string, anoLetivoId?: string | null) {
  await exigirSessaoInterna({ tocarPresenca: false })
  let query = supabase
    .from('academico_etapas_ensino')
    .select('*')
    .eq('school_id', schoolId)
    .order('etapa_codigo')

  if (anoLetivoId) query = query.eq('ano_letivo_id', anoLetivoId)

  const { data, error } = await query

  if (error) throw error
  return (data ?? []) as EtapaEnsino[]
}

export async function upsertEtapaEnsino(schoolId: string, anoLetivoId: string, etapaCodigo: number, etapaNome: string, etapaTipo: string, ativa: boolean, pessoaId?: string | null) {
  await exigirSessaoInterna({ tocarPresenca: false })
  const { data: existing } = await supabase
    .from('academico_etapas_ensino')
    .select('id')
    .eq('school_id', schoolId)
    .eq('ano_letivo_id', anoLetivoId)
    .eq('etapa_codigo', etapaCodigo)
    .maybeSingle()

  if (existing) {
    const { data: anterior } = await supabase
      .from('academico_etapas_ensino')
      .select('*')
      .eq('id', existing.id)
      .maybeSingle()

    const { error } = await supabase
      .from('academico_etapas_ensino')
      .update({ ativa })
      .eq('id', existing.id)
    if (error) throw error

    const { data: final } = await supabase
      .from('academico_etapas_ensino')
      .select('*')
      .eq('id', existing.id)
      .maybeSingle()

    await registrarEtapa('editar', 'academico_etapas_ensino', existing.id, pessoaId, schoolId, etapaNome, anterior, final)
    return existing.id
  } else {
    const { data, error } = await supabase
      .from('academico_etapas_ensino')
      .insert({ school_id: schoolId, ano_letivo_id: anoLetivoId, etapa_codigo: etapaCodigo, etapa_nome: nomeEtapaCanonico(etapaCodigo, etapaNome), etapa_tipo: etapaTipo, ativa })
      .select('id')
      .single()
    if (error) throw error

    const { data: criado } = await supabase
      .from('academico_etapas_ensino')
      .select('*')
      .eq('id', data.id)
      .maybeSingle()
    await registrarEtapa('criar', 'academico_etapas_ensino', data.id, pessoaId, schoolId, etapaNome, null, criado)
    return data.id
  }
}

export async function criarSubetapa(etapaEnsinoId: string, nome: string, pessoaId?: string | null) {
  await exigirSessaoInterna({ tocarPresenca: false })
  const { data: etapa } = await supabase
    .from('academico_etapas_ensino')
    .select('school_id')
    .eq('id', etapaEnsinoId)
    .maybeSingle()

  const { data, error } = await supabase
    .from('academico_subetapas')
    .insert({ etapa_ensino_id: etapaEnsinoId, nome })
    .select('id, nome, etapa_ensino_id, created_at')
    .single()
  if (error) throw error

  await registrarEtapa('criar', 'academico_subetapas', data.id, pessoaId, etapa?.school_id, nome, null, data)
  return data as Subetapa
}

export async function atualizarSubetapa(id: string, nome: string, pessoaId?: string | null) {
  await exigirSessaoInterna({ tocarPresenca: false })
  const { data: anterior } = await supabase
    .from('academico_subetapas')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  const { error } = await supabase
    .from('academico_subetapas')
    .update({ nome })
    .eq('id', id)
  if (error) throw error

  const { data: final } = await supabase
    .from('academico_subetapas')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  const { data: etapa } = await supabase
    .from('academico_etapas_ensino')
    .select('school_id')
    .eq('id', anterior?.etapa_ensino_id)
    .maybeSingle()

  await registrarEtapa('editar', 'academico_subetapas', id, pessoaId, etapa?.school_id, nome, anterior, final)
}

export async function removerSubetapa(id: string, pessoaId?: string | null) {
  await exigirSessaoInterna({ tocarPresenca: false })
  const { data: anterior } = await supabase
    .from('academico_subetapas')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  const { error } = await supabase
    .from('academico_subetapas')
    .delete()
    .eq('id', id)
  if (error) throw error

  if (anterior) {
    const { data: etapa } = await supabase
      .from('academico_etapas_ensino')
      .select('school_id')
      .eq('id', anterior.etapa_ensino_id)
      .maybeSingle()

    await registrarEtapa('excluir', 'academico_subetapas', id, pessoaId, etapa?.school_id, anterior.nome, anterior, null)
  }
}
