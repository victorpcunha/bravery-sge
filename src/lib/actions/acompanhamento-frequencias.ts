'use server'

import { getSupabaseAdmin } from '@/lib/auth'
import {
  agruparPorDisciplina,
  agruparPorMes,
  janelaDaMatricula,
  janelaDoAno,
  listarMesesAnoLetivo,
  montarLinhaTurma,
  montarTotais,
  recorteDoMes,
  intersectarJanelas,
  RECURSO_ACOMPANHAMENTO_FREQUENCIAS,
  type AcompanhamentoAluno,
  type AcompanhamentoTurma,
  type CriterioFrequencia,
  type DisciplinaRef,
  type MapaItensDisciplina,
  type RegistroAcompanhamento,
} from '@/lib/acompanhamento-frequencia'
import { getMetodoAvaliacaoDaTurma } from './diario-classe'
import { carregarHorariosAtivosPorQuadro } from './quadro-aulas-consulta'
import {
  pessoaUsaVinculoTurma,
  validarEscolaDaPessoa,
  validarPermissaoServer,
} from './perfis'

const supabase = getSupabaseAdmin()

const RECURSO = RECURSO_ACOMPANHAMENTO_FREQUENCIAS
const TAMANHO_PAGINA = 1000
const FREQUENCIA_MINIMA_PADRAO = 75

export type TurmaAcompanhamento = {
  id: string
  nome: string
  etapaNome: string
  turno: string | null
}

export type AlunoAcompanhamento = {
  alunoId: string
  matriculaId: string
  nomeCompleto: string
  cpf: string | null
  numeroChamada: number | null
  dataMatricula: string | null
  dataSaida: string | null
  situacao: string | null
}

export type AcompanhamentoTurmaInput = {
  schoolId: string
  anoLetivoId: string
  turmaId: string
  mes: string | null
  pessoaId: string
}

export type AcompanhamentoAlunoInput = AcompanhamentoTurmaInput & {
  alunoId: string
}

type TurmaRow = {
  id: string
  nome: string
  turnos: unknown
  etapa_ensino_id: string | null
  academico_etapas_ensino: { etapa_nome?: string | null } | null
}

type MatriculaRow = {
  id: string
  aluno_id: string
  numero_chamada: number | null
  data_matricula: string | null
  data_saida: string | null
  situacao: string | null
  ativo: boolean | null
}

type FreqDiaRow = {
  id: string
  aluno_id: string
  dia_letivo: string
  status: string | null
  justificativa_abonada: boolean | null
}

type FreqAulaRow = {
  id: string
  aluno_id: string
  horario_id: string
  disciplina_id: string
  data_aula: string
  status: string | null
  justificativa_abonada: boolean | null
}

type MatrizItemRow = {
  id: string
  disciplina_id: string | null
  campo_experiencia_catalogo_id: string | null
  academico_disciplinas: { nome?: string | null } | { nome?: string | null }[] | null
  catalogo:
    | { campo?: { nome?: string | null } | { nome?: string | null }[] | null }
    | { campo?: { nome?: string | null } | { nome?: string | null }[] | null }[]
    | null
}

async function validarPermRead(pessoaId: string) {
  if (!pessoaId) throw new Error('Acesso negado: permissão insuficiente')
  await validarPermissaoServer(pessoaId, RECURSO, 'visualizar')
}

function primeiro<T>(valor: T | T[] | null | undefined): T | null {
  if (Array.isArray(valor)) return valor[0] ?? null
  return valor ?? null
}

function escolherMatricula(matriculas: MatriculaRow[]): MatriculaRow | null {
  if (!matriculas.length) return null
  return [...matriculas].sort((a, b) => {
    const aAtivo = a.situacao === 'Ativo' ? 1 : 0
    const bAtivo = b.situacao === 'Ativo' ? 1 : 0
    if (aAtivo !== bAtivo) return bAtivo - aAtivo
    return String(b.data_matricula || '').localeCompare(String(a.data_matricula || ''))
  })[0]
}

async function carregarTurmaEscopo(
  turmaId: string,
  schoolId: string,
  anoLetivoId?: string
): Promise<TurmaRow & { school_id: string; ano_letivo_id: string }> {
  const { data, error } = await supabase
    .from('turmas')
    .select('id, school_id, ano_letivo_id, etapa_ensino_id, nome, turnos, academico_etapas_ensino(etapa_nome)')
    .eq('id', turmaId)
    .maybeSingle()

  if (error) throw new Error(error.message)
  if (!data || data.school_id !== schoolId || (anoLetivoId && data.ano_letivo_id !== anoLetivoId)) {
    throw new Error('Turma não encontrada')
  }

  return data as unknown as TurmaRow & { school_id: string; ano_letivo_id: string }
}

