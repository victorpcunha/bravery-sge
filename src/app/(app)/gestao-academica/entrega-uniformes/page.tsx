'use client'

import { useAuth } from '@/components/providers/auth-provider'
import { PageContainer } from '@/components/layout/page-container'
import EntregaUniformesPageClient from '@/components/uniformes/entrega-uniformes-page-client'

export default function EntregaUniformesPage() {
  const { schoolId } = useAuth()

  return (
    <PageContainer maxWidth="dashboard">
      <EntregaUniformesPageClient schoolId={schoolId} />
    </PageContainer>
  )
}
