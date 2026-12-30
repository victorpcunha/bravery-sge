# Tasks: Turma Multietapa, Subetapas e Disciplinas por Etapa de Ensino

**Input**: Design documents from `/specs/068-turma-multietapa-subetapas/`

**Prerequisites**: [plan.md](./plan.md) (required), [spec.md](./spec.md) (required), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: A spec não solicita TDD e o projeto não possui suíte automatizada. Não há tasks de teste automatizado; a verificação usa `npx tsc --noEmit`, `npx eslint`, `npx next build`, smoke Node dos helpers puros de `src/lib/turma-composicao.ts` e o QA manual do [quickstart.md](./quickstart.md).

**Organization**: Tasks agrupadas por história de usuário (US1–US4), com fase de fundação (módulo neutro, componentes de UI e Server Actions) e fase de polimento. Cada história adiciona um incremento testável ao modal de Turma.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: pode rodar em paralelo com outras tasks `[P]` do mesmo bloco (arquivos diferentes, sem dependência entre si além das dependências indicadas)
- **[Story]**: US1, US2, US3 ou US4 (fases de Setup/Fundacional/Polish não têm label)
- Todos os caminhos são relativos à raiz do repositório; incluir caminho exato do arquivo em cada task

## Path Conventions

Projeto único Next.js: `src/` na raiz; documentos da feature em `specs/068-turma-multietapa-subetapas/`. **Sem migrations**: a feature reutiliza tabelas/colunas existentes.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Não há infraestrutura nova a inicializar.

**Nenhuma tarefa de setup**: a feature não cria rota, recurso de permissão, migration, tabela ou dependência npm. O módulo neutro, os 3 componentes de domínio e as alterações nas Server Actions existentes fazem parte da fundação bloqueante (Phase 2).

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Criar o módulo neutro `src/lib/turma-composicao.ts`, os 3 componentes de domínio em `src/components/turmas/` e estender as Server Actions de Turma (`getEstruturaEtapasTurma`, `getTurma` enriquecido, validação/persistência de composição em `createTurma`/`updateTurma`). **Tudo nesta fase é pré-requisito para as histórias.**

**⚠️ CRITICAL**: Nenhuma história pode começar antes de T001–T008 (T001 primeiro; T002–T005 podem rodar em paralelo após T001; T006 depende de T001/T005; T007 depende de T001; T008 depende de T001–T007).

