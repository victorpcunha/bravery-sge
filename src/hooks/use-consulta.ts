'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

type Opcoes<T> = {
  habilitado: boolean
  chave: string
  buscar: () => Promise<T>
  valorInicial?: T | null
}

export type EstadoConsulta<T> = {
  dados: T | null
  hasLoadedOnce: boolean
  loading: boolean
  refreshing: boolean
  erro: string | null
  recarregar: () => Promise<void>
  setDados: React.Dispatch<React.SetStateAction<T | null>>
}

/**
 * Carga agregada por chave de contexto:
 * - uma única busca por chave (escola/ano/turma/aluno/filtros);
 * - preserva os dados anteriores durante atualização em segundo plano;
 * - descarta respostas fora de ordem (requestSeq);
 * - não recarrega em reativação de aba (quem controla é a chave de contexto).
 */
export function useConsulta<T>({
  habilitado,
  chave,
  buscar,
  valorInicial = null,
}: Opcoes<T>): EstadoConsulta<T> {
  const [dados, setDados] = useState<T | null>(valorInicial)
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const seqRef = useRef(0)
  const buscarRef = useRef(buscar)
  const chaveCarregadaRef = useRef<string | null>(null)

  useEffect(() => {
    buscarRef.current = buscar
  }, [buscar])

  const executar = useCallback(async () => {
    const seq = ++seqRef.current
    setRefreshing(true)
    setErro(null)
    try {
      const resultado = await buscarRef.current()
      if (seq !== seqRef.current) return
      setDados(resultado)
      setHasLoadedOnce(true)
    } catch (err) {
      if (seq !== seqRef.current) return
      setErro(err instanceof Error ? err.message : 'Erro ao carregar dados')
      setHasLoadedOnce(true)
    } finally {
      if (seq === seqRef.current) setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    if (!habilitado) return
    if (chaveCarregadaRef.current === chave) return
    chaveCarregadaRef.current = chave
    void executar()
  }, [habilitado, chave, executar])

  return {
    dados,
    hasLoadedOnce,
    loading: habilitado && refreshing && !hasLoadedOnce,
    refreshing,
    erro,
    recarregar: executar,
    setDados,
  }
}
