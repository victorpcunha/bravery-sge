'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/components/providers/auth-provider'
import { usePermissoes } from '@/hooks/use-permissoes'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { PageContainer } from '@/components/layout/page-container'
import { PageHeader } from '@/components/layout/page-header'
import { PageSection } from '@/components/layout/page-section'
import { EmptyState } from '@/components/ui/empty-state'
import { StatCard } from '@/components/ui/stat-card'
import { LayoutDashboard, Loader2, ShieldAlert, ArrowRight, Wallet } from 'lucide-react'
import { getVisaoGeral, getVisaoGeralPagina } from '@/lib/actions/faturamento'
import { dispararProcessamentoFilaAsaas } from '@/lib/asaas-fila-client'
import { useTabActive, useTabActivePathname, useTabSearchParams } from '@/lib/tab-params'
import { formatarMoeda } from '@/lib/faturamento-calculo'
import { GeracaoWizard } from '@/components/faturamento/geracao-wizard'
import { AlunosSemResponsavelDialog } from '@/components/faturamento/alunos-sem-responsavel-dialog'
import { PendenciasSincronizacaoDialog } from '@/components/faturamento/pendencias-sincronizacao-dialog'
import { toast } from 'sonner'

const ROTULO_PENDENCIA: Record<string, string> = {
  sem_plano: 'matrícula(s) sem plano de cobrança',
  vencidas: 'mensalidade(s) vencida(s)',
  sem_responsavel: 'aluno(s) sem responsável financeiro',
  sync_asaas: 'pendência(s) de sincronização com o Asaas',
  estorno_chargeback: 'cobrança(s) estornada(s) ou com chargeback',
  config_incompleta: 'ano sem configuração padrão',
}

