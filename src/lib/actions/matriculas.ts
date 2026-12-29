'use server'

import { getSupabaseAdmin } from '@/lib/auth'
import { registrarAuditoria } from '@/lib/auditoria'
import {
  classificarTurma,
  codigoTurma,
  descreverConflito,
  exigeEtapa,
  listaDias,
  nomesTurnos,
  type VinculoAtivoAluno,
} from '@/lib/matriculas-regras'
import { garantirTurmaAberta } from './garantir-turma-aberta'
import { gerarPlanoAutomaticoDaMatricula } from '@/lib/faturamento-automatico'
import { exigirSessaoInterna } from '@/lib/sessoes/sessao-interna'

const supabase = getSupabaseAdmin()

async function dadosMatricula(matriculaId: string): Promise<{ aluno_nome?: string; school_id?: string }> {
  const { data } = await supabase
    .from('academico_matriculas')
    .select('school_id, aluno_id, people(nome_completo)')
    .eq('id', matriculaId)
    .maybeSingle()

  return {
    aluno_nome: (data as any)?.people?.nome_completo || null,
    school_id: (data as any)?.school_id || null,
  }
}

async function registrarMatricula(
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
    modulo: 'Alunos Matriculados',
    entidade,
    entidade_id,
    registro_nome: registro_nome || null,
    acao,
    dados_anteriores: dados_anteriores || null,
    dados_novos: dados_novos || null,
  })
}

async function garantirMatriculaTurmaAberta(matriculaId: string) {
  const { data } = await supabase
    .from('academico_matriculas')
    .select('turma_id')
    .eq('id', matriculaId)
    .maybeSingle()
  if (data?.turma_id) await garantirTurmaAberta(data.turma_id)
}

// ------- Tipos -------

export type Matricula = {
  id: string
  school_id: string
  aluno_id: string
  ano_letivo_id: string
  turma_id: string
  etapa_ensino_id: string | null
  subetapa_id: string | null
  data_matricula: string
  codigo_matricula: number | null
  codigo_inep: string | null
  forma_ingresso: string
  escolarizacao_externa: string
  observacoes: string | null
  transporte_responsavel: string
  transporte_veiculos: any
  situacao: string
  ativo: boolean
  created_at: string
  updated_at: string
  // Joins
  aluno?: { nome_completo: string; cpf: string }
  turma?: { nome: string; codigo_inep: string; tipos_turma: string[] | null; dias_funcionamento: string[] | null }
  etapa?: { etapa_nome: string }
  subetapa?: { nome: string }
}

export type Movimentacao = {
  id: string
  matricula_id: string
  tipo: 'Transferencia' | 'Reclassificacao' | 'Remanejamento' | 'Desistencia' | 'Obito'
  data_movimentacao: string
  data_registro: string
  profissional_id: string
  observacoes: string | null
  dados_complementares: any
  ativo: boolean
  created_at: string
  updated_at: string
  profissional?: { nome: string }
}

export type FiltrosMatriculas = {
  ano_letivo_id?: string
  turma_id?: string
  etapa_ensino_id?: string
}

// ------- Listagem -------

export async function getMatriculas(schoolId: string | null, filtros: FiltrosMatriculas) {
  let query = supabase
    .from('academico_matriculas')
    .select('*, aluno:aluno_id(nome_completo, cpf), turma:turma_id(nome, codigo_inep), etapa:etapa_ensino_id(etapa_nome), subetapa:subetapa_id(nome)')
    .eq('ativo', true)
    .order('codigo_matricula', { ascending: true })
    .order('created_at', { ascending: false })

  if (schoolId) query = query.eq('school_id', schoolId)

  if (filtros.ano_letivo_id) query = query.eq('ano_letivo_id', filtros.ano_letivo_id)
  if (filtros.turma_id) query = query.eq('turma_id', filtros.turma_id)
  if (filtros.etapa_ensino_id) query = query.eq('etapa_ensino_id', filtros.etapa_ensino_id)

  const { data, error } = await query
  if (error) throw error
  return data as any[]
}

