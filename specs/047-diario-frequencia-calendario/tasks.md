# Tasks: DiÃ¡rio de Classe â€” Dias Letivos do CalendÃ¡rio da Etapa e KPIs

**Input**: Design documents from `/specs/047-diario-frequencia-calendario/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/calendario-diario-actions.md`, `quickstart.md`

**Tests**: o repositÃ³rio nÃ£o possui runner de testes e a spec nÃ£o solicitou TDD. NÃ£o foram geradas tarefas de teste automatizado; a validaÃ§Ã£o Ã© feita por `npx tsc --noEmit`, `npx next build`, `npm run lint` e pelo roteiro manual `quickstart.md`.

**Organization**: tarefas agrupadas por histÃ³ria de usuÃ¡rio para permitir implementaÃ§Ã£o e validaÃ§Ã£o independentes.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: pode rodar em paralelo (arquivos diferentes, sem dependÃªncia de tarefa incompleta)
- **[Story]**: histÃ³ria de usuÃ¡rio (`US1`..`US4`)
- Cada tarefa inclui caminho de arquivo exato

## Path Conventions

Projeto Ãºnico Next.js: `src/`, `specs/`, `supabase-migrations/` na raiz do repositÃ³rio.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: confirmar o baseline e o escopo sem alteraÃ§Ãµes estruturais.

- [X] T001 Rodar o baseline na raiz do repositÃ³rio (`package.json`, `src/`, `specs/`): `npx tsc --noEmit`, `npx next build` e `npm run lint`; anotar a contagem de rotas do build e os achados de lint prÃ©-existentes para comparar ao final.
- [X] T002 [P] Confirmar que a feature nÃ£o terÃ¡ migration nem dependÃªncia nova: revisar `package.json` e o diretÃ³rio `supabase-migrations/`, registrando que nenhum arquivo serÃ¡ adicionado.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: criar o cÃ¡lculo Ãºnico de dias letivos, o contexto server-side e as actions que alimentam todas as histÃ³rias.

**âš ï¸ CRITICAL**: nenhuma histÃ³ria de usuÃ¡rio deve comeÃ§ar antes desta fase.

