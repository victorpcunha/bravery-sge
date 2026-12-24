# Implementation Plan: Sessão Segura, Financeiro por Período e Expiração do Portal

**Branch**: `058-sessao-segura-financeiro-portal` (trabalho atual em `main`) | **Date**: 2026-12-23 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/058-sessao-segura-financeiro-portal/spec.md`

## Summary

A entrega tem três frentes independentes dentro da mesma especificação:

1. **Sessão interna** — sair do modelo de sessão persistente no navegador e passar a uma sessão emitida e validada pelo servidor, vinculada a uma única guia do navegador, com presença ativa, encerramento ao fechar a guia, substituição confirmada da sessão anterior e autorização derivada da sessão em todas as operações protegidas.
2. **Financeiro do Dashboard** — calcular os cinco KPIs pelo período de referência (mês ou ano inteiro), alinhar Vencidas e Visão global, explicitar o efeito de cada filtro, eliminar consultas duplicadas/carregamento de abas inativas e mover a agregação para o PostgreSQL, com meta de p95 ≤ 500 ms em produção aquecida.
3. **Portal do Responsável** — manter o portal independente, mas trocar a validade indefinida por sessão de portal controlada no servidor com 60 minutos de inatividade, contador regressivo e pop-up de confirmação aos 30 minutos restantes.

## Technical Context

**Language/Version**: TypeScript 5, Next.js 16.2.4 (App Router), React 19.2.4, Node.js 20+

**Primary Dependencies**: Next.js Server Actions, Supabase Auth (validação de credenciais), `@supabase/supabase-js` 2.105, PostgreSQL (Supabase), Tailwind CSS v4 + shadcn/ui + Radix, Sonner, Recharts, Zod 4. Não há novas dependências npm previstas.

**Storage**: PostgreSQL no Supabase. Novas tabelas: sessões internas, confirmações de substituição e sessões do portal. Novas funções SQL de agregação financeira e índices. As tabelas financeiras existentes não mudam de estrutura.

**Testing**: Não há suíte automatizada no projeto. Verificação por `npx tsc --noEmit`, `npx eslint`, `npx next build`, smoke scripts Node para funções puras, asserts SQL/RPC com massa controlada e QA manual do `quickstart.md` em produção/homologação aquecida e em dois navegadores/perfis.

**Target Platform**: Aplicação web responsiva (desktop 1366×768 como referência, mobile/tablet suportados), navegadores modernos com suporte a `sessionStorage`, `BroadcastChannel`, `fetch` com `keepalive`/`sendBeacon`.

**Project Type**: Aplicação web full-stack Next.js com Server Actions; PostgreSQL/Supabase como backend.

**Performance Goals**: p95 ≤ 500 ms, em produção aquecida, para troca de escola no Dashboard, abertura da aba Financeiro e troca de ano/período/tipo; uma única consulta agregada ao banco por atualização financeira; sem consulta duplicada na abertura do Financeiro; sem dados de abas inativas.

**Constraints**: Constituição do projeto (Server Actions first, segurança server-side, multi-tenant, tokens de design, shadcn/ui, migrations, auditoria). Sessão interna exige vínculo por guia, o que não é possível apenas com cookie compartilhado; será usado token de guia em `sessionStorage` enviado por cabeçalho. O fechamento por `pagehide` usa rota de transporte dedicada (não lógica de negócio). O ano inteiro financeiro é o ano civil do ano letivo. O tempo de inatividade do sistema interno fica fora do escopo.

**Scale/Scope**: Multi-escola; meta de desempenho validada com pelo menos 500 matrículas e 6.000 mensalidades. Sessões internas: uma ativa por credencial e uma guia autenticada por navegador. Portal: múltiplas guias permitidas, inatividade compartilhada. A migração de autorização para sessão interna afeta todas as Server Actions protegidas, o provider de autenticação, a topbar, o login, a troca de senha e os pontos que hoje consultam o Supabase diretamente no cliente (BNCC, agenda/fila Asaas).

## Constitution & Product Experience Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Constitution

| Princípio | Como o plano atende |
|---|---|
| I — Server Actions First | Login, confirmação de substituição, logout, heartbeat, contexto, renovação do portal, atividade e financeiro são Server Actions. A única exceção é a rota de transporte `POST /api/sessao/saida` para `sendBeacon`/`keepalive` no fechamento da guia, que só delega ao módulo de sessão, sem lógica de negócio própria. |
| II — Security First | Toda operação protegida valida sessão ativa + vínculo de guia + permissões no servidor. `pessoaId`/`schoolId` deixam de ser fonte de identidade. Corrigir os validadores que hoje liberam quando a pessoa não é encontrada. |
| III — Multi-Tenant | Contexto de escola continua obrigatório e é derivado/validado a partir da sessão e dos vínculos do usuário. Superadmin mantém seleção de escola, mas a autorização não confia no parâmetro. |
| IV/V — Design Tokens e Dark Mode | Timer, pop-up, skeletons, escopos e mensagens usam apenas tokens oficiais e componentes existentes. |
| VI/XI — shadcn/ui e Design System | Pop-up de substituição e de inatividade usam `Dialog`/`AlertDialog`; timer reutiliza tipografia do `SessionTimer`; skeletons usam `Card`/`Skeleton`; avisos de escopo usam componentes oficiais. |
| VII — Migrations | Três migrations: sessão interna, sessão do portal e funções/índices do financeiro. Nada de schema manual. |
| VIII — Auditabilidade | Sessões registram criação, substituição, encerramento e expiração com ator/data. Operações financeiras existentes continuam auditadas; a leitura não audita. |
| IX/X — Arquitetura e padrões | Novos módulos ficam em `src/lib/sessoes/`, `src/lib/actions/` e `src/components/sessoes/`/`src/components/portal/`. O interceptor de fetch para cabeçalho de guia e a rota de saída são padrões novos justificados abaixo e registrados no plano. |
| X — Sem novos padrões sem aprovação | Aprovação documentada nesta spec/plano: sessão opaca de servidor + token de guia por cabeçalho; rota de transporte para fechamento de guia; RPC SQL de agregação financeira. |

### Product Experience

| Princípio da spec | Decisão no plano |
|---|---|
| PE-102 | Pop-ups explicam consequência e tempo restante; rótulos dinâmicos “no mês/no ano”; selos de escopo por bloco. |
| PE-201/PE-203 | KPIs continuam no topo; avisos de sessão só aparecem no momento de decisão; contador do portal discreto até a faixa de risco. |
| PE-204 | Blocos financeiros agrupados com indicação de dependências; timer + pop-up formam um único conjunto de inatividade. |
| PE-401 | `AlertDialog` para substituir sessão e sair do portal; consequência explícita. |
| PE-402/PE-403/PE-404 | Estados de sessão encerrada/expirada, erro com retry, confirmação de renovação e skeletons por grupo. |
| PE-601/PE-602 | Timer no header do portal e pop-up responsivo; filtros e skeletons sem rolagem horizontal. |
| PE-701/PE-703 | Período no filtro com opção “O ano inteiro”; matriz de dependências central e visível. |
| PE-802 | Vencidas por período e Próximos vencimentos preservam destaque e filtros. |
| PE-901/PE-902/PE-904/PE-905 | Texto além de cor, foco/teclado, `aria-live` controlado, linguagem do domínio. |

## Project Structure

### Documentation (this feature)

```text
specs/058-sessao-segura-financeiro-portal/
├── plan.md              # Este arquivo
├── research.md          # Decisões técnicas e alternativas (Fase 0)
├── data-model.md        # Entidades, tabelas, funções e transições (Fase 1)
├── quickstart.md        # Roteiro de validação ponta a ponta (Fase 1)
├── contracts/
│   ├── sessao-interna.md
│   ├── sessao-portal.md
│   └── financeiro-dashboard.md
└── checklists/requirements.md
```

### Source Code (repository root)

```text
src/
├── app/
│   ├── api/
│   │   └── sessao/
│   │       └── saida/route.ts                # Transporte do fechamento de guia
│   ├── login/page.tsx                        # Login via Server Action de sessão
│   ├── (app)/layout.tsx                      # Gate de sessão + providers
│   ├── (app)/(auth)/page.tsx                 # Dashboard com abas lazy
│   └── portal/[slug]/layout.tsx              # Provider + timer/pop-up do portal
├── components/
│   ├── layout/
│   │   ├── topbar.tsx                        # Logout via sessão interna; menu
│   │   └── session-timer.tsx                 # Mantido como referência visual
│   ├── providers/
│   │   ├── auth-provider.tsx                 # Contexto bootstrap único
│   │   └── app-auth-gate.tsx                 # Sessão inválida/substituída
│   ├── sessoes/
│   │   ├── sessao-substituida-dialog.tsx     # Confirmação de novo acesso
│   │   └── sessao-encerrada.tsx              # Motivo + novo login
│   ├── dashboard/financeiro/                 # Filtros KPIs gráfico visão global cards
│   ├── portal/
│   │   ├── portal-provider.tsx               # Sessão portal + expiração
│   │   ├── portal-shell.tsx                  # Header com timer
│   │   ├── sessao-portal-timer.tsx           # Contador regressivo
│   │   └── inatividade-portal-dialog.tsx     # Pop-up de confirmação
│   └── ui/                                   # Componentes shadcn existentes
├── hooks/
│   ├── use-permissoes.ts                     # Passa a ler contexto, sem refetch
│   ├── use-dashboard-data.ts                 # Cache/carga por aba ativa
│   └── use-financeiro-dashboard.ts           # Filtros, skeletons e corrida
├── lib/
│   ├── auth.ts                               # Supabase admin/anon server-only
│   ├── sessao-cliente.ts                     # Token de guia + interceptor de fetch
│   ├── sessoes/
│   │   ├── sessao-interna.ts                 # Regras de sessão, presença e takeover
│   │   ├── sessao-interna-guard.ts           # requireSessaoInterna/contexto/permissão
│   │   ├── sessao-portal.ts                  # Regras de inatividade e renovação
│   │   └── sessao-portal-guard.ts            # requireSessaoPortal
│   ├── actions/
│   │   ├── sessao-interna.ts                 # Login, confirmar, logout, heartbeat, contexto
│   │   ├── sessao-portal.ts                  # Login, sessão atual, atividade, renovar, sair
│   │   ├── dashboard.ts                      # Ações por aba
│   │   ├── dashboard-financeiro.ts           # Agregado por período
│   │   ├── portal.ts                         # Ações do portal protegidas por sessão
│   │   └── ...                               # Ações protegidas migradas para guard
│   └── faturamento-calculo.ts                # Regras puras de referência/teste
└── data/                                     # Catálogos existentes

