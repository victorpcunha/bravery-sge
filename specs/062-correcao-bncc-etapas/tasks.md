# Tasks: CorreÃ§Ã£o Integral da BNCC e das Etapas de Ensino

**Input**: Design documents from `/specs/062-correcao-bncc-etapas/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/, quickstart.md

**Tests**: NÃ£o hÃ¡ suÃ­te automatizada de aplicaÃ§Ã£o neste projeto; a validaÃ§Ã£o obrigatÃ³ria Ã© feita pelo script de paridade e pelo roteiro do `quickstart.md`.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

- Single project web app at repository root: `src/`, `scripts/`, `supabase-migrations/`, `documentacao_interna/`
- Feature docs: `specs/062-correcao-bncc-etapas/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Fixar a fonte canÃ´nica versionada que serÃ¡ usada por todas as histÃ³rias de dados.

- [X] T001 Criar o snapshot versionado em `scripts/bncc/snapshot/dados-2026.08/` com `estrutura.json`, `educacao-infantil.json`, `ensino-fundamental.json`, `ensino-medio.json`, `computacao.json` e `FONTE.md` (URL do repositÃ³rio, commit `9c268978efa2aa250834c6a9edb6074432752838`, versÃ£o `dados-2026.08`, schema `schema-v1.1.0`, data de obtenÃ§Ã£o, checksums SHA-256 e atribuiÃ§Ã£o de licenÃ§a CC BY 4.0).
- [X] T002 [P] Conferir e registrar no `FONTE.md` que os JSONs baixados correspondem ao commit fixado e nÃ£o contÃªm campos/entidades faltantes necessÃ¡rios ao pipeline (`estrutura.json`, objetivos EI, habilidades EF/EM, contextos e complemento de ComputaÃ§Ã£o).

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Criar o pipeline determinÃ­stico (gerador + validador) que todas as histÃ³rias de dados irÃ£o consumir.

- [X] T003 Implementar `scripts/bncc/gerar-seed-bncc.mjs` (ESM Node, sem novas dependÃªncias): validar checksums/contagens do snapshot; mapear os trÃªs modelos para o schema definido em `specs/062-correcao-bncc-etapas/data-model.md` (EI `bncc_objetivos`; EF unidades/objetos/habilidades/`bncc_habilidade_objetos_conhecimento`; EM Ã¡reas/competÃªncias/habilidades/junÃ§Ã£o; ComputaÃ§Ã£o nas trÃªs etapas); suportar `--check` e `--out <arquivo>` e falhar com mensagem objetiva em divergÃªncia.
- [X] T004 Implementar `scripts/bncc/validar-paridade-bncc.mjs` (ESM Node, leitura paginada em blocos de 1.000 via Supabase service role do `.env.local`): comparar banco Ã— snapshot para contagens, cÃ³digos, textos exatos, contextos, objetos mÃºltiplos, campos/eixos, competÃªncias mÃºltiplas e campos de atuaÃ§Ã£o; suportar relatÃ³rio legÃ­vel e `--json`; retornar exit code 0 somente com zero divergÃªncias.
- [X] T005 Documentar o pipeline em `scripts/bncc/README.md` com comandos de geraÃ§Ã£o/validaÃ§Ã£o, prÃ©-requisitos, formato esperado do snapshot e aviso de que a fonte canÃ´nica Ã© `bncc-dados` (nÃ£o os PDFs legados).

**Checkpoint**: Snapshot e ferramentas de geraÃ§Ã£o/validaÃ§Ã£o prontos; qualquer histÃ³ria pode comeÃ§ar.

---

## Phase 3: User Story 1 - Etapas de ensino consistentes na Consulta da BNCC (Priority: P1) â€” MVP

**Goal**: Eliminar as etapas duplicadas/inconsistentes do Ensino MÃ©dio e padronizar os rÃ³tulos "1Âª SÃ©rie", "2Âª SÃ©rie" e "3Âª SÃ©rie" na consulta e em novas ativaÃ§Ãµes.

