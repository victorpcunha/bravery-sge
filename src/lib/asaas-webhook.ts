// Processamento server-only de eventos de webhook do Asaas (spec 055).
// Módulo neutro (sem 'use server') consumido pela rota pública e pela action de reprocessamento.

import { getSupabaseAdmin } from '@/lib/auth'
import { registrarAuditoria } from '@/lib/auditoria'
import {
  escolherDataPagamento,
  statusPago,
  statusProblematicoEstornoChargeback,
} from '@/lib/asaas-status'
import { hojeISO } from '@/lib/faturamento-calculo'

const supabase = getSupabaseAdmin()

const STATUS_POR_EVENTO: Record<string, string> = {
  PAYMENT_CREATED: 'PENDING',
  PAYMENT_UPDATED: 'PENDING',
  PAYMENT_RECEIVED: 'RECEIVED',
  PAYMENT_CONFIRMED: 'CONFIRMED',
  PAYMENT_RECEIVED_IN_CASH: 'RECEIVED_IN_CASH',
  PAYMENT_OVERDUE: 'OVERDUE',
  PAYMENT_DELETED: 'DELETED',
  PAYMENT_REFUNDED: 'REFUNDED',
  PAYMENT_REFUND_REQUESTED: 'REFUND_REQUESTED',
  PAYMENT_REFUND_IN_PROGRESS: 'REFUND_IN_PROGRESS',
  PAYMENT_CHARGEBACK_REQUESTED: 'CHARGEBACK_REQUESTED',
  PAYMENT_CHARGEBACK_DISPUTE: 'CHARGEBACK_DISPUTE',
  PAYMENT_AWAITING_CHARGEBACK_REVERSAL: 'AWAITING_CHARGEBACK_REVERSAL',
  PAYMENT_AWAITING_RISK_ANALYSIS: 'AWAITING_RISK_ANALYSIS',
  PAYMENT_DUNNING_REQUESTED: 'DUNNING_REQUESTED',
  PAYMENT_DUNNING_RECEIVED: 'DUNNING_RECEIVED',
}

function erroSanitizado(err: unknown): string {
  if (err instanceof Error) return (err.message || 'Erro ao processar evento').slice(0, 500)
  return 'Erro ao processar evento'
}

function resolverStatus(evento: string, payment: any): string | null {
  const statusPagamento = payment?.status ? String(payment.status) : null
  if (statusPagamento) return statusPagamento
  if (STATUS_POR_EVENTO[evento]) return STATUS_POR_EVENTO[evento]
  return null
}

