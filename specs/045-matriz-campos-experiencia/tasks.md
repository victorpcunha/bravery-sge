# Tasks: Campos de Experiência em Matrizes de Educação Infantil

**Input**: Design documents from `/specs/045-matriz-campos-experiencia/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/matrizes-campos-actions.md`, `quickstart.md`

**Tests**: Nenhum teste automatizado foi solicitado. A validação é manual pelo `quickstart.md`, complementada por `npx tsc --noEmit`, `npx eslint` e `npx next build`.

**Organization**: Tarefas agrupadas por história de usuário para implementação e validação independentes.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Pode executar em paralelo (arquivos diferentes, sem dependências pendentes)
- **[Story]**: História de usuário (`US1`…`US6`)
- Todas as descrições incluem caminhos de arquivo exatos

## Path Conventions

- Aplicação Next.js única: `src/`, `supabase-migrations/` e `specs/` na raiz do repositório.

---

## Phase 1: Setup

**Purpose**: Registrar o baseline antes de alterar código e preparar a estrutura do novo componente.

- [x] T001 [P] Registrar o baseline de tipos executando `npx tsc --noEmit` e anotar erros pré-existentes em `src/lib/actions/matrizes.ts`, `src/app/(app)/gestao-academica/estrutura-academica/MatrizForm.tsx` e `src/app/(app)/gestao-academica/estrutura-academica/TabMatrizes.tsx`.
- [x] T002 [P] Registrar o baseline de lint executando `npx eslint "src/lib/actions/matrizes.ts" "src/app/(app)/gestao-academica/estrutura-academica/MatrizForm.tsx" "src/app/(app)/gestao-academica/estrutura-academica/TabMatrizes.tsx"` e anotar os achados já existentes.

**Checkpoint**: Baseline conhecido; nenhuma alteração de código feita ainda.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Criar schema, helpers neutros, tipos e validações de escopo compartilhados por todas as histórias.

**⚠️ CRITICAL**: Nenhuma história pode começar antes desta fase.

- [x] T003 [P] Criar a migration `supabase-migrations/patch_matriz_campos_experiencia.sql` com `academico_campos_experiencia_catalogo` (FKs, unique triplo, índices, `updated_at`, RLS e comentários), tornar `academico_matriz_disciplinas.disciplina_id` nullable, adicionar `campo_experiencia_catalogo_id`, check `chk_matriz_item_unico`, índice único parcial `uq_matriz_periodo_campo` e índice simples, usando guards idempotentes conforme `specs/045-matriz-campos-experiencia/data-model.md`.
- [x] T004 [P] Criar `src/lib/campos-experiencia.ts` sem `'use server'` com `ehEtapaInfantil`, `etapasBnccDaMatriz`, `normalizarTexto`, `campoBnccCorresponde`, `rotuloItemMatriz` e `rotuloTituloModal`, cobrindo códigos 1/2/3, fallback por nome, normalização NFD e retorno seguro para etapas não Infantis.
- [x] T005 Estender `src/lib/actions/matrizes.ts` com `TipoItemMatriz`, `CampoExperienciaCatalogo`, `CampoExperienciaOpcao`, `ObjetivoAprendizagemInfantil` e `ItemMatrizPayload`; atualizar `DisciplinaMatriz` (`disciplina_id` nullable, vínculo de catálogo, nomes oficiais e `tipo_item`); importar `validarPermissaoEstrita`; criar `RECURSO_MATRIZES`, `contextoDoPeriodo`, `validarAcessoMatriz` e `validarAcessoCatalogo`; aplicar escopo e `pessoaId?` em `getMatrizes`, `getMatriz` e `getPeriodos`.

**Checkpoint**: Migration, helper, tipos e validações de escopo prontos; as histórias podem começar.

---

## Phase 3: User Story 1 - Manter o catálogo de Campos de Experiência por ano letivo (Priority: P1)

**Goal**: Permitir configurar, ativar, inativar e excluir campos do catálogo da escola por ano letivo.

