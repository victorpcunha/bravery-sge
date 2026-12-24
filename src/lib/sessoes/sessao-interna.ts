import { createHash, randomBytes } from 'node:crypto'
import { cookies, headers } from 'next/headers'
import { getSupabaseAdmin } from '@/lib/auth'
import {
  COOKIE_SESSAO_INTERNA,
  HEADER_ABA_INTERNA,
} from '@/lib/sessoes/constantes'
import { SessaoError, type CodigoErroSessao } from '@/lib/sessoes/erros'
import type { PermissoesPorRecurso } from '@/lib/actions/perfis'

export type StatusValidacaoInterna =
  | 'ativa'
  | 'substituida'
  | 'encerrada'
  | 'expirada'
  | 'ausente'
  | 'aba_nao_autorizada'

export type ResultadoValidacaoInterna = {
  status: StatusValidacaoInterna
  id?: string
  auth_user_id?: string
  pessoa_id?: string | null
  email?: string | null
  iniciada_em?: string
  servidor_agora?: string
}

export type SessaoInternaAtiva = {
  sessaoId: string
  authUserId: string
  pessoaId: string | null
  email: string | null
  iniciadaEm: string
  servidorAgora: string
}

export type ContextoPessoa = {
  id: string
  nomeCompleto: string
  email: string | null
  isSuperAdmin: boolean
  schoolId: string | null
}

export type ContextoSessaoInterna = {
  sessao: SessaoInternaAtiva
  pessoa: ContextoPessoa | null
  isSuperAdmin: boolean
  escolas: { id: string; nome_escola: string }[]
  schoolIds: string[]
  escolaPadraoId: string | null
  permissoes: PermissoesPorRecurso
  anoLetivoAtivo: { id: string; descricao: string } | null
  servidorAgora: string
}

export function gerarTokenOpaco(bytes = 32): string {
  return randomBytes(bytes).toString('base64url')
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export async function lerCredenciaisSessao(): Promise<{
  token: string | null
  abaToken: string | null
  cookieStore: Awaited<ReturnType<typeof cookies>>
}> {
  const cookieStore = await cookies()
  const token = cookieStore.get(COOKIE_SESSAO_INTERNA)?.value || null
  const abaToken = (await headers()).get(HEADER_ABA_INTERNA) || null
  return { token, abaToken, cookieStore }
}

export async function definirCookieSessaoInterna(token: string): Promise<void> {
  const cookieStore = await cookies()
  cookieStore.set(COOKIE_SESSAO_INTERNA, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  })
}

export async function limparCookieSessaoInterna(): Promise<void> {
  const cookieStore = await cookies()
  cookieStore.set(COOKIE_SESSAO_INTERNA, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  })
}

export async function validarSessaoInterna(
  opcoes: { tocarPresenca?: boolean } = {}
): Promise<ResultadoValidacaoInterna> {
  const { token, abaToken } = await lerCredenciaisSessao()
  if (!token || !abaToken) return { status: 'ausente' }

  const supabase = getSupabaseAdmin()
  const { data, error } = await supabase.rpc('sessao_interna_validar', {
    p_token_hash: hashToken(token),
    p_aba_token_hash: hashToken(abaToken),
    p_tocar_presenca: opcoes.tocarPresenca === true,
  })
  if (error) throw new Error(error.message)
  const row = (Array.isArray(data) ? data[0] : data) as ResultadoValidacaoInterna | null
  if (!row) return { status: 'ausente' }
  return row
}

function erroParaStatus(status: StatusValidacaoInterna): SessaoError {
  const mapa: Record<StatusValidacaoInterna, CodigoErroSessao> = {
    ativa: 'SESSAO_AUSENTE',
    ausente: 'SESSAO_AUSENTE',
    substituida: 'SESSAO_SUBSTITUIDA',
    encerrada: 'SESSAO_ENCERRADA',
    expirada: 'SESSAO_EXPIRADA',
    aba_nao_autorizada: 'ABA_NAO_AUTORIZADA',
  }
  return new SessaoError(mapa[status])
}

export async function exigirSessaoInterna(
  opcoes: { tocarPresenca?: boolean } = {}
): Promise<SessaoInternaAtiva> {
  const resultado = await validarSessaoInterna(opcoes)
  if (resultado.status !== 'ativa' || !resultado.id || !resultado.auth_user_id) {
    throw erroParaStatus(resultado.status)
  }
  return {
    sessaoId: resultado.id,
    authUserId: resultado.auth_user_id,
    pessoaId: resultado.pessoa_id ?? null,
    email: resultado.email ?? null,
    iniciadaEm: resultado.iniciada_em || new Date().toISOString(),
    servidorAgora: resultado.servidor_agora || new Date().toISOString(),
  }
}

