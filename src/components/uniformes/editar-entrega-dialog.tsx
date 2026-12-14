'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { editarEntregaUniforme } from '@/lib/actions/uniformes'
import {
  MENSAGENS_UNIFORME,
  validarEntregaUniforme,
  type EntregaUniforme,
  type GrupoTamanhoUniforme,
  type TamanhoCalca,
  type TamanhoCamisa,
} from '@/lib/uniformes'
import { formatarDataHora } from './historico-entregas'
import EntregaUniformeForm, {
  type ErrosFormularioUniforme,
  type ValoresFormularioUniforme,
} from './entrega-uniforme-form'
import {
  useFilaTamanhoUniforme,
  type AtualizacaoTamanhosAluno,
} from './use-fila-tamanho-uniforme'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  entrega: EntregaUniforme | null
  schoolId: string
  alunoId: string
  alunoNome?: string
  pessoaId: string
  onSalvo: (entrega: EntregaUniforme) => void | Promise<void>
  onTamanhosAtualizados?: (alunoId: string, atualizacao: AtualizacaoTamanhosAluno) => void
}

function parseQuantidade(valor: string): number {
  const limpo = valor.trim()
  if (limpo === '') return 0
  if (!/^\d+$/.test(limpo)) return Number.NaN
  return Number(limpo)
}

function formFromEntrega(entrega: EntregaUniforme): ValoresFormularioUniforme {
  return {
    camisaTamanho: entrega.camisaTamanho || '',
    camisaQuantidade: String(entrega.camisaQuantidade ?? 0),
    calcaTamanho: entrega.calcaTamanho || '',
    calcaQuantidade: String(entrega.calcaQuantidade ?? 0),
  }
}

export default function EditarEntregaDialog({
  open,
  onOpenChange,
  entrega,
  schoolId,
  alunoId,
  alunoNome,
  pessoaId,
  onSalvo,
  onTamanhosAtualizados,
}: Props) {
  const [formulario, setFormulario] = useState<ValoresFormularioUniforme>({
    camisaTamanho: '',
    camisaQuantidade: '0',
    calcaTamanho: '',
    calcaQuantidade: '0',
  })
  const [erros, setErros] = useState<ErrosFormularioUniforme>({})
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (open && entrega) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sincroniza o formulário com o registro editado
      setFormulario(formFromEntrega(entrega))
      setErros({})
    }
  }, [open, entrega])

  const { agendar, aguardarTudo } = useFilaTamanhoUniforme({
    schoolId,
    pessoaId,
    onTamanhosAtualizados,
    onReverterFormulario: (alunoRevertido, grupo, tamanhoAnterior) => {
      if (alunoRevertido !== alunoId) return
      setFormulario((prev) => ({
        ...prev,
        ...(grupo === 'camisa'
          ? { camisaTamanho: tamanhoAnterior }
          : { calcaTamanho: tamanhoAnterior }),
      }))
    },
  })

  function handleTamanhoChange(grupo: GrupoTamanhoUniforme, tamanho: string) {
    const campo = grupo === 'camisa' ? 'camisaTamanho' : 'calcaTamanho'
    const atual = formulario[campo] || ''
    if (atual === tamanho) return

    setFormulario((prev) => ({ ...prev, [campo]: tamanho }))
    setErros((prev) => ({ ...prev, [grupo]: undefined, geral: undefined }))

    if (grupo === 'camisa' && onTamanhosAtualizados) {
      onTamanhosAtualizados(alunoId, { camisaTamanho: tamanho as TamanhoCamisa })
    } else if (grupo === 'calca' && onTamanhosAtualizados) {
      onTamanhosAtualizados(alunoId, { calcaTamanho: tamanho as TamanhoCalca })
    }

    agendar({ alunoId, grupo, tamanho, tamanhoAnterior: atual })
  }

  function handleQuantidadeChange(grupo: GrupoTamanhoUniforme, valor: string) {
    const campo = grupo === 'camisa' ? 'camisaQuantidade' : 'calcaQuantidade'
    setFormulario((prev) => ({ ...prev, [campo]: valor }))
    setErros((prev) => ({ ...prev, [grupo]: undefined, geral: undefined }))
  }

  function mapearErros(mensagem: string): ErrosFormularioUniforme {
    if (
      mensagem === MENSAGENS_UNIFORME.camisaObrigatoria ||
      mensagem === MENSAGENS_UNIFORME.camisaInvalida
    ) {
      return { camisa: mensagem }
    }
    if (
      mensagem === MENSAGENS_UNIFORME.calcaObrigatoria ||
      mensagem === MENSAGENS_UNIFORME.calcaInvalida
    ) {
      return { calca: mensagem }
    }
    return { geral: mensagem }
  }

  async function handleSalvar() {
    if (!entrega || salvando) return

    const validacao = validarEntregaUniforme({
      camisaTamanho: formulario.camisaTamanho || null,
      camisaQuantidade: parseQuantidade(formulario.camisaQuantidade),
      calcaTamanho: formulario.calcaTamanho || null,
      calcaQuantidade: parseQuantidade(formulario.calcaQuantidade),
    })

    if (!validacao.ok) {
      setErros(mapearErros(validacao.erro))
      toast.error(validacao.erro)
      return
    }

    setSalvando(true)
    setErros({})
    try {
      await aguardarTudo()
      const atualizada = await editarEntregaUniforme({
        id: entrega.id,
        schoolId,
        camisaTamanho: formulario.camisaTamanho || null,
        camisaQuantidade: validacao.entregaNormalizada.camisaQuantidade,
        calcaTamanho: formulario.calcaTamanho || null,
        calcaQuantidade: validacao.entregaNormalizada.calcaQuantidade,
        pessoaId,
      })
      toast.success('Entrega atualizada com sucesso.')
      await onSalvo(atualizada)
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar entrega')
    } finally {
      setSalvando(false)
    }
  }

  const dataHora = entrega ? formatarDataHora(entrega.createdAt) : null

  return (
    <Dialog
      open={open}
      onOpenChange={(aberto) => {
        if (salvando) return
        onOpenChange(aberto)
      }}
    >
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 p-0 sm:max-w-lg">
        <DialogHeader className="shrink-0 border-b border-border px-6 py-4">
          <DialogTitle>Editar entrega</DialogTitle>
          <DialogDescription>
            {alunoNome || entrega?.alunoNome || 'Aluno'}
            {dataHora ? ` · ${dataHora.data}${dataHora.hora ? ` às ${dataHora.hora}` : ''}` : ''}
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          <EntregaUniformeForm
            valores={formulario}
            onChangeTamanho={handleTamanhoChange}
            onChangeQuantidade={handleQuantidadeChange}
            disabled={salvando}
            errors={erros}
            idPrefix={`editar-entrega-${entrega?.id || 'nova'}`}
          />
        </div>

        <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-border bg-muted/30 px-6 py-3 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={salvando}
            className="min-h-[44px] sm:min-h-[40px]"
          >
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={handleSalvar}
            disabled={salvando || !entrega}
            className="min-h-[44px] sm:min-h-[40px]"
          >
            {salvando ? 'Salvando...' : 'Salvar alterações'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
