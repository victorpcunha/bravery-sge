'use client'

import { AlertCircle, Loader2, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ClickablePill } from '@/components/ui/clickable-pill'
import {
  MENSAGEM_INFORMATIVO_MATRICULAS,
  type AnoLetivoCopia,
  type ResultadoCopiaTurmas,
  type TurmaCopiaLista,
} from '@/lib/turmas-copia'
import { CopiaTurmasResultado } from './copia-turmas-resultado'
import { CopiaTurmasTurmasCard } from './copia-turmas-turmas-card'

export type EtapaCopiaTurmas = 'configuracao' | 'processando' | 'resultado' | 'erro'

export type CopiaTurmasDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  anoAtivo: AnoLetivoCopia | null
  anosEncerrados: AnoLetivoCopia[]
  anoOrigemId: string
  onAnoOrigemChange: (id: string) => void
  copiarDisciplinas: boolean
  onToggleDisciplinas: () => void
  copiarProfissionais: boolean
  onToggleProfissionais: () => void
  turmas: TurmaCopiaLista[]
  carregandoTurmas: boolean
  erroTurmas: string | null
  onTentarCarregarTurmas: () => void
  removidas: Set<string>
  onRemoverTurma: (id: string) => void
  onRestaurarTurmas: () => void
  onCancelar: () => void
  onSolicitarConfirmacao: () => void
  etapa: EtapaCopiaTurmas
  resultado: ResultadoCopiaTurmas | null
  erroOperacao: string | null
  onFecharResultado: () => void
  onTentarNovamente: () => void
}

