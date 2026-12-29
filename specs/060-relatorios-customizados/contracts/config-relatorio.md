# Contract — Configuração, Filtros e UI do Construtor

## 1. Estado da tela (`RelatoriosBuilder`)

```ts
type ModoRelatorio = 'novo' | 'usar' | 'editar'

type EstadoBuilder = {
  modo: ModoRelatorio
  preferenciaId: string | null        // preenchido em 'usar' e 'editar'
  preferenciaNome: string | null      // nome original em 'usar'/'editar'
  rascunhoNome: string                // usado no modo 'editar' (renomear)
  config: ConfigRelatorio
}
```

- **Novo**: estado inicial `{ entidade: '', filtros: [], colunas: [], ordenacao: null, agrupamento: null }`.
- **Usar** (preferência salva): copia `config` para o estado de trabalho; `modo='usar'`; qualquer alteração afeta só o rascunho. "Salvar Preferência" abre o modal de nova preferência (nome novo, nunca sobrescreve).
- **Editar** (preferência salva): copia `config`, `modo='editar'`; o rodapé troca "Salvar Preferência" por "Atualizar preferência" e o nome pode ser editado (campo no card de preferências ou no modal de atualização). Cancelar descarta alterações e mantém a preferência original.
- Após salvar como nova (`modo='usar'` ou `'novo'`): preferências são recarregadas; o estado de trabalho permanece (não carrega a nova automaticamente) e um toast confirma.
- Após atualizar (`modo='editar'`): sai do modo edição para `'usar'` com a preferência atualizada e recarrega a lista.
- Trocar de entidade: limpa filtros, colunas, ordenação, agrupamento, pré-visualização e `filtrosIgnorados`.

## 2. Filtros

### 2.1 Matriz de operadores

| Operador | Rótulo | Tipos | Valor exigido | Semântica |
|---|---|---|---|---|
| `igual` | Igual a | texto, numero, data, booleano, enum, referencia | 1 valor | igualdade |
| `diferente` | Diferente de | idem | 1 valor | desigualdade (nulos satisfeitos apenas via operadores de vazio) |
| `maior` | Maior que | numero, data | 1 valor | `>` |
| `maior_ou_igual` | Maior ou igual a | numero, data | 1 valor | `>=` |
| `menor` | Menor que | numero, data | 1 valor | `<` |
| `menor_ou_igual` | Menor ou igual a | numero, data | 1 valor | `<=` |
| `entre` | Entre | numero, data | 2 valores (`valor`, `valorAte`) | intervalo inclusivo; rejeita início > fim |
| `dentro` | Dentro de (está em uma lista) | enum, referencia | lista não vazia | `IN` — o valor está em qualquer item selecionado |
| `esta_vazio` | Está vazio | todos com opção de vazio | nenhum | campo nulo/vazio |
| `nao_esta_vazio` | Não está vazio | idem | nenhum | campo preenchido |
| `contem` | Contém | texto | 1 valor | busca parcial literal (case-insensitive) |

- O operador default ao adicionar filtro: `igual` (ou `contem` para texto? **decisão**: `igual` para todos, com `contem` disponível na lista).
- Controles de valor:
  - `referencia`/`enum`: Select/Combobox com busca (opções dinâmicas ou estáticas), multi-seleção com pills/busca quando `dentro`;
  - `data`: `DatePicker` oficial (valor ISO `YYYY-MM-DD`; `entre` usa dois DatePickers);
  - `numero`: Input numérico com teclado decimal (texto normalizado para número no servidor);
  - `booleano`: Select Sim/Não;
  - `texto`: Input;
  - `esta_vazio`/`nao_esta_vazio`: controle de valor oculto.
- Filtro incompleto: exibido com indicação visual (ex.: borda/aviso) e **não aplicado** na pré-visualização nem no PDF; não bloqueia os demais filtros válidos. Salvar preferência exige que todos estejam completos (mensagem indica o filtro pendente).
- Campo `entre` com início > fim ou valor não numérico/data inválida: mensagem inline no próprio filtro; não aplicado.
- Adicionar/remover filtro: botão "Adicionar filtro" (múltiplos permitidos) e ação de remover por linha; ao remover, filtros dependentes que dependiam dele são recarregados (valores inválidos limpos).

### 2.2 Dependências e limpeza

Mapa de dependências do pacote (ids de campo da entidade quando existirem):

| Campo | Fonte de opções | Depende de |
|---|---|---|
| `ano_letivo` (`ano_letivo_id`) | anos letivos da escola | — |
| `turma` (`turma_id`) | turmas ativas/inativas? todas da escola no recorte | `ano_letivo`, `aluno` |
| `aluno` (`aluno_id`) | alunos da escola no recorte | `ano_letivo`, `turma` |
| `etapa` (`etapa_id`) | etapas da escola (por ano quando houver) | `ano_letivo` |
| `funcao` (`funcao_id`) | funções profissionais da escola | — |
| `responsavel` (`responsavel_id`) | responsáveis vinculados a alunos da escola | `aluno`, `turma`, `ano_letivo` |
| `profissional` (`profissional_id`/registrador) | profissionais da escola | — |
| `situacao` (matrícula/mensalidade), `tipo` (ocorrência), `sexo`, `cor_raca`, `regime`, `situacao_vínculo`, `forma_ingresso`, `turno` | enum estático no catálogo | — |

