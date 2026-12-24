import { cookies, headers } from 'next/headers'
import { getSupabaseAdmin } from '@/lib/auth'
import {
  COOKIE_SESSAO_PORTAL,
  PORTAL_AVISO_MINUTOS,
} from '@/lib/sessoes/constantes'
import { SessaoError } from '@/lib/sessoes/erros'
import { gerarTokenOpaco, hashToken } from '@/lib/sessoes/sessao-interna'

export type SessaoPortalPersistida = {
  status: 'ativa' | 'expirada' | 'encerrada' | 'ausente'
  id?: string
  auth_user_id?: string
  person_id?: string
  expira_em?: string
  ultima_atividade_em?: string
  servidor_agora?: string
  renovou?: boolean
  em_aviso?: boolean
}

export async function lerTokenSessaoPortal(): Promise<string | null> {
  const cookieStore = await cookies()
  return cookieStore.get(COOKIE_SESSAO_PORTAL)?.value || null
}

export async function definirCookieSessaoPortal(token: string): Promise<void> {
  const cookieStore = await cookies()
  cookieStore.set(COOKIE_SESSAO_PORTAL, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24,
  })
}

export async function limparCookieSessaoPortal(): Promise<void> {
  const cookieStore = await cookies()
  cookieStore.set(COOKIE_SESSAO_PORTAL, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  })
}

export async function obterSessaoPortalPorToken(
  token: string
): Promise<SessaoPortalPersistida> {
  const supabase = getSupabaseAdmin()
  const { data, error } = await supabase.rpc('sessao_portal_obter', {
    p_token_hash: hashToken(token),
  })
  if (error) throw new Error(error.message)
  const row = (Array.isArray(data) ? data[0] : data) as SessaoPortalPersistida | null
  return row || { status: 'ausente' }
}

export async function criarSessaoPortalServidor(params: {
  authUserId: string
  personId: string
}): Promise<{ token: string; sessao: SessaoPortalPersistida }> {
  const token = gerarTokenOpaco(32)
  let userAgent: string | null = null
  try {
    userAgent = (await headers()).get('user-agent')
  } catch {
    userAgent = null
  }
  const supabase = getSupabaseAdmin()
  const { data, error } = await supabase.rpc('sessao_portal_criar', {
    p_auth_user_id: params.authUserId,
    p_person_id: params.personId,
    p_token_hash: hashToken(token),
    p_user_agent: userAgent,
  })
  if (error) throw new Error(error.message)
  const sessao = (Array.isArray(data) ? data[0] : data) as SessaoPortalPersistida
  return { token, sessao }
}

export async function registrarAtividadeSessaoPortal(
  renovarEmAviso: boolean
): Promise<SessaoPortalPersistida> {
  const token = await lerTokenSessaoPortal()
  if (!token) return { status: 'ausente' }
  const supabase = getSupabaseAdmin()
  const { data, error } = await supabase.rpc('sessao_portal_registrar_atividade', {
    p_token_hash: hashToken(token),
    p_renovar_em_aviso: renovarEmAviso,
  })
  if (error) throw new Error(error.message)
  const row = (Array.isArray(data) ? data[0] : data) as SessaoPortalPersistida | null
  return row || { status: 'ausente' }
}

export async function encerrarSessaoPortalServidor(motivo: string): Promise<boolean> {
  const token = await lerTokenSessaoPortal()
  if (!token) return false
  const supabase = getSupabaseAdmin()
  const { data, error } = await supabase.rpc('sessao_portal_encerrar', {
    p_token_hash: hashToken(token),
    p_motivo: motivo,
  })
  if (error) throw new Error(error.message)
  return data === true
}

export async function exigirSessaoPortal(): Promise<{
  id: string
  authUserId: string
  personId: string
  expiraEm: string
  servidorAgora: string
}> {
  const token = await lerTokenSessaoPortal()
  if (!token) throw new SessaoError('SESSAO_PORTAL_EXPIRADA')
  const sessao = await obterSessaoPortalPorToken(token)
  if (
    sessao.status !== 'ativa' ||
    !sessao.id ||
    !sessao.auth_user_id ||
    !sessao.person_id ||
    !sessao.expira_em
  ) {
    throw new SessaoError('SESSAO_PORTAL_EXPIRADA')
  }
  return {
    id: sessao.id,
    authUserId: sessao.auth_user_id,
    personId: sessao.person_id,
    expiraEm: sessao.expira_em,
    servidorAgora: sessao.servidor_agora || new Date().toISOString(),
  }
}

export function estaEmAvisoPortal(expiraEm: string, servidorAgora: string): boolean {
  const restanteMs = new Date(expiraEm).getTime() - new Date(servidorAgora).getTime()
  return restanteMs <= PORTAL_AVISO_MINUTOS * 60 * 1000
}
