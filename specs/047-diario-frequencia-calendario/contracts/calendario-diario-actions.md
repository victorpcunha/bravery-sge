# Contracts: Diário de Classe — Dias Letivos do Calendário da Etapa e KPIs

**Feature**: `specs/047-diario-frequencia-calendario/spec.md`

**Date**: 2026-12-06

**Tipo de contrato**: Server Actions (Next.js) + funções puras compartilhadas + contrato de estados de UI. Não há API Route.

## 1. Módulo puro `src/lib/calendario-utils.ts`

Sem `'use server'`; pode ser importado por Server Actions e client components. Não acessa banco.

### 1.1 Tipos

```ts
export type TipoEventoDia = 'dia_letivo' | 'recesso' | 'nao_letivo' | 'periodo_avaliativo'

export type EventoDia = {
  id?: string
  tipo: TipoEventoDia
  data_inicio: string
  data_termino: string
  etapas?: string[] | null
}

export type FonteCalendario = {
  id?: string
  data_inicio: string | null
  data_termino: string | null
  etapas?: string[] | null
  eventos: EventoDia[]
}

export type OpcoesDiasLetivos = {
  etapaRefs?: Set<string> | null
  diasFuncionamento?: number[] | null
}

export type ClassificacaoDia = 'letivo' | 'nao_letivo' | 'padrao'

export type DiaCalendarioLetivo = {
  data: string
  diaSemana: number
  isLetivo: boolean
  isRecesso: boolean
  isNaoLetivo: boolean
}
```

### 1.2 Funções

```ts
// Classifica um dia considerando todos os eventos aplicáveis.
// Precedência: recesso/nao_letivo > dia_letivo > padrão (Seg-Sex letivo).
export function classificarDia(
  eventos: EventoDia[],
  data: string,
  etapaRefs?: Set<string> | null
): ClassificacaoDia

// Lista todas as datas do intervalo, com flags para o grid de Calendários.
export function listarDiasDoIntervalo(
  fontes: FonteCalendario[],
  inicio: string,
  fim: string,
  opcoes?: OpcoesDiasLetivos
): DiaCalendarioLetivo[]

// Lista apenas as datas letivas aplicáveis, ordenadas e sem duplicidade.
export function listarDiasLetivos(
  fontes: FonteCalendario[],
  opcoes?: OpcoesDiasLetivos
): string[]

// Lista apenas as datas letivas aplicáveis dentro do mês (1-based).
export function listarDiasLetivosDoMes(
  fontes: FonteCalendario[],
  ano: number,
  mes: number,
  opcoes?: OpcoesDiasLetivos
): string[]

// Conta dias letivos aplicáveis dentro do intervalo fechado.
export function contarDiasLetivosNoIntervalo(
  fontes: FonteCalendario[],
  inicio: string,
  fim: string,
  opcoes?: OpcoesDiasLetivos
): number

// Agrupa todos os dias por mês para o grid de Calendários.
export function getDiasLetivosPorMes(
  fontes: FonteCalendario[],
  opcoes?: OpcoesDiasLetivos
): Record<string, { dias: DiaCalendarioLetivo[]; totalLetivos: number }>

// Soma os períodos avaliativos informados.
export function getTotaisPeriodos(
  fontes: FonteCalendario[],
  periodos: { id: string; data_inicio: string; data_termino: string }[],
  opcoes?: OpcoesDiasLetivos
): { id: string; total: number }[]
```

**Invariantes**:
- `listarDiasLetivos` retorna `YYYY-MM-DD`, ordenado, único.
- `diasFuncionamento: null` = sem filtro de turma; `[]` = nenhum dia aplicável.
- `etapaRefs` nulo/vazio = sem filtro de etapa.
- Nenhuma função usa `toISOString()`.

## 2. Server Action `getDiasLetivosDaTurma`

**Arquivo**: `src/lib/actions/diario-classe.ts`

```ts
export async function getDiasLetivosDaTurma(
  turmaId: string,
  ano: number,
  mes: number,
  pessoaId?: string | null,
  schoolId?: string | null
): Promise<DiasLetivosTurmaResultado>
```

### 2.1 Entrada

| Campo | Obrigatório | Regra |
|---|---|---|
| `turmaId` | sim | UUID existente |
| `ano` | sim | Inteiro; usado com `mes` |
| `mes` | sim | 1..12 |
| `pessoaId` | recomendado | Se presente, valida `gestao-pedagogica.diario-classe.frequencia` / `visualizar` |
| `schoolId` | recomendado | Se presente, exige `turma.school_id === schoolId` |

