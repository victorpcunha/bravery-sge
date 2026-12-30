'use server'

import { exigirSessaoInterna } from '@/lib/sessoes/sessao-interna'

import { revalidatePath } from 'next/cache'
import { getSupabaseAdmin } from '@/lib/auth'
import { getPermissoesPorPessoa } from '@/lib/actions/perfis'
import { carregarHorariosAtivosPorQuadro } from '@/lib/actions/quadro-aulas-consulta'
import {
  acumularRegistrosFrequencia,
  type RegistroFrequencia,
} from '@/lib/frequencia-calculo'
import {
  DASHBOARD_VISUALIZATION_IDS,
  DASHBOARD_VISUALIZATIONS,
} from '@/lib/dashboard-config'

const supabase = getSupabaseAdmin()

export type DashboardAniversariante = {
  alunoId: string
  nome: string
  data: string
  turma: string
}

export type DashboardData = {
  alunos: number
  matriculas: number
  docentes: number
  turmas: number
  anoLetivo: { id: string; descricao: string } | null
  preferencias: Record<string, boolean>

  alunosPorEtapa: { etapa: string; quantidade: number }[]
  alunosPorTipoTurma: { tipo: string; quantidade: number }[]
  alunosPorDeficiencia: { nome: string; quantidade: number }[]
  alunosPorTranstorno: { nome: string; quantidade: number }[]
  alunosPorTurno: { turno: string; quantidade: number }[]

  aniversariantes: DashboardAniversariante[]
  ocupacao: { capacidadeTotal: number; matriculasAtivas: number }
  ocupacaoPorTurma: { turma: string; capacidade: number; matriculas: number }[]
  riscoEvasao: {
    turma: string
    totalAlunos: number
    alunosBaixaFrequencia: number
    percentualMedioFaltas: number
  }[]
  turmasSemProfessor: { turma: string; disciplinas: string[] }[]
}

export type DashboardPreferenciaInput = {
  visualizacaoId: string
  ativo: boolean
}

type PermissoesPorRecurso = Awaited<ReturnType<typeof getPermissoesPorPessoa>>

type PermissaoContexto = {
  superadmin: boolean
  setup: boolean
  permissoes: PermissoesPorRecurso
}

type MatriculaRisco = {
  aluno_id: string
  turma_id: string
  data_matricula: string | null
  data_saida: string | null
}

type FrequenciaDia = {
  turma_id: string
  aluno_id: string
  status: string | null
  justificativa_abonada?: boolean | null
  dia_letivo: string | null
}

type FrequenciaAula = {
  turma_id: string
  aluno_id: string
  status: string | null
  justificativa_abonada?: boolean | null
  horario_id: string | null
  data_aula: string | null
}

function dadosVazios(): DashboardData {
  return {
    alunos: 0,
    matriculas: 0,
    docentes: 0,
    turmas: 0,
    anoLetivo: null,
    preferencias: {},
    alunosPorEtapa: [],
    alunosPorTipoTurma: [],
    alunosPorDeficiencia: [],
    alunosPorTranstorno: [],
    alunosPorTurno: [],
    aniversariantes: [],
    ocupacao: { capacidadeTotal: 0, matriculasAtivas: 0 },
    ocupacaoPorTurma: [],
    riscoEvasao: [],
    turmasSemProfessor: [],
  }
}

async function resolverPermissoesDashboard(pessoaId: string | null): Promise<PermissaoContexto> {
  if (!pessoaId) {
    return { superadmin: false, setup: true, permissoes: {} }
  }

  const { data: pessoa } = await supabase
    .from('people')
    .select('is_super_admin')
    .eq('id', pessoaId)
    .maybeSingle()

  if (pessoa?.is_super_admin) {
    return { superadmin: true, setup: false, permissoes: {} }
  }

  try {
    const permissoes = await getPermissoesPorPessoa(pessoaId)
    return { superadmin: false, setup: false, permissoes }
  } catch {
    return { superadmin: false, setup: false, permissoes: {} }
  }
}

