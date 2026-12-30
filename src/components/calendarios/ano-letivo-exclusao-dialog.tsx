'use client'

import { AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

export type DependenciaExclusaoDialog = {
  chave: string
  rotulo: string
  quantidade: number
}

type AnoLetivoExclusaoDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  titulo?: string
  mensagem: string
  dependencias: DependenciaExclusaoDialog[]
}

export function AnoLetivoExclusaoDialog({
  open,
  onOpenChange,
  titulo = 'Não é possível excluir o ano letivo',
  mensagem,
  dependencias,
}: AnoLetivoExclusaoDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] max-w-lg flex-col gap-0 p-0">
        <DialogHeader className="shrink-0 border-b border-border px-6 pb-4 pt-6">
          <DialogTitle className="pr-8 font-display text-[20px] font-semibold leading-snug">
            {titulo}
          </DialogTitle>
          <DialogDescription className="text-[15px] text-muted-foreground">
            {mensagem}
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 space-y-3 overflow-y-auto px-6 py-4">
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-foreground"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
            <p className="min-w-0 text-[13px]">
              O ano letivo possui dados vinculados. Remova ou desvincule esses registros antes de excluí-lo.
            </p>
          </div>

          {dependencias.length > 0 && (
            <ul
              className="max-h-60 divide-y divide-border overflow-y-auto rounded-lg border border-border"
              aria-label="Registros vinculados ao ano letivo"
            >
              {dependencias.map((dependencia) => (
                <li
                  key={dependencia.chave}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[14px] text-foreground"
                >
                  <span className="min-w-0 break-words">{dependencia.rotulo}</span>
                  <span className="shrink-0 rounded-sm bg-muted px-2 py-0.5 font-mono text-[12px] tabular-nums text-muted-foreground">
                    {dependencia.quantidade}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <DialogFooter className="shrink-0 border-t border-border bg-muted/30 px-6 py-3">
          <Button
            onClick={() => onOpenChange(false)}
            className="min-h-[40px] sm:min-h-[44px]"
          >
            Entendi
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
