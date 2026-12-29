'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { getDashboardFinanceiro } from '@/lib/actions/dashboard-financeiro'
import type { BlocoFinanceiro, PeriodoReferencia } from '@/lib/faturamento-periodo'
import type {
  DashboardFinanceiroData,
  FiltroTipoCobranca,
} from '@/lib/faturamento-tipos'

export function useFinanceiroBloco(params: {
  schoolId: string | null
  pessoaId: string | null
  habilitado: boolean
  blocos: BlocoFinanceiro[]
  periodoInicial?: PeriodoReferencia
  tipoInicial?: FiltroTipoCobranca
  /** Dados já carregados em uma única chamada inicial; evita nova busca no mount. */
  dadosIniciais?: DashboardFinanceiroData | null
}) {
  const {
    schoolId,
    pessoaId,
    habilitado,
    blocos,
    periodoInicial = 'ano',
    tipoInicial = 'todas',
    dadosIniciais = null,
  } = params

  const [anoSelecionado, setAnoSelecionado] = useState<string | null>(null)
  const [periodo, setPeriodo] = useState<PeriodoReferencia>(periodoInicial)
  const [tipo, setTipo] = useState<FiltroTipoCobranca>(tipoInicial)
  const [dados, setDados] = useState<DashboardFinanceiroData | null>(dadosIniciais)
  const pularBuscaInicialRef = useRef(Boolean(dadosIniciais))
  const [erro, setErro] = useState<string | null>(null)
  const [atualizando, setAtualizando] = useState(false)
  const [tentativa, setTentativa] = useState(0)
  const seqRef = useRef(0)
  const blocosChave = blocos.join(',')

  const recarregar = useCallback(() => setTentativa((valor) => valor + 1), [])

  useEffect(() => {
    if (!habilitado || !schoolId || !pessoaId) return
    if (pularBuscaInicialRef.current) {
      pularBuscaInicialRef.current = false
      return
    }
    let cancelado = false
    const seq = ++seqRef.current
    setAtualizando(true)

    const blocosAtuais = blocosChave.split(',') as BlocoFinanceiro[]
    getDashboardFinanceiro(schoolId, pessoaId, {
      anoLetivoId: anoSelecionado || undefined,
      periodo,
      tipo,
      blocos: blocosAtuais,
    })
      .then((resultado) => {
        if (cancelado || seq !== seqRef.current) return
        setDados(resultado)
        setErro(null)
      })
      .catch((err) => {
        if (cancelado || seq !== seqRef.current) return
        setErro(
          err instanceof Error ? err.message : 'Não foi possível carregar os dados financeiros'
        )
      })
      .finally(() => {
        if (!cancelado && seq === seqRef.current) setAtualizando(false)
      })

    return () => {
      cancelado = true
    }
  }, [habilitado, schoolId, pessoaId, anoSelecionado, periodo, tipo, tentativa, blocosChave])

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
    recarregar,
    anoEfetivo: anoSelecionado || dados?.filtrosAplicados.anoLetivoId || '',
    anosLetivos: dados?.anosLetivos || [],
  }
}
