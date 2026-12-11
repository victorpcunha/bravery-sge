'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/components/providers/auth-provider'
import { useTabActive } from '@/lib/tab-params'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PageContainer } from '@/components/layout/page-container'
import { PageHeader } from '@/components/layout/page-header'
import { PageSection } from '@/components/layout/page-section'
import { FilterBar, FilterField } from '@/components/layout/filter-bar'
import { EmptyState } from '@/components/ui/empty-state'
import { StatusBadge } from '@/components/feedback/status-badge'
import { ConfirmDialog } from '@/components/feedback/confirm-dialog'
import { Plus, Pencil, Trash2, ClipboardList } from 'lucide-react'
import { getMetodos, deleteMetodo, type MetodoAvaliacao } from '@/lib/actions/metodos'
import { toast } from 'sonner'

const tipoLabels: Record<string, string> = {
  numerico: 'Numérico',
  parecer: 'Parecer',
  conceito: 'Conceito',
  nivel: 'Nível',
}

export default function MetodosAvaliacaoPage() {
  const { user, schoolId, isSuperAdmin, allSchools, loading: authLoading, pessoaId } = useAuth()
  const router = useRouter()
  const [metodos, setMetodos] = useState<MetodoAvaliacao[]>([])
  const [loading, setLoading] = useState(true)
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null)
  const [selectedSchoolId, setSelectedSchoolId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'ativos' | 'inativos'>('ativos')
  const tabActive = useTabActive()
  const primeiroAtivo = useRef(true)
  const jaCarregouRef = useRef(false)

  useEffect(() => {
    if (!authLoading && !user) router.push('/login')
  }, [user, authLoading, router])

  useEffect(() => {
    if (isSuperAdmin && allSchools.length > 0 && !selectedSchoolId) return
  }, [])

  const effectiveSchoolId = selectedSchoolId || schoolId

  const loadMetodos = useCallback(async () => {
    if (!effectiveSchoolId) return
    if (!jaCarregouRef.current) setLoading(true)
    try {
      const data = await getMetodos(effectiveSchoolId)
      setMetodos(data)
    } catch {
      toast.error('Erro ao carregar métodos')
    } finally {
      jaCarregouRef.current = true
      setLoading(false)
    }
  }, [effectiveSchoolId])

  useEffect(() => { loadMetodos() }, [loadMetodos])

  // Keep-alive das abas: ao voltar do cadastro/edição o painel é reativado
  // sem remontar — refaz a busca para exibir registros criados/alterados.
  useEffect(() => {
    if (!tabActive) {
      primeiroAtivo.current = false
      return
    }
    if (primeiroAtivo.current) return
    loadMetodos()
  }, [tabActive, loadMetodos])

  const handleDelete = async () => {
    if (!deleteTarget) return
    try {
      await deleteMetodo(deleteTarget, pessoaId)
      toast.success('Método excluído')
      setDeleteTarget(null)
      loadMetodos()
    } catch { toast.error('Erro ao excluir método') }
  }

  const escolaQuery = isSuperAdmin && selectedSchoolId ? `?escola=${selectedSchoolId}` : ''
  const goNovo = () => router.push(`/gestao-academica/metodos/novo${escolaQuery}`)
  const goEditar = (id: string) => router.push(`/gestao-academica/metodos/${id}${escolaQuery}`)

  const filtered = metodos
    .filter(m => statusFilter === 'ativos' ? m.ativo : !m.ativo)
    .filter(m => !search || m.nome.toLowerCase().includes(search.toLowerCase()))

  if (authLoading) {
    return <PageContainer><div className="flex items-center justify-center py-16"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" /></div></PageContainer>
  }

  return (
    <>
      <PageContainer>
        <PageHeader
          icon={ClipboardList}
          title="Métodos de Avaliação"
          description="Configure os critérios de avaliação para as matrizes curriculares"
        />

        <PageSection variant="compact" title="Filtros" className="mb-6">
        <FilterBar searchValue={search} onSearchChange={setSearch} searchPlaceholder="Buscar por nome..." searchLabel="Buscar" searchClassName="flex-none w-1/3 min-w-[220px]">
          {isSuperAdmin && allSchools.length > 0 && (
            <FilterField label="Unidade Escolar">
              <Select value={selectedSchoolId ?? ''} onValueChange={(v) => setSelectedSchoolId(v || null)}>
                <SelectTrigger className="w-auto min-w-[200px] h-9 border-border">
                  <SelectValue placeholder="Selecione uma Escola" />
                </SelectTrigger>
                <SelectContent>
                  {allSchools.map((s: any) => <SelectItem key={s.id} value={s.id}>{s.nome_escola}</SelectItem>)}
                </SelectContent>
              </Select>
            </FilterField>
          )}
          <FilterField label="Status">
            <div className="flex gap-1">
              <Button size="sm" variant={statusFilter === 'ativos' ? 'default' : 'outline'} onClick={() => setStatusFilter('ativos')}>Ativos</Button>
              <Button size="sm" variant={statusFilter === 'inativos' ? 'default' : 'outline'} onClick={() => setStatusFilter('inativos')}>Inativos</Button>
            </div>
          </FilterField>
        </FilterBar>
        </PageSection>

        {isSuperAdmin && !selectedSchoolId ? (
          <Card className="shadow-sm"><CardContent className="py-16"><EmptyState icon={ClipboardList} title="Selecione uma Escola" description="Escolha uma escola para gerenciar os métodos." /></CardContent></Card>
        ) : loading ? (
          <Card className="shadow-sm"><CardContent className="p-6 space-y-3">{[1,2,3].map(i => <div key={i} className="h-10 bg-muted rounded-lg animate-pulse" />)}</CardContent></Card>
        ) : filtered.length === 0 ? (
          <Card className="shadow-sm"><CardContent className="py-16"><EmptyState icon={ClipboardList} title={search ? 'Nenhum método encontrado' : 'Nenhum método cadastrado'} description={search ? 'Tente outro nome.' : 'Crie um método de avaliação.'} action={<Button onClick={goNovo}><Plus className="mr-2 h-4 w-4" />Novo Método</Button>} /></CardContent></Card>
        ) : (
          <PageSection variant="flush" title={`${filtered.length} método(s)`} actions={<Button size="sm" onClick={goNovo}><Plus className="mr-2 h-4 w-4" />Novo Método</Button>}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="bg-muted text-[13px] uppercase tracking-wider">Descrição</TableHead>
                  <TableHead className="bg-muted text-[13px] uppercase tracking-wider">Critério Frequência</TableHead>
                  <TableHead className="bg-muted text-[13px] uppercase tracking-wider">Freq. Mínima</TableHead>
                  <TableHead className="bg-muted text-[13px] uppercase tracking-wider">Tipos de Avaliação</TableHead>
                  <TableHead className="bg-muted text-[13px] uppercase tracking-wider">Status</TableHead>
                  <TableHead className="w-[90px] bg-muted text-[13px] uppercase tracking-wider">Ações</TableHead>
                </TableRow>
              </TableHeader>
                <TableBody>
                  {filtered.map(m => (
                    <TableRow key={m.id}>
                      <TableCell><span className="font-medium text-foreground">{m.nome}</span></TableCell>
                      <TableCell className="text-muted-foreground">{m.criterio_frequencia === 'por_dia' ? 'Por Dia Letivo' : 'Por Aula Dada'}</TableCell>
                      <TableCell className="text-muted-foreground">{m.frecuencia_minima}%</TableCell>
                      <TableCell>
                        <div className="flex gap-1 flex-wrap">
                          {Object.entries(m.tipos_avaliacao || {}).map(([key, val]) =>
                            val ? <StatusBadge key={key} status="info">{tipoLabels[key] || key}</StatusBadge> : null
                          )}
                        </div>
                      </TableCell>
                      <TableCell><StatusBadge status={m.ativo ? 'success' : 'muted'}>{m.ativo ? 'Ativo' : 'Inativo'}</StatusBadge></TableCell>
                      <TableCell>
                        <div className="flex items-center gap-0.5">
                          <Button variant="ghost" size="icon-sm" onClick={() => goEditar(m.id)}><Pencil className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon-sm" onClick={() => setDeleteTarget(m.id)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
          </PageSection>
        )}
      </PageContainer>

      <ConfirmDialog open={!!deleteTarget} onOpenChange={(open) => { if (!open) setDeleteTarget(null) }} title="Excluir método de avaliação" description="Tem certeza que deseja excluir este método permanentemente?" confirmLabel="Excluir" variant="destructive" onConfirm={handleDelete} />
    </>
  )
}
