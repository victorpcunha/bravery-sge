'use server'

import { getSupabaseAdmin } from '@/lib/auth'
import { classificarRegistroFrequencia } from '@/lib/frequencia-regras'
import sanitizeHtml from 'sanitize-html'
import { isParecerVazio } from '@/lib/parecer-utils'
import { carregarFinanceiroMatriculaRaw } from '@/lib/painel-financeiro-dados'

const supabase = getSupabaseAdmin()
const RESOURCE = 'gestao-usuarios.painel-aluno'

async function validarEscolaDaTurma(turmaId: string, pessoaLogadaId?: string | null): Promise<string | null> {
  const { data: turma } = await supabase
    .from('turmas')
    .select('school_id')
    .eq('id', turmaId)
    .maybeSingle()
  if (!turma?.school_id) return null
  if (pessoaLogadaId) {
    const { validarEscolaDaPessoa } = await import('./perfis')
    await validarEscolaDaPessoa(pessoaLogadaId, turma.school_id)
  }
  return turma.school_id as string
}

function sanitizarParecerLeitura(texto: string | null): string | null {
  if (!texto) return null
  const limpo = sanitizeHtml(texto, {
    allowedTags: [
      'p',
      'br',
      'strong',
      'b',
      'em',
      'i',
      'u',
      's',
      'strike',
      'ul',
      'ol',
      'li',
      'blockquote',
      'pre',
      'code',
      'hr',
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
    ],
    allowedAttributes: {},
  })
  return isParecerVazio(limpo) ? null : limpo
}

async function validarPermRead(pessoaId?: string | null) {
  if (pessoaId) {
    const { validarPermissaoServer } = await import('./perfis')
    await validarPermissaoServer(pessoaId, RESOURCE, 'visualizar')
  }
}

async function validarPermWrite(pessoaId?: string | null) {
  if (pessoaId) {
    const { validarPermissaoServer } = await import('./perfis')
    await validarPermissaoServer(pessoaId, RESOURCE, 'editar')
  }
}

// ─── Tipos ───

export type PessoaResumida = {
  id: string
  nome_completo: string
  cpf: string
}

export type TurmaResumida = {
  id: string
  matricula_id: string
  ano_letivo_id: string
  ano_letivo_descricao: string
  nome: string
  etapa_nome: string
}

export type DadosPessoais = {
  id: string
  nome_completo: string
  data_nascimento: string | null
  sexo: string | null
  cpf: string | null
  logradouro: string | null
  numero: string | null
  bairro: string | null
  complemento: string | null
  municipio_residencia: string | null
  telefone_celular: string | null
  telefone_fixo: string | null
  whatsapp: string | null
  telefone_secundario: string | null
  email: string | null
  filiacao_declarada: string | null
  filiacao_1: string | null
  filiacao_2: string | null
}

export type SaudeEstudante = {
  medicamentos: string | null
  condicoes: string | null
  deficiencia: boolean | null
  cegueira: boolean | null
  baixa_visao: boolean | null
  visao_monocular: boolean | null
  surdez: boolean | null
  deficiencia_auditiva: boolean | null
  surdocegueira: boolean | null
  deficiencia_fisica: boolean | null
  deficiencia_intelectual: boolean | null
  deficiencia_multipla: boolean | null
  tea: boolean | null
  altas_habilidades: boolean | null
  transtorno_aprendizagem: boolean | null
  discalculia: boolean | null
  disgrafia: boolean | null
  dislalia: boolean | null
  dislexia: boolean | null
  tdah: boolean | null
  tpac: boolean | null
  auxilio_ledor: boolean | null
  auxilio_transcricao: boolean | null
  guia_interprete: boolean | null
  tradutor_libras: boolean | null
  leitura_labial: boolean | null
  prova_ampliada: boolean | null
  prova_superampliada: boolean | null
  cd_audio: boolean | null
  prova_libras: boolean | null
  prova_video_libras: boolean | null
  material_braille: boolean | null
  prova_braille: boolean | null
  tempo_adicional: boolean | null
  nenhum_recurso: boolean | null
}

export type FrequenciaGeral = {
  percentual: number
  presencas: number
  total: number
}

export type FrequenciaPorDisciplina = {
  disciplina_id: string
  disciplina_nome: string
  percentual: number
  presencas: number
  total: number
}

export type DesempenhoComparativo = {
  disciplinas: Array<{
    disciplina_id: string
    disciplina_nome: string
    aluno_nota: number | null
    turma_media: number
  }>
  periodo: number
}

export type PeriodoAvaliacao = {
  numero: number
  label: string
}

export type HistoricoAno = {
  ano_letivo_id: string
  ano: number
  turma_id: string
  turma_nome: string
  etapa_nome: string
  situacao: string
  frequencia_percentual: number | null
}

export type Ocorrencia = {
  id: string
  titulo: string | null
  tipo: string
  descricao: string
  data_ocorrencia: string
  turma_nome: string | null
}

export type QuadroAulaItem = {
  dia_semana: number
  horario_inicial: string
  horario_final: string
  disciplina_nome: string
  professor_nome: string | null
}

export type IntervaloQuadroItem = {
  hora_inicial: string
  hora_final: string
}

export type QuadroAulasPainel = {
  aulas: QuadroAulaItem[]
  intervalos: IntervaloQuadroItem[]
}

export type NotasDetalhadas = {
  disciplinas: Array<{
    disciplina_id: string
    disciplina_nome: string
    periodos: Array<{
      periodo: number
      nota: number | null
      nota_original: number | null
      faltas: number
      tem_recuperacao: boolean
      nota_recuperacao: number | null
    }>
    media_final: number | null
    total_faltas: number
    frequencia_percentual: number | null
  }>
  total_dias_letivos: number | null
}

export type IndicadoresAvaliados = {
  disciplinas: Array<{
    disciplina_id: string
    disciplina_nome: string
    indicadores: Array<{
      indicador_id: string
      descricao: string
      periodos: Array<{
        periodo: number
        nivel_id: string | null
        nivel_descricao: string | null
        nivel_sigla: string | null
        observacao: string | null
      }>
    }>
  }>
}

export type DisciplinaContextoPedagogico = {
  matriz_disciplina_id: string
  disciplina_id: string
  nome: string
}

export type ContextoPedagogicoTurma = {
  temParecer: boolean
  temIndicador: boolean
  registroGeralParecer: boolean
  quantidadePeriodosParecer: number
  quantidadePeriodosNivel: number
  quantidadePeriodosNumerico: number
  disciplinas: DisciplinaContextoPedagogico[]
}

export type DesempenhoPainelDados = {
  contexto: ContextoPedagogicoTurma | null
  periodos: PeriodoAvaliacao[]
  comparativos: Array<DesempenhoComparativo | null>
  pareceres: ParecerPainel[]
  indicadores: IndicadoresAvaliados
}

export type PainelAlunoOverview = {
  dadosPessoais: DadosPessoais | null
  saude: SaudeEstudante | null
  resumo: ResumoAluno | null
  situacao: string | null
  financeiro: import('@/lib/faturamento-tipos').FinanceiroMatriculaPainel | null
  financeiroErro: string | null
}

export type ParecerPainel = {
  id: string
  disciplina_id: string | null
  periodo: number
  texto_parecer: string | null
  updated_at: string | null
}

export type HistoricoManualRecord = {
  id: string
  person_id: string
  year_name: string
  carga_horaria: number | null
  dias_letivos: number | null
  estado: string | null
  municipio: string | null
  unidade_escolar: string | null
  etapa_nome: string | null
  situacao: string | null
  observacoes: string | null
  disciplinas: Array<{
    id: string
    disciplina_id: string | null
    disciplina_nome: string
    media_final: number
    carga_horaria_anual: number | null
    parte_diversificada: boolean
  }>
}

// ─── Server Actions ───

export async function buscarPessoasMatriculadas(
  termo: string,
  schoolId: string | null,
  pessoaId?: string | null
): Promise<PessoaResumida[]> {
  await validarPermRead(pessoaId)

  let anoQuery = supabase
    .from('academico_anos_letivos')
    .select('id')
    .eq('status', 'ativo')

  if (schoolId) anoQuery = anoQuery.eq('school_id', schoolId)

  const { data: anoVigente } = await anoQuery.maybeSingle()

  if (!anoVigente) throw new Error('Nenhum ano letivo ativo encontrado para esta escola.')

  const cpfDigits = termo.replace(/\D/g, '')

  // Busca pessoas que tenham matrícula ativa no ano letivo vigente da escola
  // Tenta RPC primeiro (mais performática)
  const { data: rpcData, error: rpcError } = await supabase.rpc(
    'buscar_pessoas_matriculadas',
    {
      p_termo: termo,
      p_cpf_digits: cpfDigits || null,
      p_school_id: schoolId,
    }
  )

  if (!rpcError && rpcData && rpcData.length > 0) return rpcData as PessoaResumida[]

  // Fallback: busca pessoas por nome e filtra matrículas ativas
  let pessoasQuery = supabase
    .from('people')
    .select('id, nome_completo, cpf')

  if (schoolId) pessoasQuery = pessoasQuery.eq('school_id', schoolId)

  if (cpfDigits) {
    pessoasQuery = pessoasQuery
      .or(`nome_completo.ilike.%${termo}%,cpf.ilike.%${cpfDigits}%`)
  } else {
    pessoasQuery = pessoasQuery.ilike('nome_completo', `%${termo}%`)
  }

  const { data: pessoas, error: pessoasError } = await pessoasQuery.limit(30)

  if (pessoasError) throw new Error(`Erro ao buscar pessoas: ${pessoasError.message}`)
  if (!pessoas || pessoas.length === 0) return []

  const pessoaIds = pessoas.map(p => p.id)

  let matriculasQuery = supabase
    .from('academico_matriculas')
    .select('aluno_id')
    .eq('ano_letivo_id', anoVigente.id)
    .eq('ativo', true)
    .in('aluno_id', pessoaIds)

  if (schoolId) matriculasQuery = matriculasQuery.eq('school_id', schoolId)

  const { data: matriculas, error: matriculasError } = await matriculasQuery

  if (matriculasError) throw new Error(`Erro ao verificar matrículas: ${matriculasError.message}`)
  if (!matriculas || matriculas.length === 0) return []

  const matriculadosIds = new Set(matriculas.map(m => m.aluno_id))

  return pessoas
    .filter(p => matriculadosIds.has(p.id))
    .map(p => ({ id: p.id, nome_completo: p.nome_completo || '', cpf: p.cpf || '' }))
}

