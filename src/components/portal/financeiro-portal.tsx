'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Copy, ExternalLink, Loader2, Receipt, Wallet } from 'lucide-react'
import { PageSection } from '@/components/layout/page-section'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { EmptyState } from '@/components/ui/empty-state'
import { StatusBadge } from '@/components/feedback/status-badge'
import { MensalidadeBadge } from '@/components/faturamento/situacao-badge'
import { usePortal } from '@/components/portal/portal-provider'
import {
  getFinanceiroPortal,
  prepararFaturaPortal,
} from '@/lib/actions/portal-financeiro'
import { formatarCompetencia, formatarMoeda } from '@/lib/faturamento-calculo'
import type {
  EstadoFaturaPortal,
  FinanceiroAlunoPortal,
  MensalidadeFinanceiraPortal,
} from '@/lib/faturamento-tipos'
import { toast } from 'sonner'

function dataBR(iso: string | null) {
  if (!iso) return '—'
  const [y, m, d] = String(iso).slice(0, 10).split('-')
  if (!y || !m || !d) return String(iso)
  return `${d}/${m}/${y}`
}

function rotuloEstadoFatura(estado: EstadoFaturaPortal): {
  label: string
  status: 'success' | 'warning' | 'destructive' | 'info' | 'primary' | 'muted'
} | null {
  if (estado === 'disponivel') return { label: 'Fatura disponível', status: 'success' }
  if (estado === 'preparando') return { label: 'Preparando fatura', status: 'info' }
  if (estado === 'indisponivel_cadastro') return { label: 'Fatura indisponível', status: 'warning' }
  return null
}

