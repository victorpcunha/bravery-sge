'use server'

import { getSupabaseAdmin } from '@/lib/auth'
import { registrarAuditoria } from '@/lib/auditoria'
import {
  CATALOGO_RELATORIOS,
  entidadePermitida,
  getEntidadeCatalogo,
  paraCampoPublico,
  paraEntidadePublica,
  type EntidadeCatalogo,
} from '@/lib/relatorios/catalogo'
import {
  consultarOpcoesFiltro,
  consultarPaginaExportacao,
  consultarPrevisualizacao,
} from '@/lib/relatorios/consulta-server'
import {
  type CatalogoRelatoriosResposta,
  type ConfigRelatorio,
  type EntidadePublica,
  type FiltroRelatorio,
  type OpcaoFiltro,
  type PaginaExportacaoRelatorio,
  type PermissoesRelatorios,
  type PreferenciaRelatorioDTO,
  type PrevisualizacaoRelatorio,
} from '@/lib/relatorios/tipos'
import { sanitizarConfigRelatorio } from '@/lib/relatorios/compatibilidade'
import {
  validarConfigRelatorio,
  validarNomePreferencia,
} from '@/lib/relatorios/validacao'
import { montarEscola, type IdentidadeEscola } from './documentos'
import { obterPermissoesAtor, validarPermissoesComEscola } from './perfis'

const supabase = getSupabaseAdmin()

const MODULO_AUDITORIA = 'Documentos — Relatórios'
const ENTIDADE_AUDITORIA = 'relatorios_preferencias'

type AtorRelatorio = {
  atorId: string
  isSuperAdmin: boolean
}

async function validarAcessoRelatorio(
  pessoaId: string | null | undefined,
  schoolId: string,
  acao: 'visualizar' | 'criar' | 'editar' | 'excluir' = 'visualizar'
): Promise<AtorRelatorio> {
  if (!schoolId || !schoolId.trim()) {
    throw new Error('Selecione uma unidade escolar.')
  }
  const ator = await validarPermissoesComEscola(pessoaId, schoolId, ['relatorios'], acao)
  if (!ator.autenticado || !ator.atorId) {
    throw new Error('Acesso negado: permissão insuficiente')
  }
  if (!ator.permissoes['relatorios']) {
    throw new Error('Acesso negado: permissão insuficiente')
  }
  return { atorId: ator.atorId, isSuperAdmin: ator.isSuperAdmin }
}

async function validarEntidadeParaAtor(
  entidade: EntidadeCatalogo,
  ator: AtorRelatorio,
  schoolId: string
) {
  if (ator.isSuperAdmin) return
  if (!entidade.recursosExigidos || entidade.recursosExigidos.length === 0) return
  const permissoesEntidade = await obterPermissoesAtor(
    ator.atorId,
    entidade.recursosExigidos,
    'visualizar'
  )
  if (!permissoesEntidade.autenticado) {
    throw new Error('Acesso negado: permissão insuficiente')
  }
  const permitido = entidade.recursosExigidos.some(
    recurso => permissoesEntidade.permissoes[recurso] === true
  )
  if (!permitido) {
    throw new Error('Entidade de relatório indisponível.')
  }
  // Confere também que o ator pertence à escola (superadmin é liberado pelo validador).
  await validarPermissoesComEscola(ator.atorId, schoolId, ['relatorios'], 'visualizar')
}

function camposPublicosDaEntidade(entidade: EntidadeCatalogo) {
  return entidade.campos.map(paraCampoPublico)
}

function validarConfigParaExecucao(
  entidade: EntidadeCatalogo,
  config: ConfigRelatorio
): ConfigRelatorio {
  const validacao = validarConfigRelatorio(
    entidade.id,
    { ...config, entidade: entidade.id },
    camposPublicosDaEntidade(entidade),
    { exigirColunas: true, exigirFiltrosCompletos: false }
  )
  if (!validacao.ok) {
    throw new Error(validacao.erro || 'Configuração do relatório inválida.')
  }
  return {
    entidade: entidade.id,
    filtros: validacao.filtrosAplicaveis,
    colunas: config.colunas,
    ordenacao: config.ordenacao,
    agrupamento: config.agrupamento,
    exibirColunaAgrupamento: config.exibirColunaAgrupamento === true,
  }
}

