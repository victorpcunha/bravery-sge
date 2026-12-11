'use client'

import { FilterBar, FilterField } from '@/components/layout/filter-bar'
import { ClickablePill } from '@/components/ui/clickable-pill'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { FiltrosJustificativas } from '@/lib/actions/justificativas-falta'

type Props = {
  isSuperAdmin: boolean
  escolas: { id: string; nome_escola: string }[]
  escolaId: string | null
  onEscolaChange: (id: string) => void
  busca: string
  onBuscaChange: (valor: string) => void
  filtros: Required<FiltrosJustificativas>
  onTipoChange: (tipo: Required<FiltrosJustificativas>['tipo']) => void
  onSituacaoChange: (situacao: Required<FiltrosJustificativas>['situacao']) => void
}

const TIPOS: { value: Required<FiltrosJustificativas>['tipo']; label: string }[] = [
  { value: 'todas', label: 'Todas' },
  { value: 'abonadas', label: 'Abonadas' },
  { value: 'nao_abonadas', label: 'Não abonadas' },
]

const SITUACOES: { value: Required<FiltrosJustificativas>['situacao']; label: string }[] = [
  { value: 'todas', label: 'Todas' },
  { value: 'ativas', label: 'Ativas' },
  { value: 'inativas', label: 'Inativas' },
]

export function JustificativaFiltros({
  isSuperAdmin,
  escolas,
  escolaId,
  onEscolaChange,
  busca,
  onBuscaChange,
  filtros,
  onTipoChange,
  onSituacaoChange,
}: Props) {
  return (
    <FilterBar
      searchValue={busca}
      onSearchChange={onBuscaChange}
      searchPlaceholder="Buscar por descrição"
      searchLabel="Busca"
      searchDebounceMs={250}
      searchClassName="min-w-[260px]"
    >
      {isSuperAdmin && (
        <FilterField label="Unidade Escolar" className="w-full sm:w-[260px]">
          <Select value={escolaId || ''} onValueChange={onEscolaChange}>
            <SelectTrigger aria-label="Unidade Escolar">
              <SelectValue placeholder="Selecione uma escola" />
            </SelectTrigger>
            <SelectContent>
              {escolas.map((escola) => (
                <SelectItem key={escola.id} value={escola.id}>
                  {escola.nome_escola}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FilterField>
      )}

      <FilterField label="Tipo">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Tipo">
          {TIPOS.map((item) => (
            <ClickablePill
              key={item.value}
              label={item.label}
              active={filtros.tipo === item.value}
              onClick={() => onTipoChange(item.value)}
            />
          ))}
        </div>
      </FilterField>

      <FilterField label="Situação">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Situação">
          {SITUACOES.map((item) => (
            <ClickablePill
              key={item.value}
              label={item.label}
              active={filtros.situacao === item.value}
              onClick={() => onSituacaoChange(item.value)}
            />
          ))}
        </div>
      </FilterField>
    </FilterBar>
  )
}
