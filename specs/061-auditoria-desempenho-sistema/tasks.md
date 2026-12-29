---
description: "Task list - Auditoria de Desempenho e Requisicoes"
---

# Tasks: Auditoria de Desempenho e Requisições

**Input**: Design documents from `/specs/061-auditoria-desempenho-sistema/`

**Prerequisites**: `plan.md` (required), `spec.md` (required for user stories), `research.md`, `data-model.md`, `contracts/`, `quickstart.md`

**Status da implementação (2026-12-29)**: concluída — 65/65 tarefas executadas (otimizações de código, auditoria estática e medição full-matrix de 50 rotas estáticas; Portal validado por código/QA sem acesso de responsável de teste). Resumo em `auditoria/relatorio.md`.

**Tests**: Não há suíte automatizada configurada no projeto e a spec não solicita TDD. A verificação é feita com `npx tsc --noEmit`, `npx eslint` nos arquivos novos/alterados, `npx next build`, harness CDP (`scripts/audit-desempenho.mjs`) antes/depois, QA manual do `quickstart.md` (cenários A–H) e checagens de responsividade/dark mode.

**Organization**: Tarefas agrupadas por história de usuário (US1–US5) para permitir entrega incremental e teste independente. A ordem segue as prioridades da spec (P1: US1 → US2 → US3; P2: US4 → US5) e termina com polimento/validação final.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Pode rodar em paralelo (arquivos diferentes, sem dependências de tarefas incompletas)
- **[Story]**: História de usuário correspondente (`US1`–`US5`)
- Caminhos exatos de arquivos estão incluídos nas descrições

## Path Conventions

- Projeto único Next.js: `src/`, `scripts/`, `supabase-migrations/`, `specs/061-auditoria-desempenho-sistema/`.
- Sem novas dependências npm e sem novas rotas nesta feature.

---

## Phase 1: Setup (Harness de auditoria e baseline)

**Purpose**: Criar a ferramenta reproduzível de medição/inventário e registrar o baseline antes de qualquer alteração de código.

- [X] T001 Criar `scripts/audit-desempenho.mjs` com o harness CDP: CLI (`--base-url`, `--fase`, `--out`, `--only`, `--viewport`, `--rodadas`, `--incluir-ociosidade`, `--salvar-screenshots`), login (superadmin e Portal quando disponível), captura `Network`/`Runtime`/`Console`, mapeamento `Next-Action` via `.next/server/server-reference-manifest.json`, classificação `dados`/`sessao`/`background`/`asset`, medição de tempo até conteúdo útil/estabilização, screenshots, tratamento de diálogo "Sessão já ativa" e saída JSON conforme `contracts/auditoria-medicao.md`
- [X] T002 Implementar em `scripts/audit-desempenho.mjs` o catálogo/inventário de unidades de auditoria (rotas de `src/app/**/page.tsx`, abas internas de `src/components/tabs/**`/`src/components/painel-pessoa/painel-tabs.tsx`/`ModernTabs`, modais/drawers/expansões relevantes, perfis, prioridade P1/P2/P3 e cenários por unidade) e a execução por grupo/rota com geração de inventário no JSON (depende de T001)
- [X] T003 [P] Criar a estrutura inicial do relatório de auditoria em `specs/061-auditoria-desempenho-sistema/auditoria/relatorio.md` (cabeçalho, matriz modelo por unidade, checklist SC-001..SC-011, seções de achados/estratégias/limitações) e o diretório `specs/061-auditoria-desempenho-sistema/auditoria/` para JSON/screenshots
- [X] T004 Executar o baseline completo em build local (`npx next build`, `npx next start -p 3001`, harness em 1366×900 com 3 rodadas + checagem 360×800 + janela de ociosidade), salvando `specs/061-auditoria-desempenho-sistema/auditoria/baseline.json` e screenshots em `specs/061-auditoria-desempenho-sistema/auditoria/screenshots-baseline/` (depende de T001, T002)
- [X] T005 Consolidar o baseline em achados priorizados (`ACH-xxx` com evidência/impacto) em `specs/061-auditoria-desempenho-sistema/auditoria/relatorio.md`, cruzando as medições com os candidatos estáticos de `specs/061-auditoria-desempenho-sistema/research.md` e registrando limitações de acesso/perfil/ambiente (depende de T004)

**Checkpoint**: harness funcionando, inventário e baseline registrados, achados priorizados.

---

## Phase 2: Foundational (Padrões compartilhados de estado, cache e validação)

**Purpose**: Infraestrutura de comportamento client/server que bloqueia todas as histórias: reutilização de dados por chave, sem recarga ao reativar aba, guarda de corrida e validação única consolidada.

**⚠️ CRITICAL**: Concluir antes de iniciar US1–US5.

