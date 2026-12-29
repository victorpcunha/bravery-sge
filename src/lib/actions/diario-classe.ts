'use server'

import { getSupabaseAdmin } from '@/lib/auth'
import { registrarAuditoriaAgregada } from '@/lib/auditoria'
import { verificarTurmaFechada } from './fechamento-turma'
import { pessoaUsaVinculoTurma } from './perfis'
import { carregarContextoCalendarioTurma } from '@/lib/calendario-turma'
import { exigirSessaoInterna } from '@/lib/sessoes/sessao-interna'
import {
  carregarExtrasDoPeriodo,
  carregarHorariosAtivosPorQuadro,
  resolverDisciplinaDoHorario,
} from './quadro-aulas-consulta'
import {
  classificarDia,
  contarDiasLetivosNoIntervalo,
  listarDiasLetivosDoMes,
  type EventoDia,
} from '@/lib/calendario-utils'
import { acumularRegistrosFrequencia } from '@/lib/frequencia-calculo'

const supabase = getSupabaseAdmin()

/**
 * Carga agregada inicial da página do Diário de uma turma: valida sessão e
 * devolve info, disciplinas, método, profissionais, alunos e frequências em
 * uma única Server Action (evita a cascata de 4–6 ações no cliente).
 */
export async function getDiarioTurmaInicial(turmaId: string, pessoaId: string | null) {
  await exigirSessaoInterna({ tocarPresenca: false })

  const [info, disciplinas, metodo, profissionais, alunosBase] = await Promise.all([
    getTurmaDiarioInfo(turmaId, pessoaId).catch(() => null),
    getDisciplinasDiario(turmaId, pessoaId).catch(() => []),
    getMetodoAvaliacaoDaTurma(turmaId).catch(() => null),
    getProfissionaisDaTurma(turmaId, pessoaId).catch(() => []),
    getAlunosDaTurmaComPeriodo(turmaId, pessoaId).catch(() => [] as Array<Awaited<ReturnType<typeof getAlunosDaTurmaComPeriodo>>[number]>),
  ])

  let alunos = alunosBase
  const criterio = metodo?.criterio_frequencia
  if (alunos.length > 0 && criterio) {
    const frequencias = await getFrequenciasAlunosTurma(turmaId, criterio, pessoaId).catch(() => [])
    const freqMap = new Map(frequencias.map((f) => [f.aluno_id, f.frequencia]))
    alunos = alunos.map((a) => ({ ...a, frequencia: freqMap.get(a.id) ?? null }))
  }

  return { info, disciplinas, metodo, profissionais, alunos }
}

async function contextoTurmaAuditoria(turmaId: string): Promise<{ school_id?: string; nome?: string }> {
  const { data } = await supabase.from('turmas').select('school_id, nome').eq('id', turmaId).maybeSingle()
  return data || {}
}

async function carregarSabadosLetivosDaTurma(turmaId: string): Promise<Set<string> | null> {
  try {
    const contexto = await carregarContextoCalendarioTurma(turmaId)
    return new Set(contexto.sabadosLetivos)
  } catch {
    return null
  }
}

async function registrarFrequenciaAgg(
  pessoaId: string | null,
  entidade: string,
  turmaId: string,
  resumo: { turma?: string | null; turma_id: string; disciplina?: string | null; periodo?: string | null; quantidade: number },
  disciplinaId?: string | null
) {
  const ctx = await contextoTurmaAuditoria(turmaId)
  let disciplinaNome: string | null = null
  if (disciplinaId) {
    const { data } = await supabase.from('academico_disciplinas').select('nome').eq('id', disciplinaId).maybeSingle()
    disciplinaNome = data?.nome || null
  }
  await registrarAuditoriaAgregada({
    school_id: ctx.school_id,
    pessoa_id: pessoaId || null,
    modulo: 'Diário de Classe — Frequência',
    entidade,
    entidade_id: turmaId,
    registro_nome: ctx.nome || null,
    resumo: {
      turma: ctx.nome || resumo.turma || null,
      turma_id: turmaId,
      disciplina: disciplinaId ? disciplinaNome : resumo.disciplina || null,
      periodo: resumo.periodo || null,
      quantidade: resumo.quantidade,
    },
  })
}

export type TurmaDiario = {
  id: string
  nome: string
  etapa_nome: string
  etapa_tipo: string
  subetapa_nome: string | null
  total_alunos: number
  capacidade: number
  turno: string
}

export type AlunoMatriculado = {
  id: string
  nome_completo: string
  numero_chamada: number | null
  matricula_id: string
  data_matricula?: string
  data_saida?: string | null
  data_nascimento?: string | null
  situacao?: string
  frequencia?: number | null
}

export type AnoLetivoOpcaoDiario = {
  id: string
  descricao: string | null
  data_inicio: string | null
  data_termino: string | null
  status: string | null
}

export type EtapaOpcaoDiario = {
  id: string
  etapa_codigo: number
  etapa_nome: string
  etapa_tipo: string
  ativa: boolean
  school_id: string
  ano_letivo_id: string | null
}

export type DiarioClassePagina = {
  anos: AnoLetivoOpcaoDiario[]
  etapas: EtapaOpcaoDiario[]
  anoId: string
  turmas: TurmaDiario[]
}

/**
 * Carga agregada da listagem do Diário de Classe: valida sessão, busca anos/etapas
 * e turmas em uma única Server Action (evita 3 ações separadas na abertura).
 */
export async function getDiarioClassePagina(
  schoolId: string | null,
  pessoaId: string | null,
  opcoes?: {
    anoLetivoId?: string | null
    searchNome?: string
    etapaTipo?: string
    turno?: string
  }
): Promise<DiarioClassePagina> {
  await exigirSessaoInterna({ tocarPresenca: false })

  let qAnos = supabase
    .from('academico_anos_letivos')
    .select('id, descricao, data_inicio, data_termino, status')
    .order('descricao', { ascending: false })
  if (schoolId) qAnos = qAnos.eq('school_id', schoolId)

  let qEtapas = supabase
    .from('academico_etapas_ensino')
    .select('id, etapa_codigo, etapa_nome, etapa_tipo, ativa, school_id, ano_letivo_id')
    .eq('ativa', true)
    .order('etapa_codigo')
  if (schoolId) qEtapas = qEtapas.eq('school_id', schoolId)

  const [{ data: anosData }, { data: etapasData }] = await Promise.all([qAnos, qEtapas])
  const anos = ((anosData ?? []) as unknown as AnoLetivoOpcaoDiario[]).map((a) => ({
    id: String(a.id),
    descricao: a.descricao ?? null,
    data_inicio: a.data_inicio ?? null,
    data_termino: a.data_termino ?? null,
    status: a.status ?? null,
  }))

  const vistas = new Set<number>()
  const etapas = ((etapasData ?? []) as unknown as EtapaOpcaoDiario[]).filter((e) => {
    if (vistas.has(e.etapa_codigo)) return false
    vistas.add(e.etapa_codigo)
    return true
  })

  const anoDaUrl =
    opcoes?.anoLetivoId && anos.some((a) => a.id === opcoes.anoLetivoId) ? opcoes.anoLetivoId : ''
  const anoAtivo = anos.find((a) => a.status === 'ativo')
  const anoId = anoDaUrl || anoAtivo?.id || anos[0]?.id || ''

  const turmas = anoId
    ? await listarTurmasDiario(schoolId, pessoaId, anoId, {
        searchNome: opcoes?.searchNome,
        etapaTipo: opcoes?.etapaTipo,
        turno: opcoes?.turno,
      })
    : []

  return { anos, etapas, anoId, turmas }
}

