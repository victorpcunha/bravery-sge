import { timingSafeEqual } from 'node:crypto'
import { processarFilaAsaas, varreduraEmissoesPendentes } from '@/lib/asaas-fila'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

function tokenValido(recebido: string, esperado: string): boolean {
  const a = Buffer.from(recebido)
  const b = Buffer.from(esperado)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

function recebidoToken(request: Request): string {
  const auth = (request.headers.get('authorization') || '').trim()
  if (auth.toLowerCase().startsWith('bearer ')) return auth.slice(7).trim()
  return (request.headers.get('x-cron-secret') || '').trim()
}

async function executarCiclo(request: Request) {
  const esperado = (process.env.CRON_SECRET || '').trim()
  if (!esperado) {
    return Response.json({ error: 'Cron não configurado' }, { status: 503 })
  }
  const recebido = recebidoToken(request)
  if (!recebido || !tokenValido(recebido, esperado)) {
    return Response.json({ error: 'Não autorizado' }, { status: 401 })
  }

  try {
    const varredura = await varreduraEmissoesPendentes({ limitePlanos: 2000 })
    const ciclo = await processarFilaAsaas({
      limiteItens: 30,
      orcamentoMs: 50000,
      origemAuditoria: 'cron',
    })
    return Response.json({
      enfileiradas: varredura.enfileiradas,
      processadas: ciclo.processadas,
      sucesso: ciclo.sucesso,
      falhas: ciclo.falhas,
      restantes: ciclo.restantes,
    })
  } catch {
    return Response.json({ error: 'Falha ao processar a fila' }, { status: 500 })
  }
}

export async function GET(request: Request) {
  return executarCiclo(request)
}

export async function POST(request: Request) {
  return executarCiclo(request)
}
