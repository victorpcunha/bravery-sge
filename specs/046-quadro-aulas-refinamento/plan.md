# Implementation Plan: Quadro de Aulas — Refinamento

**Branch**: `main` | **Date**: 2026-12-05 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/046-quadro-aulas-refinamento/spec.md`

## Summary

Refinamento operacional do Quadro de Aulas em seis frentes: reset confiável do formulário de cadastro, edição de célula por popover em até 2 cliques, vigência limitada ao calendário da etapa, grade sem rolagem lateral em 1366×768, Aulas Extras restritas a sábados letivos e `TimePicker` editável por digitação. A implementação concentra-se em duas telas, Server Actions existentes, um helper puro de calendário e a reescrita de um componente de UI. **Correção pós-QA (2026-12-06)**: preservar o form ao trocar de módulo, limpar o `DatePicker` vazio e suportar atividades complementares no quadro de turmas complementares puras. **Correção pós-QA (sábado/extras)**: sábado da grade fixo apenas para sábados letivos, Aulas Extras substituindo a grade na data e frequência de extras integrada ao Diário/Boletim/Rendimento. **1 migration (follow-up) + 0 novas dependências npm.**

## Technical Context

**Language/Version**: TypeScript 5 + Next.js App Router (listagem e cadastro em client components + Server Actions)

**Primary Dependencies**: shadcn/ui (`Table`, `Select`, `Popover`, `Tooltip`, `Command`, `Input`, `Button`, `Badge`), `PageContainer/PageHeader/PageSection`, `FormCard`, `StatusBadge`, `DatePicker`, `TimePicker`, `Combobox`, Supabase via `getSupabaseAdmin()`, `lucide-react` (`Pencil`, `Trash2`, `Plus`, `ChevronLeft`, `AlertCircle`, `CalendarDays`, `Clock`, `Save`)

**Storage**: PostgreSQL. Feature original apenas em leitura; o follow-up adiciona `atividade_complementar_codigo VARCHAR(5)` em `quadro_aulas_horarios` e `quadro_aulas_extras_horarios` (`supabase-migrations/patch_quadro_aulas_atividades_complementares.sql`). Nenhum dado duplicado além do código da atividade.

**Testing**: `npx tsc --noEmit` + `npx next build` + roteiro `quickstart.md` (repo sem framework de testes; build verde é o gate) + verificação manual em 1366×768 e em viewport estreita.

**Target Platform**: Web responsiva. Grade sem rolagem horizontal em 1366×768; rolagem horizontal permitida apenas abaixo da largura mínima da grade (mobile/tablet).

**Project Type**: Web application (Next.js, feature-based)

**Performance Goals**: resolução do calendário em 1 chamada por turma e em lote na listagem (sem N+1); popover com estado local e conflito verificado só ao atribuir aula; grade com truncamento CSS (sem medir texto em JS); até ~7 dias × ~12 aulas por quadro.

**Constraints**: Server Actions com `'use server'` + `getSupabaseAdmin()`; `pessoaId` + auditoria preservados nas escritas; permissão `gestao-turmas.quadro-aulas`; tokens Tailwind v4 (sem hex); dark mode; comparação de datas por string `YYYY-MM-DD`; nenhuma nova dependência; componentes oficiais do Design System.

**Scale/Scope**: 2 telas (`quadro-aulas/page.tsx`, `quadro-aulas/cadastro/page.tsx`) + 1 action (`quadro-aulas.ts`) + 1 helper puro (`quadro-calendario.ts`) + 1 componente de feature (`celula-aula-popover.tsx`) + reescrita de `time-picker.tsx` + 1 migration de follow-up. Atividades usam o catálogo INEP existente (`src/data/censo/atividades-complementares.ts`).

## Constitution & Product Experience Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Constitution

- **I. Server Actions First** — leitura de calendário e validação de remoção em `quadro-aulas.ts`; escritas continuam em Server Actions, sem API Routes. ✅
- **II. Security First** — mutações mantêm `validarPermWrite('gestao-turmas.quadro-aulas', ...)`; leituras de calendário são escopadas pela turma da escola; erro de frequência orienta a ação no Diário. ✅
- **III. Multi-Tenant** — `school_id` permanece no quadro; calendário resolvido pelo `ano_letivo_id` e `etapa_ensino_id` da turma, incluindo união multietapa. ✅
- **IV/V/VI. Tokens, Dark Mode, shadcn** — sem hex; `Popover`, `Tooltip`, `Select`, `Table`, `Input`, `Button`, `StatusBadge`, `FormCard`; estados de conflito com tokens semânticos. ✅
- **VII. Migrations** — a feature original não altera schema; o follow-up de atividades adiciona uma coluna nullable em duas tabelas com migration versionada e aplicação via SQL Editor. ✅
- **VIII. Auditability** —`updateQuadroAula` continua auditando o estado final; preservação de IDs não altera o payload auditado. ✅
- **IX. Feature-Based** — código em `gestao-turmas/quadro-aulas/`, `components/quadro-aulas/` e `lib/actions/quadro-aulas.ts`. ✅
- **X. No New Patterns** — reset segue `matriculas/cadastro/content.tsx`, com guard adicional de `pathname` para não resetar na troca de módulo; `TimePicker` segue `DatePicker`; popover segue padrão shadcn já usado; validação de conflito reutiliza `validarConflitosProfessor`. ✅
- **XI. Design System First** — reutiliza componentes oficiais; `CelulaAulaPopover` é componente de feature (não promovido a oficial); `TimePicker` permanece em `components/ui/` e será documentado no catálogo. ✅

### Product Experience

- **PE-101/704** → popover na própria célula; disciplina em 1 clique e professor automático quando único, concluindo em até 2 cliques.
- **PE-102/904** → célula vazia, preenchida e conflito com estados visuais distintos; quadro fora do calendário sinalizado na tela e na listagem.
- **PE-103** → popover contém apenas Disciplina, Professor (condicional) e lixeira.
- **PE-201/205** → ordem mantida (Identificação → Quadro → Aulas Extras); regra de datas junto ao campo e truncamento com tooltip na grade.
- **PE-204** → professor só aparece quando há mais de um; com um único professor, seleção automática.
- **PE-401/402/403** → lixeira sem confirmação (exceto bloqueio por frequência); mensagens com faixa permitida e motivo; feedback imediato ao selecionar.
- **PE-501** → quando a turma tem sábado mas não há sábado letivo, a ausência do card é explicada por uma dica discreta fora do card, sem renderizar “Aulas Extras”.
- **PE-602/604** → grade cabe em 1366×768; horário e dias vêm primeiro; truncamento não esconde a informação (tooltip).
- **PE-902** → popover fecha com `Esc`, foco retorna à célula; `TimePicker` aceita teclado e lista; lixeira é focável.
- **PE-905** → mensagens diretas: faixa de datas do calendário, conflito com horário e bloqueio por frequência com instrução no Diário.

## Project Structure

### Documentation (this feature)

```text
specs/046-quadro-aulas-refinamento/
├── plan.md              # This file
├── research.md          # Decisões e alternativas (Phase 0)
├── data-model.md        # Estruturas derivadas e fluxos (Phase 1, sem DDL)
├── quickstart.md        # Roteiro de verificação manual
├── contracts/           # Contratos de actions e componentes
└── tasks.md             # Execução por user story (/speckit.tasks)
```

### Source Code (repository root)

```text
src/
├── app/(app)/gestao-turmas/quadro-aulas/
│   ├── page.tsx                 # MOD: badge "Fora do calendário" na listagem
│   └── cadastro/page.tsx        # MOD: reset por aba, popover, grade fixa,
│                                #       validação de datas, Aulas Extras só sábado
├── components/
│   ├── quadro-aulas/
│   │   └── celula-aula-popover.tsx   # NEW: popover de disciplina/professor/lixeira
│   └── ui/
│       └── time-picker.tsx           # MOD: input editável + listas em popover
├── lib/
│   ├── quadro-calendario.ts          # NEW: helpers puros de calendário/faixa/sábados
│   └── actions/
│       └── quadro-aulas.ts           # MOD: contexto do calendário, badge em lote,
│                                     #       sync de horários preservando IDs,
│                                     #       validação de remoção com frequência
└── ...
```

**Structure Decision**: manter a feature no módulo existente de Quadro de Aulas. O helper `src/lib/quadro-calendario.ts` fica neutro (sem `'use server'`) para ser reutilizado e testável; a action faz apenas I/O. `CelulaAulaPopover` fica em `components/quadro-aulas/` por ser específico da grade. `TimePicker` continua genérico em `components/ui/`.

## Phases

### Phase 0 — Fundação de calendário e persistência (desbloqueia US1, US2, US4, US5, US6)

- Criar `src/lib/quadro-calendario.ts`: normalização de `YYYY-MM-DD`, interseção de etapas, união multietapa, faixa mínima/máxima, expansão de eventos `dia_letivo`, filtro de sábados e fallback para o ano letivo.
- Criar `getContextoCalendarioTurma(turmaId, schoolId?)` em `quadro-aulas.ts`: retorna `{ faixaInicio, faixaFim, origem, temSabadoTurma, sabadosLetivos }` usando turma → ano letivo → calendários aplicáveis → eventos. Quando `schoolId` for informado, validar `turma.school_id` para impedir leitura cross-tenant. Reaproveitar em `getDiasExtrasDoCalendario`, que passa a retornar **somente sábados**.
- Refatorar `updateQuadroAula` para sincronizar horários por chave estável (`dia_semana|hora_inicio|hora_fim`): preservar IDs inalterados, inserir novos, atualizar alterados e inativar ausentes. Antes de remover/alterar um horário com frequência em `academico_frequencias_aula`, lançar erro com a orientação já usada em `removerDataExtra`.
- Criar `validarRemocaoAula(horarioId)` (ou equivalente) para pré-checagem no popover, retornando `{ bloqueado, motivo }`.
- Enriquecer `getQuadrosAulas` com `calendario_inconsistente`, resolvendo calendários em lote por `ano_letivo_id`/etapas (sem consulta por linha).

### Phase 1 — Reset confiável do cadastro (US1)

- Em `cadastro/page.tsx`, manter `useSearchParams()` para `editId`; adicionar `useTabActive()`, `isEditingRef` (capturado no mount) e `wasTabActiveRef`, replicando exatamente `matriculas/cadastro/content.tsx:180-287`.
- Adicionar `resetCreateForm()` com todos os estados do formulário: turma, datas, tempo de aula, intervalos, grade, conflitos, extras, contexto de calendário, carregamentos e flags de inicialização.
- Resetar somente quando `wasTabActiveRef.current && !tabActive && !isEditingRef.current`: turma, datas, tempo de aula, intervalos, grade, conflitos, extras, contexto de calendário e estados de carregamento. Manter apenas o ano letivo ativo como contexto somente leitura.
- Não trocar `editId` por `useTabParams()`: os params de aba cobrem apenas segmentos de rota, não query string; o padrão do repo é capturar o modo em ref e aceitar a oscilação do `useSearchParams` em segundo plano.
- Garantir que edição não seja limpa ao navegar por outra aba e voltar; cenário `novo → editar → novo` deve abrir vazio.

### Phase 2 — Vigência limitada ao calendário (US6)

- Ao selecionar turma (e ao carregar edição), chamar `getContextoCalendarioTurma` e guardar a faixa aplicável.
- `DatePicker` de Data Inicial/Data Final usa `min`/`max` da faixa; exibir a origem (“Calendário da etapa” ou “Ano letivo”) e o intervalo permitido junto aos campos.
- Validar no cliente e no server: `dataInicial >= faixaInicio` e `dataFinal <= faixaFim` (quando houver faixa); bloquear salvamento com mensagem que informe o intervalo.
- Na edição de quadro legado fora da faixa, exibir aviso inline e impedir salvar até corrigir; na listagem, mostrar badge “Fora do calendário” junto ao status.

### Phase 3 — Popover de edição da célula (US2)

- Criar `CelulaAulaPopover` com: Select de disciplina; Select de professor somente quando houver > 1 professor; botão lixeira; estados de célula vazia/preenchida/conflito.
- Incluir `horario_id` nas células da grade (derivado de `HorarioRow.id`) para pré-checar frequência na remoção.
- Fluxo: selecionar disciplina resolve professor único automaticamente e fecha; com múltiplos, mantém aberto para escolher professor; lixeira remove a célula (ou bloqueia com toast quando houver frequência) e fecha.
- Reutilizar `validarConflitosProfessor`; conflito continua sinalizado na célula e bloqueando “Salvar Quadro”, sem impedir a edição local.
- Acessibilidade: `Esc` fecha e devolve foco à célula; Selects e lixeira navegáveis por teclado; popover não cobre a célula de forma a impedir a leitura do contexto.

### Phase 4 — Grade sem rolagem lateral em 1366×768 (US3)

- Aplicar `table-fixed` + `w-full` na tabela e `<colgroup>` com primeira coluna de horário (~88–96px) e dias com largura igual.
- Remover `min-w-[180px]` das células; usar `min-w-0`, `truncate` e `Tooltip` no nome da disciplina/professor.
- Manter `overflow-x-auto` no wrapper com `min-w` da tabela apenas para viewports estreitas (ex.: `min-w-[720px]`); em 1366×768 não deve haver rolagem horizontal.
- Preservar coluna de horário sticky, `rowSpan` dos intervalos, separadores entre dias e estados de conflito sem estourar a célula.

### Phase 5 — Aulas Extras somente em sábado (US4)

- Derivar o card de `temSabadoTurma && sabadosLetivos dentro da vigência`; não renderizar o card quando qualquer condição falhar.
- Quando a turma tiver sábado mas o calendário não tiver sábado letivo, mostrar dica discreta abaixo da grade (não um card “Aulas Extras”).
- Filtrar a grade para nunca exibir coluna de sábado quando a turma não tiver sábado, mesmo com dados legados.
- Recalcular o contexto ao alterar turma, ano ou faixa de datas; preservar edição de aulas extras existentes dentro do período.
- Manter `saveExtrasDoQuadro`/`removerDataExtra` e o bloqueio por frequência já existente; a remoção de data extra continua usando `ConfirmDialog` apenas quando não há frequência.

### Phase 6 — TimePicker editável (US5)

- Reescrever `components/ui/time-picker.tsx` no padrão do `DatePicker`: `Input` com máscara `HH:MM` + `Popover` com listas de horas e minutos.
- Aceitar digitação parcial durante o preenchimento; aplicar `onChange` apenas com valor válido (`00:00`–`23:59`); em valor inválido, manter o último valor válido e indicar o formato esperado.
- Listas com hora e minuto (minutos em passos de 5, mais o minuto digitado quando não múltiplo de 5); clique preenche o valor; `Enter` confirma o texto; `Esc` fecha sem perder o último valor válido.
- Manter a API atual (`value`, `onChange`, `disabled`, `placeholder`, `ariaLabel`) para não impactar Identificação nem Aulas Extras.
- Documentar o comportamento no catálogo do Design System (`specs/002-design-system/catalog.md`, seção de formulários).

### Phase 7 — Regressões e gates

- Verificar que salvar o quadro continua auditando e que o Diário/Fechamento seguem lendo as mesmas aulas.
- Verificar que a preservação de IDs não altera conflito, status, listagem ou extras.
- Rodar `npx tsc --noEmit`, `npx next build` e o `quickstart.md` completo.
- Revisar `grep` por `min-w-[180px]`, selects inline na grade, `type="date"` e `useSearchParams` no cadastro.

### Phase 8 — Correções pós-QA (2026-12-06)

- **Reset**: comparar também `pathname === '/gestao-turmas/quadro-aulas'` antes de resetar; trocar de módulo mantém a entrada e o formulário.
- **DatePicker**: ao receber `value` vazio, limpar `date`/`inputValue`; ao apagar o texto, emitir `onChange('')`. Evita data “fantasma” no estado vazio.
- **Atividades complementares**: `getItensQuadroDaTurma` resolve `tipos_turma`; se for puramente “Atividade Complementar”, retorna itens do catálogo com base em `atividade_complementar_1..6`; senão retorna disciplinas.
- **Persistência**: `atividade_complementar_codigo` entra em `HorarioRow`, `AulaExtra`, inserts/updates/sincronização e extras; constraints impedem atividade + disciplina simultâneas e exigem 5 dígitos.
- **UI**: popover recebe `tipoItem`/`ItemOption`/`professoresPorItem`; labels mudam para “Atividade complementar”; professores são filtrados por `atividades_ids` em turmas complementares puras.
- **Escopo**: sem alterações no Diário/Frequência para atividades; turmas curriculares/mistas permanecem inalteradas.

### Phase 9 — Correção pós-QA: sábado fixo, override e frequência de extras (2026-12-06)

- **Regra**: a coluna de sábado vale apenas para sábados `dia_letivo` da etapa dentro da vigência; data com ao menos uma aula extra ativa substitui a grade daquele sábado (data extra vazia não substitui).
- **UI**: aviso no card da grade com a regra de precedência; tooltip no cabeçalho “Sábado”; badges “Substitui a grade”/“Segue a grade” por data no card de extras; sem confirmação de duplicidade.
- **Diário/Plano**: `getAulasDaTurma` e `listarDiasComAula` filtram sábados letivos e datas com extras; `getEstatisticasFrequencia` inclui extras e sábados letivos.
- **Frequência de extras**: helper `quadro-aulas-consulta.ts` resolve disciplina em grade/extras, valida a turma e fornece horários ativos para Boletim/Rendimento.
- **Save de extras**: `saveExtrasDoQuadro` sincroniza por chave estável (`horário + disciplina/atividade`), preserva IDs e bloqueia alteração/remoção com frequência.
- **Sem migration nova**: usa as tabelas de extras existentes; auditar frequências órfãs/duplicadas antes do deploy.

## Complexity Tracking

| Decisão | Alternativa descartada | Motivo |
|---|---|---|
| Preservar IDs de horários inalterados no save | Manter soft-inactivate + reinserir tudo | Reinserir órfãos quebra o vínculo com `academico_frequencias_aula` (FR-015); a sincronização por chave evita perda histórica sem migration |
| Bloquear remoção/alteração de aula com frequência | Excluir frequência automaticamente | Perda silenciosa de dados; o padrão existente de `removerDataExtra` já exige ação explícita no Diário |
| Sábados derivados do calendário em tempo real | Persistir bloqueios/card no quadro | O calendário muda fora do quadro; derivação evita dados obsoletos e mantém o comportamento da spec 030 |
| Badge “Fora do calendário” calculado em lote | Coluna/flag no banco | Sem migration/backfill; o calendário é a fonte de verdade e pode mudar |
| `table-fixed` + `colgroup` + truncamento | Cards responsivos por dia | A grade precisa de leitura cruzada dia×horário; cards quebrariam a comparação visual |
| Input editável no `TimePicker` (padrão DatePicker) | `<input type="time">` nativo ou nova dependência | Mantém o Design System, evita comportamento inconsistente do navegador e não adiciona deps |
| Popover local por célula | Edição em Dialog/Sheet | O popover mantém o contexto da grade e atende ao limite de 2 cliques (PE-704) |
