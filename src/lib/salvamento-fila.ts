export type ResultadoSalvamento<T> =
  | { ok: true; valor: T; extra?: unknown }
  | { ok: false; erro: string; extra?: unknown }

export type EstadoFila<T> = {
  inFlight: boolean
  pendente: { valor: T; geracao: number } | null
  geracaoConfirmada: number
}

type EstadoInterno<T> = EstadoFila<T> & {
  geracaoSeq: number
  ociosos: Array<() => void>
}

export type FilaSalvamento<T> = {
  agendar: (chave: string, valor: T) => number
  flush: (chave: string) => Promise<void>
  cancelar: (chave: string) => void
  estado: (chave: string) => EstadoFila<T>
  aguardarTudo: () => Promise<void>
}

/**
 * Fila de escrita por chave.
 *
 * Garantias:
 * - no máximo uma escrita em voo por chave;
 * - o valor enviado é sempre o último agendado (coalescência);
 * - a resposta nunca altera estado de tela: o consumidor decide pela geração.
 */
export function criarFilaSalvamento<T>(
  executor: (chave: string, valor: T, geracao: number) => Promise<ResultadoSalvamento<T>>,
  aoResultado?: (chave: string, geracao: number, resultado: ResultadoSalvamento<T>) => void
): FilaSalvamento<T> {
  const estados = new Map<string, EstadoInterno<T>>()

  const obter = (chave: string): EstadoInterno<T> => {
    let estado = estados.get(chave)
    if (!estado) {
      estado = {
        inFlight: false,
        pendente: null,
        geracaoConfirmada: 0,
        geracaoSeq: 0,
        ociosos: [],
      }
      estados.set(chave, estado)
    }
    return estado
  }

  const liberar = (estado: EstadoInterno<T>) => {
    const ociosos = estado.ociosos.splice(0)
    ociosos.forEach(resolver => resolver())
  }

  const iniciar = (chave: string) => {
    const estado = obter(chave)
    if (estado.inFlight) return
    if (!estado.pendente) {
      liberar(estado)
      return
    }

    const { valor, geracao } = estado.pendente
    estado.pendente = null
    estado.inFlight = true

    void (async () => {
      let resultado: ResultadoSalvamento<T>
      try {
        resultado = await executor(chave, valor, geracao)
      } catch (err) {
        resultado = {
          ok: false,
          erro: err instanceof Error ? err.message : 'Erro ao salvar',
        }
      }

      if (resultado.ok) {
        estado.geracaoConfirmada = Math.max(estado.geracaoConfirmada, geracao)
      }
      aoResultado?.(chave, geracao, resultado)

      estado.inFlight = false
      if (estado.pendente) iniciar(chave)
      else liberar(estado)
    })()
  }

  const flush = (chave: string): Promise<void> => {
    const estado = obter(chave)
    if (!estado.inFlight && !estado.pendente) return Promise.resolve()
    return new Promise<void>(resolve => {
      estado.ociosos.push(resolve)
      if (!estado.inFlight) iniciar(chave)
    })
  }

  return {
    agendar(chave, valor) {
      const estado = obter(chave)
      estado.geracaoSeq += 1
      const geracao = estado.geracaoSeq
      estado.pendente = { valor, geracao }
      iniciar(chave)
      return geracao
    },
    flush,
    cancelar(chave) {
      const estado = obter(chave)
      estado.pendente = null
      estado.geracaoSeq += 1
    },
    estado(chave) {
      const estado = obter(chave)
      return {
        inFlight: estado.inFlight,
        pendente: estado.pendente ? { ...estado.pendente } : null,
        geracaoConfirmada: estado.geracaoConfirmada,
      }
    },
    async aguardarTudo() {
      const chaves = [...estados.keys()]
      await Promise.all(chaves.map(chave => flush(chave)))
    },
  }
}
