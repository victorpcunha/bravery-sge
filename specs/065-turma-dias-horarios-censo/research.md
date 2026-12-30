# Research: Dias e Horários de Funcionamento da Turma e Regra do Censo (Campos 7 a 13)

**Feature**: `specs/065-turma-dias-horarios-censo`  
**Date**: 2026-12-30  
**Refs**: [spec.md](./spec.md) · [plan.md](./plan.md)

## 1. Contexto atual identificado

- **Modal de Turma** (`src/app/(app)/gestao-turmas/turmas/TurmaForm.tsx`):
  - Card **"Turno da Turma \*"** com `PillToggleGroup` de turnos (`Matutino`, `Vespertino`, `Integral`, `Noturno`) e, quando há turno, `Input type="time"` para Horário Inicial/Final. A seleção é única (`turnos` = array com 1 objeto `{ turno, horario_inicial, horario_final }`).
  - Card **"Dias de Funcionamento \*"** com `PillToggleGroup` múltiplo usando labels `Domingo`, `Segunda`, `Terça`, `Quarta`, `Quinta`, `Sexta`, `Sábado` (valores armazenados em `dias_funcionamento`: `Domingo`, `Segunda-feira`, etc.).
  - `handleSave` valida apenas que há ao menos um dia marcado e um turno selecionado; **não valida** horários preenchidos, minutos múltiplos de 5, ordem início < fim, nem horários por dia.
- **Banco** (`turmas`, schema `supabase-migrations/modulo_turmas.sql` + `patch_censo_turmas.sql`):
  - `turnos JSONB DEFAULT '[]'` — `[{ turno, horario_inicial, horario_final }]`.
  - `dias_funcionamento JSONB DEFAULT '[]'` — array de rótulos de dia.
  - `horario_domingo`, `horario_segunda`, `horario_terca`, `horario_quarta`, `horario_quinta`, `horario_sexta`, `horario_sabado` — `VARCHAR(11)`, criadas em `patch_censo_turmas.sql` justamente para os campos 7–13 do Registro 20 (`hh:mm-hh:mm`). Hoje nenhuma tela grava essas colunas; apenas `turmas-copia.ts` as copia e `validarHorariosCoincidentes` as lê.
  - Não existe coluna para distinguir "todos os dias com mesmo horário" de horários individuais por dia.
- **Motor do Censo**:
  - `src/lib/actions/censo.ts` (`exportarCenso`/`buildRegistro20`): consulta `quadro_aulas_horarios` (`quadro_aulas.ativo` e horário `ativo`) e monta `horariosPorTurma` (menor início/maior fim por dia); `h(dia)` usa esse mapa primeiro e só depois cai nas colunas `horario_*`. Os campos 7–13 saem dessa derivação.
  - `src/lib/actions/censo-regras.ts` (`validarRegistro20`): repete a mesma derivação do Quadro de Aulas em `horariosDerivados`; valida:
    - mediação 2/3 → erro se houver horário derivado ("Horários devem ser nulos... Revise o Quadro de Aulas.");
    - mediação 1 → exige ≥1 dia derivado e valida formato, hora 00–23/59, minutos múltiplos de 5 e ordem.
    - A checagem de **turmas duplicadas** também usa `horariosDerivados`.
  - `validarHorariosCoincidentes` já lê as colunas `horario_*` de `turmas` (presencial) para detectar sobreposição de horários de um aluno em turmas distintas — hoje inócuo porque as colunas não são preenchidas.
- **Cópia de Turmas** (`src/lib/actions/turmas-copia.ts`): já copia `turnos`, `dias_funcionamento` e as sete colunas `horario_*`; não conhece um flag de modo.
- **Referências cruzadas**: `dias_funcionamento` é usado pelo calendário da turma (`calendario-turma.ts` via `indiceDiaSemana`/normalizador de rótulos), matrículas, diário, relatórios etc. O formato dos rótulos não pode mudar.
- **TimePicker oficial** (`src/components/ui/time-picker.tsx`): input HH:MM com popover de horas `00`–`23` e minutos de 5 em 5, teclado, `aria-label`, estado inválido. Adequado para os novos horários por dia e para os horários do turno (hoje `Input type="time"` aceita minutos arbitrários).
- **`PillToggleGroup`** (`src/components/ui/pill-toggle.tsx`): pills oficiais; hoje não expõe `aria-pressed` no `<button>` (estado só visual).

