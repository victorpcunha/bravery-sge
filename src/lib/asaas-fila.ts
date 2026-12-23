// Fila durável de cobranças automáticas do Asaas (spec 056).
// Módulo server-only (sem 'use server'): consumido por Server Actions, cron e portal.

import { getSupabaseAdmin } from '@/lib/auth'
import { registrarAuditoriaAgregada } from '@/lib/auditoria'
import { obterConfigAsaas } from '@/lib/asaas'
import {
  DIAS_ANTECEDENCIA_ENVIO,
  estaNaJanelaAutomatica,
  hojeISO,
  primeiroDiaDoMesISO,
  somarDiasISO,
} from '@/lib/faturamento-calculo'
import {
  enfileirarOperacaoAsaas,
  executarOperacaoAsaas,
  validarResponsavelParaCobranca,
  type OperacaoAsaasRow,
  type ResponsavelCobranca,
} from '@/lib/asaas-integracao'

const supabase = getSupabaseAdmin()
const CHUNK = 200
const MAX_TENTATIVAS = 5
const BACKOFF_MINUTOS = [1, 5, 30, 120, 360]
const STALE_PROCESSANDO_MS = 5 * 60 * 1000
const LIMITE_VENCIDAS_ANTIGAS_POR_CICLO = 5

function chunks<T>(lista: T[], tamanho = CHUNK): T[][] {
  const out: T[][] = []
  for (let i = 0; i < lista.length; i += tamanho) out.push(lista.slice(i, i + tamanho))
  return out
}

function agoraISO(): string {
  return new Date().toISOString()
}

function podeRetentarAutomatica(op: {
  situacao: string
  tentativas: number | null
  payload: Record<string, unknown> | null
  updated_at: string | null
}, agora = Date.now()): boolean {
  if (op.situacao === 'pendente') return true
  if (op.situacao !== 'erro') return false
  const payload = op.payload || {}
  if (
    payload.origem !== 'automatica' &&
    payload.origem !== 'antecipada' &&
    payload.origem !== 'manual_antecipada'
  ) {
    return false
  }
  const tentativas = Number(op.tentativas) || 0
  if (tentativas >= MAX_TENTATIVAS) return false
  const indice = Math.min(Math.max(tentativas - 1, 0), BACKOFF_MINUTOS.length - 1)
  const esperaMs = BACKOFF_MINUTOS[indice] * 60 * 1000
  const atualizado = op.updated_at ? new Date(op.updated_at).getTime() : 0
  return !atualizado || agora - atualizado >= esperaMs
}

type PlanoFila = {
  id: string
  school_id: string
  matricula_id: string
  ano_letivo_id: string
  responsavel_id: string | null
  situacao: string | null
}

type MensalidadeFila = {
  id: string
  plano_id: string
  competencia: string
  valor: number | string
  vencimento: string
  situacao: string
  asaas_payment_id: string | null
  asaas_ambiente: string | null
  asaas_status: string | null
}

type MatriculaFila = {
  id: string
  aluno_id: string
  ativo: boolean | null
  situacao: string | null
  aluno?: { nome_completo?: string | null } | null
}

type VinculoResponsavelFila = {
  aluno_id: string
  responsavel_id: string
  responsavel?: {
    id?: string | null
    ativo?: boolean | null
    nome_completo?: string | null
    cpf?: string | null
    email?: string | null
    whatsapp?: string | null
    telefone_celular?: string | null
    telefone_fixo?: string | null
    logradouro?: string | null
    numero?: string | null
    complemento?: string | null
    bairro?: string | null
    cep?: string | null
  } | null
}

async function carregarPlanos(
  planoIds: string[],
  schoolId?: string
): Promise<PlanoFila[]> {
  const todos: PlanoFila[] = []
  for (const lote of chunks(planoIds)) {
    let q = supabase
      .from('faturamento_planos')
      .select('id, school_id, matricula_id, ano_letivo_id, responsavel_id, situacao')
      .in('id', lote)
    if (schoolId) q = q.eq('school_id', schoolId)
    const { data, error } = await q
    if (error) throw new Error('Não foi possível carregar os planos elegíveis')
    todos.push(...((data || []) as PlanoFila[]))
  }
  return todos
}

