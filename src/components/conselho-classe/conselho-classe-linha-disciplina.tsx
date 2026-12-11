'use client'

import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { TableRow, TableCell } from '@/components/ui/table'
import { CampoPersistido } from '@/components/diario-classe/campo-persistido'
import { cn } from '@/lib/utils'

type Props = {
  disciplina: {
    disciplina_id: string
    nome: string
    frequencia: number | null
    total_faltas: number | null
    media_periodo: number | null
    media_minima: number | null
    nota_conselho: number | null
    parecer: string | null
  }
  onUpdate: (disciplinaId: string, field: 'nota_conselho' | 'parecer', value: string) => Promise<void>
  readonly: boolean
}

export default function ConselhoClasseLinhaDisciplina({ disciplina, onUpdate, readonly }: Props) {
  const mesmoNumero = (a: string, b: string) => {
    const normalizar = (valor: string) => {
      const texto = valor.trim()
      if (texto === '') return null
      const numero = Number.parseFloat(texto.replace(',', '.'))
      return Number.isFinite(numero) ? numero : null
    }
    return normalizar(a) === normalizar(b)
  }

  return (
    <>
      <TableRow className="border-b border-border/60">
        <TableCell className="py-3 px-4 text-[15px] font-medium text-foreground">{disciplina.nome}</TableCell>
        <TableCell className="py-3 px-4 text-[15px] text-center tabular-nums">
          {disciplina.frequencia !== null ? `${disciplina.frequencia}%` : '-'}
        </TableCell>
        <TableCell className="py-3 px-4 text-[15px] text-center tabular-nums">
          {disciplina.total_faltas !== null ? disciplina.total_faltas : '-'}
        </TableCell>
        <TableCell className="py-3 px-4 text-center tabular-nums">
          <span
            className={cn(
              'text-[15px] tabular-nums',
              disciplina.media_periodo !== null && disciplina.media_minima !== null
                ? disciplina.media_periodo >= disciplina.media_minima
                  ? 'font-semibold text-success'
                  : 'font-semibold text-destructive'
                : 'text-foreground'
            )}
          >
            {disciplina.media_periodo !== null ? disciplina.media_periodo.toFixed(2) : '-'}
          </span>
        </TableCell>
        <TableCell className="py-3 px-4">
          <div className="flex justify-center">
            {readonly ? (
              <span className="text-[15px] tabular-nums">{disciplina.nota_conselho?.toFixed(2) ?? '-'}</span>
            ) : (
              <CampoPersistido<string>
                key={`nota_${disciplina.disciplina_id}`}
                chave={`nota_${disciplina.disciplina_id}`}
                valorServidor={
                  disciplina.nota_conselho !== null ? String(disciplina.nota_conselho) : ''
                }
                salvar={async valor => {
                  await onUpdate(disciplina.disciplina_id, 'nota_conselho', valor)
                  return { ok: true, valor }
                }}
                comparar={mesmoNumero}
              >
                {({ valor, atualizar, confirmar, erro }) => (
                  <Input
                    type="text"
                    inputMode="decimal"
                    value={valor}
                    onChange={e => atualizar(e.target.value)}
                    onBlur={confirmar}
                    onKeyDown={e => {
                      if (e.key === 'Enter') confirmar()
                    }}
                    aria-invalid={Boolean(erro)}
                    aria-label={`Nota do conselho de ${disciplina.nome}`}
                    className={cn(
                      'w-20 h-8 text-[14px] text-center tabular-nums',
                      erro && 'border-destructive'
                    )}
                    placeholder="-"
                  />
                )}
              </CampoPersistido>
            )}
          </div>
        </TableCell>
      </TableRow>
      <TableRow className="bg-card/60">
        <TableCell colSpan={5} className="py-2.5 px-4">
          {readonly ? (
            <div className="text-[15px] text-muted-foreground">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground/70">Parecer</span>
              <p className="mt-1">{disciplina.parecer ?? '-'}</p>
            </div>
          ) : (
            <CampoPersistido<string>
              key={`parecer_${disciplina.disciplina_id}`}
              chave={`parecer_${disciplina.disciplina_id}`}
              valorServidor={disciplina.parecer ?? ''}
              salvar={async valor => {
                await onUpdate(disciplina.disciplina_id, 'parecer', valor)
                return { ok: true, valor }
              }}
              comparar={(a, b) => a.trim() === b.trim()}
            >
              {({ valor, atualizar, confirmar, erro }) => (
                <Textarea
                  value={valor}
                  onChange={e => atualizar(e.target.value)}
                  onBlur={confirmar}
                  aria-invalid={Boolean(erro)}
                  aria-label={`Parecer do conselho de ${disciplina.nome}`}
                  className={cn(
                    'h-auto min-h-16 bg-card text-[15px] border-border',
                    erro && 'border-destructive'
                  )}
                  placeholder="Parecer do conselho..."
                />
              )}
            </CampoPersistido>
          )}
        </TableCell>
      </TableRow>
    </>
  )
}