**Independent Test**: Configurar dois anos letivos com conjuntos diferentes e comprovar que as matrizes de cada ano enxergam somente o próprio catálogo; tentar excluir um campo em uso e receber orientação para inativá-lo.

### Implementation for User Story 1

- [x] T006 [US1] Implementar `getCatalogoCamposExperiencia(schoolId, anoLetivoId, pessoaId?)` e `getCamposExperienciaAtivos(schoolId, anoLetivoId, pessoaId?)` em `src/lib/actions/matrizes.ts`, validando permissão/escopo/ano, consultando os 5 oficiais em batch, retornando `id: null` para não configurados e apenas ativos no select do modal.
- [x] T007 [US1] Implementar `adicionarCamposCatalogo`, `alternarCampoCatalogo` e `excluirCampoCatalogo` em `src/lib/actions/matrizes.ts`, com validação de IDs oficiais, insert idempotente, bloqueio de exclusão quando houver uso em `academico_matriz_disciplinas`, mensagem para inativar e auditoria em `academico_campos_experiencia_catalogo` com escola, ano e diff.
- [x] T008 [US1] Criar `src/components/matrizes/catalogo-campos-experiencia-dialog.tsx` com `Dialog` oficial, lista dos 5 campos, sigla/nome/descrição, `StatusBadge`, `Switch`, estado “Não configurado”, “Adicionar”, “Adicionar todos”, `ConfirmDialog` para inativar/excluir, ações condicionadas por permissões, loading, `EmptyState`, toasts e callback `onChanged`.
- [x] T009 [US1] Integrar o catálogo em `src/app/(app)/gestao-academica/estrutura-academica/TabMatrizes.tsx`: importar o diálogo, adicionar estado `showCatalogoDialog`, botão secundário “Catálogo de Campos” no `CardHeader` quando houver `anoLetivoId` e `pode.visualizar`, passando `schoolId`, `anoLetivoId`, `pessoaId` e permissões e recarregando após alterações.

**Checkpoint**: Catálogo por escola/ano funcional e isolado; exclusão em uso bloqueada.

---

## Phase 4: User Story 2 - Matriz de Educação Infantil usa Campos de Experiência nos períodos (Priority: P1)

**Goal**: Ramificar a matriz por etapa, exibindo apenas Campos de Experiência na Infantil e preservando disciplinas nas demais.

**Independent Test**: Abrir uma matriz Infantil e confirmar o botão/lista/rótulos de campos; abrir uma matriz de Ensino Fundamental e confirmar o fluxo de disciplinas inalterado.

### Implementation for User Story 2

- [x] T010 [US2] Estender em `src/lib/actions/matrizes.ts` o select de `getMatrizes` com `academico_etapas_ensino(etapa_nome, etapa_tipo, etapa_codigo)` e o tipo `MatrizCurricular`; atualizar `getDisciplinasPorPeriodo` para incluir o join do catálogo e derivar `campo_experiencia_nome`, `campo_experiencia_sigla` e `tipo_item`; atualizar `getResumoMatrizes` para devolver os mesmos metadados por item e aceitar `pessoaId?`, mantendo `periodosPorMatriz`, `disciplinasPorPeriodo` e `contagemPorMatriz`.
- [x] T011 [US2] Atualizar `src/app/(app)/gestao-academica/estrutura-academica/TabMatrizes.tsx` com `etapa_codigo`, detecção `ehEtapaInfantil`, contagem “campo(s) de experiência”/“disciplina(s)”, vazio contextual, filtro de itens legados em matriz Infantil, aviso textual de legado, confirmação de exclusão adaptada e `pessoaId` em `getMatrizes`, `getResumoMatrizes` e `deleteMatriz`.
- [x] T012 [US2] Atualizar `src/app/(app)/gestao-academica/estrutura-academica/MatrizForm.tsx` para calcular `infantil` pela etapa selecionada, trocar o botão “Adicionar Disciplina” por “Adicionar Campos de Experiência”, ajustar badge do período, exibir somente campos na listagem Infantil, mostrar nomes/siglas/cargas e aviso de disciplinas legadas, sem alterar períodos não Infantis.

