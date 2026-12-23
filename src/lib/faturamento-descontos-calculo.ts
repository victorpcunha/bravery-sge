// Helpers puros de desconto manual e cobrança antecipada consolidada (spec 057).
// Módulo neutro: sem 'use server' — apenas funções síncronas testáveis.

import { hojeISO } from './faturamento-calculo'
import type { ModoDesconto } from './faturamento-tipos'

const CENTAVOS = 100

function paraCentavos(valor: number): number {
  const n = Number(valor)
  if (!Number.isFinite(n)) return 0
  return Math.round(n * CENTAVOS)
}

function deCentavos(centavos: number): number {
  return Math.round(centavos) / CENTAVOS
}

export type ItemDistribuicaoDesconto = {
  id: string
  valorOriginal: number
  descontoValor: number
  valorFinal: number
  percentual: number | null
}

export type EntradaDistribuicaoDesconto = {
  itens: Array<{ id: string; valor: number }>
  modo: ModoDesconto
  valor: number
}

/**
 * Distribui um desconto (percentual ou valor fixo) proporcionalmente ao valor de cada
 * mensalidade, em centavos, com ajuste na última mensalidade para fechar o total exato.
 */
export function distribuirDesconto(input: EntradaDistribuicaoDesconto): ItemDistribuicaoDesconto[] {
  const itens = (input.itens || []).map((i) => ({
    id: String(i.id),
    originalCentavos: Math.max(0, paraCentavos(i.valor)),
  }))
  if (itens.length === 0) return []

  const totalOriginalCentavos = itens.reduce((s, i) => s + i.originalCentavos, 0)
  const informado = Number(input.valor)
  const valorInformadoValido = Number.isFinite(informado) && informado > 0 ? informado : 0
  if (totalOriginalCentavos <= 0 || valorInformadoValido <= 0) {
    return itens.map((i) => ({
      id: i.id,
      valorOriginal: deCentavos(i.originalCentavos),
      descontoValor: 0,
      valorFinal: deCentavos(i.originalCentavos),
      percentual: null,
    }))
  }

  let descontoTotalCentavos: number
  let percentualExibido: number | null = null
  if (input.modo === 'percentual') {
    const pct = Math.min(Math.max(valorInformadoValido, 0), 100)
    descontoTotalCentavos = Math.round((totalOriginalCentavos * pct) / 100)
    percentualExibido = pct
  } else {
    descontoTotalCentavos = Math.min(
      Math.max(paraCentavos(valorInformadoValido), 0),
      totalOriginalCentavos
    )
  }
  descontoTotalCentavos = Math.min(descontoTotalCentavos, totalOriginalCentavos)

  const shares = new Array<number>(itens.length).fill(0)
  let restante = descontoTotalCentavos
  let restanteOriginal = totalOriginalCentavos

  for (let i = 0; i < itens.length - 1; i++) {
    const item = itens[i]
    const share =
      restanteOriginal > 0
        ? Math.round((restante * item.originalCentavos) / restanteOriginal)
        : 0
    shares[i] = Math.min(Math.max(share, 0), item.originalCentavos, restante)
    restante -= shares[i]
    restanteOriginal -= item.originalCentavos
  }

  const ultimoIdx = itens.length - 1
  const ultimo = itens[ultimoIdx]
  let shareUltimo = Math.min(Math.max(restante, 0), ultimo.originalCentavos)
  let sobra = restante - shareUltimo

  // Se por arredondamento a última mensalidade não absorveu o restante, redistribui
  // o excedente nas anteriores (de trás para frente) respeitando o valor de cada uma.
  for (let i = ultimoIdx - 1; i >= 0 && sobra > 0; i--) {
    const capacidade = itens[i].originalCentavos - shares[i]
    const extra = Math.min(capacidade, sobra)
    shares[i] += extra
    sobra -= extra
  }
  shareUltimo = Math.min(ultimo.originalCentavos, shareUltimo + Math.max(sobra, 0))
  shares[ultimoIdx] = shareUltimo

  return itens.map((item, idx) => {
    const share = Math.min(shares[idx], item.originalCentavos)
    return {
      id: item.id,
      valorOriginal: deCentavos(item.originalCentavos),
      descontoValor: deCentavos(share),
      valorFinal: deCentavos(item.originalCentavos - share),
      percentual:
        input.modo === 'percentual'
          ? percentualExibido
          : item.originalCentavos > 0
            ? Math.round((share / item.originalCentavos) * 10000) / 100
            : null,
    }
  })
}