## 2. Decisões

### R-01 — Persistência: reutilizar `horario_*` + novo flag `dias_mesmo_horario`

- **Decision**: Armazenar o horário efetivo por dia nas sete colunas já existentes `horario_domingo..horario_sabado` (formato `HH:MM-HH:MM`, nulo para dia não selecionado) e adicionar **uma** coluna booleana nova em `turmas`: `dias_mesmo_horario BOOLEAN NOT NULL DEFAULT TRUE` (modo "Todos os dias com mesmo horário?": `true` = Sim, `false` = Não).
  - Modo **Sim**: `horario_<dia>` é sincronizado no save com o conjunto `turnos[0].horario_inicial-fim` para cada dia selecionado (nulo nos não selecionados). O turno continua sendo a fonte do horário compartilhado.
  - Modo **Não**: `horario_<dia>` guarda o horário próprio de cada dia selecionado (nulo nos não selecionados).
- **Rationale**: As colunas já têm exatamente o tipo/formato dos campos 7–13, já são copiadas na Cópia de Turmas, já são lidas por `validarHorariosCoincidentes` e evitam duplicar o dado em um JSONB paralelo. Um único flag booleano registra o modo da interface sem inflar o schema.
- **Alternatives considered**:
  - Novo JSONB `horarios_funcionamento` com modo + horários: descartado (duplicaria as colunas oficiais do Censo, exigiria tratamento em cópia/relatórios/validação de conflito e deixaria as colunas `horario_*` mortas).
  - Tabela filha `turmas_horarios` (1 linha por dia): descartado (mais joins, mais código na cópia/auditoria e ganho nulo para 7 valores fixos).
  - Só inferir o modo comparando horários com o turno: descartado (ambíguo quando "Não" usa o mesmo horário em todos os dias ou quando outro dia coincide).

### R-02 — Migration e compatibilidade com dados existentes

- **Decision**: Criar `supabase-migrations/patch_turma_dias_horarios_censo.sql` (aplicar via SQL Editor, sem CLI Supabase):
  1. `ALTER TABLE turmas ADD COLUMN IF NOT EXISTS dias_mesmo_horario BOOLEAN NOT NULL DEFAULT TRUE;`
  2. **Backfill legado** apenas para turmas cujas sete colunas `horario_*` estejam todas nulas e que tenham `turnos[0]` com `horario_inicial`/`horario_final` válidos (`HH:MM`, hora 00–23, minuto múltiplo de 5, início < fim): preencher `horario_<dia>` com `inicio-fim` para os dias presentes em `dias_funcionamento` (comparação tolerante a acentos/caixa/`-feira`, via normalização em SQL), mantendo `dias_mesmo_horario = TRUE`.
  3. Não sobrescrever turmas que já tenham qualquer `horario_*` preenchido (preserva dados legados) nem turmas sem turno válido (permanecem sem horário até o usuário abrir e salvar).
- **Rationale**: Garante que turmas legadas com dias + turno já apareçam como "Sim" e já fiquem com campos 7–13 válidos no Censo sem redigitação, sem perder eventual configuração antiga. Turmas sem horário de turno aparecem com pendência (FR-029) em vez de valores inventados.
- **Alternatives considered**:
  - Não fazer backfill (derivar no Censo): descartado (contraria a fonte única na turma e manteria comportamento implícito).
  - Preencher todas as turmas à força: descartado (poderia sobrescrever `horario_*` legados legítimos).

### R-03 — Módulo neutro `src/lib/turma-horarios.ts`

