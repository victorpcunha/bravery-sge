'use client'

import { useMemo, useState } from 'react'
import { formatarCompetencia, formatarMoeda } from '@/lib/faturamento-calculo'
import type {
  FiltroSituacaoMensalidadePainel,
  FinanceiroMatriculaPainel,
  MensalidadePainel,
} from '@/lib/faturamento-tipos'
import { StatusBadge } from '@/components/feedback/status-badge'
import { MensalidadeBadge } from '@/components/faturamento/situacao-badge'
import { EmptyState } from '@/components/ui/empty-state'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Wallet, AlertCircle, User } from 'lucide-react'

type Props = {
  dados: FinanceiroMatriculaPainel | null
  loading: boolean
  erro?: string | null
  turmaNome: string
  anoLetivoDescricao: string
  onRetry?: () => void
}

const FILTROS: Array<{ value: FiltroSituacaoMensalidadePainel; label: string }> = [
  { value: 'todas', label: 'Todas' },
  { value: 'pagas', label: 'Pagas' },
  { value: 'em_aberto', label: 'Em aberto' },
  { value: 'vencidas', label: 'Vencidas' },
  { value: 'isentas', label: 'Isentas' },
  { value: 'canceladas', label: 'Canceladas' },
]

function formatarData(data: string | null): string {
  if (!data) return '—'
  const d = data.slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return data
  return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`
}

function filtrarMensalidades(
  lista: MensalidadePainel[],
  filtro: FiltroSituacaoMensalidadePainel
): MensalidadePainel[] {
  switch (filtro) {
    case 'pagas':
      return lista.filter(m => m.situacao_derivada === 'pago')
    case 'em_aberto':
      return lista.filter(m => m.situacao_derivada === 'pendente' || m.situacao_derivada === 'vencida')
    case 'vencidas':
      return lista.filter(m => m.situacao_derivada === 'vencida')
    case 'isentas':
      return lista.filter(m => m.situacao_derivada === 'isento')
    case 'canceladas':
      return lista.filter(m => m.situacao_derivada === 'cancelado')
    default:
      return lista
  }
}

function formatarDetalheValor(m: MensalidadePainel): string | null {
  const originalMaior = m.valor_original !== null && m.valor_original > m.valor
  const partes: string[] = []
  if (originalMaior) partes.push(`De ${formatarMoeda(m.valor_original as number)}`)
  if (m.desconto_valor > 0) partes.push(`Desconto ${formatarMoeda(m.desconto_valor)}`)
  return partes.length > 0 ? partes.join(' · ') : null
}

function ResumoFinanceiroItem({
  label,
  value,
  emphasis,
}: {
  label: string
  value: string
  emphasis?: boolean
}) {
  return (
    <div className="min-w-0 rounded-lg border border-border bg-background/60 px-3 py-2.5 sm:px-4 sm:py-3">
      <p className="text-[12px] font-medium text-muted-foreground break-words sm:text-[13px]">{label}</p>
      <p
        className={`mt-1 text-[15px] leading-tight font-bold tabular-nums break-words sm:text-[20px] ${emphasis ? 'text-destructive' : 'text-foreground'}`}
      >
        {value}
      </p>
    </div>
  )
}

export default function AbaFinanceiro({
  dados,
  loading,
  erro,
  turmaNome,
  anoLetivoDescricao,
  onRetry,
}: Props) {
  const [filtro, setFiltro] = useState<FiltroSituacaoMensalidadePainel>('todas')

  const mensalidadesFiltradas = useMemo(() => {
    if (!dados) return []
    return filtrarMensalidades(dados.mensalidades, filtro)
  }, [dados, filtro])

  if (loading) {
    return (
      <div className="space-y-5" aria-busy="true">
        <div className="h-16 rounded-lg bg-muted animate-pulse" />
        <div className="grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-2 lg:grid-cols-5 sm:gap-3">
          {[0, 1, 2, 3, 4].map(i => (
            <div key={i} className="h-[76px] rounded-lg bg-muted animate-pulse" />
          ))}
        </div>
        <div className="space-y-2">
          {[0, 1, 2, 3].map(i => (
            <div key={i} className="h-12 rounded-lg bg-muted animate-pulse" />
          ))}
        </div>
      </div>
    )
  }

  if (erro) {
    return (
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2 text-[14px] text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{erro}</span>
        </div>
        {onRetry && (
          <Button variant="outline" size="sm" onClick={onRetry}>
            Tentar novamente
          </Button>
        )}
      </div>
    )
  }

  if (!dados || !dados.plano || !dados.resumo) {
    return (
      <EmptyState
        icon={Wallet}
        title="Sem plano de cobrança"
        description="Esta matrícula não possui plano de cobrança configurado."
      />
    )
  }

  const { matricula, plano, resumo, mensalidades } = dados
  const turmaLabel = matricula.turma_nome || turmaNome
  const anoLabel = matricula.ano_letivo_descricao || anoLetivoDescricao

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="text-[15px] font-semibold text-foreground break-words">
            Matrícula: {turmaLabel} — {anoLabel}
            {matricula.etapa_nome ? ` · ${matricula.etapa_nome}` : ''}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status="primary">
              Plano {plano.origem === 'padrao' ? 'padrão' : 'individual'}
            </StatusBadge>
            <StatusBadge status={plano.situacao === 'ativo' ? 'success' : 'muted'}>
              {plano.situacao === 'ativo' ? 'Ativo' : 'Encerrado'}
            </StatusBadge>
            {plano.responsavel_nome && (
              <span className="inline-flex min-w-0 items-start gap-1.5 text-[13px] text-muted-foreground">
                <User className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="min-w-0 break-words">Responsável financeiro: {plano.responsavel_nome}</span>
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-2 sm:gap-3 lg:grid-cols-5">
        <ResumoFinanceiroItem label="Valor da mensalidade" value={formatarMoeda(plano.valor_mensalidade)} />
        <ResumoFinanceiroItem label="Previsto" value={formatarMoeda(resumo.previsto)} />
        <ResumoFinanceiroItem label="Pago" value={formatarMoeda(resumo.pago)} />
        <ResumoFinanceiroItem label="Em aberto (a vencer)" value={formatarMoeda(resumo.emAberto)} />
        <ResumoFinanceiroItem label="Vencido" value={formatarMoeda(resumo.vencido)} emphasis={resumo.vencido > 0} />
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h3 className="text-[16px] font-semibold text-foreground">Mensalidades</h3>
          <div className="w-full sm:w-[220px]">
            <Label htmlFor="filtro-situacao-financeiro" className="mb-1.5 block text-[14px] font-medium text-foreground">
              Situação
            </Label>
            <Select value={filtro} onValueChange={v => setFiltro(v as FiltroSituacaoMensalidadePainel)}>
              <SelectTrigger id="filtro-situacao-financeiro">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FILTROS.map(f => (
                  <SelectItem key={f.value} value={f.value}>
                    {f.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {mensalidades.length === 0 ? (
          <EmptyState
            icon={Wallet}
            title="Nenhuma mensalidade gerada"
            description="Este plano ainda não possui mensalidades geradas."
          />
        ) : mensalidadesFiltradas.length === 0 ? (
          <p className="rounded-lg border border-border bg-muted/30 px-4 py-6 text-center text-[14px] text-muted-foreground">
            Nenhuma mensalidade encontrada para a situação selecionada.
          </p>
        ) : (
          <>
            {/* Mobile: lista em cartões */}
            <ul className="space-y-2 md:hidden">
              {mensalidadesFiltradas.map(m => {
                const detalheValor = formatarDetalheValor(m)
                return (
                  <li key={m.id} className="rounded-lg border border-border bg-card p-3 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[14px] font-semibold text-foreground">
                          {formatarCompetencia(m.competencia)}
                        </p>
                        <p className="mt-0.5 text-[12px] text-muted-foreground">
                          Parcela {m.numero_parcela || '—'} · Venc.{' '}
                          <span className="font-mono tabular-nums">{formatarData(m.vencimento)}</span>
                        </p>
                      </div>
                      <div className="min-w-0 shrink-0 text-right">
                        <p className="text-[15px] font-semibold text-foreground tabular-nums">
                          {formatarMoeda(m.valor)}
                        </p>
                        {detalheValor && (
                          <p className="text-[11px] text-muted-foreground tabular-nums break-words">
                            {detalheValor}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <MensalidadeBadge situacao={m.situacao_derivada} />
                      <span className="text-[12px] text-muted-foreground">
                        {m.pago_em
                          ? `Pago em ${formatarData(m.pago_em)}${m.forma_baixa ? ` · ${m.forma_baixa}` : ''}`
                          : 'Sem pagamento'}
                      </span>
                    </div>
                  </li>
                )
              })}
            </ul>

            {/* Desktop: tabela */}
            <div className="hidden md:block overflow-x-auto rounded-lg border border-border">
              <Table className="min-w-[760px]">
                <TableHeader>
                  <TableRow>
                    <TableHead className="bg-muted text-[13px] uppercase tracking-wider text-muted-foreground">Competência</TableHead>
                    <TableHead className="bg-muted text-[13px] uppercase tracking-wider text-muted-foreground">Parcela</TableHead>
                    <TableHead className="bg-muted text-[13px] uppercase tracking-wider text-muted-foreground">Vencimento</TableHead>
                    <TableHead className="bg-muted text-[13px] uppercase tracking-wider text-muted-foreground">Valor</TableHead>
                    <TableHead className="bg-muted text-[13px] uppercase tracking-wider text-muted-foreground">Situação</TableHead>
                    <TableHead className="bg-muted text-[13px] uppercase tracking-wider text-muted-foreground">Pagamento</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mensalidadesFiltradas.map(m => {
                    const detalheValor = formatarDetalheValor(m)
                    return (
                      <TableRow key={m.id}>
                        <TableCell className="whitespace-nowrap font-medium text-foreground">
                          {formatarCompetencia(m.competencia)}
                        </TableCell>
                        <TableCell className="tabular-nums text-muted-foreground">
                          {m.numero_parcela || '—'}
                        </TableCell>
                        <TableCell className="whitespace-nowrap tabular-nums font-mono text-foreground">
                          {formatarData(m.vencimento)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap tabular-nums">
                          <span className="font-medium text-foreground">{formatarMoeda(m.valor)}</span>
                          {detalheValor && (
                            <span className="block text-[12px] text-muted-foreground">{detalheValor}</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <MensalidadeBadge situacao={m.situacao_derivada} />
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-[13px] text-muted-foreground">
                          {m.pago_em
                            ? `${formatarData(m.pago_em)}${m.forma_baixa ? ` · ${m.forma_baixa}` : ''}`
                            : '—'}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