- [X] T001 [P] Criar `src/lib/turma-composicao.ts` (módulo neutro, sem `'use server'`, sem Supabase/I/O, sem imports com alias) conforme [contracts/actions-composicao-turma.md](./contracts/actions-composicao-turma.md) §1 e [data-model.md](./data-model.md) §§2 e 4: exportar `CODIGOS_ETAPA_MULTIETAPA`, `ETAPAS_COMPONENTES_POR_MULTIETAPA` (`3→[1,2]`, `22→[14..21,41]`, `56→[1,2,14..21,41]`, `72→[69,70]`), `CODIGOS_AGREGADA_INFANTIL`, tipos `SubetapaOpcao`, `DisciplinaOpcao`, `EstruturaEtapaTurma`, `SelecaoComposicaoTurma`, `ContextoValidacaoComposicao`, `ErroComposicaoTurma` e funções `etapasComponentesElegiveis`, `ehEtapaMultietapa`, `ordenarEtapasPorCodigo`, `calcularExigirDisciplinas`, `formasOrganizacaoCompativeis` (interseção por Etapas componentes), `agruparSubetapasPorEtapa`, `subetapasOrfas`, `validarComposicaoTurma`, `mensagemComposicaoTurma`, `achatarSubetapasPorEtapa`, `achatarDisciplinasPorEtapa`.
- [X] T002 [P] Criar `src/components/turmas/subetapas-etapa-selector.tsx` (`'use client'`) conforme [contracts/ui-composicao-turma.md](./contracts/ui-composicao-turma.md) §3: props `etapaNome`, `subetapas`, `selecionadas`, `onToggle`, `erro?`, `carregando?`; título "Subetapas de {etapaNome}", `PillToggleGroup multiple size="sm"` em grid responsivo (2/3/4 colunas), erro em `role="alert"`, loading `aria-live="polite"`, retorno `null` quando não carregando e sem Subetapas, apenas tokens do Design System (sem hex/cores hardcoded).
- [X] T003 [P] Criar `src/components/turmas/composicao-etapas-card.tsx` (`'use client'`) conforme [contracts/ui-composicao-turma.md](./contracts/ui-composicao-turma.md) §4: card "Etapas de Ensino da Turma Multietapa" com pills das Etapas componentes selecionáveis (múltipla), sub-bloco por Etapa componente selecionada ("Subetapas de {etapa}" com pills quando houver Subetapas; texto neutro quando não houver), estado vazio geral orientando **Estrutura Acadêmica → Etapas**, carregamento/erro de carregamento, `errosPorEtapa`/`erroGeral` em `role="alert"`; proibido exibir "Nenhuma subetapa configurada para esta etapa na Estrutura Acadêmica." no nível da Etapa principal.
- [X] T004 [P] Criar `src/components/turmas/disciplinas-por-etapa-card.tsx` (`'use client'`) conforme [contracts/ui-composicao-turma.md](./contracts/ui-composicao-turma.md) §5: card "Disciplinas" com um sub-bloco por grupo/Etapa componente (título da Etapa, botão "Selecionar Todas"/"Limpar Todas" do grupo, `PillToggleGroup multiple size="sm"` em grid responsivo, mensagens de matriz ausente/vazia e erro por grupo em `role="alert"`), sem alterar outros grupos; `erroGeral` no topo; apenas tokens oficiais.
- [X] T005 [P] Em `src/lib/actions/turmas.ts`, conforme [contracts/actions-composicao-turma.md](./contracts/actions-composicao-turma.md) §§2 e 3.1 e [data-model.md](./data-model.md) §5: implementar `getEstruturaEtapasTurma({ schoolId, anoLetivoId, etapaIds, pessoaId? })` com validação de sessão/`validarEscolaDaPessoa`, validação de que o ano pertence à escola, carregamento em lote de Etapas ativas, Subetapas, matriz ativa determinística por Etapa (`created_at asc, id asc`), períodos e itens de matriz (label de disciplina ou campo de experiência; dedup por `d[:disciplina]`/`c[:campo]`, paginação em blocos de 1.000 se necessário), retornando `Record<string, EstruturaEtapaTurma>`; enriquecer `getTurma` com `subetapas` selecionadas (`id, etapa_ensino_id, nome`), `multietapa` com `etapa_codigo/etapa_nome/ativa` e fallback legado via `etapas_ensino_ids` extras, e `disciplinas` com `etapa_ensino_id` derivado da matriz e `nome` (disciplina/campo) por item.
- [X] T006 Em `src/lib/actions/turmas.ts`, conforme [contracts/actions-composicao-turma.md](./contracts/actions-composicao-turma.md) §§3.2–3.4 e [data-model.md](./data-model.md) §§3–4: estender tipos/payloads de `createTurma`/`updateTurma` (`multietapa_etapas`, `multietapa_subetapas_ids`, `disciplinas` com semântica de lista única/achatada), normalizar seleção conforme `multietapa` (`componentes=[]` em etapa única), validar composição no servidor com fatos do banco (Etapas ativas/elegíveis, Subetapas por Etapa, matriz ativa/itens, `calcularExigirDisciplinas`, `validarComposicaoTurma`) **antes de qualquer insert/update/auditoria**, sincronizar `etapas_ensino_ids = [principal, ...componentes]` (ou `[principal]`) e `multietapa_subetapas_ids`, persistir `turmas_multietapa`/`turmas_disciplinas` normalizados (limpando componentes em etapa única); manter `validarPermWrite`, `garantirTurmaAberta`, validações atuais e auditoria.
- [X] T007 [P] Executar smoke Node dos helpers puros de `src/lib/turma-composicao.ts` (script temporário fora do repositório ou `node` com type stripping; sem dependência nova) cobrindo os asserts de [quickstart.md](./quickstart.md) §2.1: mapas de componentes (3/22/56/72 e não elegíveis), `ehEtapaMultietapa`, `calcularExigirDisciplinas`, validação (sem componente, componente inválida, Subetapa obrigatória por Etapa com Subetapas, Subetapa inválida/órfã, disciplina obrigatória por componente, disciplina inválida, sem matriz, Infantil sem disciplinas), agrupamento/achatamento/órfãs e interseção de Formas; corrigir divergências em `src/lib/turma-composicao.ts` até todos os asserts passarem.
- [X] T008 Executar `npx tsc --noEmit` e `npx eslint src/lib/turma-composicao.ts src/lib/actions/turmas.ts src/components/turmas/subetapas-etapa-selector.tsx src/components/turmas/composicao-etapas-card.tsx src/components/turmas/disciplinas-por-etapa-card.tsx` e corrigir erros/achados novos da fundação antes de iniciar histórias (baseline pré-existente de `any`/`set-state-in-effect` em arquivos antigos é aceitável).

**Checkpoint**: Fundação pronta — helpers puros validados, componentes prontos e Server Actions com leitura em lote/validação/persistência de composição compilando.

---

## Phase 3: User Story 1 - Configurações na ordem correta e subetapas em turma de etapa única (Priority: P1) 🎯 MVP

**Goal**: Modal com "Multietapa" primeiro em Configurações, "Organização Curricular da Turma" depois de Configurações, e seletor múltiplo de Subetapas da Etapa selecionada em turma de etapa única, com persistência/validação/limpeza ao trocar Etapa.

