'use server'

import { getSupabaseAdmin } from '@/lib/auth'
import { registrarAuditoria, registrarAuditoriaAgregada } from '@/lib/auditoria'
import {
  ajustarVencimentoPrimeiraParcela,
  anoDeDataISO,
  calcularVencimento,
  classificarTipoCobranca,
  filtrarParcelasCobrancas,
  gerarCompetencias,
  hojeISO,
  mesDeDataISO,
  resolverConfiguracao,
  situacaoDerivadaParcela,
} from '@/lib/faturamento-calculo'
import { classificarTurma, validarPlanoMatricula } from '@/lib/matriculas-regras'
import type {
  Abrangencia,
  AlunoSemResponsavelFinanceiro,
  CobrancaAntecipadaResumo,
  ConfigInput,
  DescontoInfo,
  FiltroAsaasSituacao,
  FiltroSituacaoCobranca,
  FiltroTipoCobranca,
  ParcelaFinanceira,
  ResumoGeracao,
  ResultadoLote,
  ResumoGeracaoAutomatica,
  StatusSincronizacaoAsaas,
  TipoCobranca,
} from '@/lib/faturamento-tipos'
import { gerarPlanosAutomaticos } from '@/lib/faturamento-automatico'
import { enfileirarCobrancasAutomaticas } from '@/lib/asaas-fila'
import {
  cancelarGruposAtivosDasMensalidades,
  cancelarGruposAtivosDoPlano,
  listarGruposAtivosDoPlano,
} from '@/lib/faturamento-grupos'
import {
  obterResponsavelFinanceiroAtivo,
  obterEstadosSincronizacaoAsaas,
  enfileirarOperacaoAsaas,
  executarOperacaoAsaas,
} from '@/lib/asaas-integracao'
import { obterConfigAsaas } from '@/lib/asaas'
import {
  STATUS_ASAAS_ESTORNO_CHARGEBACK,
  rotuloSincronizacaoAsaas,
  statusPermiteAtualizarOuCancelar,
  statusProblematicoEstornoChargeback,
} from '@/lib/asaas-status'

const supabase = getSupabaseAdmin()

const FAT_RECURSO_COBRANCAS = 'faturamento.cobrancas'
const FAT_RECURSO_CONFIG = 'faturamento.configuracao'

async function exigirPermissao(
  pessoaId: string | null | undefined,
  recurso: string,
  acao: 'visualizar' | 'criar' | 'editar' | 'excluir'
) {
  const { validarPermissaoEstrita } = await import('./perfis')
  await validarPermissaoEstrita(pessoaId || '', recurso, acao)
}

async function auditarFaturamento(
  acao: 'criar' | 'editar' | 'excluir',
  entidade: string,
  entidade_id: string,
  pessoaId: string | null | undefined,
  school_id: string | null | undefined,
  registro_nome?: string | null,
  dados_anteriores?: Record<string, unknown> | null,
  dados_novos?: Record<string, unknown> | null
) {
  await registrarAuditoria({
    school_id,
    pessoa_id: pessoaId || null,
    modulo: 'Faturamento',
    entidade,
    entidade_id,
    registro_nome: registro_nome || null,
    acao,
    dados_anteriores: dados_anteriores || null,
    dados_novos: dados_novos || null,
  })
}

async function auditarFaturamentoMassa(
  pessoaId: string | null | undefined,
  school_id: string | null | undefined,
  entidade: string,
  resumo: Record<string, unknown> & { quantidade?: number }
) {
  await registrarAuditoriaAgregada({
    school_id,
    pessoa_id: pessoaId || null,
    modulo: 'Faturamento',
    entidade,
    resumo,
  })
}

async function nomeMatricula(matriculaId: string): Promise<{ aluno_nome: string | null; school_id: string | null }> {
  const { data } = await supabase
    .from('academico_matriculas')
    .select('school_id, people:aluno_id(nome_completo)')
    .eq('id', matriculaId)
    .maybeSingle()
  const people = (data as unknown as { people?: { nome_completo?: string } | null })?.people
  return {
    aluno_nome: people?.nome_completo || null,
    school_id: (data as { school_id?: string } | null)?.school_id || null,
  }
}

export { exigirPermissao, auditarFaturamento, auditarFaturamentoMassa, nomeMatricula }

async function resolverAmbienteMensalidade(
  mensalidade: any,
  schoolId: string
): Promise<'sandbox' | 'producao' | null> {
  if (mensalidade?.asaas_ambiente === 'producao') return 'producao'
  if (mensalidade?.asaas_ambiente === 'sandbox') return 'sandbox'
  try {
    return obterConfigAsaas(schoolId).ambiente
  } catch {
    return null
  }
}

async function enfileirarEProcessarOperacao(input: {
  schoolId: string
  mensalidadeId?: string | null
  planoId?: string | null
  ambiente: 'sandbox' | 'producao'
  acao: 'enviar' | 'atualizar' | 'cancelar'
  payload: Record<string, unknown>
  pessoaId?: string | null
}) {
  try {
    const operacao = await enfileirarOperacaoAsaas({
      schoolId: input.schoolId,
      mensalidadeId: input.mensalidadeId ?? null,
      planoId: input.planoId ?? null,
      ambiente: input.ambiente,
      acao: input.acao,
      payload: input.payload,
    })
    if (operacao.situacao !== 'concluida') {
      await executarOperacaoAsaas(operacao, input.pessoaId || null)
    }
  } catch {
    // A falha de sincronização não desfaz a operação local; a operação fica registrada quando possível
  }
}

async function sincronizarCancelamentoExterno(
  mensalidade: any,
  schoolId: string | null | undefined,
  planoId: string | null | undefined,
  motivo: string,
  pessoaId?: string | null,
  alunoNome?: string | null
) {
  if (!schoolId || !mensalidade?.asaas_payment_id) return
  if (!statusPermiteAtualizarOuCancelar(mensalidade.asaas_status)) return
  const ambiente = await resolverAmbienteMensalidade(mensalidade, schoolId)
  if (!ambiente) return
  await enfileirarEProcessarOperacao({
    schoolId,
    mensalidadeId: mensalidade.asaas_payment_id && !mensalidade.__removida ? mensalidade.id : null,
    planoId: mensalidade.__removida ? null : planoId || null,
    ambiente,
    acao: 'cancelar',
    payload: {
      mensalidade_id: mensalidade.id,
      plano_id: planoId || null,
      asaas_payment_id: mensalidade.asaas_payment_id,
      aluno_nome: alunoNome || null,
      motivo,
    },
    pessoaId,
  })
}

// ------- Configuração de Faturamento (US5) -------

export type ConfiguracaoRow = {
  id: string
  school_id: string
  ano_letivo_id: string
  titulo: string | null
  etapa_ids: string[] | null
  valor_mensalidade: number
  dia_vencimento: number
  mes_inicial: number
  mes_final: number
  ativo: boolean
}

export type ConfigFormInput = ConfigInput & { id?: string }

export async function getEtapasEnsino(schoolId: string | null, anoLetivoId?: string | null) {
  let query = supabase
    .from('academico_etapas_ensino')
    .select('id, etapa_codigo, etapa_nome')
    .eq('ativa', true)
    .order('etapa_codigo')
  if (schoolId) query = query.eq('school_id', schoolId)
  if (anoLetivoId) query = query.eq('ano_letivo_id', anoLetivoId)
  const { data, error } = await query
  if (error) throw new Error('Não foi possível carregar as etapas de ensino')
  return (data || []) as { id: string; etapa_codigo: number; etapa_nome: string }[]
}

export async function getConfiguracoes(schoolId: string, anoLetivoId: string) {
  const { data, error } = await supabase
    .from('faturamento_configuracoes')
    .select('*')
    .eq('school_id', schoolId)
    .eq('ano_letivo_id', anoLetivoId)
    .eq('ativo', true)
    .order('created_at', { ascending: true })
  if (error) throw new Error('Não foi possível carregar as configurações de faturamento')
  return (data || []) as ConfiguracaoRow[]
}

function validarConfigInput(input: ConfigInput) {
  if (!input.ano_letivo_id) throw new Error('Selecione o ano letivo')
  if (!input.titulo || !input.titulo.trim()) throw new Error('Informe um título para identificar a configuração')
  if (input.titulo.trim().length > 120) throw new Error('Título deve ter no máximo 120 caracteres')
  if (!(input.valor_mensalidade > 0)) throw new Error('Informe um valor de mensalidade maior que zero')
  if (!Number.isInteger(input.dia_vencimento) || input.dia_vencimento < 1 || input.dia_vencimento > 31) {
    throw new Error('Dia de vencimento deve estar entre 1 e 31')
  }
  if (!Number.isInteger(input.mes_inicial) || input.mes_inicial < 1 || input.mes_inicial > 12) {
    throw new Error('Mês inicial inválido')
  }
  if (!Number.isInteger(input.mes_final) || input.mes_final < 1 || input.mes_final > 12) {
    throw new Error('Mês final inválido')
  }
  if (input.mes_final < input.mes_inicial) throw new Error('Mês final deve ser maior ou igual ao mês inicial')
}

async function gerarResumoAutomaticoConfiguracao(
  schoolId: string,
  anoLetivoId: string,
  pessoaId?: string | null
): Promise<ResumoGeracaoAutomatica> {
  try {
    const r = await gerarPlanosAutomaticos({
      schoolId,
      anoLetivoId,
      pessoaId,
      origem: 'geracao_automatica_configuracao',
    })
    return {
      planosCriados: r.planosCriados,
      mensalidadesCriadas: r.mensalidadesCriadas,
      preservados: r.preservados,
      naoAfetadas: r.naoAfetadas,
      semResponsavel: r.semResponsavel,
      inconsistencias: r.inconsistencias,
      cobrancasEnfileiradas: r.cobrancasEnfileiradas,
    }
  } catch (e) {
    return {
      planosCriados: 0,
      mensalidadesCriadas: 0,
      preservados: 0,
      naoAfetadas: 0,
      semResponsavel: 0,
      inconsistencias: [],
      cobrancasEnfileiradas: 0,
      falha: e instanceof Error ? e.message : 'Não foi possível gerar os planos automaticamente',
    }
  }
}

