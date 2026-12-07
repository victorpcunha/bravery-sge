'use client'

import { Suspense, useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useTabSearchParams } from '@/lib/tab-params'
import { useAuth } from '@/components/providers/auth-provider'
import { usePermissoes } from '@/hooks/use-permissoes'
import { criarPlanoEnsino, getTurmaEtapaEnsino } from '@/lib/actions/plano-ensino'
import { getDisciplinasDiario } from '@/lib/actions/diario-classe'
import { getAnosLetivosAtivos } from '@/lib/actions/quadro-aulas'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card } from '@/components/ui/card'
import { PageContainer } from '@/components/layout/page-container'
import { PageHeader } from '@/components/layout/page-header'
import { FormCard } from '@/components/layout/form-card'
import { EmptyState } from '@/components/ui/empty-state'
import { ClickablePill } from '@/components/ui/clickable-pill'
import { ArrowLeft, GraduationCap, BookOpen, Loader2, School } from 'lucide-react'
import { toast } from 'sonner'

type AnoLetivoOpcao = {
  id: string
  ano?: number | string | null
  descricao?: string | null
}

type DisciplinaTurma = Awaited<ReturnType<typeof getDisciplinasDiario>>[number]

export default function CriarPlanoEnsinoPage() {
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
      <CriarPlanoForm />
    </Suspense>
  )
}

