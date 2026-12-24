import { NextRequest, NextResponse } from 'next/server'
import {
  agendarFechamentoSessao,
  hashToken,
} from '@/lib/sessoes/sessao-interna'
import { getSupabaseAdmin } from '@/lib/auth'
import {
  COOKIE_SESSAO_INTERNA,
  HEADER_ABA_INTERNA,
} from '@/lib/sessoes/constantes'

export const runtime = 'nodejs'

/**
 * Transporte do fechamento de guia (pagehide/keepalive).
 * Não contém regra de negócio: apenas agenda o fechamento da sessão dona.
 */
export async function POST(request: NextRequest) {
  const token = request.cookies.get(COOKIE_SESSAO_INTERNA)?.value
  const abaToken =
    request.headers.get(HEADER_ABA_INTERNA) ||
    request.nextUrl.searchParams.get('aba') ||
    null

  if (!token || !abaToken) {
    return new NextResponse(null, { status: 204 })
  }

  // Pode ser chamado antes de a migration estar aplicada em ambientes antigos.
  try {
    await agendarFechamentoSessao(token, abaToken)
  } catch {
    const supabase = getSupabaseAdmin()
    await supabase
      .from('sessoes_internas')
      .update({ fechar_em: new Date(Date.now() + 5000).toISOString() })
      .eq('token_hash', hashToken(token))
      .eq('aba_token_hash', hashToken(abaToken))
      .eq('status', 'ativa')
      .then(() => undefined)
  }

  return new NextResponse(null, { status: 204 })
}
