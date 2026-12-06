# Data Model: Quadro de Aulas — Refinamento

**Feature**: `specs/046-quadro-aulas-refinamento/spec.md`

**Data**: 2026-12-05

**Resumo**: a feature original não altera schema. O follow-up pós-QA adiciona `atividade_complementar_codigo` em `quadro_aulas_horarios` e `quadro_aulas_extras_horarios`. O documento descreve as tabelas usadas, as estruturas derivadas em memória e os fluxos de validação/persistência.

## 1. Banco de dados

### `quadro_aulas` (existente)

| Campo | Tipo | Uso nesta feature |
|---|---|---|
| `id` | UUID | Identidade do quadro; `editId` |
| `school_id` | UUID | Escopo multi-tenant; validação de leitura/escrita |
| `turma_id` | UUID | Fonte de ano letivo, etapas, dias de funcionamento e professores |
| `ano_letivo_id` | UUID | Fallback de faixa quando não há calendário de etapa |
| `data_inicial` | DATE | Validação contra a faixa do calendário |
| `data_final` | DATE | Validação contra a faixa do calendário |
| `tempo_aula_minutos` | INTEGER | Geração da grade |
| `intervalos` | JSONB | `Intervalo[]`; geração da grade e extras |
| `status` | VARCHAR | Legado; status exibido é calculado (`resolverStatusQuadro`) |
| `ativo` | BOOLEAN | Soft delete lógico existente |

### `quadro_aulas_horarios` (existente)

| Campo | Tipo | Uso nesta feature |
|---|---|---|
| `id` | UUID | **Chave de preservação** no save e checagem de frequência |
| `quadro_aula_id` | UUID | Vínculo com o quadro |
| `dia_semana` | INTEGER (0–6) | Coluna da grade; 6 = Sábado |
| `horario_inicial` | TIME | Chave estável + conteúdo |
| `horario_final` | TIME | Chave estável + conteúdo |
| `disciplina_id` | UUID → `academico_matriz_disciplinas` | Popover (turmas curriculares/mistas) |
| `atividade_complementar_codigo` | VARCHAR(5), nullable | Follow-up: atividade INEP em turma complementar pura; exclusivo com `disciplina_id` |
| `professor_id` | UUID → `people` | Popover; automático quando único |
| `ativo` | BOOLEAN | Soft delete; leitura filtra `ativo=true` |

### `quadro_aulas_datas_extras` (existente)

| Campo | Tipo | Uso nesta feature |
|---|---|---|
| `id` | UUID | Bloco de data extra |
| `quadro_aula_id` | UUID | Vínculo com o quadro |
| `data_aula` | DATE | Precisa ser sábado letivo aplicável e estar na vigência |
| `intervalos` | JSONB | Intervalos próprios da data extra |

### `quadro_aulas_extras_horarios` (existente)

| Campo | Tipo | Uso nesta feature |
|---|---|---|
| `id` | UUID | Aula extra |
| `data_extra_id` | UUID | Vínculo com a data extra |
| `horario_inicial` / `horario_final` | TIME | Horário da aula extra |
| `disciplina_id` | UUID | Disciplina da aula extra (turmas curriculares/mistas) |
| `atividade_complementar_codigo` | VARCHAR(5), nullable | Follow-up: atividade INEP; exclusivo com `disciplina_id` |
| `professor_id` | UUID | Professor da aula extra |
| `ativo` | BOOLEAN | Soft delete |

### Tabelas de apoio

- `turmas`: `school_id`, `ano_letivo_id`, `etapa_ensino_id`, `dias_funcionamento` (TEXT[]), `turnos` (JSONB), `multietapa`.
- `turmas_multietapa`: `turma_id`, `etapa_ensino_id` — união das etapas.
- `turmas_profissionais`: `person_id`, `disciplinas_ids`, `atividades_ids`, `ativo`, `data_encerramento` — professores ativos por disciplina ou atividade.
- `turmas`: `tipos_turma` (JSONB) e `atividade_complementar_1..6` — detectam turma puramente complementar e alimentam o catálogo de itens.
- `academico_calendarios`: `ano_letivo_id`, `data_inicio`, `data_termino`, `etapas` (TEXT[]).
- `academico_calendario_eventos`: `tipo`, `data_inicio`, `data_termino`, `etapas`, `recorrencia_tipo`.
- `academico_anos_letivos`: `data_inicio`, `data_termino`, `status` (`status`, não `ativo`).
- `academico_frequencias_aula`: `turma_id`, `data_aula`, `horario_id` (FK removida pela spec 030; `NOT NULL` + `UNIQUE` mantidos).
- `academico_frequencias_dia`: `turma_id`, `dia_letivo`.

