import { formatarCpf, formatarData, nomeTitulo, parseDataLocal } from '@/lib/documentos-pdf'
import { nomesTurnos } from '@/lib/matriculas-regras'
import { DIAS_HORARIO, normalizarDiaHorario } from '@/lib/turma-horarios'
import { labelSituacaoMatricula } from '@/lib/situacoes-matricula'
import {
  OPERADOR_LABEL,
  type CampoPublico,
  type FiltroRelatorio,
  type FormatoCampo,
  type OpcaoFiltro,
} from './tipos'

export const PLACEHOLDER_VAZIO = '—'

export const SEXO_LABEL: Record<string, string> = {
  '1': 'Masculino',
  '2': 'Feminino',
}

export const COR_RACA_LABEL: Record<string, string> = {
  '0': 'Não declarada',
  '1': 'Branca',
  '2': 'Preta',
  '3': 'Parda',
  '4': 'Amarela',
  '5': 'Indígena',
}

export const REGIME_CONTRATACAO_LABEL: Record<string, string> = {
  '1': 'Concursado',
  '2': 'Contrato temporário',
  '3': 'Terceirizado',
  '4': 'CLT',
}

export const SITUACAO_VINCULO_LABEL: Record<string, string> = {
  '1': 'Ativo',
  '2': 'Afastado',
  '3': 'Encerrado',
}

export const SITUACAO_MENSALIDADE_LABEL: Record<string, string> = {
  pendente: 'Pendente',
  pago: 'Pago',
  cancelado: 'Cancelado',
  isento: 'Isento',
}

export const SITUACAO_PLANO_LABEL: Record<string, string> = {
  ativo: 'Ativo',
  encerrado: 'Encerrado',
}

export const TIPO_OCORRENCIA_LABEL: Record<string, string> = {
  positiva: 'Positiva',
  negativa: 'Negativa',
}

export const TIPO_VINCULO_LABEL: Record<string, string> = {
  '1': 'Pai',
  '2': 'Mãe',
  '3': 'Responsável Legal',
  '4': 'Tutor',
  '5': 'Outro',
}

export const TURMA_SITUACAO_LABEL: Record<string, string> = {
  ativa: 'Ativa',
  fechada: 'Fechada',
}

export const FORMA_INGRESSO_LABEL: Record<string, string> = {
  Normal: 'Normal',
  'Lista de espera': 'Lista de espera',
  'Mandado Judicial': 'Mandado Judicial',
  Reclassificação: 'Reclassificação',
  'Transferido de outra rede de ensino': 'Transferido de outra rede de ensino',
}

function normalizarItens(valor: unknown): unknown[] {
  if (Array.isArray(valor)) return valor
  if (typeof valor === 'string') {
    try {
      const parsed = JSON.parse(valor)
      if (Array.isArray(parsed)) return parsed
    } catch {
      // não é JSON: trata como item único
    }
    return valor.trim() ? [valor] : []
  }
  return []
}

function normalizarLista(valor: unknown): string[] {
  return normalizarItens(valor)
    .map(v => String(v))
    .filter(Boolean)
}

function formatarDiasFuncionamento(valor: unknown): string {
  const itens = normalizarItens(valor)
  const reconhecidos = new Set<string>()
  const naoReconhecidos: string[] = []

  for (const item of itens) {
    const texto = typeof item === 'string' ? item.trim() : String(item ?? '').trim()
    if (!texto) continue
    const chave = normalizarDiaHorario(texto)
    if (chave) {
      reconhecidos.add(chave)
    } else if (!naoReconhecidos.includes(texto)) {
      naoReconhecidos.push(texto)
    }
  }

  const ordenados = DIAS_HORARIO.filter(dia => reconhecidos.has(dia.chave)).map(dia => dia.rotulo)
  const todos = [...ordenados, ...naoReconhecidos]
  return todos.length > 0 ? todos.join(', ') : PLACEHOLDER_VAZIO
}

function formatarDataHora(valor: string): string {
  const d = parseDataLocal(valor)
  if (Number.isNaN(d.getTime())) return PLACEHOLDER_VAZIO
  const data = formatarData(valor)
  const horas = d.getHours()
  const minutos = d.getMinutes()
  if (horas === 0 && minutos === 0) return data
  return `${data} ${String(horas).padStart(2, '0')}:${String(minutos).padStart(2, '0')}`
}

