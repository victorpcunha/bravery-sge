# Research — Responsável Financeiro do Aluno e Integração Asaas (Sandbox)

**Feature**: `055-responsavel-financeiro-asaas` | **Date**: 2026-12-15

Decisões técnicas consolidadas a partir do código atual, da spec 055 e da documentação oficial do Asaas consultada em 15/12/2026.

---

## R1 — Exclusividade do responsável financeiro por aluno

**Decision**: Adicionar coluna `responsavel_financeiro BOOLEAN NOT NULL DEFAULT FALSE` em `responsavel_alunos` e criar índice único parcial `CREATE UNIQUE INDEX uq_responsavel_financeiro_aluno ON responsavel_alunos(aluno_id) WHERE responsavel_financeiro = TRUE`. Criar RPC PostgreSQL `definir_responsavel_financeiro(p_aluno_id uuid, p_responsavel_id uuid)` que desmarca os demais vínculos do aluno e marca o alvo na mesma transação; executor restrito a `service_role` (actions usam `getSupabaseAdmin()`). O backfill migra `principal = TRUE` para `responsavel_financeiro = TRUE`, escolhendo um único vínculo por aluno quando houver mais de um `principal` legado (mais recente por `updated_at`, `created_at`).

**Rationale**: O flag de parentesco (`tipo_vinculo`) e o financeiro são dimensões distintas (uma mãe pode ser financeira). O índice parcial garante a invariante no banco mesmo sob concorrência; a RPC evita janela de corrida entre "desmarcar anterior" e "marcar novo" feita em duas chamadas REST. `principal` permanece na tabela como legado e deixa de ser usado para faturamento.

**Alternatives considered**:
- Reutilizar `principal` como responsável financeiro: mistura semântica de contato principal/portal com financeiro; hoje é editado só indiretamente e já existe como dado legado.
- Reutilizar `autorizado_boleto`: flag antiga sem UI e sem garantia de unicidade; renomear poderia confundir dados existentes.
- Apenas validação na action: não impede duplicidade por concorrência ou manipulação direta.

---

## R2 — Vínculo simétrico e deep link no cadastro do aluno

**Decision**: A aba **Responsáveis** entra no `PessoaForm` quando `isAluno` (novo `TabsTrigger value="responsaveis"`), com componente `src/components/usuarios/aluno-responsaveis-fields.tsx`. Dados via novas actions em `people.ts`: `getVinculosAluno(alunoId)` (join responsável com nome/CPF/ativo), `buscarResponsaveis(schoolId, search)` (pessoas com `perfil @> ['responsavel']`, ativas da escola). O cadastro do responsável mantém a aba "Vínculos" ("contato") e ganha o toggle "Responsável financeiro" por aluno, usando as mesmas actions. A página de Usuários passa a ler `?aba=responsaveis` (via `useTabSearchParams` já existente) e repassar `initialTab` ao `PessoaForm`; o deep link fica `/gestao-usuarios/usuarios?edit=<alunoId>&aba=responsaveis`. Edit-only em UI e servidor (`validarPermissaoEstrita` de `gestao-usuarios.usuarios` em `editar`/`criar` conforme ação). A edição de vínculos continua salvando via `vincularResponsavel`/`desvincularResponsavel` (agora com `responsavel_financeiro` e exclusividade); a tela do aluno e a do responsável editam a mesma tabela.

**Rationale**: Reaproveita o modal existente de Usuários e o parâmetro `?edit=` que já abre o cadastro (`src/app/(app)/gestao-usuarios/usuarios/page.tsx` linhas 218–238); evita criar nova rota/módulo de abas. Mantém `responsavel_alunos` como fonte única.

**Alternatives considered**:
- Nova tela de vínculo no Faturamento: duplicaria o cadastro de pessoas e regras de permissão.
- Listar Usuários filtrado por nome via query string: exigiria suportar filtros por URL na listagem e ainda faria o usuário abrir o aluno manualmente; abrir o próprio cadastro é mais direto.