function podeVisualizar(contexto: PermissaoContexto, recurso: string): boolean {
  if (contexto.superadmin || contexto.setup) return true
  return contexto.permissoes[recurso]?.visualizar === true
}

async function buscarKpis(
  schoolId: string,
  anoLetivoId: string,
  canMatriculas: boolean,
  canTurmas: boolean
) {
  if (!canMatriculas && !canTurmas) {
    return { alunos: 0, matriculas: 0, docentes: 0, turmas: 0 }
  }

  const { data, error } = await supabase.rpc('dashboard_kpis', {
    p_school_id: schoolId,
    p_ano_letivo_id: anoLetivoId,
  })
  if (error) throw error

  const row = (Array.isArray(data) ? data[0] : data) as
    | {
        alunos?: number | string | null
        matriculas?: number | string | null
        docentes?: number | string | null
        turmas?: number | string | null
      }
    | null

  return {
    alunos: canMatriculas ? Number(row?.alunos || 0) : 0,
    matriculas: canMatriculas ? Number(row?.matriculas || 0) : 0,
    docentes: canTurmas ? Number(row?.docentes || 0) : 0,
    turmas: canTurmas ? Number(row?.turmas || 0) : 0,
  }
}

async function buscarAlunosPorEtapa(schoolId: string, anoLetivoId: string) {
  const { data, error } = await supabase.rpc('dashboard_alunos_por_etapa', {
    p_school_id: schoolId,
    p_ano_letivo_id: anoLetivoId,
  })
  if (error) throw error

  return ((data || []) as Array<{ etapa?: string | null; quantidade?: number | string | null }>).map(
    (row) => ({
      etapa: String(row.etapa || 'Sem etapa'),
      quantidade: Number(row.quantidade || 0),
    })
  )
}

async function buscarAniversariantes(
  schoolId: string,
  anoLetivoId: string
): Promise<DashboardAniversariante[]> {
  const mes = new Date().getMonth() + 1
  const { data, error } = await supabase.rpc('dashboard_aniversariantes', {
    p_school_id: schoolId,
    p_ano_letivo_id: anoLetivoId,
    p_mes: mes,
  })
  if (error) throw error

  return ((data || []) as Array<{
    aluno_id?: string | null
    nome?: string | null
    data_nascimento?: string | null
    turma?: string | null
  }>).map((row) => ({
    alunoId: String(row.aluno_id || ''),
    nome: String(row.nome || ''),
    data: String(row.data_nascimento || ''),
    turma: String(row.turma || ''),
  }))
}

async function buscarOcupacao(schoolId: string, anoLetivoId: string) {
  const { data, error } = await supabase.rpc('dashboard_ocupacao_por_turma', {
    p_school_id: schoolId,
    p_ano_letivo_id: anoLetivoId,
  })
  if (error) throw error

  const ocupacaoPorTurma = ((data || []) as Array<{
    turma?: string | null
    capacidade?: number | string | null
    matriculas?: number | string | null
  }>).map((row) => ({
    turma: String(row.turma || ''),
    capacidade: Number(row.capacidade || 0),
    matriculas: Number(row.matriculas || 0),
  }))

  return {
    ocupacaoPorTurma,
    ocupacao: {
      capacidadeTotal: ocupacaoPorTurma.reduce((soma, row) => soma + row.capacidade, 0),
      matriculasAtivas: ocupacaoPorTurma.reduce((soma, row) => soma + row.matriculas, 0),
    },
  }
}

