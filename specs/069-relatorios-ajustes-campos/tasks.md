---
description: "Task list for feature 069-relatorios-ajustes-campos"
---

# Tasks: Ajustes de Campos, Colunas e Agrupamento nos Relatórios Customizados

**Input**: Design documents from `/specs/069-relatorios-ajustes-campos/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/, quickstart.md

**Tests**: Não há testes automatizados solicitados na spec (projeto sem suíte automatizada). A verificação usa `tsc`, `eslint`, `next build`, smoke Node dos módulos puros e QA manual do `quickstart.md`.

**Organization**: Tarefas agrupadas por história de usuário para permitir implementação e validação independentes.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Pode rodar em paralelo (arquivos diferentes, sem dependência de tarefa incompleta)
- **[Story]**: História de usuário correspondente (US1, US2, US3, US4)
- Caminhos exatos de arquivo incluídos nas descrições

## Path Conventions

- Projeto único Next.js: `src/`, `supabase-migrations/`, `specs/069-relatorios-ajustes-campos/`
- Módulos puros de relatórios: `src/lib/relatorios/`
- Server Actions: `src/lib/actions/`
- Componentes do construtor: `src/components/documentos/relatorios/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Confirmar baseline e pré-requisitos de ambiente antes de alterar código/schema.

- [X] T001 Executar baseline de verificação e registrar eventuais achados pré-existentes: `npx tsc --noEmit`, `npx eslint src/lib/relatorios src/components/documentos/relatorios src/lib/actions/relatorios.ts src/app/\(app\)/gestao-turmas/turmas/page.tsx src/lib/actions/turmas.ts src/lib/actions/dashboard.ts src/lib/actions/censo-regras.ts src/lib/actions/rematriculas.ts` e `npx next build` (ver `specs/069-relatorios-ajustes-campos/quickstart.md`, seção "Comandos de verificação automática").
- [X] T002 [P] Confirmar via SQL Editor que a migration base `supabase-migrations/relatorios_customizados.sql` está aplicada (tabela `public.relatorios_preferencias` e views `public.relatorios_vw_matriculas`, `relatorios_vw_turmas`, `relatorios_vw_profissionais`, `relatorios_vw_responsaveis` existem) antes de criar o patch.

**Checkpoint**: Ambiente e baseline conhecidos.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Schema/migration, tipos, compatibilidade, validação, persistência de preferências e consulta base compartilhados por US1 e US3.

**⚠️ CRITICAL**: Nenhuma história pode ser considerada concluída sem esta fase.

- [X] T003 Criar `supabase-migrations/patch_relatorios_ajustes.sql` (idempotente) contendo: (a) `ALTER TABLE public.relatorios_preferencias ADD COLUMN IF NOT EXISTS exibir_coluna_agrupamento BOOLEAN NOT NULL DEFAULT FALSE` + `COMMENT ON COLUMN`; (b) `CREATE OR REPLACE VIEW` com colunas acrescentadas ao final, mantendo as existentes e reaplicando `security_invoker`/`REVOKE`/`GRANT` para `service_role`:
  - `relatorios_vw_matriculas`: `a.telefone_secundario AS aluno_telefone_secundario`; `CASE WHEN COALESCE(t.fechada,false) THEN 'fechada' ELSE 'ativa' END AS turma_situacao`; `m.subetapa_id AS subetapa_id`; `sb.nome AS subetapa_nome` com `LEFT JOIN public.academico_subetapas sb ON sb.id = m.subetapa_id`;
  - `relatorios_vw_turmas`: `turma_situacao` (mesmo CASE) e `subetapas_nomes` via `string_agg(sb.nome, ', ' ORDER BY sb.nome)` filtrando `sb.id = ANY(COALESCE(t.multietapa_subetapas_ids, '{}'::uuid[]))`;
  - `relatorios_vw_profissionais`: `p.telefone_secundario AS pessoa_telefone_secundario`;
  - `relatorios_vw_responsaveis`: incluir `m.subetapa_id` no `LATERAL mr` e acrescentar `subetapa_id`, `subetapa_nome` com `LEFT JOIN public.academico_subetapas sbr ON sbr.id = mr.subetapa_id`.
