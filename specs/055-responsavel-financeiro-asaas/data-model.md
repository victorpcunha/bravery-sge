# Data Model — Responsável Financeiro do Aluno e Integração Asaas (Sandbox)

**Feature**: `055-responsavel-financeiro-asaas` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

> Migrations manuais (SQL Editor do Supabase) em `supabase-migrations/`:
> - `patch_responsavel_financeiro.sql`
> - `asaas_integracao.sql`

---

## 1. Alterações em entidades existentes

### 1.1 `responsavel_alunos` (migration `patch_responsavel_financeiro.sql`)

| Coluna | Tipo / regra | Descrição |
|---|---|---|
| `responsavel_financeiro` | `BOOLEAN NOT NULL DEFAULT FALSE` (NOVO) | Marca o responsável financeiro único do aluno. Exclusivo por `aluno_id`. |

Regras de integridade:
- **Índice único parcial**: `uq_responsavel_financeiro_aluno ON responsavel_alunos(aluno_id) WHERE responsavel_financeiro = TRUE`.
- **Backfill**: vínculos com `principal = TRUE` passam a `responsavel_financeiro = TRUE`; se um aluno tiver mais de um `principal` legado, apenas o mais recente (`updated_at DESC NULLS LAST, created_at DESC`) é migrado. `principal` permanece como coluna legada, sem uso no faturamento.
- **RPC** `definir_responsavel_financeiro(p_aluno_id UUID, p_responsavel_id UUID) RETURNS VOID`:
  - Verifica existência do vínculo `(p_aluno_id, p_responsavel_id)`; lança exceção amigável se não existir.
  - `UPDATE responsavel_alunos SET responsavel_financeiro = FALSE WHERE aluno_id = p_aluno_id AND responsavel_financeiro = TRUE AND responsavel_id <> p_responsavel_id;`
  - `UPDATE responsavel_alunos SET responsavel_financeiro = TRUE WHERE aluno_id = p_aluno_id AND responsavel_id = p_responsavel_id;`
  - `REVOKE EXECUTE ... FROM PUBLIC, anon, authenticated; GRANT EXECUTE ... TO service_role;`
  - Trigger `updated_at` existente atualiza timestamps.
- Operações de escrita continuam via `getSupabaseAdmin()` (service_role).

### 1.2 `faturamento_planos` (sem alteração estrutural)

- `responsavel_id` permanece FK `people(id)` ON DELETE SET NULL, mas passa a ser **derivado** do responsável financeiro do aluno (não editável manualmente na UI).
- `asaas_customer_id` (reservado na spec 043) fica **legado/não utilizado** — o vínculo de cliente passa para `faturamento_asaas_clientes` (por responsável). Adicionar comentário na migration indicando a substituição.

### 1.3 `faturamento_mensalidades` (migration `asaas_integracao.sql`)

Colunas já existentes desde a spec 043 (mantidas): `asaas_payment_id TEXT UNIQUE`, `asaas_status TEXT`, `invoice_url TEXT`, `sincronizado_em TIMESTAMPTZ`.

Novas colunas:

| Coluna | Tipo / regra | Descrição |
|---|---|---|
| `asaas_ambiente` | `TEXT NULL CHECK (asaas_ambiente IN ('sandbox','producao'))` | Ambiente em que a cobrança atual foi criada. Impede confundir cobrança de Sandbox com Produção. |
| `asaas_billing_type` | `TEXT NULL` | Forma enviada na criação (`UNDEFINED`), necessária para `PUT /v3/payments/{id}`. |
| `asaas_lock_em` | `TIMESTAMPTZ NULL` | Lock condicional de envio (expira após 2 minutos); evita cobrança duplicada em envio concorrente. |

Índice adicional: `idx_fat_mens_asaas_pendencia ON faturamento_mensalidades(asaas_ambiente) WHERE asaas_payment_id IS NOT NULL;` (opcional; `asaas_payment_id` já é único).

Campos de erro/próxima ação e estado de sincronização exibido derivam da tabela `faturamento_asaas_operacoes` (R8), não sendo duplicados em `faturamento_mensalidades`.

### 1.4 `faturamento_configuracoes` / `schools`

Sem alteração. Credenciais do provedor ficam em variáveis de ambiente server-side nesta entrega.

---

## 2. Novas entidades (migration `asaas_integracao.sql`)

### 2.1 `faturamento_asaas_clientes` — cliente Asaas por responsável financeiro

