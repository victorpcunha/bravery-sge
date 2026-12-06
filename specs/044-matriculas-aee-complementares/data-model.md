# Data Model — Matrículas em AEE e Atividades Complementares

**Feature**: 044-matriculas-aee-complementares | **Date**: 2026-10-24

Não há entidade nova. A feature altera a cardinalidade e a obrigatoriedade de campos existentes e reutiliza o modelo de Faturamento da spec 043.

## 1. Entidades existentes

### `academico_matriculas` (alterada)

| Campo | Tipo | Regra |
|---|---|---|
| `id` | UUID PK | — |
| `school_id` | UUID FK `schools` | obrigatório; multi-tenant |
| `aluno_id` | UUID FK `people` | obrigatório |
| `ano_letivo_id` | UUID FK `academico_anos_letivos` | obrigatório |
| `turma_id` | UUID FK `turmas` | obrigatório; `ON DELETE RESTRICT` |
| `etapa_ensino_id` | UUID FK `academico_etapas_ensino` | **nullable**; obrigatório só para tipo curricular (6/9) |
| `subetapa_id` | UUID FK `academico_subetapas` | nullable; `NULL` quando etapa não se aplica |
| `data_matricula` | DATE | obrigatório |
| `data_saida` | DATE | nullable; controla janela ativa |
| `situacao` | VARCHAR(30) | `Ativo`, `Transferido`, `Desistente`, `Óbito`, `Reclassificado`, `Aprovado`, `Aprovado por conselho de classe`, `Reprovado`, `Reprovado por frequência`, `Remanejado` |
| `ativo` | BOOLEAN | default `true` |
| `codigo_matricula` | INTEGER | sequencial por escola; `UNIQUE (school_id, codigo_matricula)` |
| `created_at` / `updated_at` | TIMESTAMPTZ | — |

**Invariantes**:

- `etapa_ensino_id IS NULL` somente quando a turma é AEE (5) ou Atividade Complementar (4).
- `etapa_ensino_id IS NOT NULL` quando a turma é Curricular (6), Curricular com Atividade Complementar (9) ou tipo desconhecido.
- `subetapa_id` só existe com `etapa_ensino_id` preenchido.
- No máximo uma matrícula curricular ativa por aluno/ano.
- Não pode haver duas matrículas ativas na mesma turma.
- Vínculos ativos não podem conflitar por turno nos dias em comum.

### `turmas` (já alterada pela spec 029; sem nova migration)

| Campo | Uso nesta feature |
|---|---|
| `tipos_turma` | array de rótulos; classificação via mapa canônico |
| `turnos` | JSONB de objetos `{ turno, ... }` ou strings; normalizado para `string[]` |
| `dias_funcionamento` | array de dias; usado no conflito |
| `etapa_ensino_id` / `etapa_codigo` | etapa curricular; `etapa_codigo` vai ao Censo |
| `ano_letivo_id`, `school_id`, `ativo` | escopo e elegibilidade |

### `academico_anos_letivos`

| Campo | Uso |
|---|---|
| `data_inicio`, `data_termino` | validar competências do plano |
| `status` | ano ativo; **não** existe coluna `ativo` |

### `faturamento_planos` (reutilizada)

| Campo | Regra |
|---|---|
| `id` | UUID PK |
| `school_id` | FK escola |
| `matricula_id` | FK matrícula, `UNIQUE`, `ON DELETE CASCADE` — 1 plano por matrícula |
| `ano_letivo_id` | FK ano; derivado da matrícula |
| `responsavel_id` | FK `people`; obrigatório no card de AEE/complementar |
| `valor_mensalidade` | `NUMERIC(10,2)`, **> 0** |
| `dia_vencimento` | 1–31 |
| `mes_inicial`, `mes_final` | 1–12; `mes_final >= mes_inicial` |
| `qtd_mensalidades` | `mes_final - mes_inicial + 1`; > 0 |
| `config_origem_id` | `NULL` = exceção/plano individual; planos de AEE/complementar sempre `NULL` |
| `situacao` | `ativo` ou `encerrado` |

### `faturamento_mensalidades` (reutilizada)

| Campo | Regra |
|---|---|
| `id` | UUID PK |
| `plano_id` | FK plano, `ON DELETE CASCADE` |
| `competencia` | DATE (primeiro dia do mês); `UNIQUE (plano_id, competencia)` |
| `numero_parcela` | > 0; imutável quando `pago` |
| `valor` | `NUMERIC(10,2)`, >= 0 (legado); planos novos usam o valor do plano |
| `vencimento` | DATE |
| `situacao` | `pendente`, `pago`, `cancelado`, `isento` |
| `pago_em`, `forma_baixa`, `baixa_por` | preenchidos na baixa |
| `asaas_*` | reservados; não usados no MVP |