export async function getVinculosAtivosAluno(
  alunoId: string,
  anoLetivoId: string,
  ignoreMatriculaId?: string | null
): Promise<VinculoAtivoAluno[]> {
  let query = supabase
    .from('academico_matriculas')
    .select('id, turma_id, data_matricula, situacao, turma:turma_id(nome, tipos_turma, turnos, dias_funcionamento), etapa:etapa_ensino_id(etapa_nome)')
    .eq('aluno_id', alunoId)
    .eq('ano_letivo_id', anoLetivoId)
    .eq('ativo', true)
    .eq('situacao', 'Ativo')

  if (ignoreMatriculaId) query = query.neq('id', ignoreMatriculaId)

  const { data, error } = await query
  if (error) throw error

  const vinculos = ((data || []) as any[]).map((m): VinculoAtivoAluno => {
    const tipos = m.turma?.tipos_turma
    const categoria = classificarTurma(tipos)
    return {
      matriculaId: m.id,
      turmaId: m.turma_id,
      turmaNome: m.turma?.nome || 'Turma',
      categoria,
      tipoCodigo: codigoTurma(tipos),
      turnos: nomesTurnos(m.turma?.turnos),
      dias: listaDias(m.turma?.dias_funcionamento),
      etapaNome: categoria === 'aee' || categoria === 'complementar'
        ? null
        : m.etapa?.etapa_nome || null,
      dataMatricula: m.data_matricula ? String(m.data_matricula).slice(0, 10) : null,
      situacao: m.situacao || 'Ativo',
    }
  })

  const ordemCategoria: Record<string, number> = {
    curricular: 0,
    aee: 1,
    complementar: 2,
    outra: 3,
  }

  return vinculos.sort((a, b) => {
    const ordem = ordemCategoria[a.categoria] - ordemCategoria[b.categoria]
    if (ordem !== 0) return ordem
    return a.turmaNome.localeCompare(b.turmaNome, 'pt-BR')
  })
}

export async function getMatricula(id: string, schoolId?: string | null) {
  let query = supabase
    .from('academico_matriculas')
    .select('*, aluno:aluno_id(nome_completo, cpf), turma:turma_id(nome, codigo_inep, turnos, tipos_turma, dias_funcionamento), etapa:etapa_ensino_id(etapa_nome, etapa_tipo), subetapa:subetapa_id(nome)')
    .eq('id', id)

  if (schoolId) query = query.eq('school_id', schoolId)

  const { data, error } = await query.single()

  if (error) throw error
  return data as any
}

// ------- Regra Geral de Matrícula (duplicidade + conflito de horário) -------
// Vale para TODA criação de matrícula (Nova Matrícula, Rematrículas e qualquer
// fluxo futuro), pois é aplicada no server antes de qualquer escrita:
// 1. Um aluno não pode ter duas matrículas ativas na mesma turma.
// 2. Um aluno não pode ter duas matrículas simultâneas em turmas Curriculares.
// 3. Curricular + AEE/Atividade Complementar podem coexistir (tipos diferentes).
// 4. Mesmo entre tipos diferentes, Turno + Dias de Funcionamento não podem se
//    sobrepor (conflito de horário).

// Normalizadores INEP: escolarizacao_externa e transporte_responsavel são
// VARCHAR(1) (códigos 1/2/3), mas chamadores podem enviar os rótulos
// descritivos legados — converte na borda para nunca estourar a coluna.
function codigoEscolarizacaoExterna(v: unknown): string {
  const s = String(v ?? '').trim()
  if (s === '2' || s === 'Em domicílio') return '2'
  if (s === '3' || s === 'Em hospital') return '3'
  return '1'
}

function codigoTransporteResponsavel(v: unknown): string {
  const s = String(v ?? '').trim()
  if (s === '2' || s === 'Municipal') return '2'
  if (s === '3' || s === 'Estadual') return '3'
  return '1'
}

