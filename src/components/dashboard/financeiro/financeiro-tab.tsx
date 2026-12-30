'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, Settings2, School } from 'lucide-react'
import { useAuth } from '@/components/providers/auth-provider'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { FinanceiroFiltroInline } from '@/components/dashboard/financeiro/financeiro-filtros'
import { FinanceiroKpis } from '@/components/dashboard/financeiro/financeiro-kpis'
import { FinanceiroPrevistoRecebidoChart } from '@/components/dashboard/financeiro/financeiro-previsto-recebido-chart'
import { FinanceiroVisaoGlobalCard } from '@/components/dashboard/financeiro/financeiro-visao-global-card'
import { FinanceiroPendenciaResponsavelCard } from '@/components/dashboard/financeiro/financeiro-pendencia-responsavel-card'
import { FinanceiroVencidasCard } from '@/components/dashboard/financeiro/financeiro-vencidas-card'
import { FinanceiroProximosCard } from '@/components/dashboard/financeiro/financeiro-proximos-card'
import { DASHBOARD_TABS, DASHBOARD_VISUALIZATIONS } from '@/lib/dashboard-config'
import { useFinanceiroBloco } from '@/hooks/use-financeiro-dashboard'
import {
  carregarFinanceiroInicial,
  lerFinanceiroInicialCache,
} from '@/lib/financeiro-cache-cliente'
import type { DashboardFinanceiroData } from '@/lib/faturamento-tipos'

export type FinanceiroTabProps = {
  schoolId: string | null
  pessoaId: string | null
  visivel: (id: string) => boolean
  onOpenConfig: () => void
}

const FINANCEIRO_IDS =
  DASHBOARD_TABS.find((tab) => tab.id === 'financeiro')?.visualizations.map((v) => v.id) ?? []

const KPI_IDS = [
  'financeiro.previsto-mes',
  'financeiro.recebido-mes',
  'financeiro.em-aberto',
  'financeiro.vencido',
  'financeiro.inadimplencia',
]

function tooltipDe(id: string): string {
  return DASHBOARD_VISUALIZATIONS.find((visualizacao) => visualizacao.id === id)?.tooltip ?? ''
}

