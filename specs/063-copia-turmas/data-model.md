# Data Model: Cópia de Turmas entre Anos Letivos

**Feature**: `specs/063-copia-turmas`
**Date**: 2026-12-30
**Refs**: [spec.md](./spec.md) · [research.md](./research.md) · [contracts/](./contracts/)

## 1. Visão geral

Uma única migration, sem novas tabelas e sem novos recursos de permissão:

- `supabase-migrations/turmas_copia.sql` (**aplicar via SQL Editor**): coluna `turmas.turma_origem_id` (auto-referência) + índice único parcial `(turma_origem_id, ano_letivo_id)`.

Nenhuma tabela do Censo é alterada. A turma de origem nunca é modificada; a cópia só cria novos registros em `turmas` e nos vínculos filhos recriados (`turmas_disciplinas`, `turmas_profissionais` e `turmas_multietapa` quando houver etapas extras/fonte em `turmas_multietapa`; ver §3.3). Não são criados registros em matrículas, frequências, diários, notas, avaliações, quadros de aulas, planos de ensino nem qualquer tabela de atividade.

```text
academico_anos_letivos (origem: encerrado, data_termino)
        │
        ▼
turmas (origem) ──1:N── turmas_disciplinas ──▶ academico_matriz_disciplinas (matriz do ano de origem)
   │                    └──(remapeada)────────▶ academico_matriz_disciplinas (matriz ativa da etapa no ano destino)
   ├──1:N── turmas_profissionais (vínculos ativos em data_termino; novo início = data_inicio destino)
   ├──1:N── turmas_multietapa (etapas extras, remapeadas por etapa_codigo)
   │
   └──(cópia)──▶ turmas (destino: ano ativo, turma_origem_id = origem)
                     ├──1:N── turmas_disciplinas (itens existentes na matriz do novo ano)
                     └──1:N── turmas_profissionais (vínculos ativos + disciplinas copiadas)
```

## 2. Migration `turmas_copia.sql`

SQL previsto (idempotente):

```sql
-- ============================================
-- BRAVERY SGE — Cópia de Turmas (spec 063)
-- Rastreia a turma de origem das turmas criadas por cópia
-- e impede cópia duplicada da mesma origem no mesmo ano letivo.
-- Aplicar manualmente no SQL Editor do Supabase.
-- ============================================

ALTER TABLE turmas
  ADD COLUMN IF NOT EXISTS turma_origem_id UUID REFERENCES turmas(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_turmas_origem_ano_letivo
  ON turmas (turma_origem_id, ano_letivo_id)
  WHERE turma_origem_id IS NOT NULL;

COMMENT ON COLUMN turmas.turma_origem_id IS
  'Turma de origem quando criada por Cópia de Turmas (spec 063). NULL para turmas criadas manualmente ou cuja origem foi excluída.';
```

| Elemento | Regra |
|----------|-------|
| `turma_origem_id` | `UUID`, nulo, FK `turmas(id) ON DELETE SET NULL`. Preenchido apenas pelo fluxo de cópia. |
| `uq_turmas_origem_ano_letivo` | Índice único parcial em `(turma_origem_id, ano_letivo_id)` onde `turma_origem_id IS NOT NULL`. Garante no máximo uma turma copiada por origem em cada ano letivo de destino (inclusive em corrida/duplo clique) → erro `23505` tratado como `ja_copiada`. |
| Exclusão da turma de destino | Remove a linha; a origem deixa de estar "já copiada" (FR-030). |
| Exclusão da turma de origem | `turma_origem_id` vira `NULL` nas turmas copiadas; as turmas do destino permanecem. |
| Renomear a turma copiada | Não altera `turma_origem_id`; a origem continua reconhecida como já copiada. |
| Censo | `turma_origem_id` é ignorado por exportações/validações (campos explícitos); `codigo_inep` da turma nova não é copiado. |

**Impacto em consultas existentes**: `createTurma` não inclui `turma_origem_id` no insert (fica `NULL` por default); `updateTurma` não altera a coluna; `deleteTurma` não é afetado (o `ON DELETE SET NULL` cuida das referências). A auditoria de edição ignora valores inalterados, então o diff de `updateTurma` não mostra `turma_origem_id` quando ele não muda.

