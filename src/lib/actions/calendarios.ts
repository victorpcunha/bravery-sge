'use server'

import { exigirSessaoInterna } from '@/lib/sessoes/sessao-interna'

import { getSupabaseAdmin } from '@/lib/auth'
import { registrarAuditoria } from '@/lib/auditoria'
import {
  PREFIXO_FERIADO_NACIONAL,
  anosDoIntervalo,
  buscarFeriadosNacionais,
  filtrarPorIntervalo,
  mapearParaEvento,
  type FeriadoNacional,
} from '@/lib/feriados-api'
import {
  MENSAGEM_ANO_NAO_ENCONTRADO,
  MENSAGEM_CRIACAO_STATUS_INVALIDO,
  MENSAGEM_DADOS_INVALIDOS,
  MENSAGEM_ENCERRAMENTO_ANO_NAO_ATIVO,
  MENSAGEM_OPERACAO_NAO_CONCLUIDA,
  MENSAGEM_TRANSICAO_INVALIDA,
  analisarEncerramentoAnoLetivo,
  mensagemBloqueioExclusaoAnoLetivo,
  mensagemResultadoAnoLetivo,
  type AnoLetivoResumo,
  type DependenciaExclusaoAnoLetivo,
  type SituacaoAnoLetivo,
  type TurmaAbertaResumo,
  type TurmaStatusResumo,
} from '@/lib/ano-letivo-regras'
import {
  MENSAGEM_ERRO_CRIACAO_ANO_COM_COPIA,
  normalizarCopiaEtapasRpc,
  type ResumoCopiaEtapas,
} from '@/lib/etapas-copia'
import { validarEscolaDaPessoa } from './perfis'

const supabase = getSupabaseAdmin()

const MODULO_ANOS_LETIVOS = 'Estrutura Acadêmica — Anos Letivos'
const MODULO_ETAPAS = 'Estrutura Acadêmica — Etapas'

export type AnoLetivo = {
  id: string
  school_id: string
  descricao: string
  data_inicio: string
  data_termino: string
  status: 'ativo' | 'planejamento' | 'encerrado'
  created_at: string
  updated_at: string
}

export type ResultadoCriacaoAnoLetivo = {
  ano: AnoLetivo
  copiaEtapas: ResumoCopiaEtapas
}

export type ResultadoPendenciasEncerramento =
  | { ok: true; ano: AnoLetivoResumo }
  | {
      ok: false
      codigo: 'ano_nao_encontrado' | 'ano_nao_ativo' | 'turmas_abertas'
      mensagem: string
      ano?: AnoLetivoResumo
      turmasAbertas: TurmaAbertaResumo[]
    }

export type ResultadoEncerramentoAnoLetivo =
  | { ok: true; ano: AnoLetivo }
  | { ok: false; codigo: 'ano_nao_encontrado' | 'ano_nao_ativo'; mensagem: string }
  | {
      ok: false
      codigo: 'turmas_abertas'
      mensagem: string
      turmasAbertas: TurmaAbertaResumo[]
    }

export type ResultadoExclusaoAnoLetivo =
  | { ok: true }
  | { ok: false; codigo: 'ano_nao_encontrado'; mensagem: string }
  | {
      ok: false
      codigo: 'dependencias'
      mensagem: string
      dependencias: DependenciaExclusaoAnoLetivo[]
    }

type ResumoAnoRpc = { id: string; descricao: string }
type TurmaAbertaRpc = { id: string; nome: string }

type ResultadoRpcAnoLetivo = {
  ok?: boolean
  codigo?: string
  ano?: AnoLetivo
  anterior?: AnoLetivo
  anos_ativos?: ResumoAnoRpc[]
  ano_planejamento?: ResumoAnoRpc
  turmas_abertas?: TurmaAbertaRpc[]
  status_atual?: string
  copia_etapas?: unknown
}

function normalizarResultadoRpc(data: unknown): ResultadoRpcAnoLetivo {
  if (Array.isArray(data)) {
    return (data[0] || {}) as ResultadoRpcAnoLetivo
  }
  return (data || {}) as ResultadoRpcAnoLetivo
}

function resumosAtivosRpc(lista: ResumoAnoRpc[] | undefined): AnoLetivoResumo[] {
  return (lista || []).map((item) => ({
    id: item.id,
    descricao: item.descricao,
    status: 'ativo' as const,
  }))
}

function resumoPlanejamentoRpc(item: ResumoAnoRpc | undefined): AnoLetivoResumo | undefined {
  if (!item) return undefined
  return {
    id: item.id,
    descricao: item.descricao,
    status: 'planejamento',
  }
}

