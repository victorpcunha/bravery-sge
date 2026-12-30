'use client'

import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import {
  rotuloMotivoDisciplina,
  rotuloMotivoNaoCopia,
  type ResultadoCopiaTurmas,
} from '@/lib/turmas-copia'

type CopiaTurmasResultadoProps = {
  resultado: ResultadoCopiaTurmas
}

export function CopiaTurmasResultado({ resultado }: CopiaTurmasResultadoProps) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-border bg-card p-4">
          <div className="flex items-center gap-2 text-[13px] font-medium text-muted-foreground">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span>Turmas copiadas</span>
          </div>
          <p className="mt-2 text-[28px] font-bold leading-none text-foreground tabular-nums">
            {resultado.totalCopiadas}
          </p>
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <div className="flex items-center gap-2 text-[13px] font-medium text-muted-foreground">
            <AlertTriangle className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
            <span>Turmas não copiadas</span>
          </div>
          <p className="mt-2 text-[28px] font-bold leading-none text-foreground tabular-nums">
            {resultado.totalNaoCopiadas}
          </p>
        </div>
      </div>

      <section className="space-y-2" aria-label="Turmas não copiadas">
        <h3 className="text-[16px] font-semibold text-foreground">Turmas não copiadas</h3>
        {resultado.naoCopiadas.length === 0 ? (
          <p className="text-[14px] text-muted-foreground">Nenhuma turma não copiada.</p>
        ) : (
          <ul className="space-y-2">
            {resultado.naoCopiadas.map((item, index) => (
              <li
                key={`${item.origemId}-${index}`}
                className="rounded-md border border-border bg-card p-3"
              >
                <p className="text-[15px] font-semibold text-foreground break-words">{item.nome}</p>
                <p className="mt-1 flex items-start gap-1.5 text-[13px] text-muted-foreground">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
                  <span className="break-words">
                    {rotuloMotivoNaoCopia(item.motivo)}
                    {item.detalhe ? ` (${item.detalhe})` : ''}
                  </span>
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-2" aria-label="Disciplinas não copiadas">
        <h3 className="text-[16px] font-semibold text-foreground">Disciplinas não copiadas</h3>
        {resultado.disciplinasNaoCopiadas.length === 0 ? (
          <p className="text-[14px] text-muted-foreground">Nenhuma disciplina não copiada.</p>
        ) : (
          <ul className="space-y-2">
            {resultado.disciplinasNaoCopiadas.map((item, index) => (
              <li
                key={`${item.turmaOrigemId}-${item.itemNome}-${index}`}
                className="rounded-md border border-border bg-card p-3"
              >
                <p className="text-[15px] font-medium text-foreground break-words">{item.itemNome}</p>
                <p className="mt-0.5 text-[13px] text-muted-foreground break-words">
                  Turma: {item.turmaNome}
                </p>
                <p className="mt-1 flex items-start gap-1.5 text-[13px] text-muted-foreground">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
                  <span className="break-words">{rotuloMotivoDisciplina(item.motivo)}</span>
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
