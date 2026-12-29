'use client'

import { useState } from 'react'
import { Loader2, Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { validarNomePreferencia } from '@/lib/relatorios/validacao'

type Props = {
  modo: 'criar' | 'atualizar'
  nomeInicial: string
  entidadeNome: string
  onOpenChange: (open: boolean) => void
  onConfirm: (nome: string) => Promise<void>
}

export default function SalvarPreferenciaDialog({
  modo,
  nomeInicial,
  entidadeNome,
  onOpenChange,
  onConfirm,
}: Props) {
  const [nome, setNome] = useState(nomeInicial)
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const atualizar = modo === 'atualizar'

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (enviando) return
    const erroLocal = validarNomePreferencia(nome)
    if (erroLocal) {
      setErro(erroLocal)
      return
    }
    setErro(null)
    setEnviando(true)
    try {
      await onConfirm(nome.trim())
      onOpenChange(false)
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não foi possível salvar a preferência.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <Dialog open onOpenChange={aberto => (!enviando ? onOpenChange(aberto) : undefined)}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="text-[18px]">
              {atualizar ? 'Atualizar preferência' : 'Salvar Preferência'}
            </DialogTitle>
            <DialogDescription className="text-[14px]">
              {atualizar
                ? `Altere o nome ou os dados da preferência "${entidadeNome}".`
                : `Dê um nome para salvar esta configuração de relatório (${entidadeNome}). Ela ficará disponível para todos os usuários desta escola.`}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <Label htmlFor="relatorio-nome-preferencia" className="text-[14px] font-medium">
              Nome da preferência <span className="text-destructive">*</span>
            </Label>
            <Input
              id="relatorio-nome-preferencia"
              value={nome}
              onChange={e => {
                setNome(e.target.value)
                if (erro) setErro(null)
              }}
              maxLength={120}
              placeholder="Ex.: Matrículas por turma"
              aria-required="true"
              aria-invalid={erro ? 'true' : undefined}
              disabled={enviando}
              autoFocus
              className="min-h-[40px]"
            />
            <p className="text-[13px] text-muted-foreground">
              O nome deve ser único nesta escola. Máximo de 120 caracteres.
            </p>
            {erro && (
              <p role="alert" className="text-[13px] font-medium text-destructive">
                {erro}
              </p>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={enviando}
              className="min-h-[40px]"
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={enviando} className="min-h-[40px] gap-2">
              {enviando ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="h-4 w-4" aria-hidden="true" />
              )}
              {atualizar ? 'Atualizar preferência' : 'Salvar Preferência'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