async function carregarAnoLetivo(schoolId: string, anoLetivoId: string) {
  const { data, error } = await supabase
    .from('academico_anos_letivos')
    .select('id, descricao, data_inicio, data_termino')
    .eq('id', anoLetivoId)
    .eq('school_id', schoolId)
    .maybeSingle()

  if (error) throw new Error(error.message)
  if (!data) throw new Error('Ano letivo não encontrado')
  return data as unknown as {
    id: string
    descricao: string
    data_inicio: string
    data_termino: string
  }
}

async function buscarEmPaginas<T>(
  buscar: (
    from: number,
    to: number
  ) => PromiseLike<{ data: unknown; error: { message: string } | null }>
): Promise<T[]> {
  const todos: T[] = []
  let from = 0

  for (;;) {
    const { data, error } = await buscar(from, from + TAMANHO_PAGINA - 1)
    if (error) throw new Error(error.message)

    const lote = (Array.isArray(data) ? data : []) as T[]
    todos.push(...lote)

    if (lote.length < TAMANHO_PAGINA) break
    from += TAMANHO_PAGINA
    if (from > 200000) break
  }

  return todos
}

async function buscarFrequenciasDia(
  turmaId: string,
  inicio: string,
  fim: string,
  alunoId?: string
): Promise<RegistroAcompanhamento[]> {
  return buscarEmPaginas<FreqDiaRow>((from, to) => {
    let query = supabase
      .from('academico_frequencias_dia')
      .select('id, aluno_id, dia_letivo, status, justificativa_abonada')
      .eq('turma_id', turmaId)
      .gte('dia_letivo', inicio)
      .lte('dia_letivo', fim)

    if (alunoId) query = query.eq('aluno_id', alunoId)

    return query.order('id').range(from, to)
  })
}

async function buscarFrequenciasAula(
  turmaId: string,
  inicio: string,
  fim: string,
  alunoId?: string
): Promise<RegistroAcompanhamento[]> {
  return buscarEmPaginas<FreqAulaRow>((from, to) => {
    let query = supabase
      .from('academico_frequencias_aula')
      .select('id, aluno_id, horario_id, disciplina_id, data_aula, status, justificativa_abonada')
      .eq('turma_id', turmaId)
      .gte('data_aula', inicio)
      .lte('data_aula', fim)

    if (alunoId) query = query.eq('aluno_id', alunoId)

    return query.order('id').range(from, to)
  })
}

async function carregarHorariosAtivosDaTurma(
  turmaId: string,
  criterio: CriterioFrequencia
): Promise<Set<string>> {
  const horarios = new Set<string>()
  if (criterio !== 'por_aula') return horarios

  const { data: quadros, error } = await supabase
    .from('quadro_aulas')
    .select('id')
    .eq('turma_id', turmaId)
    .eq('ativo', true)

  if (error) throw new Error(error.message)

  const mapa = await carregarHorariosAtivosPorQuadro((quadros || []).map((quadro) => String(quadro.id)))
  for (const ids of mapa.values()) {
    for (const id of ids) horarios.add(id)
  }

  return horarios
}

function resolverCriterio(metodo: { criterio_frequencia?: string | null } | null): CriterioFrequencia {
  return metodo?.criterio_frequencia === 'por_aula' ? 'por_aula' : 'por_dia'
}