function capitalizarLista(lista: string[]): string {
  return lista
    .map(item => (item ? item.charAt(0).toUpperCase() + item.slice(1) : item))
    .join(', ')
}

export function formatarValorCampo(
  valor: unknown,
  formato: FormatoCampo | undefined,
  opcoes?: OpcaoFiltro[]
): string {
  if (valor === null || valor === undefined) return PLACEHOLDER_VAZIO

  if (formato === 'turnos') {
    const turnos = nomesTurnos(normalizarItens(valor))
    return turnos.length > 0 ? capitalizarLista(turnos) : PLACEHOLDER_VAZIO
  }
  if (formato === 'dias_funcionamento') {
    return formatarDiasFuncionamento(valor)
  }
  if (formato === 'lista') {
    const lista = normalizarLista(valor)
    return lista.length > 0 ? capitalizarLista(lista) : PLACEHOLDER_VAZIO
  }

  if (typeof valor === 'boolean') {
    if (formato === 'sim_nao' || !formato) return valor ? 'Sim' : 'Não'
    return valor ? 'Sim' : 'Não'
  }

  const texto = String(valor).trim()
  if (!texto) return PLACEHOLDER_VAZIO

  switch (formato) {
    case 'data': {
      if (/^\d{4}-\d{2}-\d{2}/.test(texto)) {
        return /T\d{2}:\d{2}/.test(texto) ? formatarDataHora(texto) : formatarData(texto)
      }
      return texto
    }
    case 'cpf':
      return formatarCpf(texto)
    case 'moeda': {
      const n = Number(texto)
      if (!Number.isFinite(n)) return texto
      return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
        .format(n)
        .replace(/\u00a0/g, ' ')
    }
    case 'numero': {
      const n = Number(texto)
      if (!Number.isFinite(n)) return texto
      return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })
        .format(n)
        .replace(/\u00a0/g, ' ')
    }
    case 'sim_nao': {
      const normalizado = texto.toLowerCase()
      if (['true', 't', '1', 'sim'].includes(normalizado)) return 'Sim'
      if (['false', 'f', '0', 'nao', 'não'].includes(normalizado)) return 'Não'
      return texto
    }
    case 'texto_titulo':
      return nomeTitulo(texto) || PLACEHOLDER_VAZIO
    case 'enum': {
      if (opcoes && opcoes.length > 0) {
        const encontrada = opcoes.find(o => o.valor === texto)
        if (encontrada) return encontrada.rotulo
      }
      return texto
    }
    default:
      return texto
  }
}

export const ENUM_LABELS: Record<string, Record<string, string>> = {
  matricula_situacao: Object.fromEntries(
    Object.entries(
      {
        Ativo: 'Em andamento',
        Transferido: 'Transferido',
        Desistente: 'Deixou de frequentar',
        'Óbito': 'Óbito',
        Reclassificado: 'Reclassificado',
        Remanejado: 'Remanejado',
        Aprovado: 'Aprovado',
        'Aprovado por conselho de classe': 'Aprovado por Conselho',
        Reprovado: 'Reprovado',
        'Reprovado por frequência': 'Reprovado por frequência',
        'Aprovado concluinte': 'Aprovado concluinte',
        'Sem movimentação': 'Sem movimentação',
      } as Record<string, string>
    ).map(([valor, rotulo]) => [valor, rotulo])
  ),
  sexo: SEXO_LABEL,
  cor_raca: COR_RACA_LABEL,
  regime: REGIME_CONTRATACAO_LABEL,
  situacao_vinculo: SITUACAO_VINCULO_LABEL,
  situacao_mensalidade: SITUACAO_MENSALIDADE_LABEL,
  situacao_plano: SITUACAO_PLANO_LABEL,
  tipo_ocorrencia: TIPO_OCORRENCIA_LABEL,
  tipo_vinculo: TIPO_VINCULO_LABEL,
  forma_ingresso: FORMA_INGRESSO_LABEL,
  turma_situacao: TURMA_SITUACAO_LABEL,
}

