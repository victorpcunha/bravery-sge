'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Activity, AlertCircle, CalendarDays, ShieldAlert, Users } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/components/providers/auth-provider'
import { usePermissoes } from '@/hooks/use-permissoes'
import { PageHeader } from '@/components/layout/page-header'
import { PageSection } from '@/components/layout/page-section'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { getAnosLetivos, type AnoLetivo } from '@/lib/actions/calendarios'
import {
  getAcompanhamentoAluno,
  getAcompanhamentoTurma,
  listarAlunosAcompanhamento,
  listarTurmasAcompanhamento,
  type AlunoAcompanhamento,
  type TurmaAcompanhamento,
} from '@/lib/actions/acompanhamento-frequencias'
import {
  listarMesesAnoLetivo,
  RECURSO_ACOMPANHAMENTO_FREQUENCIAS,
  type AcompanhamentoAluno,
  type AcompanhamentoTurma,
} from '@/lib/acompanhamento-frequencia'
import AcompanhamentoFiltros from './acompanhamento-filtros'
import ResumoAluno from './resumo-aluno'
import TabelaDisciplinas from './tabela-disciplinas'
import TabelaMeses from './tabela-meses'
import TabelaTurma from './tabela-turma'

type Props = {
  schoolId: string | null
}

function SkeletonAcompanhamento() {
  return (
    <div className="space-y-3 p-4 sm:p-6" aria-hidden="true">
      <div className="h-24 w-full animate-pulse rounded-lg bg-muted" />
      <div className="h-10 w-full animate-pulse rounded-lg bg-muted" />
      <div className="h-10 w-full animate-pulse rounded-lg bg-muted" />
      <div className="h-10 w-full animate-pulse rounded-lg bg-muted" />
    </div>
  )
}

