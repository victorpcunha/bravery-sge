'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useTabSearchParams } from '@/lib/tab-params'
import { useAuth } from '@/components/providers/auth-provider'
import { usePermissoes } from '@/hooks/use-permissoes'
import { useListagem } from '@/hooks/use-listagem'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PageContainer } from '@/components/layout/page-container'
import { PageHeader } from '@/components/layout/page-header'
import { PageSection } from '@/components/layout/page-section'
import { FilterBar, FilterField } from '@/components/layout/filter-bar'
import { EmptyState } from '@/components/ui/empty-state'
import { ConfirmDialog } from '@/components/feedback/confirm-dialog'
import { StatusBadge } from '@/components/feedback/status-badge'
import { Plus, Pencil, Trash2, GraduationCap, AlertCircle, RefreshCcw, Loader2 } from 'lucide-react'
import { getEtapasEnsino } from '@/lib/actions/etapas-ensino'
import {
  getTurmas, deleteTurma, toggleTurmaAtiva,
  getAnoLetivoAtivo, getAnosLetivosAdmin,
} from '@/lib/actions/turmas'
import { TurmaForm } from './TurmaForm'
import { toast } from 'sonner'

const TIPOS_TURMA_FILTRO = [
  { value: '', label: 'Todos' },
  { value: 'Atendimento Educacional Especializado (AEE)', label: 'AEE' },
  { value: 'Curricular', label: 'Curricular' },
  { value: 'Atividade Complementar', label: 'Atividade Complementar' },
]

