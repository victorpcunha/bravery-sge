'use server'

import { getSupabaseAdmin } from '@/lib/auth'
import { registrarAuditoria } from '@/lib/auditoria'
import {
  MODULO_AUDITORIA_TURMAS,
  MENSAGEM_SELECIONAR_UNIDADE,
  RECURSO_TURMAS,
  normalizarNomeTurma,
  vincularAtivoNaData,
  type AnoLetivoCopia,
  type CopiarTurmasInput,
  type DisciplinaNaoCopiada,
  type MotivoDisciplinaNaoCopiada,
  type PreRequisitosCopiaTurmas,
  type ResultadoCopiaTurmas,
  type TurmaCopiaLista,
  type TurmaCopiada,
  type TurmaNaoCopiada,
} from '@/lib/turmas-copia'
import { validarEscolaDaPessoa, validarPermissaoServer } from './perfis'

const supabase = getSupabaseAdmin()

const MODULO_ERRO_LEITURA = 'Não foi possível carregar os dados para a cópia. Tente novamente.'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const CAMPOS_ATIVIDADES = [
  'atividade_complementar_1',
  'atividade_complementar_2',
  'atividade_complementar_3',
  'atividade_complementar_4',
  'atividade_complementar_5',
  'atividade_complementar_6',
] as const

const CAMPOS_AREA = [
  'area_quimica',
  'area_fisica',
  'area_matematica_turma',
  'area_biologia',
  'area_ciencias',
  'area_portugues',
  'area_ingles',
  'area_espanhol',
  'area_outra_estrangeira',
  'area_arte',
  'area_ed_fisica',
  'area_historia',
  'area_geografia',
  'area_filosofia',
  'area_informatica',
  'area_profissionalizantes',
  'area_libras',
  'area_pedagogicas',
  'area_ensino_religioso',
  'area_lingua_indigena',
  'area_estudos_sociais',
  'area_sociologia',
  'area_frances',
  'area_portugues_sl',
  'area_estagio',
  'area_projeto_vida',
  'area_outras',
] as const

type CampoAtividade = (typeof CAMPOS_ATIVIDADES)[number]
type CampoArea = (typeof CAMPOS_AREA)[number]

type ErroConsulta = { message?: string; code?: string } | null
type RespostaConsulta = { data: unknown; error: ErroConsulta }

type AnoLetivoRow = {
  id: string
  descricao: string
  data_inicio: string
  data_termino: string
  status: string
  school_id: string
}

type TurmaListaRow = {
  id: string
  nome: string
  ativo: boolean | null
  fechada: boolean | null
  turnos: unknown
  tipos_turma: unknown
  academico_etapas_ensino?: { etapa_nome?: string | null } | Array<{ etapa_nome?: string | null }> | null
}

type TurmaRow = {
  id: string
  school_id: string
  ano_letivo_id: string
  nome: string
  tipo_mediacao: string | null
  tipo_ensino: string | null
  capacidade_alunos: number | null
  local_funcionamento: string | null
  ciclo_inicio: string | null
  educacao_bilingue_surdos: boolean | null
  formacao_alternancia: boolean | null
  turma_bilingue: boolean | null
  etapa_ensino_id: string | null
  etapa_agregada: string | null
  etapa_codigo: string | null
  multietapa: boolean | null
  etapas_ensino_ids: unknown
  multietapa_subetapas_ids: unknown
  turnos: unknown
  dias_funcionamento: unknown
  dias_mesmo_horario: boolean | null
  tipos_turma: unknown
  organizacao_curricular: unknown
  areas_itinerario: unknown
  tipo_curso: string | null
  curso_tecnico_id: string | null
  codigo_curso_tecnico: string | null
  carga_horaria_curso: number | null
  forma_organizacao: string | null
  eixo_qualificacao: string | null
  turma_especial: string | null
  horario_domingo: string | null
  horario_segunda: string | null
  horario_terca: string | null
  horario_quarta: string | null
  horario_quinta: string | null
  horario_sexta: string | null
  horario_sabado: string | null
  fgb: boolean | null
  ifa: boolean | null
  iftp: boolean | null
  tipo_curso_iftp: string | null
  ifa_linguagens: boolean | null
  ifa_matematica: boolean | null
  ifa_natureza: boolean | null
  ifa_humanas: boolean | null
} & Record<CampoAtividade, string | null> &
  Record<CampoArea, boolean | null>

type TurmaDestinoRow = {
  id: string
  nome: string | null
  turma_origem_id: string | null
}

type TurmaDisciplinaRow = {
  turma_id: string
  matriz_disciplina_id: string
}

type CatalogoCampoEmbed = {
  campo_experiencia_id?: string | null
  campo?: { nome?: string | null } | Array<{ nome?: string | null }> | null
}

type MatrizDisciplinaRow = {
  id: string
  disciplina_id: string | null
  campo_experiencia_catalogo_id?: string | null
  periodo_id: string | null
  academico_disciplinas?: { nome?: string | null } | Array<{ nome?: string | null }> | null
  catalogo?: CatalogoCampoEmbed | CatalogoCampoEmbed[] | null
}

type MatrizPeriodoRow = {
  id: string
  matriz_id: string
}

type MatrizCurricularRow = {
  id: string
  etapa_ensino_id: string | null
}

type EtapaRow = {
  id: string
  etapa_codigo: number | string | null
  etapa_nome: string | null
  ativa?: boolean | null
}

type SubetapaRow = {
  id: string
  etapa_ensino_id: string
  nome: string
}

type TurmaMultietapaRow = {
  turma_id: string
  etapa_ensino_id: string
}

type TurmaProfissionalRow = {
  turma_id: string
  person_id: string
  vinculo_profissional_id: string | null
  data_inicio: string
  data_encerramento: string | null
  disciplinas_ids: unknown
  atividades_ids: unknown
}

