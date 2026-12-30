import { getEntidadeCatalogo } from './catalogo'
import {
  configInicial,
  type ConfigRelatorio,
  type FiltroRelatorio,
} from './tipos'

/**
 * Aliases de campos renomeados/removidos entre versões do catálogo de relatórios.
 * `null` indica que o campo deve ser descartado.
 */
const ALIASES_POR_ENTIDADE: Record<string, Record<string, string | null>> = {
  alunos_matriculados: {
    aluno_telefone_celular: 'aluno_telefone_secundario',
    turma_ativa: 'turma_situacao',
    matricula_ativa: null,
  },
  turmas: {
    turma_ativa: 'turma_situacao',
    turma_fechada: 'turma_situacao',
  },
  profissionais: {
    pessoa_telefone_celular: 'pessoa_telefone_secundario',
    pessoa_telefone_fixo: null,
  },
}

export function sanitizarConfigRelatorio(
  entidadeId: string,
  config: Partial<ConfigRelatorio> | null | undefined
): ConfigRelatorio {
  const base = configInicial(entidadeId || '')
  if (!entidadeId) return base
  const entidade = getEntidadeCatalogo(entidadeId)
  if (!entidade) return base

  const camposPorId = new Map(entidade.campos.map(campo => [campo.id, campo]))
  const aliases = ALIASES_POR_ENTIDADE[entidadeId] ?? {}

  const mapearCampo = (campoId: string | null | undefined): string | null => {
    if (typeof campoId !== 'string' || !campoId) return null
    const mapeado = Object.prototype.hasOwnProperty.call(aliases, campoId)
      ? aliases[campoId]
      : campoId
    if (!mapeado) return null
    return camposPorId.has(mapeado) ? mapeado : null
  }

  const filtrosBrutos = Array.isArray(config?.filtros) ? config.filtros : []
  const filtros: FiltroRelatorio[] = []
  for (const filtro of filtrosBrutos) {
    if (!filtro || typeof filtro !== 'object') continue
    const campo = mapearCampo(filtro.campo)
    if (!campo) continue
    filtros.push({ ...filtro, campo })
  }

  const colunasBrutas = Array.isArray(config?.colunas) ? config.colunas : []
  const colunas: string[] = []
  const vistas = new Set<string>()
  for (const cru of colunasBrutas) {
    const campo = mapearCampo(typeof cru === 'string' ? cru : '')
    if (!campo || vistas.has(campo)) continue
    vistas.add(campo)
    colunas.push(campo)
  }

  let ordenacao: ConfigRelatorio['ordenacao'] = null
  const ordenacaoBruta = config?.ordenacao
  if (ordenacaoBruta && typeof ordenacaoBruta === 'object') {
    const campo = mapearCampo(ordenacaoBruta.campo)
    const direcao = ordenacaoBruta.direcao
    if (
      campo &&
      colunas.includes(campo) &&
      camposPorId.get(campo)?.ordenar &&
      (direcao === 'asc' || direcao === 'desc')
    ) {
      ordenacao = { campo, direcao }
    }
  }

  let agrupamento: string | null = null
  const grupoMapeado = mapearCampo(config?.agrupamento)
  if (grupoMapeado && camposPorId.get(grupoMapeado)?.agrupar) {
    agrupamento = grupoMapeado
  }

  return {
    entidade: entidadeId,
    filtros,
    colunas,
    ordenacao,
    agrupamento,
    exibirColunaAgrupamento: config?.exibirColunaAgrupamento === true,
  }
}
