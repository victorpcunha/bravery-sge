'use server'

import { getSupabaseAdmin } from '@/lib/auth'
import { registrarAuditoria } from '@/lib/auditoria'
import { campoBnccCorresponde, ehEtapaInfantil, etapasBnccDaMatriz, normalizarTexto } from '@/lib/campos-experiencia'
import { validarPermissaoEstrita } from './perfis'

const supabase = getSupabaseAdmin()

const RECURSO_MATRIZES = 'gestao-academica.estrutura-academica.matrizes'

export type TipoItemMatriz = 'disciplina' | 'campo_experiencia'

export type MatrizCurricular = {
  id: string
  school_id: string
  ano_letivo_id: string
  etapa_ensino_id: string
  subetapa_id: string | null
  metodo_avaliacao_id: string
  descricao: string
  data_inicial: string
  data_final: string
  turnos: string[]
  tipo_turma: string[]
  aulas_diarias_regular: number | null
  aulas_semanais_regular: number | null
  aulas_anuais_regular: number | null
  duracao_aula_regular: number | null
  aulas_diarias_integral: number | null
  aulas_semanais_integral: number | null
  aulas_anuais_integral: number | null
  duracao_aula_integral: number | null
  ativa: boolean
  created_at: string
  updated_at: string
  academico_etapas_ensino?: { etapa_nome: string; etapa_tipo: string; etapa_codigo?: number | null } | null
  academico_metodos_avaliacao?: { nome: string } | null
}

export type CampoExperienciaCatalogo = {
  id: string | null
  campo_experiencia_id: string
  nome: string
  sigla: string
  descricao: string | null
  ativo: boolean
  created_at: string | null
  updated_at: string | null
}

export type CampoExperienciaOpcao = {
  catalogo_id: string
  campo_experiencia_id: string
  nome: string
  sigla: string
  ativo: boolean
}

export type ObjetivoAprendizagemInfantil = {
  codigo_bncc: string
  descricao: string
  unidade_tematica: string
  objeto_conhecimento: string
  campo_experiencia?: string | null
  etapa?: string | null
}

export type ItemMatrizPayload = {
  periodo_id: string
  disciplina_id?: string | null
  campo_experiencia_catalogo_id?: string | null
  tipo_disciplina?: 'base_comum' | 'parte_diversificada'
  nao_reprova_nota?: boolean
  nao_reprova_frequencia?: boolean
  desconsidera_reprovacao?: boolean
  carga_horaria_regular_minutos?: number | null
  carga_horaria_integral_minutos?: number | null
}

type ContextoPessoa = {
  isSuperAdmin: boolean
  schoolId: string | null
}

type ContextoMatriz = {
  matrizId: string
  schoolId: string
  anoLetivoId: string
  etapaEnsinoId: string
  etapaCodigo: number | null
  etapaNome: string
  etapaTipo: string
  tipoTurma: string[]
  infantil: boolean
  etapasBncc: ReturnType<typeof etapasBnccDaMatriz>
}

type ContextoPeriodo = ContextoMatriz & { periodoId: string }

type ContextoCatalogo = {
  catalogoId: string
  schoolId: string
  anoLetivoId: string
  campoExperienciaId: string
  campoNome: string
  ativo: boolean
}

export type PeriodoMatriz = {
  id: string
  matriz_id: string
  periodo_ordem: number
  periodo_nome: string
  created_at: string
}

export type DisciplinaMatriz = {
  id: string
  periodo_id: string
  tipo_item?: TipoItemMatriz
  disciplina_id: string | null
  campo_experiencia_catalogo_id: string | null
  campo_experiencia_id?: string | null
  campo_experiencia_nome?: string | null
  campo_experiencia_sigla?: string | null
  desconsidera_reprovacao: boolean
  nao_reprova_nota: boolean
  nao_reprova_frequencia: boolean
  carga_horaria_regular_minutos: number | null
  carga_horaria_integral_minutos: number | null
  tipo_disciplina: 'base_comum' | 'parte_diversificada'
  created_at: string
  academico_disciplinas?: { nome: string; nome_abreviado: string | null; componente: string } | null
  bncc_habilidades?: { codigo_bncc: string; habilidade_codigo: string }[]
  habilidades_manuais?: { codigo: string; descricao: string }[]
}

export type MetodoAvaliacao = {
  id: string
  school_id: string
  nome: string
  descricao: string | null
  criterio_frequencia: 'por_dia' | 'por_aula'
  frecuencia_minima: number
  tipos_avaliacao: string[]
  quantidade_periodos_numerico: number | null
  quantidade_periodos_parecer: number | null
  quantidade_periodos_conceito: number | null
  quantidade_periodos_nivel: number | null
  ativo: boolean
}

export type Disciplina = {
  id: string
  school_id: string
  nome: string
  nome_abreviado: string | null
  componente: string
  tipo_ensino: string
  area_codigo: number | null
  codigo_inep: number | null
  diretriz_curricular: string | null
  carga_horaria_padrao: number | null
  ativo: boolean
}

const MODULO = 'Matrizes Curriculares'

async function registrar(
  acao: 'criar' | 'editar' | 'excluir',
  entidade: string,
  entidade_id: string,
  pessoaId: string | null | undefined,
  school_id: string | null | undefined,
  dados_anteriores?: Record<string, unknown> | null,
  dados_novos?: Record<string, unknown> | null,
  registro_nome?: string | null
) {
  await registrarAuditoria({
    school_id,
    pessoa_id: pessoaId || null,
    modulo: MODULO,
    entidade,
    entidade_id,
    registro_nome: registro_nome || null,
    acao,
    dados_anteriores: dados_anteriores || null,
    dados_novos: dados_novos || null,
  })
}

async function escolaDaMatriz(matrizId: string): Promise<string | null> {
  const { data } = await supabase
    .from('academico_matrizes_curriculares')
    .select('school_id')
    .eq('id', matrizId)
    .maybeSingle()
  return data?.school_id || null
}

async function escolaDoPeriodo(periodoId: string): Promise<string | null> {
  const { data } = await supabase
    .from('academico_matriz_periodos')
    .select('matriz_id')
    .eq('id', periodoId)
    .maybeSingle()
  if (!data?.matriz_id) return null
  return escolaDaMatriz(data.matriz_id)
}

async function escolaDaDisciplinaMatriz(periodoId: string): Promise<string | null> {
  return escolaDoPeriodo(periodoId)
}

async function nomeDisciplina(disciplinaId: string): Promise<string | null> {
  const { data } = await supabase
    .from('academico_disciplinas')
    .select('nome')
    .eq('id', disciplinaId)
    .maybeSingle()
  return data?.nome || null
}

async function disciplinaDaEscola(
  disciplinaId: string,
  schoolId: string,
  exigirAtiva: boolean
): Promise<{ id: string; nome: string; ativo: boolean; school_id: string }> {
  const { data, error } = await supabase
    .from('academico_disciplinas')
    .select('id, nome, school_id, ativo')
    .eq('id', disciplinaId)
    .maybeSingle()

  if (error) throw error
  if (!data) throw new Error('Disciplina não encontrada')
  if (data.school_id !== schoolId) {
    throw new Error('Disciplina não pertence à escola desta matriz')
  }
  if (exigirAtiva && !data.ativo) {
    throw new Error('Selecione uma disciplina ativa')
  }
  return data
}

async function nomeMatriz(matrizId: string): Promise<string | null> {
  const { data } = await supabase
    .from('academico_matrizes_curriculares')
    .select('descricao')
    .eq('id', matrizId)
    .maybeSingle()
  return data?.descricao || null
}

async function contextoDaPessoa(pessoaId?: string | null): Promise<ContextoPessoa> {
  if (!pessoaId) return { isSuperAdmin: true, schoolId: null }

  const { data, error } = await supabase
    .from('people')
    .select('is_super_admin, school_id')
    .eq('id', pessoaId)
    .maybeSingle()

  if (error) throw error
  if (!data) throw new Error('Acesso negado: permissão insuficiente')

  return {
    isSuperAdmin: data.is_super_admin === true,
    schoolId: data.school_id || null,
  }
}

async function validarPermissao(
  pessoaId: string | null | undefined,
  acao: 'visualizar' | 'criar' | 'editar' | 'excluir'
) {
  await validarPermissaoEstrita(pessoaId || '', RECURSO_MATRIZES, acao)
}

async function validarEscopoDaEscola(
  contexto: ContextoPessoa,
  schoolId: string | null | undefined
) {
  if (contexto.isSuperAdmin) return
  if (!schoolId || contexto.schoolId !== schoolId) {
    throw new Error('Acesso negado')
  }
}

async function validarAcessoEscola(
  schoolId: string,
  acao: 'visualizar' | 'criar' | 'editar' | 'excluir',
  pessoaId?: string | null
) {
  await validarPermissao(pessoaId, acao)
  const contexto = await contextoDaPessoa(pessoaId)
  await validarEscopoDaEscola(contexto, schoolId)
}

