/* eslint-disable @typescript-eslint/no-explicit-any */
import { getSupabaseAdmin } from '@/lib/auth'
import {
  getEntidadeCatalogo,
  paraCampoPublico,
  type CampoCatalogo,
  type EntidadeCatalogo,
} from './catalogo'
import {
  contagemPorLinhas,
  formatarValorCampo,
} from './formato'
import {
  LIMITE_EXPORTACAO_RELATORIO,
  TAMANHO_BLOCO_EXPORTACAO,
  TAMANHO_PAGINA_PREVIEW,
  type CampoPublico,
  type ConfigRelatorio,
  type ContagemGrupo,
  type FiltroRelatorio,
  type LinhaRelatorio,
  type OpcaoFiltro,
  type PaginaExportacaoRelatorio,
  type PrevisualizacaoRelatorio,
  type TipoCampo,
} from './tipos'
import {
  separarFiltrosAplicaveis,
  totalPaginas,
  validarConfigRelatorio,
} from './validacao'

const supabase = getSupabaseAdmin()

export type FiltroResolvido = {
  coluna: string
  operador: FiltroRelatorio['operador']
  valor: string | string[] | null
  valorAte?: string | null
  campoId: string
}

export type ConfigResolvida = {
  entidade: EntidadeCatalogo
  camposPorId: Map<string, CampoCatalogo>
  colunas: CampoCatalogo[]
  grupo: CampoCatalogo | null
  ordenacao: { campo: CampoCatalogo; direcao: 'asc' | 'desc' } | null
  filtros: FiltroResolvido[]
  filtrosIgnorados: string[]
  exibirColunaAgrupamento: boolean
}

function camposPublicos(entidade: EntidadeCatalogo): CampoPublico[] {
  return entidade.campos.map(paraCampoPublico)
}

function escaparLike(valor: string): string {
  return valor.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_')
}

export function resolverConfigRelatorio(
  entidadeId: string,
  config: ConfigRelatorio
): ConfigResolvida {
  const entidade = getEntidadeCatalogo(entidadeId)
  if (!entidade) throw new Error('Entidade de relatório indisponível.')

  const validacao = validarConfigRelatorio(entidadeId, { ...config, entidade: entidadeId }, camposPublicos(entidade), {
    exigirColunas: true,
    exigirFiltrosCompletos: false,
  })
  if (!validacao.ok) {
    throw new Error(validacao.erro || 'Configuração do relatório inválida.')
  }

  const camposPorId = new Map(entidade.campos.map(c => [c.id, c]))
  const colunas = config.colunas.map(id => camposPorId.get(id) as CampoCatalogo)
  const grupo = config.agrupamento ? camposPorId.get(config.agrupamento) || null : null
  const ordenacao = config.ordenacao
    ? { campo: camposPorId.get(config.ordenacao.campo) as CampoCatalogo, direcao: config.ordenacao.direcao }
    : null

  const filtros: FiltroResolvido[] = []
  for (const filtro of validacao.filtrosAplicaveis) {
    const campo = camposPorId.get(filtro.campo)
    if (!campo) continue
    filtros.push({
      coluna:
        filtro.operador === 'contem'
          ? campo.coluna
          : campo.colunaFiltro || campo.coluna,
      operador: filtro.operador,
      valor: filtro.valor ?? null,
      valorAte: filtro.valorAte ?? null,
      campoId: filtro.campo,
    })
  }

  return {
    entidade,
    camposPorId,
    colunas,
    grupo,
    ordenacao,
    filtros,
    filtrosIgnorados: validacao.filtrosIgnorados,
    exibirColunaAgrupamento: config.exibirColunaAgrupamento === true,
  }
}

