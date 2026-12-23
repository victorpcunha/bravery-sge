'use server'

import { getSupabaseAdmin } from '@/lib/auth'
import { registrarAuditoria, registrarAuditoriaAgregada } from '@/lib/auditoria'
import { validarSuperAdmin } from './auditoria'
import { obterConfigAsaas } from '@/lib/asaas'
import {
  enfileirarOperacaoAsaas,
  executarOperacaoAsaas,
  type OperacaoAsaasRow,
} from '@/lib/asaas-integracao'
import type {
  EventoWebhookComErro,
  OperacaoAsaasPendente,
  ResultadoCicloFilaAsaas,
  ResultadoEnvioAsaas,
} from '@/lib/faturamento-tipos'
import { processarEventoWebhookAsaas } from '@/lib/asaas-webhook'
import { processarFilaAsaas, varreduraEmissoesPendentes } from '@/lib/asaas-fila'

const supabase = getSupabaseAdmin()

const RECURSO_COBRANCAS = 'faturamento.cobrancas'
const RECURSO_VISAO_GERAL = 'faturamento.visao-geral'

async function exigirPermissaoAsaas(
  pessoaId: string | null | undefined,
  acao: 'visualizar' | 'criar' | 'editar'
) {
  if (!pessoaId) throw new Error('Usuário não identificado')
  const { validarPermissaoEstrita } = await import('./perfis')
  await validarPermissaoEstrita(pessoaId, RECURSO_COBRANCAS, acao)
}

async function exigirAcessoLeituraFaturamento(pessoaId: string | null | undefined) {
  if (!pessoaId) throw new Error('Usuário não identificado')
  const { validarPermissao } = await import('./perfis')
  const podeVisaoGeral = await validarPermissao(pessoaId, RECURSO_VISAO_GERAL, 'visualizar')
  const podeCobrancas = await validarPermissao(pessoaId, RECURSO_COBRANCAS, 'visualizar')
  if (!podeVisaoGeral && !podeCobrancas) {
    throw new Error('Acesso negado: permissão insuficiente')
  }
}

async function validarEscolaDoItem(pessoaId: string | null | undefined, schoolId: string) {
  if (!pessoaId) throw new Error('Usuário não identificado')
  const { validarEscolaDaPessoa } = await import('./perfis')
  await validarEscolaDaPessoa(pessoaId, schoolId)
}

type MensalidadeEnvio = {
  id: string
  plano_id: string
  competencia: string
  valor: number
  vencimento: string
  situacao: string
  asaas_payment_id: string | null
  asaas_ambiente: string | null
  asaas_status: string | null
  asaas_lock_em?: string | null
  cobranca_antecipada_id?: string | null
}

type PlanoEnvio = {
  id: string
  school_id: string
  matricula_id: string
  situacao: string | null
}

function bloqueioLockRecente(lockEm: string | null | undefined): boolean {
  if (!lockEm) return false
  const t = new Date(lockEm).getTime()
  if (Number.isNaN(t)) return false
  return Date.now() - t < 2 * 60 * 1000
}

