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
import {
  CobrancaAntecipadaBadge,
  MensalidadeBadge,
  SincronizacaoAsaasBadge,
} from '@/components/faturamento/situacao-badge'
import { GeracaoWizard } from '@/components/faturamento/geracao-wizard'
import { DescontoAntecipacaoDialog } from '@/components/faturamento/desconto-antecipacao-dialog'
import { CobrancaAntecipadaCard } from '@/components/faturamento/cobranca-antecipada-card'
import { ConfirmDialog } from '@/components/feedback/confirm-dialog'
import { Loader2, Receipt, ShieldAlert, Wallet, CheckCircle2, Send, Copy, ExternalLink, RefreshCw, AlertTriangle, Percent, CalendarClock } from 'lucide-react'
import {
  listarCobrancas,
  baixarMensalidades,
  isentarMensalidades,
  cancelarMensalidades,
  getFaturamentoCobrancasContexto,
  type CobrancaItem,
} from '@/lib/actions/faturamento'
import {
  enviarMensalidadesAsaas,
  reprocessarSincronizacaoAsaas,
} from '@/lib/actions/faturamento-asaas'
import {
  cancelarCobrancaAntecipada,
  removerDesconto,
  reprocessarCobrancaAntecipada,
} from '@/lib/actions/faturamento-descontos'
import { dispararProcessamentoFilaAsaas } from '@/lib/asaas-fila-client'
import { useListagem } from '@/hooks/use-listagem'
import { useTabActive, useTabSearchParams } from '@/lib/tab-params'
import { formatarMoeda, formatarCompetencia } from '@/lib/faturamento-calculo'
import type {
  CobrancaAntecipadaResumo,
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
  const [dialogo, setDialogo] = useState<{
    modo: 'desconto' | 'antecipacao'
    planoId: string
    mensalidadeIds: string[]
  } | null>(null)
  const [removerOpen, setRemoverOpen] = useState(false)
  const [removerAlvo, setRemoverAlvo] = useState<{ planoId: string; mensalidadeIds: string[] } | null>(null)
  const [removerMotivo, setRemoverMotivo] = useState('')
  const [removendo, setRemovendo] = useState(false)
  const [cancelarGrupoAlvo, setCancelarGrupoAlvo] = useState<CobrancaAntecipadaResumo | null>(null)
  const [cancelarGrupoMotivo, setCancelarGrupoMotivo] = useState('')
  const [cancelandoGrupo, setCancelandoGrupo] = useState(false)
  const [reprocessandoGrupoId, setReprocessandoGrupoId] = useState<string | null>(null)
  const escolaParamRef = useRef<string | null>(escolaParam)
  const anoParamRef = useRef<string | null>(anoParam)

  const effectiveSchoolId = selectedSchoolId || schoolId
  const podeVisualizar = pode.visualizar('faturamento.cobrancas')
  const podeEditar = pode.editar('faturamento.cobrancas')
  const podeGerar = pode.criar('faturamento.cobrancas')
  const podeDescontos = pode.editar('faturamento.descontos')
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
    if (!pessoaId) return
    let cancelado = false
    setAnosResolvidos(false)
    const anoDaUrl = anoParamRef.current
    anoParamRef.current = null
    getFaturamentoCobrancasContexto(effectiveSchoolId, pessoaId, { anoLetivoId: anoDaUrl })
      .then((ctx) => {
        if (cancelado) return
        setAnos(ctx.anos)
        setAnoId(ctx.anoId)
        setTurmas(ctx.turmas)
        setAnosResolvidos(true)
      })
      .catch(() => {
        if (!cancelado) setAnosResolvidos(true)
      })
    return () => {
      cancelado = true
    }
  }, [effectiveSchoolId, pessoaId])

  const handleAnoChange = (novoAno: string) => {
    setAnoId(novoAno)
    setTurmaId('__all__')
    if (!effectiveSchoolId || !pessoaId) return
    void getFaturamentoCobrancasContexto(effectiveSchoolId, pessoaId, { anoLetivoId: novoAno })
      .then((ctx) => {
        setAnos(ctx.anos)
        setAnoId(ctx.anoId)
        setTurmas(ctx.turmas)
      })
      .catch(() => {})
  }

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

  const abrirDialogoSelecao = (modo: 'desconto' | 'antecipacao') => {
    if (!effectiveSchoolId) return
    const escolhidos = itens.filter((i) => selecionados.includes(i.id))
    if (escolhidos.length === 0) {
      toast.error('Selecione ao menos uma mensalidade')
      return
    }
    const planos = [...new Set(escolhidos.map((i) => i.plano_id))]
    if (planos.length > 1) {
      toast.error('Selecione mensalidades de um mesmo plano de cobrança')
      return
    }
    setDialogo({ modo, planoId: planos[0], mensalidadeIds: escolhidos.map((i) => i.id) })
  }

  const abrirDialogoLinha = (modo: 'desconto' | 'antecipacao', item: CobrancaItem) => {
    setDialogo({ modo, planoId: item.plano_id, mensalidadeIds: [item.id] })
  }

  const abrirRemoverDesconto = (item: CobrancaItem) => {
    setRemoverAlvo({ planoId: item.plano_id, mensalidadeIds: [item.id] })
    setRemoverMotivo('')
    setRemoverOpen(true)
  }

  const handleRemoverDesconto = async () => {
    if (!effectiveSchoolId || !removerAlvo) return
    setRemovendo(true)
    try {
      const r = await removerDesconto({
        schoolId: effectiveSchoolId,
        planoId: removerAlvo.planoId,
        mensalidadeIds: removerAlvo.mensalidadeIds,
        motivo: removerMotivo,
        pessoaId: pessoaId || null,
      })
      if (r.falhas_sincronizacao.length > 0) {
        toast.warning(
          `Desconto removido, mas ${r.falhas_sincronizacao.length} fatura(s) não foram atualizadas no Asaas. Reprocesse em Cobranças.`
        )
      } else {
        toast.success(`${r.removidas} desconto(s) removido(s)`)
      }
      setRemoverOpen(false)
      setRemoverAlvo(null)
      setRemoverMotivo('')
      void recarregar()
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Erro ao remover desconto')
    } finally {
      setRemovendo(false)
    }
  }

  const handleCancelarGrupo = async () => {
    if (!cancelarGrupoAlvo) return
    setCancelandoGrupo(true)
    try {
      const r = await cancelarCobrancaAntecipada({
        id: cancelarGrupoAlvo.id,
        motivo: cancelarGrupoMotivo,
        pessoaId: pessoaId || null,
      })
      toast.success(
        `Cobrança antecipada cancelada — ${r.mensalidades_desvinculadas} mensalidade(s) voltaram à programação`
      )
      setCancelarGrupoAlvo(null)
      setCancelarGrupoMotivo('')
      void recarregar()
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Erro ao cancelar cobrança antecipada')
    } finally {
      setCancelandoGrupo(false)
    }
  }

  const handleReprocessarGrupo = async (id: string) => {
    setReprocessandoGrupoId(id)
    try {
      const r = await reprocessarCobrancaAntecipada({ id, pessoaId: pessoaId || null })
      if (r.ok) toast.success('Cobrança antecipada reprocessada com sucesso')
      else toast.error(r.motivo || 'Não foi possível reprocessar a cobrança antecipada')
      void recarregar()
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Erro ao reprocessar cobrança antecipada')
    } finally {
      setReprocessandoGrupoId(null)
    }
  }

  const gruposDaPagina = (() => {
    const mapa = new Map<string, { cobranca: CobrancaAntecipadaResumo; alunoNome: string }>()
    for (const item of itens) {
      const g = item.cobrancaAntecipada
      if (!g) continue
      if (!mapa.has(g.id)) mapa.set(g.id, { cobranca: g, alunoNome: item.aluno_nome })
    }
    return [...mapa.values()]
  })()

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
            <Select value={anoId} onValueChange={handleAnoChange}>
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
            {podeDescontos && (
              <>
                <Button size="sm" variant="outline" disabled={selecionados.length === 0} onClick={() => abrirDialogoSelecao('antecipacao')}>
                  <CalendarClock className="h-4 w-4" />Antecipar{selecionados.length > 0 ? ` (${selecionados.length})` : ''}
                </Button>
                <Button size="sm" variant="outline" disabled={selecionados.length === 0} onClick={() => abrirDialogoSelecao('desconto')}>
                  <Percent className="h-4 w-4" />Aplicar desconto{selecionados.length > 0 ? ` (${selecionados.length})` : ''}
                </Button>
              </>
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
        {gruposDaPagina.length > 0 && (
          <div className="space-y-2 border-b border-border p-4">
            <p className="text-[14px] font-semibold text-foreground">Cobranças antecipadas</p>
            <div className="grid gap-2">
              {gruposDaPagina.map(({ cobranca, alunoNome }) => (
                <CobrancaAntecipadaCard
                  key={cobranca.id}
                  cobranca={cobranca}
                  alunoNome={alunoNome}
                  podeEditar={podeDescontos}
                  reprocessando={reprocessandoGrupoId === cobranca.id}
                  onCopiar={(url) => void copiarLink(url)}
                  onCancelar={(c) => {
                    setCancelarGrupoAlvo(c)
                    setCancelarGrupoMotivo('')
                  }}
                  onReprocessar={(id) => void handleReprocessarGrupo(id)}
                />
              ))}
            </div>
          </div>
        )}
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
                {itens.map(i => {
                  const grupoAtivo =
                    Boolean(i.cobrancaAntecipada) &&
                    i.cobrancaAntecipada!.situacao !== 'paga' &&
                    i.cobrancaAntecipada!.situacao !== 'cancelada'
                  const linkExterno =
                    i.sincronizacao.invoice_url ||
                    (grupoAtivo ? i.cobrancaAntecipada?.invoice_url || null : null)
                  return (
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
                    <TableCell className="text-right tabular-nums">
                      <div className="flex flex-col items-end gap-0.5">
                        <span>{formatarMoeda(i.valor)}</span>
                        {i.desconto && i.desconto.desconto_valor > 0 && (
                          <span
                            className="text-[12px] font-normal text-muted-foreground"
                            title={i.desconto.motivo || undefined}
                          >
                            De {formatarMoeda(i.desconto.valor_original)} · desconto {formatarMoeda(i.desconto.desconto_valor)}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      {grupoAtivo ? <CobrancaAntecipadaBadge /> : <MensalidadeBadge situacao={i.derivada} />}
                    </TableCell>
                    <TableCell>
                      {grupoAtivo ? (
                        <span className="text-[12px] text-muted-foreground">
                          Vinculada à cobrança antecipada
                        </span>
                      ) : (
                        <div className="flex flex-col items-start gap-1">
                          <SincronizacaoAsaasBadge sincronizacao={i.sincronizacao} />
                          {i.sincronizacao.estado === 'programada' && i.sincronizacao.disponivel_em && (
                            <span className="text-[12px] text-muted-foreground">
                              Disponível a partir de {dataBR(i.sincronizacao.disponivel_em)}
                            </span>
                          )}
                          {i.sincronizacao.erro && (
                            <span className="text-[12px] text-destructive">{i.sincronizacao.erro}</span>
                          )}
                        </div>
                      )}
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
                        {linkExterno && (
                          <>
                            <Button asChild size="sm" variant="outline" className="h-8">
                              <a href={linkExterno} target="_blank" rel="noopener noreferrer">
                                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                Abrir fatura
                              </a>
                            </Button>
                            <Button
                              type="button"
                              size="icon-sm"
                              variant="ghost"
                              onClick={() => void copiarLink(linkExterno)}
                              aria-label="Copiar link da fatura"
                              title="Copiar link da fatura"
                            >
                              <Copy className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          </>
                        )}
                        {podeDescontos && i.situacao === 'pendente' && !grupoAtivo && i.sincronizacao.estado === 'programada' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8"
                            onClick={() => abrirDialogoLinha('antecipacao', i)}
                          >
                            <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                            Antecipar
                          </Button>
                        )}
                        {podeGerar && i.situacao === 'pendente' && !grupoAtivo && i.sincronizacao.estado === 'nao_enviada' && (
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
                        {podeDescontos && i.situacao === 'pendente' && !grupoAtivo && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8"
                            onClick={() => abrirDialogoLinha('desconto', i)}
                          >
                            <Percent className="h-3.5 w-3.5" aria-hidden="true" />
                            Desconto
                          </Button>
                        )}
                        {podeDescontos && i.situacao === 'pendente' && !grupoAtivo && i.desconto && i.desconto.desconto_valor > 0 && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-8"
                            onClick={() => abrirRemoverDesconto(i)}
                          >
                            Remover desconto
                          </Button>
                        )}
                        {podeEditar && !grupoAtivo && (i.sincronizacao.estado === 'erro_sincronizacao' || i.sincronizacao.acao_pendente) && (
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
                  )
                })}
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

      {dialogo && (
        <DescontoAntecipacaoDialog
          open={Boolean(dialogo)}
          onOpenChange={(aberto) => {
            if (!aberto) setDialogo(null)
          }}
          modo={dialogo.modo}
          planoId={dialogo.planoId}
          escolaId={effectiveSchoolId || null}
          mensalidadeIdsIniciais={dialogo.mensalidadeIds}
          pessoaId={pessoaId || null}
          onConcluido={() => {
            setSelecionados([])
            void recarregar()
          }}
        />
      )}

      <Dialog
        open={removerOpen}
        onOpenChange={(aberto) => {
          if (!aberto) {
            setRemoverOpen(false)
            setRemoverAlvo(null)
            setRemoverMotivo('')
          }
        }}
      >
        <DialogContent className="p-0 gap-0 flex flex-col max-h-[90vh] max-w-lg">
          <DialogHeader className="shrink-0 border-b border-border px-6 py-4">
            <DialogTitle className="font-heading text-[20px] font-semibold">Remover desconto</DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
            <p className="text-[14px] text-muted-foreground">
              O valor da mensalidade voltará ao original e a cobrança pendente no Asaas será atualizada.
            </p>
            <div className="space-y-1.5">
              <Label className="text-[14px] font-medium">Motivo da remoção *</Label>
              <Input
                value={removerMotivo}
                onChange={(e) => setRemoverMotivo(e.target.value)}
                placeholder="Ex.: Desconto negociado cancelado"
                aria-required="true"
              />
            </div>
          </div>
          <div className="shrink-0 border-t border-border px-6 py-3 flex justify-end gap-2 bg-muted/30">
            <Button
              variant="outline"
              onClick={() => {
                setRemoverOpen(false)
                setRemoverAlvo(null)
                setRemoverMotivo('')
              }}
            >
              Voltar
            </Button>
            <Button
              onClick={() => void handleRemoverDesconto()}
              disabled={removendo || removerMotivo.trim().length < 3}
            >
              {removendo && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Remover desconto
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(cancelarGrupoAlvo)}
        onOpenChange={(aberto) => {
          if (!aberto) {
            setCancelarGrupoAlvo(null)
            setCancelarGrupoMotivo('')
          }
        }}
      >
        <DialogContent className="p-0 gap-0 flex flex-col max-h-[90vh] max-w-lg">
          <DialogHeader className="shrink-0 border-b border-border px-6 py-4">
            <DialogTitle className="font-heading text-[20px] font-semibold">
              Cancelar cobrança antecipada?
            </DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
            <p className="text-[14px] text-muted-foreground">
              Se a fatura consolidada já foi enviada ao Asaas, ela será cancelada no provedor. As
              mensalidades voltam a ficar pendentes/programadas preservando os valores finais.
            </p>
            <div className="space-y-1.5">
              <Label className="text-[14px] font-medium">Motivo do cancelamento *</Label>
              <Input
                value={cancelarGrupoMotivo}
                onChange={(e) => setCancelarGrupoMotivo(e.target.value)}
                placeholder="Ex.: Responsável voltou ao pagamento mensal"
                aria-required="true"
              />
            </div>
          </div>
          <div className="shrink-0 border-t border-border px-6 py-3 flex justify-end gap-2 bg-muted/30">
            <Button
              variant="outline"
              onClick={() => {
                setCancelarGrupoAlvo(null)
                setCancelarGrupoMotivo('')
              }}
            >
              Voltar
            </Button>
            <Button
              variant="destructive"
              onClick={() => void handleCancelarGrupo()}
              disabled={cancelandoGrupo || cancelarGrupoMotivo.trim().length < 3}
            >
              {cancelandoGrupo && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Cancelar cobrança antecipada
            </Button>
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
