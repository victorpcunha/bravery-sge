import { getSupabaseAdmin } from '@/lib/auth'
import { buscarMatriculasReferencia } from '@/lib/actions/matricula-referencia'

const supabase = getSupabaseAdmin()

export type SessaoPortalAluno = {
  alunoId: string
  nome: string
  turmaNome: string | null
  etapaNome: string | null
  turnos: string[]
  principal: boolean
  anoLetivoId: string
}

export type SessaoPortalDados = {
  responsavel: { id: string; nome: string; email: string }
  termoPendente: boolean
  termoVersao: number | null
  alunos: SessaoPortalAluno[]
}

/**
 * Carrega os dados da sessão do responsável (pessoa, termo LGPD, vínculos e
 * matrícula de referência) em ondas paralelas: 1 rodada para pessoa/termo/
 * aceites/vínculos e 1 consulta em lote para as matrículas de todos os alunos.
 */
export async function carregarSessaoPortalDados(
  responsavelId: string,
  schoolId?: string
): Promise<SessaoPortalDados> {
  const [respRes, termoRes, aceitesRes, vinculosRes] = await Promise.all([
    supabase
      .from('people')
      .select('id, nome_completo, email, portal_acesso_habilitado')
      .eq('id', responsavelId)
      .maybeSingle(),
    supabase.from('portal_termos').select('id, versao').eq('ativo', true).maybeSingle(),
    supabase.from('portal_aceites').select('termo_id').eq('responsavel_id', responsavelId),
    supabase
      .from('responsavel_alunos')
      .select('aluno_id, principal, aluno:aluno_id(id, nome_completo)')
      .eq('responsavel_id', responsavelId),
  ])

  const r = respRes.data as unknown as {
    id: string
    nome_completo: string
    email: string
    portal_acesso_habilitado?: boolean
  } | null

  if (!r || r.portal_acesso_habilitado !== true) throw new Error('Acesso negado')

  const termoAtivo = termoRes.data as unknown as { id: string; versao: number } | null
  const aceites = (aceitesRes.data || []) as unknown as Array<{ termo_id: string }>
  const termoPendente = termoAtivo ? !aceites.some((a) => a.termo_id === termoAtivo.id) : true

  const vinculos = (vinculosRes.data || []) as unknown as Array<{
    aluno_id: string
    principal: boolean
    aluno: { id: string; nome_completo: string } | null
  }>

  const alunoIds = vinculos.filter((v) => v.aluno).map((v) => v.aluno_id)
  const matriculas = await buscarMatriculasReferencia(alunoIds, undefined, schoolId, true)

  const alunos: SessaoPortalAluno[] = []
  for (const v of vinculos) {
    if (!v.aluno) continue
    const mat = matriculas.get(v.aluno_id)
    if (!mat) continue
    alunos.push({
      alunoId: v.aluno_id,
      nome: v.aluno.nome_completo,
      turmaNome: mat.turma_nome || '—',
      etapaNome: mat.etapa_nome,
      turnos: mat.turnos,
      principal: v.principal || false,
      anoLetivoId: mat.ano_letivo_id,
    })
  }

  alunos.sort(
    (a, b) => Number(b.principal) - Number(a.principal) || a.nome.localeCompare(b.nome, 'pt-BR')
  )

  return {
    responsavel: { id: r.id, nome: r.nome_completo, email: r.email },
    termoPendente,
    termoVersao: termoAtivo?.versao ?? null,
    alunos,
  }
}
