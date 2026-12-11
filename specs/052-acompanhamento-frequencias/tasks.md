# Tasks: Acompanhamento de Frequências — Consulta por Turma e por Aluno

**Input**: Design documents from `specs/052-acompanhamento-frequencias/`

**Prerequisites**: [plan.md](./plan.md) (required), [spec.md](./spec.md) (required), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: A spec não solicita TDD e o projeto não possui suíte automatizada. Não há tasks de teste automatizado; a verificação é feita por `tsc`, eslint, `next build` e pelos cenários do [quickstart.md](./quickstart.md).

**Organization**: Tasks agrupadas por história de usuário (US1–US4), com fases de setup, fundação e polimento. Cada história entrega um incremento testável.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: pode rodar em paralelo (arquivos diferentes, sem dependência de task incompleta)
- **[Story]**: US1, US2, US3 ou US4
- Todos os caminhos são relativos à raiz do repositório

## Path Conventions

Projeto único Next.js: `src/`, `supabase-migrations/` e `specs/` na raiz.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Criar o seed de permissão e os formatadores compartilhados.

- [X] T001 Criar `supabase-migrations/patch_recurso_acompanhamento_frequencias.sql` com o `INSERT ... ON CONFLICT DO NOTHING` do recurso `gestao-academica.acompanhamento-frequencias` (nome "Acompanhamento de Frequências", módulo "Gestão Acadêmica"); não conceder permissão automática.
- [X] T002 [P] Criar `src/components/acompanhamento-frequencias/format.ts` com `SEM_REGISTROS = 'Sem registros'`, `fmtPercentual(valor: number | null)` (inteiro + `%` ou "Sem registros"), `fmtInt(valor: number)` (`Intl.NumberFormat('pt-BR')`) e `rotuloLancamentos(criterio)` ("Aulas lançadas" / "Dias lançados").

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Motor de agregação, actions base, módulo/rota, filtros e shell da página. Deve estar completo antes das histórias.

**⚠️ CRITICAL**: Nenhuma história pode começar antes desta fase.