- [X] T006 [P] Ajustar `src/hooks/use-listagem.ts`: desligar por padrão a revalidação automática de dados ao reativar aba (`revalidarNaAba` passa a opt-in justificado), mantendo `hasLoadedOnce`, `refreshing`, `requestSeq`/chave, `erro`, `recarregar` e documentando o contrato de atualização por mudança de chave/invalidação pós-escrita/refresh explícito
- [X] T007 [P] Criar o hook neutro `src/hooks/use-consulta.ts` (evolução documentada de `useListagem`/`requestSeq`, sem nova biblioteca) para cargas agregadas por chave de contexto com estados `dados`, `loading`, `refreshing`, `erro`, `hasLoadedOnce`, `recarregar` e descarte de respostas fora de ordem
- [X] T008 [P] Criar o helper neutro `src/lib/consulta-chave.ts` para composição determinística da chave de contexto (`schoolId`, `anoLetivoId`, `turmaId`, `alunoId`/`matriculaId`, período, filtros, perfil) e usá-lo nos hooks/novas cargas
- [X] T009 Revisar e ajustar os consumidores diretos de `useTabActive` que hoje recarregam dados ao reativar aba: `src/components/faturamento/visao-geral-client.tsx`, `src/components/faturamento/cobrancas-client.tsx`, `src/components/faturamento/configuracao-client.tsx`, `src/app/(app)/gestao-usuarios/usuarios/page.tsx`, `src/app/(app)/gestao-usuarios/perfis/page.tsx` e `src/app/(app)/ocorrencias/page.tsx` — remover refetch de dados ao reativar, preservando apenas tarefas de background/refresh explícito/invalidação pós-escrita (depende de T006)
- [X] T010 [P] Revisar `src/lib/actions/perfis.ts` e `src/lib/actions/sessao-interna.ts` para padronizar o uso dos validadores de sessão/permissão/escopo (`obterPermissoesAtor`, `validarPermissoesComEscola`, `validarPermissaoEstrita`, RPC de contexto) como padrão único das ações agregadas, sem enfraquecer nenhuma regra de segurança
- [X] T011 Validar os padrões compartilhados com `npx tsc --noEmit`, `npx eslint` nos arquivos alterados e `npx next build`; re-medir uma amostra de listagens (Turmas/Usuários/Faturamento) com `scripts/audit-desempenho.mjs` e registrar em `specs/061-auditoria-desempenho-sistema/auditoria/relatorio.md` (depende de T006–T010)

**Checkpoint**: padrões compartilhados validados; histórias podem ser implementadas por fase.

---

## Phase 3: User Story 1 - Telas de uso diário carregam com uma única atualização por contexto (Priority: P1) 🎯 MVP

**Goal**: As telas de uso diário do sistema interno (Dashboard, Painel do Aluno, Diário de Classe, Matrículas, Faturamento, Documentos/Relatórios e Gestão de Usuários) carregam seus blocos por carga consolidada/paralela, sem ações por card nem duplicidade, mantendo regras, permissões e responsividade.

**Independent Test**: Abrir cada tela P1 com os dados de teste e medir com o harness: nº de solicitações de dados (uma por contexto, sem duplicidade), tempo até conteúdo útil e comportamento de filtros/retorno; validar resultados funcionais contra o baseline.

### Implementation for User Story 1

- [X] T012 [P] [US1] Consolidar as ações de leitura do Dashboard por aba/contexto em `src/lib/actions/dashboard.ts` e `src/lib/actions/dashboard-financeiro.ts`: validação única de sessão/permissão/escola, consultas independentes em `Promise.all`, DTO por aba e remoção de consultas duplicadas entre widgets
- [X] T013 [US1] Ajustar `src/app/(app)/(auth)/page.tsx`, `src/hooks/use-financeiro-dashboard.ts` e `src/components/dashboard/**` para carregar dados uma vez por aba ativa/contexto, preservar estado ao alternar abas, atualizar apenas blocos afetados e não recarregar em reativação de aba (depende de T012)
- [X] T014 [P] [US1] Auditar e corrigir regressões de requisições no Painel do Aluno em `src/app/(app)/gestao-usuarios/painel-aluno/page.tsx`, `src/lib/actions/painel-pessoa.ts`, `src/lib/actions/painel-financeiro.ts`, `src/lib/painel-financeiro-dados.ts` e `src/components/painel-pessoa/**` (manter 1–2 requisições no overview, 1 em Desempenho/Acadêmico/Histórico, 0 no Financeiro, abas visitadas sem refetch, modais/expansões sob demanda e responsividade preservada)
- [X] T015 [P] [US1] Consolidar as cargas do Diário de Classe em `src/lib/actions/diario-classe.ts`, `src/lib/actions/diario-justificativas.ts`, `src/lib/actions/diario-planos.ts`, `src/lib/actions/pareceres.ts`, `src/lib/actions/avaliacoes-indicadores.ts`, `src/lib/actions/avaliacoes-numericas.ts` e `src/lib/actions/fechamento-turma.ts`: validação única, `Promise.all` e DTO por tela/contexto (alunos, períodos, justificativas, registros, planos, quadro)
- [X] T016 [US1] Ajustar `src/app/(app)/gestao-pedagogica/diario-classe/page.tsx`, `src/app/(app)/gestao-pedagogica/diario-classe/[turmaId]/page.tsx`, `src/app/(app)/gestao-pedagogica/diario-classe/[turmaId]/fechamento/page.tsx` e `src/components/diario-classe/**` para consumir as cargas consolidadas, carregar dados por período/aba sob demanda e preservar a fila de salvamento/campos persistidos da spec 050 (depende de T015)
- [X] T017 [P] [US1] Consolidar as cargas de Matrículas em `src/lib/actions/matriculas.ts`, `src/lib/actions/matriculas-plano.ts`, `src/lib/actions/matricula-referencia.ts` e `src/lib/actions/faturamento.ts` (dados do plano/matrícula): ações agregadas por contexto com validação única, `Promise.all` e seleção explícita de colunas
- [X] T018 [US1] Ajustar `src/app/(app)/gestao-academica/matriculas/page.tsx`, `src/app/(app)/gestao-academica/matriculas/cadastro/page.tsx`, `src/app/(app)/gestao-academica/matriculas/cadastro/content.tsx` e `src/components/matriculas/**` para consumir as cargas agregadas, atualizar apenas blocos afetados após salvar/movimentar e evitar refetch de aluno/turma/plano ao alternar abas/etapas (depende de T017)
- [X] T019 [P] [US1] Consolidar as leituras de Faturamento em `src/lib/actions/faturamento.ts`, `src/lib/actions/faturamento-asaas.ts` e `src/lib/actions/faturamento-descontos.ts` para Visão Geral, Cobranças e Configuração por contexto (anos/turmas/planos/mensalidades) com validação única e `Promise.all`; disparo da fila Asaas em background sem bloquear e sem polling de dados
- [X] T020 [US1] Ajustar `src/components/faturamento/visao-geral-client.tsx`, `src/components/faturamento/cobrancas-client.tsx`, `src/components/faturamento/configuracao-client.tsx` e `src/components/faturamento/geracao-wizard.tsx` para carga única por chave/contexto, filtros com debounce/guarda de corrida, preservação de paginação/estado e atualização apenas dos blocos afetados (depende de T019)
- [X] T021 [P] [US1] Otimizar a carga de Documentos/Relatórios em `src/app/(app)/documentos/page.tsx`, `src/components/documentos/documentos-tabs.tsx`, `src/components/documentos/relatorios-tab.tsx`, `src/components/documentos/relatorios/relatorios-builder.tsx`, `src/components/documentos/relatorios/filtros-card.tsx`, `src/components/documentos/relatorios/preview-card.tsx`, `src/components/documentos/relatorios/preferencias-card.tsx` e `src/lib/actions/relatorios.ts`: catálogo/preferências/opções em carga única, preview apenas com entidade+colunas, debounce/`requestSeq` mantidos e sem refetch ao alternar abas (preservar regras da spec 060)
- [X] T022 [P] [US1] Otimizar os documentos oficiais em `src/components/documentos/oficiais-tab.tsx`, `src/components/documentos/documento-gerador.tsx`, `src/lib/actions/documentos.ts`, `src/lib/actions/boletim.ts` e `src/lib/actions/historico-escolar.ts`: carregar anos/alunos/períodos sob demanda e uma única vez por seleção de aluno/ano, sem consultas antes de seleção válida e preservando a geração de PDF
- [X] T023 [P] [US1] Otimizar a listagem de Gestão de Usuários em `src/app/(app)/gestao-usuarios/usuarios/page.tsx`, `src/lib/actions/people.ts` e `src/components/usuarios/**`: consolidar lista/KPIs/filtros em carga única por contexto, buscar dados de edição apenas ao abrir/editar e aplicar debounce/guarda de corrida
- [X] T024 [US1] Ajustar o formulário de pessoa/abas auxiliares em `src/components/usuarios/PessoaForm.tsx`, `src/components/usuarios/aluno-responsaveis-fields.tsx`, `src/components/usuarios/uniformes-aluno-fields.tsx` e `src/lib/actions/people.ts`/`src/lib/actions/vinculos-profissionais.ts` para carregar responsáveis/uniformes/vínculos sob demanda e reutilizar dados do aluno sem refetch ao alternar abas (depende de T023)
- [X] T025 [US1] Re-medir as telas P1 (Dashboard, Painel do Aluno, Diário de Classe, Matrículas, Faturamento, Documentos/Relatórios e Gestão de Usuários) com `scripts/audit-desempenho.mjs` em 1366×900 e checagem 360×800, registrar deltas/SC em `specs/061-auditoria-desempenho-sistema/auditoria/relatorio.md` e corrigir pendências (depende de T012–T024)

