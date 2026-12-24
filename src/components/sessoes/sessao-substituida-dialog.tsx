'use client'

import { useEffect, useState } from 'react'
import { AlertTriangle, Loader2 } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'

type Props = {
  open: boolean
  mensagem: string
  expiraEm: string
  processando?: boolean
  onConfirmar: () => void
  onCancelar: () => void
}

function restante(expiraEm: string): string {
  const ms = Math.max(0, new Date(expiraEm).getTime() - Date.now())
  const min = Math.floor(ms / 60000)
  const seg = Math.floor((ms % 60000) / 1000)
  return `${String(min).padStart(2, '0')}:${String(seg).padStart(2, '0')}`
}

export function SessaoSubstituidaDialog({
  open,
  mensagem,
  expiraEm,
  processando,
  onConfirmar,
  onCancelar,
}: Props) {
  const [tempo, setTempo] = useState(() => restante(expiraEm))

  useEffect(() => {
    if (!open) return
    setTempo(restante(expiraEm))
    const id = window.setInterval(() => setTempo(restante(expiraEm)), 1000)
    return () => window.clearInterval(id)
  }, [open, expiraEm])

  return (
    <Dialog
      open={open}
      onOpenChange={(aberto) => {
        if (!aberto && !processando) onCancelar()
      }}
    >
      <DialogContent
        className="max-w-lg"
        onEscapeKeyDown={(evento) => {
          if (processando) evento.preventDefault()
        }}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-warning" aria-hidden="true" />
            Sessão já ativa
          </DialogTitle>
          <DialogDescription>{mensagem}</DialogDescription>
        </DialogHeader>

        <div className="rounded-lg border border-warning/30 bg-warning/10 px-4 py-3 text-[14px] text-foreground">
          Se confirmar, a sessão anterior será encerrada imediatamente e somente este acesso
          continuará ativo. Você terá <strong className="tabular-nums">{tempo}</strong> para
          confirmar.
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={onCancelar} disabled={processando}>
            Cancelar
          </Button>
          <Button type="button" onClick={onConfirmar} disabled={processando}>
            {processando && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
            Encerrar a anterior e continuar aqui
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
