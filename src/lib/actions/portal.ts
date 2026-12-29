'use server'

import { getSupabaseAdmin } from '@/lib/auth'
import { registrarAuditoria } from '@/lib/auditoria'
import { exigirDocumentoLiberado, exigirModuloVisivel, getModulosVisiveis } from './portal-escola'
import { getDocumentosLiberados } from './portal-documentos'
import { DOCUMENTOS_PORTAL } from '@/lib/portal-documentos'
import { buscarMatriculaReferencia } from './matricula-referencia'
import {
  getDadosDeclaracaoMatricula,
  getDadosFichaIndividual,
  type DadosDeclaracaoMatricula,
  type DadosFichaIndividual,
} from './documentos'
import {
  getDadosBoletim,
  getPeriodosBoletim,
  type DadosBoletim,
} from './boletim'
import {
  getDadosHistoricoEscolar,
  type DadosHistoricoEscolar,
} from './historico-escolar'
import {
  calcularFrequenciaBoletim,
  listarPeriodosAvaliativos,
  resolverMetodoBoletim,
  type PeriodoBoletim,
} from './boletim'
import { getNumericoConfigCompleta } from './avaliacoes-numericas'
import { calcularMediasPeriodoTurma } from './avaliacoes-numericas'
import { exigirSessaoPortal } from '@/lib/sessoes/sessao-portal'
import { carregarSessaoPortalDados } from '@/lib/sessoes/sessao-portal-dados'
import { comAutorizacaoPortalDocumentos } from '@/lib/documentos-autorizacao'
import { obterSessaoPortalAtual, type EstadoSessaoPortal } from './sessao-portal'

const supabase = getSupabaseAdmin()

// ─── Tipos ───

export type PortalCtx = {
  schoolId: string
  matriculaId: string
  turmaId: string
  turmaNome: string
  anoLetivoId: string
  dataMatricula: string | null
  dataSaida: string | null
}

export type AlunoVinculado = {
  alunoId: string
  nome: string
  turmaNome: string | null
  etapaNome: string | null
  turnos: string[]
  principal: boolean
  anoLetivoId: string
}

export type SessaoPortal = {
  responsavel: { id: string; nome: string; email: string }
  termoPendente: boolean
  termoVersao: number | null
  alunos: AlunoVinculado[]
}

// ─── Autorização (Constituição II): vínculo revalidado server-side em CADA action ───
//
// As funções do motor (boletim, painel-pessoa, documentos) autorizam via
// `pessoaId` + perfil interno (`validarPermissao*/validarPermRead`), que o
// responsável do portal não possui. Por isso são chamadas com pessoaId
// `undefined` (comportamento documentado: permissão interna é pulada) SOMENTE
// após `validarVinculoPortal` — a autorização do portal É o vínculo
// `responsavel_alunos` + flag `portal_acesso_habilitado`, verificados aqui.

export async function validarVinculoPortal(
  responsavelId: string,
  alunoId: string,
  schoolId?: string
): Promise<PortalCtx> {
  if (!responsavelId || !alunoId) throw new Error('Acesso negado')
  const sessaoPortal = await exigirSessaoPortal()
  if (sessaoPortal.personId !== responsavelId) throw new Error('Acesso negado')

  const [{ data: responsavel }, { data: vinculo }] = await Promise.all([
    supabase
      .from('people')
      .select('id, portal_acesso_habilitado')
      .eq('id', responsavelId)
      .maybeSingle(),
    supabase
      .from('responsavel_alunos')
      .select('id')
      .eq('responsavel_id', responsavelId)
      .eq('aluno_id', alunoId)
      .maybeSingle(),
  ])

  if (!responsavel || (responsavel as { portal_acesso_habilitado?: boolean }).portal_acesso_habilitado !== true) {
    throw new Error('Acesso negado')
  }

  if (!vinculo) throw new Error('Acesso negado')

  const m = await buscarMatriculaReferencia({ alunoId, schoolId, apenasAtivas: true })

  if (!m) throw new Error('Acesso negado')
  // Escopo da escola do slug (spec 024): cross-escola nega mesmo com vínculo
  if (schoolId && m.school_id !== schoolId) throw new Error('Acesso negado')

  return {
    schoolId: m.school_id,
    matriculaId: m.id,
    turmaId: m.turma_id,
    turmaNome: m.turma_nome || '—',
    anoLetivoId: m.ano_letivo_id,
    dataMatricula: m.data_matricula || null,
    dataSaida: m.data_saida || null,
  }
}

export async function getSessaoPortal(responsavelId: string, schoolId?: string): Promise<SessaoPortal> {
  if (!responsavelId) throw new Error('Acesso negado')
  const sessaoPortal = await exigirSessaoPortal()
  if (sessaoPortal.personId !== responsavelId) throw new Error('Acesso negado')
  return carregarSessaoPortalDados(responsavelId, schoolId)
}

// ─── US1 — Termo de Uso e Política de Privacidade (LGPD) ───

