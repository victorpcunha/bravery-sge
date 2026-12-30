'use server'

import { getSupabaseAdmin } from '@/lib/auth'
import { registrarAuditoria } from '@/lib/auditoria'
import { garantirTurmaAberta } from './garantir-turma-aberta'
import { COMPATIBILIDADE_MEDIACAO_TURMA_ETAPA } from '@/data/censo/tipo-turma-mediacao'
import { codigoTipoTurma } from '@/data/censo/tipo-turma-codigos'
import { MAX_ATIVIDADES_POR_TURMA } from '@/data/censo/atividades-complementares'
import {
  MENSAGEM_CRIACAO_APENAS_ANO_ATIVO,
  podeCriarTurmasNoAno,
} from '@/lib/turmas-contexto'
import {
  DIAS_HORARIO,
  montarCamposHorarioTurma,
  type HorarioDia,
  type HorariosPorDia,
} from '@/lib/turma-horarios'
import { exigirSessaoInterna } from '@/lib/sessoes/sessao-interna'
import {
  calcularExigirDisciplinas,
  mensagemComposicaoTurma,
  validarComposicaoTurma,
  type DisciplinaOpcao,
  type EstruturaEtapaTurma,
  type ErroComposicaoTurma,
  type SelecaoComposicaoTurma,
  type SubetapaOpcao,
} from '@/lib/turma-composicao'

const supabase = getSupabaseAdmin()

async function validarPermWrite(recurso: string, acao: 'criar' | 'editar' | 'excluir', pessoaId?: string | null) {
  if (pessoaId) {
    const { validarPermissaoServer } = await import('./perfis')
    await validarPermissaoServer(pessoaId, recurso, acao)
  }
}

const MODULO_TURMAS = 'Turmas'

async function registrarTurma(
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
    modulo: MODULO_TURMAS,
    entidade,
    entidade_id,
    registro_nome: registro_nome || null,
    acao,
    dados_anteriores: dados_anteriores || null,
    dados_novos: dados_novos || null,
  })
}

async function nomeTurma(turmaId: string): Promise<string | null> {
  const { data } = await supabase.from('turmas').select('nome').eq('id', turmaId).maybeSingle()
  return data?.nome || null
}

async function nomePessoa(personId: string | null | undefined): Promise<string | null> {
  if (!personId) return null
  const { data } = await supabase.from('people').select('nome_completo').eq('id', personId).maybeSingle()
  return data?.nome_completo || null
}

type EtapaEstruturaRow = {
  id: string
  etapa_codigo: number | string | null
  etapa_nome: string | null
  ativa: boolean | null
}

type SubetapaEstruturaRow = {
  id: string
  etapa_ensino_id: string
  nome: string
}

type MatrizCurricularRow = {
  id: string
  etapa_ensino_id: string | null
}

type MatrizPeriodoRow = {
  id: string
  matriz_id: string
}

type MatrizDisciplinaEstruturaRow = {
  id: string
  disciplina_id: string | null
  campo_experiencia_catalogo_id?: string | null
  periodo_id: string | null
  academico_disciplinas?: { nome?: string | null } | Array<{ nome?: string | null }> | null
  catalogo?: CatalogoCampoEstrutura | CatalogoCampoEstrutura[] | null
}

type CatalogoCampoEstrutura = {
  campo_experiencia_id?: string | null
  campo?: { nome?: string | null } | Array<{ nome?: string | null }> | null
}

type TurmaMultietapaDetalheRow = {
  id: string
  turma_id: string
  etapa_ensino_id: string
  etapa_codigo?: number | string | null
  etapa_nome?: string | null
  ativa?: boolean | null
}

const TAMANHO_LOTE_IDS = 100
const TAMANHO_PAGINA = 1000

function unicos(valores: unknown): string[] {
  if (!Array.isArray(valores)) return []
  const vistos = new Set<string>()
  const resultado: string[] = []
  for (const valor of valores) {
    if (typeof valor !== 'string') continue
    const limpo = valor.trim()
    if (!limpo || vistos.has(limpo)) continue
    vistos.add(limpo)
    resultado.push(limpo)
  }
  return resultado
}

function emLotes<T>(itens: T[], tamanho = TAMANHO_LOTE_IDS): T[][] {
  const lotes: T[][] = []
  for (let i = 0; i < itens.length; i += tamanho) {
    lotes.push(itens.slice(i, i + tamanho))
  }
  return lotes
}

function um<T>(valor: T | T[] | null | undefined): T | null {
  if (Array.isArray(valor)) return valor[0] ?? null
  return valor ?? null
}

function codigoNumericoEtapa(valor: number | string | null | undefined): number | null {
  if (typeof valor === 'number' && Number.isFinite(valor)) return valor
  if (typeof valor === 'string' && /^\d+$/.test(valor.trim())) return parseInt(valor.trim(), 10)
  return null
}

function nomeItemMatriz(item: MatrizDisciplinaEstruturaRow): string {
  const disciplina = um(item.academico_disciplinas)
  const nomeDisciplina = disciplina?.nome
  if (typeof nomeDisciplina === 'string' && nomeDisciplina.trim() !== '') return nomeDisciplina
  const catalogo = um(item.catalogo)
  const campo = um(catalogo?.campo ?? null)
  const nomeCampo = campo?.nome
  if (typeof nomeCampo === 'string' && nomeCampo.trim() !== '') return nomeCampo
  return 'Item curricular'
}

async function buscarPaginado<T>(
  criarConsulta: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message?: string } | null }>
): Promise<T[]> {
  const resultado: T[] = []
  for (let from = 0; ; from += TAMANHO_PAGINA) {
    const { data, error } = await criarConsulta(from, from + TAMANHO_PAGINA - 1)
    if (error) throw new Error(error.message || 'Não foi possível carregar a estrutura acadêmica.')
    const linhas = (Array.isArray(data) ? data : []) as T[]
    resultado.push(...linhas)
    if (linhas.length < TAMANHO_PAGINA) break
  }
  return resultado
}