- [X] T004 Atualizar `src/lib/relatorios/tipos.ts`: adicionar `exibirColunaAgrupamento: boolean` em `ConfigRelatorio`, retorná-lo como `false` em `configInicial()` e adicionar `'dias_funcionamento'` à união `FormatoCampo`.
- [X] T005 Criar `src/lib/relatorios/compatibilidade.ts` (módulo puro) com `ALIASES_POR_ENTIDADE` (`alunos_matriculados`: `aluno_telefone_celular→aluno_telefone_secundario`, `turma_ativa→turma_situacao`, `matricula_ativa→null`; `turmas`: `turma_ativa→turma_situacao`, `turma_fechada→turma_situacao`; `profissionais`: `pessoa_telefone_celular→pessoa_telefone_secundario`, `pessoa_telefone_fixo→null`) e `sanitizarConfigRelatorio(entidadeId, config)` aplicando aliases/descarte/deduplicação em filtros, colunas, ordenação e agrupamento + default `exibirColunaAgrupamento=false`, conforme `contracts/preferencias-compatibilidade.md`.
- [X] T006 [P] Atualizar `src/lib/relatorios/validacao.ts`: remover a exigência de `config.agrupamento` estar em `config.colunas`; manter validação de existência do campo no catálogo e `campo.agrupar === true`; manter ordenação restrita às colunas selecionadas e demais regras.
- [X] T007 Atualizar `src/lib/actions/relatorios.ts`: incluir `exibir_coluna_agrupamento` em `PreferenciaRow`, `PreferenciaSnapshot`, `SELECT_PREFERENCIA`, `configDaPreferencia`, payloads de `salvarPreferenciaRelatorio`/`atualizarPreferenciaRelatorio` e snapshots de auditoria; aplicar `sanitizarConfigRelatorio` na leitura (`configDaPreferencia`); retornar `exibirColunaAgrupamento: config.exibirColunaAgrupamento === true` em `validarConfigParaExecucao` e `validarConfigParaPreferencia`.
- [X] T008 Atualizar `src/lib/relatorios/consulta-server.ts` (parte base de agrupamento): adicionar `exibirColunaAgrupamento` em `ConfigResolvida`; em `formatarLinhas`, incluir `linha[grupo.id]` formatado quando o grupo não estiver nas colunas; em `consultarPrevisualizacao`, retornar `colunas` somente com as colunas visíveis (removendo o campo de agrupamento quando `!exibirColunaAgrupamento` e houver grupo), mantendo `linhas`, `agrupamento` e `contagensGrupo` coerentes.

**Checkpoint**: Migration, tipos, validação, persistência e consulta base prontos; US1/US2/US3/US4 podem iniciar.

---

## Phase 3: User Story 1 - Campos das entidades coerentes com os cadastros (Priority: P1) 🎯 MVP

**Goal**: Catálogo/views/formatação alinhados aos cadastros: telefones corretos, Subetapa/Subetapas, Situação da Turma Ativa/Fechada, sem matrícula/turma ativa, formatação de Turnos/Dias, Ocorrências somente Positiva/Negativa.

**Independent Test**: Validar pelo construtor (e quickstart §§2–7) que Alunos Matriculados/Turmas/Profissionais/Responsáveis exibem/filtram os campos corretos, Subetapa cascateia com Etapa/Ano, Turnos e Dias saem formatados e Ocorrências só mostra Positiva/Negativa.

### Implementation for User Story 1

