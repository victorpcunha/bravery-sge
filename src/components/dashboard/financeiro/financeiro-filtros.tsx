'use client'

import { useId } from 'react'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { MESES_PT } from '@/lib/faturamento-calculo'
import type { PeriodoReferencia } from '@/lib/faturamento-periodo'
import type { FiltroTipoCobranca } from '@/lib/faturamento-tipos'

export type FinanceiroAnoLetivoOpcao = {
  id: string
  descricao: string
  status: string
}

type Props = {
  anosLetivos: FinanceiroAnoLetivoOpcao[]
  anoId: string
  onAnoChange: (anoId: string) => void
  periodo?: PeriodoReferencia
  onPeriodoChange?: (periodo: PeriodoReferencia) => void
  tipo?: FiltroTipoCobranca
  onTipoChange?: (tipo: FiltroTipoCobranca) => void
  disabled?: boolean
}

const TIPOS: { value: FiltroTipoCobranca; label: string }[] = [
  { value: 'todas', label: 'Todas' },
  { value: 'curricular', label: 'Curricular' },
  { value: 'aee_complementar', label: 'AEE e Complementares' },
]

/**
 * Filtros compactos com rótulos, exibidos dentro do cabeçalho do próprio card,
 * à direita do título e antes do tooltip.
 */
export function FinanceiroFiltroInline({
  anosLetivos,
  anoId,
  onAnoChange,
  periodo,
  onPeriodoChange,
  tipo,
  onTipoChange,
  disabled = false,
}: Props) {
  const idBase = useId().replace(/:/g, '')
  const idAno = `financeiro-filtro-ano-${idBase}`
  const idPeriodo = `financeiro-filtro-periodo-${idBase}`
  const idTipo = `financeiro-filtro-tipo-${idBase}`

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <div className="flex items-center gap-1.5">
        <Label
          htmlFor={idAno}
          className="whitespace-nowrap text-[12px] font-medium text-muted-foreground"
        >
          Ano letivo
        </Label>
        <Select
          value={anoId}
          onValueChange={onAnoChange}
          disabled={disabled || anosLetivos.length === 0}
        >
          <SelectTrigger
            id={idAno}
            className="h-9 w-auto min-w-[100px] max-w-[160px] bg-card text-[13px]"
          >
            <SelectValue placeholder="Selecione" />
          </SelectTrigger>
          <SelectContent>
            {anosLetivos.map((ano) => (
              <SelectItem key={ano.id} value={ano.id}>
                {ano.descricao}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {onPeriodoChange && periodo !== undefined && (
        <div className="flex items-center gap-1.5">
          <Label
            htmlFor={idPeriodo}
            className="whitespace-nowrap text-[12px] font-medium text-muted-foreground"
          >
            Período
          </Label>
          <Select
            value={String(periodo)}
            onValueChange={(valor) => onPeriodoChange(valor === 'ano' ? 'ano' : Number(valor))}
            disabled={disabled}
          >
            <SelectTrigger
              id={idPeriodo}
              className="h-9 w-auto min-w-[120px] max-w-[170px] bg-card text-[13px]"
            >
              <SelectValue placeholder="Selecione" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ano">Ano todo</SelectItem>
              {MESES_PT.map((mes, indice) => (
                <SelectItem key={mes} value={String(indice + 1)}>
                  {mes}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {onTipoChange && tipo !== undefined && (
        <div className="flex items-center gap-1.5">
          <Label
            htmlFor={idTipo}
            className="whitespace-nowrap text-[12px] font-medium text-muted-foreground"
          >
            Tipo de cobrança
          </Label>
          <Select
            value={tipo}
            onValueChange={(valor) => onTipoChange(valor as FiltroTipoCobranca)}
            disabled={disabled}
          >
            <SelectTrigger
              id={idTipo}
              className="h-9 w-auto min-w-[110px] max-w-[190px] bg-card text-[13px]"
            >
              <SelectValue placeholder="Selecione" />
            </SelectTrigger>
            <SelectContent>
              {TIPOS.map((opcao) => (
                <SelectItem key={opcao.value} value={opcao.value}>
                  {opcao.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
    </div>
  )
}