async function buscarAlunosPorTipo(schoolId: string, anoLetivoId: string) {
  const { data } = await supabase
    .from('academico_matriculas')
    .select('aluno_id, turmas!inner(tipos_turma)')
    .eq('school_id', schoolId)
    .eq('ano_letivo_id', anoLetivoId)
    .eq('ativo', true)
    .eq('situacao', 'Ativo')

  if (!data) return [] as { tipo: string; quantidade: number }[]

  const mapa = new Map<string, Set<string>>()
  for (const row of data as Array<{ aluno_id?: string; turmas?: { tipos_turma?: unknown } }>) {
    const tiposTurma = row.turmas?.tipos_turma
    const alunoId = row.aluno_id
    if (!alunoId) continue
    const tipos: string[] = Array.isArray(tiposTurma) ? tiposTurma : []
    for (const tipo of tipos) {
      if (!mapa.has(tipo)) mapa.set(tipo, new Set())
      mapa.get(tipo)!.add(alunoId)
    }
    if (tipos.length === 0) {
      const semTipo = 'Não definido'
      if (!mapa.has(semTipo)) mapa.set(semTipo, new Set())
      mapa.get(semTipo)!.add(alunoId)
    }
  }

  return Array.from(mapa.entries())
    .map(([tipo, alunos]) => ({ tipo, quantidade: alunos.size }))
    .sort((a, b) => b.quantidade - a.quantidade)
}

async function buscarAlunosPorDeficiencia(schoolId: string, anoLetivoId: string) {
  const { data } = await supabase
    .from('academico_matriculas')
    .select(
      'aluno_id, people!inner(cegueira, baixa_visao, visao_monocular, surdez, deficiencia_auditiva, surdocegueira, deficiencia_fisica, deficiencia_intelectual, deficiencia_multipla, tea, altas_habilidades)'
    )
    .eq('school_id', schoolId)
    .eq('ano_letivo_id', anoLetivoId)
    .eq('ativo', true)
    .eq('situacao', 'Ativo')

  if (!data) return [] as { nome: string; quantidade: number }[]

  const deficiencias = [
    { col: 'cegueira', nome: 'Cegueira' },
    { col: 'baixa_visao', nome: 'Baixa Visão' },
    { col: 'visao_monocular', nome: 'Visão Monocular' },
    { col: 'surdez', nome: 'Surdez' },
    { col: 'deficiencia_auditiva', nome: 'Deficiência Auditiva' },
    { col: 'surdocegueira', nome: 'Surdocegueira' },
    { col: 'deficiencia_fisica', nome: 'Deficiência Física' },
    { col: 'deficiencia_intelectual', nome: 'Deficiência Intelectual' },
    { col: 'deficiencia_multipla', nome: 'Deficiência Múltipla' },
    { col: 'tea', nome: 'TEA (Autismo)' },
    { col: 'altas_habilidades', nome: 'Altas Habilidades' },
  ]

  return deficiencias
    .map((deficiencia) => {
      const alunos = new Set(
        (data as unknown as Array<{ aluno_id?: string; people?: Record<string, unknown> }>)
          .filter((row) => row.people?.[deficiencia.col] === true)
          .map((row) => row.aluno_id)
          .filter(Boolean)
      )
      return { nome: deficiencia.nome, quantidade: alunos.size }
    })
    .filter((row) => row.quantidade > 0)
    .sort((a, b) => b.quantidade - a.quantidade)
}

async function buscarAlunosPorTranstorno(schoolId: string, anoLetivoId: string) {
  const { data } = await supabase
    .from('academico_matriculas')
    .select(
      'aluno_id, people!inner(transtorno_aprendizagem, dislexia, tdah, discalculia, disgrafia, dislalia, tpac)'
    )
    .eq('school_id', schoolId)
    .eq('ano_letivo_id', anoLetivoId)
    .eq('ativo', true)
    .eq('situacao', 'Ativo')

  if (!data) return [] as { nome: string; quantidade: number }[]

  const transtornos = [
    { col: 'transtorno_aprendizagem', nome: 'Transtorno de Aprendizagem' },
    { col: 'dislexia', nome: 'Dislexia' },
    { col: 'tdah', nome: 'TDAH' },
    { col: 'discalculia', nome: 'Discalculia' },
    { col: 'disgrafia', nome: 'Disgrafia' },
    { col: 'dislalia', nome: 'Dislalia' },
    { col: 'tpac', nome: 'TPAC' },
  ]

  return transtornos
    .map((transtorno) => {
      const alunos = new Set(
        (data as unknown as Array<{ aluno_id?: string; people?: Record<string, unknown> }>)
          .filter((row) => row.people?.[transtorno.col] === true)
          .map((row) => row.aluno_id)
          .filter(Boolean)
      )
      return { nome: transtorno.nome, quantidade: alunos.size }
    })
    .filter((row) => row.quantidade > 0)
    .sort((a, b) => b.quantidade - a.quantidade)
}