---

## R3 — Pendência e lista de "Alunos sem responsável financeiro"

**Decision**: Em `getVisaoGeral`, a pendência `sem_responsavel` passa a contar **alunos distintos** com matrícula ativa (`academico_matriculas.ativo = true AND situacao = 'Ativo'`, ano letivo e filtro de turma do contexto) cujo aluno não possui `responsavel_alunos.responsavel_financeiro = TRUE` (opcionalmente considerando responsável ativo). A ação passa a ser "Ver alunos sem responsável financeiro" com `href: '/faturamento?pendencia=sem-responsavel'`. `visao-geral-client.tsx` lê esse query param (via `useTabSearchParams`) e abre o dialog `AlunosSemResponsavelDialog`, que consome nova action `listarAlunosSemResponsavelFinanceiro(schoolId, { anoLetivoId, turmaId?, busca?, page? }, pessoaId?)` com permissão de visualização de Faturamento (`faturamento.visao-geral` ou `faturamento.cobrancas`) e escopo de escola. A lista mostra aluno, turma, plano ativo (valor/período) quando houver, busca por nome e filtro de turma, paginação 10/pág e estados vazios distintos. Ação "Vincular responsável" navega para `/gestao-usuarios/usuarios?edit=<alunoId>&aba=responsaveis` (preservando `escola`/`ano` do contexto no estado/URL de retorno via query opcional `retorno=/faturamento?...` ou sessionStorage; o dialog abre novamente ao voltar com `pendencia=sem-responsavel`). Para o Dashboard Financeiro, `getDashboardFinanceiro` retorna `pendenciaResponsavelFinanceiro: { quantidade, href }` (somente se o usuário visualiza algum recurso de Faturamento) e o card `FinanceiroPendenciaResponsavelCard` exibe contagem + botão para o mesmo link `/faturamento?pendencia=sem-responsavel&escola=...&ano=...`.

**Rationale**: Contagem por aluno (distintos) elimina a confusão "4 planos" e cobre alunos que ainda nem têm plano. Dialog dentro de `/faturamento` evita criar rota/módulo de aba (o sistema tem 1 aba por menu/módulo, máximo 6). Query param no link permite deep link do Dashboard e reabertura ao retornar. O caminho de retorno é explícito: a ação "Vincular responsável" abre `/gestao-usuarios/usuarios?edit=<alunoId>&aba=responsaveis&retorno=<url codificada do /faturamento com pendencia, escola, ano e turma>`, e o `PessoaForm` exibe a ação "Voltar ao Faturamento" quando `retorno` é um caminho interno `/faturamento...`; a Visão Geral lê `pendencia`, `escola`, `ano` e `turma` da URL e reabre o dialog recarregando a lista já com os filtros preservados.

**Alternatives considered**:
- Nova página `/faturamento/sem-responsavel`: exigiria novo módulo de aba/rota e mais manutenção no `tab-routes.tsx`.
- Filtrar Cobranças por "sem responsável": Cobranças lista mensalidades, não alunos elegíveis sem plano; não atende o caso de aluno ainda sem plano.

---

## R4 — Plano de cobrança usa exclusivamente o responsável financeiro do aluno

