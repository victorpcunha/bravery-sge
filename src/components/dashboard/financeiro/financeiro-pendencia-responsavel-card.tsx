'use client'

import Link from 'next/link'
import { UserX } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { ChartInfoTooltip } from '@/components/dashboard/chart-helpers'

type Props = {
  quantidade: number
  href: string
  tooltip?: string
}

export function FinanceiroPendenciaResponsavelCard({ quantidade, href, tooltip }: Props) {
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-1">
            <CardTitle>Alunos sem responsável financeiro</CardTitle>
            <ChartInfoTooltip text={tooltip} />
          </div>
          <Button asChild variant="outline" size="sm" className="min-h-[44px] sm:min-h-[36px]">
            <Link href={href}>Ver alunos</Link>
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap items-center gap-3">
          <span
            className={
              quantidade > 0
                ? 'text-[36px] font-bold leading-none tabular-nums text-foreground'
                : 'text-[36px] font-bold leading-none tabular-nums text-muted-foreground'
            }
          >
            {quantidade}
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-[15px] font-medium text-foreground">
              <UserX className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              {quantidade === 1 ? 'aluno com matrícula ativa sem responsável financeiro' : 'alunos com matrícula ativa sem responsável financeiro'}
            </p>
            <p className="text-[13px] text-muted-foreground">
              {quantidade === 0
                ? 'Todos os alunos ativos do ano letivo selecionado possuem responsável financeiro definido.'
                : 'Abra a lista para vincular o responsável financeiro diretamente no cadastro do aluno.'}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