async function buscarAlunosPorTurno(schoolId: string, anoLetivoId: string) {
  const { data } = await supabase
    .from('academico_matriculas')
    .select('aluno_id, turmas!inner(turnos)')
    .eq('school_id', schoolId)
    .eq('ano_letivo_id', anoLetivoId)
    .eq('ativo', true)
    .eq('situacao', 'Ativo')

  if (!data) return [] as { turno: string; quantidade: number }[]

  const mapa = new Map<string, Set<string>>()
  for (const row of data as Array<{ aluno_id?: string; turmas?: { turnos?: unknown } }>) {
    const turnos = row.turmas?.turnos
    const alunoId = row.aluno_id
    if (!alunoId) continue
    const turnosArr: { turno?: string }[] = Array.isArray(turnos) ? turnos : []
    for (const turno of turnosArr) {
      const turnoNome = turno.turno || 'Não definido'
      if (!mapa.has(turnoNome)) mapa.set(turnoNome, new Set())
      mapa.get(turnoNome)!.add(alunoId)
    }
    if (turnosArr.length === 0) {
      const semTurno = 'Não definido'
      if (!mapa.has(semTurno)) mapa.set(semTurno, new Set())
      mapa.get(semTurno)!.add(alunoId)
    }
  }

  return Array.from(mapa.entries())
    .map(([turno, alunos]) => ({ turno, quantidade: alunos.size }))
    .sort((a, b) => b.quantidade - a.quantidade)
}

async function buscarTurmasSemProfessor(schoolId: string, anoLetivoId: string) {
  const query = supabase
    .from('turmas_disciplinas')
    .select(
      'turma_id, matriz_disciplina_id, turmas!inner(nome), academico_matriz_disciplinas!inner(disciplina_id, academico_disciplinas!inner(nome))'
    )
    .eq('turmas.school_id', schoolId)
    .eq('turmas.ano_letivo_id', anoLetivoId)
    .eq('turmas.ativo', true)

  const { data: disciplinasData } = await query
  if (!disciplinasData || disciplinasData.length === 0) {
    return [] as { turma: string; disciplinas: string[] }[]
  }

  const turmaIds = [...new Set(disciplinasData.map((d) => d.turma_id as string))]
  const { data: profissionaisData } = await supabase
    .from('turmas_profissionais')
    .select('turma_id, disciplinas_ids')
    .in('turma_id', turmaIds)
    .eq('ativo', true)

  const profPorTurma = new Map<string, Set<string>>()
  for (const profissional of profissionaisData || []) {
    if (!profPorTurma.has(profissional.turma_id)) profPorTurma.set(profissional.turma_id, new Set())
    for (const disciplinaId of (profissional.disciplinas_ids || []) as string[]) {
      profPorTurma.get(profissional.turma_id)!.add(disciplinaId)
    }
  }

  const mapa = new Map<string, string[]>()
  for (const disciplina of disciplinasData as Array<{
    turma_id: string
    matriz_disciplina_id: string
    turmas?: { nome?: string | null } | null
    academico_matriz_disciplinas?: {
      academico_disciplinas?: { nome?: string | null } | null
    } | null
  }>) {
    const turmaNome = disciplina.turmas?.nome || 'Turma desconhecida'
    const disciplinaNome =
      disciplina.academico_matriz_disciplinas?.academico_disciplinas?.nome || 'Disciplina desconhecida'
    const temProf = profPorTurma.get(disciplina.turma_id)?.has(disciplina.matriz_disciplina_id)
    if (!temProf) {
      if (!mapa.has(turmaNome)) mapa.set(turmaNome, [])
      mapa.get(turmaNome)!.push(disciplinaNome)
    }
  }

  return Array.from(mapa.entries())
    .map(([turma, disciplinas]) => ({ turma, disciplinas }))
    .sort((a, b) => a.turma.localeCompare(b.turma))
}

