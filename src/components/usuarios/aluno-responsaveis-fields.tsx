'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, Search, Star, Trash2, UserPlus } from 'lucide-react'
import { FormCard } from '@/components/layout/form-card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ClickablePill } from '@/components/ui/clickable-pill'
import { ConfirmDialog } from '@/components/feedback/confirm-dialog'
import { StatusBadge } from '@/components/feedback/status-badge'
import { EmptyState } from '@/components/ui/empty-state'
import {
  buscarResponsaveis,
  definirResponsavelFinanceiro,
  desvincularResponsavel,
  getVinculosAluno,
  vincularResponsavel,
  type VinculoAlunoResponsavel,
} from '@/lib/actions/people'
import { toast } from 'sonner'

const TIPOS_VINCULO = [
  { value: '2', label: 'Mãe' },
  { value: '1', label: 'Pai' },
  { value: '3', label: 'Responsável Legal' },
]

const TIPOS_VINCULO_LEGADOS: Record<string, string> = {
  '1': 'Pai',
  '2': 'Mãe',
  '3': 'Responsável Legal',
  '4': 'Tutor',
  '5': 'Outro',
}

type ResultadoBusca = {
  id: string
  nome_completo: string
  cpf: string | null
  codigo_pessoa: number
}

export function AlunoResponsaveisFields({
  alunoId,
  schoolId,
  podeEditar,
}: {
  alunoId: string | null | undefined
  schoolId: string | null
  podeEditar: boolean
}) {
  const [vinculos, setVinculos] = useState<VinculoAlunoResponsavel[]>([])
  const [loading, setLoading] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [busca, setBusca] = useState('')
  const [resultados, setResultados] = useState<ResultadoBusca[]>([])
  const [buscando, setBuscando] = useState(false)
  const [selecionado, setSelecionado] = useState<ResultadoBusca | null>(null)
  const [tipoVinculo, setTipoVinculo] = useState('3')
  const [removerAlvo, setRemoverAlvo] = useState<VinculoAlunoResponsavel | null>(null)
  const [financeiroAlvo, setFinanceiroAlvo] = useState<VinculoAlunoResponsavel | null>(null)
  const buscaSeq = useRef(0)

  const carregar = useCallback(async () => {
    if (!alunoId) {
      setVinculos([])
      return
    }
    setLoading(true)
    try {
      setVinculos(await getVinculosAluno(alunoId))
    } catch {
      toast.error('Erro ao carregar responsáveis do aluno')
    } finally {
      setLoading(false)
    }
  }, [alunoId])

  useEffect(() => {
    void carregar()
  }, [carregar])

  useEffect(() => {
    if (!podeEditar) return
    const termo = busca.trim()
    if (termo.length < 2) {
      setResultados([])
      setBuscando(false)
      return
    }
    const seq = ++buscaSeq.current
    setBuscando(true)
    const timer = setTimeout(() => {
      buscarResponsaveis(schoolId, termo)
        .then((lista) => {
          if (buscaSeq.current === seq) setResultados(lista)
        })
        .catch(() => {
          if (buscaSeq.current === seq) setResultados([])
        })
        .finally(() => {
          if (buscaSeq.current === seq) setBuscando(false)
        })
    }, 300)
    return () => clearTimeout(timer)
  }, [busca, schoolId, podeEditar])

  const adicionar = async () => {
    if (!alunoId || !selecionado) return
    setSalvando(true)
    try {
      await vincularResponsavel(selecionado.id, alunoId, {
        tipo_vinculo: tipoVinculo,
        responsavel_financeiro: false,
      })
      toast.success('Responsável vinculado ao aluno')
      setSelecionado(null)
      setBusca('')
      setResultados([])
      setTipoVinculo('3')
      await carregar()
    } catch (e: any) {
      toast.error(e?.message || 'Erro ao vincular responsável')
    } finally {
      setSalvando(false)
    }
  }

  const marcarFinanceiro = async (vinculo: VinculoAlunoResponsavel) => {
    if (!alunoId || vinculo.responsavel_financeiro) return
    setSalvando(true)
    try {
      await definirResponsavelFinanceiro(alunoId, vinculo.responsavel_id)
      toast.success('Responsável financeiro definido')
      setFinanceiroAlvo(null)
      // A ação garante um único responsável financeiro por aluno; atualiza a lista local sem nova ida ao servidor.
      setVinculos((prev) => prev.map((v) => ({
        ...v,
        responsavel_financeiro: v.responsavel_id === vinculo.responsavel_id,
      })))
    } catch (e: any) {
      toast.error(e?.message || 'Erro ao definir responsável financeiro')
    } finally {
      setSalvando(false)
    }
  }

  const solicitarFinanceiro = (vinculo: VinculoAlunoResponsavel) => {
    if (vinculo.responsavel_financeiro) return
    const atual = vinculos.find((v) => v.responsavel_financeiro)
    if (atual && atual.responsavel_id !== vinculo.responsavel_id) {
      setFinanceiroAlvo(vinculo)
    } else {
      void marcarFinanceiro(vinculo)
    }
  }

  const remover = async () => {
    if (!alunoId || !removerAlvo) return
    setSalvando(true)
    try {
      await desvincularResponsavel(removerAlvo.responsavel_id, alunoId)
      toast.success('Vínculo removido')
      setRemoverAlvo(null)
      await carregar()
    } catch (e: any) {
      toast.error(e?.message || 'Erro ao remover vínculo')
    } finally {
      setSalvando(false)
    }
  }

  if (!alunoId) {
    return (
      <FormCard
        title="Responsáveis"
        description="Vínculos entre este aluno e os responsáveis cadastrados na escola."
      >
        <p className="text-[15px] text-muted-foreground">
          Salve o cadastro do aluno antes de vincular responsáveis.
        </p>
      </FormCard>
    )
  }

  const financeiroAtual = vinculos.find((v) => v.responsavel_financeiro)

  return (
    <FormCard
      title="Responsáveis"
      description="Vincule responsáveis já cadastrados e defina no máximo um responsável financeiro para o aluno."
    >
      <div className="space-y-4">
        {!podeEditar && (
          <p className="rounded-md border border-border bg-muted/30 px-3 py-2 text-[13px] text-muted-foreground">
            Você tem permissão apenas de visualização do cadastro de usuários. Para vincular ou alterar o responsável financeiro, solicite acesso de edição ao gestor.
          </p>
        )}

        {podeEditar && (
          <div className="space-y-3 rounded-lg border border-border p-3">
            <div className="space-y-1.5">
              <Label htmlFor="buscar-responsavel-aluno" className="text-[14px] font-medium">
                Buscar responsável cadastrado
              </Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  id="buscar-responsavel-aluno"
                  value={selecionado ? selecionado.nome_completo : busca}
                  onChange={(e) => {
                    setSelecionado(null)
                    setBusca(e.target.value)
                  }}
                  placeholder="Digite o nome (mín. 2 caracteres)"
                  className="pl-9"
                />
              </div>
              {buscando && (
                <p className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Buscando responsáveis...
                </p>
              )}
              {!selecionado && resultados.length > 0 && (
                <ul className="max-h-44 overflow-y-auto rounded-md border border-border">
                  {resultados.map((r) => (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelecionado(r)
                          setResultados([])
                        }}
                        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[14px] hover:bg-muted/60"
                      >
                        <span className="font-medium text-foreground">{r.nome_completo}</span>
                        <span className="text-[13px] text-muted-foreground">
                          {vinculos.some((v) => v.responsavel_id === r.id) ? 'Já vinculado' : 'Selecionar'}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {!selecionado && !buscando && busca.trim().length >= 2 && resultados.length === 0 && (
                <p className="text-[13px] text-muted-foreground">Nenhum responsável encontrado com esse nome.</p>
              )}
            </div>

            {selecionado && (
              <div className="flex flex-wrap items-end gap-3">
                <div className="space-y-1.5">
                  <Label className="text-[14px] font-medium">Parentesco</Label>
                  <div className="flex flex-wrap gap-2" role="group" aria-label="Parentesco">
                    {TIPOS_VINCULO.map((t) => (
                      <ClickablePill
                        key={t.value}
                        label={t.label}
                        active={tipoVinculo === t.value}
                        onClick={() => setTipoVinculo(t.value)}
                      />
                    ))}
                  </div>
                </div>
                <Button type="button" onClick={() => void adicionar()} disabled={salvando}>
                  {salvando ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <UserPlus className="h-4 w-4" aria-hidden="true" />}
                  Vincular ao aluno
                </Button>
              </div>
            )}
          </div>
        )}

        {loading ? (
          <div className="h-10 animate-pulse rounded-lg bg-muted" />
        ) : vinculos.length === 0 ? (
          <EmptyState
            icon={UserPlus}
            title="Nenhum responsável vinculado"
            description="Vincule um responsável já cadastrado para definir o responsável financeiro do aluno."
          />
        ) : (
          <ul className="space-y-2">
            {vinculos.map((v) => {
              const tipoLabel = TIPOS_VINCULO.find((t) => t.value === v.tipo_vinculo)?.label
                || TIPOS_VINCULO_LEGADOS[v.tipo_vinculo]
                || 'Responsável'
              return (
                <li
                  key={v.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[15px] font-semibold text-foreground">{v.responsavel_nome}</span>
                      <StatusBadge status="muted">{tipoLabel}</StatusBadge>
                      {v.responsavel_financeiro && (
                        <StatusBadge status="primary">Responsável financeiro</StatusBadge>
                      )}
                      {!v.responsavel_ativo && (
                        <StatusBadge status="warning">Responsável inativo</StatusBadge>
                      )}
                    </div>
                    {v.responsavel_cpf && (
                      <p className="text-[13px] text-muted-foreground">CPF: {v.responsavel_cpf}</p>
                    )}
                  </div>
                  {podeEditar && (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant={v.responsavel_financeiro ? 'default' : 'outline'}
                        size="sm"
                        disabled={salvando || v.responsavel_financeiro || !v.responsavel_ativo}
                        onClick={() => solicitarFinanceiro(v)}
                        aria-pressed={v.responsavel_financeiro}
                        title={
                          !v.responsavel_ativo
                            ? 'Ative o cadastro do responsável para defini-lo como financeiro'
                            : v.responsavel_financeiro
                              ? 'Já é o responsável financeiro deste aluno'
                              : 'Definir como responsável financeiro'
                        }
                      >
                        <Star className="h-4 w-4" aria-hidden="true" />
                        {v.responsavel_financeiro ? 'Financeiro' : 'Tornar financeiro'}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => setRemoverAlvo(v)}
                        disabled={salvando}
                        aria-label={`Remover vínculo com ${v.responsavel_nome}`}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" aria-hidden="true" />
                      </Button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}

        {!financeiroAtual && vinculos.length > 0 && (
          <p className="rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-[13px] text-foreground">
            Este aluno ainda não possui responsável financeiro definido. Marque um dos vínculos acima para liberar plano de cobrança e envio ao Asaas.
          </p>
        )}
      </div>

      <ConfirmDialog
        open={!!removerAlvo}
        onOpenChange={(open) => { if (!open) setRemoverAlvo(null) }}
        title="Remover vínculo do responsável"
        description={
          removerAlvo?.responsavel_financeiro
            ? 'Este é o responsável financeiro do aluno. Remover o vínculo deixará o aluno sem responsável financeiro, atualizará os planos ativos e poderá cancelar cobranças pendentes já enviadas ao Asaas para reenvio posterior.'
            : 'Tem certeza que deseja remover o vínculo deste responsável com o aluno?'
        }
        confirmLabel="Remover vínculo"
        variant="destructive"
        loading={salvando}
        onConfirm={() => void remover()}
      />

      <ConfirmDialog
        open={!!financeiroAlvo}
        onOpenChange={(open) => { if (!open) setFinanceiroAlvo(null) }}
        title="Alterar responsável financeiro"
        description="Já existe outro responsável financeiro para este aluno. Ao confirmar, o anterior será desmarcado e o novo passará a ser o responsável financeiro. Se houver mensalidades pendentes já enviadas ao Asaas, elas serão canceladas para reenvio ao novo responsável; as pagas serão preservadas."
        confirmLabel="Alterar responsável financeiro"
        loading={salvando}
        onConfirm={() => {
          if (financeiroAlvo) void marcarFinanceiro(financeiroAlvo)
        }}
      />
    </FormCard>
  )
}