export async function salvarConfiguracao(
  schoolId: string,
  input: ConfigFormInput,
  pessoaId?: string | null
) {
  await exigirPermissao(pessoaId, FAT_RECURSO_CONFIG, input.id ? 'editar' : 'criar')
  validarConfigInput(input)

  const novasEtapas = input.etapa_ids && input.etapa_ids.length > 0 ? input.etapa_ids : null
  const { data: outrasConfigs } = await supabase
    .from('faturamento_configuracoes')
    .select('id, titulo, etapa_ids')
    .eq('school_id', schoolId)
    .eq('ano_letivo_id', input.ano_letivo_id)
    .eq('ativo', true)
  for (const outra of (outrasConfigs || []) as Array<{ id: string; titulo?: string | null; etapa_ids?: string[] | null }>) {
    if (input.id && outra.id === input.id) continue
    const etapasOutra = outra.etapa_ids && outra.etapa_ids.length > 0 ? outra.etapa_ids : null
    if (novasEtapas === null && etapasOutra === null) {
      throw new Error('Já existe uma configuração Padrão geral para este ano letivo. Edite-a ou selecione etapas específicas.')
    }
    if (novasEtapas && etapasOutra) {
      const conflito = novasEtapas.filter((id) => etapasOutra.includes(id))
      if (conflito.length > 0) {
        throw new Error(
          `As etapas selecionadas já possuem configuração de faturamento neste ano letivo${outra.titulo ? ` (${outra.titulo})` : ''}. Remova essas etapas ou edite a configuração existente.`
        )
      }
    }
  }

  const payload = {
    school_id: schoolId,
    ano_letivo_id: input.ano_letivo_id,
    titulo: input.titulo.trim(),
    etapa_ids: input.etapa_ids && input.etapa_ids.length > 0 ? input.etapa_ids : null,
    valor_mensalidade: input.valor_mensalidade,
    dia_vencimento: input.dia_vencimento,
    mes_inicial: input.mes_inicial,
    mes_final: input.mes_final,
  }

  if (input.id) {
    const { data: anterior } = await supabase
      .from('faturamento_configuracoes')
      .select('*')
      .eq('id', input.id)
      .eq('school_id', schoolId)
      .maybeSingle()
    if (!anterior) throw new Error('Configuração não encontrada')
    const { data, error } = await supabase
      .from('faturamento_configuracoes')
      .update(payload)
      .eq('id', input.id)
      .select()
      .single()
    if (error) throw new Error('Não foi possível salvar a configuração')
    await auditarFaturamento('editar', 'faturamento_configuracoes', data.id, pessoaId, schoolId, data.titulo || `Configuração ${data.mes_inicial}–${data.mes_final}`, anterior, data)
    const geracao_automatica = await gerarResumoAutomaticoConfiguracao(schoolId, input.ano_letivo_id, pessoaId)
    return { ...(data as ConfiguracaoRow), geracao_automatica }
  }

  const { data, error } = await supabase
    .from('faturamento_configuracoes')
    .insert(payload)
    .select()
    .single()
  if (error) throw new Error('Não foi possível salvar a configuração')
  await auditarFaturamento('criar', 'faturamento_configuracoes', data.id, pessoaId, schoolId, data.titulo || `Configuração ${data.mes_inicial}–${data.mes_final}`, null, data)
  const geracao_automatica = await gerarResumoAutomaticoConfiguracao(schoolId, input.ano_letivo_id, pessoaId)
  return { ...(data as ConfiguracaoRow), geracao_automatica }
}

export async function excluirConfiguracao(id: string, schoolId: string, pessoaId?: string | null) {
  await exigirPermissao(pessoaId, FAT_RECURSO_CONFIG, 'excluir')
  const { data: anterior } = await supabase
    .from('faturamento_configuracoes')
    .select('*')
    .eq('id', id)
    .eq('school_id', schoolId)
    .maybeSingle()
  if (!anterior) throw new Error('Configuração não encontrada')
  const { error } = await supabase
    .from('faturamento_configuracoes')
    .delete()
    .eq('id', id)
  if (error) throw new Error('Não foi possível excluir a configuração')
  await auditarFaturamento('excluir', 'faturamento_configuracoes', id, pessoaId, schoolId, 'Configuração excluída', anterior, null)
}

// ------- Geração em massa (US1) -------

type MatriculaElegivel = {
  id: string
  aluno_id: string
  turma_id: string
  etapa_ensino_id: string
  data_matricula: string
  aluno_nome: string
}

async function carregarMatriculasElegiveis(
  schoolId: string,
  abrangencia: Abrangencia
): Promise<MatriculaElegivel[]> {
  let query = supabase
    .from('academico_matriculas')
    .select('id, aluno_id, turma_id, etapa_ensino_id, data_matricula, aluno:aluno_id(nome_completo), turma:turma_id(tipos_turma)')
    .eq('school_id', schoolId)
    .eq('ano_letivo_id', abrangencia.anoLetivoId)
    .eq('ativo', true)
    .eq('situacao', 'Ativo')

  if (abrangencia.turmaId) query = query.eq('turma_id', abrangencia.turmaId)
  if (abrangencia.etapaId) query = query.eq('etapa_ensino_id', abrangencia.etapaId)
  if (abrangencia.matriculaIds && abrangencia.matriculaIds.length > 0) {
    query = query.in('id', abrangencia.matriculaIds)
  }

  const { data, error } = await query
  if (error) throw new Error('Não foi possível carregar as matrículas elegíveis')
  return ((data || []) as any[])
    .filter((m) => {
      const categoria = classificarTurma(m.turma?.tipos_turma)
      return categoria !== 'aee' && categoria !== 'complementar'
    })
    .map(m => ({
      id: m.id,
      aluno_id: m.aluno_id,
      turma_id: m.turma_id,
      etapa_ensino_id: m.etapa_ensino_id,
      data_matricula: (m.data_matricula || '').slice(0, 10),
      aluno_nome: m.aluno?.nome_completo || 'Aluno',
    }))
}

async function carregarResponsaveisPrincipais(alunoIds: string[]): Promise<Record<string, string>> {
  const mapa: Record<string, string> = {}
  if (alunoIds.length === 0) return mapa
  const { data } = await supabase
    .from('responsavel_alunos')
    .select('aluno_id, responsavel_id, responsavel_financeiro, responsavel:responsavel_id(ativo)')
    .in('aluno_id', alunoIds)
    .eq('responsavel_financeiro', true)
  for (const v of (data || []) as any[]) {
    if (v.responsavel?.ativo === false) continue
    mapa[v.aluno_id] = v.responsavel_id
  }
  return mapa
}

type PlanoSimulado = {
  matricula: MatriculaElegivel
  configId: string | null
  valor: number
  dia: number
  mesInicial: number
  mesFinal: number
  responsavelId: string | null
}

async function resolverPlanos(
  schoolId: string,
  abrangencia: Abrangencia,
  overrides?: Partial<ConfigInput>
): Promise<{
  simulados: PlanoSimulado[]
  jaConfiguradas: number
  inconsistentes: ResumoGeracao['inconsistentes']
  naoAfetadas: number
}> {
  const matriculas = await carregarMatriculasElegiveis(schoolId, abrangencia)
  const configs = await getConfiguracoes(schoolId, abrangencia.anoLetivoId)

  const { data: planosExistentes } = await supabase
    .from('faturamento_planos')
    .select('matricula_id')
    .eq('school_id', schoolId)
    .eq('ano_letivo_id', abrangencia.anoLetivoId)
    .in('matricula_id', matriculas.map(m => m.id))
  const comPlano = new Set(((planosExistentes || []) as any[]).map(p => p.matricula_id))

  const responsaveis = await carregarResponsaveisPrincipais(matriculas.map(m => m.aluno_id))

  const simulados: PlanoSimulado[] = []
  const inconsistentes: ResumoGeracao['inconsistentes'] = []
  let jaConfiguradas = 0
  let naoAfetadas = 0

  for (const m of matriculas) {
    if (comPlano.has(m.id)) { jaConfiguradas++; continue }

    let configId: string | null = null
    let valor: number
    let dia: number
    let mesIni: number
    let mesFim: number

    if (overrides && overrides.valor_mensalidade) {
      valor = overrides.valor_mensalidade
      dia = overrides.dia_vencimento || 10
      mesIni = overrides.mes_inicial || 1
      mesFim = overrides.mes_final || 12
    } else {
      const resolvida = resolverConfiguracao(m.etapa_ensino_id, configs)
      if (resolvida.ambigua) {
        inconsistentes.push({
          matriculaId: m.id, alunoNome: m.aluno_nome,
          motivo: 'Mais de uma configuração cobre a etapa desta matrícula',
          proximoPasso: 'Ajuste as configurações para eliminar a sobreposição e gere novamente',
        })
        continue
      }
      if (!resolvida.configId) {
        inconsistentes.push({
          matriculaId: m.id, alunoNome: m.aluno_nome,
          motivo: 'Nenhuma configuração cobre a etapa desta matrícula',
          proximoPasso: 'Cadastre uma configuração para a etapa ou um padrão geral',
        })
        continue
      }
      const cfg = configs.find(c => c.id === resolvida.configId)!
      configId = cfg.id
      valor = Number(cfg.valor_mensalidade)
      dia = cfg.dia_vencimento
      mesIni = cfg.mes_inicial
      mesFim = cfg.mes_final
    }

    const mesEntrada = mesDeDataISO(m.data_matricula)
    if (!mesEntrada || mesEntrada < 1 || mesEntrada > 12) {
      inconsistentes.push({
        matriculaId: m.id, alunoNome: m.aluno_nome,
        motivo: 'Data de matrícula inválida',
        proximoPasso: 'Corrija a data da matrícula e gere novamente',
      })
      continue
    }
    const mesInicial = Math.max(mesIni, mesEntrada)
    if (mesInicial > mesFim) {
      naoAfetadas++
      continue
    }

    simulados.push({
      matricula: m, configId, valor, dia,
      mesInicial, mesFinal: mesFim,
      responsavelId: responsaveis[m.aluno_id] || null,
    })
  }

  return { simulados, jaConfiguradas, inconsistentes, naoAfetadas }
}

export async function simularGeracao(
  schoolId: string,
  abrangencia: Abrangencia,
  overrides?: Partial<ConfigInput>
): Promise<ResumoGeracao> {
  const { simulados, jaConfiguradas, inconsistentes, naoAfetadas } =
    await resolverPlanos(schoolId, abrangencia, overrides)

  let mensalidadesEstimadas = 0
  let valorTotalPrevisto = 0
  let semResponsavel = 0
  for (const s of simulados) {
    const qtd = s.mesFinal - s.mesInicial + 1
    mensalidadesEstimadas += qtd
    valorTotalPrevisto += qtd * s.valor
    if (!s.responsavelId) semResponsavel++
  }

  return {
    totalMatriculas: simulados.length + jaConfiguradas + inconsistentes.length + naoAfetadas,
    seguirãoPadrao: simulados.length,
    jaConfiguradas,
    inconsistentes,
    naoAfetadas,
    semResponsavel,
    mensalidadesEstimadas,
    valorTotalPrevisto: simulados.length > 0 ? Math.round(valorTotalPrevisto * 100) / 100 : null,
  }
}

export async function gerarPlanosEmMassa(
  schoolId: string,
  abrangencia: Abrangencia,
  opts: { substituir?: boolean; configId?: string },
  pessoaId?: string | null
): Promise<ResultadoLote> {
  await exigirPermissao(pessoaId, FAT_RECURSO_COBRANCAS, 'criar')

  const overrides = opts.configId
    ? await carregarOverridesDeConfig(schoolId, opts.configId)
    : undefined
  const resultado = await gerarPlanosAutomaticos({
    schoolId,
    anoLetivoId: abrangencia.anoLetivoId,
    turmaId: abrangencia.turmaId,
    etapaId: abrangencia.etapaId,
    matriculaIds: abrangencia.matriculaIds,
    overrides,
    pessoaId,
    origem: opts.substituir ? 'geracao_massa_substituicao' : 'geracao_massa',
  })

  await auditarFaturamentoMassa(pessoaId, schoolId, 'faturamento_planos', {
    quantidade: resultado.criados.length,
    preservados: resultado.preservados,
    falhas: 0,
    operacao: opts.substituir ? 'geracao_massa_substituicao' : 'geracao_massa',
  })

  return { criados: resultado.criados, falhas: [], preservados: resultado.preservados }
}

async function carregarOverridesDeConfig(
  schoolId: string,
  configId: string
): Promise<Partial<ConfigInput>> {
  const { data } = await supabase
    .from('faturamento_configuracoes')
    .select('*')
    .eq('id', configId)
    .eq('school_id', schoolId)
    .maybeSingle()
  if (!data) throw new Error('Configuração não encontrada')
  return {
    valor_mensalidade: Number(data.valor_mensalidade),
    dia_vencimento: data.dia_vencimento,
    mes_inicial: data.mes_inicial,
    mes_final: data.mes_final,
  }
}

// ------- Visão Geral (US2) -------

export type FiltrosVisao = {
  anoLetivoId: string
  turmaId?: string
  de?: string
  ate?: string
}