## 3. Entidades e regras de domínio

### 3.1 Ano Letivo (origem/destino)

Fonte: `academico_anos_letivos` (`id`, `school_id`, `descricao`, `data_inicio`, `data_termino`, `status`).

- **Origem**: `school_id = escola`, `status = 'encerrado'`. Lista ordenada por `descricao DESC` (todas exibidas no select; a primeira é a pré-selecionada).
- **Destino**: `school_id = escola`, `status = 'ativo'`. Havendo mais de um ativo, usar o primeiro em `descricao DESC` (mais recente).
- "Data de encerramento do ano de origem" (`D`) = `data_termino` do ano de origem.
- "Data de início do novo ano letivo" = `data_inicio` do ano de destino.
- Anos em `planejamento` não podem ser origem nem destino.
- Pré-requisito: existe ≥ 1 encerrado **e** ≥ 1 ativo na escola; caso contrário o modal não abre.

### 3.2 Pré-requisitos e lista do modal (value objects)

```ts
export type AnoLetivoCopia = {
  id: string
  descricao: string
  dataInicio: string   // YYYY-MM-DD
  dataTermino: string  // YYYY-MM-DD
}

export type PreRequisitosCopiaTurmas = {
  podeCopiar: boolean
  anosEncerrados: AnoLetivoCopia[]
  anoAtivo: AnoLetivoCopia | null
}

export type TurmaCopiaLista = {
  id: string
  nome: string
  etapaNome: string | null
  turnos: string[]      // extraído de turnos JSONB [{ turno, horario_inicial, horario_final }]
  tiposTurma: string[]
  ativo: boolean
  fechada: boolean
}
```

`podeCopiar = anosEncerrados.length > 0 && anoAtivo !== null`.

### 3.3 Turma — campos copiados, remapeados e excluídos

**Identidade e contexto (definidos pela cópia)**:
- `id`: novo UUID;
- `school_id`: mesmo da origem;
- `ano_letivo_id`: ano letivo de destino;
- `turma_origem_id`: id da turma de origem;
- `created_at` / `updated_at`: gerados pelo banco.

**Configuração copiada literalmente** (quando aplicável ao tipo da turma):

| Grupo | Colunas |
|-------|---------|
| Identificação/config | `nome`, `tipo_mediacao`, `tipo_ensino`, `capacidade_alunos`, `local_funcionamento`, `ciclo_inicio`, `multietapa`, `turnos` (JSONB), `dias_funcionamento` (JSONB), `tipos_turma` (JSONB), `organizacao_curricular` (JSONB), `areas_itinerario` (JSONB) |
| Formas/organização | `forma_organizacao`, `tipo_curso`, `curso_tecnico_id`, `codigo_curso_tecnico`, `carga_horaria_curso`, `etapa_agregada`, `etapa_codigo`, `eixo_qualificacao`, `turma_especial` |
| Características | `educacao_bilingue_surdos`, `formacao_alternancia`, `turma_bilingue` |
| Atividades complementares | `atividade_complementar_1`, `atividade_complementar_2`, `atividade_complementar_3`, `atividade_complementar_4`, `atividade_complementar_5`, `atividade_complementar_6` |
| Horários Censo | `horario_domingo`, `horario_segunda`, `horario_terca`, `horario_quarta`, `horario_quinta`, `horario_sexta`, `horario_sabado` |
| Itinerário/ensino médio | `fgb`, `ifa`, `iftp`, `tipo_curso_iftp`, `ifa_linguagens`, `ifa_matematica`, `ifa_natureza`, `ifa_humanas` |
| Áreas do conhecimento (27) | `area_quimica`, `area_fisica`, `area_matematica_turma`, `area_biologia`, `area_ciencias`, `area_portugues`, `area_ingles`, `area_espanhol`, `area_outra_estrangeira`, `area_arte`, `area_ed_fisica`, `area_historia`, `area_geografia`, `area_filosofia`, `area_informatica`, `area_profissionalizantes`, `area_libras`, `area_pedagogicas`, `area_ensino_religioso`, `area_lingua_indigena`, `area_estudos_sociais`, `area_sociologia`, `area_frances`, `area_portugues_sl`, `area_estagio`, `area_projeto_vida`, `area_outras` |

