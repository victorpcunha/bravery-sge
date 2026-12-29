'use server'

import { createClient } from '@supabase/supabase-js'
import { getSupabaseAdmin } from '@/lib/auth'
import {
  criarSessaoPortalServidor,
  definirCookieSessaoPortal,
  encerrarSessaoPortalServidor,
  limparCookieSessaoPortal,
  obterSessaoPortalPorToken,
  lerTokenSessaoPortal,
  registrarAtividadeSessaoPortal,
  type SessaoPortalPersistida,
} from '@/lib/sessoes/sessao-portal'
import { COOKIE_SESSAO_PORTAL } from '@/lib/sessoes/constantes'
import { exigirSessaoPortal } from '@/lib/sessoes/sessao-portal'
import {
  carregarSessaoPortalDados,
  type SessaoPortalDados,
} from '@/lib/sessoes/sessao-portal-dados'

const ERRO_GENERICO = 'Usuário ou senha inválidos'

function clienteAuthAnonimo() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  )
}

export type EstadoSessaoPortal =
  | { autenticado: false; status: SessaoPortalPersistida['status']; motivo?: 'inatividade' | null }
  | {
      autenticado: true
      status: 'ativa'
      personId: string
      expiraEm: string
      servidorAgora: string
      emAviso: boolean
      renovou?: boolean
    }

function mapearEstado(sessao: SessaoPortalPersistida): EstadoSessaoPortal {
  if (sessao.status !== 'ativa' || !sessao.expira_em) {
    return {
      autenticado: false,
      status: sessao.status,
      motivo: sessao.status === 'expirada' ? 'inatividade' : null,
    }
  }
  const servidorAgora = sessao.servidor_agora || new Date().toISOString()
  return {
    autenticado: true,
    status: 'ativa',
    personId: sessao.person_id || '',
    expiraEm: sessao.expira_em,
    servidorAgora,
    emAviso: sessao.em_aviso === true,
    renovou: sessao.renovou === true,
  }
}

export async function iniciarLoginPortal(input: {
  email: string
  senha: string
  slug?: string | null
  schoolId?: string | null
}): Promise<
  | { status: 'autenticado'; estado: EstadoSessaoPortal; sessao: SessaoPortalDados }
  | { status: 'invalido'; mensagem: string }
> {
  const email = String(input?.email || '').trim().toLowerCase()
  const senha = String(input?.senha || '')
  if (!email || !senha) return { status: 'invalido', mensagem: ERRO_GENERICO }

  const auth = clienteAuthAnonimo()
  const { data: signData, error: authError } = await auth.auth.signInWithPassword({
    email,
    password: senha,
  })
  const user = signData?.user
  const meta = user?.user_metadata || {}
  if (authError || !user || meta.portal_only !== true) {
    return { status: 'invalido', mensagem: ERRO_GENERICO }
  }

  let personId = String(meta.person_id || '')
  if (!personId) {
    const admin = getSupabaseAdmin()
    const { data } = await admin
      .from('people')
      .select('id')
      .eq('email', email)
      .limit(1)
      .maybeSingle()
    personId = data?.id ? String(data.id) : ''
  }
  if (!personId) return { status: 'invalido', mensagem: ERRO_GENERICO }

  // Cria a sessão e carrega os dados do responsável em paralelo: o bootstrap
  // completo volta no mesmo login, sem uma segunda Server Action depois.
  const [{ token, sessao }, dados] = await Promise.all([
    criarSessaoPortalServidor({ authUserId: user.id, personId }),
    carregarSessaoPortalDados(personId, input.schoolId || undefined).catch(() => null),
  ])

  if (!dados) {
    await definirCookieSessaoPortal(token)
    await encerrarSessaoPortalServidor('acesso_negado').catch(() => undefined)
    await limparCookieSessaoPortal().catch(() => undefined)
    return { status: 'invalido', mensagem: ERRO_GENERICO }
  }

  await definirCookieSessaoPortal(token)
  return { status: 'autenticado', estado: mapearEstado(sessao), sessao: dados }
}

export async function obterSessaoPortalAtual(): Promise<EstadoSessaoPortal> {
  const token = await lerTokenSessaoPortal()
  if (!token) return { autenticado: false, status: 'ausente', motivo: null }
  try {
    const sessao = await obterSessaoPortalPorToken(token)
    if (sessao.status !== 'ativa') {
      await limparCookieSessaoPortal().catch(() => undefined)
    }
    return mapearEstado(sessao)
  } catch {
    return { autenticado: false, status: 'ausente', motivo: null }
  }
}

export async function registrarAtividadePortal(input?: {
  tipo?: 'interacao' | 'navegacao'
}): Promise<EstadoSessaoPortal> {
  void input
  try {
    const sessao = await registrarAtividadeSessaoPortal(false)
    if (sessao.status !== 'ativa') {
      return {
        autenticado: false,
        status: sessao.status,
        motivo: sessao.status === 'expirada' ? 'inatividade' : null,
      }
    }
    return mapearEstado(sessao)
  } catch {
    return { autenticado: false, status: 'ausente', motivo: null }
  }
}

export async function renovarSessaoPortal(): Promise<EstadoSessaoPortal> {
  try {
    const sessao = await registrarAtividadeSessaoPortal(true)
    if (sessao.status !== 'ativa') {
      await limparCookieSessaoPortal().catch(() => undefined)
      return {
        autenticado: false,
        status: sessao.status,
        motivo: sessao.status === 'expirada' ? 'inatividade' : null,
      }
    }
    return mapearEstado(sessao)
  } catch {
    return { autenticado: false, status: 'ausente', motivo: null }
  }
}

export async function alterarSenhaPortal(input: {
  novaSenha: string
}): Promise<{ ok: true } | { ok: false; mensagem: string }> {
  try {
    const sessao = await exigirSessaoPortal()
    if (!input.novaSenha || input.novaSenha.length < 10) {
      return { ok: false, mensagem: 'Senha deve ter no mínimo 10 caracteres' }
    }
    const admin = getSupabaseAdmin()
    const { error } = await admin.auth.admin.updateUserById(sessao.authUserId, {
      password: input.novaSenha,
    })
    if (error) return { ok: false, mensagem: error.message }
    return { ok: true }
  } catch {
    return { ok: false, mensagem: 'Sessão encerrada por inatividade' }
  }
}

export async function sairPortal(): Promise<{ status: 'ok' }> {
  try {
    await encerrarSessaoPortalServidor('logout')
  } catch {
    /* limpar cookie mesmo assim */
  }
  await limparCookieSessaoPortal()
  try {
    const { cookies } = await import('next/headers')
    const cookieStore = await cookies()
    cookieStore.delete(COOKIE_SESSAO_PORTAL)
  } catch {
    /* noop */
  }
  return { status: 'ok' }
}
