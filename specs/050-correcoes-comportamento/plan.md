# Implementation Plan: Correções de Comportamento — Lançamentos, Sessão e Listagens

**Branch**: `main` | **Date**: 2026-12-10 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/050-correcoes-comportamento/spec.md`

**Note**: This plan was produced by `/speckit.plan`. O escopo foi refinado após teste do usuário: gravação **somente na confirmação** (blur/Enter/troca de contexto), sem auto-save durante a digitação e sem requisição quando não há alteração. Inclui guarda de sessão/rota de UI e a dívida de segurança P1 documentada.

## Summary

Corrigir três classes de estado intermediário que fazem a interface "piscar" e, no caso dos lançamentos, persistirem um valor diferente do digitado:

1. **Lançamentos** — substituir o padrão "resposta do servidor reescreve o estado local" por um primitivo de escrita com rascunho local, fila single-flight por campo, geração de requisição e descarte de respostas antigas. Piloto obrigatório em `avaliacoes-numericas.tsx`, validado com throttle antes do rollout.
2. **Sessão e acesso** — gate de sessão no layout interno, `resolved` explícito no hook de permissões, esqueleto de sidebar enquanto as permissões carregam, e uma **única** definição de navegação/acesso que alimenta menu e guarda de rota.
3. **Listagens** — hook único de carregamento com `hasLoadedOnce`, atualização em segundo plano, descarte de respostas fora de ordem e busca com debounce real; aplicado em ondas, começando por Turmas, Alunos Matriculados, Quadro de Aulas, Usuários e Faturamento.

Entregável adicional: relatório de causas, auditoria de telas, matriz de acesso por URL e registro dos dois problemas de segurança de prioridade alta.

**Nenhuma migration, nenhuma dependência npm nova, nenhuma alteração de regra de negócio.**

## Technical Context

**Language/Version**: TypeScript 5.x · React 19.2.4 · Next.js 16.2.4 (App Router)

**Primary Dependencies**: `@supabase/supabase-js` 2.105 (auth client + server actions com cliente administrativo) · shadcn/ui + `radix-ui` · Tailwind CSS v4 · `lucide-react` · `sonner` · `zod` 4

**Storage**: PostgreSQL via Supabase. Esta feature **não altera schema**: o único ajuste de persistência é a action de avaliação por indicadores aceitar atualização parcial de campos.

**Testing**: `npx tsc --noEmit`, `npx next build`, `npx eslint` e validação manual instrumentada no navegador (DevTools com throttling e painel Network) contra o dev server em `http://localhost:3000`. O repositório não possui runner de testes automatizados; não será introduzido nesta entrega.

**Target Platform**: Aplicação web, navegadores modernos; desktop predominante (1366×768) com suporte responsivo já existente.

**Project Type**: Aplicação web full-stack Next.js; toda leitura/escrita passa por server actions (`src/lib/actions/`).

**Performance Goals**:
- 1 requisição de listagem ao abrir cada tela prioritária; 0 recargas automáticas nos 5 s seguintes.
- 0 substituições de conteúdo por esqueleto após o primeiro carregamento.
- Busca por texto consulta uma vez por pausa de digitação (300 ms).
- Nenhuma regressão perceptível de valor em campos com latência simulada de 1 s.

**Constraints**:
- Porta de execução: **3000** (dev server já em execução; `package.json` usa `next dev`).
- Sem novas dependências, sem novas bibliotecas de estado, sem migrations.
- Gravar somente na confirmação (blur/Enter/troca de contexto), sem auto-save durante a digitação (refinamento aprovado após teste do usuário).
- Preservar Design System, tokens, dark mode e componentes oficiais.
- Não corrigir autorização no servidor nem o acesso amplo de usuário sem perfil nesta entrega (dívida P1 documentada).

**Scale/Scope**:
- 3 áreas de problema; 7 grupos de campos de lançamento; 1 gate de sessão; 1 manifesto de navegação/acesso; 1 guarda de rota; 5 telas de listagem prioritárias + demais listagens; 1 relatório.
- 0 migrations · 0 dependências novas.

## Constitution & Product Experience Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Constitution

