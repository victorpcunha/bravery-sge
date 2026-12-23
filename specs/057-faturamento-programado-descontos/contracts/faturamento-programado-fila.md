# Contract: Janela de envio, estado Programada e fila Asaas

**Feature**: `057-faturamento-programado-descontos` | **Date**: 2026-12-23

Contrato de comportamento do domínio de envio/fila (módulos neutros `faturamento-calculo.ts`, `faturamento-descontos-calculo.ts`, `asaas-status.ts`, `asaas-fila.ts`, `asaas-integracao.ts`, `asaas-webhook.ts`).

## 1. Helpers puros (`faturamento-calculo.ts`)

```ts
export const DIAS_ANTECEDENCIA_ENVIO = 15

/** Data (ISO) a partir da qual a fatura pode ser enviada automaticamente: vencimento − 15 dias. */
export function dataDisponibilidadeEnvio(vencimento: string): string

/** Elegível ao envio automático: hoje >= vencimento − 15 dias (inclui vencidas). */
export function estaNaJanelaAutomatica(vencimento: string, hoje?: string): boolean

/** Pendente fora da janela: hoje < vencimento − 15 dias. */
export function estaProgramada(vencimento: string, hoje?: string): boolean
```

- Entradas `YYYY-MM-DD`; datas inválidas → `false` (mesma tolerância atual).
- `vencimento` 2026-06-10, `hoje` 2026-05-26 → `estaNaJanelaAutomatica = true` (exatamente 15 dias antes). `hoje` 2026-05-25 → `programada = true`.
- `derivarSituacaoMensalidade` e `derivarSituacaoMatricula` permanecem com a semântica atual (situação local não vira `programada`).

## 2. Estado derivado de sincronização (`asaas-status.ts`)

```ts
export type SincronizacaoAsaas =
  | 'nao_enviada' | 'programada' | 'preparando' | 'enviada'
  | 'paga' | 'estornada_chargeback' | 'erro_sincronizacao' | 'removida'

export type StatusSincronizacaoAsaas = {
  // campos atuais +
  disponivel_em: string | null // preenchido quando estado = 'programada'
}

export function derivarSincronizacaoAsaas(
  mensalidade: {
    situacao: string
    asaas_payment_id?: string | null
    asaas_status?: string | null
    invoice_url?: string | null
    sincronizado_em?: string | null
    asaas_ambiente?: string | null
    vencimento?: string | null // novo
  },
  operacaoAberta?: OperacaoAbertaSincronizacao | null,
  hoje?: string // novo, default hojeISO()
): StatusSincronizacaoAsaas
```

Precedência:
1. operação aberta em `erro` → `erro_sincronizacao`;
2. sem `asaas_payment_id` e operação aberta `enviar` pendente/processando → `preparando`;
3. `asaas_payment_id` com estorno/chargeback → `estornada_chargeback`; pago → `paga`; `DELETED` → `removida`; demais → `enviada`;
4. sem `asaas_payment_id`, sem operação aberta e `situacao='pendente'` e `estaProgramada(vencimento, hoje)` → `programada` com `disponivel_em = dataDisponibilidadeEnvio(vencimento)`, `acao_pendente = null`;
5. caso contrário → `nao_enviada`.

Rótulos: `programada` → `"Programada"`. `obterEstadosSincronizacaoAsaas` seleciona `vencimento` e passa a `derivarSincronizacaoAsaas`; call-sites de fallback preenchem `disponivel_em: null`.

## 3. Descrição das cobranças (`asaas-integracao.ts`)

```ts
export function montarPayloadCobranca(
  mensalidade: { id: string; competencia: string; valor: number; vencimento: string },
  nomes: { aluno: string; escola: string },
  customerId: string,
  hoje?: string
): PayloadEnvioCobranca
// description = `Mensalidade ${MM/AAAA} - ${escola} - ${aluno}` (sem "(vencimento original: ...)")
// dueDate = adequarVencimentoAsaas(vencimento, hoje) // nunca passado; mantém regra atual do Asaas
```

Descrição da cobrança consolidada (`faturamento-descontos-calculo.ts`):
- com desconto: `Mensalidades ${MM/AAAA inicial} a ${MM/AAAA final} - ${escola} - ${aluno} (pagamento antecipado com desconto)`
- sem desconto: `Mensalidades ${MM/AAAA inicial} a ${MM/AAAA final} - ${escola} - ${aluno}`
- truncar em 500 caracteres (limite defensivo já usado).

## 4. Fila (`asaas-fila.ts`)

### Elegibilidade
- Automático (`enfileirarCobrancasAutomaticas` sem `mensalidadeIds`): apenas mensalidades pendentes de planos ativos, responsável financeiro válido, ambiente configurado, sem cobrança ativa no ambiente e sem operação aberta, **com `estaNaJanelaAutomatica(vencimento)`**.
- Explícito (`mensalidadeIds` — antecipação/manual/portal): ignora a janela, mas rejeita `programada`? **Não**: antecipação é justamente para programada; o bloqueio de programada é do portal (`prepararFaturaPortal`), não do outbox.
- `carregarMensalidadesPorPlanos`: pré-filtro `vencimento <= hoje + 15 dias` (quando não `incluirForaDaJanela`), mantendo paginação em blocos de 1.000.

