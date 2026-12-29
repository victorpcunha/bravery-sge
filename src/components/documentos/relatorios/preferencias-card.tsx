'use client'

import { Bookmark, Pencil, Play, Trash2 } from 'lucide-react'
import { PageSection } from '@/components/layout/page-section'
import { StatusBadge } from '@/components/feedback/status-badge'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { formatarData } from '@/lib/documentos-pdf'
import type {
  ModoRelatorio,
  PermissoesRelatorios,
  PreferenciaRelatorioDTO,
} from '@/lib/relatorios/tipos'

type Props = {
  preferencias: PreferenciaRelatorioDTO[]
  permissoes: PermissoesRelatorios
  modo: ModoRelatorio
  preferenciaId: string | null
  onUsar: (preferencia: PreferenciaRelatorioDTO) => void
  onEditar: (preferencia: PreferenciaRelatorioDTO) => void
  onSolicitarExclusao: (preferencia: PreferenciaRelatorioDTO) => void
  disabled?: boolean
}

export default function PreferenciasCard({
  preferencias,
  permissoes,
  modo,
  preferenciaId,
  onUsar,
  onEditar,
  onSolicitarExclusao,
  disabled = false,
}: Props) {
  return (
    <PageSection
      title="Preferências de Relatórios"
      description="Configurações salvas por qualquer usuário desta escola. Escolha uma preferência para usar ou ajustar sem alterar a versão salva."
      actions={
        preferencias.length > 0 ? (
          <span className="text-[13px] text-muted-foreground tabular-nums">
            {preferencias.length} preferência(s)
          </span>
        ) : undefined
      }
    >
      {preferencias.length === 0 ? (
        <EmptyState
          icon={Bookmark}
          title="Nenhuma preferência salva"
          description="Ainda não há preferências de relatório nesta escola. Para criar uma, selecione a entidade, os filtros e as colunas do relatório e clique em Salvar Preferência. Depois, ela ficará disponível aqui para gerar o relatório novamente sem preencher tudo de novo."
          className="py-10"
        />
      ) : (
        <ul className="space-y-2">
          {preferencias.map(pref => {
            const emUso = preferenciaId === pref.id && modo !== 'novo'
            return (
              <li
                key={pref.id}
                className="flex flex-col gap-3 rounded-lg border border-border bg-background p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-[15px] font-semibold text-foreground">
                      {pref.nome}
                    </p>
                    {emUso && (
                      <StatusBadge status="primary">
                        {modo === 'editar' ? 'Em edição' : 'Em uso'}
                      </StatusBadge>
                    )}
                  </div>
                  <p className="text-[13px] text-muted-foreground">
                    <span className="text-foreground">{pref.entidadeNome}</span>
                    {' · '}
                    Criado por {pref.criadoPorNome || '—'}
                    {' · '}
                    Atualizado em {formatarData(pref.updatedAt)}
                    {pref.atualizadoPorNome ? ` por ${pref.atualizadoPorNome}` : ''}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => onUsar(pref)}
                    disabled={disabled}
                    className="min-h-[40px] gap-2"
                    aria-label={`Usar preferência ${pref.nome}`}
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    Usar
                  </Button>
                  {permissoes.podeEditar && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => onEditar(pref)}
                      disabled={disabled}
                      className="min-h-[40px] gap-2"
                      aria-label={`Editar preferência ${pref.nome}`}
                    >
                      <Pencil className="h-4 w-4" aria-hidden="true" />
                      Editar
                    </Button>
                  )}
                  {permissoes.podeExcluir && (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => onSolicitarExclusao(pref)}
                      disabled={disabled}
                      className="min-h-[40px] gap-2 text-destructive hover:text-destructive"
                      aria-label={`Excluir preferência ${pref.nome}`}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      Excluir
                    </Button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </PageSection>
  )
}
