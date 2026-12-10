'use client'

import { useMemo, useState } from 'react'
import { Cake } from 'lucide-react'
import { PageSection } from '@/components/layout/page-section'
import { SearchInput } from '@/components/layout/search-input'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

type Aniversariante = {
  alunoId?: string
  nome: string
  data: string
  turma: string
}

type AniversariantesListProps = {
  data: Aniversariante[]
  className?: string
}

type Ordem = 'asc' | 'desc'

function formatDate(dateStr: string) {
  try {
    const [, month, day] = dateStr.split('-')
    return `${day}/${month}`
  } catch {
    return dateStr
  }
}

function diaDoMes(dateStr: string): number {
  const partes = dateStr.split('-')
  return Number(partes[2]) || 0
}

export function AniversariantesList({ data, className }: AniversariantesListProps) {
  const [open, setOpen] = useState(false)
  const [busca, setBusca] = useState('')
  const [ordem, setOrdem] = useState<Ordem>('asc')

  const ordenadosAsc = useMemo(
    () => [...data].sort((a, b) => diaDoMes(a.data) - diaDoMes(b.data)),
    [data]
  )

  const ordenados = useMemo(
    () => (ordem === 'asc' ? ordenadosAsc : [...ordenadosAsc].reverse()),
    [ordem, ordenadosAsc]
  )

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase('pt-BR')
    if (!termo) return ordenados
    return ordenados.filter((item) =>
      item.nome.toLocaleLowerCase('pt-BR').includes(termo)
    )
  }, [busca, ordenados])

  const top5 = ordenadosAsc.slice(0, 5)

  const handleOpenChange = (value: boolean) => {
    setOpen(value)
    if (!value) {
      setBusca('')
      setOrdem('asc')
    }
  }

  return (
    <>
      <PageSection
        title="Aniversariantes do Mês"
        description="Alunos com matrícula ativa que fazem aniversário este mês"
        className={className}
        actions={
          data.length > 0 ? (
            <Button variant="outline" className="h-10" onClick={() => setOpen(true)}>
              Ver todos
            </Button>
          ) : undefined
        }
      >
        {data.length === 0 ? (
          <EmptyState
            icon={Cake}
            title="Nenhum aniversariante este mês"
            description="Não há alunos com matrícula ativa fazendo aniversário no mês corrente."
          />
        ) : (
          <ul className="divide-y divide-border">
            {top5.map((item, index) => (
              <li
                key={`${item.alunoId ?? item.nome}-${item.data}-${index}`}
                className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0"
              >
                <div className="shrink-0 rounded-lg bg-primary/10 p-1.5">
                  <Cake className="h-4 w-4 text-primary" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-medium text-foreground">
                    {item.nome}
                  </p>
                  <p className="text-[13px] text-muted-foreground">
                    {formatDate(item.data)} — {item.turma}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </PageSection>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="flex max-h-[90vh] flex-col gap-0 p-0 sm:max-w-lg">
          <DialogHeader className="shrink-0 border-b border-border px-6 py-4 pr-12">
            <DialogTitle className="font-heading text-[20px] font-semibold">
              Aniversariantes do Mês
            </DialogTitle>
            <DialogDescription className="text-[14px]">
              Lista completa de alunos com matrícula ativa que fazem aniversário este mês.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-3 border-b border-border px-6 py-4 sm:flex-row sm:items-center">
            <SearchInput
              value={busca}
              onChange={setBusca}
              placeholder="Buscar por nome..."
              className="w-full sm:flex-1"
            />
            <Select value={ordem} onValueChange={(valor) => setOrdem(valor as Ordem)}>
              <SelectTrigger className="h-9 w-full sm:w-52" aria-label="Ordenar por dia do mês">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="asc">Dia (menor primeiro)</SelectItem>
                <SelectItem value="desc">Dia (maior primeiro)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-4">
            {filtrados.length === 0 ? (
              <EmptyState
                icon={Cake}
                title="Nenhum aniversariante encontrado"
                description="Nenhum nome corresponde à busca informada."
              />
            ) : (
              <ul className="divide-y divide-border">
                {filtrados.map((item, index) => (
                  <li
                    key={`${item.alunoId ?? item.nome}-${item.data}-${index}`}
                    className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-medium text-foreground">
                        {item.nome}
                      </p>
                      <p className="text-[13px] text-muted-foreground">{item.turma}</p>
                    </div>
                    <span className="shrink-0 text-[14px] font-semibold tabular-nums text-primary">
                      {formatDate(item.data)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <DialogFooter className="shrink-0 border-t border-border bg-muted/30 px-6 py-3">
            <Button variant="outline" onClick={() => handleOpenChange(false)}>
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
