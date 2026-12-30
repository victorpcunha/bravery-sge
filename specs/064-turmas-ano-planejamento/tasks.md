# Tasks: Bloqueio de Criação e Cópia de Turmas em Ano Letivo Não Ativo

**Input**: Design documents from `/specs/064-turmas-ano-planejamento/`

**Prerequisites**: [plan.md](./plan.md) (required), [spec.md](./spec.md) (required), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: A spec não solicita TDD e o projeto não possui suíte automatizada. Não há tasks de teste automatizado; a verificação é feita por `npx tsc --noEmit`, `npx eslint`, `npx next build`, smoke dos helpers puros e pelos cenários do [quickstart.md](./quickstart.md).

**Organization**: Tasks agrupadas por história de usuário (US1–US3), com fases de setup, fundação e polimento. Cada história entrega um incremento testável.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: pode rodar em paralelo (arquivos diferentes, sem dependência de task incompleta)
- **[Story]**: US1, US2 ou US3
- Todos os caminhos são relativos à raiz do repositório

## Path Conventions

Projeto único Next.js: `src/` e `specs/` na raiz. Nenhum arquivo em `supabase-migrations/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Não há infraestrutura nova a inicializar.

**Nenhuma tarefa de setup**: a feature não cria migration, dependência npm, rota, módulo de aba, recurso de permissão, componente visual novo nem alteração no Censo. O trabalho começa direto na fase de fundação.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Módulo neutro com regras, rótulos e mensagens canônicas usado por todas as histórias (página e Server Action).

**⚠️ CRITICAL**: Nenhuma história pode começar antes desta fase.

- [X] T001 Criar `src/lib/turmas-contexto.ts` (módulo neutro, sem `'use server'` e sem Supabase) conforme [contracts/actions-turmas-contexto.md](./contracts/actions-turmas-contexto.md) §1 e [data-model.md](./data-model.md) §2.3/§4: exportar tipos `SituacaoAnoLetivo` (`'ativo' | 'planejamento' | 'encerrado'`), `AnoLetivoContexto`, `BloqueioAnoLetivo` (`situacao`, `titulo`, `descricao`), `EntradaBloqueioAno`; constantes `ROTULO_SITUACAO_ANO` (`{ ativo: 'Ativo', planejamento: 'Em planejamento', encerrado: 'Encerrado' }`) e `MENSAGEM_CRIACAO_APENAS_ANO_ATIVO = 'Turmas só podem ser criadas em um ano letivo ativo.'`; funções puras `normalizarSituacaoAno(status)` (`'ativo'`→`'ativo'`, `'planejamento'`→`'planejamento'`, qualquer outro valor/nulo/desconhecido→`'encerrado'`), `rotuloSituacaoAno(status)`, `formatarOpcaoAnoLetivo(ano)` (`${descricao} — ${rotulo}`, ex.: `2027 — Em planejamento`), `podeCriarTurmasNoAno(status)` (`true` somente para `'ativo'`) e `montarBloqueioAnoLetivo({ ano, anoAtivoDescricao })` (retorna `null` se `ano` nulo ou situação `ativo`; senão `{ situacao, titulo, descricao }` com os textos exatos da tabela do data-model §4.2, usando as variantes "sem ano ativo" quando `anoAtivoDescricao` for vazio/nulo; títulos `Ano letivo em planejamento` e `Ano letivo encerrado`). Sem efeitos colaterais e sem literais duplicados.
- [X] T002 Executar smoke em Node dos helpers puros de `src/lib/turmas-contexto.ts` conforme [quickstart.md](./quickstart.md) §2.1 (asserções para `formatarOpcaoAnoLetivo`, `podeCriarTurmasNoAno` para todas as situações e valores inválidos, `montarBloqueioAnoLetivo` com ano ativo → `null`, planejamento com/sem ano ativo, encerrado com/sem ano ativo e `normalizarSituacaoAno(undefined)` → `'encerrado'`), sem alterar produção; corrigir eventuais divergências de texto no módulo.

**Checkpoint**: Fundação pronta — `src/lib/turmas-contexto.ts` disponível e validado para a página e para a action.

---

## Phase 3: User Story 1 - Ver a tela de um ano em planejamento sem ações inválidas e com o motivo claro (Priority: P1) 🎯 MVP

**Goal**: Ao selecionar um ano em planejamento (ou encerrado) no filtro, a tela de Turmas não oferece "Nova Turma" nem "Copiar Turmas" e exibe o motivo (estado vazio bloqueado ou aviso em listagem), com a situação de cada ano visível no filtro.

**Independent Test**: Com uma escola com ano ativo (2026) e ano em planejamento (2027), selecionar 2027 no filtro e verificar: filtro `2027 — Em planejamento`, estado vazio sem botões e com o motivo citando 2026/2027; com turma legada listada, aviso `role="status"` e ações ocultas; busca/tipo não trocam o motivo; trocar para 2026 restaura ações/listagem. Cenários 3.1, 3.2, 3.4, 3.5, 3.7 e 3.11 do [quickstart.md](./quickstart.md).

### Implementation for User Story 1

- [X] T003 [US1] Em `src/app/(app)/gestao-turmas/turmas/page.tsx`, importar de `@/lib/turmas-contexto` os helpers `normalizarSituacaoAno`, `formatarOpcaoAnoLetivo` e `montarBloqueioAnoLetivo` (além de `useTabActive` de `@/lib/tab-params` para a T006); no `Select` de Ano Letivo, renderizar cada `SelectItem` com `formatarOpcaoAnoLetivo(a)` (mantendo `value={a.id}` e o placeholder `Ano letivo`); derivar `anoEmContexto` a partir de `anosLetivos.find(a => a.id === anoEfetivo)` com fallback para `anoLetivo` quando `anoLetivo?.id === anoEfetivo`, e derivar `bloqueioAno = !visaoAgregada ? montarBloqueioAnoLetivo({ ano: anoEmContexto ? { descricao: anoEmContexto.descricao, status: normalizarSituacaoAno(anoEmContexto.status) } : null, anoAtivoDescricao: anoLetivo?.descricao ?? null }) : null`; derivar `acoesAnoLiberadas = anosResolvidos && bloqueioAno === null` (sem nova requisição ao trocar o filtro; `visaoAgregada` mantém o comportamento existente). Manter `anoEfetivo` e a chamada `getTurmas` como hoje.
- [X] T004 [US1] Em `src/app/(app)/gestao-turmas/turmas/page.tsx`, ajustar o estado vazio para que, quando `bloqueioAno` existir e `turmas.length === 0`, a tela priorize o bloqueio sobre o estado de busca/cadastro (FR-007/FR-008/FR-010): renderizar `<Card><EmptyState icon={bloqueioAno.situacao === 'planejamento' ? CalendarClock : CalendarX} title={bloqueioAno.titulo} description={bloqueioAno.descricao} /></Card>` **sem** prop `action`, sem "Clique em 'Nova Turma' para cadastrar." e sem os botões "Copiar Turmas"/"Nova Turma" (mesmo com `search` preenchido); importar os ícones `CalendarClock`/`CalendarX` de `lucide-react` (decorativos, `aria-hidden` no `EmptyState` se necessário). Sem bloquear, manter os estados atuais de busca/cadastro e ações existentes. Aplicar esse comportamento antes do ramo "Nenhuma turma encontrada para a busca" e do ramo "Nenhuma turma cadastrada".
- [X] T005 [US1] Em `src/app/(app)/gestao-turmas/turmas/page.tsx`, quando `bloqueioAno` existir e houver `turmas.length > 0`, renderizar aviso visível acima da `PageSection` da listagem com `role="status"`, container `rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 flex items-start gap-2 text-foreground` (`break-words`), ícone `CalendarClock`/`CalendarX` com `aria-hidden="true"` e texto com `bloqueioAno.titulo` em destaque (`font-semibold`) + `bloqueioAno.descricao` (`text-[13px] text-muted-foreground` ou `text-foreground` conforme contraste por tokens); nas `actions` da `PageSection` da listagem, renderizar "Copiar Turmas" e "Nova Turma" somente quando `acoesAnoLiberadas` (mantendo o indicador `refreshing` quando houver), removendo esses botões quando `bloqueioAno` existir; manter tabela e ações de linha inalteradas.
- [X] T006 [US1] Em `src/app/(app)/gestao-turmas/turmas/page.tsx`, revalidar o contexto de anos ao reativar a aba usando `useTabActive()` (seguindo o padrão de `src/hooks/use-listagem.ts`, ignorando a primeira ativação): quando a aba voltar a ficar ativa e houver escola resolvida (`effectiveSchoolId`/`selectedSchoolId`/`schoolId`), recarregar em segundo plano `getAnoLetivoAtivo(escola)` e `getAnosLetivosAdmin(escola)` com flag/sequência de cancelamento para descartar respostas fora de ordem; atualizar `anoLetivo` e `anosLetivos`; se o `anoLetivo?.id` mudar em relação ao anterior (ou não houver etapas carregadas), recarregar `getEtapasEnsino(escola, ano?.id)`; em erro, manter o estado atual sem toast intrusivo. O bloqueio e as ações derivam do estado atualizado (bloqueio aparece/some sem recarregar a página).

**Checkpoint**: US1 funcional e testável isoladamente — filtro com situação, bloqueio em estado vazio e em listagem legada, motivo explícito e guarda de ações em ano não ativo.

---

## Phase 4: User Story 2 - Impedir criação de turma fora do ano letivo ativo (transição e proteção) (Priority: P1)

**Goal**: O formulário de Nova Turma não abre em ano em contexto não ativo, e o sistema recusa a criação de turma vinculada a ano letivo inexistente, de outra escola ou não ativo, mesmo por chamada direta ou se o ano deixar de estar ativo antes de salvar.

**Independent Test**: Com filtro em ano em planejamento/encerrado, "Nova Turma" ausente e `handleOpenNew` bloqueado; chamar `createTurma` com `ano_letivo_id` de ano em planejamento/encerrado/outra escola → erro `Turmas só podem ser criadas em um ano letivo ativo.` sem inserts; encerrar o ano ativo com o modal aberto e salvar → mesmo erro, nenhuma turma criada. Cenário 3.6 do [quickstart.md](./quickstart.md).

### Implementation for User Story 2

- [X] T007 [P] [US2] Em `src/lib/actions/turmas.ts`, na action `createTurma`, importar `MENSAGEM_CRIACAO_APENAS_ANO_ATIVO` e `podeCriarTurmasNoAno` de `@/lib/turmas-contexto`; após `validarPermWrite('gestao-turmas.turmas', 'criar', pessoaId)` e das validações existentes (`validarMatrizTipoEtapa`/`validarAtividadesTurma`), antes de qualquer insert, consultar `academico_anos_letivos` por `id = data.ano_letivo_id` selecionando `id, school_id, status`; se a consulta retornar erro, lançar `new Error('Não foi possível validar o ano letivo. Tente novamente.')`; se não encontrar registro, se `school_id !== data.school_id` ou se `!podeCriarTurmasNoAno(status)`, lançar `new Error(MENSAGEM_CRIACAO_APENAS_ANO_ATIVO)` sem inserir turma/filhos nem registrar auditoria; manter inalterados o restante do fluxo de sucesso e as demais actions (`updateTurma`, `deleteTurma`, `toggleTurmaAtiva`).
- [X] T008 [US2] Em `src/app/(app)/gestao-turmas/turmas/page.tsx`, adicionar guarda explícita em `handleOpenNew` para não abrir o modal de nova turma quando `bloqueioAno` existir ou `!anosResolvidos` (`if (bloqueioAno || !anosResolvidos) return`), mantendo o modal de edição (`editId`/`editFromUrlParam`) e o `TurmaForm` inalterados (o modal de nova turma no ano ativo continua abrindo com o Ano Letivo ativo bloqueado como hoje). Conferir que o erro da action em `TurmaForm` é exibido no toast existente com a mensagem canônica.

**Checkpoint**: US2 funcional e testável isoladamente — criação bloqueada na UI e recusada no sistema para ano não ativo/de outra escola, sem efeitos colaterais; criação no ano ativo preservada.

---

## Phase 5: User Story 3 - Manter o comportamento do ano ativo e da cópia de turmas (Priority: P1)

**Goal**: No ano ativo, "Nova Turma" e "Copiar Turmas" continuam iguais à spec 063 (permissões, cópia de encerrado para ativo, alertas), e o Superadmin tem o bloqueio/motivo calculado por Unidade Escolar selecionada, sem reaproveitar estado de outra escola e preservando a visão agregada.

**Independent Test**: No ano ativo, conferir "Copiar Turmas" (só com `podeCopiar`) e "Nova Turma" nas ações e no estado vazio, criar turma e copiar turmas normalmente; com perfil sem permissão, "Copiar Turmas" não aparece; como Superadmin, alternar escolas (contexto recalculado sem estado antigo) e usar "Todas as escolas" (alerta de selecionar unidade da spec 063). Cenários 3.3, 3.8, 3.9 e 3.10 do [quickstart.md](./quickstart.md).

### Implementation for User Story 3

- [X] T009 [US3] Em `src/app/(app)/gestao-turmas/turmas/page.tsx`, consolidar as condições de exibição preservando o fluxo do ano ativo e as permissões existentes (FR-004/FR-016): `CopiaTurmasButton` somente quando `podeCopiar && acoesAnoLiberadas` (mesmo componente/props/`onCompleted`), tanto no estado vazio quanto nas ações da listagem; "Nova Turma" somente quando `acoesAnoLiberadas` (sem criar nova regra de permissão para o botão), tanto no estado vazio quanto nas ações da listagem. Não alterar `src/components/turmas/copia-turmas-button.tsx`, `src/lib/turmas-copia.ts` nem `src/lib/actions/turmas-copia.ts` (a cópia já recusa destino não ativo em `copiarTurmas`).
- [X] T010 [US3] Em `src/app/(app)/gestao-turmas/turmas/page.tsx`, tratar troca de escola e visão agregada (FR-017/FR-020): no efeito que carrega o contexto da escola, resetar `anoLetivoFiltro` para `''`, `anoLetivo` para `null`, `anosLetivos` para `[]`, `etapas` para `[]` e `anosResolvidos` para `false` antes de carregar a nova escola; quando não houver escola (visão agregada "Todas as escolas"), manter `anosLetivos` vazio e `bloqueioAno` nulo, preservando o alerta "Selecione uma Unidade Escolar..." da spec 063 no fluxo de cópia; após carregar a lista de anos, descartar `anoLetivoFiltro` que não exista na escola atual; garantir que o bloqueio/motivo nunca use dados da escola anterior.

**Checkpoint**: Todas as histórias funcionais — bloqueio por situação, proteção no servidor, fluxo do ano ativo/cópia/permissões e Superadmin preservados.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Verificação estática, build, QA manual e documentação da implementação.

- [X] T011 [P] Executar `npx tsc --noEmit` e `npx eslint src/lib/turmas-contexto.ts src/lib/actions/turmas.ts "src/app/(app)/gestao-turmas/turmas/page.tsx"`; corrigir erros novos e confirmar que não há achados novos além do baseline pré-existente do projeto (`any`/`set-state-in-effect`).
- [X] T012 [P] Executar `npx next build` na raiz do repositório (configuração em `package.json`/`next.config.ts`) e confirmar build verde com as mesmas rotas (nenhuma rota nova); registrar o resultado.
- [ ] T013 Executar o QA manual dos cenários 3.1–3.12 de [quickstart.md](./quickstart.md) (especialmente 3.1 estado vazio em planejamento, 3.2 sem ano ativo/encerrado, 3.5 turma legada via SQL, 3.6 validação no servidor, 3.7 ativação do ano/revalidação por aba, 3.8 cópia com destino não ativo, 3.9 Superadmin/escolas, 3.10 permissões, 3.12 320–1366 px + dark mode); confirmar 0 criações/alterações de dados em visualizações bloqueadas e 0 regressões no ano ativo.
- [X] T014 Atualizar `AGENTS.md` (seção Progress) com o resumo da spec 064 (0 migrations, 0 novas deps, arquivos alterados/novos, resultado das verificações) e marcar as tasks concluídas em `specs/064-turmas-ano-planejamento/tasks.md`; revisar o diff final confirmando que `src/lib/actions/turmas-copia.ts`, `src/components/turmas/copia-turmas-button.tsx`, Censo, migrations e permissões permaneceram inalterados.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sem tarefas; nada a inicializar.
- **Foundational (Phase 2)**: T001 primeiro; T002 depende de T001. **BLOQUEIA** todas as histórias.
- **User Stories (Phase 3+)**:
  - **US1 (T003–T006)**: depende de T001; T003 → T004 → T005 → T006 (mesmo arquivo `page.tsx`, sequencial).
  - **US2 (T007–T008)**: T007 ([P], `src/lib/actions/turmas.ts`) depende apenas de T001 e pode rodar em paralelo com US1/US3; T008 (`page.tsx`) depende de T003/T005 (precisa de `bloqueioAno`/`anosResolvidos`).
  - **US3 (T009–T010)**: depende de T003–T006/T008 (mesmo arquivo `page.tsx`, sequencial).
- **Polish (Phase 6)**: T011/T012 após todo o código das histórias; T013 após T011/T012; T014 após T013.

### User Story Dependencies

- **US1 (P1)**: independente após a fundação; entrega o MVP (filtro com situação, bloqueio/motivo, estado vazio e aviso).
- **US2 (P1)**: depende apenas da fundação para a proteção no servidor (T007); a guarda de UI (T008) depende do bloqueio derivado em US1.
- **US3 (P1)**: garante que o comportamento do ano ativo, permissões, cópia e Superadmin permaneçam corretos após as mudanças de US1/US2.

### Within Each User Story

- Módulo neutro (T001) antes de qualquer consumer; smoke (T002) antes de seguir.
- US1: derivação do contexto/filtro (T003) → estados vazios/avisos (T004/T005) → revalidação por aba (T006).
- US2: validação no servidor (T007, independente do arquivo da página) → guarda de abertura (T008).
- US3: condições finais de exibição (T009) → troca de escola/visão agregada (T010).
- Verificação estática, build, QA manual e documentação no polimento.

### Parallel Opportunities

- **T007** (`src/lib/actions/turmas.ts`) pode rodar em paralelo com T003–T006 (`page.tsx`) e T009–T010, pois é arquivo distinto e depende apenas de T001.
- **T011 e T012** podem rodar em paralelo (verificações independentes de leitura/build).
- Dentro de US1/US3 não há paralelismo real: todas editam `src/app/(app)/gestao-turmas/turmas/page.tsx`.

---

## Parallel Example: User Story 2 + User Story 1

```text
Task: "Criar src/lib/turmas-contexto.ts (módulo neutro)"                 # T001 (fundação)
Task: "Validar ano letivo ativo em createTurma (src/lib/actions/turmas.ts)" # T007 [P] [US2], após T001
Task: "Derivar contexto e rótulo do filtro na página de Turmas"          # T003 [US1] [US3], após T001
```

## Parallel Example: Polish

```text
Task: "Executar tsc --noEmit e eslint nos arquivos alterados/novos"      # T011
Task: "Executar npx next build e confirmar rotas"                        # T012
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 2 (T001–T002): módulo neutro + smoke.
2. Complete Phase 3: User Story 1 (T003–T006) — filtro com situação, bloqueio/motivo no estado vazio e em listagem, guarda e revalidação por aba.
3. **STOP and VALIDATE**: executar cenários 3.1, 3.2, 3.4, 3.5, 3.7 e 3.11 do quickstart (ano em planejamento sem ações + motivo; troca para ano ativo restaura).
4. Deploy/demo se desejado.