**Decision**: `faturamento_planos.responsavel_id` continua sendo a coluna do plano, mas passa a ser **derivado** de `responsavel_alunos.responsavel_financeiro` do aluno:
- Geração em massa (`resolverPlanos`/`carregarResponsaveisPrincipais`): busca `responsavel_financeiro = true` do aluno (vínculo com pessoa ativa; se ausente/nulo, plano nasce com `responsavel_id = null` — a pendência cobre o aluno).
- Plano individual (`criarPlanoIndividual`, `atualizarPlano`, `salvarMatriculaComPlano`): ignora responsável enviado pelo client e usa o responsável financeiro atual do aluno; se o aluno não tiver responsável financeiro ativo, falha com "Defina o responsável financeiro do aluno antes de criar o plano" e orientação para a aba Responsáveis. `PlanoCobrancaCard` e `PlanoDialog` deixam de mostrar Select de responsável e exibem o nome do responsável financeiro (ou aviso + link para o cadastro do aluno).
- Ao marcar/trocar/remover responsável financeiro (`vincularResponsavel`/`desvincularResponsavel`/RPC), a action chama `sincronizarResponsavelFinanceiroDoAluno(alunoId, novoResponsavelId, pessoaId)` em `faturamento.ts`: atualiza `responsavel_id` dos planos ativos do aluno (matrículas do aluno com `situacao = 'ativo'`), audita por plano; para mensalidades pendentes já enviadas ao Asaas, enfileira operação `cancelar` (e limpa vínculo externo? mantém histórico) para que sejam reenviadas ao novo responsável (FR-009/FR-026). Antes de trocar/remover com pendências enviadas, a UI exige confirmação explícita.

**Rationale**: Fonte única reduz divergência e evita múltiplos clientes no Asaas para o mesmo aluno; mantém compatibilidade com relatórios/queries existentes que leem `faturamento_planos.responsavel_id`.

**Alternatives considered**:
- Deixar `responsavel_id` independente por plano: permitiria divergência e múltiplos clientes, contrariando a decisão da spec.

---

## R5 — Configuração e client HTTP do Asaas

**Decision**: Módulo `src/lib/asaas.ts` (neutro, server-only, sem `'use server'`):
- `obterConfigAsaas(schoolId: string)` retorna `{ ambiente: 'sandbox' | 'producao', baseUrl, apiKey, webhookToken }` lendo `ASAAS_BASE_URL` (padrão `https://api-sandbox.asaas.com/v3`), `ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN`; `ambiente` derivado da URL (`api-sandbox.asaas.com` → sandbox; `api.asaas.com` → producao). Ignora `schoolId` nesta entrega (Modelo A), mas a assinatura já é por escola para futura tabela de credenciais/subcontas (Modelo B). Lança erro amigável se `ASAAS_API_KEY` ausente.
- `asaasRequest<T>(config, method, path, body?)` com `fetch` nativo, `Content-Type: application/json`, `User-Agent: bravery-sge`, header `access_token: config.apiKey`, `AbortSignal.timeout(15000)`, parse de `{ errors: [{code, description}] }` em `AsaasApiError { status, code, description }`; nunca loga headers/chave; mensagens de erro para usuário são sanitizadas.
- Funções: `criarClienteAsaas`, `atualizarClienteAsaas`, `criarCobrancaAsaas` (`POST /v3/payments`), `atualizarCobrancaAsaas` (`PUT /v3/payments/{id}` — exige `billingType`, `value`, `dueDate`), `cancelarCobrancaAsaas` (`DELETE /v3/payments/{id}`), `listarCobrancasPorExternalReference` (`GET /v3/payments?externalReference=<id>`) para reconciliação em timeout/retry.

**Rationale**: `fetch` nativo evita nova dependência (Constitution X) e segue padrão de `src/lib/feriados-api.ts` (`AbortSignal.timeout`). A assinatura por escola isola o Modelo A no resolver.

**Alternatives considered**:
- SDK oficial Asaas: nova dependência não aprovada; client HTTP é pequeno.
- Tabela de credenciais agora: desnecessária para conta única; segredo em banco exigiria criptografia/gestão extra; fica para a spec do Modelo B.

---

## R6 — Cliente Asaas por responsável financeiro (idempotência e concorrência)

