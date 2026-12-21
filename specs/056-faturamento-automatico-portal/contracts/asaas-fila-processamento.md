# Contract: Fila e Processamento Automático de Cobranças Asaas

**Feature**: `056-faturamento-automatico-portal` | **Date**: 2026-12-20

Contrato do enfileiramento automático, worker de processamento em segundo plano e endpoint de cron que drena `faturamento_asaas_operacoes`.

## 1. Elegibilidade para enfileirar `enviar`

Uma mensalidade é elegível quando:
- `plano.situacao = 'ativo'`;
- `mensalidade.situacao = 'pendente'`;
- `mensalidade.asaas_payment_id` ausente ou, se presente, `DELETED` no ambiente atual (reconciliação/reenvio permitido);
- não existe operação aberta (`pendente`/`processando`) para `(mensalidade_id, acao='enviar', ambiente)`;
- ambiente resolvido por `obterConfigAsaas(plano.school_id).ambiente`;
- responsável financeiro válido (`obterResponsavelFinanceiroAtivo` + `validarResponsavelParaCobranca`) — se inválido, não enfileira e permanece pendência na gestão;
- para varredura automática em segundo plano: `vencimento <= último dia do mês corrente` (vencidas + mês corrente). Futuras entram via `prepararFaturaPortal` (sob demanda) ou quando alcançarem a janela.

Janela de vencimento e último dia do mês são calculados com helpers de data local puros (`faturamento-calculo.ts`), testáveis.

Payload mínimo da operação:

```json
{
  "mensalidade_id": "<uuid>",
  "plano_id": "<uuid>",
  "aluno_nome": "<nome>",
  "valor": 450,
  "vencimento": "YYYY-MM-DD",
  "origem": "automatica"
}
```

Operações manuais/exceção existentes permanecem com payload atual (sem `origem` ou com valor próprio).

## 2. Enfileiramento em lote (`src/lib/asaas-fila.ts`)

```ts
enfileirarCobrancasAutomaticas(escopo: {
  schoolId?: string
  anoLetivoId?: string
  matriculaIds?: string[]
  planoIds?: string[]
  mensalidadeIds?: string[]
}): Promise<{ enfileiradas: number; ignoradas: number }>
```

- Consultas em chunks (≤200 ids) para respeitar limite de URL do PostgREST.
- Evita duplicidade: filtra operações abertas existentes; conflitos do índice único parcial `uq_fat_asaas_ops_aberta` são tratados como reaproveitamento, sem erro fatal.
- Insere em lotes (≤200 registros) via Supabase admin; nunca chama o Asaas.
- Auditoria agregada em `Faturamento` com contagem e escopo (`operacao: 'enfileiramento_automatico'`).

## 3. Worker (`src/lib/asaas-fila.ts`)

```ts
processarFilaAsaas(opts: {
  schoolId?: string
  limiteItens?: number
  orcamentoMs?: number
  apenasMensalidadeId?: string
}): Promise<{
  processadas: number
  sucesso: number
  falhas: number
  restantes: number
}>
```

- **Seleção**: operações `situacao='pendente'` ou (`situacao='erro'` com `payload->>'origem' = 'automatica'` e `tentativas < MAX_TENTATIVAS` e `updated_at` anterior ao backoff), ordenadas por `created_at`/`updated_at`; opcionalmente filtradas por escola/mensalidade. Usar o índice `idx_fat_asaas_ops_fila`.
- **Claim condicional**: antes de executar cada item, update condicional para `situacao='processando'` onde `id = ...` e `situacao` ainda é a esperada (e `updated_at` compatível); só quem atualizou processa. Itens `processando` com `updated_at` além do limite de stale (ex.: > 5 min) podem ser reivindicados como retomada.
- **Execução**: chama `executarOperacaoAsaas(operacao, pessoaId_null)` existente, que já aplica lock por mensalidade (`asaas_lock_em`), reconciliação por `externalReference`, criação/reuso de cliente, persistência dos campos `asaas_*`/`invoice_url`/`sincronizado_em`, conclusão/erro e auditoria individual.
- **Orçamento**: processa no máximo `limiteItens` (default 5) e para antes de exceder `orcamentoMs` (default ~10–15 s) — verificado antes de iniciar cada item; itens restantes permanecem `pendente`/`erro` para o próximo ciclo.
- **Retry/backoff**: após falha, operação fica `erro` com `erro` sanitizado e `tentativas+1`; backoff por `updated_at` (ex.: 1 min, 5 min, 30 min, 2 h, 6 h) até `MAX_TENTATIVAS = 5`; após o teto, permanece `erro` visível para reprocessamento manual (`reprocessarSincronizacaoAsaas`/`reprocessarOperacoesPendentesAsaas`). Erros estruturais (ex.: credenciais inválidas, responsável inválido) podem ter backoff maior/parada; não geram retry infinito.
- **Idempotência/concorrência**: claim + lock + unique parcial + reconciliação garantem no máximo uma cobrança externa ativa por mensalidade/ambiente; execuções concorrentes não duplicam.
- **Limpeza**: sucesso de uma operação encerra erros antigos da mesma mensalidade/ação/ambiente (comportamento já existente da spec 055).
- **Varredura** (`varreduraEmissoesPendentes({ schoolId?, limite? })`): enfileira mensalidades pendentes elegíveis na janela (planos ativos) que ainda não tenham cobrança/operação, em quantidade limitada por ciclo; resolve backfill de planos antigos e retomadas após falhas/implantação.

