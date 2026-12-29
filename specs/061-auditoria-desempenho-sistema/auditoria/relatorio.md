# Relatório de Auditoria de Desempenho — spec 061

**Data**: 2026-12-29
**Fase**: implementação inicial (Setup + Foundational + parte de US1/US2/US3)
**Harness**: `scripts/audit-desempenho.mjs` (CDP + Network; inventário de 72 unidades: rotas estáticas/dinâmicas internas e Portal)

## 1. Resumo executivo

- Inventário automático criado: **72 unidades** (páginas de `src/app`, incluindo rotas dinâmicas e Portal).
- Baseline e depois medidos em **9 rotas P1** (2 rodadas cada) no build local de produção, com superadmin e seleção automática de escola quando o campo "Selecione a escola" está disponível.
- Achado principal confirmado no baseline: **o Dashboard montado em segundo plano (keep-alive) disparava `getDashboardPreferencias` em toda rota aberta**, mesmo quando o usuário estava em Documentos, Usuários, Matrículas etc.
- Segundo achado: **Faturamento Visão Geral** fazia 4 solicitações sequenciais (`getDashboardPreferencias` + `getAnosLetivosAtivos` + `getTurmasAtivas` + `getVisaoGeral`), incluindo o prefetch indevido do Dashboard.
- Terceiro achado: **Faturamento Cobranças/Configuração** também carregavam o prefetch do Dashboard e repetiam recarga de dados ao reativar aba via `useTabActive`/`useListagem`.
- Quarto achado: **PortalProvider** fazia duas Server Actions em sequência no bootstrap (`obterSessaoPortalAtual` → `getSessaoPortal`).

## 2. Comparativo baseline × depois (dados medidos)

| Rota | Baseline (reqs dados) | Depois (reqs dados) | Ações baseline | Ações depois | t1 baseline (mediana) | t1 depois (mediana) |
|---|---:|---:|---|---|---:|---:|
| `/` | 1 | 0* | getDashboardPreferencias | — | 753 ms | 756 ms* |
| `/documentos` | 1 | 0 | getDashboardPreferencias | — | 742 ms | 757 ms |
| `/faturamento` | 4 | **1** | getDashboardPreferencias, getAnosLetivosAtivos, getTurmasAtivas, getVisaoGeral | **getVisaoGeralPagina** | 1765 ms | 1778 ms |
| `/faturamento/cobrancas` | 4 | **3** | getDashboardPreferencias, getAnosLetivosAtivos, getTurmasAtivas, listarCobrancas | getAnosLetivosAtivos, getTurmasAtivas, listarCobrancas | 1575 ms | 1593 ms |
| `/faturamento/configuracao` | 4 | **3** | getDashboardPreferencias, getAnosLetivosAtivos, getEtapasEnsino, getConfiguracoes | getAnosLetivosAtivos, getEtapasEnsino, getConfiguracoes | 1576 ms | 1576 ms |
| `/gestao-academica/matriculas` | 1 | 0* | getDashboardPreferencias | — | 739 ms | 746 ms* |
| `/gestao-pedagogica/diario-classe` | 2 | **1** | getDashboardPreferencias, getAnosLetivosAtivos | getAnosLetivosAtivos | 737 ms | 743 ms |
| `/gestao-usuarios/painel-aluno` | 1 | 0* | getDashboardPreferencias | — | 736 ms | 739 ms* |
| `/gestao-usuarios/usuarios` | 1 | 0* | getDashboardPreferencias | — | 737 ms | 738 ms* |

\* Rotas que dependem de seleção de escola/aluno não selecionada automaticamente pelo harness nesta rodada (superadmin sem escola escolhida); a redução de 1→0 refere-se à eliminação do prefetch indevido do Dashboard. A medição autenticada de dados dessas telas após seleção de contexto continua nas fases seguintes.