async function carregarEstruturaEtapas(input: {
  schoolId: string
  anoLetivoId: string
  etapaIds: string[]
}): Promise<Record<string, EstruturaEtapaTurma>> {
  const ids = unicos(input.etapaIds)
  if (ids.length === 0) return {}

  const etapas: EtapaEstruturaRow[] = []
  for (const lote of emLotes(ids)) {
    const { data, error } = await supabase
      .from('academico_etapas_ensino')
      .select('id, etapa_codigo, etapa_nome, ativa')
      .eq('school_id', input.schoolId)
      .eq('ano_letivo_id', input.anoLetivoId)
      .eq('ativa', true)
      .in('id', lote)
    if (error) throw new Error(error.message || 'Não foi possível carregar as etapas de ensino.')
    etapas.push(...((data ?? []) as unknown as EtapaEstruturaRow[]))
  }
  if (etapas.length === 0) return {}

  const etapaIdsValidos = unicos(etapas.map(etapa => etapa.id))
  const subetapas: SubetapaEstruturaRow[] = []
  for (const lote of emLotes(etapaIdsValidos)) {
    const { data, error } = await supabase
      .from('academico_subetapas')
      .select('id, etapa_ensino_id, nome')
      .in('etapa_ensino_id', lote)
      .order('nome', { ascending: true })
    if (error) throw new Error(error.message || 'Não foi possível carregar as subetapas.')
    subetapas.push(...((data ?? []) as unknown as SubetapaEstruturaRow[]))
  }

  const matrizes: MatrizCurricularRow[] = []
  for (const lote of emLotes(etapaIdsValidos)) {
    const { data, error } = await supabase
      .from('academico_matrizes_curriculares')
      .select('id, etapa_ensino_id, created_at')
      .eq('school_id', input.schoolId)
      .eq('ano_letivo_id', input.anoLetivoId)
      .eq('ativa', true)
      .in('etapa_ensino_id', lote)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
    if (error) throw new Error(error.message || 'Não foi possível carregar as matrizes curriculares.')
    matrizes.push(...((data ?? []) as unknown as MatrizCurricularRow[]))
  }

  const matrizPorEtapa = new Map<string, string>()
  for (const matriz of matrizes) {
    const etapaId = matriz.etapa_ensino_id ? String(matriz.etapa_ensino_id) : ''
    if (!etapaId || matrizPorEtapa.has(etapaId)) continue
    matrizPorEtapa.set(etapaId, String(matriz.id))
  }

  const periodos: MatrizPeriodoRow[] = []
  const matrizIds = [...new Set([...matrizPorEtapa.values()])]
  for (const lote of emLotes(matrizIds)) {
    const { data, error } = await supabase
      .from('academico_matriz_periodos')
      .select('id, matriz_id')
      .in('matriz_id', lote)
    if (error) throw new Error(error.message || 'Não foi possível carregar os períodos da matriz.')
    periodos.push(...((data ?? []) as unknown as MatrizPeriodoRow[]))
  }

  const etapaDaMatriz = new Map<string, string>()
  for (const [etapaId, matrizId] of matrizPorEtapa.entries()) etapaDaMatriz.set(matrizId, etapaId)
  const etapaDoPeriodo = new Map<string, string>()
  for (const periodo of periodos) {
    const etapaId = etapaDaMatriz.get(String(periodo.matriz_id))
    if (etapaId) etapaDoPeriodo.set(String(periodo.id), etapaId)
  }

  const itens: MatrizDisciplinaEstruturaRow[] = []
  const periodoIds = [...etapaDoPeriodo.keys()]
  for (const lote of emLotes(periodoIds)) {
    const linhas = await buscarPaginado<MatrizDisciplinaEstruturaRow>((from, to) =>
      supabase
        .from('academico_matriz_disciplinas')
        .select(
          'id, disciplina_id, campo_experiencia_catalogo_id, periodo_id, academico_disciplinas(nome), catalogo:academico_campos_experiencia_catalogo(campo_experiencia_id, campo:bncc_campos_experiencia(nome))'
        )
        .in('periodo_id', lote)
        .order('id', { ascending: true })
        .range(from, to)
    )
    itens.push(...linhas)
  }

  const subetapasPorEtapa = new Map<string, SubetapaOpcao[]>()
  for (const sub of subetapas) {
    const etapaId = String(sub.etapa_ensino_id)
    const atuais = subetapasPorEtapa.get(etapaId) ?? []
    atuais.push({ id: String(sub.id), etapaEnsinoId: etapaId, nome: String(sub.nome ?? '') })
    subetapasPorEtapa.set(etapaId, atuais)
  }

  const resultado: Record<string, EstruturaEtapaTurma> = {}
  const chavesPorEtapa = new Map<string, Set<string>>()
  for (const etapa of etapas) {
    const etapaId = String(etapa.id)
    resultado[etapaId] = {
      etapaId,
      codigo: codigoNumericoEtapa(etapa.etapa_codigo) ?? 0,
      nome: etapa.etapa_nome || 'Etapa de Ensino',
      subetapas: subetapasPorEtapa.get(etapaId) ?? [],
      disciplinas: [],
      temMatrizAtiva: matrizPorEtapa.has(etapaId),
    }
    chavesPorEtapa.set(etapaId, new Set<string>())
  }

  for (const item of itens) {
    const periodoId = item.periodo_id ? String(item.periodo_id) : ''
    const etapaId = periodoId ? etapaDoPeriodo.get(periodoId) : undefined
    if (!etapaId) continue
    const alvo = resultado[etapaId]
    if (!alvo) continue
    const chave = item.disciplina_id
      ? `d:${item.disciplina_id}`
      : item.campo_experiencia_catalogo_id
        ? `c:${item.campo_experiencia_catalogo_id}`
        : `m:${item.id}`
    const vistas = chavesPorEtapa.get(etapaId)
    if (vistas?.has(chave)) continue
    vistas?.add(chave)
    const disciplina: DisciplinaOpcao = {
      id: String(item.id),
      nome: nomeItemMatriz(item),
      disciplinaId: item.disciplina_id ? String(item.disciplina_id) : null,
      campoExperienciaId: item.campo_experiencia_catalogo_id ? String(item.campo_experiencia_catalogo_id) : null,
    }
    alvo.disciplinas.push(disciplina)
  }

  return resultado
}

async function carregarInfoItensMatriz(ids: string[]): Promise<Map<string, { etapaEnsinoId: string | null; nome: string }>> {
  const mapa = new Map<string, { etapaEnsinoId: string | null; nome: string }>()
  const unicosIds = unicos(ids)
  if (unicosIds.length === 0) return mapa

  const itens: MatrizDisciplinaEstruturaRow[] = []
  for (const lote of emLotes(unicosIds)) {
    const { data, error } = await supabase
      .from('academico_matriz_disciplinas')
      .select(
        'id, disciplina_id, campo_experiencia_catalogo_id, periodo_id, academico_disciplinas(nome), catalogo:academico_campos_experiencia_catalogo(campo_experiencia_id, campo:bncc_campos_experiencia(nome))'
      )
      .in('id', lote)
    if (error) throw new Error(error.message || 'Não foi possível carregar as disciplinas da turma.')
    itens.push(...((data ?? []) as unknown as MatrizDisciplinaEstruturaRow[]))
  }

  const periodoIds = unicos(itens.map(item => (item.periodo_id ? String(item.periodo_id) : '')))
  const periodos: MatrizPeriodoRow[] = []
  for (const lote of emLotes(periodoIds)) {
    const { data, error } = await supabase
      .from('academico_matriz_periodos')
      .select('id, matriz_id')
      .in('id', lote)
    if (error) throw new Error(error.message || 'Não foi possível carregar os períodos da matriz.')
    periodos.push(...((data ?? []) as unknown as MatrizPeriodoRow[]))
  }
  const matrizDoPeriodo = new Map(periodos.map(periodo => [String(periodo.id), String(periodo.matriz_id)]))

  const matrizIds = [...new Set([...matrizDoPeriodo.values()])]
  const matrizes: MatrizCurricularRow[] = []
  for (const lote of emLotes(matrizIds)) {
    const { data, error } = await supabase
      .from('academico_matrizes_curriculares')
      .select('id, etapa_ensino_id')
      .in('id', lote)
    if (error) throw new Error(error.message || 'Não foi possível carregar as matrizes curriculares.')
    matrizes.push(...((data ?? []) as unknown as MatrizCurricularRow[]))
  }
  const etapaDaMatriz = new Map(
    matrizes.map(matriz => [String(matriz.id), matriz.etapa_ensino_id ? String(matriz.etapa_ensino_id) : null])
  )

  for (const item of itens) {
    const periodoId = item.periodo_id ? String(item.periodo_id) : ''
    const matrizId = periodoId ? matrizDoPeriodo.get(periodoId) : undefined
    mapa.set(String(item.id), {
      etapaEnsinoId: matrizId ? etapaDaMatriz.get(matrizId) ?? null : null,
      nome: nomeItemMatriz(item),
    })
  }
  return mapa
}

