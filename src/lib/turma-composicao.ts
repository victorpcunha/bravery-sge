export const CODIGOS_ETAPA_MULTIETAPA = [3, 22, 56, 72] as const
export type CodigoEtapaMultietapa = (typeof CODIGOS_ETAPA_MULTIETAPA)[number]

export const ETAPAS_COMPONENTES_POR_MULTIETAPA: Record<number, readonly number[]> = {
  3: [1, 2],
  22: [14, 15, 16, 17, 18, 19, 20, 21, 41],
  56: [1, 2, 14, 15, 16, 17, 18, 19, 20, 21, 41],
  72: [69, 70],
}

export const CODIGOS_INFANTIL = [1, 2, 3] as const
export const CODIGOS_AGREGADA_INFANTIL = CODIGOS_INFANTIL

export type SubetapaOpcao = {
  id: string
  etapaEnsinoId: string
  nome: string
}

export type DisciplinaOpcao = {
  id: string
  nome: string
  disciplinaId?: string | null
  campoExperienciaId?: string | null
}

export type EstruturaEtapaTurma = {
  etapaId: string
  codigo: number
  nome: string
  subetapas: SubetapaOpcao[]
  disciplinas: DisciplinaOpcao[]
  temMatrizAtiva: boolean
}

export type SelecaoComposicaoTurma = {
  multietapa: boolean
  etapaPrincipalId: string | null
  componentesIds: string[]
  subetapasPorEtapa: Record<string, string[]>
  disciplinasPorEtapa: Record<string, string[]>
}

export type ContextoValidacaoComposicao = {
  estruturaPorEtapa: Record<string, EstruturaEtapaTurma>
  exigirDisciplinas: boolean
}

export type ErroComposicaoTurma = {
  codigo:
    | 'etapa_principal_obrigatoria'
    | 'etapa_principal_invalida'
    | 'etapa_multietapa_invalida'
    | 'etapa_componente_obrigatoria'
    | 'etapa_componente_invalida'
    | 'subetapa_obrigatoria'
    | 'subetapa_invalida'
    | 'disciplina_obrigatoria'
    | 'disciplina_invalida'
    | 'disciplina_sem_matriz'
    | 'selecao_orfa'
  campo: 'etapa_principal' | 'componentes' | 'subetapas' | 'disciplinas'
  etapaId?: string
  etapaNome?: string
  mensagem: string
}

function unicos(valores: string[] | null | undefined): string[] {
  const vistos = new Set<string>()
  const resultado: string[] = []
  for (const valor of valores ?? []) {
    if (typeof valor !== 'string') continue
    const limpo = valor.trim()
    if (!limpo || vistos.has(limpo)) continue
    vistos.add(limpo)
    resultado.push(limpo)
  }
  return resultado
}

export function ehEtapaMultietapa(codigo: number | null | undefined): boolean {
  return typeof codigo === 'number' && (CODIGOS_ETAPA_MULTIETAPA as readonly number[]).includes(codigo)
}

export function etapasComponentesElegiveis(codigoPrincipal: number | null | undefined): number[] {
  if (typeof codigoPrincipal !== 'number' || !Number.isFinite(codigoPrincipal)) return []
  const lista = ETAPAS_COMPONENTES_POR_MULTIETAPA[codigoPrincipal]
  return lista ? [...lista] : []
}

export function ordenarEtapasPorCodigo<T extends { codigo: number }>(etapas: T[]): T[] {
  return [...etapas].sort((a, b) => a.codigo - b.codigo)
}

export function calcularExigirDisciplinas(
  tiposTurma: string[] | null | undefined,
  codigoPrincipal: number | null | undefined
): boolean {
  const tipos = Array.isArray(tiposTurma) ? tiposTurma : []
  const isCurricular = tipos.includes('Curricular') || tipos.includes('Curricular com Atividade Complementar')
  const isInfantil =
    typeof codigoPrincipal === 'number' &&
    (CODIGOS_INFANTIL as readonly number[]).includes(codigoPrincipal)
  return isCurricular && !isInfantil
}

