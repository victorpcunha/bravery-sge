'use server'

import { getSupabaseAdmin } from '@/lib/auth'
import { registrarAuditoria } from '@/lib/auditoria'
import {
  chaveHorario,
  eventoAplicavel,
  indiceDiaSemana,
  listarSabadosLetivos,
  normalizarData,
  normalizarHorario,
  quadroForaDoCalendario,
  resolverFaixaAplicavel,
  temDiaSemana,
  validarFaixaQuadro,
  type AnoLetivoFaixa,
  type CalendarioFaixa,
  type EventoFaixa,
  type OrigemFaixa,
} from '@/lib/quadro-calendario'
import { garantirTurmaAberta } from './garantir-turma-aberta'
import { getAtividadeByCodigo } from '@/data/censo/atividades-complementares'

const supabase = getSupabaseAdmin()

export type QuadroAula = {
  id: string
  school_id: string
  ano_letivo_id: string
  turma_id: string
  data_inicial: string
  data_final: string
  tempo_aula_minutos: number
  intervalos: Intervalo[]
  status: string
  ativo: boolean
  created_at: string
  updated_at: string
}

export type Intervalo = {
  hora_inicial: string
  hora_final: string
}

export type GradeHorario = {
  dia_semana: number
  horario_inicial: string
  horario_final: string
  disciplina_id?: string | null
  professor_id?: string | null
  key: string
}

export type HorarioRow = {
  id?: string
  quadro_aula_id?: string
  dia_semana: number
  horario_inicial: string
  horario_final: string
  disciplina_id: string | null
  atividade_complementar_codigo: string | null
  professor_id: string | null
}

export type QuadroItemTipo = 'disciplina' | 'atividade'

export type QuadroItem = {
  id: string
  nome: string
  nomeAbreviado?: string | null
  tipo: QuadroItemTipo
}

export type ItensQuadroTurma = {
  tipo: QuadroItemTipo
  itens: QuadroItem[]
}

export type ContextoCalendarioTurma = {
  turmaId: string
  schoolId: string | null
  anoLetivoId: string | null
  etapaIds: string[]
  faixa: { inicio: string; fim: string } | null
  origem: OrigemFaixa
  temSabadoTurma: boolean
  sabadosLetivos: string[]
}

export type ValidacaoRemocaoAula = {
  bloqueado: boolean
  motivo?: string
}

export type QuadroListagem = QuadroAula & {
  turma?: {
    nome?: string | null
    codigo_inep?: string | null
    ano_letivo_id?: string | null
    etapa_ensino_id?: string | null
  } | null
  academico_anos_letivos?: { descricao?: string | null } | null
  calendario_inconsistente: boolean
}

// ------- Listagem -------

export async function getQuadrosAulas(schoolId: string | null, anoLetivoId?: string): Promise<QuadroListagem[]> {
  try {
    let query = supabase
      .from('quadro_aulas')
      .select('*, turma:turma_id(nome, codigo_inep, ano_letivo_id, etapa_ensino_id), academico_anos_letivos(descricao)')

    if (schoolId) query = query.eq('school_id', schoolId)

    if (anoLetivoId) query = query.eq('ano_letivo_id', anoLetivoId)

    const { data, error } = await query.order('created_at', { ascending: false })
    if (error) throw error

    const quadros = (data || []) as QuadroListagem[]
    const turmaIds = [...new Set(quadros.map(q => q.turma_id).filter(Boolean))] as string[]
    const anoLetivoIds = [...new Set(quadros.map(q => q.ano_letivo_id).filter(Boolean))] as string[]

    const [multiResult, etapasResult, calendariosResult, anosResult] = await Promise.all([
      turmaIds.length
        ? supabase.from('turmas_multietapa').select('turma_id, etapa_ensino_id').in('turma_id', turmaIds)
        : Promise.resolve({ data: [], error: null }),
      supabase.from('academico_etapas_ensino').select('id, etapa_codigo'),
      anoLetivoIds.length
        ? supabase.from('academico_calendarios').select('id, ano_letivo_id, data_inicio, data_termino, etapas').in('ano_letivo_id', anoLetivoIds)
        : Promise.resolve({ data: [], error: null }),
      anoLetivoIds.length
        ? supabase.from('academico_anos_letivos').select('id, data_inicio, data_termino').in('id', anoLetivoIds)
        : Promise.resolve({ data: [], error: null }),
    ])

    if (multiResult.error) throw multiResult.error
    if (etapasResult.error) throw etapasResult.error
    if (calendariosResult.error) throw calendariosResult.error
    if (anosResult.error) throw anosResult.error

    const etapasPorTurma = new Map<string, string[]>()
    for (const item of multiResult.data || []) {
      const lista = etapasPorTurma.get(item.turma_id) || []
      if (item.etapa_ensino_id) lista.push(item.etapa_ensino_id)
      etapasPorTurma.set(item.turma_id, lista)
    }

    const codigosPorEtapa = new Map<string, string[]>()
    for (const etapa of etapasResult.data || []) {
      codigosPorEtapa.set(
        String(etapa.id),
        [String(etapa.id), etapa.etapa_codigo != null ? String(etapa.etapa_codigo) : null].filter(Boolean) as string[]
      )
    }

    const calendariosPorAno = new Map<string, CalendarioFaixa[]>()
    for (const calendario of calendariosResult.data || []) {
      const lista = calendariosPorAno.get(calendario.ano_letivo_id) || []
      lista.push(calendario)
      calendariosPorAno.set(calendario.ano_letivo_id, lista)
    }

    const anosPorId = new Map<string, AnoLetivoFaixa>()
    for (const ano of anosResult.data || []) {
      anosPorId.set(ano.id, { data_inicio: ano.data_inicio, data_termino: ano.data_termino })
    }

    return quadros.map(quadro => {
      const turma = Array.isArray(quadro.turma) ? quadro.turma[0] : quadro.turma
      const etapaIds = new Set<string>()
      if (turma?.etapa_ensino_id) etapaIds.add(String(turma.etapa_ensino_id))
      for (const etapaId of etapasPorTurma.get(quadro.turma_id) || []) etapaIds.add(etapaId)

      const etapaRefs = new Set<string>()
      for (const etapaId of etapaIds) {
        etapaRefs.add(etapaId)
        for (const ref of codigosPorEtapa.get(etapaId) || []) etapaRefs.add(ref)
      }

      const resolucao = resolverFaixaAplicavel(
        calendariosPorAno.get(quadro.ano_letivo_id) || [],
        anosPorId.get(quadro.ano_letivo_id) || null,
        etapaRefs
      )

      return {
        ...quadro,
        calendario_inconsistente: quadroForaDoCalendario(
          quadro.data_inicial,
          quadro.data_final,
          resolucao
        ),
      }
    }) as QuadroListagem[]
  } catch (e: any) {
    if (e?.code === '42P01' || e?.code === '42703' || e?.message?.includes?.('does not exist')) {
      return []
    }
    throw e
  }
}