export async function processarEventoWebhookAsaas(
  eventoId: string,
  opts?: { forcar?: boolean }
): Promise<void> {
  const { data: evento, error: erroEvento } = await supabase
    .from('faturamento_asaas_eventos_webhook')
    .select('*')
    .eq('id', eventoId)
    .maybeSingle()
  if (erroEvento || !evento) return
  if (
    !opts?.forcar &&
    (evento.situacao === 'processado' || evento.situacao === 'ignorado')
  ) {
    return
  }

  try {
    const payload = (evento.payload || {}) as any
    const payment = payload.payment || payload
    const paymentId: string | null = payment?.id ? String(payment.id) : evento.asaas_payment_id || null
    const externalReference: string | null = payment?.externalReference
      ? String(payment.externalReference)
      : null
    const nomeEvento: string = String(evento.evento || payload.event || '')

    type MensalidadeRow = {
      id: string
      plano_id: string
      situacao: string
      asaas_payment_id: string | null
      asaas_ambiente: string | null
      asaas_status: string | null
      invoice_url: string | null
    }
    let mensalidade: MensalidadeRow | null = null

    // (spec 057) Evento de cobrança antecipada consolidada: grupo tem precedência
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    type GrupoRow = {
      id: string
      school_id: string
      plano_id: string
      situacao: string
      asaas_payment_id: string | null
      asaas_status: string | null
      invoice_url: string | null
      asaas_billing_type: string | null
      valor_final: number | string
      desconto_valor: number | string | null
    }
    let grupo: GrupoRow | null = null
    if (paymentId) {
      const { data } = await supabase
        .from('faturamento_cobrancas_antecipadas')
        .select(
          'id, school_id, plano_id, situacao, asaas_payment_id, asaas_status, invoice_url, asaas_billing_type, valor_final, desconto_valor'
        )
        .eq('asaas_payment_id', paymentId)
        .limit(1)
        .maybeSingle()
      if (data) grupo = data as GrupoRow
    }
    if (!grupo && externalReference && uuidRegex.test(externalReference)) {
      const { data } = await supabase
        .from('faturamento_cobrancas_antecipadas')
        .select(
          'id, school_id, plano_id, situacao, asaas_payment_id, asaas_status, invoice_url, asaas_billing_type, valor_final, desconto_valor'
        )
        .eq('id', externalReference)
        .limit(1)
        .maybeSingle()
      if (data) grupo = data as GrupoRow
    }

    if (grupo) {
      const status = resolverStatus(nomeEvento, payment)
      const agora = new Date().toISOString()
      const pagamentoConfirmado = Boolean(status && statusPago(status))
      const removida = status === 'DELETED' || nomeEvento === 'PAYMENT_DELETED'
      const problematico = Boolean(status && statusProblematicoEstornoChargeback(status))
      const updateGrupo: Record<string, unknown> = { updated_at: agora }

      if (status) {
        updateGrupo.asaas_status = status
        updateGrupo.sincronizado_em = agora
      }
      if (payment?.invoiceUrl) updateGrupo.invoice_url = payment.invoiceUrl
      if (payment?.billingType) updateGrupo.asaas_billing_type = payment.billingType

      if (pagamentoConfirmado) {
        if (grupo.situacao !== 'paga') {
          updateGrupo.situacao = 'paga'
        }
        updateGrupo.erro = null
        updateGrupo.sincronizado_em = agora
        const pagoEm = escolherDataPagamento(payment, hojeISO())
        const { data: vinculadas } = await supabase
          .from('faturamento_mensalidades')
          .select('id, situacao')
          .eq('cobranca_antecipada_id', grupo.id)
        for (const m of (vinculadas || []) as Array<{ id: string; situacao: string }>) {
          if (m.situacao === 'pago') continue
          await supabase
            .from('faturamento_mensalidades')
            .update({
              situacao: 'pago',
              pago_em: pagoEm,
              forma_baixa: 'Asaas',
              baixa_por: null,
              asaas_status: status,
              invoice_url: payment?.invoiceUrl || grupo.invoice_url || null,
              sincronizado_em: agora,
            })
            .eq('id', m.id)
            .eq('situacao', 'pendente')
        }
      } else if (removida) {
        if (grupo.situacao !== 'paga') {
          updateGrupo.situacao = 'cancelada'
          updateGrupo.erro = null
          await supabase
            .from('faturamento_mensalidades')
            .update({ cobranca_antecipada_id: null })
            .eq('cobranca_antecipada_id', grupo.id)
        }
      } else if (problematico) {
        const { data: vinculadas } = await supabase
          .from('faturamento_mensalidades')
          .select('id')
          .eq('cobranca_antecipada_id', grupo.id)
        for (const m of (vinculadas || []) as Array<{ id: string }>) {
          await supabase
            .from('faturamento_mensalidades')
            .update({
              asaas_status: status,
              sincronizado_em: agora,
              ...(payment?.invoiceUrl ? { invoice_url: payment.invoiceUrl } : {}),
            })
            .eq('id', m.id)
        }
      } else if (!grupo.asaas_payment_id && paymentId) {
        updateGrupo.asaas_payment_id = paymentId
        if (grupo.situacao === 'pendente' || grupo.situacao === 'preparando') {
          updateGrupo.situacao = 'enviada'
        }
      }

      const { error: erroGrupo } = await supabase
        .from('faturamento_cobrancas_antecipadas')
        .update(updateGrupo)
        .eq('id', grupo.id)
      if (erroGrupo) throw new Error('Não foi possível atualizar a cobrança antecipada')

      await supabase
        .from('faturamento_asaas_eventos_webhook')
        .update({
          situacao: 'processado',
          erro: null,
          processado_em: agora,
          school_id: grupo.school_id || evento.school_id || null,
          asaas_payment_id: paymentId,
        })
        .eq('id', evento.id)

      await registrarAuditoria({
        school_id: grupo.school_id || evento.school_id || null,
        pessoa_id: null,
        modulo: 'Faturamento',
        entidade: 'faturamento_cobrancas_antecipadas',
        entidade_id: grupo.id,
        registro_nome: null,
        acao: 'editar',
        dados_novos: {
          operacao: pagamentoConfirmado
            ? 'cobranca_antecipada_paga'
            : removida
              ? 'cobranca_antecipada_cancelada_webhook'
              : 'webhook_asaas_cobranca_antecipada',
          evento: nomeEvento,
          asaas_payment_id: paymentId,
          status_asaas: status,
          situacao_grupo: updateGrupo.situacao || grupo.situacao,
          valor_final: Number(grupo.valor_final) || 0,
          desconto_valor: Number(grupo.desconto_valor) || 0,
        },
      })
      return
    }

    if (paymentId) {
      const { data } = await supabase
        .from('faturamento_mensalidades')
        .select('id, plano_id, situacao, asaas_payment_id, asaas_ambiente, asaas_status, invoice_url')
        .eq('asaas_payment_id', paymentId)
        .limit(1)
        .maybeSingle()
      if (data) mensalidade = data as MensalidadeRow
    }

    // Fallback/reconciliação: cobrança criada no Asaas sem persistência local do payment_id
    if (!mensalidade && externalReference) {
      const { data } = await supabase
        .from('faturamento_mensalidades')
        .select('id, plano_id, situacao, asaas_payment_id, asaas_ambiente, asaas_status, invoice_url')
        .eq('id', externalReference)
        .maybeSingle()
      if (data) {
        const row = data as MensalidadeRow
        if (!row.asaas_payment_id || row.asaas_payment_id === paymentId) {
          mensalidade = row
        }
      }
    }

    if (!mensalidade) {
      await supabase
        .from('faturamento_asaas_eventos_webhook')
        .update({
          situacao: 'ignorado',
          erro: 'Cobrança não encontrada para o evento',
          processado_em: new Date().toISOString(),
        })
        .eq('id', evento.id)
      await registrarAuditoria({
        school_id: evento.school_id || null,
        pessoa_id: null,
        modulo: 'Faturamento',
        entidade: 'faturamento_asaas_eventos_webhook',
        entidade_id: evento.id,
        registro_nome: evento.asaas_event_id,
        acao: 'editar',
        dados_novos: {
          operacao: 'webhook_asaas_ignorado',
          evento: nomeEvento,
          asaas_payment_id: paymentId,
          motivo: 'Cobrança não encontrada',
        },
      })
      return
    }

    const { data: plano } = await supabase
      .from('faturamento_planos')
      .select('school_id')
      .eq('id', mensalidade.plano_id)
      .maybeSingle()

    const status = resolverStatus(nomeEvento, payment)
    const agora = new Date().toISOString()
    const update: Record<string, unknown> = {
      asaas_status: status,
      sincronizado_em: agora,
    }
    if (!mensalidade.asaas_payment_id && paymentId) update.asaas_payment_id = paymentId
    if (payment?.invoiceUrl) update.invoice_url = payment.invoiceUrl
    if (payment?.billingType) update.asaas_billing_type = payment.billingType

    if (status && statusPago(status)) {
      if (mensalidade.situacao !== 'pago') {
        update.situacao = 'pago'
        update.pago_em = escolherDataPagamento(payment, hojeISO())
        update.forma_baixa = 'Asaas'
        update.baixa_por = null
      }
    } else if (status === 'DELETED' || nomeEvento === 'PAYMENT_DELETED') {
      update.asaas_status = 'DELETED'
    } else if (status && statusProblematicoEstornoChargeback(status)) {
      // Preserva histórico/pagamento local; estado externo problemático fica visível e gera pendência
      update.asaas_status = status
    }

    const { error: erroMens } = await supabase
      .from('faturamento_mensalidades')
      .update(update)
      .eq('id', mensalidade.id)
    if (erroMens) throw new Error('Não foi possível atualizar a mensalidade')

    const schoolId = plano?.school_id || evento.school_id || null
    await supabase
      .from('faturamento_asaas_eventos_webhook')
      .update({
        situacao: 'processado',
        erro: null,
        processado_em: agora,
        school_id: schoolId,
        asaas_payment_id: paymentId,
      })
      .eq('id', evento.id)

    await registrarAuditoria({
      school_id: schoolId,
      pessoa_id: null,
      modulo: 'Faturamento',
      entidade: 'faturamento_mensalidades',
      entidade_id: mensalidade.id,
      acao: 'editar',
      dados_novos: {
        operacao: 'webhook_asaas',
        evento: nomeEvento,
        asaas_payment_id: paymentId,
        status_asaas: status,
        situacao_local: update.situacao || mensalidade.situacao,
      },
    })
  } catch (err) {
    const mensagem = erroSanitizado(err)
    await supabase
      .from('faturamento_asaas_eventos_webhook')
      .update({
        situacao: 'erro',
        erro: mensagem,
        processado_em: null,
      })
      .eq('id', evento.id)
      .then(() => undefined, () => undefined)
    throw err
  }
}