export function aplicarFiltrosPostgrest(query: any, filtros: FiltroResolvido[]): any {
  let q = query
  for (const filtro of filtros) {
    const col = filtro.coluna
    switch (filtro.operador) {
      case 'igual':
        q = q.eq(col, filtro.valor as string)
        break
      case 'diferente':
        q = q.neq(col, filtro.valor as string)
        break
      case 'maior':
        q = q.gt(col, filtro.valor as string)
        break
      case 'maior_ou_igual':
        q = q.gte(col, filtro.valor as string)
        break
      case 'menor':
        q = q.lt(col, filtro.valor as string)
        break
      case 'menor_ou_igual':
        q = q.lte(col, filtro.valor as string)
        break
      case 'entre':
        q = q.gte(col, filtro.valor as string).lte(col, filtro.valorAte as string)
        break
      case 'dentro':
        q = q.in(col, Array.isArray(filtro.valor) ? filtro.valor : [filtro.valor])
        break
      case 'esta_vazio':
        q = q.is(col, null)
        break
      case 'nao_esta_vazio':
        q = q.not(col, 'is', null)
        break
      case 'contem':
        q = q.ilike(col, `%${escaparLike(String(filtro.valor ?? ''))}%`)
        break
      default:
        break
    }
  }
  return q
}

function colunasSelecao(resolvida: ConfigResolvida): string {
  const cols = new Set<string>()
  for (const c of resolvida.colunas) cols.add(c.coluna)
  if (resolvida.grupo) cols.add(resolvida.grupo.coluna)
  return Array.from(cols).join(', ')
}

function aplicarOrdenacao(query: any, resolvida: ConfigResolvida): any {
  let q = query
  if (resolvida.grupo) {
    q = q.order(resolvida.grupo.coluna, { ascending: true, nullsFirst: false })
  }
  if (resolvida.ordenacao) {
    q = q.order(resolvida.ordenacao.campo.coluna, {
      ascending: resolvida.ordenacao.direcao === 'asc',
      nullsFirst: false,
    })
  }
  return q
}

function opcoesCampo(campo: CampoCatalogo): OpcaoFiltro[] | undefined {
  return campo.opcoes?.tipo === 'estatica' ? campo.opcoes.estaticas : undefined
}

function formatarLinhas(
  resolvida: ConfigResolvida,
  rows: Record<string, unknown>[]
): LinhaRelatorio[] {
  return rows.map(row => {
    const linha: LinhaRelatorio = {}
    for (const campo of resolvida.colunas) {
      linha[campo.id] = formatarValorCampo(row[campo.coluna], campo.formato, opcoesCampo(campo))
    }
    if (resolvida.grupo) {
      linha[resolvida.grupo.id] = formatarValorCampo(
        row[resolvida.grupo.coluna],
        resolvida.grupo.formato,
        opcoesCampo(resolvida.grupo)
      )
    }
    return linha
  })
}

function colunasExibidas(resolvida: ConfigResolvida): CampoCatalogo[] {
  if (!resolvida.grupo || resolvida.exibirColunaAgrupamento) return resolvida.colunas
  return resolvida.colunas.filter(campo => campo.id !== resolvida.grupo!.id)
}

async function consultarContagensGrupo(
  schoolId: string,
  resolvida: ConfigResolvida,
  total: number
): Promise<{ contagens: ContagemGrupo[] | null; parcial: boolean }> {
  if (!resolvida.grupo) return { contagens: null, parcial: false }
  const grupo = resolvida.grupo
  const teto = LIMITE_EXPORTACAO_RELATORIO
  const parcial = total > teto

  const acumulado = new Map<string, number>()
  let offset = 0
  while (offset < Math.min(total, teto)) {
    const limite = Math.min(TAMANHO_BLOCO_EXPORTACAO, teto - offset)
    let qPagina = supabase
      .from(resolvida.entidade.view)
      .select(grupo.coluna)
      .eq('school_id', schoolId)
    qPagina = aplicarFiltrosPostgrest(qPagina, resolvida.filtros)
    qPagina = qPagina.order(grupo.coluna, { ascending: true, nullsFirst: false })
    const { data, error } = await qPagina.range(offset, offset + limite - 1)
    if (error) throw error
    const rows = ((data || []) as unknown) as Record<string, unknown>[]
    if (rows.length === 0) break
    for (const row of rows) {
      const valor = formatarValorCampo(row[grupo.coluna], grupo.formato, opcoesCampo(grupo))
      acumulado.set(valor, (acumulado.get(valor) || 0) + 1)
    }
    offset += rows.length
    if (rows.length < limite) break
  }

  const contagens: ContagemGrupo[] = Array.from(acumulado.entries()).map(([valor, quantidade]) => ({
    valor,
    rotulo: valor,
    quantidade,
  }))
  return { contagens, parcial }
}

