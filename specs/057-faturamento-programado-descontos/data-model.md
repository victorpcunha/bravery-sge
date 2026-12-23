# Data Model: Faturamento Programado por Mês, Antecipação Manual e Descontos

**Feature**: `057-faturamento-programado-descontos` | **Date**: 2026-12-23

Esta feature **não recria** o domínio de faturamento: estende `faturamento_mensalidades` e `faturamento_asaas_operacoes` e cria uma tabela de agrupamento para cobrança antecipada consolidada. Toda a migration é aditiva e aplicada manualmente via SQL Editor.

## 1. Alterações estruturais (migration)

### Arquivo: `supabase-migrations/patch_faturamento_programado_descontos.sql`

#### 1.1 `faturamento_mensalidades` — desconto e vínculo de cobrança consolidada

| Coluna | Definição | Motivo |
|--------|-----------|--------|
| `valor_original` | `NUMERIC(10,2) NULL` | Valor antes do desconto. `NULL` = sem desconto (`valor` é o original). Preenchido na 1ª aplicação de desconto (`COALESCE(valor_original, valor)`). |
| `desconto_valor` | `NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (desconto_valor >= 0)` | Valor absoluto do desconto aplicado à mensalidade (parcela do bloco quando consolidado). |
| `desconto_percentual` | `NUMERIC(5,2) NULL CHECK (desconto_percentual IS NULL OR (desconto_percentual > 0 AND desconto_percentual <= 100))` | Percentual informado, quando o modo foi percentual (informativo/recálculo). |
| `desconto_motivo` | `TEXT NULL` | Motivo obrigatório da aplicação (limpo ao remover; histórico fica na Auditoria). |
| `desconto_aplicado_por` | `UUID NULL REFERENCES people(id) ON DELETE SET NULL` | Quem aplicou o desconto vigente. |
| `desconto_aplicado_em` | `TIMESTAMPTZ NULL` | Quando aplicou. |
| `cobranca_antecipada_id` | `UUID NULL REFERENCES faturamento_cobrancas_antecipadas(id) ON DELETE SET NULL` (constraint adicionada após criar a tabela) | Vínculo N:1 do mês ao grupo de cobrança antecipada. `NULL` = sem grupo. |

**Invariantes**:
- `valor` permanece o **valor final** (com desconto) e é o único usado por totais, relatórios, Dashboard, Portal e payload Asaas.
- Quando `desconto_valor > 0` ou `valor_original IS NOT NULL`: `valor = ROUND(COALESCE(valor_original, valor) - desconto_valor, 2)` e `valor >= 0` (validado em aplicação; `CHECK` de banco garante somente `valor >= 0` já existente).
- Sem desconto: `valor_original IS NULL`, `desconto_valor = 0`, `desconto_percentual/motivo/aplicado_por/aplicado_em IS NULL`.
- `cobranca_antecipada_id` só é preenchido em meses **pendentes** de um grupo ativo (`pendente`/`preparando`/`enviada`/`erro`); ao grupo ser pago, os meses ficam `pago` e o vínculo é mantido para consulta/histórico (ou mantido até o grupo ser cancelado). Ao cancelar o grupo, o vínculo é limpo (`NULL`) e os valores finais/desconto permanecem.

Índice: `idx_fat_mens_cobranca_antecipada ON faturamento_mensalidades(cobranca_antecipada_id) WHERE cobranca_antecipada_id IS NOT NULL`.

#### 1.2 Nova tabela `faturamento_cobrancas_antecipadas`

