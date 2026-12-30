export type DiaSemanaChave =
  | 'domingo'
  | 'segunda'
  | 'terca'
  | 'quarta'
  | 'quinta'
  | 'sexta'
  | 'sabado'

export type HorarioDia = { inicio: string; fim: string }

export type HorariosPorDia = Partial<Record<DiaSemanaChave, HorarioDia | null>>

export type CampoHorarioTurma =
  | 'horario_domingo'
  | 'horario_segunda'
  | 'horario_terca'
  | 'horario_quarta'
  | 'horario_quinta'
  | 'horario_sexta'
  | 'horario_sabado'

export type CamposHorarioTurma = Record<CampoHorarioTurma, string | null>

export type ErroConfiguracaoHorario = {
  campo: string
  dia?: DiaSemanaChave
  subcampo?: 'inicio' | 'fim' | 'intervalo'
  mensagem: string
}

export type ErroHorarioCenso = {
  dia: DiaSemanaChave | null
  campo: CampoHorarioTurma
  numeroCampo: number
  regra: string
  mensagem: string
  valor: string
}

export type TurmaHorarioResumo = {
  tipo_mediacao?: unknown
  dias_mesmo_horario?: unknown
  dias_funcionamento?: unknown
  turnos?: unknown
} & Partial<Record<CampoHorarioTurma, unknown>>

export type EntradaConfiguracaoHorarios = {
  diasMesmoHorario: boolean
  diasFuncionamento: string[]
  turnos: unknown
  horariosPorDia?: HorariosPorDia
}

export type ResumoHorarios = {
  duracaoDiaMinutos: number | null
  cargaSemanalMinutos: number | null
  pendente: boolean
  duracaoDia: string | null
  cargaSemanal: string | null
  diasComErro: DiaSemanaChave[]
}

export type ConfiguracaoHorariosResolvida = {
  mesmoHorario: boolean
  diasSelecionados: string[]
  horariosPorDia: HorariosPorDia
  turno: { inicio: string; fim: string }
  campos: CamposHorarioTurma
}

type DiaHorarioInfo = {
  chave: DiaSemanaChave
  rotulo: string
  rotuloCurto: string
  campo: CampoHorarioTurma
  numeroCampo: number
}

export const DIAS_HORARIO: readonly DiaHorarioInfo[] = [
  { chave: 'domingo', rotulo: 'Domingo', rotuloCurto: 'Domingo', campo: 'horario_domingo', numeroCampo: 7 },
  { chave: 'segunda', rotulo: 'Segunda-feira', rotuloCurto: 'Segunda', campo: 'horario_segunda', numeroCampo: 8 },
  { chave: 'terca', rotulo: 'Terça-feira', rotuloCurto: 'Terça', campo: 'horario_terca', numeroCampo: 9 },
  { chave: 'quarta', rotulo: 'Quarta-feira', rotuloCurto: 'Quarta', campo: 'horario_quarta', numeroCampo: 10 },
  { chave: 'quinta', rotulo: 'Quinta-feira', rotuloCurto: 'Quinta', campo: 'horario_quinta', numeroCampo: 11 },
  { chave: 'sexta', rotulo: 'Sexta-feira', rotuloCurto: 'Sexta', campo: 'horario_sexta', numeroCampo: 12 },
  { chave: 'sabado', rotulo: 'Sábado', rotuloCurto: 'Sábado', campo: 'horario_sabado', numeroCampo: 13 },
]

export const CAMPOS_HORARIO_TURMA: readonly CampoHorarioTurma[] = DIAS_HORARIO.map(d => d.campo)

export const REGEX_INTERVALO_HORARIO = /^([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-3]):([0-5]\d)$/

export const MENSAGENS_HORARIO = {
  semDia: 'Selecione ao menos um dia de funcionamento',
  semTurno: 'Selecione o turno da turma',
  horarioTurnoObrigatorio: 'Informe o horário inicial e final do turno',
  horarioDiaObrigatorio: (dia: string) => `Informe o horário inicial e final de ${dia}`,
  formatoInvalido: 'Use um horário válido no formato HH:MM (00:00 a 23:59)',
  minutosMultiplos5: 'Os minutos devem ser múltiplos de 5 (00, 05, ..., 55)',
  ordemInvalida: 'O horário inicial deve ser anterior ao horário final',
} as const

