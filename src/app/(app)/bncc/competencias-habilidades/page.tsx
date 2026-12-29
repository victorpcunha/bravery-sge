'use client'

import { useState, useEffect } from 'react'
import { getSupabaseClient } from '@/lib/auth'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { BookOpen, Lightbulb, ChevronDown, ChevronRight } from 'lucide-react'
import { PageContainer } from '@/components/layout/page-container'
import { PageHeader } from '@/components/layout/page-header'
import { PageSection } from '@/components/layout/page-section'
import { FilterBar, FilterField } from '@/components/layout/filter-bar'
import { getCompetenciasVinculadasPorHabilidade } from '@/lib/actions/bncc-competencias'

const areaColor = 'from-primary to-secondary'

const AREA_LINGUAGENS = 'Linguagens e suas tecnologias'

const camposAtuacao = [
  { value: 'todos_campos', label: 'Todos os Campos de Atuação' },
  { value: 'vida_pessoal', label: 'Vida Pessoal' },
  { value: 'vida_publica', label: 'Vida Pública' },
  { value: 'praticas_estudo', label: 'Práticas de Estudo e Pesquisa' },
  { value: 'jornalistico_midiatico', label: 'Jornalístico-Midiático' },
  { value: 'artistico_literario', label: 'Artístico-Literário' },
]

const campoColor = 'from-primary to-secondary'

function deduplicarPorCodigo(lista: any[]) {
  const vistos = new Set<string>()
  return lista.filter(h => {
    if (!h?.codigo || vistos.has(h.codigo)) return false
    vistos.add(h.codigo)
    return true
  })
}

