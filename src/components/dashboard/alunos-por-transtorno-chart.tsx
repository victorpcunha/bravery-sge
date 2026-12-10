'use client'

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
  ResponsiveContainer,
} from 'recharts'
import { BarChart3 } from 'lucide-react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import {
  chartTooltipContentStyle,
  chartTooltipWrapperStyle,
  chartLegendFormatter,
  tooltipFormatter,
  useIsMobile,
  truncateLabel,
  ChartInfoTooltip,
} from '@/components/dashboard/chart-helpers'

type AlunosPorTranstornoItem = {
  nome: string
  quantidade: number
}

type Props = {
  data: AlunosPorTranstornoItem[]
  className?: string
  tooltip?: string
}

export default function AlunosPorTranstornoChart({ data, className, tooltip }: Props) {
  const isMobile = useIsMobile()

  if (!data || data.length === 0) {
    return (
      <Card className={className}>
        <CardHeader>
          <div className="flex items-start justify-between gap-2">
            <CardTitle>Alunos por Transtorno de Aprendizagem</CardTitle>
            <ChartInfoTooltip text={tooltip} />
          </div>
        </CardHeader>
        <CardContent>
          <EmptyState
            icon={BarChart3}
            title="Sem dados"
            description="Nenhum dado de alunos por transtorno disponível."
          />
        </CardContent>
      </Card>
    )
  }

  const sorted = [...data].sort((a, b) => b.quantidade - a.quantidade)
  const maxLabelChars = isMobile ? 10 : 22

  return (
    <Card className={className}>
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <CardTitle>Alunos por Transtorno de Aprendizagem</CardTitle>
          <ChartInfoTooltip text={tooltip} />
        </div>
      </CardHeader>
      <CardContent>
        <div className="h-72 sm:h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={sorted}
              layout="vertical"
              margin={{ top: 8, right: 24, left: 4, bottom: 8 }}
              barCategoryGap="20%"
            >
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
              <XAxis
                type="number"
                allowDecimals={false}
                tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }}
                axisLine={{ stroke: 'var(--border)' }}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="nome"
                tick={{ fontSize: 12, fill: 'var(--foreground)' }}
                axisLine={false}
                tickLine={false}
                width={isMobile ? 100 : 160}
                tickFormatter={(v) => truncateLabel(String(v), maxLabelChars)}
              />
              <Tooltip
                contentStyle={chartTooltipContentStyle}
                wrapperStyle={chartTooltipWrapperStyle}
                cursor={{ fill: 'var(--muted)', opacity: 0.4 }}
                formatter={tooltipFormatter('Alunos')}
              />
              <Legend
                verticalAlign="bottom"
                height={28}
                iconType="circle"
                iconSize={8}
                formatter={chartLegendFormatter}
              />
              <Bar
                dataKey="quantidade"
                name="Alunos"
                fill="var(--primary)"
                radius={[0, 6, 6, 0]}
                maxBarSize={28}
                cursor="default"
                activeBar={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  )
}