export type SessaoPortalCompleta = {
  estado: EstadoSessaoPortal
  sessao: SessaoPortal | null
}

/**
 * Carga agregada do bootstrap do Portal: valida a sessão (estado) e retorna os
 * dados da sessão/responsável/alunos em UMA Server Action, evitando duas
 * chamadas em sequência no PortalProvider.
 */
export async function getPortalSessaoCompleta(schoolId?: string): Promise<SessaoPortalCompleta> {
  const estado = await obterSessaoPortalAtual()
  if (!estado.autenticado) return { estado, sessao: null }
  // Sessão já validada em obterSessaoPortalAtual: evita um segundo RPC de sessão.
  const sessao = await carregarSessaoPortalDados(estado.personId, schoolId)
  return { estado, sessao }
}

export type TermoVigente = {
  id: string
  versao: number
  conteudo: string
}

export async function getTermoVigente(): Promise<TermoVigente | null> {
  const { data } = await supabase
    .from('portal_termos')
    .select('id, versao, conteudo')
    .eq('ativo', true)
    .maybeSingle()
  return (data as unknown as TermoVigente | null) ?? null
}

export async function aceitarTermo(responsavelId: string): Promise<{ ok: true }> {
  if (!responsavelId) throw new Error('Acesso negado')

  const termo = await getTermoVigente()
  if (!termo) throw new Error('Termo indisponível. Procure a escola.')

  const { data: responsavel } = await supabase
    .from('people')
    .select('id, nome_completo')
    .eq('id', responsavelId)
    .maybeSingle()

  if (!responsavel) throw new Error('Acesso negado')

  // Idempotente: re-aceite da mesma versão não duplica
  await supabase
    .from('portal_aceites')
    .upsert(
      { responsavel_id: responsavelId, termo_id: termo.id },
      { onConflict: 'responsavel_id,termo_id' }
    )

  const nome = (responsavel as unknown as { nome_completo: string }).nome_completo
  await registrarAuditoria({
    school_id: null,
    pessoa_id: responsavelId,
    modulo: 'Portal do Responsável',
    entidade: 'portal_termo',
    entidade_id: termo.id,
    registro_nome: `Aceite do termo v${termo.versao} — ${nome}`,
    acao: 'criar',
    dados_anteriores: null,
    // Sem senha e sem conteúdo do termo no snapshot (LGPD)
    dados_novos: { responsavel_id: responsavelId, termo_id: termo.id, versao: termo.versao },
  })

  return { ok: true }
}

// ─── Helpers compartilhados (mesmo motor do sistema — R4) ───

async function mapaNomesDisciplinas(turmaId: string): Promise<Map<string, string>> {
  const { data: relacoes } = await supabase
    .from('turmas_disciplinas')
    .select('matriz_disciplina_id, academico_matriz_disciplinas(disciplina_id, academico_disciplinas(nome))')
    .eq('turma_id', turmaId)
  const mapa = new Map<string, string>()
  for (const r of (relacoes || []) as unknown as Array<{
    matriz_disciplina_id: string
    academico_matriz_disciplinas: {
      disciplina_id: string
      academico_disciplinas: { nome: string } | null
    } | null
  }>) {
    if (!r.academico_matriz_disciplinas) continue
    if (!mapa.has(r.matriz_disciplina_id)) {
      mapa.set(r.matriz_disciplina_id, r.academico_matriz_disciplinas.academico_disciplinas?.nome || 'Disciplina')
    }
  }
  return mapa
}

async function listarPeriodosPortal(ctx: PortalCtx, qtd: number): Promise<PeriodoBoletim[]> {
  let periodos = await listarPeriodosAvaliativos(ctx.anoLetivoId, ctx.turmaId, qtd)
  if (periodos.length === 0) {
    periodos = Array.from({ length: qtd }, (_, i) => ({
      ordem: i + 1,
      nome: `Período ${i + 1}`,
      data_inicio: null,
      data_termino: null,
    }))
  }
  return periodos
}

export type OcorrenciaResumo = {
  id: string
  titulo: string
  natureza: 'positiva' | 'negativa'
  data: string
  descricao: string
  lido: boolean
}

