'use client'

/* eslint-disable react-hooks/refs -- fila de escrita e timers baseados em refs */

import { useState, useEffect, useCallback, useRef } from 'react'
import { useAuth } from '@/components/providers/auth-provider'
import { usePermissoes } from '@/hooks/use-permissoes'
import {
  registrarFrequenciaAula,
  registrarFrequenciaAulaLote,
  listarFrequenciasAula,
  getAulasDaTurma,
  getEstatisticasFrequencia,
  type EstatisticasFrequencia,
  type AlunoMatriculado,
  type AulaQuadro,
  type FrequenciaAula,
} from '@/lib/actions/diario-classe'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { StatusBadge } from '@/components/feedback/status-badge'
import { Check, X, AlertTriangle, Info, Users, FileText } from 'lucide-react'
import SeletorMes from './seletor-mes'
import ListaPresencaMobile, { type AlunoPresencaRow } from './lista-presenca-mobile'
import { JustificativaDialog } from './justificativa-dialog'
import { FrequenciaBloqueadaDialog } from './frequencia-bloqueada-dialog'
import { criarFilaSalvamento, type FilaSalvamento } from '@/lib/salvamento-fila'
import { listarJustificativasAtivas, type JustificativaAtiva } from '@/lib/actions/justificativas-falta'
import type { ItemFrequenciaBloqueado, JustificativaRegistroMeta } from '@/lib/justificativas-regras'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'

type DisciplinaItem = {
  id: string
  matriz_disciplina_id: string
  disciplina_id: string
  nome: string
  nome_abreviado: string
}

type Props = {
  turmaId: string
  alunos: AlunoMatriculado[]
  disciplinas: DisciplinaItem[]
  readOnly?: boolean
  onFrequenciaChange?: () => void
}

const STATUS_LIST: { value: FrequenciaAula['status']; label: string; icon: React.ReactNode; classes: string }[] = [
  { value: 'P', label: 'Presente', icon: <Check className="h-3.5 w-3.5" />, classes: 'bg-success text-white hover:bg-success/90' },
  { value: 'F', label: 'Ausente', icon: <X className="h-3.5 w-3.5" />, classes: 'bg-destructive text-white hover:bg-destructive/90' },
  { value: 'FJ', label: 'Justificado', icon: <AlertTriangle className="h-3.5 w-3.5" />, classes: 'bg-warning text-white hover:bg-warning/90' },
]

