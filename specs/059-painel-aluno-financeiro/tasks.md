---

description: "Task list — Painel do Aluno: Financeiro, Padronização Visual e Ajustes das Abas"
---

# Tasks: Painel do Aluno — Financeiro, Padronização Visual e Ajustes das Abas

**Input**: Design documents from `/specs/059-painel-aluno-financeiro/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/, quickstart.md

**Tests**: Não há suíte automatizada no projeto e a spec não solicita TDD. A verificação é feita por `tsc`, `eslint`, smoke Node dos helpers puros e QA manual do `quickstart.md` (Fase 8).

**Organization**: Tarefas agrupadas por história de usuário (US1–US5) para permitir entrega incremental e teste independente.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Pode rodar em paralelo (arquivos diferentes, sem dependências incompletas)
- **[Story]**: História de usuário correspondente (`US1`–`US5`)
- Caminhos exatos de arquivos incluídos nas descrições

## Path Conventions

- Projeto único Next.js: `src/` na raiz do repositório; documentação em `specs/059-painel-aluno-financeiro/`.
- Sem migrations e sem novas dependências.

---

## Phase 1: Setup (Base compartilhada)

**Purpose**: Tipos e contratos de base usados pelas histórias financeiras e visuais.

- [X] T001 [P] Adicionar em `src/lib/faturamento-tipos.ts` os tipos do painel financeiro (`FinanceiroMatriculaPainel`, `MensalidadePainel`, `ResumoFinanceiroPainel`, `FiltroSituacaoMensalidadePainel`) conforme `data-model.md §2.2`.
- [X] T002 [P] Estender `TurmaResumida` e `getTurmasDaPessoa` em `src/lib/actions/painel-pessoa.ts` para retornar `matricula_id`, `ano_letivo_id` e `ano_letivo_descricao` (busca da matrícula com `id`, `turma_id`, turma/etapa).
- [X] T003 [P] Adicionar props opcionais `plainIcon?: boolean` e `tooltip?: string` ao `StatCard` em `src/components/ui/stat-card.tsx`, preservando o comportamento atual; `plainIcon` renderiza o ícone em `text-primary` sem caixa e `tooltip` envolve o rótulo em `Tooltip` focável.

---

## Phase 2: Foundational (Pré-requisitos bloqueantes)

**Purpose**: Lógica pura e comportamento de abas dos quais as histórias dependem.

**⚠️ CRITICAL**: Concluir antes de iniciar US1.

- [X] T004 Implementar `calcularResumoMensalidades(mensalidades, hoje?)` em `src/lib/faturamento-calculo.ts` seguindo `data-model.md §2.2` (previsto = pago + pendente; pago; em aberto a vencer; vencido; canceladas/isentas fora dos totais; arredondamento 2 casas) — depende de T001.
- [X] T005 Atualizar `src/components/painel-pessoa/painel-tabs.tsx` para aceitar `hiddenTabs?: PainelTabValue[]` e sincronizar a aba ativa com o parâmetro `tab` da URL em mudanças (F5, atalho, histórico), mantendo o fallback para `visao-geral` quando a aba da URL estiver oculta (ainda com as 4 abas atuais).

**Checkpoint**: tipos, helper puro, `getTurmasDaPessoa` e `PainelTabs` prontos para as histórias.

---

## Phase 3: User Story 1 - Consultar a situação financeira da matrícula no Painel do Aluno (Priority: P1) 🎯 MVP

**Goal**: Card financeiro na Visão Geral e aba Financeiro somente leitura por matrícula, com permissão de Faturamento validada no cliente e no servidor.

**Independent Test**: Selecionar aluno com plano, conferir card e aba contra o Faturamento; testar aluno sem plano, múltiplas matrículas, filtro de situação e usuário sem permissão financeira.

### Implementation for User Story 1

- [X] T006 [US1] Criar `src/lib/actions/painel-financeiro.ts` com `getFinanceiroMatriculaPainel(matriculaId, pessoaLogadaId?)`: validar sessão/permissões (`gestao-usuarios.painel-aluno` + OR `faturamento.visao-geral`/`faturamento.cobrancas`) e `validarEscolaDaPessoa`; consultar matrícula/turma/ano/etapa, plano, mensalidades e responsável (plano → fallback responsável financeiro ativo); retornar o DTO de `contracts/painel-aluno.md §3`; `plano: null` quando sem plano; nenhuma escrita/Asaas — depende de T001, T002, T004.
- [X] T007 [P] [US1] Criar `src/components/painel-pessoa/card-financeiro-resumo.tsx`: fetch por `matriculaId` com guarda de corrida, estados loading/erro/sem plano/sucesso, cabeçalho “Matrícula: {turma} — {ano}”, origem/situação do plano, valor da mensalidade, pago, em aberto e vencido, e atalho para a aba Financeiro (`onVerDetalhes`).
- [X] T008 [P] [US1] Criar `src/components/painel-pessoa/aba-financeiro.tsx` somente leitura: cabeçalho da matrícula (turma, ano, etapa, plano padrão/individual, situação, responsável), resumo (previsto, pago, em aberto, vencido), filtro rotulado de situação, tabela de mensalidades (competência/parcela, vencimento, valor com desconto, `MensalidadeBadge` de `src/components/faturamento/situacao-badge.tsx` para situação derivada, data/forma de pagamento), estados loading/erro/sem plano/sem mensalidades/filtro sem resultado e guarda de corrida.
- [X] T009 [US1] Adicionar a aba `financeiro` em `src/components/painel-pessoa/painel-tabs.tsx` na ordem `visao-geral | desempenho | academico | financeiro | historico`, indisponível sem turma (`disabledWhenNoTurma`), mantendo `hiddenTabs` e a sincronização de URL — depende de T005.
- [X] T010 [US1] Atualizar `src/app/(app)/gestao-usuarios/painel-aluno/page.tsx` para derivar a turma selecionada completa (`matricula_id`, nome, ano), calcular `podeFinanceiro` (`faturamento.visao-geral` OR `faturamento.cobrancas`), passar `hiddenTabs` ao `PainelTabs` quando não autorizado, renderizar o card financeiro na Visão Geral (PageSection “Financeiro” com estado “Selecione uma turma” sem turma) e inserir o conteúdo da aba Financeiro na posição correta, com atalho `?tab=financeiro` que preserva os demais parâmetros — depende de T006, T007, T008, T009.

**Checkpoint**: US1 funcional e testável isoladamente (card + aba + permissões + estados vazios).

---

## Phase 4: User Story 2 - Visão Geral padronizada e informativa (Priority: P1)

**Goal**: Identificação sem avatar e com todas as turmas; Saúde e Indicadores no padrão visual; tooltips nos KPIs.

**Independent Test**: Abrir a Visão Geral com aluno de uma e de duas turmas, conferir “Turma:”/“Turmas:”, ausência de avatar, ícones/badges em `primary` sem fundo, título “Outras informações de saúde” e tooltips dos 4 KPIs.

### Implementation for User Story 2

- [X] T011 [P] [US2] Atualizar `src/components/painel-pessoa/card-identificacao.tsx`: remover função de iniciais e avatar circular (inclusive skeleton), receber `turmas: { nome: string }[]` no lugar de `turmaNome`, exibir “Turma: {nome}” ou “Turmas: {nomes unidos por ‘ · ’}” e trocar todos os ícones para `text-primary` sem caixa/fundo.
- [X] T012 [P] [US2] Atualizar `src/components/painel-pessoa/card-saude.tsx`: remover wrapper/chip dos ícones (`SectionHeader` sem `chipClass`), todos os ícones em `text-primary` sem fundo, todas as badges com `status="primary"`, renomear “Medicamentos / Outras informações” para “Outras informações de saúde” e ajustar o estado vazio.
- [X] T013 [P] [US2] Atualizar `src/components/painel-pessoa/card-kpis.tsx` para usar `StatCard` com `plainIcon` e tooltip nos 4 KPIs, com os textos de `contracts/painel-aluno.md §9` (frequência, desempenho, disciplinas, ocorrências) — depende de T003.
- [X] T014 [US2] Atualizar `src/app/(app)/gestao-usuarios/painel-aluno/page.tsx` para passar a lista completa de turmas ao `CardIdentificacao`, remover `turmaNome` e limpar/recarregar estado dependente ao trocar aluno/empresa, garantindo que o card financeiro da Visão Geral reflita a turma/matrícula atual — depende de T002, T010, T011.

**Checkpoint**: Visão Geral padronizada e testável independentemente do restante.

---

## Phase 5: User Story 3 - Desempenho sem redundâncias e com registros pedagógicos completos (Priority: P2)

**Goal**: Cards de Desempenho sem subcards duplicados, filtros rotulados, Parecer Descritivo e Avaliação por Indicadores condicionais ao método da turma.

**Independent Test**: Abrir Desempenho em turmas com métodos diferentes (numérico, parecer por disciplina, parecer geral, níveis/Infantil) e conferir títulos únicos, rótulos, presença/ausência dos cards, dados e estados vazios.

### Implementation for User Story 3

- [X] T015 [P] [US3] Refatorar `src/components/painel-pessoa/card-desempenho-disciplina.tsx`: remover `Card`/`CardHeader`/título interno, renderizar filtro com `Label` “Período” e gráfico direto no corpo, substituindo `CORES_DISCIPLINAS` hex fixas por tokens de gráfico do tema (`--chart-*`/`--primary`).
- [X] T016 [P] [US3] Refatorar `src/components/painel-pessoa/card-evolucao.tsx`: remover `Card`/título interno, manter gráfico direto no corpo e adicionar `Label` “Disciplina” e “Comparação” aos filtros.
- [X] T017 [US3] Adicionar em `src/lib/actions/painel-pessoa.ts`: `getContextoPedagogicoTurma(turmaId, pessoaLogadaId?)` (flags `parecer`/`nivel`, quantidade de períodos, `registro_geral`, disciplinas com `matriz_disciplina_id`/`disciplina_id`/`nome`, validação de permissão do painel e `validarEscolaDaPessoa`) e `getPareceresPainelAluno(alunoId, turmaId, pessoaLogadaId?)` (consulta por aluno+escola, sanitização de `texto_parecer` com allowlist equivalente ao salvamento); validar escopo também nas leituras de indicadores do painel — depende de T002.
- [X] T018 [P] [US3] Criar `src/components/painel-pessoa/card-parecer-descritivo.tsx`: filtros rotulados Disciplina (oculto quando `registroGeralParecer`) e Período, renderização segura do HTML sanitizado com classes de tipografia, estados loading/erro/vazio (incluindo parecer não preenchido) — depende do contrato de T017.
- [X] T019 [P] [US3] Criar `src/components/painel-pessoa/card-avaliacao-indicadores.tsx`: filtros rotulados Disciplina/Campo de Experiência e Período, tabela Indicador · Nível · Observação (indicadores sem nível no período mostram `—`) e estados loading/vazio — usa `IndicadoresAvaliados` de `src/lib/actions/painel-pessoa.ts`.
- [X] T020 [US3] Atualizar `src/app/(app)/gestao-usuarios/painel-aluno/page.tsx` para carregar o contexto pedagógico da turma com guarda de corrida e renderizar as PageSections “Parecer Descritivo” e “Avaliação por Indicadores” somente quando `temParecer`/`temIndicador` estiverem ativos, passando contexto/dados aos componentes — depende de T017, T018, T019.

**Checkpoint**: US3 funcional em turmas com e sem parecer/indicadores, sem afetar as demais abas.

---

## Phase 6: User Story 4 - Quadro de Aulas e Ocorrências completos e sem duplicidade (Priority: P2)

**Goal**: Quadro de Aulas com professor e intervalo; Ocorrências sem subcard repetido e badges capitalizadas.

**Independent Test**: Abrir a aba Acadêmico em turma com professores/intervalo e a aba Histórico com ocorrências positivas/negativas e legadas, conferindo textos e ausência de subcard duplicado.

### Implementation for User Story 4

- [X] T021 [US4] Atualizar `getQuadroAulas` em `src/lib/actions/painel-pessoa.ts` para retornar `{ aulas, intervalos }` (join de professor em `people`, disciplinas, `quadro_aulas.intervalos` normalizado para `HH:MM`, validação de permissão do painel/escopo da escola), conforme `contracts/painel-aluno.md §7` — depende de T002.
- [X] T022 [US4] Atualizar `src/components/painel-pessoa/card-quadro-aulas.tsx` para o novo retorno: exibir disciplina + professor por aula, mesclar linha(s) de intervalo em ordem cronológica com faixa `HH:MM - HH:MM`, manter estados sem quadro/sem professor com segurança — depende de T021.
- [X] T023 [P] [US4] Atualizar `src/components/painel-pessoa/card-ocorrencias.tsx`: remover `Card`/`CardHeader`/título interno (inclusive no loading), exibir badges com rótulo capitalizado via mapas `positiva→Positiva`, `negativa→Negativa`, `pedagogica→Pedagógica`, `disciplinar→Disciplinar` + fallback de capitalização, mantendo estado vazio.

**Checkpoint**: Acadêmico e Histórico corretos e testáveis isoladamente.

---

## Phase 7: User Story 5 - Padronização da cor de destaque no sistema (Priority: P3)

**Goal**: `accent` vira superfície índigo suave; destaques migram para `primary`; `info`/`warning` semânticos; âmbar restrito a avisos/recessos; docs atualizados.

**Independent Test**: Inspecionar menus/selects/abas/pills/login/topbar/portal/date-picker/avisos e docs, além de medir contraste em light/dark; busca por classes proibidas deve retornar vazio.

### Implementation for User Story 5

- [X] T024 [US5] Atualizar `src/app/globals.css`: `--accent: #EEF2FF`/`--accent-foreground: #1E1B4B` (light), `--accent: #334155`/`--accent-foreground: #F1F5F9` (dark), `--chart-5: #7C3AED` (light) e comentários dos tokens; manter `--warning`/`--calendar-recesso` em âmbar.
- [X] T025 [P] [US5] Remover a variante `accent` de `src/components/ui/button.tsx` e migrar os usos `variant="accent"` para `variant="secondary"` em `src/app/(app)/(auth)/censo-escolar/page.tsx` e `src/components/censo/situacao-final-painel.tsx` — depende de T024.
- [X] T026 [P] [US5] Migrar usos semânticos: `src/components/feedback/status-badge.tsx` (`info` → tokens `--info`), `src/components/faturamento/desconto-antecipacao-dialog.tsx` (caixa de aviso → `warning`), `src/components/ui/date-picker.tsx` (“hoje” → `primary/10`+`primary`), `src/app/(app)/gestao-pedagogica/diario-classe/page.tsx` e `[turmaId]/page.tsx` (turno Noturno → `info`), `src/components/painel-pessoa/card-historico.tsx` (destaques → `primary`) — depende de T024.
- [X] T027 [P] [US5] Migrar gradientes/focos: `from-primary to-accent` → `from-primary to-primary/80` em `src/components/layout/topbar.tsx`, `src/app/login/page.tsx`, `src/app/portal/[slug]/login/page.tsx`, `src/components/portal/portal-topbar.tsx`, `src/components/portal/portal-sidebar.tsx`; `focus:border-accent focus:ring-accent/20` → `focus:border-primary focus:ring-primary/20` nos dois logins — depende de T024.
- [X] T028 [P] [US5] Migrar hovers `bg-accent/10`/`15`/`5` para `hover:bg-accent` em `src/components/ui/modern-tabs.tsx`, `src/components/documentos/documentos-tabs.tsx`, `src/components/painel-pessoa/painel-tabs.tsx`, `src/components/agenda/agenda-filtros.tsx`, `src/components/ui/time-picker.tsx`, `src/components/ui/clickable-pill.tsx`, `src/components/usuarios/copy-chip.tsx`, `src/components/uniformes/historico-entregas.tsx`, `src/components/rendimento/aba-geral-etapas.tsx`, `src/components/diario-classe/plano-aula-diario.tsx`, `src/components/quadro-aulas/celula-aula-popover.tsx`, `src/app/(app)/gestao-usuarios/usuarios/PessoaForm.tsx`, `src/components/censo/escola-form.tsx`, `src/app/(app)/gestao-pedagogica/plano-ensino/[id]/page.tsx`, `src/app/(app)/(auth)/design-system-demo/page.tsx` e `detail-page.tsx` (ícones/badges de destaque do demo → `primary/10`+`primary`) — depende de T024.
- [X] T029 [P] [US5] Atualizar documentação de design system: `DESIGN.md`, `.impeccable/design.json`, `AGENTS.md` (tabela de tokens, Regras #1–#4/#7/#10 e descrição do gradiente) e `specs/002-design-system/catalog.md` com o novo papel do `accent`, `chart-5` e `from-primary to-primary/80` — depende de T024, T025, T026, T027, T028.
- [X] T030 [US5] Varredura final do tema em `src/` e `src/app/globals.css`: confirmar ausência de `text-accent`, `bg-accent/10` como marca, `from-primary to-accent`, `focus:border-accent` e de âmbar fora de `warning`/`calendar-recesso`; conferir contraste light/dark dos tokens e corrigir pendências — depende de T024–T029.

**Checkpoint**: linguagem visual unificada em índigo, sem âmbar decorativo, com docs sincronizados.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Verificação técnica, smoke dos helpers, QA manual e registro no contexto.

- [X] T031 [P] Executar `npx tsc --noEmit` sobre `src/` e corrigir erros de tipo introduzidos pela feature.
- [X] T032 [P] Executar `npx eslint` nos arquivos alterados/novos (`src/components/painel-pessoa`, `src/lib/actions/painel-pessoa.ts`, `src/lib/actions/painel-financeiro.ts`, `src/lib/faturamento-calculo.ts`, `src/components/ui/stat-card.tsx`, `src/components/feedback/status-badge.tsx`) e corrigir novos achados (baseline de `any`/`set-state-in-effect` permitido).
- [X] T033 [P] Executar smoke Node dos helpers puros de `src/lib/faturamento-calculo.ts` e do helper de rótulo de ocorrência (`calcularResumoMensalidades` em datas de fronteira e situações paga/pendente a vencer/vencida/cancelada/isenta; filtro de situação) e corrigir divergências.
- [X] T034 Executar `npx next build` em `src/app/` e confirmar build verde com as mesmas rotas (nenhuma rota nova).
- [X] T035 Executar o QA manual do `specs/059-painel-aluno-financeiro/quickstart.md` (seções 1–7) em ambiente com massa de teste e registrar evidências/pendências.
- [X] T036 Atualizar a seção de progresso do `AGENTS.md` com o resumo da feature, decisões de permissão/tokens e pendências de QA.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)**: sem dependências; T001–T003 podem rodar em paralelo.
- **Phase 2 (Foundational)**: T004 depende de T001; T005 independente. Bloqueia US1 (e T003 bloqueia US2).
- **Phase 3 (US1)**: inicia após Fase 2; T006→T007/T008→T009→T010.
- **Phase 4 (US2)**: inicia após Fase 2 e T002; T011/T012/T013 em paralelo; T014 depende de T010 (página) e T011.
- **Phase 5 (US3)**: inicia após Fase 2; T015/T016 em paralelo; T017→T018/T019→T020.
- **Phase 6 (US4)**: inicia após Fase 2; T021→T022; T023 independente.
- **Phase 7 (US5)**: T024 primeiro; T025–T028 em paralelo depois de T024; T029 depende de T025–T028; T030 por último.
- **Phase 8 (Polish)**: após todas as histórias escolhidas; T031–T033 em paralelo; T034 depende de T031/T032; T035/T036 ao final.

