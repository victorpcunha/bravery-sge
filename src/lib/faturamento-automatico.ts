// Geração automática de planos e mensalidades (spec 056).
// Módulo server-only (sem 'use server'): reutilizado por Server Actions e pela fila.

import { getSupabaseAdmin } from '@/lib/auth'
import { registrarAuditoriaAgregada } from '@/lib/auditoria'
import {
  ajustarVencimentoPrimeiraParcela,
  anoDeDataISO,
  calcularVencimento,
  gerarCompetencias,
  mesDeDataISO,
  resolverConfiguracao,
} from '@/lib/faturamento-calculo'
import { classificarTurma } from '@/lib/matriculas-regras'
import type {
  Abrangencia,
  ConfigInput,
  Configuracao,
  InconsistenciaGeracao,
  ResumoGeracaoAutomatica,
} from '@/lib/faturamento-tipos'
import { enfileirarCobrancasAutomaticas } from '@/lib/asaas-fila'

const supabase = getSupabaseAdmin()
const CHUNK = 200
const PAGINA = 1000

function chunks<T>(lista: T[], tamanho = CHUNK): T[][] {
  const out: T[][] = []
  for (let i = 0; i < lista.length; i += tamanho) out.push(lista.slice(i, i + tamanho))
  return out
}

type MatriculaElegivel = {
  id: string
  aluno_id: string
  turma_id: string
  etapa_ensino_id: string | null
  data_matricula: string
  aluno_nome: string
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

export type ResultadoGeracaoAutomatica = ResumoGeracaoAutomatica & {
  criados: string[]
}

type ResolucaoPlanos = {
  simulados: PlanoSimulado[]
  preservados: number
  naoAfetadas: number
  inconsistencia: InconsistenciaGeracao[]
}

type MatriculaRaw = {
  id: string
  aluno_id?: string | null
  turma_id?: string | null
  etapa_ensino_id?: string | null
  data_matricula?: string | null
  aluno?: { nome_completo?: string | null } | null
  turma?: { tipos_turma?: unknown } | null
}

async function carregarMatriculasElegiveis(
  schoolId: string,
  abrangencia: Abrangencia
): Promise<MatriculaElegivel[]> {
  const todas: MatriculaRaw[] = []
  let from = 0
  for (;;) {
    let q = supabase
      .from('academico_matriculas')
      .select(
        'id, aluno_id, turma_id, etapa_ensino_id, data_matricula, aluno:aluno_id(nome_completo), turma:turma_id(tipos_turma)'
      )
      .eq('school_id', schoolId)
      .eq('ano_letivo_id', abrangencia.anoLetivoId)
      .eq('ativo', true)
      .eq('situacao', 'Ativo')

    if (abrangencia.turmaId) q = q.eq('turma_id', abrangencia.turmaId)
    if (abrangencia.etapaId) q = q.eq('etapa_ensino_id', abrangencia.etapaId)
    if (abrangencia.matriculaIds && abrangencia.matriculaIds.length > 0) {
      q = q.in('id', abrangencia.matriculaIds)
    }

    const { data, error } = await q.order('id').range(from, from + PAGINA - 1)
    if (error) throw new Error('Não foi possível carregar as matrículas elegíveis')
    const lote = (data || []) as MatriculaRaw[]
    todas.push(...lote)
    if (lote.length < PAGINA) break
    from += PAGINA
    if (from > 500000) break
  }

  return todas
    .filter((m) => {
      const categoria = classificarTurma(m.turma?.tipos_turma)
      return categoria !== 'aee' && categoria !== 'complementar'
    })
    .map((m) => ({
      id: String(m.id),
      aluno_id: String(m.aluno_id || ''),
      turma_id: String(m.turma_id || ''),
      etapa_ensino_id: m.etapa_ensino_id || null,
      data_matricula: String(m.data_matricula || '').slice(0, 10),
      aluno_nome: m.aluno?.nome_completo || 'Aluno',
    }))
}

async function carregarPlanosExistentes(
  schoolId: string,
  anoLetivoId: string
): Promise<Set<string>> {
  const resultado = new Set<string>()
  let from = 0
  for (;;) {
    const { data, error } = await supabase
      .from('faturamento_planos')
      .select('matricula_id')
      .eq('school_id', schoolId)
      .eq('ano_letivo_id', anoLetivoId)
      .order('id')
      .range(from, from + PAGINA - 1)
    if (error) throw new Error('Não foi possível verificar os planos existentes')
    const lote = (data || []) as Array<{ matricula_id?: string | null }>
    for (const p of lote) if (p.matricula_id) resultado.add(String(p.matricula_id))
    if (lote.length < PAGINA) break
    from += PAGINA
    if (from > 500000) break
  }
  return resultado
}

async function carregarResponsaveisFinanceiros(
  alunoIds: string[]
): Promise<Record<string, string>> {
  const mapa: Record<string, string> = {}
  for (const lote of chunks([...new Set(alunoIds.filter(Boolean))])) {
    const { data } = await supabase
      .from('responsavel_alunos')
      .select('aluno_id, responsavel_id, responsavel:responsavel_id(ativo)')
      .in('aluno_id', lote)
      .eq('responsavel_financeiro', true)
    for (const v of (data || []) as Array<{
      aluno_id?: string | null
      responsavel_id?: string | null
      responsavel?: { ativo?: boolean | null } | null
    }>) {
      if (v.responsavel?.ativo === false) continue
      if (v.aluno_id && v.responsavel_id) mapa[String(v.aluno_id)] = String(v.responsavel_id)
    }
  }
  return mapa
}

async function resolverPlanos(
  schoolId: string,
  abrangencia: Abrangencia,
  overrides?: Partial<ConfigInput>
): Promise<ResolucaoPlanos> {
  const [matriculas, planosExistentes, { data: configsData }] = await Promise.all([
    carregarMatriculasElegiveis(schoolId, abrangencia),
    carregarPlanosExistentes(schoolId, abrangencia.anoLetivoId),
    supabase
      .from('faturamento_configuracoes')
      .select('*')
      .eq('school_id', schoolId)
      .eq('ano_letivo_id', abrangencia.anoLetivoId)
      .eq('ativo', true)
      .order('created_at', { ascending: true }),
  ])

  const configs = (configsData || []) as Configuracao[]
  const responsaveis = await carregarResponsaveisFinanceiros(matriculas.map((m) => m.aluno_id))

  const simulados: PlanoSimulado[] = []
  const inconsistencia: InconsistenciaGeracao[] = []
  let preservados = 0
  let naoAfetadas = 0

  for (const m of matriculas) {
    if (planosExistentes.has(m.id)) {
      preservados++
      continue
    }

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
      const resolvida = resolverConfiguracao(m.etapa_ensino_id || '', configs)
      if (resolvida.ambigua) {
        inconsistencia.push({
          matriculaId: m.id,
          alunoNome: m.aluno_nome,
          motivo: 'Mais de uma configuração cobre a etapa desta matrícula',
          proximoPasso: 'Ajuste as configurações para eliminar a sobreposição e gere novamente',
        })
        continue
      }
      if (!resolvida.configId) {
        inconsistencia.push({
          matriculaId: m.id,
          alunoNome: m.aluno_nome,
          motivo: 'Nenhuma configuração cobre a etapa desta matrícula',
          proximoPasso: 'Cadastre uma configuração para a etapa ou um padrão geral',
        })
        continue
      }
      const cfg = configs.find((c) => c.id === resolvida.configId)
      if (!cfg) continue
      configId = String(cfg.id)
      valor = Number(cfg.valor_mensalidade)
      dia = Number(cfg.dia_vencimento)
      mesIni = Number(cfg.mes_inicial)
      mesFim = Number(cfg.mes_final)
    }

    const mesEntrada = mesDeDataISO(m.data_matricula)
    if (!mesEntrada || mesEntrada < 1 || mesEntrada > 12) {
      inconsistencia.push({
        matriculaId: m.id,
        alunoNome: m.aluno_nome,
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
      matricula: m,
      configId,
      valor,
      dia,
      mesInicial,
      mesFinal: mesFim,
      responsavelId: responsaveis[m.aluno_id] || null,
    })
  }

  return { simulados, preservados, naoAfetadas, inconsistencia }
}

export async function gerarPlanosAutomaticos(input: {
  schoolId: string
  anoLetivoId: string
  turmaId?: string
  etapaId?: string
  matriculaIds?: string[]
  overrides?: Partial<ConfigInput>
  pessoaId?: string | null
  origem?: string
}): Promise<ResultadoGeracaoAutomatica> {
  const { schoolId, anoLetivoId, pessoaId, origem = 'geracao_automatica' } = input
  const resolucao = await resolverPlanos(
    schoolId,
    {
      anoLetivoId,
      turmaId: input.turmaId,
      etapaId: input.etapaId,
      matriculaIds: input.matriculaIds,
    },
    input.overrides
  )

  const criados: string[] = []
  const mensalidades: Record<string, unknown>[] = []
  let semResponsavel = 0

  if (resolucao.simulados.length > 0) {
    const { data: ano } = await supabase
      .from('academico_anos_letivos')
      .select('data_inicio')
      .eq('id', anoLetivoId)
      .maybeSingle()
    const anoRef = ano?.data_inicio
      ? anoDeDataISO(String(ano.data_inicio).slice(0, 10))
      : new Date().getFullYear()

    const planos: Record<string, unknown>[] = []
    for (const s of resolucao.simulados) {
      if (!s.responsavelId) semResponsavel++
      const qtd = s.mesFinal - s.mesInicial + 1
      const planoId = crypto.randomUUID()
      criados.push(planoId)
      planos.push({
        id: planoId,
        school_id: schoolId,
        matricula_id: s.matricula.id,
        ano_letivo_id: anoLetivoId,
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
        const vencimentoBase = calcularVencimento(a, m, s.dia)
        mensalidades.push({
          plano_id: planoId,
          competencia: comp,
          numero_parcela: idx + 1,
          valor: s.valor,
          vencimento:
            idx === 0
              ? ajustarVencimentoPrimeiraParcela(vencimentoBase, s.matricula.data_matricula)
              : vencimentoBase,
          situacao: 'pendente',
        })
      }
    }

    try {
      for (const lote of chunks(planos, 200)) {
        const { error } = await supabase.from('faturamento_planos').insert(lote)
        if (error) throw error
      }
      for (const lote of chunks(mensalidades, 500)) {
        const { error } = await supabase.from('faturamento_mensalidades').insert(lote)
        if (error) throw error
      }
    } catch {
      if (criados.length > 0) {
        await supabase
          .from('faturamento_planos')
          .delete()
          .in('id', criados)
          .then(() => undefined, () => undefined)
      }
      throw new Error('Não foi possível gerar os planos — nenhuma alteração foi aplicada')
    }
  }

  let cobrancasEnfileiradas = 0
  if (criados.length > 0) {
    try {
      const enfileirado = await enfileirarCobrancasAutomaticas({
        schoolId,
        anoLetivoId,
        planoIds: criados,
      })
      cobrancasEnfileiradas = enfileirado.enfileiradas
    } catch {
      cobrancasEnfileiradas = 0
    }
  }

  if (criados.length > 0 || resolucao.inconsistencia.length > 0) {
    try {
      await registrarAuditoriaAgregada({
        school_id: schoolId,
        pessoa_id: pessoaId || null,
        modulo: 'Faturamento',
        entidade: 'faturamento_planos',
        resumo: {
          quantidade: criados.length,
          preservados: resolucao.preservados,
          nao_afetadas: resolucao.naoAfetadas,
          sem_responsavel: semResponsavel,
          inconsistencias: resolucao.inconsistencia.length,
        },
        dados_novos: {
          operacao: origem,
          ano_letivo_id: anoLetivoId,
          mensalidades_criadas: mensalidades.length,
          cobrancas_enfileiradas: cobrancasEnfileiradas,
        },
      })
    } catch {
      // Auditoria best-effort: não impede a geração.
    }
  }

  return {
    planosCriados: criados.length,
    mensalidadesCriadas: mensalidades.length,
    preservados: resolucao.preservados,
    naoAfetadas: resolucao.naoAfetadas,
    semResponsavel,
    inconsistencias: resolucao.inconsistencia,
    cobrancasEnfileiradas,
    criados,
  }
}

export async function gerarPlanoAutomaticoDaMatricula(input: {
  schoolId: string
  anoLetivoId: string
  matriculaId: string
  pessoaId?: string | null
}): Promise<ResultadoGeracaoAutomatica> {
  return gerarPlanosAutomaticos({
    schoolId: input.schoolId,
    anoLetivoId: input.anoLetivoId,
    matriculaIds: [input.matriculaId],
    pessoaId: input.pessoaId,
    origem: 'geracao_automatica_matricula',
  })
}

export async function simularPlanosAutomaticos(
  schoolId: string,
  abrangencia: Abrangencia,
  overrides?: Partial<ConfigInput>
): Promise<{
  preservados: number
  naoAfetadas: number
  inconsistencia: InconsistenciaGeracao[]
  simulados: PlanoSimulado[]
}> {
  return resolverPlanos(schoolId, abrangencia, overrides)
}
