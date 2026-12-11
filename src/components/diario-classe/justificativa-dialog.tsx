'use client'

import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { AlertTriangle, Lock, Trash2 } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { StatusBadge } from '@/components/feedback/status-badge'
import {
  excluirJustificativaFrequencia,
  salvarJustificativaFrequencia,
} from '@/lib/actions/diario-justificativas'
import type { JustificativaAtiva } from '@/lib/actions/justificativas-falta'
import type { JustificativaRegistroMeta } from '@/lib/justificativas-regras'

type ResultadoJustificativa = {
  status: 'P' | 'F' | 'FJ' | null
  meta: JustificativaRegistroMeta | null
}

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  turmaId: string
  alunoId: string
  alunoNome?: string
  tipo: 'dia' | 'aula'
  diaLetivo?: string
  horarioId?: string
  dataAula?: string
  status: 'P' | 'F' | 'FJ' | null
  meta?: JustificativaRegistroMeta | null
  justificativas: JustificativaAtiva[]
  pessoaId?: string | null
  onSaved: (resultado: ResultadoJustificativa) => void
}

function formatarDataBR(data?: string | null): string {
  if (!data) return ''
  const [a, m, d] = data.split('-')
  return `${d}/${m}/${a}`
}

export function JustificativaDialog({
  open,
  onOpenChange,
  turmaId,
  alunoId,
  alunoNome,
  tipo,
  diaLetivo,
  horarioId,
  dataAula,
  status,
  meta,
  justificativas,
  pessoaId,
  onSaved,
}: Props) {
  const [selecionada, setSelecionada] = useState('')
  const [observacao, setObservacao] = useState('')
  const [salvando, setSalvando] = useState(false)

  const bloqueada =
    meta?.justificativa_origem === 'coordenacao' || meta?.justificativa_origem === 'secretaria'
  const temJustificativa = !!meta?.justificativa_id
  const data = tipo === 'dia' ? diaLetivo : dataAula

  const opcoes = useMemo(() => {
    const lista = justificativas.map(j => ({
      id: j.id,
      label: j.descricao,
      descricao: j.descricao,
      abona: j.abona_falta,
      inativa: false,
    }))
    if (meta?.justificativa_id && !lista.some(j => j.id === meta.justificativa_id)) {
      const descricao = meta.justificativa_descricao || 'Justificativa'
      lista.unshift({
        id: meta.justificativa_id,
        label: `${descricao} (inativa)`,
        descricao,
        abona: meta.justificativa_abonada ?? false,
        inativa: true,
      })
    }
    return lista
  }, [justificativas, meta])

  useEffect(() => {
    if (!open) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- preenche o formulário ao abrir
    setSelecionada(meta?.justificativa_id || '')
    setObservacao(meta?.justificativa_observacao || '')
  }, [open, meta])

  const abonaSelecionada = opcoes.find(o => o.id === selecionada)?.abona ?? null

  async function salvar() {
    if (bloqueada) return
    if (!selecionada) {
      toast.error('Selecione a justificativa')
      return
    }
    setSalvando(true)
    try {
      const base = {
        turmaId,
        alunoId,
        justificativaId: selecionada,
        observacao: observacao.trim() || null,
      }
      if (tipo === 'dia') {
        await salvarJustificativaFrequencia(
          { ...base, tipo: 'dia', diaLetivo: diaLetivo as string },
          pessoaId
        )
      } else {
        await salvarJustificativaFrequencia(
          { ...base, tipo: 'aula', horarioId: horarioId as string, dataAula: dataAula as string },
          pessoaId
        )
      }
      toast.success('Justificativa salva.')
      const opcao = opcoes.find(o => o.id === selecionada)
      onSaved({
        status: 'FJ',
        meta: {
          justificativa_id: selecionada,
          justificativa_descricao: opcao?.descricao ?? null,
          justificativa_inativa: opcao?.inativa ?? false,
          justificativa_observacao: observacao.trim() || null,
          justificativa_origem: 'professor',
          justificativa_abonada: opcao?.abona ?? null,
        },
      })
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar justificativa')
    } finally {
      setSalvando(false)
    }
  }

  async function excluir() {
    if (bloqueada) return
    setSalvando(true)
    try {
      let resultado: { status: 'P' | 'F' | 'FJ' | null }
      if (tipo === 'dia') {
        resultado = await excluirJustificativaFrequencia(
          { tipo: 'dia', turmaId, alunoId, diaLetivo: diaLetivo as string },
          pessoaId
        )
      } else {
        resultado = await excluirJustificativaFrequencia(
          {
            tipo: 'aula',
            turmaId,
            alunoId,
            horarioId: horarioId as string,
            dataAula: dataAula as string,
          },
          pessoaId
        )
      }
      toast.success('Justificativa excluída. O lançamento anterior foi restaurado.')
      onSaved({ status: resultado.status, meta: null })
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao excluir justificativa')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 gap-0 flex flex-col max-h-[90vh] sm:max-w-md">
        <DialogHeader className="shrink-0 border-b border-border px-6 py-4">
          <DialogTitle className="flex items-center gap-2">
            {bloqueada ? <Lock className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4 text-warning" />}
            Falta Justificada
          </DialogTitle>
          <DialogDescription>
            {alunoNome ? `${alunoNome} · ` : ''}
            {formatarDataBR(data)}
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {bloqueada && (
            <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-[13px] text-muted-foreground">
              Justificada pela coordenação/secretaria. Procure a coordenação para ajustar.
            </div>
          )}

          {!bloqueada && status !== 'FJ' && (
            <div className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-[13px] text-foreground">
              Marque a falta justificada na célula antes de informar a justificativa.
            </div>
          )}

          {!bloqueada && justificativas.length === 0 && !meta?.justificativa_id && (
            <div className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-[13px] text-foreground">
              Nenhuma justificativa ativa cadastrada. Procure a coordenação ou a secretaria para
              cadastrar os motivos.
            </div>
          )}

          <div className="space-y-1.5">
            <Label className="text-[14px]">
              Justificativa <span className="text-destructive">*</span>
            </Label>
            <Select value={selecionada} onValueChange={setSelecionada} disabled={bloqueada}>
              <SelectTrigger aria-label="Justificativa">
                <SelectValue placeholder="Selecione a justificativa" />
              </SelectTrigger>
              <SelectContent>
                {opcoes.map(opcao => (
                  <SelectItem key={opcao.id} value={opcao.id}>
                    {opcao.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selecionada && (
              <div className="pt-1">
                {abonaSelecionada ? (
                  <StatusBadge status="success">Conta como presença</StatusBadge>
                ) : (
                  <StatusBadge status="warning">Conta como falta justificada</StatusBadge>
                )}
              </div>
            )}
            {!selecionada && status === 'FJ' && !bloqueada && (
              <p className="text-[13px] text-muted-foreground">
                Sem justificativa informada, a falta conta como falta.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="justificativa-observacao" className="text-[14px]">
              Observação
            </Label>
            <Textarea
              id="justificativa-observacao"
              rows={3}
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              disabled={bloqueada}
              placeholder="Opcional"
            />
          </div>
        </div>

        <DialogFooter className="shrink-0 border-t border-border bg-muted/30 px-6 py-3 sm:justify-end">
          {bloqueada ? (
            <Button variant="outline" className="h-10" onClick={() => onOpenChange(false)}>
              Fechar
            </Button>
          ) : (
            <div className="flex flex-wrap justify-end gap-2 w-full">
              {temJustificativa && (
                <Button
                  type="button"
                  variant="ghost"
                  className="h-10 text-destructive hover:text-destructive"
                  onClick={excluir}
                  disabled={salvando}
                >
                  <Trash2 className="h-4 w-4 mr-2" /> Excluir Justificativa
                </Button>
              )}
              <Button type="button" variant="outline" className="h-10" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button
                type="button"
                className="h-10"
                onClick={salvar}
                disabled={salvando || !selecionada || status !== 'FJ'}
              >
                {salvando ? 'Salvando...' : 'Salvar Justificativa'}
              </Button>
            </div>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