export async function enviarMensalidadesAsaas(
  ids: string[],
  pessoaId?: string | null
): Promise<ResultadoEnvioAsaas> {
  await exigirPermissaoAsaas(pessoaId, 'criar')
  if (!ids || ids.length === 0) throw new Error('Selecione ao menos uma mensalidade')
  const selecionadas = [...new Set(ids)].slice(0, 500)

  const ignoradas: ResultadoEnvioAsaas['ignoradas'] = []
  const falhas: ResultadoEnvioAsaas['falhas'] = []
  let enviadas = 0
  let schoolAuditoria: string | null = null

  const { data: mensData } = await supabase
    .from('faturamento_mensalidades')
    .select('id, plano_id, competencia, valor, vencimento, situacao, asaas_payment_id, asaas_ambiente, asaas_status, asaas_lock_em, cobranca_antecipada_id')
    .in('id', selecionadas)
  const mensalidades = new Map<string, MensalidadeEnvio>(
    ((mensData || []) as any[]).map((m) => [m.id, m as MensalidadeEnvio])
  )

  const planoIds = [...new Set([...mensalidades.values()].map((m) => m.plano_id).filter(Boolean))]
  const planos = new Map<string, PlanoEnvio>()
  for (let i = 0; i < planoIds.length; i += 200) {
    const lote = planoIds.slice(i, i + 200)
    const { data } = await supabase
      .from('faturamento_planos')
      .select('id, school_id, matricula_id, situacao')
      .in('id', lote)
    for (const p of ((data || []) as any[])) planos.set(p.id, p as PlanoEnvio)
  }

  const matriculaIds = [
    ...new Set([...planos.values()].map((p) => p.matricula_id).filter(Boolean)),
  ]
  const nomePorMatricula = new Map<string, string>()
  if (matriculaIds.length > 0) {
    const { data: mats } = await supabase
      .from('academico_matriculas')
      .select('id, aluno:aluno_id(nome_completo)')
      .in('id', matriculaIds)
    for (const m of (mats || []) as Array<{
      id: string
      aluno?: { nome_completo?: string } | null
    }>) {
      nomePorMatricula.set(m.id, m.aluno?.nome_completo || 'Aluno')
    }
  }
  const nomes = new Map<string, string>()
  for (const [mensId, mens] of mensalidades.entries()) {
    const plano = planos.get(mens.plano_id)
    if (!plano?.matricula_id) continue
    nomes.set(mensId, nomePorMatricula.get(plano.matricula_id) || 'Aluno')
  }

  for (const id of selecionadas) {
    const nome = nomes.get(id) || 'Mensalidade'
    const mensalidade = mensalidades.get(id)
    if (!mensalidade) {
      falhas.push({
        id,
        nome,
        motivo: 'Mensalidade não encontrada',
        proximoPasso: 'Atualize a listagem e tente novamente',
      })
      continue
    }
    if (mensalidade.situacao !== 'pendente') {
      ignoradas.push({ id, nome, motivo: `Mensalidade está "${mensalidade.situacao}"` })
      continue
    }
    if (mensalidade.cobranca_antecipada_id) {
      ignoradas.push({
        id,
        nome,
        motivo: 'Mensalidade incluída em cobrança antecipada — use as ações do grupo/cartão',
      })
      continue
    }
    const plano = planos.get(mensalidade.plano_id)
    if (!plano) {
      falhas.push({
        id,
        nome,
        motivo: 'Plano de cobrança não encontrado',
        proximoPasso: 'Atualize a listagem e tente novamente',
      })
      continue
    }

    try {
      await validarEscolaDoItem(pessoaId, plano.school_id)
      if (!schoolAuditoria) schoolAuditoria = plano.school_id
    } catch {
      falhas.push({
        id,
        nome,
        motivo: 'Acesso negado para a escola desta mensalidade',
        proximoPasso: 'Selecione mensalidades da escola em que você tem permissão',
      })
      continue
    }

    let config
    try {
      config = obterConfigAsaas(plano.school_id)
    } catch (e: any) {
      falhas.push({
        id,
        nome,
        motivo: e?.message || 'Integração Asaas não configurada',
        proximoPasso: 'Configure as variáveis do Asaas no servidor',
      })
      continue
    }

    const jaEnviadaNoAmbiente =
      Boolean(mensalidade.asaas_payment_id) &&
      mensalidade.asaas_ambiente === config.ambiente &&
      mensalidade.asaas_status !== 'DELETED'
    if (jaEnviadaNoAmbiente) {
      ignoradas.push({ id, nome, motivo: 'Mensalidade já enviada ao Asaas neste ambiente' })
      continue
    }
    if (bloqueioLockRecente(mensalidade.asaas_lock_em)) {
      ignoradas.push({ id, nome, motivo: 'Mensalidade em envio por outra operação' })
      continue
    }

    try {
      const operacao = await enfileirarOperacaoAsaas({
        schoolId: plano.school_id,
        mensalidadeId: id,
        planoId: plano.id,
        ambiente: config.ambiente,
        acao: 'enviar',
        payload: {
          mensalidade_id: id,
          plano_id: plano.id,
          aluno_nome: nome,
          valor: Number(mensalidade.valor),
          vencimento: String(mensalidade.vencimento || '').slice(0, 10),
        },
      })
      const resultado = await executarOperacaoAsaas(operacao, pessoaId || null)
      if (resultado.ok) {
        enviadas += 1
      } else {
        falhas.push({
          id,
          nome,
          motivo: resultado.motivo || 'Falha ao enviar ao Asaas',
          proximoPasso: resultado.proximoPasso || 'Acione "Reprocessar sincronização"',
        })
      }
    } catch (e: any) {
      falhas.push({
        id,
        nome,
        motivo: e?.message || 'Falha ao enviar ao Asaas',
        proximoPasso: 'Acione "Reprocessar sincronização"',
      })
    }
  }

  await registrarAuditoriaAgregada({
    school_id: schoolAuditoria,
    pessoa_id: pessoaId || null,
    modulo: 'Faturamento',
    entidade: 'faturamento_mensalidades',
    resumo: { quantidade: enviadas },
    dados_novos: {
      operacao: 'envio_asaas',
      total_solicitado: selecionadas.length,
      enviadas,
      ignoradas: ignoradas.length,
      falhas: falhas.length,
    },
  })

  return { enviadas, ignoradas, falhas }
}