| Coluna | Tipo / regra |
|---|---|
| `id` | `UUID PRIMARY KEY DEFAULT gen_random_uuid()` |
| `school_id` | `UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE` |
| `pessoa_id` | `UUID NOT NULL REFERENCES people(id) ON DELETE CASCADE` (responsável financeiro) |
| `ambiente` | `TEXT NOT NULL DEFAULT 'sandbox' CHECK (ambiente IN ('sandbox','producao'))` |
| `asaas_customer_id` | `TEXT NULL` (nulo enquanto a reserva de criação está em andamento) |
| `reservado_em` | `TIMESTAMPTZ NULL` (claim de criação; expira em 2 min) |
| `created_at` / `updated_at` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` + trigger `update_updated_at_column()` |

Restrições/índices:
- `UNIQUE (school_id, pessoa_id, ambiente)` — um cliente por responsável/escola/ambiente.
- `UNIQUE (school_id, ambiente, asaas_customer_id) WHERE asaas_customer_id IS NOT NULL` — evita duplicar vínculo.
- Índice `idx_fat_asaas_clientes_pessoa ON (pessoa_id)`.

Regras de negócio:
- Criado/reutilizado por `garantirClienteAsaas`; nunca criado para aluno.
- 1 responsável com N alunos/planos → mesmo `asaas_customer_id`.
- Ao trocar o responsável financeiro, o novo responsável ganha/usa o cliente dele; o antigo permanece registrado (histórico) sem ser apagado no Asaas.

### 2.2 `faturamento_asaas_operacoes` — outbox durável de sincronização

| Coluna | Tipo / regra |
|---|---|
| `id` | `UUID PRIMARY KEY DEFAULT gen_random_uuid()` |
| `school_id` | `UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE` |
| `mensalidade_id` | `UUID NULL REFERENCES faturamento_mensalidades(id) ON DELETE SET NULL` |
| `plano_id` | `UUID NULL REFERENCES faturamento_planos(id) ON DELETE SET NULL` |
| `ambiente` | `TEXT NOT NULL CHECK (ambiente IN ('sandbox','producao'))` |
| `acao` | `TEXT NOT NULL CHECK (acao IN ('enviar','atualizar','cancelar'))` |
| `situacao` | `TEXT NOT NULL DEFAULT 'pendente' CHECK (situacao IN ('pendente','processando','concluida','erro'))` |
| `payload` | `JSONB NOT NULL DEFAULT '{}'::jsonb` — snapshot mínimo para reprocessar mesmo se a mensalidade for excluída: `{ mensalidade_id, asaas_payment_id, asaas_customer_id, billing_type, value, due_date, description, external_reference, motivo? }` |
| `erro` | `TEXT NULL` — mensagem sanitizada (sem chave/dados sensíveis) |
| `tentativas` | `INTEGER NOT NULL DEFAULT 0` |
| `created_at` / `updated_at` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` (trigger) |
| `processado_em` | `TIMESTAMPTZ NULL` |

Índices:
- `idx_fat_asaas_ops_situacao ON (situacao)`.
- `idx_fat_asaas_ops_mensalidade ON (mensalidade_id)`.
- `idx_fat_asaas_ops_pendentes ON (school_id, ambiente, situacao) WHERE situacao IN ('pendente','erro')` (parcial).
- Índice parcial opcional para impedir duplicar operação aberta do mesmo tipo por mensalidade: `UNIQUE (mensalidade_id, acao, ambiente) WHERE situacao IN ('pendente','processando') AND mensalidade_id IS NOT NULL` (evita enfileirar cancelamentos repetidos; operações órfãs `mensalidade_id NULL` não colidem).

Estados:

```
pendente ──► processando ──► concluida
                  │
                  └────────► erro ──(reprocessar)──► pendente
```

Regras:
- Toda mutação externa nasce de uma operação persistida (inclusive envio).
- Processamento imediato tenta executar as operações `pendente` da mensalidade/lote; falha vira `erro` com `erro` preenchido e `tentativas += 1`.
- `reprocessarSincronizacaoAsaas` reabre operações em `erro`/`pendente` e tenta executar novamente.
- Operações concluídas permanecem como histórico/auditoria (podem ser limpas futuramente).
- `asaas_payment_id` em `faturamento_mensalidades` é a chave de correlação com o provedor; o payload preserva o id caso a mensalidade seja removida.

### 2.3 `faturamento_asaas_eventos_webhook` — eventos recebidos do Asaas

