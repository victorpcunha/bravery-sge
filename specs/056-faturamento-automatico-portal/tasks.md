---
description: "Task list for feature 056-faturamento-automatico-portal"
---

# Tasks: Faturamento Automático e Financeiro no Portal do Responsável

**Input**: Design documents from `/specs/056-faturamento-automatico-portal/`

**Prerequisites**: `plan.md` (required), `spec.md` (required), `research.md`, `data-model.md`, `contracts/`, `quickstart.md`

**Tests**: O projeto não possui suíte automatizada e a spec não solicita TDD; não há tarefas de testes unitários obrigatórias. A validação ocorre pelo quality gate (`tsc`, `eslint`, `next build`), smoke de helpers puros quando aplicável e pelos cenários A–G do `quickstart.md` (Fase Final).

**Organization**: Tarefas agrupadas por história de usuário (US1–US6) para implementação e validação independentes; prioridade conforme `spec.md` (US1–US4 P1, US5–US6 P2).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Pode rodar em paralelo (arquivos diferentes, sem dependência de tarefa incompleta)
- **[Story]**: História de usuário (`[US1]`…`[US6]`); Setup, Foundational e Polish não têm story label
- Cada descrição inclui o caminho exato do arquivo

## Path Conventions

- Aplicação única full-stack Next.js: `src/`, `supabase-migrations/`, `specs/056-faturamento-automatico-portal/`, `vercel.json`, `.env.example`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Migration, configuração de ambiente e agendamento base.

- [X] T001 Criar a migration `supabase-migrations/patch_faturamento_automatico_portal.sql` adicionando `schools.portal_vis_financeiro BOOLEAN NOT NULL DEFAULT TRUE` com comentário e o índice `idx_fat_asaas_ops_fila` em `faturamento_asaas_operacoes (situacao, updated_at) WHERE situacao IN ('pendente', 'erro')` (sem novas tabelas).
- [X] T002 [P] Documentar `CRON_SECRET=` (server-only, sem valor) com comentário no `.env.example`.
- [X] T003 [P] Criar `vercel.json` com o cron `GET /api/cron/asaas` em agenda segura (`0 6 * * *`) conforme contrato `contracts/asaas-fila-processamento.md`.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Base compartilhada de tipos, catálogo do módulo Financeiro no portal e helpers puros. Deve ser concluída antes das histórias.

**⚠️ CRITICAL**: Nenhuma história inicia antes desta fase.

- [X] T004 [P] Adicionar o módulo `financeiro` ao catálogo em `src/lib/portal-modulos.ts` (`MODULOS_PORTAL` com `chave: 'financeiro'`, `rotulo: 'Financeiro'`, `coluna: 'portal_vis_financeiro'`; incluir no tipo `ModuloPortal` e em `todosVisiveis`/`normalizarVisiveis` com default `true`).
- [X] T005 [P] Atualizar a extensão de sincronização e os tipos do domínio em `src/lib/faturamento-tipos.ts`: adicionar `'preparando'` ao union `SincronizacaoAsaas` e declarar `ResumoGeracaoAutomatica`, `ResultadoCicloFilaAsaas`, `EstadoFaturaPortal`, `FinanceiroAlunoPortal` (aluno/planos/mensalidades/totais) e tipos auxiliares usados por `contracts/faturamento-automatico-actions.md` e `contracts/portal-financeiro.md`.
- [X] T006 [P] Adicionar helpers puros de data/elegibilidade em `src/lib/faturamento-calculo.ts`: último dia do mês em ISO e verificação de janela automática (`vencimento <= último dia do mês corrente`), preservando funções existentes.
- [X] T007 [P] Propagar `portal_vis_financeiro` em `src/lib/actions/schools.ts` (tipo `School`) e em `src/lib/actions/portal-escola.ts` (`getEscolaPortal` select/tipo/normalização, `getModulosVisiveis` e `exigirModuloVisivel` com mapeamento `financeiro → portal_vis_financeiro`).
- [X] T008 Aplicar manualmente a migration `supabase-migrations/patch_faturamento_automatico_portal.sql` no SQL Editor do Supabase e confirmar a coluna `schools.portal_vis_financeiro` e o índice `idx_fat_asaas_ops_fila` (depende de T001). *(Aplicada pelo usuário em 2026-12-20.)*

**Checkpoint**: Migration aplicada, tipos/catálogo do módulo prontos e helpers puros disponíveis — histórias podem iniciar.