| Princípio | Avaliação | Evidência / decisão |
|---|---|---|
| I. Server Actions First | PASS | Nenhuma lógica de negócio nova. Leitura e escrita continuam em `src/lib/actions/`. Única mudança de contrato: atualização parcial em `salvarAvaliacaoIndicador`. |
| II. Security First | **PASS com exceção documentada** | A spec exige bloqueio de rota, que será feito na interface. A autorização autoritativa no servidor **não** é corrigida aqui (dívida P1 registrada). A feature não amplia o problema: mantém o comportamento atual e não cria novo acesso. Exceção registrada em Complexity Tracking e no relatório. |
| III. Multi-Tenant by Design | PASS | `resolved` de permissões é por usuário + escola; troca de escola recalcula navegação e acesso; nenhuma consulta global nova. |
| IV. Design Tokens | PASS | Esqueleto de sidebar e estados de acesso negado usam `bg-muted`, `text-muted-foreground`, `border-border`. |
| V. Dark Mode | PASS | Componentes em tokens; nenhuma cor fixa. |
| VI. shadcn/ui as UI Standard | PASS | Reuso de `Skeleton`, `EmptyState`, `Button`, `Input`, `Tooltip`. Nenhum nativo estilizado manualmente. |
| VII. Database Through Migrations | PASS | 0 alterações estruturais. |
| VIII. Auditability First | PASS | Auditar continua sendo responsabilidade das actions; a alteração parcial de indicadores mantém o registro agregado existente. |
| IX. Feature-Based Architecture | PASS | Hooks em `src/hooks/`, definição de navegação em `src/lib/`, guarda em `src/components/tabs/`, primitivos de lançamento em `src/hooks/`. |
| X. No New Patterns Without Approval | **PASS com aprovação registrada** | Dois hooks compartilhados (`useCampoPersistido`, `useListagem`) e um manifesto de navegação/acesso são padrões novos. Foram explicitamente aprovados na discussão desta entrega (ajustes 1–3). |
| XI. Design System First | PASS | Reuso máximo. `SidebarSkeleton` é composição de `Skeleton`; se promovido a oficial, será documentado em `specs/002-design-system/catalog.md`. |

**Gate result**: PASS, com duas exceções documentadas (II e X).

### Product Experience

| Princípio da spec | Decisão de implementação |
|---|---|
| PE-101/102/103 | Cada tela mantém seu layout; o gate e o guarda apenas alteram estados de carregamento/permissão, sem introduzir novas ações. |
| PE-301/302/303 | Listagens continuam no layout oficial; filtros e listagem no mesmo container; retorno preserva dados. |
| PE-304 | Edição não é interrompida: recargas do servidor não substituem rascunho pendente. |
| PE-401 | Nenhum fluxo destrutivo é alterado. |
| PE-402/405 | Falha de salvamento mantém o rascunho e oferece nova tentativa; estado "não salvo" visível. |
| PE-403/404 | Indicador de "Salvando…" / "Salvo às…" preservado e ampliado; atualização de listagem em segundo plano com indicador discreto. |
| PE-501/502 | `EmptyState` oficial para acesso negado, sem cadastros e filtro sem resultado. |
| PE-703 | Contexto (escola/ano/filtros) permanece visível durante a atualização. |
| PE-704 | Menu e guarda derivados do mesmo manifesto, eliminando divergência. |
| PE-901/904 | Estado de salvamento e de acesso negado comunicados por texto e ícone, não só cor. |
| PE-902 | Fila e guarda não capturam teclado; foco e tab permanecem no padrão shadcn. |
| PE-905 | Mensagens reutilizam textos existentes do domínio. |

**Gate result**: PASS.

## Project Structure

### Documentation (this feature)

```text
specs/050-correcoes-comportamento/
├── plan.md              # Este arquivo
├── research.md          # Fase 0 — decisões e alternativas
├── data-model.md        # Fase 1 — entidades de estado e regras
├── quickstart.md        # Fase 1 — roteiro de validação
├── contracts/
│   ├── access-navigation.md
│   ├── field-persistence.md
│   ├── listings.md
│   └── report.md
├── checklists/
│   └── requirements.md
└── spec.md
```

### Source Code (repository root)

```text
src/
├── app/
│   ├── (app)/
│   │   ├── layout.tsx                      # recebe o gate de sessão
│   │   └── ...
│   └── login/page.tsx                      # inalterado
├── components/
│   ├── providers/
│   │   └── app-auth-gate.tsx               # NOVO — sessão observada antes do shell
│   ├── layout/
│   │   ├── sidebar.tsx                     # consome o manifesto; skeleton
│   │   └── sidebar-skeleton.tsx            # NOVO — composição de Skeleton
│   ├── tabs/
│   │   ├── tab-workspace.tsx               # guarda aplicada no EntryPane
│   │   └── tab-access-guard.tsx            # NOVO — bloqueio de rota
│   ├── diario-classe/
│   │   ├── avaliacoes-numericas.tsx        # PILOTO — nota + recuperações
│   │   ├── avaliacao-indicadores.tsx       # rollout — nível + observação
│   │   ├── frequencia-por-dia.tsx          # rollout
│   │   ├── frequencia-por-aula.tsx         # rollout
│   │   └── parecer-descritivo.tsx          # rollout — parecer
│   └── conselho-classe/
│       └── conselho-classe-linha-disciplina.tsx  # rollout — nota + parecer
├── hooks/
│   ├── use-permissoes.ts                   # ganha `resolved`; dedupe de request
│   ├── use-campo-persistido.ts             # NOVO — rascunho + fila single-flight
│   └── use-listagem.ts                     # NOVO — first load + refresh + seq
├── lib/
│   ├── navegacao.tsx                       # NOVO — manifesto único
│   ├── route-access.ts                     # NOVO — módulo → acesso (derivado)
│   ├── salvamento-fila.ts                  # NOVO — núcleo puro da fila
│   └── actions/
│       └── avaliacoes-indicadores.ts       # atualização parcial
└── components/layout/
    ├── search-input.tsx                    # debounce corrigido
    └── filter-bar.tsx                      # searchDebounceMs
```

