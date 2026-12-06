'use client'

import { useEffect, useRef, useState } from 'react'
import { AlertCircle, Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

export type CelulaAula = {
  key: string
  dia_semana: number
  horario_inicial: string
  horario_final: string
  disciplina_id: string | null
  atividade_complementar_codigo: string | null
  professor_id: string | null
  horario_id: string | null
  disciplina_nome?: string | null
  professor_nome?: string | null
}

export type ItemOption = {
  id: string
  nome: string
}

export type ProfessorOption = {
  id: string
  nome: string
}

type CelulaAulaPopoverProps = {
  cell: CelulaAula
  open: boolean
  onOpenChange: (open: boolean) => void
  itens: ItemOption[]
  tipoItem: 'disciplina' | 'atividade'
  professoresPorItem: (itemId: string) => ProfessorOption[]
  conflito?: string | null
  onAplicar: (next: CelulaAula) => void | Promise<void>
  onRemover: (cell: CelulaAula) => boolean | Promise<boolean>
}

export function CelulaAulaPopover({
  cell,
  open,
  onOpenChange,
  itens,
  tipoItem,
  professoresPorItem,
  conflito,
  onAplicar,
  onRemover,
}: CelulaAulaPopoverProps) {
  const itemDaCelula = cell.disciplina_id || cell.atividade_complementar_codigo
  const [itemId, setItemId] = useState(itemDaCelula)
  const [professorId, setProfessorId] = useState(cell.professor_id)
  const [mostrarProfessor, setMostrarProfessor] = useState(false)
  const [removendo, setRemovendo] = useState(false)
  const professoresRef = useRef(professoresPorItem)

  useEffect(() => {
    professoresRef.current = professoresPorItem
  }, [professoresPorItem])

  useEffect(() => {
    if (!open) return
    const itemAtual = cell.disciplina_id || cell.atividade_complementar_codigo
    const professores = itemAtual ? professoresRef.current(itemAtual) : []
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setItemId(itemAtual)
    setProfessorId(cell.professor_id)
    setMostrarProfessor(professores.length > 1)
  }, [open, cell.disciplina_id, cell.atividade_complementar_codigo, cell.professor_id])

  const professores = itemId ? professoresPorItem(itemId) : []
  const professorAtual = professorId && !professores.some(item => item.id === professorId)
    ? { id: professorId, nome: cell.professor_nome || 'Professor atual' }
    : null
  const professoresDisponiveis = professorAtual ? [...professores, professorAtual] : professores

  const professoresDaCelula = itemDaCelula ? professoresPorItem(itemDaCelula) : []
  const itemSelecionado = itens.find(item => item.id === itemDaCelula)
  const professorDaCelula = professoresDaCelula.find(item => item.id === cell.professor_id)
  const itemNome = itemSelecionado?.nome || cell.disciplina_nome ||
    (tipoItem === 'atividade' ? 'Atividade complementar' : 'Disciplina')
  const professorNome = professorDaCelula?.nome || cell.professor_nome || null

  const itemAtualForaDaLista = itemId && !itens.some(item => item.id === itemId)
    ? {
        id: itemId,
        nome: cell.disciplina_nome || (tipoItem === 'atividade' ? 'Atividade atual' : 'Disciplina atual'),
      }
    : null
  const itensDisponiveis = itemAtualForaDaLista ? [...itens, itemAtualForaDaLista] : itens

  const aplicar = (next: CelulaAula) => {
    void onAplicar(next)
    onOpenChange(false)
  }

  const comItemSelecionado = (value: string): CelulaAula => (
    tipoItem === 'atividade'
      ? { ...cell, disciplina_id: null, atividade_complementar_codigo: value }
      : { ...cell, disciplina_id: value, atividade_complementar_codigo: null }
  )

  const escolherItem = (value: string) => {
    setItemId(value)
    const opcoes = professoresPorItem(value)
    const next = comItemSelecionado(value)

    if (opcoes.length === 1) {
      setProfessorId(opcoes[0].id)
      setMostrarProfessor(false)
      aplicar({ ...next, professor_id: opcoes[0].id })
      return
    }

    if (opcoes.length === 0) {
      setProfessorId(null)
      setMostrarProfessor(false)
      aplicar({ ...next, professor_id: null })
      return
    }

    setProfessorId(null)
    setMostrarProfessor(true)
  }

  const escolherProfessor = (value: string) => {
    setProfessorId(value)
    aplicar({
      ...(itemId ? comItemSelecionado(itemId) : cell),
      professor_id: value,
    })
  }

  const remover = async () => {
    setRemovendo(true)
    const removido = await onRemover(cell)
    setRemovendo(false)
    if (removido) onOpenChange(false)
  }

  const rotuloItem = tipoItem === 'atividade' ? 'Atividade complementar' : 'Disciplina'
  const placeholderItem = tipoItem === 'atividade' ? 'Selecione uma atividade' : 'Selecione a disciplina'

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={tipoItem === 'atividade' ? 'Editar atividade complementar' : 'Editar aula'}
          className={cn(
            'flex min-h-[48px] w-full min-w-0 flex-col justify-center gap-0.5 rounded-sm border px-2 py-1.5 text-left transition-colors',
            itemDaCelula
              ? 'border-border bg-card hover:border-primary/40 hover:bg-accent/5'
              : 'border-dashed border-border/70 bg-background hover:border-primary/40 hover:bg-accent/5',
            conflito && 'border-destructive/40 bg-destructive/5'
          )}
        >
          {itemDaCelula ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="block min-w-0 max-w-full">
                  <span className="block truncate text-[13px] font-medium text-foreground">
                    {itemNome}
                  </span>
                  <span
                    className={cn(
                      'block truncate text-[12px]',
                      professorNome ? 'text-muted-foreground' : 'text-warning'
                    )}
                  >
                    {professorNome || 'Sem professor'}
                  </span>
                </span>
              </TooltipTrigger>
              <TooltipContent className="max-w-[280px] whitespace-normal">
                {itemNome}
                {' • '}
                {professorNome || 'Sem professor'}
              </TooltipContent>
            </Tooltip>
          ) : (
            <span className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
              <Pencil className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Clique para atribuir</span>
            </span>
          )}
          {conflito && (
            <span className="flex items-center gap-1 text-[11px] text-destructive">
              <AlertCircle className="h-3 w-3 shrink-0" />
              <span className="truncate">Conflito de horário</span>
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="w-64 max-w-[calc(100vw-2rem)] p-3"
        align="start"
        side="bottom"
        collisionPadding={12}
      >
        <div className="space-y-3">
          <div className="space-y-1.5">
            <span className="block text-[12px] font-medium text-muted-foreground">{rotuloItem}</span>
            <Select value={itemId || ''} onValueChange={escolherItem}>
              <SelectTrigger size="sm" aria-label={rotuloItem}>
                <SelectValue placeholder={placeholderItem} />
              </SelectTrigger>
              <SelectContent>
                {itensDisponiveis.map(item => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {mostrarProfessor && (
            <div className="space-y-1.5">
              <span className="block text-[12px] font-medium text-muted-foreground">Professor</span>
              <Select value={professorId || ''} onValueChange={escolherProfessor}>
                <SelectTrigger size="sm" aria-label="Professor">
                  <SelectValue placeholder="Selecione o professor" />
                </SelectTrigger>
                <SelectContent>
                  {professoresDisponiveis.map(professor => (
                    <SelectItem key={professor.id} value={professor.id}>
                      {professor.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {conflito && (
            <div className="flex items-start gap-1.5 rounded-sm bg-destructive/5 p-2 text-[12px] text-destructive">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{conflito}</span>
            </div>
          )}

          {itemDaCelula && (
            <div className="flex justify-end border-t border-border pt-2">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Remover aula"
                onClick={remover}
                disabled={removendo}
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
