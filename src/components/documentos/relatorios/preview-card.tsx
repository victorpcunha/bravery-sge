'use client'

import { AlertCircle, AlertTriangle, Columns3, FileSearch, Loader2, RefreshCw, SearchX } from 'lucide-react'
import { PageSection } from '@/components/layout/page-section'
import { Pagination } from '@/components/ui/pagination'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { agruparLinhasPorGrupo } from '@/lib/relatorios/formato'
import type { PrevisualizacaoRelatorio } from '@/lib/relatorios/tipos'

type Props = {
  preview: PrevisualizacaoRelatorio | null
  carregando: boolean
  erro: string | null
  onTentarNovamente: () => void
  temEntidade: boolean
  temColunas: boolean
  onPageChange: (pagina: number) => void
  avisos?: string[]
}

export default function PreviewCard({
  preview,
  carregando,
  erro,
  onTentarNovamente,
  temEntidade,
  temColunas,
  onPageChange,
  avisos = [],
}: Props) {
  const descricao = preview
    ? `${preview.total} registro(s) encontrado(s).`
    : 'As informações são atualizadas automaticamente conforme você altera filtros, colunas, ordenação e agrupamento.'

  const contagensMap = new Map(
    (preview?.contagensGrupo || []).map(c => [c.valor, c.quantidade])
  )

  const mostrarSkeleton = carregando && !preview && temEntidade && temColunas

  return (
    <PageSection
      variant="flush"
      title="Pré-visualização"
      description={descricao}
      actions={
        carregando && preview ? (
          <span className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Atualizando...
          </span>
        ) : undefined
      }
    >
      {avisos.length > 0 && (
        <div className="space-y-2 border-b border-border p-4">
          {avisos.map((aviso, i) => (
            <div
              key={`${i}-${aviso}`}
              className="flex items-start gap-2 rounded-lg border border-warning/20 bg-warning/10 px-3 py-2 text-[13px] text-foreground"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
              <span>{aviso}</span>
            </div>
          ))}
        </div>
      )}

      {!temEntidade ? (
        <EmptyState
          icon={FileSearch}
          title="Selecione o tipo de relatório"
          description="Escolha uma entidade no card Tipo de Relatório para começar a montar o relatório."
        />
      ) : !temColunas ? (
        <EmptyState
          icon={Columns3}
          title="Selecione ao menos uma coluna"
          description="Marque os campos que devem aparecer no relatório em Colunas e Ordenação para visualizar os dados."
        />
      ) : mostrarSkeleton ? (
        <div className="space-y-3 p-6" aria-label="Carregando pré-visualização">
          <div className="h-10 w-full animate-pulse rounded-lg bg-muted" />
          <div className="h-10 w-full animate-pulse rounded-lg bg-muted" />
          <div className="h-10 w-4/5 animate-pulse rounded-lg bg-muted" />
        </div>
      ) : erro && !preview ? (
        <div className="p-6">
          <div className="flex flex-col items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/10 p-6 text-center">
            <AlertCircle className="h-6 w-6 text-destructive" aria-hidden="true" />
            <p className="text-[14px] text-foreground">{erro}</p>
            <Button
              type="button"
              variant="outline"
              onClick={onTentarNovamente}
              className="min-h-[40px] gap-2"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Tentar novamente
            </Button>
          </div>
        </div>
      ) : preview ? (
        <div aria-busy={carregando}>
          {erro && (
            <div className="flex flex-col items-start gap-2 border-b border-border bg-destructive/10 p-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex items-start gap-2 text-[13px] text-foreground">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
                {erro}
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={onTentarNovamente}
                className="min-h-[40px] gap-2"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Tentar novamente
              </Button>
            </div>
          )}

          {preview.total === 0 ? (
            <EmptyState
              icon={SearchX}
              title="Nenhum registro encontrado"
              description="Nenhum registro corresponde aos filtros aplicados. Ajuste os filtros e tente novamente."
            />
          ) : (
            <>
              <div
                className={
                  carregando
                    ? 'overflow-x-auto opacity-60 transition-opacity'
                    : 'overflow-x-auto transition-opacity'
                }
              >
                <Table>
                  {preview.colunas.length > 0 && (
                    <TableHeader>
                      <TableRow>
                        {preview.colunas.map((coluna, index) => (
                          <TableHead
                            key={coluna.campo}
                            className={
                              index === 0
                                ? 'sticky left-0 z-10 whitespace-nowrap bg-muted font-medium text-foreground'
                                : 'whitespace-nowrap font-medium text-foreground'
                            }
                          >
                            {coluna.rotulo}
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                  )}
                  <TableBody>
                    {preview.agrupamento
                      ? agruparLinhasPorGrupo(preview.linhas, preview.agrupamento.campo).map(grupo => (
                          <GrupoLinhas
                            key={grupo.valor}
                            grupo={grupo}
                            preview={preview}
                            quantidadeTotal={
                              contagensMap.get(grupo.valor) ?? grupo.linhas.length
                            }
                          />
                        ))
                      : preview.linhas.map((linha, index) => (
                          <LinhaTabela
                            key={index}
                            linha={linha}
                            preview={preview}
                            zebra={index % 2 === 1}
                          />
                        ))}
                  </TableBody>
                </Table>
              </div>

              {(preview.totalPaginas > 1 || preview.total > preview.tamanhoPagina) && (
                <div className="border-t border-border px-4 py-3">
                  <Pagination
                    currentPage={preview.pagina}
                    totalPages={preview.totalPaginas}
                    totalItems={preview.total}
                    itemsPerPage={preview.tamanhoPagina}
                    onPageChange={onPageChange}
                  />
                </div>
              )}
            </>
          )}
        </div>
      ) : null}
    </PageSection>
  )
}

function LinhaTabela({
  linha,
  preview,
  zebra,
}: {
  linha: Record<string, string>
  preview: PrevisualizacaoRelatorio
  zebra: boolean
}) {
  return (
    <TableRow className={zebra ? 'bg-muted/20' : undefined}>
      {preview.colunas.map((coluna, index) => (
        <TableCell
          key={coluna.campo}
          className={
            index === 0
              ? 'sticky left-0 z-10 bg-background font-medium text-foreground'
              : 'text-muted-foreground'
          }
        >
          <span className="block max-w-[320px] whitespace-normal break-words">
            {linha[coluna.campo] ?? '—'}
          </span>
        </TableCell>
      ))}
    </TableRow>
  )
}

function GrupoLinhas({
  grupo,
  preview,
  quantidadeTotal,
}: {
  grupo: { valor: string; linhas: Record<string, string>[] }
  preview: PrevisualizacaoRelatorio
  quantidadeTotal: number
}) {
  return (
    <>
      <TableRow className="bg-muted/60 hover:bg-muted/60">
        <TableCell
          colSpan={Math.max(1, preview.colunas.length)}
          className="font-semibold text-foreground"
        >
          <span className="flex flex-wrap items-center gap-2">
            <span>{grupo.valor}</span>
            <span className="text-[13px] font-normal text-muted-foreground tabular-nums">
              ({quantidadeTotal} registro{quantidadeTotal === 1 ? '' : 's'})
            </span>
          </span>
        </TableCell>
      </TableRow>
      {preview.colunas.length > 0 &&
        grupo.linhas.map((linha, index) => (
          <LinhaTabela
            key={index}
            linha={linha}
            preview={preview}
            zebra={index % 2 === 1}
          />
        ))}
    </>
  )
}
