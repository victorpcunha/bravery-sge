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

export type TurmaAbertaDialog = {
  id: string
  nome: string
}

type AnoLetivoEncerramentoDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  titulo?: string
  mensagem: string
  turmas: TurmaAbertaDialog[]
}

export function AnoLetivoEncerramentoDialog({
  open,
  onOpenChange,
  titulo = 'Não é possível encerrar o ano letivo',
  mensagem,
  turmas,
}: AnoLetivoEncerramentoDialogProps) {
  const quantidade = turmas.length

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
            <div className="min-w-0 space-y-1">
              <p className="text-[14px] font-medium">
                {quantidade} {quantidade === 1 ? 'turma aberta' : 'turmas abertas'}
              </p>
              <p className="text-[13px] text-muted-foreground">
                Feche as turmas abaixo no Fechamento de Turma antes de encerrar o ano letivo.
              </p>
            </div>
          </div>

          {quantidade > 0 && (
            <ul
              className="max-h-60 divide-y divide-border overflow-y-auto rounded-lg border border-border"
              aria-label="Turmas abertas"
            >
              {turmas.map((turma) => (
                <li
                  key={turma.id}
                  className="break-words px-3 py-2 text-[14px] text-foreground"
                >
                  {turma.nome}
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
