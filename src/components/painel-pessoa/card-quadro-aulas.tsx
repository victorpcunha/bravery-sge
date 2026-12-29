'use client'

import { useState, useEffect } from 'react'
import { getQuadroAulas, type QuadroAulasPainel } from '@/lib/actions/painel-pessoa'
import { Table, TableHeader, TableBody, TableHead, TableRow, TableCell } from '@/components/ui/table'
import { Loader2 } from 'lucide-react'

type Props = {
  turmaId: string
  pessoaLogadaId: string | null
}

const DIAS_SEMANA_LABEL: Record<number, string> = {
  1: 'Segunda',
  2: 'Terça',
  3: 'Quarta',
  4: 'Quinta',
  5: 'Sexta',
}

type LinhaGrade =
  | { tipo: 'aula'; horario: string; inicio: string; fim: string }
  | { tipo: 'intervalo'; horario: string; inicio: string; fim: string }

type EntradaDia =
  | { tipo: 'aula'; horario: string; disciplina: string; professor: string | null }
  | { tipo: 'intervalo'; horario: string }

export default function CardQuadroAulas({ turmaId, pessoaLogadaId }: Props) {
  const [dados, setDados] = useState<QuadroAulasPainel>({ aulas: [], intervalos: [] })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const data = await getQuadroAulas(turmaId, pessoaLogadaId)
        if (!cancelled) setDados(data)
      } catch {
        if (!cancelled) setDados({ aulas: [], intervalos: [] })
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [turmaId, pessoaLogadaId])

  if (loading) {
    return (
      <div className="space-y-3" aria-busy="true">
        <div className="flex items-center justify-center gap-2 py-6">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-hidden="true" />
          <span className="text-[14px] text-muted-foreground">Carregando quadro de aulas...</span>
        </div>
      </div>
    )
  }

  const aulas = dados.aulas.filter(a => a.disciplina_nome)
  if (aulas.length === 0) {
    return (
      <p className="text-[15px] text-muted-foreground py-2">
        Nenhum quadro de aulas configurado para esta turma.
      </p>
    )
  }

  const mapa = new Map<string, { disciplina: string; professor: string | null }>()
  const horariosAula = new Set<string>()
  for (const a of aulas) {
    const horario = `${a.horario_inicial} - ${a.horario_final}`
    horariosAula.add(horario)
    mapa.set(`${a.dia_semana}|${horario}`, {
      disciplina: a.disciplina_nome,
      professor: a.professor_nome,
    })
  }

  const linhas: LinhaGrade[] = [
    ...[...horariosAula].map(horario => ({
      tipo: 'aula' as const,
      horario,
      inicio: horario.slice(0, 5),
      fim: horario.slice(8, 13),
    })),
    ...dados.intervalos.map(iv => ({
      tipo: 'intervalo' as const,
      horario: `${iv.hora_inicial} - ${iv.hora_final}`,
      inicio: iv.hora_inicial,
      fim: iv.hora_final,
    })),
  ].sort((a, b) => a.inicio.localeCompare(b.inicio) || a.tipo.localeCompare(b.tipo))

  const diasUteis = [1, 2, 3, 4, 5]

  const entradasPorDia = new Map<number, EntradaDia[]>()
  for (const dia of diasUteis) {
    const entradas: EntradaDia[] = []
    for (const linha of linhas) {
      if (linha.tipo === 'intervalo') {
        entradas.push({ tipo: 'intervalo', horario: linha.horario })
        continue
      }
      const aula = mapa.get(`${dia}|${linha.horario}`)
      if (aula) {
        entradas.push({
          tipo: 'aula',
          horario: linha.horario,
          disciplina: aula.disciplina,
          professor: aula.professor,
        })
      }
    }
    entradasPorDia.set(dia, entradas)
  }

  return (
    <>
      {/* Mobile: cartões por dia */}
      <div className="space-y-3 md:hidden">
        {diasUteis.map(dia => {
          const entradas = entradasPorDia.get(dia) || []
          const totalAulas = entradas.filter(e => e.tipo === 'aula').length
          return (
            <div key={dia} className="overflow-hidden rounded-lg border border-border bg-card">
              <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/50 px-3 py-2">
                <p className="text-[13px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {DIAS_SEMANA_LABEL[dia]}
                </p>
                <span className="text-[12px] text-muted-foreground tabular-nums">
                  {totalAulas > 0 ? `${totalAulas} aula${totalAulas > 1 ? 's' : ''}` : 'Sem aulas'}
                </span>
              </div>
              {totalAulas === 0 ? (
                <p className="px-3 py-2.5 text-[14px] text-muted-foreground">Sem aulas.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {entradas.map(entrada =>
                    entrada.tipo === 'intervalo' ? (
                      <li
                        key={`intervalo|${entrada.horario}`}
                        className="flex items-center justify-between gap-2 bg-background/60 px-3 py-1.5"
                      >
                        <span className="font-mono text-[12px] text-muted-foreground tabular-nums">
                          {entrada.horario}
                        </span>
                        <span className="text-[12px] font-medium uppercase tracking-wider text-muted-foreground">
                          Intervalo
                        </span>
                      </li>
                    ) : (
                      <li key={`aula|${entrada.horario}`} className="flex items-start gap-2.5 px-3 py-2.5">
                        <span className="shrink-0 rounded-md bg-muted px-2 py-0.5 font-mono text-[12px] font-medium text-foreground tabular-nums">
                          {entrada.horario}
                        </span>
                        <div className="min-w-0">
                          <p className="text-[14px] font-medium text-foreground break-words">
                            {entrada.disciplina}
                          </p>
                          {entrada.professor && (
                            <p className="text-[13px] text-muted-foreground break-words">
                              {entrada.professor}
                            </p>
                          )}
                        </div>
                      </li>
                    )
                  )}
                </ul>
              )}
            </div>
          )
        })}
      </div>

      {/* Desktop: grade dia × horário */}
      <div className="hidden md:block overflow-x-auto rounded-lg border border-border">
        <Table className="min-w-[760px]">
          <TableHeader>
            <TableRow>
              <TableHead className="sticky left-0 bg-muted z-10 px-3 text-[13px] uppercase tracking-wider text-muted-foreground">
                Horário
              </TableHead>
              {diasUteis.map(dia => (
                <TableHead
                  key={dia}
                  className="bg-muted px-2 text-center text-[13px] uppercase tracking-wider text-muted-foreground min-w-[110px]"
                >
                  {DIAS_SEMANA_LABEL[dia]}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {linhas.map((linha, idx) => (
              <TableRow key={`${linha.tipo}|${linha.horario}`} className={idx % 2 === 0 ? 'bg-card' : 'bg-muted/20 hover:bg-muted/30'}>
                <TableCell className="sticky left-0 bg-inherit z-10 whitespace-nowrap px-3">
                  <span className="inline-flex items-center rounded-md bg-muted px-2 py-1 text-[13px] font-mono font-medium text-foreground">
                    {linha.horario}
                  </span>
                </TableCell>
                {linha.tipo === 'intervalo' ? (
                  <TableCell colSpan={diasUteis.length} className="px-2 text-center">
                    <span className="inline-flex items-center justify-center rounded-md border border-border bg-background/60 px-3 py-1 text-[13px] font-medium text-muted-foreground">
                      Intervalo
                    </span>
                  </TableCell>
                ) : (
                  diasUteis.map(dia => {
                    const aula = mapa.get(`${dia}|${linha.horario}`)
                    return (
                      <TableCell key={dia} className="whitespace-normal px-2 text-center align-middle">
                        {aula ? (
                          <span className="inline-flex max-w-full flex-col items-center justify-center rounded-md bg-primary/5 px-2.5 py-1 text-center">
                            <span className="text-[14px] font-medium text-primary break-words">{aula.disciplina}</span>
                            {aula.professor && (
                              <span className="text-[12px] text-muted-foreground break-words">{aula.professor}</span>
                            )}
                          </span>
                        ) : (
                          <span className="text-[14px] text-muted-foreground/60">—</span>
                        )}
                      </TableCell>
                    )
                  })
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  )
}
