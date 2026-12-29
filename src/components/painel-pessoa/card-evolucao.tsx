'use client'

import { useMemo, useState } from 'react'
import type { PeriodoAvaliacao, DesempenhoComparativo } from '@/lib/actions/painel-pessoa'
import { useIsMobile } from '@/hooks/use-mobile'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts'

type Props = {
  periodos: PeriodoAvaliacao[]
  comparativos: Array<DesempenhoComparativo | null>
  loading: boolean
}

const TODAS_DISCIPLINAS = 'todas'

export default function CardEvolucao({ periodos, comparativos, loading }: Props) {
  const isMobile = useIsMobile()
  const [compararTurma, setCompararTurma] = useState(false)
  const [disciplinaId, setDisciplinaId] = useState<string>(TODAS_DISCIPLINAS)

  const disciplinas = useMemo(() => {
    const map = new Map<string, string>()
    for (const comp of comparativos) {
      for (const d of comp?.disciplinas || []) {
        if (!map.has(d.disciplina_id)) map.set(d.disciplina_id, d.disciplina_nome)
      }
    }
    return [...map.entries()]
      .map(([id, nome]) => ({ id, nome }))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  }, [comparativos])

  const chartData = useMemo(() => {
    return periodos.map((p, idx) => {
      const comp = comparativos[idx]
      const lista = comp?.disciplinas || []
      const alvo = disciplinaId === TODAS_DISCIPLINAS ? lista : lista.filter(d => d.disciplina_id === disciplinaId)
      const discAluno = alvo.map(d => d.aluno_nota).filter(n => n != null) as number[]
      const discTurma = alvo.map(d => d.turma_media).filter(n => n != null) as number[]

      return {
        periodo: p.label,
        aluno: discAluno.length > 0 ? Math.round((discAluno.reduce((a, b) => a + b, 0) / discAluno.length) * 100) / 100 : null,
        turma: discTurma.length > 0 ? Math.round((discTurma.reduce((a, b) => a + b, 0) / discTurma.length) * 100) / 100 : null,
      }
    })
  }, [periodos, comparativos, disciplinaId])

  const temDados = chartData.some(d => d.aluno != null || d.turma != null)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-end gap-3">
        {disciplinas.length > 1 && (
          <div className="w-full sm:w-[220px]">
            <Label htmlFor="evolucao-disciplina" className="mb-1.5 block text-[14px] font-medium text-foreground">
              Disciplina
            </Label>
            <Select value={disciplinaId} onValueChange={setDisciplinaId}>
              <SelectTrigger id="evolucao-disciplina" size="sm" className="w-full">
                <SelectValue placeholder="Disciplina" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={TODAS_DISCIPLINAS}>Todas as disciplinas</SelectItem>
                {disciplinas.map(d => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <div className="w-full sm:w-[220px]">
          <Label htmlFor="evolucao-comparacao" className="mb-1.5 block text-[14px] font-medium text-foreground">
            Comparação
          </Label>
          <Select value={compararTurma ? 'comparar' : 'geral'} onValueChange={v => setCompararTurma(v === 'comparar')}>
            <SelectTrigger id="evolucao-comparacao" size="sm" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="geral">Média Geral</SelectItem>
              <SelectItem value="comparar">Comparar com a turma</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      {loading ? (
        <div className="h-64 animate-pulse bg-muted rounded-lg" />
      ) : chartData.length === 0 || !temDados ? (
        <p className="text-[14px] text-muted-foreground text-center py-12">
          {disciplinaId === TODAS_DISCIPLINAS
            ? 'Nenhum dado de evolução disponível.'
            : 'Nenhuma nota lançada para esta disciplina nos períodos avaliados.'}
        </p>
      ) : (
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={chartData}
              margin={isMobile ? { top: 5, right: 8, left: 0, bottom: 0 } : { top: 5, right: 20, left: 0, bottom: 5 }}
            >
              <XAxis
                dataKey="periodo"
                tick={{ fontSize: isMobile ? 10 : 11 }}
                tickMargin={isMobile ? 4 : 8}
                interval={isMobile && chartData.length > 6 ? 'preserveStartEnd' : 0}
                tickFormatter={value => {
                  const texto = String(value)
                  return isMobile && texto.length > 7 ? texto.split(' ')[0] : texto
                }}
              />
              <YAxis
                domain={[0, 10]}
                ticks={[0, 5, 10]}
                width={isMobile ? 24 : 36}
                tick={{ fontSize: isMobile ? 10 : 11 }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                contentStyle={{ fontSize: isMobile ? 12 : 13, borderRadius: 8, border: '1px solid var(--border)' }}
                formatter={(value: unknown) => Number(value).toFixed(2)}
              />
              {compararTurma && (
                <Legend
                  verticalAlign="bottom"
                  iconSize={isMobile ? 8 : 10}
                  wrapperStyle={{ fontSize: isMobile ? 11 : 12 }}
                />
              )}
              <Line
                type="monotone"
                dataKey="aluno"
                stroke="var(--chart-1)"
                strokeWidth={2}
                dot={{ r: isMobile ? 3 : 4 }}
                name="Aluno"
              />
              {compararTurma && (
                <Line
                  type="monotone"
                  dataKey="turma"
                  stroke="var(--muted-foreground)"
                  strokeWidth={2}
                  strokeDasharray="5 5"
                  dot={{ r: isMobile ? 3 : 4 }}
                  name="Média da Turma"
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}