## 2. Estruturas derivadas (sem persistência)

### `ContextoCalendarioTurma`

```ts
type OrigemFaixa = 'calendario' | 'ano_letivo' | 'sem_limite'

type ContextoCalendarioTurma = {
  turmaId: string
  schoolId: string | null
  anoLetivoId: string | null
  etapaIds: string[]
  faixa: { inicio: string; fim: string } | null
  origem: OrigemFaixa
  temSabadoTurma: boolean
  sabadosLetivos: string[] // YYYY-MM-DD, ordenados, já dentro da faixa
}
```

Regras:
- `faixa` usa o calendário aplicável quando existir; senão o ano letivo; senão `null`.
- Multietapa: menor `inicio` e maior `fim` entre os calendários aplicáveis.
- `sabadosLetivos` considera eventos `tipo='dia_letivo'`; eventos com `etapas` vazio aplicam-se a todas.
- `temSabadoTurma` deriva de `dias_funcionamento` (`Sábado` no mapa de `quadro-aulas.ts:523`).

### `CelulaAula`

```ts
type CelulaAula = {
  key: string                 // `${dia_semana}_${horario_inicial}`
  dia_semana: number
  horario_inicial: string     // HH:MM
  horario_final: string       // HH:MM
  disciplina_id: string | null
  professor_id: string | null
  horario_id: string | null   // id de quadro_aulas_horarios; null em célula nova
}
```

`horario_id` é novo na grade client: permite pré-checar frequência na lixeira e transportar a identidade no save. Células sem aula permanecem no estado, com `disciplina_id=null`.

### `HorarioRow` (payload)

```ts
type HorarioRow = {
  id?: string
  dia_semana: number
  horario_inicial: string
  horario_final: string
  disciplina_id: string | null
  professor_id: string | null
}
```

### `QuadroListagem`

```ts
type QuadroListagem = QuadroAula & {
  calendario_inconsistente: boolean
}
```

`calendario_inconsistente` é calculado em lote na action, não persistido.

## 3. Resolução do calendário

```text
1. Buscar turma:
   id, school_id, ano_letivo_id, etapa_ensino_id, dias_funcionamento
2. Se schoolId informado e turma.school_id !== schoolId → erro de escopo
3. etapaIds = { etapa_ensino_id } ∪ turmas_multietapa(turma_id)
4. calendarios = academico_calendarios where ano_letivo_id = turma.ano_letivo_id
5. aplicaveis = calendarios where etapas vazio OR intersecta etapaIds
6. se aplicaveis:
     faixa.inicio = min(data_inicio)
     faixa.fim = max(data_termino)
     origem = 'calendario'
   senão se ano letivo:
     faixa = ano_letivo.data_inicio/data_termino
     origem = 'ano_letivo'
   senão:
     faixa = null
     origem = 'sem_limite'
7. eventos = eventos de dia_letivo whose data range intersects faixa
              and etapas vazio OR intersecta etapaIds
8. temSabadoTurma = dias_funcionamento includes 'Sábado'
9. sabadosLetivos = datas de eventos que caem em sábado,
                    dentro de faixa, ordenadas e deduplicadas
```

### Sábado letivo × vigência

- O contexto retorna **todos** os sábados letivos dentro da faixa.
- O card filtra no client por `dataInicial <= sabado <= dataFinal`.
- Sábado letivo fora da vigência não aparece (FR-024).
- O card só é renderizado quando `temSabadoTurma && sabadosNoPeriodo.length > 0`.

## 4. Validação de datas

| Cenário | Resultado |
|---|---|
| Faixa de calendário existe | `dataInicial >= faixa.inicio` e `dataFinal <= faixa.fim` |
| Sem calendário de etapa, com ano letivo | Usa datas do ano letivo; `origem='ano_letivo'` |
| Sem calendário e sem ano letivo | `origem='sem_limite'`; valida apenas ordem das datas |
| `dataFinal < dataInicial` | Bloqueia (regra existente) |
| Quadro legado fora da faixa/ausente | Carrega, sinaliza, bloqueia save até corrigir |
| Chamada direta à action | Revalida no server; não confia no cliente |

