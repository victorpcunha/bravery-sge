import { getSupabaseAdmin } from '@/lib/auth'
import {
  classificarTurma,
  codigoTurma,
  listaDias,
  nomesTurnos,
  type CategoriaTurma,
} from '@/lib/matriculas-regras'

const supabase = getSupabaseAdmin()

export type BuscarReferenciaInput = {
  alunoId: string
  anoLetivoId?: string
  schoolId?: string
  apenasAtivas?: boolean
}

export type MatriculaReferencia = {
  id: string
  school_id: string
  aluno_id: string
  ano_letivo_id: string
  turma_id: string
  turma_nome: string
  tipo_codigo: string
  categoria: CategoriaTurma
  etapa_nome: string | null
  turnos: string[]
  dias_funcionamento: string[]
  data_matricula: string | null
  data_saida: string | null
  ativo: boolean
  situacao: string
}

type Candidata = MatriculaReferencia & { created_at: string | null }

const PESO_CATEGORIA: Record<CategoriaTurma, number> = {
  curricular: 0,
  aee: 1,
  complementar: 2,
  outra: 3,
}

function mapear(row: any): Candidata {
  const categoria = classificarTurma(row?.turma?.tipos_turma)
  return {
    id: row.id,
    school_id: row.school_id,
    aluno_id: row.aluno_id,
    ano_letivo_id: row.ano_letivo_id,
    turma_id: row.turma_id,
    turma_nome: row.turma?.nome || 'Turma',
    tipo_codigo: codigoTurma(row.turma?.tipos_turma),
    categoria,
    etapa_nome: categoria === 'aee' || categoria === 'complementar'
      ? null
      : row.etapa?.etapa_nome || null,
    turnos: nomesTurnos(row.turma?.turnos),
    dias_funcionamento: listaDias(row.turma?.dias_funcionamento),
    data_matricula: row.data_matricula ? String(row.data_matricula).slice(0, 10) : null,
    data_saida: row.data_saida ? String(row.data_saida).slice(0, 10) : null,
    ativo: !!row.ativo,
    situacao: row.situacao || '',
    created_at: row.created_at || null,
  }
}

function comparar(a: Candidata, b: Candidata): number {
  const categoria = PESO_CATEGORIA[a.categoria] - PESO_CATEGORIA[b.categoria]
  if (categoria !== 0) return categoria

  const ativoA = a.ativo && a.situacao === 'Ativo' ? 0 : 1
  const ativoB = b.ativo && b.situacao === 'Ativo' ? 0 : 1
  if (ativoA !== ativoB) return ativoA - ativoB

  const dataA = a.data_matricula || ''
  const dataB = b.data_matricula || ''
  if (dataA !== dataB) return dataB.localeCompare(dataA)

  return String(b.created_at || '').localeCompare(String(a.created_at || ''))
}

function semCreatedAt(candidata: Candidata): MatriculaReferencia {
  const { created_at: _created, ...referencia } = candidata
  return referencia
}

function selecionar(candidatas: Candidata[], apenasAtivas: boolean): MatriculaReferencia | null {
  const filtradas = apenasAtivas
    ? candidatas.filter((c) => c.ativo && c.situacao === 'Ativo')
    : candidatas
  if (filtradas.length === 0) return null
  return semCreatedAt([...filtradas].sort(comparar)[0])
}

const SELECT = 'id, school_id, aluno_id, ano_letivo_id, turma_id, data_matricula, data_saida, ativo, situacao, created_at, turma:turma_id(nome, tipos_turma, turnos, dias_funcionamento), etapa:etapa_ensino_id(etapa_nome)'

export async function buscarMatriculaReferencia(
  input: BuscarReferenciaInput
): Promise<MatriculaReferencia | null> {
  let query = supabase
    .from('academico_matriculas')
    .select(SELECT)
    .eq('aluno_id', input.alunoId)

  if (input.anoLetivoId) query = query.eq('ano_letivo_id', input.anoLetivoId)
  if (input.schoolId) query = query.eq('school_id', input.schoolId)

  const { data, error } = await query
  if (error) throw error

  return selecionar(((data || []) as any[]).map(mapear), input.apenasAtivas !== false)
}

export async function buscarMatriculasReferencia(
  alunoIds: string[],
  anoLetivoId?: string,
  schoolId?: string,
  apenasAtivas = true
): Promise<Map<string, MatriculaReferencia>> {
  const resultado = new Map<string, MatriculaReferencia>()
  if (alunoIds.length === 0) return resultado

  let query = supabase
    .from('academico_matriculas')
    .select(SELECT)
    .in('aluno_id', alunoIds)

  if (anoLetivoId) query = query.eq('ano_letivo_id', anoLetivoId)
  if (schoolId) query = query.eq('school_id', schoolId)

  const { data, error } = await query

  if (error) throw error

  const porAluno = new Map<string, Candidata[]>()
  for (const row of (data || []) as any[]) {
    const candidata = mapear(row)
    const lista = porAluno.get(candidata.aluno_id) || []
    lista.push(candidata)
    porAluno.set(candidata.aluno_id, lista)
  }

  for (const [alunoId, candidatas] of porAluno) {
    const referencia = selecionar(candidatas, apenasAtivas)
    if (referencia) resultado.set(alunoId, referencia)
  }

  return resultado
}