**Independent Test**: Abrir Nova Turma, conferir ordem dos cards/Multietapa primeiro; selecionar Curricular + Creche (0 a 3 anos) com Subetapas Infantil 1/2/3 cadastradas, ver o seletor em Configurações, marcar Infantil 1 e 3, salvar/reabrir e conferir; tentar salvar sem Subetapa (bloqueado); trocar para Pré-escola e conferir limpeza; Etapa sem Subetapas não exige. Cenários 3.1, 3.2 e 3.3 do [quickstart.md](./quickstart.md).

### Implementation for User Story 1

- [X] T009 [US1] Em `src/app/(app)/gestao-turmas/turmas/TurmaForm.tsx`, conforme [contracts/ui-composicao-turma.md](./contracts/ui-composicao-turma.md) §6.1 e §6.2: substituir o estado legado de Subetapas/Disciplinas/componentes por estado normalizado (`componentesSelecionadas`, `subetapasPorEtapa`, `disciplinasPorEtapa`, `estruturaPorEtapa`, `carregandoEstrutura`, `erroEstrutura`, `subetapasOrfas`, `disciplinasOrfas`, `errosComposicao`), adaptar `FormData`/`emptyForm`, carregar em `useEffect` de edição o retorno enriquecido de `getTurma` (agrupando `subetapas`/`disciplinas` por `etapa_ensino_id` e componentes de `multietapa`), chamar `getEstruturaEtapasTurma` em lote com guarda de sequência (`requestId`) e limpar estado em "Nova Turma".
- [X] T010 [US1] Em `src/app/(app)/gestao-turmas/turmas/TurmaForm.tsx`, conforme [contracts/ui-composicao-turma.md](./contracts/ui-composicao-turma.md) §§1–3: reorganizar a ordem dos cards no JSX (Configurações → [Etapas de Ensino da Turma Multietapa] → Organização Curricular → Formas de Organização → Disciplinas → Profissionais), colocar o controle "Multietapa" como primeiro elemento de Configurações, remover o bloco antigo de Subetapas do modo multietapa e integrar `SubetapasEtapaSelector` dentro de Configurações para etapa única (abaixo de "Etapa de Ensino", somente quando `!multietapa`, Etapa principal selecionada e `estruturaPorEtapa[etapaId].subetapas.length > 0`), exibindo `erro`/`carregando` conforme contrato.
- [X] T011 [US1] Em `src/app/(app)/gestao-turmas/turmas/TurmaForm.tsx`, conforme [contracts/ui-composicao-turma.md](./contracts/ui-composicao-turma.md) §§6.1–6.4 e [data-model.md](./data-model.md) §§3.3 e 4: implementar handlers de etapa única (`handleEtapaEnsinoChange` com limpeza de mapas e carga da estrutura da Etapa selecionada; `handleEtapaAgregadaChange` mantendo limpeza; toggle de Subetapa/Disciplina por Etapa via mapas; toggle "Selecionar Todas" por grupo quando aplicável), reset ao alternar "Multietapa"/trocar Etapa, validação cliente com `validarComposicaoTurma` antes de salvar (exibindo erros por Etapa/card e toast com a primeira mensagem), bloqueio se `carregandoEstrutura`/`erroEstrutura`/órfãs, e montagem do payload final (`multietapa_etapas` vazio em etapa única, `multietapa_subetapas_ids` achatado apenas de Etapas permitidas, `disciplinas` achatadas quando `showDisciplinas` e `[]` quando não).
- [ ] T012 [US1] Validar a US1 conforme [quickstart.md](./quickstart.md) §§3.1, 3.2 e 3.3: conferir ordem dos cards/Multietapa primeiro/Organização Curricular após Configurações; no cenário Creche com Subetapas, ver seletor somente com as 3 Subetapas, selecionar múltiplas, salvar/reabrir e conferir via SQL de apoio §1.1 #3/#5; validar bloqueio sem Subetapa, Etapa sem Subetapas sem exigência, troca de Etapa limpando seleções e disciplinas; corrigir divergências em `src/app/(app)/gestao-turmas/turmas/TurmaForm.tsx`, `src/components/turmas/subetapas-etapa-selector.tsx` ou `src/lib/actions/turmas.ts`.

**Checkpoint**: US1 funcional e testável isoladamente — ordem/Configurações e Subetapas de etapa única persistindo e validando.

---

## Phase 4: User Story 2 - Composição multietapa da Educação Infantil por Etapas e Subetapas (Priority: P1)

**Goal**: Com Multietapa ativo, o card "Etapas de Ensino da Turma Multietapa" seleciona Etapas de Ensino componentes elegíveis (ex.: Creche e Pré-escola para Infantil Unificada) e, sob cada componente selecionada, suas Subetapas; Formas de Organização aparece depois da composição e considera as componentes; a mensagem "Nenhuma subetapa..." não aparece no nível da Etapa principal.

