'use client'

import { Copy, ExternalLink, Layers, Loader2, RefreshCw, XCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { StatusBadge } from '@/components/feedback/status-badge'
import { formatarCompetencia, formatarMoeda } from '@/lib/faturamento-calculo'
import type { CobrancaAntecipadaResumo } from '@/lib/faturamento-tipos'

const SITUACAO_CARD: Record<
  CobrancaAntecipadaResumo['situacao'],
  { rotulo: string; status: 'success' | 'warning' | 'destructive' | 'info' | 'primary' | 'muted' }
> = {
  pendente: { rotulo: 'Aguardando envio', status: 'muted' },
  preparando: { rotulo: 'Preparando fatura', status: 'info' },
  enviada: { rotulo: 'Enviada ao Asaas', status: 'info' },
  paga: { rotulo: 'Paga no Asaas', status: 'success' },
  cancelada: { rotulo: 'Cancelada', status: 'muted' },
  erro: { rotulo: 'Erro de sincronização', status: 'destructive' },
}

function dataBR(iso: string | null | undefined): string {
  if (!iso) return '—'
  const [y, m, d] = String(iso).slice(0, 10).split('-')
  if (!y || !m || !d) return String(iso)
  return `${d}/${m}/${y}`
}

export function CobrancaAntecipadaCard({
  cobranca,
  alunoNome,
  podeEditar,
  reprocessando,
  copiando,
  onCopiar,
  onCancelar,
  onReprocessar,
  className,
}: {
  cobranca: CobrancaAntecipadaResumo
  alunoNome?: string | null
  podeEditar: boolean
  reprocessando?: boolean
  copiando?: boolean
  onCopiar: (url: string) => void
  onCancelar: (cobranca: CobrancaAntecipadaResumo) => void
  onReprocessar?: (id: string) => void
  className?: string
}) {
  const info = SITUACAO_CARD[cobranca.situacao] || SITUACAO_CARD.pendente
  const podeCancelar =
    podeEditar && cobranca.situacao !== 'paga' && cobranca.situacao !== 'cancelada'
  const podeReprocessar =
    Boolean(onReprocessar) &&
    podeEditar &&
    cobranca.situacao === 'erro'

  return (
    <div className={`rounded-lg border border-border bg-card p-4 shadow-xs ${className || ''}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Layers className="h-4 w-4 text-primary" aria-hidden="true" />
            <p className="text-[15px] font-semibold text-foreground">
              Cobrança antecipada · {cobranca.quantidade_mensalidades} mensalidade(s)
            </p>
            <StatusBadge status={info.status}>{info.rotulo}</StatusBadge>
          </div>
          <p className="text-[13px] text-muted-foreground">
            {alunoNome ? `${alunoNome} · ` : ''}
            Competências {formatarCompetencia(cobranca.competencia_inicial)} a{' '}
            {formatarCompetencia(cobranca.competencia_final)} · Vencimento{' '}
            <span className="font-mono tabular-nums">{dataBR(cobranca.vencimento)}</span>
          </p>
          <p className="text-[13px] text-muted-foreground">
            Original <span className="tabular-nums">{formatarMoeda(cobranca.valor_original)}</span>
            {cobranca.desconto_valor > 0 ? (
              <>
                {' '}· Desconto{' '}
                <span className="tabular-nums text-primary">
                  {formatarMoeda(cobranca.desconto_valor)}
                </span>
              </>
            ) : null}
            {' '}· Total{' '}
            <strong className="tabular-nums text-foreground">
              {formatarMoeda(cobranca.valor_final)}
            </strong>
          </p>
          {cobranca.motivo && (
            <p className="text-[13px] text-muted-foreground">Motivo: {cobranca.motivo}</p>
          )}
          {cobranca.erro && (
            <p role="alert" className="text-[13px] text-destructive">{cobranca.erro}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          {cobranca.invoice_url && (
            <>
              <Button asChild size="sm" variant="outline" className="h-8">
                <a href={cobranca.invoice_url} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  Abrir fatura
                </a>
              </Button>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                disabled={copiando}
                onClick={() => onCopiar(cobranca.invoice_url!)}
                aria-label="Copiar link da cobrança antecipada"
                title="Copiar link da cobrança antecipada"
              >
                <Copy className="h-4 w-4" aria-hidden="true" />
              </Button>
            </>
          )}
          {podeReprocessar && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8"
              disabled={reprocessando}
              onClick={() => onReprocessar?.(cobranca.id)}
            >
              {reprocessando ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Reprocessar
            </Button>
          )}
          {podeCancelar && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8"
              onClick={() => onCancelar(cobranca)}
            >
              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
              Cancelar
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