/** Valida os parâmetros do desconto antes de calcular. Retorna mensagem de erro ou null. */
export function validarEntradaDesconto(input: {
  itens: Array<{ valor: number }>
  modo: ModoDesconto
  valor: number
}): string | null {
  if (!input.itens || input.itens.length === 0) {
    return 'Selecione ao menos uma mensalidade'
  }
  const total = input.itens.reduce((s, i) => s + Math.max(0, paraCentavos(i.valor)), 0)
  if (total <= 0) return 'As mensalidades selecionadas não possuem valor para desconto'
  const valor = Number(input.valor)
  if (!Number.isFinite(valor) || valor <= 0) {
    return input.modo === 'percentual'
      ? 'Informe um percentual maior que zero'
      : 'Informe um valor de desconto maior que zero'
  }
  if (input.modo === 'percentual' && valor > 100) {
    return 'O percentual de desconto não pode ultrapassar 100%'
  }
  if (input.modo === 'valor' && paraCentavos(valor) > total) {
    return 'Desconto maior que o total selecionado'
  }
  return null
}

export function somarTotaisDesconto(itens: ItemDistribuicaoDesconto[]): {
  totalOriginal: number
  descontoTotal: number
  totalFinal: number
} {
  let original = 0
  let desconto = 0
  for (const item of itens) {
    original += paraCentavos(item.valorOriginal)
    desconto += paraCentavos(item.descontoValor)
  }
  return {
    totalOriginal: deCentavos(original),
    descontoTotal: deCentavos(desconto),
    totalFinal: deCentavos(original - desconto),
  }
}

/**
 * Vencimento sugerido para cobrança consolidada: maior data entre o 1º vencimento
 * do bloco e a data atual (o provedor não aceita vencimento retroativo).
 */
export function sugerirVencimentoConsolidada(
  vencimentos: string[],
  hoje: string = hojeISO()
): string {
  const datas = (vencimentos || [])
    .map((v) => String(v || '').slice(0, 10))
    .filter((v) => /^\d{4}-\d{2}-\d{2}$/.test(v))
    .sort()
  const primeiro = datas[0] || hoje
  const ref = String(hoje).slice(0, 10)
  return primeiro >= ref ? primeiro : ref
}

function competenciaMMAAAA(competencia: string): string {
  const iso = `${String(competencia || '').slice(0, 7)}-01`
  const [ano, mes] = iso.split('-')
  return ano && mes ? `${mes}/${ano}` : String(competencia || '')
}

/**
 * Descrição da cobrança consolidada no provedor:
 * "Mensalidades MM/AAAA a MM/AAAA - Escola - Aluno" + sufixo de desconto quando aplicável.
 */
export function descreverCobrancaConsolidada(input: {
  competenciaInicial: string
  competenciaFinal: string
  escola: string
  aluno: string
  comDesconto?: boolean
}): string {
  const ini = competenciaMMAAAA(input.competenciaInicial)
  const fim = competenciaMMAAAA(input.competenciaFinal)
  const base = `Mensalidades ${ini} a ${fim} - ${input.escola || 'Escola'} - ${input.aluno || 'Aluno'}`
  const texto = input.comDesconto
    ? `${base} (pagamento antecipado com desconto)`
    : base
  return texto.slice(0, 500)
}
