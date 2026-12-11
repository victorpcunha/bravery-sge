# Data Model: Faltas Justificadas

**Feature**: 051-faltas-justificadas
**Date**: 2026-12-10

## Visão geral

```text
schools 1─┬─< academico_justificativas_falta (catálogo)
           │
           └─< academico_justificativas_periodo (período por aluno/turma)
                     │
                     │ 1:N (materialização)
                     ▼
turmas 1──< academico_frequencias_aula ──> people (aluno)
       1──< academico_frequencias_dia    ──> people (aluno)
```

- **Catálogo**: motivo + abono + situação, por escola.
- **Período**: lançamento da coordenação/secretaria para um aluno em uma turma.
- **Linhas de frequência**: recebem a justificativa, o snapshot do abono e o snapshot do registro anterior.

## Tabela `academico_justificativas_falta` (catálogo)

| Campo | Tipo | Regra |
|-------|------|-------|
| `id` | uuid PK | `gen_random_uuid()` |
| `school_id` | uuid NOT NULL → `schools(id)` ON DELETE CASCADE | isola por escola |
| `descricao` | text NOT NULL | `length(btrim(descricao)) > 0`; pode repetir (sem unique) |
| `abona_falta` | boolean NOT NULL DEFAULT false | define o tratamento no momento do lançamento |
| `ativo` | boolean NOT NULL DEFAULT true | inativar = false; nunca DELETE |
| `created_by` / `updated_by` | uuid → `people(id)` ON DELETE SET NULL | autor |
| `created_at` / `updated_at` | timestamptz NOT NULL DEFAULT now() | trigger `update_updated_at_column()` |

Índices: `(school_id, ativo)`, `(school_id, descricao)`.

Regras:
- Descrição obrigatória.
- Duplicidade de descrição é permitida (spec, edge case).
- Alterar `abona_falta` não toca lançamentos existentes (o valor é copiado por linha).
- Exclusão definitiva não existe.

## Tabela `academico_justificativas_periodo`

| Campo | Tipo | Regra |
|-------|------|-------|
| `id` | uuid PK | gerado na action antes da RPC |
| `school_id` | uuid NOT NULL → `schools(id)` ON DELETE CASCADE | |
| `turma_id` | uuid NOT NULL → `turmas(id)` ON DELETE CASCADE | |
| `aluno_id` | uuid NOT NULL → `people(id)` ON DELETE CASCADE | |
| `ano_letivo_id` | uuid NOT NULL → `academico_anos_letivos(id)` ON DELETE CASCADE | |
| `justificativa_id` | uuid NOT NULL → `academico_justificativas_falta(id)` (NO ACTION) | permite inativa em uso; exclusão do catálogo é bloqueada (não há DELETE na aplicação) |
| `observacao` | text NULL | opcional |
| `data_inicial` | date NOT NULL | |
| `data_final` | date NOT NULL | `CHECK (data_final >= data_inicial)` |
| `abonada` | boolean NOT NULL | snapshot do catálogo no salvamento |
| `origem` | varchar(20) NOT NULL DEFAULT 'coordenacao' | `CHECK IN ('coordenacao','secretaria')` |
| `created_by` / `updated_by` | uuid → `people(id)` ON DELETE SET NULL | |
| `created_at` / `updated_at` | timestamptz NOT NULL DEFAULT now() | trigger |

Índices:
- `(turma_id, aluno_id, data_inicial)` — listagem por aluno;
- `(aluno_id, turma_id, data_inicial, data_final)` — checagem de sobreposição;
- `(school_id, ano_letivo_id)` — escopo.

Regra de sobreposição (FR-044): para o mesmo `aluno_id` + `turma_id`, nenhum intervalo `[data_inicial, data_final]` pode intersectar outro (inclusive parcialmente). Validada **dentro** da RPC, sob advisory lock. Períodos de turmas diferentes do mesmo aluno não conflitam (clarificação).

## Colunas novas em `academico_frequencias_dia` e `academico_frequencias_aula`

| Campo | Tipo | Semântica |
|-------|------|-----------|
| `justificativa_id` | uuid NULL → `academico_justificativas_falta(id)` (NO ACTION) | NULL = pendente ou sem justificativa |
| `justificativa_observacao` | text NULL | observação do lançamento |
| `justificativa_origem` | varchar(20) NULL | `CHECK IN ('professor','coordenacao','secretaria')` |
| `justificativa_abonada` | boolean NULL | snapshot do catálogo; NULL em legado/pendente |
| `justificativa_periodo_id` | uuid NULL → `academico_justificativas_periodo(id)` (NO ACTION) | preenchido quando a linha veio de período; exclusão direta do período é bloqueada até a restauração |
| `snapshot_anterior` | jsonb NULL | ver formato abaixo |

Índices: `justificativa_id`, `justificativa_periodo_id` (as duas tabelas).

### Formato de `snapshot_anterior`

```json
{
  "status": "P" | "F" | "FJ" | null,
  "justificativa_id": "uuid|null",
  "justificativa_observacao": "text|null",
  "justificativa_origem": "professor|coordenacao|secretaria|null",
  "justificativa_abonada": true,
  "justificativa_periodo_id": "uuid|null",
  "snapshot_anterior": { "...": "snapshot interno do próprio professor, quando existia" } | null
}
```

- `{}` → não havia registro (restauração = apagar a linha).
- `{ "status": "P" }` → havia presença (snapshot mínimo do professor).
- `null` → sem snapshot (linha legada, anterior à feature); não é restaurável automaticamente.
- Ao regravar o **mesmo** período, o snapshot existente é preservado (não sobrescreve com o próprio FJ do período).

## Máquina de estados da linha de frequência