async function carregarPlanosPorEscopo(input: {
  schoolId?: string
  anoLetivoId?: string
  matriculaIds?: string[]
  planoIds?: string[]
  limitePlanos?: number
}): Promise<PlanoFila[]> {
  const { schoolId, anoLetivoId, matriculaIds, planoIds, limitePlanos } = input

  if (planoIds && planoIds.length > 0) {
    return carregarPlanos(planoIds, schoolId)
  }

  if (matriculaIds && matriculaIds.length > 960) {
    const todos: PlanoFila[] = []
    for (const lote of chunks(matriculaIds)) {
      let q = supabase
        .from('faturamento_planos')
        .select('id, school_id, matricula_id, ano_letivo_id, responsavel_id, situacao')
        .in('matricula_id', lote)
        .eq('situacao', 'ativo')
      if (schoolId) q = q.eq('school_id', schoolId)
      if (anoLetivoId) q = q.eq('ano_letivo_id', anoLetivoId)
      const { data, error } = await q
      if (error) throw new Error('Não foi possível carregar os planos elegíveis')
      todos.push(...((data || []) as PlanoFila[]))
    }
    return todos
  }

  let q = supabase
    .from('faturamento_planos')
    .select('id, school_id, matricula_id, ano_letivo_id, responsavel_id, situacao')
    .eq('situacao', 'ativo')
  if (schoolId) q = q.eq('school_id', schoolId)
  if (anoLetivoId) q = q.eq('ano_letivo_id', anoLetivoId)
  if (matriculaIds && matriculaIds.length > 0) q = q.in('matricula_id', matriculaIds)
  const limite = Math.min(Math.max(limitePlanos || 2000, 1), 5000)
  const { data, error } = await q.order('id').limit(limite)
  if (error) throw new Error('Não foi possível carregar os planos elegíveis')
  return (data || []) as PlanoFila[]
}

async function carregarMatriculasPorIds(ids: string[]): Promise<Map<string, MatriculaFila>> {
  const mapa = new Map<string, MatriculaFila>()
  for (const lote of chunks([...new Set(ids.filter(Boolean))])) {
    const { data } = await supabase
      .from('academico_matriculas')
      .select('id, aluno_id, ativo, situacao, aluno:aluno_id(nome_completo)')
      .in('id', lote)
    for (const m of (data || []) as MatriculaFila[]) mapa.set(String(m.id), m)
  }
  return mapa
}

async function carregarResponsaveisValidos(
  alunoIds: string[],
  getSchoolIdPorAluno: (alunoId: string) => string | null
): Promise<Map<string, ResponsavelCobranca>> {
  const mapa = new Map<string, ResponsavelCobranca>()
  const alunos = [...new Set(alunoIds.filter(Boolean))]
  for (const lote of chunks(alunos)) {
    const { data } = await supabase
      .from('responsavel_alunos')
      .select(
        'aluno_id, responsavel_id, responsavel:responsavel_id(id, ativo, nome_completo, cpf, email, whatsapp, telefone_celular, telefone_fixo, logradouro, numero, complemento, bairro, cep)'
      )
      .in('aluno_id', lote)
      .eq('responsavel_financeiro', true)
    for (const v of (data || []) as unknown as VinculoResponsavelFila[]) {
      if (mapa.has(String(v.aluno_id))) continue
      const p = v.responsavel
      if (!p || p.ativo === false) continue
      // Neste ponto p.ativo é diferente de false (ativo ou ausente).
      const schoolId = getSchoolIdPorAluno(String(v.aluno_id)) || ''
      if (!schoolId) continue
      const responsavel: ResponsavelCobranca = {
        id: String(p.id || v.responsavel_id),
        school_id: schoolId,
        nome_completo: p.nome_completo || '',
        cpf: p.cpf || null,
        email: p.email || null,
        whatsapp: p.whatsapp || null,
        telefone_celular: p.telefone_celular || null,
        telefone_fixo: p.telefone_fixo || null,
        logradouro: p.logradouro || null,
        numero: p.numero || null,
        complemento: p.complemento || null,
        bairro: p.bairro || null,
        cep: p.cep || null,
        ativo: true,
      }
      const validacao = validarResponsavelParaCobranca(responsavel)
      if (validacao.ok) mapa.set(String(v.aluno_id), responsavel)
    }
  }
  return mapa
}

async function carregarMensalidadesPorIds(ids: string[]): Promise<MensalidadeFila[]> {
  const todas: MensalidadeFila[] = []
  for (const lote of chunks([...new Set(ids.filter(Boolean))])) {
    const { data, error } = await supabase
      .from('faturamento_mensalidades')
      .select('id, plano_id, competencia, valor, vencimento, situacao, asaas_payment_id, asaas_ambiente, asaas_status')
      .in('id', lote)
    if (error) throw new Error('Não foi possível carregar as mensalidades elegíveis')
    todas.push(...((data || []) as MensalidadeFila[]))
  }
  return todas
}

