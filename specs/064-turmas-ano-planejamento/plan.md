# Implementation Plan: Bloqueio de Criação e Cópia de Turmas em Ano Letivo Não Ativo

**Branch**: `main` | **Date**: 2026-12-30 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/064-turmas-ano-planejamento/spec.md`

**Note**: This template is filled in by the `/speckit.plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

Corrigir a tela **Gestão de Turmas > Turmas** para que as ações de criação e cópia de turmas só sejam oferecidas quando o ano letivo em contexto estiver **ativo**:

1. **Contexto do ano**: o ano em contexto é o selecionado no filtro de Ano Letivo (ou o ano ativo, quando nenhum filtro está selecionado). A situação vem da lista de anos já carregada pela tela (`getAnosLetivosAdmin`), sem requisição adicional ao trocar o filtro.
2. **Filtro informativo**: cada opção do filtro de Ano Letivo passa a exibir a situação junto à descrição (`2027 — Em planejamento`, `2026 — Ativo`, `2025 — Encerrado`).
3. **Bloqueio visual**: quando o ano em contexto está em planejamento ou encerrado, os botões **Nova Turma** e **Copiar Turmas** deixam de aparecer (tanto no estado vazio quanto nas ações do cabeçalho da listagem, mesmo havendo turmas). Em vez do estado vazio que orienta cadastrar/copiar, a tela explica o motivo: ano em planejamento → só é possível criar/copiar após encerrar o ano ativo atual e ativar o novo ano; ano encerrado → selecionar/ativar o ano ativo. Se houver turmas listadas no ano não ativo, o motivo é exibido em aviso acima/junto à listagem.
4. **Ano ativo preservado**: no ano ativo, o comportamento atual de "Nova Turma" e "Copiar Turmas" (spec 063), permissões e Cópia de Turmas permanecem inalterados.
5. **Proteção no sistema**: `createTurma` passa a validar que o ano letivo de destino pertence à escola e está ativo antes de inserir a turma, com mensagem clara; a cópia já valida destino ativo em `copiarTurmas` e não muda de regra.
6. **Estado atualizado**: ao trocar de escola o contexto de ano é limpo/recalculado (sem reaproveitar status de outra escola); ao reativar a aba, o contexto de anos é recarregado para refletir mudança de situação feita em outra aba/usuário.

Abordagem técnica: (1) módulo neutro `src/lib/turmas-contexto.ts` com tipos, rótulos de situação, textos canônicos de bloqueio, formatação de opção do filtro e resolução pura do bloqueio (testável sem banco); (2) ajuste de `createTurma` em `src/lib/actions/turmas.ts` para validar o ano letivo ativo da escola; (3) ajuste da página `src/app/(app)/gestao-turmas/turmas/page.tsx` para derivar o bloqueio, ocultar ações, exibir motivo/aviso, rotular o filtro e recarregar o contexto ao ativar a aba. **Zero migrations, zero novas dependências npm, zero novas rotas/recursos de permissão, zero alterações no fluxo de cópia existente.**

## Technical Context

**Language/Version**: TypeScript 5.x + React 19.2, Next.js 16.2.4 (App Router, conforme `node_modules/next/dist/docs/`), Node.js 24.

**Primary Dependencies**: Next.js Server Actions, Supabase (`@supabase/supabase-js` via `getSupabaseAdmin()`), shadcn/ui (Radix: `Select`, `Button`, `Card`), componentes oficiais `PageContainer`, `PageHeader`, `PageSection`, `FilterBar`, `FilterField`, `EmptyState`, `StatusBadge`, ícones `lucide-react` (`CalendarClock`/`CalendarX` para o estado bloqueado), Sonner. Nenhuma dependência nova.

**Storage**: PostgreSQL (Supabase). **Nenhuma migration**: a regra usa a coluna `status` já existente em `academico_anos_letivos` (`'ativo' | 'planejamento' | 'encerrado'`) e a relação existente `turmas.ano_letivo_id`. A validação da criação faz uma leitura por chave primária em `academico_anos_letivos` (`id, school_id, status`) antes do insert. Sem novas tabelas, colunas, índices, seeds ou alterações no Censo.

**Testing**: o projeto não possui suíte automatizada. Verificação por `npx tsc --noEmit`, `npx eslint` nos arquivos novos/alterados, `npx next build`, smoke em Node dos helpers puros de `src/lib/turmas-contexto.ts` (sem banco) e QA manual guiado por [quickstart.md](./quickstart.md) (cenários 3.1–3.12 + SQL de apoio para montar status dos anos em ambiente de homologação).

