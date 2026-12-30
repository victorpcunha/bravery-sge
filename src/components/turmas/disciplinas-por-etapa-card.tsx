'use client'

import { BookOpen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PillToggleGroup } from '@/components/ui/pill-toggle'
import type { DisciplinaOpcao } from '@/lib/turma-composicao'

export type GrupoDisciplinasEtapa = {
  etapaId: string
  etapaNome: string
  disciplinas: DisciplinaOpcao[]
  selecionadas: string[]
  temMatrizAtiva: boolean
  erro?: string | null
}

type DisciplinasPorEtapaCardProps = {
  grupos: GrupoDisciplinasEtapa[]
  onToggle: (etapaId: string, disciplinaId: string) => void
  onToggleTodas: (etapaId: string) => void
  erroGeral?: string | null
}

export function DisciplinasPorEtapaCard({
  grupos,
  onToggle,
  onToggleTodas,
  erroGeral,
}: DisciplinasPorEtapaCardProps) {
  if (grupos.length === 0 && !erroGeral) return null

  return (
    <div className="border border-border rounded-lg p-5 bg-muted/40 space-y-4">
      <div className="space-y-1">
        <h3 className="font-semibold text-base flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
          Disciplinas
        </h3>
        <p className="text-[13px] text-muted-foreground">
          Selecione as disciplinas por Etapa de Ensino.
        </p>
      </div>

      {erroGeral && (
        <p role="alert" className="text-[13px] text-destructive">
          {erroGeral}
        </p>
      )}

      <div className="space-y-4">
        {grupos.map(grupo => {
          const todasSelecionadas =
            grupo.disciplinas.length > 0 &&
            grupo.disciplinas.every(disciplina => grupo.selecionadas.includes(disciplina.id))

          return (
            <div
              key={grupo.etapaId}
              className="rounded-md border border-border bg-card p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[15px] font-semibold text-foreground">{grupo.etapaNome}</p>
                {grupo.disciplinas.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onToggleTodas(grupo.etapaId)}
                  >
                    {todasSelecionadas ? 'Limpar Todas' : 'Selecionar Todas'}
                  </Button>
                )}
              </div>

              {grupo.disciplinas.length === 0 ? (
                <p className="text-[13px] text-muted-foreground">
                  {grupo.temMatrizAtiva
                    ? 'Nenhuma disciplina encontrada na matriz curricular para esta etapa.'
                    : `Não há matriz curricular ativa para ${grupo.etapaNome}.`}
                </p>
              ) : (
                <div role="group" aria-label={`Disciplinas de ${grupo.etapaNome}`}>
                  <PillToggleGroup
                    options={grupo.disciplinas.map(disciplina => ({
                      value: disciplina.id,
                      label: disciplina.nome,
                    }))}
                    selectedValues={grupo.selecionadas}
                    onToggleValue={disciplinaId => onToggle(grupo.etapaId, disciplinaId)}
                    multiple
                    size="sm"
                    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 [&>button]:whitespace-normal [&>button]:text-left"
                  />
                </div>
              )}

              {grupo.erro && (
                <p role="alert" className="text-[13px] text-destructive">
                  {grupo.erro}
                </p>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