function CriarPlanoForm() {
  const router = useRouter()
  const searchParams = useTabSearchParams()
  const escolaParam = searchParams.get('escola')
  const turmaId = searchParams.get('turma') || ''
  const anoParam = searchParams.get('ano') || ''
  const { schoolId: authSchoolId, isSuperAdmin } = useAuth()
  const schoolId = isSuperAdmin ? escolaParam : authSchoolId

  const [anoDescricao, setAnoDescricao] = useState('')
  const [turmaInfo, setTurmaInfo] = useState<{ etapa_id: string; nome: string } | null>(null)
  const [disciplinas, setDisciplinas] = useState<DisciplinaTurma[]>([])
  const [saving, setSaving] = useState(false)

  const [selectedDiscs, setSelectedDiscs] = useState<string[]>([])
  const [isInterdisciplinar, setIsInterdisciplinar] = useState(false)

  const { pessoaId } = usePermissoes(schoolId || '')

  useEffect(() => {
    if (!schoolId || !anoParam) return
    let ativo = true
    getAnosLetivosAtivos(schoolId)
      .then((list: AnoLetivoOpcao[]) => {
        if (!ativo) return
        const encontrado = list.find(a => a.id === anoParam)
        setAnoDescricao(encontrado?.descricao || (encontrado?.ano != null ? String(encontrado.ano) : ''))
      })
      .catch(() => {})
    return () => { ativo = false }
  }, [schoolId, anoParam])

  useEffect(() => {
    if (!turmaId) return
    let ativo = true
    getTurmaEtapaEnsino(turmaId)
      .then(info => { if (ativo) setTurmaInfo(info) })
      .catch(() => {})
    return () => { ativo = false }
  }, [turmaId])

  useEffect(() => {
    if (!turmaId) return
    let ativo = true
    getDisciplinasDiario(turmaId, pessoaId)
      .then(list => { if (ativo) setDisciplinas(list) })
      .catch(() => {})
    return () => { ativo = false }
  }, [turmaId, pessoaId])

  const toggleDisc = (matrizId: string) => {
    setSelectedDiscs(prev =>
      prev.includes(matrizId)
        ? prev.filter(id => id !== matrizId)
        : isInterdisciplinar
          ? [...prev, matrizId]
          : [matrizId]
    )
  }

  const toggleInterdisciplinar = () => {
    const next = !isInterdisciplinar
    setIsInterdisciplinar(next)
    if (!next && selectedDiscs.length > 1) setSelectedDiscs([selectedDiscs[0]])
  }

  const handleSave = async () => {
    if (!schoolId || !turmaId || !anoParam) {
      toast.error('Contexto da turma não encontrado')
      return
    }
    if (selectedDiscs.length === 0) {
      toast.error('Selecione ao menos uma disciplina')
      return
    }
    setSaving(true)
    try {
      const etapaId = turmaInfo?.etapa_id || (await getTurmaEtapaEnsino(turmaId)).etapa_id
      if (!etapaId) {
        toast.error('Etapa de ensino não encontrada para esta turma')
        return
      }

      const plano = await criarPlanoEnsino({
        school_id: schoolId,
        turma_id: turmaId,
        ano_letivo_id: anoParam,
        etapa_id: etapaId,
        disciplinas: selectedDiscs,
        is_interdisciplinar: isInterdisciplinar,
      }, pessoaId)

      toast.success('Plano de Ensino criado')
      router.push(`/gestao-pedagogica/plano-ensino/${plano.id}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao criar plano')
    } finally {
      setSaving(false)
    }
  }

  const voltarDestino = (() => {
    if (turmaId) {
      const params = new URLSearchParams()
      if (isSuperAdmin && escolaParam) params.set('escola', escolaParam)
      if (anoParam) params.set('ano', anoParam)
      const qs = params.toString()
      return `/gestao-pedagogica/plano-ensino/turma/${turmaId}${qs ? `?${qs}` : ''}`
    }
    return '/gestao-pedagogica/plano-ensino'
  })()

  const bloqueio = !schoolId
    ? {
        icon: School,
        title: 'Selecione uma escola',
        description: 'Volte para a lista de planos de ensino, selecione uma escola e acesse a turma novamente.',
      }
    : (!turmaId || !anoParam)
      ? {
          icon: GraduationCap,
          title: 'Selecione uma turma',
          description: 'O novo plano de ensino é criado a partir de uma turma. Volte para a lista e escolha a turma desejada.',
        }
      : null

  if (bloqueio) {
    const Icone = bloqueio.icon
    return (
      <PageContainer>
        <PageHeader
          title="Novo Plano de Ensino"
          description="Escolha a turma antes de criar o plano"
          icon={BookOpen}
        />
        <Card className="shadow-sm">
          <EmptyState
            icon={Icone}
            title={bloqueio.title}
            description={bloqueio.description}
            action={
              <Button onClick={() => router.push('/gestao-pedagogica/plano-ensino')}>
                <ArrowLeft className="h-4 w-4 mr-1.5" />
                Voltar
              </Button>
            }
          />
        </Card>
      </PageContainer>
    )
  }

  return (
    <PageContainer>
      <PageHeader
        title="Novo Plano de Ensino"
        description="Disciplinas do plano de ensino da turma escolhida"
        icon={BookOpen}
        actions={
          <Button variant="outline" size="sm" onClick={() => router.push(voltarDestino)}>
            <ArrowLeft className="h-4 w-4 mr-1.5" />
            Voltar
          </Button>
        }
      />

      <div className="space-y-6">
        <FormCard title="Identificação" description="Turma definida na etapa anterior">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="ano-letivo" className="text-[14px] font-medium">Ano Letivo</Label>
              <Input
                id="ano-letivo"
                value={anoDescricao || '—'}
                disabled
                aria-label="Ano letivo (fixo)"
                className="mt-1 h-10"
              />
            </div>

            <div>
              <Label htmlFor="turma" className="text-[14px] font-medium">Turma</Label>
              <Input
                id="turma"
                value={turmaInfo?.nome || '—'}
                disabled
                aria-label="Turma (fixa)"
                className="mt-1 h-10"
              />
            </div>
          </div>
          <p className="text-[13px] text-muted-foreground">
            A turma foi escolhida na tela anterior e não pode ser alterada neste cadastro.
          </p>
        </FormCard>

        <FormCard
          title="Disciplinas"
          description={isInterdisciplinar ? 'Plano interdisciplinar — selecione múltiplas disciplinas' : 'Selecione a disciplina do plano'}
        >
          {disciplinas.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <ClickablePill
                label="Plano interdisciplinar"
                active={isInterdisciplinar}
                onClick={toggleInterdisciplinar}
              />
            </div>
          )}
          {disciplinas.length === 0 ? (
            <p className="text-[15px] text-muted-foreground">Nenhuma disciplina vinculada a esta turma.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {disciplinas.map(d => (
                <ClickablePill
                  key={d.matriz_disciplina_id}
                  label={d.nome}
                  active={selectedDiscs.includes(d.matriz_disciplina_id)}
                  onClick={() => toggleDisc(d.matriz_disciplina_id)}
                />
              ))}
            </div>
          )}
        </FormCard>

        <div className="flex justify-end gap-3">
          <Button variant="outline" className="h-11" onClick={() => router.push(voltarDestino)}>
            Cancelar
          </Button>
          <Button className="h-11 shadow-md" onClick={handleSave} disabled={saving || selectedDiscs.length === 0}>
            {saving ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <GraduationCap className="h-4 w-4 mr-1.5" />}
            {saving ? 'Salvando...' : 'Criar Plano'}
          </Button>
        </div>
      </div>
    </PageContainer>
  )
}