| Coluna | Tipo / regra |
|---|---|
| `id` | `UUID PRIMARY KEY DEFAULT gen_random_uuid()` |
| `asaas_event_id` | `TEXT NOT NULL UNIQUE` (id do evento no Asaas — idempotência) |
| `school_id` | `UUID NULL REFERENCES schools(id) ON DELETE SET NULL` (derivada da mensalidade/plano ao correlacionar; usada para escopo/permissão no reprocessamento) |
| `evento` | `TEXT NOT NULL` (ex.: `PAYMENT_RECEIVED`) |
| `asaas_payment_id` | `TEXT NULL` (id da cobrança no payload) |
| `payload` | `JSONB NOT NULL` (corpo completo recebido) |
| `situacao` | `TEXT NOT NULL DEFAULT 'recebido' CHECK (situacao IN ('recebido','processado','ignorado','erro'))` |
| `erro` | `TEXT NULL` |
| `recebido_em` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` |
| `processado_em` | `TIMESTAMPTZ NULL` |

Índices:
- `idx_fat_asaas_eventos_payment ON (asaas_payment_id)`.
- `idx_fat_asaas_eventos_situacao ON (situacao)`.
- `idx_fat_asaas_eventos_school ON (school_id)` (parcial onde `school_id IS NOT NULL` ou simples).

Regras:
- `INSERT ... ON CONFLICT (asaas_event_id) DO NOTHING`; duplicata com evento já `processado`/`ignorado` responde 200 sem reprocessar. Duplicata de evento existente em `erro` (ou `recebido` antigo/não processado) é reaberta: `situacao='recebido'`, `erro=NULL`, `processado_em=NULL` e reagendada via `after()` — o Asaas pode reenviar o mesmo evento e o processamento é retomado sem perda.
- Eventos desconhecidos (payment não encontrado) → `situacao='ignorado'`, `erro='Cobrança não encontrada'`, `school_id` nulo.
- Falha no processamento → `situacao='erro'`, `erro` sanitizado; reprocessável manualmente via `reprocessarEventoWebhookAsaas(eventoId, pessoaId)` (permissão de Faturamento; escola derivada de `school_id`/mensalidade; eventos sem escola exigem superadmin) ou pela reentrega do mesmo evento.

---

## 3. Entidades do domínio (visão conceitual)

- **Vínculo aluno↔responsável** (`responsavel_alunos`): `responsavel_id`, `aluno_id`, `tipo_vinculo` (`1` Pai, `2` Mãe, `3` Responsável Legal; legados `4`/`5`), `principal` (legado), `responsavel_financeiro` (novo, exclusivo por aluno), `autorizado_retirar`, `autorizado_boleto`, `receber_comunicados`.
- **Aluno sem responsável financeiro** (consulta): aluno com matrícula ativa (`ativo = true`, `situacao = 'Ativo'`) no ano letivo/escola, sem vínculo com `responsavel_financeiro = TRUE` (considerar responsável ativo; vínculo com pessoa inativa não conta como resolvido). Dados derivados: turma, plano ativo (valor, período), matrícula.
- **Cliente Asaas** (`faturamento_asaas_clientes`): um por responsável/school/ambiente; `asaas_customer_id`; dados enviados ao Asaas vêm de `people` (nome_completo, cpf, email, whatsapp, telefone_celular, endereço).
- **Cobrança externa**: campos de `faturamento_mensalidades` (`asaas_payment_id`, `asaas_status`, `invoice_url`, `sincronizado_em`, `asaas_ambiente`, `asaas_billing_type`) + operação mais recente (`faturamento_asaas_operacoes`).
- **Operação de sincronização** (`faturamento_asaas_operacoes`): intenção durável de enviar/atualizar/cancelar cobrança.
- **Evento de webhook** (`faturamento_asaas_eventos_webhook`): notificação persistida/idempotente.
- **Configuração do provedor** (runtime, não persistida): `ASAAS_BASE_URL`, `ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN`; `ambiente` derivado; resolver `obterConfigAsaas(schoolId)` extensível para tabela por escola (Modelo B).

---

## 4. Regras de validação

### 4.1 Vínculo / responsável financeiro
- `tipo_vinculo` permitido na UI: `1` (Pai), `2` (Mãe), `3` (Responsável Legal); valores legados `4`/`5` exibidos como "Tipo atual" (padrão existente).
- No máximo um vínculo `responsavel_financeiro = TRUE` por aluno (índice único).
- Marcar um novo responsável financeiro desmarca o anterior atomicamente (RPC) e registra auditoria (anterior → novo).
- Não é permitido adicionar vínculo duplicado `(responsavel_id, aluno_id)` (unique existente).
- Busca de responsável: somente pessoas da mesma escola, `ativo = true`, com `perfil` contendo `'responsavel'`.

### 4.2 Plano de cobrança
- `responsavel_id` do plano = responsável financeiro atual do aluno (para geração em massa, se não houver, plano nasce com `NULL`; para criação/edição individual, exige responsável financeiro ativo).
- Alteração de responsável financeiro do aluno com planos ativos: atualiza `responsavel_id` de todos os planos ativos do aluno; mensalidades pendentes já enviadas ao Asaas geram operação `cancelar` para reenvio ao novo responsável; pagas/históricas preservadas.
- Remoção do vínculo financeiro: planos ativos ficam com `responsavel_id = NULL`; mensalidades pendentes já enviadas geram `cancelar`; aluno volta à pendência.

### 4.3 Envio ao Asaas
Elegibilidade de uma mensalidade para envio:
1. `situacao = 'pendente'`.
2. Sem cobrança ativa no ambiente atual: `asaas_payment_id IS NULL` ou `asaas_ambiente <> ambienteAtual` ou `asaas_status = 'DELETED'` (reenvio explícito após remoção).
3. Lock disponível (`asaas_lock_em IS NULL OR < now() - 2 min`).
4. Plano, matrícula e aluno existem; aluno tem responsável financeiro **ativo** na escola/com `perfil` responsavel? (basta pessoa ativa; se inativada → falha orientada "Responsável financeiro inativo").
5. Responsável com `nome_completo` preenchido, `cpf` válido (11 dígitos, `cpfValido`), e ao menos um contato (`email` ou `whatsapp` ou `telefone_celular`). Endereço é opcional (enviar quando disponível).
6. Responsável válido para a escola do plano (mesmo `school_id`); multi-escola: cliente tem `school_id` do plano.

Payload Asaas (criação):
- `customer`: `asaas_customer_id` do responsável
- `billingType`: `'UNDEFINED'`
- `value`: `Number(mensalidade.valor)`
- `dueDate`: `mensalidade.vencimento` (`YYYY-MM-DD`)
- `description`: `Mensalidade {MM/AAAA} - {nome_escola} - {nome_aluno}` (máx. 500 chars; truncar aluno/escola se necessário)
- `externalReference`: `mensalidade.id`
- Sem `installmentCount`, `discount`, `fine`, `interest`, `split`, dados de cartão.

Atualização (`atualizar`): `PUT /v3/payments/{id}` com `billingType` (`asaas_billing_type` ou `'UNDEFINED'`), `value`, `dueDate`, `description`. Só para cobrança local pendente com status externo operacional (PENDING/OVERDUE); se status externo pago/estornado, não atualizar.

Cancelamento (`cancelar`): `DELETE /v3/payments/{id}` para cobrança não paga (status operacional). Se já paga no Asaas, não excluir; registrar erro/divergência e gerar pendência. Resposta `{ deleted: true }` → `asaas_status = 'DELETED'`, `sincronizado_em = now()`.

### 4.4 Cliente Asaas
- Dados enviados: `name = nome_completo`, `cpfCnpj = cpf` (somente dígitos), `email` (se houver), `phone = telefone_celular || telefone_fixo` (dígitos), `mobilePhone = whatsapp || telefone_celular`, `address = logradouro`, `addressNumber = numero`, `complement = complemento`, `province = bairro`, `postalCode = cep`, `externalReference = "{school_id}:{pessoa_id}"`.
- Produto: um cliente por responsável; se `asaas_customer_id` já existe para `(school_id, pessoa_id, ambiente)`, reutiliza sem chamar o Asaas.
- Reserva expirada (> 2 min sem id): reconciliar consultando Asaas (por `cpfCnpj`/`externalReference`) antes de nova criação.

### 4.5 Webhook
- Header `asaas-access-token` obrigatório e igual a `ASAAS_WEBHOOK_TOKEN`; token ausente/diferente → 401 sem persistir.
- Payload JSON com `id` e `payment` (quando evento de cobrança); sem id → 400.
- `asaas_event_id` único; duplicata → 200 sem reprocessar.
- Correlação: primeiro `faturamento_mensalidades.asaas_payment_id = payment.id` (preferencialmente filtrando `asaas_ambiente`); fallback `payment.externalReference` igual a um `faturamento_mensalidades.id` (reconciliação de cobrança criada sem persistência local). Ao correlacionar, persistir `school_id` do plano/matrícula no evento.
- Duplicata de evento em `erro`: reabrir (`situacao='recebido'`, `erro=NULL`, `processado_em=NULL`) e reagendar processamento; eventos `processado`/`ignorado` não são reprocessados.
- Reprocessamento manual: `reprocessarEventoWebhookAsaas` valida permissão `faturamento.cobrancas` `editar` e escopo de escola (via `school_id`/mensalidade; evento sem escola/payment conhecido exige superadmin), reabre o evento e executa o processamento; auditar a operação.
- Atualização de pagamento (`situacao = 'pago'`): `pago_em` = `payment.paymentDate || payment.clientPaymentDate || hojeISO()`; `forma_baixa = 'Asaas'`; `baixa_por = NULL`; `observacao` não é sobrescrita; `sincronizado_em = now()`; `asaas_status = payment.status`.
- Nunca regride `pago` para `pendente` (eventos fora de ordem).
- Estorno/chargeback: preserva `situacao = 'pago'` e histórico; `asaas_status` recebe o status problemático; estado derivado "Estornada/Chargeback"; pendência na Visão Geral (tipo `estorno_chargeback`).
- `PAYMENT_DELETED` / `deleted = true`: `asaas_status = 'DELETED'`; se local pendente, permite reenvio explícito posterior.

---

## 5. Transições de estado

### 5.1 Mensalidade local × sincronização
```
Local (armazenado): pendente | pago | cancelado | isento   (+ derivada "vencida" quando pendente e vencimento < hoje)
Externo: asaas_payment_id nulo (não enviada) | presente (enviada, status em asaas_status)