**Checkpoint**: telas P1 carregam com contexto consolidado, sem duplicidades, com ganhos medidos no relatório.

---

## Phase 4: User Story 2 - Abas, retornos e modais não repetem requisições nem perdem estado (Priority: P1)

**Goal**: Abas internas, retornos a abas visitadas, modais/drawers/expansões e alternâncias rápidas preservam estado e não disparam requisições desnecessárias, mantendo segurança de sessão/permissão e contexto multi-escola.

**Independent Test**: Abrir uma tela com abas, alternar entre elas, voltar à primeira, abrir/fechar/reabrir modais sem mudar dados e alternar filtros rapidamente; confirmar zero refetch na volta/reabertura, estado preservado e nenhuma resposta antiga sobrescrevendo a seleção atual.

### Implementation for User Story 2

- [X] T026 [P] [US2] Padronizar lazy/keep-alive e preservação de estado nas abas internas dos módulos P1: `src/components/documentos/documentos-tabs.tsx`, `src/components/faturamento/**`, `src/components/painel-pessoa/painel-tabs.tsx`, `src/components/tabs/**`, `src/components/matriculas/**`, `src/components/diario-classe/**` e abas do `src/components/usuarios/PessoaForm.tsx` — montar aba só na primeira visita, manter filtros/rolagem/paginação ao retornar e não refazer dados
- [X] T027 [P] [US2] Aplicar o mesmo padrão de abas lazy/keep-alive nos módulos P2: `src/components/censo/escola-form.tsx`, `src/app/(app)/gestao-academica/estrutura-academica/TabCalendarios.tsx`, `src/components/plano-ensino/**`, `src/components/rendimento/**`, `src/components/acompanhamento-frequencias/**` e demais telas com `ModernTabs`/`Tabs` internas
- [X] T028 [P] [US2] Revisar e ajustar modais/drawers/diálogos P1 para carregar dados somente ao abrir e reutilizar cache por chave enquanto o contexto não mudar: `src/components/painel-pessoa/modal-historico-manual.tsx`, `src/components/painel-pessoa/modal-disciplinas-turma.tsx`, `src/components/faturamento/desconto-antecipacao-dialog.tsx`, `src/components/faturamento/plano-dialog.tsx`, `src/components/faturamento/alunos-sem-responsavel-dialog.tsx`, `src/components/faturamento/pendencias-sincronizacao-dialog.tsx`, `src/components/documentos/relatorios/salvar-preferencia-dialog.tsx`, `src/components/documentos/relatorios/cancelar-relatorio-dialog.tsx` e diálogos de `src/components/matriculas/**`/`src/components/usuarios/**`
- [X] T029 [P] [US2] Revisar e ajustar modais/drawers/diálogos P2 sob demanda: `src/components/ocorrencias/**`, `src/components/comunicados/**`, `src/components/agenda/agenda-drawer.tsx`, `src/components/agenda/agenda-modal-novo.tsx`, `src/components/faltas-justificadas/**dialog*.tsx`, `src/components/justificativas/**dialog*.tsx`, `src/components/uniformes/*dialog*.tsx`, `src/components/matrizes/catalogo-campos-experiencia-dialog.tsx`, `src/components/portal/termos-modal.tsx`, `src/components/portal/portal-change-password-dialog.tsx` e `src/components/layout/change-password-dialog.tsx` — mover fetch de montagem para abertura/uso, com loading/erro/retry/vazio
- [X] T030 [US2] Auditar e corrigir guarda de corrida/debounce/limpeza de contexto em telas e filtros que ainda não seguem o padrão (`src/components/censo/escola-form.tsx`, `src/app/(app)/comunicados/page.tsx`, `src/components/faturamento/**`, `src/components/documentos/relatorios/**`, `src/app/(app)/gestao-usuarios/usuarios/page.tsx`, `src/app/(app)/ocorrencias/page.tsx`, `src/components/rendimento/**`, `src/components/acompanhamento-frequencias/**` e demais `src/app/**`/`src/components/**` identificados no baseline), garantindo que respostas antigas não sobrescrevam seleção atual e que troca de escola/ano/turma/aluno/filtro limpe o contexto (depende de T026–T029)
- [X] T031 [P] [US2] Validar e ajustar o comportamento de sessão/permissão com dados em memória: `src/components/providers/**`, `src/lib/actions/perfis.ts`, `src/lib/actions/sessao-interna.ts`, `src/lib/actions/sessao-portal.ts` e `src/components/tabs/tab-access-guard.tsx` — garantir bloqueio ao expirar/revogar permissão e troca de escola sem reaproveitar dados, mantendo heartbeats/expiração da spec 058 intactos
- [X] T032 [US2] Re-medir os cenários da US2 (retorno a abas, fechar/reabrir modais, alternância rápida de filtros/abas, troca de contexto, sessão/permissão) com o harness/QA e registrar em `specs/061-auditoria-desempenho-sistema/auditoria/relatorio.md` (depende de T026–T031)

