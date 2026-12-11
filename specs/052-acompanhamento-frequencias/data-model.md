# Data Model: Acompanhamento de Frequências

**Feature**: `specs/052-acompanhamento-frequencias`
**Date**: 2026-12-10

## 1. Visão geral

A feature é **somente leitura**. Nenhuma tabela, coluna, função ou índice novo é criado. O único artefato de banco é o seed do recurso de permissão. Todos os dados vêm de entidades existentes do módulo acadêmico.

```text
schools
  └── academico_anos_letivos
        ├── turmas ──────────────────────────────┐
        │     ├── turmas_disciplinas              │
        │     │     └── academico_matriz_disciplinas
        │     │           └── academico_disciplinas
        │     ├── quadro_aulas
        │     │     ├── quadro_aulas_horarios
        │     │     └── quadro_aulas_datas_extras
        │     │           └── quadro_aulas_extras_horarios
        │     └── academico_matriculas (aluno_id → people)
        │           ├── academico_frequencias_dia
        │           └── academico_frequencias_aula
        └── academico_matrizes_curriculares
              └── academico_metodos_avaliacao (criterio_frequencia)
```

## 2. Entidades existentes reutilizadas

### 2.1 `academico_anos_letivos`

| Campo | Uso |
|-------|-----|
| `id` | filtro obrigatório |
| `school_id` | escopo de escola |
| `descricao` | rótulo do filtro |
| `data_inicio`, `data_termino` | janela do ano letivo e lista de meses |
| `status` | `'ativo'` pré-selecionado no filtro |

### 2.2 `turmas`

| Campo | Uso |
|-------|-----|
| `id`, `nome` | filtro e contexto |
| `school_id`, `ano_letivo_id` | escopo e filtro |
| `etapa_ensino_id` | resolução do método/critério |
| `turnos` | contexto opcional na lista de turmas |
| `ativo` | apenas turmas ativas no filtro |

### 2.3 `turmas_disciplinas` → `academico_matriz_disciplinas` → `academico_disciplinas`

| Campo | Uso |
|-------|-----|
| `turmas_disciplinas.turma_id` | disciplinas da turma |
| `turmas_disciplinas.matriz_disciplina_id` | item de matriz |
| `academico_matriz_disciplinas.disciplina_id` | mapeamento item → disciplina |
| `academico_matriz_disciplinas.campo_experiencia_catalogo_id` | nome alternativo (Educação Infantil) |
| `academico_disciplinas.nome` | rótulo da linha Por disciplina |

**Regra**: a linha do bloco Por disciplina é a **disciplina** (dedupe por `disciplina_id`), não o item de matriz. Itens sem disciplina resolvível são agrupados em "Sem disciplina".

### 2.4 `academico_matriculas`

| Campo | Uso |
|-------|-----|
| `id`, `aluno_id`, `turma_id` | vínculo do aluno |
| `school_id`, `ano_letivo_id` | escopo |
| `data_matricula`, `data_saida` | janela ativa do aluno |
| `situacao` | dedupe (prefere `Ativo`) e consulta histórica |
| `ativo` | desempate/consistência |
| `numero_chamada` | ordenação secundária (opcional) |

**Regras**:
- Inclui todas as situações (Ativo, Transferido, Desistente, Óbito, Reclassificado, Aprovado, Reprovado, Remanejado etc.).
- Dedupe por `(turma_id, aluno_id)`: prefere `situacao = 'Ativo'`; em empate, maior `data_matricula`.
- `data_saida` nula = sem limite final.
- A janela efetiva é `[max(data_inicio_ano, data_matricula), min(data_termino_ano, data_saida ?? ∞)]`.

### 2.5 `academico_frequencias_dia` (critério `por_dia`)

| Campo | Uso |
|-------|-----|
| `turma_id`, `aluno_id` | agrupamento |
| `dia_letivo` | data do lançamento; recorte mensal e janela |
| `status` | `P`, `F` ou `FJ` |
| `justificativa_abonada` | `true` = FJ abonada; `false`/`null` = FJ não abonada/pendente/legada |
| `school_id` | escopo |

### 2.6 `academico_frequencias_aula` (critério `por_aula`)

| Campo | Uso |
|-------|-----|
| `turma_id`, `aluno_id` | agrupamento |
| `horario_id` | precisa pertencer aos horários ativos (grade + extras) |
| `disciplina_id` | item de matriz; mapeado para a disciplina curricular |
| `data_aula` | data do lançamento; recorte mensal e janela |
| `status`, `justificativa_abonada` | mesma classificação de `por_dia` |
| `school_id` | escopo |