- [X] T003 Reescrever `src/lib/calendario-utils.ts` como calculador puro canÃ´nico, conforme `contracts/calendario-diario-actions.md` Â§1: exportar `TipoEventoDia`, `EventoDia`, `FonteCalendario`, `OpcoesDiasLetivos`, `DiaCalendarioLetivo`, `classificarDia`, `listarDiasDoIntervalo`, `listarDiasLetivos`, `listarDiasLetivosDoMes`, `contarDiasLetivosNoIntervalo`, `getDiasLetivosPorMes` e `getTotaisPeriodos`. Usar apenas strings `YYYY-MM-DD` (sem `Date.toISOString()`), precedÃªncia `recesso/nao_letivo > dia_letivo > padrÃ£o Segâ€“Sex`, filtro opcional de `etapaRefs` e de `diasFuncionamento` (0..6). Reutilizar `normalizarData`, `listarDatas`, `ehSabado`, `indiceDiaSemana` e `eventoAplicavel` de `src/lib/quadro-calendario.ts`.
- [X] T004 [P] Ajustar `src/lib/quadro-calendario.ts`: adicionar `tipo?: string` em `EventoFaixa` e fazer `listarSabadosLetivos` ignorar eventos cujo `tipo` nÃ£o seja `dia_letivo`; manter o comportamento atual para eventos sem `tipo` (compatibilidade com chamadas existentes).
- [X] T005 Atualizar `src/app/(app)/gestao-academica/estrutura-academica/TabCalendarios.tsx` para consumir `src/lib/calendario-utils.ts`: remover a funÃ§Ã£o local `contarDiasLetivosNoIntervalo` (linhas ~71â€“93) e o uso de `gerarDiasCalendario`; montar `FonteCalendario` com `selectedCalendario` + `eventos`; calcular o KPI total e os cards de `periodo_avaliativo` com `contarDiasLetivosNoIntervalo` compartilhado. Manter os textos e o layout atuais.
- [X] T006 Atualizar `src/app/(app)/gestao-academica/estrutura-academica/TabCalendarios.tsx` para o novo `getDiasLetivosPorMes(fontes, opcoes)`: derivar `etapaRefs` de `selectedCalendario.etapas` (vazio = `null`, sem filtro) e renderizar os badges mensais com `dias`/`totalLetivos` resultantes. Garantir que a soma dos badges mensais seja igual ao KPI total do calendÃ¡rio.
- [X] T007 Criar `src/lib/calendario-turma.ts` (server-only, sem `'use server'`) com `carregarContextoCalendarioTurma(turmaId, schoolId?)`, conforme `data-model.md` Â§3.7: consultar em lote `turmas` (`id`, `school_id`, `ano_letivo_id`, `etapa_ensino_id`, `dias_funcionamento`), `turmas_multietapa`, `academico_etapas_ensino`, `academico_anos_letivos`, `academico_calendarios` e `academico_calendario_eventos`; filtrar calendÃ¡rios por etapas/cÃ³digos; montar `fontes`, `periodos` (`periodo_avaliativo` aplicÃ¡veis), `faixa`, `origem`, `diasFuncionamento` (Ã­ndices via `indiceDiaSemana`), `temSabadoTurma` e `sabadosLetivos`; validar `turma.school_id === schoolId` quando informado.
- [X] T008 Refatorar `getContextoCalendarioTurma` em `src/lib/actions/quadro-aulas.ts` para delegar a `carregarContextoCalendarioTurma` de `src/lib/calendario-turma.ts`, preservando exatamente o tipo pÃºblico `ContextoCalendarioTurma` e o payload enviado ao client (`turmaId`, `schoolId`, `anoLetivoId`, `etapaIds`, `faixa`, `origem`, `temSabadoTurma`, `sabadosLetivos`).
- [X] T009 Reescrever `getDiasLetivosDaTurma` em `src/lib/actions/diario-classe.ts` conforme `contracts/calendario-diario-actions.md` Â§2: assinatura `(turmaId, ano, mes, pessoaId?, schoolId?)`; validar `mes` 1..12, permissÃ£o `gestao-pedagogica.diario-classe.frequencia` (visualizar) e escola; usar `carregarContextoCalendarioTurma`; retornar `DiasLetivosTurmaResultado` com `dias`, `datas`, `totalMes`, `totalCalendarioMes`, `totalPeriodo`, `temPeriodos`, `motivo`, `faixa` e `origem`; classificar `motivo` conforme `data-model.md` Â§5; remover o fallback `gerarDiasUteis`.
- [X] T010 Refatorar `getEstatisticasFrequencia` em `src/lib/actions/diario-classe.ts` para usar `classificarDia` de `src/lib/calendario-utils.ts` no lugar da funÃ§Ã£o privada `resolverTipoDia`; remover `resolverTipoDia` e `carregarSabadosLetivosDaTurma` se ficarem sem uso. Preservar o contrato `EstatisticasFrequencia` e a lÃ³gica de extras/`por_aula`.

**Checkpoint**: cÃ¡lculo, contexto e action prontos; a compilaÃ§Ã£o plena Ã© restaurada em T011 (US1), que atualiza o Ãºnico call-site de `getDiasLetivosDaTurma`.

---

## Phase 3: User Story 1 â€” FrequÃªncia por Dia lista exatamente os dias letivos da etapa (Priority: P1) ðŸŽ¯ MVP

**Goal**: a aba exibe os dias letivos do mÃªs conforme calendÃ¡rio, vigÃªncia e funcionamento da turma, sem dias indevidos nem corte.

**Independent Test**: `quickstart.md` Â§3â€“Â§5 (fevereiro/dezembro/janeiro, setembro, sÃ¡bado e recesso).

### Implementation for User Story 1

