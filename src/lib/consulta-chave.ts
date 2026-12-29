export type ContextoConsulta = {
  schoolId?: string | null
  anoLetivoId?: string | null
  turmaId?: string | null
  alunoId?: string | null
  matriculaId?: string | null
  periodo?: string | number | null
  perfil?: string | null
  filtros?: Record<string, unknown> | null
}

function normalizarValor(valor: unknown): string {
  if (valor === null || valor === undefined) return ''
  if (Array.isArray(valor)) {
    return valor
      .map(normalizarValor)
      .filter(Boolean)
      .sort()
      .join(',')
  }
  if (typeof valor === 'object') {
    const objeto = valor as Record<string, unknown>
    return JSON.stringify(
      Object.keys(objeto)
        .sort()
        .reduce<Record<string, unknown>>((acc, chave) => {
          acc[chave] = normalizarValor(objeto[chave])
          return acc
        }, {})
    )
  }
  return String(valor).trim()
}

/**
 * Chave determinística de contexto para cache/estado de consultas.
 * Inclui escola, ano, turma, aluno/matrícula, período, perfil e filtros,
 * garantindo que troca de contexto nunca reaproveite dados do contexto anterior.
 */
export function chaveContexto(contexto: ContextoConsulta): string {
  const partes: Array<[string, unknown]> = [
    ['escola', contexto.schoolId],
    ['ano', contexto.anoLetivoId],
    ['turma', contexto.turmaId],
    ['aluno', contexto.alunoId],
    ['matricula', contexto.matriculaId],
    ['periodo', contexto.periodo],
    ['perfil', contexto.perfil],
    ['filtros', contexto.filtros],
  ]
  return partes.map(([nome, valor]) => `${nome}=${normalizarValor(valor)}`).join('|')
}

export function chaveContextoDeObjeto(objeto: Record<string, unknown>): string {
  return chaveContexto({
    filtros: objeto,
  })
}