async function validarAnoDaEscola(schoolId: string, anoLetivoId: string) {
  const { data, error } = await supabase
    .from('academico_anos_letivos')
    .select('id')
    .eq('id', anoLetivoId)
    .eq('school_id', schoolId)
    .maybeSingle()

  if (error) throw error
  if (!data) throw new Error('Ano letivo não pertence à escola informada')
}

async function contextoDaMatriz(matrizId: string): Promise<ContextoMatriz> {
  const { data, error } = await supabase
    .from('academico_matrizes_curriculares')
    .select('id, school_id, ano_letivo_id, etapa_ensino_id, tipo_turma, academico_etapas_ensino(etapa_nome, etapa_tipo, etapa_codigo)')
    .eq('id', matrizId)
    .maybeSingle()

  if (error) throw error
  if (!data) throw new Error('Matriz não encontrada')

  const etapaBruta = (data as any).academico_etapas_ensino
  const etapa = Array.isArray(etapaBruta) ? etapaBruta[0] : etapaBruta
  const contextoBase = {
    matrizId: data.id,
    schoolId: data.school_id,
    anoLetivoId: data.ano_letivo_id,
    etapaEnsinoId: data.etapa_ensino_id,
    etapaCodigo: etapa?.etapa_codigo ?? null,
    etapaNome: etapa?.etapa_nome || '',
    etapaTipo: etapa?.etapa_tipo || '',
  }
  const infantil = ehEtapaInfantil({
    etapa_codigo: contextoBase.etapaCodigo,
    etapa_nome: contextoBase.etapaNome,
    etapa_tipo: contextoBase.etapaTipo,
  })

  return {
    ...contextoBase,
    tipoTurma: Array.isArray(data.tipo_turma) ? data.tipo_turma : [],
    infantil,
    etapasBncc: etapasBnccDaMatriz({
      etapa_codigo: contextoBase.etapaCodigo,
      etapa_nome: contextoBase.etapaNome,
      etapa_tipo: contextoBase.etapaTipo,
    }),
  }
}

async function validarAcessoMatriz(
  matrizId: string,
  acao: 'visualizar' | 'editar' | 'excluir',
  pessoaId?: string | null
) {
  await validarPermissao(pessoaId, acao)
  const contexto = await contextoDaMatriz(matrizId)
  const pessoa = await contextoDaPessoa(pessoaId)
  await validarEscopoDaEscola(pessoa, contexto.schoolId)
  return contexto
}

async function contextoDoPeriodo(periodoId: string): Promise<ContextoPeriodo> {
  const { data, error } = await supabase
    .from('academico_matriz_periodos')
    .select('id, matriz_id')
    .eq('id', periodoId)
    .maybeSingle()

  if (error) throw error
  if (!data) throw new Error('Período não encontrado')

  const matriz = await contextoDaMatriz(data.matriz_id)
  return { ...matriz, periodoId }
}

async function validarAcessoPeriodo(
  periodoId: string,
  acao: 'visualizar' | 'editar' | 'excluir',
  pessoaId?: string | null
) {
  await validarPermissao(pessoaId, acao)
  const contexto = await contextoDoPeriodo(periodoId)
  const pessoa = await contextoDaPessoa(pessoaId)
  await validarEscopoDaEscola(pessoa, contexto.schoolId)
  return contexto
}

async function contextoDoCatalogo(catalogoId: string): Promise<ContextoCatalogo> {
  const { data, error } = await supabase
    .from('academico_campos_experiencia_catalogo')
    .select('id, school_id, ano_letivo_id, campo_experiencia_id, ativo, campo:bncc_campos_experiencia(nome)')
    .eq('id', catalogoId)
    .maybeSingle()

  if (error) throw error
  if (!data) throw new Error('Campo de experiência não encontrado')

  const campoBruto = (data as any).campo
  const campo = Array.isArray(campoBruto) ? campoBruto[0] : campoBruto
  return {
    catalogoId: data.id,
    schoolId: data.school_id,
    anoLetivoId: data.ano_letivo_id,
    campoExperienciaId: data.campo_experiencia_id,
    campoNome: campo?.nome || 'Campo de Experiência',
    ativo: data.ativo === true,
  }
}

async function validarAcessoCatalogo(
  catalogoId: string,
  acao: 'editar' | 'excluir',
  pessoaId?: string | null
) {
  await validarPermissao(pessoaId, acao)
  const contexto = await contextoDoCatalogo(catalogoId)
  const pessoa = await contextoDaPessoa(pessoaId)
  await validarEscopoDaEscola(pessoa, contexto.schoolId)
  return contexto
}

function tipoTurmaConfigurado(tipoTurma: string[], tipo: 'Regular' | 'Integral') {
  return tipoTurma.some(t => normalizarTexto(t) === normalizarTexto(tipo))
}

function validarCargasDoItem(
  cargas: { regular: number; integral: number },
  contexto: ContextoMatriz,
  campo: boolean
) {
  if (cargas.regular < 0 || cargas.integral < 0) {
    throw new Error('A carga horária não pode ser negativa')
  }
  if (cargas.regular > 0 && !tipoTurmaConfigurado(contexto.tipoTurma, 'Regular')) {
    throw new Error('A carga horária de Regular não está configurada nesta matriz')
  }
  if (cargas.integral > 0 && !tipoTurmaConfigurado(contexto.tipoTurma, 'Integral')) {
    throw new Error('A carga horária de Integral não está configurada nesta matriz')
  }
  if (campo && cargas.regular <= 0 && cargas.integral <= 0) {
    throw new Error('Ative ao menos uma carga horária')
  }
}

function mensagemDuplicidade(campo: boolean) {
  return campo
    ? 'Este campo de experiência já está neste período'
    : 'Esta disciplina já está neste período'
}

async function objetivosPorCampoEEtapa(
  campoOficialId: string,
  etapas: ReturnType<typeof etapasBnccDaMatriz>
): Promise<ObjetivoAprendizagemInfantil[]> {
  if (etapas.length === 0) return []

  const { data: campo, error: erroCampo } = await supabase
    .from('bncc_campos_experiencia')
    .select('id, nome')
    .eq('id', campoOficialId)
    .maybeSingle()

  if (erroCampo) throw erroCampo
  if (!campo) throw new Error('Campo de experiência não encontrado')

  const { data, error } = await supabase
    .from('bncc_objetivos')
    .select('codigo_bncc, descricao, campo_experiencia, faixa_etaria')
    .eq('tipo_ensino', 'infantil')
    .in('etapa', etapas)
    .limit(500)

  if (error) throw error

  return ((data || []) as any[])
    .filter(h => campoBnccCorresponde(campo.nome, h.campo_experiencia))
    .sort((a, b) => String(a.codigo_bncc).localeCompare(String(b.codigo_bncc)))
    .map(h => ({
      codigo_bncc: h.codigo_bncc,
      descricao: h.descricao,
      unidade_tematica: h.campo_experiencia,
      objeto_conhecimento: h.faixa_etaria,
      campo_experiencia: h.campo_experiencia,
      etapa: h.etapa,
    }))
}

// ============================================
// Catálogo de Campos de Experiência
// ============================================

export async function getCatalogoCamposExperiencia(
  schoolId: string,
  anoLetivoId: string,
  pessoaId?: string | null
): Promise<CampoExperienciaCatalogo[]> {
  await validarAcessoEscola(schoolId, 'visualizar', pessoaId)
  await validarAnoDaEscola(schoolId, anoLetivoId)

  const [{ data: oficiais, error: erroOficiais }, { data: configurados, error: erroConfigurados }] = await Promise.all([
    supabase
      .from('bncc_campos_experiencia')
      .select('id, sigla, nome, descricao')
      .order('nome'),
    supabase
      .from('academico_campos_experiencia_catalogo')
      .select('id, campo_experiencia_id, ativo, created_at, updated_at')
      .eq('school_id', schoolId)
      .eq('ano_letivo_id', anoLetivoId),
  ])

  if (erroOficiais) throw erroOficiais
  if (erroConfigurados) throw erroConfigurados

  const porCampo = new Map<string, any>(
    ((configurados || []) as any[]).map(c => [c.campo_experiencia_id, c])
  )

  return ((oficiais || []) as any[])
    .sort((a, b) => String(a.nome).localeCompare(String(b.nome)))
    .map(campo => {
      const config = porCampo.get(campo.id)
      return {
        id: config?.id || null,
        campo_experiencia_id: campo.id,
        nome: campo.nome,
        sigla: campo.sigla,
        descricao: campo.descricao || null,
        ativo: config?.ativo === true,
        created_at: config?.created_at || null,
        updated_at: config?.updated_at || null,
      }
    })
}

