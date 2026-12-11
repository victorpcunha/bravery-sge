'use client'

import { CalendarPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PeriodosAlunoLista } from './periodos-aluno-lista'
import type { AlunoFaltas, PeriodoJustificativa } from '@/lib/actions/faltas-justificadas'

type Props = {
  aluno: AlunoFaltas
  periodos: PeriodoJustificativa[]
  podeCriar?: boolean
  podeEditar?: boolean
  podeExcluir?: boolean
  onJustificar: (aluno: AlunoFaltas) => void
  onEditar: (aluno: AlunoFaltas, periodo: PeriodoJustificativa) => void
  onExcluir: (aluno: AlunoFaltas, periodo: PeriodoJustificativa) => void
}

export function AlunoFaltasCard({
  aluno,
  periodos,
  podeCriar,
  podeEditar,
  podeExcluir,
  onJustificar,
  onEditar,
  onExcluir,
}: Props) {
  return (
    <article className="rounded-xl border border-border bg-card p-4 shadow-xs space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h3 className="text-[16px] font-semibold text-foreground leading-snug truncate">
            {aluno.nome_completo}
          </h3>
          <p className="text-[13px] text-muted-foreground">
            {aluno.numero_chamada ? `Nº ${aluno.numero_chamada}` : 'Sem número de chamada'}
          </p>
        </div>
        {podeCriar && (
          <Button variant="outline" className="h-10 shrink-0" onClick={() => onJustificar(aluno)}>
            <CalendarPlus className="h-4 w-4 mr-2" /> Justificar faltas
          </Button>
        )}
      </div>

      <PeriodosAlunoLista
        periodos={periodos}
        podeEditar={podeEditar}
        podeExcluir={podeExcluir}
        onEditar={(periodo) => onEditar(aluno, periodo)}
        onExcluir={(periodo) => onExcluir(aluno, periodo)}
      />
    </article>
  )
}