async function listarOcorrenciasPortal(
  ctx: PortalCtx,
  responsavelId: string,
  alunoId: string,
  natureza: 'todas' | 'positiva' | 'negativa',
  limite: number
): Promise<OcorrenciaResumo[]> {
  // Schema real (produção): vínculo N:N via ocorrencias_alunos;
  // colunas `titulo` / `tipo` (positiva|negativa) / `detalhes` / `apresentar_portal`.
  // Vínculos e leituras do responsável são independentes: 1 rodada paralela.
  const [{ data: vinc }, { data: leituras }] = await Promise.all([
    supabase
      .from('ocorrencias_alunos')
      .select('ocorrencia_id')
      .eq('aluno_id', alunoId),
    supabase
      .from('ocorrencias_leituras')
      .select('ocorrencia_id')
      .eq('responsavel_id', responsavelId),
  ])

  const ids = ((vinc || []) as Array<{ ocorrencia_id: string }>).map(v => v.ocorrencia_id)
  if (!ids.length) return []

  let query = supabase
    .from('ocorrencias')
    .select('id, titulo, tipo, detalhes, data_ocorrencia')
    .eq('school_id', ctx.schoolId)
    .eq('apresentar_portal', true)
    .in('id', ids)
    .order('data_ocorrencia', { ascending: false })
    .limit(limite)
  if (natureza !== 'todas') query = query.eq('tipo', natureza)
  const { data } = await query
  const lista = ((data || []) as unknown as Array<{
    id: string
    titulo: string
    tipo: 'positiva' | 'negativa'
    detalhes: string
    data_ocorrencia: string
  }>)

  const lidos = new Set(
    ((leituras || []) as Array<{ ocorrencia_id: string }>).map(l => l.ocorrencia_id)
  )

  return lista.map(o => ({
    id: o.id,
    titulo: o.titulo,
    natureza: o.tipo,
    data: o.data_ocorrencia,
    descricao: o.detalhes,
    lido: lidos.has(o.id),
  }))
}

export type ComunicadoResumo = {
  id: string
  titulo: string
  data: string
  descricao: string
  lido: boolean
}

async function listarComunicadosPortal(
  ctx: PortalCtx,
  responsavelId: string,
  alunoId: string,
  limite: number
): Promise<ComunicadoResumo[]> {
  const [{ data: comunicados }, { data: leituras }] = await Promise.all([
    supabase
      .from('comunicados')
      .select('id, titulo, descricao, data_comunicado, escopo, visivel_de, visivel_ate')
      .eq('school_id', ctx.schoolId)
      .order('data_comunicado', { ascending: false })
      .limit(100),
    supabase
      .from('comunicados_leituras')
      .select('comunicado_id')
      .eq('responsavel_id', responsavelId),
  ])

  const agora = Date.now()
  const noEscopo = ((comunicados || []) as unknown as Array<{
    id: string
    titulo: string
    descricao: string
    data_comunicado: string
    escopo: { tipo?: string; turma_ids?: string[] } | null
    visivel_de: string | null
    visivel_ate: string | null
  }>).filter(c => {
    // Fora da janela de visualização (NULL = sem limite) não é exibido
    if (c.visivel_de && new Date(c.visivel_de).getTime() > agora) return false
    if (c.visivel_ate && new Date(c.visivel_ate).getTime() < agora) return false
    const esc = c.escopo || { tipo: 'geral' }
    if (esc.tipo === 'turmas') {
      return Array.isArray(esc.turma_ids) && esc.turma_ids.includes(ctx.turmaId)
    }
    return true
  }).slice(0, limite)

  const lidos = new Set(
    ((leituras || []) as Array<{ comunicado_id: string }>).map(l => l.comunicado_id)
  )

  return noEscopo.map(c => ({
    id: c.id,
    titulo: c.titulo,
    data: c.data_comunicado,
    descricao: c.descricao,
    lido: lidos.has(c.id),
  }))
}

// ─── US3 — Início ───

type FrequenciaAgregada = {
  frequencia_percentual: number | null
  total_faltas: number | null
  total_aulas: number
  presencas: number
}

/**
 * Totais gerais de frequência. O engine acumula o `geral` só no critério
 * por_dia; no por_aula o geral vem zerado e precisa ser agregado das
 * disciplinas (mesma regra única: FJ abonada conta presença; FJ não abonada
 * conta falta justificada).
 */
function agregarGeralFrequencia(
  freq: { porDisciplina: Map<string, FrequenciaAgregada>; geral: FrequenciaAgregada },
  criterio: 'por_dia' | 'por_aula'
): FrequenciaAgregada {
  if (criterio === 'por_dia') return freq.geral
  let total = 0
  let presencas = 0
  let faltas = 0
  for (const f of freq.porDisciplina.values()) {
    total += f.total_aulas
    presencas += f.presencas
    faltas += f.total_faltas ?? 0
  }
  return {
    frequencia_percentual: total > 0 ? Math.round((presencas / total) * 100) : null,
    total_faltas: total > 0 ? faltas : null,
    total_aulas: total,
    presencas,
  }
}

/** Média do período a partir das notas válidas (mesma fórmula do boletim). */
function mediaDoPeriodo(notas: Array<number | null>): number | null {
  const validas = notas.filter((n): n is number => n !== null)
  if (!validas.length) return null
  return Math.round((validas.reduce((a, b) => a + b, 0) / validas.length) * 100) / 100
}

export type InicioPortal = {
  presencaGeral: number | null
  totalAulas: number
  totalFaltas: number
  mediaGeral: { periodo: string; valor: number | null }
  totalOcorrencias: number
  turmaNumerica: boolean
  mediaMinima: number
  periodos: PeriodoBoletim[]
  comunicadosRecentes: ComunicadoResumo[]
  mediasDisciplina: Array<{ disciplina: string; media: number | null }>
  ocorrenciasRecentes: OcorrenciaResumo[]
}