**Checkpoint**: navegação entre abas/modais/retornos sem requisições repetidas ou perda de estado.

---

## Phase 5: User Story 3 - Portal do Responsável ágil e sem carregamentos redundantes (Priority: P1)

**Goal**: Todas as telas do Portal do Responsável carregam apenas os dados da finalidade atual, com validação única de vínculo/sessão/módulo, sem refetch ao navegar entre módulos, respeitando módulos ocultos e a expiração de sessão da spec 058.

**Independent Test**: Com responsável/aluno de teste, percorrer Início, Boletim, Documentos, Financeiro, Frequência, Horários, Comunicados e Ocorrências; medir requisições/tempo por tela, confirmar zero refetch em retorno, comportamento de módulo oculto e troca de aluno.

### Implementation for User Story 3

- [X] T033 [P] [US3] Consolidar as ações de leitura do Portal em `src/lib/actions/portal.ts`, `src/lib/actions/portal-financeiro.ts`, `src/lib/actions/portal-escola.ts` e `src/lib/actions/portal-documentos.ts` com validação única de sessão/vínculo/módulo/escola (`validarVinculoPortal`/`exigirModuloVisivel`/`exigirSessaoPortal`) e cargas agregadas por tela/aluno; módulos ocultos não consultam dados
- [X] T034 [US3] Ajustar `src/components/portal/portal-provider.tsx`, `src/app/portal/[slug]/page.tsx`, `src/app/portal/[slug]/aluno/page.tsx`, `src/components/portal/inicio-cards.tsx` e `src/components/portal/portal-sidebar.tsx` para carga consolidada por aluno/contexto no Início, sem repetir dados já cobertos, sem polling de dados e preservando sessão/inatividade (depende de T033)
- [X] T035 [P] [US3] Ajustar as telas do Portal em `src/app/portal/[slug]/aluno/boletim/page.tsx`, `documentos/page.tsx`, `financeiro/page.tsx`, `frequencia/page.tsx`, `horarios/page.tsx`, `comunicados/page.tsx`, `ocorrencias/page.tsx` e `src/components/portal/**` (boletim, documentos-portal, documento-gerador, financeiro-portal, comunicado-modal, ocorrencia-modal, inicio-cards) para carga agregada/uma vez por tela, preparo de fatura/documentos sob demanda e sem refetch ao retornar (depende de T033)
- [X] T036 [US3] Revisar a seleção/troca de aluno no Portal em `src/app/portal/[slug]/selecionar-aluno/page.tsx`, `src/components/portal/**` e `src/components/portal/portal-provider.tsx`: descartar dados do aluno anterior, carregar o novo contexto uma vez e validar que módulo oculto não gera requisição de dados (depende de T033, T034)
- [X] T037 [US3] Re-medir o Portal (Início e todas as telas, troca de aluno, módulo oculto, financeiro sob demanda, sessão/inatividade) com harness/QA e registrar em `specs/061-auditoria-desempenho-sistema/auditoria/relatorio.md`; se não houver acesso de responsável, registrar bloqueio/limitação sem simular bypass (depende de T033–T036)

