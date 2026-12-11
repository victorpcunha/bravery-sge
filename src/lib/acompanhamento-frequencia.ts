import {
  acumularRegistrosFrequencia,
  type JanelaFrequencia,
  type RegistroFrequencia,
} from '@/lib/frequencia-calculo'

export type CriterioFrequencia = 'por_dia' | 'por_aula'

export const RECURSO_ACOMPANHAMENTO_FREQUENCIAS = 'gestao-academica.acompanhamento-frequencias'

export type Janela = {
  inicio: string | null
  fim: string | null
}

export type MesRef = {
  chave: string // 'YYYY-MM'
  mes: number // 1..12
  ano: number
  label: string // 'Março' ou 'Março/2026'
}

export type TotaisFrequencia = {
  lancamentos: number
  presencas: number
  faltas: number
  faltasJustificadas: number
  percentual: number | null
}

export type RegistroAcompanhamento = RegistroFrequencia & {
  aluno_id: string
  disciplina_id?: string | null
}

export type DisciplinaRef = {
  id: string
  nome: string
}

export type LinhaDisciplina = {
  disciplinaId: string | null
  nome: string
  totais: TotaisFrequencia
}

export type LinhaMes = {
  chave: string
  label: string
  totais: TotaisFrequencia
}

export type LinhaTurma = {
  alunoId: string
  nome: string
  percentual: number | null
  faltas: number | null
  faltasJustificadas: number | null
  lancamentos: number
}

export type AcompanhamentoAluno = {
  criterio: CriterioFrequencia
  frequenciaMinima: number
  meses: MesRef[]
  resumo: TotaisFrequencia
  porDisciplina: LinhaDisciplina[]
  totalDisciplinas: TotaisFrequencia | null
  porMes: LinhaMes[]
  turmaSemRegistrosNoAno: boolean
}

export type AcompanhamentoTurma = {
  criterio: CriterioFrequencia
  frequenciaMinima: number
  linhas: LinhaTurma[]
  semRegistrosNoAno: boolean
}

export type MapaItensDisciplina = Map<string, string> // matriz item id -> disciplina id

const MESES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
]

export function normalizarData(data: string | null | undefined): string | null {
  if (!data) return null
  const valor = String(data).slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(valor) ? valor : null
}

export function dataDoRegistro(
  registro: RegistroFrequencia,
  criterio: CriterioFrequencia
): string | null {
  return normalizarData(criterio === 'por_aula' ? registro.data_aula : registro.dia_letivo)
}

export function intersectarJanelas(a: Janela, b: Janela): Janela {
  const inicio =
    a.inicio && b.inicio ? (a.inicio > b.inicio ? a.inicio : b.inicio) : (a.inicio ?? b.inicio ?? null)
  const fim = a.fim && b.fim ? (a.fim < b.fim ? a.fim : b.fim) : (a.fim ?? b.fim ?? null)
  return { inicio, fim }
}

export function janelaDoAno(dataInicio: string | null | undefined, dataTermino: string | null | undefined): Janela {
  return { inicio: normalizarData(dataInicio), fim: normalizarData(dataTermino) }
}

export function janelaDaMatricula(
  ano: Janela,
  dataMatricula: string | null | undefined,
  dataSaida: string | null | undefined
): Janela {
  return intersectarJanelas(ano, {
    inicio: normalizarData(dataMatricula),
    fim: normalizarData(dataSaida),
  })
}

export function listarMesesAnoLetivo(
  dataInicio: string | null | undefined,
  dataTermino: string | null | undefined
): MesRef[] {
  const inicio = normalizarData(dataInicio)
  const fim = normalizarData(dataTermino)
  if (!inicio || !fim) return []

  const [anoInicio, mesInicio] = inicio.split('-').map(Number)
  const [anoFim, mesFim] = fim.split('-').map(Number)
  if (!anoInicio || !mesInicio || !anoFim || !mesFim) return []
  if (anoInicio > anoFim || (anoInicio === anoFim && mesInicio > mesFim)) return []

  const multiAno = anoInicio !== anoFim
  const meses: MesRef[] = []
  let ano = anoInicio
  let mes = mesInicio

  while (ano < anoFim || (ano === anoFim && mes <= mesFim)) {
    const chave = `${ano}-${String(mes).padStart(2, '0')}`
    const nome = MESES[mes - 1] || String(mes)
    meses.push({
      chave,
      mes,
      ano,
      label: multiAno ? `${nome}/${ano}` : nome,
    })
    mes += 1
    if (mes > 12) {
      mes = 1
      ano += 1
    }
    if (meses.length > 120) break
  }

  return meses
}

