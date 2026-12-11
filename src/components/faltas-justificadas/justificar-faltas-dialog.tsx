'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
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
import { DatePicker } from '@/components/ui/date-picker'
import { StatusBadge } from '@/components/feedback/status-badge'
import { ImpactoSubstituicaoDialog } from './impacto-substituicao-dialog'
import {
  salvarPeriodoJustificativa,
  simularPeriodoJustificativa,
  type AlunoFaltas,
  type ImpactoPeriodo,
  type PeriodoInput,
  type PeriodoJustificativa,
} from '@/lib/actions/faltas-justificadas'
import type { JustificativaAtiva } from '@/lib/actions/justificativas-falta'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  schoolId: string
  anoLetivoId: string
  turmaId: string
  turmaNome: string
  aluno: AlunoFaltas | null
  justificativas: JustificativaAtiva[]
  pessoaId?: string | null
  periodo?: PeriodoJustificativa | null
  onSaved: () => void
}

export function JustificarFaltasDialog({
  open,
  onOpenChange,
  schoolId,
  anoLetivoId,
  turmaId,
  turmaNome,
  aluno,
  justificativas,
  pessoaId,
  periodo,
  onSaved,
}: Props) {
  const [justificativaId, setJustificativaId] = useState('')
  const [observacao, setObservacao] = useState('')
  const [dataInicial, setDataInicial] = useState('')
  const [dataFinal, setDataFinal] = useState('')
  const [impacto, setImpacto] = useState<ImpactoPeriodo | null>(null)
  const [simulando, setSimulando] = useState(false)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!open) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- preenche o formulário ao abrir
    setJustificativaId(periodo?.justificativa_id || '')
    setObservacao(periodo?.observacao || '')
    setDataInicial(periodo?.data_inicial || '')
    setDataFinal(periodo?.data_final || '')
    setImpacto(null)
  }, [open, periodo])

  const opcoes = justificativas.map(j => ({ id: j.id, label: j.descricao }))
  if (periodo?.justificativa_id && !opcoes.some(o => o.id === periodo.justificativa_id)) {
    opcoes.unshift({
      id: periodo.justificativa_id,
      label: `${periodo.justificativa_descricao}${periodo.justificativa_inativa ? ' (inativa)' : ''}`,
    })
  }

  const opcaoSelecionada = justificativas.find(j => j.id === justificativaId)
  const abonaSelecionada = opcaoSelecionada
    ? opcaoSelecionada.abona_falta
    : periodo?.justificativa_id === justificativaId
      ? periodo?.abonada ?? null
      : null

  const montarInput = (): PeriodoInput => ({
    id: periodo?.id,
    schoolId,
    turmaId,
    anoLetivoId,
    alunoId: aluno?.aluno_id || '',
    justificativaId,
    observacao: observacao.trim() || null,
    dataInicial,
    dataFinal,
  })

  async function simular() {
    if (!aluno) return
    if (!justificativaId) {
      toast.error('Selecione a justificativa')
      return
    }
    if (!dataInicial || !dataFinal) {
      toast.error('Informe a data inicial e a data final')
      return
    }
    if (dataFinal < dataInicial) {
      toast.error('A data final deve ser igual ou posterior à data inicial')
      return
    }

    setSimulando(true)
    try {
      const resultado = await simularPeriodoJustificativa(montarInput(), pessoaId)
      if (resultado.aulas.length === 0 && resultado.dias.length === 0) {
        toast.info('O período informado não possui aulas ou dias a justificar.')
        return
      }
      setImpacto(resultado)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao verificar o período')
    } finally {
      setSimulando(false)
    }
  }

  async function confirmar() {
    if (!aluno) return
    setSalvando(true)
    try {
      const resultado = await salvarPeriodoJustificativa(montarInput(), pessoaId)
      toast.success(
        `Faltas justificadas aplicadas: ${resultado.aulas} aula(s) e ${resultado.dias} dia(s).`
      )
      setImpacto(null)
      onSaved()
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao aplicar o período')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="p-0 gap-0 flex flex-col max-h-[90vh] sm:max-w-lg">
          <DialogHeader className="shrink-0 border-b border-border px-6 py-4">
            <DialogTitle>{periodo ? 'Editar justificativa' : 'Justificar faltas'}</DialogTitle>
            <DialogDescription>
              {aluno?.nome_completo || 'Aluno'} · {turmaNome}
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
            {justificativas.length === 0 && !periodo?.justificativa_id && (
              <div className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-[13px] text-foreground">
                Nenhuma justificativa ativa cadastrada. Cadastre um motivo em Configurações →
                Justificativas de Falta.
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-[14px]">
                Justificativa <span className="text-destructive">*</span>
              </Label>
              <Select value={justificativaId} onValueChange={setJustificativaId}>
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
              {justificativaId && abonaSelecionada !== null && (
                <div className="pt-1">
                  {abonaSelecionada ? (
                    <StatusBadge status="success">Conta como presença</StatusBadge>
                  ) : (
                    <StatusBadge status="warning">Conta como falta justificada</StatusBadge>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-[14px]">
                  Data inicial <span className="text-destructive">*</span>
                </Label>
                <DatePicker value={dataInicial} onChange={setDataInicial} placeholder="dd/mm/aaaa" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[14px]">
                  Data final <span className="text-destructive">*</span>
                </Label>
                <DatePicker value={dataFinal} onChange={setDataFinal} placeholder="dd/mm/aaaa" />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="justificar-observacao" className="text-[14px]">
                Observação
              </Label>
              <Textarea
                id="justificar-observacao"
                rows={3}
                value={observacao}
                onChange={(e) => setObservacao(e.target.value)}
                placeholder="Opcional"
              />
            </div>
          </div>

          <DialogFooter className="shrink-0 border-t border-border bg-muted/30 px-6 py-3 sm:justify-end">
            <div className="flex flex-wrap justify-end gap-2 w-full">
              <Button variant="outline" className="h-10" onClick={() => onOpenChange(false)} disabled={simulando}>
                Cancelar
              </Button>
              <Button className="h-10" onClick={simular} disabled={simulando || !aluno}>
                {simulando ? 'Verificando...' : 'Salvar'}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ImpactoSubstituicaoDialog
        open={!!impacto}
        onOpenChange={(aberto) => !aberto && setImpacto(null)}
        impacto={impacto}
        processando={salvando}
        onConfirm={confirmar}
      />
    </>
  )
}
