'use client'

import { useState, useEffect, useMemo } from 'react'
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Loader2,
  Percent,
  Receipt,
  Wallet,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ClickablePill } from '@/components/ui/clickable-pill'
import { StatusBadge } from '@/components/feedback/status-badge'
import {
  aplicarDesconto,
  anteciparMensalidades,
  criarCobrancaAntecipada,
  listarMensalidadesElegiveisAjuste,
} from '@/lib/actions/faturamento-descontos'
import {
  distribuirDesconto,
  somarTotaisDesconto,
  sugerirVencimentoConsolidada,
  validarEntradaDesconto,
} from '@/lib/faturamento-descontos-calculo'
import { formatarCompetencia, formatarMoeda, hojeISO } from '@/lib/faturamento-calculo'
import type {
  FormatoCobranca,
  MensalidadeElegivelAjuste,
  ModoDesconto,
} from '@/lib/faturamento-tipos'
import { toast } from 'sonner'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  modo: 'desconto' | 'antecipacao'
  planoId: string | null
  escolaId: string | null
  mensalidadeIdsIniciais: string[]
  pessoaId?: string | null
  onConcluido?: () => void
}

function dataBR(iso: string | null | undefined): string {
  if (!iso) return '—'
  const [y, m, d] = String(iso).slice(0, 10).split('-')
  if (!y || !m || !d) return String(iso)
  return `${d}/${m}/${y}`
}

function textoValor(texto: string): number {
  const normalizado = String(texto || '').replace(',', '.').trim()
  const n = Number(normalizado)
  return Number.isFinite(n) ? n : 0
}

