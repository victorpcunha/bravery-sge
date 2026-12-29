'use server'

import type { FinanceiroMatriculaPainel } from '@/lib/faturamento-tipos'
import { carregarFinanceiroMatriculaRaw } from '@/lib/painel-financeiro-dados'

const RESOURCE = 'gestao-usuarios.painel-aluno'

async function validarPermissoesPainelFinanceiro(pessoaLogadaId?: string | null) {
  const { validarPermissao } = await import('./perfis')
  const pessoaId = pessoaLogadaId || ''
  const [painel, visaoGeral, cobrancas] = await Promise.all([
    validarPermissao(pessoaId, RESOURCE, 'visualizar'),
    validarPermissao(pessoaId, 'faturamento.visao-geral', 'visualizar'),
    validarPermissao(pessoaId, 'faturamento.cobrancas', 'visualizar'),
  ])

  if (!painel || (!visaoGeral && !cobrancas)) {
    throw new Error('Acesso negado: permissão insuficiente')
  }
}

export async function getFinanceiroMatriculaPainel(
  matriculaId: string,
  pessoaLogadaId?: string | null
): Promise<FinanceiroMatriculaPainel> {
  await validarPermissoesPainelFinanceiro(pessoaLogadaId)

  if (!matriculaId) throw new Error('Matrícula não encontrada')

  const carregado = await carregarFinanceiroMatriculaRaw(matriculaId)
  if (!carregado) throw new Error('Matrícula não encontrada')

  if (pessoaLogadaId) {
    const { validarEscolaDaPessoa } = await import('./perfis')
    await validarEscolaDaPessoa(pessoaLogadaId, carregado.schoolId)
  }

  return carregado.dados
}
