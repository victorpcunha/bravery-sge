'use client'

import { useEffect } from 'react'
import { inicializarSessaoCliente } from '@/lib/sessao-cliente'

/** Instala o interceptor de fetch antes de qualquer Server Action do app. */
export function SessaoClienteInit() {
  // Síncrono no primeiro render para estar ativo antes de qualquer efeito/ação.
  if (typeof window !== 'undefined') inicializarSessaoCliente()
  useEffect(() => {
    inicializarSessaoCliente()
  }, [])
  return null
}
