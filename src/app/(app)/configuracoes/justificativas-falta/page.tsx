'use client'

/* eslint-disable react-hooks/set-state-in-effect -- paginação/seleção de escola sincronizadas com os filtros */

import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ListChecks, Plus, SearchX, ShieldAlert, School } from 'lucide-react'
import { useAuth } from '@/components/providers/auth-provider'
import { usePermissoes } from '@/hooks/use-permissoes'
import { useListagem } from '@/hooks/use-listagem'
import {
  inativarJustificativaFalta,
  listarJustificativasFalta,
  reativarJustificativaFalta,
  type JustificativaFalta,
} from '@/lib/actions/justificativas-falta'
import { PageContainer } from '@/components/layout/page-container'
import { PageHeader } from '@/components/layout/page-header'
import { PageSection } from '@/components/layout/page-section'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { Pagination } from '@/components/ui/pagination'
import { ConfirmDialog } from '@/components/feedback/confirm-dialog'
import { JustificativaFiltros } from '@/components/justificativas/justificativa-filtros'
import { JustificativaTabela } from '@/components/justificativas/justificativa-tabela'
import { JustificativaFormDialog } from '@/components/justificativas/justificativa-form-dialog'

const RECURSO = 'configuracoes.justificativas-falta'
const ITENS_POR_PAGINA = 10