function normalizarBuscaTexto(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

async function carregarAlunosSemResponsavelFinanceiroBase(
  schoolId: string,
  anoLetivoId: string,
  turmaId?: string
): Promise<AlunoSemResponsavelFinanceiro[]> {
  let matsQuery = supabase
    .from('academico_matriculas')
    .select('id, aluno_id, turma_id, aluno:aluno_id(nome_completo), turma:turma_id(nome)')
    .eq('school_id', schoolId)
    .eq('ano_letivo_id', anoLetivoId)
    .eq('ativo', true)
    .eq('situacao', 'Ativo')
    .order('id')
  if (turmaId) matsQuery = matsQuery.eq('turma_id', turmaId)
  const { data: matsData, error } = await matsQuery
  if (error) throw new Error('Não foi possível carregar as matrículas ativas')
  const mats = ((matsData || []) as any[]).filter((m) => m.aluno_id)
  if (mats.length === 0) return []

  const alunoIds = [...new Set(mats.map((m) => String(m.aluno_id)))]
  const matriculaIdsBase = [...new Set(mats.map((m) => String(m.id)))]

  // Responsáveis e planos são independentes: consulta os dois em paralelo.
  const [lotesVinculos, lotesPlanos] = await Promise.all([
    Promise.all(chunksCobrancas(alunoIds, 200).map(async (lote) => {
      const { data } = await supabase
        .from('responsavel_alunos')
        .select('aluno_id, responsavel_financeiro, responsavel:responsavel_id(ativo)')
        .in('aluno_id', lote)
        .eq('responsavel_financeiro', true)
      return (data || []) as any[]
    })),
    Promise.all(chunksCobrancas(matriculaIdsBase, 200).map(async (lote) => {
      const { data } = await supabase
        .from('faturamento_planos')
        .select('id, matricula_id, valor_mensalidade, mes_inicial, mes_final')
        .in('matricula_id', lote)
        .eq('situacao', 'ativo')
      return (data || []) as any[]
    })),
  ])

  const resolvidos = new Set<string>()
  for (const vinculos of lotesVinculos) {
    for (const v of vinculos) {
      if (v.responsavel?.ativo === false) continue
      resolvidos.add(String(v.aluno_id))
    }
  }

  const pendentesMats = mats.filter((m) => !resolvidos.has(String(m.aluno_id)))
  if (pendentesMats.length === 0) return []

  const matriculaIdsPendentes = new Set(pendentesMats.map((m) => String(m.id)))
  const planoPorMatricula = new Map<
    string,
    { plano_id: string; valor_mensalidade: number; mes_inicial: number; mes_final: number }
  >()
  for (const planos of lotesPlanos) {
    for (const p of planos) {
      if (!matriculaIdsPendentes.has(String(p.matricula_id))) continue
      if (!planoPorMatricula.has(p.matricula_id)) {
        planoPorMatricula.set(p.matricula_id, {
          plano_id: p.id,
          valor_mensalidade: Number(p.valor_mensalidade),
          mes_inicial: p.mes_inicial,
          mes_final: p.mes_final,
        })
      }
    }
  }

  const porAluno = new Map<string, any>()
  for (const m of pendentesMats) {
    const atual = porAluno.get(String(m.aluno_id))
    const temPlano = planoPorMatricula.has(String(m.id))
    const atualTemPlano = atual ? planoPorMatricula.has(String(atual.id)) : false
    if (!atual || (temPlano && !atualTemPlano)) {
      porAluno.set(String(m.aluno_id), m)
    }
  }

  const itens: AlunoSemResponsavelFinanceiro[] = []
  for (const m of porAluno.values()) {
    const plano = planoPorMatricula.get(String(m.id)) || null
    itens.push({
      aluno_id: String(m.aluno_id),
      aluno_nome: m.aluno?.nome_completo || 'Aluno',
      matricula_id: String(m.id),
      turma_id: String(m.turma_id || ''),
      turma_nome: m.turma?.nome || '—',
      plano_id: plano?.plano_id || null,
      valor_mensalidade: plano?.valor_mensalidade ?? null,
      mes_inicial: plano?.mes_inicial ?? null,
      mes_final: plano?.mes_final ?? null,
    })
  }

  itens.sort((a, b) => a.aluno_nome.localeCompare(b.aluno_nome, 'pt-BR'))
  return itens
}

export async function listarAlunosSemResponsavelFinanceiro(
  schoolId: string | null,
  filtros: { anoLetivoId: string; turmaId?: string; busca?: string },
  pessoaId?: string | null
): Promise<{ total: number; itens: AlunoSemResponsavelFinanceiro[] }> {
  if (!schoolId) throw new Error('Selecione uma unidade escolar')
  if (!filtros.anoLetivoId) throw new Error('Selecione o ano letivo')
  if (!pessoaId) throw new Error('Usuário não identificado')

  const { validarEscolaDaPessoa, validarPermissao } = await import('./perfis')
  const [, podeVisaoGeral, podeCobrancas] = await Promise.all([
    validarEscolaDaPessoa(pessoaId, schoolId),
    validarPermissao(pessoaId, 'faturamento.visao-geral', 'visualizar'),
    validarPermissao(pessoaId, 'faturamento.cobrancas', 'visualizar'),
  ])
  if (!podeVisaoGeral && !podeCobrancas) {
    throw new Error('Acesso negado: permissão insuficiente')
  }

  let itens = await carregarAlunosSemResponsavelFinanceiroBase(
    schoolId,
    filtros.anoLetivoId,
    filtros.turmaId
  )
  const busca = normalizarBuscaTexto(filtros.busca || '')
  if (busca) {
    itens = itens.filter((item) => normalizarBuscaTexto(item.aluno_nome).includes(busca))
  }
  return { total: itens.length, itens }
}

export async function getVisaoGeral(
  schoolId: string | null,
  filtros: FiltrosVisao
) {
  if (!schoolId) throw new Error('Selecione uma unidade escolar')
  if (!filtros.anoLetivoId) throw new Error('Selecione o ano letivo')

  let idsTurma: string[] | null = null
  if (filtros.turmaId) {
    const { data: mats } = await supabase
      .from('academico_matriculas')
      .select('id')
      .eq('turma_id', filtros.turmaId)
    idsTurma = ((mats || []) as any[]).map(m => m.id)
    // Turma sem matrículas: nenhum plano pode corresponder
    if (idsTurma.length === 0) {
      const configsVazias = await getConfiguracoes(schoolId, filtros.anoLetivoId)
      return {
        previsto: 0, recebido: 0, emAberto: 0, vencido: 0,
        pendencias: configsVazias.length === 0
          ? [{ tipo: 'config_incompleta', quantidade: 1, acao: 'Criar configuração padrão', href: '/faturamento/configuracao' }]
          : [],
      }
    }
  }

  const hoje = new Date()
  const hojeDia = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`

  const calcularResumoMensalidades = async () => {
    let planosQuery = supabase
      .from('faturamento_planos')
      .select('id, matricula_id, responsavel_id')
      .eq('school_id', schoolId)
      .eq('ano_letivo_id', filtros.anoLetivoId)
    if (idsTurma) planosQuery = planosQuery.in('matricula_id', idsTurma)

    const { data: planos, error: erroPlanos } = await planosQuery
    if (erroPlanos) throw new Error('Não foi possível carregar a visão geral')
    const listaPlanos = (planos || []) as any[]

    let previsto = 0
    let recebido = 0
    let emAberto = 0
    let vencido = 0
    let qtdVencidas = 0
    let qtdEstornoChargeback = 0

    if (listaPlanos.length > 0) {
      let mensQuery = supabase
        .from('faturamento_mensalidades')
        .select('valor, vencimento, situacao, competencia, asaas_status')
        .in('plano_id', listaPlanos.map(p => p.id))
      if (filtros.de) mensQuery = mensQuery.gte('competencia', filtros.de)
      if (filtros.ate) mensQuery = mensQuery.lte('competencia', filtros.ate)
      const { data: mensalidades, error: erroMens } = await mensQuery
      if (erroMens) throw new Error('Não foi possível carregar as mensalidades')
      for (const m of (mensalidades || []) as any[]) {
        if (statusProblematicoEstornoChargeback(m.asaas_status)) qtdEstornoChargeback++
        if (m.situacao === 'cancelado' || m.situacao === 'isento') continue
        const valor = Number(m.valor)
        if (m.situacao === 'pago') { recebido += valor; previsto += valor; continue }
        previsto += valor
        if (String(m.vencimento).slice(0, 10) < hojeDia) { vencido += valor; qtdVencidas++ }
        else { emAberto += valor }
      }
    }

    return { listaPlanos, previsto, recebido, emAberto, vencido, qtdVencidas, qtdEstornoChargeback }
  }

  const contarPendenciasAsaas = async () => {
    const [{ count: qtdOpsPendentes }, { count: qtdEventosErro }] = await Promise.all([
      supabase
        .from('faturamento_asaas_operacoes')
        .select('id', { count: 'exact', head: true })
        .eq('school_id', schoolId)
        .in('situacao', ['pendente', 'erro']),
      supabase
        .from('faturamento_asaas_eventos_webhook')
        .select('id', { count: 'exact', head: true })
        .eq('school_id', schoolId)
        .eq('situacao', 'erro'),
    ])
    return (qtdOpsPendentes || 0) + (qtdEventosErro || 0)
  }

  // Consultas independentes em paralelo (reduz bastante o tempo total da Visão Geral).
  const [configs, qtdSyncAsaas, elegiveis, alunosSemResponsavel, resumo] = await Promise.all([
    getConfiguracoes(schoolId, filtros.anoLetivoId),
    contarPendenciasAsaas(),
    carregarMatriculasElegiveis(schoolId, {
      anoLetivoId: filtros.anoLetivoId,
      turmaId: filtros.turmaId,
    }),
    carregarAlunosSemResponsavelFinanceiroBase(
      schoolId,
      filtros.anoLetivoId,
      filtros.turmaId
    ),
    calcularResumoMensalidades(),
  ])

  const pendencias: { tipo: string; quantidade: number; acao: string; href: string }[] = []

  if (elegiveis.length > 0) {
    // A lista de planos já foi carregada no resumo; evita nova consulta idêntica.
    const matriculasComPlano = new Set(resumo.listaPlanos.map((p: any) => String(p.matricula_id)))
    const semPlano = elegiveis.filter(e => !matriculasComPlano.has(String(e.id))).length
    if (semPlano > 0) {
      pendencias.push({
        tipo: 'sem_plano',
        quantidade: semPlano,
        acao: 'Gerar planos',
        href: '/faturamento',
      })
    }
  }

  if (resumo.qtdVencidas > 0) {
    pendencias.push({
      tipo: 'vencidas',
      quantidade: resumo.qtdVencidas,
      acao: 'Ver vencidas',
      href: '/faturamento/cobrancas',
    })
  }

  if (alunosSemResponsavel.length > 0) {
    pendencias.push({
      tipo: 'sem_responsavel',
      quantidade: alunosSemResponsavel.length,
      acao: 'Ver alunos sem responsável financeiro',
      href: '/faturamento?pendencia=sem-responsavel',
    })
  }

  if (qtdSyncAsaas > 0) {
    pendencias.push({
      tipo: 'sync_asaas',
      quantidade: qtdSyncAsaas,
      acao: 'Ver pendências de sincronização',
      href: '/faturamento?pendencia=sync-asaas',
    })
  }

  if (resumo.qtdEstornoChargeback > 0) {
    pendencias.push({
      tipo: 'estorno_chargeback',
      quantidade: resumo.qtdEstornoChargeback,
      acao: 'Ver cobranças com estorno/chargeback',
      href: '/faturamento/cobrancas?asaasSituacao=estorno_chargeback',
    })
  }

  if (configs.length === 0) {
    pendencias.push({
      tipo: 'config_incompleta',
      quantidade: 1,
      acao: 'Criar configuração padrão',
      href: '/faturamento/configuracao',
    })
  }

  const arredondar = (v: number) => Math.round(v * 100) / 100
  return {
    previsto: arredondar(resumo.previsto),
    recebido: arredondar(resumo.recebido),
    emAberto: arredondar(resumo.emAberto),
    vencido: arredondar(resumo.vencido),
    pendencias,
  }
}

export type VisaoGeralPagina = {
  anos: Array<{ id: string; descricao: string | null; status?: string | null; [key: string]: unknown }>
  anoId: string
  turmas: Array<{ id: string; nome: string; [key: string]: unknown }>
  turmaId: string
  visao: Awaited<ReturnType<typeof getVisaoGeral>> | null
}

/**
 * Carga agregada da página Visão Geral do Faturamento:
 * valida permissão/escopo uma única vez e devolve anos, turmas, seleção resolvida
 * e a visão geral em uma única Server Action (evita a cascata anos → turmas → visão).
 */
export async function getVisaoGeralPagina(
  schoolId: string | null,
  pessoaId: string | null | undefined,
  opcoes?: { anoLetivoId?: string | null; turmaId?: string | null }
): Promise<VisaoGeralPagina> {
  if (!schoolId) throw new Error('Selecione uma unidade escolar')
  if (!pessoaId) throw new Error('Usuário não identificado')

  const { validarEscolaDaPessoa, validarPermissao } = await import('./perfis')
  const [, podeVisaoGeral] = await Promise.all([
    validarEscolaDaPessoa(pessoaId, schoolId),
    validarPermissao(pessoaId, 'faturamento.visao-geral', 'visualizar'),
  ])
  if (!podeVisaoGeral) throw new Error('Acesso negado: permissão insuficiente')

  const { data: anosData, error: erroAnos } = await supabase
    .from('academico_anos_letivos')
    .select('id, descricao, data_inicio, data_termino, status')
    .eq('school_id', schoolId)
    .order('descricao', { ascending: false })
  if (erroAnos) throw new Error('Não foi possível carregar os anos letivos')

  const anos = ((anosData || []) as Array<Record<string, unknown>>).map((a) => ({
    ...a,
    id: String(a.id),
    descricao: (a.descricao as string | null) ?? null,
    status: (a.status as string | null) ?? null,
  }))
  const anoDaUrl =
    opcoes?.anoLetivoId && anos.some((a) => a.id === opcoes.anoLetivoId)
      ? opcoes.anoLetivoId
      : ''
  const anoAtivo = anos.find((a) => a.status === 'ativo')
  const anoId = anoDaUrl || anoAtivo?.id || anos[0]?.id || ''

  let turmas: Array<{ id: string; nome: string; [key: string]: unknown }> = []
  if (anoId) {
    const { data: turmasData, error: erroTurmas } = await supabase
      .from('turmas')
      .select('id, nome, codigo_inep, turnos, tipos_turma, dias_funcionamento, etapa_ensino_id, etapas_ensino_ids, multietapa')
      .eq('school_id', schoolId)
      .eq('ano_letivo_id', anoId)
      .eq('ativo', true)
      .order('nome')
    if (erroTurmas) throw new Error('Não foi possível carregar as turmas')
    turmas = ((turmasData || []) as Array<Record<string, unknown>>).map((t) => ({
      ...t,
      id: String(t.id),
      nome: String(t.nome ?? ''),
    }))
  }

  const turmaDaUrl =
    opcoes?.turmaId && turmas.some((t) => t.id === opcoes.turmaId) ? opcoes.turmaId : '__all__'

  const visao = anoId
    ? await getVisaoGeral(schoolId, {
        anoLetivoId: anoId,
        turmaId: turmaDaUrl !== '__all__' ? turmaDaUrl : undefined,
      })
    : null

  return { anos, anoId, turmas, turmaId: turmaDaUrl, visao }
}

type AnoLetivoFaturamento = { id: string; descricao: string | null; status: string | null }

async function buscarAnosLetivosFaturamento(schoolId: string): Promise<AnoLetivoFaturamento[]> {
  const { data, error } = await supabase
    .from('academico_anos_letivos')
    .select('id, descricao, status')
    .eq('school_id', schoolId)
    .order('descricao', { ascending: false })
  if (error) throw new Error('Não foi possível carregar os anos letivos')
  return ((data ?? []) as Array<Record<string, unknown>>).map((a) => ({
    id: String(a.id),
    descricao: (a.descricao as string | null) ?? null,
    status: (a.status as string | null) ?? null,
  }))
}

function resolverAnoLetivoFaturamento(
  anos: AnoLetivoFaturamento[],
  anoPreferido?: string | null
): string {
  const daUrl =
    anoPreferido && anos.some((a) => a.id === anoPreferido) ? anoPreferido : ''
  const ativo = anos.find((a) => a.status === 'ativo')
  return daUrl || ativo?.id || anos[0]?.id || ''
}

export async function getFaturamentoCobrancasContexto(
  schoolId: string | null,
  pessoaId: string | null | undefined,
  opcoes?: { anoLetivoId?: string | null }
) {
  if (!schoolId) throw new Error('Selecione uma unidade escolar')
  if (!pessoaId) throw new Error('Usuário não identificado')
  await exigirPermissao(pessoaId, FAT_RECURSO_COBRANCAS, 'visualizar')

  const anos = await buscarAnosLetivosFaturamento(schoolId)
  const anoId = resolverAnoLetivoFaturamento(anos, opcoes?.anoLetivoId)

  let turmas: Array<{ id: string; nome: string }> = []
  if (anoId) {
    const { data, error } = await supabase
      .from('turmas')
      .select('id, nome')
      .eq('school_id', schoolId)
      .eq('ano_letivo_id', anoId)
      .eq('ativo', true)
      .order('nome')
    if (error) throw new Error('Não foi possível carregar as turmas')
    turmas = ((data ?? []) as Array<Record<string, unknown>>).map((t) => ({
      id: String(t.id),
      nome: String(t.nome ?? ''),
    }))
  }

  return { anos, anoId, turmas }
}

export async function getFaturamentoConfiguracaoContexto(
  schoolId: string | null,
  pessoaId: string | null | undefined,
  opcoes?: { anoLetivoId?: string | null }
) {
  if (!schoolId) throw new Error('Selecione uma unidade escolar')
  if (!pessoaId) throw new Error('Usuário não identificado')
  await exigirPermissao(pessoaId, FAT_RECURSO_CONFIG, 'visualizar')

  const anos = await buscarAnosLetivosFaturamento(schoolId)
  const anoId = resolverAnoLetivoFaturamento(anos, opcoes?.anoLetivoId)
  const etapas = anoId ? await getEtapasEnsino(schoolId, anoId) : []

  return { anos, anoId, etapas }
}

// ------- Cobranças e baixa (US3) -------

export type FiltrosCobrancas = {
  anoLetivoId: string
  turmaId?: string
  busca?: string
  responsavelId?: string
  situacao: FiltroSituacaoCobranca
  tipo?: FiltroTipoCobranca
  asaasSituacao?: FiltroAsaasSituacao
  competenciaDe?: string
  competenciaAte?: string
  page: number
}

export type CobrancaItem = {
  id: string
  plano_id: string
  matricula_id: string
  competencia: string
  numero_parcela: number
  valor: number
  vencimento: string
  situacao: 'pendente' | 'pago' | 'cancelado' | 'isento'
  derivada: 'pendente' | 'pago' | 'cancelado' | 'isento' | 'vencida'
  pago_em: string | null
  forma_baixa: string | null
  aluno_nome: string
  turma_nome: string
  responsavel_nome: string | null
  tipo_cobranca: TipoCobranca
  sincronizacao: StatusSincronizacaoAsaas
  desconto: DescontoInfo | null
  cobrancaAntecipada: CobrancaAntecipadaResumo | null
}

const PAGE_SIZE = 10
const TAMANHO_PAGINA_COBRANCAS = 1000
const TAMANHO_CHUNK_COBRANCAS = 200

function chunksCobrancas<T>(lista: T[], tamanho: number): T[][] {
  const resultado: T[][] = []
  for (let i = 0; i < lista.length; i += tamanho) {
    resultado.push(lista.slice(i, i + tamanho))
  }
  return resultado
}

async function buscarTodasAsPaginasCobrancas<T>(
  buscar: (
    from: number,
    to: number
  ) => PromiseLike<{ data: unknown; error: { message: string } | null }>
): Promise<T[]> {
  const todos: T[] = []
  let from = 0

  for (;;) {
    const { data, error } = await buscar(from, from + TAMANHO_PAGINA_COBRANCAS - 1)
    if (error) throw new Error(error.message)
    const lote = (Array.isArray(data) ? data : []) as T[]
    todos.push(...lote)
    if (lote.length < TAMANHO_PAGINA_COBRANCAS) break
    from += TAMANHO_PAGINA_COBRANCAS
    if (from > 500000) break
  }

  return todos
}

async function validarAcessoListagemCobrancas(
  pessoaId: string | null | undefined,
  schoolId: string
) {
  if (!pessoaId) throw new Error('Acesso negado: permissão insuficiente')

  const { data: pessoa } = await supabase
    .from('people')
    .select('id, school_id, is_super_admin, perfil_id')
    .eq('id', pessoaId)
    .maybeSingle()
  if (!pessoa) throw new Error('Usuário não identificado')

  if (pessoa.is_super_admin) return
  if (pessoa.school_id !== schoolId) {
    throw new Error('Acesso negado: escola não permitida')
  }

  const [vinculosRes, recursoRes] = await Promise.all([
    supabase.from('people_perfis').select('perfil_id').eq('person_id', pessoaId),
    supabase.from('recursos').select('id').eq('codigo', FAT_RECURSO_COBRANCAS).maybeSingle(),
  ])

  let perfilIds: string[] = vinculosRes.error
    ? []
    : ((vinculosRes.data || []) as Array<{ perfil_id: string }>).map((v) => v.perfil_id)
  if (perfilIds.length === 0 && pessoa.perfil_id) perfilIds = [pessoa.perfil_id]
  if (perfilIds.length === 0) throw new Error('Acesso negado: permissão insuficiente')
  if (!recursoRes.data) throw new Error('Acesso negado: permissão insuficiente')

  const [perfisRes, permissoesRes] = await Promise.all([
    supabase.from('perfis').select('id').in('id', perfilIds).eq('ativo', true),
    supabase
      .from('perfis_permissoes')
      .select('perfil_id, visualizar')
      .in('perfil_id', perfilIds)
      .eq('recurso_id', recursoRes.data.id)
      .eq('school_id', pessoa.school_id),
  ])

  const perfisAtivos = new Set(
    ((perfisRes.data || []) as Array<{ id: string }>).map((p) => p.id)
  )
  const permitido = (
    (permissoesRes.data || []) as Array<{ perfil_id: string; visualizar: boolean }>
  ).some((p) => perfisAtivos.has(p.perfil_id) && p.visualizar === true)
  if (!permitido) throw new Error('Acesso negado: permissão insuficiente')
}

type PlanoCobrancaRow = {
  id: string
  matricula_id: string
  responsavel_id: string | null
}

type MatriculaCobrancaRow = {
  id?: string | null
  turma?: { nome?: string | null; tipos_turma?: unknown } | null
  aluno?: { nome_completo?: string | null } | null
}

type MensalidadeCobrancaRow = {
  id: string
  plano_id: string
  competencia: string
  numero_parcela: number
  valor: number | string
  valor_original?: number | string | null
  desconto_valor?: number | string | null
  desconto_percentual?: number | string | null
  desconto_motivo?: string | null
  desconto_aplicado_por?: string | null
  desconto_aplicado_em?: string | null
  cobranca_antecipada_id?: string | null
  vencimento: string
  situacao: 'pendente' | 'pago' | 'cancelado' | 'isento'
  pago_em: string | null
  forma_baixa: string | null
  asaas_status: string | null
  asaas_payment_id: string | null
  asaas_ambiente: string | null
  invoice_url: string | null
  sincronizado_em: string | null
}

async function carregarNomesPessoas(ids: string[]): Promise<Map<string, string>> {
  const mapa = new Map<string, string>()
  const unicos = [...new Set((ids || []).filter(Boolean))]
  for (const lote of chunksCobrancas(unicos, 200)) {
    const { data } = await supabase.from('people').select('id, nome_completo').in('id', lote)
    for (const p of (data || []) as Array<{ id: string; nome_completo: string | null }>) {
      if (p.id) mapa.set(String(p.id), p.nome_completo || '')
    }
  }
  return mapa
}

function montarDescontoInfo(
  m: MensalidadeCobrancaRow | undefined,
  nomes: Map<string, string>
): DescontoInfo | null {
  if (!m) return null
  const descontoValor = Number(m.desconto_valor) || 0
  const temDesconto =
    descontoValor > 0 ||
    (m.valor_original !== null && m.valor_original !== undefined)
  if (!temDesconto) return null
  return {
    valor_original:
      m.valor_original === null || m.valor_original === undefined
        ? Number(m.valor) || 0
        : Number(m.valor_original) || 0,
    desconto_valor: descontoValor,
    desconto_percentual:
      m.desconto_percentual === null || m.desconto_percentual === undefined
        ? null
        : Number(m.desconto_percentual) || null,
    valor_final: Number(m.valor) || 0,
    motivo: m.desconto_motivo ?? null,
    aplicado_por_nome: m.desconto_aplicado_por
      ? nomes.get(m.desconto_aplicado_por) || null
      : null,
    aplicado_em: m.desconto_aplicado_em
      ? String(m.desconto_aplicado_em)
      : null,
  }
}

type CobrancaAntecipadaDbRow = {
  id: string
  plano_id: string
  valor_original: number | string
  desconto_valor: number | string | null
  desconto_percentual: number | string | null
  valor_final: number | string
  quantidade_mensalidades: number
  competencia_inicial: string
  competencia_final: string
  vencimento: string
  motivo: string
  situacao: CobrancaAntecipadaResumo['situacao']
  asaas_status: string | null
  invoice_url: string | null
  erro: string | null
  criado_por: string | null
  created_at: string
}

async function carregarGruposAntecipadosPorIds(
  ids: string[]
): Promise<{
  grupos: Map<string, CobrancaAntecipadaResumo>
  pessoas: Map<string, string>
}> {
  const grupos = new Map<string, CobrancaAntecipadaResumo>()
  const unicos = [...new Set((ids || []).filter(Boolean))]
  const rows: CobrancaAntecipadaDbRow[] = []
  for (const lote of chunksCobrancas(unicos, 200)) {
    const { data } = await supabase
      .from('faturamento_cobrancas_antecipadas')
      .select(
        'id, plano_id, valor_original, desconto_valor, desconto_percentual, valor_final, quantidade_mensalidades, competencia_inicial, competencia_final, vencimento, motivo, situacao, asaas_status, invoice_url, erro, criado_por, created_at'
      )
      .in('id', lote)
    rows.push(...((data || []) as CobrancaAntecipadaDbRow[]))
  }
  const pessoas = await carregarNomesPessoas(
    rows.map((g) => g.criado_por || '').filter(Boolean)
  )
  for (const g of rows) {
    const criadoPorNome = g.criado_por ? pessoas.get(g.criado_por) || null : null
    grupos.set(String(g.id), {
      id: String(g.id),
      plano_id: String(g.plano_id),
      valor_original: Number(g.valor_original) || 0,
      desconto_valor: Number(g.desconto_valor) || 0,
      desconto_percentual:
        g.desconto_percentual === null || g.desconto_percentual === undefined
          ? null
          : Number(g.desconto_percentual) || null,
      valor_final: Number(g.valor_final) || 0,
      quantidade_mensalidades: Number(g.quantidade_mensalidades) || 0,
      competencia_inicial: String(g.competencia_inicial || '').slice(0, 10),
      competencia_final: String(g.competencia_final || '').slice(0, 10),
      vencimento: String(g.vencimento || '').slice(0, 10),
      motivo: g.motivo || '',
      situacao: g.situacao,
      asaas_status: g.asaas_status ?? null,
      invoice_url: g.invoice_url ?? null,
      erro: g.erro ?? null,
      criado_por_nome: criadoPorNome,
      created_at: String(g.created_at || ''),
    })
  }
  return { grupos, pessoas }
}

async function executarListagemCobrancas(
  schoolId: string,
  filtros: FiltrosCobrancas
): Promise<{ total: number; itens: CobrancaItem[] }> {
  let idsTurma: string[] | null = null
  if (filtros.turmaId) {
    const { data: mats } = await supabase
      .from('academico_matriculas')
      .select('id')
      .eq('turma_id', filtros.turmaId)
    idsTurma = ((mats || []) as Array<{ id: string }>).map((m) => m.id)
    // Turma sem matrículas: nenhum plano pode corresponder
    if (idsTurma.length === 0) return { total: 0, itens: [] }
  }

  let listaPlanos: PlanoCobrancaRow[] = []
  try {
    listaPlanos = await buscarTodasAsPaginasCobrancas<PlanoCobrancaRow>((from, to) => {
      let q = supabase
        .from('faturamento_planos')
        .select('id, matricula_id, responsavel_id')
        .eq('school_id', schoolId)
        .eq('ano_letivo_id', filtros.anoLetivoId)
      if (idsTurma) q = q.in('matricula_id', idsTurma)
      if (filtros.responsavelId) q = q.eq('responsavel_id', filtros.responsavelId)
      return q.order('id').range(from, to)
    })
  } catch {
    throw new Error('Não foi possível carregar as cobranças (planos)')
  }
  if (listaPlanos.length === 0) return { total: 0, itens: [] }

  const matriculaIds = [...new Set(listaPlanos.map((p) => p.matricula_id).filter(Boolean))]
  const respIds = [
    ...new Set(listaPlanos.map((p) => p.responsavel_id).filter(Boolean) as string[]),
  ]

  const [lotesMatriculas, resps] = await Promise.all([
    Promise.all(
      chunksCobrancas(matriculaIds, TAMANHO_CHUNK_COBRANCAS).map(async (lote) => {
        const { data: mats, error: erroMats } = await supabase
          .from('academico_matriculas')
          .select('id, turma:turma_id(nome, tipos_turma), aluno:aluno_id(nome_completo)')
          .in('id', lote)
        if (erroMats) throw new Error('Não foi possível carregar as cobranças')
        return (mats || []) as MatriculaCobrancaRow[]
      })
    ),
    (async () => {
      if (respIds.length === 0) return [] as Array<{ id: string; nome_completo: string }>
      const { data } = await supabase
        .from('people')
        .select('id, nome_completo')
        .in('id', respIds)
      return (data || []) as Array<{ id: string; nome_completo: string }>
    })(),
  ])

  const matDe = new Map<
    string,
    { aluno_nome: string; turma_nome: string; tipo_cobranca: TipoCobranca }
  >()
  for (const row of lotesMatriculas.flat()) {
    if (!row.id) continue
    matDe.set(row.id, {
      aluno_nome: row.aluno?.nome_completo || 'Aluno',
      turma_nome: row.turma?.nome || '—',
      tipo_cobranca: classificarTipoCobranca(row.turma?.tipos_turma),
    })
  }

  const respDe = new Map(resps.map((r) => [r.id, r.nome_completo]))

  // Aplica busca e tipo nos planos antes de carregar mensalidades: reduz muito o
  // volume lido em buscas por aluno/responsável sem alterar o resultado final.
  const buscaLower = (filtros.busca || '').toLowerCase().trim()
  const tipoFiltro = filtros.tipo && filtros.tipo !== 'todas' ? filtros.tipo : null
  const planosConsiderados = listaPlanos.filter((p) => {
    const info = matDe.get(p.matricula_id)
    const tipoCobranca = info?.tipo_cobranca || 'curricular'
    if (tipoFiltro && tipoCobranca !== tipoFiltro) return false
    if (buscaLower) {
      const responsavelNome = p.responsavel_id ? respDe.get(p.responsavel_id) || '' : ''
      const alvo = `${info?.aluno_nome || 'Aluno'} ${responsavelNome}`.toLowerCase()
      if (!alvo.includes(buscaLower)) return false
    }
    return true
  })
  if (planosConsiderados.length === 0) return { total: 0, itens: [] }

  const planoDe = new Map(planosConsiderados.map((p) => [p.id, p]))
  const planoIds = planosConsiderados.map((p) => p.id)
  const hoje = hojeISO()
  const mensalidades: MensalidadeCobrancaRow[] = []

  try {
    const lotesMensalidades = await Promise.all(
      chunksCobrancas(planoIds, TAMANHO_CHUNK_COBRANCAS).map((lote) =>
        buscarTodasAsPaginasCobrancas<MensalidadeCobrancaRow>((from, to) => {
          let q = supabase
            .from('faturamento_mensalidades')
            .select(
              'id, plano_id, competencia, numero_parcela, valor, valor_original, desconto_valor, desconto_percentual, desconto_motivo, desconto_aplicado_por, desconto_aplicado_em, cobranca_antecipada_id, vencimento, situacao, pago_em, forma_baixa, asaas_status, asaas_payment_id, asaas_ambiente, invoice_url, sincronizado_em'
            )
            .in('plano_id', lote)
            .order('vencimento', { ascending: true })
            .order('id', { ascending: true })
          if (filtros.competenciaDe) q = q.gte('competencia', filtros.competenciaDe)
          if (filtros.competenciaAte) q = q.lte('competencia', filtros.competenciaAte)
          switch (filtros.situacao) {
            case 'pagas':
              q = q.eq('situacao', 'pago')
              break
            case 'em_aberto':
              q = q.eq('situacao', 'pendente')
              break
            case 'vencidas':
              q = q.eq('situacao', 'pendente').lt('vencimento', hoje)
              break
            case 'a_vencer':
              q = q.eq('situacao', 'pendente').gte('vencimento', hoje)
              break
            case 'canceladas':
              q = q.eq('situacao', 'cancelado')
              break
            case 'isentas':
              q = q.eq('situacao', 'isento')
              break
            default:
              break
          }
          if (filtros.asaasSituacao === 'estorno_chargeback') {
            q = q.in('asaas_status', [...STATUS_ASAAS_ESTORNO_CHARGEBACK])
          }
          return q.range(from, to)
        })
      )
    )
    mensalidades.push(...lotesMensalidades.flat())
  } catch {
    throw new Error('Não foi possível carregar as cobranças')
  }

  mensalidades.sort((a, b) => {
    const va = String(a.vencimento || '').slice(0, 10)
    const vb = String(b.vencimento || '').slice(0, 10)
    if (va !== vb) return va < vb ? -1 : 1
    return a.id.localeCompare(b.id)
  })

  const parcelas: ParcelaFinanceira[] = []
  for (const m of mensalidades) {
    const plano = planoDe.get(m.plano_id)
    if (!plano) continue
    const info = matDe.get(plano.matricula_id)
    parcelas.push({
      id: m.id,
      plano_id: m.plano_id,
      matricula_id: plano.matricula_id,
      competencia: String(m.competencia || '').slice(0, 10),
      numero_parcela: Number(m.numero_parcela) || 0,
      valor: Number(m.valor) || 0,
      vencimento: String(m.vencimento || '').slice(0, 10),
      situacao: m.situacao,
      pago_em: m.pago_em ? String(m.pago_em).slice(0, 10) : null,
      forma_baixa: m.forma_baixa ?? null,
      aluno_nome: info?.aluno_nome || 'Aluno',
      turma_nome: info?.turma_nome || '—',
      tipo_cobranca: info?.tipo_cobranca || 'curricular',
      responsavel_nome: plano.responsavel_id
        ? respDe.get(plano.responsavel_id) || null
        : null,
    })
  }

  const mensDe = new Map(mensalidades.map((m) => [m.id, m]))
  let filtradas = filtrarParcelasCobrancas(parcelas, {
    situacao: filtros.situacao,
    tipo: filtros.tipo,
    busca: filtros.busca,
    competenciaDe: filtros.competenciaDe,
    competenciaAte: filtros.competenciaAte,
    hoje,
  })

  if (filtros.asaasSituacao === 'estorno_chargeback') {
    filtradas = filtradas.filter((p) =>
      statusProblematicoEstornoChargeback(mensDe.get(p.id)?.asaas_status)
    )
  }

  const total = filtradas.length
  const inicio = (Math.max(1, filtros.page) - 1) * PAGE_SIZE
  const pagina = filtradas.slice(inicio, inicio + PAGE_SIZE)
  const sincronizacaoPorId = await obterEstadosSincronizacaoAsaas(pagina.map((p) => p.id))
  const pessoasDesconto = await carregarNomesPessoas(
    pagina
      .map((p) => mensDe.get(p.id)?.desconto_aplicado_por || '')
      .filter(Boolean)
  )
  const grupoIdsPagina = [
    ...new Set(
      pagina
        .map((p) => mensDe.get(p.id)?.cobranca_antecipada_id || '')
        .filter(Boolean)
    ),
  ]
  const { grupos: gruposPorId, pessoas: pessoasGrupo } =
    await carregarGruposAntecipadosPorIds(grupoIdsPagina)
  for (const [id, nome] of pessoasGrupo.entries()) {
    if (!pessoasDesconto.has(id)) pessoasDesconto.set(id, nome)
  }

  const itens: CobrancaItem[] = pagina.map((p) => {
    const sincronizacao =
      sincronizacaoPorId.get(p.id) ||
      ({
        estado: 'nao_enviada',
        rotulo: rotuloSincronizacaoAsaas('nao_enviada'),
        invoice_url: null,
        asaas_payment_id: null,
        asaas_status: null,
        sincronizado_em: null,
        erro: null,
        acao_pendente: null,
        disponivel_em: null,
      } as StatusSincronizacaoAsaas)
    const raw = mensDe.get(p.id)
    const grupoId = raw?.cobranca_antecipada_id || null
    const grupo = grupoId ? gruposPorId.get(grupoId) || null : null
    return {
      id: p.id,
      plano_id: p.plano_id,
      matricula_id: p.matricula_id,
      competencia: p.competencia,
      numero_parcela: p.numero_parcela,
      valor: p.valor,
      vencimento: p.vencimento,
      situacao: p.situacao,
      derivada: situacaoDerivadaParcela(p, hoje),
      pago_em: p.pago_em,
      forma_baixa: p.forma_baixa ?? null,
      aluno_nome: p.aluno_nome,
      turma_nome: p.turma_nome,
      responsavel_nome: p.responsavel_nome ?? null,
      tipo_cobranca: p.tipo_cobranca,
      sincronizacao,
      desconto: montarDescontoInfo(raw, pessoasDesconto),
      cobrancaAntecipada: grupo,
    }
  })

  return { total, itens }
}

export async function listarCobrancas(
  schoolId: string | null,
  filtros: FiltrosCobrancas,
  pessoaId?: string | null
): Promise<{ total: number; itens: CobrancaItem[] }> {
  if (!schoolId) throw new Error('Selecione uma unidade escolar')
  const validacao = validarAcessoListagemCobrancas(pessoaId, schoolId)
  const carga = executarListagemCobrancas(schoolId, filtros)
  const [, resultado] = await Promise.all([validacao, carga])
  return resultado
}

export async function baixarMensalidades(
  ids: string[],
  baixa: { pagoEm: string; forma: string; observacao?: string },
  pessoaId?: string | null
) {
  await exigirPermissao(pessoaId, FAT_RECURSO_COBRANCAS, 'editar')
  if (!ids || ids.length === 0) throw new Error('Selecione ao menos uma mensalidade')
  if (!baixa.pagoEm) throw new Error('Informe a data do pagamento')
  if (!baixa.forma.trim()) throw new Error('Informe a forma de pagamento')

  const { data: mensalidades } = await supabase
    .from('faturamento_mensalidades')
    .select('id, situacao, plano_id, competencia, asaas_payment_id, asaas_ambiente, asaas_status')
    .in('id', ids)

  const pendentes = ((mensalidades || []) as any[]).filter(m => m.situacao === 'pendente')
  const ignoradas = ((mensalidades || []) as any[])
    .filter(m => m.situacao !== 'pendente')
    .map(m => ({ id: m.id, motivo: `Mensalidade já está "${m.situacao}"` }))

  const planoIds = [...new Set(pendentes.map((m) => m.plano_id).filter(Boolean))]
  const planosDe = new Map<string, { school_id: string }>()
  if (planoIds.length > 0) {
    const { data: planos } = await supabase
      .from('faturamento_planos')
      .select('id, school_id')
      .in('id', planoIds)
    for (const p of ((planos || []) as any[])) planosDe.set(p.id, p)
  }

  // Mês de cobrança antecipada pendente: cancela a fatura consolidada e desagrupa os meses
  // antes de registrar a baixa manual (o mês pago segue pago; os demais voltam a pendentes).
  if (pendentes.length > 0) {
    await cancelarGruposAtivosDasMensalidades(
      pendentes.map((m: any) => m.id),
      'baixa_manual',
      pessoaId
    )
  }

  let baixadas = 0
  let schoolId: string | null = null
  const baixadasComSync: Array<{ mensalidade: any; schoolId: string; planoId: string }> = []
  for (const m of pendentes) {
    const { error } = await supabase
      .from('faturamento_mensalidades')
      .update({
        situacao: 'pago',
        pago_em: baixa.pagoEm,
        forma_baixa: baixa.forma.trim(),
        observacao: baixa.observacao?.trim() || null,
        baixa_por: pessoaId || null,
      })
      .eq('id', m.id)
      .eq('situacao', 'pendente')
    if (!error) {
      baixadas++
      const plano = planosDe.get(m.plano_id)
      if (plano) baixadasComSync.push({ mensalidade: m, schoolId: plano.school_id, planoId: m.plano_id })
    }
  }

  const primeiroPlano = pendentes.length > 0 ? planosDe.get(pendentes[0].plano_id) : null
  schoolId = primeiroPlano?.school_id || null

  for (const item of baixadasComSync) {
    await sincronizarCancelamentoExterno(
      item.mensalidade,
      item.schoolId,
      item.planoId,
      'baixa_manual',
      pessoaId
    )
  }

  const comCobrancaExterna = baixadasComSync.filter(
    (item) => item.mensalidade.asaas_payment_id
  ).length

  await auditarFaturamentoMassa(pessoaId, schoolId, 'faturamento_mensalidades', {
    quantidade: baixadas,
    ignoradas: ignoradas.length,
    operacao: 'baixa_manual',
    forma: baixa.forma.trim(),
    cobrancas_externas_cancelamento: comCobrancaExterna,
  })

  return { baixadas, ignoradas, comCobrancaExterna }
}

export async function isentarMensalidades(ids: string[], motivo: string, pessoaId?: string | null) {
  await exigirPermissao(pessoaId, FAT_RECURSO_COBRANCAS, 'editar')
  if (!ids || ids.length === 0) throw new Error('Selecione ao menos uma mensalidade')
  if (!motivo.trim()) throw new Error('Informe o motivo da isenção')
  return alterarSituacaoMensalidades(ids, 'isento', motivo.trim(), pessoaId, 'isencao')
}

export async function cancelarMensalidades(ids: string[], motivo: string, pessoaId?: string | null) {
  await exigirPermissao(pessoaId, FAT_RECURSO_COBRANCAS, 'editar')
  if (!ids || ids.length === 0) throw new Error('Selecione ao menos uma mensalidade')
  if (!motivo.trim()) throw new Error('Informe o motivo do cancelamento')
  return alterarSituacaoMensalidades(ids, 'cancelado', motivo.trim(), pessoaId, 'cancelamento')
}

async function alterarSituacaoMensalidades(
  ids: string[],
  situacao: 'isento' | 'cancelado',
  motivo: string,
  pessoaId: string | null | undefined,
  operacao: string
) {
  const { data: mensalidades } = await supabase
    .from('faturamento_mensalidades')
    .select('id, situacao, plano_id, competencia, asaas_payment_id, asaas_ambiente, asaas_status')
    .in('id', ids)

  const pendentes = ((mensalidades || []) as any[]).filter(m => m.situacao === 'pendente')
  const planoIds = [...new Set(pendentes.map((m) => m.plano_id).filter(Boolean))]
  const planosDe = new Map<string, { school_id: string }>()
  if (planoIds.length > 0) {
    const { data: planos } = await supabase
      .from('faturamento_planos')
      .select('id, school_id')
      .in('id', planoIds)
    for (const p of ((planos || []) as any[])) planosDe.set(p.id, p)
  }

  if (pendentes.length > 0) {
    await cancelarGruposAtivosDasMensalidades(
      pendentes.map((m: any) => m.id),
      operacao,
      pessoaId
    )
  }

  let alteradas = 0
  let schoolId: string | null = null
  const alteradasComSync: Array<{ mensalidade: any; schoolId: string; planoId: string }> = []
  for (const m of pendentes) {
    const { error } = await supabase
      .from('faturamento_mensalidades')
      .update({ situacao, observacao: motivo, baixa_por: pessoaId || null })
      .eq('id', m.id)
      .eq('situacao', 'pendente')
    if (!error) {
      alteradas++
      const plano = planosDe.get(m.plano_id)
      if (plano) alteradasComSync.push({ mensalidade: m, schoolId: plano.school_id, planoId: m.plano_id })
    }
  }

  const primeiroPlano = pendentes.length > 0 ? planosDe.get(pendentes[0].plano_id) : null
  schoolId = primeiroPlano?.school_id || null

  for (const item of alteradasComSync) {
    await sincronizarCancelamentoExterno(
      item.mensalidade,
      item.schoolId,
      item.planoId,
      operacao,
      pessoaId
    )
  }

  await auditarFaturamentoMassa(pessoaId, schoolId, 'faturamento_mensalidades', {
    quantidade: alteradas,
    operacao,
    motivo,
  })

  return { alteradas }
}

// ------- Plano individual e saída (US4) -------

export type PlanoDetalhado = {
  id: string
  school_id: string
  matricula_id: string
  ano_letivo_id: string
  responsavel_id: string | null
  responsavel_nome: string | null
  aluno_nome: string
  turma_nome: string
  valor_mensalidade: number
  dia_vencimento: number
  mes_inicial: number
  mes_final: number
  qtd_mensalidades: number
  config_origem_id: string | null
  situacao: string
  cobrancasAntecipadas: CobrancaAntecipadaResumo[]
  mensalidades: {
    id: string
    competencia: string
    numero_parcela: number
    valor: number
    valor_original: number | null
    desconto_valor: number
    desconto_percentual: number | null
    desconto_motivo: string | null
    cobranca_antecipada_id: string | null
    desconto: DescontoInfo | null
    vencimento: string
    situacao: 'pendente' | 'pago' | 'cancelado' | 'isento'
    pago_em: string | null
    forma_baixa: string | null
    asaas_payment_id: string | null
    invoice_url: string | null
    sincronizacao: StatusSincronizacaoAsaas
  }[]
}

export async function getPlanoPorMatricula(matriculaId: string): Promise<PlanoDetalhado | null> {
  const { data: plano } = await supabase
    .from('faturamento_planos')
    .select('*')
    .eq('matricula_id', matriculaId)
    .maybeSingle()
  if (!plano) return null

  const [{ data: mensalidades }, mat] = await Promise.all([
    supabase
      .from('faturamento_mensalidades')
      .select('id, competencia, numero_parcela, valor, valor_original, desconto_valor, desconto_percentual, desconto_motivo, desconto_aplicado_por, desconto_aplicado_em, cobranca_antecipada_id, vencimento, situacao, pago_em, forma_baixa, asaas_payment_id, asaas_ambiente, asaas_status, invoice_url, sincronizado_em')
      .eq('plano_id', plano.id)
      .order('competencia', { ascending: true }),
    nomeMatricula(matriculaId),
  ])

  const listaMens = (mensalidades || []) as any[]
  const sincronizacaoPorId = await obterEstadosSincronizacaoAsaas(listaMens.map((m) => m.id))
  const pessoasDesconto = await carregarNomesPessoas(
    listaMens.map((m) => m.desconto_aplicado_por || '').filter(Boolean)
  )
  const { data: gruposRaw } = await supabase
    .from('faturamento_cobrancas_antecipadas')
    .select('id')
    .eq('plano_id', plano.id)
  const gruposPlano = await carregarGruposAntecipadosPorIds(
    ((gruposRaw || []) as Array<{ id: string }>).map((g) => g.id)
  )
  for (const [id, nome] of gruposPlano.pessoas.entries()) {
    if (!pessoasDesconto.has(id)) pessoasDesconto.set(id, nome)
  }
  const cobrancasAntecipadas = [...gruposPlano.grupos.values()].sort((a, b) =>
    a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0
  )

  let responsavelNome: string | null = null
  if (plano.responsavel_id) {
    const { data: resp } = await supabase
      .from('people')
      .select('nome_completo')
      .eq('id', plano.responsavel_id)
      .maybeSingle()
    responsavelNome = resp?.nome_completo || null
  }

  const { data: matFull } = await supabase
    .from('academico_matriculas')
    .select('turma:turma_id(nome), ano:ano_letivo_id(data_inicio)')
    .eq('id', matriculaId)
    .maybeSingle()

  return {
    id: plano.id,
    school_id: plano.school_id,
    matricula_id: plano.matricula_id,
    ano_letivo_id: plano.ano_letivo_id,
    responsavel_id: plano.responsavel_id,
    responsavel_nome: responsavelNome,
    aluno_nome: mat.aluno_nome || 'Aluno',
    turma_nome: (matFull as any)?.turma?.nome || '—',
    valor_mensalidade: Number(plano.valor_mensalidade),
    dia_vencimento: plano.dia_vencimento,
    mes_inicial: plano.mes_inicial,
    mes_final: plano.mes_final,
    qtd_mensalidades: plano.qtd_mensalidades,
    config_origem_id: plano.config_origem_id,
    situacao: plano.situacao,
    cobrancasAntecipadas,
    mensalidades: listaMens.map(m => ({
      id: m.id,
      competencia: String(m.competencia).slice(0, 10),
      numero_parcela: Number(m.numero_parcela) || 0,
      valor: Number(m.valor),
      valor_original:
        m.valor_original === null || m.valor_original === undefined
          ? null
          : Number(m.valor_original) || 0,
      desconto_valor: Number(m.desconto_valor) || 0,
      desconto_percentual:
        m.desconto_percentual === null || m.desconto_percentual === undefined
          ? null
          : Number(m.desconto_percentual) || null,
      desconto_motivo: m.desconto_motivo ?? null,
      cobranca_antecipada_id: m.cobranca_antecipada_id || null,
      desconto: montarDescontoInfo(m as MensalidadeCobrancaRow, pessoasDesconto),
      vencimento: String(m.vencimento).slice(0, 10),
      situacao: m.situacao,
      pago_em: m.pago_em ? String(m.pago_em).slice(0, 10) : null,
      forma_baixa: m.forma_baixa ?? null,
      asaas_payment_id: m.asaas_payment_id || null,
      invoice_url: m.invoice_url || null,
      sincronizacao:
        sincronizacaoPorId.get(m.id) ||
        ({
          estado: 'nao_enviada',
          rotulo: rotuloSincronizacaoAsaas('nao_enviada'),
          invoice_url: m.invoice_url || null,
          asaas_payment_id: m.asaas_payment_id || null,
          asaas_status: m.asaas_status || null,
          sincronizado_em: m.sincronizado_em || null,
          erro: null,
          acao_pendente: null,
          disponivel_em: null,
        } as StatusSincronizacaoAsaas),
    })),
  }
}

export type PlanoIndividualInput = {
  matricula_id: string
  valor_mensalidade: number
  dia_vencimento: number
  mes_inicial: number
  mes_final: number
  responsavel_id?: string | null
  config_origem_id?: string | null
}

function validarPlanoInput(input: Omit<PlanoIndividualInput, 'matricula_id'>, dataInicio?: string | null) {
  const erros = validarPlanoMatricula(input, dataInicio)
  const mensagem = [
    erros.valor_mensalidade,
    erros.dia_vencimento,
    erros.mes_inicial,
    erros.mes_final,
    erros.responsavel_id,
  ].find(Boolean)
  if (mensagem) throw new Error(mensagem)
}

function hojeCorte(): string {
  const agora = new Date()
  const ano = agora.getFullYear()
  const mes = String(agora.getMonth() + 1).padStart(2, '0')
  const dia = String(agora.getDate()).padStart(2, '0')
  return `${ano}-${mes}-${dia}`
}

export async function criarPlanoIndividual(
  schoolId: string,
  input: PlanoIndividualInput,
  pessoaId?: string | null
) {
  await exigirPermissao(pessoaId, FAT_RECURSO_COBRANCAS, 'criar')

  const { data: mat } = await supabase
    .from('academico_matriculas')
    .select('id, school_id, ano_letivo_id, aluno_id, data_matricula, ano:ano_letivo_id(data_inicio)')
    .eq('id', input.matricula_id)
    .eq('school_id', schoolId)
    .maybeSingle()
  if (!mat) throw new Error('Matrícula não encontrada')

  const dataInicio = (mat as any)?.ano?.data_inicio
    ? String((mat as any).ano.data_inicio).slice(0, 10)
    : null
  validarPlanoInput(input, dataInicio)

  const responsavel = await obterResponsavelFinanceiroAtivo(mat.aluno_id)
  if (!responsavel || !responsavel.ativo) {
    throw new Error('Defina o responsável financeiro do aluno antes de criar o plano')
  }

  const { data: existente } = await supabase
    .from('faturamento_planos')
    .select('id')
    .eq('matricula_id', input.matricula_id)
    .maybeSingle()
  if (existente) throw new Error('Esta matrícula já possui plano — edite o plano existente')

  const anoRef = dataInicio ? anoDeDataISO(dataInicio) : new Date().getFullYear()
  const qtd = input.mes_final - input.mes_inicial + 1
  const { data: plano, error: erroPlano } = await supabase
    .from('faturamento_planos')
    .insert({
      school_id: schoolId,
      matricula_id: input.matricula_id,
      ano_letivo_id: mat.ano_letivo_id,
      responsavel_id: responsavel.id,
      valor_mensalidade: input.valor_mensalidade,
      dia_vencimento: input.dia_vencimento,
      mes_inicial: input.mes_inicial,
      mes_final: input.mes_final,
      qtd_mensalidades: qtd,
      config_origem_id: input.config_origem_id || null,
      situacao: 'ativo',
    })
    .select()
    .single()
  if (erroPlano || !plano) throw new Error('Não foi possível criar o plano')

  const mensalidades = gerarCompetencias(anoRef, input.mes_inicial, input.mes_final).map((comp, idx) => {
    const [a, m] = comp.split('-').map(Number)
    const vencimentoBase = calcularVencimento(a, m, input.dia_vencimento)
    return {
      plano_id: plano.id,
      competencia: comp,
      numero_parcela: idx + 1,
      valor: input.valor_mensalidade,
      vencimento:
        idx === 0
          ? ajustarVencimentoPrimeiraParcela(
              vencimentoBase,
              (mat as { data_matricula?: string | null }).data_matricula
            )
          : vencimentoBase,
      situacao: 'pendente',
    }
  })
  const { error: erroMens } = await supabase.from('faturamento_mensalidades').insert(mensalidades)
  if (erroMens) {
    await supabase.from('faturamento_planos').delete().eq('id', plano.id)
    throw new Error('Não foi possível gerar as mensalidades')
  }

  const mat2 = await nomeMatricula(input.matricula_id)
  await auditarFaturamento('criar', 'faturamento_planos', plano.id, pessoaId, schoolId, mat2.aluno_nome, null, {
    matricula_id: input.matricula_id, valor: input.valor_mensalidade,
  })
  try {
    await enfileirarCobrancasAutomaticas({
      schoolId,
      planoIds: [String(plano.id)],
      origemAuditoria: 'enfileiramento_plano_individual',
    })
  } catch {
    // A emissão externa é retomada pela varredura/cron sem bloquear a criação do plano.
  }
  return getPlanoPorMatricula(input.matricula_id)
}

export async function atualizarPlano(
  planoId: string,
  patch: Partial<Omit<PlanoIndividualInput, 'matricula_id' | 'config_origem_id'>>,
  pessoaId?: string | null,
  opts?: { manterConfiguracaoPadrao?: boolean }
) {
  await exigirPermissao(pessoaId, FAT_RECURSO_COBRANCAS, 'editar')

  const { data: anterior } = await supabase
    .from('faturamento_planos')
    .select('*')
    .eq('id', planoId)
    .maybeSingle()
  if (!anterior) throw new Error('Plano não encontrado')

  const { data: matInfo } = await supabase
    .from('academico_matriculas')
    .select('aluno_id, data_matricula, ano:ano_letivo_id(data_inicio)')
    .eq('id', anterior.matricula_id)
    .maybeSingle()
  const dataInicio = (matInfo as any)?.ano?.data_inicio
    ? String((matInfo as any).ano.data_inicio).slice(0, 10)
    : null
  const dataMatricula = (matInfo as any)?.data_matricula
    ? String((matInfo as any).data_matricula).slice(0, 10)
    : null
  const anoRef = dataInicio ? anoDeDataISO(dataInicio) : new Date().getFullYear()

  const responsavel = matInfo?.aluno_id
    ? await obterResponsavelFinanceiroAtivo(matInfo.aluno_id)
    : null
  const responsavelAtivo = responsavel && responsavel.ativo ? responsavel : null

  const novo = {
    valor_mensalidade: patch.valor_mensalidade ?? Number(anterior.valor_mensalidade),
    dia_vencimento: patch.dia_vencimento ?? anterior.dia_vencimento,
    mes_inicial: patch.mes_inicial ?? anterior.mes_inicial,
    mes_final: patch.mes_final ?? anterior.mes_final,
    responsavel_id: responsavelAtivo?.id || null,
  }
  validarPlanoInput(novo, dataInicio)

  const mudouFinanceiro =
    novo.valor_mensalidade !== Number(anterior.valor_mensalidade) ||
    novo.dia_vencimento !== anterior.dia_vencimento ||
    novo.mes_inicial !== anterior.mes_inicial ||
    novo.mes_final !== anterior.mes_final

  if (mudouFinanceiro) {
    const gruposAtivos = await listarGruposAtivosDoPlano(planoId)
    if (gruposAtivos.length > 0) {
      throw new Error(
        'Cancele a cobrança antecipada antes de alterar o valor ou os meses do plano'
      )
    }
  }

  const { error: erroUpdate } = await supabase
    .from('faturamento_planos')
    .update({
      ...novo,
      qtd_mensalidades: novo.mes_final - novo.mes_inicial + 1,
      config_origem_id:
        mudouFinanceiro && !opts?.manterConfiguracaoPadrao ? null : anterior.config_origem_id,
    })
    .eq('id', planoId)
  if (erroUpdate) throw new Error('Não foi possível atualizar o plano')

  if (mudouFinanceiro) {
    const competenciasDesejadas = gerarCompetencias(anoRef, novo.mes_inicial, novo.mes_final)
    const desejadas = new Set(competenciasDesejadas)

    const { data: mensalidades } = await supabase
      .from('faturamento_mensalidades')
      .select('id, competencia, numero_parcela, situacao, valor, valor_original, desconto_valor, vencimento, asaas_payment_id, asaas_ambiente, asaas_status, asaas_billing_type')
      .eq('plano_id', planoId)
      .order('numero_parcela', { ascending: true })

    const todas = ((mensalidades || []) as any[]).map((m) => ({
      ...m,
      competencia: String(m.competencia).slice(0, 10),
      vencimento: String(m.vencimento || '').slice(0, 10),
    }))

    let maiorNumero = todas.reduce(
      (maior, m) => Math.max(maior, Number(m.numero_parcela) || 0),
      0
    )

    const competenciasExistentes = new Set(todas.map((m) => m.competencia))

    for (const m of todas) {
      // Pagas são imutáveis: valor, vencimento, número e situação.
      if (m.situacao === 'pago') continue

      // Isentas e canceladas são preservadas como estão (não reativa).
      if (m.situacao === 'isento' || m.situacao === 'cancelado') continue

      if (desejadas.has(m.competencia)) {
        // Meses com desconto manual preservam valor/vencimento atuais (spec 057).
        const temDesconto =
          (Number(m.desconto_valor) || 0) > 0 ||
          (m.valor_original !== null && m.valor_original !== undefined)
        if (temDesconto) continue

        const [ano, mes] = m.competencia.split('-').map(Number)
        const vencimentoBase = calcularVencimento(ano, mes, novo.dia_vencimento)
        const novoVencimento =
          m.competencia === competenciasDesejadas[0]
            ? ajustarVencimentoPrimeiraParcela(vencimentoBase, dataMatricula)
            : vencimentoBase
        const { error } = await supabase
          .from('faturamento_mensalidades')
          .update({
            valor: novo.valor_mensalidade,
            vencimento: novoVencimento,
          })
          .eq('id', m.id)
          .eq('situacao', 'pendente')
        if (error) throw new Error('Plano atualizado, mas houve falha ao ajustar as mensalidades')
        const valorOuVencimentoMudou =
          Number(m.valor) !== Number(novo.valor_mensalidade) ||
          String(m.vencimento).slice(0, 10) !== novoVencimento
        if (valorOuVencimentoMudou && m.asaas_payment_id && statusPermiteAtualizarOuCancelar(m.asaas_status)) {
          const ambiente = await resolverAmbienteMensalidade(m, anterior.school_id)
          if (ambiente) {
            await enfileirarEProcessarOperacao({
              schoolId: anterior.school_id,
              mensalidadeId: m.id,
              planoId,
              ambiente,
              acao: 'atualizar',
              payload: {
                mensalidade_id: m.id,
                plano_id: planoId,
                asaas_payment_id: m.asaas_payment_id,
                billing_type: m.asaas_billing_type || 'UNDEFINED',
                value: Number(novo.valor_mensalidade),
                due_date: novoVencimento,
              },
              pessoaId,
            })
          }
        }
      } else {
        const { error } = await supabase
          .from('faturamento_mensalidades')
          .update({ situacao: 'cancelado' })
          .eq('id', m.id)
          .eq('situacao', 'pendente')
        if (error) throw new Error('Plano atualizado, mas houve falha ao cancelar mensalidades')
        await sincronizarCancelamentoExterno(
          m,
          anterior.school_id,
          planoId,
          'competencia_removida_plano',
          pessoaId
        )
      }
    }

    const novas = competenciasDesejadas
      .filter((competencia) => !competenciasExistentes.has(competencia))
      .map((competencia) => {
        const [ano, mes] = competencia.split('-').map(Number)
        maiorNumero += 1
        const vencimentoBase = calcularVencimento(ano, mes, novo.dia_vencimento)
        return {
          plano_id: planoId,
          competencia,
          numero_parcela: maiorNumero,
          valor: novo.valor_mensalidade,
          vencimento:
            competencia === competenciasDesejadas[0]
              ? ajustarVencimentoPrimeiraParcela(vencimentoBase, dataMatricula)
              : vencimentoBase,
          situacao: 'pendente',
        }
      })

    if (novas.length > 0) {
      const { error } = await supabase.from('faturamento_mensalidades').insert(novas)
      if (error) throw new Error('Plano atualizado, mas houve falha ao gerar as novas mensalidades')
    }
  }

  const { data: atualizado } = await supabase
    .from('faturamento_planos')
    .select('*')
    .eq('id', planoId)
    .single()
  const mat = await nomeMatricula(anterior.matricula_id)
  await auditarFaturamento('editar', 'faturamento_planos', planoId, pessoaId, anterior.school_id, mat.aluno_nome, anterior, atualizado)
  try {
    await enfileirarCobrancasAutomaticas({
      schoolId: anterior.school_id,
      planoIds: [planoId],
      origemAuditoria: 'enfileiramento_plano_atualizado',
    })
  } catch {
    // A fila é retomada pela varredura/cron sem desfazer a atualização local.
  }
  return getPlanoPorMatricula(anterior.matricula_id)
}

export async function excluirPlano(planoId: string, pessoaId?: string | null) {
  await exigirPermissao(pessoaId, FAT_RECURSO_COBRANCAS, 'excluir')

  const { data: plano } = await supabase
    .from('faturamento_planos')
    .select('*, mensalidades:faturamento_mensalidades(*)')
    .eq('id', planoId)
    .maybeSingle()
  if (!plano) throw new Error('Plano não encontrado')

  const mensalidades = ((plano as any).mensalidades || []) as any[]
  if (mensalidades.some((m) => m.situacao === 'pago')) {
    throw new Error('Não é possível remover: o plano possui mensalidades pagas.')
  }

  const pendentesEnviadas = mensalidades
    .filter((m) => m.situacao === 'pendente' && m.asaas_payment_id && statusPermiteAtualizarOuCancelar(m.asaas_status))
    .map((m) => ({ ...m, __removida: true }))

  await cancelarGruposAtivosDoPlano(planoId, 'exclusao_plano', pessoaId)

  const { error } = await supabase.from('faturamento_planos').delete().eq('id', planoId)
  if (error) throw new Error('Não foi possível excluir o plano')

  const mat = await nomeMatricula(plano.matricula_id)
  await auditarFaturamento('excluir', 'faturamento_planos', planoId, pessoaId, plano.school_id, mat.aluno_nome, plano, null)

  for (const m of pendentesEnviadas) {
    await sincronizarCancelamentoExterno(
      m,
      plano.school_id,
      planoId,
      'exclusao_plano',
      pessoaId,
      mat.aluno_nome
    )
  }
}

export async function tratarSaidaMatricula(
  matriculaId: string,
  cancelarFuturas: boolean,
  pessoaId?: string | null
): Promise<{ canceladas: number }> {
  if (!cancelarFuturas)   return { canceladas: 0 }

  const { data: plano } = await supabase
    .from('faturamento_planos')
    .select('id, school_id')
    .eq('matricula_id', matriculaId)
    .maybeSingle()
  if (!plano) return { canceladas: 0 }

  const { data: mat } = await supabase
    .from('academico_matriculas')
    .select('data_saida')
    .eq('id', matriculaId)
    .maybeSingle()
  const corte = mat?.data_saida ? String(mat.data_saida).slice(0, 10) : hojeCorte()

  let query = supabase
    .from('faturamento_mensalidades')
    .select('id, competencia, asaas_payment_id, asaas_ambiente, asaas_status')
    .eq('plano_id', plano.id)
    .eq('situacao', 'pendente')
  if (corte) query = query.gt('vencimento', corte)
  const { data: futuras } = await query
  if (Array.isArray(futuras) && futuras.length > 0) {
    await cancelarGruposAtivosDasMensalidades(
      (futuras as Array<{ id: string }>).map((f) => f.id),
      'saida_matricula',
      pessoaId
    )
  }

  const infoSaida = await nomeMatricula(matriculaId)
  let canceladas = 0
  for (const f of (futuras || []) as any[]) {
    const { error } = await supabase
      .from('faturamento_mensalidades')
      .update({ situacao: 'cancelado', baixa_por: pessoaId || null })
      .eq('id', f.id)
      .eq('situacao', 'pendente')
    if (!error) {
      canceladas++
      await sincronizarCancelamentoExterno(
        f,
        plano.school_id,
        plano.id,
        'saida_aluno',
        pessoaId,
        infoSaida.aluno_nome
      )
    }
  }

  if (canceladas > 0) {
    await supabase.from('faturamento_planos').update({ situacao: 'encerrado' }).eq('id', plano.id)
    const info = await nomeMatricula(matriculaId)
    await auditarFaturamentoMassa(pessoaId, plano.school_id, 'faturamento_mensalidades', {
      quantidade: canceladas,
      operacao: 'cancelamento_saida',
      matricula_id: matriculaId,
      aluno: info.aluno_nome,
    })
  }

  return { canceladas }
}

export async function getResponsaveisDoAluno(alunoId: string) {
  const { data } = await supabase
    .from('responsavel_alunos')
    .select('responsavel_id, principal, responsavel:responsavel_id(id, nome_completo)')
    .eq('aluno_id', alunoId)
  return ((data || []) as any[]).map(v => ({
    id: v.responsavel?.id || v.responsavel_id,
    nome_completo: v.responsavel?.nome_completo || 'Responsável',
    principal: !!v.principal,
  }))
}

export async function getResponsaveisDaMatricula(matriculaId: string) {
  const { data: mat } = await supabase
    .from('academico_matriculas')
    .select('aluno_id')
    .eq('id', matriculaId)
    .maybeSingle()
  if (!mat) return []
  return getResponsaveisDoAluno(mat.aluno_id)
}

export type ResponsavelFinanceiroAluno = {
  id: string
  nome_completo: string
  ativo: boolean
}

export async function getResponsavelFinanceiroDoAluno(
  alunoId: string
): Promise<ResponsavelFinanceiroAluno | null> {
  if (!alunoId) return null
  const r = await obterResponsavelFinanceiroAtivo(alunoId)
  if (!r) return null
  return { id: r.id, nome_completo: r.nome_completo, ativo: r.ativo }
}

export async function getResponsavelFinanceiroDaMatricula(
  matriculaId: string
): Promise<ResponsavelFinanceiroAluno | null> {
  const { data: mat } = await supabase
    .from('academico_matriculas')
    .select('aluno_id')
    .eq('id', matriculaId)
    .maybeSingle()
  if (!mat?.aluno_id) return null
  return getResponsavelFinanceiroDoAluno(mat.aluno_id)
}
