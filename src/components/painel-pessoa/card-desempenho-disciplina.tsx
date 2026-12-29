'use client'

import { useState } from 'react'
import type { PeriodoAvaliacao, DesempenhoComparativo } from '@/lib/actions/painel-pessoa'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts'

type Props = {
  periodos: PeriodoAvaliacao[]
  comparativos: Array<DesempenhoComparativo | null>
  loading: boolean
}

const CORES_DISCIPLINAS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
]

export default function CardDesempenhoDisciplina({ periodos, comparativos, loading }: Props) {
  const [periodoSelecionado, setPeriodoSelecionado] = useState('')
  const periodo = periodoSelecionado || (periodos[0] ? String(periodos[0].numero) : '')
  const idx = periodos.findIndex(p => String(p.numero) === periodo)
  const desempenho = idx >= 0 ? comparativos[idx] : null

  const itens = (desempenho?.disciplinas || []).map((d, i) => ({
    id: d.disciplina_id,
    nome: d.disciplina_nome,
    nota: d.aluno_nota,
    fill: CORES_DISCIPLINAS[i % CORES_DISCIPLINAS.length],
  }))

  const chartData = itens.map(d => ({
    name: d.nome.length > 12 ? d.nome.slice(0, 12) + '…' : d.nome,
    nota: d.nota ?? 0,
    fill: d.fill,
  }))

  return (
    <div className="space-y-4">
      {periodos.length > 0 && (
        <div className="flex flex-wrap items-end justify-end gap-2">
          <div className="w-full sm:w-[150px]">
            <Label htmlFor="desempenho-periodo" className="mb-1.5 block text-[14px] font-medium text-foreground">
              Período
            </Label>
            <Select value={periodo} onValueChange={setPeriodoSelecionado}>
              <SelectTrigger id="desempenho-periodo" size="sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {periodos.map(p => (
                  <SelectItem key={p.numero} value={String(p.numero)}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      )}
      {loading ? (
        <div className="h-64 animate-pulse bg-muted rounded-lg" />
      ) : itens.length === 0 ? (
        <p className="text-[14px] text-muted-foreground text-center py-12">
          Nenhum dado de desempenho disponível para este período.
        </p>
      ) : (
        <>
          {/* Mobile/tablet: barras horizontais em lista, sem rolagem lateral */}
          <div className="space-y-3 lg:hidden">
            {itens.map(item => {
              const nota = item.nota ?? 0
              const pct = Math.min(100, Math.max(0, (nota / 10) * 100))
              return (
                <div key={item.id} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 text-[13px] font-medium text-foreground break-words">
                      {item.nome}
                    </span>
                    <span className="shrink-0 text-[13px] font-semibold text-foreground tabular-nums">
                      {item.nota != null ? item.nota.toFixed(2) : '—'}
                    </span>
                  </div>
                  <div
                    className="h-2 w-full overflow-hidden rounded-full bg-muted"
                    role="img"
                    aria-label={`${item.nome}: ${item.nota != null ? item.nota.toFixed(2) : 'sem nota'}`}
                  >
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${pct}%`, backgroundColor: item.fill }}
                    />
                  </div>
                </div>
              )
            })}
          </div>

          {/* Desktop: gráfico de barras vertical */}
          <div className="hidden h-64 lg:block">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 5, right: 12, left: 0, bottom: 5 }}>
                <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-15} textAnchor="end" height={50} />
                <YAxis domain={[0, 10]} tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ fontSize: 13, borderRadius: 8, border: '1px solid var(--border)' }}
                  formatter={(value: unknown) => [Number(value).toFixed(2), 'Nota']}
                />
                <Bar dataKey="nota" radius={[4, 4, 0, 0]} maxBarSize={50}>
                  {chartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </div>
  )
}
