'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import type { User } from '@supabase/supabase-js'
import {
  registrarAtividadePortal,
  renovarSessaoPortal,
  sairPortal,
  type EstadoSessaoPortal,
} from '@/lib/actions/sessao-portal'
import {
  getPortalSessaoCompleta,
  type AlunoVinculado,
  type SessaoPortal,
} from '@/lib/actions/portal'
import { CANAL_SESSAO_PORTAL } from '@/lib/sessoes/constantes'
import type { ModulosVisiveis } from '@/lib/portal-modulos'

export type EscolaPortalCtx = {
  schoolId: string
  slug: string
  nome: string
  branding: {
    nome: string
    logo: string | null
    imagemFundo: string | null
    textoLogin: string | null
  } | null
  modulosVisiveis: ModulosVisiveis
  documentosLiberados: Record<string, boolean>
}

type PortalContextValue = {
  user: User | null
  escola: EscolaPortalCtx | null
  sessao: SessaoPortal | null
  alunos: AlunoVinculado[]
  aluno: AlunoVinculado | null
  loading: boolean
  expiraEm: string | null
  servidorAgora: string | null
  emAviso: boolean
  renovarSessao: () => Promise<void>
  selecionarAluno: (alunoId: string) => void
  refresh: () => Promise<void>
  aplicarLogin: (estado: EstadoSessaoPortal, sessao: SessaoPortal) => boolean
  sair: () => Promise<void>
}

const PortalContext = createContext<PortalContextValue | null>(null)

const STORAGE_ALUNO = 'portal.alunoId'
const THROTTLE_ATIVIDADE_MS = 60_000

