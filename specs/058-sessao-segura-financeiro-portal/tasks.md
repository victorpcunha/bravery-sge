---
description: "Task list — Sessão Segura, Financeiro por Período e Expiração do Portal"
---

# Tasks: Sessão Segura, Financeiro por Período e Expiração do Portal

**Input**: Design documents from `/specs/058-sessao-segura-financeiro-portal/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: O projeto não possui suíte automatizada e a spec não exige TDD. As tarefas de verificação incluem smoke scripts, asserts SQL/RPC, build e QA manual.

**Organization**: Tarefas agrupadas por história de usuário para implementação e validação independentes.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Pode rodar em paralelo (arquivos diferentes, sem dependência pendente)
- **[Story]**: História de usuário (`US1`–`US4`)
- Caminhos exatos de arquivo ou glob específico em cada tarefa

## Path Conventions

Projeto único Next.js: `src/`, `supabase-migrations/`, `scripts/`, `specs/058-sessao-segura-financeiro-portal/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Tipos, constantes e contratos neutros compartilhados pelas frentes.

- [X] T001 [P] Criar constantes, erros e tipos neutros de sessão em `src/lib/sessoes/constantes.ts` e `src/lib/sessoes/erros.ts` (nomes de cookies/cabeçalho, TTLs 60/30/120 min/s, códigos `SESSAO_*`).
- [X] T002 [P] Criar tipos, opções de período e matriz de dependências do Financeiro em `src/lib/faturamento-periodo.ts` (`periodo: 1..12 | 'ano'`, `FINANCEIRO_DEPENDENCIAS`, labels/tooltips neutros).

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Base de sessão interna, identificação de guia e autorização pela sessão. Bloqueia US1 e o acesso autenticado das demais frentes.

**⚠️ CRITICAL**: Nenhuma ação protegida deve continuar confiando em identidade enviada pelo cliente.

- [X] T003 Criar migration `supabase-migrations/sessao_interna.sql` com `sessoes_internas`, `sessoes_internas_confirmacoes`, índices parciais, funções transacionais de criar/substituir/encerrar/renovar presença/contexto e grants restritos ao `service_role`, conforme `data-model.md` §1.
- [X] T004 Implementar o núcleo server-side em `src/lib/sessoes/sessao-interna.ts` e o guard `src/lib/sessoes/sessao-interna-guard.ts` (`obterSessaoInterna`, `exigirSessaoInterna`, estados, presença, token de guia, erros padronizados).
- [X] T005 [P] Implementar o cliente de guia em `src/lib/sessao-cliente.ts` (geração/persistência do token em `sessionStorage`, interceptor de `fetch` que envia `x-sge-aba` para Server Actions/rota de saída e falha fechada) e inicializá-lo em `src/app/layout.tsx`.
- [X] T006 Migrar os validadores de segurança em `src/lib/actions/perfis.ts` (`getPermissoesPorPessoa`, `validarPermissao`, `validarPermissaoEstrita`, `validarEscolaDaPessoa`) para derivar o ator da sessão e negar quando pessoa/contexto não existir, eliminando retornos fail-open.
- [X] T007 Expor o contexto único de sessão no servidor em `src/lib/actions/sessao-interna.ts` (`obterContextoSessaoInterna`) usando função da migration T003, retornando pessoa, superadmin, escolas, permissões e ano ativo sem múltiplas consultas encadeadas.

**Checkpoint**: Sessão interna, guard e contexto server-side prontos para as histórias.

---

## Phase 3: User Story 1 - Uma única sessão ativa por credencial e por guia (Priority: P1) 🎯 MVP

**Goal**: Login, recarregamento, fechamento, restauração de abas, substituição confirmada e bloqueio da sessão anterior; toda operação protegida autorizada pela sessão.

**Independent Test**: Executar `quickstart.md` §1 em dois navegadores/perfis e guias, validando login, F5, fechamento, restauração, confirmação/cancelamento da substituição e bloqueio da sessão antiga.

