'use client'

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { StatusBadge } from '@/components/feedback/status-badge'
import type { ImpactoPeriodo } from '@/lib/actions/faltas-justificadas'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  impacto: ImpactoPeriodo | null
  processando?: boolean
  onConfirm: () => void | Promise<void>
}

function formatarDataBR(data: string): string {
  const [a, m, d] = data.split('-')
  return `${d}/${m}/${a}`
}

function statusLabel(status: 'P' | 'F' | 'FJ' | null): string {
  if (status === 'P') return 'Presente'
  if (status === 'F') return 'Falta'
  if (status === 'FJ') return 'Falta justificada'
  return 'Sem registro'
}

export function ImpactoSubstituicaoDialog({ open, onOpenChange, impacto, processando, onConfirm }: Props) {
  const aulas = impacto?.aulas ?? []
  const dias = impacto?.dias ?? []
  const resumo = impacto?.resumo
  const restauracao = impacto?.restauracao
  const totalRestauracao = (restauracao?.aulas.length || 0) + (restauracao?.dias.length || 0)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 gap-0 flex flex-col max-h-[90vh] sm:max-w-2xl">
        <DialogHeader className="shrink-0 border-b border-border px-6 py-4">
          <DialogTitle>Confirmar aplicação da justificativa</DialogTitle>
          <DialogDescription>
            {resumo
              ? `${resumo.totalAulas} aula(s) e ${resumo.totalDias} dia(s) serão alterados.`
              : 'Confira os lançamentos que serão alterados.'}
            {resumo && resumo.restaurados > 0
              ? ` ${resumo.restaurados} item(ns) fora do novo intervalo serão restaurados.`
              : ''}
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5">
          {totalRestauracao > 0 && (
            <section aria-labelledby="impacto-restauracao">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3
                  id="impacto-restauracao"
                  className="text-[13px] font-semibold uppercase tracking-wider text-muted-foreground"
                >
                  Voltam ao lançamento anterior
                </h3>
                <StatusBadge status="info">{totalRestauracao}</StatusBadge>
              </div>
              <ul className="space-y-1.5">
                {restauracao?.aulas.map((aula, index) => (
                  <li
                    key={`restaura-aula-${aula.data_aula}-${index}`}
                    className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/20 px-3 py-2"
                  >
                    <span className="text-[14px] text-foreground">{aula.disciplina_nome}</span>
                    <span className="text-[12px] text-muted-foreground">
                      {formatarDataBR(aula.data_aula)}
                    </span>
                  </li>
                ))}
                {restauracao?.dias.map((data, index) => (
                  <li
                    key={`restaura-dia-${data}-${index}`}
                    className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/20 px-3 py-2"
                  >
                    <span className="text-[14px] text-foreground">{formatarDataBR(data)}</span>
                    <span className="text-[12px] text-muted-foreground">Dia</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {aulas.length === 0 && dias.length === 0 && (
            <p className="text-[14px] text-muted-foreground">
              Nenhuma aula ou dia previsto no período informado.
            </p>
          )}

          {aulas.length > 0 && (
            <section aria-labelledby="impacto-aulas">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 id="impacto-aulas" className="text-[13px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Aulas afetadas
                </h3>
                <StatusBadge status="warning">{aulas.length}</StatusBadge>
              </div>
              <ul className="space-y-1.5">
                {aulas.map((aula, index) => (
                  <li
                    key={`${aula.horario_id}-${aula.data_aula}-${index}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-card px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[14px] font-medium text-foreground truncate">
                        {aula.disciplina_nome}
                      </p>
                      <p className="text-[12px] text-muted-foreground">
                        {formatarDataBR(aula.data_aula)}
                        {aula.numero_aula ? ` · ${aula.numero_aula}ª aula` : ''}
                      </p>
                    </div>
                    <StatusBadge status={aula.status_atual ? 'muted' : 'primary'}>
                      {statusLabel(aula.status_atual)}
                    </StatusBadge>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {dias.length > 0 && (
            <section aria-labelledby="impacto-dias">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 id="impacto-dias" className="text-[13px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Dias afetados
                </h3>
                <StatusBadge status="warning">{dias.length}</StatusBadge>
              </div>
              <ul className="space-y-1.5">
                {dias.map((dia, index) => (
                  <li
                    key={`${dia.dia_letivo}-${index}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-card px-3 py-2"
                  >
                    <span className="text-[14px] font-medium text-foreground">
                      {formatarDataBR(dia.dia_letivo)}
                    </span>
                    <StatusBadge status={dia.status_atual ? 'muted' : 'primary'}>
                      {statusLabel(dia.status_atual)}
                    </StatusBadge>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <DialogFooter className="shrink-0 border-t border-border bg-muted/30 px-6 py-3 sm:justify-end">
          <div className="flex flex-wrap justify-end gap-2 w-full">
            <Button variant="outline" className="h-10" onClick={() => onOpenChange(false)} disabled={processando}>
              Cancelar
            </Button>
            <Button className="h-10" onClick={onConfirm} disabled={processando || (aulas.length === 0 && dias.length === 0)}>
              {processando ? 'Aplicando...' : 'Confirmar'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