type ResultadoValidacaoComposicao = {
  exigirDisciplinas: boolean
  componentes: string[]
  subetapas: string[]
  disciplinas: string[]
  erros: ErroComposicaoTurma[]
}

async function validarComposicaoPersistencia(input: {
  schoolId: string | null | undefined
  anoLetivoId: string | null | undefined
  etapaPrincipalId: string | null
  tiposTurma: string[] | null | undefined
  multietapa: boolean
  componentesIds: string[] | null | undefined
  subetapasIds: string[] | null | undefined
  disciplinasIds: string[] | null | undefined
}): Promise<ResultadoValidacaoComposicao> {
  const principalId = typeof input.etapaPrincipalId === 'string' ? input.etapaPrincipalId.trim() : ''
  const componentesBrutos = unicos(input.componentesIds)
  const subetapasBrutas = unicos(input.subetapasIds)
  const disciplinasBrutas = unicos(input.disciplinasIds)

  if (!principalId) {
    if (componentesBrutos.length > 0 || subetapasBrutas.length > 0 || disciplinasBrutas.length > 0) {
      return {
        exigirDisciplinas: false,
        componentes: [],
        subetapas: [],
        disciplinas: [],
        erros: [
          {
            codigo: 'etapa_principal_obrigatoria',
            campo: 'etapa_principal',
            mensagem: 'Selecione uma Etapa de Ensino válida para a escola e o ano letivo.',
          },
        ],
      }
    }
    return { exigirDisciplinas: false, componentes: [], subetapas: [], disciplinas: [], erros: [] }
  }

  const schoolId = typeof input.schoolId === 'string' ? input.schoolId.trim() : ''
  const anoLetivoId = typeof input.anoLetivoId === 'string' ? input.anoLetivoId.trim() : ''
  if (!schoolId || !anoLetivoId) {
    throw new Error('Não foi possível validar a composição da turma. Tente novamente.')
  }

  const componentes = input.multietapa ? componentesBrutos : []
  const idsParaCarregar = unicos([principalId, ...componentes])
  const estruturaPorEtapa = await carregarEstruturaEtapas({ schoolId, anoLetivoId, etapaIds: idsParaCarregar })
  const principal = estruturaPorEtapa[principalId] ?? null
  const exigirDisciplinas = calcularExigirDisciplinas(input.tiposTurma, principal?.codigo ?? null)

  const etapasBase: string[] = input.multietapa
    ? componentes.filter(componenteId => Boolean(estruturaPorEtapa[componenteId]))
    : principal
      ? [principalId]
      : []

  const subetapasPorEtapa: Record<string, string[]> = {}
  const idsSubConhecidos = new Set<string>()
  for (const etapaId of etapasBase) {
    const disponiveis = new Set((estruturaPorEtapa[etapaId]?.subetapas ?? []).map(subetapa => subetapa.id))
    const selecionadas = subetapasBrutas.filter(id => disponiveis.has(id))
    if (selecionadas.length > 0) subetapasPorEtapa[etapaId] = unicos(selecionadas)
    for (const id of selecionadas) idsSubConhecidos.add(id)
  }
  const subetapasDesconhecidas = subetapasBrutas.filter(id => !idsSubConhecidos.has(id))
  if (subetapasDesconhecidas.length > 0) subetapasPorEtapa.__orfas__ = subetapasDesconhecidas

  const disciplinasPorEtapa: Record<string, string[]> = {}
  if (exigirDisciplinas) {
    const idsDisciplinaConhecidos = new Set<string>()
    for (const etapaId of etapasBase) {
      const disponiveis = new Set((estruturaPorEtapa[etapaId]?.disciplinas ?? []).map(item => item.id))
      const selecionadas = disciplinasBrutas.filter(id => disponiveis.has(id))
      if (selecionadas.length > 0) disciplinasPorEtapa[etapaId] = unicos(selecionadas)
      for (const id of selecionadas) idsDisciplinaConhecidos.add(id)
    }
    const disciplinasDesconhecidas = disciplinasBrutas.filter(id => !idsDisciplinaConhecidos.has(id))
    if (disciplinasDesconhecidas.length > 0) disciplinasPorEtapa.__orfas__ = disciplinasDesconhecidas
  }

  const selecao: SelecaoComposicaoTurma = {
    multietapa: input.multietapa,
    etapaPrincipalId: principalId,
    componentesIds: componentes,
    subetapasPorEtapa,
    disciplinasPorEtapa,
  }
  const erros = validarComposicaoTurma(selecao, { estruturaPorEtapa, exigirDisciplinas })

  return {
    exigirDisciplinas,
    componentes,
    subetapas: subetapasBrutas,
    disciplinas: exigirDisciplinas ? disciplinasBrutas : [],
    erros,
  }
}

export type Turma = {
  id: string
  school_id: string
  ano_letivo_id: string
  codigo_inep: string | null
  nome: string
  tipo_mediacao: string
  tipo_ensino: string | null
  capacidade_alunos: number
  local_funcionamento: string | null
  ciclo_inicio: string | null
  educacao_bilingue_surdos: boolean
  formacao_alternancia: boolean
  etapa_ensino_id: string | null
  multietapa: boolean
  turnos: Turno[]
  dias_funcionamento: string[]
  dias_mesmo_horario: boolean
  horario_domingo: string | null
  horario_segunda: string | null
  horario_terca: string | null
  horario_quarta: string | null
  horario_quinta: string | null
  horario_sexta: string | null
  horario_sabado: string | null
  tipos_turma: string[]
  organizacao_curricular: string[]
  areas_itinerario: string[]
  tipo_curso: string | null
  curso_tecnico_id: string | null
  forma_organizacao: string | null
  atividade_complementar_1: string | null
  atividade_complementar_2: string | null
  atividade_complementar_3: string | null
  atividade_complementar_4: string | null
  atividade_complementar_5: string | null
  atividade_complementar_6: string | null
  ativo: boolean
  created_at: string
  updated_at: string
}

export type Turno = {
  turno: string
  horario_inicial: string
  horario_final: string
}

