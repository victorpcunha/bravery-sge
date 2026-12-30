'use client'

import { createElement } from 'react'
import {
  getEscolaRelatorio,
  getPaginaExportacaoRelatorio,
} from '@/lib/actions/relatorios'
import type { FiltroDescrito } from '@/lib/relatorios/formato'
import {
  LIMITE_EXPORTACAO_RELATORIO,
  TAMANHO_BLOCO_EXPORTACAO,
  type ColunaResolvida,
  type ConfigRelatorio,
  type EntidadePublica,
  type LinhaRelatorio,
} from '@/lib/relatorios/tipos'

export type ResultadoExportacaoPdf = {
  total: number
  exibidas: number
  cortado: boolean
}

export async function exportarRelatorioPdf(input: {
  schoolId: string
  pessoaId?: string | null
  entidade: EntidadePublica
  config: ConfigRelatorio
  filtrosAplicados: FiltroDescrito[]
}): Promise<ResultadoExportacaoPdf> {
  const colunas: ColunaResolvida[] = input.config.colunas
    .map(campoId => {
      const campo = input.entidade.campos.find(c => c.id === campoId)
      if (!campo) return null
      return { campo: campo.id, rotulo: campo.rotulo, tipo: campo.tipo }
    })
    .filter((c): c is ColunaResolvida => c !== null)

  if (colunas.length === 0) {
    throw new Error('Selecione ao menos uma coluna para gerar o relatório.')
  }

  const campoAgrupamento = input.config.agrupamento
    ? input.entidade.campos.find(c => c.id === input.config.agrupamento)
    : null
  const colunasExibidas =
    campoAgrupamento && !input.config.exibirColunaAgrupamento
      ? colunas.filter(c => c.campo !== campoAgrupamento.id)
      : colunas

  // Abre a aba sincronamente, antes de qualquer await, para não ser bloqueada pelo navegador.
  const janela = window.open('', '_blank')
  if (!janela) {
    throw new Error(
      'O navegador bloqueou a abertura da nova guia. Permita pop-ups para este site e tente novamente.'
    )
  }
  try {
    janela.opener = null
  } catch {
    // ignorado
  }
  try {
    janela.document.open()
    janela.document.write(
      '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">' +
        '<title>Gerando relatório...</title></head>' +
        '<body style="font-family: sans-serif; padding: 24px;">' +
        'Gerando relatório…</body></html>'
    )
    janela.document.close()
  } catch {
    // alguns navegadores não permitem escrever em about:blank; segue o fluxo
  }

  try {
    const [escola, primeira] = await Promise.all([
      getEscolaRelatorio(input.schoolId, input.pessoaId ?? null),
      getPaginaExportacaoRelatorio({
        schoolId: input.schoolId,
        config: input.config,
        offset: 0,
        limite: TAMANHO_BLOCO_EXPORTACAO,
        pessoaId: input.pessoaId ?? null,
      }),
    ])

    const total = primeira.total
    const limiteEfetivo = Math.min(
      LIMITE_EXPORTACAO_RELATORIO,
      primeira.limiteExportacao || LIMITE_EXPORTACAO_RELATORIO,
      total
    )
    let linhas: LinhaRelatorio[] = [...primeira.linhas]

    while (linhas.length < limiteEfetivo) {
      const pagina = await getPaginaExportacaoRelatorio({
        schoolId: input.schoolId,
        config: input.config,
        offset: linhas.length,
        limite: TAMANHO_BLOCO_EXPORTACAO,
        pessoaId: input.pessoaId ?? null,
      })
      if (pagina.linhas.length === 0) break
      linhas = linhas.concat(pagina.linhas)
      if (pagina.linhas.length < TAMANHO_BLOCO_EXPORTACAO) break
    }
    if (linhas.length > limiteEfetivo) linhas = linhas.slice(0, limiteEfetivo)

    const cortado = total > LIMITE_EXPORTACAO_RELATORIO

    const [{ pdf }, modulo] = await Promise.all([
      import('@react-pdf/renderer'),
      import('./relatorio-customizado-pdf'),
    ])

    const documento = {
      titulo: `Relatório — ${input.entidade.nome}`,
      entidadeNome: input.entidade.nome,
      escola,
      dataEmissao: '',
      colunas: colunasExibidas,
      filtrosAplicados: input.filtrosAplicados,
      agrupamento: campoAgrupamento
        ? { campo: campoAgrupamento.id, rotulo: campoAgrupamento.rotulo }
        : null,
      linhas,
      totalRegistros: total,
      cortado,
      limiteExportacao: LIMITE_EXPORTACAO_RELATORIO,
    }

    const elemento = createElement(modulo.RelatorioCustomizadoPdf, { documento })
    const blob = await pdf(elemento as unknown as Parameters<typeof pdf>[0]).toBlob()
    const url = URL.createObjectURL(blob)

    try {
      janela.location.replace(url)
    } catch {
      janela.location.href = url
    }
    window.setTimeout(() => URL.revokeObjectURL(url), 60000)

    return { total, exibidas: linhas.length, cortado }
  } catch (err) {
    try {
      janela.close()
    } catch {
      // ignorado
    }
    throw err
  }
}
