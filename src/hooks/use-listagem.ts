'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useTabActive, useTabActivePathname } from '@/lib/tab-params'

type Opcoes<T> = {
  habilitado: boolean
  chave: string
  buscar: () => Promise<T[]>
  /**
   * Opt-in: força revalidação a cada reativação da aba.
   * Por padrão, os dados só são atualizados quando o usuário retorna de outra
   * tela do mesmo módulo (ex.: cadastro/edição) ou por `recarregar()`.
   */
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
 * - sem recarga ao alternar abas de módulos diferentes;
 * - revalidação apenas ao retornar de uma sub-tela do mesmo módulo
 *   (ex.: cadastro/edição) ou quando `recarregar()` é chamado.
 */
export function useListagem<T>({
  habilitado,
  chave,
  buscar,
  revalidarNaAba = false,
}: Opcoes<T>): EstadoListagem<T> {
  const [dados, setDados] = useState<T[]>([])
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const seqRef = useRef(0)
  const buscarRef = useRef(buscar)
  const chaveCarregadaRef = useRef<string | null>(null)
  const primeiraAtivacaoRef = useRef(true)
  const saiuParaSubTelaRef = useRef(false)
  const tabActive = useTabActive()
  const activePathname = useTabActivePathname()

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

  // Enquanto a entrada está inativa, `activePathname` só é preenchido quando
  // outra tela do mesmo módulo está ativa (ex.: cadastro/edição). Ao alternar
  // para outra aba/módulo, `activePathname` é null — nesse caso não revalidamos.
  useEffect(() => {
    if (!tabActive) {
      if (activePathname) saiuParaSubTelaRef.current = true
      primeiraAtivacaoRef.current = false
    }
  }, [tabActive, activePathname])

  useEffect(() => {
    if (!tabActive) return
    if (primeiraAtivacaoRef.current) return
    if (!habilitado) return
    const deveRevalidar = revalidarNaAba || saiuParaSubTelaRef.current
    if (!deveRevalidar) return
    saiuParaSubTelaRef.current = false
    void executar()
  }, [tabActive, activePathname, habilitado, revalidarNaAba, executar])

  return { dados, hasLoadedOnce, refreshing, erro, recarregar: executar, setDados }
}
