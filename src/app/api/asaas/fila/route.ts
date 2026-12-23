import { getSupabaseAdmin, getSupabaseClient } from '@/lib/auth'
import { processarFilaAsaas, varreduraEmissoesPendentes } from '@/lib/asaas-fila'
import { validarEscolaDaPessoa, validarPermissao } from '@/lib/actions/perfis'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

function bearerToken(request: Request): string {
  const auth = (request.headers.get('authorization') || '').trim()
  if (!auth.toLowerCase().startsWith('bearer ')) return ''
  return auth.slice(7).trim()
}

export async function POST(request: Request) {
  const token = bearerToken(request)
  if (!token) return Response.json({ error: 'Não autorizado' }, { status: 401 })

  try {
    const { data: authData, error: authError } = await getSupabaseClient().auth.getUser(token)
    const user = authData?.user
    if (authError || !user?.email) {
      return Response.json({ error: 'Não autorizado' }, { status: 401 })
    }

    const admin = getSupabaseAdmin()
    const { data: pessoa } = await admin
      .from('people')
      .select('id, is_super_admin, school_id')
      .eq('email', user.email.toLowerCase().trim())
      .order('is_super_admin', { ascending: false })
      .limit(1)
      .maybeSingle()

    const p = pessoa as { id: string; is_super_admin?: boolean | null; school_id?: string | null } | null
    if (!p) return Response.json({ error: 'Não autorizado' }, { status: 403 })

    let body: { schoolId?: string | null; varrer?: boolean } = {}
    try {
      body = (await request.json()) as { schoolId?: string | null; varrer?: boolean }
    } catch {
      body = {}
    }
    const schoolId = typeof body.schoolId === 'string' && body.schoolId ? body.schoolId : null

    if (schoolId) {
      if (!p.is_super_admin && p.school_id !== schoolId) {
        return Response.json({ error: 'Acesso negado: escola não permitida' }, { status: 403 })
      }
      await validarEscolaDaPessoa(p.id, schoolId)
    } else if (!p.is_super_admin) {
      return Response.json({ error: 'Acesso negado: permissão insuficiente' }, { status: 403 })
    }

    const [podeCobrancas, podeVisao] = await Promise.all([
      validarPermissao(p.id, 'faturamento.cobrancas', 'visualizar'),
      validarPermissao(p.id, 'faturamento.visao-geral', 'visualizar'),
    ])
    if (!podeCobrancas && !podeVisao) {
      return Response.json({ error: 'Acesso negado: permissão insuficiente' }, { status: 403 })
    }

    let enfileiradas = 0
    if (body.varrer !== false) {
      try {
        const varredura = await varreduraEmissoesPendentes({
          schoolId: schoolId || undefined,
          limitePlanos: 2000,
        })
        enfileiradas = varredura.enfileiradas
      } catch {
        enfileiradas = 0
      }
    }

    const ciclo = await processarFilaAsaas({
      schoolId: schoolId || undefined,
      limiteItens: 5,
      orcamentoMs: 12000,
      origemAuditoria: 'processamento_oportunista',
    })

    return Response.json({
      enfileiradas,
      processadas: ciclo.processadas,
      sucesso: ciclo.sucesso,
      falhas: ciclo.falhas,
      restantes: ciclo.restantes,
    })
  } catch (e) {
    const mensagem = e instanceof Error ? e.message : ''
    if (/Acesso negado/i.test(mensagem)) {
      return Response.json({ error: 'Acesso negado' }, { status: 403 })
    }
    return Response.json({ error: 'Falha ao processar a fila' }, { status: 500 })
  }
}