export async function enviarCobrancaMensalidadeAsaas(
  mensalidadeId: string,
  pessoaId?: string | null
): Promise<{ ok: boolean; motivo?: string; proximoPasso?: string }> {
  const resultado = await enviarMensalidadesAsaas([mensalidadeId], pessoaId)
  if (resultado.enviadas > 0) return { ok: true }
  if (resultado.ignoradas.length > 0) {
    return {
      ok: false,
      motivo: resultado.ignoradas[0].motivo,
      proximoPasso: 'A mensalidade não foi enviada novamente',
    }
  }
  return {
    ok: false,
    motivo: resultado.falhas[0]?.motivo || 'Falha ao enviar ao Asaas',
    proximoPasso: resultado.falhas[0]?.proximoPasso || 'Corrija o cadastro e tente novamente',
  }
}

export async function listarOperacoesPendentesAsaas(
  schoolId: string | null,
  filtros?: { anoLetivoId?: string; limite?: number },
  pessoaId?: string | null
): Promise<OperacaoAsaasPendente[]> {
  if (!schoolId) throw new Error('Selecione uma unidade escolar')
  await exigirAcessoLeituraFaturamento(pessoaId)
  await validarEscolaDoItem(pessoaId, schoolId)

  let query = supabase
    .from('faturamento_asaas_operacoes')
    .select('id, mensalidade_id, plano_id, acao, situacao, erro, tentativas, created_at, payload')
    .eq('school_id', schoolId)
    .in('situacao', ['pendente', 'erro'])
    .order('created_at', { ascending: false })
  query = query.limit(Math.min(Math.max(filtros?.limite || 100, 1), 500))

  const { data, error } = await query
  if (error) throw new Error('Não foi possível carregar as pendências de sincronização')

  const rows = (data || []) as any[]
  const nomes = await obterNomesPorOperacoes(rows)

  return rows.map((r) => ({
    id: r.id,
    mensalidade_id: r.mensalidade_id || r.payload?.mensalidade_id || null,
    aluno_nome: r.payload?.aluno_nome || nomes.get(r.id) || null,
    plano_id: r.plano_id || r.payload?.plano_id || null,
    acao: r.acao,
    situacao: r.situacao,
    erro: r.erro || null,
    tentativas: Number(r.tentativas) || 0,
    origem: r.payload?.origem === 'automatica' ? 'automatica' : 'manual',
    created_at: r.created_at,
  }))
}