export function CopiaTurmasDialog({
  open,
  onOpenChange,
  anoAtivo,
  anosEncerrados,
  anoOrigemId,
  onAnoOrigemChange,
  copiarDisciplinas,
  onToggleDisciplinas,
  copiarProfissionais,
  onToggleProfissionais,
  turmas,
  carregandoTurmas,
  erroTurmas,
  onTentarCarregarTurmas,
  removidas,
  onRemoverTurma,
  onRestaurarTurmas,
  onCancelar,
  onSolicitarConfirmacao,
  etapa,
  resultado,
  erroOperacao,
  onFecharResultado,
  onTentarNovamente,
}: CopiaTurmasDialogProps) {
  const processando = etapa === 'processando'
  const totalSelecionadas = turmas.reduce(
    (total, turma) => total + (removidas.has(turma.id) ? 0 : 1),
    0
  )
  const podeCopiar = Boolean(anoOrigemId && anoAtivo) && !carregandoTurmas && totalSelecionadas > 0

  const titulo = etapa === 'resultado' ? 'Resultado da Cópia de Turmas' : 'Copiar Turmas'

  let descricao = 'Selecione o ano letivo encerrado e as opções para copiar as turmas para o ano letivo ativo.'
  if (etapa === 'processando') {
    descricao = 'Aguarde enquanto as turmas são criadas. Não feche esta janela.'
  } else if (etapa === 'erro') {
    descricao = 'A operação não foi concluída. Revise a mensagem e tente novamente.'
  } else if (etapa === 'resultado' && resultado) {
    const disc = resultado.opcoes.copiarDisciplinas ? 'sim' : 'não'
    const prof = resultado.opcoes.copiarProfissionais ? 'sim' : 'não'
    descricao = `Cópia de ${resultado.anoLetivoOrigem.descricao} para ${resultado.anoLetivoDestino.descricao} · Copiar disciplinas: ${disc} · Copiar profissionais: ${prof}`
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-3xl max-h-[90vh] flex flex-col p-0 gap-0"
        showCloseButton={!processando}
        onEscapeKeyDown={evento => {
          if (processando) evento.preventDefault()
        }}
        onInteractOutside={evento => {
          if (processando) evento.preventDefault()
        }}
      >
        <DialogHeader className="shrink-0 px-6 pt-6 pb-0">
          <DialogTitle className="font-display text-[20px] font-semibold">{titulo}</DialogTitle>
          <DialogDescription className="text-[14px] text-muted-foreground">
            {descricao}
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {etapa === 'configuracao' && (
            <>
              <div className="rounded-lg border border-border bg-card p-4 space-y-3">
                <h3 className="text-[16px] font-semibold text-foreground">Identificação</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="copia-ano-origem">Ano letivo encerrado</Label>
                    <Select value={anoOrigemId} onValueChange={onAnoOrigemChange}>
                      <SelectTrigger id="copia-ano-origem" aria-label="Ano letivo encerrado">
                        <SelectValue placeholder="Selecione o ano letivo" />
                      </SelectTrigger>
                      <SelectContent>
                        {anosEncerrados.map(ano => (
                          <SelectItem key={ano.id} value={ano.id}>
                            {ano.descricao}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="copia-ano-destino">Próximo ano letivo</Label>
                    <Input
                      id="copia-ano-destino"
                      value={anoAtivo?.descricao ?? ''}
                      disabled
                      readOnly
                      aria-label="Próximo ano letivo (fixo)"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-border bg-card p-4 space-y-3">
                <h3 className="text-[16px] font-semibold text-foreground">Opções de cópia</h3>
                <div className="flex flex-wrap gap-2">
                  <ClickablePill
                    label="Copiar Disciplinas"
                    active={copiarDisciplinas}
                    onClick={onToggleDisciplinas}
                    className="min-h-[44px] sm:min-h-[36px]"
                  />
                  <ClickablePill
                    label="Copiar Profissionais"
                    active={copiarProfissionais}
                    onClick={onToggleProfissionais}
                    className="min-h-[44px] sm:min-h-[36px]"
                  />
                </div>
                <div className="space-y-1 text-[13px] text-muted-foreground">
                  <p>Copia as disciplinas das turmas de origem que existirem na matriz curricular do novo ano.</p>
                  <p>Copia os profissionais com vínculo ativo no encerramento do ano de origem, com as disciplinas copiadas.</p>
                </div>
              </div>

              <div
                role="note"
                aria-label="Aviso sobre matrículas"
                className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-[14px] text-foreground"
              >
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                <p>{MENSAGEM_INFORMATIVO_MATRICULAS}</p>
              </div>

              <CopiaTurmasTurmasCard
                turmas={turmas}
                carregando={carregandoTurmas}
                erro={erroTurmas}
                removidas={removidas}
                onRemover={onRemoverTurma}
                onRestaurar={onRestaurarTurmas}
                onTentarNovamente={onTentarCarregarTurmas}
              />
            </>
          )}

          {etapa === 'processando' && (
            <div
              role="status"
              aria-live="polite"
              className="flex flex-col items-center justify-center gap-3 py-10 text-center"
            >
              <Loader2 className="h-8 w-8 animate-spin text-primary" aria-hidden="true" />
              <p className="text-[15px] font-medium text-foreground">
                Copiando turmas para o ano letivo {anoAtivo?.descricao ?? ''}...
              </p>
              <p className="text-[13px] text-muted-foreground">
                Aguarde enquanto as turmas são criadas. Não feche esta janela.
              </p>
            </div>
          )}

          {etapa === 'erro' && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-[14px] text-foreground"
            >
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-semibold text-foreground">Não foi possível concluir a cópia</p>
                <p className="mt-0.5 text-[13px] text-muted-foreground break-words">
                  {erroOperacao || 'Tente novamente em alguns instantes.'}
                </p>
              </div>
            </div>
          )}

          {etapa === 'resultado' && resultado && <CopiaTurmasResultado resultado={resultado} />}
        </div>

        {etapa === 'configuracao' && (
          <div className="shrink-0 border-t border-border px-6 py-3 bg-muted/30 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onCancelar}
              className="min-h-[44px] sm:min-h-[36px]"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={onSolicitarConfirmacao}
              disabled={!podeCopiar}
              className="min-h-[44px] sm:min-h-[36px]"
            >
              Copiar Turmas
            </Button>
          </div>
        )}

        {etapa === 'erro' && (
          <div className="shrink-0 border-t border-border px-6 py-3 bg-muted/30 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={onFecharResultado}
              className="min-h-[44px] sm:min-h-[36px]"
            >
              Fechar
            </Button>
            <Button
              type="button"
              onClick={onTentarNovamente}
              className="min-h-[44px] sm:min-h-[36px]"
            >
              Tentar novamente
            </Button>
          </div>
        )}

        {etapa === 'resultado' && (
          <div className="shrink-0 border-t border-border px-6 py-3 bg-muted/30 flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <Button
              type="button"
              onClick={onFecharResultado}
              className="min-h-[44px] sm:min-h-[36px]"
            >
              Fechar
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