- [X] T003 Estender `src/lib/frequencia-calculo.ts`: adicionar `faltasJustificadas` a `FrequenciaAcumulada` e contabilizar `classificacao.justificada`; adicionar 4º parâmetro opcional `janela?: { inicio?: string | null; fim?: string | null }` em `acumularRegistrosFrequencia`, filtrando pela data (`data_aula` em `por_aula`, `dia_letivo` em `por_dia`) sem alterar chamadas existentes.
- [X] T004 Criar `src/lib/acompanhamento-frequencia.ts` (neutro, sem `'use server'`) com os tipos `MesRef`, `Janela`, `TotaisFrequencia`, `LinhaDisciplina`, `LinhaMes`, `LinhaTurma`, `AcompanhamentoAluno`, `AcompanhamentoTurma`; implementar `listarMesesAnoLetivo(dataInicio, dataTermino)`, `recorteDoMes(chave, anoLetivo)`, `intersectarJanelas`, `dentroDaJanela`, `montarTotais(registros, criterio, horariosAtivos, janela)`, `agruparPorMes`, `agruparPorDisciplina` e `montarLinhaTurma`, usando exclusivamente `acumularRegistrosFrequencia`/`classificarRegistroFrequencia`.
- [X] T005 Criar `src/lib/actions/acompanhamento-frequencias.ts` com `'use server'`, `RECURSO = 'gestao-academica.acompanhamento-frequencias'`, `validarPermRead(pessoaId)` (obrigatório, `validarPermissaoServer`), `carregarTurmaEscopo(turmaId, schoolId, anoLetivoId)`, `buscarTodasAsPaginas` (loop `.range()` de 1.000 em 1.000, `order('id')`), `listarTurmasAcompanhamento(schoolId, anoLetivoId, pessoaId)` e `listarAlunosAcompanhamento(turmaId, schoolId, pessoaId)` (todas as matrículas, dedupe por aluno preferindo `Ativo`, nomes/CPF de `people`, ordem alfabética).
- [X] T006 [P] Adicionar `TAB_MODULES['acompanhamento-frequencias']`, import da página, entrada em `MODULES` (título "Acompanhamento de Frequências", ícone `Activity`) e rota `exact('/gestao-academica/acompanhamento-frequencias')` em `src/lib/tab-routes.tsx`.
- [X] T007 [P] Adicionar o item "Acompanhamento de Frequências" no submenu Gestão Acadêmica em `src/lib/navegacao.tsx` (após "Faltas Justificadas"), com `acesso: { tipo: 'anyOf', recursos: ['gestao-academica.acompanhamento-frequencias'] }`, `module` correspondente e inclusão do recurso na lista `acesso.recursos` do grupo.
- [X] T008 Criar `src/app/(app)/gestao-academica/acompanhamento-frequencias/page.tsx` como client component que lê `schoolId` de `useAuth()` e renderiza `<PageContainer maxWidth="dashboard">` + `<AcompanhamentoPageClient schoolId={schoolId} />`.
- [X] T009 [P] Criar `src/components/acompanhamento-frequencias/acompanhamento-filtros.tsx` com `PageSection variant="compact" title="Filtros"` e grid `1 / sm:2 / lg:4`: Unidade Escolar (somente superadmin, auto-seleção quando há 1 escola), Ano Letivo (pré-seleciona `status === 'ativo'`), Turma (somente com ano/escola) e slot para o filtro de aluno; placeholders e `aria-label`; limpar turma/aluno/mês ao trocar escola/ano e aluno/mês ao trocar turma.
- [X] T010 [P] Criar `src/components/acompanhamento-frequencias/filtro-aluno.tsx` com `Popover` + `Command`: busca local por nome/CPF (normaliza dígitos do CPF), lista de alunos da turma, avatar de iniciais, estado "Nenhum aluno encontrado", botão "Limpar" e retorno `null` para "Todos os alunos"; área de toque ≥ 44 px no celular.
- [X] T011 Criar `src/components/acompanhamento-frequencias/acompanhamento-page-client.tsx` com guarda de `usePermissoes` (`visualizar`), estado de `escolaOperacional` (superadmin × escola do contexto), carregamento de anos via `getAnosLetivos`, turmas via `listarTurmasAcompanhamento`, alunos via `listarAlunosAcompanhamento`, `pessoaId` (`pessoaPerm || pessoaAuth`), estados `sem_escola`/`sem_turma`/`sem_alunos`, skeleton inicial e `toast.error`; renderizar `PageHeader`, `AcompanhamentoFiltros` e o card `PageSection variant="flush" title="Acompanhamento"` com o filtro Mês em `actions` e um placeholder para a visão da turma/individual.

**Checkpoint**: Fundação pronta — motor, actions base, navegação, rota, filtros e shell funcionando sem dados de acompanhamento.

---

## Phase 3: User Story 1 - Consulta individual do aluno em turma de Aula Dada (Priority: P1) 🎯 MVP

**Goal**: Com aluno selecionado em turma `por_aula`, exibir Resumo, Por disciplina (com total) e Por mês, com filtro Mês afetando apenas o bloco Por disciplina.

**Independent Test**: Selecionar um aluno com lançamentos em duas disciplinas e dois meses; conferir o exemplo 20/15/2/2/1 (17 presenças, 3 faltas, 4 justificadas, 85%), a igualdade do total do bloco com o Resumo em "Ano inteiro" e a mudança apenas do bloco Por disciplina ao escolher um mês.

### Implementation for User Story 1

