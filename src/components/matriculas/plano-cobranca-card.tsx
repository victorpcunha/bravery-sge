'use client'

import { useEffect, useState } from 'react'
import { AlertTriangle, CircleDollarSign, Copy, ExternalLink, Loader2, ReceiptText, RefreshCw, Send } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/components/providers/auth-provider'
import {
  CobrancaAntecipadaBadge,
  SincronizacaoAsaasBadge,
} from '@/components/faturamento/situacao-badge'
import { FormCard } from '@/components/layout/form-card'
import { Button } from '@/components/ui/button'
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
import {
  getPlanoPorMatricula,
  type PlanoDetalhado,
} from '@/lib/actions/faturamento'
import {
  enviarCobrancaMensalidadeAsaas,
  reprocessarSincronizacaoAsaas,
} from '@/lib/actions/faturamento-asaas'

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
  responsavelFinanceiro?: { id: string; nome_completo: string; ativo: boolean } | null
  errors?: Partial<Record<keyof PlanoCobrancaInput, string>>
}

function CampoErro({ mensagem }: { mensagem?: string }) {
  if (!mensagem) return null
  return <p role="alert" className="text-[13px] text-destructive">{mensagem}</p>
}

export function PlanoCobrancaCard({
  matriculaId,
  tipoTurma,
  readOnly = false,
  value,
  onChange,
  planoExistente,
  onRemover,
  responsavelFinanceiro = null,
  errors = {},
}: PlanoCobrancaCardProps) {
  const { pessoaId } = useAuth()
  const [confirmarRemocao, setConfirmarRemocao] = useState(false)
  const [planoLocal, setPlanoLocal] = useState<PlanoDetalhado | null | undefined>(planoExistente)
  const [personalizandoPadrao, setPersonalizandoPadrao] = useState(false)
  const [enviandoId, setEnviandoId] = useState<string | null>(null)
  const [reprocessandoId, setReprocessandoId] = useState<string | null>(null)

  useEffect(() => {
    setPlanoLocal(planoExistente)
  }, [planoExistente])

  const planoAtual = planoLocal ?? planoExistente ?? null
  const recarregarPlano = async () => {
    if (!matriculaId) return
    try {
      setPlanoLocal(await getPlanoPorMatricula(matriculaId))
    } catch {
      // mantém o estado atual em caso de falha de leitura
    }
  }

  const copiarLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url)
      toast.success('Link da fatura copiado')
    } catch {
      toast.error('Não foi possível copiar o link')
    }
  }

  const enviarMensalidade = async (mensalidadeId: string) => {
    setEnviandoId(mensalidadeId)
    try {
      const r = await enviarCobrancaMensalidadeAsaas(mensalidadeId, pessoaId || null)
      if (r.ok) toast.success('Mensalidade enviada ao Asaas')
      else toast.error(r.motivo || 'Falha ao enviar ao Asaas')
      await recarregarPlano()
    } catch (e: any) {
      toast.error(e?.message || 'Erro ao enviar ao Asaas')
    } finally {
      setEnviandoId(null)
    }
  }

  const reprocessarMensalidade = async (mensalidadeId: string) => {
    setReprocessandoId(mensalidadeId)
    try {
      const r = await reprocessarSincronizacaoAsaas({ mensalidadeId }, pessoaId || null)
      if (r.ok) toast.success('Sincronização reprocessada com sucesso')
      else toast.error(r.motivo || 'Não foi possível reprocessar a sincronização')
      await recarregarPlano()
    } catch (e: any) {
      toast.error(e?.message || 'Erro ao reprocessar sincronização')
    } finally {
      setReprocessandoId(null)
    }
  }

  const permiteIndividual = permitePlanoIndividual(tipoTurma)
  const temParcelaPaga = !!planoAtual?.mensalidades.some((m) => m.situacao === 'pago')
  const configurado = value.configurar
  const planoEhPadrao = !!planoAtual?.config_origem_id
  const mostrarCampos = configurado && (!planoEhPadrao || personalizandoPadrao)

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
          {planoEhPadrao ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[14px] font-medium text-foreground">Plano de cobrança</p>
                <StatusBadge status="primary">Plano padrão</StatusBadge>
                <span className="text-[13px] text-muted-foreground">
                  Gerado automaticamente pela configuração de faturamento da escola.
                </span>
              </div>
              {!readOnly && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-[44px]"
                    onClick={() => setPersonalizandoPadrao((v) => !v)}
                  >
                    {personalizandoPadrao ? 'Cancelar ajuste' : 'Ajustar plano individualmente'}
                  </Button>
                  {!temParcelaPaga && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="min-h-[44px] text-destructive hover:text-destructive"
                      onClick={() => setConfirmarRemocao(true)}
                    >
                      Remover plano
                    </Button>
                  )}
                </div>
              )}
              {personalizandoPadrao && (
                <p className="mt-2 text-[13px] text-muted-foreground">
                  Ao salvar alterações nos campos abaixo, este plano passa a ser uma exceção individual da configuração padrão.
                </p>
              )}
            </>
          ) : (
            <>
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
              {!planoAtual && !configurado && !permiteIndividual && (
                <p className="mt-2 text-[13px] text-muted-foreground">
                  Ao salvar com &quot;Não&quot;, o plano será gerado automaticamente conforme a configuração de faturamento da escola.
                  Selecione &quot;Sim&quot; apenas para criar/ajustar manualmente um plano individual.
                </p>
              )}
            </>
          )}
        </div>

        {mostrarCampos && (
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

        <div className="rounded-md border border-border bg-muted/20 px-3 py-2 text-[13px]">
          <p className="text-muted-foreground">
            Responsável financeiro do aluno:{' '}
            <strong className="text-foreground">
              {responsavelFinanceiro?.nome_completo || '—'}
            </strong>
            {responsavelFinanceiro && !responsavelFinanceiro.ativo ? ' (inativo)' : ''}
            {' '}· definido no cadastro do aluno (aba Responsáveis)
          </p>
          {!responsavelFinanceiro && (
            <p role="alert" className="mt-1 text-destructive">
              Defina o responsável financeiro do aluno na aba Responsáveis do cadastro de usuários para configurar este plano.
            </p>
          )}
        </div>

        {planoAtual ? (
          <div className="rounded-md border border-border bg-muted/20 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <CircleDollarSign className="h-4 w-4 text-primary" aria-hidden="true" />
              <p className="text-[14px] font-semibold text-foreground">
                {formatarMoeda(planoAtual.valor_mensalidade)} · vencimento dia {planoAtual.dia_vencimento}
              </p>
              {planoAtual.situacao === 'encerrado' && <StatusBadge status="muted">Encerrado</StatusBadge>}
              {!planoAtual.responsavel_id && <StatusBadge status="destructive">Sem responsável</StatusBadge>}
            </div>
            <p className="mt-1 text-[13px] text-muted-foreground">
              {MESES_PT[planoAtual.mes_inicial - 1]} a {MESES_PT[planoAtual.mes_final - 1]} ·{' '}
              {planoAtual.qtd_mensalidades} mensalidade(s) · {planoAtual.responsavel_nome || 'Sem responsável'}
            </p>
            {!configurado && (
              <p className="mt-2 text-[13px] font-medium text-destructive">
                O plano será removido ao salvar.
              </p>
            )}
            {planoAtual.mensalidades.length > 0 && (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="pb-1.5 pr-3 font-medium">Competência</th>
                      <th className="pb-1.5 pr-3 font-medium">Vencimento</th>
                      <th className="pb-1.5 pr-3 text-right font-medium">Valor</th>
                      <th className="pb-1.5 pr-3 font-medium">Asaas</th>
                      <th className="pb-1.5 text-right font-medium">Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {planoAtual.mensalidades.map((m) => {
                      const grupo = m.cobranca_antecipada_id
                        ? planoAtual.cobrancasAntecipadas.find(
                            (g) => g.id === m.cobranca_antecipada_id && g.situacao !== 'cancelada'
                          ) || null
                        : null
                      const grupoAtivo =
                        Boolean(grupo) &&
                        grupo!.situacao !== 'paga' &&
                        grupo!.situacao !== 'cancelada'
                      const linkFatura =
                        m.sincronizacao.invoice_url ||
                        (grupoAtivo ? grupo?.invoice_url || null : null)
                      return (
                      <tr key={m.id} className="border-b border-border/60 last:border-0">
                        <td className="py-1.5 pr-3 tabular-nums">{formatarCompetencia(m.competencia)}</td>
                        <td className="py-1.5 pr-3 font-mono tabular-nums">
                          {m.vencimento.split('-').reverse().join('/')}
                        </td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">
                          <div className="flex flex-col items-end gap-0.5">
                            <span>
                              {formatarMoeda(m.valor)}
                              <span className="ml-2 text-muted-foreground">{m.situacao}</span>
                            </span>
                            {m.desconto && m.desconto.desconto_valor > 0 && (
                              <span className="text-[12px] text-muted-foreground">
                                De {formatarMoeda(m.desconto.valor_original)} · desconto {formatarMoeda(m.desconto.desconto_valor)}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-1.5 pr-3">
                          {grupoAtivo ? (
                            <CobrancaAntecipadaBadge />
                          ) : (
                            <div className="flex flex-col items-start gap-1">
                              <SincronizacaoAsaasBadge sincronizacao={m.sincronizacao} />
                              {m.sincronizacao.erro && (
                                <span className="text-[12px] text-destructive">{m.sincronizacao.erro}</span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-1.5">
                          <div className="flex flex-wrap items-center justify-end gap-1">
                            {linkFatura && (
                              <>
                                <Button asChild size="sm" variant="outline" className="h-7 px-2">
                                  <a href={linkFatura} target="_blank" rel="noopener noreferrer">
                                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                    Abrir
                                  </a>
                                </Button>
                                <Button
                                  type="button"
                                  size="icon-sm"
                                  variant="ghost"
                                  onClick={() => void copiarLink(linkFatura)}
                                  aria-label="Copiar link da fatura"
                                  title="Copiar link da fatura"
                                >
                                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                </Button>
                              </>
                            )}
                            {!readOnly && !grupoAtivo && m.situacao === 'pendente' && m.sincronizacao.estado === 'nao_enviada' && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 px-2"
                                disabled={enviandoId === m.id}
                                onClick={() => void enviarMensalidade(m.id)}
                              >
                                {enviandoId === m.id
                                  ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                  : <Send className="h-3.5 w-3.5" aria-hidden="true" />}
                                Enviar
                              </Button>
                            )}
                            {!grupoAtivo && (m.sincronizacao.estado === 'erro_sincronizacao' || m.sincronizacao.acao_pendente) && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 px-2"
                                disabled={readOnly || reprocessandoId === m.id}
                                onClick={() => void reprocessarMensalidade(m.id)}
                              >
                                {reprocessandoId === m.id
                                  ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                  : <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                                Reprocessar
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                      )
                    })}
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