---

## Phase 3: User Story 1 - Configuração gera planos/mensalidades automaticamente (Priority: P1) 🎯 MVP

**Goal**: Ao salvar/ativar uma configuração de faturamento, gerar planos e mensalidades das matrículas ativas elegíveis existentes, de forma idempotente, preservando planos existentes e expondo pendências/inconsistências.

**Independent Test**: Criar uma configuração válida em unidade com várias matrículas ativas sem plano, salvar e verificar que todas as elegíveis recebem plano/mensalidades corretos sem seleção individual; salvar novamente e confirmar ausência de duplicidade e preservação dos existentes.

### Implementation for User Story 1

- [X] T009 [US1] Criar `src/lib/faturamento-automatico.ts` (server-only, sem `'use server'`) extraindo/reaproveitando de `src/lib/actions/faturamento.ts` a resolução de matrículas elegíveis/configuração (consulta em chunks, configuração específica da etapa > geral, ambiguidade, mês de entrada, exclusão AEE/complementar, responsável financeiro, não afetadas) e `gerarPlanosAutomaticos({ schoolId, anoLetivoId, matriculaIds?, pessoaId? })` com inserção em lote de planos/mensalidades, compensação em falha parcial, idempotência e auditoria agregada.
- [X] T010 [US1] Atualizar `salvarConfiguracao` em `src/lib/actions/faturamento.ts` para executar `gerarPlanosAutomaticos` após salvar/atualizar a configuração, retornar `geracao_automatica` (`ResumoGeracaoAutomatica`) sem aguardar o Asaas e manter configuração salva com `falha` orientadora se a geração local falhar (depende de T009).
- [X] T011 [US1] Refatorar `gerarPlanosEmMassa` em `src/lib/actions/faturamento.ts` para reutilizar o mesmo helper em lote de `src/lib/faturamento-automatico.ts` (eliminando a consulta/seleção por matrícula no loop), preservando fluxo de confirmação/substituição, compensação e retorno `ResultadoLote`.
- [X] T012 [US1] Garantir a pendência de matrículas sem plano/inconsistências da geração automática na Visão Geral em `src/lib/actions/faturamento.ts` (`getVisaoGeral`/lista correspondente) e `src/components/faturamento/visao-geral-client.tsx`, com ação direta para corrigir/cadastrar configuração ou reabrir a geração em massa.
- [X] T013 [US1] Atualizar `src/components/faturamento/configuracao-client.tsx` para exibir o retorno `geracao_automatica` após salvar (planos/mensalidades gerados, preservados, não afetadas, sem responsável, inconsistências e eventual falha) com feedback claro e sem spinner aguardando o provedor (depende de T010).

**Checkpoint**: US1 funcional e testável isoladamente (configuração → geração automática idempotente em lote).

---

## Phase 4: User Story 2 - Matrícula nova no meio do ano recebe plano automaticamente (Priority: P1)

**Goal**: Ao criar uma matrícula nova ativa elegível em ano/unidade com configuração aplicável, gerar automaticamente o plano e as mensalidades a partir do mês de entrada do aluno, respeitando exceções de AEE/complementar e plano individual.

**Independent Test**: Criar matrícula ativa em agosto com configuração jan–dez e verificar plano/mensalidades apenas de agosto a dezembro, sem ação manual; repetir com matrícula após o mês final (sem plano), AEE/complementar (sem plano geral) e com plano individual existente (preservado).

### Implementation for User Story 2

- [X] T014 [US2] Implementar em `src/lib/faturamento-automatico.ts` `gerarPlanoAutomaticoDaMatricula({ schoolId, anoLetivoId, matriculaId, pessoaId? })` com todos os no-ops/regras: matrícula ativa/elegível, turma AEE/complementar excluída, configuração ausente/ambígua sem plano, `mesInicial = max(config.mes_inicial, mês(data_matricula))`, mês inicial > `mes_final` sem plano, plano existente preservado, responsável financeiro do aluno ou `null`, compensação/auditoria; reutilizar `gerarPlanosAutomaticos` com escopo de matrícula.
- [X] T015 [US2] Integrar a geração automática em `createMatricula` em `src/lib/actions/matriculas.ts` após inserir a matrícula e auditar: chamar `gerarPlanoAutomaticoDaMatricula` sem desfazer a matrícula em falha (registrar pendência/erro para retomada), preservando retorno/validações existentes e o caminho de rematrícula que usa `createMatricula` (depende de T014).
- [X] T016 [US2] Ajustar `src/lib/actions/matriculas-plano.ts` (`salvarMatriculaComPlano`) para não duplicar plano automático quando houver plano individual informado, preservar o plano individual de AEE/complementar e, no fluxo regular sem plano individual, retornar o plano gerado automaticamente por `createMatricula`; manter compensação existente em erro de matrícula/plano.

