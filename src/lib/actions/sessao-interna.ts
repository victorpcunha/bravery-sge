'use server'

import { createClient } from '@supabase/supabase-js'
import { getSupabaseAdmin } from '@/lib/auth'
import {
  agendarFechamentoSessao,
  criarSessaoInterna,
  definirCookieSessaoInterna,
  encerrarSessaoInterna,
  exigirSessaoInterna,
  gerarTokenOpaco,
  hashToken,
  lerCredenciaisSessao,
  limparCookieSessaoInterna,
  montarContextoPorSessao,
  obterContextoSessaoInterna as carregarContexto,
  obterSessaoPorTokenCookie,
  validarSessaoInterna,
  type ContextoSessaoInterna,
  type StatusValidacaoInterna,
} from '@/lib/sessoes/sessao-interna'
import { SessaoError } from '@/lib/sessoes/erros'
import { CONFIRMACAO_LOGIN_SEGUNDOS } from '@/lib/sessoes/constantes'

const ERRO_GENERICO = 'Usuário ou senha inválidos'

function clienteAuthAnonimo() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  )
}

function emailNormalizado(valor: string): string {
  return valor.trim().toLowerCase()
}

async function emailPorCpf(cpf: string): Promise<string | null> {
  const digitos = cpf.replace(/\D/g, '')
  if (digitos.length !== 11) return null
  const supabase = getSupabaseAdmin()
  const { data } = await supabase
    .from('people')
    .select('email')
    .eq('cpf', digitos)
    .not('email', 'is', null)
    .limit(1)
    .maybeSingle()
  return data?.email ? emailNormalizado(String(data.email)) : null
}

async function resolverPessoaPorEmail(email: string): Promise<{
  id: string
  nome_completo: string | null
  is_super_admin: boolean | null
  school_id: string | null
} | null> {
  const supabase = getSupabaseAdmin()
  const { data } = await supabase
    .from('people')
    .select('id, nome_completo, is_super_admin, school_id')
    .eq('email', email)
    .order('is_super_admin', { ascending: false })
    .limit(1)
    .maybeSingle()
  return (data as {
    id: string
    nome_completo: string | null
    is_super_admin: boolean | null
    school_id: string | null
  } | null) || null
}

export type ResultadoLoginInterno =
  | { status: 'invalido'; mensagem: string }
  | { status: 'autenticado'; contexto: ContextoSessaoInterna }
  | {
      status: 'confirmar_substituicao'
      confirmacaoToken: string
      expiraEm: string
      mensagem: string
    }

