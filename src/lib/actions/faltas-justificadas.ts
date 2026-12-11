'use server'

import { getSupabaseAdmin } from '@/lib/auth'
import { registrarAuditoriaAgregada } from '@/lib/auditoria'
import { carregarContextoCalendarioTurma } from '@/lib/calendario-turma'
import { listarDiasDoIntervalo } from '@/lib/calendario-utils'
import { chaveAula } from '@/lib/justificativas-regras'
import { carregarExtrasDoPeriodo } from './quadro-aulas-consulta'
import { verificarTurmaFechada } from './fechamento-turma'
import { pessoaUsaVinculoTurma, validarEscolaDaPessoa, validarPermissaoEstrita, validarPermissaoServer } from './perfis'

const supabase = getSupabaseAdmin()

const RECURSO = 'gestao-academica.faltas-justificadas'
const MODULO_AUDITORIA = 'Faltas Justificadas'

export type TurmaFaltas = {
  id: string
  nome: string
  etapa_nome: string
  criterio_frequencia: 'por_dia' | 'por_aula'
  turno: string | null
}

export type AlunoFaltas = {
  aluno_id: string
  matricula_id: string
  nome_completo: string
  numero_chamada: number | null
  data_matricula: string | null
  data_saida: string | null
}

export type PeriodoJustificativa = {
  id: string
  aluno_id: string
  justificativa_id: string
  justificativa_descricao: string
  justificativa_inativa: boolean
  observacao: string | null
  data_inicial: string
  data_final: string
  abonada: boolean
  origem: 'coordenacao' | 'secretaria'
  created_at: string
}

export type LinhaImpactoAula = {
  horario_id: string
  disciplina_id: string | null
  disciplina_nome: string
  data_aula: string
  numero_aula: number | null
  status_atual: 'P' | 'F' | 'FJ' | null
  justificada_atual: boolean
}

export type LinhaImpactoDia = {
  dia_letivo: string
  status_atual: 'P' | 'F' | 'FJ' | null
  justificada_atual: boolean
}

export type ImpactoPeriodo = {
  aulas: LinhaImpactoAula[]
  dias: LinhaImpactoDia[]
  restauracao: {
    aulas: { disciplina_nome: string; data_aula: string }[]
    dias: string[]
  }
  resumo: {
    totalAulas: number
    totalDias: number
    aulasComRegistro: number
    diasComRegistro: number
    restaurados: number
    incluidos: number
  }
}

export type PeriodoInput = {
  id?: string
  schoolId: string
  turmaId: string
  anoLetivoId: string
  alunoId: string
  justificativaId: string
  observacao?: string | null
  dataInicial: string
  dataFinal: string
}

type TurmaEscopo = {
  id: string
  school_id: string
  ano_letivo_id: string
  etapa_ensino_id: string | null
  nome: string
}

type MatriculaEscopo = {
  id: string
  data_matricula: string | null
  data_saida: string | null
}

function formatarDataBR(data: string): string {
  const [a, m, d] = data.split('-')
  return `${d}/${m}/${a}`
}

function traduzirErroPeriodo(mensagem: string): string {
  if (mensagem.includes('PERIODO_SOBREPOSTO')) {
    const intervalo = mensagem.split('PERIODO_SOBREPOSTO:')[1]?.trim()
    return `Período já justificado${intervalo ? ` de ${intervalo}` : ''}. Edite a justificativa existente.`
  }
  if (mensagem.includes('JUSTIFICATIVA_INVALIDA')) return 'Selecione uma justificativa ativa da escola'
  if (mensagem.includes('CONFLITO_JUSTIFICATIVA')) return 'Já existe justificativa da coordenação/secretaria em uma das aulas do período'
  if (mensagem.includes('ESCOPO_INVALIDO')) return 'Turma não encontrada'
  if (mensagem.includes('PERIODO_INVALIDO')) return 'Informe um período válido'
  return 'Não foi possível aplicar o período. Tente novamente.'
}

async function validarPermRead(pessoaId?: string | null) {
  if (pessoaId) await validarPermissaoServer(pessoaId, RECURSO, 'visualizar')
}