**Situação derivada**: `vencida` não é persistida; é `pendente` com `vencimento < hoje` (`derivarSituacaoMensalidade`).

### `responsavel_alunos`

| Campo | Uso |
|---|---|
| `responsavel_id`, `aluno_id`, `principal` | seletor de responsável do plano; default = principal |

## 2. Classificação derivada

`CategoriaTurma`:

| Categoria | Códigos | Etapa | Plano no card | Geração em massa |
|---|---|---|---|---|
| `curricular` | 6, 9 | obrigatória | não | sim, pela config da escola |
| `aee` | 5 | não | sim | não |
| `complementar` | 4 | não | sim | não |
| `outra` | desconhecido | obrigatória (conservador) | não (conservador) |

Regra de normalização:

1. Mapear **todos** os rótulos de `tipos_turma` pelo `TIPO_TURMA_ROTULO_PARA_CODIGO`; não usar apenas o primeiro item.
2. Se houver `9` ou `6` → `curricular` (inclui “Curricular com Atividade Complementar” e combinações com AEE).
3. Senão, se houver `5` → `aee`.
4. Senão, se houver `4` → `complementar`.
5. Senão → `outra` + fallback por substring (`curricular` → `curricular`; senão `aee`; senão `complementar`).

`exigeEtapa = categoria !== 'aee' && categoria !== 'complementar'`.
`permitePlanoIndividual = categoria === 'aee' || categoria === 'complementar'`.

## 3. Regras de conflito

### Normalização

- `turnos`: array de strings, `trim().toLowerCase()`; objetos usam `.turno`.
- `dias`: array de strings, `trim().toLowerCase()`.
- `Integral`: turno especial que conflita com qualquer outro nos dias em comum.

### Matriz

| Situação | Resultado |
|---|---|
| Mesma turma | bloqueia (`MATRICULA_DUPLICADA`) |
| Segunda curricular ativa | bloqueia (`CURRICULAR_DUPLICADA`) |
| Turnos iguais + dias em comum | bloqueia (`CONFLITO_TURNO_DIA`) |
| `Integral` + qualquer turno + dia em comum | bloqueia |
| Turnos diferentes + dias em comum | permite |
| Turnos iguais + dias sem interseção | permite |
| Lista de dias vazia | permite (sem interseção) |
| Turma nova ou existente sem turno | bloqueia com orientação para corrigir a turma (`TURMA_SEM_TURNO`) |

### Mensagem

> “Conflito com a turma **{nome}** ({turno} · {dias}). O aluno já tem vínculo nesse turno nos mesmos dias. Escolha outra turma ou ajuste o turno/dias da turma.”

## 4. Referência de matrícula para documentos/Portal

`buscarMatriculaReferencia` / `buscarMatriculasReferencia`:

**Filtros**: `aluno_id`, `school_id`, `ano_letivo_id`; para documentos/Boletim, `ativo = true AND situacao = 'Ativo'`. Histórico pode incluir inativas/fechadas.

**Ordenação**:

1. `categoria === 'curricular'` (6/9) antes de AEE/complementar/outra.
2. Ativa antes de inativa.
3. `data_matricula` DESC.
4. `created_at` DESC.

**Retorno**:

```ts
type MatriculaReferencia = {
  id: string
  school_id: string
  aluno_id: string
  ano_letivo_id: string
  turma_id: string
  turma_nome: string
  tipo_codigo: string
  categoria: 'curricular' | 'aee' | 'complementar' | 'outra'
  etapa_nome: string | null   // null => "Não Aplicável"
  turnos: string[]
  data_matricula: string | null
  data_saida: string | null
  ativo: boolean
  situacao: string
}
```

A referência nunca é escolhida pelo usuário. Aluno só com AEE/complementar é válido; `etapa_nome` sai `null` e a apresentação usa “Não Aplicável”.

## 5. Ciclo de vida

### Matrícula

```text
Criar:
  valida escola/ano/turma
  → categoria = classificar(turma)
  → se curricular: exige etapa
  → se AEE/complementar: etapa = null, subetapa = null
  → valida duplicidade/conflito
  → grava
  → audita

Editar:
  se troca de turma: revalida conflito (ignora o próprio id)
  → recalcula categoria
  → se deixou de exigir etapa: etapa/subetapa = null
  → se passou a exigir: etapa obrigatória
  → grava + audita

Excluir:
  se plano tem parcela paga → bloqueia
  → senão exclui (cascade remove plano/mensalidades) + audita
```