export async function getCamposExperienciaAtivos(
  schoolId: string,
  anoLetivoId: string,
  pessoaId?: string | null
): Promise<CampoExperienciaOpcao[]> {
  await validarAcessoEscola(schoolId, 'visualizar', pessoaId)
  await validarAnoDaEscola(schoolId, anoLetivoId)

  const { data, error } = await supabase
    .from('academico_campos_experiencia_catalogo')
    .select('id, campo_experiencia_id, ativo, campo:bncc_campos_experiencia(nome, sigla)')
    .eq('school_id', schoolId)
    .eq('ano_letivo_id', anoLetivoId)
    .eq('ativo', true)

  if (error) throw error

  return ((data || []) as any[])
    .map(row => {
      const campo = Array.isArray(row.campo) ? row.campo[0] : row.campo
      return {
        catalogo_id: row.id,
        campo_experiencia_id: row.campo_experiencia_id,
        nome: campo?.nome || '',
        sigla: campo?.sigla || '',
        ativo: row.ativo === true,
      }
    })
    .filter(opcao => !!opcao.nome)
    .sort((a, b) => a.nome.localeCompare(b.nome))
}

export async function adicionarCamposCatalogo(
  schoolId: string,
  anoLetivoId: string,
  campoIds: string[],
  pessoaId?: string | null
): Promise<{ inseridos: number }> {
  await validarAcessoEscola(schoolId, 'criar', pessoaId)
  await validarAnoDaEscola(schoolId, anoLetivoId)

  const ids = [...new Set((campoIds || []).filter(Boolean))]
  if (ids.length === 0) throw new Error('Selecione ao menos um campo de experiência')

  const { data: oficiais, error: erroOficiais } = await supabase
    .from('bncc_campos_experiencia')
    .select('id, nome')
    .in('id', ids)

  if (erroOficiais) throw erroOficiais
  if ((oficiais || []).length !== ids.length) throw new Error('Campo de experiência inválido')

  const { data: existentes, error: erroExistentes } = await supabase
    .from('academico_campos_experiencia_catalogo')
    .select('campo_experiencia_id')
    .eq('school_id', schoolId)
    .eq('ano_letivo_id', anoLetivoId)
    .in('campo_experiencia_id', ids)

  if (erroExistentes) throw erroExistentes

  const jaConfigurados = new Set(((existentes || []) as any[]).map(c => c.campo_experiencia_id))
  const novos = ids.filter(id => !jaConfigurados.has(id))

  if (novos.length > 0) {
    const { error } = await supabase
      .from('academico_campos_experiencia_catalogo')
      .insert(novos.map(campo_experiencia_id => ({
        school_id: schoolId,
        ano_letivo_id: anoLetivoId,
        campo_experiencia_id,
        ativo: true,
      })))

    if (error) throw error

    const nomes = ((oficiais || []) as any[])
      .filter(c => novos.includes(c.id))
      .map(c => c.nome)

    await registrar(
      'criar',
      'academico_campos_experiencia_catalogo',
      schoolId,
      pessoaId,
      schoolId,
      null,
      { school_id: schoolId, ano_letivo_id: anoLetivoId, campos: nomes, quantidade: novos.length },
      'Catálogo de Campos de Experiência'
    )
  }

  return { inseridos: novos.length }
}

export async function alternarCampoCatalogo(
  catalogoId: string,
  ativo: boolean,
  pessoaId?: string | null
): Promise<{ id: string; ativo: boolean }> {
  const contexto = await validarAcessoCatalogo(catalogoId, 'editar', pessoaId)

  const { data, error } = await supabase
    .from('academico_campos_experiencia_catalogo')
    .update({ ativo })
    .eq('id', catalogoId)
    .select('id, ativo, school_id, ano_letivo_id')
    .single()

  if (error) throw error

  await registrar(
    'editar',
    'academico_campos_experiencia_catalogo',
    catalogoId,
    pessoaId,
    contexto.schoolId,
    { ativo: contexto.ativo },
    { ativo: data.ativo, school_id: data.school_id, ano_letivo_id: data.ano_letivo_id },
    contexto.campoNome
  )

  return { id: data.id, ativo: data.ativo === true }
}

export async function excluirCampoCatalogo(
  catalogoId: string,
  pessoaId?: string | null
): Promise<{ excluido: true }> {
  const contexto = await validarAcessoCatalogo(catalogoId, 'excluir', pessoaId)

  const { count, error: erroUso } = await supabase
    .from('academico_matriz_disciplinas')
    .select('id', { count: 'exact', head: true })
    .eq('campo_experiencia_catalogo_id', catalogoId)

  if (erroUso) throw erroUso
  if ((count || 0) > 0) {
    throw new Error('Este campo de experiência está em uso em uma matriz e não pode ser excluído. Inative-o para novas inclusões.')
  }

  const { error } = await supabase
    .from('academico_campos_experiencia_catalogo')
    .delete()
    .eq('id', catalogoId)

  if (error) throw error

  await registrar(
    'excluir',
    'academico_campos_experiencia_catalogo',
    catalogoId,
    pessoaId,
    contexto.schoolId,
    {
      id: catalogoId,
      school_id: contexto.schoolId,
      ano_letivo_id: contexto.anoLetivoId,
      campo_experiencia_id: contexto.campoExperienciaId,
      ativo: contexto.ativo,
    },
    null,
    contexto.campoNome
  )

  return { excluido: true }
}

// ============================================
// Matrizes Curriculares
// ============================================

export async function getMatrizes(
  schoolId: string | null,
  anoLetivoId?: string,
  etapaId?: string,
  pessoaId?: string | null
) {
  let escolaEfetiva = schoolId

  if (pessoaId) {
    await validarPermissao(pessoaId, 'visualizar')
    const pessoa = await contextoDaPessoa(pessoaId)
    if (!pessoa.isSuperAdmin) {
      if (!pessoa.schoolId) throw new Error('Acesso negado')
      if (schoolId && schoolId !== pessoa.schoolId) throw new Error('Acesso negado')
      escolaEfetiva = pessoa.schoolId
    }
  }

  let query = supabase
    .from('academico_matrizes_curriculares')
    .select('*, academico_etapas_ensino(etapa_nome, etapa_tipo, etapa_codigo), academico_metodos_avaliacao(nome), academico_anos_letivos(descricao)')

  if (escolaEfetiva) query = query.eq('school_id', escolaEfetiva)

  if (anoLetivoId) {
    query = query.eq('ano_letivo_id', anoLetivoId)
  }

  if (etapaId) {
    query = query.eq('etapa_ensino_id', etapaId)
  }

  const { data, error } = await query.order('created_at', { ascending: false })

  if (error) throw error
  return data as MatrizCurricular[]
}

export async function getMatriz(id: string, pessoaId?: string | null) {
  if (pessoaId) {
    await validarAcessoMatriz(id, 'visualizar', pessoaId)
  }

  const { data, error } = await supabase
    .from('academico_matrizes_curriculares')
    .select('*, academico_etapas_ensino(etapa_nome, etapa_tipo, etapa_codigo), academico_metodos_avaliacao(nome)')
    .eq('id', id)
    .single()

  if (error) throw error
  return data as MatrizCurricular
}

export async function createMatriz(matriz: Partial<MatrizCurricular>, pessoaId?: string | null) {
  const { data, error } = await supabase
    .from('academico_matrizes_curriculares')
    .insert(matriz)
    .select()
    .single()

  if (error) throw error

  await registrar('criar', 'academico_matrizes_curriculares', data.id, pessoaId, data.school_id, null, data)
  return data as MatrizCurricular
}

export async function updateMatriz(id: string, matriz: Partial<MatrizCurricular>, pessoaId?: string | null) {
  const { data: anterior } = await supabase
    .from('academico_matrizes_curriculares')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  const { data, error } = await supabase
    .from('academico_matrizes_curriculares')
    .update(matriz)
    .eq('id', id)
    .select()
    .single()

  if (error) throw error

  await registrar('editar', 'academico_matrizes_curriculares', id, pessoaId, data.school_id, anterior, data)
  return data as MatrizCurricular
}

export async function deleteMatriz(id: string, pessoaId?: string | null) {
  const { data: anterior } = await supabase
    .from('academico_matrizes_curriculares')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  const { error } = await supabase
    .from('academico_matrizes_curriculares')
    .delete()
    .eq('id', id)

  if (error) throw error

  await registrar('excluir', 'academico_matrizes_curriculares', id, pessoaId, anterior?.school_id, anterior, null)
}

export async function toggleMatrizAtiva(id: string, ativa: boolean, pessoaId?: string | null) {
  const { data: anterior } = await supabase
    .from('academico_matrizes_curriculares')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  const { data, error } = await supabase
    .from('academico_matrizes_curriculares')
    .update({ ativa })
    .eq('id', id)
    .select()
    .single()

  if (error) throw error

  await registrar('editar', 'academico_matrizes_curriculares', id, pessoaId, data.school_id, anterior, data)
  return data as MatrizCurricular
}

