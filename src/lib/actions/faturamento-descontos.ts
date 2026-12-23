'use server'

// Server Actions de desconto manual, antecipação e cobrança antecipada consolidada (spec 057).
// Helpers puros em src/lib/faturamento-descontos-calculo.ts e fila em src/lib/asaas-fila.ts.

import { getSupabaseAdmin } from '@/lib/auth'
import { registrarAuditoria } from '@/lib/auditoria'
import { obterConfigAsaas } from '@/lib/asaas'
import {
  enfileirarOperacaoAsaas,
  executarOperacaoAsaas,
  obterResponsavelFinanceiroAtivo,
  validarResponsavelParaCobranca,
} from '@/lib/asaas-integracao'
import {
  enfileirarAntecipacaoIndividual,
  processarFilaAsaas,
} from '@/lib/asaas-fila'
import {
  statusPago,
  statusPermiteAtualizarOuCancelar,
  statusProblematicoEstornoChargeback,
} from '@/lib/asaas-status'
import {
  dataDisponibilidadeEnvio,
  derivarSituacaoMensalidade,
  formatarCompetencia,
  estaProgramada,
  hojeISO,
} from '@/lib/faturamento-calculo'
import {
  descreverCobrancaConsolidada,
  distribuirDesconto,
  somarTotaisDesconto,
  sugerirVencimentoConsolidada,
  validarEntradaDesconto,
} from '@/lib/faturamento-descontos-calculo'
import { cancelarCobrancaAntecipadaInterna } from '@/lib/faturamento-grupos'
import type {
  CobrancaAntecipadaResumo,
  FormatoCobranca,
  MensalidadeElegivelAjuste,
  ModoDesconto,
  PreviaDesconto,
  ResultadoAntecipacao,
  ResultadoDesconto,
} from '@/lib/faturamento-tipos'

const supabase = getSupabaseAdmin()
const RECURSO_DESCONTOS = 'faturamento.descontos'
const RECURSO_COBRANCAS = 'faturamento.cobrancas'

const SITUACOES_GRUPO_ATIVO = ['pendente', 'preparando', 'enviada', 'erro'] as const

async function exigirPermissaoDescontos(pessoaId: string | null | undefined) {
  if (!pessoaId) throw new Error('Usuário não identificado')
  const { validarPermissaoEstrita } = await import('./perfis')
  await validarPermissaoEstrita(pessoaId, RECURSO_DESCONTOS, 'editar')
}

async function exigirLeituraCobrancas(pessoaId: string | null | undefined) {
  if (!pessoaId) throw new Error('Usuário não identificado')
  const { validarPermissao } = await import('./perfis')
  const ok = await validarPermissao(pessoaId, RECURSO_COBRANCAS, 'visualizar')
  if (!ok) throw new Error('Acesso negado: permissão insuficiente')
}

async function validarEscolaDoItem(pessoaId: string | null | undefined, schoolId: string) {
  if (!pessoaId) throw new Error('Usuário não identificado')
  const { validarEscolaDaPessoa } = await import('./perfis')
  await validarEscolaDaPessoa(pessoaId, schoolId)
}

type PlanoRow = {
  id: string
  school_id: string
  matricula_id: string
  ano_letivo_id?: string
  responsavel_id: string | null
  valor_mensalidade: number | string
  dia_vencimento: number
  mes_inicial: number
  mes_final: number
  situacao: string | null
  config_origem_id?: string | null
}

type MatriculaRow = {
  id: string
  aluno_id: string
  school_id?: string
  ativo: boolean | null
  situacao: string | null
  aluno?: { nome_completo?: string | null } | null
}

async function carregarPlano(planoId: string): Promise<PlanoRow | null> {
  const { data } = await supabase
    .from('faturamento_planos')
    .select(
      'id, school_id, matricula_id, ano_letivo_id, responsavel_id, valor_mensalidade, dia_vencimento, mes_inicial, mes_final, situacao, config_origem_id'
    )
    .eq('id', planoId)
    .maybeSingle()
  return (data as PlanoRow | null) || null
}

async function carregarMatricula(matriculaId: string): Promise<MatriculaRow | null> {
  const { data } = await supabase
    .from('academico_matriculas')
    .select('id, aluno_id, school_id, ativo, situacao, aluno:aluno_id(nome_completo)')
    .eq('id', matriculaId)
    .maybeSingle()
  return (data as unknown as MatriculaRow | null) || null
}

function mensagemErroAmigavel(err: unknown, fallback = 'Não foi possível concluir a operação'): string {
  if (err instanceof Error && err.message) return err.message
  return fallback
}

type MensalidadeDescontoRow = {
  id: string
  plano_id: string
  competencia: string
  vencimento: string
  valor: number | string
  valor_original: number | string | null
  desconto_valor: number | string | null
  desconto_percentual: number | string | null
  desconto_motivo?: string | null
  desconto_aplicado_por?: string | null
  desconto_aplicado_em?: string | null
  situacao: 'pendente' | 'pago' | 'cancelado' | 'isento'
  asaas_payment_id: string | null
  asaas_ambiente: string | null
  asaas_status: string | null
  cobranca_antecipada_id: string | null
}

const SELECT_MENSALIDADE_DESCONTO =
  'id, plano_id, competencia, vencimento, valor, valor_original, desconto_valor, desconto_percentual, desconto_motivo, desconto_aplicado_por, desconto_aplicado_em, situacao, asaas_payment_id, asaas_ambiente, asaas_status, cobranca_antecipada_id'

async function carregarMensalidadesPorIds(ids: string[]): Promise<MensalidadeDescontoRow[]> {
  const unicos = [...new Set((ids || []).filter(Boolean))]
  if (unicos.length === 0) return []
  const todas: MensalidadeDescontoRow[] = []
  for (let i = 0; i < unicos.length; i += 200) {
    const lote = unicos.slice(i, i + 200)
    const { data, error } = await supabase
      .from('faturamento_mensalidades')
      .select(SELECT_MENSALIDADE_DESCONTO)
      .in('id', lote)
    if (error) throw new Error('Não foi possível carregar as mensalidades')
    todas.push(...((data || []) as unknown as MensalidadeDescontoRow[]))
  }
  return todas
}

async function carregarGruposAtivosPorIds(
  ids: string[]
): Promise<Map<string, { id: string; situacao: string }>> {
  const unicos = [...new Set((ids || []).filter(Boolean))]
  const mapa = new Map<string, { id: string; situacao: string }>()
  if (unicos.length === 0) return mapa
  const { data } = await supabase
    .from('faturamento_cobrancas_antecipadas')
    .select('id, situacao')
    .in('id', unicos)
    .in('situacao', [...SITUACOES_GRUPO_ATIVO])
  for (const g of (data || []) as Array<{ id: string; situacao: string }>) {
    mapa.set(String(g.id), g)
  }
  return mapa
}

