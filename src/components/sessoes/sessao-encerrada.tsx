'use client'

import { ShieldAlert } from 'lucide-react'

const MENSAGENS: Record<string, string> = {
  substituida:
    'Sua sessão foi encerrada porque o acesso continuou em outro dispositivo ou guia.',
  expirada: 'Sua sessão expirou. Entre novamente.',
  encerrada: 'Sua sessão foi encerrada. Entre novamente.',
  sessao_encerrada: 'Sua sessão foi encerrada. Entre novamente.',
}

export function SessaoEncerradaAviso({ motivo }: { motivo?: string | null }) {
  if (!motivo) return null
  const texto = MENSAGENS[motivo] || MENSAGENS.encerrada
  return (
    <div
      role="status"
      className="mb-4 flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2.5 text-[13px] text-foreground"
    >
      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
      <span>{texto}</span>
    </div>
  )
}
