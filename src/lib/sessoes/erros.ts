export type CodigoErroSessao =
  | 'SESSAO_AUSENTE'
  | 'SESSAO_EXPIRADA'
  | 'SESSAO_SUBSTITUIDA'
  | 'SESSAO_ENCERRADA'
  | 'ABA_NAO_AUTORIZADA'
  | 'PERMISSAO_NEGADA'
  | 'ESCOLA_NAO_PERMITIDA'
  | 'SESSAO_PORTAL_EXPIRADA'

export class SessaoError extends Error {
  codigo: CodigoErroSessao

  constructor(codigo: CodigoErroSessao, mensagem?: string) {
    super(mensagem || mensagemDoCodigo(codigo))
    this.name = 'SessaoError'
    this.codigo = codigo
  }
}

export function mensagemDoCodigo(codigo: CodigoErroSessao): string {
  switch (codigo) {
    case 'SESSAO_AUSENTE':
      return 'Sua sessão não está ativa. Entre novamente.'
    case 'SESSAO_EXPIRADA':
      return 'Sua sessão expirou. Entre novamente.'
    case 'SESSAO_SUBSTITUIDA':
      return 'Sua sessão foi encerrada porque o acesso continuou em outro dispositivo ou guia.'
    case 'SESSAO_ENCERRADA':
      return 'Sua sessão foi encerrada. Entre novamente.'
    case 'ABA_NAO_AUTORIZADA':
      return 'Esta guia não está autorizada. Entre novamente.'
    case 'PERMISSAO_NEGADA':
      return 'Acesso negado: permissão insuficiente'
    case 'ESCOLA_NAO_PERMITIDA':
      return 'Acesso negado: escola não permitida'
    case 'SESSAO_PORTAL_EXPIRADA':
      return 'Sessão encerrada por inatividade'
  }
}

export function ehErroSessao(error: unknown): error is SessaoError {
  return error instanceof SessaoError
}
