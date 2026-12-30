# Contract: UI do card "Turnos e Dias de funcionamento" e subcard "Dias e Horários de Funcionamento"

**Feature**: `specs/065-turma-dias-horarios-censo`  
**Refs**: [spec.md](../spec.md) · [plan.md](../plan.md) · [data-model.md](../data-model.md)

## 1. Arquivos e componentes

- **Alterado**: `src/app/(app)/gestao-turmas/turmas/TurmaForm.tsx` (modal de criação/edição de Turma).
- **Novo**: `src/components/turmas/dias-horarios-funcionamento.tsx` (`'use client'`) — subcard controlado.
- **Reutilizados**: `PillToggleGroup` (`src/components/ui/pill-toggle.tsx`, que passa a expor `aria-pressed={active}`), `TimePicker` (`src/components/ui/time-picker.tsx`), `Input` (somente leitura na Carga Horária Semanal), `Label`, tokens do Design System, ícones `lucide-react` (`Clock`, `CalendarClock`/`Calendar`, `Info`/`CircleAlert` decorativos com `aria-hidden="true"`).
- **Módulo neutro**: `src/lib/turma-horarios.ts` para catálogo `DIAS_HORARIO`, validação e cálculos.

## 2. Estrutura visual do modal

Substituir os dois cards atuais por **um único card**:

```text
┌─ Card: [Clock] Turnos e Dias de funcionamento ───────────────────────────┐
│  [Pills de Turno: Matutino | Vespertino | Integral | Noturno]             │
│  Horário Inicial *  [TimePicker]        Horário Final *  [TimePicker]     │
│                                                                           │
│  ┌─ Subcard: [CalendarClock] Dias e Horários de Funcionamento ─────────┐ │
│  │  [Pills dos dias: Domingo | Segunda | Terça | ... | Sábado]          │ │
│  │                                                                      │ │
│  │  Todos os dias com mesmo horário?                                   │ │
│  │  [Pill Sim] [Pill Não]   (seleção exclusiva; padrão Sim)            │ │
│  │                                                                      │ │
│  │  ── Se Sim ──                                                        │ │
│  │  ┌ destaque (bg-primary/5 border-primary/20) ─────────────────────┐ │ │
│  │  │ Todos os dias selecionados terão o mesmo horário: 07:00 às 11:30│ │ │
│  │  │ Total por dia: 04:30        Carga horária semanal: 22:30        │ │ │
│  │  └──────────────────────────────────────────────────────────────────┘ │ │
│  │                                                                      │ │
│  │  ── Se Não ──                                                        │ │
│  │  Segunda-feira *  Início [TimePicker]  Fim [TimePicker]  Duração 04:30│ │
│  │  Quarta-feira  *  Início [TimePicker]  Fim [TimePicker]  Duração 04:30│ │
│  │  Sexta-feira   *  Início [TimePicker]  Fim [TimePicker]  Duração 03:00│ │
│  │                                                                      │ │
│  │  Carga Horária Semanal  [ 12:00 ]  (Input readOnly, HH:MM)           │ │
│  └──────────────────────────────────────────────────────────────────────┘ │
└───────────────────────────────────────────────────────────────────────────┘
```

- O card externo mantém o padrão atual do formulário (`border border-border rounded-lg p-5 bg-muted/40 space-y-4`); o subcard interno usa `border border-border rounded-lg p-4 bg-card space-y-4` (agrupamento visual claro).
- Títulos: `<h3>` com ícone `h-4 w-4 text-primary`; subcard `<h4>` (ou `<h3>`) sem competir com o título do card, usando a escala oficial (`text-[14px]/[15px] font-semibold`).
- Rótulos exatamente: **"Turnos e Dias de funcionamento"**, **"Dias e Horários de Funcionamento"**, **"Todos os dias com mesmo horário?"**, pills **"Sim"** / **"Não"**, campos **"Horário Inicial"** / **"Horário Final"**, **"Duração"**, **"Carga Horária Semanal"**. No destaque do Sim: **"Total por dia"**, **"Carga horária semanal"**.
- Nada de estilos inline/hex; somente tokens (`bg-card`, `bg-muted`, `bg-primary/5`, `border-primary/20`, `text-foreground`, `text-muted-foreground`, `text-destructive`, `border-border`, `bg-warning/10`, `border-warning/40`).

## 3. Estado e comportamento

Estado no `TurmaForm` (por formulário):
```ts
dias_mesmo_horario: boolean              // default true
dias_funcionamento: string[]             // rótulos atuais: ['Domingo', 'Segunda-feira', ...]
turnos: Turno[]                          // shape atual
horarios_por_dia: HorariosPorDia         // { segunda: { inicio, fim }, ... }
```

