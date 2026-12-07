import { getSupabaseAdmin } from '@/lib/auth'
import {
  eventoAplicavel,
  indiceDiaSemana,
  listarSabadosLetivos,
  resolverFaixaAplicavel,
  temDiaSemana,
  type AnoLetivoFaixa,
  type CalendarioFaixa,
  type EventoFaixa,
  type OrigemFaixa,
} from '@/lib/quadro-calendario'
import type { EventoDia, FonteCalendario } from '@/lib/calendario-utils'

const supabase = getSupabaseAdmin()

type TurmaCalendario = {
  id: string
  school_id: string | null
  ano_letivo_id: string | null
  etapa_ensino_id: string | null
  dias_funcionamento: string[] | null
}

type EtapaCalendario = {
  id: string
  etapa_codigo: number | null
}

type EventoCalendarioRow = EventoFaixa & {
  id: string
  calendario_id: string
  descricao: string | null
  data_inicio: string
  data_termino: string
}

export type PeriodoAvaliativo = {
  id: string
  descricao: string
  data_inicio: string
  data_termino: string
  etapas: string[]
}

export type ContextoCalendarioTurmaCompleto = {
  turma: TurmaCalendario
  anoLetivo: AnoLetivoFaixa
  etapas: EtapaCalendario[]
  etapaIds: string[]
  etapaRefs: Set<string>
  diasFuncionamento: string[]
  diasFuncionamentoIndices: number[]
  temSabadoTurma: boolean
  calendarios: CalendarioFaixa[]
  fontes: FonteCalendario[]
  periodos: PeriodoAvaliativo[]
  faixa: { inicio: string; fim: string } | null
  origem: OrigemFaixa
  sabadosLetivos: string[]
}

export async function carregarContextoCalendarioTurma(
  turmaId: string,
  schoolId?: string | null
): Promise<ContextoCalendarioTurmaCompleto> {
  const { data: turmaData, error } = await supabase
    .from('turmas')
    .select('id, school_id, ano_letivo_id, etapa_ensino_id, dias_funcionamento')
    .eq('id', turmaId)
    .maybeSingle()

  if (error) throw error
  if (!turmaData || (schoolId && turmaData.school_id !== schoolId)) {
    throw new Error('Turma não encontrada')
  }

  const turma = turmaData as TurmaCalendario
  const etapaIds = new Set<string>()
  if (turma.etapa_ensino_id) etapaIds.add(String(turma.etapa_ensino_id))

  const { data: multi, error: multiError } = await supabase
    .from('turmas_multietapa')
    .select('etapa_ensino_id')
    .eq('turma_id', turmaId)

  if (multiError) throw multiError
  for (const item of multi || []) {
    if (item.etapa_ensino_id) etapaIds.add(String(item.etapa_ensino_id))
  }

  const etapaRefs = new Set<string>([...etapaIds])
  let etapas: EtapaCalendario[] = []

  if (etapaIds.size > 0) {
    const { data, error: etapasError } = await supabase
      .from('academico_etapas_ensino')
      .select('id, etapa_codigo')
      .in('id', [...etapaIds])

    if (etapasError) throw etapasError
    etapas = (data || []) as EtapaCalendario[]

    for (const etapa of etapas) {
      etapaRefs.add(String(etapa.id))
      if (etapa.etapa_codigo != null) etapaRefs.add(String(etapa.etapa_codigo))
    }
  }

  const anoLetivoId = turma.ano_letivo_id ? String(turma.ano_letivo_id) : null
  let anoLetivo: AnoLetivoFaixa = null

  if (anoLetivoId) {
    const { data, error: anoError } = await supabase
      .from('academico_anos_letivos')
      .select('data_inicio, data_termino')
      .eq('id', anoLetivoId)
      .maybeSingle()

    if (anoError) throw anoError
    anoLetivo = data ? { data_inicio: data.data_inicio, data_termino: data.data_termino } : null
  }

  let calendarios: CalendarioFaixa[] = []
  if (anoLetivoId) {
    const { data, error: calendariosError } = await supabase
      .from('academico_calendarios')
      .select('id, data_inicio, data_termino, etapas')
      .eq('ano_letivo_id', anoLetivoId)

    if (calendariosError) throw calendariosError
    calendarios = (data || []) as CalendarioFaixa[]
  }

  const aplicaveis = calendarios.filter(calendario => eventoAplicavel(calendario, etapaRefs))
  const resolucao = resolverFaixaAplicavel(calendarios, anoLetivo, etapaRefs)

  let eventos: EventoCalendarioRow[] = []
  const calendarioIds = aplicaveis.map(calendario => calendario.id).filter(Boolean) as string[]

  if (calendarioIds.length > 0) {
    const { data, error: eventosError } = await supabase
      .from('academico_calendario_eventos')
      .select('id, calendario_id, descricao, tipo, data_inicio, data_termino, etapas')
      .in('calendario_id', calendarioIds)

    if (eventosError) throw eventosError
    eventos = (data || []) as EventoCalendarioRow[]
  }

  const fontes: FonteCalendario[] = aplicaveis.map(calendario => ({
    id: calendario.id,
    data_inicio: calendario.data_inicio,
    data_termino: calendario.data_termino,
    etapas: calendario.etapas || [],
    eventos: eventos
      .filter(evento => evento.calendario_id === calendario.id)
      .map<EventoDia>(evento => ({
        id: evento.id,
        tipo: evento.tipo as EventoDia['tipo'],
        data_inicio: evento.data_inicio,
        data_termino: evento.data_termino,
        etapas: evento.etapas || [],
      })),
  }))

  const periodos: PeriodoAvaliativo[] = eventos
    .filter(evento => evento.tipo === 'periodo_avaliativo' && eventoAplicavel(evento, etapaRefs))
    .map(evento => ({
      id: evento.id,
      descricao: evento.descricao || 'Período avaliativo',
      data_inicio: evento.data_inicio,
      data_termino: evento.data_termino,
      etapas: evento.etapas || [],
    }))
    .filter(evento => !!evento.data_inicio && !!evento.data_termino)

  const diasFuncionamento = Array.isArray(turma.dias_funcionamento)
    ? turma.dias_funcionamento.map(dia => String(dia))
    : []
  const diasFuncionamentoIndices = [...new Set(
    diasFuncionamento
      .map(dia => indiceDiaSemana(dia))
      .filter((indice): indice is number => indice !== null)
  )].sort()

  const eventosDiaLetivo = eventos.filter(evento => evento.tipo === 'dia_letivo')

  return {
    turma,
    anoLetivo,
    etapas,
    etapaIds: [...etapaIds],
    etapaRefs,
    diasFuncionamento,
    diasFuncionamentoIndices,
    temSabadoTurma: temDiaSemana(diasFuncionamento, 6),
    calendarios: aplicaveis,
    fontes,
    periodos,
    faixa: resolucao.faixa,
    origem: resolucao.origem,
    sabadosLetivos: listarSabadosLetivos(eventosDiaLetivo, etapaRefs, resolucao.faixa),
  }
}