async function validarRegraGeralMatricula(args: {
  aluno_id: string
  ano_letivo_id: string
  turma_id: string
  ignoreMatriculaId?: string | null
}) {
  const { data: novaTurma, error: errTurma } = await supabase
    .from('turmas')
    .select('id, nome, tipos_turma, turnos, dias_funcionamento, ano_letivo_id')
    .eq('id', args.turma_id)
    .maybeSingle()
  if (errTurma) throw errTurma
  if (!novaTurma) throw new Error('Turma não encontrada')

  // O ano letivo da turma é a fonte de verdade: evita que um chamador com ano
  // divergente burle a checagem de duplicidade.
  const anoLetivoId = (novaTurma as { ano_letivo_id?: string | null }).ano_letivo_id || args.ano_letivo_id

  let query = supabase
    .from('academico_matriculas')
    .select('id, codigo_matricula, turma_id, turmas!inner(id, nome, tipos_turma, turnos, dias_funcionamento)')
    .eq('aluno_id', args.aluno_id)
    .eq('ano_letivo_id', anoLetivoId)
    .eq('ativo', true)
    .eq('situacao', 'Ativo')
  if (args.ignoreMatriculaId) query = query.neq('id', args.ignoreMatriculaId)

  const { data: existentes, error } = await query
  if (error) throw error
  if (!existentes || existentes.length === 0) return

  const novaCategoria = classificarTurma((novaTurma as any).tipos_turma)
  const novosTurnos = nomesTurnos((novaTurma as any).turnos)
  const novosDias = listaDias((novaTurma as any).dias_funcionamento)

  if (novosTurnos.length === 0) {
    const nome = (novaTurma as any).nome || 'selecionada'
    throw new Error(`A turma ${nome} está sem turno cadastrado. Corrija o turno da turma antes de matricular.`)
  }

  for (const m of (existentes as any[])) {
    const t = m.turmas
    if (!t) continue
    const nomeExistente = t.nome || 'turma já matriculada'

    // 0. Duplicidade exata: mesmo aluno + mesma turma (qualquer tipo)
    if (t.id === args.turma_id) {
      const codigo = m.codigo_matricula ? ` — matrícula ${m.codigo_matricula}` : ''
      throw new Error(`Este aluno já possui uma matrícula ativa nesta turma (${nomeExistente}${codigo})`)
    }

    // 1. Duplicidade curricular (vale mesmo sem sobreposição de horário)
    if (novaCategoria === 'curricular' && classificarTurma(t.tipos_turma) === 'curricular') {
      throw new Error(`Este aluno já possui uma matrícula ativa em turma Curricular (${nomeExistente})`)
    }

    const turnosExistentes = nomesTurnos(t.turnos)
    if (turnosExistentes.length === 0) {
      throw new Error(`A turma ${nomeExistente} está sem turno cadastrado. Corrija o turno da turma antes de matricular.`)
    }

    // 2. Conflito de turno/dia (vale para qualquer combinação de tipos)
    const conflito = descreverConflito(
      { nome: (novaTurma as any).nome, turnos: novosTurnos, dias: novosDias },
      { nome: nomeExistente, turnos: turnosExistentes, dias: listaDias(t.dias_funcionamento) }
    )
    if (conflito) throw new Error(conflito)
  }
}

// ------- CRUD Matrícula -------

