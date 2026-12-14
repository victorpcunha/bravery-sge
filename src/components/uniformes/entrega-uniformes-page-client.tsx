'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { School, ShieldAlert, Shirt, Users } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader } from '@/components/layout/page-header'
import { PageSection } from '@/components/layout/page-section'
import { EmptyState } from '@/components/ui/empty-state'
import { useAuth } from '@/components/providers/auth-provider'
import { useListagem } from '@/hooks/use-listagem'
import { usePermissoes } from '@/hooks/use-permissoes'
import {
  listarAlunosUniformes,
  listarAnosLetivosUniformes,
  listarTurmasUniformes,
} from '@/lib/actions/uniformes'
import {
  RECURSO_ENTREGA_UNIFORMES,
  type AlunoUniforme,
  type AnoLetivoUniforme,
  type TamanhoCalca,
  type TamanhoCamisa,
  type TurmaUniforme,
} from '@/lib/uniformes'
import CardAlunosUniformes from './card-alunos-uniformes'
import EntregaUniformesFiltros from './entrega-uniformes-filtros'

type Props = {
  schoolId: string | null
}

type AtualizacaoTamanhos = {
  camisaTamanho?: TamanhoCamisa | null
  calcaTamanho?: TamanhoCalca | null
}

function SkeletonTela() {
  return (
    <div className="space-y-3 p-4 sm:p-6" aria-hidden="true">
      <div className="h-24 w-full animate-pulse rounded-lg bg-muted" />
      <div className="h-10 w-full animate-pulse rounded-lg bg-muted" />
      <div className="h-10 w-full animate-pulse rounded-lg bg-muted" />
      <div className="h-10 w-full animate-pulse rounded-lg bg-muted" />
    </div>
  )
}

