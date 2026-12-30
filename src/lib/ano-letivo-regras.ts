export type SituacaoAnoLetivo = 'ativo' | 'planejamento' | 'encerrado'

export type AnoLetivoResumo = {
  id: string
  descricao: string
  status: SituacaoAnoLetivo
}

export type TurmaAbertaResumo = {
  id: string
  nome: string
}

export type TurmaStatusResumo = {
  id: string
  nome: string
  fechada?: boolean | null
}

export type DependenciaExclusaoAnoLetivo = {
  chave: string
  rotulo: string
  quantidade: number
}

export type CodigoBloqueioCriacao =
  | 'status_invalido'
  | 'dados_invalidos'
  | 'ano_ativo_existente'
  | 'ano_planejamento_existente'

export type CodigoBloqueioAtivacao =
  | 'ano_nao_encontrado'
  | 'status_invalido'
  | 'ano_ativo_existente'

export type CodigoBloqueioEncerramento =
  | 'ano_nao_encontrado'
  | 'ano_nao_ativo'
  | 'turmas_abertas'

export type ResultadoCriacaoAno =
  | { ok: true }
  | {
      ok: false
      codigo: CodigoBloqueioCriacao
      mensagem: string
      anoAtivo?: AnoLetivoResumo
      anosAtivos?: AnoLetivoResumo[]
      anoPlanejamento?: AnoLetivoResumo
    }

export type ResultadoAtivacaoAno =
  | { ok: true }
  | {
      ok: false
      codigo: CodigoBloqueioAtivacao
      mensagem: string
      anosAtivos: AnoLetivoResumo[]
    }

export type ResultadoEncerramentoAno =
  | { ok: true }
  | {
      ok: false
      codigo: CodigoBloqueioEncerramento
      mensagem: string
      turmasAbertas: TurmaAbertaResumo[]
    }

export type ContextoMensagemAnoLetivo = 'criacao' | 'ativacao' | 'encerramento' | 'transicao'

export type MotivoBloqueioAnoLetivo = {
  codigo?: string | null
  anoAtivo?: AnoLetivoResumo | null
  anosAtivos?: AnoLetivoResumo[] | null
  anoPlanejamento?: AnoLetivoResumo | null
  turmasAbertas?: TurmaAbertaResumo[] | null
  statusAtual?: string | null
}

export const ROTULO_SITUACAO_ANO: Record<SituacaoAnoLetivo, string> = {
  ativo: 'Ativo',
  planejamento: 'Em planejamento',
  encerrado: 'Encerrado',
}

export const MENSAGEM_CRIACAO_STATUS_INVALIDO = 'Situação inválida para criação de ano letivo.'
export const MENSAGEM_DADOS_INVALIDOS =
  'Informe descrição, data de início e data de término válidas (término não pode ser anterior ao início).'
export const MENSAGEM_ATIVACAO_STATUS_INVALIDO = 'Somente anos letivos em planejamento podem ser ativados.'
export const MENSAGEM_ENCERRAMENTO_ANO_NAO_ATIVO = 'Somente um ano letivo ativo pode ser encerrado.'
export const MENSAGEM_ANO_NAO_ENCONTRADO = 'Ano letivo não encontrado.'
export const MENSAGEM_TRANSICAO_INVALIDA = 'Transição de situação do ano letivo não permitida.'
export const MENSAGEM_OPERACAO_NAO_CONCLUIDA = 'Não foi possível concluir a operação no ano letivo.'
export const MENSAGEM_BLOQUEIO_EXCLUSAO_ANO_LETIVO =
  'Não é possível excluir o ano letivo porque existem registros vinculados a ele. Remova ou desvincule os itens abaixo antes de excluir.'

export function rotuloSituacaoAnoLetivo(status: SituacaoAnoLetivo | string | null | undefined): string {
  if (status === 'ativo' || status === 'planejamento' || status === 'encerrado') {
    return ROTULO_SITUACAO_ANO[status]
  }
  return status ? String(status) : '—'
}

function ordenarAnos(anos: AnoLetivoResumo[]): AnoLetivoResumo[] {
  return [...anos].sort((a, b) => b.descricao.localeCompare(a.descricao, 'pt-BR'))
}

export function listarAnosAtivos(anos: AnoLetivoResumo[]): AnoLetivoResumo[] {
  return ordenarAnos(anos.filter((ano) => ano.status === 'ativo'))
}

