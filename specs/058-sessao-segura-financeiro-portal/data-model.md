# Data Model: Sessão Segura, Financeiro por Período e Expiração do Portal

**Feature**: 058-sessao-segura-financeiro-portal
**Date**: 2026-12-23

## 1. Entidades de sessão interna

### 1.1 `sessoes_internas`

Representa uma sessão emitida pelo servidor para uma guia autenticada do sistema interno.

| Campo | Tipo | Regra |
|---|---|---|
| `id` | `UUID` PK | `gen_random_uuid()` |
| `auth_user_id` | `UUID` NOT NULL | Referência a `auth.users(id)`; credencial autenticada |
| `pessoa_id` | `UUID` NULL | Referência a `people(id)`; ator resolvido no servidor (pode ser nulo em configuração inicial) |
| `email` | `TEXT` NULL | Snapshot do e-mail autenticado para diagnóstico (não é chave) |
| `token_hash` | `TEXT` NOT NULL UNIQUE | Hash SHA-256 do segredo do cookie `sge_sid` |
| `aba_token_hash` | `TEXT` NOT NULL | Hash SHA-256 do token de guia (`x-sge-aba`) |
| `status` | `TEXT` NOT NULL | `ativa`, `substituida`, `encerrada`, `expirada` |
| `motivo_encerramento` | `TEXT` NULL | `logout`, `fechamento_guia`, `substituicao`, `presenca_expirada`, `logout_forcado` |
| `substituida_por` | `UUID` NULL | FK para a sessão que a substituiu |
| `user_agent` | `TEXT` NULL | Diagnóstico/resumo do dispositivo |
| `criada_em` | `TIMESTAMPTZ` NOT NULL | `now()` |
| `visto_em` | `TIMESTAMPTZ` NOT NULL | Último heartbeat de presença |
| `presenca_expira_em` | `TIMESTAMPTZ` NOT NULL | `visto_em + 120 s` |
| `fechar_em` | `TIMESTAMPTZ` NULL | Fechamento agendado pelo `pagehide` (~3 s); heartbeat de reload limpa |
| `encerrada_em` | `TIMESTAMPTZ` NULL | Preenchido ao sair de `ativa` |

**Índices e restrições**:

- Índice único parcial `ux_sessoes_internas_ativa_por_auth` em `(auth_user_id)` com `WHERE status = 'ativa'` — garante uma sessão ativa por credencial.
- Índice em `(status, presenca_expira_em)` e `(status, fechar_em)` para varredura de presença/fechamento.
- `token_hash` único.
- `aba_token_hash` não precisa ser único global, mas a validação exige que cookie e cabeçalho pertençam ao mesmo registro.

**Regras de estado**:

- `ativa` → `substituida`: confirmada nova sessão; `substituida_por` preenchida; imediata.
- `ativa` → `encerrada`: logout explícito, fechamento de guia confirmado ou remoção administrativa.
- `ativa` → `expirada`: presença vencida (`presenca_expira_em < now()`) ou `fechar_em < now()` sem heartbeat.
- Sessões não ativas nunca autorizam operação.
- `fechar_em` é limpo por heartbeat válido da mesma guia; é o que preserva F5.
- A limpeza de registros antigos não é obrigatória para a entrega; registros encerrados podem ser mantidos para diagnóstico.

### 1.2 `sessoes_internas_confirmacoes`

Representa um login com credenciais válidas que encontrou outra sessão ativa e aguarda a decisão do usuário.

| Campo | Tipo | Regra |
|---|---|---|
| `id` | `UUID` PK | |
| `token_hash` | `TEXT` NOT NULL UNIQUE | Hash do token temporário devolvido ao cliente |
| `auth_user_id` | `UUID` NOT NULL | Credencial validada |
| `pessoa_id` | `UUID` NULL | Ator resolvido |
| `sessao_anterior_id` | `UUID` NULL | Sessão ativa que será substituída (nula quando a colisão é só de guia do navegador) |
| `expira_em` | `TIMESTAMPTZ` NOT NULL | ~2 minutos |
| `criada_em` | `TIMESTAMPTZ` NOT NULL | |
| `usada_em` | `TIMESTAMPTZ` NULL | Preenchido ao confirmar/cancelar, impede reutilização |

