/**
 * Utilitários puros de justificativas de falta (spec 051).
 * Não usa `'use server'`: importável por server e client.
 */
export type SnapshotFrequencia = {
  status: 'P' | 'F' | 'FJ' | null
  justificativa_id?: string | null
  justificativa_observacao?: string | null
  justificativa_origem?: 'professor' | 'coordenacao' | 'secretaria' | null
  justificativa_abonada?: boolean | null
  justificativa_periodo_id?: string | null
}

export type RegistroComJustificativa = {
  status: 'P' | 'F' | 'FJ' | null
  justificativa_id?: string | null
  justificativa_observacao?: string | null
  justificativa_origem?: 'professor' | 'coordenacao' | 'secretaria' | null
  justificativa_abonada?: boolean | null
  justificativa_periodo_id?: string | null
}

/** Metadados de justificativa exibidos/editados nas grades de frequência. */
export type JustificativaRegistroMeta = {
  justificativa_id?: string | null
  justificativa_descricao?: string | null
  justificativa_inativa?: boolean
  justificativa_observacao?: string | null
  justificativa_origem?: 'professor' | 'coordenacao' | 'secretaria' | null
  justificativa_abonada?: boolean | null
}

/** Item de frequência não alterado por já ter justificativa da coordenação/secretaria. */
export type ItemFrequenciaBloqueado = {
  tipo: 'dia' | 'aula'
  data: string
  aluno_id: string
  aluno_nome?: string
  horario_id?: string
  disciplina_nome?: string | null
}

/** `true` quando o intervalo é inválido (data ausente ou final < inicial). */
export function periodoInvalido(dataInicial?: string | null, dataFinal?: string | null): boolean {
  if (!dataInicial || !dataFinal) return true
  return dataFinal < dataInicial
}

/** Interseção inclusiva de dois intervalos `YYYY-MM-DD`. */
export function periodosSobrepostos(
  aInicial: string,
  aFinal: string,
  bInicial: string,
  bFinal: string
): boolean {
  return aInicial <= bFinal && bInicial <= aFinal
}

/** Chave de célula de aula (mesma do unique `(horario_id, aluno_id, data_aula)`). */
export function chaveAula(horarioId: string, dataAula: string): string {
  return `${horarioId}|${dataAula}`
}

/** Chave de célula de dia. */
export function chaveDia(diaLetivo: string): string {
  return diaLetivo
}

/** Snapshot completo do registro (usado quando a coordenação substitui uma linha). */
export function snapshotDeRegistro(registro: RegistroComJustificativa): SnapshotFrequencia {
  return {
    status: registro.status,
    justificativa_id: registro.justificativa_id ?? null,
    justificativa_observacao: registro.justificativa_observacao ?? null,
    justificativa_origem: registro.justificativa_origem ?? null,
    justificativa_abonada: registro.justificativa_abonada ?? null,
    justificativa_periodo_id: registro.justificativa_periodo_id ?? null,
  }
}

/** Snapshot mínimo usado pelo professor ao marcar FJ (preserva apenas o tipo anterior). */
export function snapshotTipoAnterior(status: 'P' | 'F' | null): SnapshotFrequencia | null {
  if (!status) return null
  return { status }
}

/** `true` quando o snapshot representa “não havia registro”. */
export function snapshotVazio(snapshot: SnapshotFrequencia | null | undefined): boolean {
  if (!snapshot) return true
  return !snapshot.status
}
