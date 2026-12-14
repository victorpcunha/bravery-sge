'use client'

import { useId } from 'react'
import { ClickablePill } from '@/components/ui/clickable-pill'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  TAMANHOS_CALCA,
  TAMANHOS_CAMISA,
  type GrupoTamanhoUniforme,
} from '@/lib/uniformes'

export type ValoresFormularioUniforme = {
  camisaTamanho: string
  camisaQuantidade: string
  calcaTamanho: string
  calcaQuantidade: string
}

export type ErrosFormularioUniforme = {
  camisa?: string
  calca?: string
  geral?: string
}

type Props = {
  valores: ValoresFormularioUniforme
  onChangeTamanho: (grupo: GrupoTamanhoUniforme, tamanho: string) => void
  onChangeQuantidade: (grupo: GrupoTamanhoUniforme, valor: string) => void
  disabled?: boolean
  errors?: ErrosFormularioUniforme
  idPrefix?: string
}

export default function EntregaUniformeForm({
  valores,
  onChangeTamanho,
  onChangeQuantidade,
  disabled,
  errors,
  idPrefix,
}: Props) {
  const uid = useId()
  const base = idPrefix || uid

  const grupos: {
    grupo: GrupoTamanhoUniforme
    titulo: string
    opcoes: readonly string[]
    tamanho: string
    quantidade: string
    erro?: string
  }[] = [
    {
      grupo: 'camisa',
      titulo: 'Camisa',
      opcoes: TAMANHOS_CAMISA,
      tamanho: valores.camisaTamanho,
      quantidade: valores.camisaQuantidade,
      erro: errors?.camisa,
    },
    {
      grupo: 'calca',
      titulo: 'Calça',
      opcoes: TAMANHOS_CALCA,
      tamanho: valores.calcaTamanho,
      quantidade: valores.calcaQuantidade,
      erro: errors?.calca,
    },
  ]

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {grupos.map((item) => {
          const tituloId = `${base}-${item.grupo}-titulo`
          const inputId = `${base}-${item.grupo}-quantidade`
          const erroId = `${base}-${item.grupo}-erro`
          return (
            <div
              key={item.grupo}
              className="min-w-0 space-y-4 rounded-lg border border-border bg-muted/10 p-4"
            >
              <div className="space-y-2">
                <p id={tituloId} className="text-[15px] font-semibold text-foreground">
                  {item.titulo}
                </p>
                <div
                  role="group"
                  aria-labelledby={tituloId}
                  className="flex flex-wrap gap-2"
                >
                  {item.opcoes.map((tamanho) => (
                    <ClickablePill
                      key={tamanho}
                      label={tamanho}
                      active={item.tamanho === tamanho}
                      disabled={disabled}
                      onClick={() => onChangeTamanho(item.grupo, tamanho)}
                      className="min-h-[44px] sm:min-h-[36px]"
                    />
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor={inputId} className="text-[14px] font-medium">
                  Quantidade
                </Label>
                <Input
                  id={inputId}
                  type="number"
                  min={0}
                  step={1}
                  inputMode="numeric"
                  value={item.quantidade}
                  onChange={(e) => onChangeQuantidade(item.grupo, e.target.value)}
                  disabled={disabled}
                  placeholder="0"
                  aria-invalid={Boolean(item.erro)}
                  aria-describedby={item.erro ? erroId : undefined}
                  className="h-10 w-full tabular-nums sm:h-9"
                />
                {item.erro && (
                  <p id={erroId} role="alert" className="text-[13px] text-destructive">
                    {item.erro}
                  </p>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {errors?.geral && (
        <p role="alert" className="text-[13px] text-destructive">
          {errors.geral}
        </p>
      )}
    </div>
  )
}