async function carregarTurmaEscopo(turmaId: string, schoolId: string): Promise<TurmaEscopo> {
  const { data, error } = await supabase
    .from('turmas')
    .select('id, school_id, ano_letivo_id, etapa_ensino_id, nome')
    .eq('id', turmaId)
    .maybeSingle()

  if (error) throw error
  if (!data || data.school_id !== schoolId) throw new Error('Turma não encontrada')
  return data as TurmaEscopo
}

async function resolverCriterioTurma(turma: TurmaEscopo): Promise<'por_dia' | 'por_aula'> {
  if (!turma.etapa_ensino_id) return 'por_dia'

  const { data: matriz } = await supabase
    .from('academico_matrizes_curriculares')
    .select('metodo_avaliacao_id')
    .eq('school_id', turma.school_id)
    .eq('ano_letivo_id', turma.ano_letivo_id)
    .eq('etapa_ensino_id', turma.etapa_ensino_id)
    .maybeSingle()

  if (!matriz?.metodo_avaliacao_id) return 'por_dia'

  const { data: metodo } = await supabase
    .from('academico_metodos_avaliacao')
    .select('criterio_frequencia')
    .eq('id', matriz.metodo_avaliacao_id)
    .maybeSingle()

  return metodo?.criterio_frequencia === 'por_aula' ? 'por_aula' : 'por_dia'
}

async function carregarMatriculaAtiva(turmaId: string, alunoId: string): Promise<MatriculaEscopo> {
  const { data, error } = await supabase
    .from('academico_matriculas')
    .select('id, data_matricula, data_saida')
    .eq('turma_id', turmaId)
    .eq('aluno_id', alunoId)
    .eq('situacao', 'Ativo')
    .maybeSingle()

  if (error) throw error
  if (!data) throw new Error('Aluno sem matrícula ativa nesta turma')
  return data as MatriculaEscopo
}

async function carregarJustificativaDoPeriodo(input: PeriodoInput) {
  const { data, error } = await supabase
    .from('academico_justificativas_falta')
    .select('id, descricao, abona_falta, ativo, school_id')
    .eq('id', input.justificativaId)
    .maybeSingle()

  if (error) throw error
  if (!data || data.school_id !== input.schoolId) {
    throw new Error('Selecione uma justificativa ativa da escola')
  }

  if (!data.ativo) {
    let justificativaAtual: string | null = null
    if (input.id) {
      const { data: periodo } = await supabase
        .from('academico_justificativas_periodo')
        .select('justificativa_id')
        .eq('id', input.id)
        .maybeSingle()
      justificativaAtual = periodo?.justificativa_id ?? null
    }
    if (justificativaAtual !== data.id) {
      throw new Error('Selecione uma justificativa ativa da escola')
    }
  }

  return data as { id: string; descricao: string; abona_falta: boolean; ativo: boolean; school_id: string }
}

async function validarSobreposicao(input: PeriodoInput) {
  let query = supabase
    .from('academico_justificativas_periodo')
    .select('id, data_inicial, data_final')
    .eq('aluno_id', input.alunoId)
    .eq('turma_id', input.turmaId)
    .lte('data_inicial', input.dataFinal)
    .gte('data_final', input.dataInicial)

  if (input.id) query = query.neq('id', input.id)

  const { data } = await query.limit(1).maybeSingle()
  if (data) {
    throw new Error(
      `Período já justificado de ${formatarDataBR(data.data_inicial)} a ${formatarDataBR(data.data_final)}. Edite a justificativa existente.`
    )
  }
}

