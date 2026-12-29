import {
  OPERADORES_POR_TIPO,
  type CampoPublico,
  type ConfigRelatorio,
  type FiltroRelatorio,
  type OpcaoFiltro,
  type OperadorFiltro,
} from './tipos'

const REGEX_DATA_ISO = /^\d{4}-\d{2}-\d{2}$/
const REGEX_NUMERO = /^-?\d+(?:[.,]\d+)?$/
const REGEX_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function dataValida(valor: string): boolean {
  if (!REGEX_DATA_ISO.test(valor)) return false
  const [ano, mes, dia] = valor.split('-').map(Number)
  const d = new Date(ano, mes - 1, dia)
  return d.getFullYear() === ano && d.getMonth() === mes - 1 && d.getDate() === dia
}

export function normalizarNumero(valor: string): string | null {
  const t = valor.trim().replace(',', '.')
  if (!REGEX_NUMERO.test(t)) return null
  const n = Number(t)
  return Number.isFinite(n) ? String(n) : null
}

function opcoesDoCampo(campo: CampoPublico): OpcaoFiltro[] {
  return campo.opcoes?.tipo === 'estatica' ? campo.opcoes.estaticas || [] : []
}

function valorScalarValido(
  campo: CampoPublico,
  valor: string,
  paraEntre = false
): { ok: boolean; normalizado?: string } {
  const t = valor.trim()
  if (!t) return { ok: false }

  if (campo.tipo === 'numero') {
    const n = normalizarNumero(t)
    return n !== null ? { ok: true, normalizado: n } : { ok: false }
  }
  if (campo.tipo === 'data') {
    return dataValida(t) ? { ok: true, normalizado: t } : { ok: false }
  }
  if (campo.tipo === 'booleano') {
    const b = t.toLowerCase()
    if (b === 'true' || b === 'false') return { ok: true, normalizado: b }
    return { ok: false }
  }
  if (campo.tipo === 'enum') {
    const opcoes = opcoesDoCampo(campo)
    if (opcoes.length > 0 && !opcoes.some(o => o.valor === t)) return { ok: false }
    return { ok: true, normalizado: t }
  }
  if (campo.tipo === 'referencia') {
    if (paraEntre) return { ok: false }
    if (!REGEX_UUID.test(t)) return { ok: false }
    return { ok: true, normalizado: t }
  }
  return { ok: true, normalizado: t }
}

/**
 * Retorna a mensagem de erro do filtro ou null se estiver completo e válido.
 */
export function validarFiltroRelatorio(
  filtro: FiltroRelatorio,
  campo: CampoPublico | undefined
): string | null {
  if (!campo) return 'Escolha um campo para o filtro.'
  if (!campo.filtrar) return 'Este campo não pode ser usado como filtro.'
  if (!campo.operadores.includes(filtro.operador)) {
    return 'Operador não permitido para este campo.'
  }

  if (filtro.operador === 'esta_vazio' || filtro.operador === 'nao_esta_vazio') {
    return null
  }

  if (filtro.operador === 'entre') {
    if (campo.tipo !== 'numero' && campo.tipo !== 'data') {
      return 'O operador "Entre" só está disponível para números e datas.'
    }
    const de = typeof filtro.valor === 'string' ? filtro.valor : ''
    const ate = typeof filtro.valorAte === 'string' ? filtro.valorAte : ''
    const vDe = valorScalarValido(campo, de, true)
    const vAte = valorScalarValido(campo, ate, true)
    if (!vDe.ok || !vAte.ok) {
      return 'Informe os dois valores corretamente.'
    }
    if (campo.tipo === 'numero') {
      if (Number(vDe.normalizado) > Number(vAte.normalizado)) {
        return 'O valor inicial deve ser menor ou igual ao valor final.'
      }
    } else if ((vDe.normalizado as string) > (vAte.normalizado as string)) {
      return 'A data inicial deve ser menor ou igual à data final.'
    }
    return null
  }

  if (filtro.operador === 'dentro') {
    if (!Array.isArray(filtro.valor) || filtro.valor.length === 0) {
      return 'Selecione ao menos um valor.'
    }
    for (const item of filtro.valor) {
      const v = valorScalarValido({ ...campo, tipo: campo.tipo === 'enum' ? 'enum' : 'referencia' }, String(item))
      if (!v.ok) return 'Há um valor inválido selecionado.'
    }
    return null
  }

  if (filtro.operador === 'contem') {
    if (campo.tipo !== 'texto' && campo.tipo !== 'referencia') {
      return 'O operador "Contém" só está disponível para texto.'
    }
    const valor = typeof filtro.valor === 'string' ? filtro.valor.trim() : ''
    if (!valor) return 'Informe o texto a ser buscado.'
    return null
  }

  if (typeof filtro.valor !== 'string' || !filtro.valor.trim()) {
    return 'Informe um valor para o filtro.'
  }
  if (filtro.operador === 'igual' || filtro.operador === 'diferente') {
    const v = valorScalarValido(campo, filtro.valor)
    if (!v.ok) return 'Valor inválido para este campo.'
  } else {
    const v = valorScalarValido(campo, filtro.valor)
    if (!v.ok) return 'Valor inválido para este campo.'
    if (campo.tipo !== 'numero' && campo.tipo !== 'data') {
      return 'Operador não permitido para este campo.'
    }
  }
  return null
}

