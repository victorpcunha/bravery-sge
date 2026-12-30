# Implementation Plan: Regras de Situação e Encerramento do Ano Letivo

**Branch**: `main` | **Date**: 2026-12-30 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/066-ano-letivo-regras/spec.md`

**Note**: This template is filled in by the `/speckit.plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

Corrigir as regras de situação do ano letivo no módulo **Gestão Acadêmica > Estrutura Acadêmica > Calendários**:

1. **Unicidade do ano letivo ativo**: cada escola pode ter no máximo um ano letivo `Ativo`. O modal "Novo Ano Letivo" só oferece `Ativo` quando não existe nenhum ano ativo; com ano ativo existente, exibe apenas `Em planejamento` (campo em leitura, sem a opção `Ativo`). A situação escolhida na criação é persistida exatamente como selecionada (corrige a conversão silenciosa para `planejamento`). A ativação de um ano em planejamento é bloqueada enquanto existir outro ano ativo, com mensagem que identifica o ano ativo e orienta encerrá-lo primeiro. Regras validadas de forma autoritativa no servidor, inclusive contra chamadas diretas e concorrência.
2. **Encerramento condicionado às turmas fechadas**: a ação "Encerrar" passa a existir somente para o ano `Ativo` (não mais para ano em planejamento) e só é permitida quando **todas as turmas vinculadas ao ano** estão com `fechada = true`. Havendo qualquer turma aberta (`fechada = false`), o encerramento é bloqueado no servidor e na interface, mantendo o ano ativo e exibindo um diálogo com a quantidade e os nomes de todas as turmas abertas. Ano sem turmas pode ser encerrado. A confirmação revalida o estado no servidor (cobre turma reaberta entre a pré-checagem e a confirmação).
3. **Data de término não encerra automaticamente**: `data_termino` é apenas informativa; nenhuma rotina, trigger, carregamento ou agendamento altera a situação pela data. O encerramento ocorre somente pela ação explícita, podendo ocorrer antes ou depois da data de término.
4. **Legado com vários anos ativos**: o sistema não corrige dados existentes automaticamente; sinaliza a inconsistência no card de Anos Letivos, bloqueia novas criações/ativações como ativo enquanto houver ativo e permite encerrar os ativos excedentes (com a regra de turmas fechadas) até restar um único ativo.
5. **Preservação**: permissões existentes, calendários, eventos, reativar/excluir ano, fluxos de Turmas/Cópia e auditoria atual permanecem inalterados; transições concluídas seguem registradas na auditoria (usuário, escola, data/hora, entidade, situação anterior/nova).

Abordagem técnica:
- **Módulo neutro** `src/lib/ano-letivo-regras.ts` (sem `'use server'`/Supabase): tipos, rótulos, listas de ativos/duplicados, opções de situação na criação, validações puras de criação/ativação/encerramento e mensagens canônicas (fonte única para UI, actions e smoke Node).
- **Migration** `supabase-migrations/patch_ano_letivo_regras.sql` (aplicar via SQL Editor): três RPCs PostgreSQL transacionais (`academico_ano_letivo_criar`, `academico_ano_letivo_ativar`, `academico_ano_letivo_encerrar`) com lock de transação por escola (`pg_advisory_xact_lock`) para garantir unicidade de ativo e bloqueio de encerramento mesmo sob concorrência; retornam JSON estruturado com código + dados (sem textos, mantidos no TS); sem alteração de tabelas/colunas.
- **Server Actions** em `src/lib/actions/calendarios.ts`: `createAnoLetivo` valida/usa RPC e persiste o status escolhido; `ativarAnoLetivo` (nova) valida/usa RPC; `getPendenciasEncerramentoAnoLetivo` (nova, leitura) retorna turmas abertas/status para a pré-checagem; `encerrarAnoLetivo` retorna união discriminada com `turmasAbertas` quando bloqueado; `updateAnoLetivo` não permite burlar regras de situação (delega transições aos caminhos validados). Auditoria e escopo por escola (`validarEscolaDaPessoa`) preservados/reforçados; nenhum recurso de permissão novo.
- **UI** em `TabCalendarios.tsx` + novo componente `src/components/calendarios/ano-letivo-encerramento-dialog.tsx` (Dialog oficial shadcn com mensagem, contagem e lista acessível de turmas abertas), aviso de legado no card, modal de criação condicional, matriz de ações por situação e revalidação da lista ao reativar a aba.

