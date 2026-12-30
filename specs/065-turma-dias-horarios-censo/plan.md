# Implementation Plan: Dias e Horários de Funcionamento da Turma e Regra do Censo (Campos 7 a 13)

**Branch**: `065-turma-dias-horarios-censo` | **Date**: 2026-12-30 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/065-turma-dias-horarios-censo/spec.md`

**Note**: This template is filled in by the `/speckit.plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

Ajustar a configuração de funcionamento da Turma para atender à regra do Censo Escolar 2026 (Registro 20, campos 7 a 13) e melhorar o modal de cadastro:

1. **Modal de Turma**: consolidar os cards **"Turno da Turma"** e **"Dias de Funcionamento"** em um único card **"Turnos e Dias de funcionamento"**. A seleção de **Turno** com **Horário Inicial/Final** permanece. Dentro dele, o subcard **"Dias e Horários de Funcionamento"** mantém as pills dos dias e adiciona as pills exclusivas **Sim/Não** sob o título **"Todos os dias com mesmo horário?"**.
   - **Sim**: destaque informando que todos os dias selecionados terão o mesmo horário (horário inicial/final do turno), com **Total de horas por dia** e **Carga Horária Semanal** em `HH:MM`.
   - **Não**: lista os dias marcados, cada um com **Horário Inicial** e **Horário Final** obrigatórios, apresentação de **Duração** por dia e campo **Carga Horária Semanal** (soma das durações) em `HH:MM`.
   - Horários seguem a regra do Censo: 24h, horas `00`–`23`, minutos múltiplos de 5 (`00`–`55`), início estritamente anterior ao fim — validados no cliente e de forma autoritativa no servidor.
2. **Persistência**: reutilizar as colunas já existentes `turmas.horario_domingo..horario_sabado` (formato `HH:MM-HH:MM`, nulas para dias não selecionados) como horário efetivo por dia + nova coluna booleana `dias_mesmo_horario` (modo Sim/Não). Migration `supabase-migrations/patch_turma_dias_horarios_censo.sql` adiciona a coluna e faz backfill das turmas legadas com dias + turno válidos (modo Sim).
3. **Censo Escolar**: os campos 7 a 13 do Registro 20 passam a ser preenchidos **exclusivamente** pela configuração de Dias e Horários de Funcionamento da Turma (não mais derivados do Quadro de Aulas), tanto na exportação (`censo.ts`) quanto na validação (`censo-regras.ts`). Para **Presencial (1)** exige-se ao menos um dia válido e valida-se formato/horas/minutos/ordem; para **Semipresencial (2)/EAD (3)** os sete campos saem nulos e a validação não exige horários nem acusa configuração interna. A checagem de turmas duplicadas passa a usar a mesma fonte. O restante do layout do Registro 20 e dos demais registros não muda.
4. **Compatibilidade**: `dias_funcionamento` e `turnos` mantêm formato/rótulos atuais; a **Cópia de Turmas** passa a copiar também `dias_mesmo_horario` (as colunas `horario_*` já são copiadas); auditoria existente registra os diffs automaticamente.

Abordagem técnica: módulo neutro `src/lib/turma-horarios.ts` (catálogo de dias, validação do Censo, cálculo de duração/carga, montagem dos campos efetivos e mapeamento de exportação/validação) reutilizado por `TurmaForm` (via novo subcomponente `src/components/turmas/dias-horarios-funcionamento.tsx`), `src/lib/actions/turmas.ts`, `src/lib/actions/censo.ts` e `src/lib/actions/censo-regras.ts`. **1 migration; 0 novas deps npm; 0 novas rotas/permissões.**

## Technical Context

**Language/Version**: TypeScript 5.x + React 19.2, Next.js 16.2.4 (App Router, conforme `node_modules/next/dist/docs/`), Node.js 24.

**Primary Dependencies**: Next.js Server Actions, Supabase (`@supabase/supabase-js` via `getSupabaseAdmin()`), shadcn/ui (`Input` readOnly, `Label`, `PillToggleGroup` existente), `TimePicker` oficial (`src/components/ui/time-picker.tsx`), ícones `lucide-react` (`Clock`, `CalendarClock`/`Calendar`), Sonner. Nenhuma dependência nova.

