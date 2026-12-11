'use client'

import { Ban, Pencil, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { StatusBadge } from '@/components/feedback/status-badge'
import type { JustificativaFalta } from '@/lib/actions/justificativas-falta'

type Props = {
  itens: JustificativaFalta[]
  podeEditar: boolean
  onEditar: (justificativa: JustificativaFalta) => void
  onInativar: (justificativa: JustificativaFalta) => void
  onReativar: (justificativa: JustificativaFalta) => void
}

function tipoBadge(abona: boolean) {
  return abona ? (
    <StatusBadge status="success">Abonada</StatusBadge>
  ) : (
    <StatusBadge status="warning">Não abonada</StatusBadge>
  )
}

function situacaoBadge(ativo: boolean) {
  return ativo ? <StatusBadge status="primary">Ativa</StatusBadge> : <StatusBadge status="muted">Inativa</StatusBadge>
}

export function JustificativaTabela({ itens, podeEditar, onEditar, onInativar, onReativar }: Props) {
  return (
    <>
      <div className="hidden md:block overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted hover:bg-muted">
              <TableHead>Descrição</TableHead>
              <TableHead className="w-[150px]">Tipo</TableHead>
              <TableHead className="w-[130px]">Situação</TableHead>
              <TableHead className="w-[120px] text-right">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {itens.map((item) => (
              <TableRow key={item.id}>
                <TableCell className="text-[15px] font-medium text-foreground">{item.descricao}</TableCell>
                <TableCell>{tipoBadge(item.abona_falta)}</TableCell>
                <TableCell>{situacaoBadge(item.ativo)}</TableCell>
                <TableCell className="text-right">
                  {podeEditar && (
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Editar ${item.descricao}`}
                        title="Editar"
                        onClick={() => onEditar(item)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      {item.ativo ? (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Inativar ${item.descricao}`}
                          title="Inativar"
                          onClick={() => onInativar(item)}
                        >
                          <Ban className="h-4 w-4 text-destructive" />
                        </Button>
                      ) : (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Reativar ${item.descricao}`}
                          title="Reativar"
                          onClick={() => onReativar(item)}
                        >
                          <RotateCcw className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <ul className="md:hidden p-4 flex flex-col gap-3">
        {itens.map((item) => (
          <li key={item.id} className="rounded-lg border border-border bg-card p-4 shadow-xs">
            <p className="text-[15px] font-semibold text-foreground leading-snug">{item.descricao}</p>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              {tipoBadge(item.abona_falta)}
              {situacaoBadge(item.ativo)}
            </div>
            {podeEditar && (
              <div className="flex gap-2 mt-3">
                <Button variant="outline" className="flex-1 min-h-[44px]" onClick={() => onEditar(item)}>
                  <Pencil className="h-4 w-4 mr-2" /> Editar
                </Button>
                {item.ativo ? (
                  <Button
                    variant="outline"
                    className="flex-1 min-h-[44px]"
                    onClick={() => onInativar(item)}
                  >
                    <Ban className="h-4 w-4 mr-2 text-destructive" /> Inativar
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    className="flex-1 min-h-[44px]"
                    onClick={() => onReativar(item)}
                  >
                    <RotateCcw className="h-4 w-4 mr-2" /> Reativar
                  </Button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  )
}
