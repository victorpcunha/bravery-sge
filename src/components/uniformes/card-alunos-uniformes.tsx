'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertCircle, Search, Users } from 'lucide-react'
import { toast } from 'sonner'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import {
  excluirEntregaUniforme,
  listarEntregasAluno,
  registrarEntregaUniforme,
} from '@/lib/actions/uniformes'
import {
  MENSAGENS_UNIFORME,
  validarEntregaUniforme,
  type AlunoUniforme,
  type EntregaUniforme,
  type GrupoTamanhoUniforme,
  type TamanhoCalca,
  type TamanhoCamisa,
} from '@/lib/uniformes'
import EditarEntregaDialog from './editar-entrega-dialog'
import EntregaUniformeForm, {
  type ErrosFormularioUniforme,
  type ValoresFormularioUniforme,
} from './entrega-uniforme-form'
import HistoricoEntregas from './historico-entregas'
import {
  useFilaTamanhoUniforme,
  type AtualizacaoTamanhosAluno,
} from './use-fila-tamanho-uniforme'

type HistoricoEstado = {
  entregas: EntregaUniforme[]
  loading: boolean
  erro: string | null
  carregado: boolean
}

type Props = {
  schoolId: string
  anoLetivoId: string
  turmaId: string
  pessoaId: string
  alunos: AlunoUniforme[]
  totalAlunosTurma: number
  temFiltroAluno: boolean
  onLimparFiltro: () => void
  podeCriar: boolean
  podeEditar: boolean
  podeExcluir: boolean
  hasLoadedOnce: boolean
  refreshing: boolean
  erro: string | null
  onRecarregar: () => Promise<void>
  onTamanhosAtualizados: (alunoId: string, atualizacao: AtualizacaoTamanhosAluno) => void
}

function parseQuantidade(valor: string): number {
  const limpo = valor.trim()
  if (limpo === '') return 0
  if (!/^\d+$/.test(limpo)) return Number.NaN
  return Number(limpo)
}

function formularioInicial(aluno: AlunoUniforme): ValoresFormularioUniforme {
  return {
    camisaTamanho: aluno.camisaTamanho || '',
    camisaQuantidade: '0',
    calcaTamanho: aluno.calcaTamanho || '',
    calcaQuantidade: '0',
  }
}

function mapearErros(mensagem: string): ErrosFormularioUniforme {
  if (
    mensagem === MENSAGENS_UNIFORME.camisaObrigatoria ||
    mensagem === MENSAGENS_UNIFORME.camisaInvalida
  ) {
    return { camisa: mensagem }
  }
  if (
    mensagem === MENSAGENS_UNIFORME.calcaObrigatoria ||
    mensagem === MENSAGENS_UNIFORME.calcaInvalida
  ) {
    return { calca: mensagem }
  }
  return { geral: mensagem }
}

function SkeletonLista() {
  return (
    <div className="space-y-3 p-4 sm:p-6" aria-hidden="true">
      <div className="h-16 w-full animate-pulse rounded-lg bg-muted" />
      <div className="h-16 w-full animate-pulse rounded-lg bg-muted" />
      <div className="h-16 w-full animate-pulse rounded-lg bg-muted" />
    </div>
  )
}