export function PortalProvider({
  children,
  escola = null,
}: {
  children: React.ReactNode
  escola?: EscolaPortalCtx | null
}) {
  const router = useRouter()
  const pathname = usePathname()
  const base = escola ? `/portal/${escola.slug}` : '/portal'
  const escolaSchoolId = escola?.schoolId ?? null
  const [user, setUser] = useState<User | null>(null)
  const [sessao, setSessao] = useState<SessaoPortal | null>(null)
  const [alunoId, setAlunoId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [expiraEm, setExpiraEm] = useState<string | null>(null)
  const [servidorAgora, setServidorAgora] = useState<string | null>(null)
  const [emAviso, setEmAviso] = useState(false)
  const sessaoChave = useRef<string>('')
  const ultimaAtividadeRef = useRef(0)
  const emAvisoRef = useRef(false)
  const ultimaSyncRef = useRef(0)

  useEffect(() => {
    emAvisoRef.current = emAviso
  }, [emAviso])

  const limpar = useCallback(() => {
    sessaoChave.current = ''
    setUser(null)
    setSessao(null)
    setExpiraEm(null)
    setServidorAgora(null)
    setEmAviso(false)
    setAlunoId(null)
  }, [])

  const aplicarEstado = useCallback((estado: EstadoSessaoPortal) => {
    if (!estado.autenticado) {
      limpar()
      return false
    }
    setExpiraEm(estado.expiraEm)
    setServidorAgora(estado.servidorAgora)
    setEmAviso(estado.emAviso)
    return true
  }, [limpar])

  const aplicarSessao = useCallback(
    (estado: EstadoSessaoPortal, s: SessaoPortal | null): boolean => {
      if (!aplicarEstado(estado) || !estado.autenticado || !s) return false
      const chave = JSON.stringify(s)
      if (sessaoChave.current !== chave) {
        sessaoChave.current = chave
        setUser({
          id: estado.personId,
          email: s.responsavel.email,
          app_metadata: {},
          user_metadata: {},
          aud: 'authenticated',
          created_at: new Date().toISOString(),
        } as unknown as User)
        setSessao(s)
        const salvos =
          typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_ALUNO) : null
        const valido = salvos && s.alunos.some((a) => a.alunoId === salvos)
        if (s.alunos.length === 1) setAlunoId(s.alunos[0].alunoId)
        else if (valido) setAlunoId(salvos)
        else setAlunoId(null)
      }
      return true
    },
    [aplicarEstado]
  )

  const carregar = useCallback(
    async (mostrarLoading = false) => {
      if (mostrarLoading) setLoading(true)
      try {
        const { estado, sessao: s } = await getPortalSessaoCompleta(escolaSchoolId ?? undefined)
        aplicarSessao(estado, s)
      } catch {
        limpar()
      } finally {
        if (mostrarLoading) setLoading(false)
      }
    },
    [aplicarSessao, escolaSchoolId, limpar]
  )

  useEffect(() => {
    void carregar(true)
  }, [carregar])

  // Sincroniza ao voltar para a guia e propaga renovação entre guias do portal.
  useEffect(() => {
    const aoVoltar = () => {
      if (document.visibilityState !== 'visible') return
      if (Date.now() - ultimaSyncRef.current < 2000) return
      ultimaSyncRef.current = Date.now()
      if (emAvisoRef.current) return
      void carregar(false)
    }
    document.addEventListener('visibilitychange', aoVoltar)
    window.addEventListener('focus', aoVoltar)

    let canal: BroadcastChannel | null = null
    try {
      canal = new BroadcastChannel(CANAL_SESSAO_PORTAL)
      canal.onmessage = (evento) => {
        const dados = evento.data as { tipo?: string; expiraEm?: string; servidorAgora?: string }
        if (dados?.tipo === 'renovada' && dados.expiraEm) {
          setExpiraEm(dados.expiraEm)
          if (dados.servidorAgora) setServidorAgora(dados.servidorAgora)
          setEmAviso(false)
          emAvisoRef.current = false
        } else if (dados?.tipo === 'saiu') {
          limpar()
          router.replace(`${base}/login`)
        }
      }
    } catch {
      canal = null
    }

    return () => {
      document.removeEventListener('visibilitychange', aoVoltar)
      window.removeEventListener('focus', aoVoltar)
      canal?.close()
    }
  }, [base, carregar, limpar, router])

  const registrarAtividade = useCallback(async () => {
    if (!user || emAvisoRef.current) return
    const agora = Date.now()
    if (agora - ultimaAtividadeRef.current < THROTTLE_ATIVIDADE_MS) return
    ultimaAtividadeRef.current = agora
    const estado = await registrarAtividadePortal({ tipo: 'interacao' })
    if (!aplicarEstado(estado) && !estado.autenticado) {
      limpar()
    }
  }, [aplicarEstado, limpar, user])

  // Atividade real: interação e navegação; nunca timers/background.
  useEffect(() => {
    if (!user) return
    const eventos: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'touchstart']
    const aoInteragir = () => void registrarAtividade()
    for (const evento of eventos) window.addEventListener(evento, aoInteragir, { passive: true })
    let ultimoScroll = 0
    const aoRolar = () => {
      const agora = Date.now()
      if (agora - ultimoScroll < 1500) return
      ultimoScroll = agora
      void registrarAtividade()
    }
    window.addEventListener('scroll', aoRolar, { passive: true })
    return () => {
      for (const evento of eventos) window.removeEventListener(evento, aoInteragir)
      window.removeEventListener('scroll', aoRolar)
    }
  }, [registrarAtividade, user])

  useEffect(() => {
    if (!user) return
    void registrarAtividade()
  }, [pathname, registrarAtividade, user])

  useEffect(() => {
    const loginPath = `${base}/login`
    const termoPath = `${base}/termo`
    const alunoPath = `${base}/aluno`
    const selecionarPath = `${base}/selecionar-aluno`
    if (loading || pathname === loginPath) return
    if (!user || !sessao) {
      router.replace(loginPath)
      return
    }
    if (sessao.termoPendente && pathname !== termoPath) {
      router.replace(termoPath)
      return
    }
    if (!sessao.termoPendente && pathname === termoPath) {
      router.replace(alunoPath)
      return
    }
    if (!sessao.termoPendente && sessao.alunos.length !== 1 && !alunoId && pathname !== selecionarPath) {
      router.replace(selecionarPath)
    }
  }, [loading, user, sessao, alunoId, pathname, router, base])

  const selecionarAluno = useCallback((id: string) => {
    setAlunoId(id)
    try {
      window.localStorage.setItem(STORAGE_ALUNO, id)
    } catch {
      /* noop */
    }
  }, [])

  const refresh = useCallback(async () => {
    await carregar(false)
  }, [carregar])

  const aplicarLogin = useCallback(
    (estado: EstadoSessaoPortal, s: SessaoPortal) => {
      const ok = aplicarSessao(estado, s)
      setLoading(false)
      return ok
    },
    [aplicarSessao]
  )

  const renovarSessao = useCallback(async () => {
    const estado = await renovarSessaoPortal()
    if (!aplicarEstado(estado) || !estado.autenticado) {
      limpar()
      router.replace(`${base}/login?motivo=inatividade`)
      return
    }
    emAvisoRef.current = false
    try {
      const canal = new BroadcastChannel(CANAL_SESSAO_PORTAL)
      canal.postMessage({
        tipo: 'renovada',
        expiraEm: estado.expiraEm,
        servidorAgora: estado.servidorAgora,
      })
      canal.close()
    } catch {
      /* noop */
    }
  }, [aplicarEstado, base, limpar, router])

  const sair = useCallback(async () => {
    await sairPortal()
    limpar()
    try {
      const canal = new BroadcastChannel(CANAL_SESSAO_PORTAL)
      canal.postMessage({ tipo: 'saiu' })
      canal.close()
    } catch {
      /* noop */
    }
    router.replace(`${base}/login`)
  }, [base, limpar, router])

  const aluno = useMemo(
    () => sessao?.alunos.find((a) => a.alunoId === alunoId) ?? null,
    [sessao, alunoId]
  )

  const value = useMemo(
    () => ({
      user,
      escola,
      sessao,
      alunos: sessao?.alunos ?? [],
      aluno,
      loading,
      expiraEm,
      servidorAgora,
      emAviso,
      renovarSessao,
      selecionarAluno,
      refresh,
      aplicarLogin,
      sair,
    }),
    [
      user,
      escola,
      sessao,
      aluno,
      loading,
      expiraEm,
      servidorAgora,
      emAviso,
      renovarSessao,
      selecionarAluno,
      refresh,
      aplicarLogin,
      sair,
    ]
  )

  return <PortalContext.Provider value={value}>{children}</PortalContext.Provider>
}

export function usePortal() {
  const ctx = useContext(PortalContext)
  if (!ctx) {
    throw new Error('usePortal deve ser usado dentro de PortalProvider')
  }
  return ctx
}