type DependenciaDiretaAno = {
  chave: string
  rotulo: string
  tabela: string
  obrigatoria?: boolean
}

const DEPENDENCIAS_DIRETAS_ANO: DependenciaDiretaAno[] = [
  { chave: 'turmas', rotulo: 'Turmas', tabela: 'turmas', obrigatoria: true },
  { chave: 'matriculas', rotulo: 'Alunos matriculados', tabela: 'academico_matriculas', obrigatoria: true },
  { chave: 'matrizes', rotulo: 'Matrizes curriculares', tabela: 'academico_matrizes_curriculares', obrigatoria: true },
  { chave: 'etapas', rotulo: 'Etapas de ensino', tabela: 'academico_etapas_ensino', obrigatoria: true },
  { chave: 'campos_experiencia', rotulo: 'Campos de experiência', tabela: 'academico_campos_experiencia_catalogo' },
  { chave: 'quadro_aulas', rotulo: 'Quadro de aulas', tabela: 'quadro_aulas', obrigatoria: true },
  { chave: 'planos_ensino', rotulo: 'Planos de ensino', tabela: 'planos_ensino', obrigatoria: true },
  { chave: 'indicadores', rotulo: 'Indicadores de avaliação', tabela: 'indicadores_avaliacao', obrigatoria: true },
  { chave: 'historico_manual', rotulo: 'Histórico manual', tabela: 'historico_manual' },
  { chave: 'faturamento_config', rotulo: 'Configurações de faturamento', tabela: 'faturamento_configuracoes' },
  { chave: 'faturamento_planos', rotulo: 'Planos de faturamento', tabela: 'faturamento_planos' },
  { chave: 'justificativas_periodo', rotulo: 'Justificativas de falta em lote', tabela: 'academico_justificativas_periodo' },
  { chave: 'uniformes', rotulo: 'Entregas de uniformes', tabela: 'academico_uniformes_entregas' },
  { chave: 'comunicados', rotulo: 'Comunicados', tabela: 'comunicados' },
]

type ErroSupabase = { code?: string; message?: string } | null | undefined

function erroRelacaoAusente(error: ErroSupabase): boolean {
  if (!error) return false
  const codigo = String(error.code || '')
  const mensagem = String(error.message || '').toLowerCase()
  return (
    codigo === 'PGRST205'
    || codigo === '42P01'
    || codigo === '42703'
    || mensagem.includes('could not find the table')
    || mensagem.includes('does not exist')
    || mensagem.includes('schema cache')
  )
}

async function contarDependenciaPorColuna(
  tabela: string,
  coluna: string,
  valores: string | string[],
  obrigatoria = false
): Promise<number> {
  const ehLista = Array.isArray(valores)
  const lista = ehLista ? valores : [valores]
  if (lista.length === 0) return 0

  if (!ehLista) {
    const { count, error } = await supabase
      .from(tabela)
      .select('id', { count: 'exact', head: true })
      .eq(coluna, valores as string)
    if (error) {
      if (!obrigatoria && erroRelacaoAusente(error)) return 0
      throw new Error(error.message)
    }
    return count || 0
  }

  let total = 0
  for (let i = 0; i < lista.length; i += 100) {
    const chunk = lista.slice(i, i + 100)
    const { count, error } = await supabase
      .from(tabela)
      .select('id', { count: 'exact', head: true })
      .in(coluna, chunk)
    if (error) {
      if (!obrigatoria && erroRelacaoAusente(error)) continue
      throw new Error(error.message)
    }
    total += count || 0
  }
  return total
}