function motivoInelegivel(
  m: MensalidadeDescontoRow,
  grupoAtivo: { id: string; situacao: string } | undefined
): string | null {
  if (m.situacao !== 'pendente') {
    if (m.situacao === 'pago') return 'Mensalidade paga'
    if (m.situacao === 'cancelado') return 'Mensalidade cancelada'
    if (m.situacao === 'isento') return 'Mensalidade isenta'
    return `Mensalidade ${m.situacao}`
  }
  if (grupoAtivo) return 'Mensalidade incluída em cobrança antecipada'
  if (statusPago(m.asaas_status)) return 'Pagamento já confirmado no Asaas'
  if (statusProblematicoEstornoChargeback(m.asaas_status)) {
    return 'Cobrança com estorno/chargeback em análise'
  }
  return null
}

export async function listarMensalidadesElegiveisAjuste(
  planoId: string,
  pessoaId?: string | null
): Promise<{
  plano: {
    id: string
    school_id: string
    aluno_nome: string
    responsavel_id: string | null
    valor_mensalidade: number
    situacao: string
  }
  mensalidades: MensalidadeElegivelAjuste[]
}> {
  await exigirLeituraCobrancas(pessoaId)
  if (!planoId) throw new Error('Plano não informado')
  const plano = await carregarPlano(planoId)
  if (!plano) throw new Error('Plano de cobrança não encontrado')
  await validarEscolaDoItem(pessoaId, plano.school_id)
  if (plano.situacao !== 'ativo') {
    throw new Error('Plano de cobrança não está ativo')
  }

  const matricula = await carregarMatricula(plano.matricula_id)
  if (!matricula) throw new Error('Matrícula do plano não encontrada')

  const { data, error } = await supabase
    .from('faturamento_mensalidades')
    .select(SELECT_MENSALIDADE_DESCONTO)
    .eq('plano_id', planoId)
    .order('competencia', { ascending: true })
  if (error) throw new Error('Não foi possível carregar as mensalidades do plano')
  const mensalidades = (data || []) as unknown as MensalidadeDescontoRow[]

  const grupos = await carregarGruposAtivosPorIds(
    mensalidades.map((m) => m.cobranca_antecipada_id || '').filter(Boolean)
  )
  const hoje = hojeISO()

  const lista: MensalidadeElegivelAjuste[] = mensalidades.map((m) => {
    const vencimento = String(m.vencimento || '').slice(0, 10)
    const competencia = String(m.competencia || '').slice(0, 10)
    const grupo = m.cobranca_antecipada_id ? grupos.get(m.cobranca_antecipada_id) : undefined
    const motivo = motivoInelegivel(m, grupo)
    const programada =
      m.situacao === 'pendente' &&
      !grupo &&
      !m.asaas_payment_id &&
      estaProgramada(vencimento, hoje)
    return {
      id: m.id,
      competencia,
      vencimento,
      valor: Number(m.valor) || 0,
      valor_original:
        m.valor_original === null || m.valor_original === undefined
          ? null
          : Number(m.valor_original) || 0,
      desconto_valor: Number(m.desconto_valor) || 0,
      situacao: m.situacao,
      derivada: derivarSituacaoMensalidade(m.situacao, vencimento, hoje),
      programada,
      disponivel_em: programada ? dataDisponibilidadeEnvio(vencimento) : null,
      elegivel_desconto: motivo === null,
      motivo_inelegivel: motivo,
      cobranca_antecipada_id: grupo ? m.cobranca_antecipada_id : null,
    }
  })

  return {
    plano: {
      id: plano.id,
      school_id: plano.school_id,
      aluno_nome: matricula.aluno?.nome_completo || 'Aluno',
      responsavel_id: plano.responsavel_id,
      valor_mensalidade: Number(plano.valor_mensalidade) || 0,
      situacao: String(plano.situacao || 'ativo'),
    },
    mensalidades: lista,
  }
}