async function getRiscoEvasao(
  schoolId: string,
  anoLetivoId: string
): Promise<DashboardData['riscoEvasao']> {
  const { data: turmasData } = await supabase
    .from('turmas')
    .select('id, nome, etapa_ensino_id')
    .eq('school_id', schoolId)
    .eq('ano_letivo_id', anoLetivoId)
    .eq('ativo', true)

  const turmas = (turmasData || []) as Array<{
    id: string
    nome: string
    etapa_ensino_id: string | null
  }>
  if (turmas.length === 0) return []

  const etapaIds = [...new Set(turmas.map((t) => t.etapa_ensino_id).filter(Boolean))] as string[]
  const criterioPorEtapa = new Map<string, 'por_dia' | 'por_aula'>()

  if (etapaIds.length > 0) {
    const { data: matrizes } = await supabase
      .from('academico_matrizes_curriculares')
      .select('etapa_ensino_id, metodo_avaliacao_id')
      .eq('school_id', schoolId)
      .eq('ano_letivo_id', anoLetivoId)
      .in('etapa_ensino_id', etapaIds)

    const metodoIds = [
      ...new Set((matrizes || []).map((m) => m.metodo_avaliacao_id).filter(Boolean)),
    ] as string[]

    const criterioPorMetodo = new Map<string, 'por_dia' | 'por_aula'>()
    if (metodoIds.length > 0) {
      const { data: metodos } = await supabase
        .from('academico_metodos_avaliacao')
        .select('id, criterio_frequencia')
        .in('id', metodoIds)

      for (const metodo of metodos || []) {
        criterioPorMetodo.set(
          String(metodo.id),
          metodo.criterio_frequencia === 'por_aula' ? 'por_aula' : 'por_dia'
        )
      }
    }

    for (const matriz of matrizes || []) {
      if (!matriz.etapa_ensino_id || !matriz.metodo_avaliacao_id) continue
      const criterio = criterioPorMetodo.get(String(matriz.metodo_avaliacao_id)) || 'por_dia'
      if (!criterioPorEtapa.has(String(matriz.etapa_ensino_id))) {
        criterioPorEtapa.set(String(matriz.etapa_ensino_id), criterio)
      }
    }
  }

  const criterioPorTurma = new Map<string, 'por_dia' | 'por_aula'>()
  for (const turma of turmas) {
    criterioPorTurma.set(
      turma.id,
      turma.etapa_ensino_id ? criterioPorEtapa.get(turma.etapa_ensino_id) || 'por_dia' : 'por_dia'
    )
  }

  const turmaIds = turmas.map((t) => t.id)
  const { data: matriculasData } = await supabase
    .from('academico_matriculas')
    .select('aluno_id, turma_id, data_matricula, data_saida')
    .in('turma_id', turmaIds)
    .eq('ativo', true)
    .eq('situacao', 'Ativo')

  const matriculas = (matriculasData || []) as MatriculaRisco[]
  if (matriculas.length === 0) return []

  const matriculasPorTurma = new Map<string, MatriculaRisco[]>()
  for (const matricula of matriculas) {
    const lista = matriculasPorTurma.get(matricula.turma_id) || []
    lista.push(matricula)
    matriculasPorTurma.set(matricula.turma_id, lista)
  }

  const turmasPorDia = turmas.filter((t) => criterioPorTurma.get(t.id) === 'por_dia').map((t) => t.id)
  const turmasPorAula = turmas
    .filter((t) => criterioPorTurma.get(t.id) === 'por_aula')
    .map((t) => t.id)

  const frequenciasDia = new Map<string, FrequenciaDia[]>()
  if (turmasPorDia.length > 0) {
    const { data } = await supabase
      .from('academico_frequencias_dia')
      .select('turma_id, aluno_id, status, dia_letivo, justificativa_abonada')
      .eq('school_id', schoolId)
      .in('turma_id', turmasPorDia)

    for (const row of (data || []) as FrequenciaDia[]) {
      const chave = `${row.turma_id}|${row.aluno_id}`
      const lista = frequenciasDia.get(chave) || []
      lista.push(row)
      frequenciasDia.set(chave, lista)
    }
  }

  const frequenciasAula = new Map<string, FrequenciaAula[]>()
  const horariosAtivos = new Set<string>()
  if (turmasPorAula.length > 0) {
    const { data: quadros } = await supabase
      .from('quadro_aulas')
      .select('id')
      .in('turma_id', turmasPorAula)
      .eq('ativo', true)

    const quadroIds = (quadros || []).map((quadro) => String(quadro.id))
    const horariosPorQuadro = await carregarHorariosAtivosPorQuadro(quadroIds)
    for (const horarios of horariosPorQuadro.values()) {
      for (const horarioId of horarios) horariosAtivos.add(horarioId)
    }

    if (quadroIds.length > 0) {
      const { data } = await supabase
        .from('academico_frequencias_aula')
        .select('turma_id, aluno_id, status, horario_id, data_aula, justificativa_abonada')
        .eq('school_id', schoolId)
        .in('turma_id', turmasPorAula)

      for (const row of (data || []) as FrequenciaAula[]) {
        if (!row.horario_id || !horariosAtivos.has(row.horario_id)) continue
        const chave = `${row.turma_id}|${row.aluno_id}`
        const lista = frequenciasAula.get(chave) || []
        lista.push(row)
        frequenciasAula.set(chave, lista)
      }
    }
  }

  const resultado: DashboardData['riscoEvasao'] = []

  for (const turma of turmas) {
    const matriculasTurma = matriculasPorTurma.get(turma.id) || []
    if (matriculasTurma.length === 0) continue

    const criterio = criterioPorTurma.get(turma.id) || 'por_dia'
    let alunosBaixaFrequencia = 0
    let somaTaxa = 0
    let totalComFrequencia = 0

    for (const matricula of matriculasTurma) {
      const chave = `${turma.id}|${matricula.aluno_id}`
      const registros = criterio === 'por_aula' ? frequenciasAula.get(chave) || [] : frequenciasDia.get(chave) || []

      const dentroDaMatricula = registros.filter((registro) => {
        const data = criterio === 'por_aula'
          ? (registro as FrequenciaAula).data_aula
          : (registro as FrequenciaDia).dia_letivo
        if (!data) return false
        if (matricula.data_matricula && data < matricula.data_matricula) return false
        if (matricula.data_saida && data > matricula.data_saida) return false
        return true
      })

      if (dentroDaMatricula.length === 0) continue

      const acumulado = acumularRegistrosFrequencia(
        dentroDaMatricula as RegistroFrequencia[],
        criterio,
        criterio === 'por_aula' ? horariosAtivos : new Set()
      )

      if (acumulado.total === 0) continue

      const taxaFalta = acumulado.faltas / acumulado.total
      if (taxaFalta > 0.25) alunosBaixaFrequencia += 1
      somaTaxa += taxaFalta
      totalComFrequencia += 1
    }

    if (alunosBaixaFrequencia > 0) {
      resultado.push({
        turma: turma.nome,
        totalAlunos: matriculasTurma.length,
        alunosBaixaFrequencia,
        percentualMedioFaltas:
          totalComFrequencia > 0 ? Math.round((somaTaxa / totalComFrequencia) * 100) : 0,
      })
    }
  }

  return resultado
    .sort((a, b) => b.alunosBaixaFrequencia - a.alunosBaixaFrequencia)
    .slice(0, 10)
}

