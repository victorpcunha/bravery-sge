import { getSupabaseAdmin } from '@/lib/auth'

const supabase = getSupabaseAdmin()

function chunk<T>(items: T[], size: number): T[][] {
  const grupos: T[][] = []
  for (let i = 0; i < items.length; i += size) grupos.push(items.slice(i, i + size))
  return grupos
}

function adicionarHorario(mapa: Map<string, Set<string>>, quadroId: string, horarioId: string) {
  const set = mapa.get(quadroId) || new Set<string>()
  set.add(horarioId)
  mapa.set(quadroId, set)
}

export type AulaExtraConsulta = {
  id: string
  data_aula: string
  horario_inicial: string
  horario_final: string
  disciplina_id: string | null
}

export type ExtrasDoPeriodo = {
  datasComExtras: Set<string>
  aulas: AulaExtraConsulta[]
}

/**
 * IDs de horários ativos por quadro: grade (`quadro_aulas_horarios`) +
 * aulas extras (`quadro_aulas_extras_horarios`). Usado por Boletim/Rendimento
 * e pelas estatísticas do Diário para não ignorar frequência de extras.
 */
export async function carregarHorariosAtivosPorQuadro(
  quadroIds: string[]
): Promise<Map<string, Set<string>>> {
  const mapa = new Map<string, Set<string>>()
  const unicos = [...new Set(quadroIds.filter(Boolean))]
  if (!unicos.length) return mapa

  for (const grupo of chunk(unicos, 100)) {
    const { data: horarios, error } = await supabase
      .from('quadro_aulas_horarios')
      .select('id, quadro_aula_id')
      .in('quadro_aula_id', grupo)
      .eq('ativo', true)
    if (error) throw error
    for (const h of horarios || []) {
      adicionarHorario(mapa, String(h.quadro_aula_id), String(h.id))
    }
  }

  try {
    for (const grupo of chunk(unicos, 100)) {
      const { data: datas, error } = await supabase
        .from('quadro_aulas_datas_extras')
        .select('id, quadro_aula_id')
        .in('quadro_aula_id', grupo)
      if (error) throw error
      if (!datas?.length) continue

      const quadroPorData = new Map(datas.map(d => [String(d.id), String(d.quadro_aula_id)]))
      for (const dataGrupo of chunk([...quadroPorData.keys()], 100)) {
        const { data: extras, error: extrasError } = await supabase
          .from('quadro_aulas_extras_horarios')
          .select('id, data_extra_id')
          .in('data_extra_id', dataGrupo)
          .eq('ativo', true)
        if (extrasError) throw extrasError
        for (const h of extras || []) {
          const quadroId = quadroPorData.get(String(h.data_extra_id))
          if (quadroId) adicionarHorario(mapa, quadroId, String(h.id))
        }
      }
    }
  } catch {
    // Tabelas de extras ainda não aplicadas: considera apenas a grade.
  }

  return mapa
}

/**
 * Aulas extras ativas de um quadro dentro de um intervalo, com o conjunto de
 * datas que possuem pelo menos uma aula (qualquer disciplina). Datas extras
 * vazias não entram em `datasComExtras`.
 */
export async function carregarExtrasDoPeriodo(
  quadroId: string,
  dataInicio: string,
  dataFim: string
): Promise<ExtrasDoPeriodo> {
  const vazio: ExtrasDoPeriodo = { datasComExtras: new Set(), aulas: [] }
  if (!quadroId || !dataInicio || !dataFim) return vazio

  try {
    const { data: datas, error } = await supabase
      .from('quadro_aulas_datas_extras')
      .select('id, data_aula')
      .eq('quadro_aula_id', quadroId)
      .gte('data_aula', dataInicio)
      .lte('data_aula', dataFim)
    if (error) throw error
    if (!datas?.length) return vazio

    const dataPorId = new Map(datas.map(d => [String(d.id), String(d.data_aula).slice(0, 10)]))
    const datasComExtras = new Set<string>()
    const aulas: AulaExtraConsulta[] = []

    for (const dataGrupo of chunk([...dataPorId.keys()], 100)) {
      const { data: horarios, error: horariosError } = await supabase
        .from('quadro_aulas_extras_horarios')
        .select('id, horario_inicial, horario_final, disciplina_id, data_extra_id')
        .in('data_extra_id', dataGrupo)
        .eq('ativo', true)
        .order('horario_inicial')
      if (horariosError) throw horariosError

      for (const h of horarios || []) {
        const data = dataPorId.get(String(h.data_extra_id))
        if (!data) continue
        datasComExtras.add(data)
        aulas.push({
          id: String(h.id),
          data_aula: data,
          horario_inicial: String(h.horario_inicial).slice(0, 5),
          horario_final: String(h.horario_final).slice(0, 5),
          disciplina_id: h.disciplina_id || null,
        })
      }
    }

    aulas.sort((a, b) => a.data_aula.localeCompare(b.data_aula) || a.horario_inicial.localeCompare(b.horario_inicial))
    return { datasComExtras, aulas }
  } catch {
    return vazio
  }
}

/**
 * Resolve a disciplina de um horário da grade OU de uma aula extra,
 * validando que o horário pertence à turma informada.
 */
export async function resolverDisciplinaDoHorario(
  turmaId: string,
  horarioId: string
): Promise<{ disciplinaId: string } | { error: string }> {
  const { data: regular } = await supabase
    .from('quadro_aulas_horarios')
    .select('disciplina_id, quadro_aula_id')
    .eq('id', horarioId)
    .maybeSingle()

  if (regular?.disciplina_id) {
    const { data: quadro } = await supabase
      .from('quadro_aulas')
      .select('turma_id')
      .eq('id', regular.quadro_aula_id)
      .maybeSingle()
    if (!quadro || String(quadro.turma_id) !== turmaId) {
      return { error: 'Horário não pertence à turma' }
    }
    return { disciplinaId: String(regular.disciplina_id) }
  }

  try {
    const { data: extra } = await supabase
      .from('quadro_aulas_extras_horarios')
      .select('disciplina_id, ativo, data_extra_id')
      .eq('id', horarioId)
      .maybeSingle()

    if (extra?.ativo && extra.disciplina_id) {
      const { data: dataExtra } = await supabase
        .from('quadro_aulas_datas_extras')
        .select('quadro_aula_id')
        .eq('id', extra.data_extra_id)
        .maybeSingle()

      if (dataExtra?.quadro_aula_id) {
        const { data: quadro } = await supabase
          .from('quadro_aulas')
          .select('turma_id')
          .eq('id', dataExtra.quadro_aula_id)
          .maybeSingle()
        if (!quadro || String(quadro.turma_id) !== turmaId) {
          return { error: 'Horário não pertence à turma' }
        }
        return { disciplinaId: String(extra.disciplina_id) }
      }
    }
  } catch {
    // Tabelas de extras ausentes: mantém o erro genérico.
  }

  return { error: 'Horário sem disciplina vinculada' }
}