export function FinanceiroPortal() {
  const { sessao, aluno, escola } = usePortal()
  const respId = sessao?.responsavel.id
  const alunoId = aluno?.alunoId
  const schoolId = escola?.schoolId

  const [dados, setDados] = useState<FinanceiroAlunoPortal | null>(null)
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [preparandoId, setPreparandoId] = useState<string | null>(null)
  const seqRef = useRef(0)

  const carregar = useCallback(async (silencioso = false) => {
    if (!respId || !alunoId || !schoolId) return
    const seq = ++seqRef.current
    if (!silencioso) {
      setLoading(true)
      setErro(null)
    }
    try {
      const r = await getFinanceiroPortal(respId, alunoId, schoolId)
      if (seq !== seqRef.current) return
      setDados(r)
      setErro(null)
    } catch (e) {
      if (seq !== seqRef.current) return
      if (!silencioso) {
        setDados(null)
        setErro(e instanceof Error ? e.message : 'Não foi possível carregar o Financeiro.')
      }
    } finally {
      if (seq === seqRef.current && !silencioso) setLoading(false)
    }
  }, [respId, alunoId, schoolId])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial do Financeiro
    void carregar()
  }, [carregar])

  useEffect(() => {
    const aoVoltarFoco = () => {
      if (document.visibilityState === 'visible') void carregar(true)
    }
    window.addEventListener('focus', aoVoltarFoco)
    document.addEventListener('visibilitychange', aoVoltarFoco)
    return () => {
      window.removeEventListener('focus', aoVoltarFoco)
      document.removeEventListener('visibilitychange', aoVoltarFoco)
    }
  }, [carregar])

  useEffect(() => {
    if (!dados?.temPreparoEmAndamento) return
    const timer = setInterval(() => {
      if (document.visibilityState === 'hidden') return
      void carregar(true)
    }, 3000)
    return () => clearInterval(timer)
  }, [dados?.temPreparoEmAndamento, carregar])

  const copiarLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url)
      toast.success('Link da fatura copiado')
    } catch {
      toast.error('Não foi possível copiar o link')
    }
  }

  const prepararFatura = async (mensalidadeId: string) => {
    if (!respId || !alunoId || !schoolId) return
    setPreparandoId(mensalidadeId)
    try {
      const r = await prepararFaturaPortal(respId, alunoId, mensalidadeId, schoolId)
      if (r.estado === 'disponivel' && r.invoiceUrl) {
        toast.success('Fatura disponível para pagamento')
      } else if (r.estado === 'preparando') {
        toast.info('Preparando sua fatura. Atualizaremos automaticamente em instantes.')
      } else if (r.estado === 'indisponivel_cadastro') {
        toast.warning('Fatura indisponível. Procure a secretaria da escola.')
      } else {
        toast.error('Não foi possível preparar a fatura agora. Tente novamente em instantes.')
      }
      await carregar(true)
    } catch {
      toast.error('Não foi possível preparar a fatura agora. Tente novamente em instantes.')
    } finally {
      setPreparandoId(null)
    }
  }

  if (!aluno) return null

  if (loading && !dados) {
    return (
      <Card>
        <div className="p-6 space-y-3">
          <div className="h-10 bg-muted rounded-lg animate-pulse" />
          <div className="h-10 bg-muted rounded-lg animate-pulse" />
        </div>
      </Card>
    )
  }

  if (erro && !dados) {
    return (
      <Card>
        <EmptyState
          icon={Receipt}
          title="Não foi possível carregar o Financeiro"
          description={erro}
          action={<Button onClick={() => void carregar()}>Tentar novamente</Button>}
        />
      </Card>
    )
  }

  if (!dados || dados.planos.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={Wallet}
          title="Nenhuma mensalidade cadastrada"
          description={`A escola ainda não gerou cobranças para ${aluno.nome}. Em caso de dúvida, procure a secretaria.`}
        />
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      {dados.planos.map((plano) => (
        <PageSection
          key={plano.id}
          title={`Plano ${plano.origem === 'individual' ? 'individual' : 'padrão'} · ${plano.anoLetivoDescricao}`}
          actions={
            <div className="flex flex-wrap items-center justify-end gap-2 text-[13px] text-muted-foreground">
              {plano.ativoNoAno && <StatusBadge status="primary">Ano vigente</StatusBadge>}
              <span>
                Pago <strong className="text-foreground tabular-nums">{formatarMoeda(plano.totais.pago)}</strong>
              </span>
              <span>
                Em aberto <strong className="text-foreground tabular-nums">{formatarMoeda(plano.totais.emAberto)}</strong>
              </span>
            </div>
          }
        >
          {/* Desktop */}
          <div className="hidden md:block overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Competência</TableHead>
                  <TableHead>Vencimento</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead>Situação</TableHead>
                  <TableHead>Pagamento</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {plano.mensalidades.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="tabular-nums">{formatarCompetencia(m.competencia)}</TableCell>
                    <TableCell className="tabular-nums font-mono">{dataBR(m.vencimento)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatarMoeda(m.valor)}</TableCell>
                    <TableCell>
                      <div className="flex flex-col items-start gap-1">
                        <MensalidadeBadge situacao={m.derivada} />
                        {m.situacao === 'pendente' && (
                          <EstadoFaturaBadge estado={m.fatura.estado} />
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-[13px]">
                      {m.situacao === 'pago' && m.pagoEm
                        ? `${dataBR(m.pagoEm)}${m.formaBaixa ? ` · ${m.formaBaixa}` : ''}`
                        : m.situacao === 'pendente'
                          ? 'Em aberto'
                          : '—'}
                    </TableCell>
                    <TableCell className="text-right">
                      <AcoesMensalidadePortal
                        mensalidade={m}
                        preparando={preparandoId === m.id}
                        onCopiar={copiarLink}
                        onPreparar={prepararFatura}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile */}
          <ul className="md:hidden space-y-3">
            {plano.mensalidades.map((m) => (
              <li key={m.id} className="rounded-lg border border-border p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[15px] font-semibold text-foreground">
                      {formatarCompetencia(m.competencia)}
                    </p>
                    <p className="text-[13px] text-muted-foreground">
                      Vencimento <span className="font-mono tabular-nums">{dataBR(m.vencimento)}</span>
                    </p>
                  </div>
                  <p className="text-[16px] font-semibold tabular-nums text-foreground">
                    {formatarMoeda(m.valor)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <MensalidadeBadge situacao={m.derivada} />
                  {m.situacao === 'pendente' && <EstadoFaturaBadge estado={m.fatura.estado} />}
                </div>
                {(m.situacao === 'pago' || m.situacao === 'pendente') && (
                  <p className="text-[13px] text-muted-foreground">
                    {m.situacao === 'pago' && m.pagoEm
                      ? `Pago em ${dataBR(m.pagoEm)}${m.formaBaixa ? ` · ${m.formaBaixa}` : ''}`
                      : 'Mensalidade em aberto'}
                  </p>
                )}
                <AcoesMensalidadePortal
                  mensalidade={m}
                  preparando={preparandoId === m.id}
                  onCopiar={copiarLink}
                  onPreparar={prepararFatura}
                />
              </li>
            ))}
          </ul>
        </PageSection>
      ))}
      {dados.temPreparoEmAndamento && (
        <p className="text-[13px] text-muted-foreground">
          Existem faturas sendo preparadas. Esta lista será atualizada automaticamente.
        </p>
      )}
    </div>
  )
}

function EstadoFaturaBadge({ estado }: { estado: EstadoFaturaPortal }) {
  const info = rotuloEstadoFatura(estado)
  if (!info) return null
  return <StatusBadge status={info.status}>{info.label}</StatusBadge>
}

function AcoesMensalidadePortal({
  mensalidade: m,
  preparando,
  onCopiar,
  onPreparar,
}: {
  mensalidade: MensalidadeFinanceiraPortal
  preparando: boolean
  onCopiar: (url: string) => Promise<void>
  onPreparar: (id: string) => Promise<void>
}) {
  if (m.situacao !== 'pendente') return null

  if (m.fatura.estado === 'disponivel' && m.fatura.invoiceUrl) {
    return (
      <div className="flex flex-wrap items-center justify-end gap-2 max-md:justify-start">
        <Button asChild variant="outline" className="min-h-[44px]">
          <a href={m.fatura.invoiceUrl} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="h-4 w-4" aria-hidden="true" />
            Abrir fatura
          </a>
        </Button>
        <Button
          type="button"
          variant="outline"
          className="min-h-[44px]"
          onClick={() => void onCopiar(m.fatura.invoiceUrl!)}
        >
          <Copy className="h-4 w-4" aria-hidden="true" />
          Copiar link
        </Button>
      </div>
    )
  }

  if (m.fatura.estado === 'preparando' || preparando) {
    return (
      <div className="flex items-center justify-end gap-2 text-[13px] text-muted-foreground max-md:justify-start">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        Preparando fatura...
      </div>
    )
  }

  if (m.fatura.estado === 'indisponivel_cadastro') {
    return (
      <p className="text-[13px] text-muted-foreground max-w-[230px] md:ml-auto md:text-right">
        Procure a secretaria para regularizar o cadastro financeiro.
      </p>
    )
  }

  if (m.fatura.estado === 'sob_demanda') {
    return (
      <div className="flex justify-end max-md:justify-start">
        <Button
          type="button"
          variant="outline"
          className="min-h-[44px]"
          disabled={preparando}
          onClick={() => void onPreparar(m.id)}
        >
          {preparando ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Receipt className="h-4 w-4" aria-hidden="true" />}
          Preparar fatura
        </Button>
      </div>
    )
  }

  return null
}