export async function anteciparMensalidades(input: {
  schoolId: string
  mensalidadeIds: string[]
  pessoaId?: string | null
}): Promise<ResultadoAntecipacao> {
  await exigirPermissaoDescontos(input.pessoaId)
  if (!input.schoolId) throw new Error('Selecione uma unidade escolar')
  await validarEscolaDoItem(input.pessoaId, input.schoolId)
  const ids = [...new Set((input.mensalidadeIds || []).filter(Boolean))]
  if (ids.length === 0) throw new Error('Selecione ao menos uma mensalidade')

  const mensalidades = await carregarMensalidadesPorIds(ids)
  if (mensalidades.length === 0) throw new Error('Mensalidades não encontradas')

  const planoIds = [...new Set(mensalidades.map((m) => m.plano_id))]
  const planos = new Map<string, PlanoRow>()
  for (const pid of planoIds) {
    const p = await carregarPlano(pid)
    if (p) planos.set(pid, p)
  }

  const grupos = await carregarGruposAtivosPorIds(
    mensalidades.map((m) => m.cobranca_antecipada_id || '').filter(Boolean)
  )

  let ambiente: 'sandbox' | 'producao' | null = null
  try {
    ambiente = obterConfigAsaas(input.schoolId).ambiente
  } catch {
    ambiente = null
  }

  const itens: ResultadoAntecipacao['itens'] = []
  const porPlano = new Map<string, { competencias: string[]; ok: boolean }>()

  for (const id of ids) {
    const m = mensalidades.find((x) => x.id === id)
    const registrar = (ok: boolean) => {
      const pid = m?.plano_id || ''
      const atual = porPlano.get(pid) || { competencias: [], ok: true }
      if (m) atual.competencias.push(String(m.competencia || '').slice(0, 10))
      atual.ok = atual.ok && ok
      porPlano.set(pid, atual)
    }

    if (!m) {
      itens.push({
        mensalidade_id: id,
        ok: false,
        estado: 'erro',
        invoice_url: null,
        motivo: 'Mensalidade não encontrada',
        proximoPasso: 'Atualize a listagem e tente novamente',
      })
      continue
    }
    const plano = planos.get(m.plano_id)
    if (!plano) {
      registrar(false)
      itens.push({
        mensalidade_id: id,
        ok: false,
        estado: 'erro',
        invoice_url: null,
        motivo: 'Plano de cobrança não encontrado',
      })
      continue
    }
    if (plano.school_id !== input.schoolId) {
      registrar(false)
      itens.push({
        mensalidade_id: id,
        ok: false,
        estado: 'erro',
        invoice_url: null,
        motivo: 'Mensalidade pertence a outra unidade escolar',
      })
      continue
    }
    if (plano.situacao !== 'ativo') {
      registrar(false)
      itens.push({
        mensalidade_id: id,
        ok: false,
        estado: 'erro',
        invoice_url: null,
        motivo: 'Plano de cobrança não está ativo',
      })
      continue
    }
    if (m.situacao !== 'pendente') {
      registrar(false)
      itens.push({
        mensalidade_id: id,
        ok: false,
        estado: 'erro',
        invoice_url: null,
        motivo: `Mensalidade está "${m.situacao}"`,
      })
      continue
    }
    if (m.cobranca_antecipada_id && grupos.has(m.cobranca_antecipada_id)) {
      registrar(false)
      itens.push({
        mensalidade_id: id,
        ok: false,
        estado: 'erro',
        invoice_url: null,
        motivo: 'Mensalidade já está em cobrança antecipada',
      })
      continue
    }
    if (!ambiente) {
      registrar(false)
      itens.push({
        mensalidade_id: id,
        ok: false,
        estado: 'erro',
        invoice_url: null,
        motivo: 'Integração Asaas não configurada para esta unidade',
        proximoPasso: 'Configure as variáveis do Asaas no servidor',
      })
      continue
    }
    if (
      m.asaas_payment_id &&
      m.asaas_ambiente === ambiente &&
      m.asaas_status !== 'DELETED'
    ) {
      registrar(false)
      itens.push({
        mensalidade_id: id,
        ok: false,
        estado: 'erro',
        invoice_url: null,
        motivo: 'Mensalidade já enviada ao Asaas neste ambiente',
      })
      continue
    }

    const matricula = await carregarMatricula(plano.matricula_id)
    const responsavel = matricula?.aluno_id
      ? await obterResponsavelFinanceiroAtivo(matricula.aluno_id)
      : null
    const validacao = validarResponsavelParaCobranca(responsavel)
    if (!validacao.ok) {
      registrar(false)
      itens.push({
        mensalidade_id: id,
        ok: false,
        estado: 'erro',
        invoice_url: null,
        motivo: validacao.motivo || 'Responsável financeiro inválido',
        proximoPasso: validacao.proximoPasso,
      })
      continue
    }

    try {
      const enfileirado = await enfileirarAntecipacaoIndividual({
        schoolId: input.schoolId,
        mensalidadeIds: [id],
        pessoaId: input.pessoaId,
        origemAuditoria: 'antecipacao_manual',
      })
      if (enfileirado.enfileiradas > 0) {
        await processarFilaAsaas({
          schoolId: input.schoolId,
          apenasMensalidadeId: id,
          limiteItens: 1,
          orcamentoMs: 15000,
          origemAuditoria: 'antecipacao_manual',
        })
      }

      const { data: atual } = await supabase
        .from('faturamento_mensalidades')
        .select('situacao, invoice_url, asaas_payment_id, asaas_status')
        .eq('id', id)
        .maybeSingle()
      const row = atual as {
        situacao: string
        invoice_url: string | null
        asaas_payment_id: string | null
        asaas_status: string | null
      } | null

      if (row?.invoice_url || row?.asaas_payment_id) {
        registrar(true)
        itens.push({
          mensalidade_id: id,
          ok: true,
          estado: 'enviada',
          invoice_url: row.invoice_url || null,
        })
      } else {
        const { data: opErro } = await supabase
          .from('faturamento_asaas_operacoes')
          .select('erro, situacao')
          .eq('mensalidade_id', id)
          .eq('acao', 'enviar')
          .eq('ambiente', ambiente)
          .eq('situacao', 'erro')
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle()
        if (opErro?.situacao === 'erro') {
          registrar(false)
          itens.push({
            mensalidade_id: id,
            ok: false,
            estado: 'erro',
            invoice_url: null,
            motivo: String(opErro.erro || 'Falha ao enviar ao Asaas'),
            proximoPasso: 'Acione "Reprocessar sincronização" em Cobranças',
          })
        } else {
          registrar(true)
          itens.push({
            mensalidade_id: id,
            ok: true,
            estado: 'preparando',
            invoice_url: null,
          })
        }
      }
    } catch (e) {
      registrar(false)
      itens.push({
        mensalidade_id: id,
        ok: false,
        estado: 'erro',
        invoice_url: null,
        motivo: mensagemErroAmigavel(e, 'Falha ao antecipar cobrança'),
        proximoPasso: 'Tente novamente em instantes',
      })
    }
  }

  for (const [pid, info] of porPlano.entries()) {
    const plano = planos.get(pid)
    if (!plano) continue
    try {
      const matricula = await carregarMatricula(plano.matricula_id)
      await registrarAuditoria({
        school_id: plano.school_id,
        pessoa_id: input.pessoaId || null,
        modulo: 'Faturamento',
        entidade: 'faturamento_planos',
        entidade_id: pid,
        registro_nome: matricula?.aluno?.nome_completo || null,
        acao: 'editar',
        dados_novos: {
          operacao: 'antecipacao_cobranca',
          competencias: info.competencias,
          resultado: info.ok ? 'sucesso' : 'parcial_ou_erro',
        },
      })
    } catch {
      // Auditoria best-effort
    }
  }

  return { ok: itens.every((i) => i.ok), itens }
}

// ------- Desconto manual (formato mensal) e cobrança antecipada consolidada -------

function agoraISO(): string {
  return new Date().toISOString()
}

function validarMotivo(motivo: string | null | undefined): string {
  const texto = String(motivo || '').trim()
  if (texto.length < 3) throw new Error('Informe o motivo (mínimo de 3 caracteres)')
  return texto
}

