'use client'

import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import type {
  CriterioFrequencia,
  LinhaDisciplina,
  MesRef,
  TotaisFrequencia,
} from '@/lib/acompanhamento-frequencia'
import { fmtInt, fmtPercentual, SEM_REGISTROS } from './format'
import AlertaFrequencia from './alerta-frequencia'

type Props = {
  linhas: LinhaDisciplina[]
  total: TotaisFrequencia | null
  criterio: CriterioFrequencia
  frequenciaMinima: number
  loading?: boolean
  mes: string | null
  meses: MesRef[]
  onMesChange: (valor: string) => void
}

function CelulaNumero({
  valor,
  semRegistros,
  destaque,
}: {
  valor: number
  semRegistros: boolean
  destaque?: boolean
}) {
  return (
    <TableCell
      className={cn(
        'text-right text-[13px] tabular-nums',
        destaque ? 'font-semibold text-destructive' : 'text-foreground'
      )}
    >
      {semRegistros ? '—' : fmtInt(valor)}
    </TableCell>
  )
}

function SkeletonDisciplinas({ mobile }: { mobile?: boolean }) {
  if (mobile) {
    return (
      <div className="space-y-3" role="status" aria-live="polite">
        {[0, 1, 2].map((item) => (
          <div key={item} className="rounded-lg border border-border p-3">
            <div className="flex items-start justify-between gap-3">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-4 w-10" />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2">
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-full" />
            </div>
          </div>
        ))}
        <span className="sr-only">Carregando disciplinas...</span>
      </div>
    )
  }

  return (
    <div
      className="overflow-hidden rounded-lg border border-border"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center justify-between gap-4 border-b border-border bg-muted px-4 py-3">
        <Skeleton className="h-4 w-28" />
        <div className="flex items-center gap-4">
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-4 w-12" />
          <Skeleton className="h-4 w-16" />
        </div>
      </div>
      {[0, 1, 2, 3].map((item) => (
        <div
          key={item}
          className="flex items-center justify-between gap-4 border-b border-border px-4 py-3 last:border-b-0"
        >
          <Skeleton className="h-4 w-44" />
          <div className="flex items-center gap-4">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-4 w-12" />
            <Skeleton className="h-4 w-16" />
          </div>
        </div>
      ))}
      <span className="sr-only">Carregando disciplinas...</span>
    </div>
  )
}

