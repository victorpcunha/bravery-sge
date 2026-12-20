import { TIPO_TURMA_ROTULO_PARA_CODIGO } from '@/data/censo/tipo-turma-codigos'

export type CategoriaTurma = 'curricular' | 'aee' | 'complementar' | 'outra'

export type VinculoAtivoAluno = {
  matriculaId: string
  turmaId: string
  turmaNome: string
  categoria: CategoriaTurma
  tipoCodigo: string
  turnos: string[]
  dias: string[]
  etapaNome: string | null
  dataMatricula: string | null
  situacao: string
}

export type PlanoCobrancaInput = {
  configurar: boolean
  valor_mensalidade: number
  dia_vencimento: number
  mes_inicial: number
  mes_final: number
  /** Derivado no servidor a partir do responsável financeiro do aluno (não é escolhido na UI). */
  responsavel_id?: string | null
}

export type PlanoMatriculaValidavel = {
  configurar?: boolean
  valor_mensalidade: number
  dia_vencimento: number
  mes_inicial: number
  mes_final: number
  responsavel_id?: string | null
}

export type ErrosPlanoMatricula = Partial<
  Record<
    'valor_mensalidade' | 'dia_vencimento' | 'mes_inicial' | 'mes_final' | 'responsavel_id',
    string
  >
>

function listaTipos(tiposTurma: unknown): string[] {
  if (Array.isArray(tiposTurma)) return tiposTurma.map(String)
  if (tiposTurma === null || tiposTurma === undefined || tiposTurma === '') return []
  return [String(tiposTurma)]
}

function codigosDaTurma(tiposTurma: unknown): string[] {
  return listaTipos(tiposTurma).map((tipo) => {
    const rotulo = tipo.trim()
    const codigo = TIPO_TURMA_ROTULO_PARA_CODIGO[rotulo]
    if (codigo) return codigo
    const codigoNumerico = rotulo.match(/^\d+$/)?.[0]
    return codigoNumerico || ''
  })
}

function categoriaDoCodigo(codigo: string): CategoriaTurma {
  if (codigo === '6' || codigo === '9') return 'curricular'
  if (codigo === '5') return 'aee'
  if (codigo === '4') return 'complementar'
  return 'outra'
}

export function classificarTurma(tiposTurma: unknown): CategoriaTurma {
  const lista = listaTipos(tiposTurma)
  const categorias = codigosDaTurma(lista).map(categoriaDoCodigo)

  if (categorias.includes('curricular')) return 'curricular'
  if (categorias.includes('aee')) return 'aee'
  if (categorias.includes('complementar')) return 'complementar'

  const rotulos = lista.map((r) => r.trim().toLowerCase())
  if (rotulos.some((r) => r.includes('curricular'))) return 'curricular'
  if (rotulos.some((r) => r.includes('aee') || r.includes('atendimento educacional'))) return 'aee'
  if (rotulos.some((r) => r.includes('complementar'))) return 'complementar'
  return 'outra'
}

export function codigoTurma(tiposTurma: unknown): string {
  const codigos = codigosDaTurma(tiposTurma)
  for (const codigo of ['6', '9', '5', '4']) {
    if (codigos.includes(codigo)) return codigo
  }
  return codigos.find(Boolean) || ''
}

export function exigeEtapa(tiposTurma: unknown): boolean {
  const categoria = classificarTurma(tiposTurma)
  return categoria !== 'aee' && categoria !== 'complementar'
}

export function permitePlanoIndividual(tiposTurma: unknown): boolean {
  const categoria = classificarTurma(tiposTurma)
  return categoria === 'aee' || categoria === 'complementar'
}

export function ehCurricular(tiposTurma: unknown): boolean {
  return classificarTurma(tiposTurma) === 'curricular'
}

export function nomesTurnos(turnos: unknown): string[] {
  if (!Array.isArray(turnos)) return []
  return turnos
    .map((t) => {
      if (typeof t === 'string') return t
      if (t && typeof t === 'object') return String((t as { turno?: unknown }).turno || '')
      return ''
    })
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
}

export function listaDias(dias: unknown): string[] {
  if (!Array.isArray(dias)) return []
  return dias
    .map(String)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
}

export function turnosConflitam(a: string[], b: string[]): boolean {
  if (a.length === 0 || b.length === 0) return false
  if (a.includes('integral') || b.includes('integral')) return true
  return a.some((t) => b.includes(t))
}

export function diasSobrepostos(a: string[], b: string[]): string[] {
  const setB = new Set(b)
  return a.filter((d) => setB.has(d))
}

function formatarLista(valores: string[]): string {
  return valores
    .filter(Boolean)
    .map((valor) => valor.charAt(0).toUpperCase() + valor.slice(1))
    .join(', ')
}

export function descreverConflito(
  novaTurma: { nome?: string | null; turnos: unknown; dias: unknown },
  turmaExistente: { nome?: string | null; turnos: unknown; dias: unknown }
): string | null {
  const dias = diasSobrepostos(listaDias(novaTurma.dias), listaDias(turmaExistente.dias))
  if (dias.length === 0) return null

  const turnosNova = nomesTurnos(novaTurma.turnos)
  const turnosExistente = nomesTurnos(turmaExistente.turnos)
  if (!turnosConflitam(turnosNova, turnosExistente)) return null

  const nome = turmaExistente.nome || novaTurma.nome || 'turma já matriculada'
  const turnosConflitantes = turnosNova.includes('integral')
    ? turnosNova
    : turnosExistente.includes('integral')
      ? turnosExistente
      : turnosExistente

  return `Conflito com a turma ${nome} (${formatarLista(turnosConflitantes)} · ${formatarLista(dias)}). Escolha outra turma ou ajuste turno/dias.`
}

function anoDaData(dataInicio?: string | null): number | null {
  if (!dataInicio) return null
  const ano = Number(String(dataInicio).slice(0, 4))
  return Number.isInteger(ano) && ano > 0 ? ano : null
}

export function validarPlanoMatricula(
  input: PlanoMatriculaValidavel,
  dataInicio?: string | null,
  opts?: { exigirResponsavel?: boolean }
): ErrosPlanoMatricula {
  if (input.configurar === false) return {}

  const erros: ErrosPlanoMatricula = {}

  if (!(Number(input.valor_mensalidade) > 0)) {
    erros.valor_mensalidade = 'Informe um valor maior que zero'
  }

  if (
    !Number.isInteger(input.dia_vencimento) ||
    input.dia_vencimento < 1 ||
    input.dia_vencimento > 31
  ) {
    erros.dia_vencimento = 'Dia de vencimento deve estar entre 1 e 31'
  }

  if (!Number.isInteger(input.mes_inicial) || input.mes_inicial < 1 || input.mes_inicial > 12) {
    erros.mes_inicial = 'Mês inicial inválido'
  }

  if (!Number.isInteger(input.mes_final) || input.mes_final < 1 || input.mes_final > 12) {
    erros.mes_final = 'Mês final inválido'
  }

  if (
    Number.isInteger(input.mes_inicial) &&
    Number.isInteger(input.mes_final) &&
    input.mes_final < input.mes_inicial
  ) {
    erros.mes_final = 'Mês final deve ser maior ou igual ao mês inicial'
  }

  if (opts?.exigirResponsavel && !input.responsavel_id) {
    erros.responsavel_id = 'Selecione o responsável'
  }

  if (dataInicio && !anoDaData(dataInicio)) {
    erros.mes_inicial = 'Data de início da matrícula inválida'
  }

  return erros
}