| Coluna | Definição | Motivo |
|--------|-----------|--------|
| `id` | `UUID PRIMARY KEY DEFAULT gen_random_uuid()` | Identificador do grupo (também `externalReference` no Asaas). |
| `school_id` | `UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE` | Isolamento multi-tenant. |
| `plano_id` | `UUID NOT NULL REFERENCES faturamento_planos(id) ON DELETE CASCADE` | Plano de origem (mesmo plano para todos os meses do grupo). |
| `responsavel_id` | `UUID NULL REFERENCES people(id) ON DELETE SET NULL` | Snapshot do responsável financeiro no momento da criação (cliente Asaas). |
| `valor_original` | `NUMERIC(10,2) NOT NULL CHECK (valor_original >= 0)` | Soma dos valores originais dos meses. |
| `desconto_valor` | `NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (desconto_valor >= 0)` | Desconto total do bloco (0 se antecipação sem desconto). |
| `desconto_percentual` | `NUMERIC(5,2) NULL` | Percentual acordado, quando aplicável. |
| `valor_final` | `NUMERIC(10,2) NOT NULL CHECK (valor_final >= 0)` | Valor cobrado no Asaas (`valor_original - desconto_valor`). |
| `quantidade_mensalidades` | `INT NOT NULL CHECK (quantidade_mensalidades > 0)` | Nº de meses agrupados. |
| `competencia_inicial` | `DATE NOT NULL` | 1ª competência do bloco (para descrição/UI). |
| `competencia_final` | `DATE NOT NULL` | Última competência do bloco. |
| `vencimento` | `DATE NOT NULL` | Vencimento da cobrança única (sugerido `max(1º vencimento, hoje)`, editável, nunca passado). |
| `motivo` | `TEXT NOT NULL` | Motivo obrigatório (desconto/negociação/antecipação). |
| `situacao` | `VARCHAR(20) NOT NULL DEFAULT 'pendente' CHECK (situacao IN ('pendente','preparando','enviada','paga','cancelada','erro'))` | Ciclo de vida do grupo. |
| `ambiente` | `VARCHAR(20) NULL CHECK (ambiente IN ('sandbox','producao'))` | Ambiente Asaas usado no envio. |
| `asaas_payment_id` | `TEXT UNIQUE NULL` | Cobrança consolidada no provedor. |
| `asaas_status` | `TEXT NULL` | Status externo (PENDING/OVERDUE/RECEIVED/DELETED etc.). |
| `invoice_url` | `TEXT NULL` | Link hospedado da fatura. |
| `asaas_billing_type` | `TEXT NULL` | Forma escolhida no Asaas (`UNDEFINED`). |
| `sincronizado_em` | `TIMESTAMPTZ NULL` | Última sincronização. |
| `erro` | `TEXT NULL` | Motivo sanitizado do último erro de envio/cancelamento. |
| `criado_por` | `UUID NULL REFERENCES people(id) ON DELETE SET NULL` | Quem criou. |
| `created_at` / `updated_at` | `TIMESTAMPTZ NOT NULL DEFAULT NOW()` | Padrão do projeto; trigger `update_updated_at_column()` em `updated_at`. |

Índices: `idx_fat_cob_ant_school (school_id)`, `idx_fat_cob_ant_plano (plano_id)`, `idx_fat_cob_ant_situacao (situacao)`, unique já em `asaas_payment_id`.
Comentários nas colunas-chave.

#### 1.3 `faturamento_asaas_operacoes` — fila priorizada e operações de grupo

| Alteração | Definição | Motivo |
|-----------|-----------|--------|
| `cobranca_antecipada_id` | `UUID NULL REFERENCES faturamento_cobrancas_antecipadas(id) ON DELETE CASCADE` | Operação vinculada a um grupo (envio/cancelamento consolidado) em vez de uma mensalidade. |
| `prioridade` | `SMALLINT NOT NULL DEFAULT 1 CHECK (prioridade BETWEEN 0 AND 2)` | 0 = manual/antecipação/consolidada; 1 = janela corrente; 2 = vencidas de meses anteriores. |
| `vencimento` | `DATE NULL` | Vencimento de referência para ordenação (backfill de `payload->>'vencimento'`). |
| Constraint `acao` | recriar `CHECK (acao IN ('enviar','atualizar','cancelar','enviar_antecipada','cancelar_antecipada'))` | Suporta envio/cancelamento da cobrança consolidada no mesmo outbox (claim, retry, backoff, auditoria). |
| Índice da fila | `DROP INDEX IF EXISTS idx_fat_asaas_ops_fila`; criar `idx_fat_asaas_ops_fila_prioridade ON faturamento_asaas_operacoes(situacao, prioridade, vencimento) WHERE situacao IN ('pendente','erro')` | Ordenar pendentes/erro por prioridade e vencimento. |
| Unique parcial de grupo | `CREATE UNIQUE INDEX uq_fat_asaas_ops_antecipada_aberta ON faturamento_asaas_operacoes(cobranca_antecipada_id, acao, ambiente) WHERE situacao IN ('pendente','processando') AND cobranca_antecipada_id IS NOT NULL` | Evita operação aberta duplicada para o mesmo grupo/ação/ambiente. |
| Backfill | `UPDATE ... SET vencimento = (payload->>'vencimento')::date WHERE vencimento IS NULL AND payload ? 'vencimento'` (tolerante a valor inválido via `NULLIF`/regex) e `prioridade = 1` (default) | Operações legadas entram na ordenação sem erro. |

