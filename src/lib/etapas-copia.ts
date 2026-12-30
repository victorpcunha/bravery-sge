export type SubetapaCopiada = {
  id: string
  nome: string
}

export type EtapaCopiada = {
  id: string
  codigo: number
  nome: string
  tipo: string
  ativa: boolean
  subetapas: SubetapaCopiada[]
}

export type ResumoCopiaEtapas = {
  origemId: string | null
  origemDescricao: string | null
  etapas: EtapaCopiada[]
}

export const MENSAGEM_ERRO_CRIACAO_ANO_COM_COPIA =
  'Não foi possível criar o ano letivo e copiar as etapas de ensino. Nenhuma alteração foi salva. Tente novamente.'

function textoNaoVazio(valor: unknown): string | null {
  if (typeof valor === 'string') {
    const texto = valor.trim()
    return texto === '' ? null : texto
  }
  if (typeof valor === 'number' && Number.isFinite(valor)) return String(valor)
  return null
}

function normalizarSubetapas(raw: unknown): SubetapaCopiada[] {
  if (!Array.isArray(raw)) return []
  const subetapas: SubetapaCopiada[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const obj = item as Record<string, unknown>
    const id = textoNaoVazio(obj.id)
    const nome = textoNaoVazio(obj.nome)
    if (!id || !nome) continue
    subetapas.push({ id, nome })
  }
  return subetapas
}

function normalizarEtapa(raw: unknown): EtapaCopiada | null {
  if (!raw || typeof raw !== 'object') return null
  const obj = raw as Record<string, unknown>
  const id = textoNaoVazio(obj.id)
  const nome = textoNaoVazio(obj.etapa_nome ?? obj.nome)
  const tipo = textoNaoVazio(obj.etapa_tipo ?? obj.tipo)
  const codigoBruto = obj.etapa_codigo ?? obj.codigo
  const codigo = typeof codigoBruto === 'number' ? codigoBruto : Number(codigoBruto)
  if (!id || !nome || !tipo || !Number.isFinite(codigo)) return null
  return {
    id,
    codigo,
    nome,
    tipo,
    ativa: typeof obj.ativa === 'boolean' ? obj.ativa : true,
    subetapas: normalizarSubetapas(obj.subetapas),
  }
}

export function copiaEtapasVazia(): ResumoCopiaEtapas {
  return { origemId: null, origemDescricao: null, etapas: [] }
}

export function normalizarCopiaEtapasRpc(raw: unknown): ResumoCopiaEtapas {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return copiaEtapasVazia()
  }
  const obj = raw as Record<string, unknown>
  const origemId = textoNaoVazio(obj.origem_id ?? obj.origemId)
  const origemDescricao = textoNaoVazio(obj.origem_descricao ?? obj.origemDescricao)
  const etapasRaw = obj.etapas
  const etapas: EtapaCopiada[] = []
  if (Array.isArray(etapasRaw)) {
    for (const item of etapasRaw) {
      const etapa = normalizarEtapa(item)
      if (etapa) etapas.push(etapa)
    }
  }
  return { origemId, origemDescricao, etapas }
}

export function contarEtapasCopiadas(copia: ResumoCopiaEtapas): number {
  return copia.etapas.length
}

export function contarSubetapasCopiadas(copia: ResumoCopiaEtapas): number {
  return copia.etapas.reduce((total, etapa) => total + etapa.subetapas.length, 0)
}

function plural(quantidade: number, singular: string, pluralForm: string): string {
  return quantidade === 1 ? singular : pluralForm
}

export function mensagemCriacaoAnoComCopiaEtapas(
  _descricaoAno: string,
  copia: ResumoCopiaEtapas
): string {
  const etapas = contarEtapasCopiadas(copia)
  const subetapas = contarSubetapasCopiadas(copia)

  if (etapas === 0) {
    return 'Ano letivo criado! Nenhuma etapa de ensino foi copiada (não há etapas configuradas em anos anteriores).'
  }

  const origem = copia.origemDescricao?.trim() || 'ano anterior'
  const etapasTexto = `${etapas} ${plural(etapas, 'etapa', 'etapas')}`

  if (subetapas === 0) {
    return `Ano letivo criado! ${etapasTexto} ${plural(etapas, 'copiada', 'copiadas')} de ${origem}.`
  }

  const subetapasTexto = `${subetapas} ${plural(subetapas, 'subetapa', 'subetapas')}`
  return `Ano letivo criado! ${etapasTexto} e ${subetapasTexto} copiadas de ${origem}.`
}
