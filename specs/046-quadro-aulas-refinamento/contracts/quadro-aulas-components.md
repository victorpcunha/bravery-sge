# Contratos — Componentes do Quadro de Aulas

**Feature**: `046-quadro-aulas-refinamento`

## 1. `CelulaAulaPopover`

**Arquivo**: `src/components/quadro-aulas/celula-aula-popover.tsx` (novo)

**Responsabilidade**: editar uma célula da grade (disciplina, professor, remoção) sem sair do contexto da tabela.

### Props

```ts
type DisciplinaOption = {
  id: string
  nome: string
}

type ProfessorOption = {
  id: string
  nome: string
}

type CelulaAulaPopoverProps = {
  cell: CelulaAula
  open: boolean
  onOpenChange: (open: boolean) => void
  disciplinas: DisciplinaOption[]
  professoresPorDisciplina: (disciplinaId: string) => ProfessorOption[]
  conflito?: string | null
  onAplicar: (next: CelulaAula) => void | Promise<void>
  onRemover: (cell: CelulaAula) => boolean | Promise<boolean>
}
```

`CelulaAula`:

```ts
type CelulaAula = {
  key: string
  dia_semana: number
  horario_inicial: string
  horario_final: string
  disciplina_id: string | null
  professor_id: string | null
  horario_id: string | null
}
```

### Regras de fluxo

1. **Abrir célula vazia**
   - Exibe apenas Select de Disciplina.
   - Não exibe botões “Atribuir”/“Concluir”.

2. **Selecionar disciplina**
   - `professores = professoresPorDisciplina(disciplinaId)`.
   - `professores.length === 1`: chama `onAplicar` com disciplina + professor, fecha.
   - `professores.length === 0`: chama `onAplicar` com disciplina + `professor_id=null`, fecha; a célula exibe indicação de ausência de professor.
   - `professores.length > 1`: mantém o popover aberto e exibe Select de Professor; aplica/fecha somente após a escolha.

3. **Abrir célula preenchida**
   - Selects já vêm com disciplina/professor atuais.
   - Alteração segue o mesmo fluxo acima.
   - Professor removido da turma depois da atribuição não entra na lista; o valor atual permanece visível até ser trocado.

4. **Lixeira**
   - Chama `onRemover(cell)`.
   - `true`: célula volta a vazia, popover fecha.
   - `false`: permanece aberto e o pai mostra o motivo (frequência/bloqueio).

5. **Esc / clique fora**
   - Fecha pelo `onOpenChange(false)` sem chamar `onAplicar`/`onRemover`.
   - Não altera a célula.

6. **Conflito**
   - `conflito` é exibido no popover com `AlertCircle`/texto semântico.
   - A aplicação local não é bloqueada; o botão “Salvar Quadro” é bloqueado pelo pai enquanto houver conflito.

### Acessibilidade

- `Popover`/`Select` do Radix: `Esc` fecha, `Tab` navega, setas mudam opção, `Enter` seleciona.
- A lixeira é `<Button type="button" variant="ghost" size="icon-sm">` com `aria-label="Remover aula"`.
- Ao fechar, o foco retorna ao gatilho da célula.
- O conteúdo não deve cobrir a coluna de horário nem sair da viewport.

### Estados visuais da célula

| Estado | Aparência |
|---|---|
| Vazia | `text-muted-foreground`, texto “Clique para atribuir”, borda `border-border` |
| Preenchida | Disciplina `font-medium text-foreground`; professor `text-[13px] text-muted-foreground` |
| Sem professor | Ícone/linha “Sem professor” em `text-warning` |
| Conflito | `bg-destructive/5 border-destructive/40` + ícone/texto destructive |
| Truncada | `truncate` + `Tooltip` com nome completo |

## 2. Grade e tabela

**Arquivo**: `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx`

### Estrutura

```tsx
<Table className="w-full table-fixed min-w-[720px]">
  <colgroup>
    <col className="w-[92px]" />
    {diasVisiveis.map((dia) => <col key={dia} />)}
  </colgroup>
  <TableHeader>...</TableHeader>
  <TableBody>...</TableBody>
</Table>
```