**Independent Test**: Com Creche (Infantil 1–3) e Pré-escola (Infantil 4–5) ativas, ativar Multietapa, escolher Infantil Unificada, confirmar opções Creche/Pré-escola (sem mensagem de "Nenhuma subetapa..." no nível da unificada e sem Subetapas antes de escolher componente), selecionar Creche + Infantil 3 e Pré-escola + Infantil 4/5, salvar/reabrir e conferir agrupamento; validar bloqueios sem componente e componente com Subetapas sem seleção, componente sem Subetapas permitida, estado vazio sem componentes ativas e desmarcação limpando Subetapas. Cenários 3.4 e 3.6 do [quickstart.md](./quickstart.md).

### Implementation for User Story 2

- [X] T013 [US2] Em `src/app/(app)/gestao-turmas/turmas/TurmaForm.tsx`, conforme [contracts/ui-composicao-turma.md](./contracts/ui-composicao-turma.md) §§2, 4 e 6.1–6.2 e [research.md](./research.md) R-04/R-05: implementar a ativação/troca de Etapa multietapa — ao ativar "Multietapa" ou selecionar uma Etapa multietapa, limpar seleções/erros/pendências, calcular as Etapas candidatas ativas a partir de `etapas` prop + `etapasComponentesElegiveis(codigoPrincipal)` em ordem de código, chamar `getEstruturaEtapasTurma` **uma vez** com todos os IDs candidatos (mais Etapas donas de Subetapas legadas, se houver), guardar `estruturaPorEtapa` e controlar `carregandoEstrutura`/`erroEstrutura` com guarda de sequência.
- [X] T014 [US2] Em `src/app/(app)/gestao-turmas/turmas/TurmaForm.tsx` + `src/components/turmas/composicao-etapas-card.tsx`, conforme [contracts/ui-composicao-turma.md](./contracts/ui-composicao-turma.md) §§1, 2, 4 e 6.1: renderizar `ComposicaoEtapasCard` após Configurações quando `multietapa` e Etapa principal selecionada; derivar `etapasComponentesOpcoes` das candidatas ativas; implementar `handleToggleComponente` (ao adicionar, não auto-selecionar Subetapas/Disciplinas; ao remover, apagar mapas/erros da Etapa) e `handleToggleSubetapaEtapa`; construir `subetapasPorEtapa`, `errosPorEtapa` e props do card; ajustar `showFormasOrganizacao`/`formasDisponiveis` para multietapa (após o card de composição, somente com ≥ 1 componente, usando `formasOrganizacaoCompativeis` com os códigos das componentes) e preservar a regra de etapa única.
- [X] T015 [US2] Em `src/app/(app)/gestao-turmas/turmas/TurmaForm.tsx`, conforme [contracts/ui-composicao-turma.md](./contracts/ui-composicao-turma.md) §§4 e 6.3 e [data-model.md](./data-model.md) §4: integrar a validação de composição multietapa no `handleSave` (≥ 1 componente, ≥ 1 Subetapa por componente com Subetapas cadastradas, componente sem Subetapas permitida, Subetapas pertencentes à componente correta, pendências/órfãs), exibir mensagens inline no card de composição e toast com a primeira mensagem, incluir `multietapa_etapas` no payload e achatar `multietapa_subetapas_ids` apenas das componentes selecionadas; em erro de carregamento exibir mensagem no card e bloquear salvamento.
- [ ] T016 [US2] Validar a US2 conforme [quickstart.md](./quickstart.md) §§3.4 e 3.6: executar o cenário Infantil Unificada → Creche + Infantil 3, Pré-escola + Infantil 4/5, conferir ausência de mensagem de "Nenhuma subetapa..." no nível da Etapa principal, estado vazio sem componentes elegíveis, bloqueios por falta de componente/Subetapa, desmarcação limpando Subetapas e Formas de Organização após composição; testar também os mapas 56/72 (se ativos) e corrigir divergências em `src/app/(app)/gestao-turmas/turmas/TurmaForm.tsx`, `src/components/turmas/composicao-etapas-card.tsx`, `src/lib/turma-composicao.ts` ou `src/lib/actions/turmas.ts`.

**Checkpoint**: US2 funcional e testável isoladamente — composição multietapa por Etapas componentes + Subetapas aninhadas, com Formas de Organização na posição correta.

---

## Phase 5: User Story 3 - Multietapa do Ensino Fundamental e Disciplinas separadas por Etapa (Priority: P1)

**Goal**: Em Multietapa + "Ensino fundamental de 9 anos - multi", selecionar Etapas componentes (ex.: 1º/2º/3º Ano) e exibir o card Disciplinas em grupos distintos por Etapa componente, com disciplinas da matriz ativa de cada Etapa, seleção independente, "Selecionar Todas" por grupo e obrigatoriedade de ≥ 1 disciplina por Etapa componente; modal de profissional identifica a Etapa em nomes homônimos.

