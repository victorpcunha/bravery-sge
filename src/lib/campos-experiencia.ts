export type EtapaInfantil = {
  etapa_codigo?: number | null
  etapa_nome?: string | null
  etapa_tipo?: string | null
}

export type EtapaBnccInfantil = 'creche' | 'pre-escola'

export function normalizarTexto(valor: string | null | undefined): string {
  return (valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function ehEtapaInfantil(etapa: EtapaInfantil | null | undefined): boolean {
  if (!etapa) return false
  if (etapa.etapa_tipo === 'infantil') return true

  const codigo = Number(etapa.etapa_codigo)
  if (codigo === 1 || codigo === 2 || codigo === 3) return true

  const nome = normalizarTexto(etapa.etapa_nome)
  return nome.includes('educacao infantil')
    || nome.includes('creche')
    || nome.includes('pre escola')
    || nome.includes('infantil unificada')
}

export function etapasBnccDaMatriz(etapa: EtapaInfantil | null | undefined): EtapaBnccInfantil[] {
  if (!ehEtapaInfantil(etapa)) return []

  const codigo = Number(etapa?.etapa_codigo)
  if (codigo === 1) return ['creche']
  if (codigo === 2) return ['pre-escola']
  if (codigo === 3) return ['creche', 'pre-escola']

  const nome = normalizarTexto(etapa?.etapa_nome)
  if (nome.includes('unificada') || nome.includes('0 a 5')) {
    return ['creche', 'pre-escola']
  }

  const temCreche = nome.includes('creche')
  const temPreEscola = nome.includes('pre escola')
  if (temCreche && temPreEscola) return ['creche', 'pre-escola']
  if (temCreche) return ['creche']
  if (temPreEscola) return ['pre-escola']

  return []
}

export function campoBnccCorresponde(
  nomeOficial: string | null | undefined,
  campoBncc: string | null | undefined
): boolean {
  const oficial = normalizarTexto(nomeOficial)
  const alvo = normalizarTexto(campoBncc)
  if (!oficial || !alvo) return false
  return oficial === alvo || oficial.includes(alvo) || alvo.includes(oficial)
}

export function rotuloItemMatriz(
  item: {
    campo_experiencia_nome?: string | null
    academico_disciplinas?: { nome?: string | null } | null
    disciplina_id?: string | null
  } | null | undefined,
  fallback = 'Disciplina'
): string {
  return item?.campo_experiencia_nome
    || item?.academico_disciplinas?.nome
    || item?.disciplina_id
    || fallback
}

export function rotuloTituloModal(infantil: boolean, editando: boolean): string {
  if (!infantil) return `${editando ? 'Editar' : 'Adicionar'} Disciplina`
  return `${editando ? 'Editar' : 'Adicionar'} Campo de Experiência`
}