**Checkpoint**: Portal rápido e sem repetição de dados entre módulos, com permissões/visibilidade preservadas.

---

## Phase 6: User Story 4 - Módulos de gestão e cadastros sem lentidão (Priority: P2)

**Goal**: Todos os módulos de gestão/cadastros (Escolas/Censo, Turmas, Quadro de Aulas, Plano de Ensino, Estrutura Acadêmica, Métodos, Indicadores, Rendimento, Acompanhamento, Ocorrências, Comunicados, Perfis, Auditoria, BNCC, Configurações, Uniformes, Faltas, Rematrículas, Importação, Conselho, Agenda) carregam de forma consolidada, paginada/limitada e sem consultas desnecessárias.

**Independent Test**: Em cada módulo, abrir a tela, digitar em buscas, aplicar filtros, paginar, abrir modais/expansões e alternar escola/ano; confirmar cargas únicas/limitadas, debounce/guarda de corrida, modal sob demanda e zero refetch ao retornar.

### Implementation for User Story 4

- [X] T038 [P] [US4] Otimizar Escolas/Censo em `src/app/(app)/escolas/page.tsx`, `src/app/(app)/escolas/[id]/page.tsx`, `src/app/(app)/escolas/novo/page.tsx`, `src/components/censo/escola-form.tsx` (reduzir os 18 `useEffect`), `src/app/(app)/(auth)/censo-escolar/page.tsx`, `src/components/censo/**`, `src/lib/actions/schools.ts`, `src/lib/actions/censo.ts`, `src/lib/actions/censo-situacao-final.ts`, `src/lib/actions/documentos-config.ts` — carga consolidada por aba/contexto, dados do Censo/configurações sob demanda e validações/escopo preservados
- [X] T039 [P] [US4] Otimizar Turmas e Funções em `src/app/(app)/gestao-turmas/turmas/page.tsx`, `src/lib/actions/turmas.ts`, `src/lib/actions/funcoes-profissionais.ts` e `src/app/(app)/gestao-usuarios/funcoes/page.tsx` (e componentes de formulário da feature): carga única por contexto, filtros/ano/escola com debounce/guarda e modal/edição sob demanda
- [X] T040 [P] [US4] Otimizar Quadro de Aulas em `src/app/(app)/gestao-turmas/quadro-aulas/page.tsx`, `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx`, `src/components/quadro-aulas/**`, `src/lib/actions/quadro-aulas.ts` e `src/lib/actions/quadro-aulas-consulta.ts`: consolidar carga da grade/turmas/disciplinas/professores, evitar refetch por célula/aba e preservar validações de conflito/extras
- [X] T041 [P] [US4] Otimizar Plano de Ensino em `src/app/(app)/gestao-pedagogica/plano-ensino/page.tsx`, `src/app/(app)/gestao-pedagogica/plano-ensino/turma/[turmaId]/page.tsx`, `src/app/(app)/gestao-pedagogica/plano-ensino/[id]/page.tsx`, `src/app/(app)/gestao-pedagogica/plano-ensino/criar/page.tsx`, `src/components/plano-ensino/**` e `src/lib/actions/plano-ensino.ts`: cargas agregadas por turma/plano/período, dados sob demanda e sem refetch ao alternar períodos/abas
- [X] T042 [P] [US4] Otimizar Estrutura Acadêmica/Matrizes/Calendários/Disciplinas em `src/app/(app)/gestao-academica/estrutura-academica/page.tsx`, `src/app/(app)/gestao-academica/estrutura-academica/TabCalendarios.tsx`, `src/app/(app)/gestao-academica/estrutura-academica/matrizes/[id]/page.tsx`, `src/app/(app)/gestao-academica/estrutura-academica/matrizes/novo/page.tsx`, `src/app/(app)/gestao-academica/estrutura-academica/MatrizForm.tsx`, `src/components/matrizes/**`, `src/app/(app)/gestao-pedagogica/disciplinas/page.tsx`, `src/lib/actions/matrizes.ts`, `src/lib/actions/disciplinas.ts`, `src/lib/actions/calendarios.ts` e `src/lib/actions/etapas-ensino.ts`
- [X] T043 [P] [US4] Otimizar Métodos e Indicadores em `src/app/(app)/gestao-academica/metodos/page.tsx`, `src/app/(app)/gestao-academica/metodos/[id]/page.tsx`, `src/app/(app)/gestao-academica/metodos/novo/page.tsx`, `src/components/metodos/**`, `src/app/(app)/gestao-pedagogica/indicadores/page.tsx`, `src/lib/actions/metodos.ts` e `src/lib/actions/indicadores.ts`
- [X] T044 [P] [US4] Otimizar Rendimento em `src/app/(app)/gestao-pedagogica/rendimento/page.tsx`, `src/components/rendimento/**`, `src/lib/actions/rendimento.ts` e `src/lib/actions/rendimento-calculo.ts`: carga progressiva por aba/contexto, drill-downs sob demanda, sem refazer panorama ao abrir detalhe e preservando cálculos/regras
- [X] T045 [P] [US4] Otimizar Acompanhamento de Frequências em `src/app/(app)/gestao-academica/acompanhamento-frequencias/page.tsx`, `src/components/acompanhamento-frequencias/**` e `src/lib/actions/acompanhamento-frequencias.ts`: carga consolidada por filtros, paginação/limites, debounce/guarda e preservação da paridade de cálculo
- [X] T046 [P] [US4] Otimizar Ocorrências em `src/app/(app)/ocorrencias/page.tsx`, `src/app/(app)/ocorrencias/novo/page.tsx`, `src/app/(app)/ocorrencias/[id]/page.tsx`, `src/components/ocorrencias/**` e `src/lib/actions/ocorrencias.ts`: lista/KPIs/filtros com carga única, formulário e selects sob demanda
- [X] T047 [P] [US4] Otimizar Comunicados em `src/app/(app)/comunicados/page.tsx`, `src/app/(app)/comunicados/novo/page.tsx`, `src/app/(app)/comunicados/[id]/page.tsx`, `src/components/comunicados/**` e `src/lib/actions/comunicados.ts`: anos/etapas/turmas em carga agregada, edição sob demanda, filtros com debounce/guarda
- [X] T048 [P] [US4] Otimizar Perfis e Permissões em `src/app/(app)/gestao-usuarios/perfis/page.tsx`, `src/app/(app)/gestao-usuarios/perfis/[id]/page.tsx`, `src/components/perfis/**` e `src/lib/actions/perfis.ts`: lista/matriz/recursos com carga consolidada, sem refetch ao alternar abas/editar e mantendo validações/auditoria
- [X] T049 [P] [US4] Otimizar Auditoria em `src/app/(app)/auditoria/page.tsx`, `src/components/auditoria/**` e `src/lib/actions/auditoria.ts`: paginação/filtros server-side com debounce/guarda, detalhes sob demanda e sem recarregar lista em retorno
- [X] T050 [P] [US4] Otimizar BNCC em `src/app/(app)/bncc/**/page.tsx` (áreas, campos, competências, consulta, direitos, habilidades, objetivos, objetos, unidades) e `src/lib/actions/bncc-competencias.ts` (e componentes/dados usados): consolidar carga/busca/paginação e evitar consultas duplicadas entre abas/filtros
- [X] T051 [P] [US4] Otimizar Justificativas/Faltas em `src/app/(app)/configuracoes/justificativas-falta/page.tsx`, `src/app/(app)/gestao-academica/faltas-justificadas/page.tsx`, `src/components/justificativas/**`, `src/components/faltas-justificadas/**`, `src/lib/actions/justificativas-falta.ts` e `src/lib/actions/faltas-justificadas.ts`: cargas consolidadas, elegibilidade calculada no servidor, modais/detalhes sob demanda e filtros com guarda
- [X] T052 [P] [US4] Otimizar Entrega de Uniformes em `src/app/(app)/gestao-academica/entrega-uniformes/page.tsx`, `src/components/uniformes/**` e `src/lib/actions/uniformes.ts`: consolidar anos/turmas/alunos/entregas por contexto, carregar histórico sob demanda e evitar refetch ao expandir/trocar filtros
- [X] T053 [P] [US4] Otimizar Rematrículas, Importação Inicial, Conselho de Classe e Agenda em `src/app/(app)/gestao-academica/rematriculas/page.tsx`, `src/components/rematriculas/**`, `src/lib/actions/rematriculas.ts`; `src/app/(app)/(auth)/importacao-inicial/page.tsx`, `src/components/importacao/**`, `src/lib/actions/importacao.ts`; `src/app/(app)/gestao-pedagogica/conselho-classe/page.tsx`, `src/components/conselho-classe/**`, `src/lib/actions/conselho-classe.ts`; `src/components/agenda/**` e `src/lib/actions/agenda.ts`: cargas agregadas/sob demanda, paginação/limites e preservação de regras
- [X] T054 [US4] Re-medir a matriz completa dos módulos P2 com `scripts/audit-desempenho.mjs` (1366×900 + 360×800), registrar deltas/SC em `specs/061-auditoria-desempenho-sistema/auditoria/relatorio.md` e, se houver gargalo de banco comprovado (Rendimento/Acompanhamento/Relatórios/listas), criar migration aditiva em `supabase-migrations/patch_desempenho_consultas.sql` (índices/RPCs com grants/RLS no padrão) e re-medir (depende de T038–T053)