**Independent Test**: Com matrizes ativas de 1º/2º/3º Ano, ativar Multietapa + Fundamental – multi, selecionar 1º/2º/3º Ano, conferir 3 grupos de Disciplinas na ordem das Etapas e seleções independentes; tentar salvar sem disciplina no 2º Ano (bloqueado identificando a Etapa), salvar/reabrir e conferir grupos/seleções; desmarcar 2º Ano remove grupo e exigência; componente sem matriz bloqueia; modal de profissional mostra "Matemática — 1º Ano"/"Matemática — 2º Ano" quando homônimas. Cenários 3.5 e 3.10 do [quickstart.md](./quickstart.md).

### Implementation for User Story 3

- [X] T017 [US3] Em `src/app/(app)/gestao-turmas/turmas/TurmaForm.tsx` + `src/components/turmas/disciplinas-por-etapa-card.tsx`, conforme [contracts/ui-composicao-turma.md](./contracts/ui-composicao-turma.md) §§1, 5 e 6.1: em multietapa com `showDisciplinas = isCurricular && !isInfantil`, montar `grupos` do `DisciplinasPorEtapaCard` a partir de `componentesSelecionadas` + `estruturaPorEtapa[etapaId].disciplinas` na ordem das Etapas componentes (nome, disciplinas, selecionadas, `temMatrizAtiva`, erro), renderizar o card somente com ≥ 1 componente selecionada e nunca sem componentes; implementar `handleToggleDisciplinaEtapa` e `handleToggleTodasDisciplinasEtapa` (marcar/limpar somente o grupo da Etapa); manter o fluxo de etapa única atual.
- [X] T018 [US3] Em `src/app/(app)/gestao-turmas/turmas/TurmaForm.tsx`, conforme [contracts/ui-composicao-turma.md](./contracts/ui-composicao-turma.md) §6.3/§6.4 e [data-model.md](./data-model.md) §4: validar disciplinas por Etapa componente no cliente/servidor (≥ 1 disciplina por componente selecionada quando `showDisciplinas`; componente sem matriz ativa/disciplinas gera erro específico; disciplina de Etapa não selecionada/órfã bloqueia) e montar `disciplinas` achatando somente os grupos das Etapas componentes selecionadas quando `showDisciplinas` (ou `[]` quando não aplicável), refletindo a remoção de componente no payload; garantir que `validarComposicaoTurma`/servidor recusem payloads inválidos sem gravar.
- [X] T019 [US3] Em `src/app/(app)/gestao-turmas/turmas/TurmaForm.tsx`, conforme [contracts/ui-composicao-turma.md](./contracts/ui-composicao-turma.md) §7 e [spec.md](./spec.md) FR-033: atualizar o modal de profissional para montar a lista de disciplinas selecionadas a partir de `disciplinasPorEtapa` de todas as Etapas componentes selecionadas, exibindo o nome da Etapa componente no rótulo quando o mesmo nome aparecer em mais de uma Etapa (ex.: "Matemática — 1º Ano") e mantendo `profFormDisciplinas`/`disciplinas_ids` como `matriz_disciplina_id`; preservar "Selecionar Todas", edição e comportamento de etapa única/Educação Infantil.
- [ ] T020 [US3] Validar a US3 conforme [quickstart.md](./quickstart.md) §§3.5 e 3.10: executar o cenário Fundamental – multi com 1º/2º/3º Ano, conferir grupos/ordem, disciplinas homônimas independentes, "Selecionar Todas" por grupo, bloqueio sem disciplina no 2º Ano, persistência/reabertura via SQL de apoio §1.1 #6, remoção de componente, componente sem matriz, e modal de profissional com identificação de Etapa; corrigir divergências em `src/app/(app)/gestao-turmas/turmas/TurmaForm.tsx`, `src/components/turmas/disciplinas-por-etapa-card.tsx` ou `src/lib/actions/turmas.ts`.

**Checkpoint**: US3 funcional e testável isoladamente — Disciplinas separadas por Etapa componente, obrigatórias por Etapa, persistidas/restauradas e refletidas no modal de profissional.

---

## Phase 6: User Story 4 - Persistência, reabertura, cópia de turmas e dados legados (Priority: P2)

**Goal**: Garantir que toda a configuração persiste/restaura, que dados legados abrem agrupados pela Etapa dona com pendências explícitas sem descarte silencioso, que a Cópia de Turmas preserva composição/Subetapas/disciplinas por Etapa, e que validação autoritativa, permissões, auditoria e Censo permanecem íntegros.

**Independent Test**: Conforme cenários 3.7 (validação no servidor), 3.8 (resets), 3.9 (persistência/reabertura/auditoria), 3.11 (legado/pendências), 3.12 (cópia), 3.13 (Censo/integrações) e 3.14 (permissões/isolamento) do [quickstart.md](./quickstart.md).

### Implementation for User Story 4