async function obterNomesPorOperacoes(rows: any[]): Promise<Map<string, string>> {
  const mapa = new Map<string, string>()
  if (rows.length === 0) return mapa
  const planoIds = [...new Set(rows.map((r) => r.plano_id).filter(Boolean))]
  const payloadMensIds = rows
    .map((r) => r.mensalidade_id || r.payload?.mensalidade_id)
    .filter(Boolean)

  const planoPorMens = new Map<string, string>()
  if (payloadMensIds.length > 0) {
    const { data: mens } = await supabase
      .from('faturamento_mensalidades')
      .select('id, plano_id')
      .in('id', payloadMensIds)
    for (const m of ((mens || []) as any[])) {
      planoPorMens.set(m.id, m.plano_id)
      if (m.plano_id) planoIds.push(m.plano_id)
    }
  }
  const planosUnicos = [...new Set(planoIds)]
  if (planosUnicos.length === 0) return mapa

  const { data: planos } = await supabase
    .from('faturamento_planos')
    .select('id, matricula_id')
    .in('id', planosUnicos)
  const matriculaPorPlano = new Map<string, string>()
  const matriculaIds: string[] = []
  for (const p of ((planos || []) as any[])) {
    matriculaPorPlano.set(p.id, p.matricula_id)
    if (p.matricula_id) matriculaIds.push(p.matricula_id)
  }
  if (matriculaIds.length === 0) return mapa

  const { data: mats } = await supabase
    .from('academico_matriculas')
    .select('id, aluno:aluno_id(nome_completo)')
    .in('id', [...new Set(matriculaIds)])
  const nomePorMatricula = new Map<string, string>()
  for (const m of ((mats || []) as any[])) {
    nomePorMatricula.set(m.id, m.aluno?.nome_completo || 'Aluno')
  }

  for (const r of rows) {
    const mensId = r.mensalidade_id || r.payload?.mensalidade_id
    const planoId = r.plano_id || (mensId ? planoPorMens.get(mensId) : null) || r.payload?.plano_id
    const matId = planoId ? matriculaPorPlano.get(planoId) : null
    if (matId) mapa.set(r.id, nomePorMatricula.get(matId) || 'Aluno')
  }
  return mapa
}

async function buscarOperacaoParaReprocessar(
  alvo: { mensalidadeId?: string; operacaoId?: string }
): Promise<OperacaoAsaasRow[]> {
  if (alvo.operacaoId) {
    const { data } = await supabase
      .from('faturamento_asaas_operacoes')
      .select('*')
      .eq('id', alvo.operacaoId)
      .maybeSingle()
    return data ? [data as OperacaoAsaasRow] : []
  }
  if (alvo.mensalidadeId) {
    const { data } = await supabase
      .from('faturamento_asaas_operacoes')
      .select('*')
      .eq('mensalidade_id', alvo.mensalidadeId)
      .in('situacao', ['pendente', 'processando', 'erro'])
      .order('created_at', { ascending: false })
      .limit(10)
    if (data && data.length > 0) {
      const vistos = new Set<string>()
      return (data as OperacaoAsaasRow[]).filter((op) => {
        const chave = `${op.acao}:${op.ambiente}`
        if (vistos.has(chave)) return false
        vistos.add(chave)
        return true
      })
    }

    // Também permite reprocessar a última operação concluída em erro de referência? Busca a mais recente em erro sem vínculo
    return []
  }
  return []
}

export async function processarFilaAsaasAutomatica(
  schoolId: string | null,
  pessoaId?: string | null,
  opts?: { limite?: number; orcamentoMs?: number; varrer?: boolean }
): Promise<ResultadoCicloFilaAsaas> {
  await exigirAcessoLeituraFaturamento(pessoaId)
  if (schoolId) {
    await validarEscolaDoItem(pessoaId, schoolId)
  } else {
    const superAdmin = await validarSuperAdmin(pessoaId || '')
    if (!superAdmin) throw new Error('Acesso negado: permissão insuficiente')
  }

  let enfileiradas = 0
  if (opts?.varrer !== false) {
    try {
      const varredura = await varreduraEmissoesPendentes({
        schoolId: schoolId || undefined,
        limitePlanos: 1000,
      })
      enfileiradas = varredura.enfileiradas
    } catch {
      enfileiradas = 0
    }
  }

  const ciclo = await processarFilaAsaas({
    schoolId: schoolId || undefined,
    limiteItens: opts?.limite ?? 5,
    orcamentoMs: opts?.orcamentoMs ?? 12000,
    origemAuditoria: 'processamento_oportunista',
  })

  return {
    enfileiradas,
    processadas: ciclo.processadas,
    sucesso: ciclo.sucesso,
    falhas: ciclo.falhas,
    restantes: ciclo.restantes,
  }
}