export const MENSAGENS_CENSO_HORARIO = {
  obrigatorioPresencial:
    'Pelo menos um dos campos de 7 a 13 (Dias da semana e horários de funcionamento) deve ser preenchido quando o Tipo de mediação didático-pedagógica for Presencial. Configure os Dias e Horários de Funcionamento da turma.',
  formato: (dia: string) =>
    `Horário de ${dia}: deve estar no formato hh:mm-hh:mm (ex.: 07:00-11:30).`,
  horaInvalida: (dia: string, valor: string) =>
    `Horário de ${dia}: horas devem estar no padrão de 24 horas [00 a 23] de dois dígitos. Valor: ${valor}`,
  minutosInvalidos: (dia: string, valor: string) =>
    `Horário de ${dia}: os minutos devem ser múltiplos de 5 [00 a 55] de dois dígitos. Valor: ${valor}`,
  ordem: (dia: string, inicio: string, fim: string) =>
    `Horário de ${dia}: a hora de início (${inicio}) deve ser anterior à hora de término (${fim}).`,
} as const

function texto(valor: unknown): string {
  return typeof valor === 'string' ? valor.trim() : ''
}

export function normalizarDiaHorario(dia: unknown): DiaSemanaChave | null {
  if (typeof dia !== 'string') return null
  const normalizado = dia
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s*-\s*feira$/, '')
    .trim()
  const encontrado = DIAS_HORARIO.find(d => d.chave === normalizado)
  return encontrado?.chave ?? null
}

export function diaHorarioInfo(dia: DiaSemanaChave): DiaHorarioInfo {
  return DIAS_HORARIO.find(d => d.chave === dia)!
}

export function validarHorarioHora(valor: string): string | null {
  const v = typeof valor === 'string' ? valor.trim() : ''
  if (!/^\d{2}:\d{2}$/.test(v)) return MENSAGENS_HORARIO.formatoInvalido
  const [h, m] = v.split(':').map(Number)
  if (h < 0 || h > 23) return MENSAGENS_HORARIO.formatoInvalido
  if (m < 0 || m > 55 || m % 5 !== 0) return MENSAGENS_HORARIO.minutosMultiplos5
  return null
}

export function validarIntervaloHorario(
  inicio: string,
  fim: string,
  opcoes?: {
    campo?: string
    dia?: DiaSemanaChave
    mensagemObrigatorio?: string
  },
): ErroConfiguracaoHorario | null {
  const campo = opcoes?.campo ?? 'horario'
  const dia = opcoes?.dia
  const msgObrigatoria = opcoes?.mensagemObrigatorio ?? MENSAGENS_HORARIO.horarioTurnoObrigatorio
  const i = typeof inicio === 'string' ? inicio.trim() : ''
  const f = typeof fim === 'string' ? fim.trim() : ''

  if (!i && !f) {
    return { campo, dia, subcampo: 'intervalo', mensagem: msgObrigatoria }
  }
  if (!i) {
    return { campo, dia, subcampo: 'inicio', mensagem: msgObrigatoria }
  }
  if (!f) {
    return { campo, dia, subcampo: 'fim', mensagem: msgObrigatoria }
  }

  if (!/^\d{2}:\d{2}$/.test(i)) {
    return { campo, dia, subcampo: 'inicio', mensagem: MENSAGENS_HORARIO.formatoInvalido }
  }
  const [hi, mi] = i.split(':').map(Number)
  if (hi < 0 || hi > 23) {
    return { campo, dia, subcampo: 'inicio', mensagem: MENSAGENS_HORARIO.formatoInvalido }
  }
  if (mi < 0 || mi > 55 || mi % 5 !== 0) {
    return { campo, dia, subcampo: 'inicio', mensagem: MENSAGENS_HORARIO.minutosMultiplos5 }
  }

  if (!/^\d{2}:\d{2}$/.test(f)) {
    return { campo, dia, subcampo: 'fim', mensagem: MENSAGENS_HORARIO.formatoInvalido }
  }
  const [hf, mf] = f.split(':').map(Number)
  if (hf < 0 || hf > 23) {
    return { campo, dia, subcampo: 'fim', mensagem: MENSAGENS_HORARIO.formatoInvalido }
  }
  if (mf < 0 || mf > 55 || mf % 5 !== 0) {
    return { campo, dia, subcampo: 'fim', mensagem: MENSAGENS_HORARIO.minutosMultiplos5 }
  }

  if (i >= f) {
    return { campo, dia, subcampo: 'intervalo', mensagem: MENSAGENS_HORARIO.ordemInvalida }
  }

  return null
}

