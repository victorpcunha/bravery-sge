# Contract — Server Actions de Relatórios

Arquivo: `src/lib/actions/relatorios.ts` (`'use server'`, exporta apenas funções `async`; helpers em módulos neutros).

Todas as actions:

1. validam sessão/ator e o recurso `relatorios` com `validarPermissaoEstrita(pessoaId || '', 'relatorios', acao)` (ou `validarPermissoesComEscola` quando precisar de múltiplas permissões);
2. validam o escopo da escola com `validarEscolaDaPessoa(pessoaId, schoolId)`;
3. validam entidade/campos/operadores/valores contra o catálogo no servidor (`src/lib/relatorios/consulta-server.ts`);
4. impõem `school_id = schoolId` em toda consulta às views Preferências: idem, sempre filtrando por `(id, school_id)`;
5. lançam `Error` com mensagem em português, compreensível, sem detalhes internos de SQL.

## 1. Catálogo e permissões

```ts
getCatalogoRelatorios(
  schoolId: string,
  pessoaId?: string | null
): Promise<{
  entidades: EntidadePublica[]
  permissoes: { podeCriar: boolean; podeEditar: boolean; podeExcluir: boolean }
}>
```

- Permissão: `relatorios/visualizar`.
- `entidades`: somente entidades cujos `recursosExigidos` (OR de permissões de visualizar) o ator possui; superadmin recebe todas. Sem `view`/colunas SQL no payload.
- Cada `EntidadePublica`: `id`, `nome`, `descricaoLeiga`, `exemplos`, `grupos` (ordem), `campos` (`id`, `grupo`, `rotulo`, `tipo`, `operadores`, `opcoesEstaticas?`, `coluna`, `filtrar`, `ordenar`, `agrupar`). `permissoes` via `obterPermissoesAtor(pessoaId, ['relatorios'], 'criar'|'editar'|'excluir')`.

## 2. Opções de filtro (dinâmicas)

```ts
getOpcoesFiltroRelatorio(input: {
  schoolId: string
  entidade: string
  campo: string
  filtros: FiltroRelatorio[]          // filtros ativos atuais (para dependências e valores selecionados)
  termo?: string | null                // busca textual opcional (combobox)
  pessoaId?: string | null
}): Promise<OpcaoFiltro[]>             // { valor: string; rotulo: string }
```

- Permissão: `relatorios/visualizar`; entidade permitida ao ator.
- `campo` precisa ser filtrável e ter opções (estáticas ou dinâmicas).
- Opções estáticas: retornadas do catálogo, filtradas por `termo` (case-insensitive, substring) quando informado.
- Opções dinâmicas: consulta à escola (`school_id`), aplicando os filtros ativos de campos dos quais a fonte depende (ex.: `turma` aplica `ano_letivo`, `aluno` aplica `turma` e `ano_letivo`). O servidor valida/ignora filtros inválidos e nunca aceita coluna fora do catálogo.
- `termo` (quando informado): retorna até 100 opções cujo rótulo contenha o termo (case-insensitive) **mais** os valores atualmente selecionados no filtro do mesmo `campo` (para preservar rótulos já escolhidos). Sem `termo`, retorna as primeiras 100 por rótulo + selecionados (se houver mais, a UI usa busca).
- Ordenação: rótulo ascendente (pt-BR/locale; `order` por coluna de rótulo com `nullsFirst: false`).
- Erros: entidade/campo inválidos → `Error('Filtro inválido para a entidade selecionada.')`.

## 3. Pré-visualização

```ts
previsualizarRelatorio(input: {
  schoolId: string
  config: ConfigRelatorio
  pagina: number                       // 1-based
  pessoaId?: string | null
}): Promise<PrevisualizacaoRelatorio>
```

- Permissão: `relatorios/visualizar`; entidade permitida.
- Valida `config` (data-model §6). Regras específicas:
  - Sem colunas selecionadas → retorna/levanta erro de validação específico (`Selecione ao menos uma coluna para visualizar o relatório.`); a UI já impede a chamada.
  - Filtros incompletos/inválidos são **descartados** da consulta e listados em `filtrosIgnorados: string[]` (ids de campos), permitindo à UI sinalizar; filtros válidos são todos combinados com AND.
  - `ordenacao`/`agrupamento` devem referenciar colunas de `config.colunas` (invariantes garantidas na UI e revalidadas no servidor).
