'use client'

import { ModernTabs, type ModernTabItem } from '@/components/ui/modern-tabs'
import type { DashboardTabId } from '@/lib/dashboard-config'

export type TabValue = DashboardTabId

export type TabConfig = {
  value: TabValue
  label: string
  badge?: number
}

type DashboardTabsProps = {
  tabs: TabConfig[]
  children: React.ReactNode
  className?: string
  scroll?: boolean
  onValueChange?: (value: string) => void
}

export function DashboardTabs({ tabs, children, className, scroll = false, onValueChange }: DashboardTabsProps) {
  return (
    <ModernTabs
      tabs={tabs as ModernTabItem[]}
      className={className}
      scroll={scroll}
      fullWidth
      keepMounted
      onValueChange={onValueChange}
    >
      {children}
    </ModernTabs>
  )
}