### Implementation for User Story 1

- [X] T008 [US1] Implementar as Server Actions de sessão em `src/lib/actions/sessao-interna.ts`: `iniciarLoginInterno` (CPF/e-mail + senha no servidor, sem devolver sessão Supabase), `confirmarSubstituicaoInterna`, `cancelarSubstituicaoInterna`, `renovarPresencaInterna`, `verificarSessaoInterna` e `sairSessaoInterna`, conforme `contracts/sessao-interna.md`.
- [X] T009 [US1] Implementar o fechamento de guia em `src/app/api/sessao/saida/route.ts` (agendamento de `fechar_em` via `sendBeacon`/`keepalive`) e o disparo no `pagehide` em `src/lib/sessao-cliente.ts`/provider, com cancelamento por heartbeat no reload.
- [X] T010 [US1] Reescrever `src/components/providers/auth-provider.tsx` para usar as ações de sessão e o bootstrap `obterContextoSessaoInterna`, remover o uso de `getSupabaseClient` na autenticação interna, expor estado/motivo de sessão e adaptar `src/app/login/page.tsx` (CPF/e-mail server-side), `src/components/providers/app-auth-gate.tsx` e o logout em `src/components/layout/topbar.tsx`.
- [X] T011 [US1] Criar os componentes de substituição e encerramento em `src/components/sessoes/sessao-substituida-dialog.tsx` e `src/components/sessoes/sessao-encerrada.tsx`, integrar o fluxo confirmar/cancelar ao login e avisar sobre perda de alterações não salvas.
- [X] T012 [US1] Refatorar `src/hooks/use-permissoes.ts` e consumidores para ler o contexto da sessão (sem `getPessoaPorEmail`/`getPermissoesPorPessoa`), com cache por sessão/escola e invalidação após mutações de perfis, usuários, vínculos e escolas.
- [X] T013 [US1] Implementar o monitor de sessão em `src/components/sessoes/sessao-interna-monitor.tsx` e hook associado: heartbeat de presença (20–30 s), verificação leve (5 s somente com a guia visível), `BroadcastChannel('sge-sessao')`, bloqueio imediato da guia substituída e revalidação ao voltar a visibilidade.
- [X] T014 [US1] Migrar `src/components/layout/change-password-dialog.tsx` para Server Action autenticada de troca de senha (validando senha atual no servidor) e remover a dependência da sessão Supabase no browser interno.
- [ ] T015 [US1] Migrar consultas diretas ao Supabase no browser interno para Server Actions/rota autenticada pela sessão: `src/app/(app)/bncc/**/page.tsx`, `src/components/agenda/agenda-drawer.tsx`, `src/lib/asaas-fila-client.ts`, `src/app/api/asaas/fila/route.ts`; eliminar `getSupabaseClient` do fluxo interno.
- [X] T016 [US1] Aplicar `exigirSessaoInterna` e ator derivado da sessão nas actions de identidade, escola, perfis, turmas, matrizes, calendários, matrículas, rematrículas e uniformes em `src/lib/actions/{people,schools,perfis,vinculos-profissionais,funcoes-profissionais,turmas,disciplinas,matrizes,metodos,etapas-ensino,calendarios,matriculas,matriculas-plano,rematriculas,relatorio-matriculas,uniformes,garantir-turma-aberta}.ts`.
- [X] T017 [US1] Aplicar `exigirSessaoInterna` e ator derivado da sessão nas actions pedagógicas, de frequência, avaliação, plano de ensino, diário, documentos e indicadores em `src/lib/actions/{diario-classe,diario-planos,diario-justificativas,avaliacoes-numericas,avaliacoes-indicadores,pareceres,plano-ensino,conselho-classe,fechamento-turma,rendimento,acompanhamento-frequencias,faltas-justificadas,justificativas-falta,quadro-aulas,quadro-aulas-consulta,painel-pessoa,historico-escolar,historico-manual,ocorrencias,agenda,comunicados,documentos,documentos-config,boletim,relatorio-desempenho,indicadores,bncc-competencias,importacao}.ts`.
- [X] T018 [US1] Aplicar `exigirSessaoInterna` nas demais actions internas (exceto portal e `dashboard-financeiro.ts`, tratados nas suas histórias): `src/lib/actions/{dashboard,faturamento,faturamento-asaas,faturamento-descontos,auditoria,managers,censo,censo-profissionais,censo-situacao-final,matricula-referencia}.ts` — inventariar todos os exports `'use server'` em `src/lib/actions/` (inclusive `censo-regras`, `censo-types`, `censo-situacao-final-regras/helpers/types`, `rendimento-calculo` se tiverem action) e garantir que nenhuma action protegida fique sem guard; validar que `pessoaId` legado, quando aceito, é igual ao da sessão.