async function calcularImpacto(input: PeriodoInput) {
  if (!input.dataInicial || !input.dataFinal) {
    throw new Error('Informe a data inicial e a data final')
  }
  if (input.dataFinal < input.dataInicial) {
    throw new Error('A data final deve ser igual ou posterior à data inicial')
  }
  if (!input.schoolId || !input.turmaId || !input.alunoId || !input.justificativaId) {
    throw new Error('Preencha a turma, o aluno e a justificativa')
  }

  const turma = await carregarTurmaEscopo(input.turmaId, input.schoolId)
  if (turma.ano_letivo_id !== input.anoLetivoId) {
    throw new Error('A turma não pertence ao ano letivo selecionado')
  }

  if (input.id) {
    const { data: existente } = await supabase
      .from('academico_justificativas_periodo')
      .select('id, aluno_id, turma_id, school_id')
      .eq('id', input.id)
      .maybeSingle()

    if (
      !existente ||
      existente.aluno_id !== input.alunoId ||
      existente.turma_id !== input.turmaId ||
      existente.school_id !== input.schoolId
    ) {
      throw new Error('Justificativa de período não encontrada')
    }
  }

  const matricula = await carregarMatriculaAtiva(input.turmaId, input.alunoId)
  const justificativa = await carregarJustificativaDoPeriodo(input)

  const inicioJanela = [input.dataInicial, matricula.data_matricula].filter(Boolean).sort().pop() as string
  const fimCandidatos = [input.dataFinal, matricula.data_saida].filter(Boolean) as string[]
  const fimJanela = fimCandidatos.length > 0 ? fimCandidatos.sort()[0] : input.dataFinal

  const impactoVazio: ImpactoPeriodo = {
    aulas: [],
    dias: [],
    restauracao: { aulas: [], dias: [] },
    resumo: {
      totalAulas: 0,
      totalDias: 0,
      aulasComRegistro: 0,
      diasComRegistro: 0,
      restaurados: 0,
      incluidos: 0,
    },
  }

  if (inicioJanela > fimJanela) return { impacto: impactoVazio, turma, matricula, justificativa }

  await validarSobreposicao(input)

  const criterio = await resolverCriterioTurma(turma)
  let contexto
  try {
    contexto = await carregarContextoCalendarioTurma(input.turmaId, input.schoolId)
  } catch {
    return { impacto: impactoVazio, turma, matricula, justificativa }
  }
  const diasLetivos = listarDiasDoIntervalo(contexto.fontes, inicioJanela, fimJanela, {
    etapaRefs: contexto.etapaRefs,
    diasFuncionamento: contexto.diasFuncionamentoIndices,
  })
    .filter(dia => dia.isLetivo)
    .map(dia => dia.data)

  if (criterio === 'por_dia') {
    const { data: registros } = await supabase
      .from('academico_frequencias_dia')
      .select('dia_letivo, status')
      .eq('turma_id', input.turmaId)
      .eq('aluno_id', input.alunoId)
      .gte('dia_letivo', inicioJanela)
      .lte('dia_letivo', fimJanela)

    const mapa = new Map((registros || []).map(r => [String(r.dia_letivo), r.status as 'P' | 'F' | 'FJ' | null]))
    const dias: LinhaImpactoDia[] = diasLetivos.map(dia => {
      const status = mapa.get(dia) ?? null
      return { dia_letivo: dia, status_atual: status, justificada_atual: status === 'FJ' }
    })

    const impacto: ImpactoPeriodo = {
      aulas: [],
      dias,
      restauracao: { aulas: [], dias: [] },
      resumo: {
        totalAulas: 0,
        totalDias: dias.length,
        aulasComRegistro: 0,
        diasComRegistro: dias.filter(d => d.status_atual !== null).length,
        restaurados: 0,
        incluidos: 0,
      },
    }
    await calcularDiferencasPeriodo(input, impacto)
    return { impacto, turma, matricula, justificativa }
  }

  const { data: quadro } = await supabase
    .from('quadro_aulas')
    .select('id, data_inicial, data_final')
    .eq('turma_id', input.turmaId)
    .eq('ativo', true)
    .maybeSingle()

  if (!quadro) return { impacto: impactoVazio, turma, matricula, justificativa }

  const { data: horarios } = await supabase
    .from('quadro_aulas_horarios')
    .select('id, dia_semana, horario_inicial, disciplina_id')
    .eq('quadro_aula_id', quadro.id)
    .eq('ativo', true)
    .order('horario_inicial')

  const horariosGrade = horarios || []
  const posicaoPorDia = new Map<number, Map<string, number>>()
  for (const h of horariosGrade) {
    const mapa = posicaoPorDia.get(h.dia_semana) || new Map<string, number>()
    mapa.set(h.id, mapa.size + 1)
    posicaoPorDia.set(h.dia_semana, mapa)
  }

  const disciplinaIds = [
    ...new Set(horariosGrade.map(h => h.disciplina_id).filter(Boolean) as string[]),
  ]
  const extras = await carregarExtrasDoPeriodo(quadro.id, inicioJanela, fimJanela)
  for (const extra of extras.aulas) {
    if (extra.disciplina_id) disciplinaIds.push(extra.disciplina_id)
  }

  const nomesDisciplinas = new Map<string, string>()
  if (disciplinaIds.length > 0) {
    const { data: disciplinas } = await supabase
      .from('academico_matriz_disciplinas')
      .select('id, disciplina:disciplina_id(nome)')
      .in('id', [...new Set(disciplinaIds)])

    for (const d of disciplinas || []) {
      const nome = (d.disciplina as unknown as { nome: string } | null)?.nome
      nomesDisciplinas.set(d.id, nome || 'Disciplina')
    }
  }

  const aulas: LinhaImpactoAula[] = []
  const quadroInicio = String(quadro.data_inicial).slice(0, 10)
  const quadroFim = String(quadro.data_final).slice(0, 10)

  for (const dia of diasLetivos) {
    if (dia < quadroInicio || dia > quadroFim) continue
    const [ano, mes, d] = dia.split('-').map(Number)
    const diaSemana = new Date(ano, mes - 1, d, 12, 0, 0).getDay()
    if (diaSemana === 6 && extras.datasComExtras.has(dia)) continue

    for (const horario of horariosGrade) {
      if (horario.dia_semana !== diaSemana) continue
      aulas.push({
        horario_id: horario.id,
        disciplina_id: horario.disciplina_id,
        disciplina_nome: nomesDisciplinas.get(horario.disciplina_id) || 'Disciplina',
        data_aula: dia,
        numero_aula: posicaoPorDia.get(diaSemana)?.get(horario.id) || null,
        status_atual: null,
        justificada_atual: false,
      })
    }
  }

  const sequenciaPorData = new Map<string, number>()
  for (const extra of extras.aulas) {
    const seq = (sequenciaPorData.get(extra.data_aula) || 0) + 1
    sequenciaPorData.set(extra.data_aula, seq)
    aulas.push({
      horario_id: extra.id,
      disciplina_id: extra.disciplina_id,
      disciplina_nome: extra.disciplina_id ? nomesDisciplinas.get(extra.disciplina_id) || 'Disciplina' : 'Disciplina',
      data_aula: extra.data_aula,
      numero_aula: seq,
      status_atual: null,
      justificada_atual: false,
    })
  }

  aulas.sort((a, b) => (a.data_aula + String(a.numero_aula ?? 0)).localeCompare(b.data_aula + String(b.numero_aula ?? 0)))

  const { data: registrosAula } = await supabase
    .from('academico_frequencias_aula')
    .select('horario_id, data_aula, status')
    .eq('turma_id', input.turmaId)
    .eq('aluno_id', input.alunoId)
    .gte('data_aula', inicioJanela)
    .lte('data_aula', fimJanela)

  const mapaAula = new Map(
    (registrosAula || []).map(r => [chaveAula(String(r.horario_id), String(r.data_aula)), r.status as 'P' | 'F' | 'FJ' | null])
  )

  for (const aula of aulas) {
    const status = mapaAula.get(chaveAula(aula.horario_id, aula.data_aula)) ?? null
    aula.status_atual = status
    aula.justificada_atual = status === 'FJ'
  }

  const impacto: ImpactoPeriodo = {
    aulas,
    dias: [],
    restauracao: { aulas: [], dias: [] },
    resumo: {
      totalAulas: aulas.length,
      totalDias: 0,
      aulasComRegistro: aulas.filter(a => a.status_atual !== null).length,
      diasComRegistro: 0,
      restaurados: 0,
      incluidos: 0,
    },
  }
  await calcularDiferencasPeriodo(input, impacto)
  return { impacto, turma, matricula, justificativa }
}

