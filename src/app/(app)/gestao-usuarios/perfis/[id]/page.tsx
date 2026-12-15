'use client'

import { Suspense, useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useTabParams, useTabSearchParams } from '@/lib/tab-params'
import { useAuth } from '@/components/providers/auth-provider'
import { ChevronLeft, School, Shield, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { ConfirmDialog } from '@/components/feedback/confirm-dialog'
import { PageContainer } from '@/components/layout/page-container'
import { PageHeader } from '@/components/layout/page-header'
import { PageSection } from '@/components/layout/page-section'
import {
  buscarPerfil,
  criarPerfil,
  editarPerfil,
  excluirPerfil,
  listarPermissoes,
  salvarPermissoes,
  type Perfil,
  type RecursoComPermissao,
} from '@/lib/actions/perfis'
import { PerfilForm } from '@/components/perfis/perfil-form'
import { usePermissoes } from '@/hooks/use-permissoes'
import { toast } from 'sonner'

export default function PerfilCadastroPage() {
  return (
    <Suspense
      fallback={
        <PageContainer>
          <div className="flex items-center justify-center py-16">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
          </div>
        </PageContainer>
      }
    >
      <PerfilCadastroForm />
    </Suspense>
  )
}

function PerfilCadastroForm() {
  const { id } = useTabParams()
  const isNew = id === 'novo'

  const router = useRouter()
  const searchParams = useTabSearchParams()
  const escolaParam = searchParams.get('escola')
  const { user, loading: authLoading, schoolId: authSchoolId, isSuperAdmin, pessoaId: pessoaIdAuth } = useAuth()
  const schoolId = isSuperAdmin ? escolaParam : authSchoolId
  const [perfil, setPerfil] = useState<Perfil | null>(null)
  const [recursos, setRecursos] = useState<RecursoComPermissao[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const { loaded: permLoaded, pode, isSetup, pessoaId: pessoaIdPerm } = usePermissoes(schoolId)
  const pessoaId = pessoaIdPerm || pessoaIdAuth

  useEffect(() => {
    if (!authLoading && !user) router.push('/login')
  }, [user, authLoading, router])



  useEffect(() => {
    if (isSuperAdmin && !escolaParam) return
    loadData()
  }, [schoolId, isSuperAdmin, escolaParam])

  useEffect(() => {
    if (permLoaded && !isSetup) {
      if (isNew && !pode.criar('gestao-usuarios.perfis')) {
        toast.error('Você não tem permissão para criar perfis')
        router.push('/gestao-usuarios/perfis')
      }
      if (!isNew && !pode.editar('gestao-usuarios.perfis')) {
        toast.error('Você não tem permissão para editar perfis')
        router.push('/gestao-usuarios/perfis')
      }
    }
  }, [permLoaded, schoolId, isSetup])

  const loadData = async () => {
    setLoading(true)
    try {
      const recursosData = await listarPermissoes(schoolId, id === 'novo' ? '' : id)

      if (!isNew) {
        const perfilData = await buscarPerfil(id)
        setPerfil(perfilData)
      }

      setRecursos(recursosData)
    } catch (e: any) {
      toast.error('Erro ao carregar dados: ' + (e?.message || 'desconhecido'))
    } finally {
      setLoading(false)
    }
  }

  const handleSave = async (data: {
    nome: string
    descricao: string
    ativo: boolean
    usa_vinculo_turma: boolean
    permissoes: { recurso_id: string; visualizar: boolean; criar: boolean; editar: boolean; excluir: boolean }[]
  }) => {
    setSaving(true)
    try {
      if (isNew) {
        const created = await criarPerfil({
          school_id: schoolId!,
          nome: data.nome,
          descricao: data.descricao,
          ativo: data.ativo,
          usa_vinculo_turma: data.usa_vinculo_turma,
          created_by: pessoaId || undefined,
        })

        await salvarPermissoes(schoolId!, created.id, data.permissoes, pessoaId || undefined)
        toast.success('Perfil criado com sucesso!')
      } else {
        await editarPerfil(id, {
          nome: data.nome,
          descricao: data.descricao,
          ativo: data.ativo,
          usa_vinculo_turma: data.usa_vinculo_turma,
          updated_by: pessoaId || undefined,
        })

        await salvarPermissoes(schoolId!, id, data.permissoes, pessoaId || undefined)
        toast.success('Perfil atualizado com sucesso!')
      }

      router.push('/gestao-usuarios/perfis')
    } catch (e: any) {
      toast.error('Erro: ' + (e?.message || 'desconhecido'))
    } finally {
      setSaving(false)
    }
  }

  if (isSuperAdmin && !escolaParam) {
    return (
      <PageContainer>
        <PageHeader
          title={isNew ? 'Novo Perfil' : 'Editar Perfil'}
          description="Gerencie os perfis de acesso e permissões do sistema"
          icon={Shield}
        />
        <Card className="shadow-sm">
          <EmptyState
            icon={School}
            title="Selecione uma escola"
            description="Volte para a lista de perfis, selecione uma escola e crie ou edite o perfil por lá."
            action={
              <Button variant="outline" onClick={() => router.push('/gestao-usuarios/perfis')}>
                <ChevronLeft className="mr-2 h-4 w-4" /> Voltar
              </Button>
            }
          />
        </Card>
      </PageContainer>
    )
  }

  if (authLoading || loading || !permLoaded) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4" />
          <p className="text-muted-foreground">Carregando...</p>
        </div>
      </div>
    )
  }

  const podeExcluir = !isNew && !isSetup && pode.excluir('gestao-usuarios.perfis')

  const handleDelete = async () => {
    setDeleting(true)
    try {
      await excluirPerfil(id, pessoaId || undefined)
      toast.success('Perfil excluído')
      router.push('/gestao-usuarios/perfis')
    } catch (e: any) {
      toast.error('Erro ao excluir perfil: ' + (e?.message || 'desconhecido'))
    } finally {
      setDeleting(false)
    }
  }

  return (
      <PageContainer className="max-w-5xl">
        <PageHeader
          title={isNew ? 'Novo Perfil' : 'Editar Perfil'}
          description={isNew ? 'Crie um novo perfil de acesso' : `Editando: ${perfil?.nome || ''}`}
          icon={Shield}
          actions={
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => router.push('/gestao-usuarios/perfis')}>
                <ChevronLeft className="mr-2 h-4 w-4" /> Voltar
              </Button>
              {podeExcluir && (
                <Button variant="destructive" size="sm" onClick={() => setDeleteOpen(true)}>
                  <Trash2 className="mr-2 h-4 w-4" /> Excluir
                </Button>
              )}
            </div>
          }
        />

        <PageSection
          title={isNew ? 'Configurar novo perfil' : 'Editar configurações do perfil'}
          variant="default"
        >
          <PerfilForm
            perfil={perfil}
            recursos={recursos}
            onSave={handleSave}
            onCancel={() => router.push('/gestao-usuarios/perfis')}
            saving={saving}
          />
        </PageSection>

        <ConfirmDialog
          open={deleteOpen}
          onOpenChange={(open) => { if (!open) setDeleteOpen(false) }}
          title="Excluir perfil"
          description={`Tem certeza que deseja excluir "${perfil?.nome || ''}"? Esta ação não pode ser desfeita.`}
          confirmLabel="Excluir"
          variant="destructive"
          onConfirm={handleDelete}
          loading={deleting}
        />
      </PageContainer>
  )
}
