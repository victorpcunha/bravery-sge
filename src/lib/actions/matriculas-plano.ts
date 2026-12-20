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
  plano: PlanoCobrancaInput & { responsavel_id: string },
  dataInicio: string | null
): string | null {
  const erros = validarPlanoMatricula(plano, dataInicio, { exigirResponsavel: true })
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
    .select('school_id, ano_letivo_id')
    .eq('id', matriculaId)
    .maybeSingle()
  return data as { school_id: string; ano_letivo_id: string } | null
}

async function dataInicioDoAno(anoLetivoId: string): Promise<string | null> {
  const { data } = await supabase
    .from('academico_anos_letivos')
    .select('data_inicio')
    .eq('id', anoLetivoId)
    .maybeSingle()
  return data?.data_inicio ? String(data.data_inicio).slice(0, 10) : null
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

  let responsavelFinanceiroId: string | null = null
  if (plano?.configurar) {
    const turmaId = input.matricula.turma_id || ''
    const tipos = await tipoDaTurma(turmaId)
    if (!permitePlanoIndividual(tipos)) {
      throw new Error('Plano de cobrança individual disponível apenas para AEE ou Atividade Complementar')
    }

    const responsavel = await obterResponsavelFinanceiroAtivo(input.matricula.aluno_id)
    if (!responsavel || !responsavel.ativo) {
      throw new Error(
        'Defina o responsável financeiro do aluno antes de configurar o plano (aba Responsáveis do cadastro do aluno)'
      )
    }
    responsavelFinanceiroId = responsavel.id

    const anoLetivoId = editar
      ? matriculaAtual!.ano_letivo_id
      : input.matricula.ano_letivo_id
    const dataInicio = await dataInicioDoAno(anoLetivoId)
    const erro = primeiroErroPlano({ ...plano, responsavel_id: responsavel.id }, dataInicio)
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

  if (!plano) {
    return { matriculaId: idFinal, plano: await getPlanoPorMatricula(idFinal) }
  }

  if (!plano.configurar) {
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
    }
    return { matriculaId: idFinal, plano: null }
  }

  try {
    if (planoExistente) {
      await atualizarPlano(planoExistente.id, {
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

  return { matriculaId: idFinal, plano: await getPlanoPorMatricula(idFinal) }
}
