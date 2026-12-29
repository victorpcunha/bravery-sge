'use client'

import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useTabActive, useTabActivePathname } from '@/lib/tab-params'
import { useAuth } from '@/components/providers/auth-provider'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { Pagination } from '@/components/ui/pagination'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Plus, School, Shield } from 'lucide-react'
import { listarPerfis, type Perfil } from '@/lib/actions/perfis'
import { PerfilFiltros } from '@/components/perfis/perfil-filtros'
import { PerfilGrid } from '@/components/perfis/perfil-grid'
import { usePermissoes } from '@/hooks/use-permissoes'
import { toast } from 'sonner'
import { PageContainer } from '@/components/layout/page-container'
import { PageHeader } from '@/components/layout/page-header'
import { PageSection } from '@/components/layout/page-section'
import { ConfirmDialog } from '@/components/feedback/confirm-dialog'

const ITEMS_PER_PAGE = 10

export default function PerfisPage() {
  const { user, loading: authLoading, schoolId, isSuperAdmin, allSchools } = useAuth()
  const router = useRouter()
  const [perfis, setPerfis] = useState<Perfil[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [situacao, setSituacao] = useState('todas')
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [selectedSchoolId, setSelectedSchoolId] = useState<string | null>(null)
  const [currentPage, setCurrentPage] = useState(1)
  const { loaded: permLoaded, pode, pessoaId, isSetup } = usePermissoes(schoolId)
  const tabActive = useTabActive()
  const activePathname = useTabActivePathname()
  const primeiroAtivo = useRef(true)
  const saiuParaSubTelaRef = useRef(false)
  const jaCarregouRef = useRef(false)

  useEffect(() => {
    if (!authLoading && !user) router.push('/login')
  }, [user, authLoading, router])

  const effectiveId = isSuperAdmin ? selectedSchoolId : schoolId

  const loadPerfis = useCallback(async () => {
    if (isSuperAdmin && !selectedSchoolId) {
      setPerfis([])
      setLoading(false)
      return
    }
    if (!jaCarregouRef.current) setLoading(true)
    try {
      const ativo = situacao === 'todas' ? undefined : situacao === 'ativas'
      const data = await listarPerfis(effectiveId, { search: search || undefined, ativo })
      setPerfis(data)
    } catch {
      toast.error('Erro ao carregar perfis')
    } finally {
      jaCarregouRef.current = true
      setLoading(false)
    }
  }, [effectiveId, search, situacao, isSuperAdmin, selectedSchoolId])

  useEffect(() => {
    loadPerfis()
  }, [loadPerfis])

  // Keep-alive das abas: ao voltar de cadastro/edição (sub-tela do mesmo módulo)
  // o painel é reativado sem remontar e refaz a busca. Alternar para outra aba/módulo
  // não recarrega os dados.
  useEffect(() => {
    if (!tabActive) {
      if (activePathname) saiuParaSubTelaRef.current = true
      primeiroAtivo.current = false
      return
    }
    if (primeiroAtivo.current) return
    if (!saiuParaSubTelaRef.current) return
    saiuParaSubTelaRef.current = false
    loadPerfis()
  }, [tabActive, activePathname, loadPerfis])

  useEffect(() => {
    setCurrentPage(1)
  }, [search, situacao, selectedSchoolId])

  useEffect(() => {
    if (permLoaded && effectiveId && !isSetup && !pode.visualizar('gestao-usuarios.perfis')) {
      toast.error('Você não tem permissão para acessar esta página')
      router.push('/')
    }
  }, [permLoaded, effectiveId, isSetup])

  const totalPages = Math.max(1, Math.ceil(perfis.length / ITEMS_PER_PAGE))
  const perfisPaginados = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE
    return perfis.slice(start, start + ITEMS_PER_PAGE)
  }, [perfis, currentPage])

  const filtrosAtivos = search.trim() !== '' || situacao !== 'todas'

  const limparFiltros = () => {
    setSearch('')
    setSituacao('todas')
    setCurrentPage(1)
  }

  const escolaQuery = isSuperAdmin && selectedSchoolId ? `?escola=${selectedSchoolId}` : ''
  const goNovo = () => router.push(`/gestao-usuarios/perfis/novo${escolaQuery}`)

  const handleEdit = (perfil: Perfil) => {
    router.push(`/gestao-usuarios/perfis/${perfil.id}${escolaQuery}`)
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      const { excluirPerfil } = await import('@/lib/actions/perfis')
      await excluirPerfil(deleteTarget, pessoaId || undefined)
      toast.success('Perfil excluído')
      setDeleteTarget(null)
      loadPerfis()
    } catch {
      toast.error('Erro ao excluir perfil')
    } finally {
      setDeleting(false)
    }
  }

  if (authLoading || (!permLoaded)) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4" />
          <p className="text-muted-foreground">Carregando...</p>
        </div>
      </div>
    )
  }

  return (
    <>
      <PageContainer>
        <PageHeader
          title="Perfis e Permissões"
          description="Gerencie os perfis de acesso e permissões do sistema"
          icon={Shield}
        />

        <PageSection variant="compact" title="Filtros" className="mb-6">
          <PerfilFiltros
            search={search}
            onSearchChange={setSearch}
            situacao={situacao}
            onSituacaoChange={setSituacao}
            escolaFiltro={
              isSuperAdmin && allSchools.length > 0 ? (
                <Select
                  value={selectedSchoolId ?? ''}
                  onValueChange={(v) => setSelectedSchoolId(v || null)}
                >
                  <SelectTrigger className="w-auto min-w-[180px] h-9">
                    <SelectValue placeholder="Selecione uma escola" />
                  </SelectTrigger>
                  <SelectContent>
                    {allSchools.map(s => (
                      <SelectItem key={s.id} value={s.id}>{s.nome_escola}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : undefined
            }
          />
        </PageSection>

        {isSuperAdmin && !selectedSchoolId ? (
          <Card className="shadow-sm">
            <EmptyState
              icon={School}
              title="Selecione uma escola"
              description="Escolha uma unidade escolar no filtro acima para listar os perfis."
            />
          </Card>
        ) : (
        <PageSection
          title="Perfis cadastrados"
          variant="flush"
          actions={
            <div className="flex items-center gap-2">
              <span className="text-[14px] text-muted-foreground tabular-nums">{perfis.length} registro(s)</span>
              {pode.criar('gestao-usuarios.perfis') && (
                <Button onClick={goNovo} size="sm">
                  <Plus className="mr-2 h-4 w-4" /> Novo Perfil
                </Button>
              )}
            </div>
          }
        >
          {loading ? (
            <Card className="shadow-sm">
              <div className="p-6 space-y-3">
                {[1, 2, 3].map(i => (
                  <div key={i} className="h-10 bg-muted rounded-lg animate-pulse" />
                ))}
              </div>
            </Card>
          ) : perfis.length === 0 ? (
            <Card className="shadow-sm">
              {filtrosAtivos ? (
                <EmptyState
                  icon={Shield}
                  title="Nenhum resultado para os filtros aplicados"
                  description="Tente ajustar a busca ou a situação para encontrar perfis."
                  action={
                    <Button variant="outline" onClick={limparFiltros}>
                      Limpar filtros
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={Shield}
                  title="Nenhum perfil cadastrado"
                  description="Crie perfis para organizar as permissões de acesso ao sistema."
                  action={
                    <Button onClick={goNovo}>
                      <Plus className="mr-2 h-4 w-4" />
                      Novo Perfil
                    </Button>
                  }
                />
              )}
            </Card>
          ) : (
            <>
              <PerfilGrid
                perfis={perfisPaginados}
                loading={loading}
                onEdit={handleEdit}
                onDelete={(id) => setDeleteTarget(id)}
                podeEditar={pode.editar('gestao-usuarios.perfis')}
                podeExcluir={pode.excluir('gestao-usuarios.perfis')}
              />
              {totalPages > 1 && (
                <div className="px-6 py-4 border-t border-border">
                  <Pagination
                    currentPage={currentPage}
                    totalPages={totalPages}
                    totalItems={perfis.length}
                    itemsPerPage={ITEMS_PER_PAGE}
                    onPageChange={setCurrentPage}
                  />
                </div>
              )}
            </>
          )}
        </PageSection>
        )}
      </PageContainer>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null) }}
        title="Excluir perfil"
        description="Tem certeza que deseja excluir este perfil? Esta ação não pode ser desfeita."
        confirmLabel="Excluir"
        variant="destructive"
        onConfirm={handleDelete}
        loading={deleting}
      />
    </>
  )
}