- Carregamento (edição): `resolverConfiguracaoHorarios(turma)` define modo (`dias_mesmo_horario !== false`), dias, turno e horários por dia (parse de `horario_*`).
- Novo cadastro: `dias_mesmo_horario = true`, `horarios_por_dia = {}`, dias/turno vazios.

### 3.1 Pills dos dias

- Mantêm os mesmos valores/labels atuais (`DIAS_HORARIO` → `rotuloCurto`: Domingo, Segunda, ..., Sábado; valores `Domingo`, `Segunda-feira`, ...).
- Seleção múltipla via `PillToggleGroup multiple`; `aria-pressed` reflete o estado.
- No modo **Não**: marcar/desmarcar atualiza a lista de linhas imediatamente; dia desmarcado some da lista e deixa de somar na Carga Horária Semanal.
- Nenhum dia marcado: subcard exibe texto de apoio `Selecione ao menos um dia de funcionamento para definir os horários.`; não exibe linhas nem totais falsos (Carga `00:00` ou estado pendente); salvar é bloqueado pela regra existente (`Selecione ao menos um dia de funcionamento`).

### 3.2 Modo "Todos os dias com mesmo horário?"

- `PillToggleGroup` single com opções `{ value: 'sim', label: 'Sim' }` e `{ value: 'nao', label: 'Não' }`; seleção exclusiva; sempre uma ativa.
- Troca **Sim → Não**: para cada dia selecionado, se ainda não houver `horarios_por_dia[dia]` preenchido, copiar `{ inicio: turno.horario_inicial || '', fim: turno.horario_final || '' }` do turno vigente como ponto de partida (editável).
- Troca **Não → Sim**: mantém `horarios_por_dia` em memória (não exibido, não conta, não é salvo como origem), exibe o destaque do Sim e recalcula totais com o turno.

### 3.3 Modo Sim — destaque

- Exibido somente quando `mesmoHorario === true`.
- Calculado por `resolverResumoHorarios`:
  - `duracaoDiaMinutos` = duração do intervalo do turno (`07:00`–`11:30` → `04:30`).
  - `cargaSemanalMinutos` = `duracaoDiaMinutos * diasSelecionados.length` (5 dias → `22:30`; 7 dias × `08:00` → `56:00`).
- Conteúdo quando válido:
  - Título/descrição: `Todos os dias selecionados terão o mesmo horário de funcionamento: {início} às {fim}.`
  - Dois indicadores: **Total por dia** e **Carga horária semanal**, valores em `HH:MM` com `font-mono tabular-nums` (ou `tabular-nums`), tamanho destacado (ex.: `text-[16px] font-semibold`), rótulos `text-[13px] text-muted-foreground`.
- Conteúdo quando pendente (turno sem horário ou inválido, ou nenhum dia):
  - Aviso em tokens de alerta (`bg-warning/10 border border-warning/40 text-foreground`) ou neutro com ícone: `Informe o Horário Inicial e Final do Turno para definir o horário de funcionamento dos dias.` (ou `Selecione ao menos um dia de funcionamento...` quando faltar dia).
  - Não exibir valores numéricos como se fossem válidos (`—` ou omissão dos indicadores).
- Atualiza imediatamente ao alterar horário inicial/final do turno ou os dias.

### 3.4 Modo Não — lista por dia

- Exibido somente quando `mesmoHorario === false`.
- Lista **apenas** os dias de `dias_funcionamento`, em ordem de semana (Domingo→Sábado) conduzida por `DIAS_HORARIO`.
- Cada linha contém:
  - Nome do dia com rótulo completo (`Segunda-feira`) e `*` indicando obrigatório.
  - **Horário Inicial** `*` — `TimePicker` com `aria-label="Horário inicial de {dia}"` (valor `HH:MM`).
  - **Horário Final** `*` — `TimePicker` com `aria-label="Horário final de {dia}"`.
  - **Duração** — texto `Duração` + valor `HH:MM` (`tabular-nums`), calculado por `calcularDuracaoMinutos`/`formatarMinutosHHMM`; quando inválido/pendente, exibir `—`.
