import {
  eventoAplicavel,
  listarDatas,
  normalizarData,
} from '@/lib/quadro-calendario'

export type TipoEventoDia = 'dia_letivo' | 'recesso' | 'nao_letivo' | 'periodo_avaliativo'

export type EventoDia = {
  id?: string
  tipo: TipoEventoDia
  data_inicio: string
  data_termino: string
  etapas?: string[] | null
}

export type FonteCalendario = {
  id?: string
  data_inicio: string | null
  data_termino: string | null
  etapas?: string[] | null
  eventos: EventoDia[]
}

export type OpcoesDiasLetivos = {
  etapaRefs?: Set<string> | null
  diasFuncionamento?: number[] | null
}

export type ClassificacaoDia = 'letivo' | 'nao_letivo' | 'padrao'

export type DiaCalendarioLetivo = {
  data: string
  diaSemana: number
  isLetivo: boolean
  isRecesso: boolean
  isNaoLetivo: boolean
}

type EventoNormalizado = {
  tipo: TipoEventoDia
  inicio: string
  fim: string
  etapas: string[] | null
}

function normalizarEventos(eventos: EventoDia[]): EventoNormalizado[] {
  const normalizados: EventoNormalizado[] = []

  for (const evento of eventos) {
    const inicio = normalizarData(evento.data_inicio)
    const fim = normalizarData(evento.data_termino)
    if (!inicio || !fim) continue
    normalizados.push({
      tipo: evento.tipo,
      inicio,
      fim,
      etapas: Array.isArray(evento.etapas) ? evento.etapas : null,
    })
  }

  return normalizados
}

function eventosAplicaveis(
  eventos: EventoNormalizado[],
  etapaRefs?: Set<string> | null
): EventoNormalizado[] {
  if (!etapaRefs || etapaRefs.size === 0) return eventos

  return eventos.filter(evento => {
    const etapas = evento.etapas || []
    if (etapas.length === 0) return true
    return eventoAplicavel({ data_inicio: evento.inicio, data_termino: evento.fim, etapas }, etapaRefs)
  })
}

export function diaSemanaDe(data: string): number {
  const normalizada = normalizarData(data)
  if (!normalizada) return -1
  const [ano, mes, dia] = normalizada.split('-').map(Number)
  return new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay()
}

function diaLetivoPadrao(diaSemana: number): boolean {
  return diaSemana >= 1 && diaSemana <= 5
}

function flagsDoDia(eventos: EventoNormalizado[], data: string) {
  let temRecesso = false
  let temNaoLetivo = false
  let temDiaLetivo = false

  for (const evento of eventos) {
    if (data < evento.inicio || data > evento.fim) continue
    if (evento.tipo === 'recesso') temRecesso = true
    else if (evento.tipo === 'nao_letivo') temNaoLetivo = true
    else if (evento.tipo === 'dia_letivo') temDiaLetivo = true
  }

  return { temRecesso, temNaoLetivo, temDiaLetivo }
}

export function classificarDia(
  eventos: EventoDia[],
  data: string,
  etapaRefs?: Set<string> | null
): ClassificacaoDia {
  const normalizada = normalizarData(data)
  if (!normalizada) return 'padrao'

  const aplicaveis = eventosAplicaveis(normalizarEventos(eventos), etapaRefs)
  return classificarComEventos(aplicaveis, normalizada)
}

function classificarComEventos(
  eventos: EventoNormalizado[],
  data: string
): ClassificacaoDia {
  const { temRecesso, temNaoLetivo, temDiaLetivo } = flagsDoDia(eventos, data)
  if (temRecesso || temNaoLetivo) return 'nao_letivo'
  if (temDiaLetivo) return 'letivo'
  return 'padrao'
}

function classificarEstruturado(
  eventos: EventoNormalizado[],
  data: string,
  diasFuncionamento?: number[] | null
): DiaCalendarioLetivo {
  const diaSemana = diaSemanaDe(data)
  const { temRecesso, temNaoLetivo, temDiaLetivo } = flagsDoDia(eventos, data)

  const classificacao: ClassificacaoDia =
    temRecesso || temNaoLetivo ? 'nao_letivo' : temDiaLetivo ? 'letivo' : 'padrao'

  let isLetivo: boolean
  if (classificacao === 'nao_letivo') isLetivo = false
  else if (classificacao === 'letivo') isLetivo = true
  else isLetivo = diaLetivoPadrao(diaSemana)

  if (isLetivo && diasFuncionamento != null) {
    isLetivo = diasFuncionamento.includes(diaSemana)
  }

  return {
    data,
    diaSemana,
    isLetivo,
    isRecesso: temRecesso,
    isNaoLetivo: temNaoLetivo,
  }
}

