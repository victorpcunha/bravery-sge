'use client'

/* eslint-disable react-hooks/refs -- fila de escrita e timers baseados em refs */

import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import Link from 'next/link'
import { useAuth } from '@/components/providers/auth-provider'
import { usePermissoes } from '@/hooks/use-permissoes'
import {
  registrarFrequenciaDia,
  registrarFrequenciaDiaLote,
  listarFrequenciasDia,
  getDiasLetivosDaTurma,
  type DiasLetivosTurmaResultado,
  type AlunoMatriculado,
  type FrequenciaDia,
} from '@/lib/actions/diario-classe'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { EmptyState } from '@/components/ui/empty-state'
import { Check, X, AlertTriangle, CalendarDays, Info, Users, FileText } from 'lucide-react'
import SeletorMes from './seletor-mes'
import ListaPresencaMobile, { type AlunoPresencaRow } from './lista-presenca-mobile'
import { JustificativaDialog } from './justificativa-dialog'
import { FrequenciaBloqueadaDialog } from './frequencia-bloqueada-dialog'
import { formatarDataBR } from '@/lib/quadro-calendario'
import { criarFilaSalvamento, type FilaSalvamento } from '@/lib/salvamento-fila'
import { listarJustificativasAtivas, type JustificativaAtiva } from '@/lib/actions/justificativas-falta'
import type { ItemFrequenciaBloqueado, JustificativaRegistroMeta } from '@/lib/justificativas-regras'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'

type Props = {
  turmaId: string
  alunos: AlunoMatriculado[]
  readOnly?: boolean
  anoInicial?: number
  onFrequenciaChange?: () => void
}

const STATUS_LIST: { value: FrequenciaDia['status']; label: string; icon: React.ReactNode; classes: string }[] = [
  { value: 'P', label: 'Presente', icon: <Check className="h-3.5 w-3.5" />, classes: 'bg-success text-white hover:bg-success/90' },
  { value: 'F', label: 'Ausente', icon: <X className="h-3.5 w-3.5" />, classes: 'bg-destructive text-white hover:bg-destructive/90' },
  { value: 'FJ', label: 'Justificado', icon: <AlertTriangle className="h-3.5 w-3.5" />, classes: 'bg-warning text-white hover:bg-warning/90' },
]

