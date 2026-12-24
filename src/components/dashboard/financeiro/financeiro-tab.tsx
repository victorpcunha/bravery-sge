'use client'

import { useRouter } from 'next/navigation'
import { AlertTriangle, RefreshCw, Settings2, School } from 'lucide-react'
import { useAuth } from '@/components/providers/auth-provider'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { FinanceiroFiltros } from '@/components/dashboard/financeiro/financeiro-filtros'
import { FinanceiroKpis } from '@/components/dashboard/financeiro/financeiro-kpis'
import { FinanceiroPrevistoRecebidoChart } from '@/components/dashboard/financeiro/financeiro-previsto-recebido-chart'
import { FinanceiroVisaoGlobalCard } from '@/components/dashboard/financeiro/financeiro-visao-global-card'
import { FinanceiroPendenciaResponsavelCard } from '@/components/dashboard/financeiro/financeiro-pendencia-responsavel-card'
import { FinanceiroVencidasCard } from '@/components/dashboard/financeiro/financeiro-vencidas-card'
import { FinanceiroProximosCard } from '@/components/dashboard/financeiro/financeiro-proximos-card'
import { DASHBOARD_TABS, DASHBOARD_VISUALIZATIONS } from '@/lib/dashboard-config'
import { useFinanceiroDashboard } from '@/hooks/use-financeiro-dashboard'

export type FinanceiroTabProps = {
  schoolId: string | null
  pessoaId: string | null
  visivel: (id: string) => boolean
  onOpenConfig: () => void
}

const FINANCEIRO_IDS =
  DASHBOARD_TABS.find((tab) => tab.id === 'financeiro')?.visualizations.map((v) => v.id) ?? []

function tooltipDe(id: string): string {
  return DASHBOARD_VISUALIZATIONS.find((visualizacao) => visualizacao.id === id)?.tooltip ?? ''
}

