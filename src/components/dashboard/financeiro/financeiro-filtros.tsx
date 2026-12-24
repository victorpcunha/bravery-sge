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
import { ClickablePill } from '@/components/ui/clickable-pill'
import { PageSection } from '@/components/layout/page-section'
import { MESES_PT } from '@/lib/faturamento-calculo'
import type { PeriodoReferencia } from '@/lib/faturamento-periodo'
import type { FiltroTipoCobranca } from '@/lib/faturamento-tipos'

export type FinanceiroAnoLetivoOpcao = {
  id: string
  descricao: string
  status: string
}

type Props = {
  titulo: string
  anosLetivos: FinanceiroAnoLetivoOpcao[]
  anoId: string
  onAnoChange: (anoId: string) => void
  periodo?: PeriodoReferencia
  onPeriodoChange?: (periodo: PeriodoReferencia) => void
  tipo?: FiltroTipoCobranca
  onTipoChange?: (tipo: FiltroTipoCobranca) => void
  nota?: string
  disabled?: boolean
}

const TIPOS: { value: FiltroTipoCobranca; label: string }[] = [
  { value: 'todas', label: 'Todas' },
  { value: 'curricular', label: 'Curricular' },
  { value: 'aee_complementar', label: 'AEE e Complementares' },
]

/**
 * Card de filtros de um bloco específico do Financeiro.
 * Só renderiza os controles que realmente afetam aquele bloco.
 */
export function FinanceiroFiltroBloco({
  titulo,
  anosLetivos,
  anoId,
  onAnoChange,
  periodo,
  onPeriodoChange,
  tipo,
  onTipoChange,
  nota,
  disabled = false,
}: Props) {
  const idBase = useId().replace(/:/g, '')
  const temPeriodo = typeof onPeriodoChange === 'function' && periodo !== undefined
  const temTipo = typeof onTipoChange === 'function' && tipo !== undefined

  return (
    <PageSection variant="compact" title={titulo}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor={`financeiro-ano-${idBase}`} className="text-[14px] font-medium">
            Ano Letivo
          </Label>
          <Select
            value={anoId}
            onValueChange={onAnoChange}
            disabled={disabled || anosLetivos.length === 0}
          >
            <SelectTrigger
              id={`financeiro-ano-${idBase}`}
              aria-label={`Ano Letivo — ${titulo}`}
              className="w-full"
            >
              <SelectValue placeholder="Selecione o ano letivo" />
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

        {temPeriodo && (
          <div className="min-w-0 space-y-1.5">
            <Label
              htmlFor={`financeiro-periodo-${idBase}`}
              className="text-[14px] font-medium"
            >
              Período de referência
            </Label>
            <Select
              value={String(periodo)}
              onValueChange={(valor) =>
                onPeriodoChange!(valor === 'ano' ? 'ano' : Number(valor))
              }
              disabled={disabled}
            >
              <SelectTrigger
                id={`financeiro-periodo-${idBase}`}
                aria-label={`Período de referência — ${titulo}`}
                className="w-full"
              >
                <SelectValue placeholder="Selecione o período" />
              </SelectTrigger>
              <SelectContent>
                {MESES_PT.map((mes, indice) => (
                  <SelectItem key={mes} value={String(indice + 1)}>
                    {mes}
                  </SelectItem>
                ))}
                <SelectItem value="ano">O ano inteiro</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}

        {temTipo && (
          <div
            className={`min-w-0 space-y-1.5 ${temPeriodo ? 'sm:col-span-2 lg:col-span-1' : ''}`}
          >
            <span
              id={`financeiro-tipo-label-${idBase}`}
              className="block text-[14px] font-medium text-foreground"
            >
              Tipo de cobrança
            </span>
            <div
              role="group"
              aria-labelledby={`financeiro-tipo-label-${idBase}`}
              className="flex flex-wrap gap-2"
            >
              {TIPOS.map((opcao) => (
                <ClickablePill
                  key={opcao.value}
                  label={opcao.label}
                  active={tipo === opcao.value}
                  onClick={() => onTipoChange!(opcao.value)}
                  disabled={disabled}
                  className="min-h-[44px] sm:min-h-[36px]"
                />
              ))}
            </div>
          </div>
        )}
      </div>
      {nota && <p className="mt-3 text-[13px] text-muted-foreground">{nota}</p>}
    </PageSection>
  )
}