- [X] T011 [US1] Atualizar `src/components/diario-classe/frequencia-por-dia.tsx`: adicionar a prop opcional `anoInicial?: number` e usÃ¡-la no estado inicial de `ano`; substituir a chamada antiga de `getDiasLetivosDaTurma(turmaId, ano, mes)` por `getDiasLetivosDaTurma(turmaId, ano, mes, pessoaId, schoolId)`; guardar `DiasLetivosTurmaResultado` em estado; usar `resultado.dias` e `resultado.datas` na tabela desktop e no seletor mobile; remover `semCalendario` e o estado de estatÃ­sticas antigo.
- [X] T012 [US1] Atualizar `src/app/(app)/gestao-pedagogica/diario-classe/[turmaId]/page.tsx` para passar `anoInicial` ao `FrequenciaPorDia`, extraindo o primeiro ano de 4 dÃ­gitos de `turmaInfo.ano_letivo_descricao` (fallback: ano corrente). Garantir que o componente receba tambÃ©m o `turmaId` jÃ¡ existente.
- [X] T013 [US1] Ajustar `src/components/diario-classe/frequencia-por-dia.tsx` para o fluxo de carregamento: usar `Promise.all` entre `getDiasLetivosDaTurma` e `listarFrequenciasDia` (mesmo quando `resultado.dias` estÃ¡ vazio), guardar um `Set<string>` com as datas de `f.dia_letivo` enquanto monta o mapa de status, adicionar um `requestId`/guard para descartar respostas de mÃªs anterior, incluir `pessoaId`/`schoolId` nas dependÃªncias e manter `handleRegistrar`/`handleMarcarTodosDia` atualizando o mapa de frequÃªncias sem quebrar os KPIs derivados.

**Checkpoint**: US1 funcional e testÃ¡vel isoladamente; a lista jÃ¡ deve respeitar calendÃ¡rio, etapa e funcionamento.

---

## Phase 4: User Story 2 â€” KPIs de dias letivos batem com a lista e com CalendÃ¡rios (Priority: P1)

**Goal**: â€œDias letivos no mÃªsâ€ = quantidade listada; â€œTotal do perÃ­odoâ€ = soma dos perÃ­odos avaliativos; ambos pela mesma regra de CalendÃ¡rios.

**Independent Test**: `quickstart.md` Â§6, comparando mÃªs a mÃªs e o total com os badges/cards de CalendÃ¡rios.

### Implementation for User Story 2

- [X] T014 [US2] Implementar a faixa de KPIs em `src/components/diario-classe/frequencia-por-dia.tsx`: â€œDias letivos no mÃªsâ€ = `resultado.totalMes`; â€œTotal do perÃ­odoâ€ = `resultado.totalPeriodo`; â€œDias c/ Registroâ€ = `resultado.datas` que tambÃ©m estÃ£o em `datasComRegistro`; â€œDias Pendentesâ€ = `totalMes - diasComRegistro`. Derivar os dois Ãºltimos com `useMemo` a partir de `datasComRegistro` e `resultado.datas`, sem chamar `getEstatisticasFrequencia`.
- [X] T015 [US2] Adicionar em `src/components/diario-classe/frequencia-por-dia.tsx` a legenda/caption dos KPIs: quando `resultado.temPeriodos` for `true`, indicar â€œSoma dos bimestres do calendÃ¡rioâ€; quando `false`, indicar â€œTotal do calendÃ¡rio (sem bimestres cadastrados)â€; quando `resultado.totalCalendarioMes > resultado.totalMes`, exibir a nota â€œX dia(s) letivo(s) do calendÃ¡rio nÃ£o fazem parte dos dias de funcionamento da turma.â€ (FR-024). Garantir que o KPI do mÃªs seja sempre igual Ã  quantidade de colunas.

**Checkpoint**: US2 funcional; os dois KPIs principais usam a mesma regra da tela de CalendÃ¡rios.

---

## Phase 5: User Story 3 â€” Mensagem de ausÃªncia de dias com atalho para CalendÃ¡rios (Priority: P2)

**Goal**: a mensagem â€œNenhum dia letivo encontrado para este mÃªsâ€ sÃ³ aparece quando o calendÃ¡rio realmente nÃ£o tem letivos; os demais vazios tÃªm orientaÃ§Ã£o prÃ³pria e atalho.

**Independent Test**: `quickstart.md` Â§7, alternando mÃªs sem letivos, mÃªs com letivos, turma sem funcionamento e etapa sem calendÃ¡rio.

### Implementation for User Story 3

