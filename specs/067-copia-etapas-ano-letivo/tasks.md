# Tasks: Cópia Automática de Etapas e Subetapas ao Criar Novo Ano Letivo

**Input**: Design documents from `/specs/067-copia-etapas-ano-letivo/`

**Prerequisites**: [plan.md](./plan.md) (required), [spec.md](./spec.md) (required), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: A spec não solicita TDD e o projeto não possui suíte automatizada. Não há tasks de teste automatizado; a verificação é feita por `npx tsc --noEmit`, `npx eslint`, `npx next build`, smoke dos helpers puros e pelos cenários do [quickstart.md](./quickstart.md).

**Organization**: Tasks agrupadas por história de usuário (US1–US4), com fases de setup, fundação e polimento. Cada história entrega um incremento testável.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: pode rodar em paralelo (arquivos diferentes, sem dependência de task incompleta)
- **[Story]**: US1, US2, US3 ou US4
- Todos os caminhos são relativos à raiz do repositório

## Path Conventions

Projeto único Next.js: `src/` na raiz; migrations em `supabase-migrations/`; documentos da feature em `specs/067-copia-etapas-ano-letivo/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Não há infraestrutura nova a inicializar.

**Nenhuma tarefa de setup**: a feature não cria rota, módulo de aba, recurso de permissão nem dependência npm. A única infraestrutura nova (migration com a RPC estendida) e o módulo neutro fazem parte da fundação bloqueante.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Criar o módulo neutro (`src/lib/etapas-copia.ts`) e a migration com a cópia transacional na RPC `academico_ano_letivo_criar`.

**⚠️ CRITICAL**: Nenhuma história pode começar antes desta fase.

- [X] T001 [P] Criar `src/lib/etapas-copia.ts` (módulo neutro, sem `'use server'` e sem imports de Supabase) conforme [contracts/actions-copia-etapas.md](./contracts/actions-copia-etapas.md) §1 e [data-model.md](./data-model.md) §5–§6: exportar tipos `SubetapaCopiada`, `EtapaCopiada`, `ResumoCopiaEtapas`; constante `MENSAGEM_ERRO_CRIACAO_ANO_COM_COPIA` (`Não foi possível criar o ano letivo e copiar as etapas de ensino. Nenhuma alteração foi salva. Tente novamente.`); funções `copiaEtapasVazia()`, `normalizarCopiaEtapasRpc(raw: unknown)` (aceita JSONB snake_case `origem_id`, `origem_descricao`, `etapas[{ id, etapa_codigo, etapa_nome, etapa_tipo, ativa, subetapas[{ id, nome }] }]`, tolerante a null/undefined/entradas inválidas → resumo vazio, nunca lança), `contarEtapasCopiadas`, `contarSubetapasCopiadas` e `mensagemCriacaoAnoComCopiaEtapas(descricaoAno, copia)` com singular/plural e fallback de origem `'ano anterior'` exatamente como no contrato §1.
- [X] T002 [P] Criar `supabase-migrations/patch_copia_etapas_ano_letivo.sql` (aplicar via SQL Editor) conforme [contracts/actions-copia-etapas.md](./contracts/actions-copia-etapas.md) §2 e [data-model.md](./data-model.md) §2–§4: `CREATE OR REPLACE FUNCTION public.academico_ano_letivo_criar(p_school_id UUID, p_descricao TEXT, p_data_inicio DATE, p_data_termino DATE, p_status TEXT) RETURNS JSONB` mantendo integralmente as validações/bloqueios da spec 066 (status → `status_invalido`; campos/datas → `dados_invalidos`; `pg_advisory_xact_lock(hashtext('academico_ano_letivo:' || p_school_id::text))`; bloqueio de segundo ativo/planejamento com mesmos payloads; insert do ano). Após o insert, selecionar a origem com `WHERE al.school_id = p_school_id AND al.id <> v_ano.id AND EXISTS (SELECT 1 FROM public.academico_etapas_ensino e WHERE e.school_id = p_school_id AND e.ano_letivo_id = al.id) ORDER BY (al.status = 'ativo') DESC, al.data_inicio DESC NULLS LAST, al.created_at DESC, al.id DESC LIMIT 1`; se houver origem, iterar etapas de origem (`ORDER BY etapa_codigo, id`) e fazer `INSERT INTO academico_etapas_ensino (school_id, ano_letivo_id, etapa_codigo, etapa_nome, etapa_tipo, ativa) VALUES (...) ON CONFLICT (school_id, ano_letivo_id, etapa_codigo) DO NOTHING RETURNING id`; somente quando inserida, copiar subetapas de origem (`INSERT INTO academico_subetapas (etapa_ensino_id, nome) SELECT v_nova_etapa_id, s.nome FROM academico_subetapas s WHERE s.etapa_ensino_id = v_etapa.id RETURNING id, nome`) e montar `copia_etapas.etapas[]` com `id`, `etapa_codigo`, `etapa_nome`, `etapa_tipo`, `ativa`, `subetapas[{ id, nome }]` (ordenadas por nome); retornar `{ ok: true, ano, copia_etapas: { origem_id, origem_descricao, etapas: [...] } }` (sem origem: `origem_id: null`, `origem_descricao: null`, `etapas: []`); nunca fazer `UPDATE`/`DELETE` na origem; reassertar `REVOKE ALL ... FROM PUBLIC`, `GRANT EXECUTE ... TO service_role` e `COMMENT` da função. Sem alteração de tabelas/colunas/índices/triggers.
- [X] T003 Executar smoke em Node/`npx tsx` dos helpers puros de `src/lib/etapas-copia.ts` conforme [quickstart.md](./quickstart.md) §2.1 (resumo vazio; normalização de `null`/`undefined`/`'x'`; payload válido com 1 etapa/1 subetapa; contagens; mensagens para 0 etapas, 1 etapa sem subetapa, etapas+subetapas com singular/plural e origem nula; `MENSAGEM_ERRO_CRIACAO_ANO_COM_COPIA`) e corrigir divergências antes de seguir. (Depende de T001.)
- [ ] T004 [P] Aplicar `supabase-migrations/patch_copia_etapas_ano_letivo.sql` via SQL Editor do Supabase no ambiente de teste e conferir com o SQL de apoio do [quickstart.md](./quickstart.md) §1.1 #1 que `academico_ano_letivo_criar` existe com os argumentos corretos e contém `copia_etapas`; registrar como pré-requisito de ambiente. (Depende de T002.)

**Checkpoint**: Fundação pronta — módulo neutro validado por smoke e RPC com cópia transacional instalada no ambiente de teste; histórias podem começar.

---

## Phase 3: User Story 1 - Novo ano letivo já nasce com as etapas e subetapas copiadas (Priority: P1) 🎯 MVP

**Goal**: Ao criar um novo ano letivo (planejamento ou ativo), o novo ano recebe automaticamente cópias independentes de todas as etapas e subetapas do ano de referência, preservando código, nome, tipo, situação ativa/inativa e subetapas; a tela de Etapas já exibe os itens copiados sem ação adicional e o usuário recebe um toast com as quantidades.

**Independent Test**: Em escola com ano ativo contendo etapas ativas/inativas e subetapas, criar um ano em planejamento pela tela de Calendários; conferir o toast com as quantidades, abrir Etapas no novo ano e validar que todas as etapas/subetapas aparecem com os mesmos dados e situação; repetir criando um ano diretamente como ativo em escola sem ano ativo. Cenários 3.1, 3.2 e 3.6 do [quickstart.md](./quickstart.md).

### Implementation for User Story 1

- [X] T005 [US1] Em `src/lib/actions/calendarios.ts`, conforme [contracts/actions-copia-etapas.md](./contracts/actions-copia-etapas.md) §3 e [data-model.md](./data-model.md) §4: importar de `@/lib/etapas-copia` `normalizarCopiaEtapasRpc`, `type ResumoCopiaEtapas` e (para US4) `MENSAGEM_ERRO_CRIACAO_ANO_COM_COPIA`; estender `ResultadoRpcAnoLetivo` com `copia_etapas?: unknown`; exportar o tipo `ResultadoCriacaoAnoLetivo = { ano: AnoLetivo; copiaEtapas: ResumoCopiaEtapas }`; alterar `createAnoLetivo` para retornar `Promise<ResultadoCriacaoAnoLetivo>`: manter `exigirSessaoInterna`, validações locais, `validarEscolaDaPessoa`, chamada `supabase.rpc('academico_ano_letivo_criar', ...)` e tratamento de `ok:false` com `mensagemResultadoAnoLetivo`; em sucesso, normalizar `resultado.copia_etapas` com `normalizarCopiaEtapasRpc`, manter o `registrarAuditoria` existente do ano letivo (`Estrutura Acadêmica — Anos Letivos`, `academico_anos_letivos`) e retornar `{ ano: novo, copiaEtapas }`. (Depende de T001, T004.)
- [X] T006 [US1] Em `src/app/(app)/gestao-academica/estrutura-academica/TabCalendarios.tsx`, conforme [contracts/ui-copia-etapas.md](./contracts/ui-copia-etapas.md) §1: importar `mensagemCriacaoAnoComCopiaEtapas` de `@/lib/etapas-copia`; em `handleCreateAno`, desestruturar `const { ano: novo, copiaEtapas } = await createAnoLetivo(...)`; manter atualização da lista/seleção com `novo`, fechamento do modal e limpeza do formulário; substituir o toast fixo `'Ano letivo criado!'` por `toast.success(mensagemCriacaoAnoComCopiaEtapas(novo.descricao, copiaEtapas))`; manter o tratamento de erro atual (`toast.error(error?.message || 'Erro ao criar ano letivo.')`). Não adicionar campos, seleção de etapas ou passos ao modal. (Depende de T005.)
- [ ] T007 [US1] Validar a US1 conforme [quickstart.md](./quickstart.md) §3.1, §3.2 e §3.6 usando o SQL de apoio §1.1 #3/#4: criar ano em planejamento com ano ativo e conferir no toast as quantidades corretas e, na tela de Etapas do novo ano, todas as etapas/subetapas com mesmos nomes, códigos INEP e situação (Ativa/Inativa); criar ano como ativo em escola sem ano ativo e conferir a cópia do ano anterior; confirmar que o ano de origem manteve IDs e `updated_at` inalterados. Corrigir qualquer divergência em `src/lib/actions/calendarios.ts`, `src/lib/etapas-copia.ts` ou `supabase-migrations/patch_copia_etapas_ano_letivo.sql` antes de seguir. (Depende de T006, T004.)

**Checkpoint**: US1 funcional e testável isoladamente — cópia automática fiel ao criar ano em planejamento e ativo, com feedback de quantidades.

---

## Phase 4: User Story 2 - Configuração copiada é independente e a remoção é feita nas configurações (Priority: P1)

**Goal**: Alterações feitas no novo ano (desativar etapa, editar/excluir subetapa) afetam somente o novo ano; o ano de origem permanece intacto; uma cópia futura feita a partir do novo ano reflete a configuração atual (itens removidos não reaparecem); a remoção usa os controles existentes da tela de Etapas.

**Independent Test**: Com o novo ano contendo cópias, desativar uma etapa e excluir uma subetapa no novo ano; confirmar que o ano de origem continua com etapa ativa e subetapa intacta. Tornar o novo ano a referência e criar outro ano; confirmar que a etapa removida não é copiada como ativa e a subetapa excluída não reaparece. Cenários 3.3 e 3.4 do [quickstart.md](./quickstart.md).

### Implementation for User Story 2

- [ ] T008 [US2] Revisar e validar a independência entre anos na tela/actions existentes de Etapas (`src/lib/actions/etapas-ensino.ts` e `src/app/(app)/gestao-academica/estrutura-academica/TabEtapas.tsx`) conforme [contracts/ui-copia-etapas.md](./contracts/ui-copia-etapas.md) §2 e [quickstart.md](./quickstart.md) §3.3–§3.4: confirmar que `getTodasEtapasEnsino(schoolId, anoLetivoId)` filtra por ano, que `upsertEtapaEnsino` atualiza apenas o registro do `(school_id, ano_letivo_id, etapa_codigo)` do novo ano, que `atualizarSubetapa`/`removerSubetapa` operam por IDs próprios do novo ano e que nenhuma action de Etapas altera registros do ano de origem; executar os cenários 3.3 (desativar etapa, excluir/editar subetapa no novo ano e conferir origem inalterada via SQL §1.1 #3/#4) e 3.4 (cópia futura reflete a configuração atual, sem ressuscitar removidos). Nenhuma mudança de código é esperada; se houver divergência, corrigir em `src/lib/actions/etapas-ensino.ts` sem alterar contratos existentes. (Depende de T007.)

**Checkpoint**: US2 funcional e testável isoladamente — independência entre anos e remoção pelos controles existentes; nenhuma etapa adicional no formulário de criação.

---

## Phase 5: User Story 3 - Origem da cópia é previsível em qualquer situação da escola (Priority: P2)

**Goal**: A origem é o ano ativo com etapas; na ausência dele (ou se o ativo não tiver etapas), o ano da mesma escola com etapas de `data_inicio` mais recente; sem nenhum ano com etapas, o novo ano inicia vazio sem erro; nunca copiar de outra escola.

**Independent Test**: Validar via SQL/UI os cenários: ano ativo com etapas vence; sem ano ativo (ou ativo vazio) usa o ano com etapas mais recente; escola sem etapas cria ano vazio com toast informando que nada foi copiado; superadmin em duas escolas copia apenas da escola selecionada. Cenários 3.5 e 3.7 do [quickstart.md](./quickstart.md).

### Implementation for User Story 3

- [ ] T009 [US3] Validar a regra de origem implementada em `supabase-migrations/patch_copia_etapas_ano_letivo.sql` (função `academico_ano_letivo_criar`) conforme [data-model.md](./data-model.md) §2 e [quickstart.md](./quickstart.md) §3.5 e §3.7: (a) escola sem ano ativo com dois anos anteriores contendo etapas → novo ano copia do ano com `data_inicio` mais recente; (b) escola com ano ativo sem etapas e ano anterior com etapas → copia do ano anterior (não sai vazio); (c) escola sem nenhuma etapa em nenhum ano → ano criado vazio, toast `Ano letivo criado! Nenhuma etapa de ensino foi copiada (não há etapas configuradas em anos anteriores).`, nenhum erro; (d) duas escolas com etapas e superadmin → cópia somente da escola selecionada, sem criar/alterar registros de outra escola (SQL §1.1 #3 com ambos `school_id`). Se houver divergência na ordenação/filtro, corrigir a função na migration `supabase-migrations/patch_copia_etapas_ano_letivo.sql` e reaplicar via SQL Editor. (Depende de T004.)

**Checkpoint**: US3 funcional e testável isoladamente — origem determinística e isolada por escola em todos os estados (ativo, sem ativo, ativo vazio, sem etapas).

---

## Phase 6: User Story 4 - Criação, cópia e feedback formam uma única operação confiável (Priority: P2)

**Goal**: A criação com cópia é atômica (falha reverte tudo e informa próxima ação), não duplica etapas/subetapas, registra auditoria completa da cópia e mantém permissões/fluxos existentes; o usuário recebe retorno claro com quantidades.

**Independent Test**: Simular falha na cópia (trigger de teste) e confirmar que nenhum ano/etapa/subetapa/auditoria fica criado e a mensagem orienta tentar novamente; remover o trigger e criar com sucesso; conferir auditoria da cópia em `/auditoria` e a ausência de cópia em ativar/encerrar/reativar/editar; validar regressão de calendários/eventos/regras de ano/permissões. Cenários 3.8–3.12 do [quickstart.md](./quickstart.md).

### Implementation for User Story 4

- [X] T010 [US4] Em `src/lib/actions/calendarios.ts`, conforme [contracts/actions-copia-etapas.md](./contracts/actions-copia-etapas.md) §4 e [data-model.md](./data-model.md) §7: após sucesso da RPC e da auditoria do ano letivo, quando `copiaEtapas.etapas.length > 0`, registrar um único registro consolidado via `registrarAuditoria` com `modulo: 'Estrutura Acadêmica — Etapas'`, `entidade: 'academico_etapas_ensino'`, `entidade_id: novo.id`, `registro_nome: \`Etapas copiadas — ${novo.descricao}\``, `acao: 'criar'`, `school_id: novo.school_id`, `pessoa_id: pessoaId || null`, `dados_anteriores: null`, `dados_novos: { ano_letivo_id: novo.id, ano_letivo: novo.descricao, origem_ano_letivo_id: copiaEtapas.origemId, origem_ano_letivo: copiaEtapas.origemDescricao, etapas: copiaEtapas.etapas }`; não registrar quando não houver etapas copiadas; manter o registro existente do ano letivo. (Depende de T005.)
- [X] T011 [US4] Em `src/lib/actions/calendarios.ts`, conforme [contracts/actions-copia-etapas.md](./contracts/actions-copia-etapas.md) §3 e [research.md](./research.md) R-07: no `createAnoLetivo`, quando a chamada `supabase.rpc('academico_ano_letivo_criar', ...)` retornar `error` (exceção da RPC, incluindo falha na cópia/transação revertida), lançar `new Error(MENSAGEM_ERRO_CRIACAO_ANO_COM_COPIA)` importada de `@/lib/etapas-copia` em vez de expor `error.message`; manter inalterado o caminho de bloqueios de negócio `ok:false` com `mensagemResultadoAnoLetivo` (sem auditoria nem retorno de sucesso). (Depende de T005.)
- [ ] T012 [US4] Validar atomicidade e prevenção de duplicidade conforme [quickstart.md](./quickstart.md) §3.8 e §3.9: aplicar o trigger de falha simulada do SQL §1.1 #6 em ambiente de teste (origem com subetapas), tentar criar ano pela tela e confirmar toast de erro com a mensagem atômica, modal aberto, ausência de novo ano/etapas/subetapas/auditoria (SQL §1.1 #2/#3/#5); remover trigger/função e repetir a criação com sucesso; testar retentativa de ano em planejamento (bloqueada por `ano_planejamento_existente`, sem duplicar etapas/subetapas) e conferir SQL de duplicidade (`group by ano_letivo_id, etapa_codigo having count(*) > 1` vazio). Corrigir eventuais divergências em `src/lib/actions/calendarios.ts`/`supabase-migrations/patch_copia_etapas_ano_letivo.sql`. (Depende de T010, T011, T004.)
- [ ] T013 [US4] Validar feedback, auditoria, permissões e operações que não copiam conforme [quickstart.md](./quickstart.md) §3.10, §3.11 e §3.12.4–§3.12.5: conferir toast correto (com etapas/subetapas, só etapas e sem etapas) em 320 px/desktop e dark mode; conferir na tela `/auditoria` (e SQL §1.1 #5) o registro consolidado `Etapas copiadas — <ano>` com usuário/escola/data/`dados_novos`; confirmar que ativar, encerrar, reativar e editar ano não criam etapas/subetapas; confirmar que usuário sem permissão/sessão/escola fora de escopo continua recusado e que nenhum recurso de permissão novo foi criado. Corrigir divergências em `src/lib/actions/calendarios.ts`, `src/app/(app)/gestao-academica/estrutura-academica/TabCalendarios.tsx` ou `src/lib/etapas-copia.ts`. (Depende de T012.)
- [ ] T014 [US4] Validar preservação/regressão conforme [quickstart.md](./quickstart.md) §3.12.1–§3.12.3 e §3.12.6: criar/editar/excluir calendário e evento em ano novo (com etapas copiadas) e antigo; conferir regras da spec 066 (criação em planejamento com ativo, bloqueio de ativação com outro ativo, encerramento com turmas abertas/fechadas, data de término informativa); confirmar regra existente de exclusão de ano (ano com etapas copiadas exibe dependência "Etapas de ensino" e bloqueio; ano sem dependências continua excluível); confirmar Superadmin trocando de escola sem reaproveitar estado. Nenhuma alteração de código é esperada fora do escopo da feature; corrigir regressões se encontradas. (Depende de T013.)

**Checkpoint**: US4 funcional e testável isoladamente — operação única atômica, auditoria completa, sem duplicidade e sem regressão dos fluxos existentes.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Verificação estática, build, QA consolidado e documentação da implementação.

- [X] T015 [P] Executar `npx tsc --noEmit` e `npx eslint src/lib/etapas-copia.ts src/lib/actions/calendarios.ts "src/app/(app)/gestao-academica/estrutura-academica/TabCalendarios.tsx"`; corrigir erros novos e confirmar que não há achados novos além do baseline pré-existente do projeto (`any`/`set-state-in-effect`).
- [X] T016 [P] Executar `npx next build` na raiz do repositório e confirmar build verde com as mesmas rotas (nenhuma rota nova); registrar o resultado.
- [ ] T017 Executar o QA manual consolidado dos cenários 3.1–3.12 de [quickstart.md](./quickstart.md) em ambiente com a migration aplicada (T004), confirmando 0 alterações de dados em visualizações/bloqueios e registrando pendências de ambiente (ex.: migration/QA não executados localmente).
- [X] T018 Atualizar `AGENTS.md` (seção Progress) com o resumo da spec 067 (1 migration `patch_copia_etapas_ano_letivo.sql` — aplicar via SQL Editor; 0 novas deps npm; arquivos novos/alterados; resultado das verificações; pendências de QA/ambiente) e marcar as tasks concluídas em `specs/067-copia-etapas-ano-letivo/tasks.md`; revisar o diff final confirmando que não há novas rotas/permissões/dependências, alterações de schema, alterações no Censo ou em calendários/eventos, e que a migration é idempotente e está alinhada aos contratos.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sem tarefas; nada a inicializar.
- **Foundational (Phase 2)**: T001 e T002 podem rodar em paralelo; T003 depende de T001; T004 depende de T002. **BLOQUEIA** todas as histórias.
- **User Stories (Phase 3+)**:
  - **US1 (T005–T007)**: T005 depende de T001/T004; T006 depende de T005; T007 depende de T006/T004.
  - **US2 (T008)**: depende de T007 (e T004 para QA no ambiente).
  - **US3 (T009)**: depende de T004 (migration aplicada).
  - **US4 (T010–T014)**: T010 e T011 dependem de T005; T012 depende de T010/T011/T004; T013 depende de T012; T014 depende de T013.
- **Polish (Phase 7)**: T015/T016 podem rodar em paralelo após T014; T017 depende de T015/T016/T014; T018 depende de T017.

### User Story Dependencies

- **US1 (P1)**: pode começar após a Fundação (T001–T004) — é o MVP e não depende de outras histórias.
- **US2 (P1)**: depende da US1 implementada (para haver cópias no novo ano) e valida a independência já garantida pelo modelo/actions existentes.
- **US3 (P2)**: depende apenas da migration aplicada (T004) — valida a regra de origem.
- **US4 (P2)**: depende da US1 (retorno/parse de `copia_etapas`) e da migration aplicada; adiciona auditoria/erro atômico e valida integridade/regressão.

### Within Each User Story

- Código/contrato antes da validação.
- Helper neutro (T001) e migration (T002) antes da Server Action (T005).
- Action (T005) antes do chamador de UI (T006) e antes de auditoria/erro (T010/T011).
- Validação da história antes de avançar para a próxima prioridade.

### Parallel Opportunities

- T001 e T002 são `[P]` (arquivos diferentes).
- T003 e T004 são independentes entre si (podem rodar após T001/T002, inclusive em paralelo).
- T010 e T011 são sequenciais por alterarem o mesmo arquivo (`calendarios.ts`).
- T015 e T016 são `[P]` (comandos independentes).
- QA de US3 (T009) pode ocorrer em paralelo à implementação de US4 após T004.

---

## Parallel Example: Foundational

```text
Task: "Criar src/lib/etapas-copia.ts (módulo neutro)"
Task: "Criar supabase-migrations/patch_copia_etapas_ano_letivo.sql (RPC estendida)"
```

## Parallel Example: US1

```text
# Após T005 (action) e T001 (helpers), a UI consome o novo retorno:
Task: "Atualizar TabCalendarios.tsx (handleCreateAno + toast com mensagem)"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 2 (T001–T004): módulo neutro, migration, smoke e aplicação da migration.
2. Complete Phase 3 (T005–T007): retorno da action, toast na UI e validação dos cenários 3.1/3.2/3.6.
3. **STOP and VALIDATE**: criar ano em planejamento/ativo, conferir etapas/subetapas copiadas e toast.
4. Deploy/demo se pronto (mantendo US2–US4 para entregas seguintes).

### Incremental Delivery

1. Fundação → RPC com cópia e helpers prontos.
2. US1 → cópia automática + feedback básico (MVP).
3. US2 → validação de independência/remoção nas configurações e cópia futura.
4. US3 → validação das regras de origem/fallback/isolamento.
5. US4 → auditoria consolidada, erro atômico, QA de falha/duplicidade/regressão.
6. Polish → tsc/eslint/build, QA consolidado e atualização do `AGENTS.md`.

---

## Notes

- [P] tasks = arquivos diferentes, sem dependência entre si.
- [Story] label mapeia a task à história de usuário (US1–US4) para rastreabilidade.
- A migration é idempotente (`CREATE OR REPLACE FUNCTION`) e não altera schema (sem tabelas/colunas/índices/triggers novos).
- O único chamador de `createAnoLetivo` é `TabCalendarios.tsx`; a mudança de retorno deve ser feita junto com T006 na mesma entrega.
- `src/lib/etapas-copia.ts` deve permanecer sem `'use server'`/Supabase e sem imports de servidor (é importado por client component e testado em Node).
- O módulo `src/lib/actions/calendarios.ts` usa `'use server'`: exportar apenas funções assíncronas; tipos exportados são apagados na compilação (seguro), mas helpers/constantes ficam em `src/lib/etapas-copia.ts`.
- Não alterar `src/lib/actions/etapas-ensino.ts`/`TabEtapas.tsx` salvo se T008 encontrar divergência real de isolamento.
- Tasks de QA (T007, T008, T009, T012–T014, T017) dependem do ambiente de teste com `patch_copia_etapas_ano_letivo.sql` aplicado (T004); registrar como pendência de ambiente se não for possível executar localmente.
- Evitar: duplicar a lógica de cópia em TS (deve ficar na RPC transacional), criar rotas/permissões/dependências novas, alterar a regra de exclusão de ano letivo, ou adicionar passo de seleção de etapas no modal de criação.

---

## Status de execução (2026-12-30)

**Concluídas no código**: T001, T002, T003 (smoke Node OK), T005, T006, T010, T011, T015 (`npx tsc --noEmit` limpo; eslint sem achados novos — apenas baseline pré-existente de `any`/`set-state-in-effect` em `TabCalendarios.tsx`), T016 (`npx next build` verde, 61 páginas, mesmas rotas), T018.

**Pendentes de ambiente** (exigem migration aplicada via SQL Editor no Supabase e QA manual com dados reais): T004 (aplicar `supabase-migrations/patch_copia_etapas_ano_letivo.sql`), T007, T008, T009, T012, T013, T014, T017. Nenhum código pendente conhecido.