function lerHorarioCampo(valor: unknown): HorarioDia | undefined {
  if (typeof valor !== 'string') return undefined
  const v = valor.trim()
  if (!v) return undefined
  const separador = v.indexOf('-')
  if (separador <= 0) return { inicio: v, fim: '' }
  return { inicio: v.slice(0, separador).trim(), fim: v.slice(separador + 1).trim() }
}

function normalizarHorariosTurma(raw: Record<string, unknown>) {
  const mesmoHorario = !(raw.dias_mesmo_horario === false || raw.dias_mesmo_horario === 'false')
  const diasFuncionamento = Array.isArray(raw.dias_funcionamento)
    ? raw.dias_funcionamento.map(dia => String(dia))
    : []
  const horariosPorDia: HorariosPorDia = {}
  if (!mesmoHorario) {
    for (const info of DIAS_HORARIO) {
      const horario = lerHorarioCampo(raw[info.campo])
      if (horario) horariosPorDia[info.chave] = horario
    }
  }

  const resultado = montarCamposHorarioTurma({
    diasMesmoHorario: mesmoHorario,
    diasFuncionamento,
    turnos: raw.turnos,
    horariosPorDia,
  })

  if (!resultado.ok) {
    throw new Error(resultado.erros[0].mensagem)
  }

  return {
    dias_mesmo_horario: mesmoHorario,
    ...resultado.campos,
  }
}

export type TurmaDisciplina = {
  id: string
  turma_id: string
  matriz_disciplina_id: string
  disciplina_nome?: string
  disciplina_id?: string
}

export type TurmaProfissional = {
  id: string
  turma_id: string
  person_id: string
  vinculo_profissional_id: string | null
  data_inicio: string
  data_encerramento: string | null
  ativo: boolean
  disciplinas_ids: string[]
  atividades_ids: string[]
  person_nome?: string
}

export type TurmaMultietapa = {
  id: string
  turma_id: string
  etapa_ensino_id: string
  etapa_nome?: string
}

const TIPOS_COM_ETAPA = ['Curricular', 'Curricular com Atividade Complementar']
const TIPOS_COM_ATIVIDADES = ['Atividade Complementar', 'Curricular com Atividade Complementar']

function codigoMediacao(mediacao: string): string {
  if (mediacao === 'Presencial') return '1'
  if (mediacao === 'Semipresencial') return '2'
  if (mediacao === 'Educação a Distância - EAD') return '3'
  return String(mediacao ?? '')
}

// Validação server-side espelho da matriz oficial Tipo x Etapa (Tabela de Etapas 2026)
function validarMatrizTipoEtapa(t: {
  tipo_mediacao?: string | null
  tipos_turma?: string[] | null
  etapa_agregada?: string | null
  etapa_codigo?: string | null
}) {
  const tipos = t.tipos_turma || []
  if (tipos.length === 0) throw new Error('Selecione ao menos um tipo de turma')
  if (!TIPOS_COM_ETAPA.includes(tipos[0])) return
  const med = codigoMediacao(t.tipo_mediacao || '')
  const tipoCod = codigoTipoTurma(tipos)
  const entradas = COMPATIBILIDADE_MEDIACAO_TURMA_ETAPA.filter(c => c.tipo_mediacao === med && c.tipo_turma === tipoCod)
  if (entradas.some(c => c.etapa_agregada === '-')) return
  const agreg = t.etapa_agregada ? String(t.etapa_agregada) : ''
  const etapaNum = t.etapa_codigo && /^\d+$/.test(String(t.etapa_codigo)) ? parseInt(String(t.etapa_codigo), 10) : null
  if (!agreg || etapaNum == null) {
    throw new Error('Selecione a Etapa Agregada e a Etapa de Ensino compatíveis com o Tipo de Turma.')
  }
  const ok = entradas.some(c =>
    c.etapa_agregada === agreg &&
    (c.etapas_ensino.length === 0 || c.etapas_ensino.includes(etapaNum))
  )
  if (!ok) {
    throw new Error('A combinação de Tipo de Mediação, Tipo de Turma e Etapa não é compatível (Tabela de Etapas 2026).')
  }
}

function validarAtividadesTurma(t: { tipos_turma?: string[] | null } & Record<string, unknown>) {
  const tipos = t.tipos_turma || []
  const exige = tipos.some(tipo => TIPOS_COM_ATIVIDADES.includes(tipo))
  const codigos = [1, 2, 3, 4, 5, 6]
    .map(i => t[`atividade_complementar_${i}`])
    .filter(c => c && String(c).trim() !== '')
    .map(c => String(c).trim())
  if (!exige) return
  if (codigos.length === 0) {
    throw new Error('Turma com atividade complementar deve ter ao menos uma atividade')
  }
  if (codigos.length > MAX_ATIVIDADES_POR_TURMA) {
    throw new Error(`Turma admite no máximo ${MAX_ATIVIDADES_POR_TURMA} atividades complementares`)
  }
  if (new Set(codigos).size !== codigos.length) {
    throw new Error('As atividades complementares não podem se repetir na mesma turma')
  }
}

export async function getAnoLetivoAtivo(schoolId: string | null | null) {
  let query = supabase
    .from('academico_anos_letivos')
    .select('*')
    .eq('status', 'ativo')

  if (schoolId) query = query.eq('school_id', schoolId)

  const { data, error } = await query
    .limit(1)
    .maybeSingle()
  if (error) throw error
  return data as { id: string; descricao: string; status: string } | null
}

export async function getTurmas(
  schoolId: string | null,
  search?: string,
  etapaId?: string,
  anoLetivoId?: string,
  tipoTurma?: string,
) {
  let query = supabase
    .from('turmas')
    .select('*, academico_etapas_ensino(etapa_nome, etapa_tipo, etapa_codigo)')

  if (schoolId) query = query.eq('school_id', schoolId)
  if (search) query = query.ilike('nome', `%${search}%`)
  if (etapaId) query = query.eq('etapa_ensino_id', etapaId)
  if (anoLetivoId) query = query.eq('ano_letivo_id', anoLetivoId)
  if (tipoTurma) query = query.contains('tipos_turma', JSON.stringify([tipoTurma]))

  const { data, error } = await query.order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []) as any[]
}

