# Contracts — Server Actions de Matrizes e Campos de Experiência

**Feature**: `045-matriz-campos-experiencia` | **Date**: 2026-10-26

Todos os contratos vivem em `src/lib/actions/matrizes.ts` (`'use server'`, apenas exports assíncronos). Erros são lançados como `Error` com mensagem em português, pronta para `toast.error`.

## Permission Model

Recurso único: `gestao-academica.estrutura-academica.matrizes`.

| Ação | Permissão mínima |
|------|------------------|
| Ler catálogo, objetivos, matrizes, períodos, itens e resumos | `visualizar` |
| Adicionar campo ao catálogo | `criar` |
| Ativar/inativar catálogo; criar/editar item; substituir objetivos; replicar | `editar` |
| Excluir item do catálogo; excluir item da matriz; excluir matriz | `excluir` |

Além da permissão, toda action valida a escola-alvo:
- superadmin (`people.is_super_admin = true`) passa;
- usuário comum só opera quando `people.school_id === school_id` do registro;
- `pessoaId` ausente mantém o comportamento de setup já existente, mas não é usado em produção.

## Types

```ts
export type CampoExperienciaCatalogo = {
  id: string | null
  campo_experiencia_id: string
  nome: string
  sigla: string
  descricao: string | null
  ativo: boolean
  created_at: string | null
  updated_at: string | null
}

export type CampoExperienciaOpcao = {
  catalogo_id: string
  campo_experiencia_id: string
  nome: string
  sigla: string
  ativo: boolean
}

export type ObjetivoAprendizagemInfantil = {
  codigo_bncc: string
  descricao: string
  unidade_tematica: string
  objeto_conhecimento: string
}

export type ItemMatrizPayload = {
  periodo_id: string
  disciplina_id?: string | null
  campo_experiencia_catalogo_id?: string | null
  tipo_disciplina?: 'base_comum' | 'parte_diversificada'
  nao_reprova_nota?: boolean
  nao_reprova_frequencia?: boolean
  desconsidera_reprovacao?: boolean
  carga_horaria_regular_minutos?: number | null
  carga_horaria_integral_minutos?: number | null
}
```

## Catalog Actions

### `getCatalogoCamposExperiencia`

```ts
getCatalogoCamposExperiencia(
  schoolId: string,
  anoLetivoId: string,
  pessoaId?: string | null
): Promise<CampoExperienciaCatalogo[]>
```

**Returns**: os 5 campos oficiais ordenados por nome, com `id` do catálogo (`null` quando não configurado) e `ativo`.

**Validations**:
- permissão `visualizar`;
- escola do usuário = `schoolId` (exceto superadmin);
- `anoLetivoId` pertence a `schoolId`.

**Side effects**: nenhum.

**Errors**:
- `Acesso negado: permissão insuficiente`
- `Ano letivo não pertence à escola informada`

### `getCamposExperienciaAtivos`

```ts
getCamposExperienciaAtivos(
  schoolId: string,
  anoLetivoId: string,
  pessoaId?: string | null
): Promise<CampoExperienciaOpcao[]>
```

**Returns**: apenas linhas com `ativo=true`, com nome/sigla oficial e `catalogo_id`.

**Use**: select do modal para novas inclusões. A UI pode mesclar o campo atual de um item legado inativo.

**Errors**: mesmos de `getCatalogoCamposExperiencia`.

### `adicionarCamposCatalogo`

```ts
adicionarCamposCatalogo(
  schoolId: string,
  anoLetivoId: string,
  campoIds: string[],
  pessoaId?: string | null
): Promise<{ inseridos: number }>
```

**Behavior**:
- idempotente: ignora ids já configurados;
- valida que todos os `campoIds` existem em `bncc_campos_experiencia`;
- não cria duplicidade (unique triplo);
- auditoria agregada com quantidade e nomes.

**Errors**:
- `Selecione ao menos um campo de experiência`
- `Campo de experiência inválido`
- `Acesso negado: permissão insuficiente`

### `alternarCampoCatalogo`

