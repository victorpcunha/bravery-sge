# Contracts — Integração Asaas (API v3) e Webhook (spec 055)

Base URL: `https://api-sandbox.asaas.com/v3` (variável `ASAAS_BASE_URL`; produção no futuro `https://api.asaas.com/v3`).
Autenticação (todas as chamadas server-side, nunca no client):
```
Content-Type: application/json
User-Agent: bravery-sge
access_token: <ASAAS_API_KEY>
```
Config resolvida por `obterConfigAsaas(schoolId)` (env nesta entrega; extensível para credenciais por escola no Modelo B):
- `ASAAS_BASE_URL` (padrão sandbox)
- `ASAAS_API_KEY` (prefixo `$aact_hmlg_` em Sandbox; `$aact_prod_` em Produção)
- `ASAAS_WEBHOOK_TOKEN` (token definido também no Asaas como `authToken`; chega no header `asaas-access-token`)

## 1. Endpoints Asaas utilizados

### 1.1 Criar cliente — `POST /v3/customers`
Request (campos conforme disponibilidade cadastral):
```json
{
  "name": "Maria da Silva",
  "cpfCnpj": "12345678901",
  "email": "maria@example.com",
  "mobilePhone": "11999998888",
  "phone": "1133334444",
  "address": "Rua Exemplo",
  "addressNumber": "123",
  "complement": "Apto 4",
  "province": "Centro",
  "postalCode": "01001000",
  "externalReference": "<school_id>:<pessoa_id>"
}
```
Response `200`: `{ id: "cus_...", name, cpfCnpj, ... }` → salvar `faturamento_asaas_clientes.asaas_customer_id`.
Erros: `400 { errors: [{ code, description }] }`, `401 invalid_access_token/invalid_environment/...`.
Obrigatórios: `name`, `cpfCnpj`. A API permite duplicidade → reconciliar antes de repetir (lista por `cpfCnpj`/`externalReference`).

### 1.2 Criar cobrança — `POST /v3/payments`
Request:
```json
{
  "customer": "cus_000005219613",
  "billingType": "UNDEFINED",
  "value": 450.00,
  "dueDate": "2026-08-10",
  "description": "Mensalidade 08/2026 - Escola Exemplo - Joao da Silva",
  "externalReference": "<faturamento_mensalidades.id>"
}
```
Response `200` (campos relevantes):
`{ id: "pay_...", customer, status: "PENDING", billingType: "UNDEFINED", value, dueDate, invoiceUrl, bankSlipUrl?, pixTransaction?, externalReference, deleted: false, ... }`
Persistir em `faturamento_mensalidades`: `asaas_payment_id = id`, `asaas_status = status`, `invoice_url = invoiceUrl`, `asaas_billing_type = 'UNDEFINED'`, `asaas_ambiente = ambiente`, `sincronizado_em = now()`.
Sem `installmentCount`/`installmentValue` (parcelamento fora do escopo); sem dados de cartão.

### 1.3 Atualizar cobrança — `PUT /v3/payments/{id}`
Request (billingType/value/dueDate obrigatórios):
```json
{
  "billingType": "UNDEFINED",
  "value": 480.00,
  "dueDate": "2026-08-15",
  "description": "Mensalidade 08/2026 - Escola Exemplo - Joao da Silva"
}
```
Permitido enquanto cobrança aguardando pagamento/vencida; não alterar cobrança paga/estornada. Response `200` com objeto payment atualizado (`invoiceUrl`, `status`, etc.) → atualizar campos locais/`sincronizado_em`.

### 1.4 Excluir/cancelar cobrança — `DELETE /v3/payments/{id}`
Response `200`: `{ "deleted": true, "id": "pay_..." }`. Atualizar `asaas_status = 'DELETED'`, `sincronizado_em = now()`. Não representa estorno; não usar para cobrança paga.

### 1.5 Consulta/reconciliação — `GET /v3/payments?externalReference=<id>`
Usada antes de reenviar quando há suspeita de timeout/criação inconclusiva ou operação pendente: se retornar cobrança com `externalReference` da mensalidade, adotar os dados (`id`, `status`, `invoiceUrl`...) em vez de criar outra.

## 2. Webhook receptor — `POST /api/webhooks/asaas`

Arquivo: `src/app/api/webhooks/asaas/route.ts` (`runtime = 'nodejs'`, `dynamic = 'force-dynamic'`).

Request do Asaas:
- Headers: `asaas-access-token: <ASAAS_WEBHOOK_TOKEN>`, `Content-Type: application/json`.
- Body (formato típico):
```json
{
  "id": "evt_0000000000000000",
  "event": "PAYMENT_RECEIVED",
  "payment": {
    "id": "pay_123",
    "customer": "cus_123",
    "status": "RECEIVED",
    "value": 450.00,
    "dueDate": "2026-08-10",
    "paymentDate": "2026-08-08",
    "clientPaymentDate": "2026-08-08",
    "billingType": "PIX",
    "invoiceUrl": "https://...",
    "externalReference": "<faturamento_mensalidades.id>"
  }
}
```

Comportamento do endpoint:

| Situação | Resposta | Efeito |
|---|---|---|
| Token ausente/incorreto | `401` | Nada persiste |
| `ASAAS_WEBHOOK_TOKEN` não configurado | `503` | Nada persiste; loga aviso server-side (sem segredo) |
| JSON inválido / sem `id` | `400` | Nada persiste |
| Evento novo | `200 { received: true }` | Insere em `faturamento_asaas_eventos_webhook` (`situacao='recebido'`) e processa via `after()` (`processarEventoWebhookAsaas(eventoId)`) |
| Evento duplicado já `processado`/`ignorado` | `200 { received: true, duplicate: true }` | Não processa de novo |
| Evento duplicado em `erro` (ou `recebido` não processado) | `200 { received: true, reprocessando: true }` | Reabre (`situacao='recebido'`, `erro=NULL`, `processado_em=NULL`) e agenda `after()` novamente — retomada sem perda |
| Falha ao persistir evento | `500` | Asaas reenvia (retentativas) |

Eventos de cobrança relevantes: `PAYMENT_CREATED`, `PAYMENT_UPDATED`, `PAYMENT_CONFIRMED`, `PAYMENT_RECEIVED`, `PAYMENT_RECEIVED_IN_CASH`, `PAYMENT_OVERDUE`, `PAYMENT_DELETED`, `PAYMENT_REFUNDED`, `PAYMENT_REFUND_REQUESTED`, `PAYMENT_REFUND_IN_PROGRESS`, `PAYMENT_CHARGEBACK_REQUESTED`, `PAYMENT_CHARGEBACK_DISPUTE`, `PAYMENT_AWAITING_CHARGEBACK_REVERSAL`, `PAYMENT_AWAITING_RISK_ANALYSIS`. Eventos não relacionados/desconhecidos: persistidos e marcados `ignorado` com motivo, resposta 200.

Processamento (`src/lib/asaas-webhook.ts` → `processarEventoWebhookAsaas(eventoId, { forcar? })`):
- Correlaciona por `asaas_payment_id` ou `payment.externalReference = mensalidade.id`; ao correlacionar, grava `school_id` do plano/matrícula no evento.
- Persiste `asaas_status`/`sincronizado_em` e, em pagamento confirmado/recebido/caixa, atualiza `situacao='pago'`, `pago_em`, `forma_baixa='Asaas'` (sem sobrescrever `observacao`); nunca regride `pago`.
- Marca evento `processado`/`ignorado`/`erro` com `processado_em`/`erro` sanitizado; audita como sistema (`pessoa_id = null`).
- Falha no processamento deixa o evento em `erro`; pode ser reaberto pela reentrega do Asaas ou manualmente via `reprocessarEventoWebhookAsaas(eventoId, pessoaId)` (action em `faturamento-asaas.ts`: permissão `faturamento.cobrancas` `editar`, escola derivada de `school_id`/mensalidade, eventos sem escola exigem superadmin; audita com o usuário). `listarEventosWebhookComErro(schoolId, pessoaId?)` alimenta o dialog de pendências de sincronização.

## 3. Mapeamento de status (resumo — detalhe em `research.md` R10)

| Asaas | Domínio local |
|---|---|
| `RECEIVED` / `CONFIRMED` / `RECEIVED_IN_CASH` | `situacao = 'pago'` (+ `pago_em`, `forma_baixa='Asaas'`), exceto se já pago → só atualiza `asaas_status`/`sincronizado_em` |
| `PENDING` / `OVERDUE` / `AWAITING_RISK_ANALYSIS` / `DUNNING_*` | Mantém `situacao`; atualiza `asaas_status`/`sincronizado_em` (nunca regride `pago`) |
| `REFUNDED` / `REFUND_REQUESTED` / `REFUND_IN_PROGRESS` / `CHARGEBACK_*` | Mantém `pago`/histórico; `asaas_status` problemático; estado exibido "Estornada/Chargeback" + pendência |
| `PAYMENT_DELETED` / `deleted: true` | `asaas_status='DELETED'`; se pendente local, exibe "Removida no Asaas" e permite reenvio |

## 4. Regras de erro e segurança

- Erros do Asaas (`{ errors: [{ code, description }] }`) são normalizados em `AsaasApiError` (`status`, `code`, `description`); a mensagem exibida ao usuário usa descrição amigável + próximo passo, nunca a chave nem payload sensível.
- Timeout de conexão: `AbortSignal.timeout(15000)`; em envio de cobrança, reconciliar por `externalReference` antes de repetir; em qualquer caso, registrar operação em `erro` com motivo e permitir reprocessamento.
- Nenhum log com `access_token`, `ASAAS_API_KEY` ou payload contendo dados pessoais completos; logs apenas IDs e códigos.
- Webhook: validação de token em tempo constante; nunca confiar no corpo sem validar o header; payload persistido integralmente (JSONB) para auditoria/diagnóstico; reprocessamento manual e reentrega de evento em `erro` não duplicam efeitos.
- `User-Agent: bravery-sge` obrigatório em todas as chamadas (contas raiz criadas a partir de 13/06/2024).
- Auditoria: criação/reuso de cliente e criação/atualização/cancelamento de cobrança são auditados em `Faturamento` (individual ou agregado no lote), sem expor `access_token` ou payload sensível.