export default function AcompanhamentoPageClient({ schoolId }: Props) {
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

  const [escolaId, setEscolaId] = useState('')
  const [anos, setAnos] = useState<AnoLetivo[]>([])
  const [anoId, setAnoId] = useState('')
  const [turmas, setTurmas] = useState<TurmaAcompanhamento[]>([])
  const [turmaId, setTurmaId] = useState('')
  const [alunos, setAlunos] = useState<AlunoAcompanhamento[]>([])
  const [alunoId, setAlunoId] = useState('')
  const [mes, setMes] = useState<string | null>(null)

  const [dadosAluno, setDadosAluno] = useState<AcompanhamentoAluno | null>(null)
  const [dadosTurma, setDadosTurma] = useState<AcompanhamentoTurma | null>(null)
  const [loadingAux, setLoadingAux] = useState(false)
  const [loadingDados, setLoadingDados] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const requisicaoRef = useRef(0)

  const escolaIdEfetivo = isSuperAdmin
    ? escolaId || (allSchools.length === 1 ? allSchools[0].id : '')
    : ''
  const escolaOperacional = isSuperAdmin ? escolaIdEfetivo || null : schoolId

  const anoSelecionado = useMemo(
    () => anos.find((ano) => ano.id === anoId) ?? null,
    [anos, anoId]
  )
  const turmaSelecionada = useMemo(
    () => turmas.find((turma) => turma.id === turmaId) ?? null,
    [turmas, turmaId]
  )
  const alunoSelecionado = useMemo(
    () => alunos.find((aluno) => aluno.alunoId === alunoId) ?? null,
    [alunos, alunoId]
  )
  const meses = useMemo(
    () =>
      anoSelecionado
        ? listarMesesAnoLetivo(anoSelecionado.data_inicio, anoSelecionado.data_termino)
        : [],
    [anoSelecionado]
  )
  const mesLabel = mes ? meses.find((opcao) => opcao.chave === mes)?.label ?? null : null

  useEffect(() => {
    if (!escolaOperacional) return

    let cancelado = false
    // eslint-disable-next-line react-hooks/set-state-in-effect -- estado de carregamento dos filtros
    setLoadingAux(true)

    getAnosLetivos(escolaOperacional)
      .then((lista) => {
        if (cancelado) return
        setAnos(lista || [])
        const ativo = (lista || []).find((ano) => ano.status === 'ativo')
        setAnoId(ativo?.id || lista?.[0]?.id || '')
      })
      .catch((error) => {
        if (cancelado) return
        setAnos([])
        setAnoId('')
        toast.error(error instanceof Error ? error.message : 'Erro ao carregar anos letivos')
      })
      .finally(() => {
        if (!cancelado) setLoadingAux(false)
      })

    return () => {
      cancelado = true
    }
  }, [escolaOperacional])

  useEffect(() => {
    if (!escolaOperacional || !anoId || !pessoaId) return

    let cancelado = false
    // eslint-disable-next-line react-hooks/set-state-in-effect -- estado de carregamento dos filtros
    setLoadingAux(true)

    listarTurmasAcompanhamento(escolaOperacional, anoId, pessoaId)
      .then((lista) => {
        if (!cancelado) setTurmas(lista)
      })
      .catch((error) => {
        if (cancelado) return
        setTurmas([])
        toast.error(error instanceof Error ? error.message : 'Erro ao carregar turmas')
      })
      .finally(() => {
        if (!cancelado) setLoadingAux(false)
      })

    return () => {
      cancelado = true
    }
  }, [escolaOperacional, anoId, pessoaId])

  useEffect(() => {
    if (!escolaOperacional || !turmaId || !pessoaId) return

    let cancelado = false
    // eslint-disable-next-line react-hooks/set-state-in-effect -- estado de carregamento dos filtros
    setLoadingAux(true)

    listarAlunosAcompanhamento(turmaId, escolaOperacional, pessoaId)
      .then((lista) => {
        if (!cancelado) setAlunos(lista)
      })
      .catch((error) => {
        if (cancelado) return
        setAlunos([])
        toast.error(error instanceof Error ? error.message : 'Erro ao carregar alunos')
      })
      .finally(() => {
        if (!cancelado) setLoadingAux(false)
      })

    return () => {
      cancelado = true
    }
  }, [escolaOperacional, turmaId, pessoaId])

  const carregarDados = useCallback(async () => {
    if (!escolaOperacional || !anoId || !turmaId || !pessoaId) return

    const requisicao = ++requisicaoRef.current
    setLoadingDados(true)
    setErro(null)

    try {
      if (alunoId) {
        const data = await getAcompanhamentoAluno({
          schoolId: escolaOperacional,
          anoLetivoId: anoId,
          turmaId,
          alunoId,
          mes,
          pessoaId,
        })
        if (requisicao !== requisicaoRef.current) return
        setDadosAluno(data)
        setDadosTurma(null)
      } else {
        const data = await getAcompanhamentoTurma({
          schoolId: escolaOperacional,
          anoLetivoId: anoId,
          turmaId,
          mes,
          pessoaId,
        })
        if (requisicao !== requisicaoRef.current) return
        setDadosTurma(data)
        setDadosAluno(null)
      }
    } catch (error) {
      if (requisicao !== requisicaoRef.current) return
      const mensagem =
        error instanceof Error
          ? error.message
          : 'Não foi possível carregar o acompanhamento. Tente novamente.'
      setErro(mensagem)
      toast.error(mensagem)
    } finally {
      if (requisicao === requisicaoRef.current) setLoadingDados(false)
    }
  }, [escolaOperacional, anoId, turmaId, alunoId, mes, pessoaId])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- consulta assíncrona disparada pelos filtros
    void carregarDados()
  }, [carregarDados])

  function limparDados() {
    setDadosAluno(null)
    setDadosTurma(null)
    setErro(null)
  }

  function handleEscolaChange(valor: string) {
    setEscolaId(valor)
    setAnoId('')
    setTurmas([])
    setTurmaId('')
    setAlunos([])
    setAlunoId('')
    setMes(null)
    limparDados()
  }

  function handleAnoChange(valor: string) {
    setAnoId(valor)
    setTurmas([])
    setTurmaId('')
    setAlunos([])
    setAlunoId('')
    setMes(null)
    limparDados()
  }

  function handleTurmaChange(valor: string) {
    setTurmaId(valor)
    setAlunos([])
    setAlunoId('')
    setMes(null)
    limparDados()
  }

  function handleAlunoChange(valor: string) {
    setAlunoId(valor)
    limparDados()
  }

  function handleMesChange(valor: string) {
    setMes(valor === 'ano' ? null : valor)
  }

  if (authLoading || !permLoaded) {
    return (
      <>
        <PageHeader
          title="Acompanhamento de Frequências"
          description="Consulte a frequência da turma e de cada aluno"
          icon={Activity}
        />
        <PageSection title="Carregando..." variant="default">
          <SkeletonAcompanhamento />
        </PageSection>
      </>
    )
  }

  if (!pode.visualizar(RECURSO_ACOMPANHAMENTO_FREQUENCIAS)) {
    return (
      <>
        <PageHeader
          title="Acompanhamento de Frequências"
          description="Consulte a frequência da turma e de cada aluno"
          icon={Activity}
        />
        <EmptyState
          icon={ShieldAlert}
          title="Sem permissão"
          description="Você não tem permissão para visualizar o Acompanhamento de Frequências."
        />
      </>
    )
  }

  const renderConteudo = () => {
    if (!escolaOperacional) {
      return (
        <EmptyState
          icon={Activity}
          title="Selecione a unidade escolar"
          description="Escolha a unidade escolar para consultar a frequência das turmas."
        />
      )
    }

    if (!anoId || !turmaId) {
      return (
        <EmptyState
          icon={CalendarDays}
          title="Selecione o ano letivo e a turma"
          description="A tela exibe os dados somente depois que o ano letivo e a turma estiverem preenchidos."
        />
      )
    }

    if (erro) {
      return (
        <EmptyState
          icon={AlertCircle}
          title="Não foi possível carregar o acompanhamento"
          description={erro}
          action={
            <Button type="button" onClick={() => void carregarDados()}>
              Tentar novamente
            </Button>
          }
        />
      )
    }

    if (loadingAux && alunos.length === 0) {
      return <SkeletonAcompanhamento />
    }

    if (!loadingAux && alunos.length === 0) {
      return (
        <EmptyState
          icon={Users}
          title="A turma não possui alunos"
          description="Não há alunos matriculados nesta turma no ano letivo selecionado."
        />
      )
    }

    if (alunoId && dadosAluno) {
      if (dadosAluno.turmaSemRegistrosNoAno) {
        return (
          <EmptyState
            icon={Activity}
            title="Sem registros de frequência"
            description="Ainda não há registros de frequência para esta turma neste ano letivo."
          />
        )
      }

      return (
        <>
          <ResumoAluno
            totais={dadosAluno.resumo}
            criterio={dadosAluno.criterio}
            frequenciaMinima={dadosAluno.frequenciaMinima}
          />
          {dadosAluno.criterio === 'por_aula' && dadosAluno.totalDisciplinas && (
            <TabelaDisciplinas
              linhas={dadosAluno.porDisciplina}
              total={dadosAluno.totalDisciplinas}
              criterio={dadosAluno.criterio}
              rotuloMes={mesLabel}
            />
          )}
          <TabelaMeses meses={dadosAluno.porMes} criterio={dadosAluno.criterio} />
        </>
      )
    }

    if (!alunoId && dadosTurma) {
      if (dadosTurma.semRegistrosNoAno) {
        return (
          <EmptyState
            icon={Activity}
            title="Sem registros de frequência"
            description="Ainda não há registros de frequência para esta turma neste ano letivo."
          />
        )
      }

      return <TabelaTurma linhas={dadosTurma.linhas} onAlunoClick={handleAlunoChange} />
    }

    return <SkeletonAcompanhamento />
  }

  return (
    <>
      <PageHeader
        title="Acompanhamento de Frequências"
        description="Consulte a frequência da turma e de cada aluno"
        icon={Activity}
      />

      <div className="space-y-4">
        <AcompanhamentoFiltros
          isSuperAdmin={isSuperAdmin}
          schools={allSchools}
          escolaId={escolaIdEfetivo}
          onEscolaChange={handleEscolaChange}
          anos={anos}
          anoId={anoId}
          onAnoChange={handleAnoChange}
          turmas={turmas}
          turmaId={turmaId}
          onTurmaChange={handleTurmaChange}
          alunos={alunos}
          alunoId={alunoId}
          onAlunoChange={handleAlunoChange}
          disabled={loadingAux}
        />

        <PageSection
          variant="flush"
          title="Acompanhamento"
          actions={
            <Select
              value={mes ?? 'ano'}
              onValueChange={handleMesChange}
              disabled={!turmaId || loadingDados}
            >
              <SelectTrigger className="h-9 w-auto min-w-[170px]" aria-label="Mês">
                <SelectValue placeholder="Mês" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ano">Ano inteiro</SelectItem>
                {meses.map((opcao) => (
                  <SelectItem key={opcao.chave} value={opcao.chave}>
                    {opcao.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          }
        >
          {turmaSelecionada && (
            <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-3 sm:px-6">
              {anoSelecionado && <Badge variant="secondary">{anoSelecionado.descricao}</Badge>}
              <Badge variant="outline">{turmaSelecionada.nome}</Badge>
              {alunoSelecionado && <Badge variant="outline">{alunoSelecionado.nomeCompleto}</Badge>}
              <span className="text-[13px] font-medium text-foreground">
                {mes ? mesLabel : 'Ano inteiro'}
              </span>
              {loadingDados && (
                <span className="text-[12px] text-muted-foreground" role="status">
                  Atualizando...
                </span>
              )}
            </div>
          )}

          {renderConteudo()}
        </PageSection>
      </div>
    </>
  )
}
