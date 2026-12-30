// Módulo neutro (sem 'use server' e sem Supabase) — spec 064.
// Regras, rótulos e mensagens canônicas do contexto de ano letivo na tela de Turmas.

export type SituacaoAnoLetivo = 'ativo' | 'planejamento' | 'encerrado'

export type AnoLetivoContexto = {
  id: string
  descricao: string
  status: SituacaoAnoLetivo
}

export type BloqueioAnoLetivo = {
  situacao: 'planejamento' | 'encerrado'
  titulo: string
  descricao: string
}

export type EntradaBloqueioAno = {
  ano: Pick<AnoLetivoContexto, 'descricao' | 'status'> | null
  anoAtivoDescricao: string | null
}

export const ROTULO_SITUACAO_ANO: Record<SituacaoAnoLetivo, string> = {
  ativo: 'Ativo',
  planejamento: 'Em planejamento',
  encerrado: 'Encerrado',
}

export const MENSAGEM_CRIACAO_APENAS_ANO_ATIVO =
  'Turmas só podem ser criadas em um ano letivo ativo.'

export function normalizarSituacaoAno(status: unknown): SituacaoAnoLetivo {
  if (status === 'ativo') return 'ativo'
  if (status === 'planejamento') return 'planejamento'
  return 'encerrado'
}

export function rotuloSituacaoAno(status: unknown): string {
  return ROTULO_SITUACAO_ANO[normalizarSituacaoAno(status)]
}

export function formatarOpcaoAnoLetivo(ano: {
  descricao: string
  status: string | null | undefined
}): string {
  return `${ano.descricao} — ${rotuloSituacaoAno(ano.status)}`
}

export function podeCriarTurmasNoAno(status: unknown): boolean {
  return normalizarSituacaoAno(status) === 'ativo'
}

export function montarBloqueioAnoLetivo({
  ano,
  anoAtivoDescricao,
}: EntradaBloqueioAno): BloqueioAnoLetivo | null {
  if (!ano) return null
  const situacao = normalizarSituacaoAno(ano.status)
  if (situacao === 'ativo') return null

  const anoDescricao = ano.descricao
  const anoAtivo = (anoAtivoDescricao ?? '').trim()

  if (situacao === 'planejamento') {
    return {
      situacao: 'planejamento',
      titulo: 'Ano letivo em planejamento',
      descricao: anoAtivo
        ? `O ano letivo ${anoDescricao} está em planejamento. Novas turmas só podem ser criadas ou copiadas depois que o ano letivo ativo (${anoAtivo}) for encerrado e o ano letivo ${anoDescricao} for ativado.`
        : `O ano letivo ${anoDescricao} está em planejamento. Novas turmas só podem ser criadas ou copiadas depois que este ano letivo for ativado.`,
    }
  }

  return {
    situacao: 'encerrado',
    titulo: 'Ano letivo encerrado',
    descricao: anoAtivo
      ? `O ano letivo ${anoDescricao} está encerrado. Selecione o ano letivo ativo (${anoAtivo}) para criar ou copiar turmas.`
      : `O ano letivo ${anoDescricao} está encerrado. Ative um ano letivo para criar ou copiar turmas.`,
  }
}
