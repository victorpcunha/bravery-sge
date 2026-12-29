'use client'

import { useMemo, useState } from 'react'
import {
  type ContextoPedagogicoTurma,
  type ParecerPainel,
} from '@/lib/actions/painel-pessoa'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ClickablePill } from '@/components/ui/clickable-pill'
import { EmptyState } from '@/components/ui/empty-state'
import { FileText } from 'lucide-react'

type Props = {
  contexto: ContextoPedagogicoTurma
  pareceres: ParecerPainel[]
  loading: boolean
}

export default function CardParecerDescritivo({ contexto, pareceres, loading }: Props) {
  const [disciplinaId, setDisciplinaId] = useState(() =>
    contexto.registroGeralParecer ? '' : contexto.disciplinas[0]?.matriz_disciplina_id || ''
  )
  const [periodosSelecionados, setPeriodosSelecionados] = useState<number[]>([])

  const periodos = useMemo(
    () => Array.from({ length: Math.max(1, contexto.quantidadePeriodosParecer || 4) }, (_, i) => i + 1),
    [contexto.quantidadePeriodosParecer]
  )

  const todosSelecionados = periodos.every(p => periodosSelecionados.includes(p))

  const togglePeriodo = (periodo: number) => {
    setPeriodosSelecionados(prev =>
      prev.includes(periodo)
        ? prev.filter(p => p !== periodo)
        : [...prev, periodo].sort((a, b) => a - b)
    )
  }

  const toggleTodos = () => {
    setPeriodosSelecionados(todosSelecionados ? [] : periodos)
  }

  const pareceresPorPeriodo = useMemo(() => {
    const disciplinaAlvo = contexto.registroGeralParecer ? null : disciplinaId || null
    return periodosSelecionados.map(periodo => ({
      periodo,
      parecer: pareceres.find(
        p => p.periodo === periodo && (p.disciplina_id ?? null) === disciplinaAlvo
      ) || null,
    }))
  }, [pareceres, periodosSelecionados, disciplinaId, contexto.registroGeralParecer])

  const semDisciplinaSelecionada = !contexto.registroGeralParecer && !disciplinaId
  const disciplinaNome = disciplinaId
    ? contexto.disciplinas.find(d => d.matriz_disciplina_id === disciplinaId)?.nome || ''
    : ''

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        {!contexto.registroGeralParecer && (
          <div className="w-full sm:w-[260px]">
            <Label htmlFor="parecer-disciplina" className="mb-1.5 block text-[14px] font-medium text-foreground">
              Disciplina
            </Label>
            <Select value={disciplinaId} onValueChange={setDisciplinaId}>
              <SelectTrigger id="parecer-disciplina">
                <SelectValue placeholder="Selecione uma disciplina" />
              </SelectTrigger>
              <SelectContent>
                {contexto.disciplinas.map(d => (
                  <SelectItem key={d.matriz_disciplina_id} value={d.matriz_disciplina_id}>
                    {d.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        {contexto.registroGeralParecer && (
          <p className="text-[13px] text-muted-foreground">
            Parecer geral do período (sem disciplina).
          </p>
        )}
      </div>

      <div>
        <Label className="mb-1.5 block text-[14px] font-medium text-foreground">Período</Label>
        <div className="flex flex-wrap gap-2">
          <ClickablePill label="Todos" active={todosSelecionados} onClick={toggleTodos} />
          {periodos.map(p => (
            <ClickablePill
              key={p}
              label={`${p}º Período`}
              active={periodosSelecionados.includes(p)}
              onClick={() => togglePeriodo(p)}
            />
          ))}
        </div>
      </div>

      {loading ? (
        <div className="space-y-2" aria-busy="true">
          <div className="h-4 w-40 rounded-md bg-muted animate-pulse" />
          <div className="h-24 rounded-lg bg-muted animate-pulse" />
        </div>
      ) : semDisciplinaSelecionada ? (
        <EmptyState
          icon={FileText}
          title="Selecione uma disciplina"
          description="Escolha uma disciplina para consultar o parecer descritivo do período."
        />
      ) : periodosSelecionados.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="Selecione um período"
          description="Escolha um ou mais períodos para consultar o parecer descritivo."
        />
      ) : (
        <div className="space-y-3">
          {pareceresPorPeriodo.map(({ periodo, parecer }) => (
            <div key={periodo} className="rounded-lg border border-border bg-background/60 p-4">
              <p className="mb-2 flex flex-wrap items-center gap-1.5 text-[13px] font-medium text-muted-foreground">
                <FileText className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                Parecer de {periodo}º Período
                {!contexto.registroGeralParecer && disciplinaNome ? ` · ${disciplinaNome}` : ''}
              </p>
              {parecer?.texto_parecer ? (
                <div
                  className="text-[15px] leading-relaxed text-foreground break-words [&_p]:mb-2 [&_p:last-child]:mb-0 [&_strong]:font-semibold [&_b]:font-semibold [&_em]:italic [&_i]:italic [&_u]:underline [&_ul]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:mb-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:mb-1 [&_h1]:mb-2 [&_h1]:text-[18px] [&_h1]:font-semibold [&_h2]:mb-2 [&_h2]:text-[16px] [&_h2]:font-semibold [&_h3]:mb-2 [&_h3]:text-[15px] [&_h3]:font-semibold"
                  dangerouslySetInnerHTML={{ __html: parecer.texto_parecer }}
                />
              ) : (
                <p className="text-[14px] text-muted-foreground">
                  Nenhum parecer registrado para este período.
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
