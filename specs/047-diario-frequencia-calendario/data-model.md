# Data Model: Diário de Classe — Dias Letivos do Calendário da Etapa e KPIs

**Feature**: `specs/047-diario-frequencia-calendario/spec.md`

**Date**: 2026-12-06

**Status**: modelo derivado; **nenhuma migration** nesta feature.

## 1. Escopo do modelo

A feature não cria tabelas nem colunas. Ela deriva “dias letivos aplicáveis” e totais a partir de dados já existentes. As entidades abaixo documentam o que é lido e as estruturas de retorno que circulam entre Server Actions e UI.

## 2. Entidades persistidas (existentes)

### 2.1 `academico_anos_letivos`

| Campo | Tipo | Uso |
|---|---|---|
| `id` | uuid | Vínculo com calendários e turmas |
| `school_id` | uuid | Isolamento multi-tenant |
| `descricao` | varchar | Exibição |
| `data_inicio` | date | Fallback de faixa quando não há calendário da etapa |
| `data_termino` | date | Fallback de faixa |
| `status` | varchar | `ativo`/`planejamento`/`encerrado` (não é `ativo` boolean) |

### 2.2 `academico_calendarios`

| Campo | Tipo | Uso |
|---|---|---|
| `id` | uuid | Identidade |
| `ano_letivo_id` | uuid | Filtro por ano |
| `descricao` | varchar | Nome do calendário |
| `data_inicio` | date | Início da vigência |
| `data_termino` | date | Fim da vigência |
| `etapas` | text[] | Códigos/nomes das etapas atendidas; vazio = todas |

**Regra de aplicabilidade**: um calendário se aplica à turma quando `etapas` está vazio ou intersecta os identificadores/códigos das etapas da turma (etapa principal + `turmas_multietapa`).

### 2.3 `academico_calendario_eventos`

| Campo | Tipo | Uso |
|---|---|---|
| `id` | uuid | Identidade |
| `calendario_id` | uuid | Calendário pai |
| `descricao` | varchar | Exibição |
| `tipo` | varchar | `dia_letivo`, `recesso`, `nao_letivo`, `periodo_avaliativo` |
| `data_inicio` | date | Início do evento |
| `data_termino` | date | Fim do evento |
| `etapas` | text[] | Etapas atendidas; vazio = todas |
| `recorrencia_tipo` | varchar | Persistido; não exposto no formulário atual — tratado como intervalo contínuo |
| `recorrencia_dias` | text[] | Idem |

**Regra de aplicabilidade**: o evento se aplica quando `etapas` está vazio ou intersecta as etapas consideradas. Eventos de `periodo_avaliativo` não alteram a natureza letiva do dia; apenas delimitam um período para o KPI.

### 2.4 `turmas`

| Campo | Tipo | Uso |
|---|---|---|
| `id` | uuid | Identidade |
| `school_id` | uuid | Isolamento multi-tenant |
| `ano_letivo_id` | uuid | Ano letivo |
| `etapa_ensino_id` | uuid | Etapa principal |
| `dias_funcionamento` | jsonb | Rótulos (`Segunda-feira`, `Sábado`, ...) |
| `nome` | varchar | Exibição |

**Regra**: `dias_funcionamento` vazio é estado de configuração incompleta (`sem_funcionamento`), não “todos os dias”.

### 2.5 `turmas_multietapa`

| Campo | Tipo | Uso |
|---|---|---|
| `turma_id` | uuid | Turma |
| `etapa_ensino_id` | uuid | Etapa adicional |

**Regra**: a turma considera a união da etapa principal com todas as etapas adicionais para resolver calendários e eventos.

### 2.6 `academico_etapas_ensino`

| Campo | Tipo | Uso |
|---|---|---|
| `id` | uuid | Identidade |
| `etapa_codigo` | integer | Código INEP usado em `calendarios.etapas`/`eventos.etapas` |
| `etapa_nome` | varchar | Exibição |

**Regra**: a resolução de etapas compara tanto `id` quanto `etapa_codigo` (o calendário pode armazenar código ou nome).

### 2.7 `quadro_aulas`

| Campo | Tipo | Uso |
|---|---|---|
| `id` | uuid | Identidade |
| `school_id` | uuid | Isolamento |
| `turma_id` | uuid | Turma |
| `ano_letivo_id` | uuid | Ano letivo |
| `data_inicial` | date | Início da vigência |
| `data_final` | date | Fim da vigência |
| `ativo` | boolean | Quadro vigente |

