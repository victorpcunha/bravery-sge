# Contract: Tela de Turmas — filtro, bloqueio e motivo

**Feature**: `specs/064-turmas-ano-planejamento`
**Refs**: [spec.md](../spec.md) · [plan.md](../plan.md) · [data-model.md](../data-model.md)

## 1. Arquivo e componentes

- Página: `src/app/(app)/gestao-turmas/turmas/page.tsx` (client component existente).
- Reutiliza componentes oficiais: `PageContainer`, `PageHeader`, `PageSection`, `FilterBar`, `FilterField`, `Select*`, `Button`, `Card`, `EmptyState`, `StatusBadge` (opcional no aviso), `Table*`, `ConfirmDialog`, `CopiaTurmasButton`, `TurmaForm`. Nenhum componente novo.
- Ícones do estado bloqueado: `CalendarClock` (planejamento) / `CalendarX` (encerrado) de `lucide-react`, decorativos (`aria-hidden="true"`).

## 2. Filtro de Ano Letivo

- Cada `SelectItem` exibe `formatarOpcaoAnoLetivo(a)` (ex.: `2026 — Ativo`, `2027 — Em planejamento`, `2025 — Encerrado`).
- O `SelectValue` continua com `placeholder="Ano letivo"`; ao selecionar, o gatilho mostra o rótulo completo do ano (incluindo a situação), pois o Radix exibe o texto do item selecionado.
- Valor selecionado permanece o `id` do ano; `onValueChange={setAnoLetivoFiltro}`.
- Sem opção explícita "Todos": o estado inicial (`anoLetivoFiltro = ''`) usa o ano ativo como contexto e na listagem, como hoje.

## 3. Derivação do contexto e do bloqueio

```ts
// Conceitual — implementado na página usando helpers de src/lib/turmas-contexto.ts
const anoEfetivo = anoLetivoFiltro || anoLetivo?.id || ''
const anoEmContexto =
  anosLetivos.find((a) => a.id === anoEfetivo) ??
  (anoLetivo && anoLetivo.id === anoEfetivo ? anoLetivo : null)
const bloqueioAno = !visaoAgregada
  ? montarBloqueioAnoLetivo({
      ano: anoEmContexto
        ? {
            descricao: anoEmContexto.descricao,
            status: normalizarSituacaoAno(anoEmContexto.status),
          }
        : null,
      anoAtivoDescricao: anoLetivo?.descricao ?? null,
    })
  : null
```

- `visaoAgregada = isSuperAdmin && !selectedSchoolId` (já existente).
- Trocar o filtro recalcula `bloqueioAno` no mesmo render, sem chamada de rede.
- Enquanto `anosResolvidos` é `false`, o conteúdo da lista está em skeleton (estado atual) e ações não devem piscar: renderizar ações somente quando `anosResolvidos && !bloqueioAno` (e, para "Copiar Turmas", respeitar `podeCopiar`). Se necessário, `acoesProntas = anosResolvidos && !bloqueioAno`.

## 4. Matriz de renderização

### 4.1 Estado vazio (`turmas.length === 0` após carregar, sem erro)

| Condição | Renderização |
|----------|--------------|
| `bloqueioAno !== null` | `<Card><EmptyState icon={...} title={bloqueioAno.titulo} description={bloqueioAno.descricao} /></Card>` — **sem** prop `action`; nenhum texto "Clique em Nova Turma...". Mesmo com `search` preenchido. |
| Sem bloqueio e `search` preenchido | Estado atual: "Nenhuma turma encontrada para a busca" + descrição de ajustar/limpar busca + ações atuais (Copiar/Nova) — comportamento existente. |
| Sem bloqueio e sem `search` | Estado atual: "Nenhuma turma cadastrada" + "Clique em 'Nova Turma' para cadastrar." + ações atuais (Copiar se `podeCopiar`; Nova Turma). |

### 4.2 Listagem com turmas (`turmas.length > 0`)

- Se `bloqueioAno !== null`:
  - Renderizar aviso (antes da `PageSection` da tabela ou no topo do conteúdo) com:
    - `role="status"` (anúncio acessível ao aparecer/mudar o ano);
    - container `rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 flex items-start gap-2 text-[14px] text-foreground` (padrão visual de aviso já usado no projeto);
    - ícone `aria-hidden="true"` + texto com `bloqueioAno.titulo` em destaque (`font-semibold`) e `bloqueioAno.descricao` (`text-[13px] text-muted-foreground` ou `text-foreground`, mantendo contraste por tokens);
    - `break-words`.
  - `PageSection` da listagem: `actions` **não** contém "Copiar Turmas" nem "Nova Turma" (pode conter apenas o indicador de `refreshing`).
  - Tabela e ações de linha (editar/excluir) permanecem como hoje conforme regras existentes.