**Contrato**
- Primeira coluna `w-[92px]` (horário), `sticky left-0 z-10 bg-background`; header correspondente `sticky left-0 z-10 bg-muted`.
- Demais colunas com largura igual via `colgroup`.
- Células: `min-w-0 p-2 align-top`, sem `min-w-[180px]`.
- Conteúdo interno: `truncate`, `max-w-full`.
- Tooltip com disciplina e professor completos; trigger no `<span>` interno.
- `diasVisiveis`:
  - deriva dos slots/grade;
  - remove dia 6 quando `!temSabadoTurma`;
  - mantém a ordem 1–6 (ou 0–6 se a turma tiver domingo).
- Intervalos: `rowSpan` preservado; não criar linha vazia para intervalo.
- Em viewport < 720px, o wrapper `overflow-x-auto` permite rolagem horizontal; em 1366×768 não deve haver rolagem.

### Estados

- Loading da grade: spinner central existente.
- Nenhum dia/slot: `EmptyState` existente com orientação para configurar a turma.
- Conflito global: mensagem existente acima do botão “Salvar Quadro”, mantendo o bloqueio.

## 3. Aulas Extras

**Arquivo**: `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx`

### Condição de renderização

```ts
const sabadosNoPeriodo = contexto.sabadosLetivos.filter(
  (d) => d >= dataInicial && d <= dataFinal
)
const mostrarExtras =
  contexto.temSabadoTurma &&
  !!dataInicial &&
  !!dataFinal &&
  sabadosNoPeriodo.length > 0
```

**Contrato**
- `mostrarExtras === true`: renderiza `FormCard` “Aulas Extras” com `sabadosNoPeriodo`.
- `mostrarExtras === false`:
  - `temSabadoTurma === true` e `sabadosNoPeriodo.length === 0`: dica discreta fora do card:
    `Sem sábados letivos no calendário da etapa — Aulas Extras indisponível.`
  - `temSabadoTurma === false`: não renderiza card nem dica.
- Alterar turma/ano/período recalcula `contexto` e `sabadosNoPeriodo`.
- O card só lista sábados dentro da vigência do quadro.
- A coluna de sábado é independente do card: só aparece com `temSabadoTurma` e slot de sábado.

### Ações existentes preservadas

- `Adicionar Aula` (intervalos/aulas da data extra).
- Lixeira por aula.
- Remoção do bloco de data com `ConfirmDialog` quando não há frequência.
- Bloqueio por frequência com a mensagem existente.

## 4. Badge da listagem

**Arquivo**: `src/app/(app)/gestao-turmas/quadro-aulas/page.tsx`

**Contrato**
- `quadro.calendario_inconsistente === true` exibe badge `Fora do calendário` (warning) na coluna de status/vigência.
- A badge não substitui o status (`Ativo`, `Futuro`, `Encerrado`, `Inativo`).
- Tooltip/descrição: `A vigência deste quadro está fora do calendário da etapa.`
- Sem `calendario_inconsistente`, nenhuma badge nova é exibida.

## 5. Reset do cadastro

**Arquivo**: `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx`

**Contrato**
- `isEditingRef` capturado no mount (`!!editId`).
- `wasTabActiveRef` atualizado a cada mudança de `tabActive`.
- Reset executado em `useEffect` somente quando:
  ```ts
  wasTabActiveRef.current && !tabActive && !isEditingRef.current
  ```
- `resetCreateForm()` limpa os estados listados em `data-model.md §8`.
- O reset não dispara em edição nem durante a primeira montagem.
- Após salvar/excluir, o `router.push` para a listagem desativa a entrada; o próximo “Novo Quadro” começa limpo.

## 6. Fora de escopo

- Não alterar o `ConfirmDialog` global.
- Não alterar o `DatePicker` global.
- Não promover `CelulaAulaPopover` a componente oficial do catálogo.
- Não alterar os componentes de Aulas Extras além da condição de exibição/layout.
