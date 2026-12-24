'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { getDashboardFinanceiro } from '@/lib/actions/dashboard-financeiro'
import {
  FINANCEIRO_DEPENDENCIAS,
  type BlocoFinanceiro,
  type DependenciaFinanceira,
  type PeriodoReferencia,
} from '@/lib/faturamento-periodo'
import type {
  DashboardFinanceiroData,
  FiltroTipoCobranca,
} from '@/lib/faturamento-tipos'

type FiltrosInternos = {
  anoLetivoId: string | null
  periodo: PeriodoReferencia
  tipo: FiltroTipoCobranca
}

const TODOS_BLOCOS = Object.keys(FINANCEIRO_DEPENDENCIAS) as BlocoFinanceiro[]

function blocosAfetados(filtro: DependenciaFinanceira | 'todos'): BlocoFinanceiro[] {
  if (filtro === 'todos') return TODOS_BLOCOS
  return TODOS_BLOCOS.filter((bloco) => FINANCEIRO_DEPENDENCIAS[bloco].includes(filtro))
}

function gruposIniciais(): Set<BlocoFinanceiro> {
  return new Set(TODOS_BLOCOS)
}

export function useFinanceiroDashboard(params: {
  schoolId: string | null
  pessoaId: string | null
  habilitado: boolean
}) {
  const { schoolId, pessoaId, habilitado } = params
  const [anoSelecionado, setAnoSelecionado] = useState<string | null>(null)
  const [periodo, setPeriodo] = useState<PeriodoReferencia>(() => new Date().getMonth() + 1)
  const [tipo, setTipo] = useState<FiltroTipoCobranca>('todas')
  const [dados, setDados] = useState<DashboardFinanceiroData | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [atualizando, setAtualizando] = useState(false)
  const [blocosCarregando, setBlocosCarregando] = useState<Set<BlocoFinanceiro>>(new Set())
  const [tentativa, setTentativa] = useState(0)
  const seqRef = useRef(0)
  const filtrosAnterioresRef = useRef<FiltrosInternos | null>(null)
  const escolaAnteriorRef = useRef<string | null>(null)

  const recarregar = useCallback(() => setTentativa((v) => v + 1), [])

  useEffect(() => {
    if (!habilitado || !schoolId || !pessoaId) return

    const escolaMudou = escolaAnteriorRef.current !== schoolId
    if (escolaMudou) {
      escolaAnteriorRef.current = schoolId
      filtrosAnterioresRef.current = null
      setDados(null)
      setErro(null)
    }

    const atual: FiltrosInternos = { anoLetivoId: anoSelecionado, periodo, tipo }
    const anterior = filtrosAnterioresRef.current
    let filtroAlterado: DependenciaFinanceira | 'todos' = 'todos'
    if (anterior && !escolaMudou) {
      if (anterior.anoLetivoId !== atual.anoLetivoId) filtroAlterado = 'ano'
      else if (anterior.periodo !== atual.periodo) filtroAlterado = 'periodo'
      else if (anterior.tipo !== atual.tipo) filtroAlterado = 'tipo'
      else filtroAlterado = 'periodo'
    }
    filtrosAnterioresRef.current = atual

    const afetados = blocosAfetados(filtroAlterado)
    const seq = ++seqRef.current
    setAtualizando(true)
    setBlocosCarregando((prev) => {
      const proximo = escolaMudou || !anterior ? gruposIniciais() : new Set(prev)
      for (const bloco of afetados) proximo.add(bloco)
      return proximo
    })

    getDashboardFinanceiro(schoolId, pessoaId, {
      anoLetivoId: anoSelecionado || undefined,
      periodo,
      tipo,
    })
      .then((resultado) => {
        if (seq !== seqRef.current) return
        setDados(resultado)
        setErro(null)
      })
      .catch((err) => {
        if (seq !== seqRef.current) return
        setErro(
          err instanceof Error ? err.message : 'Não foi possível carregar os dados financeiros'
        )
      })
      .finally(() => {
        if (seq === seqRef.current) {
          setAtualizando(false)
          setBlocosCarregando(new Set())
        }
      })
  }, [habilitado, schoolId, pessoaId, anoSelecionado, periodo, tipo, tentativa])

  return {
    anoSelecionado,
    setAnoSelecionado,
    periodo,
    setPeriodo,
    tipo,
    setTipo,
    dados,
    erro,
    atualizando,
    blocosCarregando,
    recarregar,
    anoEfetivo: anoSelecionado || dados?.filtrosAplicados.anoLetivoId || '',
  }
}
