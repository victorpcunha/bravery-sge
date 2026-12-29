'use client'

import { type SaudeEstudante } from '@/lib/actions/painel-pessoa'
import { StatusBadge } from '@/components/feedback/status-badge'
import { Heart, Pill, Activity, Stethoscope, Brain } from 'lucide-react'

type Props = {
  dados: SaudeEstudante | null
  loading?: boolean
}

const CONDICOES_FISICAS: Record<string, string> = {
  cegueira: 'Cegueira',
  baixa_visao: 'Baixa Visão',
  visao_monocular: 'Visão Monocular',
  surdez: 'Surdez',
  deficiencia_auditiva: 'Deficiência Auditiva',
  surdocegueira: 'Surdocegueira',
  deficiencia_fisica: 'Deficiência Física',
  deficiencia_intelectual: 'Deficiência Intelectual',
  deficiencia_multipla: 'Deficiência Múltipla',
}

const TRANSTORNOS: Record<string, string> = {
  tea: 'TEA (Transtorno do Espectro Autista)',
  altas_habilidades: 'Altas Habilidades / Superdotação',
  discalculia: 'Discalculia',
  disgrafia: 'Disgrafia',
  dislalia: 'Dislalia',
  dislexia: 'Dislexia',
  tdah: 'TDAH',
  tpac: 'TPAC',
}

const RECURSOS_SAEB: Record<string, string> = {
  auxilio_ledor: 'Auxílio Ledor',
  auxilio_transcricao: 'Auxílio Transcrição',
  guia_interprete: 'Guia Intérprete',
  tradutor_libras: 'Tradutor de Libras',
  leitura_labial: 'Leitura Labial',
  prova_ampliada: 'Prova Ampliada',
  prova_superampliada: 'Prova Superampliada',
  cd_audio: 'CD Áudio',
  prova_libras: 'Prova em Libras',
  prova_video_libras: 'Prova em Vídeo Libras',
  material_braille: 'Material em Braille',
  prova_braille: 'Prova em Braille',
  tempo_adicional: 'Tempo Adicional',
}

type SectionHeaderProps = {
  icon: React.ReactNode
  title: string
}

function SectionHeader({ icon, title }: SectionHeaderProps) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="shrink-0 text-primary">{icon}</span>
      <h4 className="text-[14px] font-semibold text-foreground">{title}</h4>
    </div>
  )
}

export default function CardSaude({ dados, loading = false }: Props) {
  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="h-6 w-40 bg-muted rounded-md animate-pulse" />
        <div className="flex flex-wrap gap-2">
          {[0, 1, 2].map(i => (
            <div key={i} className="h-7 w-32 bg-muted rounded-full animate-pulse" />
          ))}
        </div>
      </div>
    )
  }

  const flagsSaude = (dados || {}) as unknown as Record<string, unknown>
  const condicoesAtivas = Object.entries(CONDICOES_FISICAS)
    .filter(([key]) => Boolean(flagsSaude[key]))
    .map(([, label]) => label)

  const transtornosAtivos = Object.entries(TRANSTORNOS)
    .filter(([key]) => Boolean(flagsSaude[key]))
    .map(([, label]) => label)

  const recursosSaeb = Object.entries(RECURSOS_SAEB)
    .filter(([key]) => Boolean(flagsSaude[key]))
    .map(([, label]) => label)

  const temMedicamentos = !!dados?.medicamentos
  const temAlgo = condicoesAtivas.length > 0 || transtornosAtivos.length > 0 || recursosSaeb.length > 0 || temMedicamentos

  if (!temAlgo) {
    return (
      <div className="flex items-center gap-2.5">
        <Heart className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <p className="text-[15px] text-muted-foreground">Nenhuma informação de saúde cadastrada.</p>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {condicoesAtivas.length > 0 && (
        <div className="space-y-2">
          <SectionHeader
            icon={<Stethoscope className="h-4 w-4" aria-hidden="true" />}
            title="Tipos de Deficiência"
          />
          <div className="flex flex-wrap gap-1.5 pl-6">
            {condicoesAtivas.map(c => (
              <StatusBadge key={c} status="primary">
                {c}
              </StatusBadge>
            ))}
          </div>
        </div>
      )}

      {transtornosAtivos.length > 0 && (
        <div className="space-y-2">
          <SectionHeader
            icon={<Brain className="h-4 w-4" aria-hidden="true" />}
            title="Tipos de Transtorno"
          />
          <div className="flex flex-wrap gap-1.5 pl-6">
            {transtornosAtivos.map(t => (
              <StatusBadge key={t} status="primary">
                {t}
              </StatusBadge>
            ))}
          </div>
        </div>
      )}

      {recursosSaeb.length > 0 && (
        <div className="space-y-2">
          <SectionHeader
            icon={<Activity className="h-4 w-4" aria-hidden="true" />}
            title="Recursos de Acessibilidade"
          />
          <div className="flex flex-wrap gap-1.5 pl-6">
            {recursosSaeb.map(r => (
              <StatusBadge key={r} status="primary">
                {r}
              </StatusBadge>
            ))}
          </div>
        </div>
      )}

      {dados?.medicamentos && (
        <div className="space-y-1.5">
          <SectionHeader
            icon={<Pill className="h-4 w-4" aria-hidden="true" />}
            title="Outras informações de saúde"
          />
          <p className="text-[15px] text-foreground whitespace-pre-wrap pl-6">{dados.medicamentos}</p>
        </div>
      )}

      {recursosSaeb.length === 0 && dados?.condicoes && (
        <div className="space-y-1.5">
          <SectionHeader
            icon={<Heart className="h-4 w-4" aria-hidden="true" />}
            title="Condições de Saúde"
          />
          <p className="text-[15px] text-foreground whitespace-pre-wrap pl-6">{dados.condicoes}</p>
        </div>
      )}
    </div>
  )
}
