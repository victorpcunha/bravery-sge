'use client'

import { useState, useEffect } from 'react'
import { useAuth } from '@/components/providers/auth-provider'
import { usePermissoes } from '@/hooks/use-permissoes'
import {
  getTurmasDaPessoa,
  getPainelAlunoOverview,
  getDesempenhoPainel,
  getHistoricoPainelDados,
  type PessoaResumida,
  type TurmaResumida,
  type PainelAlunoOverview,
  type DesempenhoPainelDados,
  type HistoricoPainelDados,
} from '@/lib/actions/painel-pessoa'
import FiltroPessoa from '@/components/painel-pessoa/filtro-pessoa'
import CardIdentificacao from '@/components/painel-pessoa/card-identificacao'
import CardSaude from '@/components/painel-pessoa/card-saude'
import CardKpis from '@/components/painel-pessoa/card-kpis'
import CardDesempenhoDisciplina from '@/components/painel-pessoa/card-desempenho-disciplina'
import CardEvolucao from '@/components/painel-pessoa/card-evolucao'
import CardParecerDescritivo from '@/components/painel-pessoa/card-parecer-descritivo'
import CardAvaliacaoIndicadores from '@/components/painel-pessoa/card-avaliacao-indicadores'
import CardQuadroAulas from '@/components/painel-pessoa/card-quadro-aulas'
import CardHistorico from '@/components/painel-pessoa/card-historico'
import CardOcorrencias from '@/components/painel-pessoa/card-ocorrencias'
import CardFinanceiroResumo from '@/components/painel-pessoa/card-financeiro-resumo'
import AbaFinanceiro from '@/components/painel-pessoa/aba-financeiro'
import ModalHistoricoManual from '@/components/painel-pessoa/modal-historico-manual'
import { PainelTabs, isPainelTabValue, type PainelTabValue } from '@/components/painel-pessoa/painel-tabs'
import { PageContainer } from '@/components/layout/page-container'
import { PageHeader } from '@/components/layout/page-header'
import { PageSection } from '@/components/layout/page-section'
import { EmptyState } from '@/components/ui/empty-state'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { User, Loader2, Plus, Wallet, AlertCircle } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useTabSearchParams } from '@/lib/tab-params'
import { toast } from 'sonner'

