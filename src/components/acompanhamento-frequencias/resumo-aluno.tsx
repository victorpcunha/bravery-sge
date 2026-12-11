'use client'

import { Info } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import type { CriterioFrequencia, TotaisFrequencia } from '@/lib/acompanhamento-frequencia'
import { fmtInt, fmtPercentual, rotuloLancamentos, SEM_REGISTROS } from './format'

type Props = {
  totais: TotaisFrequencia
  criterio: CriterioFrequencia
  frequenciaMinima: number
}

function Metrica({ label, valor }: { label: string; valor: string }) {
  return (
    <div className="rounded-lg border border-border bg-muted/30 px-3 py-2">
      <p className="text-[12px] font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-1 text-[18px] font-semibold text-foreground tabular-nums">{valor}</p>
    </div>
  )
}

export default function ResumoAluno({ totais, criterio, frequenciaMinima }: Props) {
  const semRegistros = totais.lancamentos === 0 || totais.percentual === null
  const corPercentual = semRegistros
    ? 'text-muted-foreground'
    : totais.percentual! >= frequenciaMinima
      ? 'text-success'
      : 'text-destructive'

  return (
    <section className="border-b border-border p-4 sm:p-6" aria-label="Resumo do aluno">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="text-[13px] font-semibold uppercase tracking-wider text-muted-foreground">
              Frequência total
            </p>
            <TooltipProvider delayDuration={100}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex h-5 w-5 cursor-help items-center justify-center rounded-sm text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label="Como a frequência é calculada"
                  >
                    <Info className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="bottom" sideOffset={6} className="max-w-[300px] text-left">
                  <p className="text-[12px] leading-relaxed">
                    Presenças ÷ aulas ou dias lançados. Faltas justificadas abonadas contam como
                    presença; faltas justificadas sem abono contam como falta.
                  </p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>

          <p
            className={cn(
              'mt-1 text-[36px] font-bold leading-none tabular-nums sm:text-[40px]',
              corPercentual
            )}
            aria-live="polite"
          >
            {fmtPercentual(totais.percentual)}
          </p>

          {semRegistros ? (
            <p className="mt-2 text-[13px] text-muted-foreground">
              Nenhum lançamento no período consultado.
            </p>
          ) : (
            <p className="mt-2 text-[13px] text-muted-foreground">
              {totais.presencas} presenças em {totais.lancamentos}{' '}
              {criterio === 'por_aula' ? 'aulas' : 'dias'} lançados no ano letivo
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:min-w-[520px]">
          <Metrica
            label={rotuloLancamentos(criterio)}
            valor={semRegistros ? SEM_REGISTROS : fmtInt(totais.lancamentos)}
          />
          <Metrica label="Presenças" valor={semRegistros ? SEM_REGISTROS : fmtInt(totais.presencas)} />
          <Metrica label="Faltas" valor={semRegistros ? SEM_REGISTROS : fmtInt(totais.faltas)} />
          <Metrica
            label="Faltas justificadas"
            valor={semRegistros ? SEM_REGISTROS : fmtInt(totais.faltasJustificadas)}
          />
        </div>
      </div>
    </section>
  )
}
