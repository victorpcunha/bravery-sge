# Contract: Interface — Calendários / Anos Letivos

**Feature**: `specs/066-ano-letivo-regras`  
**Date**: 2026-12-30  
**Refs**: [spec.md](../spec.md) · [plan.md](../plan.md) · [contracts/actions-ano-letivo.md](./actions-ano-letivo.md)

## 1. Arquivos de UI

- `src/app/(app)/gestao-academica/estrutura-academica/TabCalendarios.tsx` — tela existente (aba Calendários) alterada.
- `src/components/calendarios/ano-letivo-encerramento-dialog.tsx` — **novo** componente client (diálogo de bloqueio com lista de turmas abertas).

## 2. Card "Anos Letivos"

### 2.1 Aviso de anos ativos duplicados (legado)

- Condição: `detectarAnosAtivosDuplicados(anosLetivos).length > 1`.
- Posição: topo do conteúdo do card "Anos Letivos" (antes do seletor de ano).
- Visual: caixa `role="status"` com `bg-warning/10 border border-warning/40 rounded-lg p-3`, ícone `AlertTriangle` (`aria-hidden`), texto `text-[13px] text-foreground` com `mensagemAnosAtivosDuplicados(ativos)` (quantidade + nomes + orientação para encerrar excedentes).
- Comportamento: apenas informativo; não altera dados automaticamente.

### 2.2 Seletor e cartão do ano selecionado

- Rótulos de situação exibidos via `rotuloSituacaoAnoLetivo(status)` (`Ativo`, `Em planejamento`, `Encerrado`) no `SelectItem` e no `StatusBadge`.
- Permanece a seleção atual; `getAnosLetivos` sem mudança de contrato.

### 2.3 Matriz de ações por situação

| Situação do ano selecionado | Ações exibidas | Observações |
|-----------------------------|----------------|-------------|
| `planejamento` | `Ativar`, `Excluir` | `Encerrar` **não** aparece. Se existir outro ano ativo: linha de apoio visível (`text-[13px] text-muted-foreground`) com o motivo (`Já existe um ano letivo ativo (2026). Encerre-o antes de ativar este ano.` / mensagem de legado com 2+). Clicar em `Ativar` também exibe `toast.error` com a mensagem canônica e não chama a action quando a pré-validação client detecta outro ativo; a action revalida no servidor. |
| `ativo` | `Encerrar`, `Excluir` | `Ativar` **não** aparece. `Encerrar` fica em estado de verificação enquanto consulta pendências. |
| `encerrado` | `Reativar Ano`, `Excluir` | Comportamento existente preservado (com validação de planejamento único no servidor). |

- "Excluir" e "Reativar Ano" mantêm comportamento atual (sem alteração de regra).
- Nenhuma ação nova de permissão: o gate da tela continua `pode.visualizar('gestao-academica.estrutura-academica.calendarios')`; botões permanecem como hoje para usuários da tela.

## 3. Modal "Novo Ano Letivo"

### 3.1 Campo Situação

| Contexto (`anosLetivos`) | Controle exibido | Valor enviado | Texto de apoio |
|--------------------------|------------------|---------------|----------------|
| Existe ao menos um ano `ativo` | Campo não editável (`Input disabled`/destaque em leitura) com valor **Em planejamento**; a opção `Ativo` **não existe** no DOM | `'planejamento'` | `Já existe um ano letivo ativo ({descricao}). Novos anos letivos são criados em planejamento.` |
| Não existe ano `ativo` | `Select` oficial com `Em planejamento` e `Ativo` | `anoForm.status` escolhido (`'planejamento'` ou `'ativo'`) | `Sem ano letivo ativo: escolha Em planejamento ou Ativo.` (opcional/resumido) |

- Ao abrir o modal (`openAnoModal`), o formulário é resetado (`descricao: ''`, `data_inicio: ''`, `data_termino: ''`, `status: 'planejamento'`).
- Validações client existentes preservadas: descrição obrigatória, início/término obrigatórios, término ≥ início; mensagem de planejamento já existente pode ser pré-checada com `validarCriacaoAnoLetivo` (UI) e o servidor revalida sempre.
- `handleCreateAno` envia `status` real escolhido (sem hardcode para `planejamento`); em sucesso, atualiza lista/seleção, fecha modal e mostra toast; em erro, mostra `toast.error(error.message)` e mantém modal aberto.

## 4. Fluxo de Encerramento

### 4.1 Pré-checagem (clique em "Encerrar")