**Checkpoint**: Ramificação visual e de listagem por etapa funcionando; disciplinas continuam no caminho não Infantil.

---

## Phase 5: User Story 3 - Adicionar Campo de Experiência com carga horária e objetivos (Priority: P1)

**Goal**: Preencher o modal com campo ativo, cargas válidas e Objetivos de Aprendizagem filtrados por campo e etapa.

**Independent Test**: Adicionar um campo com carga Regular e dois objetivos, salvar, reabrir e confirmar campo, cargas, objetivos BNCC e Outras Habilidades preservados.

### Implementation for User Story 3

- [x] T013 [US3] Implementar `getObjetivosAprendizagemInfantil(campoExperienciaOficialId, etapaEnsinoId, schoolId, pessoaId?)` em `src/lib/actions/matrizes.ts`, validando permissão/escola/etapa Infantil, resolvendo `etapasBnccDaMatriz`, buscando `bncc_objetivos` com `tipo_ensino='infantil'` e `.in('etapa', etapas)`, limite 500, filtrando em memória por `campoBnccCorresponde`, ordenando por `codigo_bncc` e retornando o formato plano esperado por `bnccAgrupado`.
- [x] T014 [US3] Endurecer `createDisciplinaMatriz` em `src/lib/actions/matrizes.ts` com `ItemMatrizPayload` e whitelist, validação de contexto/permissão/escola, XOR disciplina/campo, campo apenas em matriz Infantil e disciplina apenas em não Infantil, catálogo da mesma escola/ano ativo na criação, `tipo_disciplina='base_comum'`, flags de reprovação `false`, ao menos uma carga positiva, cargas apenas para `tipo_turma` configurado, pré-checagem de duplicidade e auditoria com `tipo_item`/nome do campo.
- [x] T015 [US3] Atualizar `substituirHabilidades` em `src/lib/actions/matrizes.ts` para validar permissão/escola do item e, quando for campo, rejeitar códigos BNCC que não pertençam ao campo oficial + etapa da matriz, mantendo o comportamento atual de disciplinas, a substituição das duas listas e o diff de auditoria.
- [x] T016 [US3] Adicionar em `src/app/(app)/gestao-academica/estrutura-academica/MatrizForm.tsx` os estados `catalogoCampos`, `loadingCatalogo`, `loadingObjetivos` e `showCatalogoDialog`, estender `discForm` com `campo_experiencia_catalogo_id`/`campo_experiencia_oficial_id`, carregar `getCamposExperienciaAtivos` ao abrir o modal Infantil, tratar ano ausente/catálogo vazio e excluir do select os campos já usados no período, preservando o campo atual na edição.
- [x] T017 [US3] Renderizar em `src/app/(app)/gestao-academica/estrutura-academica/MatrizForm.tsx` o modo Campo de Experiência: título condicional, select único, ocultar “Tipo”/“Desconsiderar para reprovação”, cargas apenas para Regular/Integral configurados com limpeza ao desativar, bloqueio dos objetivos até selecionar campo, carregamento via `getObjetivosAprendizagemInfantil`, estado vazio, busca, Selecionar Todos, Limpar, Accordion, Outras Habilidades e limpeza da seleção ao trocar de campo.
- [x] T018 [US3] Ramificar `handleSaveDisciplina` em `src/app/(app)/gestao-academica/estrutura-academica/MatrizForm.tsx` para montar payload de campo (`disciplina_id: null`, `campo_experiencia_catalogo_id`, `base_comum`, flags `false`), validar no cliente duplicidade e ao menos uma carga ativa/positiva, salvar, substituir objetivos, recarregar o período, exibir toast “Campo de Experiência adicionado/atualizado” e mostrar no card nome, sigla, cargas e quantidade de objetivos.

**Checkpoint**: Inclusão completa de Campo de Experiência com cargas, objetivos BNCC e Outras Habilidades.

---