**Checkpoint**: todos os módulos de gestão/cadastro com cargas otimizadas e medidas.

---

## Phase 7: User Story 5 - Ações e carregamentos comunicam estado sem travar nem duplicar envios (Priority: P2)

**Goal**: Escritas e operações em lote exibem andamento, bloqueiam duplo envio, preservam dados em erro com retry, atualizam apenas blocos afetados e não bloqueiam a navegação; integrações externas ficam isoladas em background.

**Independent Test**: Em formulários e ações em lote, clicar repetidamente durante o processamento, provocar erro e tentar novamente, concluir com sucesso; confirmar envio único, dados preservados, atualização parcial e auditoria mantida.

### Implementation for User Story 5

- [X] T055 [P] [US5] Revisar estado pendente/bloqueio de duplo envio nos formulários e diálogos de escrita: `src/components/usuarios/PessoaForm.tsx`, `src/components/censo/escola-form.tsx`, `src/app/(app)/gestao-turmas/turmas/page.tsx` (e formulário de turma), `src/components/plano-ensino/plano-aula-form.tsx`, `src/components/comunicados/**`, `src/components/ocorrencias/ocorrencia-form.tsx`, `src/components/perfis/perfil-form.tsx`, `src/components/justificativas/justificativa-form-dialog.tsx`, `src/components/uniformes/editar-entrega-dialog.tsx` e `src/components/matriculas/**` — botão em andamento/desabilitado, envio único, preservação dos dados em erro e atualização apenas dos blocos afetados
- [X] T056 [P] [US5] Revisar ações em lote e background: `src/components/faturamento/desconto-antecipacao-dialog.tsx`, `src/components/faturamento/plano-dialog.tsx`, `src/components/faturamento/cobrancas-client.tsx`, `src/components/faturamento/configuracao-client.tsx`, `src/components/faturamento/geracao-wizard.tsx`, `src/lib/actions/faturamento.ts`, `src/lib/actions/faturamento-asaas.ts`, `src/lib/actions/faturamento-descontos.ts`, `src/components/faltas-justificadas/justificar-faltas-dialog.tsx`, `src/components/faltas-justificadas/**`, `src/components/importacao/**`, `src/lib/actions/faltas-justificadas.ts` e `src/lib/actions/importacao.ts` — feedback de andamento/lote, bloqueio de duplo clique, fila/background sem bloquear navegação e atualização parcial
- [X] T057 [P] [US5] Revisar ações de edição/exclusão e autosave: `src/components/painel-pessoa/modal-historico-manual.tsx`, `src/components/painel-pessoa/**`, `src/hooks/use-campo-persistido.ts`, `src/components/diario-classe/**`, `src/lib/actions/historico-manual.ts`, `src/lib/actions/diario-classe.ts`, `src/lib/actions/pareceres.ts`, `src/lib/actions/avaliacoes-indicadores.ts` e `src/lib/actions/avaliacoes-numericas.ts` — retry/feedback sem perder dados, sem chamadas duplicadas, preservando a fila de salvamento da spec 050 e auditoria
- [X] T058 [US5] Revisar estados de erro/retry de carregamento parcial em `src/app/(app)/**`, `src/app/portal/[slug]/**` e `src/components/**`: blocos com falha exibem erro + "Tentar novamente" sem derrubar os demais nem limpar filtros; mensagens claras; `aria-busy`/`role=alert`; sem erros no console (depende de T055–T057)
- [X] T059 [US5] Re-medir cenários de escrita/feedback/duplo envio/retry com harness e QA (formulários, lote, exclusão, autosave) e registrar em `specs/061-auditoria-desempenho-sistema/auditoria/relatorio.md`, validando SC-007/SC-011 (depende de T055–T058)