**Ações novas**:
- `enviar_antecipada` — cria no Asaas a cobrança única do grupo (`value = valor_final`, `dueDate = adequarVencimentoAsaas(grupo.vencimento, hoje)`, `description` do bloco, `externalReference = grupo.id`); reconcilia por `externalReference` antes de criar; grava `asaas_payment_id`/`invoice_url`/`asaas_status`/`ambiente` no grupo e situação `enviada`; `payload` inclui `cobranca_antecipada_id`, `plano_id`, `aluno_nome`, `origem='antecipada'|'automatica'`.
- `cancelar_antecipada` — cancela no provedor a cobrança do grupo; marca grupo `cancelada`; mensalidades seguem pendentes/desvinculadas (valores finais preservados); se o grupo estava `paga`, rejeita.

#### 1.4 Recurso de permissão

```sql
INSERT INTO recursos (codigo, nome, modulo) VALUES
  ('faturamento.descontos', 'Faturamento — Descontos e Antecipação', 'Faturamento')
ON CONFLICT (codigo) DO NOTHING;

INSERT INTO perfis_permissoes (school_id, perfil_id, recurso_id, visualizar, criar, editar, excluir)
SELECT pp.school_id, pp.perfil_id, r.id, true, true, true, true
FROM perfis_permissoes pp
JOIN recursos r_base ON r_base.id = pp.recurso_id
CROSS JOIN recursos r
WHERE r_base.codigo = 'faturamento.cobrancas'
  AND pp.editar = true
  AND r.codigo = 'faturamento.descontos'
ON CONFLICT (perfil_id, recurso_id) DO NOTHING;
```

## 2. Entidades e relacionamentos

### Mensalidade (`faturamento_mensalidades` — existente + campos novos)
- **Relações**: pertence a um plano; 1:1 opcional com grupo de cobrança antecipada (`cobranca_antecipada_id`).
- **Campos derivados de exibição** (não armazenados):
  - `programada` = `situacao='pendente'` e `hoje < vencimento − 15 dias` e sem pagamento/operação aberta/grupo ativo;
  - `vencida` = `situacao='pendente'` e `vencimento < hoje` (regra existente);
  - `em cobrança antecipada` = `cobranca_antecipada_id` aponta para grupo com situação em `pendente|preparando|enviada|erro`;
  - `programada` tem `disponivelEm = vencimento − 15 dias`.
- **Regras**:
  - Desconto só em `situacao='pendente'` e sem pagamento/estorno/exclusão problemática; aplicação/remoção atualiza `valor`, `valor_original`, `desconto_*` e enfileira `atualizar` se houver cobrança individual pendente.
  - Mês coberto por grupo ativo: não pode receber novo desconto individual nem remoção de desconto enquanto o grupo existir; alterações são feitas via grupo (cancelar/recriar).
  - Mês pago/cancelado/isento é imutável (não recebe desconto/antecipação; baixa manual em mês de grupo pendente cancela o grupo e desagrupa).
  - `atualizarPlano` não altera `valor` de mês com desconto; `tentarRecalcularPlanoPadrao` não recalcula plano com desconto ou grupo.

### Cobrança antecipada consolidada (`faturamento_cobrancas_antecipadas` — nova)
- **Relações**: pertence a escola/plano; 1:N mensalidades; referenciada por operações do outbox (`cobranca_antecipada_id`).
- **Snapshot**: guarda valores totais originais/desconto/final, competências e motivo mesmo que o grupo seja cancelado (histórico) — mensalidades vinculadas guardam a parcela do desconto (`valor_original`, `desconto_valor`, `valor`).
- **Transições de situação**:
  - Criação: `pendente` → (cancelamentos individuais concluídos) → `preparando` → op `enviar_antecipada` → `enviada` (com `asaas_payment_id`/`invoice_url`) ou `erro` (com motivo; retry/backoff ou reprocessar).
  - Webhook pago (`RECEIVED`/`CONFIRMED`/`RECEIVED_IN_CASH`): `paga` + todas as mensalidades vinculadas `pago`.
  - `PAYMENT_DELETED`/cancelamento: `cancelada` + desvincula meses (permanecem pendentes com valores finais); se já `paga`, não regride.
  - Estorno/chargeback: grupo e meses recebem `asaas_status` problemático (mesma regra existente); pendência visível.
  - Cancelamento manual (secretaria): `cancelar_antecipada` → `cancelada` + desvincula meses; bloqueado se `paga`.