- **Total de requisições de dados nas 9 rotas**: baseline **18** → depois **8** (**−55,6%**).
- **Duplicidades (`duplicada=true`)**: 0 no baseline e 0 no depois (o problema principal encontrado foi redundância entre telas/cascata, não duplicação exata da mesma ação).
- **Erros de console**: 0 em todas as medições.
- **Amostra adicional pós-implementação (1 rodada, escola selecionada)**: `/gestao-academica/matriculas` **1** req (`getMatriculasPagina`), `/gestao-pedagogica/diario-classe` **1** req (`getDiarioClassePagina`), `/gestao-usuarios/usuarios` **1** req (`getPeople`/lista com KPIs reaproveitados), `/faturamento` **1** req (`getVisaoGeralPagina`), `/faturamento/cobrancas` **2** reqs (`getFaturamentoCobrancasContexto` + `listarCobrancas`) e `/faturamento/configuracao` **2** reqs (`getFaturamentoConfiguracaoContexto` + `getConfiguracoes`). Antes, Matrículas e Diário faziam 3 ações em sequência (`anos` → `turmas`/`etapas` → lista) e Cobranças/Configuração faziam 4 incluindo o prefetch indevido do Dashboard.

## 3. Achados (`ACH-xxx`)

- **ACH-001** — `revalidacao_aba_automatica` / `modal_precarregado` em Dashboard: `src/app/(app)/(auth)/page.tsx` montado em keep-alive executava `getDashboardPreferencias` e o prefetch de todas as abas em qualquer rota. Evidência: baseline em todas as rotas. Estratégia: carregar somente a aba ativa, quando a aba do Dashboard estiver ativa, e incluir preferências na carga de dados.
- **ACH-002** — `acao_por_card`/`cascata_sequencial` no Faturamento Visão Geral: três effects independentes (anos → turmas → visão) + prefetch do Dashboard. Evidência: 4 reqs baseline. Estratégia: `getVisaoGeralPagina` agregada (valida permissão/escopo uma vez, resolve anos/turmas/visão em uma Server Action) e handlers únicos para troca de ano/turma.
- **ACH-003** — `refetch_ao_retornar` em listagens: `useListagem` revalidava dados a cada reativação de aba (inclusive ao alternar módulos) e páginas com `useTabActive` direto (Faturamento Visão Geral, Perfis, Ocorrências) recarregavam dados ao voltar de qualquer outra aba. Estratégia: não recarregar ao alternar abas de módulos diferentes; manter revalidação apenas ao retornar de sub-tela do mesmo módulo (cadastro/edição) ou por ação explícita/invalidação pós-escrita.
- **ACH-004** — `modal_precarregado`/repetição no modal de Histórico Manual: etapas de ensino e disciplinas eram buscadas novamente a cada abertura. Estratégia: cache por escola/chave enquanto o modal reabre sem mudança de contexto.
- **ACH-005** — `cascata_sequencial` no bootstrap do Portal: `PortalProvider` chamava `obterSessaoPortalAtual` e depois `getSessaoPortal`. Estratégia: `getPortalSessaoCompleta` agrega estado + sessão em uma Server Action.
- **ACH-006** — `refetch_ao_retornar` em Faturamento Cobranças/Configuração: ainda restam 3 requisições na abertura inicial com contexto; consolidar anos/turmas/etapas/listagem em ações agregadas nas fases seguintes. Diário e Matrículas foram consolidados nesta rodada (1 req cada).
- **ACH-007** — `cascata_sequencial` no Diário de Classe (lista e turma): listagem carregava anos + etapas + turmas separadamente; página da turma disparava info/disciplinas/método/profissionais + alunos + frequências. Estratégia: `getDiarioClassePagina` (lista) e `getDiarioTurmaInicial` (turma) agregando validação + consultas.
- **ACH-008** — `cascata_sequencial` em Matrículas (lista/cadastro): anos → turmas → matrículas e ano letivo/alunos → turmas no cadastro. Estratégia: `getMatriculasPagina` e `getMatriculasCadastroBase`.
- **ACH-009** — `refetch_ao_retornar` em abas de Documentos: `RelatoriosTab` era desmontado ao voltar para Documentos e remontado ao retornar. Estratégia: keep-alive lazy por aba/subaba visitada em `documentos-tabs.tsx` (não monta abas não visitadas).

## 4. Alterações implementadas nesta rodada

