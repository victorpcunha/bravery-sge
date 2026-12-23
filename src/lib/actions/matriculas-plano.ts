'use server'

import { getSupabaseAdmin } from '@/lib/auth'
import { createMatricula, updateMatricula } from './matriculas'
import {
  atualizarPlano,
  criarPlanoIndividual,
  excluirPlano,
  getPlanoPorMatricula,
  type PlanoDetalhado,
} from './faturamento'
import { validarPermissaoEstrita } from './perfis'
import { obterResponsavelFinanceiroAtivo } from '@/lib/asaas-integracao'
import { MESES_PT, mesDeDataISO, resolverConfiguracao } from '@/lib/faturamento-calculo'
import {
  permitePlanoIndividual,
  validarPlanoMatricula,
  type PlanoCobrancaInput,
} from '@/lib/matriculas-regras'

const supabase = getSupabaseAdmin()

export type SalvarMatriculaComPlanoInput = {
  modo: 'criar' | 'editar'
  matriculaId?: string
  matricula: {
    school_id?: string | null
    aluno_id: string
    ano_letivo_id: string
    turma_id: string
    etapa_ensino_id?: string | null
    subetapa_id?: string | null
    data_matricula: string
    forma_ingresso: string
    escolarizacao_externa: string
    observacoes?: string | null
    transporte_responsavel?: string
    transporte_veiculos?: unknown
    turma_multi?: string | null
    carga_horaria_iftp?: string | number | null
    aee_funcao_cognitiva?: boolean
    aee_vida_autonoma?: boolean
    aee_enriquecimento?: boolean
    aee_informatica?: boolean
    aee_libras?: boolean
    aee_portugues_sl?: boolean
    aee_soroban?: boolean
    aee_braille?: boolean
    aee_orientacao?: boolean
    aee_caa?: boolean
    aee_recursos?: boolean
    veiculo_bicicleta?: boolean
    veiculo_microonibus?: boolean
    veiculo_onibus?: boolean
    veiculo_tracao?: boolean
    veiculo_vans?: boolean
    veiculo_outro?: boolean
    veiculo_aqua_5?: boolean
    veiculo_aqua_15?: boolean
    veiculo_aqua_35?: boolean
    veiculo_aqua_mais?: boolean
  }
  plano?: PlanoCobrancaInput
}

export type SalvarMatriculaComPlanoResult = {
  matriculaId: string
  plano: PlanoDetalhado | null
  aviso?: string
}

function primeiroErroPlano(
  plano: PlanoCobrancaInput & { responsavel_id: string | null },
  dataInicio: string | null,
  opts: { exigirResponsavel?: boolean } = { exigirResponsavel: true }
): string | null {
  const erros = validarPlanoMatricula(plano, dataInicio, {
    exigirResponsavel: opts.exigirResponsavel !== false,
  })
  return [
    erros.valor_mensalidade,
    erros.dia_vencimento,
    erros.mes_inicial,
    erros.mes_final,
    erros.responsavel_id,
  ].find(Boolean) || null
}

async function tipoDaTurma(turmaId: string): Promise<unknown> {
  const { data } = await supabase
    .from('turmas')
    .select('tipos_turma')
    .eq('id', turmaId)
    .maybeSingle()
  return data?.tipos_turma ?? null
}

async function dadosDaMatricula(matriculaId: string) {
  const { data } = await supabase
    .from('academico_matriculas')
    .select('school_id, ano_letivo_id, data_matricula, etapa_ensino_id')
    .eq('id', matriculaId)
    .maybeSingle()
  return data as {
    school_id: string
    ano_letivo_id: string
    data_matricula?: string | null
    etapa_ensino_id?: string | null
  } | null
}

/**
 * Recalcula automaticamente um plano PADRÃO quando a data de matrícula foi
 * corrigida (ou os meses estão inconsistentes), desde que ainda não exista
 * pagamento nem cobrança/operação em andamento no Asaas. Mantém o plano como
 * padrão (config_origem_id preservado). Retorna true se recalculou.
 */
