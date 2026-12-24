'use client'

import type { ReactNode } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { BarChart3 } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import {
  ChartInfoTooltip,
  SemanticLegend,
  chartTooltipContentStyle,
  chartTooltipWrapperStyle,
  useIsMobile,
} from '@/components/dashboard/chart-helpers'
import { formatarMoeda } from '@/lib/faturamento-calculo'
import type { PeriodoReferencia } from '@/lib/faturamento-periodo'
import type { DashboardFinanceiroSerieItem } from '@/lib/faturamento-tipos'

type Props = {
  data: DashboardFinanceiroSerieItem[]
  periodo?: PeriodoReferencia
  tooltip?: string
  headerRight?: ReactNode
  loading?: boolean
  className?: string
}

function formatarEixo(valor: number): string {
  if (!Number.isFinite(valor)) return ''
  if (Math.abs(valor) >= 1000) {
    return `R$ ${(valor / 1000).toLocaleString('pt-BR', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 1,
    })} mil`
  }
  return `R$ ${valor.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`
}

export function FinanceiroPrevistoRecebidoChart({ data, periodo = 'ano', tooltip, headerRight, loading, className }: Props) {
  const isMobile = useIsMobile()
  const labelSelecionado =
    typeof periodo === 'number' ? data.find((item) => item.mes === periodo)?.label ?? null : null

  const temDados = data.some((item) => item.temPrevisto || item.temRecebido)

  if (!data || data.length === 0 || !temDados) {
    return (
      <Card className={className}>
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <CardTitle>Previsto x Recebido por mês</CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              {headerRight}
              <ChartInfoTooltip text={tooltip} />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <EmptyState
            icon={BarChart3}
            title="Sem movimentação no ano letivo"
            description="Nenhuma parcela prevista ou recebida para o recorte selecionado."
          />
        </CardContent>
      </Card>
    )
  }

  const chartData = data.map((item) => ({
    label: item.label,
    previsto: item.temPrevisto ? item.previsto : null,
    recebido: item.temRecebido ? item.recebido : null,
  }))

  const formatter = (value: unknown, name: unknown) => {
    const label = name === 'Previsto' || name === 'previsto' ? 'Previsto' : 'Recebido'
    if (value === null || value === undefined) return ['—', label]
    return [formatarMoeda(Number(value)), label]
  }

  return (
    <Card className={className}>
      <CardHeader>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <CardTitle>Previsto x Recebido por mês</CardTitle>
            <p className="mt-1 text-[13px] text-muted-foreground">
              Mostra os 12 meses do ano letivo; o Período de referência não se aplica.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {headerRight}
            <ChartInfoTooltip text={tooltip} />
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="h-72 animate-pulse rounded-lg bg-muted sm:h-80" aria-hidden="true" />
        ) : (
        <>
        <div className="h-72 w-full min-w-0 sm:h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 8, right: isMobile ? 4 : 16, left: isMobile ? -12 : 0, bottom: 4 }}
              barGap={4}
              barCategoryGap="22%"
            >
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              {labelSelecionado && (
                <ReferenceArea
                  x1={labelSelecionado}
                  x2={labelSelecionado}
                  fill="var(--primary)"
                  fillOpacity={0.06}
                />
              )}
              <XAxis
                dataKey="label"
                tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }}
                axisLine={{ stroke: 'var(--border)' }}
                tickLine={false}
                interval={0}
              />
              <YAxis
                tickFormatter={(v) => formatarEixo(Number(v))}
                tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                axisLine={false}
                tickLine={false}
                width={isMobile ? 52 : 76}
              />
              <Tooltip
                contentStyle={chartTooltipContentStyle}
                wrapperStyle={chartTooltipWrapperStyle}
                cursor={{ fill: 'var(--muted)', opacity: 0.4 }}
                formatter={formatter}
              />
              <Bar
                dataKey="previsto"
                name="Previsto"
                fill="var(--muted-foreground)"
                radius={[6, 6, 0, 0]}
                maxBarSize={18}
                activeBar={false}
              />
              <Bar
                dataKey="recebido"
                name="Recebido"
                fill="var(--primary)"
                radius={[6, 6, 0, 0]}
                maxBarSize={18}
                activeBar={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-4">
          <SemanticLegend
            items={[
              { label: 'Previsto', colorVar: 'var(--muted-foreground)' },
              { label: 'Recebido', colorVar: 'var(--primary)' },
            ]}
          />
        </div>
        </>
        )}
      </CardContent>
    </Card>
  )
}