**Checkpoint**: US2 funcional e testável isoladamente (matrícula nova gera plano na entrada correta, sem duplicar exceções).

---

## Phase 5: User Story 3 - Cobranças externas emitidas automaticamente, sem envio manual (Priority: P1)

**Goal**: Enfileirar automaticamente cobranças Asaas elegíveis no outbox durável e processá-las em segundo plano em lotes limitados, com retry/backoff, claim seguro, idempotência e observabilidade — sem clique "Enviar ao Asaas" no fluxo padrão e sem bloquear a UI.

**Independent Test**: Gerar planos para matrículas com responsável válido e verificar, sem nenhum clique de envio, que operações automáticas são enfileiradas e processadas até virarem "Enviada ao Asaas"; simular indisponibilidade do provedor e confirmar retentativa/reprocessamento sem duplicar cobrança; chamar o endpoint cron sem/com segredo e conferir 401/503/200.

### Implementation for User Story 3

- [X] T017 [US3] Criar `src/lib/asaas-fila.ts` (server-only) com `enfileirarCobrancasAutomaticas` (elegibilidade completa do contrato, janela vencidas/mês corrente, chunks ≤200, payload `origem:'automatica'`, antifalha de unicidade/operação aberta), `varreduraEmissoesPendentes` e `processarFilaAsaas` (seleção pendente/erro automático com teto de tentativas/backoff, claim condicional `pendente/erro → processando`, retomada de stale, execução via `executarOperacaoAsaas` existente, limite de itens/orçamento de tempo, contagens, auditoria agregada) conforme `contracts/asaas-fila-processamento.md`.
- [X] T018 [US3] Atualizar `src/lib/asaas-status.ts` para incluir `preparando` em `ROTULOS_SINCRONIZACAO_ASAAS` ("Preparando fatura") e em `derivarSincronizacaoAsaas` (sem `asaas_payment_id` + operação aberta de envio sem erro → `preparando`; erros continuam `erro_sincronizacao`; paga/removida/estornada preservadas).
- [X] T019 [US3] Integrar o enfileiramento automático em `src/lib/faturamento-automatico.ts` (após gerar planos/mensalidades) e em `src/lib/actions/faturamento.ts` (`salvarConfiguracao`, `gerarPlanosEmMassa`, `criarPlanoIndividual`, `atualizarPlano` para novas competências/mensalidades pendentes), garantindo que itens pagos/isentados/cancelados nunca sejam enfileirados para envio (depende de T017).
- [X] T020 [P] [US3] Integrar o enfileiramento automático após mudanças de responsável financeiro em `src/lib/actions/people.ts` (`definirResponsavelFinanceiro`, `vincularResponsavel`, remoção/troca) e após criar/atualizar plano individual em `src/lib/actions/matriculas-plano.ts`, preservando os cancelamentos/outbox existentes antes de enfileirar novas emissões (depende de T017).
- [X] T021 [US3] Adicionar `processarFilaAsaasAutomatica(schoolId, pessoaId?, opts?)` em `src/lib/actions/faturamento-asaas.ts` com validação de pessoa/escola/permissão de visualização de Faturamento, limites padrão e retorno `ResultadoCicloFilaAsaas`, mantendo as ações manuais existentes (`enviarMensalidadesAsaas`, `reprocessarSincronizacaoAsaas`, `reprocessarOperacoesPendentesAsaas`) como exceções/reprocessamento.
- [X] T022 [US3] Criar a rota `src/app/api/cron/asaas/route.ts` (`GET` e `POST`) autenticada por `CRON_SECRET` com comparação em tempo constante (503 sem segredo, 401 inválido, 200 JSON com contagens), apenas chamando varredura/processamento de `src/lib/asaas-fila.ts` sem lógica de negócio própria (depende de T017).
- [X] T023 [US3] Atualizar `src/components/faturamento/situacao-badge.tsx` para suportar o estado `preparando` (ícone/status semântico e texto "Preparando fatura"), garantindo compatibilidade com `SincronizacaoAsaasBadge` em Cobranças e plano.
- [X] T024 [P] [US3] Atualizar `src/components/faturamento/configuracao-client.tsx` para acionar `processarFilaAsaasAutomatica` de forma oportunista e não bloqueante após salvar/abrir a tela (quando houver permissão), sem spinner aguardando o lote (depende de T021).
- [X] T025 [P] [US3] Atualizar `src/components/faturamento/cobrancas-client.tsx` para exibir `Preparando fatura` nos estados de sincronização, acionar processamento oportunista ao carregar/atualizar a listagem (não bloqueante/permissionado) e manter o fluxo manual apenas como exceção/reprocessamento (depende de T021, T023).
- [X] T026 [P] [US3] Atualizar `src/components/faturamento/visao-geral-client.tsx` para acionar processamento oportunista ao carregar/atualizar e refletir pendências/atualizações da automação sem bloquear a tela (depende de T021).
- [X] T027 [US3] Ajustar `src/lib/actions/faturamento-asaas.ts` e `src/components/faturamento/pendencias-sincronizacao-dialog.tsx` para que operações automáticas pendentes/erro (com `payload.origem='automatica'`) apareçam com origem/estado coerentes, motivo sanitizado e ação "Reprocessar" funcional; sucesso continua encerrando erros antigos da mesma mensalidade/ação/ambiente.

