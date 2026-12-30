# Contract — Configuração, Agrupamento, Preview/PDF e Reordenação

**Feature**: `069-relatorios-ajustes-campos`  
**Arquivos**: `src/lib/relatorios/tipos.ts`, `validacao.ts`, `consulta-server.ts`, `src/lib/actions/relatorios.ts`, `src/components/documentos/relatorios/*`

## 1. `ConfigRelatorio`

```ts
type ConfigRelatorio = {
  entidade: string
  filtros: FiltroRelatorio[]
  colunas: string[]
  ordenacao: OrdenacaoRelatorio
  agrupamento: string | null
  exibirColunaAgrupamento: boolean // novo; default false em configInicial()
}
```

## 2. Validação (`validarConfigRelatorio`)

| Item | Regra |
|---|---|
| `entidade` | deve existir e coincidir com a entidade da requisição |
| `colunas` | array não vazio (quando `exigirColunas`), sem duplicatas, todos os IDs existentes |
| `ordenacao` | se presente: campo deve existir em `colunas`, existir no catálogo e ser `ordenar: true`; direção `asc`/`desc` |
| `agrupamento` | se presente: campo deve existir no catálogo da entidade e ser `agrupar: true`; **pode não estar em `colunas`** |
| `exibirColunaAgrupamento` | normalizado como `=== true`; não afeta validade |
| filtros | aplicáveis/ignorados como na spec 060; preferência exige todos completos |

Violações retornam `{ ok: false, erro }` com mensagens existentes; agrupamento fora das colunas **não** é erro.

## 3. Resolução e consulta (`consulta-server.ts`)

### `resolverConfigRelatorio`

`ConfigResolvida` ganha:

```ts
exibirColunaAgrupamento: boolean // config.exibirColunaAgrupamento === true
```

`colunas` continua sendo a lista completa de campos selecionados (para formatar todas as linhas e o campo de grupo).

### Seleção de colunas SQL

- `colunasSelecao` continua incluindo `colunas` + `grupo.coluna` (se houver).
- `formatarLinhas` produz `linha[campo.id]` para cada coluna selecionada; **e também** `linha[grupo.id]` (formatado com formato/opções do grupo) quando o grupo não está nas colunas selecionadas.

### `consultarPrevisualizacao` — `colunas` retornadas

```ts
const colunasVisiveis = resolvida.exibirColunaAgrupamento || !resolvida.grupo
  ? resolvida.colunas
  : resolvida.colunas.filter(c => c.id !== resolvida.grupo!.id)
```

- `preview.colunas` = `colunasVisiveis` (campo, rótulo, tipo).
- `preview.linhas`: cada linha contém todas as colunas selecionadas + `linha[grupo.id]` quando houver grupo (mesmo oculto).
- `preview.agrupamento`: `{ campo, rotulo }` como antes.
- `preview.contagensGrupo`: inalterado (contagem global sobre filtro, teto 10.000).
- Caso `colunasVisiveis.length === 0` (somente o campo do grupo selecionado e oculto): `colunas: []`, `linhas` continuam com o valor do grupo para renderização de resumo, `total`/`totalPaginas` inalterados.

### `consultarPaginaExportacao`

- Mesma assinatura e retorno (`linhas`, `total`, `limiteExportacao`, `cortado`).
- `linhas` seguem a mesma estrutura de `formatarLinhas` (incluem valor do grupo mesmo quando oculto).

## 4. Exportação em PDF (`exportar-relatorio-pdf.ts`)

1. Montar `colunasSelecionadas` a partir de `config.colunas` + catálogo; se comprimento 0 → erro "Selecione ao menos uma coluna para gerar o relatório.".
2. Montar `colunasExibidas`:
   ```ts
   const campoAgrupamento = config.agrupamento
     ? entidade.campos.find(c => c.id === config.agrupamento) ?? null
     : null
   const colunasExibidas = campoAgrupamento && !config.exibirColunaAgrupamento
     ? colunasSelecionadas.filter(c => c.campo !== campoAgrupamento.id)
     : colunasSelecionadas
   ```
3. Enviar `colunas: colunasExibidas` ao `RelatorioCustomizadoPdf` junto com `agrupamento` (campo/rotulo) e `linhas`.

### PDF (`relatorio-customizado-pdf.tsx`)

