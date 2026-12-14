'use client'

import { useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { criarFilaSalvamento, type FilaSalvamento } from '@/lib/salvamento-fila'
import { atualizarTamanhoUniformeAluno } from '@/lib/actions/uniformes'
import {
  tamanhoCalcaValido,
  tamanhoCamisaValido,
  type GrupoTamanhoUniforme,
  type TamanhoCalca,
  type TamanhoCamisa,
} from '@/lib/uniformes'

export type AtualizacaoTamanhosAluno = {
  camisaTamanho?: TamanhoCamisa | null
  calcaTamanho?: TamanhoCalca | null
}

type ValorFila = {
  alunoId: string
  grupo: GrupoTamanhoUniforme
  tamanho: string
  tamanhoAnterior: string
}

type Params = {
  schoolId: string
  pessoaId: string
  onTamanhosAtualizados?: (alunoId: string, atualizacao: AtualizacaoTamanhosAluno) => void
  onReverterFormulario?: (
    alunoId: string,
    grupo: GrupoTamanhoUniforme,
    tamanhoAnterior: string
  ) => void
}

export function useFilaTamanhoUniforme({
  schoolId,
  pessoaId,
  onTamanhosAtualizados,
  onReverterFormulario,
}: Params) {
  const filaRef = useRef<FilaSalvamento<ValorFila> | null>(null)
  const confirmadosRef = useRef<Map<string, string>>(new Map())
  const paramsRef = useRef({
    schoolId,
    pessoaId,
    onTamanhosAtualizados,
    onReverterFormulario,
  })

  useEffect(() => {
    paramsRef.current = {
      schoolId,
      pessoaId,
      onTamanhosAtualizados,
      onReverterFormulario,
    }
  }, [schoolId, pessoaId, onTamanhosAtualizados, onReverterFormulario])

  function garantirFila(): FilaSalvamento<ValorFila> {
    if (!filaRef.current) {
      filaRef.current = criarFilaSalvamento<ValorFila>(
        async (_chave, valor) => {
          try {
            await atualizarTamanhoUniformeAluno({
              schoolId: paramsRef.current.schoolId,
              alunoId: valor.alunoId,
              grupo: valor.grupo,
              tamanho: valor.tamanho || null,
              pessoaId: paramsRef.current.pessoaId,
            })
            return { ok: true, valor }
          } catch (err) {
            return {
              ok: false,
              erro: err instanceof Error ? err.message : 'Erro ao atualizar o tamanho do aluno',
              extra: valor,
            }
          }
        },
        (chave, _geracao, resultado) => {
          if (resultado.ok) {
            confirmadosRef.current.set(chave, resultado.valor.tamanho)
            return
          }

          const valor = resultado.extra as ValorFila | undefined
          if (!valor) return

          const estado = filaRef.current?.estado(chave)
          const temPendente = Boolean(estado?.pendente)
          toast.error(resultado.erro)
          if (temPendente) return

          const tamanhoConfirmado =
            confirmadosRef.current.get(chave) ?? valor.tamanhoAnterior

          paramsRef.current.onReverterFormulario?.(
            valor.alunoId,
            valor.grupo,
            tamanhoConfirmado
          )

          const { onTamanhosAtualizados: notify } = paramsRef.current
          if (!notify) return

          if (valor.grupo === 'camisa') {
            notify(valor.alunoId, {
              camisaTamanho: tamanhoCamisaValido(tamanhoConfirmado)
                ? tamanhoConfirmado
                : null,
            })
          } else {
            notify(valor.alunoId, {
              calcaTamanho: tamanhoCalcaValido(tamanhoConfirmado)
                ? tamanhoConfirmado
                : null,
            })
          }
        }
      )
    }
    return filaRef.current
  }

  const agendar = (valor: ValorFila) => {
    const chave = `${valor.alunoId}:${valor.grupo}`
    const fila = garantirFila()
    const estado = fila.estado(chave)
    if (!estado.inFlight && !estado.pendente) {
      confirmadosRef.current.set(chave, valor.tamanhoAnterior)
    } else if (!confirmadosRef.current.has(chave)) {
      confirmadosRef.current.set(chave, valor.tamanhoAnterior)
    }
    fila.agendar(chave, valor)
  }

  const aguardarTudo = async () => {
    await filaRef.current?.aguardarTudo()
  }

  return { agendar, aguardarTudo }
}
