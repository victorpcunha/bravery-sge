'use client'

import { createContext, useContext, useMemo } from 'react'

export type TabParams = Record<string, string>

type TabContextValue = {
  params: TabParams
  active: boolean
  search: string
  activePathname: string | null
}

const TabContext = createContext<TabContextValue | null>(null)

export function TabParamsProvider({
  params,
  search = '',
  active = true,
  activePathname = null,
  children,
}: {
  params: TabParams
  search?: string
  active?: boolean
  /** Pathname da entrada ativa da mesma aba; `null` quando outra aba está ativa. */
  activePathname?: string | null
  children: React.ReactNode
}) {
  return (
    <TabContext.Provider value={{ params, active, search, activePathname }}>
      {children}
    </TabContext.Provider>
  )
}

/**
 * Lê os parâmetros de rota da entrada da aba. As páginas do sistema são
 * renderizadas pelo TabWorkspace, então a fonte é sempre o contexto da aba —
 * nunca os hooks globais do Next (que mudam quando outra aba é ativada).
 */
export function useTabParams(): TabParams {
  return useContext(TabContext)?.params ?? {}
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
 * Pathname da entrada ativa da aba atual, ou `null` quando outra aba está
 * visível / fora do TabWorkspace. Permite detectar a volta para a listagem
 * sem depender do `usePathname()` global do Next.
 */
export function useTabActivePathname(): string | null {
  return useContext(TabContext)?.activePathname ?? null
}

/**
 * Lê a query string da entrada da aba (não a URL global). Evita que uma entrada
 * em segundo plano enxergue o `?id=` de outra entrada com o mesmo pathname ou
 * reaja à navegação de outra aba.
 */
export function useTabSearchParams(): URLSearchParams {
  const ctx = useContext(TabContext)
  const search = ctx?.search ?? ''
  return useMemo(() => new URLSearchParams(search), [search])
}