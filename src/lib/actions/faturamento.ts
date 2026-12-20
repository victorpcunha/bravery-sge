'use server'

import { getSupabaseAdmin } from '@/lib/auth'
import { registrarAuditoria, registrarAuditoriaAgregada } from '@/lib/auditoria'
import {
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
  ConfigInput,
  FalhaLote,
  FiltroAsaasSituacao,
  FiltroSituacaoCobranca,
  FiltroTipoCobranca,
  ParcelaFinanceira,
  ResumoGeracao,
  ResultadoLote,
  StatusSincronizacaoAsaas,
  TipoCobranca,
} from '@/lib/faturamento-tipos'
import {
  obterResponsavelFinanceiroAtivo,
  obterEstadosSincronizacaoAsaas,
  enfileirarOperacaoAsaas,
  executarOperacaoAsaas,
} from '@/lib/asaas-integracao'
import { obterConfigAsaas } from '@/lib/asaas'
import {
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

export async function salvarConfiguracao(
  schoolId: string,
  input: ConfigFormInput,
  pessoaId?: string | null
) {
  await exigirPermissao(pessoaId, FAT_RECURSO_CONFIG, input.id ? 'editar' : 'criar')
  validarConfigInput(input)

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
    return data as ConfiguracaoRow
  }

  const { data, error } = await supabase
    .from('faturamento_configuracoes')
    .insert(payload)
    .select()
    .single()
  if (error) throw new Error('Não foi possível salvar a configuração')
  await auditarFaturamento('criar', 'faturamento_configuracoes', data.id, pessoaId, schoolId, data.titulo || `Configuração ${data.mes_inicial}–${data.mes_final}`, null, data)
  return data as ConfiguracaoRow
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

export async function sincronizarResponsavelFinanceiroDoAluno(
  alunoId: string,
  novoResponsavelId: string | null,
  pessoaId?: string | null,
  nomeAluno?: string | null
) {
  const alunoPromise = nomeAluno !== undefined
    ? Promise.resolve({ data: { nome_completo: nomeAluno }, error: null })
    : supabase
        .from('people')
        .select('nome_completo')
        .eq('id', alunoId)
        .maybeSingle()

  const [{ data: aluno }, { data: matriculas }] = await Promise.all([
    alunoPromise,
    supabase.from('academico_matriculas').select('id').eq('aluno_id', alunoId),
  ])
  const matriculaIds = ((matriculas || []) as Array<{ id: string }>).map((m) => m.id)
  if (matriculaIds.length === 0) return

  const { data: planos } = await supabase
    .from('faturamento_planos')
    .select('*')
    .in('matricula_id', matriculaIds)
    .eq('situacao', 'ativo')
  const listaPlanos = (planos || []) as any[]
  if (listaPlanos.length === 0) return

  const planoIds = listaPlanos.map((p) => p.id)
  const { data: mensalidadesPendentes } = await supabase
    .from('faturamento_mensalidades')
    .select('id, plano_id, situacao, asaas_payment_id, asaas_status, asaas_ambiente, competencia')
    .in('plano_id', planoIds)
    .eq('situacao', 'pendente')
    .not('asaas_payment_id', 'is', null)

  const planosParaAtualizar = listaPlanos.filter(
    (p) => (p.responsavel_id || null) !== (novoResponsavelId || null)
  )
  if (planosParaAtualizar.length > 0) {
    const { data: atualizados, error: erroAtualizacao } = await supabase
      .from('faturamento_planos')
      .update({ responsavel_id: novoResponsavelId || null })
      .in('id', planosParaAtualizar.map((p) => p.id))
      .select('*')

    if (!erroAtualizacao && atualizados) {
      const atualizadosPorId = new Map<string, any>(
        (atualizados as any[]).map((row) => [String(row.id), row])
      )
      await Promise.all(planosParaAtualizar.map(async (plano) => {
        const atualizado = atualizadosPorId.get(String(plano.id))
        const anterior = { ...plano }
        plano.responsavel_id = novoResponsavelId || null
        if (!atualizado) return
        await auditarFaturamento(
          'editar',
          'faturamento_planos',
          plano.id,
          pessoaId,
          plano.school_id,
          aluno?.nome_completo || null,
          anterior,
          atualizado
        )
      }))
    } else {
      // Fallback individual para preservar atualizações já possíveis se o lote falhar.
      for (const plano of planosParaAtualizar) {
        const anterior = { ...plano }
        const { data: atualizado, error } = await supabase
          .from('faturamento_planos')
          .update({ responsavel_id: novoResponsavelId || null })
          .eq('id', plano.id)
          .select('*')
          .single()
        if (error || !atualizado) continue
        await auditarFaturamento(
          'editar',
          'faturamento_planos',
          plano.id,
          pessoaId,
          plano.school_id,
          aluno?.nome_completo || null,
          anterior,
          atualizado
        )
        plano.responsavel_id = novoResponsavelId || null
      }
    }
  }

  // Cancela cobranças externas pendentes para reenvio ao novo responsável (ou bloqueio quando removido)
  for (const m of ((mensalidadesPendentes || []) as any[])) {
    if (!m.asaas_payment_id) continue
    if (!statusPermiteAtualizarOuCancelar(m.asaas_status)) continue
    const plano = listaPlanos.find((p) => p.id === m.plano_id)
    if (!plano) continue
    let ambiente: 'sandbox' | 'producao' = (m.asaas_ambiente === 'producao' ? 'producao' : 'sandbox')
    if (!m.asaas_ambiente) {
      const { obterConfigAsaas } = await import('@/lib/asaas')
      try {
        ambiente = obterConfigAsaas(plano.school_id).ambiente
      } catch {
        continue
      }
    }
    try {
      const operacao = await enfileirarOperacaoAsaas({
        schoolId: plano.school_id,
        mensalidadeId: m.id,
        planoId: plano.id,
        ambiente,
        acao: 'cancelar',
        payload: {
          mensalidade_id: m.id,
          plano_id: plano.id,
          asaas_payment_id: m.asaas_payment_id,
          aluno_nome: aluno?.nome_completo || null,
          motivo: novoResponsavelId
            ? 'troca_responsavel_financeiro'
            : 'remocao_responsavel_financeiro',
        },
      })
      if (operacao.situacao !== 'concluida') {
        await executarOperacaoAsaas(operacao, pessoaId || null)
      }
    } catch {
      // Falha ao enfileirar/executar é registrada como erro de sincronização quando possível
    }
  }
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
  const { simulados, jaConfiguradas } = await resolverPlanos(schoolId, abrangencia, overrides)

  const criados: string[] = []
  const falhas: FalhaLote[] = []
  const aCriar: Record<string, unknown>[] = []
  const mensalidadesBatch: Record<string, unknown>[] = []
  let preservados = jaConfiguradas

  const { data: ano } = await supabase
    .from('academico_anos_letivos')
    .select('data_inicio')
    .eq('id', abrangencia.anoLetivoId)
    .maybeSingle()
  const anoRef = ano?.data_inicio ? anoDeDataISO(String(ano.data_inicio).slice(0, 10)) : new Date().getFullYear()

  for (const s of simulados) {
    const { data: existente } = await supabase
      .from('faturamento_planos')
      .select('id')
      .eq('matricula_id', s.matricula.id)
      .maybeSingle()

    if (existente) {
      if (!opts.substituir) { preservados++; continue }
      const { data: pagas } = await supabase
        .from('faturamento_mensalidades')
        .select('id')
        .eq('plano_id', existente.id)
        .eq('situacao', 'pago')
        .limit(1)
      if (pagas && pagas.length > 0) {
        falhas.push({
          id: s.matricula.id, nome: s.matricula.aluno_nome,
          motivo: 'Plano possui mensalidades pagas e não pode ser substituído',
          proximoPasso: 'Ajuste o plano individualmente',
        })
        continue
      }
      await supabase.from('faturamento_planos').delete().eq('id', existente.id)
    }

    const qtd = s.mesFinal - s.mesInicial + 1
    const planoId = crypto.randomUUID()
    aCriar.push({
      id: planoId,
      school_id: schoolId,
      matricula_id: s.matricula.id,
      ano_letivo_id: abrangencia.anoLetivoId,
      responsavel_id: s.responsavelId,
      valor_mensalidade: s.valor,
      dia_vencimento: s.dia,
      mes_inicial: s.mesInicial,
      mes_final: s.mesFinal,
      qtd_mensalidades: qtd,
      config_origem_id: s.configId,
      situacao: 'ativo',
    })
    for (const [idx, comp] of gerarCompetencias(anoRef, s.mesInicial, s.mesFinal).entries()) {
      const [a, m] = comp.split('-').map(Number)
      mensalidadesBatch.push({
        plano_id: planoId,
        competencia: comp,
        numero_parcela: idx + 1,
        valor: s.valor,
        vencimento: calcularVencimento(a, m, s.dia),
        situacao: 'pendente',
      })
    }
    criados.push(planoId)
  }

  // Inserts em lote (planos e mensalidades) — 1 registro de auditoria agregado ao final
  for (let i = 0; i < aCriar.length; i += 200) {
    const { error } = await supabase.from('faturamento_planos').insert(aCriar.slice(i, i + 200))
    if (error) throw new Error('Não foi possível gerar os planos — nenhuma alteração foi aplicada')
  }
  for (let i = 0; i < mensalidadesBatch.length; i += 500) {
    const { error } = await supabase.from('faturamento_mensalidades').insert(mensalidadesBatch.slice(i, i + 500))
    if (error) {
      await supabase.from('faturamento_planos').delete().in('id', criados)
      throw new Error('Não foi possível gerar as mensalidades — nenhuma alteração foi aplicada')
    }
  }

  await auditarFaturamentoMassa(pessoaId, schoolId, 'faturamento_planos', {
    quantidade: criados.length,
    preservados,
    falhas: falhas.length,
    operacao: opts.substituir ? 'geracao_massa_substituicao' : 'geracao_massa',
  })

  return { criados, falhas, preservados }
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
        acao: 'Configurar em massa',
        href: '/faturamento/cobrancas',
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
    .select('id')
    .eq('id', pessoaId)
    .maybeSingle()
  if (!pessoa) throw new Error('Usuário não identificado')

  const { validarEscolaDaPessoa, validarPermissaoServer } = await import('./perfis')
  await validarEscolaDaPessoa(pessoaId, schoolId)
  await validarPermissaoServer(pessoaId, FAT_RECURSO_COBRANCAS, 'visualizar')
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

export async function listarCobrancas(
  schoolId: string | null,
  filtros: FiltrosCobrancas,
  pessoaId?: string | null
): Promise<{ total: number; itens: CobrancaItem[] }> {
  if (!schoolId) throw new Error('Selecione uma unidade escolar')
  await validarAcessoListagemCobrancas(pessoaId, schoolId)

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

  const planoDe = new Map(listaPlanos.map((p) => [p.id, p]))
  const matriculaIds = [...new Set(listaPlanos.map((p) => p.matricula_id).filter(Boolean))]

  const matDe = new Map<
    string,
    { aluno_nome: string; turma_nome: string; tipo_cobranca: TipoCobranca }
  >()
  for (const lote of chunksCobrancas(matriculaIds, TAMANHO_CHUNK_COBRANCAS)) {
    const { data: mats, error: erroMats } = await supabase
      .from('academico_matriculas')
      .select('id, turma:turma_id(nome, tipos_turma), aluno:aluno_id(nome_completo)')
      .in('id', lote)
    if (erroMats) throw new Error('Não foi possível carregar as cobranças')
    for (const row of (mats || []) as MatriculaCobrancaRow[]) {
      if (!row.id) continue
      matDe.set(row.id, {
        aluno_nome: row.aluno?.nome_completo || 'Aluno',
        turma_nome: row.turma?.nome || '—',
        tipo_cobranca: classificarTipoCobranca(row.turma?.tipos_turma),
      })
    }
  }

  const respIds = [
    ...new Set(listaPlanos.map((p) => p.responsavel_id).filter(Boolean) as string[]),
  ]
  let respDe = new Map<string, string>()
  if (respIds.length > 0) {
    const { data: resps } = await supabase
      .from('people')
      .select('id, nome_completo')
      .in('id', respIds)
    respDe = new Map(
      ((resps || []) as Array<{ id: string; nome_completo: string }>).map((r) => [
        r.id,
        r.nome_completo,
      ])
    )
  }

  const planoIds = listaPlanos.map((p) => p.id)
  const mensalidades: MensalidadeCobrancaRow[] = []
  for (const lote of chunksCobrancas(planoIds, TAMANHO_CHUNK_COBRANCAS)) {
    try {
      const loteMens = await buscarTodasAsPaginasCobrancas<MensalidadeCobrancaRow>((from, to) => {
        let q = supabase
          .from('faturamento_mensalidades')
          .select(
            'id, plano_id, competencia, numero_parcela, valor, vencimento, situacao, pago_em, forma_baixa, asaas_status, asaas_payment_id, asaas_ambiente, invoice_url, sincronizado_em'
          )
          .in('plano_id', lote)
          .order('vencimento', { ascending: true })
          .order('id', { ascending: true })
        if (filtros.competenciaDe) q = q.gte('competencia', filtros.competenciaDe)
        if (filtros.competenciaAte) q = q.lte('competencia', filtros.competenciaAte)
        return q.range(from, to)
      })
      mensalidades.push(...loteMens)
    } catch {
      throw new Error('Não foi possível carregar as cobranças')
    }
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

  const hoje = hojeISO()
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
      } as StatusSincronizacaoAsaas)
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
    }
  })

  return { total, itens }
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

  await auditarFaturamentoMassa(pessoaId, schoolId, 'faturamento_mensalidades', {
    quantidade: baixadas,
    ignoradas: ignoradas.length,
    operacao: 'baixa_manual',
    forma: baixa.forma.trim(),
  })

  return { baixadas, ignoradas }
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
  mensalidades: {
    id: string
    competencia: string
    numero_parcela: number
    valor: number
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
      .select('id, competencia, numero_parcela, valor, vencimento, situacao, pago_em, forma_baixa, asaas_payment_id, asaas_ambiente, asaas_status, invoice_url, sincronizado_em')
      .eq('plano_id', plano.id)
      .order('competencia', { ascending: true }),
    nomeMatricula(matriculaId),
  ])

  const listaMens = (mensalidades || []) as any[]
  const sincronizacaoPorId = await obterEstadosSincronizacaoAsaas(listaMens.map((m) => m.id))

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
    mensalidades: listaMens.map(m => ({
      id: m.id,
      competencia: String(m.competencia).slice(0, 10),
      numero_parcela: Number(m.numero_parcela) || 0,
      valor: Number(m.valor),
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
    .select('id, school_id, ano_letivo_id, aluno_id, ano:ano_letivo_id(data_inicio)')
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
    return {
      plano_id: plano.id,
      competencia: comp,
      numero_parcela: idx + 1,
      valor: input.valor_mensalidade,
      vencimento: calcularVencimento(a, m, input.dia_vencimento),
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
  return getPlanoPorMatricula(input.matricula_id)
}

export async function atualizarPlano(
  planoId: string,
  patch: Partial<Omit<PlanoIndividualInput, 'matricula_id' | 'config_origem_id'>>,
  pessoaId?: string | null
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
    .select('aluno_id, ano:ano_letivo_id(data_inicio)')
    .eq('id', anterior.matricula_id)
    .maybeSingle()
  const dataInicio = (matInfo as any)?.ano?.data_inicio
    ? String((matInfo as any).ano.data_inicio).slice(0, 10)
    : null
  const anoRef = dataInicio ? anoDeDataISO(dataInicio) : new Date().getFullYear()

  const responsavel = matInfo?.aluno_id
    ? await obterResponsavelFinanceiroAtivo(matInfo.aluno_id)
    : null
  if (!responsavel || !responsavel.ativo) {
    throw new Error('Defina o responsável financeiro do aluno antes de atualizar o plano')
  }

  const novo = {
    valor_mensalidade: patch.valor_mensalidade ?? Number(anterior.valor_mensalidade),
    dia_vencimento: patch.dia_vencimento ?? anterior.dia_vencimento,
    mes_inicial: patch.mes_inicial ?? anterior.mes_inicial,
    mes_final: patch.mes_final ?? anterior.mes_final,
    responsavel_id: responsavel.id,
  }
  validarPlanoInput(novo, dataInicio)

  const mudouFinanceiro =
    novo.valor_mensalidade !== Number(anterior.valor_mensalidade) ||
    novo.dia_vencimento !== anterior.dia_vencimento ||
    novo.mes_inicial !== anterior.mes_inicial ||
    novo.mes_final !== anterior.mes_final

  const { error: erroUpdate } = await supabase
    .from('faturamento_planos')
    .update({
      ...novo,
      qtd_mensalidades: novo.mes_final - novo.mes_inicial + 1,
      config_origem_id: mudouFinanceiro ? null : anterior.config_origem_id,
    })
    .eq('id', planoId)
  if (erroUpdate) throw new Error('Não foi possível atualizar o plano')

  if (mudouFinanceiro) {
    const competenciasDesejadas = gerarCompetencias(anoRef, novo.mes_inicial, novo.mes_final)
    const desejadas = new Set(competenciasDesejadas)

    const { data: mensalidades } = await supabase
      .from('faturamento_mensalidades')
      .select('id, competencia, numero_parcela, situacao, valor, vencimento, asaas_payment_id, asaas_ambiente, asaas_status, asaas_billing_type')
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
        const [ano, mes] = m.competencia.split('-').map(Number)
        const novoVencimento = calcularVencimento(ano, mes, novo.dia_vencimento)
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
        return {
          plano_id: planoId,
          competencia,
          numero_parcela: maiorNumero,
          valor: novo.valor_mensalidade,
          vencimento: calcularVencimento(ano, mes, novo.dia_vencimento),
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