### 2.7 `quadro_aulas`, `quadro_aulas_horarios`, `quadro_aulas_datas_extras`, `quadro_aulas_extras_horarios`

| Campo | Uso |
|-------|-----|
| `quadro_aulas.turma_id`, `ativo = true` | quadro vigente |
| `quadro_aulas_horarios.id`, `ativo = true` | horários da grade |
| `quadro_aulas_datas_extras.quadro_aula_id`, `data_aula` | datas com aulas extras |
| `quadro_aulas_extras_horarios.id`, `ativo = true` | horários de extras |

**Regra**: `horariosAtivos` = grade ativa ∪ extras ativas. Registros com `horario_id` fora desse conjunto são ignorados (paridade com Boletim/Rendimento/Dashboard).

### 2.8 `academico_matrizes_curriculares` → `academico_metodos_avaliacao`

| Campo | Uso |
|-------|-----|
| `academico_matrizes_curriculares.etapa_ensino_id`, `metodo_avaliacao_id` | resolução do método da turma |
| `academico_metodos_avaliacao.criterio_frequencia` | `'por_dia'` ou `'por_aula'` |

**Regra**: usar `getMetodoAvaliacaoDaTurma(turmaId)` (mesma função do Diário). Sem método/matriz → `por_dia`.

### 2.9 `people`

| Campo | Uso |
|-------|-----|
| `id`, `nome_completo` | nome do aluno |
| `cpf` | busca no filtro Aluno |

### 2.10 `recursos` (migration de seed)

```sql
INSERT INTO recursos (codigo, nome, modulo) VALUES
  ('gestao-academica.acompanhamento-frequencias', 'Acompanhamento de Frequências', 'Gestão Acadêmica')
ON CONFLICT (codigo) DO NOTHING;
```

Nenhuma permissão é concedida automaticamente; o gestor libera o recurso em Perfis e Permissões.

## 3. Modelo derivado (não persistido)

### 3.1 `MesOpcao`

```ts
type MesOpcao = {
  chave: string        // 'YYYY-MM'
  mes: number          // 1..12
  ano: number          // ano civil
  label: string        // 'Março' ou 'Março/2026'
}
```

Gerado a partir de `data_inicio`/`data_termino` do ano letivo, em ordem cronológica.

### 3.2 `Janela`

```ts
type Janela = { inicio: string | null; fim: string | null } // 'YYYY-MM-DD'
```

`inicio` nulo = sem limite inicial; `fim` nulo = sem limite final. A janela efetiva é a interseção da janela do ano letivo com a janela da matrícula e, quando aplicável, com o mês selecionado.

### 3.3 `TotaisFrequencia`

```ts
type TotaisFrequencia = {
  lancamentos: number
  presencas: number
  faltas: number
  faltasJustificadas: number
  percentual: number | null   // null = Sem registros
}
```

**Invariantes**:
- `lancamentos = presencas + faltas` (cada registro conta uma única vez).
- `presencas` inclui `P` e `FJ` abonada.
- `faltas` inclui `F` e `FJ` não abonada/pendente/legada.
- `faltasJustificadas` inclui toda `FJ` (abonada ou não).
- `percentual = null` se `lancamentos = 0`; caso contrário, `Math.round(presencas / lancamentos * 100)`.
- `faltasJustificadas` é informativo e não altera a soma de `lancamentos`.

### 3.4 `AcompanhamentoAluno`

```ts
type AcompanhamentoAluno = {
  criterio: 'por_dia' | 'por_aula'
  frequenciaMinima: number                 // do método da turma (fallback 75)
  meses: MesOpcao[]
  resumo: TotaisFrequencia                  // ano letivo
  porDisciplina: LinhaDisciplina[]          // mês selecionado ou ano
  totalDisciplinas: TotaisFrequencia | null // mesma janela de porDisciplina
  porMes: LinhaMes[]                        // ano letivo
  turmaSemRegistrosNoAno: boolean           // turma sem registros válidos no ano
}
```

`LinhaDisciplina`:

```ts
type LinhaDisciplina = {
  disciplinaId: string | null   // null = 'Sem disciplina'
  nome: string
  totais: TotaisFrequencia
}
```

`LinhaMes`:

```ts
type LinhaMes = {
  chave: string                 // 'YYYY-MM'
  label: string
  totais: TotaisFrequencia
}
```

### 3.5 `AcompanhamentoTurma`