Não enviada ──(enviar ok)──► Enviada (pendente)
Enviada (pendente) ──(webhook pago/confirmado)──► Paga (pago + pago_em)
Enviada (pendente) ──(local cancelar/isentar/baixar/saída)──► Local atualizado + operação cancelar
Enviada (pendente) ──(plano altera valor/vencimento)──► Local atualizado + operação atualizar
Enviada (pendente) ──(plano remove competência)──► cancelada local + operação cancelar
Paga ──(estorno/chargeback no provedor)──► continua paga local; estado externo problemático + pendência
Paga ──(evento antigo PENDING/OVERDUE)──► continua paga (ignora regressão)
```

### 5.2 Operação de sincronização
`pendente → processando → concluida | erro`; `erro → pendente` via reprocessamento; `processando` órfão após timeout pode ser reaberto pelo reprocessamento/reconciliação.

### 5.3 Evento de webhook
`recebido → processado` | `recebido → ignorado` | `recebido → erro` (reprocessável).

---

## 6. Consultas/agregações novas

- **Alunos sem responsável financeiro** (`listarAlunosSemResponsavelFinanceiro`): base `academico_matriculas` ativas (`escola`, `ano_letivo_id`, opcional `turma_id`), `JOIN people aluno`; filtro `NOT EXISTS` em `responsavel_alunos` com `responsavel_financeiro = TRUE` e responsável `ativo = TRUE` (consistente com a validação de envio); incluir plano ativo do aluno/matrícula via `faturamento_planos` (se existir) com `valor_mensalidade`/período; busca por nome do aluno (`ilike`), ordenação por nome; paginação na UI. Contagem da pendência = total distinto de alunos.
- **Pendências adicionais da Visão Geral**: `sem_responsavel` (alunos, substitui planos), `sync_asaas` (operações `pendente`/`erro` abertas no ambiente atual + eventos de webhook em `erro`; ação "Ver pendências de sincronização" → `/faturamento?pendencia=sync-asaas`), `estorno_chargeback` (mensalidades com `asaas_status` problemático; ação "Ver cobranças com estorno/chargeback" → `/faturamento/cobrancas?asaasSituacao=estorno_chargeback`), mantendo `sem_plano`, `vencidas`, `config_incompleta`.
- **Filtro de Cobranças por sincronização externa**: `FiltroAsaasSituacao = 'estorno_chargeback'` (opcional, via query `asaasSituacao`) filtra mensalidades cujo `asaas_status` pertence ao conjunto problemático de estorno/chargeback; `getVisaoGeral` usa esse href na pendência correspondente.
- **Estado de sincronização exibido** (`sincronizacaoAsaas`): derivado no servidor a partir de `faturamento_mensalidades` + última operação aberta (`faturamento_asaas_operacoes`): `nao_enviada`, `enviada`, `paga`, `estornada_chargeback`, `erro_sincronizacao`, `removida`.
- **Dashboard Financeiro**: `getDashboardFinanceiro` adiciona `pendenciaResponsavelFinanceiro: { quantidade, href }` (calculada por aluno distinto sem responsável financeiro ativo no ano letivo selecionado; retornada só quando o usuário tem permissão de visualizar Faturamento).