> O MVP já cobre o problema reportado pelo usuário (bloqueio visual + motivo). A proteção autoritativa no servidor é adicionada em US2 (T007) e a preservação do fluxo existente/Superadmin em US3 (T009–T010). Para entrega completa, concluir US1 + US2 + US3 (todas P1) antes do polish.

### Incremental Delivery

1. Fundação (T001–T002) → helpers puros e mensagens canônicas prontos.
2. US1 (T003–T006) → tela bloqueia ano em planejamento/encerrado e explica o motivo (MVP).
3. US2 (T007–T008) → criação recusada no sistema para ano não ativo/de outra escola; guarda explícita na página.
4. US3 (T009–T010) → fluxo do ano ativo/cópia/permissões e troca de escola/visão agregada preservados.
5. Polish (T011–T014) → `tsc`, `eslint`, `next build`, QA manual do quickstart, `AGENTS.md` e diff final.

### Parallel Team Strategy

1. Time conclui Fundação (T001–T002).
2. Dividir:
   - Dev A: US1 (T003–T006) → US2 UI (T008) → US3 (T009–T010) (arquivo `page.tsx`).
   - Dev B: US2 servidor (T007 em `src/lib/actions/turmas.ts`) em paralelo e revisão do fluxo de cópia/permissões.
   - Dev C: preparar SQL de apoio/QA do quickstart e revisar acessibilidade/responsividade.
3. Integrar e executar Polish em conjunto.

---

## Notes

- Sem tasks de teste automatizado: o projeto não possui suíte; a validação usa `npx tsc --noEmit`, `npx eslint`, `npx next build`, smoke dos helpers puros e o [quickstart.md](./quickstart.md).
- 0 migrations, 0 novas dependências npm, 0 rotas/módulos de aba novos, 0 novos recursos de permissão, 0 alterações no Censo.
- O estado das tasks deve ser atualizado para `[X]` conforme a implementação avançar (T014).
- T003–T006, T008–T010 editam o mesmo arquivo (`page.tsx`) e devem ser executadas em sequência; T007 é o único código de produção fora desse arquivo.
