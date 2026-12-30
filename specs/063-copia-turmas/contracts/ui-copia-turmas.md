# Contract: Interface da Cópia de Turmas

**Tela**: `/gestao-turmas/turmas` (`src/app/(app)/gestao-turmas/turmas/page.tsx`)
**Componentes novos**: `src/components/turmas/`
**Referência visual**: modal de Nova Turma (`TurmaForm`) e padrões oficiais de Dialog/AlertDialog, `ClickablePill`, `EmptyState`, `StatusBadge` e tokens Atlas v6.

## 1. Integração na tela de Turmas

### 1.1 Permissão e contexto

Na página, estender o uso de permissões:

```ts
const { pessoaId, pode, isSetup } = usePermissoes(schoolId)
const podeCopiar = pode.criar('gestao-turmas.turmas') && !isSetup && Boolean(pessoaId)
```

- `podeCopiar = false` → o botão **não é renderizado** (FR-002).
- Superadmin tem `pode.criar = true` e `pessoaId` preenchido — vê o botão.
- Contexto de escola passado ao fluxo: `effectiveSchoolId` (`selectedSchoolId || schoolId`) e a flag `visaoAgregada = isSuperAdmin && !selectedSchoolId`.
  - Usuário comum: opera a própria escola.
  - Superadmin com Unidade Escolar selecionada: opera aquela escola.
  - Superadmin em "Todas as escolas" (`visaoAgregada`): o clique exibe o alerta de orientação (§2.1) e não chama action.

### 1.2 Posicionamento do botão

O botão "Copiar Turmas" aparece **ao lado de "Nova Turma"** (FR-001), em `variant="outline"`, `size="sm"`, ícone `Copy` (`lucide-react`), nos dois pontos onde "Nova Turma" existe:

1. **Ações da `PageSection` da listagem** (`actions`), como grupo flex:
   ```tsx
   <div className="flex flex-wrap items-center justify-end gap-2">
     {refreshing && <Loader2 ... />}
     {podeCopiar && <CopiaTurmasButton ... />}
     <Button onClick={handleOpenNew} size="sm">
       <Plus className="mr-2 h-4 w-4" /> Nova Turma
     </Button>
   </div>
   ```
2. **Estado vazio da listagem** (`EmptyState.action`): grupo flex com quebra:
   ```tsx
   <div className="flex flex-col sm:flex-row items-center justify-center gap-2">
     {podeCopiar && <CopiaTurmasButton ... />}
     <Button onClick={handleOpenNew}>...</Button>
   </div>
   ```
- "Nova Turma" permanece a ação primária (variante default); "Copiar Turmas" é secundária (outline) — PE-103.
- No clique, o botão pode indicar verificação em andamento (`disabled`, ícone `Loader2` girando) enquanto `verificarPreRequisitosCopiaTurmas` executa; evita duplo clique.

### 1.3 Callback de conclusão

`onCompleted` → `void recarregar()` do `useListagem` da página. Chamado ao fechar o resultado (ou fechar o modal após operação concluída), para que a listagem reflita as turmas criadas no ano ativo.

### 1.4 Props do orquestrador

```ts
type CopiaTurmasButtonProps = {
  schoolId: string | null
  pessoaId: string | null
  visaoAgregada: boolean
  onCompleted: () => void
}
```

---

## 2. Máquina de estados do fluxo (`CopiaTurmasButton` / `CopiaTurmasDialog`)

Estados:

```ts
type EtapaCopia =
  | 'ocioso'
  | 'alerta_prerequisito'   // não há ano encerrado e/ou ativo
  | 'alerta_continuar'      // pré-requisitos ok; botão Continuar abre o modal
  | 'modal'                 // configuração da cópia
  | 'confirmacao'           // ConfirmDialog sobre o modal
  | 'processando'           // chamada copiarTurmas em andamento
  | 'resultado'             // resultado final
  | 'erro_operacao'         // falha global da execução
```

### 2.1 Clique no botão "Copiar Turmas"