export async function getQuadroAula(id: string, schoolId?: string | null) {
  try {
    let quadroQuery = supabase
      .from('quadro_aulas')
      .select('*, turma:turma_id(*), academico_anos_letivos(descricao)')
      .eq('id', id);
    if (schoolId) quadroQuery = quadroQuery.eq('school_id', schoolId);

    const [quadroResult, horariosResult] = await Promise.all([
      quadroQuery.single(),
      supabase
        .from('quadro_aulas_horarios')
        .select('*, disciplina:disciplina_id(academico_disciplinas(nome)), professor:professor_id(nome_completo)')
        .eq('quadro_aula_id', id)
        .eq('ativo', true)
        .order('dia_semana')
        .order('horario_inicial'),
    ])

    if (quadroResult.error) throw quadroResult.error

    return {
      quadro: quadroResult.data as any,
      horarios: (horariosResult.data || []) as any[],
    }
  } catch (e: any) {
    if (e?.code === '42P01' || e?.code === '42703' || e?.message?.includes?.('does not exist')) {
      return { quadro: null, horarios: [] }
    }
    throw e
  }
}

async function validarPermWrite(recurso: string, acao: 'criar' | 'editar' | 'excluir', pessoaId?: string | null) {
  if (pessoaId) {
    const { validarPermissaoServer } = await import('./perfis')
    await validarPermissaoServer(pessoaId, recurso, acao)
  }
}

async function dadosQuadroAula(quadroAulaId: string): Promise<{ nome?: string; school_id?: string }> {
  const { data } = await supabase
    .from('quadro_aulas')
    .select('id, school_id, turma_id')
    .eq('id', quadroAulaId)
    .maybeSingle()

  if (!data) return {}
  const { data: turma } = await supabase
    .from('turmas')
    .select('nome')
    .eq('id', data.turma_id)
    .maybeSingle()
  return { nome: turma?.nome || null, school_id: data.school_id }
}

async function registrarQuadro(
  acao: 'criar' | 'editar' | 'excluir',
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
    modulo: 'Quadro de Aulas',
    entidade: 'quadro_aulas',
    entidade_id,
    registro_nome: registro_nome || null,
    acao,
    dados_anteriores: dados_anteriores || null,
    dados_novos: dados_novos || null,
  })
}

// ------- CRUD -------