export function outroAnoAtivo(
  anos: AnoLetivoResumo[],
  ignorarId?: string | null
): AnoLetivoResumo | null {
  return listarAnosAtivos(anos).find((ano) => ano.id !== ignorarId) ?? null
}

export function detectarAnosAtivosDuplicados(anos: AnoLetivoResumo[]): AnoLetivoResumo[] {
  const ativos = listarAnosAtivos(anos)
  return ativos.length > 1 ? ativos : []
}

export function temAnoPlanejamento(anos: AnoLetivoResumo[]): boolean {
  return anos.some((ano) => ano.status === 'planejamento')
}

export function opcoesSituacaoCriacao(anos: AnoLetivoResumo[]): Array<'planejamento' | 'ativo'> {
  return listarAnosAtivos(anos).length > 0 ? ['planejamento'] : ['planejamento', 'ativo']
}

function descricoesAnos(anos: AnoLetivoResumo[]): string {
  return ordenarAnos(anos)
    .map((ano) => ano.descricao)
    .join(', ')
}

function mensagemAtivacaoComAtivos(ativos: AnoLetivoResumo[]): string {
  const ordenados = ordenarAnos(ativos)
  if (ordenados.length === 1) {
    return `Já existe um ano letivo ativo (${ordenados[0].descricao}). Encerre o ano ativo antes de ativar o novo ano.`
  }
  return `Existem ${ordenados.length} anos letivos ativos (${descricoesAnos(ordenados)}). Encerre os anos ativos excedentes antes de ativar outro ano letivo.`
}

function mensagemCriacaoComAtivos(ativos: AnoLetivoResumo[]): string {
  const ordenados = ordenarAnos(ativos)
  if (ordenados.length === 1) {
    return `Já existe um ano letivo ativo (${ordenados[0].descricao}). Só é possível criar um novo ano letivo em planejamento.`
  }
  return `Existem ${ordenados.length} anos letivos ativos (${descricoesAnos(ordenados)}). Só é possível criar um novo ano letivo em planejamento.`
}

export function mensagemTurmasAbertas(quantidade: number): string {
  const n = Math.max(0, quantidade)
  if (n === 1) {
    return 'Ainda existe 1 turma aberta no ano letivo. Feche todas as turmas antes de encerrar o ano letivo.'
  }
  return `Ainda existem ${n} turmas abertas no ano letivo. Feche todas as turmas antes de encerrar o ano letivo.`
}

export function mensagemAnosAtivosDuplicados(ativos: AnoLetivoResumo[]): string {
  const ordenados = ordenarAnos(ativos)
  return `Foram encontrados ${ordenados.length} anos letivos ativos: ${descricoesAnos(ordenados)}. Encerre os anos letivos excedentes para manter apenas um ano ativo.`
}

export function mensagemBloqueioExclusaoAnoLetivo(
  dependencias: DependenciaExclusaoAnoLetivo[]
): string {
  if (dependencias.length === 0) return MENSAGEM_BLOQUEIO_EXCLUSAO_ANO_LETIVO
  return MENSAGEM_BLOQUEIO_EXCLUSAO_ANO_LETIVO
}

export function validarCriacaoAnoLetivo({
  status,
  anos,
}: {
  status: string | null | undefined
  anos: AnoLetivoResumo[]
}): ResultadoCriacaoAno {
  if (status !== 'ativo' && status !== 'planejamento') {
    return {
      ok: false,
      codigo: 'status_invalido',
      mensagem: MENSAGEM_CRIACAO_STATUS_INVALIDO,
    }
  }

  if (status === 'ativo') {
    const ativos = listarAnosAtivos(anos)
    if (ativos.length > 0) {
      return {
        ok: false,
        codigo: 'ano_ativo_existente',
        mensagem: mensagemCriacaoComAtivos(ativos),
        anoAtivo: ativos[0],
        anosAtivos: ativos,
      }
    }
    return { ok: true }
  }

  const planejamento = ordenarAnos(anos.filter((ano) => ano.status === 'planejamento'))[0] ?? null
  if (planejamento) {
    return {
      ok: false,
      codigo: 'ano_planejamento_existente',
      mensagem: `Já existe um ano letivo em planejamento (${planejamento.descricao}). Ative-o ou exclua-o antes de criar outro.`,
      anoPlanejamento: planejamento,
    }
  }

  return { ok: true }
}