- **Decision**: Criar `src/lib/turma-horarios.ts` **sem `'use server'` e sem Supabase** exportando tipos, catálogo de dias e helpers puros usados por UI, Server Actions, Censo e smoke Node:
  - Catálogo `DIAS_HORARIO` na ordem do Censo (Domingo→Sábado) com `chave` (`domingo`...), `rotulo` (`Domingo`, `Segunda-feira`, ...), `rotuloCurto` (para pills: `Domingo`, `Segunda`, ...), `campo` (`horario_domingo`...), `numeroCampo` (7–13). Normalização de rótulo vindo de `dias_funcionamento` reutilizando a ideia de `normalizarRotuloDia`/`indiceDiaSemana` (pode importar de `quadro-calendario.ts`, que é neutro).
  - Validação de intervalo: `validarHorario(inicio, fim)` → mensagem/erro canônico (formato `HH:MM`, hora 00–23, minuto 00–55 múltiplo de 5, início < fim); `validarIntervaloTexto('HH:MM-HH:MM')` para valores persistidos/legado; `validarConfiguracaoHorariosTurma({ diasFuncionamento, diasMesmoHorario, turnos, horariosPorDia })` → erros por campo/dia.
  - Cálculo: `calcularDuracaoMinutos(inicio, fim)`, `formatarMinutosHHMM(minutos)` (`HH:MM` sem wrap de 24h, horas com ≥2 dígitos), `calcularCargaHorariaSemanal`.
  - Persistência/efeitos: `montarCamposHorarioTurma(...)` → `{ dias_mesmo_horario, horario_domingo...horario_sabado }` normalizado (Sim usa turno p/ dias selecionados; Não usa horários por dia; dias não selecionados = `null`);
  - Censo: `ehMediacaoPresencial(tipoMediacao)` (`'Presencial'`/`'1'`), `horariosParaCenso(turma)` → array de 7 valores `string | null` (Presencial: lê `horario_<dia>`; Semipresencial/EAD: todos `null`), `validarHorariosCenso(turma)` → erros com dia/campo/regra/mensagem.
  - Leitura para a UI: `resolverConfiguracaoHorarios(turma)` → `{ mesmoHorario, diasSelecionados, horariosPorDia, turno }` com fallback legado (`dias_mesmo_horario !== false` → Sim; horários por dia parseados de `horario_*`).
- **Rationale**: Fonte única para regra, formato, cálculos e mensagens; evita divergência entre formulário, actions e Censo; testável em Node sem banco.
- **Alternatives considered**:
  - Espalhar regras em `TurmaForm`, `turmas.ts` e `censo-regras.ts`: descartado (divergência e duplicação).
  - Colocar no arquivo `'use server'`: descartado (Turbopack exige que `'use server'` exporte só funções assíncronas; helpers são síncronos).

### R-04 — Motor do Censo: configuração da turma como fonte única

- **Decision**:
  - `exportarCenso` (`src/lib/actions/censo.ts`): **remover** a consulta a `quadro_aulas_horarios` e o mapa `horariosPorTurma`; `buildRegistro20` passa a preencher os campos 7–13 com `horariosParaCenso(turma)` (strings `hh:mm-hh:mm` ou vazio). Para Semipresencial/EAD, os sete campos saem vazios/nulos independentemente dos dias configurados. Demais campos/ordem/separadores inalterados.
  - `validarRegistro20` (`src/lib/actions/censo-regras.ts`): **remover** a consulta/derivação do Quadro de Aulas para horários; validar com `validarHorariosCenso(turma)`:
    - Presencial: exige ≥1 dos campos 7–13 preenchido e valida cada valor não vazio com as regras do INEP (formato `hh:mm-hh:mm`, horas 00–23, minutos múltiplos de 5, início < fim), com erro por dia/campo (numeroCampo 7–13, campo `horario_<dia>`, seção `horarios`) e mensagens orientando a corrigir em **Dias e Horários de Funcionamento da turma**.
    - Semipresencial/EAD: não exige horários e **não emite** erro por existir configuração interna; o valor exportado é sempre nulo.
    - A checagem de **turmas duplicadas** passa a usar `horariosParaCenso(turma)` na chave (mesma fonte do export).
    - A URL de correção continua `/gestao-turmas/turmas?edit=<turmaId>` (mapeamento já existente do registro 20).
  - `validarHorariosCoincidentes` permanece **sem alteração de código**: como `horario_*` passa a ser preenchido, a validação de conflito de horários de alunos ganha dados reais (turmas presenciais).
