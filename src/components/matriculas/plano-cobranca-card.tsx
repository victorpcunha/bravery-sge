'use client'

import { useMemo, useState } from 'react'
import { AlertTriangle, CircleDollarSign, ReceiptText } from 'lucide-react'
import { FormCard } from '@/components/layout/form-card'
import { ClickablePill } from '@/components/ui/clickable-pill'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ConfirmDialog } from '@/components/feedback/confirm-dialog'
import { StatusBadge } from '@/components/feedback/status-badge'
import {
  formatarCompetencia,
  formatarMoeda,
  MESES_PT,
} from '@/lib/faturamento-calculo'
import {
  permitePlanoIndividual,
  type PlanoCobrancaInput,
} from '@/lib/matriculas-regras'
import type { PlanoDetalhado } from '@/lib/actions/faturamento'

type ResponsavelOpcao = {
  id: string
  nome_completo: string
  principal: boolean
}

type PlanoCobrancaCardProps = {
  alunoId: string
  matriculaId?: string | null
  anoLetivoId: string
  tipoTurma: string[] | string | null
  readOnly?: boolean
  value: PlanoCobrancaInput
  onChange: (value: PlanoCobrancaInput) => void
  planoExistente?: PlanoDetalhado | null
  onRemover?: () => void
  responsaveis?: ResponsavelOpcao[]
  errors?: Partial<Record<keyof PlanoCobrancaInput, string>>
}

function CampoErro({ mensagem }: { mensagem?: string }) {
  if (!mensagem) return null
  return <p role="alert" className="text-[13px] text-destructive">{mensagem}</p>
}