**Storage**: PostgreSQL (Supabase).
- **Migration nova** `supabase-migrations/patch_turma_dias_horarios_censo.sql` (**aplicar via SQL Editor**):
  - `ALTER TABLE turmas ADD COLUMN IF NOT EXISTS dias_mesmo_horario BOOLEAN NOT NULL DEFAULT TRUE;`
  - Backfill idempotente das colunas `horario_domingo..horario_sabado` apenas para turmas com todas as sete colunas nulas e `turnos[0]` com `horario_inicial`/`horario_final` válidos (`HH:MM`, regra dos 5 min, início < fim), preenchendo os dias presentes em `dias_funcionamento` (normalização de acentos/`-feira` em SQL); preserva `horario_*` já existentes.
- Colunas existentes reutilizadas: `turmas.turnos` (JSONB `[{ turno, horario_inicial, horario_final }]`), `turmas.dias_funcionamento` (JSONB array de rótulos), `turmas.horario_domingo..horario_sabado` (`VARCHAR(11)`, `HH:MM-HH:MM`).

**Testing**: o projeto não possui suíte automatizada. Verificação por `npx tsc --noEmit`, `npx eslint` nos arquivos novos/alterados, `npx next build`, smoke em Node dos helpers puros de `src/lib/turma-horarios.ts` (sem banco) e QA manual guiado por [quickstart.md](./quickstart.md) (cenários 3.1–3.15 + SQL de apoio).

**Target Platform**: Web — desktop predominante 1366×768; responsivo de 320 px a telas maiores, sem rolagem horizontal; compatível com dark mode via tokens.

**Project Type**: Aplicação web single project (Next.js full-stack: Server Actions + client components).

**Performance Goals**:
- Cálculo de Duração/Carga semanal e mudança de modo/dia/horário: atualização local imediata (< 100 ms percebida; SC-007 exige < 1 s), sem requisição de rede.
- Exportação do Censo: sem aumento de consultas (remove a consulta a `quadro_aulas_horarios`; mantém as mesmas consultas de turmas).
- Validação do Censo: sem consulta adicional (usa os campos já presentes em `turmas.*`); mesma ordem de grandeza de tempo.
- Salvamento da turma: acréscimo apenas de validação pura em memória + gravação de colunas já existentes; mesmo tempo atual (≤ 2 s).

**Constraints**:
- Regra dos horários do Censo aplicada em todos os horários (turno e por dia): `HH:MM`, 24h (00–23), minutos múltiplos de 5 (00–55), início < fim; horários que cruzam a meia-noite inválidos.
- Validação autoritativa no servidor (`createTurma`/`updateTurma`) com mensagens claras; cliente usa o mesmo módulo neutro para validação inline/feedback.
- Sem campos extras no modo Sim: o horário compartilhado é o Horário Inicial/Final do **Turno** (`turnos[0]`), conforme assumption do spec.
- `dias_funcionamento` mantém os valores atuais (`Domingo`, `Segunda-feira`, ...) para não quebrar calendário/diário/relatórios/matrículas; `turnos` mantém `[{ turno, horario_inicial, horario_final }]` (turno único).
- Censo: campos 7–13 só preenchidos para mediação **Presencial** (`'Presencial'` ou `'1'`); Semipresencial/EAD sempre nulos; fonte única é a configuração da turma (nunca o Quadro de Aulas); ordem/quantidade/separadores do restante do Layout v4 preservados.
- Interfaces `'use server'` exportam somente funções assíncronas; helpers/tipos/constantes ficam em `src/lib/turma-horarios.ts` (neutro).
- Design tokens oficiais apenas (zero hex/bg-white/cinza hardcoded); dark mode por tokens; componentes shadcn oficiais; estado comunicado sem depender só de cor; textos em linguagem simples.
- Migração manual via SQL Editor (projeto não usa CLI Supabase); registrar migration no quickstart e não depender de novas libs.

**Scale/Scope**: 2–10 anos letivos por escola; ~10–100 turmas por ano; 7 dias/campos fixos; 1 migration; 1 módulo neutro novo; 1 componente novo; ~6 arquivos alterados (`TurmaForm.tsx`, `turmas.ts`, `turmas-copia.ts`, `censo.ts`, `censo-regras.ts`, `pill-toggle.tsx`); 0 novas rotas/permissões/deps npm.

