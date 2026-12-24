'use client'

import type { ReactNode } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { ChartInfoTooltip } from '@/components/dashboard/chart-helpers'
import { formatarMoeda } from '@/lib/faturamento-calculo'
import { rotuloKpiPeriodo, type PeriodoReferencia } from '@/lib/faturamento-periodo'
import type { DashboardFinanceiroVisaoGlobal } from '@/lib/faturamento-tipos'

type Props = {
  data: DashboardFinanceiroVisaoGlobal
  periodo?: PeriodoReferencia
  tooltip?: string
  headerRight?: ReactNode
  loading?: boolean
  className?: string
}

export function FinanceiroVisaoGlobalCard({ data, periodo = 'ano', tooltip, headerRight, loading, className }: Props) {
  const sufixo = rotuloKpiPeriodo(periodo)
  return (
    <Card className={className}>
      <CardHeader>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <CardTitle>Visão global e por tipo</CardTitle>
            <p className="mt-1 text-[13px] text-muted-foreground">
              Não muda com o filtro de Tipo de cobrança.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {headerRight}
            <ChartInfoTooltip text={tooltip} />
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="h-48 animate-pulse rounded-lg bg-muted" aria-hidden="true" />
        ) : (
        <>
        <div className="hidden md:block">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="bg-muted">Tipo</TableHead>
                  <TableHead className="bg-muted text-right">Previsto no {sufixo}</TableHead>
                  <TableHead className="bg-muted text-right">Recebido no {sufixo}</TableHead>
                  <TableHead className="bg-muted text-right">Vencido no {sufixo}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.linhas.map((linha) => (
                  <TableRow key={linha.tipo}>
                    <TableCell className="font-medium text-foreground">{linha.label}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatarMoeda(linha.previstoPeriodo)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatarMoeda(linha.recebidoPeriodo)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatarMoeda(linha.vencido)}
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow className="border-t-2 border-border bg-muted/60 hover:bg-muted/60">
                  <TableCell className="font-semibold text-foreground">Total</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums text-foreground">
                    {formatarMoeda(data.total.previstoPeriodo)}
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums text-foreground">
                    {formatarMoeda(data.total.recebidoPeriodo)}
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums text-foreground">
                    {formatarMoeda(data.total.vencido)}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>
        </div>

        <ul className="space-y-3 md:hidden">
          {data.linhas.map((linha) => (
            <li key={linha.tipo} className="rounded-lg border border-border bg-card p-3">
              <p className="text-[15px] font-medium text-foreground">{linha.label}</p>
              <dl className="mt-2 grid grid-cols-1 gap-1.5 text-[14px]">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">Previsto no {sufixo}</dt>
                  <dd className="tabular-nums text-foreground">
                    {formatarMoeda(linha.previstoPeriodo)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">Recebido no {sufixo}</dt>
                  <dd className="tabular-nums text-foreground">
                    {formatarMoeda(linha.recebidoPeriodo)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">Vencido no {sufixo}</dt>
                  <dd className="tabular-nums text-foreground">{formatarMoeda(linha.vencido)}</dd>
                </div>
              </dl>
            </li>
          ))}
          <li className="rounded-lg border border-border bg-muted/60 p-3">
            <p className="text-[15px] font-semibold text-foreground">Total</p>
            <dl className="mt-2 grid grid-cols-1 gap-1.5 text-[14px]">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">Previsto no {sufixo}</dt>
                <dd className="font-semibold tabular-nums text-foreground">
                  {formatarMoeda(data.total.previstoPeriodo)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">Recebido no {sufixo}</dt>
                <dd className="font-semibold tabular-nums text-foreground">
                  {formatarMoeda(data.total.recebidoPeriodo)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">Vencido no {sufixo}</dt>
                <dd className="font-semibold tabular-nums text-foreground">
                  {formatarMoeda(data.total.vencido)}
                </dd>
              </div>
            </dl>
          </li>
        </ul>
        </>
        )}
      </CardContent>
    </Card>
  )
}
