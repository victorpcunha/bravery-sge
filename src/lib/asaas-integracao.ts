// Serviços server-only da integração Asaas (spec 055).
// Módulo neutro (sem 'use server') consumido por Server Actions e pelo processador de webhook.

import { getSupabaseAdmin } from '@/lib/auth'
import { registrarAuditoria as registrarAuditoriaFramework } from '@/lib/auditoria'
import { cpfValido } from '@/lib/actions/censo-situacao-final-helpers'
import {
  obterConfigAsaas,
  criarClienteAsaas,
  listarClientesAsaas,
  criarCobrancaAsaas,
  atualizarCobrancaAsaas,
  cancelarCobrancaAsaas,
  buscarCobrancasPorExternalReference,
  mensagemErroAsaas,
  type AsaasConfig,
  type AsaasCustomerPayload,
  type AsaasPayment,
} from '@/lib/asaas'
import { derivarSincronizacaoAsaas } from '@/lib/asaas-status'
import { hojeISO } from '@/lib/faturamento-calculo'
import { descreverCobrancaConsolidada } from '@/lib/faturamento-descontos-calculo'
import type { StatusSincronizacaoAsaas } from '@/lib/faturamento-tipos'

const supabase = getSupabaseAdmin()

const LOCK_MINUTOS = 2

function agoraISO(): string {
  return new Date().toISOString()
}

function minutosAtrasISO(minutos: number): string {
  return new Date(Date.now() - minutos * 60 * 1000).toISOString()
}

function somenteDigitos(valor: string | null | undefined): string {
  return (valor || '').replace(/\D/g, '')
}

export type ResponsavelCobranca = {
  id: string
  school_id: string
  nome_completo: string
  cpf: string | null
  email: string | null
  whatsapp: string | null
  telefone_celular: string | null
  telefone_fixo: string | null
  logradouro: string | null
  numero: string | null
  complemento: string | null
  bairro: string | null
  cep: string | null
  ativo: boolean
}

export async function obterResponsavelFinanceiroAtivo(
  alunoId: string
): Promise<ResponsavelCobranca | null> {
  const { data } = await supabase
    .from('responsavel_alunos')
    .select(
      'responsavel_id, responsavel_financeiro, responsavel:responsavel_id(id, school_id, nome_completo, cpf, email, whatsapp, telefone_celular, telefone_fixo, logradouro, numero, complemento, bairro, cep, ativo)'
    )
    .eq('aluno_id', alunoId)
    .eq('responsavel_financeiro', true)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  const pessoa = (data as unknown as { responsavel?: ResponsavelCobranca | null } | null)?.responsavel
  if (!pessoa) return null

  return {
    id: pessoa.id,
    school_id: pessoa.school_id,
    nome_completo: pessoa.nome_completo || '',
    cpf: pessoa.cpf || null,
    email: pessoa.email || null,
    whatsapp: pessoa.whatsapp || null,
    telefone_celular: pessoa.telefone_celular || null,
    telefone_fixo: pessoa.telefone_fixo || null,
    logradouro: pessoa.logradouro || null,
    numero: pessoa.numero || null,
    complemento: pessoa.complemento || null,
    bairro: pessoa.bairro || null,
    cep: pessoa.cep || null,
    ativo: pessoa.ativo !== false,
  }
}

export function validarResponsavelParaCobranca(
  responsavel: ResponsavelCobranca | null
): { ok: boolean; motivo?: string; proximoPasso?: string } {
  if (!responsavel) {
    return {
      ok: false,
      motivo: 'Aluno sem responsável financeiro',
      proximoPasso: 'Vincule um responsável financeiro no cadastro do aluno (aba Responsáveis)',
    }
  }
  if (!responsavel.ativo) {
    return {
      ok: false,
      motivo: 'Responsável financeiro inativo',
      proximoPasso: 'Ative o cadastro do responsável ou escolha outro responsável financeiro',
    }
  }
  if (!String(responsavel.nome_completo || '').trim()) {
    return {
      ok: false,
      motivo: 'Responsável financeiro sem nome completo',
      proximoPasso: 'Complete o nome do responsável no cadastro de usuários',
    }
  }
  const cpf = somenteDigitos(responsavel.cpf)
  if (!cpfValido(cpf)) {
    return {
      ok: false,
      motivo: 'Responsável financeiro sem CPF válido',
      proximoPasso: 'Complete/corrija o CPF do responsável no cadastro de usuários',
    }
  }
  const temContato =
    Boolean(String(responsavel.email || '').trim()) ||
    somenteDigitos(responsavel.whatsapp).length >= 10 ||
    somenteDigitos(responsavel.telefone_celular).length >= 10 ||
    somenteDigitos(responsavel.telefone_fixo).length >= 10
  if (!temContato) {
    return {
      ok: false,
      motivo: 'Responsável financeiro sem e-mail ou telefone',
      proximoPasso: 'Informe um e-mail ou telefone do responsável no cadastro de usuários',
    }
  }
  return { ok: true }
}