- Consulta na view da entidade: `eq('school_id', schoolId)`, filtros, `order` por grupo (se houver) + ordenação (default: nenhuma ordem explícita; manter estável por id da entidade), `range((pagina-1)*20, pagina*20 - 1)`, `count: 'exact'`.
- `total`: contagem exata do recorte filtrado (sem paginação).
- `contagensGrupo`: quando `agrupamento` presente, contagem por valor do grupo sobre todo o recorte filtrado (projeção da coluna de grupo em blocos de 1.000 até 10.000; quando o recorte excede o teto, sinaliza `contagemParcial: true`).
- `linhas`: valores já formatados para exibição (texto), na ordem de `config.colunas`.
- `colunas`: `[{ campo, rotulo, tipo }]` na ordem selecionada.
- `tamanhoPagina = 20`.
- Erros de banco → `Error('Não foi possível carregar a pré-visualização. Tente novamente.')` (log interno do erro real).

```ts
type PrevisualizacaoRelatorio = {
  total: number
  pagina: number
  totalPaginas: number
  tamanhoPagina: number
  colunas: { campo: string; rotulo: string; tipo: TipoCampo }[]
  linhas: Record<string, string>[]
  filtrosIgnorados: string[]
  agrupamento: { campo: string; rotulo: string } | null
  contagensGrupo: { valor: string; rotulo: string; quantidade: number }[] | null
  contagemParcial: boolean
}
```

## 4. Exportação em blocos (PDF)

```ts
getEscolaRelatorio(schoolId: string, pessoaId?: string | null): Promise<IdentidadeEscola>
```

- Permissão: `relatorios/visualizar` + escola. Reutiliza `montarEscola(schoolId)` de `src/lib/actions/documentos.ts`.

```ts
getPaginaExportacaoRelatorio(input: {
  schoolId: string
  config: ConfigRelatorio
  offset: number                       // >= 0
  limite?: number                      // default 1000, máx 1000
  pessoaId?: string | null
}): Promise<{
  linhas: Record<string, string>[]
  total: number
  limiteExportacao: number             // 10000
  cortado: boolean                     // total > 10000
}>
```

- Permissão: `relatorios/visualizar`; entidade permitida; mesma validação/consulta da pré-visualização, sem paginação de 20, com `range(offset, min(offset+limite, 10000) - 1)` e `order` por grupo + ordenação.
- `linhas` formatadas para exibição, na ordem de `config.colunas`.
- O cliente chama em blocos de 1.000 até completar `min(total, 10000)`; se `total > 10000`, o PDF inclui as 10.000 primeiras linhas + aviso de corte.

## 5. Preferências de Relatórios

```ts
listarPreferenciasRelatorio(schoolId: string, pessoaId?: string | null): Promise<PreferenciaRelatorioDTO[]>
```
- Permissão: `relatorios/visualizar`. Lista todas as preferências da escola (`eq school_id`), com nome do autor/último atualizador (join `people`), ordenadas por `lower(nome)`.

```ts
salvarPreferenciaRelatorio(input: {
  schoolId: string
  nome: string
  config: ConfigRelatorio
  pessoaId?: string | null
}): Promise<PreferenciaRelatorioDTO>
```
- Permissão: `relatorios/criar` + escola.
- Valida nome (trim, 1–120) e `config` completo (somente filtros completos); conflito de nome na escola → `Error('Já existe uma preferência com este nome nesta escola.')`.
- Insere `criado_por = atorId`, `atualizado_por = atorId`; audita `criar` (`Documentos — Relatórios` / `relatorios_preferencias`).

```ts
atualizarPreferenciaRelatorio(input: {
  id: string
  schoolId: string
  nome: string
  config: ConfigRelatorio
  pessoaId?: string | null
}): Promise<PreferenciaRelatorioDTO>
```
- Permissão: `relatorios/editar` + escola; busca por `(id, school_id)` (não encontrada → `Error('Preferência não encontrada nesta escola.')`).
- Valida nome/config; conflito de nome com outra preferência → erro de duplicidade; atualiza `atualizado_por`, `updated_at`; audita `editar` com anterior/novo.

```ts
excluirPreferenciaRelatorio(input: {
  id: string
  schoolId: string
  pessoaId?: string | null
}): Promise<void>
```
- Permissão: `relatorios/excluir` + escola; busca por `(id, school_id)`; exclui; audita `excluir` com snapshot anterior.

## 6. Códigos de erro de domínio (mensagens)

| Situação | Mensagem |
|---|---|
| Sem permissão | `Acesso negado: permissão insuficiente` (padrão `validarPermissaoEstrita`) |
| Escola inválida | `Acesso negado a esta unidade escolar` (padrão `SessaoError`) |
| Entidade não permitida | `Entidade de relatório indisponível.` |
| Sem colunas | `Selecione ao menos uma coluna para gerar o relatório.` |
| Filtro inválido | `Filtro inválido para a entidade selecionada.` |
| Nome vazio | `Informe um nome para a preferência.` |
| Nome duplicado | `Já existe uma preferência com este nome nesta escola.` |
| Preferência inexistente/outra escola | `Preferência não encontrada nesta escola.` |
| Falha na consulta | `Não foi possível carregar o relatório. Tente novamente.` |