## Constitution & Product Experience Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Constitution

| Princípio | Conformidade |
|-----------|--------------|
| I. Server Actions First | Toda leitura/escrita continua em Server Actions (`src/lib/actions/turmas.ts`, `censo.ts`, `censo-regras.ts`). Validação autoritativa em `createTurma`/`updateTurma`. Helpers puros ficam em `src/lib/turma-horarios.ts` (neutro, sem `'use server'`). Sem API Routes. |
| II. Security First | `createTurma`/`updateTurma` mantêm `validarPermWrite('gestao-turmas.turmas', ...)` e passam a validar/recusar horários inválidos antes de qualquer gravação; validação da UI é complementar. Sem exposição de informação sensível; mensagens claras de domínio. |
| III. Multi-Tenant by Design | Nenhuma consulta global nova; `turmas` já é filtrada por `school_id`; `createTurma` mantém validação do ano letivo da mesma escola; Censo já opera por `schoolId`; cópia mantém validação de escola. |
| IV. Design Tokens over Hardcoded Styles | Destaque do Sim e mensagens usam apenas tokens (`bg-primary/5`, `border-primary/20`, `bg-muted`, `text-foreground`, `text-muted-foreground`, `border-border`, `text-destructive`, `bg-warning/10`, `border-warning/40`). Zero hex/`bg-white`/`text-gray-*`. |
| V. Dark Mode Compatibility | Todos os elementos novos/alterados usam tokens compatíveis com `.dark`; sem cores fixas. Teste de dark mode no quickstart. |
| VI. shadcn/ui as UI Standard | Reutiliza `PillToggleGroup`, `TimePicker`, `Input`, `Label`, `PillToggleGroup`; sem `<select>`/`<input>` nativo estilizado. `PillToggleGroup` recebe `aria-pressed` (acessibilidade), sem novo componente base. |
| VII. Database Through Migrations | Alteração estrutural (nova coluna + backfill) exclusivamente via `supabase-migrations/patch_turma_dias_horarios_censo.sql`; nenhuma alteração manual de schema. Convenção `nome`/`status` preservada. |
| VIII. Auditability First | `createTurma`/`updateTurma` já chamam `registrarTurma` com linhas completas (`anterior`/`final` de `select('*')`); as novas colunas entram automaticamente no diff. Nenhum novo fluxo de auditoria necessário. |
| IX. Feature-Based Architecture | Regra pura em `src/lib/turma-horarios.ts`; UI em `src/components/turmas/dias-horarios-funcionamento.tsx` integrada ao `TurmaForm`; actions existentes em `src/lib/actions/`. Sem misturar features/estruturas paralelas. |
| X. No New Patterns Without Approval | Nenhuma biblioteca nova, nenhum estado global novo, nenhuma rota/permissão/tabela nova, nenhum padrão de persistência novo (reusa colunas oficiais do Censo). Reutiliza `TimePicker` e `PillToggleGroup` já existentes. |
| XI. Design System First | Mantém layout do modal e cards atuais com tokens; subcard reutiliza componentes oficiais; textos na escala oficial (`text-[14px]` rótulos, `text-[13px]` apoio, `tabular-nums` em totais); nenhum estilo isolado fora dos tokens. |

Nenhuma violação constitucional identificada; nenhuma exceção necessária (ver **Complexity Tracking**).

### Product Experience

