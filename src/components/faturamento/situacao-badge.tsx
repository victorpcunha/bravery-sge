import { StatusBadge } from '@/components/feedback/status-badge'
import type {
  SincronizacaoAsaas,
  SituacaoMatriculaFat,
  SituacaoMensalidadeDerivada,
  StatusSincronizacaoAsaas,
} from '@/lib/faturamento-tipos'
import { cn } from '@/lib/utils'
import {
  AlertTriangle,
  Ban,
  CalendarClock,
  CheckCircle2,
  CircleDashed,
  Layers,
  Loader2,
  RotateCcw,
  Send,
} from 'lucide-react'

const ROTULO_MENSALIDADE: Record<SituacaoMensalidadeDerivada, string> = {
  pendente: 'Pendente',
  pago: 'Paga',
  cancelado: 'Cancelada',
  isento: 'Isenta',
  vencida: 'Vencida',
}

const STATUS_MENSALIDADE: Record<
  SituacaoMensalidadeDerivada,
  'success' | 'warning' | 'destructive' | 'info' | 'primary' | 'muted'
> = {
  pendente: 'warning',
  pago: 'success',
  cancelado: 'muted',
  isento: 'info',
  vencida: 'destructive',
}

const ROTULO_MATRICULA: Record<SituacaoMatriculaFat, string> = {
  em_dia: 'Em dia',
  pendente: 'Pendente',
  vencida: 'Vencida',
  sem_plano: 'Sem plano',
}

const STATUS_MATRICULA: Record<
  SituacaoMatriculaFat,
  'success' | 'warning' | 'destructive' | 'info' | 'primary' | 'muted'
> = {
  em_dia: 'success',
  pendente: 'warning',
  vencida: 'destructive',
  sem_plano: 'muted',
}

export function MensalidadeBadge({
  situacao,
  className,
}: {
  situacao: SituacaoMensalidadeDerivada
  className?: string
}) {
  return (
    <StatusBadge status={STATUS_MENSALIDADE[situacao]} className={cn(className)}>
      {ROTULO_MENSALIDADE[situacao]}
    </StatusBadge>
  )
}

export function SituacaoMatriculaBadge({
  situacao,
  className,
}: {
  situacao: SituacaoMatriculaFat
  className?: string
}) {
  return (
    <StatusBadge status={STATUS_MATRICULA[situacao]} className={cn(className)}>
      {ROTULO_MATRICULA[situacao]}
    </StatusBadge>
  )
}

const STATUS_SINCRONIZACAO_ASAAS: Record<
  SincronizacaoAsaas,
  'success' | 'warning' | 'destructive' | 'info' | 'primary' | 'muted'
> = {
  nao_enviada: 'muted',
  programada: 'muted',
  preparando: 'info',
  enviada: 'info',
  paga: 'success',
  estornada_chargeback: 'warning',
  erro_sincronizacao: 'destructive',
  removida: 'muted',
}

function IconeSincronizacao({ estado }: { estado: SincronizacaoAsaas }) {
  const cls = 'h-3.5 w-3.5 shrink-0'
  if (estado === 'paga') return <CheckCircle2 className={cls} aria-hidden="true" />
  if (estado === 'programada') return <CalendarClock className={cls} aria-hidden="true" />
  if (estado === 'preparando') return <Loader2 className={`${cls} animate-spin`} aria-hidden="true" />
  if (estado === 'enviada') return <Send className={cls} aria-hidden="true" />
  if (estado === 'erro_sincronizacao') return <AlertTriangle className={cls} aria-hidden="true" />
  if (estado === 'estornada_chargeback') return <RotateCcw className={cls} aria-hidden="true" />
  if (estado === 'removida') return <Ban className={cls} aria-hidden="true" />
  return <CircleDashed className={cls} aria-hidden="true" />
}

export function SincronizacaoAsaasBadge({
  sincronizacao,
  className,
}: {
  sincronizacao: Pick<StatusSincronizacaoAsaas, 'estado' | 'rotulo'>
  className?: string
}) {
  const estado = sincronizacao.estado
  return (
    <StatusBadge status={STATUS_SINCRONIZACAO_ASAAS[estado]} className={cn('gap-1', className)}>
      <IconeSincronizacao estado={estado} />
      {sincronizacao.rotulo}
    </StatusBadge>
  )
}

export function CobrancaAntecipadaBadge({ className }: { className?: string }) {
  return (
    <StatusBadge status="info" className={cn('gap-1', className)}>
      <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      Em cobrança antecipada
    </StatusBadge>
  )
}