export async function getTurma(id: string, schoolId?: string | null) {
  let turmaQuery = supabase.from('turmas').select('*, academico_etapas_ensino(etapa_nome, etapa_tipo)').eq('id', id)
  if (schoolId) turmaQuery = turmaQuery.eq('school_id', schoolId)

  const turmaResult = await turmaQuery.single()
  if (turmaResult.error) throw turmaResult.error
  const turma = turmaResult.data as Record<string, unknown>

  const [disciplinasResult, profissionaisResult, multietapaResult, subetapasResult] = await Promise.all([
    supabase.from('turmas_disciplinas').select('*').eq('turma_id', id),
    supabase.from('turmas_profissionais').select('*, people(nome_completo)').eq('turma_id', id),
    supabase
      .from('turmas_multietapa')
      .select('*, academico_etapas_ensino(etapa_codigo, etapa_nome, ativa)')
      .eq('turma_id', id),
    Array.isArray(turma.multietapa_subetapas_ids) && turma.multietapa_subetapas_ids.length > 0
      ? supabase
          .from('academico_subetapas')
          .select('id, etapa_ensino_id, nome')
          .in('id', unicos(turma.multietapa_subetapas_ids))
          .order('nome', { ascending: true })
      : Promise.resolve({ data: [], error: null }),
  ])

  if (disciplinasResult.error) throw disciplinasResult.error
  if (profissionaisResult.error) throw profissionaisResult.error
  if (multietapaResult.error) throw multietapaResult.error
  if (subetapasResult.error) throw subetapasResult.error

  const disciplinasBase = (disciplinasResult.data ?? []) as Array<{ id: string; turma_id: string; matriz_disciplina_id: string }>
  const infoDisciplinas = await carregarInfoItensMatriz(disciplinasBase.map(item => item.matriz_disciplina_id))
  const disciplinas = disciplinasBase.map(item => {
    const info = infoDisciplinas.get(String(item.matriz_disciplina_id))
    return {
      ...item,
      etapa_ensino_id: info?.etapaEnsinoId ?? null,
      nome: info?.nome ?? null,
    }
  })

  let multietapa = ((multietapaResult.data ?? []) as unknown as Array<{
    id: string
    turma_id: string
    etapa_ensino_id: string
    academico_etapas_ensino?:
      | { etapa_codigo?: number | string | null; etapa_nome?: string | null; ativa?: boolean | null }
      | Array<{ etapa_codigo?: number | string | null; etapa_nome?: string | null; ativa?: boolean | null }>
      | null
  }>).map(row => {
    const etapa = um(row.academico_etapas_ensino)
    return {
      id: row.id,
      turma_id: row.turma_id,
      etapa_ensino_id: row.etapa_ensino_id,
      etapa_codigo: etapa?.etapa_codigo ?? null,
      etapa_nome: etapa?.etapa_nome ?? null,
      ativa: etapa?.ativa ?? null,
    } as TurmaMultietapaDetalheRow
  })

  if (
    multietapa.length === 0 &&
    turma.multietapa === true &&
    Array.isArray(turma.etapas_ensino_ids) &&
    turma.etapas_ensino_ids.length > 0
  ) {
    const principalId = typeof turma.etapa_ensino_id === 'string' ? turma.etapa_ensino_id : null
    const extras = unicos(turma.etapas_ensino_ids).filter(etapaId => etapaId !== principalId)
    if (extras.length > 0) {
      const etapasExtras: EtapaEstruturaRow[] = []
      for (const lote of emLotes(extras)) {
        const { data, error } = await supabase
          .from('academico_etapas_ensino')
          .select('id, etapa_codigo, etapa_nome, ativa')
          .in('id', lote)
        if (error) throw error
        etapasExtras.push(...((data ?? []) as unknown as EtapaEstruturaRow[]))
      }
      multietapa = etapasExtras
        .map(etapa => ({
          id: `fallback:${etapa.id}`,
          turma_id: id,
          etapa_ensino_id: String(etapa.id),
          etapa_codigo: etapa.etapa_codigo,
          etapa_nome: etapa.etapa_nome,
          ativa: etapa.ativa,
        }))
        .sort((a, b) => (codigoNumericoEtapa(a.etapa_codigo) ?? 0) - (codigoNumericoEtapa(b.etapa_codigo) ?? 0))
    }
  }

  const subetapas = (subetapasResult.data ?? []) as unknown as SubetapaEstruturaRow[]

  return {
    turma: turmaResult.data as any,
    disciplinas,
    profissionais: (profissionaisResult.data || []) as any[],
    multietapa,
    subetapas: subetapas.map(subetapa => ({
      id: String(subetapa.id),
      etapa_ensino_id: String(subetapa.etapa_ensino_id),
      nome: String(subetapa.nome ?? ''),
    })),
  }
}

export async function getEstruturaEtapasTurma(input: {
  schoolId: string | null
  anoLetivoId: string
  etapaIds: string[]
  pessoaId?: string | null
}): Promise<Record<string, EstruturaEtapaTurma>> {
  const schoolId = typeof input?.schoolId === 'string' ? input.schoolId.trim() : ''
  const anoLetivoId = typeof input?.anoLetivoId === 'string' ? input.anoLetivoId.trim() : ''
  if (!schoolId) throw new Error('Selecione uma unidade escolar válida.')
  if (!anoLetivoId) throw new Error('Ano letivo inválido.')

  if (input.pessoaId) {
    const { validarEscolaDaPessoa } = await import('./perfis')
    await validarEscolaDaPessoa(input.pessoaId, schoolId)
  } else {
    await exigirSessaoInterna({ tocarPresenca: false })
  }

  const { data: ano, error: erroAno } = await supabase
    .from('academico_anos_letivos')
    .select('id, school_id')
    .eq('id', anoLetivoId)
    .eq('school_id', schoolId)
    .maybeSingle()
  if (erroAno) throw new Error('Não foi possível validar o ano letivo. Tente novamente.')
  if (!ano) throw new Error('Ano letivo inválido para esta escola.')

  const etapaIds = unicos(input.etapaIds)
  if (etapaIds.length === 0) return {}
  return carregarEstruturaEtapas({ schoolId, anoLetivoId, etapaIds })
}