Comparação sempre por string `YYYY-MM-DD`; nunca `new Date()`.

## 5. Persistência de horários

### Chave estável

```text
key = `${dia_semana}|${horario_inicial}|${horario_final}`
```

### Algoritmo de `updateQuadroAula`

```text
1. Validar permissão + carregar quadro/turma
2. Validar datas contra contexto do calendário
3. Carregar horários ativos atuais
4. atualPorChave = Map(key → horário)
5. Para cada horario do payload:
   a. se chave existe:
      - se disciplina/professor iguais → não faz nada (preserva ID)
      - se diferentes:
          se horário tem frequência → erro "Não é possível alterar..."
          senão update no mesmo ID
   b. se chave não existe → insert
6. Para cada atual não presente no payload:
   se tem frequência → erro "Não é possível remover..."
   senão ativo=false
7. Auditoria do estado final
```

### Checagem de frequência

- Regular: `academico_frequencias_aula where horario_id = <id>`.
- Extra: mantém a regra de `removerDataExtra`, por `turma_id` + `data_aula`.
- Erro exibido no save e na pré-checagem do popover:

```text
Não é possível remover esta data porque já existe frequência registrada para este dia.
Exclua primeiro o registro de frequência no Diário de Classe.
```

Para alteração de disciplina/professor, adaptar o texto para “alterar ou remover” mantendo a orientação.

### Invariantes

- IDs de horários inalterados não mudam entre saves.
- Nenhum save cria frequência órfã.
- Aula usada no Diário não pode ser removida/alterada silenciosamente.
- Conflito de professor continua bloqueando o save do quadro.

## 6. Aulas Extras

### Fluxo de exibição

```text
contexto = getContextoCalendarioTurma(turmaId, schoolId)
se !contexto.temSabadoTurma:
  não mostra card, não mostra dica, oculta coluna 6
senão:
  sabadosNoPeriodo = contexto.sabadosLetivos.filter(
    d => d >= dataInicial && d <= dataFinal
  )
  se sabadosNoPeriodo.length === 0:
    não mostra card; mostra dica discreta
  senão:
    mostra card com sabadosNoPeriodo
```

### Grade semanal

- `diasPresentes` continua derivado dos slots gerados.
- Se `!temSabadoTurma`, remover dia 6 de `diasPresentes` mesmo que existam horários legados.
- Se `temSabadoTurma`, a coluna aparece somente se houver slot de sábado na grade gerada/carregada (não é obrigatório criar horários vazios).

### Save de extras

- Payload: `{ data_aula, intervalos, aulas }[]` apenas para datas visíveis no card.
- `saveExtrasDoQuadro` sincroniza por chave estável (`horario_inicial|horario_final|disciplina/atividade`), preserva IDs e bloqueia alteração/remoção quando há frequência.
- Data com ao menos uma aula extra ativa substitui a grade de sábado; data extra vazia não substitui.
- `removerDataExtra` mantém `ConfirmDialog` quando não há frequência e bloqueio quando há.
- Datas extras que deixam de ser sábado não são apagadas automaticamente; ficam fora do card e não entram no próximo payload.

## 7. Listagem

```text
getQuadrosAulas(schoolId, anoLetivoId?)
  → quadros + turma(nome, codigo_inep)
  → batch: anos letivos + calendários aplicáveis por turma
  → calendario_inconsistente = validarFaixa(quadro, contexto)
```

Badge sugerido: `Fora do calendário` com `AlertCircle`/`StatusBadge` warning, ao lado do status calculado. A badge não substitui o status (`Ativo`, `Futuro`, `Encerrado`, `Inativo`).

## 8. Estado do formulário (client)

| Estado | Reset em nova criação | Observação |
|---|---|---|
| `turmaId` | sim | `''` |
| `dataInicial` / `dataFinal` | sim | `''` |
| `tempoAula` | sim | `''`; usuário informa |
| `intervalos` | sim | `[]` |
| `slots` | sim | `[]` |
| `gradeCells` | sim | `{}` |
| `conflitos` | sim | `Set` vazio |
| `extrasState` | sim | `{}` |
| `contextoCalendario` | sim | `null` |
| `extrasCarregando` | sim | `false` |
| `extrasPersistedDone` | sim | `false` |
| `turmaDados` | sim | `null` |
| `disciplinas` / `professores` | sim | `[]` |
| ano letivo ativo | não | contexto somente leitura |

