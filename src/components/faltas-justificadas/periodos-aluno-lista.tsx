'use client'

import { Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { StatusBadge } from '@/components/feedback/status-badge'
import type { PeriodoJustificativa } from '@/lib/actions/faltas-justificadas'

type Props = {
  periodos: PeriodoJustificativa[]
  podeEditar?: boolean
  podeExcluir?: boolean
  onEditar: (periodo: PeriodoJustificativa) => void
  onExcluir: (periodo: PeriodoJustificativa) => void
}

function formatarDataBR(data: string): string {
  const [a, m, d] = data.split('-')
  return `${d}/${m}/${a}`
}

export function PeriodosAlunoLista({ periodos, podeEditar, podeExcluir, onEditar, onExcluir }: Props) {
  if (periodos.length === 0) {
    return (
      <p className="text-[13px] text-muted-foreground">
        Nenhuma falta justificada registrada para este aluno.
      </p>
    )
  }

  return (
    <ul className="flex flex-col gap-2">
      {periodos.map(periodo => (
        <li
          key={periodo.id}
          className="rounded-lg border border-border bg-muted/20 px-3 py-2.5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="min-w-0 space-y-0.5">
            <p className="text-[14px] font-medium text-foreground">
              {formatarDataBR(periodo.data_inicial)} a {formatarDataBR(periodo.data_final)}
            </p>
            <p className="text-[13px] text-muted-foreground">
              {periodo.justificativa_descricao}
              {periodo.justificativa_inativa ? ' (inativa)' : ''}
              {periodo.observacao ? ` · ${periodo.observacao}` : ''}
            </p>
            <div className="pt-0.5">
              <StatusBadge status={periodo.abonada ? 'success' : 'warning'}>
                {periodo.abonada ? 'Abonada' : 'Não abonada'}
              </StatusBadge>
            </div>
          </div>

          {(podeEditar || podeExcluir) && (
            <div className="flex items-center gap-1 shrink-0">
              {podeEditar && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Editar justificativa do período"
                  title="Editar"
                  onClick={() => onEditar(periodo)}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
              )}
              {podeExcluir && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Excluir justificativa do período"
                  title="Excluir"
                  onClick={() => onExcluir(periodo)}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              )}
            </div>
          )}
        </li>
      ))}
    </ul>
  )
}