### Plano de cobrança

```text
Criar (card):
  exige tipo 4/5 + permissão criar
  → responsável obrigatório
  → valor > 0, dia 1–31, meses 1–12, final >= inicial
  → competências dentro do ano letivo
  → plano(config_origem_id = null) + mensalidades pendentes
  → audita criar

Editar:
  preserva pago/isento/cancelado
  → plano: atualiza valor_mensalidade, dia_vencimento, responsavel_id, mes_inicial, mes_final, qtd_mensalidades
  → config_origem_id = null quando o financeiro mudou
  → pendente dentro do intervalo (inclui vencida derivada): atualiza valor/vencimento
  → pendente fora (inclui vencida derivada): cancelado
  → competência faltante: insere pendente
  → não reativa cancelado
  → nova numeração = max(numero_parcela) + 1
  → audita editar (antes/depois)

Remover:
  se parcela paga → bloqueia
  → senão exclui plano (cascade mensalidades) + audita excluir

Saída da matrícula:
  se houver movimentação de saída e cancelarFuturas:
  → cancela pendentes com vencimento > data_saida
  → plano = encerrado
```

### Transição de tipo na edição

- AEE/complementar → curricular: o plano existente é preservado como exceção; o card não aparece e o plano é gerenciado pelo Faturamento/`PlanoDialog`. Não apagar automaticamente.
- Curricular → AEE/complementar: o card passa a aparecer; se não houver plano, pode criar; se houver plano de config da escola, ele é preservado (`config_origem_id` existente) até edição financeira.
- Qualquer remoção explícita exige confirmação e guarda de parcela paga.

## 6. Índices e constraints

### Novos/ajustados

```sql
ALTER TABLE academico_matriculas
  ALTER COLUMN etapa_ensino_id DROP NOT NULL;

CREATE INDEX IF NOT EXISTS idx_matriculas_aluno_ano_ativa
  ON academico_matriculas (aluno_id, ano_letivo_id, situacao)
  WHERE ativo = true;

ALTER TABLE faturamento_planos
  DROP CONSTRAINT IF EXISTS faturamento_planos_valor_mensalidade_check;
ALTER TABLE faturamento_planos
  ADD CONSTRAINT faturamento_planos_valor_positivo
  CHECK (valor_mensalidade > 0) NOT VALID;
```

O `DROP CONSTRAINT` acima deve ser feito por bloco `DO` que localize qualquer check em `valor_mensalidade` pelo `pg_get_constraintdef`, caso o nome gerado varie. `NOT VALID` preserva planos legados com zero; novas gravações passam a ser rejeitadas.

### Existentes relevantes

- `academico_matriculas.codigo_matricula UNIQUE (school_id, codigo_matricula)`.
- `faturamento_planos.matricula_id UNIQUE`.
- `faturamento_mensalidades UNIQUE (plano_id, competencia)`.
- `faturamento_mensalidades CHECK (situacao <> 'pago' OR pago_em IS NOT NULL)`.
- `faturamento_planos CHECK (mes_final >= mes_inicial)`.

## 7. Censo

- `buildRegistro60`: 1 registro por matrícula ativa; etapa vem de `turma.etapa_codigo`. AEE/complementar têm `etapa_codigo` nulo → etapa vazia no registro.
- `validarVinculosAluno`:
  - escolarização = vínculos cuja categoria é curricular (não mais “etapa não vazia”);
  - AEE/complementar = códigos 4/5;
  - limites existentes: 4 escolarizações, 2 não técnicas, 4 AEE/complementar.
- Nenhuma tabela/registro novo no Censo.

## 8. Auditoria

| Operação | Módulo | Entidade | Ação |
|---|---|---|---|
| Criar/editar/excluir matrícula | `Alunos Matriculados` | `academico_matriculas` | `criar`/`editar`/`excluir` |
| Criar plano | `Faturamento` | `faturamento_planos` | `criar` |
| Editar plano | `Faturamento` | `faturamento_planos` | `editar` (com mensalidades antes/depois) |
| Remover plano | `Faturamento` | `faturamento_planos` | `excluir` |
| Saída com cancelamento | `Faturamento` | `faturamento_mensalidades` | agregada `cancelamento_saida` |

`etapa_ensino_id: null` aparece no diff da matrícula; não é erro.