supabase-migrations/
├── sessao_interna.sql                        # Tabelas/índices/funções de sessão e takeover
├── sessao_portal_inatividade.sql             # Sessão do portal + expiração
└── dashboard_financeiro_periodo.sql          # Índices + RPC agregada do Financeiro
```

**Structure Decision**: Mantém a organização por domínio já usada. Sessão vira um domínio transversal em `src/lib/sessoes/` e `src/components/sessoes/`; o Portal continua em `src/components/portal/`; o Financeiro continua em `src/lib/actions/dashboard-financeiro.ts` e `src/components/dashboard/financeiro/`. A rota `/api/sessao/saida` é uma exceção de transporte documentada.

## Complexity Tracking

| Violação / complexidade | Por que é necessária | Alternativa mais simples rejeitada |
|---|---|---|
| Interceptor de `fetch` no cliente para enviar `x-sge-aba` às Server Actions | Cookie é compartilhado entre guias; sem um token de guia no request o servidor não distingue a guia dona da sessão. Server Actions não aceitam cabeçalho por chamada. | Passar token em todas as assinaturas de action (centenas de call sites) ou confiar só em BroadcastChannel (não bloqueia operações no servidor). |
| Rota `POST /api/sessao/saida` | `sendBeacon`/`keepalive` no fechamento da guia não consegue invocar Server Action; a rota só transporta o encerramento para o módulo de sessão. | Encerrar só por TTL (deixaria a sessão viva por até 2 min após fechamento normal, violando a spec). |
| Sessão opaca no servidor + RPCs SQL | Necessária para sessão única, presença, expiração do portal e agregação financeira em ≤500 ms. | Manter sessão no navegador e consultas paginadas no cliente (não atende segurança nem desempenho). |

## Phase 0 — Research (resumo)

Consolidado em [research.md](./research.md):

- Sessão interna: cookie HttpOnly opaco + token de guia em `sessionStorage`/cabeçalho; tabela com estado e presença; confirmação de substituição com token temporário; fechamento agendado no `pagehide` e heartbeat que cancela fechamento em reload; TTL de 120 s cobre crash.
- Login/identidade: validar credenciais no servidor, não devolver sessão Supabase ao browser interno, resolver pessoa/perms no servidor e migrar autorização de todas as actions; pontos de consulta direta ao Supabase no cliente viram actions.
- Financeiro: uma RPC agregada retorna todos os blocos na mesma ida; função SQL de classificação de tipo espelha a regra TS; índices compostos; período definido por limites de data (mês ou ano civil); testes de paridade com a regra pura atual.
- Frontend: dados por aba ativa; `anoId` do cliente não é preenchido com o ano resolvido pelo servidor; grupos de skeleton derivados da matriz de dependências; guarda de corrida por sequência.
- Portal: sessão de portal no servidor com cookie persistente e `ultima_atividade_em`; apenas interação real renova, e dentro da faixa de aviso somente “Continuar conectado” renova; `expira_em` e `servidor_agora` permitem contagem correta mesmo com relógio local errado ou aba suspensa; relógio compartilhado entre guias via cookie/eventos.
- Meta de 500 ms: medir produção aquecida com massa representativa; reduzir idas ao banco; alinhar região app/banco se a latência de rede dominar; sem cache longo de dados financeiros.

## Phase 1 — Design

- [data-model.md](./data-model.md): tabelas de sessão interna, confirmações, sessão do portal, índices financeiros, RPC e transições de estado.
- [contracts/sessao-interna.md](./contracts/sessao-interna.md): cookies, cabeçalho de guia, ações, respostas, presença, takeover e autorização.
- [contracts/sessao-portal.md](./contracts/sessao-portal.md): sessão do portal, atividade, aviso, renovação e expiração.
- [contracts/financeiro-dashboard.md](./contracts/financeiro-dashboard.md): matriz de dependências dos filtros, regras dos KPIs, RPC e formato dos DTOs.
- [quickstart.md](./quickstart.md): roteiro de validação ponta a ponta.

## Estratégia de implementação

### Fase A — Sessão interna e autorização server-side

1. Criar migration `sessao_interna.sql` com `sessoes_internas`, `sessoes_internas_confirmacoes`, índices parciais (uma ativa por `auth_user_id`) e funções transacionais para criar/substituir/encerrar/validar presença.
2. Criar módulo de cliente de guia (`sessionStorage`), interceptor de fetch para `x-sge-aba`, provider de sessão e ações de login/confirmação/cancelamento/logout/heartbeat/contexto.
3. Implementar fechamento por `pagehide` + rota de saída com fechamento agendado (janela curta cancelada por heartbeat de reload) e TTL de presença de 120 s para crash.
4. Implementar confirmação de substituição com token temporário; revogar sessão anterior na confirmação; BroadcastChannel para bloqueio imediato na mesma origem e verificação leve a cada 5 s para bloqueio de guia/dispositivo.
5. Migrar a autorização: `requireSessaoInterna` / `exigirPermissao` retornam ator e contexto derivados da sessão; corrigir validadores fail-open; migrar todas as actions protegidas para o guard, mantendo parâmetros legados só quando necessários e rejeitando divergência de identidade/escola.
6. Migrar login/troca de senha, remover dependência de sessão Supabase no browser interno (`getSupabaseClient` em BNCC, agenda/fila Asaas etc.) para actions autenticadas; manter o cliente Supabase de portal separado.
7. Atualizar `AuthProvider`, `usePermissoes`, `AppAuthGate`, topbar e telas de sessão encerrada/substituída. Contexto bootstrap único com escolas, pessoa, ano ativo e permissões; invalidação em mutações de permissão/vínculo/escola.
8. Garantir que o gate impeça o shell antes da validação e que ações da guia antiga sejam recusadas no servidor.

### Fase B — Financeiro por período, desempenho e UI

1. Criar migration `dashboard_financeiro_periodo.sql` com índices compostos, função SQL de classificação de tipo de cobrança espelhando a regra atual e RPC `dashboard_financeiro_agregado`.
2. Reescrever `getDashboardFinanceiro` para validar sessão/permissão uma vez, resolver anos/ano selecionado e chamar a RPC uma vez; montar DTO respeitando blocos permitidos. Incluir pendência de responsável no agregado.
3. Atualizar tipos e regras puras: período mês/ano, rótulos dinâmicos, KPI e cards; manter função TS de referência para testes de paridade com a RPC.
4. Ajustar UI: `FinanceiroFiltros` com “O ano inteiro”; `FinanceiroKpis` com rótulos por período; Visão global por período e aviso de independência do Tipo; gráfico com destaque do mês; Vencidas por período; selos/microcopy de escopo.
5. Criar hook de dados do Financeiro com grupos de skeleton (`periodo`, `tipo`, `ano`), preservação dos blocos não afetados, guarda de corrida e retry; corrigir o efeito que ecoa o ano resolvido e dispara segunda consulta.
6. Separar carregamento do Dashboard por aba ativa (`visao-geral`, `academico`, `alertas`) e não carregar Financeiro enquanto a aba não estiver ativa. Reutilizar cache por escola/aba e limpar na troca de escola.
7. Remover/encapsular validações repetidas e bootstrap de permissões no caminho crítico; medir servers actions no navegador.

### Fase C — Portal do Responsável

1. Criar migration `sessao_portal_inatividade.sql` com `sessoes_portal` (cookie opaco, user/person, última atividade, expiração, status) e índice de sessões ativas.
2. Implementar login/logout do portal via Server Actions, sessão de portal emitida no servidor; provider do portal passa a usar `obterSessaoPortal` em vez de `getPortalSupabase().getSession`. Preservar independência do sistema interno.
3. Implementar `obterSessaoPortalAtual` (sem renovar), `registrarAtividadePortal` (interação real, ignorada na faixa de aviso), `renovarSessaoPortal` (só “Continuar conectado”) e `sairPortal`.
4. Proteger todas as actions do portal com `requireSessaoPortal`, substituindo `personId` vindo do cliente. Atualizar chamadas do portal e o provider para o contexto de sessão.
5. Criar `SessaoPortalTimer` no header do portal (padrão `Sessão: XXm XXs`, só quando restante ≤30 min), `InatividadePortalDialog` com contagem e ações, e sincronização entre guias via BroadcastChannel/localStorage; recalcular por deadline do servidor + offset.
6. Integrar atividade real no shell (cliques/teclado/scroll/touch/navegação com throttle, sem requests em background), expiração automática e redirecionamento com mensagem.

### Fase D — Verificação e documentação

- `npx tsc --noEmit`, `npx eslint` (sem novos achados), `npx next build`.
- Smoke Node para regras puras do financeiro e cálculo de período/DTO; asserts SQL/RPC com massa controlada e comparação com a regra TS de referência.
- QA manual do quickstart em dois navegadores/perfis, com restauração de abas, crash simulado, troca de filtros, skeleton e portal com relógio deslocado no banco de teste.
- Medição de performance em build de produção com 500+ matrículas e 6.000+ mensalidades; registrar p95 e comparar com a linha de base.
- Atualizar `AGENTS.md` (contexto operacional) e o catálogo se algum componente novo for promovido a oficial.

## Riscos e mitigação

- **Interceptor de fetch frágil a mudanças internas do Next**: centralizar em um único módulo, detectar requisições de Server Action pelo cabeçalho `Next-Action`, falhar fechado e cobrir com smoke no browser. Alternativa futura é migrar para uma camada de RPC própria, fora do escopo.
- **Migração de todas as actions**: risco de esquecer ação sem guard. Fazer inventário de exports `'use server'`, aplicar guard central, teste estático simples procurando actions protegidas sem chamada de sessão, e revisar por módulo.
- **Falso logout por rede**: heartbeat TTL de 120 s e janela curta de fechamento agendado; reconexão deve revalidar sessão sem derrubar por falha transitória.
- **Regra SQL divergente da TS**: função de classificação e testes de paridade com massa de borda; em caso de divergência, o teste falha antes do deploy.
- **Latência de rede até o Supabase**: após reduzir para uma RPC por tela, medir; se o RTT ainda dominar, avaliar região do deploy/banco. Não mascarar com cache longo.
- **Portal com clock skew**: deadline e “agora” vindos do servidor; cliente calcula offset e recalcula ao voltar do background.
- **Segurança de cookie/CSRF**: cookies `HttpOnly`, `Secure` em produção, `SameSite=Lax`, tokens aleatórios com hash no banco, validação em toda action; token de guia não é cookie e não vaza entre origens.

## Constitution & Product Experience Check pós-design

- **Aprovado**: todas as operações protegidas passam por guard de sessão; nenhuma nova permissão; migrations para toda alteração de banco; UI em shadcn/tokens; auditoria preservada.
- **Exceções documentadas**: rota de saída por `sendBeacon` (transporte), interceptor de fetch para token de guia, RPC SQL agregada. Todas justificadas na tabela de Complexidade.
- **Princípios PE da spec**: cada um está ligado a uma decisão de UI/fluxo nas fases A–C.