export async function getTurmasDaPessoa(
  pessoaId: string,
  schoolId: string | null,
  pessoaLogadaId?: string | null
): Promise<TurmaResumida[]> {
  await validarPermRead(pessoaLogadaId)

  let anoVigente: { id: string; descricao?: string; status?: string } | null = null

  let anoAtivoQuery = supabase
    .from('academico_anos_letivos')
    .select('id, descricao, status')
    .eq('status', 'ativo')

  if (schoolId) anoAtivoQuery = anoAtivoQuery.eq('school_id', schoolId)

  const { data: anoAtivo, error: errAno } = await anoAtivoQuery.maybeSingle()

  if (errAno) throw new Error(`Erro ao buscar ano letivo: ${errAno.message}`)

  if (anoAtivo) {
    anoVigente = anoAtivo
  } else {
    let ultimoQuery = supabase
      .from('academico_anos_letivos')
      .select('id')
      .order('data_inicio', { ascending: false })

    if (schoolId) ultimoQuery = ultimoQuery.eq('school_id', schoolId)

    const { data: ultimo } = await ultimoQuery
      .limit(1)
      .maybeSingle()
    if (ultimo) anoVigente = ultimo
  }

  if (!anoVigente) return []

  let matTurmaQuery = supabase
    .from('academico_matriculas')
    .select('id, turma_id, ano_letivo_id, turmas!turma_id(nome, etapa_ensino_id)')
    .eq('aluno_id', pessoaId)
    .eq('ano_letivo_id', anoVigente.id)
    .eq('ativo', true)

  if (schoolId) matTurmaQuery = matTurmaQuery.eq('school_id', schoolId)

  const { data, error: errMat } = await matTurmaQuery

  if (errMat) throw new Error(`Erro ao buscar matrículas: ${errMat.message}`)
  if (!data || data.length === 0) return []

  // Busca nomes das etapas
  const etapaIds = [...new Set(data.map(m => (m.turmas as any)?.etapa_ensino_id).filter(Boolean))]
  const { data: etapas } = await supabase
    .from('academico_etapas_ensino')
    .select('id, nome')
    .in('id', etapaIds)

  const mapaEtapas = new Map((etapas || []).map(e => [e.id, e.nome]))
  const descricaoAno = anoVigente.descricao || String(anoVigente.id).slice(0, 4)

  return data.map(item => ({
    id: item.turma_id,
    matricula_id: item.id,
    ano_letivo_id: item.ano_letivo_id || anoVigente.id,
    ano_letivo_descricao: descricaoAno,
    nome: (item.turmas as any)?.nome || '',
    etapa_nome: mapaEtapas.get((item.turmas as any)?.etapa_ensino_id) || '',
  }))
}

async function obterDadosPessoaisRaw(pessoaId: string): Promise<DadosPessoais | null> {
  const { data } = await supabase
    .from('people')
    .select('id, nome_completo, data_nascimento, sexo, cpf, logradouro, numero, bairro, complemento, municipio_residencia, telefone_celular, telefone_fixo, whatsapp, telefone_secundario, email, filiacao_declarada, filiacao_1, filiacao_2')
    .eq('id', pessoaId)
    .single()

  if (!data) return null
  return data as DadosPessoais
}

export async function getDadosPessoais(
  pessoaId: string,
  pessoaLogadaId?: string | null
): Promise<DadosPessoais | null> {
  await validarPermRead(pessoaLogadaId)
  return obterDadosPessoaisRaw(pessoaId)
}

async function obterSaudeEstudanteRaw(
  pessoaId: string,
  schoolId: string | null
): Promise<SaudeEstudante | null> {
  let saudeQuery = supabase
    .from('saude_estudantes')
    .select('medicamentos, condicoes')
    .eq('person_id', pessoaId)

  if (schoolId) saudeQuery = saudeQuery.eq('school_id', schoolId)

  const [saudeRes, peopleRes] = await Promise.all([
    saudeQuery.maybeSingle(),
    supabase
      .from('people')
      .select(`
        deficiencia, cegueira, baixa_visao, visao_monocular,
        surdez, deficiencia_auditiva, surdocegueira,
        deficiencia_fisica, deficiencia_intelectual, deficiencia_multipla,
        tea, altas_habilidades, transtorno_aprendizagem,
        discalculia, disgrafia, dislalia, dislexia, tdah, tpac,
        auxilio_ledor, auxilio_transcricao, guia_interprete,
        tradutor_libras, leitura_labial, prova_ampliada,
        prova_superampliada, cd_audio, prova_libras,
        prova_video_libras, material_braille, prova_braille,
        tempo_adicional, nenhum_recurso
      `)
      .eq('id', pessoaId)
      .maybeSingle(),
  ])

  return {
    medicamentos: saudeRes.data?.medicamentos || null,
    condicoes: saudeRes.data?.condicoes || null,
    ...(peopleRes.data || {}),
  } as SaudeEstudante
}

export async function getSaudeEstudante(
  pessoaId: string,
  schoolId: string | null,
  pessoaLogadaId?: string | null
): Promise<SaudeEstudante | null> {
  await validarPermRead(pessoaLogadaId)
  return obterSaudeEstudanteRaw(pessoaId, schoolId)
}

export async function getFrequenciaGeral(
  pessoaId: string,
  turmaId: string,
  pessoaLogadaId?: string | null
): Promise<FrequenciaGeral | null> {
  await validarPermRead(pessoaLogadaId)

  const { data: turma } = await supabase
    .from('turmas')
    .select('school_id, ano_letivo_id, etapa_ensino_id')
    .eq('id', turmaId)
    .maybeSingle()

  const criterioMap = await resolverCriterioFrequencia(
    turma ? [{ id: turmaId, ...turma }] : []
  )
  const freqTable = criterioMap.get(turmaId) === 'por_aula' ? 'academico_frequencias_aula' : 'academico_frequencias_dia'

  const { data: registros, error: errFreq } = await supabase
    .from(freqTable)
    .select('status, justificativa_abonada')
    .eq('turma_id', turmaId)
    .eq('aluno_id', pessoaId)
    .not('status', 'is', null)

  if (errFreq) return null

  let presencas = 0
  let total = 0
  for (const r of registros || []) {
    const classificacao = classificarRegistroFrequencia(r.status, r.justificativa_abonada)
    if (!classificacao.presenca && !classificacao.falta) continue
    total++
    if (classificacao.presenca) presencas++
  }

  if (total === 0) return null

  return {
    percentual: Math.round((presencas / total) * 100),
    presencas,
    total,
  }
}

export async function getFrequenciaPorDisciplina(
  pessoaId: string,
  turmaId: string,
  pessoaLogadaId?: string | null
): Promise<FrequenciaPorDisciplina[]> {
  await validarPermRead(pessoaLogadaId)

  const { data } = await supabase
    .from('academico_frequencias_aula')
    .select('disciplina_id, status, justificativa_abonada')
    .eq('turma_id', turmaId)
    .eq('aluno_id', pessoaId)

  if (!data?.length) return []

  const agrupado: Record<string, { presencas: number; total: number }> = {}

  for (const r of data) {
    const classificacao = classificarRegistroFrequencia(r.status, r.justificativa_abonada)
    if (!classificacao.presenca && !classificacao.falta) continue
    if (!agrupado[r.disciplina_id]) agrupado[r.disciplina_id] = { presencas: 0, total: 0 }
    agrupado[r.disciplina_id].total++
    if (classificacao.presenca) agrupado[r.disciplina_id].presencas++
  }

  const discIds = Object.keys(agrupado)

  const { data: nomes } = await supabase
    .from('academico_matriz_disciplinas')
    .select('id, disciplina:disciplina_id(nome)')
    .in('id', discIds)

  const mapaNomes = new Map<string, string>()
  if (nomes) {
    for (const n of nomes) {
      const disciplina = n.disciplina as unknown as { nome: string } | null
      mapaNomes.set(n.id, disciplina?.nome || n.id)
    }
  }

  return Object.entries(agrupado).map(([disciplina_id, vals]) => ({
    disciplina_id,
    disciplina_nome: mapaNomes.get(disciplina_id) || disciplina_id,
    percentual: Math.round((vals.presencas / vals.total) * 100),
    presencas: vals.presencas,
    total: vals.total,
  }))
}

