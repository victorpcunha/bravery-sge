'use client'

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
import { FinanceiroEscopos } from '@/components/dashboard/financeiro/financeiro-escopos'
import { MESES_PT } from '@/lib/faturamento-calculo'
import type { PeriodoReferencia } from '@/lib/faturamento-periodo'
import type { FiltroTipoCobranca } from '@/lib/faturamento-tipos'

export type FinanceiroAnoLetivoOpcao = {
  id: string
  descricao: string
  status: string
}

type FinanceiroFiltrosProps = {
  anosLetivos: FinanceiroAnoLetivoOpcao[]
  anoId: string
  onAnoChange: (anoId: string) => void
  periodo: PeriodoReferencia
  onPeriodoChange: (periodo: PeriodoReferencia) => void
  tipo: FiltroTipoCobranca
  onTipoChange: (tipo: FiltroTipoCobranca) => void
  disabled?: boolean
}

const TIPOS: { value: FiltroTipoCobranca; label: string }[] = [
  { value: 'todas', label: 'Todas' },
  { value: 'curricular', label: 'Curricular' },
  { value: 'aee_complementar', label: 'AEE e Complementares' },
]

export function FinanceiroFiltros({
  anosLetivos,
  anoId,
  onAnoChange,
  periodo,
  onPeriodoChange,
  tipo,
  onTipoChange,
  disabled = false,
}: FinanceiroFiltrosProps) {
  return (
    <PageSection variant="compact" title="Filtros">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="financeiro-ano-letivo" className="text-[14px] font-medium">
            Ano Letivo
          </Label>
          <Select
            value={anoId}
            onValueChange={onAnoChange}
            disabled={disabled || anosLetivos.length === 0}
          >
            <SelectTrigger id="financeiro-ano-letivo" aria-label="Ano Letivo" className="w-full">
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

        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="financeiro-periodo-referencia" className="text-[14px] font-medium">
            Período de referência
          </Label>
          <Select
            value={String(periodo)}
            onValueChange={(valor) => onPeriodoChange(valor === 'ano' ? 'ano' : Number(valor))}
            disabled={disabled}
          >
            <SelectTrigger
              id="financeiro-periodo-referencia"
              aria-label="Período de referência"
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

        <div className="min-w-0 space-y-1.5 sm:col-span-2 lg:col-span-1">
          <span id="financeiro-tipo-label" className="block text-[14px] font-medium text-foreground">
            Tipo de cobrança
          </span>
          <div
            role="group"
            aria-labelledby="financeiro-tipo-label"
            className="flex flex-wrap gap-2"
          >
            {TIPOS.map((opcao) => (
              <ClickablePill
                key={opcao.value}
                label={opcao.label}
                active={tipo === opcao.value}
                onClick={() => onTipoChange(opcao.value)}
                disabled={disabled}
                className="min-h-[44px] sm:min-h-[36px]"
              />
            ))}
          </div>
        </div>
      </div>
      <FinanceiroEscopos />
    </PageSection>
  )
}