**Checkpoint**: US1 funcional e testável; sessão antiga bloqueada no servidor e na UI; nenhuma action interna confia em identidade do cliente.

---

## Phase 4: User Story 2 - KPIs financeiros coerentes com o período de referência (Priority: P1)

**Goal**: Período mês/ano inteiro em todos os KPIs, Vencidas e Visão global; escopos explícitos; paridade com Cobranças.

**Independent Test**: Executar `quickstart.md` §2.1–§2.3 com a massa financeira controlada, conferindo os cinco KPIs, Vencidas, Visão global, gráfico e Próximos em mês e ano inteiro e comparando com Cobranças.

### Implementation for User Story 2

- [X] T019 [US2] Criar migration `supabase-migrations/dashboard_financeiro_periodo.sql` com índices do `data-model.md` §3.2, função `classificar_tipo_cobranca(tipos_turma)` espelhando `src/lib/matriculas-regras.ts` (`classificarTurma`/`classificarTipoCobranca`) e RPC `dashboard_financeiro_agregado` com o contrato `contracts/financeiro-dashboard.md`.
- [X] T020 [US2] Atualizar tipos e regras puras em `src/lib/faturamento-tipos.ts`, `src/lib/faturamento-calculo.ts` e `src/lib/faturamento-periodo.ts`: `previstoPeriodo`, `recebidoPeriodo`, `periodo`, inadimplência do período, Visão global por período, série mensal inalterada e função TS de referência para paridade.
- [X] T021 [US2] Reescrever `src/lib/actions/dashboard-financeiro.ts` para validar sessão/escola/permissões uma vez, resolver o ano letivo e chamar a RPC agregada uma única vez, montando os DTOs periodizados e retornando apenas os blocos permitidos.
- [X] T022 [US2] Atualizar `src/components/dashboard/financeiro/financeiro-filtros.tsx` (select "Período de referência" com meses + "O ano inteiro") e os rótulos/tooltips em `src/lib/dashboard-config.ts` para escopos explícitos.
- [X] T023 [US2] Atualizar `src/components/dashboard/financeiro/financeiro-kpis.tsx` para rótulos dinâmicos "no mês"/"no ano", novos nomes de campos e tooltips coerentes com o período.
- [X] T024 [P] [US2] Atualizar `src/components/dashboard/financeiro/financeiro-visao-global-card.tsx` para colunas no período, Total = soma das linhas e aviso visível de que o card não muda com o Tipo.
- [X] T025 [P] [US2] Atualizar `src/components/dashboard/financeiro/financeiro-previsto-recebido-chart.tsx` para sempre exibir os 12 meses, destacar o mês selecionado e não destacar nenhum em "O ano inteiro", indicando que o período não altera os dados.
- [X] T026 [P] [US2] Atualizar `src/components/dashboard/financeiro/financeiro-vencidas-card.tsx` e `src/components/dashboard/financeiro/financeiro-proximos-card.tsx` para títulos/tooltips/estados vazios coerentes com período, tipo e independência do período nos próximos vencimentos.
- [X] T027 [P] [US2] Criar `src/components/dashboard/financeiro/financeiro-escopos.tsx` com a matriz visual de dependências (Ano, Período, Tipo) e integrá-la ao topo da aba em `src/components/dashboard/financeiro/financeiro-tab.tsx` sem quebrar o carregamento atual.
- [ ] T028 [US2] Criar `scripts/validar-058-financeiro.mjs` para comparar a RPC com a regra TS de referência nos casos obrigatórios (pagamento no mês, retroativo, vencida anterior, futura, cancelada, isenta, desconto, AEE/complementar, mês futuro/passado, ano inteiro, parcela em ano civil seguinte) e executar os asserts em banco de teste.