export function filtroCompleto(
  filtro: FiltroRelatorio,
  campo: CampoPublico | undefined
): boolean {
  return validarFiltroRelatorio(filtro, campo) === null
}

/**
 * Normaliza o filtro (trim, número sem vírgula, boolean string etc.).
 * Retorna null quando incompleto ou inválido.
 */
export function normalizarFiltro(
  filtro: FiltroRelatorio,
  campo: CampoPublico | undefined
): FiltroRelatorio | null {
  if (!campo || validarFiltroRelatorio(filtro, campo) !== null) return null

  if (filtro.operador === 'esta_vazio' || filtro.operador === 'nao_esta_vazio') {
    return { campo: filtro.campo, operador: filtro.operador, valor: null }
  }
  if (filtro.operador === 'entre') {
    const de = valorScalarValido(campo, String(filtro.valor ?? ''), true)
    const ate = valorScalarValido(campo, String(filtro.valorAte ?? ''), true)
    return {
      campo: filtro.campo,
      operador: filtro.operador,
      valor: de.normalizado ?? null,
      valorAte: ate.normalizado ?? null,
    }
  }
  if (filtro.operador === 'dentro') {
    const lista = Array.isArray(filtro.valor) ? filtro.valor : []
    const normalizados = lista
      .map(v => {
        const tipo = campo.tipo === 'enum' ? 'enum' : 'referencia'
        return valorScalarValido({ ...campo, tipo }, String(v)).normalizado || null
      })
      .filter((v): v is string => v !== null)
    return { campo: filtro.campo, operador: filtro.operador, valor: normalizados }
  }
  if (filtro.operador === 'contem') {
    return {
      campo: filtro.campo,
      operador: filtro.operador,
      valor: String(filtro.valor ?? '').trim(),
    }
  }
  const normalizado = valorScalarValido(campo, String(filtro.valor ?? ''))
  if (!normalizado.ok || !normalizado.normalizado) return null
  return {
    campo: filtro.campo,
    operador: filtro.operador,
    valor: normalizado.normalizado,
  }
}

export type FiltrosSeparados = {
  aplicaveis: FiltroRelatorio[]
  ignorados: string[]
}

export function separarFiltrosAplicaveis(
  filtros: FiltroRelatorio[],
  campos: CampoPublico[]
): FiltrosSeparados {
  const porId = new Map(campos.map(c => [c.id, c]))
  const aplicaveis: FiltroRelatorio[] = []
  const ignorados: string[] = []

  for (const filtro of filtros) {
    const campo = porId.get(filtro.campo)
    const normalizado = normalizarFiltro(filtro, campo)
    if (normalizado) {
      aplicaveis.push(normalizado)
    } else {
      ignorados.push(filtro.campo || 'sem_campo')
    }
  }
  return { aplicaveis, ignorados }
}

