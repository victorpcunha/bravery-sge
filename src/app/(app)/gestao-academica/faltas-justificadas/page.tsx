'use client'

/* eslint-disable react-hooks/set-state-in-effect -- filtros em cascata (escola → ano → turma → aluno) */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { CalendarX2, SearchX, ShieldAlert, School, Users } from 'lucide-react'
import { useAuth } from '@/components/providers/auth-provider'
import { usePermissoes } from '@/hooks/use-permissoes'
import { getAnosLetivos } from '@/lib/actions/calendarios'
import {
  excluirPeriodoJustificativa,
  listarAlunosFaltas,
  listarPeriodosJustificativa,
  listarTurmasFaltas,
  simularExclusaoPeriodo,
  type AlunoFaltas,
  type PeriodoJustificativa,
  type TurmaFaltas,
} from '@/lib/actions/faltas-justificadas'
import { listarJustificativasAtivas, type JustificativaAtiva } from '@/lib/actions/justificativas-falta'
import { PageContainer } from '@/components/layout/page-container'
import { PageHeader } from '@/components/layout/page-header'
import { PageSection } from '@/components/layout/page-section'
import { EmptyState } from '@/components/ui/empty-state'
import { Button } from '@/components/ui/button'
import { StatusBadge } from '@/components/feedback/status-badge'
import { ConfirmDialog } from '@/components/feedback/confirm-dialog'
import { FaltasFiltros } from '@/components/faltas-justificadas/faltas-filtros'
import { AlunoFaltasCard } from '@/components/faltas-justificadas/aluno-faltas-card'
import { JustificarFaltasDialog } from '@/components/faltas-justificadas/justificar-faltas-dialog'

const RECURSO = 'gestao-academica.faltas-justificadas'

type AnoLetivo = { id: string; descricao: string; status?: string | null }

type DialogoJustificar = {
  aluno: AlunoFaltas
  periodo?: PeriodoJustificativa | null
}

