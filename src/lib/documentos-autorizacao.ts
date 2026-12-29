import { AsyncLocalStorage } from 'node:async_hooks'

/**
 * Contexto de autorização para o motor de documentos.
 *
 * As Server Actions do motor (documentos/boletim/histórico) validam a
 * permissão interna via `validarPermissaoEstrita` (sessão interna + perfis).
 * O Portal do Responsável não possui sessão interna: ele autoriza pelo
 * vínculo responsável↔aluno em `validarVinculoPortal`. Para que o wrapper do
 * Portal possa chamar o motor sem expor um parâmetro de bypass ao cliente,
 * a autorização é propagada apenas no contexto assíncrono do servidor.
 */
const autorizacaoPortal = new AsyncLocalStorage<boolean>()

export function comAutorizacaoPortalDocumentos<T>(fn: () => Promise<T>): Promise<T> {
  return autorizacaoPortal.run(true, fn)
}

export function temAutorizacaoPortalDocumentos(): boolean {
  return autorizacaoPortal.getStore() === true
}
