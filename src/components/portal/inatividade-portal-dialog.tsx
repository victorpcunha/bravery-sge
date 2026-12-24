'use client'

import { AlertTriangle } from 'lucide-react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

type Props = {
  open: boolean
  restanteTexto: string
  processando: boolean
  onContinuar: () => void
  onSair: () => void
  onFechar: () => void
}

export function InatividadePortalDialog({
  open,
  restanteTexto,
  processando,
  onContinuar,
  onSair,
  onFechar,
}: Props) {
  return (
    <AlertDialog
      open={open}
      onOpenChange={(aberto) => {
        if (!aberto && !processando) onFechar()
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-warning" aria-hidden="true" />
            Sua sessão vai expirar
          </AlertDialogTitle>
          <AlertDialogDescription>
            Você está sem interagir no portal. Sua sessão será encerrada em{' '}
            <strong className="tabular-nums text-foreground">{restanteTexto}</strong>. Deseja
            continuar conectado?
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={processando} onClick={onSair}>
            Sair agora
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={processando}
            onClick={(evento) => {
              evento.preventDefault()
              onContinuar()
            }}
          >
            {processando ? 'Renovando...' : 'Continuar conectado'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
