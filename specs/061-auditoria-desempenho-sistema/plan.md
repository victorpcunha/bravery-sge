# Implementation Plan: Auditoria de Desempenho e Requisições

**Branch**: `061-auditoria-desempenho-sistema` (trabalho atual em `main`) | **Date**: 2026-12-29 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/061-auditoria-desempenho-sistema/spec.md`

**Note**: Plan workflow baseado em `.specify/templates/plan-template.md`; scripts bash não executáveis neste ambiente Windows, então o setup foi replicado manualmente (diretório/plan template/feature.json).

## Summary

Auditoria e otimização do carregamento de dados em **todas as telas, abas, drawers, diálogos e modais** do sistema interno e do Portal do Responsável, com foco em:

1. **Medir antes de mexer** — harness reproduzível em Node + Chrome DevTools Protocol (CDP) contra build local de produção, registrando por tela/interação: solicitações de dados (Server Actions), duplicidades, tempo até conteúdo útil, erros de console, requisições em ociosidade e classificação de heartbeats de sessão/tarefas de fundo.
2. **Eliminar cascatas e duplicidades** — consolidar leituras do mesmo contexto em uma única Server Action por tela/aba/contexto, executar consultas independentes em paralelo no servidor, validar sessão/permissão/escopo uma vez por ação agregada e transformar cards em componentes presentacionais.
3. **Não repetir dados já carregados** — aproveitar o keep-alive de abas existente, manter estado local por chave de contexto, carregar modais/expansões sob demanda, desligar revalidação automática de dados ao reativar aba no `useListagem` (trocando por invalidação pós-escrita/refresh explícito) e proteger contra respostas fora de ordem com debounce + `requestSeq`.
4. **Fases com validação antes/depois** — baseline completo, padrões compartilhados, telas P1 internas, Portal do Responsável, módulos de gestão/cadastros, ações/feedback e re-medição final com relatório comparativo.

Sem novas dependências npm, sem novas rotas e sem mudança de identidade visual. Alterações de banco (índices/RPCs) só se a medição comprovar gargalo, seguindo migração aditiva.

## Technical Context

**Language/Version**: TypeScript 5, Next.js 16.2.4 (App Router), React 19.2.4, Node.js 20+ (ambiente local usa Node 24).

**Primary Dependencies**: Next.js Server Actions (`'use server'`, serializadas pelo cliente), Supabase (`@supabase/supabase-js` admin/service_role + PostgREST) sobre PostgreSQL, shadcn/ui + Radix, Tailwind CSS v4, lucide-react, Recharts, Zod, Sonner, `@react-pdf/renderer`. Medição via Chrome/Edge headless + CDP (Node `fetch`/`WebSocket` nativos) — **sem novas dependências npm**; scripts PowerShell/Node em `scripts/`.

**Storage**: PostgreSQL/Supabase existente (somente leitura para a auditoria). Nenhuma tabela nova prevista. Se a Fase 4 comprovar gargalo de banco, adicionar índices ou RPCs agregadas via migration aditiva em `supabase-migrations/`, sem alterar dados existentes.

**Testing**: Sem suíte automatizada no projeto. Verificação com `npx tsc --noEmit`, `npx eslint` nos arquivos novos/alterados, `npx next build`, smoke Node de helpers puros eventualmente criados, harness CDP antes/depois (3 rodadas, mediana), QA manual do [quickstart.md](./quickstart.md) e checagem de responsividade (360×800 e 1366×900).

**Target Platform**: Aplicação web responsiva (desktop 1366×768 como referência; 360 px e tablet suportados), light/dark mode; sessão única (spec 058) com heartbeats de 5 s e 25 s preservados.

**Project Type**: Aplicação web full-stack Next.js (Server Actions + PostgreSQL/Supabase) com Portal do Responsável separado por rota e sessão própria.

**Performance Goals**: Conforme [spec.md](./spec.md) SC-001..SC-011 — inventário 100% das telas/abas/modais; eliminar duplicidades; telas >2 s caem para ≤1 s (e nenhuma tela diária >2 s); redução ≥50% de solicitações nas jornadas principais; retorno a aba/modal sem alterações não refaz dados em ≥90% dos fluxos (conteúdo ≤300 ms); zero respostas fora de ordem sobrescrevendo estado; zero erros não tratados; zero polling de dados em ociosidade.

**Constraints**: Constituição do projeto (Server Actions First, Security First, Multi-Tenant, Design Tokens, Dark Mode, shadcn/ui, Migrations, Auditability, Feature-Based, No New Patterns Without Approval, Design System First); não alterar regras de negócio, cálculos, permissões, auditoria, módulos visíveis do Portal nem responsividade; heartbeats de sessão da spec 058 não são requisições de dados e não podem ser removidos; integrações externas (Asaas, BrasilAPI) não devem bloquear a tela; nenhuma nova biblioteca de estado/UI.

**Scale/Scope**: ~80 rotas em `src/app` (sistema interno + Portal), ~13 módulos, dezenas de abas/modais/expansões; múltiplos perfis (superadmin, usuário de escola, responsável no Portal); multi-escola; volume típico por escola de centenas a milhares de registros (listas paginadas, diários, relatórios).

## Constitution & Product Experience Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Constitution

| Princípio | Como o plano atende |
|---|---|
| I — Server Actions First | Toda leitura/escrita permanece em `src/lib/actions/*.ts` (`'use server'`). Otimizações agregam ações existentes ou criam ações agregadas de leitura; nenhuma API Route de negócio nova. Helpers puros em módulos neutros (sem `'use server'`). |
| II — Security First | Cada ação agregada valida sessão, permissão e escopo uma única vez no início usando os validadores existentes (`validarPermissaoEstrita`, `obterPermissoesAtor`, `validarPermissoesComEscola`, `validarEscolaDaPessoa`); nunca confia em permissão do cliente; respostas de erro genéricas quando aplicável. |
| III — Multi-Tenant | `school_id` sempre imposto no servidor; chaves de cache/estado incluem escola + contexto; troca de escola limpa dados e incrementa guarda de corrida; nenhum hardcode de escola. |
| IV — Design Tokens | Nenhuma mudança visual planejada; qualquer ajuste de estado de carregamento/erro usa tokens oficiais (`bg-muted`, `text-muted-foreground`, `border-border`, `primary`). |
| V — Dark Mode | Componentes existentes e novos estados usam tokens; validação visual inclui dark mode sem cores fixas. |
| VI — shadcn/ui | Reutiliza componentes oficiais (`PageSection`, `EmptyState`, `Button`, `Dialog`, `Sheet`, `Table`, `Pagination`, `Tooltip`, etc.); nenhum componente nativo estilizado. |
| VII — Migrations | Sem alteração estrutural inicial. Se necessário índice/RPC, cria-se migration idempotente em `supabase-migrations/` com grants/RLS conforme padrão; nenhum dado alterado. |
| VIII — Auditability | Operações de escrita continuam chamando `registrarAuditoria`/agregada; otimização de leitura não remove nem altera auditoria. |
| IX — Feature-Based Architecture | Mudanças distribuídas nas features existentes (`src/lib/actions`, `src/components/<feature>`, `src/hooks`, `src/app`); harness de auditoria em `scripts/audit-desempenho.mjs` como ferramenta de desenvolvimento. |
| X — No New Patterns Without Approval | Reutiliza padrões já aprovados: ações agregadas (spec 059), `useListagem`/`requestSeq`/debounce (spec 050), `useTabActive`, keep-alive de abas (spec 016/059), `useIsMobile`, fila de salvamento. Se um hook compartilhado de consulta for extraído, será evolução documentada do padrão vigente (sem nova biblioteca). |
| XI — Design System First | Layouts, componentes e breakpoints preservados; nenhum componente oficial novo; telas continuam responsivas de 360 px a telas grandes. |

### Product Experience

| Princípio da spec | Decisão no plano |
|---|---|
| PE-205 | Dados de modais, drawers, expansões e abas não visitadas carregam sob demanda (montagem lazy/keep-alive), sem pré-carregar o que o usuário não abriu. |
| PE-404 | Carregamento por bloco com skeletons/indicadores existentes apenas na primeira carga; refresh preserva dados anteriores; nenhuma operação instantânea exibe spinner desnecessário; ações de escrita mostram andamento. |
| PE-405 | Falha em bloco mostra erro e botão "Tentar novamente" que refaz apenas aquele contexto, preservando filtros/seleção; erro de escrita mantém formulário preenchido. |
| PE-502 | Estados distintos de "carregando", "vazio" e "erro" em listas e filtros; durante atualização de filtro, resultado anterior pode permanecer com indicador discreto até nova resposta. |
| PE-601 / PE-602 / PE-604 | Nenhuma otimização altera layout ou remove funcionalidade; validação em 360 px e 1366 px garante prioridade de informações, sem rolagem lateral involuntária/cortes; padrões responsivos já aplicados (tabelas ↔ minicards, gráficos adaptativos) são preservados. |

## Project Structure

### Documentation (this feature)

```text
specs/061-auditoria-desempenho-sistema/
├── plan.md              # Este arquivo
├── research.md          # Fase 0: decisões técnicas e alternativas
├── data-model.md        # Fase 1: modelo de auditoria/medição (sem tabelas novas)
├── quickstart.md        # Fase 1: roteiro de validação A–H
├── contracts/
│   ├── auditoria-medicao.md      # Protocolo de medição, classificação de requisições, relatório e gates
│   └── padroes-otimizacao.md     # Contratos de ações agregadas, estado cliente, modais, escritas e UI
├── checklists/
│   └── requirements.md  # Checklist de qualidade da spec (já gerado)
└── tasks.md             # Fase 2 (/speckit.tasks — NÃO criado aqui)
```

### Source Code (repository root)

```text
scripts/
└── audit-desempenho.mjs                  # Harness CDP: inventário, medições baseline/depois, screenshots, JSON (Node nativo, sem deps)

src/lib/actions/                          # Server Actions existentes → agregar/paralelizar/consolidar validações
├── painel-pessoa.ts                      # Referência: getPainelAlunoOverview/getDesempenhoPainel/getHistoricoPainelDados (já otimizado; auditar regressões)
├── perfis.ts                             # validarPermissao (RPC contexto), obterPermissoesAtor/validarPermissoesComEscola
├── dashboard*.ts                         # Dashboard: carregar por aba ativa/estado consolidado
├── diario-classe.ts / pareceres.ts ...   # Diário: frequência, parecer, indicadores, planos, fechamento
├── matriculas.ts / faturamento*.ts       # Matrículas, faturamento, cobranças, Asaas (não bloquear tela)
├── documentos.ts / boletim.ts / historico-escolar.ts / relatorios.ts
├── pessoas.ts (people) / turmas.ts / matrizes.ts / calendarios.ts / metodos.ts ...
├── portal.ts / portal-financeiro.ts / sessao-portal.ts / comunicados.ts / ocorrencias.ts
└── ...                                   # Demais actions dos módulos P1/P2 (auditar por matriz)

src/hooks/
├── use-listagem.ts                       # Revisar revalidação automática ao reativar aba; unificar semântica de cache/refresh
├── use-financeiro-dashboard.ts           # Já possui grupos de skeleton + guarda de corrida (referência)
├── use-campo-persistido.ts               # Escritas por campo (spec 050) preservado
└── use-consulta.ts (se necessário)       # Evolução documentada do padrão useListagem/requestSeq para cargas agregadas (sem nova lib)

src/components/**                         # Cards/listas/formulários → presentacionais recebendo dados da página/action agregada; modais on-demand
├── painel-pessoa/                        # Referência de cards presentacionais (spec 059)
├── dashboard/                            # Gráficos e widgets por aba ativa
├── documentos/relatorios/                # Builder e preview (spec 060) — auditar filtros/preview
├── diario-classe/                        # Frequência por dia/aula, parecer, plano de aula
├── faturamento/                          # Visão geral, cobranças, configuração, diálogos
├── matriculas/                           # Lista/cadastro/plano de cobrança
├── usuarios/                             # PessoaForm, listas, modal de responsáveis
├── gestao-*/ (turmas, matrizes, métodos, rendimento, acompanhamento, ocorrências, comunicados, perfis, auditoria, BNCC, censo)
└── portal/                               # Início, boletim, documentos, financeiro, frequência, horários, comunicados, ocorrências

