'use client'

import { Wallet } from 'lucide-react'
import { PageContainer } from '@/components/layout/page-container'
import { PageHeader } from '@/components/layout/page-header'
import { usePortal } from '@/components/portal/portal-provider'
import { ModuloBloqueado } from '@/components/portal/modulo-bloqueado'
import { FinanceiroPortal } from '@/components/portal/financeiro-portal'

export default function PortalFinanceiroPage() {
  const { aluno, escola } = usePortal()
  if (!aluno) return null

  if (escola?.modulosVisiveis.financeiro === false) {
    return <ModuloBloqueado titulo="Financeiro" rotulo="o Financeiro" icon={Wallet} />
  }

  return (
    <PageContainer maxWidth="dashboard">
      <PageHeader
        title="Financeiro"
        description={`${aluno.nome} · ${aluno.turmaNome}`}
        icon={Wallet}
      />
      <FinanceiroPortal />
    </PageContainer>
  )
}