async function tentarRecalcularPlanoPadrao(params: {
  schoolId: string
  anoLetivoId: string
  etapaEnsinoId: string | null
  dataMatricula: string
  dataMatriculaAnterior?: string | null
  planoExistente: PlanoDetalhado
  planoInformado?: PlanoCobrancaInput
  responsavelFinanceiroId: string | null
  pessoaId?: string | null
}): Promise<boolean> {
  const {
    schoolId, anoLetivoId, etapaEnsinoId, dataMatricula, dataMatriculaAnterior,
    planoExistente, planoInformado, responsavelFinanceiroId, pessoaId,
  } = params
  if (!planoExistente.config_origem_id) return false
  if (!planoInformado?.configurar) return false

  const mesmoPlanoInformado =
    Number(planoInformado.valor_mensalidade) === Number(planoExistente.valor_mensalidade) &&
    Number(planoInformado.dia_vencimento) === Number(planoExistente.dia_vencimento) &&
    Number(planoInformado.mes_inicial) === Number(planoExistente.mes_inicial) &&
    Number(planoInformado.mes_final) === Number(planoExistente.mes_final)
  if (!mesmoPlanoInformado) return false

  // Só recalcula automaticamente se nada foi pago nem enviado/em processamento no Asaas.
  const mensalidades = planoExistente.mensalidades || []
  if (mensalidades.some((m) => m.situacao !== 'pendente')) return false
  if (mensalidades.some((m) => Boolean(m.asaas_payment_id || m.sincronizacao?.asaas_payment_id))) {
    return false
  }
  // Desconto manual ou cobrança antecipada vinculada nunca são sobrescritos pelo recálculo.
  if (
    mensalidades.some(
      (m) =>
        (Number(m.desconto_valor) || 0) > 0 ||
        (m.valor_original !== null && m.valor_original !== undefined) ||
        Boolean(m.cobranca_antecipada_id)
    )
  ) {
    return false
  }
  const mensIds = mensalidades.map((m) => m.id)
  if (mensIds.length > 0) {
    const { data: ops } = await supabase
      .from('faturamento_asaas_operacoes')
      .select('id')
      .in('mensalidade_id', mensIds)
      .in('situacao', ['pendente', 'processando', 'erro'])
      .limit(1)
    if (ops && ops.length > 0) return false
  }

  const mesEntrada = mesDeDataISO(dataMatricula)
  if (!mesEntrada || mesEntrada < 1 || mesEntrada > 12) return false
  const { data: configsData } = await supabase
    .from('faturamento_configuracoes')
    .select('id, etapa_ids, mes_inicial, mes_final')
    .eq('school_id', schoolId)
    .eq('ano_letivo_id', anoLetivoId)
    .eq('ativo', true)
  const configs = (configsData || []) as Array<{
    id: string
    etapa_ids: string[] | null
    mes_inicial: number
    mes_final: number
  }>
  const resolvida = resolverConfiguracao(etapaEnsinoId || '', configs)
  if (resolvida.ambigua || !resolvida.configId) return false
  const cfg = configs.find((c) => c.id === resolvida.configId)
  if (!cfg) return false
  const expectedStart = Math.max(Number(cfg.mes_inicial), mesEntrada)
  const expectedFinal = Number(cfg.mes_final)
  if (expectedStart > expectedFinal) return false

  const dataAnterior = dataMatriculaAnterior ? String(dataMatriculaAnterior).slice(0, 10) : null
  const dataAtual = String(dataMatricula).slice(0, 10)
  const dataMudou = dataAnterior !== dataAtual
  const mesesDiferentes =
    Number(planoExistente.mes_inicial) !== expectedStart ||
    Number(planoExistente.mes_final) !== expectedFinal
  if (!dataMudou && !mesesDiferentes) return false

  try {
    await atualizarPlano(
      planoExistente.id,
      {
        valor_mensalidade: planoExistente.valor_mensalidade,
        dia_vencimento: planoExistente.dia_vencimento,
        mes_inicial: expectedStart,
        mes_final: expectedFinal,
        responsavel_id: responsavelFinanceiroId,
      },
      pessoaId,
      { manterConfiguracaoPadrao: true }
    )
    return true
  } catch {
    return false
  }
}

async function dataInicioDoAno(anoLetivoId: string): Promise<string | null> {
  const { data } = await supabase
    .from('academico_anos_letivos')
    .select('data_inicio')
    .eq('id', anoLetivoId)
    .maybeSingle()
  return data?.data_inicio ? String(data.data_inicio).slice(0, 10) : null
}

/**
 * Alerta quando a matrícula (nova ou com data alterada) não gera/ corresponde
 * ao plano automático, orientando o ajuste manual no card Plano de Cobrança.
 */