async function carregarDependenciasExclusaoAnoLetivo(anoId: string): Promise<DependenciaExclusaoAnoLetivo[]> {
  const turmasRes = await supabase
    .from('turmas')
    .select('id')
    .eq('ano_letivo_id', anoId)

  if (turmasRes.error) throw new Error(turmasRes.error.message)
  const turmaIds = ((turmasRes.data || []) as Array<{ id: string }>).map((turma) => turma.id)

  const diretas = await Promise.all(
    DEPENDENCIAS_DIRETAS_ANO.filter((def) => def.chave !== 'turmas').map(async (def) => ({
      chave: def.chave,
      rotulo: def.rotulo,
      quantidade: await contarDependenciaPorColuna(def.tabela, 'ano_letivo_id', anoId, def.obrigatoria === true),
    }))
  )

  const dependencias: DependenciaExclusaoAnoLetivo[] = [
    { chave: 'turmas', rotulo: 'Turmas', quantidade: turmaIds.length },
    ...diretas,
  ]

  if (turmaIds.length > 0) {
    const [freqDia, freqAula, notas, recuperacoes, avaliacoesIndicadores, conselho, diarioPlanos] = await Promise.all([
      contarDependenciaPorColuna('academico_frequencias_dia', 'turma_id', turmaIds),
      contarDependenciaPorColuna('academico_frequencias_aula', 'turma_id', turmaIds),
      contarDependenciaPorColuna('academico_notas', 'turma_id', turmaIds),
      contarDependenciaPorColuna('academico_recuperacoes', 'turma_id', turmaIds),
      contarDependenciaPorColuna('academico_avaliacoes_indicadores', 'turma_id', turmaIds),
      contarDependenciaPorColuna('conselho_classe_resultados', 'turma_id', turmaIds),
      contarDependenciaPorColuna('academico_diario_planos_aplicados', 'turma_id', turmaIds),
    ])

    dependencias.push(
      { chave: 'frequencias', rotulo: 'Lançamentos de frequência', quantidade: freqDia + freqAula },
      { chave: 'notas', rotulo: 'Notas lançadas', quantidade: notas },
      { chave: 'recuperacoes', rotulo: 'Recuperações', quantidade: recuperacoes },
      { chave: 'avaliacoes_indicadores', rotulo: 'Avaliações por indicadores', quantidade: avaliacoesIndicadores },
      { chave: 'conselho_classe', rotulo: 'Conselho de classe', quantidade: conselho },
      { chave: 'diario_planos', rotulo: 'Planos de aula aplicados no diário', quantidade: diarioPlanos },
    )
  }

  return dependencias.filter((d) => d.quantidade > 0)
}

async function avaliarExclusaoAnoLetivo(
  ano: { id: string; school_id: string },
  pessoaId?: string | null
): Promise<ResultadoExclusaoAnoLetivo> {
  await validarEscolaDaPessoa(pessoaId, ano.school_id)
  const dependencias = await carregarDependenciasExclusaoAnoLetivo(ano.id)
  if (dependencias.length > 0) {
    return {
      ok: false,
      codigo: 'dependencias',
      mensagem: mensagemBloqueioExclusaoAnoLetivo(dependencias),
      dependencias,
    }
  }
  return { ok: true }
}

export type Calendario = {
  id: string
  ano_letivo_id: string
  descricao: string
  data_inicio: string
  data_termino: string
  etapas: string[]
  created_at: string
  updated_at: string
}

export type EventoCalendario = {
  id: string
  calendario_id: string
  descricao: string
  tipo: 'dia_letivo' | 'recesso' | 'nao_letivo' | 'periodo_avaliativo'
  data_inicio: string
  data_termino: string
  etapas: string[]
  recorrencia_tipo: 'nao_repete' | 'todos_dias' | 'dias_semana'
  recorrencia_dias: string[]
  created_at: string
  updated_at: string
}

async function registrar(
  acao: 'criar' | 'editar' | 'excluir',
  modulo: string,
  entidade: string,
  entidade_id: string,
  pessoaId: string | null | undefined,
  school_id: string | null | undefined,
  dados_anteriores?: Record<string, unknown> | null,
  dados_novos?: Record<string, unknown> | null
) {
  await registrarAuditoria({
    school_id,
    pessoa_id: pessoaId || null,
    modulo,
    entidade,
    entidade_id,
    acao,
    dados_anteriores: dados_anteriores || null,
    dados_novos: dados_novos || null,
  })
}

async function schoolIdDoAnoLetivo(anoLetivoId: string): Promise<string | null> {
  const { data } = await supabase
    .from('academico_anos_letivos')
    .select('school_id')
    .eq('id', anoLetivoId)
    .maybeSingle()
  return data?.school_id || null
}

async function schoolIdDoCalendario(calendarioId: string): Promise<string | null> {
  const { data } = await supabase
    .from('academico_calendarios')
    .select('ano_letivo_id')
    .eq('id', calendarioId)
    .maybeSingle()
  if (!data?.ano_letivo_id) return null
  return schoolIdDoAnoLetivo(data.ano_letivo_id)
}

// ============================================
// Anos Letivos
// ============================================