- Ao alterar/remover um filtro `X`: para cada filtro ativo cujo campo declara `X` em `dependeDe`, o valor é **limpo imediatamente**; as opções do campo são recarregadas; se o valor ainda existir, permanece; se não, é removido e exibido aviso discreto (`A seleção anterior de "Turma" não está mais disponível.`).
- Ao carregar preferência (Usar/Editar): carregar opções dos filtros ativos com os valores selecionados; valores inexistentes são limpos e listados em banner (`Alguns filtros foram limpos porque as opções não estão mais disponíveis: Turma.`) para revisão antes de exportar.
- Cache no cliente por `(entidade, campo, assinatura das dependências, termo)` com invalidação quando dependências mudam; requisições por campo com guarda de corrida (última vence).

## 3. Colunas, ordem, ordenação e agrupamento

- Seleção: checkboxes agrupados por `grupo` (ordem do catálogo), com contador por grupo opcional.
- `config.colunas`: array ordenado. Marcar adiciona ao final; desmarcar remove. O subcard "Ordem das Colunas" lista apenas as selecionadas, com rótulo e botões acessíveis "Mover para cima"/"Mover para baixo"/"Remover" (`aria-label`). Reordenar não altera o conjunto marcado.
- `ordenacao`: Select "Ordenar por" com placeholder "Nenhuma" + colunas selecionadas; Select/segmento "Crescente"/"Decrescente" (default Crescente). Se a coluna removida era a ordenada → `ordenacao = null`.
- `agrupamento`: Select "Agrupar por" com "Nenhum" + colunas selecionadas. Se a coluna removida era a agrupada → `agrupamento = null`.
- Sem colunas: pré-visualização e exports desabilitados com orientação "Selecione ao menos uma coluna".

## 4. Pré-visualização

- Gatilho: `useEffect` com debounce 400 ms sobre `(entidade, filtrosAplicaveis, colunas, ordenacao, agrupamento, pagina)`; `requestSeq` incrementado a cada chamada; resposta só aplicada se a sequência for a atual.
- Página resetada para 1 quando qualquer componente de `config` (exceto página) muda.
- Exibição: tabela com cabeçalhos na ordem das colunas, linhas formatadas, bloco de grupo (`colspan` com rótulo + quantidade) quando `agrupamento` definido, `<Pagination>` (20/pág), contador total.
- Estados:
  - sem entidade: orientação "Selecione o tipo de relatório (entidade) para começar";
  - sem colunas: "Selecione ao menos uma coluna em Colunas e Ordenação";
  - carregando: skeleton apenas no card de pré-visualização (nas mudanças com dados anteriores, manter dados com opacidade/indicador discreto para evitar flicker);
  - erro: `EmptyState`/alerta com botão "Tentar novamente" mantendo a configuração;
  - `total = 0`: mensagem de que nenhum registro corresponde aos filtros (distinta de preferências vazias);
  - `filtrosIgnorados.length > 0`: aviso listando os filtros incompletos ignorados.
- Excesso de colunas: aviso (não bloqueante) quando `colunas.length > 12`: "O PDF ficará denso com mais de 12 colunas."

## 5. Modais e rodapé

- **Rodapé sticky** (fixo na base da área de rolagem do painel; `sticky bottom-0` com `bg-card`/borda superior, respeitando o container da aba): botões **Exportar PDF** (primário), **Salvar Preferência** (outline/secundário; vira **Atualizar preferência** em `modo='editar'`), **Cancelar** (ghost/outline).
- `Exportar PDF`: disabled se `colunas.length === 0` ou `exportando`; em `modo='editar'` permite exportar o rascunho atual (não salvo).
- `Salvar Preferência` (novo/usar): abre `SalvarPreferenciaDialog` com campo Nome obrigatório (max 120), ações "Cancelar" e "Salvar Preferência"; erro de validação inline (vazio/duplicado); estado salvando; ao confirmar, cria nova preferência.
- `Atualizar preferência` (editar): abre modal com Nome (pré-preenchido com o nome original, editável) e "Atualizar preferência"/"Cancelar"; persiste na preferência existente.
- `Cancelar`: abre `CancelarRelatorioDialog` (`ConfirmDialog` ou Dialog oficial) com botões **Voltar** e **Cancelar**:
  - em `modo='novo'`: texto "Os campos do relatório serão limpos e o relatório em construção será descartado."
  - em `modo='usar'`: texto "Os campos do relatório serão limpos. A preferência salva **não** será excluída nem alterada e continuará disponível no card de preferências."
  - em `modo='editar'`: texto "As alterações não salvas serão descartadas. A preferência salva permanecerá como estava."
  - Voltar: fecha modal, mantém estado. Cancelar: reseta para estado inicial (`modo='novo'`) e limpa pré-visualização.
- **Excluir preferência**: `ConfirmDialog` destrutivo com nome da preferência; confirmação exclui e recarrega a lista; se a preferência excluída era a carregada, limpa o estado do builder.

## 6. Segurança na UI

- Aba Relatórios continua condicionada a `relatorios` visualizar (página/tabs atuais).
- Botões Salvar/Editar/Excluir de preferências aparecem conforme `permissoes` retornadas por `getCatalogoRelatorios` (servidor continua autoritativo).
- Entidade Mensalidades só aparece se o catálogo público a incluir; qualquer tentativa direta é recusada no servidor.
- Superadmin sem unidade selecionada mantém o `EmptyState` existente "Selecione uma unidade escolar"; ao trocar de escola, recarregar catálogo, preferências e limpar estado do builder.