**Target Platform**: Web — desktop predominante 1366×768; responsivo de 320 px a telas maiores (celulares do menor ao maior), sem rolagem horizontal.

**Project Type**: Aplicação web single project (Next.js full-stack: Server Actions + client components).

**Performance Goals**:
- Troca de ano no filtro e aplicação imediata do bloqueio/motivo: sem nova requisição de rede (a situação já está na lista de anos carregada), perceptível em < 100 ms.
- Carregamento da listagem de turmas e das ações no ano ativo: mesmo tempo atual (sem consultas extras na montagem).
- Validação da criação: +1 leitura por chave primária no `createTurma`, dentro do tempo atual de salvamento (≤ 2 s no total).
- Revalidação do contexto de anos ao reativar a aba: ≤ 1,5 s em segundo plano, sem bloquear a listagem exibida.

**Constraints**:
- Validação autoritativa no sistema: criação de turma só é aceita para ano letivo ativo e pertencente à mesma escola da turma; mensagem de erro clara em português.
- Permissões existentes preservadas: `Copiar Turmas` continua visivelmente condicionado a `pode.criar('gestao-turmas.turmas') && !isSetup && pessoaId` (regra da spec 063); `Nova Turma` mantém a exibição atual no ano ativo (sem nova regra de permissão); em ano não ativo ambas ficam ocultas.
- Superadmin: bloqueio e motivo calculados para a Unidade Escolar selecionada; visão agregada "Todas as escolas" mantém o comportamento atual da spec 063 (orientar a selecionar uma unidade) e não aplica bloqueio de ano sem escola/ano em contexto.
- Nenhuma escrita de dados provocada pelo bloqueio, troca de filtro ou exibição de motivo; nenhuma alteração no fluxo de criação no ano ativo nem na Cópia de Turmas entre anos letivos (spec 063).
- Nenhuma nova dependência npm; nenhum novo recurso de permissão; nenhuma rota/módulo de aba novo; nenhuma alteração no Censo; nenhuma alteração estrutural de dados.
- Design tokens oficiais apenas (zero hex/bg-white/cinza hardcoded); dark mode por tokens; componentes shadcn oficiais; mensagem/aviso não dependem apenas de cor; textos em linguagem simples.
- Arquivos `'use server'` exportam somente funções assíncronas; tipos/helpers/textos canônicos ficam no módulo neutro `src/lib/turmas-contexto.ts`.

**Scale/Scope**: 2–10 anos letivos por escola; ~10–100 turmas por ano; 1 módulo neutro novo + 2 arquivos alterados (`src/lib/actions/turmas.ts` e `src/app/(app)/gestao-turmas/turmas/page.tsx`); 0 migrations; 0 novas dependências; 0 novas rotas/permissões.

## Constitution & Product Experience Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Constitution

| Princípio | Conformidade |
|-----------|--------------|
| I. Server Actions First | A validação autoritativa de "ano de destino ativo" fica na Server Action existente `createTurma` em `src/lib/actions/turmas.ts`; a cópia continua em `copiarTurmas` (`src/lib/actions/turmas-copia.ts`). Constantes/tipos/helpers puros em `src/lib/turmas-contexto.ts` (neutro, sem `'use server'`). Sem API Routes. |
| II. Security First | `createTurma` valida no sistema que o ano letivo existe, pertence à mesma escola da turma e está ativo, antes de qualquer insert; mantém a validação de permissão existente (`validarPermWrite('gestao-turmas.turmas', 'criar', pessoaId)`). A ocultação das ações na UI é complementar; tentativas diretas são recusadas sem efeitos. |
| III. Multi-Tenant by Design | A leitura do ano letivo compara `school_id` com a escola informada na criação; a tela recalcula/limpa o contexto de ano ao trocar de Unidade Escolar; Superadmin opera por escola selecionada; nenhum hardcode de escola. |
| IV. Design Tokens over Hardcoded Styles | Aviso e estado vazio usam somente tokens do `globals.css` (Atlas v6): `bg-warning/10`, `border-warning/40`, `text-foreground`, `text-muted-foreground`, `bg-card`, `border-border`. Zero hexadecimal, `bg-white`, `text-gray-*`, `border-slate-*`. |
| V. Dark Mode Compatibility | Todos os elementos alterados (filtro, estado vazio, aviso de bloqueio, ações) usam exclusivamente tokens compatíveis com `.dark`; nenhuma cor fixa. Teste de dark mode no quickstart. |
| VI. shadcn/ui as UI Standard | Reutiliza `Select` (filtro), `Button`, `EmptyState`, `PageSection`, `FilterBar`, `StatusBadge` (se necessário no aviso) e ícones `lucide-react`; nenhum controle nativo estilizado manualmente. |
| VII. Database Through Migrations | Nenhuma alteração estrutural: a regra lê `academico_anos_letivos.status` (já existente). Não há migration nem alteração manual de schema. |
| VIII. Auditability First | A criação de turma continua gerando o registro de auditoria existente (`registrarTurma('criar', ...)`), apenas após as validações; tentativas bloqueadas antes do insert não alteram dados e não geram operação. O bloqueio na tela é somente leitura. |
| IX. Feature-Based Architecture | Novo módulo neutro `src/lib/turmas-contexto.ts`; validação em `src/lib/actions/turmas.ts`; UI na página da feature `src/app/(app)/gestao-turmas/turmas/page.tsx`. Sem misturar features nem novas estruturas paralelas. |
| X. No New Patterns Without Approval | Nenhuma biblioteca nova, nenhum estado global novo, nenhuma API Route, nenhuma tabela nova, nenhum recurso de permissão novo. Reutiliza `useTabActive` (padrão já usado em `useListagem`/outras telas), `EmptyState`, `PageSection` e o padrão de aviso `bg-warning/10 border-warning/40` já usado no projeto. |
| XI. Design System First | Layout oficial de listagem preservado (`PageContainer > PageHeader + PageSection(Filtros) + FilterBar + PageSection(flush/flush-vazio)`): estado bloqueado via `EmptyState` oficial; aviso em listagem com os mesmos tokens de aviso do projeto; textos da escala tipográfica oficial (`text-[15px]` para descrição, `text-[13px]` para apoio). |

