'use client'

import { getDashboardFinanceiro } from '@/lib/actions/dashboard-financeiro'
import type { BlocoFinanceiro } from '@/lib/faturamento-periodo'
import type { DashboardFinanceiroData } from '@/lib/faturamento-tipos'

const TODOS_BLOCOS: BlocoFinanceiro[] = [
  'kpis',
  'serieMensal',
  'visaoGlobal',
  'vencidas',
  'proximosVencimentos',
  'pendenciaResponsavelFinanceiro',
]

const cache = new Map<string, DashboardFinanceiroData>()
const emVoo = new Map<string, Promise<DashboardFinanceiroData>>()

function chave(schoolId: string, pessoaId: string | null): string {
  return `${schoolId}|${pessoaId || ''}`
}

export function lerFinanceiroInicialCache(
  schoolId: string | null,
  pessoaId: string | null
): DashboardFinanceiroData | null {
  if (!schoolId) return null
  return cache.get(chave(schoolId, pessoaId)) || null
}

/**
 * Carrega (ou reaproveita) o recorte inicial do Financeiro. Compartilha a
 * mesma promessa entre o prefetch do Dashboard e a montagem da aba Financeiro,
 * evitando Server Actions duplicadas.
 */
export function carregarFinanceiroInicial(
  schoolId: string,
  pessoaId: string | null,
  opts?: { forcar?: boolean }
): Promise<DashboardFinanceiroData> {
  const k = chave(schoolId, pessoaId)
  if (!opts?.forcar) {
    const existente = cache.get(k)
    if (existente) return Promise.resolve(existente)
    const voo = emVoo.get(k)
    if (voo) return voo
  }
  const promessa = getDashboardFinanceiro(schoolId, pessoaId, {
    periodo: 'ano',
    tipo: 'todas',
    blocos: TODOS_BLOCOS,
  })
    .then((resultado) => {
      cache.set(k, resultado)
      return resultado
    })
    .finally(() => {
      if (emVoo.get(k) === promessa) emVoo.delete(k)
    })
  emVoo.set(k, promessa)
  return promessa
}
