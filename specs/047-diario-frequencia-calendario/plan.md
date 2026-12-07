# Implementation Plan: Diário de Classe — Dias Letivos do Calendário da Etapa e KPIs

**Branch**: `main` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/047-diario-frequencia-calendario/spec.md`

## Summary

Unificar o cálculo de dias letivos em uma única fonte pura, fazer a aba **Frequência por Dia** listar exatamente os dias letivos do calendário da etapa aplicáveis à turma (respeitando vigência, recessos, não letivos e dias de funcionamento), alinhar os KPIs do mês e do período aos números da tela de **Calendários**, corrigir as mensagens de ausência com atalho e completar a validação de datas do **Quadro de Aulas** (bloqueio no campo, mensagem com a faixa permitida e sinalização de quadros legados inconsistentes).

A abordagem concentra-se em: (1) reescrever `src/lib/calendario-utils.ts` como calculador canônico; (2) extrair o contexto de calendário da turma para um helper server-side reutilizável; (3) reescrever `getDiasLetivosDaTurma` com resultado tipado e motivos explícitos; (4) adaptar a UI da aba diária; (5) fechar as lacunas de UI da validação do Quadro. **0 migrations, 0 novas dependências npm.**

## Technical Context

**Language/Version**: TypeScript 5 + Next.js 16.2.4 (App Router) + React 19.2.4

**Primary Dependencies**: Server Actions (`'use server'`) com `getSupabaseAdmin()`, Supabase JS, shadcn/ui (`Button`, `EmptyState`, `Table`, `Select`, `Tooltip`, `StatusBadge`, `DatePicker`), Tailwind v4, `date-fns`, `lucide-react`, `sonner`. Nenhuma biblioteca nova.

**Storage**: PostgreSQL (Supabase). Leitura de `academico_anos_letivos`, `academico_calendarios`, `academico_calendario_eventos`, `turmas`, `turmas_multietapa`, `academico_etapas_ensino`, `quadro_aulas` e `academico_frequencias_dia`. Nenhuma alteração de schema.

**Testing**: o repo não possui runner de testes. Gates: `npx tsc --noEmit`, `npx next build`, `npm run lint` (comparar com achados pré-existentes) e o roteiro manual `quickstart.md` em 1366×768 e mobile.

**Target Platform**: Web responsiva (desktop 1366×768 como breakpoint principal; mobile com seletor de dia).

**Project Type**: Aplicação web full-stack Next.js (feature-based, Server Actions).

**Performance Goals**:
- Uma carga de contexto por abertura/mudança de mês/turma (~6 consultas em lote), sem N+1 por aluno/dia.
- Cálculo em memória sobre até ~366 datas e poucas centenas de eventos; resposta típica < 500 ms.
- Aba diária deixa de chamar `getEstatisticasFrequencia` (remove uma consulta por carregamento).

**Constraints**:
- Toda leitura/escrita via Server Actions; helpers puros sem `'use server'`.
- Multi-tenant: validar `school_id` da turma e permissão de leitura.
- Datas como strings `YYYY-MM-DD` (sem `toISOString()`).
- Design tokens (sem hex), dark mode, componentes oficiais.
- Nenhuma migration; nenhuma dependência nova; nenhuma API Route.
- Preservar registros de frequência existentes.

**Scale/Scope**:
- 1 componente de feature (`frequencia-por-dia.tsx`), 1 tela de Calendários (`TabCalendarios.tsx`), 2 telas de Quadro (`page.tsx` e `cadastro/page.tsx`), 2 actions (`diario-classe.ts`, `quadro-aulas.ts`), 1 componente UI (`date-picker.tsx`), 2 módulos puros/helper (`calendario-utils.ts` reescrito, `calendario-turma.ts` novo) e `quadro-calendario.ts` (ajustes).
- 1 ano letivo, ~12 meses, ~4 períodos, ~200–250 dias letivos, ~1–2 calendários por etapa.

## Constitution & Product Experience Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Constitution

- **I. Server Actions First** — leitura de calendário/dias e validação do quadro em Server Actions; cálculo puro em `src/lib/calendario-utils.ts` (sem I/O), consumido pela action e pela UI. Nenhuma API Route. ✅
- **II. Security First** — `getDiasLetivosDaTurma` passa a exigir `pessoaId` (permissão `gestao-pedagogica.diario-classe.frequencia`) e `schoolId` (escopo da turma). `getContextoCalendarioTurma` já valida a escola. ✅
- **III. Multi-Tenant** — consultas sempre escopadas por turma/ano/escola; sem hardcode de escola; turmas multietapa resolvidas por interseção de etapas/códigos. ✅
- **IV. Design Tokens** — UI usa tokens (`bg-card`, `text-muted-foreground`, `border-border`, `bg-warning/10` etc.); nenhum hex. ✅
- **V. Dark Mode** — estados de aviso/erro e KPIs usam tokens semânticos; sem cores fixas. ✅
- **VI. shadcn/ui** — `EmptyState`, `Button`, `Select`, `Table`, `Tooltip`, `StatusBadge`, `DatePicker`; nenhum controle nativo estilizado. ✅
- **VII. Database Through Migrations** — nenhuma alteração estrutural; nenhuma migration. ✅
- **VIII. Auditability** — feature de leitura; escritas de calendário/quadro continuam auditadas pelas actions existentes. Nenhum novo evento de auditoria é necessário. ✅
- **IX. Feature-Based Architecture** — `components/diario-classe/`, `app/(app)/gestao-pedagogica/diario-classe/`, `app/(app)/gestao-academica/estrutura-academica/`, `app/(app)/gestao-turmas/quadro-aulas/`, `lib/actions/diario-classe.ts`, `lib/actions/quadro-aulas.ts`. ✅
- **X. No New Patterns** — sem nova lib de estado, UI, autenticação ou persistência; reutiliza Server Actions, `getSupabaseAdmin()`, `DatePicker` e `quadro-calendario.ts`. ✅
- **XI. Design System First** — reutiliza `EmptyState`, `Button`, `StatusBadge`, `Tooltip`, `Table`, `Select`; não cria componente oficial novo. ✅

### Product Experience

| Princípio | Como o plano atende |
|---|---|
| **PE-101** | A aba tem um único objetivo: registrar frequência nos dias que existem. A lista passa a ser a única fonte; a chamada extra de estatísticas sai. |
| **PE-102** | KPIs rotulados (“Dias letivos no mês”, “Total do período”, legenda de bimestres) e estados vazios específicos comunicam o escopo. |
| **PE-201** | Faixa de KPIs antes da tabela; a informação que condiciona a leitura vem primeiro. |
| **PE-202** | KPIs compactos acima da lista, visíveis sem rolagem no desktop. |
| **PE-402** | Quadro: mensagem com a faixa permitida e motivo (calendário da etapa vs. ano letivo); servidor recusa e UI explica. |
| **PE-501** | `EmptyState` com título, descrição e ação para Calendários/Turma nos quatro estados vazios. |
| **PE-502** | `sem_dias_no_calendario` ≠ `sem_dias_aplicaveis` ≠ `sem_funcionamento` ≠ `sem_calendario`; a mensagem literal só aparece no primeiro caso. |
| **PE-601** | Mobile mantém seletor de dia, KPIs e ações; a lista vem do mesmo resultado. |
| **PE-801** | KPIs numéricos resumem; a tabela detalha por dia. |
| **PE-804** | Navegação por mês evidencia a evolução; meses posteriores ao 1º bimestre não têm corte. |
| **PE-901** | Motivos e avisos são textuais (não só cor); badge de fora do calendário tem tooltip. |
| **PE-904** | Células futuras/fora do período/fora do calendário continuam desabilitadas com motivo; registros órfãos são sinalizados. |
| **PE-905** | Mensagens diretas: faixa de datas, dias de funcionamento, calendário não configurado. |

**Trade-off documentado**: calendários que atendem múltiplas etapas exibem, em Calendários, o badge da união das etapas; o Diário de uma turma específica pode ser menor. A diferença é explicada (FR-024). Para o caso padrão (um calendário por etapa), a paridade é exata. Não se adiciona seletor de etapa nesta feature para não ampliar o escopo visual.

## Project Structure

### Documentation (this feature)

```text
specs/047-diario-frequencia-calendario/
├── plan.md              # This file
├── research.md          # Decisões e alternativas (Phase 0)
├── data-model.md        # Entidades existentes e estruturas derivadas (Phase 1, sem DDL)
├── quickstart.md        # Roteiro de validação manual
├── contracts/
│   └── calendario-diario-actions.md
├── checklists/
│   └── requirements.md
└── tasks.md             # (/speckit.tasks — não criado aqui)
```

### Source Code (repository root)

```text
src/
├── app/(app)/
│   ├── gestao-academica/estrutura-academica/
│   │   └── TabCalendarios.tsx              # MOD: usa o calculador único (badges e KPI de período)
│   ├── gestao-pedagogica/diario-classe/
│   │   └── [turmaId]/page.tsx              # MOD: passa anoInicial (ano letivo da turma)
│   └── gestao-turmas/quadro-aulas/
│       ├── page.tsx                        # MOD: tooltip do badge com faixa permitida
│       └── cadastro/page.tsx               # MOD: mensagem de faixa no campo + banner de inconsistência
├── components/
│   ├── diario-classe/
│   │   └── frequencia-por-dia.tsx          # MOD: resultado tipado, KPIs, estados vazios, avisos
│   └── ui/
│       └── date-picker.tsx                 # MOD: valida minDate no input digitado
└── lib/
    ├── calendario-utils.ts                 # REWRITE: calculador puro canônico
    ├── calendario-turma.ts                 # NEW: contexto server-side (turma + calendários + eventos)
    ├── quadro-calendario.ts                # MOD: mensagem de faixa + sábados só dia_letivo
    └── actions/
        ├── diario-classe.ts                # MOD: getDiasLetivosDaTurma tipado + permissão; classificação compartilhada
        └── quadro-aulas.ts                 # MOD: getContextoCalendarioTurma delega ao helper; listagem com faixa