export async function consultarPrevisualizacao(input: {
  schoolId: string
  entidadeId: string
  config: ConfigRelatorio
  pagina: number
}): Promise<PrevisualizacaoRelatorio> {
  const resolvida = resolverConfigRelatorio(input.entidadeId, input.config)
  const pagina = Math.max(1, Math.floor(Number(input.pagina) || 1))
  const inicio = (pagina - 1) * TAMANHO_PAGINA_PREVIEW
  const fim = inicio + TAMANHO_PAGINA_PREVIEW - 1

  let q = supabase
    .from(resolvida.entidade.view)
    .select(colunasSelecao(resolvida), { count: 'exact' })
    .eq('school_id', input.schoolId)
  q = aplicarFiltrosPostgrest(q, resolvida.filtros)
  q = aplicarOrdenacao(q, resolvida)
  q = q.range(inicio, fim)

  const { data, error, count } = await q
  if (error) throw error

  const total = count ?? 0
  const rows = (data || []) as unknown as Record<string, unknown>[]
  const linhas = formatarLinhas(resolvida, rows)
  const { contagens, parcial } = await consultarContagensGrupo(
    input.schoolId,
    resolvida,
    total
  )

  return {
    total,
    pagina,
    totalPaginas: totalPaginas(total, TAMANHO_PAGINA_PREVIEW),
    tamanhoPagina: TAMANHO_PAGINA_PREVIEW,
    colunas: colunasExibidas(resolvida).map(c => ({
      campo: c.id,
      rotulo: c.rotulo,
      tipo: c.tipo as TipoCampo,
    })),
    linhas,
    filtrosIgnorados: resolvida.filtrosIgnorados,
    agrupamento: resolvida.grupo
      ? { campo: resolvida.grupo.id, rotulo: resolvida.grupo.rotulo }
      : null,
    contagensGrupo: contagens,
    contagemParcial: parcial,
  }
}

export async function consultarPaginaExportacao(input: {
  schoolId: string
  entidadeId: string
  config: ConfigRelatorio
  offset: number
  limite?: number
}): Promise<PaginaExportacaoRelatorio> {
  const resolvida = resolverConfigRelatorio(input.entidadeId, input.config)
  const limite = Math.min(
    TAMANHO_BLOCO_EXPORTACAO,
    Math.max(1, Math.floor(Number(input.limite) || TAMANHO_BLOCO_EXPORTACAO))
  )
  const offsetBruto = Math.max(0, Math.floor(Number(input.offset) || 0))
  const teto = LIMITE_EXPORTACAO_RELATORIO

  let qCount = supabase
    .from(resolvida.entidade.view)
    .select('*', { count: 'exact', head: true })
    .eq('school_id', input.schoolId)
  qCount = aplicarFiltrosPostgrest(qCount, resolvida.filtros)
  const { count, error: erroCount } = await qCount
  if (erroCount) throw erroCount
  const total = count ?? 0

  if (offsetBruto >= teto || offsetBruto >= total) {
    return {
      linhas: [],
      total,
      limiteExportacao: teto,
      cortado: total > teto,
    }
  }

  const fim = Math.min(offsetBruto + limite, teto) - 1
  let q = supabase
    .from(resolvida.entidade.view)
    .select(colunasSelecao(resolvida))
    .eq('school_id', input.schoolId)
  q = aplicarFiltrosPostgrest(q, resolvida.filtros)
  q = aplicarOrdenacao(q, resolvida)
  q = q.range(offsetBruto, fim)

  const { data, error } = await q
  if (error) throw error

  const rows = (data || []) as unknown as Record<string, unknown>[]
  return {
    linhas: formatarLinhas(resolvida, rows),
    total,
    limiteExportacao: teto,
    cortado: total > teto,
  }
}

// ─── Opções dinâmicas ───