export async function createTurma(data: {
  school_id: string
  ano_letivo_id: string
  nome: string
  tipo_mediacao: string
  tipo_ensino?: string | null
  capacidade_alunos: number
  local_funcionamento?: string | null
  ciclo_inicio?: string | null
  educacao_bilingue_surdos?: boolean
  formacao_alternancia?: boolean
  etapa_ensino_id: string | null
  multietapa?: boolean
  turnos?: Turno[]
  dias_funcionamento?: string[]
  dias_mesmo_horario?: boolean
  horario_domingo?: string | null
  horario_segunda?: string | null
  horario_terca?: string | null
  horario_quarta?: string | null
  horario_quinta?: string | null
  horario_sexta?: string | null
  horario_sabado?: string | null
  tipos_turma?: string[]
  organizacao_curricular?: string[]
  areas_itinerario?: string[]
  tipo_curso?: string | null
  curso_tecnico_id?: string | null
  forma_organizacao?: string | null
  disciplinas?: string[]
  multietapa_etapas?: string[]
  multietapa_subetapas_ids?: string[]
  etapa_agregada?: string | null
  etapa_codigo?: string | null
  turma_especial?: string | null
  eixo_qualificacao?: string | null
  atividade_complementar_1?: string | null
  atividade_complementar_2?: string | null
  atividade_complementar_3?: string | null
  atividade_complementar_4?: string | null
  atividade_complementar_5?: string | null
  atividade_complementar_6?: string | null
}, pessoaId?: string | null) {
  await validarPermWrite('gestao-turmas.turmas', 'criar', pessoaId)
  validarMatrizTipoEtapa(data as any)
  validarAtividadesTurma(data as any)

  // Turmas só podem ser criadas em ano letivo ativo da mesma escola (spec 064)
  const { data: anoLetivoData, error: erroAnoLetivo } = await supabase
    .from('academico_anos_letivos')
    .select('id, school_id, status')
    .eq('id', data.ano_letivo_id)
    .maybeSingle()

  if (erroAnoLetivo) {
    throw new Error('Não foi possível validar o ano letivo. Tente novamente.')
  }

  const anoLetivo = anoLetivoData as { id: string; school_id: string; status: string } | null
  if (
    !anoLetivo ||
    anoLetivo.school_id !== data.school_id ||
    !podeCriarTurmasNoAno(anoLetivo.status)
  ) {
    throw new Error(MENSAGEM_CRIACAO_APENAS_ANO_ATIVO)
  }

  const multietapa = Boolean(data.multietapa)
  const validacaoComposicao = await validarComposicaoPersistencia({
    schoolId: data.school_id,
    anoLetivoId: data.ano_letivo_id,
    etapaPrincipalId: data.etapa_ensino_id,
    tiposTurma: data.tipos_turma,
    multietapa,
    componentesIds: data.multietapa_etapas,
    subetapasIds: data.multietapa_subetapas_ids,
    disciplinasIds: data.disciplinas,
  })
  if (validacaoComposicao.erros.length > 0) {
    throw new Error(mensagemComposicaoTurma(validacaoComposicao.erros[0]))
  }

  const {
    disciplinas: _disciplinasRaw,
    multietapa_etapas: _multietapaEtapasRaw,
    multietapa_subetapas_ids: _subetapasRaw,
    ...turmaData
  } = data
  void _disciplinasRaw
  void _multietapaEtapasRaw
  void _subetapasRaw

  const componentes = validacaoComposicao.componentes
  const subetapasSelecionadas = validacaoComposicao.subetapas
  const disciplinasSelecionadas = validacaoComposicao.disciplinas
  const horariosNormalizados = normalizarHorariosTurma(turmaData)

  // Mantém o JSONB etapas_ensino_ids sincronizado (etapa principal +
  // extras multietapa) — leitores como Matrículas/Rematrículas o utilizam
  const etapasSincronizadas = unicos([turmaData.etapa_ensino_id, ...componentes])

  const { data: turma, error } = await supabase
    .from('turmas')
    .insert({
      ...turmaData,
      ...horariosNormalizados,
      etapas_ensino_ids: etapasSincronizadas,
      educacao_bilingue_surdos: turmaData.educacao_bilingue_surdos || false,
      formacao_alternancia: turmaData.formacao_alternancia || false,
      multietapa,
      turnos: turmaData.turnos ? JSON.parse(JSON.stringify(turmaData.turnos)) : [],
      dias_funcionamento: turmaData.dias_funcionamento || [],
      tipos_turma: turmaData.tipos_turma || [],
      organizacao_curricular: turmaData.organizacao_curricular || [],
      areas_itinerario: turmaData.areas_itinerario || [],
      multietapa_subetapas_ids: subetapasSelecionadas,
    })
    .select()
    .single()

  if (error) throw error

  // Inserir disciplinas
  if (disciplinasSelecionadas.length > 0) {
    const disciplinasInsert = disciplinasSelecionadas.map(mdId => ({
      turma_id: turma.id,
      matriz_disciplina_id: mdId,
    }))
    const { error: errD } = await supabase.from('turmas_disciplinas').insert(disciplinasInsert)
    if (errD) throw errD
  }

  // Inserir multietapa
  if (componentes.length > 0) {
    const etapasInsert = componentes.map(etapaId => ({
      turma_id: turma.id,
      etapa_ensino_id: etapaId,
    }))
    const { error: errM } = await supabase.from('turmas_multietapa').insert(etapasInsert)
    if (errM) throw errM
  }

  await registrarTurma('criar', 'turmas', turma.id, pessoaId, turma.school_id, turma.nome, null, turma)

  return turma
}

