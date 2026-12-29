'use client'

import { ArrowDown, ArrowUp, Columns3, X } from 'lucide-react'
import { PageSection } from '@/components/layout/page-section'
import { Checkbox } from '@/components/ui/checkbox'
import { Button } from '@/components/ui/button'
import type { EntidadePublica } from '@/lib/relatorios/tipos'
import { cn } from '@/lib/utils'

type Props = {
  entidade: EntidadePublica | null
  colunas: string[]
  onChange: (colunas: string[]) => void
  disabled?: boolean
}

export default function ColunasCard({ entidade, colunas, onChange, disabled = false }: Props) {
  if (!entidade) {
    return (
      <PageSection
        title="Colunas e Ordenação"
        description="Escolha quais campos serão apresentados como colunas no relatório."
      >
        <p className="text-[14px] text-muted-foreground">
          Selecione o tipo de relatório para visualizar os campos disponíveis.
        </p>
      </PageSection>
    )
  }

  const camposPorId = new Map(entidade.campos.map(c => [c.id, c]))
  const selecionadas = colunas.filter(id => camposPorId.has(id))

  const toggleCampo = (campoId: string) => {
    if (disabled) return
    onChange(
      colunas.includes(campoId)
        ? colunas.filter(id => id !== campoId)
        : [...colunas, campoId]
    )
  }

  const mover = (index: number, direcao: -1 | 1) => {
    const destino = index + direcao
    if (destino < 0 || destino >= colunas.length) return
    const proximas = [...colunas]
    const [item] = proximas.splice(index, 1)
    proximas.splice(destino, 0, item)
    onChange(proximas)
  }

  const remover = (campoId: string) => {
    onChange(colunas.filter(id => id !== campoId))
  }

  return (
    <PageSection
      title="Colunas e Ordenação"
      description="Marque os campos que vão aparecer no relatório. As colunas seguem a ordem de seleção e podem ser reordenadas manualmente abaixo."
      actions={
        <span className="text-[13px] text-muted-foreground tabular-nums">
          {selecionadas.length} coluna(s) selecionada(s)
        </span>
      }
    >
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {entidade.grupos.map(grupo => {
            const campos = entidade.campos.filter(c => c.grupo === grupo.id)
            if (campos.length === 0) return null
            return (
              <fieldset
                key={grupo.id}
                className="rounded-lg border border-border bg-muted/20 p-3"
              >
                <legend className="px-1 text-[13px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {grupo.nome}
                </legend>
                <div className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {campos.map(campo => {
                    const inputId = `relatorio-coluna-${campo.id}`
                    const checked = colunas.includes(campo.id)
                    return (
                      <label
                        key={campo.id}
                        htmlFor={inputId}
                        className={cn(
                          'flex cursor-pointer items-start gap-2 rounded-md px-1.5 py-1 text-[14px] leading-snug text-foreground transition-colors hover:bg-accent',
                          disabled && 'cursor-not-allowed opacity-60'
                        )}
                      >
                        <Checkbox
                          id={inputId}
                          checked={checked}
                          onCheckedChange={() => toggleCampo(campo.id)}
                          disabled={disabled}
                          className="mt-0.5"
                        />
                        <span>{campo.rotulo}</span>
                      </label>
                    )
                  })}
                </div>
              </fieldset>
            )
          })}
        </div>

        <div className="rounded-lg border border-border bg-card p-4">
          <div className="mb-3 flex items-start gap-2">
            <Columns3 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <h3 className="text-[15px] font-semibold text-foreground">Ordem das Colunas</h3>
              <p className="text-[13px] text-muted-foreground">
                As colunas aparecem na ordem em que foram selecionadas. Use as setas para
                reordenar ou o X para remover uma coluna, sem desmarcar as demais.
              </p>
            </div>
          </div>

          {selecionadas.length === 0 ? (
            <p className="rounded-md border border-dashed border-border px-3 py-4 text-center text-[13px] text-muted-foreground">
              Nenhuma coluna selecionada ainda.
            </p>
          ) : (
            <ol className="space-y-2">
              {selecionadas.map((campoId, index) => {
                const campo = camposPorId.get(campoId)
                if (!campo) return null
                return (
                  <li
                    key={campoId}
                    className="flex items-center gap-2 rounded-md border border-border bg-background px-3 py-2"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm bg-muted text-[12px] font-semibold tabular-nums text-muted-foreground">
                      {index + 1}
                    </span>
                    <span className="min-w-0 flex-1 text-[14px] font-medium text-foreground">
                      {campo.rotulo}
                    </span>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => mover(index, -1)}
                        disabled={disabled || index === 0}
                        aria-label={`Mover ${campo.rotulo} para cima`}
                        className="min-h-[36px] min-w-[36px]"
                      >
                        <ArrowUp className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => mover(index, 1)}
                        disabled={disabled || index === selecionadas.length - 1}
                        aria-label={`Mover ${campo.rotulo} para baixo`}
                        className="min-h-[36px] min-w-[36px]"
                      >
                        <ArrowDown className="h-4 w-4" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => remover(campoId)}
                        disabled={disabled}
                        aria-label={`Remover coluna ${campo.rotulo}`}
                        className="min-h-[36px] min-w-[36px] text-destructive hover:text-destructive"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </li>
                )
              })}
            </ol>
          )}
        </div>
      </div>
    </PageSection>
  )
}
