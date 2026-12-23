'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/components/providers/auth-provider'
import { usePermissoes } from '@/hooks/use-permissoes'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { PageContainer } from '@/components/layout/page-container'
import { PageHeader } from '@/components/layout/page-header'
import { PageSection } from '@/components/layout/page-section'
import { FilterBar, FilterField } from '@/components/layout/filter-bar'
import { EmptyState } from '@/components/ui/empty-state'
import { Pagination } from '@/components/ui/pagination'
import { MensalidadeBadge, SincronizacaoAsaasBadge } from '@/components/faturamento/situacao-badge'
import { GeracaoWizard } from '@/components/faturamento/geracao-wizard'
import { ConfirmDialog } from '@/components/feedback/confirm-dialog'
import { Loader2, Receipt, ShieldAlert, Wallet, CheckCircle2, Send, Copy, ExternalLink, RefreshCw, AlertTriangle } from 'lucide-react'
import {
  listarCobrancas,
  baixarMensalidades,
  isentarMensalidades,
  cancelarMensalidades,
  type CobrancaItem,
} from '@/lib/actions/faturamento'
import {
  enviarMensalidadesAsaas,
  reprocessarSincronizacaoAsaas,
} from '@/lib/actions/faturamento-asaas'
import { dispararProcessamentoFilaAsaas } from '@/lib/asaas-fila-client'
import { getTurmasAtivas } from '@/lib/actions/matriculas'
import { getAnosLetivosAtivos } from '@/lib/actions/quadro-aulas'
import { useListagem } from '@/hooks/use-listagem'
import { useTabActive, useTabSearchParams } from '@/lib/tab-params'
import { formatarMoeda, formatarCompetencia } from '@/lib/faturamento-calculo'
import type {
  FiltroAsaasSituacao,
  FiltroTipoCobranca,
  ResultadoEnvioAsaas,
} from '@/lib/faturamento-tipos'
import { toast } from 'sonner'

const SITUACOES = [
  { value: 'todas', label: 'Todas' },
  { value: 'pagas', label: 'Pagas' },
  { value: 'em_aberto', label: 'Em aberto' },
  { value: 'vencidas', label: 'Vencidas' },
  { value: 'a_vencer', label: 'A vencer' },
  { value: 'canceladas', label: 'Canceladas' },
  { value: 'isentas', label: 'Isentas' },
] as const

const TIPOS_COBRANCA: { value: FiltroTipoCobranca; label: string }[] = [
  { value: 'todas', label: 'Todas' },
  { value: 'curricular', label: 'Curricular' },
  { value: 'aee_complementar', label: 'AEE e Complementares' },
]

