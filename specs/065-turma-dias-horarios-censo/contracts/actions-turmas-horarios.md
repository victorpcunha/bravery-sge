# Contract: Módulo neutro, actions de Turma, Cópia e Censo

**Feature**: `specs/065-turma-dias-horarios-censo`  
**Refs**: [spec.md](../spec.md) · [data-model.md](../data-model.md) · [plan.md](../plan.md)

## 1. Módulo neutro `src/lib/turma-horarios.ts`

Sem `'use server'`, sem Supabase, sem APIs de navegador/servidor; importável por client components, Server Actions e smoke Node.

### Tipos

```ts
export type DiaSemanaChave =
  | 'domingo' | 'segunda' | 'terca' | 'quarta' | 'quinta' | 'sexta' | 'sabado'

export type HorarioDia = { inicio: string; fim: string }

export type HorariosPorDia = Partial<Record<DiaSemanaChave, HorarioDia | null>>

export type CampoHorarioTurma =
  | 'horario_domingo' | 'horario_segunda' | 'horario_terca' | 'horario_quarta'
  | 'horario_quinta' | 'horario_sexta' | 'horario_sabado'

export type CamposHorarioTurma = Record<CampoHorarioTurma, string | null>

export type EntradaConfiguracaoHorarios = {
  diasMesmoHorario: boolean
  diasFuncionamento: string[]          // rótulos como 'Domingo', 'Segunda-feira', ...
  turnos: unknown                       // [{ turno, horario_inicial, horario_final }]
  horariosPorDia?: HorariosPorDia       // usado no modo Não
}

export type ErroConfiguracaoHorario = {
  campo: string                        // ex.: 'turno.horario_inicial' | 'horario_segunda' | 'dias_funcionamento'
  dia?: DiaSemanaChave
  mensagem: string
}

export type ErroHorarioCenso = {
  dia: DiaSemanaChave | null           // null no erro geral de ausência de horários
  campo: CampoHorarioTurma             // no erro geral: 'horario_domingo'
  numeroCampo: number                  // 7..13 (geral: 7)
  regra: string
  mensagem: string
  valor: string
}

export type TurmaHorarioResumo = Pick<
  Record<string, unknown>,
  'tipo_mediacao' | 'dias_mesmo_horario' | 'dias_funcionamento' | 'turnos'
> & Partial<CamposHorarioTurma>
```

### Catálogo e constantes

