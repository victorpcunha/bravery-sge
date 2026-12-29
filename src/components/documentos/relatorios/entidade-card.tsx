'use client'

import { Info, ListChecks } from 'lucide-react'
import { PageSection } from '@/components/layout/page-section'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { EntidadePublica } from '@/lib/relatorios/tipos'

type Props = {
  entidades: EntidadePublica[]
  entidadeAtual: string
  onSelecionar: (entidadeId: string) => void
  disabled?: boolean
}

export default function EntidadeCard({
  entidades,
  entidadeAtual,
  onSelecionar,
  disabled = false,
}: Props) {
  const selecionada = entidades.find(e => e.id === entidadeAtual) || null

  return (
    <PageSection
      title="Tipo de Relatório"
      description="Escolha o assunto principal do relatório. Cada entidade representa um tipo de registro do sistema e define as colunas e os filtros disponíveis."
    >
      <div className="space-y-4">
        <div className="max-w-xl">
          <Label
            htmlFor="relatorio-entidade"
            className="mb-1.5 block text-[14px] font-medium text-foreground"
          >
            Entidade do Relatório <span className="text-destructive">*</span>
          </Label>
          <Select
            value={entidadeAtual}
            onValueChange={onSelecionar}
            disabled={disabled || entidades.length === 0}
          >
            <SelectTrigger id="relatorio-entidade" className="w-full" aria-required="true">
              <SelectValue placeholder="Selecione a entidade do relatório" />
            </SelectTrigger>
            <SelectContent>
              {entidades.map(entidade => (
                <SelectItem key={entidade.id} value={entidade.id}>
                  {entidade.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="rounded-lg border border-border bg-muted/30 p-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
              <Info className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0 space-y-2">
              <p className="text-[14px] font-semibold text-foreground">
                O que é uma entidade?
              </p>
              <p className="text-[14px] leading-relaxed text-muted-foreground">
                É o tipo de informação que o relatório vai listar. Por exemplo, a entidade
                &quot;Alunos Matriculados&quot; gera uma linha para cada matrícula de aluno, com
                dados do aluno, da turma, do ano letivo e da situação da matrícula.
              </p>

              {selecionada ? (
                <div className="mt-3 space-y-2 rounded-md border border-border bg-card p-3">
                  <p className="text-[14px] leading-relaxed text-foreground">
                    <span className="font-semibold">{selecionada.nome}:</span>{' '}
                    {selecionada.descricaoLeiga}
                  </p>
                  {selecionada.exemplos.length > 0 && (
                    <div className="pt-1">
                      <p className="mb-1 flex items-center gap-1.5 text-[13px] font-semibold text-muted-foreground">
                        <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
                        Exemplos de uso
                      </p>
                      <ul className="list-inside list-disc space-y-0.5 text-[13px] text-muted-foreground">
                        {selecionada.exemplos.map(exemplo => (
                          <li key={exemplo}>{exemplo}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-[13px] text-muted-foreground">
                  Selecione uma entidade acima para ver a descrição e exemplos.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </PageSection>
  )
}