export async function listarTurmasDiario(
  schoolId: string | null,
  pessoaId: string | null,
  anoLetivoId?: string,
  filters?: {
    searchNome?: string
    etapaTipo?: string
    turno?: string
  }
) {
  const usaVinculo = pessoaId ? await pessoaUsaVinculoTurma(pessoaId) : false

  let query = supabase
    .from('turmas')
    .select(`
      id, nome, capacidade_alunos, turnos, etapa_ensino_id,
      academico_etapas_ensino(etapa_nome, etapa_tipo)
    `)
    .eq('ativo', true)

  if (schoolId) query = query.eq('school_id', schoolId)

  if (anoLetivoId) {
    query = query.eq('ano_letivo_id', anoLetivoId)
  }

  if (usaVinculo && pessoaId) {
    const { data: vinculos } = await supabase
      .from('turmas_profissionais')
      .select('turma_id')
      .eq('person_id', pessoaId)

    const turmaIds = vinculos?.map(v => v.turma_id) || []
    if (turmaIds.length === 0) return []
    query = query.in('id', turmaIds)
  }

  if (filters?.searchNome) {
    query = query.ilike('nome', `%${filters.searchNome}%`)
  }

  if (filters?.etapaTipo) {
    const { data: etapas } = await supabase
      .from('academico_etapas_ensino')
      .select('id')
      .eq('etapa_tipo', filters.etapaTipo)

    const etapaIds = etapas?.map(e => e.id) || []
    if (etapaIds.length === 0) return []
    query = query.in('etapa_ensino_id', etapaIds)
  }

  if (filters?.turno) {
    query = query.contains('turnos', JSON.stringify([{ turno: filters.turno }]))
  }

  const { data: turmas, error } = await query.order('nome')

  if (error) throw error

  const turmasComAlunos = await Promise.all((turmas || []).map(async (t: any) => {
    const { count } = await supabase
      .from('academico_matriculas')
      .select('*', { count: 'exact', head: true })
      .eq('turma_id', t.id)
      .eq('situacao', 'Ativo')

    const turnosArray = Array.isArray(t.turnos) ? t.turnos : []
    const primeiroTurno = turnosArray[0]
    const turnoLabel = typeof primeiroTurno === 'object' ? primeiroTurno.turno : (primeiroTurno || '')

    return {
      id: t.id,
      nome: t.nome,
      etapa_nome: t.academico_etapas_ensino?.etapa_nome || '',
      etapa_tipo: t.academico_etapas_ensino?.etapa_tipo || '',
      subetapa_nome: null,
      total_alunos: count || 0,
      capacidade: t.capacidade_alunos || 0,
      turno: turnoLabel,
    } as TurmaDiario
  }))

  return turmasComAlunos
}

async function validarPermRead(recurso: string, pessoaId?: string | null) {
  if (pessoaId) {
    const { validarPermissaoServer } = await import('./perfis')
    await validarPermissaoServer(pessoaId, recurso, 'visualizar')
  }
}

async function validarPermWrite(recurso: string, pessoaId?: string | null) {
  if (pessoaId) {
    const { validarPermissaoServer } = await import('./perfis')
    await validarPermissaoServer(pessoaId, recurso, 'editar')
  }
}

export type TurmaDiarioInfo = {
  id: string
  nome: string
  ano_letivo_descricao: string
  etapa_nome: string
  turno: string
  capacidade_alunos: number
  total_alunos: number
  quadro_aula_id: string | null
  fechada: boolean
  data_fechamento: string | null
  chamada_bloqueada: boolean
}

export async function getTurmaDiarioInfo(turmaId: string, pessoaId?: string | null): Promise<TurmaDiarioInfo | null> {
  await validarPermRead('gestao-pedagogica.diario-classe', pessoaId)

  const { data: turma, error } = await supabase
    .from('turmas')
    .select('id, nome, capacidade_alunos, ano_letivo_id, etapa_ensino_id, turnos, fechada, data_fechamento, chamada_bloqueada')
    .eq('id', turmaId)
    .maybeSingle()

  if (error) throw error
  if (!turma) return null

  const turnosArray = Array.isArray(turma.turnos) ? turma.turnos : []
  const primeiroTurno = turnosArray[0]
  const turnoLabel = typeof primeiroTurno === 'object' ? primeiroTurno.turno : (primeiroTurno || '')

  const results = await Promise.all([
    supabase.from('academico_etapas_ensino').select('etapa_nome').eq('id', turma.etapa_ensino_id).maybeSingle(),
    supabase.from('academico_anos_letivos').select('descricao').eq('id', turma.ano_letivo_id).maybeSingle(),
    supabase.from('academico_matriculas').select('*', { count: 'exact', head: true }).eq('turma_id', turmaId).eq('situacao', 'Ativo'),
    supabase.from('quadro_aulas').select('id').eq('turma_id', turmaId).eq('ativo', true).maybeSingle(),
  ])

  return {
    id: turma.id,
    nome: turma.nome,
    ano_letivo_descricao: results[1].data?.descricao || '',
    etapa_nome: results[0].data?.etapa_nome || '',
    turno: turnoLabel,
    capacidade_alunos: turma.capacidade_alunos || 0,
    total_alunos: results[2].count || 0,
    quadro_aula_id: results[3].data?.id || null,
    fechada: turma.fechada === true,
    data_fechamento: turma.data_fechamento || null,
    chamada_bloqueada: (turma as any).chamada_bloqueada === true,
  }
}

export type ProfissionalTurma = {
  nome: string
  disciplinas: string[]
}

export async function getProfissionaisDaTurma(turmaId: string, pessoaId?: string | null): Promise<ProfissionalTurma[]> {
  await validarPermRead('gestao-pedagogica.diario-classe', pessoaId)

  const { data: vinculos } = await supabase
    .from('turmas_profissionais')
    .select('person_id, disciplinas_ids, people(nome_completo)')
    .eq('turma_id', turmaId)
    .eq('ativo', true)

  if (!vinculos?.length) return []

  const matrizIds = [...new Set(vinculos.flatMap(v => (v.disciplinas_ids || []) as string[]))]

  const nomePorMatriz = new Map<string, string>()
  if (matrizIds.length > 0) {
    const { data: matrizes } = await supabase
      .from('academico_matriz_disciplinas')
      .select('id, disciplina_id')
      .in('id', matrizIds)

    const discIds = [...new Set((matrizes || []).map(m => m.disciplina_id).filter(Boolean))]
    if (discIds.length > 0) {
      const { data: disciplinas } = await supabase
        .from('academico_disciplinas')
        .select('id, nome')
        .in('id', discIds)

      const nomePorDisc = new Map((disciplinas || []).map(d => [d.id, d.nome]))
      for (const m of matrizes || []) {
        nomePorMatriz.set(m.id, nomePorDisc.get(m.disciplina_id) || '')
      }
    }
  }

  const porPessoa = new Map<string, Set<string>>()
  for (const v of vinculos) {
    const nome = (v.people as any)?.nome_completo || ''
    if (!nome) continue
    if (!porPessoa.has(nome)) porPessoa.set(nome, new Set())
    for (const matrizId of (v.disciplinas_ids || []) as string[]) {
      const discNome = nomePorMatriz.get(matrizId)
      if (discNome) porPessoa.get(nome)!.add(discNome)
    }
  }

  return [...porPessoa.entries()]
    .map(([nome, discs]) => ({ nome, disciplinas: [...discs].sort((a, b) => a.localeCompare(b)) }))
    .sort((a, b) => a.nome.localeCompare(b.nome))
}

export async function getAlunosDaTurma(turmaId: string, pessoaId?: string | null) {
  await validarPermRead('gestao-pedagogica.diario-classe', pessoaId)
  const { data: matriculas, error } = await supabase
    .from('academico_matriculas')
    .select('id, aluno_id, numero_chamada')
    .eq('turma_id', turmaId)
    .eq('situacao', 'Ativo')

  if (error) throw error
  if (!matriculas?.length) return []

  const pessoaIds = matriculas.map(m => m.aluno_id)

  const { data: pessoas } = await supabase
    .from('people')
    .select('id, nome_completo')
    .in('id', pessoaIds)
    .order('nome_completo')

  const pessoaMap = new Map((pessoas || []).map(p => [p.id, p]))

  return matriculas.map(m => ({
    id: m.aluno_id,
    nome_completo: pessoaMap.get(m.aluno_id)?.nome_completo || '',
    numero_chamada: m.numero_chamada ?? null,
    matricula_id: m.id,
  })) as AlunoMatriculado[]
}