- [X] T021 [US4] Em `src/app/(app)/gestao-turmas/turmas/TurmaForm.tsx`, conforme [contracts/ui-composicao-turma.md](./contracts/ui-composicao-turma.md) §§4, 5 e 6.3 e [data-model.md](./data-model.md) §5.3–§5.4: exibir de forma explícita as pendências de legado (`subetapasOrfas` e `disciplinasOrfas`) em `role="alert"` nos cards correspondentes (identificando a Etapa quando disponível e sem descarte silencioso), bloquear o salvamento enquanto houver pendência e garantir que a reabertura restaure todos os mapas (`componentesSelecionadas`, `subetapasPorEtapa`, `disciplinasPorEtapa`) e o fallback de componentes legadas; ajustar mensagens conforme [data-model.md](./data-model.md) §4.
- [ ] T022 [US4] Validar persistência/reabertura/auditoria e resets conforme [quickstart.md](./quickstart.md) §§3.8 e 3.9: salvar turma de etapa única com Subetapas e turma multietapa EI/EF com disciplinas por Etapa, reabrir e conferir todos os vínculos via SQL de apoio §1.1 #3–#6; conferir auditoria com snapshot/diff da turma; toggles de Multietapa, troca de Etapa/principal e desmarcação de componente devem deixar 0 seleções órfãs no payload/banco. Corrigir divergências em `src/app/(app)/gestao-turmas/turmas/TurmaForm.tsx`, `src/lib/actions/turmas.ts` ou `src/lib/turma-composicao.ts`.
- [ ] T023 [US4] Validar dados legados/pendências conforme [quickstart.md](./quickstart.md) §3.11: turma multietapa legada com Subetapas em lista única deve agrupar por Etapa dona; Subetapa órfã (componente removida) deve gerar pendência e bloquear salvamento; componentes via fallback de `etapas_ensino_ids` devem carregar; nova Subetapa cadastrada depois em turma existente deve exigir seleção; disciplina removida/inativada deve ser sinalizada sem perda silenciosa. Corrigir eventuais lacunas em `src/lib/actions/turmas.ts` (`getTurma`) ou `src/app/(app)/gestao-turmas/turmas/TurmaForm.tsx`.
- [ ] T024 [US4] Validar Cópia de Turmas conforme [quickstart.md](./quickstart.md) §3.12: copiar turma de etapa única com Subetapas, turma multietapa EI (componentes + Subetapas) e turma multietapa EF (componentes + disciplinas por Etapa, com/sem checkbox de disciplinas); conferir remapeamento por Etapa/ano destino, avisos/bloqueios existentes e ausência de alteração estrutural em `src/lib/actions/turmas-copia.ts`; corrigir somente se houver lacuna real de cópia.
- [ ] T025 [US4] Validar Censo/integrações e segurança conforme [quickstart.md](./quickstart.md) §§3.13 e 3.14: confirmar que a Etapa principal/agregada/código permanecem a referência do Censo em turma multietapa/etapa única com Subetapas, que `etapas_ensino_ids` mantém principal + componentes para matrículas/rematrículas/calendário e que salvar composição não altera dados operacionais; testar permissão de leitura/escrita, isolamento por escola em `getEstruturaEtapasTurma`/`createTurma`/`updateTurma` e auditoria; corrigir apenas lacunas reais em `src/lib/actions/turmas.ts`/`src/app/(app)/gestao-turmas/turmas/TurmaForm.tsx`.
- [ ] T026 [US4] Validar a validação autoritativa no servidor conforme [quickstart.md](./quickstart.md) §3.7: enviar payloads inválidos via chamada direta autenticada de `createTurma`/`updateTurma` em `src/lib/actions/turmas.ts` (multietapa sem componente, componente não elegível, Subetapa de outra Etapa, disciplina de Etapa não selecionada, componente sem disciplina) e/ou simular estado inválido via SQL de teste; confirmar mensagens canônicas, ausência de escrita/auditoria e 0 registros inválidos; corrigir divergências em `src/lib/turma-composicao.ts`/`src/lib/actions/turmas.ts`.

**Checkpoint**: US4 funcional e testável isoladamente — persistência/reabertura/legado/cópia/segurança/validação autoritativa confirmados.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Verificação estática, build, QA consolidado e atualização da documentação de progresso.