export function PlanoCobrancaCard({
  tipoTurma,
  readOnly = false,
  value,
  onChange,
  planoExistente,
  onRemover,
  responsaveis = [],
  errors = {},
}: PlanoCobrancaCardProps) {
  const [confirmarRemocao, setConfirmarRemocao] = useState(false)

  const elegivel = useMemo(() => permitePlanoIndividual(tipoTurma), [tipoTurma])
  if (!elegivel) return null

  const temParcelaPaga = !!planoExistente?.mensalidades.some((m) => m.situacao === 'pago')
  const configurado = value.configurar

  const atualizar = (campo: keyof PlanoCobrancaInput, valor: string | number | boolean) => {
    onChange({ ...value, [campo]: valor })
  }

  const escolherNao = () => {
    if (readOnly || temParcelaPaga) return
    if (planoExistente) {
      setConfirmarRemocao(true)
      return
    }
    onChange({ ...value, configurar: false })
  }

  const confirmarNao = () => {
    onChange({ ...value, configurar: false })
    onRemover?.()
    setConfirmarRemocao(false)
  }

  return (
    <FormCard
      title="Plano de Cobrança"
      description="Cobrança individual deste vínculo, sem alterar a configuração da escola."
    >
      <div className="space-y-3">
        <div>
          <p className="mb-2 text-[14px] font-medium text-foreground">
            Configurar faturamento para esta matrícula
          </p>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Configurar faturamento">
            <ClickablePill
              label="Sim"
              active={configurado}
              onClick={() => onChange({ ...value, configurar: true })}
              disabled={readOnly}
              className="h-11 min-h-[44px]"
            />
            <ClickablePill
              label="Não"
              active={!configurado}
              onClick={escolherNao}
              disabled={readOnly || temParcelaPaga}
              title={temParcelaPaga ? 'O plano possui mensalidades pagas e não pode ser removido' : undefined}
              className="h-11 min-h-[44px]"
            />
          </div>
          {temParcelaPaga && (
            <p className="mt-2 flex items-start gap-1.5 text-[13px] text-muted-foreground">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
              Este plano possui mensalidades pagas; a remoção está bloqueada.
            </p>
          )}
        </div>

        {configurado && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="plano-valor" className="text-[14px] font-medium">
                Valor mensal (R$) <span className="text-destructive">*</span>
              </Label>
              <Input
                id="plano-valor"
                type="number"
                min="0.01"
                step="0.01"
                value={Number.isFinite(value.valor_mensalidade) ? value.valor_mensalidade : ''}
                onChange={(e) => atualizar('valor_mensalidade', Number(e.target.value))}
                disabled={readOnly}
                aria-invalid={!!errors.valor_mensalidade}
                aria-required="true"
              />
              <CampoErro mensagem={errors.valor_mensalidade} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="plano-vencimento" className="text-[14px] font-medium">
                Dia de vencimento <span className="text-destructive">*</span>
              </Label>
              <Input
                id="plano-vencimento"
                type="number"
                min="1"
                max="31"
                value={value.dia_vencimento || ''}
                onChange={(e) => atualizar('dia_vencimento', Number(e.target.value))}
                disabled={readOnly}
                aria-invalid={!!errors.dia_vencimento}
                aria-required="true"
              />
              <CampoErro mensagem={errors.dia_vencimento} />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="plano-responsavel" className="text-[14px] font-medium">
                Responsável financeiro <span className="text-destructive">*</span>
              </Label>
              <Select
                value={value.responsavel_id || ''}
                onValueChange={(v) => atualizar('responsavel_id', v)}
                disabled={readOnly}
              >
                <SelectTrigger id="plano-responsavel" aria-invalid={!!errors.responsavel_id} aria-required="true">
                  <SelectValue placeholder="Selecione o responsável" />
                </SelectTrigger>
                <SelectContent>
                  {responsaveis.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.nome_completo}{r.principal ? ' (principal)' : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <CampoErro mensagem={errors.responsavel_id} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="plano-mes-inicial" className="text-[14px] font-medium">
                Mês inicial <span className="text-destructive">*</span>
              </Label>
              <Select
                value={String(value.mes_inicial || '')}
                onValueChange={(v) => atualizar('mes_inicial', Number(v))}
                disabled={readOnly}
              >
                <SelectTrigger id="plano-mes-inicial" aria-invalid={!!errors.mes_inicial} aria-required="true">
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  {MESES_PT.map((mes, indice) => (
                    <SelectItem key={mes} value={String(indice + 1)}>{mes}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <CampoErro mensagem={errors.mes_inicial} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="plano-mes-final" className="text-[14px] font-medium">
                Mês final <span className="text-destructive">*</span>
              </Label>
              <Select
                value={String(value.mes_final || '')}
                onValueChange={(v) => atualizar('mes_final', Number(v))}
                disabled={readOnly}
              >
                <SelectTrigger id="plano-mes-final" aria-invalid={!!errors.mes_final} aria-required="true">
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  {MESES_PT.map((mes, indice) => (
                    <SelectItem key={mes} value={String(indice + 1)}>{mes}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <CampoErro mensagem={errors.mes_final} />
            </div>
          </div>
        )}

        {planoExistente ? (
          <div className="rounded-md border border-border bg-muted/20 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <CircleDollarSign className="h-4 w-4 text-primary" aria-hidden="true" />
              <p className="text-[14px] font-semibold text-foreground">
                {formatarMoeda(planoExistente.valor_mensalidade)} · vencimento dia {planoExistente.dia_vencimento}
              </p>
              {planoExistente.situacao === 'encerrado' && <StatusBadge status="muted">Encerrado</StatusBadge>}
              {!planoExistente.responsavel_id && <StatusBadge status="destructive">Sem responsável</StatusBadge>}
            </div>
            <p className="mt-1 text-[13px] text-muted-foreground">
              {MESES_PT[planoExistente.mes_inicial - 1]} a {MESES_PT[planoExistente.mes_final - 1]} ·{' '}
              {planoExistente.qtd_mensalidades} mensalidade(s) · {planoExistente.responsavel_nome || 'Sem responsável'}
            </p>
            {!configurado && (
              <p className="mt-2 text-[13px] font-medium text-destructive">
                O plano será removido ao salvar.
              </p>
            )}
            {planoExistente.mensalidades.length > 0 && (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="pb-1.5 pr-3 font-medium">Competência</th>
                      <th className="pb-1.5 pr-3 font-medium">Vencimento</th>
                      <th className="pb-1.5 text-right font-medium">Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {planoExistente.mensalidades.map((m) => (
                      <tr key={m.id} className="border-b border-border/60 last:border-0">
                        <td className="py-1.5 pr-3 tabular-nums">{formatarCompetencia(m.competencia)}</td>
                        <td className="py-1.5 pr-3 font-mono tabular-nums">
                          {m.vencimento.split('-').reverse().join('/')}
                        </td>
                        <td className="py-1.5 text-right tabular-nums">
                          {formatarMoeda(m.valor)}
                          <span className="ml-2 text-muted-foreground">{m.situacao}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
            <ReceiptText className="h-4 w-4" aria-hidden="true" />
            Nenhum plano de cobrança cadastrado para este vínculo.
          </p>
        )}
      </div>

      <ConfirmDialog
        open={confirmarRemocao}
        onOpenChange={setConfirmarRemocao}
        title="Remover plano de cobrança"
        description="O plano e as mensalidades não pagas serão removidos. Mensalidades pagas impedem a remoção."
        confirmLabel="Remover plano"
        variant="destructive"
        onConfirm={confirmarNao}
      />

      {readOnly && (
        <p className="text-[13px] text-muted-foreground">
          Você tem apenas permissão de visualização para o faturamento.
        </p>
      )}
    </FormCard>
  )
}
