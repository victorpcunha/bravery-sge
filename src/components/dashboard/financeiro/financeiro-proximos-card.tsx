'use client'

import type { ReactNode } from 'react'
import { CalendarDays } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { ChartInfoTooltip } from '@/components/dashboard/chart-helpers'
import { formatarMoeda } from '@/lib/faturamento-calculo'
import type { DashboardFinanceiroProximoItem } from '@/lib/faturamento-tipos'

type Props = {
  itens: DashboardFinanceiroProximoItem[]
  tooltip?: string
  headerRight?: ReactNode
  loading?: boolean
  onVerTodas?: () => void
  className?: string
}

function dataBR(iso: string): string {
  const [ano, mes, dia] = iso.slice(0, 10).split('-')
  if (!ano || !mes || !dia) return iso
  return `${dia}/${mes}/${ano}`
}

export function FinanceiroProximosCard({ itens, tooltip, headerRight, loading, onVerTodas, className }: Props) {
  return (
    <Card className={className}>
      <CardHeader>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <CardTitle>Próximos vencimentos</CardTitle>
            <p className="mt-1 text-[13px] text-muted-foreground">
              Hoje e próximos 6 dias; o Período de referência não se aplica.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {headerRight}
            <ChartInfoTooltip text={tooltip} />
            {itens.length > 0 && onVerTodas && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onVerTodas}
                className="min-h-[44px] sm:min-h-[36px]"
              >
                Ver todas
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
            icon={CalendarDays}
            title="Nenhuma parcela vence nos próximos 7 dias"
            description="Não há parcelas pendentes com vencimento entre hoje e os próximos 6 dias para o recorte selecionado."
          />
        ) : (
          <ul className="divide-y divide-border">
            {itens.map((item) => (
              <li
                key={item.id}
                className="flex min-w-0 flex-col gap-1.5 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span className="shrink-0 font-mono text-[13px] tabular-nums text-muted-foreground">
                    {dataBR(item.vencimento)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-medium text-foreground">
                      {item.aluno_nome}
                    </p>
                    <p className="truncate text-[13px] text-muted-foreground">
                      {item.turma_nome} · {item.tipo_label}
                    </p>
                  </div>
                </div>
                <p className="shrink-0 text-[15px] font-semibold tabular-nums text-foreground sm:text-right">
                  {formatarMoeda(item.valor)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
