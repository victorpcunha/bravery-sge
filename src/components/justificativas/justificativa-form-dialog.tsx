'use client'

import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { ClickablePill } from '@/components/ui/clickable-pill'
import { ConfirmDialog } from '@/components/feedback/confirm-dialog'
import {
  atualizarJustificativaFalta,
  criarJustificativaFalta,
  type JustificativaFalta,
} from '@/lib/actions/justificativas-falta'

const schema = z.object({
  descricao: z.string().trim().min(1, 'Informe a descrição da justificativa'),
  abona_falta: z.boolean(),
  ativo: z.boolean(),
})

type FormValues = z.infer<typeof schema>

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  schoolId: string
  justificativa?: JustificativaFalta | null
  pessoaId?: string | null
  onSaved: () => void
}

export function JustificativaFormDialog({
  open,
  onOpenChange,
  schoolId,
  justificativa,
  pessoaId,
  onSaved,
}: Props) {
  const [salvando, setSalvando] = useState(false)
  const [confirmarAbono, setConfirmarAbono] = useState<FormValues | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { descricao: '', abona_falta: false, ativo: true },
  })

  const abona = watch('abona_falta')
  const ativo = watch('ativo')

  useEffect(() => {
    if (!open) return
    reset({
      descricao: justificativa?.descricao || '',
      abona_falta: justificativa?.abona_falta ?? false,
      ativo: justificativa?.ativo ?? true,
    })
    setConfirmarAbono(null)
  }, [open, justificativa, reset])

  async function persistir(values: FormValues, manterAberto: boolean) {
    setSalvando(true)
    try {
      if (justificativa) {
        await atualizarJustificativaFalta(
          {
            id: justificativa.id,
            descricao: values.descricao,
            abona_falta: values.abona_falta,
            ativo: values.ativo,
          },
          pessoaId
        )
        toast.success('Justificativa atualizada.')
      } else {
        await criarJustificativaFalta(
          {
            schoolId,
            descricao: values.descricao,
            abona_falta: values.abona_falta,
            ativo: values.ativo,
          },
          pessoaId
        )
        toast.success('Justificativa cadastrada.')
      }

      onSaved()
      if (manterAberto) {
        reset({ descricao: '', abona_falta: values.abona_falta, ativo: values.ativo })
      } else {
        onOpenChange(false)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar justificativa')
    } finally {
      setSalvando(false)
    }
  }

  function onSubmit(values: FormValues) {
    if (justificativa && values.abona_falta !== justificativa.abona_falta) {
      setConfirmarAbono(values)
      return
    }
    void persistir(values, false)
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="p-0 gap-0 flex flex-col max-h-[90vh] sm:max-w-lg">
          <DialogHeader className="shrink-0 border-b border-border px-6 py-4">
            <DialogTitle>{justificativa ? 'Editar Justificativa' : 'Nova Justificativa'}</DialogTitle>
            <DialogDescription>
              O tipo de abono define como a falta será tratada nos lançamentos.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col min-h-0 flex-1">
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5">
              <div className="space-y-1.5">
                <Label htmlFor="justificativa-descricao" className="text-[14px]">
                  Descrição <span className="text-destructive">*</span>
                </Label>
                <Textarea
                  id="justificativa-descricao"
                  rows={3}
                  aria-required="true"
                  placeholder="Ex.: Atestado médico"
                  {...register('descricao')}
                />
                {errors.descricao && (
                  <p role="alert" className="text-[13px] text-destructive">
                    {errors.descricao.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <ClickablePill
                  label="Abona falta"
                  active={abona}
                  onClick={() => setValue('abona_falta', !abona, { shouldDirty: true })}
                />
                <p className="text-[13px] text-muted-foreground">
                  Se marcada, a falta justificada com esta justificativa conta como presença e o aluno
                  não recebe falta. Se desmarcada, a falta conta normalmente como falta, ainda que
                  justificada.
                </p>
              </div>

              <div className="space-y-2">
                <ClickablePill
                  label="Ativa"
                  active={ativo}
                  onClick={() => setValue('ativo', !ativo, { shouldDirty: true })}
                />
                <p className="text-[13px] text-muted-foreground">
                  Se ativa, aparece para escolha nos lançamentos. Se inativa, não aparece para novos
                  lançamentos, mas os registros existentes são mantidos.
                </p>
              </div>
            </div>

            <div className="shrink-0 border-t border-border bg-muted/30 px-6 py-3 flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="h-10">
                Cancelar
              </Button>
              {!justificativa && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={salvando}
                  className="h-10"
                  onClick={handleSubmit((values) => persistir(values, true))}
                >
                  Salvar e continuar
                </Button>
              )}
              <Button type="submit" disabled={salvando} className="h-10">
                {salvando ? 'Salvando...' : 'Salvar'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!confirmarAbono}
        onOpenChange={(o) => !o && setConfirmarAbono(null)}
        title="Alterar o abono desta justificativa?"
        description="A mudança vale apenas para lançamentos feitos a partir de agora. Os lançamentos existentes mantêm o tratamento atual."
        confirmLabel="Alterar abono"
        variant="warning"
        loading={salvando}
        onConfirm={async () => {
          if (!confirmarAbono) return
          const values = confirmarAbono
          setConfirmarAbono(null)
          await persistir(values, false)
        }}
      />
    </>
  )
}