| Princípio | Decisão de implementação |
|-----------|--------------------------|
| PE-101 | O modal de Turma mantém um único objetivo; o novo card consolida turno/dias/horários no mesmo formulário, sem seção ou fluxo paralelo. |
| PE-102 | Os títulos **"Turnos e Dias de funcionamento"** e **"Dias e Horários de Funcionamento"** deixam claro o agrupamento turno + dias + horários; a pergunta **"Todos os dias com mesmo horário?"** comunica a decisão antes dos campos. |
| PE-201 | Ordem vertical: Turno (e horários) → pills dos dias → modo Sim/Não → horários/destaque → totais (total por dia e carga semanal), preservando prioridade do resultado ao final. |
| PE-203 | No modo Sim, a caixa de destaque (`bg-primary/5 border-primary/20`) ressalta o horário compartilhado e os totais (`tabular-nums`) com peso maior que textos auxiliares, sem competir com os campos editáveis. |
| PE-204 | Turno, dias, modo e horários ficam no mesmo card/subcard, pois pertencem ao mesmo contexto de funcionamento da turma. |
| PE-205 | No modo Não, somente os dias marcados aparecem na lista de horários; dias desmarcados não geram linhas nem campos. |
| PE-402 | Erros de horário (vazio, formato, minutos não múltiplos de 5, hora fora de 00–23, início ≥ fim) exibem mensagem específica junto ao campo/dia e toast no salvamento, indicando como corrigir. |
| PE-404 | Estado das pills (dia marcado, Sim/Não selecionado), Duração e Carga Horária Semanal atualizam imediatamente a cada edição (estado local, sem rede); `TimePicker` e pills mostram estado selecionado/inválido. |
| PE-601 | Card, subcard, lista de dias, TimePicker e totais operáveis em celular, tablet e desktop. |
| PE-602 | Linhas por dia empilham em coluna única em telas estreitas e viram grade em `sm+`; caixa de destaque usa `flex-wrap`/`break-words`; sem rolagem horizontal em 320 px. |
| PE-901 | Seleção de dia e Sim/Não usa preenchimento + texto/estado acessível (`aria-pressed`), não apenas cor; erros usam texto + ícone/`role="alert"`. |
| PE-902 | Pills são `<button type="button">` (já focáveis/Enter/Espaço); `TimePicker` tem navegação por teclado; ordem de tab segue a ordem visual (dias → Sim/Não → campos/totais). |
| PE-904 | `PillToggleGroup` passa a expor `aria-pressed`; `TimePicker` expõe `aria-invalid`; campo obrigatório marcado com `*` e hints; carga semanal é `readOnly` com `aria-label`. |
| PE-905 | Textos em português objetivo: "Todos os dias com mesmo horário?", "Horário inicial", "Horário final", "Duração", "Carga horária semanal", "Selecione ao menos um dia de funcionamento", "Os minutos devem ser múltiplos de 5". |

Nenhuma decisão do plano contradiz os princípios selecionados. Não há trade-off pendente.

## Project Structure

### Documentation (this feature)

```text
specs/065-turma-dias-horarios-censo/
├── spec.md              # Especificação funcional (aprovada para planejamento)
├── plan.md              # Este arquivo (/speckit.plan)
├── research.md          # Decisões técnicas (Phase 0)
├── data-model.md        # Colunas, regras, validações, mensagens e exemplos (Phase 1)
├── contracts/
│   ├── actions-turmas-horarios.md  # Módulo neutro + actions de turma + Censo/cópia
│   └── ui-dias-horarios.md         # Card/subcard, estados, cálculos, acessibilidade
├── quickstart.md        # Validação end-to-end (cenários 3.1–3.15 + SQL)
├── checklists/
│   └── requirements.md  # Qualidade da spec
└── tasks.md             # Gerado por /speckit.tasks (não criado aqui)
```

### Source Code (repository root)

```text
supabase-migrations/
└── patch_turma_dias_horarios_censo.sql        # NOVO: coluna dias_mesmo_horario + backfill horario_*

src/
├── lib/
│   ├── turma-horarios.ts                      # NOVO (neutro): catálogo de dias, validação Censo,
│   │                                          # duração/carga, montagem dos campos efetivos, helpers do Censo
│   └── actions/
│       ├── turmas.ts                          # ALTERADO: tipos + validação/normalização em create/update
│       ├── turmas-copia.ts                    # ALTERADO: copia dias_mesmo_horario (horario_* já copiados)
│       ├── censo.ts                           # ALTERADO: remove derivação do Quadro; campos 7-13 via helper
│       └── censo-regras.ts                    # ALTERADO: validação 7-13 via helper; duplicadas na mesma fonte;
│                                              # remove derivação do Quadro e regra de erro por config interna
├── components/
│   ├── ui/
│   │   └── pill-toggle.tsx                    # ALTERADO: aria-pressed={active} (sem mudança visual)
│   └── turmas/
│       └── dias-horarios-funcionamento.tsx    # NOVO (client): subcard dias + Sim/Não + horários + totais
└── app/(app)/gestao-turmas/turmas/
    └── TurmaForm.tsx                          # ALTERADO: card consolidado, estado do modo/horários,
                                               # payload validado e integração do subcomponente
```