**Regras**:

- Confirmar e cancelar são idempotentes por token; token expirado/usado é recusado.
- A confirmação não cria sessão até o “continuar”.
- Ao confirmar: encerrar `sessao_anterior_id` (se ainda ativa), encerrar eventual sessão da guia anterior do mesmo navegador, criar nova sessão e marcar a confirmação como usada, em transação.

### 1.3 Presença e fechamento

- **Heartbeat**: atualiza `visto_em = now()` e `presenca_expira_em = now() + interval '120 seconds'`; limpa `fechar_em`; devolve estado (`ativa`/`substituida`/`expirada`) e `servidorAgora`.
- **Fechamento**: `pagehide` chama a rota de transporte; se a sessão ainda for a dona, define `fechar_em = now() + interval '3 seconds'`. Sem heartbeat até lá, a sessão vira `encerrada`/`expirada` com motivo `fechamento_guia`.
- **Revogação**: confirmação de substituição altera status de forma síncrona; qualquer operação seguinte da sessão antiga falha. BroadcastChannel/verificação leve bloqueiam a interface.

## 2. Entidades de sessão do Portal do Responsável

### 2.1 `sessoes_portal`

| Campo | Tipo | Regra |
|---|---|---|
| `id` | `UUID` PK | |
| `token_hash` | `TEXT` NOT NULL UNIQUE | Hash do segredo do cookie `sge_portal_sid` |
| `auth_user_id` | `UUID` NOT NULL | Usuário Supabase do portal (`portal_only`) |
| `person_id` | `UUID` NOT NULL | Responsável vinculado |
| `status` | `TEXT` NOT NULL | `ativa`, `expirada`, `encerrada` |
| `ultima_atividade_em` | `TIMESTAMPTZ` NOT NULL | Última interação real ou confirmação; criada como `now()` no login |
| `expira_em` | `TIMESTAMPTZ` NOT NULL | `ultima_atividade_em + interval '60 minutes'` |
| `aviso_em` | `TIMESTAMPTZ` NULL | Momento em que restaram 30 min (para diagnóstico; UI usa `expira_em`) |
| `criada_em` | `TIMESTAMPTZ` NOT NULL | |
| `encerrada_em` | `TIMESTAMPTZ` NULL | |
| `motivo_encerramento` | `TEXT` NULL | `logout`, `inatividade`, `substituida_credencial` |
| `user_agent` | `TEXT` NULL | Diagnóstico |

**Índices**:

- `(token_hash)` único.
- `(status, expira_em)` para expiração.
- `(auth_user_id, status)` para consulta/revogação.
- Não há índice único por usuário: o portal permite várias sessões/guias/dispositivos para o mesmo responsável, sem regra de sessão única.

**Regras**:

- Sessão ativa exige `status = 'ativa' AND expira_em > now()`.
- Login cria uma sessão nova (não reaproveita), com `ultima_atividade_em = now()`.
- `obterSessaoPortalAtual` não altera atividade.
- Atividade real antes da faixa de aviso atualiza `ultima_atividade_em` e `expira_em = now() + 60 min`, com throttle no cliente.
- Dentro da faixa de aviso (restante ≤ 30 min), somente a confirmação “Continuar conectado” renova; interações comuns não alteram a sessão.
- “Sair agora” e expiração no servidor alteram status; cookie é apagado no logout.
- Após expirar, a tentativa de renovar é recusada.

## 3. Entidades financeiras e regras de agregação

Não há alteração estrutural nas tabelas existentes de faturamento. A agregação lê:

- `faturamento_planos` (escola, ano letivo, matrícula);
- `faturamento_mensalidades` (plano, competência, valor final, vencimento, situação, pago_em);
- `academico_matriculas` → `turmas` (`tipos_turma`) para tipo de cobrança e nomes de aluno/turma;
- `responsavel_alunos` + `people` para pendência de responsável financeiro ativo.

### 3.1 Classificação de tipo de cobrança

`classificar_tipo_cobranca(tipos_turma JSONB) RETURNS TEXT` deve reproduzir exatamente a regra atual:

1. Normalizar itens da lista para rótulo/código (mapa de rótulos oficiais de tipos de turma, ou número quando o texto for numérico).
2. Códigos `6` e `9` → curricular; `5` → AEE; `4` → complementar; qualquer outro → outra.
3. Prioridade: se qualquer item for curricular → `curricular`; senão AEE → `aee`; senão complementar → `complementar`; senão `outra`.
4. Fallback por rótulo em minúsculas: contém “curricular”, “aee”/“atendimento educacional”, “complementar”.
5. `aee`/`complementar` → tipo de cobrança `aee_complementar`; demais → `curricular`.

A função TS `classificarTipoCobranca` permanece como referência para o teste de paridade.

### 3.2 RPC `dashboard_financeiro_agregado`

**Assinatura**:

```text
dashboard_financeiro_agregado(
  p_school_id UUID,
  p_ano_letivo_descricao TEXT,       -- ou resolve internamente pelo ano_letivo_id/ano
  p_ano INT,
  p_mes_ref INT NULL,                -- NULL = ano inteiro
  p_tipo TEXT,                       -- todas | curricular | aee_complementar
  p_hoje DATE
) RETURNS JSONB
```

A implementação final pode receber `p_ano_letivo_id UUID` e resolver `p_ano`/descrição a partir de `academico_anos_letivos`; o contrato semântico é: o chamador informa escola, ano letivo, mês (ou nulo), tipo e data de referência “hoje”.

**Blocos retornados** (sempre os mesmos nomes; a action remove o que o usuário não pode ver):

```json
{
  "kpis": {
    "previstoPeriodo": 0,
    "recebidoPeriodo": 0,
    "emAberto": 0,
    "vencido": 0,
    "inadimplencia": null
  },
  "serieMensal": [
    { "mes": 1, "previsto": null, "recebido": null, "temPrevisto": false, "temRecebido": false }
  ],
  "visaoGlobal": {
    "linhas": [
      { "tipo": "curricular", "previstoPeriodo": 0, "recebidoPeriodo": 0, "vencido": 0 },
      { "tipo": "aee_complementar", "previstoPeriodo": 0, "recebidoPeriodo": 0, "vencido": 0 }
    ],
    "total": { "previstoPeriodo": 0, "recebidoPeriodo": 0, "vencido": 0 }
  },
  "vencidas": [],
  "proximosVencimentos": [],
  "pendenciaResponsavelFinanceiro": 0
}
```

Os nomes finais dos campos devem ser idênticos aos DTOs atuais (`previstoMes` → `previstoPeriodo`, etc.) ou manter compatibilidade via mapper na action; o contrato de UI está em `contracts/financeiro-dashboard.md`.

**Regras SQL** (idênticas à spec):

- Base de parcelas: `faturamento_mensalidades` de planos da escola/ano letivo; excluir `situacao IN ('cancelado','isento')`; `valor` é o valor final.
- Limites do período:
  - `p_mes_ref` não nulo: `[date(p_ano, p_mes_ref, 1), (date(p_ano, p_mes_ref, 1) + interval '1 month' - interval '1 day')]`;
  - nulo (ano inteiro): `[date(p_ano, 1, 1), date(p_ano, 12, 31)]`.
