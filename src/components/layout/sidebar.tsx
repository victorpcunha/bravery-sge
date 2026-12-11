'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import { useAuth } from '@/components/providers/auth-provider'
import { usePermissoes } from '@/hooks/use-permissoes'
import { useEffect, useState } from 'react'
import {
  School,
  ChevronDown,
  ChevronRight,
  PanelLeft,
  PanelRight,
} from 'lucide-react'
import {
  Sidebar,
  SidebarHeader,
  SidebarFooter,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubItem,
  useSidebar,
} from '@/components/ui/sidebar'
import { SidebarSkeleton } from '@/components/layout/sidebar-skeleton'
import {
  NAVEGACAO,
  ehGrupoSubmenu,
  podeAcessar,
  type EntradaSubmenu,
  type ItemNavegacao,
} from '@/lib/navegacao'

// Ativo por segmento de rota: '/faturamento/cobrancas' não deve ativar '/faturamento'
const isPathActive = (href: string, pathname: string): boolean =>
  pathname === href || (href !== '/' && pathname.startsWith(href + '/'))

const submenuMatchesPath = (entry: EntradaSubmenu, pathname: string): boolean => {
  if (ehGrupoSubmenu(entry)) {
    return entry.items.some(i => isPathActive(i.href ?? '', pathname))
  }
  return isPathActive(entry.href ?? '', pathname)
}