function SkeletonBloco({ className = 'h-24' }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-muted ${className}`} aria-hidden="true" />
}

export function FinanceiroTab({
  schoolId,
  pessoaId,
  visivel,
  onOpenConfig,
}: FinanceiroTabProps) {
  const router = useRouter()
  const { isSuperAdmin } = useAuth()
  const algumaVisivel = FINANCEIRO_IDS.some((id) => visivel(id))
  const habilitado = Boolean(schoolId && pessoaId && algumaVisivel)
  const {
    setAnoSelecionado,
    periodo,
    setPeriodo,
    tipo,
    setTipo,
    dados,
    erro,
    atualizando,
    blocosCarregando,
    recarregar,
    anoEfetivo,
  } = useFinanceiroDashboard({ schoolId, pessoaId, habilitado })

  if (!schoolId) {
    return (
      <EmptyState
        icon={School}
        title="Selecione uma escola"
        description="Escolha uma unidade escolar no cabeçalho para visualizar os dados do Dashboard."
      />
    )
  }

  if (!algumaVisivel) {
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

  const carregandoInicial = dados === null && !erro
  const periodoExibido = dados?.filtrosAplicados.periodo ?? periodo
  const anos = dados?.anosLetivos ?? []
  const carregandoKpis = blocosCarregando.has('kpis')
  const carregandoSerie = blocosCarregando.has('serieMensal')
  const carregandoGlobal = blocosCarregando.has('visaoGlobal')
  const carregandoVencidas = blocosCarregando.has('vencidas')
  const carregandoProximos = blocosCarregando.has('proximosVencimentos')
  const carregandoPendencia = blocosCarregando.has('pendenciaResponsavelFinanceiro')

  const handleAnoChange = (valor: string) => {
    setAnoSelecionado(valor || null)
  }

  const navegarParaCobrancas = (situacao: 'vencidas' | 'a_vencer') => {
    if (!dados?.filtrosAplicados) return
    const params = new URLSearchParams()
    params.set('situacao', situacao)
    params.set('tipo', dados.filtrosAplicados.tipo)
    if (dados.filtrosAplicados.anoLetivoId) params.set('ano', dados.filtrosAplicados.anoLetivoId)
    if (isSuperAdmin && schoolId) params.set('escola', schoolId)
    router.push(`/faturamento/cobrancas?${params.toString()}`)
  }

  return (
    <div className="space-y-6">
      <FinanceiroFiltros
        anosLetivos={anos}
        anoId={anoEfetivo}
        onAnoChange={handleAnoChange}
        periodo={periodo}
        onPeriodoChange={setPeriodo}
        tipo={tipo}
        onTipoChange={setTipo}
        disabled={carregandoInicial}
      />

      {atualizando && (
        <div
          className="flex items-center gap-2 text-[13px] text-muted-foreground"
          role="status"
          aria-live="polite"
        >
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" aria-hidden="true" />
          <span>Atualizando...</span>
        </div>
      )}

      {erro && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-[14px] text-destructive">
          <span>{erro}</span>
          <Button variant="outline" size="sm" onClick={recarregar}>
            Tentar novamente
          </Button>
        </div>
      )}

      {carregandoInicial && !erro && (
        <div className="space-y-6" aria-busy="true" aria-label="Carregando dados financeiros">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <SkeletonBloco key={i} className="h-24" />
            ))}
          </div>
          <SkeletonBloco className="h-72" />
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <SkeletonBloco className="h-48" />
            <SkeletonBloco className="h-48" />
          </div>
        </div>
      )}

      {erro && !dados && (
        <EmptyState
          icon={AlertTriangle}
          title="Não foi possível carregar os dados financeiros"
          description={erro}
          action={
            <Button variant="outline" onClick={recarregar}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Tentar novamente
            </Button>
          }
        />
      )}

      {dados && (
        <>
          {dados.kpis &&
            (carregandoKpis ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5" aria-busy="true">
                {Array.from({ length: 5 }).map((_, i) => (
                  <SkeletonBloco key={i} className="h-24" />
                ))}
              </div>
            ) : (
              <FinanceiroKpis dados={dados.kpis} periodo={periodoExibido} visivel={visivel} />
            ))}

          {visivel('financeiro.pendencia-responsavel') &&
            dados.pendenciaResponsavelFinanceiro &&
            (carregandoPendencia ? (
              <SkeletonBloco className="h-20" />
            ) : (
              <FinanceiroPendenciaResponsavelCard
                quantidade={dados.pendenciaResponsavelFinanceiro.quantidade}
                href={dados.pendenciaResponsavelFinanceiro.href}
                tooltip={tooltipDe('financeiro.pendencia-responsavel')}
              />
            ))}

          {visivel('financeiro.grafico-mensal') &&
            dados.serieMensal &&
            (carregandoSerie ? (
              <SkeletonBloco className="h-80" />
            ) : (
              <FinanceiroPrevistoRecebidoChart
                data={dados.serieMensal}
                periodo={periodoExibido}
                tooltip={tooltipDe('financeiro.grafico-mensal')}
              />
            ))}

          {visivel('financeiro.visao-global') &&
            dados.visaoGlobal &&
            (carregandoGlobal ? (
              <SkeletonBloco className="h-56" />
            ) : (
              <FinanceiroVisaoGlobalCard
                data={dados.visaoGlobal}
                periodo={periodoExibido}
                tooltip={tooltipDe('financeiro.visao-global')}
              />
            ))}

          {(visivel('financeiro.vencidas') || visivel('financeiro.proximos-vencimentos')) && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {visivel('financeiro.vencidas') &&
                dados.vencidas &&
                (carregandoVencidas ? (
                  <SkeletonBloco className="h-64" />
                ) : (
                  <FinanceiroVencidasCard
                    itens={dados.vencidas}
                    periodo={periodoExibido}
                    tooltip={tooltipDe('financeiro.vencidas')}
                    onVerTodas={() => navegarParaCobrancas('vencidas')}
                  />
                ))}
              {visivel('financeiro.proximos-vencimentos') &&
                dados.proximosVencimentos &&
                (carregandoProximos ? (
                  <SkeletonBloco className="h-64" />
                ) : (
                  <FinanceiroProximosCard
                    itens={dados.proximosVencimentos}
                    tooltip={tooltipDe('financeiro.proximos-vencimentos')}
                    onVerTodas={() => navegarParaCobrancas('a_vencer')}
                  />
                ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