export default function FrequenciaPorDia({ turmaId, alunos, readOnly = false, anoInicial, onFrequenciaChange }: Props) {
  const { schoolId } = useAuth()
  const hoje = new Date()
  const hojeStr = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`
  const [ano, setAno] = useState(() => anoInicial ?? hoje.getFullYear())
  const [mes, setMes] = useState(hoje.getMonth() + 1)
  const [resultado, setResultado] = useState<DiasLetivosTurmaResultado | null>(null)
  const [frequencias, setFrequencias] = useState<Map<string, FrequenciaDia['status']>>(new Map())
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState(false)
  const [salvando, setSalvando] = useState<Set<string>>(new Set())
  const [popoverOpen, setPopoverOpen] = useState<string | null>(null)
  const [diaSel, setDiaSel] = useState<number | null>(null)
  const [justificativasAtivas, setJustificativasAtivas] = useState<JustificativaAtiva[]>([])
  const [metaJustificativas, setMetaJustificativas] = useState<Map<string, JustificativaRegistroMeta>>(new Map())
  const [justificativaAlvo, setJustificativaAlvo] = useState<{ alunoId: string; dia: number } | null>(null)
  const [bloqueados, setBloqueados] = useState<ItemFrequenciaBloqueado[]>([])
  const anoRef = useRef(ano)
  const mesRef = useRef(mes)
  const schoolIdRef = useRef(schoolId)
  const turmaIdRef = useRef(turmaId)
  const statusAnteriorRef = useRef<Map<string, FrequenciaDia['status'] | null>>(new Map())
  const resultadoOkRef = useRef<Map<string, boolean>>(new Map())
  const metaAnteriorRef = useRef<Map<string, JustificativaRegistroMeta | null>>(new Map())
  const filaRef = useRef<FilaSalvamento<FrequenciaDia['status'] | null> | null>(null)
  const requestRef = useRef(0)
  const chaveCargaRef = useRef('')

  useEffect(() => {
    anoRef.current = ano
    mesRef.current = mes
  }, [ano, mes])

  useEffect(() => {
    schoolIdRef.current = schoolId
    turmaIdRef.current = turmaId
  }, [schoolId, turmaId])

  const { pessoaId, resolved: permissoesResolvidas } = usePermissoes(schoolId || '')

  useEffect(() => {
    if (!schoolId || !permissoesResolvidas) return
    listarJustificativasAtivas(schoolId, pessoaId)
      .then(setJustificativasAtivas)
      .catch(() => setJustificativasAtivas([]))
  }, [schoolId, pessoaId, permissoesResolvidas])

  const carregar = useCallback(async () => {
    if (!permissoesResolvidas) return
    const chaveCarga = `${turmaId}|${ano}|${mes}|${pessoaId ?? ''}`
    if (chaveCargaRef.current === chaveCarga) return
    chaveCargaRef.current = chaveCarga
    const requestId = ++requestRef.current
    setLoading(true)
    setErro(false)
    setResultado(null)
    try {
      const [resultadoDias, lista] = await Promise.all([
        getDiasLetivosDaTurma(turmaId, ano, mes, pessoaId, schoolId),
        listarFrequenciasDia(turmaId, ano, mes, pessoaId),
      ])
      if (requestRef.current !== requestId) return

      setResultado(resultadoDias)

      const map = new Map<string, FrequenciaDia['status']>()
      const meta = new Map<string, JustificativaRegistroMeta>()
      lista.forEach(f => {
        if (!f.status) return
        const parts = f.dia_letivo.split('-')
        const dia = parseInt(parts[2], 10)
        const chave = `${f.aluno_id}_${dia}`
        map.set(chave, f.status)
        if (f.justificativa_id || f.justificativa_origem) {
          meta.set(chave, {
            justificativa_id: f.justificativa_id ?? null,
            justificativa_descricao: f.justificativa_descricao ?? null,
            justificativa_inativa: f.justificativa_inativa ?? false,
            justificativa_observacao: f.justificativa_observacao ?? null,
            justificativa_origem: f.justificativa_origem ?? null,
            justificativa_abonada: f.justificativa_abonada ?? null,
          })
        }
      })
      setFrequencias(map)
      setMetaJustificativas(meta)
    } catch {
      if (requestRef.current === requestId) {
        setErro(true)
        toast.error('Erro ao carregar dias letivos')
      }
    } finally {
      if (requestRef.current === requestId) setLoading(false)
    }
  }, [turmaId, ano, mes, pessoaId, schoolId, permissoesResolvidas])

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { carregar() }, [carregar])

  const aplicarResultadoJustificativa = useCallback(
    (chave: string, resultado: { status: FrequenciaDia['status']; meta: JustificativaRegistroMeta | null }) => {
      setFrequencias(prev => {
        const next = new Map(prev)
        if (resultado.status) next.set(chave, resultado.status)
        else next.delete(chave)
        return next
      })
      setMetaJustificativas(prev => {
        const next = new Map(prev)
        if (resultado.meta) next.set(chave, resultado.meta)
        else next.delete(chave)
        return next
      })
      onFrequenciaChangeRef.current?.()
    },
    []
  )

  const dias = useMemo(() => resultado?.dias ?? [], [resultado])
  const datas = useMemo(() => resultado?.datas ?? [], [resultado])

  const datasComRegistro = useMemo(() => {
    const set = new Set<string>()
    frequencias.forEach((_, key) => {
      const dia = key.slice(key.lastIndexOf('_') + 1)
      set.add(`${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`)
    })
    return set
  }, [frequencias, ano, mes])

  const diasRegistrados = useMemo(
    () => datas.filter(data => datasComRegistro.has(data)).length,
    [datas, datasComRegistro]
  )
  const diasPendentes = Math.max((resultado?.totalMes ?? 0) - diasRegistrados, 0)
  const registrosForaDoCalendario = useMemo(() => {
    const datasSet = new Set(datas)
    return [...datasComRegistro].filter(data => !datasSet.has(data)).sort()
  }, [datas, datasComRegistro])

  const pessoaIdRef = useRef(pessoaId)
  const alunosRef = useRef(alunos)
  const onFrequenciaChangeRef = useRef(onFrequenciaChange)

  useEffect(() => {
    alunosRef.current = alunos
  }, [alunos])

  useEffect(() => {
    pessoaIdRef.current = pessoaId
  }, [pessoaId])

  useEffect(() => {
    onFrequenciaChangeRef.current = onFrequenciaChange
  }, [onFrequenciaChange])

  if (!filaRef.current) {
    filaRef.current = criarFilaSalvamento<FrequenciaDia['status'] | null>(
      async (chave, status) => {
        const separador = chave.lastIndexOf('_')
        const alunoId = chave.slice(0, separador)
        const dia = chave.slice(separador + 1)
        const diaStr = `${anoRef.current}-${String(mesRef.current).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
        try {
          const resposta = await registrarFrequenciaDia(
            schoolIdRef.current,
            turmaIdRef.current,
            alunoId,
            diaStr,
            status,
            pessoaIdRef.current
          )
          if (!resposta.success) {
            return {
              ok: false,
              erro: resposta.error || 'Erro ao registrar frequência',
              extra: (resposta as { bloqueados?: ItemFrequenciaBloqueado[] }).bloqueados || [],
            }
          }
          return { ok: true, valor: status }
        } catch {
          return { ok: false, erro: 'Erro ao registrar frequência' }
        }
      },
      (chave, _geracao, resultado) => {
        setSalvando(prev => {
          const next = new Set(prev)
          next.delete(chave)
          return next
        })
        resultadoOkRef.current.set(chave, resultado.ok)
        if (!resultado.ok) {
          const anteriores = statusAnteriorRef.current.get(chave) ?? null
          setFrequencias(prev => {
            const next = new Map(prev)
            if (anteriores) next.set(chave, anteriores)
            else next.delete(chave)
            return next
          })
          const metaAnterior = metaAnteriorRef.current.get(chave) ?? null
          setMetaJustificativas(prev => {
            const next = new Map(prev)
            if (metaAnterior) next.set(chave, metaAnterior)
            else next.delete(chave)
            return next
          })
          const itens = ((resultado.extra as ItemFrequenciaBloqueado[]) || []).map(item => ({
            ...item,
            aluno_nome: alunosRef.current.find(a => a.id === item.aluno_id)?.nome_completo,
          }))
          if (itens.length > 0) setBloqueados(itens)
          toast.error(resultado.erro)
          return
        }
        onFrequenciaChangeRef.current?.()
      }
    )
  }

  const aplicarOtimista = (
    key: string,
    status: FrequenciaDia['status'] | null,
    anterior: FrequenciaDia['status'] | null
  ) => {
    statusAnteriorRef.current.set(key, anterior)
    setFrequencias(prev => {
      const next = new Map(prev)
      if (status) next.set(key, status)
      else next.delete(key)
      return next
    })
    setSalvando(prev => new Set(prev).add(key))
    filaRef.current?.agendar(key, status)
  }

  const handleRegistrar = (alunoId: string, dia: number, status: FrequenciaDia['status'] | null) => {
    if (readOnly) return
    const key = `${alunoId}_${dia}`
    const anterior = frequencias.get(key) ?? null
    if (anterior === status) return
    setPopoverOpen(null)
    aplicarOtimista(key, status, anterior)
    metaAnteriorRef.current.set(key, metaJustificativas.get(key) ?? null)
    setMetaJustificativas(prev => {
      const next = new Map(prev)
      next.delete(key)
      return next
    })
    if (status === 'FJ') {
      void filaRef.current?.flush(key).then(() => {
        if (resultadoOkRef.current.get(key)) setJustificativaAlvo({ alunoId, dia })
      })
    }
  }

  const handleMarcarTodosDia = async (dia: number, status: FrequenciaDia['status'] | null) => {
    if (readOnly) return
    const diaStr = `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
    const alunosValidos = alunos.filter(al => {
      if (al.data_matricula && diaStr < al.data_matricula) return false
      if (al.data_saida && diaStr > al.data_saida) return false
      return true
    })
    if (alunosValidos.length === 0) { toast.info('Nenhum aluno ativo nesta data'); return }

    // Garante que escritas individuais pendentes não sobrescrevam o lote.
    await Promise.all(alunosValidos.map(aluno => filaRef.current?.flush(`${aluno.id}_${dia}`)))

    try {
      const result = await registrarFrequenciaDiaLote(
        schoolId, turmaId,
        alunosValidos.map(a => a.id), diaStr, status, pessoaId
      )
      const itensBloqueados = ((result as { bloqueados?: ItemFrequenciaBloqueado[] }).bloqueados || []).map(
        item => ({ ...item, aluno_nome: alunos.find(a => a.id === item.aluno_id)?.nome_completo })
      )
      if (itensBloqueados.length > 0) setBloqueados(itensBloqueados)
      if (!result.success) {
        toast.error(result.error || 'Erro ao marcar frequência')
        return
      }
      const aplicados = alunosValidos.filter(
        aluno => !itensBloqueados.some(item => item.aluno_id === aluno.id)
      )
      setFrequencias(prev => {
        const next = new Map(prev)
        aplicados.forEach(aluno => {
          const key = `${aluno.id}_${dia}`
          if (status) { next.set(key, status) }
          else { next.delete(key) }
        })
        return next
      })
      setMetaJustificativas(prev => {
        const next = new Map(prev)
        aplicados.forEach(aluno => next.delete(`${aluno.id}_${dia}`))
        return next
      })
      if (itensBloqueados.length === 0) {
        toast.success(status === 'P' ? 'Todos presentes' : status === 'F' ? 'Todos ausentes' : 'Registros removidos')
      }
      onFrequenciaChange?.()
    } catch {
      toast.error('Erro ao marcar frequência')
    }
  }

  const nomeDiaSemana = (dia: number) => {
    const d = new Date(ano, mes - 1, dia)
    return d.toLocaleDateString('pt-BR', { weekday: 'short' }).slice(0, 3).toUpperCase()
  }

  const tituloCelula = (status: FrequenciaDia['status'], meta?: JustificativaRegistroMeta) => {
    if (status === 'FJ') {
      if (meta?.justificativa_origem === 'coordenacao' || meta?.justificativa_origem === 'secretaria') {
        return 'Justificada pela coordenação/secretaria'
      }
      if (!meta?.justificativa_id) return 'Justificativa pendente'
      const descricao = `${meta.justificativa_descricao || 'Justificativa'}${meta.justificativa_inativa ? ' (inativa)' : ''}`
      return `${descricao} — ${meta.justificativa_abonada ? 'Abonada' : 'Não abonada'}`
    }
    return status ? 'Clique para alterar' : 'Clique para registrar'
  }

  const alunosVisiveis = alunos.filter(a => !a.data_saida)

  const resumoPorDia: { dia: number; totalP: number; totalF: number; totalFJ: number }[] = []
  if (dias.length > 0) {
    dias.forEach(dia => {
      let totalP = 0, totalF = 0, totalFJ = 0
      alunosVisiveis.forEach(aluno => {
        const key = `${aluno.id}_${dia}`
        const s = frequencias.get(key)
        if (s === 'P') totalP++
        else if (s === 'F') totalF++
        else if (s === 'FJ') totalFJ++
      })
      resumoPorDia.push({ dia, totalP, totalF, totalFJ })
    })
  }

  const tabelaTemConteudo = dias.some(dia => {
    const diaStr = `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
    return diaStr <= hojeStr
  })

  const diaStrDe = (dia: number) => `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (dias.length === 0) {
      setDiaSel(null)
      return
    }
    if (!diaSel || !dias.includes(diaSel)) {
      const primeiroPassado = dias.find(d => diaStrDe(d) <= hojeStr)
      setDiaSel(primeiroPassado ?? dias[0])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dias, ano, mes])
  /* eslint-enable react-hooks/set-state-in-effect */

  const periodoAlunoDia = (aluno: (typeof alunosVisiveis)[number], diaStr: string): string | null => {
    if (aluno.data_matricula && diaStr < aluno.data_matricula) return 'Aluno ainda não matriculado nesta data'
    if (aluno.data_saida && diaStr > aluno.data_saida) return 'Aluno não pertence mais à turma nesta data'
    return null
  }

  const mobileRows: AlunoPresencaRow[] = diaSel !== null
    ? alunosVisiveis.map(aluno => {
        const diaStr = diaStrDe(diaSel)
        const motivo = periodoAlunoDia(aluno, diaStr)
        const meta = metaJustificativas.get(`${aluno.id}_${diaSel}`)
        return {
          id: aluno.id,
          nome: aluno.nome_completo,
          status: frequencias.get(`${aluno.id}_${diaSel}`) || null,
          disabled: readOnly || diaStr > hojeStr || motivo !== null,
          disabledReason: motivo || (diaStr > hojeStr ? 'Data futura' : undefined),
          justificativa: {
            pendente: !meta?.justificativa_id,
            descricao: meta?.justificativa_descricao ?? null,
            bloqueada:
              meta?.justificativa_origem === 'coordenacao' || meta?.justificativa_origem === 'secretaria',
          },
        }
      })
    : []

  const diaAtualStr = diaSel !== null ? diaStrDe(diaSel) : null
  const mobileAllPresent = diaSel !== null && diaAtualStr !== null && diaAtualStr <= hojeStr
    ? (() => {
        const validos = alunosVisiveis.filter(al => periodoAlunoDia(al, diaAtualStr) === null)
        return validos.length > 0 && validos.every(al => frequencias.get(`${al.id}_${diaSel}`) === 'P')
      })()
    : false

  function renderEstadoVazio(motivo: DiasLetivosTurmaResultado['motivo']) {
    const acaoCalendarios = (
      <Button asChild>
        <Link href="/gestao-academica/estrutura-academica">Abrir Calendários</Link>
      </Button>
    )
    const acaoTurma = (
      <Button asChild variant="outline">
        <Link href="/gestao-turmas/turmas">Ajustar turma</Link>
      </Button>
    )

    if (motivo === 'sem_calendario') {
      return (
        <EmptyState
          icon={CalendarDays}
          title="Calendário da etapa não configurado"
          description="Configure o calendário da etapa para que os dias letivos apareçam no Diário de Classe."
          action={acaoCalendarios}
        />
      )
    }

    if (motivo === 'sem_funcionamento') {
      return (
        <EmptyState
          icon={AlertTriangle}
          title="Dias de funcionamento da turma não configurados"
          description="Ajuste os dias de funcionamento da turma para registrar a frequência."
          action={acaoTurma}
        />
      )
    }

    if (motivo === 'sem_dias_aplicaveis') {
      return (
        <EmptyState
          icon={CalendarDays}
          title="Nenhum dia letivo aplicável à turma neste mês"
          description="O calendário possui dias letivos, mas nenhum coincide com os dias de funcionamento da turma."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              {acaoCalendarios}
              {acaoTurma}
            </div>
          }
        />
      )
    }

    return (
      <EmptyState
        icon={CalendarDays}
        title="Nenhum dia letivo encontrado para este mês"
        description="O calendário da etapa não possui dias letivos neste mês."
        action={acaoCalendarios}
      />
    )
  }

  const motivo = resultado?.motivo
  const totalMes = resultado?.totalMes ?? 0
  const totalCalendarioMes = resultado?.totalCalendarioMes ?? 0
  const totalPeriodo = resultado?.totalPeriodo ?? 0
  const temPeriodos = resultado?.temPeriodos ?? false
  const diferencaCalendario = totalCalendarioMes - totalMes

  return (
    <div className="min-w-0 max-w-full p-4 sm:p-6 space-y-5">
      <div className="flex items-center">
        <SeletorMes
          ano={ano}
          mes={mes}
          onChange={(a, m) => { setAno(a); setMes(m) }}
        />
      </div>

      {resultado && (
        <div className="flex flex-wrap gap-3">
          <div className="rounded-md border border-border bg-card px-3 py-2 text-center whitespace-nowrap">
            <div className="text-base font-bold text-foreground tabular-nums">{totalMes}</div>
            <div className="text-[11px] text-muted-foreground mt-0.5">Dias Letivos no mês</div>
          </div>
          <div className="rounded-md border border-border bg-card px-3 py-2 text-center whitespace-nowrap">
            <div className="text-base font-bold text-primary tabular-nums">{totalPeriodo}</div>
            <div className="text-[11px] text-muted-foreground mt-0.5">Total do período</div>
            <div className="text-[10px] text-muted-foreground/80 mt-0.5">
              {temPeriodos ? 'Soma dos bimestres' : 'Total do calendário'}
            </div>
          </div>
          <div className="rounded-md border border-border bg-card px-3 py-2 text-center whitespace-nowrap">
            <div className="text-base font-bold text-success tabular-nums">{diasRegistrados}</div>
            <div className="text-[11px] text-muted-foreground mt-0.5">Dias c/ Registro</div>
          </div>
          <div className="rounded-md border border-border bg-card px-3 py-2 text-center whitespace-nowrap">
            <div className="text-base font-bold text-warning tabular-nums">{diasPendentes}</div>
            <div className="text-[11px] text-muted-foreground mt-0.5">Dias Pendentes</div>
          </div>
        </div>
      )}

      {diferencaCalendario > 0 && motivo === 'ok' && (
        <p className="text-[13px] text-muted-foreground">
          {diferencaCalendario} dia(s) letivo(s) do calendário não fazem parte dos dias de funcionamento da turma.
        </p>
      )}

      {!loading && registrosForaDoCalendario.length > 0 && (
        <div role="status" className="rounded-lg border border-warning/30 bg-warning/10 px-4 py-3 text-[13px] text-foreground">
          <div className="flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 text-warning mt-0.5 shrink-0" />
            <div>
              <p className="font-medium">Existem registros de frequência fora do calendário atual.</p>
              <p className="text-muted-foreground mt-0.5">
                {registrosForaDoCalendario.map(data => formatarDataBR(data)).join(', ')}. Os registros foram preservados e não são editáveis.
              </p>
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="py-8 text-center text-muted-foreground text-sm">Carregando dias letivos...</div>
      ) : erro ? (
        <EmptyState
          icon={AlertTriangle}
          title="Não foi possível carregar os dias letivos"
          description="Tente novamente em alguns instantes."
          action={<Button onClick={carregar}>Recarregar</Button>}
        />
      ) : motivo && motivo !== 'ok' ? (
        renderEstadoVazio(motivo)
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg bg-muted/40 border border-border px-4 py-2.5 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="flex h-4 w-4 items-center justify-center rounded-sm bg-success"><Check className="h-2.5 w-2.5 text-white" /></span>
              Presente
            </span>
            <span className="flex items-center gap-1.5">
              <span className="flex h-4 w-4 items-center justify-center rounded-sm bg-destructive"><X className="h-2.5 w-2.5 text-white" /></span>
              Ausente
            </span>
            <span className="flex items-center gap-1.5">
              <span className="flex h-4 w-4 items-center justify-center rounded-sm bg-warning"><AlertTriangle className="h-2.5 w-2.5 text-white" /></span>
              Justificado
            </span>
            <span className="flex items-center gap-1.5">
              <span className="flex h-4 w-4 items-center justify-center rounded-sm border border-warning text-warning"><AlertTriangle className="h-2.5 w-2.5" /></span>
              Justificado (pendente)
            </span>
            <span className="hidden sm:block text-muted-foreground/40">|</span>
            <span className="flex items-center gap-1.5 rounded-md bg-primary/10 text-primary font-medium px-2.5 py-1">
              <Info className="h-3.5 w-3.5" />
              Clique na célula para abrir opções
            </span>
          </div>

          <div className="hidden md:block overflow-x-auto max-w-full border border-border rounded-lg">
            <Table className="min-w-max text-xs">
              <TableHeader>
                <TableRow>
                  <TableHead className="sticky left-0 bg-muted/50 text-left py-2.5 px-3 min-w-[180px] z-20 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Aluno
                  </TableHead>
                  {dias.map(dia => {
                    const diaStr = `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
                    const isFuture = diaStr > hojeStr
                    const alunosAtivos = alunosVisiveis.filter(al => {
                      if (al.data_matricula && diaStr < al.data_matricula) return false
                      if (al.data_saida && diaStr > al.data_saida) return false
                      return true
                    })
                    const allPresent = alunosAtivos.length > 0 && alunosAtivos.every(al => {
                      const k = `${al.id}_${dia}`
                      return frequencias.get(k) === 'P'
                    })

                    return (
                      <TableHead
                        key={dia}
                        className={cn(
                          "py-2 px-1 text-center border-l border-border min-w-[48px]",
                          isFuture ? "opacity-50" : "cursor-pointer"
                        )}
                      >
                        <div className="text-[13px] font-bold tabular-nums">{dia}</div>
                        <div className="text-[10px] font-normal text-muted-foreground">{nomeDiaSemana(dia)}</div>
                        {!isFuture && (
                          <div className="flex justify-center mt-0.5">
                            <Popover
                              open={popoverOpen === `header_dia_${dia}`}
                              onOpenChange={(o) => setPopoverOpen(o ? `header_dia_${dia}` : null)}
                            >
                              <PopoverTrigger asChild>
                                <button
                                  type="button"
                                  className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[9px] font-semibold text-primary/70 hover:text-primary hover:bg-primary/10 transition-colors"
                                  title="Opções de frequência"
                                >
                                  <Users className="h-2.5 w-2.5" />
                                  {allPresent ? 'Limpar' : 'Todos'}
                                </button>
                              </PopoverTrigger>
                              <PopoverContent side="bottom" align="center" className="w-52 p-1" sideOffset={4}>
                                <div className="flex flex-col gap-0.5">
                                  <button
                                    type="button"
                                    onClick={() => handleMarcarTodosDia(dia, allPresent ? null : 'P')}
                                    className="flex items-center gap-2.5 rounded-md px-3 py-2 text-[13px] font-medium transition-colors w-full text-left text-foreground hover:bg-muted"
                                  >
                                    <span className={cn(
                                      "flex h-5 w-5 items-center justify-center rounded-sm",
                                      allPresent ? "bg-muted text-muted-foreground" : "bg-success text-white"
                                    )}>
                                      <Check className="h-3 w-3" />
                                    </span>
                                    {allPresent ? 'Limpar' : 'Marcar todos como presente'}
                                  </button>
                                </div>
                              </PopoverContent>
                            </Popover>
                          </div>
                        )}
                      </TableHead>
                    )
                  })}
                </TableRow>
              </TableHeader>
              <TableBody>
                {alunosVisiveis.map((aluno) => (
                  <TableRow key={aluno.id} className="hover:bg-muted/30 transition-colors">
                    <TableCell className="sticky left-0 bg-card py-2 px-3 text-sm font-medium z-10">
                      {aluno.nome_completo}
                    </TableCell>
                    {dias.map(dia => {
                      const key = `${aluno.id}_${dia}`
                      const status = frequencias.get(key) || null
                      const meta = metaJustificativas.get(key)
                      const pendente = status === 'FJ' && !meta?.justificativa_id
                      const isSaving = salvando.has(key)
                      const diaStr = `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
                      const isFuture = diaStr > hojeStr
                      const isBeforeMatricula = aluno.data_matricula ? diaStr < aluno.data_matricula : false
                      const isAfterSaida = aluno.data_saida ? diaStr > aluno.data_saida : false
                      const isOutsidePeriod = isBeforeMatricula || isAfterSaida
                      const disabled = readOnly || isSaving || isFuture || isOutsidePeriod
                      const popoverKey = `${key}_popover`

                      return (
                        <TableCell key={dia} className={cn(
                          "py-1 px-0.5 text-center border-l border-border",
                          isOutsidePeriod && "opacity-30"
                        )}>
                          {disabled || isOutsidePeriod ? (
                            <div
                              title={tituloCelula(status, meta)}
                              className={cn(
                                "h-8 w-8 rounded-md mx-auto flex items-center justify-center",
                                isFuture && "border border-dashed border-muted-foreground/20 bg-transparent",
                                isOutsidePeriod && "bg-transparent"
                              )}
                            >
                              {status === 'P' && <Check className="h-3.5 w-3.5 text-success" />}
                              {status === 'F' && <X className="h-3.5 w-3.5 text-destructive" />}
                              {status === 'FJ' && <AlertTriangle className="h-3.5 w-3.5 text-warning" />}
                            </div>
                          ) : (
                            <Popover open={popoverOpen === popoverKey} onOpenChange={(o) => setPopoverOpen(o ? popoverKey : null)}>
                              <PopoverTrigger asChild>
                                <button
                                  type="button"
                                  disabled={disabled || isSaving}
                                  className={cn(
                                    "h-8 w-8 rounded-md mx-auto flex items-center justify-center transition-all",
                                    !status && "border border-dashed border-muted-foreground/30 bg-transparent hover:border-primary/50 hover:bg-primary/5",
                                    status === 'P' && "bg-success text-white shadow-xs",
                                    status === 'F' && "bg-destructive text-white shadow-xs",
                                    status === 'FJ' && (pendente
                                      ? "border border-warning bg-warning/15 text-warning"
                                      : "bg-warning text-white shadow-xs"),
                                    isSaving && "opacity-50 animate-pulse",
                                    !disabled && "cursor-pointer"
                                  )}
                                  title={tituloCelula(status, meta)}
                                >
                                  {status === 'P' && <Check className="h-4 w-4" />}
                                  {status === 'F' && <X className="h-4 w-4" />}
                                  {status === 'FJ' && <AlertTriangle className="h-4 w-4" />}
                                  {!status && <span className="text-muted-foreground/30 text-[10px] font-medium">—</span>}
                                </button>
                              </PopoverTrigger>
                              <PopoverContent side="right" align="center" className="w-40 p-1" sideOffset={4}>
                                <div className="flex flex-col gap-0.5">
                                  {STATUS_LIST.map(item => {
                                    const isAtivo = status === item.value
                                    return (
                                      <button
                                        key={item.value}
                                        type="button"
                                        onClick={() => handleRegistrar(aluno.id, dia, isAtivo ? null : item.value)}
                                        className={cn(
                                          "flex items-center gap-2.5 rounded-md px-3 py-2 text-[13px] font-medium transition-colors w-full text-left",
                                          isAtivo ? item.classes : "text-foreground hover:bg-muted"
                                        )}
                                      >
                                        <span className={cn(
                                          "flex h-5 w-5 items-center justify-center rounded-sm",
                                          isAtivo ? "bg-white/20" : item.classes
                                        )}>
                                          {item.icon}
                                        </span>
                                        {isAtivo ? `Remover ${item.label}` : item.label}
                                      </button>
                                    )
                                  })}
                                  {status === 'FJ' && (
                                    <>
                                      <div className="my-1 border-t border-border" />
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setPopoverOpen(null)
                                          setJustificativaAlvo({ alunoId: aluno.id, dia })
                                        }}
                                        className="flex items-center gap-2.5 rounded-md px-3 py-2 text-[13px] font-medium transition-colors w-full text-left text-foreground hover:bg-muted"
                                      >
                                        <span className="flex h-5 w-5 items-center justify-center rounded-sm border border-warning/40 text-warning">
                                          <FileText className="h-3 w-3" />
                                        </span>
                                        Informar justificativa
                                      </button>
                                    </>
                                  )}
                                </div>
                              </PopoverContent>
                            </Popover>
                          )}
                        </TableCell>
                      )
                    })}
                  </TableRow>
                ))}

                {tabelaTemConteudo && (
                  <TableRow className="bg-muted/30 border-t-2 border-border font-medium">
                    <TableCell className="sticky left-0 bg-muted/30 py-2 px-3 text-[12px] font-semibold text-foreground z-10">
                      Resumo
                    </TableCell>
                    {resumoPorDia.map(r => (
                      <TableCell key={`res_${r.dia}`} className="py-2 px-1 text-center border-l border-border">
                        <div className="flex flex-col items-center gap-1 text-[11px]">
                          <span className="text-success font-semibold">{r.totalP} P</span>
                          <span className="text-destructive font-semibold">{r.totalF} F</span>
                          <span className="text-warning font-semibold">{r.totalFJ} FJ</span>
                        </div>
                      </TableCell>
                    ))}
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          <div className="md:hidden space-y-4">
            <Select value={diaSel !== null ? String(diaSel) : ''} onValueChange={(v) => setDiaSel(Number(v))}>
              <SelectTrigger className="w-full h-11" aria-label="Selecionar dia">
                <SelectValue placeholder="Selecione um dia" />
              </SelectTrigger>
              <SelectContent>
                {dias.map(d => (
                  <SelectItem key={d} value={String(d)}>
                    Dia {d} · {nomeDiaSemana(d)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {diaSel !== null && diaAtualStr !== null && (
              <>
                <Button
                  className="w-full min-h-[44px] text-[14px] font-semibold"
                  disabled={readOnly || diaAtualStr > hojeStr}
                  onClick={() => handleMarcarTodosDia(diaSel, mobileAllPresent ? null : 'P')}
                >
                  <Users className="h-4 w-4 mr-2" />
                  {mobileAllPresent ? 'Limpar marcações' : 'Todos presentes'}
                </Button>
                <ListaPresencaMobile
                  alunos={mobileRows}
                  onChange={(alunoId, status) => handleRegistrar(alunoId, diaSel, status)}
                  onJustificar={(alunoId) => setJustificativaAlvo({ alunoId, dia: diaSel })}
                  emptyMessage="Nenhum aluno ativo nesta turma."
                />
              </>
            )}
          </div>
        </>
      )}

      <JustificativaDialog
        open={!!justificativaAlvo}
        onOpenChange={(open) => !open && setJustificativaAlvo(null)}
        turmaId={turmaId}
        alunoId={justificativaAlvo?.alunoId || ''}
        alunoNome={alunos.find(a => a.id === justificativaAlvo?.alunoId)?.nome_completo}
        tipo="dia"
        diaLetivo={justificativaAlvo ? diaStrDe(justificativaAlvo.dia) : undefined}
        status={
          justificativaAlvo
            ? frequencias.get(`${justificativaAlvo.alunoId}_${justificativaAlvo.dia}`) ?? null
            : null
        }
        meta={
          justificativaAlvo
            ? metaJustificativas.get(`${justificativaAlvo.alunoId}_${justificativaAlvo.dia}`)
            : null
        }
        justificativas={justificativasAtivas}
        pessoaId={pessoaId}
        onSaved={(resultado) =>
          aplicarResultadoJustificativa(
            justificativaAlvo ? `${justificativaAlvo.alunoId}_${justificativaAlvo.dia}` : '',
            resultado
          )
        }
      />

      <FrequenciaBloqueadaDialog
        open={bloqueados.length > 0}
        onOpenChange={(open) => !open && setBloqueados([])}
        bloqueados={bloqueados}
      />
    </div>
  )
}