async function calcularAvisoFaturamento(params: {
  schoolId: string
  anoLetivoId: string
  etapaEnsinoId: string | null
  dataMatricula: string
  turmaIndividual: boolean
  planoFinal: PlanoDetalhado | null
  planoManualConfigurado: boolean
}): Promise<string | undefined> {
  if (params.turmaIndividual) return undefined
  const mesEntrada = mesDeDataISO(params.dataMatricula)
  if (!mesEntrada || mesEntrada < 1 || mesEntrada > 12) return undefined

  const { data: configsData } = await supabase
    .from('faturamento_configuracoes')
    .select('id, etapa_ids, mes_inicial, mes_final')
    .eq('school_id', params.schoolId)
    .eq('ano_letivo_id', params.anoLetivoId)
    .eq('ativo', true)
  const configs = (configsData || []) as Array<{
    id: string
    etapa_ids: string[] | null
    mes_inicial: number
    mes_final: number
  }>
  const resolvida = resolverConfiguracao(params.etapaEnsinoId || '', configs)
  const cfg = resolvida.configId
    ? configs.find((c) => c.id === resolvida.configId) || null
    : null
  const expectedStart = cfg ? Math.max(Number(cfg.mes_inicial), mesEntrada) : null
  const configFim = cfg ? Number(cfg.mes_final) : null

  if (!params.planoFinal) {
    if (params.planoManualConfigurado) return undefined
    if (resolvida.ambigua) {
      return 'Não foi possível gerar o plano automaticamente porque há mais de uma configuração de faturamento cobrindo a etapa desta matrícula. Ajuste a configuração ou configure o plano manualmente no card Plano de Cobrança.'
    }
    if (!cfg) {
      return 'Nenhum plano de cobrança foi gerado automaticamente porque não há configuração de faturamento para a etapa desta matrícula. Cadastre a configuração ou configure o plano manualmente no card Plano de Cobrança.'
    }
    if (expectedStart !== null && configFim !== null && expectedStart > configFim) {
      return `Nenhum plano de cobrança foi gerado automaticamente porque o mês de entrada (${MESES_PT[mesEntrada - 1]}) é posterior ao mês final da configuração (${MESES_PT[configFim - 1]}). Configure o plano manualmente no card Plano de Cobrança.`
    }
    return undefined
  }

  if (expectedStart !== null && params.planoFinal.mes_inicial !== expectedStart) {
    return `A data de matrícula (${MESES_PT[mesEntrada - 1]}) não corresponde ao período do plano de cobrança existente (${MESES_PT[params.planoFinal.mes_inicial - 1]} a ${MESES_PT[params.planoFinal.mes_final - 1]}). As mensalidades não são recalculadas automaticamente; revise o mês inicial/final no card Plano de Cobrança.`
  }
  return undefined
}

function planoParaCriacao(
  matriculaId: string,
  plano: PlanoCobrancaInput,
  responsavelId: string
) {
  return {
    matricula_id: matriculaId,
    valor_mensalidade: plano.valor_mensalidade,
    dia_vencimento: plano.dia_vencimento,
    mes_inicial: plano.mes_inicial,
    mes_final: plano.mes_final,
    responsavel_id: responsavelId,
  }
}