**1 migration; 0 novas dependências npm; 0 novas rotas/permissões; 0 alterações no Censo.**

## Technical Context

**Language/Version**: TypeScript 5.x + React 19.2, Next.js 16.2.4 (App Router, conforme `node_modules/next/dist/docs/`), Node.js 24.

**Primary Dependencies**: Next.js Server Actions, Supabase (`@supabase/supabase-js` via `getSupabaseAdmin()`), PostgreSQL/Supabase RPCs (padrão já usado em `justificativas_falta.sql`, `dashboard_personalizacao.sql`), shadcn/ui (`Dialog`, `DialogContent`, `DialogHeader`, `DialogTitle`, `DialogDescription`, `DialogFooter`, `Select`, `Input`, `Button`, `Card`), `StatusBadge`, `ConfirmDialog`, `EmptyState`, `useTabActive`, ícones `lucide-react` (`AlertTriangle`, `Calendar`, `Plus`, `Pencil`, `Trash2`, `ShieldAlert`), Sonner. Nenhuma dependência nova.

**Storage**: PostgreSQL (Supabase).
- **Migration nova** `supabase-migrations/patch_ano_letivo_regras.sql` (**aplicar via SQL Editor antes de publicar/testar**):
  - `academico_ano_letivo_criar(p_school_id UUID, p_descricao TEXT, p_data_inicio DATE, p_data_termino DATE, p_status TEXT) RETURNS JSONB`
  - `academico_ano_letivo_ativar(p_id UUID) RETURNS JSONB`
  - `academico_ano_letivo_encerrar(p_id UUID) RETURNS JSONB`
  - Todas `LANGUAGE plpgsql`, `CREATE OR REPLACE FUNCTION`, lock por escola via `pg_advisory_xact_lock(hashtext('academico_ano_letivo:' || v_school_id::text))`, `GRANT EXECUTE ... TO service_role`.
  - **Nenhuma alteração de tabela/coluna/índice**; tabelas existentes: `academico_anos_letivos` (`status` com CHECK `ativo|planejamento|encerrado`) e `turmas` (`ano_letivo_id`, `nome`, `fechada BOOLEAN NOT NULL DEFAULT false`).
  - Compatível com dados legados (2+ ativos) — sem índice único parcial; RPC bloqueia novas operações que criariam segundo ativo.

**Testing**: o projeto não possui suíte automatizada. Verificação por `npx tsc --noEmit`, `npx eslint` nos arquivos novos/alterados, `npx next build`, smoke Node dos helpers puros de `src/lib/ano-letivo-regras.ts` (sem banco) e QA manual guiado por [quickstart.md](./quickstart.md) (cenários 3.1–3.12 + SQL de apoio, incluindo RPCs/legado/concorrência).

**Target Platform**: Web — desktop predominante 1366×768; responsivo de 320 px a telas maiores; Light Mode e Dark Mode via tokens do Design System.

**Project Type**: Aplicação web single project (Next.js full-stack: Server Actions + client components).

**Performance Goals**:
- Abrir modal/alternar situação: sem requisição de rede (estado local), percebido em < 100 ms.
- Criar/ativar/encerrar: uma chamada RPC + leitura de escopo/auditoria; mesmo tempo atual de salvamento (≤ 2 s).
- Pré-checagem de encerramento: uma action de leitura com 2 queries em paralelo (ano + turmas), sem bloquear a tela (estado de verificação no botão).
- Mudança de situação refletida na interface imediatamente após sucesso, sem recarregar a página.