export async function createMatricula(data: {
  school_id?: string | null
  aluno_id: string
  ano_letivo_id: string
  turma_id: string
  etapa_ensino_id: string | null
  subetapa_id?: string | null
  data_matricula: string
  forma_ingresso: string
  escolarizacao_externa: string
  observacoes?: string | null
  transporte_responsavel?: string
  transporte_veiculos?: any
}, pessoaId?: string | null) {
  await garantirTurmaAberta(data.turma_id)

  // Regra Geral de Matrícula: duplicidade curricular + conflito de turno/dia
  await validarRegraGeralMatricula({
    aluno_id: data.aluno_id,
    ano_letivo_id: data.ano_letivo_id,
    turma_id: data.turma_id,
  })

  // A escola e o ano letivo são derivados da turma (fonte de verdade). O
  // cliente pode não ter contexto de escola (Superadmin) ou enviar um ano
  // divergente antes da resolução do vínculo.
  const { data: turma, error: turmaError } = await supabase
    .from('turmas')
    .select('id, school_id, ano_letivo_id, tipos_turma')
    .eq('id', data.turma_id)
    .maybeSingle()

  if (turmaError) throw turmaError
  if (!turma) throw new Error('Turma não encontrada')
  if (!turma.school_id) throw new Error('Não foi possível identificar a escola da turma')
  if (!turma.ano_letivo_id) throw new Error('Não foi possível identificar o ano letivo da turma')

  if (data.school_id && data.school_id !== turma.school_id) {
    throw new Error('A turma selecionada não pertence à escola atual. Volte e selecione a escola correta.')
  }

  if (data.ano_letivo_id !== turma.ano_letivo_id) {
    throw new Error('A turma selecionada não pertence ao ano letivo informado. Volte e selecione a turma correta.')
  }

  const schoolId = turma.school_id
  const etapaObrigatoria = exigeEtapa((turma as any).tipos_turma)
  if (etapaObrigatoria && !data.etapa_ensino_id) {
    throw new Error('Selecione a etapa de ensino')
  }
  const etapaEnsinoId = etapaObrigatoria ? data.etapa_ensino_id : null
  const subetapaId = etapaObrigatoria ? data.subetapa_id || null : null

  // Código sequencial de matrícula por escola (max+1; UNIQUE protege concorrência)
  const { data: ultimo } = await supabase
    .from('academico_matriculas')
    .select('codigo_matricula')
    .eq('school_id', schoolId)
    .order('codigo_matricula', { ascending: false })
    .limit(1)
    .maybeSingle()
  const proximoCodigo = ((ultimo?.codigo_matricula as number) || 0) + 1

  const { data: matricula, error } = await supabase
    .from('academico_matriculas')
    .insert({
      school_id: schoolId,
      aluno_id: data.aluno_id,
      ano_letivo_id: data.ano_letivo_id,
      turma_id: data.turma_id,
      etapa_ensino_id: etapaEnsinoId,
      subetapa_id: subetapaId,
      data_matricula: data.data_matricula,
      codigo_matricula: proximoCodigo,
      forma_ingresso: data.forma_ingresso,
      escolarizacao_externa: codigoEscolarizacaoExterna(data.escolarizacao_externa),
      observacoes: data.observacoes || null,
      transporte_responsavel: codigoTransporteResponsavel(data.transporte_responsavel),
      turma_multi: (data as any).turma_multi || null,
      carga_horaria_iftp: (data as any).carga_horaria_iftp || null,
      aee_funcao_cognitiva: (data as any).aee_funcao_cognitiva || false,
      aee_vida_autonoma: (data as any).aee_vida_autonoma || false,
      aee_enriquecimento: (data as any).aee_enriquecimento || false,
      aee_informatica: (data as any).aee_informatica || false,
      aee_libras: (data as any).aee_libras || false,
      aee_portugues_sl: (data as any).aee_portugues_sl || false,
      aee_soroban: (data as any).aee_soroban || false,
      aee_braille: (data as any).aee_braille || false,
      aee_orientacao: (data as any).aee_orientacao || false,
      aee_caa: (data as any).aee_caa || false,
      aee_recursos: (data as any).aee_recursos || false,
      veiculo_bicicleta: (data as any).veiculo_bicicleta || false,
      veiculo_microonibus: (data as any).veiculo_microonibus || false,
      veiculo_onibus: (data as any).veiculo_onibus || false,
      veiculo_tracao: (data as any).veiculo_tracao || false,
      veiculo_vans: (data as any).veiculo_vans || false,
      veiculo_outro: (data as any).veiculo_outro || false,
      veiculo_aqua_5: (data as any).veiculo_aqua_5 || false,
      veiculo_aqua_15: (data as any).veiculo_aqua_15 || false,
      veiculo_aqua_35: (data as any).veiculo_aqua_35 || false,
      veiculo_aqua_mais: (data as any).veiculo_aqua_mais || false,
    })
    .select()
    .single()

  if (error) throw error
  const { data: aluno } = await supabase
    .from('people')
    .select('nome_completo')
    .eq('id', data.aluno_id)
    .maybeSingle()
  await registrarMatricula('criar', 'academico_matriculas', matricula.id, pessoaId, matricula.school_id, aluno?.nome_completo || null, null, matricula)

  // Geração automática do plano de cobrança (spec 056): best-effort, idempotente e
  // restrita a matrículas curriculares ativas (AEE/complementar seguem plano individual).
  try {
    await gerarPlanoAutomaticoDaMatricula({
      schoolId: matricula.school_id || schoolId,
      anoLetivoId: matricula.ano_letivo_id || data.ano_letivo_id,
      matriculaId: matricula.id,
      pessoaId,
    })
  } catch {
    // A matrícula permanece salva; a pendência de matrícula sem plano/varredura retoma a geração.
  }

  return matricula
}

