export const SEM_REGISTROS = 'Sem registros'

export function fmtInt(valor: number | null | undefined): string {
  if (valor === null || valor === undefined) return '—'
  return new Intl.NumberFormat('pt-BR').format(valor)
}

export function fmtPercentual(valor: number | null | undefined): string {
  if (valor === null || valor === undefined) return SEM_REGISTROS
  return `${valor}%`
}

export function rotuloLancamentos(criterio: 'por_dia' | 'por_aula'): string {
  return criterio === 'por_aula' ? 'Aulas lançadas' : 'Dias lançados'
}