export function validarIntervaloTexto(valor: string): string | null {
  const v = typeof valor === 'string' ? valor.trim() : ''
  if (!/^\d{2}:\d{2}-\d{2}:\d{2}$/.test(v)) return MENSAGENS_HORARIO.formatoInvalido
  const [inicio, fim] = v.split('-')
  const erro = validarIntervaloHorario(inicio, fim)
  return erro?.mensagem ?? null
}

export function montarIntervalo(inicio: string, fim: string): string {
  return `${inicio.trim()}-${fim.trim()}`
}

export function separarIntervalo(valor: unknown): HorarioDia | null {
  if (typeof valor !== 'string') return null
  const v = valor.trim()
  if (!/^\d{2}:\d{2}-\d{2}:\d{2}$/.test(v)) return null
  const [inicio, fim] = v.split('-')
  return { inicio, fim }
}

export function turnoPrincipal(
  turnos: unknown,
): { turno: string; horario_inicial: string; horario_final: string } | null {
  if (!Array.isArray(turnos) || turnos.length === 0) return null
  const primeiro = turnos[0]
  if (typeof primeiro === 'string') {
    return { turno: primeiro, horario_inicial: '', horario_final: '' }
  }
  if (primeiro && typeof primeiro === 'object') {
    const obj = primeiro as Record<string, unknown>
    return {
      turno: texto(obj.turno),
      horario_inicial: texto(obj.horario_inicial),
      horario_final: texto(obj.horario_final),
    }
  }
  return null
}

export function calcularDuracaoMinutos(inicio: string, fim: string): number | null {
  if (validarIntervaloHorario(inicio, fim)) return null
  const [hi, mi] = inicio.trim().split(':').map(Number)
  const [hf, mf] = fim.trim().split(':').map(Number)
  return (hf * 60 + mf) - (hi * 60 + mi)
}

export function formatarMinutosHHMM(minutos: number): string {
  const total = Number.isFinite(minutos) ? Math.max(0, Math.round(minutos)) : 0
  const horas = Math.floor(total / 60)
  const mins = total % 60
  return `${String(horas).padStart(2, '0')}:${String(mins).padStart(2, '0')}`
}

function diasSelecionadosNormalizados(diasFuncionamento: unknown): DiaSemanaChave[] {
  if (!Array.isArray(diasFuncionamento)) return []
  const vistos = new Set<DiaSemanaChave>()
  for (const dia of diasFuncionamento) {
    const chave = normalizarDiaHorario(dia)
    if (chave) vistos.add(chave)
  }
  return DIAS_HORARIO.map(d => d.chave).filter(chave => vistos.has(chave))
}

export function validarConfiguracaoHorarios(
  entrada: EntradaConfiguracaoHorarios,
): ErroConfiguracaoHorario[] {
  const erros: ErroConfiguracaoHorario[] = []
  const turno = turnoPrincipal(entrada.turnos)
  const dias = diasSelecionadosNormalizados(entrada.diasFuncionamento)

  if (!turno || !turno.turno) {
    erros.push({ campo: 'turno', mensagem: MENSAGENS_HORARIO.semTurno })
  }

  if (dias.length === 0) {
    erros.push({ campo: 'dias_funcionamento', mensagem: MENSAGENS_HORARIO.semDia })
  }

  if (turno && turno.turno) {
    const erroTurno = validarIntervaloHorario(turno.horario_inicial, turno.horario_final, {
      campo: 'turno',
      mensagemObrigatorio: MENSAGENS_HORARIO.horarioTurnoObrigatorio,
    })
    if (erroTurno) erros.push(erroTurno)
  }

  if (!entrada.diasMesmoHorario) {
    for (const chave of dias) {
      const info = diaHorarioInfo(chave)
      const campo = info.campo
      const horario = entrada.horariosPorDia?.[chave]
      const inicio = typeof horario?.inicio === 'string' ? horario.inicio.trim() : ''
      const fim = typeof horario?.fim === 'string' ? horario.fim.trim() : ''

      if (!inicio || !fim) {
        erros.push({
          campo,
          dia: chave,
          subcampo: !inicio ? 'inicio' : 'fim',
          mensagem: MENSAGENS_HORARIO.horarioDiaObrigatorio(info.rotulo),
        })
        continue
      }

      const erroDia = validarIntervaloHorario(inicio, fim, {
        campo,
        dia: chave,
        mensagemObrigatorio: MENSAGENS_HORARIO.horarioDiaObrigatorio(info.rotulo),
      })
      if (erroDia) erros.push(erroDia)
    }
  }

  return erros
}

