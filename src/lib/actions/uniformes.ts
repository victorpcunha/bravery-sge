'use server'

import { getSupabaseAdmin } from '@/lib/auth'
import { registrarAuditoria } from '@/lib/auditoria'
import {
  MENSAGENS_UNIFORME,
  MODULO_AUDITORIA_UNIFORMES,
  PROFISSIONAL_NAO_INFORMADO,
  RECURSO_ENTREGA_UNIFORMES,
  tamanhoCalcaValido,
  tamanhoCamisaValido,
  validarEntregaUniforme,
  type AlunoUniforme,
  type AnoLetivoUniforme,
  type EntregaUniforme,
  type GrupoTamanhoUniforme,
  type TamanhoCalca,
  type TamanhoCamisa,
  type TurmaUniforme,
} from '@/lib/uniformes'
import {
  validarEscolaDaPessoa,
  validarPermissao,
  validarPermissaoServer,
} from './perfis'

const supabase = getSupabaseAdmin()

const TAMANHO_PAGINA = 1000
const RECURSO = RECURSO_ENTREGA_UNIFORMES
const ENTIDADE_ENTREGA = 'academico_uniformes_entregas'

type MatriculaRow = {
  aluno_id: string
  data_matricula: string | null
  situacao: string | null
}

type PessoaResumoRow = {
  id: string
  nome_completo: string | null
  cpf: string | null
  uniforme_camisa: string | null
  uniforme_calca: string | null
  school_id?: string
}

type EntregaRow = {
  id: string
  school_id: string
  ano_letivo_id: string
  aluno_id: string
  camisa_tamanho: string | null
  camisa_quantidade: number
  calca_tamanho: string | null
  calca_quantidade: number
  registrado_por: string | null
  created_at: string
}

type TurmaRow = {
  id: string
  nome: string
  school_id: string
  ano_letivo_id: string
}

type AlunoCadastro = {
  id: string
  school_id: string
  nome_completo: string | null
  uniforme_camisa: string | null
  uniforme_calca: string | null
}

export type ListarAlunosUniformesInput = {
  schoolId: string
  anoLetivoId: string
  turmaId: string
  pessoaId: string
}

export type ListarEntregasAlunoInput = {
  schoolId: string
  anoLetivoId: string
  alunoId: string
  pessoaId: string
}

export type AtualizarTamanhoUniformeInput = {
  schoolId: string
  alunoId: string
  grupo: GrupoTamanhoUniforme
  tamanho: string | null
  pessoaId: string
}

export type RegistrarEntregaUniformeInput = {
  schoolId: string
  anoLetivoId: string
  turmaId: string
  alunoId: string
  camisaTamanho: string | null
  camisaQuantidade: number
  calcaTamanho: string | null
  calcaQuantidade: number
  pessoaId: string
}

export type EditarEntregaUniformeInput = {
  id: string
  schoolId: string
  camisaTamanho: string | null
  camisaQuantidade: number
  calcaTamanho: string | null
  calcaQuantidade: number
  pessoaId: string
}

export type ExcluirEntregaUniformeInput = {
  id: string
  schoolId: string
  pessoaId: string
}

async function validarPermissaoLeitura(pessoaId: string) {
  if (!pessoaId) throw new Error('Acesso negado: permissão insuficiente')
  await validarPermissaoServer(pessoaId, RECURSO, 'visualizar')
}

async function validarPermissaoEscrita(
  pessoaId: string,
  acao: 'criar' | 'editar' | 'excluir'
) {
  if (!pessoaId) throw new Error('Acesso negado: permissão insuficiente')
  await validarPermissaoServer(pessoaId, RECURSO, acao)
}

async function validarPermissaoTamanho(pessoaId: string) {
  if (!pessoaId) throw new Error('Acesso negado: permissão insuficiente')
  const podeVer = await validarPermissao(pessoaId, RECURSO, 'visualizar')
  if (!podeVer) throw new Error('Acesso negado: permissão insuficiente')
  const podeCriar = await validarPermissao(pessoaId, RECURSO, 'criar')
  if (podeCriar) return
  const podeEditar = await validarPermissao(pessoaId, RECURSO, 'editar')
  if (!podeEditar) throw new Error('Acesso negado: permissão insuficiente')
}

