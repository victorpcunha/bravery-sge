export const TAMANHOS_CAMISA = [
  '2',
  '4',
  '6',
  '7',
  '10',
  '12',
  '14',
  'PP',
  'P',
  'M',
  'G',
  'GG',
  'EXG',
  '3G',
] as const

export const TAMANHOS_CALCA = [
  '2',
  '4',
  '6',
  '8',
  '10',
  '12',
  '14',
  '16',
  '34',
  '36',
  '38',
  '40',
  '42',
  '44',
  '46',
  '48',
] as const

export type TamanhoCamisa = (typeof TAMANHOS_CAMISA)[number]
export type TamanhoCalca = (typeof TAMANHOS_CALCA)[number]

export type GrupoTamanhoUniforme = 'camisa' | 'calca'

export const RECURSO_ENTREGA_UNIFORMES = 'gestao-academica.entrega-uniformes'
export const MODULO_AUDITORIA_UNIFORMES = 'Uniformes'
export const PROFISSIONAL_NAO_INFORMADO = 'Profissional não informado'

export const MENSAGENS_UNIFORME = {
  quantidadeInvalida: 'Informe uma quantidade inteira maior ou igual a zero.',
  aoMenosUmaPeca: 'Informe ao menos uma peça em Camisa ou Calça.',
  camisaObrigatoria: 'Selecione o tamanho de Camisa.',
  calcaObrigatoria: 'Selecione o tamanho de Calça.',
  camisaInvalida: 'Tamanho de Camisa inválido.',
  calcaInvalida: 'Tamanho de Calça inválido.',
} as const

export type AnoLetivoUniforme = {
  id: string
  descricao: string
  dataInicio: string | null
  dataTermino: string | null
  status: string | null
}

export type TurmaUniforme = {
  id: string
  nome: string
}

export type AlunoUniforme = {
  alunoId: string
  nomeCompleto: string
  cpf: string | null
  camisaTamanho: TamanhoCamisa | null
  calcaTamanho: TamanhoCalca | null
  camisaTotal: number
  calcaTotal: number
}

export type EntregaUniforme = {
  id: string
  schoolId: string
  anoLetivoId: string
  alunoId: string
  alunoNome: string
  camisaTamanho: TamanhoCamisa | null
  camisaQuantidade: number
  calcaTamanho: TamanhoCalca | null
  calcaQuantidade: number
  registradoPor: string | null
  registradoPorNome: string | null
  createdAt: string
}

export type EntradaEntregaUniforme = {
  camisaTamanho: string | null
  camisaQuantidade: number
  calcaTamanho: string | null
  calcaQuantidade: number
}

export type EntregaNormalizada = {
  camisaTamanho: TamanhoCamisa | null
  camisaQuantidade: number
  calcaTamanho: TamanhoCalca | null
  calcaQuantidade: number
}

export type ResultadoValidacaoUniforme =
  | { ok: true; entregaNormalizada: EntregaNormalizada }
  | { ok: false; erro: string }

export function tamanhoCamisaValido(valor: unknown): valor is TamanhoCamisa {
  return typeof valor === 'string' && (TAMANHOS_CAMISA as readonly string[]).includes(valor)
}

export function tamanhoCalcaValido(valor: unknown): valor is TamanhoCalca {
  return typeof valor === 'string' && (TAMANHOS_CALCA as readonly string[]).includes(valor)
}

function quantidadeValida(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isFinite(valor) && Number.isInteger(valor) && valor >= 0
}

function tamanhoNormalizado(valor: unknown): string | null {
  if (valor === null || valor === undefined) return null
  if (typeof valor !== 'string') return null
  const limpo = valor.trim()
  return limpo === '' ? null : limpo
}

export function normalizarEntregaUniforme(input: EntradaEntregaUniforme): EntregaNormalizada {
  const camisaTamanho = input.camisaQuantidade > 0 && tamanhoCamisaValido(input.camisaTamanho)
    ? input.camisaTamanho
    : null
  const calcaTamanho = input.calcaQuantidade > 0 && tamanhoCalcaValido(input.calcaTamanho)
    ? input.calcaTamanho
    : null

  return {
    camisaTamanho,
    camisaQuantidade: input.camisaQuantidade,
    calcaTamanho,
    calcaQuantidade: input.calcaQuantidade,
  }
}

export function validarEntregaUniforme(input: EntradaEntregaUniforme): ResultadoValidacaoUniforme {
  if (!quantidadeValida(input.camisaQuantidade) || !quantidadeValida(input.calcaQuantidade)) {
    return { ok: false, erro: MENSAGENS_UNIFORME.quantidadeInvalida }
  }

  if (input.camisaQuantidade === 0 && input.calcaQuantidade === 0) {
    return { ok: false, erro: MENSAGENS_UNIFORME.aoMenosUmaPeca }
  }

  const camisaTamanho = tamanhoNormalizado(input.camisaTamanho)
  const calcaTamanho = tamanhoNormalizado(input.calcaTamanho)

  if (input.camisaQuantidade > 0) {
    if (!camisaTamanho) return { ok: false, erro: MENSAGENS_UNIFORME.camisaObrigatoria }
    if (!tamanhoCamisaValido(camisaTamanho)) return { ok: false, erro: MENSAGENS_UNIFORME.camisaInvalida }
  } else if (camisaTamanho && !tamanhoCamisaValido(camisaTamanho)) {
    return { ok: false, erro: MENSAGENS_UNIFORME.camisaInvalida }
  }

  if (input.calcaQuantidade > 0) {
    if (!calcaTamanho) return { ok: false, erro: MENSAGENS_UNIFORME.calcaObrigatoria }
    if (!tamanhoCalcaValido(calcaTamanho)) return { ok: false, erro: MENSAGENS_UNIFORME.calcaInvalida }
  } else if (calcaTamanho && !tamanhoCalcaValido(calcaTamanho)) {
    return { ok: false, erro: MENSAGENS_UNIFORME.calcaInvalida }
  }

  return {
    ok: true,
    entregaNormalizada: {
      camisaTamanho: input.camisaQuantidade > 0 ? (camisaTamanho as TamanhoCamisa) : null,
      camisaQuantidade: input.camisaQuantidade,
      calcaTamanho: input.calcaQuantidade > 0 ? (calcaTamanho as TamanhoCalca) : null,
      calcaQuantidade: input.calcaQuantidade,
    },
  }
}

export function calcularTotaisUniformes(
  entregas: Pick<EntregaUniforme, 'camisaQuantidade' | 'calcaQuantidade'>[]
): { camisaTotal: number; calcaTotal: number } {
  return entregas.reduce(
    (acc, entrega) => ({
      camisaTotal: acc.camisaTotal + (Number(entrega.camisaQuantidade) || 0),
      calcaTotal: acc.calcaTotal + (Number(entrega.calcaQuantidade) || 0),
    }),
    { camisaTotal: 0, calcaTotal: 0 }
  )
}
