'use client'

import { createContext, useContext, useMemo } from 'react'
import { useParams, useSearchParams } from 'next/navigation'

export type TabParams = Record<string, string>

type TabContextValue = {
  params: TabParams
  active: boolean
  search: string
}

const TabContext = createContext<TabContextValue | null>(null)

export function TabParamsProvider({
  params,
  search = '',
  active = true,
  children,
}: {
  params: TabParams
  search?: string
  active?: boolean
  children: React.ReactNode
}) {
  return (
    <TabContext.Provider value={{ params, active, search }}>
      {children}
    </TabContext.Provider>
  )
}

/**
 * Lê os parâmetros de rota da aba interna (quando a página é renderizada pelo
 * TabWorkspace). Fora das abas, cai de volta no `useParams()` do Next.
 */
export function useTabParams(): TabParams {
  const ctx = useContext(TabContext)
  const own = useParams() as TabParams
  if (ctx && Object.keys(ctx.params).length > 0) return ctx.params
  return own || {}
}

/**
 * Indica se a entrada (painel) da aba está ativa/visível. Fora do sistema de
 * abas, é sempre `true`. Permite que páginas com keep-alive refaçam buscas
 * quando voltam a ficar visíveis (ex.: voltar do cadastro para a listagem).
 */
export function useTabActive(): boolean {
  return useContext(TabContext)?.active ?? true
}

/**
 * Lê a query string da entrada da aba (não a URL global). Evita que uma entrada
 * em segundo plano enxergue o `?id=` de outra entrada com o mesmo pathname.
 * Fora das abas, cai de volta no `useSearchParams()` do Next.
 */
export function useTabSearchParams(): URLSearchParams {
  const ctx = useContext(TabContext)
  const global = useSearchParams()
  const search = ctx ? ctx.search : (global?.toString() || '')
  return useMemo(() => new URLSearchParams(search), [search])
}