'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTabSearchParams } from '@/lib/tab-params'
import type { DashboardAba } from '@/lib/actions/dashboard'
import {
  AlertTriangle,
  BookOpen,
  GraduationCap,
  Loader2,
  School,
  Settings2,
  UserCheck,
  Users,
} from 'lucide-react'
import { useAuth } from '@/components/providers/auth-provider'
import { usePermissoes } from '@/hooks/use-permissoes'
import { PageContainer } from '@/components/layout/page-container'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { DashboardHero } from '@/components/dashboard/dashboard-hero'
import { DashboardTabs, type TabConfig } from '@/components/dashboard/dashboard-tabs'
import { DashboardConfigDialog } from '@/components/dashboard/dashboard-config-dialog'
import { FinanceiroTab } from '@/components/dashboard/financeiro/financeiro-tab'
import {
  DashboardKpiStrip,
  type DashboardKpiItem,
} from '@/components/dashboard/dashboard-kpi-strip'
import { AniversariantesList } from '@/components/dashboard/aniversariantes-list'
import { OcupacaoCard } from '@/components/dashboard/ocupacao-card'
import OcupacaoPorTurmaChart from '@/components/dashboard/ocupacao-por-turma-chart'
import AlunosPorEtapaChart from '@/components/dashboard/alunos-por-etapa-chart'
import AlunosPorTipoChart from '@/components/dashboard/alunos-por-tipo-chart'
import AlunosPorDeficienciaChart from '@/components/dashboard/alunos-por-deficiencia-chart'
import AlunosPorTranstornoChart from '@/components/dashboard/alunos-por-transtorno-chart'
import AlunosPorTurnoChart from '@/components/dashboard/alunos-por-turno-chart'
import { RiscoEvasaoTable } from '@/components/dashboard/risco-evasao-table'
import { TurmasSemProfessorList } from '@/components/dashboard/turmas-sem-professor-list'
import {
  getDashboardData,
  getDashboardPreferencias,
  type DashboardData,
} from '@/lib/actions/dashboard'
import {
  DASHBOARD_TABS,
  DASHBOARD_VISUALIZATIONS,
} from '@/lib/dashboard-config'

type Visibilidade = (id: string) => boolean

function tooltipDe(id: string): string {
  return DASHBOARD_VISUALIZATIONS.find((visualizacao) => visualizacao.id === id)?.tooltip ?? ''
}

function TabLoading() {
  return (
    <div className="flex items-center justify-center py-16 text-muted-foreground">
      <Loader2 className="mr-2 h-6 w-6 animate-spin text-primary" aria-hidden="true" />
      <span>Carregando...</span>
    </div>
  )
}

function SemEscola() {
  return (
    <EmptyState
      icon={School}
      title="Selecione uma escola"
      description="Escolha uma unidade escolar no cabeçalho para visualizar os dados do Dashboard."
    />
  )
}

function TabVazia({ onOpenConfig }: { onOpenConfig: () => void }) {
  return (
    <EmptyState
      icon={Settings2}
      title="Nenhuma visualização ativa nesta aba"
      description="Use a Configuração do Dashboard para ativar as visualizações que deseja ver."
      action={
        <Button variant="outline" onClick={onOpenConfig}>
          <Settings2 className="h-4 w-4" aria-hidden="true" />
          Configurar Dashboard
        </Button>
      }
    />
  )
}

