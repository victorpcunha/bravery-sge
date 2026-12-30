'use client'

import { useState, useEffect, useRef } from 'react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PillToggleGroup } from '@/components/ui/pill-toggle'
import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ConfirmDialog } from '@/components/feedback/confirm-dialog'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Plus, Pencil, Trash2, UserPlus, UserX, UserCheck, Clock, CalendarIcon, BookOpen, GraduationCap, Puzzle, X } from 'lucide-react'
import { ETAPAS_ENSINO, ETAPAS_AGREGADAS } from '@/data/censo/etapas-ensino'
import { COMPATIBILIDADE_MEDIACAO_TURMA_ETAPA } from '@/data/censo/tipo-turma-mediacao'
import { codigoTipoTurma } from '@/data/censo/tipo-turma-codigos'
import { agruparAtividades, getAtividadeByCodigo, MAX_ATIVIDADES_POR_TURMA } from '@/data/censo/atividades-complementares'
import {
  getTurma, createTurma, updateTurma, getEstruturaEtapasTurma,
  addProfissionalTurma, updateProfissionalTurma, removeProfissionalTurma,
  getProfissionaisAtivos, getVinculosAtivosProfissional,
  type Turno,
} from '@/lib/actions/turmas'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { TimePicker } from '@/components/ui/time-picker'
import { DiasHorariosFuncionamento } from '@/components/turmas/dias-horarios-funcionamento'
import { SubetapasEtapaSelector } from '@/components/turmas/subetapas-etapa-selector'
import { ComposicaoEtapasCard, type EtapaComponenteOpcao } from '@/components/turmas/composicao-etapas-card'
import { DisciplinasPorEtapaCard, type GrupoDisciplinasEtapa } from '@/components/turmas/disciplinas-por-etapa-card'
import {
  achatarDisciplinasPorEtapa,
  achatarSubetapasPorEtapa,
  calcularExigirDisciplinas,
  etapasComponentesElegiveis,
  ehEtapaMultietapa,
  formasOrganizacaoCompativeis,
  subetapasOrfas,
  validarComposicaoTurma,
  type EstruturaEtapaTurma,
  type ErroComposicaoTurma,
  type SelecaoComposicaoTurma,
} from '@/lib/turma-composicao'
import {
  DIAS_HORARIO,
  MENSAGENS_HORARIO,
  montarCamposHorarioTurma,
  normalizarDiaHorario,
  resolverConfiguracaoHorarios,
  validarIntervaloHorario,
  type DiaSemanaChave,
  type HorariosPorDia,
} from '@/lib/turma-horarios'

function formatDate(d: string) {
  if (!d) return ''
  const [y, m, day] = d.split('T')[0].split('-')
  if (!y || !m || !day) return d
  return `${day}/${m}/${y}`
}

function parseDataLocal(s: string): Date | undefined {
  if (!s) return undefined
  const [y, m, d] = s.split('T')[0].split('-').map(Number)
  if (!y || !m || !d) return undefined
  return new Date(y, m - 1, d)
}

function toISODate(d: Date): string {
  return format(d, 'yyyy-MM-dd')
}

const TIPOS_MEDIACAO = ['Presencial', 'Semipresencial', 'Educação a Distância - EAD']
const TIPOS_ENSINO = ['Não informado', 'Remota', 'Híbrida']

const LOCAIS_FUNCIONAMENTO = [
  { value: 'A turma não está em local de funcionamento diferenciado', label: 'Não está em local diferenciado' },
  { value: 'Sala anexa', label: 'Sala anexa' },
  { value: 'Unidade de atendimento socioeducativo', label: 'Unidade socioeducativa' },
  { value: 'Unidade prisional', label: 'Unidade prisional' },
]

const CICLOS_INICIO = ['1° Semestre', '2° Semestre']
const TURNOS_OPCOES = ['Matutino', 'Vespertino', 'Integral', 'Noturno']

const TIPOS_TURMA = [
  'Atendimento Educacional Especializado (AEE)',
  'Atividade Complementar',
  'Curricular',
  'Curricular com Atividade Complementar',
]

// Tipos que exigem Etapa (Agregada + Ensino) — demais tipos têm etapa nula
const TIPOS_COM_ETAPA = ['Curricular', 'Curricular com Atividade Complementar']

// Tipos que exibem o card Atividades Complementares
const TIPOS_COM_ATIVIDADES = ['Atividade Complementar', 'Curricular com Atividade Complementar']

function codigoMediacao(mediacao: string): string {
  if (mediacao === 'Presencial') return '1'
  if (mediacao === 'Semipresencial') return '2'
  if (mediacao === 'Educação a Distância - EAD') return '3'
  return mediacao
}

const ORGANIZACAO_CURRICULAR = ['Formação geral básica', 'Itinerário formativo de aprofundamento', 'Itinerário de formação técnica e profissional']
const AREAS_ITINERARIO = ['Linguagens e suas tecnologias', 'Ciências humanas e sociais aplicadas', 'Ciências da natureza e suas tecnologias', 'Matemática e suas tecnologias']
const FORMAS_ORGANIZACAO = [
  'Série/ano (séries anuais)',
  'Ciclo(s)',
  'Módulos',
  'Períodos semestrais',
  'Grupos não-seriados com base na idade ou competência (art. 23 da LDB)',
  'Alternância regular de períodos de estudos',
]
const TIPOS_CURSO = ['Curso Técnico', 'Qualificação profissional técnica']

const FORMA_ORGANIZACAO_LABELS: Record<string, string> = {
  'Grupos não-seriados com base na idade ou competência (art. 23 da LDB)': 'Grupos Não Seriados',
}

const EIXO_QUALIFICACAO_CODES = [67, 68, 73, 75]
const AGREGADA_INFANTIL = 301
const AGREGADA_MEDIO = 304
const AGREGADA_MEDIO_MAGISTERIO = 305

const FORMAS_POR_ETAPA: Record<string, Set<number>> = {
  'Série/ano (séries anuais)': new Set([14,15,16,17,18,19,20,21,41,22,23,56,25,26,27,28,29,35,36,37,38,64,69,70,72,71,74,73,67,39,40,68,75]),
  'Ciclo(s)': new Set([14,15,16,17,18,19,20,21,41,22,23,56,25,26,27,28,29,35,36,37,38]),
  'Módulos': new Set([14,15,16,17,18,19,20,21,41,22,23,56,25,26,27,28,29,35,36,37,38,64,69,70,72,71,74,73,67,39,40,68,75]),
  'Períodos semestrais': new Set([25,26,27,28,29,35,36,37,38,64,69,70,72,71,74,73,67,39,40,68,75]),
  'Grupos não-seriados com base na idade ou competência (art. 23 da LDB)': new Set([14,15,16,17,18,19,20,21,41,22,23,56,25,26,27,28,29,35,36,37,38,64,69,70,72,71,74,73,67,39,40,68,75]),
  'Alternância regular de períodos de estudos': new Set([19,20,21,41,22,23,25,26,27,28,29,35,36,37,38,64,69,70,72,71,74,73,67,39,40,68,75]),
}

type FormData = {
  nome: string
  tipo_mediacao: string
  tipo_ensino: string | null
  capacidade_alunos: number
  local_funcionamento: string | null
  ciclo_inicio: string | null
  educacao_bilingue_surdos: boolean
  formacao_alternancia: boolean
  etapa_ensino_id: string
  multietapa: boolean
  turnos: Turno[]
  dias_funcionamento: string[]
  dias_mesmo_horario: boolean
  horarios_por_dia: HorariosPorDia
  tipos_turma: string[]
  organizacao_curricular: string[]
  areas_itinerario: string[]
  tipo_curso: string | null
  curso_tecnico_id: string | null
  forma_organizacao: string | null
  etapa_agregada: string | null
  etapa_codigo: string | null
  turma_especial: boolean
  eixo_qualificacao: string | null
}

const emptyForm: FormData = {
  nome: '', tipo_mediacao: 'Presencial', tipo_ensino: 'Não informado', capacidade_alunos: 0,
  local_funcionamento: 'A turma não está em local de funcionamento diferenciado', ciclo_inicio: null, educacao_bilingue_surdos: false,
  formacao_alternancia: false, etapa_ensino_id: '', multietapa: false,
  turnos: [], dias_funcionamento: [], dias_mesmo_horario: true, horarios_por_dia: {},
  tipos_turma: [], organizacao_curricular: [],
  areas_itinerario: [], tipo_curso: null, curso_tecnico_id: null, forma_organizacao: null,
  etapa_agregada: null, etapa_codigo: null, turma_especial: false, eixo_qualificacao: null,
}

type TurmaFormProps = {
  schoolId: string | null
  anoLetivo: { id: string; descricao: string } | null
  etapas: any[]
  editId: string | null
  pessoaId?: string | null
  onSaved: () => void
  onCancel: () => void
}