function dataBR(iso: string) {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

export default function CobrancasClient() {
  const { user, schoolId, isSuperAdmin, allSchools, loading: authLoading, pessoaId } = useAuth()
  const { pode } = usePermissoes(schoolId)
  const router = useRouter()
  const searchParams = useTabSearchParams()
  const situacaoParam = searchParams.get('situacao')
  const tipoParam = searchParams.get('tipo')
  const asaasSituacaoParam = searchParams.get('asaasSituacao')
  const escolaParam = searchParams.get('escola')
  const anoParam = searchParams.get('ano')
  const situacaoInicial = SITUACOES.some((s) => s.value === situacaoParam)
    ? (situacaoParam as string)
    : 'todas'
  const tipoInicial = TIPOS_COBRANCA.some((t) => t.value === tipoParam)
    ? (tipoParam as FiltroTipoCobranca)
    : 'todas'
  const asaasSituacaoInicial: FiltroAsaasSituacao =
    asaasSituacaoParam === 'estorno_chargeback' ? 'estorno_chargeback' : 'todos'
  const [selectedSchoolId, setSelectedSchoolId] = useState<string | null>(null)
  const [anos, setAnos] = useState<any[]>([])
  const [anoId, setAnoId] = useState('')
  const [turmas, setTurmas] = useState<any[]>([])
  const [turmaId, setTurmaId] = useState('__all__')
  const [busca, setBusca] = useState('')
  const [situacao, setSituacao] = useState<string>(situacaoInicial)
  const [tipo, setTipo] = useState<FiltroTipoCobranca>(tipoInicial)
  const [asaasSituacao, setAsaasSituacao] = useState<FiltroAsaasSituacao>(asaasSituacaoInicial)
  const [itens, setItens] = useState<CobrancaItem[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [anosResolvidos, setAnosResolvidos] = useState(false)
  const [selecionados, setSelecionados] = useState<string[]>([])
  const [baixaOpen, setBaixaOpen] = useState(false)
  const [enviarOpen, setEnviarOpen] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [resultadoEnvio, setResultadoEnvio] = useState<ResultadoEnvioAsaas | null>(null)
  const [resultadoOpen, setResultadoOpen] = useState(false)
  const [reprocessandoId, setReprocessandoId] = useState<string | null>(null)
  const [pagoEm, setPagoEm] = useState('')
  const [forma, setForma] = useState('')
  const [obs, setObs] = useState('')
  const [motivoOpen, setMotivoOpen] = useState<'isentar' | 'cancelar' | null>(null)
  const [motivo, setMotivo] = useState('')
  const [wizardOpen, setWizardOpen] = useState(false)
  const escolaParamRef = useRef<string | null>(escolaParam)
  const anoParamRef = useRef<string | null>(anoParam)

  const effectiveSchoolId = selectedSchoolId || schoolId
  const podeVisualizar = pode.visualizar('faturamento.cobrancas')
  const podeEditar = pode.editar('faturamento.cobrancas')
  const podeGerar = pode.criar('faturamento.cobrancas')
  const podeDispararFila = podeVisualizar || pode.visualizar('faturamento.visao-geral')
  const tabActive = useTabActive()

  useEffect(() => { if (!authLoading && !user) router.push('/login') }, [user, authLoading, router])

  useEffect(() => {
    if (!isSuperAdmin || !escolaParamRef.current || allSchools.length === 0) return
    if (allSchools.some((s) => s.id === escolaParamRef.current)) {
      setSelectedSchoolId(escolaParamRef.current)
    }
    escolaParamRef.current = null
  }, [isSuperAdmin, allSchools])

  useEffect(() => {
    if (!effectiveSchoolId) { setAnosResolvidos(true); return }
    let cancelado = false
    setAnosResolvidos(false)
    getAnosLetivosAtivos(effectiveSchoolId).then(lista => {
      if (cancelado) return
      setAnos(lista)
      const ativo = lista.find((a: any) => a.status === 'ativo')
      const anoDaUrl =
        anoParamRef.current && lista.some((a) => a.id === anoParamRef.current)
          ? anoParamRef.current
          : null
      if (anoParamRef.current) anoParamRef.current = null
      setAnoId(anoDaUrl || ativo?.id || lista[0]?.id || '')
      setAnosResolvidos(true)
    }).catch(() => {
      if (!cancelado) setAnosResolvidos(true)
    })
    return () => {
      cancelado = true
    }
  }, [effectiveSchoolId])

  useEffect(() => {
    if (!effectiveSchoolId || !anoId) { setTurmas([]); return }
    getTurmasAtivas(effectiveSchoolId, anoId).then(setTurmas).catch(() => setTurmas([]))
  }, [effectiveSchoolId, anoId])

  const {
    dados: itensCarregados,
    hasLoadedOnce,
    refreshing,
    erro,
    recarregar,
  } = useListagem<CobrancaItem>({
    habilitado: Boolean(podeVisualizar && effectiveSchoolId && anoId && anosResolvidos),
    chave: `${effectiveSchoolId ?? ''}|${anoId}|${turmaId}|${busca}|${situacao}|${tipo}|${asaasSituacao}|${page}`,
    buscar: async () => {
      const r = await listarCobrancas(
        effectiveSchoolId,
        {
          anoLetivoId: anoId,
          turmaId: turmaId !== '__all__' ? turmaId : undefined,
          busca: busca.trim() || undefined,
          situacao: situacao as any,
          tipo,
          asaasSituacao,
          page,
        },
        pessoaId || null
      )
      setTotal(r.total)
      setSelecionados(prev => prev.filter(id => r.itens.some(i => i.id === id)))
      return r.itens
    },
  })

  useEffect(() => {
    setItens(itensCarregados)
  }, [itensCarregados])

  useEffect(() => {
    if (!tabActive || !effectiveSchoolId || !podeDispararFila) return
    let cancelado = false
    void dispararProcessamentoFilaAsaas(effectiveSchoolId).then((r) => {
      if (!cancelado && r && (r.processadas > 0 || r.enfileiradas > 0)) {
        void recarregar()
      }
    })
    return () => {
      cancelado = true
    }
  }, [tabActive, effectiveSchoolId, podeDispararFila, recarregar])

  useEffect(() => { setPage(1) }, [anoId, turmaId, busca, situacao, tipo, asaasSituacao])

  const toggleTodos = () => {
    const pendentes = itens.filter(i => i.situacao === 'pendente').map(i => i.id)
    setSelecionados(prev => (pendentes.every(id => prev.includes(id)) && pendentes.length > 0 ? [] : pendentes))
  }

  const handleBaixa = async () => {
    try {
      const r = await baixarMensalidades(selecionados, { pagoEm, forma, observacao: obs || undefined }, pessoaId || null)
      const sufixoExterno = r.comCobrancaExterna > 0
        ? ` — cancelamento de ${r.comCobrancaExterna} fatura(s) no Asaas em processamento`
        : ''
      toast.success(`${r.baixadas} mensalidade(s) baixada(s)${r.ignoradas.length > 0 ? ` — ${r.ignoradas.length} ignorada(s) (já não pendentes)` : ''}${sufixoExterno}`)
      setBaixaOpen(false)
      setSelecionados([])
      setPagoEm('')
      setForma('')
      setObs('')
      void recarregar()
    } catch (e: any) { toast.error(e.message || 'Erro ao registrar pagamento') }
  }

  const handleMotivo = async () => {
    try {
      if (motivoOpen === 'isentar') {
        const r = await isentarMensalidades(selecionados, motivo, pessoaId || null)
        toast.success(`${r.alteradas} mensalidade(s) isenta(s)`)
      } else {
        const r = await cancelarMensalidades(selecionados, motivo, pessoaId || null)
        toast.success(`${r.alteradas} mensalidade(s) cancelada(s)`)
      }
      setMotivoOpen(null)
      setMotivo('')
      setSelecionados([])
      void recarregar()
    } catch (e: any) { toast.error(e.message || 'Erro na operação') }
  }

  const copiarLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url)
      toast.success('Link da fatura copiado')
    } catch {
      toast.error('Não foi possível copiar o link')
    }
  }

  const handleEnviar = async () => {
    if (selecionados.length === 0) return
    setEnviando(true)
    try {
      const r = await enviarMensalidadesAsaas(selecionados, pessoaId || null)
      setResultadoEnvio(r)
      setEnviarOpen(false)
      setResultadoOpen(true)
      const idsComProblema = new Set([
        ...r.ignoradas.map((i) => i.id),
        ...r.falhas.map((f) => f.id),
      ])
      setSelecionados((prev) => prev.filter((id) => idsComProblema.has(id)))
      if (r.enviadas > 0) {
        toast.success(`${r.enviadas} mensalidade(s) enviada(s) ao Asaas`)
      } else if (r.falhas.length > 0) {
        toast.error('Nenhuma mensalidade enviada — verifique as falhas')
      }
      void recarregar()
    } catch (e: any) {
      toast.error(e?.message || 'Erro ao enviar ao Asaas')
    } finally {
      setEnviando(false)
    }
  }

  const handleReprocessar = async (mensalidadeId: string) => {
    setReprocessandoId(mensalidadeId)
    try {
      const r = await reprocessarSincronizacaoAsaas({ mensalidadeId }, pessoaId || null)
      if (r.ok) {
        toast.success('Sincronização reprocessada com sucesso')
        void recarregar()
      } else {
        toast.error(r.motivo || 'Não foi possível reprocessar a sincronização')
      }
    } catch (e: any) {
      toast.error(e?.message || 'Erro ao reprocessar sincronização')
    } finally {
      setReprocessandoId(null)
    }
  }

  if (authLoading) {
    return <PageContainer><div className="flex items-center justify-center py-16"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" /></div></PageContainer>
  }

  if (!pode.visualizar('faturamento.cobrancas')) {
    return <PageContainer><Card><EmptyState icon={ShieldAlert} title="Sem permissão" description="Você não tem acesso às Cobranças." /></Card></PageContainer>
  }

  const totalPages = Math.max(1, Math.ceil(total / 10))

  return (
    <PageContainer>
      <PageHeader
        icon={Receipt}
        title="Cobranças"
        description="Acompanhe as mensalidades geradas e registre pagamentos."
      />

      <PageSection variant="compact" title="Filtros" className="mb-6">
        <FilterBar searchValue={busca} onSearchChange={setBusca} searchDebounceMs={450} searchPlaceholder="Buscar por aluno ou responsável..." searchLabel="Buscar">
          {isSuperAdmin && (
            <FilterField label="Unidade Escolar">
              <Select value={selectedSchoolId || schoolId || ''} onValueChange={setSelectedSchoolId}>
                <SelectTrigger className="w-[200px]"><SelectValue placeholder="Escola" /></SelectTrigger>
                <SelectContent>
                  {allSchools.map(s => <SelectItem key={s.id} value={s.id}>{s.nome_escola}</SelectItem>)}
                </SelectContent>
              </Select>
            </FilterField>
          )}
          <FilterField label="Ano Letivo">
            <Select value={anoId} onValueChange={setAnoId}>
              <SelectTrigger className="w-[160px]"><SelectValue placeholder="Ano" /></SelectTrigger>
              <SelectContent>
                {anos.map(a => <SelectItem key={a.id} value={a.id}>{a.descricao || a.ano}</SelectItem>)}
              </SelectContent>
            </Select>
          </FilterField>
          <FilterField label="Turma">
            <Select value={turmaId} onValueChange={setTurmaId}>
              <SelectTrigger className="w-[180px]"><SelectValue placeholder="Turma" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">Todas as turmas</SelectItem>
                {turmas.map(t => <SelectItem key={t.id} value={t.id}>{t.nome}</SelectItem>)}
              </SelectContent>
            </Select>
          </FilterField>
          <FilterField label="Situação">
            <Select value={situacao} onValueChange={setSituacao}>
              <SelectTrigger className="w-[150px]"><SelectValue placeholder="Situação" /></SelectTrigger>
              <SelectContent>
                {SITUACOES.map(s => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </FilterField>
          <FilterField label="Tipo de cobrança">
            <Select value={tipo} onValueChange={(valor) => setTipo(valor as FiltroTipoCobranca)}>
              <SelectTrigger className="w-[190px]"><SelectValue placeholder="Tipo de cobrança" /></SelectTrigger>
              <SelectContent>
                {TIPOS_COBRANCA.map(t => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </FilterField>
          <FilterField label="Sincronização">
            <Select value={asaasSituacao} onValueChange={(valor) => setAsaasSituacao(valor as FiltroAsaasSituacao)}>
              <SelectTrigger className="w-[190px]"><SelectValue placeholder="Sincronização" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                <SelectItem value="estorno_chargeback">Estorno/Chargeback</SelectItem>
              </SelectContent>
            </Select>
          </FilterField>
        </FilterBar>
      </PageSection>

      <PageSection
        variant="flush"
        title={`${total} cobrança(s)`}
        actions={
          <div className="flex gap-2">
            {refreshing && (
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-label="Atualizando" />
            )}
            {podeGerar && (
              <Button size="sm" variant="outline" disabled={selecionados.length === 0} onClick={() => setEnviarOpen(true)}>
                <Send className="h-4 w-4" />Enviar ao Asaas{selecionados.length > 0 ? ` (${selecionados.length})` : ''}
              </Button>
            )}
            {podeEditar && (
              <>
                <Button size="sm" disabled={selecionados.length === 0} onClick={() => setBaixaOpen(true)}><CheckCircle2 className="h-4 w-4" />Registrar pagamento{selecionados.length > 0 ? ` (${selecionados.length})` : ''}</Button>
                <Button size="sm" variant="outline" disabled={selecionados.length === 0} onClick={() => setMotivoOpen('isentar')}>Isentar</Button>
                <Button size="sm" variant="outline" disabled={selecionados.length === 0} onClick={() => setMotivoOpen('cancelar')}>Cancelar</Button>
              </>
            )}
            {podeGerar && <Button size="sm" variant="outline" onClick={() => setWizardOpen(true)}><Wallet className="h-4 w-4" />Gerar planos</Button>}
          </div>
        }
      >
        {!hasLoadedOnce ? (
          <Card><div className="p-6 space-y-3"><div className="h-10 bg-muted rounded-lg animate-pulse" /></div></Card>
        ) : erro && itens.length === 0 ? (
          <Card><EmptyState icon={Receipt} title="Não foi possível carregar as cobranças" description={erro} action={<Button onClick={() => void recarregar()}>Tentar novamente</Button>} /></Card>
        ) : itens.length === 0 ? (
          <Card><EmptyState icon={Receipt} title="Nenhuma cobrança" description="Ajuste os filtros ou gere os planos do ano letivo." /></Card>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="sticky left-0 bg-muted z-10 w-10">
                    {podeEditar && <Checkbox className="size-5 border-foreground/40" checked={itens.some(i => i.situacao === 'pendente') && itens.filter(i => i.situacao === 'pendente').every(i => selecionados.includes(i.id))} onCheckedChange={toggleTodos} aria-label="Selecionar pendentes" />}
                  </TableHead>
                  <TableHead className="sticky left-0 bg-muted z-10">Aluno</TableHead>
                  <TableHead>Turma</TableHead>
                  <TableHead>Competência</TableHead>
                  <TableHead>Vencimento</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead>Situação</TableHead>
                  <TableHead>Asaas</TableHead>
                  <TableHead>Pagamento</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {itens.map(i => (
                  <TableRow key={i.id}>
                    <TableCell className="sticky left-0 bg-background z-10">
                      {podeEditar && i.situacao === 'pendente' && (
                        <Checkbox
                          className="size-5 border-foreground/40"
                          checked={selecionados.includes(i.id)}
                          onCheckedChange={v => setSelecionados(prev => v ? [...prev, i.id] : prev.filter(x => x !== i.id))}
                          aria-label={`Selecionar ${i.aluno_nome} ${i.competencia}`}
                        />
                      )}
                    </TableCell>
                    <TableCell className="sticky left-0 bg-background z-10 font-medium text-foreground">{i.aluno_nome}</TableCell>
                    <TableCell className="text-muted-foreground">{i.turma_nome}</TableCell>
                    <TableCell className="tabular-nums">{formatarCompetencia(i.competencia)}</TableCell>
                    <TableCell className="tabular-nums font-mono">{dataBR(i.vencimento)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatarMoeda(i.valor)}</TableCell>
                    <TableCell>
                      <MensalidadeBadge situacao={i.derivada} />
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col items-start gap-1">
                        <SincronizacaoAsaasBadge sincronizacao={i.sincronizacao} />
                        {i.sincronizacao.erro && (
                          <span className="text-[12px] text-destructive">{i.sincronizacao.erro}</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-[13px]">
                      {i.pago_em
                        ? `${dataBR(i.pago_em)}${i.forma_baixa ? ` · ${i.forma_baixa}` : ''}`
                        : i.responsavel_nome
                          ? `Resp.: ${i.responsavel_nome}`
                          : '—'}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {i.sincronizacao.invoice_url && (
                          <>
                            <Button asChild size="sm" variant="outline" className="h-8">
                              <a href={i.sincronizacao.invoice_url} target="_blank" rel="noopener noreferrer">
                                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                Abrir fatura
                              </a>
                            </Button>
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="ghost"
                              onClick={() => void copiarLink(i.sincronizacao.invoice_url!)}
                              aria-label="Copiar link da fatura"
                              title="Copiar link da fatura"
                            >
                              <Copy className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          </>
                        )}
                        {podeGerar && i.situacao === 'pendente' && i.sincronizacao.estado === 'nao_enviada' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8"
                            disabled={enviando}
                            onClick={() => {
                              setSelecionados([i.id])
                              setEnviarOpen(true)
                            }}
                          >
                            <Send className="h-3.5 w-3.5" aria-hidden="true" />
                            Enviar
                          </Button>
                        )}
                        {podeEditar && (i.sincronizacao.estado === 'erro_sincronizacao' || i.sincronizacao.acao_pendente) && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8"
                            disabled={reprocessandoId === i.id}
                            onClick={() => void handleReprocessar(i.id)}
                          >
                            {reprocessandoId === i.id
                              ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                              : <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
                            Reprocessar
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <div className="p-4">
              <Pagination currentPage={page} totalPages={totalPages} totalItems={total} itemsPerPage={10} onPageChange={setPage} />
            </div>
          </div>
        )}
      </PageSection>

      <Dialog open={baixaOpen} onOpenChange={setBaixaOpen}>
        <DialogContent className="p-0 gap-0 flex flex-col max-h-[90vh] max-w-lg">
          <DialogHeader className="shrink-0 border-b border-border px-6 py-4">
            <DialogTitle className="font-heading text-[20px] font-semibold">Registrar pagamento ({selecionados.length})</DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-[14px] font-medium">Data do pagamento *</Label>
                <Input type="date" value={pagoEm} onChange={e => setPagoEm(e.target.value)} aria-required="true" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-[14px] font-medium">Forma de pagamento *</Label>
                <Input value={forma} onChange={e => setForma(e.target.value)} placeholder="Ex.: Pix, dinheiro, boleto" aria-required="true" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-[14px] font-medium">Observação</Label>
              <Input value={obs} onChange={e => setObs(e.target.value)} placeholder="Opcional" />
            </div>
          </div>
          <div className="shrink-0 border-t border-border px-6 py-3 flex justify-end gap-2 bg-muted/30">
            <Button variant="outline" onClick={() => setBaixaOpen(false)}>Cancelar</Button>
            <Button onClick={handleBaixa}>Confirmar baixa</Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={motivoOpen !== null} onOpenChange={o => { if (!o) { setMotivoOpen(null); setMotivo('') } }}>
        <DialogContent className="p-0 gap-0 flex flex-col max-h-[90vh] max-w-lg">
          <DialogHeader className="shrink-0 border-b border-border px-6 py-4">
            <DialogTitle className="font-heading text-[20px] font-semibold">
              {motivoOpen === 'isentar' ? `Isentar ${selecionados.length} mensalidade(s)?` : `Cancelar ${selecionados.length} mensalidade(s)?`}
            </DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
            <p className="text-[13px] text-muted-foreground">Somente mensalidades pendentes serão afetadas.</p>
            <div className="space-y-1.5">
              <Label className="text-[14px] font-medium">Motivo *</Label>
              <Input value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Motivo (obrigatório)" aria-required="true" />
            </div>
          </div>
          <div className="shrink-0 border-t border-border px-6 py-3 flex justify-end gap-2 bg-muted/30">
            <Button variant="outline" onClick={() => { setMotivoOpen(null); setMotivo('') }}>Voltar</Button>
            <Button onClick={handleMotivo}>{motivoOpen === 'isentar' ? 'Isentar' : 'Cancelar'}</Button>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={enviarOpen}
        onOpenChange={setEnviarOpen}
        title={`Enviar ${selecionados.length} mensalidade(s) ao Asaas?`}
        description="Serão criadas (ou reaproveitadas) cobranças no Asaas para as mensalidades pendentes selecionadas. O cliente do responsável financeiro é único e reaproveitado entre alunos/planos. As mensalidades continuam pendentes localmente até a confirmação do pagamento pelo Asaas."
        confirmLabel={enviando ? 'Enviando...' : 'Enviar ao Asaas'}
        loading={enviando}
        onConfirm={() => void handleEnviar()}
      />

      <Dialog open={resultadoOpen} onOpenChange={setResultadoOpen}>
        <DialogContent className="p-0 gap-0 flex flex-col max-h-[90vh] max-w-2xl">
          <DialogHeader className="shrink-0 border-b border-border px-6 py-4">
            <DialogTitle className="font-heading text-[20px] font-semibold">Resultado do envio ao Asaas</DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
            {resultadoEnvio && (
              <>
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-lg border border-border p-3">
                    <p className="text-[13px] text-muted-foreground">Enviadas</p>
                    <p className="text-[24px] font-bold tabular-nums text-foreground">{resultadoEnvio.enviadas}</p>
                  </div>
                  <div className="rounded-lg border border-border p-3">
                    <p className="text-[13px] text-muted-foreground">Ignoradas</p>
                    <p className="text-[24px] font-bold tabular-nums text-foreground">{resultadoEnvio.ignoradas.length}</p>
                  </div>
                  <div className="rounded-lg border border-border p-3">
                    <p className="text-[13px] text-muted-foreground">Falhas</p>
                    <p className="text-[24px] font-bold tabular-nums text-foreground">{resultadoEnvio.falhas.length}</p>
                  </div>
                </div>

                {resultadoEnvio.falhas.length > 0 && (
                  <div className="space-y-2">
                    <p className="flex items-center gap-1.5 text-[14px] font-semibold text-destructive">
                      <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                      Falhas ({resultadoEnvio.falhas.length})
                    </p>
                    <ul className="space-y-2">
                      {resultadoEnvio.falhas.map((f) => (
                        <li key={f.id} className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-[13px]">
                          <p className="font-medium text-foreground">{f.nome}</p>
                          <p className="text-destructive">{f.motivo}</p>
                          {f.proximoPasso && <p className="text-muted-foreground">Próximo passo: {f.proximoPasso}</p>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {resultadoEnvio.ignoradas.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[14px] font-semibold text-foreground">Ignoradas ({resultadoEnvio.ignoradas.length})</p>
                    <ul className="space-y-2">
                      {resultadoEnvio.ignoradas.map((i) => (
                        <li key={i.id} className="rounded-md border border-border bg-muted/30 p-3 text-[13px]">
                          <p className="font-medium text-foreground">{i.nome}</p>
                          <p className="text-muted-foreground">{i.motivo}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </div>
          <div className="shrink-0 border-t border-border px-6 py-3 flex justify-end gap-2 bg-muted/30">
            <Button variant="outline" onClick={() => setResultadoOpen(false)}>Fechar</Button>
          </div>
        </DialogContent>
      </Dialog>

      {effectiveSchoolId && anoId && (
        <GeracaoWizard
          open={wizardOpen}
          onOpenChange={setWizardOpen}
          schoolId={effectiveSchoolId}
          anoLetivoId={anoId}
          pessoaId={pessoaId || null}
          onDone={() => void recarregar()}
        />
      )}
    </PageContainer>
  )
}