1. Se `visaoAgregada` ou `schoolId` nulo: abrir diálogo informativo:
   - Título: "Copiar Turmas"
   - Texto: `MENSAGEM_SELECIONAR_UNIDADE` ("Selecione uma Unidade Escolar específica para copiar turmas.")
   - Ação: "Entendi" (fecha; nenhuma alteração).
2. Caso contrário, chamar `verificarPreRequisitosCopiaTurmas(schoolId, pessoaId)`.
   - Erro de permissão/sessão → `toast.error(e.message)` e permanecer em `ocioso`.
   - `podeCopiar === false` → `alerta_prerequisito`:
     - Título: "Não é possível copiar turmas"
     - Texto: `MENSAGEM_PREREQUISITO_COPIA` ("Para copiar turmas, é necessário haver um ano letivo encerrado e outro ativo na escola.")
     - Ação única: "Entendi" (ou fechar). **O modal de cópia não é aberto** (FR-004).
   - `podeCopiar === true` → `alerta_continuar`:
     - Título: "Copiar Turmas"
     - Texto: informar que as turmas do ano letivo encerrado serão copiadas para o ano letivo ativo (ex.: `As turmas de um ano letivo encerrado serão copiadas para o ano letivo ativo ${anoAtivo.descricao}. Deseja continuar?`)
     - Ações: "Cancelar" (outline; fecha sem abrir o modal) e "Continuar" (default).
     - "Continuar" → estado `modal`, passando `anosEncerrados` e `anoAtivo` já obtidos (sem nova chamada).

### 2.2 Modal de Cópia de Turmas

`DialogContent`: `max-w-3xl max-h-[90vh] flex flex-col p-0 gap-0` (mesmo padrão do modal de Nova Turma, `max-w-4xl`).

- **`DialogHeader`** (`shrink-0 px-6 pt-6 pb-0`):
  - `DialogTitle`: "Copiar Turmas" (`font-display text-[20px] font-semibold`).
  - `DialogDescription`: "Selecione o ano letivo encerrado e as opções para copiar as turmas para o ano letivo ativo."
- **Corpo** (`flex-1 overflow-y-auto px-6 py-4 space-y-4`), com quatro blocos:
  1. **Card Identificação** (`rounded-lg border border-border bg-card p-4 space-y-3`, título `text-[16px] font-semibold`):
     - Grid `grid-cols-1 sm:grid-cols-2 gap-4`.
     - **Ano letivo encerrado** (`<Label htmlFor="copia-ano-origem">` + `<Select>`): obrigatório, seleção única, opções = `anosEncerrados` (somente `status = 'encerrado'` da escola), exibindo `descricao`. Valor inicial = `anosEncerrados[0].id` (mais recente).
     - **Próximo ano letivo** (`<Label htmlFor="copia-ano-destino">` + `<Input disabled readOnly>`): preenchido com `anoAtivo.descricao`, não editável; `aria-label="Próximo ano letivo (fixo)"`; campo obrigatório.
  2. **Card Opções de cópia** (mesmo estilo de card, título "Opções de cópia"):
     - Duas pills independentes em container `flex flex-wrap gap-2`, usando `ClickablePill`:
       - `Copiar Disciplinas` — estado inicial `true`; alterna entre marcada/desmarcada; `active` vinculado ao estado; `onClick` apenas alterna a própria pill (FR-010).
       - `Copiar Profissionais` — estado inicial `true`; independente da anterior (FR-011).
     - `ClickablePill` já expõe `aria-pressed` e mostra `Check` no estado ativo (PE-904). Aplicar `className="min-h-[44px] sm:min-h-[36px]"` para área de toque no mobile.
     - Textos de apoio discretos opcionais abaixo das pills (`text-[13px] text-muted-foreground`): ex. "Copia as disciplinas das turmas de origem que existirem na matriz curricular do novo ano." e "Copia os profissionais com vínculo ativo no encerramento do ano de origem, com as disciplinas copiadas."
  3. **Informativo obrigatório** (em destaque, antes ou dentro do card Turmas):
     - Container `flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-[14px] text-foreground`, ícone `TriangleAlert` (`text-warning shrink-0 mt-0.5`), texto exato `MENSAGEM_INFORMATIVO_MATRICULAS`:
       > "As matrículas dos alunos não são copiadas. Para rematricular os alunos no novo ano letivo, utilize a tela de Rematrículas."
     - `role="note"` (ou `aria-label="Aviso sobre matrículas"`).
  4. **Card Turmas** (mesmo estilo de card):
     - Cabeçalho: título "Turmas" + contador à direita "Total: N turma(s) a copiar" (`tabular-nums`, `aria-live="polite"`), atualizado a cada remoção; botão discreto "Restaurar lista" (`variant="ghost"`, `size="sm"`) visível quando houver turmas removidas.
     - Carregamento das turmas ao abrir o modal e ao trocar o ano de origem (`listarTurmasCopia`): skeleton padrão (`h-10 bg-muted rounded-lg animate-pulse` × 3).
     - Erro ao carregar: mensagem `role="alert"` + botão "Tentar novamente".
     - Lista (`<ul className="divide-y divide-border rounded-md border border-border">`), um item por turma:
       - `li`: `flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between`.
       - Nome: `text-[15px] font-semibold text-foreground break-words`.
       - Metadados (linha única com quebra): etapa (`etapaNome ?? 'Sem etapa'`), turnos (`turnos.join(', ')`) e tipos (`tiposTurma.join(', ')`), `text-[13px] text-muted-foreground flex flex-wrap gap-x-2 gap-y-1`.
       - Ação "Remover": `<Button variant="ghost" size="sm" className="text-destructive min-h-[44px] sm:min-h-[36px]">` com ícone `Trash2` + texto "Remover" (`aria-label="Remover {nome} da cópia"`). Remove apenas da lista local (`removidas`), atualiza o total e **não** chama o servidor nem altera o ano de origem (FR-014).
     - Troca do ano de origem: limpa `removidas`, recarrega a lista via action e mantém opções marcadas.
     - Estados vazios (via `EmptyState`):
       - ano sem turmas: "Nenhuma turma neste ano letivo" / "Selecione outro ano letivo encerrado ou cadastre as turmas no ano de origem.";
       - todas removidas: "Nenhuma turma selecionada para cópia" / "Restaure a lista ou selecione outro ano letivo encerrado.".