function normalizarBusca(valor: string): string {
  return valor
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

function ordenarEfiltrarOpcoes(
  opcoes: OpcaoFiltro[],
  termo: string | null | undefined,
  selecionados: string[],
  limite = 100
): OpcaoFiltro[] {
  const mapa = new Map<string, OpcaoFiltro>()
  for (const o of opcoes) {
    if (!mapa.has(o.valor)) mapa.set(o.valor, o)
  }
  const termoNorm = normalizarBusca(termo || '')
  const todos = Array.from(mapa.values()).sort((a, b) =>
    a.rotulo.localeCompare(b.rotulo, 'pt-BR')
  )
  const selecionadasSet = new Set(selecionados)
  const filtradas = termoNorm
    ? todos.filter(o => normalizarBusca(o.rotulo).includes(termoNorm))
    : todos
  const naoSelecionadas = filtradas.filter(o => !selecionadasSet.has(o.valor)).slice(0, limite)
  const selecionadas = todos.filter(o => selecionadasSet.has(o.valor))
  const resultado = [...selecionadas]
  for (const o of naoSelecionadas) {
    if (!resultado.some(r => r.valor === o.valor)) resultado.push(o)
  }
  return resultado
}

function valoresSelecionadosDoCampo(
  filtros: FiltroRelatorio[],
  campoId: string
): string[] {
  const valores: string[] = []
  for (const f of filtros) {
    if (f.campo !== campoId) continue
    if (f.operador === 'dentro' && Array.isArray(f.valor)) {
      for (const v of f.valor) valores.push(String(v))
    } else if (
      (f.operador === 'igual' || f.operador === 'diferente') &&
      typeof f.valor === 'string' &&
      f.valor
    ) {
      valores.push(f.valor)
    }
  }
  return Array.from(new Set(valores))
}

function filtrosDoCampo(filtros: FiltroRelatorio[], campoId: string): FiltroRelatorio[] {
  return filtros.filter(f => f.campo === campoId)
}

async function valoresPorFiltroDeDependencia(
  filtros: FiltroRelatorio[],
  campoDepId: string
): Promise<{ incluir: string[] | null; excluir: string[] }> {
  const fs = filtrosDoCampo(filtros, campoDepId)
  let incluir: string[] | null = null
  const excluir: string[] = []

  for (const f of fs) {
    if (f.operador === 'dentro' && Array.isArray(f.valor)) {
      const lista = f.valor.map(String)
      incluir = incluir ? incluir.filter(v => lista.includes(v)) : lista
    } else if (f.operador === 'igual' && typeof f.valor === 'string') {
      incluir = incluir ? incluir.filter(v => v === f.valor) : [f.valor]
    } else if (f.operador === 'diferente' && typeof f.valor === 'string') {
      excluir.push(f.valor)
    }
  }
  return { incluir, excluir }
}

async function buscarOpcoesPorIds(
  fonte: CampoCatalogo['fonteOpcoes'],
  schoolId: string,
  ids: string[]
): Promise<OpcaoFiltro[]> {
  if (ids.length === 0) return []
  const unicos = Array.from(new Set(ids)).slice(0, 200)

  if (fonte === 'anos_letivos') {
    const { data } = await supabase
      .from('academico_anos_letivos')
      .select('id, descricao')
      .eq('school_id', schoolId)
      .in('id', unicos)
    return ((data || []) as Array<{ id: string; descricao: string | null }>).map(r => ({
      valor: r.id,
      rotulo: r.descricao || '—',
    }))
  }
  if (fonte === 'turmas') {
    const { data } = await supabase
      .from('turmas')
      .select('id, nome')
      .eq('school_id', schoolId)
      .in('id', unicos)
    return ((data || []) as Array<{ id: string; nome: string | null }>).map(r => ({
      valor: r.id,
      rotulo: r.nome || '—',
    }))
  }
  if (fonte === 'alunos') {
    const { data } = await supabase
      .from('people')
      .select('id, nome_completo, cpf')
      .eq('school_id', schoolId)
      .in('id', unicos)
    return ((data || []) as Array<{ id: string; nome_completo: string | null; cpf: string | null }>).map(r => ({
      valor: r.id,
      rotulo: rotuloPessoa(r.nome_completo, r.cpf),
    }))
  }
  if (fonte === 'etapas') {
    const { data } = await supabase
      .from('academico_etapas_ensino')
      .select('id, etapa_nome')
      .eq('school_id', schoolId)
      .in('id', unicos)
    return ((data || []) as Array<{ id: string; etapa_nome: string | null }>).map(r => ({
      valor: r.id,
      rotulo: r.etapa_nome || '—',
    }))
  }
  if (fonte === 'funcoes') {
    const { data } = await supabase
      .from('funcoes_profissionais')
      .select('id, nome')
      .eq('school_id', schoolId)
      .in('id', unicos)
    return ((data || []) as Array<{ id: string; nome: string | null }>).map(r => ({
      valor: r.id,
      rotulo: r.nome || '—',
    }))
  }
  if (fonte === 'responsaveis') {
    const { data } = await supabase
      .from('relatorios_vw_responsaveis')
      .select('responsavel_id, responsavel_nome')
      .eq('school_id', schoolId)
      .in('responsavel_id', unicos)
    const mapa = new Map<string, OpcaoFiltro>()
    for (const r of (data || []) as Array<{ responsavel_id: string; responsavel_nome: string | null }>) {
      if (r.responsavel_id && !mapa.has(r.responsavel_id)) {
        mapa.set(r.responsavel_id, { valor: r.responsavel_id, rotulo: r.responsavel_nome || '—' })
      }
    }
    return Array.from(mapa.values())
  }
  if (fonte === 'subetapas') {
    const { data: subs } = await supabase
      .from('academico_subetapas')
      .select('id, nome, etapa_ensino_id')
      .in('id', unicos)
    const rows = (subs || []) as Array<{ id: string; nome: string | null; etapa_ensino_id: string | null }>
    const etapaIds = Array.from(new Set(rows.map(r => r.etapa_ensino_id).filter(Boolean) as string[]))
    if (etapaIds.length === 0) return []
    const { data: etapas } = await supabase
      .from('academico_etapas_ensino')
      .select('id')
      .eq('school_id', schoolId)
      .in('id', etapaIds)
    const permitidas = new Set(((etapas || []) as Array<{ id: string }>).map(e => e.id))
    return rows
      .filter(r => r.etapa_ensino_id && permitidas.has(r.etapa_ensino_id))
      .map(r => ({ valor: r.id, rotulo: r.nome || '—' }))
  }
  return []
}

function rotuloPessoa(nome: string | null | undefined, cpf: string | null | undefined): string {
  const n = (nome || '').trim() || '—'
  if (!cpf) return n
  const d = cpf.replace(/\D/g, '')
  const cpfFmt = d.length === 11 ? `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}` : cpf
  return `${n} (${cpfFmt})`
}

async function consultarOpcoesDinamicas(input: {
  schoolId: string
  entidade: EntidadeCatalogo
  campo: CampoCatalogo
  filtros: FiltroRelatorio[]
  termo?: string | null
}): Promise<OpcaoFiltro[]> {
  const { schoolId, entidade, campo, termo } = input
  const publicos = camposPublicos(entidade)
  const { aplicaveis } = separarFiltrosAplicaveis(input.filtros, publicos)
  const selecionados = valoresSelecionadosDoCampo(aplicaveis, campo.id)
  const fonte = campo.fonteOpcoes

  if (!fonte) return []

  if (fonte === 'anos_letivos') {
    const { data, error } = await supabase
      .from('academico_anos_letivos')
      .select('id, descricao')
      .eq('school_id', schoolId)
    if (error) throw error
    const opcoes = ((data || []) as Array<{ id: string; descricao: string | null }>).map(r => ({
      valor: r.id,
      rotulo: r.descricao || '—',
    }))
    return ordenarEfiltrarOpcoes(opcoes, termo, selecionados)
  }

  if (fonte === 'funcoes') {
    const { data, error } = await supabase
      .from('funcoes_profissionais')
      .select('id, nome')
      .eq('school_id', schoolId)
    if (error) throw error
    const opcoes = ((data || []) as Array<{ id: string; nome: string | null }>).map(r => ({
      valor: r.id,
      rotulo: r.nome || '—',
    }))
    return ordenarEfiltrarOpcoes(opcoes, termo, selecionados)
  }

  if (fonte === 'etapas') {
    const { data, error } = await supabase
      .from('academico_etapas_ensino')
      .select('id, etapa_nome, ano_letivo_id')
      .eq('school_id', schoolId)
    if (error) throw error
    const base = ((data || []) as Array<{ id: string; etapa_nome: string | null; ano_letivo_id: string | null }>).map(r => ({
      valor: r.id,
      rotulo: r.etapa_nome || '—',
      ano: r.ano_letivo_id,
    }))
    const { incluir, excluir } = await valoresPorFiltroDeDependencia(aplicaveis, 'ano_letivo')
    const filtradas = base.filter(e => {
      if (incluir && (!e.ano || !incluir.includes(e.ano))) return false
      if (e.ano && excluir.includes(e.ano)) return false
      return true
    })
    return ordenarEfiltrarOpcoes(
      filtradas.map(e => ({ valor: e.valor, rotulo: e.rotulo })),
      termo,
      selecionados
    )
  }

  if (fonte === 'subetapas') {
    const { data: etapasData, error: erroEtapas } = await supabase
      .from('academico_etapas_ensino')
      .select('id, ano_letivo_id')
      .eq('school_id', schoolId)
    if (erroEtapas) throw erroEtapas
    let etapas = (etapasData || []) as Array<{ id: string; ano_letivo_id: string | null }>

    const depAno = await valoresPorFiltroDeDependencia(aplicaveis, 'ano_letivo')
    if (depAno.incluir) {
      const set = new Set(depAno.incluir)
      etapas = etapas.filter(e => e.ano_letivo_id && set.has(e.ano_letivo_id))
    }
    if (depAno.excluir.length > 0) {
      const set = new Set(depAno.excluir)
      etapas = etapas.filter(e => !e.ano_letivo_id || !set.has(e.ano_letivo_id))
    }

    const depEtapa = await valoresPorFiltroDeDependencia(aplicaveis, 'etapa')
    if (depEtapa.incluir) {
      const set = new Set(depEtapa.incluir)
      etapas = etapas.filter(e => set.has(e.id))
    }
    if (depEtapa.excluir.length > 0) {
      const set = new Set(depEtapa.excluir)
      etapas = etapas.filter(e => !set.has(e.id))
    }

    const etapaIds = etapas.map(e => e.id)
    if (etapaIds.length === 0) return []

    const { data: subData, error: erroSub } = await supabase
      .from('academico_subetapas')
      .select('id, nome, etapa_ensino_id')
      .in('etapa_ensino_id', etapaIds)
    if (erroSub) throw erroSub
    const opcoes = ((subData || []) as Array<{ id: string; nome: string | null }>).map(r => ({
      valor: r.id,
      rotulo: r.nome || '—',
    }))
    const selecionadas = await buscarOpcoesPorIds('subetapas', schoolId, selecionados)
    return ordenarEfiltrarOpcoes([...opcoes, ...selecionadas], termo, selecionados)
  }

  if (fonte === 'turmas') {
    const { data, error } = await supabase
      .from('turmas')
      .select('id, nome, ano_letivo_id')
      .eq('school_id', schoolId)
    if (error) throw error
    let turmas = ((data || []) as Array<{ id: string; nome: string | null; ano_letivo_id: string | null }>).map(r => ({
      valor: r.id,
      rotulo: r.nome || '—',
      ano: r.ano_letivo_id,
    }))

    const depAno = await valoresPorFiltroDeDependencia(aplicaveis, 'ano_letivo')
    if (depAno.incluir) {
      const set = new Set(depAno.incluir)
      turmas = turmas.filter(t => t.ano && set.has(t.ano))
    }
    if (depAno.excluir.length > 0) {
      const set = new Set(depAno.excluir)
      turmas = turmas.filter(t => !t.ano || !set.has(t.ano))
    }

    const filtrosAluno = filtrosDoCampo(aplicaveis, 'aluno')
    if (filtrosAluno.length > 0) {
      const idsAluno = new Set<string>()
      const idsAlunoExcluir = new Set<string>()
      for (const f of filtrosAluno) {
        if (f.operador === 'igual' && typeof f.valor === 'string') idsAluno.add(f.valor)
        if (f.operador === 'dentro' && Array.isArray(f.valor)) f.valor.forEach(v => idsAluno.add(String(v)))
        if (f.operador === 'diferente' && typeof f.valor === 'string') idsAlunoExcluir.add(f.valor)
      }
      if (idsAluno.size > 0) {
        const { data: mats } = await supabase
          .from('academico_matriculas')
          .select('turma_id')
          .eq('school_id', schoolId)
          .in('aluno_id', Array.from(idsAluno).slice(0, 200))
        const permitidas = new Set(((mats || []) as Array<{ turma_id: string | null }>).map(m => m.turma_id).filter(Boolean) as string[])
        turmas = turmas.filter(t => permitidas.has(t.valor))
      }
      if (idsAlunoExcluir.size > 0) {
        const { data: mats } = await supabase
          .from('academico_matriculas')
          .select('turma_id')
          .eq('school_id', schoolId)
          .in('aluno_id', Array.from(idsAlunoExcluir).slice(0, 200))
        const bloqueadas = new Set(((mats || []) as Array<{ turma_id: string | null }>).map(m => m.turma_id).filter(Boolean) as string[])
        turmas = turmas.filter(t => !bloqueadas.has(t.valor))
      }
    }

    const opcoes = turmas.map(t => ({ valor: t.valor, rotulo: t.rotulo }))
    const selecionadas = await buscarOpcoesPorIds('turmas', schoolId, selecionados)
    return ordenarEfiltrarOpcoes([...opcoes, ...selecionadas], termo, selecionados)
  }

  if (fonte === 'alunos') {
    let q = supabase
      .from('people')
      .select('id, nome_completo, cpf')
      .eq('school_id', schoolId)
      .is('deleted_at', null)
    const termoLimpo = (termo || '').trim()
    if (termoLimpo) {
      const digitos = termoLimpo.replace(/\D/g, '')
      const apenasDigitos = /^\d+$/.test(termoLimpo)
      if (apenasDigitos && digitos.length >= 3) {
        q = q.or(`nome_completo.ilike.%${escaparLike(termoLimpo)}%,cpf.ilike.%${digitos}%`)
      } else {
        q = q.ilike('nome_completo', `%${escaparLike(termoLimpo)}%`)
      }
    }
    const { data, error } = await q.limit(1000)
    if (error) throw error

    let alunos = ((data || []) as Array<{ id: string; nome_completo: string | null; cpf: string | null }>).map(r => ({
      valor: r.id,
      rotulo: rotuloPessoa(r.nome_completo, r.cpf),
    }))

    const depAno = await valoresPorFiltroDeDependencia(aplicaveis, 'ano_letivo')
    const depTurma = await valoresPorFiltroDeDependencia(aplicaveis, 'turma')
    if (depAno.incluir || depAno.excluir.length > 0 || depTurma.incluir || depTurma.excluir.length > 0) {
      let mq = supabase
        .from('academico_matriculas')
        .select('aluno_id, ano_letivo_id, turma_id')
        .eq('school_id', schoolId)
      const anoIncluir = depAno.incluir
      const turmaIncluir = depTurma.incluir
      if (anoIncluir) mq = mq.in('ano_letivo_id', anoIncluir)
      if (turmaIncluir) mq = mq.in('turma_id', turmaIncluir)
      if (depAno.excluir.length > 0) {
        for (const ex of depAno.excluir) mq = mq.neq('ano_letivo_id', ex)
      }
      if (depTurma.excluir.length > 0) {
        for (const ex of depTurma.excluir) mq = mq.neq('turma_id', ex)
      }
      const { data: mats, error: erroMats } = await mq
      if (erroMats) throw erroMats
      const idsPermitidos = new Set(
        ((mats || []) as Array<{ aluno_id: string | null }>).map(m => m.aluno_id).filter(Boolean) as string[]
      )
      alunos = alunos.filter(a => idsPermitidos.has(a.valor))
    }

    const selecionadas = await buscarOpcoesPorIds('alunos', schoolId, selecionados)
    return ordenarEfiltrarOpcoes([...alunos, ...selecionadas], termo, selecionados)
  }

  if (fonte === 'responsaveis') {
    let q = supabase
      .from('relatorios_vw_responsaveis')
      .select('responsavel_id, responsavel_nome, aluno_id, turma_id, ano_letivo_id')
      .eq('school_id', schoolId)
    if (termo && termo.trim()) {
      q = q.ilike('responsavel_nome', `%${escaparLike(termo.trim())}%`)
    }
    const { data, error } = await q.limit(1000)
    if (error) throw error
    let rows = ((data || []) as Array<{
      responsavel_id: string | null
      responsavel_nome: string | null
      aluno_id: string | null
      turma_id: string | null
      ano_letivo_id: string | null
    }>).filter(r => r.responsavel_id)

    const depAluno = await valoresPorFiltroDeDependencia(aplicaveis, 'aluno')
    const depTurma = await valoresPorFiltroDeDependencia(aplicaveis, 'turma')
    const depAno = await valoresPorFiltroDeDependencia(aplicaveis, 'ano_letivo')
    const aplicar = (
      incluir: string[] | null,
      excluir: string[],
      coluna: 'aluno_id' | 'turma_id' | 'ano_letivo_id'
    ) => {
      if (incluir) {
        const set = new Set(incluir)
        rows = rows.filter(r => r[coluna] && set.has(r[coluna] as string))
      }
      if (excluir.length > 0) {
        const set = new Set(excluir)
        rows = rows.filter(r => !r[coluna] || !set.has(r[coluna] as string))
      }
    }
    aplicar(depAluno.incluir, depAluno.excluir, 'aluno_id')
    aplicar(depTurma.incluir, depTurma.excluir, 'turma_id')
    aplicar(depAno.incluir, depAno.excluir, 'ano_letivo_id')

    const mapa = new Map<string, OpcaoFiltro>()
    for (const r of rows) {
      if (r.responsavel_id && !mapa.has(r.responsavel_id)) {
        mapa.set(r.responsavel_id, { valor: r.responsavel_id, rotulo: r.responsavel_nome || '—' })
      }
    }
    const selecionadas = await buscarOpcoesPorIds('responsaveis', schoolId, selecionados)
    return ordenarEfiltrarOpcoes([...Array.from(mapa.values()), ...selecionadas], termo, selecionados)
  }

  if (fonte === 'profissionais_nomes') {
    const { data, error } = await supabase
      .from('vinculos_profissionais')
      .select('pessoa:person_id(nome_completo)')
      .eq('school_id', schoolId)
    if (error) throw error
    const nomes = new Map<string, OpcaoFiltro>()
    for (const row of (data || []) as Array<{ pessoa?: { nome_completo?: string | null } | null }>) {
      const nome = row.pessoa?.nome_completo?.trim()
      if (nome && !nomes.has(nome)) nomes.set(nome, { valor: nome, rotulo: nome })
    }
    return ordenarEfiltrarOpcoes(Array.from(nomes.values()), termo, selecionados)
  }

  return []
}

export async function consultarOpcoesFiltro(input: {
  schoolId: string
  entidadeId: string
  campoId: string
  filtros: FiltroRelatorio[]
  termo?: string | null
}): Promise<OpcaoFiltro[]> {
  const entidade = getEntidadeCatalogo(input.entidadeId)
  if (!entidade) throw new Error('Entidade de relatório indisponível.')
  const campo = entidade.campos.find(c => c.id === input.campoId)
  if (!campo || !campo.filtrar || !campo.opcoes) {
    throw new Error('Filtro inválido para a entidade selecionada.')
  }

  const publicos = camposPublicos(entidade)
  const { aplicaveis } = separarFiltrosAplicaveis(input.filtros, publicos)
  const selecionados = valoresSelecionadosDoCampo(aplicaveis, campo.id)

  if (campo.opcoes.tipo === 'estatica') {
    const opcoes = campo.opcoes.estaticas || []
    return ordenarEfiltrarOpcoes(opcoes, input.termo, selecionados)
  }

  try {
    return await consultarOpcoesDinamicas({
      schoolId: input.schoolId,
      entidade,
      campo,
      filtros: input.filtros,
      termo: input.termo,
    })
  } catch (err) {
    console.error('Erro ao consultar opções de filtro:', err)
    throw new Error('Não foi possível carregar as opções do filtro. Tente novamente.')
  }
}

export function formatarContagemGrupo(
  linhas: LinhaRelatorio[],
  campoGrupo: string
): ContagemGrupo[] {
  return contagemPorLinhas(linhas, campoGrupo)
}