function ultimoDiaDoMes(chave: string): string {
  const [ano, mes] = chave.split('-').map(Number)
  const ultimoDia = new Date(ano, mes, 0).getDate()
  return `${chave}-${String(ultimoDia).padStart(2, '0')}`
}

/**
 * Recorte do mês (`YYYY-MM`) intersectado com a janela do ano letivo.
 * `null` representa "Ano inteiro".
 */
export function recorteDoMes(
  chave: string | null,
  dataInicio: string | null | undefined,
  dataTermino: string | null | undefined
): Janela {
  const ano = janelaDoAno(dataInicio, dataTermino)
  if (!chave || !/^\d{4}-\d{2}$/.test(chave)) return ano
  return intersectarJanelas(ano, {
    inicio: `${chave}-01`,
    fim: ultimoDiaDoMes(chave),
  })
}

export function montarTotais(
  registros: RegistroFrequencia[],
  criterio: CriterioFrequencia,
  horariosAtivos: Set<string>,
  janela?: Janela | JanelaFrequencia
): TotaisFrequencia {
  const acumulado = acumularRegistrosFrequencia(
    registros,
    criterio,
    horariosAtivos,
    janela as JanelaFrequencia | undefined
  )

  return {
    lancamentos: acumulado.total,
    presencas: acumulado.presencas,
    faltas: acumulado.faltas,
    faltasJustificadas: acumulado.faltasJustificadas,
    percentual:
      acumulado.total > 0 ? Math.round((acumulado.presencas / acumulado.total) * 100) : null,
  }
}

export function agruparPorMes(
  registros: RegistroFrequencia[],
  criterio: CriterioFrequencia,
  horariosAtivos: Set<string>,
  janela: Janela,
  meses: MesRef[]
): LinhaMes[] {
  return meses.map((mes) => {
    const recorte = intersectarJanelas(janela, {
      inicio: `${mes.chave}-01`,
      fim: ultimoDiaDoMes(mes.chave),
    })
    const registrosDoMes = registros.filter(
      (registro) => dataDoRegistro(registro, criterio)?.slice(0, 7) === mes.chave
    )

    return {
      chave: mes.chave,
      label: mes.label,
      totais: montarTotais(registrosDoMes, criterio, horariosAtivos, recorte),
    }
  })
}

export function agruparPorDisciplina(
  registros: RegistroAcompanhamento[],
  itemParaDisciplina: MapaItensDisciplina,
  disciplinas: DisciplinaRef[],
  criterio: CriterioFrequencia,
  horariosAtivos: Set<string>,
  janela: Janela
): { linhas: LinhaDisciplina[]; total: TotaisFrequencia } {
  const grupos = new Map<string, RegistroAcompanhamento[]>()
  const semDisciplina: RegistroAcompanhamento[] = []

  for (const registro of registros) {
    const disciplinaId = registro.disciplina_id
      ? itemParaDisciplina.get(registro.disciplina_id) ?? null
      : null
    if (!disciplinaId) {
      semDisciplina.push(registro)
      continue
    }
    const lista = grupos.get(disciplinaId) || []
    lista.push(registro)
    grupos.set(disciplinaId, lista)
  }

  const nomes = new Map(disciplinas.map((disciplina) => [disciplina.id, disciplina.nome]))
  for (const disciplinaId of grupos.keys()) {
    if (!nomes.has(disciplinaId)) nomes.set(disciplinaId, 'Sem disciplina')
  }

  const linhas: LinhaDisciplina[] = [...nomes.entries()]
    .sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'))
    .map(([disciplinaId, nome]) => ({
      disciplinaId,
      nome,
      totais: montarTotais(grupos.get(disciplinaId) || [], criterio, horariosAtivos, janela),
    }))

  if (semDisciplina.length > 0) {
    linhas.push({
      disciplinaId: null,
      nome: 'Sem disciplina',
      totais: montarTotais(semDisciplina, criterio, horariosAtivos, janela),
    })
  }

  return {
    linhas,
    total: montarTotais(registros, criterio, horariosAtivos, janela),
  }
}

export function montarLinhaTurma(
  alunoId: string,
  nome: string,
  totais: TotaisFrequencia
): LinhaTurma {
  return {
    alunoId,
    nome,
    percentual: totais.percentual,
    faltas: totais.lancamentos > 0 ? totais.faltas : null,
    faltasJustificadas: totais.lancamentos > 0 ? totais.faltasJustificadas : null,
    lancamentos: totais.lancamentos,
  }
}