async function calcularDiferencasPeriodo(input: PeriodoInput, impacto: ImpactoPeriodo) {
  if (!input.id) return

  const { data: aulasPeriodo } = await supabase
    .from('academico_frequencias_aula')
    .select('horario_id, data_aula, disciplina_id')
    .eq('justificativa_periodo_id', input.id)

  const { data: diasPeriodo } = await supabase
    .from('academico_frequencias_dia')
    .select('dia_letivo')
    .eq('justificativa_periodo_id', input.id)

  const chavesNovas = new Set(impacto.aulas.map(a => chaveAula(a.horario_id, a.data_aula)))
  const chavesAntigas = new Set((aulasPeriodo || []).map(a => chaveAula(String(a.horario_id), String(a.data_aula))))
  const diasNovos = new Set(impacto.dias.map(d => d.dia_letivo))
  const diasAntigos = new Set((diasPeriodo || []).map(d => String(d.dia_letivo)))

  let restaurados = 0
  let incluidos = 0
  for (const chave of chavesAntigas) if (!chavesNovas.has(chave)) restaurados++
  for (const chave of chavesNovas) if (!chavesAntigas.has(chave)) incluidos++
  for (const dia of diasAntigos) if (!diasNovos.has(dia)) restaurados++
  for (const dia of diasNovos) if (!diasAntigos.has(dia)) incluidos++

  const aulasRemovidas = (aulasPeriodo || []).filter(
    a => !chavesNovas.has(chaveAula(String(a.horario_id), String(a.data_aula)))
  )
  const diasRemovidos = (diasPeriodo || [])
    .map(d => String(d.dia_letivo))
    .filter(dia => !diasNovos.has(dia))

  const disciplinaIds = [...new Set(aulasRemovidas.map(a => a.disciplina_id).filter(Boolean) as string[])]
  const nomes = new Map<string, string>()
  if (disciplinaIds.length > 0) {
    const { data: disciplinas } = await supabase
      .from('academico_matriz_disciplinas')
      .select('id, disciplina:disciplina_id(nome)')
      .in('id', disciplinaIds)
    for (const d of disciplinas || []) {
      const nome = (d.disciplina as unknown as { nome: string } | null)?.nome
      nomes.set(d.id, nome || 'Disciplina')
    }
  }

  impacto.restauracao = {
    aulas: aulasRemovidas
      .map(aula => ({
        disciplina_nome: aula.disciplina_id ? nomes.get(aula.disciplina_id) || 'Disciplina' : 'Disciplina',
        data_aula: String(aula.data_aula),
      }))
      .sort((a, b) => a.data_aula.localeCompare(b.data_aula)),
    dias: diasRemovidos.sort(),
  }
  impacto.resumo.restaurados = restaurados
  impacto.resumo.incluidos = incluidos
}