async function carregarEscolaNoEscopo(schoolId: string, pessoaId: string) {
  if (!schoolId) throw new Error('Selecione a unidade escolar.')
  await validarEscolaDaPessoa(pessoaId, schoolId)
}

async function buscarTodasAsPaginas<T>(
  buscar: (
    from: number,
    to: number
  ) => PromiseLike<{ data: unknown; error: { message: string } | null }>
): Promise<T[]> {
  const todos: T[] = []
  let from = 0

  for (;;) {
    const { data, error } = await buscar(from, from + TAMANHO_PAGINA - 1)
    if (error) throw new Error(error.message)
    const lote = (Array.isArray(data) ? data : []) as T[]
    todos.push(...lote)
    if (lote.length < TAMANHO_PAGINA) break
    from += TAMANHO_PAGINA
    if (from > 200000) break
  }

  return todos
}

function normalizarTamanhoCamisa(valor: unknown): TamanhoCamisa | null {
  return tamanhoCamisaValido(valor) ? valor : null
}

function normalizarTamanhoCalca(valor: unknown): TamanhoCalca | null {
  return tamanhoCalcaValido(valor) ? valor : null
}

async function validarAnoLetivoDaEscola(schoolId: string, anoLetivoId: string) {
  if (!anoLetivoId) throw new Error('Selecione o ano letivo.')
  const { data, error } = await supabase
    .from('academico_anos_letivos')
    .select('id')
    .eq('id', anoLetivoId)
    .eq('school_id', schoolId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) throw new Error('Ano letivo não encontrado.')
}

