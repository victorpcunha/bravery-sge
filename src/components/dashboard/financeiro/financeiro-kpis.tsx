'use client'

import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Percent,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import {
  DashboardKpiStrip,
  type DashboardKpiItem,
} from '@/components/dashboard/dashboard-kpi-strip'
import { DASHBOARD_VISUALIZATIONS } from '@/lib/dashboard-config'
import { formatarMoeda } from '@/lib/faturamento-calculo'
import type { DashboardFinanceiroKpis } from '@/lib/faturamento-tipos'

type FinanceiroKpisProps = {
  dados: DashboardFinanceiroKpis
  visivel: (id: string) => boolean
}

function tooltipDe(id: string): string {
  return DASHBOARD_VISUALIZATIONS.find((visualizacao) => visualizacao.id === id)?.tooltip ?? ''
}

function formatarPercentual(valor: number | null): string {
  if (valor === null) return '—'
  return `${valor.toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`
}

export function FinanceiroKpis({ dados, visivel }: FinanceiroKpisProps) {
  const definicoes: {
    id: string
    label: string
    value: number | string
    icon: LucideIcon
  }[] = [
    {
      id: 'financeiro.previsto-mes',
      label: 'Previsto no mês',
      value: formatarMoeda(dados.previstoMes),
      icon: Wallet,
    },
    {
      id: 'financeiro.recebido-mes',
      label: 'Recebido no mês',
      value: formatarMoeda(dados.recebidoMes),
      icon: CheckCircle2,
    },
    {
      id: 'financeiro.em-aberto',
      label: 'Em aberto',
      value: formatarMoeda(dados.emAberto),
      icon: Clock,
    },
    {
      id: 'financeiro.vencido',
      label: 'Vencido',
      value: formatarMoeda(dados.vencido),
      icon: AlertTriangle,
    },
    {
      id: 'financeiro.inadimplencia',
      label: 'Inadimplência',
      value: formatarPercentual(dados.inadimplencia),
      icon: Percent,
    },
  ]

  const itens: DashboardKpiItem[] = definicoes
    .filter((item) => visivel(item.id))
    .map((item) => ({ ...item, tooltip: tooltipDe(item.id) }))

  if (itens.length === 0) return null

  return <DashboardKpiStrip items={itens} />
}
