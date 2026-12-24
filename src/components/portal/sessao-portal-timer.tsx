'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Clock } from 'lucide-react'
import { usePortal } from '@/components/portal/portal-provider'
import { InatividadePortalDialog } from '@/components/portal/inatividade-portal-dialog'
import { PORTAL_AVISO_MINUTOS } from '@/lib/sessoes/constantes'

function formatarRestante(segundos: number): string {
  const s = Math.max(0, segundos)
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${String(m).padStart(2, '0')}m ${String(r).padStart(2, '0')}s`
}

export function SessaoPortalTimer() {
  const { expiraEm, servidorAgora, renovarSessao, sair, refresh, escola, user } = usePortal()
  const router = useRouter()
  const pathname = usePathname()
  const base = escola ? `/portal/${escola.slug}` : '/portal'
  const [agora, setAgora] = useState(() => Date.now())
  const [popupAberto, setPopupAberto] = useState(false)
  const [processando, setProcessando] = useState(false)
  const jaEstourouRef = useRef(false)
  const jaAbriuAvisoRef = useRef(false)

  const restanteSegundos = useMemo(() => {
    if (!expiraEm) return null
    const offset = servidorAgora ? new Date(servidorAgora).getTime() - Date.now() : 0
    return Math.floor((new Date(expiraEm).getTime() - (agora + offset)) / 1000)
  }, [agora, expiraEm, servidorAgora])

  useEffect(() => {
    if (!expiraEm) return
    const id = window.setInterval(() => setAgora(Date.now()), 1000)
    const aoVoltar = () => setAgora(Date.now())
    document.addEventListener('visibilitychange', aoVoltar)
    window.addEventListener('focus', aoVoltar)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', aoVoltar)
      window.removeEventListener('focus', aoVoltar)
    }
  }, [expiraEm])

  const noAviso =
    restanteSegundos !== null &&
    restanteSegundos > 0 &&
    restanteSegundos <= PORTAL_AVISO_MINUTOS * 60

  useEffect(() => {
    if (!expiraEm) {
      jaAbriuAvisoRef.current = false
      jaEstourouRef.current = false
      setPopupAberto(false)
      return
    }
    if (noAviso && !jaAbriuAvisoRef.current) {
      jaAbriuAvisoRef.current = true
      setPopupAberto(true)
    }
    if (restanteSegundos !== null && restanteSegundos <= 0 && !jaEstourouRef.current) {
      jaEstourouRef.current = true
      setPopupAberto(false)
      void (async () => {
        await refresh()
        router.replace(`${base}/login?motivo=inatividade`)
      })()
    }
  }, [base, expiraEm, noAviso, refresh, restanteSegundos, router])

  // Ao renovar, a sessão volta para ~60 min e o ciclo de aviso reinicia.
  useEffect(() => {
    if (!expiraEm || restanteSegundos === null) return
    if (restanteSegundos > PORTAL_AVISO_MINUTOS * 60) {
      jaAbriuAvisoRef.current = false
      jaEstourouRef.current = false
      setPopupAberto(false)
    }
  }, [expiraEm, restanteSegundos])

  // Não exibe aviso na tela de login/termo.
  const rotaSemShell = pathname === `${base}/login` || pathname === `${base}/termo`
  if (rotaSemShell || !user || !expiraEm || restanteSegundos === null || restanteSegundos <= 0) {
    return null
  }

  if (!noAviso && restanteSegundos > PORTAL_AVISO_MINUTOS * 60) return null

  const texto = formatarRestante(restanteSegundos)

  const continuar = async () => {
    setProcessando(true)
    try {
      await renovarSessao()
      setPopupAberto(false)
    } finally {
      setProcessando(false)
    }
  }

  const sairAgora = async () => {
    setProcessando(true)
    try {
      await sair()
    } finally {
      setProcessando(false)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setPopupAberto(true)}
        className="hidden items-center gap-1 text-[13px] text-muted-foreground tabular-nums transition-colors hover:text-foreground sm:inline-flex"
        aria-label={`Sessão expira em ${texto}. Clique para continuar conectado.`}
        title="Tempo restante até o logout por inatividade"
      >
        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
        Sessão: {texto}
      </button>
      <InatividadePortalDialog
        open={popupAberto}
        restanteTexto={texto}
        processando={processando}
        onContinuar={continuar}
        onSair={sairAgora}
        onFechar={() => setPopupAberto(false)}
      />
    </>
  )
}