Nenhuma violação constitucional identificada; nenhuma exceção necessária (ver **Complexity Tracking**).

### Product Experience

| Princípio | Decisão de implementação |
|-----------|--------------------------|
| PE-101 | A tela mantém o objetivo de gerenciar turmas do ano em contexto; no ano não ativo não oferece ações que gravariam em outro ano. |
| PE-102 | O contexto é compreensível de imediato: o filtro exibe a situação do ano e, ao selecionar um ano não ativo, título + descrição do estado vazio/aviso explicam o motivo. |
| PE-103 | No ano ativo, "Nova Turma" (ação principal) e "Copiar Turmas" (secundária, `outline`) permanecem no mesmo lugar; no ano não ativo, ambas desaparecem em vez de aparecerem desabilitadas sem explicação, e a mensagem indica o próximo passo. |
| PE-402 | O bloqueio explica o problema e como resolvê-lo: informa o ano em planejamento e o ano ativo atual a encerrar/ativar (ou que é necessário ativar um ano), e o ano encerrado orienta a selecionar/ativar o ano ativo. |
| PE-501 | O estado vazio do ano não ativo orienta o próximo passo (concluir/ativar o ano letivo) em vez de sugerir criação/cópia impossíveis. |
| PE-502 | O estado vazio distingue explicitamente o bloqueio por situação do ano ("Ano letivo em planejamento"/"Ano letivo encerrado") do estado de busca/filtro sem resultado; com bloqueio ativo, o motivo prevalece sobre o texto de busca. |
| PE-601 | Bloqueio, motivo e filtro funcionam em qualquer dispositivo e largura, sem ação dependente de hover. |
| PE-602 | Mensagem e aviso quebram linha (`break-words`) e ocupam largura total; sem tabelas/grids novos de largura mínima; testado de 320 px a desktop sem rolagem horizontal. |
| PE-901 | A situação do ano aparece como texto no filtro/mensagem (não só cor); o aviso usa texto + ícone decorativo (`aria-hidden`). |
| PE-904 | No ano ativo, ações mantêm rótulo e propósito claros; no ano não ativo, a ausência é explicada pelo motivo visível; o filtro comunica a situação selecionada também pelo texto exibido no gatilho do `Select`. |
| PE-905 | Textos em português objetivo, com o nome do ano e o próximo passo; mensagens de erro da criação também em linguagem simples. |

Nenhuma decisão do plano contradiz os princípios selecionados. Não há trade-off pendente.

## Project Structure

### Documentation (this feature)

```text
specs/064-turmas-ano-planejamento/
├── spec.md              # Especificação funcional
├── plan.md              # Este arquivo (/speckit.plan)
├── research.md          # Decisões técnicas (Phase 0)
├── data-model.md        # Entidades, regras, mensagens e validações (Phase 1)
├── contracts/
│   ├── actions-turmas-contexto.md   # Módulo neutro + validação no createTurma
│   └── ui-turmas-contexto.md        # Filtro, bloqueio, estado vazio/aviso, acessibilidade
├── quickstart.md        # Validação end-to-end (cenários 3.1–3.12 + SQL)
├── checklists/
│   └── requirements.md  # Qualidade da spec
└── tasks.md             # Gerado por /speckit.tasks (não criado aqui)
```