**Independent Test**: Abrir a Consulta da BNCC em uma escola com Ensino MÃ©dio configurado e confirmar exatamente uma opÃ§Ã£o padronizada para cada sÃ©rie, sem duplicatas, preservando matrizes/turmas vinculadas.

### Implementation for User Story 1

- [X] T006 [US1] Criar `supabase-migrations/patch_etapas_ensino_consolidacao.sql`: consolidar duplicatas de `academico_etapas_ensino` por `(school_id, etapa_codigo)` preferindo o registro do ano letivo ativo/nÃ£o nulo; remapear todas as FKs que referenciam `academico_etapas_ensino(id)` (incluindo `academico_matrizes_curriculares`, `academico_turmas` e `academico_subetapas`); excluir duplicatas; normalizar `etapa_nome` dos cÃ³digos 25/26/27 para `1Âª SÃ©rie`, `2Âª SÃ©rie` e `3Âª SÃ©rie`; tratar registros legados nulos para evitar recorrÃªncia; executar em transaÃ§Ã£o idempotente.
- [X] T007 [US1] Ajustar `src/lib/actions/etapas-ensino.ts`: tornar `getEtapasEnsino` determinÃ­stica na deduplicaÃ§Ã£o por `etapa_codigo` (preferir registro vinculado ao ano letivo ativo/nÃ£o nulo, com ordenaÃ§Ã£o explÃ­cita), mantendo o filtro por `anoLetivoId` quando informado.
- [X] T008 [P] [US1] Atualizar `src/app/(app)/gestao-academica/estrutura-academica/TabEtapas.tsx` para que os cÃ³digos 25, 26 e 27 usem os rÃ³tulos canÃ´nicos `1Âª SÃ©rie`, `2Âª SÃ©rie` e `3Âª SÃ©rie` no catÃ¡logo de ativaÃ§Ã£o/upsert.
- [X] T009 [US1] Verificar `src/app/(app)/bncc/consulta/page.tsx` para garantir que o filtro "Etapa de Ensino" consome a lista jÃ¡ deduplicada e exibe as trÃªs sÃ©ries com nomenclatura uniforme, sem alterar os demais filtros/fluxos.

**Checkpoint**: Filtro de etapas exibe exatamente 1 opÃ§Ã£o por sÃ©rie; vÃ­nculos existentes preservados.

---

## Phase 4: User Story 2 - Base BNCC completa e fiel em todas as etapas (Priority: P1)

**Goal**: Substituir os dados BNCC legados pelo snapshot verificado, corrigindo contagens, cÃ³digos ausentes/duplicados e textos divergentes na EducaÃ§Ã£o Infantil, Ensino Fundamental e Ensino MÃ©dio.

**Independent Test**: Executar `node scripts/bncc/validar-paridade-bncc.mjs` e obter exit code 0 com contagens EI 104 (93+11), EF 1.408 (1.304+104) e EM 209 (183+26), zero cÃ³digos faltantes/excedentes/duplicados e 100% dos textos idÃªnticos ao snapshot.

### Implementation for User Story 2

