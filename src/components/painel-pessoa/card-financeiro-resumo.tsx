'use client'

import { formatarMoeda } from '@/lib/faturamento-calculo'
import type { FinanceiroMatriculaPainel } from '@/lib/faturamento-tipos'
import { StatusBadge } from '@/components/feedback/status-badge'
import { EmptyState } from '@/components/ui/empty-state'
import { Button } from '@/components/ui/button'
import { Wallet, ArrowRight, AlertCircle } from 'lucide-react'

type Props = {
  dados: FinanceiroMatriculaPainel | null
  loading: boolean
  erro?: string | null
  turmaNome: string
  anoLetivoDescricao: string
  onRetry?: () => void
  onVerDetalhes: () => void
}

function ResumoItem({ label, value, emphasis }: { label: string; value: string; emphasis?: boolean }) {
  return (
    <div className="min-w-0 rounded-lg border border-border bg-background/60 px-3 py-2.5 sm:px-4 sm:py-3">
      <p className="text-[12px] font-medium text-muted-foreground break-words sm:text-[13px]">{label}</p>
      <p
        className={`mt-1 text-[15px] leading-tight font-bold tabular-nums break-words sm:text-[20px] ${emphasis ? 'text-destructive' : 'text-foreground'}`}
      >
        {value}
      </p>
    </div>
  )
}

export default function CardFinanceiroResumo({
  dados,
  loading,
  erro,
  turmaNome,
  anoLetivoDescricao,
  onRetry,
  onVerDetalhes,
}: Props) {
  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="h-6 w-64 max-w-full rounded-md bg-muted animate-pulse" />
        <div className="grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-2 sm:gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map(i => (
            <div key={i} className="h-[76px] rounded-lg bg-muted animate-pulse" />
          ))}
        </div>
      </div>
    )
  }

  if (erro) {
    return (
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2 text-[14px] text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{erro}</span>
        </div>
        {onRetry && (
          <Button variant="outline" size="sm" onClick={onRetry}>
            Tentar novamente
          </Button>
        )}
      </div>
    )
  }

  if (!dados || !dados.plano || !dados.resumo) {
    return (
      <EmptyState
        icon={Wallet}
        title="Sem plano de cobrança"
        description="Esta matrícula não possui plano de cobrança configurado."
      />
    )
  }

  const { plano, resumo } = dados

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="flex items-start gap-2 text-[15px] font-semibold text-foreground break-words">
            <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="min-w-0">Matrícula: {turmaNome} — {anoLetivoDescricao}</span>
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <StatusBadge status="primary">
              Plano {plano.origem === 'padrao' ? 'padrão' : 'individual'}
            </StatusBadge>
            <StatusBadge status={plano.situacao === 'ativo' ? 'success' : 'muted'}>
              {plano.situacao === 'ativo' ? 'Ativo' : 'Encerrado'}
            </StatusBadge>
          </div>
        </div>
        <Button variant="outline" size="sm" className="w-full gap-1.5 sm:w-auto" onClick={onVerDetalhes}>
          Ver detalhes na aba Financeiro
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-2 sm:gap-3 lg:grid-cols-4">
        <ResumoItem label="Valor da mensalidade" value={formatarMoeda(plano.valor_mensalidade)} />
        <ResumoItem label="Pago" value={formatarMoeda(resumo.pago)} />
        <ResumoItem label="Em aberto (a vencer)" value={formatarMoeda(resumo.emAberto)} />
        <ResumoItem label="Vencido" value={formatarMoeda(resumo.vencido)} emphasis={resumo.vencido > 0} />
      </div>
    </div>
  )
}