- [X] T009 [P] [US1] Atualizar `src/lib/relatorios/catalogo.ts`: adicionar `'subetapas'` em `FonteOpcoesDinamica`; criar helper `campoSubetapa()`; em `MATRICULAS` trocar `aluno_telefone_celular` por `aluno_telefone_secundario` ("Telefone Secundário"), remover `matricula_ativa` e `turma_ativa`, adicionar `turma_situacao` ("Situação da Turma" enum Ativa/Fechada) e `campoSubetapa()`; em `TURMAS` remover `turma_ativa`/`turma_fechada`, adicionar `turma_situacao` e `subetapas_nomes` ("Subetapas", grupo etapa), aplicar formato `dias_funcionamento` em `turma_dias_funcionamento`; em `PROFISSIONAIS` remover `pessoa_telefone_celular`/`pessoa_telefone_fixo` e adicionar `pessoa_telefone_secundario` mantendo WhatsApp; em `RESPONSAVEIS` adicionar `campoSubetapa()` mantendo telefones Celular/Fixo/WhatsApp; não alterar Ocorrências/Uniformes/Mensalidades.
- [X] T010 [P] [US1] Atualizar `src/lib/relatorios/formato.ts`: adicionar `TURMA_SITUACAO_LABEL = { ativa: 'Ativa', fechada: 'Fechada' }` em `ENUM_LABELS` (`chave turma_situacao`); corrigir `formato === 'turnos'` para preservar arrays brutos/objetos (parsear JSON string sem `String(item)`) antes de chamar `nomesTurnos`; implementar `formato === 'dias_funcionamento'` normalizando via `normalizarDiaHorario`/`DIAS_HORARIO` (`@/lib/turma-horarios`) com fallback para itens desconhecidos e `—` quando vazio; manter `TIPO_OCORRENCIA_LABEL` apenas com `positiva`/`negativa`.
- [X] T011 [US1] Atualizar `src/lib/relatorios/consulta-server.ts`: implementar a fonte `'subetapas'` em `consultarOpcoesDinamicas` (buscar `academico_etapas_ensino` por `school_id`, aplicar dependências `ano_letivo` e `etapa` via `valoresPorFiltroDeDependencia`, buscar `academico_subetapas` das etapas permitidas e ordenar com `ordenarEfiltrarOpcoes`) e em `buscarOpcoesPorIds` (validar que a subetapa pertence a etapa da escola), conforme `contracts/catalogo-campos.md` §5.

**Checkpoint**: US1 completa e testável independentemente (quickstart §§1–7).

---

## Phase 4: User Story 2 - Reordenar colunas arrastando e soltando (Priority: P1)

**Goal**: Reordenar colunas selecionadas por drag-and-drop em um gesto (mouse e toque), mantendo setas ↑/↓ e X acessíveis.

**Independent Test**: Com 5 colunas, arrastar a penúltima para a 2ª posição pela alça em mouse e em toque; conferir ordem na lista/preview/PDF e setas/teclado funcionando (quickstart §9).

### Implementation for User Story 2

- [X] T012 [US2] Implementar drag-and-drop por Pointer Events em `src/components/documentos/relatorios/colunas-card.tsx`: alça `GripVertical` com `onPointerDown`/`setPointerCapture`/`touch-none select-none`, cálculo do índice de destino por `pointermove` usando refs/rects dos `<li>`, estado visual do item arrastado e indicador de posição de inserção com tokens oficiais, commit no `pointerup` via `onChange` reordenando a lista `selecionadas` (cancelar/`pointercancel`/mesmo índice não altera; não iniciar quando `disabled`).
- [X] T013 [US2] Finalizar acessibilidade e controles em `src/components/documentos/relatorios/colunas-card.tsx`: manter setas ↑/↓ focáveis com `aria-label` e limites/`disabled`, botão X removendo sem afetar seleção, alça com rótulo acessível, textos de apoio atualizados (arrastar ou usar setas) e layout/áreas de toque consistentes em 360px e dark mode.

**Checkpoint**: US2 completa e testável independentemente (quickstart §9).

---

## Phase 5: User Story 3 - Agrupar sem duplicar a coluna do agrupamento no detalhe (Priority: P1)

**Goal**: Permitir agrupar por qualquer campo agrupável (mesmo sem ser coluna), ocultando a coluna agrupada no detalhe por padrão e exibindo-a só quando o usuário marcar a opção (persistida na preferência), em preview e PDF.