- [X] T016 [US3] Em `src/components/diario-classe/frequencia-por-dia.tsx`, substituir o bloco `semCalendario` por `EmptyState` mapeado por `resultado.motivo`: `sem_dias_no_calendario` â†’ tÃ­tulo â€œNenhum dia letivo encontrado para este mÃªsâ€ + aÃ§Ã£o â€œAbrir CalendÃ¡riosâ€ (`/gestao-academica/estrutura-academica`); `sem_calendario` â†’ â€œCalendÃ¡rio da etapa nÃ£o configuradoâ€ + a mesma aÃ§Ã£o; usar `Button asChild` + `Link` e manter `role="status"`/`aria-live` do componente oficial.
- [X] T017 [US3] Ainda em `src/components/diario-classe/frequencia-por-dia.tsx`, implementar os estados `sem_dias_aplicaveis` (â€œNenhum dia letivo aplicÃ¡vel Ã  turma neste mÃªsâ€, com atalhos para CalendÃ¡rios e Turmas) e `sem_funcionamento` (â€œDias de funcionamento da turma nÃ£o configuradosâ€, com atalho para `/gestao-turmas/turmas`); garantir que nenhuma dessas mensagens apareÃ§a durante `loading` e que a mensagem literal de ausÃªncia nÃ£o seja usada nesses casos.

**Checkpoint**: US3 funcional; estados vazios corretos e acionÃ¡veis.

---

## Phase 6: User Story 4 â€” Quadro de Aulas bloqueia datas fora do calendÃ¡rio da etapa (Priority: P2)

**Goal**: o campo bloqueia datas fora da faixa, exibe a faixa permitida e sinaliza quadros legados inconsistentes.

**Independent Test**: `quickstart.md` Â§9 (data inicial/final fora, digitaÃ§Ã£o, quadro legado apÃ³s mudanÃ§a de calendÃ¡rio, fallback do ano letivo).

### Implementation for User Story 4

- [X] T018 [US4] Adicionar `mensagemFaixaPermitida(resolucao: ResolucaoFaixa): string | null` em `src/lib/quadro-calendario.ts`, retornando `Selecione uma data entre DD/MM/AAAA e DD/MM/AAAA, conforme o calendÃ¡rio da etapa.` (ou a variante do ano letivo) e `null` sem faixa; refatorar `validarFaixaQuadro` para reutilizar essa funÃ§Ã£o e nÃ£o duplicar o texto.
- [X] T019 [US4] Corrigir `src/components/ui/date-picker.tsx`: no `handleInputChange`, validar tanto `minDate` quanto `maxDate` antes de chamar `onChange`; se a data digitada estiver fora da faixa, restaurar `inputValue` para o `value` atual formatado (ou vazio) e nÃ£o atualizar o estado do formulÃ¡rio. Manter os dias desabilitados no calendÃ¡rio como jÃ¡ estÃ£o.
- [X] T020 [US4] Atualizar `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx`: usar `mensagemFaixaPermitida` na dica do rodapÃ© e nas mensagens dos campos Data Inicial/Data Final (substituir o genÃ©rico â€œData fora do calendÃ¡rio da etapaâ€); adicionar um banner `role="alert"` visÃ­vel quando `isEditing && (dataInicialFora || dataFinalFora)`, com o texto de inconsistÃªncia e a faixa permitida; manter o bloqueio de salvamento existente.
- [X] T021 [US4] Estender `QuadroListagem` e `getQuadrosAulas` em `src/lib/actions/quadro-aulas.ts` com `faixa_permitida: { inicio: string; fim: string } | null` e `origem_faixa: 'calendario' | 'ano_letivo' | 'sem_limite'`, preenchidos a partir da `resolucao` jÃ¡ calculada em lote; manter `calendario_inconsistente` e o comportamento sem N+1.
- [X] T022 [US4] Atualizar `src/app/(app)/gestao-turmas/quadro-aulas/page.tsx` para exibir no tooltip do badge â€œFora do calendÃ¡rioâ€ a faixa permitida montada com `mensagemFaixaPermitida({ faixa: q.faixa_permitida, origem: q.origem_faixa })`; manter o badge e o texto atual quando nÃ£o houver faixa.

**Checkpoint**: US4 funcional; datas invÃ¡lidas bloqueadas e quadros legados sinalizados.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: preservaÃ§Ã£o de registros, documentaÃ§Ã£o, limpeza e validaÃ§Ã£o final.