async function carregarDisciplinasDaTurma(
  turmaId: string,
  registros: RegistroAcompanhamento[]
): Promise<{ disciplinas: DisciplinaRef[]; itemParaDisciplina: MapaItensDisciplina }> {
  const { data: vinculos, error: erroVinculos } = await supabase
    .from('turmas_disciplinas')
    .select('matriz_disciplina_id')
    .eq('turma_id', turmaId)

  if (erroVinculos) throw new Error(erroVinculos.message)

  const itemIds = new Set<string>((vinculos || []).map((vinculo) => String(vinculo.matriz_disciplina_id)))
  for (const registro of registros) {
    if (registro.disciplina_id) itemIds.add(registro.disciplina_id)
  }

  if (itemIds.size === 0) {
    return { disciplinas: [], itemParaDisciplina: new Map() }
  }

  const { data: itens, error } = await supabase
    .from('academico_matriz_disciplinas')
    .select(
      'id, disciplina_id, campo_experiencia_catalogo_id, academico_disciplinas(nome), catalogo:academico_campos_experiencia_catalogo(campo:bncc_campos_experiencia(nome))'
    )
    .in('id', [...itemIds])

  if (error) throw new Error(error.message)

  const itemParaDisciplina: MapaItensDisciplina = new Map()
  const porId = new Map<string, DisciplinaRef>()

  for (const item of (itens || []) as unknown as MatrizItemRow[]) {
    const disciplina = primeiro(item.academico_disciplinas)
    const catalogo = primeiro(item.catalogo)
    const campo = primeiro(catalogo?.campo)

    if (item.disciplina_id) {
      const nome = disciplina?.nome || item.disciplina_id
      itemParaDisciplina.set(item.id, item.disciplina_id)
      if (!porId.has(item.disciplina_id)) {
        porId.set(item.disciplina_id, { id: item.disciplina_id, nome })
      }
      continue
    }

    if (item.campo_experiencia_catalogo_id) {
      const chave = `campo:${item.campo_experiencia_catalogo_id}`
      const nome = campo?.nome || 'Campo de Experiência'
      itemParaDisciplina.set(item.id, chave)
      if (!porId.has(chave)) {
        porId.set(chave, { id: chave, nome })
      }
    }
  }

  return { disciplinas: [...porId.values()], itemParaDisciplina }
}

async function turmaSemRegistrosNoAno(
  turmaId: string,
  criterio: CriterioFrequencia,
  horariosAtivos: Set<string>,
  inicio: string,
  fim: string
): Promise<boolean> {
  try {
    if (criterio === 'por_aula' && horariosAtivos.size === 0) return true

    const tabela =
      criterio === 'por_aula' ? 'academico_frequencias_aula' : 'academico_frequencias_dia'
    const dataCol = criterio === 'por_aula' ? 'data_aula' : 'dia_letivo'

    let query = supabase
      .from(tabela)
      .select('id', { count: 'exact', head: true })
      .eq('turma_id', turmaId)
      .gte(dataCol, inicio)
      .lte(dataCol, fim)
      .not('status', 'is', null)

    if (criterio === 'por_aula') {
      query = query.in('horario_id', [...horariosAtivos])
    }

    const { count, error } = await query
    if (error) return false
    return (count || 0) === 0
  } catch {
    return false
  }
}

export async function listarTurmasAcompanhamento(
  schoolId: string,
  anoLetivoId: string,
  pessoaId: string
): Promise<TurmaAcompanhamento[]> {
  await validarPermRead(pessoaId)
  if (!schoolId || !anoLetivoId) return []
  await validarEscolaDaPessoa(pessoaId, schoolId)

  let query = supabase
    .from('turmas')
    .select('id, nome, turnos, etapa_ensino_id, academico_etapas_ensino(etapa_nome)')
    .eq('school_id', schoolId)
    .eq('ano_letivo_id', anoLetivoId)
    .eq('ativo', true)

  if (await pessoaUsaVinculoTurma(pessoaId)) {
    const { data: vinculos } = await supabase
      .from('turmas_profissionais')
      .select('turma_id')
      .eq('person_id', pessoaId)

    const ids = (vinculos || []).map((vinculo) => vinculo.turma_id)
    if (ids.length === 0) return []
    query = query.in('id', ids)
  }

  const { data, error } = await query.order('nome')
  if (error) throw new Error(error.message)

  return ((data || []) as unknown as TurmaRow[]).map((turma) => {
    const turnos = Array.isArray(turma.turnos) ? turma.turnos : []
    const primeiroTurno = turnos[0] as { turno?: string } | string | undefined
    const turno =
      typeof primeiroTurno === 'object' && primeiroTurno
        ? primeiroTurno.turno || null
        : (primeiroTurno as string) || null

    return {
      id: turma.id,
      nome: turma.nome,
      etapaNome: turma.academico_etapas_ensino?.etapa_nome || '',
      turno,
    }
  })
}