function VisaoGeralTab({
  data,
  loading,
  visivel,
  onOpenConfig,
}: {
  data: DashboardData | null
  loading: boolean
  visivel: Visibilidade
  onOpenConfig: () => void
}) {
  if (loading) return <TabLoading />
  if (!data) return <SemEscola />

  const kpis: DashboardKpiItem[] = [
    {
      id: 'visao-geral.alunos',
      label: 'Alunos',
      value: data.alunos,
      icon: UserCheck,
      tooltip: tooltipDe('visao-geral.alunos'),
    },
    {
      id: 'visao-geral.matriculas',
      label: 'Matrículas Ativas',
      value: data.matriculas,
      icon: BookOpen,
      tooltip: tooltipDe('visao-geral.matriculas'),
    },
    {
      id: 'visao-geral.docentes',
      label: 'Docentes',
      value: data.docentes,
      icon: Users,
      tooltip: tooltipDe('visao-geral.docentes'),
    },
    {
      id: 'visao-geral.turmas',
      label: 'Turmas Ativas',
      value: data.turmas,
      icon: GraduationCap,
      tooltip: tooltipDe('visao-geral.turmas'),
    },
  ].filter((kpi) => visivel(kpi.id))

  const mostrarAniversariantes = visivel('visao-geral.aniversariantes')
  const mostrarOcupacaoCard = visivel('visao-geral.ocupacao-card')
  const mostrarOcupacaoTurma = visivel('visao-geral.ocupacao-turma')

  if (
    kpis.length === 0 &&
    !mostrarAniversariantes &&
    !mostrarOcupacaoCard &&
    !mostrarOcupacaoTurma
  ) {
    return <TabVazia onOpenConfig={onOpenConfig} />
  }

  return (
    <div className="space-y-6">
      {kpis.length > 0 && <DashboardKpiStrip items={kpis} />}

      {(mostrarAniversariantes || mostrarOcupacaoCard) && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {mostrarAniversariantes && (
            <div className={mostrarOcupacaoCard ? 'lg:col-span-2' : 'lg:col-span-3'}>
              <AniversariantesList data={data.aniversariantes} />
            </div>
          )}
          {mostrarOcupacaoCard && (
            <div className={mostrarAniversariantes ? 'lg:col-span-1' : 'lg:col-span-3'}>
              <OcupacaoCard data={data.ocupacao} />
            </div>
          )}
        </div>
      )}

      {mostrarOcupacaoTurma && (
        <OcupacaoPorTurmaChart
          data={data.ocupacaoPorTurma}
          tooltip={tooltipDe('visao-geral.ocupacao-turma')}
        />
      )}
    </div>
  )
}

function AcademicoTab({
  data,
  loading,
  visivel,
  onOpenConfig,
}: {
  data: DashboardData | null
  loading: boolean
  visivel: Visibilidade
  onOpenConfig: () => void
}) {
  if (loading) return <TabLoading />
  if (!data) return <SemEscola />

  const graficos = [
    {
      id: 'academico.alunos-etapa',
      node: (
        <AlunosPorEtapaChart
          data={data.alunosPorEtapa}
          tooltip={tooltipDe('academico.alunos-etapa')}
        />
      ),
    },
    {
      id: 'academico.alunos-tipo',
      node: (
        <AlunosPorTipoChart
          data={data.alunosPorTipoTurma}
          tooltip={tooltipDe('academico.alunos-tipo')}
        />
      ),
    },
    {
      id: 'academico.alunos-deficiencia',
      node: (
        <AlunosPorDeficienciaChart
          data={data.alunosPorDeficiencia}
          tooltip={tooltipDe('academico.alunos-deficiencia')}
        />
      ),
    },
    {
      id: 'academico.alunos-transtorno',
      node: (
        <AlunosPorTranstornoChart
          data={data.alunosPorTranstorno}
          tooltip={tooltipDe('academico.alunos-transtorno')}
        />
      ),
    },
    {
      id: 'academico.alunos-turno',
      node: (
        <AlunosPorTurnoChart
          data={data.alunosPorTurno}
          tooltip={tooltipDe('academico.alunos-turno')}
        />
      ),
    },
  ].filter((grafico) => visivel(grafico.id))

  if (graficos.length === 0) return <TabVazia onOpenConfig={onOpenConfig} />

  return (
    <div
      className={
        graficos.length === 1
          ? 'grid grid-cols-1 gap-6'
          : 'grid grid-cols-1 gap-6 lg:grid-cols-2'
      }
    >
      {graficos.map((grafico) => (
        <div key={grafico.id} className="min-w-0">
          {grafico.node}
        </div>
      ))}
    </div>
  )
}