export function AppSidebar() {
  const pathname = usePathname()
  const { schoolId, isSuperAdmin } = useAuth()
  const { state, toggleSidebar } = useSidebar()
  const [openSubmenu, setOpenSubmenu] = useState<string | null>(null)
  const [collapsedGroups, setCollapsedGroups] = useState<string[]>([])
  const [isHovering, setIsHovering] = useState(false)
  const { resolved, pode, isSetup } = usePermissoes(schoolId)

  const effectivelyCollapsed = state === 'collapsed' && !isHovering

  const contexto = {
    isSuperAdmin,
    isSetup,
    podeVisualizar: pode.visualizar,
  }

  const visibleModules = NAVEGACAO.map(module => {
    if (module.oculto) return null
    if (!podeAcessar(module.acesso, contexto)) return null
    if (!module.submenu) return module

    const submenu = module.submenu
      .map(entry => {
        if (ehGrupoSubmenu(entry)) {
          const items = entry.items.filter(i => podeAcessar(i.acesso, contexto))
          return items.length > 0 ? { ...entry, items } : null
        }
        return podeAcessar(entry.acesso, contexto) ? entry : null
      })
      .filter((e): e is EntradaSubmenu => e !== null)

    if (submenu.length === 0) return null
    return { ...module, submenu }
  }).filter((m): m is ItemNavegacao => m !== null)

  useEffect(() => {
    const activeModule = visibleModules.find(
      m => m.submenu?.some(s => submenuMatchesPath(s, pathname))
    )
    if (activeModule) {
      setOpenSubmenu(activeModule.titulo)
    }
    visibleModules.forEach(m => {
      m.submenu?.forEach(entry => {
        if (ehGrupoSubmenu(entry) && submenuMatchesPath(entry, pathname)) {
          setCollapsedGroups(prev => prev.filter(g => g !== entry.grupo))
        }
      })
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, resolved])

  const toggleSubmenu = (titulo: string) => {
    setOpenSubmenu(prev => prev === titulo ? null : titulo)
  }

  const toggleGroup = (grupo: string) => {
    setCollapsedGroups(prev => prev.includes(grupo) ? prev.filter(g => g !== grupo) : [...prev, grupo])
  }

  return (
    <Sidebar collapsible="icon" variant="sidebar">
      <div
        onMouseEnter={() => setIsHovering(true)}
        onMouseLeave={() => setIsHovering(false)}
        className="flex flex-col h-full"
      >
        {/* Logo */}
        <SidebarHeader className={cn(
          'border-b border-sidebar-border transition-all duration-200',
          effectivelyCollapsed ? 'p-2' : 'px-3 py-[7px]'
        )}>
          <div className={cn(
            'flex items-center transition-all duration-200',
            effectivelyCollapsed ? 'gap-0 justify-center' : 'gap-3'
          )}>
            <div className={cn(
              'bg-sidebar-primary rounded-xl flex items-center justify-center shrink-0 transition-all duration-200',
              effectivelyCollapsed ? 'w-8 h-8' : 'w-9 h-9'
            )}>
              <School className={cn(
                'text-sidebar-primary-foreground transition-all duration-200',
                effectivelyCollapsed ? 'w-4 h-4' : 'w-[18px] h-[18px]'
              )} />
            </div>
            <div className={cn(
              'transition-all duration-200',
              effectivelyCollapsed ? 'opacity-0 invisible w-0 overflow-hidden' : 'opacity-100 visible'
            )}>
              <span className="font-heading font-bold text-[15px] text-sidebar-foreground tracking-tight whitespace-nowrap">Bravery</span>
              <p className="text-[11px] text-sidebar-foreground/70 font-medium whitespace-nowrap">Gestão Escolar</p>
            </div>
          </div>
        </SidebarHeader>

        {/* Navigation */}
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel className={cn(
              'transition-opacity duration-200',
              effectivelyCollapsed ? '' : '!opacity-100 !mt-0'
            )}>
              Menu
            </SidebarGroupLabel>
            <SidebarGroupContent>
              {!resolved ? (
                <SidebarSkeleton />
              ) : (
                <SidebarMenu>
                  {visibleModules.map((module) => {
                    const Icon = module.icon
                    const isActive = module.titulo === 'Escolas'
                      ? pathname.startsWith('/escolas')
                      : module.href
                        ? isPathActive(module.href, pathname)
                        : false

                    const hasSubmenu = Boolean(module.submenu && module.submenu.length > 0)
                    const submenuOpen = hasSubmenu && openSubmenu === module.titulo

                    const isSubmenuActive = hasSubmenu && module.submenu!.some(entry =>
                      submenuMatchesPath(entry, pathname)
                    )

                    // Quando dois subitens casam (ex.: '/faturamento' e
                    // '/faturamento/cobrancas'), só o de correspondência mais
                    // longa fica ativo — mantendo o estilo de ativo existente.
                    const allSubHrefs: string[] = []
                    if (hasSubmenu) {
                      module.submenu!.forEach(entry => {
                        if (ehGrupoSubmenu(entry)) entry.items.forEach(i => {
                          if (i.href) allSubHrefs.push(i.href)
                        })
                        else if (entry.href) allSubHrefs.push(entry.href)
                      })
                    }
                    const activeSubHref = allSubHrefs
                      .filter(h => isPathActive(h, pathname))
                      .sort((a, b) => b.length - a.length)[0]

                    const effectiveActive = isActive || isSubmenuActive

                    return (
                      <SidebarMenuItem key={module.titulo}>
                        {/* Unidade Escolar: link direto para gestor com permissão; submenu para Super Admin */}
                        {module.titulo === 'Escolas' && !isSuperAdmin && schoolId && pode.visualizar('escolas') ? (
                          <Link
                            href={`/escolas/${schoolId}`}
                            className={cn(
                              'relative flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors w-full',
                              effectivelyCollapsed && 'justify-center px-2 gap-0',
                              effectiveActive
                                ? 'bg-sidebar-primary text-sidebar-primary-foreground'
                                : 'text-sidebar-foreground hover:text-sidebar-foreground hover:bg-sidebar-accent dark:hover:text-sidebar-accent-foreground'
                            )}
                          >
                            {Icon && (
                              <Icon className={cn(
                                'h-4 w-4 shrink-0',
                                effectiveActive ? 'text-sidebar-primary-foreground' : ''
                              )} />
                            )}
                            <span className={cn(
                              'truncate transition-opacity duration-200',
                              effectivelyCollapsed ? 'opacity-0 invisible w-0' : 'opacity-100 visible'
                            )}>
                              Unidade Escolar
                            </span>
                          </Link>
                        ) : module.href ? (
                          <Link
                            href={module.href}
                            className={cn(
                              'relative flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors w-full',
                              effectivelyCollapsed && 'justify-center px-2 gap-0',
                              effectiveActive
                                ? 'bg-sidebar-primary text-sidebar-primary-foreground'
                                : 'text-sidebar-foreground hover:text-sidebar-foreground hover:bg-sidebar-accent dark:hover:text-sidebar-accent-foreground'
                            )}
                          >
                            {Icon && (
                              <Icon className={cn(
                                'h-4 w-4 shrink-0',
                                effectiveActive ? 'text-sidebar-primary-foreground' : ''
                              )} />
                            )}
                            <span className={cn(
                              'truncate transition-opacity duration-200',
                              effectivelyCollapsed ? 'opacity-0 invisible w-0' : 'opacity-100 visible'
                            )}>
                              {module.titulo}
                            </span>
                          </Link>
                        ) : (
                          <>
                            <button
                              onClick={() => toggleSubmenu(module.titulo)}
                              className={cn(
                                'relative flex items-center gap-3 w-full px-3 py-2.5 rounded-md text-sm font-medium transition-colors',
                                effectivelyCollapsed && 'justify-center px-2 gap-0',
                                effectiveActive
                                  ? 'bg-sidebar-primary text-sidebar-primary-foreground'
                                  : 'text-sidebar-foreground hover:text-sidebar-foreground hover:bg-sidebar-accent dark:hover:text-sidebar-accent-foreground'
                              )}
                            >
                              {Icon && (
                                <Icon className={cn(
                                  'h-4 w-4 shrink-0',
                                  effectiveActive ? 'text-sidebar-primary-foreground' : ''
                                )} />
                              )}
                              <span className={cn(
                                'flex-1 text-left truncate transition-opacity duration-200',
                                effectivelyCollapsed ? 'opacity-0 invisible w-0' : 'opacity-100 visible'
                              )}>
                                {module.titulo}
                              </span>
                              {submenuOpen ? (
                                <ChevronDown className={cn(
                                  'h-3.5 shrink-0 transition-all duration-200',
                                  effectiveActive ? 'text-sidebar-primary-foreground' : 'text-sidebar-foreground',
                                  effectivelyCollapsed ? 'w-0 opacity-0 invisible' : 'w-3.5 opacity-100 visible'
                                )} />
                              ) : (
                                <ChevronRight className={cn(
                                  'h-3.5 shrink-0 transition-all duration-200',
                                  effectiveActive ? 'text-sidebar-primary-foreground' : 'text-sidebar-foreground',
                                  effectivelyCollapsed ? 'w-0 opacity-0 invisible' : 'w-3.5 opacity-100 visible'
                                )} />
                              )}
                            </button>

                            {submenuOpen && (
                              <SidebarMenuSub className={effectivelyCollapsed ? 'hidden' : '!flex'}>
                                {module.submenu!.map((entry) => {
                                  if (ehGrupoSubmenu(entry)) {
                                    const isGroupCollapsed = collapsedGroups.includes(entry.grupo)
                                    return (
                                      <SidebarMenuSubItem key={entry.grupo} className="pt-1 pb-1">
                                        <button
                                          onClick={() => toggleGroup(entry.grupo)}
                                          className={cn(
                                            'flex w-full items-center gap-1 px-3 py-1 rounded-sm text-[11px] font-semibold uppercase tracking-wider transition-colors',
                                            'text-sidebar-foreground/60 hover:text-sidebar-foreground hover:bg-sidebar-accent/70 dark:hover:text-sidebar-accent-foreground'
                                          )}
                                        >
                                          <span className="flex-1 text-left truncate">{entry.grupo}</span>
                                          {isGroupCollapsed ? (
                                            <ChevronRight className="h-3 w-3 shrink-0" />
                                          ) : (
                                            <ChevronDown className="h-3 w-3 shrink-0" />
                                          )}
                                        </button>
                                        {!isGroupCollapsed && (
                                          <SidebarMenuSub className="!flex">
                                            {entry.items.map((subitem) => {
                                              const isSubActive = subitem.href === activeSubHref
                                              return (
                                                <SidebarMenuSubItem key={subitem.href}>
                                                  <Link
                                                    href={subitem.href ?? '#'}
                                                    className={cn(
                                                      'flex items-center px-3 py-1.5 rounded-sm text-sm transition-colors',
                                                      isSubActive
                                                        ? 'bg-sidebar-primary text-sidebar-primary-foreground font-medium'
                                                        : 'text-sidebar-foreground hover:text-sidebar-foreground hover:bg-sidebar-accent dark:hover:text-sidebar-accent-foreground'
                                                    )}
                                                  >
                                                    {subitem.titulo}
                                                  </Link>
                                                </SidebarMenuSubItem>
                                              )
                                            })}
                                          </SidebarMenuSub>
                                        )}
                                      </SidebarMenuSubItem>
                                    )
                                  }
                                  const isSubActive = entry.href === activeSubHref

                                  return (
                                    <SidebarMenuSubItem key={entry.href}>
                                      <Link
                                        href={entry.href ?? '#'}
                                        className={cn(
                                          'flex items-center px-3 py-1.5 rounded-sm text-sm transition-colors',
                                          isSubActive
                                            ? 'bg-sidebar-primary text-sidebar-primary-foreground font-medium'
                                            : 'text-sidebar-foreground hover:text-sidebar-foreground hover:bg-sidebar-accent dark:hover:text-sidebar-accent-foreground'
                                        )}
                                      >
                                        {entry.titulo}
                                      </Link>
                                    </SidebarMenuSubItem>
                                  )
                                })}
                              </SidebarMenuSub>
                            )}
                          </>
                        )}
                      </SidebarMenuItem>
                    )
                  })}
                </SidebarMenu>
              )}
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        {/* Footer */}
        <SidebarFooter className={cn(
          'border-t border-sidebar-border transition-all duration-200',
          effectivelyCollapsed ? 'p-2' : 'p-3'
        )}>
          {/* Collapse / Expand toggle */}
          <button
            onClick={toggleSidebar}
            className={cn(
              'flex items-center gap-3 px-3 py-2 rounded-md text-sm w-full transition-colors',
              'text-sidebar-foreground hover:text-sidebar-foreground hover:bg-sidebar-accent dark:hover:text-sidebar-accent-foreground',
              effectivelyCollapsed && 'justify-center px-0 gap-0'
            )}
          >
            {state === 'expanded' ? (
              <PanelLeft className="h-4 w-4 shrink-0" />
            ) : (
              <PanelRight className="h-4 w-4 shrink-0" />
            )}
            <span className={cn(
              'truncate transition-opacity duration-200',
              effectivelyCollapsed ? 'opacity-0 invisible w-0' : 'opacity-100 visible'
            )}>
              {state === 'expanded' ? 'Recolher menu' : 'Fixar menu'}
            </span>
          </button>
        </SidebarFooter>
      </div>
    </Sidebar>
  )
}
