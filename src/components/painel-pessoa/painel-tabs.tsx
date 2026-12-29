'use client'

import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'

export type PainelTabValue = 'visao-geral' | 'desempenho' | 'academico' | 'financeiro' | 'historico'

export const PAINEL_TAB_VALUES: PainelTabValue[] = [
  'visao-geral',
  'desempenho',
  'academico',
  'financeiro',
  'historico',
]

export function isPainelTabValue(v: string | null | undefined): v is PainelTabValue {
  return v !== null && v !== undefined && (PAINEL_TAB_VALUES as string[]).includes(v)
}

const TABS: { value: PainelTabValue; label: string; disabledWhenNoTurma: boolean }[] = [
  { value: 'visao-geral', label: 'Visão Geral', disabledWhenNoTurma: false },
  { value: 'desempenho', label: 'Desempenho', disabledWhenNoTurma: true },
  { value: 'academico', label: 'Acadêmico', disabledWhenNoTurma: true },
  { value: 'financeiro', label: 'Financeiro', disabledWhenNoTurma: true },
  { value: 'historico', label: 'Histórico', disabledWhenNoTurma: false },
]

type PainelTabsProps = {
  hasTurma: boolean
  hiddenTabs?: PainelTabValue[]
  activeTab: PainelTabValue
  onTabChange: (value: PainelTabValue) => void
  /** Abas já visitadas permanecem montadas para troca instantânea. */
  visitedTabs?: ReadonlySet<PainelTabValue>
  children: React.ReactNode
}

export function PainelTabs({
  hasTurma,
  hiddenTabs = [],
  activeTab,
  onTabChange,
  visitedTabs,
  children,
}: PainelTabsProps) {
  const isHidden = (value: PainelTabValue) => hiddenTabs.includes(value)

  const handleChange = (value: string) => {
    if (!isPainelTabValue(value) || isHidden(value)) return
    onTabChange(value)
  }

  const childArray = Array.isArray(children) ? children : [children]

  return (
    <Tabs value={activeTab} onValueChange={handleChange}>
      <div className="relative -mx-4 sm:mx-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <TabsList className="mx-4 mb-6 flex h-auto min-h-[48px] w-max gap-1 rounded-lg border border-border bg-card p-1 shadow-xs sm:mx-0 sm:w-full">
          {TABS.filter((tab) => !isHidden(tab.value)).map((tab) => (
            <TabsTrigger
              key={tab.value}
              value={tab.value}
              disabled={tab.disabledWhenNoTurma && !hasTurma}
              className={cn(
                'h-10 min-h-[40px] flex-1 rounded-md px-4 text-[14px] font-semibold text-foreground/80 transition-colors hover:bg-accent hover:text-accent-foreground data-active:bg-primary data-active:text-primary-foreground data-active:shadow-sm data-active:hover:bg-primary data-active:hover:text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-foreground/80'
              )}
            >
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      {TABS.map((tab, i) => {
        if (isHidden(tab.value)) return null
        const isVisited = tab.value === activeTab || (visitedTabs ? visitedTabs.has(tab.value) : false)
        if (!isVisited) return null
        return (
          <TabsContent
            key={tab.value}
            value={tab.value}
            forceMount
            className="mt-0 focus-visible:outline-none"
          >
            {childArray[i]}
          </TabsContent>
        )
      })}
    </Tabs>
  )
}
