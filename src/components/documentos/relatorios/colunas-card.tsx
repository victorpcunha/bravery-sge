'use client'

import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { ArrowDown, ArrowUp, Columns3, GripVertical, X } from 'lucide-react'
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

type DragState = {
  id: string
  fromIndex: number
  targetIndex: number
}

export default function ColunasCard({ entidade, colunas, onChange, disabled = false }: Props) {
  const [drag, setDrag] = useState<DragState | null>(null)
  const itemRefs = useRef<Map<string, HTMLLIElement>>(new Map())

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

  const moverPara = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) return
    if (fromIndex < 0 || fromIndex >= selecionadas.length) return
    if (toIndex < 0 || toIndex >= selecionadas.length) return
    const proximas = [...selecionadas]
    const [item] = proximas.splice(fromIndex, 1)
    proximas.splice(toIndex, 0, item)
    onChange(proximas)
  }

  const mover = (index: number, direcao: -1 | 1) => {
    const destino = index + direcao
    if (destino < 0 || destino >= selecionadas.length) return
    moverPara(index, destino)
  }

  const remover = (campoId: string) => {
    if (disabled) return
    onChange(colunas.filter(id => id !== campoId))
  }

  const iniciarArraste = (
    event: ReactPointerEvent<HTMLButtonElement>,
    campoId: string,
    index: number
  ) => {
    if (disabled || selecionadas.length < 2) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    setDrag({ id: campoId, fromIndex: index, targetIndex: index })
  }

  const moverArraste = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!drag) return
    event.preventDefault()
    let targetIndex = selecionadas.length - 1
    for (let i = 0; i < selecionadas.length; i++) {
      const el = itemRefs.current.get(selecionadas[i])
      if (!el) continue
      const rect = el.getBoundingClientRect()
      if (event.clientY < rect.top + rect.height / 2) {
        targetIndex = i
        break
      }
    }
    setDrag(prev =>
      prev && prev.targetIndex !== targetIndex ? { ...prev, targetIndex } : prev
    )
  }

  const finalizarArraste = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!drag) return
    event.preventDefault()
    try {
      event.currentTarget.releasePointerCapture(event.pointerId)
    } catch {
      // ignorado quando o ponteiro já não está capturado
    }
    const { fromIndex, targetIndex } = drag
    setDrag(null)
    moverPara(fromIndex, targetIndex)
  }

  const cancelarArraste = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!drag) return
    try {
      event.currentTarget.releasePointerCapture(event.pointerId)
    } catch {
      // ignorado
    }
    setDrag(null)
  }

  return (
    <PageSection
      title="Colunas e Ordenação"
      description="Marque os campos que vão aparecer no relatório. As colunas seguem a ordem de seleção e podem ser reordenadas arrastando ou usando as setas."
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
                Arraste uma coluna pela alça para movê-la diretamente para a posição desejada ou
                use as setas para subir/descer. O X remove a coluna sem desmarcar as demais.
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
                const arrastando = drag?.id === campoId
                const destinoArraste =
                  drag !== null && drag.targetIndex === index && drag.fromIndex !== index
                return (
                  <li
                    key={campoId}
                    ref={el => {
                      if (el) itemRefs.current.set(campoId, el)
                      else itemRefs.current.delete(campoId)
                    }}
                    className={cn(
                      'flex items-center gap-2 rounded-md border border-border bg-background px-3 py-2 transition-colors',
                      arrastando && 'border-primary opacity-60',
                      destinoArraste && 'border-primary ring-2 ring-primary/30'
                    )}
                  >
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onPointerDown={e => iniciarArraste(e, campoId, index)}
                      onPointerMove={moverArraste}
                      onPointerUp={finalizarArraste}
                      onPointerCancel={cancelarArraste}
                      disabled={disabled || selecionadas.length < 2}
                      aria-label={`Arrastar ${campo.rotulo}`}
                      title={
                        selecionadas.length < 2
                          ? 'Adicione mais colunas para reordenar'
                          : 'Arrastar para reordenar'
                      }
                      className="min-h-[36px] min-w-[36px] shrink-0 cursor-grab touch-none select-none active:cursor-grabbing"
                    >
                      <GripVertical className="h-4 w-4" aria-hidden="true" />
                    </Button>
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
