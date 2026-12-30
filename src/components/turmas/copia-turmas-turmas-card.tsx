'use client'

import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { AlertCircle, GraduationCap, ListRestart, RefreshCcw, RotateCcw, Trash2 } from 'lucide-react'
import type { TurmaCopiaLista } from '@/lib/turmas-copia'

type CopiaTurmasTurmasCardProps = {
  turmas: TurmaCopiaLista[]
  carregando: boolean
  erro: string | null
  removidas: Set<string>
  onRemover: (id: string) => void
  onRestaurar: () => void
  onTentarNovamente: () => void
}

export function CopiaTurmasTurmasCard({
  turmas,
  carregando,
  erro,
  removidas,
  onRemover,
  onRestaurar,
  onTentarNovamente,
}: CopiaTurmasTurmasCardProps) {
  const selecionadas = turmas.filter(turma => !removidas.has(turma.id))
  const totalSelecionadas = selecionadas.length

  return (
    <div className="rounded-lg border border-border bg-card p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <h3 className="text-[16px] font-semibold text-foreground">Turmas</h3>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span
            className="text-[13px] font-medium text-muted-foreground tabular-nums"
            aria-live="polite"
          >
            Total: {totalSelecionadas} turma(s) a copiar
          </span>
          {removidas.size > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onRestaurar}
              className="min-h-[44px] sm:min-h-[36px]"
            >
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Restaurar lista
            </Button>
          )}
        </div>
      </div>

      {carregando ? (
        <div className="space-y-2" role="status" aria-live="polite">
          <span className="sr-only">Carregando turmas...</span>
          {[1, 2, 3].map(item => (
            <div key={item} className="h-10 rounded-lg bg-muted animate-pulse" aria-hidden="true" />
          ))}
        </div>
      ) : erro ? (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-[14px] text-foreground sm:flex-row sm:items-center sm:justify-between"
        >
          <span className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
            <span className="break-words">{erro}</span>
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onTentarNovamente}
            className="shrink-0 min-h-[44px] sm:min-h-[36px]"
          >
            <RefreshCcw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
            Tentar novamente
          </Button>
        </div>
      ) : turmas.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="Nenhuma turma neste ano letivo"
          description="Selecione outro ano letivo encerrado ou cadastre as turmas no ano de origem."
          className="py-8"
        />
      ) : totalSelecionadas === 0 ? (
        <EmptyState
          icon={ListRestart}
          title="Nenhuma turma selecionada para cópia"
          description="Restaure a lista ou selecione outro ano letivo encerrado."
          className="py-8"
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRestaurar}
              className="min-h-[44px] sm:min-h-[36px]"
            >
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              Restaurar lista
            </Button>
          }
        />
      ) : (
        <ul className="divide-y divide-border rounded-md border border-border">
          {selecionadas.map(turma => (
            <li
              key={turma.id}
              className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <p className="text-[15px] font-semibold text-foreground break-words">{turma.nome}</p>
                <p className="mt-0.5 flex flex-wrap gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
                  <span>{turma.etapaNome ?? 'Sem etapa'}</span>
                  {turma.turnos.length > 0 && <span>Turno: {turma.turnos.join(', ')}</span>}
                  {turma.tiposTurma.length > 0 && <span>Tipo: {turma.tiposTurma.join(', ')}</span>}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onRemover(turma.id)}
                aria-label={`Remover ${turma.nome} da cópia`}
                className="shrink-0 self-start text-destructive hover:text-destructive min-h-[44px] sm:min-h-[36px] sm:self-center"
              >
                <Trash2 className="mr-1.5 h-4 w-4" aria-hidden="true" />
                Remover
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