export async function listarTurmasFaltas(
  schoolId: string | null,
  anoLetivoId: string,
  pessoaId?: string | null
): Promise<TurmaFaltas[]> {
  await validarPermRead(pessoaId)
  if (!schoolId || !anoLetivoId) return []
  await validarEscolaDaPessoa(pessoaId, schoolId)

  let query = supabase
    .from('turmas')
    .select('id, nome, turnos, etapa_ensino_id, academico_etapas_ensino(etapa_nome)')
    .eq('school_id', schoolId)
    .eq('ano_letivo_id', anoLetivoId)
    .eq('ativo', true)

  if (pessoaId && (await pessoaUsaVinculoTurma(pessoaId))) {
    const { data: vinculos } = await supabase
      .from('turmas_profissionais')
      .select('turma_id')
      .eq('person_id', pessoaId)
    const ids = (vinculos || []).map(v => v.turma_id)
    if (ids.length === 0) return []
    query = query.in('id', ids)
  }

  const { data, error } = await query.order('nome')
  if (error) throw error

  const { data: matrizes } = await supabase
    .from('academico_matrizes_curriculares')
    .select('etapa_ensino_id, metodo_avaliacao_id')
    .eq('school_id', schoolId)
    .eq('ano_letivo_id', anoLetivoId)

  const metodoIds = [...new Set((matrizes || []).map(m => m.metodo_avaliacao_id).filter(Boolean))]
  const criterioPorMetodo = new Map<string, 'por_dia' | 'por_aula'>()
  if (metodoIds.length > 0) {
    const { data: metodos } = await supabase
      .from('academico_metodos_avaliacao')
      .select('id, criterio_frequencia')
      .in('id', metodoIds)
    for (const m of metodos || []) {
      criterioPorMetodo.set(m.id, m.criterio_frequencia === 'por_aula' ? 'por_aula' : 'por_dia')
    }
  }

  const criterioPorEtapa = new Map<string, 'por_dia' | 'por_aula'>()
  for (const m of matrizes || []) {
    if (!m.etapa_ensino_id || !m.metodo_avaliacao_id) continue
    criterioPorEtapa.set(m.etapa_ensino_id, criterioPorMetodo.get(m.metodo_avaliacao_id) || 'por_dia')
  }

  return ((data || []) as unknown as Array<{
    id: string
    nome: string
    turnos: unknown
    etapa_ensino_id: string | null
    academico_etapas_ensino: { etapa_nome?: string } | null
  }>).map(t => {
    const turnos = Array.isArray(t.turnos) ? t.turnos : []
    const primeiro = turnos[0] as { turno?: string } | string | undefined
    const turno = typeof primeiro === 'object' && primeiro ? primeiro.turno || null : (primeiro as string) || null
    return {
      id: t.id,
      nome: t.nome,
      etapa_nome: t.academico_etapas_ensino?.etapa_nome || '',
      criterio_frequencia: (t.etapa_ensino_id && criterioPorEtapa.get(t.etapa_ensino_id)) || 'por_dia',
      turno,
    }
  })
}