// ============================================
// Métodos de Avaliação
// ============================================

export async function getMetodosAvaliacao(schoolId: string | null) {
  let query = supabase
    .from('academico_metodos_avaliacao')
    .select('*')

  if (schoolId) query = query.eq('school_id', schoolId)

  const { data, error } = await query.order('nome')

  if (error) throw error
  return data as MetodoAvaliacao[]
}

// ============================================
// Disciplinas
// ============================================

export async function getDisciplinas(schoolId: string | null, tipoEnsino?: string) {
  let query = supabase
    .from('academico_disciplinas')
    .select('*')
    .eq('ativo', true)
    .order('nome')

  if (schoolId) query = query.eq('school_id', schoolId)

  if (tipoEnsino && tipoEnsino !== 'todos') {
    query = query.or(`tipo_ensino.eq.${tipoEnsino},tipo_ensino.eq.todos`)
  }

  const { data, error } = await query

  if (error) throw error
  return data as Disciplina[]
}

// ============================================
// Objetivos de Aprendizagem — Educação Infantil
// ============================================

export async function getObjetivosAprendizagemInfantil(
  campoExperienciaOficialId: string,
  etapaEnsinoId: string,
  schoolId: string,
  pessoaId?: string | null
): Promise<ObjetivoAprendizagemInfantil[]> {
  await validarAcessoEscola(schoolId, 'visualizar', pessoaId)

  const { data: campo, error: erroCampo } = await supabase
    .from('bncc_campos_experiencia')
    .select('id, nome')
    .eq('id', campoExperienciaOficialId)
    .maybeSingle()

  if (erroCampo) throw erroCampo
  if (!campo) throw new Error('Campo de experiência não encontrado')

  const { data: etapa, error: erroEtapa } = await supabase
    .from('academico_etapas_ensino')
    .select('id, school_id, etapa_codigo, etapa_nome, etapa_tipo')
    .eq('id', etapaEnsinoId)
    .maybeSingle()

  if (erroEtapa) throw erroEtapa
  if (!etapa || etapa.school_id !== schoolId) {
    throw new Error('Etapa de ensino não pertence à escola informada')
  }
  if (!ehEtapaInfantil(etapa)) {
    throw new Error('Esta etapa não pertence à Educação Infantil')
  }

  return objetivosPorCampoEEtapa(campo.id, etapasBnccDaMatriz(etapa))
}

// ============================================
// Períodos da Matriz
// ============================================

export async function getPeriodos(matrizId: string, pessoaId?: string | null) {
  if (pessoaId) {
    await validarAcessoMatriz(matrizId, 'visualizar', pessoaId)
  }

  const { data, error } = await supabase
    .from('academico_matriz_periodos')
    .select('*')
    .eq('matriz_id', matrizId)
    .order('periodo_ordem')

  if (error) throw error
  return data as PeriodoMatriz[]
}

// Resumo batch p/ listagem: períodos por matriz + itens (disciplinas ou campos)
// por período + contagem por matriz. 2 queries, sem N+1 na expansão.
export async function getResumoMatrizes(
  matrizIds: string[],
  pessoaId?: string | null
): Promise<{
  periodosPorMatriz: Record<string, { id: string; nome: string }[]>
  disciplinasPorPeriodo: Record<string, {
    id: string
    nome: string
    tipo_item: TipoItemMatriz
    campo_experiencia_catalogo_id: string | null
  }[]>
  contagemPorMatriz: Record<string, number>
}> {
  const vazio = { periodosPorMatriz: {}, disciplinasPorPeriodo: {}, contagemPorMatriz: {} }
  if (!matrizIds.length) return vazio

  if (pessoaId) {
    await validarPermissao(pessoaId, 'visualizar')
    const pessoa = await contextoDaPessoa(pessoaId)
    if (!pessoa.isSuperAdmin) {
      const { data: matrizesEscopo, error: erroEscopo } = await supabase
        .from('academico_matrizes_curriculares')
        .select('id, school_id')
        .in('id', matrizIds)

      if (erroEscopo) throw erroEscopo
      if ((matrizesEscopo || []).some(m => m.school_id !== pessoa.schoolId)) {
        throw new Error('Acesso negado')
      }
    }
  }

  const { data: periodos, error: errP } = await supabase
    .from('academico_matriz_periodos')
    .select('id, matriz_id, periodo_ordem, periodo_nome')
    .in('matriz_id', matrizIds)
    .order('periodo_ordem')
  if (errP) throw errP

  const periodosPorMatriz: Record<string, { id: string; nome: string }[]> = {}
  for (const m of matrizIds) periodosPorMatriz[m] = []
  for (const p of (periodos || []) as any[]) {
    periodosPorMatriz[p.matriz_id]?.push({ id: p.id, nome: p.periodo_nome || `${p.periodo_ordem}º Período` })
  }

  const pids = ((periodos || []) as any[]).map(p => p.id)
  const disciplinasPorPeriodo: Record<string, {
    id: string
    nome: string
    tipo_item: TipoItemMatriz
    campo_experiencia_catalogo_id: string | null
  }[]> = {}
  const contagemPorMatriz: Record<string, number> = {}
  for (const m of matrizIds) contagemPorMatriz[m] = 0
  if (pids.length > 0) {
    const { data: discs, error: errD } = await supabase
      .from('academico_matriz_disciplinas')
      .select('id, periodo_id, disciplina_id, campo_experiencia_catalogo_id, academico_disciplinas(nome), catalogo:academico_campos_experiencia_catalogo(campo:bncc_campos_experiencia(nome))')
      .in('periodo_id', pids)
      .order('created_at')
    if (errD) throw errD
    const periodoDeMatriz = new Map(((periodos || []) as any[]).map(p => [p.id, p.matriz_id]))
    for (const d of (discs || []) as any[]) {
      const campoBruto = d.catalogo
      const catalogo = Array.isArray(campoBruto) ? campoBruto[0] : campoBruto
      const campoOficialBruto = catalogo?.campo
      const campoOficial = Array.isArray(campoOficialBruto) ? campoOficialBruto[0] : campoOficialBruto
      const tipoItem: TipoItemMatriz = d.campo_experiencia_catalogo_id ? 'campo_experiencia' : 'disciplina'
      const nome = tipoItem === 'campo_experiencia'
        ? campoOficial?.nome || d.campo_experiencia_catalogo_id
        : d.academico_disciplinas?.nome || d.disciplina_id

      if (!disciplinasPorPeriodo[d.periodo_id]) disciplinasPorPeriodo[d.periodo_id] = []
      disciplinasPorPeriodo[d.periodo_id].push({
        id: d.id,
        nome,
        tipo_item: tipoItem,
        campo_experiencia_catalogo_id: d.campo_experiencia_catalogo_id || null,
      })
      const mid = periodoDeMatriz.get(d.periodo_id)
      if (mid) contagemPorMatriz[mid] = (contagemPorMatriz[mid] || 0) + 1
    }
  }
  return { periodosPorMatriz, disciplinasPorPeriodo, contagemPorMatriz }
}

export async function createPeriodos(matrizId: string, quantidade: number, nomes: string[], pessoaId?: string | null) {
  const periodos = Array.from({ length: quantidade }, (_, i) => ({
    matriz_id: matrizId,
    periodo_ordem: i + 1,
    periodo_nome: nomes[i] || `${i + 1}º Período`
  }))

  const { data, error } = await supabase
    .from('academico_matriz_periodos')
    .insert(periodos)
    .select()

  if (error) throw error

  const schoolId = await escolaDaMatriz(matrizId)
  const matrizNome = await nomeMatriz(matrizId)
  await registrar(
    'criar',
    'academico_matriz_periodos',
    matrizId,
    pessoaId,
    schoolId,
    null,
    { quantidade, periodos: periodos.map(p => p.periodo_nome) },
    matrizNome
  )
  return data as PeriodoMatriz[]
}

// ============================================
// Disciplinas da Matriz
// ============================================