function fontesNormalizadas(fontes: FonteCalendario[]): { inicio: string; fim: string } | null {
  const inicios: string[] = []
  const fins: string[] = []

  for (const fonte of fontes) {
    const inicio = normalizarData(fonte.data_inicio)
    const fim = normalizarData(fonte.data_termino)
    if (!inicio || !fim || inicio > fim) continue
    inicios.push(inicio)
    fins.push(fim)
  }

  if (inicios.length === 0) return null
  return {
    inicio: inicios.sort()[0],
    fim: fins.sort().at(-1)!,
  }
}

function dentroDeAlgumaFonte(fontes: FonteCalendario[], data: string): boolean {
  return fontes.some(fonte => {
    const inicio = normalizarData(fonte.data_inicio)
    const fim = normalizarData(fonte.data_termino)
    return !!inicio && !!fim && data >= inicio && data <= fim
  })
}

function eventosCombinados(fontes: FonteCalendario[]): EventoNormalizado[] {
  return normalizarEventos(fontes.flatMap(fonte => fonte.eventos))
}

export function listarDiasDoIntervalo(
  fontes: FonteCalendario[],
  inicio: string,
  fim: string,
  opcoes: OpcoesDiasLetivos = {}
): DiaCalendarioLetivo[] {
  const inicioNorm = normalizarData(inicio)
  const fimNorm = normalizarData(fim)
  if (!inicioNorm || !fimNorm || inicioNorm > fimNorm) return []

  const datas = listarDatas(inicioNorm, fimNorm)
  if (datas.length === 0) return []

  const eventos = eventosAplicaveis(eventosCombinados(fontes), opcoes.etapaRefs)

  return datas
    .filter(data => dentroDeAlgumaFonte(fontes, data))
    .map(data => classificarEstruturado(eventos, data, opcoes.diasFuncionamento))
}

export function listarDiasLetivos(
  fontes: FonteCalendario[],
  opcoes: OpcoesDiasLetivos = {}
): string[] {
  const limites = fontesNormalizadas(fontes)
  if (!limites) return []

  return listarDiasDoIntervalo(fontes, limites.inicio, limites.fim, opcoes)
    .filter(dia => dia.isLetivo)
    .map(dia => dia.data)
}

export function listarDiasLetivosDoMes(
  fontes: FonteCalendario[],
  ano: number,
  mes: number,
  opcoes: OpcoesDiasLetivos = {}
): string[] {
  if (!Number.isInteger(ano) || !Number.isInteger(mes) || mes < 1 || mes > 12) return []

  const inicio = `${ano}-${String(mes).padStart(2, '0')}-01`
  const ultimoDia = new Date(Date.UTC(ano, mes, 0)).getUTCDate()
  const fim = `${ano}-${String(mes).padStart(2, '0')}-${String(ultimoDia).padStart(2, '0')}`

  return listarDiasDoIntervalo(fontes, inicio, fim, opcoes)
    .filter(dia => dia.isLetivo)
    .map(dia => dia.data)
}

export function contarDiasLetivosNoIntervalo(
  fontes: FonteCalendario[],
  inicio: string,
  fim: string,
  opcoes: OpcoesDiasLetivos = {}
): number {
  return listarDiasDoIntervalo(fontes, inicio, fim, opcoes).filter(dia => dia.isLetivo).length
}

export function getDiasLetivosPorMes(
  fontes: FonteCalendario[],
  opcoes: OpcoesDiasLetivos = {}
): Record<string, { dias: DiaCalendarioLetivo[]; totalLetivos: number }> {
  const limites = fontesNormalizadas(fontes)
  if (!limites) return {}

  const meses: Record<string, { dias: DiaCalendarioLetivo[]; totalLetivos: number }> = {}

  for (const dia of listarDiasDoIntervalo(fontes, limites.inicio, limites.fim, opcoes)) {
    const mesKey = dia.data.slice(0, 7)
    if (!meses[mesKey]) meses[mesKey] = { dias: [], totalLetivos: 0 }
    meses[mesKey].dias.push(dia)
    if (dia.isLetivo) meses[mesKey].totalLetivos++
  }

  return meses
}

export function getTotaisPeriodos(
  fontes: FonteCalendario[],
  periodos: { id: string; data_inicio: string; data_termino: string }[],
  opcoes: OpcoesDiasLetivos = {}
): { id: string; total: number }[] {
  return periodos.map(periodo => ({
    id: periodo.id,
    total: contarDiasLetivosNoIntervalo(
      fontes,
      periodo.data_inicio,
      periodo.data_termino,
      opcoes
    ),
  }))
}
