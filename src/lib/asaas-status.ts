// Helpers puros do domínio de sincronização Asaas (spec 055).
// Módulo neutro: sem 'use server' — apenas funções síncronas testáveis.

import { dataDisponibilidadeEnvio, estaProgramada, hojeISO } from './faturamento-calculo'
import type { SincronizacaoAsaas, StatusSincronizacaoAsaas } from './faturamento-tipos'

export const STATUS_ASAAS_PAGO = ['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH'] as const

export const STATUS_ASAAS_ESTORNO_CHARGEBACK = [
  'REFUNDED',
  'REFUND_REQUESTED',
  'REFUND_IN_PROGRESS',
  'CHARGEBACK_REQUESTED',
  'CHARGEBACK_DISPUTE',
  'AWAITING_CHARGEBACK_REVERSAL',
] as const

export const STATUS_ASAAS_OPERACIONAL = [
  'PENDING',
  'OVERDUE',
  'AWAITING_RISK_ANALYSIS',
  'DUNNING_REQUESTED',
  'DUNNING_RECEIVED',
] as const

export type StatusAsaas = string | null | undefined

export function statusPago(status: StatusAsaas): boolean {
  return Boolean(status && (STATUS_ASAAS_PAGO as readonly string[]).includes(status))
}

export function statusProblematicoEstornoChargeback(status: StatusAsaas): boolean {
  return Boolean(
    status && (STATUS_ASAAS_ESTORNO_CHARGEBACK as readonly string[]).includes(status)
  )
}

export function statusPermiteAtualizarOuCancelar(status: StatusAsaas): boolean {
  if (!status) return true
  if (statusPago(status)) return false
  if (statusProblematicoEstornoChargeback(status)) return false
  if (status === 'DELETED') return false
  return true
}

export const ROTULOS_SINCRONIZACAO_ASAAS: Record<SincronizacaoAsaas, string> = {
  nao_enviada: 'Não enviada',
  programada: 'Programada',
  preparando: 'Preparando fatura',
  enviada: 'Enviada ao Asaas',
  paga: 'Paga no Asaas',
  estornada_chargeback: 'Estornada/Chargeback',
  erro_sincronizacao: 'Erro de sincronização',
  removida: 'Removida no Asaas',
}

export function rotuloSincronizacaoAsaas(estado: SincronizacaoAsaas): string {
  return ROTULOS_SINCRONIZACAO_ASAAS[estado] || estado
}

export type MensalidadeSincronizacaoInput = {
  situacao: string
  asaas_payment_id?: string | null
  asaas_status?: string | null
  invoice_url?: string | null
  sincronizado_em?: string | null
  asaas_ambiente?: string | null
  vencimento?: string | null
}

export type OperacaoAbertaSincronizacao = {
  acao: 'enviar' | 'atualizar' | 'cancelar' | 'enviar_antecipada' | 'cancelar_antecipada'
  situacao: 'pendente' | 'processando' | 'erro' | 'concluida'
  erro?: string | null
}

export function derivarSincronizacaoAsaas(
  mensalidade: MensalidadeSincronizacaoInput,
  operacaoAberta?: OperacaoAbertaSincronizacao | null,
  hoje: string = hojeISO()
): StatusSincronizacaoAsaas {
  const paymentId = mensalidade.asaas_payment_id || null
  const status = mensalidade.asaas_status || null
  const opAberta =
    operacaoAberta && operacaoAberta.situacao !== 'concluida' ? operacaoAberta : null

  let estado: SincronizacaoAsaas
  let disponivelEm: string | null = null
  if (opAberta?.situacao === 'erro') {
    estado = 'erro_sincronizacao'
  } else if (!paymentId) {
    if (
      opAberta &&
      opAberta.acao === 'enviar' &&
      (opAberta.situacao === 'pendente' || opAberta.situacao === 'processando')
    ) {
      estado = 'preparando'
    } else if (mensalidade.situacao === 'pago') {
      // Mensalidade paga por cobrança antecipada consolidada (sem payment_id individual).
      estado = 'paga'
    } else if (
      mensalidade.situacao === 'pendente' &&
      mensalidade.vencimento &&
      estaProgramada(String(mensalidade.vencimento).slice(0, 10), hoje)
    ) {
      estado = 'programada'
      disponivelEm = dataDisponibilidadeEnvio(String(mensalidade.vencimento).slice(0, 10))
    } else {
      estado = 'nao_enviada'
    }
  } else if (statusProblematicoEstornoChargeback(status)) {
    estado = 'estornada_chargeback'
  } else if (mensalidade.situacao === 'pago') {
    estado = 'paga'
  } else if (status === 'DELETED') {
    estado = 'removida'
  } else {
    estado = 'enviada'
  }

  return {
    estado,
    rotulo: rotuloSincronizacaoAsaas(estado),
    invoice_url: mensalidade.invoice_url || null,
    asaas_payment_id: paymentId,
    asaas_status: status,
    sincronizado_em: mensalidade.sincronizado_em || null,
    erro: opAberta?.situacao === 'erro' ? opAberta.erro || 'Erro de sincronização' : null,
    // Em "preparando" a fila está trabalhando normalmente; não exibir ação manual de reprocessar.
    acao_pendente:
      opAberta && estado !== 'preparando' && estado !== 'programada' ? opAberta.acao : null,
    disponivel_em: disponivelEm,
  }
}

export function escolherDataPagamento(
  payment: { paymentDate?: string | null; clientPaymentDate?: string | null } | null | undefined,
  hoje: string
): string {
  const data = payment?.paymentDate || payment?.clientPaymentDate
  return data ? String(data).slice(0, 10) : hoje
}
