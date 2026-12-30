# Data Model: Dias e Horários de Funcionamento da Turma e Regra do Censo (Campos 7 a 13)

**Feature**: `specs/065-turma-dias-horarios-censo`  
**Date**: 2026-12-30  
**Refs**: [spec.md](./spec.md) · [research.md](./research.md) · [contracts/](./contracts/)

## 1. Visão geral

A configuração de funcionamento da turma passa a ter duas partes persistidas em `turmas`:

1. **Modo** `dias_mesmo_horario` (boolean, default `true`) = resposta a **"Todos os dias com mesmo horário?"** (`true` = Sim, `false` = Não).
2. **Horário efetivo por dia** nas sete colunas já existentes `horario_domingo..horario_sabado` (`VARCHAR(11)`), valor `HH:MM-HH:MM` (ex.: `07:00-11:30`) para cada dia selecionado em `dias_funcionamento` e `NULL` para dia não selecionado.

Regra de origem do horário efetivo:

| Modo | Origem do horário de cada dia selecionado | Colunas `horario_<dia>` persistidas |
|------|-------------------------------------------|-------------------------------------|
| **Sim** (`dias_mesmo_horario = true`) | `turnos[0].horario_inicial` e `turnos[0].horario_final` (Horário Inicial/Final do Turno) | `inicio-fim` do turno para cada dia em `dias_funcionamento`; `NULL` nos demais |
| **Não** (`dias_mesmo_horario = false`) | Horário Inicial/Final próprio de cada dia | `inicio-fim` informado para cada dia em `dias_funcionamento`; `NULL` nos demais |

```text
turmas
├── turnos JSONB                 # [{ turno, horario_inicial, horario_final }] (turno único)
├── dias_funcionamento JSONB     # ["Domingo", "Segunda-feira", ...]
├── dias_mesmo_horario BOOLEAN   # NOVO: true = Sim, false = Não (default true)
├── horario_domingo VARCHAR(11)  # "HH:MM-HH:MM" ou NULL (campo 7)
├── horario_segunda VARCHAR(11)  # "HH:MM-HH:MM" ou NULL (campo 8)
├── horario_terca   VARCHAR(11)  # ... (campo 9)
├── horario_quarta  VARCHAR(11)  # ... (campo 10)
├── horario_quinta  VARCHAR(11)  # ... (campo 11)
├── horario_sexta   VARCHAR(11)  # ... (campo 12)
└── horario_sabado  VARCHAR(11)  # ... (campo 13)
```

> As demais tabelas não são alteradas. Relatórios (`relatorios_vw_*`), calendário, matrículas, diário e `validarHorariosCoincidentes` continuam lendo `dias_funcionamento`/`horario_*` sem mudança de formato.

## 2. Migration e backfill

Arquivo: `supabase-migrations/patch_turma_dias_horarios_censo.sql` (aplicar via SQL Editor do Supabase).

1. Coluna:
   ```sql
   ALTER TABLE turmas
     ADD COLUMN IF NOT EXISTS dias_mesmo_horario BOOLEAN NOT NULL DEFAULT TRUE;
   ```
2. Backfill legado (idempotente), apenas para turmas em que **todas** as sete colunas `horario_*` estão nulas:
   - Lê o primeiro turno em `turnos`: `turnos->0->>'horario_inicial'` e `turnos->0->>'horario_final'`.
   - Só considera válido se ambos casarem `^([01][0-9]|2[0-3]):[0-5][05]$` e `inicio < fim` (comparação lexicográfica funciona em `HH:MM`).
   - Normaliza cada item de `dias_funcionamento` (minúsculas, sem acentos, remove sufixo `-feira`/espaços) e compara com `domingo`, `segunda`, `terca`, `quarta`, `quinta`, `sexta`, `sabado`.
   - Para cada dia selecionado, preenche a coluna correspondente com `inicio || '-' || fim`; dias não selecionados permanecem `NULL`; `dias_mesmo_horario = TRUE`.
   - Turmas que já tenham qualquer `horario_*` preenchido são preservadas intactas (e recebem o default `TRUE`).
   - Turmas sem turno válido permanecem com `horario_*` nulos (pendência exibida no formulário e apontada pela validação do Censo se Presencial).