export async function updateMatricula(id: string, data: {
  data_matricula?: string
  turma_id?: string
  etapa_ensino_id?: string | null
  subetapa_id?: string | null
  forma_ingresso?: string
  escolarizacao_externa?: string
  observacoes?: string | null
  transporte_responsavel?: string
  transporte_veiculos?: any
}, pessoaId?: string | null) {
  await garantirMatriculaTurmaAberta(id)

  const { data: anterior } = await supabase
    .from('academico_matriculas')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (!anterior) throw new Error('Matrícula não encontrada')

  const turmaAlvoId = data.turma_id || anterior.turma_id
  const { data: turmaAlvo, error: erroTurmaAlvo } = await supabase
    .from('turmas')
    .select('id, tipos_turma')
    .eq('id', turmaAlvoId)
    .maybeSingle()
  if (erroTurmaAlvo) throw erroTurmaAlvo
  if (!turmaAlvo) throw new Error('Turma não encontrada')

  const etapaObrigatoria = exigeEtapa(turmaAlvo.tipos_turma)
  const etapaInformada = data.etapa_ensino_id !== undefined
    ? data.etapa_ensino_id
    : anterior.etapa_ensino_id
  if (etapaObrigatoria && !etapaInformada) {
    throw new Error('Selecione a etapa de ensino')
  }
  const etapaEnsinoId = etapaObrigatoria ? etapaInformada : null
  const subetapaInformada = data.subetapa_id !== undefined
    ? data.subetapa_id
    : anterior.subetapa_id
  const subetapaId = etapaObrigatoria ? subetapaInformada || null : null

  // Troca de turma no Editar também respeita a Regra Geral (ignora o próprio vínculo)
  if (data.turma_id && data.turma_id !== anterior.turma_id) {
    await validarRegraGeralMatricula({
      aluno_id: anterior.aluno_id,
      ano_letivo_id: anterior.ano_letivo_id,
      turma_id: data.turma_id,
      ignoreMatriculaId: id,
    })
  }

  const { error } = await supabase
    .from('academico_matriculas')
    .update({
      ...data,
      etapa_ensino_id: etapaEnsinoId,
      subetapa_id: subetapaId,
      ...(data.escolarizacao_externa !== undefined
        ? { escolarizacao_externa: codigoEscolarizacaoExterna(data.escolarizacao_externa) }
        : {}),
      ...(data.transporte_responsavel !== undefined
        ? { transporte_responsavel: codigoTransporteResponsavel(data.transporte_responsavel) }
        : {}),
    })
    .eq('id', id)

  if (error) throw error

  const { data: final } = await supabase
    .from('academico_matriculas')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  const info = await dadosMatricula(id)
  await registrarMatricula('editar', 'academico_matriculas', id, pessoaId, info.school_id || anterior?.school_id, info.aluno_nome || null, anterior, final)
}

export async function deleteMatricula(id: string, pessoaId: string) {
  const { validarPermissaoServer } = await import('./perfis')
  await validarPermissaoServer(pessoaId, 'gestao-academica.matriculas', 'excluir')

  const { data: anterior } = await supabase
    .from('academico_matriculas')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (!anterior) throw new Error('Matrícula não encontrada')

  const { data: plano } = await supabase
    .from('faturamento_planos')
    .select('*, mensalidades:faturamento_mensalidades(*)')
    .eq('matricula_id', id)
    .maybeSingle()

  const mensalidadesDoPlano = ((plano as any)?.mensalidades || []) as any[]
  if (mensalidadesDoPlano.some((m) => m.situacao === 'pago')) {
    throw new Error('Não é possível excluir: este vínculo possui mensalidades pagas. Cancele ou ajuste o plano no Faturamento antes de excluir.')
  }

  const { error } = await supabase
    .from('academico_matriculas')
    .delete()
    .eq('id', id)

  if (error) {
    // 23503 = violação de chave estrangeira (lançamentos vinculados)
    if ((error as any).code === '23503') {
      throw new Error('Não é possível excluir: este vínculo possui lançamentos vinculados (frequência, avaliações ou pareceres)')
    }
    throw error
  }

  const info = await dadosMatricula(id).catch(() => ({ aluno_nome: null, school_id: null }))
  const snapshot = plano ? { ...anterior, plano_cobranca: plano } : anterior
  await registrarMatricula('excluir', 'academico_matriculas', id, pessoaId, (anterior as any).school_id || info.school_id, info.aluno_nome || null, snapshot, null)
}

