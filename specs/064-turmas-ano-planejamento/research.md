# Research: Bloqueio de Criação e Cópia de Turmas em Ano Letivo Não Ativo

**Feature**: `specs/064-turmas-ano-planejamento`
**Date**: 2026-12-30
**Refs**: [spec.md](./spec.md) · [plan.md](./plan.md)

## 1. Contexto atual identificado

- `src/app/(app)/gestao-turmas/turmas/page.tsx` carrega `getAnoLetivoAtivo(escola)` e `getAnosLetivosAdmin(escola)` (lista completa com `status`). O filtro de Ano Letivo usa `anoLetivoFiltro` (padrão vazio → usa o ano ativo em `anoEfetivo = anoLetivoFiltro || anoLetivo?.id || ''`), mas exibe apenas `a.descricao` e não conhece a situação do ano em contexto.
- O estado vazio sempre mostra `<CopiaTurmasButton>` (quando `podeCopiar`) e `<Button>Nova Turma</Button>`, independentemente do ano filtrado. O cabeçalho da listagem (`PageSection actions`) repete os dois botões.
- `TurmaForm` recebe sempre `anoLetivo` = ano ativo da escola e o campo "Ano Letivo" é bloqueado; por isso, clicar em "Nova Turma" com o filtro em 2027 (em planejamento) abre o modal com 2026.
- `createTurma` (`src/lib/actions/turmas.ts`) valida permissão e regras de matriz/atividades, mas **não valida** se `ano_letivo_id` pertence à escola nem se está `ativo`.
- `copiarTurmas`/`verificarPreRequisitosCopiaTurmas` (`src/lib/actions/turmas-copia.ts`) já restringem origem a `encerrado` e destino a `ativo` (spec 063).
- `academico_anos_letivos.status` assume `'ativo' | 'planejamento' | 'encerrado'` (rótulos exibidos em `TabCalendarios`: Ativo / Em Planejamento / Encerrado). A criação de novo ano nasce como `planejamento`; o fluxo de encerrar/ativar é manual em Calendários.
- `useTabActive` (`src/lib/tab-params.tsx`) já é usado por `useListagem` e outras telas para saber quando a aba volta a ficar ativa.

## 2. Decisões

### R-01 — Resolução do ano em contexto sem requisição adicional

- **Decision**: Considerar como ano em contexto o ano selecionado em `anoLetivoFiltro`; se vazio, o ano ativo (`anoLetivo`). Resolver os dados do ano (descrição/status) a partir de `anosLetivos` (já carregado via `getAnosLetivosAdmin`), com fallback para `anoLetivo` quando presente. Manter `anoEfetivo` como hoje para a busca das turmas.
- **Rationale**: A lista de anos já contém `status`; trocar o filtro não precisa de rede, o bloqueio aparece imediatamente e a listagem continua igual. Atende ao objetivo de performance e ao FR-009.
- **Alternatives considered**:
  - Nova action `getAnoLetivo(id)` a cada troca de filtro: descartada (latência desnecessária, risco de estado intermediário e mais código).
  - Usar apenas `getAnoLetivoAtivo`: descartado (não informa o status do ano filtrado).

### R-02 — Módulo neutro com regras, textos e rótulos

- **Decision**: Criar `src/lib/turmas-contexto.ts` (sem `'use server'`, sem Supabase) exportando:
  - `type SituacaoAnoLetivo = 'ativo' | 'planejamento' | 'encerrado'`
  - `type AnoLetivoContexto = { id: string; descricao: string; status: SituacaoAnoLetivo }`
  - `type BloqueioAnoLetivo = { titulo: string; descricao: string; situacao: 'planejamento' | 'encerrado' }`
  - `ROTULO_SITUACAO_ANO` (`Ativo`, `Em planejamento`, `Encerrado`)
  - `MENSAGEM_CRIACAO_APENAS_ANO_ATIVO`
  - `rotuloSituacaoAno(status)`, `formatarOpcaoAnoLetivo(ano)`, `montarBloqueioAnoLetivo({ ano, anoAtivoDescricao })`, `podeCriarTurmasNoAno(status)`
- **Rationale**: Centraliza textos canônicos e a regra pura (fácil de testar em Node e de reutilizar no cliente e no servidor). A página e a action passam a usar a mesma fonte de mensagens.
- **Alternatives considered**:
  - Espalhar strings na página/action: descartado (divergência de texto e difícil de testar).
  - Colocar em `turmas-copia.ts`: descartado (módulo específico da cópia; a regra vale também para criação).

### R-03 — Bloqueio visual das ações e precedência de estados

- **Decision**: Derivar `bloqueioAno = !visaoAgregada ? montarBloqueioAnoLetivo(...) : null` a partir do ano em contexto. Quando `bloqueioAno`:
  - Ocultar `CopiaTurmasButton` e o `Button` "Nova Turma" tanto no `<EmptyState action>` quanto no `PageSection actions`.
  - Estado vazio: mostrar `<EmptyState icon={CalendarClock/CalendarX} title={bloqueio.titulo} description={bloqueio.descricao} />` **sem `action`**, com precedência sobre o estado "Nenhuma turma encontrada para a busca" (FR-010). Não exibir o texto "Clique em 'Nova Turma' para cadastrar.".
  - Com turmas listadas no ano não ativo: exibir aviso acima/junto à listagem (`role="status"`) com ícone `aria-hidden` e os tokens `bg-warning/10 border border-warning/40`, usando `bloqueio.titulo`/`bloqueio.descricao`.
  - Guardar `handleOpenNew`: não abrir o modal enquanto `bloqueioAno` existir.