function camposVazios(): CamposHorarioTurma {
  return {
    horario_domingo: null,
    horario_segunda: null,
    horario_terca: null,
    horario_quarta: null,
    horario_quinta: null,
    horario_sexta: null,
    horario_sabado: null,
  }
}

export function montarCamposHorarioTurma(
  entrada: EntradaConfiguracaoHorarios,
):
  | { ok: true; campos: CamposHorarioTurma }
  | { ok: false; erros: ErroConfiguracaoHorario[] } {
  const erros = validarConfiguracaoHorarios(entrada)
  if (erros.length > 0) return { ok: false, erros }

  const campos = camposVazios()
  const dias = diasSelecionadosNormalizados(entrada.diasFuncionamento)
  const turno = turnoPrincipal(entrada.turnos)

  if (entrada.diasMesmoHorario) {
    const intervalo = montarIntervalo(turno!.horario_inicial, turno!.horario_final)
    for (const chave of dias) {
      campos[diaHorarioInfo(chave).campo] = intervalo
    }
  } else {
    for (const chave of dias) {
      const info = diaHorarioInfo(chave)
      const horario = entrada.horariosPorDia![chave]!
      campos[info.campo] = montarIntervalo(horario.inicio, horario.fim)
    }
  }

  return { ok: true, campos }
}

export function resolverConfiguracaoHorarios(turma: TurmaHorarioResumo): ConfiguracaoHorariosResolvida {
  const mesmoHorarioRaw = turma.dias_mesmo_horario
  const mesmoHorario = !(mesmoHorarioRaw === false || mesmoHorarioRaw === 'false')
  const dias = diasSelecionadosNormalizados(turma.dias_funcionamento)

  const diasSelecionados = dias.map(chave => diaHorarioInfo(chave).rotulo)
  const horariosPorDia: HorariosPorDia = {}
  for (const info of DIAS_HORARIO) {
    const horario = separarIntervalo(turma[info.campo])
    if (horario) horariosPorDia[info.chave] = horario
  }

  const turno = turnoPrincipal(turma.turnos)
  const campos = camposVazios()
  for (const info of DIAS_HORARIO) {
    const valor = texto(turma[info.campo])
    campos[info.campo] = valor === '' ? null : valor
  }

  return {
    mesmoHorario,
    diasSelecionados,
    horariosPorDia,
    turno: {
      inicio: turno?.horario_inicial ?? '',
      fim: turno?.horario_final ?? '',
    },
    campos,
  }
}

export function resolverResumoHorarios(entrada: {
  mesmoHorario: boolean
  diasSelecionados: string[]
  turno: { inicio: string; fim: string } | null
  horariosPorDia?: HorariosPorDia
}): ResumoHorarios {
  const dias = diasSelecionadosNormalizados(entrada.diasSelecionados)

  if (dias.length === 0) {
    return {
      duracaoDiaMinutos: null,
      cargaSemanalMinutos: null,
      pendente: true,
      duracaoDia: null,
      cargaSemanal: null,
      diasComErro: [],
    }
  }

  if (entrada.mesmoHorario) {
    const inicio = entrada.turno?.inicio ?? ''
    const fim = entrada.turno?.fim ?? ''
    const duracao = calcularDuracaoMinutos(inicio, fim)
    if (duracao === null) {
      return {
        duracaoDiaMinutos: null,
        cargaSemanalMinutos: null,
        pendente: true,
        duracaoDia: null,
        cargaSemanal: null,
        diasComErro: [],
      }
    }
    const carga = duracao * dias.length
    return {
      duracaoDiaMinutos: duracao,
      cargaSemanalMinutos: carga,
      pendente: false,
      duracaoDia: formatarMinutosHHMM(duracao),
      cargaSemanal: formatarMinutosHHMM(carga),
      diasComErro: [],
    }
  }

  const diasComErro: DiaSemanaChave[] = []
  let total = 0
  for (const chave of dias) {
    const horario = entrada.horariosPorDia?.[chave]
    const inicio = typeof horario?.inicio === 'string' ? horario.inicio : ''
    const fim = typeof horario?.fim === 'string' ? horario.fim : ''
    const duracao = calcularDuracaoMinutos(inicio, fim)
    if (duracao === null) {
      diasComErro.push(chave)
    } else {
      total += duracao
    }
  }

  if (diasComErro.length > 0) {
    return {
      duracaoDiaMinutos: null,
      cargaSemanalMinutos: null,
      pendente: true,
      duracaoDia: null,
      cargaSemanal: null,
      diasComErro,
    }
  }

  return {
    duracaoDiaMinutos: null,
    cargaSemanalMinutos: total,
    pendente: false,
    duracaoDia: null,
    cargaSemanal: formatarMinutosHHMM(total),
    diasComErro: [],
  }
}

