'use client'

import { PageSection } from '@/components/layout/page-section'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type {
  AlunoUniforme,
  AnoLetivoUniforme,
  TurmaUniforme,
} from '@/lib/uniformes'
import FiltroAlunoUniformes from './filtro-aluno-uniformes'

type Props = {
  isSuperAdmin: boolean
  schools: { id: string; nome_escola: string }[]
  escolaId: string
  onEscolaChange: (escolaId: string) => void
  anos: AnoLetivoUniforme[]
  anoId: string
  onAnoChange: (anoId: string) => void
  turmas: TurmaUniforme[]
  turmaId: string
  onTurmaChange: (turmaId: string) => void
  alunos: AlunoUniforme[]
  alunoId: string
  onAlunoChange: (alunoId: string) => void
  disabled?: boolean
}

export default function EntregaUniformesFiltros({
  isSuperAdmin,
  schools,
  escolaId,
  onEscolaChange,
  anos,
  anoId,
  onAnoChange,
  turmas,
  turmaId,
  onTurmaChange,
  alunos,
  alunoId,
  onAlunoChange,
  disabled,
}: Props) {
  const semEscola = isSuperAdmin && !escolaId
  const anoDisabled = disabled || semEscola
  const turmaDisabled = disabled || semEscola || !anoId
  const alunoDisabled = disabled || !turmaId

  return (
    <PageSection variant="compact" title="Filtros" className="mb-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {isSuperAdmin && (
          <div className="min-w-0 space-y-2">
            <Label>Unidade Escolar</Label>
            <Select value={escolaId} onValueChange={onEscolaChange} disabled={disabled}>
              <SelectTrigger aria-label="Unidade escolar" className="h-10 w-full sm:h-9">
                <SelectValue placeholder="Selecione a unidade escolar" />
              </SelectTrigger>
              <SelectContent>
                {schools.map((school) => (
                  <SelectItem key={school.id} value={school.id}>
                    {school.nome_escola}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="min-w-0 space-y-2">
          <Label>Ano Letivo *</Label>
          <Select value={anoId} onValueChange={onAnoChange} disabled={anoDisabled}>
            <SelectTrigger aria-label="Ano letivo" className="h-10 w-full sm:h-9">
              <SelectValue placeholder="Selecione o ano letivo" />
            </SelectTrigger>
            <SelectContent>
              {anos.map((ano) => (
                <SelectItem key={ano.id} value={ano.id}>
                  {ano.descricao}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="min-w-0 space-y-2">
          <Label>Turma *</Label>
          <Select value={turmaId} onValueChange={onTurmaChange} disabled={turmaDisabled}>
            <SelectTrigger aria-label="Turma" className="h-10 w-full sm:h-9">
              <SelectValue
                placeholder={turmaDisabled ? 'Selecione o ano letivo' : 'Selecione a turma'}
              />
            </SelectTrigger>
            <SelectContent>
              {turmas.map((turma) => (
                <SelectItem key={turma.id} value={turma.id}>
                  {turma.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="min-w-0 space-y-2">
          <Label>Aluno</Label>
          <FiltroAlunoUniformes
            alunos={alunos}
            value={alunoId}
            onChange={onAlunoChange}
            disabled={alunoDisabled}
          />
        </div>
      </div>
    </PageSection>
  )
}