export default function VisaoGeralClient() {
  const { user, schoolId, isSuperAdmin, allSchools, loading: authLoading, pessoaId } = useAuth()
  const { pode } = usePermissoes(schoolId)
  const router = useRouter()
  const tabActive = useTabActive()
  const activePathname = useTabActivePathname()
  const searchParams = useTabSearchParams()
  const pendenciaParam = searchParams.get('pendencia')
  const escolaParam = searchParams.get('escola')
  const anoParam = searchParams.get('ano')
  const turmaParam = searchParams.get('turma')

  const [selectedSchoolId, setSelectedSchoolId] = useState<string | null>(null)
  const [anos, setAnos] = useState<any[]>([])
  const [anoId, setAnoId] = useState('')
  const [turmas, setTurmas] = useState<any[]>([])
  const [turmaId, setTurmaId] = useState('__all__')
  const [dados, setDados] = useState<Awaited<ReturnType<typeof getVisaoGeral>> | null>(null)
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [wizardOpen, setWizardOpen] = useState(false)
  const [alunosDialogOpen, setAlunosDialogOpen] = useState(false)
  const [syncDialogOpen, setSyncDialogOpen] = useState(false)
  const seqRef = useRef(0)
  const primeiroAtivo = useRef(true)
  const saiuParaSubTelaRef = useRef(false)

  const effectiveSchoolId = selectedSchoolId || schoolId
  const podeGerar = pode.criar('faturamento.cobrancas')
  const podeEditarUsuarios = pode.editar('gestao-usuarios.usuarios')
  const podeDispararFila = pode.visualizar('faturamento.cobrancas') || pode.visualizar('faturamento.visao-geral')

  useEffect(() => { if (!authLoading && !user) router.push('/login') }, [user, authLoading, router])

  useEffect(() => {
    if (!isSuperAdmin || !escolaParam || allSchools.length === 0) return
    if (allSchools.some((s) => s.id === escolaParam)) setSelectedSchoolId(escolaParam)
  }, [isSuperAdmin, escolaParam, allSchools])

  const carregarPagina = useCallback(async (opcoes?: { anoLetivoId?: string | null; turmaId?: string | null }) => {
    if (!effectiveSchoolId) return
    if (!pessoaId) return
    const seq = ++seqRef.current
    setRefreshing(true)
    try {
      const resultado = await getVisaoGeralPagina(effectiveSchoolId, pessoaId, {
        anoLetivoId: opcoes?.anoLetivoId ?? null,
        turmaId: opcoes?.turmaId ?? null,
      })
      if (seq !== seqRef.current) return
      setAnos(resultado.anos)
      setAnoId(resultado.anoId)
      setTurmas(resultado.turmas)
      setTurmaId(resultado.turmaId)
      setDados(resultado.visao)
      setHasLoadedOnce(true)
    } catch (err) {
      if (seq !== seqRef.current) return
      toast.error(err instanceof Error ? err.message : 'Erro ao carregar visão geral')
    } finally {
      if (seq === seqRef.current) setRefreshing(false)
    }
  }, [effectiveSchoolId, pessoaId])

  // Carga agregada inicial (anos + turmas + visão geral em uma única Server Action).
  useEffect(() => {
    if (!effectiveSchoolId) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial agregada da página
    void carregarPagina({ anoLetivoId: anoParam, turmaId: turmaParam })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- URL params definem a carga inicial; selects usam handlers próprios
  }, [effectiveSchoolId, pessoaId])

  const handleAnoChange = (novoAno: string) => {
    setAnoId(novoAno)
    setTurmaId('__all__')
    void carregarPagina({ anoLetivoId: novoAno, turmaId: null })
  }

  const handleTurmaChange = (novaTurma: string) => {
    setTurmaId(novaTurma)
    void carregarPagina({
      anoLetivoId: anoId,
      turmaId: novaTurma === '__all__' ? null : novaTurma,
    })
  }

  useEffect(() => {
    if (pendenciaParam === 'sem-responsavel') {
      setSyncDialogOpen(false)
      setAlunosDialogOpen(true)
    } else if (pendenciaParam === 'sync-asaas') {
      setAlunosDialogOpen(false)
      setSyncDialogOpen(true)
    } else {
      setAlunosDialogOpen(false)
      setSyncDialogOpen(false)
    }
  }, [pendenciaParam])

  const load = useCallback(async () => {
    if (!effectiveSchoolId || !anoId) return
    const seq = ++seqRef.current
    setRefreshing(true)
    try {
      const resultado = await getVisaoGeral(effectiveSchoolId, {
        anoLetivoId: anoId,
        turmaId: turmaId !== '__all__' ? turmaId : undefined,
      })
      if (seq !== seqRef.current) return
      setDados(resultado)
      setHasLoadedOnce(true)
    } catch {
      if (seq === seqRef.current) toast.error('Erro ao carregar visão geral')
    } finally {
      if (seq === seqRef.current) {
        setRefreshing(false)
      }
    }
  }, [effectiveSchoolId, anoId, turmaId])

  useEffect(() => {
    if (!tabActive) {
      if (activePathname) saiuParaSubTelaRef.current = true
      primeiroAtivo.current = false
      return
    }
    if (primeiroAtivo.current) return
    if (!saiuParaSubTelaRef.current) return
    saiuParaSubTelaRef.current = false
    void load()
  }, [tabActive, activePathname, load])

  useEffect(() => {
    if (!tabActive || !effectiveSchoolId || !podeDispararFila) return
    let cancelado = false
    void dispararProcessamentoFilaAsaas(effectiveSchoolId).then((r) => {
      if (!cancelado && r && (r.processadas > 0 || r.enfileiradas > 0)) {
        void load()
      }
    })
    return () => {
      cancelado = true
    }
  }, [tabActive, effectiveSchoolId, podeDispararFila, load])

  const abrirAlunosSemResponsavel = () => {
    setAlunosDialogOpen(true)
  }

  const abrirPendenciasSincronizacao = () => {
    setSyncDialogOpen(true)
  }

  if (authLoading) {
    return <PageContainer><div className="flex items-center justify-center py-16"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" /></div></PageContainer>
  }

  if (!pode.visualizar('faturamento.visao-geral')) {
    return <PageContainer><Card><EmptyState icon={ShieldAlert} title="Sem permissão" description="Você não tem acesso à Visão Geral do Faturamento." /></Card></PageContainer>
  }

  return (
    <PageContainer maxWidth="dashboard">
      <PageHeader
        icon={LayoutDashboard}
        title="Faturamento"
        description="Previsto, recebido, em aberto e vencido — e o que exige atenção."
        actions={
          <div className="flex items-center gap-2">
            {refreshing && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-label="Atualizando" />}
            {podeGerar && effectiveSchoolId && anoId && (
              <Button onClick={() => setWizardOpen(true)}><Wallet className="h-4 w-4" />Gerar planos</Button>
            )}
          </div>
        }
      />

      <PageSection variant="compact" title="Contexto" className="mb-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {isSuperAdmin && (
            <div className="space-y-1.5">
              <Label className="text-[14px] font-medium">Unidade Escolar</Label>
              <Select value={selectedSchoolId || schoolId || ''} onValueChange={setSelectedSchoolId}>
                <SelectTrigger><SelectValue placeholder="Selecione a escola" /></SelectTrigger>
                <SelectContent>
                  {allSchools.map(s => <SelectItem key={s.id} value={s.id}>{s.nome_escola}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="space-y-1.5">
            <Label className="text-[14px] font-medium">Ano Letivo</Label>
            <Select value={anoId} onValueChange={handleAnoChange}>
              <SelectTrigger><SelectValue placeholder="Selecione o ano" /></SelectTrigger>
              <SelectContent>
                {anos.map(a => <SelectItem key={a.id} value={a.id}>{a.descricao || a.ano}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-[14px] font-medium">Turma</Label>
            <Select value={turmaId} onValueChange={handleTurmaChange}>
              <SelectTrigger><SelectValue placeholder="Todas" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">Todas</SelectItem>
                {turmas.map(t => <SelectItem key={t.id} value={t.id}>{t.nome}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
      </PageSection>

      {!hasLoadedOnce ? (
        <Card><div className="p-6 space-y-3"><div className="h-10 bg-muted rounded-lg animate-pulse" /></div></Card>
      ) : dados ? (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <StatCard icon={Wallet} label="Previsto" value={formatarMoeda(dados.previsto)} />
            <StatCard icon={Wallet} label="Recebido" value={formatarMoeda(dados.recebido)} variant="success" />
            <StatCard icon={Wallet} label="Em aberto" value={formatarMoeda(dados.emAberto)} variant="warning" />
            <StatCard icon={Wallet} label="Vencido" value={formatarMoeda(dados.vencido)} variant="destructive" />
          </div>

          <PageSection variant="default" title={`Pendências (${dados.pendencias.length})`}>
            {dados.pendencias.length === 0 ? (
              <EmptyState icon={LayoutDashboard} title="Nada pendente" description="Nenhuma pendência financeira no contexto selecionado." />
            ) : (
              <ul className="space-y-2">
                {dados.pendencias.map(p => (
                  <li key={p.tipo} className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-3">
                    <p className="flex-1 min-w-[200px] text-[15px]">
                      <strong className="tabular-nums">{p.tipo === 'config_incompleta' ? '' : `${p.quantidade} `}</strong>
                      {ROTULO_PENDENCIA[p.tipo] || p.tipo}
                    </p>
                    {p.tipo === 'sem_responsavel' ? (
                      <Button variant="outline" size="sm" onClick={abrirAlunosSemResponsavel}>
                        {p.acao}<ArrowRight className="h-4 w-4" />
                      </Button>
                    ) : p.tipo === 'sync_asaas' ? (
                      <Button variant="outline" size="sm" onClick={abrirPendenciasSincronizacao}>
                        {p.acao}<ArrowRight className="h-4 w-4" />
                      </Button>
                    ) : p.tipo === 'sem_plano' ? (
                      <Button variant="outline" size="sm" onClick={() => setWizardOpen(true)}>
                        {p.acao}<ArrowRight className="h-4 w-4" />
                      </Button>
                    ) : (
                      <Button variant="outline" size="sm" asChild>
                        <Link href={p.href}>{p.acao}<ArrowRight className="h-4 w-4" /></Link>
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </PageSection>
        </>
      ) : null}

      {effectiveSchoolId && anoId && (
        <GeracaoWizard
          open={wizardOpen}
          onOpenChange={setWizardOpen}
          schoolId={effectiveSchoolId}
          anoLetivoId={anoId}
          pessoaId={pessoaId || null}
          onDone={load}
        />
      )}

      {effectiveSchoolId && anoId && (
        <AlunosSemResponsavelDialog
          open={alunosDialogOpen}
          onOpenChange={(open) => {
            setAlunosDialogOpen(open)
            if (!open) void load()
          }}
          schoolId={effectiveSchoolId}
          anoLetivoId={anoId}
          turmas={turmas}
          turmaInicial={turmaId !== '__all__' ? turmaId : null}
          escolaContexto={isSuperAdmin ? effectiveSchoolId : null}
          pessoaId={pessoaId || null}
          podeEditarUsuarios={podeEditarUsuarios}
        />
      )}

      {effectiveSchoolId && anoId && (
        <PendenciasSincronizacaoDialog
          open={syncDialogOpen}
          onOpenChange={(open) => {
            setSyncDialogOpen(open)
            if (!open) void load()
          }}
          schoolId={effectiveSchoolId}
          anoLetivoId={anoId}
          pessoaId={pessoaId || null}
          onReprocessado={() => { void load() }}
        />
      )}
    </PageContainer>
  )
}