export async function getPeriodosAvaliacao(
  turmaId: string,
  pessoaLogadaId?: string | null
): Promise<PeriodoAvaliacao[]> {
  await validarPermRead(pessoaLogadaId)

  const { data: turma } = await supabase
    .from('turmas')
    .select('school_id, ano_letivo_id, etapa_ensino_id')
    .eq('id', turmaId)
    .single()

  if (!turma) return []

  const { data: matriz } = await supabase
    .from('academico_matrizes_curriculares')
    .select('metodo_avaliacao_id')
    .eq('school_id', turma.school_id)
    .eq('ano_letivo_id', turma.ano_letivo_id)
    .eq('etapa_ensino_id', turma.etapa_ensino_id)
    .maybeSingle()

  if (!matriz?.metodo_avaliacao_id) return []

  const { data: metodo } = await supabase
    .from('academico_metodos_avaliacao')
    .select('quantidade_periodos_numerico')
    .eq('id', matriz.metodo_avaliacao_id)
    .single()

  const qtd = metodo?.quantidade_periodos_numerico || 0
  const periodos: PeriodoAvaliacao[] = []

  for (let i = 1; i <= qtd; i++) {
    periodos.push({ numero: i, label: `${i}º Período` })
  }

  return periodos
}

export async function getDesempenhoComparativo(
  pessoaId: string,
  turmaId: string,
  periodo: number | null,
  pessoaLogadaId?: string | null
): Promise<DesempenhoComparativo | null> {
  await validarPermRead(pessoaLogadaId)

  const query = supabase
    .from('academico_notas')
    .select('aluno_id, disciplina_id, valor')
    .eq('turma_id', turmaId)
    .not('valor', 'is', null)

  if (periodo) query.eq('periodo', periodo)

  const { data } = await query

  if (!data?.length) return null

  // Agrupar por disciplina
  const discMap = new Map<string, { notasAluno: number[]; notasTurma: number[] }>()
  for (const n of data) {
    if (!discMap.has(n.disciplina_id)) {
      discMap.set(n.disciplina_id, { notasAluno: [], notasTurma: [] })
    }
    const entry = discMap.get(n.disciplina_id)!
    if (n.aluno_id === pessoaId) entry.notasAluno.push(n.valor!)
    entry.notasTurma.push(n.valor!)
  }

  const discIds = [...discMap.keys()]

  // Buscar nomes das disciplinas
  const { data: nomes } = await supabase
    .from('academico_matriz_disciplinas')
    .select('id, disciplina:disciplina_id(nome)')
    .in('id', discIds)

  const mapaNomes = new Map<string, string>()
  if (nomes) {
    for (const n of nomes) {
      const disciplina = n.disciplina as unknown as { nome: string } | null
      mapaNomes.set(n.id, disciplina?.nome || n.id)
    }
  }

  const disciplinas = discIds.map(id => {
    const entry = discMap.get(id)!
    const mediaAluno = entry.notasAluno.length
      ? Math.round((entry.notasAluno.reduce((a, b) => a + b, 0) / entry.notasAluno.length) * 100) / 100
      : null
    const mediaTurma = Math.round((entry.notasTurma.reduce((a, b) => a + b, 0) / entry.notasTurma.length) * 100) / 100

    return {
      disciplina_id: id,
      disciplina_nome: mapaNomes.get(id) || id,
      aluno_nota: mediaAluno,
      turma_media: mediaTurma,
    }
  })

  return { disciplinas, periodo: periodo || 0 }
}

type TurmaCombo = {
  id: string
  school_id: string
  ano_letivo_id: string
  etapa_ensino_id: string | null
}

async function resolverCriterioFrequencia(turmas: TurmaCombo[]): Promise<Map<string, string>> {
  const mapa = new Map<string, string>()
  if (!turmas.length) return mapa

  const combosUnicos = new Map<string, TurmaCombo>()
  for (const t of turmas) {
    if (!t.school_id || !t.ano_letivo_id || !t.etapa_ensino_id) continue
    const key = `${t.school_id}|${t.ano_letivo_id}|${t.etapa_ensino_id}`
    combosUnicos.set(key, t)
  }

  const metodoPorCombo = new Map<string, string>()
  if (combosUnicos.size) {
    const orFilters = [...combosUnicos.values()].map(
      c =>
        `and(school_id.eq.${c.school_id},ano_letivo_id.eq.${c.ano_letivo_id},etapa_ensino_id.eq.${c.etapa_ensino_id})`
    )
    const { data: matrizes } = await supabase
      .from('academico_matrizes_curriculares')
      .select('school_id, ano_letivo_id, etapa_ensino_id, metodo_avaliacao_id')
      .or(orFilters.join(','))

    const metodoIds = [...new Set((matrizes || []).map(m => m.metodo_avaliacao_id).filter(Boolean))]
    const criterioPorMetodo = new Map<string, string>()
    if (metodoIds.length) {
      const { data: metodos } = await supabase
        .from('academico_metodos_avaliacao')
        .select('id, criterio_frequencia')
        .in('id', metodoIds)
      for (const mt of metodos || []) {
        criterioPorMetodo.set(mt.id, mt.criterio_frequencia || 'por_dia')
      }
    }

    for (const m of matrizes || []) {
      const key = `${m.school_id}|${m.ano_letivo_id}|${m.etapa_ensino_id}`
      if (m.metodo_avaliacao_id) {
        metodoPorCombo.set(key, criterioPorMetodo.get(m.metodo_avaliacao_id) || 'por_dia')
      }
    }
  }

  for (const t of turmas) {
    const key = `${t.school_id}|${t.ano_letivo_id}|${t.etapa_ensino_id}`
    mapa.set(t.id, metodoPorCombo.get(key) || 'por_dia')
  }

  return mapa
}

async function obterHistoricoSistemaRaw(pessoaId: string): Promise<HistoricoAno[]> {
  const { data } = await supabase
    .from('academico_matriculas')
    .select('id, ano_letivo_id, turma_id, situacao')
    .eq('aluno_id', pessoaId)
    .order('created_at', { ascending: false })

  if (!data?.length) return []

  const anoIds = [...new Set(data.map(m => m.ano_letivo_id))]
  const turmaIds = [...new Set(data.map(m => m.turma_id))]

  const [{ data: anos }, { data: turmas }] = await Promise.all([
    supabase.from('academico_anos_letivos').select('id, descricao').in('id', anoIds),
    supabase
      .from('turmas')
      .select('id, nome, school_id, ano_letivo_id, etapa_ensino_id')
      .in('id', turmaIds),
  ])

  const etapaIds = [...new Set((turmas || []).map(t => t.etapa_ensino_id).filter(Boolean))]
  const [{ data: etapas }, criterioMap] = await Promise.all([
    etapaIds.length
      ? supabase.from('academico_etapas_ensino').select('id, etapa_nome').in('id', etapaIds)
      : Promise.resolve({ data: [] as Array<{ id: string; etapa_nome: string }> }),
    resolverCriterioFrequencia((turmas || []) as TurmaCombo[]),
  ])

  const anoMap = new Map<string, number>()
  for (const a of (anos || []) as Array<{ id: string; descricao: string | null }>) {
    const num = parseInt(a.descricao?.toString().replace(/\D/g, '') || '')
    if (!isNaN(num)) anoMap.set(a.id, num)
  }
  const turmaMap = new Map((turmas || []).map(t => [t.id, t]))
  const etapaMap = new Map((etapas || []).map(e => [e.id, e.etapa_nome]))

  const registrosPorMatricula = await Promise.all(
    data.map(async (m) => {
      const freqTable = criterioMap.get(m.turma_id) === 'por_aula' ? 'academico_frequencias_aula' : 'academico_frequencias_dia'
      const { data: registros } = await supabase
        .from(freqTable)
        .select('status, justificativa_abonada')
        .eq('aluno_id', pessoaId)
        .eq('turma_id', m.turma_id)
        .not('status', 'is', null)
      return { m, registros: registros || [] }
    })
  )

  return registrosPorMatricula.map(({ m, registros }) => {
    let presencas = 0
    let total = 0
    for (const r of registros) {
      const classificacao = classificarRegistroFrequencia(r.status, r.justificativa_abonada)
      if (!classificacao.presenca && !classificacao.falta) continue
      total++
      if (classificacao.presenca) presencas++
    }
    const turma = turmaMap.get(m.turma_id) as { nome?: string; etapa_ensino_id?: string } | undefined
    const ano = anoMap.get(m.ano_letivo_id) ?? 0
    return {
      ano_letivo_id: m.ano_letivo_id,
      ano,
      turma_id: m.turma_id,
      turma_nome: turma?.nome || '',
      etapa_nome: turma?.etapa_ensino_id ? etapaMap.get(turma.etapa_ensino_id) || '' : '',
      situacao: m.situacao,
      frequencia_percentual: total ? Math.round((presencas / total) * 100) : null,
    }
  })
}

export async function getHistoricoSistema(
  pessoaId: string,
  pessoaLogadaId?: string | null
): Promise<HistoricoAno[]> {
  await validarPermRead(pessoaLogadaId)
  return obterHistoricoSistemaRaw(pessoaId)
}

