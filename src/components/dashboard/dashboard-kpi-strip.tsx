'use client'

import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { ChartInfoTooltip } from '@/components/dashboard/chart-helpers'

export type DashboardKpiItem = {
  id: string
  label: string
  value: number | string
  icon: LucideIcon
  tooltip: string
}

type DashboardKpiStripProps = {
  items: DashboardKpiItem[]
  title?: string
  headerRight?: ReactNode
  loading?: boolean
  className?: string
}

function colunas(items: number): string {
  if (items <= 1) return 'grid-cols-1'
  if (items === 2) return 'grid-cols-1 sm:grid-cols-2'
  if (items === 3) return 'grid-cols-1 sm:grid-cols-3'
  if (items === 4) return 'grid-cols-2 lg:grid-cols-4'
  return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5'
}

function formatarValor(valor: number | string): string {
  return typeof valor === 'number' ? valor.toLocaleString('pt-BR') : valor
}

export function DashboardKpiStrip({ items, title, headerRight, loading, className }: DashboardKpiStripProps) {
  if (items.length === 0) return null

  return (
    <div
      className={`overflow-hidden rounded-xl border border-border bg-card shadow-xs ${className ?? ''}`}
    >
      {(title || headerRight) && (
        <div className="flex flex-col gap-3 border-b border-border px-4 py-3 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
          {title && (
            <h3 className="font-heading text-[20px] font-semibold leading-snug text-foreground">
              {title}
            </h3>
          )}
          {headerRight && <div className="flex flex-wrap items-center gap-2">{headerRight}</div>}
        </div>
      )}
      {loading ? (
        <div className={`grid gap-px bg-border ${colunas(items.length)}`} aria-hidden="true">
          {items.map((item) => (
            <div key={item.id} className="bg-card p-4 sm:p-5">
              <div className="h-24 animate-pulse rounded-lg bg-muted" />
            </div>
          ))}
        </div>
      ) : (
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
                <p
                  className={
                    items.length >= 5
                      ? 'mt-3 break-words text-[20px] font-bold leading-tight tabular-nums text-foreground sm:text-[22px]'
                      : 'mt-3 break-words text-[24px] font-bold leading-tight tabular-nums text-foreground sm:text-[28px]'
                  }
                >
                  {formatarValor(item.value)}
                </p>
                <p className="mt-1.5 text-[14px] font-medium text-muted-foreground">
                  {item.label}
                </p>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
