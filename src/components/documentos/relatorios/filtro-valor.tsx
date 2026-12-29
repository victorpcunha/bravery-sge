'use client'

import { useMemo, useState } from 'react'
import { Check, ChevronsUpDown, Loader2, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { DatePicker } from '@/components/ui/date-picker'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { CampoPublico, FiltroRelatorio, OpcaoFiltro } from '@/lib/relatorios/tipos'
import { cn } from '@/lib/utils'

type Props = {
  campo: CampoPublico | undefined
  filtro: FiltroRelatorio
  opcoes: OpcaoFiltro[]
  carregandoOpcoes: boolean
  erroOpcoes?: string | null
  aoBuscarOpcoes?: (termo: string) => void
  onChange: (filtro: FiltroRelatorio) => void
  disabled?: boolean
  id?: string
}

function normalizarBusca(valor: string): string {
  return valor
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

function filtrarLocal(opcoes: OpcaoFiltro[], busca: string): OpcaoFiltro[] {
  const q = normalizarBusca(busca)
  if (!q) return opcoes
  return opcoes.filter(o => normalizarBusca(o.rotulo).includes(q))
}

function SelecaoUnica({
  opcoes,
  valor,
  onChange,
  carregando,
  erro,
  aoBuscar,
  placeholder = 'Selecione um valor',
  disabled,
  id,
}: {
  opcoes: OpcaoFiltro[]
  valor: string
  onChange: (valor: string) => void
  carregando: boolean
  erro?: string | null
  aoBuscar?: (termo: string) => void
  placeholder?: string
  disabled?: boolean
  id?: string
}) {
  const [aberto, setAberto] = useState(false)
  const [busca, setBusca] = useState('')

  const lista = useMemo(() => {
    if (aoBuscar) return opcoes
    return filtrarLocal(opcoes, busca)
  }, [aoBuscar, opcoes, busca])

  const selecionada = opcoes.find(o => o.valor === valor)
  const rotuloSelecionado = selecionada?.rotulo || valor

  return (
    <Popover open={aberto && !disabled} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={aberto}
          disabled={disabled}
          className={cn(
            'min-h-[40px] w-full justify-between border-border bg-card px-3 font-normal hover:bg-card',
            !valor && 'text-muted-foreground'
          )}
        >
          <span className="truncate">{valor ? rotuloSelecionado : placeholder}</span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] min-w-[260px] p-0" align="start">
        <div className="border-b border-border p-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={busca}
              onChange={e => {
                setBusca(e.target.value)
                aoBuscar?.(e.target.value)
              }}
              placeholder="Buscar..."
              className="h-9 pl-8"
              aria-label="Buscar opções"
            />
          </div>
        </div>
        <div className="max-h-64 overflow-y-auto p-1" role="listbox">
          {carregando ? (
            <div className="flex items-center justify-center gap-2 px-3 py-6 text-[13px] text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Carregando opções...
            </div>
          ) : erro ? (
            <p className="px-3 py-4 text-[13px] text-destructive">{erro}</p>
          ) : lista.length === 0 ? (
            <p className="px-3 py-4 text-center text-[13px] text-muted-foreground">
              Nenhuma opção encontrada.
            </p>
          ) : (
            lista.map(opcao => (
              <button
                key={opcao.valor}
                type="button"
                role="option"
                aria-selected={valor === opcao.valor}
                onClick={() => {
                  onChange(opcao.valor)
                  setAberto(false)
                }}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-[14px] text-foreground outline-none transition-colors hover:bg-accent focus-visible:bg-accent"
              >
                <Check
                  className={cn(
                    'h-4 w-4 shrink-0 text-primary',
                    valor === opcao.valor ? 'opacity-100' : 'opacity-0'
                  )}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 truncate">{opcao.rotulo}</span>
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}

function SelecaoMultipla({
  opcoes,
  valores,
  onChange,
  carregando,
  erro,
  aoBuscar,
  disabled,
  id,
}: {
  opcoes: OpcaoFiltro[]
  valores: string[]
  onChange: (valores: string[]) => void
  carregando: boolean
  erro?: string | null
  aoBuscar?: (termo: string) => void
  disabled?: boolean
  id?: string
}) {
  const [aberto, setAberto] = useState(false)
  const [busca, setBusca] = useState('')

  const lista = useMemo(() => {
    if (aoBuscar) return opcoes
    return filtrarLocal(opcoes, busca)
  }, [aoBuscar, opcoes, busca])

  const selecionadas = valores.map(v => ({
    valor: v,
    rotulo: opcoes.find(o => o.valor === v)?.rotulo || v,
  }))

  const toggle = (valor: string) => {
    onChange(
      valores.includes(valor) ? valores.filter(v => v !== valor) : [...valores, valor]
    )
  }

  return (
    <Popover open={aberto && !disabled} onOpenChange={setAberto}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          aria-expanded={aberto}
          disabled={disabled}
          className={cn(
            'min-h-[40px] w-full justify-between border-border bg-card px-3 font-normal hover:bg-card',
            selecionadas.length === 0 && 'text-muted-foreground'
          )}
        >
          <span className="truncate">
            {selecionadas.length === 0
              ? 'Selecione um ou mais valores'
              : selecionadas.length === 1
                ? selecionadas[0].rotulo
                : `${selecionadas.length} selecionados`}
          </span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] min-w-[260px] p-0" align="start">
        {selecionadas.length > 0 && (
          <div className="flex flex-wrap gap-1 border-b border-border p-2">
            {selecionadas.map(s => (
              <span
                key={s.valor}
                className="inline-flex max-w-full items-center gap-1 rounded-sm bg-accent px-2 py-1 text-[12px] text-accent-foreground"
              >
                <span className="truncate">{s.rotulo}</span>
                <button
                  type="button"
                  onClick={() => toggle(s.valor)}
                  className="shrink-0 rounded-sm text-muted-foreground hover:text-foreground"
                  aria-label={`Remover ${s.rotulo}`}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
        <div className="border-b border-border p-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={busca}
              onChange={e => {
                setBusca(e.target.value)
                aoBuscar?.(e.target.value)
              }}
              placeholder="Buscar..."
              className="h-9 pl-8"
              aria-label="Buscar opções"
            />
          </div>
        </div>
        <div className="max-h-64 overflow-y-auto p-1">
          {carregando ? (
            <div className="flex items-center justify-center gap-2 px-3 py-6 text-[13px] text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Carregando opções...
            </div>
          ) : erro ? (
            <p className="px-3 py-4 text-[13px] text-destructive">{erro}</p>
          ) : lista.length === 0 ? (
            <p className="px-3 py-4 text-center text-[13px] text-muted-foreground">
              Nenhuma opção encontrada.
            </p>
          ) : (
            lista.map(opcao => {
              const checked = valores.includes(opcao.valor)
              return (
                <label
                  key={opcao.valor}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-[14px] text-foreground transition-colors hover:bg-accent"
                >
                  <Checkbox checked={checked} onCheckedChange={() => toggle(opcao.valor)} />
                  <span className="min-w-0 flex-1">{opcao.rotulo}</span>
                </label>
              )
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}

export default function FiltroValor({
  campo,
  filtro,
  opcoes,
  carregandoOpcoes,
  erroOpcoes,
  aoBuscarOpcoes,
  onChange,
  disabled = false,
  id,
}: Props) {
  if (!campo) {
    return (
      <span className="flex min-h-[40px] items-center text-[13px] text-muted-foreground">
        Selecione o campo primeiro
      </span>
    )
  }

  if (filtro.operador === 'esta_vazio' || filtro.operador === 'nao_esta_vazio') {
    return (
      <span className="flex min-h-[40px] items-center text-[13px] text-muted-foreground">
        Nenhum valor necessário
      </span>
    )
  }

  if (filtro.operador === 'contem') {
    return (
      <Input
        id={id}
        value={typeof filtro.valor === 'string' ? filtro.valor : ''}
        onChange={e => onChange({ ...filtro, valor: e.target.value })}
        placeholder="Digite o trecho buscado"
        aria-label="Trecho a ser buscado"
        disabled={disabled}
        className="min-h-[40px]"
      />
    )
  }

  if (filtro.operador === 'entre') {
    if (campo.tipo === 'data') {
      return (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <DatePicker
            value={typeof filtro.valor === 'string' ? filtro.valor : ''}
            onChange={valor => onChange({ ...filtro, valor: valor || '' })}
            placeholder="Data inicial"
            disabled={disabled}
          />
          <DatePicker
            value={filtro.valorAte || ''}
            onChange={valor => onChange({ ...filtro, valorAte: valor || '' })}
            placeholder="Data final"
            disabled={disabled}
          />
        </div>
      )
    }
    return (
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Input
          value={typeof filtro.valor === 'string' ? filtro.valor : ''}
          onChange={e => onChange({ ...filtro, valor: e.target.value })}
          inputMode="decimal"
          placeholder="Valor inicial"
          aria-label="Valor inicial"
          disabled={disabled}
          className="min-h-[40px]"
        />
        <Input
          value={filtro.valorAte || ''}
          onChange={e => onChange({ ...filtro, valorAte: e.target.value })}
          inputMode="decimal"
          placeholder="Valor final"
          aria-label="Valor final"
          disabled={disabled}
          className="min-h-[40px]"
        />
      </div>
    )
  }

  if (filtro.operador === 'dentro') {
    const valores = Array.isArray(filtro.valor) ? filtro.valor : []
    return (
      <SelecaoMultipla
        id={id}
        opcoes={opcoes}
        valores={valores}
        onChange={novos => onChange({ ...filtro, valor: novos })}
        carregando={carregandoOpcoes}
        erro={erroOpcoes}
        aoBuscar={aoBuscarOpcoes}
        disabled={disabled}
      />
    )
  }

  if (campo.tipo === 'referencia' || campo.tipo === 'enum') {
    return (
      <SelecaoUnica
        id={id}
        opcoes={opcoes}
        valor={typeof filtro.valor === 'string' ? filtro.valor : ''}
        onChange={novo => onChange({ ...filtro, valor: novo })}
        carregando={carregandoOpcoes}
        erro={erroOpcoes}
        aoBuscar={aoBuscarOpcoes}
        disabled={disabled}
      />
    )
  }

  if (campo.tipo === 'booleano') {
    return (
      <Select
        value={typeof filtro.valor === 'string' ? filtro.valor : ''}
        onValueChange={valor => onChange({ ...filtro, valor })}
        disabled={disabled}
      >
        <SelectTrigger id={id} className="min-h-[40px] w-full">
          <SelectValue placeholder="Selecione Sim ou Não" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="true">Sim</SelectItem>
          <SelectItem value="false">Não</SelectItem>
        </SelectContent>
      </Select>
    )
  }

  if (campo.tipo === 'data') {
    return (
      <DatePicker
        value={typeof filtro.valor === 'string' ? filtro.valor : ''}
        onChange={valor => onChange({ ...filtro, valor: valor || '' })}
        placeholder="dd/mm/aaaa"
        disabled={disabled}
      />
    )
  }

  if (campo.tipo === 'numero') {
    return (
      <Input
        id={id}
        value={typeof filtro.valor === 'string' ? filtro.valor : ''}
        onChange={e => onChange({ ...filtro, valor: e.target.value })}
        inputMode="decimal"
        placeholder="Digite um número"
        aria-label="Valor numérico"
        disabled={disabled}
        className="min-h-[40px]"
      />
    )
  }

  return (
    <Input
      id={id}
      value={typeof filtro.valor === 'string' ? filtro.valor : ''}
      onChange={e => onChange({ ...filtro, valor: e.target.value })}
      placeholder="Digite o valor"
      aria-label="Valor do filtro"
      disabled={disabled}
      className="min-h-[40px]"
    />
  )
}