async function carregarMensalidadesPorPlanos(
  planoIds: string[],
  opts: { incluirForaDaJanela?: boolean } = {}
): Promise<MensalidadeFila[]> {
  const todas: MensalidadeFila[] = []
  const limiteVencimento = somarDiasISO(hojeISO(), DIAS_ANTECEDENCIA_ENVIO)
  for (const lote of chunks(planoIds)) {
    let from = 0
    for (;;) {
      let q = supabase
        .from('faturamento_mensalidades')
        .select('id, plano_id, competencia, valor, vencimento, situacao, asaas_payment_id, asaas_ambiente, asaas_status')
        .in('plano_id', lote)
        .eq('situacao', 'pendente')
      if (!opts.incluirForaDaJanela) q = q.lte('vencimento', limiteVencimento)
      const { data, error } = await q
        .order('id')
        .range(from, from + 999)
      if (error) throw new Error('Não foi possível carregar as mensalidades elegíveis')
      const pagina = (data || []) as MensalidadeFila[]
      todas.push(...pagina)
      if (pagina.length < 1000) break
      from += 1000
      if (from > 500000) break
    }
  }
  // Janela por vencimento: a partir de 15 dias antes do vencimento (inclui vencidas).
  return todas.filter((m) => opts.incluirForaDaJanela || estaNaJanelaAutomatica(String(m.vencimento || '')))
}

async function carregarOperacoesAbertas(
  mensalidadeIds: string[]
): Promise<Set<string>> {
  const chaves = new Set<string>()
  for (const lote of chunks([...new Set(mensalidadeIds.filter(Boolean))])) {
    const { data } = await supabase
      .from('faturamento_asaas_operacoes')
      .select('mensalidade_id, acao, ambiente')
      .in('mensalidade_id', lote)
      .in('situacao', ['pendente', 'processando'])
    for (const op of (data || []) as Array<{ mensalidade_id?: string; acao?: string; ambiente?: string }>) {
      if (!op.mensalidade_id) continue
      chaves.add(`${op.mensalidade_id}:${op.acao}:${op.ambiente}`)
    }
  }
  return chaves
}

