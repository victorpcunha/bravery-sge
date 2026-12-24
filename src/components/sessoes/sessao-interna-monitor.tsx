'use client'

import { useEffect } from 'react'
import { useAuth } from '@/components/providers/auth-provider'
import {
  renovarPresencaInterna,
  verificarSessaoInterna,
} from '@/lib/actions/sessao-interna'
import { getAbaId, getAbaToken } from '@/lib/sessao-cliente'
import {
  CANAL_SESSAO_INTERNA,
  CHAVE_ABA_ID,
  CHAVE_ABA_TOKEN,
  HEADER_ABA_INTERNA,
  PRESENCA_HEARTBEAT_MS,
  PRESENCA_VERIFICACAO_MS,
} from '@/lib/sessoes/constantes'

export function SessaoInternaMonitor() {
  const { user, invalidarSessaoLocal } = useAuth()

  useEffect(() => {
    if (!user) return

    let ativo = true
    let ultimoHeartbeat = 0

    const tratarStatus = (status: string) => {
      if (!ativo) return
      if (status === 'substituida' || status === 'expirada' || status === 'encerrada') {
        ativo = false
        invalidarSessaoLocal(status)
      } else if (status === 'ausente' || status === 'aba_nao_autorizada') {
        ativo = false
        invalidarSessaoLocal('ausente')
      }
    }

    const heartbeat = async () => {
      if (!ativo) return
      try {
        const r = await renovarPresencaInterna()
        ultimoHeartbeat = Date.now()
        tratarStatus(r.status)
      } catch {
        /* falha transitória de rede: próxima verificação tenta novamente */
      }
    }

    const verificar = async () => {
      if (!ativo) return
      try {
        const r = await verificarSessaoInterna()
        tratarStatus(r.status)
      } catch {
        /* noop */
      }
    }

    void heartbeat()
    const hb = window.setInterval(() => void heartbeat(), PRESENCA_HEARTBEAT_MS)
    const ver = window.setInterval(() => {
      if (document.visibilityState === 'visible') void verificar()
    }, PRESENCA_VERIFICACAO_MS)

    const aoVoltar = () => {
      if (document.visibilityState === 'visible') {
        if (Date.now() - ultimoHeartbeat > 5000) void heartbeat()
        else void verificar()
      }
    }
    document.addEventListener('visibilitychange', aoVoltar)
    window.addEventListener('focus', aoVoltar)

    let canal: BroadcastChannel | null = null
    const instanciaId = `${Date.now()}-${Math.random().toString(36).slice(2)}`
    let abaIdAtual = getAbaId()
    try {
      canal = new BroadcastChannel(CANAL_SESSAO_INTERNA)
      canal.onmessage = (evento) => {
        const dados = evento.data as { tipo?: string; abaId?: string; origem?: string }
        if (dados?.tipo === 'substituida') {
          ativo = false
          invalidarSessaoLocal('substituida')
          return
        }
        if (dados?.tipo === 'ping' && dados.abaId === abaIdAtual) {
          canal?.postMessage({ tipo: 'presente', abaId: abaIdAtual, origem: instanciaId })
          return
        }
        // Guia duplicada: o navegador copiou o sessionStorage e outra guia viva
        // possui o mesmo token. Esta guia descarta a cópia e passa a exigir login.
        if (
          dados?.tipo === 'presente' &&
          dados.abaId === abaIdAtual &&
          dados.origem !== instanciaId
        ) {
          ativo = false
          try {
            window.sessionStorage.removeItem(CHAVE_ABA_TOKEN)
            window.sessionStorage.removeItem(CHAVE_ABA_ID)
          } catch {
            /* noop */
          }
          getAbaToken()
          abaIdAtual = getAbaId()
          invalidarSessaoLocal('ausente')
        }
      }
      canal.postMessage({ tipo: 'ping', abaId: abaIdAtual, origem: instanciaId })
    } catch {
      canal = null
    }

    const aoSairPagina = () => {
      try {
        const token = getAbaToken()
        if (!token) return
        void fetch('/api/sessao/saida', {
          method: 'POST',
          keepalive: true,
          headers: { [HEADER_ABA_INTERNA]: token },
        })
      } catch {
        /* noop */
      }
    }
    window.addEventListener('pagehide', aoSairPagina)

    return () => {
      ativo = false
      window.clearInterval(hb)
      window.clearInterval(ver)
      document.removeEventListener('visibilitychange', aoVoltar)
      window.removeEventListener('focus', aoVoltar)
      window.removeEventListener('pagehide', aoSairPagina)
      canal?.close()
    }
  }, [user, invalidarSessaoLocal])

  return null
}
