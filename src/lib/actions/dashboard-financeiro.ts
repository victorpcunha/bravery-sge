'use server'

import { getSupabaseAdmin } from '@/lib/auth'
import { validarEscolaDaPessoa, validarPermissao } from './perfis'
import {
  calcularResumoFinanceiro,
  classificarTipoCobranca,
  hojeISO,
} from '@/lib/faturamento-calculo'
import type {
  DashboardFinanceiroData,
  DashboardFinanceiroFiltros,
  FiltroTipoCobranca,
  ParcelaFinanceira,
  TipoCobranca,
} from '@/lib/faturamento-tipos'

const supabase = getSupabaseAdmin()

const RECURSO_VISAO_GERAL = 'faturamento.visao-geral'
const RECURSO_COBRANCAS = 'faturamento.cobrancas'
const TAMANHO_PAGINA = 1000
const TAMANHO_CHUNK = 200

type AnoLetivoRow = {
  id: string
  descricao: string | null
  status: string | null
  data_inicio: string | null
}

type PlanoRow = {
  id: string
  matricula_id: string
}

type MatriculaInfoRow = {
  id?: string | null
  aluno?: { nome_completo?: string | null } | null
  turma?: { nome?: string | null; tipos_turma?: unknown } | null
}

type MensalidadeRow = {
  id: string
  plano_id: string
  competencia: string
  numero_parcela: number
  valor: number | string
  vencimento: string
  situacao: 'pendente' | 'pago' | 'cancelado' | 'isento'
  pago_em: string | null
}

type MatriculaPlanoInfo = {
  aluno_nome: string
  turma_nome: string
  tipo_cobranca: TipoCobranca
}

function chunks<T>(lista: T[], tamanho: number): T[][] {
  const resultado: T[][] = []
  for (let i = 0; i < lista.length; i += tamanho) {
    resultado.push(lista.slice(i, i + tamanho))
  }
  return resultado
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
    if (from > 500000) break
  }

  return todos
}

async function contarAlunosSemResponsavelFinanceiro(
  schoolId: string,
  anoLetivoId: string
): Promise<number> {
  const { data: matsData, error } = await supabase
    .from('academico_matriculas')
    .select('aluno_id')
    .eq('school_id', schoolId)
    .eq('ano_letivo_id', anoLetivoId)
    .eq('ativo', true)
    .eq('situacao', 'Ativo')
  if (error) throw new Error(error.message)

  const alunoIds = [...new Set(((matsData || []) as Array<{ aluno_id?: string | null }>).map((m) => m.aluno_id).filter(Boolean) as string[])]
  if (alunoIds.length === 0) return 0

  const resolvidos = new Set<string>()
  for (const lote of chunks(alunoIds, TAMANHO_CHUNK)) {
    const { data: vinculos } = await supabase
      .from('responsavel_alunos')
      .select('aluno_id, responsavel_financeiro, responsavel:responsavel_id(ativo)')
      .in('aluno_id', lote)
      .eq('responsavel_financeiro', true)
    for (const v of ((vinculos || []) as any[])) {
      if (v.responsavel?.ativo === false) continue
      resolvidos.add(String(v.aluno_id))
    }
  }
  return alunoIds.filter((id) => !resolvidos.has(id)).length
}

function anoDoAnoLetivo(ano: AnoLetivoRow): number {
  const daDescricao = String(ano.descricao || '').match(/\d{4}/)?.[0]
  if (daDescricao) return Number(daDescricao)
  const doInicio = String(ano.data_inicio || '').slice(0, 4)
  if (/^\d{4}$/.test(doInicio)) return Number(doInicio)
  return new Date().getFullYear()
}