function validarConfigParaPreferencia(
  entidade: EntidadeCatalogo,
  config: ConfigRelatorio
): ConfigRelatorio {
  const validacao = validarConfigRelatorio(
    entidade.id,
    { ...config, entidade: entidade.id },
    camposPublicosDaEntidade(entidade),
    { exigirColunas: true, exigirFiltrosCompletos: true }
  )
  if (!validacao.ok) {
    throw new Error(validacao.erro || 'Configuração do relatório inválida.')
  }
  return {
    entidade: entidade.id,
    filtros: validacao.filtrosAplicaveis,
    colunas: config.colunas,
    ordenacao: config.ordenacao,
    agrupamento: config.agrupamento,
    exibirColunaAgrupamento: config.exibirColunaAgrupamento === true,
  }
}

// ─── Catálogo ───

export async function getCatalogoRelatorios(
  schoolId: string,
  pessoaId?: string | null
): Promise<CatalogoRelatoriosResposta> {
  const ator = await validarAcessoRelatorio(pessoaId, schoolId, 'visualizar')

  const [criar, editar, excluir, recursosEntidades] = await Promise.all([
    validarPermissoesComEscola(pessoaId, schoolId, ['relatorios'], 'criar'),
    validarPermissoesComEscola(pessoaId, schoolId, ['relatorios'], 'editar'),
    validarPermissoesComEscola(pessoaId, schoolId, ['relatorios'], 'excluir'),
    obterPermissoesAtor(
      pessoaId,
      Array.from(
        new Set(
          CATALOGO_RELATORIOS.flatMap(e => e.recursosExigidos || [])
        )
      ),
      'visualizar'
    ),
  ])

  const permissoes: PermissoesRelatorios = {
    podeCriar: criar.autenticado && criar.permissoes['relatorios'] === true,
    podeEditar: editar.autenticado && editar.permissoes['relatorios'] === true,
    podeExcluir: excluir.autenticado && excluir.permissoes['relatorios'] === true,
  }

  const mapaPermissoes: Record<string, boolean> = { relatorios: true }
  if (ator.isSuperAdmin) {
    for (const recurso of Object.keys(recursosEntidades.permissoes)) {
      mapaPermissoes[recurso] = true
    }
  } else {
    for (const [recurso, valor] of Object.entries(recursosEntidades.permissoes)) {
      mapaPermissoes[recurso] = valor === true
    }
  }

  const entidades: EntidadePublica[] = CATALOGO_RELATORIOS.filter(e =>
    entidadePermitida(e, mapaPermissoes)
  ).map(paraEntidadePublica)

  return { entidades, permissoes }
}

// ─── Opções de filtro ───

export async function getOpcoesFiltroRelatorio(input: {
  schoolId: string
  entidade: string
  campo: string
  filtros: FiltroRelatorio[]
  termo?: string | null
  pessoaId?: string | null
}): Promise<OpcaoFiltro[]> {
  const ator = await validarAcessoRelatorio(input.pessoaId, input.schoolId, 'visualizar')
  const entidade = getEntidadeCatalogo(input.entidade)
  if (!entidade) throw new Error('Entidade de relatório indisponível.')
  await validarEntidadeParaAtor(entidade, ator, input.schoolId)

  try {
    return await consultarOpcoesFiltro({
      schoolId: input.schoolId,
      entidadeId: input.entidade,
      campoId: input.campo,
      filtros: input.filtros || [],
      termo: input.termo || null,
    })
  } catch (err) {
    if (err instanceof Error && err.message === 'Filtro inválido para a entidade selecionada.') {
      throw err
    }
    if (err instanceof Error && err.message.startsWith('Entidade de relatório')) {
      throw err
    }
    console.error('Erro ao carregar opções do filtro de relatório:', err)
    throw new Error('Não foi possível carregar as opções do filtro. Tente novamente.')
  }
}

// ─── Pré-visualização e exportação ───