export async function iniciarLoginInterno(input: {
  identificador: string
  senha: string
}): Promise<ResultadoLoginInterno> {
  const identificador = String(input?.identificador || '').trim()
  const senha = String(input?.senha || '')
  if (!identificador || !senha) return { status: 'invalido', mensagem: ERRO_GENERICO }

  const { token: cookieToken, abaToken } = await lerCredenciaisSessao()
  if (!abaToken) return { status: 'invalido', mensagem: ERRO_GENERICO }

  let email = emailNormalizado(identificador)
  if (identificador.replace(/\D/g, '').length === 11 && !identificador.includes('@')) {
    const encontrado = await emailPorCpf(identificador)
    if (!encontrado) return { status: 'invalido', mensagem: ERRO_GENERICO }
    email = encontrado
  }

  const auth = clienteAuthAnonimo()
  const { data: signData, error: authError } = await auth.auth.signInWithPassword({
    email,
    password: senha,
  })
  if (authError || !signData.user) {
    return { status: 'invalido', mensagem: ERRO_GENERICO }
  }

  const meta = signData.user.user_metadata || {}
  if (meta.portal_only === true && meta.system_access !== true) {
    return { status: 'invalido', mensagem: ERRO_GENERICO }
  }

  const supabase = getSupabaseAdmin()
  const pessoa = await resolverPessoaPorEmail(email)

  const { data: sessoesUsuario } = await supabase
    .from('sessoes_internas')
    .select('id')
    .eq('auth_user_id', signData.user.id)
    .eq('status', 'ativa')
    .limit(1)
  const sessaoUsuarioId = (sessoesUsuario?.[0]?.id as string | undefined) || null

  let sessaoGuiaId: string | null = null
  if (cookieToken) {
    const sessaoCookie = await obterSessaoPorTokenCookie(cookieToken)
    if (sessaoCookie?.status === 'ativa') sessaoGuiaId = sessaoCookie.id
  }

  if (sessaoUsuarioId || sessaoGuiaId) {
    const confirmacaoToken = gerarTokenOpaco(24)
    const expiraEm = new Date(Date.now() + CONFIRMACAO_LOGIN_SEGUNDOS * 1000).toISOString()
    const { error } = await supabase.from('sessoes_internas_confirmacoes').insert({
      token_hash: hashToken(confirmacaoToken),
      auth_user_id: signData.user.id,
      pessoa_id: pessoa?.id || null,
      email,
      sessao_anterior_id: sessaoUsuarioId,
      sessao_guia_anterior_id: sessaoGuiaId,
      expira_em: expiraEm,
    })
    if (error) return { status: 'invalido', mensagem: ERRO_GENERICO }

    return {
      status: 'confirmar_substituicao',
      confirmacaoToken,
      expiraEm,
      mensagem:
        'Já existe uma sessão ativa. Se continuar, a sessão anterior será encerrada e alterações não salvas nela podem ser perdidas.',
    }
  }

  const token = gerarTokenOpaco(32)
  const ua = (await (async () => {
    try {
      const { headers } = await import('next/headers')
      return (await headers()).get('user-agent')
    } catch {
      return null
    }
  })()) || null

  const { id } = await criarSessaoInterna({
    authUserId: signData.user.id,
    pessoaId: pessoa?.id || null,
    email,
    token,
    abaToken,
    userAgent: ua,
    encerrarSessoesUsuario: false,
    encerrarSessaoId: null,
  })
  await definirCookieSessaoInterna(token)

  const contexto = await montarContextoPorSessao({
    sessaoId: id,
    authUserId: signData.user.id,
    pessoaId: pessoa?.id || null,
    email,
    iniciadaEm: new Date().toISOString(),
    servidorAgora: new Date().toISOString(),
  })
  return { status: 'autenticado', contexto }
}

export async function confirmarSubstituicaoInterna(input: {
  confirmacaoToken: string
}): Promise<
  | { status: 'autenticado'; contexto: ContextoSessaoInterna }
  | { status: 'confirmacao_invalida' }
> {
  const tokenConfirmacao = String(input?.confirmacaoToken || '')
  const { abaToken } = await lerCredenciaisSessao()
  if (!tokenConfirmacao || !abaToken) return { status: 'confirmacao_invalida' }

  const supabase = getSupabaseAdmin()
  const agora = new Date().toISOString()
  const { data: confirmacao } = await supabase
    .from('sessoes_internas_confirmacoes')
    .select('*')
    .eq('token_hash', hashToken(tokenConfirmacao))
    .is('usada_em', null)
    .gt('expira_em', agora)
    .maybeSingle()
  if (!confirmacao) return { status: 'confirmacao_invalida' }

  const token = gerarTokenOpaco(32)
  let userAgent: string | null = null
  try {
    const { headers } = await import('next/headers')
    userAgent = (await headers()).get('user-agent')
  } catch {
    /* noop */
  }

  const { id } = await criarSessaoInterna({
    authUserId: confirmacao.auth_user_id,
    pessoaId: confirmacao.pessoa_id,
    email: confirmacao.email,
    token,
    abaToken,
    userAgent,
    encerrarSessoesUsuario: true,
    encerrarSessaoId: confirmacao.sessao_guia_anterior_id || null,
  })

  await supabase
    .from('sessoes_internas_confirmacoes')
    .update({ usada_em: new Date().toISOString() })
    .eq('id', confirmacao.id)

  await definirCookieSessaoInterna(token)

  const contexto = await montarContextoPorSessao({
    sessaoId: id,
    authUserId: confirmacao.auth_user_id,
    pessoaId: confirmacao.pessoa_id,
    email: confirmacao.email,
    iniciadaEm: new Date().toISOString(),
    servidorAgora: new Date().toISOString(),
  })
  return { status: 'autenticado', contexto }
}