export async function getInicioPortal(
  responsavelId: string,
  alunoId: string,
  periodoOrdem?: number,
  schoolId?: string
): Promise<InicioPortal> {
  const ctx = await validarVinculoPortal(responsavelId, alunoId, schoolId)
  // Módulos ocultos: pula as consultas (sem vazar nem computar dados) — spec 040.
  // Visibilidade e método são independentes; demais ramos rodam em paralelo.
  const [vis, metodo] = await Promise.all([
    getModulosVisiveis(ctx.schoolId),
    resolverMetodoBoletim(ctx.turmaId),
  ])
  const boletimNumerico = vis.boletim && metodo.temNumerico

  const totalOcorrenciasPromise: Promise<{ count: number | null }> = vis.ocorrencias
    ? Promise.resolve(
      supabase
        .from('ocorrencias_alunos')
        .select('ocorrencia_id, ocorrencias!inner(school_id, apresentar_portal)', { count: 'exact', head: true })
        .eq('aluno_id', alunoId)
        .eq('ocorrencias.school_id', ctx.schoolId)
        .eq('ocorrencias.apresentar_portal', true)
    )
    : Promise.resolve({ count: 0 })

  const [periodos, freq, cfgNumerica, nomes, comunicadosRecentes, ocorrenciasRecentes, totalOcorrenciasRes] = await Promise.all([
    listarPeriodosPortal(ctx, metodo.qtd),
    vis.frequencia
      ? calcularFrequenciaBoletim(
        ctx.turmaId, alunoId, metodo.criterio, ctx.dataMatricula, ctx.dataSaida, null, null
      )
      : Promise.resolve(null),
    getNumericoConfigCompleta(metodo.metodoId, metodo.qtd),
    boletimNumerico ? mapaNomesDisciplinas(ctx.turmaId) : Promise.resolve(null),
    vis.comunicados ? listarComunicadosPortal(ctx, responsavelId, alunoId, 3) : Promise.resolve([]),
    vis.ocorrencias ? listarOcorrenciasPortal(ctx, responsavelId, alunoId, 'todas', 3) : Promise.resolve([]),
    totalOcorrenciasPromise,
  ])

  const geral = freq
    ? agregarGeralFrequencia(freq, metodo.criterio)
    : { frequencia_percentual: null, total_faltas: null, total_aulas: 0 }
  const ordem = periodoOrdem ?? periodos[0]?.ordem ?? 1
  const periodo = periodos.find(p => p.ordem === ordem) ?? periodos[0]

  let mediaGeral: number | null = null
  let mediasDisciplina: Array<{ disciplina: string; media: number | null }> = []
  if (boletimNumerico && nomes) {
    const disciplinas = [...nomes.entries()]
      .map(([id, nome]) => ({ id, nome }))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    // Lote com a mesma regra do engine (evita N×calcularDesempenhoAluno + montarEscola)
    const medias = await calcularMediasPeriodoTurma(
      ctx.turmaId, alunoId, disciplinas.map(d => d.id), metodo.qtd, metodo.metodoId, cfgNumerica
    )
    mediasDisciplina = disciplinas.map(d => {
      const arr = medias.get(d.id) || []
      const nota = ordem >= 1 && ordem <= arr.length ? (arr[ordem - 1] ?? null) : null
      return { disciplina: d.nome, media: nota }
    })
    mediaGeral = mediaDoPeriodo(mediasDisciplina.map(m => m.media))
  }

  const totalOcorrencias = totalOcorrenciasRes.count

  return {
    presencaGeral: geral.frequencia_percentual,
    totalAulas: geral.total_aulas,
    totalFaltas: geral.total_faltas ?? 0,
    mediaGeral: { periodo: periodo?.nome ?? `Período ${ordem}`, valor: mediaGeral },
    totalOcorrencias: totalOcorrencias ?? 0,
    turmaNumerica: metodo.temNumerico,
    mediaMinima: Number(cfgNumerica.media_minima ?? 7),
    periodos,
    comunicadosRecentes,
    mediasDisciplina,
    ocorrenciasRecentes,
  }
}

// ─── Médias por período (troca leve de período no Início, sem refetch geral) ───

export type MediasInicio = {
  periodoNome: string
  mediaGeral: number | null
  mediasDisciplina: Array<{ disciplina: string; media: number | null }>
}