export function DescontoAntecipacaoDialog({
  open,
  onOpenChange,
  modo,
  planoId,
  escolaId,
  mensalidadeIdsIniciais,
  pessoaId,
  onConcluido,
}: Props) {
  const [carregando, setCarregando] = useState(false)
  const [erroCarga, setErroCarga] = useState<string | null>(null)
  const [plano, setPlano] = useState<{ id: string; school_id: string; aluno_nome: string } | null>(null)
  const [mensalidades, setMensalidades] = useState<MensalidadeElegivelAjuste[]>([])
  const [selecionados, setSelecionados] = useState<string[]>([])

  const [modoDesconto, setModoDesconto] = useState<ModoDesconto>('percentual')
  const [valorDesconto, setValorDesconto] = useState('')
  const [motivo, setMotivo] = useState('')
  const [formato, setFormato] = useState<'mensal' | 'consolidada' | 'individual'>(
    modo === 'desconto' ? 'mensal' : 'individual'
  )
  const [vencimento, setVencimento] = useState('')
  const [etapa, setEtapa] = useState<'editar' | 'confirmar'>('editar')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const hoje = hojeISO()
  const formatoValue: FormatoCobranca =
    formato === 'consolidada' ? 'consolidada' : 'mensal'

  useEffect(() => {
    if (!open || !planoId || !escolaId) return
    let cancelado = false
    const iniciar = async () => {
      await Promise.resolve()
      if (cancelado) return
      setCarregando(true)
      setErroCarga(null)
      setErro(null)
      setEtapa('editar')
      setSelecionados([])
      setMensalidades([])
      setPlano(null)
      setModoDesconto('percentual')
      setValorDesconto('')
      setMotivo('')
      setFormato(modo === 'desconto' ? 'mensal' : 'individual')
      setVencimento('')
      try {
        const r = await listarMensalidadesElegiveisAjuste(planoId, pessoaId || null)
        if (cancelado) return
        setPlano(r.plano)
        setMensalidades(r.mensalidades)
        const elegiveis = new Set(
          r.mensalidades.filter((m) => m.elegivel_desconto).map((m) => m.id)
        )
        const iniciais = (mensalidadeIdsIniciais || []).filter((id) => elegiveis.has(id))
        setSelecionados(iniciais.length > 0 ? [...new Set(iniciais)] : [])
      } catch (e: unknown) {
        if (cancelado) return
        setErroCarga(
          e instanceof Error ? e.message : 'Não foi possível carregar as mensalidades do plano'
        )
      } finally {
        if (!cancelado) setCarregando(false)
      }
    }
    void iniciar()
    return () => {
      cancelado = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, planoId, escolaId, modo])

  const selecionadas = useMemo(
    () => mensalidades.filter((m) => selecionados.includes(m.id)),
    [mensalidades, selecionados]
  )

  const baseItens = useMemo(
    () =>
      selecionadas.map((m) => ({
        id: m.id,
        valor: m.valor_original ?? m.valor,
      })),
    [selecionadas]
  )

  const vencimentoSugerido = useMemo(() => {
    return sugerirVencimentoConsolidada(
      selecionadas.map((m) => m.vencimento),
      hoje
    )
  }, [selecionadas, hoje])

  const previa = useMemo(() => {
    if (modo === 'desconto') {
      const valorNum = textoValor(valorDesconto)
      const erroValidacao = validarEntradaDesconto({
        itens: baseItens,
        modo: modoDesconto,
        valor: valorNum,
      })
      if (erroValidacao) return { erro: erroValidacao, distribuicao: null, totais: null }
      const distribuicao = distribuirDesconto({
        itens: baseItens,
        modo: modoDesconto,
        valor: valorNum,
      })
      return {
        erro: null,
        distribuicao,
        totais: somarTotaisDesconto(distribuicao),
      }
    }
    const total = Math.round(
      selecionadas.reduce((s, m) => s + (Number(m.valor) || 0), 0) * 100
    ) / 100
    return {
      erro: null,
      distribuicao: null,
      totais: { totalOriginal: total, descontoTotal: 0, totalFinal: total },
    }
  }, [modo, modoDesconto, valorDesconto, baseItens, selecionadas])

  const toggleMensalidade = (id: string) => {
    setVencimento('')
    setEtapa('editar')
    setSelecionados((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }

  const selecionarTodasElegiveis = () => {
    setVencimento('')
    setEtapa('editar')
    setSelecionados(mensalidades.filter((m) => m.elegivel_desconto).map((m) => m.id))
  }

  const limparSelecao = () => {
    setVencimento('')
    setEtapa('editar')
    setSelecionados([])
  }

  const erroRegrasEditar = (): string | null => {
    if (selecionadas.length === 0) return 'Selecione ao menos uma mensalidade'
    if (modo === 'desconto') {
      if (!motivo.trim() || motivo.trim().length < 3) {
        return 'Informe o motivo do desconto (mínimo de 3 caracteres)'
      }
      if (previa.erro) return previa.erro
    }
    if (formatoValue === 'consolidada') {
      if (!motivo.trim() || motivo.trim().length < 3) {
        return 'Informe o motivo da cobrança antecipada (mínimo de 3 caracteres)'
      }
    }
    if (formatoValue === 'consolidada') {
      const venc = vencimento || vencimentoSugerido
      if (!venc || venc < hoje) return 'O vencimento da cobrança não pode ser anterior à data atual'
    }
    return null
  }

  const irParaConfirmar = () => {
    const msg = erroRegrasEditar()
    if (msg) {
      setErro(msg)
      return
    }
    setErro(null)
    setEtapa('confirmar')
  }

  const executar = async () => {
    if (!plano || !escolaId) return
    setEnviando(true)
    setErro(null)
    try {
      if (modo === 'desconto') {
        const r = await aplicarDesconto({
          schoolId: escolaId,
          planoId: plano.id,
          mensalidadeIds: selecionados,
          modo: modoDesconto,
          valor: textoValor(valorDesconto),
          motivo: motivo.trim(),
          formato: formatoValue,
          vencimentoConsolidada:
            formatoValue === 'consolidada' ? vencimento || vencimentoSugerido : null,
          pessoaId: pessoaId || null,
        })
        if (r.falhas_sincronizacao.length > 0) {
          toast.warning(
            `Desconto aplicado, mas ${r.falhas_sincronizacao.length} fatura(s) não foram atualizadas no Asaas. Reprocesse em Cobranças.`
          )
        } else if (formatoValue === 'consolidada') {
          toast.success(
            r.ok
              ? 'Cobrança antecipada criada e enviada ao Asaas'
              : 'Cobrança antecipada criada, mas o envio ao Asaas falhou — use Reprocessar'
          )
        } else {
          toast.success(`${r.atualizadas} mensalidade(s) atualizada(s) com desconto`)
        }
      } else {
        if (formatoValue === 'consolidada') {
          const r = await criarCobrancaAntecipada({
            schoolId: escolaId,
            planoId: plano.id,
            mensalidadeIds: selecionados,
            desconto: null,
            motivo: motivo.trim() || 'Antecipação de mensalidades',
            vencimento: vencimento || vencimentoSugerido,
            pessoaId: pessoaId || null,
          })
          if (!r.ok) {
            toast.error(r.erro || 'Cobrança antecipada criada, mas o envio falhou — use Reprocessar')
          } else {
            toast.success('Cobrança antecipada criada e enviada ao Asaas')
          }
        } else {
          const r = await anteciparMensalidades({
            schoolId: escolaId,
            mensalidadeIds: selecionados,
            pessoaId: pessoaId || null,
          })
          const falhas = r.itens.filter((i) => !i.ok)
          if (falhas.length > 0) {
            toast.warning(
              `${r.itens.length - falhas.length} mensalidade(s) antecipada(s); ${falhas.length} com falha: ${falhas[0]?.motivo || 'verifique a lista'}`
            )
          } else {
            toast.success(`${r.itens.length} mensalidade(s) enviada(s) ao Asaas`)
          }
        }
      }
      onOpenChange(false)
      onConcluido?.()
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Não foi possível concluir a operação'
      setErro(msg)
      toast.error(msg)
    } finally {
      setEnviando(false)
    }
  }

  const titulo =
    modo === 'desconto'
      ? 'Aplicar desconto'
      : formato === 'individual'
        ? 'Antecipar envio ao Asaas'
        : 'Cobrar bloco em fatura única'

  const podeConsolidar = selecionadas.length > 1

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 gap-0 flex flex-col max-h-[90vh] max-w-2xl">
        <DialogHeader className="shrink-0 border-b border-border px-6 py-4">
          <DialogTitle className="font-heading text-[20px] font-semibold">{titulo}</DialogTitle>
          <DialogDescription className="text-[14px] text-muted-foreground">
            {plano
              ? `Aluno: ${plano.aluno_nome} · selecione os meses, revise os valores e confirme.`
              : 'Selecione as mensalidades e confirme os valores.'}
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {carregando ? (
            <div className="flex items-center justify-center gap-2 py-10 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin text-primary" aria-hidden="true" />
              <span>Carregando mensalidades...</span>
            </div>
          ) : erroCarga ? (
            <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-[14px] text-destructive">
              <AlertTriangle className="mb-1 h-4 w-4" aria-hidden="true" />
              {erroCarga}
            </div>
          ) : etapa === 'confirmar' ? (
            <div className="space-y-4">
              <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-2">
                <p className="text-[15px] font-semibold text-foreground">Resumo da operação</p>
                <p className="text-[14px] text-foreground">
                  Aluno: <strong>{plano?.aluno_nome || 'Aluno'}</strong>
                </p>
                <p className="text-[14px] text-foreground">
                  Competências:{' '}
                  <strong>
                    {selecionadas.map((m) => formatarCompetencia(m.competencia)).join(', ')}
                  </strong>
                </p>
                <p className="text-[14px] text-foreground">
                  Valor original:{' '}
                  <strong className="tabular-nums">
                    {formatarMoeda(previa.totais?.totalOriginal ?? 0)}
                  </strong>
                  {modo === 'desconto' && (
                    <>
                      {' '}· Desconto:{' '}
                      <strong className="tabular-nums">
                        {formatarMoeda(previa.totais?.descontoTotal ?? 0)}
                      </strong>{' '}
                      · Total final:{' '}
                      <strong className="tabular-nums">
                        {formatarMoeda(previa.totais?.totalFinal ?? 0)}
                      </strong>
                    </>
                  )}
                </p>
                <p className="text-[14px] text-foreground">
                  Formato:{' '}
                  <strong>
                    {formatoValue === 'consolidada'
                      ? 'Fatura única consolidada no Asaas'
                      : modo === 'desconto'
                        ? 'Manter faturas mensais'
                        : 'Enviar individualmente ao Asaas'}
                  </strong>
                </p>
                {formatoValue === 'consolidada' && (
                  <p className="text-[14px] text-foreground">
                    Vencimento da fatura única:{' '}
                    <strong className="font-mono tabular-nums">
                      {dataBR(vencimento || vencimentoSugerido)}
                    </strong>
                  </p>
                )}
                {motivo.trim() && (
                  <p className="text-[14px] text-foreground">
                    Motivo: <strong>{motivo.trim()}</strong>
                  </p>
                )}
              </div>
              {formatoValue === 'consolidada' && (
                <div className="rounded-lg border border-accent/50 bg-accent/10 p-4 text-[14px] text-foreground">
                  <AlertTriangle className="mb-1 h-4 w-4 text-accent-foreground" aria-hidden="true" />
                  Será criada uma única fatura no Asaas no valor de{' '}
                  <strong className="tabular-nums">
                    {formatarMoeda(previa.totais?.totalFinal ?? 0)}
                  </strong>
                  . Faturas individuais pendentes desses meses serão canceladas no Asaas antes do envio.
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label className="text-[14px] font-medium">Mensalidades do plano</Label>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={selecionarTodasElegiveis}>
                      Selecionar elegíveis
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={limparSelecao}>
                      Limpar
                    </Button>
                  </div>
                </div>
                <ul className="max-h-64 space-y-2 overflow-y-auto rounded-lg border border-border p-2">
                  {mensalidades.map((m) => {
                    const marcado = selecionados.includes(m.id)
                    const disabled = !m.elegivel_desconto
                    return (
                      <li
                        key={m.id}
                        className={`flex items-start gap-3 rounded-md border p-2.5 ${
                          marcado ? 'border-primary/60 bg-primary/5' : 'border-border bg-card'
                        } ${disabled ? 'opacity-70' : ''}`}
                      >
                        <Checkbox
                          className="mt-0.5 size-4"
                          checked={marcado}
                          disabled={disabled}
                          onCheckedChange={() => {
                            if (!disabled) toggleMensalidade(m.id)
                          }}
                          aria-label={`Selecionar ${formatarCompetencia(m.competencia)}`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[14px] font-medium tabular-nums text-foreground">
                              {formatarCompetencia(m.competencia)}
                            </span>
                            <span className="text-[14px] font-semibold tabular-nums text-foreground">
                              {formatarMoeda(m.valor)}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
                            <span>
                              Vencimento <span className="font-mono tabular-nums">{dataBR(m.vencimento)}</span>
                            </span>
                            {m.programada && (
                              <StatusBadge status="muted" className="gap-1">
                                <CalendarClock className="h-3 w-3" aria-hidden="true" />
                                Programada
                              </StatusBadge>
                            )}
                            {m.desconto_valor > 0 && (
                              <span className="text-primary">
                                Desconto atual {formatarMoeda(m.desconto_valor)}
                              </span>
                            )}
                            {disabled && m.motivo_inelegivel && (
                              <span className="text-muted-foreground">· {m.motivo_inelegivel}</span>
                            )}
                          </div>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </div>

              {modo === 'desconto' && (
                <div className="space-y-3 rounded-lg border border-border p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <ClickablePill
                      label={<span className="inline-flex items-center gap-1"><Percent className="h-3.5 w-3.5" aria-hidden="true" />Percentual (%)</span>}
                      active={modoDesconto === 'percentual'}
                      onClick={() => {
                        setModoDesconto('percentual')
                        setEtapa('editar')
                      }}
                    />
                    <ClickablePill
                      label={<span className="inline-flex items-center gap-1"><Wallet className="h-3.5 w-3.5" aria-hidden="true" />Valor (R$)</span>}
                      active={modoDesconto === 'valor'}
                      onClick={() => {
                        setModoDesconto('valor')
                        setEtapa('editar')
                      }}
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="desconto-valor" className="text-[14px] font-medium">
                        {modoDesconto === 'percentual' ? 'Percentual de desconto' : 'Valor do desconto (R$)'}
                      </Label>
                      <Input
                        id="desconto-valor"
                        type="number"
                        min="0"
                        step="0.01"
                        max={modoDesconto === 'percentual' ? 100 : undefined}
                        value={valorDesconto}
                        onChange={(e) => {
                          setValorDesconto(e.target.value)
                          setEtapa('editar')
                        }}
                        placeholder={modoDesconto === 'percentual' ? 'Ex.: 10' : 'Ex.: 100,00'}
                        aria-required="true"
                      />
                    </div>
                    <div className="flex items-end">
                      <div className="w-full rounded-md border border-border bg-muted/30 p-2.5 text-[13px]">
                        {previa.erro ? (
                          <span className="text-muted-foreground">{previa.erro}</span>
                        ) : (
                          <div className="flex flex-wrap justify-between gap-2">
                            <span>
                              Total final:{' '}
                              <strong className="tabular-nums">
                                {formatarMoeda(previa.totais?.totalFinal ?? 0)}
                              </strong>
                            </span>
                            <span>
                              Desconto:{' '}
                              <strong className="tabular-nums">
                                {formatarMoeda(previa.totais?.descontoTotal ?? 0)}
                              </strong>
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-3 rounded-lg border border-border p-4">
                <Label className="text-[14px] font-medium">Formato da cobrança</Label>
                <div className="flex flex-wrap gap-2">
                  <ClickablePill
                    label={modo === 'desconto' ? 'Manter faturas mensais' : 'Cobrar individualmente'}
                    active={formato !== 'consolidada'}
                    onClick={() => {
                      setFormato(modo === 'desconto' ? 'mensal' : 'individual')
                      setEtapa('editar')
                    }}
                  />
                  <ClickablePill
                    label="Cobrar bloco em fatura única"
                    active={formatoValue === 'consolidada'}
                    disabled={!podeConsolidar}
                    title={!podeConsolidar ? 'Selecione mais de uma mensalidade' : undefined}
                    onClick={() => {
                      setFormato('consolidada')
                      setEtapa('editar')
                    }}
                  />
                </div>
                {formatoValue === 'consolidada' && (
                  <div className="space-y-1.5">
                    <Label htmlFor="vencimento-consolidada" className="text-[14px] font-medium">
                      Vencimento da fatura única
                    </Label>
                    <Input
                      id="vencimento-consolidada"
                      type="date"
                      min={hoje}
                      value={vencimento || vencimentoSugerido}
                      onChange={(e) => {
                        setVencimento(e.target.value)
                        setEtapa('editar')
                      }}
                      aria-required="true"
                    />
                    <p className="text-[13px] text-muted-foreground">
                      Sugestão: {dataBR(vencimentoSugerido)} (maior data entre o 1º vencimento do bloco e hoje).
                    </p>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="desconto-motivo" className="text-[14px] font-medium">
                  Motivo {modo === 'desconto' || formatoValue === 'consolidada' ? '(obrigatório)' : '(opcional)'}
                </Label>
                <Textarea
                  id="desconto-motivo"
                  value={motivo}
                  onChange={(e) => {
                    setMotivo(e.target.value)
                    setEtapa('editar')
                  }}
                  rows={2}
                  placeholder="Ex.: Desconto acordado com responsável / pagamento antecipado"
                  aria-required={modo === 'desconto' || formatoValue === 'consolidada'}
                />
              </div>

              {previa.distribuicao && selecionadas.length > 0 && (
                <div className="rounded-lg border border-border bg-muted/20 p-3">
                  <p className="mb-2 text-[14px] font-medium text-foreground">Prévia por mensalidade</p>
                  <ul className="space-y-1 text-[13px]">
                    {previa.distribuicao.map((d) => {
                      const m = selecionadas.find((x) => x.id === d.id)
                      return (
                        <li key={d.id} className="flex flex-wrap justify-between gap-2">
                          <span className="text-muted-foreground">
                            {m ? formatarCompetencia(m.competencia) : '—'}
                          </span>
                          <span className="tabular-nums text-foreground">
                            {formatarMoeda(d.valorOriginal)} →{' '}
                            <strong>{formatarMoeda(d.valorFinal)}</strong>
                            {d.descontoValor > 0 && (
                              <span className="text-muted-foreground">
                                {' '}(desconto {formatarMoeda(d.descontoValor)})
                              </span>
                            )}
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )}

              {erro && (
                <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-[14px] text-destructive">
                  {erro}
                </p>
              )}
            </>
          )}
        </div>

        <div className="shrink-0 border-t border-border px-6 py-3 flex flex-wrap justify-end gap-2 bg-muted/30">
          {etapa === 'confirmar' ? (
            <>
              <Button
                type="button"
                variant="outline"
                className="min-h-[40px] sm:min-h-[44px]"
                disabled={enviando}
                onClick={() => setEtapa('editar')}
              >
                Voltar
              </Button>
              <Button
                type="button"
                className="min-h-[40px] sm:min-h-[44px]"
                disabled={enviando}
                onClick={() => void executar()}
              >
                {enviando ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                )}
                Confirmar e enviar
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                className="min-h-[40px] sm:min-h-[44px]"
                disabled={enviando}
                onClick={() => onOpenChange(false)}
              >
                Cancelar
              </Button>
              <Button
                type="button"
                className="min-h-[40px] sm:min-h-[44px]"
                disabled={carregando || !!erroCarga || enviando}
                onClick={irParaConfirmar}
              >
                <Receipt className="h-4 w-4" aria-hidden="true" />
                {modo === 'desconto' ? 'Revisar desconto' : 'Revisar e confirmar'}
              </Button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
