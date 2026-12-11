'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { useAuth } from '@/components/providers/auth-provider'

function TelaNeutra() {
  return (
    <div
      className="flex min-h-screen items-center justify-center bg-background"
      role="status"
      aria-live="polite"
    >
      <div className="text-center">
        <Loader2 className="mx-auto mb-3 h-8 w-8 animate-spin text-primary" aria-hidden="true" />
        <p className="text-[15px] text-muted-foreground">Verificando sessão...</p>
      </div>
    </div>
  )
}

/**
 * Impede que o shell interno (sidebar, topbar, abas e conteúdo) seja montado
 * antes de a sessão ser verificada. Sem sessão, vai direto ao login.
 */
export function AppAuthGate({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login')
    }
  }, [loading, user, router])

  if (loading) return <TelaNeutra />
  if (!user) return <TelaNeutra />

  return <>{children}</>
}