export function validarAtivacaoAnoLetivo({
  ano,
  anos,
}: {
  ano: Pick<AnoLetivoResumo, 'id' | 'descricao' | 'status'> | null | undefined
  anos: AnoLetivoResumo[]
}): ResultadoAtivacaoAno {
  if (!ano) {
    return {
      ok: false,
      codigo: 'ano_nao_encontrado',
      mensagem: MENSAGEM_ANO_NAO_ENCONTRADO,
      anosAtivos: [],
    }
  }

  if (ano.status !== 'planejamento') {
    return {
      ok: false,
      codigo: 'status_invalido',
      mensagem: MENSAGEM_ATIVACAO_STATUS_INVALIDO,
      anosAtivos: [],
    }
  }

  const ativos = listarAnosAtivos(anos).filter((item) => item.id !== ano.id)
  if (ativos.length > 0) {
    return {
      ok: false,
      codigo: 'ano_ativo_existente',
      mensagem: mensagemAtivacaoComAtivos(ativos),
      anosAtivos: ativos,
    }
  }

  return { ok: true }
}

export function analisarEncerramentoAnoLetivo({
  ano,
  turmas,
}: {
  ano: Pick<AnoLetivoResumo, 'id' | 'descricao' | 'status'> | null | undefined
  turmas: TurmaStatusResumo[]
}): ResultadoEncerramentoAno {
  if (!ano) {
    return {
      ok: false,
      codigo: 'ano_nao_encontrado',
      mensagem: MENSAGEM_ANO_NAO_ENCONTRADO,
      turmasAbertas: [],
    }
  }

  if (ano.status !== 'ativo') {
    return {
      ok: false,
      codigo: 'ano_nao_ativo',
      mensagem: MENSAGEM_ENCERRAMENTO_ANO_NAO_ATIVO,
      turmasAbertas: [],
    }
  }

  const turmasAbertas = turmas
    .filter((turma) => turma.fechada !== true)
    .map((turma) => ({ id: turma.id, nome: turma.nome }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))

  if (turmasAbertas.length > 0) {
    return {
      ok: false,
      codigo: 'turmas_abertas',
      mensagem: mensagemTurmasAbertas(turmasAbertas.length),
      turmasAbertas,
    }
  }

  return { ok: true }
}

export function mensagemResultadoAnoLetivo(
  motivo: MotivoBloqueioAnoLetivo,
  contexto: ContextoMensagemAnoLetivo = 'transicao'
): string {
  const codigo = motivo.codigo

  if (codigo === 'dados_invalidos') return MENSAGEM_DADOS_INVALIDOS
  if (codigo === 'ano_nao_encontrado') return MENSAGEM_ANO_NAO_ENCONTRADO
  if (codigo === 'ano_nao_ativo') return MENSAGEM_ENCERRAMENTO_ANO_NAO_ATIVO

  if (codigo === 'status_invalido') {
    if (contexto === 'criacao') return MENSAGEM_CRIACAO_STATUS_INVALIDO
    if (contexto === 'ativacao') return MENSAGEM_ATIVACAO_STATUS_INVALIDO
    return MENSAGEM_TRANSICAO_INVALIDA
  }

  if (codigo === 'ano_ativo_existente') {
    const lista = motivo.anosAtivos && motivo.anosAtivos.length > 0
      ? motivo.anosAtivos
      : motivo.anoAtivo
        ? [motivo.anoAtivo]
        : []
    if (lista.length > 0) {
      return contexto === 'criacao'
        ? mensagemCriacaoComAtivos(lista)
        : mensagemAtivacaoComAtivos(lista)
    }
    return MENSAGEM_OPERACAO_NAO_CONCLUIDA
  }

  if (codigo === 'ano_planejamento_existente') {
    const descricao = motivo.anoPlanejamento?.descricao
    return descricao
      ? `Já existe um ano letivo em planejamento (${descricao}). Ative-o ou exclua-o antes de criar outro.`
      : 'Já existe um ano letivo em planejamento. Ative-o ou exclua-o antes de criar outro.'
  }

  if (codigo === 'turmas_abertas') {
    if (motivo.turmasAbertas && motivo.turmasAbertas.length > 0) {
      return mensagemTurmasAbertas(motivo.turmasAbertas.length)
    }
    return MENSAGEM_OPERACAO_NAO_CONCLUIDA
  }

  return MENSAGEM_OPERACAO_NAO_CONCLUIDA
}