export function TurmaForm({ schoolId, anoLetivo, etapas, editId, pessoaId, onSaved, onCancel }: TurmaFormProps) {
  const [form, setForm] = useState<FormData>(emptyForm)
  const [componentesSelecionadas, setComponentesSelecionadas] = useState<string[]>([])
  const [subetapasPorEtapa, setSubetapasPorEtapa] = useState<Record<string, string[]>>({})
  const [disciplinasPorEtapa, setDisciplinasPorEtapa] = useState<Record<string, string[]>>({})
  const [estruturaPorEtapa, setEstruturaPorEtapa] = useState<Record<string, EstruturaEtapaTurma>>({})
  const [carregandoEstrutura, setCarregandoEstrutura] = useState(false)
  const [erroEstrutura, setErroEstrutura] = useState<string | null>(null)
  const [errosComposicao, setErrosComposicao] = useState<ErroComposicaoTurma[]>([])
  const requestEstruturaRef = useRef(0)
  const [atividadesSelecionadas, setAtividadesSelecionadas] = useState<string[]>([])
  const [atividadeSelect, setAtividadeSelect] = useState('')
  const [profissionais, setProfissionais] = useState<any[]>([])

  const [profModalOpen, setProfModalOpen] = useState(false)
  const [profissionaisDisponiveis, setProfissionaisDisponiveis] = useState<any[]>([])
  const [profFormPersonId, setProfFormPersonId] = useState('')
  const [profFormVinculoId, setProfFormVinculoId] = useState('')
  const [profFormDataInicio, setProfFormDataInicio] = useState('')
  const [profFormDisciplinas, setProfFormDisciplinas] = useState<string[]>([])
  const [profFormAtividades, setProfFormAtividades] = useState<string[]>([])
  const [profEditId, setProfEditId] = useState<string | null>(null)
  const [profVinculosDisponiveis, setProfVinculosDisponiveis] = useState<any[]>([])
  const [profVinculoDataInicio, setProfVinculoDataInicio] = useState('')
  const [deleteProfId, setDeleteProfId] = useState<string | null>(null)
  const [inativarProfId, setInativarProfId] = useState<string | null>(null)
  const [dataTermino, setDataTermino] = useState('')

  const [loading, setLoading] = useState(false)
  const [mostrarErrosHorario, setMostrarErrosHorario] = useState(false)

  const carregarEstrutura = async (
    etapaIds: string[],
    schoolIdParam?: string | null,
    anoLetivoParam?: { id: string } | null
  ): Promise<Record<string, EstruturaEtapaTurma>> => {
    const ids = [...new Set(etapaIds.filter(id => typeof id === 'string' && id.trim() !== ''))]
    const requestId = ++requestEstruturaRef.current
    const escola = schoolIdParam !== undefined ? schoolIdParam : schoolId
    const anoId = anoLetivoParam?.id ?? anoLetivo?.id ?? null
    if (!escola || !anoId || ids.length === 0) {
      if (requestEstruturaRef.current === requestId) {
        setCarregandoEstrutura(false)
        setErroEstrutura(null)
      }
      return {}
    }
    setCarregandoEstrutura(true)
    setErroEstrutura(null)
    try {
      const resultado = await getEstruturaEtapasTurma({
        schoolId: escola,
        anoLetivoId: anoId,
        etapaIds: ids,
        pessoaId: pessoaId ?? null,
      })
      setEstruturaPorEtapa(prev => ({ ...prev, ...resultado }))
      return resultado
    } catch {
      if (requestEstruturaRef.current === requestId) {
        setErroEstrutura('Não foi possível carregar as etapas e subetapas da estrutura acadêmica. Tente novamente.')
      }
      return {}
    } finally {
      if (requestEstruturaRef.current === requestId) {
        setCarregandoEstrutura(false)
      }
    }
  }

  useEffect(() => {
    requestEstruturaRef.current += 1
    if (editId) {
      setLoading(true)
      setMostrarErrosHorario(false)
      getTurma(editId).then(async result => {
        const t = result.turma
        setErrosComposicao([])
        setErroEstrutura(null)
        setCarregandoEstrutura(false)
        const configHorarios = resolverConfiguracaoHorarios(t as any)
        const diasCarregados = configHorarios.diasSelecionados.length > 0
          ? configHorarios.diasSelecionados
          : (t.dias_funcionamento || [])
        setForm({
          nome: t.nome || '', tipo_mediacao: t.tipo_mediacao || 'Presencial', tipo_ensino: t.tipo_ensino || null,
          capacidade_alunos: t.capacidade_alunos || 0, local_funcionamento: t.local_funcionamento || null,
          ciclo_inicio: t.ciclo_inicio || null, educacao_bilingue_surdos: t.educacao_bilingue_surdos || false,
          formacao_alternancia: t.formacao_alternancia || false,
          etapa_ensino_id: t.etapa_ensino_id || '', multietapa: t.multietapa || false,
          turnos: t.turnos || [], dias_funcionamento: diasCarregados,
          dias_mesmo_horario: configHorarios.mesmoHorario,
          horarios_por_dia: configHorarios.horariosPorDia,
          tipos_turma: t.tipos_turma || [], organizacao_curricular: t.organizacao_curricular || [],
          areas_itinerario: t.areas_itinerario || [], tipo_curso: t.tipo_curso || null,
          curso_tecnico_id: t.curso_tecnico_id || null, forma_organizacao: t.forma_organizacao || null,
          etapa_agregada: (t as any).etapa_agregada || null,
          etapa_codigo: (t as any).etapa_codigo || null,
          turma_especial: (t as any).turma_especial === '1' || (t as any).turma_especial === true,
          eixo_qualificacao: (t as any).eixo_qualificacao || null,
        })

        const componentes = (result.multietapa || [])
          .map(m => String(m.etapa_ensino_id))
          .filter(Boolean)
        const subMap: Record<string, string[]> = {}
        for (const sub of (result.subetapas || []) as Array<{ id: string; etapa_ensino_id: string }>) {
          const etapaId = String(sub.etapa_ensino_id || '')
          const chave = etapaId || '__orfas__'
          const atuais = subMap[chave] ?? []
          if (!atuais.includes(String(sub.id))) atuais.push(String(sub.id))
          subMap[chave] = atuais
        }
        const discMap: Record<string, string[]> = {}
        for (const item of (result.disciplinas || []) as Array<{
          matriz_disciplina_id: string
          etapa_ensino_id?: string | null
        }>) {
          const chave = item.etapa_ensino_id ? String(item.etapa_ensino_id) : '__orfas__'
          const atuais = discMap[chave] ?? []
          if (!atuais.includes(String(item.matriz_disciplina_id))) atuais.push(String(item.matriz_disciplina_id))
          discMap[chave] = atuais
        }

        setComponentesSelecionadas(componentes)
        setSubetapasPorEtapa(subMap)
        setDisciplinasPorEtapa(discMap)
        setEstruturaPorEtapa({})
        setAtividadesSelecionadas(
          [1, 2, 3, 4, 5, 6]
            .map(i => (t as any)[`atividade_complementar_${i}`])
            .filter(c => c && String(c).trim() !== '')
            .map(c => String(c).trim())
        )
        setProfissionais(result.profissionais || [])

        const principalId = t.etapa_ensino_id ? String(t.etapa_ensino_id) : ''
        const codigoPrincipalRaw =
          (t as any).etapa_codigo ?? etapas.find(e => e.id === t.etapa_ensino_id)?.etapa_codigo
        const codigoPrincipal = parseInt(String(codigoPrincipalRaw ?? ''))
        const candidatas =
          t.multietapa && Number.isFinite(codigoPrincipal)
            ? etapas
                .filter(e => {
                  const codigo = parseInt(String(e.etapa_codigo))
                  return Number.isFinite(codigo) && etapasComponentesElegiveis(codigoPrincipal).includes(codigo)
                })
                .map(e => String(e.id))
            : []
        const idsEstrutura = [
          ...new Set([
            principalId,
            ...componentes,
            ...Object.keys(subMap).filter(chave => chave !== '__orfas__'),
            ...Object.keys(discMap).filter(chave => chave !== '__orfas__'),
            ...candidatas,
          ].filter(Boolean)),
        ]
        await carregarEstrutura(idsEstrutura, t.school_id ?? schoolId, {
          id: t.ano_letivo_id ?? anoLetivo?.id ?? '',
        })
      }).catch(() => toast.error('Erro ao carregar turma'))
        .finally(() => setLoading(false))
    } else {
      setForm(emptyForm)
      setMostrarErrosHorario(false)
      setComponentesSelecionadas([])
      setSubetapasPorEtapa({})
      setDisciplinasPorEtapa({})
      setEstruturaPorEtapa({})
      setErrosComposicao([])
      setErroEstrutura(null)
      setCarregandoEstrutura(false)
      setAtividadesSelecionadas([])
      setProfissionais([])
    }
  }, [editId])

  const updateForm = (key: keyof FormData, value: any) => setForm(prev => ({ ...prev, [key]: value }))

  const handleTurnoSelect = (turno: string) => {
    const existente = form.turnos[0]
    updateForm('turnos', [{ turno, horario_inicial: existente?.horario_inicial || '', horario_final: existente?.horario_final || '' }])
  }

  const limparSelecoesComposicao = () => {
    requestEstruturaRef.current += 1
    setComponentesSelecionadas([])
    setSubetapasPorEtapa({})
    setDisciplinasPorEtapa({})
    setEstruturaPorEtapa({})
    setCarregandoEstrutura(false)
    setErroEstrutura(null)
    setErrosComposicao([])
  }

  const handleTipoTurmaSelect = (tipo: string) => {
    if (TIPOS_COM_ETAPA.includes(tipo)) {
      updateForm('tipos_turma', [tipo])
    } else {
      // AEE / Atividade Complementar (pura): sem etapa — limpa e nula (FR-006)
      setForm(prev => ({
        ...prev,
        tipos_turma: [tipo],
        etapa_agregada: null,
        etapa_ensino_id: '',
        etapa_codigo: null,
        forma_organizacao: null,
      }))
      limparSelecoesComposicao()
    }
  }

  const handleToggleDia = (dia: string) => {
    setForm(prev => {
      const novos = prev.dias_funcionamento.includes(dia)
        ? prev.dias_funcionamento.filter(d => d !== dia)
        : [...prev.dias_funcionamento, dia]
      return { ...prev, dias_funcionamento: novos }
    })
  }

  const handleChangeMesmoHorario = (valor: boolean) => {
    setForm(prev => {
      if (valor) return { ...prev, dias_mesmo_horario: true }
      const preenchidos: HorariosPorDia = { ...prev.horarios_por_dia }
      const inicio = prev.turnos[0]?.horario_inicial || ''
      const fim = prev.turnos[0]?.horario_final || ''
      for (const info of DIAS_HORARIO) {
        if (!prev.dias_funcionamento.some(dia => normalizarDiaHorario(dia) === info.chave)) continue
        preenchidos[info.chave] = { inicio, fim }
      }
      return { ...prev, dias_mesmo_horario: false, horarios_por_dia: preenchidos }
    })
  }

  const handleChangeHorarioDia = (
    dia: DiaSemanaChave,
    campo: 'inicio' | 'fim',
    valor: string,
  ) => {
    setForm(prev => {
      const atual = prev.horarios_por_dia[dia] ?? { inicio: '', fim: '' }
      return {
        ...prev,
        horarios_por_dia: {
          ...prev.horarios_por_dia,
          [dia]: { ...atual, [campo]: valor },
        },
      }
    })
  }

  const handleToggleOrgCurricular = (item: string) => {
    const novos = form.organizacao_curricular.includes(item)
      ? form.organizacao_curricular.filter(i => i !== item)
      : [...form.organizacao_curricular, item]
    updateForm('organizacao_curricular', novos)
  }

  const handleToggleAreaItinerario = (area: string) => {
    const novos = form.areas_itinerario.includes(area)
      ? form.areas_itinerario.filter(a => a !== area)
      : [...form.areas_itinerario, area]
    updateForm('areas_itinerario', novos)
  }

  const handleToggleDisciplinaEtapa = (etapaId: string, matrizDisciplinaId: string) => {
    setDisciplinasPorEtapa(prev => {
      const atuais = prev[etapaId] ?? []
      const novos = atuais.includes(matrizDisciplinaId)
        ? atuais.filter(id => id !== matrizDisciplinaId)
        : [...atuais, matrizDisciplinaId]
      return { ...prev, [etapaId]: novos }
    })
    setErrosComposicao([])
  }

  const handleToggleTodasDisciplinasEtapa = (etapaId: string) => {
    const disponiveis = estruturaPorEtapa[etapaId]?.disciplinas ?? []
    const idsDisponiveis = disponiveis.map(item => item.id)
    setDisciplinasPorEtapa(prev => {
      const atuaisValidos = (prev[etapaId] ?? []).filter(id => idsDisponiveis.includes(id))
      const todasMarcadas = idsDisponiveis.length > 0 && idsDisponiveis.every(id => atuaisValidos.includes(id))
      return { ...prev, [etapaId]: todasMarcadas ? [] : idsDisponiveis }
    })
    setErrosComposicao([])
  }

  const handleToggleSubetapaEtapa = (etapaId: string, subetapaId: string) => {
    setSubetapasPorEtapa(prev => {
      const atuais = prev[etapaId] ?? []
      const novos = atuais.includes(subetapaId)
        ? atuais.filter(id => id !== subetapaId)
        : [...atuais, subetapaId]
      return { ...prev, [etapaId]: novos }
    })
    setErrosComposicao([])
  }

  const handleToggleSubetapaUnica = (subetapaId: string) => {
    if (!form.etapa_ensino_id) return
    handleToggleSubetapaEtapa(form.etapa_ensino_id, subetapaId)
  }

  const handleToggleComponente = (etapaId: string) => {
    const jaSelecionada = componentesSelecionadas.includes(etapaId)
    if (jaSelecionada) {
      setComponentesSelecionadas(prev => prev.filter(id => id !== etapaId))
      setSubetapasPorEtapa(prev => {
        const copia = { ...prev }
        delete copia[etapaId]
        return copia
      })
      setDisciplinasPorEtapa(prev => {
        const copia = { ...prev }
        delete copia[etapaId]
        return copia
      })
      setErrosComposicao([])
      return
    }

    setComponentesSelecionadas(prev => (prev.includes(etapaId) ? prev : [...prev, etapaId]))
    setErrosComposicao([])
    if (!estruturaPorEtapa[etapaId]) {
      void carregarEstrutura([etapaId])
    }
  }

  const handleAdicionarAtividade = () => {
    if (!atividadeSelect) { toast.error('Selecione uma atividade'); return }
    if (atividadesSelecionadas.includes(atividadeSelect)) {
      toast.error('Esta atividade já foi adicionada à turma')
      return
    }
    if (atividadesSelecionadas.length >= MAX_ATIVIDADES_POR_TURMA) {
      toast.error(`A turma admite no máximo ${MAX_ATIVIDADES_POR_TURMA} atividades complementares`)
      return
    }
    setAtividadesSelecionadas(prev => [...prev, atividadeSelect])
    setAtividadeSelect('')
  }

  const handleRemoverAtividade = (codigo: string) => {
    setAtividadesSelecionadas(prev => prev.filter(c => c !== codigo))
  }

  const etapaSelecionada = etapas.find(e => e.id === form.etapa_ensino_id)
  const etapaCodigoNum = etapaSelecionada?.etapa_codigo
    ? parseInt(etapaSelecionada.etapa_codigo)
    : form.etapa_codigo
      ? parseInt(form.etapa_codigo)
      : null
  const principalId = form.etapa_ensino_id || null

  const codigosComponentesCandidatas = etapasComponentesElegiveis(etapaCodigoNum)
  const etapasComponentesBase: EtapaComponenteOpcao[] = (etapas ?? [])
    .filter(e => {
      const codigo = parseInt(String(e.etapa_codigo))
      return Number.isFinite(codigo) && codigosComponentesCandidatas.includes(codigo)
    })
    .map(e => ({
      id: String(e.id),
      codigo: parseInt(String(e.etapa_codigo)),
      nome: String(e.etapa_nome || 'Etapa de Ensino'),
    }))
    .sort((a: EtapaComponenteOpcao, b: EtapaComponenteOpcao) => a.codigo - b.codigo)
  const etapasComponentesExtras: EtapaComponenteOpcao[] = componentesSelecionadas
    .filter(id => !etapasComponentesBase.some(e => e.id === id))
    .map(id => {
      const estrutura = estruturaPorEtapa[id]
      const daProp = (etapas ?? []).find(e => e.id === id)
      const codigo = estrutura?.codigo ?? parseInt(String(daProp?.etapa_codigo ?? ''))
      return {
        id,
        codigo: Number.isFinite(codigo) ? codigo : 9999,
        nome: estrutura?.nome || daProp?.etapa_nome || 'Etapa selecionada (indisponível)',
      }
    })
  const etapasComponentesOpcoes = [...etapasComponentesBase, ...etapasComponentesExtras]

  const allowedEtapaIds = form.multietapa ? componentesSelecionadas : principalId ? [principalId] : []
  const estruturaPrincipal = principalId ? estruturaPorEtapa[principalId] : undefined
  const subetapasPrincipal = estruturaPrincipal?.subetapas ?? []
  const subetapasSelecionadasPrincipal = principalId ? (subetapasPorEtapa[principalId] ?? []) : []
  const mostrarSubetapasUnica = !form.multietapa && !!principalId && subetapasPrincipal.length > 0

  const estruturaCarregadaParaPermitidas =
    !carregandoEstrutura &&
    !erroEstrutura &&
    allowedEtapaIds.every(id => Boolean(estruturaPorEtapa[id]))
  const todosSubetapasOpcoes = Object.values(estruturaPorEtapa).flatMap(etapa => etapa.subetapas)
  const todasSubetapasSelecionadas = Object.values(subetapasPorEtapa).flat()
  const subetapasOrfasIds = estruturaCarregadaParaPermitidas
    ? subetapasOrfas(todosSubetapasOpcoes, todasSubetapasSelecionadas, allowedEtapaIds)
    : []
  const discDisponiveisPermitidas = new Set(
    allowedEtapaIds.flatMap(id => (estruturaPorEtapa[id]?.disciplinas ?? []).map(item => item.id))
  )
  const todasDisciplinasSelecionadas = Object.values(disciplinasPorEtapa).flat()
  const disciplinasOrfasIds = estruturaCarregadaParaPermitidas
    ? [...new Set(todasDisciplinasSelecionadas.filter(id => !discDisponiveisPermitidas.has(id)))]
    : []

  const handleEtapaAgregadaChange = (agregadaCodigo: string) => {
    setForm(prev => ({
      ...prev,
      etapa_agregada: agregadaCodigo,
      etapa_ensino_id: '',
      etapa_codigo: null,
    }))
    limparSelecoesComposicao()
  }

  const handleToggleMultietapa = () => {
    const novo = !form.multietapa
    setForm(prev => ({
      ...prev,
      multietapa: novo,
      etapa_ensino_id: '',
      etapa_agregada: null,
      etapa_codigo: null,
    }))
    limparSelecoesComposicao()
  }

  const handleEtapaEnsinoChange = (etapaId: string) => {
    const etapa = etapas.find(e => e.id === etapaId)
    const cod = etapa?.etapa_codigo ? parseInt(etapa.etapa_codigo) : null
    const agregada = cod ? ETAPAS_ENSINO.find(e => e.codigo === cod)?.agregada : null
    setForm(prev => ({
      ...prev,
      etapa_ensino_id: etapaId,
      etapa_agregada: agregada ? String(agregada) : prev.etapa_agregada,
      etapa_codigo: cod ? String(cod) : null,
    }))
    limparSelecoesComposicao()
    if (!etapaId) return

    const idsParaCarregar = form.multietapa && cod != null
      ? [
          etapaId,
          ...(etapas ?? [])
            .filter(e => {
              const codigo = parseInt(String(e.etapa_codigo))
              return Number.isFinite(codigo) && etapasComponentesElegiveis(cod).includes(codigo)
            })
            .map(e => String(e.id)),
        ]
      : [etapaId]
    void carregarEstrutura([...new Set(idsParaCarregar)])
  }

  // Agregadas derivadas das etapas ATIVAS da escola/ano (FR-007)
  const agregadasDisponiveis = ETAPAS_AGREGADAS.filter(a =>
    (etapas ?? []).some(e => {
      const cod = parseInt(e.etapa_codigo)
      return !isNaN(cod) && ETAPAS_ENSINO.find(et => et.codigo === cod)?.agregada === a.codigo
    })
  )

  // Etapas permitidas pela matriz oficial Tipo x Etapa (FR-008)
  // null = sem restrição adicional (AEE/complementar não usam etapa; EAD sem lista = todas da agregada)
  function etapasPermitidasMatriz(): Set<number> | null {
    const tipoCod = codigoTipoTurma(form.tipos_turma)
    if (!TIPOS_COM_ETAPA.includes(form.tipos_turma[0])) return new Set()
    const med = codigoMediacao(form.tipo_mediacao)
    const entradas = COMPATIBILIDADE_MEDIACAO_TURMA_ETAPA.filter(c => c.tipo_mediacao === med && c.tipo_turma === tipoCod)
    if (entradas.length === 0) return new Set()
    if (entradas.some(c => c.etapa_agregada === '-')) return null
    if (!form.etapa_agregada) return null
    const rel = entradas.filter(c => c.etapa_agregada === form.etapa_agregada)
    if (rel.length === 0) return new Set()
    if (rel.some(c => c.etapas_ensino.length === 0)) return null
    return new Set(rel.flatMap(c => c.etapas_ensino))
  }

  const etapasFiltradas = (etapas ?? []).filter(e => {
    if (form.multietapa) {
      const cod = parseInt(e.etapa_codigo)
      return !isNaN(cod) && ehEtapaMultietapa(cod)
    }
    if (!form.etapa_agregada) return true
    const cod = parseInt(e.etapa_codigo)
    if (isNaN(cod)) return true
    const agregada = ETAPAS_ENSINO.find(et => et.codigo === cod)?.agregada
    if (agregada !== parseInt(form.etapa_agregada)) return false
    const permitidas = etapasPermitidasMatriz()
    if (permitidas === null) return true
    return permitidas.has(cod)
  })

  // Validação cruzada Tipo x Etapa contra a Tabela oficial (FR-008)
  // Retorna mensagem de erro ou null quando válido
  function validarMatrizTipoEtapa(): string | null {
    const tipoCod = codigoTipoTurma(form.tipos_turma)
    if (!TIPOS_COM_ETAPA.includes(form.tipos_turma[0])) return null
    const med = codigoMediacao(form.tipo_mediacao)
    const entradas = COMPATIBILIDADE_MEDIACAO_TURMA_ETAPA.filter(c => c.tipo_mediacao === med && c.tipo_turma === tipoCod)
    if (entradas.some(c => c.etapa_agregada === '-')) return null
    if (!form.etapa_agregada || etapaCodigoNum == null) {
      return 'Selecione a Etapa Agregada e a Etapa de Ensino compatíveis com o Tipo de Turma.'
    }
    const ok = entradas.some(c =>
      c.etapa_agregada === form.etapa_agregada &&
      (c.etapas_ensino.length === 0 || c.etapas_ensino.includes(etapaCodigoNum))
    )
    return ok ? null : 'A combinação de Tipo de Mediação, Tipo de Turma e Etapa não é compatível (Tabela de Etapas 2026).'
  }

  const etapaAgregadaNum = etapaCodigoNum ? ETAPAS_ENSINO.find(e => e.codigo === etapaCodigoNum)?.agregada : null
  const isInfantil = etapaAgregadaNum === AGREGADA_INFANTIL
  const isMedio = etapaAgregadaNum === AGREGADA_MEDIO || etapaAgregadaNum === AGREGADA_MEDIO_MAGISTERIO

  const isCurricular = form.tipos_turma.includes('Curricular') || form.tipos_turma.includes('Curricular com Atividade Complementar')
  const isTipoComEtapa = form.tipos_turma.length > 0 && TIPOS_COM_ETAPA.includes(form.tipos_turma[0])
  const showAtividadesCard = form.tipos_turma.some(t => TIPOS_COM_ATIVIDADES.includes(t))
  // Turma puramente de Atividade Complementar: profissional vincula atividades, não disciplinas
  const isComplementarPura = form.tipos_turma.length === 1 && form.tipos_turma[0] === 'Atividade Complementar'

  const showOrganizacaoCurricular = isMedio && isCurricular
  const showAreasItinerario = showOrganizacaoCurricular && form.organizacao_curricular.includes('Itinerário formativo de aprofundamento')
  const showFormacaoTecnica = showOrganizacaoCurricular && form.organizacao_curricular.includes('Itinerário de formação técnica e profissional')
  const showDisciplinas = !isInfantil && isCurricular
  const showComposicaoMultietapa = form.multietapa && !!form.etapa_ensino_id
  const showEixoQualificacao = etapaCodigoNum != null && EIXO_QUALIFICACAO_CODES.includes(etapaCodigoNum)

  const codigosComponentes = componentesSelecionadas
    .map(id => {
      const estrutura = estruturaPorEtapa[id]
      if (estrutura) return estrutura.codigo
      const daProp = (etapas ?? []).find(e => e.id === id)
      return parseInt(String(daProp?.etapa_codigo ?? ''))
    })
    .filter((codigo): codigo is number => Number.isFinite(codigo))

  const formasDisponiveis = form.multietapa
    ? formasOrganizacaoCompativeis(codigosComponentes, FORMAS_ORGANIZACAO, FORMAS_POR_ETAPA)
    : etapaCodigoNum
      ? FORMAS_ORGANIZACAO.filter(f => FORMAS_POR_ETAPA[f]?.has(etapaCodigoNum))
      : []
  const showFormasOrganizacao = form.multietapa
    ? !!form.etapa_ensino_id &&
      !isInfantil &&
      componentesSelecionadas.length > 0 &&
      formasDisponiveis.length > 0
    : !!form.etapa_ensino_id &&
      etapaCodigoNum != null &&
      !isInfantil &&
      formasDisponiveis.length > 0

  const etapasComponentesSelecionadasOpcoes = etapasComponentesOpcoes.filter(etapa =>
    componentesSelecionadas.includes(etapa.id)
  )

  const errosComposicaoPorEtapa: Record<string, string[]> = {}
  for (const erro of errosComposicao) {
    if (!erro.etapaId) continue
    if (erro.campo !== 'subetapas' && erro.campo !== 'componentes') continue
    const atuais = errosComposicaoPorEtapa[erro.etapaId] ?? []
    atuais.push(erro.mensagem)
    errosComposicaoPorEtapa[erro.etapaId] = atuais
  }
  const mensagemSubetapasOrfas =
    'Há subetapas vinculadas a etapas que não estão selecionadas como componentes desta turma. Selecione a etapa correspondente ou remova-as antes de salvar.'
  const erroGeralComposicao =
    errosComposicao.find(erro => erro.campo === 'componentes' && !erro.etapaId)?.mensagem ??
    errosComposicao.find(erro => erro.codigo === 'etapa_multietapa_invalida')?.mensagem ??
    errosComposicao.find(erro => erro.codigo === 'selecao_orfa' && erro.campo === 'subetapas')?.mensagem ??
    (subetapasOrfasIds.length > 0 ? mensagemSubetapasOrfas : null)
  const erroSubetapasUnica =
    errosComposicao.find(erro => erro.campo === 'subetapas' && (!erro.etapaId || erro.etapaId === principalId))
      ?.mensagem ??
    (!form.multietapa && subetapasOrfasIds.length > 0 ? mensagemSubetapasOrfas : null)

  const erroGeralDisciplinas =
    errosComposicao.find(erro => erro.campo === 'disciplinas' && !erro.etapaId)?.mensagem ??
    (disciplinasOrfasIds.length > 0
      ? 'Há disciplinas selecionadas que não pertencem às etapas selecionadas desta turma. Revise as disciplinas por etapa.'
      : null)

  const gruposDisciplinas: GrupoDisciplinasEtapa[] =
    form.multietapa &&
    showDisciplinas &&
    componentesSelecionadas.length > 0 &&
    !carregandoEstrutura &&
    etapasComponentesSelecionadasOpcoes.every(etapa => Boolean(estruturaPorEtapa[etapa.id]))
      ? etapasComponentesSelecionadasOpcoes.map(etapa => {
          const estrutura = estruturaPorEtapa[etapa.id]
          const disciplinas = estrutura?.disciplinas ?? []
          const idsDisponiveis = new Set(disciplinas.map(item => item.id))
          const selecionadas = (disciplinasPorEtapa[etapa.id] ?? []).filter(id => idsDisponiveis.has(id))
          let erroGrupo =
            errosComposicao.find(erro => erro.campo === 'disciplinas' && erro.etapaId === etapa.id)?.mensagem ?? null
          if (!erroGrupo && (disciplinasPorEtapa[etapa.id] ?? []).some(id => !idsDisponiveis.has(id))) {
            erroGrupo = 'Há disciplinas selecionadas que não pertencem à matriz curricular desta etapa.'
          }
          return {
            etapaId: etapa.id,
            etapaNome: estrutura?.nome || etapa.nome,
            disciplinas,
            selecionadas,
            temMatrizAtiva: estrutura?.temMatrizAtiva ?? false,
            erro: erroGrupo,
          }
        })
      : []

  const idsEtapasSelecionadas = form.multietapa
    ? etapasComponentesSelecionadasOpcoes.map(etapa => etapa.id)
    : principalId
      ? [principalId]
      : []
  const itensDisciplinasSelecionadas = idsEtapasSelecionadas.flatMap(etapaId => {
    const estrutura = estruturaPorEtapa[etapaId]
    if (!estrutura) return []
    const selecionadas = new Set(disciplinasPorEtapa[etapaId] ?? [])
    return estrutura.disciplinas
      .filter(item => selecionadas.has(item.id))
      .map(item => ({ id: item.id, nome: item.nome, etapaNome: estrutura.nome }))
  })
  const contagemNomesDisciplinas = new Map<string, number>()
  for (const item of itensDisciplinasSelecionadas) {
    contagemNomesDisciplinas.set(item.nome, (contagemNomesDisciplinas.get(item.nome) ?? 0) + 1)
  }
  const disciplinasSelecionadasRotuladas = itensDisciplinasSelecionadas.map(item => ({
    ...item,
    label:
      form.multietapa && (contagemNomesDisciplinas.get(item.nome) ?? 0) > 1
        ? `${item.nome} — ${item.etapaNome}`
        : item.nome,
  }))
  const gruposDisciplinasProfissional = idsEtapasSelecionadas.flatMap(etapaId => {
    const estrutura = estruturaPorEtapa[etapaId]
    if (!estrutura) return []
    const selecionadas = new Set(disciplinasPorEtapa[etapaId] ?? [])
    const disciplinas = estrutura.disciplinas
      .filter(item => selecionadas.has(item.id))
      .map(item => ({ id: item.id, nome: item.nome }))
    if (disciplinas.length === 0) return []
    return [{ etapaId, etapaNome: estrutura.nome, disciplinas }]
  })

  const handleSave = async () => {
    if (!form.nome.trim()) { toast.error('Nome da turma é obrigatório'); return }
    if (form.tipos_turma.length === 0) { toast.error('Selecione ao menos um tipo de turma'); return }
    if (isTipoComEtapa && !form.etapa_ensino_id) { toast.error('Etapa de ensino é obrigatória'); return }
    if (form.capacidade_alunos <= 0) { toast.error('Capacidade deve ser positiva'); return }
    if (form.dias_funcionamento.length === 0) { toast.error('Selecione ao menos um dia de funcionamento'); return }
    if (form.turnos.length === 0 || !form.turnos[0]?.turno) { toast.error('Selecione o turno da turma'); return }
    if (isTipoComEtapa) {
      const erroMatriz = validarMatrizTipoEtapa()
      if (erroMatriz) { toast.error(erroMatriz); return }
    }
    if (showAtividadesCard && atividadesSelecionadas.length === 0) {
      toast.error('Turma com atividade complementar deve ter ao menos uma atividade'); return
    }
    if (showFormacaoTecnica && !form.tipo_curso) {
      toast.error('Selecione o tipo de curso para formação técnica'); return
    }

    if (isTipoComEtapa) {
      if (carregandoEstrutura) {
        toast.error('Aguarde o carregamento da estrutura acadêmica.'); return
      }
      if (erroEstrutura) {
        toast.error(erroEstrutura); return
      }

      const componentesParaValidar = form.multietapa ? componentesSelecionadas : []
      const idsPermitidosValidacao = form.multietapa
        ? componentesSelecionadas
        : principalId
          ? [principalId]
          : []

      const subetapasPorEtapaValidacao: Record<string, string[]> = {}
      const disciplinasPorEtapaValidacao: Record<string, string[]> = {}
      for (const etapaId of idsPermitidosValidacao) {
        const subs = subetapasPorEtapa[etapaId] ?? []
        if (subs.length > 0) subetapasPorEtapaValidacao[etapaId] = subs
        if (showDisciplinas) {
          const disponiveis = new Set((estruturaPorEtapa[etapaId]?.disciplinas ?? []).map(item => item.id))
          const discs = (disciplinasPorEtapa[etapaId] ?? []).filter(id => disponiveis.has(id))
          if (discs.length > 0) disciplinasPorEtapaValidacao[etapaId] = discs
        }
      }
      if (subetapasOrfasIds.length > 0) subetapasPorEtapaValidacao.__orfas__ = subetapasOrfasIds
      if (showDisciplinas && disciplinasOrfasIds.length > 0) {
        disciplinasPorEtapaValidacao.__orfas__ = disciplinasOrfasIds
      }

      const selecao: SelecaoComposicaoTurma = {
        multietapa: form.multietapa,
        etapaPrincipalId: principalId,
        componentesIds: componentesParaValidar,
        subetapasPorEtapa: subetapasPorEtapaValidacao,
        disciplinasPorEtapa: disciplinasPorEtapaValidacao,
      }
      const erros = validarComposicaoTurma(selecao, {
        estruturaPorEtapa,
        exigirDisciplinas: calcularExigirDisciplinas(form.tipos_turma, etapaCodigoNum),
      })
      if (erros.length > 0) {
        setErrosComposicao(erros)
        toast.error(erros[0].mensagem)
        return
      }
      setErrosComposicao([])
    }

    const resultadoHorarios = montarCamposHorarioTurma({
      diasMesmoHorario: form.dias_mesmo_horario,
      diasFuncionamento: form.dias_funcionamento,
      turnos: form.turnos,
      horariosPorDia: form.horarios_por_dia,
    })
    if (!resultadoHorarios.ok) {
      setMostrarErrosHorario(true)
      toast.error(resultadoHorarios.erros[0]?.mensagem || 'Revise os horários de funcionamento')
      return
    }

    setLoading(true)
    try {
      const atividadesPayload: Record<string, string | null> = {}
      for (let i = 1; i <= 6; i++) {
        atividadesPayload[`atividade_complementar_${i}`] = showAtividadesCard
          ? (atividadesSelecionadas[i - 1] || null)
          : null
      }
      const idsComposicaoPayload = isTipoComEtapa
        ? form.multietapa
          ? componentesSelecionadas
          : principalId
            ? [principalId]
            : []
        : []
      const subetapasPayloadMap: Record<string, string[]> = {}
      const disciplinasPayloadMap: Record<string, string[]> = {}
      for (const etapaId of idsComposicaoPayload) {
        const subs = subetapasPorEtapa[etapaId] ?? []
        if (subs.length > 0) subetapasPayloadMap[etapaId] = subs
        if (showDisciplinas) {
          const disponiveis = new Set((estruturaPorEtapa[etapaId]?.disciplinas ?? []).map(item => item.id))
          const discs = (disciplinasPorEtapa[etapaId] ?? []).filter(id => disponiveis.has(id))
          if (discs.length > 0) disciplinasPayloadMap[etapaId] = discs
        }
      }

      const { horarios_por_dia: _horariosPorDia, ...formBase } = form
      void _horariosPorDia
      const payload = {
        ...formBase,
        ...resultadoHorarios.campos,
        // Fora de Curricular/tipo 9 a etapa é sempre nula, inclusive p/ o Censo (FR-006)
        multietapa: isTipoComEtapa ? form.multietapa : false,
        etapa_agregada: isTipoComEtapa ? form.etapa_agregada : null,
        etapa_codigo: isTipoComEtapa ? form.etapa_codigo : null,
        etapa_ensino_id: isTipoComEtapa ? form.etapa_ensino_id : null,
        ...atividadesPayload,
        turma_especial: form.turma_especial ? '1' : '0',
        disciplinas: isTipoComEtapa && showDisciplinas ? achatarDisciplinasPorEtapa(disciplinasPayloadMap) : [],
        multietapa_etapas: isTipoComEtapa && form.multietapa ? componentesSelecionadas : [],
        multietapa_subetapas_ids: isTipoComEtapa ? achatarSubetapasPorEtapa(subetapasPayloadMap) : [],
      }

      if (editId) {
        await updateTurma(editId, payload, pessoaId)
        toast.success('Turma atualizada!')
      } else {
        if (!anoLetivo) { toast.error('Ano letivo ativo não encontrado'); return }
        const novaTurma = await createTurma({
          school_id: schoolId!,
          ano_letivo_id: anoLetivo.id,
          ...payload,
        }, pessoaId)
        for (const p of profissionais) {
          if (!p.id.startsWith('temp_')) continue
          await addProfissionalTurma({
            turma_id: novaTurma.id,
            person_id: p.person_id,
            vinculo_profissional_id: p.vinculo_profissional_id,
            data_inicio: p.data_inicio,
            disciplinas_ids: p.disciplinas_ids,
            atividades_ids: p.atividades_ids || [],
          }, pessoaId)
        }
        toast.success('Turma criada!')
      }
      onSaved()
    } catch (err: any) {
      toast.error('Erro: ' + (err?.message || 'desconhecido'))
    } finally {
      setLoading(false)
    }
  }

  const handleOpenProfModal = async () => {
    setProfEditId(null)
    setProfFormPersonId('')
    setProfFormVinculoId('')
    setProfFormDataInicio('')
    setProfFormDisciplinas([])
    setProfFormAtividades([])
    setProfVinculosDisponiveis([])
    try {
      const profs = await getProfissionaisAtivos(schoolId)
      const jaAdicionados = new Set(profissionais.map(p => p.person_id))
      const disponiveis = profs.filter(p => !jaAdicionados.has(p.id))
      if (disponiveis.length === 0) toast.error('Nenhum profissional disponível.')
      setProfissionaisDisponiveis(disponiveis)
    } catch {
      toast.error('Erro ao carregar profissionais')
      setProfissionaisDisponiveis([])
    }
    setProfModalOpen(true)
  }

  const handleEditProfissional = async (prof: any) => {
    setProfEditId(prof.id)
    setProfFormPersonId(prof.person_id)
    setProfFormVinculoId(prof.vinculo_profissional_id || '')
    setProfFormDataInicio(prof.data_inicio || '')
    setProfFormDisciplinas(prof.disciplinas_ids || [])
    setProfFormAtividades(prof.atividades_ids || [])
    try {
      setProfissionaisDisponiveis([{
        id: prof.person_id,
        nome_completo: prof.people?.nome_completo || prof.person_nome || 'Profissional',
        codigo_pessoa: prof.codigo_pessoa || null,
      }])
      const vinculos = await getVinculosAtivosProfissional(prof.person_id, schoolId)
      setProfVinculosDisponiveis(vinculos)
    } catch {
      setProfissionaisDisponiveis([])
      setProfVinculosDisponiveis([])
    }
    setProfModalOpen(true)
  }

  const handleProfPersonChange = async (personId: string) => {
    setProfFormPersonId(personId)
    setProfFormVinculoId('')
    setProfVinculoDataInicio('')
    try {
      const vinculos = await getVinculosAtivosProfissional(personId, schoolId)
      setProfVinculosDisponiveis(vinculos)
      if (vinculos.length === 1) {
        setProfFormVinculoId(vinculos[0].id)
        if (vinculos[0].data_inicio) setProfVinculoDataInicio(vinculos[0].data_inicio)
      }
    } catch { setProfVinculosDisponiveis([]) }
  }

  const handleSaveProfissional = async () => {
    if (!profFormPersonId) { toast.error('Selecione um profissional'); return }
    if (!profFormDataInicio) { toast.error('Data de início é obrigatória'); return }

    try {
      if (profEditId) {
        await updateProfissionalTurma(profEditId, {
          vinculo_profissional_id: profFormVinculoId || null,
          data_inicio: profFormDataInicio,
          disciplinas_ids: isComplementarPura ? [] : profFormDisciplinas,
          atividades_ids: isComplementarPura ? profFormAtividades : [],
        }, pessoaId)
        if (editId) {
          const result = await getTurma(editId)
          setProfissionais(result.profissionais)
        }
      } else if (editId) {
        await addProfissionalTurma({
          turma_id: editId,
          person_id: profFormPersonId,
          vinculo_profissional_id: profFormVinculoId || null,
          data_inicio: profFormDataInicio,
          disciplinas_ids: isComplementarPura ? [] : profFormDisciplinas,
          atividades_ids: isComplementarPura ? profFormAtividades : [],
        }, pessoaId)
        const result = await getTurma(editId)
        setProfissionais(result.profissionais)
      } else {
        const novoProf = {
          id: `temp_${Date.now()}`,
          turma_id: '',
          person_id: profFormPersonId,
          vinculo_profissional_id: profFormVinculoId || null,
          data_inicio: profFormDataInicio,
          data_encerramento: null,
          ativo: true,
          disciplinas_ids: isComplementarPura ? [] : profFormDisciplinas,
          atividades_ids: isComplementarPura ? profFormAtividades : [],
          person_nome: profissionaisDisponiveis.find(p => p.id === profFormPersonId)?.nome_completo || 'Profissional',
        }
        setProfissionais(prev => [...prev, novoProf])
      }
      toast.success('Profissional vinculado!')
      setProfModalOpen(false)
    } catch (err: any) {
      toast.error('Erro: ' + (err?.message || 'desconhecido'))
    }
  }

  const handleRemoveProfissional = async () => {
    if (!deleteProfId) return
    const id = deleteProfId
    try {
      if (!id.startsWith('temp_')) {
        await removeProfissionalTurma(id, pessoaId)
      }
      toast.success('Profissional removido')
      if (editId) {
        const result = await getTurma(editId)
        setProfissionais(result.profissionais)
      } else {
        setProfissionais(prev => prev.filter(p => p.id !== id))
      }
    } catch { toast.error('Erro ao remover') }
    finally { setDeleteProfId(null) }
  }

  const recarregarProfissionais = async () => {
    if (editId) {
      const result = await getTurma(editId)
      setProfissionais(result.profissionais)
    }
  }

  const handleInativarProfissional = async () => {
    if (!inativarProfId) return
    if (!dataTermino) { toast.error('Informe a Data de Término do vínculo'); return }
    const id = inativarProfId
    try {
      if (id.startsWith('temp_')) {
        setProfissionais(prev => prev.map(p =>
          p.id === id ? { ...p, ativo: false, data_encerramento: dataTermino } : p
        ))
      } else {
        await updateProfissionalTurma(id, { ativo: false, data_encerramento: dataTermino }, pessoaId)
        await recarregarProfissionais()
      }
      toast.success('Vínculo inativado — histórico preservado')
    } catch { toast.error('Erro ao inativar vínculo') }
    finally { setInativarProfId(null); setDataTermino('') }
  }

  const handleReativarProfissional = async (id: string) => {
    try {
      if (id.startsWith('temp_')) {
        setProfissionais(prev => prev.map(p =>
          p.id === id ? { ...p, ativo: true, data_encerramento: null } : p
        ))
      } else {
        await updateProfissionalTurma(id, { ativo: true, data_encerramento: null }, pessoaId)
        await recarregarProfissionais()
      }
      toast.success('Vínculo reativado')
    } catch { toast.error('Erro ao reativar vínculo') }
  }

  if (loading && editId) {
    return (
      <div className="flex-1 flex items-center justify-center py-16">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    )
  }

  const disciplinasUnicas =
    principalId && !form.multietapa ? (estruturaPorEtapa[principalId]?.disciplinas ?? []) : []
  const disciplinasSelecionadasUnicas =
    principalId && !form.multietapa ? (disciplinasPorEtapa[principalId] ?? []) : []
  const estruturaUnicaCarregada = !principalId || Boolean(estruturaPorEtapa[principalId])
  const todasDisciplinasUnicasMarcadas =
    disciplinasUnicas.length > 0 &&
    disciplinasUnicas.every(item => disciplinasSelecionadasUnicas.includes(item.id))
  const erroDisciplinasUnica =
    errosComposicao.find(
      erro => erro.campo === 'disciplinas' && (!erro.etapaId || erro.etapaId === principalId)
    )?.mensagem ?? null

  const turnoAtual = form.turnos[0]
  const erroTurnoInline = turnoAtual?.turno
    ? validarIntervaloHorario(turnoAtual.horario_inicial || '', turnoAtual.horario_final || '', {
        campo: 'turno',
        mensagemObrigatorio: MENSAGENS_HORARIO.horarioTurnoObrigatorio,
      })
    : null
  const mostrarErroTurno = !!erroTurnoInline && (
    mostrarErrosHorario || !!turnoAtual?.horario_inicial || !!turnoAtual?.horario_final
  )

  return (
    <>
      <div className="flex-1 overflow-y-auto px-6 py-4 space-y-6">
        {/* Ano Letivo (locked) — 33% width */}
        <div className="space-y-1.5 md:w-1/3">
          <Label>Ano Letivo</Label>
          <Input
            value={anoLetivo?.descricao || 'Nenhum ano letivo ativo encontrado'}
            disabled
            className="bg-muted"
          />
          <p className="text-xs text-muted-foreground">Ano letivo ativo — campo bloqueado</p>
        </div>

        {/* Card: Identificação */}
        <div className="border border-border rounded-lg p-5 bg-muted/40 space-y-4">
          <h3 className="font-semibold text-base flex items-center gap-2">
            <GraduationCap className="h-4 w-4 text-primary" />
            Identificação
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Nome da Turma *</Label>
              <Input
                value={form.nome}
                onChange={e => updateForm('nome', e.target.value)}
                placeholder="Ex: 1º Ano A"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Código INEP</Label>
              <Input
                value=""
                disabled
                className="bg-muted"
                placeholder="Preenchido após sincronização"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Tipo de Mediação *</Label>
              <Select value={form.tipo_mediacao} onValueChange={v => updateForm('tipo_mediacao', v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {TIPOS_MEDIACAO.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            {form.tipo_mediacao !== 'Semipresencial' && form.tipo_mediacao !== 'Educação a Distância - EAD' && (
              <div className="space-y-1.5">
                <Label>Tipo de Ensino</Label>
                <Select value={form.tipo_ensino || ''} onValueChange={v => updateForm('tipo_ensino', v || null)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TIPOS_ENSINO.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>

          {/* Capacidade + Local Funcionamento + Ciclo de Início — 3 colunas */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label>Capacidade de Alunos *</Label>
              <Input
                type="number"
                min={1}
                value={form.capacidade_alunos}
                onChange={e => updateForm('capacidade_alunos', parseInt(e.target.value) || 0)}
              />
            </div>
            {form.tipo_mediacao !== 'Educação a Distância - EAD' && (
              <div className="space-y-1.5">
                <Label>Local de Funcionamento</Label>
                <Select value={form.local_funcionamento || ''} onValueChange={v => updateForm('local_funcionamento', v || null)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {LOCAIS_FUNCIONAMENTO.map(l => <SelectItem key={l.value} value={l.value}>{l.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-1.5">
              <Label>Ciclo de Início</Label>
              <Select value={form.ciclo_inicio || ''} onValueChange={v => updateForm('ciclo_inicio', v || null)}>
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {CICLOS_INICIO.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Bilíngue + Alternância + Turma Especial — 3 colunas */}
          <div className="space-y-1.5">
            <Label>Turma de:</Label>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button
              type="button"
              onClick={() => updateForm('educacao_bilingue_surdos', !form.educacao_bilingue_surdos)}
              className={cn(
                'rounded-md border px-3.5 py-2 text-[13px] font-medium transition cursor-pointer h-10 w-full',
                form.educacao_bilingue_surdos
                  ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                  : 'border-border bg-card text-foreground hover:border-primary/60'
              )}
            >
              Bilíngue de Surdos
            </button>
            <button
              type="button"
              onClick={() => updateForm('formacao_alternancia', !form.formacao_alternancia)}
              className={cn(
                'rounded-md border px-3.5 py-2 text-[13px] font-medium transition cursor-pointer h-10 w-full',
                form.formacao_alternancia
                  ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                  : 'border-border bg-card text-foreground hover:border-primary/60'
              )}
            >
              Formação por Alternância
            </button>
            <button
              type="button"
              onClick={() => updateForm('turma_especial', !form.turma_especial)}
              className={cn(
                'rounded-md border px-3.5 py-2 text-[13px] font-medium transition cursor-pointer h-10 w-full',
                form.turma_especial
                  ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                  : 'border-border bg-card text-foreground hover:border-primary/60'
              )}
            >
              Educação Especial
            </button>
          </div>
          </div>
        </div>

        {/* Card: Turnos e Dias de funcionamento */}
        <div className="border border-border rounded-lg p-5 bg-muted/40 space-y-4">
          <h3 className="font-semibold text-base flex items-center gap-2">
            <Clock className="h-4 w-4 text-primary" />
            Turnos e Dias de funcionamento *
          </h3>

          <div className="space-y-2">
            <Label>Turno *</Label>
            <div role="group" aria-label="Turno">
              <PillToggleGroup
                options={TURNOS_OPCOES.map(t => ({ value: t, label: t }))}
                value={form.turnos[0]?.turno || ''}
                onValueChange={handleTurnoSelect}
              />
            </div>
          </div>

          {form.turnos.length > 0 && form.turnos[0]?.turno && (
            <div className="space-y-2">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Horário Inicial *</Label>
                  <TimePicker
                    value={form.turnos[0]?.horario_inicial || ''}
                    onChange={valor => {
                      const newTurnos = [{ ...form.turnos[0], horario_inicial: valor }]
                      updateForm('turnos', newTurnos)
                    }}
                    ariaLabel="Horário inicial do turno"
                    placeholder="00:00"
                    invalid={
                      mostrarErroTurno &&
                      !!erroTurnoInline &&
                      (erroTurnoInline.subcampo === 'inicio' || erroTurnoInline.subcampo === 'intervalo')
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Horário Final *</Label>
                  <TimePicker
                    value={form.turnos[0]?.horario_final || ''}
                    onChange={valor => {
                      const newTurnos = [{ ...form.turnos[0], horario_final: valor }]
                      updateForm('turnos', newTurnos)
                    }}
                    ariaLabel="Horário final do turno"
                    placeholder="00:00"
                    invalid={
                      mostrarErroTurno &&
                      !!erroTurnoInline &&
                      (erroTurnoInline.subcampo === 'fim' || erroTurnoInline.subcampo === 'intervalo')
                    }
                  />
                </div>
              </div>
              {mostrarErroTurno && erroTurnoInline && (
                <p role="alert" className="text-[13px] text-destructive">
                  {erroTurnoInline.mensagem}
                </p>
              )}
            </div>
          )}

          <DiasHorariosFuncionamento
            diasSelecionados={form.dias_funcionamento}
            onToggleDia={handleToggleDia}
            mesmoHorario={form.dias_mesmo_horario}
            onChangeMesmoHorario={handleChangeMesmoHorario}
            turno={{
              inicio: form.turnos[0]?.horario_inicial || '',
              fim: form.turnos[0]?.horario_final || '',
            }}
            horariosPorDia={form.horarios_por_dia}
            onChangeHorarioDia={handleChangeHorarioDia}
            mostrarErros={mostrarErrosHorario}
          />
        </div>

        {/* Card: Tipo da Turma */}
        <div className="border border-border rounded-lg p-5 bg-muted/40 space-y-3">
          <h3 className="font-semibold text-base flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-primary" />
            Tipo da Turma *
          </h3>
          <PillToggleGroup
            options={TIPOS_TURMA.map(tipo => ({
              value: tipo,
              label: tipo.includes('(') ? tipo.match(/\(([^)]+)\)/)?.[1] || tipo : tipo,
            }))}
            value={form.tipos_turma[0] || ''}
            onValueChange={handleTipoTurmaSelect}
          />
        </div>

        {/* Card: Atividades Complementares (conditional) */}
        {showAtividadesCard && (
          <div className="border border-border rounded-lg p-5 bg-muted/40 space-y-4">
            <h3 className="font-semibold text-base flex items-center gap-2">
              <Puzzle className="h-4 w-4 text-primary" />
              Atividades Complementares
              <span className="text-xs font-normal text-muted-foreground">
                ({atividadesSelecionadas.length}/{MAX_ATIVIDADES_POR_TURMA})
              </span>
            </h3>
            <div className="flex flex-col sm:flex-row gap-2">
              <Select value={atividadeSelect} onValueChange={setAtividadeSelect}>
                <SelectTrigger className="flex-1">
                  <SelectValue placeholder="Selecione uma atividade" />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  {agruparAtividades().map(g => (
                    <SelectGroup key={g.area}>
                      <SelectLabel className="text-foreground font-semibold">{g.area}</SelectLabel>
                      {g.subareas.map(s => (
                        <div key={s.subarea}>
                          <SelectLabel className="pl-4">{s.subarea}</SelectLabel>
                          {s.itens
                            .filter(a => !atividadesSelecionadas.includes(a.codigo))
                            .map(a => (
                              <SelectItem key={a.codigo} value={a.codigo} className="pl-6">
                                {a.nome}
                              </SelectItem>
                            ))}
                        </div>
                      ))}
                    </SelectGroup>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="outline"
                onClick={handleAdicionarAtividade}
                disabled={atividadesSelecionadas.length >= MAX_ATIVIDADES_POR_TURMA}
                className="shrink-0 min-h-[40px] sm:min-h-[44px]"
              >
                <Plus className="h-4 w-4" /> Adicionar
              </Button>
            </div>
            {atividadesSelecionadas.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nenhuma atividade adicionada. Selecione acima e clique em Adicionar.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {atividadesSelecionadas.map((codigo, idx) => {
                  const atv = getAtividadeByCodigo(codigo)
                  return (
                    <span
                      key={codigo}
                      className="inline-flex items-center gap-1.5 rounded-md border border-primary bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary"
                    >
                      <span className="font-mono tabular-nums text-[11px]">{idx + 1}.</span>
                      {atv?.nome || codigo}
                      <button
                        type="button"
                        onClick={() => handleRemoverAtividade(codigo)}
                        className="cursor-pointer hover:text-destructive"
                        title="Remover"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* Card: Configurações */}
        <div className="border border-border rounded-lg p-5 bg-muted/40 space-y-4">
          <h3 className="font-semibold text-base flex items-center gap-2">
            <GraduationCap className="h-4 w-4 text-primary" />
            Configurações
          </h3>

          {/* Multietapa */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <button
              type="button"
              aria-pressed={form.multietapa}
              onClick={handleToggleMultietapa}
              className={cn(
                'rounded-md border px-3.5 py-2 text-[13px] font-medium transition cursor-pointer h-9 w-full',
                form.multietapa
                  ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                  : 'border-border bg-card text-foreground hover:border-primary/60'
              )}
            >
              Multietapa
            </button>
          </div>

          {/* Etapa Agregada + Etapa de Ensino */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            <div className="space-y-1.5">
              <Label>Etapa Agregada *</Label>
              <Select
                value={form.etapa_agregada || ''}
                onValueChange={handleEtapaAgregadaChange}
                disabled={form.multietapa || !isTipoComEtapa}
              >
                <SelectTrigger><SelectValue placeholder={isTipoComEtapa ? 'Selecione' : 'Não se aplica a este tipo de turma'} /></SelectTrigger>
                <SelectContent>
                  {agregadasDisponiveis.map(a => <SelectItem key={a.codigo} value={String(a.codigo)}>{a.nome}</SelectItem>)}
                </SelectContent>
              </Select>
              {!isTipoComEtapa && (
                <p className="text-[13px] text-muted-foreground">Etapa nula para este tipo de turma (inclusive no Censo)</p>
              )}
              {form.multietapa && (
                <p className="text-[13px] text-muted-foreground">Determinada automaticamente pela etapa multietapa selecionada</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label>Etapa de Ensino *</Label>
              <Select
                value={form.etapa_ensino_id}
                onValueChange={handleEtapaEnsinoChange}
                disabled={!form.etapa_agregada && !form.multietapa}
              >
                <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                <SelectContent>
                  {etapasFiltradas.map(e => <SelectItem key={e.id} value={e.id}>{e.etapa_nome}</SelectItem>)}
                </SelectContent>
              </Select>
              {!form.etapa_agregada && !form.multietapa && isTipoComEtapa && (
                <p className="text-[13px] text-muted-foreground">Selecione a etapa agregada antes</p>
              )}
            </div>
          </div>

          {/* Subetapas da etapa única */}
          {!form.multietapa && form.etapa_ensino_id && (mostrarSubetapasUnica || (carregandoEstrutura && !estruturaPrincipal)) && (
            <SubetapasEtapaSelector
              etapaNome={etapaSelecionada?.etapa_nome || 'Etapa de Ensino'}
              subetapas={subetapasPrincipal}
              selecionadas={subetapasSelecionadasPrincipal}
              onToggle={handleToggleSubetapaUnica}
              erro={erroSubetapasUnica}
              carregando={carregandoEstrutura && !estruturaPrincipal}
            />
          )}
          {!form.multietapa &&
            form.etapa_ensino_id &&
            !mostrarSubetapasUnica &&
            !(carregandoEstrutura && !estruturaPrincipal) &&
            erroSubetapasUnica && (
              <p role="alert" className="text-[13px] text-destructive">
                {erroSubetapasUnica}
              </p>
            )}
        </div>

        {/* Composição multietapa */}
        {showComposicaoMultietapa && (
          <ComposicaoEtapasCard
            etapasComponentes={etapasComponentesOpcoes}
            selecionadas={componentesSelecionadas}
            estruturaPorEtapa={estruturaPorEtapa}
            subetapasPorEtapa={subetapasPorEtapa}
            onToggleEtapa={handleToggleComponente}
            onToggleSubetapa={handleToggleSubetapaEtapa}
            errosPorEtapa={errosComposicaoPorEtapa}
            erroGeral={erroGeralComposicao}
            carregando={carregandoEstrutura}
            erroCarregamento={erroEstrutura}
          />
        )}

        {/* Organização Curricular (conditional) */}
        {showOrganizacaoCurricular && (
          <div className="border border-border rounded-lg p-5 bg-muted/40 space-y-3">
            <h3 className="font-semibold text-base">Organização Curricular da Turma</h3>
            <PillToggleGroup
              options={ORGANIZACAO_CURRICULAR.map(item => ({ value: item, label: item }))}
              selectedValues={form.organizacao_curricular}
              onToggleValue={handleToggleOrgCurricular}
              multiple
            />

            {showAreasItinerario && (
              <div className="border border-border rounded-lg p-4 mt-4 bg-card space-y-3">
                <h4 className="font-semibold text-sm">Áreas do Itinerário Formativo</h4>
                <PillToggleGroup
                  options={AREAS_ITINERARIO.map(area => ({ value: area, label: area }))}
                  selectedValues={form.areas_itinerario}
                  onToggleValue={handleToggleAreaItinerario}
                  multiple
                  size="sm"
                />
              </div>
            )}

            {showFormacaoTecnica && (
              <div className="border border-border rounded-lg p-4 mt-4 bg-card space-y-3">
                <h4 className="font-semibold text-sm">Itinerário de Formação Técnica e Profissional</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label>Tipo de Curso *</Label>
                    <Select value={form.tipo_curso || ''} onValueChange={v => updateForm('tipo_curso', v || null)}>
                      <SelectTrigger><SelectValue placeholder="Selecione" /></SelectTrigger>
                      <SelectContent>
                        {TIPOS_CURSO.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Código do Curso Técnico</Label>
                    <Input
                      value={form.curso_tecnico_id || ''}
                      onChange={e => updateForm('curso_tecnico_id', e.target.value || null)}
                      placeholder="Informe o código"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Eixo de Qualificação Profissional — conditional */}
            {showEixoQualificacao && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                <div className="space-y-1.5">
                  <Label>Eixo de Qualificação Profissional</Label>
                  <Input
                    value={form.eixo_qualificacao || ''}
                    onChange={e => updateForm('eixo_qualificacao', e.target.value || null)}
                    placeholder="Código INEP"
                    className="h-9"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Formas de Organização */}
        {showFormasOrganizacao && formasDisponiveis.length > 0 && (
          <div className="border border-border rounded-lg p-5 bg-muted/40 space-y-3">
            <h3 className="font-semibold text-base">Formas de Organização da Turma</h3>
            <PillToggleGroup
              options={formasDisponiveis.map(f => ({ value: f, label: FORMA_ORGANIZACAO_LABELS[f] || f }))}
              value={form.forma_organizacao || ''}
              onValueChange={v => updateForm('forma_organizacao', v)}
              className="grid grid-cols-2 md:grid-cols-4"
            />
          </div>
        )}

        {/* Card: Disciplinas (conditional) */}
        {showDisciplinas && !form.multietapa && (
          <div className="border border-border rounded-lg p-5 bg-muted/40 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <h3 className="font-semibold text-base flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-primary" />
                Disciplinas
              </h3>
              {estruturaUnicaCarregada && disciplinasUnicas.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => principalId && handleToggleTodasDisciplinasEtapa(principalId)}
                >
                  {todasDisciplinasUnicasMarcadas ? 'Limpar Todas' : 'Selecionar Todas'}
                </Button>
              )}
            </div>
            {!estruturaUnicaCarregada ? (
              <p className="text-[13px] text-muted-foreground" aria-live="polite">
                Carregando disciplinas da etapa...
              </p>
            ) : disciplinasUnicas.length === 0 ? (
              <p className="text-[13px] text-muted-foreground">
                {estruturaPrincipal?.temMatrizAtiva === false
                  ? 'Não há matriz curricular ativa para esta etapa.'
                  : 'Nenhuma disciplina encontrada na matriz curricular para a etapa selecionada.'}
              </p>
            ) : (
              <div role="group" aria-label="Disciplinas da etapa">
                <PillToggleGroup
                  options={disciplinasUnicas.map(item => ({ value: item.id, label: item.nome }))}
                  selectedValues={disciplinasSelecionadasUnicas}
                  onToggleValue={disciplinaId => principalId && handleToggleDisciplinaEtapa(principalId, disciplinaId)}
                  multiple
                  size="sm"
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 [&>button]:whitespace-normal [&>button]:text-left"
                />
              </div>
            )}
            {erroDisciplinasUnica && (
              <p role="alert" className="text-[13px] text-destructive">
                {erroDisciplinasUnica}
              </p>
            )}
          </div>
        )}

        {showDisciplinas && form.multietapa && componentesSelecionadas.length > 0 && (
          carregandoEstrutura ||
          !etapasComponentesSelecionadasOpcoes.every(etapa => Boolean(estruturaPorEtapa[etapa.id])) ? (
            <div className="border border-border rounded-lg p-5 bg-muted/40 space-y-3">
              <h3 className="font-semibold text-base flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-primary" />
                Disciplinas
              </h3>
              <p className="text-[13px] text-muted-foreground" aria-live="polite">
                Carregando disciplinas por etapa...
              </p>
            </div>
          ) : (
            <DisciplinasPorEtapaCard
              grupos={gruposDisciplinas}
              onToggle={handleToggleDisciplinaEtapa}
              onToggleTodas={handleToggleTodasDisciplinasEtapa}
              erroGeral={erroGeralDisciplinas}
            />
          )
        )}

        {/* Card: Profissionais */}
        <div className="rounded-lg border border-border bg-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-base flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-primary" />
              Profissionais
            </h3>
            <Button variant="outline" size="sm" onClick={handleOpenProfModal} className="border-border">
              <Plus className="h-4 w-4" /> Adicionar
            </Button>
          </div>
          {profissionais.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <UserPlus className="h-8 w-8 text-muted-foreground/50 mb-2" />
              <p className="text-[14px] text-muted-foreground">Nenhum profissional vinculado a esta turma.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {profissionais.map(p => (
                <div key={p.id} className="flex items-center justify-between p-3 rounded-md border border-border bg-muted/30 gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[14px] font-medium text-foreground">{p.people?.nome_completo || p.person_nome || 'Profissional'}</span>
                      <span className={cn(
                        'text-[11px] font-medium px-2 py-0.5 rounded-sm',
                        p.ativo ? 'bg-success/10 text-success' : 'bg-muted text-muted-foreground'
                      )}>
                        {p.ativo ? 'Ativo' : 'Inativo'}
                      </span>
                    </div>
                    {p.data_inicio && (
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Início: {formatDate(p.data_inicio)}
                        {p.data_encerramento ? ` · Término: ${formatDate(p.data_encerramento)}` : ''}
                      </p>
                    )}
                    {Array.isArray(p.atividades_ids) && p.atividades_ids.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-1.5">
                        {p.atividades_ids.map((codigo: string) => {
                          const atv = getAtividadeByCodigo(codigo)
                          return atv ? (
                            <span key={codigo} className="text-[11px] font-medium text-primary bg-primary/10 px-2 py-0.5 rounded-sm">
                              {atv.nome}
                            </span>
                          ) : null
                        })}
                      </div>
                    )}
                    {Array.isArray(p.disciplinas_ids) && p.disciplinas_ids.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-1.5">
                        {p.disciplinas_ids.map((dId: string) => {
                          const disc = disciplinasSelecionadasRotuladas.find(d => d.id === dId)
                          return disc ? (
                            <span key={dId} className="text-[11px] font-medium text-primary bg-primary/10 px-2 py-0.5 rounded-sm">
                              {disc.label}
                            </span>
                          ) : null
                        })}
                      </div>
                    )}
                  </div>
                  <div className="flex gap-0.5 shrink-0">
                    <Button variant="ghost" size="icon-sm" onClick={() => handleEditProfissional(p)} title="Editar">
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    {p.ativo ? (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => { setInativarProfId(p.id); setDataTermino(p.data_encerramento || '') }}
                        title="Inativar vínculo (solicita Data de Término)"
                      >
                        <UserX className="h-3.5 w-3.5 text-warning" />
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => handleReativarProfissional(p.id)}
                        title="Reativar vínculo"
                      >
                        <UserCheck className="h-3.5 w-3.5 text-success" />
                      </Button>
                    )}
                    <Button variant="ghost" size="icon-sm" onClick={() => setDeleteProfId(p.id)} title="Excluir vínculo">
                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="shrink-0 border-t border-border px-6 py-3 flex justify-end gap-2 bg-muted/30">
        <Button variant="outline" onClick={onCancel} className="min-h-[40px] sm:min-h-[44px]">Cancelar</Button>
        <Button onClick={handleSave} disabled={loading} className="min-h-[40px] sm:min-h-[44px]">
          {editId ? 'Atualizar' : 'Criar'}
        </Button>
      </div>

      {/* Profissional Form Dialog */}
      <Dialog open={profModalOpen} onOpenChange={setProfModalOpen}>
        <DialogContent className="max-w-lg max-h-[80vh] flex flex-col p-0 gap-0">
          <DialogHeader className="px-6 pt-6 pb-0 shrink-0">
            <DialogTitle className="font-display text-[20px] font-semibold">{profEditId ? 'Editar Profissional' : 'Adicionar Profissional'}</DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
            <div className="space-y-1.5">
              <Label>Profissional *</Label>
              <Select
                value={profFormPersonId}
                onValueChange={handleProfPersonChange}
                disabled={!!profEditId}
              >
                <SelectTrigger><SelectValue placeholder="Selecione o profissional" /></SelectTrigger>
                <SelectContent>
                  {profissionaisDisponiveis.map(p => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.codigo_pessoa ? `${p.codigo_pessoa} - ${p.nome_completo}` : p.nome_completo}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Vínculo Profissional</Label>
              <Select
                value={profFormVinculoId}
                onValueChange={v => {
                  setProfFormVinculoId(v)
                  const vinculo = profVinculosDisponiveis.find(vi => vi.id === v)
                  if (vinculo?.data_inicio) setProfVinculoDataInicio(vinculo.data_inicio)
                  else setProfVinculoDataInicio('')
                }}
                disabled={profVinculosDisponiveis.length <= 1 && profVinculosDisponiveis.length > 0}
              >
                <SelectTrigger><SelectValue placeholder={profVinculosDisponiveis.length > 0 ? "Vínculo carregado" : "Primeiro selecione o profissional"} /></SelectTrigger>
                <SelectContent>
                  {profVinculosDisponiveis.map(v => (
                    <SelectItem key={v.id} value={v.id}>
                      {v.funcao?.nome || 'Vínculo'} — {formatDate(v.data_inicio) || 'sem data'} — {v.carga_horaria || '0'}h/sem
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {profVinculosDisponiveis.length === 1 && (
                <p className="text-xs text-muted-foreground">Vínculo único — selecionado automaticamente.</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Data de Início *</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      'h-10 w-full justify-start text-left font-normal',
                      !profFormDataInicio && 'text-muted-foreground'
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4 shrink-0" />
                    {profFormDataInicio ? formatDate(profFormDataInicio) : 'Selecione a data'}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={parseDataLocal(profFormDataInicio)}
                    onSelect={(d) => setProfFormDataInicio(d ? toISODate(d) : '')}
                    disabled={profVinculoDataInicio ? { before: parseDataLocal(profVinculoDataInicio)! } : undefined}
                    captionLayout="dropdown"
                    locale={ptBR}
                  />
                </PopoverContent>
              </Popover>
              {profVinculoDataInicio && (
                <p className="text-xs text-muted-foreground">
                  Data mínima: {formatDate(profVinculoDataInicio)} (início do vínculo profissional)
                </p>
              )}
            </div>

            {isComplementarPura ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-4">
                <Label>Atividades Complementares do Profissional</Label>
                {atividadesSelecionadas.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const todasMarcadas = atividadesSelecionadas.every(c => profFormAtividades.includes(c))
                      setProfFormAtividades(todasMarcadas ? [] : [...atividadesSelecionadas])
                    }}
                  >
                    {atividadesSelecionadas.every(c => profFormAtividades.includes(c))
                      ? 'Limpar Todas'
                      : 'Selecionar Todas'}
                  </Button>
                )}
              </div>
              {atividadesSelecionadas.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma atividade adicionada à turma.</p>
              ) : (
                <PillToggleGroup
                  options={atividadesSelecionadas.map(codigo => ({
                    value: codigo,
                    label: getAtividadeByCodigo(codigo)?.nome || codigo,
                  }))}
                  selectedValues={profFormAtividades}
                  onToggleValue={(val) => {
                    setProfFormAtividades(prev =>
                      prev.includes(val)
                        ? prev.filter(id => id !== val)
                        : [...prev, val]
                    )
                  }}
                  multiple
                  size="sm"
                  className="max-h-40 overflow-y-auto"
                />
              )}
            </div>
            ) : !isInfantil && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-4">
                <Label>Disciplinas do Profissional</Label>
                {itensDisciplinasSelecionadas.length > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const ids = itensDisciplinasSelecionadas.map(item => item.id)
                      const todasMarcadas = ids.every(id => profFormDisciplinas.includes(id))
                      setProfFormDisciplinas(todasMarcadas ? [] : ids)
                    }}
                  >
                    {itensDisciplinasSelecionadas.every(item => profFormDisciplinas.includes(item.id))
                      ? 'Limpar Todas'
                      : 'Selecionar Todas'}
                  </Button>
                )}
              </div>
              {form.multietapa && (
                <p className="text-[13px] text-muted-foreground">
                  Selecione as disciplinas por Etapa de Ensino.
                </p>
              )}
              {itensDisciplinasSelecionadas.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma disciplina selecionada na turma.</p>
              ) : form.multietapa ? (
                <div className="space-y-3">
                  {gruposDisciplinasProfissional.map(grupo => (
                    <div key={grupo.etapaId} className="space-y-1.5">
                      <p className="text-[13px] font-semibold text-foreground">{grupo.etapaNome}</p>
                      <div role="group" aria-label={`Disciplinas de ${grupo.etapaNome}`}>
                        <PillToggleGroup
                          options={grupo.disciplinas.map(item => ({ value: item.id, label: item.nome }))}
                          selectedValues={profFormDisciplinas}
                          onToggleValue={(val) => {
                            setProfFormDisciplinas(prev =>
                              prev.includes(val)
                                ? prev.filter(id => id !== val)
                                : [...prev, val]
                            )
                          }}
                          multiple
                          size="sm"
                          className="grid grid-cols-2 sm:grid-cols-4 max-h-40 overflow-y-auto [&>button]:whitespace-normal [&>button]:text-left"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <PillToggleGroup
                  options={itensDisciplinasSelecionadas.map(item => ({ value: item.id, label: item.nome }))}
                  selectedValues={profFormDisciplinas}
                  onToggleValue={(val) => {
                    setProfFormDisciplinas(prev =>
                      prev.includes(val)
                        ? prev.filter(id => id !== val)
                        : [...prev, val]
                    )
                  }}
                  multiple
                  size="sm"
                  className="grid grid-cols-2 sm:grid-cols-4 max-h-40 overflow-y-auto [&>button]:whitespace-normal [&>button]:text-left"
                />
              )}
            </div>
            )}
          </div>
          <div className="shrink-0 border-t border-border px-6 py-3 flex justify-end gap-2 bg-muted/30">
            <Button variant="outline" onClick={() => setProfModalOpen(false)} className="min-h-[40px] sm:min-h-[44px]">Cancelar</Button>
            <Button onClick={handleSaveProfissional} className="min-h-[40px] sm:min-h-[44px]">
              {profEditId ? 'Atualizar' : 'Adicionar'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Inativar vínculo — solicita Data de Término (histórico preservado) */}
      <Dialog open={!!inativarProfId} onOpenChange={(open) => { if (!open) { setInativarProfId(null); setDataTermino('') } }}>
        <DialogContent className="max-w-md max-h-[80vh] flex flex-col p-0 gap-0">
          <DialogHeader className="px-6 pt-6 pb-0 shrink-0">
            <DialogTitle className="font-display text-[20px] font-semibold">Inativar vínculo</DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
            <p className="text-[15px] text-muted-foreground">
              O vínculo será encerrado, mas todo o histórico do profissional será mantido.
            </p>
            <div className="space-y-1.5">
              <Label>Data de Término *</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      'h-10 w-full justify-start text-left font-normal',
                      !dataTermino && 'text-muted-foreground'
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4 shrink-0" />
                    {dataTermino ? formatDate(dataTermino) : 'Selecione a data'}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={parseDataLocal(dataTermino)}
                    onSelect={(d) => setDataTermino(d ? toISODate(d) : '')}
                    disabled={{ after: new Date() }}
                    captionLayout="dropdown"
                    locale={ptBR}
                  />
                </PopoverContent>
              </Popover>
            </div>
          </div>
          <div className="shrink-0 border-t border-border px-6 py-3 flex justify-end gap-2 bg-muted/30">
            <Button variant="outline" onClick={() => { setInativarProfId(null); setDataTermino('') }} className="min-h-[40px] sm:min-h-[44px]">Cancelar</Button>
            <Button onClick={handleInativarProfissional} className="min-h-[40px] sm:min-h-[44px]">
              Inativar
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Excluir vínculo — confirmação padrão do sistema */}
      <ConfirmDialog
        open={!!deleteProfId}
        onOpenChange={(open) => !open && setDeleteProfId(null)}
        title="Excluir vínculo"
        description="Remover este profissional da turma? Use apenas para lançamento indevido — para saída da escola, prefira Inativar (preserva o histórico)."
        confirmLabel="Excluir"
        variant="destructive"
        onConfirm={handleRemoveProfissional}
      />
    </>
  )
}