export async function getNotasDetalhadas(
  pessoaId: string,
  turmaId: string,
  pessoaLogadaId?: string | null
): Promise<NotasDetalhadas> {
  await validarPermRead(pessoaLogadaId)

  const { data: notas } = await supabase
    .from('academico_notas')
    .select('disciplina_id, periodo, valor, descricao')
    .eq('aluno_id', pessoaId)
    .eq('turma_id', turmaId)
    .order('periodo')

  const { data: recuperacoes } = await supabase
    .from('academico_recuperacoes')
    .select('disciplina_id, periodo, tipo, valor')
    .eq('aluno_id', pessoaId)
    .eq('turma_id', turmaId)

  const { data: matricula } = await supabase
    .from('academico_matriculas')
    .select('data_matricula, data_saida')
    .eq('aluno_id', pessoaId)
    .eq('turma_id', turmaId)
    .maybeSingle()

  const dataInicio = matricula?.data_matricula || null
  const dataFim = matricula?.data_saida || null

  const { data: turma } = await supabase
    .from('turmas')
    .select('school_id, ano_letivo_id, etapa_ensino_id')
    .eq('id', turmaId)
    .maybeSingle()

  let tipoMediaPeriodo = 'ponderada'
  let mediaMaximaPeriodo = 10
  let criterioFrequencia = 'por_dia'
  let pesoMap = new Map<string, number>()

  if (turma) {
    const { data: matriz } = await supabase
      .from('academico_matrizes_curriculares')
      .select('metodo_avaliacao_id')
      .eq('school_id', turma.school_id)
      .eq('ano_letivo_id', turma.ano_letivo_id)
      .eq('etapa_ensino_id', turma.etapa_ensino_id)
      .maybeSingle()

    if (matriz?.metodo_avaliacao_id) {
      const { data: metodo } = await supabase
        .from('academico_metodos_avaliacao')
        .select('criterio_frequencia')
        .eq('id', matriz.metodo_avaliacao_id)
        .maybeSingle()

      if (metodo) criterioFrequencia = metodo.criterio_frequencia || 'por_dia'

      const { data: numerico } = await supabase
        .from('academico_metodos_avaliacao_numerico')
        .select('tipo_media_periodo, media_maxima_periodo, limitar_avaliacoes, avaliacoes_list')
        .eq('metodo_id', matriz.metodo_avaliacao_id)
        .maybeSingle()

      if (numerico) {
        tipoMediaPeriodo = (numerico as any).tipo_media_periodo || 'ponderada'
        mediaMaximaPeriodo = Number((numerico as any).media_maxima_periodo || 10)
        const avList = (numerico as any).avaliacoes_list || []
        if (Array.isArray(avList)) {
          for (const av of avList) {
            if (av?.nome) pesoMap.set(av.nome, Number(av.peso) || 1)
          }
        }
      }
    }
  }

  const discMap = new Map<string, Map<number, Array<{ valor: number | null; descricao: string | null }>>>()

  for (const n of notas || []) {
    if (!discMap.has(n.disciplina_id)) discMap.set(n.disciplina_id, new Map())
    const perMap = discMap.get(n.disciplina_id)!
    if (!perMap.has(n.periodo)) perMap.set(n.periodo, [])
    perMap.get(n.periodo)!.push({ valor: n.valor, descricao: n.descricao })
  }

  const recMap = new Map<string, Map<number, { valor: number | null; tipo: string }>>()
  for (const r of recuperacoes || []) {
    if (!recMap.has(r.disciplina_id)) recMap.set(r.disciplina_id, new Map())
    recMap.get(r.disciplina_id)!.set(r.periodo, { valor: r.valor, tipo: r.tipo })
  }

  const discIds = [...discMap.keys()]
  const { data: nomes } = discIds.length
    ? await supabase.from('academico_matriz_disciplinas').select('id, disciplina:disciplina_id(nome)').in('id', discIds)
    : { data: [] }

  const mapaNomes = new Map<string, string>()
  for (const n of nomes || []) {
    const disciplina = n.disciplina as unknown as { nome: string } | null
    mapaNomes.set(n.id, disciplina?.nome || n.id)
  }

  const freqTable = criterioFrequencia === 'por_aula' ? 'academico_frequencias_aula' : 'academico_frequencias_dia'
  const dateCol = criterioFrequencia === 'por_aula' ? 'data_aula' : 'dia_letivo'

  let registrosQuery = supabase
    .from(freqTable)
    .select('disciplina_id, status, justificativa_abonada')
    .eq('aluno_id', pessoaId)
    .eq('turma_id', turmaId)

  if (dataInicio) registrosQuery = registrosQuery.gte(dateCol, dataInicio)
  if (dataFim) registrosQuery = registrosQuery.lte(dateCol, dataFim)

  const { data: registrosFrequencia } = await registrosQuery

  const faltaMap = new Map<string, number>()
  const freqPorDiscMap = new Map<string, { presencas: number; total: number }>()
  let totalFaltasGeral = 0
  let totalPresencas = 0
  let totalDias = 0

  for (const r of registrosFrequencia || []) {
    const classificacao = classificarRegistroFrequencia(r.status, r.justificativa_abonada)
    if (!classificacao.presenca && !classificacao.falta) continue
    totalDias++
    if (classificacao.presenca) totalPresencas++
    if (classificacao.falta) {
      totalFaltasGeral++
      const did = r.disciplina_id
      if (did) faltaMap.set(did, (faltaMap.get(did) || 0) + 1)
    }
    if (criterioFrequencia === 'por_aula' && r.disciplina_id) {
      if (!freqPorDiscMap.has(r.disciplina_id)) freqPorDiscMap.set(r.disciplina_id, { presencas: 0, total: 0 })
      const entry = freqPorDiscMap.get(r.disciplina_id)!
      entry.total++
      if (classificacao.presenca) entry.presencas++
    }
  }

  const faltasPorDisciplina = criterioFrequencia === 'por_aula'
  const freqPercGeral = totalDias ? Math.round((totalPresencas / totalDias) * 100) : null

  const disciplinas = discIds.map(id => {
    const perMap = discMap.get(id)!
    const recDiscMap = recMap.get(id)
    const totalFaltas = faltasPorDisciplina ? (faltaMap.get(id) || 0) : totalFaltasGeral

    const periodos = [...perMap.entries()]
      .sort(([a], [b]) => a - b)
      .map(([periodo, notasArray]) => {
        const notasValidas = notasArray.filter(n => n.valor !== null) as Array<{ valor: number; descricao: string | null }>
        let notaOriginal: number | null = null

        if (notasValidas.length === 0) {
          // null
        } else if (tipoMediaPeriodo === 'somatoria') {
          notaOriginal = Math.min(
            notasValidas.reduce((a, n) => a + n.valor, 0),
            mediaMaximaPeriodo
          )
        } else {
          let somaPonderada = 0
          let somaPesos = 0
          for (const n of notasValidas) {
            const peso = pesoMap.get(n.descricao || '') ?? 1
            somaPonderada += n.valor * peso
            somaPesos += peso
          }
          notaOriginal = somaPesos > 0
            ? Math.round(Math.min(somaPonderada / somaPesos, mediaMaximaPeriodo) * 100) / 100
            : null
        }

        const rec = recDiscMap?.get(periodo)
        const temRecuperacao = rec?.valor != null && (rec.tipo === 'periodo' || rec.tipo === 'avaliacao')
        const notaRecuperacao = temRecuperacao ? rec!.valor : null
        const nota = temRecuperacao && notaRecuperacao != null
          ? Math.max(notaOriginal ?? 0, notaRecuperacao)
          : notaOriginal

        const faltasDisc = faltaMap.get(id) || 0

        return {
          periodo,
          nota,
          nota_original: notaOriginal,
          faltas: 0,
          tem_recuperacao: temRecuperacao,
          nota_recuperacao: notaRecuperacao,
        }
      })

    const notasValidasPeriodo = periodos.map(p => p.nota).filter(n => n !== null) as number[]
    const mediaFinal = notasValidasPeriodo.length
      ? Math.round((notasValidasPeriodo.reduce((a, b) => a + b, 0) / notasValidasPeriodo.length) * 100) / 100
      : null

    const freqDisc = freqPorDiscMap.get(id)
    const freqPerc = freqDisc
      ? (freqDisc.total ? Math.round((freqDisc.presencas / freqDisc.total) * 100) : null)
      : freqPercGeral

    return {
      disciplina_id: id,
      disciplina_nome: mapaNomes.get(id) || id,
      periodos,
      media_final: mediaFinal,
      total_faltas: totalFaltas,
      frequencia_percentual: freqPerc,
    }
  })

  return { disciplinas, total_dias_letivos: totalDias }
}