**Remapeadas**:

| Campo | Regra |
|-------|-------|
| `etapa_ensino_id` | Registro de `academico_etapas_ensino` da mesma escola, `ano_letivo_id` = destino, mesmo `etapa_codigo` da etapa de origem principal e `ativa = true`. Se a origem não tem etapa (AEE/Atividade Complementar pura), permanece `null`. Se não existir etapa ativa equivalente → turma bloqueada (`etapa_indisponivel`). |
| `etapas_ensino_ids` (JSONB) | Reconstruído com `[etapa principal remapeada, ...etapas multietapa remapeadas]`, sem duplicatas (mesma regra de `createTurma`/`updateTurma`). Sem etapa → `[]`. |
| `turmas_multietapa` | Se a origem tem linhas em `turmas_multietapa`, inserir as linhas correspondentes com as etapas remapeadas. Se não houver linhas mas `etapas_ensino_ids` tiver extras, usar `etapas_ensino_ids` como fonte das etapas extras e gravar a tabela `turmas_multietapa` com os IDs remapeados. |
| `multietapa_subetapas_ids` | Casar cada subetapa de origem por nome normalizado (`trim` + minúsculas) entre as `academico_subetapas` da etapa principal de destino; manter apenas as encontradas (sem correspondência → descartada). |
| `etapa_codigo` / `etapa_agregada` | Mantidos os valores da origem (códigos INEP da mesma etapa remapeada). |

**Definidas (não herdadas)**:

| Campo | Valor na turma copiada |
|-------|------------------------|
| `ativo` | `true` |
| `fechada` | `false` |
| `data_fechamento` | `null` |
| `fechada_por` | `null` |
| `chamada_bloqueada` | `false` |
| `codigo_inep` | `null` |
| `turma_origem_id` | id da turma de origem |

**Nunca copiados**: tudo que não está nas listas acima, incluindo matrículas, frequências, diários, notas, avaliações, indicadores, pareceres, conselho de classe, quadro de aulas, aulas extras, planos de ensino, planos de aula aplicados, comunicados, financeiro/faturamento, ocorrências, uniformes, histórico manual/escolar e auditoria.

### 3.4 Resolução das etapas de origem/destino

1. Etapas de origem da turma = `[turma.etapa_ensino_id]` (se não nulo) + `turmas_multietapa.etapa_ensino_id`; se `turmas_multietapa` estiver vazia, usar os IDs de `turma.etapas_ensino_ids` além da principal.
2. Carregar todas as etapas da escola para o ano destino (inclusive inativas) e montar o mapa `etapa_codigo → etapa` apenas com `ativa = true`.
3. Para cada etapa de origem (carregar `etapa_codigo`/`etapa_nome`), resolver a etapa de destino pelo código.
4. Se alguma não resolver → bloquear com `etapa_indisponivel` e `detalhe` listando os nomes das etapas ausentes/inativas.
5. Turma sem nenhuma etapa → não há checagem nem remapeamento (ambas nulas/vazias).

### 3.5 Disciplinas / itens curriculares

- **Itens de origem**: `turmas_disciplinas` da turma (`matriz_disciplina_id`) → item de `academico_matriz_disciplinas` com:
  - `disciplina_id` e `academico_disciplinas.nome`, quando é disciplina;
  - `campo_experiencia_catalogo_id` → `academico_campos_experiencia_catalogo.campo_experiencia_id` → `bncc_campos_experiencia.nome`, quando é campo de experiência (Educação Infantil).