export async function criarSessaoInterna(params: {
  authUserId: string
  pessoaId: string | null
  email: string | null
  token: string
  abaToken: string
  userAgent: string | null
  encerrarSessoesUsuario: boolean
  encerrarSessaoId: string | null
}): Promise<{ id: string }> {
  const supabase = getSupabaseAdmin()
  const { data, error } = await supabase.rpc('sessao_interna_criar', {
    p_auth_user_id: params.authUserId,
    p_pessoa_id: params.pessoaId,
    p_email: params.email,
    p_token_hash: hashToken(params.token),
    p_aba_token_hash: hashToken(params.abaToken),
    p_user_agent: params.userAgent,
    p_encerrar_sessoes_usuario: params.encerrarSessoesUsuario,
    p_encerrar_sessao_id: params.encerrarSessaoId,
  })
  if (error) throw new Error(error.message)
  const row = (Array.isArray(data) ? data[0] : data) as { id?: string } | null
  return { id: row?.id || '' }
}

export async function agendarFechamentoSessao(
  token: string,
  abaToken: string
): Promise<boolean> {
  const supabase = getSupabaseAdmin()
  const { data, error } = await supabase.rpc('sessao_interna_agendar_fechamento', {
    p_token_hash: hashToken(token),
    p_aba_token_hash: hashToken(abaToken),
  })
  if (error) return false
  return data === true
}

export async function encerrarSessaoInterna(
  token: string,
  abaToken: string,
  motivo: string
): Promise<boolean> {
  const supabase = getSupabaseAdmin()
  const { data, error } = await supabase.rpc('sessao_interna_encerrar', {
    p_token_hash: hashToken(token),
    p_aba_token_hash: hashToken(abaToken),
    p_motivo: motivo,
  })
  if (error) throw new Error(error.message)
  return data === true
}

export type SessaoInternaPersistida = {
  id: string
  auth_user_id: string
  pessoa_id: string | null
  email: string | null
  status: string
  criada_em: string | null
}

/** Leitura administrativa pelo segredo do cookie, sem exigir o token da guia. */
export async function obterSessaoPorTokenCookie(
  token: string
): Promise<SessaoInternaPersistida | null> {
  const supabase = getSupabaseAdmin()
  const { data, error } = await supabase
    .from('sessoes_internas')
    .select('id, auth_user_id, pessoa_id, email, status, criada_em, presenca_expira_em, fechar_em')
    .eq('token_hash', hashToken(token))
    .maybeSingle()
  if (error || !data) return null
  const row = data as SessaoInternaPersistida & {
    presenca_expira_em?: string | null
    fechar_em?: string | null
  }
  if (row.status !== 'ativa') return row
  const agora = Date.now()
  if (row.presenca_expira_em && new Date(row.presenca_expira_em).getTime() <= agora) return row
  if (row.fechar_em && new Date(row.fechar_em).getTime() <= agora) return row
  return row
}

type ContextoBruto = {
  pessoa:
    | {
        id?: string
        nomeCompleto?: string
        email?: string | null
        isSuperAdmin?: boolean
        schoolId?: string | null
      }
    | null
  isSuperAdmin?: boolean
  escolas?: { id: string; nome_escola: string }[]
  schoolIds?: string[]
  escolaPadraoId?: string | null
  permissoes?: PermissoesPorRecurso
  anoLetivoAtivo?: { id: string; descricao: string } | null
}

export async function montarContextoPorSessao(
  sessao: SessaoInternaAtiva
): Promise<ContextoSessaoInterna> {
  const supabase = getSupabaseAdmin()
  const { data, error } = await supabase.rpc('sessao_interna_contexto', {
    p_auth_user_id: sessao.authUserId,
    p_pessoa_id: sessao.pessoaId,
    p_email: sessao.email,
  })
  if (error) throw new Error(error.message)
  const bruto = (Array.isArray(data) ? data[0] : data) as ContextoBruto | null
  const pessoa: ContextoPessoa | null = bruto?.pessoa?.id
    ? {
        id: String(bruto.pessoa.id),
        nomeCompleto: String(bruto.pessoa.nomeCompleto || sessao.email || 'Usuário'),
        email: bruto.pessoa.email ?? sessao.email,
        isSuperAdmin: bruto.pessoa.isSuperAdmin === true,
        schoolId: bruto.pessoa.schoolId ?? null,
      }
    : null

  return {
    sessao,
    pessoa,
    isSuperAdmin: bruto?.isSuperAdmin === true,
    escolas: bruto?.escolas || [],
    schoolIds: bruto?.schoolIds || [],
    escolaPadraoId: bruto?.escolaPadraoId ?? null,
    permissoes: bruto?.permissoes || {},
    anoLetivoAtivo: bruto?.anoLetivoAtivo || null,
    servidorAgora: sessao.servidorAgora,
  }
}

export async function obterContextoSessaoInterna(
  tocarPresenca = true
): Promise<ContextoSessaoInterna> {
  const sessao = await exigirSessaoInterna({ tocarPresenca })
  return montarContextoPorSessao(sessao)
}