```ts
alternarCampoCatalogo(
  catalogoId: string,
  ativo: boolean,
  pessoaId?: string | null
): Promise<{ id: string; ativo: boolean }>
```

**Behavior**:
- valida existência da linha e escola/ano;
- atualiza apenas `ativo`;
- auditoria com valor anterior/novo.

**Errors**:
- `Campo de experiência não encontrado`
- `Acesso negado: permissão insuficiente`

### `excluirCampoCatalogo`

```ts
excluirCampoCatalogo(
  catalogoId: string,
  pessoaId?: string | null
): Promise<{ excluido: true }>
```

**Behavior**:
- valida existência e escopo;
- conta `academico_matriz_disciplinas.campo_experiencia_catalogo_id`;
- se houver uso, bloqueia;
- se não houver, remove a linha e audita.

**Errors**:
- `Este campo de experiência está em uso em uma matriz e não pode ser excluído. Inative-o para novas inclusões.`
- `Campo de experiência não encontrado`

## Objectives Action

### `getObjetivosAprendizagemInfantil`

```ts
getObjetivosAprendizagemInfantil(
  campoExperienciaOficialId: string,
  etapaEnsinoId: string,
  schoolId: string,
  pessoaId?: string | null
): Promise<ObjetivoAprendizagemInfantil[]>
```

**Validations**:
- permissão `visualizar`;
- `campoExperienciaOficialId` existe em `bncc_campos_experiencia`;
- etapa existe, pertence a `schoolId` e é Infantil;
- resolve etapas BNCC (`creche`, `pre-escola` ou ambas).

**Behavior**:
- consulta `bncc_objetivos` com `tipo_ensino='infantil'` + `.in('etapa', etapas)`, limite 500;
- filtra em memória por normalização do nome do campo;
- ordena por `codigo_bncc`;
- retorna `[]` quando não há correspondência (não é erro).

**Errors**:
- `Etapa de ensino não pertence à escola informada`
- `Esta etapa não pertence à Educação Infantil`
- `Campo de experiência não encontrado`

## Matrix Item Actions

### `getDisciplinasPorPeriodo`

```ts
getDisciplinasPorPeriodo(
  periodoId: string,
  pessoaId?: string | null
): Promise<ItemMatriz[]>
```

**Returns**: itens do período com:
- dados do item;
- `bncc_habilidades` e `habilidades_manuais` (aliases atuais);
- `campo_experiencia_nome`, `campo_experiencia_sigla` e `tipo_item`.

**Errors**: `Período não encontrado` / `Acesso negado`.

### `createDisciplinaMatriz`

```ts
createDisciplinaMatriz(
  payload: ItemMatrizPayload,
  pessoaId?: string | null
): Promise<DisciplinaMatriz>
```

**Validations**:
- permissão `editar` e escola da matriz;
- exatamente um de `disciplina_id` / `campo_experiencia_catalogo_id`;
- item de campo → matriz Infantil; item de disciplina → matriz não Infantil;
- catálogo do campo pertence à mesma escola e ano da matriz;
- criação de campo exige `ativo=true`;
- ao menos uma carga positiva;
- cargas somente para `tipo_turma` configurados;
- sem duplicidade no período;
- para campo: `tipo_disciplina='base_comum'`, flags de reprovação `false`.

**Errors sugeridos**:
- `Informe uma disciplina ou um campo de experiência, mas não ambos`
- `Campos de experiência só podem ser usados em matrizes de Educação Infantil`
- `Disciplinas não podem ser usadas em matrizes de Educação Infantil`
- `Selecione um campo de experiência ativo para este ano letivo`
- `Ative ao menos uma carga horária`
- `A carga horária de Regular não está configurada nesta matriz`
- `Este campo de experiência já está neste período`
- `Este campo de experiência pertence a outra escola ou ano letivo`

**Side effects**: insert + auditoria `criar`.

### `updateDisciplinaMatriz`

```ts
updateDisciplinaMatriz(
  id: string,
  payload: Partial<ItemMatrizPayload>,
  pessoaId?: string | null
): Promise<void>
```