**Constraints**:
- Validação autoritativa no servidor/SQL: nenhuma tentativa por interface ou chamada direta pode resultar em dois anos ativos ou encerrar ano com turma aberta; bloqueios não gravam dados nem auditoria.
- `createAnoLetivo` DEVE persistir exatamente o `status` permitido escolhido (`planejamento` quando há ativo; `ativo`/`planejamento` quando não há ativo); nunca converter silenciosamente.
- `data_termino` nunca é usada para transição automática; não há cron/trigger/rotina; não impede encerramento manual.
- Encerramento só se aplica a ano `ativo`; todas as turmas do ano (`ano_letivo_id`) devem ter `fechada = true`; qualquer turma com `fechada = false` bloqueia e é listada por nome; ano sem turmas é permitido.
- Permissões existentes preservadas (`gestao-academica.estrutura-academica.calendarios` visualizar na tela; `exigirSessaoInterna` nas actions); nenhum recurso novo; escopo por escola reforçado com `validarEscolaDaPessoa`.
- Auditoria atual preservada (módulo `Estrutura Acadêmica — Anos Letivos`, entidade `academico_anos_letivos`, `registrarAuditoria`); bloqueios não auditam.
- Interfaces `'use server'` exportam somente funções assíncronas; tipos/helpers/constantes/textos ficam em `src/lib/ano-letivo-regras.ts` (neutro).
- Design tokens oficiais apenas (zero hex/`bg-white`/cinza hardcoded); dark mode por tokens; componentes shadcn oficiais; mensagens com texto/estrutura (não só cor); 320 px ao desktop sem rolagem horizontal.
- Sem novas dependências npm, rotas, permissões, alterações no Censo ou em calendários/eventos.

**Scale/Scope**: 2–10 anos letivos por escola; ~10–100 turmas por ano; 1 migration (3 funções); 1 módulo neutro novo; 1 componente de diálogo novo; 3 arquivos de código alterados (`calendarios.ts`, `TabCalendarios.tsx`, e o próprio módulo/componente); 0 novas rotas/permissões/deps npm.

## Constitution & Product Experience Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Constitution

| Princípio | Conformidade |
|-----------|--------------|
| I. Server Actions First | Toda lógica de negócio/leitura/escrita continua em Server Actions (`src/lib/actions/calendarios.ts`). As três RPCs SQL são apenas mecanismo de atomicidade transacional para persistência, chamadas exclusivamente pelas actions (mesmo padrão de `aplicar_justificativa_periodo`/RPCs de sessão no projeto); não há API Routes. Helpers puros e mensagens em `src/lib/ano-letivo-regras.ts` (neutro). Sem API Routes. |
| II. Security First | Todas as actions mantêm `exigirSessaoInterna({ tocarPresenca: false })` e as mutações/leitura nova validam escopo da escola (`validarEscolaDaPessoa`). A validação de unicidade/encerramento é autoritativa no servidor/SQL; a UI é complementar. Nenhuma mensagem expõe detalhes internos/autenticação; permissões existentes preservadas (spec FR-025). |
| III. Multi-Tenant by Design | Unicidade de ativo, lock transacional e verificação de turmas são por `school_id`/ano da escola. `validarEscolaDaPessoa` impede operação em escola de terceiros (superadmin livre). Superadmin recalcula contexto por Unidade Escolar selecionada; sem hardcode. |
| IV. Design Tokens over Hardcoded Styles | Aviso de legado (`bg-warning/10`, `border-warning/40`), diálogo (`bg-card`, `border-border`, `bg-muted`), textos (`text-foreground`, `text-muted-foreground`, `text-destructive`) usam somente tokens do `globals.css`. Zero hex/`bg-white`/`text-gray-*`. |
| V. Dark Mode Compatibility | Todos os elementos novos/alterados usam tokens compatíveis com `.dark`; sem cores fixas; teste de dark mode no quickstart 3.11. |
| VI. shadcn/ui as UI Standard | Reutiliza `Dialog` (Radix), `Select`, `Input`, `Button`, `Card`, `StatusBadge`, `ConfirmDialog`; lista de turmas em `ul/li` sem controle nativo estilizado. Nenhum componente base novo. |
| VII. Database Through Migrations | As três funções SQL são criadas exclusivamente em `supabase-migrations/patch_ano_letivo_regras.sql`; nenhuma alteração manual de schema; sem mudança de tabelas/colunas. Convenções (`status`, `nome`, `descricao`) preservadas. |
| VIII. Auditability First | `createAnoLetivo`, `ativarAnoLetivo`, `encerrarAnoLetivo` e reativação via `updateAnoLetivo` registram `registrarAuditoria` (`criar`/`editar`, módulo `Estrutura Acadêmica — Anos Letivos`, entidade `academico_anos_letivos`, snapshots anterior/novo retornados pela RPC). Bloqueios não geram auditoria nem dados. |
| IX. Feature-Based Architecture | Regra pura em `src/lib/ano-letivo-regras.ts`; actions existentes em `src/lib/actions/calendarios.ts`; componente de feature em `src/components/calendarios/ano-letivo-encerramento-dialog.tsx`; tela existente em `src/app/(app)/gestao-academica/estrutura-academica/TabCalendarios.tsx`. Sem estruturas paralelas. |
| X. No New Patterns Without Approval | Nenhuma biblioteca nova, estado global novo, API Route, tabela ou permissão nova. Reutiliza RPCs SQL (padrão já aprovado no projeto), `Dialog`/`ConfirmDialog` oficiais, `useTabActive` (padrão existente) e Sonner. |
| XI. Design System First | Layout da aba Calendários preservado; aviso/estado e diálogo usam componentes oficiais e escala tipográfica vigente (`text-[15px]` descrição, `text-[13px]` apoio, `font-display` no título do diálogo); reutilização antes de criação; documentação do componente novo no contrato de UI. |