**Independent Test**: Em Alunos Matriculados marcar só Aluno e Data de Nascimento, agrupar por Turma e conferir preview/PDF sem coluna Turma no detalhe; marcar o checkbox e conferir a coluna reaparecendo; salvar/usar preferência (quickstart §8).

### Implementation for User Story 3

- [X] T014 [P] [US3] Atualizar `src/components/documentos/relatorios/ordenacao-card.tsx`: adicionar props `exibirColunaAgrupamento` e `onChangeExibirColunaAgrupamento`; listar em "Agrupar por" todos os `entidade.campos.filter(c => c.agrupar)` (além de "Nenhum"), mantendo "Ordenar por" restrito às colunas selecionadas; exibir `Checkbox` + `Label` "Exibir a coluna do agrupamento nos detalhes" quando houver agrupamento, controlado e desabilitado quando `disabled`; atualizar textos de apoio.
- [X] T015 [P] [US3] Atualizar `src/components/documentos/relatorios/relatorios-builder.tsx`: incluir `exibirColunaAgrupamento` em `clonarConfig` e `signature`; ajustar `handleColunasChange` para não limpar `agrupamento` ao remover coluna (continuar limpando `ordenacao`); passar as novas props ao `OrdenacaoCard`; calcular o aviso de PDF denso (>12) pela quantidade de colunas exibidas (descontando a coluna do grupo quando oculta); manter `configInicial()` com default `false`.
- [X] T016 [P] [US3] Atualizar `src/components/documentos/relatorios/preview-card.tsx`: suportar `preview.colunas` vazio (agrupamento oculto na única coluna selecionada) renderizando apenas cabeçalho/linhas de grupo com contagem e sem `<TableHeader>`/`LinhaTabela`; ajustar `GrupoLinhas` para `colSpan={Math.max(1, preview.colunas.length)}`; manter estados de loading/erro/vazio/paginação.
- [X] T017 [P] [US3] Atualizar `src/components/documentos/relatorios/relatorio-customizado-pdf.tsx`: suportar `colunas.length === 0` com agrupamento (resumo por grupo: sem cabeçalho de tabela nem `LinhaPdf`, apenas blocos de grupo com valor e contagem), guardando cálculos de pesos/dimensões quando não há colunas; manter funcionamento normal quando há colunas (incluindo coluna de grupo oculta, que só não é renderizada).
- [X] T018 [P] [US3] Atualizar `src/components/documentos/relatorios/exportar-relatorio-pdf.ts`: validar colunas selecionadas (`config.colunas.length > 0`) antes de abrir a nova guia; montar `colunasExibidas` removendo o campo de agrupamento quando `config.agrupamento` existe e `config.exibirColunaAgrupamento === false`; passar `colunasExibidas` ao `RelatorioCustomizadoPdf` mantendo `agrupamento` (campo/rótulo) e `linhas`.

**Checkpoint**: US3 completa e testável independentemente (quickstart §8).

---

## Phase 6: User Story 4 - Situação da turma com apenas dois estados no sistema (Priority: P3)

**Goal**: Listagem de Turmas e fluxos internos passam a considerar apenas Ativa/Fechada (sem "Inativa" e sem ação de toggle legada); coluna `turmas.ativo` permanece no banco sem ser filtro de negócio.

**Independent Test**: Na listagem, turma fechada mostra "Fechada", turma não fechada (inclusive `ativo=false` legado) mostra "Ativa"; não existe ação de ativar/inativar; Censo/Dashboard/Rematrícula continuam funcionando (quickstart §10).

### Implementation for User Story 4