export default function CompetenciasHabilidadesPage() {
  const [areas, setAreas] = useState<any[]>([])
  const [selectedArea, setSelectedArea] = useState('')
  const [componente, setComponente] = useState('geral')
  const [competencias, setCompetencias] = useState<any[]>([])
  const [habilidades, setHabilidades] = useState<any[]>([])
  const [competenciasPorHabilidade, setCompetenciasPorHabilidade] = useState<Record<string, string[]>>({})
  const [loadingAreas, setLoadingAreas] = useState(true)
  const [loading, setLoading] = useState(false)
  const [expandedCampo, setExpandedCampo] = useState<string | null>(null)
  const [expandedCard, setExpandedCard] = useState<string | null>(null)

  useEffect(() => { loadAreas() }, [])
  useEffect(() => { if (selectedArea) { loadCompetencias(selectedArea); setComponente('geral'); setHabilidades([]) } }, [selectedArea])

  useEffect(() => {
    if (selectedArea && componente === 'lingua_portuguesa') loadLP()
    else if (selectedArea && componente === 'geral') loadGerais()
  }, [selectedArea, componente])

  async function loadAreas() {
    setLoadingAreas(true)
    try {
      const supabase = getSupabaseClient()
      const { data } = await supabase.from('bncc_areas_conhecimento').select('id, nome, tipo_ensino').eq('tipo_ensino', 'medio').order('nome')
      setAreas(data || [])
    } catch { setAreas([]) }
    setLoadingAreas(false)
  }

  async function loadCompetencias(areaId: string) {
    try {
      const supabase = getSupabaseClient()
      const { data } = await supabase.from('bncc_competencias').select('*').eq('area_id', areaId).order('codigo')
      setCompetencias(data || [])
    } catch { setCompetencias([]) }
  }

  async function loadVinculosCompetencias(lista: any[]) {
    try {
      const mapa = await getCompetenciasVinculadasPorHabilidade(lista.map((h: any) => h.codigo).filter(Boolean))
      setCompetenciasPorHabilidade(mapa)
    } catch {
      setCompetenciasPorHabilidade({})
    }
  }

  async function loadGerais() {
    setLoading(true)
    try {
      const supabase = getSupabaseClient()
      const { data } = await supabase.from('bncc_habilidades_medio').select('codigo, descricao, competencia_codigo, campo_atuacao').eq('area_id', selectedArea).eq('componente', 'geral').order('competencia_codigo').order('codigo')
      const unicas = deduplicarPorCodigo(data || [])
      setHabilidades(unicas)
      await loadVinculosCompetencias(unicas)
    } catch { setHabilidades([]); setCompetenciasPorHabilidade({}) }
    setLoading(false)
  }

  async function loadLP() {
    setLoading(true)
    try {
      const supabase = getSupabaseClient()
      const { data } = await supabase.from('bncc_habilidades_medio').select('codigo, descricao, competencia_codigo, campo_atuacao').eq('componente', 'lingua_portuguesa').eq('area_id', selectedArea).order('competencia_codigo').order('codigo')
      const unicas = deduplicarPorCodigo(data || [])
      setHabilidades(unicas)
      await loadVinculosCompetencias(unicas)
    } catch { setHabilidades([]); setCompetenciasPorHabilidade({}) }
    setLoading(false)
  }

  const currentArea = areas.find((a: any) => a.id === selectedArea)
  const showComponente = currentArea?.nome === AREA_LINGUAGENS
  const isLp = componente === 'lingua_portuguesa'

  const competenciasDaHabilidade = (hab: any): string[] => {
    const vinculadas = competenciasPorHabilidade[hab.codigo]
    if (vinculadas && vinculadas.length > 0) return vinculadas
    return hab.competencia_codigo ? [String(hab.competencia_codigo)] : []
  }

  const habilidadesPorCampo = isLp ? camposAtuacao.map(campo => {
    const doCampo = habilidades.filter((h: any) => h.campo_atuacao === campo.value)
    const grouped = doCampo.reduce((acc: any, h: any) => {
      const chaveComp = h.competencia_codigo || '0'
      if (!acc[chaveComp]) acc[chaveComp] = []
      acc[chaveComp].push(h)
      return acc
    }, {})
    return { ...campo, habilidades: doCampo, grouped }
  }).filter(c => c.habilidades.length > 0) : []

  const habilidadesPorComp = !isLp ? habilidades.reduce((acc: any, h: any) => {
    if (!acc[h.competencia_codigo]) {
      const comp = competencias.find((c: any) => c.codigo === h.competencia_codigo)
      acc[h.competencia_codigo] = { competencia: comp || null, habilidades: [] }
    }
    acc[h.competencia_codigo].habilidades.push(h)
    return acc
  }, {}) : {}

  const totalHabilidades = habilidades.length
  const compKeys = Object.keys(habilidadesPorComp).sort((a, b) => Number(a) - Number(b))

  return (
    <PageContainer>
      <PageHeader
        title="Competências e Habilidades"
        description={`Habilidades da BNCC do Ensino Médio${isLp ? ' - Língua Portuguesa por Campo de Atuação' : ''}`}
      />

      <PageSection variant="compact" title="Filtros" className="mb-6">
        <FilterBar>
          <FilterField label="Tipo de Ensino">
            <div className="h-9 flex items-center px-3 bg-card border border-border rounded-sm text-sm text-foreground font-medium">
              Ensino Médio
            </div>
          </FilterField>
          <FilterField label="Área do Conhecimento">
            <Select value={selectedArea} onValueChange={setSelectedArea}>
              <SelectTrigger className="w-auto min-w-[220px] h-9">
                <SelectValue placeholder="Selecione uma área" />
              </SelectTrigger>
              <SelectContent position="popper" side="bottom" sideOffset={5}>
                {areas.map((a: any) => <SelectItem key={a.id} value={a.id}>{a.nome}</SelectItem>)}
              </SelectContent>
            </Select>
          </FilterField>
          {showComponente && (
            <FilterField label="Componente">
              <Select value={componente} onValueChange={setComponente}>
                <SelectTrigger className="w-auto min-w-[180px] h-9">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper" side="bottom" sideOffset={5}>
                  <SelectItem value="geral">Geral</SelectItem>
                  <SelectItem value="lingua_portuguesa">Língua Portuguesa</SelectItem>
                </SelectContent>
              </Select>
            </FilterField>
          )}
          {selectedArea && totalHabilidades > 0 && (
            <span className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-1.5 shadow-sm">
              <span className="text-[15px] font-bold text-primary-foreground tabular-nums">{totalHabilidades}</span>
              <span className="text-xs font-medium text-primary-foreground/80">habilidades</span>
            </span>
          )}
        </FilterBar>
      </PageSection>

      {!selectedArea ? (
        <Card className="border-0 shadow-sm">
          <CardContent className="flex flex-col items-center justify-center py-16">
            <div className="w-20 h-20 bg-gradient-to-br from-primary/10 to-secondary/10 rounded-2xl flex items-center justify-center mb-6">
              <BookOpen className="h-10 w-10 text-primary" />
            </div>
            <h3 className="text-xl font-semibold text-foreground mb-2">Selecione uma Área</h3>
            <p className="text-muted-foreground text-center">Escolha a Área do Conhecimento e o Componente.</p>
          </CardContent>
        </Card>
      ) : loading ? (
        <div className="text-center py-12"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div><p className="text-muted-foreground">Carregando...</p></div>
      ) : isLp ? (
        <div className="space-y-4 animate-fade-in-up">
          {habilidadesPorCampo.map(campo => {
            const isExp = expandedCampo === campo.value
            return (
              <Card key={campo.value} className="border-0 shadow-sm overflow-hidden">
                <CardHeader className="cursor-pointer hover:bg-muted/30" onClick={() => setExpandedCampo(isExp ? null : campo.value)}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${campoColor} flex items-center justify-center`}>
                        <BookOpen className="w-5 h-5 text-primary-foreground" />
                      </div>
                      <div>
                        <CardTitle className="text-lg font-semibold text-foreground">{campo.label}</CardTitle>
                        <p className="text-sm text-muted-foreground">{campo.habilidades.length} habilidade(s)</p>
                      </div>
                    </div>
                    {isExp ? <ChevronDown className="h-5 w-5 text-muted-foreground" /> : <ChevronRight className="h-5 w-5 text-muted-foreground" />}
                  </div>
                </CardHeader>
                {isExp && (
                  <CardContent className="pt-0 space-y-4">
                    {Object.entries(campo.grouped).sort(([a]: any, [b]: any) => Number(a) - Number(b)).map(([compCodigo, habs]: any) => {
                      const cExp = expandedCard === `lp-${campo.value}-${compCodigo}`
                      return (
                        <div key={compCodigo} className="border border-border rounded-xl overflow-hidden">
                          <div className="cursor-pointer hover:bg-muted/30 p-4 bg-card/50 flex items-center justify-between"
                            onClick={() => setExpandedCard(cExp ? null : `lp-${campo.value}-${compCodigo}`)}>
                            <span className="font-medium text-foreground text-sm">Competência {compCodigo}</span>
                            <div className="flex items-center gap-2">
                              <Badge variant="outline" className="text-xs">{(habs as any[]).length}</Badge>
                              {cExp ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
                            </div>
                          </div>
                          {cExp && (
                            <div className="p-4 space-y-3 bg-muted/20">
                              {(habs as any[]).map((hab: any, i: number) => (
                                <div key={hab.codigo + i} className="p-4 rounded-xl border border-border/50 bg-card/50 hover:bg-muted/50">
                                  <div className="flex items-start gap-3">
                                    <Badge className="shrink-0 font-mono text-xs bg-primary text-primary-foreground border-0 mt-0.5">{hab.codigo}</Badge>
                                    <div className="flex-1">
                                      <p className="text-sm text-foreground leading-relaxed">{hab.descricao}</p>
                                      {competenciasDaHabilidade(hab).length > 0 && (
                                        <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                          <span className="text-xs text-muted-foreground">Competências:</span>
                                          {competenciasDaHabilidade(hab).map((compCodigo: string) => (
                                            <Badge key={compCodigo} variant="outline" className="text-xs">Competência {compCodigo}</Badge>
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </CardContent>
                )}
              </Card>
            )
          })}
        </div>
      ) : (
        <div className="space-y-4 animate-fade-in-up">
          {compKeys.length === 0 ? (
            <Card className="border-0 shadow-sm">
              <CardContent className="text-center py-8"><p className="text-muted-foreground">Nenhuma habilidade encontrada.</p></CardContent>
            </Card>
          ) : (
            compKeys.map(compCodigo => {
              const item = habilidadesPorComp[compCodigo]
              const comp = item.competencia
              const isExp = expandedCard === `comp-${compCodigo}`
              return (
                <Card key={compCodigo} className="border-0 shadow-sm overflow-hidden">
                  <CardHeader className="cursor-pointer hover:bg-muted/30" onClick={() => setExpandedCard(isExp ? null : `comp-${compCodigo}`)}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${areaColor} flex items-center justify-center`}>
                          <Lightbulb className="w-5 h-5 text-primary-foreground" />
                        </div>
                        <div>
                          <CardTitle className="text-lg font-semibold text-foreground">Competência Específica {compCodigo}</CardTitle>
                          <p className="text-sm text-muted-foreground">{item.habilidades.length} habilidade(s)</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{item.habilidades.length} habilidade(s)</Badge>
                        {isExp ? <ChevronDown className="h-5 w-5 text-muted-foreground" /> : <ChevronRight className="h-5 w-5 text-muted-foreground" />}
                      </div>
                    </div>
                  </CardHeader>
                  {isExp && (
                    <CardContent className="pt-0 space-y-4">
                      {comp && (
                        <p className="text-sm text-foreground leading-relaxed italic border-l-4 border-primary/30 pl-4 py-2 bg-muted/30 rounded-r-lg">{comp.descricao}</p>
                      )}
                      <div className="space-y-3">
                        {item.habilidades.map((hab: any, i: number) => (
                          <div key={hab.codigo + i} className="p-4 rounded-xl border border-border/50 bg-card/50 hover:bg-muted/50">
                            <div className="flex items-start gap-3">
                              <Badge className="shrink-0 font-mono text-xs bg-primary text-primary-foreground border-0 mt-0.5">{hab.codigo}</Badge>
                              <div className="flex-1">
                                <p className="text-sm text-foreground leading-relaxed">{hab.descricao}</p>
                                {competenciasDaHabilidade(hab).length > 0 && (
                                  <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                    <span className="text-xs text-muted-foreground">Competências:</span>
                                    {competenciasDaHabilidade(hab).map((compCodigo: string) => (
                                      <Badge key={compCodigo} variant="outline" className="text-xs">Competência {compCodigo}</Badge>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  )}
                </Card>
              )
            })
          )}
        </div>
      )}

      <div className="mt-8 p-5 bg-muted/50 rounded-2xl border border-border">
        <p className="text-sm text-muted-foreground">Fonte: Base Nacional Comum Curricular (BNCC) - 2018</p>
      </div>
    </PageContainer>
  )
}