- [X] T012 [P] [US1] Implementar `getAcompanhamentoAluno(input)` em `src/lib/actions/acompanhamento-frequencias.ts`: resolver critério via `getMetodoAvaliacaoDaTurma`, carregar matrícula do aluno (janela), frequências do aluno no ano (paginadas), horários ativos em `por_aula`, disciplinas da turma (mapear item de matriz → disciplina, dedupe, fallback de campo de experiência e "Sem disciplina"); calcular `resumo` (ano), `porMes` (ano), `porDisciplina`/`totalDisciplinas` (mês ou ano) e `turmaSemRegistrosNoAno` via contagem da turma; retornar `AcompanhamentoAluno` e erros do contrato.
- [X] T013 [P] [US1] Criar `src/components/acompanhamento-frequencias/resumo-aluno.tsx`: percentual em destaque (`text-[36px] font-bold tabular-nums`), quatro métricas (lançamentos, presenças, faltas, faltas justificadas), "Sem registros" quando `percentual = null`, tooltip da regra e `aria-live="polite"`.
- [X] T014 [P] [US1] Criar `src/components/acompanhamento-frequencias/tabela-disciplinas.tsx`: tabela desktop (Disciplina, Aulas lançadas, Presenças, Faltas, Faltas justificadas, %) com linha de total em `bg-muted/40 font-semibold`, "Sem registros" por disciplina, linha "Sem disciplina" quando existir; cartões em `<md`; props `linhas`, `total`, `criterio`, `rotuloMes`.
- [X] T015 [P] [US1] Criar `src/components/acompanhamento-frequencias/tabela-meses.tsx`: tabela desktop e cartões em `<md` com uma linha por mês (`MesRef.label`), coluna "Aulas lançadas"/"Dias lançados", presenças, faltas, justificadas e %; "Sem registros" nos meses sem lançamentos; não reage ao filtro Mês.
- [X] T016 [US1] Integrar a visão individual em `src/components/acompanhamento-frequencias/acompanhamento-page-client.tsx`: ao selecionar aluno, chamar `getAcompanhamentoAluno` com `mes`; renderizar `ResumoAluno`, `TabelaDisciplinas` e `TabelaMeses` dentro do card; atualizar o filtro Mês no `actions`; preservar dados anteriores durante a troca; recarregar ao trocar aluno/mês.
- [X] T017 [US1] Tratar estados da visão individual em `src/components/acompanhamento-frequencias/acompanhamento-page-client.tsx`: `turmaSemRegistrosNoAno` exibe a mensagem "Ainda não há registros de frequência para esta turma neste ano letivo."; aluno sem lançamentos exibe "Sem registros" nos blocos sem substituir o card; erro de consulta exibe `toast.error` + `EmptyState` com "Tentar novamente".

**Checkpoint**: US1 funcional e testável isoladamente com um aluno em turma `por_aula`.

---

## Phase 4: User Story 2 - Visão da turma e abertura da visão individual (Priority: P1)

**Goal**: Sem aluno selecionado, exibir uma tabela única da turma (nome, % total, faltas, faltas justificadas), paginada, com abertura do aluno pelo nome e preservação do recorte.

**Independent Test**: Abrir a tela sem aluno, conferir a tabela única e a paginação, clicar no nome de um aluno e confirmar que a visão individual corresponde à linha; limpar o filtro Aluno e confirmar o retorno à turma com o mesmo ano/turma/mês.

### Implementation for User Story 2

- [X] T018 [P] [US2] Implementar `getAcompanhamentoTurma(input)` em `src/lib/actions/acompanhamento-frequencias.ts`: carregar matrículas (dedupe/janela), frequências da turma no ano (paginadas), horários ativos em `por_aula`; calcular por aluno no recorte (`mes` ou ano) `percentual`/`faltas`/`faltasJustificadas` nulos quando não houver lançamentos; `semRegistrosNoAno` pelo ano; retornar `AcompanhamentoTurma` com linhas ordenadas por nome.
- [X] T019 [P] [US2] Criar `src/components/acompanhamento-frequencias/tabela-turma.tsx`: tabela desktop (Aluno, % total, Faltas, Faltas justificadas) com nome em `Button variant="link"` operável por teclado, cartões em `<md`, `<Pagination>` 10/página com contador, "Sem registros" por aluno, `title`/`truncate` em nomes longos.
- [X] T020 [US2] Integrar a visão da turma em `src/components/acompanhamento-frequencias/acompanhamento-page-client.tsx`: sem aluno, chamar `getAcompanhamentoTurma`; renderizar `TabelaTurma` no lugar dos blocos; clique no nome define o aluno e abre a visão individual; limpar o aluno restaura a turma preservando ano/turma/mês; aplicar o filtro Mês às colunas; estado de turma sem alunos; mensagem de turma sem registros.

**Checkpoint**: US1 e US2 funcionam independentemente e em conjunto.

---

## Phase 5: User Story 3 - Consulta em turma de Dia Letivo (Priority: P2)

**Goal**: Em turmas `por_dia`, exibir Resumo e Por mês com "Dias lançados", sem o bloco Por disciplina, mantendo as mesmas regras de "Sem registros".