async function carregarTurmaDaEscola(
  schoolId: string,
  anoLetivoId: string,
  turmaId: string
): Promise<TurmaRow> {
  if (!turmaId) throw new Error('Turma não encontrada.')
  const { data, error } = await supabase
    .from('turmas')
    .select('id, nome, school_id, ano_letivo_id')
    .eq('id', turmaId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  const turma = data as TurmaRow | null
  if (!turma || turma.school_id !== schoolId || turma.ano_letivo_id !== anoLetivoId) {
    throw new Error('Turma não encontrada.')
  }
  return turma
}

async function carregarAlunoDaEscola(
  schoolId: string,
  alunoId: string,
  mensagemNaoEncontrado = 'Aluno não encontrado.'
): Promise<AlunoCadastro> {
  if (!alunoId) throw new Error('Selecione o aluno.')
  const { data, error } = await supabase
    .from('people')
    .select('id, school_id, nome_completo, uniforme_camisa, uniforme_calca')
    .eq('id', alunoId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  const aluno = data as AlunoCadastro | null
  if (!aluno || aluno.school_id !== schoolId) throw new Error(mensagemNaoEncontrado)
  return aluno
}

async function buscarNomesProfissionais(ids: (string | null)[]): Promise<Map<string, string>> {
  const unicos = [...new Set(ids.filter((id): id is string => Boolean(id)))]
  const mapa = new Map<string, string>()
  for (let i = 0; i < unicos.length; i += 500) {
    const grupo = unicos.slice(i, i + 500)
    const { data, error } = await supabase
      .from('people')
      .select('id, nome_completo')
      .in('id', grupo)
    if (error) throw new Error(error.message)
    for (const pessoa of (data || []) as { id: string; nome_completo: string | null }[]) {
      if (pessoa.nome_completo) mapa.set(pessoa.id, pessoa.nome_completo)
    }
  }
  return mapa
}

async function buscarNomeProfissional(id: string | null): Promise<string> {
  if (!id) return PROFISSIONAL_NAO_INFORMADO
  const { data, error } = await supabase
    .from('people')
    .select('id, nome_completo')
    .eq('id', id)
    .maybeSingle()
  if (error) return PROFISSIONAL_NAO_INFORMADO
  return (data as { nome_completo?: string | null } | null)?.nome_completo || PROFISSIONAL_NAO_INFORMADO
}

function rowParaEntrega(
  row: EntregaRow,
  alunoNome: string,
  registradoPorNome: string | null
): EntregaUniforme {
  return {
    id: row.id,
    schoolId: row.school_id,
    anoLetivoId: row.ano_letivo_id,
    alunoId: row.aluno_id,
    alunoNome,
    camisaTamanho: normalizarTamanhoCamisa(row.camisa_tamanho),
    camisaQuantidade: Number(row.camisa_quantidade) || 0,
    calcaTamanho: normalizarTamanhoCalca(row.calca_tamanho),
    calcaQuantidade: Number(row.calca_quantidade) || 0,
    registradoPor: row.registrado_por,
    registradoPorNome: registradoPorNome || PROFISSIONAL_NAO_INFORMADO,
    createdAt: row.created_at,
  }
}

function snapshotEntrega(row: EntregaRow, alunoNome: string) {
  return {
    aluno_id: row.aluno_id,
    aluno_nome: alunoNome,
    ano_letivo_id: row.ano_letivo_id,
    camisa_tamanho: row.camisa_tamanho,
    camisa_quantidade: row.camisa_quantidade,
    calca_tamanho: row.calca_tamanho,
    calca_quantidade: row.calca_quantidade,
    registrado_por: row.registrado_por,
    created_at: row.created_at,
  }
}

async function sincronizarTamanhosPadrao(
  aluno: AlunoCadastro,
  alteracoes: { camisa?: string | null; calca?: string | null },
  pessoaId: string
): Promise<AlunoCadastro> {
  const atualCamisa = normalizarTamanhoCamisa(aluno.uniforme_camisa)
  const atualCalca = normalizarTamanhoCalca(aluno.uniforme_calca)

  let novaCamisa: TamanhoCamisa | null = atualCamisa
  let novaCalca: TamanhoCalca | null = atualCalca
  let mudouCamisa = false
  let mudouCalca = false

  if (Object.prototype.hasOwnProperty.call(alteracoes, 'camisa')) {
    const bruto = alteracoes.camisa
    const valor = typeof bruto === 'string' ? bruto.trim() : null
    if (!valor) {
      novaCamisa = null
    } else if (!tamanhoCamisaValido(valor)) {
      throw new Error(MENSAGENS_UNIFORME.camisaInvalida)
    } else {
      novaCamisa = valor
    }
    mudouCamisa = novaCamisa !== atualCamisa
  }

  if (Object.prototype.hasOwnProperty.call(alteracoes, 'calca')) {
    const bruto = alteracoes.calca
    const valor = typeof bruto === 'string' ? bruto.trim() : null
    if (!valor) {
      novaCalca = null
    } else if (!tamanhoCalcaValido(valor)) {
      throw new Error(MENSAGENS_UNIFORME.calcaInvalida)
    } else {
      novaCalca = valor
    }
    mudouCalca = novaCalca !== atualCalca
  }

  if (!mudouCamisa && !mudouCalca) return aluno

  const update: { uniforme_camisa?: TamanhoCamisa | null; uniforme_calca?: TamanhoCalca | null } = {}
  if (mudouCamisa) update.uniforme_camisa = novaCamisa
  if (mudouCalca) update.uniforme_calca = novaCalca

  const { error } = await supabase
    .from('people')
    .update(update)
    .eq('id', aluno.id)
    .eq('school_id', aluno.school_id)

  if (error) throw new Error(error.message)

  await registrarAuditoria({
    school_id: aluno.school_id,
    pessoa_id: pessoaId || null,
    modulo: MODULO_AUDITORIA_UNIFORMES,
    entidade: 'people',
    entidade_id: aluno.id,
    registro_nome: aluno.nome_completo || 'Aluno',
    acao: 'editar',
    dados_anteriores: {
      uniforme_camisa: atualCamisa,
      uniforme_calca: atualCalca,
    },
    dados_novos: {
      uniforme_camisa: novaCamisa,
      uniforme_calca: novaCalca,
    },
  })

  return {
    ...aluno,
    uniforme_camisa: novaCamisa,
    uniforme_calca: novaCalca,
  }
}

export async function listarAnosLetivosUniformes(
  schoolId: string,
  pessoaId: string
): Promise<AnoLetivoUniforme[]> {
  await validarPermissaoLeitura(pessoaId)
  await carregarEscolaNoEscopo(schoolId, pessoaId)

  const { data, error } = await supabase
    .from('academico_anos_letivos')
    .select('id, descricao, data_inicio, data_termino, status')
    .eq('school_id', schoolId)
    .order('descricao', { ascending: false })

  if (error) throw new Error(error.message)

  return ((data || []) as {
    id: string
    descricao: string | null
    data_inicio: string | null
    data_termino: string | null
    status: string | null
  }[]).map((ano) => ({
    id: ano.id,
    descricao: ano.descricao || '',
    dataInicio: ano.data_inicio ?? null,
    dataTermino: ano.data_termino ?? null,
    status: ano.status ?? null,
  }))
}

export async function listarTurmasUniformes(
  schoolId: string,
  anoLetivoId: string,
  pessoaId: string
): Promise<TurmaUniforme[]> {
  await validarPermissaoLeitura(pessoaId)
  await carregarEscolaNoEscopo(schoolId, pessoaId)
  await validarAnoLetivoDaEscola(schoolId, anoLetivoId)

  const { data, error } = await supabase
    .from('turmas')
    .select('id, nome')
    .eq('school_id', schoolId)
    .eq('ano_letivo_id', anoLetivoId)
    .eq('ativo', true)
    .order('nome')

  if (error) throw new Error(error.message)

  return ((data || []) as { id: string; nome: string | null }[]).map((turma) => ({
    id: turma.id,
    nome: turma.nome || '',
  }))
}

export async function listarAlunosUniformes(
  input: ListarAlunosUniformesInput
): Promise<AlunoUniforme[]> {
  await validarPermissaoLeitura(input.pessoaId)
  await carregarEscolaNoEscopo(input.schoolId, input.pessoaId)

  if (!input.anoLetivoId || !input.turmaId) {
    throw new Error('Selecione o ano letivo e a turma.')
  }

  const turma = await carregarTurmaDaEscola(input.schoolId, input.anoLetivoId, input.turmaId)

  const { data: matriculasData, error: matriculasError } = await supabase
    .from('academico_matriculas')
    .select('aluno_id, data_matricula, situacao')
    .eq('school_id', input.schoolId)
    .eq('turma_id', turma.id)
    .eq('ano_letivo_id', input.anoLetivoId)

  if (matriculasError) throw new Error(matriculasError.message)

  const matriculas = (matriculasData || []) as MatriculaRow[]
  if (matriculas.length === 0) return []

  const porAluno = new Map<string, MatriculaRow>()
  for (const matricula of matriculas) {
    const atual = porAluno.get(matricula.aluno_id)
    if (!atual) {
      porAluno.set(matricula.aluno_id, matricula)
      continue
    }
    const novaAtiva = matricula.situacao === 'Ativo'
    const atualAtiva = atual.situacao === 'Ativo'
    if (novaAtiva && !atualAtiva) {
      porAluno.set(matricula.aluno_id, matricula)
    } else if (novaAtiva === atualAtiva) {
      const novaData = String(matricula.data_matricula || '')
      const atualData = String(atual.data_matricula || '')
      if (novaData > atualData) porAluno.set(matricula.aluno_id, matricula)
    }
  }

  const alunoIds = [...porAluno.keys()]
  const pessoas: PessoaResumoRow[] = []

  for (let i = 0; i < alunoIds.length; i += 500) {
    const grupo = alunoIds.slice(i, i + 500)
    const { data, error } = await supabase
      .from('people')
      .select('id, nome_completo, cpf, uniforme_camisa, uniforme_calca')
      .in('id', grupo)
      .eq('school_id', input.schoolId)
    if (error) throw new Error(error.message)
    pessoas.push(...((data || []) as PessoaResumoRow[]))
  }

  const pessoaPorId = new Map(pessoas.map((pessoa) => [pessoa.id, pessoa]))
  const totaisPorAluno = new Map<string, { camisaTotal: number; calcaTotal: number }>()

  for (let i = 0; i < alunoIds.length; i += 500) {
    const grupo = alunoIds.slice(i, i + 500)
    const entregas = await buscarTodasAsPaginas<{
      aluno_id: string
      camisa_quantidade: number
      calca_quantidade: number
    }>((from, to) =>
      supabase
        .from('academico_uniformes_entregas')
        .select('aluno_id, camisa_quantidade, calca_quantidade')
        .eq('school_id', input.schoolId)
        .eq('ano_letivo_id', input.anoLetivoId)
        .in('aluno_id', grupo)
        .order('id')
        .range(from, to)
    )

    for (const entrega of entregas) {
      const total = totaisPorAluno.get(entrega.aluno_id) || { camisaTotal: 0, calcaTotal: 0 }
      total.camisaTotal += Number(entrega.camisa_quantidade) || 0
      total.calcaTotal += Number(entrega.calca_quantidade) || 0
      totaisPorAluno.set(entrega.aluno_id, total)
    }
  }

  return alunoIds
    .map((alunoId) => {
      const pessoa = pessoaPorId.get(alunoId)
      const total = totaisPorAluno.get(alunoId) || { camisaTotal: 0, calcaTotal: 0 }
      return {
        alunoId,
        nomeCompleto: pessoa?.nome_completo || '—',
        cpf: pessoa?.cpf ?? null,
        camisaTamanho: normalizarTamanhoCamisa(pessoa?.uniforme_camisa),
        calcaTamanho: normalizarTamanhoCalca(pessoa?.uniforme_calca),
        camisaTotal: total.camisaTotal,
        calcaTotal: total.calcaTotal,
      }
    })
    .sort((a, b) => a.nomeCompleto.localeCompare(b.nomeCompleto, 'pt-BR'))
}

export async function listarEntregasAluno(
  input: ListarEntregasAlunoInput
): Promise<EntregaUniforme[]> {
  await validarPermissaoLeitura(input.pessoaId)
  await carregarEscolaNoEscopo(input.schoolId, input.pessoaId)

  if (!input.alunoId) throw new Error('Selecione o aluno.')
  if (!input.anoLetivoId) return []

  const aluno = await carregarAlunoDaEscola(input.schoolId, input.alunoId)
  const alunoNome = aluno.nome_completo || '—'

  const rows = await buscarTodasAsPaginas<EntregaRow>((from, to) =>
    supabase
      .from('academico_uniformes_entregas')
      .select('*')
      .eq('school_id', input.schoolId)
      .eq('ano_letivo_id', input.anoLetivoId)
      .eq('aluno_id', input.alunoId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, to)
  )

  if (rows.length === 0) return []

  const nomes = await buscarNomesProfissionais(rows.map((row) => row.registrado_por))

  return rows.map((row) => {
    const nomeProfissional = row.registrado_por ? nomes.get(row.registrado_por) || null : null
    return rowParaEntrega(row, alunoNome, nomeProfissional)
  })
}

export async function atualizarTamanhoUniformeAluno(
  input: AtualizarTamanhoUniformeInput
): Promise<{ camisaTamanho: TamanhoCamisa | null; calcaTamanho: TamanhoCalca | null }> {
  await validarPermissaoTamanho(input.pessoaId)
  await carregarEscolaNoEscopo(input.schoolId, input.pessoaId)

  if (!input.alunoId) throw new Error('Aluno não encontrado.')
  if (input.grupo !== 'camisa' && input.grupo !== 'calca') {
    throw new Error('Grupo de uniforme inválido.')
  }

  const aluno = await carregarAlunoDaEscola(input.schoolId, input.alunoId)

  const bruto = typeof input.tamanho === 'string' ? input.tamanho.trim() : null
  const tamanho = bruto || null

  if (tamanho) {
    if (input.grupo === 'camisa' && !tamanhoCamisaValido(tamanho)) {
      throw new Error(MENSAGENS_UNIFORME.camisaInvalida)
    }
    if (input.grupo === 'calca' && !tamanhoCalcaValido(tamanho)) {
      throw new Error(MENSAGENS_UNIFORME.calcaInvalida)
    }
  }

  const alteracoes = input.grupo === 'camisa'
    ? { camisa: tamanho }
    : { calca: tamanho }

  const atualizado = await sincronizarTamanhosPadrao(aluno, alteracoes, input.pessoaId)

  return {
    camisaTamanho: normalizarTamanhoCamisa(atualizado.uniforme_camisa),
    calcaTamanho: normalizarTamanhoCalca(atualizado.uniforme_calca),
  }
}

export async function registrarEntregaUniforme(
  input: RegistrarEntregaUniformeInput
): Promise<EntregaUniforme> {
  await validarPermissaoEscrita(input.pessoaId, 'criar')
  await carregarEscolaNoEscopo(input.schoolId, input.pessoaId)

  if (!input.alunoId) throw new Error('Selecione o aluno.')
  if (!input.anoLetivoId) throw new Error('Ano letivo não encontrado.')
  await validarAnoLetivoDaEscola(input.schoolId, input.anoLetivoId)
  const turma = await carregarTurmaDaEscola(input.schoolId, input.anoLetivoId, input.turmaId)

  const aluno = await carregarAlunoDaEscola(
    input.schoolId,
    input.alunoId,
    'Aluno não encontrado nesta turma.'
  )

  const { data: matricula, error: matriculaError } = await supabase
    .from('academico_matriculas')
    .select('id')
    .eq('school_id', input.schoolId)
    .eq('aluno_id', input.alunoId)
    .eq('turma_id', turma.id)
    .eq('ano_letivo_id', input.anoLetivoId)
    .limit(1)
    .maybeSingle()

  if (matriculaError) throw new Error(matriculaError.message)
  if (!matricula) throw new Error('Aluno não encontrado nesta turma.')

  const validacao = validarEntregaUniforme({
    camisaTamanho: input.camisaTamanho,
    camisaQuantidade: input.camisaQuantidade,
    calcaTamanho: input.calcaTamanho,
    calcaQuantidade: input.calcaQuantidade,
  })
  if (!validacao.ok) throw new Error(validacao.erro)

  const entrega = validacao.entregaNormalizada

  const camisaInformada = typeof input.camisaTamanho === 'string' ? input.camisaTamanho.trim() : ''
  const calcaInformada = typeof input.calcaTamanho === 'string' ? input.calcaTamanho.trim() : ''
  const alteracoesTamanho: { camisa?: string; calca?: string } = {}
  if (camisaInformada) alteracoesTamanho.camisa = camisaInformada
  if (calcaInformada) alteracoesTamanho.calca = calcaInformada

  if (Object.keys(alteracoesTamanho).length > 0) {
    await sincronizarTamanhosPadrao(aluno, alteracoesTamanho, input.pessoaId)
  }

  const { data: criada, error } = await supabase
    .from('academico_uniformes_entregas')
    .insert({
      school_id: input.schoolId,
      ano_letivo_id: input.anoLetivoId,
      aluno_id: input.alunoId,
      camisa_tamanho: entrega.camisaTamanho,
      camisa_quantidade: entrega.camisaQuantidade,
      calca_tamanho: entrega.calcaTamanho,
      calca_quantidade: entrega.calcaQuantidade,
      registrado_por: input.pessoaId,
    })
    .select('*')
    .single()

  if (error) throw new Error(error.message)

  const row = criada as EntregaRow
  const alunoNome = aluno.nome_completo || '—'
  const nomeProfissional = await buscarNomeProfissional(row.registrado_por)

  await registrarAuditoria({
    school_id: row.school_id,
    pessoa_id: input.pessoaId || null,
    modulo: MODULO_AUDITORIA_UNIFORMES,
    entidade: ENTIDADE_ENTREGA,
    entidade_id: row.id,
    registro_nome: alunoNome,
    acao: 'criar',
    dados_anteriores: null,
    dados_novos: snapshotEntrega(row, alunoNome),
  })

  return rowParaEntrega(row, alunoNome, nomeProfissional)
}

export async function editarEntregaUniforme(
  input: EditarEntregaUniformeInput
): Promise<EntregaUniforme> {
  await validarPermissaoEscrita(input.pessoaId, 'editar')
  await carregarEscolaNoEscopo(input.schoolId, input.pessoaId)

  if (!input.id) throw new Error('Entrega não encontrada.')

  const { data: atualData, error: atualError } = await supabase
    .from('academico_uniformes_entregas')
    .select('*')
    .eq('id', input.id)
    .eq('school_id', input.schoolId)
    .maybeSingle()

  if (atualError) throw new Error(atualError.message)
  if (!atualData) throw new Error('Entrega não encontrada.')

  const atual = atualData as EntregaRow
  const aluno = await carregarAlunoDaEscola(input.schoolId, atual.aluno_id)
  const alunoNome = aluno.nome_completo || '—'

  const validacao = validarEntregaUniforme({
    camisaTamanho: input.camisaTamanho,
    camisaQuantidade: input.camisaQuantidade,
    calcaTamanho: input.calcaTamanho,
    calcaQuantidade: input.calcaQuantidade,
  })
  if (!validacao.ok) throw new Error(validacao.erro)

  const entrega = validacao.entregaNormalizada

  const camisaInformada = typeof input.camisaTamanho === 'string' ? input.camisaTamanho.trim() : ''
  const calcaInformada = typeof input.calcaTamanho === 'string' ? input.calcaTamanho.trim() : ''
  const alteracoesTamanho: { camisa?: string; calca?: string } = {}
  if (camisaInformada) alteracoesTamanho.camisa = camisaInformada
  if (calcaInformada) alteracoesTamanho.calca = calcaInformada

  if (Object.keys(alteracoesTamanho).length > 0) {
    await sincronizarTamanhosPadrao(aluno, alteracoesTamanho, input.pessoaId)
  }

  const snapshotAnterior = snapshotEntrega(atual, alunoNome)

  const { data: atualizadaData, error } = await supabase
    .from('academico_uniformes_entregas')
    .update({
      camisa_tamanho: entrega.camisaTamanho,
      camisa_quantidade: entrega.camisaQuantidade,
      calca_tamanho: entrega.calcaTamanho,
      calca_quantidade: entrega.calcaQuantidade,
    })
    .eq('id', input.id)
    .eq('school_id', input.schoolId)
    .select('*')
    .single()

  if (error) throw new Error(error.message)

  const row = atualizadaData as EntregaRow
  const nomeProfissional = await buscarNomeProfissional(row.registrado_por)

  await registrarAuditoria({
    school_id: row.school_id,
    pessoa_id: input.pessoaId || null,
    modulo: MODULO_AUDITORIA_UNIFORMES,
    entidade: ENTIDADE_ENTREGA,
    entidade_id: row.id,
    registro_nome: alunoNome,
    acao: 'editar',
    dados_anteriores: snapshotAnterior,
    dados_novos: snapshotEntrega(row, alunoNome),
  })

  return rowParaEntrega(row, alunoNome, nomeProfissional)
}

export async function excluirEntregaUniforme(
  input: ExcluirEntregaUniformeInput
): Promise<void> {
  await validarPermissaoEscrita(input.pessoaId, 'excluir')
  await carregarEscolaNoEscopo(input.schoolId, input.pessoaId)

  if (!input.id) throw new Error('Entrega não encontrada.')

  const { data: atualData, error: atualError } = await supabase
    .from('academico_uniformes_entregas')
    .select('*')
    .eq('id', input.id)
    .eq('school_id', input.schoolId)
    .maybeSingle()

  if (atualError) throw new Error(atualError.message)
  if (!atualData) throw new Error('Entrega não encontrada.')

  const atual = atualData as EntregaRow
  const aluno = await carregarAlunoDaEscola(input.schoolId, atual.aluno_id)
  const alunoNome = aluno.nome_completo || '—'

  const { error } = await supabase
    .from('academico_uniformes_entregas')
    .delete()
    .eq('id', input.id)
    .eq('school_id', input.schoolId)

  if (error) throw new Error(error.message)

  await registrarAuditoria({
    school_id: atual.school_id,
    pessoa_id: input.pessoaId || null,
    modulo: MODULO_AUDITORIA_UNIFORMES,
    entidade: ENTIDADE_ENTREGA,
    entidade_id: atual.id,
    registro_nome: alunoNome,
    acao: 'excluir',
    dados_anteriores: snapshotEntrega(atual, alunoNome),
    dados_novos: null,
  })
}
