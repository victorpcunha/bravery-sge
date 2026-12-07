export type OrigemFaixa = 'calendario' | 'ano_letivo' | 'sem_limite'

export type FaixaDatas = { inicio: string; fim: string }

export type CalendarioFaixa = {
  id?: string
  data_inicio: string | null
  data_termino: string | null
  etapas?: string[] | null
}

export type AnoLetivoFaixa = {
  data_inicio: string | null
  data_termino: string | null
} | null

export type EventoFaixa = {
  tipo?: string
  data_inicio: string | null
  data_termino: string | null
  etapas?: string[] | null
}

export type ResolucaoFaixa = {
  faixa: FaixaDatas | null
  origem: OrigemFaixa
}

export function normalizarData(value: string | null | undefined): string | null {
  if (!value) return null
  const data = String(value).slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(data) ? data : null
}

export function normalizarHorario(value: string | null | undefined): string | null {
  if (!value) return null
  const horario = String(value).slice(0, 5)
  return /^\d{2}:\d{2}$/.test(horario) ? horario : null
}

const ROTULOS_DIA_SEMANA = [
  'domingo',
  'segunda',
  'terca',
  'quarta',
  'quinta',
  'sexta',
  'sabado',
]

export function normalizarRotuloDia(dia: string): string {
  return dia
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s*-\s*feira$/, '')
    .trim()
}

export function indiceDiaSemana(dia: string): number | null {
  const indice = ROTULOS_DIA_SEMANA.indexOf(normalizarRotuloDia(dia))
  return indice === -1 ? null : indice
}

export function temDiaSemana(dias: string[], indice: number): boolean {
  return dias.some(dia => indiceDiaSemana(dia) === indice)
}

export function chaveHorario(diaSemana: number, horarioInicial: string, horarioFinal: string): string {
  return `${diaSemana}|${horarioInicial.slice(0, 5)}|${horarioFinal.slice(0, 5)}`
}

function dataUTC(value: string): Date | null {
  const data = normalizarData(value)
  if (!data) return null
  const [ano, mes, dia] = data.split('-').map(Number)
  const date = new Date(Date.UTC(ano, mes - 1, dia))
  if (
    date.getUTCFullYear() !== ano ||
    date.getUTCMonth() !== mes - 1 ||
    date.getUTCDate() !== dia
  ) {
    return null
  }
  return date
}

export function listarDatas(inicio: string, fim: string): string[] {
  const start = dataUTC(inicio)
  const end = dataUTC(fim)
  if (!start || !end || start > end) return []

  const datas: string[] = []
  const cursor = new Date(start.getTime())
  while (cursor <= end) {
    const ano = cursor.getUTCFullYear()
    const mes = String(cursor.getUTCMonth() + 1).padStart(2, '0')
    const dia = String(cursor.getUTCDate()).padStart(2, '0')
    datas.push(`${ano}-${mes}-${dia}`)
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }
  return datas
}

export function ehSabado(value: string): boolean {
  return dataUTC(value)?.getUTCDay() === 6
}

export function formatarDataBR(value: string | null | undefined): string {
  const data = normalizarData(value)
  if (!data) return ''
  const [ano, mes, dia] = data.split('-')
  return `${dia}/${mes}/${ano}`
}

export function eventoAplicavel(evento: EventoFaixa, etapaRefs: Set<string>): boolean {
  const etapas = Array.isArray(evento.etapas) ? evento.etapas : []
  if (etapas.length === 0) return true
  return etapas.some(etapa => etapaRefs.has(String(etapa)))
}

export function resolverFaixaAplicavel(
  calendarios: CalendarioFaixa[],
  anoLetivo: AnoLetivoFaixa,
  etapaRefs: Set<string>
): ResolucaoFaixa {
  const aplicaveis = calendarios.filter(calendario => eventoAplicavel(calendario, etapaRefs))
  const inicios = aplicaveis.map(calendario => normalizarData(calendario.data_inicio)).filter(Boolean) as string[]
  const fins = aplicaveis.map(calendario => normalizarData(calendario.data_termino)).filter(Boolean) as string[]

  if (inicios.length > 0 && fins.length > 0) {
    return {
      faixa: { inicio: inicios.sort()[0], fim: fins.sort().at(-1)! },
      origem: 'calendario',
    }
  }

  const anoInicio = normalizarData(anoLetivo?.data_inicio)
  const anoFim = normalizarData(anoLetivo?.data_termino)
  if (anoInicio && anoFim) {
    return { faixa: { inicio: anoInicio, fim: anoFim }, origem: 'ano_letivo' }
  }

  return { faixa: null, origem: 'sem_limite' }
}

export function listarSabadosLetivos(
  eventos: EventoFaixa[],
  etapaRefs: Set<string>,
  faixa: FaixaDatas | null
): string[] {
  const sabados = new Set<string>()

  for (const evento of eventos) {
    if (evento.tipo && evento.tipo !== 'dia_letivo') continue
    if (!eventoAplicavel(evento, etapaRefs)) continue
    const inicio = normalizarData(evento.data_inicio)
    const fim = normalizarData(evento.data_termino)
    if (!inicio || !fim) continue

    for (const data of listarDatas(inicio, fim)) {
      if (!ehSabado(data)) continue
      if (faixa && (data < faixa.inicio || data > faixa.fim)) continue
      sabados.add(data)
    }
  }

  return [...sabados].sort()
}

export function mensagemFaixaPermitida(resolucao: ResolucaoFaixa): string | null {
  if (!resolucao.faixa) return null

  const intervalo = `${formatarDataBR(resolucao.faixa.inicio)} e ${formatarDataBR(resolucao.faixa.fim)}`
  if (resolucao.origem === 'calendario') {
    return `Selecione uma data entre ${intervalo}, conforme o calendário da etapa.`
  }
  return `Selecione uma data entre ${intervalo}, conforme o ano letivo (não há calendário específico para a etapa).`
}

export function validarFaixaQuadro(
  dataInicial: string | null | undefined,
  dataFinal: string | null | undefined,
  resolucao: ResolucaoFaixa
): string | null {
  const inicio = normalizarData(dataInicial)
  const fim = normalizarData(dataFinal)

  if (!inicio || !fim) {
    return 'Informe a Data Inicial e a Data Final do quadro.'
  }

  if (fim < inicio) {
    return 'A Data Final não pode ser anterior à Data Inicial.'
  }

  if (!resolucao.faixa) return null

  if (inicio < resolucao.faixa.inicio || fim > resolucao.faixa.fim) {
    return mensagemFaixaPermitida(resolucao)
  }

  return null
}

export function quadroForaDoCalendario(
  dataInicial: string | null | undefined,
  dataFinal: string | null | undefined,
  resolucao: ResolucaoFaixa
): boolean {
  const inicio = normalizarData(dataInicial)
  const fim = normalizarData(dataFinal)

  if (!inicio || !fim) return true
  if (fim < inicio) return true
  if (!resolucao.faixa) return false
  return inicio < resolucao.faixa.inicio || fim > resolucao.faixa.fim
}
