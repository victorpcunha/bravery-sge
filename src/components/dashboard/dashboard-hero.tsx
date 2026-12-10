'use client'

import { Settings2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

type DashboardHeroProps = {
  userName: string
  schoolName: string
  anoLetivoDescricao: string | null
  anoLetivoCarregando?: boolean
  onOpenConfig: () => void
  showSchoolSelect?: boolean
  selectedSchoolId?: string | null
  allSchools?: { id: string; nome_escola: string }[]
  onSelectSchool?: (v: string) => void
}

function formatDatePtBr(): string {
  return new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date())
}

export function DashboardHero({
  userName,
  schoolName,
  anoLetivoDescricao,
  anoLetivoCarregando = false,
  onOpenConfig,
  showSchoolSelect = false,
  selectedSchoolId = null,
  allSchools = [],
  onSelectSchool,
}: DashboardHeroProps) {
  const today = formatDatePtBr()
  const capitalizedToday = today.charAt(0).toUpperCase() + today.slice(1)

  return (
    <header
      aria-label="Boas-vindas"
      className="mb-6 border-b border-border pb-5"
    >
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            {capitalizedToday}
          </p>
          <h1 className="mt-2 break-words font-display text-[28px] font-bold leading-tight tracking-tight text-foreground">
            Olá, <span className="text-primary">{userName}</span>
          </h1>

          {schoolName ? (
            <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="font-display text-[18px] font-semibold text-foreground">
                {schoolName}
              </span>
              <span className="text-border" aria-hidden="true">
                •
              </span>
              {anoLetivoCarregando ? (
                <span className="text-[15px] text-muted-foreground">
                  Carregando ano letivo...
                </span>
              ) : anoLetivoDescricao ? (
                <span className="text-[15px] text-muted-foreground">
                  Ano letivo {anoLetivoDescricao}
                </span>
              ) : (
                <span className="text-[15px] text-warning">Nenhum ano letivo ativo</span>
              )}
            </div>
          ) : (
            <p className="mt-2 text-[15px] text-muted-foreground">
              Selecione uma escola para visualizar os dados
            </p>
          )}
        </div>

        <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center lg:w-auto lg:shrink-0">
          {showSchoolSelect && (
            <Select
              value={selectedSchoolId ?? undefined}
              onValueChange={onSelectSchool ?? (() => {})}
            >
              <SelectTrigger className="h-11 w-full bg-card sm:w-64">
                <SelectValue placeholder="Selecione uma escola" />
              </SelectTrigger>
              <SelectContent>
                {allSchools.map((school) => (
                  <SelectItem key={school.id} value={school.id}>
                    {school.nome_escola}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <Button
            type="button"
            variant="outline"
            onClick={onOpenConfig}
            className="h-11 gap-2"
          >
            <Settings2 className="h-4 w-4" aria-hidden="true" />
            Configuração do Dashboard
          </Button>
        </div>
      </div>
    </header>
  )
}
