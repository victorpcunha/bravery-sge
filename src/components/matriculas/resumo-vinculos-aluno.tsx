import { AlertTriangle, BookOpen, HeartHandshake } from 'lucide-react'
import { FormCard } from '@/components/layout/form-card'
import { StatusBadge } from '@/components/feedback/status-badge'
import type { VinculoAtivoAluno } from '@/lib/matriculas-regras'

function formatarLista(valores: string[]): string {
  if (valores.length === 0) return 'Não informado'
  return valores
    .map((valor) => valor.charAt(0).toUpperCase() + valor.slice(1))
    .join(', ')
}

function ItemVinculo({ vinculo }: { vinculo: VinculoAtivoAluno }) {
  return (
    <li className="rounded-md border border-border bg-card px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 text-[14px] font-semibold text-foreground">
          {vinculo.turmaNome}
        </p>
        <StatusBadge
          status={vinculo.categoria === 'curricular' ? 'primary' : 'info'}
        >
          {vinculo.categoria === 'curricular'
            ? 'Curricular'
            : vinculo.categoria === 'aee'
              ? 'AEE'
              : 'Complementar'}
        </StatusBadge>
      </div>
      <div className="mt-1 grid grid-cols-1 gap-x-3 gap-y-0.5 text-[13px] text-muted-foreground sm:grid-cols-3">
        <p>Turno: {formatarLista(vinculo.turnos)}</p>
        <p>Dias: {formatarLista(vinculo.dias)}</p>
        <p>Etapa: {vinculo.etapaNome || 'Não Aplicável'}</p>
      </div>
    </li>
  )
}

export function ResumoVinculosAluno({
  vinculos,
  conflito,
}: {
  vinculos: VinculoAtivoAluno[]
  conflito?: string | null
}) {
  if (vinculos.length === 0 && !conflito) return null

  const curriculares = vinculos.filter((v) => v.categoria === 'curricular')
  const complementares = vinculos.filter(
    (v) => v.categoria === 'aee' || v.categoria === 'complementar'
  )

  return (
    <FormCard
      title="Vínculos Ativos do Aluno"
      description="Matrículas ativas no ano letivo atual. Turnos e dias não podem se sobrepor."
    >
      {conflito && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-[13px] text-destructive"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{conflito}</p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="space-y-2" aria-labelledby="vinculos-curriculares">
          <h3
            id="vinculos-curriculares"
            className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-wider text-muted-foreground"
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            Escolarização regular
          </h3>
          {curriculares.length > 0 ? (
            <ul className="space-y-2">
              {curriculares.map((v) => <ItemVinculo key={v.matriculaId} vinculo={v} />)}
            </ul>
          ) : (
            <p className="rounded-md border border-dashed border-border px-3 py-2.5 text-[13px] text-muted-foreground">
              Nenhum vínculo curricular ativo.
            </p>
          )}
        </section>

        <section className="space-y-2" aria-labelledby="vinculos-complementares">
          <h3
            id="vinculos-complementares"
            className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-wider text-muted-foreground"
          >
            <HeartHandshake className="h-4 w-4" aria-hidden="true" />
            Atendimento complementar
          </h3>
          {complementares.length > 0 ? (
            <ul className="space-y-2">
              {complementares.map((v) => <ItemVinculo key={v.matriculaId} vinculo={v} />)}
            </ul>
          ) : (
            <p className="rounded-md border border-dashed border-border px-3 py-2.5 text-[13px] text-muted-foreground">
              Nenhum vínculo de AEE ou Atividade Complementar.
            </p>
          )}
        </section>
      </div>
    </FormCard>
  )
}
