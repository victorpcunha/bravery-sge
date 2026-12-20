// Client HTTP server-only do Asaas (spec 055).
// NUNCA importar em componentes client; a chave vive apenas em variável de ambiente do servidor.

export type AsaasAmbiente = 'sandbox' | 'producao'

export type AsaasConfig = {
  ambiente: AsaasAmbiente
  baseUrl: string
  apiKey: string
  webhookToken: string
}

export class AsaasApiError extends Error {
  status: number
  code: string
  description: string

  constructor(status: number, code: string, description: string) {
    super(description || 'Erro na comunicação com o Asaas')
    this.name = 'AsaasApiError'
    this.status = status
    this.code = code
    this.description = description
  }
}

const TIMEOUT_MS = 15000
const USER_AGENT = 'bravery-sge'

function derivarAmbiente(baseUrl: string): AsaasAmbiente {
  return /sandbox/i.test(baseUrl) ? 'sandbox' : 'producao'
}

/**
 * Resolve a configuração do provedor por escola.
 * Nesta entrega (Modelo A) usa variáveis de ambiente globais; a assinatura por escola
 * mantém o ponto único para futura tabela de credenciais/subcontas (Modelo B).
 */
export function obterConfigAsaas(schoolId?: string | null): AsaasConfig {
  void schoolId
  const baseUrl = (process.env.ASAAS_BASE_URL || 'https://api-sandbox.asaas.com/v3')
    .trim()
    .replace(/\/+$/, '')
  const apiKey = (process.env.ASAAS_API_KEY || '').trim()
  if (!apiKey) {
    throw new Error('Integração Asaas não configurada: defina ASAAS_API_KEY no servidor')
  }
  const webhookToken = (process.env.ASAAS_WEBHOOK_TOKEN || '').trim()
  return {
    ambiente: derivarAmbiente(baseUrl),
    baseUrl,
    apiKey,
    webhookToken,
  }
}

export function obterWebhookTokenAsaas(): string {
  return (process.env.ASAAS_WEBHOOK_TOKEN || '').trim()
}

type AsaasErrorBody = {
  errors?: Array<{ code?: string; description?: string }>
}

async function asaasRequest<T>(
  config: AsaasConfig,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  body?: unknown
): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${config.baseUrl}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': USER_AGENT,
        access_token: config.apiKey,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: 'no-store',
    })
  } catch (err) {
    const abortada =
      err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')
    throw new AsaasApiError(
      0,
      abortada ? 'timeout' : 'network_error',
      abortada
        ? 'Tempo esgotado ao comunicar com o Asaas'
        : 'Não foi possível conectar ao Asaas'
    )
  }

  const texto = await response.text()
  let json: unknown = null
  try {
    json = texto ? JSON.parse(texto) : null
  } catch {
    json = null
  }

  if (!response.ok) {
    const erro = (json as AsaasErrorBody | null)?.errors?.[0]
    throw new AsaasApiError(
      response.status,
      erro?.code || `http_${response.status}`,
      erro?.description || `Asaas retornou HTTP ${response.status}`
    )
  }

  return json as T
}

/** Mensagem amigável e sanitizada para exibir ao usuário (sem chave/stack). */
export function mensagemErroAsaas(err: unknown): string {
  if (err instanceof AsaasApiError) {
    if (err.code === 'timeout') return 'Tempo esgotado ao comunicar com o Asaas — tente novamente'
    if (err.code === 'network_error') return 'Não foi possível conectar ao Asaas — verifique a rede e tente novamente'
    if (err.status === 401) return 'Credenciais do Asaas inválidas para o ambiente configurado'
    return err.description || 'Erro ao comunicar com o Asaas'
  }
  if (err instanceof Error) return err.message
  return 'Erro ao comunicar com o Asaas'
}

// ---------------------------------------------------------------------------
// Tipos e endpoints
// ---------------------------------------------------------------------------

export type AsaasCustomerPayload = {
  name: string
  cpfCnpj: string
  email?: string | null
  phone?: string | null
  mobilePhone?: string | null
  address?: string | null
  addressNumber?: string | null
  complement?: string | null
  province?: string | null
  postalCode?: string | null
  externalReference?: string | null
  notificationDisabled?: boolean
}

export type AsaasCustomer = {
  id: string
  name?: string
  cpfCnpj?: string
  email?: string
  externalReference?: string
  deleted?: boolean
}

export type AsaasPaymentPayload = {
  customer: string
  billingType: string
  value: number
  dueDate: string
  description?: string
  externalReference?: string
}

export type AsaasPaymentUpdatePayload = {
  billingType: string
  value: number
  dueDate: string
  description?: string
}

export type AsaasPayment = {
  id: string
  customer?: string
  status?: string
  billingType?: string
  value?: number
  dueDate?: string
  paymentDate?: string | null
  clientPaymentDate?: string | null
  invoiceUrl?: string | null
  bankSlipUrl?: string | null
  externalReference?: string | null
  deleted?: boolean
}

export type AsaasPaymentListResponse = {
  data?: AsaasPayment[]
  totalCount?: number
}

export type AsaasCustomerListResponse = {
  data?: AsaasCustomer[]
  totalCount?: number
}

export async function criarClienteAsaas(
  config: AsaasConfig,
  payload: AsaasCustomerPayload
): Promise<AsaasCustomer> {
  return asaasRequest<AsaasCustomer>(config, 'POST', '/customers', payload)
}

export async function atualizarClienteAsaas(
  config: AsaasConfig,
  customerId: string,
  payload: Partial<AsaasCustomerPayload>
): Promise<AsaasCustomer> {
  return asaasRequest<AsaasCustomer>(
    config,
    'PUT',
    `/customers/${encodeURIComponent(customerId)}`,
    payload
  )
}

export async function listarClientesAsaas(
  config: AsaasConfig,
  filtros: { cpfCnpj?: string; externalReference?: string }
): Promise<AsaasCustomer[]> {
  const params = new URLSearchParams()
  if (filtros.cpfCnpj) params.set('cpfCnpj', filtros.cpfCnpj)
  if (filtros.externalReference) params.set('externalReference', filtros.externalReference)
  params.set('limit', '5')
  const res = await asaasRequest<AsaasCustomerListResponse>(
    config,
    'GET',
    `/customers?${params.toString()}`
  )
  return res?.data || []
}

export async function criarCobrancaAsaas(
  config: AsaasConfig,
  payload: AsaasPaymentPayload
): Promise<AsaasPayment> {
  return asaasRequest<AsaasPayment>(config, 'POST', '/payments', payload)
}

export async function atualizarCobrancaAsaas(
  config: AsaasConfig,
  paymentId: string,
  payload: AsaasPaymentUpdatePayload
): Promise<AsaasPayment> {
  return asaasRequest<AsaasPayment>(
    config,
    'PUT',
    `/payments/${encodeURIComponent(paymentId)}`,
    payload
  )
}

export async function cancelarCobrancaAsaas(
  config: AsaasConfig,
  paymentId: string
): Promise<{ deleted?: boolean; id?: string }> {
  return asaasRequest<{ deleted?: boolean; id?: string }>(
    config,
    'DELETE',
    `/payments/${encodeURIComponent(paymentId)}`
  )
}

export async function buscarCobrancasPorExternalReference(
  config: AsaasConfig,
  externalReference: string
): Promise<AsaasPayment[]> {
  const params = new URLSearchParams()
  params.set('externalReference', externalReference)
  params.set('limit', '5')
  const res = await asaasRequest<AsaasPaymentListResponse>(
    config,
    'GET',
    `/payments?${params.toString()}`
  )
  return res?.data || []
}