type ItemOrigemDisciplina = {
  origemItemId: string
  chave: string | null
  nome: string
  origemEtapaId: string | null
}

type ProfissionalPreparado = {
  person_id: string
  vinculo_profissional_id: string | null
  disciplinas_ids: string[]
  atividades_ids: string[]
}

function ehUuid(valor: unknown): valor is string {
  return typeof valor === 'string' && UUID_RE.test(valor)
}

function um<T>(valor: T | T[] | null | undefined): T | null {
  if (Array.isArray(valor)) return valor[0] ?? null
  return valor ?? null
}

function emLotes<T>(itens: T[], tamanho: number): T[][] {
  const lotes: T[][] = []
  for (let i = 0; i < itens.length; i += tamanho) {
    lotes.push(itens.slice(i, i + tamanho))
  }
  return lotes
}

function comoArrayJson(valor: unknown): unknown[] {
  if (Array.isArray(valor)) return valor
  if (typeof valor === 'string' && valor.trim().startsWith('[')) {
    try {
      const analisado: unknown = JSON.parse(valor)
      return Array.isArray(analisado) ? analisado : []
    } catch {
      return []
    }
  }
  return []
}

function comoArrayTextos(valor: unknown): string[] {
  return comoArrayJson(valor).filter((item): item is string => typeof item === 'string' && item.length > 0)
}

function mensagemErro(erro: unknown): string {
  if (erro && typeof erro === 'object' && 'message' in erro) {
    const msg = (erro as { message?: unknown }).message
    if (typeof msg === 'string' && msg.trim() !== '') return msg
  }
  if (typeof erro === 'string' && erro.trim() !== '') return erro
  return MODULO_ERRO_LEITURA
}

async function buscarPaginado<T>(
  criarConsulta: (from: number, to: number) => PromiseLike<RespostaConsulta>,
  tamanhoPagina = 1000
): Promise<T[]> {
  const resultado: T[] = []
  for (let from = 0; ; from += tamanhoPagina) {
    const { data, error } = await criarConsulta(from, from + tamanhoPagina - 1)
    if (error) throw new Error(error.message || MODULO_ERRO_LEITURA)
    const linhas = (Array.isArray(data) ? data : []) as T[]
    resultado.push(...linhas)
    if (linhas.length < tamanhoPagina) break
  }
  return resultado
}

async function buscarPorIds<T>(
  tabela: string,
  select: string,
  coluna: string,
  ids: string[],
  ordenarPor?: { coluna: string; ascending?: boolean }
): Promise<T[]> {
  const unicos = [...new Set(ids.filter(id => typeof id === 'string' && id.length > 0))]
  if (unicos.length === 0) return []
  const resultado: T[] = []
  for (const lote of emLotes(unicos, 100)) {
    const linhas = await buscarPaginado<T>((from, to) => {
      let consulta = supabase.from(tabela).select(select).in(coluna, lote).range(from, to)
      if (ordenarPor) {
        consulta = consulta.order(ordenarPor.coluna, { ascending: ordenarPor.ascending ?? true })
      }
      return consulta
    })
    resultado.push(...linhas)
  }
  return resultado
}

async function validarAcessoCopia(
  pessoaId: string | null | undefined,
  schoolId: string | null | undefined
): Promise<{ pessoaId: string; schoolId: string }> {
  if (!pessoaId || typeof pessoaId !== 'string') {
    throw new Error('Acesso negado: permissão insuficiente')
  }
  await validarPermissaoServer(pessoaId, RECURSO_TURMAS, 'criar')
  if (!schoolId || typeof schoolId !== 'string' || schoolId.trim() === '') {
    throw new Error(MENSAGEM_SELECIONAR_UNIDADE)
  }
  await validarEscolaDaPessoa(pessoaId, schoolId)
  return { pessoaId, schoolId }
}

function mapearAno(row: AnoLetivoRow): AnoLetivoCopia {
  return {
    id: row.id,
    descricao: row.descricao,
    dataInicio: String(row.data_inicio).slice(0, 10),
    dataTermino: String(row.data_termino).slice(0, 10),
  }
}

function chaveDoItemMatriz(item: MatrizDisciplinaRow): string | null {
  if (item.disciplina_id) return `d:${item.disciplina_id}`
  const catalogo = um(item.catalogo)
  const campoId = catalogo?.campo_experiencia_id
  if (campoId) return `c:${campoId}`
  return null
}

function nomeDoItemMatriz(item: MatrizDisciplinaRow): string {
  const disciplina = um(item.academico_disciplinas)
  const nomeDisciplina = disciplina?.nome
  if (typeof nomeDisciplina === 'string' && nomeDisciplina.trim() !== '') return nomeDisciplina
  const catalogo = um(item.catalogo)
  const campo = um(catalogo?.campo ?? null)
  const nomeCampo = campo?.nome
  if (typeof nomeCampo === 'string' && nomeCampo.trim() !== '') return nomeCampo
  return 'Item curricular'
}

function extrasDaTurma(turma: TurmaRow, extrasPorTurma: Map<string, string[]>): {
  principal: string | null
  extras: string[]
  todas: string[]
} {
  const principal = turma.etapa_ensino_id ? String(turma.etapa_ensino_id) : null
  const daTabela = extrasPorTurma.get(String(turma.id)) ?? []
  const doJson = comoArrayTextos(turma.etapas_ensino_ids).filter(id => id !== principal)
  const brutos = daTabela.length > 0 ? daTabela : doJson
  const extras = [...new Set(brutos.filter(id => id && id !== principal))]
  const todas = [...new Set([principal, ...extras].filter((id): id is string => Boolean(id)))]
  return { principal, extras, todas }
}