export type DashboardAba = 'visao-geral' | 'academico' | 'alertas' | 'financeiro'

async function buscarPreferenciasDashboard(
  pessoaId: string | null
): Promise<Record<string, boolean>> {
  if (!pessoaId) return {}
  const { data, error } = await supabase
    .from('dashboard_preferencias')
    .select('visualizacao_id, ativo')
    .eq('pessoa_id', pessoaId)
  if (error) return {}
  const preferencias: Record<string, boolean> = {}
  for (const row of (data || []) as Array<{ visualizacao_id: string; ativo: boolean }>) {
    preferencias[row.visualizacao_id] = row.ativo
  }
  return preferencias
}

export async function getDashboardData(
  schoolId: string | null,
  pessoaId: string | null,
  aba: DashboardAba = 'visao-geral'
): Promise<DashboardData> {
  await exigirSessaoInterna({ tocarPresenca: false })
  if (!schoolId) return dadosVazios()

  const [{ data: anos }, preferencias] = await Promise.all([
    supabase
      .from('academico_anos_letivos')
      .select('id, descricao')
      .eq('school_id', schoolId)
      .eq('status', 'ativo')
      .limit(1),
    buscarPreferenciasDashboard(pessoaId),
  ])

  const ano = (anos?.[0] as { id: string; descricao: string | null } | undefined) || null
  if (!ano) return { ...dadosVazios(), preferencias }

  // Aba Financeiro tem ação própria; aqui só devolvemos o ano letivo para o cabeçalho.
  if (aba === 'financeiro') {
    return {
      ...dadosVazios(),
      anoLetivo: { id: ano.id, descricao: String(ano.descricao || '') },
      preferencias,
    }
  }

  const contexto = await resolverPermissoesDashboard(pessoaId)
  const canMatriculas = podeVisualizar(contexto, 'gestao-academica.matriculas')
  const canTurmas = podeVisualizar(contexto, 'gestao-turmas.turmas')
  const canDiario = podeVisualizar(contexto, 'gestao-pedagogica.diario-classe')

  const vazioOcupacao = {
    ocupacaoPorTurma: [] as DashboardData['ocupacaoPorTurma'],
    ocupacao: { capacidadeTotal: 0, matriculasAtivas: 0 },
  }
  const semDados = Promise.resolve([])
  const semKpis = Promise.resolve({ alunos: 0, matriculas: 0, docentes: 0, turmas: 0 })

  const [
    kpis,
    alunosPorEtapa,
    aniversariantes,
    ocupacaoRes,
    alunosPorTipoTurma,
    alunosPorDeficiencia,
    alunosPorTranstorno,
    alunosPorTurno,
    riscoEvasao,
    turmasSemProfessor,
  ] = await Promise.all([
    aba === 'visao-geral' ? buscarKpis(schoolId, ano.id, canMatriculas, canTurmas) : semKpis,
    aba === 'academico' && canMatriculas ? buscarAlunosPorEtapa(schoolId, ano.id) : semDados,
    aba === 'visao-geral' && canMatriculas ? buscarAniversariantes(schoolId, ano.id) : semDados,
    aba === 'visao-geral' && canMatriculas && canTurmas
      ? buscarOcupacao(schoolId, ano.id)
      : Promise.resolve(vazioOcupacao),
    aba === 'academico' && canMatriculas && canTurmas
      ? buscarAlunosPorTipo(schoolId, ano.id)
      : semDados,
    aba === 'academico' && canMatriculas ? buscarAlunosPorDeficiencia(schoolId, ano.id) : semDados,
    aba === 'academico' && canMatriculas ? buscarAlunosPorTranstorno(schoolId, ano.id) : semDados,
    aba === 'academico' && canMatriculas && canTurmas
      ? buscarAlunosPorTurno(schoolId, ano.id)
      : semDados,
    aba === 'alertas' && canTurmas && canDiario ? getRiscoEvasao(schoolId, ano.id) : semDados,
    aba === 'alertas' && canTurmas ? buscarTurmasSemProfessor(schoolId, ano.id) : semDados,
  ])

  return {
    ...kpis,
    anoLetivo: { id: ano.id, descricao: String(ano.descricao || '') },
    preferencias,
    alunosPorEtapa,
    alunosPorTipoTurma,
    alunosPorDeficiencia,
    alunosPorTranstorno,
    alunosPorTurno,
    aniversariantes,
    ocupacao: ocupacaoRes.ocupacao,
    ocupacaoPorTurma: ocupacaoRes.ocupacaoPorTurma,
    riscoEvasao,
    turmasSemProfessor,
  }
}