export async function salvarMatriculaComPlano(
  input: SalvarMatriculaComPlanoInput,
  pessoaId?: string | null
): Promise<SalvarMatriculaComPlanoResult> {
  const editar = input.modo === 'editar'
  if (editar && !input.matriculaId) {
    throw new Error('Matrícula não informada')
  }

  await validarPermissaoEstrita(
    pessoaId || '',
    'gestao-academica.matriculas',
    editar ? 'editar' : 'criar'
  )

  const matriculaId = input.matriculaId || null
  const matriculaAtual = editar ? await dadosDaMatricula(matriculaId!) : null
  if (editar && !matriculaAtual) throw new Error('Matrícula não encontrada')

  const plano = input.plano
  const planoExistente = matriculaId ? await getPlanoPorMatricula(matriculaId) : null
  const tiposTurma = await tipoDaTurma(input.matricula.turma_id || '')
  const turmaIndividual = permitePlanoIndividual(tiposTurma)
  const anoLetivoId = editar ? matriculaAtual!.ano_letivo_id : input.matricula.ano_letivo_id

  let responsavelFinanceiroId: string | null = null
  if (plano?.configurar) {
    const responsavel = await obterResponsavelFinanceiroAtivo(input.matricula.aluno_id)
    if (!responsavel || !responsavel.ativo) {
      if (!planoExistente) {
        throw new Error(
          'Defina o responsável financeiro do aluno antes de configurar o plano (aba Responsáveis do cadastro do aluno)'
        )
      }
    } else {
      responsavelFinanceiroId = responsavel.id
    }

    const dataInicio = await dataInicioDoAno(anoLetivoId)
    const erro = primeiroErroPlano(
      { ...plano, responsavel_id: responsavelFinanceiroId },
      dataInicio,
      { exigirResponsavel: !planoExistente }
    )
    if (erro) throw new Error(erro)

    await validarPermissaoEstrita(
      pessoaId || '',
      'faturamento.cobrancas',
      planoExistente ? 'editar' : 'criar'
    )
  } else if (plano && planoExistente) {
    await validarPermissaoEstrita(pessoaId || '', 'faturamento.cobrancas', 'excluir')
  }

  let matricula: { id: string; school_id: string } | null = null

  if (editar) {
    const { school_id: _school, aluno_id: _aluno, ano_letivo_id: _ano, ...dados } = input.matricula
    await updateMatricula(matriculaId!, dados, pessoaId)
  } else {
    matricula = await createMatricula({
      ...input.matricula,
      etapa_ensino_id: input.matricula.etapa_ensino_id ?? null,
    }, pessoaId)
  }

  const idFinal = editar ? matriculaId! : matricula!.id
  const schoolId = editar ? matriculaAtual!.school_id : matricula!.school_id
  const planoAposCriacao = !editar ? await getPlanoPorMatricula(idFinal) : null
  const planoBase = planoExistente || planoAposCriacao
  const etapaEfetiva =
    input.matricula.etapa_ensino_id ?? matriculaAtual?.etapa_ensino_id ?? null

  let recalculadoPadrao = false
  if (editar && planoExistente && plano?.configurar) {
    recalculadoPadrao = await tentarRecalcularPlanoPadrao({
      schoolId,
      anoLetivoId,
      etapaEnsinoId: etapaEfetiva,
      dataMatricula: input.matricula.data_matricula,
      dataMatriculaAnterior: matriculaAtual?.data_matricula,
      planoExistente,
      planoInformado: plano,
      responsavelFinanceiroId,
      pessoaId,
    })
  }

  if (!plano) {
    const planoFinal = await getPlanoPorMatricula(idFinal)
    const aviso = await calcularAvisoFaturamento({
      schoolId,
      anoLetivoId,
      etapaEnsinoId: input.matricula.etapa_ensino_id ?? null,
      dataMatricula: input.matricula.data_matricula,
      turmaIndividual,
      planoFinal,
      planoManualConfigurado: false,
    })
    return { matriculaId: idFinal, plano: planoFinal, aviso }
  }

  if (!plano.configurar) {
    // Em matrícula nova, o "Não" no card não remove o plano gerado automaticamente
    // pela configuração da escola (spec 056); apenas permite configurá-lo manualmente.
    if (planoExistente) {
      try {
        await excluirPlano(planoExistente.id, pessoaId)
      } catch (erro) {
        return {
          matriculaId: idFinal,
          plano: planoExistente,
          aviso: editar
            ? 'Matrícula atualizada, mas o plano não pôde ser salvo. Corrija no card e salve novamente.'
            : 'Matrícula criada, mas o plano não pôde ser salvo. Abra o card e tente novamente.',
        }
      }
      return { matriculaId: idFinal, plano: null }
    }
    const planoFinal = await getPlanoPorMatricula(idFinal)
    const aviso = await calcularAvisoFaturamento({
      schoolId,
      anoLetivoId,
      etapaEnsinoId: input.matricula.etapa_ensino_id ?? null,
      dataMatricula: input.matricula.data_matricula,
      turmaIndividual,
      planoFinal,
      planoManualConfigurado: false,
    })
    return { matriculaId: idFinal, plano: planoFinal, aviso }
  }

  try {
    if (recalculadoPadrao) {
      // Plano padrão já foi recalculado automaticamente (mês inicial/final e
      // vencimentos) pela correção da data de matrícula, preservando a origem.
    } else if (planoBase) {
      await atualizarPlano(planoBase.id, {
        valor_mensalidade: plano.valor_mensalidade,
        dia_vencimento: plano.dia_vencimento,
        mes_inicial: plano.mes_inicial,
        mes_final: plano.mes_final,
        responsavel_id: responsavelFinanceiroId,
      }, pessoaId)
    } else {
      await criarPlanoIndividual(
        schoolId,
        planoParaCriacao(idFinal, plano, responsavelFinanceiroId || ''),
        pessoaId
      )
    }
  } catch (erro) {
    if (editar) {
      return {
        matriculaId: idFinal,
        plano: await getPlanoPorMatricula(idFinal),
        aviso: 'Matrícula atualizada, mas o plano não pôde ser salvo. Corrija no card e salve novamente.',
      }
    }

    const { error: erroCompensacao } = await supabase
      .from('academico_matriculas')
      .delete()
      .eq('id', idFinal)

    if (erroCompensacao) {
      return {
        matriculaId: idFinal,
        plano: null,
        aviso: 'Matrícula criada, mas o plano não pôde ser salvo. Abra o card e tente novamente.',
      }
    }

    throw erro
  }

  const planoFinal = await getPlanoPorMatricula(idFinal)
  const aviso = await calcularAvisoFaturamento({
    schoolId,
    anoLetivoId,
    etapaEnsinoId: etapaEfetiva,
    dataMatricula: input.matricula.data_matricula,
    turmaIndividual,
    planoFinal,
    planoManualConfigurado: true,
  })
  return { matriculaId: idFinal, plano: planoFinal, aviso }
}
