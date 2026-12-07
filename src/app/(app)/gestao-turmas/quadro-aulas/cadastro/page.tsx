'use client'

import { Suspense, useCallback, useState, useEffect, useRef } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from '@/components/providers/auth-provider'
import { usePermissoes } from '@/hooks/use-permissoes'
import { useTabActive, useTabSearchParams } from '@/lib/tab-params'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PageContainer } from '@/components/layout/page-container'
import { PageHeader } from '@/components/layout/page-header'
import { FormCard } from '@/components/layout/form-card'
import { DatePicker } from '@/components/ui/date-picker'
import { TimePicker } from '@/components/ui/time-picker'
import { ConfirmDialog } from '@/components/feedback/confirm-dialog'
import { StatusBadge } from '@/components/feedback/status-badge'
import { CelulaAulaPopover, type CelulaAula } from '@/components/quadro-aulas/celula-aula-popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { formatarDataBR, mensagemFaixaPermitida, normalizarHorario, temDiaSemana, validarFaixaQuadro } from '@/lib/quadro-calendario'
import { toast } from 'sonner'
import {
  Plus, Trash2, Save, Clock, Loader2, GraduationCap, ChevronLeft, Lightbulb, Info, AlertTriangle,
} from 'lucide-react'
import {
  getQuadroAula, createQuadroAula, updateQuadroAula, deleteQuadroAula,
  gerarGradeHorarios, validarConflitosProfessor, validarSobreposicaoVigencia,
  getTurmasAtivas, getItensQuadroDaTurma, getProfessoresDaTurma,
  getAnosLetivosAtivos, getDiasExtrasDoCalendario, getExtrasDoQuadro,
  saveExtrasDoQuadro, removerDataExtra, getContextoCalendarioTurma, validarRemocaoAula,
  type Intervalo, type SlotGerado, type AulaExtra, type ContextoCalendarioTurma,
  type QuadroItem, type QuadroItemTipo,
} from '@/lib/actions/quadro-aulas'
import { getAtividadeByCodigo } from '@/data/censo/atividades-complementares'

const DIAS_NOME: Record<number, string> = {
  0: 'Domingo', 1: 'Segunda', 2: 'Terça', 3: 'Quarta',
  4: 'Quinta', 5: 'Sexta', 6: 'Sábado',
}

