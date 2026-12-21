# Implementation Plan: Faturamento Automático e Financeiro no Portal do Responsável

**Branch**: `056-faturamento-automatico-portal` | **Date**: 2026-12-20 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/056-faturamento-automatico-portal/spec.md`

## Summary

Automatizar o ciclo de faturamento e abrir o Financeiro no Portal do Responsável em duas frentes integradas:

1. **Geração de planos e emissão externa automáticas** — ao salvar/ativar uma configuração de faturamento, gerar planos e mensalidades das matrículas ativas elegíveis existentes; ao criar uma matrícula nova elegível (inclusive no meio do ano), gerar automaticamente o plano a partir do mês de ingresso. Enfileirar automaticamente as cobranças externas elegíveis no outbox durável existente e processá-las em segundo plano em lotes limitados, com retentativa/backoff, idempotência e reprocessamento, sem o fluxo manual "Enviar ao Asaas" aluno por aluno.
2. **Módulo Financeiro no Portal do Responsável** — nova tela no portal para qualquer responsável vinculado ao aluno (financeiro ou não) visualizar todas as mensalidades dos planos do aluno na escola, com situação textual, histórico de pagas e ações "Abrir fatura"/"Copiar link"; visibilidade configurável por escola no card "Portal do Responsável"; confirmação de pagamento pelo webhook existente e baixa manual ("Registrar pagamento") preservada para dinheiro.

## Technical Context

**Language/Version**: TypeScript 5, React 19.2, Next.js 16.2.4 (App Router, Server Actions, Route Handler pontual para cron), Node.js runtime, PostgreSQL (Supabase).

**Primary Dependencies**: `@supabase/supabase-js` 2.105.3 (`getSupabaseAdmin()`), shadcn/ui + Radix, Tailwind CSS v4, `zod` v4, `react-hook-form`, `sonner`, `lucide-react`. Cliente Asaas existente via `fetch` nativo (`src/lib/asaas.ts`). **Sem novas dependências npm**.

**Storage**: Supabase PostgreSQL; única migration nova `supabase-migrations/patch_faturamento_automatico_portal.sql` (a aplicar manualmente via SQL Editor): coluna `schools.portal_vis_financeiro BOOLEAN NOT NULL DEFAULT TRUE` + comentário e índice de varredura da fila em `faturamento_asaas_operacoes (situacao, updated_at) WHERE situacao IN ('pendente','erro')`. Reutiliza todas as tabelas existentes de faturamento, matrículas, responsáveis, escolas, operações outbox, clientes e eventos de webhook.

**Testing**: Sem suíte automatizada no projeto (convenção atual): validação por `npx tsc --noEmit`, `npx eslint` (baseline pré-existente), `npx next build`, smoke de helpers puros com asserts em Node quando aplicável (elegibilidade, estado de sincronização, agrupamento) e homologação manual conforme `quickstart.md` (UI + banco + Asaas Sandbox). Sem nova biblioteca de testes.

**Target Platform**: Aplicação web Next.js responsiva (desktop/mobile), implantada na Vercel; webhooks e rotina agendada acessíveis por HTTPS; Asaas Sandbox/Produção conforme ambiente configurado.

**Project Type**: Aplicação web full-stack única (Server Actions + Route Handlers finos para webhook/cron).

**Performance Goals**: Portal Financeiro carrega lista de até 24 mensalidades de um aluno em até 2 s em conexão padrão, sem chamar o provedor na leitura; ao salvar configuração para 300 matrículas, geração local dos planos/mensalidades conclui em até 5 min sem ação por aluno; fila automática processa em lotes limitados por invocação (orçamento de tempo e itens), sem bloquear UI nem portal, alcançando ≥99% de sucesso após retentativas em até 24 h; consultas do portal reutilizam cobranças existentes (sem duplicar).

**Constraints**: Constituição do projeto (Server Actions primeiro, segurança server-side, multi-tenant por `school_id`, Design System/tokens, migrations, auditoria, sem novos padrões sem aprovação); `'use server'` exporta apenas funções async; segredos Asaas e `CRON_SECRET` somente server-side; nenhum dado de cartão no SGE; `academico_anos_letivos.status` (string) e não `ativo`; fila em `faturamento_asaas_operacoes` já possui lock/idempotência por mensalidade; Vercel serverless não mantém processo longo nem `after()` confiável (observado em produção na spec 055 — o webhook precisou de processamento síncrono); migrações aplicadas manualmente pelo SQL Editor.

**Scale/Scope**: Multi-escola por construção; conta Asaas única por ambiente (Modelo A atual; Modelo B fora do escopo); escola-padrão com 300–1.000 alunos e até 12 mensalidades/aluno/ano; lote de validação de 1.000 mensalidades pendentes na fila; portal restrito aos alunos vinculados de cada responsável (poucos registros por consulta); sem histórico/card de histórico nesta entrega.

## Constitution & Product Experience Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Constitution

- **I. Server Actions First** — Toda lógica de negócio fica em Server Actions e módulos server-only neutros reutilizados por elas (`src/lib/actions/faturamento.ts`, `faturamento-asaas.ts`, `portal-financeiro.ts`, `matriculas.ts`, `people.ts`; helpers em `src/lib/faturamento-automatico.ts`, `src/lib/asaas-fila.ts`, `src/lib/asaas-integracao.ts` e `src/lib/portal-modulos.ts`/`portal-escola.ts`). **Exceção justificada**: `src/app/api/cron/asaas/route.ts` é um gatilho fino de infraestrutura (valida `CRON_SECRET`, chama o processador de fila e devolve JSON), pois a Vercel precisa de endpoint HTTP para cron; não contém lógica de negócio. O webhook existente permanece fino com processamento síncrono para confiabilidade.
- **II. Security First** — Ações internas validam permissão estrita e escola; ações do portal revalidam `validarVinculoPortal` + `exigirModuloVisivel('financeiro')` + matrícula ativa na escola do aluno e pertinência da mensalidade ao aluno; cron exige segredo/token; nenhum segredo vai ao cliente; mensagens de erro do provedor são sanitizadas.
- **III. Multi-Tenant by Design** — Todos os planos, mensalidades, operações, fila e configurações carregam `school_id`; varredura/fila processam por escola/ambiente; portal isola pela escola do slug e vínculo do aluno; superadmin mantém contexto de escola.
- **IV. Design Tokens over Hardcoded Styles** — Novas telas/badges/estados usam apenas tokens (`bg-card`, `text-muted-foreground`, `border-border`, etc.) e componentes oficiais.
- **V. Dark Mode Compatibility** — Componentes shadcn/tokens garantem light/dark; badges usam variantes semânticas + texto.
- **VI. shadcn/ui as UI Standard** — Portal Financeiro e estados usam `PageContainer`, `PageHeader`, `PageSection`, `Card`, `Table`, `Badge/StatusBadge`, `Button`, `EmptyState`, `Tooltip`, `Separator`; sem componentes nativos estilizados.
- **VII. Database Through Migrations** — Nova migration em `supabase-migrations/` com convenção de nomes; nenhuma alteração manual de schema.
- **VIII. Auditability First** — Geração automática, enfileiramento/emissão, retentativa/reprocessamento, pagamento por webhook e baixa manual auditados em `Faturamento` (origem sistema/automática quando aplicável); configuração do módulo no portal auditada pelo fluxo existente de Unidade Escolar/Portal.
- **IX. Feature-Based Architecture** — Novos arquivos em `src/lib/actions/` (feature `faturamento`/`portal-financeiro`), `src/components/faturamento/`, `src/components/portal/`, `src/app/portal/[slug]/aluno/financeiro/` e `src/app/api/cron/asaas/`.
- **X. No New Patterns Without Approval** — Nenhuma biblioteca/estado/UI novo; reutiliza outbox existente, Server Actions, padrão de flag de módulo do portal (spec 040) e Route Handler cron fino. Processamento em segundo plano via cron + disparo oportunista é extensão justificada do outbox existente (ver Complexity Tracking e research R2).
- **XI. Design System First** — Reutiliza layout de listagem/cards mobile do portal já usado em Documentos/Boletim e componentes oficiais; componentes específicos ficam em `src/components/portal/` e `src/components/faturamento/`.

### Product Experience

Todos os princípios PE de `spec.md` foram revisados e traduzidos em decisões do plano:
- **PE-101/102/103**: Portal Financeiro tem objetivo único (consultar/pagar mensalidades do aluno visualizado) com ação principal "Abrir fatura"; Configuração mantém ação principal "Salvar configuração" e comunica geração automática; na gestão, pendências da automação têm ação única de correção.
- **PE-201/202/203/204/205**: No portal, aluno e mensalidades em aberto/vencidas vêm primeiro; contexto do aluno no cabeçalho; situação e disponibilidade da fatura são textuais ("Pendente", "Vencida", "Paga", "Isenta", "Cancelada", "Preparando fatura", "Indisponível"); mensalidades agrupadas por aluno/plano/ano; resultados/ pendências da automação resumidos com detalhes sob demanda na gestão.
- **PE-301/302**: Visão Geral permanece em layout de monitoramento; Portal Financeiro e pendências da automação usam layout de listagem (tabela/cards).
- **PE-401/402/403/404/405**: Desativar o módulo Financeiro no card da escola exige confirmação explícita antes de salvar quando o portal está ativo; erros de provedor/responsável/configuração orientam correção; feedback imediato de contagens; estados "Preparando fatura" sem travar a tela; falha não perde dados e permite nova tentativa.
- **PE-501/502**: Estados vazios distintos (aluno sem mensalidades × filtro/erro; nenhuma pendência de automação).
- **PE-601–604**: Portal Financeiro responsivo (lista vira cartões em telas pequenas, áreas de toque ≥44 px, aluno/competência/valor/vencimento/situação/ação prioritários).
- **PE-701/703/704**: Fluxo entrar → aluno → Financeiro → abrir/copiar fatura → pagar; aluno visualizado sempre identificado; aluno principal/ano ativo como padrão.
- **PE-802**: Situação local e estado da fatura destacados textualmente em cada linha/cartão (badges reutilizados/estendidos).
- **PE-901/902**: Badges com rótulo + ícone (nunca só cor); botões/links operáveis por teclado com foco visível.

## Project Structure

### Documentation (this feature)

```text
specs/056-faturamento-automatico-portal/
├── plan.md                 # Este arquivo
├── research.md             # Fase 0 — decisões e alternativas
├── data-model.md           # Fase 1 — entidades, migration e transições
├── quickstart.md           # Fase 1 — roteiro de validação
├── contracts/
│   ├── faturamento-automatico-actions.md
│   ├── portal-financeiro.md
│   └── asaas-fila-processamento.md
├── checklists/
│   └── requirements.md
├── spec.md
└── tasks.md                # Fase 2 (/speckit.tasks — não criado aqui)
```

### Source Code (repository root)

```text
supabase-migrations/
└── patch_faturamento_automatico_portal.sql   # portal_vis_financeiro + índice da fila