### User Story Dependencies

- **US1 (P1)**: depende apenas de Setup/Foundational; é o MVP.
- **US2 (P1)**: depende de T002 (turmas) e da página base; o cenário do atalho financeiro depende de US1 (T010), mas os ajustes visuais são testáveis sem o Financeiro.
- **US3 (P2)**: independente de US1/US2 (exceto página compartilhada); testável por método de avaliação.
- **US4 (P2)**: independente das demais; altera actions/componentes próprios.
- **US5 (P3)**: independente das histórias funcionais; altera tokens/componentes compartilhados e docs.

### Parallel Opportunities

- Setup: T001, T002, T003 em paralelo.
- US2: T011, T012, T013 em paralelo.
- US3: T015, T016 em paralelo; T018 e T019 em paralelo.
- US4: T023 em paralelo com T021/T022.
- US5: T025, T026, T027, T028 em paralelo após T024.
- Polish: T031, T032, T033 em paralelo.

---

## Parallel Example: US1

```bash
# Depois de T006 (action):
Task: "Criar card-financeiro-resumo.tsx (T007)"
Task: "Criar aba-financeiro.tsx (T008)"
```

## Parallel Example: US5

```bash
# Depois de T024 (tokens):
Task: "Remover variante accent do Button e migrar Censo (T025)"
Task: "Migrar StatusBadge info, aviso de desconto, DatePicker, turno Noturno e card-historico (T026)"
Task: "Migrar gradientes/focos de login/topbar/portal (T027)"
Task: "Migrar hovers bg-accent/10 para hover:bg-accent (T028)"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Concluir Setup + Foundational (T001–T005).
2. Concluir US1 (T006–T010).
3. Validar: card financeiro + aba Financeiro + permissões + múltiplas matrículas + estados vazios.
4. Deploy/demo do MVP.

### Incremental Delivery

1. US1 → financeiro somente leitura por matrícula.
2. US2 → Visão Geral padronizada.
3. US3 → Desempenho sem redundância + Parecer/Indicadores.
4. US4 → Quadro com professor/intervalo + Ocorrências capitalizadas.
5. US5 → tokens `accent` e documentação de design system.
6. Polish → verificação técnica e QA manual.

### Parallel Team Strategy

1. Time conclui Setup + Foundational.
2. Depois: Dev A fica com US1→US2 (página compartilhada); Dev B com US3; Dev C com US4; Dev D com US5 (tokens/docs). A página (`page.tsx`) deve ser editada em sequência por US1→US2→US3 para evitar conflitos.

---

## Notes

- `[P]` = arquivos diferentes, sem dependência de tarefa incompleta.
- Sem migrations e sem novas dependências: não há tarefa de schema/instalação.
- `page.tsx` e `painel-pessoa.ts` são pontos de conflito; executar suas tarefas em ordem de fase.
- A Fase 8 é obrigatória antes de considerar a feature concluída.
