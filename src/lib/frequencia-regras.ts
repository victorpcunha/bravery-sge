/**
 * Regra única de classificação de frequência (spec 051).
 *
 * - `P` conta como presença;
 * - `F` conta como falta;
 * - `FJ` com justificativa abonada conta como presença;
 * - `FJ` sem abono (não abonada, pendente ou legada) conta como falta justificada.
 */
export type StatusFrequencia = 'P' | 'F' | 'FJ'

export type ClassificacaoFrequencia = {
  presenca: boolean
  falta: boolean
  justificada: boolean
}

export function classificarRegistroFrequencia(
  status: string | null | undefined,
  abonada?: boolean | null
): ClassificacaoFrequencia {
  if (status === 'P') return { presenca: true, falta: false, justificada: false }
  if (status === 'F') return { presenca: false, falta: true, justificada: false }
  if (status === 'FJ') {
    return {
      presenca: abonada === true,
      falta: abonada !== true,
      justificada: true,
    }
  }
  return { presenca: false, falta: false, justificada: false }
}
