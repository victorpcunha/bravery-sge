# Data Model — Campos de Experiência em Matrizes

**Feature**: `045-matriz-campos-experiencia` | **Date**: 2026-10-26

## Overview

A feature adiciona uma camada de disponibilidade escolar/ano sobre o catálogo oficial da BNCC e torna o item de matriz polimórfico (disciplina **ou** campo de experiência). Nenhuma tabela existente é removida e nenhum dado de disciplina é migrado.

```mermaid
erDiagram
  schools ||--o{ academico_campos_experiencia_catalogo : "configura"
  academico_anos_letivos ||--o{ academico_campos_experiencia_catalogo : "delimita"
  bncc_campos_experiencia ||--o{ academico_campos_experiencia_catalogo : "referencia"

  academico_matrizes_curriculares ||--o{ academico_matriz_periodos : "possui"
  academico_matriz_periodos ||--o{ academico_matriz_disciplinas : "contém"
  academico_disciplinas ||--o{ academico_matriz_disciplinas : "disciplina"
  academico_campos_experiencia_catalogo ||--o{ academico_matriz_disciplinas : "campo"

  academico_matriz_disciplinas ||--o{ academico_matriz_habilidades_bncc : "objetivos"
  academico_matriz_disciplinas ||--o{ academico_matriz_habilidades_manuais : "outras habilidades"

  bncc_objetivos }o--|| bncc_campos_experiencia : "vínculo por nome"
```

> Observação: o vínculo `bncc_objetivos` → `bncc_campos_experiencia` é lógico (nome textual normalizado), não uma FK.

## Entities

### 1. `bncc_campos_experiencia` (existente — global)

| Column | Type | Notes |
|--------|------|-------|
| `id` | UUID PK | `gen_random_uuid()` |
| `sigla` | VARCHAR(10) UNIQUE | CG, EF, ET, EO, TS |
| `nome` | VARCHAR(100) | Nome oficial |
| `descricao` | TEXT | Texto oficial |
| `cor` | VARCHAR(20) | Cor de apresentação legada |
| `created_at` | TIMESTAMPTZ | |

**Não alterar.** É a fonte canônica dos 5 campos e é consumida por Plano de Ensino/Indicadores.

### 2. `academico_campos_experiencia_catalogo` (nova)