**Decision**: Nova tabela `faturamento_asaas_clientes` (`school_id`, `pessoa_id`, `ambiente`, `asaas_customer_id` nullable, `reservado_em`, `created_at`, `updated_at`; unique `(school_id, pessoa_id, ambiente)`; unique parcial `(school_id, ambiente, asaas_customer_id)` onde não nulo). Fluxo `garantirClienteAsaas(schoolId, responsavelId, config)`:
1. Consulta vínculo existente com `asaas_customer_id` → reutiliza.
2. Se não existe, tenta `INSERT ... ON CONFLICT DO NOTHING` com `asaas_customer_id = NULL`, `reservado_em = now()`. Se inseriu (é o dono da reserva): cria cliente no Asaas (`POST /v3/customers` com `name = nome_completo`, `cpfCnpj = cpf` só dígitos, `email`, `phone`/`mobilePhone` (whatsapp/telefone_celular), endereço disponível (`address`, `addressNumber`, `complement`, `province`, `postalCode`), `externalReference = "{schoolId}:{pessoaId}"`), atualiza a linha com `asaas_customer_id` e limpa reserva. Se conflito: lê a linha; se tem id, reutiliza; se `asaas_customer_id` nulo e reserva recente (< 2 min), retorna erro temporário "Cadastro do responsável no Asaas em andamento — tente novamente"; se reserva expirada, reivindica com `UPDATE ... WHERE asaas_customer_id IS NULL AND reservado_em < now() - interval '2 minutes'` (ou tenta consultar no Asaas por `externalReference` antes de criar).
3. Validação prévia: nome completo, CPF (usar `cpfValido` existente do Censo; 11 dígitos) e ao menos um contato (email ou whatsapp/telefone_celular); senão falha orientada sem chamar o Asaas.
4. Timeout na criação: antes de recriar, consultar `GET /v3/customers?cpfCnpj=...` ou `externalReference` para reconciliar (o Asaas permite clientes duplicados).

**Rationale**: Um cliente por responsável atende irmãos/planos; a reserva evita duplicidade em chamadas concorrentes. `externalReference` permite reconciliação.

**Alternatives considered**:
- Reutilizar `faturamento_planos.asaas_customer_id`: fica no plano, duplicaria clientes entre planos/irmãos e não tem unicidade.
- Confiar só na consulta prévia: duas requisições simultâneas ainda criariam dois clientes.

---

## R7 — Criação e atualização de cobranças (formas de pagamento)

**Decision**: `POST /v3/payments` com payload:
```json
{
  "customer": "<asaas_customer_id>",
  "billingType": "UNDEFINED",
  "value": 450.00,
  "dueDate": "2026-08-10",
  "description": "Mensalidade 08/2026 - <escola> - <aluno>",
  "externalReference": "<faturamento_mensalidades.id>"
}
```
`billingType: UNDEFINED` permite ao pagador escolher na Fatura (`invoiceUrl`) entre Pix, boleto e cartão à vista habilitados na conta. Armazenar `asaas_payment_id`, `asaas_status` (status retornado), `invoice_url`, `asaas_billing_type`, `asaas_ambiente`, `sincronizado_em`. Não enviar `installmentCount`/`installmentValue`; nenhum dado de cartão no SGE. Atualização via `PUT /v3/payments/{id}` enviando `{ billingType: row.asaas_billing_type || 'UNDEFINED', value, dueDate, description }`; cancelamento via `DELETE /v3/payments/{id}` (retorna `deleted: true`; atualiza status local para `DELETED` via resposta/evento). Só atualizar/cancelar cobrança cujo status externo ainda permita (pendente/vencido/aguardando análise); se já paga, não alterar e registrar divergência.

**Rationale**: Documentação oficial: `UNDEFINED` = pagador escolhe forma habilitada na Fatura; cartão à vista é informado na página do Asaas; `externalReference` = campo livre para conciliação; `PUT` permite atualizar valor/vencimento enquanto aguardando pagamento/vencida; `DELETE` remove cobrança não paga.

**Alternatives considered**:
- Cobranças separadas por método: exigiria escolher método antes e mais registros; um link por mensalidade é mais simples para o responsável.
- Checkout transparente/cartão via API: exigiria dados de cartão no SGE (PCI) e mais complexidade; fora do escopo.