**Independent Test**: Em uma turma de Dia Letivo com lançamentos em três meses, abrir um aluno e conferir Resumo + Por mês, a ausência do bloco Por disciplina e os meses sem lançamentos como "Sem registros"; repetir na visão da turma.

### Implementation for User Story 3

- [X] T021 [P] [US3] Ajustar `src/components/acompanhamento-frequencias/resumo-aluno.tsx` para receber `criterio` e rotular a métrica como "Dias lançados" em `por_dia` (e "Aulas lançadas" em `por_aula`).
- [X] T022 [P] [US3] Ajustar `src/components/acompanhamento-frequencias/tabela-meses.tsx` para usar "Dias lançados" em `por_dia`, mantendo a ordenação cronológica e "Sem registros".
- [X] T023 [US3] Em `src/components/acompanhamento-frequencias/acompanhamento-page-client.tsx`, condicionar a renderização de `TabelaDisciplinas` a `criterio === 'por_aula'` e garantir que o filtro Mês continue afetando apenas o bloco Por disciplina (ou as colunas da turma), nunca o Resumo/Por mês.
- [X] T024 [P] [US3] Garantir em `src/lib/actions/acompanhamento-frequencias.ts` que `getAcompanhamentoAluno` retorna `porDisciplina = []` e `totalDisciplinas = null` em `por_dia`, e que o recorte mensal usa `dia_letivo`; validar o fallback `por_dia` quando não houver método/matriz.

**Checkpoint**: Turmas de Dia Letivo funcionam com Resumo + Por mês, sem blocos indevidos.

---

## Phase 6: User Story 4 - Paridade dos percentuais com Diário e Dashboard (Priority: P2)

**Goal**: Fazer a aba Aluno do Diário usar o mesmo acumulador da nova tela e do Dashboard, eliminando divergências de janela da matrícula e horários inativos.

**Independent Test**: Para o mesmo aluno e recorte, comparar o percentual do Acompanhamento com o do Diário (aba Aluno) e com o do Dashboard, incluindo FJ abonada, FJ não abonada, horário inativo e aluno transferido.

### Implementation for User Story 4

- [X] T025 [US4] Refatorar `getFrequenciasAlunosTurma` em `src/lib/actions/diario-classe.ts` para usar `acumularRegistrosFrequencia` com a janela da matrícula (`data_matricula`…`data_saida`), horários ativos (`carregarHorariosAtivosPorQuadro`, grade + extras) e `justificativa_abonada`; manter a assinatura e o retorno `{ aluno_id, frequencia }`; deduplicar matrícula por aluno (preferir `Ativo`, depois maior `data_matricula`).
- [X] T026 [P] [US4] Revisar os consumidores do acumulador (`src/lib/actions/boletim.ts`, `src/lib/actions/dashboard.ts`, `src/lib/actions/rendimento.ts`, `src/lib/actions/fechamento-turma.ts`, `src/lib/actions/conselho-classe.ts`) e ajustar apenas o necessário para o novo campo `faltasJustificadas`/parâmetro opcional, sem alterar a regra de cálculo.
- [ ] T027 [US4] Executar a paridade do cenário 4.7 de `specs/052-acompanhamento-frequencias/quickstart.md`: comparar Diário × Acompanhamento × Dashboard para um aluno com FJ abonada, FJ não abonada, horário inativo e aluno transferido; registrar no relatório os casos corrigidos e eventuais diferenças esperadas.

**Checkpoint**: Percentuais coincidem entre as três telas para o mesmo aluno/recorte.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Responsividade, acessibilidade, estados, build e validação final.