| Export | Conteúdo |
|--------|----------|
| `DIAS_HORARIO` | Array na ordem Censo: `{ chave, rotulo, rotuloCurto, campo, numeroCampo }` — Domingo(7) … Sábado(13); `rotuloCurto` para pills (`Domingo`, `Segunda`, ...), `rotulo` completo (`Segunda-feira`, ...). |
| `CAMPOS_HORARIO_TURMA` | `['horario_domingo', ..., 'horario_sabado']` (ordem dos campos 7–13). |
| `REGEX_INTERVALO_HORARIO` | `/^([01]\d\|2[0-3]):([0-5]\d)-([01]\d\|2[0-3]):([0-5]\d)$/` (com checagem adicional de minutos múltiplos de 5 e início < fim). |
| `MENSAGENS_HORARIO` | Textos canônicos da seção 4 do [data-model.md](../data-model.md#4-regras-de-horário-censo). |

### Funções puras

| Função | Comportamento |
|--------|---------------|
| `normalizarDiaHorario(dia: unknown): DiaSemanaChave \| null` | Normaliza acentos/caixa/`-feira` (mesma semântica de `normalizarRotuloDia`/`indiceDiaSemana`); retorna `null` se desconhecido. |
| `validarHorarioHora(valor: string): string \| null` | Valida um valor `HH:MM` isolado: formato 2+2 dígitos, horas 00–23, minutos 00–55 múltiplos de 5. Retorna mensagem canônica ou `null`. |
| `validarIntervaloHorario(inicio: string, fim: string): ErroConfiguracaoHorario \| null` | Exige ambos válidos por `validarHorarioHora` e `inicio < fim`; mensagens específicas (vazio, formato/hora, minuto, ordem). |
| `validarIntervaloTexto(valor: string): string \| null` | Valida `HH:MM-HH:MM` persistido/legado (regex + horas + minutos múltiplos de 5 + ordem); retorna mensagem ou `null`. |
| `montarIntervalo(inicio: string, fim: string): string` | `` `${inicio}-${fim}` `` (sem validar). |
| `separarIntervalo(valor: unknown): HorarioDia \| null` | Converte `HH:MM-HH:MM` em `{ inicio, fim }`; retorna `null` se inválido/ausente. |
| `turnoPrincipal(turnos: unknown): { turno: string; horario_inicial: string; horario_final: string } \| null` | Extrai o primeiro turno do JSONB com segurança (string ou objeto). |
| `calcularDuracaoMinutos(inicio: string, fim: string): number \| null` | Diferença em minutos quando o intervalo é válido; `null` se inválido/vazio. |
| `formatarMinutosHHMM(minutos: number): string` | `HH:MM` com horas ≥ 2 dígitos, sem wrap de 24h (`270` → `04:30`, `3360` → `56:00`, `0` → `00:00`). |
| `validarConfiguracaoHorarios(entrada: EntradaConfiguracaoHorarios): ErroConfiguracaoHorario[]` | Valida: ≥1 dia selecionado; rótulos reconhecidos; turno selecionado; horários do turno válidos; no modo Não, todo dia selecionado com `horario_inicial` e `horario_final` válidos (e início < fim). Ignora `horariosPorDia` no modo Sim. Retorna lista vazia se válido. |
| `montarCamposHorarioTurma(entrada: EntradaConfiguracaoHorarios): { ok: true; campos: CamposHorarioTurma } \| { ok: false; erros: ErroConfiguracaoHorario[] }` | Valida via `validarConfiguracaoHorarios`; se ok, calcula os 7 campos efetivos: Sim → intervalo do turno para dias selecionados; Não → intervalo do `horariosPorDia` para dias selecionados; não selecionados → `null`. |
| `resolverConfiguracaoHorarios(turma: TurmaHorarioResumo): { mesmoHorario: boolean; diasSelecionados: string[]; horariosPorDia: HorariosPorDia; turno: { inicio: string; fim: string }; campos: CamposHorarioTurma }` | Leitura para a UI/edição: `mesmoHorario = turma.dias_mesmo_horario !== false` (legado default Sim); `diasSelecionados` normalizados; `horariosPorDia` parseado de `horario_*` (pode ser vazio no legado Sim); `turno` do `turnoPrincipal`. |
| `resolverResumoHorarios({ mesmoHorario, diasSelecionados, turno, horariosPorDia }): { duracaoDiaMinutos: number \| null; cargaSemanalMinutos: number \| null; pendente: boolean; duracaoDia: string \| null; cargaSemanal: string \| null; diasComErro: DiaSemanaChave[] }` | Cálculo de exibição para Sim/Não. No Sim: duração = turno; carga = duração × nº dias; pendente se turno vazio/inválido ou sem dias. No Não: soma só dias válidos; pendente se qualquer dia selecionado vazio/inválido; retorna os dias com erro para destaque inline. |
| `ehMediacaoPresencial(tipoMediacao: unknown): boolean` | `true` para `'Presencial'` e `'1'`; `false` caso contrário. |
| `horariosParaCenso(turma: TurmaHorarioResumo): (string \| null)[]` | Retorna 7 posições (Domingo→Sábado): se `ehMediacaoPresencial(turma.tipo_mediacao)` → valor de `turma[campo]` quando `string` não vazia (trim), senão `null`; caso contrário → `null` × 7. |
| `validarHorariosCenso(turma: TurmaHorarioResumo): ErroHorarioCenso[]` | Se não Presencial → `[]`. Se Presencial: valores = `horariosParaCenso(turma)`; se nenhum não nulo → erro geral (`dia: null`, `campo: 'horario_domingo'`, `numeroCampo: 7`, `regra: 'Horários da turma'`, mensagem da seção 4 do data-model; `valor: ''`); para cada valor não nulo inválido → erro por dia (`dia`, `campo`, `numeroCampo` 7–13; regra/mensagem conforme tabela do data-model; `valor` original). |

### Garantias

- Funções determinísticas, sem I/O, sem dependências de React/Next/Supabase.
- `horariosParaCenso` e `validarHorariosCenso` são a única fonte das regras dos campos 7–13 para exportação e validação.
- `montarCamposHorarioTurma` garante os invariantes 1–3 da seção 7 do data-model.
- Não altera `dias_funcionamento`, `turnos` nem qualquer outro campo da turma.

## 2. `createTurma` e `updateTurma` (`src/lib/actions/turmas.ts`)

### Campos novos aceitos no payload

Além dos campos atuais (`turnos`, `dias_funcionamento`, ...):

```ts
dias_mesmo_horario?: boolean
horario_domingo?: string | null
horario_segunda?: string | null
horario_terca?: string | null
horario_quarta?: string | null
horario_quinta?: string | null
horario_sexta?: string | null
horario_sabado?: string | null
```

- `Turma`/payload types ganham esses campos opcionais; `getTurma` continua com `select('*')` (retorna automaticamente as colunas).
- `dias_mesmo_horario` ausente é tratado como `true`.

### Comportamento

`createTurma(data, pessoaId)`:

1. Mantém `validarPermWrite('gestao-turmas.turmas', 'criar', pessoaId)`, validações de matriz/atividades e validação do ano letivo ativo da mesma escola (spec 064).
2. Monta a entrada de horários a partir de `dias_mesmo_horario`, `dias_funcionamento` e `turnos`; se `dias_mesmo_horario === false`, usa os campos `horario_*` do payload como horários por dia (`separarIntervalo` → `horariosPorDia`); no modo Sim ignora `horario_*` recebidos e deriva do turno.
3. Chama `montarCamposHorarioTurma`. Se `ok: false`, lança `new Error(erros[0].mensagem)` **antes** de qualquer insert/auditoria, sem gravar nada.
4. Grava `dias_mesmo_horario` e os 7 `campos` normalizados (sempre todos os 7; dias não selecionados = `null`), além de `turnos`/`dias_funcionamento` como hoje.
5. Mantém inserção de disciplinas/multietapa, auditoria `registrarTurma('criar', ...)` e retorno da turma criada.

`updateTurma(id, data, pessoaId)`:

1. Mantém `validarPermWrite('gestao-turmas.turmas', 'editar', pessoaId)`, `garantirTurmaAberta(id)` e leitura de `anterior` (`select('*')`).
2. Validações existentes de matriz/atividades permanecem.
3. Compõe estado final `{ ...anterior, ...data }` (com `dias_mesmo_horario` default `anterior.dias_mesmo_horario !== false` se ausente). No modo Não, usa os `horario_*` do estado final (payload sobrescrevendo anterior) como `horariosPorDia`; no modo Sim, deriva do turno final.
4. Chama `montarCamposHorarioTurma`; se inválido, lança `new Error(erros[0].mensagem)` sem atualizar nada.
5. Atualiza a turma incluindo `dias_mesmo_horario` e os 7 `campos` normalizados, além do restante já existente. Auditoria `registrarTurma('editar', ...)` com `anterior`/`final` captura os diffs das novas colunas automaticamente.

### Erros / garantias

- Mensagens lançadas: as canônicas de `validarConfiguracaoHorarios` (primeira da lista determinística: turno → dias → horários do turno/dia em ordem Domingo→Sábado).
- Nenhum registro é gravado em caso de recusa; permissões/isolamento por escola/validações existentes inalterados.
- `toggleTurmaAtiva`/`deleteTurma` não passam por essa validação e não são alterados.

## 3. Censo — Exportação (`src/lib/actions/censo.ts`)

- Remover a consulta `sb.from('quadro_aulas_horarios')` e a construção de `horariosPorTurma`.
- `buildRegistro20(turma, school, areasPorTurma)` (ou equivalente) deixa de receber o mapa de horários do Quadro.
- Campos 7–13:
  ```ts
  const horariosCenso = horariosParaCenso(turma)
  // fields: ... mediacaoCodigo, ...horariosCenso.map(v => v ?? ''), tipoTurmaCodigo, ...
  ```
- Contrato de saída:
  - Presencial: valores `HH:MM-HH:MM` das colunas `horario_*`; vazio quando nulo.
  - Semipresencial/EAD: os 7 campos sempre vazios, mesmo com `horario_*` preenchido.
  - Quantidade/ordem dos 66 campos do registro 20 e todos os demais registros/separadores `|` inalterados.
- Nenhuma outra consulta/regra do export é alterada; `validarCensoInternal` continua bloqueando exportação quando há erro de validação.

## 4. Censo — Validação (`src/lib/actions/censo-regras.ts`)

### `validarRegistro20(schoolId)`

- Remover a consulta a `quadro_aulas_horarios` do `Promise.all` e todo o bloco `horariosDerivados`/`DIA_MAP_TO_INEP`/`DIAS_SEMANA`/`HORARIO_REGEX` usado para derivar horários.
- No bloco de horários do loop de turmas:
  - Chamar `validarHorariosCenso(turma)`.
  - Para cada erro retornado, chamar `addErro(turma, erro.campo, erro.numeroCampo, erro.regra, erro.mensagem, erro.valor, 'horarios', erro.campo)`.
  - Não emitir erro para mediação 2/3 (função retorna vazio).
  - Não exigir `quadro_aulas` e não mencionar Quadro de Aulas nas mensagens.
- Checagem de **turmas duplicadas** (regra 12): usar `horariosParaCenso(turma).map(v => v ?? '').join(';')` na chave, mantendo nome/mediação/tipo/especial/etapa; mensagem existente preservada.

Contrato de erros:

| Cenário | Resultado |
|---------|-----------|
| Presencial com ≥1 horário válido | Nenhum erro de horário |
| Presencial sem nenhum dos 7 horários | 1 erro: `campoInep='horario_domingo'`, `numeroCampo=7`, `regra='Horários da turma'`, `secao='horarios'`, mensagem da tabela do data-model |
| Presencial com valor inválido em um dia | 1 erro por dia/campo inválido: `campoInep='horario_<dia>'`, `numeroCampo=7..13`, `secao='horarios'`, regra/mensagem específica |
| Semipresencial/EAD (com ou sem `horario_*`) | Nenhum erro de horário |

### `validarHorariosCoincidentes(schoolId)`

- Sem alteração de código: continua lendo `horario_domingo..horario_sabado` das turmas presenciais; como as colunas passam a ser preenchidas, a validação passa a detectar sobreposição real de horários do aluno.

### `getCorrectionUrl`

- Sem alteração: registro 20 → `/gestao-turmas/turmas?edit=<turmaId>`; erros de horários abrem o modal da turma.

## 5. Cópia de Turmas (`src/lib/actions/turmas-copia.ts`)

- `TurmaRow` ganha `dias_mesmo_horario: boolean | null`.
- `payload` do insert de nova turma ganha `dias_mesmo_horario: turma.dias_mesmo_horario ?? true`.
- As sete colunas `horario_*` já são copiadas no payload atual (`turma.horario_* ?? null`) — manter.
- Nenhuma outra mudança; `dias_funcionamento` e `turnos` já são copiados.

## 6. Permissões, auditoria e integrações

- **Permissões**: nenhum recurso novo; `createTurma`/`updateTurma` continuam exigindo `gestao-turmas.turmas` (`criar`/`editar`); isolamento por `school_id` inalterado.
- **Auditoria**: `registrarTurma` existente recebe `anterior`/`final` completos (`select('*')`); diffs de `dias_mesmo_horario` e `horario_*` aparecem automaticamente no módulo `Turmas`.
- **Calendário/demais módulos**: `dias_funcionamento` mantém rótulos e `turnos` mantém shape; nenhuma alteração em `calendario-turma.ts`, `matriculas.ts`, `diario-classe.ts`, `relatorios_customizados.sql`.
- **Quadro de Aulas**: nenhuma escrita/leitura alterada; a configuração de dias/horários não modifica `quadro_aulas`/`quadro_aulas_horarios`.