export async function reprocessarSincronizacaoAsaas(
  alvo: { mensalidadeId?: string; operacaoId?: string },
  pessoaId?: string | null
): Promise<{ ok: boolean; motivo?: string; proximoPasso?: string; operacao?: OperacaoAsaasPendente }> {
  await exigirPermissaoAsaas(pessoaId, 'editar')
  if (!alvo.operacaoId && !alvo.mensalidadeId) {
    throw new Error('Informe a operação ou a mensalidade a reprocessar')
  }

  const operacoes = await buscarOperacaoParaReprocessar(alvo)
  if (operacoes.length === 0) {
    // Pode existir mensalidade cujo envio falhou sem operação persistida; tenta reenviar
    if (alvo.mensalidadeId) {
      return enviarCobrancaMensalidadeAsaas(alvo.mensalidadeId, pessoaId)
    }
    return { ok: false, motivo: 'Nenhuma operação pendente encontrada para reprocessar' }
  }

  let ultimo: { ok: boolean; motivo?: string; proximoPasso?: string; operacao?: OperacaoAsaasRow } | null = null
  for (const op of operacoes) {
    await validarEscolaDoItem(pessoaId, op.school_id)
    const reaberta: OperacaoAsaasRow = { ...op, situacao: 'pendente', erro: null }
    await supabase
      .from('faturamento_asaas_operacoes')
      .update({ situacao: 'pendente', erro: null, updated_at: new Date().toISOString() })
      .eq('id', op.id)
    const resultado = await executarOperacaoAsaas(reaberta, pessoaId || null)
    await registrarAuditoria({
      school_id: op.school_id,
      pessoa_id: pessoaId || null,
      modulo: 'Faturamento',
      entidade: 'faturamento_asaas_operacoes',
      entidade_id: op.id,
      registro_nome: op.payload?.aluno_nome || null,
      acao: 'editar',
      dados_novos: {
        operacao: 'reprocessar_sincronizacao_asaas',
        acao_operacao: op.acao,
        sucesso: resultado.ok,
        erro: resultado.motivo || null,
      },
    })
    ultimo = { ok: resultado.ok, motivo: resultado.motivo, proximoPasso: resultado.proximoPasso, operacao: resultado.operacao || reaberta }
    if (!resultado.ok) break
  }

  const opFinal = ultimo?.operacao || null
  return {
    ok: !!ultimo?.ok,
    motivo: ultimo?.motivo,
    proximoPasso: ultimo?.proximoPasso,
    operacao: opFinal
      ? {
          id: opFinal.id,
          mensalidade_id: opFinal.mensalidade_id,
          aluno_nome: opFinal.payload?.aluno_nome || null,
          plano_id: opFinal.plano_id,
          acao: opFinal.acao,
          situacao: opFinal.situacao as OperacaoAsaasPendente['situacao'],
          erro: opFinal.erro || null,
          tentativas: opFinal.tentativas,
          created_at: opFinal.created_at,
        }
      : undefined,
  }
}