**Checkpoint**: US3 funcional e testável isoladamente — fila + worker + cron + estados visíveis, sem envio manual no fluxo padrão.

---

## Phase 6: User Story 4 - Responsável consulta mensalidades e paga pelo Portal (Priority: P1)

**Goal**: Disponibilizar o módulo Financeiro no Portal do Responsável para qualquer responsável vinculado ao aluno visualizar todas as mensalidades dos planos do aluno na escola, abrir/copiar a fatura e preparar faturas sob demanda, com pagamento confirmado refletindo automaticamente.

**Independent Test**: Entrar no portal com responsável vinculado (financeiro ou não) a um aluno com mensalidades pendentes/pagas, abrir Financeiro, conferir agrupamento por plano/ano, status, links "Abrir fatura"/"Copiar link" e preparo sob demanda; testar acesso negado a aluno sem vínculo/outra escola.

### Implementation for User Story 4

- [X] T028 [US4] Criar `src/lib/actions/portal-financeiro.ts` com `getFinanceiroPortal(responsavelId, alunoId, schoolId?)`: validar `validarVinculoPortal` + `exigirModuloVisivel(schoolId, 'financeiro')`; carregar todas as matrículas do aluno na escola e todos os planos/mensalidades (incluindo AEE/complementar e anos com histórico) agrupados/ordenados conforme `contracts/portal-financeiro.md`; derivar `fatura.estado` (`disponivel`/`preparando`/`sob_demanda`/`indisponivel_cadastro`/`nao_aplicavel`) e totais sem chamar o Asaas; nunca retornar dados de outro aluno/escola.
- [X] T029 [US4] Implementar `prepararFaturaPortal(responsavelId, alunoId, mensalidadeId, schoolId?)` em `src/lib/actions/portal-financeiro.ts`: revalidar vínculo/módulo e pertinência da mensalidade ao aluno/escola; retornar `disponivel` se `invoice_url` existir; validar responsável financeiro (`obterResponsavelFinanceiroAtivo` + `validarResponsavelParaCobranca`) retornando `indisponivel_cadastro` sem erro técnico; enfileirar via `enfileirarCobrancasAutomaticas` e processar somente essa mensalidade via `processarFilaAsaas` (orçamento curto, idempotente), retornando estado/link atualizado sem expor erros sanitizados crus.
- [X] T030 [US4] Criar `src/components/portal/financeiro-portal.tsx`: buscar `getFinanceiroPortal` ao abrir/trocar aluno/escola; renderizar planos/anos (ano ativo em destaque), tabela em desktop e cartões em mobile, competência/vencimento/valor/situação textual ("Pendente", "Vencida", "Paga", "Isenta", "Cancelada"), dados de pagamento das pagas, ações "Abrir fatura" (`target="_blank"` com `noopener noreferrer`) e "Copiar link" (clipboard + toast), botão "Preparar fatura"/estado "Preparando fatura" com polling curto enquanto `temPreparoEmAndamento` (limpo no unmount, pausado sem aba ativa), estados vazios/erro orientadores e acessibilidade/tokens oficiais; nenhum dado de cartão/formulário de pagamento.
- [X] T031 [US4] Criar a página `src/app/portal/[slug]/aluno/financeiro/page.tsx` usando `usePortal`, `PageContainer`/`PageHeader` (contexto aluno/turma), `ModuloBloqueado` quando `escola.modulosVisiveis.financeiro === false` e renderizando `FinanceiroPortal`.
- [X] T032 [P] [US4] Adicionar o item de navegação `Financeiro` (`/aluno/financeiro`, `modulo: 'financeiro'`) em `src/components/portal/portal-sidebar.tsx`, filtrado por `modulosVisiveis` conforme padrão existente.
- [X] T033 [P] [US4] Adicionar o acesso rápido "Financeiro" no Início do portal em `src/app/portal/[slug]/aluno/page.tsx`, visível apenas quando `vis?.financeiro !== false`, preservando os demais acessos rápidos/KPIs.