- **Rationale**: Atende à OBS do usuário e aos FR-021–FR-027; elimina a dependência implícita do Quadro de Aulas para um dado que agora é configurado na turma e garante que exportação e validação usem exatamente a mesma fonte/regra. Remover a consulta extra ao Quadro de Aulas também reduz uma query na exportação.
- **Alternatives considered**:
  - Manter Quadro de Aulas como fallback quando `horario_*` vazio: descartado (o spec exige que a validação acuse ausência em vez de derivar silenciosamente; fallback mascararia turmas sem configuração).
  - Exportar a configuração mesmo para Semipresencial/EAD: descartado (regra do INEP manda ser nulo quando mediação ≠ 1).

### R-05 — Interface: card consolidado, subcard e TimePicker

- **Decision**:
  - Consolidar os dois cards do `TurmaForm` em um único card **"Turnos e Dias de funcionamento"**: topo mantém a seleção de Turno (`PillToggleGroup` de turnos) e os campos Horário Inicial/Final do turno (agora com `TimePicker` oficial); abaixo, o subcard **"Dias e Horários de Funcionamento"** como novo client component `src/components/turmas/dias-horarios-funcionamento.tsx`.
  - Subcard: pills dos dias (mesmos valores/rótulos atuais, mantendo `dias_funcionamento` compatível com calendário); título **"Todos os dias com mesmo horário?"** + pills **Sim**/**Não** (seleção exclusiva, padrão **Sim**).
  - **Sim**: caixa de destaque (tokens `bg-primary/5 border border-primary/20 rounded-lg p-4`, ícone `aria-hidden`) informando que todos os dias selecionados terão o mesmo horário (`inicio` às `fim` do turno), com **Total por dia** e **Carga horária semanal** em `HH:MM` (`tabular-nums`). Sem horário/nenhum dia → estado pendente honesto, sem totais falsos.
  - **Não**: lista somente os dias selecionados (ordem Domingo→Sábado), cada linha com `TimePicker` de Horário Inicial/Final (`*`), apresentação de **Duração** (`HH:MM`) e, ao final, campo **Carga Horária Semanal** somente leitura (`Input readOnly` com `aria-label="Carga horária semanal"`, `font-mono tabular-nums`, `HH:MM`). Em telas estreitas as linhas empilham em coluna única; em `sm+` alinham em grade (dia, início, fim, duração). Dica "Obrigatório" e erro inline (`role="alert"`, `aria-invalid`) quando campo obrigatório/inválido; ao tentar salvar, o formulário exibe o primeiro erro via toast e revela os erros inline.
  - Alternância de modo: Sim→Não preenche cada dia selecionado com o horário atual do turno como ponto de partida; Não→Sim usa o horário do turno e oculta a lista por dia (valores por dia permanecem em memória até salvar, mas não contam).
  - `PillToggleGroup` ganha `aria-pressed={active}` (única alteração no componente compartilhado, sem mudança visual) para comunicar estado acessível; todos os demais tokens/componentes shadcn oficiais reutilizados.
- **Rationale**: Atende layout/rótulos pedidos, cálculos instantâneos (estado local), validação coerente com o Censo e acessibilidade/responsividade (PE-2xx/4xx/6xx/9xx). `TimePicker` já restringe horas 00–23 e minutos em passos de 5 e substitui `Input type="time"` que aceitava minutos arbitrários.
- **Alternatives considered**:
  - Manter `Input type="time"` nativo: descartado (minutos arbitrários, UI inconsistente e sem popover de 5 min).
  - Criar componente visual novo (tabela custom etc.): descartado (constitution XI; reutilizar `PillToggleGroup`, `TimePicker`, `Input`, tokens).
  - Mostrar todos os dias sempre no modo "Não": descartado (FR-006 manda listar apenas os dias marcados).

### R-06 — Validação no servidor, payload e auditoria

- **Decision**:
  - `createTurma` e `updateTurma` (`src/lib/actions/turmas.ts`) passam a aceitar no payload `dias_mesmo_horario?: boolean` e `horario_domingo?: string | null` ... `horario_sabado?: string | null` (além de `turnos`/`dias_funcionamento` já existentes) e, antes de gravar, validam o estado final (no update: `{ ...anterior, ...updateData }`) via `validarConfiguracaoHorariosTurma` + `montarCamposHorarioTurma`, recalculando os campos efetivos e lançando `Error` com a mensagem canônica se inválido (sem gravar nada). `dias_mesmo_horario` default `true`.
  - O `TurmaForm` monta o payload usando o mesmo helper (`dias_mesmo_horario`, `horario_*`), garantindo que o estado salvo sempre reflita o modo escolhido. `updateTurma` continua salvando `turnos` como JSON; validações existentes preservadas.
  - `getTurma` já usa `select('*')` e passa a trazer `dias_mesmo_horario`/`horario_*`; a auditoria existente (`registrarTurma` com linhas `anterior`/`final` de `select('*')`) registra os diffs automaticamente, sem mudança no framework de auditoria. `toggleTurmaAtiva` não passa por `updateTurma` e não é afetado.
- **Rationale**: Constitution II/I — validação autoritativa no servidor; mesma regra do cliente pelo módulo neutro; zero nova estrutura de auditoria.
- **Alternatives considered**:
  - Validar só na UI: descartado (FR-018).
  - Trigger/CHECK constraints no banco: descartado (regra depende de turnos+dias+modo; trigger aumentaria complexidade sem cobrir todas as mensagens; validação na action + migration de coluna é suficiente e segue o padrão do projeto).

### R-07 — Cópia de Turmas e consumidores existentes

- **Decision**:
  - `turmas-copia.ts`: acrescentar `dias_mesmo_horario` ao tipo `TurmaRow` e ao `payload` de inserção (`turma.dias_mesmo_horario ?? true`); as sete colunas `horario_*` já são copiadas. Nenhuma outra mudança.
  - `dias_funcionamento` mantém exatamente os rótulos atuais (`Domingo`, `Segunda-feira`, ...), preservando calendário e demais consumidores.
  - `turnos` mantém o formato atual `[{ turno, horario_inicial, horario_final }]`.
- **Rationale**: FR-030/FR-031; garante que a cópia leve modo + horários + carga sem redigitação.
- **Alternatives considered**:
  - Recalcular horários na cópia a partir do turno: descartado (perderia configuração "Não" com horários distintos).

### R-08 — Escopo e não impactos

- **Decision**: Não alterar rotas, recursos de permissão, `dias_funcionamento` de outros módulos, Quadro de Aulas, relatórios, Censo de outros registros nem dependências npm. Não criar novas tabelas nem novos padrões visuais. A única alteração estrutural é a migration da coluna `dias_mesmo_horario` + backfill descrito em R-02.
- **Rationale**: FR-032–FR-035 e assumptions do spec; minimiza risco de regressão.
- **Alternatives considered**:
  - Expor horários em relatórios customizados (`relatorios_vw_*`): fora de escopo (assumption do spec); pode ser avaliado em spec futura.

### R-09 — Estratégia de verificação

- **Decision**: Sem suíte automatizada no projeto; validar com `npx tsc --noEmit`, `npx eslint` nos arquivos novos/alterados, `npx next build`, smoke Node dos helpers puros de `src/lib/turma-horarios.ts` (validação de horários, duração/carga, montagem Sim/Não, `horariosParaCenso`/`validarHorariosCenso`, legado) e QA manual do [quickstart.md](./quickstart.md) (Sim, Não, validações, persistência, legado, Censo Presencial e EAD, cópia, calendário, permissões/auditoria, 320 px/dark mode/teclado).
- **Rationale**: Alinhado ao padrão das specs recentes (063/064); cobre critérios mensuráveis sem introduzir framework novo.
- **Alternatives considered**:
  - Adicionar Vitest/Jest: descartado (nova dependência/padrão sem aprovação; fora do escopo).