**Validations**:
- todas as de criação;
- não permite trocar o tipo (`disciplina` ↔ `campo`);
- não permite alterar `periodo_id`;
- campo inativo é permitido se já for o vínculo atual do item (edição de legado).

**Side effects**: update + auditoria `editar`.

### `deleteDisciplinaMatriz`

```ts
deleteDisciplinaMatriz(
  id: string,
  pessoaId?: string | null
): Promise<void>
```

**Behavior**:
- valida permissão `excluir` e escola;
- remove objetivos BNCC e habilidades manuais;
- remove o item;
- resolve `registro_nome` pela disciplina ou pelo campo.

**Side effects**: deletes + auditoria `excluir`.

### `substituirHabilidades`

```ts
substituirHabilidades(
  itemId: string,
  bnccCodigos: string[],
  manuais: Array<{ codigo: string; descricao: string }>,
  pessoaId?: string | null
): Promise<void>
```

**Validations**:
- permissão `editar` e escola;
- item existe;
- para item de campo: cada código BNCC deve pertencer ao campo oficial + etapa da matriz;
- para disciplina: comportamento atual preservado.

**Side effects**: substitui as duas listas + auditoria `editar` com diff.

### `replicarDisciplinas`

```ts
replicarDisciplinas(
  matrizId: string,
  periodoOrigemId: string,
  periodoDestinoIds: string[],
  pessoaId?: string | null
): Promise<true>
```

**Behavior**:
- valida permissão `editar`, escola e vínculo dos períodos com a matriz;
- busca itens da origem;
- em matriz Infantil, replica apenas itens com `campo_experiencia_catalogo_id`;
- remove itens/habilidades dos destinos e insere os novos;
- copia cargas, flags, objetivos e habilidades manuais;
- audita agregado com quantidades.

**Errors**:
- `Período de origem não pertence à matriz`
- `Período de destino não pertence à matriz`
- `Acesso negado: permissão insuficiente`

### `getResumoMatrizes`

```ts
getResumoMatrizes(
  matrizIds: string[],
  pessoaId?: string | null
): Promise<{
  periodosPorMatriz: Record<string, Array<{ id: string; nome: string }>>
  disciplinasPorPeriodo: Record<string, Array<{
    id: string
    nome: string
    tipo_item: 'disciplina' | 'campo_experiencia'
    campo_experiencia_catalogo_id: string | null
  }>>
  contagemPorMatriz: Record<string, number>
}>
```

**Behavior**:
- mantém as chaves atuais para compatibilidade;
- enriquece cada item com o tipo e o vínculo;
- continua em 2 queries;
- quando `pessoaId` é informado, restringe às matrizes da escola do usuário.

## Read Actions with Scope

As funções abaixo ganham `pessoaId?: string | null` para validar escopo sem alterar o formato de retorno:

```ts
getMatrizes(schoolId, anoLetivoId?, etapaId?, pessoaId?)
getMatriz(id, pessoaId?)
getPeriodos(matrizId, pessoaId?)
```

**Errors**: `Acesso negado` quando a escola do registro diverge da escola do usuário (superadmin isento).

## UI Error Mapping

| Erro | UI |
|------|----|
| Catálogo vazio | `EmptyState` no modal + botão “Configurar catálogo” |
| Nenhum tipo de turma | Aviso no bloco de carga + botão Adicionar desabilitado |
| Carga ausente | `toast.error` + foco no bloco de carga |
| Duplicidade | `toast.error` + select mantém o campo para correção |
| Objetivos vazios | Texto “Nenhum objetivo de aprendizagem para este campo e etapa.” + Outras Habilidades habilitado |
| Sem permissão | `EmptyState` com `ShieldAlert` |
| Falha de rede/DB | `toast.error(e.message)` |

## Non-Goals

- Não criar endpoint/route handler.
- Não alterar `getHabilidadesBNCCPorDisciplinaEtapa` para o fluxo de Infantil.
- Não alterar o catálogo global `/bncc/campos-experiencia`.
- Não alterar Diário, Indicadores, Plano de Ensino, Relatórios, Censo ou documentos oficiais.