- `previstoPeriodo`: situação `pendente` ou `pago` e `vencimento` dentro do período.
- `recebidoPeriodo`: situação `pago` e `pago_em` dentro do período (qualquer vencimento).
- `emAberto`: situação `pendente` e `vencimento` dentro do período e `vencimento >= p_hoje`.
- `vencido`: situação `pendente` e `vencimento` dentro do período e `vencimento < p_hoje`.
- `inadimplencia`: `round((vencido / nullif(previstoPeriodo,0)) * 100, 1)` limitado a `[0,100]`; `NULL` se previsto = 0.
- `serieMensal`: 12 posições; previsto por mês de vencimento no ano, recebido por mês de `pago_em` no ano, ambos filtrados por tipo; valores zero viram `null`/flag false.
- `visaoGlobal`: sempre sem filtro de tipo; cada linha calcula Previsto/Recebido/Vencido **no período** com as mesmas regras; Total = soma das linhas.
- `vencidas`: pendentes com `vencimento` dentro do período e `< p_hoje`, filtradas por tipo, ordenadas por vencimento asc + aluno + id, limite 5, com `dias_atraso = p_hoje - vencimento`.
- `proximosVencimentos`: pendentes com `vencimento` entre `p_hoje` e `p_hoje + 6`, filtradas por tipo, ordenadas por vencimento/aluno/id (sem limite definido na spec; o card pode paginar/mostrar todas).
- `pendenciaResponsavelFinanceiro`: alunos distintos com matrícula ativa/Ativo na escola e ano letivo, sem vínculo `responsavel_financeiro = true` com responsável ativo; independe de período e tipo.
- Nenhum arredondamento intermediário: somas em `NUMERIC`, arredondamento monetário ao final (`round(x, 2)`); percentual com 1 casa.

**Índices planejados** (migration `dashboard_financeiro_periodo.sql`):

- `idx_fat_planos_school_ano_id` em `faturamento_planos (school_id, ano_letivo_id, id)`.
- `idx_fat_mens_plano_situacao_venc` em `faturamento_mensalidades (plano_id, situacao, vencimento) INCLUDE (valor, pago_em, competencia)`.
- `idx_fat_mens_plano_pago` em `faturamento_mensalidades (plano_id, pago_em) WHERE situacao = 'pago' INCLUDE (valor)`.
- `idx_matriculas_school_ano_ativa` em `academico_matriculas (school_id, ano_letivo_id, ativo, situacao) INCLUDE (aluno_id, turma_id)`.
- `idx_resp_aluno_financeiro_ativo` em `responsavel_alunos (aluno_id, responsavel_financeiro) WHERE responsavel_financeiro = true`.
- Avaliar índices existentes de turmas por `school_id, ano_letivo_id, ativo`; criar se o `EXPLAIN` apontar varredura.

### 3.3 Estado do filtro financeiro no cliente

- O estado do usuário é `{ anoLetivoId: string | null, periodo: 1..12 | 'ano', tipo }`; `anoLetivoId = null` significa padrão resolvido pelo servidor.
- A resposta traz `filtrosAplicados` com o ano resolvido; a UI exibe o valor resolvido sem reenviá-lo como se fosse escolha do usuário.
- O recorte de dados é sempre derivado de `filtrosAplicados` da última resposta válida.

## 4. Relacionamentos

- `sessoes_internas.auth_user_id` 1—N `sessoes_internas` (histórico); apenas 1 com `status = 'ativa'` por usuário.
- `sessoes_internas_confirmacoes` N—1 `sessoes_internas` (sessão anterior) e N—1 `auth.users` (credencial).
- `sessoes_portal.auth_user_id` 1—N `sessoes_portal`; várias ativas permitidas.
- Financeiro: `faturamento_planos` 1—N `faturamento_mensalidades`; `faturamento_planos` N—1 `academico_matriculas` → `turmas`; `academico_matriculas` N—1 `people` (aluno); responsável via `responsavel_alunos`.
