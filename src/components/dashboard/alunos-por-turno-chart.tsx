'use client'

import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'
import { PieChartIcon } from 'lucide-react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import {
  chartTooltipContentStyle,
  chartTooltipWrapperStyle,
  chartLegendFormatter,
  tooltipFormatter,
  ChartInfoTooltip,
} from '@/components/dashboard/chart-helpers'

type AlunosPorTurnoItem = {
  turno: string
  quantidade: number
}

type Props = {
  data: AlunosPorTurnoItem[]
  className?: string
  tooltip?: string
}

export default function AlunosPorTurnoChart({ data, className, tooltip }: Props) {
  if (!data || data.length === 0) {
    return (
      <Card className={className}>
        <CardHeader>
          <div className="flex items-start justify-between gap-2">
            <CardTitle>Alunos por Turno</CardTitle>
            <ChartInfoTooltip text={tooltip} />
          </div>
        </CardHeader>
        <CardContent>
          <EmptyState
            icon={PieChartIcon}
            title="Sem dados"
            description="Nenhum dado de alunos por turno disponível."
          />
        </CardContent>
      </Card>
    )
  }

  const sorted = [...data].sort((a, b) => b.quantidade - a.quantidade)

  return (
    <Card className={className}>
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <CardTitle>Alunos por Turno</CardTitle>
          <ChartInfoTooltip text={tooltip} />
        </div>
      </CardHeader>
      <CardContent>
        <div className="h-72 sm:h-80">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={sorted}
                dataKey="quantidade"
                nameKey="turno"
                cx="50%"
                cy="45%"
                outerRadius={88}
                innerRadius={48}
                paddingAngle={2}
                stroke="var(--card)"
                strokeWidth={2}
              >
                {sorted.map((_, i) => (
                  <Cell
                    key={i}
                    fill="var(--primary)"
                    fillOpacity={Math.max(0.35, 1 - i * 0.12)}
                  />
                ))}
              </Pie>
              <Tooltip
                contentStyle={chartTooltipContentStyle}
                wrapperStyle={chartTooltipWrapperStyle}
                formatter={tooltipFormatter('Alunos')}
              />
              <Legend
                verticalAlign="bottom"
                height={32}
                iconType="circle"
                iconSize={8}
                formatter={chartLegendFormatter}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  )
}