- **Rationale**: Elimina o comportamento reportado (sugerir criar/copiar em 2027 e abrir modal com 2026) e cobre tanto o estado vazio quanto listas legadas. Mantém as ações no ano ativo sem mudança.
- **Alternatives considered**:
  - Desabilitar os botões com tooltip: descartado (o pedido é que não apareçam; botão desabilitado ainda sugere a ação e exige hover).
  - Exibir mensagem só no estado vazio: insuficiente se houver turmas legadas no ano não ativo (FR-007).

### R-04 — Validação autoritativa em `createTurma`

- **Decision**: Em `createTurma` (`src/lib/actions/turmas.ts`), após `validarPermWrite`, ler `academico_anos_letivos` por `id = data.ano_letivo_id` selecionando `id, school_id, status`. Se não existir, `school_id !== data.school_id` ou `status !== 'ativo'`, lançar `new Error(MENSAGEM_CRIACAO_APENAS_ANO_ATIVO)` antes de qualquer insert/auditoria. Manter o restante do fluxo intacto.
- **Rationale**: Fecha a brecha de criar turma em ano em planejamento/encerrado por chamada direta e o cenário de o ano ser encerrado com o modal aberto (FR-012/FR-013). A cópia já tem validação equivalente para o destino (`copiarTurmas`).
- **Alternatives considered**:
  - Trigger/constraint no banco: descartado (exigiria migration e não é necessário para a regra atual; a validação na action cobre o fluxo).
  - Validar somente na UI: descartado (viola Security First e FR-012).

### R-05 — Troca de escola e Superadmin

- **Decision**: Ao mudar `selectedSchoolId`/escola efetiva (incluindo entrar/sair da visão agregada), limpar `anoLetivoFiltro`, `anoLetivo` e `anosLetivos` antes de carregar o contexto da nova escola; após carregar, se `anoLetivoFiltro` não existir na nova lista de anos, resetá-lo para vazio. Calcular `bloqueioAno` somente quando houver escola/ano em contexto e `!visaoAgregada`; na visão agregada, preservar o comportamento existente (alerta "Selecione uma Unidade Escolar" do `CopiaTurmasButton`).
- **Rationale**: Evita reaproveitar situação de ano de outra escola (FR-017/FR-020) e preserva a spec 063 para o Superadmin.
- **Alternatives considered**:
  - Recalcular sem limpar: descartado (estado antigo poderia exibir bloqueio/motivo da escola anterior).

### R-06 — Atualização da situação ao reativar a aba

- **Decision**: Usar `useTabActive()` na página; após a primeira ativação, quando a aba voltar a ficar ativa e houver escola resolvida, recarregar em segundo plano `getAnoLetivoAtivo` + `getAnosLetivosAdmin` (e etapas se o ano ativo mudou), atualizando o contexto e permitindo que o bloqueio desapareça/apareça sem recarregar a página. Opcionalmente, incrementar a revalidação da listagem quando o ano ativo ou a situação mudar (via `recarregar()`/chave).
- **Rationale**: Cobre o edge case de status alterado por outro usuário/aba (ex.: 2027 ativado) e o FR-020, seguindo o mecanismo já existente no projeto.
- **Alternatives considered**:
  - Não revalidar: descartado (o usuário veria bloqueio/liberação desatualizados até recarregar a página).
  - Polling/Realtime: descartado (complexidade e requisições desnecessárias; o projeto não usa Realtime nessas telas).

### R-07 — Escopo preservado (sem migrations, deps, rotas ou permissões)

- **Decision**: Não alterar `supabase-migrations/`, dependências npm, rotas, recursos de permissão, Censo, `turmas-copia.ts` nem `copia-turmas-button.tsx`; não alterar a exibição de "Nova Turma" no ano ativo nem as regras de `podeCopiar`.
- **Rationale**: A regra usa dados já existentes; o fluxo de cópia (spec 063) e a criação no ano ativo já funcionam e não devem regredir.
- **Alternatives considered**:
  - Nova migration/constraint: descartada (não necessária).
  - Novo recurso de permissão: descartado (escopo não pede e FR-016 manda preservar as existentes).

### R-08 — Acessibilidade e responsividade

- **Decision**: O `SelectItem` do filtro usa texto `formatarOpcaoAnoLetivo(a)` (ex.: `2027 — Em planejamento`), de modo que o valor selecionado no gatilho também comunica a situação por texto. O estado bloqueado usa `EmptyState` oficial (título + descrição, sem ação); o aviso em listagem usa `role="status"` e ícone `aria-hidden="true"`. Textos longos quebram linha naturalmente; nada de largura mínima nova; usar apenas tokens oficiais (compatíveis com `.dark`).
- **Rationale**: Atende PE-901/PE-904/PE-905 e FR-018/FR-019 sem criar componentes novos.
- **Alternatives considered**:
  - Badge colorido apenas no filtro: descartado (Radix SelectItem é texto; e cor sozinha não comunica).
  - Toast para o motivo: descartado (transitório; o motivo precisa permanecer visível).

### R-09 — Estratégia de verificação

- **Decision**: Sem suíte automatizada no projeto; validar com `npx tsc --noEmit`, `npx eslint` nos arquivos alterados/novos, `npx next build`, smoke em Node dos helpers puros de `turmas-contexto.ts` (tabela de situações, mensagens com/sem ano ativo, opção do filtro, `podeCriarTurmasNoAno`) e QA manual do [quickstart.md](./quickstart.md), incluindo responsividade 320–1440 px, dark mode, Superadmin e perfis com/sem permissão.
- **Rationale**: Alinha-se ao padrão das specs recentes (063, 062) e cobre os critérios de aceite sem introduzir ferramenta de teste nova.
- **Alternatives considered**:
  - Adicionar Vitest/Jest: descartado (nova dependência/pattern sem aprovação; fora do escopo).