1. Botão `Encerrar` (só para `ativo`) é acionado.
2. Estado `verificandoEncerramento` = true (botão desabilitado; spinner/label curto acessível; evita duplo clique).
3. Chama `getPendenciasEncerramentoAnoLetivo(selectedAno.id, pessoaId)`.
4. Se `ok: true`: abre `ConfirmDialog` existente ("Encerrar Ano Letivo?", descrição atual, `variant="destructive"`).
5. Se `ok: false` e `codigo === 'turmas_abertas'`: abre o **diálogo de bloqueio** com `mensagem` + `turmasAbertas`.
6. Se `ok: false` e outro código (`ano_nao_ativo`/`ano_nao_encontrado`): mostra `toast.error(mensagem)` e recarrega a lista de anos (estado mudou em outra aba/usuário).
7. Erro inesperado: `toast.error('Erro ao verificar pendências do ano letivo.')` e libera o botão.

### 4.2 Confirmação

- `confirmEncerrarAno` chama `encerrarAnoLetivo(anoToEncerrar, pessoaId)`.
- `ok: true`: fecha confirmação, atualiza `anosLetivos` e `selectedAno`, `toast.success('Ano letivo encerrado!')`.
- `ok: false, codigo === 'turmas_abertas'`: fecha confirmação e abre o diálogo de bloqueio com a lista revalidada pelo servidor (cobre turma reaberta entre a pré-checagem e a confirmação).
- `ok: false, codigo === 'ano_nao_ativo' | 'ano_nao_encontrado'`: fecha confirmação, `toast.error(mensagem)`, recarrega lista.
- Erro de infraestrutura: `toast.error(error.message || 'Erro ao encerrar ano letivo.')`, mantém consistência (não altera estado local).

### 4.3 Diálogo de bloqueio (`AnoLetivoEncerramentoDialog`)

**Props**:
```ts
type TurmaAberta = { id: string; nome: string }
type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  titulo?: string // default: 'Não é possível encerrar o ano letivo'
  mensagem: string // mensagem canônica (quantidade de turmas abertas)
  turmas: TurmaAberta[]
}
```

**Estrutura**:
- `Dialog`/`DialogContent` shadcn oficiais; `DialogHeader` com `DialogTitle` (fonte `font-display text-[20px] font-semibold`) e `DialogDescription` (texto de apoio `text-[15px] text-muted-foreground`).
- Bloco de alerta com ícone `AlertTriangle` (`aria-hidden`) e `mensagem`; contagem visível (`{turmas.length} turma(s) aberta(s)` ou `StatusBadge status="warning"`).
- Lista `ul` com um `li` por turma (`key={t.id}`), nome completo sem truncar (`break-words`), `role="list"`; container com `max-h-60 overflow-y-auto` para muitos itens.
- `DialogFooter` com botão `Entendi` (fecha o diálogo); sem ação destrutiva.
- Foco inicial gerenciado pelo Radix; fechamento por Esc/Overlay/`Entendi`; retorno de foco ao botão de origem.
- Tokens oficiais apenas (`bg-card`, `border-border`, `text-foreground`, `text-muted-foreground`, `bg-warning/10`, `border-warning/40`, `bg-muted`, `text-destructive` conforme necessário); zero hex/`bg-white`/cores hardcoded; funciona em `.dark`.

## 5. Atualização de contexto e estado

- Ao reativar a aba (import `useTabActive`), se já houve carga inicial, recarregar apenas os anos letivos preservando o ano selecionado por `id` (se ainda existir; senão seleciona o primeiro) e mantendo calendários/eventos quando o ano selecionado não mudar; se o status do ano selecionado mudou, atualizar `selectedAno` e aplicar a matriz de ações.
- Troca de escola (Superadmin): mantém o reset de `selectedAno`/anos/calendários/eventos existente; não reaproveita status de outra escola.
- Após sucesso de criação/ativação/encerramento, atualizar `anosLetivos` localmente (e `selectedAno` quando for o alvo) sem exigir recarregar a página.
- Nenhuma alteração de dados por exibição, pré-checagem, troca de ano ou aviso.

## 6. Acessibilidade, responsividade e texto

- Mensagens/acões não dependem apenas de cor (texto + ícone decorativo `aria-hidden`; `StatusBadge` com texto).
- Aviso de legado com `role="status"`; erros de ação com toast (Sonner) e diálogo com título/descrição associados pelo Radix.
- Botões com rótulo textual (`Ativar`, `Encerrar`, `Entendi`), área de toque adequada, foco visível.
- Em 320 px: card, botões (`flex-wrap`), mensagens com `break-words`, lista do diálogo com rolagem vertical interna, sem rolagem horizontal e sem perda de informação; em desktop mantém layout em 2 colunas do grid existente.
- Textos em português objetivo, escala tipográfica oficial (`text-[15px]` descrição, `text-[13px]` apoio, `text-[14px]` rótulos/botões).
- Light Mode e Dark Mode via tokens oficiais.
