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

export async function dispararProcessamentoFilaAsaas(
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