export function formasOrganizacaoCompativeis(
  codigosComponentes: number[],
  formasDisponiveis: string[],
  formasPorEtapa: Record<string, Set<number>>
): string[] {
  const codigos = [...new Set(codigosComponentes.filter(codigo => Number.isFinite(codigo)))]
  if (codigos.length === 0) return []
  return formasDisponiveis.filter(forma => {
    const etapas = formasPorEtapa[forma]
    if (!etapas) return false
    return codigos.every(codigo => etapas.has(codigo))
  })
}

export function agruparSubetapasPorEtapa(
  subetapas: SubetapaOpcao[],
  selecionadasIds: string[]
): Record<string, string[]> {
  const porId = new Map(subetapas.map(subetapa => [subetapa.id, subetapa]))
  const mapa: Record<string, string[]> = {}
  for (const id of unicos(selecionadasIds)) {
    const subetapa = porId.get(id)
    if (!subetapa) continue
    const atuais = mapa[subetapa.etapaEnsinoId] ?? []
    atuais.push(id)
    mapa[subetapa.etapaEnsinoId] = atuais
  }
  return mapa
}

export function subetapasOrfas(
  subetapas: SubetapaOpcao[],
  selecionadasIds: string[],
  etapasPermitidasIds: string[]
): string[] {
  const porId = new Map(subetapas.map(subetapa => [subetapa.id, subetapa]))
  const permitidas = new Set(etapasPermitidasIds)
  return unicos(selecionadasIds).filter(id => {
    const subetapa = porId.get(id)
    return !subetapa || !permitidas.has(subetapa.etapaEnsinoId)
  })
}

export function achatarSubetapasPorEtapa(mapa: Record<string, string[]>): string[] {
  return unicos(Object.values(mapa).flat())
}

export function achatarDisciplinasPorEtapa(mapa: Record<string, string[]>): string[] {
  return unicos(Object.values(mapa).flat())
}

function erro(
  codigo: ErroComposicaoTurma['codigo'],
  campo: ErroComposicaoTurma['campo'],
  mensagem: string,
  etapa?: EstruturaEtapaTurma | null
): ErroComposicaoTurma {
  return etapa
    ? { codigo, campo, etapaId: etapa.etapaId, etapaNome: etapa.nome, mensagem }
    : { codigo, campo, mensagem }
}