```ts
type AcompanhamentoTurma = {
  criterio: 'por_dia' | 'por_aula'
  frequenciaMinima: number
  linhas: LinhaTurma[]
  semRegistrosNoAno: boolean
}

type LinhaTurma = {
  alunoId: string
  nome: string
  percentual: number | null
  faltas: number | null
  faltasJustificadas: number | null
  lancamentos: number
}
```

Na visão da turma, `percentual`, `faltas` e `faltasJustificadas` são `null` quando o aluno não tem lançamentos no recorte (exibidos como "Sem registros"). `semRegistrosNoAno` considera o ano inteiro, independentemente do mês selecionado.

## 4. Regras de cálculo

1. Selecionar a fonte pela `criterio` da turma: `academico_frequencias_dia` (`por_dia`) ou `academico_frequencias_aula` (`por_aula`).
2. Filtrar por `turma_id` e pelos alunos da turma.
3. Aplicar a janela efetiva do aluno (ano letivo ∩ matrícula) e, no bloco Por disciplina/tabela da turma, o recorte do mês quando selecionado.
4. Em `por_aula`, ignorar registros cujo `horario_id` não esteja em `horariosAtivos`.
5. Ignorar registros com `status` nulo/vazio.
6. Classificar cada registro com `classificarRegistroFrequencia(status, justificativa_abonada)`.
7. Acumular por aluno, por disciplina e por mês, sempre com o mesmo acumulador.
8. Não usar o total previsto do quadro de aulas: só registros lançados entram.

**Exemplo de referência** (spec): 20 aulas, 15 `P`, 2 `FJ` abonadas, 2 `FJ` não abonadas, 1 `F` → presenças 17, faltas 3, justificadas 4, lançamentos 20, percentual 85%.

## 5. Validações e escopo

| Regra | Implementação |
|-------|---------------|
| Permissão de visualização | `validarPermissaoServer(pessoaId, 'gestao-academica.acompanhamento-frequencias', 'visualizar')` em todas as actions |
| Escola do operador | `validarEscolaDaPessoa(pessoaId, schoolId)`; superadmin livre |
| Turma pertence à escola/ano | `carregarTurmaEscopo(turmaId, schoolId, anoLetivoId)` |
| Aluno pertence à turma | matrícula válida em `academico_matriculas` |
| `pessoaId` obrigatório | actions lançam `Acesso negado` se ausente |
| Sem escrita | nenhuma action de insert/update/delete |
| Sem auditoria | nenhuma chamada a `registrarAuditoria*` |

## 6. Consultas e índices

- `academico_frequencias_dia`: `turma_id` (índice `idx_freq_dia_turma`), `aluno_id` (`idx_freq_dia_aluno`), `dia_letivo` (`idx_freq_dia_data`).
- `academico_frequencias_aula`: `turma_id` (`idx_freq_aula_turma`), `aluno_id` (`idx_freq_aula_aluno`), `data_aula` (`idx_freq_aula_data`), `horario_id` (`idx_freq_aula_horario`).
- `academico_matriculas`: `turma_id` (`idx_matriculas_turma`), `aluno_id` (`idx_matriculas_aluno`).
- `quadro_aulas`: `turma_id`/`ativo` (consultas existentes).
- Leituras paginadas em blocos de 1.000 com `.range()` e `order('id')` para não truncar (ver research R-03).
- Nenhum índice novo é necessário.

## 7. Migração

**Arquivo**: `supabase-migrations/patch_recurso_acompanhamento_frequencias.sql`

- Apenas `INSERT ... ON CONFLICT DO NOTHING` em `recursos`.
- Nenhuma alteração de schema, dados acadêmicos ou permissões existentes.
- Aplicação manual via SQL Editor (padrão do projeto).

## 8. Estados e transições

Não há transições de estado nesta feature: a tela apenas lê. Os estados possíveis são de interface:

- `sem_escola` (superadmin sem unidade);
- `sem_turma` (ano/turma não preenchidos);
- `turma_sem_alunos`;
- `turma_sem_registros`;
- `aluno_sem_registros`;
- `filtro_sem_resultado` (busca de aluno);
- `carregando`;
- `erro`.

## 9. Auditoria

Nenhum registro é criado, alterado ou excluído. Consultas não geram auditoria. As alterações de frequência e de faltas justificadas permanecem auditadas nas telas de origem (Diário e Faltas Justificadas).

## 10. Dados de referência para QA

- O exemplo da spec (20 aulas → 17 presenças / 3 faltas / 4 justificadas / 85%) deve ser reproduzido no quickstart.
- Casos obrigatórios: aluno com `data_saida` no meio do ano; registro em horário inativo; mês sem lançamentos; disciplina sem lançamentos; turma `por_dia`; superadmin de outra unidade.