export async function getAnosLetivos(schoolId: string | null) {
  await exigirSessaoInterna({ tocarPresenca: false })
  let query = supabase
    .from('academico_anos_letivos')
    .select('*')
    .order('descricao', { ascending: false })

  if (schoolId) query = query.eq('school_id', schoolId)

  const { data, error } = await query

  if (error) throw error
  return data as AnoLetivo[]
}

export async function getAnoLetivo(id: string) {
  await exigirSessaoInterna({ tocarPresenca: false })
  const { data, error } = await supabase
    .from('academico_anos_letivos')
    .select('*')
    .eq('id', id)
    .single()

  if (error) throw error
  return data as AnoLetivo
}

export async function createAnoLetivo(
  ano: Partial<AnoLetivo>,
  pessoaId?: string | null
): Promise<ResultadoCriacaoAnoLetivo> {
  await exigirSessaoInterna({ tocarPresenca: false })

  const status = ano.status ?? 'planejamento'
  if (status !== 'ativo' && status !== 'planejamento') {
    throw new Error(MENSAGEM_CRIACAO_STATUS_INVALIDO)
  }

  const schoolId = ano.school_id
  const descricao = typeof ano.descricao === 'string' ? ano.descricao.trim() : ''
  const dataInicio = ano.data_inicio
  const dataTermino = ano.data_termino
  if (!schoolId || !descricao || !dataInicio || !dataTermino || dataTermino < dataInicio) {
    throw new Error(MENSAGEM_DADOS_INVALIDOS)
  }

  await validarEscolaDaPessoa(pessoaId, schoolId)

  const { data, error } = await supabase.rpc('academico_ano_letivo_criar', {
    p_school_id: schoolId,
    p_descricao: descricao,
    p_data_inicio: dataInicio,
    p_data_termino: dataTermino,
    p_status: status,
  })

  if (error) throw new Error(MENSAGEM_ERRO_CRIACAO_ANO_COM_COPIA)

  const resultado = normalizarResultadoRpc(data)
  if (!resultado.ok) {
    const mensagem = mensagemResultadoAnoLetivo(
      {
        codigo: resultado.codigo,
        anosAtivos: resumosAtivosRpc(resultado.anos_ativos),
        anoPlanejamento: resumoPlanejamentoRpc(resultado.ano_planejamento),
      },
      'criacao'
    )
    throw new Error(mensagem)
  }

  const novo = resultado.ano
  if (!novo) throw new Error(MENSAGEM_OPERACAO_NAO_CONCLUIDA)

  const copiaEtapas = normalizarCopiaEtapasRpc(resultado.copia_etapas)

  await registrar('criar', MODULO_ANOS_LETIVOS, 'academico_anos_letivos', novo.id, pessoaId, novo.school_id, null, novo)

  if (copiaEtapas.etapas.length > 0) {
    await registrarAuditoria({
      school_id: novo.school_id,
      pessoa_id: pessoaId || null,
      modulo: MODULO_ETAPAS,
      entidade: 'academico_etapas_ensino',
      entidade_id: novo.id,
      registro_nome: `Etapas copiadas — ${novo.descricao}`,
      acao: 'criar',
      dados_anteriores: null,
      dados_novos: {
        ano_letivo_id: novo.id,
        ano_letivo: novo.descricao,
        origem_ano_letivo_id: copiaEtapas.origemId,
        origem_ano_letivo: copiaEtapas.origemDescricao,
        etapas: copiaEtapas.etapas,
      },
    })
  }

  return { ano: novo, copiaEtapas }
}

export async function ativarAnoLetivo(id: string, pessoaId?: string | null): Promise<AnoLetivo> {
  await exigirSessaoInterna({ tocarPresenca: false })

  const { data: anterior, error: erroAnterior } = await supabase
    .from('academico_anos_letivos')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (erroAnterior) throw new Error(erroAnterior.message)
  if (!anterior) throw new Error(MENSAGEM_ANO_NAO_ENCONTRADO)

  await validarEscolaDaPessoa(pessoaId, anterior.school_id)

  const { data, error } = await supabase.rpc('academico_ano_letivo_ativar', {
    p_id: id,
  })

  if (error) throw new Error(error.message)

  const resultado = normalizarResultadoRpc(data)
  if (!resultado.ok) {
    const mensagem = mensagemResultadoAnoLetivo(
      {
        codigo: resultado.codigo,
        anosAtivos: resumosAtivosRpc(resultado.anos_ativos),
        statusAtual: resultado.status_atual,
      },
      'ativacao'
    )
    throw new Error(mensagem)
  }

  const atualizado = resultado.ano
  if (!atualizado) throw new Error(MENSAGEM_OPERACAO_NAO_CONCLUIDA)

  await registrar(
    'editar',
    MODULO_ANOS_LETIVOS,
    'academico_anos_letivos',
    id,
    pessoaId,
    atualizado.school_id,
    resultado.anterior || anterior,
    atualizado
  )
  return atualizado
}

