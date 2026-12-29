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
import type { ModoRelatorio } from '@/lib/relatorios/tipos'

type Props = {
  modo: ModoRelatorio
  preferenciaNome?: string | null
  onOpenChange: (open: boolean) => void
  onConfirmarCancelar: () => void
}

function mensagem(modo: ModoRelatorio, preferenciaNome?: string | null): React.ReactNode {
  const nome = preferenciaNome ? `"${preferenciaNome}"` : 'atual'
  if (modo === 'usar') {
    return (
      <>
        Os campos do relatório serão limpos e o relatório em andamento será descartado.{' '}
        <strong>A preferência salva {nome} não será excluída nem alterada</strong> e
        continuará disponível no card de preferências para uso futuro.
      </>
    )
  }
  if (modo === 'editar') {
    return (
      <>
        As alterações não salvas serão descartadas e os campos do relatório serão limpos.{' '}
        <strong>A preferência salva {nome} permanecerá como estava</strong> e continuará
        disponível no card de preferências.
      </>
    )
  }
  return (
    <>
      Os campos do relatório serão limpos e o relatório em construção será descartado.
      Nenhuma preferência será criada.
    </>
  )
}

export default function CancelarRelatorioDialog({
  modo,
  preferenciaNome,
  onOpenChange,
  onConfirmarCancelar,
}: Props) {
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-[18px]">
            <AlertTriangle className="h-5 w-5 text-warning" aria-hidden="true" />
            Cancelar relatório?
          </DialogTitle>
          <DialogDescription className="text-[14px] leading-relaxed">
            {mensagem(modo, preferenciaNome)}
          </DialogDescription>
        </DialogHeader>

        <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-[13px] text-muted-foreground">
          &quot;Voltar&quot; fecha esta mensagem e mantém o relatório como está. &quot;Cancelar&quot;
          limpa os campos do relatório.
        </p>

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="min-h-[40px]"
          >
            Voltar
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={onConfirmarCancelar}
            className="min-h-[40px]"
          >
            Cancelar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