## 4. Disparo da fila

### 4.1 Cron endpoint (`src/app/api/cron/asaas/route.ts`)

- Métodos: `GET` (Vercel Cron) e `POST` (chamada manual/ferramenta).
- Autenticação: exige variável `CRON_SECRET` configurada no ambiente; aceita `Authorization: Bearer <CRON_SECRET>` (header padrão da Vercel Cron) ou `x-cron-secret: <CRON_SECRET>`; comparação em tempo constante (padrão `timingSafeEqual` usado no webhook).
  - Sem `CRON_SECRET` configurado → `503 { error: 'Cron não configurado' }`.
  - Token ausente/inválido → `401 { error: 'Não autorizado' }`.
- Efeito: chama `varreduraEmissoesPendentes` (lote limitado) + `processarFilaAsaas` com `limiteItens`/`orcamentoMs` padrão; responde `200` com JSON `{ enfileiradas, processadas, sucesso, falhas, restantes }`.
- Sem lógica de negócio própria; apenas importa/chama `src/lib/asaas-fila.ts`. Não expõe segredos nem erros internos detalhados.
- `vercel.json`:
  ```json
  {
    "crons": [{ "path": "/api/cron/asaas", "schedule": "0 6 * * *" }]
  }
  ```
  Agenda segura para planos com limite diário; pode ser ajustada para maior frequência conforme plano da Vercel. O sucesso em até 24 h não depende da frequência do cron porque há disparo oportunista.

### 4.2 Disparo oportunista autenticado

- **Staff**: telas/telas de Configuração/Cobranças/Visão Geral chamam `processarFilaAsaasAutomatica(schoolId, pessoaId, { limite })` (Server Action) de forma não bloqueante (ex.: após salvar configuração ou em efeito ao carregar a tela, com proteção para não repetir a cada render); o processamento respectivo é limitado e erros são silenciosos na UI (indicador de refreshing/badge), deixando o restante na fila.
- **Portal**: `prepararFaturaPortal` enfileira e processa **somente** a mensalidade solicitada (escopo `apenasMensalidadeId`), com orçamento curto; a listagem `getFinanceiroPortal` apenas lê.

### 4.3 Configuração de ambiente

- `.env.example` adiciona `CRON_SECRET=` com comentário (server-only, nunca `NEXT_PUBLIC_*`).
- Nenhuma alteração nas variáveis `ASAAS_BASE_URL`/`ASAAS_API_KEY`/`ASAAS_WEBHOOK_TOKEN` (Modelo A).

## 5. Observabilidade e auditoria

- Cada item executado registra auditoria individual existente (`cobranca_criada`/`atualizada`/`cancelada`) e a operação mantém `tentativas`, `erro` sanitizado, `processado_em`.
- Ciclos (cron, disparo por ação, varredura) registram auditoria agregada (`operacao: 'processamento_fila_asaas'`/`'varredura_emissao_automatica'`) com contagens, escola (quando aplicável) e origem (`cron`/`automatica`/`portal`/`manual`) — sem payload sensível/segredos.
- Falhas visíveis em Cobranças (`erro_sincronizacao`), no diálogo de pendências de sincronização e em `listarOperacoesPendentesAsaas`/`listarEventosWebhookComErro` existentes.