export async function getPendenciasEncerramentoAnoLetivo(
  id: string,
  pessoaId?: string | null
): Promise<ResultadoPendenciasEncerramento> {
  await exigirSessaoInterna({ tocarPresenca: false })

  const [anoRes, turmasRes] = await Promise.all([
    supabase
      .from('academico_anos_letivos')
      .select('id, school_id, descricao, status')
      .eq('id', id)
      .maybeSingle(),
    supabase
      .from('turmas')
      .select('id, nome, fechada')
      .eq('ano_letivo_id', id)
      .order('nome', { ascending: true }),
  ])

  if (anoRes.error) throw new Error(anoRes.error.message)
  if (turmasRes.error) throw new Error(turmasRes.error.message)

  const ano = anoRes.data
  if (!ano) {
    return {
      ok: false,
      codigo: 'ano_nao_encontrado',
      mensagem: MENSAGEM_ANO_NAO_ENCONTRADO,
      turmasAbertas: [],
    }
  }

  await validarEscolaDaPessoa(pessoaId, ano.school_id)

  const resumo: AnoLetivoResumo = {
    id: ano.id,
    descricao: ano.descricao,
    status: ano.status as SituacaoAnoLetivo,
  }

  const analise = analisarEncerramentoAnoLetivo({
    ano: resumo,
    turmas: (turmasRes.data || []) as TurmaStatusResumo[],
  })

  if (analise.ok) {
    return { ok: true, ano: resumo }
  }

  return {
    ok: false,
    codigo: analise.codigo,
    mensagem: analise.mensagem,
    ano: resumo,
    turmasAbertas: analise.turmasAbertas,
  }
}

export async function encerrarAnoLetivo(
  id: string,
  pessoaId?: string | null
): Promise<ResultadoEncerramentoAnoLetivo> {
  await exigirSessaoInterna({ tocarPresenca: false })

  const { data: anterior, error: erroAnterior } = await supabase
    .from('academico_anos_letivos')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (erroAnterior) throw new Error(erroAnterior.message)
  if (!anterior) {
    return {
      ok: false,
      codigo: 'ano_nao_encontrado',
      mensagem: MENSAGEM_ANO_NAO_ENCONTRADO,
    }
  }

  await validarEscolaDaPessoa(pessoaId, anterior.school_id)

  const { data, error } = await supabase.rpc('academico_ano_letivo_encerrar', {
    p_id: id,
  })

  if (error) throw new Error(error.message)

  const resultado = normalizarResultadoRpc(data)
  if (!resultado.ok) {
    if (resultado.codigo === 'turmas_abertas') {
      const turmasAbertas: TurmaAbertaResumo[] = (resultado.turmas_abertas || []).map((turma) => ({
        id: turma.id,
        nome: turma.nome,
      }))
      const mensagem = mensagemResultadoAnoLetivo({ codigo: 'turmas_abertas', turmasAbertas }, 'encerramento')
      return {
        ok: false,
        codigo: 'turmas_abertas',
        mensagem,
        turmasAbertas,
      }
    }
    if (resultado.codigo === 'ano_nao_ativo') {
      return {
        ok: false,
        codigo: 'ano_nao_ativo',
        mensagem: MENSAGEM_ENCERRAMENTO_ANO_NAO_ATIVO,
      }
    }
    if (resultado.codigo === 'ano_nao_encontrado') {
      return {
        ok: false,
        codigo: 'ano_nao_encontrado',
        mensagem: MENSAGEM_ANO_NAO_ENCONTRADO,
      }
    }
    throw new Error(mensagemResultadoAnoLetivo({ codigo: resultado.codigo }, 'encerramento'))
  }

  const atualizado = resultado.ano
  if (!atualizado) throw new Error(MENSAGEM_OPERACAO_NAO_CONCLUIDA)

  await registrar(
    'editar',
    MODULO_ANOS_LETIVOS,
    'academico_anos_letivos',
    id,
    pessoaId,
    atualizado.school_id,
    resultado.anterior || anterior,
    atualizado
  )

  return { ok: true, ano: atualizado }
}

