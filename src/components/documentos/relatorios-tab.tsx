'use client'

import { useEffect, useState } from 'react'
import { AlertCircle, RefreshCw } from 'lucide-react'
import { PageSection } from '@/components/layout/page-section'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import {
  getCatalogoRelatorios,
  listarPreferenciasRelatorio,
} from '@/lib/actions/relatorios'
import type {
  CatalogoRelatoriosResposta,
  PermissoesRelatorios,
  PreferenciaRelatorioDTO,
} from '@/lib/relatorios/tipos'
import RelatoriosBuilder from './relatorios/relatorios-builder'

type Props = {
  schoolId: string | null
  pessoaId: string | null
  podeCriar?: boolean
  podeEditar?: boolean
  podeExcluir?: boolean
}

type EstadoCarregamento = {
  chave: string
  catalogo: CatalogoRelatoriosResposta | null
  preferencias: PreferenciaRelatorioDTO[]
  erro: string | null
}

export default function RelatoriosTab({
  schoolId,
  pessoaId,
  podeCriar,
  podeEditar,
  podeExcluir,
}: Props) {
  const [tentativa, setTentativa] = useState(0)
  const [estado, setEstado] = useState<EstadoCarregamento | null>(null)
  const chave = schoolId ? `${schoolId}|${pessoaId || ''}|${tentativa}` : ''

  useEffect(() => {
    if (!schoolId) return
    let cancelado = false
    const chaveLocal = `${schoolId}|${pessoaId || ''}|${tentativa}`

    Promise.all([
      getCatalogoRelatorios(schoolId, pessoaId),
      listarPreferenciasRelatorio(schoolId, pessoaId),
    ])
      .then(([catalogo, preferencias]) => {
        if (cancelado) return
        setEstado({ chave: chaveLocal, catalogo, preferencias, erro: null })
      })
      .catch(err => {
        if (cancelado) return
        setEstado({
          chave: chaveLocal,
          catalogo: null,
          preferencias: [],
          erro:
            err instanceof Error
              ? err.message
              : 'Não foi possível carregar os relatórios. Tente novamente.',
        })
      })

    return () => {
      cancelado = true
    }
  }, [schoolId, pessoaId, tentativa])

  if (!schoolId) return null

  const atual = estado?.chave === chave ? estado : null

  if (!atual) {
    return (
      <PageSection
        title="Relatórios"
        description="Carregando o construtor de relatórios..."
      >
        <div className="space-y-3 animate-pulse" aria-label="Carregando relatórios">
          <div className="h-24 w-full rounded-lg bg-muted" />
          <div className="h-10 w-full rounded-lg bg-muted" />
          <div className="h-40 w-full rounded-lg bg-muted" />
        </div>
      </PageSection>
    )
  }

  if (atual.erro || !atual.catalogo) {
    return (
      <PageSection title="Relatórios" description="Relatórios customizados da Unidade Escolar">
        <EmptyState
          icon={AlertCircle}
          title="Não foi possível carregar os relatórios"
          description={atual.erro || 'Tente novamente em instantes.'}
          action={
            <Button
              type="button"
              variant="outline"
              onClick={() => setTentativa(n => n + 1)}
              className="min-h-[40px] gap-2"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Tentar novamente
            </Button>
          }
        />
      </PageSection>
    )
  }

  const permissoes: PermissoesRelatorios = {
    podeCriar:
      atual.catalogo.permissoes.podeCriar && (podeCriar === undefined ? true : podeCriar),
    podeEditar:
      atual.catalogo.permissoes.podeEditar &&
      (podeEditar === undefined ? true : podeEditar),
    podeExcluir:
      atual.catalogo.permissoes.podeExcluir &&
      (podeExcluir === undefined ? true : podeExcluir),
  }

  return (
    <RelatoriosBuilder
      key={chave}
      schoolId={schoolId}
      pessoaId={pessoaId}
      catalogo={{ ...atual.catalogo, permissoes }}
      preferenciasIniciais={atual.preferencias}
    />
  )
}
