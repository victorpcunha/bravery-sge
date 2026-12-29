'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTabSearchParams } from '@/lib/tab-params'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'

export type ModernTabItem = {
  value: string
  label: string
  badge?: number
}

type ModernTabsProps = {
  tabs: ModernTabItem[]
  children: React.ReactNode
  className?: string
  scroll?: boolean
  defaultValue?: string
  urlSync?: boolean
  fullWidth?: boolean
  listClassName?: string
  onValueChange?: (value: string) => void
  /** Mantém montadas (ocultas) as abas já visitadas para preservar estado e evitar nova carga. */
  keepMounted?: boolean
}

export function ModernTabs({
  tabs,
  children,
  className,
  scroll = false,
  defaultValue,
  urlSync = true,
  fullWidth = false,
  listClassName,
  onValueChange,
  keepMounted = false,
}: ModernTabsProps) {
  const router = useRouter()
  const searchParams = useTabSearchParams()
  const tabFromUrl = searchParams.get('tab')
  const firstValue = tabs[0]?.value ?? ''
  const fallback = defaultValue ?? firstValue

  const isValid = (v: string | null): v is string => v !== null && tabs.some(t => t.value === v)

  const [activeTab, setActiveTab] = useState<string>(
    isValid(tabFromUrl) ? (tabFromUrl as string) : fallback
  )
  const [abasVisitadas, setAbasVisitadas] = useState<Set<string>>(
    () => new Set([isValid(tabFromUrl) ? (tabFromUrl as string) : fallback])
  )

  const handleChange = (value: string) => {
    setActiveTab(value)
    if (keepMounted) {
      setAbasVisitadas((anterior) => {
        if (anterior.has(value)) return anterior
        const proximo = new Set(anterior)
        proximo.add(value)
        return proximo
      })
    }
    if (!urlSync) return
    const params = new URLSearchParams(searchParams.toString())
    if (value === firstValue) {
      params.delete('tab')
    } else {
      params.set('tab', value)
    }
    const qs = params.toString()
    router.replace(qs ? `?${qs}` : '?', { scroll })
  }

  const handleChangeWithCallback = (value: string) => {
    handleChange(value)
    onValueChange?.(value)
  }

  const childArray = Array.isArray(children) ? children : [children]

  return (
    <Tabs value={activeTab} onValueChange={handleChangeWithCallback} className={className}>
      <div className="scrollbar-thin relative -mx-4 w-full overflow-x-auto pb-2 sm:mx-0 [&::-webkit-scrollbar-track]:bg-muted/60">
        <TabsList
          variant="default"
          className={cn(
            'mx-4 mb-6 flex h-12 min-w-max gap-1 rounded-lg border border-border bg-card p-1 shadow-xs sm:mx-0',
            scroll ? 'w-max justify-start flex-nowrap' : '',
            !scroll && (fullWidth ? 'sm:w-full' : 'sm:w-1/2'),
            listClassName
          )}
        >
          {tabs.map((tab) => (
            <TabsTrigger
              key={tab.value}
              value={tab.value}
              className={cn(
                'group/tab h-full shrink-0 rounded-md px-4 whitespace-nowrap',
                scroll ? 'flex-none' : 'flex-1',
                'text-[14px] font-semibold text-muted-foreground transition-colors',
                'hover:bg-accent hover:text-foreground',
                'data-active:bg-primary data-active:text-primary-foreground data-active:shadow-sm data-active:hover:bg-primary data-active:hover:text-primary-foreground',
                'data-active:[&_span.badge]:bg-primary-foreground/20 data-active:[&_span.badge]:text-primary-foreground'
              )}
            >
              <span className="flex items-center gap-2">
                {tab.label}
                {typeof tab.badge === 'number' && tab.badge > 0 && (
                  <span className="badge flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive/10 px-1.5 text-[11px] font-semibold text-destructive tabular-nums">
                    {tab.badge}
                  </span>
                )}
              </span>
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      {tabs.map((tab, i) => {
        const visitada = !keepMounted || abasVisitadas.has(tab.value)
        return (
          <TabsContent
            key={tab.value}
            value={tab.value}
            forceMount={keepMounted && visitada ? true : undefined}
            className="mt-0 min-w-0 focus-visible:outline-none"
          >
            {visitada ? childArray[i] : null}
          </TabsContent>
        )
      })}
    </Tabs>
  )
}
