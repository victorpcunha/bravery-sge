'use client'

import { useMemo } from 'react'
import { useAuth } from '@/components/providers/auth-provider'
import type { PermissoesPorRecurso } from '@/lib/actions/perfis'

/**
 * Permissões derivadas do contexto único de sessão carregado pelo AuthProvider.
 * Não refaz consultas de pessoa/permissões por componente.
 */
export function usePermissoes(schoolId: string | null) {
  const {
    user,
    isSuperAdmin,
    pessoaId,
    schoolResolved,
    permissoes,
  } = useAuth()

  const resolved = Boolean(user) && schoolResolved
  const loaded = resolved
  const isSetup = resolved && !pessoaId && !isSuperAdmin

  const pode = useMemo(() => {
    const podeAcao = (
      recursoCodigo: string,
      acao: 'visualizar' | 'criar' | 'editar' | 'excluir'
    ) => {
      if (isSuperAdmin) return true
      if (isSetup) return true
      return permissoes?.[recursoCodigo]?.[acao] === true
    }
    return {
      visualizar: (cod: string) => podeAcao(cod, 'visualizar'),
      criar: (cod: string) => podeAcao(cod, 'criar'),
      editar: (cod: string) => podeAcao(cod, 'editar'),
      excluir: (cod: string) => podeAcao(cod, 'excluir'),
    }
  }, [isSuperAdmin, isSetup, permissoes])

  return {
    loaded,
    resolved,
    pessoaId: pessoaId || null,
    permissoes: (permissoes || {}) as PermissoesPorRecurso,
    error: null as string | null,
    isSetup,
    pode,
    schoolId,
  }
}