- **Regras**:
  - Só um grupo ativo por mês (garantido pelo vínculo 1:1 do mês); um plano pode ter grupos em blocos disjuntos.
  - Cancelamento faz desvincular TODOS os meses que ainda estejam pendentes ou todos os vinculados? **Definido**: ao cancelar grupo não pago, desvincula todos os meses vinculados (todos pendentes), preservando valores finais/desconto; o mês eventualmente pago manualmente segue pago. Ao grupo ser **pago** via webhook, o vínculo é mantido (histórico/link) e a situação dos meses é `pago`.
  - Vencimento do grupo nunca é anterior à data da criação/envio (ajustado por `adequarVencimentoAsaas` no payload).
  - Valor enviado é `valor_final`; o Asaas não recebe campo `discount`.

### Operação de sincronização / fila (`faturamento_asaas_operacoes` — existente + extensões)
- **Campos novos**: `cobranca_antecipada_id`, `prioridade`, `vencimento`; `acao` ampliada.
- **Invariantes**:
  - Operações `enviar`/`atualizar`/`cancelar` continuam por `mensalidade_id` (podendo `cobranca_antecipada_id` ser nulo); operações `enviar_antecipada`/`cancelar_antecipada` usam `mensalidade_id = NULL` e `cobranca_antecipada_id` preenchido, com unique parcial próprio.
  - `prioridade=0` para envios manuais/antecipação/consolidada; `1` janela corrente; `2` vencidas antigas (limitadas por ciclo).
  - Sucesso de `enviar_antecipada` encerra erros antigos do mesmo grupo/ação/ambiente.
  - Claim condicional/stale/backoff existentes preservados; erro do grupo atualiza `situacao='erro'`/`erro` no grupo para exibição e reprocessamento.

### Evento de webhook (`faturamento_asaas_eventos_webhook` — existente)
- **Regra nova**: antes de procurar mensalidade por `asaas_payment_id`/`externalReference`, procurar grupo `faturamento_cobrancas_antecipadas` por `asaas_payment_id` ou `id = externalReference`. Se encontrado: processar evento no grupo/meses (pagamento/cancelamento/estorno) e marcar evento `processado` com auditoria; idempotência por `asaas_event_id` preservada. Para eventos de mensalidade individual, fluxo atual permanece intacto.

### Recurso/permissão (`recursos` + `perfis_permissoes` — existentes)
- Novo código `faturamento.descontos`, módulo `Faturamento`; usado por `validarPermissaoEstrita(pessoaId, 'faturamento.descontos', 'editar')` nas ações de desconto/remoção/antecipação/consolidada e `visualizar` na listagem de meses elegíveis (junto com `faturamento.cobrancas` `visualizar`).

## 3. Regras de cálculo e invariantes

### Janela de envio e Programada
- `dataDisponibilidadeEnvio(vencimento) = vencimento − 15 dias` (dias corridos, datas ISO).
- `estaNaJanelaAutomatica(vencimento, hoje) = hoje >= dataDisponibilidadeEnvio(vencimento)` (inclui vencidas).
- `estaProgramada(vencimento, hoje) = hoje < dataDisponibilidadeEnvio(vencimento)`.
- **Invariante J1**: nenhuma mensalidade futura fora da janela é enfileirada automaticamente, salvo envio explícito/antecipação manual.
- **Invariante J2**: vencidas antigas (`vencimento < primeiro dia do mês corrente`) são enfileiradas com `prioridade=2` e processadas no máximo `LIMITE_VENCIDAS_ANTIGAS_POR_CICLO=5` por ciclo, depois das `prioridade` 0 e 1.
- **Invariante J3**: o envio manual/antecipação ignora a janela, mas continua sujeito a plano ativo, mensalidade pendente, responsável financeiro válido, ambiente configurado, lock/idempotência e reconciliação por `externalReference`.
- **Invariante J4**: derivação de estado de sincronização respeita precedência: erro > operação aberta (`preparando`) > pagamento/estorno/removida > `programada` > `nao_enviada`. Mês coberto por grupo ativo exibe estado próprio de grupo na UI/Portal sem alterar o `sincronizacao` individual armazenado.