/**
 * Carrega um conjunto de abas do Dashboard em UMA única Server Action.
 * As consultas internas rodam em paralelo; evita o enfileiramento de uma
 * Server Action por aba no cliente (o Next serializa chamadas de action).
 */
export async function getDashboardAbas(
  schoolId: string | null,
  pessoaId: string | null,
  abas: DashboardAba[]
): Promise<{
  dados: Partial<Record<DashboardAba, DashboardData>>
  erros: Partial<Record<DashboardAba, string>>
}> {
  await exigirSessaoInterna({ tocarPresenca: false })
  const unicas = Array.from(new Set(abas))
  const resultados = await Promise.allSettled(
    unicas.map(async (aba) => [aba, await getDashboardData(schoolId, pessoaId, aba)] as const)
  )
  const dados: Partial<Record<DashboardAba, DashboardData>> = {}
  const erros: Partial<Record<DashboardAba, string>> = {}
  resultados.forEach((resultado, indice) => {
    const aba = unicas[indice]
    if (resultado.status === 'fulfilled') {
      dados[aba] = resultado.value[1]
    } else {
      erros[aba] =
        resultado.reason instanceof Error
          ? resultado.reason.message
          : 'Erro ao carregar dados do dashboard'
    }
  })
  return { dados, erros }
}