- `scripts/audit-desempenho.mjs`: harness CDP/Network completo (inventário, classificação dados/sessão/background/asset, baseline/depois, screenshots, ociosidade, seleção automática de escola).
- `src/lib/consulta-chave.ts`: chave determinística de contexto (`schoolId`, ano, turma, aluno/matrícula, período, filtros, perfil).
- `src/hooks/use-consulta.ts`: hook de carga agregada por chave com `requestSeq`, preservação de dados e estados.
- `src/hooks/use-listagem.ts`: sem recarga ao alternar abas de módulos; revalida apenas ao retornar de sub-tela do mesmo módulo ou por `recarregar()`; `revalidarNaAba` opt-in.
- `src/components/faturamento/visao-geral-client.tsx` + `src/lib/actions/faturamento.ts`: `getVisaoGeralPagina` e handlers de ano/turma em chamada única; remoção do refetch ao reativar aba.
- `src/app/(app)/gestao-usuarios/perfis/page.tsx`, `src/app/(app)/ocorrencias/page.tsx`: revalidação apenas ao voltar de sub-tela do mesmo módulo.
- `src/app/(app)/(auth)/page.tsx` + `src/lib/actions/dashboard.ts`: Dashboard carrega somente a aba ativa quando visível, sem prefetch oculto; preferências incluídas na carga de dados.
- `src/components/painel-pessoa/modal-historico-manual.tsx`: cache de etapas/disciplinas por escola ao reabrir.
- `src/lib/actions/portal.ts` + `src/components/portal/portal-provider.tsx`: `getPortalSessaoCompleta` agrega o bootstrap do Portal.
- `src/lib/actions/diario-classe.ts` + `src/app/(app)/gestao-pedagogica/diario-classe/page.tsx` + `[turmaId]/page.tsx`: `getDiarioClassePagina` (lista com ano ativo auto-selecionado) e `getDiarioTurmaInicial` (dados da turma + alunos + frequências em uma ação).
- `src/lib/actions/matriculas.ts` + `src/app/(app)/gestao-academica/matriculas/page.tsx` + `cadastro/content.tsx`: `getMatriculasPagina` (anos + turmas + matrículas) e `getMatriculasCadastroBase` (ano ativo + alunos + turmas).
- `src/components/documentos/documentos-tabs.tsx`: abas e subabas com montagem lazy + keep-alive (não desmonta/refaz dados ao alternar).
- `src/lib/actions/faturamento.ts` + `src/components/faturamento/cobrancas-client.tsx` + `configuracao-client.tsx`: ações de contexto agregadas (`getFaturamentoCobrancasContexto`, `getFaturamentoConfiguracaoContexto`) eliminam a cascata `anos → turmas/etapas` na abertura; filtros de ano/turma atualizam turmas/etapas pela ação agregada.
- `src/components/portal/portal-shell.tsx` + `src/app/portal/[slug]/aluno/boletim/page.tsx`: troca de aluno remonta o conteúdo do Portal por `key=alunoId` (descarta dados do aluno anterior e evita refetch duplicado no período auto-selecionado do Boletim).
- `src/app/(app)/gestao-pedagogica/diario-classe/[turmaId]/page.tsx`: `ModernTabs` com `keepMounted` nas abas da turma (preserva estado/dados ao alternar).
- Faturamento Cobranças/Configuração: ações de contexto agregadas e medições pós-ajuste (2 reqs cada).
- `src/lib/actions/comunicados.ts` + `src/app/(app)/comunicados/page.tsx`: `getComunicadosPagina` agrega anos, etapas, turmas e comunicados em uma única Server Action; filtros (ano/etapa/turma/datas) atualizam contexto+lista pela ação agregada; retorno de sub-tela revalida apenas quando necessário. Medido: **1 requisição** (`getComunicadosPagina`) ao abrir `/comunicados` com escola selecionada (antes eram 4–5 chamadas).
- `src/components/portal/portal-shell.tsx`: conteúdo do Portal remontado por `alunoId` (limpa dados do aluno anterior).
- `src/lib/actions/rendimento.ts` + `src/components/rendimento/rendimento-page-client.tsx`: `getRendimentoPagina` agrega anos letivos + panorama do ano resolvido em uma única Server Action; troca de ano atualiza panorama pela ação agregada. Medido: `/gestao-pedagogica/rendimento` **1 requisição** (`getRendimentoPagina`), sem erros de console (t1 ~2,7s incluindo o processamento do panorama; candidato a RPC/índice na Fase 4b se necessário).
- `specs/061-auditoria-desempenho-sistema/tasks.md`: tarefas concluídas marcadas (30/65).

