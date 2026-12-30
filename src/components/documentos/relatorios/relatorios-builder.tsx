'use client'

import { useMemo, useRef, useState, useEffect } from 'react'
import { toast } from 'sonner'
import { Download, Loader2, Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/feedback/confirm-dialog'
import {
  atualizarPreferenciaRelatorio,
  excluirPreferenciaRelatorio,
  listarPreferenciasRelatorio,
  previsualizarRelatorio,
  salvarPreferenciaRelatorio,
} from '@/lib/actions/relatorios'
import { formatarData } from '@/lib/documentos-pdf'
import {
  descreverFiltroParaPdf,
  formatarValorCampo,
  type FiltroDescrito,
} from '@/lib/relatorios/formato'
import {
  MAX_COLUNAS_AVISO_PDF,
  configInicial,
  type CatalogoRelatoriosResposta,
  type ConfigRelatorio,
  type FiltroRelatorio,
  type ModoRelatorio,
  type OpcaoFiltro,
  type PreferenciaRelatorioDTO,
  type PrevisualizacaoRelatorio,
} from '@/lib/relatorios/tipos'
import { separarFiltrosAplicaveis } from '@/lib/relatorios/validacao'
import EntidadeCard from './entidade-card'
import PreferenciasCard from './preferencias-card'
import FiltrosCard from './filtros-card'
import ColunasCard from './colunas-card'
import OrdenacaoCard from './ordenacao-card'
import PreviewCard from './preview-card'
import SalvarPreferenciaDialog from './salvar-preferencia-dialog'
import CancelarRelatorioDialog from './cancelar-relatorio-dialog'
import { exportarRelatorioPdf } from './exportar-relatorio-pdf'

type Props = {
  schoolId: string
  pessoaId: string | null
  catalogo: CatalogoRelatoriosResposta
  preferenciasIniciais: PreferenciaRelatorioDTO[]
}

function clonarConfig(config: ConfigRelatorio): ConfigRelatorio {
  return {
    entidade: config.entidade,
    filtros: (config.filtros || []).map(f => ({
      ...f,
      valor: Array.isArray(f.valor) ? [...f.valor] : f.valor,
    })),
    colunas: [...(config.colunas || [])],
    ordenacao: config.ordenacao ? { ...config.ordenacao } : null,
    agrupamento: config.agrupamento,
    exibirColunaAgrupamento: config.exibirColunaAgrupamento === true,
  }
}

export default function RelatoriosBuilder({
  schoolId,
  pessoaId,
  catalogo,
  preferenciasIniciais,
}: Props) {
  const [config, setConfig] = useState<ConfigRelatorio>(() => configInicial())
  const [preferencias, setPreferencias] = useState<PreferenciaRelatorioDTO[]>(
    preferenciasIniciais
  )
  const [modo, setModo] = useState<ModoRelatorio>('novo')
  const [preferenciaId, setPreferenciaId] = useState<string | null>(null)
  const [preferenciaNome, setPreferenciaNome] = useState<string | null>(null)
  const [resetKey, setResetKey] = useState(0)

  const [previewState, setPreviewState] = useState<{
    requestKey: string
    data: PrevisualizacaoRelatorio | null
    erro: string | null
  } | null>(null)
  const [paginaState, setPaginaState] = useState<{ signature: string; pagina: number }>({
    signature: '',
    pagina: 1,
  })
  const [tentativa, setTentativa] = useState(0)

  const [exportando, setExportando] = useState(false)
  const [salvarAberto, setSalvarAberto] = useState(false)
  const [cancelarAberto, setCancelarAberto] = useState(false)
  const [prefParaExcluir, setPrefParaExcluir] = useState<PreferenciaRelatorioDTO | null>(null)
  const [excluindo, setExcluindo] = useState(false)
  const [avisoFiltrosLimpos, setAvisoFiltrosLimpos] = useState<string[]>([])

  const rotulosRef = useRef<Record<string, Record<string, string>>>({})
  const seqPreviewRef = useRef(0)

  const entidadeAtual = useMemo(
    () => catalogo.entidades.find(e => e.id === config.entidade) || null,
    [catalogo.entidades, config.entidade]
  )
  const camposPublicos = entidadeAtual?.campos || []
  const signature = useMemo(
    () =>
      JSON.stringify({
        entidade: config.entidade,
        filtros: config.filtros,
        colunas: config.colunas,
        ordenacao: config.ordenacao,
        agrupamento: config.agrupamento,
        exibirColunaAgrupamento: config.exibirColunaAgrupamento,
      }),
    [config]
  )
  const paginaEfetiva = paginaState.signature === signature ? paginaState.pagina : 1
  const requestKey = `${signature}|${paginaEfetiva}|${tentativa}`
  const temEntidade = Boolean(entidadeAtual)
  const temColunas = config.colunas.length > 0
  const preview = temEntidade && temColunas ? previewState?.data ?? null : null
  const carregandoPreview =
    temEntidade && temColunas && previewState?.requestKey !== requestKey
  const erroPreview =
    previewState?.requestKey === requestKey ? previewState.erro : null

  useEffect(() => {
    if (!config.entidade || config.colunas.length === 0) {
      seqPreviewRef.current += 1
      return
    }
    const seq = ++seqPreviewRef.current
    const chaveRequisicao = requestKey
    const timer = setTimeout(async () => {
      try {
        const resposta = await previsualizarRelatorio({
          schoolId,
          config,
          pagina: paginaEfetiva,
          pessoaId,
        })
        if (seq !== seqPreviewRef.current) return
        setPreviewState({ requestKey: chaveRequisicao, data: resposta, erro: null })
      } catch (err) {
        if (seq !== seqPreviewRef.current) return
        setPreviewState({
          requestKey: chaveRequisicao,
          data: null,
          erro:
            err instanceof Error
              ? err.message
              : 'Não foi possível carregar o relatório. Tente novamente.',
        })
      }
    }, 400)

    return () => clearTimeout(timer)
  }, [requestKey, config, schoolId, pessoaId, paginaEfetiva])

  const recarregarPreferencias = async () => {
    try {
      const lista = await listarPreferenciasRelatorio(schoolId, pessoaId)
      setPreferencias(lista)
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Não foi possível recarregar as preferências.'
      )
    }
  }

  const limparBuilder = () => {
    seqPreviewRef.current += 1
    setConfig(configInicial())
    setModo('novo')
    setPreferenciaId(null)
    setPreferenciaNome(null)
    setPreviewState(null)
    setPaginaState({ signature: '', pagina: 1 })
    setAvisoFiltrosLimpos([])
    setResetKey(k => k + 1)
    rotulosRef.current = {}
  }

  const handleSelecionarEntidade = (entidadeId: string) => {
    if (entidadeId === config.entidade) return
    setConfig(configInicial(entidadeId))
    setPreviewState(null)
    setAvisoFiltrosLimpos([])
    setResetKey(k => k + 1)
    rotulosRef.current = {}
  }

  const handleFiltrosChange = (filtros: FiltroRelatorio[]) => {
    setAvisoFiltrosLimpos([])
    setConfig(prev => ({ ...prev, filtros }))
  }

  const handleFiltrosLimpos = (rotulos: string[]) => {
    if (rotulos.length === 0) return
    setAvisoFiltrosLimpos(prev => Array.from(new Set([...prev, ...rotulos])))
  }

  const handleColunasChange = (colunas: string[]) => {
    setPreviewState(null)
    setConfig(prev => {
      let ordenacao = prev.ordenacao
      if (ordenacao && !colunas.includes(ordenacao.campo)) ordenacao = null
      return { ...prev, colunas, ordenacao }
    })
  }

  const handleOpcoesCarregadas = (campoId: string, opcoes: OpcaoFiltro[]) => {
    rotulosRef.current = {
      ...rotulosRef.current,
      [campoId]: Object.fromEntries(opcoes.map(o => [o.valor, o.rotulo])),
    }
  }

  const aplicarPreferencia = (pref: PreferenciaRelatorioDTO, novoModo: ModoRelatorio) => {
    seqPreviewRef.current += 1
    setConfig(clonarConfig(pref.config))
    setModo(novoModo)
    setPreferenciaId(pref.id)
    setPreferenciaNome(pref.nome)
    setPreviewState(null)
    setAvisoFiltrosLimpos([])
    setResetKey(k => k + 1)
    rotulosRef.current = {}
  }

  const handleUsar = (pref: PreferenciaRelatorioDTO) => {
    aplicarPreferencia(pref, 'usar')
  }

  const handleEditar = (pref: PreferenciaRelatorioDTO) => {
    if (!catalogo.permissoes.podeEditar) return
    aplicarPreferencia(pref, 'editar')
  }

  const handleConfirmarSalvar = async (nome: string) => {
    if (modo === 'editar' && preferenciaId) {
      const atualizada = await atualizarPreferenciaRelatorio({
        id: preferenciaId,
        schoolId,
        nome,
        config,
        pessoaId,
      })
      toast.success('Preferência atualizada com sucesso.')
      setModo('usar')
      setPreferenciaId(atualizada.id)
      setPreferenciaNome(atualizada.nome)
      await recarregarPreferencias()
      return
    }

    const salva = await salvarPreferenciaRelatorio({
      schoolId,
      nome,
      config,
      pessoaId,
    })
    toast.success('Preferência salva com sucesso.')
    setModo('usar')
    setPreferenciaId(salva.id)
    setPreferenciaNome(salva.nome)
    await recarregarPreferencias()
  }

  const handleSolicitarExclusao = (pref: PreferenciaRelatorioDTO) => {
    setPrefParaExcluir(pref)
  }

  const handleConfirmarExclusao = async () => {
    if (!prefParaExcluir || excluindo) return
    setExcluindo(true)
    const alvo = prefParaExcluir
    try {
      await excluirPreferenciaRelatorio({
        id: alvo.id,
        schoolId,
        pessoaId,
      })
      toast.success('Preferência excluída com sucesso.')
      setPrefParaExcluir(null)
      if (preferenciaId === alvo.id) {
        limparBuilder()
      }
      await recarregarPreferencias()
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Não foi possível excluir a preferência.'
      )
    } finally {
      setExcluindo(false)
    }
  }

  const handleConfirmarCancelar = () => {
    limparBuilder()
    setCancelarAberto(false)
    toast('Relatório cancelado. Os campos foram limpos.')
  }

  const rotuloValor = (campoId: string, valor: string): string => {
    const campo = camposPublicos.find(c => c.id === campoId)
    if (campo?.tipo === 'data') return formatarData(valor)
    if (campo?.tipo === 'numero') return formatarValorCampo(valor, 'numero')
    if (campo?.tipo === 'booleano') return valor === 'true' ? 'Sim' : valor === 'false' ? 'Não' : valor
    if (campo?.opcoes?.tipo === 'estatica') {
      const opcao = campo.opcoes.estaticas?.find(o => o.valor === valor)
      if (opcao) return opcao.rotulo
    }
    return rotulosRef.current[campoId]?.[valor] || valor
  }

  const handleExportarPdf = async () => {
    if (exportando || !entidadeAtual || config.colunas.length === 0) return
    setExportando(true)
    try {
      const { aplicaveis } = separarFiltrosAplicaveis(config.filtros, camposPublicos)
      const filtrosAplicados: FiltroDescrito[] = aplicaveis.map(filtro =>
        descreverFiltroParaPdf(
          filtro,
          camposPublicos.find(c => c.id === filtro.campo),
          rotuloValor
        )
      )
      const resultado = await exportarRelatorioPdf({
        schoolId,
        pessoaId,
        entidade: entidadeAtual,
        config,
        filtrosAplicados,
      })
      if (resultado.cortado) {
        toast.warning(
          `O relatório excedeu 10.000 linhas. O PDF contém as primeiras 10.000 de ${resultado.total.toLocaleString('pt-BR')}. Refine os filtros para o relatório completo.`
        )
      } else {
        toast.success('Relatório aberto em uma nova guia.')
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível gerar o PDF.')
    } finally {
      setExportando(false)
    }
  }

  const tituloSalvar = modo === 'editar' ? 'Atualizar preferência' : 'Salvar Preferência'
  const podeSalvar =
    modo === 'editar' ? catalogo.permissoes.podeEditar : catalogo.permissoes.podeCriar
  const semEntidade = !entidadeAtual
  const semColunas = config.colunas.length === 0
  const salvarDesabilitado = semEntidade || semColunas || !podeSalvar
  const exportarDesabilitado = semEntidade || semColunas || exportando

  const nomeInicialDialog =
    modo === 'editar'
      ? preferenciaNome || ''
      : modo === 'usar' && preferenciaNome
        ? `${preferenciaNome} (cópia)`
        : ''

  const avisosPreview: string[] = []
  if (preview && preview.filtrosIgnorados.length > 0) {
    const rotulos = preview.filtrosIgnorados
      .map(id => camposPublicos.find(c => c.id === id)?.rotulo || id)
      .join(', ')
    avisosPreview.push(
      `Filtros incompletos ou inválidos foram ignorados: ${rotulos}. Complete ou remova-os para aplicá-los.`
    )
  }
  if (avisoFiltrosLimpos.length > 0) {
    avisosPreview.push(
      `Alguns filtros foram limpos porque as opções não estão mais disponíveis: ${avisoFiltrosLimpos.join(', ')}. Revise os filtros antes de gerar o relatório.`
    )
  }
  const colunasExibidas =
    config.agrupamento && !config.exibirColunaAgrupamento
      ? config.colunas.filter(id => id !== config.agrupamento)
      : config.colunas
  if (colunasExibidas.length > MAX_COLUNAS_AVISO_PDF) {
    avisosPreview.push(
      `O PDF ficará denso com mais de ${MAX_COLUNAS_AVISO_PDF} colunas. Considere reduzir a seleção de colunas.`
    )
  }
  if (preview?.contagemParcial) {
    avisosPreview.push(
      'A contagem por grupo considera apenas as primeiras 10.000 linhas do recorte filtrado.'
    )
  }

  return (
    <div className="space-y-6">
      <PreferenciasCard
        preferencias={preferencias}
        permissoes={catalogo.permissoes}
        modo={modo}
        preferenciaId={preferenciaId}
        onUsar={handleUsar}
        onEditar={handleEditar}
        onSolicitarExclusao={handleSolicitarExclusao}
        disabled={exportando}
      />

      {modo !== 'novo' && preferenciaNome && (
        <div className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-[14px] text-foreground">
          {modo === 'editar' ? (
            <>
              Editando a preferência <strong>{preferenciaNome}</strong>. Use &quot;Atualizar
              preferência&quot; para salvar as alterações ou &quot;Cancelar&quot; para
              descartá-las.
            </>
          ) : (
            <>
              Usando a preferência <strong>{preferenciaNome}</strong>. Os ajustes feitos agora
              não alteram a preferência salva; use &quot;Salvar Preferência&quot; para criar
              uma nova ou &quot;Editar&quot; no card acima para atualizá-la.
            </>
          )}
        </div>
      )}

      <EntidadeCard
        entidades={catalogo.entidades}
        entidadeAtual={config.entidade}
        onSelecionar={handleSelecionarEntidade}
        disabled={exportando}
      />

      <FiltrosCard
        schoolId={schoolId}
        pessoaId={pessoaId}
        entidade={entidadeAtual}
        filtros={config.filtros}
        onChange={handleFiltrosChange}
        onOpcoesCarregadas={handleOpcoesCarregadas}
        onFiltrosLimpos={handleFiltrosLimpos}
        resetKey={resetKey}
        disabled={exportando}
      />

      <ColunasCard
        entidade={entidadeAtual}
        colunas={config.colunas}
        onChange={handleColunasChange}
        disabled={exportando}
      />

      <OrdenacaoCard
        entidade={entidadeAtual}
        colunas={config.colunas}
        ordenacao={config.ordenacao}
        agrupamento={config.agrupamento}
        exibirColunaAgrupamento={config.exibirColunaAgrupamento}
        onChangeOrdenacao={ordenacao => setConfig(prev => ({ ...prev, ordenacao }))}
        onChangeAgrupamento={agrupamento => setConfig(prev => ({ ...prev, agrupamento }))}
        onChangeExibirColunaAgrupamento={exibirColunaAgrupamento =>
          setConfig(prev => ({ ...prev, exibirColunaAgrupamento }))
        }
        disabled={exportando}
      />

      <PreviewCard
        preview={preview}
        carregando={carregandoPreview}
        erro={erroPreview}
        onTentarNovamente={() => setTentativa(n => n + 1)}
        temEntidade={!semEntidade}
        temColunas={!semColunas}
        onPageChange={novaPagina =>
          setPaginaState({ signature, pagina: novaPagina })
        }
        avisos={avisosPreview}
      />

      <div className="sticky bottom-0 z-20 -mx-2 mt-2 border-t border-border bg-card/95 px-3 py-3 backdrop-blur supports-[backdrop-filter]:bg-card/85">
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[13px] text-muted-foreground">
            Pré-visualização em tempo real. O PDF é aberto em uma nova guia do navegador.
          </p>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setCancelarAberto(true)}
              disabled={exportando}
              className="min-h-[40px]"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setSalvarAberto(true)}
              disabled={salvarDesabilitado || exportando}
              title={
                !podeSalvar
                  ? 'Seu perfil não possui permissão para salvar ou atualizar preferências.'
                  : undefined
              }
              className="min-h-[40px] gap-2"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              {tituloSalvar}
            </Button>
            <Button
              type="button"
              onClick={handleExportarPdf}
              disabled={exportarDesabilitado}
              className="min-h-[40px] gap-2"
            >
              {exportando ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-4 w-4" aria-hidden="true" />
              )}
              Exportar PDF
            </Button>
          </div>
        </div>
      </div>

      {salvarAberto && (
        <SalvarPreferenciaDialog
          key={`${modo}-${preferenciaId || 'novo'}-${salvarAberto}`}
          modo={modo === 'editar' ? 'atualizar' : 'criar'}
          nomeInicial={nomeInicialDialog}
          entidadeNome={entidadeAtual?.nome || 'Relatório'}
          onOpenChange={setSalvarAberto}
          onConfirm={handleConfirmarSalvar}
        />
      )}

      {cancelarAberto && (
        <CancelarRelatorioDialog
          modo={modo}
          preferenciaNome={preferenciaNome}
          onOpenChange={setCancelarAberto}
          onConfirmarCancelar={handleConfirmarCancelar}
        />
      )}

      <ConfirmDialog
        open={Boolean(prefParaExcluir)}
        onOpenChange={aberto => {
          if (!aberto && !excluindo) setPrefParaExcluir(null)
        }}
        title="Excluir preferência"
        description={
          prefParaExcluir
            ? `A preferência "${prefParaExcluir.nome}" será removida permanentemente desta escola. Os dados do sistema não serão afetados.`
            : ''
        }
        confirmLabel="Excluir"
        cancelLabel="Voltar"
        variant="destructive"
        loading={excluindo}
        onConfirm={handleConfirmarExclusao}
      />
    </div>
  )
}
