'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useTabActive, useTabActivePathname } from '@/lib/tab-params'
import { useAuth } from '@/components/providers/auth-provider'
import { usePermissoes } from '@/hooks/use-permissoes'
import { getComunicadosPagina, excluirComunicado, type ComunicadoLista } from '@/lib/actions/comunicados'
import { Button } from '@/components/ui/button'
import { PageContainer } from '@/components/layout/page-container'
import { PageHeader } from '@/components/layout/page-header'
import { PageSection } from '@/components/layout/page-section'
import { EmptyState } from '@/components/ui/empty-state'
import { Pagination } from '@/components/ui/pagination'
import { Skeleton } from '@/components/ui/skeleton'
import { ConfirmDialog } from '@/components/feedback/confirm-dialog'
import { ComunicadoFiltros, type OpcaoFiltro } from '@/components/comunicados/comunicado-filtros'
import { ComunicadoMinicard } from '@/components/comunicados/comunicado-minicard'
import { Megaphone, Plus, SearchX, FileText, ShieldAlert, School } from 'lucide-react'
import { toast } from 'sonner'

const RECURSO = 'portal.comunicados'
const ITEMS_PER_PAGE = 10

export default function ComunicadosPage() {
  const router = useRouter()
  const { schoolId, isSuperAdmin, allSchools } = useAuth()
  const [selectedSchoolId, setSelectedSchoolId] = useState<string | null>(null)

  const [anos, setAnos] = useState<Array<{ id: string; descricao: string }>>([])
  const [anoLetivoId, setAnoLetivoId] = useState('')
  const [etapas, setEtapas] = useState<OpcaoFiltro[]>([])
  const [etapaId, setEtapaId] = useState('__all__')
  const [turmas, setTurmas] = useState<OpcaoFiltro[]>([])
  const [turmaId, setTurmaId] = useState('__all__')
  const [dataEnvio, setDataEnvio] = useState('')
  const [dataFinal, setDataFinal] = useState('')

  const [comunicados, setComunicados] = useState<ComunicadoLista[]>([])
  const [loading, setLoading] = useState(true)
  const [currentPage, setCurrentPage] = useState(1)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const tabActive = useTabActive()
  const activePathname = useTabActivePathname()
  const primeiroAtivo = useRef(true)
  const saiuParaSubTelaRef = useRef(false)
  const chaveRef = useRef('')
  const seqRef = useRef(0)
  const jaCarregouRef = useRef(false)

  const { loaded: permLoaded, pessoaId: pid, pode } = usePermissoes(schoolId || '')
  const pessoaId = pid ?? null

  const effectiveSchoolId = isSuperAdmin ? selectedSchoolId : schoolId
  const podeVisualizar = pode.visualizar(RECURSO)
  const podeCriar = pode.criar(RECURSO)
  const podeEditar = pode.editar(RECURSO)
  const podeExcluir = pode.excluir(RECURSO)

  useEffect(() => {
    setAnoLetivoId('')
    setEtapaId('__all__')
    setTurmaId('__all__')
    setDataEnvio('')
    setDataFinal('')
    setAnos([])
    setEtapas([])
    setTurmas([])
    setComunicados([])
    chaveRef.current = ''
  }, [effectiveSchoolId])

  useEffect(() => {
    setCurrentPage(1)
  }, [anoLetivoId, etapaId, turmaId, dataEnvio, dataFinal])

  const carregarPagina = useCallback(async (opcoes?: {
    anoLetivoId?: string | null
    etapaId?: string | null
    turmaId?: string | null
    dataEnvio?: string
    dataFinal?: string
  }) => {
    if (!permLoaded) return
    if (!podeVisualizar) {
      setLoading(false)
      return
    }
    if (!effectiveSchoolId) {
      setComunicados([])
      setLoading(false)
      return
    }
    const alvoAno = opcoes?.anoLetivoId ?? (anoLetivoId || null)
    const alvoEtapa = opcoes?.etapaId ?? (etapaId === '__all__' ? null : etapaId)
    const alvoTurma = opcoes?.turmaId ?? (turmaId === '__all__' ? null : turmaId)
    const alvoDataEnvio = opcoes?.dataEnvio ?? dataEnvio
    const alvoDataFinal = opcoes?.dataFinal ?? dataFinal
    const chave = `${effectiveSchoolId}|${pessoaId ?? ''}|${alvoAno ?? ''}|${alvoEtapa ?? ''}|${alvoTurma ?? ''}|${alvoDataEnvio}|${alvoDataFinal}`
    if (chaveRef.current === chave) return
    chaveRef.current = chave
    const seq = ++seqRef.current
    if (!jaCarregouRef.current) setLoading(true)
    try {
      const resultado = await getComunicadosPagina(effectiveSchoolId, pessoaId, {
        anoLetivoId: alvoAno,
        etapaId: alvoEtapa,
        turmaId: alvoTurma,
        dataEnvio: alvoDataEnvio,
        dataFinal: alvoDataFinal,
      })
      if (seq !== seqRef.current) return
      chaveRef.current = `${effectiveSchoolId}|${pessoaId ?? ''}|${resultado.anoId}|${alvoEtapa ?? ''}|${alvoTurma ?? ''}|${alvoDataEnvio}|${alvoDataFinal}`
      setAnos(resultado.anos.map(a => ({ id: a.id, descricao: a.descricao })))
      setAnoLetivoId(resultado.anoId)
      setEtapas(resultado.etapas)
      setTurmas(resultado.turmas)
      setComunicados(resultado.comunicados)
      jaCarregouRef.current = true
    } catch {
      if (seq !== seqRef.current) return
      chaveRef.current = ''
      toast.error('Erro ao carregar comunicados')
    } finally {
      if (seq === seqRef.current) setLoading(false)
    }
  }, [effectiveSchoolId, pessoaId, permLoaded, podeVisualizar, anoLetivoId, etapaId, turmaId, dataEnvio, dataFinal])

  useEffect(() => {
    if (!effectiveSchoolId && isSuperAdmin) {
      setAnos([])
      setEtapas([])
      setTurmas([])
      setComunicados([])
      setLoading(false)
      return
    }
    if (effectiveSchoolId) {
      void carregarPagina({
        anoLetivoId: null,
        etapaId: null,
        turmaId: null,
        dataEnvio: '',
        dataFinal: '',
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- carga inicial/reabertura por escola; filtros usam handlers próprios
  }, [effectiveSchoolId, pessoaId, permLoaded, podeVisualizar])

  const handleAnoChange = (id: string) => {
    setAnoLetivoId(id)
    setEtapaId('__all__')
    setTurmaId('__all__')
    void carregarPagina({ anoLetivoId: id, etapaId: null, turmaId: null, dataEnvio, dataFinal })
  }
  const handleEtapaChange = (v: string) => {
    setEtapaId(v)
    setTurmaId('__all__')
    void carregarPagina({ anoLetivoId, etapaId: v === '__all__' ? null : v, turmaId: null, dataEnvio, dataFinal })
  }
  const handleTurmaChange = (v: string) => {
    setTurmaId(v)
    void carregarPagina({ anoLetivoId, etapaId: etapaId === '__all__' ? null : etapaId, turmaId: v === '__all__' ? null : v, dataEnvio, dataFinal })
  }
  const handleDataEnvio = (v: string) => {
    setDataEnvio(v)
    void carregarPagina({ anoLetivoId, etapaId: etapaId === '__all__' ? null : etapaId, turmaId: turmaId === '__all__' ? null : turmaId, dataEnvio: v, dataFinal })
  }
  const handleDataFinal = (v: string) => {
    setDataFinal(v)
    void carregarPagina({ anoLetivoId, etapaId: etapaId === '__all__' ? null : etapaId, turmaId: turmaId === '__all__' ? null : turmaId, dataEnvio, dataFinal: v })
  }
  const recarregar = useCallback(() => {
    chaveRef.current = ''
    return carregarPagina({
      anoLetivoId,
      etapaId: etapaId === '__all__' ? null : etapaId,
      turmaId: turmaId === '__all__' ? null : turmaId,
      dataEnvio,
      dataFinal,
    })
  }, [carregarPagina, anoLetivoId, etapaId, turmaId, dataEnvio, dataFinal])

  // Keep-alive das abas: ao voltar de cadastro/edição (sub-tela do mesmo módulo)
  // revalida a lista; alternar para outra aba/módulo não recarrega.
  useEffect(() => {
    if (!tabActive) {
      if (activePathname) saiuParaSubTelaRef.current = true
      primeiroAtivo.current = false
      return
    }
    if (primeiroAtivo.current) return
    if (!saiuParaSubTelaRef.current) return
    saiuParaSubTelaRef.current = false
    void recarregar()
  }, [tabActive, activePathname, recarregar])

  const goNovo = () => {
    const params = new URLSearchParams()
    if (isSuperAdmin && selectedSchoolId) params.set('escola', selectedSchoolId)
    const qs = params.toString()
    router.push(`/comunicados/novo${qs ? `?${qs}` : ''}`)
  }

  const handleEditar = (id: string) => {
    if (!podeEditar) {
      toast.error('Sem permissão para editar comunicados')
      return
    }
    const params = new URLSearchParams()
    if (isSuperAdmin && selectedSchoolId) params.set('escola', selectedSchoolId)
    const qs = params.toString()
    router.push(`/comunicados/${id}${qs ? `?${qs}` : ''}`)
  }

  const handleExcluir = async () => {
    if (!deleteId || !effectiveSchoolId) return
    setDeleting(true)
    try {
      await excluirComunicado(deleteId, effectiveSchoolId, pessoaId)
      setComunicados(prev => prev.filter(c => c.id !== deleteId))
      toast.success('Comunicado excluído')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao excluir comunicado')
    } finally {
      setDeleting(false)
      setDeleteId(null)
    }
  }

  const limparFiltros = () => {
    setEtapaId('__all__')
    setTurmaId('__all__')
    setDataEnvio('')
    setDataFinal('')
    void carregarPagina({ anoLetivoId, etapaId: null, turmaId: null, dataEnvio: '', dataFinal: '' })
  }

  const temFiltros = etapaId !== '__all__' || turmaId !== '__all__' || dataEnvio !== '' || dataFinal !== ''
  const totalPages = Math.ceil(comunicados.length / ITEMS_PER_PAGE)
  const paginados = comunicados.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE)

  if (permLoaded && !podeVisualizar) {
    return (
      <PageContainer>
        <PageHeader
          title="Comunicados do Portal"
          description="Avisos da escola exibidos no Portal dos Responsáveis"
          icon={Megaphone}
        />
        <EmptyState
          icon={ShieldAlert}
          title="Sem permissão"
          description="Você não tem permissão para visualizar os comunicados. Fale com o gestor da escola."
        />
      </PageContainer>
    )
  }

  return (
    <PageContainer>
      <PageHeader
        title="Comunicados do Portal"
        description="Avisos da escola exibidos no Portal dos Responsáveis"
        icon={Megaphone}
      />

      <PageSection variant="compact" title="Filtros" className="mb-6">
        <ComunicadoFiltros
          mostrarEscola={isSuperAdmin && allSchools.length > 0}
          escolas={allSchools.map(s => ({ id: s.id, nome: s.nome_escola }))}
          escolaId={selectedSchoolId}
          onEscolaChange={setSelectedSchoolId}
          anos={anos}          anoLetivoId={anoLetivoId}
          onAnoChange={handleAnoChange}
          dataEnvio={dataEnvio}
          dataFinal={dataFinal}
          onDataEnvio={handleDataEnvio}
          onDataFinal={handleDataFinal}
          etapas={etapas}
          etapaId={etapaId}
          onEtapaChange={handleEtapaChange}
          turmas={turmas}
          turmaId={turmaId}
          onTurmaChange={handleTurmaChange}
          temFiltros={temFiltros}
          onLimpar={limparFiltros}
          desabilitado={!effectiveSchoolId}
        />
      </PageSection>

      {loading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map(i => (
            <Skeleton key={i} className="h-52 w-full rounded-lg" />
          ))}
        </div>
      )}

      {!loading && isSuperAdmin && !selectedSchoolId && (
        <PageSection variant="flush" title="Comunicados Registrados">
          <div className="p-6">
            <EmptyState
              icon={School}
              title="Selecione uma escola"
              description="Escolha uma escola para visualizar os comunicados."
            />
          </div>
        </PageSection>
      )}

      {!loading && !(isSuperAdmin && !selectedSchoolId) && effectiveSchoolId && !anoLetivoId && (
        <PageSection variant="flush" title="Comunicados Registrados">
          <div className="p-6">
            <EmptyState
              icon={School}
              title="Nenhum ano letivo ativo"
              description="Não há ano letivo ativo para esta escola."
            />
          </div>
        </PageSection>
      )}

      {!loading && effectiveSchoolId && anoLetivoId && comunicados.length === 0 && (
        <PageSection
          variant="flush"
          title="Comunicados Registrados"
          actions={podeCriar ? (
            <Button onClick={goNovo}>
              <Plus className="h-4 w-4 mr-1.5" />
              Novo Comunicado
            </Button>
          ) : undefined}
        >
          <div className="p-6">
            {temFiltros ? (
              <EmptyState
                icon={SearchX}
                title="Nenhum comunicado com esses filtros"
                description="Tente ajustar os filtros para encontrar comunicados."
                action={
                  <Button variant="outline" onClick={limparFiltros}>
                    Limpar filtros
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={FileText}
                title="Nenhum comunicado registrado"
                description="Registre o primeiro comunicado para exibi-lo no Portal dos Responsáveis"
                action={podeCriar ? (
                  <Button onClick={goNovo}>
                    <Plus className="h-4 w-4 mr-1.5" />
                    Novo Comunicado
                  </Button>
                ) : undefined}
              />
            )}
          </div>
        </PageSection>
      )}

      {!loading && effectiveSchoolId && anoLetivoId && comunicados.length > 0 && (
        <PageSection
          variant="flush"
          title="Comunicados Registrados"
          description={`${comunicados.length} comunicado(s) encontrado(s)`}
          actions={podeCriar ? (
            <Button onClick={goNovo}>
              <Plus className="h-4 w-4 mr-1.5" />
              Novo Comunicado
            </Button>
          ) : undefined}
        >
          <div className="p-4 sm:p-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {paginados.map(c => (
                <ComunicadoMinicard
                  key={c.id}
                  comunicado={c}
                  onEditar={() => handleEditar(c.id)}
                  onExcluir={() => setDeleteId(c.id)}
                  podeEditar={podeEditar}
                  podeExcluir={podeExcluir}
                />
              ))}
            </div>
            {totalPages > 1 && (
              <div className="px-6 py-4 border-t border-border mt-4">
                <Pagination
                  currentPage={currentPage}
                  totalPages={totalPages}
                  totalItems={comunicados.length}
                  itemsPerPage={ITEMS_PER_PAGE}
                  onPageChange={setCurrentPage}
                />
              </div>
            )}
          </div>
        </PageSection>
      )}

      <ConfirmDialog
        open={!!deleteId}
        onOpenChange={(open) => { if (!open) setDeleteId(null) }}
        title="Excluir comunicado"
        description="Deseja excluir este comunicado? Ele deixará de ser exibido no Portal dos Responsáveis. Esta ação não pode ser desfeita."
        confirmLabel="Excluir"
        variant="destructive"
        loading={deleting}
        onConfirm={handleExcluir}
      />
    </PageContainer>
  )
}