## 3. Mapeamento dia → campo do Censo

Ordem oficial do Registro 20 (v4):

| Dia (catálogo) | `chave` | Rótulo exibido no subcard (pills) | Rótulo completo (linha do modo Não / mensagens) | Coluna | Campo Censo | `numeroCampo` |
|----------------|---------|-----------------------------------|-------------------------------------------------|--------|-------------|--------------|
| Domingo | `domingo` | Domingo | Domingo | `horario_domingo` | Domingo | 7 |
| Segunda | `segunda` | Segunda | Segunda-feira | `horario_segunda` | Segunda-feira | 8 |
| Terça | `terca` | Terça | Terça-feira | `horario_terca` | Terça-feira | 9 |
| Quarta | `quarta` | Quarta | Quarta-feira | `horario_quarta` | Quarta-feira | 10 |
| Quinta | `quinta` | Quinta | Quinta-feira | `horario_quinta` | Quinta-feira | 11 |
| Sexta | `sexta` | Sexta | Sexta-feira | `horario_sexta` | Sexta-feira | 12 |
| Sábado | `sabado` | Sábado | Sábado | `horario_sabado` | Sábado | 13 |

- Normalização de entrada aceita `Domingo`, `Segunda`, `Segunda-feira`, com/sem acento e maiúsculas/minúsculas (mesma semântica de `normalizarRotuloDia`/`indiceDiaSemana` de `src/lib/quadro-calendario.ts`).
- Persistência em `dias_funcionamento` permanece com os rótulos completos atuais (`Domingo`, `Segunda-feira`, ..., `Sábado`) para compatibilidade com calendário e demais módulos.

## 4. Regras de horário (Censo)

Aplicam-se aos horários do Turno (`turnos[0].horario_inicial/final`) e aos horários por dia (`horario_<dia>`):

| Regra | Critério | Exemplos inválidos |
|-------|----------|--------------------|
| Formato | `HH:MM` com dois dígitos de hora e dois de minuto | `7:00`, `07:0`, `07:00:00`, `07h00` |
| Hora | `00` a `23` | `24:00`, `99:00` |
| Minuto | `00` a `55`, múltiplo de 5 | `07:03`, `07:58`, `07:60` |
| Ordem | início estritamente menor que fim (sem atravessar meia-noite) | `11:30`–`11:30`, `11:30`–`07:00`, `23:00`–`01:00` |

Valor combinado por dia: `${inicio}-${fim}` (ex.: `07:00-11:30`). Regex de validação do intervalo persistido/exportado:
`^([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-3]):([0-5]\d)$` + minutos `% 5 === 0` + `inicio < fim`.

### Mensagens canônicas (pt-BR)

Servidor/UI (validação de configuração):

| Situação | Mensagem |
|----------|----------|
| Nenhum dia selecionado (regra existente do formulário) | `Selecione ao menos um dia de funcionamento` |
| Turno não selecionado (regra existente) | `Selecione o turno da turma` |
| Horário inicial/final do turno vazio (modo Sim ou turno obrigatório) | `Informe o horário inicial e final do turno` |
| Campo de horário vazio no modo Não | `Informe o horário inicial e final de {dia}` |
| Formato inválido (não `HH:MM` ou hora fora de 00–23) | `Use um horário válido no formato HH:MM (00:00 a 23:59)` |
| Minuto não múltiplo de 5 | `Os minutos devem ser múltiplos de 5 (00, 05, ..., 55)` |
| Início ≥ fim | `O horário inicial deve ser anterior ao horário final` |

Censo (validação de campos 7–13):