- **Rodapé** (`shrink-0 border-t border-border px-6 py-3 bg-muted/30 flex flex-col-reverse sm:flex-row sm:justify-end gap-2`):
  - "Cancelar" (`variant="outline"`, fecha o modal sem alterações — FR-017).
  - "Copiar Turmas" (`default`; `disabled` quando não há turmas selecionadas, enquanto carrega turmas ou enquanto processa). Ao clicar → estado `confirmacao`.

### 2.3 Confirmação

`ConfirmDialog` sobre o modal (`open = etapa === 'confirmacao'`):

- `title`: "Copiar Turmas"
- `description`: `montarPerguntaConfirmacao(totalSelecionadas, anoAtivo.descricao)` — texto exato:
  > "Deseja continuar com a cópia de X turmas para o ano letivo [ano ativo]?"
- `confirmLabel`: "Confirmar"; `cancelLabel`: "Cancelar"; `variant="warning"`.
- **Cancelar**: fecha apenas a confirmação, volta a `modal` sem qualquer alteração e sem chamada ao servidor (FR-018).
- **Confirmar**: chama `copiarTurmas({ schoolId, anoLetivoOrigemId, anoLetivoDestinoId, turmaIds: turmas não removidas na ordem da lista, copiarDisciplinas, copiarProfissionais, pessoaId })`.
  - Durante a chamada, `ConfirmDialog` em `loading` e, em seguida, o modal entra em `processando` (fechando a confirmação).
  - Sucesso → `resultado` (com o retorno da action).
  - `Error` → `erro_operacao` com `message`.

### 2.4 Processando

Conteúdo do modal substituído (título permanece "Copiar Turmas"):

- Spinner (`Loader2` animado) + texto `Copiando turmas para o ano letivo ${anoAtivo.descricao}...` em container `role="status" aria-live="polite"`, centralizado, `py-10`.
- Texto secundário: "Aguarde enquanto as turmas são criadas. Não feche esta janela."
- Fechar por botão, Esc ou clique no overlay é **bloqueado** (`onOpenChange` ignora quando `etapa === 'processando'`; `onEscapeKeyDown`/`onInteractOutside` com `preventDefault`).
- Botão "Copiar Turmas" não existe nesse estado (impossível duplo envio).