- **Etapa dona do item**: `item → academico_matriz_periodos → academico_matrizes_curriculares.etapa_ensino_id`; se não resolver, usar a etapa principal da turma.
- **Itens de destino**: para cada etapa de destino necessária, carregar as matrizes ativas (`academico_matrizes_curriculares` com `school_id` = escola, `ano_letivo_id` = destino, `etapa_ensino_id` = etapa de destino, `ativa = true`), seus períodos e itens (`academico_matriz_disciplinas`). Mapa:
  - `('disciplina', disciplina_id) → matriz_disciplina_id`;
  - `('campo', campo_experiencia_id) → matriz_disciplina_id` (via catálogo do ano destino).
  - Havendo mais de um item com a mesma chave (ex.: subetapas), escolher o primeiro em ordem determinística (ordem de `created_at`/`id`) e deduplicar IDs.
- **Regra de cópia** (somente com `copiarDisciplinas = true`):
  - chave encontrada → inserir `turmas_disciplinas (turma_id, matriz_disciplina_id)` com o ID de destino (sem duplicar);
  - chave não encontrada → não inserir; registrar `DisciplinaNaoCopiada` (somente para turmas copiadas com sucesso) com motivo:
    - `sem_matriz_ativa`: a etapa de destino não possui nenhuma matriz ativa no novo ano (ou nenhuma com itens);
    - `item_ausente_matriz`: existem matrizes ativas, mas o item não está nelas.
- **Códigos dos motivos**:

```ts
export type MotivoDisciplinaNaoCopiada = 'sem_matriz_ativa' | 'item_ausente_matriz'

export type DisciplinaNaoCopiada = {
  turmaOrigemId: string
  turmaNome: string
  itemNome: string
  motivo: MotivoDisciplinaNaoCopiada
}
```

### 3.6 Profissionais e vínculos

- **Elegibilidade**: para cada linha de `turmas_profissionais` da turma de origem, com `D = data_termino` do ano de origem:

```ts
vincularAtivoNaData = (link, D) =>
  link.data_inicio <= D && (link.data_encerramento == null || link.data_encerramento >= D)
```

  (o flag `ativo` atual não é considerado — ver R-09).
- **Deduplicação de origem**: por `(person_id, vinculo_profissional_id ?? '')` (legado com `NULL`).
- **Novo vínculo** (somente com `copiarProfissionais = true`):

| Campo | Valor |
|-------|-------|
| `turma_id` | id da turma nova |
| `person_id` | mesmo da origem |
| `vinculo_profissional_id` | mesmo da origem (nullable) |
| `data_inicio` | `data_inicio` do ano letivo de destino |
| `data_encerramento` | `null` |
| `ativo` | `true` |
| `disciplinas_ids` | IDs de itens de matriz de destino: para cada id de origem (que é `academico_matriz_disciplinas.id`), mapear via itens de origem/destino da turma; manter apenas os que foram efetivamente copiados para a turma nova; sem duplicatas; vazio se `copiarDisciplinas = false` |
| `atividades_ids` | cópia literal dos códigos de atividade da origem (usado em turma puramente de Atividade Complementar) |
| `funcao_censo`, `situacao_funcional`, `area_censo_1..25`, `leciona_*` | `null` (não copiados; avaliados no novo ano) |

- Profissionais inelegíveis simplesmente não geram vínculo; não há lista de "profissionais não copiados" no resultado.

### 3.7 Resultado da operação

```ts
export type MotivoNaoCopiaTurma =
  | 'turma_invalida'
  | 'ja_copiada'
  | 'etapa_indisponivel'
  | 'nome_duplicado'
  | 'erro'

export type TurmaCopiada = {
  origemId: string
  novaTurmaId: string
  nome: string
}

export type TurmaNaoCopiada = {
  origemId: string
  nome: string
  motivo: MotivoNaoCopiaTurma
  detalhe?: string
}

export type ResultadoCopiaTurmas = {
  anoLetivoOrigem: { id: string; descricao: string }
  anoLetivoDestino: { id: string; descricao: string }
  opcoes: { copiarDisciplinas: boolean; copiarProfissionais: boolean }
  totalSelecionadas: number
  copiadas: TurmaCopiada[]
  naoCopiadas: TurmaNaoCopiada[]
  disciplinasNaoCopiadas: DisciplinaNaoCopiada[]
  totalCopiadas: number
  totalNaoCopiadas: number
}
```