export async function listarAlunosFaltas(
  turmaId: string,
  schoolId: string,
  pessoaId?: string | null
): Promise<AlunoFaltas[]> {
  await validarPermRead(pessoaId)
  const turma = await carregarTurmaEscopo(turmaId, schoolId)
  await validarEscolaDaPessoa(pessoaId, schoolId)

  const { data: matriculas, error } = await supabase
    .from('academico_matriculas')
    .select('id, aluno_id, data_matricula, data_saida, numero_chamada')
    .eq('turma_id', turma.id)
    .eq('situacao', 'Ativo')

  if (error) throw error
  if (!matriculas?.length) return []

  const { data: pessoas } = await supabase
    .from('people')
    .select('id, nome_completo')
    .in('id', matriculas.map(m => m.aluno_id))

  const nomes = new Map((pessoas || []).map(p => [p.id, p.nome_completo]))

  return matriculas
    .map(m => ({
      aluno_id: m.aluno_id,
      matricula_id: m.id,
      nome_completo: nomes.get(m.aluno_id) || '',
      numero_chamada: m.numero_chamada ?? null,
      data_matricula: m.data_matricula ?? null,
      data_saida: m.data_saida ?? null,
    }))
    .sort((a, b) => {
      const na = a.numero_chamada ?? Number.MAX_SAFE_INTEGER
      const nb = b.numero_chamada ?? Number.MAX_SAFE_INTEGER
      if (na !== nb) return na - nb
      return a.nome_completo.localeCompare(b.nome_completo)
    })
}

export async function listarPeriodosJustificativa(
  turmaId: string,
  anoLetivoId: string,
  alunoIds: string[] | null,
  pessoaId?: string | null
): Promise<PeriodoJustificativa[]> {
  await validarPermRead(pessoaId)

  const { data: turmaPeriodos } = await supabase
    .from('turmas')
    .select('school_id')
    .eq('id', turmaId)
    .maybeSingle()
  if (turmaPeriodos) await validarEscolaDaPessoa(pessoaId, turmaPeriodos.school_id)

  let query = supabase
    .from('academico_justificativas_periodo')
    .select('id, aluno_id, justificativa_id, observacao, data_inicial, data_final, abonada, origem, created_at')
    .eq('turma_id', turmaId)
    .eq('ano_letivo_id', anoLetivoId)
    .order('data_inicial', { ascending: false })

  if (alunoIds && alunoIds.length > 0) query = query.in('aluno_id', alunoIds)

  const { data, error } = await query
  if (error) throw error
  if (!data?.length) return []

  const { data: justificativas } = await supabase
    .from('academico_justificativas_falta')
    .select('id, descricao, ativo')
    .in('id', [...new Set(data.map(p => p.justificativa_id))])

  const mapa = new Map((justificativas || []).map(j => [j.id, j]))

  return data.map(p => {
    const justificativa = mapa.get(p.justificativa_id)
    return {
      id: p.id,
      aluno_id: p.aluno_id,
      justificativa_id: p.justificativa_id,
      justificativa_descricao: justificativa?.descricao || 'Justificativa',
      justificativa_inativa: justificativa ? !justificativa.ativo : true,
      observacao: p.observacao,
      data_inicial: p.data_inicial,
      data_final: p.data_final,
      abonada: !!p.abonada,
      origem: p.origem as 'coordenacao' | 'secretaria',
      created_at: p.created_at,
    }
  })
}