### 2.5 Erro da operação

- Caixa `role="alert"` com ícone `AlertCircle` (`text-destructive`), título "Não foi possível concluir a cópia" e a mensagem retornada.
- Rodapé: "Fechar" (outline; fecha o modal sem chamar `onCompleted` — nada foi criado se a falha foi global) e "Tentar novamente" (default; volta a chamar `copiarTurmas` com a mesma seleção/opções; turmas já criadas em tentativa anterior aparecem como "já copiada", sem duplicar).

### 2.6 Resultado final

Conteúdo do modal:

- Título: "Resultado da Cópia de Turmas"; descrição: `Cópia de ${anoOrigem.descricao} para ${anoDestino.descricao}` + opções marcadas.
- **Resumo** (`grid grid-cols-1 sm:grid-cols-2 gap-3`):
  - Bloco "Turmas copiadas": número `totalCopiadas` em `text-[28px] font-bold leading-none tabular-nums` + rótulo `text-[13px] text-muted-foreground`; ícone `CheckCircle2` (`text-primary`/success conforme tokens).
  - Bloco "Turmas não copiadas": número `totalNaoCopiadas` idem + ícone `AlertTriangle` (`text-warning`).
- **Seção "Turmas não copiadas"**:
  - Vazia → texto "Nenhuma turma não copiada." (`text-[14px] text-muted-foreground`).
  - Lista `<ul className="space-y-2">`: item em `rounded-md border border-border bg-card p-3`: nome (`text-[15px] font-semibold break-words`) + motivo (`text-[13px] text-muted-foreground` com `rotuloMotivoNaoCopia` e `detalhe` quando houver; pode usar `StatusBadge status="warning"` para o motivo).
- **Seção "Disciplinas não copiadas"**:
  - Vazia → texto "Nenhuma disciplina não copiada.".
  - Lista `<ul className="space-y-2">`: item nome da disciplina + "Turma: {turmaNome}" + motivo (`rotuloMotivoDisciplina`), tudo com quebra de linha (`break-words`).
- **Rodapé**: "Fechar" (default). Fechar (botão, Esc ou overlay) chama `onCompleted()` e fecha o fluxo.
- Os blocos aparecem sempre, mesmo com valores zerados (FR-036).
- Sem tabelas: listas em cartões/linhas flexíveis para não gerar rolagem horizontal em 320 px.

## 3. Textos canônicos

| Elemento | Texto |
|----------|-------|
| Botão na tela | `Copiar Turmas` |
| Título do modal | `Copiar Turmas` |
| Label origem | `Ano letivo encerrado` |
| Label destino | `Próximo ano letivo` |
| Pill 1 | `Copiar Disciplinas` |
| Pill 2 | `Copiar Profissionais` |
| Informativo | `As matrículas dos alunos não são copiadas. Para rematricular os alunos no novo ano letivo, utilize a tela de Rematrículas.` |
| Contador | `Total: {N} turma(s) a copiar` |
| Ação por turma | `Remover` |
| Rodapé do modal | `Cancelar` · `Copiar Turmas` |
| Alerta sem pré-requisito | Título `Não é possível copiar turmas` + `Para copiar turmas, é necessário haver um ano letivo encerrado e outro ativo na escola.` + `Entendi` |
| Alerta continuar | Título `Copiar Turmas` + orientação + `Cancelar` · `Continuar` |
| Confirmação | `Deseja continuar com a cópia de X turmas para o ano letivo [ano ativo]?` + `Cancelar` · `Confirmar` |
| Resultado vazio | `Nenhuma turma não copiada.` / `Nenhuma disciplina não copiada.` |

## 4. Responsividade e acessibilidade