export function validarNomePreferencia(nome: string): string | null {
  const t = (nome || '').trim()
  if (!t) return 'Informe um nome para a preferência.'
  if (t.length > 120) return 'O nome deve ter no máximo 120 caracteres.'
  return null
}

export type ResultadoValidacaoConfig = {
  ok: boolean
  erro?: string
  filtrosIgnorados: string[]
  filtrosAplicaveis: FiltroRelatorio[]
}

export function validarConfigRelatorio(
  entidadeId: string,
  config: ConfigRelatorio,
  campos: CampoPublico[],
  opts?: { exigirFiltrosCompletos?: boolean; exigirColunas?: boolean }
): ResultadoValidacaoConfig {
  const exigirColunas = opts?.exigirColunas !== false
  const exigirFiltrosCompletos = opts?.exigirFiltrosCompletos === true

  if (!entidadeId || config.entidade !== entidadeId) {
    return { ok: false, erro: 'Entidade de relatório indisponível.', filtrosIgnorados: [], filtrosAplicaveis: [] }
  }

  const porId = new Map(campos.map(c => [c.id, c]))
  const colunas = Array.isArray(config.colunas) ? config.colunas : []
  if (exigirColunas && colunas.length === 0) {
    return {
      ok: false,
      erro: 'Selecione ao menos uma coluna para gerar o relatório.',
      filtrosIgnorados: [],
      filtrosAplicaveis: [],
    }
  }
  if (new Set(colunas).size !== colunas.length) {
    return { ok: false, erro: 'Há colunas duplicadas na seleção.', filtrosIgnorados: [], filtrosAplicaveis: [] }
  }
  for (const id of colunas) {
    if (!porId.has(id)) {
      return { ok: false, erro: 'Há uma coluna inválida na seleção.', filtrosIgnorados: [], filtrosAplicaveis: [] }
    }
  }

  if (config.ordenacao) {
    if (!config.ordenacao.campo || !colunas.includes(config.ordenacao.campo)) {
      return { ok: false, erro: 'A ordenação deve usar uma coluna selecionada.', filtrosIgnorados: [], filtrosAplicaveis: [] }
    }
    if (config.ordenacao.direcao !== 'asc' && config.ordenacao.direcao !== 'desc') {
      return { ok: false, erro: 'Direção de ordenação inválida.', filtrosIgnorados: [], filtrosAplicaveis: [] }
    }
    const campoOrdenacao = porId.get(config.ordenacao.campo)
    if (!campoOrdenacao?.ordenar) {
      return { ok: false, erro: 'Este campo não pode ser usado para ordenação.', filtrosIgnorados: [], filtrosAplicaveis: [] }
    }
  }

  if (config.agrupamento) {
    if (!colunas.includes(config.agrupamento)) {
      return { ok: false, erro: 'O agrupamento deve usar uma coluna selecionada.', filtrosIgnorados: [], filtrosAplicaveis: [] }
    }
    const campoGrupo = porId.get(config.agrupamento)
    if (!campoGrupo?.agrupar) {
      return { ok: false, erro: 'Este campo não pode ser usado para agrupamento.', filtrosIgnorados: [], filtrosAplicaveis: [] }
    }
  }

  const filtros = Array.isArray(config.filtros) ? config.filtros : []
  const { aplicaveis, ignorados } = separarFiltrosAplicaveis(filtros, campos)
  if (exigirFiltrosCompletos && ignorados.length > 0) {
    return {
      ok: false,
      erro: 'Há filtros incompletos ou inválidos. Complete ou remova-os antes de continuar.',
      filtrosIgnorados: ignorados,
      filtrosAplicaveis: aplicaveis,
    }
  }

  return { ok: true, filtrosIgnorados: ignorados, filtrosAplicaveis: aplicaveis }
}

export function totalPaginas(total: number, tamanhoPagina: number): number {
  if (!Number.isFinite(total) || total <= 0) return 1
  return Math.max(1, Math.ceil(total / tamanhoPagina))
}

export function operadoresDoTipo(tipo: CampoPublico['tipo']): OperadorFiltro[] {
  return OPERADORES_POR_TIPO[tipo] || []
}

export function filtroVazio(campo = ''): FiltroRelatorio {
  return { campo, operador: 'igual', valor: '' }
}