function validarVencimentoConsolidada(vencimento: string, hoje: string): string {
  const data = String(vencimento || '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) throw new Error('Informe um vencimento válido')
  if (data < hoje) throw new Error('Vencimento não pode ser anterior à data atual')
  return data
}

async function carregarNomeEscola(schoolId: string): Promise<string> {
  const { data } = await supabase
    .from('schools')
    .select('nome_escola')
    .eq('id', schoolId)
    .maybeSingle()
  return (data as { nome_escola?: string | null } | null)?.nome_escola || 'Escola'
}

type ContextoPlanoCompleto = {
  plano: PlanoRow
  matricula: MatriculaRow | null
  alunoId: string
  alunoNome: string
  escolaNome: string
}

async function carregarContextoPlanoCompleto(
  plano: PlanoRow
): Promise<ContextoPlanoCompleto> {
  const matricula = await carregarMatricula(plano.matricula_id)
  const escolaNome = await carregarNomeEscola(plano.school_id)
  return {
    plano,
    matricula,
    alunoId: matricula?.aluno_id || '',
    alunoNome: matricula?.aluno?.nome_completo || 'Aluno',
    escolaNome,
  }
}

async function selecionarMensalidadesElegiveisDesconto(input: {
  planoId: string
  schoolId: string
  mensalidadeIds: string[]
  exigirMotivo?: boolean
}): Promise<{
  plano: PlanoRow
  mensalidades: MensalidadeDescontoRow[]
}> {
  if (!input.planoId) throw new Error('Plano não informado')
  const plano = await carregarPlano(input.planoId)
  if (!plano) throw new Error('Plano de cobrança não encontrado')
  if (plano.school_id !== input.schoolId) {
    throw new Error('Plano de cobrança pertence a outra unidade escolar')
  }
  if (plano.situacao !== 'ativo') throw new Error('Plano de cobrança não está ativo')

  const ids = [...new Set((input.mensalidadeIds || []).filter(Boolean))]
  if (ids.length === 0) throw new Error('Selecione ao menos uma mensalidade')
  const mensalidades = await carregarMensalidadesPorIds(ids)
  if (mensalidades.length !== ids.length) {
    throw new Error('Alguma mensalidade selecionada não foi encontrada')
  }
  for (const m of mensalidades) {
    if (m.plano_id !== plano.id) {
      throw new Error('Todas as mensalidades devem pertencer ao mesmo plano de cobrança')
    }
  }

  const grupos = await carregarGruposAtivosPorIds(
    mensalidades.map((m) => m.cobranca_antecipada_id || '').filter(Boolean)
  )
  for (const m of mensalidades) {
    const grupo = m.cobranca_antecipada_id
      ? grupos.get(m.cobranca_antecipada_id)
      : undefined
    const motivo = motivoInelegivel(m, grupo)
    if (motivo) {
      const comp = formatarCompetencia(String(m.competencia || '').slice(0, 10))
      throw new Error(`Mensalidade ${comp} não está elegível: ${motivo.toLowerCase()}`)
    }
  }

  mensalidades.sort((a, b) =>
    String(a.competencia || '').localeCompare(String(b.competencia || ''))
  )
  return { plano, mensalidades }
}

function baseOriginalMensalidade(m: MensalidadeDescontoRow): number {
  if (m.valor_original !== null && m.valor_original !== undefined) {
    return Number(m.valor_original) || 0
  }
  return Number(m.valor) || 0
}

export async function previsualizarDesconto(input: {
  schoolId: string
  planoId: string
  mensalidadeIds: string[]
  modo: ModoDesconto
  valor: number
  formato: FormatoCobranca
  vencimentoConsolidada?: string | null
  pessoaId?: string | null
}): Promise<PreviaDesconto> {
  await exigirPermissaoDescontos(input.pessoaId)
  if (!input.schoolId) throw new Error('Selecione uma unidade escolar')
  await validarEscolaDoItem(input.pessoaId, input.schoolId)
  const { mensalidades } = await selecionarMensalidadesElegiveisDesconto({
    planoId: input.planoId,
    schoolId: input.schoolId,
    mensalidadeIds: input.mensalidadeIds,
  })

  const itensBase = mensalidades.map((m) => ({
    id: m.id,
    valor: baseOriginalMensalidade(m),
  }))
  const erroValidacao = validarEntradaDesconto({
    itens: itensBase,
    modo: input.modo,
    valor: input.valor,
  })
  if (erroValidacao) throw new Error(erroValidacao)

  const distribuicao = distribuirDesconto({
    itens: itensBase,
    modo: input.modo,
    valor: input.valor,
  })
  const totais = somarTotaisDesconto(distribuicao)
  const porId = new Map(mensalidades.map((m) => [m.id, m]))
  const hoje = hojeISO()
  let vencimentoSugerido: string | null = null
  if (input.formato === 'consolidada') {
    vencimentoSugerido = sugerirVencimentoConsolidada(
      mensalidades.map((m) => String(m.vencimento || '').slice(0, 10)),
      hoje
    )
    if (input.vencimentoConsolidada) {
      validarVencimentoConsolidada(input.vencimentoConsolidada, hoje)
    }
  }

  return {
    total_original: totais.totalOriginal,
    desconto_total: totais.descontoTotal,
    total_final: totais.totalFinal,
    itens: distribuicao.map((d) => {
      const m = porId.get(d.id)
      return {
        mensalidade_id: d.id,
        competencia: String(m?.competencia || '').slice(0, 10),
        valor_original: d.valorOriginal,
        desconto_valor: d.descontoValor,
        valor_final: d.valorFinal,
        percentual: d.percentual,
      }
    }),
    vencimento_sugerido: vencimentoSugerido,
  }
}

type FalhaSincronizacao = { mensalidade_id: string; motivo: string }

async function sincronizarAtualizacaoExternaMensalidade(input: {
  schoolId: string
  planoId: string
  mensalidade: MensalidadeDescontoRow
  valor: number
  vencimento: string
  competencia: string
  alunoNome: string
  escolaNome: string
  pessoaId?: string | null
  ambiente: 'sandbox' | 'producao' | null
}): Promise<FalhaSincronizacao | null> {
  const m = input.mensalidade
  if (!m.asaas_payment_id) return null
  if (!statusPermiteAtualizarOuCancelar(m.asaas_status)) return null
  if (m.asaas_status === 'DELETED') return null
  if (!input.ambiente) {
    return {
      mensalidade_id: m.id,
      motivo: 'Integração Asaas não configurada para atualizar a fatura',
    }
  }
  if (m.asaas_ambiente && m.asaas_ambiente !== input.ambiente) return null

  const descricao = `Mensalidade ${formatarCompetencia(input.competencia)} - ${input.escolaNome} - ${input.alunoNome}`
  try {
    const operacao = await enfileirarOperacaoAsaas({
      schoolId: input.schoolId,
      mensalidadeId: m.id,
      planoId: input.planoId,
      ambiente: input.ambiente,
      acao: 'atualizar',
      payload: {
        mensalidade_id: m.id,
        plano_id: input.planoId,
        asaas_payment_id: m.asaas_payment_id,
        billing_type: 'UNDEFINED',
        value: input.valor,
        due_date: input.vencimento,
        description: descricao,
      },
    })
    const resultado = await executarOperacaoAsaas(operacao, input.pessoaId || null)
    if (!resultado.ok) {
      return {
        mensalidade_id: m.id,
        motivo: resultado.motivo || 'Falha ao atualizar a cobrança no Asaas',
      }
    }
    return null
  } catch (e) {
    return {
      mensalidade_id: m.id,
      motivo: mensagemErroAmigavel(e, 'Falha ao atualizar a cobrança no Asaas'),
    }
  }
}

async function aplicarDescontoMensalInterno(input: {
  schoolId: string
  planoId: string
  mensalidadeIds: string[]
  modo: ModoDesconto
  valor: number
  motivo: string
  pessoaId?: string | null
}): Promise<ResultadoDesconto> {
  const motivo = validarMotivo(input.motivo)
  const { plano, mensalidades } = await selecionarMensalidadesElegiveisDesconto({
    planoId: input.planoId,
    schoolId: input.schoolId,
    mensalidadeIds: input.mensalidadeIds,
  })
  const ctx = await carregarContextoPlanoCompleto(plano)

  const itensBase = mensalidades.map((m) => ({
    id: m.id,
    valor: baseOriginalMensalidade(m),
  }))
  const erroValidacao = validarEntradaDesconto({
    itens: itensBase,
    modo: input.modo,
    valor: input.valor,
  })
  if (erroValidacao) throw new Error(erroValidacao)

  const distribuicao = distribuirDesconto({
    itens: itensBase,
    modo: input.modo,
    valor: input.valor,
  })
  const totais = somarTotaisDesconto(distribuicao)
  const porId = new Map(mensalidades.map((m) => [m.id, m]))

  let ambiente: 'sandbox' | 'producao' | null = null
  try {
    ambiente = obterConfigAsaas(input.schoolId).ambiente
  } catch {
    ambiente = null
  }

  const agora = agoraISO()
  for (const item of distribuicao) {
    const m = porId.get(item.id)
    if (!m) continue
    const patch = {
      valor_original: item.valorOriginal,
      desconto_valor: item.descontoValor,
      desconto_percentual: input.modo === 'percentual' ? input.valor : null,
      valor: item.valorFinal,
      desconto_motivo: motivo,
      desconto_aplicado_por: input.pessoaId || null,
      desconto_aplicado_em: agora,
    }
    const { error } = await supabase
      .from('faturamento_mensalidades')
      .update(patch)
      .eq('id', item.id)
      .eq('situacao', 'pendente')
    if (error) throw new Error('Não foi possível salvar o desconto nas mensalidades')
  }

  const falhas: FalhaSincronizacao[] = []
  for (const item of distribuicao) {
    const m = porId.get(item.id)
    if (!m) continue
    const falha = await sincronizarAtualizacaoExternaMensalidade({
      schoolId: input.schoolId,
      planoId: plano.id,
      mensalidade: m,
      valor: item.valorFinal,
      vencimento: String(m.vencimento || '').slice(0, 10),
      competencia: String(m.competencia || '').slice(0, 10),
      alunoNome: ctx.alunoNome,
      escolaNome: ctx.escolaNome,
      pessoaId: input.pessoaId,
      ambiente,
    })
    if (falha) falhas.push(falha)
  }

  try {
    await registrarAuditoria({
      school_id: input.schoolId,
      pessoa_id: input.pessoaId || null,
      modulo: 'Faturamento',
      entidade: 'faturamento_planos',
      entidade_id: plano.id,
      registro_nome: ctx.alunoNome,
      acao: 'editar',
      dados_novos: {
        operacao: 'desconto_aplicado',
        formato: 'mensal',
        modo: input.modo,
        valor_informado: Number(input.valor),
        percentual: input.modo === 'percentual' ? input.valor : null,
        competencias: distribuicao.map((d) =>
          String(porId.get(d.id)?.competencia || '').slice(0, 10)
        ),
        valor_original_total: totais.totalOriginal,
        desconto_valor_total: totais.descontoTotal,
        valor_final_total: totais.totalFinal,
        motivo,
        falhas_sincronizacao: falhas,
      },
    })
  } catch {
    // Auditoria best-effort
  }

  return {
    ok: true,
    formato: 'mensal',
    atualizadas: distribuicao.length,
    desconto_total: totais.descontoTotal,
    valor_final_total: totais.totalFinal,
    falhas_sincronizacao: falhas,
  }
}

export async function aplicarDesconto(input: {
  schoolId: string
  planoId: string
  mensalidadeIds: string[]
  modo: ModoDesconto
  valor: number
  motivo: string
  formato: FormatoCobranca
  vencimentoConsolidada?: string | null
  pessoaId?: string | null
}): Promise<ResultadoDesconto> {
  await exigirPermissaoDescontos(input.pessoaId)
  if (!input.schoolId) throw new Error('Selecione uma unidade escolar')
  await validarEscolaDoItem(input.pessoaId, input.schoolId)
  const motivo = validarMotivo(input.motivo)

  if (input.formato === 'consolidada') {
    const r = await criarCobrancaAntecipadaInterna({
      schoolId: input.schoolId,
      planoId: input.planoId,
      mensalidadeIds: input.mensalidadeIds,
      desconto: { modo: input.modo, valor: input.valor },
      motivo,
      vencimento: input.vencimentoConsolidada || null,
      pessoaId: input.pessoaId,
    })
    return {
      ok: r.ok,
      formato: 'consolidada',
      atualizadas: r.cobranca.quantidade_mensalidades,
      desconto_total: r.cobranca.desconto_valor,
      valor_final_total: r.cobranca.valor_final,
      falhas_sincronizacao: [],
      cobranca: r.cobranca,
      erro: r.erro,
    }
  }

  return aplicarDescontoMensalInterno({
    schoolId: input.schoolId,
    planoId: input.planoId,
    mensalidadeIds: input.mensalidadeIds,
    modo: input.modo,
    valor: input.valor,
    motivo,
    pessoaId: input.pessoaId,
  })
}

export async function removerDesconto(input: {
  schoolId: string
  planoId: string
  mensalidadeIds: string[]
  motivo: string
  pessoaId?: string | null
}): Promise<{ removidas: number; falhas_sincronizacao: FalhaSincronizacao[] }> {
  await exigirPermissaoDescontos(input.pessoaId)
  if (!input.schoolId) throw new Error('Selecione uma unidade escolar')
  await validarEscolaDoItem(input.pessoaId, input.schoolId)
  const motivo = validarMotivo(input.motivo)
  const { plano, mensalidades } = await selecionarMensalidadesElegiveisDesconto({
    planoId: input.planoId,
    schoolId: input.schoolId,
    mensalidadeIds: input.mensalidadeIds,
  })
  for (const m of mensalidades) {
    if (!(Number(m.desconto_valor) > 0) && m.valor_original === null) {
      const comp = formatarCompetencia(String(m.competencia || '').slice(0, 10))
      throw new Error(`Mensalidade ${comp} não possui desconto aplicado`)
    }
  }
  const ctx = await carregarContextoPlanoCompleto(plano)

  let ambiente: 'sandbox' | 'producao' | null = null
  try {
    ambiente = obterConfigAsaas(input.schoolId).ambiente
  } catch {
    ambiente = null
  }

  const agora = agoraISO()
  const restauros: Array<{ m: MensalidadeDescontoRow; valorOriginal: number; valorAnterior: number }> = []
  for (const m of mensalidades) {
    const valorOriginal = baseOriginalMensalidade(m)
    const valorAnterior = Number(m.valor) || 0
    const { error } = await supabase
      .from('faturamento_mensalidades')
      .update({
        valor: valorOriginal,
        valor_original: null,
        desconto_valor: 0,
        desconto_percentual: null,
        desconto_motivo: null,
        desconto_aplicado_por: null,
        desconto_aplicado_em: null,
      })
      .eq('id', m.id)
      .eq('situacao', 'pendente')
    if (error) throw new Error('Não foi possível remover o desconto das mensalidades')
    restauros.push({ m, valorOriginal, valorAnterior })
  }

  const falhas: FalhaSincronizacao[] = []
  for (const r of restauros) {
    const falha = await sincronizarAtualizacaoExternaMensalidade({
      schoolId: input.schoolId,
      planoId: plano.id,
      mensalidade: r.m,
      valor: r.valorOriginal,
      vencimento: String(r.m.vencimento || '').slice(0, 10),
      competencia: String(r.m.competencia || '').slice(0, 10),
      alunoNome: ctx.alunoNome,
      escolaNome: ctx.escolaNome,
      pessoaId: input.pessoaId,
      ambiente,
    })
    if (falha) falhas.push(falha)
  }

  try {
    await registrarAuditoria({
      school_id: input.schoolId,
      pessoa_id: input.pessoaId || null,
      modulo: 'Faturamento',
      entidade: 'faturamento_planos',
      entidade_id: plano.id,
      registro_nome: ctx.alunoNome,
      acao: 'editar',
      dados_novos: {
        operacao: 'desconto_removido',
        competencias: restauros.map((r) => String(r.m.competencia || '').slice(0, 10)),
        valores_originais: restauros.map((r) => ({
          mensalidade_id: r.m.id,
          valor_anterior: r.valorAnterior,
          valor_restaurado: r.valorOriginal,
          desconto_anterior: Number(r.m.desconto_valor) || 0,
        })),
        motivo,
        falhas_sincronizacao: falhas,
      },
    })
  } catch {
    // Auditoria best-effort
  }

  return { removidas: restauros.length, falhas_sincronizacao: falhas }
}

function mapearGrupoResumo(
  g: Record<string, unknown>,
  criadoPorNome: string | null = null
): CobrancaAntecipadaResumo {
  return {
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
    motivo: String(g.motivo || ''),
    situacao: g.situacao as CobrancaAntecipadaResumo['situacao'],
    asaas_status: (g.asaas_status as string | null) ?? null,
    invoice_url: (g.invoice_url as string | null) ?? null,
    erro: (g.erro as string | null) ?? null,
    criado_por_nome: criadoPorNome,
    created_at: String(g.created_at || ''),
  }
}

async function carregarGrupoPorId(
  id: string
): Promise<Record<string, unknown> | null> {
  const { data } = await supabase
    .from('faturamento_cobrancas_antecipadas')
    .select('*')
    .eq('id', id)
    .maybeSingle()
  return (data as Record<string, unknown> | null) || null
}

async function nomePessoaPorId(id: string | null | undefined): Promise<string | null> {
  if (!id) return null
  const { data } = await supabase
    .from('people')
    .select('nome_completo')
    .eq('id', id)
    .maybeSingle()
  return (data as { nome_completo?: string | null } | null)?.nome_completo || null
}

async function fecharOperacoesEnvioIndividuais(mensalidadeIds: string[], agora: string) {
  if (mensalidadeIds.length === 0) return
  await supabase
    .from('faturamento_asaas_operacoes')
    .update({
      situacao: 'concluida',
      erro: null,
      processado_em: agora,
      updated_at: agora,
    })
    .in('mensalidade_id', mensalidadeIds)
    .eq('acao', 'enviar')
    .in('situacao', ['pendente', 'processando'])
}

async function criarCobrancaAntecipadaInterna(input: {
  schoolId: string
  planoId: string
  mensalidadeIds: string[]
  desconto: { modo: ModoDesconto; valor: number } | null
  motivo: string
  vencimento?: string | null
  pessoaId?: string | null
}): Promise<{ ok: boolean; cobranca: CobrancaAntecipadaResumo; erro?: string }> {
  const motivo = validarMotivo(input.motivo)
  const { plano, mensalidades } = await selecionarMensalidadesElegiveisDesconto({
    planoId: input.planoId,
    schoolId: input.schoolId,
    mensalidadeIds: input.mensalidadeIds,
  })
  const ctx = await carregarContextoPlanoCompleto(plano)
  const hoje = hojeISO()

  let ambiente: 'sandbox' | 'producao' | null = null
  try {
    ambiente = obterConfigAsaas(input.schoolId).ambiente
  } catch {
    ambiente = null
  }
  if (!ambiente) throw new Error('Integração Asaas não configurada para esta unidade escolar')

  let itensBase: Array<{ id: string; valor: number }>
  let distribuicao: ReturnType<typeof distribuirDesconto>
  let totais: ReturnType<typeof somarTotaisDesconto>
  let percentualGrupo: number | null = null
  let aplicarNovoDesconto = false

  if (input.desconto) {
    aplicarNovoDesconto = true
    itensBase = mensalidades.map((m) => ({
      id: m.id,
      valor: baseOriginalMensalidade(m),
    }))
    const erroValidacao = validarEntradaDesconto({
      itens: itensBase,
      modo: input.desconto.modo,
      valor: input.desconto.valor,
    })
    if (erroValidacao) throw new Error(erroValidacao)
    distribuicao = distribuirDesconto({
      itens: itensBase,
      modo: input.desconto.modo,
      valor: input.desconto.valor,
    })
    totais = somarTotaisDesconto(distribuicao)
    percentualGrupo = input.desconto.modo === 'percentual' ? Number(input.desconto.valor) : null
  } else {
    itensBase = mensalidades.map((m) => ({ id: m.id, valor: baseOriginalMensalidade(m) }))
    distribuicao = mensalidades.map((m) => {
      const original = baseOriginalMensalidade(m)
      const final = Number(m.valor) || 0
      const desc = Math.max(0, Math.round((original - final) * 100) / 100)
      return {
        id: m.id,
        valorOriginal: original,
        descontoValor: desc,
        valorFinal: final,
        percentual: null,
      }
    })
    const totalOriginal = Math.round(distribuicao.reduce((s, d) => s + d.valorOriginal, 0) * 100) / 100
    const totalFinal = Math.round(distribuicao.reduce((s, d) => s + d.valorFinal, 0) * 100) / 100
    const totalDesconto = Math.round((totalOriginal - totalFinal) * 100) / 100
    totais = { totalOriginal, descontoTotal: totalDesconto, totalFinal }
  }

  const vencimentos = mensalidades.map((m) => String(m.vencimento || '').slice(0, 10))
  const vencimento = input.vencimento
    ? validarVencimentoConsolidada(input.vencimento, hoje)
    : sugerirVencimentoConsolidada(vencimentos, hoje)

  // 1. Cancela cobranças individuais pendentes dos meses selecionados antes de consolidar
  for (const m of mensalidades) {
    if (!m.asaas_payment_id) continue
    if (!statusPermiteAtualizarOuCancelar(m.asaas_status) || m.asaas_status === 'DELETED') continue
    if (m.asaas_ambiente && m.asaas_ambiente !== ambiente) continue
    try {
      const opCancel = await enfileirarOperacaoAsaas({
        schoolId: input.schoolId,
        mensalidadeId: m.id,
        planoId: plano.id,
        ambiente,
        acao: 'cancelar',
        payload: {
          mensalidade_id: m.id,
          plano_id: plano.id,
          asaas_payment_id: m.asaas_payment_id,
          aluno_nome: ctx.alunoNome,
          motivo: 'antecipacao_bloco',
        },
      })
      const resultado = await executarOperacaoAsaas(opCancel, input.pessoaId || null)
      if (!resultado.ok) {
        throw new Error(
          `Não foi possível cancelar a fatura individual de ${formatarCompetencia(
            String(m.competencia || '').slice(0, 10)
          )}: ${resultado.motivo || 'falha no Asaas'}`
        )
      }
    } catch (e) {
      if (e instanceof Error && /Não foi possível cancelar/.test(e.message)) throw e
      throw new Error(
        `Não foi possível cancelar a fatura individual de ${formatarCompetencia(
          String(m.competencia || '').slice(0, 10)
        )}: ${mensagemErroAmigavel(e, 'falha no Asaas')}`
      )
    }
  }
  const agoraCancel = agoraISO()
  await fecharOperacoesEnvioIndividuais(
    mensalidades.map((m) => m.id),
    agoraCancel
  )

  // 2. Cria o grupo (snapshot) e vincula os meses
  const responsavelPlano =
    plano.responsavel_id ||
    (ctx.alunoId ? (await obterResponsavelFinanceiroAtivo(ctx.alunoId))?.id || null : null)

  const { data: grupoRaw, error: erroGrupo } = await supabase
    .from('faturamento_cobrancas_antecipadas')
    .insert({
      school_id: input.schoolId,
      plano_id: plano.id,
      responsavel_id: responsavelPlano,
      valor_original: totais.totalOriginal,
      desconto_valor: totais.descontoTotal,
      desconto_percentual: percentualGrupo,
      valor_final: totais.totalFinal,
      quantidade_mensalidades: mensalidades.length,
      competencia_inicial: String(mensalidades[0].competencia || '').slice(0, 10),
      competencia_final: String(mensalidades[mensalidades.length - 1].competencia || '').slice(0, 10),
      vencimento,
      motivo,
      situacao: 'pendente',
      criado_por: input.pessoaId || null,
    })
    .select('*')
    .single()
  if (erroGrupo || !grupoRaw) {
    throw new Error('Não foi possível criar a cobrança antecipada')
  }
  const grupo = grupoRaw as Record<string, unknown>
  const grupoId = String(grupo.id)
  const agora = agoraISO()

  try {
    const porId = new Map(mensalidades.map((m) => [m.id, m]))
    for (const item of distribuicao) {
      const m = porId.get(item.id)
      if (!m) continue
      const patch: Record<string, unknown> = { cobranca_antecipada_id: grupoId }
      if (aplicarNovoDesconto) {
        patch.valor_original = item.valorOriginal
        patch.desconto_valor = item.descontoValor
        patch.desconto_percentual =
          input.desconto?.modo === 'percentual' ? Number(input.desconto.valor) : null
        patch.valor = item.valorFinal
        patch.desconto_motivo = motivo
        patch.desconto_aplicado_por = input.pessoaId || null
        patch.desconto_aplicado_em = agora
      }
      const { error } = await supabase
        .from('faturamento_mensalidades')
        .update(patch)
        .eq('id', item.id)
        .eq('situacao', 'pendente')
      if (error) throw error
    }
  } catch {
    await supabase.from('faturamento_cobrancas_antecipadas').delete().eq('id', grupoId)
    throw new Error('Não foi possível vincular as mensalidades à cobrança antecipada')
  }

  // 3. Enfileira e processa o envio da cobrança consolidada
  let situacaoFinal: CobrancaAntecipadaResumo['situacao'] = 'preparando'
  let erroFinal: string | undefined
  try {
    const operacao = await enfileirarOperacaoAsaas({
      schoolId: input.schoolId,
      planoId: plano.id,
      cobrancaAntecipadaId: grupoId,
      prioridade: 0,
      vencimento,
      ambiente,
      acao: 'enviar_antecipada',
      payload: {
        cobranca_antecipada_id: grupoId,
        plano_id: plano.id,
        aluno_nome: ctx.alunoNome,
        valor: totais.totalFinal,
        vencimento,
        origem: 'antecipada',
      },
    })
    const resultado = await executarOperacaoAsaas(operacao, input.pessoaId || null)
    if (!resultado.ok) {
      erroFinal = resultado.motivo || 'Falha ao enviar a cobrança antecipada ao Asaas'
      situacaoFinal = 'erro'
      await supabase
        .from('faturamento_cobrancas_antecipadas')
        .update({ situacao: 'erro', erro: erroFinal, updated_at: agoraISO() })
        .eq('id', grupoId)
    }
  } catch (e) {
    erroFinal = mensagemErroAmigavel(e, 'Falha ao enviar a cobrança antecipada ao Asaas')
    situacaoFinal = 'erro'
    await supabase
      .from('faturamento_cobrancas_antecipadas')
      .update({ situacao: 'erro', erro: erroFinal, updated_at: agoraISO() })
      .eq('id', grupoId)
  }

  const grupoAtual = (await carregarGrupoPorId(grupoId)) || grupo
  const criadoPorNome = await nomePessoaPorId(String(grupoAtual.criado_por || ''))
  const cobranca = mapearGrupoResumo(grupoAtual, criadoPorNome)
  if (situacaoFinal === 'erro' && cobranca.situacao !== 'erro') {
    cobranca.situacao = 'erro'
    cobranca.erro = erroFinal || cobranca.erro
  }

  try {
    await registrarAuditoria({
      school_id: input.schoolId,
      pessoa_id: input.pessoaId || null,
      modulo: 'Faturamento',
      entidade: 'faturamento_cobrancas_antecipadas',
      entidade_id: grupoId,
      registro_nome: ctx.alunoNome,
      acao: 'criar',
      dados_novos: {
        operacao: 'cobranca_antecipada_criada',
        formato: input.desconto ? 'consolidada_com_desconto' : 'consolidada',
        motivo,
        competencias: mensalidades.map((m) => String(m.competencia || '').slice(0, 10)),
        valor_original_total: totais.totalOriginal,
        desconto_valor_total: totais.descontoTotal,
        valor_final_total: totais.totalFinal,
        vencimento,
        situacao: cobranca.situacao,
        erro: cobranca.erro,
      },
    })
  } catch {
    // Auditoria best-effort
  }

  return { ok: cobranca.situacao !== 'erro', cobranca, erro: cobranca.erro || undefined }
}

export async function criarCobrancaAntecipada(input: {
  schoolId: string
  planoId: string
  mensalidadeIds: string[]
  desconto?: { modo: ModoDesconto; valor: number } | null
  motivo: string
  vencimento?: string | null
  pessoaId?: string | null
}): Promise<{ ok: boolean; cobranca: CobrancaAntecipadaResumo; erro?: string }> {
  await exigirPermissaoDescontos(input.pessoaId)
  if (!input.schoolId) throw new Error('Selecione uma unidade escolar')
  await validarEscolaDoItem(input.pessoaId, input.schoolId)
  return criarCobrancaAntecipadaInterna({
    schoolId: input.schoolId,
    planoId: input.planoId,
    mensalidadeIds: input.mensalidadeIds,
    desconto: input.desconto || null,
    motivo: input.motivo,
    vencimento: input.vencimento || null,
    pessoaId: input.pessoaId,
  })
}

export async function cancelarCobrancaAntecipada(input: {
  id: string
  motivo: string
  pessoaId?: string | null
}): Promise<{ ok: boolean; estado: 'cancelada'; mensalidades_desvinculadas: number }> {
  await exigirPermissaoDescontos(input.pessoaId)
  const motivo = validarMotivo(input.motivo)
  const grupo = await carregarGrupoPorId(input.id)
  if (!grupo) throw new Error('Cobrança antecipada não encontrada')
  const schoolId = String(grupo.school_id)
  await validarEscolaDoItem(input.pessoaId, schoolId)
  return cancelarCobrancaAntecipadaInterna({
    id: input.id,
    motivo,
    pessoaId: input.pessoaId,
  })
}

export async function reprocessarCobrancaAntecipada(input: {
  id: string
  pessoaId?: string | null
}): Promise<{ ok: boolean; estado: string; motivo?: string; cobranca?: CobrancaAntecipadaResumo }> {
  await exigirPermissaoDescontos(input.pessoaId)
  const grupo = await carregarGrupoPorId(input.id)
  if (!grupo) throw new Error('Cobrança antecipada não encontrada')
  const schoolId = String(grupo.school_id)
  await validarEscolaDoItem(input.pessoaId, schoolId)
  if (grupo.situacao === 'paga' || grupo.situacao === 'cancelada') {
    throw new Error('Cobrança antecipada não pode ser reprocessada nesta situação')
  }
  const planoId = String(grupo.plano_id)
  const vencimento = String(grupo.vencimento || '').slice(0, 10)
  let ambiente: 'sandbox' | 'producao' | null = null
  try {
    ambiente = obterConfigAsaas(schoolId).ambiente
  } catch {
    ambiente = null
  }
  if (!ambiente) throw new Error('Integração Asaas não configurada para esta unidade escolar')

  const { data: opData } = await supabase
    .from('faturamento_asaas_operacoes')
    .select('*')
    .eq('cobranca_antecipada_id', input.id)
    .in('acao', ['enviar_antecipada', 'cancelar_antecipada'])
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  let operacao = opData as Record<string, unknown> | null
  if (!operacao) {
    const nova = await enfileirarOperacaoAsaas({
      schoolId,
      planoId,
      cobrancaAntecipadaId: input.id,
      prioridade: 0,
      vencimento,
      ambiente,
      acao: 'enviar_antecipada',
      payload: {
        cobranca_antecipada_id: input.id,
        plano_id: planoId,
        valor: Number(grupo.valor_final) || 0,
        vencimento,
        origem: 'antecipada',
      },
      situacaoInicial: 'pendente',
    })
    operacao = nova as unknown as Record<string, unknown>
  } else if (operacao.situacao !== 'pendente' && operacao.situacao !== 'processando') {
    await supabase
      .from('faturamento_asaas_operacoes')
      .update({ situacao: 'pendente', erro: null, updated_at: agoraISO() })
      .eq('id', String(operacao.id))
    operacao = { ...operacao, situacao: 'pendente', erro: null }
  }

  const resultado = await executarOperacaoAsaas(
    operacao as unknown as Parameters<typeof executarOperacaoAsaas>[0],
    input.pessoaId || null
  )
  const grupoAtual = (await carregarGrupoPorId(input.id)) || grupo
  if (!resultado.ok) {
    const motivo = resultado.motivo || 'Falha ao reprocessar a cobrança antecipada'
    await supabase
      .from('faturamento_cobrancas_antecipadas')
      .update({ situacao: 'erro', erro: motivo, updated_at: agoraISO() })
      .eq('id', input.id)
  }
  const atualizado = (await carregarGrupoPorId(input.id)) || grupoAtual
  const criadoPorNome = await nomePessoaPorId(String(atualizado.criado_por || ''))
  const cobranca = mapearGrupoResumo(atualizado, criadoPorNome)

  try {
    await registrarAuditoria({
      school_id: schoolId,
      pessoa_id: input.pessoaId || null,
      modulo: 'Faturamento',
      entidade: 'faturamento_cobrancas_antecipadas',
      entidade_id: input.id,
      registro_nome: null,
      acao: 'editar',
      dados_novos: {
        operacao: 'reprocessar_cobranca_antecipada',
        sucesso: resultado.ok,
        erro: resultado.ok ? null : resultado.motivo || null,
        situacao: cobranca.situacao,
      },
    })
  } catch {
    // Auditoria best-effort
  }

  return {
    ok: resultado.ok,
    estado: cobranca.situacao,
    motivo: resultado.ok ? undefined : resultado.motivo || 'Falha ao reprocessar a cobrança antecipada',
    cobranca,
  }
}