async function obterIndicadoresAvaliadosRaw(
  pessoaId: string,
  turmaId: string
): Promise<IndicadoresAvaliados> {
  const { data } = await supabase
    .from('academico_avaliacoes_indicadores')
    .select(`
      indicador_id,
      periodo,
      nivel_id,
      observacao,
      indicadores_avaliacao!indicador_id(
        descricao,
        disciplina_id,
        campo_experiencia
      )
    `)
    .eq('aluno_id', pessoaId)
    .eq('turma_id', turmaId)
    .order('periodo')

  if (!data?.length) return { disciplinas: [] }

  const discMap = new Map<string, {
    disciplina_id: string | null
    campo_experiencia: string | null
    indicadores: Map<string, {
      indicador_id: string
      descricao: string
      periodos: Map<number, { nivel_id: string | null; nivel_descricao: string | null; nivel_sigla: string | null; observacao: string | null }>
    }>
  }>()

  const nivelIds = new Set<string>()
  for (const a of data) {
    const ind = a.indicadores_avaliacao as unknown as { descricao: string; disciplina_id: string; campo_experiencia: string } | null
    if (!ind?.descricao) continue
    if (a.nivel_id) nivelIds.add(a.nivel_id)

    const key = ind.disciplina_id || ind.campo_experiencia || '__sem_vinculo__'

    if (!discMap.has(key)) {
      discMap.set(key, {
        disciplina_id: ind.disciplina_id || null,
        campo_experiencia: ind.campo_experiencia || null,
        indicadores: new Map(),
      })
    }
    const disc = discMap.get(key)!
    if (!disc.indicadores.has(a.indicador_id)) {
      disc.indicadores.set(a.indicador_id, {
        indicador_id: a.indicador_id,
        descricao: ind.descricao,
        periodos: new Map(),
      })
    }
    disc.indicadores.get(a.indicador_id)!.periodos.set(a.periodo, {
      nivel_id: a.nivel_id,
      nivel_descricao: null,
      nivel_sigla: null,
      observacao: a.observacao,
    })
  }

  const { data: niveis } = nivelIds.size
    ? await supabase.from('indicadores_niveis').select('id, descricao, sigla').in('id', [...nivelIds])
    : { data: [] }

  const nivelMap = new Map<string, { descricao: string; sigla: string }>()
  for (const n of niveis || []) {
    nivelMap.set(n.id, { descricao: n.descricao, sigla: n.sigla })
  }

  const discIds = [...discMap.values()].map(d => d.disciplina_id).filter(Boolean) as string[]
  const { data: discNomes } = discIds.length
    ? await supabase.from('academico_disciplinas').select('id, nome').in('id', discIds)
    : { data: [] }

  const discNomeMap = new Map<string, string>()
  for (const d of discNomes || []) {
    discNomeMap.set(d.id, d.nome)
  }

  const disciplinas = [...discMap.values()].map(disc => {
    const indicadores = [...disc.indicadores.values()].map(ind => {

      const periodos = [...ind.periodos.entries()]
        .sort(([a], [b]) => a - b)
        .map(([periodo, p]) => {
          const nivelInfo = p.nivel_id ? nivelMap.get(p.nivel_id) : null
          return {
            periodo,
            nivel_id: p.nivel_id,
            nivel_descricao: nivelInfo?.descricao || null,
            nivel_sigla: nivelInfo?.sigla || null,
            observacao: p.observacao,
          }
        })
      return { indicador_id: ind.indicador_id, descricao: ind.descricao, periodos }
    })

    const nome =
      (disc.disciplina_id && discNomeMap.get(disc.disciplina_id)) ||
      disc.campo_experiencia ||
      'Sem vínculo'

    return {
      disciplina_id: disc.disciplina_id || disc.campo_experiencia || nome,
      disciplina_nome: nome,
      indicadores,
    }
  })

  return { disciplinas }
}

export async function getIndicadoresAvaliados(
  pessoaId: string,
  turmaId: string,
  pessoaLogadaId?: string | null
): Promise<IndicadoresAvaliados> {
  await validarPermRead(pessoaLogadaId)
  await validarEscolaDaTurma(turmaId, pessoaLogadaId)
  return obterIndicadoresAvaliadosRaw(pessoaId, turmaId)
}

async function carregarDisciplinasDaTurma(turmaId: string): Promise<DisciplinaContextoPedagogico[]> {
  const { data: turmasDisc } = await supabase
    .from('turmas_disciplinas')
    .select('id, matriz_disciplina_id')
    .eq('turma_id', turmaId)

  const matrizIds = [...new Set((turmasDisc || []).map(td => td.matriz_disciplina_id).filter(Boolean))] as string[]
  if (matrizIds.length === 0) return []

  const { data: itens } = await supabase
    .from('academico_matriz_disciplinas')
    .select('id, disciplina_id, campo_experiencia_catalogo_id')
    .in('id', matrizIds)

  const matrizPorId = new Map<string, { id: string; disciplina_id: string | null; campo_experiencia_catalogo_id: string | null }>()
  for (const item of (itens || []) as Array<{
    id: string
    disciplina_id: string | null
    campo_experiencia_catalogo_id: string | null
  }>) {
    matrizPorId.set(item.id, item)
  }

  const discIds = [...new Set([...matrizPorId.values()].map(i => i.disciplina_id).filter(Boolean))] as string[]
  const catalogoIds = [...new Set(
    [...matrizPorId.values()].map(i => i.campo_experiencia_catalogo_id).filter(Boolean)
  )] as string[]

  const [discsRes, catalogoRes] = await Promise.all([
    discIds.length > 0
      ? supabase.from('academico_disciplinas').select('id, nome').in('id', discIds)
      : Promise.resolve({ data: [] as Array<{ id: string; nome: string }> }),
    catalogoIds.length > 0
      ? supabase
          .from('academico_campos_experiencia_catalogo')
          .select('id, campo_experiencia_id')
          .in('id', catalogoIds)
      : Promise.resolve({ data: [] as Array<{ id: string; campo_experiencia_id: string }> }),
  ])

  const nomesDisciplina = new Map<string, string>()
  for (const d of (discsRes.data || []) as Array<{ id: string; nome: string }>) {
    nomesDisciplina.set(d.id, d.nome)
  }

  const catalogoPorId = new Map(
    ((catalogoRes.data || []) as Array<{ id: string; campo_experiencia_id: string }>).map(c => [c.id, c.campo_experiencia_id])
  )
  const campoIds = [...new Set([...catalogoPorId.values()].filter(Boolean))]
  const nomesCampo = new Map<string, string>()
  if (campoIds.length > 0) {
    const { data: campos } = await supabase
      .from('bncc_campos_experiencia')
      .select('id, nome')
      .in('id', campoIds)
    for (const c of (campos || []) as Array<{ id: string; nome: string }>) {
      nomesCampo.set(c.id, c.nome)
    }
  }

  const nomeCampoPorMatriz = new Map<string, string>()
  for (const [matrizId, item] of matrizPorId) {
    if (item.campo_experiencia_catalogo_id) {
      const campoId = catalogoPorId.get(item.campo_experiencia_catalogo_id)
      const nome = campoId ? nomesCampo.get(campoId) : null
      if (nome) nomeCampoPorMatriz.set(matrizId, nome)
    }
  }

  const disciplinas: DisciplinaContextoPedagogico[] = []
  for (const td of (turmasDisc || []) as Array<{ matriz_disciplina_id: string | null }>) {
    const matrizId = td.matriz_disciplina_id
    if (!matrizId) continue
    const item = matrizPorId.get(matrizId)
    const nome = item?.disciplina_id
      ? nomesDisciplina.get(item.disciplina_id) || ''
      : nomeCampoPorMatriz.get(matrizId) || ''
    if (!nome) continue
    disciplinas.push({
      matriz_disciplina_id: matrizId,
      disciplina_id: item?.disciplina_id || '',
      nome,
    })
  }
  disciplinas.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  return disciplinas
}

export type DisciplinaProfissionaisPainel = {
  matriz_disciplina_id: string
  nome: string
  profissionais: string[]
}

export type DisciplinasProfissionaisTurma = {
  turma_nome: string
  disciplinas: DisciplinaProfissionaisPainel[]
}

export async function getDisciplinasProfissionaisTurma(
  turmaId: string,
  pessoaLogadaId?: string | null
): Promise<DisciplinasProfissionaisTurma> {
  await validarPermRead(pessoaLogadaId)

  const { data: turma } = await supabase
    .from('turmas')
    .select('id, nome, school_id')
    .eq('id', turmaId)
    .maybeSingle()

  if (!turma) throw new Error('Turma não encontrada')
  if (pessoaLogadaId) {
    const { validarEscolaDaPessoa } = await import('./perfis')
    await validarEscolaDaPessoa(pessoaLogadaId, turma.school_id)
  }

  const disciplinas = await carregarDisciplinasDaTurma(turmaId)
  const nomesPorMatriz = new Map<string, Set<string>>()
  const adicionarProf = (matrizId: string, nome: string) => {
    if (!nome) return
    const set = nomesPorMatriz.get(matrizId) || new Set<string>()
    set.add(nome)
    nomesPorMatriz.set(matrizId, set)
  }

  const { data: vinculos } = await supabase
    .from('turmas_profissionais')
    .select('person_id, disciplinas_ids, people(nome_completo)')
    .eq('turma_id', turmaId)
    .eq('ativo', true)

  type VinculoRow = {
    disciplinas_ids: string[] | null
    people: { nome_completo: string | null } | Array<{ nome_completo: string | null }> | null
  }
  for (const v of (vinculos || []) as unknown as VinculoRow[]) {
    const nome = Array.isArray(v.people)
      ? v.people[0]?.nome_completo || ''
      : v.people?.nome_completo || ''
    for (const matrizId of (v.disciplinas_ids || [])) {
      adicionarProf(matrizId, nome)
    }
  }

  // Fallback/complemento: professores alocados no Quadro de Aulas ativo
  const { data: quadro } = await supabase
    .from('quadro_aulas')
    .select('id')
    .eq('turma_id', turmaId)
    .eq('ativo', true)
    .maybeSingle()

  if (quadro?.id) {
    const { data: horarios } = await supabase
      .from('quadro_aulas_horarios')
      .select('professor_id, disciplina_id')
      .eq('quadro_aula_id', quadro.id)
      .eq('ativo', true)
      .not('professor_id', 'is', null)
      .not('disciplina_id', 'is', null)

    const profIds = [...new Set(((horarios || []) as Array<{ professor_id: string | null }>).map(h => h.professor_id).filter((id): id is string => Boolean(id)))]
    if (profIds.length > 0) {
      const { data: profs } = await supabase
        .from('people')
        .select('id, nome_completo')
        .in('id', profIds)
      const nomePorId = new Map(
        ((profs || []) as Array<{ id: string; nome_completo: string | null }>).map(p => [p.id, p.nome_completo || ''])
      )
      for (const h of (horarios || []) as Array<{ professor_id: string | null; disciplina_id: string | null }>) {
        if (h.professor_id && h.disciplina_id) {
          adicionarProf(h.disciplina_id, nomePorId.get(h.professor_id) || '')
        }
      }
    }
  }

  return {
    turma_nome: turma.nome || '',
    disciplinas: disciplinas.map(d => ({
      matriz_disciplina_id: d.matriz_disciplina_id,
      nome: d.nome,
      profissionais: [...(nomesPorMatriz.get(d.matriz_disciplina_id) || new Set<string>())]
        .sort((a, b) => a.localeCompare(b, 'pt-BR')),
    })),
  }
}