**Checkpoint**: escritas e carregamentos com feedback, sem duplo envio ou bloqueios indevidos.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Re-medição completa, responsividade, segurança/multi-tenant/auditoria, validação técnica e fechamento do relatório.

- [X] T060 Executar a matriz completa depois (`node scripts/audit-desempenho.mjs --fase depois` em 1366×900 com 3 rodadas + checagem 360×800 + ociosidade), salvar `specs/061-auditoria-desempenho-sistema/auditoria/depois.json`/screenshots e consolidar em `specs/061-auditoria-desempenho-sistema/auditoria/relatorio.md` a tabela baseline × depois por unidade, achados/estratégias, SC-001..SC-011, deltas e limitações
- [X] T061 [P] Verificar responsividade 360×800/1366×900 e dark mode nas telas revisadas (`src/app/**`, `src/components/**`): sem rolagem lateral involuntária/cortes/sobreposição, gráficos e tabelas adaptados, tokens preservados e funcionalidades mantidas; registrar evidências no relatório
- [X] T062 [P] Revisar segurança/permissões/multi-tenant/auditoria após as otimizações nos arquivos alterados (`src/lib/actions/**`, `src/components/**`, `src/app/**`): validadores presentes nas ações agregadas, `school_id` imposto no servidor, Portal com `validarVinculoPortal`/`exigirModuloVisivel`/`exigirSessaoPortal`, `registrarAuditoria` nas mutações, bloqueio de sessão expirada/permissão revogada; corrigir desvios
- [X] T063 Executar `npx tsc --noEmit`, `npx eslint` nos arquivos novos/alterados em `src/` e `npx next build`; corrigir erros/avisos novos e registrar resultados em `specs/061-auditoria-desempenho-sistema/auditoria/relatorio.md`
- [X] T064 Executar o QA manual do `specs/061-auditoria-desempenho-sistema/quickstart.md` (cenários A–H), incluindo Portal (se acesso), ociosidade, escrita/retry e responsividade; registrar evidências/limitações
- [X] T065 Atualizar `AGENTS.md` com o resumo/resultados da spec 061 e pendências ambientais (ex.: acesso ao Portal, migration aplicada no SQL Editor), encerrar servidor local/Chrome/CDP de teste (portas 3001/9222) e remover perfil temporário de navegador

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: sem dependências — deve ser concluída primeiro (baseline obrigatório antes de qualquer alteração de código).
- **Phase 2 (Foundational)**: depende da Phase 1 (baseline/medições) e bloqueia todas as histórias.
- **Phase 3 (US1 — P1)**: depende da Phase 2; é o MVP (telas de uso diário internas).
- **Phase 4 (US2 — P1)**: depende da Phase 2 e, na prática, da Phase 3 para não conflitar com arquivos das telas P1; cobre abas/retornos/modais/guarda de corrida/contexto.
- **Phase 5 (US3 — P1)**: depende da Phase 2; pode ser executada em paralelo à Phase 3/4 por arquivos distintos (Portal), recomendando-se após US1/US2 para reutilizar padrões.
- **Phase 6 (US4 — P2)**: depende da Phase 2; tarefas T038–T053 podem rodar em paralelo entre si (módulos/arquivos distintos); T054 depende de todas.
- **Phase 7 (US5 — P2)**: depende das fases de implementação (US1–US4) por tocar formulários/ações já ajustados; T055–T057 em paralelo; T058 depende de T055–T057; T059 depende de T058.
- **Phase 8 (Polish)**: depende de todas as fases concluídas.

### User Story Dependencies

- **US1 (P1)**: após Foundational; sem dependência de outras histórias. MVP.
- **US2 (P1)**: após Foundational; compartilha arquivos das telas P1, por isso executar após US1; entrega padrão de abas/modais/corrida reutilizável nas demais histórias.
- **US3 (P1)**: após Foundational; independente de US1/US2 por domínio (Portal), mas reutiliza os padrões de hook/estado/chave da Foundational.
- **US4 (P2)**: após Foundational/US2 (para padrões de abas/modais); módulos independentes entre si.
- **US5 (P2)**: após US1–US4; cobre transversalmente escritas/feedback.