**Structure Decision**: manter o padrão feature-based existente: regras puras e mensagens canônicas no módulo neutro `src/lib/turma-horarios.ts` (importável por cliente, server e smoke Node); UI concentrada no componente da feature `src/components/turmas/dias-horarios-funcionamento.tsx` reaproveitando `TimePicker`/`PillToggleGroup`; validação/servidor nas actions existentes de turma e Censo; sem novas rotas, permissões, tabelas ou dependências.

## Complexity Tracking

Nenhuma violação constitucional. Não há exceções a justificar.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| — | — | — |

## Phase 0 — Research (resumo)

Decisões completas em [research.md](./research.md). Principais:

1. **Persistência (R-01)**: reutilizar `turmas.horario_domingo..horario_sabado` como horário efetivo por dia (`HH:MM-HH:MM`) + nova coluna `dias_mesmo_horario BOOLEAN NOT NULL DEFAULT TRUE` (Sim=padrão). Sim = horário do turno replicado nos dias selecionados; Não = horário próprio por dia; dias não selecionados = nulo.
2. **Migration/backfill (R-02)**: `supabase-migrations/patch_turma_dias_horarios_censo.sql` cria o flag e preenche `horario_*` de turmas legadas (todas as sete nulas + turno com horários válidos) a partir de `turnos[0]` e `dias_funcionamento`; não sobrescreve `horario_*` existentes; turmas sem turno ficam pendentes.
3. **Módulo neutro (R-03)**: `src/lib/turma-horarios.ts` centraliza catálogo de dias/fields 7–13, validação (`HH:MM`, 00–23, minutos múltiplos de 5, início < fim), cálculo de duração/carga (`HH:MM` sem wrap de 24h), montagem dos campos efetivos, leitura para UI e `horariosParaCenso`/`validarHorariosCenso`.
4. **Censo (R-04)**: exportação e validação usam somente a configuração da turma; removem a consulta/derivação do Quadro de Aulas; Presencial exige ≥1 dia e valida cada campo; Semipresencial/EAD exporta nulo e não exige/erro por configuração interna; checagem de duplicadas usa a mesma fonte; restante do layout intacto; `validarHorariosCoincidentes` passa a ter dados reais via `horario_*`.
5. **UI (R-05)**: card único **"Turnos e Dias de funcionamento"**; subcard novo `dias-horarios-funcionamento.tsx` com pills de dias, pergunta + pills Sim/Não, destaque do Sim (horário compartilhado + total por dia + carga semanal), lista por dia no Não (TimePicker inicial/final, Duração, Carga semanal readOnly em `HH:MM`), alternância com prefill do turno, erros inline e `aria-pressed` no `PillToggleGroup`.
6. **Servidor/auditoria (R-06)**: `createTurma`/`updateTurma` aceitam/recalculam `dias_mesmo_horario` + `horario_*`, validam o estado final e recusam inválidos antes de gravar; auditoria existente cobre os diffs; `toggleTurmaAtiva` intocado.
7. **Cópia/consumidores (R-07/R-08)**: `turmas-copia.ts` passa a copiar `dias_mesmo_horario`; formato de `dias_funcionamento`/`turnos` preservado; sem novas rotas, permissões, relatórios ou deps; Quadro de Aulas inalterado.
8. **Verificação (R-09)**: `tsc`, `eslint`, `next build`, smoke Node dos helpers puros e QA do [quickstart.md](./quickstart.md).

## Phase 1 — Design & Contracts

Artefatos:

- [data-model.md](./data-model.md): colunas envolvidas, formato dos valores, mapeamento dia → campo 7–13, regras de validação/mensagens, cálculos, matriz do Censo por mediação, backfill/invariantes e exemplos.
- [contracts/actions-turmas-horarios.md](./contracts/actions-turmas-horarios.md): contrato do módulo neutro `src/lib/turma-horarios.ts`, de `createTurma`/`updateTurma`, do export/validar do Censo, da cópia e garantias preservadas.
- [contracts/ui-dias-horarios.md](./contracts/ui-dias-horarios.md): estrutura visual/comportamento do card consolidado e subcard, estados Sim/Não, cálculos, validação inline, alternância de modo, acessibilidade e responsividade.
- [quickstart.md](./quickstart.md): pré-requisitos (migration via SQL Editor), comandos, smoke dos helpers, SQL de apoio, cenários 3.1–3.15 e matriz de rastreabilidade dos critérios de aceite.