function montarCustomerPayload(
  schoolId: string,
  responsavel: ResponsavelCobranca
): AsaasCustomerPayload {
  const cpfCnpj = somenteDigitos(responsavel.cpf)
  const celular = somenteDigitos(responsavel.whatsapp || responsavel.telefone_celular)
  const fixo = somenteDigitos(responsavel.telefone_fixo || responsavel.telefone_celular)
  const cep = somenteDigitos(responsavel.cep)
  return {
    name: responsavel.nome_completo.trim(),
    cpfCnpj,
    email: responsavel.email?.trim() || undefined,
    mobilePhone: celular || undefined,
    phone: fixo || undefined,
    address: responsavel.logradouro?.trim() || undefined,
    addressNumber: responsavel.numero?.trim() || undefined,
    complement: responsavel.complemento?.trim() || undefined,
    province: responsavel.bairro?.trim() || undefined,
    postalCode: cep.length === 8 ? cep : undefined,
    externalReference: `${schoolId}:${responsavel.id}`,
    notificationDisabled: true,
  }
}

export type ResultadoClienteAsaas = {
  customerId: string
  criado: boolean
  reutilizado: boolean
}

export async function garantirClienteAsaas(
  schoolId: string,
  responsavel: ResponsavelCobranca,
  config: AsaasConfig,
  pessoaId?: string | null
): Promise<ResultadoClienteAsaas> {
  const { data: existente } = await supabase
    .from('faturamento_asaas_clientes')
    .select('id, asaas_customer_id, reservado_em')
    .eq('school_id', schoolId)
    .eq('pessoa_id', responsavel.id)
    .eq('ambiente', config.ambiente)
    .maybeSingle()

  if (existente?.asaas_customer_id) {
    await auditarCliente(schoolId, pessoaId, existente.id, responsavel, existente.asaas_customer_id, false)
    return { customerId: existente.asaas_customer_id, criado: false, reutilizado: true }
  }

  let rowId: string | null = existente?.id || null

  if (existente) {
    const reservadoEm = existente.reservado_em ? String(existente.reservado_em) : null
    const expirado = !reservadoEm || reservadoEm < minutosAtrasISO(LOCK_MINUTOS)
    if (!expirado) {
      throw new Error('Cadastro do responsável no Asaas em andamento — tente novamente em instantes')
    }
    const { data: claimed } = await supabase
      .from('faturamento_asaas_clientes')
      .update({ reservado_em: agoraISO() })
      .eq('id', existente.id)
      .is('asaas_customer_id', null)
      .select('id')
      .maybeSingle()
    if (!claimed) {
      throw new Error('Cadastro do responsável no Asaas em andamento — tente novamente em instantes')
    }
    rowId = existente.id
  } else {
    const { data: inserted, error } = await supabase
      .from('faturamento_asaas_clientes')
      .insert({
        school_id: schoolId,
        pessoa_id: responsavel.id,
        ambiente: config.ambiente,
        reservado_em: agoraISO(),
      })
      .select('id')
      .single()

    if (error) {
      if ((error as { code?: string }).code === '23505') {
        const { data: concorrente } = await supabase
          .from('faturamento_asaas_clientes')
          .select('id, asaas_customer_id')
          .eq('school_id', schoolId)
          .eq('pessoa_id', responsavel.id)
          .eq('ambiente', config.ambiente)
          .maybeSingle()
        if (concorrente?.asaas_customer_id) {
          await auditarCliente(schoolId, pessoaId, concorrente.id, responsavel, concorrente.asaas_customer_id, false)
          return { customerId: concorrente.asaas_customer_id, criado: false, reutilizado: true }
        }
      }
      throw new Error('Não foi possível reservar o cadastro do responsável para o Asaas')
    }
    rowId = inserted.id
  }

  try {
    // Reconciliação: evita duplicar cliente se uma tentativa anterior criou no Asaas sem persistir localmente
    const existentesAsaas = await listarClientesAsaas(config, {
      externalReference: `${schoolId}:${responsavel.id}`,
    })
    const jaExiste = existentesAsaas.find((c) => !c.deleted)
    let customer: { id: string }
    let criado = false
    if (jaExiste?.id) {
      customer = jaExiste
    } else {
      customer = await criarClienteAsaas(config, montarCustomerPayload(schoolId, responsavel))
      criado = true
    }

    const { error: erroUpdate } = await supabase
      .from('faturamento_asaas_clientes')
      .update({ asaas_customer_id: customer.id, reservado_em: null })
      .eq('id', rowId!)
    if (erroUpdate) {
      throw new Error('Cliente criado no Asaas, mas não foi possível salvar o vínculo local')
    }

    await auditarCliente(schoolId, pessoaId, rowId!, responsavel, customer.id, criado)
    return {
      customerId: customer.id,
      criado,
      reutilizado: !criado,
    }
  } catch (err) {
    if (rowId) {
      await supabase
        .from('faturamento_asaas_clientes')
        .update({ reservado_em: null })
        .eq('id', rowId)
        .is('asaas_customer_id', null)
        .then(() => undefined, () => undefined)
    }
    throw err
  }
}

async function auditarCliente(
  schoolId: string,
  pessoaId: string | null | undefined,
  rowId: string,
  responsavel: ResponsavelCobranca,
  customerId: string,
  criado: boolean
) {
  await registrarAuditoriaFramework({
    school_id: schoolId,
    pessoa_id: pessoaId || null,
    modulo: 'Faturamento',
    entidade: 'faturamento_asaas_clientes',
    entidade_id: rowId,
    registro_nome: responsavel.nome_completo,
    acao: criado ? 'criar' : 'editar',
    dados_anteriores: criado ? null : { operacao: 'reutilizacao_cliente_asaas' },
    dados_novos: {
      operacao: criado ? 'criacao_cliente_asaas' : 'reutilizacao_cliente_asaas',
      pessoa_id: responsavel.id,
      asaas_customer_id: customerId,
    },
  })
}

