'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { useAuth } from '@/components/providers/auth-provider'
import { usePermissoes } from '@/hooks/use-permissoes'
import { PlanoDialog } from '@/components/faturamento/plano-dialog'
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
import { AlertCircle, Plus, DoorOpen, GraduationCap, Pencil, RefreshCcw, Trash2, Wallet } from 'lucide-react'
import { getMatriculasPagina, deleteMatricula } from '@/lib/actions/matriculas'
import { labelSituacaoMatricula, variantSituacaoMatricula, SITUACOES_MATRICULA } from '@/lib/situacoes-matricula'
import { toast } from 'sonner'

function formatDate(d: string) {
  if (!d) return ''
  const [y, m, day] = d.split('T')[0].split('-')
  if (!y || !m || !day) return d
  return `${day}/${m}/${y}`
}

function mapSituacao(status: string) {
  return variantSituacaoMatricula(status)
}

const SITUACOES = Object.values(SITUACOES_MATRICULA)

export default function AlunosMatriculadosPage() {
  const { user, schoolId, isSuperAdmin, allSchools, loading: authLoading, pessoaId } = useAuth()
  const { pode } = usePermissoes(schoolId)
  const podeVerFinanceiro = pode.visualizar('faturamento.cobrancas')
  const [planoTarget, setPlanoTarget] = useState<{ id: string; nome: string } | null>(null)
  const router = useRouter()
  const [matriculasCarregadas, setMatriculasCarregadas] = useState<Awaited<ReturnType<typeof getMatriculasPagina>>['matriculas']>([])
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const chaveRef = useRef('')
  const seqRef = useRef(0)
  const [selectedSchoolId, setSelectedSchoolId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [situacaoFilter, setSituacaoFilter] = useState('__all__')
  const [anoLetivoFiltro, setAnoLetivoFiltro] = useState('')
  const [anosLetivos, setAnosLetivos] = useState<any[]>([])
  const [turmaFiltro, setTurmaFiltro] = useState('__all__')
  const [turmas, setTurmas] = useState<any[]>([])
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null)

  useEffect(() => { if (!authLoading && !user) router.push('/login') }, [user, authLoading, router])

  const effectiveSchoolId = selectedSchoolId || schoolId

  const cadastroHref = (id?: string) => {
    const params = new URLSearchParams()
    if (id) params.set('id', id)
    if (isSuperAdmin && effectiveSchoolId) params.set('escola', effectiveSchoolId)
    const qs = params.toString()
    return `/gestao-academica/matriculas/cadastro${qs ? `?${qs}` : ''}`
  }

  const carregarPagina = useCallback(async (opcoes?: { anoLetivoId?: string | null; turmaId?: string | null }) => {
    if (!effectiveSchoolId) return
    const chave = `${effectiveSchoolId}|${opcoes?.anoLetivoId ?? ''}|${opcoes?.turmaId ?? ''}`
    if (chaveRef.current === chave) return
    chaveRef.current = chave
    const seq = ++seqRef.current
    setRefreshing(true)
    setErro(null)
    try {
      const resultado = await getMatriculasPagina(effectiveSchoolId, pessoaId, {
        anoLetivoId: opcoes?.anoLetivoId ?? null,
        turmaId: opcoes?.turmaId ?? null,
      })
      if (seq !== seqRef.current) return
      chaveRef.current = `${effectiveSchoolId}|${resultado.anoId}|${resultado.turmaId}`
      setAnosLetivos(resultado.anos)
      setAnoLetivoFiltro(resultado.anoId)
      setTurmas(resultado.turmas)
      setTurmaFiltro(resultado.turmaId)
      setMatriculasCarregadas(resultado.matriculas)
      setHasLoadedOnce(true)
    } catch (e) {
      if (seq !== seqRef.current) return
      chaveRef.current = ''
      setErro(e instanceof Error ? e.message : 'Erro ao carregar matrículas')
      setHasLoadedOnce(true)
    } finally {
      if (seq === seqRef.current) setRefreshing(false)
    }
  }, [effectiveSchoolId, pessoaId])

  useEffect(() => {
    if (isSuperAdmin && allSchools.length > 0 && !selectedSchoolId) return
    if (!effectiveSchoolId) return
    void carregarPagina({
      anoLetivoId: anoLetivoFiltro || null,
      turmaId: turmaFiltro !== '__all__' ? turmaFiltro : null,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- filtros iniciais/URL resolvidos pela carga agregada; selects usam handlers
  }, [effectiveSchoolId, isSuperAdmin, allSchools.length, selectedSchoolId, carregarPagina])

  const handleAnoChange = (novoAno: string) => {
    setAnoLetivoFiltro(novoAno)
    setTurmaFiltro('__all__')
    void carregarPagina({ anoLetivoId: novoAno, turmaId: null })
  }

  const handleTurmaChange = (novaTurma: string) => {
    setTurmaFiltro(novaTurma)
    void carregarPagina({
      anoLetivoId: anoLetivoFiltro || null,
      turmaId: novaTurma === '__all__' ? null : novaTurma,
    })
  }

  const recarregar = useCallback(async () => {
    chaveRef.current = ''
    await carregarPagina({
      anoLetivoId: anoLetivoFiltro || null,
      turmaId: turmaFiltro !== '__all__' ? turmaFiltro : null,
    })
  }, [carregarPagina, anoLetivoFiltro, turmaFiltro])

  const handleDelete = async () => {
    if (!deleteTarget) return
    try {
      await deleteMatricula(deleteTarget, pessoaId || '')
      toast.success('Vínculo excluído')
      setDeleteTarget(null)
      void recarregar()
    } catch (e: any) { toast.error(e.message || 'Erro ao excluir vínculo') }
  }

  const filtered = matriculasCarregadas.filter(m => {
    const nome = m.aluno?.nome_completo || m.pessoa?.nome_completo || ''
    if (search && !nome.toLowerCase().includes(search.toLowerCase())) return false
    if (situacaoFilter !== '__all__' && labelSituacaoMatricula(m.situacao || 'Ativo') !== situacaoFilter) return false
    return true
  })

  if (authLoading) {
    return <PageContainer><div className="flex items-center justify-center py-16"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" /></div></PageContainer>
  }

  return (
    <PageContainer>
      <PageHeader
        icon={GraduationCap}
        title="Alunos Matriculados"
        description="Gerencie as matrículas dos alunos nas turmas"
      />

      <PageSection variant="compact" title="Filtros" className="mb-6">
        <FilterBar searchValue={search} onSearchChange={setSearch} searchPlaceholder="Buscar por nome do aluno..." searchLabel="Buscar" searchClassName="flex-none w-64">
          {isSuperAdmin && allSchools.length > 0 && (
            <FilterField label="Unidade Escolar">
              <Select value={selectedSchoolId ?? ''} onValueChange={(v) => { setSelectedSchoolId(v || null); setAnoLetivoFiltro(''); setTurmaFiltro('__all__') }}>
                <SelectTrigger className="w-auto min-w-[200px] h-9 border-border">
                  <SelectValue placeholder="Selecione uma Escola" />
                </SelectTrigger>
                <SelectContent>
                  {allSchools.map((s: any) => <SelectItem key={s.id} value={s.id}>{s.nome_escola}</SelectItem>)}
                </SelectContent>
              </Select>
            </FilterField>
          )}
          {anosLetivos.length > 0 && (
            <FilterField label="Ano Letivo">
              <Select value={anoLetivoFiltro} onValueChange={handleAnoChange}>
                <SelectTrigger className="w-auto min-w-[140px] h-9 border-border">
                  <SelectValue placeholder="Selecione" />
                </SelectTrigger>
                <SelectContent>
                  {anosLetivos.map((a: any) => <SelectItem key={a.id} value={a.id}>{a.descricao}</SelectItem>)}
                </SelectContent>
              </Select>
            </FilterField>
          )}
          <FilterField label="Turma">
            <Select value={turmaFiltro} onValueChange={handleTurmaChange}>
              <SelectTrigger className="w-auto min-w-[180px] h-9 border-border">
                <SelectValue placeholder="Todas" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">Todas</SelectItem>
                {turmas.map((t: any) => <SelectItem key={t.id} value={t.id}>{t.nome}</SelectItem>)}
              </SelectContent>
            </Select>
          </FilterField>
          <FilterField label="Situação">
            <Select value={situacaoFilter} onValueChange={setSituacaoFilter}>
              <SelectTrigger className="w-auto min-w-[140px] h-9 border-border">
                <SelectValue placeholder="Todas" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">Todas</SelectItem>
                {SITUACOES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
          </FilterField>
        </FilterBar>
      </PageSection>

      {isSuperAdmin && !selectedSchoolId ? (
        <Card className="shadow-sm"><CardContent className="py-16"><EmptyState icon={DoorOpen} title="Selecione uma Escola" description="Escolha uma escola para ver as matrículas." /></CardContent></Card>
      ) : !hasLoadedOnce ? (
        <Card className="shadow-sm"><CardContent className="p-6 space-y-3">{[1,2,3].map(i => <div key={i} className="h-10 bg-muted rounded-lg animate-pulse" />)}</CardContent></Card>
      ) : erro && filtered.length === 0 ? (
        <Card className="shadow-sm"><CardContent className="py-16"><EmptyState icon={AlertCircle} title="Não foi possível carregar as matrículas" description={erro} action={<Button onClick={() => void recarregar()}><RefreshCcw className="mr-2 h-4 w-4" />Tentar novamente</Button>} /></CardContent></Card>
      ) : filtered.length === 0 ? (
        <Card className="shadow-sm"><CardContent className="py-16"><EmptyState icon={DoorOpen} title={search ? 'Nenhum aluno encontrado' : 'Nenhuma matrícula'} description={search ? 'Tente outro nome.' : 'Cadastre a primeira matrícula.'} action={<Link href={cadastroHref()}><Button><Plus className="mr-2 h-4 w-4" />Nova Matrícula</Button></Link>} /></CardContent></Card>
      ) : (
        <PageSection variant="flush" title={`${filtered.length} aluno(s) matriculado(s)`} actions={
          <Link href={cadastroHref()}><Button size="sm"><Plus className="mr-2 h-4 w-4" />Nova Matrícula</Button></Link>
        }>
          {/* Mobile: lista de cards */}
          <ul className="block md:hidden space-y-3 p-4">
            {filtered.map(m => {
              const status = labelSituacaoMatricula(m.situacao || 'Ativo')
              return (
                <li key={m.id} className="rounded-lg border border-border bg-card p-4 shadow-xs">
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-semibold text-foreground truncate">
                        {m.codigo_matricula != null ? (
                          <span className="text-[13px] font-medium text-muted-foreground tabular-nums mr-1.5">#{m.codigo_matricula}</span>
                        ) : null}
                        {m.aluno?.nome_completo || m.pessoa?.nome_completo}
                      </p>
                    </div>
                    <StatusBadge status={mapSituacao(status)} className="shrink-0">{status}</StatusBadge>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-muted-foreground tabular-nums mb-3">
                    <span>{m.turma?.nome || '—'}</span>
                    <span>{m.etapa?.etapa_nome || 'Não Aplicável'}</span>
                    <span>{formatDate(m.data_matricula)}</span>
                  </div>
                    <div className="flex gap-2 pt-3 border-t border-border">
                      <Button variant="outline" size="sm" asChild className="flex-1 min-h-[44px]">
                        <Link href={cadastroHref(m.id)}>
                          <Pencil className="mr-1.5 h-4 w-4" />
                          Editar
                        </Link>
                      </Button>
                      {podeVerFinanceiro && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setPlanoTarget({ id: m.id, nome: m.aluno?.nome_completo || m.pessoa?.nome_completo || 'Aluno' })}
                          className="flex-1 min-h-[44px]"
                        >
                          <Wallet className="mr-1.5 h-4 w-4" />
                          Financeiro
                        </Button>
                      )}
                      <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setDeleteTarget(m.id)}
                      className="flex-1 min-h-[44px] text-destructive hover:text-destructive"
                    >
                      <Trash2 className="mr-1.5 h-4 w-4" />
                      Excluir
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>

          {/* Desktop: tabela */}
          <div className="hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="bg-muted text-foreground w-[80px]">ID</TableHead>
                <TableHead className="bg-muted text-foreground">Aluno</TableHead>
                <TableHead className="bg-muted text-foreground">Turma</TableHead>
                <TableHead className="bg-muted text-foreground">Etapa</TableHead>
                <TableHead className="bg-muted text-foreground">Data Matrícula</TableHead>
                <TableHead className="bg-muted text-foreground">Situação</TableHead>
                <TableHead className="bg-muted text-foreground w-[120px]">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map(m => {
                const status = labelSituacaoMatricula(m.situacao || 'Ativo')
                return (
                  <TableRow key={m.id}>
                    <TableCell className="font-mono tabular-nums text-muted-foreground">{m.codigo_matricula ?? '—'}</TableCell>
                    <TableCell>
                      <span className="font-medium text-foreground">{m.aluno?.nome_completo || m.pessoa?.nome_completo}</span>
                      {m.aluno?.cpf && <span className="text-[11px] text-muted-foreground block">CPF: {m.aluno.cpf}</span>}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{m.turma?.nome || '—'}</TableCell>
                    <TableCell className="text-muted-foreground">{m.etapa?.etapa_nome || 'Não Aplicável'}</TableCell>
                    <TableCell className="text-muted-foreground">{formatDate(m.data_matricula)}</TableCell>
                    <TableCell><StatusBadge status={mapSituacao(status)}>{status}</StatusBadge></TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon-sm" asChild>
                        <Link href={cadastroHref(m.id)}><Pencil className="h-4 w-4" /></Link>
                      </Button>
                      {podeVerFinanceiro && (
                        <Button variant="ghost" size="icon-sm" onClick={() => setPlanoTarget({ id: m.id, nome: m.aluno?.nome_completo || m.pessoa?.nome_completo || 'Aluno' })} aria-label="Situação financeira">
                          <Wallet className="h-4 w-4" />
                        </Button>
                      )}
                      <Button variant="ghost" size="icon-sm" onClick={() => setDeleteTarget(m.id)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          </div>
        </PageSection>
      )}
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null) }}
        title="Excluir vínculo acadêmico"
        description="Tem certeza que deseja excluir este vínculo permanentemente? A movimentação vinculada também será excluída."
        confirmLabel="Excluir"
        variant="destructive"
        onConfirm={handleDelete}
      />
      {planoTarget && effectiveSchoolId && (
        <PlanoDialog
          open={!!planoTarget}
          onOpenChange={(open) => { if (!open) setPlanoTarget(null) }}
          schoolId={effectiveSchoolId}
          matriculaId={planoTarget.id}
          alunoNome={planoTarget.nome}
          pessoaId={pessoaId || null}
          onDone={() => void recarregar()}
        />
      )}
    </PageContainer>
  )
}