export async function getDashboardPreferencias(
  pessoaId: string | null
): Promise<Record<string, boolean>> {
  await exigirSessaoInterna({ tocarPresenca: false })
  if (!pessoaId) return {}
  return buscarPreferenciasDashboard(pessoaId)
}

export async function salvarDashboardPreferencias(
  pessoaId: string | null,
  itens: DashboardPreferenciaInput[]
): Promise<{ ok: true }> {
  await exigirSessaoInterna({ tocarPresenca: false })
  if (!pessoaId) throw new Error('Usuário não identificado')

  const { data: pessoa } = await supabase
    .from('people')
    .select('id')
    .eq('id', pessoaId)
    .maybeSingle()
  if (!pessoa) throw new Error('Usuário não encontrado')

  if (!Array.isArray(itens) || itens.length > DASHBOARD_VISUALIZATIONS.length) {
    throw new Error('Preferências inválidas')
  }

  const vistos = new Set<string>()
  const registros: { pessoa_id: string; visualizacao_id: string; ativo: boolean }[] = []

  for (const item of itens) {
    if (!item || typeof item.visualizacaoId !== 'string') {
      throw new Error('Visualização inválida')
    }
    if (!DASHBOARD_VISUALIZATION_IDS.has(item.visualizacaoId)) {
      throw new Error('Visualização inválida')
    }
    if (typeof item.ativo !== 'boolean') {
      throw new Error('Preferência inválida')
    }
    if (vistos.has(item.visualizacaoId)) continue
    vistos.add(item.visualizacaoId)
    registros.push({
      pessoa_id: pessoaId,
      visualizacao_id: item.visualizacaoId,
      ativo: item.ativo,
    })
  }

  if (registros.length > 0) {
    const { error } = await supabase
      .from('dashboard_preferencias')
      .upsert(registros, { onConflict: 'pessoa_id,visualizacao_id' })
    if (error) throw error
  }

  revalidatePath('/')
  return { ok: true }
}