| Column | Type | Constraints |
|--------|------|-------------|
| `id` | UUID | PK, `gen_random_uuid()` |
| `school_id` | UUID | NOT NULL, FK `schools(id)` ON DELETE CASCADE |
| `ano_letivo_id` | UUID | NOT NULL, FK `academico_anos_letivos(id)` ON DELETE CASCADE |
| `campo_experiencia_id` | UUID | NOT NULL, FK `bncc_campos_experiencia(id)` ON DELETE RESTRICT |
| `ativo` | BOOLEAN | NOT NULL DEFAULT true |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT NOW() |
| `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT NOW() |

Constraints/indexes:
- `UNIQUE (school_id, ano_letivo_id, campo_experiencia_id)` — impede duplicidade (FR-012).
- índice `(school_id, ano_letivo_id)` — consulta do catálogo.
- índice `campo_experiencia_id` — join e verificação de uso.
- trigger `update_updated_at_column()` em UPDATE.
- RLS habilitado; acesso de aplicação via `service_role` (server actions).

**Semântica**:
- A ausência de linha = campo ainda não configurado para a escola/ano.
- `ativo=false` = campo existente, mas não oferecido para **novas** inclusões.
- Excluir a linha só é permitido quando não há item de matriz usando o campo; caso contrário, inativar.

### 3. `academico_matriz_disciplinas` (estendida)

| Column | Type | Change |
|--------|------|--------|
| `id` | UUID PK | — |
| `periodo_id` | UUID NOT NULL | FK `academico_matriz_periodos(id)` ON DELETE CASCADE |
| `disciplina_id` | UUID | **nullable** (antes NOT NULL), FK `academico_disciplinas(id)` ON DELETE RESTRICT |
| `campo_experiencia_catalogo_id` | UUID | **nova**, FK `academico_campos_experiencia_catalogo(id)` ON DELETE RESTRICT |
| `desconsidera_reprovacao` | BOOLEAN | existente; sempre `false` para campo |
| `nao_reprova_nota` | BOOLEAN | existente; sempre `false` para campo |
| `nao_reprova_frequencia` | BOOLEAN | existente; sempre `false` para campo |
| `carga_horaria_regular_minutos` | INT | existente; mesma semântica numérica atual |
| `carga_horaria_integral_minutos` | INT | existente; mesma semântica numérica atual |
| `tipo_disciplina` | VARCHAR(50) | existente; `'base_comum'` para campo |
| `created_at` | TIMESTAMPTZ | — |
| `updated_at` | TIMESTAMPTZ | — |

New constraints/indexes:
- Check `chk_matriz_item_unico`:
  ```sql
  CHECK (
    (disciplina_id IS NOT NULL AND campo_experiencia_catalogo_id IS NULL)
    OR
    (disciplina_id IS NULL AND campo_experiencia_catalogo_id IS NOT NULL)
  )
  ```
- Unique partial `uq_matriz_periodo_campo`:
  ```sql
  CREATE UNIQUE INDEX uq_matriz_periodo_campo
    ON academico_matriz_disciplinas (periodo_id, campo_experiencia_catalogo_id)
    WHERE campo_experiencia_catalogo_id IS NOT NULL;
  ```
- Índice simples em `campo_experiencia_catalogo_id`.
- O `UNIQUE(periodo_id, disciplina_id)` existente permanece; em Postgres, múltiplos `NULL` são permitidos, então não conflita com itens de campo.

**Invariantes**:
- Exatamente um vínculo preenchido.
- Item de campo só existe em matriz cuja etapa é Infantil.
- Item de disciplina só existe em matriz não Infantil (novas inclusões).
- Item de campo referencia catálogo da **mesma escola e ano letivo** da matriz.
- Novo item de campo exige `ativo=true` no catálogo; edição de item legado pode manter `ativo=false`.
- Ao menos uma carga (`regular` ou `integral`) positiva.
- Carga só permitida para `tipo_turma` configurado na matriz (`Regular` e/ou `Integral`).
- Mesmo campo não se repete no mesmo período (DB + server).
- Item de campo não carrega `tipo_disciplina='parte_diversificada'` nem flags de reprovação.

### 4. `bncc_objetivos` (existente — leitura)

| Column | Use |
|--------|-----|
| `tipo_ensino` | `'infantil'` |
| `etapa` | `'creche'` ou `'pre-escola'` |
| `faixa_etaria` | Agrupamento exibido como `objeto_conhecimento` |
| `campo_experiencia` | Nome textual do campo; filtrado por normalização |
| `codigo_bncc` | Código exibido e persistido |
| `descricao` | Texto do objetivo |

**Não alterar.** O filtro é feito em memória após buscar por `tipo_ensino` + `etapa`.

### 5. `academico_matriz_habilidades_bncc` / `_manuais` (existentes)

Sem mudanças. Continuam ligadas por `matriz_disciplina_id` (nome legado da coluna) e `ON DELETE CASCADE`.

### 6. Entidades de contexto (existentes)

- `academico_matrizes_curriculares`: `school_id`, `ano_letivo_id`, `etapa_ensino_id`, `tipo_turma[]`.
- `academico_matriz_periodos`: `matriz_id`, `periodo_ordem`, `periodo_nome`.
- `academico_etapas_ensino`: `school_id`, `etapa_codigo`, `etapa_nome`, `etapa_tipo`.
- `academico_anos_letivos`: `school_id`, `status`.

## Derived Types (TypeScript)

```ts
type TipoItemMatriz = 'disciplina' | 'campo_experiencia'

type CampoExperienciaCatalogo = {
  id: string | null                    // id da linha do catálogo; null = não configurado
  campo_experiencia_id: string         // id oficial
  nome: string
  sigla: string
  descricao: string | null
  ativo: boolean
  created_at: string | null
  updated_at: string | null
}

