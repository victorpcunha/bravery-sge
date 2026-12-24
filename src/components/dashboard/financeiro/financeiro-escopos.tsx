'use client'

export function FinanceiroEscopos() {
  return (
    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
      <span>
        <strong className="font-medium text-foreground">Período:</strong> KPIs, Vencidas e Visão global
      </span>
      <span>
        <strong className="font-medium text-foreground">Tipo:</strong> KPIs, gráfico, Vencidas e
        Próximos
      </span>
      <span>
        <strong className="font-medium text-foreground">Visão global:</strong> não muda com o Tipo
      </span>
      <span>
        <strong className="font-medium text-foreground">Gráfico:</strong> sempre os 12 meses
      </span>
      <span>
        <strong className="font-medium text-foreground">Próximos e Pendência:</strong> não mudam com
        o Período
      </span>
    </div>
  )
}
