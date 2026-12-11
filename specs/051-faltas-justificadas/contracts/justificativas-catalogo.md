# Contract: Catálogo de Justificativas de Falta

**Módulo**: `src/lib/actions/justificativas-falta.ts`
**Recurso**: `configuracoes.justificativas-falta`
**Tela**: `/configuracoes/justificativas-falta`

## Tipos

```ts
export type JustificativaFalta = {
  id: string
  descricao: string
  abona_falta: boolean
  ativo: boolean
  created_at: string
  updated_at: string
}

export type FiltrosJustificativas = {
  tipo?: 'todas' | 'abonadas' | 'nao_abonadas'   // default: todas
  situacao?: 'todas' | 'ativas' | 'inativas'    // default: todas
}

export type JustificativaAtiva = {
  id: string
  descricao: string
  abona_falta: boolean
}
```

## `listarJustificativasFalta(schoolId, filtros, pessoaId?)`

- **Permissão**: `visualizar`.
- **Escopo**: `school_id = schoolId`; exige `schoolId` (superadmin escolhe).
- **Retorno**: `JustificativaFalta[]` ordenado por `descricao` (localeCompare pt-BR), incluindo ativas e inativas.
- **Filtros**: aplicados em conjunto; `tipo` filtra `abona_falta`; `situacao` filtra `ativo`.
- **Erros**: `Acesso negado: permissão insuficiente`; `Escola não informada`.

## `listarJustificativasAtivas(schoolId, pessoaId?)`

- **Permissão**: `visualizar` em **qualquer** um de:
  - `configuracoes.justificativas-falta`
  - `gestao-pedagogica.diario-classe.frequencia`
  - `gestao-academica.faltas-justificadas`
- **Retorno**: `JustificativaAtiva[]` com `ativo = true`, ordenado por descrição.
- **Uso**: modal do Diário, modal de período e filtros.

## `criarJustificativaFalta(input, pessoaId?)`

```ts
input: { schoolId: string; descricao: string; abona_falta: boolean; ativo?: boolean }
```

- **Permissão**: `criar`.
- **Validação**: descrição com `trim()` não vazia (máx. 500 caracteres); `schoolId` obrigatório.
- **Persistência**: insert com `created_by/updated_by = pessoaId`.
- **Auditoria**: `criar`, módulo `Configurações — Justificativas de Falta`, entidade `academico_justificativas_falta`, diff completo.
- **Retorno**: `JustificativaFalta`.
- **Erros**: `Informe a descrição da justificativa`, `Acesso negado: permissão insuficiente`.

## `atualizarJustificativaFalta(input, pessoaId?)`

```ts
input: { id: string; descricao: string; abona_falta: boolean; ativo: boolean }
```

- **Permissão**: `editar`.
- **Escopo**: justificativa deve pertencer à escola do operador (verificada pela pessoa; superadmin livre).
- **Validação**: descrição obrigatória.
- **Regra de abono**: apenas grava o novo valor; **não** atualiza lançamentos existentes (o tratamento é copiado por linha).
- **Auditoria**: `editar` com diff campo a campo; quando `abona_falta` muda, o diff registra a transição.
- **Retorno**: `JustificativaFalta`.
- **Erros**: `Justificativa não encontrada`, `Informe a descrição da justificativa`.

## `inativarJustificativaFalta(id, pessoaId?)`

- **Permissão**: `editar`.
- **Ação**: `ativo = false`; nenhum lançamento é alterado.
- **Auditoria**: `editar` com `{ ativo: true → false }`.
- **Retorno**: `{ success: true }`.

## `reativarJustificativaFalta(id, pessoaId?)`

- **Permissão**: `editar`.
- **Ação**: `ativo = true`.
- **Auditoria**: `editar`.
- **Retorno**: `{ success: true }`.

## Regras de interface (contrato de apresentação)

- `Nova Justificativa` no topo direito do card, visível com `criar`.
- Editar/Inativar por linha, visíveis com `editar`; inativar some quando já inativo (substituído por “Reativar” no modal de edição).
- Modal: Descrição (obrigatória), “Abona falta” e “Ativa” como `ClickablePill` com os textos informativos da spec; botões Cancelar / Salvar / Salvar e continuar.
- “Salvar e continuar” mantém o modal aberto, limpa a descrição e preserva abono/situação.
- Alterar o abono na edição exige `ConfirmDialog` avisando que a mudança vale apenas para lançamentos posteriores.
- Tabela em `≥md` com Descrição, Tipo (`StatusBadge` success/warning), Situação (`StatusBadge`), Ações; cartões em `<md`.
- Paginação client-side de 10 itens; contador “Mostrando X a Y de Z”.
- Vazio: sem cadastros → “Cadastre a primeira justificativa”; filtro sem resultado → “Nenhuma justificativa para os filtros”.