- [X] T010 [US2] Gerar `supabase-migrations/patch_bncc_01_base_contextos.sql, supabase-migrations/patch_bncc_02_fundamental_parte1.sql e supabase-migrations/patch_bncc_03_fundamental_parte2.sql` a partir de `node scripts/bncc/gerar-seed-bncc.mjs --out-dir supabase-migrations`, garantindo na migration: colunas `campo_atuacao`/`eixo` em `bncc_habilidades`, tabela `bncc_habilidade_objetos_conhecimento`, constraints/Ã­ndices Ãºnicos, upserts idempotentes de EI/EF/EM preservando IDs existentes, correÃ§Ã£o de `EF04LP27`, `EF67LP31`, `EF05CI11` e eliminaÃ§Ã£o da duplicidade de `EF04LP25`, bem como atualizaÃ§Ã£o exata das descriÃ§Ãµes das 14 habilidades do EM e das 25 do EF divergentes.
- [ ] T011 [US2] Aplicar `supabase-migrations/patch_bncc_01_base_contextos.sql, supabase-migrations/patch_bncc_02_fundamental_parte1.sql e supabase-migrations/patch_bncc_03_fundamental_parte2.sql` no SQL Editor do Supabase (conforme `quickstart.md`) e executar `node scripts/bncc/validar-paridade-bncc.mjs` exigindo zero divergÃªncias nas contagens, cÃ³digos e textos das trÃªs etapas.
- [X] T012 [P] [US2] Desativar/avichar os seeds legados que poderiam reintroduzir dados antigos, adicionando aviso de depreciaÃ§Ã£o em `scripts/parse-bncc-fundamental.js`, `scripts/bncc-computacao-medio.sql`, `scripts/load-bncc.js` e nos arquivos de seed em `scripts/infantil/` e `scripts/fundamental/`, apontando para `scripts/bncc/gerar-seed-bncc.mjs`.

**Checkpoint**: Banco contÃ©m exatamente os dados do snapshot em todas as etapas, sem divergÃªncias de paridade.

---

## Phase 5: User Story 3 - LÃ­ngua Portuguesa do Ensino MÃ©dio com campos e competÃªncias oficiais (Priority: P2)

**Goal**: Exibir corretamente os campos de atuaÃ§Ã£o social de LÃ­ngua Portuguesa (18/4/5/8/10/9) e todas as competÃªncias especÃ­ficas vinculadas, sem faixas numÃ©ricas hardcoded.

**Independent Test**: Abrir CompetÃªncias e Habilidades â†’ Linguagens e suas Tecnologias â†’ LÃ­ngua Portuguesa e confirmar as contagens 18/4/5/8/10/9 (54 total), `EM13LP18` em Todos os Campos, `EM13LP19` em Vida Pessoal, `EM13LP54` em ArtÃ­stico-LiterÃ¡rio e as competÃªncias mÃºltiplas exibidas nas 20 habilidades aplicÃ¡veis.

### Implementation for User Story 3

- [X] T013 [US3] Atualizar `src/app/(app)/bncc/competencias-habilidades/page.tsx`: consultar `campo_atuacao` das habilidades de LÃ­ngua Portuguesa e agrupar pelos valores oficiais (`todos_campos`, `vida_pessoal`, `vida_publica`, `praticas_estudo`, `jornalistico_midiatico`, `artistico_literario`) em vez de faixas numÃ©ricas; manter contadores, deduplicaÃ§Ã£o e estados de carregamento/vazio.
- [X] T014 [US3] Atualizar `src/lib/actions/bncc-competencias.ts`: expor/retornar todas as competÃªncias vinculadas por habilidade do Ensino MÃ©dio (a partir de `bncc_competencia_habilidades` + `bncc_competencias`), preservando o contrato existente de `getHabilidadesPorCompetencia` e evitando duplicidades.
- [X] T015 [US3] Integrar `src/app/(app)/bncc/competencias-habilidades/page.tsx` com os vÃ­nculos completos de competÃªncias (exibir todas as competÃªncias oficiais por habilidade nas telas de LÃ­ngua Portuguesa/Ã¡rea), sem duplicar contagens de habilidades.
- [X] T016 [US3] Revisar `src/lib/actions/matrizes.ts` (`getHabilidadesBNCCPorDisciplinaEtapa`) para o Ensino MÃ©dio: manter filtro por Ã¡rea/componente e retornar as habilidades corrigidas (incluindo LÃ­ngua Portuguesa/geral e ComputaÃ§Ã£o), sem listar Ã¡reas incompatÃ­veis com a disciplina selecionada.

**Checkpoint**: Tela de CompetÃªncias e Habilidades reflete exatamente os campos e competÃªncias oficiais da BNCC final homologada.

---

## Phase 6: User Story 4 - ComputaÃ§Ã£o e estrutura curricular disponÃ­veis em todas as etapas (Priority: P2)