export async function simularPeriodoJustificativa(
  input: PeriodoInput,
  pessoaId?: string | null
): Promise<ImpactoPeriodo> {
  await validarPermRead(pessoaId)
  await validarEscolaDaPessoa(pessoaId, input.schoolId)
  const { impacto } = await calcularImpacto(input)
  return impacto
}

export async function salvarPeriodoJustificativa(
  input: PeriodoInput,
  pessoaId?: string | null
): Promise<{ success: true; periodoId: string; aulas: number; dias: number; restaurados: number }> {
  await validarPermissaoEstrita(pessoaId || '', RECURSO, input.id ? 'editar' : 'criar')
  await validarEscolaDaPessoa(pessoaId, input.schoolId)

  const { impacto, turma, justificativa } = await calcularImpacto(input)

  if (input.id) {
    const { data: existente } = await supabase
      .from('academico_justificativas_periodo')
      .select('id, aluno_id, turma_id, school_id')
      .eq('id', input.id)
      .maybeSingle()

    if (
      !existente ||
      existente.aluno_id !== input.alunoId ||
      existente.turma_id !== input.turmaId ||
      existente.school_id !== input.schoolId
    ) {
      throw new Error('Justificativa de período não encontrada')
    }
  }

  if (impacto.aulas.length === 0 && impacto.dias.length === 0) {
    throw new Error('O período informado não possui aulas ou dias a justificar')
  }

  if (await verificarTurmaFechada(input.turmaId)) {
    throw new Error('A turma está fechada. Não é possível registrar frequência.')
  }

  const periodoId = input.id || crypto.randomUUID()

  const { data, error } = await supabase.rpc('aplicar_justificativa_periodo', {
    p_id: periodoId,
    p_school_id: input.schoolId,
    p_turma_id: input.turmaId,
    p_aluno_id: input.alunoId,
    p_ano_letivo_id: input.anoLetivoId,
    p_justificativa_id: input.justificativaId,
    p_observacao: input.observacao?.trim() || null,
    p_data_inicial: input.dataInicial,
    p_data_final: input.dataFinal,
    p_abonada: justificativa.abona_falta,
    p_origem: 'coordenacao',
    p_aulas: impacto.aulas.map(a => ({
      horario_id: a.horario_id,
      disciplina_id: a.disciplina_id,
      data_aula: a.data_aula,
    })),
    p_dias: impacto.dias.map(d => ({ dia_letivo: d.dia_letivo })),
    p_pessoa_id: pessoaId || null,
  })

  if (error) throw new Error(traduzirErroPeriodo(error.message))

  const resultado = (data || {}) as { aulas?: number; dias?: number; restaurados?: number }

  const { data: aluno } = await supabase
    .from('people')
    .select('nome_completo')
    .eq('id', input.alunoId)
    .maybeSingle()

  await registrarAuditoriaAgregada({
    school_id: input.schoolId,
    pessoa_id: pessoaId || null,
    modulo: MODULO_AUDITORIA,
    entidade: 'academico_justificativas_periodo',
    entidade_id: periodoId,
    registro_nome: aluno?.nome_completo || turma.nome,
    resumo: {
      turma: turma.nome,
      turma_id: input.turmaId,
      periodo: `${formatarDataBR(input.dataInicial)} a ${formatarDataBR(input.dataFinal)}`,
      quantidade: (resultado.aulas || 0) + (resultado.dias || 0),
      aluno: aluno?.nome_completo || null,
      justificativa: justificativa.descricao,
      aulas: resultado.aulas || 0,
      dias: resultado.dias || 0,
      restaurados: resultado.restaurados || 0,
    },
    dados_novos: {
      periodo_id: periodoId,
      aluno_id: input.alunoId,
      justificativa_id: input.justificativaId,
      data_inicial: input.dataInicial,
      data_final: input.dataFinal,
      abonada: justificativa.abona_falta,
      aulas: resultado.aulas || 0,
      dias: resultado.dias || 0,
      restaurados: resultado.restaurados || 0,
    },
  })

  return {
    success: true,
    periodoId,
    aulas: resultado.aulas || 0,
    dias: resultado.dias || 0,
    restaurados: resultado.restaurados || 0,
  }
}