export default function EntregaUniformesPageClient({ schoolId }: Props) {
  const {
    isSuperAdmin,
    allSchools,
    loading: authLoading,
    pessoaId: pessoaAuth,
  } = useAuth()
  const {
    pode,
    loaded: permLoaded,
    pessoaId: pessoaPerm,
  } = usePermissoes(schoolId || '')

  const pessoaId = pessoaPerm || pessoaAuth || null
  const podeVisualizar = pode.visualizar(RECURSO_ENTREGA_UNIFORMES)

  const [escolaId, setEscolaId] = useState('')
  const [anos, setAnos] = useState<AnoLetivoUniforme[]>([])
  const [anoId, setAnoId] = useState('')
  const [turmas, setTurmas] = useState<TurmaUniforme[]>([])
  const [turmaId, setTurmaId] = useState('')
  const [alunoId, setAlunoId] = useState('')

  const escolaIdEfetiva = isSuperAdmin
    ? escolaId || (allSchools.length === 1 ? allSchools[0].id : '')
    : ''
  const escolaOperacional = isSuperAdmin ? escolaIdEfetiva || null : schoolId

  useEffect(() => {
    if (!escolaOperacional || !pessoaId || !podeVisualizar) return

    let cancelado = false
    listarAnosLetivosUniformes(escolaOperacional, pessoaId)
      .then((lista) => {
        if (cancelado) return
        setAnos(lista)
        const ativo = lista.find((ano) => ano.status === 'ativo')
        setAnoId(ativo?.id || '')
      })
      .catch((error) => {
        if (cancelado) return
        setAnos([])
        setAnoId('')
        toast.error(
          error instanceof Error ? error.message : 'Erro ao carregar anos letivos'
        )
      })

    return () => {
      cancelado = true
    }
  }, [escolaOperacional, pessoaId, podeVisualizar])

  useEffect(() => {
    if (!escolaOperacional || !anoId || !pessoaId || !podeVisualizar) return

    let cancelado = false
    listarTurmasUniformes(escolaOperacional, anoId, pessoaId)
      .then((lista) => {
        if (cancelado) return
        setTurmas(lista)
      })
      .catch((error) => {
        if (cancelado) return
        setTurmas([])
        toast.error(error instanceof Error ? error.message : 'Erro ao carregar turmas')
      })

    return () => {
      cancelado = true
    }
  }, [escolaOperacional, anoId, pessoaId, podeVisualizar])

  const habilitado = Boolean(
    escolaOperacional && anoId && turmaId && pessoaId && podeVisualizar
  )
  const chaveLista = `${escolaOperacional || ''}|${anoId}|${turmaId}`
  const [chaveRespondida, setChaveRespondida] = useState('')
  const chaveListaRef = useRef(chaveLista)

  useEffect(() => {
    chaveListaRef.current = chaveLista
  }, [chaveLista])

  const {
    dados,
    hasLoadedOnce,
    refreshing,
    erro,
    recarregar,
    setDados,
  } = useListagem<AlunoUniforme>({
    habilitado,
    chave: chaveLista,
    buscar: async () => {
      const chaveAtual = chaveLista
      try {
        const lista = await listarAlunosUniformes({
          schoolId: escolaOperacional as string,
          anoLetivoId: anoId,
          turmaId,
          pessoaId: pessoaId as string,
        })
        if (chaveListaRef.current === chaveAtual) setChaveRespondida(chaveAtual)
        return lista
      } catch (err) {
        if (chaveListaRef.current === chaveAtual) setChaveRespondida(chaveAtual)
        throw err
      }
    },
  })

  const alunosFiltrados = useMemo(
    () => (alunoId ? dados.filter((aluno) => aluno.alunoId === alunoId) : dados),
    [dados, alunoId]
  )

  const atualizarTamanhosAluno = useCallback(
    (alunoIdAlvo: string, atualizacao: AtualizacaoTamanhos) => {
      setDados((prev) =>
        prev.map((aluno) =>
          aluno.alunoId === alunoIdAlvo ? { ...aluno, ...atualizacao } : aluno
        )
      )
    },
    [setDados]
  )

  function handleEscolaChange(valor: string) {
    setEscolaId(valor)
    setAnos([])
    setAnoId('')
    setTurmas([])
    setTurmaId('')
    setAlunoId('')
    setDados([])
  }

  function handleAnoChange(valor: string) {
    setAnoId(valor)
    setTurmas([])
    setTurmaId('')
    setAlunoId('')
    setDados([])
  }

  function handleTurmaChange(valor: string) {
    setTurmaId(valor)
    setAlunoId('')
    setDados([])
  }

  function handleAlunoChange(valor: string) {
    setAlunoId(valor)
  }

  if (authLoading || !permLoaded) {
    return (
      <>
        <PageHeader
          icon={Shirt}
          title="Entrega de Uniformes"
          description="Registre e acompanhe as entregas de uniformes dos alunos"
        />
        <PageSection title="Carregando..." variant="default">
          <SkeletonTela />
        </PageSection>
      </>
    )
  }

  if (!podeVisualizar) {
    return (
      <>
        <PageHeader
          icon={Shirt}
          title="Entrega de Uniformes"
          description="Registre e acompanhe as entregas de uniformes dos alunos"
        />
        <EmptyState
          icon={ShieldAlert}
          title="Sem permissão"
          description="Você não tem permissão para visualizar a Entrega de Uniformes. Solicite o recurso ao gestor em Perfis e Permissões."
        />
      </>
    )
  }

  const podeCriar = pode.criar(RECURSO_ENTREGA_UNIFORMES)
  const podeEditar = pode.editar(RECURSO_ENTREGA_UNIFORMES)
  const podeExcluir = pode.excluir(RECURSO_ENTREGA_UNIFORMES)

  const renderConteudo = () => {
    if (!escolaOperacional) {
      return (
        <EmptyState
          icon={School}
          title="Selecione a unidade escolar"
          description="Escolha a unidade escolar para consultar e registrar entregas de uniformes."
        />
      )
    }

    if (!anoId || !turmaId) {
      return (
        <EmptyState
          icon={Users}
          title="Selecione o ano letivo e a turma"
          description="Os alunos aparecerão aqui depois que o ano letivo e a turma forem selecionados."
        />
      )
    }

    return (
      <CardAlunosUniformes
        key={`${escolaOperacional}|${anoId}|${turmaId}|${alunoId}`}
        schoolId={escolaOperacional}
        anoLetivoId={anoId}
        turmaId={turmaId}
        pessoaId={pessoaId as string}
        alunos={alunosFiltrados}
        totalAlunosTurma={dados.length}
        temFiltroAluno={Boolean(alunoId)}
        onLimparFiltro={() => setAlunoId('')}
        podeCriar={podeCriar}
        podeEditar={podeEditar}
        podeExcluir={podeExcluir}
        hasLoadedOnce={hasLoadedOnce && chaveRespondida === chaveLista}
        refreshing={refreshing}
        erro={erro}
        onRecarregar={recarregar}
        onTamanhosAtualizados={atualizarTamanhosAluno}
      />
    )
  }

  return (
    <>
      <PageHeader
        icon={Shirt}
        title="Entrega de Uniformes"
        description="Registre e acompanhe as entregas de uniformes dos alunos"
      />

      <EntregaUniformesFiltros
        isSuperAdmin={isSuperAdmin}
        schools={allSchools}
        escolaId={escolaIdEfetiva}
        onEscolaChange={handleEscolaChange}
        anos={anos}
        anoId={anoId}
        onAnoChange={handleAnoChange}
        turmas={turmas}
        turmaId={turmaId}
        onTurmaChange={handleTurmaChange}
        alunos={dados}
        alunoId={alunoId}
        onAlunoChange={handleAlunoChange}
      />

      <PageSection variant="flush" title="Alunos">
        {renderConteudo()}
      </PageSection>
    </>
  )
}