**Goal**: Disponibilizar as aprendizagens de ComputaÃ§Ã£o nas trÃªs etapas e garantir que unidades temÃ¡ticas, objetos de conhecimento, campos de atuaÃ§Ã£o, prÃ¡ticas de linguagem e eixos oficiais do Ensino Fundamental estejam coerentes nas telas e seletores.

**Independent Test**: Consultar ComputaÃ§Ã£o na EI (11), EF (104) e EM (26); consultar habilidades do EF por disciplina/unidade e confirmar que os objetos/contextos oficiais aparecem sem duplicar habilidades.

### Implementation for User Story 4

- [X] T017 [US4] Ajustar `src/app/(app)/bncc/consulta/page.tsx` para o Ensino Fundamental: garantir que a disciplina `ComputaÃ§Ã£o` (e o alias de disciplina da escola `InformÃ¡tica/ComputaÃ§Ã£o`) seja carregada/selecionÃ¡vel e que Consulta exiba as 104 habilidades `EF..CO` com agrupamento coerente, preservando filtros existentes.
- [X] T018 [US4] Ajustar `src/lib/actions/matrizes.ts` para reconhecer `ComputaÃ§Ã£o`/`InformÃ¡tica/ComputaÃ§Ã£o` no mapeamento de disciplina do Ensino Fundamental e garantir que a consulta por `objeto_conhecimento` principal nÃ£o duplique habilidades com mÃºltiplos objetos (a junÃ§Ã£o `bncc_habilidade_objetos_conhecimento` nÃ£o deve gerar linhas duplicadas).
- [X] T019 [US4] Revisar/ajustar `src/lib/actions/plano-ensino.ts` (`buscarBNCCBase`) para que o carregamento de habilidades BNCC do Ensino Fundamental/ MÃ©dio inclua os novos contextos corrigidos e ComputaÃ§Ã£o sem duplicaÃ§Ãµes, mantendo os filtros existentes de etapa/disciplina.
- [X] T020 [US4] Revisar/ajustar as telas de gestÃ£o BNCC em `src/app/(app)/bncc/habilidades/page.tsx`, `src/app/(app)/bncc/unidades-tematicas/page.tsx`, `src/app/(app)/bncc/objetos-conhecimento/page.tsx` e `src/app/(app)/bncc/objetivos/page.tsx` para suportar os dados corrigidos (incluindo ComputaÃ§Ã£o/objetos mÃºltiplos) sem quebrar filtros ou listagens.

**Checkpoint**: ComputaÃ§Ã£o e estrutura curricular oficiais disponÃ­veis em todas as etapas e consumidas corretamente por Consulta, Matrizes e Plano de Ensino.

---

## Phase 7: User Story 5 - Dados jÃ¡ usados em matrizes e planos permanecem vÃ¡lidos (Priority: P2)

**Goal**: Garantir que a correÃ§Ã£o de dados nÃ£o perca seleÃ§Ãµes BNCC jÃ¡ salvas em matrizes curriculares e planos de ensino.

**Independent Test**: Executar o validador e confirmar 100% das referÃªncias `academico_matriz_habilidades_bncc` resolvem para habilidades BNCC existentes; conferir contagem de referÃªncias antes/depois sem perda.

### Implementation for User Story 5