export function validarComposicaoTurma(
  selecao: SelecaoComposicaoTurma,
  contexto: ContextoValidacaoComposicao
): ErroComposicaoTurma[] {
  const erros: ErroComposicaoTurma[] = []
  const estruturaPorEtapa = contexto.estruturaPorEtapa ?? {}
  const principalId = typeof selecao.etapaPrincipalId === 'string' ? selecao.etapaPrincipalId.trim() : ''
  const principal = principalId ? estruturaPorEtapa[principalId] ?? null : null

  if (!principalId) {
    erros.push(erro('etapa_principal_obrigatoria', 'etapa_principal', 'Selecione uma Etapa de Ensino válida para a escola e o ano letivo.'))
  } else if (!principal) {
    erros.push(erro('etapa_principal_invalida', 'etapa_principal', 'Selecione uma Etapa de Ensino válida para a escola e o ano letivo.'))
  }

  const multietapa = Boolean(selecao.multietapa)
  const componentes = multietapa ? unicos(selecao.componentesIds) : []
  const etapasPermitidas: EstruturaEtapaTurma[] = []

  if (multietapa) {
    if (principal) {
      if (!ehEtapaMultietapa(principal.codigo)) {
        erros.push(erro('etapa_multietapa_invalida', 'etapa_principal', 'Selecione uma Etapa de Ensino multietapa válida.', principal))
      } else {
        const elegiveis = etapasComponentesElegiveis(principal.codigo)
        if (componentes.length === 0) {
          erros.push(erro('etapa_componente_obrigatoria', 'componentes', 'Selecione ao menos uma Etapa de Ensino componente para a turma multietapa.'))
        }
        for (const componenteId of componentes) {
          const componente = estruturaPorEtapa[componenteId] ?? null
          const nome = componente?.nome || 'Etapa selecionada'
          if (componenteId === principal.etapaId || !componente || !elegiveis.includes(componente.codigo)) {
            erros.push(
              erro(
                'etapa_componente_invalida',
                'componentes',
                `A Etapa "${nome}" não pode compor esta turma multietapa.`,
                componente ?? { ...principal, etapaId: componenteId, nome }
              )
            )
            continue
          }
          etapasPermitidas.push(componente)
        }
      }
    }
  } else if (principal) {
    etapasPermitidas.push(principal)
  }

  const subetapasInvalidas = new Set<string>()
  for (const etapa of etapasPermitidas) {
    const disponiveis = etapa.subetapas ?? []
    const selecionadas = unicos(selecao.subetapasPorEtapa?.[etapa.etapaId] ?? [])
    if (disponiveis.length > 0 && selecionadas.length === 0) {
      erros.push(
        erro(
          'subetapa_obrigatoria',
          'subetapas',
          `Selecione ao menos uma subetapa de ${etapa.nome}.`,
          etapa
        )
      )
    }
    const idsDisponiveis = new Set(disponiveis.map(subetapa => subetapa.id))
    for (const id of selecionadas) {
      if (!idsDisponiveis.has(id)) {
        subetapasInvalidas.add(id)
        erros.push(
          erro(
            'subetapa_invalida',
            'subetapas',
            'A subetapa selecionada não pertence a esta etapa. Revise as subetapas por etapa.',
            etapa
          )
        )
        break
      }
    }
  }

  const idsPermitidosSubetapas = new Set(
    etapasPermitidas.flatMap(etapa => (etapa.subetapas ?? []).map(subetapa => subetapa.id))
  )
  const todasSubetapasSelecionadas = unicos(Object.values(selecao.subetapasPorEtapa ?? {}).flat())
  const subetapasForaDasPermitidas = todasSubetapasSelecionadas.some(id => !idsPermitidosSubetapas.has(id))
  const subetapaOrfaNaoReportada = subetapasForaDasPermitidas && subetapasInvalidas.size === 0
  if (subetapaOrfaNaoReportada) {
    erros.push(
      erro(
        'selecao_orfa',
        'subetapas',
        'Remova as subetapas de etapas que não fazem mais parte da turma.'
      )
    )
  }

  if (contexto.exigirDisciplinas) {
    const idsPermitidosDisciplinas = new Set(
      etapasPermitidas.flatMap(etapa => (etapa.disciplinas ?? []).map(item => item.id))
    )
    const disciplinaInvalidaReportada = new Set<string>()

    for (const etapa of etapasPermitidas) {
      const disponiveis = etapa.disciplinas ?? []
      const selecionadas = unicos(selecao.disciplinasPorEtapa?.[etapa.etapaId] ?? [])
      if (disponiveis.length === 0) {
        erros.push(
          erro(
            'disciplina_sem_matriz',
            'disciplinas',
            `Não há disciplinas disponíveis na matriz curricular de ${etapa.nome}.`,
            etapa
          )
        )
        continue
      }
      if (selecionadas.length === 0) {
        erros.push(
          erro(
            'disciplina_obrigatoria',
            'disciplinas',
            `Selecione ao menos uma disciplina para ${etapa.nome}.`,
            etapa
          )
        )
        continue
      }
      const idsDisponiveis = new Set(disponiveis.map(item => item.id))
      if (selecionadas.some(id => !idsDisponiveis.has(id)) && !disciplinaInvalidaReportada.has(etapa.etapaId)) {
        disciplinaInvalidaReportada.add(etapa.etapaId)
        erros.push(
          erro(
            'disciplina_invalida',
            'disciplinas',
            `Há disciplinas selecionadas que não pertencem à matriz curricular de ${etapa.nome}.`,
            etapa
          )
        )
      }
    }

    const todasDisciplinasSelecionadas = unicos(Object.values(selecao.disciplinasPorEtapa ?? {}).flat())
    const disciplinasForaDasPermitidas = todasDisciplinasSelecionadas.some(id => !idsPermitidosDisciplinas.has(id))
    if (disciplinasForaDasPermitidas && disciplinaInvalidaReportada.size === 0) {
      erros.push(
        erro(
          'selecao_orfa',
          'disciplinas',
          'Há disciplinas selecionadas que não pertencem às etapas desta turma. Revise as disciplinas por etapa.'
        )
      )
    }
  }

  return erros
}

export function mensagemComposicaoTurma(erroComposicao: ErroComposicaoTurma): string {
  return erroComposicao.mensagem
}