export default function TabelaDisciplinas({
  linhas,
  total,
  criterio,
  frequenciaMinima,
  loading,
  mes,
  meses,
  onMesChange,
}: Props) {
  const subtitulo = mes ? `Aulas lançadas em ${meses.find((m) => m.chave === mes)?.label ?? 'período'}` : 'Aulas lançadas no ano letivo'
  const totalAbaixo =
    !!total &&
    total.lancamentos > 0 &&
    total.percentual !== null &&
    total.percentual < frequenciaMinima

  return (
    <section className="border-b border-border" aria-label="Frequência por disciplina">
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 pt-4 sm:px-6 sm:pt-6">
        <div>
          <h3 className="font-display text-[20px] font-semibold leading-snug text-foreground">
            Por disciplina
          </h3>
          <p className="mt-1 text-[13px] text-muted-foreground">{subtitulo}</p>
        </div>

        <div className="flex items-center gap-2">
          <Label
            htmlFor="periodo-disciplinas"
            className="text-[13px] font-medium text-muted-foreground"
          >
            Período
          </Label>
          <Select value={mes ?? 'ano'} onValueChange={onMesChange} disabled={loading}>
            <SelectTrigger
              id="periodo-disciplinas"
              className="h-9 w-auto min-w-[160px]"
              aria-label="Período"
            >
              <SelectValue placeholder="Período" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ano">Ano inteiro</SelectItem>
              {meses.map((opcao) => (
                <SelectItem key={opcao.chave} value={opcao.chave}>
                  {opcao.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="hidden p-4 sm:p-6 md:block">
        {loading ? (
          <SkeletonDisciplinas />
        ) : (
          <div className="overflow-hidden rounded-lg border border-border">
            <Table className="table-fixed">
              <TableHeader>
                <TableRow className="bg-muted hover:bg-muted">
                  <TableHead className="w-[32%] text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Disciplina
                  </TableHead>
                  <TableHead className="w-[16%] text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Aulas lançadas
                  </TableHead>
                  <TableHead className="w-[15%] text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Presenças
                  </TableHead>
                  <TableHead className="w-[13%] text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Faltas
                  </TableHead>
                  <TableHead className="w-[24%] text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    % de frequência
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {linhas.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-[13px] text-muted-foreground">
                      {SEM_REGISTROS}
                    </TableCell>
                  </TableRow>
                ) : (
                  linhas.map((linha, indice) => {
                    const semRegistros = linha.totais.lancamentos === 0
                    const abaixo =
                      !semRegistros &&
                      linha.totais.percentual !== null &&
                      linha.totais.percentual < frequenciaMinima
                    return (
                      <TableRow
                        key={linha.disciplinaId ?? 'sem-disciplina'}
                        className={cn(indice % 2 === 1 && 'bg-muted/20')}
                      >
                        <TableCell className="text-[14px] font-medium text-foreground">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="min-w-0 truncate" title={linha.nome}>
                              {linha.nome}
                            </span>
                            {abaixo && <AlertaFrequencia />}
                          </div>
                        </TableCell>
                        <CelulaNumero valor={linha.totais.lancamentos} semRegistros={semRegistros} />
                        <CelulaNumero valor={linha.totais.presencas} semRegistros={semRegistros} />
                        <CelulaNumero
                          valor={linha.totais.faltas}
                          semRegistros={semRegistros}
                          destaque={abaixo}
                        />
                        <TableCell
                          className={cn(
                            'text-right text-[13px] font-semibold tabular-nums',
                            abaixo ? 'text-destructive' : 'text-foreground'
                          )}
                        >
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
                    <TableCell
                      className={cn(
                        'text-right text-[13px] font-semibold tabular-nums',
                        totalAbaixo ? 'text-destructive' : 'text-foreground'
                      )}
                    >
                      {fmtPercentual(total.percentual)}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        )}
        <p className="mt-2 text-[12px] text-muted-foreground">
          {criterio === 'por_aula'
            ? 'Somente aulas efetivamente lançadas entram no cálculo.'
            : 'Somente dias efetivamente lançados entram no cálculo.'}
        </p>
      </div>

      <div className="space-y-3 p-4 md:hidden">
        {loading ? (
          <SkeletonDisciplinas mobile />
        ) : (
          <>
            {linhas.length === 0 ? (
              <p className="py-4 text-center text-[13px] text-muted-foreground">{SEM_REGISTROS}</p>
            ) : (
              linhas.map((linha) => {
                const semRegistros = linha.totais.lancamentos === 0
                const abaixo =
                  !semRegistros &&
                  linha.totais.percentual !== null &&
                  linha.totais.percentual < frequenciaMinima
                return (
                  <div
                    key={linha.disciplinaId ?? 'sem-disciplina'}
                    className="rounded-lg border border-border p-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-1 items-center gap-1.5">
                        <p
                          className="min-w-0 truncate text-[14px] font-semibold text-foreground"
                          title={linha.nome}
                        >
                          {linha.nome}
                        </p>
                        {abaixo && <AlertaFrequencia />}
                      </div>
                      <span
                        className={cn(
                          'text-[14px] font-bold tabular-nums',
                          abaixo ? 'text-destructive' : 'text-foreground'
                        )}
                      >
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
                        <span
                          className={cn(
                            'font-medium tabular-nums',
                            abaixo ? 'font-semibold text-destructive' : 'text-foreground'
                          )}
                        >
                          {semRegistros ? '—' : fmtInt(linha.totais.faltas)}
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
                  <span
                    className={cn(
                      'text-[14px] font-bold tabular-nums',
                      totalAbaixo ? 'text-destructive' : 'text-foreground'
                    )}
                  >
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
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  )
}
