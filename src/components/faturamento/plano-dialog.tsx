'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { StatusBadge } from '@/components/feedback/status-badge'
import {
  CobrancaAntecipadaBadge,
  MensalidadeBadge,
  SincronizacaoAsaasBadge,
} from '@/components/faturamento/situacao-badge'
import {
  getPlanoPorMatricula,
  criarPlanoIndividual,
  atualizarPlano,
  baixarMensalidades,
  getResponsavelFinanceiroDaMatricula,
  type PlanoDetalhado,
  type ResponsavelFinanceiroAluno,
} from '@/lib/actions/faturamento'
import {
  enviarCobrancaMensalidadeAsaas,
  reprocessarSincronizacaoAsaas,
} from '@/lib/actions/faturamento-asaas'
import {
  derivarSituacaoMensalidade,
  formatarCompetencia,
  formatarMoeda,
  hojeISO,
  MESES_PT,
} from '@/lib/faturamento-calculo'
import { Copy, ExternalLink, Loader2, RefreshCw, Send } from 'lucide-react'
import { toast } from 'sonner'

function dataBR(iso: string) {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

export function PlanoDialog({
  open,
  onOpenChange,
  schoolId,
  matriculaId,
  alunoNome,
  pessoaId,
  onDone,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  schoolId: string
  matriculaId: string
  alunoNome: string
  pessoaId: string | null
  onDone: () => void
}) {
  const [plano, setPlano] = useState<PlanoDetalhado | null>(null)
  const [loading, setLoading] = useState(true)
  const [editando, setEditando] = useState(false)
  const [valor, setValor] = useState('')
  const [dia, setDia] = useState('10')
  const [mesIni, setMesIni] = useState('1')
  const [mesFim, setMesFim] = useState('12')
  const [erroValor, setErroValor] = useState('')
  const [responsavelFinanceiro, setResponsavelFinanceiro] = useState<ResponsavelFinanceiroAluno | null>(null)
  const [saving, setSaving] = useState(false)
  const [enviandoId, setEnviandoId] = useState<string | null>(null)
  const [reprocessandoId, setReprocessandoId] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    try {
      const [p, resp] = await Promise.all([
        getPlanoPorMatricula(matriculaId),
        getResponsavelFinanceiroDaMatricula(matriculaId),
      ])
      setPlano(p)
      setResponsavelFinanceiro(resp)
      if (p) {
        setValor(String(p.valor_mensalidade))
        setDia(String(p.dia_vencimento))
        setMesIni(String(p.mes_inicial))
        setMesFim(String(p.mes_final))
      }
    } catch { toast.error('Erro ao carregar plano') }
    finally { setLoading(false); setEditando(false) }
  }

  useEffect(() => {
    if (open && matriculaId) {
      setPlano(null)
      setEditando(false)
      load()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, matriculaId])

  const handleSalvar = async () => {
    const valorNumerico = Number(valor)
    if (!(valorNumerico > 0)) {
      setErroValor('Informe um valor maior que zero')
      return
    }
    const diaNum = Number(dia)
    const mesIniNum = Number(mesIni)
    const mesFimNum = Number(mesFim)
    if (!Number.isInteger(diaNum) || diaNum < 1 || diaNum > 31) {
      toast.error('Dia de vencimento deve estar entre 1 e 31')
      return
    }
    if (!Number.isInteger(mesIniNum) || mesIniNum < 1 || mesIniNum > 12) {
      toast.error('Mês inicial inválido')
      return
    }
    if (!Number.isInteger(mesFimNum) || mesFimNum < 1 || mesFimNum > 12) {
      toast.error('Mês final inválido')
      return
    }
    if (mesFimNum < mesIniNum) {
      toast.error('Mês final deve ser maior ou igual ao mês inicial')
      return
    }
    if (!plano && (!responsavelFinanceiro || !responsavelFinanceiro.ativo)) {
      toast.error('Defina o responsável financeiro do aluno na aba Responsáveis do cadastro de usuários para criar este plano.')
      return
    }
    setErroValor('')
    setSaving(true)
    try {
      const payload = {
        valor_mensalidade: valorNumerico,
        dia_vencimento: diaNum,
        mes_inicial: mesIniNum,
        mes_final: mesFimNum,
      }
      if (plano) {
        await atualizarPlano(plano.id, payload, pessoaId)
        toast.success('Plano atualizado')
      } else {
        await criarPlanoIndividual(schoolId, { matricula_id: matriculaId, ...payload }, pessoaId)
        toast.success('Plano criado')
      }
      onDone()
      load()
    } catch (e: any) {
      const mensagem = e.message || 'Erro ao salvar plano'
      if (mensagem === 'Informe um valor maior que zero') setErroValor(mensagem)
      toast.error(mensagem)
    }
    finally { setSaving(false) }
  }

  const handleBaixar = async (id: string) => {
    try {
      const r = await baixarMensalidades([id], {
        pagoEm: hojeISO(),
        forma: 'Manual',
        observacao: 'Baixa individual pelo plano',
      }, pessoaId)
      if (r.baixadas > 0) { toast.success('Mensalidade baixada'); onDone(); load() }
      else toast.error(r.ignoradas[0]?.motivo || 'Não foi possível baixar')
    } catch (e: any) { toast.error(e.message || 'Erro ao baixar') }
  }

  const copiarLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url)
      toast.success('Link da fatura copiado')
    } catch {
      toast.error('Não foi possível copiar o link')
    }
  }

  const handleEnviar = async (mensalidadeId: string) => {
    setEnviandoId(mensalidadeId)
    try {
      const r = await enviarCobrancaMensalidadeAsaas(mensalidadeId, pessoaId)
      if (r.ok) {
        toast.success('Mensalidade enviada ao Asaas')
        onDone()
        await load()
      } else {
        toast.error(r.motivo || 'Falha ao enviar ao Asaas')
        await load()
      }
    } catch (e: any) {
      toast.error(e?.message || 'Erro ao enviar ao Asaas')
    } finally {
      setEnviandoId(null)
    }
  }

  const handleReprocessar = async (mensalidadeId: string) => {
    setReprocessandoId(mensalidadeId)
    try {
      const r = await reprocessarSincronizacaoAsaas({ mensalidadeId }, pessoaId)
      if (r.ok) {
        toast.success('Sincronização reprocessada com sucesso')
        onDone()
        await load()
      } else {
        toast.error(r.motivo || 'Não foi possível reprocessar a sincronização')
      }
    } catch (e: any) {
      toast.error(e?.message || 'Erro ao reprocessar sincronização')
    } finally {
      setReprocessandoId(null)
    }
  }

  const hoje = hojeISO()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 gap-0 flex flex-col max-h-[90vh] max-w-3xl">
        <DialogHeader className="shrink-0 border-b border-border px-6 py-4">
          <DialogTitle className="font-heading text-[20px] font-semibold">Plano de cobrança — {plano?.aluno_nome || alunoNome}</DialogTitle>
        </DialogHeader>
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {loading ? (
            <div className="h-10 bg-muted rounded-lg animate-pulse" />
          ) : (
            <>
              {!plano && !editando && (
                <div className="flex items-center justify-between rounded-lg border border-border p-3">
                  <p className="text-[15px]">Esta matrícula ainda não possui plano de cobrança.</p>
                  <Button size="sm" onClick={() => setEditando(true)}>Criar plano</Button>
                </div>
              )}

              {(plano || editando) && (
                <div className="rounded-lg border border-border p-4 space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    {plano && !plano.config_origem_id && (
                      <StatusBadge status="warning">Exceção em relação ao padrão</StatusBadge>
                    )}
                    {plano?.situacao === 'encerrado' && (
                      <StatusBadge status="muted">Plano encerrado</StatusBadge>
                    )}
                    {(!responsavelFinanceiro || !responsavelFinanceiro.ativo || (!plano?.responsavel_id && plano)) && (
                      <StatusBadge status="destructive">Sem responsável financeiro ativo</StatusBadge>
                    )}
                  </div>

                  <p className="text-[13px] text-muted-foreground">
                    Responsável financeiro do aluno:{' '}
                    <strong className="text-foreground">
                      {responsavelFinanceiro?.nome_completo || '—'}
                    </strong>
                    {responsavelFinanceiro && !responsavelFinanceiro.ativo ? ' (inativo)' : ''}
                    {' '}· definido no cadastro do aluno (aba Responsáveis)
                  </p>
                  {!responsavelFinanceiro && (
                    <p role="alert" className="text-[13px] text-destructive">
                      Defina o responsável financeiro do aluno na aba Responsáveis do cadastro de usuários antes de criar ou enviar cobranças.
                    </p>
                  )}

                  {!editando && plano ? (
                    <div className="flex flex-wrap items-end gap-4">
                      <div className="flex-1 min-w-[200px] text-[15px] space-y-1">
                        <p><strong className="tabular-nums">{formatarMoeda(plano.valor_mensalidade)}</strong> · venc. dia {plano.dia_vencimento}</p>
                        <p className="text-muted-foreground text-[13px]">
                          {MESES_PT[plano.mes_inicial - 1]}–{MESES_PT[plano.mes_final - 1]} · {plano.qtd_mensalidades} mensalidade(s) · {plano.turma_nome}
                        </p>
                        <p className="text-muted-foreground text-[13px]">Responsável: {responsavelFinanceiro?.nome_completo || plano.responsavel_nome || '—'}</p>
                      </div>
                      <Button size="sm" variant="outline" onClick={() => setEditando(true)}>Ajustar</Button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                      <div className="space-y-1.5">
                        <Label className="text-[14px] font-medium">Valor (R$) *</Label>
                        <Input
                          type="number"
                          step="0.01"
                          min="0.01"
                          value={valor}
                          onChange={e => { setValor(e.target.value); if (erroValor) setErroValor('') }}
                          aria-required="true"
                          aria-invalid={!!erroValor}
                        />
                        {erroValor && <p role="alert" className="text-[13px] text-destructive">{erroValor}</p>}
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-[14px] font-medium">Vencimento *</Label>
                        <Input type="number" min="1" max="31" value={dia} onChange={e => setDia(e.target.value)} aria-required="true" />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-[14px] font-medium">Mês inicial</Label>
                        <Select value={mesIni} onValueChange={setMesIni}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {MESES_PT.map((n, i) => <SelectItem key={n} value={String(i + 1)}>{n}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-[14px] font-medium">Mês final</Label>
                        <Select value={mesFim} onValueChange={setMesFim}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {MESES_PT.map((n, i) => <SelectItem key={n} value={String(i + 1)}>{n}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="flex items-end gap-2">
                        <Button onClick={handleSalvar} disabled={saving}>{saving ? 'Salvando...' : 'Salvar'}</Button>
                        {plano && <Button variant="outline" onClick={() => setEditando(false)}>Voltar</Button>}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {plano && plano.mensalidades.length > 0 && (
                <div className="overflow-x-auto rounded-lg border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Competência</TableHead>
                        <TableHead>Vencimento</TableHead>
                        <TableHead className="text-right">Valor</TableHead>
                        <TableHead>Situação</TableHead>
                        <TableHead>Asaas</TableHead>
                        <TableHead className="text-right">Ação</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {plano.mensalidades.map(m => {
                        const derivada = derivarSituacaoMensalidade(m.situacao, m.vencimento, hoje)
                        const grupo = m.cobranca_antecipada_id
                          ? plano.cobrancasAntecipadas.find(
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
                          <TableRow key={m.id}>
                            <TableCell className="tabular-nums">{formatarCompetencia(m.competencia)}</TableCell>
                            <TableCell className="tabular-nums font-mono">{dataBR(m.vencimento)}</TableCell>
                            <TableCell className="text-right tabular-nums">
                              <div className="flex flex-col items-end gap-0.5">
                                <span>{formatarMoeda(m.valor)}</span>
                                {m.desconto && m.desconto.desconto_valor > 0 && (
                                  <span className="text-[12px] font-normal text-muted-foreground">
                                    De {formatarMoeda(m.desconto.valor_original)} · desconto {formatarMoeda(m.desconto.desconto_valor)}
                                  </span>
                                )}
                              </div>
                            </TableCell>
                            <TableCell>
                              {grupoAtivo ? (
                                <CobrancaAntecipadaBadge />
                              ) : (
                                <MensalidadeBadge situacao={derivada} />
                              )}
                            </TableCell>
                            <TableCell>
                              {grupoAtivo ? (
                                <span className="text-[12px] text-muted-foreground">
                                  Vinculada à cobrança antecipada
                                </span>
                              ) : (
                                <div className="flex flex-col items-start gap-1">
                                  <SincronizacaoAsaasBadge sincronizacao={m.sincronizacao} />
                                  {m.sincronizacao.erro && (
                                    <span className="text-[12px] text-destructive">{m.sincronizacao.erro}</span>
                                  )}
                                </div>
                              )}
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-wrap items-center justify-end gap-1.5">
                                {linkFatura && (
                                  <>
                                    <Button asChild size="sm" variant="outline" className="h-8">
                                      <a href={linkFatura} target="_blank" rel="noopener noreferrer">
                                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                        Abrir fatura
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
                                      <Copy className="h-4 w-4" aria-hidden="true" />
                                    </Button>
                                  </>
                                )}
                                {!grupoAtivo && m.situacao === 'pendente' && m.sincronizacao.estado === 'nao_enviada' && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-8"
                                    disabled={enviandoId === m.id}
                                    onClick={() => void handleEnviar(m.id)}
                                  >
                                    {enviandoId === m.id
                                      ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                      : <Send className="h-3.5 w-3.5" aria-hidden="true" />}
                                    Enviar ao Asaas
                                  </Button>
                                )}
                                {!grupoAtivo && (m.sincronizacao.estado === 'erro_sincronizacao' || m.sincronizacao.acao_pendente) && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-8"
                                    disabled={reprocessandoId === m.id}
                                    onClick={() => void handleReprocessar(m.id)}
                                  >
                                    {reprocessandoId === m.id
                                      ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                      : <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                                    Reprocessar
                                  </Button>
                                )}
                                {m.situacao === 'pendente' ? (
                                  <Button size="sm" variant="outline" className="h-8" onClick={() => handleBaixar(m.id)}>Baixar</Button>
                                ) : (
                                  <span className="text-[13px] text-muted-foreground">
                                    {m.pago_em ? `${dataBR(m.pago_em)}${m.forma_baixa ? ` · ${m.forma_baixa}` : ''}` : '—'}
                                  </span>
                                )}
                              </div>
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </>
          )}
        </div>
        <div className="shrink-0 border-t border-border px-6 py-3 flex justify-end gap-2 bg-muted/30">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Fechar</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
