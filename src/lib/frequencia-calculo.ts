import { classificarRegistroFrequencia } from '@/lib/frequencia-regras'

export type RegistroFrequencia = {
  status: string | null
  justificativa_abonada?: boolean | null
  horario_id?: string | null
  data_aula?: string | null
  dia_letivo?: string | null
}

export type FrequenciaAcumulada = {
  presencas: number
  faltas: number
  total: number
}

/**
 * Acumula registros de frequência com a regra única da spec 051:
 * - P conta presença;
 * - F conta falta;
 * - FJ abonada conta presença;
 * - FJ não abonada, pendente ou legada conta falta justificada;
 * - em `por_aula`, só horários ativos (grade + extras) entram.
 */
export function acumularRegistrosFrequencia(
  registros: RegistroFrequencia[],
  criterio: 'por_dia' | 'por_aula',
  horariosAtivos: Set<string>
): FrequenciaAcumulada {
  const acumulado: FrequenciaAcumulada = { presencas: 0, faltas: 0, total: 0 }

  for (const registro of registros) {
    if (!registro.status) continue
    if (criterio === 'por_aula') {
      if (!registro.horario_id || !horariosAtivos.has(registro.horario_id)) continue
    }

    const classificacao = classificarRegistroFrequencia(registro.status, registro.justificativa_abonada)
    if (!classificacao.presenca && !classificacao.falta) continue

    acumulado.total += 1
    if (classificacao.presenca) acumulado.presencas += 1
    if (classificacao.falta) acumulado.faltas += 1
  }

  return acumulado
}