function formatNomeDisciplina(nome: string): string {
  if (!nome) return ''
  return nome
    .toLowerCase()
    .split(' ')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

function getItemDisplay(item: QuadroItem): string {
  if (item.tipo === 'atividade') return item.nome
  return formatNomeDisciplina(item.nomeAbreviado || item.nome || 'Sem nome')
}

function getItemFullName(item: QuadroItem): string {
  return item.tipo === 'atividade' ? item.nome : formatNomeDisciplina(item.nome || 'Sem nome')
}

type CelulaState = {
  disciplina_id: string | null
  atividade_complementar_codigo: string | null
  professor_id: string | null
  horario_id: string | null
}

export default function CadastroQuadroAulaPage() {
  return (
    <Suspense fallback={<PageContainer><div className="flex items-center justify-center py-16"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" /></div></PageContainer>}>
      <CadastroForm />
    </Suspense>
  )
}

function CadastroForm() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useTabSearchParams()
  const editId = searchParams.get('id')
  const isEditing = !!editId
  const tabActive = useTabActive()
  const wasTabActiveRef = useRef(tabActive)
  const { user, loading: authLoading, schoolId } = useAuth()
  const { pessoaId } = usePermissoes(schoolId)

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const [anoLetivoId, setAnoLetivoId] = useState('')
  const [anoLetivoDesc, setAnoLetivoDesc] = useState('')
  const [turmaId, setTurmaId] = useState('')
  const [dataInicial, setDataInicial] = useState('')
  const [dataFinal, setDataFinal] = useState('')
  const [tempoAula, setTempoAula] = useState('')
  const [intervalos, setIntervalos] = useState<Intervalo[]>([])
  const [contextoCalendario, setContextoCalendario] = useState<ContextoCalendarioTurma | null>(null)

  const [gradeGerada, setGradeGerada] = useState(false)
  const [slots, setSlots] = useState<SlotGerado[]>([])
  const [gradeCells, setGradeCells] = useState<Record<string, CelulaState>>({})
  const [conflitos, setConflitos] = useState<Set<string>>(new Set())
  const [mensagensConflito, setMensagensConflito] = useState<Record<string, string>>({})

  const [openCellKey, setOpenCellKey] = useState<string | null>(null)

  const [turmasAtivas, setTurmasAtivas] = useState<any[]>([])
  const [itensTurma, setItensTurma] = useState<QuadroItem[]>([])
  const [tipoItensTurma, setTipoItensTurma] = useState<QuadroItemTipo>('disciplina')
  const [profissionaisTurma, setProfissionaisTurma] = useState<any[]>([])
  const [turmaDados, setTurmaDados] = useState<any>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  // SPEC 030 — Aulas Extras (dias letivos extras do Calendário da Etapa)
  const [extrasState, setExtrasState] = useState<Record<string, { id?: string; intervalos: Intervalo[]; aulas: AulaExtra[]; foraDoCalendario?: boolean }>>({})
  const [extrasCarregando, setExtrasCarregando] = useState(false)
  const [addingAulaData, setAddingAulaData] = useState<string | null>(null)
  const [extraForm, setExtraForm] = useState({ inicio: '', fim: '', item: '', professor: '' })
  const extrasPersistedDone = useRef(false)
  const extrasRequestRef = useRef(0)
  const initRequestRef = useRef(0)

  const resetCreateForm = useCallback(() => {
    extrasRequestRef.current += 1
    setTurmaId('')
    setDataInicial('')
    setDataFinal('')
    setTempoAula('')
    setIntervalos([])
    setContextoCalendario(null)
    setGradeGerada(false)
    setSlots([])
    setGradeCells({})
    setConflitos(new Set())
    setMensagensConflito({})
    setOpenCellKey(null)
    setTurmaDados(null)
    setItensTurma([])
    setTipoItensTurma('disciplina')
    setProfissionaisTurma([])
    setExtrasState({})
    setExtrasCarregando(false)
    setAddingAulaData(null)
    setExtraForm({ inicio: '', fim: '', item: '', professor: '' })
    extrasPersistedDone.current = false
  }, [])

  useEffect(() => {
    const voltouParaListagem = pathname === '/gestao-turmas/quadro-aulas'
    if (wasTabActiveRef.current && !tabActive && voltouParaListagem && !isEditing) {
      resetCreateForm()
    }
    wasTabActiveRef.current = tabActive
  }, [tabActive, isEditing, pathname, resetCreateForm])

  useEffect(() => {
    if (!turmaId || !tabActive) return

    let cancelled = false
    getContextoCalendarioTurma(turmaId, schoolId)
      .then(contexto => {
        if (!cancelled) setContextoCalendario(contexto)
      })
      .catch(() => {
        if (!cancelled) setContextoCalendario(null)
      })

    return () => {
      cancelled = true
    }
  }, [turmaId, schoolId, tabActive])

  const formatDataExtra = (iso: string) => formatarDataBR(iso)

  const diaSemanaDe = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number)
    return new Date(y, m - 1, d, 12, 0, 0).getDay()
  }

  const loadExtrasCalendario = async (tId: string, ini: string, fim: string) => {
    if (!tId || !ini || !fim || fim < ini) return
    const requestId = ++extrasRequestRef.current
    setExtrasCarregando(true)
    try {
      const buscarPersistidos = editId && !extrasPersistedDone.current
      const [calDates, persisted] = await Promise.all([
        getDiasExtrasDoCalendario(tId, ini, fim, schoolId),
        buscarPersistidos ? getExtrasDoQuadro(editId as string) : Promise.resolve([]),
      ])
      if (extrasRequestRef.current !== requestId) return
      if (buscarPersistidos) extrasPersistedDone.current = true
      const calSet = new Set(calDates)
      setExtrasState(prev => {
        const next = { ...prev }
        for (const d of calDates) {
          if (!next[d]) next[d] = { intervalos: [], aulas: [] }
          else next[d] = { ...next[d], foraDoCalendario: false }
        }
        for (const p of persisted || []) {
          if (!next[p.data_aula]) {
            next[p.data_aula] = { id: p.id, intervalos: p.intervalos, aulas: p.aulas }
          } else if (!next[p.data_aula].id) {
            next[p.data_aula] = { ...next[p.data_aula], id: p.id }
          }
        }
        for (const d of Object.keys(next)) {
          next[d] = { ...next[d], foraDoCalendario: !!next[d].id && !calSet.has(d) }
        }
        return next
      })
    } catch {
      // Calendário/extras indisponíveis: card segue vazio sem bloquear a grade
    } finally {
      if (extrasRequestRef.current === requestId) setExtrasCarregando(false)
    }
  }

  useEffect(() => {
    if (!turmaId || !dataInicial || !dataFinal || !tabActive) return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadExtrasCalendario(turmaId, dataInicial, dataFinal)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turmaId, dataInicial, dataFinal, tabActive])

  const profsParaItemExtra = (itemId: string) => {
    const campo = tipoItensTurma === 'atividade' ? 'atividades_ids' : 'disciplinas_ids'
    return profissionaisTurma.filter(p =>
      p.ativo && Array.isArray(p[campo]) && p[campo].includes(itemId)
    )
  }

  const handleExtraItemChange = (val: string) => {
    const profs = val ? profsParaItemExtra(val) : []
    setExtraForm(f => ({
      ...f,
      item: val,
      professor: profs.length === 1 ? profs[0].person_id : '',
    }))
  }

  const handleAddAulaExtra = (dataAula: string) => {
    if (!extraForm.inicio || !extraForm.fim) { toast.error('Informe início e término da aula'); return }
    if (extraForm.fim <= extraForm.inicio) { toast.error('Término deve ser maior que o início'); return }
    if (!extraForm.item) {
      toast.error(tipoItensTurma === 'atividade' ? 'Selecione a atividade complementar' : 'Selecione a disciplina')
      return
    }
    const isAtividade = tipoItensTurma === 'atividade'

    const jaExiste = (extrasState[dataAula]?.aulas || []).some(a =>
      a.horario_inicial === extraForm.inicio &&
      a.horario_final === extraForm.fim &&
      (isAtividade
        ? a.atividade_complementar_codigo === extraForm.item
        : a.disciplina_id === extraForm.item)
    )
    if (jaExiste) {
      toast.error('Já existe uma aula com este horário e item nesta data.')
      return
    }

    setExtrasState(prev => ({
      ...prev,
      [dataAula]: {
        ...prev[dataAula],
        aulas: [...(prev[dataAula]?.aulas || []), {
          horario_inicial: extraForm.inicio,
          horario_final: extraForm.fim,
          disciplina_id: isAtividade ? null : extraForm.item,
          atividade_complementar_codigo: isAtividade ? extraForm.item : null,
          professor_id: extraForm.professor || null,
        }],
      },
    }))
    setExtraForm({ inicio: '', fim: '', item: '', professor: '' })
    setAddingAulaData(null)
  }

  const handleRemoveAulaExtra = (dataAula: string, idx: number) => {
    setExtrasState(prev => ({
      ...prev,
      [dataAula]: { ...prev[dataAula], aulas: prev[dataAula].aulas.filter((_, i) => i !== idx) },
    }))
  }

  const handleRemoverDataExtra = async (dataAula: string) => {
    const entry = extrasState[dataAula]
    if (entry?.id) {
      try {
        await removerDataExtra(entry.id, pessoaId)
        toast.success('Data extra removida')
      } catch (e: any) {
        toast.error(e?.message || 'Erro ao remover data extra')
        return
      }
    }
    setExtrasState(prev => {
      const next = { ...prev }
      delete next[dataAula]
      return next
    })
  }

  const addIntervaloExtra = (dataAula: string) => {
    const entry = extrasState[dataAula]
    if (!entry || entry.intervalos.length >= 3) return
    setExtrasState(prev => ({
      ...prev,
      [dataAula]: { ...prev[dataAula], intervalos: [...prev[dataAula].intervalos, { hora_inicial: '', hora_final: '' }] },
    }))
  }

  const updateIntervaloExtra = (dataAula: string, idx: number, field: 'hora_inicial' | 'hora_final', val: string) => {
    setExtrasState(prev => ({
      ...prev,
      [dataAula]: {
        ...prev[dataAula],
        intervalos: prev[dataAula].intervalos.map((iv, i) => i === idx ? { ...iv, [field]: val } : iv),
      },
    }))
  }

  const removeIntervaloExtra = (dataAula: string, idx: number) => {
    setExtrasState(prev => ({
      ...prev,
      [dataAula]: { ...prev[dataAula], intervalos: prev[dataAula].intervalos.filter((_, i) => i !== idx) },
    }))
  }

  useEffect(() => {
    if (!authLoading && !user) router.push('/login')
  }, [user, authLoading, router])

  const init = async (requestId: number) => {
    setLoading(true)
    try {
      const [anos, turmas] = await Promise.all([
        getAnosLetivosAtivos(schoolId),
        getTurmasAtivas(schoolId),
      ])
      if (initRequestRef.current !== requestId) return
      setTurmasAtivas(turmas)

      const ativo = anos.find((a: any) => a.status === 'ativo')
      if (ativo) {
        setAnoLetivoId(ativo.id)
        setAnoLetivoDesc(ativo.descricao)
      }

      if (editId) {
        const data = await getQuadroAula(editId)
        if (initRequestRef.current !== requestId) return
        const q = data.quadro
        if (!q) {
          setLoading(false)
          toast.error('Quadro de aulas não encontrado')
          return
        }
        setAnoLetivoId(q.ano_letivo_id)
        setAnoLetivoDesc(q.academico_anos_letivos?.descricao || '')
        setTurmaId(q.turma_id)
        setDataInicial(q.data_inicial?.split('T')[0] || '')
        setDataFinal(q.data_final?.split('T')[0] || '')
        setTempoAula(String(q.tempo_aula_minutos))
        setIntervalos(q.intervalos || [])
        setTurmaDados(q.turma)

        if (q.turma_id) {
          await loadItensProfessores(q.turma_id)
          if (initRequestRef.current !== requestId) return
        }

        if (data.horarios && data.horarios.length > 0) {
          const loadedSlots: SlotGerado[] = data.horarios.map((h: any) => ({
            dia_semana: h.dia_semana,
            horario_inicial: normalizarHorario(h.horario_inicial) || h.horario_inicial,
            horario_final: normalizarHorario(h.horario_final) || h.horario_final,
          }))
          setSlots(loadedSlots)
          setGradeGerada(true)

          const cells: Record<string, CelulaState> = {}
          for (const h of data.horarios) {
            const inicio = normalizarHorario(h.horario_inicial) || h.horario_inicial
            const key = `${h.dia_semana}_${inicio}`
            cells[key] = {
              disciplina_id: h.disciplina_id || null,
              atividade_complementar_codigo: h.atividade_complementar_codigo || null,
              professor_id: h.professor_id || null,
              horario_id: h.id || null,
            }
          }
          setGradeCells(cells)
        }
      }
    } catch (e) {
      if (initRequestRef.current !== requestId) return
      console.error('Erro init cadastro:', e)
      toast.error(`Erro ao carregar dados: ${e instanceof Error ? e.message : 'Erro desconhecido'}`)
    } finally {
      if (initRequestRef.current === requestId) setLoading(false)
    }
  }

  const loadItensProfessores = async (tId: string) => {
    try {
      const [info, profs] = await Promise.all([
        getItensQuadroDaTurma(tId),
        getProfessoresDaTurma(tId),
      ])
      setItensTurma(info.itens)
      setTipoItensTurma(info.tipo)
      setProfissionaisTurma(profs)
    } catch {
      toast.error('Erro ao carregar itens/professores da turma')
    }
  }

  useEffect(() => {
    if (!user) return
    const requestId = ++initRequestRef.current
    void init(requestId)
    return () => {
      if (initRequestRef.current === requestId) initRequestRef.current += 1
    }
  }, [user, schoolId, editId])

  const handleTurmaChange = async (val: string) => {
    setTurmaId(val)
    setGradeGerada(false)
    setSlots([])
    setGradeCells({})
    setConflitos(new Set())
    setMensagensConflito({})
    setOpenCellKey(null)
    setContextoCalendario(null)
    // SPEC 030: troca de turma reinicia as extras (novo calendário/etapa)
    extrasRequestRef.current += 1
    setExtrasState({})
    setExtrasCarregando(false)
    extrasPersistedDone.current = false
    setAddingAulaData(null)
    setExtraForm({ inicio: '', fim: '', item: '', professor: '' })
    setItensTurma([])
    setTipoItensTurma('disciplina')
    setProfissionaisTurma([])

    const turma = turmasAtivas.find(t => t.id === val)
    setTurmaDados(turma || null)
    if (turma) {
      await loadItensProfessores(val)
    }
  }

  const addIntervalo = () => {
    if (intervalos.length >= 3) return
    setIntervalos([...intervalos, { hora_inicial: '', hora_final: '' }])
  }

  const updateIntervalo = (idx: number, field: 'hora_inicial' | 'hora_final', val: string) => {
    const newInt = [...intervalos]
    newInt[idx] = { ...newInt[idx], [field]: val }
    setIntervalos(newInt)
  }

  const removeIntervalo = (idx: number) => {
    setIntervalos(intervalos.filter((_, i) => i !== idx))
  }

  const validarIntervalos = (): string | null => {
    for (let i = 0; i < intervalos.length; i++) {
      const iv = intervalos[i]
      if (!iv.hora_inicial || !iv.hora_final) return 'Preencha todos os horários dos intervalos'
      if (iv.hora_final <= iv.hora_inicial) return `Intervalo ${i + 1}: horário final deve ser maior que inicial`

      for (let j = i + 1; j < intervalos.length; j++) {
        const other = intervalos[j]
        if (iv.hora_inicial < other.hora_final && iv.hora_final > other.hora_inicial) {
          return 'Existem intervalos sobrepostos'
        }
      }
    }
    return null
  }

  const handleGerarGrade = async () => {
    if (!turmaId) { toast.error('Selecione uma turma'); return }
    if (!dataInicial) { toast.error('Informe a data inicial'); return }
    if (!dataFinal) { toast.error('Informe a data final'); return }
    if (!tempoAula || parseInt(tempoAula) < 1) { toast.error('Tempo de aula inválido'); return }

    const erroData = validarFaixaQuadro(dataInicial, dataFinal, {
      faixa: contextoCalendario?.faixa || null,
      origem: contextoCalendario?.origem || 'sem_limite',
    })
    if (erroData) { toast.error(erroData); return }

    const err = validarIntervalos()
    if (err) { toast.error(err); return }

    if (!turmaDados) return

    try {
      const generated = await gerarGradeHorarios(
        turmaDados.turnos || [{ turno: 'Matutino', horario_inicial: '07:30', horario_final: '11:30' }],
        turmaDados.dias_funcionamento || [],
        parseInt(tempoAula),
        intervalos
      )

      if (generated.length === 0) {
        toast.error('Não foi possível gerar horários. Verifique a configuração da turma.')
        return
      }

      setSlots(generated)

      const cells: Record<string, CelulaState> = {}
      for (const slot of generated) {
        const key = `${slot.dia_semana}_${slot.horario_inicial}`
        cells[key] = { disciplina_id: null, atividade_complementar_codigo: null, professor_id: null, horario_id: null }
      }

      if (editId) {
        const data = await getQuadroAula(editId)
        if (data.horarios) {
          for (const h of data.horarios) {
            const inicio = normalizarHorario(h.horario_inicial) || h.horario_inicial
            const key = `${h.dia_semana}_${inicio}`
            if (cells[key] !== undefined) {
              cells[key] = {
                disciplina_id: h.disciplina_id || null,
                atividade_complementar_codigo: h.atividade_complementar_codigo || null,
                professor_id: h.professor_id || null,
                horario_id: h.id || null,
              }
            }
          }
        }
      }

      setGradeCells(cells)
      setGradeGerada(true)
      setConflitos(new Set())
      setMensagensConflito({})
      setOpenCellKey(null)
      toast.success(`Grade gerada com ${generated.length} horários`)
    } catch {
      toast.error('Erro ao gerar grade')
    }
  }

  const limparConflito = (key: string) => {
    setConflitos(prev => {
      const next = new Set(prev)
      next.delete(key)
      return next
    })
    setMensagensConflito(prev => {
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  const aplicarCelula = (cell: CelulaAula) => {
    setGradeCells(prev => ({
      ...prev,
      [cell.key]: {
        disciplina_id: cell.disciplina_id,
        atividade_complementar_codigo: cell.atividade_complementar_codigo,
        professor_id: cell.professor_id,
        horario_id: cell.horario_id,
      },
    }))

    if (cell.professor_id) {
      void checkConflito(cell.dia_semana, cell.horario_inicial, cell.professor_id, cell.key)
    } else {
      limparConflito(cell.key)
    }
  }

  const removerCelula = async (cell: CelulaAula) => {
    if (cell.horario_id) {
      try {
        const validacao = await validarRemocaoAula(cell.horario_id)
        if (validacao.bloqueado) {
          toast.error(validacao.motivo || 'Não é possível alterar ou remover esta aula porque já existe frequência registrada no Diário de Classe. Exclua primeiro o registro de frequência.')
          return false
        }
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Erro ao validar remoção da aula')
        return false
      }
    }

    setGradeCells(prev => {
      const next = { ...prev }
      delete next[cell.key]
      return next
    })
    limparConflito(cell.key)
    return true
  }

  const checkConflito = async (diaSemana: number, horarioInicial: string, professorId: string, key: string) => {
    const slot = slots.find(s => s.dia_semana === diaSemana && s.horario_inicial === horarioInicial)
    if (!slot) return

    try {
      const conflitosEncontrados = await validarConflitosProfessor(
        professorId, diaSemana, slot.horario_inicial, slot.horario_final,
        editId || undefined,
        // SPEC 030 FR-011: só conflita com quadros de vigência sobreposta
        dataInicial && dataFinal ? { dataInicial, dataFinal } : undefined
      )

      setConflitos(prev => {
        const next = new Set(prev)
        if (conflitosEncontrados.length > 0) {
          next.add(key)
        } else {
          next.delete(key)
        }
        return next
      })

      if (conflitosEncontrados.length > 0) {
        const c = conflitosEncontrados[0]
        // SPEC 030 FR-010: HH:MM sem segundos
        const hi = (c.horario_inicial || '').slice(0, 5)
        const hf = (c.horario_final || '').slice(0, 5)
        setMensagensConflito(prev => ({
          ...prev,
          [key]: `Professor ${c.professor_nome} já possui aula na ${DIAS_NOME[c.dia_semana] || '?'} das ${hi} às ${hf} na turma ${c.turma_nome}`
        }))
      } else {
        setMensagensConflito(prev => {
          const next = { ...prev }
          delete next[key]
          return next
        })
      }
    } catch {
    }
  }

  const diasFuncionamentoTurma = Array.isArray(turmaDados?.dias_funcionamento)
    ? turmaDados.dias_funcionamento.map((dia: string) => String(dia))
    : []
  const temSabadoTurma = !!contextoCalendario?.temSabadoTurma || temDiaSemana(diasFuncionamentoTurma, 6)
  const diasPresentes = [...new Set(slots.map(s => s.dia_semana))]
    .sort()
    .filter(dia => dia !== 6 || temSabadoTurma)

  const getSlotKey = (dia: number, horarioRange: string) => {
    const [hi] = horarioRange.split('-')
    return `${dia}_${hi}`
  }

  const getItemName = (itemId: string | null) => {
    if (!itemId) return null
    const item = itensTurma.find(i => i.id === itemId)
    if (item) return getItemDisplay(item)
    if (tipoItensTurma === 'atividade') {
      return getAtividadeByCodigo(itemId)?.nome || null
    }
    return null
  }

  const getProfessorName = (professorId: string | null) => {
    if (!professorId) return null
    const p = profissionaisTurma.find((p: any) => p.person_id === professorId)
    if (!p) return null
    return p.people?.nome_completo || 'Sem nome'
  }

  const professoresPorItem = (itemId: string) => {
    const campo = tipoItensTurma === 'atividade' ? 'atividades_ids' : 'disciplinas_ids'
    return profissionaisTurma
      .filter(p =>
        p.ativo && Array.isArray(p[campo]) && p[campo].includes(itemId)
      )
      .map(p => ({
        id: p.person_id as string,
        nome: (p.people?.nome_completo as string) || 'Sem nome',
      }))
  }

  const itensOptions = itensTurma.map(item => ({
    id: item.id,
    nome: getItemFullName(item),
  }))

  const faixaInicio = contextoCalendario?.faixa?.inicio
  const faixaFim = contextoCalendario?.faixa?.fim
  const dataInicialFora = !!dataInicial && !!faixaInicio && !!faixaFim &&
    (dataInicial < faixaInicio || dataInicial > faixaFim)
  const dataFinalFora = !!dataFinal && !!faixaInicio && !!faixaFim &&
    (dataFinal < faixaInicio || dataFinal > faixaFim)
  const minDataFinal = dataInicial && faixaInicio
    ? (dataInicial > faixaInicio ? dataInicial : faixaInicio)
    : dataInicial || faixaInicio
  const mensagemFaixa = mensagemFaixaPermitida({
    faixa: contextoCalendario?.faixa || null,
    origem: contextoCalendario?.origem || 'sem_limite',
  })

  const sabadosNoPeriodo = temSabadoTurma && dataInicial && dataFinal
    ? (contextoCalendario?.sabadosLetivos ?? []).filter(data => data >= dataInicial && data <= dataFinal)
    : []
  const periodoValido = !!turmaId && !!dataInicial && !!dataFinal && dataFinal >= dataInicial
  const mostrarExtras = periodoValido && temSabadoTurma && sabadosNoPeriodo.length > 0
  const mostrarDicaSabado = !!contextoCalendario && periodoValido && temSabadoTurma && sabadosNoPeriodo.length === 0

  const extrasNoPeriodo = sabadosNoPeriodo.filter(data => (extrasState[data]?.aulas?.length || 0) > 0)
  const sabadoTemAulas = Object.entries(gradeCells).some(
    ([key, cell]) => key.startsWith('6_') && !!(cell.disciplina_id || cell.atividade_complementar_codigo)
  )
  const semSabadoLetivo = !!contextoCalendario && sabadosNoPeriodo.length === 0
  const periodoSabadoTexto = dataInicial && dataFinal
    ? `entre ${formatarDataBR(dataInicial)} e ${formatarDataBR(dataFinal)}`
    : 'no período do quadro'
  const mensagemContextoSabado = (() => {
    if (semSabadoLetivo) {
      return 'Não há sábado letivo no calendário desta etapa dentro do período. A coluna de sábado não gerará aulas no Diário. Cadastre o evento Dia Letivo no calendário para habilitar o sábado em Aulas Extras.'
    }
    if (sabadoTemAulas && extrasNoPeriodo.length > 0) {
      return `Você tem ${extrasNoPeriodo.length} data(s) com Aulas Extras. Nesses sábados, a programação da data substitui a grade.`
    }
    if (sabadoTemAulas) {
      return `A grade será aplicada aos ${sabadosNoPeriodo.length} sábados letivos do período. Se algum sábado tiver disciplinas diferentes, cadastre-o em Aulas Extras.`
    }
    if (extrasNoPeriodo.length > 0) {
      return `As aulas dos sábados letivos serão as ${extrasNoPeriodo.length} data(s) cadastradas em Aulas Extras.`
    }
    return 'Use a grade para a programação comum e cadastre em Aulas Extras apenas os sábados com programação diferente.'
  })()

  const handleSalvar = async () => {
    if (extrasCarregando) { toast.error('Aguarde o carregamento das Aulas Extras antes de salvar.'); return }
    if (!turmaId) { toast.error('Selecione uma turma'); return }
    if (!dataInicial || !dataFinal) { toast.error('Preencha as datas de vigência'); return }
    if (!tempoAula || parseInt(tempoAula) < 1) { toast.error('Tempo de aula inválido'); return }

    const erroData = validarFaixaQuadro(dataInicial, dataFinal, {
      faixa: contextoCalendario?.faixa || null,
      origem: contextoCalendario?.origem || 'sem_limite',
    })
    if (erroData) { toast.error(erroData); return }

    const err = validarIntervalos()
    if (err) { toast.error(err); return }

    if (!gradeGerada) { toast.error('Gere o quadro de aulas antes de salvar'); return }

    if (conflitos.size > 0) {
      toast.error('Existem conflitos de horário de professor. Resolva antes de salvar.')
      return
    }

    try {
      const sobrepoe = await validarSobreposicaoVigencia(turmaId, dataInicial, dataFinal, editId || undefined)
      if (sobrepoe) {
        toast.error('Já existe quadro ativo para esta turma no período informado')
        return
      }
    } catch {
      toast.error('Erro ao validar vigência')
      return
    }

    setSaving(true)
    try {
      const horarios = slots.flatMap(slot => {
        const cell = gradeCells[getSlotKey(slot.dia_semana, `${slot.horario_inicial}-${slot.horario_final}`)]
        if (!cell?.disciplina_id && !cell?.atividade_complementar_codigo) return []
        return [{
          dia_semana: slot.dia_semana,
          horario_inicial: slot.horario_inicial,
          horario_final: slot.horario_final,
          disciplina_id: cell.disciplina_id || null,
          atividade_complementar_codigo: cell.atividade_complementar_codigo || null,
          professor_id: cell.professor_id || null,
        }]
      })

      const extrasPayload = sabadosNoPeriodo
        .map(data_aula => {
          const entry = extrasState[data_aula]
          if (!entry) return null
          return { data_aula, intervalos: entry.intervalos, aulas: entry.aulas }
        })
        .filter(Boolean) as { data_aula: string; intervalos: Intervalo[]; aulas: AulaExtra[] }[]

      if (editId) {
        await updateQuadroAula(editId, {
          data_inicial: dataInicial,
          data_final: dataFinal,
          tempo_aula_minutos: parseInt(tempoAula),
          intervalos,
          horarios,
        }, pessoaId)
        toast.success('Quadro de aulas atualizado')
      } else {
        if (!schoolId) { toast.error('Escola não identificada'); setSaving(false); return }
        const novo = await createQuadroAula({
          school_id: schoolId,
          ano_letivo_id: anoLetivoId,
          turma_id: turmaId,
          data_inicial: dataInicial,
          data_final: dataFinal,
          tempo_aula_minutos: parseInt(tempoAula),
          intervalos,
          horarios,
        }, pessoaId)
        toast.success('Quadro de aulas criado')
        if (novo?.id && extrasPayload.length > 0) {
          await saveExtrasDoQuadro(novo.id, extrasPayload, pessoaId)
        }
        router.push('/gestao-turmas/quadro-aulas')
        return
      }

      if (extrasPayload.length > 0) {
        await saveExtrasDoQuadro(editId, extrasPayload, pessoaId)
      }
      router.push('/gestao-turmas/quadro-aulas')
    } catch (e: any) {
      toast.error(e?.message || 'Erro ao salvar quadro de aulas')
    } finally {
      setSaving(false)
    }
  }

  const handleExcluir = async () => {
    if (!editId) return
    try {
      await deleteQuadroAula(editId, pessoaId)
      toast.success('Quadro excluído')
      router.push('/gestao-turmas/quadro-aulas')
    } catch (e: any) {
      toast.error(e?.message || 'Erro ao excluir quadro')
    } finally {
      setConfirmDelete(false)
    }
  }

  if (loading) {
    return (
      <PageContainer>
        <div className="flex items-center justify-center py-16">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
        </div>
      </PageContainer>
    )
  }

  return (
    <PageContainer>
      <PageHeader
        icon={GraduationCap}
        title={editId ? 'Editar Quadro de Aulas' : 'Novo Quadro de Aulas'}
        description={editId ? 'Altere as informações do quadro' : 'Preencha os dados para gerar a grade horária'}
        actions={
          <div className="flex items-center gap-2">
            {editId && (
              <Button variant="destructive" size="sm" onClick={() => setConfirmDelete(true)}>
                <Trash2 className="mr-2 h-4 w-4" />
                Excluir
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => router.push('/gestao-turmas/quadro-aulas')}>
              <ChevronLeft className="mr-2 h-4 w-4" />
              Voltar
            </Button>
          </div>
        }
      />

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={(open) => !open && setConfirmDelete(false)}
        title="Excluir quadro de aulas"
        description="Excluir este quadro de aulas permanentemente? Esta ação não pode ser desfeita."
        confirmLabel="Excluir"
        variant="destructive"
        onConfirm={handleExcluir}
      />

      <FormCard
        title="Identificação"
        description="Ano letivo, turma, vigência e tempo de aula"
        className="mb-6"
      >
        {isEditing && (dataInicialFora || dataFinalFora) && (
          <div role="alert" className="mb-4 rounded-lg border border-warning/30 bg-warning/10 px-4 py-3 text-[13px] text-foreground">
            <div className="flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-warning mt-0.5 shrink-0" />
              <div>
                <p className="font-medium">As datas deste quadro estão fora do calendário vigente da etapa.</p>
                {mensagemFaixa && <p className="text-muted-foreground mt-0.5">{mensagemFaixa}</p>}
                <p className="text-muted-foreground mt-0.5">Ajuste as datas para salvar.</p>
              </div>
            </div>
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          <div>
            <Label className="text-[14px] font-medium mb-1 block">Ano Letivo</Label>
            <Input value={anoLetivoDesc} disabled className="border-border bg-muted" />
          </div>
          <div>
            <Label className="text-[14px] font-medium mb-1 block">Turma <span className="text-destructive">*</span></Label>
            <Select value={turmaId} onValueChange={handleTurmaChange} disabled={!!editId}>
              <SelectTrigger className="border-border">
                <SelectValue placeholder="Selecione a turma" />
              </SelectTrigger>
              <SelectContent>
                {turmasAtivas.map((t: any) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.codigo_inep ? `${t.codigo_inep} - ` : ''}{t.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-[14px] font-medium mb-1 block">Data Inicial <span className="text-destructive">*</span></Label>
            <DatePicker
              value={dataInicial}
              onChange={setDataInicial}
              minDate={faixaInicio || undefined}
              maxDate={faixaFim || undefined}
            />
            {dataInicialFora && (
              <p className="text-[11px] text-destructive mt-1">
                {mensagemFaixa || 'Data fora do intervalo permitido.'}
              </p>
            )}
          </div>
          <div>
            <Label className="text-[14px] font-medium mb-1 block">Data Final <span className="text-destructive">*</span></Label>
            <DatePicker
              value={dataFinal}
              onChange={setDataFinal}
              minDate={minDataFinal || undefined}
              maxDate={faixaFim || undefined}
            />
            {dataFinalFora && (
              <p className="text-[11px] text-destructive mt-1">
                {mensagemFaixa || 'Data fora do intervalo permitido.'}
              </p>
            )}
          </div>
          <div>
            <Label className="text-[14px] font-medium mb-1 block">Tempo de Aula <span className="text-destructive">*</span></Label>
            <div className="flex items-center gap-2">
              <Input
                type="number"
                min={1}
                value={tempoAula}
                onChange={e => setTempoAula(e.target.value)}
                className="border-border"
              />
              <span className="text-[14px] text-muted-foreground whitespace-nowrap">min</span>
            </div>
          </div>
        </div>

        {mensagemFaixa && (
          <p className="mt-3 text-[12px] text-muted-foreground">
            {mensagemFaixa}
          </p>
        )}

        {isEditing && (!dataInicial || !dataFinal) && (
          <p className="mt-3 text-[12px] text-destructive">
            As datas de vigência estão incompletas. Corrija antes de salvar o quadro.
          </p>
        )}

        <div className="pt-6">
          <div className="rounded-lg border border-border p-4 space-y-3">
            <Label className="text-[14px] font-medium">Intervalos</Label>
            {intervalos.length === 0 ? (
              <div className="space-y-2">
                <Button variant="outline" size="sm" onClick={addIntervalo}
                  className="h-8 text-xs border-border">
                  <Plus className="h-3 w-3 mr-1" />
                  Adicionar intervalo
                </Button>
                <p className="text-[15px] text-muted-foreground italic">Nenhum intervalo cadastrado</p>
              </div>
            ) : (
              <div className="space-y-2">
                {intervalos.map((iv, idx) => (
                  <div key={idx} className="flex items-center gap-3">
                    <span className="text-xs text-muted-foreground w-6">{idx + 1}.</span>
                    <div className="w-36">
                      <TimePicker value={iv.hora_inicial}
                        onChange={v => updateIntervalo(idx, 'hora_inicial', v)}
                        ariaLabel="Início do intervalo" placeholder="--:--" />
                    </div>
                    <span className="text-muted-foreground">às</span>
                    <div className="w-36">
                      <TimePicker value={iv.hora_final}
                        onChange={v => updateIntervalo(idx, 'hora_final', v)}
                        ariaLabel="Término do intervalo" placeholder="--:--" />
                    </div>
                    <Button variant="ghost" size="icon" className="h-8 w-8"
                      onClick={() => removeIntervalo(idx)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                ))}
                {intervalos.length < 3 && (
                  <Button variant="outline" size="sm" onClick={addIntervalo}
                    className="h-8 text-xs border-border">
                    <Plus className="h-3 w-3 mr-1" />
                    Adicionar intervalo
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Botão Gerar */}
        <div className="pt-6">
          <Button
            onClick={handleGerarGrade}
            disabled={!turmaId}
            size="lg"
            className="text-[15px] px-8 py-6"
          >
            <Clock className="h-5 w-5 mr-2" />
            Gerar Quadro de Aulas
          </Button>
          {!turmaId && (
            <p className="text-xs text-muted-foreground mt-2">Selecione uma turma primeiro</p>
          )}
        </div>
      </FormCard>

      {/* Quadro de Aulas */}
      {gradeGerada && slots.length > 0 && (
        <FormCard
          title={`Quadro de Aulas (${slots.length} horários gerados)`}
          className="mb-6"
        >
          {diasPresentes.includes(6) && (
            <div
              className={
                semSabadoLetivo
                  ? 'flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-[13px] text-foreground'
                  : 'flex items-start gap-2 rounded-lg border border-info/30 bg-info/5 p-3 text-[13px] text-foreground'
              }
            >
              {semSabadoLetivo ? (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
              ) : (
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-info" />
              )}
              <div className="space-y-1">
                <p className="font-semibold">Sábado na grade é fixo para o período</p>
                {semSabadoLetivo ? (
                  <p>{mensagemContextoSabado}</p>
                ) : (
                  <>
                    <p>
                      As disciplinas e professores preenchidos na coluna de sábado serão aplicados a{' '}
                      <strong>todos os sábados letivos</strong> do calendário {periodoSabadoTexto},{' '}
                      <strong>exceto nos sábados que tiverem Aulas Extras</strong> — nesses, a programação da data substitui a grade.
                    </p>
                    <p>{mensagemContextoSabado}</p>
                  </>
                )}
              </div>
            </div>
          )}
          {temSabadoTurma && !diasPresentes.includes(6) && (
            <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/40 p-3 text-[13px] text-foreground">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              <div className="space-y-1">
                <p className="font-semibold">Sábado configurado, mas fora da grade atual</p>
                <p>
                  A grade deste quadro foi gerada sem a coluna de sábado. Se a programação de sábado for a mesma em todos os sábados letivos,
                  gere a grade novamente. Se os sábados têm programações diferentes, cadastre cada data em Aulas Extras.
                </p>
              </div>
            </div>
          )}
          <div className="overflow-x-auto max-w-full">
            <Table className="table-fixed w-full min-w-[720px]">
              <colgroup>
                <col style={{ width: '92px' }} />
                {diasPresentes.map(dia => (
                  <col key={dia} />
                ))}
              </colgroup>
              <TableHeader>
                <TableRow className="bg-muted">
                  <TableHead className="sticky left-0 z-10 bg-muted text-foreground font-semibold uppercase text-[12px] tracking-wider">
                    Horário
                  </TableHead>
                  {diasPresentes.map(dia => (
                    <TableHead key={dia} className="text-center text-foreground font-semibold uppercase text-[12px] tracking-wider">
                      {dia === 6 ? (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span tabIndex={0} className="inline-flex cursor-help items-center justify-center gap-1">
                              {DIAS_NOME[dia] || `Dia ${dia}`}
                              <Info className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                            </span>
                          </TooltipTrigger>
                          <TooltipContent>
                            Fixo para todos os sábados letivos do período. Para programações diferentes por data, use Aulas Extras.
                          </TooltipContent>
                        </Tooltip>
                      ) : (
                        DIAS_NOME[dia] || `Dia ${dia}`
                      )}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {(() => {
                  const slotRanges = new Set(slots.map(s => `${s.horario_inicial}-${s.horario_final}`))
                  const intervalRanges = new Set(
                    intervalos
                      .filter(iv => iv.hora_inicial && iv.hora_final)
                      .map(iv => `${iv.hora_inicial}-${iv.hora_final}`)
                  )
                  const allRanges = [...new Set([...slotRanges, ...intervalRanges])].sort()
                  return allRanges.map(hr => {
                    const [hInicio, hFim] = hr.split('-')
                    const isIntervalo = intervalRanges.has(hr)

                    if (isIntervalo) {
                      return (
                        <TableRow key={hr}>
                          <TableCell className="sticky left-0 z-10 bg-muted/40 p-2">
                            <div className="text-[11px] font-mono font-medium text-muted-foreground tabular-nums whitespace-nowrap">
                              {hInicio.slice(0, 5)}–{hFim.slice(0, 5)}
                            </div>
                          </TableCell>
                          {diasPresentes.map(dia => (
                            <TableCell key={`${dia}_${hr}`} className="border-l border-border p-1.5 align-middle">
                              <div className="flex items-center gap-2">
                                <div className="h-px flex-1 bg-border" />
                                <span className="text-[10px] font-medium text-muted-foreground whitespace-nowrap uppercase tracking-wider">
                                  Intervalo
                                </span>
                                <div className="h-px flex-1 bg-border" />
                              </div>
                            </TableCell>
                          ))}
                        </TableRow>
                      )
                    }

                    return (
                      <TableRow key={hr}>
                        <TableCell className="sticky left-0 z-10 bg-card p-2 align-middle">
                          <div className="text-[11px] font-mono font-medium text-foreground tabular-nums whitespace-nowrap">
                            {hInicio.slice(0, 5)}–{hFim.slice(0, 5)}
                          </div>
                        </TableCell>
                        {diasPresentes.map(dia => {
                          const key = getSlotKey(dia, hr)
                          const cellState = gradeCells[key] || {
                            disciplina_id: null,
                            atividade_complementar_codigo: null,
                            professor_id: null,
                            horario_id: null,
                          }
                          const temConflito = conflitos.has(key)
                          const itemId = cellState.disciplina_id || cellState.atividade_complementar_codigo
                          const itemNome = getItemName(itemId)

                          return (
                            <TableCell key={key} className="min-w-0 border-l border-border p-1.5 align-middle">
                              <CelulaAulaPopover
                                cell={{
                                  key,
                                  dia_semana: dia,
                                  horario_inicial: hInicio,
                                  horario_final: hFim,
                                  disciplina_id: cellState.disciplina_id,
                                  atividade_complementar_codigo: cellState.atividade_complementar_codigo,
                                  professor_id: cellState.professor_id,
                                  horario_id: cellState.horario_id,
                                  disciplina_nome: itemNome,
                                  professor_nome: getProfessorName(cellState.professor_id),
                                }}
                                open={openCellKey === key}
                                onOpenChange={open => setOpenCellKey(open ? key : null)}
                                itens={itensOptions}
                                tipoItem={tipoItensTurma}
                                professoresPorItem={professoresPorItem}
                                conflito={temConflito ? mensagensConflito[key] : null}
                                onAplicar={aplicarCelula}
                                onRemover={removerCelula}
                              />
                            </TableCell>
                          )
                        })}
                      </TableRow>
                    )
                  })
                })()}
              </TableBody>
            </Table>
          </div>

          <div className="mt-4 flex items-start gap-2 rounded-lg bg-muted/50 p-3 text-[13px] text-muted-foreground">
            <Lightbulb className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Clique em qualquer célula para alterar {tipoItensTurma === 'atividade' ? 'a atividade complementar' : 'a disciplina'} ou professor.
            </span>
          </div>
        </FormCard>
      )}

      {mostrarExtras && (() => {
        const datasComExtras = sabadosNoPeriodo.filter(data => (extrasState[data]?.aulas?.length || 0) > 0)
        return (
          <FormCard
            title={`Aulas Extras${datasComExtras.length > 0 ? ` (${datasComExtras.length} dia(s))` : ''}`}
            description="Programação por data. A data com Aulas Extras substitui a grade daquele sábado; os demais sábados seguem a grade."
            className="mb-6"
          >
            {extrasCarregando ? (
              <div className="flex items-center gap-2 py-4 text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="text-[14px]">Buscando dias letivos extras no calendário...</span>
              </div>
            ) : (
              <div className="space-y-4">
                {sabadosNoPeriodo.map(dataAula => {
                  const entry = extrasState[dataAula] || { intervalos: [], aulas: [], foraDoCalendario: false }
                  const dow = diaSemanaDe(dataAula)
                  const temAulas = entry.aulas.length > 0
                  return (
                    <div key={dataAula} className="rounded-lg border border-border p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[15px] font-semibold text-foreground">
                            {formatDataExtra(dataAula)} — {DIAS_NOME[dow] || `Dia ${dow}`}
                          </span>
                          {entry.foraDoCalendario && (
                            <StatusBadge status="warning">Removida do calendário</StatusBadge>
                          )}
                          <StatusBadge status={temAulas ? 'info' : 'muted'}>
                            {temAulas ? 'Substitui a grade' : 'Segue a grade'}
                          </StatusBadge>
                        </div>
                        <Button variant="ghost" size="icon-sm"
                          onClick={() => handleRemoverDataExtra(dataAula)}
                          title="Remover data e aulas associadas">
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>

                      {entry.aulas.length > 0 && (
                        <div className="space-y-2">
                          {entry.aulas.map((a, idx) => (
                            <div key={idx} className="flex items-center gap-3 flex-wrap rounded-md bg-muted/40 px-3 py-2">
                              <span className="text-[13px] font-medium text-foreground font-mono whitespace-nowrap">
                                {(a.horario_inicial || '').slice(0, 5)} - {(a.horario_final || '').slice(0, 5)}
                              </span>
                              <span className="text-[13px] font-semibold text-foreground">
                                {getItemName(a.disciplina_id || a.atividade_complementar_codigo) || '—'}
                              </span>
                              <span className="text-[13px] text-muted-foreground">
                                {getProfessorName(a.professor_id) || 'Sem professor'}
                              </span>
                              <Button variant="ghost" size="icon-sm" className="ml-auto"
                                onClick={() => handleRemoveAulaExtra(dataAula, idx)}
                                title="Excluir aula">
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}

                      {addingAulaData === dataAula ? (
                        <div className="rounded-md border border-border p-3 space-y-3">
                          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                            <div>
                              <Label className="text-[13px] font-medium mb-1 block">Hora de Início <span className="text-destructive">*</span></Label>
                              <TimePicker value={extraForm.inicio}
                                onChange={v => setExtraForm(f => ({ ...f, inicio: v }))}
                                ariaLabel="Hora de início" placeholder="--:--" />
                            </div>
                            <div>
                              <Label className="text-[13px] font-medium mb-1 block">Hora de Término <span className="text-destructive">*</span></Label>
                              <TimePicker value={extraForm.fim}
                                onChange={v => setExtraForm(f => ({ ...f, fim: v }))}
                                ariaLabel="Hora de término" placeholder="--:--" />
                            </div>
                            <div>
                              <Label className="text-[13px] font-medium mb-1 block">
                                {tipoItensTurma === 'atividade' ? 'Atividade Complementar' : 'Disciplina'} <span className="text-destructive">*</span>
                              </Label>
                              <Select value={extraForm.item} onValueChange={handleExtraItemChange}>
                                <SelectTrigger className="border-border">
                                  <SelectValue placeholder={tipoItensTurma === 'atividade' ? 'Selecione a atividade' : 'Selecione a disciplina'} />
                                </SelectTrigger>
                                <SelectContent>
                                  {itensTurma.map(item => (
                                    <SelectItem key={item.id} value={item.id} title={getItemFullName(item)}>
                                      {getItemDisplay(item)}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            <div>
                              <Label className="text-[13px] font-medium mb-1 block">Professor</Label>
                              <Select value={extraForm.professor}
                                onValueChange={v => setExtraForm(f => ({ ...f, professor: v }))}
                                disabled={!extraForm.item}>
                                <SelectTrigger className="border-border">
                                  <SelectValue placeholder={extraForm.item ? 'Selecione' : tipoItensTurma === 'atividade' ? 'Atividade primeiro' : 'Disciplina primeiro'} />
                                </SelectTrigger>
                                <SelectContent>
                                  {extraForm.item && profsParaItemExtra(extraForm.item).map((p: any) => (
                                    <SelectItem key={p.person_id} value={p.person_id}>
                                      {p.people?.codigo_pessoa ? `${p.people.codigo_pessoa} - ` : ''}{p.people?.nome_completo || 'Sem nome'}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                          <div className="flex justify-end gap-2">
                            <Button variant="outline" size="sm" onClick={() => { setAddingAulaData(null); setExtraForm({ inicio: '', fim: '', item: '', professor: '' }) }}>
                              Cancelar
                            </Button>
                            <Button size="sm" onClick={() => handleAddAulaExtra(dataAula)}>
                              <Plus className="h-3 w-3 mr-1" /> Adicionar
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <Button variant="outline" size="sm" onClick={() => { setAddingAulaData(dataAula); setExtraForm({ inicio: '', fim: '', item: '', professor: '' }) }}
                          className="h-8 text-xs border-border">
                          <Plus className="h-3 w-3 mr-1" />
                          Adicionar Aula
                        </Button>
                      )}

                      <div className="space-y-2 pt-1">
                        <Label className="text-[13px] font-medium">Intervalos</Label>
                        {entry.intervalos.map((iv, idx) => (
                          <div key={idx} className="flex items-center gap-3">
                            <div className="w-36">
                              <TimePicker value={iv.hora_inicial}
                                onChange={v => updateIntervaloExtra(dataAula, idx, 'hora_inicial', v)}
                                ariaLabel="Início do intervalo" placeholder="--:--" />
                            </div>
                            <span className="text-muted-foreground">às</span>
                            <div className="w-36">
                              <TimePicker value={iv.hora_final}
                                onChange={v => updateIntervaloExtra(dataAula, idx, 'hora_final', v)}
                                ariaLabel="Término do intervalo" placeholder="--:--" />
                            </div>
                            <Button variant="ghost" size="icon" className="h-8 w-8"
                              onClick={() => removeIntervaloExtra(dataAula, idx)}>
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                        ))}
                        {entry.intervalos.length < 3 && (
                          <Button variant="outline" size="sm" onClick={() => addIntervaloExtra(dataAula)}
                            className="h-8 text-xs border-border">
                            <Plus className="h-3 w-3 mr-1" />
                            Adicionar intervalo
                          </Button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </FormCard>
        )
      })()}

      {mostrarDicaSabado && !gradeGerada && (
        <div className="mb-6 flex items-start gap-2 rounded-lg border border-border bg-muted/30 p-3 text-[13px] text-muted-foreground">
          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Não há sábado letivo no calendário desta etapa dentro do período selecionado.</span>
        </div>
      )}

      {/* Footer */}
      {gradeGerada && (
        <div className="flex items-center justify-end gap-3 border-t border-border pt-4">
          <Button variant="outline" size="lg" className="min-h-[40px] sm:min-h-[44px]"
            onClick={() => router.push('/gestao-turmas/quadro-aulas')}>
            Cancelar
          </Button>
          <Button
            size="lg"
            onClick={handleSalvar}
            disabled={saving}
          >
            {saving ? (
              <Loader2 className="h-5 w-5 mr-2 animate-spin" />
            ) : (
              <Save className="h-5 w-5 mr-2" />
            )}
            {editId ? 'Salvar Alterações' : 'Salvar Quadro de Aulas'}
          </Button>
        </div>
      )}
    </PageContainer>
  )
}