**Regra**: `data_inicial`/`data_final` devem estar contidas na faixa aplicável (calendário da etapa ou, na ausência, ano letivo). A inconsistência é derivada e nunca persistida.

### 2.8 `academico_frequencias_dia`

| Campo | Tipo | Uso |
|---|---|---|
| `turma_id` | uuid | Turma |
| `aluno_id` | uuid | Aluno |
| `dia_letivo` | date | Data do registro |
| `status` | varchar | `P`, `F`, `FJ` (nulo = sem registro) |

**Regra**: registros existentes são preservados mesmo quando o dia deixa de ser letivo. Eles não entram na lista editável, mas são sinalizados.

## 3. Estruturas derivadas (TypeScript)

### 3.1 `EventoDia` — entrada do cálculo puro

```ts
type TipoEventoDia = 'dia_letivo' | 'recesso' | 'nao_letivo' | 'periodo_avaliativo'

type EventoDia = {
  id?: string
  tipo: TipoEventoDia
  data_inicio: string   // YYYY-MM-DD
  data_termino: string  // YYYY-MM-DD
  etapas?: string[] | null
}
```

### 3.2 `FonteCalendario` — vigência + eventos

```ts
type FonteCalendario = {
  id?: string
  data_inicio: string | null
  data_termino: string | null
  etapas?: string[] | null
  eventos: EventoDia[]
}
```

### 3.3 `OpcoesDiasLetivos`

```ts
type OpcoesDiasLetivos = {
  etapaRefs?: Set<string> | null       // null/empty = sem filtro de etapa
  diasFuncionamento?: number[] | null  // 0=domingo ... 6=sábado; null = sem filtro de turma
}
```

### 3.4 `DiaCalendarioLetivo`

```ts
type DiaCalendarioLetivo = {
  data: string          // YYYY-MM-DD
  diaSemana: number     // 0..6
  isLetivo: boolean
  isRecesso: boolean
  isNaoLetivo: boolean
}
```

### 3.5 `DiasLetivosTurmaResultado` — retorno de `getDiasLetivosDaTurma`

```ts
type MotivoDiasLetivos =
  | 'ok'
  | 'sem_calendario'
  | 'sem_dias_no_calendario'
  | 'sem_dias_aplicaveis'
  | 'sem_funcionamento'

type DiasLetivosTurmaResultado = {
  dias: number[]                 // dias do mês aplicáveis (1..31)
  datas: string[]                // YYYY-MM-DD, mesma ordem
  totalMes: number               // === dias.length
  totalCalendarioMes: number     // letivos do calendário no mês, sem filtro de funcionamento
  totalPeriodo: number           // soma dos períodos avaliativos (ou total do calendário sem períodos)
  temPeriodos: boolean
  motivo: MotivoDiasLetivos
  faixa: { inicio: string; fim: string } | null
  origem: 'calendario' | 'ano_letivo' | 'sem_limite'
}
```

### 3.6 `PeriodoAvaliativo`

```ts
type PeriodoAvaliativo = {
  id: string
  descricao: string
  data_inicio: string
  data_termino: string
  etapas: string[]
}
```

### 3.7 `ContextoCalendarioTurma` (interno do servidor)

```ts
type ContextoCalendarioTurma = {
  turma: {
    id: string
    school_id: string | null
    ano_letivo_id: string | null
    etapa_ensino_id: string | null
    dias_funcionamento: string[]
  }
  anoLetivo: { data_inicio: string | null; data_termino: string | null } | null
  etapas: { id: string; etapa_codigo: number | null }[]
  etapaRefs: Set<string>
  diasFuncionamento: number[]
  temSabadoTurma: boolean
  calendarios: { id: string; data_inicio: string; data_termino: string; etapas: string[] }[]
  fontes: FonteCalendario[]
  periodos: PeriodoAvaliativo[]
  faixa: { inicio: string; fim: string } | null
  origem: 'calendario' | 'ano_letivo' | 'sem_limite'
  sabadosLetivos: string[]
}
```

## 4. Regras de derivação

### 4.1 Classificação de um dia

Ordem de precedência (do mais forte para o mais fraco):

