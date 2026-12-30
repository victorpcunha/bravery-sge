'use client'

import { Label } from '@/components/ui/label'
import { PillToggleGroup } from '@/components/ui/pill-toggle'
import type { SubetapaOpcao } from '@/lib/turma-composicao'

type SubetapasEtapaSelectorProps = {
  etapaNome: string
  subetapas: SubetapaOpcao[]
  selecionadas: string[]
  onToggle: (subetapaId: string) => void
  erro?: string | null
  carregando?: boolean
}

export function SubetapasEtapaSelector({
  etapaNome,
  subetapas,
  selecionadas,
  onToggle,
  erro,
  carregando = false,
}: SubetapasEtapaSelectorProps) {
  if (carregando) {
    return (
      <p className="text-[13px] text-muted-foreground" aria-live="polite">
        Carregando subetapas...
      </p>
    )
  }

  if (subetapas.length === 0) return null

  return (
    <div className="space-y-2">
      <Label>Subetapas de {etapaNome}</Label>
      <div role="group" aria-label={`Subetapas de ${etapaNome}`}>
        <PillToggleGroup
          options={subetapas.map(subetapa => ({ value: subetapa.id, label: subetapa.nome }))}
          selectedValues={selecionadas}
          onToggleValue={onToggle}
          multiple
          size="sm"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 [&>button]:whitespace-normal [&>button]:text-left"
        />
      </div>
      {erro && (
        <p role="alert" className="text-[13px] text-destructive">
          {erro}
        </p>
      )}
    </div>
  )
}