**Checkpoint**: KPIs e cards corretos por período, com escopos explícitos e paridade comprovada.

---

## Phase 5: User Story 3 - Financeiro rápido, sem recargas desnecessárias e com skeleton granular (Priority: P2)

**Goal**: Carregar só a aba ativa, eliminar consulta duplicada e aplicar skeleton apenas aos blocos afetados, com p95 ≤ 500 ms em produção aquecida.

**Independent Test**: Executar `quickstart.md` §2.4–§2.5 em build de produção com massa representativa, observando skeletons, ausência de consultas de abas inativas/duplicadas, corrida de filtros e p95.

### Implementation for User Story 3

- [X] T029 [US3] Separar o carregamento do Dashboard por aba ativa: criar `src/hooks/use-dashboard-data.ts`, dividir as leituras de `src/lib/actions/dashboard.ts` por `visao-geral`, `academico` e `alertas`, ajustar `src/app/(app)/(auth)/page.tsx` para não consultar abas inativas nem Financeiro quando não visível, e remover chamadas duplicadas de permissões no caminho crítico.
- [X] T030 [US3] Criar `src/hooks/use-financeiro-dashboard.ts` com estado de filtros, `anoLetivoId` sem eco do ano resolvido, sequência de requisição, grupos de skeleton (`periodo`, `tipo`, `ano`) derivados da matriz, preservação dos blocos não afetados, retry e descarte de respostas antigas.
- [X] T031 [US3] Refatorar `src/components/dashboard/financeiro/financeiro-tab.tsx` para usar `use-financeiro-dashboard`, renderizar skeletons granulares em KPIs/Vencidas/Visão global/gráfico/Próximos conforme o filtro alterado, manter blocos estáveis, preservar dados em erro e exibir o resumo de escopos.
- [ ] T032 [US3] Executar a medição de `quickstart.md` §2.5 em build de produção com ≥500 matrículas e ≥6.000 mensalidades, registrar os tempos/p95 em `specs/058-sessao-segura-financeiro-portal/checklists/performance.md` e ajustar índices/consulta se o p95 ficar acima de 500 ms (sem cache financeiro longo).

**Checkpoint**: Experiência rápida e granular; US2 + US3 validadas juntas.

---

## Phase 6: User Story 4 - Portal do Responsável expira após 60 minutos de inatividade (Priority: P2)

**Goal**: Sessão do portal controlada no servidor, timer e pop-up aos 30 minutos restantes, renovação explícita e expiração efetiva.

**Independent Test**: Executar `quickstart.md` §3, ajustando a sessão de teste para 30 e 10 minutos restantes, fechando/reabrindo navegador, colocando aba em segundo plano, alterando relógio local e usando duas guias do portal.

### Implementation for User Story 4

