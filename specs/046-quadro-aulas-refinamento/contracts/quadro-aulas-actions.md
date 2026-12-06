# Contratos — Server Actions do Quadro de Aulas

**Feature**: `046-quadro-aulas-refinamento`

**Arquivo**: `src/lib/actions/quadro-aulas.ts`

**Helpers puros**: `src/lib/quadro-calendario.ts` (sem `'use server'`)

## Tipos compartilhados

```ts
export type OrigemFaixa = 'calendario' | 'ano_letivo' | 'sem_limite'

export type ContextoCalendarioTurma = {
  turmaId: string
  schoolId: string | null
  anoLetivoId: string | null
  etapaIds: string[]
  faixa: { inicio: string; fim: string } | null
  origem: OrigemFaixa
  temSabadoTurma: boolean
  sabadosLetivos: string[]
}

export type ValidacaoRemocaoAula = {
  bloqueado: boolean
  motivo?: string
}

export type QuadroItemTipo = 'disciplina' | 'atividade'

export type QuadroItem = {
  id: string
  nome: string
  nomeAbreviado?: string | null
  tipo: QuadroItemTipo
}

export type ItensQuadroTurma = {
  tipo: QuadroItemTipo
  itens: QuadroItem[]
}

export type HorarioRow = {
  id?: string
  quadro_aula_id?: string
  dia_semana: number
  horario_inicial: string
  horario_final: string
  disciplina_id: string | null
  atividade_complementar_codigo: string | null
  professor_id: string | null
}
```

## `getItensQuadroDaTurma`

```ts
export async function getItensQuadroDaTurma(
  turmaId: string
): Promise<ItensQuadroTurma>
```

**Contrato**
- Lê `turmas.tipos_turma` e `atividade_complementar_1..6`.
- Se `tipos_turma` for exatamente `['Atividade Complementar']`, retorna `{ tipo: 'atividade', itens }` com os códigos configurados resolvidos por `getAtividadeByCodigo`; códigos fora do catálogo usam `Atividade {codigo}`.
- Nos demais casos, retorna `{ tipo: 'disciplina', itens }` via `getDisciplinasDaTurma`, preservando o fluxo anterior.
- Não valida permissão de escrita; é leitura de apoio da tela.

## `getContextoCalendarioTurma`

```ts
export async function getContextoCalendarioTurma(
  turmaId: string,
  schoolId?: string | null
): Promise<ContextoCalendarioTurma>
```

**Pré-condições**
- `turmaId` não vazio.
- `schoolId` é opcional para compatibilidade; quando informado, precisa ser igual a `turmas.school_id`.

**Pós-condições**
- Retorna a faixa aplicável (calendário → ano letivo → `null`).
- `etapaIds` contém a etapa principal + multietapa.
- `sabadosLetivos` contém apenas sábados cobertos por eventos `dia_letivo`, ordenados e sem duplicatas.
- Não lança erro para ausência de calendário; sinaliza via `origem`/`faixa`.

**Erros**
- Turma inexistente ou fora do `schoolId`: `Turma não encontrada`.
- Falha de banco: propaga erro.

## `getDiasExtrasDoCalendario`

```ts
export async function getDiasExtrasDoCalendario(
  turmaId: string,
  dataInicial?: string,
  dataFinal?: string,
  schoolId?: string | null
): Promise<string[]>
```

**Contrato**
- Wrapper de `getContextoCalendarioTurma`.
- Retorna **somente sábados** (`new Date(...).getDay() === 6`).
- Se `dataInicial`/`dataFinal` forem informados, filtra pelo intervalo inclusivo.
- Sem `temSabadoTurma`, retorna `[]`.
- Mantém a ordem crescente `YYYY-MM-DD`.

**Compatibilidade**
- Único call-site atual: `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx:123`.
- O comportamento antigo (qualquer dia fora da grade regular) deixa de existir por decisão da spec 046.

## `getQuadrosAulas`

```ts
export async function getQuadrosAulas(
  schoolId: string | null,
  anoLetivoId?: string
): Promise<QuadroListagem[]>
```

**Adição**
- Cada item ganha `calendario_inconsistente: boolean`.
- O cálculo é em lote: anos letivos + calendários + etapas das turmas, sem query por linha.
- `calendario_inconsistente=true` quando:
  - existe faixa aplicável e `data_inicial` ou `data_final` está ausente; ou
  - `data_inicial < faixa.inicio`; ou
  - `data_final > faixa.fim`.
- Sem faixa aplicável (`origem='sem_limite'`), não marcar como inconsistente por data (apenas datas ausentes/invertidas, se a tela já validar).