export async function getDisciplinasPorPeriodo(
  periodoId: string,
  pessoaId?: string | null
): Promise<DisciplinaMatriz[]> {
  if (pessoaId) {
    await validarAcessoPeriodo(periodoId, 'visualizar', pessoaId)
  }

  const { data, error } = await supabase
    .from('academico_matriz_disciplinas')
    .select(`
      *,
      academico_disciplinas(nome, nome_abreviado, componente),
      catalogo:academico_campos_experiencia_catalogo(
        id, campo_experiencia_id, ativo,
        campo:bncc_campos_experiencia(nome, sigla)
      ),
      academico_matriz_habilidades_bncc(habilidade_codigo),
      academico_matriz_habilidades_manuais(codigo, descricao)
    `)
    .eq('periodo_id', periodoId)
    .order('created_at')

  if (error) throw error

  // Aliases esperados pelo form de edição (openDiscModal): bncc_habilidades / habilidades_manuais
  return (data || []).map((d: any) => {
    const catalogoBruto = d.catalogo
    const catalogo = Array.isArray(catalogoBruto) ? catalogoBruto[0] : catalogoBruto
    const campoBruto = catalogo?.campo
    const campo = Array.isArray(campoBruto) ? campoBruto[0] : campoBruto
    return {
      ...d,
      tipo_item: d.campo_experiencia_catalogo_id ? 'campo_experiencia' : 'disciplina',
      campo_experiencia_id: catalogo?.campo_experiencia_id || null,
      campo_experiencia_nome: campo?.nome || null,
      campo_experiencia_sigla: campo?.sigla || null,
      bncc_habilidades: (d.academico_matriz_habilidades_bncc || []).map((h: any) => ({
        codigo_bncc: h.habilidade_codigo,
        habilidade_codigo: h.habilidade_codigo,
      })),
      habilidades_manuais: d.academico_matriz_habilidades_manuais || [],
    }
  }) as DisciplinaMatriz[]
}

export async function createDisciplinaMatriz(
  payload: ItemMatrizPayload,
  pessoaId?: string | null
): Promise<DisciplinaMatriz> {
  const contexto = await validarAcessoPeriodo(payload.periodo_id, 'editar', pessoaId)

  const disciplinaId = payload.disciplina_id || null
  const campoCatalogoId = payload.campo_experiencia_catalogo_id || null
  if ((!disciplinaId && !campoCatalogoId) || (disciplinaId && campoCatalogoId)) {
    throw new Error('Informe uma disciplina ou um campo de experiência, mas não ambos')
  }

  const campo = !!campoCatalogoId
  if (campo && !contexto.infantil) {
    throw new Error('Campos de experiência só podem ser usados em matrizes de Educação Infantil')
  }
  if (!campo && contexto.infantil) {
    throw new Error('Disciplinas não podem ser usadas em matrizes de Educação Infantil')
  }

  let nome = 'Disciplina'
  if (campo) {
    const catalogo = await contextoDoCatalogo(campoCatalogoId!)
    if (catalogo.schoolId !== contexto.schoolId || catalogo.anoLetivoId !== contexto.anoLetivoId) {
      throw new Error('Este campo de experiência pertence a outra escola ou ano letivo')
    }
    if (!catalogo.ativo) {
      throw new Error('Selecione um campo de experiência ativo para este ano letivo')
    }
    nome = catalogo.campoNome
  } else {
    const disciplina = await disciplinaDaEscola(disciplinaId!, contexto.schoolId, true)
    nome = disciplina.nome
  }

  const cargas = {
    regular: Number(payload.carga_horaria_regular_minutos || 0),
    integral: Number(payload.carga_horaria_integral_minutos || 0),
  }
  validarCargasDoItem(cargas, contexto, campo)

  let duplicidade = supabase
    .from('academico_matriz_disciplinas')
    .select('id')
    .eq('periodo_id', payload.periodo_id)

  duplicidade = campo
    ? duplicidade.eq('campo_experiencia_catalogo_id', campoCatalogoId!)
    : duplicidade.eq('disciplina_id', disciplinaId!)

  const { data: existente, error: erroDuplicidade } = await duplicidade.maybeSingle()
  if (erroDuplicidade) throw erroDuplicidade
  if (existente) throw new Error(mensagemDuplicidade(campo))

  const insert = {
    periodo_id: payload.periodo_id,
    disciplina_id: campo ? null : disciplinaId,
    campo_experiencia_catalogo_id: campo ? campoCatalogoId : null,
    tipo_disciplina: campo ? 'base_comum' : (payload.tipo_disciplina || 'base_comum'),
    desconsidera_reprovacao: campo ? false : (payload.desconsidera_reprovacao ?? false),
    nao_reprova_nota: campo ? false : (payload.nao_reprova_nota ?? false),
    nao_reprova_frequencia: campo ? false : (payload.nao_reprova_frequencia ?? false),
    carga_horaria_regular_minutos: cargas.regular,
    carga_horaria_integral_minutos: cargas.integral,
  }

  const { data, error } = await supabase
    .from('academico_matriz_disciplinas')
    .insert(insert)
    .select()
    .single()

  if (error) throw error

  await registrar(
    'criar',
    'academico_matriz_disciplinas',
    data.id,
    pessoaId,
    contexto.schoolId,
    null,
    { ...data, tipo_item: campo ? 'campo_experiencia' : 'disciplina', item_nome: nome },
    nome
  )

  return data as DisciplinaMatriz
}

export async function deleteDisciplinaMatriz(id: string, pessoaId?: string | null): Promise<void> {
  const { data: anterior, error: erroAnterior } = await supabase
    .from('academico_matriz_disciplinas')
    .select(`
      *,
      academico_disciplinas(nome),
      catalogo:academico_campos_experiencia_catalogo(campo:bncc_campos_experiencia(nome))
    `)
    .eq('id', id)
    .maybeSingle()

  if (erroAnterior) throw erroAnterior
  if (!anterior) throw new Error('Item da matriz não encontrado')

  const contexto = await validarAcessoPeriodo(anterior.periodo_id, 'excluir', pessoaId)
  const catalogoBruto = (anterior as any).catalogo
  const catalogo = Array.isArray(catalogoBruto) ? catalogoBruto[0] : catalogoBruto
  const campoBruto = catalogo?.campo
  const campo = Array.isArray(campoBruto) ? campoBruto[0] : campoBruto
  const nome = anterior.campo_experiencia_catalogo_id
    ? campo?.nome || 'Campo de Experiência'
    : (anterior as any).academico_disciplinas?.nome || anterior.disciplina_id

  await supabase.from('academico_matriz_habilidades_bncc').delete().eq('matriz_disciplina_id', id)
  await supabase.from('academico_matriz_habilidades_manuais').delete().eq('matriz_disciplina_id', id)

  const { error } = await supabase
    .from('academico_matriz_disciplinas')
    .delete()
    .eq('id', id)

  if (error) throw error

  await registrar(
    'excluir',
    'academico_matriz_disciplinas',
    id,
    pessoaId,
    contexto.schoolId,
    {
      ...anterior,
      tipo_item: anterior.campo_experiencia_catalogo_id ? 'campo_experiencia' : 'disciplina',
      item_nome: nome,
    },
    null,
    nome
  )
}

export async function updateDisciplinaMatriz(
  id: string,
  payload: Partial<ItemMatrizPayload>,
  pessoaId?: string | null
): Promise<void> {
  const { data: anterior, error: erroAnterior } = await supabase
    .from('academico_matriz_disciplinas')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (erroAnterior) throw erroAnterior
  if (!anterior) throw new Error('Item da matriz não encontrado')

  const contexto = await validarAcessoPeriodo(anterior.periodo_id, 'editar', pessoaId)
  if (payload.periodo_id && payload.periodo_id !== anterior.periodo_id) {
    throw new Error('Não é permitido mover o item para outro período')
  }

  const eraCampo = !!anterior.campo_experiencia_catalogo_id
  const temDisciplinaNova = payload.disciplina_id !== undefined && payload.disciplina_id !== null
  const temCampoNovo = payload.campo_experiencia_catalogo_id !== undefined && payload.campo_experiencia_catalogo_id !== null

  if (eraCampo && temDisciplinaNova) {
    throw new Error('Não é permitido trocar um campo de experiência por uma disciplina')
  }
  if (!eraCampo && temCampoNovo) {
    throw new Error('Não é permitido trocar uma disciplina por um campo de experiência')
  }

  const campo = eraCampo
  const campoCatalogoId = campo
    ? (payload.campo_experiencia_catalogo_id ?? anterior.campo_experiencia_catalogo_id)
    : null
  const disciplinaId = campo
    ? null
    : (payload.disciplina_id ?? anterior.disciplina_id)

  if ((!disciplinaId && !campoCatalogoId) || (disciplinaId && campoCatalogoId)) {
    throw new Error('Informe uma disciplina ou um campo de experiência, mas não ambos')
  }

  let nome = 'Disciplina'
  if (campo) {
    const catalogo = await contextoDoCatalogo(campoCatalogoId!)
    if (catalogo.schoolId !== contexto.schoolId || catalogo.anoLetivoId !== contexto.anoLetivoId) {
      throw new Error('Este campo de experiência pertence a outra escola ou ano letivo')
    }
    if (campoCatalogoId !== anterior.campo_experiencia_catalogo_id && !catalogo.ativo) {
      throw new Error('Selecione um campo de experiência ativo para este ano letivo')
    }
    nome = catalogo.campoNome
  } else {
    const trocouDisciplina = disciplinaId !== anterior.disciplina_id
    const disciplina = await disciplinaDaEscola(disciplinaId!, contexto.schoolId, trocouDisciplina)
    nome = disciplina.nome
  }

  const cargas = {
    regular: Number(payload.carga_horaria_regular_minutos ?? anterior.carga_horaria_regular_minutos ?? 0),
    integral: Number(payload.carga_horaria_integral_minutos ?? anterior.carga_horaria_integral_minutos ?? 0),
  }
  validarCargasDoItem(cargas, contexto, campo)

  const update = {
    disciplina_id: disciplinaId,
    campo_experiencia_catalogo_id: campoCatalogoId,
    tipo_disciplina: campo ? 'base_comum' : (payload.tipo_disciplina || anterior.tipo_disciplina || 'base_comum'),
    desconsidera_reprovacao: campo
      ? false
      : (payload.desconsidera_reprovacao ?? anterior.desconsidera_reprovacao ?? false),
    nao_reprova_nota: campo ? false : (payload.nao_reprova_nota ?? anterior.nao_reprova_nota ?? false),
    nao_reprova_frequencia: campo
      ? false
      : (payload.nao_reprova_frequencia ?? anterior.nao_reprova_frequencia ?? false),
    carga_horaria_regular_minutos: cargas.regular,
    carga_horaria_integral_minutos: cargas.integral,
  }

  const { error } = await supabase
    .from('academico_matriz_disciplinas')
    .update(update)
    .eq('id', id)

  if (error) throw error

  await registrar(
    'editar',
    'academico_matriz_disciplinas',
    id,
    pessoaId,
    contexto.schoolId,
    {
      ...anterior,
      tipo_item: campo ? 'campo_experiencia' : 'disciplina',
      item_nome: nome,
    },
    {
      ...update,
      tipo_item: campo ? 'campo_experiencia' : 'disciplina',
      item_nome: nome,
    },
    nome
  )
}