- [X] T021 [US5] Estender `scripts/bncc/validar-paridade-bncc.mjs` para auditar todas as referÃªncias de `academico_matriz_habilidades_bncc` contra as habilidades BNCC corrigidas (EF e EM), relatando total verificado, cÃ³digos Ã³rfÃ£os e falhando com exit code 1 se houver qualquer referÃªncia invÃ¡lida.
- [X] T022 [US5] Revisar `supabase-migrations/patch_bncc_01_base_contextos.sql, supabase-migrations/patch_bncc_02_fundamental_parte1.sql e supabase-migrations/patch_bncc_03_fundamental_parte2.sql` e `scripts/bncc/gerar-seed-bncc.mjs` para assegurar que os upserts preservam IDs de `bncc_habilidades`/`bncc_habilidades_medio` (especialmente `EF04LP25` apÃ³s deduplicaÃ§Ã£o) e que nenhuma linha referenciada por matrizes/planos Ã© removida; validar que os 209 cÃ³digos do EM permanecem Ã­ntegros.
- [ ] T023 [US5] Executar `node scripts/bncc/validar-paridade-bncc.mjs` apÃ³s a aplicaÃ§Ã£o das migrations e confirmar referÃªncias 100% vÃ¡lidas e nenhuma seleÃ§Ã£o de matriz/plano perdida, registrando a evidÃªncia no `quickstart.md`/relatÃ³rio da feature.

**Checkpoint**: Nenhum vÃ­nculo curricular existente Ã© perdido e referÃªncias permanecem vÃ¡lidas.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: ConsolidaÃ§Ã£o, documentaÃ§Ã£o, qualidade e validaÃ§Ã£o final.

- [X] T024 [P] Atualizar a documentaÃ§Ã£o do projeto (`AGENTS.md` e `scripts/bncc/snapshot/dados-2026.08/FONTE.md` ou `scripts/bncc/README.md`) com a versÃ£o do snapshot, link/fonte, licenÃ§a CC BY 4.0, decisÃ£o sobre o PDF rascunho do EM e comandos de validaÃ§Ã£o.
- [X] T025 [P] Revisar comentÃ¡rios/cabeÃ§alhos dos scripts legados em `scripts/parse-bncc-fundamental.js`, `scripts/bncc-computacao-medio.sql`, `scripts/infantil/` e `scripts/fundamental/` garantindo que nÃ£o sejam executados por engano no fluxo atual.
- [ ] T026 Executar as validaÃ§Ãµes finais do `quickstart.md`: `node scripts/bncc/gerar-seed-bncc.mjs --check`, `node scripts/bncc/validar-paridade-bncc.mjs`, `npx tsc --noEmit`, `npx eslint` nos arquivos alterados e `npx next build`; corrigir qualquer regressÃ£o encontrada.
- [ ] T027 Realizar a conferÃªncia manual das telas descrita no `quickstart.md` (Consulta da BNCC, CompetÃªncias e Habilidades, Matrizes, Plano de Ensino, etapa Ensino MÃ©dio) e registrar as evidÃªncias de aceite.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: pode iniciar imediatamente; bloqueia o pipeline de dados (T001 antes de T002/T003).
- **Foundational (Phase 2)**: depende do Setup; T003/T004/T005 bloqueiam todas as histÃ³rias de dados.
- **User Stories (Phases 3â€“7)**:
  - **US1** depende apenas de Setup/Foundational para documentaÃ§Ã£o de validaÃ§Ã£o; a migration de etapas Ã© independente dos dados BNCC.
  - **US2** depende de T003/T010 e alimenta US3/US4/US5 (dados corrigidos no banco).
  - **US3** depende de US2 (dados/competÃªncias) e T003/T004.
  - **US4** depende de US2 (dados de ComputaÃ§Ã£o/estrutura) e T003/T004.
  - **US5** depende de US2 (migration aplicada) e T021/T022.
- **Polish (Phase 8)**: depende de todas as histÃ³rias desejadas concluÃ­das.

### User Story Dependencies

- **US1 (P1)**: independente das demais; pode ser entregue como MVP de etapas.
- **US2 (P1)**: base para US3/US4/US5; deve ser concluÃ­da antes da validaÃ§Ã£o final das demais.
- **US3 (P2)**: depende de US2 para dados de campos/competÃªncias.
- **US4 (P2)**: depende de US2 para ComputaÃ§Ã£o/estrutura do Ensino Fundamental.
- **US5 (P2)**: depende de US2 e da validaÃ§Ã£o de referÃªncias.

### Within Each User Story