function SkeletonBloco({ className = 'h-24' }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-muted ${className}`} aria-hidden="true" />
}

function ErroBloco({ mensagem, onTentar }: { mensagem: string; onTentar: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-[14px] text-destructive">
      <span className="flex items-center gap-2">
        <AlertTriangle className="h-4 w-4" aria-hidden="true" />
        {mensagem}
      </span>
      <Button variant="outline" size="sm" onClick={onTentar}>
        Tentar novamente
      </Button>
    </div>
  )
}

function escolherAnos(...listas: DashboardFinanceiroData['anosLetivos'][]): DashboardFinanceiroData['anosLetivos'] {
  return listas.find((lista) => lista.length > 0) || []
}

/**
 * Carrega todos os blocos em UMA única Server Action (uma RPC agregada) e só
 * depois monta os cards. As ações de Server Actions do Next são enfileiradas,
 * então seis chamadas independentes no mount geravam carregamento em cascata.
 * O prefetch do Dashboard compartilha o cache/promessa para a aba já abrir
 * com os dados prontos.
 */
export function FinanceiroTab(props: FinanceiroTabProps) {
  const { schoolId, pessoaId, visivel, onOpenConfig } = props
  const algumaVisivel = FINANCEIRO_IDS.some((id) => visivel(id))
  const habilitado = Boolean(schoolId && pessoaId && algumaVisivel)
  const [inicial, setInicial] = useState<DashboardFinanceiroData | null>(() =>
    lerFinanceiroInicialCache(schoolId, pessoaId)
  )
  const jaCarregouRef = useRef(Boolean(inicial))
  const [erroInicial, setErroInicial] = useState<string | null>(null)
  const [tentativa, setTentativa] = useState(0)

  useEffect(() => {
    if (!habilitado || !schoolId || !pessoaId) return
    if (tentativa === 0 && jaCarregouRef.current) return
    let cancelado = false
    carregarFinanceiroInicial(schoolId, pessoaId, { forcar: tentativa > 0 })
      .then((resultado) => {
        if (cancelado) return
        jaCarregouRef.current = true
        setInicial(resultado)
        setErroInicial(null)
      })
      .catch((err) => {
        if (!cancelado) {
          setErroInicial(
            err instanceof Error ? err.message : 'Não foi possível carregar os dados financeiros'
          )
        }
      })
    return () => {
      cancelado = true
    }
  }, [habilitado, schoolId, pessoaId, tentativa])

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

  if (erroInicial && !inicial) {
    return <ErroBloco mensagem={erroInicial} onTentar={() => setTentativa((v) => v + 1)} />
  }

  if (!inicial) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Carregando dados financeiros">
        <SkeletonBloco className="h-20" />
        <SkeletonBloco className="h-32" />
        <SkeletonBloco className="h-56" />
        <SkeletonBloco className="h-80" />
      </div>
    )
  }

  return (
    <FinanceiroConteudo
      key={`${schoolId}|${pessoaId || ''}|${tentativa}`}
      {...props}
      inicial={inicial}
    />
  )
}

function FinanceiroConteudo({
  schoolId,
  pessoaId,
  visivel,
  onOpenConfig,
  inicial,
}: FinanceiroTabProps & { inicial: DashboardFinanceiroData }) {
  const router = useRouter()
  const { isSuperAdmin } = useAuth()
  const algumaVisivel = FINANCEIRO_IDS.some((id) => visivel(id))
  const habilitado = Boolean(schoolId && pessoaId && algumaVisivel)
  const comum = { schoolId, pessoaId, habilitado, dadosIniciais: inicial }

  const pendencia = useFinanceiroBloco({
    ...comum,
    habilitado: habilitado && visivel('financeiro.pendencia-responsavel'),
    blocos: ['pendenciaResponsavelFinanceiro'],
  })
  const kpis = useFinanceiroBloco({ ...comum, blocos: ['kpis'] })
  const visaoGlobal = useFinanceiroBloco({ ...comum, blocos: ['visaoGlobal'] })
  const grafico = useFinanceiroBloco({
    ...comum,
    blocos: ['serieMensal'],
    periodoInicial: 'ano',
  })
  const vencidas = useFinanceiroBloco({ ...comum, blocos: ['vencidas'] })
  const proximos = useFinanceiroBloco({
    ...comum,
    blocos: ['proximosVencimentos'],
    periodoInicial: 'ano',
  })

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

  const anosLetivos = escolherAnos(
    kpis.anosLetivos,
    visaoGlobal.anosLetivos,
    grafico.anosLetivos,
    vencidas.anosLetivos,
    proximos.anosLetivos,
    pendencia.anosLetivos
  )
  const algumKpiVisivel = KPI_IDS.some((id) => visivel(id))

  const navegarParaCobrancas = (
    dadosBloco: DashboardFinanceiroData | null,
    situacao: 'vencidas' | 'a_vencer'
  ) => {
    if (!dadosBloco?.filtrosAplicados) return
    const params = new URLSearchParams()
    params.set('situacao', situacao)
    params.set('tipo', dadosBloco.filtrosAplicados.tipo)
    if (dadosBloco.filtrosAplicados.anoLetivoId) {
      params.set('ano', dadosBloco.filtrosAplicados.anoLetivoId)
    }
    if (isSuperAdmin && schoolId) params.set('escola', schoolId)
    router.push(`/faturamento/cobrancas?${params.toString()}`)
  }

  return (
    <div className="space-y-6">
      {/* Cards sem filtro vêm primeiro */}
      {visivel('financeiro.pendencia-responsavel') && (
        <div>
          {pendencia.erro && !pendencia.dados && (
            <ErroBloco mensagem={pendencia.erro} onTentar={pendencia.recarregar} />
          )}
          {!pendencia.dados && !pendencia.erro && <SkeletonBloco className="h-20" />}
          {pendencia.dados?.pendenciaResponsavelFinanceiro && (
            <FinanceiroPendenciaResponsavelCard
              quantidade={pendencia.dados.pendenciaResponsavelFinanceiro.quantidade}
              href={pendencia.dados.pendenciaResponsavelFinanceiro.href}
              tooltip={tooltipDe('financeiro.pendencia-responsavel')}
            />
          )}
        </div>
      )}

      {algumKpiVisivel && (
        <div>
          {kpis.erro && !kpis.dados && (
            <ErroBloco mensagem={kpis.erro} onTentar={kpis.recarregar} />
          )}
          {!kpis.dados && !kpis.erro && <SkeletonBloco className="h-32" />}
          {kpis.dados?.kpis && (
            <FinanceiroKpis
              dados={kpis.dados.kpis}
              periodo={kpis.dados.filtrosAplicados.periodo}
              visivel={visivel}
              loading={kpis.atualizando}
              headerRight={
                <FinanceiroFiltroInline
                  anosLetivos={anosLetivos}
                  anoId={kpis.anoEfetivo}
                  onAnoChange={(valor) => kpis.setAnoSelecionado(valor || null)}
                  periodo={kpis.periodo}
                  onPeriodoChange={kpis.setPeriodo}
                  tipo={kpis.tipo}
                  onTipoChange={kpis.setTipo}
                />
              }
            />
          )}
          {kpis.erro && kpis.dados && (
            <ErroBloco mensagem={kpis.erro} onTentar={kpis.recarregar} />
          )}
        </div>
      )}

      {visivel('financeiro.visao-global') && (
        <div>
          {visaoGlobal.erro && !visaoGlobal.dados && (
            <ErroBloco mensagem={visaoGlobal.erro} onTentar={visaoGlobal.recarregar} />
          )}
          {!visaoGlobal.dados && !visaoGlobal.erro && <SkeletonBloco className="h-56" />}
          {visaoGlobal.dados?.visaoGlobal && (
            <FinanceiroVisaoGlobalCard
              data={visaoGlobal.dados.visaoGlobal}
              periodo={visaoGlobal.dados.filtrosAplicados.periodo}
              tooltip={tooltipDe('financeiro.visao-global')}
              loading={visaoGlobal.atualizando}
              headerRight={
                <FinanceiroFiltroInline
                  anosLetivos={anosLetivos}
                  anoId={visaoGlobal.anoEfetivo}
                  onAnoChange={(valor) => visaoGlobal.setAnoSelecionado(valor || null)}
                  periodo={visaoGlobal.periodo}
                  onPeriodoChange={visaoGlobal.setPeriodo}
                />
              }
            />
          )}
          {visaoGlobal.erro && visaoGlobal.dados && (
            <ErroBloco mensagem={visaoGlobal.erro} onTentar={visaoGlobal.recarregar} />
          )}
        </div>
      )}

      {visivel('financeiro.grafico-mensal') && (
        <div>
          {grafico.erro && !grafico.dados && (
            <ErroBloco mensagem={grafico.erro} onTentar={grafico.recarregar} />
          )}
          {!grafico.dados && !grafico.erro && <SkeletonBloco className="h-80" />}
          {grafico.dados?.serieMensal && (
            <FinanceiroPrevistoRecebidoChart
              data={grafico.dados.serieMensal}
              periodo="ano"
              tooltip={tooltipDe('financeiro.grafico-mensal')}
              loading={grafico.atualizando}
              headerRight={
                <FinanceiroFiltroInline
                  anosLetivos={anosLetivos}
                  anoId={grafico.anoEfetivo}
                  onAnoChange={(valor) => grafico.setAnoSelecionado(valor || null)}
                  tipo={grafico.tipo}
                  onTipoChange={grafico.setTipo}
                />
              }
            />
          )}
          {grafico.erro && grafico.dados && (
            <ErroBloco mensagem={grafico.erro} onTentar={grafico.recarregar} />
          )}
        </div>
      )}

      {visivel('financeiro.vencidas') && (
        <div>
          {vencidas.erro && !vencidas.dados && (
            <ErroBloco mensagem={vencidas.erro} onTentar={vencidas.recarregar} />
          )}
          {!vencidas.dados && !vencidas.erro && <SkeletonBloco className="h-64" />}
          {vencidas.dados?.vencidas && (
            <FinanceiroVencidasCard
              itens={vencidas.dados.vencidas}
              periodo={vencidas.dados.filtrosAplicados.periodo}
              tooltip={tooltipDe('financeiro.vencidas')}
              loading={vencidas.atualizando}
              onVerTodas={() => navegarParaCobrancas(vencidas.dados, 'vencidas')}
              headerRight={
                <FinanceiroFiltroInline
                  anosLetivos={anosLetivos}
                  anoId={vencidas.anoEfetivo}
                  onAnoChange={(valor) => vencidas.setAnoSelecionado(valor || null)}
                  periodo={vencidas.periodo}
                  onPeriodoChange={vencidas.setPeriodo}
                  tipo={vencidas.tipo}
                  onTipoChange={vencidas.setTipo}
                />
              }
            />
          )}
          {vencidas.erro && vencidas.dados && (
            <ErroBloco mensagem={vencidas.erro} onTentar={vencidas.recarregar} />
          )}
        </div>
      )}

      {visivel('financeiro.proximos-vencimentos') && (
        <div>
          {proximos.erro && !proximos.dados && (
            <ErroBloco mensagem={proximos.erro} onTentar={proximos.recarregar} />
          )}
          {!proximos.dados && !proximos.erro && <SkeletonBloco className="h-64" />}
          {proximos.dados?.proximosVencimentos && (
            <FinanceiroProximosCard
              itens={proximos.dados.proximosVencimentos}
              tooltip={tooltipDe('financeiro.proximos-vencimentos')}
              loading={proximos.atualizando}
              onVerTodas={() => navegarParaCobrancas(proximos.dados, 'a_vencer')}
              headerRight={
                <FinanceiroFiltroInline
                  anosLetivos={anosLetivos}
                  anoId={proximos.anoEfetivo}
                  onAnoChange={(valor) => proximos.setAnoSelecionado(valor || null)}
                  tipo={proximos.tipo}
                  onTipoChange={proximos.setTipo}
                />
              }
            />
          )}
          {proximos.erro && proximos.dados && (
            <ErroBloco mensagem={proximos.erro} onTentar={proximos.recarregar} />
          )}
        </div>
      )}
    </div>
  )
}