export async function createQuadroAula(data: {
  school_id: string
  ano_letivo_id: string
  turma_id: string
  data_inicial: string
  data_final: string
  tempo_aula_minutos: number
  intervalos?: Intervalo[]
  status?: string
  horarios?: HorarioRow[]
}, pessoaId?: string | null) {
  await validarPermWrite('gestao-turmas.quadro-aulas', 'criar', pessoaId)
  await garantirTurmaAberta(data.turma_id)

  const contexto = await getContextoCalendarioTurma(data.turma_id, data.school_id)
  const erroData = validarFaixaQuadro(data.data_inicial, data.data_final, {
    faixa: contexto.faixa,
    origem: contexto.origem,
  })
  if (erroData) throw new Error(erroData)

  const { horarios, ...quadroData } = data

  const { data: quadro, error } = await supabase
    .from('quadro_aulas')
    .insert({
      ...quadroData,
      intervalos: quadroData.intervalos || [],
      status: quadroData.status || 'futuro',
    })
    .select()
    .single()

  if (error) throw error

  if (horarios && horarios.length > 0) {
    const horariosInsert = horarios.map(h => ({
      quadro_aula_id: quadro.id,
      dia_semana: h.dia_semana,
      horario_inicial: h.horario_inicial,
      horario_final: h.horario_final,
      disciplina_id: h.disciplina_id || null,
      atividade_complementar_codigo: h.atividade_complementar_codigo || null,
      professor_id: h.professor_id || null,
    }))
    const { error: errH } = await supabase.from('quadro_aulas_horarios').insert(horariosInsert)
    if (errH) throw errH
  }

  const { data: turma } = await supabase.from('turmas').select('nome').eq('id', quadro.turma_id).maybeSingle()
  await registrarQuadro('criar', quadro.id, pessoaId, quadro.school_id, turma?.nome || null, null, quadro)

  return quadro
}

async function horariosComFrequencia(horarioIds: string[]): Promise<Set<string>> {
  if (horarioIds.length === 0) return new Set()
  const { data, error } = await supabase
    .from('academico_frequencias_aula')
    .select('horario_id')
    .in('horario_id', horarioIds)
  if (error) throw error
  return new Set((data || []).map(item => item.horario_id).filter(Boolean) as string[])
}

async function sincronizarHorarios(quadroId: string, horarios: HorarioRow[]) {
  const { data: atuais, error: atuaisError } = await supabase
    .from('quadro_aulas_horarios')
    .select('id, dia_semana, horario_inicial, horario_final, disciplina_id, atividade_complementar_codigo, professor_id')
    .eq('quadro_aula_id', quadroId)
    .eq('ativo', true)
  if (atuaisError) throw atuaisError

  const atuaisPorChave = new Map<string, HorarioRow & { id: string }>()
  for (const atual of atuais || []) {
    atuaisPorChave.set(
      chaveHorario(atual.dia_semana, atual.horario_inicial, atual.horario_final),
      atual as HorarioRow & { id: string }
    )
  }

  const desejados = new Map<string, HorarioRow>()
  for (const horario of horarios) {
    const inicio = normalizarHorario(horario.horario_inicial)
    const fim = normalizarHorario(horario.horario_final)
    const temItem = !!horario.disciplina_id || !!horario.atividade_complementar_codigo
    if (!temItem || !inicio || !fim || fim <= inicio) continue
    const key = chaveHorario(horario.dia_semana, inicio, fim)
    if (!desejados.has(key)) {
      desejados.set(key, {
        ...horario,
        horario_inicial: inicio,
        horario_final: fim,
        disciplina_id: horario.disciplina_id || null,
        atividade_complementar_codigo: horario.atividade_complementar_codigo || null,
        professor_id: horario.professor_id || null,
      })
    }
  }

  const comFrequencia = await horariosComFrequencia([...atuaisPorChave.values()].map(item => item.id))
  const alteracoes: {
    id: string
    disciplina_id: string | null
    atividade_complementar_codigo: string | null
    professor_id: string | null
  }[] = []
  const remocoes: string[] = []

  for (const [key, atual] of atuaisPorChave) {
    const desejado = desejados.get(key)
    if (!desejado) {
      if (comFrequencia.has(atual.id)) {
        throw new Error('Não é possível alterar ou remover esta aula porque já existe frequência registrada no Diário de Classe. Exclua primeiro o registro de frequência.')
      }
      remocoes.push(atual.id)
      continue
    }

    const mudou = (atual.disciplina_id || null) !== (desejado.disciplina_id || null) ||
      (atual.atividade_complementar_codigo || null) !== (desejado.atividade_complementar_codigo || null) ||
      (atual.professor_id || null) !== (desejado.professor_id || null)

    if (mudou) {
      if (comFrequencia.has(atual.id)) {
        throw new Error('Não é possível alterar ou remover esta aula porque já existe frequência registrada no Diário de Classe. Exclua primeiro o registro de frequência.')
      }
      alteracoes.push({
        id: atual.id,
        disciplina_id: desejado.disciplina_id || null,
        atividade_complementar_codigo: desejado.atividade_complementar_codigo || null,
        professor_id: desejado.professor_id || null,
      })
    }

    desejados.delete(key)
  }

  for (const alteracao of alteracoes) {
    const { error } = await supabase
      .from('quadro_aulas_horarios')
      .update({
        disciplina_id: alteracao.disciplina_id,
        atividade_complementar_codigo: alteracao.atividade_complementar_codigo,
        professor_id: alteracao.professor_id,
      })
      .eq('id', alteracao.id)
    if (error) throw error
  }

  if (remocoes.length > 0) {
    const { error } = await supabase
      .from('quadro_aulas_horarios')
      .update({ ativo: false })
      .in('id', remocoes)
    if (error) throw error
  }

  if (desejados.size > 0) {
    const { error } = await supabase.from('quadro_aulas_horarios').insert(
      [...desejados.values()].map(horario => ({
        quadro_aula_id: quadroId,
        dia_semana: horario.dia_semana,
        horario_inicial: horario.horario_inicial,
        horario_final: horario.horario_final,
        disciplina_id: horario.disciplina_id || null,
        atividade_complementar_codigo: horario.atividade_complementar_codigo || null,
        professor_id: horario.professor_id || null,
      }))
    )
    if (error) throw error
  }
}