type TurmaInfoContexto = {
  school_id: string
  ano_letivo_id: string
  etapa_ensino_id: string | null
}

async function obterContextoPedagogicoTurmaRaw(
  turmaId: string,
  turmaDada?: TurmaInfoContexto | null
): Promise<ContextoPedagogicoTurma | null> {
  let turma = turmaDada ?? null
  const disciplinasPromise = carregarDisciplinasDaTurma(turmaId)

  if (!turma) {
    const { data } = await supabase
      .from('turmas')
      .select('school_id, ano_letivo_id, etapa_ensino_id')
      .eq('id', turmaId)
      .maybeSingle()
    turma = (data as TurmaInfoContexto | null) ?? null
  }

  const disciplinas = await disciplinasPromise
  if (!turma) return null
  if (!turma.etapa_ensino_id) return null

  const { data: matriz } = await supabase
    .from('academico_matrizes_curriculares')
    .select('metodo_avaliacao_id')
    .eq('school_id', turma.school_id)
    .eq('ano_letivo_id', turma.ano_letivo_id)
    .eq('etapa_ensino_id', turma.etapa_ensino_id)
    .limit(1)
    .maybeSingle()

  if (!matriz?.metodo_avaliacao_id) return null

  const [{ data: metodo }, { data: parecerConfig }] = await Promise.all([
    supabase
      .from('academico_metodos_avaliacao')
      .select('tipos_avaliacao, quantidade_periodos_numerico, quantidade_periodos_parecer, quantidade_periodos_nivel')
      .eq('id', matriz.metodo_avaliacao_id)
      .maybeSingle(),
    supabase
      .from('academico_metodos_parecer')
      .select('registro_geral')
      .eq('metodo_id', matriz.metodo_avaliacao_id)
      .maybeSingle(),
  ])

  if (!metodo) return null

  const tipos = (metodo.tipos_avaliacao || {}) as Record<string, unknown>
  const flagAtiva = (valor: unknown) => valor === true || valor === 'true'

  return {
    temParecer: flagAtiva(tipos.parecer),
    temIndicador: flagAtiva(tipos.nivel),
    registroGeralParecer: parecerConfig?.registro_geral === true,
    quantidadePeriodosParecer: Number(metodo.quantidade_periodos_parecer) || 4,
    quantidadePeriodosNivel: Number(metodo.quantidade_periodos_nivel) || 4,
    quantidadePeriodosNumerico: Number(metodo.quantidade_periodos_numerico) || 0,
    disciplinas,
  }
}

export async function getContextoPedagogicoTurma(
  turmaId: string,
  pessoaLogadaId?: string | null
): Promise<ContextoPedagogicoTurma | null> {
  await validarPermRead(pessoaLogadaId)
  const schoolId = await validarEscolaDaTurma(turmaId, pessoaLogadaId)
  if (!schoolId) return null
  return obterContextoPedagogicoTurmaRaw(turmaId)
}

async function obterPareceresPainelRaw(alunoId: string, schoolId: string): Promise<ParecerPainel[]> {
  const { data, error } = await supabase
    .from('academico_pareceres_descritivos')
    .select('id, disciplina_id, periodo, texto_parecer, updated_at')
    .eq('aluno_id', alunoId)
    .eq('school_id', schoolId)
    .order('periodo')

  if (error) throw error

  return ((data || []) as Array<{
    id: string
    disciplina_id: string | null
    periodo: number
    texto_parecer: string | null
    updated_at: string | null
  }>).map((p) => ({
    id: p.id,
    disciplina_id: p.disciplina_id ?? null,
    periodo: Number(p.periodo) || 0,
    texto_parecer: sanitizarParecerLeitura(p.texto_parecer),
    updated_at: p.updated_at,
  }))
}

export async function getPareceresPainelAluno(
  alunoId: string,
  turmaId: string,
  pessoaLogadaId?: string | null
): Promise<ParecerPainel[]> {
  await validarPermRead(pessoaLogadaId)
  const schoolId = await validarEscolaDaTurma(turmaId, pessoaLogadaId)
  if (!schoolId) return []
  return obterPareceresPainelRaw(alunoId, schoolId)
}

export async function getDesempenhoPainel(
  pessoaId: string,
  turmaId: string,
  pessoaLogadaId?: string | null
): Promise<DesempenhoPainelDados> {
  const { obterPermissoesAtor } = await import('./perfis')
  const [ator, turmaRes] = await Promise.all([
    obterPermissoesAtor(pessoaLogadaId, [RESOURCE], 'visualizar'),
    supabase
      .from('turmas')
      .select('school_id, ano_letivo_id, etapa_ensino_id')
      .eq('id', turmaId)
      .maybeSingle(),
  ])

  if (!ator.autenticado || !ator.permissoes[RESOURCE]) {
    throw new Error('Acesso negado: permissão insuficiente')
  }

  const schoolId = turmaRes.data?.school_id as string | undefined
  if (!schoolId) {
    return {
      contexto: null,
      periodos: [],
      comparativos: [],
      pareceres: [],
      indicadores: { disciplinas: [] },
    }
  }
  if (!ator.isSuperAdmin && ator.schoolId !== schoolId) {
    throw new Error('Acesso negado: permissão insuficiente')
  }

  const turmaInfo = turmaRes.data as {
    school_id: string
    ano_letivo_id: string
    etapa_ensino_id: string | null
  } | null

  const [contexto, pareceres, indicadores, notasRes] = await Promise.all([
    obterContextoPedagogicoTurmaRaw(turmaId, turmaInfo),
    obterPareceresPainelRaw(pessoaId, schoolId),
    obterIndicadoresAvaliadosRaw(pessoaId, turmaId),
    supabase
      .from('academico_notas')
      .select('aluno_id, disciplina_id, valor, periodo')
      .eq('turma_id', turmaId)
      .not('valor', 'is', null),
  ])

  const quantidadePeriodos = contexto?.quantidadePeriodosNumerico || 0
  const periodos: PeriodoAvaliacao[] = Array.from({ length: quantidadePeriodos }, (_, i) => ({
    numero: i + 1,
    label: `${i + 1}º Período`,
  }))

  const notas = (notasRes.data || []) as Array<{
    aluno_id: string
    disciplina_id: string | null
    valor: number | string | null
    periodo: number | null
  }>

  const nomePorDisciplina = new Map<string, string>()
  for (const d of contexto?.disciplinas || []) {
    nomePorDisciplina.set(d.matriz_disciplina_id, d.nome)
  }

  const idsSemNome = [...new Set(
    notas
      .map(n => n.disciplina_id)
      .filter((id): id is string => Boolean(id) && !nomePorDisciplina.has(id as string))
  )]
  if (idsSemNome.length > 0) {
    const { data: matrizes } = await supabase
      .from('academico_matriz_disciplinas')
      .select('id, disciplina:disciplina_id(nome)')
      .in('id', idsSemNome)
    for (const m of (matrizes || []) as unknown as Array<{
      id: string
      disciplina: { nome: string } | Array<{ nome: string }> | null
    }>) {
      const disciplina = Array.isArray(m.disciplina) ? m.disciplina[0] : m.disciplina
      nomePorDisciplina.set(m.id, disciplina?.nome || m.id)
    }
  }

  const comparativos: Array<DesempenhoComparativo | null> = periodos.map((p) => {
    const notasPeriodo = notas.filter(n => Number(n.periodo) === p.numero)
    if (notasPeriodo.length === 0) return null

    const porDisciplina = new Map<string, { notasAluno: number[]; notasTurma: number[] }>()
    for (const n of notasPeriodo) {
      if (!n.disciplina_id || n.valor === null || n.valor === undefined) continue
      const valor = Number(n.valor)
      if (!Number.isFinite(valor)) continue
      const entry = porDisciplina.get(n.disciplina_id) || { notasAluno: [], notasTurma: [] }
      if (n.aluno_id === pessoaId) entry.notasAluno.push(valor)
      entry.notasTurma.push(valor)
      porDisciplina.set(n.disciplina_id, entry)
    }

    const disciplinas = [...porDisciplina.entries()]
      .map(([disciplina_id, entry]) => {
        const aluno_nota = entry.notasAluno.length
          ? Math.round((entry.notasAluno.reduce((a, b) => a + b, 0) / entry.notasAluno.length) * 100) / 100
          : null
        const turma_media = Math.round((entry.notasTurma.reduce((a, b) => a + b, 0) / entry.notasTurma.length) * 100) / 100
        return {
          disciplina_id,
          disciplina_nome: nomePorDisciplina.get(disciplina_id) || disciplina_id,
          aluno_nota,
          turma_media,
        }
      })
      .sort((a, b) => a.disciplina_nome.localeCompare(b.disciplina_nome, 'pt-BR'))

    return { periodo: p.numero, disciplinas }
  })

  return { contexto, periodos, comparativos, pareceres, indicadores }
}