export async function getAlunosDaTurmaComPeriodo(turmaId: string, pessoaId?: string | null): Promise<AlunoMatriculado[]> {
  await validarPermRead('gestao-pedagogica.diario-classe', pessoaId)

  const { data: matriculas, error } = await supabase
    .from('academico_matriculas')
    .select('id, aluno_id, data_matricula, data_saida, situacao, numero_chamada')
    .eq('turma_id', turmaId)

  if (error) throw error
  if (!matriculas?.length) return []

  const pessoaIds = matriculas.map(m => m.aluno_id)

  const { data: pessoas } = await supabase
    .from('people')
    .select('id, nome_completo, data_nascimento')
    .in('id', pessoaIds)

  const pessoaMap = new Map((pessoas || []).map(p => [p.id, p]))

  return matriculas
    .map(m => ({
      id: m.aluno_id,
      matricula_id: m.id,
      nome_completo: pessoaMap.get(m.aluno_id)?.nome_completo || '',
      numero_chamada: m.numero_chamada ?? null,
      data_matricula: m.data_matricula,
      data_saida: m.data_saida,
      data_nascimento: pessoaMap.get(m.aluno_id)?.data_nascimento || null,
      situacao: m.situacao,
    }))
    .sort((a, b) => {
      // Com numeração: ordena por número (sem número vão para o fim, em ordem alfabética).
      // Sem numeração: ordem alfabética.
      const na = a.numero_chamada ?? Number.MAX_SAFE_INTEGER
      const nb = b.numero_chamada ?? Number.MAX_SAFE_INTEGER
      if (na !== nb) return na - nb
      return a.nome_completo.localeCompare(b.nome_completo)
    })
}