```text
(ausente) --marcar FJ--> FJ pendente (snapshot {})
P/F --marcar FJ--> FJ pendente (snapshot {status:P|F})
FJ pendente --informar justificativa--> FJ justificada (abonada true|false)
FJ justificada --trocar justificativa--> FJ justificada (novo snapshot de abono)
FJ justificada --excluir justificativa--> P/F (snapshot) | ausente (snapshot {})
FJ pendente --excluir justificativa--> não se aplica (não há justificativa)
FJ (professor) --mudar para P/F/limpar--> P/F/ausente (justificativa e snapshot limpos)
Qualquer status --período da coordenação--> FJ coordenação (snapshot completo do anterior)
FJ coordenação --excluir/reduzir período--> restaura snapshot (P/F/FJ+justificativa/ausente)
```

Regras:
- Linha com `justificativa_origem IN ('coordenacao','secretaria')` é **somente leitura** para o professor.
- `status_anterior` não existe como coluna; a restauração usa `snapshot_anterior`.

## Funções SQL (RPCs)

### `aplicar_justificativa_periodo`

```sql
aplicar_justificativa_periodo(
  p_id uuid,
  p_school_id uuid,
  p_turma_id uuid,
  p_aluno_id uuid,
  p_ano_letivo_id uuid,
  p_justificativa_id uuid,
  p_observacao text,
  p_data_inicial date,
  p_data_final date,
  p_abonada boolean,
  p_origem varchar,
  p_aulas jsonb,   -- [{"horario_id","disciplina_id","data_aula","numero_aula"}]
  p_dias jsonb,    -- [{"dia_letivo"}]
  p_pessoa_id uuid
) RETURNS jsonb
```

Comportamento (uma transação):
1. `pg_advisory_xact_lock(hashtextextended(aluno||'|'||turma, 0))`.
2. Valida período (`data_final >= data_inicial`), justificativa ativa e da escola (exceto quando é a justificativa já vinculada ao período em edição).
3. Bloqueia sobreposição (exceto o próprio `p_id`) e lança `PERIODO_SOBREPOSTO` com o intervalo existente na mensagem.
4. Insere/atualiza o período (updating `abonada`, `justificativa_id`, `observacao`, `updated_by`).
5. Restaura linhas vinculadas a `p_id` que **não** estão nas novas listas (ver “Restauração”).
6. Para cada aula/dia: insere ou atualiza a linha com `status='FJ'`, justificativa, origem, abono, `justificativa_periodo_id=p_id` e snapshot:
   - se a linha não existia → `{}`;
   - se a linha já era deste período → preserva o snapshot atual;
   - caso contrário → snapshot completo do registro atual.
7. Retorna `{ "aulas": n, "dias": n, "restaurados": n }`.

Erros: `PERIODO_SOBREPOSTO: <inicio> a <fim>`, `JUSTIFICATIVA_INVALIDA`, `ESCOPO_INVALIDO`, `TURMA_FECHADA` (a action valida antes; a RPC reforça).

### `remover_justificativa_periodo`

```sql
remover_justificativa_periodo(p_id uuid, p_pessoa_id uuid) RETURNS jsonb
```

1. Advisory lock pelo aluno/turma do período.
2. Restaura todas as linhas com `justificativa_periodo_id = p_id`.
3. Remove o período.
4. Retorna `{ "aulas": n, "dias": n }` restaurados.

### Rotina de restauração (comum às duas RPCs)

Para cada linha vinculada ao período que sai do intervalo:

| `snapshot_anterior` | Ação |
|---------------------|------|
| `{}` | `DELETE` da linha |
| `status = 'P'` ou `'F'` | `status` = snapshot; limpa justificativa/abono/período; `snapshot_anterior = NULL` |
| `status = 'FJ'` | restaura FJ + justificativa/observação/origem/abono do snapshot; limpa vínculo com o período; `snapshot_anterior = NULL` |
| `NULL` (legado) | limpa justificativa e vínculo; mantém `FJ` (fallback defensivo) |

## Validação de escopo e permissões

- `school_id` da turma, matrícula e justificativa devem coincidir com o `schoolId` da action.
- `ano_letivo_id` da turma deve coincidir com o ano selecionado.
- Recurso `configuracoes.justificativas-falta`: visualizar/criar/editar (inativar = editar).
- Recurso `gestao-academica.faltas-justificadas`: visualizar/criar/editar/excluir.
- Recurso `gestao-pedagogica.diario-classe.frequencia` (editar) para salvar/excluir justificativa do professor.
- Lista de justificativas ativas: qualquer um dos três recursos, ação `visualizar`.

## Auditoria

| Operação | Tipo | Módulo | Registro |
|----------|------|--------|----------|
| Criar/editar/inativar justificativa | individual (diff) | Configurações — Justificativas de Falta | descrição + tipo + situação |
| Salvar/excluir justificativa do professor | agregada | Diário de Classe — Justificativas | turma, aluno, disciplina, data, quantidade |
| Criar/editar/excluir período | agregada | Faltas Justificadas | turma, aluno, período, justificativa, contagens |

## Dados derivados (sem coluna)

| Derivação | Regra |
|-----------|-------|
| Justificativa pendente | `status='FJ' AND justificativa_id IS NULL` |
| Justificativa inativa | catálogo com `ativo=false` referenciado por linha/período → exibir `descricao + " (inativa)"` |
| Tratamento | `classificarRegistroFrequencia(status, justificativa_abonada)` |
| Período sobreposto | interseção de intervalos do mesmo aluno/turma |
| Aulas/dias elegíveis | calendário ∩ funcionamento ∩ matrícula ∩ quadro (aulas) + extras |