- [X] T033 [US4] Criar migration `supabase-migrations/sessao_portal_inatividade.sql` com `sessoes_portal`, índices, funções de criar/consultar/registrar atividade/renovar/expirar/revogar e grants restritos ao `service_role`, conforme `data-model.md` §2.
- [X] T034 [US4] Implementar `src/lib/sessoes/sessao-portal.ts` e `src/lib/sessoes/sessao-portal-guard.ts` com `criarSessaoPortal`, `obterSessaoPortalAtual`, `registrarAtividadePortal`, `renovarSessaoPortal`, `sairSessaoPortal` e `requireSessaoPortal`.
- [X] T035 [US4] Implementar as Server Actions em `src/lib/actions/sessao-portal.ts` (`iniciarLoginPortal`, `obterSessaoPortalAtual`, `registrarAtividadePortal`, `renovarSessaoPortal`, `sairPortal`) e o cookie `sge_portal_sid`, seguindo `contracts/sessao-portal.md`.
- [X] T036 [US4] Reescrever `src/components/providers/portal-provider.tsx` e `src/app/portal/[slug]/login/page.tsx` para usar as ações de sessão do portal, remover o uso de `getPortalSupabase` na autenticação, expor `expiraEm`/`servidorAgora`/estado de aviso e manter o login/logout do portal.
- [X] T037 [US4] Proteger com `requireSessaoPortal` e usar o `person_id` da sessão nas actions de negócio do portal em `src/lib/actions/{portal,portal-financeiro,portal-documentos}.ts` e nas leituras autenticadas correlatas; atualizar chamadas/componentes do portal que passavam `personId` do cliente.
- [X] T038 [US4] Criar `src/components/portal/sessao-portal-timer.tsx` no padrão visual `Sessão: XXm XXs`, exibindo somente com restante ≤30 min, e integrá-lo ao header em `src/components/portal/portal-shell.tsx`.
- [X] T039 [US4] Criar `src/components/portal/inatividade-portal-dialog.tsx` com `alertdialog`, tempo restante, "Continuar conectado", "Sair agora", fechamento sem renovar e acessibilidade; abrir ao cruzar 30 min restantes (ou imediatamente ao carregar já na faixa) e integrar ao shell/provider.
- [X] T040 [US4] Implementar em `src/components/portal/portal-provider.tsx`/hook de atividade os listeners de interação real com throttle (pointer/key/touch/scroll/navegação, sem background), a regra de não renovar dentro da faixa de aviso, a sincronização entre guias (`BroadcastChannel`/`storage`), o offset de relógio servidor e o redirecionamento ao login com "Sessão encerrada por inatividade" ao expirar.
- [X] T041 [US4] Ajustar a expiração no cliente para não depender de `setInterval` isolado: recalcular por deadline do servidor em `visibilitychange`/foco, limpar listeners e tratar respostas `SESSAO_PORTAL_EXPIRADA` das actions do portal.

**Checkpoint**: Portal independente com inatividade, timer, pop-up e renovação funcionando em múltiplas guias.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Auditoria final, limpeza, documentação e validação ponta a ponta.

- [ ] T042 [P] Auditar todos os exports `'use server'` e rotas internas/do portal em `src/lib/actions/` e `src/app/api/` para garantir guard de sessão, remover código morto de autenticação (`getUserAuthInfo`, `getPessoaPorEmail`, `getPermissoesPorPessoa` se sem uso, `getSupabaseClient` interno obsoleto) e conferir que não há `localStorage` de sessão no sistema interno.
- [X] T043 [P] Atualizar `AGENTS.md` (resumo operacional da spec 058) e, se algum componente novo for promovido a oficial, o catálogo do Design System; manter a seção SPECKIT apontando para o plano 058.
- [ ] T044 Executar `quickstart.md` §1–§3 em homologação, registrar evidências em `specs/058-sessao-segura-financeiro-portal/checklists/` e corrigir regressões encontradas.
- [ ] T045 Executar `npx tsc --noEmit`, `npx eslint` e `npx next build` em `C:\Victor\Projetos\bravery-sge`, confirmar build verde sem novos achados de lint e revisar o diff final de `src/`, `supabase-migrations/` e `scripts/`.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: começa imediatamente; T001 e T002 em paralelo.
- **Foundational (Phase 2)**: depende de Setup; T003 → T004 → T006 → T007; T005 pode rodar em paralelo com T003/T004. Bloqueia todas as histórias.
- **US1 (Phase 3)**: depende da Foundational. É o MVP e deve ser concluída antes da validação integrada das demais.
- **US2 (Phase 4)**: pode iniciar após a Foundational (T003–T007); T019–T023 em sequência; T024–T027 em paralelo após T020/T021; T028 depois de T019/T020.
- **US3 (Phase 5)**: depende de US2 (dados/UI periodizados) e de US1 para a sessão autenticada; T029 pode iniciar em paralelo com T030, mas T031 depende de T030.
- **US4 (Phase 6)**: pode rodar em paralelo com US2/US3 após a Foundational e US1 (padrões de sessão/actions); T033 → T034 → T035 → T036 → T037; T038–T041 após T036 e em sequência por compartilharem shell/provider.
- **Polish (Phase 7)**: depende de todas as histórias.