**Structure Decision**: projeto único Next.js. Os novos artefatos seguem a divisão já existente: estado reutilizável em `src/hooks`, regras puras em `src/lib`, composições de layout em `src/components/layout`, integração com abas em `src/components/tabs`.

> **Nota Next.js 16**: antes de codificar, confirmar nos guias locais `node_modules/next/dist/docs/` apenas o que for tocado — `useSearchParams`/Suspense na guarda e no layout. A feature não introduz APIs novas do framework.

## Implementation Strategy

### Fase 0 — Reprodução instrumentada (bloqueante)

Executar em `http://localhost:3000`, sem reiniciar o servidor:

1. **Lançamentos** — throttle Slow 3G; digitar `4`, apagar, digitar `5`; registrar Network, estado de feedback e o valor final na tabela de notas.
2. **Sessão** — aba anônima/cache limpo; capturar os primeiros ~3 s; repetir com perfil restrito.
3. **Listagens** — Network limpo em Turmas; contar requisições ao montar, ao trocar filtro e ao retornar à aba.
4. Registrar evidências no relatório, inclusive sintomas que não reproduzirem.

**Saída**: seção "Reprodução" do relatório.

### Fase 1 — Sessão, navegação e rota

1. `use-permissoes.ts`: adicionar `resolved` (permissões conhecidas para usuário + escola atuais); "sem escola" deixa de valer como carregado; compartilhar a promise em voo por `(email, schoolId)`.
2. `app-auth-gate.tsx` + `(app)/layout.tsx`: `loading` → tela neutra; sem `user` → `replace('/login')` sem montar shell; com `user` → shell.
3. `navegacao.tsx`: manifesto único com módulos, ícones, hrefs, submenus e regra de acesso (`anyOf` de recursos · `superadmin` · `público` · `oculto`).
4. `route-access.ts`: `MODULE_ACCESS: Record<TabModuleId, Acesso>` derivado do manifesto. Tipagem completa garante que todo módulo de `tab-routes` tenha regra (inclui `/docentes`, hoje órfã).
5. `sidebar.tsx`: renderiza o manifesto; remove `showAll` e os `if` de Auditoria/Escolas/Documentos; `!resolved` → `sidebar-skeleton.tsx`.
6. `tab-access-guard.tsx` dentro de `EntryPane`: `!resolved` → esqueleto; negado → `EmptyState` ShieldAlert. Cobre clique no menu e URL digitada, inclusive sub-telas.
7. Teste da matriz rota × perfil com 3 perfis (sem permissão, parcial, superadmin).

**Aceite**: FR-015 a FR-030; SC-004 a SC-006.

### Fase 2 — Lançamentos

**2.1 Núcleo puro** — `src/lib/salvamento-fila.ts`:
- chave de célula; valor pendente; geração; `inFlight`;
- `agendar(chave, valor)`, `flush(chave)`, `descartarSeObsoleto(chave, geracao)`;
- coalescência: uma escrita em voo + última pendente;
- unidade de teste manual por script/inspeção (sem runner novo).

**2.2 Piloto** — `use-campo-persistido.ts` + `avaliacoes-numericas.tsx`:
- `display = rascunho ?? valorServidor`;
- nota e recuperações (avaliação/período/final);
- gravação **somente** na confirmação (blur/Enter/troca de contexto); sem auto-save durante a digitação;
- sem requisição quando o valor confirmado é igual ao último salvo/carregado;
- chave de dados `turma|disciplina|período` para que `pessoaId` chegando tarde não recarregue a grade;
- merge de recarga que preserva rascunhos pendentes;
- validação de faixa sem impedir a digitação;
- "Salvando…" apenas após a confirmação; "Salvo às…" após o sucesso.

