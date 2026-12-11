'use client'

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import type {
  CriterioFrequencia,
  LinhaDisciplina,
  TotaisFrequencia,
} from '@/lib/acompanhamento-frequencia'
import { fmtInt, fmtPercentual, SEM_REGISTROS } from './format'

type Props = {
  linhas: LinhaDisciplina[]
  total: TotaisFrequencia | null
  criterio: CriterioFrequencia
  rotuloMes: string | null
}

function CelulaNumero({ valor, semRegistros }: { valor: number; semRegistros: boolean }) {
  return (
    <TableCell className="text-right text-[13px] tabular-nums text-foreground">
      {semRegistros ? '—' : fmtInt(valor)}
    </TableCell>
  )
}

export default function TabelaDisciplinas({ linhas, total, criterio, rotuloMes }: Props) {
  const subtitulo = rotuloMes
    ? `Aulas lançadas em ${rotuloMes}`
    : 'Aulas lançadas no ano letivo'

  return (
    <section className="border-b border-border" aria-label="Frequência por disciplina">
      <div className="px-4 pt-4 sm:px-6 sm:pt-6">
        <h3 className="font-display text-[20px] font-semibold leading-snug text-foreground">
          Por disciplina
        </h3>
        <p className="mt-1 text-[13px] text-muted-foreground">{subtitulo}</p>
      </div>

      <div className="hidden p-4 sm:p-6 md:block">
        <div className="overflow-hidden rounded-lg border border-border">
          <Table className="table-fixed">
            <TableHeader>
              <TableRow className="bg-muted hover:bg-muted">
                <TableHead className="w-[30%] text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Disciplina
                </TableHead>
                <TableHead className="w-[14%] text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Aulas lançadas
                </TableHead>
                <TableHead className="w-[12%] text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Presenças
                </TableHead>
                <TableHead className="w-[10%] text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Faltas
                </TableHead>
                <TableHead className="w-[18%] text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Faltas justificadas
                </TableHead>
                <TableHead className="w-[16%] text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  % de frequência
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {linhas.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-[13px] text-muted-foreground">
                    {SEM_REGISTROS}
                  </TableCell>
                </TableRow>
              ) : (
                linhas.map((linha, indice) => {
                  const semRegistros = linha.totais.lancamentos === 0
                  return (
                    <TableRow
                      key={linha.disciplinaId ?? 'sem-disciplina'}
                      className={cn(indice % 2 === 1 && 'bg-muted/20')}
                    >
                      <TableCell className="text-[14px] font-medium text-foreground">
                        {linha.nome}
                      </TableCell>
                      <CelulaNumero valor={linha.totais.lancamentos} semRegistros={semRegistros} />
                      <CelulaNumero valor={linha.totais.presencas} semRegistros={semRegistros} />
                      <CelulaNumero valor={linha.totais.faltas} semRegistros={semRegistros} />
                      <CelulaNumero
                        valor={linha.totais.faltasJustificadas}
                        semRegistros={semRegistros}
                      />
                      <TableCell className="text-right text-[13px] font-semibold tabular-nums text-foreground">
                        {fmtPercentual(linha.totais.percentual)}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}

              {total && (
                <TableRow className="border-t border-border bg-muted/40 hover:bg-muted/40">
                  <TableCell className="text-[14px] font-semibold text-foreground">Total</TableCell>
                  <CelulaNumero
                    valor={total.lancamentos}
                    semRegistros={total.lancamentos === 0}
                  />
                  <CelulaNumero valor={total.presencas} semRegistros={total.lancamentos === 0} />
                  <CelulaNumero valor={total.faltas} semRegistros={total.lancamentos === 0} />
                  <CelulaNumero
                    valor={total.faltasJustificadas}
                    semRegistros={total.lancamentos === 0}
                  />
                  <TableCell className="text-right text-[13px] font-semibold tabular-nums text-foreground">
                    {fmtPercentual(total.percentual)}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        <p className="mt-2 text-[12px] text-muted-foreground">
          {criterio === 'por_aula'
            ? 'Somente aulas efetivamente lançadas entram no cálculo.'
            : 'Somente dias efetivamente lançados entram no cálculo.'}
        </p>
      </div>

      <div className="space-y-3 p-4 md:hidden">
        {linhas.length === 0 ? (
          <p className="py-4 text-center text-[13px] text-muted-foreground">{SEM_REGISTROS}</p>
        ) : (
          linhas.map((linha) => {
            const semRegistros = linha.totais.lancamentos === 0
            return (
              <div key={linha.disciplinaId ?? 'sem-disciplina'} className="rounded-lg border border-border p-3">
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 flex-1 truncate text-[14px] font-semibold text-foreground">
                    {linha.nome}
                  </p>
                  <span className="text-[14px] font-bold tabular-nums text-foreground">
                    {fmtPercentual(linha.totais.percentual)}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-[13px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Aulas lançadas</span>
                    <span className="font-medium tabular-nums text-foreground">
                      {semRegistros ? '—' : fmtInt(linha.totais.lancamentos)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Presenças</span>
                    <span className="font-medium tabular-nums text-foreground">
                      {semRegistros ? '—' : fmtInt(linha.totais.presencas)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Faltas</span>
                    <span className="font-medium tabular-nums text-foreground">
                      {semRegistros ? '—' : fmtInt(linha.totais.faltas)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Justificadas</span>
                    <span className="font-medium tabular-nums text-foreground">
                      {semRegistros ? '—' : fmtInt(linha.totais.faltasJustificadas)}
                    </span>
                  </div>
                </div>
              </div>
            )
          })
        )}

        {total && (
          <div className="rounded-lg border border-border bg-muted/40 p-3">
            <div className="flex items-start justify-between gap-3">
              <p className="text-[14px] font-semibold text-foreground">Total</p>
              <span className="text-[14px] font-bold tabular-nums text-foreground">
                {fmtPercentual(total.percentual)}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-[13px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Aulas lançadas</span>
                <span className="font-medium tabular-nums text-foreground">
                  {total.lancamentos === 0 ? '—' : fmtInt(total.lancamentos)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Presenças</span>
                <span className="font-medium tabular-nums text-foreground">
                  {total.lancamentos === 0 ? '—' : fmtInt(total.presencas)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Faltas</span>
                <span className="font-medium tabular-nums text-foreground">
                  {total.lancamentos === 0 ? '—' : fmtInt(total.faltas)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Justificadas</span>
                <span className="font-medium tabular-nums text-foreground">
                  {total.lancamentos === 0 ? '—' : fmtInt(total.faltasJustificadas)}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