- Se `bloqueioAno === null`: `actions` exatamente como hoje (`refreshing` + `CopiaTurmasButton` se `podeCopiar` + `Button Nova Turma`).

### 4.3 Ações

- Condição para "Copiar Turmas": `podeCopiar && !bloqueioAno && anosResolvidos` (mesmo componente, mesmas props, `onCompleted` inalterado).
- Condição para "Nova Turma": `!bloqueioAno && anosResolvidos` (exibição atual no ano ativo preservada; sem nova regra de permissão).
- `handleOpenNew`: adicionar guarda `if (bloqueioAno || !anosResolvidos) return` para impedir abertura do modal mesmo por acionamento programático.
- O modal de edição (`editId`/`editFromUrlParam`) não é afetado e continua abrindo para edição.

## 5. Troca de escola e recarga do contexto

- Ao mudar `selectedSchoolId`/`effectiveSchoolId` (ou alternar para a visão agregada):
  - Resetar `anoLetivoFiltro` para `''`, `anoLetivo` para `null`, `anosLetivos` para `[]`, `etapas` para `[]` e `anosResolvidos` para `false` antes de carregar a nova escola (ou quando não houver escola).
  - Após carregar `anosLetivos`, se `anoLetivoFiltro` não existir na nova lista, mantê-lo vazio (já resetado).
- Quando `selectedSchoolId`/`schoolId`/escola não existir (visão agregada), não calcular `bloqueioAno`; `anosLetivos` fica vazio e o comportamento agregado da spec 063 é preservado.

## 6. Revalidação ao reativar a aba

- Usar `useTabActive()` de `@/lib/tab-params`.
- Na primeira ativação, apenas marcar como inicial (como em `useListagem`).
- Em ativações seguintes, com escola resolvida, recarregar em segundo plano `getAnoLetivoAtivo(escola)` e `getAnosLetivosAdmin(escola)`; atualizar `anoLetivo`, `anosLetivos` e, se o ano ativo mudou ou não havia etapas, `getEtapasEnsino`. Em erro, manter os dados atuais e não mostrar toast intrusivo (falha silenciosa; listagem continua funcional).
- Usar flag de cancelamento/sequência para evitar respostas fora de ordem ao alternar escolas rapidamente.
- O bloqueio e as ações são derivados do estado atualizado, refletindo mudanças de status sem recarregar a página.

## 7. Acessibilidade e responsividade

- Situação do ano sempre como texto (filtro e mensagens); nunca só cor.
- Estado bloqueado via `EmptyState` oficial (título + descrição lidos por leitores de tela).
- Aviso em listagem com `role="status"` e ícone `aria-hidden="true"`.
- Sem largura mínima nova; textos longos com quebra natural (`break-words`); filtros e botões mantêm áreas de toque atuais (≥ 36–44 px).
- Light e dark mode apenas por tokens (`bg-warning/10`, `border-warning/40`, `text-foreground`, `text-muted-foreground`, `bg-card`, `border-border`).

## 8. Critérios de aceite (visuais e comportamentais)

1. Filtro exibe a situação em cada opção; ao selecionar `2027 — Em planejamento`, o gatilho mostra `2027 — Em planejamento`.
2. Selecionar ano em planejamento sem turmas: título "Ano letivo em planejamento", descrição com ano em planejamento e ano ativo a encerrar/ativar, sem nenhum botão de ação, sem textos de "Nova Turma"/"Copiar Turmas".
3. Selecionar ano em planejamento com turmas legadas: aviso visível com o mesmo título/descrição acima da listagem; nenhum botão "Nova Turma"/"Copiar Turmas" no cabeçalho nem no estado vazio; tabela e ações de linha intactas.
4. Selecionar ano encerrado: título "Ano letivo encerrado" e orientação para selecionar/ativar o ano ativo (citando o ano ativo se existir); ações ocultas.
5. Busca ou filtro de tipo aplicados no ano bloqueado não mudam a mensagem de bloqueio.
6. Selecionar o ano ativo: ações e listagem voltam imediatamente, sem recarregar a página; "Copiar Turmas" só aparece com `podeCopiar`.
7. Trocar de escola (Superadmin) limpa o filtro de ano e recalcula o contexto; não exibe bloqueio/motivo da escola anterior.
8. Reativar a aba após alteração externa de status atualiza o contexto (bloqueio aparece/some).
9. Em 320 px, 360 px, 390 px, 768 px e 1366 px: filtro, mensagem, aviso e listagem sem rolagem horizontal e com textos legíveis.
10. Dark mode: aviso e textos com contraste adequado usando apenas tokens.