src/app/**                                # Páginas client/server: orquestram carga única por tela/aba/contexto
├── (app)/                                # Sistema interno (todas as rotas)
└── portal/[slug]/                        # Portal do Responsável

src/lib/
├── tab-params.tsx                        # useTabActive / useTabSearchParams (contexto das abas)
├── tab-routes.tsx                        # Módulos/abas
├── permissao*.ts / portal*.ts / etc.     # Helpers neutros reutilizados (sem duplicar regra)
└── (possíveis helpers neutros de cache/chave/agregação, se necessários)

supabase-migrations/                      # Somente se Fase 4 comprovar gargalo: índices/RPCs aditivos (não previstos inicialmente)

# Artefatos de auditoria gerados na implementação (previstos):
specs/061-auditoria-desempenho-sistema/auditoria/
├── baseline.json                         # Medições antes (matriz completa)
├── depois.json                           # Medições depois
└── relatorio.md                          # Resumo por tela/jornada, deltas, SC-001..SC-011 e pendências
```

**Structure Decision**: mantém a organização feature-based do projeto. O harness de auditoria é um script de desenvolvimento em `scripts/` (como os scripts de checagem já existentes) e não vira rota nem dependência da aplicação. As alterações de runtime ficam nas actions/hooks/components/pages já existentes, sem novas rotas, sem nova biblioteca e sem tabelas novas (migration apenas aditiva se comprovada necessidade).

## Technical Design

### 1. Protocolo de auditoria e medição (Fase 0)

Contrato completo em [contracts/auditoria-medicao.md](./contracts/auditoria-medicao.md); modelo em [data-model.md](./data-model.md).

- **Harness** `scripts/audit-desempenho.mjs` (Node 24 nativo): lança/usa Chrome headless com `--remote-debugging-port=9222` e perfil temporário, conecta via CDP (`Runtime`/`Network`/`Page`/`Emulation.setDeviceMetricsOverride`), faz login (superadmin e, se disponível, responsável do Portal), executa cenários por tela/aba/modal, injeta interações reais e coleta:
  - requisições de dados (`POST` same-origin com header `Next-Action` / `next-action`, mapeadas para o nome exportado via `.next/server/server-reference-manifest.json`);
  - heartbeats de sessão (`verificarSessaoInterna`, `renovarPresencaInterna`) e tarefas de fundo (ex.: `/api/asaas/fila`, `/api/cron/asaas`) separados e não contados como dados;
  - `tempoPrimeiroConteudoMs` (navegação/interação → bloco primário sem `aria-busy`/skeleton e com marcador de conteúdo), `tempoEstabilizacaoMs`, status/duração de cada requisição, duplicadas, erros de console e screenshot;
  - ociosidade: aguarda janela sem interação (ex.: 30 s) e registra qualquer requisição de dados (deve ser zero; heartbeats esperados).
- **Matriz de inventário**: gerada a partir de `src/app` (todas as rotas) + abas internas (`PainelTabs`, `ModernTabs`, `TabProvider`/`tab-routes`) + modais/drawers/expansões relevantes por módulo, com contexto necessário e perfil. O relatório deve listar 100% das rotas/abas/modais auditados.
- **Execução**: 3 rodadas por cenário; mediana; baseline antes de qualquer alteração de código; depois por fase e ao final. Mesmo ambiente (build local + `next start -p 3001`, mesma rede). Nada de credenciais nos artefatos.
- **Gates**: fase só conclui quando os cenários aplicáveis atingem os critérios e não há regressão funcional; SC-001..SC-011 mapeados no relatório.

### 2. Padrões de otimização (contrato em `contracts/padroes-otimizacao.md`)

- **Ação agregada por contexto**: para uma tela/aba que hoje dispara N ações por card, criar/ajustar uma action de leitura que:
  1. valida sessão/permissão/escopo uma vez (`validarPermissaoEstrita`/`obterPermissoesAtor`/`validarPermissoesComEscola` + `validarEscolaDaPessoa` conforme o caso);
  2. dispara as consultas independentes em `Promise.all` no servidor;
  3. retorna um único DTO com os blocos da tela (e `erro` parcial quando um bloco pode falhar sem derrubar os outros — padrão `getPainelAlunoOverview`/`financeiroErro`);
  4. reutiliza helpers/motores de negócio existentes (não duplica cálculo).
- **Cards presentacionais**: componentes que hoje buscam dados em `useEffect` próprio passam a receber `dados`/`loading`/`erro`/`onRetry` da página (padrão dos cards do Painel do Aluno, spec 059), mantendo estados visuais e responsividade já existentes.
- **Reuso e abas**: `TabWorkspace` já mantém panes montados; abas internas devem preservar estado (filtros, rolagem, paginação) com montagem lazy por aba visitada (padrão `PainelTabs`). Revisar `useListagem`: hoje `revalidarNaAba = true` refaz a busca a cada reativação de aba; mudar o padrão para **não recarregar dados na reativação**, mantendo atualização após mutações (invalidação por chave/evento), troca de contexto (`escola/ano/turma/aluno/filtros`) e botão/refresh explícito. `useTabActive` em telas específicas (Faturamento, Usuários, Perfis, Ocorrências) será revisado: efeitos colaterais de fundo (fila Asaas) não bloqueiam e são classificados como background; recarga de dados só quando houver motivo definido.
- **Modais/expansões sob demanda**: nenhum fetch ao montar modal fechado; busca ao abrir; cache por chave de entidade/contexto enquanto não houver mudança; fechar/reabrir sem mudança não repete.
- **Corrida e debounce**: `requestSeq`/guarda de chave em toda consulta dependente de filtros/seleção; descartar respostas antigas; debounce de 300–400 ms em buscas (padrão `SearchInput`/`useListagem`); preservar dados anteriores durante refresh (`refreshing` discreto) sem piscar skeleton; resetar página ao mudar filtro.
- **Escritas e feedback**: ação em andamento desabilita o botão/evita duplo envio; após sucesso, invalidar/atualizar apenas os blocos afetados; erro preserva formulário e oferece retry; ações em lote/processamento mantêm barra/estado e não bloqueiam navegação desnecessariamente.
- **Payload e banco**: `select` explícito de colunas, filtros/ordenação/range no servidor (PostgREST), paginação/limites já existentes, lotes `IN` em blocos quando necessário. Só propor RPC/índice/`EXPLAIN` em migration se a medição apontar banco/consulta lenta.

### 3. Fases de execução (ordem sugerida para `/speckit.tasks`)

1. **Fase 0 — Baseline e inventário**
   - Criar `scripts/audit-desempenho.mjs` (CLI, classificação de requisições, inventário, JSON + screenshots).
   - Medir baseline completo no build local (telas P1, Portal, módulos P2) em 1366×900 e checagem 360×800; rodar ociosidade; gerar `auditoria/baseline.json` e resumo inicial.
   - Cruzá-lo com a varredura estática já feita (candidatos: `escola-form.tsx` 18 `useEffect`, `frequencia-por-aula.tsx` 10, `relatorios/filtros-card.tsx` 8, `faturamento/visao-geral-client.tsx` 8, `comunicados/page.tsx` 8, `frequencia-por-dia.tsx` 8, `usuarios/page.tsx` 8, `cobrancas-client.tsx` 7, `documento-gerador.tsx` 7, `plano-ensino/turma/[turmaId]/page.tsx` 7, `painel-aluno/page.tsx`, `PessoaForm`, `portal-provider`, `matriculas/cadastro`, `rendimento-page-client`, `conselho-classe-filtros`, `diario-classe`, `perfis`, `MatrizForm`, `quadro-aulas`, `plano-ensino`, `ocorrencias`, Dashboard) e priorizar por impacto medido (P1/P2/P3).
   - Registrar achados no modelo de dados/relatório inicial.

2. **Fase 1 — Padrões compartilhados**
   - Ajustar `useListagem` e usos diretos de `useTabActive`: remover recarga automática de dados na reativação de aba; manter/acionar invalidação por chave e refresh explícito; verificar que listagens existentes (Turmas, Usuários, Perfis, Escolas, Faturamento, Comunicados, Plano de Ensino, Matrizes, Métodos, Ocorrências, Uniformes, etc.) continuam atualizando após mutações e troca de contexto.
   - Se necessário, criar/extrair hook neutro de consulta por chave (baseado em `useListagem`/`requestSeq`) para cargas agregadas e abas; sem nova biblioteca.
   - Padronizar `validarEscolaDaTurma`/validações equivalentes e documentar contrato de ação agregada; nenhum comportamento visual alterado.
   - Validar com `tsc`, eslint, build e re-medição de uma tela amostra (ex.: listagens) antes de escalar.

3. **Fase 2 — Telas P1 do sistema interno**
   - **Dashboard** (Visão Geral/Acadêmico/Financeiro/Alertas): carregar dados da aba ativa uma vez (padrão `use-financeiro-dashboard`), remover consultas repetidas entre abas/widgets, manter atualização ao trocar escola/ano, não recarregar ao reativar aba.
   - **Painel do Aluno**: revalidar que as ações agregadas da spec 059 permanecem com 1–2 requisições, abas visitadas sem refetch, modal/expansões sob demanda e sem regressão de responsividade.
   - **Diário de Classe** (frequência por dia/aula, parecer, indicadores, plano de aula, fechamento): consolidar cargas de alunos/períodos/justificativas/registros; evitar chamadas duplicadas ao alternar abas/calendário; manter autosave por fila (spec 050) e gravação por campo.
   - **Matrículas** (lista, cadastro, movimentações, plano de cobrança): consolidar carga da página/cadastro com dados de aluno/turma/ano/plano/responsáveis; modais sob demanda; não refazer dados do aluno a cada aba do formulário.
   - **Faturamento** (Visão Geral, Cobranças, Configuração, diálogos de desconto/antecipação/plano): consolidar ações por tela/filtro; remover cargas repetidas de anos/turmas/planos; disparo oportunista da fila Asaas em background sem bloquear/contar como dados; preservar paginação/filtros ao voltar.
   - **Documentos/Relatórios**: catálogo/preferências/opções/preview com debounce e guarda de corrida (spec 060); evitar recarregar catálogo ao alternar abas; preview só quando houver entidade+colunas; opções sob demanda.
   - **Gestão de Usuários** (lista/PessoaForm/responsáveis/vínculos): consolidar carga da página e do formulário; modais/abas (responsáveis, uniformes, vínculos) sob demanda; filtros com debounce; preservar edição no retorno.
   - Re-medição da fase com o harness e registro no relatório.

4. **Fase 3 — Portal do Responsável**
   - **Início** (blocos/KPIs/comunicados/agenda): consolidar carregamento por bloco visível; módulos ocultos não consultam dados; não repetir chamadas de módulos já cobertos pelo Início.
   - **Boletim, Documentos, Financeiro, Frequência, Horários, Comunicados, Ocorrências**: uma ação agregada por tela/módulo com validação única de vínculo/sessão/módulo; abas já visitadas sem refetch; seleção de aluno limpa contexto e busca uma vez; preparação de fatura/polling apenas sob demanda explícita e sem polling ocioso; PDFs carregam dados sob demanda.
   - Re-medição do Portal e registro.

5. **Fase 4 — Módulos de gestão e cadastros (P2)**
   - Percorrer e otimizar a matriz restante: **Escolas/Censo** (`escola-form.tsx` — reduzir `useEffect`/cargas de municípios, escolas, configurações; dados do Censo sob demanda por aba), **Turmas**, **Quadro de Aulas** (`quadro-aulas/cadastro`), **Plano de Ensino** (lista/turma/plano/aula), **Estrutura Acadêmica/Matrizes** (`MatrizForm`), **Métodos**, **Indicadores**, **Rendimento** (`rendimento-page-client`, drill-downs sob demanda), **Acompanhamento de Frequências**, **Ocorrências** (lista/form), **Comunicados** (lista/novo/edição), **Perfis** (lista/detalhe/matriz), **Auditoria**, **BNCC**, **Configurações** (justificativas de falta), **Uniformes**, **Faltas Justificadas**, **Rematrículas**.
   - Padrão por tela: página carrega uma vez por contexto; filtros/buscas com debounce/guarda; modais/detalhes sob demanda; `select` explícito; paginação/limites; sem recarga ao reativar aba; troca de escola/ano limpa contexto.
   - Se a medição apontar gargalo de banco (ex.: listas/relatórios/Rendimento/Acompanhamento), propor índices/RPCs em migration aditiva (Fase 4b), com `EXPLAIN`/medição antes/depois.

6. **Fase 5 — Escritas, feedback e duplo envio**
   - Revisar ações de salvar/editar/excluir/lote: estado pendente visível, bloqueio de duplo clique, atualização apenas dos blocos afetados, preservação de filtros/posição, retry sem perda de dados em erro.
   - Verificar que erros de rede/indisponibilidade em blocos secundários não derrubam a tela e que ações externas (Asaas) nunca bloqueiam a abertura de telas.

7. **Fase 6 — Validação final e relatório**
   - Re-medição completa (`auditoria/depois.json`) em 1366×900 e checagem 360×800; comparar com baseline e gerar `auditoria/relatorio.md` com SC-001..SC-011.
   - `npx tsc --noEmit`, `npx eslint` nos arquivos alterados, `npx next build`; QA manual do [quickstart.md](./quickstart.md) (cenários A–H).
   - Revisão de ociosidade (somente heartbeats de sessão), sessão única/expiração portal, permissões/escopo multi-escola e auditoria; atualizar `AGENTS.md` com resumo e pendências de ambiente.
   - Encerrar servidor/Chrome de teste e registrar limitações (ex.: perfil/acesso não disponível).

## Riscos e mitigação

| Risco | Mitigação |
|---|---|
| Remover revalidação ao reativar aba deixar dados desatualizados | Invalidar/atualizar após toda mutação do contexto, troca de escola/ano/turma/filtro e botão de atualizar; manter `revalidarNaAba` como opt-in documentado apenas se alguma tela exigir (medir impacto). |
| Regressão funcional em regras de negócio/cálculos | Ações agregadas reutilizam motores/helpers existentes; QA funcional e comparação de resultados antes/depois; não duplicar regra. |
| Enfraquecimento de segurança ao consolidar validações | Validadores oficiais continuam no início de cada ação agregada (sessão + permissão + escola); testes com usuário sem permissão/sessão expirada; nunca confiar em flags do cliente. |
| Harness CDP frágil ou lento para ~80 rotas | Seletores por `aria-label`/papel/texto, dados de teste estáveis, execução por grupos/filtros, timeout e logs; 3 rodadas com mediana; screenshots para diagnóstico. |
| Conflito de sessão única durante medições | Um único Chrome headless por vez, tratar diálogo "Sessão já ativa", não rodar em paralelo com outro login; credenciais nunca persistidas nos artefatos. |
| Escopo enorme (muitas telas) e risco de big-bang | Fases P1 → Portal → P2, cada uma com re-medição e build/tsc/eslint; correções isoladas por feature. |
| Gargalo real no banco (PostgREST/latência) não resolvido só no cliente | Fase 4b com evidência de medição; índices/RPCs aditivos em migration idempotente, sem alterar dados; medir novamente. |
| Acesso ao Portal/perfil escola indisponível | Solicitar acesso de teste ao responsável; se indisponível, registrar bloqueio, validar por código/testes estáticos e seguir com o restante; não simular bypass de autenticação. |
| Micro-otimização introduzir complexidade desnecessária | Priorizar somente achados com impacto medido; não criar infraestrutura/cache novo sem necessidade; reutilizar padrões existentes. |

## Complexity Tracking

Nenhuma violação constitucional. Não há exceções ou padrões novos a justificar: o plano reutiliza Server Actions + PostgREST admin, ações agregadas (spec 059), `useListagem`/`requestSeq`/debounce (spec 050), keep-alive de abas (spec 016/059), `useIsMobile` e componentes oficiais. Se um hook compartilhado de consulta for extraído (`use-consulta.ts`), será uma evolução do padrão vigente, sem nova biblioteca ou estrutura paralela.

## Out of Scope (reafirmado)

- Novas funcionalidades, mudanças de regra de negócio, permissões ou escopo multi-escola.
- Redesenho visual, novos componentes oficiais ou alteração de tokens.
- Migração para nova biblioteca de dados/cache (SWR, React Query, etc.) ou framework de testes.
- Mudança nos heartbeats de sessão única (spec 058) ou no comportamento de autenticação/expiração do Portal.
- Otimização de latência de serviços externos (Asaas, BrasilAPI) ou processamento pesado de PDF no navegador — apenas isolamento para não bloquear a tela.