```

**Structure Decision**: manter a feature nos módulos existentes. O cálculo fica em `src/lib/calendario-utils.ts` (puro, client/server-safe). O I/O compartilhado de calendário da turma fica em `src/lib/calendario-turma.ts` (server-only, sem `'use server'`), evitando que a UI receba todos os eventos e evitando duplicar queries entre Diário e Quadro. Nenhum componente oficial novo é necessário.

## Phases

### Phase 0 — Calculador único e Calendários (desbloqueia US1, US2, US3)

**Objetivo**: uma única regra de dias letivos, usada pela tela de Calendários e pelo Diário.

- Reescrever `src/lib/calendario-utils.ts`:
  - tipos `EventoDia`, `FonteCalendario`, `OpcoesDiasLetivos`, `DiaCalendarioLetivo`;
  - `classificarDia` com precedência `recesso/nao_letivo > dia_letivo > padrão`;
  - `listarDiasDoIntervalo`, `listarDiasLetivos`, `listarDiasLetivosDoMes`, `contarDiasLetivosNoIntervalo`, `getDiasLetivosPorMes`, `getTotaisPeriodos`;
  - todas as datas em `YYYY-MM-DD`, sem `Date.toISOString()`;
  - filtro opcional de etapas (`etapaRefs`) e de dias de funcionamento (`diasFuncionamento`).
- Ajustar `src/lib/quadro-calendario.ts`:
  - `EventoFaixa` ganha `tipo?`;
  - `listarSabadosLetivos` ignora eventos que não sejam `dia_letivo`;
  - adicionar `mensagemFaixaPermitida(resolucao)` e reutilizar em `validarFaixaQuadro`.
- Atualizar `TabCalendarios.tsx`:
  - remover `contarDiasLetivosNoIntervalo` local e o import de `getDiasLetivosPorMes` antigo;
  - montar `FonteCalendario` com `selectedCalendario` + `eventos` e `etapaRefs` a partir de `selectedCalendario.etapas` (vazio = sem filtro);
  - badges mensais, KPI total e cards de período usam as funções compartilhadas;
  - garantir que a soma dos badges mensais = KPI total.
- Verificar números antes/depois em uma escola de teste; documentar eventuais diferenças esperadas (sobreposição de eventos, fim de semana explícito).

### Phase 1 — Contexto server-side e `getDiasLetivosDaTurma` (US1, US2)

**Objetivo**: entregar à UI a lista e os totais já calculados, com motivos explícitos e segurança.

- Criar `src/lib/calendario-turma.ts`:
  - `carregarContextoCalendarioTurma(turmaId, schoolId?)` com consultas em lote (turma, `turmas_multietapa`, etapas, ano letivo, calendários, eventos);
  - filtrar calendários aplicáveis por etapas/códigos;
  - montar `fontes` (calendário + eventos), `periodos` (`periodo_avaliativo` aplicáveis), `faixa`, `origem`, `diasFuncionamento` (índices), `temSabadoTurma`, `sabadosLetivos`;
  - validar `turma.school_id` quando `schoolId` for informado.
- Refatorar `getContextoCalendarioTurma` em `quadro-aulas.ts` para delegar ao helper, preservando o contrato público e o payload ao client.
- Reescrever `getDiasLetivosDaTurma` em `diario-classe.ts`:
  - assinatura `(turmaId, ano, mes, pessoaId?, schoolId?)`;
  - validar permissão de leitura (`gestao-pedagogica.diario-classe.frequencia`);
  - retornar `DiasLetivosTurmaResultado` com `dias`, `datas`, `totalMes`, `totalCalendarioMes`, `totalPeriodo`, `temPeriodos`, `motivo`, `faixa`, `origem`;
  - `totalMes` = lista aplicável; `totalCalendarioMes` = sem filtro de funcionamento; `totalPeriodo` = soma dos períodos (ou total do calendário sem períodos);
  - classificar `motivo` conforme `data-model.md` §5;
  - remover fallback `gerarDiasUteis`.
- Refatorar `getEstatisticasFrequencia` apenas para usar `classificarDia` no lugar de `resolverTipoDia` (preservar contrato, extras e KPIs da aba por aula). Remover `resolverTipoDia` e `carregarSabadosLetivosDaTurma` se ficarem redundantes.
- Atualizar chamadas no client.

### Phase 2 — UI da Frequência por Dia (US1, US2, US3)

**Objetivo**: refletir o novo resultado na tela, com KPIs corretos, estados vazios específicos e preservação de registros.

- Em `frequencia-por-dia.tsx`:
  - receber `anoInicial?: number` (ano letivo da turma, derivado de `turmaInfo.ano_letivo_descricao` na página) e usá-lo no estado inicial de `ano`, com fallback para o ano corrente;
  - substituir `semCalendario`/`estatisticas` pelo `DiasLetivosTurmaResultado`;
  - carregar em paralelo `getDiasLetivosDaTurma` e `listarFrequenciasDia` (inclusive quando a lista de dias está vazia);
  - adicionar `requestId`/guard para ignorar respostas de mês anterior;
  - KPIs: “Dias letivos no mês”, “Total do período”, “Dias c/ Registro”, “Dias Pendentes”;
  - derivar “Dias c/ Registro”/“Pendentes” do mapa de frequências ∩ `resultado.datas` (sem nova action);
  - nota quando `totalCalendarioMes > totalMes` (FR-024);
  - banner `role="status"` com datas de registros fora do calendário (FR-022);
  - `EmptyState` por motivo, com atalho para `/gestao-academica/estrutura-academica` (Calendários) e `/gestao-turmas/turmas` quando o problema for a turma;
  - manter tabela desktop, seletor mobile e ações existentes;
  - `readOnly`, períodos de matrícula, dias futuros e tooltips preservados.
- Remover a chamada a `getEstatisticasFrequencia` desta aba (a aba por aula continua usando).
- Garantir que a mensagem literal “Nenhum dia letivo encontrado para este mês” só apareça em `sem_dias_no_calendario` e nunca durante o loading.

### Phase 3 — Quadro de Aulas (US4)

**Objetivo**: bloquear datas fora do calendário no campo e sinalizar quadros legados.

- `date-picker.tsx`: validar `minDate` e `maxDate` no input digitado; em data inválida, restaurar o texto do valor atual e não chamar `onChange`.
- `quadro-aulas/cadastro/page.tsx`:
  - usar `mensagemFaixaPermitida` para a mensagem do campo e para o rodapé;
  - exibir a mensagem exata nos campos de Data Inicial/Final quando fora da faixa;
  - adicionar banner `role="alert"` na edição quando `dataInicialFora || dataFinalFora`, com a faixa permitida;
  - manter o bloqueio de salvamento (servidor já valida) e o fluxo de correção.
- `quadro-aulas/page.tsx`:
  - usar `faixa_permitida`/`origem_faixa` no tooltip do badge “Fora do calendário”;
  - manter o badge existente.
- `quadro-aulas.ts`:
  - `getQuadrosAulas` inclui `faixa_permitida` e `origem_faixa` no retorno em lote;
  - `createQuadroAula`/`updateQuadroAula` continuam usando `validarFaixaQuadro` (sem alteração de contrato).
- Verificar que um quadro salvo antes de uma mudança de calendário passa a ser sinalizado na próxima abertura e que salvar com datas antigas é recusado.

### Phase 4 — Validação e fechamento

- `npx tsc --noEmit`.
- `npx next build`.
- `npm run lint` (comparar achados com o baseline; não introduzir novos).
- Executar `quickstart.md` completo (seções 3–10).
- Conferir:
  - 0 migrations;
  - 0 dependências npm novas;
  - 0 hex hardcoded;
  - dark mode nos novos avisos/estados vazios;
  - mobile (seletor de dia e KPIs).
- Atualizar `AGENTS.md` (marcadores SPECKIT) e, se necessário, o resumo do módulo.

## Riscos e mitigação

| Risco | Impacto | Mitigação |
|---|---|---|
| Mudança de precedência de eventos altera badges existentes | Números de Calendários podem mudar em casos de sobreposição | QA antes/depois com dados reais; a mudança é intencional (recesso prevalece). Documentar na entrega. |
| Calendário multi-stage tem badge de união; Diário de uma turma pode diferir | Usuário acha que há inconsistência | Nota explicativa (FR-024) e tooltip; caso padrão (1 etapa) tem paridade exata. |
| Resposta assíncrona de mês anterior sobrescreve a atual | Lista errada após troca rápida de mês | `requestId`/`AbortController` no `carregar`; só aplica o último resultado. |
| `getDiasLetivosDaTurma` sem `schoolId`/`pessoaId` em chamadas antigas | Leitura cross-tenant ou sem permissão | Atualizar todos os call-sites; parâmetros opcionais mantêm compatibilidade, mas a UI sempre envia. |
| `DatePicker` passa a rejeitar digitação abaixo do mínimo | Usuário pode achar que “não digita” | Restaurar o valor anterior e mostrar a faixa permitida no formulário; dias inválidos já ficavam desabilitados. |
| Registros fora do calendário não aparecem como colunas | Usuário não encontra o lançamento | Banner com as datas e texto de preservação; registros permanecem no banco. |
| Cálculo por mês recarrega contexto a cada troca | Latência perceptível | Consultas em lote (~6) e cálculo em memória; sem N+1. Se necessário, cache por `turmaId+ano` no componente. |
| `getEstatisticasFrequencia` continua com loop próprio | Divergência de classificação na aba por aula | Substituir `resolverTipoDia` por `classificarDia`; preservar o restante do contrato. |

## Complexity Tracking

Nenhuma violação constitucional. Não há necessidade de justificar complexidade adicional: a feature reutiliza padrões existentes (Server Actions, helpers puros, `DatePicker`, `EmptyState`) e não introduz migrations, dependências ou novos padrões arquiteturais.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| — | — | — |
