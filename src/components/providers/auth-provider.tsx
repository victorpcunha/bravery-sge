'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { User, Session } from '@supabase/supabase-js'
import {
  cancelarSubstituicaoInterna,
  confirmarSubstituicaoInterna,
  iniciarLoginInterno,
  obterContextoSessaoInterna,
  sairSessaoInterna,
} from '@/lib/actions/sessao-interna'
import { salvarMotivoSessao } from '@/lib/sessao-cliente'
import type { ContextoSessaoInterna } from '@/lib/sessoes/sessao-interna'
import type { PermissoesPorRecurso } from '@/lib/actions/perfis'

export type ConfirmacaoSessao = {
  token: string
  expiraEm: string
  mensagem: string
}

export type SessionUiStatus =
  | 'verificando'
  | 'ativa'
  | 'ausente'
  | 'substituida'
  | 'expirada'
  | 'encerrada'

type AuthContextType = {
  user: User | null
  session: Session | null
  loading: boolean
  signIn: (
    identificador: string,
    password: string
  ) => Promise<{ error: Error | null; confirmacao?: ConfirmacaoSessao }>
  confirmarSubstituicao: (token: string) => Promise<{ error: Error | null }>
  cancelarSubstituicao: (token: string) => Promise<void>
  signOut: () => Promise<void>
  invalidarSessaoLocal: (status: 'substituida' | 'expirada' | 'encerrada' | 'ausente') => void
  refreshContext: () => Promise<void>
  schoolId: string | null
  schoolResolved: boolean
  isSuperAdmin: boolean
  allSchools: { id: string; nome_escola: string }[]
  nomeCompleto: string
  iniciais: string
  pessoaId: string | null
  permissoes: PermissoesPorRecurso
  sessionStatus: SessionUiStatus
  sessionMessage: string | null
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

function getInitials(nome: string): string {
  const parts = nome.trim().split(/\s+/)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase()
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase()
}

function formatarNome(email: string | null | undefined): string {
  const emailName = email?.split('@')[0] || ''
  return emailName
    .split(/[._-]/)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
    .join(' ')
}

function userSintetico(contexto: ContextoSessaoInterna): User {
  const email = contexto.pessoa?.email || contexto.sessao.email || undefined
  return {
    id: contexto.sessao.authUserId,
    email,
    phone: '',
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    created_at: contexto.sessao.iniciadaEm,
    is_anonymous: false,
    identities: [],
  } as unknown as User
}

function statusDeCodigo(status: string): SessionUiStatus {
  if (status === 'substituida' || status === 'expirada' || status === 'encerrada') return status
  return 'ausente'
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [schoolId, setSchoolId] = useState<string | null>(null)
  const [schoolResolved, setSchoolResolved] = useState(false)
  const [isSuperAdmin, setIsSuperAdmin] = useState(false)
  const [allSchools, setAllSchools] = useState<{ id: string; nome_escola: string }[]>([])
  const [nomeCompleto, setNomeCompleto] = useState('')
  const [iniciais, setIniciais] = useState('')
  const [pessoaId, setPessoaId] = useState<string | null>(null)
  const [permissoes, setPermissoes] = useState<PermissoesPorRecurso>({})
  const [sessionStatus, setSessionStatus] = useState<SessionUiStatus>('verificando')
  const [sessionMessage, setSessionMessage] = useState<string | null>(null)
  const ultimaCargaRef = useRef(0)
  const emVooRef = useRef<Promise<void> | null>(null)

  const limparEstado = useCallback((status: SessionUiStatus, mensagem: string | null = null) => {
    setUser(null)
    setSession(null)
    setSchoolId(null)
    setSchoolResolved(true)
    setIsSuperAdmin(false)
    setAllSchools([])
    setNomeCompleto('')
    setIniciais('')
    setPessoaId(null)
    setPermissoes({})
    setSessionStatus(status)
    setSessionMessage(mensagem)
    setLoading(false)
  }, [])

  const aplicarContexto = useCallback((contexto: ContextoSessaoInterna) => {
    const u = userSintetico(contexto)
    const nome = contexto.pessoa?.nomeCompleto || formatarNome(contexto.sessao.email)
    setUser(u)
    setSession(null)
    setIsSuperAdmin(contexto.isSuperAdmin)
    setAllSchools(contexto.escolas)
    if (contexto.isSuperAdmin) {
      setSchoolId(null)
    } else {
      setSchoolId(contexto.escolaPadraoId || contexto.schoolIds[0] || null)
    }
    setSchoolResolved(true)
    setNomeCompleto(nome)
    setIniciais(getInitials(nome))
    setPessoaId(contexto.pessoa?.id || null)
    setPermissoes(contexto.permissoes || {})
    setSessionStatus('ativa')
    setSessionMessage(null)
    setLoading(false)
    ultimaCargaRef.current = Date.now()
  }, [])

  const carregarContexto = useCallback(
    async (forcar = false) => {
      if (!forcar && emVooRef.current) return emVooRef.current
      const promessa = (async () => {
        const resultado = await obterContextoSessaoInterna()
        if (resultado.autenticado) {
          aplicarContexto(resultado.contexto)
        } else {
          const status = statusDeCodigo(resultado.status)
          if (status === 'substituida' || status === 'expirada' || status === 'encerrada') {
            salvarMotivoSessao(status)
          }
          limparEstado(status)
        }
      })().catch(() => {
        limparEstado('ausente')
      })
      emVooRef.current = promessa
      try {
        await promessa
      } finally {
        emVooRef.current = null
      }
    },
    [aplicarContexto, limparEstado]
  )

  useEffect(() => {
    void carregarContexto(true)
  }, [carregarContexto])

  // Revalida o contexto (permissões/escolas) ao voltar o foco, com janela mínima.
  useEffect(() => {
    const aoVoltar = () => {
      if (document.visibilityState !== 'visible') return
      if (!user) return
      if (Date.now() - ultimaCargaRef.current < 30_000) return
      void carregarContexto(true)
    }
    document.addEventListener('visibilitychange', aoVoltar)
    window.addEventListener('focus', aoVoltar)
    return () => {
      document.removeEventListener('visibilitychange', aoVoltar)
      window.removeEventListener('focus', aoVoltar)
    }
  }, [carregarContexto, user])

  const signIn = useCallback(
    async (identificador: string, password: string) => {
      setSessionMessage(null)
      const resultado = await iniciarLoginInterno({ identificador, senha: password })
      if (resultado.status === 'invalido') {
        return { error: new Error(resultado.mensagem) }
      }
      if (resultado.status === 'confirmar_substituicao') {
        return {
          error: null,
          confirmacao: {
            token: resultado.confirmacaoToken,
            expiraEm: resultado.expiraEm,
            mensagem: resultado.mensagem,
          },
        }
      }
      aplicarContexto(resultado.contexto)
      return { error: null }
    },
    [aplicarContexto]
  )

  const confirmarSubstituicao = useCallback(
    async (token: string) => {
      const resultado = await confirmarSubstituicaoInterna({ confirmacaoToken: token })
      if (resultado.status !== 'autenticado') {
        return { error: new Error('Não foi possível confirmar a troca de sessão') }
      }
      aplicarContexto(resultado.contexto)
      return { error: null }
    },
    [aplicarContexto]
  )

  const cancelarSubstituicao = useCallback(async (token: string) => {
    await cancelarSubstituicaoInterna({ confirmacaoToken: token })
  }, [])

  const signOut = useCallback(async () => {
    try {
      await sairSessaoInterna()
    } finally {
      limparEstado('ausente')
    }
  }, [limparEstado])

  const invalidarSessaoLocal = useCallback(
    (status: 'substituida' | 'expirada' | 'encerrada' | 'ausente') => {
      if (status === 'substituida' || status === 'expirada' || status === 'encerrada') {
        salvarMotivoSessao(status)
      }
      limparEstado(status, status === 'substituida' ? 'Sessão encerrada em outro acesso' : null)
    },
    [limparEstado]
  )

  const refreshContext = useCallback(async () => {
    await carregarContexto(true)
  }, [carregarContexto])

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        signIn,
        confirmarSubstituicao,
        cancelarSubstituicao,
        signOut,
        invalidarSessaoLocal,
        refreshContext,
        schoolId,
        schoolResolved,
        isSuperAdmin,
        allSchools,
        nomeCompleto,
        iniciais,
        pessoaId,
        permissoes,
        sessionStatus,
        sessionMessage,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