export async function updateTurma(id: string, data: {
  nome?: string
  tipo_mediacao?: string
  tipo_ensino?: string | null
  capacidade_alunos?: number
  local_funcionamento?: string | null
  ciclo_inicio?: string | null
  educacao_bilingue_surdos?: boolean
  formacao_alternancia?: boolean
  etapa_ensino_id?: string | null
  multietapa?: boolean
  turnos?: Turno[]
  dias_funcionamento?: string[]
  dias_mesmo_horario?: boolean
  horario_domingo?: string | null
  horario_segunda?: string | null
  horario_terca?: string | null
  horario_quarta?: string | null
  horario_quinta?: string | null
  horario_sexta?: string | null
  horario_sabado?: string | null
  tipos_turma?: string[]
  organizacao_curricular?: string[]
  areas_itinerario?: string[]
  tipo_curso?: string | null
  curso_tecnico_id?: string | null
  forma_organizacao?: string | null
  disciplinas?: string[]
  multietapa_etapas?: string[]
  multietapa_subetapas_ids?: string[]
  etapa_agregada?: string | null
  etapa_codigo?: string | null
  turma_especial?: string | null
  eixo_qualificacao?: string | null
  atividade_complementar_1?: string | null
  atividade_complementar_2?: string | null
  atividade_complementar_3?: string | null
  atividade_complementar_4?: string | null
  atividade_complementar_5?: string | null
  atividade_complementar_6?: string | null
}, pessoaId?: string | null) {
  await validarPermWrite('gestao-turmas.turmas', 'editar', pessoaId)
  await garantirTurmaAberta(id)
  const {
    disciplinas: disciplinasRaw,
    multietapa_etapas: multietapaEtapasRaw,
    multietapa_subetapas_ids: subetapasRaw,
    ...updateData
  } = data

  const { data: anterior } = await supabase
    .from('turmas')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (!anterior) throw new Error('Turma não encontrada.')

  const multietapaFinal =
    updateData.multietapa !== undefined ? Boolean(updateData.multietapa) : Boolean(anterior.multietapa)
  const etapaPrincipalFinal =
    updateData.etapa_ensino_id !== undefined
      ? updateData.etapa_ensino_id || null
      : typeof anterior.etapa_ensino_id === 'string'
        ? anterior.etapa_ensino_id
        : null

  let componentesBrutos: string[] = []
  if (multietapaEtapasRaw !== undefined) {
    componentesBrutos = multietapaEtapasRaw
  } else if (multietapaFinal) {
    const etapasAnteriores = Array.isArray(anterior.etapas_ensino_ids) ? (anterior.etapas_ensino_ids as string[]) : []
    const principalAnterior = typeof anterior.etapa_ensino_id === 'string' ? anterior.etapa_ensino_id : null
    componentesBrutos = etapasAnteriores.filter(
      etapaId => etapaId !== principalAnterior && etapaId !== etapaPrincipalFinal
    )
  }

  const subetapasBrutas =
    subetapasRaw !== undefined
      ? subetapasRaw
      : Array.isArray(anterior.multietapa_subetapas_ids)
        ? (anterior.multietapa_subetapas_ids as string[])
        : []

  let disciplinasBrutas: string[]
  if (disciplinasRaw !== undefined) {
    disciplinasBrutas = disciplinasRaw
  } else {
    const { data: atuais, error: erroAtuais } = await supabase
      .from('turmas_disciplinas')
      .select('matriz_disciplina_id')
      .eq('turma_id', id)
    if (erroAtuais) throw erroAtuais
    disciplinasBrutas = (atuais ?? []).map(item => String(item.matriz_disciplina_id))
  }

  // Valida o estado final (atual + anterior) contra a matriz oficial e atividades
  const estadoFinalValidacao = {
    ...(anterior as any),
    ...updateData,
    multietapa: multietapaFinal,
    etapa_ensino_id: etapaPrincipalFinal,
  }
  validarMatrizTipoEtapa(estadoFinalValidacao as any)
  validarAtividadesTurma(estadoFinalValidacao as any)

  const validacaoComposicao = await validarComposicaoPersistencia({
    schoolId: (anterior.school_id as string | null) ?? null,
    anoLetivoId: (anterior.ano_letivo_id as string | null) ?? null,
    etapaPrincipalId: etapaPrincipalFinal,
    tiposTurma: (estadoFinalValidacao.tipos_turma as string[] | undefined) ?? [],
    multietapa: multietapaFinal,
    componentesIds: componentesBrutos,
    subetapasIds: subetapasBrutas,
    disciplinasIds: disciplinasBrutas,
  })
  if (validacaoComposicao.erros.length > 0) {
    throw new Error(mensagemComposicaoTurma(validacaoComposicao.erros[0]))
  }

  const componentes = validacaoComposicao.componentes
  const subetapasSelecionadas = validacaoComposicao.subetapas
  const disciplinasSelecionadas = validacaoComposicao.disciplinas
  const etapasSincronizadas = unicos([etapaPrincipalFinal, ...componentes])

  if (updateData.turnos) {
    updateData.turnos = JSON.parse(JSON.stringify(updateData.turnos)) as any
  }

  const estadoFinalHorarios = {
    ...(anterior as any),
    ...updateData,
    multietapa: multietapaFinal,
    etapa_ensino_id: etapaPrincipalFinal,
  } as Record<string, unknown>
  const horariosNormalizados = normalizarHorariosTurma(estadoFinalHorarios)

  const { error } = await supabase
    .from('turmas')
    .update({
      ...updateData,
      ...horariosNormalizados,
      multietapa: multietapaFinal,
      etapa_ensino_id: etapaPrincipalFinal,
      etapas_ensino_ids: etapasSincronizadas,
      multietapa_subetapas_ids: subetapasSelecionadas,
    })
    .eq('id', id)
  if (error) throw error

  // Sincronizar disciplinas
  if (disciplinasRaw !== undefined) {
    await supabase.from('turmas_disciplinas').delete().eq('turma_id', id)
    if (disciplinasSelecionadas.length > 0) {
      const { error: errD } = await supabase.from('turmas_disciplinas').insert(
        disciplinasSelecionadas.map(mdId => ({ turma_id: id, matriz_disciplina_id: mdId }))
      )
      if (errD) throw errD
    }
  }

  // Sincronizar multietapa
  if (multietapaEtapasRaw !== undefined || updateData.multietapa !== undefined) {
    await supabase.from('turmas_multietapa').delete().eq('turma_id', id)
    if (componentes.length > 0) {
      const { error: errM } = await supabase.from('turmas_multietapa').insert(
        componentes.map(etapaId => ({ turma_id: id, etapa_ensino_id: etapaId }))
      )
      if (errM) throw errM
    }
  }

  const { data: final } = await supabase
    .from('turmas')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  await registrarTurma('editar', 'turmas', id, pessoaId, final?.school_id || anterior?.school_id, final?.nome || anterior?.nome, anterior, final)
}

export async function deleteTurma(id: string, pessoaId?: string | null) {
  await validarPermWrite('gestao-turmas.turmas', 'excluir', pessoaId)
  await garantirTurmaAberta(id)

  const { data: anterior } = await supabase
    .from('turmas')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  await Promise.all([
    supabase.from('turmas_disciplinas').delete().eq('turma_id', id),
    supabase.from('turmas_profissionais').delete().eq('turma_id', id),
    supabase.from('turmas_multietapa').delete().eq('turma_id', id),
  ])
  const { error } = await supabase.from('turmas').delete().eq('id', id)
  if (error) throw error

  if (anterior) {
    await registrarTurma('excluir', 'turmas', id, pessoaId, anterior.school_id, anterior.nome, anterior, null)
  }
}

export async function toggleTurmaAtiva(id: string, ativo: boolean, pessoaId?: string | null) {
  await validarPermWrite('gestao-turmas.turmas', 'editar', pessoaId)
  await garantirTurmaAberta(id)

  const { data: anterior } = await supabase
    .from('turmas')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  const { error } = await supabase.from('turmas').update({ ativo }).eq('id', id)
  if (error) throw error

  const { data: final } = await supabase
    .from('turmas')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  await registrarTurma('editar', 'turmas', id, pessoaId, final?.school_id || anterior?.school_id, final?.nome || anterior?.nome, anterior, final)
}

export async function addProfissionalTurma(data: {
  turma_id: string
  person_id: string
  vinculo_profissional_id?: string | null
  data_inicio: string
  disciplinas_ids?: string[]
  atividades_ids?: string[]
}, pessoaId?: string | null) {
  await validarPermWrite('gestao-turmas.turmas', 'editar', pessoaId)
  const { data: criado, error } = await supabase.from('turmas_profissionais').insert({
    turma_id: data.turma_id,
    person_id: data.person_id,
    vinculo_profissional_id: data.vinculo_profissional_id || null,
    data_inicio: data.data_inicio,
    disciplinas_ids: data.disciplinas_ids || [],
    atividades_ids: data.atividades_ids || [],
  }).select().single()
  if (error) throw error

  if (data.disciplinas_ids?.length) {
    await sincronizarProfessorQuadro(data.turma_id, data.person_id, data.disciplinas_ids)
  }

  const turmaNome = await nomeTurma(data.turma_id)
  const pessoaNome = await nomePessoa(data.person_id)
  const { data: turmaRows } = await supabase.from('turmas').select('school_id').eq('id', data.turma_id).maybeSingle()
  await registrarTurma('criar', 'turmas_profissionais', criado.id, pessoaId, turmaRows?.school_id, pessoaNome || turmaNome, null, criado)
}

async function sincronizarProfessorQuadro(turmaId: string, professorId: string, disciplinasIds: string[]) {
  const { data: quadro } = await supabase
    .from('quadro_aulas')
    .select('id')
    .eq('turma_id', turmaId)
    .eq('ativo', true)
    .maybeSingle()

  if (!quadro) return

  await supabase
    .from('quadro_aulas_horarios')
    .update({ professor_id: professorId })
    .eq('quadro_aula_id', quadro.id)
    .in('disciplina_id', disciplinasIds)
    .eq('ativo', true)
}

