'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useTabActive } from '@/lib/tab-params'

type Opcoes<T> = {
  habilitado: boolean
  chave: string
  buscar: () => Promise<T[]>
  revalidarNaAba?: boolean
}

export type EstadoListagem<T> = {
  dados: T[]
  hasLoadedOnce: boolean
  refreshing: boolean
  erro: string | null
  recarregar: () => Promise<void>
  setDados: React.Dispatch<React.SetStateAction<T[]>>
}

/**
 * Carregamento de listagem com:
 * - uma única carga por chave (escopo + filtros) e skeleton apenas na primeira;
 * - atualização em segundo plano preservando os dados exibidos;
 * - descarte de respostas fora de ordem;
 * - revalidação silenciosa ao reativar a aba.
 */
export function useListagem<T>({
  habilitado,
  chave,
  buscar,
  revalidarNaAba = true,
}: Opcoes<T>): EstadoListagem<T> {
  const [dados, setDados] = useState<T[]>([])
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const seqRef = useRef(0)
  const buscarRef = useRef(buscar)
  const chaveCarregadaRef = useRef<string | null>(null)
  const primeiraAtivacaoRef = useRef(true)
  const tabActive = useTabActive()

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

  useEffect(() => {
    if (!revalidarNaAba) return
    if (!tabActive) {
      primeiraAtivacaoRef.current = false
      return
    }
    if (primeiraAtivacaoRef.current) return
    if (!habilitado) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- revalidação silenciosa ao reativar a aba
    void executar()
  }, [tabActive, habilitado, revalidarNaAba, executar])

  return { dados, hasLoadedOnce, refreshing, erro, recarregar: executar, setDados }
}