export default function FrequenciaPorAula({ turmaId, alunos, disciplinas, readOnly = false, onFrequenciaChange }: Props) {
  const hoje = new Date()
  const hojeStr = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`
  const [ano, setAno] = useState(hoje.getFullYear())
  const [mes, setMes] = useState(hoje.getMonth() + 1)
  const [disciplinaId, setDisciplinaId] = useState<string>('')
  const [aulas, setAulas] = useState<AulaQuadro[]>([])
  const [frequencias, setFrequencias] = useState<Map<string, FrequenciaAula['status']>>(new Map())
  const [loading, setLoading] = useState(false)
  const [estatisticas, setEstatisticas] = useState<EstatisticasFrequencia | null>(null)
  const [loadingStats, setLoadingStats] = useState(false)
  const { schoolId } = useAuth()
  const [salvando, setSalvando] = useState<Set<string>>(new Set())
  const [popoverOpen, setPopoverOpen] = useState<string | null>(null)
  const [aulaSel, setAulaSel] = useState<string | null>(null)
  const [justificativasAtivas, setJustificativasAtivas] = useState<JustificativaAtiva[]>([])
  const [metaJustificativas, setMetaJustificativas] = useState<Map<string, JustificativaRegistroMeta>>(new Map())
  const [justificativaAlvo, setJustificativaAlvo] = useState<{ alunoId: string; horarioId: string; dataAula: string } | null>(null)
  const [bloqueados, setBloqueados] = useState<ItemFrequenciaBloqueado[]>([])
  const statusAnteriorRef = useRef<Map<string, FrequenciaAula['status'] | null>>(new Map())
  const resultadoOkRef = useRef<Map<string, boolean>>(new Map())
  const metaAnteriorRef = useRef<Map<string, JustificativaRegistroMeta | null>>(new Map())
  const alunosRef = useRef(alunos)
  const filaRef = useRef<FilaSalvamento<FrequenciaAula['status'] | null> | null>(null)
  const tableRef = useRef<HTMLDivElement>(null)
  const schoolIdRef = useRef(schoolId)
  const turmaIdRef = useRef(turmaId)
  const chaveCargaRef = useRef('')

  const { pessoaId, resolved: permissoesResolvidas } = usePermissoes(schoolId || '')
  const pessoaIdRef = useRef(pessoaId)
  const disciplinaNomeRef = useRef('')

  useEffect(() => {
    const disciplina = disciplinas.find(d => d.id === disciplinaId)
    disciplinaNomeRef.current = disciplina?.nome || ''
  }, [disciplinas, disciplinaId])

  useEffect(() => {
    schoolIdRef.current = schoolId
    turmaIdRef.current = turmaId
  }, [schoolId, turmaId])

  useEffect(() => {
    pessoaIdRef.current = pessoaId
  }, [pessoaId])

  useEffect(() => {
    alunosRef.current = alunos
  }, [alunos])

  useEffect(() => {
    if (!schoolId || !permissoesResolvidas) return
    listarJustificativasAtivas(schoolId, pessoaId)
      .then(setJustificativasAtivas)
      .catch(() => setJustificativasAtivas([]))
  }, [schoolId, pessoaId, permissoesResolvidas])

  const carregar = useCallback(async () => {
    if (!permissoesResolvidas) return
    if (!disciplinaId || !turmaId) {
      setAulas([])
      setFrequencias(new Map())
      return
    }
    const chaveCarga = `${turmaId}|${disciplinaId}|${ano}|${mes}|${pessoaId ?? ''}`
    if (chaveCargaRef.current === chaveCarga) return
    chaveCargaRef.current = chaveCarga
    setLoading(true)
    try {
      const aulasData = await getAulasDaTurma(turmaId, disciplinaId, ano, mes, pessoaId)
      setAulas(aulasData)

      if (aulasData.length > 0) {
        const lista = await listarFrequenciasAula(turmaId, disciplinaId, ano, mes, pessoaId)
        const map = new Map<string, FrequenciaAula['status']>()
        const meta = new Map<string, JustificativaRegistroMeta>()
        lista.forEach(f => {
          const key = `${f.aluno_id}_${f.horario_id}_${f.data_aula}`
          map.set(key, f.status)
          if (f.justificativa_id || f.justificativa_origem) {
            meta.set(key, {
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
      } else {
        setFrequencias(new Map())
        setMetaJustificativas(new Map())
      }
    } catch {
      toast.error('Erro ao carregar aulas')
    } finally {
      setLoading(false)
    }
  }, [turmaId, disciplinaId, ano, mes, pessoaId, permissoesResolvidas])

  useEffect(() => { carregar() }, [carregar])

  const aplicarResultadoJustificativa = useCallback(
    (chave: string, resultado: { status: FrequenciaAula['status']; meta: JustificativaRegistroMeta | null }) => {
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

  useEffect(() => {
    if (!disciplinaId || !turmaId || !permissoesResolvidas) {
      setEstatisticas(null)
      return
    }
    setLoadingStats(true)
    getEstatisticasFrequencia(turmaId, disciplinaId, pessoaId)
      .then(setEstatisticas)
      .catch(() => {})
      .finally(() => setLoadingStats(false))
  }, [disciplinaId, turmaId, pessoaId, permissoesResolvidas])

  const recarregarEstatisticas = useCallback(() => {
    if (!disciplinaId || !turmaId) return
    getEstatisticasFrequencia(turmaId, disciplinaId, pessoaId)
      .then(setEstatisticas)
      .catch(() => {})
  }, [disciplinaId, turmaId, pessoaId])

  const recarregarRef = useRef(recarregarEstatisticas)
  const onFrequenciaChangeRef = useRef(onFrequenciaChange)

  useEffect(() => {
    recarregarRef.current = recarregarEstatisticas
  }, [recarregarEstatisticas])

  useEffect(() => {
    onFrequenciaChangeRef.current = onFrequenciaChange
  }, [onFrequenciaChange])

  if (!filaRef.current) {
    filaRef.current = criarFilaSalvamento<FrequenciaAula['status'] | null>(
      async (chave, status) => {
        const [alunoId, horarioId, dataAula] = chave.split('_')
        try {
          const result = await registrarFrequenciaAula(
            schoolIdRef.current,
            turmaIdRef.current,
            horarioId,
            alunoId,
            dataAula,
            status,
            pessoaIdRef.current
          )
          if (!result.success) {
            return {
              ok: false as const,
              erro: result.error || 'Erro ao registrar frequência',
              extra: (result as { bloqueados?: ItemFrequenciaBloqueado[] }).bloqueados || [],
            }
          }
          return { ok: true as const, valor: status }
        } catch {
          return { ok: false as const, erro: 'Erro ao registrar frequência' }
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
          const anterior = statusAnteriorRef.current.get(chave) ?? null
          setFrequencias(prev => {
            const next = new Map(prev)
            if (anterior) next.set(chave, anterior)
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
            disciplina_nome: item.disciplina_nome || disciplinaNomeRef.current,
          }))
          if (itens.length > 0) setBloqueados(itens)
          toast.error(resultado.erro)
          return
        }
        recarregarRef.current()
        onFrequenciaChangeRef.current?.()
      }
    )
  }

  const aplicarOtimista = (
    key: string,
    status: FrequenciaAula['status'] | null,
    anterior: FrequenciaAula['status'] | null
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

  const handleRegistrar = (
    alunoId: string,
    horarioId: string,
    dataAula: string,
    status: FrequenciaAula['status'] | null
  ) => {
    if (readOnly) return
    const key = `${alunoId}_${horarioId}_${dataAula}`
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
        if (resultadoOkRef.current.get(key)) setJustificativaAlvo({ alunoId, horarioId, dataAula })
      })
    }
  }

  const handleMarcarTodos = async (horarioId: string, dataAula: string, status: FrequenciaAula['status'] | null) => {
    if (readOnly) return
    const alunosValidos = alunos.filter(aluno => {
      if (aluno.data_matricula && dataAula < aluno.data_matricula) return false
      if (aluno.data_saida && dataAula > aluno.data_saida) return false
      return true
    })
    if (alunosValidos.length === 0) {
      toast.info('Nenhum aluno ativo nesta data')
      return
    }

    await Promise.all(alunosValidos.map(aluno => filaRef.current?.flush(`${aluno.id}_${horarioId}_${dataAula}`)))

    try {
      const result = await registrarFrequenciaAulaLote(
        schoolId, turmaId, horarioId,
        alunosValidos.map(a => a.id), dataAula, status, pessoaId
      )
      const itensBloqueados = ((result as { bloqueados?: ItemFrequenciaBloqueado[] }).bloqueados || []).map(
        (item) => ({
          ...item,
          aluno_nome: alunos.find(a => a.id === item.aluno_id)?.nome_completo,
          disciplina_nome: item.disciplina_nome || disciplinaNomeRef.current,
        })
      )
      if (itensBloqueados.length > 0) setBloqueados(itensBloqueados)
      if (!result.success) {
        toast.error(result.error || 'Erro ao marcar frequência em lote')
        return
      }
      const aplicados = alunosValidos.filter(
        aluno => !itensBloqueados.some(item => item.aluno_id === aluno.id)
      )
      setFrequencias(prev => {
        const next = new Map(prev)
        aplicados.forEach(aluno => {
          const key = `${aluno.id}_${horarioId}_${dataAula}`
          if (status) { next.set(key, status) }
          else { next.delete(key) }
        })
        return next
      })
      setMetaJustificativas(prev => {
        const next = new Map(prev)
        aplicados.forEach(aluno => next.delete(`${aluno.id}_${horarioId}_${dataAula}`))
        return next
      })
      if (itensBloqueados.length === 0) {
        toast.success(status === 'P' ? 'Todos marcados como presente' : status === 'F' ? 'Todos marcados como ausente' : 'Frequências removidas')
      }
      recarregarEstatisticas()
      onFrequenciaChange?.()
    } catch {
      toast.error('Erro ao marcar frequência em lote')
    }
  }

  const aulasPorData = aulas.reduce<{ data: string; diaSemana: string; aulas: AulaQuadro[] }[]>((acc, aula) => {
    const grupo = acc.find(g => g.data === aula.data)
    if (grupo) {
      grupo.aulas.push(aula)
    } else {
      const d = new Date(aula.data + 'T12:00:00')
      const diaSemana = d.toLocaleDateString('pt-BR', { weekday: 'short' }).toUpperCase().replace('.', '')
      acc.push({ data: aula.data, diaSemana, aulas: [aula] })
    }
    return acc
  }, [])

  const formatarDataCurta = (dataStr: string) => {
    const d = new Date(dataStr + 'T12:00:00')
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
  }

  const alunosVisiveis = alunos.filter(a => !a.data_saida)

  const resumoPorAula = aulasPorData.map(grupo =>
    grupo.aulas.map(aula => {
      let totalP = 0, totalF = 0, totalFJ = 0
      alunosVisiveis.forEach(aluno => {
        const key = `${aluno.id}_${aula.horario_id}_${aula.data}`
        const s = frequencias.get(key)
        if (s === 'P') totalP++
        else if (s === 'F') totalF++
        else if (s === 'FJ') totalFJ++
      })
      return { horario_id: aula.horario_id, data: aula.data, totalP, totalF, totalFJ }
    })
  ).flat()

  const resumoMap = new Map(resumoPorAula.map(r => [`${r.horario_id}_${r.data}`, r]))

  const tabelaTemConteudo = aulasPorData.some(grupo =>
    grupo.aulas.some(aula => {
      const hojeLocal = new Date()
      const aulaDate = new Date(aula.data + 'T12:00:00')
      return aulaDate <= hojeLocal
    })
  )

  const aulasFlat = aulasPorData.flatMap(grupo => grupo.aulas)
  const chaveAula = (a: AulaQuadro) => `${a.horario_id}_${a.data}`

  useEffect(() => {
    const chaves = aulasFlat.map(chaveAula)
    if (chaves.length === 0) {
      setAulaSel(null)
      return
    }
    if (!aulaSel || !chaves.includes(aulaSel)) {
      const primeiraPassada = chaves.find(k => (k.split('_').pop() || '') <= hojeStr)
      setAulaSel(primeiraPassada ?? chaves[0])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aulas])

  const aulaAtual = aulasFlat.find(a => chaveAula(a) === aulaSel) ?? null

  const rotuloAula = (a: AulaQuadro) =>
    `${formatarDataCurta(a.data)} · Aula ${a.numero_aula}ª${a.origem === 'extra' ? ' (extra)' : ''} · ${a.horario_inicial}`

  const periodoAlunoAula = (aluno: (typeof alunosVisiveis)[number], dataAula: string): string | null => {
    if (aluno.data_matricula && dataAula < aluno.data_matricula) return 'Aluno ainda não matriculado nesta data'
    if (aluno.data_saida && dataAula > aluno.data_saida) return 'Aluno não pertence mais à turma nesta data'
    return null
  }

  const mobileRows: AlunoPresencaRow[] = aulaAtual
    ? alunosVisiveis.map(aluno => {
        const motivo = periodoAlunoAula(aluno, aulaAtual.data)
        const meta = metaJustificativas.get(`${aluno.id}_${aulaAtual.horario_id}_${aulaAtual.data}`)
        return {
          id: aluno.id,
          nome: aluno.nome_completo,
          status: frequencias.get(`${aluno.id}_${aulaAtual.horario_id}_${aulaAtual.data}`) || null,
          disabled: readOnly || aulaAtual.data > hojeStr || motivo !== null,
          disabledReason: motivo || (aulaAtual.data > hojeStr ? 'Data futura' : undefined),
          justificativa: {
            pendente: !meta?.justificativa_id,
            descricao: meta?.justificativa_descricao ?? null,
            bloqueada:
              meta?.justificativa_origem === 'coordenacao' || meta?.justificativa_origem === 'secretaria',
          },
        }
      })
    : []

  const mobileAllPresent = aulaAtual
    ? alunosVisiveis
        .filter(al => periodoAlunoAula(al, aulaAtual.data) === null)
        .map(al => frequencias.get(`${al.id}_${aulaAtual.horario_id}_${aulaAtual.data}`))
        .filter(Boolean).length > 0 &&
      alunosVisiveis
        .filter(al => periodoAlunoAula(al, aulaAtual.data) === null)
        .every(al => frequencias.get(`${al.id}_${aulaAtual.horario_id}_${aulaAtual.data}`) === 'P')
    : false

  return (
    <div className="min-w-0 max-w-full p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center gap-4">
        <div>
          <Select value={disciplinaId} onValueChange={setDisciplinaId}>
            <SelectTrigger className="min-w-[220px]">
              <SelectValue placeholder="Selecione uma disciplina" />
            </SelectTrigger>
            <SelectContent>
              {disciplinas.map(d => (
                <SelectItem key={d.matriz_disciplina_id} value={d.matriz_disciplina_id}>
                  {d.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <SeletorMes ano={ano} mes={mes} onChange={(a, m) => { setAno(a); setMes(m) }} />
      </div>

      {!disciplinaId ? (
        <div className="py-12 text-center text-muted-foreground">
          <p className="text-sm">Selecione uma disciplina para lançar a frequência.</p>
        </div>
      ) : loading ? (
        <div className="py-8 text-center text-muted-foreground text-sm">Carregando aulas...</div>
      ) : aulas.length === 0 ? (
        <div className="py-12 text-center text-muted-foreground">
          <p className="text-sm">Nenhuma aula encontrada para esta disciplina neste mês.</p>
          <p className="text-xs mt-1">Verifique o quadro de horários da turma.</p>
        </div>
      ) : (
        <>
          {loadingStats ? (
            <div className="text-xs text-muted-foreground mb-4">Carregando indicadores...</div>
          ) : estatisticas && (
            <div className="flex flex-wrap gap-3">
              <div className="rounded-md border border-border bg-card px-3 py-2 text-center whitespace-nowrap">
                <div className="text-base font-bold text-foreground tabular-nums">{estatisticas.diasDisciplina ?? '-'}</div>
                <div className="text-[11px] text-muted-foreground mt-0.5">Dias da Disc.</div>
              </div>
              <div className="rounded-md border border-border bg-card px-3 py-2 text-center whitespace-nowrap">
                <div className="text-base font-bold text-success tabular-nums">{estatisticas.diasRegistrados}</div>
                <div className="text-[11px] text-muted-foreground mt-0.5">Dias c/ Registro</div>
              </div>
              <div className="rounded-md border border-border bg-card px-3 py-2 text-center whitespace-nowrap">
                <div className="text-base font-bold text-warning tabular-nums">{estatisticas.diasPendentes}</div>
                <div className="text-[11px] text-muted-foreground mt-0.5">Dias Pendentes</div>
              </div>
              <div className="rounded-md border border-border bg-card px-3 py-2 text-center whitespace-nowrap">
                <div className="text-base font-bold text-foreground tabular-nums">{estatisticas.totalAulas ?? '-'}</div>
                <div className="text-[11px] text-muted-foreground mt-0.5">Aulas no Quadro</div>
              </div>
              <div className="rounded-md border border-border bg-card px-3 py-2 text-center whitespace-nowrap">
                <div className="text-base font-bold text-success tabular-nums">{estatisticas.aulasRegistradas ?? '-'}</div>
                <div className="text-[11px] text-muted-foreground mt-0.5">Aulas c/ Registro</div>
              </div>
              <div className="rounded-md border border-border bg-card px-3 py-2 text-center whitespace-nowrap">
                <div className="text-base font-bold text-warning tabular-nums">{estatisticas.aulasPendentes ?? '-'}</div>
                <div className="text-[11px] text-muted-foreground mt-0.5">Aulas Pendentes</div>
              </div>
            </div>
          )}

          <div className="hidden md:flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg bg-muted/40 border border-border px-4 py-2.5 text-xs text-muted-foreground">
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
            <span className="hidden sm:block text-muted-foreground/40">|</span>
            <span className="flex items-center gap-1.5 rounded-md bg-primary/10 text-primary font-medium px-2.5 py-1">
              <Info className="h-3.5 w-3.5" />
              Clique no cabeçalho da aula para marcar todos
            </span>
          </div>

          <div className="hidden md:block overflow-x-auto max-w-full border border-border rounded-lg" ref={tableRef}>
            <Table className="min-w-max text-xs">
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead className="sticky left-0 bg-muted/50 text-left py-2.5 px-3 min-w-[180px] z-20 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Aluno
                  </TableHead>
                  {aulasPorData.map(grupo => (
                    <TableHead
                      key={grupo.data}
                      colSpan={grupo.aulas.length}
                      className="py-2 px-1 text-center font-semibold border-l border-border text-[12px] text-foreground"
                    >
                      <div>{formatarDataCurta(grupo.data)}</div>
                      <div className="text-[10px] font-normal text-muted-foreground">{grupo.diaSemana}</div>
                    </TableHead>
                  ))}
                </TableRow>
                <TableRow>
                  <TableHead className="sticky left-0 bg-card text-left py-1.5 px-3 min-w-[180px] z-20" />
                  {aulasPorData.map(grupo =>
                    grupo.aulas.map((aula) => {
                      const isFuture = aula.data > hojeStr
                      const alunosValidosAula = alunosVisiveis.filter(al => {
                        if (al.data_matricula && aula.data < al.data_matricula) return false
                        if (al.data_saida && aula.data > al.data_saida) return false
                        return true
                      })
                      const allPresent = alunosValidosAula.length > 0 && alunosValidosAula.every(al => {
                        const k = `${al.id}_${aula.horario_id}_${aula.data}`
                        return frequencias.get(k) === 'P'
                      })

                      return (
                        <TableHead
                          key={`${aula.horario_id}_${aula.data}`}
                          className={cn(
                            "py-1.5 px-1 text-center font-normal text-muted-foreground border-l border-border min-w-[56px]",
                            isFuture ? "opacity-50" : "cursor-pointer"
                          )}
                        >
                          <div className="text-[11px] font-semibold">Aula {aula.numero_aula}ª</div>
                          <div className="text-[10px]">{aula.horario_inicial}</div>
                          {aula.origem === 'extra' && (
                            <StatusBadge status="info" className="mt-0.5 px-1 py-0 text-[9px]">
                              Extra
                            </StatusBadge>
                          )}
                          {!isFuture && (
                            <div className="flex justify-center mt-0.5">
                              <Popover
                                open={popoverOpen === `header_aula_${aula.horario_id}_${aula.data}`}
                                onOpenChange={(o) => setPopoverOpen(o ? `header_aula_${aula.horario_id}_${aula.data}` : null)}
                              >
                                <PopoverTrigger asChild>
                                  <button
                                    type="button"
                                    className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[9px] font-semibold text-primary/70 hover:text-primary hover:bg-primary/10 transition-colors"
                                    title={allPresent ? 'Clique para opções de frequência' : 'Clique para opções de frequência'}
                                  >
                                    <Users className="h-2.5 w-2.5" />
                                    {allPresent ? 'Limpar' : 'Todos'}
                                  </button>
                                </PopoverTrigger>
                                <PopoverContent side="bottom" align="center" className="w-52 p-1" sideOffset={4}>
                                  <div className="flex flex-col gap-0.5">
                                    <button
                                      type="button"
                                      onClick={() => handleMarcarTodos(aula.horario_id, aula.data, allPresent ? null : 'P')}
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
                    })
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {alunosVisiveis.map((aluno) => (
                  <TableRow key={aluno.id} className="hover:bg-muted/30 transition-colors">
                    <TableCell className={cn(
                      "sticky left-0 py-2 px-3 text-sm font-medium z-10",
                      "bg-card"
                    )}>
                      {aluno.nome_completo}
                    </TableCell>
                    {aulasPorData.map(grupo =>
                      grupo.aulas.map(aula => {
                        const key = `${aluno.id}_${aula.horario_id}_${aula.data}`
                        const status = frequencias.get(key) || null
                        const meta = metaJustificativas.get(key)
                        const pendente = status === 'FJ' && !meta?.justificativa_id
                        const isSaving = salvando.has(key)
                        const isFuture = aula.data > hojeStr
                        const isBeforeMatricula = aluno.data_matricula ? aula.data < aluno.data_matricula : false
                        const isAfterSaida = aluno.data_saida ? aula.data > aluno.data_saida : false
                        const isOutsidePeriod = isBeforeMatricula || isAfterSaida
                        const disabled = readOnly || isSaving || isFuture || isOutsidePeriod
                        const popoverKey = `${key}_popover`

                        let tooltip = ''
                        if (status === 'FJ') {
                          if (meta?.justificativa_origem === 'coordenacao' || meta?.justificativa_origem === 'secretaria') {
                            tooltip = 'Justificada pela coordenação/secretaria'
                          } else if (pendente) {
                            tooltip = 'Justificativa pendente'
                          } else {
                            tooltip = `${meta?.justificativa_descricao || 'Justificativa'}${meta?.justificativa_inativa ? ' (inativa)' : ''} — ${meta?.justificativa_abonada ? 'Abonada' : 'Não abonada'}`
                          }
                        } else if (isFuture) tooltip = 'Data futura'
                        else if (isBeforeMatricula) tooltip = 'Aluno ainda não matriculado'
                        else if (isAfterSaida) tooltip = 'Aluno não pertence mais à turma'

                        return (
                          <TableCell key={key} className={cn(
                            "py-1 px-0.5 text-center border-l border-border",
                            isOutsidePeriod && "opacity-30"
                          )}>
                            {disabled || isOutsidePeriod ? (
                              <div
                                title={tooltip || (status === 'FJ' ? 'Justificativa pendente' : undefined)}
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
                                    title={tooltip || (status ? 'Clique para alterar' : 'Clique para registrar')}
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
                                          onClick={() => handleRegistrar(aluno.id, aula.horario_id, aula.data, isAtivo ? null : item.value)}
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
                                            setJustificativaAlvo({
                                              alunoId: aluno.id,
                                              horarioId: aula.horario_id,
                                              dataAula: aula.data,
                                            })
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
                      })
                    )}
                  </TableRow>
                ))}

                {tabelaTemConteudo && (
                  <TableRow className="bg-muted/30 border-t-2 border-border font-medium">
                    <TableCell className="sticky left-0 bg-muted/30 py-2 px-3 text-[12px] font-semibold text-foreground z-10">
                      Resumo
                    </TableCell>
                    {aulasPorData.map(grupo =>
                      grupo.aulas.map(aula => {
                        const resumo = resumoMap.get(`${aula.horario_id}_${aula.data}`)
                        return (
                          <TableCell key={`res_${aula.horario_id}_${aula.data}`} className="py-2 px-1 text-center border-l border-border">
                            <div className="flex flex-col items-center gap-1 text-[11px]">
                              <span className="text-success font-semibold">{resumo?.totalP ?? 0} P</span>
                              <span className="text-destructive font-semibold">{resumo?.totalF ?? 0} F</span>
                              <span className="text-warning font-semibold">{resumo?.totalFJ ?? 0} FJ</span>
                            </div>
                          </TableCell>
                        )
                      })
                    )}
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>

          <div className="md:hidden space-y-4">
            <Select value={aulaSel ?? ''} onValueChange={setAulaSel}>
              <SelectTrigger className="w-full h-11" aria-label="Selecionar aula">
                <SelectValue placeholder="Selecione uma aula" />
              </SelectTrigger>
              <SelectContent>
                {aulasFlat.map(a => (
                  <SelectItem key={chaveAula(a)} value={chaveAula(a)}>
                    {rotuloAula(a)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {aulaAtual && (
              <>
                <Button
                  className="w-full min-h-[44px] text-[14px] font-semibold"
                  disabled={readOnly || aulaAtual.data > hojeStr}
                  onClick={() => handleMarcarTodos(aulaAtual.horario_id, aulaAtual.data, mobileAllPresent ? null : 'P')}
                >
                  <Users className="h-4 w-4 mr-2" />
                  {mobileAllPresent ? 'Limpar marcações' : 'Todos presentes'}
                </Button>
                <ListaPresencaMobile
                  alunos={mobileRows}
                  onChange={(alunoId, status) => handleRegistrar(alunoId, aulaAtual.horario_id, aulaAtual.data, status)}
                  onJustificar={(alunoId) =>
                    setJustificativaAlvo({
                      alunoId,
                      horarioId: aulaAtual.horario_id,
                      dataAula: aulaAtual.data,
                    })
                  }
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
        tipo="aula"
        horarioId={justificativaAlvo?.horarioId}
        dataAula={justificativaAlvo?.dataAula}
        status={
          justificativaAlvo
            ? frequencias.get(
                `${justificativaAlvo.alunoId}_${justificativaAlvo.horarioId}_${justificativaAlvo.dataAula}`
              ) ?? null
            : null
        }
        meta={
          justificativaAlvo
            ? metaJustificativas.get(
                `${justificativaAlvo.alunoId}_${justificativaAlvo.horarioId}_${justificativaAlvo.dataAula}`
              )
            : null
        }
        justificativas={justificativasAtivas}
        pessoaId={pessoaId}
        onSaved={(resultado) =>
          aplicarResultadoJustificativa(
            justificativaAlvo
              ? `${justificativaAlvo.alunoId}_${justificativaAlvo.horarioId}_${justificativaAlvo.dataAula}`
              : '',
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