### Prioridade e colunas
- Ao inserir operação no outbox:
  - `prioridade = 0` para envio explícito manual/antecipação (`origem='manual' | 'manual_antecipada' | 'antecipada'`);
  - `prioridade = 1` para `origem='automatica'` com `vencimento >= primeiroDiaDoMesCorrente(hoje)`;
  - `prioridade = 2` para `origem='automatica'` com `vencimento < primeiroDiaDoMesCorrente(hoje)`;
  - `vencimento` = vencimento da mensalidade/grupo;
  - `cobranca_antecipada_id` para operações de grupo (sem `mensalidade_id`).
- Seleção de candidatas (`selecionarCandidatas`): pendentes ordenadas por `prioridade ASC, vencimento ASC, created_at ASC`; aplicar teto `LIMITE_VENCIDAS_ANTIGAS_POR_CICLO = 5` para `prioridade = 2` no ciclo; depois anexar elegíveis em `erro` (backoff/teto atuais) e `processando` stale.
- `processarFilaAsaas({ schoolId?, limiteItens?, orcamentoMs?, apenasMensalidadeId?, origemAuditoria? })`: default `limiteItens = 5`, `orcamentoMs = 12000` (oportunista); máximo 50 / 60000. Cron `/api/cron/asaas`: `limiteItens = 30`, `orcamentoMs = 50000` (`maxDuration = 60` já existente). `/api/asaas/fila` (oportunista) mantém 5/12000; cliente continua encadeando até 3 ciclos.

### Operações de grupo
- `enfileirarOperacaoAsaas` aceita `cobrancaAntecipadaId?`, `prioridade?`, `vencimento?` e ações `enviar_antecipada`/`cancelar_antecipada`.
- `executarEnvioAntecipada`:
  1. carrega grupo + mensalidades vinculadas; exige grupo `pendente`/`preparando`/`erro` e todas as mensalidades pendentes (se alguma paga/cancelada, falha com motivo acionável);
  2. garante cliente Asaas do responsável financeiro do plano/aluno (reuso `garantirClienteAsaas`);
  3. reconcilia por `externalReference = grupo.id`; se existir cobrança ativa, reutiliza;
  4. cria `POST /payments` com `billingType='UNDEFINED'`, `value=Number(grupo.valor_final)`, `dueDate=adequarVencimentoAsaas(grupo.vencimento, hoje)`, `description` consolidada, `externalReference=grupo.id`;
  5. atualiza grupo (`situacao='enviada'`, `asaas_payment_id`, `asaas_status`, `invoice_url`, `asaas_billing_type`, `ambiente`, `sincronizado_em`, `erro=null`) e conclui operação; audita `cobranca_antecipada_enviada` (criar/editar).
  6. falha: operação `erro` (tentativas+1, backoff/teto), grupo `situacao='erro'`, `erro` sanitizado; nada é perdido; reprocessamento reabre.
- `executarCancelamentoAntecipada`: carrega grupo; se `paga` → erro; se tem `asaas_payment_id` com status que permite cancelar → `DELETE /payments/{id}`; atualiza grupo `situacao='cancelada'`, `asaas_status='DELETED'`, `sincronizado_em`; conclui operação; audita.
- `executarOperacaoAsaas` (sucesso de `enviar_antecipada`) encerra operações `erro` antigas do mesmo grupo/ação/ambiente.

## 5. Webhook (`asaas-webhook.ts`)

- Lookup em ordem: (1) grupo por `asaas_payment_id = paymentId` ou `id = externalReference`; (2) mensalidade por `asaas_payment_id`; (3) mensalidade por `externalReference`. Evento encontrado em grupo é processado uma única vez por `asaas_event_id` (idempotência atual).
- Evento de grupo:
  - status pago (`RECEIVED`, `CONFIRMED`, `RECEIVED_IN_CASH`): atualiza grupo (`situacao='paga'`, `asaas_status`, `invoice_url`, `asaas_billing_type`, `sincronizado_em`) e, para cada mensalidade vinculada com `situacao <> 'pago'`, grava `situacao='pago'`, `pago_em = escolherDataPagamento(payment, hoje)`, `forma_baixa='Asaas'`, `baixa_por=null`, `asaas_status` do grupo/status, `invoice_url` do grupo; nunca regride mês pago; audita (`cobranca_antecipada_paga`).
  - `PAYMENT_DELETED`/removida: grupo `situacao='cancelada'`, `asaas_status='DELETED'`; desvincula mensalidades (`cobranca_antecipada_id = null`) mantendo-as pendentes com valores finais; audita.
  - estorno/chargeback: grupo e mensalidades recebem `asaas_status` problemático; mantém histórico local; gera pendência/erro visível (mesma regra da spec 055).
  - outros status operacionais (`OVERDUE`, `PENDING`, etc.): atualiza `asaas_status` no grupo (e nas mensalidades vinculadas enquanto pendentes).
- Evento de mensalidade individual: fluxo atual inalterado.

## 6. Gatilhos e limites

- `enfileirarCobrancasAutomaticas` continua chamado após gerar planos/matrículas/configuração/responsável/plano atualizado; agora só enfileira a janela.
- Varredura (`varreduraEmissoesPendentes`) varre planos ativos e enfileira a janela (incluindo vencidas antigas com prioridade 2); não envia nada ao provedor.
- Disparos oportunistas (`/api/asaas/fila`, telas de Faturamento) e cron (`/api/cron/asaas`) inalterados em rota/autenticação; apenas ordem e limites internos ajustados.
- Nenhuma leitura de tela (Cobranças/Visão Geral/Configuração/Portal) chama o Asaas.