- [X] T028 Fazer a passagem responsiva em `src/components/acompanhamento-frequencias/acompanhamento-page-client.tsx`, `acompanhamento-filtros.tsx`, `filtro-aluno.tsx`, `resumo-aluno.tsx`, `tabela-disciplinas.tsx`, `tabela-meses.tsx` e `tabela-turma.tsx` (320–1440 px): tabelas em `≥md`, cartões em `<md`, sem rolagem horizontal, áreas de toque ≥ 44 px, nomes truncados com `title`.
- [X] T029 Fazer a passagem de acessibilidade em `src/components/acompanhamento-frequencias/acompanhamento-page-client.tsx`, `acompanhamento-filtros.tsx`, `filtro-aluno.tsx`, `resumo-aluno.tsx`, `tabela-disciplinas.tsx`, `tabela-meses.tsx` e `tabela-turma.tsx`: `aria-label` nos selects, foco visível, nome do aluno por teclado, `aria-live` no percentual/estados, "Sem registros" como texto, tooltip acessível.
- [X] T030 Revisar estados de carregamento/erro/vazio em `src/components/acompanhamento-frequencias/acompanhamento-page-client.tsx`, `acompanhamento-filtros.tsx`, `filtro-aluno.tsx`, `tabela-turma.tsx` e `tabela-meses.tsx`: skeleton inicial, atualização preservando dados, `EmptyState` contextual e mensagens do domínio.
- [X] T031 [P] Rodar `npx tsc --noEmit` para os arquivos novos/alterados (`src/lib/acompanhamento-frequencia.ts`, `src/lib/frequencia-calculo.ts`, `src/lib/actions/acompanhamento-frequencias.ts`, `src/lib/actions/diario-classe.ts`, `src/lib/tab-routes.tsx`, `src/lib/navegacao.tsx`, `src/app/(app)/gestao-academica/acompanhamento-frequencias/page.tsx`, `src/components/acompanhamento-frequencias/`).
- [X] T032 [P] Rodar `npx eslint` nos mesmos caminhos de T031 e corrigir apenas os achados novos (não regredir o baseline).
- [X] T033 [P] Rodar `npx next build` e confirmar as rotas existentes + a nova rota definida em `src/app/(app)/gestao-academica/acompanhamento-frequencias/page.tsx`.
- [ ] T034 Executar os cenários 4.1–4.14 do [quickstart.md](./quickstart.md) (`specs/052-acompanhamento-frequencias/quickstart.md`), incluindo `tsc`/eslint/build e as consultas SQL de apoio; registrar resultados.
- [X] T035 [P] Atualizar `AGENTS.md` (bloco `<!-- BEGIN:project-summary -->`) com a feature 052: 1 migration, 0 novas deps, paridade, decisão da tabela única e resultados de verificação.
- [X] T036 Revisar `git diff` com foco em `supabase-migrations/`, `src/lib/`, `src/components/acompanhamento-frequencias/` e `src/app/(app)/gestao-academica/acompanhamento-frequencias/` para confirmar: nenhuma escrita em frequência, nenhum registro de auditoria novo, nenhuma migration além do seed, nenhum hex hardcoded e nenhuma dependência npm adicionada.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sem dependências.
- **Foundational (Phase 2)**: depende da Setup — **bloqueia todas as histórias**.
- **US1 (Phase 3, P1)**: depende da Phase 2; entrega o MVP.
- **US2 (Phase 4, P1)**: depende da Phase 2; reutiliza os componentes de US1 para abrir o aluno, mas a tabela da turma é construída em paralelo.
- **US3 (Phase 5, P2)**: depende de US1/US2 (rótulos e ausência do bloco).
- **US4 (Phase 6, P2)**: depende de US1/US2 e do acumulador estendido (T003).
- **Polish (Phase 7)**: depende de todas as histórias desejadas.

### User Story Dependencies

- **US1**: independente após a Phase 2.
- **US2**: independente após a Phase 2; o clique no nome usa a visão de US1 (integração).
- **US3**: depende de US1 (blocos) e US2 (tabela).
- **US4**: depende de US1/US2 para a comparação; a refatoração do Diário pode começar após T003.

### Within Each User Story

- Action/helper antes do componente que consome.
- Componentes antes da integração no page client.
- Estados e acessibilidade junto da integração.
- Verificação estática e manual ao final da história (polish).

### Parallel Opportunities

- Setup: T002 pode rodar junto de T001.
- Foundational: T006/T007 (arquivos diferentes), T009/T010 (arquivos diferentes).
- US1: T012, T013, T014 e T015 podem rodar em paralelo (actions e componentes distintos); T016/T017 são sequenciais no page client.
- US2: T018 e T019 podem rodar em paralelo; T020 depende dos dois.
- US3: T021 e T022 em paralelo; T023 depende deles; T024 é paralelo a T023.
- US4: T026 pode rodar em paralelo com T025 (arquivos diferentes); T027 depende de ambos.
- Polish: T031/T032/T033 em paralelo (somente leitura); T035 em paralelo com T034.