export async function updateQuadroAula(id: string, data: {
  data_inicial?: string
  data_final?: string
  tempo_aula_minutos?: number
  intervalos?: Intervalo[]
  status?: string
  ativo?: boolean
  horarios?: HorarioRow[]
}, pessoaId?: string | null) {
  await validarPermWrite('gestao-turmas.quadro-aulas', 'editar', pessoaId)

  const { data: anterior } = await supabase
    .from('quadro_aulas')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  if (!anterior) throw new Error('Quadro não encontrado')

  const { data: quadro } = await supabase
    .from('quadro_aulas')
    .select('turma_id, school_id')
    .eq('id', id)
    .maybeSingle()
  if (quadro?.turma_id) await garantirTurmaAberta(quadro.turma_id)

  const contexto = await getContextoCalendarioTurma(anterior.turma_id, anterior.school_id)
  const dataInicial = data.data_inicial ?? anterior.data_inicial
  const dataFinal = data.data_final ?? anterior.data_final
  const erroData = validarFaixaQuadro(dataInicial, dataFinal, {
    faixa: contexto.faixa,
    origem: contexto.origem,
  })
  if (erroData) throw new Error(erroData)

  const { horarios, ...updateData } = data

  if (Object.keys(updateData).length > 0) {
    const { error } = await supabase.from('quadro_aulas').update(updateData).eq('id', id)
    if (error) throw error
  }

  if (horarios !== undefined) {
    await sincronizarHorarios(id, horarios)
  }

  const { data: final } = await supabase
    .from('quadro_aulas')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  const info = await dadosQuadroAula(id)
  await registrarQuadro('editar', id, pessoaId, info.school_id || anterior?.school_id, info.nome || anterior?.nome, anterior, final)
}

export async function validarRemocaoAula(horarioId: string): Promise<ValidacaoRemocaoAula> {
  const { data, error } = await supabase
    .from('academico_frequencias_aula')
    .select('id')
    .eq('horario_id', horarioId)
    .limit(1)
  if (error) throw error
  if ((data?.length || 0) > 0) {
    return {
      bloqueado: true,
      motivo: 'Não é possível alterar ou remover esta aula porque já existe frequência registrada no Diário de Classe. Exclua primeiro o registro de frequência.',
    }
  }
  return { bloqueado: false }
}

export async function deleteQuadroAula(id: string, pessoaId?: string | null) {
  await validarPermWrite('gestao-turmas.quadro-aulas', 'excluir', pessoaId)

  const { data: anterior } = await supabase
    .from('quadro_aulas')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  const { error } = await supabase.from('quadro_aulas').delete().eq('id', id)
  if (error) throw error

  if (anterior) {
    const info = await dadosQuadroAula(id)
    await registrarQuadro('excluir', id, pessoaId, info.school_id || anterior.school_id, info.nome || anterior.nome, anterior, null)
  }
}

export async function toggleQuadroAulaAtivo(id: string, ativo: boolean, pessoaId?: string | null) {
  await validarPermWrite('gestao-turmas.quadro-aulas', 'editar', pessoaId)

  const { data: anterior } = await supabase
    .from('quadro_aulas')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  const { error } = await supabase.from('quadro_aulas').update({ ativo }).eq('id', id)
  if (error) throw error

  const { data: final } = await supabase
    .from('quadro_aulas')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (anterior) {
    const info = await dadosQuadroAula(id)
    await registrarQuadro('editar', id, pessoaId, info.school_id || anterior.school_id, info.nome || anterior.nome, anterior, final)
  }
}

// ------- Geração da grade -------

export type SlotGerado = {
  dia_semana: number
  horario_inicial: string
  horario_final: string
}

function parseTimeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}