export default function TurmasPage() {
  const { user, loading: authLoading, schoolId, isSuperAdmin, allSchools } = useAuth()
  const router = useRouter()
  const searchParams = useTabSearchParams()
  const editFromUrlParam = searchParams.get('edit')
  const { pessoaId } = usePermissoes(schoolId)
  const [anoLetivo, setAnoLetivo] = useState<{ id: string; descricao: string } | null>(null)
  const [anosLetivos, setAnosLetivos] = useState<any[]>([])
  const [anosResolvidos, setAnosResolvidos] = useState(false)
  const [search, setSearch] = useState('')
  const [etapas, setEtapas] = useState<any[]>([])

  const [selectedSchoolId, setSelectedSchoolId] = useState<string | null>(null)
  const [anoLetivoFiltro, setAnoLetivoFiltro] = useState<string>('')
  const [tipoTurmaFiltro, setTipoTurmaFiltro] = useState<string>('')

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [deleteId, setDeleteId] = useState<string | null>(null)

  const effectiveSchoolId = selectedSchoolId || schoolId

  useEffect(() => {
    if (!authLoading && !user) router.push('/login')
  }, [user, authLoading, router])

  useEffect(() => {
    if (isSuperAdmin && allSchools.length > 0 && !selectedSchoolId) {
      setSelectedSchoolId(allSchools[0].id)
      return
    }
    const escola = selectedSchoolId || schoolId
    if (!escola) return
    let cancelado = false
    setAnosResolvidos(false)
    Promise.all([
      getAnoLetivoAtivo(escola),
      getAnosLetivosAdmin(escola),
    ]).then(async ([ano, anos]) => {
      if (cancelado) return
      if (ano) setAnoLetivo(ano)
      setAnosLetivos(anos || [])
      const etapasResult = await getEtapasEnsino(escola, ano?.id)
      if (cancelado) return
      setEtapas(etapasResult || [])
      setAnosResolvidos(true)
    }).catch(() => {
      if (!cancelado) setAnosResolvidos(true)
    })
    return () => {
      cancelado = true
    }
  }, [schoolId, selectedSchoolId, isSuperAdmin, allSchools])

  const anoEfetivo = anoLetivoFiltro || anoLetivo?.id || ''
  const {
    dados: turmas,
    hasLoadedOnce,
    refreshing,
    erro,
    recarregar,
  } = useListagem<any>({
    habilitado: Boolean(effectiveSchoolId && anosResolvidos),
    chave: `${effectiveSchoolId ?? ''}|${anoEfetivo || 'todos'}|${tipoTurmaFiltro}|${search}`,
    buscar: () =>
      getTurmas(
        effectiveSchoolId,
        search || undefined,
        undefined,
        anoEfetivo || undefined,
        tipoTurmaFiltro || undefined
      ),
  })

  const handleOpenNew = () => {
    setEditId(null)
    setDialogOpen(true)
  }

  const handleOpenEdit = (id: string) => {
    setEditId(id)
    setDialogOpen(true)
  }

  useEffect(() => {
    if (editFromUrlParam) {
      setEditId(editFromUrlParam)
      setDialogOpen(true)
    }
  }, [editFromUrlParam])

  const handleSaved = () => {
    setDialogOpen(false)
    setEditId(null)
    void recarregar()
  }

  const handleDelete = async () => {
    if (!deleteId) return
    try {
      await deleteTurma(deleteId, pessoaId)
      toast.success('Turma excluída')
      setDeleteId(null)
      void recarregar()
    } catch (e: any) { toast.error(e?.message || 'Erro ao excluir') }
  }

  const handleToggleAtiva = async (id: string, ativo: boolean) => {
    try {
      await toggleTurmaAtiva(id, ativo, pessoaId)
      toast.success(ativo ? 'Turma ativada' : 'Turma inativada')
      void recarregar()
    } catch (e: any) { toast.error(e?.message || 'Erro ao alterar status') }
  }

  if (authLoading) {
    return (
      <PageContainer>
        <div className="flex items-center justify-center py-16">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4" />
            <p className="text-muted-foreground">Carregando...</p>
          </div>
        </div>
      </PageContainer>
    )
  }

  return (
    <>
      <PageContainer>
        <PageHeader
          icon={GraduationCap}
          title="Turmas"
          description="Cadastro de turmas conforme Registro 20 do Censo Escolar"
        />

        <PageSection variant="compact" title="Filtros" className="mb-6">
          <FilterBar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Buscar turma por nome..."
            searchLabel="Buscar"
            searchDebounceMs={300}
          >
            {isSuperAdmin && allSchools.length > 0 && (
              <FilterField label="Unidade Escolar">
                <Select
                  value={selectedSchoolId ?? '__all__'}
                  onValueChange={(v) => setSelectedSchoolId(v === '__all__' ? null : v)}
                >
                  <SelectTrigger className="w-auto min-w-[180px] h-9">
                    <SelectValue placeholder="Todas as escolas" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">Todas as escolas</SelectItem>
                    {allSchools.map(s => (
                      <SelectItem key={s.id} value={s.id}>{s.nome_escola}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FilterField>
            )}
            {anosLetivos.length > 0 && (
              <FilterField label="Ano Letivo">
                <Select
                  value={anoLetivoFiltro}
                  onValueChange={setAnoLetivoFiltro}
                >
                  <SelectTrigger className="w-auto min-w-[140px] h-9">
                    <SelectValue placeholder="Ano letivo" />
                  </SelectTrigger>
                  <SelectContent>
                    {anosLetivos.map((a: any) => (
                      <SelectItem key={a.id} value={a.id}>{a.descricao}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FilterField>
            )}
            <FilterField label="Tipo">
              <div className="flex gap-2 flex-wrap">
                {TIPOS_TURMA_FILTRO.map(t => (
                  <Button
                    key={t.value}
                    variant={tipoTurmaFiltro === t.value ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setTipoTurmaFiltro(t.value)}
                  >
                    {t.label}
                  </Button>
                ))}
              </div>
            </FilterField>
          </FilterBar>
        </PageSection>

        {!hasLoadedOnce ? (
          <Card className="shadow-sm">
            <div className="p-6 space-y-3">
              {[1, 2, 3].map(i => (
                <div key={i} className="h-10 bg-muted rounded-lg animate-pulse" />
              ))}
            </div>
          </Card>
        ) : erro && turmas.length === 0 ? (
          <Card className="shadow-sm">
            <EmptyState
              icon={AlertCircle}
              title="Não foi possível carregar as turmas"
              description={erro}
              action={
                <Button onClick={() => void recarregar()}>
                  <RefreshCcw className="mr-2 h-4 w-4" /> Tentar novamente
                </Button>
              }
            />
          </Card>
        ) : turmas.length === 0 ? (
          <Card className="shadow-sm">
            <EmptyState
              icon={GraduationCap}
              title={search ? 'Nenhuma turma encontrada para a busca' : 'Nenhuma turma cadastrada'}
              description={
                search
                  ? 'Ajuste o termo ou limpe a busca para ver todas as turmas.'
                  : 'Clique em "Nova Turma" para cadastrar.'
              }
              action={
                <Button onClick={handleOpenNew}>
                  <Plus className="mr-2 h-4 w-4" /> Nova Turma
                </Button>
              }
            />
          </Card>
        ) : (
          <PageSection variant="flush" title={`${turmas.length} turma(s)`} actions={
            <div className="flex items-center gap-2">
              {refreshing && (
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-label="Atualizando" />
              )}
              <Button onClick={handleOpenNew} size="sm">
                <Plus className="mr-2 h-4 w-4" /> Nova Turma
              </Button>
            </div>
          }>
            <Table>
              <TableHeader className="bg-muted">
                <TableRow className="hover:bg-muted">
                  <TableHead className="bg-muted text-foreground">Nome</TableHead>
                  <TableHead className="bg-muted text-foreground">Etapa</TableHead>
                  <TableHead className="bg-muted text-foreground">Turno</TableHead>
                  <TableHead className="bg-muted text-foreground">Status</TableHead>
                  <TableHead className="w-[90px] bg-muted text-foreground">Ações</TableHead>
                </TableRow>
              </TableHeader>
                <TableBody>
                  {turmas.map(t => (
                    <TableRow key={t.id}>
                      <TableCell>
                        <span className="font-medium text-foreground">{t.nome}</span>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {t.academico_etapas_ensino?.etapa_nome || '—'}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {t.turnos?.map((tn: any) => tn.turno).join(', ') || '—'}
                      </TableCell>
                      <TableCell>
                        {t.fechada ? (
                          <StatusBadge status="warning">Fechada</StatusBadge>
                        ) : (
                          <StatusBadge status={t.ativo ? 'success' : 'muted'}>
                            {t.ativo ? 'Ativa' : 'Inativa'}
                          </StatusBadge>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-0.5">
                          <Button variant="ghost" size="icon-sm" onClick={() => handleOpenEdit(t.id)} disabled={t.fechada} title={t.fechada ? 'Turma fechada — edição bloqueada' : 'Editar'}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon-sm" onClick={() => setDeleteId(t.id)} disabled={t.fechada} title={t.fechada ? 'Turma fechada — exclusão bloqueada' : 'Excluir'}>
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
          </PageSection>
        )}
      </PageContainer>

      <Dialog open={dialogOpen} onOpenChange={(open) => { if (!open) { setDialogOpen(false); setEditId(null) }}}>
        <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col p-0 gap-0">
          <DialogHeader className="px-6 pt-6 pb-0 shrink-0">
            <DialogTitle className="font-display text-[20px] font-semibold">{editId ? 'Editar Turma' : 'Nova Turma'}</DialogTitle>
            <DialogDescription>
              {editId ? 'Edite os dados da turma.' : 'Preencha os dados da turma (Registro 20 INEP).'}
            </DialogDescription>
          </DialogHeader>
          <TurmaForm
            schoolId={isSuperAdmin ? selectedSchoolId : schoolId}
            anoLetivo={anoLetivo}
            etapas={etapas}
            editId={editId}
            pessoaId={pessoaId}
            onSaved={handleSaved}
            onCancel={() => { setDialogOpen(false); setEditId(null) }}
          />
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteId}
        onOpenChange={(open) => !open && setDeleteId(null)}
        title="Excluir turma"
        description="Excluir esta turma permanentemente? Esta ação não pode ser desfeita."
        confirmLabel="Excluir"
        variant="destructive"
        onConfirm={handleDelete}
      />
    </>
  )
}