export default function PainelAlunoPage() {
  const router = useRouter()
  const searchParams = useTabSearchParams()
  const tabInicialParam = searchParams.get('tab')
  const abaInicial: PainelTabValue = isPainelTabValue(tabInicialParam) ? tabInicialParam : 'visao-geral'
  const { user, loading: authLoading, schoolId, isSuperAdmin, allSchools } = useAuth()
  const [activeTab, setActiveTab] = useState<PainelTabValue>(abaInicial)
  const [visitedTabs, setVisitedTabs] = useState<Set<PainelTabValue>>(() => new Set([abaInicial]))
  const [focarOcorrencias, setFocarOcorrencias] = useState(false)
  const [pessoaSelecionada, setPessoaSelecionada] = useState<PessoaResumida | null>(null)
  const [turmas, setTurmas] = useState<TurmaResumida[]>([])
  const [turmaId, setTurmaId] = useState<string>('')
  const [loadingTurmas, setLoadingTurmas] = useState(false)
  const [overview, setOverview] = useState<PainelAlunoOverview | null>(null)
  const [overviewErro, setOverviewErro] = useState<string | null>(null)
  const [overviewReloadKey, setOverviewReloadKey] = useState(0)
  const [desempenhoDados, setDesempenhoDados] = useState<DesempenhoPainelDados | null>(null)
  const [desempenhoErro, setDesempenhoErro] = useState<string | null>(null)
  const [desempenhoReloadKey, setDesempenhoReloadKey] = useState(0)
  const [historicoDados, setHistoricoDados] = useState<HistoricoPainelDados | null>(null)
  const [historicoErro, setHistoricoErro] = useState<string | null>(null)
  const [historicoReloadKey, setHistoricoReloadKey] = useState(0)
  const [historicoModalOpen, setHistoricoModalOpen] = useState(false)
  const [escolaFiltro, setEscolaFiltro] = useState('')

  const effectiveSchoolId = isSuperAdmin ? (escolaFiltro || null) : schoolId

  useEffect(() => {
    if (isSuperAdmin && allSchools.length === 1 && !escolaFiltro) {
      setEscolaFiltro(allSchools[0].id)
    }
  }, [isSuperAdmin, allSchools, escolaFiltro])

  const { loaded: permLoaded, pessoaId, pode } = usePermissoes(schoolId || '')
  const podeFinanceiro =
    pode.visualizar('faturamento.visao-geral') || pode.visualizar('faturamento.cobrancas')

  const mudarAba = (value: PainelTabValue) => {
    const next = value === 'financeiro' && !podeFinanceiro ? 'visao-geral' : value
    setActiveTab(next)
    setVisitedTabs(prev => {
      if (prev.has(next)) return prev
      const novo = new Set(prev)
      novo.add(next)
      return novo
    })
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search)
      if (next === 'visao-geral') params.delete('tab')
      else params.set('tab', next)
      const qs = params.toString()
      window.history.replaceState(
        window.history.state,
        '',
        `${window.location.pathname}${qs ? `?${qs}` : ''}`
      )
    }
  }

  const irParaOcorrencias = () => {
    mudarAba('historico')
    setFocarOcorrencias(true)
  }

  useEffect(() => {
    if (permLoaded && !pode.visualizar('gestao-usuarios.painel-aluno')) {
      toast.error('Acesso negado')
      router.push('/gestao-usuarios')
    }
  }, [permLoaded, pode, router])

  const limparDadosPainel = () => {
    setOverview(null)
    setOverviewErro(null)
    setDesempenhoDados(null)
    setDesempenhoErro(null)
    setHistoricoDados(null)
    setHistoricoErro(null)
  }

  const handleSelectEscola = (escolaId: string) => {
    setEscolaFiltro(escolaId)
    setPessoaSelecionada(null)
    setTurmas([])
    setTurmaId('')
    limparDadosPainel()
  }

  const handleSelectTurma = (value: string) => {
    setTurmaId(value)
    limparDadosPainel()
  }

  const handleSelectPessoa = async (pessoa: PessoaResumida) => {
    setPessoaSelecionada(pessoa)
    setTurmaId('')
    limparDadosPainel()
    setLoadingTurmas(true)
    try {
      const data = await getTurmasDaPessoa(pessoa.id, effectiveSchoolId, pessoaId)
      setTurmas(data)
      if (data.length === 1) {
        setTurmaId(data[0].id)
      } else {
        setTurmaId('')
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Erro ao carregar turmas')
      setTurmas([])
    } finally {
      setLoadingTurmas(false)
    }
  }

  const abaEfetiva: PainelTabValue =
    activeTab === 'financeiro' && !podeFinanceiro ? 'visao-geral' : activeTab

  useEffect(() => {
    if (!pessoaSelecionada || loadingTurmas) return
    const matriculaId = turmas.find(t => t.id === turmaId)?.matricula_id || null
    let cancelled = false
    void (async () => {
      try {
        const data = await getPainelAlunoOverview(
          pessoaSelecionada.id,
          turmaId || null,
          matriculaId,
          effectiveSchoolId,
          pessoaId
        )
        if (cancelled) return
        setOverview(data)
        setOverviewErro(null)
      } catch (e: unknown) {
        if (cancelled) return
        setOverview(null)
        setOverviewErro(e instanceof Error ? e.message : 'Não foi possível carregar os dados do aluno.')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [pessoaSelecionada, turmaId, turmas, loadingTurmas, effectiveSchoolId, pessoaId, overviewReloadKey])

  useEffect(() => {
    if (
      abaEfetiva !== 'desempenho' ||
      !pessoaSelecionada ||
      !turmaId ||
      desempenhoDados ||
      desempenhoErro
    ) {
      return
    }
    let cancelled = false
    void (async () => {
      try {
        const data = await getDesempenhoPainel(pessoaSelecionada.id, turmaId, pessoaId)
        if (cancelled) return
        setDesempenhoDados(data)
        setDesempenhoErro(null)
      } catch (e: unknown) {
        if (cancelled) return
        setDesempenhoDados(null)
        setDesempenhoErro(e instanceof Error ? e.message : 'Não foi possível carregar o desempenho.')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [abaEfetiva, pessoaSelecionada, turmaId, pessoaId, desempenhoDados, desempenhoErro, desempenhoReloadKey])

  useEffect(() => {
    if (
      abaEfetiva !== 'historico' ||
      !pessoaSelecionada ||
      historicoDados ||
      historicoErro
    ) {
      return
    }
    let cancelled = false
    void (async () => {
      try {
        const data = await getHistoricoPainelDados(
          pessoaSelecionada.id,
          effectiveSchoolId,
          pessoaId
        )
        if (cancelled) return
        setHistoricoDados(data)
        setHistoricoErro(null)
      } catch (e: unknown) {
        if (cancelled) return
        setHistoricoDados(null)
        setHistoricoErro(e instanceof Error ? e.message : 'Não foi possível carregar o histórico.')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [abaEfetiva, pessoaSelecionada, effectiveSchoolId, pessoaId, historicoDados, historicoErro, historicoReloadKey])

  const recarregarOverview = () => {
    setOverview(null)
    setOverviewErro(null)
    setOverviewReloadKey(k => k + 1)
  }

  const recarregarDesempenho = () => {
    setDesempenhoDados(null)
    setDesempenhoErro(null)
    setDesempenhoReloadKey(k => k + 1)
  }

  const recarregarHistorico = () => {
    setHistoricoDados(null)
    setHistoricoErro(null)
    setHistoricoReloadKey(k => k + 1)
  }

  useEffect(() => {
    if (abaEfetiva !== 'historico' || !focarOcorrencias) return
    const timer = window.setTimeout(() => {
      const el = document.getElementById('card-ocorrencias')
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      ;(el as HTMLElement | null)?.focus?.({ preventScroll: true })
      setFocarOcorrencias(false)
    }, 150)
    return () => window.clearTimeout(timer)
  }, [abaEfetiva, focarOcorrencias])

  if (authLoading || !permLoaded) {
    return (
      <PageContainer>
        <PageHeader title="Painel do Aluno" description="Visualização completa do aluno" icon={User} />
        <PageSection variant="default" title="Carregando...">
          <div className="space-y-3 animate-pulse">
            <div className="h-10 w-full bg-muted rounded-lg" />
            <div className="h-32 w-full bg-muted rounded-lg" />
          </div>
        </PageSection>
      </PageContainer>
    )
  }

  if (!user) {
    router.push('/login')
    return null
  }

  const canSearch = isSuperAdmin ? !!escolaFiltro : !!schoolId
  const turmaSelecionada = turmas.find(t => t.id === turmaId) || null
  const hasTurma = !!turmaId
  const overviewLoading = !!pessoaSelecionada && !overview
  const desempenhoLoading = !!pessoaSelecionada && hasTurma && !desempenhoDados && !desempenhoErro
  const contextoDesempenho = desempenhoDados?.contexto || null
  const historicoLoading = !!pessoaSelecionada && !historicoDados && !historicoErro

  return (
    <PageContainer>
      <PageHeader
        title="Painel do Aluno"
        description="Visualização completa do aluno"
        icon={User}
      />

      {(isSuperAdmin || !!schoolId) && (
        <PageSection variant="compact" title="Busca" className="mb-6">
          <div className={isSuperAdmin ? 'grid grid-cols-1 gap-4 lg:grid-cols-[280px_1fr_1fr]' : 'grid grid-cols-1 sm:grid-cols-5 gap-4'}>
            {isSuperAdmin && allSchools.length > 0 && (
              <div>
                <Label className="mb-1.5 block text-[14px] font-medium text-foreground">
                  Unidade Escolar
                </Label>
                <Select value={escolaFiltro} onValueChange={handleSelectEscola}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione a unidade escolar" />
                  </SelectTrigger>
                  <SelectContent>
                    {allSchools.map(s => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.nome_escola}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className={isSuperAdmin ? undefined : 'sm:col-span-3'}>
              <Label className="mb-1.5 block text-[14px] font-medium text-foreground">
                Aluno
              </Label>
              <FiltroPessoa
                schoolId={effectiveSchoolId}
                pessoaLogadaId={pessoaId}
                onSelect={handleSelectPessoa}
                selectedId={pessoaSelecionada?.id}
                disabled={!canSearch}
              />
              {isSuperAdmin && !escolaFiltro && (
                <p className="mt-1 text-[13px] text-muted-foreground">
                  Selecione uma unidade escolar para buscar o aluno.
                </p>
              )}
            </div>
            <div className={isSuperAdmin ? undefined : 'sm:col-span-2'}>
              <Label className="mb-1.5 block text-[14px] font-medium text-foreground">
                Turma
              </Label>
              {loadingTurmas ? (
                <div className="h-9 flex items-center gap-2 text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span className="text-[14px]">Carregando turmas...</span>
                </div>
              ) : pessoaSelecionada && turmas.length > 0 ? (
                <Select value={turmaId} onValueChange={handleSelectTurma}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione a turma" />
                  </SelectTrigger>
                  <SelectContent>
                    {turmas.map(t => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.nome} — {t.etapa_nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Select disabled>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione um aluno" />
                  </SelectTrigger>
                </Select>
              )}
            </div>
          </div>

          {pessoaSelecionada && turmas.length === 0 && !loadingTurmas && (
            <div className="mt-4">
              <EmptyState
                icon={User}
                title="Aluno sem matrícula ativa"
                description="Não há matrículas ativas no ano letivo vigente para este aluno."
              />
            </div>
          )}
        </PageSection>
      )}

      {pessoaSelecionada && overviewErro && (
        <div
          role="alert"
          className="mb-6 flex flex-col items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2 text-[14px] text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{overviewErro}</span>
          </div>
          <Button variant="outline" size="sm" onClick={recarregarOverview}>
            Tentar novamente
          </Button>
        </div>
      )}

      {pessoaSelecionada && (
        <PainelTabs
          hasTurma={hasTurma}
          hiddenTabs={podeFinanceiro ? [] : ['financeiro']}
          activeTab={abaEfetiva}
          onTabChange={mudarAba}
          visitedTabs={visitedTabs}
        >
          {/* Aba: Visão Geral */}
          <div className="space-y-6">
            <PageSection title="Identificação">
              <CardIdentificacao
                key={`${pessoaSelecionada.id}-ident`}
                dados={overview?.dadosPessoais || null}
                loading={overviewLoading}
                situacao={overview?.situacao || null}
                turmas={turmas}
              />
            </PageSection>

            <PageSection title="Saúde">
              <CardSaude
                key={`${pessoaSelecionada.id}-saude`}
                dados={overview?.saude || null}
                loading={overviewLoading}
              />
            </PageSection>

            {hasTurma ? (
              <PageSection title="Indicadores">
                <CardKpis
                  key={`${pessoaSelecionada.id}-${turmaId}-kpis`}
                  pessoaId={pessoaSelecionada.id}
                  turmaId={turmaId}
                  turmaNome={turmaSelecionada?.nome || ''}
                  anoLetivoId={turmaSelecionada?.ano_letivo_id || ''}
                  schoolId={effectiveSchoolId}
                  pessoaLogadaId={pessoaId}
                  resumo={overview?.resumo || null}
                  loading={overviewLoading}
                  onRetry={recarregarOverview}
                  onVerOcorrencias={irParaOcorrencias}
                />
              </PageSection>
            ) : (
              <PageSection title="Indicadores">
                <EmptyState
                  icon={User}
                  title="Selecione uma turma"
                  description="Os indicadores (frequência, desempenho, disciplinas, ocorrências) aparecem quando uma turma é selecionada."
                />
              </PageSection>
            )}

            {podeFinanceiro && (
              <PageSection title="Financeiro">
                {hasTurma && turmaSelecionada ? (
                  <CardFinanceiroResumo
                    key={turmaSelecionada.matricula_id}
                    dados={overview?.financeiro || null}
                    loading={overviewLoading}
                    erro={overview?.financeiroErro || null}
                    turmaNome={turmaSelecionada.nome}
                    anoLetivoDescricao={turmaSelecionada.ano_letivo_descricao}
                    onRetry={recarregarOverview}
                    onVerDetalhes={() => mudarAba('financeiro')}
                  />
                ) : (
                  <EmptyState
                    icon={Wallet}
                    title="Selecione uma turma"
                    description="Os dados financeiros da matrícula aparecem quando uma turma é selecionada."
                  />
                )}
              </PageSection>
            )}
          </div>

          {/* Aba: Desempenho */}
          {hasTurma ? (
            <div className="grid grid-cols-1 gap-6">
              {desempenhoErro && (
                <div
                  role="alert"
                  className="flex flex-col items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-2 text-[14px] text-destructive">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{desempenhoErro}</span>
                  </div>
                  <Button variant="outline" size="sm" onClick={recarregarDesempenho}>
                    Tentar novamente
                  </Button>
                </div>
              )}
              <PageSection title="Desempenho por Disciplina">
                <CardDesempenhoDisciplina
                  key={`${pessoaSelecionada.id}-${turmaId}-desemp`}
                  periodos={desempenhoDados?.periodos || []}
                  comparativos={desempenhoDados?.comparativos || []}
                  loading={desempenhoLoading}
                />
              </PageSection>
              <PageSection title="Evolução do Desempenho">
                <CardEvolucao
                  key={`${pessoaSelecionada.id}-${turmaId}-evolucao`}
                  periodos={desempenhoDados?.periodos || []}
                  comparativos={desempenhoDados?.comparativos || []}
                  loading={desempenhoLoading}
                />
              </PageSection>
              {contextoDesempenho?.temParecer && (
                <PageSection title="Parecer Descritivo">
                  <CardParecerDescritivo
                    key={`${turmaId}-parecer`}
                    contexto={contextoDesempenho}
                    pareceres={desempenhoDados?.pareceres || []}
                    loading={false}
                  />
                </PageSection>
              )}
              {contextoDesempenho?.temIndicador && (
                <PageSection title="Avaliação por Indicadores">
                  <CardAvaliacaoIndicadores
                    key={`${turmaId}-indicadores`}
                    dados={desempenhoDados?.indicadores || null}
                    quantidadePeriodos={contextoDesempenho.quantidadePeriodosNivel}
                    loading={false}
                    rotuloGrupo={
                      contextoDesempenho.disciplinas.length > 0 &&
                      contextoDesempenho.disciplinas.every(d => !d.disciplina_id)
                        ? 'Campo de Experiência'
                        : 'Disciplina'
                    }
                  />
                </PageSection>
              )}
            </div>
          ) : (
            <EmptyState
              icon={User}
              title="Selecione uma turma"
              description="O desempenho por disciplina e a evolução aparecem quando uma turma é selecionada."
            />
          )}

          {/* Aba: Acadêmico */}
          {hasTurma ? (
            <PageSection title="Quadro de Aulas">
              <CardQuadroAulas key={`${pessoaSelecionada.id}-${turmaId}-quadro`} turmaId={turmaId} pessoaLogadaId={pessoaId} />
            </PageSection>
          ) : (
            <EmptyState
              icon={User}
              title="Selecione uma turma"
              description="O quadro de aulas da turma aparece quando uma turma é selecionada."
            />
          )}

          {/* Aba: Financeiro */}
          {podeFinanceiro ? (
            hasTurma && turmaSelecionada ? (
              <PageSection
                title="Financeiro"
                description={`Matrícula: ${turmaSelecionada.nome} — ${turmaSelecionada.ano_letivo_descricao}`}
              >
                <AbaFinanceiro
                  key={turmaSelecionada.matricula_id}
                  dados={overview?.financeiro || null}
                  loading={overviewLoading}
                  erro={overview?.financeiroErro || null}
                  turmaNome={turmaSelecionada.nome}
                  anoLetivoDescricao={turmaSelecionada.ano_letivo_descricao}
                  onRetry={recarregarOverview}
                />
              </PageSection>
            ) : (
              <EmptyState
                icon={Wallet}
                title="Selecione uma turma"
                description="Os dados financeiros da matrícula aparecem quando uma turma é selecionada."
              />
            )
          ) : null}

          {/* Aba: Histórico */}
          <div className="space-y-6">
            {historicoErro && (
              <div
                role="alert"
                className="flex flex-col items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-2 text-[14px] text-destructive">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{historicoErro}</span>
                </div>
                <Button variant="outline" size="sm" onClick={recarregarHistorico}>
                  Tentar novamente
                </Button>
              </div>
            )}
            <PageSection
              title="Histórico Escolar"
              actions={
                <Button
                  variant="outline"
                  className="gap-1 h-9"
                  onClick={() => setHistoricoModalOpen(true)}
                >
                  <Plus className="h-4 w-4" />
                  Adicionar Histórico
                </Button>
              }
            >
              <CardHistorico
                pessoaId={pessoaSelecionada.id}
                pessoaLogadaId={pessoaId}
                sistema={historicoDados?.sistema || []}
                manual={historicoDados?.manual || []}
                loading={historicoLoading}
                onRefresh={recarregarHistorico}
              />
            </PageSection>

            <div id="card-ocorrencias" tabIndex={-1} className="scroll-mt-4 focus:outline-none">
              {hasTurma ? (
                <PageSection title="Ocorrências">
                  <CardOcorrencias
                    ocorrencias={historicoDados?.ocorrencias || []}
                    loading={historicoLoading}
                  />
                </PageSection>
              ) : (
                <PageSection title="Ocorrências">
                  <EmptyState
                    icon={User}
                    title="Selecione uma turma"
                    description="As ocorrências registradas aparecem quando uma turma é selecionada."
                  />
                </PageSection>
              )}
            </div>
          </div>
        </PainelTabs>
      )}

      {pessoaSelecionada && (
        <ModalHistoricoManual
          open={historicoModalOpen}
          onClose={() => setHistoricoModalOpen(false)}
          onSuccess={() => {
            recarregarHistorico()
          }}
          personId={pessoaSelecionada.id}
          schoolId={effectiveSchoolId}
          pessoaLogadaId={pessoaId}
        />
      )}

      {!pessoaSelecionada && canSearch && (
        <EmptyState
          icon={User}
          title="Selecione um aluno"
          description="Digite pelo menos 3 caracteres (nome ou CPF) para buscar."
        />
      )}

      {!pessoaSelecionada && !canSearch && isSuperAdmin && (
        <EmptyState
          icon={User}
          title="Selecione uma unidade escolar"
          description="Escolha uma unidade escolar no filtro acima para buscar o aluno."
        />
      )}

      {!pessoaSelecionada && !canSearch && !isSuperAdmin && (
        <EmptyState
          icon={User}
          title="Painel do Aluno"
          description="Você não possui escola vinculada."
        />
      )}
    </PageContainer>
  )
}