### Ordem de implementação sugerida

1. Criar `supabase-migrations/patch_turma_dias_horarios_censo.sql` (coluna `dias_mesmo_horario` + backfill) e aplicar via SQL Editor no ambiente de teste.
2. Criar `src/lib/turma-horarios.ts` com tipos, catálogo, validações, cálculos e helpers do Censo; rodar smoke Node e `npx tsc --noEmit`.
3. Ajustar `src/lib/actions/turmas.ts` (`createTurma`/`updateTurma` tipos + validação/normalização) e `src/lib/actions/turmas-copia.ts` (copiar `dias_mesmo_horario`).
4. Ajustar `src/lib/actions/censo.ts` e `src/lib/actions/censo-regras.ts` para usar `horariosParaCenso`/`validarHorariosCenso`, removendo derivação do Quadro de Aulas e atualizando regra de não Presencial/duplicadas/mensagens.
5. Ajustar `src/components/ui/pill-toggle.tsx` (`aria-pressed`), criar `src/components/turmas/dias-horarios-funcionamento.tsx` e integrar no `TurmaForm.tsx` (card consolidado, estado, validação, payload).
6. Verificação: `npx tsc --noEmit`, `npx eslint` nos arquivos novos/alterados, `npx next build`, smoke Node dos helpers puros e QA manual do [quickstart.md](./quickstart.md) (incluindo 320–1440 px, dark mode, teclado, permissões, auditoria e Censo Presencial/EAD).

## Riscos e Mitigações

| Risco | Mitigação |
|-------|-----------|
| `horario_*` desatualizado em relação ao modo Sim (turno alterado sem refletir no Censo) | `montarCamposHorarioTurma` recalcula os campos efetivos no cliente e o servidor recalcula/valida antes de gravar em `createTurma`/`updateTurma`; quickstart 3.2 e 3.8 conferem o arquivo exportado. |
| Divergência entre validação da UI e do servidor/Censo | Uma única implementação pura em `src/lib/turma-horarios.ts` usada por formulário, actions e Censo; mensagens canônicas no módulo; smoke Node cobre as regras. |
| Semipresencial/EAD com horários configurados gerar erro indevido no Censo | `horariosParaCenso` retorna todos nulos fora de Presencial; `validarRegistro20` não valida nem exige horários para mediação 2/3; quickstart 3.10. |
| Turma legada sem configuração nova ou com horário antigo inválido | Migration faz backfill apenas quando as sete colunas estão nulas e o turno é válido; legados inválidos são apontados pela validação do Censo com campo/dia (quickstart 3.7/3.11) e o formulário indica pendência ao editar. |
| Regressão na Cópia de Turmas (perder modo ou horários) | Copiar `dias_mesmo_horario` e manter as colunas `horario_*` no payload (já copiadas); quickstart 3.12. |
| Quebrar calendário/matrículas que consomem `dias_funcionamento` ou `turnos` | Manter exatamente os rótulos/estrutura atuais; nenhuma alteração nesses campos além da gravação já existente; quickstart 3.13. |
| Salvar turma legada sem turno/horário válido bloquear edição de outros campos | Comportamento desejado pelo spec (FR-015/FR-016) e sinalizado no formulário com campos obrigatórios e mensagem clara; quickstart 3.7 cobre o fluxo de correção. |
| Layout estourar em 320 px ou contraste ruim em dark mode | Linhas do modo Não empilham em coluna única; caixa de destaque com `flex-wrap`/`break-words`; apenas tokens oficiais (`.dark`); teste 3.14. |
| Censo duplicado/diferenças de horário entre export e validação | Export e validação chamam os mesmos helpers de `turma-horarios.ts`; checagem de duplicadas usa `horariosParaCenso`; smoke Node cobre paridade. |
| Migration não aplicada antes do deploy quebrar insert/update | Prerequisite explícito no quickstart e na entrega: aplicar `patch_turma_dias_horarios_censo.sql` via SQL Editor antes de publicar/validar. |
