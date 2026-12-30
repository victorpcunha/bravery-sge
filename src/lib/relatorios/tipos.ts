export type TipoCampo =
  | 'texto'
  | 'numero'
  | 'data'
  | 'booleano'
  | 'enum'
  | 'referencia'
  | 'lista'

export type OperadorFiltro =
  | 'igual'
  | 'diferente'
  | 'maior'
  | 'maior_ou_igual'
  | 'menor'
  | 'menor_ou_igual'
  | 'entre'
  | 'dentro'
  | 'esta_vazio'
  | 'nao_esta_vazio'
  | 'contem'

export const OPERADOR_LABEL: Record<OperadorFiltro, string> = {
  igual: 'Igual a',
  diferente: 'Diferente de',
  maior: 'Maior que',
  maior_ou_igual: 'Maior ou igual a',
  menor: 'Menor que',
  menor_ou_igual: 'Menor ou igual a',
  entre: 'Entre',
  dentro: 'Dentro de (está em uma lista)',
  esta_vazio: 'Está vazio',
  nao_esta_vazio: 'Não está vazio',
  contem: 'Contém',
}

const OPERADORES_TEXTO: OperadorFiltro[] = [
  'igual',
  'diferente',
  'contem',
  'esta_vazio',
  'nao_esta_vazio',
]

const OPERADORES_NUMERO_DATA: OperadorFiltro[] = [
  'igual',
  'diferente',
  'maior',
  'maior_ou_igual',
  'menor',
  'menor_ou_igual',
  'entre',
  'esta_vazio',
  'nao_esta_vazio',
]

const OPERADORES_ENUM: OperadorFiltro[] = [
  'igual',
  'diferente',
  'dentro',
  'esta_vazio',
  'nao_esta_vazio',
]

const OPERADORES_BOOLEANO: OperadorFiltro[] = [
  'igual',
  'diferente',
  'esta_vazio',
  'nao_esta_vazio',
]

const OPERADORES_REFERENCIA: OperadorFiltro[] = [
  'igual',
  'diferente',
  'contem',
  'dentro',
  'esta_vazio',
  'nao_esta_vazio',
]

export const OPERADORES_POR_TIPO: Record<TipoCampo, OperadorFiltro[]> = {
  texto: OPERADORES_TEXTO,
  numero: OPERADORES_NUMERO_DATA,
  data: OPERADORES_NUMERO_DATA,
  booleano: OPERADORES_BOOLEANO,
  enum: OPERADORES_ENUM,
  referencia: OPERADORES_REFERENCIA,
  lista: [],
}

export type FiltroRelatorio = {
  campo: string
  operador: OperadorFiltro
  valor?: string | string[] | null
  valorAte?: string | null
}

export type OrdenacaoRelatorio = {
  campo: string
  direcao: 'asc' | 'desc'
} | null

export type ConfigRelatorio = {
  entidade: string
  filtros: FiltroRelatorio[]
  colunas: string[]
  ordenacao: OrdenacaoRelatorio
  agrupamento: string | null
  exibirColunaAgrupamento: boolean
}

export type ModoRelatorio = 'novo' | 'usar' | 'editar'

export type FormatoCampo =
  | 'texto'
  | 'texto_titulo'
  | 'data'
  | 'cpf'
  | 'moeda'
  | 'numero'
  | 'sim_nao'
  | 'enum'
  | 'turnos'
  | 'dias_funcionamento'
  | 'lista'

export type OpcaoFiltro = {
  valor: string
  rotulo: string
}

export type OpcoesCampo = {
  tipo: 'estatica' | 'dinamica'
  estaticas?: OpcaoFiltro[]
  dependeDe?: string[]
}

export type CampoPublico = {
  id: string
  grupo: string
  rotulo: string
  tipo: TipoCampo
  formato?: FormatoCampo
  operadores: OperadorFiltro[]
  filtrar: boolean
  ordenar: boolean
  agrupar: boolean
  opcoes?: OpcoesCampo
}

export type GrupoPublico = {
  id: string
  nome: string
}

export type EntidadePublica = {
  id: string
  nome: string
  descricaoLeiga: string
  exemplos: string[]
  grupos: GrupoPublico[]
  campos: CampoPublico[]
}

export type PermissoesRelatorios = {
  podeCriar: boolean
  podeEditar: boolean
  podeExcluir: boolean
}

export type CatalogoRelatoriosResposta = {
  entidades: EntidadePublica[]
  permissoes: PermissoesRelatorios
}

export type ColunaResolvida = {
  campo: string
  rotulo: string
  tipo: TipoCampo
}

export type LinhaRelatorio = Record<string, string>

export type ContagemGrupo = {
  valor: string
  rotulo: string
  quantidade: number
}

export type PrevisualizacaoRelatorio = {
  total: number
  pagina: number
  totalPaginas: number
  tamanhoPagina: number
  colunas: ColunaResolvida[]
  linhas: LinhaRelatorio[]
  filtrosIgnorados: string[]
  agrupamento: { campo: string; rotulo: string } | null
  contagensGrupo: ContagemGrupo[] | null
  contagemParcial: boolean
}

export type PaginaExportacaoRelatorio = {
  linhas: LinhaRelatorio[]
  total: number
  limiteExportacao: number
  cortado: boolean
}

export type PreferenciaRelatorioDTO = {
  id: string
  nome: string
  entidade: string
  entidadeNome: string
  config: ConfigRelatorio
  criadoPorNome: string | null
  atualizadoPorNome: string | null
  createdAt: string
  updatedAt: string
}

export const TAMANHO_PAGINA_PREVIEW = 20
export const LIMITE_EXPORTACAO_RELATORIO = 10000
export const TAMANHO_BLOCO_EXPORTACAO = 1000
export const MAX_COLUNAS_AVISO_PDF = 12
export const MAX_COLUNAS_RETRATO = 6

export function configInicial(entidade = ''): ConfigRelatorio {
  return {
    entidade,
    filtros: [],
    colunas: [],
    ordenacao: null,
    agrupamento: null,
    exibirColunaAgrupamento: false,
  }
}

export function configVazia(config: ConfigRelatorio): boolean {
  return !config.entidade && config.filtros.length === 0 && config.colunas.length === 0
}