Nenhuma violação constitucional identificada; nenhuma exceção necessária (ver **Complexity Tracking**).

### Product Experience

| Princípio | Decisão de implementação |
|-----------|--------------------------|
| PE-101 | A tela de Calendários mantém seu objetivo de gerenciar anos letivos, calendários e eventos; as regras impedem ações incoerentes com a situação do ano. |
| PE-102 | A situação de cada ano fica visível no seletor/cartão (`Ativo`, `Em planejamento`, `Encerrado`); ao selecionar um ano, as ações exibidas e a linha de apoio explicam seu contexto. |
| PE-103 | Ações válidas (`Ativar`, `Encerrar`, `Novo Ano Letivo`) permanecem claramente identificáveis; `Encerrar` some para ano em planejamento; `Ativar` aparece em planejamento e é bloqueado com mensagem clara se houver outro ativo. |
| PE-402 | Bloqueios explicam problema e próximo passo: ativação informa o ano ativo existente e que deve ser encerrado; encerramento lista as turmas abertas e diz para fechá-las; criação com ativo explica que o novo ano é em planejamento. |
| PE-501 | O modal de criação com ano ativo orienta que o novo ano será criado em planejamento, sem oferecer a opção inválida "Ativo". |
| PE-601 | Modal, aviso, linha de apoio, botões e diálogo de bloqueio operáveis em celular/tablet/desktop, sem depender de hover. |
| PE-602 | Botões com `flex-wrap`; textos/listas com `break-words`; lista do diálogo com rolagem vertical interna (`max-h-60 overflow-y-auto`); sem largura mínima nova; testado de 320 px a desktop. |
| PE-901 | Situação, aviso e bloqueio comunicados por texto + ícone `aria-hidden`/badge com texto; não dependem apenas de cor; diálogo com título/descrição acessíveis via Radix. |
| PE-904 | Ações mantêm rótulo e propósito claros; quando impedidas, o motivo aparece em linha de apoio/toast/diálogo; o campo Situação em leitura comunica "Em planejamento". |
| PE-905 | Textos em português objetivo: "Já existe um ano letivo ativo (2026). Encerre o ano ativo antes de ativar o novo ano.", "Ainda existem N turma(s) aberta(s) no ano letivo. Feche todas as turmas antes de encerrar o ano letivo.", "Não é possível encerrar o ano letivo". |