// ------- Movimentações -------

export async function getMovimentacoes(matriculaId: string) {
  const { data, error } = await supabase
    .from('academico_matriculas_movimentacoes')
    .select('*, profissional:profissional_id(nome_completo)')
    .eq('matricula_id', matriculaId)
    .eq('ativo', true)
    .order('data_movimentacao', { ascending: false })

  if (error) throw error
  return data as Movimentacao[]
}

export async function salvarMovimentacoes(
  pessoaId: string,
  matriculaId: string,
  movimentacoes: {
    id?: string
    tipo: string
    data_movimentacao: string
    profissional_id: string
    observacoes?: string | null
    dados_complementares?: any
    removido?: boolean
  }[]
) {
  const { validarPermissaoServer } = await import('./perfis')
  await validarPermissaoServer(pessoaId, 'gestao-academica.matriculas.movimentacoes', 'editar')
  await garantirMatriculaTurmaAberta(matriculaId)

  const pendentes = movimentacoes.filter(m => !m.removido)

  const infoMatricula = await dadosMatricula(matriculaId)
  const moduloMov = 'Movimentações de Alunos'
  const escolaId = infoMatricula.school_id || null
  const alunoNome = infoMatricula.aluno_nome || null

  // Remover movimentações marcadas para exclusão
  const paraRemover = movimentacoes.filter(m => m.removido && m.id)
  for (const m of paraRemover) {
    const { data: anterior } = await supabase
      .from('academico_matriculas_movimentacoes')
      .select('*')
      .eq('id', m.id!)
      .maybeSingle()

    await supabase.from('academico_matriculas_movimentacoes').update({ ativo: false }).eq('id', m.id!)

    if (anterior) {
      await registrarAuditoria({
        school_id: escolaId,
        pessoa_id: pessoaId || null,
        modulo: moduloMov,
        entidade: 'academico_matriculas_movimentacoes',
        entidade_id: m.id!,
        registro_nome: alunoNome,
        acao: 'excluir',
        dados_anteriores: anterior,
      })
    }
  }

  // Inserir ou atualizar movimentações
  for (const m of pendentes) {
    if (m.id) {
      const { data: anterior } = await supabase
        .from('academico_matriculas_movimentacoes')
        .select('*')
        .eq('id', m.id)
        .maybeSingle()

      await supabase.from('academico_matriculas_movimentacoes').update({
        data_movimentacao: m.data_movimentacao,
        observacoes: m.observacoes,
        dados_complementares: m.dados_complementares || {},
      }).eq('id', m.id)

      const { data: final } = await supabase
        .from('academico_matriculas_movimentacoes')
        .select('*')
        .eq('id', m.id)
        .maybeSingle()

      await registrarAuditoria({
        school_id: escolaId,
        pessoa_id: pessoaId || null,
        modulo: moduloMov,
        entidade: 'academico_matriculas_movimentacoes',
        entidade_id: m.id,
        registro_nome: alunoNome,
        acao: 'editar',
        dados_anteriores: anterior,
        dados_novos: final,
      })
    } else {
      const { data: criado, error } = await supabase.from('academico_matriculas_movimentacoes').insert({
        matricula_id: matriculaId,
        tipo: m.tipo,
        data_movimentacao: m.data_movimentacao,
        profissional_id: m.profissional_id,
        observacoes: m.observacoes,
        dados_complementares: m.dados_complementares || {},
      }).select().single()
      if (error) throw error

      await registrarAuditoria({
        school_id: escolaId,
        pessoa_id: pessoaId || null,
        modulo: moduloMov,
        entidade: 'academico_matriculas_movimentacoes',
        entidade_id: criado.id,
        registro_nome: alunoNome,
        acao: 'criar',
        dados_novos: criado,
      })
    }
  }

  // Atualizar situação da matrícula e data_saida baseada nas movimentações
  if (pendentes.length === 0) {
    // Todas as movimentações removidas — aluno volta a ficar ativo
    await supabase
      .from('academico_matriculas')
      .update({ situacao: 'Ativo', data_saida: null })
      .eq('id', matriculaId)
  } else {
    const ultimo = pendentes[pendentes.length - 1]
    const situacaoMap: Record<string, string> = {
      Transferencia: 'Transferido',
      Reclassificacao: 'Reclassificado',
      Remanejamento: 'Remanejado',
      Desistencia: 'Desistente',
      Obito: 'Óbito',
    }

    const novaSituacao = situacaoMap[ultimo.tipo]
    if (novaSituacao) {
      await supabase
        .from('academico_matriculas')
        .update({
          situacao: novaSituacao,
          data_saida: ultimo.data_movimentacao,
        })
        .eq('id', matriculaId)
    }
  }
}