- [X] T027 [P] Executar `npx tsc --noEmit` e `npx eslint src/lib/turma-composicao.ts src/lib/actions/turmas.ts src/components/turmas/composicao-etapas-card.tsx src/components/turmas/subetapas-etapa-selector.tsx src/components/turmas/disciplinas-por-etapa-card.tsx "src/app/(app)/gestao-turmas/turmas/TurmaForm.tsx"`; corrigir erros/achados novos (baseline pré-existente de `any`/`set-state-in-effect` em arquivos antigos aceitável).
- [X] T028 [P] Executar `npx next build` na raiz e confirmar build verde com as mesmas rotas (nenhuma rota nova), registrando o resultado.
- [ ] T029 Executar o QA final consolidado de [quickstart.md](./quickstart.md) §§3.1–3.15 em ambiente com dados de teste (incluindo 3.15 em `320 px`–`1920 px`, dark mode, teclado/leitor de tela e atualização < 1 s sem requisição por clique em `src/app/(app)/gestao-turmas/turmas/TurmaForm.tsx` e `src/components/turmas/*`), registrar pendências de ambiente e corrigir problemas encontrados.
- [X] T030 Atualizar `AGENTS.md` (seção Progress) com o resumo da spec 068 (0 migrations/0 novas deps/0 rotas/permissões; arquivos novos/alterados; resultado das verificações; pendências de QA) e marcar as tasks concluídas em `specs/068-turma-multietapa-subetapas/tasks.md`; revisar o diff final confirmando que não houve alteração de schema, Censo, cópia estrutural, rotas, permissões ou dependências fora do plano.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sem tarefas; nada a inicializar.
- **Foundational (Phase 2)**: T001 é pré-requisito de T002–T007; T002–T005 podem rodar em paralelo após T001; T006 depende de T001/T005; T007 depende de T001; T008 depende de T001–T007. **BLOQUEIA** todas as histórias.
- **US1 (Phase 3, T009–T012)**: depende da Fundação (T001–T008).
- **US2 (Phase 4, T013–T016)**: depende da Fundação + US1 (T009–T011) — compartilha `src/app/(app)/gestao-turmas/turmas/TurmaForm.tsx` e usa o estado/ordem criados na US1.
- **US3 (Phase 5, T017–T020)**: depende da Fundação + US1 + US2 (T014) — usa `componentesSelecionadas`, `estruturaPorEtapa` e a posição do card de composição.
- **US4 (Phase 6, T021–T026)**: depende de US1–US3 implementadas (T009–T019) e da Fundação; T021 (pendências) pode iniciar após T019; T022–T026 validam o conjunto.
- **Polish (Phase 7, T027–T030)**: T027/T028 podem rodar após T026 (em paralelo entre si se o ambiente permitir); T029 depende de T027/T028; T030 depende de T029.

### User Story Dependencies

- **US1 (P1)**: MVP; após Fundação, não depende de outras histórias.
- **US2 (P1)**: após Fundação + US1; adiciona o card de composição multietapa e Formas após composição.
- **US3 (P1)**: após Fundação + US1/US2; adiciona Disciplinas por Etapa e modal de profissional; pode ser validada independentemente do restante da US4.
- **US4 (P2)**: valida/consolida persistência, legado, cópia, Censo, segurança e validação autoritativa sobre o que US1–US3 entregaram.

### Within Each User Story

- Estado/orquestração antes dos handlers; handlers antes da validação/payload; validação antes do QA manual.
- Na Fundação: neutro (T001) → componentes/actions (T002–T006) → smoke (T007) → `tsc`/eslint (T008).
- Em US1: T009 → T010 → T011 → T012.
- Em US2: T013 → T014 → T015 → T016.
- Em US3: T017 → T018 → T019 → T020.
- Em US4: T021 → T022/T023/T024/T025/T026 (podem ser executadas em ordens diferentes após T021, mas compartilham `TurmaForm.tsx` para correções; sequencial é mais seguro).

### Parallel Opportunities

- **Fundação**: após T001, T002, T003, T004 e T005 são `[P]` (arquivos diferentes: 3 componentes + `turmas.ts` leituras); T006 é sequencial em `turmas.ts` após T005; T007 pode rodar em paralelo com T002–T006 (script Node independente, depende só de T001) — se marcado `[P]` ou executado após T001.
- **US1–US3**: não há paralelismo de escrita entre elas porque compartilham `src/app/(app)/gestao-turmas/turmas/TurmaForm.tsx`; os componentes individuais (`composicao-etapas-card.tsx`, `disciplinas-por-etapa-card.tsx`, `subetapas-etapa-selector.tsx`) já foram criados na Fundação e podem receber ajustes em paralelo apenas quando as tasks tocarem arquivos diferentes e não houver conflito de contrato.
- **Polimento**: T027 e T028 são comandos independentes (podem ser executados em paralelo se o ambiente suportar; caso contrário, sequencial).

---

## Parallel Example: Foundational

```text
# Após T001 (src/lib/turma-composicao.ts):
Task T002: Criar src/components/turmas/subetapas-etapa-selector.tsx
Task T003: Criar src/components/turmas/composicao-etapas-card.tsx
Task T004: Criar src/components/turmas/disciplinas-por-etapa-card.tsx
Task T005: Implementar getEstruturaEtapasTurma/getTurma em src/lib/actions/turmas.ts
Task T007: Smoke Node dos helpers puros de src/lib/turma-composicao.ts
# Depois de T005:
Task T006: Validação/persistência de composição em src/lib/actions/turmas.ts
```