| Regra (`regra`) | `numeroCampo`/`campoInep` | Mensagem |
|-----------------|---------------------------|----------|
| `Horários da turma` | 7 / `horario_domingo` (erro único da turma) | `Pelo menos um dos campos de 7 a 13 (Dias da semana e horários de funcionamento) deve ser preenchido quando o Tipo de mediação didático-pedagógica for Presencial. Configure os Dias e Horários de Funcionamento da turma.` |
| `Formato de horário` | 7–13 / `horario_<dia>` | `Horário de {dia}: deve estar no formato hh:mm-hh:mm (ex.: 07:00-11:30).` |
| `Hora inválida` | 7–13 / `horario_<dia>` | `Horário de {dia}: horas devem estar no padrão de 24 horas [00 a 23] de dois dígitos. Valor: {valor}` |
| `Minutos do horário` | 7–13 / `horario_<dia>` | `Horário de {dia}: os minutos devem ser múltiplos de 5 [00 a 55] de dois dígitos. Valor: {valor}` |
| `Ordem do horário` | 7–13 / `horario_<dia>` | `Horário de {dia}: a hora de início ({inicio}) deve ser anterior à hora de término ({fim}).` |

- `secao = 'horarios'`; `entidadeNome = nome da turma`; `field`/`campoDestino = horario_<dia>`.
- Semipresencial/EAD: **nenhum** erro e nenhum valor emitido (não há regra de "horários devem ser nulos").
- `getCorrectionUrl` continua `/gestao-turmas/turmas?edit=<turmaId>` (mapeamento existente do registro 20).

## 5. Cálculos de Duração e Carga Horária

- **Duração do dia** (`duracaoMinutos`): `(horaFim * 60 + minFim) - (horaInicio * 60 + minInicio)`, somente quando o intervalo é válido (FR-013); caso contrário `null` (pendente/inválido).
- **Duração exibida**: `formatarMinutosHHMM(duracaoMinutos)` → `HH:MM` com horas mínimo 2 dígitos, sem wrap de 24h:
  - `07:00`–`11:30` → `270 min` → `04:30`
  - `07:05`–`08:00` → `55 min` → `00:55`
  - `07:00`–`23:00` → `960 min` → `16:00`
- **Carga Horária Semanal**:
  - Modo Sim: `duracaoDiaria * qtdDiasSelecionados` (ex.: 5 dias × 04:30 = `22:30`; 7 dias × 08:00 = `56:00`).
  - Modo Não: soma de `duracaoMinutos` de cada dia selecionado (ex.: 04:30 + 04:30 + 03:00 = `12:00`).
  - Sem dias selecionados ou com qualquer horário obrigatório ausente/inválido: exibir estado pendente (não exibir total como válido); com zero dias válidos o valor de referência é `00:00` (FR-012).
- Fuso horário não se aplica: horários são relógio local, cálculo por diferença de minutos no mesmo dia.

## 6. Matriz do Censo (exportação e validação)

`horariosParaCenso(turma)` retorna 7 posições na ordem `[Domingo, Segunda, Terça, Quarta, Quinta, Sexta, Sábado]`:

| `tipo_mediacao` | Valores retornados | Validação `validarRegistro20` |
|-----------------|--------------------|-------------------------------|
| **Presencial** (`'Presencial'` ou `'1'`) | `turma.horario_<dia>` (string `HH:MM-HH:MM` ou `null`); campos nulos onde coluna nula | Exige ≥1 valor não nulo; valida cada valor não nulo (formato, hora, minuto múltiplo de 5, ordem); erro por dia/campo; exporta exatamente os valores retornados (campos vazios nos nulos) |
| **Semipresencial** (`'Semipresencial'` ou `'2'`) e **EAD** (`'Educação a Distância - EAD'` ou `'3'`) | `[null, null, null, null, null, null, null]` (ignora `horario_*` persistido) | Não exige horários e não emite erro por configuração interna; exporta os 7 campos vazios |
| Outro valor desconhecido | Tratado como não Presencial (`null` nos 7) | Não exige horários |

