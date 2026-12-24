export const COOKIE_SESSAO_INTERNA = 'sge_sid'
export const HEADER_ABA_INTERNA = 'x-sge-aba'
export const CHAVE_ABA_TOKEN = 'sge.aba.token'
export const CHAVE_ABA_ID = 'sge.aba.id'
export const CHAVE_MOTIVO_SESSAO = 'sge.sessao.motivo'
export const CANAL_SESSAO_INTERNA = 'sge-sessao'

export const PRESENCA_HEARTBEAT_MS = 25_000
export const PRESENCA_VERIFICACAO_MS = 5_000
export const PRESENCA_TTL_SEGUNDOS = 120
export const FECHAMENTO_GUIA_SEGUNDOS = 5
export const CONFIRMACAO_LOGIN_SEGUNDOS = 120

export const COOKIE_SESSAO_PORTAL = 'sge_portal_sid'
export const CANAL_SESSAO_PORTAL = 'sge-portal-sessao'
export const PORTAL_INATIVIDADE_MINUTOS = 60
export const PORTAL_AVISO_MINUTOS = 30

export type StatusSessaoInterna = 'ativa' | 'substituida' | 'encerrada' | 'expirada' | 'ausente'
export type StatusSessaoPortal = 'ativa' | 'expirada' | 'encerrada' | 'ausente'
export type MotivoSessaoEncerrada =
  | 'logout'
  | 'fechamento_guia'
  | 'substituicao'
  | 'presenca_expirada'
  | 'logout_forcado'