export async function enfileirarCobrancasAutomaticas(input: {
  schoolId?: string
  anoLetivoId?: string
  matriculaIds?: string[]
  planoIds?: string[]
  mensalidadeIds?: string[]
  limitePlanos?: number
  incluirForaDaJanela?: boolean
  origemAuditoria?: string
}): Promise<{ enfileiradas: number; ignoradas: number }> {
  const { schoolId, anoLetivoId, matriculaIds, planoIds, mensalidadeIds } = input
  const explicitas = Boolean(mensalidadeIds && mensalidadeIds.length > 0)

  let planos: PlanoFila[] = []
  let mensalidades: MensalidadeFila[] = []

  if (explicitas) {
    mensalidades = await carregarMensalidadesPorIds(mensalidadeIds!)
    planos = await carregarPlanos(
      [...new Set(mensalidades.map((m) => m.plano_id).filter(Boolean))],
      schoolId
    )
  } else {
    planos = await carregarPlanosPorEscopo({
      schoolId,
      anoLetivoId,
      matriculaIds,
      planoIds,
      limitePlanos: input.limitePlanos,
    })
    planos = planos.filter((p) => p.situacao === 'ativo')
    if (planos.length === 0) return { enfileiradas: 0, ignoradas: 0 }
    mensalidades = await carregarMensalidadesPorPlanos(
      planos.map((p) => p.id),
      { incluirForaDaJanela: input.incluirForaDaJanela }
    )
  }

  const planosAtivos = new Set(planos.filter((p) => p.situacao === 'ativo').map((p) => p.id))
  const planoPorId = new Map(planos.filter((p) => p.situacao === 'ativo').map((p) => [p.id, p]))
  const mensalidadesValidas = mensalidades.filter(
    (m) => m.situacao === 'pendente' && planosAtivos.has(m.plano_id)
  )
  if (mensalidadesValidas.length === 0) return { enfileiradas: 0, ignoradas: 0 }

  const planosPorId = planoPorId
  const matriculas = await carregarMatriculasPorIds(
    [...new Set(planosPorId.values().map((p) => p.matricula_id).filter(Boolean))]
  )
  const schoolPorAluno = new Map<string, string>()
  for (const m of matriculas.values()) {
    const plano = planos.find((p) => p.matricula_id === m.id)
    if (plano && m.aluno_id) schoolPorAluno.set(String(m.aluno_id), plano.school_id)
  }
  const responsaveis = await carregarResponsaveisValidos(
    [...matriculas.values()].map((m) => String(m.aluno_id || '')).filter(Boolean),
    (alunoId) => schoolPorAluno.get(alunoId) || null
  )

  const operacoesAbertas = await carregarOperacoesAbertas(mensalidadesValidas.map((m) => m.id))
  const ambientesPorEscola = new Map<string, 'sandbox' | 'producao' | null>()
  for (const school of [...new Set(planos.map((p) => p.school_id))]) {
    try {
      ambientesPorEscola.set(school, obterConfigAsaas(school).ambiente)
    } catch {
      ambientesPorEscola.set(school, null)
    }
  }

  const paraInserir: Array<Record<string, unknown>> = []
  let ignoradas = 0
  const inicioMesCorrente = primeiroDiaDoMesISO()

  for (const mens of mensalidadesValidas) {
    const plano = planosPorId.get(mens.plano_id)
    if (!plano) {
      ignoradas++
      continue
    }
    const ambiente = ambientesPorEscola.get(plano.school_id) || null
    if (!ambiente) {
      ignoradas++
      continue
    }
    const matricula = matriculas.get(plano.matricula_id)
    if (!matricula || matricula.ativo === false || String(matricula.situacao || 'Ativo') !== 'Ativo') {
      ignoradas++
      continue
    }
    const alunoId = String(matricula.aluno_id || '')
    const responsavel = responsaveis.get(alunoId)
    if (!responsavel) {
      ignoradas++
      continue
    }
    if (
      mens.asaas_payment_id &&
      mens.asaas_ambiente === ambiente &&
      mens.asaas_status !== 'DELETED'
    ) {
      ignoradas++
      continue
    }
    if (operacoesAbertas.has(`${mens.id}:enviar:${ambiente}`)) {
      ignoradas++
      continue
    }
    operacoesAbertas.add(`${mens.id}:enviar:${ambiente}`)
    const vencimento = String(mens.vencimento || '').slice(0, 10)
    const prioridade = explicitas ? 0 : vencimento >= inicioMesCorrente ? 1 : 2
    paraInserir.push({
      school_id: plano.school_id,
      mensalidade_id: mens.id,
      plano_id: plano.id,
      ambiente,
      acao: 'enviar',
      situacao: 'pendente',
      prioridade,
      vencimento,
      payload: {
        mensalidade_id: mens.id,
        plano_id: plano.id,
        aluno_nome: matricula.aluno?.nome_completo || 'Aluno',
        valor: Number(mens.valor) || 0,
        vencimento,
        origem: explicitas ? 'manual_antecipada' : 'automatica',
      },
    })
  }

  let enfileiradas = 0
  for (const lote of chunks(paraInserir, CHUNK)) {
    const { error } = await supabase.from('faturamento_asaas_operacoes').insert(lote)
    if (!error) {
      enfileiradas += lote.length
      continue
    }
    if ((error as { code?: string }).code === '23505') {
      for (const row of lote) {
        try {
          const operacao = await enfileirarOperacaoAsaas({
            schoolId: String(row.school_id),
            mensalidadeId: String(row.mensalidade_id),
            planoId: String(row.plano_id),
            prioridade: row.prioridade as number,
            vencimento: row.vencimento as string,
            ambiente: row.ambiente as 'sandbox' | 'producao',
            acao: 'enviar',
            payload: row.payload as Record<string, unknown>,
          })
          if (operacao) enfileiradas++
        } catch {
          ignoradas++
        }
      }
      continue
    }
    throw new Error('Não foi possível enfileirar as cobranças automáticas')
  }

  if (enfileiradas > 0) {
    try {
      await registrarAuditoriaAgregada({
        school_id: schoolId || null,
        pessoa_id: null,
        modulo: 'Faturamento',
        entidade: 'faturamento_asaas_operacoes',
        resumo: { quantidade: enfileiradas },
        dados_novos: {
          operacao: input.origemAuditoria || 'enfileiramento_automatico',
          ignoradas,
        },
      })
    } catch {
      // Best-effort
    }
  }

  return { enfileiradas, ignoradas }
}