export default function JustificativasFaltaPage() {
  const { schoolId, isSuperAdmin, allSchools } = useAuth()
  const { resolved, pessoaId, pode } = usePermissoes(schoolId || '')

  const [escolaSelecionada, setEscolaSelecionada] = useState<string | null>(null)
  const [busca, setBusca] = useState('')
  const [tipo, setTipo] = useState<'todas' | 'abonadas' | 'nao_abonadas'>('todas')
  const [situacao, setSituacao] = useState<'todas' | 'ativas' | 'inativas'>('todas')
  const [pagina, setPagina] = useState(1)
  const [formOpen, setFormOpen] = useState(false)
  const [editando, setEditando] = useState<JustificativaFalta | null>(null)
  const [inativando, setInativando] = useState<JustificativaFalta | null>(null)
  const [processando, setProcessando] = useState(false)

  const podeVisualizar = pode.visualizar(RECURSO)
  const podeCriar = pode.criar(RECURSO)
  const podeEditar = pode.editar(RECURSO)

  useEffect(() => {
    if (!isSuperAdmin) return
    if (!escolaSelecionada && allSchools.length === 1) {
      setEscolaSelecionada(allSchools[0].id)
    }
  }, [isSuperAdmin, allSchools, escolaSelecionada])

  const escolaId = isSuperAdmin ? escolaSelecionada : schoolId
  const habilitado = !!escolaId && resolved && podeVisualizar

  const { dados, hasLoadedOnce, refreshing, erro, recarregar } = useListagem<JustificativaFalta>({
    habilitado,
    chave: `${escolaId || ''}|${pessoaId || ''}`,
    buscar: () => listarJustificativasFalta(escolaId as string, {}, pessoaId),
  })

  useEffect(() => {
    setPagina(1)
  }, [busca, tipo, situacao, escolaId])

  const filtradas = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase('pt-BR')
    return dados.filter((item) => {
      if (tipo === 'abonadas' && !item.abona_falta) return false
      if (tipo === 'nao_abonadas' && item.abona_falta) return false
      if (situacao === 'ativas' && !item.ativo) return false
      if (situacao === 'inativas' && item.ativo) return false
      if (termo && !item.descricao.toLocaleLowerCase('pt-BR').includes(termo)) return false
      return true
    })
  }, [dados, busca, tipo, situacao])

  const totalPaginas = Math.ceil(filtradas.length / ITENS_POR_PAGINA)
  const itensPagina = filtradas.slice((pagina - 1) * ITENS_POR_PAGINA, pagina * ITENS_POR_PAGINA)

  const abrirNova = () => {
    setEditando(null)
    setFormOpen(true)
  }

  const abrirEdicao = (justificativa: JustificativaFalta) => {
    setEditando(justificativa)
    setFormOpen(true)
  }

  const confirmarInativacao = async () => {
    if (!inativando) return
    setProcessando(true)
    try {
      await inativarJustificativaFalta(inativando.id, pessoaId)
      toast.success('Justificativa inativada.')
      setInativando(null)
      await recarregar()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao inativar justificativa')
    } finally {
      setProcessando(false)
    }
  }

  const reativar = async (justificativa: JustificativaFalta) => {
    try {
      await reativarJustificativaFalta(justificativa.id, pessoaId)
      toast.success('Justificativa reativada.')
      await recarregar()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao reativar justificativa')
    }
  }

  return (
    <PageContainer>
      <PageHeader
        title="Justificativas de Falta"
        description="Motivos de falta justificada da escola e o tratamento aplicado a cada um."
        icon={ListChecks}
      />

      <PageSection title="Filtros" variant="compact" className="mb-6">
        <JustificativaFiltros
          isSuperAdmin={isSuperAdmin}
          escolas={allSchools}
          escolaId={escolaId}
          onEscolaChange={setEscolaSelecionada}
          busca={busca}
          onBuscaChange={setBusca}
          filtros={{ tipo, situacao }}
          onTipoChange={setTipo}
          onSituacaoChange={setSituacao}
        />
      </PageSection>

      {!resolved ? (
        <PageSection title="Justificativas" variant="flush">
          <div className="p-6 space-y-3">
            <div className="h-10 bg-muted rounded-lg animate-pulse" />
            <div className="h-10 bg-muted rounded-lg animate-pulse" />
            <div className="h-10 bg-muted rounded-lg animate-pulse" />
          </div>
        </PageSection>
      ) : !podeVisualizar ? (
        <PageSection title="Justificativas" variant="flush">
          <EmptyState
            icon={ShieldAlert}
            title="Sem permissão"
            description="Seu perfil não tem acesso às justificativas de falta. Procure o gestor da unidade."
          />
        </PageSection>
      ) : !escolaId ? (
        <PageSection title="Justificativas" variant="flush">
          <EmptyState
            icon={School}
            title="Selecione uma unidade escolar"
            description="Escolha a escola nos filtros para consultar as justificativas."
          />
        </PageSection>
      ) : (
        <PageSection
          title="Justificativas"
          variant="flush"
          description={refreshing ? 'Atualizando...' : undefined}
          actions={
            podeCriar ? (
              <Button onClick={abrirNova} className="h-9">
                <Plus className="h-4 w-4 mr-2" /> Nova Justificativa
              </Button>
            ) : undefined
          }
        >
          {!hasLoadedOnce ? (
            <div className="p-6 space-y-3">
              <div className="h-10 bg-muted rounded-lg animate-pulse" />
              <div className="h-10 bg-muted rounded-lg animate-pulse" />
              <div className="h-10 bg-muted rounded-lg animate-pulse" />
            </div>
          ) : erro ? (
            <EmptyState
              icon={ShieldAlert}
              title="Não foi possível carregar"
              description={erro}
              action={<Button variant="outline" onClick={() => void recarregar()}>Tentar novamente</Button>}
            />
          ) : filtradas.length === 0 ? (
            dados.length === 0 ? (
              <EmptyState
                icon={ListChecks}
                title="Nenhuma justificativa cadastrada"
                description="Cadastre o primeiro motivo para que os lançamentos possam informá-lo."
                action={podeCriar ? <Button onClick={abrirNova}><Plus className="h-4 w-4 mr-2" />Nova Justificativa</Button> : undefined}
              />
            ) : (
              <EmptyState
                icon={SearchX}
                title="Nenhuma justificativa para os filtros"
                description="Ajuste a busca, o tipo ou a situação para ver outros resultados."
              />
            )
          ) : (
            <>
              <JustificativaTabela
                itens={itensPagina}
                podeEditar={podeEditar}
                onEditar={abrirEdicao}
                onInativar={setInativando}
                onReativar={reativar}
              />
              <div className="px-4 pb-4">
                <Pagination
                  currentPage={pagina}
                  totalPages={totalPaginas}
                  totalItems={filtradas.length}
                  itemsPerPage={ITENS_POR_PAGINA}
                  onPageChange={setPagina}
                />
              </div>
            </>
          )}
        </PageSection>
      )}

      {escolaId && (
        <JustificativaFormDialog
          open={formOpen}
          onOpenChange={setFormOpen}
          schoolId={escolaId}
          justificativa={editando}
          pessoaId={pessoaId}
          onSaved={() => void recarregar()}
        />
      )}

      <ConfirmDialog
        open={!!inativando}
        onOpenChange={(open) => !open && setInativando(null)}
        title="Inativar justificativa?"
        description="Ela deixa de aparecer em novos lançamentos, mas os registros existentes são mantidos e exibidos com o rótulo (inativa)."
        confirmLabel="Inativar"
        variant="warning"
        loading={processando}
        onConfirm={confirmarInativacao}
      />
    </PageContainer>
  )
}
