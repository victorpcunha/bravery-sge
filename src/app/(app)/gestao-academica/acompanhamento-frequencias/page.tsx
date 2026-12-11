'use client'

import { useAuth } from '@/components/providers/auth-provider'
import { PageContainer } from '@/components/layout/page-container'
import AcompanhamentoPageClient from '@/components/acompanhamento-frequencias/acompanhamento-page-client'

export default function AcompanhamentoFrequenciasPage() {
  const { schoolId } = useAuth()

  return (
    <PageContainer maxWidth="dashboard">
      <AcompanhamentoPageClient schoolId={schoolId} />
    </PageContainer>
  )
}
