'use client'

import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Loader2, RefreshCw, CheckCircle2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import {
  listarEventosWebhookComErro,
  listarOperacoesPendentesAsaas,
  reprocessarEventoWebhookAsaas,
  reprocessarOperacoesPendentesAsaas,
  reprocessarSincronizacaoAsaas,
} from '@/lib/actions/faturamento-asaas'
import type { EventoWebhookComErro, OperacaoAsaasPendente } from '@/lib/faturamento-tipos'
import { toast } from 'sonner'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  schoolId: string | null
  anoLetivoId?: string
  pessoaId: string | null
  onReprocessado?: () => void
}

const ROTULO_ACAO: Record<OperacaoAsaasPendente['acao'], string> = {
  enviar: 'Envio ao Asaas',
  atualizar: 'Atualização no Asaas',
  cancelar: 'Cancelamento no Asaas',
  enviar_antecipada: 'Envio de cobrança antecipada',
  cancelar_antecipada: 'Cancelamento de cobrança antecipada',
}

export function PendenciasSincronizacaoDialog({
  open,
  onOpenChange,
  schoolId,
  anoLetivoId,
  pessoaId,
  onReprocessado,
}: Props) {
  const [operacoes, setOperacoes] = useState<OperacaoAsaasPendente[]>([])
  const [eventos, setEventos] = useState<EventoWebhookComErro[]>([])
  const [loading, setLoading] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [processando, setProcessando] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    if (!schoolId) return
    setLoading(true)
    setErro(null)
    try {
      const [ops, evs] = await Promise.all([
        listarOperacoesPendentesAsaas(schoolId, { anoLetivoId }, pessoaId),
        listarEventosWebhookComErro(schoolId, pessoaId),
      ])
      setOperacoes(ops)
      setEventos(evs)
    } catch (e: any) {
      setErro(e?.message || 'Não foi possível carregar as pendências de sincronização')
      setOperacoes([])
      setEventos([])
    } finally {
      setLoading(false)
    }
  }, [schoolId, anoLetivoId, pessoaId])

  useEffect(() => {
    if (open) void carregar()
  }, [open, carregar])

  const reprocessarOperacao = async (op: OperacaoAsaasPendente) => {
    setProcessando(`op:${op.id}`)
    try {
      const r = await reprocessarSincronizacaoAsaas({ operacaoId: op.id }, pessoaId)
      if (r.ok) toast.success('Operação reprocessada com sucesso')
      else toast.error(r.motivo || 'Não foi possível reprocessar a operação')
    } catch (e: any) {
      toast.error(e?.message || 'Erro ao reprocessar operação')
    } finally {
      setProcessando(null)
      await carregar()
      onReprocessado?.()
    }
  }

  const reprocessarEvento = async (ev: EventoWebhookComErro) => {
    setProcessando(`ev:${ev.id}`)
    try {
      const r = await reprocessarEventoWebhookAsaas(ev.id, pessoaId)
      if (r.ok) toast.success('Evento de webhook reprocessado com sucesso')
      else toast.error(r.motivo || 'Não foi possível reprocessar o evento')
    } catch (e: any) {
      toast.error(e?.message || 'Erro ao reprocessar evento de webhook')
    } finally {
      setProcessando(null)
      await carregar()
      onReprocessado?.()
    }
  }

  const reprocessarTodos = async () => {
    if (!schoolId) return
    setProcessando('todos')
    try {
      const r = await reprocessarOperacoesPendentesAsaas(schoolId, pessoaId)
      toast.success(`${r.sucesso} operação(ões) reprocessada(s)${r.falhas > 0 ? ` — ${r.falhas} falha(s)` : ''}`)
    } catch (e: any) {
      toast.error(e?.message || 'Erro ao reprocessar operações')
    } finally {
      setProcessando(null)
      await carregar()
      onReprocessado?.()
    }
  }

  const total = operacoes.length + eventos.length

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 gap-0 flex flex-col max-h-[90vh] max-w-3xl">
        <DialogHeader className="shrink-0 border-b border-border px-6 py-4">
          <DialogTitle className="font-heading text-[20px] font-semibold">
            Pendências de sincronização com o Asaas
          </DialogTitle>
          <DialogDescription className="text-[14px] text-muted-foreground">
            Operações que falharam ou aguardam processamento e eventos de webhook com erro.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin text-primary" aria-hidden="true" />
              <span>Carregando pendências...</span>
            </div>
          ) : erro ? (
            <EmptyState
              icon={AlertTriangle}
              title="Erro ao carregar pendências"
              description={erro}
              action={<Button variant="outline" onClick={() => void carregar()}>Tentar novamente</Button>}
            />
          ) : total === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="Nenhuma pendência de sincronização"
              description="Todas as operações com o Asaas foram concluídas e não há eventos de webhook em erro."
            />
          ) : (
            <>
              <section className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-[16px] font-semibold text-foreground">
                    Operações pendentes/erro ({operacoes.length})
                  </h3>
                  {operacoes.length > 0 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={processando === 'todos'}
                      onClick={() => void reprocessarTodos()}
                    >
                      {processando === 'todos'
                        ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        : <RefreshCw className="h-4 w-4" aria-hidden="true" />}
                      Reprocessar todos
                    </Button>
                  )}
                </div>
                {operacoes.length === 0 ? (
                  <p className="text-[14px] text-muted-foreground">Nenhuma operação pendente ou com erro.</p>
                ) : (
                  <ul className="space-y-2">
                    {operacoes.map((op) => (
                      <li key={op.id} className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border p-3">
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="text-[15px] font-medium text-foreground">
                            {op.aluno_nome || 'Registro sem aluno'} · {ROTULO_ACAO[op.acao]}
                          </p>
                          <p className="text-[13px] text-muted-foreground">
                            Situação: {op.situacao} · origem: {op.origem === 'automatica' ? 'automática' : 'manual'} · tentativas: {op.tentativas} · {new Date(op.created_at).toLocaleString('pt-BR')}
                          </p>
                          {op.erro && <p className="text-[13px] text-destructive">{op.erro}</p>}
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={processando === `op:${op.id}`}
                          onClick={() => void reprocessarOperacao(op)}
                        >
                          {processando === `op:${op.id}`
                            ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            : <RefreshCw className="h-4 w-4" aria-hidden="true" />}
                          Reprocessar
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="space-y-2">
                <h3 className="text-[16px] font-semibold text-foreground">
                  Eventos de webhook com erro ({eventos.length})
                </h3>
                {eventos.length === 0 ? (
                  <p className="text-[14px] text-muted-foreground">Nenhum evento de webhook em erro.</p>
                ) : (
                  <ul className="space-y-2">
                    {eventos.map((ev) => (
                      <li key={ev.id} className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border p-3">
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="text-[15px] font-medium text-foreground">{ev.evento}</p>
                          <p className="text-[13px] text-muted-foreground">
                            Evento {ev.asaas_event_id}
                            {ev.asaas_payment_id ? ` · cobrança ${ev.asaas_payment_id}` : ''}
                            {' · '}{new Date(ev.recebido_em).toLocaleString('pt-BR')}
                          </p>
                          {ev.erro && <p className="text-[13px] text-destructive">{ev.erro}</p>}
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={processando === `ev:${ev.id}`}
                          onClick={() => void reprocessarEvento(ev)}
                        >
                          {processando === `ev:${ev.id}`
                            ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            : <RefreshCw className="h-4 w-4" aria-hidden="true" />}
                          Reprocessar
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}
        </div>

        <div className="shrink-0 border-t border-border px-6 py-3 flex justify-end gap-2 bg-muted/30">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Fechar</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