export const ENUM_FIELD_FORMAT: Record<string, string> = {
  sexo: 'sexo',
  cor_raca: 'cor_raca',
  matricula_forma_ingresso: 'forma_ingresso',
  vinculo_regime: 'regime',
  vinculo_situacao: 'situacao_vinculo',
  mensalidade_situacao: 'situacao_mensalidade',
  plano_situacao: 'situacao_plano',
  ocorrencia_tipo: 'tipo_ocorrencia',
  vinculo_tipo: 'tipo_vinculo',
}

export function opcoesEstaticasEnum(chave: string): OpcaoFiltro[] {
  const mapa = ENUM_LABELS[chave] || {}
  return Object.entries(mapa).map(([valor, rotulo]) => ({ valor, rotulo }))
}

export function rotuloEnum(chave: string, valor: string): string {
  return ENUM_LABELS[chave]?.[valor] ?? valor
}

export function rotuloSituacaoMatricula(valor: string): string {
  return labelSituacaoMatricula(valor)
}

export function agruparLinhasPorGrupo(
  linhas: Record<string, string>[],
  campoGrupo: string
): { valor: string; linhas: Record<string, string>[] }[] {
  const grupos: { valor: string; linhas: Record<string, string>[] }[] = []
  const indice = new Map<string, number>()
  for (const linha of linhas) {
    const valor = linha[campoGrupo] ?? PLACEHOLDER_VAZIO
    const pos = indice.get(valor)
    if (pos === undefined) {
      indice.set(valor, grupos.length)
      grupos.push({ valor, linhas: [linha] })
    } else {
      grupos[pos].linhas.push(linha)
    }
  }
  return grupos
}

export function contagemPorLinhas(
  linhas: Record<string, string>[],
  campoGrupo: string
): { valor: string; rotulo: string; quantidade: number }[] {
  return agruparLinhasPorGrupo(linhas, campoGrupo).map(g => ({
    valor: g.valor,
    rotulo: g.valor,
    quantidade: g.linhas.length,
  }))
}

export type FiltroDescrito = {
  rotulo: string
  operadorRotulo: string
  valorTexto: string
}

export function descreverFiltroParaPdf(
  filtro: FiltroRelatorio,
  campo: CampoPublico | undefined,
  rotuloValor: (campoId: string, valor: string) => string
): FiltroDescrito {
  const rotulo = campo?.rotulo || campo?.id || filtro.campo
  const operadorRotulo = OPERADOR_LABEL[filtro.operador] || filtro.operador

  if (filtro.operador === 'esta_vazio' || filtro.operador === 'nao_esta_vazio') {
    return { rotulo, operadorRotulo, valorTexto: '' }
  }

  if (filtro.operador === 'entre') {
    const de = filtro.valor ? rotuloValor(filtro.campo, String(filtro.valor)) : PLACEHOLDER_VAZIO
    const ate = filtro.valorAte ? rotuloValor(filtro.campo, filtro.valorAte) : PLACEHOLDER_VAZIO
    return { rotulo, operadorRotulo, valorTexto: `${de} e ${ate}` }
  }

  if (filtro.operador === 'dentro' && Array.isArray(filtro.valor)) {
    const valores = filtro.valor.map(v => rotuloValor(filtro.campo, v))
    return { rotulo, operadorRotulo, valorTexto: valores.join(', ') }
  }

  const valor = Array.isArray(filtro.valor) ? filtro.valor.join(', ') : String(filtro.valor ?? '')
  return { rotulo, operadorRotulo, valorTexto: valor ? rotuloValor(filtro.campo, valor) : PLACEHOLDER_VAZIO }
}

export function formatarDataArquivo(data = new Date()): string {
  const y = data.getFullYear()
  const m = String(data.getMonth() + 1).padStart(2, '0')
  const d = String(data.getDate()).padStart(2, '0')
  return `${y}${m}${d}`
}

export function nomeArquivoRelatorio(entidade: string): string {
  const slug = entidade
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `relatorio-${slug || 'customizado'}-${formatarDataArquivo()}.pdf`
}
