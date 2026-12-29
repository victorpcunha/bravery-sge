'use client'

import { type Ocorrencia } from '@/lib/actions/painel-pessoa'
import { ScrollArea } from '@/components/ui/scroll-area'
import { StatusBadge } from '@/components/feedback/status-badge'
import { Loader2 } from 'lucide-react'

type Props = {
  ocorrencias: Ocorrencia[]
  loading: boolean
}

const STATUS_TIPO: Record<string, 'success' | 'destructive' | 'warning'> = {
  positiva: 'success',
  negativa: 'destructive',
  disciplinar: 'destructive',
  pedagogica: 'warning',
}

const ROTULO_TIPO: Record<string, string> = {
  positiva: 'Positiva',
  negativa: 'Negativa',
  pedagogica: 'Pedagógica',
  disciplinar: 'Disciplinar',
}

function statusTipo(tipo: string): 'success' | 'destructive' | 'warning' | 'muted' {
  return STATUS_TIPO[tipo] || 'muted'
}

function rotuloTipo(tipo: string): string {
  if (ROTULO_TIPO[tipo]) return ROTULO_TIPO[tipo]
  if (!tipo) return '—'
  return tipo.charAt(0).toUpperCase() + tipo.slice(1)
}

export default function CardOcorrencias({ ocorrencias, loading }: Props) {
  if (loading) {
    return (
      <div className="flex items-center gap-2 py-2" aria-busy="true">
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-hidden="true" />
        <span className="text-[14px] text-muted-foreground">Carregando ocorrências...</span>
      </div>
    )
  }

  if (ocorrencias.length === 0) {
    return <p className="text-[14px] text-muted-foreground">Nenhuma ocorrência registrada.</p>
  }

  return (
    <ScrollArea className="max-h-64">
      <div className="space-y-2 pr-2">
        {ocorrencias.map(o => (
          <div key={o.id} className="rounded-lg border border-border p-3 text-[14px] space-y-1">
            <div className="flex items-center justify-between gap-2">
              <StatusBadge status={statusTipo(o.tipo)}>
                {rotuloTipo(o.tipo)}
              </StatusBadge>
              <span className="text-[13px] text-muted-foreground tabular-nums">
                {new Date(o.data_ocorrencia).toLocaleDateString('pt-BR')}
              </span>
            </div>
            {o.titulo && (
              <p className="text-[14px] font-semibold text-foreground">{o.titulo}</p>
            )}
            <p className="text-[14px]">{o.descricao}</p>
            {o.turma_nome && (
              <p className="text-[13px] text-muted-foreground">Turma: {o.turma_nome}</p>
            )}
          </div>
        ))}
      </div>
    </ScrollArea>
  )
}
