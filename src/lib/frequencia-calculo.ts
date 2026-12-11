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
  faltasJustificadas: number
  total: number
}

export type JanelaFrequencia = {
  inicio?: string | null
  fim?: string | null
}

function dataDoRegistro(
  registro: RegistroFrequencia,
  criterio: 'por_dia' | 'por_aula'
): string | null {
  const data = criterio === 'por_aula' ? registro.data_aula : registro.dia_letivo
  if (!data) return null
  return String(data).slice(0, 10)
}

function dentroDaJanelaFrequencia(data: string | null, janela?: JanelaFrequencia): boolean {
  if (!janela) return true
  if (!data) return false
  if (janela.inicio && data < janela.inicio) return false
  if (janela.fim && data > janela.fim) return false
  return true
}

/**
 * Acumula registros de frequência com a regra única da spec 051:
 * - P conta presença;
 * - F conta falta;
 * - FJ abonada conta presença;
 * - FJ não abonada, pendente ou legada conta falta justificada;
 * - em `por_aula`, só horários ativos (grade + extras) entram.
 *
 * A janela opcional (spec 052) filtra pela data do lançamento
 * (`data_aula` em por_aula, `dia_letivo` em por_dia).
 */
export function acumularRegistrosFrequencia(
  registros: RegistroFrequencia[],
  criterio: 'por_dia' | 'por_aula',
  horariosAtivos: Set<string>,
  janela?: JanelaFrequencia
): FrequenciaAcumulada {
  const acumulado: FrequenciaAcumulada = {
    presencas: 0,
    faltas: 0,
    faltasJustificadas: 0,
    total: 0,
  }

  for (const registro of registros) {
    if (!registro.status) continue
    if (criterio === 'por_aula') {
      if (!registro.horario_id || !horariosAtivos.has(registro.horario_id)) continue
    }
    if (!dentroDaJanelaFrequencia(dataDoRegistro(registro, criterio), janela)) continue

    const classificacao = classificarRegistroFrequencia(registro.status, registro.justificativa_abonada)
    if (!classificacao.presenca && !classificacao.falta) continue

    acumulado.total += 1
    if (classificacao.presenca) acumulado.presencas += 1
    if (classificacao.falta) acumulado.faltas += 1
    if (classificacao.justificada) acumulado.faltasJustificadas += 1
  }

  return acumulado
}