vercel.json                                   # cron da fila Asaas (seguro para o plano da conta)

src/lib/
├── faturamento-automatico.ts                 # NOVO: resolução/geração automática de planos em lote + enfileiramento de cobranças elegíveis
├── asaas-fila.ts                             # NOVO: claim, processamento em lote, retry/backoff, varredura de pendências e envio ao Asaas
├── asaas-integracao.ts                       # enfileirar/executar operações existentes; suporte a origem automática no payload/retry
├── asaas-status.ts                           # estado "preparando" e rótulos; derivação a partir de operação aberta
├── faturamento-tipos.ts                      # SincronizacaoAsaas + "preparando"; tipos de financeiro do portal
├── portal-modulos.ts                         # módulo "financeiro" em MODULOS_PORTAL/todosVisiveis/normalizarVisiveis
├── asaas-processador-constantes.ts?          # (se necessário) limites/backoff puros testáveis; ou constantes em asaas-fila.ts
└── actions/
    ├── faturamento.ts                        # salvarConfiguracao dispara geração automática em lote; gerarPlanosEmMassa compartilha helper; criarPlanoIndividual/atualizarPlano/baixa enfileiram automaticamente
    ├── matriculas.ts                         # createMatricula dispara geração automática do plano elegível (best-effort/idempotente)
    ├── matriculas-plano.ts                   # preserva plano individual e enfileira cobranças elegíveis
    ├── people.ts                             # definir/vincular/remover responsável financeiro enfileira cobranças automáticas
    ├── faturamento-asaas.ts                  # ações de disparo/consulta da fila (staff), mantém reprocessamento excepcional
    ├── portal-financeiro.ts                  # NOVO: getFinanceiroPortal e prepararFaturaPortal (read-only + preparo sob demanda)
    ├── portal-escola.ts                      # select/flag/exigirModuloVisivel de financeiro
    └── schools.ts                            # tipo School + persistência de portal_vis_financeiro (censo ignora por construção)