---

## R8 — Envio explícito, lock e outbox de sincronização

**Decision**: Nova tabela `faturamento_asaas_operacoes` (outbox) com `id`, `school_id`, `mensalidade_id` (FK SET NULL), `plano_id` (FK SET NULL), `ambiente`, `acao` (`enviar` | `atualizar` | `cancelar`), `situacao` (`pendente` | `processando` | `concluida` | `erro`), `payload` JSONB (snapshot mínimo: `asaas_payment_id`, `value`, `dueDate`, `billingType`, `mensalidade_id`), `erro`, `tentativas`, `created_at`, `updated_at`, `processado_em`. Fluxo de envio (`enviarMensalidadesAsaas(ids, pessoaId)` em `faturamento-asaas.ts`):
1. Valida permissão `faturamento.cobrancas` `criar` (envio) e escopo de escola de cada item.
2. Limita o lote (ex.: 500 itens) e processa sequencialmente; para cada mensalidade: carrega plano/matrícula/aluno/situação; ignora se `situacao != 'pendente'` ou já enviada no ambiente atual (`asaas_payment_id` + `asaas_ambiente`); valida responsável financeiro ativo/CPF/contato; adquire lock condicional `UPDATE faturamento_mensalidades SET asaas_lock_em = now() WHERE id = ? AND (asaas_payment_id IS NULL OR asaas_ambiente <> ?) AND (asaas_lock_em IS NULL OR asaas_lock_em < now() - interval '2 minutes')` com retorno; se não adquiriu, reporta "já enviada/em andamento".
3. Antes de criar, reconcilia por `externalReference` (`GET /v3/payments?externalReference=<id>`): se já existe cobrança criada em tentativa anterior, adota os dados em vez de duplicar; senão cria cliente (R6) e cobrança (R7); persiste dados/link/status; limpa lock; registra auditoria agregada (`enviadas`, `ignoradas`, `falhas`).
4. Falha: limpa lock, registra operação `erro`/`erro_sincronizacao` com motivo sanitizado, não bloqueia os demais.
5. Duplo clique/concorrência: lock condicional + unique `asaas_payment_id` + reconciliação por `externalReference`.
Ações locais (`baixarMensalidades`, `isentarMensalidades`, `cancelarMensalidades`, `atualizarPlano`, `excluirPlano`, `tratarSaidaMatricula`, troca/remoção de responsável financeiro): enfileiram operação (`cancelar` para baixa manual/isenção/cancelamento/remoção; `cancelar` e `enviar` conforme atualização de plano/competências removidas; `atualizar` para valor/vencimento; `cancelar` para saída/troca de responsável) e tentam processar imediatamente; falha mantém a operação em `erro`/`pendente` para `reprocessarSincronizacaoAsaas(mensalidadeId|operacaoId, pessoaId)`. Operações cujo registro local foi excluído permanecem com `mensalidade_id NULL` e snapshot no `payload`, exibidas como "Sincronizações pendentes com o Asaas" (pendência na Visão Geral) com ação de reprocessar. Para "baixa manual" de mensalidade já enviada: cancelar cobrança externa pendente (uma vez que o pagamento será registrado localmente); se provedor falhar, a baixa local permanece e a operação fica pendente.

**Rationale**: Atende FR-021/FR-026 com durabilidade e permite reprocessamento mesmo quando a mensalidade/plano deixa de existir (delete em cascata). Lock evita duplicidade em envio concorrente.

**Alternatives considered**:
- Chamadas síncronas sem tabela de operações: perde intenção em falha/timeout e em exclusão do plano.
- Bloquear ações locais até o provedor responder: pior UX e viola "operação local é concluída".

---

## R9 — Webhook: recepção, autenticação, idempotência e processamento