// ------- Dispensas (removido — spec 034) -------
// A funcionalidade de Dispensa de Disciplinas foi removida do sistema.
// Tabela `academico_matriculas_dispensas` dropada via patch_remove_dispensas.sql.

// ------- Queries auxiliares -------

export async function getAlunos(schoolId: string | null) {
  let query = supabase
    .from('people')
    .select('id, nome_completo, cpf, data_nascimento')
    .contains('perfil', ['aluno'])
    .eq('ativo', true)
    .order('nome_completo')

  if (schoolId) query = query.eq('school_id', schoolId)

  const { data, error } = await query
  if (error) throw error
  return data as any[]
}

export async function getTurmasAtivas(schoolId: string | null, anoLetivoId: string) {
  let query = supabase
    .from('turmas')
    .select('id, nome, codigo_inep, turnos, tipos_turma, dias_funcionamento, etapa_ensino_id, etapas_ensino_ids, multietapa')
    .eq('ano_letivo_id', anoLetivoId)
    .eq('ativo', true)
    .order('nome')

  if (schoolId) query = query.eq('school_id', schoolId)

  const { data, error } = await query
  if (error) throw error
  return data as any[]
}

export async function getEtapasDaTurma(turmaId: string) {
  const { data: turma } = await supabase
    .from('turmas')
    .select('etapa_ensino_id, etapas_ensino_ids, multietapa')
    .eq('id', turmaId)
    .single()

  if (!turma) return []

  // União de todas as fontes: a etapa canônica (etapa_ensino_id, sempre
  // gravada) + o JSONB legado (etapas_ensino_ids, nem sempre sincronizado)
  // + as extras de turmas_multietapa
  const ids = new Set<string>()
  if ((turma as any).etapa_ensino_id) ids.add((turma as any).etapa_ensino_id)
  for (const id of ((turma as any).etapas_ensino_ids || []) as string[]) {
    if (id) ids.add(id)
  }
  const { data: multi } = await supabase
    .from('turmas_multietapa')
    .select('etapa_ensino_id')
    .eq('turma_id', turmaId)
  for (const m of (multi || []) as any[]) {
    if (m.etapa_ensino_id) ids.add(m.etapa_ensino_id)
  }

  if (ids.size === 0) return []

  const { data: etapas } = await supabase
    .from('academico_etapas_ensino')
    .select('id, etapa_nome')
    .in('id', [...ids])
    .eq('ativa', true)
    .order('etapa_nome')

  return (etapas || []) as any[]
}

export async function getSubetapasDaEtapa(etapaId: string) {
  const { data, error } = await supabase
    .from('academico_subetapas')
    .select('id, nome')
    .eq('etapa_ensino_id', etapaId)
    .order('nome')

  if (error) throw error
  return data as any[]
}

// Busca direta por id (garantia de exibição: valor gravado pode estar fora
// da lista filtrada por turma/ativa, e o Select renderizaria em branco)
export async function getEtapaById(etapaId: string) {
  const { data } = await supabase
    .from('academico_etapas_ensino')
    .select('id, etapa_nome')
    .eq('id', etapaId)
    .maybeSingle()

  return data as any
}

export async function getSubetapaById(subetapaId: string) {
  const { data } = await supabase
    .from('academico_subetapas')
    .select('id, nome')
    .eq('id', subetapaId)
    .maybeSingle()

  return data as any
}