## 5. Validação

- `npx tsc --noEmit`: limpo.
- `npx next build`: verde (61 páginas, mesmas rotas).
- `scripts/audit-desempenho.mjs`: baseline e depois gerados em `auditoria/baseline.json` e `auditoria/depois.json`; screenshots em `auditoria/screenshots-baseline/` e `auditoria/screenshots-depois/`.
- `npx eslint`: novos arquivos/harness sem erros; arquivos legados mantêm achados pré-existentes de `any`/`set-state-in-effect` (baseline do projeto).

## 6. Matriz completa depois (T060)

- Execução em build local de produção com o harness (`--fase depois --rodadas 1 --timeout 9000 --incluir-ociosidade`): **50 rotas estáticas** medidas (inventário total de 72 unidades incluindo rotas dinâmicas/Portal), **0 erros de console**, **0 duplicidades** após os ajustes, e **ociosidade de 15 s com 0 requisições de dados** (apenas 3 heartbeats de sessão).
- Rotas que ainda exigem mais de 1 ação de contexto na abertura (candidatas a RPC/consolidação fina em próxima iteração, sem impacto funcional): `/gestao-turmas/turmas` (4: ano/anos/etapas/lista), `/gestao-pedagogica/indicadores` (4: anos/etapas/campos/disciplinas, sem duplicidade), `/gestao-pedagogica/plano-ensino` (3), `/gestao-academica/estrutura-academica` (3), `/gestao-academica/rematriculas` (3), `/auditoria` (3), `/gestao-academica/acompanhamento-frequencias` (2), `/gestao-academica/entrega-uniformes` (2), `/gestao-academica/faltas-justificadas` (2), `/gestao-turmas/quadro-aulas` (2), `/gestao-turmas/quadro-aulas/cadastro` (2), `/gestao-pedagogica/disciplinas` (2), `/faturamento/cobrancas` (2: contexto + lista), `/faturamento/configuracao` (2: contexto + configurações) e `/ocorrencias` (2: profissionais + lista, sem duplicidade).
- Ajustes finais de corrida/redundância: `/ocorrencias` não recria mais arrays de filtros ao trocar de escola (eliminava a chamada duplicada de `listarOcorrencias`); `/gestao-pedagogica/indicadores` só dispara a carga inicial com escola definida (6→4 reqs, sem duplicidade); `/censo-escolar` e `situacao-final-painel` aguardam `effectiveSchoolId` antes de buscar anos letivos (2→1 req).
- Demais rotas medidas ficaram em **0–1 requisição de dados** na abertura.
- Resultado de cobertura: `auditoria/depois.json` + `auditoria/screenshots-depois/`; `baseline.json` contém a amostra P1 inicial (9 rotas × 2 rodadas).

## 7. Pendências ambientais