type ItemMatriz = {
  id: string
  periodo_id: string
  tipo_item: TipoItemMatriz
  disciplina_id: string | null
  campo_experiencia_catalogo_id: string | null
  campo_experiencia_nome: string | null
  campo_experiencia_sigla: string | null
  desconsidera_reprovacao: boolean
  nao_reprova_nota: boolean
  nao_reprova_frequencia: boolean
  carga_horaria_regular_minutos: number | null
  carga_horaria_integral_minutos: number | null
  tipo_disciplina: 'base_comum' | 'parte_diversificada'
  bncc_habilidades: Array<{ codigo_bncc: string; habilidade_codigo: string }>
  habilidades_manuais: Array<{ codigo: string; descricao: string }>
}

type ObjetivoAprendizagemInfantil = {
  codigo_bncc: string
  descricao: string
  unidade_tematica: string             // campo_experiencia
  objeto_conhecimento: string          // faixa_etaria
}
```

## Stage Mapping

| `etapa_codigo` | `etapa_tipo` | Etapas BNCC consultadas |
|----------------|--------------|--------------------------|
| 1 | `infantil` | `['creche']` |
| 2 | `infantil` | `['pre-escola']` |
| 3 | `infantil` | `['creche', 'pre-escola']` |
| 56 | `fundamental_outros` | nenhuma (fora do escopo) |
| demais | não `infantil` | nenhuma |

Fallback por nome quando o código não estiver disponível:
- contém “creche” → `['creche']`
- contém “pré-escola”/“pre-escola” → `['pre-escola']`
- contém “unificada” ou “0 a 5” → ambas
- caso contrário → `[]`

## Query Patterns

### Catálogo (2 queries, merge em memória)

```ts
// 1) oficiais
supabase.from('bncc_campos_experiencia')
  .select('id, sigla, nome, descricao')
  .order('nome')

// 2) configuração da escola/ano
supabase.from('academico_campos_experiencia_catalogo')
  .select('id, campo_experiencia_id, ativo, created_at, updated_at')
  .eq('school_id', schoolId)
  .eq('ano_letivo_id', anoLetivoId)
```

### Campos ativos para o modal

```ts
supabase.from('academico_campos_experiencia_catalogo')
  .select('id, campo_experiencia_id, ativo, campo:bncc_campos_experiencia(nome, sigla, descricao)')
  .eq('school_id', schoolId)
  .eq('ano_letivo_id', anoLetivoId)
  .eq('ativo', true)
```

### Itens de um período

```ts
supabase.from('academico_matriz_disciplinas')
  .select(`
    *,
    academico_disciplinas(nome, nome_abreviado, componente),
    catalogo:academico_campos_experiencia_catalogo(
      id, campo_experiencia_id, ativo,
      campo:bncc_campos_experiencia(nome, sigla)
    ),
    academico_matriz_habilidades_bncc(habilidade_codigo),
    academico_matriz_habilidades_manuais(codigo, descricao)
  `)
  .eq('periodo_id', periodoId)
  .order('created_at')
```

### Objetivos de Aprendizagem

```ts
supabase.from('bncc_objetivos')
  .select('codigo_bncc, descricao, campo_experiencia, faixa_etaria')
  .eq('tipo_ensino', 'infantil')
  .in('etapa', etapas)          // ['creche'], ['pre-escola'] ou ambas
  .limit(500)
```

Depois filtrar em memória por `campoBnccCorresponde(nomeOficial, campo_experiencia)` e ordenar por `codigo_bncc`.

### Contagem/uso do catálogo

```ts
supabase.from('academico_matriz_disciplinas')
  .select('id', { count: 'exact', head: true })
  .eq('campo_experiencia_catalogo_id', catalogoId)
```

## State Transitions

### Catálogo

```text
não configurado
  └─ adicionar → ativo
       ├─ inativar → inativo
       │    └─ ativar → ativo
       └─ excluir (somente sem uso) → removido