export async function reprocessarOperacoesPendentesAsaas(
  schoolId: string | null,
  pessoaId?: string | null
): Promise<{ total: number; sucesso: number; falhas: number }> {
  if (!schoolId) throw new Error('Selecione uma unidade escolar')
  await exigirPermissaoAsaas(pessoaId, 'editar')
  await validarEscolaDoItem(pessoaId, schoolId)

  const { data } = await supabase
    .from('faturamento_asaas_operacoes')
    .select('*')
    .eq('school_id', schoolId)
    .in('situacao', ['pendente', 'erro'])
    .order('created_at', { ascending: true })
    .limit(200)
  const ops = (data || []) as OperacaoAsaasRow[]
  let sucesso = 0
  let falhas = 0
  for (const op of ops) {
    await supabase
      .from('faturamento_asaas_operacoes')
      .update({ situacao: 'pendente', erro: null, updated_at: new Date().toISOString() })
      .eq('id', op.id)
    const resultado = await executarOperacaoAsaas({ ...op, situacao: 'pendente', erro: null }, pessoaId || null)
    if (resultado.ok) sucesso += 1
    else falhas += 1
  }
  await registrarAuditoriaAgregada({
    school_id: schoolId,
    pessoa_id: pessoaId || null,
    modulo: 'Faturamento',
    entidade: 'faturamento_asaas_operacoes',
    resumo: { quantidade: ops.length },
    dados_novos: { operacao: 'reprocessar_operacoes_pendentes_asaas', total: ops.length, sucesso, falhas },
  })
  return { total: ops.length, sucesso, falhas }
}

export async function listarEventosWebhookComErro(
  schoolId: string | null,
  pessoaId?: string | null
): Promise<EventoWebhookComErro[]> {
  if (!pessoaId) throw new Error('Usuário não identificado')
  if (schoolId) {
    await exigirAcessoLeituraFaturamento(pessoaId)
    await validarEscolaDoItem(pessoaId, schoolId)
  } else {
    const superAdmin = await validarSuperAdmin(pessoaId)
    if (!superAdmin) throw new Error('Acesso negado: permissão insuficiente')
  }

  let query = supabase
    .from('faturamento_asaas_eventos_webhook')
    .select('id, asaas_event_id, evento, asaas_payment_id, erro, school_id, recebido_em')
    .eq('situacao', 'erro')
    .order('recebido_em', { ascending: false })
    .limit(100)
  query = schoolId ? query.eq('school_id', schoolId) : query.is('school_id', null)

  const { data, error } = await query
  if (error) throw new Error('Não foi possível carregar os eventos de webhook com erro')
  return (data || []) as EventoWebhookComErro[]
}

export async function reprocessarEventoWebhookAsaas(
  eventoId: string,
  pessoaId?: string | null
): Promise<{ ok: boolean; motivo?: string; proximoPasso?: string }> {
  await exigirPermissaoAsaas(pessoaId, 'editar')
  if (!eventoId) throw new Error('Evento não informado')

  const { data: evento } = await supabase
    .from('faturamento_asaas_eventos_webhook')
    .select('id, school_id, situacao, erro')
    .eq('id', eventoId)
    .maybeSingle()
  if (!evento) throw new Error('Evento de webhook não encontrado')

  if (evento.school_id) {
    await validarEscolaDoItem(pessoaId, evento.school_id)
  } else {
    const superAdmin = await validarSuperAdmin(pessoaId)
    if (!superAdmin) throw new Error('Acesso negado: permissão insuficiente')
  }

  await supabase
    .from('faturamento_asaas_eventos_webhook')
    .update({ situacao: 'recebido', erro: null, processado_em: null })
    .eq('id', evento.id)

  try {
    await processarEventoWebhookAsaas(evento.id, { forcar: true })
  } catch (e: any) {
    await registrarAuditoria({
      school_id: evento.school_id || null,
      pessoa_id: pessoaId || null,
      modulo: 'Faturamento',
      entidade: 'faturamento_asaas_eventos_webhook',
      entidade_id: evento.id,
      acao: 'editar',
      dados_novos: { operacao: 'reprocessar_evento_webhook', sucesso: false, erro: e?.message || null },
    })
    return {
      ok: false,
      motivo: e?.message || 'Erro ao reprocessar evento',
      proximoPasso: 'Verifique o payload e tente novamente',
    }
  }

  await registrarAuditoria({
    school_id: evento.school_id || null,
    pessoa_id: pessoaId || null,
    modulo: 'Faturamento',
    entidade: 'faturamento_asaas_eventos_webhook',
    entidade_id: evento.id,
    acao: 'editar',
    dados_novos: { operacao: 'reprocessar_evento_webhook', sucesso: true },
  })
  return { ok: true }
}
