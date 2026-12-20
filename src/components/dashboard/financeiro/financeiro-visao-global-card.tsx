'use client'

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
import type { DashboardFinanceiroVisaoGlobal } from '@/lib/faturamento-tipos'

type Props = {
  data: DashboardFinanceiroVisaoGlobal
  tooltip?: string
  className?: string
}

export function FinanceiroVisaoGlobalCard({ data, tooltip, className }: Props) {
  return (
    <Card className={className}>
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <CardTitle>Visão global e por tipo</CardTitle>
          <ChartInfoTooltip text={tooltip} />
        </div>
      </CardHeader>
      <CardContent>
        <div className="hidden md:block">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="bg-muted">Tipo</TableHead>
                  <TableHead className="bg-muted text-right">Previsto no mês</TableHead>
                  <TableHead className="bg-muted text-right">Recebido no mês</TableHead>
                  <TableHead className="bg-muted text-right">Vencido</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.linhas.map((linha) => (
                  <TableRow key={linha.tipo}>
                    <TableCell className="font-medium text-foreground">{linha.label}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatarMoeda(linha.previstoMes)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatarMoeda(linha.recebidoMes)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatarMoeda(linha.vencido)}
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow className="border-t-2 border-border bg-muted/60 hover:bg-muted/60">
                  <TableCell className="font-semibold text-foreground">Total</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums text-foreground">
                    {formatarMoeda(data.total.previstoMes)}
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums text-foreground">
                    {formatarMoeda(data.total.recebidoMes)}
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
                  <dt className="text-muted-foreground">Previsto no mês</dt>
                  <dd className="tabular-nums text-foreground">
                    {formatarMoeda(linha.previstoMes)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">Recebido no mês</dt>
                  <dd className="tabular-nums text-foreground">
                    {formatarMoeda(linha.recebidoMes)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">Vencido</dt>
                  <dd className="tabular-nums text-foreground">{formatarMoeda(linha.vencido)}</dd>
                </div>
              </dl>
            </li>
          ))}
          <li className="rounded-lg border border-border bg-muted/60 p-3">
            <p className="text-[15px] font-semibold text-foreground">Total</p>
            <dl className="mt-2 grid grid-cols-1 gap-1.5 text-[14px]">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">Previsto no mês</dt>
                <dd className="font-semibold tabular-nums text-foreground">
                  {formatarMoeda(data.total.previstoMes)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">Recebido no mês</dt>
                <dd className="font-semibold tabular-nums text-foreground">
                  {formatarMoeda(data.total.recebidoMes)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">Vencido</dt>
                <dd className="font-semibold tabular-nums text-foreground">
                  {formatarMoeda(data.total.vencido)}
                </dd>
              </div>
            </dl>
          </li>
        </ul>
      </CardContent>
    </Card>
  )
}
