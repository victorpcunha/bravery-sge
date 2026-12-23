// Disparo oportunista da fila Asaas via rota autenticada (fora da fila de Server Actions).
// A rota /api/asaas/fila valida o JWT do Supabase e as permissões no servidor.

import { getSupabaseClient } from '@/lib/auth'

type RespostaFila = {
  enfileiradas: number
  processadas: number
  sucesso: number
  falhas: number
  restantes: number
}

async function chamarRotaFila(
  schoolId?: string | null
): Promise<RespostaFila | null> {
  try {
    const { data } = await getSupabaseClient().auth.getSession()
    const token = data.session?.access_token
    if (!token) return null
    const res = await fetch('/api/asaas/fila', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ schoolId: schoolId || null, varrer: true }),
      cache: 'no-store',
    })
    if (!res.ok) return null
    return (await res.json()) as RespostaFila
  } catch {
    return null
  }
}

export async function dispararProcessamentoFilaAsaas(
  schoolId?: string | null,
  opts?: { ciclos?: number }
): Promise<RespostaFila | null> {
  const ciclos = Math.min(Math.max(opts?.ciclos || 3, 1), 5)
  let ultimo: RespostaFila | null = null
  for (let i = 0; i < ciclos; i++) {
    const r = await chamarRotaFila(schoolId)
    if (!r) return ultimo
    ultimo = ultimo
      ? {
          enfileiradas: ultimo.enfileiradas + r.enfileiradas,
          processadas: ultimo.processadas + r.processadas,
          sucesso: ultimo.sucesso + r.sucesso,
          falhas: ultimo.falhas + r.falhas,
          restantes: r.restantes,
        }
      : r
    if (r.restantes === 0) break
    if (r.processadas === 0 && r.enfileiradas === 0) break
  }
  return ultimo
}
