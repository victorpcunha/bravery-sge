'use client'

import { useId } from 'react'
import { ClickablePill } from '@/components/ui/clickable-pill'
import { TAMANHOS_CALCA, TAMANHOS_CAMISA } from '@/lib/uniformes'

type UniformesAlunoFieldsProps = {
  camisa: string
  calca: string
  onChangeCamisa: (valor: string) => void
  onChangeCalca: (valor: string) => void
  disabled?: boolean
}

export function UniformesAlunoFields({
  camisa,
  calca,
  onChangeCamisa,
  onChangeCalca,
  disabled,
}: UniformesAlunoFieldsProps) {
  const idBase = useId()
  const camisaLabelId = `${idBase}-camisa`
  const calcaLabelId = `${idBase}-calca`

  const selecionar = (
    atual: string,
    opcao: string,
    onChange: (valor: string) => void
  ) => {
    onChange(atual === opcao ? '' : opcao)
  }

  return (
    <div className="space-y-5">
      <p className="text-[15px] text-muted-foreground">
        Tamanhos de uso interno para entrega de uniformes. Não são enviados ao Censo
        Escolar. Os dois campos são opcionais.
      </p>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <p id={camisaLabelId} className="text-[14px] font-medium text-foreground">
            Camisa
          </p>
          <div
            role="group"
            aria-labelledby={camisaLabelId}
            className="flex flex-wrap gap-2"
          >
            {TAMANHOS_CAMISA.map((tamanho) => (
              <ClickablePill
                key={tamanho}
                label={tamanho}
                active={camisa === tamanho}
                disabled={disabled}
                onClick={() => selecionar(camisa, tamanho, onChangeCamisa)}
                className="min-h-[44px] sm:min-h-[36px]"
              />
            ))}
          </div>
          <p className="text-[13px] text-muted-foreground">
            Selecione um tamanho. Clique novamente para desmarcar.
          </p>
        </div>

        <div className="min-w-0 space-y-2">
          <p id={calcaLabelId} className="text-[14px] font-medium text-foreground">
            Calça
          </p>
          <div
            role="group"
            aria-labelledby={calcaLabelId}
            className="flex flex-wrap gap-2"
          >
            {TAMANHOS_CALCA.map((tamanho) => (
              <ClickablePill
                key={tamanho}
                label={tamanho}
                active={calca === tamanho}
                disabled={disabled}
                onClick={() => selecionar(calca, tamanho, onChangeCalca)}
                className="min-h-[44px] sm:min-h-[36px]"
              />
            ))}
          </div>
          <p className="text-[13px] text-muted-foreground">
            Selecione um tamanho. Clique novamente para desmarcar.
          </p>
        </div>
      </div>
    </div>
  )
}