export async function substituirHabilidades(
  itemId: string,
  bnccCodigos: string[],
  manuais: { codigo: string; descricao: string }[],
  pessoaId?: string | null
) {
  const { data: anterior, error: erroAnterior } = await supabase
    .from('academico_matriz_disciplinas')
    .select(`
      *,
      academico_disciplinas(nome),
      catalogo:academico_campos_experiencia_catalogo(
        campo_experiencia_id,
        campo:bncc_campos_experiencia(nome)
      )
    `)
    .eq('id', itemId)
    .maybeSingle()

  if (erroAnterior) throw erroAnterior
  if (!anterior) throw new Error('Item da matriz não encontrado')

  const contexto = await validarAcessoPeriodo(anterior.periodo_id, 'editar', pessoaId)
  const catalogoBruto = (anterior as any).catalogo
  const catalogo = Array.isArray(catalogoBruto) ? catalogoBruto[0] : catalogoBruto
  const campoBruto = catalogo?.campo
  const campo = Array.isArray(campoBruto) ? campoBruto[0] : campoBruto
  const ehCampo = !!anterior.campo_experiencia_catalogo_id
  const nome = ehCampo
    ? campo?.nome || 'Campo de Experiência'
    : (anterior as any).academico_disciplinas?.nome || anterior.disciplina_id

  const codigos = [...new Set((bnccCodigos || []).filter(Boolean))]
  if (ehCampo) {
    const objetivos = await objetivosPorCampoEEtapa(catalogo?.campo_experiencia_id, contexto.etapasBncc)
    const permitidos = new Set(objetivos.map(o => o.codigo_bncc))
    if (codigos.some(c => !permitidos.has(c))) {
      throw new Error('Um ou mais objetivos não pertencem a este campo de experiência e etapa')
    }
  }

  const [{ data: habilidadesAnteriores }, { data: manuaisAnteriores }] = await Promise.all([
    supabase
      .from('academico_matriz_habilidades_bncc')
      .select('habilidade_codigo')
      .eq('matriz_disciplina_id', itemId),
    supabase
      .from('academico_matriz_habilidades_manuais')
      .select('codigo, descricao')
      .eq('matriz_disciplina_id', itemId),
  ])

  await Promise.all([
    supabase.from('academico_matriz_habilidades_bncc').delete().eq('matriz_disciplina_id', itemId),
    supabase.from('academico_matriz_habilidades_manuais').delete().eq('matriz_disciplina_id', itemId),
  ])

  if (codigos.length > 0) {
    const { error: err1 } = await supabase
      .from('academico_matriz_habilidades_bncc')
      .insert(codigos.map(c => ({ matriz_disciplina_id: itemId, habilidade_codigo: c })))

    if (err1) throw err1
  }

  if (manuais.length > 0) {
    const { error: err2 } = await supabase
      .from('academico_matriz_habilidades_manuais')
      .insert(manuais.map(h => ({ matriz_disciplina_id: itemId, codigo: h.codigo, descricao: h.descricao })))

    if (err2) throw err2
  }

  await registrar(
    'editar',
    'academico_matriz_disciplinas',
    itemId,
    pessoaId,
    contexto.schoolId,
    {
      tipo_item: ehCampo ? 'campo_experiencia' : 'disciplina',
      item_nome: nome,
      habilidades_bncc: habilidadesAnteriores || [],
      habilidades_manuais: manuaisAnteriores || [],
    },
    {
      tipo_item: ehCampo ? 'campo_experiencia' : 'disciplina',
      item_nome: nome,
      habilidades_bncc: codigos,
      habilidades_manuais: manuais,
    },
    nome
  )
}

// ============================================
// Habilidades BNCC
// ============================================

export async function getHabilidadesBNCC(disciplinaId: string) {
  const { data, error } = await supabase
    .from('academico_matriz_habilidades_bncc')
    .select('*')
    .eq('matriz_disciplina_id', disciplinaId)

  if (error) throw error
  return data as any[]
}

export async function addHabilidadeBNCC(disciplinaId: string, habilidadeCodigo: string, pessoaId?: string | null) {
  const { data, error } = await supabase
    .from('academico_matriz_habilidades_bncc')
    .insert({ matriz_disciplina_id: disciplinaId, habilidade_codigo: habilidadeCodigo })
    .select()
    .single()

  if (error) throw error

  const { data: md } = await supabase
    .from('academico_matriz_disciplinas')
    .select('periodo_id')
    .eq('id', disciplinaId)
    .maybeSingle()

  const schoolId = md?.periodo_id ? await escolaDaDisciplinaMatriz(md.periodo_id) : null
  const nome = await nomeDisciplina(disciplinaId)
  await registrar('criar', 'academico_matriz_habilidades_bncc', data.id, pessoaId, schoolId, null, data, nome)
  return data
}

export async function removeHabilidadeBNCC(id: string, pessoaId?: string | null) {
  const { data: anterior } = await supabase
    .from('academico_matriz_habilidades_bncc')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  const { error } = await supabase
    .from('academico_matriz_habilidades_bncc')
    .delete()
    .eq('id', id)

  if (error) throw error

  const { data: md } = await supabase
    .from('academico_matriz_disciplinas')
    .select('periodo_id')
    .eq('id', anterior?.matriz_disciplina_id)
    .maybeSingle()

  const schoolId = md?.periodo_id ? await escolaDaDisciplinaMatriz(md.periodo_id) : null
  await registrar(
    'excluir',
    'academico_matriz_habilidades_bncc',
    id,
    pessoaId,
    schoolId,
    anterior,
    null,
    (anterior?.habilidade_codigo as string) || null
  )
}

// ============================================
// Habilidades Manuais
// ============================================

export async function getHabilidadesManuais(disciplinaId: string) {
  const { data, error } = await supabase
    .from('academico_matriz_habilidades_manuais')
    .select('*')
    .eq('matriz_disciplina_id', disciplinaId)
    .order('created_at')

  if (error) throw error
  return data as any[]
}

export async function addHabilidadeManual(disciplinaId: string, codigo: string, descricao: string, pessoaId?: string | null) {
  const { data, error } = await supabase
    .from('academico_matriz_habilidades_manuais')
    .insert({ matriz_disciplina_id: disciplinaId, codigo, descricao })
    .select()
    .single()

  if (error) throw error

  const { data: md } = await supabase
    .from('academico_matriz_disciplinas')
    .select('periodo_id')
    .eq('id', disciplinaId)
    .maybeSingle()

  const schoolId = md?.periodo_id ? await escolaDaDisciplinaMatriz(md.periodo_id) : null
  await registrar('criar', 'academico_matriz_habilidades_manuais', data.id, pessoaId, schoolId, null, data, codigo)
  return data
}