**Checkpoint**: US4 funcional e testável isoladamente no portal, com autorização, listagem, links e preparo sob demanda.

---

## Phase 7: User Story 5 - Escola controla a visibilidade do Financeiro no portal (Priority: P2)

**Goal**: Permitir ativar/desativar o módulo Financeiro por escola no card "Portal do Responsável" do cadastro da Unidade Escolar, com confirmação ao desativar, persistência/auditoria e bloqueio de acesso direto quando oculto.

**Independent Test**: Alterar o controle "Financeiro" no cadastro da unidade, salvar e verificar no portal o desaparecimento/aparecimento do item e o bloqueio de URL direta; conferir modo somente leitura para quem não edita escolas e persistência após recarregar.

### Implementation for User Story 5

- [X] T034 [US5] Atualizar `src/components/censo/escola-form.tsx`: incluir `portal_vis_financeiro` no schema/defaults/submit (valores `'1'`/`'0'`/padrão coerente com demais flags), garantir que a pill "Financeiro" apareça pelo loop de `MODULOS_PORTAL`, respeitar `readOnly` e exibir confirmação explícita (`ConfirmDialog`/estado de confirmação) ao desativar o módulo com portal ativo antes de salvar (PE-401).
- [X] T035 [P] [US5] Revisar/ajustar a persistência e auditoria de `portal_vis_financeiro` em `src/lib/actions/schools.ts` e `src/lib/actions/portal-escola.ts`, confirmando que o campo trafega no salvamento existente (sem afetar o Registro Censo/exportações) e que o diff é auditado no módulo de Unidade Escolar.

**Checkpoint**: US5 funcional e testável isoladamente (configuração por escola + ocultação/bloqueio no portal).

---

## Phase 8: User Story 6 - Pagamento em dinheiro registrado manualmente reflete no portal (Priority: P2)

**Goal**: Garantir que a baixa manual em Cobranças ("Registrar pagamento", ex.: dinheiro) continue funcionando com a emissão automática: marca Paga, cancela a cobrança externa pendente via outbox (sem novo envio), sinaliza pendência em falha e reflete no portal sem botão de pagar/fatura pendente.

**Independent Test**: Com uma mensalidade pendente já emitida no Asaas, registrar pagamento manual em dinheiro, confirmar Paga local + cancelamento externo (ou pendência de sincronização em falha) e conferir no portal o estado Paga com data/forma e ausência de ação de pagar.

### Implementation for User Story 6

- [X] T036 [US6] Revisar/ajustar em `src/lib/actions/faturamento.ts` (`baixarMensalidades`, `isentarMensalidades`, `cancelarMensalidades`, `tratarSaidaMatricula`, `excluirPlano`) os hooks de sincronização existentes para garantir que: baixa manual/isento/cancelado nunca gere nova emissão automática; cobrança externa pendente seja cancelada via outbox existente; falha de cancelamento preserve a operação local, registre pendência visível e permita retentativa/reprocessamento sem duplicar.
- [X] T037 [US6] Atualizar `src/components/faturamento/cobrancas-client.tsx` para manter a ação "Registrar pagamento" e seu dialog acessíveis, informar no feedback/estado quando houver pendência de cancelamento externo após baixa manual (badge/pendência do item/diálogo) e impedir/reduzir ações de envio manual em itens já pagos/isentos/cancelados.

**Checkpoint**: US6 funcional e testável isoladamente — baixa manual preservada, sem cobrança externa pendente duplicada e refletida no portal.

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: Documentação, segurança, qualidade e homologação ponta a ponta.