export async function getPainelAlunoOverview(
  pessoaId: string,
  turmaId: string | null,
  matriculaId: string | null,
  schoolId: string | null,
  pessoaLogadaId?: string | null
): Promise<PainelAlunoOverview> {
  const { validarPermissoesComEscola } = await import('./perfis')
  const ator = await validarPermissoesComEscola(
    pessoaLogadaId,
    schoolId,
    [RESOURCE, 'faturamento.visao-geral', 'faturamento.cobrancas'],
    'visualizar'
  )
  if (!ator.autenticado || !ator.permissoes[RESOURCE]) {
    throw new Error('Acesso negado: permissão insuficiente')
  }
  const podeFinanceiro = ator.permissoes['faturamento.visao-geral'] || ator.permissoes['faturamento.cobrancas']

  const financeiroPromise = (async (): Promise<{
    financeiro: PainelAlunoOverview['financeiro']
    financeiroErro: string | null
  }> => {
    if (!turmaId || !matriculaId || !podeFinanceiro) return { financeiro: null, financeiroErro: null }
    try {
      const carregado = await carregarFinanceiroMatriculaRaw(matriculaId)
      if (!carregado) return { financeiro: null, financeiroErro: 'Matrícula não encontrada' }
      if (schoolId && carregado.schoolId !== schoolId) {
        return { financeiro: null, financeiroErro: 'Acesso negado: permissão insuficiente' }
      }
      return { financeiro: carregado.dados, financeiroErro: null }
    } catch (e: unknown) {
      return {
        financeiro: null,
        financeiroErro: e instanceof Error ? e.message : 'Não foi possível carregar os dados financeiros.',
      }
    }
  })()

  const [dadosPessoais, saude, resumo, situacao, financeiroResult] = await Promise.all([
    obterDadosPessoaisRaw(pessoaId),
    obterSaudeEstudanteRaw(pessoaId, schoolId),
    turmaId ? obterResumoAlunoRaw(pessoaId, turmaId, schoolId).catch(() => null) : Promise.resolve(null),
    turmaId ? obterSituacaoMatriculaRaw(pessoaId, turmaId).catch(() => null) : Promise.resolve(null),
    financeiroPromise,
  ])

  return {
    dadosPessoais,
    saude,
    resumo,
    situacao,
    financeiro: financeiroResult.financeiro,
    financeiroErro: financeiroResult.financeiroErro,
  }
}

export async function getQuadroAulas(
  turmaId: string,
  pessoaLogadaId?: string | null
): Promise<QuadroAulasPainel> {
  const { obterPermissoesAtor } = await import('./perfis')
  const [ator, turmaRes] = await Promise.all([
    obterPermissoesAtor(pessoaLogadaId, [RESOURCE], 'visualizar'),
    supabase.from('turmas').select('school_id').eq('id', turmaId).maybeSingle(),
  ])
  if (!ator.autenticado || !ator.permissoes[RESOURCE]) {
    throw new Error('Acesso negado: permissão insuficiente')
  }
  const schoolIdTurma = turmaRes.data?.school_id as string | undefined
  if (!schoolIdTurma) return { aulas: [], intervalos: [] }
  if (!ator.isSuperAdmin && ator.schoolId !== schoolIdTurma) {
    throw new Error('Acesso negado: permissão insuficiente')
  }

  const { data: quadro } = await supabase
    .from('quadro_aulas')
    .select('id, intervalos')
    .eq('turma_id', turmaId)
    .eq('ativo', true)
    .maybeSingle()

  if (!quadro) return { aulas: [], intervalos: [] }

  const { data: horarios } = await supabase
    .from('quadro_aulas_horarios')
    .select('dia_semana, horario_inicial, horario_final, disciplina_id, professor_id')
    .eq('quadro_aula_id', quadro.id)
    .eq('ativo', true)
    .order('dia_semana')
    .order('horario_inicial')

  const rows = (horarios || []) as Array<{
    dia_semana: number
    horario_inicial: string
    horario_final: string
    disciplina_id: string | null
    professor_id: string | null
  }>

  const discIds = [...new Set(rows.map(h => h.disciplina_id).filter((id): id is string => Boolean(id)))]
  const profIds = [...new Set(rows.map(h => h.professor_id).filter((id): id is string => Boolean(id)))]

  const [{ data: discNames }, { data: profNames }] = await Promise.all([
    discIds.length
      ? supabase
          .from('academico_matriz_disciplinas')
          .select('id, disciplina:disciplina_id(nome)')
          .in('id', discIds)
      : Promise.resolve({ data: [] }),
    profIds.length
      ? supabase.from('people').select('id, nome_completo').in('id', profIds)
      : Promise.resolve({ data: [] }),
  ])

  const mapaNomes = new Map<string, string>()
  if (discNames) {
    for (const d of discNames as Array<{ id: string; disciplina: { nome: string } | null }>) {
      const disciplina = d.disciplina as unknown as { nome: string } | null
      mapaNomes.set(d.id, disciplina?.nome || d.id)
    }
  }

  const mapaProfs = new Map<string, string>()
  for (const p of (profNames || []) as Array<{ id: string; nome_completo: string | null }>) {
    if (p.nome_completo) mapaProfs.set(p.id, p.nome_completo)
  }

  const intervalos: IntervaloQuadroItem[] = []
  const intervalosRaw = Array.isArray(quadro.intervalos) ? quadro.intervalos : []
  for (const item of intervalosRaw as Array<{ hora_inicial?: string; hora_final?: string }>) {
    const horaInicial = String(item?.hora_inicial || '').slice(0, 5)
    const horaFinal = String(item?.hora_final || '').slice(0, 5)
    if (!/^\d{2}:\d{2}$/.test(horaInicial) || !/^\d{2}:\d{2}$/.test(horaFinal) || horaFinal <= horaInicial) {
      continue
    }
    intervalos.push({ hora_inicial: horaInicial, hora_final: horaFinal })
  }
  intervalos.sort((a, b) => a.hora_inicial.localeCompare(b.hora_inicial))

  return {
    aulas: rows.map(h => ({
      dia_semana: h.dia_semana,
      horario_inicial: String(h.horario_inicial).slice(0, 5),
      horario_final: String(h.horario_final).slice(0, 5),
      disciplina_nome: h.disciplina_id ? mapaNomes.get(h.disciplina_id) || '' : '',
      professor_nome: h.professor_id ? mapaProfs.get(h.professor_id) || null : null,
    })),
    intervalos,
  }
}

async function obterOcorrenciasRaw(
  pessoaId: string,
  schoolId: string | null
): Promise<Ocorrencia[]> {
  // Schema canônico (spec 026): vínculo N:N via ocorrencias_alunos
  const { data: vinc } = await supabase
    .from('ocorrencias_alunos')
    .select('ocorrencia_id')
    .eq('aluno_id', pessoaId)

  const idsJunction = [...new Set(((vinc ?? []) as Array<{ ocorrencia_id: string }>).map(v => v.ocorrencia_id))]

  let novas: Array<{ id: string; titulo: string | null; tipo: string; detalhes: string | null; data_ocorrencia: string }> = []
  if (idsJunction.length > 0) {
    let novasQuery = supabase
      .from('ocorrencias')
      .select('id, titulo, tipo, detalhes, data_ocorrencia')
      .in('id', idsJunction)
      .order('data_ocorrencia', { ascending: false })
      .limit(50)

    if (schoolId) novasQuery = novasQuery.eq('school_id', schoolId)

    const { data } = await novasQuery
    novas = (data ?? []) as typeof novas
  }

  // Compatibilidade legada: registros antigos com person_id direto.
  // Colunas legadas podem não existir em todos os ambientes — falha silenciosa.
  let legadas: Ocorrencia[] = []
  try {
    let legQuery = supabase
      .from('ocorrencias')
      .select('id, tipo, descricao, data_ocorrencia, turma_id')
      .eq('person_id', pessoaId)
      .order('data_ocorrencia', { ascending: false })
      .limit(50)

    if (schoolId) legQuery = legQuery.eq('school_id', schoolId)
    if (idsJunction.length > 0) legQuery = legQuery.not('id', 'in', `(${idsJunction.join(',')})`)

    const { data, error } = await legQuery
    if (error) throw error

    const linhas = (data ?? []) as Array<{ id: string; tipo: string; descricao: string; data_ocorrencia: string; turma_id: string | null }>

    const turmaIds = [...new Set(linhas.filter(d => d.turma_id).map(d => d.turma_id!))]

    const { data: turmas } = turmaIds.length
      ? await supabase.from('turmas').select('id, nome').in('id', turmaIds)
      : { data: [] }

    const mapaTurmas = new Map(((turmas ?? []) as Array<{ id: string; nome: string }>).map(t => [t.id, t.nome]))

    legadas = linhas.map(d => ({
      id: d.id,
      titulo: null,
      tipo: d.tipo,
      descricao: d.descricao,
      data_ocorrencia: d.data_ocorrencia,
      turma_nome: d.turma_id ? mapaTurmas.get(d.turma_id) || null : null,
    }))
  } catch {
    legadas = []
  }

  const todas: Ocorrencia[] = [
    ...novas.map(d => ({
      id: d.id,
      titulo: d.titulo,
      tipo: d.tipo,
      descricao: d.detalhes ?? '',
      data_ocorrencia: d.data_ocorrencia,
      turma_nome: null as string | null,
    })),
    ...legadas,
  ]

  return todas
    .sort((a, b) => (b.data_ocorrencia || '').localeCompare(a.data_ocorrencia || ''))
    .slice(0, 50)
}