## Phase 6: User Story 4 - Replicar Campos de Experiência entre períodos (Priority: P2)

**Goal**: Copiar campos, cargas, objetivos e Outras Habilidades do primeiro período para os demais.

**Independent Test**: Configurar dois campos no primeiro período, replicar e confirmar que todos os destinos ficam idênticos sem alterar o catálogo.

### Implementation for User Story 4

- [x] T019 [US4] Estender `replicarDisciplinas` em `src/lib/actions/matrizes.ts` para validar permissão/escola e vínculo origem/destinos com a matriz, copiar `disciplina_id` **ou** `campo_experiencia_catalogo_id` conforme o tipo, em matriz Infantil replicar apenas itens de campo, substituir itens/habilidades dos destinos, copiar cargas/flags/objetivos/manuais e auditar agregado com `quantidade_itens`, `quantidade_campos` e `periodos_destino`.
- [x] T020 [US4] Atualizar `src/app/(app)/gestao-academica/estrutura-academica/MatrizForm.tsx` para adaptar a confirmação e o toast da replicação ao modo Infantil (“campos, cargas, objetivos e outras habilidades”), manter a substituição dos destinos e recarregar todos os períodos após concluir.

**Checkpoint**: Replicação de campos completa e catálogo intacto.

---

## Phase 7: User Story 5 - Editar, remover e rastrear Campos de Experiência (Priority: P3)

**Goal**: Editar cargas/objetivos, trocar o campo com limpeza segura, remover o item e auditar todas as operações.

**Independent Test**: Editar um campo, trocar o campo selecionado, remover outro item e conferir os registros em Auditoria com usuário, escola, data e nome do campo.

### Implementation for User Story 5

- [x] T021 [US5] Endurecer `updateDisciplinaMatriz` em `src/lib/actions/matrizes.ts` com as validações de criação, vedação de troca de tipo (`disciplina` ↔ `campo`) e de `periodo_id`, whitelist de colunas, permissão/escopo da escola, campo inativo permitido somente quando já é o vínculo atual e auditoria com `tipo_item`, cargas, flags e nome do campo.
- [x] T022 [US5] Endurecer `deleteDisciplinaMatriz` em `src/lib/actions/matrizes.ts` para validar permissão `excluir` e escola, remover objetivos BNCC/manuais e o item, resolver `registro_nome` pela disciplina ou pelo campo e registrar auditoria de exclusão com escola e vínculo.
- [x] T023 [US5] Atualizar `src/app/(app)/gestao-academica/estrutura-academica/MatrizForm.tsx` para restaurar campo, cargas, objetivos e manuais na edição, limpar seleções ao trocar de campo, adaptar `ConfirmDialog` para “Remover Campo de Experiência” e recarregar o período após editar/excluir sem afetar outros itens.

**Checkpoint**: Edição, troca, remoção e auditoria de campos funcionando por item.

---

## Phase 8: User Story 6 - Matrizes de outras etapas permanecem inalteradas (Priority: P3)

**Goal**: Garantir regressão zero no fluxo de disciplinas em etapas não Infantis.

**Independent Test**: Executar adicionar, editar, replicar e excluir disciplinas em uma matriz de Ensino Fundamental e comparar com o comportamento anterior.

### Implementation for User Story 6

- [x] T024 [US6] Revisar o caminho não Infantil em `src/app/(app)/gestao-academica/estrutura-academica/MatrizForm.tsx`, garantindo que `ehEtapaInfantil=false` preserve `getHabilidadesBNCCPorDisciplinaEtapa`, payload de disciplina, bloco Tipo/reprovação, confirmações, replicação e títulos exatamente como antes, sem chamadas de catálogo/objetivos Infantis.
- [x] T025 [US6] Revisar o caminho não Infantil em `src/app/(app)/gestao-academica/estrutura-academica/TabMatrizes.tsx`, garantindo rótulos/contagens “disciplina(s)”, vazio e confirmação de exclusão originais quando `ehEtapaInfantil=false`, sem filtrar nem ocultar disciplinas.