### 2.2 Saída

```ts
type DiasLetivosTurmaResultado = {
  dias: number[]
  datas: string[]
  totalMes: number
  totalCalendarioMes: number
  totalPeriodo: number
  temPeriodos: boolean
  motivo:
    | 'ok'
    | 'sem_calendario'
    | 'sem_dias_no_calendario'
    | 'sem_dias_aplicaveis'
    | 'sem_funcionamento'
  faixa: { inicio: string; fim: string } | null
  origem: 'calendario' | 'ano_letivo' | 'sem_limite'
}
```

### 2.3 Regras de erro

| Situação | Comportamento |
|---|---|
| Turma inexistente | `throw new Error('Turma não encontrada')` |
| `schoolId` divergente | `throw new Error('Turma não encontrada')` |
| Sem permissão de leitura | erro de permissão da camada `perfis` |
| Mês inválido | `throw new Error('Mês inválido')` |
| Sem calendário aplicável | retorno `motivo='sem_calendario'`, `dias=[]`, `totalMes=0` |
| Sem dias de funcionamento | retorno `motivo='sem_funcionamento'`, `dias=[]` |
| Calendário sem letivos no mês | retorno `motivo='sem_dias_no_calendario'`, `dias=[]`, `totalCalendarioMes=0` |
| Calendário com letivos, nenhum aplicável | retorno `motivo='sem_dias_aplicaveis'`, `dias=[]`, `totalCalendarioMes>0` |

### 2.4 Invariantes de resposta

- `totalMes === dias.length === datas.length`.
- `datas[i]` corresponde a `dias[i]` no mês/ano informados.
- `totalCalendarioMes >= totalMes`.
- `totalPeriodo >= 0`.
- `faixa` é a união dos calendários aplicáveis ou o ano letivo (fallback).

## 3. Server Action `getContextoCalendarioTurma` (contrato público preservado)

**Arquivo**: `src/lib/actions/quadro-aulas.ts`

```ts
export type ContextoCalendarioTurma = {
  turmaId: string
  schoolId: string | null
  anoLetivoId: string | null
  etapaIds: string[]
  faixa: { inicio: string; fim: string } | null
  origem: 'calendario' | 'ano_letivo' | 'sem_limite'
  temSabadoTurma: boolean
  sabadosLetivos: string[]
}

export async function getContextoCalendarioTurma(
  turmaId: string,
  schoolId?: string | null
): Promise<ContextoCalendarioTurma>
```

**Mudança interna**: passa a delegar ao novo helper server-side `carregarContextoCalendarioTurma` (`src/lib/calendario-turma.ts`), que lê todos os eventos e etapas. O contrato público e o payload para o client permanecem iguais.

**Erros**: turma inexistente ou `school_id` divergente → `Error('Turma não encontrada')`.

## 4. Helper server-side `carregarContextoCalendarioTurma`

**Arquivo**: `src/lib/calendario-turma.ts` (sem `'use server'`; importado apenas por actions).

```ts
export async function carregarContextoCalendarioTurma(
  turmaId: string,
  schoolId?: string | null
): Promise<ContextoCalendarioTurmaCompleto>
```

Retorna o contexto interno documentado em `data-model.md` §3.7, incluindo `fontes` (calendários aplicáveis + eventos) e `periodos`.

**Regras**:
- Consultas em lote; nenhuma consulta por dia.
- Calendários sem `etapas` aplicam-se a todas.
- Eventos sem `etapas` aplicam-se a todas.
- `sabadosLetivos` considera somente eventos `tipo='dia_letivo'`.

## 5. Server Action `getQuadrosAulas` (extensão de contrato)

**Arquivo**: `src/lib/actions/quadro-aulas.ts`

`QuadroListagem` ganha:

```ts
faixa_permitida: { inicio: string; fim: string } | null
origem_faixa: 'calendario' | 'ano_letivo' | 'sem_limite'
```

- `calendario_inconsistente` permanece.
- A listagem continua em lote (sem N+1).
- A UI usa `mensagemFaixaPermitida` para montar o texto do tooltip.

## 6. Funções puras de validação do Quadro

**Arquivo**: `src/lib/quadro-calendario.ts`

```ts
export function mensagemFaixaPermitida(resolucao: ResolucaoFaixa): string | null
```