export async function listarAlunosAcompanhamento(
  turmaId: string,
  schoolId: string,
  pessoaId: string
): Promise<AlunoAcompanhamento[]> {
  await validarPermRead(pessoaId)
  const turma = await carregarTurmaEscopo(turmaId, schoolId)
  await validarEscolaDaPessoa(pessoaId, schoolId)

  const { data: matriculas, error } = await supabase
    .from('academico_matriculas')
    .select('id, aluno_id, numero_chamada, data_matricula, data_saida, situacao, ativo')
    .eq('turma_id', turma.id)
    .eq('ano_letivo_id', turma.ano_letivo_id)

  if (error) throw new Error(error.message)
  if (!matriculas?.length) return []

  const porAluno = new Map<string, MatriculaRow>()
  for (const matricula of matriculas as unknown as MatriculaRow[]) {
    const atual = porAluno.get(matricula.aluno_id)
    if (!atual) {
      porAluno.set(matricula.aluno_id, matricula)
      continue
    }

    const novaAtiva = matricula.situacao === 'Ativo'
    const atualAtiva = atual.situacao === 'Ativo'
    if (novaAtiva && !atualAtiva) {
      porAluno.set(matricula.aluno_id, matricula)
    } else if (novaAtiva === atualAtiva) {
      const novaData = String(matricula.data_matricula || '')
      const atualData = String(atual.data_matricula || '')
      if (novaData > atualData) porAluno.set(matricula.aluno_id, matricula)
    }
  }

  const alunoIds = [...porAluno.keys()]
  const pessoas: { id: string; nome_completo: string | null; cpf: string | null }[] = []

  for (let i = 0; i < alunoIds.length; i += 500) {
    const grupo = alunoIds.slice(i, i + 500)
    const { data, error: erroPessoas } = await supabase
      .from('people')
      .select('id, nome_completo, cpf')
      .in('id', grupo)

    if (erroPessoas) throw new Error(erroPessoas.message)
    pessoas.push(...((data || []) as typeof pessoas))
  }

  const pessoaPorId = new Map(pessoas.map((pessoa) => [pessoa.id, pessoa]))

  return [...porAluno.values()]
    .map((matricula) => {
      const pessoa = pessoaPorId.get(matricula.aluno_id)
      return {
        alunoId: matricula.aluno_id,
        matriculaId: matricula.id,
        nomeCompleto: pessoa?.nome_completo || '—',
        cpf: pessoa?.cpf ?? null,
        numeroChamada: matricula.numero_chamada ?? null,
        dataMatricula: matricula.data_matricula ?? null,
        dataSaida: matricula.data_saida ?? null,
        situacao: matricula.situacao ?? null,
      }
    })
    .sort((a, b) => a.nomeCompleto.localeCompare(b.nomeCompleto, 'pt-BR'))
}

export async function getAcompanhamentoAluno(
  input: AcompanhamentoAlunoInput
): Promise<AcompanhamentoAluno> {
  await validarPermRead(input.pessoaId)
  if (!input.schoolId || !input.anoLetivoId || !input.turmaId) {
    throw new Error('Selecione o ano letivo e a turma')
  }
  if (!input.alunoId) throw new Error('Selecione o aluno')

  const turma = await carregarTurmaEscopo(input.turmaId, input.schoolId, input.anoLetivoId)
  const ano = await carregarAnoLetivo(input.schoolId, input.anoLetivoId)
  await validarEscolaDaPessoa(input.pessoaId, input.schoolId)

  const { data: matriculas, error: erroMatriculas } = await supabase
    .from('academico_matriculas')
    .select('id, aluno_id, numero_chamada, data_matricula, data_saida, situacao, ativo')
    .eq('turma_id', turma.id)
    .eq('aluno_id', input.alunoId)

  if (erroMatriculas) throw new Error(erroMatriculas.message)

  const matricula = escolherMatricula((matriculas || []) as unknown as MatriculaRow[])
  if (!matricula) throw new Error('Aluno não encontrado nesta turma')

  const metodo = await getMetodoAvaliacaoDaTurma(turma.id)
  const criterio = resolverCriterio(metodo)
  const frequenciaMinima = Number(metodo?.frecuencia_minima ?? FREQUENCIA_MINIMA_PADRAO) || FREQUENCIA_MINIMA_PADRAO

  const janelaAno = janelaDoAno(ano.data_inicio, ano.data_termino)
  const inicio = janelaAno.inicio ?? '0001-01-01'
  const fim = janelaAno.fim ?? '9999-12-31'

  const registros =
    criterio === 'por_aula'
      ? await buscarFrequenciasAula(turma.id, inicio, fim, input.alunoId)
      : await buscarFrequenciasDia(turma.id, inicio, fim, input.alunoId)

  const horariosAtivos = await carregarHorariosAtivosDaTurma(turma.id, criterio)
  const janelaAluno = janelaDaMatricula(janelaAno, matricula.data_matricula, matricula.data_saida)
  const meses = listarMesesAnoLetivo(ano.data_inicio, ano.data_termino)

  const resumo = montarTotais(registros, criterio, horariosAtivos, janelaAluno)
  const porMes = agruparPorMes(registros, criterio, horariosAtivos, janelaAluno, meses)

  let disciplinas: DisciplinaRef[] = []
  let totalDisciplinas: AcompanhamentoAluno['totalDisciplinas'] = null
  let porDisciplina: AcompanhamentoAluno['porDisciplina'] = []

  if (criterio === 'por_aula') {
    const carregadas = await carregarDisciplinasDaTurma(turma.id, registros)
    disciplinas = carregadas.disciplinas

    const janelaDisciplinas = input.mes
      ? intersectarJanelas(
          janelaAluno,
          recorteDoMes(input.mes, ano.data_inicio, ano.data_termino)
        )
      : janelaAluno

    const agrupado = agruparPorDisciplina(
      registros,
      carregadas.itemParaDisciplina,
      disciplinas,
      criterio,
      horariosAtivos,
      janelaDisciplinas
    )
    porDisciplina = agrupado.linhas
    totalDisciplinas = agrupado.total
  }

  const semRegistros = await turmaSemRegistrosNoAno(
    turma.id,
    criterio,
    horariosAtivos,
    inicio,
    fim
  )

  return {
    criterio,
    frequenciaMinima,
    meses,
    resumo,
    porDisciplina,
    totalDisciplinas,
    porMes,
    turmaSemRegistrosNoAno: semRegistros,
  }
}

