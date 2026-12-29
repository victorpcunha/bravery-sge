'use client'

import { useEffect, useState } from 'react'
import { getDisciplinasProfissionaisTurma, type DisciplinasProfissionaisTurma } from '@/lib/actions/painel-pessoa'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { StatusBadge } from '@/components/feedback/status-badge'
import { EmptyState } from '@/components/ui/empty-state'
import { BookOpen, AlertCircle, User } from 'lucide-react'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  turmaId: string
  turmaNome: string
  pessoaLogadaId: string | null
}

export default function ModalDisciplinasTurma({
  open,
  onOpenChange,
  turmaId,
  turmaNome,
  pessoaLogadaId,
}: Props) {
  const [dados, setDados] = useState<DisciplinasProfissionaisTurma | null>(null)
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    void (async () => {
      try {
        const data = await getDisciplinasProfissionaisTurma(turmaId, pessoaLogadaId)
        if (cancelled) return
        setDados(data)
        setErro(null)
      } catch (e: unknown) {
        if (cancelled) return
        setDados(null)
        setErro(e instanceof Error ? e.message : 'Não foi possível carregar as disciplinas da turma.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [open, turmaId, pessoaLogadaId, reloadKey])

  const tentarNovamente = () => {
    setLoading(true)
    setErro(null)
    setReloadKey(k => k + 1)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 p-0 sm:max-w-[560px]">
        <DialogHeader className="shrink-0 border-b border-border px-6 py-4 pr-12">
          <DialogTitle className="text-[20px] font-semibold">Disciplinas e profissionais</DialogTitle>
          <DialogDescription className="text-[15px]">
            Disciplinas da turma {turmaNome || 'selecionada'} e seus profissionais vinculados.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          {loading ? (
            <div className="space-y-3" aria-busy="true">
              {[0, 1, 2].map(i => (
                <div key={i} className="h-20 rounded-lg bg-muted animate-pulse" />
              ))}
            </div>
          ) : erro ? (
            <div className="flex flex-col items-start gap-3">
              <div className="flex items-start gap-2 text-[14px] text-destructive">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{erro}</span>
              </div>
              <Button variant="outline" size="sm" onClick={tentarNovamente}>
                Tentar novamente
              </Button>
            </div>
          ) : !dados || dados.disciplinas.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="Nenhuma disciplina vinculada"
              description="Esta turma não possui disciplinas cadastradas."
            />
          ) : (
            <ul className="space-y-3">
              {dados.disciplinas.map(d => (
                <li key={d.matriz_disciplina_id} className="rounded-lg border border-border p-4">
                  <p className="text-[15px] font-semibold text-foreground">{d.nome}</p>
                  {d.profissionais.length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {d.profissionais.map(prof => (
                        <StatusBadge key={prof} status="primary" className="gap-1">
                          <User className="h-3 w-3 shrink-0" aria-hidden="true" />
                          {prof}
                        </StatusBadge>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-1.5 text-[13px] text-muted-foreground">
                      Nenhum profissional vinculado a esta disciplina.
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <DialogFooter className="shrink-0 border-t border-border bg-muted/30 px-6 py-3">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