export async function updateAnoLetivo(
  id: string,
  ano: Partial<AnoLetivo>,
  pessoaId?: string | null
): Promise<AnoLetivo> {
  await exigirSessaoInterna({ tocarPresenca: false })

  const { data: anterior, error: erroAnterior } = await supabase
    .from('academico_anos_letivos')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (erroAnterior) throw new Error(erroAnterior.message)
  if (!anterior) throw new Error(MENSAGEM_ANO_NAO_ENCONTRADO)

  await validarEscolaDaPessoa(pessoaId, anterior.school_id)

  const novoStatus = ano.status
  if (novoStatus !== undefined && novoStatus !== anterior.status) {
    if (novoStatus === 'ativo') {
      return ativarAnoLetivo(id, pessoaId)
    }

    if (novoStatus === 'encerrado') {
      const resultado = await encerrarAnoLetivo(id, pessoaId)
      if (resultado.ok) return resultado.ano
      if (resultado.codigo === 'turmas_abertas' && resultado.turmasAbertas.length > 0) {
        const nomes = resultado.turmasAbertas.map((turma) => turma.nome).join(', ')
        throw new Error(`${resultado.mensagem} Turmas abertas: ${nomes}.`)
      }
      throw new Error(resultado.mensagem)
    }

    if (novoStatus === 'planejamento') {
      if (anterior.status === 'planejamento') return anterior
      if (anterior.status !== 'encerrado') {
        throw new Error(MENSAGEM_TRANSICAO_INVALIDA)
      }

      const { data: outroPlanejamento, error: erroPlanejamento } = await supabase
        .from('academico_anos_letivos')
        .select('id, descricao')
        .eq('school_id', anterior.school_id)
        .eq('status', 'planejamento')
        .neq('id', id)
        .limit(1)
        .maybeSingle()

      if (erroPlanejamento) throw new Error(erroPlanejamento.message)
      if (outroPlanejamento) {
        throw new Error(
          `Já existe um ano letivo em planejamento (${outroPlanejamento.descricao}). Ative-o ou exclua-o antes de criar outro.`
        )
      }

      const { data, error } = await supabase
        .from('academico_anos_letivos')
        .update({ status: 'planejamento' })
        .eq('id', id)
        .select()
        .single()

      if (error) throw new Error(error.message)

      await registrar('editar', MODULO_ANOS_LETIVOS, 'academico_anos_letivos', id, pessoaId, data.school_id, anterior, data)
      return data as AnoLetivo
    }

    throw new Error(MENSAGEM_TRANSICAO_INVALIDA)
  }

  const { data, error } = await supabase
    .from('academico_anos_letivos')
    .update(ano)
    .eq('id', id)
    .select()
    .single()

  if (error) throw new Error(error.message)

  await registrar('editar', MODULO_ANOS_LETIVOS, 'academico_anos_letivos', id, pessoaId, data.school_id, anterior, data)
  return data as AnoLetivo
}

export async function getPendenciasExclusaoAnoLetivo(
  id: string,
  pessoaId?: string | null
): Promise<ResultadoExclusaoAnoLetivo> {
  await exigirSessaoInterna({ tocarPresenca: false })

  const { data: ano, error } = await supabase
    .from('academico_anos_letivos')
    .select('id, school_id')
    .eq('id', id)
    .maybeSingle()

  if (error) throw new Error(error.message)
  if (!ano) {
    return { ok: false, codigo: 'ano_nao_encontrado', mensagem: MENSAGEM_ANO_NAO_ENCONTRADO }
  }

  return avaliarExclusaoAnoLetivo(ano, pessoaId)
}

export async function deleteAnoLetivo(
  id: string,
  pessoaId?: string | null
): Promise<ResultadoExclusaoAnoLetivo> {
  await exigirSessaoInterna({ tocarPresenca: false })

  const { data: anterior, error: erroAnterior } = await supabase
    .from('academico_anos_letivos')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (erroAnterior) throw new Error(erroAnterior.message)
  if (!anterior) {
    return { ok: false, codigo: 'ano_nao_encontrado', mensagem: MENSAGEM_ANO_NAO_ENCONTRADO }
  }

  const avaliacao = await avaliarExclusaoAnoLetivo(anterior, pessoaId)
  if (!avaliacao.ok) return avaliacao

  const { error } = await supabase
    .from('academico_anos_letivos')
    .delete()
    .eq('id', id)

  if (error) {
    if (error.code === '23503') {
      const dependencias = await carregarDependenciasExclusaoAnoLetivo(id)
      return {
        ok: false,
        codigo: 'dependencias',
        mensagem: mensagemBloqueioExclusaoAnoLetivo(dependencias),
        dependencias,
      }
    }
    throw new Error(error.message)
  }

  await registrar('excluir', MODULO_ANOS_LETIVOS, 'academico_anos_letivos', id, pessoaId, anterior.school_id, anterior, null)
  return { ok: true }
}