- [X] T023 Adicionar em `src/components/diario-classe/frequencia-por-dia.tsx` o banner de registros fora do calendÃ¡rio (FR-022): comparar `datasComRegistro` com `resultado.datas` e exibir em `role="status"` a lista das datas ausentes, com o texto de que os registros foram preservados e nÃ£o sÃ£o editÃ¡veis; nÃ£o incluir essas datas na lista nem nos KPIs.
- [X] T024 [P] Atualizar `AGENTS.md` (seÃ§Ã£o `Progress` do project-summary) com a feature 047, o resumo das regras e as notas â€œ0 migrations; 0 novas deps npmâ€; manter os marcadores SPECKIT apontando para `specs/047-diario-frequencia-calendario/plan.md`.
- [X] T025 Rodar `npx tsc --noEmit` na raiz (`tsconfig.json`, `src/`) e corrigir todos os erros de tipo introduzidos pela nova assinatura/resultado (incluindo imports nÃ£o usados).
- [X] T026 Rodar `npx next build` na raiz (`next.config.*`, `src/app/`) e corrigir erros de build; confirmar que a contagem de rotas Ã© compatÃ­vel com o baseline (nenhuma rota removida).
- [X] T027 Rodar `npm run lint` na raiz (`eslint.config.*`, `src/`) e comparar com o baseline do T001; corrigir apenas achados novos introduzidos pela feature (nÃ£o expandir escopo para achados prÃ©-existentes).
- [ ] T028 Executar o roteiro `specs/047-diario-frequencia-calendario/quickstart.md` Â§3â€“Â§10 em ambiente de desenvolvimento (`npx next dev -p 3001`), registrando o resultado de cada cenÃ¡rio e conferindo os critÃ©rios SC-001..SC-009.
- [X] T029 Verificar responsividade e acessibilidade dos novos estados em `src/components/diario-classe/frequencia-por-dia.tsx` e `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx`: mobile â‰¤768px (seletor de dia, KPIs e aÃ§Ãµes), dark mode, foco por teclado nos atalhos, mensagens nÃ£o dependentes sÃ³ de cor e ausÃªncia de hex hardcoded (`#`) nos arquivos alterados.
- [X] T030 Remover cÃ³digo morto e referÃªncias obsoletas: `gerarDiasUteis` em `src/lib/actions/diario-classe.ts`, `resolverTipoDia`, a funÃ§Ã£o local `contarDiasLetivosNoIntervalo` em `TabCalendarios.tsx` e imports de `getDiasLetivosPorMes`/`gerarDiasCalendario` na assinatura antiga; validar com busca global que nÃ£o restam usos.
- [X] T031 RevisÃ£o final: confirmar 0 migrations em `supabase-migrations/`, 0 mudanÃ§as em `package.json`, `git status` apenas com os arquivos previstos e o resumo de validaÃ§Ã£o registrado.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: comeÃ§a imediatamente.
- **Foundational (Phase 2)**: depende do Setup e bloqueia todas as histÃ³rias.
- **US1 (Phase 3)**: depende da Foundational; integra a action na UI.
- **US2 (Phase 4)**: depende da US1 (mesmo componente e mesmo estado).
- **US3 (Phase 5)**: depende da US1 (mesmo componente e `motivo`).
- **US4 (Phase 6)**: depende apenas da Foundational; pode rodar em paralelo com US1.
- **Polish (Phase 7)**: depende das histÃ³rias desejadas; T023 depende de US1; T024 Ã© independente; T025â€“T031 dependem de todas.

### User Story Dependencies

- **US1 (P1)**: sem dependÃªncia de outra histÃ³ria; depende de T003â€“T010.
- **US2 (P1)**: depende de US1 (T011â€“T013) por compartilhar `frequencia-por-dia.tsx`; os totais jÃ¡ vÃªm da Foundational (T009).
- **US3 (P2)**: depende de US1; usa `resultado.motivo` e o mesmo componente.
- **US4 (P2)**: independente de US1/US2/US3; depende de T004 (sÃ¡bados) e pode comeÃ§ar apÃ³s T003.

### Within Each User Story

