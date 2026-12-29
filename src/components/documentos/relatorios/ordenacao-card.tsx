'use client'

import { ArrowDownAZ } from 'lucide-react'
import { PageSection } from '@/components/layout/page-section'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { EntidadePublica, OrdenacaoRelatorio } from '@/lib/relatorios/tipos'

type Props = {
  entidade: EntidadePublica | null
  colunas: string[]
  ordenacao: OrdenacaoRelatorio
  agrupamento: string | null
  onChangeOrdenacao: (ordenacao: OrdenacaoRelatorio) => void
  onChangeAgrupamento: (agrupamento: string | null) => void
  disabled?: boolean
}

const NENHUM = '__nenhum__'

export default function OrdenacaoCard({
  entidade,
  colunas,
  ordenacao,
  agrupamento,
  onChangeOrdenacao,
  onChangeAgrupamento,
  disabled = false,
}: Props) {
  const camposDisponiveis = (entidade?.campos || []).filter(c => colunas.includes(c.id))
  const semColunas = camposDisponiveis.length === 0
  const desabilitado = disabled || semColunas

  const selecionarOrdenacao = (valor: string) => {
    if (valor === NENHUM) {
      onChangeOrdenacao(null)
      return
    }
    onChangeOrdenacao({
      campo: valor,
      direcao: ordenacao?.direcao || 'asc',
    })
  }

  const selecionarDirecao = (direcao: string) => {
    if (!ordenacao || (direcao !== 'asc' && direcao !== 'desc')) return
    onChangeOrdenacao({ campo: ordenacao.campo, direcao })
  }

  return (
    <PageSection
      title="Ordenação e Agrupamento"
      description="Defina como as linhas serão ordenadas e, se necessário, agrupe o resultado por uma das colunas selecionadas."
    >
      {semColunas ? (
        <p className="text-[14px] text-muted-foreground">
          Selecione ao menos uma coluna em &quot;Colunas e Ordenação&quot; para habilitar a
          ordenação e o agrupamento.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="md:col-span-5">
            <Label
              htmlFor="relatorio-ordenar-por"
              className="mb-1.5 block text-[14px] font-medium text-foreground"
            >
              Ordenar por
            </Label>
            <Select
              value={ordenacao?.campo || NENHUM}
              onValueChange={selecionarOrdenacao}
              disabled={desabilitado}
            >
              <SelectTrigger id="relatorio-ordenar-por" className="w-full">
                <SelectValue placeholder="Nenhuma" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NENHUM}>Nenhuma</SelectItem>
                {camposDisponiveis.map(campo => (
                  <SelectItem key={campo.id} value={campo.id}>
                    {campo.rotulo}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="md:col-span-3">
            <Label
              htmlFor="relatorio-direcao"
              className="mb-1.5 block text-[14px] font-medium text-foreground"
            >
              Direção
            </Label>
            <Select
              value={ordenacao?.direcao || 'asc'}
              onValueChange={selecionarDirecao}
              disabled={desabilitado || !ordenacao}
            >
              <SelectTrigger id="relatorio-direcao" className="w-full">
                <SelectValue placeholder="Crescente" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="asc">Crescente</SelectItem>
                <SelectItem value="desc">Decrescente</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="md:col-span-4">
            <Label
              htmlFor="relatorio-agrupar-por"
              className="mb-1.5 block text-[14px] font-medium text-foreground"
            >
              Agrupar por
            </Label>
            <Select
              value={agrupamento || NENHUM}
              onValueChange={valor => onChangeAgrupamento(valor === NENHUM ? null : valor)}
              disabled={desabilitado}
            >
              <SelectTrigger id="relatorio-agrupar-por" className="w-full">
                <SelectValue placeholder="Nenhum" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NENHUM}>Nenhum</SelectItem>
                {camposDisponiveis
                  .filter(campo => campo.agrupar)
                  .map(campo => (
                    <SelectItem key={campo.id} value={campo.id}>
                      {campo.rotulo}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      )}

      {agrupamento && !semColunas && (
        <p className="mt-4 flex items-center gap-2 text-[13px] text-muted-foreground">
          <ArrowDownAZ className="h-4 w-4 shrink-0" aria-hidden="true" />
          As linhas serão organizadas em blocos pelo campo selecionado, mantendo a ordenação
          escolhida dentro de cada grupo.
        </p>
      )}
    </PageSection>
  )
}