export async function previsualizarRelatorio(input: {
  schoolId: string
  config: ConfigRelatorio
  pagina: number
  pessoaId?: string | null
}): Promise<PrevisualizacaoRelatorio> {
  const ator = await validarAcessoRelatorio(input.pessoaId, input.schoolId, 'visualizar')
  const entidade = getEntidadeCatalogo(input.config?.entidade || '')
  if (!entidade) throw new Error('Entidade de relatório indisponível.')
  await validarEntidadeParaAtor(entidade, ator, input.schoolId)

  const config = validarConfigParaExecucao(entidade, input.config)
  try {
    return await consultarPrevisualizacao({
      schoolId: input.schoolId,
      entidadeId: entidade.id,
      config,
      pagina: input.pagina,
    })
  } catch (err) {
    console.error('Erro ao consultar pré-visualização do relatório:', err)
    throw new Error('Não foi possível carregar o relatório. Tente novamente.')
  }
}

export async function getEscolaRelatorio(
  schoolId: string,
  pessoaId?: string | null
): Promise<IdentidadeEscola> {
  await validarAcessoRelatorio(pessoaId, schoolId, 'visualizar')
  try {
    return await montarEscola(schoolId)
  } catch (err) {
    console.error('Erro ao carregar identidade da escola para relatório:', err)
    throw new Error('Não foi possível carregar os dados da escola para o PDF.')
  }
}

export async function getPaginaExportacaoRelatorio(input: {
  schoolId: string
  config: ConfigRelatorio
  offset: number
  limite?: number
  pessoaId?: string | null
}): Promise<PaginaExportacaoRelatorio> {
  const ator = await validarAcessoRelatorio(input.pessoaId, input.schoolId, 'visualizar')
  const entidade = getEntidadeCatalogo(input.config?.entidade || '')
  if (!entidade) throw new Error('Entidade de relatório indisponível.')
  await validarEntidadeParaAtor(entidade, ator, input.schoolId)

  const config = validarConfigParaExecucao(entidade, input.config)
  try {
    return await consultarPaginaExportacao({
      schoolId: input.schoolId,
      entidadeId: entidade.id,
      config,
      offset: input.offset,
      limite: input.limite,
    })
  } catch (err) {
    console.error('Erro ao exportar página do relatório:', err)
    throw new Error('Não foi possível carregar o relatório. Tente novamente.')
  }
}

// ─── Preferências ───

type PreferenciaRow = {
  id: string
  school_id: string
  nome: string
  entidade: string
  filtros: unknown
  colunas: unknown
  ordenacao: unknown
  agrupamento: string | null
  exibir_coluna_agrupamento: boolean | null
  criado_por: string | null
  atualizado_por: string | null
  created_at: string
  updated_at: string
  criador?: { nome_completo?: string | null } | Array<{ nome_completo?: string | null }> | null
  atualizador?: { nome_completo?: string | null } | Array<{ nome_completo?: string | null }> | null
}

type PreferenciaSnapshot = {
  id: string
  school_id: string
  nome: string
  entidade: string
  filtros: unknown
  colunas: unknown
  ordenacao: unknown
  agrupamento: string | null
  exibir_coluna_agrupamento: boolean | null
  criado_por: string | null
  atualizado_por: string | null
}

const SELECT_PREFERENCIA =
  'id, school_id, nome, entidade, filtros, colunas, ordenacao, agrupamento, ' +
  'exibir_coluna_agrupamento, criado_por, atualizado_por, created_at, updated_at, ' +
  'criador:criado_por(nome_completo), atualizador:atualizado_por(nome_completo)'

function nomeEmbedded(
  embed: PreferenciaRow['criador'] | PreferenciaRow['atualizador']
): string | null {
  if (!embed) return null
  if (Array.isArray(embed)) return embed[0]?.nome_completo || null
  return embed.nome_completo || null
}