### Parallel Opportunities

- **Setup**: T003 pode rodar junto com T001/T002.
- **Foundational**: T006, T007, T008 e T010 tocamm arquivos diferentes e podem rodar em paralelo; T009 depende de T006; T011 depende de T006–T010.
- **US1**: backends/frentes de módulos diferentes podem rodar em paralelo: T012 (Dashboard), T014 (Painel do Aluno), T015 (Diário), T017 (Matrículas), T019 (Faturamento), T021 (Documentos/Relatórios), T022 (Documentos oficiais), T023 (Usuários). As tarefas de frontend dependem da respectiva backend (T013←T012, T016←T015, T018←T017, T020←T019, T024←T023). T025 só após T012–T024.
- **US2**: T026, T027, T028, T029, T031 em arquivos distintos podem rodar em paralelo; T030 após T026–T029; T032 após T026–T031.
- **US3**: T033 e T034 podem iniciar juntas em partes distintas; T035 em paralelo com T034 após T033; T036 após T034; T037 após todas.
- **US4**: T038–T053 são módulos/arquivos diferentes e podem rodar em paralelo; T054 ao final.
- **US5**: T055, T056 e T057 em arquivos distintos podem rodar em paralelo; T058 após T055–T057; T059 após T058.
- **Polish**: T061 e T062 podem rodar em paralelo após T060 (ou junto da revisão final), T063–T065 sequenciais.

---

## Parallel Example: User Story 1 (Dashboard / Diário / Matrículas / Faturamento / Documentos / Usuários)

```text
# Backends independentes em paralelo (após Phase 2):
Task: "T012 [P] [US1] Consolidar ações do Dashboard em src/lib/actions/dashboard.ts e src/lib/actions/dashboard-financeiro.ts"
Task: "T015 [P] [US1] Consolidar ações do Diário de Classe em src/lib/actions/diario-classe.ts..."
Task: "T017 [P] [US1] Consolidar ações de Matrículas em src/lib/actions/matriculas.ts..."
Task: "T019 [P] [US1] Consolidar ações de Faturamento em src/lib/actions/faturamento.ts..."
Task: "T021 [P] [US1] Otimizar Documentos/Relatórios em src/components/documentos/relatorios/** e src/lib/actions/relatorios.ts"
Task: "T022 [P] [US1] Otimizar documentos oficiais em src/components/documentos/documento-gerador.tsx..."
Task: "T023 [P] [US1] Otimizar listagem de Gestão de Usuários em src/app/(app)/gestao-usuarios/usuarios/page.tsx..."
```

## Parallel Example: User Story 4 (módulos P2)

```text
# Após Foundational/US2, módulos independentes podem rodar em paralelo:
Task: "T038 [P] [US4] Otimizar Escolas/Censo..."
Task: "T040 [P] [US4] Otimizar Quadro de Aulas..."
Task: "T041 [P] [US4] Otimizar Plano de Ensino..."
Task: "T042 [P] [US4] Otimizar Estrutura Acadêmica/Matrizes/Calendários/Disciplinas..."
Task: "T044 [P] [US4] Otimizar Rendimento..."
Task: "T049 [P] [US4] Otimizar Auditoria..."
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Concluir Phase 1 (harness + inventário + baseline) — obrigatório antes de qualquer mudança.
2. Concluir Phase 2 (padrões compartilhados de estado/cache/validação).
3. Implementar Phase 3 (US1 — telas diárias internas) e rodar T025 (re-medição).
4. **STOP and VALIDATE**: comparar baseline × depois nas telas P1, confirmar SC-002..SC-007/SC-011 aplicáveis, QA funcional e responsividade.

### Incremental Delivery

1. Setup + Foundational → ferramenta e padrões prontos.
2. US1 (P1, interno diário) → medir, validar MVP.
3. US2 (P1, abas/modais/retornos/corrida) → medir.
4. US3 (P1, Portal do Responsável) → medir (ou registrar bloqueio de acesso).
5. US4 (P2, módulos de gestão/cadastros) → medir matriz completa.
6. US5 (P2, escritas/feedback/duplo envio) → QA.
7. Polish (re-medição final, relatório, validação, AGENTS.md).

### Parallel Team Strategy

Com mais de um executor: após Setup + Foundational, dividir por módulo/arquivo nas US1/US4 (sem conflitos de arquivo) e por domínio no Portal (US3); manter um único executor para o harness CDP e as medições de sessão (evitar conflito de sessão única).

---

## Notes

- `[P]` = arquivos diferentes, sem dependência de tarefa incompleta; revisar dependências antes de paralelizar arquivos shared (ex.: `src/lib/actions/people.ts` em T023/T024).
- Sem tarefas de teste automatizado: a validação é por harness CDP, QA manual do `quickstart.md`, `tsc`, `eslint` e `next build`.
- Toda tarefa de alteração de comportamento deve preservar regras de negócio, permissões, isolamento multi-escola, auditoria, tokens, dark mode e responsividade (360 px a 1366 px).
- Heartbeats de sessão (`verificarSessaoInterna` ~5 s, `renovarPresencaInterna` ~25 s) não são requisições de dados e não devem ser removidos; tarefas de background (fila Asaas) não podem bloquear a UI.
- Commits devem ser feitos por grupo lógico/fase, somente quando solicitado pelo usuário; ao final, registrar limitações ambientais (ex.: acesso ao Portal, migration de índice/RPC aplicada no SQL Editor).