// ============================================
// Calendários
// ============================================

export async function getCalendarios(anoLetivoId: string) {
  await exigirSessaoInterna({ tocarPresenca: false })
  const { data, error } = await supabase
    .from('academico_calendarios')
    .select('*')
    .eq('ano_letivo_id', anoLetivoId)
    .order('descricao', { ascending: true })

  if (error) throw error
  return data as Calendario[]
}

export async function createCalendario(calendario: Partial<Calendario>, pessoaId?: string | null) {
  await exigirSessaoInterna({ tocarPresenca: false })
  const { data, error } = await supabase
    .from('academico_calendarios')
    .insert(calendario)
    .select()
    .single()

  if (error) throw error

  const schoolId = await schoolIdDoAnoLetivo(data.ano_letivo_id)
  await registrar('criar', 'Estrutura Acadêmica — Calendários', 'academico_calendarios', data.id, pessoaId, schoolId, null, data)

  const feriados = await semearFeriados(
    { id: data.id, data_inicio: data.data_inicio, data_termino: data.data_termino },
    pessoaId,
    schoolId,
    null
  )
  return { calendario: data as Calendario, feriados }
}

export type ResultadoSemeadura = { inseridos: number; ignorados: number; erro?: string }

type Intervalo = { inicio: string; fim: string }

function normalizarDia(valor: string): string {
  return valor.split('T')[0]
}

function intervalosSobrepostos(inicioA: string, fimA: string, inicioB: string, fimB: string): boolean {
  return normalizarDia(inicioA) <= normalizarDia(fimB) && normalizarDia(inicioB) <= normalizarDia(fimA)
}

const TIPOS_BLOQUEADORES = ['recesso', 'nao_letivo', 'dia_letivo']

/**
 * Semeia feriados nacionais como eventos `recesso` no calendário.
 * Best-effort: falha da fonte nunca lança — retorna `erro` e o calendário segue persistido.
 * Leitura nunca toca a API: tudo é lido/escrito em `academico_calendario_eventos`.
 */
async function semearFeriados(
  calendario: { id: string; data_inicio: string; data_termino: string },
  pessoaId: string | null | undefined,
  schoolId: string | null,
  somenteForaDe: Intervalo | null
): Promise<ResultadoSemeadura> {
  const inicio = normalizarDia(calendario.data_inicio)
  const fim = normalizarDia(calendario.data_termino)

  let todos: FeriadoNacional[] = []
  try {
    const porAno = await Promise.all(
      anosDoIntervalo(inicio, fim).map(ano => buscarFeriadosNacionais(ano))
    )
    todos = porAno.flat()
  } catch {
    return { inseridos: 0, ignorados: 0, erro: 'falha-fonte' }
  }

  const { data: existentes } = await supabase
    .from('academico_calendario_eventos')
    .select('descricao, tipo, data_inicio, data_termino')
    .eq('calendario_id', calendario.id)

  const eventos = existentes || []
  let inseridos = 0
  let ignorados = 0

  for (const feriado of filtrarPorIntervalo(todos, inicio, fim)) {
    if (somenteForaDe && feriado.date >= somenteForaDe.inicio && feriado.date <= somenteForaDe.fim) {
      ignorados++
      continue
    }
    const bloqueado = eventos.some(
      e => TIPOS_BLOQUEADORES.includes(e.tipo) &&
        intervalosSobrepostos(e.data_inicio, e.data_termino, feriado.date, feriado.date)
    )
    if (bloqueado) {
      ignorados++
      continue
    }
    const { data, error } = await supabase
      .from('academico_calendario_eventos')
      .insert(mapearParaEvento(feriado, calendario.id))
      .select()
      .single()
    if (error || !data) {
      return { inseridos, ignorados, erro: 'falha-banco' }
    }
    eventos.push({ descricao: data.descricao, tipo: data.tipo, data_inicio: data.data_inicio, data_termino: data.data_termino })
    await registrar('criar', 'Estrutura Acadêmica — Calendários', 'academico_calendario_eventos', data.id, pessoaId, schoolId, null, data)
    inseridos++
  }

  return { inseridos, ignorados }
}