function AlertasTab({
  data,
  loading,
  visivel,
  onOpenConfig,
}: {
  data: DashboardData | null
  loading: boolean
  visivel: Visibilidade
  onOpenConfig: () => void
}) {
  if (loading) return <TabLoading />
  if (!data) return <SemEscola />

  const mostrarRisco = visivel('alertas.risco-evasao')
  const mostrarSemProfessor = visivel('alertas.turmas-sem-professor')

  if (!mostrarRisco && !mostrarSemProfessor) {
    return <TabVazia onOpenConfig={onOpenConfig} />
  }

  return (
    <div className="space-y-6">
      {mostrarRisco && <RiscoEvasaoTable data={data.riscoEvasao} />}
      {mostrarSemProfessor && <TurmasSemProfessorList data={data.turmasSemProfessor} />}
    </div>
  )
}

export default function DashboardPage() {
  const { user, loading, schoolId, isSuperAdmin, allSchools, nomeCompleto, pessoaId } =
    useAuth()
  const router = useRouter()
  const {
    pode,
    isSetup,
    loaded: permissoesLoaded,
    pessoaId: pessoaPermissaoId,
  } = usePermissoes(schoolId)

  const searchParams = useTabSearchParams()
  const abaUrl = searchParams.get('tab')
  const abaInicial: DashboardAba =
    abaUrl === 'academico' || abaUrl === 'alertas' || abaUrl === 'financeiro' || abaUrl === 'visao-geral'
      ? abaUrl
      : 'visao-geral'
  const [activeTab, setActiveTab] = useState<DashboardAba>(abaInicial)
  const activeTabRef = useRef<DashboardAba>(activeTab)
  useEffect(() => {
    activeTabRef.current = activeTab
  }, [activeTab])
  const [dadosPorAba, setDadosPorAba] = useState<Partial<Record<DashboardAba, DashboardData>>>({})
  const [errosPorAba, setErrosPorAba] = useState<Partial<Record<DashboardAba, string>>>({})
  const prefetchSeqRef = useRef(0)
  const [preferenciasState, setPreferenciasState] = useState<{
    pessoaId: string | null
    loaded: boolean
    mapa: Record<string, boolean>
  }>({ pessoaId: null, loaded: false, mapa: {} })
  const [selectedSchoolId, setSelectedSchoolId] = useState<string | null>(null)
  const [configOpen, setConfigOpen] = useState(false)

  useEffect(() => {
    if (!loading && !user) {
      router.push('/login')
    }
  }, [user, loading, router])

  const effectiveSchoolId = selectedSchoolId ?? schoolId
  const pessoaParaDados = pessoaPermissaoId ?? pessoaId

  useEffect(() => {
    if (!user) return
    if (!effectiveSchoolId) return
    if (!permissoesLoaded) return

    const seq = ++prefetchSeqRef.current
    // eslint-disable-next-line react-hooks/set-state-in-effect -- limpa o cache local ao trocar escola/usuário antes do prefetch
    setDadosPorAba({})
    setErrosPorAba({})

    // As abas do Dashboard são carregadas em segundo plano, independentemente
    // de qual está ativa. Isso mantém o badge de Alertas correto e evita espera
    // ao alternar entre as abas. Quando a aba ativa é Financeiro, o prefetch
    // aguarda a primeira ação do Financeiro para não enfileirar atrás dela.
    let timer: ReturnType<typeof setTimeout> | null = null
    const iniciarPrefetch = () => {
      const abas: DashboardAba[] = ['visao-geral', 'academico', 'alertas', 'financeiro']
      for (const aba of abas) {
        getDashboardData(effectiveSchoolId, pessoaParaDados, aba)
          .then((resultado) => {
            if (seq !== prefetchSeqRef.current) return
            setDadosPorAba((anterior) => ({ ...anterior, [aba]: resultado }))
            setErrosPorAba((anterior) => {
              if (!anterior[aba]) return anterior
              const proximo = { ...anterior }
              delete proximo[aba]
              return proximo
            })
          })
          .catch((err) => {
            if (seq !== prefetchSeqRef.current) return
            setErrosPorAba((anterior) => ({
              ...anterior,
              [aba]: err instanceof Error ? err.message : 'Erro ao carregar dados do dashboard',
            }))
          })
      }
    }

    if (activeTabRef.current === 'financeiro') {
      timer = setTimeout(iniciarPrefetch, 900)
    } else {
      iniciarPrefetch()
    }

    return () => {
      if (timer) clearTimeout(timer)
    }
  }, [user, effectiveSchoolId, pessoaParaDados, permissoesLoaded])

  useEffect(() => {
    if (!pessoaParaDados) return

    let cancelled = false
    getDashboardPreferencias(pessoaParaDados)
      .then((resultado) => {
        if (!cancelled) {
          setPreferenciasState({
            pessoaId: pessoaParaDados,
            loaded: true,
            mapa: resultado,
          })
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPreferenciasState({
            pessoaId: pessoaParaDados,
            loaded: true,
            mapa: {},
          })
        }
      })

    return () => {
      cancelled = true
    }
  }, [pessoaParaDados])

  const dataAtiva = dadosPorAba[activeTab] ?? null
  const dataExibido = effectiveSchoolId ? dataAtiva : null
  const erroAtivo = errosPorAba[activeTab] ?? null
  const dataContexto =
    dadosPorAba['visao-geral'] ||
    dadosPorAba['academico'] ||
    dadosPorAba['alertas'] ||
    dadosPorAba['financeiro'] ||
    null
  const carregando =
    Boolean(effectiveSchoolId) &&
    (!permissoesLoaded || (dataExibido === null && !erroAtivo))
  const preferencias =
    preferenciasState.pessoaId === pessoaParaDados ? preferenciasState.mapa : {}
  const preferenciasProntas =
    !pessoaParaDados ||
    (preferenciasState.pessoaId === pessoaParaDados && preferenciasState.loaded)

  const permissoesPorRecurso = useMemo(() => {
    const mapa: Record<string, boolean> = {}
    const recursos = new Set(
      DASHBOARD_VISUALIZATIONS.flatMap((visualizacao) =>
        visualizacao.permissions.map((permission) => permission.recurso)
      )
    )

    for (const recurso of recursos) {
      mapa[recurso] = isSuperAdmin || isSetup || pode.visualizar(recurso)
    }

    return mapa
  }, [isSuperAdmin, isSetup, pode])

  const permissaoPorVisualizacao = useMemo(() => {
    const mapa: Record<string, boolean> = {}
    for (const visualizacao of DASHBOARD_VISUALIZATIONS) {
      mapa[visualizacao.id] = visualizacao.permissions.every(
        (permission) => permissoesPorRecurso[permission.recurso] === true
      )
    }
    return mapa
  }, [permissoesPorRecurso])

  const visivel = (id: string): boolean => {
    const visualizacao = DASHBOARD_VISUALIZATIONS.find((item) => item.id === id)
    if (!visualizacao) return false
    const ativo = preferencias[id] ?? visualizacao.defaultActive
    return ativo && (permissaoPorVisualizacao[id] ?? false)
  }

  const handleSaved = (draft: Record<string, boolean>) => {
    const proximo: Record<string, boolean> = {}
    for (const visualizacao of DASHBOARD_VISUALIZATIONS) {
      proximo[visualizacao.id] =
        draft[visualizacao.id] ?? visualizacao.defaultActive
    }
    setPreferenciasState({
      pessoaId: pessoaParaDados,
      loaded: true,
      mapa: proximo,
    })
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-center">
          <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-b-2 border-primary" />
          <p className="text-muted-foreground">Carregando...</p>
        </div>
      </div>
    )
  }

  if (!user) return null

  if (erroAtivo) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-center">
          <AlertTriangle className="mx-auto mb-4 h-10 w-10 text-destructive" />
          <p className="font-medium text-foreground">Erro ao carregar dashboard</p>
          <p className="mt-1 text-sm text-muted-foreground">{erroAtivo}</p>
        </div>
      </div>
    )
  }

  const schoolName = isSuperAdmin
    ? selectedSchoolId
      ? allSchools.find((school) => school.id === selectedSchoolId)?.nome_escola || ''
      : ''
    : allSchools.find((school) => school.id === schoolId)?.nome_escola || ''

  const abasVisiveis = DASHBOARD_TABS.filter(
    (tab) =>
      tab.id !== 'financeiro' ||
      tab.visualizations.some((visualizacao) => permissaoPorVisualizacao[visualizacao.id])
  )

  const tabs: TabConfig[] = abasVisiveis.map((tab) => ({
    value: tab.id,
    label: tab.label,
    badge:
      tab.id === 'alertas' && visivel('alertas.risco-evasao')
        ? dadosPorAba['alertas']?.riscoEvasao.length
        : undefined,
  }))

  return (
    <div className="min-h-screen bg-background">
      <PageContainer maxWidth="dashboard">
        <DashboardHero
          userName={nomeCompleto || 'Profissional'}
          schoolName={schoolName}
          anoLetivoDescricao={dataContexto?.anoLetivo?.descricao ?? null}
          anoLetivoCarregando={carregando}
          onOpenConfig={() => setConfigOpen(true)}
          showSchoolSelect={isSuperAdmin}
          selectedSchoolId={selectedSchoolId}
          allSchools={allSchools}
          onSelectSchool={(valor) => {
            setDadosPorAba({})
            setErrosPorAba({})
            setSelectedSchoolId(valor)
          }}
        />

        <DashboardTabs
          tabs={tabs}
          onValueChange={(valor) => {
            if (valor === 'academico' || valor === 'alertas' || valor === 'financeiro' || valor === 'visao-geral') {
              setActiveTab(valor)
            }
          }}
        >
          {abasVisiveis.map((tab) => {
            if (tab.id === 'visao-geral') {
              return (
                <VisaoGeralTab
                  key={tab.id}
                  data={dadosPorAba['visao-geral'] ?? null}
                  loading={Boolean(effectiveSchoolId) && !dadosPorAba['visao-geral'] && !errosPorAba['visao-geral']}
                  visivel={visivel}
                  onOpenConfig={() => setConfigOpen(true)}
                />
              )
            }
            if (tab.id === 'academico') {
              return (
                <AcademicoTab
                  key={tab.id}
                  data={dadosPorAba['academico'] ?? null}
                  loading={Boolean(effectiveSchoolId) && !dadosPorAba['academico'] && !errosPorAba['academico']}
                  visivel={visivel}
                  onOpenConfig={() => setConfigOpen(true)}
                />
              )
            }
            if (tab.id === 'alertas') {
              return (
                <AlertasTab
                  key={tab.id}
                  data={dadosPorAba['alertas'] ?? null}
                  loading={Boolean(effectiveSchoolId) && !dadosPorAba['alertas'] && !errosPorAba['alertas']}
                  visivel={visivel}
                  onOpenConfig={() => setConfigOpen(true)}
                />
              )
            }
            if (tab.id === 'financeiro') {
              return (
                <FinanceiroTab
                  key={`${tab.id}-${effectiveSchoolId ?? ''}`}
                  schoolId={effectiveSchoolId}
                  pessoaId={pessoaParaDados}
                  visivel={visivel}
                  onOpenConfig={() => setConfigOpen(true)}
                />
              )
            }
            return null
          })}
        </DashboardTabs>
      </PageContainer>

      <DashboardConfigDialog
        open={configOpen}
        onOpenChange={setConfigOpen}
        pessoaId={pessoaParaDados}
        preferencias={preferencias}
        preferenciasProntas={preferenciasProntas}
        permissoesPorRecurso={permissoesPorRecurso}
        onSaved={handleSaved}
      />
    </div>
  )
}
