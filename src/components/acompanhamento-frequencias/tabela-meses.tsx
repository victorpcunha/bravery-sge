'use client'

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import type { CriterioFrequencia, LinhaMes } from '@/lib/acompanhamento-frequencia'
import { fmtInt, fmtPercentual, rotuloLancamentos, SEM_REGISTROS } from './format'
import AlertaFrequencia from './alerta-frequencia'

type Props = {
  meses: LinhaMes[]
  criterio: CriterioFrequencia
  frequenciaMinima: number
}

export default function TabelaMeses({ meses, criterio, frequenciaMinima }: Props) {
  const rotulo = rotuloLancamentos(criterio)

  const total = meses.reduce(
    (acumulado, mes) => ({
      lancamentos: acumulado.lancamentos + mes.totais.lancamentos,
      presencas: acumulado.presencas + mes.totais.presencas,
      faltas: acumulado.faltas + mes.totais.faltas,
    }),
    { lancamentos: 0, presencas: 0, faltas: 0 }
  )
  const totalPercentual =
    total.lancamentos > 0 ? Math.round((total.presencas / total.lancamentos) * 100) : null
  const totalAbaixo = totalPercentual !== null && totalPercentual < frequenciaMinima
  const totalSemRegistros = total.lancamentos === 0

  return (
    <section className="p-4 sm:p-6" aria-label="Frequência por mês">
      <div>
        <h3 className="font-display text-[20px] font-semibold leading-snug text-foreground">
          Por mês
        </h3>
        <p className="mt-1 text-[13px] text-muted-foreground">
          Evolução dos lançamentos no ano letivo
        </p>
      </div>

      {meses.length === 0 ? (
        <p className="py-6 text-center text-[13px] text-muted-foreground">
          Não há meses no ano letivo para exibir.
        </p>
      ) : (
        <>
          <div className="mt-4 hidden rounded-lg border border-border md:block">
            <Table className="table-fixed">
              <TableHeader>
                <TableRow className="bg-muted hover:bg-muted">
                  <TableHead className="w-[24%] text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Mês
                  </TableHead>
                  <TableHead className="w-[20%] text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {rotulo}
                  </TableHead>
                  <TableHead className="w-[18%] text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Presenças
                  </TableHead>
                  <TableHead className="w-[16%] text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Faltas
                  </TableHead>
                  <TableHead className="w-[22%] text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    % de frequência
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {meses.map((mes, indice) => {
                  const semRegistros = mes.totais.lancamentos === 0
                  const abaixo =
                    !semRegistros &&
                    mes.totais.percentual !== null &&
                    mes.totais.percentual < frequenciaMinima
                  return (
                    <TableRow
                      key={mes.chave}
                      className={cn(indice % 2 === 1 && 'bg-muted/20')}
                    >
                      <TableCell className="text-[14px] font-medium text-foreground">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <span className="truncate">{mes.label}</span>
                          {abaixo && <AlertaFrequencia />}
                        </div>
                      </TableCell>
                      <TableCell className="text-right text-[13px] tabular-nums text-foreground">
                        {semRegistros ? '—' : fmtInt(mes.totais.lancamentos)}
                      </TableCell>
                      <TableCell className="text-right text-[13px] tabular-nums text-foreground">
                        {semRegistros ? '—' : fmtInt(mes.totais.presencas)}
                      </TableCell>
                      <TableCell
                        className={cn(
                          'text-right text-[13px] tabular-nums',
                          abaixo ? 'font-semibold text-destructive' : 'text-foreground'
                        )}
                      >
                        {semRegistros ? '—' : fmtInt(mes.totais.faltas)}
                      </TableCell>
                      <TableCell
                        className={cn(
                          'text-right text-[13px] font-semibold tabular-nums',
                          abaixo ? 'text-destructive' : 'text-foreground'
                        )}
                      >
                        {fmtPercentual(mes.totais.percentual)}
                      </TableCell>
                    </TableRow>
                  )
                })}

                <TableRow className="border-t border-border bg-muted/40 hover:bg-muted/40">
                  <TableCell className="text-[14px] font-semibold text-foreground">Total</TableCell>
                  <TableCell className="text-right text-[13px] font-semibold tabular-nums text-foreground">
                    {totalSemRegistros ? '—' : fmtInt(total.lancamentos)}
                  </TableCell>
                  <TableCell className="text-right text-[13px] font-semibold tabular-nums text-foreground">
                    {totalSemRegistros ? '—' : fmtInt(total.presencas)}
                  </TableCell>
                  <TableCell className="text-right text-[13px] font-semibold tabular-nums text-foreground">
                    {totalSemRegistros ? '—' : fmtInt(total.faltas)}
                  </TableCell>
                  <TableCell
                    className={cn(
                      'text-right text-[13px] font-semibold tabular-nums',
                      totalAbaixo ? 'text-destructive' : 'text-foreground'
                    )}
                  >
                    {fmtPercentual(totalPercentual)}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>

          <div className="mt-4 space-y-3 md:hidden">
            {meses.map((mes) => {
              const semRegistros = mes.totais.lancamentos === 0
              const abaixo =
                !semRegistros &&
                mes.totais.percentual !== null &&
                mes.totais.percentual < frequenciaMinima
              return (
                <div key={mes.chave} className="rounded-lg border border-border p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-1 items-center gap-1.5">
                      <p className="truncate text-[14px] font-semibold text-foreground">
                        {mes.label}
                      </p>
                      {abaixo && <AlertaFrequencia />}
                    </div>
                    <span
                      className={cn(
                        'text-[14px] font-bold tabular-nums',
                        abaixo ? 'text-destructive' : 'text-foreground'
                      )}
                    >
                      {fmtPercentual(mes.totais.percentual)}
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-[13px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">{rotulo}</span>
                      <span className="font-medium tabular-nums text-foreground">
                        {semRegistros ? '—' : fmtInt(mes.totais.lancamentos)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">Presenças</span>
                      <span className="font-medium tabular-nums text-foreground">
                        {semRegistros ? '—' : fmtInt(mes.totais.presencas)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">Faltas</span>
                      <span
                        className={cn(
                          'font-medium tabular-nums',
                          abaixo ? 'font-semibold text-destructive' : 'text-foreground'
                        )}
                      >
                        {semRegistros ? '—' : fmtInt(mes.totais.faltas)}
                      </span>
                    </div>
                  </div>
                </div>
              )
            })}

            <div className="rounded-lg border border-border bg-muted/40 p-3">
              <div className="flex items-start justify-between gap-3">
                <p className="text-[14px] font-semibold text-foreground">Total</p>
                <span
                  className={cn(
                    'text-[14px] font-bold tabular-nums',
                    totalAbaixo ? 'text-destructive' : 'text-foreground'
                  )}
                >
                  {fmtPercentual(totalPercentual)}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-[13px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">{rotulo}</span>
                  <span className="font-medium tabular-nums text-foreground">
                    {totalSemRegistros ? '—' : fmtInt(total.lancamentos)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Presenças</span>
                  <span className="font-medium tabular-nums text-foreground">
                    {totalSemRegistros ? '—' : fmtInt(total.presencas)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Faltas</span>
                  <span className="font-medium tabular-nums text-foreground">
                    {totalSemRegistros ? '—' : fmtInt(total.faltas)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      <p className="mt-3 text-[12px] text-muted-foreground">
        A linha de total soma os lançamentos do ano letivo e calcula o percentual sobre o total de
        presenças ÷ lançamentos (não é a média das porcentagens mensais). Meses sem lançamentos
        aparecem como &quot;{SEM_REGISTROS}&quot;.
      </p>
    </section>
  )
}