export function ehMediacaoPresencial(tipoMediacao: unknown): boolean {
  const valor = texto(tipoMediacao)
  if (valor === '1') return true
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase() === 'presencial'
}

export function horariosParaCenso(turma: TurmaHorarioResumo): (string | null)[] {
  if (!ehMediacaoPresencial(turma.tipo_mediacao)) {
    return DIAS_HORARIO.map(() => null)
  }
  return DIAS_HORARIO.map(info => {
    const valor = texto(turma[info.campo])
    return valor === '' ? null : valor
  })
}

export function validarHorariosCenso(turma: TurmaHorarioResumo): ErroHorarioCenso[] {
  if (!ehMediacaoPresencial(turma.tipo_mediacao)) return []

  const valores = horariosParaCenso(turma)
  const preenchidos = valores
    .map((valor, index) => ({ valor, info: DIAS_HORARIO[index] }))
    .filter((item): item is { valor: string; info: DiaHorarioInfo } => !!item.valor)

  if (preenchidos.length === 0) {
    return [
      {
        dia: null,
        campo: 'horario_domingo',
        numeroCampo: 7,
        regra: 'Horários da turma',
        mensagem: MENSAGENS_CENSO_HORARIO.obrigatorioPresencial,
        valor: '',
      },
    ]
  }

  const erros: ErroHorarioCenso[] = []
  for (const { valor, info } of preenchidos) {
    if (!/^\d{2}:\d{2}-\d{2}:\d{2}$/.test(valor)) {
      erros.push({
        dia: info.chave,
        campo: info.campo,
        numeroCampo: info.numeroCampo,
        regra: 'Formato de horário',
        mensagem: MENSAGENS_CENSO_HORARIO.formato(info.rotulo),
        valor,
      })
      continue
    }

    const [inicio, fim] = valor.split('-')
    const [hi, mi] = inicio.split(':').map(Number)
    const [hf, mf] = fim.split(':').map(Number)

    if (hi < 0 || hi > 23 || hf < 0 || hf > 23) {
      erros.push({
        dia: info.chave,
        campo: info.campo,
        numeroCampo: info.numeroCampo,
        regra: 'Hora inválida',
        mensagem: MENSAGENS_CENSO_HORARIO.horaInvalida(info.rotulo, valor),
        valor,
      })
      continue
    }

    if (mi < 0 || mi > 55 || mf < 0 || mf > 55 || mi % 5 !== 0 || mf % 5 !== 0) {
      erros.push({
        dia: info.chave,
        campo: info.campo,
        numeroCampo: info.numeroCampo,
        regra: 'Minutos do horário',
        mensagem: MENSAGENS_CENSO_HORARIO.minutosInvalidos(info.rotulo, valor),
        valor,
      })
      continue
    }

    const inicioMin = hi * 60 + mi
    const fimMin = hf * 60 + mf
    if (inicioMin >= fimMin) {
      erros.push({
        dia: info.chave,
        campo: info.campo,
        numeroCampo: info.numeroCampo,
        regra: 'Ordem do horário',
        mensagem: MENSAGENS_CENSO_HORARIO.ordem(info.rotulo, inicio, fim),
        valor,
      })
    }
  }

  return erros
}