## Parallel Example: User Story 1 validation

```text
# Após T009–T011 em TurmaForm.tsx:
Task T012: Executar quickstart 3.1, 3.2 e 3.3 (ordem, Subetapas de etapa única, troca de Etapa)
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 2 (T001–T008): módulo neutro, componentes, `getEstruturaEtapasTurma`, validação/persistência, smoke e `tsc`/eslint.
2. Complete Phase 3 (T009–T012): `TurmaForm` com estado normalizado, ordem dos cards, Configurações com Multietapa primeiro, Subetapas de etapa única, validação/payload e QA 3.1–3.3.
3. **STOP and VALIDATE**: criar/editar turma de etapa única com Subetapas em Creche, salvar/reabrir e conferir ordem dos cards.
4. Deploy/demo se pronto (US2–US4 em entregas seguintes).

### Incremental Delivery

1. Fundação (T001–T008) → helpers, componentes e backend prontos.
2. US1 (T009–T012) → MVP de ordem/Configurações e Subetapas em etapa única.
3. US2 (T013–T016) → composição multietapa EI (Etapas componentes + Subetapas) e Formas após composição.
4. US3 (T017–T020) → composição multietapa EF com Disciplinas por Etapa e modal de profissional.
5. US4 (T021–T026) → pendências/legado, persistência, cópia, Censo/segurança e validação autoritativa.
6. Polish (T027–T030) → `tsc`/eslint/build, QA final e atualização do `AGENTS.md`.

### Parallel Team Strategy

1. Time conclui a Fundação em conjunto (T001 primeiro; T002–T005 em paralelo; T006/T007/T008 na sequência).
2. Após a Fundação:
   - Desenvolvedor A: US1 → US2 → US3 (UI/orquestração em `TurmaForm.tsx`, compartilhando o mesmo arquivo de forma sequencial).
   - Desenvolvedor B: revisão/validação de `src/lib/actions/turmas.ts`, `src/lib/turma-composicao.ts` e cenários de servidor (T026) e QA de legado/cópia/Censo (T022–T025) após cada incremento de UI.
3. Polish e QA final (T027–T030) após todas as histórias.

---

## Notes

- [P] tasks = arquivos diferentes, sem dependência entre si além das dependências explícitas.
- [Story] label mapeia a task à história de usuário (US1–US4); Setup/Fundacional/Polish não têm label.
- **Sem migration**: a persistência reutiliza `turmas_multietapa`, `turmas.multietapa_subetapas_ids` (lista única de Subetapas da turma), `turmas_disciplinas` e `turmas.etapas_ensino_ids`; não criar tabelas/colunas/RPCs/triggers.
- `src/lib/turma-composicao.ts` deve permanecer neutro, sem `'use server'`, sem Supabase e sem imports com alias, para permitir smoke Node e uso em client component.
- `src/lib/actions/turmas.ts` usa `'use server'`: exportar apenas funções assíncronas; tipos exportados são permitidos; helpers síncronos ficam no módulo neutro.
- `src/lib/actions/turmas-copia.ts` não deve ser alterado estruturalmente; se uma lacuna real for encontrada no QA 3.12, corrigir apenas o necessário e registrar.
- Não alterar `src/lib/actions/censo.ts`, `src/lib/actions/censo-regras.ts`, `src/lib/actions/etapas-ensino.ts` nem outros módulos fora do escopo; a Etapa principal permanece a referência do Censo.
- QA manual (T012, T016, T020, T022–T026, T029) depende de dados de teste descritos no [quickstart.md](./quickstart.md) §1 (Etapas Creche/Pré-escola/Infantil Unificada/1º–3º Ano/Fundamental – multi ativas, Subetapas e matrizes ativas); registrar como pendência de ambiente se não for possível executar localmente.
- Evitar: migrations, novas dependências npm, novas rotas/permissões, auto-seleção de Subetapas/componentes/disciplinas, descarte silencioso de dados legados ou alteração da Etapa principal do Censo.

---

## Status de execução (2026-12-30)

**Concluídas no código/verificação estática**: T001–T011, T013–T015, T017–T019, T021, T027, T028 e T030.

- `npx tsc --noEmit`: limpo.
- `npx next build`: verde (61 páginas, mesmas rotas).
- Smoke Node de `src/lib/turma-composicao.ts`: OK (mapas, validação, agrupamento/órfãs, formas).
- `npx eslint`: novos arquivos sem achados; `TurmaForm.tsx`/`turmas.ts` mantêm apenas baseline pré-existente de `any`/`set-state-in-effect`/`exhaustive-deps`.

**Pendentes de ambiente (QA manual com banco/dados reais)**: T012, T016, T020, T022–T026 e T029, conforme cenários 3.1–3.15 de [quickstart.md](./quickstart.md). Nenhum código pendente conhecido.
