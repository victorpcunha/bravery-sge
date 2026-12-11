'use client'

import { FilterBar, FilterField } from '@/components/layout/filter-bar'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { AlunoFaltas, TurmaFaltas } from '@/lib/actions/faltas-justificadas'

type AnoLetivo = { id: string; descricao: string; status?: string | null }

type Props = {
  isSuperAdmin: boolean
  escolas: { id: string; nome_escola: string }[]
  escolaId: string | null
  onEscolaChange: (id: string) => void
  anos: AnoLetivo[]
  anoLetivoId: string
  onAnoChange: (id: string) => void
  turmas: TurmaFaltas[]
  turmaId: string
  onTurmaChange: (id: string) => void
  alunos: AlunoFaltas[]
  alunoId: string
  onAlunoChange: (id: string) => void
  carregandoTurmas?: boolean
  carregandoAlunos?: boolean
}

export function FaltasFiltros({
  isSuperAdmin,
  escolas,
  escolaId,
  onEscolaChange,
  anos,
  anoLetivoId,
  onAnoChange,
  turmas,
  turmaId,
  onTurmaChange,
  alunos,
  alunoId,
  onAlunoChange,
  carregandoTurmas,
  carregandoAlunos,
}: Props) {
  return (
    <FilterBar>
      {isSuperAdmin && (
        <FilterField label="Unidade Escolar" className="w-full sm:w-[240px]">
          <Select value={escolaId || ''} onValueChange={onEscolaChange}>
            <SelectTrigger aria-label="Unidade Escolar">
              <SelectValue placeholder="Selecione uma escola" />
            </SelectTrigger>
            <SelectContent>
              {escolas.map(escola => (
                <SelectItem key={escola.id} value={escola.id}>
                  {escola.nome_escola}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FilterField>
      )}

      <FilterField label="Ano letivo" className="w-full sm:w-[170px]">
        <Select value={anoLetivoId} onValueChange={onAnoChange}>
          <SelectTrigger aria-label="Ano letivo">
            <SelectValue placeholder="Selecione o ano" />
          </SelectTrigger>
          <SelectContent>
            {anos.map(ano => (
              <SelectItem key={ano.id} value={ano.id}>
                {ano.descricao}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterField>

      <FilterField label="Turma" className="w-full sm:w-[260px]">
        <Select value={turmaId} onValueChange={onTurmaChange} disabled={!anoLetivoId || carregandoTurmas}>
          <SelectTrigger aria-label="Turma">
            <SelectValue placeholder={carregandoTurmas ? 'Carregando...' : 'Selecione uma turma'} />
          </SelectTrigger>
          <SelectContent>
            {turmas.map(turma => (
              <SelectItem key={turma.id} value={turma.id}>
                {turma.nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterField>

      <FilterField label="Aluno" className="w-full sm:w-[260px]">
        <Select
          value={alunoId || 'todos'}
          onValueChange={(valor) => onAlunoChange(valor === 'todos' ? '' : valor)}
          disabled={!turmaId || carregandoAlunos}
        >
          <SelectTrigger aria-label="Aluno">
            <SelectValue placeholder={carregandoAlunos ? 'Carregando...' : 'Todos os alunos'} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os alunos</SelectItem>
            {alunos.map(aluno => (
              <SelectItem key={aluno.aluno_id} value={aluno.aluno_id}>
                {aluno.numero_chamada ? `${aluno.numero_chamada} · ` : ''}
                {aluno.nome_completo}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterField>
    </FilterBar>
  )
}