export async function verificarPreRequisitosCopiaTurmas(
  schoolId: string,
  pessoaId: string
): Promise<PreRequisitosCopiaTurmas> {
  const acesso = await validarAcessoCopia(pessoaId, schoolId)

  const { data, error } = await supabase
    .from('academico_anos_letivos')
    .select('id, descricao, data_inicio, data_termino, status, school_id')
    .eq('school_id', acesso.schoolId)
    .in('status', ['encerrado', 'ativo'])
    .order('descricao', { ascending: false })
    .order('data_inicio', { ascending: false })

  if (error) {
    throw new Error('Não foi possível carregar os anos letivos. Tente novamente.')
  }

  const anos = ((data ?? []) as unknown as AnoLetivoRow[]).filter(a => a.school_id === acesso.schoolId)
  const anosEncerrados = anos.filter(a => a.status === 'encerrado').map(mapearAno)
  const ativo = anos.find(a => a.status === 'ativo') ?? null
  const anoAtivo = ativo ? mapearAno(ativo) : null

  return {
    podeCopiar: anosEncerrados.length > 0 && anoAtivo !== null,
    anosEncerrados,
    anoAtivo,
  }
}

export async function listarTurmasCopia(
  schoolId: string,
  anoLetivoOrigemId: string,
  pessoaId: string
): Promise<TurmaCopiaLista[]> {
  const acesso = await validarAcessoCopia(pessoaId, schoolId)
  if (!anoLetivoOrigemId || !ehUuid(anoLetivoOrigemId)) {
    throw new Error('Ano letivo de origem inválido para esta escola.')
  }

  const { data: anoData, error: erroAno } = await supabase
    .from('academico_anos_letivos')
    .select('id, school_id, status')
    .eq('id', anoLetivoOrigemId)
    .maybeSingle()

  if (erroAno) {
    throw new Error('Não foi possível carregar o ano letivo de origem. Tente novamente.')
  }

  const ano = anoData as { id: string; school_id: string; status: string } | null
  if (!ano || ano.school_id !== acesso.schoolId) {
    throw new Error('Ano letivo de origem inválido para esta escola.')
  }
  if (ano.status !== 'encerrado') {
    throw new Error('Selecione um ano letivo encerrado para copiar as turmas.')
  }

  const linhas = await buscarPaginado<TurmaListaRow>((from, to) =>
    supabase
      .from('turmas')
      .select('id, nome, ativo, fechada, turnos, tipos_turma, academico_etapas_ensino(etapa_nome)')
      .eq('school_id', acesso.schoolId)
      .eq('ano_letivo_id', anoLetivoOrigemId)
      .order('nome', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to)
  )

  const vistos = new Set<string>()
  const resultado: TurmaCopiaLista[] = []
  for (const turma of linhas) {
    const id = String(turma.id)
    if (vistos.has(id)) continue
    vistos.add(id)
    const etapa = um(turma.academico_etapas_ensino)
    const turnos = comoArrayJson(turma.turnos)
      .map(item => {
        if (typeof item === 'string') return item
        if (item && typeof item === 'object') {
          const turno = (item as { turno?: unknown }).turno
          return typeof turno === 'string' ? turno : null
        }
        return null
      })
      .filter((item): item is string => typeof item === 'string' && item.length > 0)
    resultado.push({
      id,
      nome: String(turma.nome ?? ''),
      etapaNome: typeof etapa?.etapa_nome === 'string' ? etapa.etapa_nome : null,
      turnos,
      tiposTurma: comoArrayTextos(turma.tipos_turma),
      ativo: turma.ativo === true,
      fechada: turma.fechada === true,
    })
  }
  return resultado
}

