'use client'

import { useState } from 'react'
import { type IndicadoresAvaliados } from '@/lib/actions/painel-pessoa'
import { StatusBadge } from '@/components/feedback/status-badge'
import { Table, TableHeader, TableBody, TableHead, TableRow, TableCell } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { ClipboardCheck, ChevronDown, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

type Props = {
  data: IndicadoresAvaliados
}

type PeriodoIndicador = IndicadoresAvaliados['disciplinas'][number]['indicadores'][number]['periodos'][number]

const PALETA_NIVEIS = ['primary', 'info', 'success', 'warning', 'destructive', 'muted'] as const
type NivelStatus = (typeof PALETA_NIVEIS)[number]

function nivelStatus(chave: string): NivelStatus {
  let h = 0
  for (let i = 0; i < chave.length; i++) {
    h = (h * 31 + chave.charCodeAt(i)) >>> 0
  }
  return PALETA_NIVEIS[h % PALETA_NIVEIS.length]
}

function renderNivel(p: PeriodoIndicador, wrap = false) {
  const chave = p.nivel_sigla || p.nivel_descricao || ''
  const label = p.nivel_sigla || p.nivel_descricao

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className={cn('inline-flex cursor-help', wrap && 'max-w-full')}>
          <StatusBadge
            status={nivelStatus(chave)}
            className={wrap ? 'max-w-full whitespace-normal break-words text-center leading-tight' : undefined}
          >
            {label}
          </StatusBadge>
        </span>
      </TooltipTrigger>
      {p.nivel_descricao && (
        <TooltipContent>
          <p className="text-[13px]">{p.nivel_descricao}</p>
        </TooltipContent>
      )}
    </Tooltip>
  )
}

export default function ExpansaoIndicadores({ data }: Props) {
  const { disciplinas } = data
  const [open, setOpen] = useState(false)

  const allPeriodos = new Set<number>()
  for (const d of disciplinas) {
    for (const ind of d.indicadores) {
      for (const p of ind.periodos) {
        allPeriodos.add(p.periodo)
      }
    }
  }
  const periodosSorted = [...allPeriodos].sort((a, b) => a - b)

  return (
    <div className="pt-1">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full flex-wrap items-center gap-x-2 gap-y-1 text-left"
        aria-expanded={open}
      >
        {open ? (
          <ChevronDown className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        ) : (
          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        )}
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
          <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <h4 className="text-[14px] font-semibold text-foreground">Avaliação por Indicadores</h4>
      </button>

      {open && (!disciplinas.length ? (
        <p className="mt-2 text-[14px] text-muted-foreground">Nenhum indicador avaliado.</p>
      ) : (
        <>
          {/* Mobile: cartões por indicador */}
          <div className="mt-3 space-y-4 md:hidden">
            {disciplinas.map(disc => (
              <div key={disc.disciplina_id} className="space-y-2">
                <p className="flex items-start gap-1.5 text-[13px] font-semibold text-primary">
                  <ClipboardCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 break-words">{disc.disciplina_nome}</span>
                </p>
                <ul className="space-y-2">
                  {disc.indicadores.map(ind => (
                    <li
                      key={ind.indicador_id}
                      className="space-y-2 rounded-lg border border-primary/15 bg-card p-3"
                    >
                      <p className="text-[14px] text-foreground break-words">{ind.descricao}</p>
                      <div className="grid grid-cols-2 gap-2">
                        {periodosSorted.map(periodo => {
                          const p = ind.periodos.find(x => x.periodo === periodo)
                          return (
                            <div
                              key={periodo}
                              className="flex min-w-0 items-center justify-between gap-2 rounded-md bg-muted/40 px-2.5 py-1.5"
                            >
                              <span className="text-[12px] font-medium text-muted-foreground whitespace-nowrap">
                                {periodo}º Bim
                              </span>
                              {p?.nivel_id ? (
                                renderNivel(p, true)
                              ) : (
                                <span className="text-[13px] text-muted-foreground/60">—</span>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {/* Desktop: tabelas */}
          <div className="mt-2 hidden md:block space-y-4">
            {disciplinas.map(disc => (
              <div key={disc.disciplina_id}>
                <p className="flex items-center gap-1.5 text-[13px] font-semibold text-primary mb-1.5">
                  <ClipboardCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {disc.disciplina_nome}
                </p>
                <div className="overflow-x-auto rounded-lg border border-primary/15">
                  <Table className="min-w-[560px]">
                    <TableHeader>
                      <TableRow>
                        <TableHead className="bg-primary/5 text-[13px] uppercase tracking-wider text-primary min-w-[220px]">
                          Indicador
                        </TableHead>
                        {periodosSorted.map(periodo => (
                          <TableHead
                            key={periodo}
                            className="bg-primary/5 text-center text-[13px] uppercase tracking-wider text-primary whitespace-nowrap"
                          >
                            {periodo}° Bim
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {disc.indicadores.map((ind, idx) => (
                        <TableRow key={ind.indicador_id} className={cn(idx % 2 === 0 ? 'bg-card' : 'bg-primary/[0.02]', 'hover:bg-primary/5')}>
                          <TableCell className="text-[14px] text-foreground break-words whitespace-normal">
                            {ind.descricao}
                          </TableCell>
                          {periodosSorted.map(periodo => {
                            const p = ind.periodos.find(x => x.periodo === periodo)

                            if (!p?.nivel_id) {
                              return (
                                <TableCell key={periodo} className="text-center text-[14px] text-muted-foreground/60">
                                  —
                                </TableCell>
                              )
                            }

                            return (
                              <TableCell key={periodo} className="text-center whitespace-nowrap">
                                {renderNivel(p)}
                              </TableCell>
                            )
                          })}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            ))}
          </div>
        </>
      ))}
    </div>
  )
}
