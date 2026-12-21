import { timingSafeEqual } from 'node:crypto'
import { getSupabaseAdmin } from '@/lib/auth'
import { obterWebhookTokenAsaas } from '@/lib/asaas'
import { processarEventoWebhookAsaas } from '@/lib/asaas-webhook'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const supabase = getSupabaseAdmin()

function tokenValido(recebido: string, esperado: string): boolean {
  const a = Buffer.from(recebido)
  const b = Buffer.from(esperado)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

export async function POST(request: Request) {
  const esperado = obterWebhookTokenAsaas()
  if (!esperado) {
    return Response.json(
      { error: 'Webhook do Asaas não configurado' },
      { status: 503 }
    )
  }

  const recebido = request.headers.get('asaas-access-token') || ''
  if (!recebido || !tokenValido(recebido, esperado)) {
    return Response.json({ error: 'Não autorizado' }, { status: 401 })
  }

  let body: any
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'JSON inválido' }, { status: 400 })
  }

  if (!body || typeof body !== 'object' || typeof body.id !== 'string' || !body.id.trim()) {
    return Response.json({ error: 'Evento inválido: id ausente' }, { status: 400 })
  }

  const asaasEventId = body.id.trim()
  const evento = typeof body.event === 'string' ? body.event : 'DESCONHECIDO'
  const payment = body.payment && typeof body.payment === 'object' ? body.payment : null
  const asaasPaymentId =
    payment && typeof payment.id === 'string' ? payment.id : null

  const { data: inserido, error: erroInsert } = await supabase
    .from('faturamento_asaas_eventos_webhook')
    .insert({
      asaas_event_id: asaasEventId,
      evento,
      asaas_payment_id: asaasPaymentId,
      payload: body,
      situacao: 'recebido',
    })
    .select('id')
    .single()

  if (!erroInsert && inserido?.id) {
    const eventoId = inserido.id as string
    try {
      // Processa antes de responder: em produção o callback agendado via after()
      // não foi executado e o evento ficava preso em "recebido".
      await processarEventoWebhookAsaas(eventoId)
    } catch {
      return Response.json({ error: 'Falha ao processar evento' }, { status: 500 })
    }
    return Response.json({ received: true })
  }

  if ((erroInsert as { code?: string } | null)?.code !== '23505') {
    return Response.json({ error: 'Falha ao registrar evento' }, { status: 500 })
  }

  const { data: existente, error: erroSelect } = await supabase
    .from('faturamento_asaas_eventos_webhook')
    .select('id, situacao')
    .eq('asaas_event_id', asaasEventId)
    .maybeSingle()

  if (erroSelect || !existente) {
    return Response.json({ error: 'Falha ao consultar evento' }, { status: 500 })
  }

  if (existente.situacao === 'processado' || existente.situacao === 'ignorado') {
    return Response.json({ received: true, duplicate: true })
  }

  // Reabre evento em erro (ou recebido que não concluiu) para nova tentativa — o Asaas é at-least-once
  const { error: erroReset } = await supabase
    .from('faturamento_asaas_eventos_webhook')
    .update({ situacao: 'recebido', erro: null, processado_em: null })
    .eq('id', existente.id)
  if (erroReset) {
    return Response.json({ error: 'Falha ao reabrir evento' }, { status: 500 })
  }

  const eventoId = existente.id as string
  try {
    await processarEventoWebhookAsaas(eventoId)
  } catch {
    return Response.json({ error: 'Falha ao processar evento' }, { status: 500 })
  }
  return Response.json({ received: true, reprocessando: true })
}