export async function removeHabilidadeManual(id: string, pessoaId?: string | null) {
  const { data: anterior } = await supabase
    .from('academico_matriz_habilidades_manuais')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  const { error } = await supabase
    .from('academico_matriz_habilidades_manuais')
    .delete()
    .eq('id', id)

  if (error) throw error

  const { data: md } = await supabase
    .from('academico_matriz_disciplinas')
    .select('periodo_id')
    .eq('id', anterior?.matriz_disciplina_id)
    .maybeSingle()

  const schoolId = md?.periodo_id ? await escolaDaDisciplinaMatriz(md.periodo_id) : null
  await registrar(
    'excluir',
    'academico_matriz_habilidades_manuais',
    id,
    pessoaId,
    schoolId,
    anterior,
    null,
    (anterior?.codigo as string) || null
  )
}

// ============================================
// Replicar disciplinas para outros períodos
// ============================================

export async function replicarDisciplinas(
  matrizId: string,
  periodoOrigemId: string,
  periodoDestinoIds: string[],
  pessoaId?: string | null
) {
  const contexto = await validarAcessoMatriz(matrizId, 'editar', pessoaId)
  const destinos = [...new Set((periodoDestinoIds || []).filter(id => id && id !== periodoOrigemId))]

  const idsPeriodos = [periodoOrigemId, ...destinos]
  const { data: periodosDaMatriz, error: erroPeriodos } = await supabase
    .from('academico_matriz_periodos')
    .select('id, matriz_id')
    .in('id', idsPeriodos)

  if (erroPeriodos) throw erroPeriodos

  const matrizDoPeriodo = new Map(((periodosDaMatriz || []) as any[]).map(p => [p.id, p.matriz_id]))
  if (matrizDoPeriodo.get(periodoOrigemId) !== matrizId) {
    throw new Error('Período de origem não pertence à matriz')
  }
  if (destinos.some(id => matrizDoPeriodo.get(id) !== matrizId)) {
    throw new Error('Período de destino não pertence à matriz')
  }

  const { data: itensOrigem, error: errorBusca } = await supabase
    .from('academico_matriz_disciplinas')
    .select('*')
    .eq('periodo_id', periodoOrigemId)

  if (errorBusca) throw errorBusca

  const itens = ((itensOrigem || []) as any[]).filter(d =>
    contexto.infantil ? !!d.campo_experiencia_catalogo_id : !d.campo_experiencia_catalogo_id
  )
  if (!itens.length) return true

  const origemIds = itens.map(d => d.id)
  const [{ data: bnccOrigem, error: erroBncc }, { data: manuaisOrigem, error: erroManuais }] = await Promise.all([
    supabase
      .from('academico_matriz_habilidades_bncc')
      .select('matriz_disciplina_id, habilidade_codigo')
      .in('matriz_disciplina_id', origemIds),
    supabase
      .from('academico_matriz_habilidades_manuais')
      .select('matriz_disciplina_id, codigo, descricao')
      .in('matriz_disciplina_id', origemIds),
  ])

  if (erroBncc) throw erroBncc
  if (erroManuais) throw erroManuais

  const bnccPorItem = new Map<string, any[]>()
  for (const h of (bnccOrigem || []) as any[]) {
    if (!bnccPorItem.has(h.matriz_disciplina_id)) bnccPorItem.set(h.matriz_disciplina_id, [])
    bnccPorItem.get(h.matriz_disciplina_id)!.push(h)
  }
  const manuaisPorItem = new Map<string, any[]>()
  for (const h of (manuaisOrigem || []) as any[]) {
    if (!manuaisPorItem.has(h.matriz_disciplina_id)) manuaisPorItem.set(h.matriz_disciplina_id, [])
    manuaisPorItem.get(h.matriz_disciplina_id)!.push(h)
  }

  for (const periodoDestinoId of destinos) {
    const { data: existentes, error: erroExistentes } = await supabase
      .from('academico_matriz_disciplinas')
      .select('id')
      .eq('periodo_id', periodoDestinoId)

    if (erroExistentes) throw erroExistentes
    if (existentes?.length) {
      const ids = existentes.map(d => d.id)
      await supabase.from('academico_matriz_habilidades_bncc').delete().in('matriz_disciplina_id', ids)
      await supabase.from('academico_matriz_habilidades_manuais').delete().in('matriz_disciplina_id', ids)

      const { error: erroDelete } = await supabase
        .from('academico_matriz_disciplinas')
        .delete()
        .in('id', ids)

      if (erroDelete) throw erroDelete
    }

    const novosItens = itens.map(d => ({
      periodo_id: periodoDestinoId,
      disciplina_id: d.disciplina_id,
      campo_experiencia_catalogo_id: d.campo_experiencia_catalogo_id,
      desconsidera_reprovacao: d.desconsidera_reprovacao,
      nao_reprova_nota: d.nao_reprova_nota ?? d.desconsidera_reprovacao ?? false,
      nao_reprova_frequencia: d.nao_reprova_frequencia ?? d.desconsidera_reprovacao ?? false,
      carga_horaria_regular_minutos: d.carga_horaria_regular_minutos,
      carga_horaria_integral_minutos: d.carga_horaria_integral_minutos,
      tipo_disciplina: d.tipo_disciplina,
    }))

    const { data: inseridas, error: errorInsert } = await supabase
      .from('academico_matriz_disciplinas')
      .insert(novosItens)
      .select()

    if (errorInsert) throw errorInsert

    const destinoPorChave = new Map<string, string>()
    for (const destino of (inseridas || []) as any[]) {
      const chave = destino.campo_experiencia_catalogo_id || destino.disciplina_id
      if (chave) destinoPorChave.set(chave, destino.id)
    }

    const novosBncc: { matriz_disciplina_id: string; habilidade_codigo: string }[] = []
    const novosManuais: { matriz_disciplina_id: string; codigo: string; descricao: string }[] = []

    for (const origem of itens) {
      const chave = origem.campo_experiencia_catalogo_id || origem.disciplina_id
      const destinoId = chave ? destinoPorChave.get(chave) : null
      if (!destinoId) continue

      for (const h of bnccPorItem.get(origem.id) || []) {
        novosBncc.push({ matriz_disciplina_id: destinoId, habilidade_codigo: h.habilidade_codigo })
      }
      for (const h of manuaisPorItem.get(origem.id) || []) {
        novosManuais.push({ matriz_disciplina_id: destinoId, codigo: h.codigo, descricao: h.descricao })
      }
    }

    if (novosBncc.length > 0) {
      const { error } = await supabase.from('academico_matriz_habilidades_bncc').insert(novosBncc)
      if (error) throw error
    }
    if (novosManuais.length > 0) {
      const { error } = await supabase.from('academico_matriz_habilidades_manuais').insert(novosManuais)
      if (error) throw error
    }
  }

  const matrizNome = await nomeMatriz(matrizId)
  await registrar(
    'criar',
    'academico_matriz_disciplinas',
    matrizId,
    pessoaId,
    contexto.schoolId,
    null,
    {
      origem_periodo_id: periodoOrigemId,
      periodos_destino: destinos,
      quantidade_itens: itens.length,
      quantidade_campos: itens.filter(d => !!d.campo_experiencia_catalogo_id).length,
      quantidade_disciplinas: itens.filter(d => !d.campo_experiencia_catalogo_id).length,
    },
    matrizNome
  )

  return true
}

// ============================================
// Buscar habilidades BNCC do sistema
// ============================================

export async function getHabilidadesBNCCSistema(tipoEnsino?: string, componente?: string) {
  let query = supabase
    .from('bncc_objetivos')
    .select('codigo_bncc, descricao, tipo_ensino, campo_experiencia')
    .order('codigo_bncc')

  if (tipoEnsino) {
    query = query.eq('tipo_ensino', tipoEnsino)
  }

  if (componente) {
    query = query.like('campo_experiencia', `%${componente}%`)
  }

  const { data, error } = await query.limit(100)

  if (error) throw error
  return data as any[]
}

// ============================================
// Buscar habilidades BNCC por disciplina + etapa
// ============================================