- Exportação: `buildRegistro20` posiciona os 7 valores nas posições 7–13 do layout v4 (`'20|...|7|8|9|10|11|12|13|14...'`); campo nulo vira string vazia (mesmo padrão atual dos campos opcionais). Nenhum outro campo/ordem/separador é alterado.
- Validação: `validarRegistro20` deixa de consultar `quadro_aulas_horarios` para horários; `validarHorariosCoincidentes` continua lendo `horario_*` (agora preenchido) para conflitos de aluno entre turmas presenciais.
- Checagem de turmas duplicadas (regra 12 do R20): compõe a chave com `horariosParaCenso(turma)` (mesma fonte), preservando os demais componentes (nome, mediação, tipo, especial, etapa).

## 7. Invariantes

1. `dias_mesmo_horario = true` ⇒ para todo dia em `dias_funcionamento`, `horario_<dia> = turno.horario_inicial || '-' || turno.horario_final` (após save/migration); para dia fora de `dias_funcionamento`, `horario_<dia> = NULL`.
2. `dias_mesmo_horario = false` ⇒ para todo dia em `dias_funcionamento`, `horario_<dia>` é um intervalo válido; para dia fora, `NULL`.
3. Todo valor não nulo em `horario_<dia>` passa pela regra de horário (`HH:MM-HH:MM`, 00–23, múltiplos de 5, início < fim).
4. `dias_funcionamento` não vazio (regra existente do formulário/servidor) e com rótulos canônicos.
5. `turnos` continua array de 1 objeto com `turno` selecionado e horários válidos; nenhum campo novo em `turnos`.
6. Para Semipresencial/EAD, `horario_*` pode permanecer preenchido (configuração interna), mas `horariosParaCenso` sempre retorna `null` × 7 e a validação do Censo não acusa erro.
7. Alterações de dias/horários não escrevem no Quadro de Aulas (`quadro_aulas`, `quadro_aulas_horarios`) nem em outros dados operacionais.
8. Nenhum campo `horario_*` é gravado por `toggleTurmaAtiva`/exclusão; cópia entre anos leva `dias_mesmo_horario` e `horario_*` integralmente.

## 8. Exemplos

### 8.1 Modo Sim

Entrada:
```json
{
  "dias_mesmo_horario": true,
  "dias_funcionamento": ["Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira"],
  "turnos": [{ "turno": "Matutino", "horario_inicial": "07:00", "horario_final": "11:30" }]
}
```
Persistido:
```json
{
  "dias_mesmo_horario": true,
  "horario_domingo": null,
  "horario_segunda": "07:00-11:30",
  "horario_terca": "07:00-11:30",
  "horario_quarta": "07:00-11:30",
  "horario_quinta": "07:00-11:30",
  "horario_sexta": "07:00-11:30",
  "horario_sabado": null
}
```
Exibição: **Total por dia** `04:30`; **Carga horária semanal** `22:30`. Censo Presencial: campos 7 e 13 vazios; 8–12 `07:00-11:30`.

### 8.2 Modo Não

Entrada:
```json
{
  "dias_mesmo_horario": false,
  "dias_funcionamento": ["Segunda-feira", "Quarta-feira", "Sexta-feira"],
  "turnos": [{ "turno": "Matutino", "horario_inicial": "07:00", "horario_final": "11:30" }],
  "horario_segunda": "07:00-11:30",
  "horario_quarta": "07:00-11:30",
  "horario_sexta": "07:00-10:00",
  "horario_domingo": null,
  "horario_terca": null,
  "horario_quinta": null,
  "horario_sabado": null
}
```
Exibição: Segunda `04:30`, Quarta `04:30`, Sexta `03:00`; **Carga horária semanal** `12:00`. Censo Presencial: 7/9/11/13 vazios; 8 `07:00-11:30`; 10 `07:00-11:30`; 12 `07:00-10:00`.

### 8.3 EAD com configuração interna

Turma `Educação a Distância - EAD` com `horario_segunda = "08:00-12:00"` e `dias_mesmo_horario = true`.
- Exportação: campos 7–13 todos vazios.
- Validação: nenhum erro de horário.
- Formulário: exibe a configuração salva normalmente.