export async function enfileirarAntecipacaoIndividual(input: {
  schoolId: string
  mensalidadeIds: string[]
  pessoaId?: string | null
  origemAuditoria?: string
}): Promise<{ enfileiradas: number; ignoradas: number }> {
  if (!input.mensalidadeIds || input.mensalidadeIds.length === 0) {
    return { enfileiradas: 0, ignoradas: 0 }
  }
  return enfileirarCobrancasAutomaticas({
    schoolId: input.schoolId,
    mensalidadeIds: input.mensalidadeIds,
    origemAuditoria: input.origemAuditoria || 'antecipacao_manual',
  })
}

export async function enfileirarCobrancasAutomaticasDoAluno(
  alunoId: string,
  opts?: { schoolId?: string; origemAuditoria?: string }
): Promise<{ enfileiradas: number; ignoradas: number }> {
  if (!alunoId) return { enfileiradas: 0, ignoradas: 0 }
  let q = supabase
    .from('academico_matriculas')
    .select('id')
    .eq('aluno_id', alunoId)
  if (opts?.schoolId) q = q.eq('school_id', opts.schoolId)
  const { data } = await q
  const matriculaIds = ((data || []) as Array<{ id: string }>).map((m) => m.id)
  if (matriculaIds.length === 0) return { enfileiradas: 0, ignoradas: 0 }
  return enfileirarCobrancasAutomaticas({
    schoolId: opts?.schoolId,
    matriculaIds,
    origemAuditoria: opts?.origemAuditoria || 'responsavel_financeiro',
  })
}

export async function varreduraEmissoesPendentes(input: {
  schoolId?: string
  limitePlanos?: number
} = {}): Promise<{ enfileiradas: number; ignoradas: number }> {
  return enfileirarCobrancasAutomaticas({
    schoolId: input.schoolId,
    limitePlanos: input.limitePlanos || 2000,
    origemAuditoria: 'varredura_emissao_automatica',
  })
}

async function selecionarCandidatas(input: {
  schoolId?: string
  limiteItens: number
  apenasMensalidadeId?: string
}): Promise<OperacaoAsaasRow[]> {
  const agora = Date.now()
  const staleCutoff = new Date(agora - STALE_PROCESSANDO_MS).toISOString()

  const base = () => {
    let q = supabase.from('faturamento_asaas_operacoes').select('*')
    if (input.schoolId) q = q.eq('school_id', input.schoolId)
    return q
  }

  if (input.apenasMensalidadeId) {
    const { data } = await base()
      .eq('mensalidade_id', input.apenasMensalidadeId)
      .in('situacao', ['pendente', 'erro', 'processando'])
      .order('updated_at', { ascending: true })
      .limit(10)
    const rows = (data || []) as OperacaoAsaasRow[]
    return rows.filter((op) => {
      if (op.situacao === 'processando') {
        return op.updated_at ? new Date(op.updated_at).getTime() <= agora - STALE_PROCESSANDO_MS : true
      }
      if (op.situacao === 'erro') return podeRetentarAutomatica(op, agora)
      return op.acao === 'enviar'
    })
  }

  const limit = Math.max(input.limiteItens * 4, 10)
  const [pendentesRes, errosRes, staleRes] = await Promise.all([
    base()
      .eq('situacao', 'pendente')
      .order('prioridade', { ascending: true })
      .order('vencimento', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true })
      .limit(limit),
    base()
      .eq('situacao', 'erro')
      .order('updated_at', { ascending: true })
      .limit(limit),
    base()
      .eq('situacao', 'processando')
      .lt('updated_at', staleCutoff)
      .order('updated_at', { ascending: true })
      .limit(limit),
  ])

  const candidatas: OperacaoAsaasRow[] = []
  const vistos = new Set<string>()
  let antigasAdicionadas = 0
  const adicionar = (op: OperacaoAsaasRow, checarRetry: boolean) => {
    if (vistos.has(op.id)) return
    if (checarRetry && op.situacao === 'erro' && !podeRetentarAutomatica(op, agora)) return
    // Vencidas de meses anteriores entram em lote controlado para não atrasar a janela atual.
    if (Number(op.prioridade) === 2) {
      if (antigasAdicionadas >= LIMITE_VENCIDAS_ANTIGAS_POR_CICLO) return
      antigasAdicionadas++
    }
    vistos.add(op.id)
    candidatas.push(op)
  }

  const pendentes = ((pendentesRes.data || []) as OperacaoAsaasRow[]).sort((a, b) => {
    const pa = Number(a.prioridade) || 0
    const pb = Number(b.prioridade) || 0
    if (pa !== pb) return pa - pb
    const va = a.vencimento ? String(a.vencimento) : ''
    const vb = b.vencimento ? String(b.vencimento) : ''
    if (va !== vb) return va < vb ? -1 : 1
    return String(a.created_at).localeCompare(String(b.created_at))
  })
  for (const op of pendentes) adicionar(op, false)
  for (const op of (errosRes.data || []) as OperacaoAsaasRow[]) adicionar(op, true)
  for (const op of (staleRes.data || []) as OperacaoAsaasRow[]) adicionar(op, false)
  return candidatas
}