**Decision**: Route Handler `src/app/api/webhooks/asaas/route.ts` (`export const runtime = 'nodejs'`, `export const dynamic = 'force-dynamic'`):
1. Valida header `asaas-access-token` contra `ASAAS_WEBHOOK_TOKEN` (comparação em tempo constante simples; se env vazio, recusa 503/500 sem processar). Inclui também `User-Agent`/`Content-Type` apenas na saída para o Asaas (não há requisição).
2. Lê JSON; extrai `id` (id do evento), `event`, `payment`. Se payload inválido/sem id → 400.
3. Persiste em `faturamento_asaas_eventos_webhook` (`asaas_event_id UNIQUE`, `evento`, `asaas_payment_id`, `payload`, `situacao='recebido'`) com `INSERT ... ON CONFLICT (asaas_event_id) DO NOTHING`. Se já existe: `processado`/`ignorado` → responde 200 sem processar; `erro`/`recebido` antigo → reabre (`situacao='recebido'`, `erro=NULL`, `processado_em=NULL`) e agenda novamente, respondendo 200. Falha de banco → 500 (Asaas reenvia).
4. Agenda processamento com `after(() => processarEventoWebhookAsaas(eventoId))` (Next 16 `after` de `next/server`, documentado em `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/after.md`) e responde `200 { received: true }` rapidamente. Fallback: se `after` não estiver disponível no runtime de deploy, processar inline com timeout curto (mantém 200 só depois de persistir; nunca perde o evento).
5. `src/lib/asaas-webhook.ts` (server-only, sem `'use server'`): carrega evento; se já `processado`/`ignorado`, no-op; identifica mensalidade por `asaas_payment_id` (e, se ausente, por `payment.externalReference = mensalidade.id` para reconciliar cobrança criada mas não persistida), persistindo `school_id` derivado no evento; aplica mapeamento de status (R10); atualiza evento para `processado`/`ignorado`/`erro` com `erro` e `processado_em`; audita módulo `Faturamento` com `pessoa_id = null` (sistema). Eventos desconhecidos são gravados como `ignorado` com motivo, nunca 500.
6. Reprocessamento manual: `reprocessarEventoWebhookAsaas(eventoId, pessoaId)` em `faturamento-asaas.ts` valida `faturamento.cobrancas` `editar` e escopo de escola (via `school_id`/mensalidade; sem escola exige superadmin), reabre o evento em `erro` e chama `processarEventoWebhookAsaas(eventoId, { forcar: true })`; lista eventos em `erro` em `listarEventosWebhookComErro` para o dialog de pendências de sincronização. Auditado.

**Rationale**: Fluxo recomendado pela doc Asaas: persistir evento → responder 200 rápido → processar idempotente; `at-least-once` com id do evento; `asaas-access-token` como header de auth; retentativas/limite de falhas do provedor. `after()` está disponível no Next 16 e roda após a resposta sem bloquear o Asaas.

**Alternatives considered**:
- Processar tudo antes de responder: risco de timeout do Asaas e retentativas em cascata; processamento pesado deve ficar fora da resposta.
- Não persistir eventos (só processar): perde idempotência e reprocessamento em falha.

---

## R10 — Mapeamento de status Asaas ↔ domínio local

**Decision**: `src/lib/asaas-status.ts` (puro):

