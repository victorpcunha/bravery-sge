import { NAVEGACAO, ehGrupoSubmenu, type EntradaSubmenu, type ItemNavegacao, type RequisitoAcesso } from '@/lib/navegacao'
import { TAB_MODULES, type TabModuleId } from '@/lib/tab-routes'

const derivado: Partial<Record<TabModuleId, RequisitoAcesso>> = {}

function registrar(item: ItemNavegacao) {
  if (item.submenu && item.submenu.length > 0) {
    item.submenu.forEach((entrada: EntradaSubmenu) => {
      if (ehGrupoSubmenu(entrada)) entrada.items.forEach(registrar)
      else registrar(entrada)
    })
    if (item.href) derivado[item.module] = item.acesso
    return
  }
  derivado[item.module] = item.acesso
}

NAVEGACAO.forEach(registrar)

const MODULE_IDS = Object.values(TAB_MODULES) as TabModuleId[]

/** Regra de acesso por módulo. Rota sem regra explícita é negada por padrão. */
export const MODULE_ACCESS: Record<TabModuleId, RequisitoAcesso> = Object.fromEntries(
  MODULE_IDS.map(id => [id, derivado[id] ?? ({ tipo: 'negado' } as RequisitoAcesso)])
) as Record<TabModuleId, RequisitoAcesso>

if (process.env.NODE_ENV !== 'production') {
  const semRegra = MODULE_IDS.filter(id => !derivado[id])
  if (semRegra.length > 0) {
    console.warn(
      '[route-access] Módulos sem regra explícita no manifesto de navegação (negados por padrão):',
      semRegra
    )
  }
}