export async function updateProfissionalTurma(id: string, data: {
  vinculo_profissional_id?: string | null
  data_inicio?: string
  data_encerramento?: string | null
  ativo?: boolean
  disciplinas_ids?: string[]
  atividades_ids?: string[]
}, pessoaId?: string | null) {
  await validarPermWrite('gestao-turmas.turmas', 'editar', pessoaId)

  // Data de término (inativação) não pode ser futura
  if (data.data_encerramento) {
    const hoje = new Date()
    const hojeISO = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`
    if (String(data.data_encerramento).slice(0, 10) > hojeISO) {
      throw new Error('A Data de Término do vínculo não pode ser posterior à data atual')
    }
  }

  const { data: anterior } = await supabase
    .from('turmas_profissionais')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  const { error } = await supabase.from('turmas_profissionais').update(data).eq('id', id)
  if (error) throw error

  if (anterior && data.disciplinas_ids) {
    const idsAntigos = (anterior.disciplinas_ids || []) as string[]
    const idsNovos = data.disciplinas_ids
    const idsRemover = idsAntigos.filter(d => !idsNovos.includes(d))
    const idsAdicionar = idsNovos.filter(d => !idsAntigos.includes(d))

    const { data: quadro } = await supabase
      .from('quadro_aulas')
      .select('id')
      .eq('turma_id', anterior.turma_id)
      .eq('ativo', true)
      .maybeSingle()

    if (quadro) {
      if (idsRemover.length > 0) {
        await supabase
          .from('quadro_aulas_horarios')
          .update({ professor_id: null })
          .eq('quadro_aula_id', quadro.id)
          .in('disciplina_id', idsRemover)
          .eq('ativo', true)
      }
      if (idsAdicionar.length > 0) {
        await supabase
          .from('quadro_aulas_horarios')
          .update({ professor_id: anterior.person_id })
          .eq('quadro_aula_id', quadro.id)
          .in('disciplina_id', idsAdicionar)
          .eq('ativo', true)
      }
    }
  }

  const finalVinculo = await supabase
    .from('turmas_profissionais')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  const pessoaNome = await nomePessoa(anterior?.person_id)
  const turmaNome = anterior?.turma_id ? await nomeTurma(anterior.turma_id) : null
  const { data: turmaRows } = await supabase.from('turmas').select('school_id').eq('id', anterior?.turma_id).maybeSingle()
  await registrarTurma('editar', 'turmas_profissionais', id, pessoaId, turmaRows?.school_id, pessoaNome || turmaNome, anterior, finalVinculo.data)
}

export async function removeProfissionalTurma(id: string, pessoaId?: string | null) {
  await validarPermWrite('gestao-turmas.turmas', 'editar', pessoaId)

  const { data: vinculo } = await supabase
    .from('turmas_profissionais')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  const { error } = await supabase.from('turmas_profissionais').delete().eq('id', id)
  if (error) throw error

  if (vinculo) {
    if (vinculo.disciplinas_ids?.length) {
      const { data: quadro } = await supabase
        .from('quadro_aulas')
        .select('id')
        .eq('turma_id', vinculo.turma_id)
        .eq('ativo', true)
        .maybeSingle()

      if (quadro) {
        await supabase
          .from('quadro_aulas_horarios')
          .update({ professor_id: null })
          .eq('quadro_aula_id', quadro.id)
          .in('disciplina_id', vinculo.disciplinas_ids)
          .eq('ativo', true)
      }
    }

    const pessoaNome = await nomePessoa(vinculo.person_id)
    const turmaNome = vinculo.turma_id ? await nomeTurma(vinculo.turma_id) : null
    const { data: turmaRows } = await supabase.from('turmas').select('school_id').eq('id', vinculo.turma_id).maybeSingle()
    await registrarTurma('excluir', 'turmas_profissionais', id, pessoaId, turmaRows?.school_id, pessoaNome || turmaNome, vinculo, null)
  }
}

export async function getDisciplinasPorMatriz(etapaEnsinoId: string, schoolId: string | null, anoLetivoId: string) {
  let query = supabase
    .from('academico_matrizes_curriculares')
    .select('id')
    .eq('etapa_ensino_id', etapaEnsinoId)
    .eq('ano_letivo_id', anoLetivoId)
    .eq('ativa', true)

  if (schoolId) query = query.eq('school_id', schoolId)

  const { data: matrizes, error } = await query
    .limit(1)

  if (error) throw error
  if (!matrizes || matrizes.length === 0) return []

  const matrizId = matrizes[0].id

  const { data: periodos } = await supabase
    .from('academico_matriz_periodos')
    .select('id')
    .eq('matriz_id', matrizId)

  if (!periodos || periodos.length === 0) return []

  const periodoIds = periodos.map(p => p.id)

  const { data: disciplinas, error: errD } = await supabase
    .from('academico_matriz_disciplinas')
    .select('*, academico_disciplinas(nome, nome_abreviado, componente)')
    .in('periodo_id', periodoIds)
    .order('created_at')

  if (errD) throw errD

  // Deduplicar por disciplina_id (mesma disciplina pode estar em vários períodos)
  const seen = new Set<string>()
  const unicas = (disciplinas || []).filter(d => {
    if (seen.has(d.disciplina_id)) return false
    seen.add(d.disciplina_id)
    return true
  })

  return unicas as any[]
}

export async function getAnosLetivosAdmin(schoolId: string | null) {
  let query = supabase
    .from('academico_anos_letivos')
    .select('*')
    .order('descricao', { ascending: false })

  if (schoolId) query = query.eq('school_id', schoolId)

  const { data, error } = await query
  if (error) throw error
  return (data ?? []) as any[]
}

export async function getProfissionaisAtivos(schoolId: string | null) {
  if (!schoolId) return []

  const { data, error } = await supabase
    .from('vinculos_profissionais')
    .select('person_id, pessoa:person_id(id, nome_completo, codigo_pessoa, ativo)')
    .eq('school_id', schoolId)
    .eq('situacao', '1')

  if (error) throw error

  const mapa = new Map<string, { id: string; nome_completo: string; codigo_pessoa: string | null }>()
  for (const row of (data ?? []) as any[]) {
    const pessoa = Array.isArray(row.pessoa) ? row.pessoa[0] : row.pessoa
    if (!pessoa || pessoa.ativo === false) continue
    if (!mapa.has(pessoa.id)) {
      mapa.set(pessoa.id, {
        id: pessoa.id,
        nome_completo: pessoa.nome_completo,
        codigo_pessoa: pessoa.codigo_pessoa,
      })
    }
  }

  return [...mapa.values()].sort((a, b) => a.nome_completo.localeCompare(b.nome_completo, 'pt-BR'))
}

export async function getVinculosAtivosProfissional(personId: string, schoolId?: string | null) {
  let query = supabase
    .from('vinculos_profissionais')
    .select('*, funcao:funcao_id(id, nome, tipo_censo)')
    .eq('person_id', personId)
    .eq('situacao', '1')

  if (schoolId) query = query.eq('school_id', schoolId)

  const { data, error } = await query

  if (error) throw error
  return (data ?? []) as any[]
}
