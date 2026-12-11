'use client'

import { Skeleton } from '@/components/ui/skeleton'
import { AlertCircle, Inbox } from 'lucide-react'
import { EmptyState } from '@/components/ui/empty-state'
import { PageSection } from '@/components/layout/page-section'
import { StatusBadge } from '@/components/feedback/status-badge'
import ConselhoClasseLinhaAluno from './conselho-classe-linha-aluno'
import type { AlunoDesempenho } from '@/lib/actions/conselho-classe'

type Props = {
  alunos: AlunoDesempenho[]
  loading: boolean
  error: string | null
  onSalvarNota: (alunoId: string, disciplinaId: string, field: 'nota_conselho' | 'parecer', value: string) => Promise<void>
  readonly: boolean
}

export default function ConselhoClasseTabela({ alunos, loading, error, onSalvarNota, readonly }: Props) {
  if (loading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3].map(i => (
          <Skeleton key={i} className="h-14 w-full rounded-lg" />
        ))}
      </div>
    )
  }

  if (error) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="Erro ao carregar"
        description={error}
      />
    )
  }

  if (alunos.length === 0) {
    return (
      <EmptyState
        icon={Inbox}
        title="Nenhum aluno abaixo da média"
        description="Nenhum aluno abaixo da média no período selecionado"
      />
    )
  }

  return (
    <PageSection
      variant="flush"
      title="Alunos reprovados no período"
      actions={
        <StatusBadge status="primary">
          {alunos.length} {alunos.length === 1 ? 'Aluno' : 'Alunos'}
        </StatusBadge>
      }
    >
      <div className="p-4 sm:p-6 space-y-3">
        {alunos.map(aluno => (
          <ConselhoClasseLinhaAluno
            key={aluno.aluno_id}
            aluno={aluno}
            onSalvarNota={onSalvarNota}
            readonly={readonly}
          />
        ))}
      </div>
    </PageSection>
  )
}