### Source Code (repository root)

```text
src/
├── lib/
│   ├── turmas-contexto.ts                            # NOVO (neutro): tipos, rótulos de situação,
│   │                                                 # mensagens canônicas, opção do filtro e resolução do bloqueio
│   └── actions/
│       └── turmas.ts                                 # ALTERADO: createTurma valida ano letivo ativo da mesma escola
├── app/(app)/gestao-turmas/turmas/
│   └── page.tsx                                      # ALTERADO: situação no filtro, contexto do ano, ocultar ações,
│                                                     # estado vazio/aviso com motivo, guarda de abertura, refresh por aba
```

**Structure Decision**: manter o padrão feature-based já adotado: regras/textos puros no módulo neutro `src/lib/turmas-contexto.ts` (importável por cliente, servidor e smoke Node, respeitando a regra de que `'use server'` só exporta funções assíncronas); validação autoritativa na action existente `createTurma` de `src/lib/actions/turmas.ts`; UI e derivação do contexto na página existente de Turmas. Não há novas rotas, módulos de aba, recursos de permissão, componentes visuais novos, migrations ou alterações em `turmas-copia.ts`/`copia-turmas-button.tsx` (o fluxo de cópia existente é apenas ocultado no contexto bloqueado).

## Complexity Tracking

Nenhuma violação constitucional. Não há exceções a justificar.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| — | — | — |

## Phase 0 — Research (resumo)

Decisões completas em [research.md](./research.md). Principais:

1. **Contexto do ano (R-01)**: ano em contexto = filtro selecionado ou ano ativo padrão; situação lida da lista já carregada (`getAnosLetivosAdmin`) — troca de filtro não gera requisição extra; lista continua usando `anoEfetivo` como hoje.
2. **Módulo neutro (R-02)**: `src/lib/turmas-contexto.ts` centraliza `SituacaoAnoLetivo`, rótulos (`Ativo`, `Em planejamento`, `Encerrado`), `formatarOpcaoAnoLetivo`, `montarBloqueioAnoLetivo` (título/descrição por situação e ano ativo) e `MENSAGEM_CRIACAO_APENAS_ANO_ATIVO`; funções puras testáveis via Node.
3. **Bloqueio visual (R-03)**: quando `bloqueioAno` existe, ocultar "Nova Turma" e "Copiar Turmas" no estado vazio e nas ações do cabeçalho; estado vazio bloqueado tem prioridade sobre busca/filtro; com turmas listadas no ano não ativo, exibir aviso `role="status"` com tokens `bg-warning/10 border-warning/40` antes da listagem; `handleOpenNew` não abre o modal quando bloqueado.
4. **Validação no sistema (R-04)**: `createTurma` lê o ano letivo por ID (`id, school_id, status`); recusa se inexistente, de outra escola ou `status !== 'ativo'` com `MENSAGEM_CRIACAO_APENAS_ANO_ATIVO`; cópia já valida destino ativo e permanece inalterada.
5. **Escola/Superadmin (R-05)**: ao trocar de Unidade Escolar, limpar `anoLetivoFiltro`/ano carregado e recarregar contexto para não reaproveitar status de outra escola; bloqueio só se aplica quando há escola/ano em contexto (`!visaoAgregada`); visão agregada mantém o comportamento da spec 063.
6. **Atualização de status (R-06)**: `useTabActive` dispara recarga do contexto de anos ao reativar a aba (após primeira ativação), atualizando `anosLetivos`, `anoLetivo` e `etapas` sem bloquear a lista exibida; filtro inválido para a escola é descartado.
7. **Sem impacto colateral (R-07)**: nenhuma migration, dependência, rota, permissão ou alteração no Censo; nenhuma alteração de regra na Cópia de Turmas (spec 063); criação no ano ativo inalterada.
8. **Acessibilidade e responsividade (R-08)**: situação do ano como texto no `SelectItem` (lido no gatilho e por tecnologias assistivas); estado bloqueado via `EmptyState`; aviso com texto e ícone `aria-hidden`; sem largura mínima; `break-words`; testar 320 px e dark mode.
9. **Verificação (R-09)**: `tsc`, `eslint`, `next build`, smoke Node dos helpers puros (matriz de situações, mensagens com/sem ano ativo, rótulo do filtro) e quickstart manual.

## Phase 1 — Design & Contracts

Artefatos:

- [data-model.md](./data-model.md): entidades envolvidas (ano letivo, turma, contexto da tela), matriz de situação × ações/estado, textos canônicos, validações do servidor e invariantes; sem alteração estrutural de dados.
- [contracts/actions-turmas-contexto.md](./contracts/actions-turmas-contexto.md): exports do módulo neutro `turmas-contexto.ts` (tipos, constantes, helpers), contrato atualizado de `createTurma` (pré-condição, erro, efeitos, permissão) e garantias inalteradas de `copiarTurmas`.
- [contracts/ui-turmas-contexto.md](./contracts/ui-turmas-contexto.md): comportamento da página de Turmas (filtro com situação, matriz de visibilidade das ações, estado vazio bloqueado, aviso em listagem, guarda de abertura, troca de escola, recarga por aba, acessibilidade/responsividade).
- [quickstart.md](./quickstart.md): pré-requisitos, comandos de verificação, SQL de apoio, cenários 3.1–3.12 e matriz de rastreabilidade dos critérios de aceite.

### Ordem de implementação sugerida

1. Criar `src/lib/turmas-contexto.ts` com tipos, rótulos, mensagens e helpers puros; rodar smoke Node e `npx tsc --noEmit`.
2. Alterar `createTurma` em `src/lib/actions/turmas.ts` para validar o ano letivo ativo da mesma escola antes do insert.
3. Alterar `src/app/(app)/gestao-turmas/turmas/page.tsx`: rótulo do filtro com situação, derivação do ano em contexto e do bloqueio, ocultação das ações, estado vazio/aviso com motivo, guarda em `handleOpenNew`, limpeza/recalculo ao trocar de escola e recarga do contexto ao reativar a aba.
4. Verificação: `npx tsc --noEmit`, `npx eslint` nos arquivos novos/alterados, `npx next build`, smoke dos helpers puros e QA manual do [quickstart.md](./quickstart.md) (incluindo responsividade 320–1440 px, dark mode, Superadmin e permissões).

## Riscos e Mitigações

| Risco | Mitigação |
|-------|-----------|
| Ações aparecerem em um lugar e não em outro (estado vazio vs cabeçalho da lista) | Centralizar a condição `bloqueioAno` e aplicá-la nos dois pontos (empty state e `PageSection actions`); quickstart 3.1 cobre ano em planejamento vazio e 3.5 cobre ano não ativo com turmas legadas. |
| Busca/filtro de tipo esconder o motivo e mostrar "nenhuma turma encontrada" | Quando `bloqueioAno` existe, o estado bloqueado tem precedência sobre o estado de busca; FR-010 / quickstart 3.4. |
| Filtro preso a um ano de outra escola após trocar a Unidade Escolar (Superadmin) | Limpar `anoLetivoFiltro` e contexto ao mudar a escola e descartar filtro cujo ID não exista na nova lista de anos; recalcular bloqueio pela lista da escola atual. |
| Status do ano mudar em outra aba e a tela continuar bloqueada/liberada | Recarregar o contexto de anos ao reativar a aba (`useTabActive`, após primeira ativação), atualizando situação, ano ativo e etapas; quickstart 3.7. |
| Criação de turma em ano não ativo por chamada direta (fora da UI) | Validação autoritativa em `createTurma`: ano existe, pertence à mesma escola e `status === 'ativo'`, antes de qualquer insert/auditoria; quickstart 3.6. |
| Cópia gravar em ano em planejamento | Regra já existente em `copiarTurmas` (`destinoAno.status !== 'ativo'` → erro) permanece; botão oculto no contexto bloqueado; quickstart 3.8. |
| Regressão no fluxo do ano ativo ou na Cópia de Turmas (spec 063) | Nenhuma alteração em `turmas-copia.ts`/`copia-turmas-button.tsx`; no ano ativo as condições de exibição e handlers permanecem iguais; quickstart 3.3 e 3.9. |
| Visão agregada "Todas as escolas" do Superadmin bloquear ou usar status de outra escola | Bloqueio só é calculado quando há escola/ano em contexto (`!visaoAgregada`); visão agregada preserva o alerta de selecionar unidade da spec 063; quickstart 3.10. |
| Permissões alteradas por engano | Nenhuma mudança nas regras de `podeCopiar`/`pode.criar`; bloqueio por situação é independente e só oculta adicionalmente; quickstart 3.11. |
| Layout estourar em 320 px ou contraste ruim em dark mode | Textos longos com quebra natural no `EmptyState`/aviso; sem largura mínima nova; tokens oficiais com variantes `.dark`; quickstart 3.12. |
| Mensagens divergentes entre UI e servidor | Textos canônicos e resolução do bloqueio no módulo neutro `src/lib/turmas-contexto.ts`, importado pela página e pela action. |