| Status Asaas | Ação local | Observação |
|---|---|---|
| `RECEIVED`, `CONFIRMED`, `RECEIVED_IN_CASH` | Se `situacao` local ≠ `pago`: `situacao='pago'`, `pago_em = paymentDate || clientPaymentDate || hoje`, `forma_baixa='Asaas'`, `baixa_por=null`; atualizar `asaas_status`, `sincronizado_em` | Nunca regride `pago`; se já pago, só atualiza `asaas_status`/`sincronizado_em` |
| `PENDING`, `OVERDUE`, `AWAITING_RISK_ANALYSIS`, `DUNNING_REQUESTED`, `DUNNING_RECEIVED` | Atualiza só `asaas_status`/`sincronizado_em`; `situacao` permanece (se `pago`, não regride) | "Vencida" continua derivada no SGE |
| `REFUNDED`, `REFUND_REQUESTED`, `REFUND_IN_PROGRESS`, `CHARGEBACK_REQUESTED`, `CHARGEBACK_DISPUTE`, `AWAITING_CHARGEBACK_REVERSAL` | Atualiza `asaas_status`/`sincronizado_em`; **não** apaga `pago`/histórico; estado exibido como "Estornada/Chargeback"; gera pendência na Visão Geral | Tratamento manual (decisão humana), sem exclusão silenciosa |
| `PAYMENT_DELETED` / `deleted: true` | Atualiza `asaas_status='DELETED'`/`sincronizado_em`; se pendente, mantém registro e exibe "Removida no Asaas" (permite reenvio explícito) | Não recria automaticamente |

Estados exibidos na UI (`sincronizacaoAsaas`): `nao_enviada` (sem `asaas_payment_id`), `enviada` (pendente/vencida com id e status operacional), `paga` (situação pago + status pago), `estornada_chargeback` (status problemático), `erro` (operação em erro/pendente), `removida` (`DELETED`). Mapeamento puro testável.

**Rationale**: Mantém a regra central do Faturamento (situações armazenadas `pendente/pago/cancelado/isento`; "Vencida" derivada) e atende FR-023/FR-024.

**Alternatives considered**:
- Criar novas situações locais para vencida/estorno: quebraria checks/constraints, relatórios e regra única de cálculo.

---

## R11 — Permissões e auditoria

**Decision**:
- Vínculo no cadastro do aluno (aba Responsáveis) e ações de responsável: permissão de `gestao-usuarios.usuarios` (`editar` para alterar/remover; leitura do cadastro já validada pela tela de Usuários); ações expostas só com validação de escola. `vincularResponsavel`/`desvincularResponsavel`/`definirResponsavelFinanceiro` recebem `pessoaId` e auditam em `Usuários` (entidade `responsavel_alunos`), com registro do financeiro anterior/novo.
- Lista de pendência: `faturamento.visao-geral` ou `faturamento.cobrancas` (`visualizar`), escopo `validarEscolaDaPessoa`.
- Envio individual/lote/reprocessamento: `faturamento.cobrancas` `criar` (envio) e `editar` (reprocessar/cancelar sincronização, reprocessar evento de webhook), escopo de escola por item; auditoria em `Faturamento`: agregada para lote (`{operacao:'envio_asaas', quantidade, enviadas, ignoradas, falhas}`), individual para criação/reuso de cliente (`faturamento_asaas_clientes`) e criação/atualização/cancelamento de cobrança (`faturamento_mensalidades`) com escola, usuário, data/hora e IDs externos (sem segredo).
- Webhook: sem pessoa; auditoria sistema (`pessoa_id = null`) em `Faturamento`, entidade `faturamento_asaas_eventos_webhook`/`faturamento_mensalidades`, com escola derivada da mensalidade quando identificada; reprocessamento manual auditado com o usuário que o acionou.
- Hooks de sincronização nas ações existentes não relaxam permissões: mantêm a validação já existente em `faturamento.cobrancas` e apenas registram operações/auditoria adicionais.

**Rationale**: Segue padrão do projeto (`validarPermissaoEstrita`, `pessoaId` em mutações, auditoria best-effort).

---

## R12 — UI e componentes (design system)

