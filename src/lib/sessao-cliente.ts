'use client'

import {
  CHAVE_ABA_ID,
  CHAVE_ABA_TOKEN,
  CHAVE_MOTIVO_SESSAO,
  HEADER_ABA_INTERNA,
} from '@/lib/sessoes/constantes'

declare global {
  interface Window {
    __sgeFetchSessaoPatch?: boolean
  }
}

function aleatorio(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
}

function lerOuCriar(chave: string): string | null {
  if (typeof window === 'undefined') return null
  try {
    let valor = window.sessionStorage.getItem(chave)
    if (!valor) {
      valor = aleatorio()
      window.sessionStorage.setItem(chave, valor)
    }
    return valor
  } catch {
    return null
  }
}

export function getAbaToken(): string | null {
  return lerOuCriar(CHAVE_ABA_TOKEN)
}

export function getAbaId(): string | null {
  return lerOuCriar(CHAVE_ABA_ID)
}

export function salvarMotivoSessao(motivo: string): void {
  try {
    window.sessionStorage.setItem(CHAVE_MOTIVO_SESSAO, motivo)
  } catch {
    /* noop */
  }
}

export function consumirMotivoSessao(): string | null {
  if (typeof window === 'undefined') return null
  try {
    const motivo = window.sessionStorage.getItem(CHAVE_MOTIVO_SESSAO)
    window.sessionStorage.removeItem(CHAVE_MOTIVO_SESSAO)
    return motivo
  } catch {
    return null
  }
}

function urlDoInput(input: RequestInfo | URL): URL | null {
  try {
    if (typeof input === 'string') return new URL(input, window.location.href)
    if (input instanceof URL) return input
    return new URL(input.url, window.location.href)
  } catch {
    return null
  }
}

/**
 * Instala uma única vez o interceptor que envia o token da guia nas
 * requisições de Server Action e na rota de fechamento de guia.
 * Sem o cabeçalho, o servidor recusa a operação (falha fechada).
 */
export function inicializarSessaoCliente(): void {
  if (typeof window === 'undefined' || window.__sgeFetchSessaoPatch) return

  getAbaToken()
  getAbaId()

  const fetchOriginal = window.fetch.bind(window)
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    try {
      const url = urlDoInput(input)
      if (!url || url.origin !== window.location.origin) {
        return fetchOriginal(input, init)
      }

      const headers =
        init?.headers
          ? new Headers(init.headers)
          : input instanceof Request
            ? new Headers(input.headers)
            : new Headers()

      const isServerAction = headers.has('Next-Action') || headers.has('next-action')
      const isSaida = url.pathname.startsWith('/api/sessao/saida')
      const isFilaAsaas = url.pathname.startsWith('/api/asaas/fila')

      if (!isServerAction && !isSaida && !isFilaAsaas) {
        return fetchOriginal(input, init)
      }

      const token = getAbaToken()
      if (token) headers.set(HEADER_ABA_INTERNA, token)

      if (input instanceof Request) {
        const novoRequest = new Request(input, { headers })
        return fetchOriginal(novoRequest, init)
      }

      return fetchOriginal(input, { ...init, headers })
    } catch {
      return fetchOriginal(input, init)
    }
  }

  window.__sgeFetchSessaoPatch = true
}