O reset não pode ocorrer em edição (`isEditing`), nem antes de a entrada ter sido ativada (`wasTabActiveRef`), nem ao trocar de módulo. Condição efetiva: `wasTabActiveRef.current && !tabActive && pathname === '/gestao-turmas/quadro-aulas' && !isEditing`. O `DatePicker` limpa `date`/`inputValue` quando `value` é vazio.

## 9. Segurança e permissões

- Escrita: `validarPermWrite('gestao-turmas.quadro-aulas', 'criar'|'editar'|'excluir', pessoaId)`.
- Leitura do contexto: `schoolId` opcional valida `turma.school_id`; sem `schoolId`, manter o comportamento atual para compatibilidade.
- `pessoaId` continua propagado nas mutações e na auditoria.
- Nenhuma alteração em RLS/`getSupabaseAdmin()`.

## 10. Migrações e dependências

- Migrações: **1** (follow-up) — `supabase-migrations/patch_quadro_aulas_atividades_complementares.sql`.
- Novas dependências npm: **nenhuma**.
- Novos arquivos de dados: **nenhum** (catálogo INEP existente em `src/data/censo/atividades-complementares.ts`).
- Estruturas novas são tipos/estado em memória, um helper puro e a coluna de atividade.

## 11. Follow-up — atividades complementares

### Detecção do modo

```ts
const isComplementarPura =
  Array.isArray(turma.tipos_turma) &&
  turma.tipos_turma.length === 1 &&
  turma.tipos_turma[0] === 'Atividade Complementar'
```

- `isComplementarPura` → itens = códigos `atividade_complementar_1..6` resolvidos por `getAtividadeByCodigo`; professores = `atividades_ids.includes(codigo)`.
- Caso contrário → itens = `getDisciplinasDaTurma`; professores = `disciplinas_ids.includes(disciplinaId)`.
- `getItensQuadroDaTurma(turmaId)` retorna `{ tipo: 'atividade' | 'disciplina', itens }`.

### Persistência

- `HorarioRow` e `AulaExtra` ganham `atividade_complementar_codigo: string | null`.
- `createQuadroAula`, `sincronizarHorarios`, `getExtrasDoQuadro` e `saveExtrasDoQuadro` gravam/leem a coluna.
- Check no banco: `(disciplina_id IS NOT NULL) <> (atividade_complementar_codigo IS NOT NULL)` e formato `^[0-9]{5}$`.
- `getQuadroAula` seleciona `*`, portanto a atividade volta na reabertura mesmo antes de a migration ser aplicada; inserts/updates exigem a migration.

### Fora de escopo

- Diário de Classe, Frequência, Fechamento, Boletim e Rendimento continuam operando por `disciplina_id`; atividades não geram frequência nesta entrega.
- Turmas curriculares ou mistas permanecem inalteradas.

## 12. Follow-up — sábado fixo e frequência de extras

### Semântica

- Coluna de sábado na grade = programação fixa para sábados `dia_letivo` aplicáveis à etapa dentro da vigência.
- `datasComExtras` = datas do quadro com ao menos uma aula extra ativa (qualquer disciplina). Nessas datas, a grade de sábado é suprimida; as extras são a programação efetiva.
- Extras em dias de semana permanecem aditivas nesta entrega.

### Consultas e consumidores

- `carregarExtrasDoPeriodo(quadroId, inicio, fim)` → `{ datasComExtras, aulas }`.
- `carregarHorariosAtivosPorQuadro(quadroIds)` → grade ativa + extras ativas; usado por Boletim/Rendimento/estatísticas.
- `resolverDisciplinaDoHorario(turmaId, horarioId)` → disciplina da grade ou da extra, validando a turma.

### Frequência

- `academico_frequencias_aula.horario_id` aceita IDs das duas tabelas (FK removida na migration de extras).
- `saveExtrasDoQuadro` preserva IDs para não orfanar frequências; alterações/remoções com frequência são bloqueadas.