### Desconto
- **Distribuição percentual**: desconto por mês = `ROUND(valor_original_mes × percentual / 100, 2)`; soma dos descontos dos meses é ajustada na **última mensalidade** do bloco para que `Σ desconto_valor = ROUND(Σ valor_original × percentual / 100, 2)`; `valor = valor_original − desconto_valor` (nunca negativo; se percentual=100 → valor 0 permitido, coerente com `CHECK valor >= 0`).
- **Distribuição valor fixo**: desconto total informado; rateio proporcional ao valor original de cada mês com arredondamento em centavos e ajuste na última mensalidade; validar `0 < desconto <= total_original` (valor fixo maior que o total é bloqueado; valor final não pode ser negativo).
- **Invariante D1**: `Σ valor_final dos meses = total_original − desconto_total` exatamente (sem diferença de centavos) e `valor_original` preservado em cada mês.
- **Invariante D2**: desconto só em meses pendentes elegíveis; meses pagos/isentos/cancelados/estornados ficam de fora com motivo explícito na prévia.
- **Invariante D3**: remover desconto restaura `valor = valor_original`, limpa campos de desconto e mantém histórico na Auditoria; bloqueado se o mês foi pago ou está em grupo ativo.
- **Invariante D4**: mês sem desconto: `valor_original = NULL`, `desconto_valor = 0`.

### Cobrança antecipada consolidada
- **Invariante C1**: todos os meses do grupo pertencem ao mesmo plano/escola e estão pendentes na criação; quantidade/competências refletem exatamente os meses vinculados.
- **Invariante C2**: antes de criar a cobrança no Asaas, cobranças individuais pendentes dos meses do grupo são canceladas (outbox `cancelar`, processadas) e operações `enviar` abertas desses meses são encerradas/concluídas para não recriar cobranças individuais.
- **Invariante C3**: no máximo uma cobrança externa ativa por grupo/ambiente (unique parcial + lock no grupo + reconciliação por `externalReference`); no máximo um grupo ativo por mês (vínculo único no mês).
- **Invariante C4**: pagamento confirmado do grupo → todos os meses vinculados `pago` com mesma `pago_em`/`forma_baixa='Asaas'`; evento repetido não altera (idempotente); nunca regride mês já pago.
- **Invariante C5**: cancelamento/remoção externa ou manual do grupo (não pago) → meses desvinculados, pendentes, com `valor`/`desconto` finais preservados e retorno à programação/janela normal; mês pago não regride.
- **Invariante C6**: `valor_final = valor_original_total − desconto_total` (inteiro em centavos) e `vencimento` externo = `max(grupo.vencimento, hoje)`.

### Proteções de fluxos existentes
- **Invariante P1**: `tentarRecalcularPlanoPadrao` retorna `false` (não recalcula) se houver desconto (`desconto_valor > 0`/`valor_original` preenchido), grupo antecipado vinculado ou operação de grupo aberta.
- **Invariante P2**: `atualizarPlano` não altera valor/vencimento de meses com desconto nem remove meses cobertos por grupo ativo; se houver grupo ativo pendente no plano, alteração de valor/meses é bloqueada com orientação para cancelar o grupo primeiro.
- **Invariante P3**: `excluirPlano`, `tratarSaidaMatricula`, `baixarMensalidades` (mês de grupo pendente), `isentarMensalidades`, `cancelarMensalidades` e troca/remoção de responsável financeiro cancelam o grupo pendente antes de concluir; meses pagos do grupo são preservados e nunca cancelados no provedor.
- **Invariante P4**: Visão Geral, Dashboard Financeiro, relatórios e Portal continuam somando `valor` (final) e `situacao` local, sem nova regra paralela de totais.

## 4. Rastreabilidade requisito → dados/regra

| Requisitos | Entidades/regras |
|-----------|------------------|
| FR-001–FR-007 | Janela de envio (R1), `faturamento_asaas_operacoes.prioridade/vencimento`, `estaNaJanelaAutomatica`/`estaProgramada`, invariantes J1–J4 |
| FR-008–FR-015 | Cobrança antecipada consolidada, operações `enviar_antecipada`/`cancelar_antecipada`, webhook, invariantes C1–C6 |
| FR-016–FR-022 | Campos de desconto em `faturamento_mensalidades`, `faturamento-descontos-calculo.ts`, Portal, invariantes D1–D4 e J4 |
| FR-023–FR-024 | Recurso `faturamento.descontos`, validação server-side, Auditoria |
| FR-025–FR-028 | Proteções P1–P4; migration aditiva sem alteração de dados existentes |