1. Existe evento aplicável `recesso` ou `nao_letivo` no dia → **não letivo**.
2. Existe evento aplicável `dia_letivo` no dia → **letivo**.
3. Nenhum evento de natureza → **padrão**: segunda a sexta letivo; sábado e domingo não letivos.
4. `periodo_avaliativo` não altera a classificação; serve apenas de intervalo para totais.

### 4.2 Aplicabilidade à turma

Um dia classificado como letivo só entra na lista quando:

- `diasFuncionamento` é `null` (visão Calendários, sem turma), **ou**
- o índice do dia da semana está em `diasFuncionamento`.

Para sábado/domingo, além disso, é necessário `dia_letivo` explícito (o padrão já é não letivo).

### 4.3 Vigência

- A data precisa estar dentro de ao menos uma `FonteCalendario` aplicável.
- Em turmas multietapa, a união das vigências é usada; não se enumeram datas fora de todas as fontes.
- A faixa exibida ao usuário (Quadro de Aulas) continua sendo `menor início`/`maior fim` das fontes aplicáveis, com fallback para o ano letivo.

### 4.4 Totais

- `totalMes` = quantidade de datas em `datas` (igual à lista).
- `totalCalendarioMes` = mesma contagem sem `diasFuncionamento`, usada para explicar diferenças.
- `totalPeriodo`:
  - com períodos: soma de `contarDiasLetivosNoIntervalo(fontes, periodo.inicio, periodo.fim, opcoes)` para cada período;
  - sem períodos: `contarDiasLetivosNoIntervalo(fontes, faixa.inicio, faixa.fim, opcoes)`.
- Períodos sobrepostos são somados individualmente (a spec pede “soma dos bimestres”).

### 4.5 Inconsistência do Quadro de Aulas

```
inconsistente =
  data_inicial < faixa.inicio ||
  data_final > faixa.fim ||
  data_final < data_inicial ||
  data_inicial/final ausente
```

Quando não há faixa (`sem_limite`), só as duas últimas condições se aplicam. A inconsistência é calculada em leitura, não gravada.

## 5. Máquina de estados da aba Frequência por Dia

| Estado | Condição | Conteúdo |
|---|---|---|
| `loading` | Requisição em andamento | Skeleton/spinner; sem mensagem de vazio |
| `ok` | `motivo = 'ok'` | KPIs + lista de dias + tabela |
| `sem_calendario` | Nenhum calendário aplicável | EmptyState “Calendário da etapa não configurado” + atalho |
| `sem_dias_no_calendario` | Calendário sem letivos no mês | EmptyState “Nenhum dia letivo encontrado para este mês” + atalho |
| `sem_dias_aplicaveis` | Calendário tem letivos, turma não funciona neles | EmptyState específico + atalhos |
| `sem_funcionamento` | `dias_funcionamento` vazio | EmptyState “Dias de funcionamento não configurados” + atalho para turmas |
| `erro` | Falha de carregamento | Toast + possibilidade de recarregar |

Aviso adicional (não é estado vazio): `registrosForaDoCalendario.length > 0` → banner de registros preservados fora do calendário.

## 6. Invariantes

1. `totalMes === dias.length === datas.length`.
2. Nenhuma data em `datas` está fora de todas as fontes aplicáveis.
3. Nenhuma data em `datas` é `recesso`/`nao_letivo`.
4. Nenhuma data em `datas` tem dia da semana fora de `diasFuncionamento`.
5. `totalCalendarioMes >= totalMes` (igual quando a turma funciona em todos os letivos).
6. `totalPeriodo` é calculado pela mesma função de classificação usada na lista.
7. Em calendário de uma etapa e turma que funciona em todos os dias letivos, `totalMes` do mês e o badge mensal de Calendários são iguais.
8. Registros de frequência nunca são apagados por mudança de calendário.
9. Quadro com datas fora da faixa nunca é salvo; se já existir, é sinalizado em leitura.

## 7. Migrations

**Nenhuma.** Não há alteração de schema, seed, RLS ou backfill. A feature depende apenas de índices existentes (`ano_letivo_id`, `turma_id`, `calendario_id`). Se a validação manual revelar consultas lentas em produção, um índice em `academico_calendario_eventos(calendario_id, data_inicio, data_termino)` pode ser avaliado em feature futura — fora do escopo.