- [X] T019 [P] [US4] Atualizar `src/app/(app)/gestao-turmas/turmas/page.tsx`: exibir badge `Fechada` quando `t.fechada` e `Ativa` caso contrário (remover ramo "Inativa"); remover import de `toggleTurmaAtiva` e o handler `handleToggleAtiva` (código morto).
- [X] T020 [P] [US4] Remover a action morta `toggleTurmaAtiva` de `src/lib/actions/turmas.ts` (confirmar que não há outros consumidores no repositório).
- [X] T021 [P] [US4] Remover o filtro legado `.eq('turmas.ativo', true)` de `buscarTurmasSemProfessor` em `src/lib/actions/dashboard.ts`.
- [X] T022 [P] [US4] Remover os filtros legados `.eq('turmas.ativo', true)` de `validarVinculosAluno` e `validarHorariosCoincidentes` em `src/lib/actions/censo-regras.ts`.
- [X] T023 [P] [US4] Remover a checagem legada `turma.ativo !== true` da validação de turma de destino em `src/lib/actions/rematriculas.ts`.

**Checkpoint**: US4 completa e testável independentemente (quickstart §§10 e 12).

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Verificação integrada, documentação e QA final.

- [X] T024 [P] Revisar o repositório com grep por referências residuais indevidas (`toggleTurmaAtiva`, `turma_ativa`/`turma_fechada` como campos de relatório, `turmas.ativo` em filtros de negócio, labels `disciplinar`/`pedagogica` em relatórios, `matricula_ativa`/`aluno_telefone_celular`/`pessoa_telefone_celular`/`pessoa_telefone_fixo` no catálogo) e corrigir resíduos encontrados; atualizar comentários/documentação impactados se necessário.
- [X] T025 [P] Executar smoke Node dos módulos puros (sem banco) verificando: `formatarValorCampo` para turnos (objetos e strings) e dias de funcionamento (rótulos/chaves/vazio); `validarConfigRelatorio` aceitando agrupamento fora de colunas e rejeitando campo não agrupável; `sanitizarConfigRelatorio` com preferências legadas (aliases/descarte/deduplicação/flag default false); filtro de colunas visíveis; resultados conforme `specs/069-relatorios-ajustes-campos/quickstart.md`.
- [X] T026 Executar `npx tsc --noEmit`, `npx eslint` nos arquivos novos/alterados e `npx next build`, garantindo zero erros nos arquivos de relatórios e nenhuma nova dependência/rota (baseline pré-existente de `any`/`set-state-in-effect` em `page.tsx`/`turmas.ts`/`censo-regras.ts`/`rematriculas.ts` mantido).
- [ ] T027 Aplicar `supabase-migrations/patch_relatorios_ajustes.sql` no ambiente de teste via SQL Editor e executar o QA manual completo de `specs/069-relatorios-ajustes-campos/quickstart.md` (cenários 1–12, incluindo mobile 360px, dark mode, preferências antigas, preview/PDF, Turmas/Censo/Dashboard/Rematrícula); corrigir achados e registrar evidências. **(pendente de ambiente)**
- [X] T028 Atualizar o resumo do projeto em `AGENTS.md` (bloco `project-summary`) com o resultado da spec 069 (arquivos, migration aplicada, verificações e pendências de ambiente), mantendo o bloco `SPECKIT` apontando para `specs/069-relatorios-ajustes-campos/plan.md`.

**Checkpoint**: Entrega validada e documentada.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (T001–T002)**: sem dependências; T001/T002 podem rodar em paralelo.
- **Foundational (T003–T008)**: depende de Setup; T003/T004/T006 podem ser iniciados em paralelo; T005 depende de T004; T007 depende de T003/T004/T005; T008 depende de T004. Bloqueia todas as histórias.
- **US1 (T009–T011)**: depende de Foundational; T009 e T010 podem rodar em paralelo; T011 depende de T008 e T009 (mesmo arquivo de T008, execução sequencial).
- **US2 (T012–T013)**: depende de Foundational; T013 depende de T012 (mesmo arquivo).
- **US3 (T014–T018)**: depende de Foundational; T014–T018 são arquivos diferentes e podem rodar em paralelo; integração final com contratos de props builder/ordenacao-card.
- **US4 (T019–T023)**: depende de Foundational; todos em arquivos diferentes e paralelos.
- **Polish (T024–T028)**: T024/T025/T026 após todas as histórias; T027 após T003/T026 e migration aplicada; T028 após T027.