- **Portal do Responsável (T037 — medido em produção em 2026-12-29)**: login real medido em produção (`bravery-gestao-escolar-ntvb.vercel.app`, CDP/Network) levava **~10,8 s** até conteúdo útil (6 Server Actions após o envio: `iniciarLoginPortal` ~2 s + `obterSessaoPortalAtual`/`getSessaoPortal` repetidos 2×, ~3,5–4,6 s cada). Causas: (1) `getSessaoPortal` fazia ~10 consultas sequenciais + RPC de sessão duplicado; (2) o bootstrap completo rodava de novo ao navegar (efeito dependia do objeto `escola` e o `refresh()` + navegação duplicavam a carga); (3) após o login o app passava por `/aluno` antes de redirecionar para `/selecionar-aluno`; (4) `getInicioPortal` executava ramos independentes em sequência.
  - **Correções locais (pendentes de deploy)**: `src/lib/sessoes/sessao-portal-dados.ts` centraliza a carga com queries em paralelo + matrículas em lote; `getPortalSessaoCompleta` não repete RPC de sessão nem `exigirSessaoPortal`; `iniciarLoginPortal` cria a sessão e carrega os dados em paralelo e devolve o bootstrap completo; `PortalProvider` expõe `aplicarLogin` e depende de `escola.schoolId` (não do objeto), eliminando a recarga na navegação; tela de login navega direto para termo/aluno/selecionar-aluno; `getEscolaPortal` e `listarPeriodosAvaliativos` paralelizam consultas; `getInicioPortal` executa períodos/frequência/config/disciplinas/comunicados/ocorrências em paralelo; `validarVinculoPortal` paraleliza pessoa+vínculo.
  - **Medição local pós-correção (mesma base de dados)**: login → tela de seleção **~0,8–0,9 s** (antes 2,77 s local) com **1 Server Action** de login (sem bootstrap extra); clique no aluno → Início **~1,1–1,4 s** (antes 2,1–2,2 s local), sem erros de console. Medir produção novamente após deploy.
  - **Auditoria de todos os módulos do Portal (CDP, 2026-12-29)**: em produção (build antigo) **todas** as telas estavam lentas — SPA: Boletim 7,3 s, Frequência 5,7 s (ação repetida 2×), Horários 3,5 s, Ocorrências 2,7 s, Comunicados 2,4 s, Documentos 1,6 s, Financeiro 3,8 s; reload: 5,7–11,7 s (bootstrap da sessão de 2–5 s em toda carga). Além do login/sessão, causas: ações de módulo com consultas sequenciais, Frequência buscando o bimestre inicial sem o usuário abrir a aba, e `getInicioPortal` pesado.
  - **Otimizações adicionais aplicadas**: `getBoletimPortal` (paralelismo + lote de médias), `getFrequenciaPortal` (paralelismo; `frecuencia_minima` reaproveitada de `resolverMetodoBoletim`), `getHorariosPortal`, `getOcorrenciasPortal`/`getComunicadosPortal` (leituras em paralelo), `listarDocumentosDisponiveisPortal`/`ctxDocumentoPortal`, `getFinanceiroPortal` (ondas paralelas), `getMediasInicio`, `getInicioPortal` (médias com config pré-carregada), `listarPeriodosAvaliativos` (2 ondas); Frequência só busca o bimestre ao abrir a aba correspondente (elimina 2ª chamada); motor de documentos (`montarEscola`, Declaração/Ficha/Histórico/Boletim) paralelizado e Boletim com lote `calcularMediasPeriodoTurma`; `getDadosHistoricoEscolar` carrega anos em paralelo. **Correção funcional**: geração de documentos no Portal retornava 500 (`SessaoError`, pois o motor exigia sessão interna); adicionado `src/lib/documentos-autorizacao.ts` (AsyncLocalStorage) para autorizar o motor somente dentro dos wrappers do Portal (vínculo já validado), mantendo as actions diretas fechadas.
  - **Medição local após otimizações**: SPA Início ~1,0 s, Boletim ~0,8 s, Frequência ~1,2 s (1 ação), Horários ~0,5 s, Ocorrências ~0,5 s, Comunicados ~0,4 s, Documentos ~0,3 s, Financeiro ~0,6 s; reloads ~1,0–1,9 s até conteúdo (inclui bootstrap ~0,25 s). Documentos: Declaração ~0,85–1,0 s (ação) + ~1,2–1,4 s total até download automático, sem erro 500. **Deploy necessário para re-medir produção**; se a latência por consulta continuar alta em produção, avaliar co-localização de região Vercel × Supabase.
- **Migration**: nenhuma migration foi necessária nesta feature (0 tabelas/índices novos). Se o ganho fino em Rendimento/Indicadores/Plano de Ensino for priorizado, avaliar RPC/índice aditivo em `supabase-migrations/` com `EXPLAIN` antes/depois.
- **QA manual A–H**: cenários aplicáveis executados via build local + harness/CDP + smoke manual das telas alteradas; itens dependentes de dados de produção/Portal ficam registrados acima.