- `grupos = agrupamento ? agruparLinhasPorGrupo(linhas, agrupamento.campo) : null` (usa `linha[campo]`, presente mesmo oculto).
- **Com `colunas.length > 0`**: comportamento atual (cabeçalho fixo + linhas de detalhe; cabeçalho de grupo com `rótulo: valor (N registros)`).
- **Com `colunas.length === 0`** (resumo por grupo): não renderizar cabeçalho de tabela nem `LinhaPdf`; renderizar apenas os blocos de grupo com cabeçalho e contagem. Guardar cálculos de pesos/dimensões para não dividir por zero.
- Giro/retrato e aviso de densidade usam `colunasExibidas.length`.
- Filtros aplicados, timbre, data de emissão, rodapé e paginação inalterados.

## 5. Builder (`relatorios-builder.tsx`) e `OrdenacaoCard`

- `signature`/`requestKey` da pré-visualização incluem `exibirColunaAgrupamento` (mudar o checkbox refaz a consulta e recebe `colunas` filtradas).
- `handleColunasChange(colunas)`:
  - remove `ordenacao` se o campo ordenado saiu de `colunas`;
  - **não** altera `agrupamento` quando o campo de agrupamento sai de `colunas`;
  - mantém `exibirColunaAgrupamento`.
- Trocar de entidade ou cancelar/limpar → `configInicial()` com `exibirColunaAgrupamento: false`.
- Aviso de PDF denso (`> 12 colunas`): usar contagem de colunas exibidas (descontando o campo de agrupamento quando oculto).

### `OrdenacaoCard` (props adicionais)

```ts
type Props = {
  entidade: EntidadePublica | null
  colunas: string[]
  ordenacao: OrdenacaoRelatorio
  agrupamento: string | null
  exibirColunaAgrupamento: boolean
  onChangeOrdenacao: (ordenacao: OrdenacaoRelatorio) => void
  onChangeAgrupamento: (agrupamento: string | null) => void
  onChangeExibirColunaAgrupamento: (valor: boolean) => void
  disabled?: boolean
}
```

- "Ordenar por": opções = campos existentes nas colunas selecionadas (inalterado).
- "Agrupar por": opções = `entidade.campos.filter(c => c.agrupar)` + "Nenhum" (não depende de `colunas`).
- Quando `agrupamento` está definido e há colunas: exibir `Checkbox` + `Label` "Exibir a coluna do agrupamento nos detalhes", marcado = `exibirColunaAgrupamento`, desabilitado se `disabled`.
- Sem colunas selecionadas: continua exibindo orientação e desabilitando os selects (o relatório precisa de ao menos 1 coluna selecionada).
- Textos de apoio explicam que agrupar não exige marcar a coluna e que a exibição no detalhe é opcional.

## 6. Preview (`preview-card.tsx`)

- `preview.colunas` já vem filtrado do servidor.
- `TableHeader`/cabeçalhos só renderizados se `preview.colunas.length > 0`.
- `GrupoLinhas`: `TableCell colSpan={Math.max(1, preview.colunas.length)}`; cabeçalho do grupo com valor + contagem (`contagensMap` global, fallback contagem da página).
- `LinhaTabela` continua iterando `preview.colunas` (não mostra coluna oculta).
- Sem colunas visíveis: renderizar cabeçalho de grupos + contagem, sem linhas de detalhe.
- Demais estados (loading/error/empty/paginação/avisos) inalterados.

## 7. Reordenação em `ColunasCard`

### Interação

- Cada item da lista ordenada possui:
  - alça de arraste (`GripVertical`) com `aria-label="Arrastar {rótulo}"` e `touch-none select-none`;
  - número da posição, rótulo;
  - botões ↑/↓ (`aria-label` "Mover {rótulo} para cima/baixo", desabilitados nos limites/`disabled`);
  - botão X (`aria-label` "Remover coluna {rótulo}", desabilitado em `disabled`).
- Arrastar via Pointer Events:
  - `pointerdown` na alça captura o ponteiro (`setPointerCapture`);
  - `pointermove` calcula o índice de destino usando a posição Y do ponteiro contra os limites dos itens (`refs` dos `<li>`);
  - estado visual: item arrastado com realce/opacidade e indicador de inserção na posição de destino (tokens `primary`);
  - `pointerup` aplica nova ordem (`onChange`) se o destino diferir do índice original; `pointercancel` ou mesmo índice não altera a ordem;
  - durante `disabled` ou exportação, alça/setas/X desabilitados e drag não inicia.
- Reordenar opera sobre a lista de colunas **selecionadas** (ordem exibida em "Ordem das Colunas"), preservando o conjunto selecionado.
- A nova ordem é imediatamente refletida em pré-visualização, PDF e preferências (estado único do builder).

### Acessibilidade

- Fluxo completo por teclado via setas ↑/↓.
- Estados de foco visíveis (`focus-visible:ring` via tokens/shadcn).
- Comunicação de estado não depende só de cor (índice/posição + indicador visual/ícone/borda).