- [X] T038 [P] Atualizar o resumo da implementação da spec 056 em `AGENTS.md` (módulo Financeiro no portal, automação de planos/fila Asaas, migration pendente/aplicada, variável `CRON_SECRET`, arquivos principais e verificação).
- [X] T039 [P] Executar o quality gate nos arquivos alterados: `npx tsc --noEmit`, `npx eslint` (comparar com baseline pré-existente de `any`/`set-state-in-effect`, sem novos achados) e `npx next build`; corrigir erros de tipo/build nos arquivos de `src/` e `supabase-migrations/`.
- [ ] T040 Executar os cenários A–G de `specs/056-faturamento-automatico-portal/quickstart.md` em ambiente de teste com Asaas Sandbox (incluindo aplicação da migration, cron sem/com `CRON_SECRET`, webhook de pagamento, acesso cruzado no portal, baixa manual e lote de volume), registrando evidências e corrigindo eventuais defeitos nos arquivos afetados.
- [X] T041 [P] Revisar segurança/observabilidade: confirmar em `src/app/api/cron/asaas/route.ts`, `src/lib/asaas-fila.ts`, `src/lib/actions/portal-financeiro.ts` e `src/lib/asaas-webhook.ts` que segredos (`ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN`, `CRON_SECRET`) não aparecem no cliente/logs/respostas, erros do provedor são sanitizados, escopo multi-escola é respeitado e auditoria registra origem/resultado; corrigir achados.
- [X] T042 [P] Rodar smoke rápido dos helpers puros adicionados em `src/lib/faturamento-calculo.ts` e `src/lib/asaas-status.ts` (janela de vencimento, derivação de `preparando`/paga/erro) via Node, documentando resultados no relatório final da implementação.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sem dependências; T001–T003 podem ser paralelas entre si.
- **Foundational (Phase 2)**: depende do Setup (T001–T003, especialmente T001 para T008); T004–T007 podem rodar em paralelo; T008 (aplicar migration) depende de T001. Bloqueia todas as histórias.
- **User Stories (Phases 3–8)**: todas dependem da Fase 2.
  - US1 (T009–T013) e US2 (T014–T016) compartilham `src/lib/faturamento-automatico.ts` criado em T009; US2 depende de T009.
  - US3 (T017–T027) depende de T009 para integrar enfileiramento em `faturamento-automatico.ts`; T019 depende de T017; T020 pode rodar em paralelo com T019 após T017; T021/T022 dependem de T017; T024–T026 dependem de T021/T023; T027 depende de T021.
  - US4 (T028–T033) depende da Fase 2 e de T018 (`preparando`) para derivar estado de fatura; T029 depende de T017/T021; T030 depende de T028/T029; T031 depende de T030; T032/T033 dependem do catálogo do módulo (T004/T006).
  - US5 (T034–T035) depende da Fase 2 (T004/T007); independente das demais para o teste próprio (a verificação no portal pressupõe US4).
  - US6 (T036–T037) depende de US3 (fila/outbox) e do estado pago; pode ser testada com uma mensalidade emitida manualmente ou via US3.
- **Polish (Phase 9)**: depende de todas as histórias desejadas concluídas.

### User Story Dependencies

- **US1 (P1 – MVP)**: inicia após Fundação; sem dependência de outras histórias.
- **US2 (P1)**: inicia após Fundação + helper de US1; entrega matrícula-meio-do-ano independentemente testável.
- **US3 (P1)**: inicia após Fundação + helper de plano de US1; entrega fila/worker/cron independentemente testável.
- **US4 (P1)**: inicia após Fundação; para estados `preparando`/preparo sob demanda integra US3 (T017/T021) e T018; listagem/links com fatura existente podem ser validados independentemente.
- **US5 (P2)**: inicia após Fundação; independente das demais para configuração/bloqueio do módulo.
- **US6 (P2)**: depende do outbox/US3 e reflete no portal de US4; baixa manual em si é verificável isoladamente.

### Within Each User Story

- Tipos/helpers antes das actions; actions antes das telas/hooks.
- Tarefas na mesma história com o mesmo arquivo são sequenciais (ex.: T010→T011→T012 em `faturamento.ts`; T028→T029 em `portal-financeiro.ts`; T034→T035).
- Implementação principal antes da integração/feedback UI.
- Validar o critério independente de cada história antes de avançar para a próxima prioridade.