**Decision**: Nenhum componente novo compartilhado em `components/ui`; componentes específicos em `components/faturamento` e `components/usuarios`. Padrões:
- Badge de sincronização (`situacao-badge.tsx` estendido ou `SincronizacaoAsaasBadge`): texto explícito + ícone (CircleDashed, Send, CheckCircle2, AlertTriangle, RotateCcw, Banknote/Undo2), variantes semânticas via `StatusBadge`/tokens; nunca só cor.
- Cobranças: barra de ações em massa ganha botão "Enviar ao Asaas" (só quando há pendentes selecionadas e `pode.criar('faturamento.cobrancas')`) com `ConfirmDialog`/Dialog mostrando quantidade/valor total; após processar, dialog de resultado (resumo + tabela/lista de falhas com motivo e próximo passo, sem truncar); linhas com botões "Abrir fatura" (link externo `target="_blank" rel="noopener noreferrer"`), "Copiar link" (clipboard + toast) e "Reprocessar" quando erro; filtro adicional de sincronização (`asaasSituacao=estorno_chargeback`) lido via `useTabSearchParams`.
- Cobranças mobile: cards em `<md` (padrão já existente? verificar e manter) com aluno, turma, competência, valor, situação, sincronização e ações; tabela em `≥md` com coluna de sincronização/ações.
- Plano (`plano-dialog.tsx`, `plano-cobranca-card.tsx`): bloco do responsável financeiro somente leitura (nome + link "Alterar no cadastro do aluno" quando permitido); por mensalidade, estado de sincronização, link "Abrir fatura"/"Copiar link" e "Enviar ao Asaas"/"Reprocessar" quando aplicável.
- Dialog "Alunos sem responsável financeiro": `DialogContent` padrão (`p-0 gap-0 flex flex-col max-h-[90vh]`, header `shrink-0`), `FilterBar`/busca + Select turma, tabela desktop/cards mobile, `Pagination` 10/pág, `EmptyState` contextual; botão "Vincular responsável" navega via `router.push` (respeitando abas internas) com `?edit=<alunoId>&aba=responsaveis&retorno=<url codificada /faturamento?pendencia=sem-responsavel&escola&ano&turma>`; `PessoaForm` exibe ação "Voltar ao Faturamento" quando `retorno` é caminho interno `/faturamento`.
- Dialog "Pendências de sincronização" (`?pendencia=sync-asaas`): lista operações `pendente`/`erro` e eventos de webhook em `erro` com ação de reprocessar por item; mesmo padrão de `DialogContent` + estados vazios.
- Cadastro do aluno: aba "Responsáveis" usa `FormCard` + lista de vínculos com pills de parentesco, `Checkbox`/botão toggle "Responsável financeiro" com `aria-pressed`/descrição, busca com debounce (padrão `SearchInput`/combobox existente) e `ConfirmDialog` ao remover/transferir com pendências; `readOnly` derivado de `usePermissoes` (`gestao-usuarios.usuarios` editar).
- Dashboard Financeiro: card de pendência usa `PageSection`/`Card` + `StatCard`/botão outline "Ver alunos" alinhado ao layout da aba; visualização `financeiro.pendencia-responsavel` registrada em `src/lib/dashboard-config.ts` (`type:'card'`, `defaultActive:true`, permissão `faturamento.visao-geral`, tooltip) para aparecer na Configuração do Dashboard e ser controlada por `visivel(id)`.

**Rationale**: Atende PE e Constitution XI sem introduzir padrões visuais novos.

---

## R13 — Testes e homologação

**Decision**: Sem framework de testes no projeto (padrão das specs anteriores): validar com `npx tsc --noEmit`, `npx eslint` (sem novos achados), `npx next build`, smoke de helpers puros (`asaas-status`, validações de responsável financeiro, cálculo/resumo de envio, `resolverConfiguracao` etc.) com `node`/tsx se disponível ou script temporário removido. Homologação Sandbox manual detalhada em `quickstart.md`: configurar `.env.local` (sem expor chave), criar aluno/responsável financeiro, gerar plano/mensalidades, enviar ao Asaas, conferir cliente/cobrança, simular pagamento (PIX/boleto confirmando na interface do Sandbox; cartão com `4444 4444 4444 4444`), receber webhook via túnel/preview, validar idempotência (reenviar evento/duplicar), cancelamento local, erro/reprocessamento.

**Rationale**: Alinhado ao histórico do repositório (build + smoke manual + auditoria de UI).