Nenhuma decisão do plano contradiz os princípios selecionados. Não há trade-off pendente.

## Project Structure

### Documentation (this feature)

```text
specs/066-ano-letivo-regras/
├── spec.md              # Especificação funcional (aprovada para planejamento)
├── plan.md              # Este arquivo (/speckit.plan)
├── research.md          # Decisões técnicas (Phase 0)
├── data-model.md        # Entidades, transições, RPCs, mensagens e regras (Phase 1)
├── contracts/
│   ├── actions-ano-letivo.md   # Módulo neutro + RPCs + Server Actions + auditoria
│   └── ui-ano-letivo.md        # Modal, aviso, matriz de ações, diálogo, acessibilidade
├── quickstart.md        # Validação end-to-end (cenários 3.1–3.12 + SQL)
├── checklists/
│   └── requirements.md  # Qualidade da spec
└── tasks.md             # Gerado por /speckit.tasks (não criado aqui)
```

### Source Code (repository root)

```text
supabase-migrations/
└── patch_ano_letivo_regras.sql              # NOVO: 3 RPCs transacionais (criar/ativar/encerrar) + GRANTs

src/
├── lib/
│   ├── ano-letivo-regras.ts                 # NOVO (neutro): tipos, rótulos, regras puras, mensagens canônicas
│   └── actions/
│       └── calendarios.ts                   # ALTERADO: create/update + ativar/getPendencias/encerrar
├── components/
│   └── calendarios/
│       └── ano-letivo-encerramento-dialog.tsx  # NOVO (client): diálogo de bloqueio com lista de turmas abertas
└── app/(app)/gestao-academica/estrutura-academica/
    └── TabCalendarios.tsx                   # ALTERADO: modal condicional, aviso legado, ações por situação,
                                             # pré-checagem/confirmação de encerramento, refresh por aba
```

**Structure Decision**: manter o padrão feature-based do projeto: regra pura e mensagens no módulo neutro `src/lib/ano-letivo-regras.ts` (importável por UI, actions e smoke Node); persistência transacional nas RPCs da migration `patch_ano_letivo_regras.sql` chamadas apenas pelas Server Actions existentes em `src/lib/actions/calendarios.ts`; UI na tela existente `TabCalendarios.tsx` e novo diálogo oficial em `src/components/calendarios/ano-letivo-encerramento-dialog.tsx`. Sem novas rotas, recursos de permissão, tabelas ou dependências.

## Complexity Tracking

Nenhuma violação constitucional. Não há exceções a justificar.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| — | — | — |

## Phase 0 — Research (resumo)

Decisões completas em [research.md](./research.md). Principais:

1. **Regras e textos no módulo neutro (R-01)**: `src/lib/ano-letivo-regras.ts` centraliza `SituacaoAnoLetivo`, rótulos, detecção de ativos/duplicados, opções de criação, validações puras de criação/ativação/encerramento e mensagens canônicas (sem `'use server'`/Supabase), testável em Node.
2. **Persistência atômica via RPC (R-02)**: `patch_ano_letivo_regras.sql` cria `academico_ano_letivo_criar/ativar/encerrar` com `pg_advisory_xact_lock` por escola; retornos JSON com `ok`/`codigo`/dados (sem textos); sem alteração de schema e compatível com legado duplicado (sem índice único parcial).
3. **Actions (R-03)**: `createAnoLetivo` usa RPC e persiste o status escolhido; `ativarAnoLetivo` (nova) usa RPC; `getPendenciasEncerramentoAnoLetivo` (nova, leitura) retorna status/turmas abertas; `encerrarAnoLetivo` retorna união discriminada (com `turmasAbertas`); `updateAnoLetivo` delega transições de status para não permitir bypass; auditoria e `validarEscolaDaPessoa` aplicadas; permissões existentes preservadas.
4. **Detalhes da RPC (R-02/data-model)**: criação bloqueia segundo ativo e segundo planejamento; ativação exige status `planejamento` e nenhum outro ativo; encerramento exige status `ativo` e consulta turmas abertas (`COALESCE(fechada, false) = false`) ordenadas por nome; sucesso retorna `anterior` e `ano` para auditoria fiel.
5. **UI (R-04)**: modal sem opção `Ativo` quando há ano ativo (campo em leitura "Em planejamento" + apoio); sem ativo oferece ambas e envia a escolhida; aviso `role="status"` de legado duplicado; `Encerrar` só para ativo; `Ativar` só para planejamento com pré-checagem + linha de apoio quando há outro ativo; clique em Encerrar executa pré-checagem (`getPendencias...`), abrindo confirmação ou diálogo de bloqueio; confirmação revalida e, se bloqueada, abre diálogo com lista revalidada; recarrega anos ao reativar a aba (`useTabActive`) preservando seleção.
6. **Diálogo de bloqueio (R-04/UI contract)**: novo componente com `Dialog` oficial, título/descrição, contagem, lista `ul` rolável com todos os nomes (sem truncar) e botão "Entendi"; tokens oficiais/dark mode/320 px.
7. **Data de término (spec/R-03)**: nenhuma alteração em agendamentos/triggers; a data não muda status e não impede encerramento manual.
8. **Verificação (R-05)**: `tsc`, `eslint`, `next build`, smoke Node dos helpers puros e QA manual do [quickstart.md](./quickstart.md), incluindo chamadas diretas/concorrência, legado duplicado, corrida de turma reaberta e regressão.

## Phase 1 — Design & Contracts

Artefatos:

- [data-model.md](./data-model.md): tabelas existentes usadas, definição de turma aberta, matriz de transições e códigos de bloqueio, contratos das 3 RPCs (entradas/saídas JSON), helpers do módulo neutro, mensagens canônicas, consultas de leitura e exemplos.
- [contracts/actions-ano-letivo.md](./contracts/actions-ano-letivo.md): exports do módulo neutro, RPCs e invariantes, assinaturas/retornos das Server Actions (incluindo uniões discriminadas de encerramento/pendências e anti-bypass em `updateAnoLetivo`), auditoria, permissões/escopo e mapeamento de erros.
- [contracts/ui-ano-letivo.md](./contracts/ui-ano-letivo.md): comportamento do card de Anos Letivos, matriz de ações por situação, modal de criação condicional, fluxo de pré-checagem/confirmação de encerramento, contrato do diálogo `AnoLetivoEncerramentoDialog`, atualização de estado/aba, acessibilidade/responsividade/dark mode.
- [quickstart.md](./quickstart.md): pré-requisitos (migration via SQL Editor), comandos de verificação, SQL de apoio, smoke dos helpers puros, cenários 3.1–3.12 e matriz de rastreabilidade FR/SC.

### Ordem de implementação sugerida

1. Criar `supabase-migrations/patch_ano_letivo_regras.sql` (3 RPCs + grants) e aplicar via SQL Editor no ambiente de teste.
2. Criar `src/lib/ano-letivo-regras.ts` (tipos, rótulos, validações puras e mensagens canônicas); rodar smoke Node e `npx tsc --noEmit`.
3. Alterar `src/lib/actions/calendarios.ts`: `createAnoLetivo` via RPC com status real; nova `ativarAnoLetivo`; nova `getPendenciasEncerramentoAnoLetivo`; `encerrarAnoLetivo` com união discriminada; `updateAnoLetivo` sem bypass de status; auditoria/escopo.
4. Criar `src/components/calendarios/ano-letivo-encerramento-dialog.tsx`.
5. Alterar `src/app/(app)/gestao-academica/estrutura-academica/TabCalendarios.tsx`: modal condicional, aviso de legado, ações por situação, linha de apoio de ativação, fluxo de pré-checagem/confirmação/encerramento e diálogo de bloqueio, refresh por aba, rótulos/estados.
6. Verificação: `npx tsc --noEmit`, `npx eslint` nos arquivos novos/alterados, `npx next build`, smoke Node dos helpers puros e QA manual do [quickstart.md](./quickstart.md) (incluindo RPCs diretas/concorrência, legado, 320 px/dark mode/teclado, auditoria e regressão).