// Resolve em batch os nomes de etapas/turmas referenciados nas movimentações
export async function getNomesReferenciaMovimentacoes(etapaIds: string[], turmaIds: string[]) {
  const etapas: Record<string, string> = {}
  const turmas: Record<string, string> = {}

  const idsEtapas = [...new Set((etapaIds || []).filter(Boolean))]
  const idsTurmas = [...new Set((turmaIds || []).filter(Boolean))]

  if (idsEtapas.length > 0) {
    const { data } = await supabase
      .from('academico_etapas_ensino')
      .select('id, etapa_nome')
      .in('id', idsEtapas)
    for (const e of (data || []) as any[]) etapas[e.id] = e.etapa_nome
  }

  if (idsTurmas.length > 0) {
    const { data } = await supabase
      .from('turmas')
      .select('id, nome')
      .in('id', idsTurmas)
    for (const t of (data || []) as any[]) turmas[t.id] = t.nome
  }

  return { etapas, turmas }
}

export async function getAnoLetivoAtivo(schoolId: string | null) {
  let query = supabase
    .from('academico_anos_letivos')
    .select('*')
    .eq('status', 'ativo')

  if (schoolId) query = query.eq('school_id', schoolId)

  const { data, error } = await query
    .limit(1)
    .maybeSingle()

  if (error) throw error
  return data as any
}

export type MatriculasPagina = {
  anos: Array<{ id: string; descricao: string | null; status: string | null }>
  anoId: string
  turmas: Array<{ id: string; nome: string }>
  turmaId: string
  matriculas: Awaited<ReturnType<typeof getMatriculas>>
}

/**
 * Carga agregada da listagem de Matrículas: valida sessão e devolve anos,
 * turmas e matrículas em uma única Server Action (substitui anos → turmas → lista).
 */
export async function getMatriculasPagina(
  schoolId: string | null,
  pessoaId: string | null,
  opcoes?: { anoLetivoId?: string | null; turmaId?: string | null }
): Promise<MatriculasPagina> {
  await exigirSessaoInterna({ tocarPresenca: false })
  void pessoaId

  let qAnos = supabase
    .from('academico_anos_letivos')
    .select('id, descricao, status')
    .order('descricao', { ascending: false })
  if (schoolId) qAnos = qAnos.eq('school_id', schoolId)
  const { data: anosData, error: erroAnos } = await qAnos
  if (erroAnos) throw new Error('Não foi possível carregar os anos letivos')

  const anos = ((anosData ?? []) as Array<Record<string, unknown>>).map((a) => ({
    id: String(a.id),
    descricao: (a.descricao as string | null) ?? null,
    status: (a.status as string | null) ?? null,
  }))
  const anoDaUrl =
    opcoes?.anoLetivoId && anos.some((a) => a.id === opcoes.anoLetivoId) ? opcoes.anoLetivoId : ''
  const anoAtivo = anos.find((a) => a.status === 'ativo')
  const anoId = anoDaUrl || anoAtivo?.id || anos[0]?.id || ''

  const turmasBrutas = anoId ? await getTurmasAtivas(schoolId, anoId) : []
  const turmas = (turmasBrutas as Array<Record<string, unknown>>).map((t) => ({
    id: String(t.id),
    nome: String(t.nome ?? ''),
  }))
  const turmaValida =
    opcoes?.turmaId && turmas.some((t) => t.id === opcoes.turmaId) ? opcoes.turmaId : '__all__'
  const matriculas = await getMatriculas(schoolId, {
    ano_letivo_id: anoId || undefined,
    turma_id: turmaValida !== '__all__' ? turmaValida : undefined,
  })

  return { anos, anoId, turmas, turmaId: turmaValida, matriculas }
}

/**
 * Dados-base do cadastro/edição de matrícula (ano letivo ativo, alunos e turmas)
 * em uma única Server Action.
 */
export async function getMatriculasCadastroBase(schoolId: string | null) {
  await exigirSessaoInterna({ tocarPresenca: false })
  const [anoLetivo, alunos] = await Promise.all([
    getAnoLetivoAtivo(schoolId),
    getAlunos(schoolId),
  ])
  const turmas = anoLetivo ? await getTurmasAtivas(schoolId, anoLetivo.id) : []
  return { anoLetivo, alunos, turmas }
}
