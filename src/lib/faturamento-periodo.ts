export const PERIODO_ANO = 'ano' as const

export type PeriodoReferencia = number | typeof PERIODO_ANO

export type DependenciaFinanceira = 'ano' | 'periodo' | 'tipo'

export type BlocoFinanceiro =
  | 'kpis'
  | 'serieMensal'
  | 'visaoGlobal'
  | 'vencidas'
  | 'proximosVencimentos'
  | 'pendenciaResponsavelFinanceiro'

/**
 * Matriz única de dependências dos filtros do Financeiro.
 * Usada pela UI para decidir skeletons e pelo teste de escopo.
 */
export const FINANCEIRO_DEPENDENCIAS: Record<BlocoFinanceiro, DependenciaFinanceira[]> = {
  kpis: ['ano', 'periodo', 'tipo'],
  serieMensal: ['ano', 'tipo'],
  visaoGlobal: ['ano', 'periodo'],
  vencidas: ['ano', 'periodo', 'tipo'],
  proximosVencimentos: ['ano', 'tipo'],
  pendenciaResponsavelFinanceiro: ['ano'],
}

export function periodoAfeta(
  bloco: BlocoFinanceiro,
  filtroAlterado: DependenciaFinanceira
): boolean {
  return FINANCEIRO_DEPENDENCIAS[bloco].includes(filtroAlterado)
}

export function normalizarPeriodo(valor: unknown): PeriodoReferencia {
  if (valor === PERIODO_ANO || valor === 'ano') return PERIODO_ANO
  const n = Number(valor)
  if (Number.isInteger(n) && n >= 1 && n <= 12) return n
  return new Date().getMonth() + 1
}

export function ehPeriodoAno(periodo: PeriodoReferencia): periodo is typeof PERIODO_ANO {
  return periodo === PERIODO_ANO
}

export function rotuloPeriodo(periodo: PeriodoReferencia, meses: string[]): string {
  if (ehPeriodoAno(periodo)) return 'Ano inteiro'
  return meses[periodo - 1] || String(periodo)
}

export function rotuloKpiPeriodo(periodo: PeriodoReferencia): 'mês' | 'ano' {
  return ehPeriodoAno(periodo) ? 'ano' : 'mês'
}
