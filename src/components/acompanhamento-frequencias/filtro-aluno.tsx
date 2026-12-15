'use client'

import { useState } from 'react'
import { Check, Search, User, UserRound, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import type { AlunoAcompanhamento } from '@/lib/actions/acompanhamento-frequencias'

type Props = {
  alunos: AlunoAcompanhamento[]
  value: string
  onChange: (alunoId: string) => void
  disabled?: boolean
}

function formatarCpf(cpf: string | null | undefined): string {
  if (!cpf) return ''
  const digitos = cpf.replace(/\D/g, '')
  if (digitos.length !== 11) return cpf
  return `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9)}`
}

function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean)
  if (partes.length === 0) return '?'
  const primeira = partes[0][0] || ''
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : ''
  return (primeira + ultima).toUpperCase()
}

export default function FiltroAluno({ alunos, value, onChange, disabled }: Props) {
  const [open, setOpen] = useState(false)
  const [termo, setTermo] = useState('')

  const selecionado = alunos.find((aluno) => aluno.alunoId === value) ?? null
  const termoNormalizado = termo.trim().toLowerCase()
  const digitos = termo.replace(/\D/g, '')

  const filtrados = termoNormalizado
    ? alunos.filter((aluno) => {
        const nome = aluno.nomeCompleto.toLowerCase()
        if (nome.includes(termoNormalizado)) return true
        if (digitos.length >= 3) {
          return (aluno.cpf || '').replace(/\D/g, '').includes(digitos)
        }
        return false
      })
    : alunos

  function selecionar(alunoId: string) {
    onChange(alunoId)
    setOpen(false)
    setTermo('')
  }

  function limpar() {
    onChange('')
    setOpen(false)
    setTermo('')
  }

  return (
    <div className="relative w-full">
      <Popover
        open={open}
        onOpenChange={(aberto) => {
          setOpen(aberto)
          if (!aberto) setTermo('')
        }}
      >
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            aria-expanded={open}
            aria-label="Filtrar por aluno"
            disabled={disabled}
            className={cn(
              'relative h-9 w-full justify-start overflow-hidden rounded-md border-border bg-card pl-10 text-[14px] font-normal shadow-xs hover:bg-card',
              value ? 'pr-9' : 'pr-3'
            )}
          >
            <User
              className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <span className={cn('truncate', selecionado ? 'text-foreground' : 'text-muted-foreground')}>
              {selecionado?.nomeCompleto || 'Todos os alunos'}
            </span>
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start">
          <Command shouldFilter={false} loop>
            <div className="flex items-center border-b border-border px-3">
              <Search className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <CommandInput
                value={termo}
                onValueChange={setTermo}
                placeholder="Buscar por nome ou CPF..."
                className="h-9 border-0 text-[14px] focus:ring-0"
                autoFocus
              />
            </div>
            <CommandList className="max-h-72">
              <CommandGroup>
                <CommandItem value="todos" onSelect={() => selecionar('')} className="cursor-pointer">
                  <UserRound className="mr-2 h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <span className="text-[14px]">Todos os alunos</span>
                </CommandItem>
              </CommandGroup>

              {filtrados.length === 0 ? (
                <CommandEmpty>Nenhum aluno encontrado para a busca.</CommandEmpty>
              ) : (
                <CommandGroup>
                  {filtrados.map((aluno) => (
                    <CommandItem
                      key={aluno.alunoId}
                      value={aluno.alunoId}
                      onSelect={() => selecionar(aluno.alunoId)}
                      className="cursor-pointer"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[13px] font-bold text-primary">
                          {iniciais(aluno.nomeCompleto)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[15px] font-semibold text-foreground">
                            {aluno.nomeCompleto}
                          </p>
                          <p className="text-[13px] text-muted-foreground">
                            {aluno.cpf ? `CPF: ${formatarCpf(aluno.cpf)}` : 'CPF não informado'}
                            {aluno.numeroChamada !== null ? ` · Nº ${aluno.numeroChamada}` : ''}
                          </p>
                        </div>
                      </div>
                      {value === aluno.alunoId && (
                        <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                      )}
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {value && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Limpar aluno selecionado"
          onClick={limpar}
          disabled={disabled}
          className="absolute right-0.5 top-1/2 z-10 -translate-y-1/2"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </Button>
      )}
    </div>
  )
}