**2.3 Portão de validação do primitivo** (antes do rollout):

| Teste | Critério |
|---|---|
| Digitar/apagar/digitar com throttling | valor nunca regride |
| Duas células em paralelo | sem interferência |
| Escrita antiga após edição | ignorada |
| Falha de rede | rascunho mantido + retry |
| Troca de disciplina/período com pendência | sem escrita órfã |
| Última linha no banco | igual ao último valor confirmado |

Somente com os seis verdes o hook é aplicado ao restante.

**2.4 Rollout** — indicadores (nível + observação com atualização parcial na action), frequência por dia, frequência por aula, parecer descritivo e conselho de classe (pendências independentes por campo).

**Aceite**: FR-001 a FR-014; SC-001 a SC-003.

### Fase 3 — Listagens (ondas)

`use-listagem.ts`: `hasLoadedOnce`, `refreshing`, `requestSeq`, busca debounced (300 ms) e revalidação silenciosa em `useTabActive`.

- **Onda 1**: Turmas, Alunos Matriculados, Quadro de Aulas, Usuários (lista + KPIs em uma base), Faturamento (Visão Geral, Cobranças, Configuração).
- **Onda 2**: Comunicados, Plano de Ensino, Estrutura/Matrizes, Métodos, Perfis, Escolas, Ocorrências.
- **Onda 3 (segunda etapa)**: 9 telas de BNCC — debounce + `requestSeq`, sem refatorar carregamento.

Regra comum: resolver ano/escola **antes** da primeira busca; `load` depende apenas de escola, ano, tipo e busca debounced; esqueleto só em `!hasLoadedOnce`; atualização posterior com dados visíveis e indicador discreto.

Correções de base: `SearchInput` (cleanup inválido no `onChange`) e `FilterBar` (`searchDebounceMs`).

**Aceite**: FR-031 a FR-043; SC-007 a SC-010.

### Fase 4 — Relatório e documentação

`specs/050-correcoes-comportamento/relatorio.md` (ou seção equivalente aprovada) contendo: causas com `arquivo:linha`, reprodução antes/depois, tabela de telas auditadas, matriz rota × perfil e a seção de dívida P1. Atualizar `specs/002-design-system/catalog.md` se `SidebarSkeleton` for promovido a componente oficial.

## Risks & Mitigations

| Risco | Impacto | Mitigação |
|---|---|---|
| Divergência entre manifesto e `tab-routes` | Módulo sem regra ou menu divergente | `Record<TabModuleId, Acesso>` completo (erro de compilação) + teste de fumaça por rota |
| Guarda client-side não é controle de acesso real | Falsa sensação de segurança | Documentado como P1; teste de URL na UI e registro explícito do limite no relatório |
| Regressão em lançamentos fora do piloto | Perda de nota | Portão de validação antes do rollout + testes por tipo de lançamento |
| Recarregamento do servidor sobrescrever rascunho | Perda de edição | Merge por chave com preservação de rascunho + chave de dados estável |
| Atualização silenciosa mascarar erro | Dados desatualizados | Estado de erro visível + retry; dados anteriores preservados |
| Mudança de `SearchInput` afetar telas que já o usam | Regressão de busca | Debounce opt-in (`debounceMs`/`searchDebounceMs`), default inalterado |
| `isSetup` mascarar o teste de URL | Aceite falso-positivo | Matriz usa perfil **com** vínculo e sem permissão, não usuário sem perfil |

## Complexity Tracking

| Exceção | Por que é necessária | Alternativa mais simples rejeitada |
|---|---|---|
| Autorização autoritativa no servidor fora do escopo (Princípio II) | Exige sessão em cookie/SSR e revisão de dezenas de actions; mudaria o modelo de autenticação e o escopo da entrega | Guarda apenas de UI aprovada nesta entrega; dívida P1 documentada com plano e spec própria |
| Dois hooks compartilhados + manifesto de navegação (Princípio X) | O mesmo padrão aparece em 7 grupos de campos e 12+ telas; duplicar geraria divergência já observada | Correção local por tela: rejeitada por reproduzir o mesmo defeito e manter duas listas de acesso |

## Validation & Definition of Done

- `npx tsc --noEmit` limpo.
- `npx next build` verde (mesma contagem de rotas ou superior).
- `npx eslint` sem novos achados nos arquivos alterados.
- Fase 0 registrada com evidências; Fase 2 validada pelo portão de seis testes antes do rollout.
- Matriz de acesso por URL executada para ao menos uma rota de cada módulo restrito.
- Relatório publicado com causas, telas auditadas, resultados de URL e dívida P1.
- Nenhum arquivo de migration, nenhuma dependência nova, nenhuma alteração de token/design.
