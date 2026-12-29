'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { type ResumoAluno } from '@/lib/actions/painel-pessoa'
import { RECURSO_ACOMPANHAMENTO_FREQUENCIAS } from '@/lib/acompanhamento-frequencia'
import { usePermissoes } from '@/hooks/use-permissoes'
import { StatCard } from '@/components/ui/stat-card'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/feedback/confirm-dialog'
import ModalDisciplinasTurma from './modal-disciplinas-turma'
import { Loader2, ClipboardCheck, BookOpen, AlertTriangle, ListChecks, AlertCircle } from 'lucide-react'

type Props = {
  pessoaId: string
  turmaId: string
  turmaNome: string
  anoLetivoId: string
  schoolId: string | null
  pessoaLogadaId: string | null
  resumo: ResumoAluno | null
  loading: boolean
  erro?: string | null
  onRetry?: () => void
  onVerOcorrencias: () => void
}

function variantFrequencia(percentual: number | null) {
  if (percentual == null) return 'default' as const
  if (percentual >= 75) return 'success' as const
  return 'warning' as const
}

function variantOcorrencias(total: number) {
  if (total > 0) return 'warning' as const
  return 'default' as const
}

export default function CardKpis({
  pessoaId,
  turmaId,
  turmaNome,
  anoLetivoId,
  schoolId,
  pessoaLogadaId,
  resumo,
  loading,
  erro,
  onRetry,
  onVerOcorrencias,
}: Props) {
  const router = useRouter()
  const { pode } = usePermissoes(schoolId || '')
  const [confirmFrequenciaOpen, setConfirmFrequenciaOpen] = useState(false)
  const [confirmOcorrenciasOpen, setConfirmOcorrenciasOpen] = useState(false)
  const [disciplinasOpen, setDisciplinasOpen] = useState(false)

  const podeAcompanharFrequencia = pode.visualizar(RECURSO_ACOMPANHAMENTO_FREQUENCIAS)

  const irParaAcompanhamento = () => {
    setConfirmFrequenciaOpen(false)
    const params = new URLSearchParams()
    if (schoolId) params.set('escola', schoolId)
    if (anoLetivoId) params.set('ano', anoLetivoId)
    params.set('turma', turmaId)
    params.set('aluno', pessoaId)
    router.push(`/gestao-academica/acompanhamento-frequencias?${params.toString()}`)
  }

  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[0, 1, 2].map(i => (
          <div key={i} className="h-[178px] animate-pulse bg-muted rounded-xl" />
        ))}
      </div>
    )
  }

  if (erro) {
    return (
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2 text-[14px] text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{erro}</span>
        </div>
        {onRetry && (
          <Button variant="outline" size="sm" onClick={onRetry}>
            Tentar novamente
          </Button>
        )}
      </div>
    )
  }

  if (!resumo) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[0, 1, 2].map(i => (
          <div key={i} className="h-[178px] rounded-xl border border-border bg-card flex items-center justify-center">
            <Loader2 className="h-4 w-4 text-muted-foreground" />
          </div>
        ))}
      </div>
    )
  }

  const freqInfo = resumo.frequencia_presencas != null && resumo.frequencia_total != null
    ? `Presenças: ${resumo.frequencia_presencas}/${resumo.frequencia_total}`
    : 'Sem registros de frequência'

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard
          icon={ClipboardCheck}
          value={resumo.frequencia_percentual != null ? `${resumo.frequencia_percentual}%` : '—'}
          label={freqInfo}
          variant={variantFrequencia(resumo.frequencia_percentual)}
          plainIcon
          tooltip="Percentual de presenças registradas na turma selecionada, considerando o período ativo da matrícula. Faltas justificadas abonadas contam como presença."
          action={
            podeAcompanharFrequencia ? (
              <Button
                variant="outline"
                size="sm"
                className="w-full min-h-[44px] gap-1.5"
                onClick={() => setConfirmFrequenciaOpen(true)}
              >
                <ListChecks className="h-4 w-4" aria-hidden="true" />
                Acompanhar frequências
              </Button>
            ) : undefined
          }
        />
        <StatCard
          icon={BookOpen}
          value={resumo.total_disciplinas}
          label="Disciplinas na turma"
          variant="default"
          plainIcon
          tooltip="Quantidade de disciplinas vinculadas à turma selecionada."
          action={
            <Button
              variant="outline"
              size="sm"
              className="w-full min-h-[44px] gap-1.5"
              onClick={() => setDisciplinasOpen(true)}
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              Ver disciplinas
            </Button>
          }
        />
        <StatCard
          icon={AlertTriangle}
          value={resumo.total_ocorrencias}
          label="Ocorrências registradas"
          variant={variantOcorrencias(resumo.total_ocorrencias)}
          plainIcon
          tooltip="Total de ocorrências registradas para o aluno."
          action={
            <Button
              variant="outline"
              size="sm"
              className="w-full min-h-[44px] gap-1.5"
              onClick={() => setConfirmOcorrenciasOpen(true)}
            >
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              Ver ocorrências
            </Button>
          }
        />
      </div>

      <ConfirmDialog
        open={confirmFrequenciaOpen}
        onOpenChange={setConfirmFrequenciaOpen}
        title="Ir para o Acompanhamento de Frequências?"
        description="Você será redirecionado para a tela de Acompanhamento de Frequências com a turma e o aluno já filtrados."
        confirmLabel="Ir para acompanhamento"
        variant="warning"
        onConfirm={irParaAcompanhamento}
      />

      <ConfirmDialog
        open={confirmOcorrenciasOpen}
        onOpenChange={setConfirmOcorrenciasOpen}
        title="Ir para as ocorrências?"
        description="Você será levado à aba Histórico deste painel, com foco no card de Ocorrências."
        confirmLabel="Ver ocorrências"
        variant="warning"
        onConfirm={() => {
          setConfirmOcorrenciasOpen(false)
          onVerOcorrencias()
        }}
      />

      {disciplinasOpen && (
        <ModalDisciplinasTurma
          open={disciplinasOpen}
          onOpenChange={setDisciplinasOpen}
          turmaId={turmaId}
          turmaNome={turmaNome}
          pessoaLogadaId={pessoaLogadaId}
        />
      )}
    </>
  )
}