`totalCopiadas = copiadas.length`; `totalNaoCopiadas = naoCopiadas.length`; `totalSelecionadas = turmaIds.length` (após deduplicação). Resultado sempre preenchido, mesmo quando `totalCopiadas = 0`.

**Rótulos para a UI** (módulo neutro `src/lib/turmas-copia.ts`):

| Motivo | Rótulo |
|--------|--------|
| `ja_copiada` | "Turma já copiada anteriormente para este ano letivo." |
| `etapa_indisponivel` | "Etapa inativa ou não cadastrada no novo ano letivo." (+ detalhe com o nome da(s) etapa(s)) |
| `nome_duplicado` | "Já existe uma turma com este nome no novo ano letivo." |
| `turma_invalida` | "Turma não encontrada ou não pertence a esta escola/ano letivo de origem." |
| `erro` | "Não foi possível copiar a turma." (+ detalhe técnico amigável) |
| `sem_matriz_ativa` | "Não há matriz curricular ativa para a etapa no novo ano letivo." |
| `item_ausente_matriz` | "Disciplina não existe na matriz curricular do novo ano letivo." |

### 3.8 Regras de validação e invariantes

| Regra | Onde é garantida |
|-------|------------------|
| Origem e destino pertencem à escola; origem `encerrado`; destino `ativo`; diferentes entre si | Action `copiarTurmas` antes do loop (revalidado mesmo com dados adulterados) |
| `turmaIds` não vazio, deduplicado, ordem preservada | Action (lança erro de domínio se vazio) |
| Turma só é processada se pertence à escola e ao ano de origem | Action → `turma_invalida` |
| No máximo uma turma copiada por origem no mesmo ano de destino | Índice único parcial + checagem em memória |
| Nome único no ano de destino (case-insensitive, trim) | Checagem em memória (conjunto inicial + nomes criados no lote) |
| Etapa principal/multietapa ativa no destino | Checagem em memória → `etapa_indisponivel` |
| Disciplina só vinculada se existe na matriz ativa da etapa de destino | Mapa de itens de destino |
| Profissional só copiado se vínculo ativo em `data_termino` da origem | Predicado de datas |
| Profissional só mantém disciplinas copiadas | Interseção com o mapa de itens copiados |
| Turma criada não pode ficar parcial (turma sem filhos parciais) | Exclusão compensatória da turma em falha após o insert (cascata nos filhos) |
| Origem nunca é alterada | Nenhum `update`/`delete` em registros de origem |
| Lista de disciplinas não copiadas só inclui turmas copiadas | Registro acumulado apenas no sucesso da turma |
| Cópia com `copiarDisciplinas = false` / `copiarProfissionais = false` | *Flags* respeitadas independentemente (sem leituras/inserts do tipo desligado) |

## 4. Ordem de checagem por turma

Para cada `turmaId` (na ordem recebida):

1. **`turma_invalida`** — não existe na escola/ano de origem (ou não veio do card).
2. **`ja_copiada`** — existe turma no destino com `turma_origem_id = turmaId` (índice único também cobre).
3. **`etapa_indisponivel`** — alguma etapa da origem (principal/multietapa) sem etapa equivalente ativa no destino (turmas sem etapa passam direto).
4. **`nome_duplicado`** — nome normalizado já presente no conjunto de nomes do destino (inclui turmas criadas nesta execução).
5. **Execução**:
   - inserir a turma nova (`turmas`, com `turma_origem_id`); se `23505` em `uq_turmas_origem_ano_letivo` → `ja_copiada`;
   - inserir `turmas_multietapa` remapeadas (quando houver etapas extras);
   - se `copiarDisciplinas`, inserir `turmas_disciplinas` mapeadas e acumular `disciplinasNaoCopiadas` desta turma;
   - se `copiarProfissionais`, inserir `turmas_profissionais` elegíveis com `disciplinas_ids` filtradas e `atividades_ids`;
   - em qualquer falha após o insert da turma: excluir a turma nova (cascata nos filhos), registrar `erro` com `detalhe` e seguir;
   - em sucesso: adicionar o nome normalizado ao conjunto do destino, registrar auditoria individual da turma e adicionar a `copiadas`.

