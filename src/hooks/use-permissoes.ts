'use client'

import { useState, useEffect, useMemo } from 'react'
import { useAuth } from '@/components/providers/auth-provider'
import { getPessoaPorEmail } from '@/lib/actions/people'
import { getPermissoesPorPessoa, type PermissoesPorRecurso } from '@/lib/actions/perfis'

type PermissoesState = {
  loaded: boolean
  resolved: boolean
  pessoaId: string | null
  permissoes: PermissoesPorRecurso
  error: string | null
}

type ResultadoPermissoes = {
  pessoaId: string | null
  permissoes: PermissoesPorRecurso
}

const requisicoesEmVoo = new Map<string, Promise<ResultadoPermissoes>>()

function carregarPermissoes(email: string, schoolId: string): Promise<ResultadoPermissoes> {
  const chave = `${email}|${schoolId}`
  const existente = requisicoesEmVoo.get(chave)
  if (existente) return existente

  const requisicao = getPessoaPorEmail(email, schoolId).then(async pessoa => {
    if (!pessoa) return { pessoaId: null, permissoes: {} }
    const permissoes = await getPermissoesPorPessoa(pessoa.id)
    return { pessoaId: pessoa.id, permissoes }
  })

  requisicoesEmVoo.set(chave, requisicao)
  void requisicao.finally(() => {
    requisicoesEmVoo.delete(chave)
  })

  return requisicao
}

export function usePermissoes(schoolId: string | null) {
  const { user, isSuperAdmin, pessoaId: pessoaIdAuth, schoolResolved } = useAuth()
  // Deps estáveis: o objeto `user` ganha nova identidade a cada evento de sessão
  // (ex.: TOKEN_REFRESHED ao voltar à tab) mesmo sem troca de usuário.
  const userId = user?.id
  const userEmail = user?.email
  const [state, setState] = useState<PermissoesState>({
    loaded: false,
    resolved: false,
    pessoaId: null,
    permissoes: {},
    error: null,
  })

  useEffect(() => {
    if (!userId) {
      setState({
        loaded: false,
        resolved: false,
        pessoaId: null,
        permissoes: {},
        error: null,
      })
      return
    }

    // Superadmin tem acesso irrestrito: não precisa consultar pessoa/permissões no servidor.
    if (isSuperAdmin) {
      setState({
        loaded: true,
        resolved: true,
        pessoaId: pessoaIdAuth || null,
        permissoes: {},
        error: null,
      })
      return
    }

    if (!schoolId && !isSuperAdmin) {
      if (!schoolResolved) {
        setState({
          loaded: false,
          resolved: false,
          pessoaId: null,
          permissoes: {},
          error: null,
        })
        return
      }
      setState({
        loaded: true,
        resolved: true,
        pessoaId: null,
        permissoes: {},
        error: 'Usuário sem escola vinculada',
      })
      return
    }

    const email = userEmail?.trim().toLowerCase()
    if (!email) {
      setState({
        loaded: true,
        resolved: true,
        pessoaId: null,
        permissoes: {},
        error: 'Usuário sem email',
      })
      return
    }

    let cancelado = false
    setState(prev => ({
      ...prev,
      loaded: false,
      resolved: false,
      error: null,
    }))

    carregarPermissoes(email, schoolId!)
      .then(resultado => {
        if (cancelado) return
        setState({
          loaded: true,
          resolved: true,
          pessoaId: resultado.pessoaId,
          permissoes: resultado.permissoes,
          error: null,
        })
      })
      .catch(err => {
        if (cancelado) return
        setState({
          loaded: true,
          resolved: true,
          pessoaId: null,
          permissoes: {},
          error: err instanceof Error ? err.message : 'Erro ao carregar permissões',
        })
      })

    return () => {
      cancelado = true
    }
  }, [userId, userEmail, schoolId, isSuperAdmin, pessoaIdAuth, schoolResolved])

  const isSetup = state.resolved && !state.pessoaId && !state.error && !isSuperAdmin

  const pode = useMemo(() => {
    const podeAcao = (recursoCodigo: string, acao: 'visualizar' | 'criar' | 'editar' | 'excluir') => {
      if (isSuperAdmin) return true
      if (isSetup) return true
      return state.permissoes[recursoCodigo]?.[acao] === true
    }
    return {
      visualizar: (cod: string) => podeAcao(cod, 'visualizar'),
      criar: (cod: string) => podeAcao(cod, 'criar'),
      editar: (cod: string) => podeAcao(cod, 'editar'),
      excluir: (cod: string) => podeAcao(cod, 'excluir'),
    }
  }, [isSuperAdmin, isSetup, state])

  return {
    ...state,
    isSetup,
    pode,
  }
}