---

## Parallel Example: User Story 1

```bash
# Ação e componentes em arquivos distintos:
Task: "T012 Implementar getAcompanhamentoAluno em src/lib/actions/acompanhamento-frequencias.ts"
Task: "T013 Criar src/components/acompanhamento-frequencias/resumo-aluno.tsx"
Task: "T014 Criar src/components/acompanhamento-frequencias/tabela-disciplinas.tsx"
Task: "T015 Criar src/components/acompanhamento-frequencias/tabela-meses.tsx"
```

## Parallel Example: User Story 2

```bash
Task: "T018 Implementar getAcompanhamentoTurma em src/lib/actions/acompanhamento-frequencias.ts"
Task: "T019 Criar src/components/acompanhamento-frequencias/tabela-turma.tsx"
```

## Parallel Example: Foundational

```bash
Task: "T006 Adicionar módulo/rota em src/lib/tab-routes.tsx"
Task: "T007 Adicionar item de menu em src/lib/navegacao.tsx"
Task: "T009 Criar src/components/acompanhamento-frequencias/acompanhamento-filtros.tsx"
Task: "T010 Criar src/components/acompanhamento-frequencias/filtro-aluno.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Concluir Phase 1 (Setup).
2. Concluir Phase 2 (Foundational) — **bloqueia tudo**.
3. Concluir Phase 3 (US1): consulta individual em turma `por_aula`.
4. **PARAR e VALIDAR**: executar o cenário 4.3 do quickstart (Resumo, Por disciplina, Por mês, filtro Mês).
5. Demonstrar/deploy se aprovado.

### Incremental Delivery

1. Setup + Foundational → base pronta.
2. US1 → validar individual → incremento 1.
3. US2 → validar turma + abertura do aluno → incremento 2.
4. US3 → validar Dia Letivo → incremento 3.
5. US4 → validar paridade Diário/Dashboard → incremento 4.
6. Polish → responsividade, acessibilidade, build e quickstart completo.

### Parallel Team Strategy

Com mais de um desenvolvedor:

1. Time conclui Setup + Foundational junto.
2. Depois da fundação:
   - Dev A: US1 (actions + blocos individuais).
   - Dev B: US2 (action da turma + tabela).
   - Dev C: US3/US4 (rótulos por_dia + refatoração do Diário) após US1/US2.
3. Integrar no `acompanhamento-page-client.tsx` em sequência (mesmo arquivo).

---

## Notes

- [P] = arquivos diferentes e sem dependência de task incompleta.
- [Story] mapeia a task à história da spec.
- Nenhuma task de teste automatizado: o projeto não possui suíte e a spec não pediu TDD.
- Cada história tem um checkpoint testável; US1 é o MVP.
- Evitar editar `acompanhamento-page-client.tsx` em paralelo (arquivo compartilhado por US1/US2/US3).
- A migration T001 é manual (SQL Editor) e deve ser aplicada antes do QA.
- A mudança no Diário (T025) é intencional e deve ser registrada no relatório final.


---

## Status da execução (2026-12-10)

- **Implementadas e verificadas**: T001–T026, T028–T033, T035–T036.
- **Pendentes de ambiente**:
  - **T027**: paridade completa do cenário 4.7 (aluno transferido e horário inativo não existem no ambiente de teste). A paridade Diário × Acompanhamento foi validada em runtime para a turma `1° ANO - A` (7 alunos), incluindo FJ abonada/não abonada e a invariante Resumo = total de disciplinas = soma dos meses.
  - **T034**: quickstart visual completo (4.1–4.14), incluindo responsividade de 320 a 1440 px e os cenários sem dados no ambiente.
- **Verificações executadas**: `npx tsc --noEmit` limpo; eslint sem novos achados nos arquivos novos; `npx next build` verde (59 rotas); smoke HTTP 200 na rota; leitura live das actions em turmas `por_dia` e `por_aula`, com filtro Mês, turma sem registros e turma AEE/complementar sem etapa.
- **Migration**: `patch_recurso_acompanhamento_frequencias.sql` pendente de aplicação via SQL Editor (o superadmin acessa sem o seed; usuários de escola dependem dele).
