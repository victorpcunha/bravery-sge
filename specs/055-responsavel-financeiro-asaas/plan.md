# Implementation Plan: Responsável Financeiro do Aluno e Integração de Cobranças com Asaas (Sandbox)

**Branch**: `055-responsavel-financeiro-asaas` | **Date**: 2026-12-15 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/055-responsavel-financeiro-asaas/spec.md`

## Summary

Entregar em duas fases encadeadas:

1. **Responsável financeiro único por aluno** — nova marcação exclusiva no vínculo `responsavel_alunos` (flag `responsavel_financeiro` + índice único parcial por aluno + RPC atômica), vínculo simétrico no cadastro do aluno (nova aba "Responsáveis" no `PessoaForm`) e no cadastro do responsável (aba "Vínculos"), pendência "Alunos sem responsável financeiro" acionável (contagem por aluno na Visão Geral do Faturamento e na aba Financeiro do Dashboard, lista em dialog com deep link `?edit=<alunoId>&aba=responsaveis` para Usuários), e plano de cobrança usando exclusivamente o responsável financeiro do aluno (com sincronização automática de planos ativos e cancelamento de cobranças pendentes enviadas ao trocar/remover).
2. **Integração com Asaas Sandbox (conta única da Bravery)** — client server-only com configuração via env resolvida por escola (abstração para futuro Modelo B), cliente Asaas por responsável financeiro reaproveitado entre irmãos/planos, envio explícito de mensalidades pendentes como cobranças com `billingType=UNDEFINED` + `invoiceUrl` (Pix, boleto e cartão à vista), sincronização durável de operações externas (outbox) para envio/atualização/cancelamento, webhook público idempotente `/api/webhooks/asaas` com validação de `asaas-access-token`, persistência de eventos e processamento pós-resposta (`after()`), mapeamento de status e visibilidade de link/estado/erro em Cobranças, plano da matrícula e Dashboard.

## Technical Context

**Language/Version**: TypeScript 5, React 19.2, Next.js 16.2.4 (App Router, Route Handlers, `after()` de `next/server`), Node.js runtime.

**Primary Dependencies**: `@supabase/supabase-js` 2.105.3 (admin client `getSupabaseAdmin()`), shadcn/ui + Radix, Tailwind CSS v4, `react-hook-form` + `zod` v4, `sonner` (toasts), `lucide-react`. **Sem novas dependências npm**: client Asaas via `fetch` nativo server-side (padrão `AbortSignal.timeout` já usado em `src/lib/feriados-api.ts`).

**Storage**: PostgreSQL (Supabase) via migrations manuais em `supabase-migrations/` (SQL Editor): `patch_responsavel_financeiro.sql` e `asaas_integracao.sql`.

**Testing**: `npx tsc --noEmit`, `npx eslint` (baseline pré-existente), `npx next build`; smoke de helpers puros com asserts (padrão das specs anteriores); homologação manual Sandbox conforme `quickstart.md` (curl/Postman ou própria UI, túnel/preview para webhook).

**Target Platform**: Aplicação web Next.js responsiva (desktop/mobile); endpoint público HTTPS para webhooks do Asaas.

**Project Type**: Web application full-stack (Server Actions + Route Handler pontual para webhook externo).

**Performance Goals**: Webhook responde `2xx` rapidamente após persistir o evento (processamento em `after()`); envio em lote de 300+ mensalidades processado sequencialmente por item com resumo (enviadas/ignoradas/falhas) e feedback de carregamento; listagens/paginação atuais preservadas (10/pág em Cobranças; lista de pendência paginada client-side ou server-side leve).

**Constraints**: `'use server'` file só exporta funções async (Turbopack); mutações recebem `pessoaId`, validam `validarPermissaoEstrita` e escopo de escola; segredos Asaas somente server-side (`.env.local`, nunca `NEXT_PUBLIC_*`); nenhum dado de cartão trafega/persiste; migrations aplicadas manualmente; tokens do design system; `academico_anos_letivos.status` (não `ativo`); webhook único ponto fora de Server Actions (justificado na Constitution Check).

**Scale/Scope**: Multi-escola por construção (`school_id` em todas as entidades/configurações); conta Asaas única global nesta entrega (Modelo A); preparado para credenciais/subcontas por escola (Modelo B) apenas trocando o resolver de configuração e escopo de cliente/cobrança.

## Constitution & Product Experience Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Constitution

- **I. Server Actions First** — Toda a lógica de negócio permanece em Server Actions: `src/lib/actions/people.ts`, `src/lib/actions/faturamento.ts`, `src/lib/actions/faturamento-asaas.ts`. Helpers puros/neutral (client HTTP, mapeamento de status, cálculo) ficam em `src/lib/*.ts` sem `'use server'`. **Exceção justificada**: `src/app/api/webhooks/asaas/route.ts` (Route Handler) existe apenas para receber chamadas externas do Asaas que não podem chamar Server Actions; é fino (valida token, persiste evento via Supabase admin, agenda processamento com `after()`, responde 200) e delega a lógica ao módulo server-only `src/lib/asaas-webhook.ts` (não exposto ao cliente). Documentado em Complexity Tracking.
- **II. Security First** — Toda action valida pessoa autenticada, escola, permissão (`validarPermissaoEstrita`) e escopo (`validarEscolaDaPessoa`). Webhook valida `asaas-access-token` contra `ASAAS_WEBHOOK_TOKEN`; segredos nunca vão ao client/logs; resposta de erro não expõe segredo.
- **III. Multi-Tenant by Design** — `school_id` em clientes/operações/eventos/config; listas e envios filtram pela escola; resolver `obterConfigAsaas(schoolId)` preparado para Modelo B; superadmin mantém contexto de escola.
- **IV. Design Tokens over Hardcoded Styles** — Badges/telas usando tokens; nenhum hex hardcoded.
- **V. Dark Mode Compatibility** — Componentes shadcn com tokens; badges de sincronização com variantes semânticas.
- **VI. shadcn/ui as UI Standard** — Dialogs, Tabs, Table, Badges, Buttons, Selects, Inputs, Checkbox, AlertDialog/ConfirmDialog oficiais; `ClickablePill` e `StatusBadge` reutilizados.
- **VII. Database Through Migrations** — Duas migrations novas em `supabase-migrations/`; nomes/colunas seguem convenções (`nome_completo`, `status`, `created_at`/`updated_at`).
- **VIII. Auditability First** — Vínculo/responsável financeiro, envio em lote/individual, sync/cancelamento, webhook processado e reprocessamento auditados via `registrarAuditoria`/`registrarAuditoriaAgregada` (módulo `Faturamento`; vínculos no módulo `Usuários` como já ocorre).
- **IX. Feature-Based Architecture** — Actions em `src/lib/actions/[feature].ts`; componentes em `src/components/faturamento/`, `src/components/usuarios/`, `src/components/dashboard/financeiro/`.
- **X. No New Patterns Without Approval** — Sem novas bibliotecas/estado/UI; client HTTP com `fetch` nativo (mesmo padrão de `feriados-api.ts`); `after()` do Next 16 documentado em `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/after.md`.
- **XI. Design System First** — Reutiliza `PageSection`, `PageContainer`, `EmptyState`, `ConfirmDialog`, `StatusBadge`, `Pagination`, `useListagem`, dialogs e tabs existentes; sem novos componentes oficiais compartilhados obrigatórios (os específicos ficam em `src/components/faturamento/`).

### Product Experience

Todos os princípios PE listados em `spec.md` foram revisados e refletidos no plano:
- PE-101/102/103/201–205/301–304: aba "Responsáveis" no cadastro existente; dialog de pendência com objetivo único e ação principal "Vincular responsável"; lista de alunos sem responsável com aluno/turma essenciais; resumo de lote + detalhamento de falhas; Faturamento Visão Geral mantém layout de monitoramento.
- PE-401–405: confirmações para troca de responsável financeiro com pendências enviadas, cancelamento externo/reprocessamento; erros orientam (responsável ausente/inativo/sem CPF/contato, falha de provedor); resultados imediatos (toasts + resumo); loading durante envio; seleção preservada em falha.
- PE-501/502: estados vazios próprios (sem alunos pendentes × filtro sem resultado; sem responsáveis vinculados; nenhuma mensalidade elegível).
- PE-601–604: tabela vira cards em `<md`, áreas de toque ≥ 44px, colunas essenciais preservadas.
- PE-701/703/704: fluxo pendência → lista → cadastro do aluno → retorno; contexto escola/ano sempre visível; ano letivo ativo padrão; responsável financeiro pré-selecionado.
- PE-802: estado de sincronização em destaque textual e com ícone/cor semântica.
- PE-901/902/904/905: badges com rótulo textual ("Não enviada", "Enviada ao Asaas", "Paga", "Erro de sincronização"), toggles acessíveis com `aria-pressed`, navegação por teclado, textos de domínio.

## Project Structure

### Documentation (this feature)

```text
specs/055-responsavel-financeiro-asaas/
├── plan.md              # Este arquivo
├── research.md          # Fase 0 — decisões técnicas e alternativas
├── data-model.md        # Fase 1 — migrations, entidades e transições
├── quickstart.md        # Fase 1 — roteiro de homologação Sandbox
├── contracts/
│   ├── faturamento-actions.md
│   └── asaas-integration.md
├── checklists/
│   └── requirements.md
├── spec.md
└── tasks.md             # Fase 2 (/speckit.tasks — não criado aqui)
```

### Source Code (repository root)

```text
supabase-migrations/
├── patch_responsavel_financeiro.sql      # flag + índice único parcial + RPC atômica
└── asaas_integracao.sql                  # colunas de sync, clientes, operações (outbox), eventos webhook

src/lib/
├── actions/
│   ├── people.ts                         # vínculos do aluno, busca de responsáveis, flag financeira + sync de planos
│   ├── faturamento.ts                    # listar pendência, sync hooks nas ações existentes, plano usa responsável financeiro
│   └── faturamento-asaas.ts              # NOVO: enviar lote/individual, reprocessar, consultar pendências sync
├── asaas.ts                              # NOVO: resolver config por escola (env), client HTTP, erros tipados
├── asaas-status.ts                       # NOVO: mapeamento puro status Asaas ↔ domínio local / classificação
├── asaas-webhook.ts                      # NOVO: processamento server-only do evento persistido (chamado pela rota/reprocessamento)
├── asaas-integracao.ts                   # NOVO: cliente Asaas, outbox durável e estado de sincronização (fundação)
├── faturamento-tipos.ts                  # tipos de sincronização, resultado de envio, aluno sem responsável
├── faturamento-calculo.ts                # helpers puros adicionais (ex.: rotular sincronização)
├── matriculas-regras.ts                  # valida responsável apenas via responsável financeiro do aluno
├── dashboard-config.ts                   # adicionar visualização `financeiro.pendencia-responsavel` (card, permissão faturamento.visao-geral)
└── route-access.ts / navegacao.tsx       # (inalterados; mesma rota /faturamento)

src/app/api/webhooks/asaas/route.ts       # NOVO: POST público, valida asaas-access-token, persiste evento, 200 + after()

src/components/
├── faturamento/
│   ├── visao-geral-client.tsx            # pendência "Alunos sem responsável financeiro" + dialog de lista (/?pendencia=sem-responsavel)
│   ├── alunos-sem-responsavel-dialog.tsx # NOVO: busca/turma, tabela/cards, ação "Vincular responsável"
│   ├── cobrancas-client.tsx              # botão "Enviar ao Asaas", resultado do lote, badges/link/copiar/erro/reprocessar, filtro de estorno/chargeback
│   ├── situacao-badge.tsx                # badge de sincronização Asaas
│   ├── pendencias-sincronizacao-dialog.tsx # NOVO: operações pendentes/erro + eventos de webhook em erro com reprocessar
│   ├── plano-dialog.tsx                  # remove select de responsável; mostra responsável financeiro do aluno; envio individual
│   └── geracao-wizard.tsx                # (revisão de textos: responsável financeiro)
├── matriculas/plano-cobranca-card.tsx    # responsável financeiro somente leitura + link cadastro; envio individual/link/erro
├── usuarios/
│   └── aluno-responsaveis-fields.tsx     # NOVO: seção Responsáveis no cadastro do aluno (busca/adicionar/parentesco/financeiro/remover)
└── dashboard/financeiro/
    └── financeiro-tab.tsx + financeiro-pendencia-responsavel-card.tsx # NOVO card de pendência com link

src/app/(app)/gestao-usuarios/usuarios/
├── page.tsx                              # prop initialTab (?aba=responsaveis) e passagem ao PessoaForm
└── PessoaForm.tsx                        # aba "Responsáveis" (aluno); toggle financeiro na aba "Vínculos" (responsável)
```

**Structure Decision**: Mantém a arquitetura existente (Next App Router + Server Actions + Supabase admin client + shadcn/ui). Novos módulos ficam dentro das features já existentes (`faturamento`, `usuarios`, `dashboard/financeiro`), sem novo módulo de sidebar/aba: a lista de pendência é um dialog dentro de `/faturamento` aberto por query param, e o deep link para o cadastro do aluno usa a tela de Usuários existente (`?edit=<id>&aba=responsaveis`).

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|--------------------------------------|
| Route Handler público `src/app/api/webhooks/asaas/route.ts` (fora de Server Actions) | Terceiros (Asaas) precisam de URL HTTP pública e token de validação; Server Actions não recebem callbacks externos. A rota é fina e delega processamento a módulo server-only, sem expor lógica ao cliente. | Server Action com token secreto na URL — não é o contrato do provedor, exporia endpoint de ação e dificultaria controle de método/headers. |
| Tabela de operações externas (`faturamento_asaas_operacoes`) funcionando como outbox durável | Operações locais (ex.: exclusão de plano, saída, troca de responsável) podem remover/mutar a mensalidade antes de a chamada externa concluir; a fila preserva a intenção e permite reprocessamento sem desfazer a operação local (FR-026). | Chamadas HTTP síncronas sem persistência — perde a intenção em crash/timeout e no delete em cascata; bloquear operação local — viola o requisito de concluir a operação local. |
| RPC SQL para exclusividade do responsável financeiro | Garantir desmarcar anterior + marcar novo atomicamente sob concorrência (índice único parcial sozinho falharia em corrida entre duas atualizações). | Duas chamadas REST em sequência — janela de corrida e estado inconsistente se a segunda falhar. |

## Fases de implementação (para `/speckit.tasks`)

### Fase 1 — Responsável financeiro único e pendência acionável

1. Migration `patch_responsavel_financeiro.sql`: coluna `responsavel_financeiro`, backfill do `principal` (escolhendo um por aluno em caso de duplicidade), índice único parcial `uq_responsavel_financeiro_aluno`, RPC `definir_responsavel_financeiro(p_aluno_id, p_responsavel_id)` com `REVOKE/GRANT` para service_role.
2. `people.ts`: `getVinculosAluno`, `buscarResponsaveis`, atualização de `vincularResponsavel`/`desvincularResponsavel` para flag e exclusividade, sincronização com planos do aluno (`sincronizarResponsavelFinanceiroDoAluno` em `faturamento.ts`) com confirmação/tratamento de cobranças enviadas, auditoria.
3. `faturamento.ts`/`matriculas-regras.ts`/`matriculas-plano.ts`: responsável do plano derivado do responsável financeiro do aluno; remover seleção manual de responsável no plano (`PlanoDialog`, `PlanoCobrancaCard`, `salvarMatriculaComPlano`); geração em massa usa `responsavel_financeiro`; plano pode nascer sem responsável quando aluno ainda não tem, e é preenchido ao definir.
4. `PessoaForm.tsx` + `aluno-responsaveis-fields.tsx`: nova aba "Responsáveis" visível para aluno (lista, busca responsável, parentesco, toggle financeiro, remover; read-only sem permissão de editar usuário); aba "Vínculos" do responsável ganha toggle financeiro por aluno; `page.tsx` lê `?aba=` e repassa `initialTab`.
5. `visao-geral-client.tsx` + `alunos-sem-responsavel-dialog.tsx` + `getVisaoGeral`/`listarAlunosSemResponsavelFinanceiro`: substituir pendência de planos por alunos; dialog com busca/turma, estados vazios, deep link para cadastro com `retorno` (URL codificada do Faturamento com filtros) e reabertura automática da lista ao voltar; abrir por `?pendencia=sem-responsavel` (com `escola`/`ano`/`turma` para contexto).
6. Dashboard Financeiro: `getDashboardFinanceiro` retorna pendência e link; registrar a visualização `financeiro.pendencia-responsavel` em `src/lib/dashboard-config.ts` (tipo `card`, permissão `faturamento.visao-geral`, `defaultActive: true`, tooltip) e renderizar `financeiro-pendencia-responsavel-card.tsx` na aba Financeiro respeitando `visivel(id)`.

### Fase 2 — Integração Asaas Sandbox

1. Migration `asaas_integracao.sql`: colunas de `faturamento_mensalidades` (`asaas_ambiente`, `asaas_billing_type`, `asaas_lock_em`) e novas tabelas `faturamento_asaas_clientes`, `faturamento_asaas_operacoes`, `faturamento_asaas_eventos_webhook` (com `school_id` nullable para escopo/permissão de reprocessamento) + índices/comentários (ver `data-model.md`).
2. `src/lib/asaas.ts`: `obterConfigAsaas(schoolId)` (env `ASAAS_BASE_URL`, `ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN`; deriva `ambiente` sandbox/produção da URL), client `asaasRequest` (headers `access_token`, `User-Agent: bravery-sge`, `Content-Type`, timeout, normalização de erros Asaas, nunca loga chave) e funções `criarCliente`, `atualizarCliente`, `criarCobranca`, `atualizarCobranca`, `cancelarCobranca`, `buscarCobrancasPorReferencia`.
3. `src/lib/asaas-status.ts`: mapeamento puro de status (ver `research.md`).
4. **Fundação da outbox** `src/lib/asaas-integracao.ts`: validação de responsável/CPF/contato, `garantirClienteAsaas` (reserva/reuso em `faturamento_asaas_clientes`), `montarPayloadCobranca`, `enfileirarOperacaoAsaas`, `executarOperacaoAsaas` (lock + reconciliação + chamadas ao client + persistência) e `obterEstadosSincronizacaoAsaas` — criada antes de US1/US3 para permitir que a sincronização de responsável financeiro (US1) enfileire operações sem depender de US3.
5. `src/lib/actions/faturamento-asaas.ts`: `enviarMensalidadesAsaas`, `enviarCobrancaMensalidadeAsaas`, `reprocessarSincronizacaoAsaas`, `listarOperacoesPendentesAsaas`, `listarEventosWebhookComErro`, `reprocessarEventoWebhookAsaas`; claim condicional de lock, validação de elegibilidade/responsável, criação/reuso de customer, enfileiramento + processamento de operações, resultado estruturado e auditoria (incluindo cliente/cobrança individuais).
6. Hooks de sincronização nas actions existentes (`baixarMensalidades`, `isentarMensalidades`, `cancelarMensalidades`, `atualizarPlano`, `excluirPlano`, `tratarSaidaMatricula`, troca/remoção de responsável financeiro) via `enfileirarOperacaoAsaas` (cancelar/atualizar) e tentativa imediata best-effort; falha permanece em erro para reprocessar.
7. Webhook: `src/app/api/webhooks/asaas/route.ts` + `src/lib/asaas-webhook.ts` (validação de token, persistência idempotente por `asaas_event_id`, reabertura de evento em `erro` na reentrega, `after()` para processar, aplicação do status e sincronização, eventos desconhecidos/ignorados auditados); reprocessamento manual de eventos em `erro` via action + dialog de pendências.
8. Tipos + UI: `faturamento-tipos.ts`, `CobrancaItem`/`PlanoDetalhado` com estado de sincronização/invoiceUrl/erro; `cobrancas-client.tsx` botão "Enviar ao Asaas" (seleção), dialog de resultado, badges, link "Abrir fatura"/"Copiar link", filtro de estorno/chargeback (`asaasSituacao`), "Reprocessar sincronização"; `plano-dialog.tsx`/`plano-cobranca-card.tsx` envio individual/link/copiar/erro; pendências de sync/estorno na Visão Geral; dialog de pendências de sincronização (operações + eventos de webhook em erro).
9. Documentação/ambiente: `.env.example` com variáveis Asaas sem valores; `AGENTS.md` atualizado após implementação; roteiro de homologação `quickstart.md`.

## Dependências e riscos

- **Risco**: troca futura Sandbox → Produção com IDs de cliente/cobrança de ambientes diferentes. Mitigação: `ambiente` em clientes/operações e em `faturamento_mensalidades.asaas_ambiente`; para critério "enviada" considerar o ambiente atual; documentar rotina de limpeza/reenvio no go-live.
- **Risco**: timeout do Asaas na criação de cobrança (cobrança criada no provedor sem resposta). Mitigação: antes de reenviar, consultar `GET /v3/payments?externalReference=<mensalidadeId>` e reconciliar (research R6); lock por mensalidade com expiração.
- **Risco**: concorrência na criação de customer do mesmo responsável. Mitigação: reserva atômica em `faturamento_asaas_clientes` (unique `school_id+pessoa_id+ambiente`, `asaas_customer_id` nulo enquanto em criação, claim com expiração).
- **Risco**: volume de envio em lote (300+ chamadas). Mitigação: processamento sequencial, limite configurável por lote (ex.: 500 itens/execução), resultado por item, UI com loading e resumo; sem retry automático infinito.
- **Risco**: webhook sem URL pública no dev. Mitigação: `quickstart.md` orienta túnel (ngrok/cloudflared) ou preview com `ASAAS_WEBHOOK_TOKEN` configurado no Asaas.
- **Risco**: responsável financeiro sem CPF/contato/endereço — validação antes de chamar o Asaas; falha orientada por item; não bloqueia os demais.