function parseJsonArray(valor: unknown): unknown[] {
  if (Array.isArray(valor)) return valor
  if (typeof valor === 'string') {
    try {
      const parsed = JSON.parse(valor)
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }
  return []
}

function parseOrdenacao(valor: unknown): ConfigRelatorio['ordenacao'] {
  if (!valor) return null
  if (typeof valor === 'string') {
    try {
      const parsed = JSON.parse(valor)
      return parseOrdenacao(parsed)
    } catch {
      return null
    }
  }
  if (typeof valor === 'object') {
    const obj = valor as { campo?: unknown; direcao?: unknown }
    if (typeof obj.campo === 'string' && (obj.direcao === 'asc' || obj.direcao === 'desc')) {
      return { campo: obj.campo, direcao: obj.direcao }
    }
  }
  return null
}

function configDaPreferencia(row: PreferenciaRow): ConfigRelatorio {
  return sanitizarConfigRelatorio(row.entidade, {
    entidade: row.entidade,
    filtros: parseJsonArray(row.filtros) as FiltroRelatorio[],
    colunas: parseJsonArray(row.colunas).filter((v): v is string => typeof v === 'string'),
    ordenacao: parseOrdenacao(row.ordenacao),
    agrupamento: row.agrupamento || null,
    exibirColunaAgrupamento: row.exibir_coluna_agrupamento === true,
  })
}

function preferenciaDTO(row: PreferenciaRow): PreferenciaRelatorioDTO {
  return {
    id: row.id,
    nome: row.nome,
    entidade: row.entidade,
    entidadeNome: getEntidadeCatalogo(row.entidade)?.nome || row.entidade,
    config: configDaPreferencia(row),
    criadoPorNome: nomeEmbedded(row.criador),
    atualizadoPorNome: nomeEmbedded(row.atualizador),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function snapshotPreferencia(row: PreferenciaRow): PreferenciaSnapshot {
  return {
    id: row.id,
    school_id: row.school_id,
    nome: row.nome,
    entidade: row.entidade,
    filtros: row.filtros,
    colunas: row.colunas,
    ordenacao: row.ordenacao,
    agrupamento: row.agrupamento,
    exibir_coluna_agrupamento: row.exibir_coluna_agrupamento,
    criado_por: row.criado_por,
    atualizado_por: row.atualizado_por,
  }
}

async function buscarPreferenciaPorId(
  id: string,
  schoolId: string
): Promise<PreferenciaRow | null> {
  const { data, error } = await supabase
    .from('relatorios_preferencias')
    .select(SELECT_PREFERENCIA)
    .eq('id', id)
    .eq('school_id', schoolId)
    .maybeSingle()
  if (error) throw error
  return (data as PreferenciaRow | null) || null
}

export async function listarPreferenciasRelatorio(
  schoolId: string,
  pessoaId?: string | null
): Promise<PreferenciaRelatorioDTO[]> {
  await validarAcessoRelatorio(pessoaId, schoolId, 'visualizar')

  const { data, error } = await supabase
    .from('relatorios_preferencias')
    .select(SELECT_PREFERENCIA)
    .eq('school_id', schoolId)
  if (error) {
    console.error('Erro ao listar preferências de relatório:', error)
    throw new Error('Não foi possível carregar as preferências de relatórios.')
  }

  return ((data || []) as unknown as PreferenciaRow[])
    .map(preferenciaDTO)
    .sort((a, b) =>
      a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' })
    )
}

export async function salvarPreferenciaRelatorio(input: {
  schoolId: string
  nome: string
  config: ConfigRelatorio
  pessoaId?: string | null
}): Promise<PreferenciaRelatorioDTO> {
  const ator = await validarAcessoRelatorio(input.pessoaId, input.schoolId, 'criar')
  const erroNome = validarNomePreferencia(input.nome)
  if (erroNome) throw new Error(erroNome)

  const entidade = getEntidadeCatalogo(input.config?.entidade || '')
  if (!entidade) throw new Error('Entidade de relatório indisponível.')
  await validarEntidadeParaAtor(entidade, ator, input.schoolId)
  const config = validarConfigParaPreferencia(entidade, input.config)

  const nome = input.nome.trim()
  const payload = {
    school_id: input.schoolId,
    nome,
    entidade: config.entidade,
    filtros: config.filtros,
    colunas: config.colunas,
    ordenacao: config.ordenacao,
    agrupamento: config.agrupamento,
    exibir_coluna_agrupamento: config.exibirColunaAgrupamento,
    criado_por: ator.atorId,
    atualizado_por: ator.atorId,
  }

  const { data, error } = await supabase
    .from('relatorios_preferencias')
    .insert(payload)
    .select(SELECT_PREFERENCIA)
    .single()

  if (error) {
    if (
      error.code === '23505' ||
      String(error.message || '').includes('relatorios_preferencias_school_nome_uniq')
    ) {
      throw new Error('Já existe uma preferência com este nome nesta escola.')
    }
    console.error('Erro ao salvar preferência de relatório:', error)
    throw new Error('Não foi possível salvar a preferência. Tente novamente.')
  }

  const row = data as unknown as PreferenciaRow
  await registrarAuditoria({
    school_id: input.schoolId,
    pessoa_id: ator.atorId,
    modulo: MODULO_AUDITORIA,
    entidade: ENTIDADE_AUDITORIA,
    entidade_id: row.id,
    registro_nome: row.nome,
    acao: 'criar',
    dados_novos: snapshotPreferencia(row),
  })

  return preferenciaDTO(row)
}

export async function atualizarPreferenciaRelatorio(input: {
  id: string
  schoolId: string
  nome: string
  config: ConfigRelatorio
  pessoaId?: string | null
}): Promise<PreferenciaRelatorioDTO> {
  const ator = await validarAcessoRelatorio(input.pessoaId, input.schoolId, 'editar')
  const erroNome = validarNomePreferencia(input.nome)
  if (erroNome) throw new Error(erroNome)

  const anterior = await buscarPreferenciaPorId(input.id, input.schoolId)
  if (!anterior) throw new Error('Preferência não encontrada nesta escola.')

  const entidade = getEntidadeCatalogo(input.config?.entidade || '')
  if (!entidade) throw new Error('Entidade de relatório indisponível.')
  await validarEntidadeParaAtor(entidade, ator, input.schoolId)
  const config = validarConfigParaPreferencia(entidade, input.config)

  const nome = input.nome.trim()
  const payload = {
    nome,
    entidade: config.entidade,
    filtros: config.filtros,
    colunas: config.colunas,
    ordenacao: config.ordenacao,
    agrupamento: config.agrupamento,
    exibir_coluna_agrupamento: config.exibirColunaAgrupamento,
    atualizado_por: ator.atorId,
    updated_at: new Date().toISOString(),
  }

  const { data, error } = await supabase
    .from('relatorios_preferencias')
    .update(payload)
    .eq('id', input.id)
    .eq('school_id', input.schoolId)
    .select(SELECT_PREFERENCIA)
    .single()

  if (error) {
    if (
      error.code === '23505' ||
      String(error.message || '').includes('relatorios_preferencias_school_nome_uniq')
    ) {
      throw new Error('Já existe uma preferência com este nome nesta escola.')
    }
    console.error('Erro ao atualizar preferência de relatório:', error)
    throw new Error('Não foi possível atualizar a preferência. Tente novamente.')
  }

  const row = data as unknown as PreferenciaRow
  await registrarAuditoria({
    school_id: input.schoolId,
    pessoa_id: ator.atorId,
    modulo: MODULO_AUDITORIA,
    entidade: ENTIDADE_AUDITORIA,
    entidade_id: row.id,
    registro_nome: row.nome,
    acao: 'editar',
    dados_anteriores: snapshotPreferencia(anterior) as unknown as Record<string, unknown>,
    dados_novos: snapshotPreferencia(row) as unknown as Record<string, unknown>,
  })

  return preferenciaDTO(row)
}

export async function excluirPreferenciaRelatorio(input: {
  id: string
  schoolId: string
  pessoaId?: string | null
}): Promise<void> {
  const ator = await validarAcessoRelatorio(input.pessoaId, input.schoolId, 'excluir')
  const anterior = await buscarPreferenciaPorId(input.id, input.schoolId)
  if (!anterior) throw new Error('Preferência não encontrada nesta escola.')

  const { error } = await supabase
    .from('relatorios_preferencias')
    .delete()
    .eq('id', input.id)
    .eq('school_id', input.schoolId)

  if (error) {
    console.error('Erro ao excluir preferência de relatório:', error)
    throw new Error('Não foi possível excluir a preferência. Tente novamente.')
  }

  await registrarAuditoria({
    school_id: input.schoolId,
    pessoa_id: ator.atorId,
    modulo: MODULO_AUDITORIA,
    entidade: ENTIDADE_AUDITORIA,
    entidade_id: anterior.id,
    registro_nome: anterior.nome,
    acao: 'excluir',
    dados_anteriores: snapshotPreferencia(anterior) as unknown as Record<string, unknown>,
  })
}