Ao final, registrar a auditoria da operação e retornar o `ResultadoCopiaTurmas`.

## 5. Auditoria

### 5.1 Registro da operação

```ts
registrarAuditoria({
  school_id: schoolId,
  pessoa_id: pessoaId,
  modulo: 'Turmas',
  entidade: 'turmas_copia',
  entidade_id: null,
  registro_nome: `Cópia de Turmas: ${anoOrigem.descricao} → ${anoDestino.descricao}`,
  acao: 'criar',
  dados_anteriores: null,
  dados_novos: {
    escola_id: schoolId,
    escola_nome: escola.nome_escola,
    ano_letivo_origem_id: anoOrigem.id,
    ano_letivo_origem: anoOrigem.descricao,
    ano_letivo_destino_id: anoDestino.id,
    ano_letivo_destino: anoDestino.descricao,
    quantidade_turmas_copiadas: resultado.totalCopiadas,
    quantidade_turmas_nao_copiadas: resultado.totalNaoCopiadas,
    copiar_disciplinas: resultado.opcoes.copiarDisciplinas,
    copiar_profissionais: resultado.opcoes.copiarProfissionais,
    turmas_copiadas: resultado.copiadas.map(c => ({ origem_id: c.origemId, nova_turma_id: c.novaTurmaId, nome: c.nome })),
    turmas_nao_copiadas: resultado.naoCopiadas.map(n => ({ nome: n.nome, motivo: n.motivo, ...(n.detalhe ? { detalhe: n.detalhe } : {}) })),
    disciplinas_nao_copiadas: resultado.disciplinasNaoCopiadas.map(d => ({ turma: d.turmaNome, item: d.itemNome, motivo: d.motivo })),
  },
})
```

- `created_at` da linha de auditoria = data/hora da operação.
- Gerado sempre que `copiarTurmas` conclui a execução, inclusive com `totalCopiadas = 0` (FR-038).
- Não é gerado quando a validação global falha ou a permissão é negada (nada foi executado).

### 5.2 Registro individual de cada turma criada

```ts
registrarAuditoria({
  school_id: schoolId,
  pessoa_id: pessoaId,
  modulo: 'Turmas',
  entidade: 'turmas',
  entidade_id: novaTurma.id,
  registro_nome: novaTurma.nome,
  acao: 'criar',
  dados_anteriores: null,
  dados_novos: novaTurma,
})
```

Ambos são best-effort (o helper captura falhas e registra no console; nunca bloqueia a cópia).

## 6. Performance e limites

- Leituras: carregar turmas/etapas/matrizes/itens/vínculos em lote (`.in` em blocos de até 200 IDs; `.range()` em blocos de 1.000 quando o total puder exceder o limite do PostgREST).
- Escritas: sequenciais por turma (turma → filhos), com no máximo ~4 inserts por turma (turma, multietapa, disciplinas em um insert em lote, profissionais em um insert em lote).
- Volume esperado: 10–100 turmas por ano; ~15 disciplinas e ~10 profissionais por turma; até 6 atividades complementares.
- A cópia de 20 turmas deve concluir em segundos; o usuário vê estado de processamento e não pode reenviar enquanto executa.
- Sem cache: o resultado e a listagem refletem o banco imediatamente após a ação.

## 7. Notas de aplicação

- Aplicar `supabase-migrations/turmas_copia.sql` via SQL Editor **antes** de usar a funcionalidade (sem a coluna, a action falha ao inserir `turma_origem_id`).
- Verificação SQL pós-migration:

```sql
select column_name, data_type, is_nullable
from information_schema.columns
where table_name = 'turmas' and column_name = 'turma_origem_id';

select indexname, indexdef
from pg_indexes
where tablename = 'turmas' and indexname = 'uq_turmas_origem_ano_letivo';
```

- Nenhuma alteração em `supabase-migrations/` existente; nenhum recurso de permissão novo; nenhuma dependência npm nova.