export default function CardAlunosUniformes({
  schoolId,
  anoLetivoId,
  turmaId,
  pessoaId,
  alunos,
  totalAlunosTurma,
  temFiltroAluno,
  onLimparFiltro,
  podeCriar,
  podeEditar,
  podeExcluir,
  hasLoadedOnce,
  refreshing,
  erro,
  onRecarregar,
  onTamanhosAtualizados,
}: Props) {
  const [alunoExpandidoId, setAlunoExpandidoId] = useState('')
  const [formulario, setFormulario] = useState<ValoresFormularioUniforme | null>(null)
  const [erros, setErros] = useState<ErrosFormularioUniforme>({})
  const [salvando, setSalvando] = useState(false)
  const [historicos, setHistoricos] = useState<Record<string, HistoricoEstado>>({})
  const [entregaEditando, setEntregaEditando] = useState<EntregaUniforme | null>(null)

  const historicoRef = useRef<Record<string, HistoricoEstado>>({})
  const seqHistoricoRef = useRef<Record<string, number>>({})

  const { agendar, aguardarTudo } = useFilaTamanhoUniforme({
    schoolId,
    pessoaId,
    onTamanhosAtualizados,
    onReverterFormulario: (alunoRevertido, grupo, tamanhoAnterior) => {
      if (alunoRevertido !== alunoExpandidoId) return
      setFormulario((prev) => {
        if (!prev) return prev
        return grupo === 'camisa'
          ? { ...prev, camisaTamanho: tamanhoAnterior }
          : { ...prev, calcaTamanho: tamanhoAnterior }
      })
    },
  })

  const carregarHistorico = useCallback(
    async (alunoId: string, forcar = false) => {
      const cache = historicoRef.current[alunoId]
      if (!forcar && cache?.carregado && !cache.erro) return

      const seq = (seqHistoricoRef.current[alunoId] || 0) + 1
      seqHistoricoRef.current[alunoId] = seq
      setHistoricos((prev) => ({
        ...prev,
        [alunoId]: {
          entregas: prev[alunoId]?.entregas || cache?.entregas || [],
          loading: true,
          erro: null,
          carregado: prev[alunoId]?.carregado || cache?.carregado || false,
        },
      }))

      try {
        const lista = await listarEntregasAluno({
          schoolId,
          anoLetivoId,
          alunoId,
          pessoaId,
        })
        if (seqHistoricoRef.current[alunoId] !== seq) return
        const estado: HistoricoEstado = {
          entregas: lista,
          loading: false,
          erro: null,
          carregado: true,
        }
        historicoRef.current[alunoId] = estado
        setHistoricos((prev) => ({ ...prev, [alunoId]: estado }))
      } catch (err) {
        if (seqHistoricoRef.current[alunoId] !== seq) return
        const mensagem = err instanceof Error ? err.message : 'Erro ao carregar histórico'
        const estado: HistoricoEstado = {
          entregas: historicoRef.current[alunoId]?.entregas || [],
          loading: false,
          erro: mensagem,
          carregado: true,
        }
        historicoRef.current[alunoId] = estado
        setHistoricos((prev) => ({ ...prev, [alunoId]: estado }))
      }
    },
    [schoolId, anoLetivoId, pessoaId]
  )

  function handleAccordionChange(valor: string) {
    setAlunoExpandidoId(valor)
    setErros({})
    if (!valor) {
      setFormulario(null)
      return
    }
    const aluno = alunos.find((item) => item.alunoId === valor)
    if (!aluno) {
      setFormulario(null)
      return
    }
    setFormulario(formularioInicial(aluno))
    void carregarHistorico(valor)
  }

  useEffect(() => {
    if (!alunoExpandidoId) return
    const aluno = alunos.find((item) => item.alunoId === alunoExpandidoId)
    if (!aluno) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sincroniza tamanho padrão após recarga/edição
    setFormulario((prev) => {
      if (!prev) return prev
      const camisa = aluno.camisaTamanho || ''
      const calca = aluno.calcaTamanho || ''
      const atualizarCamisa = prev.camisaQuantidade === '0' && prev.camisaTamanho !== camisa
      const atualizarCalca = prev.calcaQuantidade === '0' && prev.calcaTamanho !== calca
      if (!atualizarCamisa && !atualizarCalca) return prev
      return {
        ...prev,
        camisaTamanho: atualizarCamisa ? camisa : prev.camisaTamanho,
        calcaTamanho: atualizarCalca ? calca : prev.calcaTamanho,
      }
    })
  }, [alunos, alunoExpandidoId])

  function handleTamanhoChange(grupo: GrupoTamanhoUniforme, tamanho: string) {
    if (!alunoExpandidoId || !formulario) return
    const campo = grupo === 'camisa' ? 'camisaTamanho' : 'calcaTamanho'
    const atual = formulario[campo] || ''
    if (atual === tamanho) return

    setFormulario((prev) => (prev ? { ...prev, [campo]: tamanho } : prev))
    setErros((prev) => ({ ...prev, [grupo]: undefined, geral: undefined }))

    if (grupo === 'camisa') {
      onTamanhosAtualizados(alunoExpandidoId, { camisaTamanho: tamanho as TamanhoCamisa })
    } else {
      onTamanhosAtualizados(alunoExpandidoId, { calcaTamanho: tamanho as TamanhoCalca })
    }

    agendar({ alunoId: alunoExpandidoId, grupo, tamanho, tamanhoAnterior: atual })
  }

  function handleQuantidadeChange(grupo: GrupoTamanhoUniforme, valor: string) {
    const campo = grupo === 'camisa' ? 'camisaQuantidade' : 'calcaQuantidade'
    setFormulario((prev) => (prev ? { ...prev, [campo]: valor } : prev))
    setErros((prev) => ({ ...prev, [grupo]: undefined, geral: undefined }))
  }

  async function handleRegistrar(aluno: AlunoUniforme) {
    if (!formulario || salvando) return

    const validacao = validarEntregaUniforme({
      camisaTamanho: formulario.camisaTamanho || null,
      camisaQuantidade: parseQuantidade(formulario.camisaQuantidade),
      calcaTamanho: formulario.calcaTamanho || null,
      calcaQuantidade: parseQuantidade(formulario.calcaQuantidade),
    })

    if (!validacao.ok) {
      setErros(mapearErros(validacao.erro))
      toast.error(validacao.erro)
      return
    }

    setSalvando(true)
    setErros({})
    try {
      await aguardarTudo()
      await registrarEntregaUniforme({
        schoolId,
        anoLetivoId,
        turmaId,
        alunoId: aluno.alunoId,
        camisaTamanho: formulario.camisaTamanho || null,
        camisaQuantidade: validacao.entregaNormalizada.camisaQuantidade,
        calcaTamanho: formulario.calcaTamanho || null,
        calcaQuantidade: validacao.entregaNormalizada.calcaQuantidade,
        pessoaId,
      })
      toast.success('Entrega registrada com sucesso.')
      setFormulario((prev) =>
        prev ? { ...prev, camisaQuantidade: '0', calcaQuantidade: '0' } : prev
      )
      await onRecarregar()
      await carregarHistorico(aluno.alunoId, true)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao registrar entrega')
    } finally {
      setSalvando(false)
    }
  }

  async function handleExcluir(entrega: EntregaUniforme) {
    try {
      await excluirEntregaUniforme({
        id: entrega.id,
        schoolId,
        pessoaId,
      })
      toast.success('Entrega excluída com sucesso.')
      await onRecarregar()
      await carregarHistorico(entrega.alunoId, true)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao excluir entrega')
      throw err
    }
  }

  async function handleEntregaAtualizada() {
    setEntregaEditando(null)
    await onRecarregar()
    if (alunoExpandidoId) await carregarHistorico(alunoExpandidoId, true)
  }

  if (!hasLoadedOnce || (refreshing && totalAlunosTurma === 0 && alunos.length === 0)) {
    return <SkeletonLista />
  }

  if (erro) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="Erro ao carregar alunos"
        description={erro}
        action={
          <Button type="button" variant="outline" onClick={() => void onRecarregar()}>
            Tentar novamente
          </Button>
        }
      />
    )
  }

  if (totalAlunosTurma === 0) {
    return <EmptyState icon={Users} title="A turma não possui alunos" />
  }

  if (alunos.length === 0) {
    if (temFiltroAluno) {
      return (
        <EmptyState
          icon={Search}
          title="Nenhum aluno encontrado"
          action={
            <Button type="button" variant="outline" onClick={onLimparFiltro}>
              Limpar filtro
            </Button>
          }
        />
      )
    }
    return <EmptyState icon={Users} title="A turma não possui alunos" />
  }

  return (
    <div className="relative">
      {refreshing && (
        <p
          role="status"
          aria-live="polite"
          className="border-b border-border px-4 py-2 text-[13px] text-muted-foreground sm:px-6"
        >
          Atualizando...
        </p>
      )}

      <Accordion
        type="single"
        collapsible
        value={alunoExpandidoId}
        onValueChange={handleAccordionChange}
        className="w-full"
      >
        {alunos.map((aluno) => {
          const expandido = alunoExpandidoId === aluno.alunoId
          const historico = historicos[aluno.alunoId]
          return (
            <AccordionItem key={aluno.alunoId} value={aluno.alunoId}>
              <AccordionTrigger className="min-h-[56px] items-center gap-3 px-4 py-3 text-left hover:no-underline sm:px-6 [&>svg]:shrink-0">
                <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                  <span className="min-w-0 break-words text-[16px] font-semibold text-foreground">
                    {aluno.nomeCompleto}
                  </span>
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-md bg-primary/10 px-2 py-1 text-[13px] font-medium text-primary tabular-nums">
                      Camisa: {aluno.camisaTotal}
                    </span>
                    <span className="inline-flex items-center rounded-md bg-primary/10 px-2 py-1 text-[13px] font-medium text-primary tabular-nums">
                      Calça: {aluno.calcaTotal}
                    </span>
                  </span>
                </div>
              </AccordionTrigger>

              <AccordionContent autoHeight className="space-y-4">
                {expandido && (
                  <div className="space-y-4 px-4 sm:px-6">
                    <EntregaUniformeForm
                      valores={formulario || formularioInicial(aluno)}
                      onChangeTamanho={handleTamanhoChange}
                      onChangeQuantidade={handleQuantidadeChange}
                      disabled={salvando || !podeCriar}
                      errors={erros}
                      idPrefix={`entrega-${aluno.alunoId}`}
                    />

                    {!podeCriar && (
                      <p className="text-[13px] text-muted-foreground">
                        Você não tem permissão para registrar entregas.
                      </p>
                    )}

                    <HistoricoEntregas
                      alunoNome={aluno.nomeCompleto}
                      entregas={historico?.entregas || []}
                      loading={historico?.loading}
                      erro={historico?.erro}
                      onTentarNovamente={() => void carregarHistorico(aluno.alunoId, true)}
                      podeEditar={podeEditar}
                      podeExcluir={podeExcluir}
                      onEditar={setEntregaEditando}
                      onExcluir={handleExcluir}
                    />

                    {podeCriar && (
                      <div className="flex justify-end">
                        <Button
                          type="button"
                          onClick={() => void handleRegistrar(aluno)}
                          disabled={salvando}
                          className="min-h-[44px] w-full sm:w-auto"
                        >
                          {salvando ? 'Registrando...' : 'Registrar entrega'}
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </AccordionContent>
            </AccordionItem>
          )
        })}
      </Accordion>

      <EditarEntregaDialog
        open={Boolean(entregaEditando)}
        onOpenChange={(aberto) => {
          if (!aberto) setEntregaEditando(null)
        }}
        entrega={entregaEditando}
        schoolId={schoolId}
        alunoId={entregaEditando?.alunoId || alunoExpandidoId}
        alunoNome={entregaEditando?.alunoNome}
        pessoaId={pessoaId}
        onSalvo={handleEntregaAtualizada}
        onTamanhosAtualizados={onTamanhosAtualizados}
      />
    </div>
  )
}
