'use client'

import type { ReactNode } from 'react'
import {
  useCampoPersistido,
  type EstadoCampo,
  type StatusCampo,
} from '@/hooks/use-campo-persistido'
import type { ResultadoSalvamento } from '@/lib/salvamento-fila'

type Props<V> = {
  chave: string
  valorServidor: V
  salvar: (valor: V) => Promise<ResultadoSalvamento<V>>
  comparar?: (a: V, b: V) => boolean
  onStatusChange?: (status: StatusCampo, savedAt: string | null) => void
  children: (estado: EstadoCampo<V>) => ReactNode
}

export function CampoPersistido<V>({ children, ...opcoes }: Props<V>) {
  const estado = useCampoPersistido(opcoes)
  return <>{children(estado)}</>
}
