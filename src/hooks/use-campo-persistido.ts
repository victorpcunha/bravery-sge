'use client'

/* eslint-disable react-hooks/refs -- primitivo baseado em refs (fila, timers e último valor) */

import { useEffect, useRef, useState } from 'react'
import {
  criarFilaSalvamento,
  type FilaSalvamento,
  type ResultadoSalvamento,
} from '@/lib/salvamento-fila'

export type StatusCampo = 'idle' | 'saving' | 'saved' | 'error'

type Opcoes<V> = {
  chave: string
  valorServidor: V
  salvar: (valor: V) => Promise<ResultadoSalvamento<V>>
  comparar?: (a: V, b: V) => boolean
  onStatusChange?: (status: StatusCampo, savedAt: string | null) => void
}

export type EstadoCampo<V> = {
  valor: V
  editando: boolean
  status: StatusCampo
  erro: string | null
  savedAt: string | null
  atualizar: (valor: V) => void
  confirmar: () => void
  tentarNovamente: () => void
}

type FlushRegistrado = () => Promise<void>
const flushRegistrados = new Set<FlushRegistrado>()

/**
 * Força a conclusão de todos os campos com edição pendente montados na tela.
 * Usado antes de operações que substituem o conjunto inteiro (ex.: limpar notas).
 */
export async function flushCamposPendentes(): Promise<void> {
  await Promise.allSettled([...flushRegistrados].map(flush => flush()))
}

/**
 * Campo com rascunho local + escrita somente na confirmação.
 *
 * - digitar NÃO grava e NÃO mostra "Salvando...";
 * - confirmar (blur/Enter/troca de contexto) grava uma única vez;
 * - valor igual ao último salvo/carregado não gera requisição;
 * - resposta antiga nunca substitui uma edição mais recente.
 */
export function useCampoPersistido<V>({
  chave,
  valorServidor,
  salvar,
  comparar,
  onStatusChange,
}: Opcoes<V>): EstadoCampo<V> {
  const [valorLocal, setValorLocal] = useState<V | undefined>(undefined)
  const [status, setStatus] = useState<StatusCampo>('idle')
  const [erro, setErro] = useState<string | null>(null)
  const [savedAt, setSavedAt] = useState<string | null>(null)

  const salvarRef = useRef(salvar)
  const onStatusRef = useRef(onStatusChange)
  const compararRef = useRef<(a: V, b: V) => boolean>(comparar ?? Object.is)
  const chaveRef = useRef(chave)
  const valorServidorRef = useRef(valorServidor)

  const filaRef = useRef<FilaSalvamento<V> | null>(null)
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const ultimaGeracaoRef = useRef(0)
  const valorLocalRef = useRef<V | undefined>(undefined)
  const referenciaRef = useRef<V>(valorServidor)
  const enviadoRef = useRef<V | undefined>(undefined)
  const sujoRef = useRef(false)
  const statusRef = useRef<StatusCampo>('idle')

  useEffect(() => {
    salvarRef.current = salvar
    onStatusRef.current = onStatusChange
    compararRef.current = comparar ?? Object.is
  }, [salvar, onStatusChange, comparar])

  useEffect(() => {
    valorServidorRef.current = valorServidor
    if (!sujoRef.current) {
      referenciaRef.current = valorServidor
    }
  }, [valorServidor])

  const aplicarStatus = (proximo: StatusCampo, horario: string | null = null) => {
    if (statusRef.current === proximo) return
    statusRef.current = proximo
    setStatus(proximo)
    onStatusRef.current?.(proximo, horario)
  }

  if (!filaRef.current) {
    filaRef.current = criarFilaSalvamento<V>(
      (_chave, valor) => salvarRef.current(valor),
      (_chave, geracao, resultado) => {
        if (geracao !== ultimaGeracaoRef.current) return

        if (idleTimerRef.current) {
          clearTimeout(idleTimerRef.current)
          idleTimerRef.current = null
        }

        if (resultado.ok) {
          referenciaRef.current = resultado.valor
          enviadoRef.current = undefined
          setErro(null)

          const atual = valorLocalRef.current
          const semNovaEdicao =
            atual === undefined || compararRef.current(atual, resultado.valor)

          if (semNovaEdicao) {
            sujoRef.current = false
            const agora = new Date().toISOString()
            setSavedAt(agora)
            aplicarStatus('saved', agora)
            idleTimerRef.current = setTimeout(() => {
              aplicarStatus('idle')
              idleTimerRef.current = null
            }, 4000)
          } else {
            // Usuário já editou outro valor: mantém o rascunho e não anuncia "salvo".
            sujoRef.current = true
            aplicarStatus('idle')
          }
        } else {
          enviadoRef.current = undefined
          setErro(resultado.erro)
          aplicarStatus('error')
        }
      }
    )
  }

  const enviarAgora = (valor: V) => {
    if (!filaRef.current) return
    enviadoRef.current = valor
    aplicarStatus('saving')
    ultimaGeracaoRef.current = filaRef.current.agendar(chaveRef.current, valor)
  }

  const enviarAgoraRef = useRef(enviarAgora)
  useEffect(() => {
    enviarAgoraRef.current = enviarAgora
  })

  const atualizar = (valor: V) => {
    valorLocalRef.current = valor
    sujoRef.current = true
    setValorLocal(valor)
    setErro(null)
    aplicarStatus('idle')
  }

  const confirmar = () => {
    const valor = valorLocalRef.current
    if (valor === undefined || !sujoRef.current) return

    if (enviadoRef.current !== undefined && compararRef.current(valor, enviadoRef.current)) {
      return
    }

    if (compararRef.current(valor, referenciaRef.current)) {
      sujoRef.current = false
      return
    }

    enviarAgoraRef.current(valor)
  }

  const tentarNovamente = () => {
    const valor = valorLocalRef.current
    if (valor === undefined) return
    enviarAgoraRef.current(valor)
  }

  useEffect(() => {
    const anterior = chaveRef.current
    if (anterior === chave) return

    const valor = valorLocalRef.current
    if (
      valor !== undefined &&
      sujoRef.current &&
      filaRef.current &&
      !compararRef.current(valor, referenciaRef.current)
    ) {
      filaRef.current.agendar(anterior, valor)
    }

    chaveRef.current = chave
    valorLocalRef.current = undefined
    sujoRef.current = false
    enviadoRef.current = undefined
    referenciaRef.current = valorServidorRef.current
    setValorLocal(undefined)
    setErro(null)
    setSavedAt(null)
    aplicarStatus('idle')
  }, [chave])

  useEffect(() => {
    const flush: FlushRegistrado = async () => {
      const valor = valorLocalRef.current
      if (
        valor !== undefined &&
        sujoRef.current &&
        !compararRef.current(valor, referenciaRef.current)
      ) {
        enviarAgoraRef.current(valor)
      }
      await filaRef.current?.flush(chaveRef.current)
    }
    flushRegistrados.add(flush)
    return () => {
      flushRegistrados.delete(flush)
    }
  }, [])

  useEffect(() => {
    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current)
      const valor = valorLocalRef.current
      if (
        valor !== undefined &&
        sujoRef.current &&
        !compararRef.current(valor, referenciaRef.current)
      ) {
        filaRef.current?.agendar(chaveRef.current, valor)
      }
    }
  }, [])

  return {
    valor: valorLocal !== undefined ? valorLocal : valorServidor,
    editando: valorLocal !== undefined,
    status,
    erro,
    savedAt,
    atualizar,
    confirmar,
    tentarNovamente,
  }
}