async function temFeriadoSemeado(calendarioId: string): Promise<boolean> {
  const { count } = await supabase
    .from('academico_calendario_eventos')
    .select('id', { count: 'exact', head: true })
    .eq('calendario_id', calendarioId)
    .like('descricao', `${PREFIXO_FERIADO_NACIONAL}%`)
  return (count || 0) > 0
}

export async function updateCalendario(id: string, calendario: Partial<Calendario>, pessoaId?: string | null) {
  await exigirSessaoInterna({ tocarPresenca: false })
  const { data: anterior } = await supabase
    .from('academico_calendarios')
    .select('*')
    .eq('id', id)
    .single()

  const { data, error } = await supabase
    .from('academico_calendarios')
    .update(calendario)
    .eq('id', id)
    .select()
    .single()

  if (error) throw error

  const schoolId = data.ano_letivo_id ? await schoolIdDoAnoLetivo(data.ano_letivo_id) : null
  await registrar('editar', 'Estrutura Acadêmica — Calendários', 'academico_calendarios', id, pessoaId, schoolId, anterior, data)

  const semeado = await temFeriadoSemeado(id)
  const somenteForaDe = semeado && anterior?.data_inicio && anterior?.data_termino
    ? { inicio: normalizarDia(anterior.data_inicio), fim: normalizarDia(anterior.data_termino) }
    : null
  const feriados = await semearFeriados(
    { id, data_inicio: data.data_inicio, data_termino: data.data_termino },
    pessoaId,
    schoolId,
    somenteForaDe
  )
  return { calendario: data as Calendario, feriados }
}

export async function deleteCalendario(id: string, pessoaId?: string | null) {
  await exigirSessaoInterna({ tocarPresenca: false })
  const { data: anterior } = await supabase
    .from('academico_calendarios')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  const { error } = await supabase
    .from('academico_calendarios')
    .delete()
    .eq('id', id)

  if (error) throw error

  const schoolId = anterior?.ano_letivo_id ? await schoolIdDoAnoLetivo(anterior.ano_letivo_id) : null
  await registrar('excluir', 'Estrutura Acadêmica — Calendários', 'academico_calendarios', id, pessoaId, schoolId, anterior, null)
}

// ============================================
// Eventos do Calendário
// ============================================

export async function getEventos(calendarioId: string) {
  await exigirSessaoInterna({ tocarPresenca: false })
  const { data, error } = await supabase
    .from('academico_calendario_eventos')
    .select('*')
    .eq('calendario_id', calendarioId)
    .order('data_inicio', { ascending: true })

  if (error) throw error
  return data as EventoCalendario[]
}

export async function createEvento(evento: Partial<EventoCalendario>, pessoaId?: string | null) {
  await exigirSessaoInterna({ tocarPresenca: false })
  const { data, error } = await supabase
    .from('academico_calendario_eventos')
    .insert(evento)
    .select()
    .single()

  if (error) throw error

  const schoolId = evento.calendario_id ? await schoolIdDoCalendario(evento.calendario_id) : null
  await registrar('criar', 'Estrutura Acadêmica — Calendários', 'academico_calendario_eventos', data.id, pessoaId, schoolId, null, data)
  return data as EventoCalendario
}

export async function updateEvento(id: string, evento: Partial<EventoCalendario>, pessoaId?: string | null) {
  await exigirSessaoInterna({ tocarPresenca: false })
  const { data: anterior } = await supabase
    .from('academico_calendario_eventos')
    .select('*')
    .eq('id', id)
    .single()

  const { data, error } = await supabase
    .from('academico_calendario_eventos')
    .update(evento)
    .eq('id', id)
    .select()
    .single()

  if (error) throw error

  const schoolId = data.calendario_id ? await schoolIdDoCalendario(data.calendario_id) : null
  await registrar('editar', 'Estrutura Acadêmica — Calendários', 'academico_calendario_eventos', id, pessoaId, schoolId, anterior, data)
  return data as EventoCalendario
}

export async function deleteEvento(id: string, pessoaId?: string | null) {
  await exigirSessaoInterna({ tocarPresenca: false })
  const { data: anterior } = await supabase
    .from('academico_calendario_eventos')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  const { error } = await supabase
    .from('academico_calendario_eventos')
    .delete()
    .eq('id', id)

  if (error) throw error

  const schoolId = anterior?.calendario_id ? await schoolIdDoCalendario(anterior.calendario_id) : null
  await registrar('excluir', 'Estrutura Acadêmica — Calendários', 'academico_calendario_eventos', id, pessoaId, schoolId, anterior, null)
}