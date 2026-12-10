export type RegistroFrequencia = {
  status: string | null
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
 * Acumula registros de frequência com a mesma semântica do Boletim:
 * - P e FJ contam como presença;
 * - F e FJ contam como falta;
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

    acumulado.total += 1
    if (registro.status === 'P' || registro.status === 'FJ') acumulado.presencas += 1
    if (registro.status === 'F' || registro.status === 'FJ') acumulado.faltas += 1
  }

  return acumulado
}