- Foundational: T003 â†’ T005/T006; T004 em paralelo; T006 â†’ T007 â†’ T008; T003 â†’ T009 â†’ T010 (T009/T010 no mesmo arquivo, sequenciais).
- US1: T011 â†’ T013; T012 pode ser feito em paralelo com T011/T013 (arquivo diferente), mas a validaÃ§Ã£o depende dos trÃªs.
- US2: T014 â†’ T015 (mesmo arquivo).
- US3: T016 â†’ T017 (mesmo arquivo).
- US4: T018 â†’ T020; T019 em paralelo com T018/T020 (arquivo diferente); T021 â†’ T022 (arquivos diferentes, mas T022 depende do tipo de T021).

---

## Parallel Opportunities

- **Setup**: T002 pode rodar em paralelo com T001 (leitura vs. execuÃ§Ã£o de baseline).
- **Foundational**: T004 pode rodar em paralelo com T003. T005/T006 (mesmo arquivo) sÃ£o sequenciais; T007 depende de T003/T004; T008 depende de T007; T009 depende de T003/T007; T010 depende de T003.
- **ApÃ³s Foundational**:
  - US4 (T018â€“T022) pode rodar em paralelo com US1 (T011â€“T013).
  - US2 (T014â€“T015) e US3 (T016â€“T017) sÃ£o sequenciais entre si e em relaÃ§Ã£o a US1 por compartilharem `frequencia-por-dia.tsx`.
- **Polish**: T024 (AGENTS.md) pode rodar em paralelo com as demais; T025â€“T031 sÃ£o sequenciais.

### Parallel Example: Foundational

```bash
# T003 e T004 em arquivos diferentes
Task: "Reescrever src/lib/calendario-utils.ts como calculador puro canÃ´nico"
Task: "Ajustar src/lib/quadro-calendario.ts (tipo de evento e sÃ¡bados)"
```

### Parallel Example: US4 + US1

```bash
# ApÃ³s a Foundational, US4 pode comeÃ§ar enquanto US1 integra a action
Task: "US4 â€” mensagemFaixaPermitida e DatePicker"
Task: "US1 â€” integrar getDiasLetivosDaTurma em frequencia-por-dia.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. Concluir Setup (T001â€“T002).
2. Concluir Foundational (T003â€“T010).
3. Concluir US1 (T011â€“T013).
4. **STOP e VALIDAR**: executar `quickstart.md` Â§3â€“Â§5.
5. Demonstrar a lista correta e independente de KPIs.

> RecomendaÃ§Ã£o: como US1 e US2 sÃ£o ambas P1 e compartilham o mesmo componente, o MVP recomendado inclui **US1 + US2** (T014â€“T015) antes de demonstrar; a lista sozinha jÃ¡ Ã© um incremento vÃ¡lido, mas os KPIs sÃ£o critÃ©rio de aceite central.

### Incremental Delivery

1. Setup + Foundational â†’ base pronta.
2. US1 â†’ lista correta (MVP mÃ­nimo).
3. US2 â†’ KPIs consistentes (MVP recomendado).
4. US3 â†’ estados vazios acionÃ¡veis.
5. US4 â†’ Quadro validado (pode ser paralelo a US1).
6. Polish â†’ registros Ã³rfÃ£os, documentaÃ§Ã£o, build/lint/quickstart.

### Parallel Team Strategy

- Dev A: US1 â†’ US2 â†’ US3 (mesmo componente, sequencial).
- Dev B: US4 (apÃ³s Foundational), independente.
- ApÃ³s Foundational, T024 (AGENTS.md) pode ser feito por qualquer pessoa.

---

## Notes

- `[P]` sÃ³ foi usado quando os arquivos sÃ£o diferentes e nÃ£o hÃ¡ dependÃªncia de tarefa incompleta.
- US1, US2 e US3 compartilham `src/components/diario-classe/frequencia-por-dia.tsx`; por isso nÃ£o sÃ£o paralelas entre si, embora sejam testÃ¡veis em separado.
- NÃ£o hÃ¡ tarefas de teste automatizado; o gate Ã© `tsc` + `build` + `lint` + `quickstart`.
- Nenhuma migration e nenhuma dependÃªncia npm nova.
- Commitar apÃ³s cada tarefa ou grupo lÃ³gico.
