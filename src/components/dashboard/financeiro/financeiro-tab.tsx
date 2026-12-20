'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, Loader2, RefreshCw, Settings2, School } from 'lucide-react'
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
import { getDashboardFinanceiro } from '@/lib/actions/dashboard-financeiro'
import type {
  DashboardFinanceiroData,
  FiltroTipoCobranca,
} from '@/lib/faturamento-tipos'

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

export function FinanceiroTab({
  schoolId,
  pessoaId,
  visivel,
  onOpenConfig,
}: FinanceiroTabProps) {
  const router = useRouter()
  const { isSuperAdmin } = useAuth()

  const [anosLetivos, setAnosLetivos] = useState<DashboardFinanceiroData['anosLetivos']>([])
  const [anoId, setAnoId] = useState('')
  const [mesReferencia, setMesReferencia] = useState(() => new Date().getMonth() + 1)
  const [tipo, setTipo] = useState<FiltroTipoCobranca>('todas')
  const [dados, setDados] = useState<DashboardFinanceiroData | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [atualizando, setAtualizando] = useState(false)
  const [tentativa, setTentativa] = useState(0)
  const seqRef = useRef(0)

  const algumaVisivel = FINANCEIRO_IDS.some((id) => visivel(id))
  const habilitado = Boolean(schoolId && pessoaId && algumaVisivel)

  useEffect(() => {
    if (!habilitado || !schoolId || !pessoaId) return
    let cancelado = false
    const seq = ++seqRef.current
    // eslint-disable-next-line react-hooks/set-state-in-effect -- indicador de atualização da consulta assíncrona
    setAtualizando(true)

    getDashboardFinanceiro(schoolId, pessoaId, {
      anoLetivoId: anoId || undefined,
      mesReferencia,
      tipo,
    })
      .then((resultado) => {
        if (cancelado || seq !== seqRef.current) return
        setDados(resultado)
        setAnosLetivos(resultado.anosLetivos)
        setErro(null)
        setAnoId((anterior) => {
          const existe = resultado.anosLetivos.some((ano) => ano.id === anterior)
          return existe ? anterior : resultado.filtrosAplicados.anoLetivoId || ''
        })
      })
      .catch((err) => {
        if (cancelado || seq !== seqRef.current) return
        setErro(
          err instanceof Error
            ? err.message
            : 'Não foi possível carregar os dados financeiros'
        )
      })
      .finally(() => {
        if (!cancelado && seq === seqRef.current) setAtualizando(false)
      })

    return () => {
      cancelado = true
    }
  }, [habilitado, schoolId, pessoaId, anoId, mesReferencia, tipo, tentativa])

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

  const carregandoInicial = dados === null && !erro && atualizando

  if (carregandoInicial) {
    return (
      <div className="flex items-center justify-center py-16 text-muted-foreground">
        <Loader2 className="mr-2 h-6 w-6 animate-spin text-primary" aria-hidden="true" />
        <span>Carregando...</span>
      </div>
    )
  }

  if (erro && !dados) {
    return (
      <EmptyState
        icon={AlertTriangle}
        title="Não foi possível carregar os dados financeiros"
        description={erro}
        action={
          <Button variant="outline" onClick={() => setTentativa((valor) => valor + 1)}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Tentar novamente
          </Button>
        }
      />
    )
  }

  if (!dados) {
    return (
      <div className="flex items-center justify-center py-16 text-muted-foreground">
        <Loader2 className="mr-2 h-6 w-6 animate-spin text-primary" aria-hidden="true" />
        <span>Carregando...</span>
      </div>
    )
  }

  if (!dados.anoLetivoSelecionado) {
    return (
      <EmptyState
        icon={School}
        title="Nenhum ano letivo disponível"
        description="Cadastre ou ative um ano letivo para visualizar os dados financeiros."
      />
    )
  }

  const navegarParaCobrancas = (situacao: 'vencidas' | 'a_vencer') => {
    const params = new URLSearchParams()
    params.set('situacao', situacao)
    params.set('tipo', tipo)
    if (dados.filtrosAplicados.anoLetivoId) {
      params.set('ano', dados.filtrosAplicados.anoLetivoId)
    }
    if (isSuperAdmin && schoolId) params.set('escola', schoolId)
    router.push(`/faturamento/cobrancas?${params.toString()}`)
  }

  const anoEfetivo = anoId || dados.filtrosAplicados.anoLetivoId || ''

  return (
    <div className="space-y-6">
      <FinanceiroFiltros
        anosLetivos={anosLetivos.length > 0 ? anosLetivos : dados.anosLetivos}
        anoId={anoEfetivo}
        onAnoChange={setAnoId}
        mesReferencia={mesReferencia}
        onMesChange={setMesReferencia}
        tipo={tipo}
        onTipoChange={setTipo}
      />

      {atualizando && (
        <div
          className="flex items-center gap-2 text-[13px] text-muted-foreground"
          role="status"
          aria-live="polite"
        >
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          <span>Atualizando...</span>
        </div>
      )}

      {erro && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-[14px] text-destructive">
          <span>{erro}</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setTentativa((valor) => valor + 1)}
          >
            Tentar novamente
          </Button>
        </div>
      )}

      {dados.kpis && <FinanceiroKpis dados={dados.kpis} visivel={visivel} />}

      {visivel('financeiro.pendencia-responsavel') && dados.pendenciaResponsavelFinanceiro && (
        <FinanceiroPendenciaResponsavelCard
          quantidade={dados.pendenciaResponsavelFinanceiro.quantidade}
          href={dados.pendenciaResponsavelFinanceiro.href}
          tooltip={tooltipDe('financeiro.pendencia-responsavel')}
        />
      )}

      {visivel('financeiro.grafico-mensal') && dados.serieMensal && (
        <FinanceiroPrevistoRecebidoChart
          data={dados.serieMensal}
          tooltip={tooltipDe('financeiro.grafico-mensal')}
        />
      )}

      {visivel('financeiro.visao-global') && dados.visaoGlobal && (
        <FinanceiroVisaoGlobalCard
          data={dados.visaoGlobal}
          tooltip={tooltipDe('financeiro.visao-global')}
        />
      )}

      {(visivel('financeiro.vencidas') || visivel('financeiro.proximos-vencimentos')) && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {visivel('financeiro.vencidas') && dados.vencidas && (
            <FinanceiroVencidasCard
              itens={dados.vencidas}
              tooltip={tooltipDe('financeiro.vencidas')}
              onVerTodas={() => navegarParaCobrancas('vencidas')}
            />
          )}
          {visivel('financeiro.proximos-vencimentos') && dados.proximosVencimentos && (
            <FinanceiroProximosCard
              itens={dados.proximosVencimentos}
              tooltip={tooltipDe('financeiro.proximos-vencimentos')}
              onVerTodas={() => navegarParaCobrancas('a_vencer')}
            />
          )}
        </div>
      )}
    </div>
  )
}