- Migrations/scripts base antes de ajustes de UI/actions que dependem do novo formato.
- Ajustes de actions antes de telas que dependem dos novos contratos.
- ValidaÃ§Ã£o/paridade antes de considerar a histÃ³ria concluÃ­da.

### Parallel Opportunities

- T002 pode rodar em paralelo com T001 apÃ³s snapshot inicial.
- T003, T004 e T005 sÃ£o arquivos distintos e podem ser desenvolvidos em paralelo apÃ³s T001.
- US1 (T006â€“T009) pode rodar em paralelo com T003/T004 (arquivos diferentes), apÃ³s Setup.
- Dentro de US2, T012 pode rodar em paralelo com T010/T011.
- US3 (T013â€“T016) e US4 (T017â€“T020) podem rodar em paralelo entre si apÃ³s US2, pois usam arquivos majoritariamente distintos (`competencias-habilidades` vs `consulta`/`plano-ensino`).
- T024/T025 podem rodar em paralelo com a fase de validaÃ§Ã£o final.

---

## Parallel Example: User Story 1

```bash
# ApÃ³s Setup/Foundational, iniciar em paralelo:
Task: "Criar supabase-migrations/patch_etapas_ensino_consolidacao.sql em T006"
Task: "Ajustar getEtapasEnsino em src/lib/actions/etapas-ensino.ts em T007"
Task: "Atualizar rÃ³tulos de etapas em src/app/(app)/gestao-academica/estrutura-academica/TabEtapas.tsx em T008"
```

## Parallel Example: User Story 3 e User Story 4

```bash
# ApÃ³s US2 concluÃ­da e dados aplicados:
Task: "Atualizar tela CompetÃªncias e Habilidades em src/app/(app)/bncc/competencias-habilidades/page.tsx em T013"
Task: "Atualizar Consulta da BNCC para ComputaÃ§Ã£o em src/app/(app)/bncc/consulta/page.tsx em T017"
Task: "Ajustar alias de disciplina em src/lib/actions/matrizes.ts em T018"
Task: "Revisar carregamento BNCC em src/lib/actions/plano-ensino.ts em T019"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Completar Phase 1 (T001â€“T002) e Foundational mÃ­nimo necessÃ¡rio (T003â€“T005).
2. Completar Phase 3 (US1: T006â€“T009).
3. **STOP and VALIDATE**: aplicar `patch_etapas_ensino_consolidacao.sql` e confirmar filtro de etapas sem duplicidade; consistÃªncia de vÃ­nculos preservada.

### Incremental Delivery

1. **US1** entrega correÃ§Ã£o imediata das etapas.
2. **US2** entrega base BNCC fiel em todas as etapas (EI/EF/EM + ComputaÃ§Ã£o) e validador de paridade.
3. **US3** entrega a leitura correta de campos/competÃªncias de LÃ­ngua Portuguesa no Ensino MÃ©dio.
4. **US4** entrega ComputaÃ§Ã£o e estrutura curricular do Ensino Fundamental nas telas e seletores.
5. **US5** comprova preservaÃ§Ã£o das referÃªncias curriculares existentes.
6. **Polish** fecha documentaÃ§Ã£o, depreciaÃ§Ã£o de scripts legados, qualidade e conferÃªncia manual.

### Notas de execuÃ§Ã£o

- Aplicar migrations manualmente no SQL Editor do Supabase conforme convenÃ§Ã£o do projeto.
- NÃ£o alterar nomes de Censo em `src/data/censo/etapas-ensino.ts`; a padronizaÃ§Ã£o amigÃ¡vel `"1Âª SÃ©rie"`/`"2Âª SÃ©rie"`/`"3Âª SÃ©rie"` vale para `academico_etapas_ensino`/UI.
- Preservar 100% das referÃªncias em `academico_matriz_habilidades_bncc` e nÃ£o remover cÃ³digos EM existentes.
- Registrar a fonte/versÃ£o do snapshot no projeto e manter `FONTE.md` atualizado caso o snapshot seja renovado.