src/app/
├── api/cron/asaas/route.ts                   # NOVO: GET autenticado por CRON_SECRET -> executa ciclo da fila
├── (app)/faturamento/...                     # telas existentes exibem estado "Preparando fatura"/pendências e disparam processamento oportunista
└── portal/[slug]/aluno/financeiro/page.tsx   # NOVO: tela Financeiro do portal (client, ModuloBloqueado quando oculto)

src/components/
├── faturamento/
│   ├── configuracao-client.tsx               # toast/feedback pós-salvar (planos gerados, cobranças em preparo) e disparo oportunista
│   ├── cobrancas-client.tsx                  # badge "Preparando fatura", erro/reprocessar, dispensa de envio manual no fluxo padrão
│   ├── visao-geral-client.tsx                # pendências de automação (se necessário) e disparo oportunista
│   ├── situacao-badge.tsx                    # ícone/estado "preparando"
│   └── pendencias-sincronizacao-dialog.tsx   # exibe operações automáticas pendentes/erro
├── portal/
│   ├── portal-sidebar.tsx                    # item "Financeiro" com filtro por moduloVisivel
│   ├── financeiro-portal.tsx                 # NOVO: UI do Financeiro (grupos por plano/ano, status, abrir/copiar fatura, polling "Preparando fatura")
│   └── inicio-cards/page                    # acesso rápido no Início para Financeiro
└── censo/
    └── escola-form.tsx                       # pill "Financeiro" no card Portal do Responsável + confirmação ao desativar

