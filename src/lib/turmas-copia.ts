// Módulo neutro (sem 'use server' e sem Supabase) da Cópia de Turmas (spec 063).
// Tipos, textos canônicos e helpers puros compartilhados entre actions e UI.

export const RECURSO_TURMAS = 'gestao-turmas.turmas'
export const MODULO_AUDITORIA_TURMAS = 'Turmas'

export const MENSAGEM_INFORMATIVO_MATRICULAS =
  'As matrículas dos alunos não são copiadas. Para rematricular os alunos no novo ano letivo, utilize a tela de Rematrículas.'

export const MENSAGEM_PREREQUISITO_COPIA =
  'Para copiar turmas, é necessário haver um ano letivo encerrado e outro ativo na escola.'

export const MENSAGEM_SELECIONAR_UNIDADE =
  'Selecione uma Unidade Escolar específica para copiar turmas.'

export type AnoLetivoCopia = {
  id: string
  descricao: string
  dataInicio: string
  dataTermino: string
}

export type PreRequisitosCopiaTurmas = {
  podeCopiar: boolean
  anosEncerrados: AnoLetivoCopia[]
  anoAtivo: AnoLetivoCopia | null
}

export type TurmaCopiaLista = {
  id: string
  nome: string
  etapaNome: string | null
  turnos: string[]
  tiposTurma: string[]
  ativo: boolean
  fechada: boolean
}

export type CopiarTurmasInput = {
  schoolId: string
  anoLetivoOrigemId: string
  anoLetivoDestinoId: string
  turmaIds: string[]
  copiarDisciplinas: boolean
  copiarProfissionais: boolean
  pessoaId: string
}

export type MotivoNaoCopiaTurma =
  | 'turma_invalida'
  | 'ja_copiada'
  | 'etapa_indisponivel'
  | 'nome_duplicado'
  | 'erro'

export type MotivoDisciplinaNaoCopiada = 'sem_matriz_ativa' | 'item_ausente_matriz'

export type TurmaCopiada = {
  origemId: string
  novaTurmaId: string
  nome: string
}

export type TurmaNaoCopiada = {
  origemId: string
  nome: string
  motivo: MotivoNaoCopiaTurma
  detalhe?: string
}

export type DisciplinaNaoCopiada = {
  turmaOrigemId: string
  turmaNome: string
  itemNome: string
  motivo: MotivoDisciplinaNaoCopiada
}

export type ResultadoCopiaTurmas = {
  anoLetivoOrigem: { id: string; descricao: string }
  anoLetivoDestino: { id: string; descricao: string }
  opcoes: { copiarDisciplinas: boolean; copiarProfissionais: boolean }
  totalSelecionadas: number
  copiadas: TurmaCopiada[]
  naoCopiadas: TurmaNaoCopiada[]
  disciplinasNaoCopiadas: DisciplinaNaoCopiada[]
  totalCopiadas: number
  totalNaoCopiadas: number
}

export function montarPerguntaConfirmacao(quantidade: number, anoLetivoAtivo: string): string {
  return `Deseja continuar com a cópia de ${quantidade} turmas para o ano letivo ${anoLetivoAtivo}?`
}

export function normalizarNomeTurma(nome: string): string {
  return String(nome ?? '').trim().toLocaleLowerCase('pt-BR')
}

export function vincularAtivoNaData(
  link: { data_inicio: string; data_encerramento: string | null },
  dataEncerramentoAnoOrigem: string
): boolean {
  const inicio = String(link?.data_inicio ?? '').slice(0, 10)
  const fim = link?.data_encerramento ? String(link.data_encerramento).slice(0, 10) : null
  const dataEncerramento = String(dataEncerramentoAnoOrigem ?? '').slice(0, 10)
  if (!inicio || !dataEncerramento) return false
  return inicio <= dataEncerramento && (fim === null || fim >= dataEncerramento)
}

export function rotuloMotivoNaoCopia(motivo: MotivoNaoCopiaTurma): string {
  switch (motivo) {
    case 'ja_copiada':
      return 'Turma já copiada anteriormente para este ano letivo.'
    case 'etapa_indisponivel':
      return 'Etapa inativa ou não cadastrada no novo ano letivo.'
    case 'nome_duplicado':
      return 'Já existe uma turma com este nome no novo ano letivo.'
    case 'turma_invalida':
      return 'Turma não encontrada ou não pertence a esta escola/ano letivo de origem.'
    case 'erro':
      return 'Não foi possível copiar a turma.'
    default:
      return 'Não foi possível copiar a turma.'
  }
}

export function rotuloMotivoDisciplina(motivo: MotivoDisciplinaNaoCopiada): string {
  switch (motivo) {
    case 'sem_matriz_ativa':
      return 'Não há matriz curricular ativa para a etapa no novo ano letivo.'
    case 'item_ausente_matriz':
      return 'Disciplina não existe na matriz curricular do novo ano letivo.'
    default:
      return 'Disciplina não copiada.'
  }
}