function minutesToTimeStr(m: number): string {
  const h = Math.floor(m / 60)
  const min = m % 60
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`
}

export async function gerarGradeHorarios(
  turnos: { turno: string; horario_inicial: string; horario_final: string }[],
  diasFuncionamento: string[],
  tempoAulaMinutos: number,
  intervalos: Intervalo[]
): Promise<SlotGerado[]> {
  const diasNumeros = [...new Set(
    diasFuncionamento
      .map(dia => indiceDiaSemana(dia))
      .filter((dia): dia is number => dia !== null)
  )]

  if (diasNumeros.length === 0) return []

  if (tempoAulaMinutos < 1) return []

  const intervalosMin = intervalos.map(i => ({
    inicio: parseTimeToMinutes(i.hora_inicial),
    fim: parseTimeToMinutes(i.hora_final),
  }))

  // Ordenar intervalos
  intervalosMin.sort((a, b) => a.inicio - b.inicio)

  const slots: SlotGerado[] = []

  for (const turno of turnos) {
    const start = parseTimeToMinutes(turno.horario_inicial)
    const end = parseTimeToMinutes(turno.horario_final)

    let current = start

    while (current + tempoAulaMinutos <= end) {
      const slotEnd = current + tempoAulaMinutos

      // Verificar sobreposição com intervalos
      let overlapping = false
      for (const iv of intervalosMin) {
        if (current < iv.fim && slotEnd > iv.inicio) {
          // Slot cruza com intervalo: pular para o fim do intervalo
          current = iv.fim
          overlapping = true
          break
        }
      }

      if (overlapping) continue

      // Slot válido: criar para cada dia
      for (const dia of diasNumeros) {
        slots.push({
          dia_semana: dia,
          horario_inicial: minutesToTimeStr(current),
          horario_final: minutesToTimeStr(slotEnd),
        })
      }

      current = slotEnd
    }
  }

  return slots
}

// ------- Validação de conflitos -------

export type ConflitoInfo = {
  horario_inicial: string
  horario_final: string
  dia_semana: number
  professor_id: string
  professor_nome: string
  turma_id: string
  turma_nome: string
  quadro_aula_id: string
}

export async function validarConflitosProfessor(
  professorId: string,
  diaSemana: number,
  horarioInicial: string,
  horarioFinal: string,
  ignoreQuadroId?: string,
  // SPEC 030 FR-011: só conflita com quadros cuja vigência se sobrepõe a este período
  vigencia?: { dataInicial: string; dataFinal: string }
): Promise<ConflitoInfo[]> {
  const { data, error } = await supabase
    .from('quadro_aulas_horarios')
    .select(`
      horario_inicial, horario_final, dia_semana,
      professor:professor_id(nome_completo),
      quadro:quadro_aula_id!inner(
        id, turma_id, data_inicial, data_final, status, ativo,
        turma:turma_id(nome)
      )
    `)
    .eq('professor_id', professorId)
    .eq('dia_semana', diaSemana)
    .eq('ativo', true)
    .not('professor_id', 'is', null)

  if (error) throw error

  if (!data || data.length === 0) return []

  const currentStart = parseTimeToMinutes(horarioInicial)
  const currentEnd = parseTimeToMinutes(horarioFinal)
  const novaIni = vigencia?.dataInicial?.slice(0, 10)
  const novaFim = vigencia?.dataFinal?.slice(0, 10)

  const conflitos: ConflitoInfo[] = []

  for (const row of data as any[]) {
    if (ignoreQuadroId && row.quadro?.id === ignoreQuadroId) continue
    // SPEC 030 FR-011: ignora quadros inativos e sem sobreposição de vigência
    if (row.quadro?.ativo === false || row.quadro?.status === 'inativo') continue
    if (novaIni && novaFim) {
      const exIni = row.quadro?.data_inicial?.slice(0, 10)
      const exFim = row.quadro?.data_final?.slice(0, 10)
      if (exIni && exFim && (novaFim < exIni || novaIni > exFim)) continue
    }

    const existingStart = parseTimeToMinutes(row.horario_inicial)
    const existingEnd = parseTimeToMinutes(row.horario_final)

    // Verificar sobreposição
    if (currentStart < existingEnd && currentEnd > existingStart) {
      conflitos.push({
        horario_inicial: row.horario_inicial,
        horario_final: row.horario_final,
        dia_semana: row.dia_semana,
        professor_id: professorId,
        professor_nome: row.professor?.nome_completo || 'Desconhecido',
        turma_id: row.quadro?.turma_id,
        turma_nome: row.quadro?.turma?.nome || 'Desconhecida',
        quadro_aula_id: row.quadro?.id,
      })
    }
  }

  return conflitos
}

export async function validarSobreposicaoVigencia(
  turmaId: string,
  dataInicial: string,
  dataFinal: string,
  ignoreQuadroId?: string
): Promise<boolean> {
  let query = supabase
    .from('quadro_aulas')
    .select('id')
    .eq('turma_id', turmaId)
    .eq('ativo', true)
    .neq('status', 'inativo')

  if (ignoreQuadroId) query = query.neq('id', ignoreQuadroId)

  const { data, error } = await query

  if (error) throw error
  if (!data || data.length === 0) return false

  const newStart = new Date(dataInicial).getTime()
  const newEnd = new Date(dataFinal).getTime()

  for (const row of data) {
    const { data: qData } = await supabase
      .from('quadro_aulas')
      .select('data_inicial, data_final')
      .eq('id', row.id)
      .single()

    if (qData) {
      const existingStart = new Date(qData.data_inicial).getTime()
      const existingEnd = new Date(qData.data_final).getTime()

      if (newStart <= existingEnd && newEnd >= existingStart) {
        return true // há sobreposição
      }
    }
  }

  return false
}

// ------- Aulas Extras (SPEC 030) -------

export type AulaExtra = {
  id?: string
  horario_inicial: string
  horario_final: string
  disciplina_id: string | null
  atividade_complementar_codigo: string | null
  professor_id: string | null
}

export type DataExtra = {
  id: string
  quadro_aula_id: string
  data_aula: string
  intervalos: Intervalo[]
  aulas: AulaExtra[]
}

export async function getContextoCalendarioTurma(
  turmaId: string,
  schoolId?: string | null
): Promise<ContextoCalendarioTurma> {
  const { data: turma, error } = await supabase
    .from('turmas')
    .select('id, school_id, ano_letivo_id, etapa_ensino_id, dias_funcionamento')
    .eq('id', turmaId)
    .maybeSingle()

  if (error) throw error
  if (!turma || (schoolId && turma.school_id !== schoolId)) {
    throw new Error('Turma não encontrada')
  }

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
  if (etapaIds.size > 0) {
    const { data: etapas, error: etapasError } = await supabase
      .from('academico_etapas_ensino')
      .select('id, etapa_codigo')
      .in('id', [...etapaIds])
    if (etapasError) throw etapasError
    for (const etapa of etapas || []) {
      etapaRefs.add(String(etapa.id))
      if (etapa.etapa_codigo != null) etapaRefs.add(String(etapa.etapa_codigo))
    }
  }

  const anoLetivoId = turma.ano_letivo_id ? String(turma.ano_letivo_id) : null

  let anoLetivo: AnoLetivoFaixa = null
  if (anoLetivoId) {
    const { data: ano, error: anoError } = await supabase
      .from('academico_anos_letivos')
      .select('data_inicio, data_termino')
      .eq('id', anoLetivoId)
      .maybeSingle()
    if (anoError) throw anoError
    anoLetivo = ano ? { data_inicio: ano.data_inicio, data_termino: ano.data_termino } : null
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

  let eventos: EventoFaixa[] = []
  const calendarioIds = aplicaveis.map(calendario => calendario.id).filter(Boolean) as string[]
  if (calendarioIds.length > 0) {
    const { data, error: eventosError } = await supabase
      .from('academico_calendario_eventos')
      .select('data_inicio, data_termino, etapas')
      .in('calendario_id', calendarioIds)
      .eq('tipo', 'dia_letivo')
    if (eventosError) throw eventosError
    eventos = (data || []) as EventoFaixa[]
  }

  const diasFuncionamento = Array.isArray(turma.dias_funcionamento)
    ? turma.dias_funcionamento.map((dia: string) => String(dia))
    : []

  return {
    turmaId,
    schoolId: turma.school_id || null,
    anoLetivoId,
    etapaIds: [...etapaIds],
    faixa: resolucao.faixa,
    origem: resolucao.origem,
    temSabadoTurma: temDiaSemana(diasFuncionamento, 6),
    sabadosLetivos: listarSabadosLetivos(eventos, etapaRefs, resolucao.faixa),
  }
}

export async function getDiasExtrasDoCalendario(
  turmaId: string,
  dataInicial?: string,
  dataFinal?: string,
  schoolId?: string | null
): Promise<string[]> {
  const contexto = await getContextoCalendarioTurma(turmaId, schoolId)
  if (!contexto.temSabadoTurma) return []

  const inicio = normalizarData(dataInicial)
  const fim = normalizarData(dataFinal)

  return contexto.sabadosLetivos.filter(data => {
    if (inicio && data < inicio) return false
    if (fim && data > fim) return false
    return true
  })
}

export async function getExtrasDoQuadro(quadroId: string): Promise<DataExtra[]> {
  const { data: datas, error } = await supabase
    .from('quadro_aulas_datas_extras')
    .select('*')
    .eq('quadro_aula_id', quadroId)
    .order('data_aula')

  if (error) {
    if ((error as any)?.code === '42P01' || (error as any)?.message?.includes?.('does not exist')) return []
    throw error
  }
  if (!datas?.length) return []

  const { data: horarios } = await supabase
    .from('quadro_aulas_extras_horarios')
    .select('*, disciplina:disciplina_id(academico_disciplinas(nome)), professor:professor_id(nome_completo)')
    .in('data_extra_id', datas.map(d => d.id))
    .eq('ativo', true)
    .order('horario_inicial')

  const porData = new Map<string, any[]>()
  for (const h of horarios || []) {
    const arr = porData.get(h.data_extra_id) || []
    arr.push(h)
    porData.set(h.data_extra_id, arr)
  }

  return datas.map(d => ({
    id: d.id,
    quadro_aula_id: d.quadro_aula_id,
    data_aula: String(d.data_aula).slice(0, 10),
    intervalos: (d.intervalos || []) as Intervalo[],
    aulas: (porData.get(d.id) || []).map(h => ({
      id: h.id,
      horario_inicial: String(h.horario_inicial).slice(0, 5),
      horario_final: String(h.horario_final).slice(0, 5),
      disciplina_id: h.disciplina_id || null,
      atividade_complementar_codigo: h.atividade_complementar_codigo || null,
      professor_id: h.professor_id || null,
    })),
  }))
}

export async function saveExtrasDoQuadro(
  quadroId: string,
  extras: { data_aula: string; intervalos?: Intervalo[]; aulas: AulaExtra[] }[],
  pessoaId?: string | null
) {
  await validarPermWrite('gestao-turmas.quadro-aulas', 'editar', pessoaId)

  const { data: quadro } = await supabase
    .from('quadro_aulas')
    .select('turma_id, school_id')
    .eq('id', quadroId)
    .maybeSingle()
  if (!quadro) throw new Error('Quadro não encontrado')
  await garantirTurmaAberta(quadro.turma_id)

  const { data: anteriores } = await supabase
    .from('quadro_aulas_datas_extras')
    .select('id, data_aula')
    .eq('quadro_aula_id', quadroId)
  const porData = new Map((anteriores || []).map(a => [String(a.data_aula).slice(0, 10), a.id]))

  const MSG_BLOQUEIO = 'Não é possível alterar ou remover esta aula extra porque já existe frequência registrada no Diário de Classe. Exclua primeiro o registro de frequência.'

  const chaveAulaExtra = (h: {
    horario_inicial: string
    horario_final: string
    disciplina_id?: string | null
    atividade_complementar_codigo?: string | null
  }) =>
    `${String(h.horario_inicial).slice(0, 5)}|${String(h.horario_final).slice(0, 5)}|${h.disciplina_id || ''}|${h.atividade_complementar_codigo || ''}`

  for (const ex of extras) {
    const dataAula = ex.data_aula.slice(0, 10)
    let dataExtraId = porData.get(dataAula)

    if (!dataExtraId) {
      const { data: novo, error } = await supabase
        .from('quadro_aulas_datas_extras')
        .insert({ quadro_aula_id: quadroId, data_aula: dataAula, intervalos: ex.intervalos || [] })
        .select('id')
        .single()
      if (error) throw error
      dataExtraId = novo.id
    } else {
      const { error } = await supabase
        .from('quadro_aulas_datas_extras')
        .update({ intervalos: ex.intervalos || [] })
        .eq('id', dataExtraId)
      if (error) throw error
    }

    const { data: atuais } = await supabase
      .from('quadro_aulas_extras_horarios')
      .select('id, horario_inicial, horario_final, disciplina_id, atividade_complementar_codigo, professor_id')
      .eq('data_extra_id', dataExtraId)
      .eq('ativo', true)

    const atuaisPorChave = new Map<string, NonNullable<typeof atuais>[number]>()
    for (const atual of atuais || []) atuaisPorChave.set(chaveAulaExtra(atual), atual)

    const validas = (ex.aulas || []).filter(a =>
      a.horario_inicial && a.horario_final && a.horario_final > a.horario_inicial &&
      (a.disciplina_id || a.atividade_complementar_codigo)
    )

    const vistos = new Set<string>()

    for (const aula of validas) {
      const chave = chaveAulaExtra(aula)
      if (vistos.has(chave)) continue
      vistos.add(chave)
      const atual = atuaisPorChave.get(chave)

      if (!atual) {
        const { error } = await supabase.from('quadro_aulas_extras_horarios').insert({
          data_extra_id: dataExtraId,
          horario_inicial: aula.horario_inicial.slice(0, 5),
          horario_final: aula.horario_final.slice(0, 5),
          disciplina_id: aula.disciplina_id || null,
          atividade_complementar_codigo: aula.atividade_complementar_codigo || null,
          professor_id: aula.professor_id || null,
        })
        if (error) throw error
        continue
      }

      const mesmoProfessor = (atual.professor_id || null) === (aula.professor_id || null)
      if (mesmoProfessor) continue

      const comFrequencia = await horariosComFrequencia([String(atual.id)])
      if (comFrequencia.has(String(atual.id))) throw new Error(MSG_BLOQUEIO)

      const { error } = await supabase
        .from('quadro_aulas_extras_horarios')
        .update({ professor_id: aula.professor_id || null })
        .eq('id', atual.id)
      if (error) throw error
    }

    const remover = (atuais || [])
      .filter(a => !vistos.has(chaveAulaExtra(a)))
      .map(a => String(a.id))

    if (remover.length > 0) {
      const comFrequencia = await horariosComFrequencia(remover)
      if (comFrequencia.size > 0) throw new Error(MSG_BLOQUEIO)

      const { error } = await supabase
        .from('quadro_aulas_extras_horarios')
        .update({ ativo: false })
        .in('id', remover)
      if (error) throw error
    }
  }

  const info = await dadosQuadroAula(quadroId)
  await registrarQuadro('editar', quadroId, pessoaId, info.school_id || quadro.school_id, info.nome || null, null, { aulas_extras: extras.length })
}

/**
 * Remove um bloco de data extra. SPEC 030 FR-014:
 * com frequência lançada → bloqueia (throws); sem → remove (UI confirma antes).
 */
export async function removerDataExtra(dataExtraId: string, pessoaId?: string | null) {
  await validarPermWrite('gestao-turmas.quadro-aulas', 'editar', pessoaId)

  const { data: bloco } = await supabase
    .from('quadro_aulas_datas_extras')
    .select('id, data_aula, quadro_aula_id, quadro:quadro_aula_id!inner(turma_id)')
    .eq('id', dataExtraId)
    .maybeSingle()

  if (!bloco) throw new Error('Data extra não encontrada')
  const turmaId = (bloco.quadro as any)?.turma_id
  const dataAula = String(bloco.data_aula).slice(0, 10)
  if (turmaId) await garantirTurmaAberta(turmaId)

  const [freqAula, freqDia] = await Promise.all([
    supabase.from('academico_frequencias_aula').select('id').eq('turma_id', turmaId).eq('data_aula', dataAula).limit(1),
    supabase.from('academico_frequencias_dia').select('id').eq('turma_id', turmaId).eq('dia_letivo', dataAula).limit(1),
  ])
  if ((freqAula.data?.length || 0) > 0 || (freqDia.data?.length || 0) > 0) {
    throw new Error('Não é possível remover esta data porque já existe frequência registrada para este dia. Exclua primeiro o registro de frequência no Diário de Classe.')
  }

  const { error } = await supabase.from('quadro_aulas_datas_extras').delete().eq('id', dataExtraId)
  if (error) throw error

  const info = await dadosQuadroAula(bloco.quadro_aula_id)
  await registrarQuadro('editar', bloco.quadro_aula_id, pessoaId, info.school_id, info.nome || null, null, { data_extra_removida: dataAula })
}

// ------- Turmas para select -------

export async function getTurmasAtivas(schoolId: string | null) {
  let query = supabase
    .from('turmas')
    .select('id, nome, codigo_inep, turnos, dias_funcionamento')
    .eq('ativo', true)
    .order('nome')

  if (schoolId) query = query.eq('school_id', schoolId)

  const { data, error } = await query
  if (error) throw error
  return data as any[]
}

export async function getItensQuadroDaTurma(turmaId: string): Promise<ItensQuadroTurma> {
  const { data: turma, error } = await supabase
    .from('turmas')
    .select('tipos_turma, atividade_complementar_1, atividade_complementar_2, atividade_complementar_3, atividade_complementar_4, atividade_complementar_5, atividade_complementar_6')
    .eq('id', turmaId)
    .maybeSingle()

  if (error) throw error

  const tipos = Array.isArray(turma?.tipos_turma) ? turma.tipos_turma.map(String) : []
  const complementarPura = tipos.length === 1 && tipos[0] === 'Atividade Complementar'

  if (complementarPura) {
    const campos = turma as Record<string, unknown> | null
    const codigos = [...new Set(
      [1, 2, 3, 4, 5, 6]
        .map(n => campos?.[`atividade_complementar_${n}`])
        .filter((codigo): codigo is string => typeof codigo === 'string' && codigo.length > 0)
    )]

    return {
      tipo: 'atividade',
      itens: codigos.map(codigo => ({
        id: codigo,
        nome: getAtividadeByCodigo(codigo)?.nome || `Atividade ${codigo}`,
        nomeAbreviado: null,
        tipo: 'atividade',
      })),
    }
  }

  const disciplinas = await getDisciplinasDaTurma(turmaId)
  return {
    tipo: 'disciplina',
    itens: disciplinas.map(d => ({
      id: String(d.matriz_disciplina_id),
      nome: d.academico_matriz_disciplinas?.academico_disciplinas?.nome || 'Sem nome',
      nomeAbreviado: d.academico_matriz_disciplinas?.academico_disciplinas?.nome_abreviado || null,
      tipo: 'disciplina',
    })),
  }
}

export async function getDisciplinasDaTurma(turmaId: string) {
  const { data, error } = await supabase
    .from('turmas_disciplinas')
    .select('*, academico_matriz_disciplinas(disciplina_id, academico_disciplinas(nome, nome_abreviado))')
    .eq('turma_id', turmaId)

  if (error) throw error
  return data as any[]
}

export async function getProfessoresDaTurma(turmaId: string) {
  const { data, error } = await supabase
    .from('turmas_profissionais')
    .select('*, people(nome_completo, codigo_pessoa)')
    .eq('turma_id', turmaId)
    .eq('ativo', true)

  if (error) throw error
  return data as any[]
}

export async function getAnosLetivosAtivos(schoolId: string | null) {
  let query = supabase
    .from('academico_anos_letivos')
    .select('id, descricao, data_inicio, data_termino, status')
    .order('descricao', { ascending: false })

  if (schoolId) query = query.eq('school_id', schoolId)

  const { data, error } = await query
  if (error) throw error
  return data as any[]
}
