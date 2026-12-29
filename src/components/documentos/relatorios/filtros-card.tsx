'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { PageSection } from '@/components/layout/page-section'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { getOpcoesFiltroRelatorio } from '@/lib/actions/relatorios'
import {
  OPERADOR_LABEL,
  type CampoPublico,
  type EntidadePublica,
  type FiltroRelatorio,
  type OpcaoFiltro,
  type OperadorFiltro,
} from '@/lib/relatorios/tipos'
import { filtroVazio, validarFiltroRelatorio } from '@/lib/relatorios/validacao'
import FiltroValor from './filtro-valor'

type Props = {
  schoolId: string
  pessoaId: string | null
  entidade: EntidadePublica | null
  filtros: FiltroRelatorio[]
  onChange: (filtros: FiltroRelatorio[]) => void
  onOpcoesCarregadas?: (campoId: string, opcoes: OpcaoFiltro[]) => void
  onFiltrosLimpos?: (rotulosCampos: string[]) => void
  resetKey?: number
  disabled?: boolean
}

function valorInicialParaOperador(operador: OperadorFiltro): FiltroRelatorio {
  if (operador === 'esta_vazio' || operador === 'nao_esta_vazio') {
    return { campo: '', operador, valor: null }
  }
  if (operador === 'entre') {
    return { campo: '', operador, valor: '', valorAte: '' }
  }
  if (operador === 'dentro') {
    return { campo: '', operador, valor: [] }
  }
  return { campo: '', operador, valor: '' }
}

function limparValorDoFiltro(filtro: FiltroRelatorio): FiltroRelatorio {
  const base = valorInicialParaOperador(filtro.operador)
  return { ...base, campo: filtro.campo }
}