### User Story Dependencies

- **US1**: independente das demais histórias; necessita da migration/Foundational. Entrega MVP.
- **US2**: independente de US1/US3/US4; apenas `colunas-card.tsx`.
- **US3**: independente de US2/US4; depende de Foundational (tipos, validação, actions, consulta-server) e usa os campos de US1 apenas para QA integrado (pode ser validada com qualquer entidade/campo agrupável).
- **US4**: independente de US1/US2/US3 (usa `turmas.fechada` já existente); a coluna `turma_situacao` das views vem da migration Foundational/US1.

### Parallel Opportunities

- Setup: T001 ∥ T002.
- Foundational: T003 ∥ T004 ∥ T006 (após T004: T005/T008; após T003+T005: T007).
- US1: T009 ∥ T010; depois T011.
- US2: T012 → T013 (sequencial, mesmo arquivo).
- US3: T014 ∥ T015 ∥ T016 ∥ T017 ∥ T018.
- US4: T019 ∥ T020 ∥ T021 ∥ T022 ∥ T023.
- Polish: T024 ∥ T025 ∥ T026; depois T027 → T028.

---

## Parallel Example: Foundational

```text
Task T003: Criar migration patch_relatorios_ajustes.sql (views + coluna preferência)
Task T004: Atualizar tipos.ts (ConfigRelatorio.exibirColunaAgrupamento + FormatoCampo)
Task T006: Atualizar validacao.ts (agrupamento fora das colunas)
```

## Parallel Example: User Story 3

```text
Task T014: ordenacao-card.tsx (todos os campos agrupáveis + checkbox)
Task T015: relatorios-builder.tsx (estado/signature/avisos, não limpar agrupamento)
Task T016: preview-card.tsx (grupo sem coluna + zero colunas visíveis)
Task T017: relatorio-customizado-pdf.tsx (mesmo tratamento PDF)
Task T018: exportar-relatorio-pdf.ts (filtrar colunas exibidas)
```

## Parallel Example: User Story 4

```text
Task T019: page.tsx listagem de turmas (Ativa/Fechada)
Task T020: actions/turmas.ts (remover ação morta)
Task T021: actions/dashboard.ts (remover filtro legado)
Task T022: actions/censo-regras.ts (remover filtros legados)
Task T023: actions/rematriculas.ts (remover checagem legada)
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Concluir Setup (T001–T002) e Foundational (T003–T008).
2. Concluir US1 (T009–T011).
3. **PARAR E VALIDAR**: aplicar a migration e executar quickstart §§1–7; US1 entrega catálogo/campos/formatos corretos.
4. Prosseguir incrementalmente com US2, US3 e US4.

### Incremental Delivery

1. Foundational → base técnica pronta.
2. US2 (drag-and-drop) → ganho imediato de usabilidade independente de US1.
3. US3 (agrupamento sem duplicação) → avanço principal de relatórios por turma/etapa.
4. US4 (limpeza de situação de turma) → consistência do sistema.
5. Polish (smoke, build, QA manual, documentação).

### Parallel Team Strategy

Com mais de um desenvolvedor:
1. Time conclui Setup + Foundational.
2. Após Foundational: Dev A = US1; Dev B = US2; Dev C = US3; Dev D = US4 (arquivos disjuntos, exceto US1/T011 que sequencia T008 em `consulta-server.ts`).
3. Integração e QA final em Polish.

---

## Notes

- [P] = arquivos diferentes e sem dependência de tarefa incompleta.
- Testes automatizados não foram solicitados; verificação por build/type/lint, smoke de helpers puros e quickstart manual.
- Migration deve ser aplicada via SQL Editor (sem CLI Supabase) antes do QA manual; é idempotente.
- Não dropar `turmas.ativo` nem remover colunas legadas das views nesta entrega.
- Não introduzir novas dependências npm, novas rotas ou novos recursos de permissão.