export async function cancelarSubstituicaoInterna(input: {
  confirmacaoToken: string
}): Promise<{ status: 'cancelada' }> {
  const tokenConfirmacao = String(input?.confirmacaoToken || '')
  if (tokenConfirmacao) {
    const supabase = getSupabaseAdmin()
    await supabase
      .from('sessoes_internas_confirmacoes')
      .update({ usada_em: new Date().toISOString() })
      .eq('token_hash', hashToken(tokenConfirmacao))
      .is('usada_em', null)
  }
  return { status: 'cancelada' }
}

export async function renovarPresencaInterna(): Promise<{
  status: StatusValidacaoInterna
  servidorAgora: string
}> {
  const resultado = await validarSessaoInterna({ tocarPresenca: true })
  return {
    status: resultado.status,
    servidorAgora: resultado.servidor_agora || new Date().toISOString(),
  }
}

export async function verificarSessaoInterna(): Promise<{
  status: StatusValidacaoInterna
  servidorAgora: string
}> {
  const resultado = await validarSessaoInterna({ tocarPresenca: false })
  return {
    status: resultado.status,
    servidorAgora: resultado.servidor_agora || new Date().toISOString(),
  }
}

export async function agendarSaidaGuiaInterna(): Promise<boolean> {
  const { token, abaToken } = await lerCredenciaisSessao()
  if (!token || !abaToken) return false
  return agendarFechamentoSessao(token, abaToken)
}

export async function sairSessaoInterna(): Promise<{ status: 'ok' }> {
  const { token, abaToken } = await lerCredenciaisSessao()
  if (token && abaToken) {
    try {
      await encerrarSessaoInterna(token, abaToken, 'logout')
    } catch {
      /* limpar cookie mesmo se sessão já não existir */
    }
  }
  await limparCookieSessaoInterna()
  return { status: 'ok' }
}

export async function obterContextoSessaoInterna(): Promise<
  | { autenticado: true; contexto: ContextoSessaoInterna }
  | { autenticado: false; status: StatusValidacaoInterna }
> {
  try {
    const contexto = await carregarContexto(true)
    return { autenticado: true, contexto }
  } catch (error) {
    if (error instanceof SessaoError) {
      return { autenticado: false, status: error.codigo === 'SESSAO_SUBSTITUIDA' ? 'substituida' : error.codigo === 'SESSAO_EXPIRADA' ? 'expirada' : error.codigo === 'SESSAO_ENCERRADA' ? 'encerrada' : 'ausente' }
    }
    if (error instanceof Error && /SESSAO|sess/i.test(error.message)) {
      return { autenticado: false, status: 'ausente' }
    }
    return { autenticado: false, status: 'ausente' }
  }
}

export async function alterarSenhaInterna(input: {
  senhaAtual: string
  novaSenha: string
}): Promise<{ ok: true } | { ok: false; mensagem: string }> {
  const sessao = await exigirSessaoInterna()
  if (!sessao.email) return { ok: false, mensagem: 'Não foi possível alterar a senha' }
  if (!input.senhaAtual || !input.novaSenha || input.novaSenha.length < 6) {
    return { ok: false, mensagem: 'A nova senha deve ter pelo menos 6 caracteres' }
  }
  const auth = clienteAuthAnonimo()
  const { error } = await auth.auth.signInWithPassword({
    email: sessao.email,
    password: input.senhaAtual,
  })
  if (error) return { ok: false, mensagem: 'Senha atual incorreta' }
  const supabase = getSupabaseAdmin()
  const { error: updateError } = await supabase.auth.admin.updateUserById(sessao.authUserId, {
    password: input.novaSenha,
  })
  if (updateError) return { ok: false, mensagem: 'Não foi possível alterar a senha' }
  return { ok: true }
}