export async function getMediasInicio(
  responsavelId: string,
  alunoId: string,
  periodoOrdem: number,
  schoolId?: string
): Promise<MediasInicio> {
  const ctx = await validarVinculoPortal(responsavelId, alunoId, schoolId)
  const [metodo] = await Promise.all([
    resolverMetodoBoletim(ctx.turmaId),
    exigirModuloVisivel(ctx.schoolId, 'boletim'),
  ])
  if (!metodo.temNumerico) {
    return { periodoNome: `Período ${periodoOrdem}`, mediaGeral: null, mediasDisciplina: [] }
  }
  const [periodos, nomes, cfg] = await Promise.all([
    listarPeriodosPortal(ctx, metodo.qtd),
    mapaNomesDisciplinas(ctx.turmaId),
    getNumericoConfigCompleta(metodo.metodoId, metodo.qtd),
  ])
  const periodo = periodos.find(p => p.ordem === periodoOrdem) ?? periodos[0] ?? null
  const ordem = periodo?.ordem ?? periodoOrdem

  const disciplinas = [...nomes.entries()]
    .map(([id, nome]) => ({ id, nome }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  const medias = await calcularMediasPeriodoTurma(
    ctx.turmaId, alunoId, disciplinas.map(d => d.id), metodo.qtd, metodo.metodoId, cfg
  )
  const mediasDisciplina = disciplinas.map(d => {
    const arr = medias.get(d.id) || []
    const nota = ordem >= 1 && ordem <= arr.length ? (arr[ordem - 1] ?? null) : null
    return { disciplina: d.nome, media: nota }
  })
  return {
    periodoNome: periodo?.nome ?? `Período ${ordem}`,
    mediaGeral: mediaDoPeriodo(mediasDisciplina.map(m => m.media)),
    mediasDisciplina,
  }
}

// ─── US4 — Boletim ───

export type BoletimPortal = {
  bloqueado: boolean
  motivo: string | null
  periodos: PeriodoBoletim[]
  periodo: PeriodoBoletim | null
  avaliacoes: string[]
  mediaMinima: number
  metodoNome: string | null
  linhas: Array<{ disciplina: string; notas: Array<number | null>; media: number | null; temRecuperacao: boolean }>
}

export async function getBoletimPortal(
  responsavelId: string,
  alunoId: string,
  periodoOrdem?: number,
  schoolId?: string
): Promise<BoletimPortal> {
  const ctx = await validarVinculoPortal(responsavelId, alunoId, schoolId)
  const [metodo] = await Promise.all([
    resolverMetodoBoletim(ctx.turmaId),
    exigirModuloVisivel(ctx.schoolId, 'boletim'),
  ])

  if (!metodo.metodoId || !metodo.temNumerico) {
    const { montarMotivoBloqueio } = await import('@/lib/metodo-bloqueio')
    return {
      bloqueado: true,
      motivo: montarMotivoBloqueio(metodo),
      periodos: [],
      periodo: null,
      avaliacoes: [],
      mediaMinima: 7,
      metodoNome: metodo.nome,
      linhas: [],
    }
  }

  const [periodos, cfg, nomesDisciplinas] = await Promise.all([
    listarPeriodosPortal(ctx, metodo.qtd),
    getNumericoConfigCompleta(metodo.metodoId, metodo.qtd),
    mapaNomesDisciplinas(ctx.turmaId),
  ])
  const ordem = periodoOrdem ?? periodos[0]?.ordem ?? 1
  const periodoBoletim = periodos.find(p => p.ordem === ordem) ?? periodos[0] ?? null

  const disciplinas = [...nomesDisciplinas.entries()]
    .map(([id, nome]) => ({ id, nome }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))

  const discIds = disciplinas.map(d => d.id)
  const [notasRows, recRows, consRows, mediasLote] = await Promise.all([
    supabase
      .from('academico_notas')
      .select('disciplina_id, valor, descricao')
      .eq('aluno_id', alunoId)
      .eq('turma_id', ctx.turmaId)
      .eq('periodo', ordem)
      .then(r => (r.data || []) as Array<{ disciplina_id: string; valor: number | string | null; descricao: string | null }>),
    discIds.length
      ? supabase
          .from('academico_recuperacoes')
          .select('disciplina_id, tipo, descricao, valor')
          .eq('aluno_id', alunoId)
          .eq('periodo', ordem)
          .in('disciplina_id', discIds)
          .then(r => (r.data || []) as Array<{ disciplina_id: string; tipo: string; descricao: string | null; valor: number | string | null }>)
      : Promise.resolve([] as Array<{ disciplina_id: string; tipo: string; descricao: string | null; valor: number | string | null }>),
    discIds.length
      ? supabase
          .from('conselho_classe_resultados')
          .select('matriz_disciplina_id, nota_conselho')
          .eq('aluno_id', alunoId)
          .eq('periodo', ordem)
          .in('matriz_disciplina_id', discIds)
          .then(r => (r.data || []) as Array<{ matriz_disciplina_id: string; nota_conselho: number | null }>)
      : Promise.resolve([] as Array<{ matriz_disciplina_id: string; nota_conselho: number | null }>),
    calcularMediasPeriodoTurma(
      ctx.turmaId, alunoId, discIds, metodo.qtd, metodo.metodoId, cfg
    ),
  ])

  // Colunas: avaliações do método (limitar) ou descrições lançadas no período
  let avaliacoes: string[] = []
  if (cfg.limitar_avaliacoes && cfg.avaliacoes_list.length > 0) {
    avaliacoes = cfg.avaliacoes_list.map(a => a.nome)
  } else {
    const distintas = new Set<string>()
    for (const n of notasRows) {
      if (n.descricao) distintas.add(n.descricao)
    }
    avaliacoes = [...distintas].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  }

  // Recuperação por avaliação (mesma regra do engine: maior nota, ou substitutiva)
  const recMap = new Map<string, number>()
  for (const r of recRows) {
    if (r.tipo !== 'avaliacao' || r.valor === null || !r.descricao) continue
    recMap.set(`${r.disciplina_id}::${r.descricao}`, Number(r.valor))
  }

  const celula = (discId: string, nome: string): number | null => {
    const nota = notasRows.find(n => n.disciplina_id === discId && (n.descricao || '') === nome)
    if (!nota || nota.valor === null) return null
    const rec = recMap.get(`${discId}::${nome}`)
    if (rec === undefined) return Number(nota.valor)
    return cfg.recuperacao_substitutiva ? rec : Math.max(Number(nota.valor), rec)
  }

  const linhas = disciplinas.map(d => {
    const medias = mediasLote.get(d.id) || []
    const media = ordem >= 1 && ordem <= medias.length ? (medias[ordem - 1] ?? null) : null
    // Sinaliza média influenciada por recuperação/conselho no período
    const temRecuperacao =
      recRows.some(r => r.disciplina_id === d.id && (r.tipo === 'avaliacao' || r.tipo === 'periodo') && r.valor !== null) ||
      consRows.some(c => c.matriz_disciplina_id === d.id && c.nota_conselho !== null)
    return {
      disciplina: d.nome,
      notas: avaliacoes.map(a => celula(d.id, a)),
      media,
      temRecuperacao,
    }
  })

  return {
    bloqueado: false,
    motivo: null,
    periodos,
    periodo: periodoBoletim,
    avaliacoes,
    mediaMinima: Number(cfg.media_minima ?? 7),
    metodoNome: metodo.nome,
    linhas,
  }
}

// ─── US5 — Frequência ───

export type FrequenciaPortal = {
  criterio: 'por_dia' | 'por_aula'
  frequenciaMinima: number
  periodos: PeriodoBoletim[]
  periodo: PeriodoBoletim | null
  geral: { percentual: number | null; aulas: number; faltas: number }
  limiteFaltas: number
  porDisciplina: Array<{ disciplina: string; aulas: number; faltas: number; percentual: number | null }>
}

export async function getFrequenciaPortal(
  responsavelId: string,
  alunoId: string,
  periodoOrdem?: number,
  schoolId?: string
): Promise<FrequenciaPortal> {
  const ctx = await validarVinculoPortal(responsavelId, alunoId, schoolId)
  const [metodo] = await Promise.all([
    resolverMetodoBoletim(ctx.turmaId),
    exigirModuloVisivel(ctx.schoolId, 'frequencia'),
  ])
  const [periodos, nomes] = await Promise.all([
    listarPeriodosPortal(ctx, metodo.qtd),
    mapaNomesDisciplinas(ctx.turmaId),
  ])
  const ordem = periodoOrdem ?? null
  const periodo = ordem ? (periodos.find(p => p.ordem === ordem) ?? null) : null
  const frequenciaMinima = metodo.frequenciaMinima

  const freq = await calcularFrequenciaBoletim(
    ctx.turmaId,
    alunoId,
    metodo.criterio,
    ctx.dataMatricula,
    ctx.dataSaida,
    periodo?.data_inicio ?? null,
    periodo?.data_termino ?? null
  )
  const geral = agregarGeralFrequencia(freq, metodo.criterio)

  const disciplinas = [...nomes.entries()]
    .map(([id, nome]) => ({ id, nome }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))

  const porDisciplina = disciplinas.map(d => {
    const f = freq.porDisciplina.get(d.id)
    if (metodo.criterio === 'por_aula') {
      return {
        disciplina: d.nome,
        aulas: f?.total_aulas ?? 0,
        faltas: f?.total_faltas ?? 0,
        percentual: f?.frequencia_percentual ?? null,
      }
    }
    // Critério por dia: sem granularidade por disciplina — repete os totais gerais
    return {
      disciplina: d.nome,
      aulas: geral.total_aulas,
      faltas: geral.total_faltas ?? 0,
      percentual: geral.frequencia_percentual,
    }
  })

  return {
    criterio: metodo.criterio,
    frequenciaMinima,
    periodos,
    periodo,
    geral: {
      percentual: geral.frequencia_percentual,
      aulas: geral.total_aulas,
      faltas: geral.total_faltas ?? 0,
    },
    limiteFaltas: Math.floor(((100 - frequenciaMinima) / 100) * geral.total_aulas),
    porDisciplina,
  }
}

// ─── US6 — Horários, Ocorrências e Comunicados ───

export type HorarioPortal = {
  dia_semana: number
  inicio: string
  fim: string
  disciplina: string
  professor: string | null
  intervalo: boolean
}

export async function getHorariosPortal(
  responsavelId: string,
  alunoId: string,
  schoolId?: string
): Promise<{ turma: string; horarios: HorarioPortal[] }> {
  const ctx = await validarVinculoPortal(responsavelId, alunoId, schoolId)
  const [, { data: quadro }] = await Promise.all([
    exigirModuloVisivel(ctx.schoolId, 'horarios'),
    supabase
      .from('quadro_aulas')
      .select('id')
      .eq('turma_id', ctx.turmaId)
      .eq('ativo', true)
      .maybeSingle(),
  ])

  if (!(quadro as { id: string } | null)) return { turma: ctx.turmaNome, horarios: [] }

  const { data: horarios } = await supabase
    .from('quadro_aulas_horarios')
    .select('dia_semana, horario_inicial, horario_final, disciplina_id, professor_id')
    .eq('quadro_aula_id', (quadro as { id: string }).id)
    .eq('ativo', true)
    .order('dia_semana')
    .order('horario_inicial')

  const rows = (horarios || []) as unknown as Array<{
    dia_semana: number
    horario_inicial: string
    horario_final: string
    disciplina_id: string | null
    professor_id: string | null
  }>

  const profIds = [...new Set(rows.map(r => r.professor_id).filter((id): id is string => !!id))]
  const [nomesDisc, profsRes] = await Promise.all([
    mapaNomesDisciplinas(ctx.turmaId),
    profIds.length
      ? supabase.from('people').select('id, nome_completo').in('id', profIds)
      : Promise.resolve({ data: [] as Array<{ id: string; nome_completo: string }> }),
  ])
  const mapaProfs = new Map<string, string>()
  for (const p of (profsRes.data || []) as Array<{ id: string; nome_completo: string }>) {
    mapaProfs.set(p.id, p.nome_completo)
  }

  return {
    turma: ctx.turmaNome,
    horarios: rows.map(r => ({
      dia_semana: r.dia_semana,
      inicio: String(r.horario_inicial).slice(0, 5),
      fim: String(r.horario_final).slice(0, 5),
      disciplina: r.disciplina_id ? nomesDisc.get(r.disciplina_id) || '' : 'Intervalo',
      professor: r.professor_id ? mapaProfs.get(r.professor_id) || null : null,
      intervalo: !r.disciplina_id,
    })),
  }
}

export async function getOcorrenciasPortal(
  responsavelId: string,
  alunoId: string,
  filtro: 'todas' | 'positiva' | 'negativa',
  schoolId?: string
): Promise<OcorrenciaResumo[]> {
  const ctx = await validarVinculoPortal(responsavelId, alunoId, schoolId)
  const [, lista] = await Promise.all([
    exigirModuloVisivel(ctx.schoolId, 'ocorrencias'),
    listarOcorrenciasPortal(ctx, responsavelId, alunoId, filtro, 100),
  ])
  return lista
}

export async function marcarOcorrenciaLida(
  responsavelId: string,
  alunoId: string,
  ocorrenciaId: string,
  schoolId?: string
): Promise<{ ok: true }> {
  const ctx = await validarVinculoPortal(responsavelId, alunoId, schoolId)
  await exigirModuloVisivel(ctx.schoolId, 'ocorrencias')

  const { data: vinc } = await supabase
    .from('ocorrencias_alunos')
    .select('ocorrencia_id, ocorrencias!inner(school_id, apresentar_portal)')
    .eq('ocorrencia_id', ocorrenciaId)
    .eq('aluno_id', alunoId)
    .maybeSingle()

  const v = vinc as unknown as {
    ocorrencia_id: string
    ocorrencias: { school_id: string; apresentar_portal: boolean }
  } | null
  if (!v || v.ocorrencias.school_id !== ctx.schoolId || !v.ocorrencias.apresentar_portal) {
    throw new Error('Acesso negado')
  }

  await supabase
    .from('ocorrencias_leituras')
    .upsert(
      { ocorrencia_id: ocorrenciaId, responsavel_id: responsavelId },
      { onConflict: 'ocorrencia_id,responsavel_id' }
    )

  return { ok: true }
}

export async function getComunicadosPortal(
  responsavelId: string,
  alunoId: string,
  schoolId?: string
): Promise<ComunicadoResumo[]> {
  const ctx = await validarVinculoPortal(responsavelId, alunoId, schoolId)
  const [, lista] = await Promise.all([
    exigirModuloVisivel(ctx.schoolId, 'comunicados'),
    listarComunicadosPortal(ctx, responsavelId, alunoId, 100),
  ])
  return lista
}

export async function marcarComunicadoLido(
  responsavelId: string,
  alunoId: string,
  comunicadoId: string,
  schoolId?: string
): Promise<{ ok: true }> {
  const ctx = await validarVinculoPortal(responsavelId, alunoId, schoolId)
  await exigirModuloVisivel(ctx.schoolId, 'comunicados')

  const { data: comunicado } = await supabase
    .from('comunicados')
    .select('id, escopo, visivel_de, visivel_ate')
    .eq('id', comunicadoId)
    .eq('school_id', ctx.schoolId)
    .maybeSingle()

  const c = comunicado as unknown as {
    id: string
    escopo: { tipo?: string; turma_ids?: string[] } | null
    visivel_de: string | null
    visivel_ate: string | null
  } | null
  if (!c) throw new Error('Acesso negado')

  const agora = Date.now()
  if (c.visivel_de && new Date(c.visivel_de).getTime() > agora) {
    throw new Error('Este comunicado não está mais disponível')
  }
  if (c.visivel_ate && new Date(c.visivel_ate).getTime() < agora) {
    throw new Error('Este comunicado não está mais disponível')
  }

  const esc = c.escopo || { tipo: 'geral' }
  const visivel = esc.tipo !== 'turmas' || (Array.isArray(esc.turma_ids) && esc.turma_ids.includes(ctx.turmaId))
  if (!visivel) throw new Error('Acesso negado')

  await supabase
    .from('comunicados_leituras')
    .upsert(
      { comunicado_id: comunicadoId, responsavel_id: responsavelId },
      { onConflict: 'comunicado_id,responsavel_id' }
    )

  return { ok: true }
}

// ─── Documentos no portal (spec 041) ───
//
// Wrappers que validam vínculo + módulo Documentos + liberação por documento
// e delegam ao motor de Documentos com pessoaId `undefined` (a autorização do
// portal É o vínculo — padrão deste arquivo). Aluno/turma/ano vêm do PortalCtx:
// o cliente nunca informa esses ids (FR-004/FR-006).

export type DocumentoDisponivelPortal = {
  id: string
  titulo: string
  categoria: 'oficial' | 'manual'
}

export async function listarDocumentosDisponiveisPortal(
  responsavelId: string,
  alunoId: string,
  schoolId?: string
): Promise<DocumentoDisponivelPortal[]> {
  const ctx = await validarVinculoPortal(responsavelId, alunoId, schoolId)
  const [, mapa] = await Promise.all([
    exigirModuloVisivel(ctx.schoolId, 'documentos'),
    getDocumentosLiberados(ctx.schoolId),
  ])
  return DOCUMENTOS_PORTAL.filter(d => mapa[d.id] !== false).map(d => ({
    id: d.id,
    titulo: d.titulo,
    categoria: d.categoria,
  }))
}

async function ctxDocumentoPortal(
  responsavelId: string,
  alunoId: string,
  documentoId: string,
  schoolId?: string
): Promise<PortalCtx> {
  const ctx = await validarVinculoPortal(responsavelId, alunoId, schoolId)
  await Promise.all([
    exigirModuloVisivel(ctx.schoolId, 'documentos'),
    exigirDocumentoLiberado(ctx.schoolId, documentoId),
  ])
  return ctx
}

export async function getDadosDeclaracaoPortal(
  responsavelId: string,
  alunoId: string,
  schoolId?: string
): Promise<DadosDeclaracaoMatricula> {
  const ctx = await ctxDocumentoPortal(responsavelId, alunoId, 'declaracao', schoolId)
  return comAutorizacaoPortalDocumentos(() =>
    getDadosDeclaracaoMatricula(alunoId, ctx.anoLetivoId, ctx.schoolId, undefined)
  )
}

export async function getDadosFichaPortal(
  responsavelId: string,
  alunoId: string,
  schoolId?: string
): Promise<DadosFichaIndividual> {
  const ctx = await ctxDocumentoPortal(responsavelId, alunoId, 'ficha', schoolId)
  return comAutorizacaoPortalDocumentos(() =>
    getDadosFichaIndividual(alunoId, ctx.anoLetivoId, ctx.schoolId, undefined)
  )
}

export async function getPeriodosBoletimPortal(
  responsavelId: string,
  alunoId: string,
  schoolId?: string
): Promise<{ periodos: PeriodoBoletim[]; bloqueado: boolean; motivo: string | null }> {
  const ctx = await ctxDocumentoPortal(responsavelId, alunoId, 'boletim', schoolId)
  return comAutorizacaoPortalDocumentos(() =>
    getPeriodosBoletim(alunoId, ctx.anoLetivoId, ctx.schoolId, undefined)
  )
}

export async function getDadosBoletimPortal(
  responsavelId: string,
  alunoId: string,
  periodoOrdem?: number,
  schoolId?: string
): Promise<DadosBoletim> {
  const ctx = await ctxDocumentoPortal(responsavelId, alunoId, 'boletim', schoolId)
  return comAutorizacaoPortalDocumentos(() =>
    getDadosBoletim(alunoId, ctx.anoLetivoId, ctx.schoolId, undefined, periodoOrdem)
  )
}

export async function getDadosHistoricoPortal(
  responsavelId: string,
  alunoId: string,
  schoolId?: string
): Promise<DadosHistoricoEscolar> {
  const ctx = await ctxDocumentoPortal(responsavelId, alunoId, 'historico', schoolId)
  return comAutorizacaoPortalDocumentos(() =>
    getDadosHistoricoEscolar(alunoId, '', ctx.schoolId, undefined)
  )
}