**Checkpoint**: Fluxo de disciplinas preservado em todas as etapas não Infantis.

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: Aplicar a migration, validar tecnicamente e executar o QA ponta a ponta.

- [ ] T026 Aplicar `supabase-migrations/patch_matriz_campos_experiencia.sql` no SQL Editor do Supabase e executar as consultas da seção 0 de `specs/045-matriz-campos-experiencia/quickstart.md` para confirmar tabela, coluna nullable, check e índice único parcial.
- [x] T027 [P] Executar `npx tsc --noEmit` e corrigir erros de tipos em `src/lib/campos-experiencia.ts`, `src/lib/actions/matrizes.ts`, `src/components/matrizes/catalogo-campos-experiencia-dialog.tsx`, `src/app/(app)/gestao-academica/estrutura-academica/MatrizForm.tsx` e `src/app/(app)/gestao-academica/estrutura-academica/TabMatrizes.tsx`.
- [x] T028 [P] Executar `npx eslint "src/lib/campos-experiencia.ts" "src/lib/actions/matrizes.ts" "src/components/matrizes/catalogo-campos-experiencia-dialog.tsx" "src/app/(app)/gestao-academica/estrutura-academica/MatrizForm.tsx" "src/app/(app)/gestao-academica/estrutura-academica/TabMatrizes.tsx"` e eliminar novos achados em relação ao baseline de T002.
- [x] T029 Executar `npx next build` para validar as rotas de `src/app/(app)/gestao-academica/estrutura-academica/` com a migration e os novos componentes.
- [ ] T030 Executar o QA da seção 1 de `specs/045-matriz-campos-experiencia/quickstart.md`: catálogo dos 5 campos, adicionar/adicionar todos, inativar, independência entre anos, exclusão em uso e idempotência.
- [ ] T031 Executar o QA das seções 2–4 de `specs/045-matriz-campos-experiencia/quickstart.md`: botões/rótulos por etapa, catálogo no modal, exclusão de usados, cargas, objetivos por Creche/Pré-escola/Infantil unificada e estado vazio.
- [ ] T032 Executar o QA das seções 5–6 de `specs/045-matriz-campos-experiencia/quickstart.md`: edição, troca de campo com limpeza, remoção isolada e replicação completa dos campos/cargas/objetivos/manuais.
- [ ] T033 Executar o QA das seções 7–8 de `specs/045-matriz-campos-experiencia/quickstart.md`: regressão completa de disciplinas no Fundamental, nenhum tipo de turma, carga ausente, duplicidade, campo inativo legado, superadmin com filtro de escola e textos longos.
- [ ] T034 Executar o QA da seção 9 de `specs/045-matriz-campos-experiencia/quickstart.md` na tela de Auditoria, confirmando usuário, escola, data/hora, módulo `Matrizes Curriculares`, operação, nome do campo/matriz e diff ou resumo coerente.
- [x] T035 [P] Atualizar `AGENTS.md` com o resumo da feature 045 (migration, catálogo por escola/ano, matriz polimórfica, objetivos por etapa, replicação e validações) após a implementação validada.

**Checkpoint**: Migration aplicada, build/lint/typecheck verdes, QA manual e auditoria aprovados.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sem dependências; T001 e T002 podem rodar em paralelo.
- **Foundational (Phase 2)**: depende de Setup e bloqueia todas as histórias; T003 e T004 podem rodar em paralelo, T005 depende de T004.
- **US1 (Phase 3)**: depende da Phase 2.
- **US2 (Phase 4)**: depende da Phase 2; o teste completo depende do catálogo da US1.
- **US3 (Phase 5)**: depende de US1 e US2.
- **US4 (Phase 6)**: depende de US3.
- **US5 (Phase 7)**: depende de US3.
- **US6 (Phase 8)**: depende da Phase 2 e deve ser verificada após US2/US3 para comprovar a não regressão.
- **Polish (Phase 9)**: depende das histórias desejadas; T026 deve preceder T030–T034, e T027–T029 devem passar antes do QA final.

