'use client'

import { useEffect, useState } from 'react'
import { BookOpen, Loader2, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  adicionarCamposCatalogo,
  alternarCampoCatalogo,
  excluirCampoCatalogo,
  getCatalogoCamposExperiencia,
  type CampoExperienciaCatalogo,
} from '@/lib/actions/matrizes'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Switch } from '@/components/ui/switch'
import { EmptyState } from '@/components/ui/empty-state'
import { StatusBadge } from '@/components/feedback/status-badge'
import { ConfirmDialog } from '@/components/feedback/confirm-dialog'

type CatalogoCamposExperienciaDialogProps = {
  aberto: boolean
  onOpenChange: (aberto: boolean) => void
  schoolId: string
  anoLetivoId: string
  pessoaId?: string | null
  podeCriar: boolean
  podeEditar: boolean
  podeExcluir: boolean
  onChanged?: () => void
}

type Confirmacao = {
  tipo: 'inativar' | 'excluir'
  item: CampoExperienciaCatalogo
}

function mensagemDeErro(erro: unknown) {
  return erro instanceof Error ? erro.message : 'Não foi possível atualizar o catálogo'
}

export function CatalogoCamposExperienciaDialog({
  aberto,
  onOpenChange,
  schoolId,
  anoLetivoId,
  pessoaId,
  podeCriar,
  podeEditar,
  podeExcluir,
  onChanged,
}: CatalogoCamposExperienciaDialogProps) {
  const [itens, setItens] = useState<CampoExperienciaCatalogo[]>([])
  const [carregando, setCarregando] = useState(true)
  const [processandoId, setProcessandoId] = useState<string | null>(null)
  const [confirmacao, setConfirmacao] = useState<Confirmacao | null>(null)

  async function carregar() {
    setCarregando(true)
    try {
      const dados = await getCatalogoCamposExperiencia(schoolId, anoLetivoId, pessoaId)
      setItens(dados)
    } catch (erro) {
      toast.error(mensagemDeErro(erro))
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    if (!aberto || !schoolId || !anoLetivoId) return

    let ativo = true
    void (async () => {
      setCarregando(true)
      try {
        const dados = await getCatalogoCamposExperiencia(schoolId, anoLetivoId, pessoaId)
        if (ativo) setItens(dados)
      } catch (erro) {
        if (ativo) toast.error(mensagemDeErro(erro))
      } finally {
        if (ativo) setCarregando(false)
      }
    })()

    return () => {
      ativo = false
    }
  }, [aberto, schoolId, anoLetivoId, pessoaId])

  const disponiveis = itens.filter(item => !item.id)

  async function adicionar(oficialIds: string[]) {
    if (!oficialIds.length || !podeCriar) return

    setProcessandoId(oficialIds[0])
    try {
      const resultado = await adicionarCamposCatalogo(schoolId, anoLetivoId, oficialIds, pessoaId)
      toast.success(
        resultado.inseridos > 1
          ? `${resultado.inseridos} campos adicionados ao ano letivo`
          : 'Campo de experiência adicionado ao ano letivo'
      )
      await carregar()
      onChanged?.()
    } catch (erro) {
      toast.error(mensagemDeErro(erro))
    } finally {
      setProcessandoId(null)
    }
  }

  async function alternar(item: CampoExperienciaCatalogo) {
    if (!item.id || !podeEditar) return

    if (item.ativo) {
      setConfirmacao({ tipo: 'inativar', item })
      return
    }

    setProcessandoId(item.id)
    try {
      await alternarCampoCatalogo(item.id, true, pessoaId)
      toast.success('Campo de experiência reativado')
      await carregar()
      onChanged?.()
    } catch (erro) {
      toast.error(mensagemDeErro(erro))
    } finally {
      setProcessandoId(null)
    }
  }

  async function confirmarAcao() {
    if (!confirmacao) return

    const { item, tipo } = confirmacao
    const itemId = item.id
    if (!itemId) return
    setProcessandoId(itemId)
    try {
      if (tipo === 'inativar') {
        await alternarCampoCatalogo(itemId, false, pessoaId)
        toast.success('Campo de experiência inativado')
      } else {
        await excluirCampoCatalogo(itemId, pessoaId)
        toast.success('Campo de experiência excluído do ano letivo')
      }

      setConfirmacao(null)
      await carregar()
      onChanged?.()
    } catch (erro) {
      toast.error(mensagemDeErro(erro))
    } finally {
      setProcessandoId(null)
    }
  }

  return (
    <>
      <Dialog open={aberto} onOpenChange={next => !processandoId && onOpenChange(next)}>
        <DialogContent className="flex max-h-[90vh] max-w-2xl flex-col gap-0 p-0">
          <DialogHeader className="shrink-0 border-b border-border px-6 py-4">
            <DialogTitle className="font-heading">Campos de Experiência</DialogTitle>
            <DialogDescription className="text-[15px]">
              Selecione os campos da BNCC disponíveis para este ano letivo. Apenas campos ativos
              podem ser adicionados às matrizes.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto px-6 py-4">
            {carregando ? (
              <div className="flex items-center justify-center py-16 text-muted-foreground">
                <Loader2 className="mr-2 h-5 w-5 animate-spin text-primary" />
                Carregando catálogo...
              </div>
            ) : itens.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title="Nenhum campo de experiência disponível"
                description="Cadastre os campos oficiais da BNCC para Educação Infantil antes de configurar a matriz."
              />
            ) : (
              <div className="space-y-3">
                {itens.map(item => (
                  <div
                    key={item.id || item.campo_experiencia_id}
                    className="flex items-start gap-3 rounded-lg border border-border p-4"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 font-mono text-[12px] font-semibold text-primary">
                      {item.sigla || 'CE'}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[15px] font-semibold text-foreground">{item.nome}</p>
                        {item.id ? (
                          <StatusBadge status={item.ativo ? 'success' : 'muted'}>
                            {item.ativo ? 'Ativo' : 'Inativo'}
                          </StatusBadge>
                        ) : (
                          <StatusBadge status="primary">Disponível</StatusBadge>
                        )}
                      </div>
                      {item.descricao && (
                        <p className="mt-1 line-clamp-2 text-[13px] text-muted-foreground">
                          {item.descricao}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {item.id ? (
                        <>
                          <Switch
                            checked={item.ativo}
                            onCheckedChange={() => alternar(item)}
                            disabled={!podeEditar || processandoId === item.id}
                            aria-label={`${item.ativo ? 'Inativar' : 'Reativar'} ${item.nome}`}
                          />
                          {podeExcluir && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => setConfirmacao({ tipo: 'excluir', item })}
                              disabled={processandoId === item.id}
                              aria-label={`Excluir ${item.nome} do ano letivo`}
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          )}
                        </>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => adicionar([item.campo_experiencia_id])}
                          disabled={!podeCriar || !!processandoId}
                        >
                          {processandoId === item.campo_experiencia_id ? (
                            <Loader2 className="animate-spin" />
                          ) : (
                            <Plus />
                          )}
                          Adicionar
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <DialogFooter className="shrink-0 border-t border-border bg-muted/30 px-6 py-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => adicionar(disponiveis.map(item => item.campo_experiencia_id))}
              disabled={!podeCriar || disponiveis.length === 0 || !!processandoId}
            >
              {processandoId && disponiveis.some(item => item.campo_experiencia_id === processandoId) ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Plus />
              )}
              Adicionar todos os disponíveis ({disponiveis.length})
            </Button>
            <Button type="button" onClick={() => onOpenChange(false)}>
              Concluir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!confirmacao}
        onOpenChange={open => !open && setConfirmacao(null)}
        title={confirmacao?.tipo === 'excluir' ? 'Excluir campo do ano letivo?' : 'Inativar campo?'}
        description={
          confirmacao?.tipo === 'excluir'
            ? `O campo "${confirmacao.item.nome}" só pode ser excluído se não estiver em uso em nenhuma matriz.`
            : `O campo "${confirmacao?.item.nome}" deixará de aparecer para novos itens de matriz, mas continuará nos itens existentes.`
        }
        confirmLabel={confirmacao?.tipo === 'excluir' ? 'Excluir' : 'Inativar'}
        variant={confirmacao?.tipo === 'excluir' ? 'destructive' : 'warning'}
        onConfirm={confirmarAcao}
        loading={!!processandoId}
      />
    </>
  )
}
