'use client'

import { useMemo, useState } from 'react'
import { type IndicadoresAvaliados } from '@/lib/actions/painel-pessoa'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { EmptyState } from '@/components/ui/empty-state'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { ClipboardCheck } from 'lucide-react'

type Props = {
  dados: IndicadoresAvaliados | null
  quantidadePeriodos: number
  loading: boolean
  rotuloGrupo?: string
}

type AvaliacaoIndicador = IndicadoresAvaliados['disciplinas'][number]['indicadores'][number]['periodos'][number]

function renderNivel(avaliacao?: AvaliacaoIndicador) {
  const temNivel = Boolean(avaliacao?.nivel_id)
  const labelNivel = avaliacao?.nivel_sigla || avaliacao?.nivel_descricao || '—'

  if (!temNivel) {
    return <span className="text-[14px] text-muted-foreground">—</span>
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex max-w-full cursor-help items-center rounded-sm border border-primary/20 bg-primary/10 px-2 py-0.5 text-[13px] font-medium text-primary whitespace-normal break-words">
          {labelNivel}
        </span>
      </TooltipTrigger>
      {avaliacao?.nivel_descricao && (
        <TooltipContent>
          <p className="text-[13px]">{avaliacao.nivel_descricao}</p>
        </TooltipContent>
      )}
    </Tooltip>
  )
}

export default function CardAvaliacaoIndicadores({
  dados,
  quantidadePeriodos,
  loading,
  rotuloGrupo = 'Disciplina',
}: Props) {
  const [grupoSelecionado, setGrupoSelecionado] = useState('')
  const [periodo, setPeriodo] = useState(1)

  const periodos = useMemo(
    () => Array.from({ length: Math.max(1, quantidadePeriodos || 4) }, (_, i) => i + 1),
    [quantidadePeriodos]
  )

  const grupos = dados?.disciplinas || []
  const grupoSelecionadoEfetivo = grupoSelecionado || grupos[0]?.disciplina_id || ''
  const grupo = grupos.find(g => g.disciplina_id === grupoSelecionadoEfetivo) || null

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full sm:w-[260px]">
          <Label htmlFor="indicadores-grupo" className="mb-1.5 block text-[14px] font-medium text-foreground">
            {rotuloGrupo}
          </Label>
          <Select
            value={grupoSelecionadoEfetivo}
            onValueChange={setGrupoSelecionado}
            disabled={grupos.length === 0}
          >
            <SelectTrigger id="indicadores-grupo">
              <SelectValue placeholder={`Selecione ${rotuloGrupo.toLowerCase()}`} />
            </SelectTrigger>
            <SelectContent>
              {grupos.map(g => (
                <SelectItem key={g.disciplina_id} value={g.disciplina_id}>
                  {g.disciplina_nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="w-full sm:w-[170px]">
          <Label htmlFor="indicadores-periodo" className="mb-1.5 block text-[14px] font-medium text-foreground">
            Período
          </Label>
          <Select value={String(periodo)} onValueChange={v => setPeriodo(Number(v))}>
            <SelectTrigger id="indicadores-periodo">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {periodos.map(p => (
                <SelectItem key={p} value={String(p)}>
                  {p}º Período
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {loading ? (
        <div className="space-y-2" aria-busy="true">
          {[0, 1, 2].map(i => (
            <div key={i} className="h-10 rounded-lg bg-muted animate-pulse" />
          ))}
        </div>
      ) : !dados || grupos.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="Nenhum indicador avaliado"
          description="Não há avaliações por indicadores registradas para esta turma."
        />
      ) : !grupo ? (
        <EmptyState
          icon={ClipboardCheck}
          title="Selecione uma opção"
          description={`Selecione ${rotuloGrupo.toLowerCase()} para consultar os indicadores.`}
        />
      ) : (
        <>
          {/* Mobile/tablet: minicards por indicador */}
          <ul className="space-y-2 md:hidden">
            {grupo.indicadores.map(ind => {
              const avaliacao = ind.periodos.find(p => p.periodo === periodo)
              return (
                <li key={ind.indicador_id} className="space-y-2 rounded-lg border border-border bg-card p-3">
                  <p className="text-[14px] font-medium text-foreground break-words">{ind.descricao}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[12px] font-medium uppercase tracking-wider text-muted-foreground">
                      Nível
                    </span>
                    {renderNivel(avaliacao)}
                  </div>
                  <p className="text-[13px] text-muted-foreground break-words">
                    <span className="font-medium text-foreground">Observação:</span>{' '}
                    {avaliacao?.observacao || '—'}
                  </p>
                </li>
              )
            })}
          </ul>

          {/* Desktop: tabela */}
          <div className="hidden md:block overflow-x-auto rounded-lg border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="bg-muted text-[13px] uppercase tracking-wider text-muted-foreground">Indicador</TableHead>
                  <TableHead className="bg-muted text-[13px] uppercase tracking-wider text-muted-foreground whitespace-nowrap">Nível</TableHead>
                  <TableHead className="bg-muted text-[13px] uppercase tracking-wider text-muted-foreground">Observação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {grupo.indicadores.map((ind, idx) => {
                  const avaliacao = ind.periodos.find(p => p.periodo === periodo)
                  return (
                    <TableRow key={ind.indicador_id} className={idx % 2 === 0 ? 'bg-card' : 'bg-muted/20'}>
                      <TableCell className="whitespace-normal text-[14px] text-foreground break-words">{ind.descricao}</TableCell>
                      <TableCell className="whitespace-normal">
                        {renderNivel(avaliacao)}
                      </TableCell>
                      <TableCell className="whitespace-normal text-[14px] text-foreground break-words">
                        {avaliacao?.observacao || '—'}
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
  )
}