### User Story Dependencies

- **US1 (P1)**: independente após a fundação; entrega o catálogo.
- **US2 (P1)**: independente para a ramificação visual, mas usa o catálogo da US1 para o teste ponta a ponta.
- **US3 (P1)**: depende de US1 (catálogo ativo) e US2 (modo Infantil do modal).
- **US4 (P2)**: depende de US3; replica o que já pode ser criado.
- **US5 (P3)**: depende de US3; edita/remove itens existentes.
- **US6 (P3)**: pode ser validada após a fundação, mas deve ser rechecada após US2/US3/US5 por compartilhar `MatrizForm.tsx` e `TabMatrizes.tsx`.

### Within Each User Story

- Backend (`src/lib/actions/matrizes.ts`) antes da integração de UI que depende da assinatura final.
- Estados/selects do modal antes das validações de salvamento.
- Criação antes de replicação/edição.
- Auditoria implementada junto de cada operação, não em etapa separada.
- QA manual após `tsc`, lint e build.

### Parallel Opportunities

- T001 + T002 (baseline).
- T003 + T004 (migration e helper neutro).
- T027 + T028 + T035 após a implementação (typecheck, lint e documentação).
- Não paralelizar tarefas que alteram `src/lib/actions/matrizes.ts`, `MatrizForm.tsx` ou `TabMatrizes.tsx` no mesmo momento.

---

## Parallel Example: Foundational

```text
Task: "T003 Criar supabase-migrations/patch_matriz_campos_experiencia.sql"
Task: "T004 Criar src/lib/campos-experiencia.ts"
```

## Parallel Example: Final Validation

```text
Task: "T027 Executar npx tsc --noEmit"
Task: "T028 Executar npx eslint nos arquivos alterados"
Task: "T035 Atualizar AGENTS.md com o resumo da feature 045"
```

---

## Implementation Strategy

### MVP First (US1 + US2 + US3)

1. Concluir Setup + Foundational.
2. Concluir US1 (catálogo por escola/ano).
3. Concluir US2 (ramificação da matriz e rótulos).
4. Concluir US3 (inclusão de campo com cargas e objetivos).
5. **STOP e VALIDAR** o fluxo mínimo: catálogo configurado → matriz Infantil → campo salvo com carga e objetivos.
6. Demonstrar o MVP antes de avançar para replicação e edição.

US1 isolada não é um MVP demonstrável ao usuário final; as três histórias P1 juntas formam o incremento mínimo completo.

### Incremental Delivery

1. US1: catálogo configurável e isolado por ano.
2. US2: matriz Infantil sem disciplinas e com vocabulário correto.
3. US3: inclusão completa de Campo de Experiência.
4. US4: replicação entre períodos.
5. US5: edição, remoção e auditoria.
6. US6: confirmação de regressão zero em outras etapas.
7. Polish: migration aplicada, typecheck/lint/build e QA completo.

### Parallel Team Strategy

1. Uma pessoa conclui Setup + Foundational.
2. Após a fundação, o backend e a UI podem ser divididos somente quando as assinaturas de `src/lib/actions/matrizes.ts` estiverem estabilizadas; caso contrário, mantenha sequencial para evitar conflitos de arquivo.
3. QA manual pode ser dividido por cenários após T026 e T029, usando fixtures separadas por escola/ano.

---

## Notes

- `[P]` indica arquivos diferentes e ausência de dependência pendente.
- Não há tarefas de teste automatizado porque a spec não as solicitou.
- Toda operação de catálogo/item deve registrar auditoria com usuário, escola, data/hora, operação e nome.
- A migration deve ser aplicada manualmente no SQL Editor; não há CLI Supabase no fluxo do projeto.
- Não alterar `bncc_campos_experiencia`, `/bncc/campos-experiencia`, Diário, Indicadores, Plano de Ensino, Relatórios, Censo ou documentos oficiais.
- Manter a semântica atual das colunas `carga_horaria_*_minutos`; não converter dados nesta feature.