export async function getDashboardFinanceiro(
  schoolId: string | null,
  pessoaId: string | null,
  filtros?: DashboardFinanceiroFiltros
): Promise<DashboardFinanceiroData> {
  if (!schoolId) throw new Error('Selecione uma unidade escolar')
  if (!pessoaId) throw new Error('Usuário não identificado')

  await validarEscolaDaPessoa(pessoaId, schoolId)

  const { data: pessoa } = await supabase
    .from('people')
    .select('id')
    .eq('id', pessoaId)
    .maybeSingle()
  if (!pessoa) throw new Error('Usuário não identificado')

  const podeVisaoGeral = await validarPermissao(pessoaId, RECURSO_VISAO_GERAL, 'visualizar')
  const podeCobrancas = await validarPermissao(pessoaId, RECURSO_COBRANCAS, 'visualizar')
  if (!podeVisaoGeral && !podeCobrancas) {
    throw new Error('Acesso negado: permissão insuficiente')
  }

  const mesAtual = new Date().getMonth() + 1
  const mesInformado = Number(filtros?.mesReferencia)
  const mesReferencia =
    Number.isInteger(mesInformado) && mesInformado >= 1 && mesInformado <= 12
      ? mesInformado
      : mesAtual

  const tiposValidos: FiltroTipoCobranca[] = ['todas', 'curricular', 'aee_complementar']
  const tipo: FiltroTipoCobranca =
    filtros?.tipo && tiposValidos.includes(filtros.tipo) ? filtros.tipo : 'todas'

  let anos: AnoLetivoRow[] = []
  const parcelas: ParcelaFinanceira[] = []

  try {
    const { data: anosData, error: erroAnos } = await supabase
      .from('academico_anos_letivos')
      .select('id, descricao, status, data_inicio')
      .eq('school_id', schoolId)
      .order('descricao', { ascending: false })
    if (erroAnos) throw new Error(erroAnos.message)
    anos = (anosData || []) as AnoLetivoRow[]

    const filtroAnoValido =
      filtros?.anoLetivoId && anos.some((ano) => ano.id === filtros.anoLetivoId)
        ? filtros.anoLetivoId
        : null
    const anoSelecionado =
      (filtroAnoValido ? anos.find((ano) => ano.id === filtroAnoValido) : null) ||
      anos.find((ano) => ano.status === 'ativo') ||
      null

    if (anoSelecionado) {
      const planos = await buscarTodasAsPaginas<PlanoRow>((from, to) =>
        supabase
          .from('faturamento_planos')
          .select('id, matricula_id')
          .eq('school_id', schoolId)
          .eq('ano_letivo_id', anoSelecionado.id)
          .order('id')
          .range(from, to)
      )

      if (planos.length > 0) {
        const matriculaIds = [...new Set(planos.map((p) => p.matricula_id).filter(Boolean))]
        const infoPorMatricula = new Map<string, MatriculaPlanoInfo>()

        for (const lote of chunks(matriculaIds, TAMANHO_CHUNK)) {
          const { data: matsData, error: erroMats } = await supabase
            .from('academico_matriculas')
            .select('id, aluno:aluno_id(nome_completo), turma:turma_id(nome, tipos_turma)')
            .in('id', lote)
          if (erroMats) throw new Error(erroMats.message)

          for (const row of (matsData || []) as MatriculaInfoRow[]) {
            if (!row.id) continue
            infoPorMatricula.set(row.id, {
              aluno_nome: row.aluno?.nome_completo || 'Aluno',
              turma_nome: row.turma?.nome || '—',
              tipo_cobranca: classificarTipoCobranca(row.turma?.tipos_turma),
            })
          }
        }

        const planoParaMatricula = new Map(planos.map((p) => [p.id, p.matricula_id]))
        const planoIds = planos.map((p) => p.id)

        for (const lote of chunks(planoIds, TAMANHO_CHUNK)) {
          const mensalidades = await buscarTodasAsPaginas<MensalidadeRow>((from, to) =>
            supabase
              .from('faturamento_mensalidades')
              .select(
                'id, plano_id, competencia, numero_parcela, valor, vencimento, situacao, pago_em'
              )
              .in('plano_id', lote)
              .order('id')
              .range(from, to)
          )

          for (const m of mensalidades) {
            const matriculaId = planoParaMatricula.get(m.plano_id)
            if (!matriculaId) continue
            const info = infoPorMatricula.get(matriculaId)
            if (!info) continue
            parcelas.push({
              id: m.id,
              plano_id: m.plano_id,
              matricula_id: matriculaId,
              competencia: String(m.competencia || '').slice(0, 10),
              numero_parcela: Number(m.numero_parcela) || 0,
              valor: Number(m.valor) || 0,
              vencimento: String(m.vencimento || '').slice(0, 10),
              situacao: m.situacao,
              pago_em: m.pago_em ? String(m.pago_em).slice(0, 10) : null,
              aluno_nome: info.aluno_nome,
              turma_nome: info.turma_nome,
              tipo_cobranca: info.tipo_cobranca,
            })
          }
        }
      }
    }
  } catch {
    throw new Error('Não foi possível carregar os dados financeiros')
  }

  const filtroAnoValido =
    filtros?.anoLetivoId && anos.some((ano) => ano.id === filtros.anoLetivoId)
      ? filtros.anoLetivoId
      : null
  const anoSelecionado =
    (filtroAnoValido ? anos.find((ano) => ano.id === filtroAnoValido) : null) ||
    anos.find((ano) => ano.status === 'ativo') ||
    null

  const base: DashboardFinanceiroData = {
    permitido: { visaoGeral: podeVisaoGeral, cobrancas: podeCobrancas },
    anosLetivos: anos.map((ano) => ({
      id: ano.id,
      descricao: String(ano.descricao || ''),
      status: String(ano.status || ''),
    })),
    anoLetivoSelecionado: anoSelecionado
      ? { id: anoSelecionado.id, descricao: String(anoSelecionado.descricao || '') }
      : null,
    filtrosAplicados: {
      anoLetivoId: anoSelecionado?.id ?? null,
      mesReferencia,
      tipo,
    },
  }

  if (!anoSelecionado) {
    if (podeVisaoGeral) {
      base.kpis = { previstoMes: 0, recebidoMes: 0, emAberto: 0, vencido: 0, inadimplencia: null }
      base.serieMensal = []
      base.pendenciaResponsavelFinanceiro = {
        quantidade: 0,
        href: `/faturamento?pendencia=sem-responsavel&escola=${schoolId}`,
      }
      base.visaoGlobal = {
        linhas: [
          {
            tipo: 'curricular',
            label: 'Curricular',
            previstoMes: 0,
            recebidoMes: 0,
            vencido: 0,
          },
          {
            tipo: 'aee_complementar',
            label: 'AEE e Complementares',
            previstoMes: 0,
            recebidoMes: 0,
            vencido: 0,
          },
        ],
        total: { previstoMes: 0, recebidoMes: 0, vencido: 0 },
      }
    }
    if (podeCobrancas) {
      base.vencidas = []
      base.proximosVencimentos = []
    }
    return base
  }

  const resumo = calcularResumoFinanceiro(parcelas, {
    hoje: hojeISO(),
    ano: anoDoAnoLetivo(anoSelecionado),
    mesReferencia,
    tipo,
  })

  if (podeVisaoGeral) {
    base.kpis = resumo.kpis
    base.serieMensal = resumo.serieMensal
    base.visaoGlobal = resumo.visaoGlobal
    try {
      const quantidade = await contarAlunosSemResponsavelFinanceiro(schoolId, anoSelecionado.id)
      const params = new URLSearchParams()
      params.set('pendencia', 'sem-responsavel')
      params.set('escola', schoolId)
      params.set('ano', anoSelecionado.id)
      base.pendenciaResponsavelFinanceiro = {
        quantidade,
        href: `/faturamento?${params.toString()}`,
      }
    } catch {
      base.pendenciaResponsavelFinanceiro = undefined
    }
  }
  if (podeCobrancas) {
    base.vencidas = resumo.vencidas
    base.proximosVencimentos = resumo.proximosVencimentos
  }

  return base
}
