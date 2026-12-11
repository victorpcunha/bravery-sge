'use client'

import { ShieldAlert } from 'lucide-react'
import { useAuth } from '@/components/providers/auth-provider'
import { usePermissoes } from '@/hooks/use-permissoes'
import { MODULE_ACCESS } from '@/lib/route-access'
import { podeAcessar } from '@/lib/navegacao'
import { PageContainer } from '@/components/layout/page-container'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import type { TabModuleId } from '@/lib/tab-routes'

function ConteudoCarregando() {
  return (
    <div className="px-4 py-6 sm:px-6" aria-busy="true" aria-hidden="true">
      <Skeleton className="mb-3 h-7 w-56" />
      <Skeleton className="mb-6 h-4 w-80" />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, indice) => (
          <Skeleton key={indice} className="h-24 w-full rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-72 w-full rounded-lg" />
    </div>
  )
}

/**
 * Bloqueia a montagem da página quando o perfil não pode visualizar o módulo.
 * Cobre clique no menu, URL digitada, reload direto e sub-telas.
 */
export function TabAccessGuard({
  module,
  children,
}: {
  module: TabModuleId
  children: React.ReactNode
}) {
  const { schoolId, isSuperAdmin } = useAuth()
  const { resolved, isSetup, pode } = usePermissoes(schoolId)

  if (!resolved) return <ConteudoCarregando />

  const permitido = podeAcessar(MODULE_ACCESS[module], {
    isSuperAdmin,
    isSetup,
    podeVisualizar: pode.visualizar,
  })

  if (!permitido) {
    return (
      <PageContainer>
        <EmptyState
          icon={ShieldAlert}
          title="Sem permissão"
          description="Seu perfil não tem acesso a este módulo. Solicite a permissão ao gestor da escola."
        />
      </PageContainer>
    )
  }

  return <>{children}</>
}