export async function getOcorrencias(
  pessoaId: string,
  schoolId: string | null,
  pessoaLogadaId?: string | null
): Promise<Ocorrencia[]> {
  await validarPermRead(pessoaLogadaId)
  return obterOcorrenciasRaw(pessoaId, schoolId)
}

export type HistoricoPainelDados = {
  sistema: HistoricoAno[]
  manual: HistoricoManualRecord[]
  ocorrencias: Ocorrencia[]
}

export async function getHistoricoPainelDados(
  pessoaId: string,
  schoolId: string | null,
  pessoaLogadaId?: string | null
): Promise<HistoricoPainelDados> {
  await validarPermRead(pessoaLogadaId)

  const [sistema, manual, ocorrencias] = await Promise.all([
    obterHistoricoSistemaRaw(pessoaId),
    (async () => {
      const { listarHistoricoManual } = await import('./historico-manual')
      return listarHistoricoManual(pessoaId, pessoaLogadaId)
    })(),
    obterOcorrenciasRaw(pessoaId, schoolId),
  ])

  return { sistema, manual, ocorrencias }
}

export async function getCriterioFrequenciaTurma(
  turmaId: string,
  pessoaLogadaId?: string | null
): Promise<string | null> {
  await validarPermRead(pessoaLogadaId)

  const { data: turma } = await supabase
    .from('turmas')
    .select('school_id, ano_letivo_id, etapa_ensino_id')
    .eq('id', turmaId)
    .single()

  if (!turma) return null

  const { data: matriz } = await supabase
    .from('academico_matrizes_curriculares')
    .select('metodo_avaliacao_id')
    .eq('school_id', turma.school_id)
    .eq('ano_letivo_id', turma.ano_letivo_id)
    .eq('etapa_ensino_id', turma.etapa_ensino_id)
    .maybeSingle()

  if (!matriz?.metodo_avaliacao_id) return null

  const { data: metodo } = await supabase
    .from('academico_metodos_avaliacao')
    .select('criterio_frequencia')
    .eq('id', matriz.metodo_avaliacao_id)
    .single()

  return metodo?.criterio_frequencia || null
}

async function obterSituacaoMatriculaRaw(pessoaId: string, turmaId: string): Promise<string | null> {
  const { data } = await supabase
    .from('academico_matriculas')
    .select('situacao')
    .eq('aluno_id', pessoaId)
    .eq('turma_id', turmaId)
    .maybeSingle()

  return data?.situacao || null
}

export async function getSituacaoMatricula(
  pessoaId: string,
  turmaId: string,
  pessoaLogadaId?: string | null
): Promise<string | null> {
  await validarPermRead(pessoaLogadaId)
  return obterSituacaoMatriculaRaw(pessoaId, turmaId)
}

export async function getDisciplinasDaTurma(
  turmaId: string,
  pessoaLogadaId?: string | null
): Promise<number> {
  await validarPermRead(pessoaLogadaId)

  const { count } = await supabase
    .from('turmas_disciplinas')
    .select('id', { count: 'exact', head: true })
    .eq('turma_id', turmaId)

  return count || 0
}

export type ResumoAluno = {
  frequencia_percentual: number | null
  frequencia_presencas: number | null
  frequencia_total: number | null
  desempenho_percentual: number | null
  desempenho_turma: number | null
  total_disciplinas: number
  total_ocorrencias: number
}

async function obterResumoAlunoRaw(
  pessoaId: string,
  turmaId: string,
  schoolId: string | null
): Promise<ResumoAluno | null> {
  // Rodada 1: consultas independentes entre si.
  const [turmaRes, matriculaRes, disciplinasRes, vincOcoRes] = await Promise.all([
    supabase
      .from('turmas')
      .select('school_id, ano_letivo_id, etapa_ensino_id')
      .eq('id', turmaId)
      .maybeSingle(),
    supabase
      .from('academico_matriculas')
      .select('data_matricula, data_saida')
      .eq('aluno_id', pessoaId)
      .eq('turma_id', turmaId)
      .maybeSingle(),
    supabase
      .from('turmas_disciplinas')
      .select('id', { count: 'exact', head: true })
      .eq('turma_id', turmaId),
    supabase
      .from('ocorrencias_alunos')
      .select('ocorrencia_id')
      .eq('aluno_id', pessoaId),
  ])

  const turma = turmaRes.data
  const matricula = matriculaRes.data
  const totalDisciplinas = disciplinasRes.count || 0
  const idsOco = [...new Set(((vincOcoRes.data ?? []) as Array<{ ocorrencia_id: string }>).map(v => v.ocorrencia_id))]

  // Rodada 2: matriz (método), ocorrências novas e legadas.
  const [matrizRes, totalNovas, totalLegadas] = await Promise.all([
    turma?.etapa_ensino_id
      ? supabase
          .from('academico_matrizes_curriculares')
          .select('metodo_avaliacao_id')
          .eq('school_id', turma.school_id)
          .eq('ano_letivo_id', turma.ano_letivo_id)
          .eq('etapa_ensino_id', turma.etapa_ensino_id)
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    (async () => {
      if (idsOco.length === 0) return 0
      let q = supabase
        .from('ocorrencias')
        .select('id', { count: 'exact', head: true })
        .in('id', idsOco)
      if (schoolId) q = q.eq('school_id', schoolId)
      const { count } = await q
      return count || 0
    })(),
    (async () => {
      try {
        let q = supabase
          .from('ocorrencias')
          .select('id', { count: 'exact', head: true })
          .eq('person_id', pessoaId)
        if (schoolId) q = q.eq('school_id', schoolId)
        if (idsOco.length > 0) q = q.not('id', 'in', `(${idsOco.join(',')})`)
        const { count, error } = await q.eq('turma_id', turmaId)
        if (error) throw error
        return count || 0
      } catch {
        return 0
      }
    })(),
  ])

  const metodoId = (matrizRes.data as { metodo_avaliacao_id?: string | null } | null)?.metodo_avaliacao_id
  const metodoRes = metodoId
    ? await supabase
        .from('academico_metodos_avaliacao')
        .select('criterio_frequencia')
        .eq('id', metodoId)
        .maybeSingle()
    : { data: null }

  const criterio = (metodoRes.data as { criterio_frequencia?: string | null } | null)?.criterio_frequencia || null
  const freqTable = criterio === 'por_aula' ? 'academico_frequencias_aula' : 'academico_frequencias_dia'
  const dateCol = criterio === 'por_aula' ? 'data_aula' : 'dia_letivo'

  let registrosQuery = supabase
    .from(freqTable)
    .select('status, justificativa_abonada')
    .eq('aluno_id', pessoaId)
    .eq('turma_id', turmaId)
    .not('status', 'is', null)

  if (matricula?.data_matricula) registrosQuery = registrosQuery.gte(dateCol, matricula.data_matricula)
  if (matricula?.data_saida) registrosQuery = registrosQuery.lte(dateCol, matricula.data_saida)

  const { data: registros } = await registrosQuery

  let presencas = 0
  let totalFreq = 0
  for (const r of registros || []) {
    const classificacao = classificarRegistroFrequencia(r.status, r.justificativa_abonada)
    if (!classificacao.presenca && !classificacao.falta) continue
    totalFreq++
    if (classificacao.presenca) presencas++
  }

  const freqPerc = totalFreq ? Math.round((presencas / totalFreq) * 100) : null

  return {
    frequencia_percentual: freqPerc,
    frequencia_presencas: presencas,
    frequencia_total: totalFreq,
    desempenho_percentual: null,
    desempenho_turma: null,
    total_disciplinas: totalDisciplinas,
    total_ocorrencias: totalNovas + totalLegadas,
  }
}

export async function getResumoAluno(
  pessoaId: string,
  turmaId: string,
  schoolId: string | null,
  pessoaLogadaId?: string | null
): Promise<ResumoAluno | null> {
  await validarPermRead(pessoaLogadaId)
  return obterResumoAlunoRaw(pessoaId, turmaId, schoolId)
}

export async function listarAnosLetivos(schoolId: string | null): Promise<{ id: string; ano: number }[]> {
  let query = supabase
    .from('academico_anos_letivos')
    .select('id, ano')
    .order('ano', { ascending: false })

  if (schoolId) query = query.eq('school_id', schoolId)

  const { data } = await query

  return (data || []) as { id: string; ano: number }[]
}

export async function listarEtapasEnsino(): Promise<{ id: string; nome: string }[]> {
  const { data } = await supabase
    .from('academico_etapas_ensino')
    .select('id, etapa_nome')
    .order('etapa_nome')

  return (data || []).map((e: any) => ({ id: e.id, nome: e.etapa_nome }))
}
