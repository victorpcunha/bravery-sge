'use client'

import { useId, useState } from 'react'
import { ChevronDown, ChevronUp, PackageOpen, Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { ConfirmDialog } from '@/components/feedback/confirm-dialog'
import { PROFISSIONAL_NAO_INFORMADO, type EntregaUniforme } from '@/lib/uniformes'

type Props = {
  alunoNome?: string
  entregas: EntregaUniforme[]
  loading?: boolean
  erro?: string | null
  onTentarNovamente?: () => void
  podeEditar?: boolean
  podeExcluir?: boolean
  onEditar?: (entrega: EntregaUniforme) => void
  onExcluir?: (entrega: EntregaUniforme) => Promise<void> | void
}

type DataHoraFormatada = { data: string; hora: string }

export function formatarDataHora(iso: string): DataHoraFormatada {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return { data: iso || '—', hora: '' }
  return {
    data: date.toLocaleDateString('pt-BR'),
    hora: date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
  }
}

export function resumoEntrega(entrega: EntregaUniforme): string {
  const partes: string[] = []
  if (entrega.camisaQuantidade > 0) {
    partes.push(`Camisa: ${entrega.camisaQuantidade} · Tam. ${entrega.camisaTamanho || '—'}`)
  }
  if (entrega.calcaQuantidade > 0) {
    partes.push(`Calça: ${entrega.calcaQuantidade} · Tam. ${entrega.calcaTamanho || '—'}`)
  }
  return partes.join(' / ')
}

export default function HistoricoEntregas({
  alunoNome,
  entregas,
  loading,
  erro,
  onTentarNovamente,
  podeEditar,
  podeExcluir,
  onEditar,
  onExcluir,
}: Props) {
  const painelId = useId()
  const [aberto, setAberto] = useState(false)
  const [alvoExclusao, setAlvoExclusao] = useState<EntregaUniforme | null>(null)
  const [excluindo, setExcluindo] = useState(false)

  const mostrarEditar = Boolean(podeEditar && onEditar)
  const mostrarExcluir = Boolean(podeExcluir && onExcluir)

  async function confirmarExclusao() {
    if (!alvoExclusao || !onExcluir) return
    setExcluindo(true)
    try {
      await onExcluir(alvoExclusao)
      setAlvoExclusao(null)
    } catch {
      // O feedback de erro é exibido pelo componente pai.
    } finally {
      setExcluindo(false)
    }
  }

  const dataHoraExclusao = alvoExclusao ? formatarDataHora(alvoExclusao.createdAt) : null

  return (
    <div className="rounded-lg border border-border bg-card">
      <Button
        type="button"
        variant="ghost"
        onClick={() => setAberto((prev) => !prev)}
        aria-expanded={aberto}
        aria-controls={painelId}
        className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-[14px] font-medium text-foreground hover:bg-accent/15 sm:min-h-[40px]"
      >
        <span className="min-w-0 break-words">
          Histórico de entregas ({entregas.length})
        </span>
        {aberto ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        )}
      </Button>

      <div
        id={painelId}
        role="region"
        aria-label="Histórico de entregas"
        className={aberto ? 'border-t border-border p-3 sm:p-4' : 'hidden'}
      >
        {loading ? (
          <div className="space-y-2" aria-hidden="true">
            <div className="h-16 w-full animate-pulse rounded-lg bg-muted" />
            <div className="h-16 w-full animate-pulse rounded-lg bg-muted" />
          </div>
        ) : erro ? (
          <div className="space-y-3 py-4 text-center" role="alert">
            <p className="text-[14px] text-destructive">{erro}</p>
            {onTentarNovamente && (
              <Button type="button" variant="outline" size="sm" onClick={onTentarNovamente}>
                Tentar novamente
              </Button>
            )}
          </div>
        ) : entregas.length === 0 ? (
          <EmptyState
            icon={PackageOpen}
            title="Nenhuma entrega registrada neste ano letivo."
            className="py-8"
          />
        ) : (
          <ul className="space-y-3">
            {entregas.map((entrega) => {
              const { data, hora } = formatarDataHora(entrega.createdAt)
              const profissional = entrega.registradoPorNome || PROFISSIONAL_NAO_INFORMADO
              return (
                <li
                  key={entrega.id}
                  className="rounded-lg border border-border bg-muted/10 p-3 sm:p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[14px] font-medium text-foreground">
                        <span suppressHydrationWarning>{data}</span>
                        {hora && (
                          <>
                            <span className="text-muted-foreground">às</span>
                            <span suppressHydrationWarning className="font-mono tabular-nums">
                              {hora}
                            </span>
                          </>
                        )}
                      </p>
                      <p className="break-words text-[13px] text-muted-foreground">
                        Profissional: {profissional}
                      </p>
                    </div>

                    {(mostrarEditar || mostrarExcluir) && (
                      <div className="flex shrink-0 items-center gap-1">
                        {mostrarEditar && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Editar entrega de ${data}`}
                            title="Editar entrega"
                            onClick={() => onEditar?.(entrega)}
                            className="h-10 w-10 min-h-[44px] min-w-[44px] sm:h-8 sm:w-8 sm:min-h-0 sm:min-w-0"
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        )}
                        {mostrarExcluir && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Excluir entrega de ${data}`}
                            title="Excluir entrega"
                            onClick={() => setAlvoExclusao(entrega)}
                            className="h-10 w-10 min-h-[44px] min-w-[44px] text-destructive hover:text-destructive sm:h-8 sm:w-8 sm:min-h-0 sm:min-w-0"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    {entrega.camisaQuantidade > 0 && (
                      <span className="inline-flex max-w-full items-center rounded-md bg-primary/10 px-2 py-1 text-[13px] font-medium text-primary">
                        <span className="break-words">
                          Camisa: {entrega.camisaQuantidade} · Tam. {entrega.camisaTamanho || '—'}
                        </span>
                      </span>
                    )}
                    {entrega.calcaQuantidade > 0 && (
                      <span className="inline-flex max-w-full items-center rounded-md bg-primary/10 px-2 py-1 text-[13px] font-medium text-primary">
                        <span className="break-words">
                          Calça: {entrega.calcaQuantidade} · Tam. {entrega.calcaTamanho || '—'}
                        </span>
                      </span>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(alvoExclusao)}
        onOpenChange={(open) => {
          if (!open && !excluindo) setAlvoExclusao(null)
        }}
        title="Excluir entrega"
        description={
          alvoExclusao
            ? `Excluir a entrega de ${alunoNome || 'aluno'} registrada em ${dataHoraExclusao?.data}${dataHoraExclusao?.hora ? ` às ${dataHoraExclusao.hora}` : ''} (${resumoEntrega(alvoExclusao)}). Esta ação não pode ser desfeita.`
            : undefined
        }
        confirmLabel="Excluir"
        cancelLabel="Cancelar"
        variant="destructive"
        onConfirm={confirmarExclusao}
        loading={excluindo}
      />
    </div>
  )
}