async function reivindicarOperacao(op: OperacaoAsaasRow): Promise<OperacaoAsaasRow | null> {
  const agora = agoraISO()
  let q = supabase
    .from('faturamento_asaas_operacoes')
    .update({ situacao: 'processando', updated_at: agora })
    .eq('id', op.id)
    .eq('situacao', op.situacao)
  if (op.updated_at) q = q.eq('updated_at', op.updated_at)
  const { data } = await q.select('*').maybeSingle()
  return (data as OperacaoAsaasRow | null) || null
}

export async function processarFilaAsaas(input: {
  schoolId?: string
  limiteItens?: number
  orcamentoMs?: number
  apenasMensalidadeId?: string
  origemAuditoria?: string
} = {}): Promise<{ processadas: number; sucesso: number; falhas: number; restantes: number }> {
  const limiteItens = Math.min(Math.max(input.limiteItens || 5, 1), 50)
  const orcamentoMs = Math.min(Math.max(input.orcamentoMs || 12000, 500), 60000)
  const inicio = Date.now()
  let processadas = 0
  let sucesso = 0
  let falhas = 0

  for (let i = 0; i < Math.max(limiteItens * 2, 10); i++) {
    if (processadas >= limiteItens) break
    if (processadas > 0 && Date.now() - inicio >= orcamentoMs) break
    const candidatas = await selecionarCandidatas({
      schoolId: input.schoolId,
      limiteItens: Math.max(limiteItens - processadas, 1),
      apenasMensalidadeId: input.apenasMensalidadeId,
    })
    const pendentes = candidatas.filter((op) => {
      if (op.situacao === 'pendente' || op.situacao === 'processando') return true
      return podeRetentarAutomatica(op)
    })
    if (pendentes.length === 0) break

    let executouAlgum = false
    for (const op of pendentes) {
      if (processadas >= limiteItens) break
      if (processadas > 0 && Date.now() - inicio >= orcamentoMs) break
      const claimed = await reivindicarOperacao(op)
      if (!claimed) continue
      executouAlgum = true
      try {
        const resultado = await executarOperacaoAsaas(claimed, null)
        processadas++
        if (resultado.ok) sucesso++
        else falhas++
      } catch {
        processadas++
        falhas++
      }
      if (input.apenasMensalidadeId && sucesso > 0) break
      if (input.apenasMensalidadeId && falhas > 0) break
    }
    if (!executouAlgum) break
    if (input.apenasMensalidadeId) break
    if (processadas >= limiteItens) break
    if (Date.now() - inicio >= orcamentoMs) break
    // Se o lote de candidatas acabou, uma nova seleção busca os próximos itens.
    if (pendentes.length < Math.max(limiteItens - processadas, 1)) break
  }

  let restantes = 0
  try {
    let qRest = supabase
      .from('faturamento_asaas_operacoes')
      .select('id', { count: 'exact', head: true })
      .in('situacao', ['pendente', 'erro'])
    if (input.schoolId) qRest = qRest.eq('school_id', input.schoolId)
    const { count } = await qRest
    restantes = count || 0
  } catch {
    restantes = 0
  }

  if (processadas > 0) {
    try {
      await registrarAuditoriaAgregada({
        school_id: input.schoolId || null,
        pessoa_id: null,
        modulo: 'Faturamento',
        entidade: 'faturamento_asaas_operacoes',
        resumo: { quantidade: processadas },
        dados_novos: {
          operacao: input.origemAuditoria || 'processamento_fila_asaas',
          sucesso,
          falhas,
          restantes,
        },
      })
    } catch {
      // Best-effort
    }
  }

  return { processadas, sucesso, falhas, restantes }
}
