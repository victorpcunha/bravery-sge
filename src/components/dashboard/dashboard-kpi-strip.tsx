'use client'

import type { LucideIcon } from 'lucide-react'
import { ChartInfoTooltip } from '@/components/dashboard/chart-helpers'

export type DashboardKpiItem = {
  id: string
  label: string
  value: number
  icon: LucideIcon
  tooltip: string
}

type DashboardKpiStripProps = {
  items: DashboardKpiItem[]
  className?: string
}

function colunas(items: number): string {
  if (items <= 1) return 'grid-cols-1'
  if (items === 2) return 'grid-cols-1 sm:grid-cols-2'
  if (items === 3) return 'grid-cols-1 sm:grid-cols-3'
  return 'grid-cols-2 lg:grid-cols-4'
}

export function DashboardKpiStrip({ items, className }: DashboardKpiStripProps) {
  if (items.length === 0) return null

  return (
    <div
      className={`overflow-hidden rounded-xl border border-border bg-card shadow-xs ${className ?? ''}`}
    >
      <div className={`grid gap-px bg-border ${colunas(items.length)}`}>
        {items.map((item) => {
          const Icon = item.icon
          return (
            <div key={item.id} className="min-w-0 bg-card p-4 sm:p-5">
              <div className="flex items-start justify-between gap-2">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <ChartInfoTooltip text={item.tooltip} ariaLabel={`Sobre ${item.label}`} />
              </div>
              <p className="mt-3 text-[24px] font-bold leading-none tabular-nums text-foreground sm:text-[28px]">
                {item.value.toLocaleString('pt-BR')}
              </p>
              <p className="mt-1.5 text-[14px] font-medium text-muted-foreground">
                {item.label}
              </p>
            </div>
          )
        })}
      </div>
    </div>
  )
}