function FiltroLinha({
  schoolId,
  pessoaId,
  entidade,
  filtro,
  index,
  todosFiltros,
  camposFiltraveis,
  camposPorId,
  onChangeFiltro,
  onRemover,
  onOpcoesCarregadas,
  onFiltrosLimpos,
  resetKey,
  disabled,
}: {
  schoolId: string
  pessoaId: string | null
  entidade: EntidadePublica
  filtro: FiltroRelatorio
  index: number
  todosFiltros: FiltroRelatorio[]
  camposFiltraveis: CampoPublico[]
  camposPorId: Map<string, CampoPublico>
  onChangeFiltro: (index: number, filtro: FiltroRelatorio) => void
  onRemover: (index: number) => void
  onOpcoesCarregadas?: (campoId: string, opcoes: OpcaoFiltro[]) => void
  onFiltrosLimpos?: (rotulosCampos: string[]) => void
  resetKey: number
  disabled?: boolean
}) {
  const campo = filtro.campo ? camposPorId.get(filtro.campo) : undefined
  const campoId = campo?.id || ''
  const [resultadoOpcoes, setResultadoOpcoes] = useState<{
    chave: string
    opcoes: OpcaoFiltro[]
    erro: string | null
  } | null>(null)
  const [termoBusca, setTermoBusca] = useState('')
  const [buscaExibicao, setBuscaExibicao] = useState('')
  const buscaTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const seqRef = useRef(0)
  const filtroRef = useRef(filtro)
  const todosFiltrosRef = useRef(todosFiltros)
  const onChangeRef = useRef(onChangeFiltro)
  const onOpcoesRef = useRef(onOpcoesCarregadas)
  const onLimposRef = useRef(onFiltrosLimpos)

  useEffect(() => {
    filtroRef.current = filtro
  }, [filtro])
  useEffect(() => {
    todosFiltrosRef.current = todosFiltros
  }, [todosFiltros])
  useEffect(() => {
    onChangeRef.current = onChangeFiltro
  }, [onChangeFiltro])
  useEffect(() => {
    onOpcoesRef.current = onOpcoesCarregadas
  }, [onOpcoesCarregadas])
  useEffect(() => {
    onLimposRef.current = onFiltrosLimpos
  }, [onFiltrosLimpos])

  const depSignature = useMemo(() => {
    const deps = campo?.opcoes?.dependeDe || []
    if (deps.length === 0) return ''
    return JSON.stringify(
      deps.map(dep =>
        todosFiltros
          .filter(f => f.campo === dep)
          .map(f => ({ operador: f.operador, valor: f.valor, valorAte: f.valorAte }))
      )
    )
  }, [campo?.opcoes?.dependeDe, todosFiltros])

  useEffect(() => {
    return () => {
      if (buscaTimerRef.current) clearTimeout(buscaTimerRef.current)
    }
  }, [])

  const requestKey = `${schoolId}|${pessoaId || ''}|${entidade.id}|${campoId}|${depSignature}|${termoBusca}|${resetKey}`
  const opcoesCampo = campo?.opcoes
  const opcoes: OpcaoFiltro[] =
    opcoesCampo?.tipo === 'estatica'
      ? opcoesCampo.estaticas || []
      : opcoesCampo?.tipo === 'dinamica' && resultadoOpcoes?.chave === requestKey
        ? resultadoOpcoes.opcoes
        : []
  const carregandoOpcoes =
    opcoesCampo?.tipo === 'dinamica' && resultadoOpcoes?.chave !== requestKey
  const erroOpcoes =
    opcoesCampo?.tipo === 'dinamica' && resultadoOpcoes?.chave === requestKey
      ? resultadoOpcoes.erro
      : null

  useEffect(() => {
    if (!campo || !campo.opcoes || !campo.filtrar) return
    if (campo.opcoes.tipo !== 'estatica') return
    const estaticas = campo.opcoes.estaticas || []
    onOpcoesRef.current?.(campo.id, estaticas)
    revalidarSelecao(campo, estaticas, filtroRef.current, current => {
      onChangeRef.current(index, current)
      onLimposRef.current?.([campo.rotulo])
    })
  }, [campo, campoId, index, resetKey])

  useEffect(() => {
    if (!campo || !campo.opcoes || !campo.filtrar) return
    if (campo.opcoes.tipo !== 'dinamica') return

    let cancelado = false
    const seq = ++seqRef.current
    const chaveRequisicao = requestKey
    const timer = setTimeout(
      async () => {
        try {
          const resposta = await getOpcoesFiltroRelatorio({
            schoolId,
            pessoaId,
            entidade: entidade.id,
            campo: campo.id,
            filtros: todosFiltrosRef.current,
            termo: termoBusca || null,
          })
          if (cancelado || seq !== seqRef.current) return
          setResultadoOpcoes({ chave: chaveRequisicao, opcoes: resposta, erro: null })
          onOpcoesRef.current?.(campo.id, resposta)
          revalidarSelecao(campo, resposta, filtroRef.current, current => {
            onChangeRef.current(index, current)
            onLimposRef.current?.([campo.rotulo])
          })
        } catch (err) {
          if (cancelado || seq !== seqRef.current) return
          setResultadoOpcoes({
            chave: chaveRequisicao,
            opcoes: [],
            erro:
              err instanceof Error
                ? err.message
                : 'Não foi possível carregar as opções.',
          })
        }
      },
      termoBusca ? 300 : 0
    )

    return () => {
      cancelado = true
      clearTimeout(timer)
    }
  }, [requestKey, schoolId, pessoaId, entidade.id, campo, index, termoBusca])

  const handleBuscarOpcoes = (termo: string) => {
    setBuscaExibicao(termo)
    if (buscaTimerRef.current) clearTimeout(buscaTimerRef.current)
    buscaTimerRef.current = setTimeout(() => setTermoBusca(termo), 300)
  }

  const selecionarCampo = (novoCampoId: string) => {
    const novoCampo = camposPorId.get(novoCampoId)
    if (!novoCampo) return
    const operador =
      novoCampo.operadores.includes('igual') && novoCampo.tipo !== 'lista'
        ? 'igual'
        : novoCampo.operadores[0] || 'igual'
    const base = valorInicialParaOperador(operador)
    onChangeFiltro(index, { ...base, campo: novoCampoId })
    setTermoBusca('')
    setBuscaExibicao('')
  }

  const selecionarOperador = (operador: OperadorFiltro) => {
    if (!campo) return
    const base = valorInicialParaOperador(operador)
    const novo: FiltroRelatorio = { ...base, campo: campo.id }
    if (operador === filtro.operador) {
      novo.valor = filtro.valor
      novo.valorAte = filtro.valorAte
    }
    onChangeFiltro(index, novo)
  }

  const erroValidacao =
    campo && campo.filtrar
      ? validarFiltroRelatorio(filtro, campo)
      : !filtro.campo
        ? 'Escolha um campo para este filtro.'
        : null

  const idBase = `relatorio-filtro-${resetKey}-${index}`
  const idOpcoesDinamicas = campo?.opcoes?.tipo === 'dinamica' ? handleBuscarOpcoes : undefined

  return (
    <div className="rounded-lg border border-border bg-muted/20 p-3">
      <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-12">
        <div className="md:col-span-3">
          <Label
            htmlFor={`${idBase}-campo`}
            className="mb-1 block text-[13px] font-medium text-muted-foreground"
          >
            Campo
          </Label>
          <Select
            value={filtro.campo}
            onValueChange={selecionarCampo}
            disabled={disabled}
          >
            <SelectTrigger id={`${idBase}-campo`} className="min-h-[40px] w-full">
              <SelectValue placeholder="Selecione o campo" />
            </SelectTrigger>
            <SelectContent>
              {entidade.grupos.map(grupo => {
                const camposDoGrupo = camposFiltraveis.filter(c => c.grupo === grupo.id)
                if (camposDoGrupo.length === 0) return null
                return (
                  <SelectGroup key={grupo.id}>
                    <SelectLabel>{grupo.nome}</SelectLabel>
                    {camposDoGrupo.map(c => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.rotulo}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                )
              })}
            </SelectContent>
          </Select>
        </div>

        <div className="md:col-span-3">
          <Label
            htmlFor={`${idBase}-operador`}
            className="mb-1 block text-[13px] font-medium text-muted-foreground"
          >
            Operador
          </Label>
          <Select
            value={filtro.operador}
            onValueChange={valor => selecionarOperador(valor as OperadorFiltro)}
            disabled={disabled || !campo}
          >
            <SelectTrigger id={`${idBase}-operador`} className="min-h-[40px] w-full">
              <SelectValue placeholder="Selecione o operador" />
            </SelectTrigger>
            <SelectContent>
              {(campo?.operadores || []).map(operador => (
                <SelectItem key={operador} value={operador}>
                  {OPERADOR_LABEL[operador]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="md:col-span-5">
          <Label
            htmlFor={`${idBase}-valor`}
            className="mb-1 block text-[13px] font-medium text-muted-foreground"
          >
            Valor
          </Label>
          <FiltroValor
            id={`${idBase}-valor`}
            campo={campo}
            filtro={filtro}
            opcoes={opcoes}
            carregandoOpcoes={carregandoOpcoes}
            erroOpcoes={erroOpcoes}
            aoBuscarOpcoes={idOpcoesDinamicas}
            onChange={novo => onChangeFiltro(index, novo)}
            disabled={disabled}
          />
        </div>

        <div className="flex justify-end md:col-span-1 md:pt-6">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => onRemover(index)}
            disabled={disabled}
            aria-label={`Remover filtro ${index + 1}`}
            className="min-h-[40px] min-w-[40px] text-destructive hover:text-destructive"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {erroValidacao && (
        <p className="mt-2 text-[13px] text-muted-foreground" role="status">
          Filtro ainda não aplicado: {erroValidacao}
        </p>
      )}
      {buscaExibicao && campo?.opcoes?.tipo === 'dinamica' && !erroOpcoes && (
        <span className="sr-only">Buscando opções para {buscaExibicao}</span>
      )}
    </div>
  )
}

function revalidarSelecao(
  campo: CampoPublico,
  opcoes: OpcaoFiltro[],
  filtro: FiltroRelatorio,
  onLimpo: (filtro: FiltroRelatorio) => void
) {
  if (campo.tipo !== 'referencia' && campo.tipo !== 'enum') return
  if (filtro.operador !== 'igual' && filtro.operador !== 'diferente' && filtro.operador !== 'dentro') {
    return
  }
  const setValidos = new Set(opcoes.map(o => o.valor))

  if (filtro.operador === 'dentro') {
    const atuais = Array.isArray(filtro.valor) ? filtro.valor : []
    const validos = atuais.filter(v => setValidos.has(v))
    if (validos.length !== atuais.length) {
      onLimpo({ ...filtro, valor: validos })
    }
    return
  }

  if (typeof filtro.valor === 'string' && filtro.valor && !setValidos.has(filtro.valor)) {
    onLimpo({ ...filtro, valor: '' })
  }
}

export default function FiltrosCard({
  schoolId,
  pessoaId,
  entidade,
  filtros,
  onChange,
  onOpcoesCarregadas,
  onFiltrosLimpos,
  resetKey = 0,
  disabled = false,
}: Props) {
  const camposPorId = useMemo(
    () => new Map((entidade?.campos || []).map(c => [c.id, c])),
    [entidade]
  )
  const camposFiltraveis = useMemo(
    () =>
      (entidade?.campos || []).filter(
        c => c.filtrar && c.operadores.length > 0
      ),
    [entidade]
  )

  const limparDependentes = (
    lista: FiltroRelatorio[],
    campoAlteradoId: string,
    ignorarIndex?: number
  ): FiltroRelatorio[] => {
    if (!campoAlteradoId) return lista
    return lista.map((f, i) => {
      if (i === ignorarIndex) return f
      const c = camposPorId.get(f.campo)
      if (c?.opcoes?.dependeDe?.includes(campoAlteradoId)) {
        return limparValorDoFiltro(f)
      }
      return f
    })
  }

  const handleChangeFiltro = (index: number, novo: FiltroRelatorio) => {
    const anterior = filtros[index]
    const base = filtros.map((f, i) => (i === index ? novo : f))
    const camposAfetados = new Set(
      [anterior?.campo || '', novo.campo || ''].filter(Boolean)
    )
    let final = base
    for (const campoAfetado of camposAfetados) {
      final = limparDependentes(final, campoAfetado, index)
    }
    onChange(final)
  }

  const handleRemover = (index: number) => {
    const campoAlterado = filtros[index]?.campo || ''
    const semItem = filtros.filter((_, i) => i !== index)
    onChange(limparDependentes(semItem, campoAlterado))
  }

  const handleAdicionar = () => {
    onChange([...filtros, filtroVazio()])
  }

  if (!entidade) {
    return (
      <PageSection
        title="Filtros"
        description="Defina critérios para selecionar apenas os registros desejados."
      >
        <p className="text-[14px] text-muted-foreground">
          Selecione o tipo de relatório para visualizar os filtros disponíveis.
        </p>
      </PageSection>
    )
  }

  return (
    <PageSection
      title="Filtros"
      description="Adicione um ou mais filtros para selecionar os registros. As opções de um filtro se ajustam aos filtros já aplicados (por exemplo: ao escolher um ano letivo, as turmas exibidas serão apenas desse ano)."
      actions={
        <Button
          type="button"
          variant="outline"
          onClick={handleAdicionar}
          disabled={disabled}
          className="min-h-[40px] gap-2"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Adicionar filtro
        </Button>
      }
    >
      <div className="space-y-3">
        {filtros.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-[14px] text-muted-foreground">
            Nenhum filtro aplicado. Todos os registros da entidade serão considerados.
            Clique em &quot;Adicionar filtro&quot; para refinar o relatório.
          </p>
        ) : (
          filtros.map((filtro, index) => (
            <FiltroLinha
              key={`${resetKey}:${index}:${filtro.campo}`}
              schoolId={schoolId}
              pessoaId={pessoaId}
              entidade={entidade}
              filtro={filtro}
              index={index}
              todosFiltros={filtros}
              camposFiltraveis={camposFiltraveis}
              camposPorId={camposPorId}
              onChangeFiltro={handleChangeFiltro}
              onRemover={handleRemover}
              onOpcoesCarregadas={onOpcoesCarregadas}
              onFiltrosLimpos={onFiltrosLimpos}
              resetKey={resetKey}
              disabled={disabled}
            />
          ))
        )}

        {filtros.length > 0 && (
          <p className="text-[13px] text-muted-foreground">
            Todos os filtros válidos são combinados: o registro precisa atender a todos
            eles. Filtros incompletos não são aplicados.
          </p>
        )}
      </div>
    </PageSection>
  )
}
