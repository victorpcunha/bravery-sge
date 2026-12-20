'use client'

import { useEffect, useRef, useState } from 'react'
import { Loader2, Lock, Settings2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ClickablePill } from '@/components/ui/clickable-pill'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import {
  DASHBOARD_TABS,
  DASHBOARD_VISUALIZATIONS,
  type DashboardVisualization,
} from '@/lib/dashboard-config'
import { salvarDashboardPreferencias } from '@/lib/actions/dashboard'

type DashboardConfigDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  pessoaId: string | null
  preferencias: Record<string, boolean>
  preferenciasProntas: boolean
  permissoesPorRecurso: Record<string, boolean>
  onSaved: (preferencias: Record<string, boolean>) => void
}

export function DashboardConfigDialog({
  open,
  onOpenChange,
  pessoaId,
  preferencias,
  preferenciasProntas,
  permissoesPorRecurso,
  onSaved,
}: DashboardConfigDialogProps) {
  const [draft, setDraft] = useState<Record<string, boolean>>({})
  const [saving, setSaving] = useState(false)
  const initializedRef = useRef(false)

  useEffect(() => {
    if (!open) {
      initializedRef.current = false
      return
    }
    if (!preferenciasProntas) return
    if (initializedRef.current) return
    initializedRef.current = true

    const proximo: Record<string, boolean> = {}
    for (const visualizacao of DASHBOARD_VISUALIZATIONS) {
      proximo[visualizacao.id] =
        preferencias[visualizacao.id] ?? visualizacao.defaultActive
    }
    setDraft(proximo)
    setSaving(false)
  }, [open, preferencias, preferenciasProntas])

  const permitido = (visualizacao: DashboardVisualization) =>
    visualizacao.permissions.every(
      (permission) => permissoesPorRecurso[permission.recurso] === true
    )

  const faltantes = (visualizacao: DashboardVisualization) =>
    visualizacao.permissions
      .filter((permission) => permissoesPorRecurso[permission.recurso] !== true)
      .map((permission) => permission.label)

  const alternar = (visualizacao: DashboardVisualization) => {
    if (!permitido(visualizacao)) return
    setDraft((anterior) => ({
      ...anterior,
      [visualizacao.id]:
        !(anterior[visualizacao.id] ?? visualizacao.defaultActive),
    }))
  }

  const abasVisiveis = DASHBOARD_TABS.filter(
    (tab) => tab.id !== 'financeiro' || tab.visualizations.some((visualizacao) => permitido(visualizacao))
  )

  const salvar = async () => {
    if (!preferenciasProntas) return
    if (!pessoaId) {
      toast.error('Usuário não identificado')
      return
    }

    setSaving(true)
    try {
      const itens = DASHBOARD_VISUALIZATIONS.map((visualizacao) => ({
        visualizacaoId: visualizacao.id,
        ativo: draft[visualizacao.id] ?? visualizacao.defaultActive,
      }))
      await salvarDashboardPreferencias(pessoaId, itens)
      onSaved(draft)
      toast.success('Configuração do Dashboard salva')
      onOpenChange(false)
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar a configuração'
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 p-0 sm:max-w-2xl">
        <DialogHeader className="shrink-0 border-b border-border px-6 py-4 pr-12">
          <DialogTitle className="font-heading text-[20px] font-semibold">
            Configuração do Dashboard
          </DialogTitle>
          <DialogDescription className="text-[14px]">
            Escolha o que deseja ver em cada aba. A configuração é individual e não
            altera o acesso de outros profissionais.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue={abasVisiveis[0]?.id} className="flex min-h-0 flex-1 flex-col">
          <div className="shrink-0 overflow-x-auto border-b border-border px-6 py-3">
            <TabsList className="w-full min-w-max justify-start">
              {abasVisiveis.map((tab) => (
                <TabsTrigger key={tab.id} value={tab.id} className="text-[14px]">
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-4">
            {!preferenciasProntas ? (
              <div className="flex items-center justify-center py-12 text-muted-foreground">
                <Loader2 className="mr-2 h-5 w-5 animate-spin text-primary" aria-hidden="true" />
                Carregando configuração...
              </div>
            ) : (
              abasVisiveis.map((tab) => (
                <TabsContent key={tab.id} value={tab.id} className="mt-0">
                {tab.visualizations.length === 0 ? (
                  <EmptyState
                    icon={Settings2}
                    title="Nenhuma visualização nesta aba"
                    description="As visualizações desta aba aparecerão aqui automaticamente."
                  />
                ) : (
                  <ul className="divide-y divide-border">
                    {tab.visualizations.map((visualizacao) => {
                      const ativo =
                        draft[visualizacao.id] ?? visualizacao.defaultActive
                      const liberado = permitido(visualizacao)

                      return (
                        <li
                          key={visualizacao.id}
                          className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <p className="text-[15px] font-medium text-foreground">
                              {visualizacao.label}
                            </p>
                            <p className="text-[13px] text-muted-foreground">
                              {visualizacao.description}
                            </p>
                          </div>

                          <div className="shrink-0">
                            {liberado ? (
                              <ClickablePill
                                label={ativo ? 'Ativo' : 'Inativo'}
                                active={ativo}
                                onClick={() => alternar(visualizacao)}
                                className="min-h-[44px] sm:min-h-[36px]"
                              />
                            ) : (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <span
                                    tabIndex={0}
                                    className="inline-flex rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                    aria-label={`Bloqueado: requer acesso a ${faltantes(visualizacao).join(' e ')}`}
                                  >
                                    <ClickablePill
                                      label={
                                        <span className="inline-flex items-center gap-1.5">
                                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                                          Bloqueado
                                        </span>
                                      }
                                      active={false}
                                      onClick={() => {}}
                                      disabled
                                      className="min-h-[44px] sm:min-h-[36px]"
                                    />
                                  </span>
                                </TooltipTrigger>
                                <TooltipContent side="left">
                                  Requer acesso a {faltantes(visualizacao).join(' e ')}
                                </TooltipContent>
                              </Tooltip>
                            )}
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </TabsContent>
              ))
            )}
          </div>
        </Tabs>

        <DialogFooter className="shrink-0 border-t border-border bg-muted/30 px-6 py-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={salvar}
            disabled={saving || !preferenciasProntas}
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