export async function gerarNumeroChamada(turmaId: string, pessoaId?: string | null) {
  await validarPermWrite('gestao-pedagogica.diario-classe', pessoaId)

  if (await verificarTurmaFechada(turmaId)) {
    throw new Error('A turma está fechada. Não é possível gerar a numeração de chamada.')
  }

  const { data: turma } = await supabase
    .from('turmas')
    .select('chamada_bloqueada')
    .eq('id', turmaId)
    .maybeSingle()

  const bloqueada = (turma as any)?.chamada_bloqueada === true

  const { data: matriculas, error } = await supabase
    .from('academico_matriculas')
    .select('id, aluno_id, numero_chamada')
    .eq('turma_id', turmaId)
    .eq('situacao', 'Ativo')

  if (error) throw error
  if (!matriculas?.length) return 0

  const pessoaIds = matriculas.map(m => m.aluno_id)

  const { data: pessoas } = await supabase
    .from('people')
    .select('id, nome_completo')
    .in('id', pessoaIds)

  const pessoaMap = new Map((pessoas || []).map(p => [p.id, p]))

  const ordenados = matriculas
    .map(m => ({
      matriculaId: m.id,
      nome: pessoaMap.get(m.aluno_id)?.nome_completo || '',
      numeroAtual: m.numero_chamada ?? null,
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome))

  if (bloqueada) {
    // Numeração bloqueada: só numera alunos ainda sem número, ao final da sequência,
    // sem alterar a numeração dos demais.
    const semNumero = ordenados.filter(o => o.numeroAtual === null)
    if (semNumero.length === 0) return 0

    const maxExistente = ordenados.reduce((max, o) => Math.max(max, o.numeroAtual ?? 0), 0)
    for (let i = 0; i < semNumero.length; i++) {
      const { error: errUpdate } = await supabase
        .from('academico_matriculas')
        .update({ numero_chamada: maxExistente + i + 1 })
        .eq('id', semNumero[i].matriculaId)
      if (errUpdate) throw errUpdate
    }

    const ctx = await contextoTurmaAuditoria(turmaId)
    await registrarAuditoriaAgregada({
      school_id: ctx.school_id,
      pessoa_id: pessoaId || null,
      modulo: 'Alunos Matriculados',
      entidade: 'academico_matriculas',
      entidade_id: turmaId,
      registro_nome: ctx.nome || null,
      resumo: { turma: ctx.nome || null, turma_id: turmaId, quantidade: semNumero.length },
    })

    return semNumero.length
  }

  for (let i = 0; i < ordenados.length; i++) {
    const { error: errUpdate } = await supabase
      .from('academico_matriculas')
      .update({ numero_chamada: i + 1 })
      .eq('id', ordenados[i].matriculaId)
    if (errUpdate) throw errUpdate
  }

  const ctx = await contextoTurmaAuditoria(turmaId)
  await registrarAuditoriaAgregada({
    school_id: ctx.school_id,
    pessoa_id: pessoaId || null,
    modulo: 'Alunos Matriculados',
    entidade: 'academico_matriculas',
    entidade_id: turmaId,
    registro_nome: ctx.nome || null,
    resumo: { turma: ctx.nome || null, turma_id: turmaId, quantidade: ordenados.length },
  })

  return ordenados.length
}

export async function bloquearNumeracaoChamada(turmaId: string, pessoaId?: string | null) {
  if (pessoaId) {
    const { validarPermissaoServer } = await import('./perfis')
    await validarPermissaoServer(pessoaId, 'gestao-pedagogica.diario-classe.chamada', 'editar')
  }

  if (await verificarTurmaFechada(turmaId)) {
    throw new Error('A turma está fechada. Não é possível bloquear a numeração de chamada.')
  }

  const { error } = await supabase
    .from('turmas')
    .update({ chamada_bloqueada: true })
    .eq('id', turmaId)

  if (error) throw error

  const ctx = await contextoTurmaAuditoria(turmaId)
  await registrarAuditoriaAgregada({
    school_id: ctx.school_id,
    pessoa_id: pessoaId || null,
    modulo: 'Alunos Matriculados',
    entidade: 'turmas',
    entidade_id: turmaId,
    registro_nome: ctx.nome || null,
    resumo: { turma: ctx.nome || null, turma_id: turmaId, quantidade: 1 },
  })

  return true
}

export async function getDisciplinasDiario(turmaId: string, pessoaId?: string | null) {
  await validarPermRead('gestao-pedagogica.diario-classe', pessoaId)

  const usaVinculo = pessoaId ? await pessoaUsaVinculoTurma(pessoaId) : false
  let disciplinasFiltro: string[] | null = null

  if (usaVinculo && pessoaId) {
    const { data: vinculos } = await supabase
      .from('turmas_profissionais')
      .select('disciplinas_ids')
      .eq('turma_id', turmaId)
      .eq('person_id', pessoaId)

    if (vinculos?.length) {
      disciplinasFiltro = vinculos.flatMap(v => v.disciplinas_ids || [])
      if (disciplinasFiltro.length === 0) return []
    }
  }

  let query = supabase
    .from('turmas_disciplinas')
    .select('id, matriz_disciplina_id')
    .eq('turma_id', turmaId)

  if (disciplinasFiltro && disciplinasFiltro.length > 0) {
    query = query.in('matriz_disciplina_id', disciplinasFiltro)
  }

  const { data: turmasDisc, error: err2 } = await query

  if (err2) throw err2
  if (!turmasDisc?.length) return []

  const matrizIds = turmasDisc.map(td => td.matriz_disciplina_id).filter(Boolean)

  const { data: matrizes } = await supabase
    .from('academico_matriz_disciplinas')
    .select('id, disciplina_id')
    .in('id', matrizIds)

  const matrizMap = new Map((matrizes || []).map(m => [m.id, m.disciplina_id]))

  const discIds = matrizes?.map(m => m.disciplina_id).filter(Boolean) || []

  const { data: disciplinas } = await supabase
    .from('academico_disciplinas')
    .select('id, nome, nome_abreviado')
    .in('id', discIds)
    .order('nome')

  const discMap = new Map((disciplinas || []).map(d => [d.id, d]))

  return turmasDisc.map(td => {
    const disc = discMap.get(matrizMap.get(td.matriz_disciplina_id) || '')
    return {
      id: td.id,
      matriz_disciplina_id: td.matriz_disciplina_id,
      disciplina_id: disc?.id || '',
      nome: disc?.nome || '',
      nome_abreviado: disc?.nome_abreviado || '',
    }
  })
}

export type FrequenciaDia = {
  id: string
  aluno_id: string
  dia_letivo: string
  status: 'P' | 'F' | 'FJ' | null
  justificativa_id?: string | null
  justificativa_descricao?: string | null
  justificativa_inativa?: boolean
  justificativa_observacao?: string | null
  justificativa_origem?: 'professor' | 'coordenacao' | 'secretaria' | null
  justificativa_abonada?: boolean | null
  justificativa_periodo_id?: string | null
  pendente?: boolean
  bloqueada?: boolean
}

export async function registrarFrequenciaDia(
  schoolId: string | null,
  turmaId: string,
  alunoId: string,
  diaLetivo: string,
  status: 'P' | 'F' | 'FJ' | null,
  pessoaId: string | null
) {
  if (diaLetivo > new Date().toISOString().split('T')[0]) {
    return { success: false, error: 'Não é permitido registrar frequência em data futura' }
  }

  if (pessoaId) {
    const { validarPermissaoServer } = await import('./perfis')
    await validarPermissaoServer(pessoaId, 'gestao-pedagogica.diario-classe.frequencia', 'editar')
  }

  if (await verificarTurmaFechada(turmaId)) {
    return { success: false, error: 'A turma está fechada. Não é possível registrar frequência.' }
  }

  const { data: existing } = await supabase
    .from('academico_frequencias_dia')
    .select('id, status, justificativa_id, justificativa_origem, justificativa_periodo_id, snapshot_anterior')
    .eq('turma_id', turmaId)
    .eq('aluno_id', alunoId)
    .eq('dia_letivo', diaLetivo)
    .maybeSingle()

  if (existing && (existing.justificativa_origem === 'coordenacao' || existing.justificativa_origem === 'secretaria')) {
    return {
      success: false,
      error: 'Justificada pela coordenação/secretaria. Procure a coordenação para ajustar.',
      bloqueados: [{ tipo: 'dia' as const, data: diaLetivo, aluno_id: alunoId }],
    }
  }

  if (status === 'FJ') {
    if (existing) {
      const manter = existing.status === 'FJ'
      const { error } = await supabase
        .from('academico_frequencias_dia')
        .update({
          status: 'FJ',
          snapshot_anterior: manter ? existing.snapshot_anterior : { status: existing.status },
          updated_by: pessoaId,
          ...(manter
            ? {}
            : {
                justificativa_id: null,
                justificativa_observacao: null,
                justificativa_origem: null,
                justificativa_abonada: null,
                justificativa_periodo_id: null,
              }),
        })
        .eq('id', existing.id)

      if (error) throw error
    } else {
      const { error } = await supabase
        .from('academico_frequencias_dia')
        .insert({
          school_id: schoolId,
          turma_id: turmaId,
          aluno_id: alunoId,
          dia_letivo: diaLetivo,
          status,
          snapshot_anterior: {},
          created_by: pessoaId,
          updated_by: pessoaId,
        })

      if (error) throw error
    }
  } else if (status) {
    if (existing) {
      const { error } = await supabase
        .from('academico_frequencias_dia')
        .update({
          status,
          justificativa_id: null,
          justificativa_observacao: null,
          justificativa_origem: null,
          justificativa_abonada: null,
          justificativa_periodo_id: null,
          snapshot_anterior: null,
          updated_by: pessoaId,
        })
        .eq('id', existing.id)
      if (error) throw error
    } else {
      const { error } = await supabase
        .from('academico_frequencias_dia')
        .insert({
          school_id: schoolId,
          turma_id: turmaId,
          aluno_id: alunoId,
          dia_letivo: diaLetivo,
          status,
          created_by: pessoaId,
          updated_by: pessoaId,
        })
      if (error) throw error
    }
  } else if (existing) {
    await supabase.from('academico_frequencias_dia').delete().eq('id', existing.id)
  }

  await registrarFrequenciaAgg(pessoaId, 'academico_frequencias_dia', turmaId, {
    turma_id: turmaId,
    periodo: diaLetivo,
    quantidade: 1,
  })

  return { success: true }
}

export async function registrarFrequenciaDiaLote(
  schoolId: string | null,
  turmaId: string,
  alunoIds: string[],
  diaLetivo: string,
  status: 'P' | 'F' | 'FJ' | null,
  pessoaId: string | null
) {
  try {
    if (alunoIds.length === 0) return { success: true, quantidade: 0, bloqueados: [] }

    if (diaLetivo > new Date().toISOString().split('T')[0]) {
      return { success: false, error: 'Não é permitido registrar frequência em data futura', bloqueados: [] }
    }

    if (pessoaId) {
      const { validarPermissaoServer } = await import('./perfis')
      await validarPermissaoServer(pessoaId, 'gestao-pedagogica.diario-classe.frequencia', 'editar')
    }

    if (await verificarTurmaFechada(turmaId)) {
      return { success: false, error: 'A turma está fechada. Não é possível registrar frequência.', bloqueados: [] }
    }

    const { data: existentes } = await supabase
      .from('academico_frequencias_dia')
      .select('id, aluno_id, status, justificativa_id, justificativa_observacao, justificativa_origem, justificativa_abonada, justificativa_periodo_id, snapshot_anterior')
      .eq('turma_id', turmaId)
      .in('aluno_id', alunoIds)
      .eq('dia_letivo', diaLetivo)

    const mapa = new Map((existentes || []).map(e => [e.aluno_id, e]))
    const bloqueados = (existentes || [])
      .filter(e => e.justificativa_origem === 'coordenacao' || e.justificativa_origem === 'secretaria')
      .map(e => ({ tipo: 'dia' as const, data: diaLetivo, aluno_id: e.aluno_id }))

    const permitidos = alunoIds.filter(id => !bloqueados.some(b => b.aluno_id === id))
    if (permitidos.length === 0) return { success: true, quantidade: 0, bloqueados }

    if (status === 'FJ') {
      const linhas = permitidos.map(alunoId => {
        const existente = mapa.get(alunoId)
        if (existente && existente.status === 'FJ') {
          return {
            school_id: schoolId,
            turma_id: turmaId,
            aluno_id: alunoId,
            dia_letivo: diaLetivo,
            status,
            justificativa_id: existente.justificativa_id,
            justificativa_observacao: existente.justificativa_observacao,
            justificativa_origem: existente.justificativa_origem,
            justificativa_abonada: existente.justificativa_abonada,
            justificativa_periodo_id: existente.justificativa_periodo_id,
            snapshot_anterior: existente.snapshot_anterior,
            created_by: pessoaId,
            updated_by: pessoaId,
          }
        }
        return {
          school_id: schoolId,
          turma_id: turmaId,
          aluno_id: alunoId,
          dia_letivo: diaLetivo,
          status,
          justificativa_id: null,
          justificativa_observacao: null,
          justificativa_origem: null,
          justificativa_abonada: null,
          justificativa_periodo_id: null,
          snapshot_anterior: existente ? { status: existente.status } : {},
          created_by: pessoaId,
          updated_by: pessoaId,
        }
      })

      const { error } = await supabase
        .from('academico_frequencias_dia')
        .upsert(linhas, { onConflict: 'turma_id,aluno_id,dia_letivo' })

      if (error) return { success: false, error: error.message, bloqueados }
    } else if (status) {
      const linhas = permitidos.map(alunoId => ({
        school_id: schoolId,
        turma_id: turmaId,
        aluno_id: alunoId,
        dia_letivo: diaLetivo,
        status,
        justificativa_id: null,
        justificativa_observacao: null,
        justificativa_origem: null,
        justificativa_abonada: null,
        justificativa_periodo_id: null,
        snapshot_anterior: null,
        created_by: pessoaId,
        updated_by: pessoaId,
      }))

      const { error } = await supabase
        .from('academico_frequencias_dia')
        .upsert(linhas, { onConflict: 'turma_id,aluno_id,dia_letivo' })

      if (error) return { success: false, error: error.message, bloqueados }
    } else {
      const { error } = await supabase
        .from('academico_frequencias_dia')
        .delete()
        .eq('turma_id', turmaId)
        .in('aluno_id', permitidos)
        .eq('dia_letivo', diaLetivo)

      if (error) return { success: false, error: error.message, bloqueados }
    }

    await registrarFrequenciaAgg(pessoaId, 'academico_frequencias_dia', turmaId, {
      turma_id: turmaId,
      periodo: diaLetivo,
      quantidade: permitidos.length,
    })

    return { success: true, quantidade: permitidos.length, bloqueados }
  } catch (e: any) {
    return { success: false, error: e?.message || 'Erro interno', bloqueados: [] }
  }
}

const COLUNAS_JUSTIFICATIVA =
  'justificativa_id, justificativa_observacao, justificativa_origem, justificativa_abonada, justificativa_periodo_id, academico_justificativas_falta(descricao, ativo)'

function mapearJustificativa(row: Record<string, unknown>) {
  const just = row.academico_justificativas_falta as { descricao?: string; ativo?: boolean } | null
  const status = row.status as 'P' | 'F' | 'FJ' | null
  const origem = (row.justificativa_origem as 'professor' | 'coordenacao' | 'secretaria' | null) ?? null
  return {
    justificativa_id: (row.justificativa_id as string | null) ?? null,
    justificativa_descricao: just?.descricao ?? null,
    justificativa_inativa: just ? just.ativo === false : false,
    justificativa_observacao: (row.justificativa_observacao as string | null) ?? null,
    justificativa_origem: origem,
    justificativa_abonada: (row.justificativa_abonada as boolean | null) ?? null,
    justificativa_periodo_id: (row.justificativa_periodo_id as string | null) ?? null,
    pendente: status === 'FJ' && !row.justificativa_id,
    bloqueada: origem === 'coordenacao' || origem === 'secretaria',
  }
}

export async function listarFrequenciasDia(turmaId: string, ano: number, mes: number, pessoaId?: string | null) {
  await validarPermRead('gestao-pedagogica.diario-classe.frequencia', pessoaId)
  const primeiroDia = `${ano}-${String(mes).padStart(2, '0')}-01`
  const dataFim = new Date(ano, mes, 0)
  const ultimoDia = `${ano}-${String(mes).padStart(2, '0')}-${String(dataFim.getDate()).padStart(2, '0')}`

  const { data, error } = await supabase
    .from('academico_frequencias_dia')
    .select(`id, aluno_id, dia_letivo, status, ${COLUNAS_JUSTIFICATIVA}`)
    .eq('turma_id', turmaId)
    .gte('dia_letivo', primeiroDia)
    .lte('dia_letivo', ultimoDia)

  if (error) throw error
  return (data || []).map((row) => ({
    id: row.id,
    aluno_id: row.aluno_id,
    dia_letivo: row.dia_letivo,
    status: row.status as 'P' | 'F' | 'FJ' | null,
    ...mapearJustificativa(row as unknown as Record<string, unknown>),
  })) as FrequenciaDia[]
}

export async function getMetodoAvaliacaoDaTurma(turmaId: string) {
  const { data: turma, error: err1 } = await supabase
    .from('turmas')
    .select('school_id, ano_letivo_id, etapa_ensino_id')
    .eq('id', turmaId)
    .maybeSingle()

  if (err1) throw err1
  if (!turma) return null
  // Turmas de AEE/atividades complementares não têm etapa/matriz: sem método.
  if (!turma.etapa_ensino_id) return null

  const { data: matriz, error: err2 } = await supabase
    .from('academico_matrizes_curriculares')
    .select('metodo_avaliacao_id')
    .eq('school_id', turma.school_id)
    .eq('ano_letivo_id', turma.ano_letivo_id)
    .eq('etapa_ensino_id', turma.etapa_ensino_id)

  if (err2) throw err2
  if (!matriz?.length) return null

  const metodoId = matriz[0].metodo_avaliacao_id

  const { data: metodo } = await supabase
    .from('academico_metodos_avaliacao')
    .select('id, nome, criterio_frequencia, frecuencia_minima, tipos_avaliacao, quantidade_periodos_numerico, quantidade_periodos_parecer, quantidade_periodos_conceito, quantidade_periodos_nivel')
    .eq('id', metodoId)
    .maybeSingle()

  if (!metodo) return null

  const { data: parecerConfig } = await supabase
    .from('academico_metodos_parecer')
    .select('registro_geral')
    .eq('metodo_id', metodoId)
    .maybeSingle()

  return {
    ...metodo,
    registro_geral: parecerConfig?.registro_geral ?? false,
  }
}

export type MotivoDiasLetivos =
  | 'ok'
  | 'sem_calendario'
  | 'sem_dias_no_calendario'
  | 'sem_dias_aplicaveis'
  | 'sem_funcionamento'

export type DiasLetivosTurmaResultado = {
  dias: number[]
  datas: string[]
  totalMes: number
  totalCalendarioMes: number
  totalPeriodo: number
  temPeriodos: boolean
  motivo: MotivoDiasLetivos
  faixa: { inicio: string; fim: string } | null
  origem: 'calendario' | 'ano_letivo' | 'sem_limite'
}

export async function getDiasLetivosDaTurma(
  turmaId: string,
  ano: number,
  mes: number,
  pessoaId?: string | null,
  schoolId?: string | null
): Promise<DiasLetivosTurmaResultado> {
  await validarPermRead('gestao-pedagogica.diario-classe.frequencia', pessoaId)

  if (!Number.isInteger(ano) || !Number.isInteger(mes) || mes < 1 || mes > 12) {
    throw new Error('Mês inválido')
  }

  const contexto = await carregarContextoCalendarioTurma(turmaId, schoolId)

  if (contexto.fontes.length === 0) {
    return {
      dias: [],
      datas: [],
      totalMes: 0,
      totalCalendarioMes: 0,
      totalPeriodo: 0,
      temPeriodos: false,
      motivo: 'sem_calendario',
      faixa: contexto.faixa,
      origem: contexto.origem,
    }
  }

  if (contexto.diasFuncionamentoIndices.length === 0) {
    return {
      dias: [],
      datas: [],
      totalMes: 0,
      totalCalendarioMes: 0,
      totalPeriodo: 0,
      temPeriodos: false,
      motivo: 'sem_funcionamento',
      faixa: contexto.faixa,
      origem: contexto.origem,
    }
  }

  const opcoes = {
    etapaRefs: contexto.etapaRefs,
    diasFuncionamento: contexto.diasFuncionamentoIndices,
  }

  const datas = listarDiasLetivosDoMes(contexto.fontes, ano, mes, opcoes)
  const totalCalendarioMes = listarDiasLetivosDoMes(contexto.fontes, ano, mes, {
    etapaRefs: contexto.etapaRefs,
    diasFuncionamento: null,
  }).length

  const temPeriodos = contexto.periodos.length > 0
  let totalPeriodo = 0
  if (temPeriodos) {
    totalPeriodo = contexto.periodos.reduce(
      (soma, periodo) =>
        soma + contarDiasLetivosNoIntervalo(contexto.fontes, periodo.data_inicio, periodo.data_termino, opcoes),
      0
    )
  } else if (contexto.faixa) {
    totalPeriodo = contarDiasLetivosNoIntervalo(
      contexto.fontes,
      contexto.faixa.inicio,
      contexto.faixa.fim,
      opcoes
    )
  }

  const motivo: MotivoDiasLetivos =
    datas.length > 0
      ? 'ok'
      : totalCalendarioMes === 0
        ? 'sem_dias_no_calendario'
        : 'sem_dias_aplicaveis'

  return {
    dias: datas.map(data => Number(data.slice(8, 10))),
    datas,
    totalMes: datas.length,
    totalCalendarioMes,
    totalPeriodo,
    temPeriodos,
    motivo,
    faixa: contexto.faixa,
    origem: contexto.origem,
  }
}

export type AulaQuadro = {
  horario_id: string
  data: string
  data_iso: string
  horario_inicial: string
  horario_final: string
  dia_semana: number
  numero_aula: number
  origem: 'grade' | 'extra'
}

export async function getAulasDaTurma(
  turmaId: string,
  matrizDisciplinaId: string,
  ano: number,
  mes: number,
  pessoaId?: string | null
): Promise<AulaQuadro[]> {
  await validarPermRead('gestao-pedagogica.diario-classe', pessoaId)

  const { data: quadro } = await supabase
    .from('quadro_aulas')
    .select('id, data_inicial, data_final')
    .eq('turma_id', turmaId)
    .eq('ativo', true)
    .maybeSingle()

  if (!quadro) return []

  const { data: todosHorarios } = await supabase
    .from('quadro_aulas_horarios')
    .select('id, dia_semana, horario_inicial, horario_final, disciplina_id')
    .eq('quadro_aula_id', quadro.id)
    .eq('ativo', true)
    .order('horario_inicial')

  const horarios = todosHorarios || []

  const posicaoPorDia: Record<number, Map<string, number>> = {}
  for (const h of horarios) {
    if (!posicaoPorDia[h.dia_semana]) posicaoPorDia[h.dia_semana] = new Map()
    posicaoPorDia[h.dia_semana].set(h.id, posicaoPorDia[h.dia_semana].size + 1)
  }

  const horariosFiltrados = horarios.filter(h => h.disciplina_id === matrizDisciplinaId)

  const dataInicial = new Date(quadro.data_inicial)
  const dataFinal = new Date(quadro.data_final)
  const primeiroDia = new Date(ano, mes - 1, 1)
  const ultimoDia = new Date(ano, mes, 0)

  const mm = String(mes).padStart(2, '0')
  const primeiroDiaIso = `${ano}-${mm}-01`
  const ultimoDiaIso = `${ano}-${mm}-${new Date(ano, mes, 0).getDate()}`

  const sabadosLetivos = await carregarSabadosLetivosDaTurma(turmaId)
  const extras = await carregarExtrasDoPeriodo(quadro.id, primeiroDiaIso, ultimoDiaIso)

  const aulas: AulaQuadro[] = []

  for (const horario of horariosFiltrados) {
    for (let d = new Date(primeiroDia); d <= ultimoDia; d.setDate(d.getDate() + 1)) {
      if (d.getDay() !== horario.dia_semana) continue

      const aulaData = new Date(d)
      if (aulaData < dataInicial || aulaData > dataFinal) continue

      const y = aulaData.getFullYear()
      const m = String(aulaData.getMonth() + 1).padStart(2, '0')
      const day = String(aulaData.getDate()).padStart(2, '0')
      const dataStr = `${y}-${m}-${day}`

      if (horario.dia_semana === 6) {
        if (sabadosLetivos && !sabadosLetivos.has(dataStr)) continue
        if (extras.datasComExtras.has(dataStr)) continue
      }

      aulas.push({
        horario_id: horario.id,
        data: dataStr,
        data_iso: `${dataStr}T${horario.horario_inicial}`,
        horario_inicial: horario.horario_inicial.slice(0, 5),
        horario_final: horario.horario_final.slice(0, 5),
        dia_semana: horario.dia_semana,
        numero_aula: posicaoPorDia[horario.dia_semana]?.get(horario.id) || 0,
        origem: 'grade',
      })
    }
  }

  const extrasDaDisciplina = extras.aulas.filter(a => a.disciplina_id === matrizDisciplinaId)
  const seqPorData = new Map<string, number>()
  for (const extra of extrasDaDisciplina) {
    const seq = (seqPorData.get(extra.data_aula) || 0) + 1
    seqPorData.set(extra.data_aula, seq)
    const [ey, em, ed] = extra.data_aula.split('-').map(Number)
    aulas.push({
      horario_id: extra.id,
      data: extra.data_aula,
      data_iso: `${extra.data_aula}T${extra.horario_inicial}`,
      horario_inicial: extra.horario_inicial,
      horario_final: extra.horario_final,
      dia_semana: new Date(ey, em - 1, ed, 12, 0, 0).getDay(),
      numero_aula: seq,
      origem: 'extra',
    })
  }

  aulas.sort((a, b) => a.data_iso.localeCompare(b.data_iso))
  return aulas
}

export type FrequenciaAula = {
  id: string
  horario_id: string
  aluno_id: string
  data_aula: string
  status: 'P' | 'F' | 'FJ' | null
  justificativa_id?: string | null
  justificativa_descricao?: string | null
  justificativa_inativa?: boolean
  justificativa_observacao?: string | null
  justificativa_origem?: 'professor' | 'coordenacao' | 'secretaria' | null
  justificativa_abonada?: boolean | null
  justificativa_periodo_id?: string | null
  pendente?: boolean
  bloqueada?: boolean
}

export async function registrarFrequenciaAula(
  schoolId: string | null,
  turmaId: string,
  horarioId: string,
  alunoId: string,
  dataAula: string,
  status: 'P' | 'F' | 'FJ' | null,
  pessoaId: string | null
) {
  try {
    if (dataAula > new Date().toISOString().split('T')[0]) {
      return { success: false, error: 'Não é permitido registrar frequência em data futura' }
    }

    if (pessoaId) {
      const { validarPermissaoServer } = await import('./perfis')
      await validarPermissaoServer(pessoaId, 'gestao-pedagogica.diario-classe.frequencia', 'editar')
    }

    if (await verificarTurmaFechada(turmaId)) {
      return { success: false, error: 'A turma está fechada. Não é possível registrar frequência.' }
    }

    const resolvido = await resolverDisciplinaDoHorario(turmaId, horarioId)
    if ('error' in resolvido) {
      return { success: false, error: resolvido.error }
    }
    const disciplinaId = resolvido.disciplinaId

    const { data: existing } = await supabase
      .from('academico_frequencias_aula')
      .select('id, status, justificativa_id, justificativa_origem, justificativa_periodo_id, snapshot_anterior')
      .eq('horario_id', horarioId)
      .eq('aluno_id', alunoId)
      .eq('data_aula', dataAula)
      .maybeSingle()

    if (existing && (existing.justificativa_origem === 'coordenacao' || existing.justificativa_origem === 'secretaria')) {
      return {
        success: false,
        error: 'Justificada pela coordenação/secretaria. Procure a coordenação para ajustar.',
        bloqueados: [{ tipo: 'aula' as const, horario_id: horarioId, data: dataAula, aluno_id: alunoId }],
      }
    }

    if (status === 'FJ') {
      if (existing) {
        const manter = existing.status === 'FJ'
        const { error } = await supabase
          .from('academico_frequencias_aula')
          .update({
            status: 'FJ',
            snapshot_anterior: manter ? existing.snapshot_anterior : { status: existing.status },
            updated_by: pessoaId,
            ...(manter
              ? {}
              : {
                  justificativa_id: null,
                  justificativa_observacao: null,
                  justificativa_origem: null,
                  justificativa_abonada: null,
                  justificativa_periodo_id: null,
                }),
          })
          .eq('id', existing.id)
        if (error) return { success: false, error: error.message }
      } else {
        const { error } = await supabase
          .from('academico_frequencias_aula')
          .insert({
            school_id: schoolId,
            turma_id: turmaId,
            horario_id: horarioId,
            aluno_id: alunoId,
            disciplina_id: disciplinaId,
            data_aula: dataAula,
            status,
            snapshot_anterior: {},
            created_by: pessoaId,
            updated_by: pessoaId,
          })
        if (error) return { success: false, error: error.message }
      }
    } else if (status) {
      if (existing) {
        const { error } = await supabase
          .from('academico_frequencias_aula')
          .update({
            status,
            justificativa_id: null,
            justificativa_observacao: null,
            justificativa_origem: null,
            justificativa_abonada: null,
            justificativa_periodo_id: null,
            snapshot_anterior: null,
            updated_by: pessoaId,
          })
          .eq('id', existing.id)
        if (error) return { success: false, error: error.message }
      } else {
        const { error } = await supabase
          .from('academico_frequencias_aula')
          .insert({
            school_id: schoolId,
            turma_id: turmaId,
            horario_id: horarioId,
            aluno_id: alunoId,
            disciplina_id: disciplinaId,
            data_aula: dataAula,
            status,
            created_by: pessoaId,
            updated_by: pessoaId,
          })
        if (error) return { success: false, error: error.message }
      }
    } else if (existing) {
      const { error } = await supabase.from('academico_frequencias_aula').delete().eq('id', existing.id)
      if (error) return { success: false, error: error.message }
    }

    await registrarFrequenciaAgg(pessoaId, 'academico_frequencias_aula', turmaId, {
      turma_id: turmaId,
      periodo: dataAula,
      quantidade: 1,
    }, disciplinaId)

    return { success: true }
  } catch (e: any) {
    return { success: false, error: e?.message || 'Erro interno' }
  }
}

export async function registrarFrequenciaAulaLote(
  schoolId: string | null,
  turmaId: string,
  horarioId: string,
  alunoIds: string[],
  dataAula: string,
  status: 'P' | 'F' | 'FJ' | null,
  pessoaId: string | null
) {
  try {
    if (alunoIds.length === 0) return { success: true, quantidade: 0, bloqueados: [] }

    if (dataAula > new Date().toISOString().split('T')[0]) {
      return { success: false, error: 'Não é permitido registrar frequência em data futura', bloqueados: [] }
    }

    if (pessoaId) {
      const { validarPermissaoServer } = await import('./perfis')
      await validarPermissaoServer(pessoaId, 'gestao-pedagogica.diario-classe.frequencia', 'editar')
    }

    if (await verificarTurmaFechada(turmaId)) {
      return { success: false, error: 'A turma está fechada. Não é possível registrar frequência.', bloqueados: [] }
    }

    const resolvido = await resolverDisciplinaDoHorario(turmaId, horarioId)
    if ('error' in resolvido) {
      return { success: false, error: resolvido.error, bloqueados: [] }
    }

    const { data: existentes } = await supabase
      .from('academico_frequencias_aula')
      .select('id, aluno_id, status, justificativa_id, justificativa_observacao, justificativa_origem, justificativa_abonada, justificativa_periodo_id, snapshot_anterior')
      .eq('horario_id', horarioId)
      .in('aluno_id', alunoIds)
      .eq('data_aula', dataAula)

    const mapa = new Map((existentes || []).map(e => [e.aluno_id, e]))
    const bloqueados = (existentes || [])
      .filter(e => e.justificativa_origem === 'coordenacao' || e.justificativa_origem === 'secretaria')
      .map(e => ({ tipo: 'aula' as const, horario_id: horarioId, data: dataAula, aluno_id: e.aluno_id }))

    const permitidos = alunoIds.filter(id => !bloqueados.some(b => b.aluno_id === id))
    if (permitidos.length === 0) return { success: true, quantidade: 0, bloqueados }

    if (status === 'FJ') {
      const linhas = permitidos.map(alunoId => {
        const existente = mapa.get(alunoId)
        const base = {
          school_id: schoolId,
          turma_id: turmaId,
          horario_id: horarioId,
          aluno_id: alunoId,
          disciplina_id: resolvido.disciplinaId,
          data_aula: dataAula,
          status,
          created_by: pessoaId,
          updated_by: pessoaId,
        }
        if (existente && existente.status === 'FJ') {
          return {
            ...base,
            justificativa_id: existente.justificativa_id,
            justificativa_observacao: existente.justificativa_observacao,
            justificativa_origem: existente.justificativa_origem,
            justificativa_abonada: existente.justificativa_abonada,
            justificativa_periodo_id: existente.justificativa_periodo_id,
            snapshot_anterior: existente.snapshot_anterior,
          }
        }
        return {
          ...base,
          justificativa_id: null,
          justificativa_observacao: null,
          justificativa_origem: null,
          justificativa_abonada: null,
          justificativa_periodo_id: null,
          snapshot_anterior: existente ? { status: existente.status } : {},
        }
      })

      const { error } = await supabase
        .from('academico_frequencias_aula')
        .upsert(linhas, { onConflict: 'horario_id,aluno_id,data_aula' })

      if (error) return { success: false, error: error.message, bloqueados }

      await registrarFrequenciaAgg(pessoaId, 'academico_frequencias_aula', turmaId, {
        turma_id: turmaId,
        periodo: dataAula,
        quantidade: permitidos.length,
      }, resolvido.disciplinaId)
    } else if (status) {
      const linhas = permitidos.map(alunoId => ({
        school_id: schoolId,
        turma_id: turmaId,
        horario_id: horarioId,
        aluno_id: alunoId,
        disciplina_id: resolvido.disciplinaId,
        data_aula: dataAula,
        status,
        justificativa_id: null,
        justificativa_observacao: null,
        justificativa_origem: null,
        justificativa_abonada: null,
        justificativa_periodo_id: null,
        snapshot_anterior: null,
        created_by: pessoaId,
        updated_by: pessoaId,
      }))

      const { error } = await supabase
        .from('academico_frequencias_aula')
        .upsert(linhas, { onConflict: 'horario_id,aluno_id,data_aula' })

      if (error) return { success: false, error: error.message, bloqueados }

      await registrarFrequenciaAgg(pessoaId, 'academico_frequencias_aula', turmaId, {
        turma_id: turmaId,
        periodo: dataAula,
        quantidade: permitidos.length,
      }, resolvido.disciplinaId)
    } else {
      const { error } = await supabase
        .from('academico_frequencias_aula')
        .delete()
        .eq('horario_id', horarioId)
        .in('aluno_id', permitidos)
        .eq('data_aula', dataAula)

      if (error) return { success: false, error: error.message, bloqueados }

      await registrarFrequenciaAgg(pessoaId, 'academico_frequencias_aula', turmaId, {
        turma_id: turmaId,
        periodo: dataAula,
        quantidade: permitidos.length,
      })
    }

    return { success: true, quantidade: permitidos.length, bloqueados }
  } catch (e: any) {
    return { success: false, error: e?.message || 'Erro interno', bloqueados: [] }
  }
}

export async function listarFrequenciasAula(
  turmaId: string,
  matrizDisciplinaId: string,
  ano: number,
  mes: number,
  pessoaId?: string | null
): Promise<FrequenciaAula[]> {
  await validarPermRead('gestao-pedagogica.diario-classe.frequencia', pessoaId)

  const primeiroDia = `${ano}-${String(mes).padStart(2, '0')}-01`
  const dataFim = new Date(ano, mes, 0)
  const ultimoDia = `${ano}-${String(mes).padStart(2, '0')}-${String(dataFim.getDate()).padStart(2, '0')}`

  const { data, error } = await supabase
    .from('academico_frequencias_aula')
    .select(`id, horario_id, aluno_id, data_aula, status, ${COLUNAS_JUSTIFICATIVA}`)
    .eq('turma_id', turmaId)
    .eq('disciplina_id', matrizDisciplinaId)
    .gte('data_aula', primeiroDia)
    .lte('data_aula', ultimoDia)

  if (error) throw error
  return (data || []).map((row) => ({
    id: row.id,
    horario_id: row.horario_id,
    aluno_id: row.aluno_id,
    data_aula: row.data_aula,
    status: row.status as 'P' | 'F' | 'FJ' | null,
    ...mapearJustificativa(row as unknown as Record<string, unknown>),
  })) as FrequenciaAula[]
}

export type EstatisticasFrequencia = {
  totalDiasLetivos: number
  diasDisciplina?: number
  diasRegistrados: number
  totalAulas?: number
  aulasRegistradas?: number
  diasPendentes: number
  aulasPendentes?: number
}

export type FrequenciaAluno = {
  aluno_id: string
  frequencia: number
}

export async function getFrequenciasAlunosTurma(
  turmaId: string,
  criterio: string,
  pessoaId?: string | null
): Promise<FrequenciaAluno[]> {
  await validarPermRead('gestao-pedagogica.diario-classe', pessoaId)

  const criterioNormalizado: 'por_dia' | 'por_aula' = criterio === 'por_aula' ? 'por_aula' : 'por_dia'

  const { data: matriculas, error: erroMatriculas } = await supabase
    .from('academico_matriculas')
    .select('aluno_id, data_matricula, data_saida, situacao')
    .eq('turma_id', turmaId)

  if (erroMatriculas) throw new Error(erroMatriculas.message)

  type MatriculaJanela = {
    aluno_id: string
    data_matricula: string | null
    data_saida: string | null
    situacao: string | null
  }

  const escolhidas = new Map<string, MatriculaJanela>()
  for (const matricula of (matriculas || []) as unknown as MatriculaJanela[]) {
    const atual = escolhidas.get(matricula.aluno_id)
    if (!atual) {
      escolhidas.set(matricula.aluno_id, matricula)
      continue
    }

    const novaAtiva = matricula.situacao === 'Ativo'
    const atualAtiva = atual.situacao === 'Ativo'
    if (novaAtiva && !atualAtiva) {
      escolhidas.set(matricula.aluno_id, matricula)
    } else if (novaAtiva === atualAtiva) {
      const novaData = String(matricula.data_matricula || '')
      const atualData = String(atual.data_matricula || '')
      if (novaData > atualData) escolhidas.set(matricula.aluno_id, matricula)
    }
  }

  const janelaPorAluno = new Map<string, { inicio: string | null; fim: string | null }>()
  for (const [alunoId, matricula] of escolhidas) {
    janelaPorAluno.set(alunoId, {
      inicio: matricula.data_matricula ?? null,
      fim: matricula.data_saida ?? null,
    })
  }

  const horariosAtivos = new Set<string>()
  if (criterioNormalizado === 'por_aula') {
    const { data: quadros, error } = await supabase
      .from('quadro_aulas')
      .select('id')
      .eq('turma_id', turmaId)
      .eq('ativo', true)

    if (error) throw new Error(error.message)

    const mapa = await carregarHorariosAtivosPorQuadro(
      (quadros || []).map((quadro) => String(quadro.id))
    )
    for (const ids of mapa.values()) {
      for (const id of ids) horariosAtivos.add(id)
    }
  }

  const tabela =
    criterioNormalizado === 'por_aula'
      ? 'academico_frequencias_aula'
      : 'academico_frequencias_dia'
  const colunas =
    criterioNormalizado === 'por_aula'
      ? 'id, aluno_id, horario_id, data_aula, status, justificativa_abonada'
      : 'id, aluno_id, dia_letivo, status, justificativa_abonada'

  type RegistroTurma = {
    aluno_id: string
    status: string | null
    justificativa_abonada?: boolean | null
    horario_id?: string | null
    data_aula?: string | null
    dia_letivo?: string | null
  }

  const registros: RegistroTurma[] = []
  let from = 0

  for (;;) {
    const { data, error } = await supabase
      .from(tabela)
      .select(colunas)
      .eq('turma_id', turmaId)
      .order('id')
      .range(from, from + 999)

    if (error) throw new Error(error.message)

    const lote = (data || []) as unknown as RegistroTurma[]
    registros.push(...lote)
    if (lote.length < 1000) break
    from += 1000
  }

  const porAluno = new Map<string, RegistroTurma[]>()
  for (const registro of registros) {
    const lista = porAluno.get(registro.aluno_id) || []
    lista.push(registro)
    porAluno.set(registro.aluno_id, lista)
  }

  const resultado: FrequenciaAluno[] = []
  for (const [alunoId, lista] of porAluno) {
    const janela = janelaPorAluno.get(alunoId) || { inicio: null, fim: null }
    const acumulado = acumularRegistrosFrequencia(
      lista,
      criterioNormalizado,
      horariosAtivos,
      janela
    )

    if (acumulado.total === 0) continue
    resultado.push({
      aluno_id: alunoId,
      frequencia: Math.round((acumulado.presencas / acumulado.total) * 100),
    })
  }

  return resultado
}

export async function getEstatisticasFrequencia(
  turmaId: string,
  disciplinaId?: string,
  pessoaId?: string | null
): Promise<EstatisticasFrequencia> {
  await validarPermRead('gestao-pedagogica.diario-classe.frequencia', pessoaId)

  const quadro = await supabase
    .from('quadro_aulas')
    .select('id, data_inicial, data_final, school_id')
    .eq('turma_id', turmaId)
    .eq('ativo', true)
    .maybeSingle()
    .then(r => r.data)

  if (!quadro) {
    return { totalDiasLetivos: 0, diasRegistrados: 0, diasPendentes: 0 }
  }

  const dataInicial = new Date(quadro.data_inicial)
  const dataFinal = new Date(quadro.data_final)
  const dataInicialIso = String(quadro.data_inicial).slice(0, 10)
  const dataFinalIso = String(quadro.data_final).slice(0, 10)

  let queryHorarios = supabase
    .from('quadro_aulas_horarios')
    .select('id, dia_semana, horario_inicial, horario_final')
    .eq('quadro_aula_id', quadro.id)
    .eq('ativo', true)

  if (disciplinaId) {
    queryHorarios = queryHorarios.eq('disciplina_id', disciplinaId)
  }

  const horarios = await queryHorarios.then(r => r.data || [])

  const eventos = await supabase
    .from('academico_calendarios')
    .select('id')
    .eq('school_id', quadro.school_id)
    .then(async r => {
      if (!r.data?.length) return []
      return supabase
        .from('academico_calendario_eventos')
        .select('data_inicio, data_termino, tipo')
        .in('calendario_id', r.data.map(c => c.id))
        .then(r2 => r2.data || [])
    })

  const sabadosLetivos = await carregarSabadosLetivosDaTurma(turmaId)
  const extras = await carregarExtrasDoPeriodo(quadro.id, dataInicialIso, dataFinalIso)
  const extrasDaDisciplina = disciplinaId
    ? extras.aulas.filter(a => a.disciplina_id === disciplinaId)
    : []

  const diasLetivosSet = new Set<string>()
  const diasDisciplinaSet = new Set<string>()
  const aulasEsperadas: string[] = []
  const diasSemanaSet = new Set(horarios.map(h => h.dia_semana))
  const eventosDia: EventoDia[] = (eventos || []).map(evento => ({
    tipo: evento.tipo as EventoDia['tipo'],
    data_inicio: evento.data_inicio || '',
    data_termino: evento.data_termino || '',
  }))

  for (let d = new Date(dataInicial); d <= dataFinal; d.setDate(d.getDate() + 1)) {
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    const dataStr = `${y}-${m}-${day}`
    const diaSemana = d.getDay()

    if (diaSemana === 0) continue

    const tipo = classificarDia(eventosDia, dataStr)
    if (tipo === 'nao_letivo') continue

    if (diaSemana === 6) {
      if (tipo !== 'letivo') continue
      if (sabadosLetivos && !sabadosLetivos.has(dataStr)) continue
      if (extras.datasComExtras.has(dataStr)) continue
    }

    diasLetivosSet.add(dataStr)

    if (diasSemanaSet.has(diaSemana)) {
      diasDisciplinaSet.add(dataStr)
      horarios.filter(h => h.dia_semana === diaSemana).forEach(h => {
        aulasEsperadas.push(`${h.id}_${dataStr}`)
      })
    }
  }

  if (disciplinaId) {
    for (const extra of extrasDaDisciplina) {
      diasDisciplinaSet.add(extra.data_aula)
      aulasEsperadas.push(`${extra.id}_${extra.data_aula}`)
    }
  }

  const totalDiasLetivos = diasLetivosSet.size
  const diasDisciplina = disciplinaId ? diasDisciplinaSet.size : totalDiasLetivos
  const totalAulas = disciplinaId ? aulasEsperadas.length : 0
  const aulasEsperadasSet = new Set(aulasEsperadas)

  let diasRegistrados = 0
  let aulasRegistradas = 0

  if (disciplinaId) {
    const { data: registros } = await supabase
      .from('academico_frequencias_aula')
      .select('horario_id, data_aula')
      .eq('turma_id', turmaId)
      .eq('disciplina_id', disciplinaId)
      .not('status', 'is', null)

    const ativosMap = await carregarHorariosAtivosPorQuadro([String(quadro.id)])
    const ativos = ativosMap.get(String(quadro.id)) || new Set<string>()

    const diasSet = new Set<string>()
    const aulasSet = new Set<string>()
    ;(registros || []).forEach(r => {
      if (!r.horario_id) return
      const chave = `${r.horario_id}_${r.data_aula}`
      if (!ativos.has(String(r.horario_id)) || !aulasEsperadasSet.has(chave)) return
      diasSet.add(r.data_aula)
      aulasSet.add(chave)
    })
    diasRegistrados = diasSet.size
    aulasRegistradas = aulasSet.size
  } else {
    const { data: registros } = await supabase
      .from('academico_frequencias_dia')
      .select('dia_letivo')
      .eq('turma_id', turmaId)
      .not('status', 'is', null)

    const diasSet = new Set<string>()
    for (const r of registros || []) {
      if (diasLetivosSet.has(r.dia_letivo)) diasSet.add(r.dia_letivo)
    }
    diasRegistrados = diasSet.size
  }

  const result: EstatisticasFrequencia = {
    totalDiasLetivos,
    diasRegistrados,
    diasPendentes: (disciplinaId ? diasDisciplina : totalDiasLetivos) - diasRegistrados,
  }

  if (disciplinaId) {
    result.diasDisciplina = diasDisciplina
    result.totalAulas = totalAulas
    result.aulasRegistradas = aulasRegistradas
    result.aulasPendentes = totalAulas - aulasRegistradas
  }

  return result
}
