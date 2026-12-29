import { getSupabaseClient } from '@/lib/auth'

export type AreaConhecimento = {
  id: string
  nome: string
  tipo_ensino: 'fundamental' | 'medio'
  descricao: string | null
  competencias_count?: number
}

export type Competencia = {
  id: string
  area_id: string
  codigo: string
  descricao: string
}

export async function getAreasConhecimento(tipoEnsino: 'fundamental' | 'medio'): Promise<AreaConhecimento[]> {
  const supabase = getSupabaseClient()
  
  const { data: areas } = await supabase
    .from('bncc_areas_conhecimento')
    .select(`
      id,
      nome,
      tipo_ensino,
      descricao
    `)
    .eq('tipo_ensino', tipoEnsino)
    .order('nome')
  
  if (!areas) return []

  const areasComContagem = await Promise.all(
    areas.map(async (area) => {
      const { count } = await supabase
        .from('bncc_competencias')
        .select('*', { count: 'exact', head: true })
        .eq('area_id', area.id)
      
      return { ...area, competencias_count: count || 0 } as AreaConhecimento
    })
  )

  return areasComContagem
}

export async function getCompetencias(areaId: string): Promise<Competencia[]> {
  const supabase = getSupabaseClient()
  
  const { data } = await supabase
    .from('bncc_competencias')
    .select('*')
    .eq('area_id', areaId)
    .order('codigo')
  
  return data || []
}

export type HabilidadeMedio = {
  codigo: string
  descricao: string
  area_id: string
  competencia_codigo: string
  campo_atuacao?: string | null
}

export async function getHabilidadesPorCompetencia(competenciaId: string): Promise<HabilidadeMedio[]> {
  const supabase = getSupabaseClient()

  // Get competence info
  const { data: competencia } = await supabase
    .from('bncc_competencias')
    .select('area_id, codigo')
    .eq('id', competenciaId)
    .single()

  if (!competencia) return []

  // Vínculos oficiais (N:N) via junction table; mantém fallback legado
  const { data: vinculos } = await supabase
    .from('bncc_competencia_habilidades')
    .select('habilidade_id')
    .eq('competencia_id', competenciaId)

  const vinculosRows = (vinculos || []) as { habilidade_id: string }[]
  const habilidadeIds = [...new Set(vinculosRows.map(v => v.habilidade_id).filter(Boolean))]
  let habilidades: HabilidadeMedio[] = []
  if (habilidadeIds.length > 0) {
    const { data } = await supabase
      .from('bncc_habilidades_medio')
      .select('*')
      .in('id', habilidadeIds)
      .order('codigo')
    habilidades = (data || []) as HabilidadeMedio[]
  } else {
    const { data } = await supabase
      .from('bncc_habilidades_medio')
      .select('*')
      .eq('area_id', competencia.area_id)
      .eq('competencia_codigo', competencia.codigo)
      .order('codigo')
    habilidades = (data || []) as HabilidadeMedio[]
  }

  const vistos = new Set<string>()
  return habilidades.filter((h) => {
    if (vistos.has(h.codigo)) return false
    vistos.add(h.codigo)
    return true
  })
}

/**
 * Retorna, por código de habilidade do Ensino Médio, todos os códigos de
 * competências específicas oficiais vinculados (N:N).
 */
export async function getCompetenciasVinculadasPorHabilidade(codigos: string[]): Promise<Record<string, string[]>> {
  const result: Record<string, string[]> = {}
  const codigosUnicos = [...new Set((codigos || []).filter(Boolean))]
  if (codigosUnicos.length === 0) return result

  const supabase = getSupabaseClient()
  const habIdToCode: Record<string, string> = {}
  for (let i = 0; i < codigosUnicos.length; i += 200) {
    const chunk = codigosUnicos.slice(i, i + 200)
    const { data: habs } = await supabase
      .from('bncc_habilidades_medio')
      .select('id, codigo')
      .in('codigo', chunk)
    for (const h of (habs || []) as { id: string; codigo: string }[]) habIdToCode[h.id] = h.codigo
  }

  const habIds = Object.keys(habIdToCode)
  if (habIds.length === 0) return result

  const links: { habilidade_id: string; competencia_id: string }[] = []
  for (let i = 0; i < habIds.length; i += 200) {
    const chunk = habIds.slice(i, i + 200)
    const { data } = await supabase
      .from('bncc_competencia_habilidades')
      .select('habilidade_id, competencia_id')
      .in('habilidade_id', chunk)
    links.push(...((data || []) as { habilidade_id: string; competencia_id: string }[]))
  }
  const compIds = [...new Set(links.map(l => l.competencia_id).filter(Boolean))]
  if (compIds.length === 0) return result

  const compCodeById: Record<string, string> = {}
  for (let i = 0; i < compIds.length; i += 200) {
    const chunk = compIds.slice(i, i + 200)
    const { data: comps } = await supabase
      .from('bncc_competencias')
      .select('id, codigo')
      .in('id', chunk)
    for (const c of (comps || []) as { id: string; codigo: string }[]) compCodeById[c.id] = c.codigo
  }

  for (const l of links) {
    const codigoHab = habIdToCode[l.habilidade_id]
    const codigoComp = compCodeById[l.competencia_id]
    if (!codigoHab || !codigoComp) continue
    if (!result[codigoHab]) result[codigoHab] = []
    if (!result[codigoHab].includes(codigoComp)) result[codigoHab].push(codigoComp)
  }
  for (const k of Object.keys(result)) result[k].sort((a, b) => Number(a) - Number(b))
  return result
}
