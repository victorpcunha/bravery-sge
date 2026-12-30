'use client'

import { GraduationCap, Layers } from 'lucide-react'
import { EmptyState } from '@/components/ui/empty-state'
import { PillToggleGroup } from '@/components/ui/pill-toggle'
import type { EstruturaEtapaTurma } from '@/lib/turma-composicao'

export type EtapaComponenteOpcao = {
  id: string
  codigo: number
  nome: string
}

type ComposicaoEtapasCardProps = {
  etapasComponentes: EtapaComponenteOpcao[]
  selecionadas: string[]
  estruturaPorEtapa: Record<string, EstruturaEtapaTurma>
  subetapasPorEtapa: Record<string, string[]>
  onToggleEtapa: (etapaId: string) => void
  onToggleSubetapa: (etapaId: string, subetapaId: string) => void
  errosPorEtapa?: Record<string, string[]>
  erroGeral?: string | null
  carregando?: boolean
  erroCarregamento?: string | null
}

export function ComposicaoEtapasCard({
  etapasComponentes,
  selecionadas,
  estruturaPorEtapa,
  subetapasPorEtapa,
  onToggleEtapa,
  onToggleSubetapa,
  errosPorEtapa,
  erroGeral,
  carregando = false,
  erroCarregamento,
}: ComposicaoEtapasCardProps) {
  const componentesSelecionadas = etapasComponentes.filter(etapa => selecionadas.includes(etapa.id))

  return (
    <div className="border border-border rounded-lg p-5 bg-muted/40 space-y-4">
      <h3 className="font-semibold text-base flex items-center gap-2">
        <Layers className="h-4 w-4 text-primary" aria-hidden="true" />
        Etapas de Ensino da Turma Multietapa
      </h3>

      {carregando ? (
        <p className="text-[13px] text-muted-foreground" aria-live="polite">
          Carregando etapas e subetapas da estrutura acadêmica...
        </p>
      ) : erroCarregamento ? (
        <p role="alert" className="text-[13px] text-destructive">
          {erroCarregamento}
        </p>
      ) : etapasComponentes.length === 0 ? (
        <EmptyState
          icon={GraduationCap}
          title="Nenhuma etapa componente disponível"
          description="Ative as Etapas de Ensino componentes na Estrutura Acadêmica → Etapas para compor esta turma."
          className="py-6"
        />
      ) : (
        <>
          <div className="space-y-2">
            <p className="text-[13px] text-muted-foreground">
              Selecione as Etapas de Ensino que esta turma atende.
            </p>
            <div role="group" aria-label="Etapas de Ensino componentes">
              <PillToggleGroup
                options={etapasComponentes.map(etapa => ({ value: etapa.id, label: etapa.nome }))}
                selectedValues={selecionadas}
                onToggleValue={onToggleEtapa}
                multiple
                size="sm"
                className="[&>button]:whitespace-normal [&>button]:text-left"
              />
            </div>
            {selecionadas.length === 0 && (
              <p className="text-[13px] text-muted-foreground">
                Selecione ao menos uma Etapa componente para visualizar as subetapas e disciplinas.
              </p>
            )}
          </div>

          {componentesSelecionadas.length > 0 && (
            <div className="space-y-3">
              {componentesSelecionadas.map(etapa => {
                const estrutura = estruturaPorEtapa[etapa.id]
                const subetapas = estrutura?.subetapas ?? []
                const selecionadasEtapa = subetapasPorEtapa[etapa.id] ?? []
                const erros = errosPorEtapa?.[etapa.id] ?? []
                const nomeEtapa = estrutura?.nome || etapa.nome

                return (
                  <div
                    key={etapa.id}
                    className="rounded-md border border-border bg-card p-4 space-y-3"
                  >
                    <p className="text-[15px] font-semibold text-foreground">
                      {subetapas.length > 0 ? `Subetapas de ${nomeEtapa}` : nomeEtapa}
                    </p>

                    {subetapas.length > 0 ? (
                      <div role="group" aria-label={`Subetapas de ${nomeEtapa}`}>
                        <PillToggleGroup
                          options={subetapas.map(subetapa => ({ value: subetapa.id, label: subetapa.nome }))}
                          selectedValues={selecionadasEtapa}
                          onToggleValue={subetapaId => onToggleSubetapa(etapa.id, subetapaId)}
                          multiple
                          size="sm"
                          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 [&>button]:whitespace-normal [&>button]:text-left"
                        />
                      </div>
                    ) : (
                      <p className="text-[13px] text-muted-foreground">
                        Nenhuma subetapa cadastrada para esta etapa.
                      </p>
                    )}

                    {erros.map((mensagem, indice) => (
                      <p key={`${etapa.id}-${indice}`} role="alert" className="text-[13px] text-destructive">
                        {mensagem}
                      </p>
                    ))}
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}

      {erroGeral && (
        <p role="alert" className="text-[13px] text-destructive">
          {erroGeral}
        </p>
      )}
    </div>
  )
}