export type PayloadEnvioCobranca = {
  customer: string
  billingType: 'UNDEFINED'
  value: number
  dueDate: string
  description: string
  externalReference: string
}

function formatarCompetencia(competencia: string): string {
  const iso = String(competencia || '').slice(0, 10)
  const partes = iso.split('-')
  if (partes.length < 2) return iso
  return `${partes[1]}/${partes[0]}`
}

/**
 * O Asaas recusa cobranças com vencimento anterior a hoje. Mensalidades locais já
 * vencidas mantêm o vencimento original no SGE; a fatura externa sai com vencimento
 * na data atual para que possa ser paga imediatamente.
 */
export function adequarVencimentoAsaas(vencimento: string, hoje: string = hojeISO()): string {
  const data = String(vencimento || '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return hoje
  return data < hoje ? hoje : data
}

export function montarPayloadCobranca(
  mensalidade: { id: string; competencia: string; valor: number; vencimento: string },
  nomes: { aluno: string; escola: string },
  customerId: string,
  hoje: string = hojeISO()
): PayloadEnvioCobranca {
  const vencimentoOriginal = String(mensalidade.vencimento || '').slice(0, 10)
  const dueDate = adequarVencimentoAsaas(vencimentoOriginal, hoje)
  const descricao = `Mensalidade ${formatarCompetencia(mensalidade.competencia)} - ${nomes.escola} - ${nomes.aluno}`
  return {
    customer: customerId,
    billingType: 'UNDEFINED',
    value: Number(mensalidade.valor) || 0,
    dueDate,
    description: descricao.slice(0, 500),
    externalReference: mensalidade.id,
  }
}

export type AcaoOperacaoAsaas =
  | 'enviar'
  | 'atualizar'
  | 'cancelar'
  | 'enviar_antecipada'
  | 'cancelar_antecipada'

export type OperacaoAsaasRow = {
  id: string
  school_id: string
  mensalidade_id: string | null
  plano_id: string | null
  cobranca_antecipada_id?: string | null
  prioridade?: number
  vencimento?: string | null
  ambiente: 'sandbox' | 'producao'
  acao: AcaoOperacaoAsaas
  situacao: 'pendente' | 'processando' | 'concluida' | 'erro'
  payload: Record<string, any>
  erro: string | null
  tentativas: number
  created_at: string
  updated_at: string
  processado_em: string | null
}

export async function enfileirarOperacaoAsaas(input: {
  schoolId: string
  mensalidadeId?: string | null
  planoId?: string | null
  cobrancaAntecipadaId?: string | null
  prioridade?: number
  vencimento?: string | null
  ambiente: 'sandbox' | 'producao'
  acao: AcaoOperacaoAsaas
  payload: Record<string, unknown>
  situacaoInicial?: 'pendente' | 'erro'
  erro?: string | null
}): Promise<OperacaoAsaasRow> {
  const prioridade =
    input.prioridade === 0 || input.prioridade === 1 || input.prioridade === 2
      ? input.prioridade
      : 0
  const vencimento = input.vencimento ? String(input.vencimento).slice(0, 10) : null
  const { data, error } = await supabase
    .from('faturamento_asaas_operacoes')
    .insert({
      school_id: input.schoolId,
      mensalidade_id: input.mensalidadeId || null,
      plano_id: input.planoId || null,
      cobranca_antecipada_id: input.cobrancaAntecipadaId || null,
      prioridade,
      vencimento,
      ambiente: input.ambiente,
      acao: input.acao,
      situacao: input.situacaoInicial || 'pendente',
      payload: input.payload,
      erro: input.erro || null,
    })
    .select('*')
    .single()

  if (!error && data) return data as OperacaoAsaasRow

  if ((error as { code?: string } | null)?.code === '23505') {
    if (input.mensalidadeId) {
      const { data: aberta } = await supabase
        .from('faturamento_asaas_operacoes')
        .select('*')
        .eq('mensalidade_id', input.mensalidadeId)
        .eq('acao', input.acao)
        .eq('ambiente', input.ambiente)
        .in('situacao', ['pendente', 'processando'])
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (aberta) return aberta as OperacaoAsaasRow
    }
    if (input.cobrancaAntecipadaId) {
      const { data: aberta } = await supabase
        .from('faturamento_asaas_operacoes')
        .select('*')
        .eq('cobranca_antecipada_id', input.cobrancaAntecipadaId)
        .eq('acao', input.acao)
        .eq('ambiente', input.ambiente)
        .in('situacao', ['pendente', 'processando'])
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (aberta) return aberta as OperacaoAsaasRow
    }
  }

  throw new Error('Não foi possível registrar a operação de sincronização com o Asaas')
}

export type ResultadoOperacaoAsaas = {
  ok: boolean
  operacao: OperacaoAsaasRow | null
  motivo?: string
  proximoPasso?: string
}

function proximoPassoPadrao(motivo: string): string {
  if (/responsável|CPF|e-mail|telefone/i.test(motivo)) {
    return 'Corrija o cadastro do responsável financeiro do aluno e reprocesse'
  }
  if (/em andamento|timeout|conectar|rede|temporári/i.test(motivo)) {
    return 'Aguarde alguns instantes e acione "Reprocessar sincronização"'
  }
  return 'Verifique os dados da mensalidade e acione "Reprocessar sincronização"'
}

async function marcarOperacao(
  operacaoId: string,
  patch: Partial<Pick<OperacaoAsaasRow, 'situacao' | 'erro' | 'tentativas' | 'processado_em' | 'payload'>>
) {
  await supabase
    .from('faturamento_asaas_operacoes')
    .update({ ...patch, updated_at: agoraISO() })
    .eq('id', operacaoId)
}

async function auditarCobranca(input: {
  schoolId: string
  pessoaId?: string | null
  mensalidadeId: string | null
  alunoNome?: string | null
  operacao: 'cobranca_criada' | 'cobranca_atualizada' | 'cobranca_cancelada'
  acao: 'criar' | 'editar' | 'excluir'
  asaasPaymentId?: string | null
  detalhes?: Record<string, unknown>
}) {
  await registrarAuditoriaFramework({
    school_id: input.schoolId,
    pessoa_id: input.pessoaId || null,
    modulo: 'Faturamento',
    entidade: 'faturamento_mensalidades',
    entidade_id: input.mensalidadeId,
    registro_nome: input.alunoNome || null,
    acao: input.acao,
    dados_novos: {
      operacao: input.operacao,
      asaas_payment_id: input.asaasPaymentId || null,
      ...(input.detalhes || {}),
    },
  })
}

async function executarEnvio(
  operacao: OperacaoAsaasRow,
  pessoaId?: string | null
): Promise<{ ok: boolean; proximoPasso?: string }> {
  const mensalidadeId = operacao.mensalidade_id || operacao.payload?.mensalidade_id
  if (!mensalidadeId) throw new Error('Operação de envio sem mensalidade')

  const { data: mensalidade } = await supabase
    .from('faturamento_mensalidades')
    .select(
      'id, plano_id, competencia, numero_parcela, valor, vencimento, situacao, asaas_payment_id, asaas_ambiente, asaas_status, invoice_url'
    )
    .eq('id', mensalidadeId)
    .maybeSingle()
  if (!mensalidade) throw new Error('Mensalidade não encontrada')
  if (mensalidade.situacao !== 'pendente') {
    throw new Error('Mensalidade não está pendente')
  }
  if (
    mensalidade.asaas_payment_id &&
    mensalidade.asaas_ambiente === operacao.ambiente &&
    mensalidade.asaas_status !== 'DELETED'
  ) {
    await marcarOperacao(operacao.id, { situacao: 'concluida', processado_em: agoraISO(), erro: null })
    return { ok: true }
  }

  const { data: plano } = await supabase
    .from('faturamento_planos')
    .select('id, school_id, matricula_id, responsavel_id, ano_letivo_id')
    .eq('id', mensalidade.plano_id)
    .maybeSingle()
  if (!plano) throw new Error('Plano de cobrança não encontrado')

  const [{ data: matricula }, { data: escola }] = await Promise.all([
    supabase
      .from('academico_matriculas')
      .select('aluno_id, aluno:aluno_id(nome_completo)')
      .eq('id', plano.matricula_id)
      .maybeSingle(),
    supabase.from('schools').select('nome_escola').eq('id', plano.school_id).maybeSingle(),
  ])
  if (!matricula?.aluno_id) throw new Error('Matrícula não encontrada')
  const aluno = (matricula as unknown as { aluno?: { nome_completo?: string } | null }).aluno

  const responsavel = await obterResponsavelFinanceiroAtivo(matricula.aluno_id)
  const validacao = validarResponsavelParaCobranca(responsavel)
  if (!validacao.ok || !responsavel) {
    const err = new Error(validacao.motivo || 'Responsável financeiro inválido')
    ;(err as Error & { proximoPasso?: string }).proximoPasso = validacao.proximoPasso
    throw err
  }

  // Lock condicional para impedir envio concorrente da mesma mensalidade
  const cutoff = minutosAtrasISO(LOCK_MINUTOS)
  const { data: locked } = await supabase
    .from('faturamento_mensalidades')
    .update({ asaas_lock_em: agoraISO() })
    .eq('id', mensalidadeId)
    .eq('situacao', 'pendente')
    .is('asaas_lock_em', null)
    .select('id')
    .maybeSingle()

  let lockAdquirido = false
  if (!locked) {
    // Pode ser lock expirado — tenta reivindicar
    const { data: expirado } = await supabase
      .from('faturamento_mensalidades')
      .update({ asaas_lock_em: agoraISO() })
      .eq('id', mensalidadeId)
      .eq('situacao', 'pendente')
      .lt('asaas_lock_em', cutoff)
      .select('id')
      .maybeSingle()
    if (!expirado) {
      throw new Error('Mensalidade em envio por outra operação — tente novamente em instantes')
    }
    lockAdquirido = true
  } else {
    lockAdquirido = true
  }

  try {
    const config = obterConfigAsaas(plano.school_id)
    if (config.ambiente !== operacao.ambiente) {
      throw new Error('Ambiente do Asaas alterado desde o enfileiramento — solicite novo envio')
    }

    const [cliente, existentes] = await Promise.all([
      garantirClienteAsaas(plano.school_id, responsavel, config, pessoaId || null),
      buscarCobrancasPorExternalReference(config, mensalidadeId),
    ])

    const existente = existentes.find((p) => !p.deleted && p.id)
    const payment: AsaasPayment = existente
      ? existente
      : await criarCobrancaAsaas(
          config,
          montarPayloadCobranca(
            {
              id: mensalidade.id,
              competencia: String(mensalidade.competencia),
              valor: Number(mensalidade.valor),
              vencimento: String(mensalidade.vencimento),
            },
            {
              aluno: aluno?.nome_completo || 'Aluno',
              escola: escola?.nome_escola || 'Escola',
            },
            cliente.customerId
          )
        )

    const { error: erroUpdate } = await supabase
      .from('faturamento_mensalidades')
      .update({
        asaas_payment_id: payment.id,
        asaas_status: payment.status || 'PENDING',
        invoice_url: payment.invoiceUrl || null,
        asaas_billing_type: payment.billingType || 'UNDEFINED',
        asaas_ambiente: config.ambiente,
        sincronizado_em: agoraISO(),
        asaas_lock_em: null,
      })
      .eq('id', mensalidadeId)
    if (erroUpdate) throw new Error('Cobrança criada no Asaas, mas não foi possível salvar os dados locais')

    await marcarOperacao(operacao.id, {
      situacao: 'concluida',
      erro: null,
      processado_em: agoraISO(),
      payload: { ...(operacao.payload || {}), asaas_payment_id: payment.id, asaas_customer_id: cliente.customerId },
    })

    await auditarCobranca({
      schoolId: plano.school_id,
      pessoaId,
      mensalidadeId,
      alunoNome: aluno?.nome_completo || null,
      operacao: existente ? 'cobranca_atualizada' : 'cobranca_criada',
      acao: existente ? 'editar' : 'criar',
      asaasPaymentId: payment.id,
      detalhes: {
        reconciliada: Boolean(existente),
        valor: Number(mensalidade.valor),
        vencimento: String(mensalidade.vencimento).slice(0, 10),
        cliente_criado: cliente.criado,
      },
    })
    return { ok: true }
  } catch (err) {
    if (lockAdquirido) {
      await supabase
        .from('faturamento_mensalidades')
        .update({ asaas_lock_em: null })
        .eq('id', mensalidadeId)
        .then(() => undefined, () => undefined)
    }
    throw err
  }
}

async function executarAtualizacao(
  operacao: OperacaoAsaasRow,
  pessoaId?: string | null
): Promise<{ ok: boolean; proximoPasso?: string }> {
  const payload = operacao.payload || {}
  const mensalidadeId: string | null = operacao.mensalidade_id || payload.mensalidade_id || null
  const paymentId: string | null = payload.asaas_payment_id || null
  if (!paymentId) throw new Error('Cobrança externa não informada para atualização')

  if (mensalidadeId) {
    const { data: mensalidade } = await supabase
      .from('faturamento_mensalidades')
      .select('id, situacao')
      .eq('id', mensalidadeId)
      .maybeSingle()
    if (mensalidade && mensalidade.situacao !== 'pendente') {
      throw new Error('Mensalidade não está mais pendente — atualização cancelada')
    }
  }

  const config = obterConfigAsaas(operacao.school_id)
  const atualizado = await atualizarCobrancaAsaas(config, paymentId, {
    billingType: payload.billing_type || 'UNDEFINED',
    value: Number(payload.value) || 0,
    dueDate: adequarVencimentoAsaas(String(payload.due_date || '').slice(0, 10)),
    description: payload.description || undefined,
  })

  if (mensalidadeId) {
    await supabase
      .from('faturamento_mensalidades')
      .update({
        asaas_status: atualizado.status || undefined,
        invoice_url: atualizado.invoiceUrl || undefined,
        sincronizado_em: agoraISO(),
      })
      .eq('id', mensalidadeId)
  }

  await marcarOperacao(operacao.id, { situacao: 'concluida', erro: null, processado_em: agoraISO() })
  await auditarCobranca({
    schoolId: operacao.school_id,
    pessoaId,
    mensalidadeId,
    operacao: 'cobranca_atualizada',
    acao: 'editar',
    asaasPaymentId: paymentId,
    detalhes: { valor: Number(payload.value) || 0, vencimento: payload.due_date || null },
  })
  return { ok: true }
}

async function executarCancelamento(
  operacao: OperacaoAsaasRow,
  pessoaId?: string | null
): Promise<{ ok: boolean; proximoPasso?: string }> {
  const payload = operacao.payload || {}
  const mensalidadeId: string | null = operacao.mensalidade_id || payload.mensalidade_id || null
  const paymentId: string | null = payload.asaas_payment_id || null

  if (!paymentId) {
    await marcarOperacao(operacao.id, { situacao: 'concluida', erro: null, processado_em: agoraISO() })
    return { ok: true }
  }

  const { data: mensalidade } = mensalidadeId
    ? await supabase
        .from('faturamento_mensalidades')
        .select('id, situacao, asaas_status')
        .eq('id', mensalidadeId)
        .maybeSingle()
    : { data: null }
  if (mensalidade?.situacao === 'pago') {
    throw new Error('Mensalidade paga não pode ter cobrança cancelada no Asaas')
  }

  const config = obterConfigAsaas(operacao.school_id)
  await cancelarCobrancaAsaas(config, paymentId)

  if (mensalidadeId) {
    await supabase
      .from('faturamento_mensalidades')
      .update({ asaas_status: 'DELETED', sincronizado_em: agoraISO() })
      .eq('id', mensalidadeId)
  }

  await marcarOperacao(operacao.id, { situacao: 'concluida', erro: null, processado_em: agoraISO() })
  await auditarCobranca({
    schoolId: operacao.school_id,
    pessoaId,
    mensalidadeId,
    operacao: 'cobranca_cancelada',
    acao: 'excluir',
    asaasPaymentId: paymentId,
  })
  return { ok: true }
}

type CobrancaAntecipadaRow = {
  id: string
  school_id: string
  plano_id: string
  situacao: string
  asaas_payment_id: string | null
  asaas_status: string | null
  invoice_url: string | null
  ambiente: 'sandbox' | 'producao' | null
  valor_final: number | string
  desconto_valor: number | string | null
  vencimento: string
  competencia_inicial: string
  competencia_final: string
}

async function executarEnvioAntecipada(
  operacao: OperacaoAsaasRow,
  pessoaId?: string | null
): Promise<{ ok: boolean; proximoPasso?: string }> {
  const grupoId =
    operacao.cobranca_antecipada_id ||
    (operacao.payload?.cobranca_antecipada_id as string | undefined) ||
    null
  if (!grupoId) throw new Error('Operação de cobrança antecipada sem grupo')

  const { data: grupoRaw } = await supabase
    .from('faturamento_cobrancas_antecipadas')
    .select('*')
    .eq('id', grupoId)
    .maybeSingle()
  const grupo = grupoRaw as CobrancaAntecipadaRow | null
  if (!grupo) throw new Error('Cobrança antecipada não encontrada')
  if (grupo.situacao === 'paga') {
    await marcarOperacao(operacao.id, { situacao: 'concluida', erro: null, processado_em: agoraISO() })
    return { ok: true }
  }
  if (grupo.situacao === 'cancelada') {
    throw new Error('Cobrança antecipada cancelada — envio não pode ser realizado')
  }
  if (
    grupo.asaas_payment_id &&
    grupo.asaas_status !== 'DELETED' &&
    grupo.ambiente === operacao.ambiente
  ) {
    if (grupo.situacao !== 'enviada' && grupo.situacao !== 'paga') {
      await supabase
        .from('faturamento_cobrancas_antecipadas')
        .update({ situacao: 'enviada', erro: null, updated_at: agoraISO() })
        .eq('id', grupoId)
    }
    await marcarOperacao(operacao.id, { situacao: 'concluida', erro: null, processado_em: agoraISO() })
    return { ok: true }
  }

  const { data: mensalidadesRaw } = await supabase
    .from('faturamento_mensalidades')
    .select('id, competencia, situacao, valor, vencimento')
    .eq('cobranca_antecipada_id', grupoId)
    .order('competencia', { ascending: true })
  const mensalidades = (mensalidadesRaw || []) as Array<{
    id: string
    competencia: string
    situacao: string
    valor: number | string
    vencimento: string
  }>
  if (mensalidades.length === 0) throw new Error('Cobrança antecipada sem mensalidades vinculadas')
  if (mensalidades.some((m) => m.situacao !== 'pendente')) {
    throw new Error('Mensalidades do bloco não estão mais pendentes — cobrança antecipada não enviada')
  }

  const { data: plano } = await supabase
    .from('faturamento_planos')
    .select('id, school_id, matricula_id')
    .eq('id', grupo.plano_id)
    .maybeSingle()
  if (!plano) throw new Error('Plano da cobrança antecipada não encontrado')

  const [{ data: matricula }, { data: escola }] = await Promise.all([
    supabase
      .from('academico_matriculas')
      .select('aluno_id, aluno:aluno_id(nome_completo)')
      .eq('id', plano.matricula_id)
      .maybeSingle(),
    supabase.from('schools').select('nome_escola').eq('id', plano.school_id).maybeSingle(),
  ])
  if (!matricula?.aluno_id) throw new Error('Matrícula da cobrança antecipada não encontrada')
  const aluno = (matricula as unknown as { aluno?: { nome_completo?: string } | null }).aluno

  const responsavel = await obterResponsavelFinanceiroAtivo(matricula.aluno_id)
  const validacao = validarResponsavelParaCobranca(responsavel)
  if (!validacao.ok || !responsavel) {
    const err = new Error(validacao.motivo || 'Responsável financeiro inválido')
    ;(err as Error & { proximoPasso?: string }).proximoPasso = validacao.proximoPasso
    throw err
  }

  const config = obterConfigAsaas(plano.school_id)
  if (config.ambiente !== operacao.ambiente) {
    throw new Error('Ambiente do Asaas alterado desde o enfileiramento — solicite novo envio')
  }

  const [cliente, existentes] = await Promise.all([
    garantirClienteAsaas(plano.school_id, responsavel, config, pessoaId || null),
    buscarCobrancasPorExternalReference(config, grupoId),
  ])
  const existente = existentes.find((p) => !p.deleted && p.id)
  const dueDate = adequarVencimentoAsaas(String(grupo.vencimento || '').slice(0, 10))
  const descricao = descreverCobrancaConsolidada({
    competenciaInicial: String(mensalidades[0].competencia || '').slice(0, 10),
    competenciaFinal: String(mensalidades[mensalidades.length - 1].competencia || '').slice(0, 10),
    escola: escola?.nome_escola || 'Escola',
    aluno: aluno?.nome_completo || 'Aluno',
    comDesconto: Number(grupo.desconto_valor) > 0,
  })

  const payment: AsaasPayment = existente
    ? existente
    : await criarCobrancaAsaas(config, {
        customer: cliente.customerId,
        billingType: 'UNDEFINED',
        value: Number(grupo.valor_final) || 0,
        dueDate,
        description: descricao,
        externalReference: grupoId,
      })

  const agora = agoraISO()
  const { error: erroGrupo } = await supabase
    .from('faturamento_cobrancas_antecipadas')
    .update({
      situacao: 'enviada',
      asaas_payment_id: payment.id,
      asaas_status: payment.status || 'PENDING',
      asaas_billing_type: payment.billingType || 'UNDEFINED',
      invoice_url: payment.invoiceUrl || null,
      ambiente: config.ambiente,
      sincronizado_em: agora,
      erro: null,
      updated_at: agora,
    })
    .eq('id', grupoId)
  if (erroGrupo) {
    throw new Error('Cobrança criada no Asaas, mas não foi possível salvar os dados locais')
  }

  await marcarOperacao(operacao.id, {
    situacao: 'concluida',
    erro: null,
    processado_em: agora,
    payload: {
      ...(operacao.payload || {}),
      asaas_payment_id: payment.id,
      asaas_customer_id: cliente.customerId,
    },
  })

  await registrarAuditoriaFramework({
    school_id: plano.school_id,
    pessoa_id: pessoaId || null,
    modulo: 'Faturamento',
    entidade: 'faturamento_cobrancas_antecipadas',
    entidade_id: grupoId,
    registro_nome: aluno?.nome_completo || null,
    acao: existente ? 'editar' : 'criar',
    dados_novos: {
      operacao: existente ? 'cobranca_antecipada_reconciliada' : 'cobranca_antecipada_enviada',
      asaas_payment_id: payment.id,
      valor: Number(grupo.valor_final) || 0,
      vencimento: dueDate,
      quantidade_mensalidades: mensalidades.length,
      desconto_valor: Number(grupo.desconto_valor) || 0,
      cliente_criado: cliente.criado,
    },
  })
  return { ok: true }
}

async function executarCancelamentoAntecipada(
  operacao: OperacaoAsaasRow,
  pessoaId?: string | null
): Promise<{ ok: boolean; proximoPasso?: string }> {
  const payload = operacao.payload || {}
  const grupoId =
    operacao.cobranca_antecipada_id ||
    payload.cobranca_antecipada_id ||
    null
  if (!grupoId) throw new Error('Operação de cancelamento antecipado sem grupo')
  const { data: grupoRaw } = await supabase
    .from('faturamento_cobrancas_antecipadas')
    .select('*')
    .eq('id', grupoId)
    .maybeSingle()
  const grupo = grupoRaw as CobrancaAntecipadaRow | null
  if (!grupo) {
    await marcarOperacao(operacao.id, { situacao: 'concluida', erro: null, processado_em: agoraISO() })
    return { ok: true }
  }
  if (grupo.situacao === 'paga') {
    throw new Error('Cobrança antecipada paga não pode ser cancelada no Asaas')
  }
  const paymentId: string | null = payload.asaas_payment_id || grupo.asaas_payment_id || null
  const config = obterConfigAsaas(operacao.school_id)

  if (paymentId && grupo.asaas_status !== 'DELETED') {
    await cancelarCobrancaAsaas(config, paymentId)
  }

  const agora = agoraISO()
  await supabase
    .from('faturamento_cobrancas_antecipadas')
    .update({
      situacao: 'cancelada',
      asaas_status: paymentId ? 'DELETED' : grupo.asaas_status || null,
      erro: null,
      sincronizado_em: agora,
      updated_at: agora,
    })
    .eq('id', grupoId)

  await marcarOperacao(operacao.id, { situacao: 'concluida', erro: null, processado_em: agora })
  await registrarAuditoriaFramework({
    school_id: operacao.school_id,
    pessoa_id: pessoaId || null,
    modulo: 'Faturamento',
    entidade: 'faturamento_cobrancas_antecipadas',
    entidade_id: grupoId,
    registro_nome: null,
    acao: 'excluir',
    dados_novos: {
      operacao: 'cobranca_antecipada_cancelada_asaas',
      asaas_payment_id: paymentId,
    },
  })
  return { ok: true }
}

export async function executarOperacaoAsaas(
  operacao: OperacaoAsaasRow,
  pessoaId?: string | null
): Promise<ResultadoOperacaoAsaas> {
  await marcarOperacao(operacao.id, { situacao: 'processando' })

  try {
    let resultado: { ok: boolean; proximoPasso?: string }
    if (operacao.acao === 'enviar') resultado = await executarEnvio(operacao, pessoaId)
    else if (operacao.acao === 'atualizar') resultado = await executarAtualizacao(operacao, pessoaId)
    else if (operacao.acao === 'cancelar') resultado = await executarCancelamento(operacao, pessoaId)
    else if (operacao.acao === 'enviar_antecipada') {
      resultado = await executarEnvioAntecipada(operacao, pessoaId)
    } else resultado = await executarCancelamentoAntecipada(operacao, pessoaId)

    if (resultado.ok) {
      const mensalidadeId =
        operacao.mensalidade_id ||
        (operacao.payload?.mensalidade_id as string | undefined) ||
        null
      if (mensalidadeId) {
        // Um envio bem-sucedido (inclusive via novo clique em "Enviar ao Asaas")
        // encerra erros antigos da mesma mensalidade para não exibir badge de erro.
        await supabase
          .from('faturamento_asaas_operacoes')
          .update({
            situacao: 'concluida',
            erro: null,
            processado_em: agoraISO(),
            updated_at: agoraISO(),
          })
          .eq('mensalidade_id', mensalidadeId)
          .eq('acao', operacao.acao)
          .eq('ambiente', operacao.ambiente)
          .eq('situacao', 'erro')
          .neq('id', operacao.id)
      }
      const grupoId =
        operacao.cobranca_antecipada_id ||
        (operacao.payload?.cobranca_antecipada_id as string | undefined) ||
        null
      if (grupoId) {
        await supabase
          .from('faturamento_asaas_operacoes')
          .update({
            situacao: 'concluida',
            erro: null,
            processado_em: agoraISO(),
            updated_at: agoraISO(),
          })
          .eq('cobranca_antecipada_id', grupoId)
          .eq('acao', operacao.acao)
          .eq('ambiente', operacao.ambiente)
          .eq('situacao', 'erro')
          .neq('id', operacao.id)
      }
    }

    const { data: atualizada } = await supabase
      .from('faturamento_asaas_operacoes')
      .select('*')
      .eq('id', operacao.id)
      .maybeSingle()

    return {
      ok: resultado.ok,
      operacao: (atualizada as OperacaoAsaasRow | null) || operacao,
      proximoPasso: resultado.proximoPasso,
    }
  } catch (err) {
    const motivo = mensagemErroAsaas(err)
    const proximoPasso =
      (err as { proximoPasso?: string } | null)?.proximoPasso || proximoPassoPadrao(motivo)
    const erroSanitizado = motivo.slice(0, 500)
    await marcarOperacao(operacao.id, {
      situacao: 'erro',
      erro: erroSanitizado,
      tentativas: (Number(operacao.tentativas) || 0) + 1,
    })
    if (operacao.acao === 'enviar_antecipada') {
      const grupoId =
        operacao.cobranca_antecipada_id ||
        (operacao.payload?.cobranca_antecipada_id as string | undefined) ||
        null
      if (grupoId) {
        await supabase
          .from('faturamento_cobrancas_antecipadas')
          .update({ situacao: 'erro', erro: erroSanitizado, updated_at: agoraISO() })
          .eq('id', grupoId)
          .neq('situacao', 'paga')
      }
    }
    const { data: atualizada } = await supabase
      .from('faturamento_asaas_operacoes')
      .select('*')
      .eq('id', operacao.id)
      .maybeSingle()
    return {
      ok: false,
      operacao: (atualizada as OperacaoAsaasRow | null) || operacao,
      motivo,
      proximoPasso,
    }
  }
}

export async function obterEstadosSincronizacaoAsaas(
  mensalidadeIds: string[]
): Promise<Map<string, StatusSincronizacaoAsaas>> {
  const mapa = new Map<string, StatusSincronizacaoAsaas>()
  const ids = [...new Set(mensalidadeIds.filter(Boolean))]
  if (ids.length === 0) return mapa

  type MensalidadeSyncRow = {
    id: string
    situacao: string
    asaas_payment_id: string | null
    asaas_status: string | null
    invoice_url: string | null
    sincronizado_em: string | null
    asaas_ambiente: string | null
    vencimento: string | null
  }
  type OperacaoSyncRow = {
    mensalidade_id: string | null
    acao: AcaoOperacaoAsaas
    situacao: 'pendente' | 'processando' | 'erro'
    erro: string | null
    created_at: string
  }

  const lotes: string[][] = []
  for (let i = 0; i < ids.length; i += 200) lotes.push(ids.slice(i, i + 200))

  const [lotesMensalidades, lotesOperacoes] = await Promise.all([
    Promise.all(
      lotes.map(async (lote) => {
        const { data } = await supabase
          .from('faturamento_mensalidades')
          .select('id, situacao, asaas_payment_id, asaas_status, invoice_url, sincronizado_em, asaas_ambiente, vencimento')
          .in('id', lote)
        return (data || []) as MensalidadeSyncRow[]
      })
    ),
    Promise.all(
      lotes.map(async (lote) => {
        const { data } = await supabase
          .from('faturamento_asaas_operacoes')
          .select('mensalidade_id, acao, situacao, erro, created_at')
          .in('mensalidade_id', lote)
          .in('situacao', ['pendente', 'processando', 'erro'])
          .order('created_at', { ascending: false })
        return (data || []) as OperacaoSyncRow[]
      })
    ),
  ])

  const mensalidades = lotesMensalidades.flat()

  const operacoesPorMensalidade = new Map<
    string,
    { acao: AcaoOperacaoAsaas; situacao: 'pendente' | 'processando' | 'erro'; erro: string | null }
  >()
  for (const op of lotesOperacoes.flat()) {
    if (!op.mensalidade_id) continue
    if (!operacoesPorMensalidade.has(op.mensalidade_id)) {
      operacoesPorMensalidade.set(op.mensalidade_id, {
        acao: op.acao,
        situacao: op.situacao,
        erro: op.erro || null,
      })
    }
  }

  for (const m of mensalidades) {
    mapa.set(
      m.id,
      derivarSincronizacaoAsaas(
        {
          situacao: m.situacao,
          asaas_payment_id: m.asaas_payment_id,
          asaas_status: m.asaas_status,
          invoice_url: m.invoice_url,
          sincronizado_em: m.sincronizado_em,
          asaas_ambiente: m.asaas_ambiente,
          vencimento: m.vencimento ? String(m.vencimento).slice(0, 10) : null,
        },
        operacoesPorMensalidade.get(m.id) || null
      )
    )
  }

  return mapa
}
