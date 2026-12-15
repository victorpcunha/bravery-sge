'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Pagination } from '@/components/ui/pagination'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import type { LinhaTurma } from '@/lib/acompanhamento-frequencia'
import { fmtInt, fmtPercentual, SEM_REGISTROS } from './format'
import AlertaFrequencia from './alerta-frequencia'

const ITENS_POR_PAGINA = 10

type Props = {
  linhas: LinhaTurma[]
  frequenciaMinima: number
  loading?: boolean
  onAlunoClick: (alunoId: string) => void
}

function SkeletonLinhasTurma() {
  return (
    <>
      {[0, 1, 2, 3].map((item) => (
        <TableRow key={`skeleton-${item}`}>
          <TableCell className="w-[58%]">
            <Skeleton className="h-4 w-48 max-w-full" />
          </TableCell>
          <TableCell className="text-right">
            <Skeleton className="ml-auto h-4 w-12" />
          </TableCell>
          <TableCell className="text-right">
            <Skeleton className="ml-auto h-4 w-8" />
          </TableCell>
        </TableRow>
      ))}
    </>
  )
}

function SkeletonCardsTurma() {
  return (
    <div className="space-y-3" role="status" aria-live="polite">
      {[0, 1, 2].map((item) => (
        <div key={item} className="rounded-lg border border-border p-3">
          <Skeleton className="h-4 w-40" />
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        </div>
      ))}
      <span className="sr-only">Carregando alunos...</span>
    </div>
  )
}

export default function TabelaTurma({
  linhas,
  frequenciaMinima,
  loading,
  onAlunoClick,
}: Props) {
  const [pagina, setPagina] = useState(1)
  const totalPaginas = Math.max(1, Math.ceil(linhas.length / ITENS_POR_PAGINA))
  const paginaAtual = Math.min(pagina, totalPaginas)
  const inicio = (paginaAtual - 1) * ITENS_POR_PAGINA
  const paginadas = linhas.slice(inicio, inicio + ITENS_POR_PAGINA)

  return (
    <section aria-label="Frequência da turma">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 sm:px-6">
        <div>
          <h3 className="font-display text-[20px] font-semibold leading-snug text-foreground">
            Alunos da turma
          </h3>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            Clique no nome do aluno para abrir o acompanhamento individual.
          </p>
        </div>
        <span className="text-[13px] text-muted-foreground tabular-nums">
          {linhas.length} {linhas.length === 1 ? 'aluno' : 'alunos'}
        </span>
      </div>

      <div
        className="hidden md:block"
        role={loading ? 'status' : undefined}
        aria-live={loading ? 'polite' : undefined}
      >
        {loading && <span className="sr-only">Carregando alunos...</span>}
        <div className="overflow-hidden">
          <Table className="table-fixed">
            <TableHeader>
              <TableRow className="bg-muted hover:bg-muted">
                <TableHead className="w-[58%] text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Aluno
                </TableHead>
                <TableHead className="w-[21%] text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  % total
                </TableHead>
                <TableHead className="w-[21%] text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Faltas
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <SkeletonLinhasTurma />
              ) : paginadas.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={3} className="py-8 text-center text-[13px] text-muted-foreground">
                    {SEM_REGISTROS}
                  </TableCell>
                </TableRow>
              ) : (
                paginadas.map((linha, indice) => {
                  const semRegistros = linha.percentual === null
                  const abaixo =
                    !semRegistros &&
                    linha.percentual !== null &&
                    linha.percentual < frequenciaMinima
                  return (
                    <TableRow
                      key={linha.alunoId}
                      className={cn(indice % 2 === 1 && 'bg-muted/20')}
                    >
                      <TableCell className="w-[58%]">
                        <Button
                          variant="link"
                          className="h-auto w-full min-w-0 max-w-full justify-start gap-1.5 overflow-hidden p-0 text-left text-[14px] font-semibold text-foreground hover:text-primary"
                          onClick={() => onAlunoClick(linha.alunoId)}
                          title={linha.nome}
                        >
                          <span className="min-w-0 truncate">{linha.nome}</span>
                          {abaixo && <AlertaFrequencia />}
                        </Button>
                      </TableCell>
                      <TableCell
                        className={cn(
                          'text-right text-[14px] font-semibold tabular-nums',
                          abaixo ? 'text-destructive' : 'text-foreground'
                        )}
                      >
                        {fmtPercentual(linha.percentual)}
                      </TableCell>
                      <TableCell className="text-right text-[13px] tabular-nums text-foreground">
                        {semRegistros ? SEM_REGISTROS : fmtInt(linha.faltas)}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      <div className="space-y-3 p-4 md:hidden">
        {loading ? (
          <SkeletonCardsTurma />
        ) : paginadas.length === 0 ? (
          <p className="py-4 text-center text-[13px] text-muted-foreground">{SEM_REGISTROS}</p>
        ) : (
          paginadas.map((linha) => {
            const semRegistros = linha.percentual === null
            const abaixo =
              !semRegistros &&
              linha.percentual !== null &&
              linha.percentual < frequenciaMinima
            return (
              <div key={linha.alunoId} className="rounded-lg border border-border p-3">
                <Button
                  variant="link"
                  className="h-auto w-full justify-start gap-1.5 overflow-hidden p-0 text-left text-[15px] font-semibold text-foreground hover:text-primary"
                  onClick={() => onAlunoClick(linha.alunoId)}
                  title={linha.nome}
                >
                  <span className="min-w-0 truncate">{linha.nome}</span>
                  {abaixo && <AlertaFrequencia />}
                </Button>
                <div className="mt-3 grid grid-cols-2 gap-2 text-[13px]">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      % total
                    </p>
                    <p
                      className={cn(
                        'mt-0.5 text-[15px] font-bold tabular-nums',
                        abaixo ? 'text-destructive' : 'text-foreground'
                      )}
                    >
                      {fmtPercentual(linha.percentual)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Faltas
                    </p>
                    <p className="mt-0.5 text-[15px] font-semibold tabular-nums text-foreground">
                      {semRegistros ? SEM_REGISTROS : fmtInt(linha.faltas)}
                    </p>
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>

      <div className="border-t border-border px-4 py-3 sm:px-6">
        <Pagination
          currentPage={paginaAtual}
          totalPages={totalPaginas}
          totalItems={linhas.length}
          itemsPerPage={ITENS_POR_PAGINA}
          onPageChange={setPagina}
        />
      </div>
    </section>
  )
}