export async function getAcompanhamentoTurma(
  input: AcompanhamentoTurmaInput
): Promise<AcompanhamentoTurma> {
  await validarPermRead(input.pessoaId)
  if (!input.schoolId || !input.anoLetivoId || !input.turmaId) {
    throw new Error('Selecione o ano letivo e a turma')
  }

  const turma = await carregarTurmaEscopo(input.turmaId, input.schoolId, input.anoLetivoId)
  const ano = await carregarAnoLetivo(input.schoolId, input.anoLetivoId)
  await validarEscolaDaPessoa(input.pessoaId, input.schoolId)

  const alunos = await listarAlunosAcompanhamento(input.turmaId, input.schoolId, input.pessoaId)
  const metodo = await getMetodoAvaliacaoDaTurma(turma.id)
  const criterio = resolverCriterio(metodo)
  const frequenciaMinima = Number(metodo?.frecuencia_minima ?? FREQUENCIA_MINIMA_PADRAO) || FREQUENCIA_MINIMA_PADRAO

  const janelaAno = janelaDoAno(ano.data_inicio, ano.data_termino)
  const inicio = janelaAno.inicio ?? '0001-01-01'
  const fim = janelaAno.fim ?? '9999-12-31'

  if (alunos.length === 0) {
    return { criterio, frequenciaMinima, linhas: [], semRegistrosNoAno: true }
  }

  const registros =
    criterio === 'por_aula'
      ? await buscarFrequenciasAula(turma.id, inicio, fim)
      : await buscarFrequenciasDia(turma.id, inicio, fim)

  const horariosAtivos = await carregarHorariosAtivosDaTurma(turma.id, criterio)
  const porAluno = new Map<string, RegistroAcompanhamento[]>()
  for (const registro of registros) {
    const lista = porAluno.get(registro.aluno_id) || []
    lista.push(registro)
    porAluno.set(registro.aluno_id, lista)
  }

  const recorteMes = input.mes
    ? recorteDoMes(input.mes, ano.data_inicio, ano.data_termino)
    : null

  let semRegistrosNoAno = true
  const linhas = alunos.map((aluno) => {
    const registrosAluno = porAluno.get(aluno.alunoId) || []
    const janelaAluno = janelaDaMatricula(janelaAno, aluno.dataMatricula, aluno.dataSaida)
    const janelaRecorte = recorteMes ? intersectarJanelas(janelaAluno, recorteMes) : janelaAluno

    const totaisAno = montarTotais(registrosAluno, criterio, horariosAtivos, janelaAluno)
    if (totaisAno.lancamentos > 0) semRegistrosNoAno = false

    const totais = montarTotais(registrosAluno, criterio, horariosAtivos, janelaRecorte)
    return montarLinhaTurma(aluno.alunoId, aluno.nomeCompleto, totais)
  })

  return { criterio, frequenciaMinima, linhas, semRegistrosNoAno }
}