- Layout: em telas estreitas (`< sm`) cada dia é um bloco empilhado (dia no topo; Início/Fim em 2 colunas quando couber ou empilhados; Duração abaixo); em `sm+`, grade alinhada `sm:grid-cols-[minmax(7rem,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]` (ou equivalente) com Duração à direita. Sem rolagem horizontal em 320 px.
- Erros inline por dia/campo: texto `role="alert"` em `text-[13px] text-destructive` abaixo do campo (ou abaixo da linha, identificando o dia), `aria-invalid` no campo; exibir para valores preenchidos inválidos e, ao tentar salvar, para campos obrigatórios vazios. Exemplos de mensagem: `Informe o horário inicial e final de Segunda-feira`, `Os minutos devem ser múltiplos de 5 (00, 05, ..., 55)`, `O horário inicial deve ser anterior ao horário final`, `Use um horário válido no formato HH:MM (00:00 a 23:59)`.
- Ao final da lista: **Carga Horária Semanal** — `Input readOnly` (ou `div` com aparência de campo) exibindo `HH:MM` calculado pela soma das durações; `aria-label="Carga horária semanal"`, `font-mono tabular-nums`, não editável. Quando alguma linha obrigatória estiver pendente/inválida, exibir `—` ou estado pendente (não exibir total parcial como válido) e o texto de apoio indicando os dias pendentes.
- Desmarcar um dia remove a linha; remarcá-lo na mesma edição reaproveita o valor digitado anteriormente se existir (senão campos vazios).

### 3.5 Turno e horários do turno

- Seleção de Turno permanece igual: pills `TURNO_OPCOES` (`Matutino`, `Vespertino`, `Integral`, `Noturno`), seleção única; ao selecionar, preserva `horario_inicial`/`horario_final` existentes.
- Quando há turno selecionado (ou sempre que houver turno), exibir Horário Inicial/Final com `TimePicker` (substitui `Input type="time"`), `*` nos rótulos, `aria-label="Horário inicial do turno"` / `"Horário final do turno"`.
- Validação inline dos horários do turno com as mesmas mensagens (formato, minutos múltiplos de 5, ordem) e `aria-invalid`.

### 3.6 Salvar

- `TurmaForm.handleSave` chama `validarConfiguracaoHorarios`/`montarCamposHorarioTurma` antes de enviar:
  - Se houver erros, exibe `toast.error(erros[0].mensagem)`, ativa a exibição de erros inline (`mostrarErros = true`), não chama a action e mantém o modal aberto.
  - Se válido, inclui no payload `dias_mesmo_horario` e os sete `horario_*` retornados por `montarCamposHorarioTurma` (junto aos campos atuais `turnos`, `dias_funcionamento`, ...).
- Erros retornados pela action (ex.: `Erro: ...`) continuam exibidos via toast existente.

## 4. Acessibilidade e responsividade

- `PillToggleGroup` expõe `aria-pressed={active}` em cada `<button type="button">`; estado selecionado também é visual (preenchimento `primary` + texto `primary-foreground`, contraste por token).
- Pergunta "Todos os dias com mesmo horário?" associada ao grupo de pills (ex.: `role="group"` com `aria-label` ou `aria-labelledby`); cada pill tem rótulo Sim/Não.
- Campos obrigatórios têm `*` no label e/ou `aria-required="true"`; mensagens de erro em `role="alert"`/`aria-live="polite"` e associadas ao campo (`aria-describedby` quando viável).
- `TimePicker` já suporta digitação, setas/Enter/Escape e popover com listas `Hora`/`Minuto`; ícones decorativos `aria-hidden="true"`.
- Ordem de tabulação: pills de turno → horários do turno → pills dos dias → pills Sim/Não → campos por dia (Domingo→Sábado) em ordem → Carga Horária Semanal (readonly não focável ou focável conforme componente) → ações do modal. Nada de interação exclusiva por hover.
- Larguras: 320 px–1920 px; caixas com `flex-wrap`/`break-words`; linhas do modo Não empilham em `< sm`; nenhum `min-w` que gere rolagem horizontal; testar dark mode (tokens `.dark`).
- Textos em português simples, sem jargão; totais com `tabular-nums`.

## 5. Critérios de aceite de UI (rápido)

| Cenário | Esperado |
|---------|----------|
| Abrir modal novo/edição | Card único "Turnos e Dias de funcionamento" + subcard "Dias e Horários de Funcionamento"; Sim pré-selecionado; pills dos dias com rótulos atuais |
| Sim, 07:00–11:30, Seg–Sex | Destaque com 07:00 às 11:30, Total por dia 04:30, Carga semanal 22:30 |
| Alterar turno para 07:00–12:00 no Sim | Destaque e totais atualizam imediatamente (05:00 / 25:00) |
| Não, Seg 07:00–11:30 / Qua 07:00–11:30 / Sex 07:00–10:00 | 3 linhas com Durações 04:30/04:30/03:00 e Carga Horária Semanal 12:00 (readonly) |
| Não com dia sem horário/inválido | Bloqueia salvar, toast + erro inline no dia/campo; sem total parcial válido |
| Alternar Sim→Não | Dias selecionados iniciam preenchidos com o horário do turno |
| Reabrir turma salva em Não | Modo, dias, horários, durações e carga restaurados |
| Turma legada (dias + turno, sem `horario_*`) | Abre em Sim com horário do turno (após backfill/migration) |
| 320 px e dark mode | Sem rolagem horizontal; legível e operável por teclado |