**Compatibilidade**
- Campos existentes preservados; a listagem só adiciona a badge.

## `updateQuadroAula`

```ts
export async function updateQuadroAula(
  id: string,
  data: {
    data_inicial?: string
    data_final?: string
    tempo_aula_minutos?: number
    intervalos?: Intervalo[]
    status?: string
    ativo?: boolean
    horarios?: HorarioRow[]
  },
  pessoaId?: string | null
): Promise<void>
```

**Mudança de comportamento**
- `horarios` passa a ser sincronizado por chave `dia_semana|horario_inicial|horario_final`.
- Horários com a mesma chave e mesmos campos preservam o `id`.
- Horários novos são inseridos.
- Horários ausentes são inativados (`ativo=false`) se não houver frequência.
- Alterações de disciplina/atividade ou professor em horário existente são feitas no mesmo `id` se não houver frequência.
- `disciplina_id` e `atividade_complementar_codigo` são mutuamente exclusivos; ao menos um deve estar preenchido para a aula existir.

**Bloqueios**
- Remover horário com frequência em `academico_frequencias_aula`:
  - `throw new Error('Não é possível remover esta data porque já existe frequência registrada para este dia. Exclua primeiro o registro de frequência no Diário de Classe.')`
- Alterar disciplina/professor de horário com frequência:
  - `throw new Error('Não é possível alterar ou remover esta aula porque já existe frequência registrada no Diário de Classe. Exclua primeiro o registro de frequência.')`

**Pré-condições**
- `validarPermWrite('gestao-turmas.quadro-aulas', 'editar', pessoaId)`.
- Quadro existente; turma aberta (`garantirTurmaAberta`).
- Datas válidas contra o contexto do calendário (revalidação server-side).

**Pós-condições**
- Nenhuma frequência fica órfã.
- Auditoria registra o estado final, sem mudança de contrato.
- IDs de horários inalterados permanecem estáveis.

## `validarRemocaoAula`

```ts
export async function validarRemocaoAula(
  horarioId: string
): Promise<ValidacaoRemocaoAula>
```

**Uso**: pré-checagem da lixeira no popover.

**Contrato**
- `{ bloqueado: false }` quando não há frequência vinculada.
- `{ bloqueado: true, motivo: '<mensagem>' }` quando existe registro em `academico_frequencias_aula` com `horario_id = horarioId`.
- Não remove nada; é somente leitura.
- A validação definitiva continua em `updateQuadroAula`.

## `removerDataExtra` (existente, preservado)

```ts
export async function removerDataExtra(dataExtraId: string, pessoaId?: string | null)
```

**Contrato mantido**
- Verifica `academico_frequencias_aula` por `turma_id` + `data_aula` e `academico_frequencias_dia` por `turma_id` + `dia_letivo`.
- Com frequência: bloqueia com a mensagem existente.
- Sem frequência: remove o bloco/data extra.

## Permissões e escopo

| Operação | Permissão |
|---|---|
| Ler contexto do calendário | Nenhuma permissão de escrita; valida `schoolId` da turma quando informado |
| Ler quadros | `getQuadrosAulas` já escopa por `schoolId` |
| Salvar/alterar quadro | `validarPermWrite('gestao-turmas.quadro-aulas', 'editar', pessoaId)` |
| Criar quadro | `validarPermWrite('gestao-turmas.quadro-aulas', 'criar', pessoaId)` |
| Excluir quadro | `validarPermWrite('gestao-turmas.quadro-aulas', 'excluir', pessoaId)` |

Nenhuma action nova usa API Route; todas permanecem Server Actions.

## Follow-up pós-QA — atividades complementares

**Migration obrigatória**: `supabase-migrations/patch_quadro_aulas_atividades_complementares.sql` (aplicar no SQL Editor).

**Alterações**
- `createQuadroAula`, `sincronizarHorarios`, `getExtrasDoQuadro` e `saveExtrasDoQuadro` persistem/leem `atividade_complementar_codigo`.
- `HorarioRow` e `AulaExtra` expõem `atividade_complementar_codigo: string | null`.
- `getQuadroAula` usa `*`, então a atividade volta na reabertura mesmo sem a migration; inserts/updates exigem a coluna.
- Constraints: formato `^[0-9]{5}$` e exclusividade com `disciplina_id`.
- Professores por atividade são filtrados no cliente por `turmas_profissionais.atividades_ids`; a action de professores permanece a mesma.

## Fora de escopo

- Alterar joins/colunas do Censo.
- Persistir `calendario_inconsistente`.
- Estender Frequência/Diário de Classe para atividades complementares.
- Alterar o fluxo de turmas curriculares/mistas (permanece por disciplinas).