- Retorna `null` quando não há faixa.
- Retorna `Selecione uma data entre DD/MM/AAAA e DD/MM/AAAA, conforme o calendário da etapa.` quando `origem='calendario'`.
- Retorna a variante do ano letivo quando `origem='ano_letivo'`.

`validarFaixaQuadro` passa a reutilizar `mensagemFaixaPermitida` para não duplicar o texto.

`listarSabadosLetivos` passa a ignorar eventos que não sejam `tipo='dia_letivo'`.

## 7. Contrato do `DatePicker`

**Arquivo**: `src/components/ui/date-picker.tsx`

| Situação | Hoje | Novo contrato |
|---|---|---|
| Dia fora de `minDate`/`maxDate` no calendário | desabilitado | mantido |
| Data digitada acima de `maxDate` | ignorada (sem `onChange`) | mantida, mas restaura o texto do valor atual |
| Data digitada abaixo de `minDate` | **aceita** (bug) | rejeitada; restaura o texto do valor atual |
| Data válida digitada | `onChange(YYYY-MM-DD)` | mantido |

O `DatePicker` não exibe mensagem própria; a mensagem fica no formulário que conhece a faixa (`quadro-aulas/cadastro/page.tsx`).

## 8. Contrato de UI — Frequência por Dia

### 8.0 Props

| Prop | Tipo | Regra |
|---|---|---|
| `turmaId` | `string` | Obrigatória |
| `alunos` | `AlunoMatriculado[]` | Obrigatória |
| `disciplinas?` | `any[]` | Mantida |
| `readOnly?` | `boolean` | Mantida |
| `anoInicial?` | `number` | Ano letivo da turma; fallback para o ano corrente |

### 8.1 KPIs

| KPI | Fonte | Regra |
|---|---|---|
| Dias letivos no mês | `resultado.totalMes` | igual à quantidade de colunas/dias da lista |
| Total do período | `resultado.totalPeriodo` | rótulo “Total do período”; legenda indica “Soma dos bimestres” ou “Total do calendário (sem bimestres)” |
| Dias c/ registro | registros do mês ∩ `resultado.datas` | derivado no cliente |
| Dias pendentes | `totalMes - diasComRegistro` | derivado no cliente |

### 8.2 Estados vazios

| `motivo` | Título | Ação |
|---|---|---|
| `sem_calendario` | Calendário da etapa não configurado | “Abrir Calendários” → `/gestao-academica/estrutura-academica` |
| `sem_dias_no_calendario` | Nenhum dia letivo encontrado para este mês | “Abrir Calendários” |
| `sem_dias_aplicaveis` | Nenhum dia letivo aplicável à turma neste mês | “Abrir Calendários” + “Ajustar turma” → `/gestao-turmas/turmas` |
| `sem_funcionamento` | Dias de funcionamento da turma não configurados | “Ajustar turma” → `/gestao-turmas/turmas` |

A mensagem literal “Nenhum dia letivo encontrado para este mês” aparece **somente** em `sem_dias_no_calendario`.

### 8.3 Avisos

- `totalCalendarioMes > totalMes`: nota “X dia(s) letivo(s) do calendário não fazem parte dos dias de funcionamento da turma.”
- Registros fora do calendário: banner `role="status"` com as datas e o texto de preservação/não edição.

### 8.4 Acessibilidade

- KPIs com rótulos textuais (não dependem só de cor).
- Estados vazios com `role="status"`/`aria-live` (herdado do `EmptyState`).
- Células desabilitadas com `title`/tooltip explicando o motivo.
- Links de atalho focáveis e com texto descritivo.

## 9. Matriz de rastreabilidade requisito → contrato

| Requisito | Onde é atendido |
|---|---|
| FR-001..FR-006 | `listarDiasLetivosDoMes` + `getDiasLetivosDaTurma` |
| FR-007 | `totalMes` + KPI da aba |
| FR-008 | `totalPeriodo` + `getTotaisPeriodos` |
| FR-009..FR-010 | módulo único + uso em `TabCalendarios` |
| FR-011..FR-014 | `motivo` + estados vazios |
| FR-015..FR-020 | `validarFaixaQuadro` + UI do Quadro + `getQuadrosAulas` |
| FR-021 | recarga da action/renderização a cada abertura ou mudança de calendário |
| FR-022 | aviso de registros fora do calendário preservados |
| FR-023 | strings `YYYY-MM-DD` sem fuso |
| FR-024 | nota de diferença `totalCalendarioMes > totalMes` |