## Riscos e Mitigações

| Risco | Mitigação |
|-------|-----------|
| Corrida entre dois usuários criando/ativando anos e gerando 2 ativos | Lock transacional por escola (`pg_advisory_xact_lock`) dentro das RPCs + validações no SQL; quickstart 3.10.1. |
| Criação direta como "Ativo" voltar a ser convertida silenciosamente para planejamento | UI envia `anoForm.status` real; action valida status permitido e usa RPC de criação que insere `p_status`; quickstart 3.1/3.2. |
| Encerramento liberado com turma aberta por chamada direta ou estado desatualizado | RPC revalida turmas no momento da transação; `updateAnoLetivo` delega ao mesmo caminho; confirmação chama ação que revalida; quickstart 3.4/3.10.2. |
| Turma reaberta (ou fechada) entre a pré-checagem e a confirmação | Pré-checagem é apenas UX; `encerrarAnoLetivo`/RPC revalidam ao confirmar e retornam `turmas_abertas` atualizado, abrindo o diálogo com a lista revalidada; quickstart 3.10.2. |
| Migration não aplicada antes do deploy (actions chamam RPC inexistente) | Pré-requisito explícito no quickstart e na entrega: aplicar `patch_ano_letivo_regras.sql` via SQL Editor antes de publicar/testar. |
| Dados legados com 2+ anos ativos quebrarem no primeiro acesso/criação | Sem índice único/limpeza automática; UI sinaliza; RPCs bloqueiam novas ativações/criação como ativo mas permitem encerrar ativos excedentes; quickstart 3.9. |
| Regra de turma aberta divergente entre UI e servidor | Definição única `fechada !== true`/`COALESCE(fechada,false)=false`, queries por `ano_letivo_id`, helper puro `analisarEncerramentoAnoLetivo` e RPC; mensagens canônicas no módulo neutro. |
| `updateAnoLetivo` ou chamada direta burlar as regras | Delegação obrigatória de qualquer alteração de `status` para os caminhos validados/RPCs; transição inválida lança erro sem gravar; quickstart 3.3/3.4 direct calls. |
| Lista longa de turmas abertas estourar layout ou esconder nomes | Diálogo com `max-h-60 overflow-y-auto`, `ul` com nomes completos (`break-words`), contagem visível; quickstart 3.11 (320 px e muitos itens). |
| Ano em planejamento continuar oferecendo "Encerrar" ou ser encerrado direto | Matriz de ações restringe Encerrar a `ativo`; RPC/`updateAnoLetivo` retornam `ano_nao_ativo`/erro para ano não ativo; quickstart 3.11/3.12. |
| Data de término voltar a influenciar situação | Nenhum código/cron/trigger usa data para transição; QA 3.8 com data passada confirma status Ativo até ação manual. |
| Regressão em calendários/eventos, permissões ou fluxos de turmas | Escopo restrito a anos letivos/regras; `getAnosLetivos` e mutações de calendário/evento inalteradas; testes de regressão 3.12; sem recursos de permissão novos. |
| Erros de negócio não exibirem mensagem em produção (Server Actions) | Ações de criação/ativação usam o padrão atual `throw Error` capturado com `error.message` (já validado no projeto); bloqueios de encerramento retornam objeto estruturado (sem depender de mensagem de erro lançada). |

## Phase 1 — Reavaliação da Constituição e Product Experience (pós-design)

- Nenhum artefato de design (data-model, contracts, quickstart) introduziu alteração de schema, nova dependência, nova rota, nova permissão ou novo padrão arquitetural.
- As RPCs ficam restritas a atomicidade transacional chamadas pelas Server Actions; a lógica de negócio e as mensagens permanecem no módulo neutro/actions, preservando a Constituição I e II.
- Todos os princípios PE referenciados em `spec.md` têm decisão correspondente no plano e nos contratos de UI.
- Nenhuma violação constitucional pendente; gate aprovado.