export default function FaltasJustificadasPage() {
  const { schoolId, isSuperAdmin, allSchools } = useAuth()
  const { resolved, pessoaId, pode } = usePermissoes(schoolId || '')

  const [escolaSelecionada, setEscolaSelecionada] = useState<string | null>(null)
  const [anos, setAnos] = useState<AnoLetivo[]>([])
  const [anoLetivoId, setAnoLetivoId] = useState('')
  const [turmas, setTurmas] = useState<TurmaFaltas[]>([])
  const [turmaId, setTurmaId] = useState('')
  const [alunos, setAlunos] = useState<AlunoFaltas[]>([])
  const [alunoId, setAlunoId] = useState('')
  const [justificativas, setJustificativas] = useState<JustificativaAtiva[]>([])
  const [carregandoTurmas, setCarregandoTurmas] = useState(false)
  const [carregandoAlunos, setCarregandoAlunos] = useState(false)

  const [dialogo, setDialogo] = useState<DialogoJustificar | null>(null)
  const [excluirAlvo, setExcluirAlvo] = useState<{ aluno: AlunoFaltas; periodo: PeriodoJustificativa } | null>(null)
  const [exclusaoInfo, setExclusaoInfo] = useState<{ aulas: number; dias: number } | null>(null)
  const [excluindo, setExcluindo] = useState(false)

  const podeVisualizar = pode.visualizar(RECURSO)
  const podeCriar = pode.criar(RECURSO)
  const podeEditar = pode.editar(RECURSO)
  const podeExcluir = pode.excluir(RECURSO)

  useEffect(() => {
    if (!isSuperAdmin) return
    if (!escolaSelecionada && allSchools.length === 1) {
      setEscolaSelecionada(allSchools[0].id)
    }
  }, [isSuperAdmin, allSchools, escolaSelecionada])

  const escolaId = isSuperAdmin ? escolaSelecionada : schoolId

  // Anos letivos + seleção do ano ativo
  useEffect(() => {
    setAnoLetivoId('')
    setTurmaId('')
    setAlunoId('')
    setTurmas([])
    setAlunos([])
    setAnos([])
    if (!escolaId || !resolved) return

    let ativo = true
    getAnosLetivos(escolaId)
      .then((lista) => {
        if (!ativo) return
        const anosLista = (lista || []) as AnoLetivo[]
        setAnos(anosLista)
        const anoAtivo = anosLista.find(ano => ano.status === 'ativo')
        setAnoLetivoId(anoAtivo?.id || anosLista[0]?.id || '')
      })
      .catch(() => toast.error('Erro ao carregar anos letivos'))

    return () => {
      ativo = false
    }
  }, [escolaId, resolved])

  // Turmas do ano
  useEffect(() => {
    setTurmaId('')
    setAlunoId('')
    setTurmas([])
    setAlunos([])
    if (!escolaId || !anoLetivoId || !resolved || !podeVisualizar) return

    let ativo = true
    setCarregandoTurmas(true)
    listarTurmasFaltas(escolaId, anoLetivoId, pessoaId)
      .then((lista) => {
        if (ativo) setTurmas(lista)
      })
      .catch((err) => {
        if (ativo) toast.error(err instanceof Error ? err.message : 'Erro ao carregar turmas')
      })
      .finally(() => {
        if (ativo) setCarregandoTurmas(false)
      })

    return () => {
      ativo = false
    }
  }, [escolaId, anoLetivoId, resolved, pessoaId, podeVisualizar])

  // Alunos + justificativas ativas quando a turma é escolhida
  useEffect(() => {
    setAlunoId('')
    setAlunos([])
    if (!turmaId || !escolaId) return

    let ativo = true
    setCarregandoAlunos(true)
    listarAlunosFaltas(turmaId, escolaId, pessoaId)
      .then((lista) => {
        if (ativo) setAlunos(lista)
      })
      .catch((err) => {
        if (ativo) toast.error(err instanceof Error ? err.message : 'Erro ao carregar alunos')
      })
      .finally(() => {
        if (ativo) setCarregandoAlunos(false)
      })

    listarJustificativasAtivas(escolaId, pessoaId)
      .then((lista) => {
        if (ativo) setJustificativas(lista)
      })
      .catch(() => {
        if (ativo) setJustificativas([])
      })

    return () => {
      ativo = false
    }
  }, [turmaId, escolaId, pessoaId])

  const [periodos, setPeriodos] = useState<PeriodoJustificativa[]>([])
  const [carregandoPeriodos, setCarregandoPeriodos] = useState(false)
  const [erroPeriodos, setErroPeriodos] = useState<string | null>(null)
  const seqPeriodosRef = useRef(0)

  const carregarPeriodos = useCallback(async () => {
    if (!turmaId || !anoLetivoId || !resolved || !podeVisualizar) {
      setPeriodos([])
      return
    }
    const seq = ++seqPeriodosRef.current
    setCarregandoPeriodos(true)
    setErroPeriodos(null)
    try {
      const lista = await listarPeriodosJustificativa(
        turmaId,
        anoLetivoId,
        alunoId ? [alunoId] : null,
        pessoaId
      )
      if (seq === seqPeriodosRef.current) setPeriodos(lista)
    } catch (err) {
      if (seq === seqPeriodosRef.current) {
        setErroPeriodos(err instanceof Error ? err.message : 'Erro ao carregar justificativas')
      }
    } finally {
      if (seq === seqPeriodosRef.current) setCarregandoPeriodos(false)
    }
  }, [turmaId, anoLetivoId, alunoId, pessoaId, resolved, podeVisualizar])

  useEffect(() => {
    setPeriodos([])
    void carregarPeriodos()
  }, [carregarPeriodos])

  const turmaSelecionada = useMemo(() => turmas.find(t => t.id === turmaId) || null, [turmas, turmaId])

  const periodosPorAluno = useMemo(() => {
    const mapa = new Map<string, PeriodoJustificativa[]>()
    for (const periodo of periodos) {
      const lista = mapa.get(periodo.aluno_id) || []
      lista.push(periodo)
      mapa.set(periodo.aluno_id, lista)
    }
    return mapa
  }, [periodos])

  const alunosExibidos = useMemo(
    () => (alunoId ? alunos.filter(aluno => aluno.aluno_id === alunoId) : alunos),
    [alunos, alunoId]
  )

  const abrirJustificativa = (aluno: AlunoFaltas, periodo?: PeriodoJustificativa) => {
    setDialogo({ aluno, periodo: periodo || null })
  }

  const abrirExclusao = useCallback(
    async (aluno: AlunoFaltas, periodo: PeriodoJustificativa) => {
      setExcluirAlvo({ aluno, periodo })
      setExclusaoInfo(null)
      try {
        const info = await simularExclusaoPeriodo(periodo.id, escolaId as string, pessoaId)
        setExclusaoInfo({ aulas: info.aulas, dias: info.dias })
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Erro ao verificar a exclusão')
      }
    },
    [escolaId, pessoaId]
  )

  const confirmarExclusao = async () => {
    if (!excluirAlvo || !escolaId) return
    setExcluindo(true)
    try {
      await excluirPeriodoJustificativa(excluirAlvo.periodo.id, escolaId, pessoaId)
      toast.success('Justificativa excluída. As aulas e dias voltaram ao lançamento anterior.')
      setExcluirAlvo(null)
      setExclusaoInfo(null)
      await carregarPeriodos()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao excluir justificativa')
    } finally {
      setExcluindo(false)
    }
  }

  return (
    <PageContainer>
      <PageHeader
        title="Faltas Justificadas"
        description="Lance faltas justificadas por período para o aluno inteiro, inclusive em datas futuras."
        icon={CalendarX2}
      />

      <PageSection title="Filtros" variant="compact" className="mb-6">
        <FaltasFiltros
          isSuperAdmin={isSuperAdmin}
          escolas={allSchools}
          escolaId={escolaId}
          onEscolaChange={setEscolaSelecionada}
          anos={anos}
          anoLetivoId={anoLetivoId}
          onAnoChange={setAnoLetivoId}
          turmas={turmas}
          turmaId={turmaId}
          onTurmaChange={setTurmaId}
          alunos={alunos}
          alunoId={alunoId}
          onAlunoChange={setAlunoId}
          carregandoTurmas={carregandoTurmas}
          carregandoAlunos={carregandoAlunos}
        />
      </PageSection>

      {!resolved ? (
        <PageSection title="Alunos" variant="flush">
          <div className="p-6 space-y-3">
            <div className="h-16 bg-muted rounded-lg animate-pulse" />
            <div className="h-16 bg-muted rounded-lg animate-pulse" />
          </div>
        </PageSection>
      ) : !podeVisualizar ? (
        <PageSection title="Alunos" variant="flush">
          <EmptyState
            icon={ShieldAlert}
            title="Sem permissão"
            description="Seu perfil não tem acesso a Faltas Justificadas. Procure o gestor da unidade."
          />
        </PageSection>
      ) : !escolaId ? (
        <PageSection title="Alunos" variant="flush">
          <EmptyState
            icon={School}
            title="Selecione uma unidade escolar"
            description="Escolha a escola nos filtros para continuar."
          />
        </PageSection>
      ) : !turmaId ? (
        <PageSection title="Alunos" variant="flush">
          <EmptyState
            icon={Users}
            title="Selecione uma turma"
            description="A listagem de alunos aparece depois que a turma é escolhida."
          />
        </PageSection>
      ) : (
        <PageSection
          title="Alunos"
          variant="flush"
          description={carregandoPeriodos && periodos.length > 0 ? 'Atualizando...' : undefined}
          actions={
            turmaSelecionada ? (
              turmaSelecionada.criterio_frequencia === 'por_aula' ? (
                <StatusBadge status="primary">Aula Dada — todas as disciplinas</StatusBadge>
              ) : (
                <StatusBadge status="info">Dia Letivo — dias letivos</StatusBadge>
              )
            ) : undefined
          }
        >
          {carregandoAlunos || (carregandoPeriodos && periodos.length === 0) ? (
            <div className="p-6 space-y-3">
              <div className="h-16 bg-muted rounded-lg animate-pulse" />
              <div className="h-16 bg-muted rounded-lg animate-pulse" />
            </div>
          ) : erroPeriodos ? (
            <EmptyState
              icon={ShieldAlert}
              title="Não foi possível carregar"
              description={erroPeriodos}
              action={<Button variant="outline" onClick={() => void carregarPeriodos()}>Tentar novamente</Button>}
            />
          ) : alunosExibidos.length === 0 ? (
            alunoId ? (
              <EmptyState
                icon={SearchX}
                title="Aluno não encontrado"
                description="Ajuste o filtro de aluno para ver os demais."
              />
            ) : (
              <EmptyState
                icon={Users}
                title="Esta turma não possui alunos com matrícula ativa"
                description="A listagem considera somente matrículas ativas da turma."
              />
            )
          ) : (
            <div className="p-4 flex flex-col gap-3">
              {alunosExibidos.map(aluno => (
                <AlunoFaltasCard
                  key={aluno.aluno_id}
                  aluno={aluno}
                  periodos={periodosPorAluno.get(aluno.aluno_id) || []}
                  podeCriar={podeCriar}
                  podeEditar={podeEditar}
                  podeExcluir={podeExcluir}
                  onJustificar={(a) => abrirJustificativa(a)}
                  onEditar={(a, periodo) => abrirJustificativa(a, periodo)}
                  onExcluir={abrirExclusao}
                />
              ))}
            </div>
          )}
        </PageSection>
      )}

      {dialogo && escolaId && (
        <JustificarFaltasDialog
          open={!!dialogo}
          onOpenChange={(open) => !open && setDialogo(null)}
          schoolId={escolaId}
          anoLetivoId={anoLetivoId}
          turmaId={turmaId}
          turmaNome={turmaSelecionada?.nome || ''}
          aluno={dialogo.aluno}
          justificativas={justificativas}
          pessoaId={pessoaId}
          periodo={dialogo.periodo}
          onSaved={() => void carregarPeriodos()}
        />
      )}

      <ConfirmDialog
        open={!!excluirAlvo}
        onOpenChange={(open) => {
          if (!open) {
            setExcluirAlvo(null)
            setExclusaoInfo(null)
          }
        }}
        title="Excluir justificativa do período?"
        description={
          exclusaoInfo
            ? `Serão restaurados ${exclusaoInfo.aulas} aula(s) e ${exclusaoInfo.dias} dia(s) ao lançamento anterior do professor. Quando não havia lançamento, o registro fica sem falta.`
            : 'Aulas e dias do período voltam ao que o professor havia lançado.'
        }
        confirmLabel="Excluir"
        loading={excluindo}
        onConfirm={confirmarExclusao}
      />
    </PageContainer>
  )
}