```

- Inativar não altera itens existentes.
- Excluir com uso é rejeitado com orientação para inativar.
- Reativar reabilita o campo para novas inclusões.

### Item de matriz

```text
criar (campo ativo) → item no período
editar (campo ativo ou inativo legado) → item atualizado
excluir → item + habilidades removidos
replicar → copia itens da origem para os destinos, substituindo o conteúdo
```

## Validation Matrix

| Operação | Validações server-side |
|----------|------------------------|
| `getCatalogo` | permissão `visualizar`; escola do usuário = escola-alvo (exceto superadmin); ano pertence à escola |
| `adicionarCamposCatalogo` | permissão `criar`; ids oficiais válidos; ano/escola; insert idempotente |
| `alternarCampoCatalogo` | permissão `editar`; linha existe; escola/ano da linha |
| `excluirCampoCatalogo` | permissão `excluir`; linha existe; contagem de uso = 0 |
| `getObjetivos` | permissão `visualizar`; etapa da escola; etapa Infantil; campo oficial válido |
| `createDisciplinaMatriz` | permissão `editar`; matriz da escola; XOR; tipo de matriz compatível; catálogo ativo/mesmo ano; carga > 0; carga permitida; duplicidade |
| `updateDisciplinaMatriz` | mesmas regras; não trocar tipo/período; campo inativo permitido se já vinculado |
| `deleteDisciplinaMatriz` | permissão `excluir`; item da escola |
| `substituirHabilidades` | permissão `editar`; item da escola; para campo, códigos pertencem ao campo + etapa |
| `replicarDisciplinas` | permissão `editar`; matriz da escola; destino pertence à matriz; em Infantil, só campos |
| `getResumoMatrizes` | matrizes da escola do usuário (quando `pessoaId` informado) |

## Audit Mapping

| Operação | `entidade` | `registro_nome` | Dados relevantes |
|----------|------------|-----------------|------------------|
| Adicionar catálogo | `academico_campos_experiencia_catalogo` | nome oficial | escola, ano, ids adicionados |
| Ativar/inativar | `academico_campos_experiencia_catalogo` | nome oficial | `ativo` anterior/novo |
| Excluir catálogo | `academico_campos_experiencia_catalogo` | nome oficial | linha removida |
| Criar/editar/excluir item | `academico_matriz_disciplinas` | nome do campo ou disciplina | `tipo_item`, vínculo, cargas, flags |
| Substituir objetivos | `academico_matriz_disciplinas` | nome do campo ou disciplina | listas anterior/nova |
| Replicar | `academico_matriz_disciplinas` | nome da matriz | origem, destinos, quantidades |

## Migration Outline

```sql
-- 1. Catálogo escolar/ano
CREATE TABLE IF NOT EXISTS academico_campos_experiencia_catalogo (...);

-- 2. Item polimórfico
ALTER TABLE academico_matriz_disciplinas
  ALTER COLUMN disciplina_id DROP NOT NULL;

ALTER TABLE academico_matriz_disciplinas
  ADD COLUMN IF NOT EXISTS campo_experiencia_catalogo_id UUID
  REFERENCES academico_campos_experiencia_catalogo(id) ON DELETE RESTRICT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_matriz_item_unico'
  ) THEN
    ALTER TABLE academico_matriz_disciplinas
      ADD CONSTRAINT chk_matriz_item_unico CHECK (
        (disciplina_id IS NOT NULL AND campo_experiencia_catalogo_id IS NULL)
        OR
        (disciplina_id IS NULL AND campo_experiencia_catalogo_id IS NOT NULL)
      );
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_matriz_periodo_campo
  ON academico_matriz_disciplinas (periodo_id, campo_experiencia_catalogo_id)
  WHERE campo_experiencia_catalogo_id IS NOT NULL;

-- 3. Índices, trigger, RLS e comentários
```

Não há seed do catálogo: a primeira configuração é uma ação explícita da escola. Isso preserva o requisito de que a ausência de catálogo produza uma mensagem orientativa e impeça inclusões até a configuração.
