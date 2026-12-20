'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle, Loader2, UserCheck, UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { FilterBar, FilterField } from '@/components/layout/filter-bar'
import { EmptyState } from '@/components/ui/empty-state'
import { Pagination } from '@/components/ui/pagination'
import { listarAlunosSemResponsavelFinanceiro } from '@/lib/actions/faturamento'
import type { AlunoSemResponsavelFinanceiro } from '@/lib/faturamento-tipos'
import { formatarMoeda, MESES_PT } from '@/lib/faturamento-calculo'

const ITEMS_PER_PAGE = 10

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  schoolId: string | null
  anoLetivoId: string
  turmas: Array<{ id: string; nome: string }>
  turmaInicial?: string | null
  escolaContexto?: string | null
  pessoaId: string | null
  podeEditarUsuarios: boolean
}

function periodoPlano(item: AlunoSemResponsavelFinanceiro): string {
  if (!item.mes_inicial || !item.mes_final) return ''
  return `${MESES_PT[item.mes_inicial - 1]}–${MESES_PT[item.mes_final - 1]}`
}

export function AlunosSemResponsavelDialog({
  open,
  onOpenChange,
  schoolId,
  anoLetivoId,
  turmas,
  turmaInicial,
  escolaContexto,
  pessoaId,
  podeEditarUsuarios,
}: Props) {
  const router = useRouter()
  const [itens, setItens] = useState<AlunoSemResponsavelFinanceiro[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [busca, setBusca] = useState('')
  const [buscaAplicada, setBuscaAplicada] = useState('')
  const [turmaId, setTurmaId] = useState<string>(turmaInicial || '__all__')
  const [page, setPage] = useState(1)
  const seqRef = useRef(0)

  useEffect(() => {
    if (open) {
      setTurmaId(turmaInicial || '__all__')
      setPage(1)
    }
  }, [open, turmaInicial])

  useEffect(() => {
    const timer = setTimeout(() => setBuscaAplicada(busca.trim()), 300)
    return () => clearTimeout(timer)
  }, [busca])

  useEffect(() => {
    setPage(1)
  }, [buscaAplicada, turmaId])

  useEffect(() => {
    if (!open || !schoolId || !anoLetivoId) return
    const seq = ++seqRef.current
    setLoading(true)
    setErro(null)
    listarAlunosSemResponsavelFinanceiro(
      schoolId,
      {
        anoLetivoId,
        turmaId: turmaId !== '__all__' ? turmaId : undefined,
        busca: buscaAplicada || undefined,
      },
      pessoaId
    )
      .then((r) => {
        if (seq !== seqRef.current) return
        setItens(r.itens)
        setTotal(r.total)
      })
      .catch((e: any) => {
        if (seq !== seqRef.current) return
        setErro(e?.message || 'Não foi possível carregar os alunos sem responsável financeiro')
        setItens([])
        setTotal(0)
      })
      .finally(() => {
        if (seq === seqRef.current) setLoading(false)
      })
  }, [open, schoolId, anoLetivoId, turmaId, buscaAplicada, pessoaId])

  const totalPages = Math.max(1, Math.ceil(total / ITEMS_PER_PAGE))
  const paginados = useMemo(() => {
    const inicio = (Math.max(1, page) - 1) * ITEMS_PER_PAGE
    return itens.slice(inicio, inicio + ITEMS_PER_PAGE)
  }, [itens, page])

  const filtrosAtivos = busca.trim() !== '' || turmaId !== '__all__'

  const abrirCadastroAluno = (item: AlunoSemResponsavelFinanceiro) => {
    const params = new URLSearchParams()
    params.set('pendencia', 'sem-responsavel')
    if (escolaContexto) params.set('escola', escolaContexto)
    if (anoLetivoId) params.set('ano', anoLetivoId)
    if (turmaId !== '__all__') params.set('turma', turmaId)
    const retorno = `/faturamento?${params.toString()}`
    const paramsDestino = new URLSearchParams()
    paramsDestino.set('edit', item.aluno_id)
    paramsDestino.set('aba', 'responsaveis')
    paramsDestino.set('retorno', retorno)
    if (escolaContexto) paramsDestino.set('escola', escolaContexto)
    const destino = `/gestao-usuarios/usuarios?${paramsDestino.toString()}`
    onOpenChange(false)
    router.push(destino)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 gap-0 flex flex-col max-h-[90vh] max-w-4xl">
        <DialogHeader className="shrink-0 border-b border-border px-6 py-4">
          <DialogTitle className="font-heading text-[20px] font-semibold">
            Alunos sem responsável financeiro
          </DialogTitle>
          <DialogDescription className="text-[14px] text-muted-foreground">
            Alunos com matrícula ativa no ano letivo selecionado que ainda não possuem responsável financeiro definido.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {!podeEditarUsuarios && (
            <p className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-[13px] text-foreground">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
              Você pode visualizar a lista, mas não tem permissão para editar usuários. Solicite ao gestor o acesso de edição em Usuários para vincular responsáveis.
            </p>
          )}

          <FilterBar
            searchValue={busca}
            onSearchChange={setBusca}
            searchPlaceholder="Buscar aluno por nome..."
            searchLabel="Buscar aluno"
          >
            <FilterField label="Turma">
              <Select value={turmaId} onValueChange={setTurmaId}>
                <SelectTrigger className="w-[200px]">
                  <SelectValue placeholder="Turma" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">Todas as turmas</SelectItem>
                  {turmas.map((t) => (
                    <SelectItem key={t.id} value={t.id}>{t.nome}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FilterField>
          </FilterBar>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin text-primary" aria-hidden="true" />
              <span>Carregando alunos...</span>
            </div>
          ) : erro ? (
            <EmptyState
              icon={AlertTriangle}
              title="Erro ao carregar alunos"
              description={erro}
              action={<Button variant="outline" onClick={() => setBuscaAplicada((b) => b)}>Tentar novamente</Button>}
            />
          ) : total === 0 ? (
            <EmptyState
              icon={UserCheck}
              title={filtrosAtivos ? 'Nenhum aluno encontrado para o filtro' : 'Nenhum aluno sem responsável financeiro'}
              description={
                filtrosAtivos
                  ? 'Ajuste a busca ou a turma para encontrar o aluno desejado.'
                  : 'Todos os alunos com matrícula ativa neste ano letivo possuem responsável financeiro definido.'
              }
            />
          ) : (
            <>
              <div className="hidden overflow-x-auto rounded-lg border border-border md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="sticky left-0 z-10 bg-muted">Aluno</TableHead>
                      <TableHead>Turma</TableHead>
                      <TableHead>Plano de cobrança</TableHead>
                      <TableHead className="text-right">Ação</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginados.map((item) => (
                      <TableRow key={item.aluno_id}>
                        <TableCell className="sticky left-0 z-10 bg-background font-medium text-foreground">
                          {item.aluno_nome}
                        </TableCell>
                        <TableCell className="text-muted-foreground">{item.turma_nome}</TableCell>
                        <TableCell className="text-muted-foreground">
                          {item.plano_id && item.valor_mensalidade !== null ? (
                            <span className="tabular-nums">
                              {formatarMoeda(item.valor_mensalidade)} · {periodoPlano(item)}
                            </span>
                          ) : (
                            'Sem plano'
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={!podeEditarUsuarios}
                            onClick={() => abrirCadastroAluno(item)}
                            title={!podeEditarUsuarios ? 'Requer permissão de edição de Usuários' : undefined}
                          >
                            <UserPlus className="h-4 w-4" aria-hidden="true" />
                            Vincular responsável
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <ul className="space-y-2 md:hidden">
                {paginados.map((item) => (
                  <li key={item.aluno_id} className="rounded-lg border border-border bg-card p-3 space-y-2">
                    <div>
                      <p className="text-[15px] font-semibold text-foreground">{item.aluno_nome}</p>
                      <p className="text-[13px] text-muted-foreground">
                        {item.turma_nome}
                        {item.plano_id && item.valor_mensalidade !== null
                          ? ` · ${formatarMoeda(item.valor_mensalidade)} (${periodoPlano(item)})`
                          : ' · Sem plano'}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="min-h-[44px] w-full"
                      disabled={!podeEditarUsuarios}
                      onClick={() => abrirCadastroAluno(item)}
                    >
                      <UserPlus className="h-4 w-4" aria-hidden="true" />
                      Vincular responsável
                    </Button>
                  </li>
                ))}
              </ul>

              {totalPages > 1 && (
                <Pagination
                  currentPage={page}
                  totalPages={totalPages}
                  totalItems={total}
                  itemsPerPage={ITEMS_PER_PAGE}
                  onPageChange={setPage}
                />
              )}
            </>
          )}
        </div>

        <div className="shrink-0 border-t border-border px-6 py-3 flex justify-end gap-2 bg-muted/30">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Fechar</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