- **Larguras de 320 px a desktop**: modal com `max-w-3xl` (ocupa a viewport no mobile com margens padrão do Dialog); grid de identificação e resumo em 1 coluna abaixo de `sm`; pills com `flex-wrap`; itens de lista empilhados (`flex-col sm:flex-row`); botões do rodapé empilhados (`flex-col-reverse`) com largura total no mobile (`w-full sm:w-auto`); nenhuma tabela/`min-w` no fluxo → **zero rolagem horizontal**.
- **Alturas**: corpo `overflow-y-auto` com rodapé fixo dentro do Dialog (`shrink-0`); listas longas (turmas, não copiadas, disciplinas) rolam apenas no corpo.
- **Toque**: pills, "Remover", "Restaurar lista" e botões do rodapé com `min-h-[44px]` no mobile (≥ 36–44 px); `sm:min-h-[36px]`.
- **Teclado**: Dialog/AlertDialog do shadcn gerenciam foco, Esc e ordem de tabulação; foco retorna ao botão "Copiar Turmas" ao fechar; pills são `<button type="button">` via `ClickablePill` com `aria-pressed`.
- **Leitores de tela**: `DialogTitle`/`DialogDescription` em todos os diálogos; contador com `aria-live="polite"`; processamento com `role="status"`; erros com `role="alert"`; botão "Remover" com `aria-label` incluindo o nome da turma; pills mantêm o rótulo textual visível junto do `Check` (estado não depende só de cor).
- **Dark mode**: somente tokens (`bg-card`, `bg-muted`, `bg-muted/30`, `border-border`, `text-foreground`, `text-muted-foreground`, `bg-warning/10`, `border-warning/40`, `text-warning`, `text-destructive`, `bg-primary/10`, `text-primary`). Zero cores hex, `bg-white`, `text-gray-*` ou `border-slate-*`.
- **Componentes oficiais**: `Dialog`, `ConfirmDialog`/`AlertDialog`, `Select`, `Input`, `Label`, `Button`, `ClickablePill`, `EmptyState`, `StatusBadge`; ícones `lucide-react`; toasts via `sonner` para erros de verificação.
- **Tipografia**: títulos de seção do modal `text-[16px] font-semibold`; corpo/descrições `text-[15px]` ou `text-[14px]`; apoio `text-[13px]`; numerais sempre `tabular-nums`.

## 5. Estrutura de componentes sugerida

```text
src/components/turmas/
├── copia-turmas-button.tsx       # botão + verificação + alertas + orquestração do fluxo
├── copia-turmas-dialog.tsx       # modal (config, processando, erro, resultado) + confirmação
├── copia-turmas-turmas-card.tsx  # card Turmas: lista, total, remover/restaurar, vazio/erro/skeleton
└── copia-turmas-resultado.tsx    # resumo + não copiadas + disciplinas não copiadas
```

- `CopiaTurmasButton` mantém o estado do fluxo e chama as actions; renderiza os alertas (`Dialog`/`AlertDialog`) e delega o modal para `CopiaTurmasDialog`.
- `CopiaTurmasDialog` é controlado (`open`, etapa, dados) e recebe callbacks.
- `CopiaTurmasTurmasCard` recebe `turmas`, `carregando`, `erro`, `removidas`, `onRemover`, `onRestaurar`, `onTentarNovamente` e é puramente apresentacional.
- `CopiaTurmasResultado` recebe `resultado` e é puramente apresentacional.
- Nenhum dos componentes busca dados diretamente; toda chamada de servidor fica no orquestrador.

## 6. Critérios de aceite visuais/funcionais cobertos

- Botão ao lado de Nova Turma, oculto sem permissão (FR-001, FR-002, US1/US5).
- Alertas de pré-requisito e de continuar, com modal só abrindo após "Continuar" (FR-003–FR-005).
- Select de anos encerrados, próximo ano ativo bloqueado, pills independentes, informativo em destaque (FR-008–FR-012).
- Lista de turmas com total dinâmico, remoção sem afetar a origem, estado vazio e botão desabilitado (FR-013–FR-017).
- Confirmação com quantidade e pergunta exata, cancelamento sem alterações (FR-018).
- Processamento sem duplo envio, resultado completo com valores zerados e atualização da listagem ao fechar (FR-035–FR-039).
- Responsividade 320 px+ sem rolagem horizontal e acessibilidade por teclado/leitores (FR-042–FR-043).
