'use client'

import { useEffect, useRef } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { cn } from '@/lib/utils'
import { useAuth } from '@/components/providers/auth-provider'
import { useTabStore, type TabEntry } from '@/components/tabs/tab-provider'
import {
  TabPortalContainerProvider,
} from '@/lib/tab-portal-context'
import { TabParamsProvider } from '@/lib/tab-params'
import { TabAccessGuard } from '@/components/tabs/tab-access-guard'

function EntryPane({
  entry,
  active,
  activePathname,
}: {
  entry: TabEntry
  active: boolean
  activePathname: string | null
}) {
  const containerRef = useRef<HTMLElement | null>(null)
  const { Component, params } = entry

  return (
    <div
      ref={(el) => {
        containerRef.current = el
      }}
      data-tab-entry
      className={cn(
        'absolute inset-0 overflow-y-auto overscroll-contain pt-6',
        !active && 'invisible pointer-events-none'
      )}
      aria-hidden={!active}
      inert={!active}
    >
      <TabPortalContainerProvider containerRef={containerRef}>
        <TabParamsProvider
          params={params}
          search={entry.search}
          active={active}
          activePathname={activePathname}
        >
          <TabAccessGuard module={entry.module}>
            <Component />
          </TabAccessGuard>
        </TabParamsProvider>
      </TabPortalContainerProvider>
    </div>
  )
}

/**
 * `?tab=` é estado visual interno (ModernTabs/PainelTabs) e não deve criar
 * uma nova entrada na pilha da aba. Demais mudanças de query na mesma rota
 * (ex.: `/matriculas/cadastro?id=...`) são navegações reais e abrem/focam a
 * entrada correspondente.
 */
function apenasParametroTabMudou(prevPath: string, nextPath: string): boolean {
  const prevQ = prevPath.indexOf('?')
  const nextQ = nextPath.indexOf('?')
  const prevPathname = prevQ >= 0 ? prevPath.slice(0, prevQ) : prevPath
  const nextPathname = nextQ >= 0 ? nextPath.slice(0, nextQ) : nextPath
  if (prevPathname !== nextPathname) return false
  const prevParams = new URLSearchParams(prevQ >= 0 ? prevPath.slice(prevQ + 1) : '')
  const nextParams = new URLSearchParams(nextQ >= 0 ? nextPath.slice(nextQ + 1) : '')
  prevParams.delete('tab')
  nextParams.delete('tab')
  return prevParams.toString() === nextParams.toString()
}

export function TabWorkspace() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const searchKey = searchParams?.toString() ?? ''
  const router = useRouter()
  const { user, loading } = useAuth()
  const { tabs, activeModule, openOrFocus } = useTabStore()

  const didInit = useRef(false)
  const prevPathRef = useRef(pathname)
  const authHandledRef = useRef(false)

  // Ao montar: sem sessão vai para o login. Com sessão, mantém a rota atual
  // (a aba correspondente será aberta pelo efeito de sincronização abaixo).
  useEffect(() => {
    if (loading || authHandledRef.current) return
    if (!user) {
      authHandledRef.current = true
      router.replace('/login')
      return
    }
    authHandledRef.current = true
  }, [user, loading, router])

  // Sincroniza a URL atual com o sistema de abas.
  // Na montagem (ou após um reload direto em uma rota), abre a aba da rota
  // atual quando ela não for a inicial (Dashboard).
  useEffect(() => {
    if (!authHandledRef.current) return
    const search = window.location.search || ''
    const currentPath = pathname + search
    if (!didInit.current) {
      didInit.current = true
      prevPathRef.current = currentPath
      if (pathname !== '/' || search) {
        openOrFocus(pathname, search)
      }
      return
    }
    if (currentPath === prevPathRef.current) return
    if (apenasParametroTabMudou(prevPathRef.current, currentPath)) {
      prevPathRef.current = currentPath
      return
    }
    const prev = prevPathRef.current
    const result = openOrFocus(pathname, search)
    if (result === 'blocked') {
      router.replace(prev)
      prevPathRef.current = prev
      return
    }
    prevPathRef.current = currentPath
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, searchKey, router])

  return (
    <div className="relative h-full min-h-0">
      {tabs.map((tab) => {
        const paneActive = tab.module === activeModule
        const activePathname = paneActive
          ? tab.entries[tab.activeIndex]?.pathname ?? null
          : null
        return (
          <div
            key={tab.module}
            role="tabpanel"
            className={cn('absolute inset-0', !paneActive && 'invisible pointer-events-none')}
            aria-hidden={!paneActive}
            inert={!paneActive}
          >
            {tab.entries.map((entry, i) => (
              <EntryPane
                key={entry.key}
                entry={entry}
                active={paneActive && i === tab.activeIndex}
                activePathname={activePathname}
              />
            ))}
          </div>
        )
      })}
    </div>
  )
}