function normalizarDisciplina(nome: string): string {
  return (nome || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

type AreaBnccMedio = 'linguagens' | 'matematica' | 'ciencias_natureza' | 'ciencias_humanas' | 'computacao'

type DisciplinaInfoBncc = {
  area_codigo?: number | null
  codigo_inep?: number | null
  componente?: string | null
}

const AREA_BNCC_MEDIO_POR_NOME: Record<string, AreaBnccMedio> = {
  'linguagens e suas tecnologias': 'linguagens',
  'matematica e suas tecnologias': 'matematica',
  'ciencias da natureza e suas tecnologias': 'ciencias_natureza',
  'ciencias humanas e sociais aplicadas': 'ciencias_humanas',
  'computacao': 'computacao',
}

// Códigos INEP (2 dígitos) das áreas/componentes do Ensino Médio
const AREA_BNCC_MEDIO_POR_CODIGO_INEP: Record<number, AreaBnccMedio> = {
  1: 'ciencias_natureza',
  2: 'ciencias_natureza',
  3: 'matematica',
  4: 'ciencias_natureza',
  5: 'ciencias_natureza',
  6: 'linguagens',
  7: 'linguagens',
  8: 'linguagens',
  9: 'linguagens',
  10: 'linguagens',
  11: 'linguagens',
  12: 'ciencias_humanas',
  13: 'ciencias_humanas',
  14: 'ciencias_humanas',
  16: 'computacao',
  23: 'linguagens',
  27: 'linguagens',
  28: 'ciencias_humanas',
  29: 'ciencias_humanas',
  30: 'linguagens',
  31: 'linguagens',
}

// IDs da tabela academico_areas (1..5)
const AREA_BNCC_MEDIO_POR_AREA_CODIGO: Record<number, AreaBnccMedio> = {
  1: 'linguagens',
  2: 'matematica',
  3: 'ciencias_natureza',
  4: 'ciencias_humanas',
}

const AREA_BNCC_MEDIO_POR_COMPONENTE: Record<string, AreaBnccMedio> = {
  linguagens: 'linguagens',
  arte: 'linguagens',
  educacao_fisica: 'linguagens',
  matematica: 'matematica',
  ciencias_natureza: 'ciencias_natureza',
  ciencias_humanas: 'ciencias_humanas',
}

function resolverAreaBnccMedio(disciplinaNome: string, info?: DisciplinaInfoBncc): AreaBnccMedio | null {
  const codigoInep = info?.codigo_inep != null ? Number(info.codigo_inep) : null
  if (codigoInep != null && !Number.isNaN(codigoInep) && codigoInep > 0) {
    return AREA_BNCC_MEDIO_POR_CODIGO_INEP[codigoInep] || null
  }

  const areaCodigo = info?.area_codigo != null ? Number(info.area_codigo) : null
  if (areaCodigo != null && !Number.isNaN(areaCodigo) && AREA_BNCC_MEDIO_POR_AREA_CODIGO[areaCodigo]) {
    return AREA_BNCC_MEDIO_POR_AREA_CODIGO[areaCodigo]
  }

  const componente = (info?.componente || '').toLowerCase()
  if (AREA_BNCC_MEDIO_POR_COMPONENTE[componente]) {
    return AREA_BNCC_MEDIO_POR_COMPONENTE[componente]
  }

  const nome = normalizarDisciplina(disciplinaNome)
  if (nome.includes('informatica') || nome.includes('computacao') || nome.includes('robotica')) return 'computacao'
  if (nome.includes('matematica')) return 'matematica'
  if (nome.includes('quimica') || nome.includes('fisica') || nome.includes('biologia') || nome.includes('ciencias')) return 'ciencias_natureza'
  if (nome.includes('historia') || nome.includes('geografia') || nome.includes('filosofia') || nome.includes('sociologia')) return 'ciencias_humanas'
  if (nome.includes('portugues') || nome.includes('literatura') || nome.includes('arte') || nome.includes('educacao fisica') || nome.includes('lingua') || nome.includes('libras')) return 'linguagens'
  return null
}

function ehDisciplinaLinguaPortuguesa(disciplinaNome: string, info?: DisciplinaInfoBncc): boolean {
  const codigoInep = info?.codigo_inep != null ? Number(info.codigo_inep) : null
  if (codigoInep === 6 || codigoInep === 31) return true
  const nome = normalizarDisciplina(disciplinaNome)
  return nome.includes('lingua portuguesa') || nome.includes('literatura portuguesa') || nome === 'portugues'
}

export async function getHabilidadesBNCCPorDisciplinaEtapa(
  disciplinaNome: string,
  etapaEnsino: string,
  disciplinaInfo?: DisciplinaInfoBncc
) {
  // Mapear etapa_tipo do sistema para os valores usados nas tabelas BNCC
  const etapaDB = etapaEnsino === 'fundamental_inicial' ? 'anos_iniciais'
    : etapaEnsino === 'fundamental_final' ? 'anos_finais'
    : etapaEnsino === 'infantil' ? 'infantil'
    : etapaEnsino === 'medio' ? 'medio'
    : etapaEnsino

  // Infantil: dados estão na tabela bncc_objetivos (estrutura plana)
  if (etapaDB === 'infantil') {
    let queryInf = supabase
      .from('bncc_objetivos')
    .select('codigo_bncc, descricao, campo_experiencia, etapa, faixa_etaria')
      .eq('tipo_ensino', 'infantil')
      .order('codigo_bncc')

    if (disciplinaNome) {
      queryInf = queryInf.like('campo_experiencia', `%${disciplinaNome}%`)
    }

    const { data, error } = await queryInf.limit(200)
    if (error) throw error

    return ((data as any[]) || []).map(h => ({
      codigo_bncc: h.codigo_bncc,
      descricao: h.descricao,
      unidade_tematica: h.campo_experiencia,
      objeto_conhecimento: h.faixa_etaria,
    }))
  }

  // Medio: dados estão na tabela bncc_habilidades_medio (estrutura diferente)
  if (etapaDB === 'medio') {
    const areaChave = resolverAreaBnccMedio(disciplinaNome, disciplinaInfo)
    if (!areaChave) return []

    const { data: areas, error: erroAreas } = await supabase
      .from('bncc_areas_conhecimento')
      .select('id, nome')
      .eq('tipo_ensino', 'medio')

    if (erroAreas) throw erroAreas

    const area = ((areas as any[]) || []).find(a =>
      AREA_BNCC_MEDIO_POR_NOME[normalizarDisciplina(a.nome)] === areaChave
    )
    if (!area) return []

    let query = supabase
      .from('bncc_habilidades_medio')
      .select(`
        codigo, descricao, componente,
        area:area_id(nome)
      `)
      .eq('area_id', area.id)
      .order('codigo')

    // Habilidades específicas de Língua Portuguesa (EM13LP) só entram para a disciplina de Língua Portuguesa
    const incluirHabilidadesLp = areaChave === 'linguagens' && ehDisciplinaLinguaPortuguesa(disciplinaNome, disciplinaInfo)
    if (!incluirHabilidadesLp) {
      query = query.eq('componente', 'geral')
    }

    const { data, error } = await query.limit(500)
    if (error) throw error

    const seen = new Set<string>()
    return ((data as any[]) || []).filter((h: any) => {
      if (seen.has(h.codigo)) return false
      seen.add(h.codigo)
      return true
    }).map((h: any) => ({
      codigo_bncc: h.codigo,
      descricao: h.descricao,
      unidade_tematica: h.area?.nome || h.componente || '',
      objeto_conhecimento: '',
    }))
  }

  // Fundamental: dados em bncc_habilidades via inner joins.
  // Alias para disciplinas escolares que usam nomenclatura diferente da BNCC.
  const normalizadoSol = normalizarDisciplina(disciplinaNome || '')
  const disciplinaAlvo = normalizadoSol.includes('computacao') ? 'Computação' : disciplinaNome

  let query = supabase
    .from('bncc_habilidades')
    .select(`
      id, codigo_bncc, descricao, anos,
      objeto_conhecimento:bncc_objetos_conhecimento!inner(
        id, objeto_conhecimento,
        unidade_tematica:bncc_unidades_tematicas!inner(
          id, unidade_tematica, disciplina
        )
      )
    `)
    .eq('objeto_conhecimento.unidade_tematica.etapa_ensino', etapaDB)

  if (disciplinaAlvo) {
    query = query.eq('objeto_conhecimento.unidade_tematica.disciplina', disciplinaAlvo)
  }

  const { data, error } = await query.limit(2000)

  if (error) throw error

  // Se não encontrou por nome exato, tenta buscar sem o filtro de disciplina
  let results = (data as any[]) || []
  if (results.length === 0 && disciplinaAlvo) {
    const { data: fallbackData, error: fbError } = await supabase
      .from('bncc_habilidades')
      .select(`
        id, codigo_bncc, descricao, anos,
        objeto_conhecimento:bncc_objetos_conhecimento!inner(
          id, objeto_conhecimento,
          unidade_tematica:bncc_unidades_tematicas!inner(
            id, unidade_tematica, disciplina
          )
        )
      `)
      .eq('objeto_conhecimento.unidade_tematica.etapa_ensino', etapaDB)
      .limit(2000)
    if (!fbError && fallbackData) {
      // Filtrar client-side por nome de disciplina normalizado (contorna nomes divergentes)
      const alvo = normalizarDisciplina(disciplinaAlvo)
      results = (fallbackData as any[]).filter((h: any) => {
        const d = h.objeto_conhecimento?.unidade_tematica?.disciplina || ''
        const dn = normalizarDisciplina(d)
        return dn.includes(alvo) || alvo.includes(dn)
      })
    }
  }

  const seen = new Set<string>()
  const deduped = results.filter((h: any) => {
    if (seen.has(h.codigo_bncc)) return false
    seen.add(h.codigo_bncc)
    return true
  })

  return deduped
}