export async function copiarTurmas(input: CopiarTurmasInput): Promise<ResultadoCopiaTurmas> {
  const dados = input ?? ({} as CopiarTurmasInput)
  const acesso = await validarAcessoCopia(dados.pessoaId, dados.schoolId)
  const { pessoaId, schoolId } = acesso

  const anoLetivoOrigemId = typeof dados.anoLetivoOrigemId === 'string' ? dados.anoLetivoOrigemId : ''
  const anoLetivoDestinoId = typeof dados.anoLetivoDestinoId === 'string' ? dados.anoLetivoDestinoId : ''
  const copiarDisciplinas = dados.copiarDisciplinas === true
  const copiarProfissionais = dados.copiarProfissionais === true

  const turmaIds = [
    ...new Set(
      (Array.isArray(dados.turmaIds) ? dados.turmaIds : []).filter(
        (id): id is string => typeof id === 'string' && id.trim() !== ''
      )
    ),
  ]
  if (turmaIds.length === 0) {
    throw new Error('Selecione ao menos uma turma para copiar.')
  }

  if (!anoLetivoOrigemId || !ehUuid(anoLetivoOrigemId)) {
    throw new Error('Ano letivo de origem inválido para esta escola.')
  }
  if (!anoLetivoDestinoId || !ehUuid(anoLetivoDestinoId)) {
    throw new Error('Ano letivo de destino inválido para esta escola.')
  }

  const [origemRes, destinoRes, escolaRes] = await Promise.all([
    supabase
      .from('academico_anos_letivos')
      .select('id, descricao, data_inicio, data_termino, status, school_id')
      .eq('id', anoLetivoOrigemId)
      .maybeSingle(),
    supabase
      .from('academico_anos_letivos')
      .select('id, descricao, data_inicio, data_termino, status, school_id')
      .eq('id', anoLetivoDestinoId)
      .maybeSingle(),
    supabase.from('schools').select('nome_escola').eq('id', schoolId).maybeSingle(),
  ])

  if (origemRes.error || destinoRes.error) {
    throw new Error('Não foi possível carregar os anos letivos. Tente novamente.')
  }

  const origemAno = origemRes.data as unknown as AnoLetivoRow | null
  const destinoAno = destinoRes.data as unknown as AnoLetivoRow | null
  const escolaDados = escolaRes.data as unknown as { nome_escola?: string | null } | null
  const escolaNome = escolaDados?.nome_escola ?? null

  if (!origemAno || origemAno.school_id !== schoolId) {
    throw new Error('Ano letivo de origem inválido para esta escola.')
  }
  if (origemAno.status !== 'encerrado') {
    throw new Error('O ano letivo de origem precisa estar encerrado para copiar as turmas.')
  }
  if (!destinoAno || destinoAno.school_id !== schoolId) {
    throw new Error('Ano letivo de destino inválido para esta escola.')
  }
  if (destinoAno.status !== 'ativo') {
    throw new Error('O ano letivo de destino precisa estar ativo para receber as turmas.')
  }
  if (origemAno.id === destinoAno.id) {
    throw new Error('O ano letivo de origem e o de destino devem ser diferentes.')
  }

  const dataEncerramentoOrigem = String(origemAno.data_termino).slice(0, 10)
  const dataInicioDestino = String(destinoAno.data_inicio).slice(0, 10)

  // 1) Turmas de origem (somente da escola e do ano encerrado)
  const idsConsulta = turmaIds.filter(ehUuid)
  const turmasOrigemRows = await buscarPorIds<TurmaRow>('turmas', '*', 'id', idsConsulta)
  const turmasOrigemMap = new Map<string, TurmaRow>()
  for (const turma of turmasOrigemRows) {
    if (turma.school_id === schoolId && turma.ano_letivo_id === origemAno.id) {
      turmasOrigemMap.set(String(turma.id), turma)
    }
  }
  const idsOrigemValidos = turmaIds.filter(id => turmasOrigemMap.has(id))

  // 2) Turmas já existentes no destino: nomes (duplicidade) e origem (já copiada)
  const turmasDestino = await buscarPaginado<TurmaDestinoRow>((from, to) =>
    supabase
      .from('turmas')
      .select('id, nome, turma_origem_id')
      .eq('school_id', schoolId)
      .eq('ano_letivo_id', destinoAno.id)
      .order('id', { ascending: true })
      .range(from, to)
  )
  const nomesDestino = new Set<string>()
  const origemParaDestino = new Map<string, string>()
  for (const turma of turmasDestino) {
    if (turma.nome) nomesDestino.add(normalizarNomeTurma(turma.nome))
    if (turma.turma_origem_id) origemParaDestino.set(String(turma.turma_origem_id), String(turma.id))
  }

  // 3) Etapas multietapa de origem
  const multietapaRows = await buscarPorIds<TurmaMultietapaRow>(
    'turmas_multietapa',
    'turma_id, etapa_ensino_id',
    'turma_id',
    idsOrigemValidos
  )
  const extrasPorTurma = new Map<string, string[]>()
  for (const row of multietapaRows) {
    const turmaId = String(row.turma_id)
    const etapaId = String(row.etapa_ensino_id)
    if (!etapaId) continue
    const atual = extrasPorTurma.get(turmaId) ?? []
    if (!atual.includes(etapaId)) atual.push(etapaId)
    extrasPorTurma.set(turmaId, atual)
  }

  // 4) Disciplinas/componentes curriculares das turmas de origem
  const itensPorTurma = new Map<string, ItemOrigemDisciplina[]>()
  if (copiarDisciplinas && idsOrigemValidos.length > 0) {
    const turmaDisciplinas = await buscarPorIds<TurmaDisciplinaRow>(
      'turmas_disciplinas',
      'turma_id, matriz_disciplina_id',
      'turma_id',
      idsOrigemValidos
    )
    const matrizDisciplinaIds = [
      ...new Set(turmaDisciplinas.map(row => String(row.matriz_disciplina_id ?? '')).filter(Boolean)),
    ]
    const itensOrigem = await buscarPorIds<MatrizDisciplinaRow>(
      'academico_matriz_disciplinas',
      'id, disciplina_id, campo_experiencia_catalogo_id, periodo_id, academico_disciplinas(nome), catalogo:academico_campos_experiencia_catalogo(campo_experiencia_id, campo:bncc_campos_experiencia(nome))',
      'id',
      matrizDisciplinaIds
    )
    const itensOrigemMap = new Map<string, MatrizDisciplinaRow>()
    for (const item of itensOrigem) itensOrigemMap.set(String(item.id), item)

    const periodoIdsOrigem = [
      ...new Set(itensOrigem.map(item => (item.periodo_id ? String(item.periodo_id) : '')).filter(Boolean)),
    ]
    const periodosOrigem = await buscarPorIds<MatrizPeriodoRow>(
      'academico_matriz_periodos',
      'id, matriz_id',
      'id',
      periodoIdsOrigem
    )
    const periodoMatrizOrigem = new Map<string, string>()
    for (const periodo of periodosOrigem) {
      if (periodo.id && periodo.matriz_id) periodoMatrizOrigem.set(String(periodo.id), String(periodo.matriz_id))
    }

    const matrizIdsOrigem = [...new Set([...periodoMatrizOrigem.values()])]
    const matrizesOrigem = await buscarPorIds<MatrizCurricularRow>(
      'academico_matrizes_curriculares',
      'id, etapa_ensino_id',
      'id',
      matrizIdsOrigem
    )
    const matrizEtapaOrigem = new Map<string, string | null>()
    for (const matriz of matrizesOrigem) {
      matrizEtapaOrigem.set(String(matriz.id), matriz.etapa_ensino_id ? String(matriz.etapa_ensino_id) : null)
    }

    for (const row of turmaDisciplinas) {
      const turmaId = String(row.turma_id)
      if (!turmasOrigemMap.has(turmaId)) continue
      const itemId = String(row.matriz_disciplina_id)
      const item = itensOrigemMap.get(itemId)
      const chave = item ? chaveDoItemMatriz(item) : null
      const nome = item ? nomeDoItemMatriz(item) : 'Item curricular'
      const periodoId = item?.periodo_id ? String(item.periodo_id) : null
      const matrizId = periodoId ? periodoMatrizOrigem.get(periodoId) ?? null : null
      const origemEtapaId = matrizId ? matrizEtapaOrigem.get(matrizId) ?? null : null
      const lista = itensPorTurma.get(turmaId) ?? []
      if (!lista.some(i => i.origemItemId === itemId)) {
        lista.push({ origemItemId: itemId, chave, nome, origemEtapaId })
      }
      itensPorTurma.set(turmaId, lista)
    }
    for (const lista of itensPorTurma.values()) {
      lista.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR') || a.origemItemId.localeCompare(b.origemItemId))
    }
  }

  // 5) Etapas de origem (turmas + matrizes dos itens) e etapas do destino
  const idsEtapasOrigem = new Set<string>()
  for (const turma of turmasOrigemMap.values()) {
    const info = extrasDaTurma(turma, extrasPorTurma)
    for (const id of info.todas) idsEtapasOrigem.add(id)
  }
  for (const lista of itensPorTurma.values()) {
    for (const item of lista) {
      if (item.origemEtapaId) idsEtapasOrigem.add(item.origemEtapaId)
    }
  }
  const etapasOrigemRows = await buscarPorIds<EtapaRow>(
    'academico_etapas_ensino',
    'id, etapa_codigo, etapa_nome',
    'id',
    [...idsEtapasOrigem]
  )
  const etapasOrigemMap = new Map<string, EtapaRow>()
  for (const etapa of etapasOrigemRows) etapasOrigemMap.set(String(etapa.id), etapa)

  const etapasDestinoRows = await buscarPaginado<EtapaRow>((from, to) =>
    supabase
      .from('academico_etapas_ensino')
      .select('id, etapa_codigo, etapa_nome, ativa')
      .eq('school_id', schoolId)
      .eq('ano_letivo_id', destinoAno.id)
      .range(from, to)
  )
  const destEtapasAtivasPorCodigo = new Map<string, EtapaRow>()
  const destStageIdsAtivos: string[] = []
  for (const etapa of etapasDestinoRows) {
    if (etapa.ativa === true && etapa.etapa_codigo !== null && etapa.etapa_codigo !== undefined) {
      const codigo = String(etapa.etapa_codigo)
      if (!destEtapasAtivasPorCodigo.has(codigo)) destEtapasAtivasPorCodigo.set(codigo, etapa)
      const id = String(etapa.id)
      if (!destStageIdsAtivos.includes(id)) destStageIdsAtivos.push(id)
    }
  }

  // 6) Matrizes ativas das etapas de destino -> mapa chave -> item de matriz de destino
  const mapaItensDestinoPorEtapa = new Map<string, Map<string, string>>()
  const etapasComItensDestino = new Set<string>()
  if (copiarDisciplinas && destStageIdsAtivos.length > 0) {
    const matrizesDestRows: MatrizCurricularRow[] = []
    for (const lote of emLotes(destStageIdsAtivos, 100)) {
      const linhas = await buscarPaginado<MatrizCurricularRow>((from, to) =>
        supabase
          .from('academico_matrizes_curriculares')
          .select('id, etapa_ensino_id')
          .eq('school_id', schoolId)
          .eq('ano_letivo_id', destinoAno.id)
          .eq('ativa', true)
          .in('etapa_ensino_id', lote)
          .order('id', { ascending: true })
          .range(from, to)
      )
      matrizesDestRows.push(...linhas)
    }
    const matrizEtapaDest = new Map<string, string>()
    for (const matriz of matrizesDestRows) {
      if (matriz.etapa_ensino_id) matrizEtapaDest.set(String(matriz.id), String(matriz.etapa_ensino_id))
    }
    const periodosDest = await buscarPorIds<MatrizPeriodoRow>(
      'academico_matriz_periodos',
      'id, matriz_id',
      'matriz_id',
      [...matrizEtapaDest.keys()],
      { coluna: 'periodo_ordem', ascending: true }
    )
    const periodoEtapaDest = new Map<string, string>()
    for (const periodo of periodosDest) {
      const etapaId = matrizEtapaDest.get(String(periodo.matriz_id))
      if (etapaId && periodo.id) periodoEtapaDest.set(String(periodo.id), etapaId)
    }
    const itensDestRows = await buscarPorIds<MatrizDisciplinaRow>(
      'academico_matriz_disciplinas',
      'id, disciplina_id, campo_experiencia_catalogo_id, periodo_id, academico_disciplinas(nome), catalogo:academico_campos_experiencia_catalogo(campo_experiencia_id, campo:bncc_campos_experiencia(nome))',
      'periodo_id',
      [...periodoEtapaDest.keys()],
      { coluna: 'id', ascending: true }
    )
    for (const item of itensDestRows) {
      const periodoId = item.periodo_id ? String(item.periodo_id) : null
      const etapaId = periodoId ? periodoEtapaDest.get(periodoId) ?? null : null
      if (!etapaId) continue
      const chave = chaveDoItemMatriz(item)
      if (!chave) continue
      let mapaEtapa = mapaItensDestinoPorEtapa.get(etapaId)
      if (!mapaEtapa) {
        mapaEtapa = new Map<string, string>()
        mapaItensDestinoPorEtapa.set(etapaId, mapaEtapa)
      }
      if (!mapaEtapa.has(chave)) mapaEtapa.set(chave, String(item.id))
      etapasComItensDestino.add(etapaId)
    }
  }

  // 7) Subetapas (mapeadas por nome normalizado dentro da etapa de destino)
  const subetapasOrigemIds = [
    ...new Set(
      [...turmasOrigemMap.values()].flatMap(turma => comoArrayTextos(turma.multietapa_subetapas_ids))
    ),
  ]
  const subetapasOrigemMap = new Map<string, SubetapaRow>()
  if (subetapasOrigemIds.length > 0) {
    const rows = await buscarPorIds<SubetapaRow>('academico_subetapas', 'id, etapa_ensino_id, nome', 'id', subetapasOrigemIds)
    for (const row of rows) subetapasOrigemMap.set(String(row.id), row)
  }
  const subetapasDestinoPorEtapa = new Map<string, Map<string, string>>()
  if (subetapasOrigemIds.length > 0 && destStageIdsAtivos.length > 0) {
    const rows = await buscarPorIds<SubetapaRow>(
      'academico_subetapas',
      'id, etapa_ensino_id, nome',
      'etapa_ensino_id',
      destStageIdsAtivos
    )
    for (const row of rows) {
      const etapaId = String(row.etapa_ensino_id)
      let mapaEtapa = subetapasDestinoPorEtapa.get(etapaId)
      if (!mapaEtapa) {
        mapaEtapa = new Map<string, string>()
        subetapasDestinoPorEtapa.set(etapaId, mapaEtapa)
      }
      const nomeNormalizado = normalizarNomeTurma(String(row.nome ?? ''))
      if (!mapaEtapa.has(nomeNormalizado)) mapaEtapa.set(nomeNormalizado, String(row.id))
    }
  }

  // 8) Profissionais de origem
  const profissionaisPorTurma = new Map<string, TurmaProfissionalRow[]>()
  if (copiarProfissionais && idsOrigemValidos.length > 0) {
    const rows = await buscarPorIds<TurmaProfissionalRow>(
      'turmas_profissionais',
      'turma_id, person_id, vinculo_profissional_id, data_inicio, data_encerramento, disciplinas_ids, atividades_ids',
      'turma_id',
      idsOrigemValidos
    )
    for (const row of rows) {
      const turmaId = String(row.turma_id)
      const lista = profissionaisPorTurma.get(turmaId) ?? []
      lista.push(row)
      profissionaisPorTurma.set(turmaId, lista)
    }
  }

  // 9) Loop de processamento
  const copiadas: TurmaCopiada[] = []
  const naoCopiadas: TurmaNaoCopiada[] = []
  const disciplinasNaoCopiadas: DisciplinaNaoCopiada[] = []

  for (const turmaId of turmaIds) {
    const turma = turmasOrigemMap.get(turmaId)
    if (!turma) {
      naoCopiadas.push({ origemId: turmaId, nome: 'Turma não encontrada', motivo: 'turma_invalida' })
      continue
    }

    const nomeTurma = String(turma.nome ?? '')
    if (origemParaDestino.has(turmaId)) {
      naoCopiadas.push({ origemId: turmaId, nome: nomeTurma, motivo: 'ja_copiada' })
      continue
    }

    const infoEtapas = extrasDaTurma(turma, extrasPorTurma)
    const etapaOrigemParaDestino = new Map<string, string>()
    const nomesEtapasIndisponiveis: string[] = []
    for (const origemEtapaId of infoEtapas.todas) {
      const etapaOrigem = etapasOrigemMap.get(origemEtapaId)
      if (!etapaOrigem) {
        nomesEtapasIndisponiveis.push('Etapa não encontrada')
        continue
      }
      const codigo = etapaOrigem.etapa_codigo !== null && etapaOrigem.etapa_codigo !== undefined ? String(etapaOrigem.etapa_codigo) : ''
      const etapaDestino = codigo ? destEtapasAtivasPorCodigo.get(codigo) : undefined
      if (!etapaDestino) {
        nomesEtapasIndisponiveis.push(String(etapaOrigem.etapa_nome ?? `Etapa ${codigo}`))
        continue
      }
      etapaOrigemParaDestino.set(origemEtapaId, String(etapaDestino.id))
    }
    if (nomesEtapasIndisponiveis.length > 0) {
      naoCopiadas.push({
        origemId: turmaId,
        nome: nomeTurma,
        motivo: 'etapa_indisponivel',
        detalhe: `Etapa(s): ${[...new Set(nomesEtapasIndisponiveis)].join(', ')}`,
      })
      continue
    }

    if (nomesDestino.has(normalizarNomeTurma(nomeTurma))) {
      naoCopiadas.push({ origemId: turmaId, nome: nomeTurma, motivo: 'nome_duplicado' })
      continue
    }

    const principalOrigem = infoEtapas.principal
    const principalDestino = principalOrigem ? etapaOrigemParaDestino.get(principalOrigem) ?? null : null
    const extrasDestino = infoEtapas.extras
      .map(origemId => etapaOrigemParaDestino.get(origemId))
      .filter((id): id is string => Boolean(id) && id !== principalDestino)
    const extrasDestinoUnicos = [...new Set(extrasDestino)]
    const etapasEnsinoIdsDestino = [...new Set([principalDestino, ...extrasDestinoUnicos].filter((id): id is string => Boolean(id)))]

    const subetapasDestinoIds: string[] = []
    for (const subId of comoArrayTextos(turma.multietapa_subetapas_ids)) {
      const sub = subetapasOrigemMap.get(subId)
      if (!sub) continue
      const etapaDestinoSub =
        etapaOrigemParaDestino.get(String(sub.etapa_ensino_id)) ?? principalDestino ?? null
      if (!etapaDestinoSub) continue
      const nomeSub = normalizarNomeTurma(String(sub.nome ?? ''))
      const destinoSubId = subetapasDestinoPorEtapa.get(etapaDestinoSub)?.get(nomeSub)
      if (destinoSubId && !subetapasDestinoIds.includes(destinoSubId)) subetapasDestinoIds.push(destinoSubId)
    }

    // Disciplinas da turma
    const itensDestinoCopiar: string[] = []
    const mapaItemOrigemDestino = new Map<string, string>()
    const avisosDisciplinasTurma: DisciplinaNaoCopiada[] = []
    if (copiarDisciplinas) {
      for (const item of itensPorTurma.get(turmaId) ?? []) {
        const origemEtapaItem = item.origemEtapaId ?? principalOrigem
        const etapaDestinoItem =
          (origemEtapaItem ? etapaOrigemParaDestino.get(origemEtapaItem) ?? null : null) ?? principalDestino
        if (!item.chave) {
          avisosDisciplinasTurma.push({
            turmaOrigemId: turmaId,
            turmaNome: nomeTurma,
            itemNome: item.nome,
            motivo: 'item_ausente_matriz',
          })
          continue
        }
        if (!etapaDestinoItem) {
          avisosDisciplinasTurma.push({
            turmaOrigemId: turmaId,
            turmaNome: nomeTurma,
            itemNome: item.nome,
            motivo: 'sem_matriz_ativa',
          })
          continue
        }
        const destinoItemId = mapaItensDestinoPorEtapa.get(etapaDestinoItem)?.get(item.chave) ?? null
        if (!destinoItemId) {
          const motivo: MotivoDisciplinaNaoCopiada = etapasComItensDestino.has(etapaDestinoItem)
            ? 'item_ausente_matriz'
            : 'sem_matriz_ativa'
          avisosDisciplinasTurma.push({
            turmaOrigemId: turmaId,
            turmaNome: nomeTurma,
            itemNome: item.nome,
            motivo,
          })
          continue
        }
        if (!itensDestinoCopiar.includes(destinoItemId)) itensDestinoCopiar.push(destinoItemId)
        mapaItemOrigemDestino.set(item.origemItemId, destinoItemId)
      }
    }

    // Profissionais elegíveis (vínculo ativo na data de encerramento do ano de origem)
    const profissionaisPreparados: ProfissionalPreparado[] = []
    if (copiarProfissionais) {
      const links = profissionaisPorTurma.get(turmaId) ?? []
      const chavesLinks = new Set<string>()
      for (const link of links) {
        if (!vincularAtivoNaData({ data_inicio: link.data_inicio, data_encerramento: link.data_encerramento }, dataEncerramentoOrigem)) {
          continue
        }
        const chaveLink = `${link.person_id}|${link.vinculo_profissional_id ?? ''}`
        if (chavesLinks.has(chaveLink)) continue
        chavesLinks.add(chaveLink)

        const disciplinasOrigem = Array.isArray(link.disciplinas_ids)
          ? link.disciplinas_ids.filter((id): id is string => typeof id === 'string')
          : []
        const disciplinasDestino = [
          ...new Set(
            disciplinasOrigem
              .map(id => mapaItemOrigemDestino.get(id) ?? null)
              .filter((id): id is string => typeof id === 'string' && itensDestinoCopiar.includes(id))
          ),
        ]
        const atividades = Array.isArray(link.atividades_ids)
          ? link.atividades_ids.filter((codigo): codigo is string => typeof codigo === 'string')
          : []

        profissionaisPreparados.push({
          person_id: String(link.person_id),
          vinculo_profissional_id: link.vinculo_profissional_id ? String(link.vinculo_profissional_id) : null,
          disciplinas_ids: disciplinasDestino,
          atividades_ids: atividades,
        })
      }
    }

    const payload: Record<string, unknown> = {
      school_id: schoolId,
      ano_letivo_id: destinoAno.id,
      turma_origem_id: turmaId,
      nome: nomeTurma,
      tipo_mediacao: turma.tipo_mediacao ?? 'Presencial',
      tipo_ensino: turma.tipo_ensino ?? null,
      capacidade_alunos: turma.capacidade_alunos ?? 0,
      local_funcionamento: turma.local_funcionamento ?? null,
      ciclo_inicio: turma.ciclo_inicio ?? null,
      educacao_bilingue_surdos: turma.educacao_bilingue_surdos ?? false,
      formacao_alternancia: turma.formacao_alternancia ?? false,
      turma_bilingue: turma.turma_bilingue ?? null,
      etapa_ensino_id: principalDestino,
      etapa_agregada: turma.etapa_agregada ?? null,
      etapa_codigo: turma.etapa_codigo ?? null,
      multietapa: Boolean(turma.multietapa),
      etapas_ensino_ids: etapasEnsinoIdsDestino,
      multietapa_subetapas_ids: subetapasDestinoIds,
      turnos: comoArrayJson(turma.turnos),
      dias_funcionamento: comoArrayJson(turma.dias_funcionamento),
      dias_mesmo_horario: turma.dias_mesmo_horario ?? true,
      tipos_turma: comoArrayJson(turma.tipos_turma),
      organizacao_curricular: comoArrayJson(turma.organizacao_curricular),
      areas_itinerario: comoArrayJson(turma.areas_itinerario),
      tipo_curso: turma.tipo_curso ?? null,
      curso_tecnico_id: turma.curso_tecnico_id ?? null,
      codigo_curso_tecnico: turma.codigo_curso_tecnico ?? null,
      carga_horaria_curso: turma.carga_horaria_curso ?? null,
      forma_organizacao: turma.forma_organizacao ?? null,
      eixo_qualificacao: turma.eixo_qualificacao ?? null,
      turma_especial: turma.turma_especial ?? null,
      horario_domingo: turma.horario_domingo ?? null,
      horario_segunda: turma.horario_segunda ?? null,
      horario_terca: turma.horario_terca ?? null,
      horario_quarta: turma.horario_quarta ?? null,
      horario_quinta: turma.horario_quinta ?? null,
      horario_sexta: turma.horario_sexta ?? null,
      horario_sabado: turma.horario_sabado ?? null,
      fgb: turma.fgb ?? null,
      ifa: turma.ifa ?? null,
      iftp: turma.iftp ?? null,
      tipo_curso_iftp: turma.tipo_curso_iftp ?? null,
      ifa_linguagens: turma.ifa_linguagens ?? null,
      ifa_matematica: turma.ifa_matematica ?? null,
      ifa_natureza: turma.ifa_natureza ?? null,
      ifa_humanas: turma.ifa_humanas ?? null,
      ativo: true,
      fechada: false,
      data_fechamento: null,
      fechada_por: null,
      chamada_bloqueada: false,
      codigo_inep: null,
    }
    for (const campo of CAMPOS_ATIVIDADES) payload[campo] = turma[campo] ?? null
    for (const campo of CAMPOS_AREA) payload[campo] = turma[campo] ?? null

    let novaTurmaId: string | null = null
    try {
      const { data: novaTurmaData, error: erroInsert } = await supabase
        .from('turmas')
        .insert(payload)
        .select('*')
        .single()

      if (erroInsert) {
        if (erroInsert.code === '23505') {
          naoCopiadas.push({ origemId: turmaId, nome: nomeTurma, motivo: 'ja_copiada' })
          continue
        }
        throw new Error(erroInsert.message || 'Erro ao criar a turma.')
      }

      const novaTurma = novaTurmaData as unknown as TurmaRow
      novaTurmaId = String(novaTurma.id)

      if (extrasDestinoUnicos.length > 0) {
        const { error } = await supabase.from('turmas_multietapa').insert(
          extrasDestinoUnicos.map(etapaId => ({ turma_id: novaTurmaId, etapa_ensino_id: etapaId }))
        )
        if (error) throw new Error(error.message || 'Erro ao copiar as etapas multietapa.')
      }

      if (copiarDisciplinas && itensDestinoCopiar.length > 0) {
        const { error } = await supabase.from('turmas_disciplinas').insert(
          itensDestinoCopiar.map(matrizDisciplinaId => ({
            turma_id: novaTurmaId,
            matriz_disciplina_id: matrizDisciplinaId,
          }))
        )
        if (error) throw new Error(error.message || 'Erro ao copiar as disciplinas.')
      }

      if (copiarProfissionais && profissionaisPreparados.length > 0) {
        const { error } = await supabase.from('turmas_profissionais').insert(
          profissionaisPreparados.map(prof => ({
            turma_id: novaTurmaId,
            person_id: prof.person_id,
            vinculo_profissional_id: prof.vinculo_profissional_id,
            data_inicio: dataInicioDestino,
            data_encerramento: null,
            ativo: true,
            disciplinas_ids: prof.disciplinas_ids,
            atividades_ids: prof.atividades_ids,
          }))
        )
        if (error) throw new Error(error.message || 'Erro ao copiar os profissionais.')
      }

      copiadas.push({ origemId: turmaId, novaTurmaId: novaTurmaId as string, nome: nomeTurma })
      origemParaDestino.set(turmaId, novaTurmaId as string)
      nomesDestino.add(normalizarNomeTurma(nomeTurma))
      for (const aviso of avisosDisciplinasTurma) disciplinasNaoCopiadas.push(aviso)

      try {
        await registrarAuditoria({
          school_id: schoolId,
          pessoa_id: pessoaId,
          modulo: MODULO_AUDITORIA_TURMAS,
          entidade: 'turmas',
          entidade_id: novaTurmaId,
          registro_nome: nomeTurma,
          acao: 'criar',
          dados_anteriores: null,
          dados_novos: novaTurma as unknown as Record<string, unknown>,
        })
      } catch (erroAuditoria) {
        console.error('Falha ao registrar auditoria da turma copiada:', erroAuditoria)
      }
    } catch (erro) {
      if (novaTurmaId) {
        try {
          await supabase.from('turmas').delete().eq('id', novaTurmaId)
        } catch (erroCompensacao) {
          console.error('Falha ao desfazer turma parcial da cópia:', erroCompensacao)
        }
      }
      naoCopiadas.push({
        origemId: turmaId,
        nome: nomeTurma,
        motivo: 'erro',
        detalhe: mensagemErro(erro).slice(0, 200),
      })
    }
  }

  const resultado: ResultadoCopiaTurmas = {
    anoLetivoOrigem: { id: origemAno.id, descricao: origemAno.descricao },
    anoLetivoDestino: { id: destinoAno.id, descricao: destinoAno.descricao },
    opcoes: { copiarDisciplinas, copiarProfissionais },
    totalSelecionadas: turmaIds.length,
    copiadas,
    naoCopiadas,
    disciplinasNaoCopiadas,
    totalCopiadas: copiadas.length,
    totalNaoCopiadas: naoCopiadas.length,
  }

  try {
    await registrarAuditoria({
      school_id: schoolId,
      pessoa_id: pessoaId,
      modulo: MODULO_AUDITORIA_TURMAS,
      entidade: 'turmas_copia',
      entidade_id: null,
      registro_nome: `Cópia de Turmas: ${origemAno.descricao} → ${destinoAno.descricao}`,
      acao: 'criar',
      dados_anteriores: null,
      dados_novos: {
        escola_id: schoolId,
        escola_nome: escolaNome,
        ano_letivo_origem_id: origemAno.id,
        ano_letivo_origem: origemAno.descricao,
        ano_letivo_destino_id: destinoAno.id,
        ano_letivo_destino: destinoAno.descricao,
        quantidade_turmas_copiadas: resultado.totalCopiadas,
        quantidade_turmas_nao_copiadas: resultado.totalNaoCopiadas,
        copiar_disciplinas: copiarDisciplinas,
        copiar_profissionais: copiarProfissionais,
        turmas_copiadas: copiadas.map(c => ({ origem_id: c.origemId, nova_turma_id: c.novaTurmaId, nome: c.nome })),
        turmas_nao_copiadas: naoCopiadas.map(n => ({
          nome: n.nome,
          motivo: n.motivo,
          ...(n.detalhe ? { detalhe: n.detalhe } : {}),
        })),
        disciplinas_nao_copiadas: disciplinasNaoCopiadas.map(d => ({
          turma: d.turmaNome,
          item: d.itemNome,
          motivo: d.motivo,
        })),
      },
    })
  } catch (erroAuditoria) {
    console.error('Falha ao registrar auditoria da operação de cópia:', erroAuditoria)
  }

  return resultado
}