### Parallel Opportunities

- Setup: T002 e T003 em paralelo após T001 (ou simultâneos; arquivos distintos).
- Foundational: T004, T005, T006, T007 em paralelo (arquivos distintos).
- US3: T019 e T020 em paralelo após T017; T024, T025, T026 e T027 em paralelo após T021/T023 (arquivos distintos).
- US4: T032 e T033 em paralelo após T004/T031 (arquivos distintos, embora T033 dependa de T004).
- US5: T035 em paralelo com revisão de T034 (arquivos distintos, se coordenação de contrato feita).
- Polish: T038, T039, T041 e T042 em paralelo quando não houver arquivos em edição simultânea (T040/validação manual deve ocorrer após as correções).

---

## Parallel Example: User Story 3

```bash
# Após T017 e T021/T023 concluídos:
# Em paralelo (arquivos distintos):
Task: "T024 Atualizar configuracao-client.tsx para disparo oportunista"
Task: "T025 Atualizar cobrancas-client.tsx para estado Preparando fatura e disparo"
Task: "T026 Atualizar visao-geral-client.tsx para disparo oportunista"
Task: "T027 Ajustar pendencias-sincronizacao-dialog.tsx para operações automáticas"
```

## Parallel Example: User Story 4

```bash
# Após T004/T018/T031 concluídos:
Task: "T032 Adicionar item Financeiro em portal-sidebar.tsx"
Task: "T033 Adicionar acesso rápido Financeiro em aluno/page.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1 (Setup) e Phase 2 (Foundational) — migration, tipos/catálogo e helpers.
2. Complete Phase 3 (US1): geração automática de planos/mensalidades ao salvar configuração.
3. **STOP e VALIDATE**: salvar configuração com várias matrículas sem plano, conferir planos/mensalidades e idempotência; sem duplicidade/preservação.
4. Deploy/demo se pronto.

### Incremental Delivery

1. Setup + Foundational → base pronta.
2. US1 → planos existentes automáticos (MVP) → validar → deploy.
3. US2 → matrícula nova no meio do ano gera plano → validar → deploy.
4. US3 → fila/worker/cron emitem cobranças automaticamente sem clique manual → validar → deploy.
5. US4 → Portal Financeiro disponível para responsáveis vinculados, links/faturas/preparo sob demanda → validar → deploy.
6. US5 → controle de visibilidade do módulo pela escola → validar → deploy.
7. US6 → baixa manual em dinheiro integrada e refletida no portal → validar → deploy.
8. Polish → quality gate, quickstart completo, auditoria/segurança e documentação.

### Parallel Team Strategy

- Setup/Foundational primeiro em conjunto.
- Com a Fundação concluída:
  - Dev A: US1 → US2 (compartilham `faturamento-automatico.ts`).
  - Dev B: US3 (fila/worker/cron/UI de estados) — após T009, pode iniciar US3 enquanto A finaliza US2.
  - Dev C: US4 (portal Financeiro/actions/UI) e US5 (visibilidade do módulo) após T004/T018.
  - Dev D: US6/Polish incremental quando US3/US4 estiverem estáveis.
- Coordenar interfaces de contrato (`contracts/*`) antes de paralelizar arquivos compartilhados.

---

## Notes

- `[P]` = arquivos diferentes, sem dependência pendente; tarefas que editam o mesmo arquivo devem ser sequenciais.
- Sem novas dependências npm; sem tabelas novas; única migration `patch_faturamento_automatico_portal.sql`.
- `'use server'` só exporta funções async; helpers server-only ficam sem `'use server'` (`faturamento-automatico.ts`, `asaas-fila.ts`).
- Toda action interna valida permissão estrita/escola; toda action do portal revalida `validarVinculoPortal` + `exigirModuloVisivel('financeiro')` + pertinência da mensalidade ao aluno/escola.
- O fluxo padrão não exige clique em "Enviar ao Asaas"; processamento é em segundo plano (cron + disparo oportunista + preparo sob demanda no portal), sem `after()` na fila.
- Nunca expor `ASAAS_API_KEY`, `ASAAS_WEBHOOK_TOKEN`, `CRON_SECRET` ou dados de cartão no cliente/logs/respostas; erros do provedor são sanitizados.
- Validar cada checkpoint de história independentemente antes de seguir; registrar evidências dos cenários A–G do `quickstart.md`.