export async function simularExclusaoPeriodo(
  id: string,
  schoolId: string,
  pessoaId?: string | null
): Promise<{ aulas: number; dias: number; registrosRestaurados: number }> {
  await validarPermRead(pessoaId)

  const { data: periodo, error } = await supabase
    .from('academico_justificativas_periodo')
    .select('id, school_id')
    .eq('id', id)
    .maybeSingle()

  if (error) throw error
  if (!periodo || periodo.school_id !== schoolId) throw new Error('Justificativa de período não encontrada')
  await validarEscolaDaPessoa(pessoaId, schoolId)

  const { count: aulas } = await supabase
    .from('academico_frequencias_aula')
    .select('*', { count: 'exact', head: true })
    .eq('justificativa_periodo_id', id)

  const { count: dias } = await supabase
    .from('academico_frequencias_dia')
    .select('*', { count: 'exact', head: true })
    .eq('justificativa_periodo_id', id)

  return {
    aulas: aulas || 0,
    dias: dias || 0,
    registrosRestaurados: (aulas || 0) + (dias || 0),
  }
}

export async function excluirPeriodoJustificativa(
  id: string,
  schoolId: string,
  pessoaId?: string | null
): Promise<{ success: true; aulas: number; dias: number }> {
  await validarPermissaoEstrita(pessoaId || '', RECURSO, 'excluir')

  const { data: periodo, error } = await supabase
    .from('academico_justificativas_periodo')
    .select('id, school_id, turma_id, data_inicial, data_final, justificativa_id')
    .eq('id', id)
    .maybeSingle()

  if (error) throw error
  if (!periodo || periodo.school_id !== schoolId) throw new Error('Justificativa de período não encontrada')
  await validarEscolaDaPessoa(pessoaId, schoolId)

  if (await verificarTurmaFechada(periodo.turma_id)) {
    throw new Error('A turma está fechada. Não é possível restaurar a frequência.')
  }

  const { data, error: erroRpc } = await supabase.rpc('remover_justificativa_periodo', {
    p_id: id,
    p_pessoa_id: pessoaId || null,
  })

  if (erroRpc) throw new Error(traduzirErroPeriodo(erroRpc.message))

  const resultado = (data || {}) as { aulas?: number; dias?: number }

  await registrarAuditoriaAgregada({
    school_id: schoolId,
    pessoa_id: pessoaId || null,
    modulo: MODULO_AUDITORIA,
    entidade: 'academico_justificativas_periodo',
    entidade_id: id,
    resumo: {
      turma_id: periodo.turma_id,
      periodo: `${formatarDataBR(periodo.data_inicial)} a ${formatarDataBR(periodo.data_final)}`,
      quantidade: (resultado.aulas || 0) + (resultado.dias || 0),
      aulas: resultado.aulas || 0,
      dias: resultado.dias || 0,
      justificativa_id: periodo.justificativa_id,
    },
    dados_novos: {
      acao: 'excluir',
      ...periodo,
      aulas: resultado.aulas || 0,
      dias: resultado.dias || 0,
    },
  })

  return { success: true, aulas: resultado.aulas || 0, dias: resultado.dias || 0 }
}
