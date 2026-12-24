'use client'

import type { ReactNode } from 'react'
import { Receipt } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { ChartInfoTooltip } from '@/components/dashboard/chart-helpers'
import { formatarMoeda } from '@/lib/faturamento-calculo'
import type { PeriodoReferencia } from '@/lib/faturamento-periodo'
import type { DashboardFinanceiroVencidaItem } from '@/lib/faturamento-tipos'

type Props = {
  itens: DashboardFinanceiroVencidaItem[]
  periodo?: PeriodoReferencia
  tooltip?: string
  headerRight?: ReactNode
  loading?: boolean
  onVerTodas?: () => void
  className?: string
}

function textoDiasAtraso(dias: number): string {
  return dias === 1 ? '1 dia de atraso' : `${dias} dias de atraso`
}

export function FinanceiroVencidasCard({ itens, periodo = 'ano', tooltip, headerRight, loading, onVerTodas, className }: Props) {
  const periodoTexto = periodo === 'ano' ? 'no ano selecionado' : 'no mês de referência'
  return (
    <Card className={className}>
      <CardHeader>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <CardTitle>Vencidas em destaque</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            {headerRight}
            <ChartInfoTooltip text={tooltip} />
            {itens.length > 0 && onVerTodas && (
              <Button
                type="button"
                size="sm"
                onClick={onVerTodas}
                className="min-h-[44px] sm:min-h-[36px]"
              >
                Ver todas as faturas
              </Button>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="h-48 animate-pulse rounded-lg bg-muted" aria-hidden="true" />
        ) : itens.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title={`Nenhuma parcela vencida ${periodoTexto}`}
            description="Não há parcelas pendentes com vencimento passado no período e no tipo selecionados."
          />
        ) : (
          <ul className="divide-y divide-border">
            {itens.map((item) => (
              <li
                key={item.id}
                className="flex min-w-0 flex-col gap-1.5 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
              >
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-medium text-foreground">{item.aluno_nome}</p>
                  <p className="truncate text-[13px] text-muted-foreground">
                    {item.turma_nome} · {item.tipo_label}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 sm:flex-col sm:items-end sm:gap-0.5">
                  <p className="text-[15px] font-semibold tabular-nums text-foreground">
                    {formatarMoeda(item.valor)}
                  </p>
                  <p className="text-[13px] font-medium text-destructive">
                    {textoDiasAtraso(item.dias_atraso)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