src/app/portal/[slug]/aluno/page.tsx          # acesso rápido "Financeiro" no Início (quando módulo visível)
src/app/portal/[slug]/layout.tsx              # (inalterado) carrega getEscolaPortal com modulosVisiveis incluindo financeiro
```

**Structure Decision**: Mantém a arquitetura existente (Next App Router + Server Actions + Supabase admin + shadcn/ui). A automação reutiliza o outbox `faturamento_asaas_operacoes` e o núcleo de faturamento existente; o Portal Financeiro é uma página dentro do portal já existente (`/portal/[slug]/aluno/financeiro`), seguindo o padrão de módulos visíveis e bloqueio de Documentos/Boletim. Novas peças de infraestrutura ficam restritas ao gatilho de cron em `src/app/api/cron/asaas/route.ts`, que apenas delega ao módulo server-only `src/lib/asaas-fila.ts`.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|--------------------------------------|
| Route Handler `src/app/api/cron/asaas/route.ts` (fora de Server Actions) | A Vercel precisa de endpoint HTTP para invocar a rotina agendada que drena o outbox em lotes; Server Actions não são chamáveis de forma confiável por agendador sem sessão. A rota é fina, autenticada por `CRON_SECRET`, sem lógica de negócio. | Processar toda a fila dentro da requisição do usuário — estoura timeout da Vercel em lotes de 300–1.000 mensalidades; `after()` foi observado não executando em produção na spec 055. |
| Processamento em segundo plano com cron + disparo oportunista + claim condicional | Emissão no Asaas é lenta (segundos por item) e sujeita a limites/falhas; o outbox precisa de um worker que sobreviva à requisição do usuário. | Envio síncrono tudo-em-um ao salvar configuração ou matrícula — bloqueia UI, arrisca timeout e perde progresso; retentativa infinita ingênua — pode duplicar cobrança. |
| Estado de sincronização `preparando` no domínio | O portal e a gestão precisam distinguir "cobrança sendo preparada" de "não enviada" e de erro (FR-015/PE-203/PE-404). | Exibir "Não enviada" enquanto a operação está na fila — confunde a secretaria e o responsável, que podem tentar reenviar manualmente. |

## Fases de implementação (para `/speckit.tasks`)

### Fase 1 — Fundação, migration e geração automática de planos

1. Migration `supabase-migrations/patch_faturamento_automatico_portal.sql`: `schools.portal_vis_financeiro BOOLEAN NOT NULL DEFAULT TRUE` + comentário; índice `idx_fat_asaas_ops_fila` em `faturamento_asaas_operacoes (situacao, updated_at) WHERE situacao IN ('pendente','erro')`; nenhuma tabela nova.
2. Extrair/reutilizar resolução de planos e inserção em lote (`src/lib/actions/faturamento.ts` → helper server-only `src/lib/faturamento-automatico.ts`) com:
   - `resolverPlanos` em modo escola/ano ou matrículaId, consultas de planos existentes em chunks, preservação de existentes e regras atuais (etapa específica > geral, ambiguidade, mês de entrada, AEE/complementar excluídos, responsável financeiro, mês > final não afeta).
   - `gerarPlanosAutomaticos({schoolId, anoLetivoId, matriculaIds?})` idempotente, inserindo planos/mensalidades em lote com compensação em caso de erro e auditoria agregada (origem automática/usuário quando houver).
3. `salvarConfiguracao`: após salvar/atualizar configuração, executar geração automática da escola/ano; manter retorno compatível e expor resumo/feedback (toast na `configuracao-client`) sem bloquear em chamadas ao Asaas.
4. `createMatricula` (e consequente `salvarMatriculaComPlano`/rematrícula): após inserir matrícula ativa, chamar geração automática para a matrícula; se matrícula AEE/complementar ou plano individual já existir, não duplicar; `salvarMatriculaComPlano` preserva plano individual e enfileira cobrança do plano individual elegível.
5. Ajustar `gerarPlanosEmMassa` existente para compartilhar o helper em lote (sem N+1 por matrícula em `aCriar`), mantendo substituição/confirmação atuais; pendências de configuração/ambiguidade continuam visíveis.

### Fase 2 — Fila automática de cobranças externas e estado "Preparando fatura"

6. `src/lib/asaas-fila.ts` (server-only) + tipos:
   - `enfileirarCobrancasAutomaticas({schoolId?, anoLetivoId?, matriculaIds?, planoIds?, mensalidadeIds?})`: seleciona mensalidades pendentes elegíveis (plano ativo, aluno/matrícula regular, não paga/isenta/cancelada, sem cobrança ativa no ambiente, sem operação aberta), aplica janela: vencidas/mês corrente automaticamente; futuras via escopo/sob demanda; insere operações `acao='enviar'` em lote com payload snapshot e `origem:'automatica'`, sem duplicar por mensalidade/ambiente.
   - `processarFilaAsaas({limiteItens, orcamentoMs, schoolId?})`: claim condicional (`pendente`/`erro` elegível → `processando`), executa `executarOperacaoAsaas` respeitando lock/reconciliação existentes, controla retry/backoff por `tentativas`/`updated_at` e teto de tentativas; devolve contagens.
   - `varreduraEmissoesPendentes`: enfileira pendências elegíveis em aberto de planos ativos (backfill/retomada), em lotes.
   - Suporte a operações automáticas com `origem` no payload; sucesso encerra erros antigos da mesma mensalidade/ação/ambiente (já implementado na spec 055).
7. Gatilhos de enfileiramento automático após mutações locais: `salvarConfiguracao` (após gerar planos), `createMatricula`/plano individual, `criarPlanoIndividual`, `atualizarPlano` (novas competências/valor/vencimento), `definirResponsavelFinanceiro`/`vincularResponsavel`/remoção (quando aplicável), `gerarPlanosEmMassa`, `reprocessar` (não enfileirar para pagas/canceladas/isentas). Nunca executar chamadas ao provedor de forma que bloqueiem a mutação local.
8. Processador acionável:
   - `src/app/api/cron/asaas/route.ts` + `vercel.json`: GET autenticado por `CRON_SECRET` (header `Authorization: Bearer`/padrão Vercel Cron) chama `varreduraEmissoesPendentes` + `processarFilaAsaas` com lote/orçamento e responde JSON; 503 sem segredo configurado, 401 inválido.
   - Disparo oportunista: Server Actions/efeitos client-side autenticados (telas de Faturamento/Configuração/Cobranças e polling do portal) chamam `processarFilaAsaas` em lotes pequenos/fire-and-forget seguro (permissões validadas), garantindo progresso sem esperar o cron; demais itens ficam na fila para ciclos seguintes/cron.
   - Portal: `prepararFaturaPortal` valida vínculo/módulo/mensalidade e enfileira/processa **somente** a mensalidade solicitada, com orçamento curto; leitura da lista nunca chama o provedor.
9. Estado e UI de gestão: adicionar `preparando` em `SincronizacaoAsaas` (`faturamento-tipos.ts`), `ROTULOS_SINCRONIZACAO_ASAAS`/`derivarSincronizacaoAsaas` (`asaas-status.ts`), badge/ícone em `situacao-badge.tsx` ("Preparando fatura"), ajustar telas de Cobranças/Plano/Diálogo de pendências e disparos oportunistas; mensagens de pendências (sem responsável, config ausente/ambígua) e reprocessamento continuam disponíveis para exceções.

### Fase 3 — Módulo Financeiro no Portal do Responsável e visibilidade

10. `portal-modulos.ts`/`portal-escola.ts`: incluir `financeiro` em `MODULOS_PORTAL` (`portal_vis_financeiro`), `todosVisiveis`, `normalizarVisiveis`, selects de `getEscolaPortal`/`getModulosVisiveis` e mapeamento de `exigirModuloVisivel`; `schools.ts`/`escola-form.tsx` incluir campo no schema e pill no card "Portal do Responsável" (com confirmação explícita ao desativar quando portal ativo). Garantir que Registro Censo/exportações continuem ignorando o campo.
11. `src/lib/actions/portal-financeiro.ts`:
    - `getFinanceiroPortal(responsavelId, alunoId, schoolId?)`: valida `validarVinculoPortal` + `exigirModuloVisivel(schoolId,'financeiro')`; carrega todos os planos do aluno na escola (via matrículas do aluno na escola, incluindo AEE/complementar e anos com histórico), mensalidades, responsável financeiro válido e estados de sincronização (sem chamar Asaas); retorna DTO agrupado por plano/ano com status fabricado (`disponivel`, `preparando`, `sob_demanda`, `indisponivel_cadastro`) e nunca expõe dados de outro aluno/escola.
    - `prepararFaturaPortal(responsavelId, alunoId, mensalidadeId, schoolId?)`: valida vínculo/módulo e que a mensalidade pertence a plano do aluno na escola; se já existe `invoice_url` retorna disponível; se cadastro do responsável financeiro inválido retorna estado/motivo genérico orientando secretaria; senão enfileira/processa a operação da mensalidade via `asaas-fila` com orçamento curto e retorna estado atualizado; não expõe segredos/erros técnicos.
    - Ambas actions revalidam no servidor e não confiam em flags do frontend; portal é somente leitura.
12. UI do portal: página `src/app/portal/[slug]/aluno/financeiro/page.tsx` + `src/components/portal/financeiro-portal.tsx` e itens em `portal-sidebar.tsx` e acesso rápido no `aluno/page.tsx` (com `ModuloBloqueado` quando oculto):
    - layout de listagem/cards mobile, agrupado por plano/ano, ano ativo em destaque, status textual + badge, pagas com data/forma, ações "Abrir fatura"/"Copiar link" (`target="_blank"`/clipboard) e botão "Preparar fatura"/estado "Preparando fatura" com polling curto enquanto houver preparo em andamento; estados vazios/erro orientadores; recarrega ao trocar aluno/aba.
    - Nenhum dado de cartão; pagamento só na página hospedada do Asaas; links só para faturas do aluno autorizado.
13. Fluxo de pagamento e baixa manual: confirmar/ajustar mapeamento de webhook existente (pago nunca regride, duplicidade idempotente) para refletir no portal; `baixarMensalidades` continua marcando Paga + cancelando cobrança externa pendente via outbox, com pendência/reprocessamento se falhar; portal exibe Paga sem ação de pagar.
14. Documentação/ambiente: `.env.example` documentar `CRON_SECRET` (sem valor); atualizar `AGENTS.md` ao final da implementação; `quickstart.md` com cenários; sem novas dependências.

## Dependências e riscos

- **Risco**: salvar configuração gerando 300 planos em uma chamada lenta por N+1 consultas. Mitigação: resolver matrículas/configs/planos em consultas em lote/chunk, inserir planos/mensalidades em batch, evitar seleção por linha; compensação em erro; validar meta de 5 min.
- **Risco**: timeout/limite de taxa do Asaas ao enfileirar/executar centenas de cobranças. Mitigação: outbox durável + worker em lotes com claim condicional, orçamento de tempo, backoff/teto de tentativas, idempotência por lock/reconciliação existente e cron + disparo oportunista; interface nunca espera o lote inteiro.
- **Risco**: `after()`/processos em segundo plano não executarem na Vercel (observado no webhook da spec 055). Mitigação: não usar `after()` para a fila; usar endpoint cron autenticado + ações de disparo oportunista idempotentes; qualquer invocação drena a mesma fila sem duplicar.
- **Risco**: portal expor dados de outro aluno/escola ou plano AEE/complementar esquecido. Mitigação: validação server-side de vínculo/módulo/escola por consulta; consultar todos os planos do aluno via matrículas da escola (não só matrícula de referência); testes de acesso cruzado no quickstart.
- **Risco**: duplicidade de cobrança por execução concorrente (worker + portal + reprocessamento). Mitigação: claim condicional no outbox, lock por mensalidade já existente, unique parcial de operação aberta, reconciliação por `externalReference`, limpeza de erros antigos após sucesso.
- **Risco**: cobrança externa criada para mensalidade que virou paga/isenta/cancelada/saída do aluno. Mitigação: revalidar estado local antes de criar; hooks de cancelamento existentes; processador ignora/atualiza conforme estado atual; baixa manual cancela pendente e nunca gera nova.
- **Risco**: mensalidades futuras criando volume desnecessário de faturas no Asaas. Mitigação: emissão automática para vencidas/mês corrente; futuras sob demanda no portal ou quando entrarem na janela; qualquer pendente consultada no portal é preparada sob demanda sem ação da secretaria.
- **Risco**: responsável financeiro ausente/inválido bloqueando faturas no portal. Mitigação: estado explícito "Indisponível — procure a secretaria" (sem erro técnico), pendência já existente na Visão Geral e reprocessamento automático quando o responsável for regularizado.
- **Risco**: módulo Financeiro oculto após migration não aplicada. Mitigação: quickstart exige aplicação da migration; seletor do portal/default true; teste de acesso direto bloqueado.
- **Risco**: cron da Vercel limitado no plano da conta. Mitigação: `vercel.json` com agenda segura documentada (diária) e processamento oportunista nas telas/portal; sucesso em até 24h independe da frequência do cron; agenda mais frequente pode ser configurada conforme plano.