### User Story Dependencies

- **US1 (P1)**: base das operações protegidas; sem dependência de US2/US4.
- **US2 (P1)**: usa o guard/ator da Fundação; não depende da UI de substituição da US1, mas o teste integrado precisa de login funcional.
- **US3 (P2)**: depende dos contratos/DTOs da US2 e do carregamento autenticado da US1.
- **US4 (P2)**: independente de US2/US3; compartilha apenas os padrões e utilitários de sessão/cookies.

### Within Each Story

- Setup de tipos/constantes antes dos módulos.
- Migration antes da função/action que a usa.
- Núcleo/guard antes das Server Actions.
- Server Actions antes da integração de provider/UI.
- UI de timer/pop-up antes do polimento e QA.

### Parallel Opportunities

- T001 e T002 (Setup).
- T005 em paralelo com T003/T004 (Foundational).
- T024, T025, T026 e T027 (cards/escopos do Financeiro) em paralelo após T020/T021.
- US4 (T033–T041) pode ser desenvolvida por outra pessoa em paralelo com US2/US3 após a base de sessão (T003–T007) e os padrões de US1.
- T042 e T043 em paralelo no Polish (documentação/auditoria independentes).

---

## Parallel Example: User Story 2

```text
Task: "Atualizar financeiro-visao-global-card.tsx para período e aviso de independência do Tipo"
Task: "Atualizar financeiro-previsto-recebido-chart.tsx para destaque do mês e independência do período"
Task: "Atualizar financeiro-vencidas-card.tsx e financeiro-proximos-card.tsx para escopos por período/tipo"
Task: "Criar financeiro-escopos.tsx com a matriz de dependências"
```

## Parallel Example: User Story 4

```text
Task: "Criar migration sessao_portal_inatividade.sql"
Task: "Implementar núcleo src/lib/sessoes/sessao-portal.ts e guard"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Concluir Setup + Foundational.
2. Concluir US1 (T008–T018).
3. **STOP e VALIDAR**: executar `quickstart.md` §1 em dois navegadores/perfis.
4. Demonstrar/deployar a sessão segura antes de seguir para o Financeiro.

### Incremental Delivery

1. Setup + Foundational → base pronta.
2. US1 → sessão única, fechamento, substituição e autorização server-side (MVP de segurança).
3. US2 → Financeiro correto por período e escopos explícitos.
4. US3 → desempenho, abas lazy e skeletons granulares.
5. US4 → inatividade do portal, timer e pop-up.
6. Polish → auditoria de guards, QA completo, build final e documentação.

### Parallel Team Strategy

- Depois da Foundational e de US1: uma pessoa pode seguir US2/US3 (Financeiro) e outra US4 (Portal), sem compartilhar arquivos.
- US2 deve ser concluída antes de US3; US4 não bloqueia o Financeiro.

---

## Notes

- Tasks de migração pressupõem aplicação manual via SQL Editor, conforme padrão do projeto.
- Não há novas dependências npm previstas; qualquer necessidade exige aprovação conforme Constituição X.
- Tarefas de UI devem usar apenas componentes oficiais/tokens e respeitar dark mode e acessibilidade.
- Em caso de conflito entre este arquivo e `plan.md`/`spec.md`, prevalecem `spec.md` e `plan.md`.
