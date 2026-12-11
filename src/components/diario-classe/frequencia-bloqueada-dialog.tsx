'use client'

import { AlertTriangle } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import type { ItemFrequenciaBloqueado } from '@/lib/justificativas-regras'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  bloqueados: ItemFrequenciaBloqueado[]
}

function formatarDataBR(data: string): string {
  const [a, m, d] = data.split('-')
  return `${d}/${m}/${a}`
}

export function FrequenciaBloqueadaDialog({ open, onOpenChange, bloqueados }: Props) {
  const aulas = bloqueados.filter(item => item.tipo === 'aula')
  const dias = bloqueados.filter(item => item.tipo === 'dia')

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 gap-0 flex flex-col max-h-[85vh] sm:max-w-lg">
        <DialogHeader className="shrink-0 border-b border-border px-6 py-4">
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-warning" />
            Frequência não alterada
          </DialogTitle>
          <DialogDescription>
            Os itens abaixo têm justificativa registrada pela coordenação/secretaria e não foram
            alterados. Para liberar, a coordenação ou a secretaria deve ajustar a justificativa em
            Faltas Justificadas.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5">
          {aulas.length > 0 && (
            <section aria-labelledby="bloqueadas-aulas">
              <h3 id="bloqueadas-aulas" className="text-[13px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                Aulas ({aulas.length})
              </h3>
              <ul className="space-y-1.5">
                {aulas.map((item, index) => (
                  <li
                    key={`${item.horario_id || index}-${item.data}-${item.aluno_id}`}
                    className="rounded-md border border-border bg-card px-3 py-2 text-[14px] text-foreground"
                  >
                    <span className="font-medium">{item.aluno_nome || 'Aluno'}</span>
                    <span className="text-muted-foreground">
                      {' '}· {item.disciplina_nome || 'Aula'} · {formatarDataBR(item.data)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {dias.length > 0 && (
            <section aria-labelledby="bloqueados-dias">
              <h3 id="bloqueados-dias" className="text-[13px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                Dias ({dias.length})
              </h3>
              <ul className="space-y-1.5">
                {dias.map((item, index) => (
                  <li
                    key={`${item.data}-${item.aluno_id}-${index}`}
                    className="rounded-md border border-border bg-card px-3 py-2 text-[14px] text-foreground"
                  >
                    <span className="font-medium">{item.aluno_nome || 'Aluno'}</span>
                    <span className="text-muted-foreground"> · {formatarDataBR(item.data)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <DialogFooter className="shrink-0 border-t border-border bg-muted/30 px-6 py-3">
          <Button variant="outline" className="h-10" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
