---
description: "Task list — Relatórios Customizados em Documentos"
---

# Tasks: Relatórios Customizados em Documentos

**Input**: Design documents from `/specs/060-relatorios-customizados/`

**Prerequisites**: `plan.md` (required), `spec.md` (required), `research.md`, `data-model.md`, `contracts/`, `quickstart.md`

**Tests**: Não há suíte automatizada no projeto e a spec não solicita TDD. A verificação é feita por `npx tsc --noEmit`, `npx eslint` nos arquivos novos/alterados, `npx next build`, smoke Node/TS dos helpers puros e QA manual do `quickstart.md` (Fase final).

**Organization**: Tarefas agrupadas por história de usuário (US1–US6) para permitir entrega incremental e teste independente. A ordem das fases prioriza as histórias P1 primeiro (US1 → US3 → US2 → US6), depois P2 (US4 → US5) e, por fim, polimento.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Pode rodar em paralelo (arquivos diferentes, sem dependências incompletas)
- **[Story]**: História de usuário correspondente (`US1`–`US6`)
- Caminhos exatos de arquivos estão incluídos nas descrições

## Path Conventions

- Projeto único Next.js: `src/`, `supabase-migrations/` e `specs/060-relatorios-customizados/` na raiz do repositório.
- Nova migration: `supabase-migrations/relatorios_customizados.sql`.
- Sem novas dependências npm e sem novas rotas.

---

## Phase 1: Setup (Base de dados e tipos compartilhados)

**Purpose**: Criar a estrutura persistente e os módulos neutros básicos usados por todas as histórias.

- [X] T001 Criar `supabase-migrations/relatorios_customizados.sql` com a tabela `relatorios_preferencias` conforme `data-model.md` §2 (colunas, checks, `criado_por`/`atualizado_por`, índice único `relatorios_preferencias_school_nome_uniq` em `(school_id, lower(btrim(nome)))`, índice `(school_id, updated_at DESC)`, trigger `update_updated_at_column`, RLS habilitada, `REVOKE ALL` de `anon`/`authenticated` e `GRANT` para `service_role`) e comentários de tabela/colunas.
- [X] T002 Acrescentar no mesmo `supabase-migrations/relatorios_customizados.sql` as sete views `relatorios_vw_matriculas`, `relatorios_vw_turmas`, `relatorios_vw_profissionais`, `relatorios_vw_responsaveis`, `relatorios_vw_ocorrencias`, `relatorios_vw_uniformes` e `relatorios_vw_mensalidades` exatamente com as colunas de `data-model.md` §3 (LATERAL de matrícula de referência para Responsáveis/Uniformes; subqueries escalares para nomes; `mensalidade_vencida` = `situacao = 'pendente' AND vencimento < CURRENT_DATE` em Mensalidades), mais índices `IF NOT EXISTS` (§3.8), `security_invoker = true`, `REVOKE ALL ... FROM anon, authenticated`, `GRANT SELECT ... TO service_role` e `COMMENT ON VIEW` — depende de T001.
- [X] T003 [P] Criar `src/lib/relatorios/tipos.ts` com os tipos neutros de `data-model.md` §5 e `contracts/config-relatorio.md` §1 (`TipoCampo`, `OperadorFiltro`, `FiltroRelatorio`, `OrdenacaoRelatorio`, `ConfigRelatorio`, `EntidadePublica`, `CampoPublico`, `OpcaoFiltro`, `PrevisualizacaoRelatorio`, `PreferenciaRelatorioDTO`, `PermissoesRelatorios`, `ModoRelatorio`).
- [X] T004 [P] Criar `src/lib/relatorios/formato.ts` com formatação neutra: data `dd/mm/aaaa`, CPF, moeda BRL, número pt-BR, Sim/Não, turnos (`nomesTurnos`), rótulos de enums existentes (situação de matrícula, regime/situação de vínculo, tipo de ocorrência, situação de mensalidade), placeholder de nulo (`—`), rótulos dos operadores e `descreverFiltroParaPdf(filtro, campo, rotulosValores)`.

---

## Phase 2: Foundational (Catálogo, validação e camada de consulta)

**Purpose**: Base bloqueante para todas as histórias: catálogo único, validação pura, query builder PostgREST e action de catálogo com permissão/escola.

**⚠️ CRITICAL**: Concluir antes de iniciar US1.

- [X] T005 [P] Criar `src/lib/relatorios/validacao.ts` com funções puras: `filtroCompleto`, `normalizarFiltro`, `validarConfigRelatorio(entidade, config, campos)`, `validarNomePreferencia`, `agruparLinhasPorCampo`, `contarPorGrupo` e cálculo de `filtrosIgnorados`, seguindo `data-model.md` §6 e `contracts/config-relatorio.md` §2.
- [X] T006 Criar `src/lib/relatorios/catalogo.ts` (server-side) com as 7 entidades de `spec.md` FR-007: `id`, `nome`, `descricaoLeiga` em linguagem simples, `exemplos`, `view`, `recursosExigidos` (Mensalidades: `['faturamento.visao-geral', 'faturamento.cobrancas']`), `grupos` ordenados e `campos` (id lógico estável, grupo, rótulo, tipo, coluna de exibição/filtro/ordenação, formatação, operadores derivados do tipo, fonte de opções estática/dinâmica, `dependeDe`, `filtrar`/`ordenar`/`agrupar`) conforme `data-model.md` §4 e `contracts/config-relatorio.md` §2.2; não incluir campos de saúde nem pedagógicos calculados.
- [X] T007 Criar `src/lib/relatorios/consulta-server.ts` com: `resolverConfigRelatorio(entidade, config)` contra o allowlist do catálogo; `aplicarFiltrosPostgrest(query, filtrosResolvidos)` cobrindo `igual`, `diferente`, `maior`, `maior_ou_igual`, `menor`, `menor_ou_igual`, `entre`, `dentro`, `esta_vazio`, `nao_esta_vazio`, `contem` (com escape de `%`, `_`, `\`); `aplicarOrdenacao` (grupo + ordenação, `nullsFirst: false`); `consultarPaginaPreview` (range 20 + count exact); `contarPorGrupoProjetado` (projeção da coluna de grupo em blocos de 1.000 até 10.000); `consultarPaginaExportacao` (range até 10.000); `formatarLinhasParaSaida`; e consultas às views sempre com `eq('school_id', schoolId)` — depende de T003–T006.
- [X] T008 Criar `src/lib/actions/relatorios.ts` (`'use server'`, somente exports async) com os guards compartilhados (`validarPermissaoEstrita`/`validarPermissoesComEscola` para `relatorios` e `validarEscolaDaPessoa`, resolução do ator via sessão) e implementar `getCatalogoRelatorios(schoolId, pessoaId?)` retornando o catálogo público (sem `view`/colunas SQL) e `{ podeCriar, podeEditar, podeExcluir }` via `obterPermissoesAtor`, conforme `contracts/relatorios-actions.md` §1 — depende de T006, T007.
- [X] T009 Executar smoke de coerência entre `src/lib/relatorios/catalogo.ts` e `supabase-migrations/relatorios_customizados.sql`: para cada entidade/campo público verificar que a coluna existe na view (consulta à view ou checagem via PostgREST `select=coluna&limit=1`), que todas as entidades têm os 7 ids esperados e que `anon` não acessa as views; corrigir divergências em `catalogo.ts`/migration — depende de T006–T008.

**Checkpoint**: migration estrutural pronta, catálogo e query layer validados, action de catálogo operante.

---

## Phase 3: User Story 1 - Montar um relatório customizado e exportar em PDF (Priority: P1) 🎯 MVP

**Goal**: O usuário escolhe uma entidade, seleciona colunas, vê a pré-visualização em tempo real e exporta o PDF em uma nova guia; os relatórios fixos são removidos.

**Independent Test**: Selecionar "Alunos Matriculados", marcar Nome do Aluno e Turma, conferir a pré-visualização e clicar em Exportar PDF; verificar a nova guia com o PDF (timbre, título, colunas, data). Conferir também que os cards antigos não existem mais.

### Implementation for User Story 1

- [X] T010 [US1] Implementar `previsualizarRelatorio` em `src/lib/actions/relatorios.ts` (`contracts/relatorios-actions.md` §3): validar sessão/permissão/escola, validar config, descartar/sinalizar filtros incompletos, consultar view com filtros + ordenação + range de 20 + count exato, formatar linhas e retornar `PrevisualizacaoRelatorio` com `total`, `totalPaginas`, `colunas`, `linhas`, `filtrosIgnorados`, `agrupamento`, `contagensGrupo` (base nula até US4) e `contagemParcial` — depende de T007, T008.
- [X] T011 [US1] Implementar em `src/lib/actions/relatorios.ts` `getEscolaRelatorio` (reutilizando `montarEscola` de `src/lib/actions/documentos.ts`) e `getPaginaExportacaoRelatorio` (`contracts/relatorios-actions.md` §4: limite padrão/máx 1.000, teto 10.000, `total`, `cortado`, linhas formatadas) — depende de T007, T008.
- [X] T012 [P] [US1] Criar `src/components/documentos/relatorios/entidade-card.tsx`: `PageSection` "Tipo de Relatório" com Select de seleção única das entidades do catálogo público, descrição leiga e exemplos da entidade selecionada, estado vazio orientando a escolha e callback de troca (que sinaliza reset ao builder) — depende de T003.
- [X] T013 [P] [US1] Criar `src/components/documentos/relatorios/colunas-card.tsx` (base): `PageSection` "Colunas e Ordenação" com checkboxes agrupados por `grupo` na ordem do catálogo, contador de selecionadas, marcação adicionando ao final de `config.colunas` e desmarcação removendo; a ordenação manual/ordenação-agrupamento serão estendidas em US4 — depende de T003.
- [X] T014 [P] [US1] Criar `src/components/documentos/relatorios/preview-card.tsx` (base): `PageSection` "Pré-visualização" com tabela na ordem das colunas, cabeçalhos amigáveis, linhas formatadas, `<Pagination>` de 20/página, contador total, estados sem entidade/sem colunas/carregando (skeleton apenas no card)/erro com "Tentar novamente"/sem resultados, avisos de filtros ignorados, corte e >12 colunas; blocos de grupo serão adicionados em US4 — depende de T003.
- [X] T015 [US1] Criar `src/components/documentos/relatorios/relatorios-builder.tsx` com `EstadoBuilder` (`contracts/config-relatorio.md` §1), reset de filtros/colunas/ordenação/agrupamento/preview ao trocar de entidade, debounce de 400 ms + `requestSeq` para chamar `previsualizarRelatorio`, reset de página ao mudar a configuração, integração dos cards T012–T014, espaço reservado do card de Filtros (preenchido em US3), aviso de densidade >12 colunas e rodapé sticky com Exportar PDF / Salvar Preferência / Cancelar (ações de salvar/cancelar ligadas em US2/US5) — depende de T010, T012–T014.
- [X] T016 [P] [US1] Criar `src/components/documentos/relatorios/relatorio-customizado-pdf.tsx` com o componente react-pdf (`contracts/pdf-layout.md` §2: timbre fixo da escola via `IdentidadeEscola`/`PDF_PALETTE`, título "Relatório — {Entidade}", data de emissão, seção de filtros por extenso, cabeçalho de tabela fixo, linhas zebradas, mensagem de nenhum resultado, aviso de corte, rodapé fixo com endereço/contato/rodapé e "Página X de Y", retrato até 6 colunas e paisagem acima, larguras/pesos adaptativos) e o helper `exportarRelatorioPdf` (`window.open('', '_blank')` sincronamente, placeholder, `opener = null`, busca de `getEscolaRelatorio` + blocos de `getPaginaExportacaoRelatorio` até 10.000, `pdf(...).toBlob()`, navegação para `blob:` URL, revogação após 60 s, fechamento da aba e erro em falha/bloqueio de pop-up) — depende de T004, T011.
- [X] T017 [US1] Ligar "Exportar PDF" em `src/components/documentos/relatorios/relatorios-builder.tsx` ao helper `exportarRelatorioPdf` de `relatorio-customizado-pdf.tsx`: estado `exportando`, bloqueio com menos de uma coluna, toast de sucesso/corte/erro, aviso de pop-up bloqueado e preservação da configuração — depende de T015, T016.
- [X] T018 [US1] Reescrever `src/components/documentos/relatorios-tab.tsx` para carregar o catálogo (`getCatalogoRelatorios`) e renderizar `RelatoriosBuilder` com estados de carregamento/erro/sem permissão, removendo a galeria fixa e os imports de `relatorio-matriculas`/`relatorio-desempenho`; preservar as props existentes `schoolId`/`pessoaId` e usar o catálogo público retornado — depende de T008, T015.
- [X] T019 [US1] Remover os relatórios fixos: excluir `src/components/documentos/relatorio-matriculas.tsx`, `src/components/documentos/relatorio-matriculas-pdf.tsx`, `src/components/documentos/relatorio-desempenho.tsx`, `src/components/documentos/relatorio-desempenho-pdf.tsx`, `src/lib/actions/relatorio-matriculas.ts` e `src/lib/actions/relatorio-desempenho.ts`; garantir zero referências remanescentes em `src/` (grep) e manter o recurso `relatorios` — depende de T018.

**Checkpoint**: US1 funcional e testável isoladamente (entidade → colunas → preview → PDF em nova guia; relatórios fixos removidos).

---

## Phase 4: User Story 3 - Filtrar dados com filtros dinâmicos e operadores de comparação (Priority: P1)

**Goal**: Filtros múltiplos por entidade, com operadores adequados ao tipo, opções dinâmicas em cascata e limpeza de valores inválidos.

**Independent Test**: Em Alunos Matriculados, aplicar Ano Letivo diferente de 2025, abrir Turma e confirmar que só lista turmas de anos diferentes de 2025; testar "dentro", "entre", "contém", "está vazio"/"não está vazio"; trocar o ano e ver o valor de turma incompatível ser limpo.

### Implementation for User Story 3

- [X] T020 [US3] Implementar `getOpcoesFiltroRelatorio` em `src/lib/actions/relatorios.ts` (`contracts/relatorios-actions.md` §2): validar sessão/permissão/escola/campo filtrável, resolver opções estáticas do catálogo e dinâmicas de `consulta-server.ts` (anos letivos, turmas, alunos, etapas, funções, responsáveis, profissionais) respeitando dependências, `termo`, limite de 100 + valores já selecionados, retorno ordenado por rótulo — depende de T007, T008.
- [X] T021 [P] [US3] Criar `src/components/documentos/relatorios/filtro-valor.tsx`: controles de valor por tipo (`referencia`/`enum` com Combobox/Command e busca com debounce; seleção múltipla por pills + busca para `dentro`; `DatePicker` para data; Input numérico/texto; Select Sim/Não; nenhum controle para vazio/não vazio), com estados de carregamento/sem opção e rótulos acessíveis — depende de T003.
- [X] T022 [US3] Criar `src/components/documentos/relatorios/filtros-card.tsx`: "Adicionar filtro", linhas com campo (Select agrupado por grupo), operador conforme matriz do tipo, valor via `filtro-valor.tsx`, remover; validação inline (filtro incompleto, `entre` invertido/não numérico, valor de data inválido); ao alterar/remover dependência, limpar valores dependentes imediatamente, recarregar opções com cache por campo e guarda de corrida, exibir avisos de seleção indisponível; manter estado em `config.filtros` via callbacks do builder — depende de T020, T021.
- [X] T023 [US3] Integrar `FiltrosCard` em `src/components/documentos/relatorios/relatorios-builder.tsx`: substituir o espaço reservado do card de Filtros, enviar à pré-visualização apenas filtros completos, resetar página ao mudar filtros, exibir avisos de `filtrosIgnorados` e manter os filtros no formato serializável de `ConfigRelatorio` — depende de T015, T022.
- [X] T024 [US3] Completar/ajustar em `src/lib/relatorios/consulta-server.ts` as consultas de opções dinâmicas do pacote (turmas por ano/aluno, alunos por turma/ano, etapas por ano, responsáveis/profissionais por recorte) e a aplicação dos operadores restantes (`entre`, `dentro`, `contem`, vazio/não vazio) conforme `contracts/config-relatorio.md` §2.1–§2.2; validar por smoke com asserts os cenários de cascata e operadores — depende de T007, T020.

**Checkpoint**: filtros completos funcionam de ponta a ponta, incluindo dinâmica em cascata e operadores.

---

## Phase 5: User Story 2 - Salvar e reutilizar preferências de relatório da escola (Priority: P1)

**Goal**: Preferências da escola com Usar/Editar/Excluir, "Salvar Preferência" sempre cria nova e o card orienta quando vazio.

**Independent Test**: Salvar um relatório como preferência, sair e voltar à aba, usar a preferência, alterar um filtro, salvar com outro nome e confirmar que a original permanece intacta; editar/renomear, excluir e conferir visibilidade por outro usuário da mesma escola.

### Implementation for User Story 2

- [X] T025 [US2] Implementar em `src/lib/actions/relatorios.ts` `listarPreferenciasRelatorio` (permissão `relatorios/visualizar`, lista por `school_id` com nomes de criador/atualizador via join `people`, ordenada por nome) e `salvarPreferenciaRelatorio` (permissão `relatorios/criar`, valida nome 1–120 e config completo, trata conflito 23505 com `Já existe uma preferência com este nome nesta escola.`, define `criado_por`/`atualizado_por`, audita `criar` em `Documentos — Relatórios` via `registrarAuditoria`) — depende de T005, T008.
- [X] T026 [US2] Implementar em `src/lib/actions/relatorios.ts` `atualizarPreferenciaRelatorio` (permissão `relatorios/editar`, busca por `(id, school_id)`, valida nome/config, conflito, `atualizado_por`, audita `editar` com snapshots) e `excluirPreferenciaRelatorio` (permissão `relatorios/excluir`, busca por `(id, school_id)`, exclui, audita `excluir` com snapshot anterior) conforme `contracts/relatorios-actions.md` §5 — depende de T025.
- [X] T027 [P] [US2] Criar `src/components/documentos/relatorios/salvar-preferencia-dialog.tsx`: Dialog oficial para salvar nova preferência (título "Salvar Preferência", campo Nome obrigatório/max 120 com `aria-required`, botões Salvar Preferência/Cancelar) e atualizar existente (título "Atualizar preferência", nome pré-preenchido editável, botões Atualizar preferência/Cancelar), com estado salvando, erro inline do cliente e do servidor (vazio/duplicado) e sem fechar em erro — depende de T003.
- [X] T028 [P] [US2] Criar `src/components/documentos/relatorios/preferencias-card.tsx`: `PageSection` "Preferências de Relatórios" com lista de todas as preferências da escola (nome, nome da entidade, criado por, atualizado por/em), ações Usar/Editar/Excluir condicionadas às permissões recebidas, exclusão via `ConfirmDialog` destrutivo com nome, empty state orientando selecionar campos e salvar como preferência, estados de carregando/erro — depende de T003, T025.
- [X] T029 [US2] Integrar em `src/components/documentos/relatorios/relatorios-builder.tsx` os modos `novo`/`usar`/`editar`: carregar configuração como cópia de trabalho em Usar/Editar, exibir `preferencias-card` no topo com callbacks, abrir `salvar-preferencia-dialog` para "Salvar Preferência" (sempre criar nova, inclusive com preferência carregada) e "Atualizar preferência" em modo edição (renomear + atualizar config), validação de preferência com todos os filtros completos, reload da lista após salvar/atualizar e transição editar → usar após atualização — depende de T023, T026, T027, T028.
- [X] T030 [US2] Integrar em `src/components/documentos/relatorios/relatorios-tab.tsx` o carregamento paralelo de `getCatalogoRelatorios` (callbacks de lista de preferências via builder) e da lista de preferências, refresh após criar/atualizar/excluir, limpeza do builder quando a preferência carregada é excluída e, ao carregar preferência (Usar/Editar), revalidar opções dos filtros ativos — limpar valores inexistentes e exibir banner "Alguns filtros foram limpos porque as opções não estão mais disponíveis: …" — depende de T020, T028, T029.

**Checkpoint**: preferências da escola funcionam com visibilidade por escola, modos Usar/Editar, nome único e auditoria.

---

## Phase 6: User Story 6 - Respeitar permissões, escola e módulos sensíveis (Priority: P1)

**Goal**: Relatórios sempre escopados à escola e entidades sensíveis bloqueadas para perfis sem permissão do módulo, tanto na UI quanto no servidor.

**Independent Test**: Com perfil sem permissão financeira, confirmar que Mensalidades não aparece e que chamada direta é recusada; com perfil da escola A, confirmar que dados/preferências da escola B nunca são acessados; confirmar botões de preferência ocultos sem permissão granular.

### Implementation for User Story 6

- [X] T031 [US6] Implementar em `src/lib/actions/relatorios.ts`/`src/lib/relatorios/consulta-server.ts` a guarda de entidade por módulo (`recursosExigidos` OR de permissões de visualizar via `obterPermissoesAtor`, superadmin liberado) aplicada em `getCatalogoRelatorios` (catálogo público), `getOpcoesFiltroRelatorio`, `previsualizarRelatorio`, `getPaginaExportacaoRelatorio`, `salvarPreferenciaRelatorio` e `atualizarPreferenciaRelatorio`, lançando `Entidade de relatório indisponível.` quando negado — depende de T008, T010, T011, T020, T025.
- [X] T032 [US6] Revisar e reforçar em `src/lib/actions/relatorios.ts` o isolamento multi-tenant: `validarEscolaDaPessoa` em toda action, `eq('school_id', schoolId)` em todas as leituras de views/preferências, `match({ id, school_id })` em atualizar/excluir, recusa de `pessoaId` divergente da sessão e mensagens de erro de `contracts/relatorios-actions.md` §6; não retornar detalhes internos de SQL — depende de T011, T026, T031.
- [X] T033 [US6] Passar permissões granulares de `relatorios` de `src/app/(app)/documentos/page.tsx` (`usePermissoes().pode.criar/editar/excluir('relatorios')`; superadmin true) para `src/components/documentos/documentos-tabs.tsx` e `src/components/documentos/relatorios-tab.tsx`; no `preferencias-card`/builder, ocultar/desabilitar Salvar, Editar e Excluir quando sem permissão, mantendo o servidor autoritativo — depende de T028, T029.
- [X] T034 [US6] Garantir em `src/components/documentos/relatorios-tab.tsx` e `relatorios-builder.tsx` que: trocar a unidade escolar no superadmin recarrega catálogo e preferências e limpa o builder/preview/opções; ausência de unidade mantém o `EmptyState` "Selecione uma unidade escolar" já existente em `documentos-tabs.tsx`; superadmin recebe todas as entidades; usuário sem `relatorios` visualizar não vê a aba — depende de T018, T030.
- [X] T035 [US6] Conferir em `supabase-migrations/relatorios_customizados.sql` e `src/lib/relatorios/catalogo.ts` que: views e tabela não têm acesso `anon`/`authenticated`; nenhum campo de saúde ou pedagógico calculado está no catálogo; `getCatalogoRelatorios` não expõe nomes de view/coluna; registrar evidências de verificação em `specs/060-relatorios-customizados/quickstart.md` (seção L) — depende de T002, T006, T031.

**Checkpoint**: cenários de segurança/permissões de `quickstart.md` seção L executáveis e aprovados.

---

## Phase 7: User Story 4 - Selecionar, ordenar colunas, ordenar e agrupar linhas (Priority: P2)

**Goal**: Subcard Ordem das Colunas com reordenação manual, ordenação por coluna selecionada (asc/desc), agrupamento por coluna selecionada ou Nenhum, com blocos e contagens na preview e no PDF.

**Independent Test**: Marcar Nome do Aluno, Turma e Situação; reordenar; ordenar por Nome crescente; agrupar por Turma; conferir blocos e contagem na preview e no PDF; remover a coluna de agrupamento e ver o reset.

### Implementation for User Story 4

- [X] T036 [P] [US4] Estender `src/components/documentos/relatorios/colunas-card.tsx` com o subcard "Ordem das Colunas": lista apenas as colunas selecionadas na ordem de `config.colunas`, botões acessíveis "Mover para cima"/"Mover para baixo"/"Remover" (`aria-label`), sem alterar o conjunto marcado; estado vazio quando nenhuma coluna selecionada — depende de T013.
- [X] T037 [P] [US4] Criar `src/components/documentos/relatorios/ordenacao-card.tsx`: `PageSection` "Ordenação e Agrupamento" com Select "Ordenar por" (placeholder "Nenhuma" + apenas colunas selecionadas), escolha Crescente/Decrescente (default Crescente, acessível), Select "Agrupar por" ("Nenhum" + apenas colunas selecionadas), desabilitado sem colunas e textos de apoio — depende de T003.
- [X] T038 [US4] Estender `src/lib/relatorios/consulta-server.ts` e `previsualizarRelatorio` em `src/lib/actions/relatorios.ts`: ordenar por grupo (quando houver) + ordenação escolhida, com `nullsFirst: false`; calcular `contagensGrupo` sobre todo o recorte filtrado via projeção da coluna de grupo em blocos de 1.000 até 10.000 (`contagemParcial` quando exceder); validar `ordenacao`/`agrupamento` contra `config.colunas`; retornar `agrupamento` com campo/rótulo — depende de T010, T024.
- [X] T039 [US4] Estender `src/components/documentos/relatorios/preview-card.tsx` para renderizar blocos de grupo (cabeçalho com rótulo do grupo e quantidade, respeitando `contagensGrupo` e `contagemParcial`), manter colunas na ordem manual e exibir total/paginação corretos — depende de T014, T038.
- [X] T040 [US4] Integrar `ordenacao-card.tsx` em `src/components/documentos/relatorios/relatorios-builder.tsx`: manter `ordenacao`/`agrupamento` apenas sobre colunas selecionadas; ao remover coluna usada em ordenação/agrupamento, redefinir para `null`/`Nenhum` e atualizar preview; ao remover/alterar colunas, resetar página; tipar callbacks compartilhados com `colunas-card` — depende de T036, T037, T039.
- [X] T041 [US4] Estender `src/components/documentos/relatorios/relatorio-customizado-pdf.tsx` para renderizar agrupamento (cabeçalho de grupo com contagem antes de cada bloco, respeitando ordenação dentro do grupo), paisagem acima de 6 colunas, larguras/fonte/padding adaptativos acima de 8/12 colunas e aviso de densidade refletido no input; validar visualmente retrato/paisagem e múltiplas páginas — depende de T016, T038.

**Checkpoint**: colunas/ordem/ordenação/agrupamento coerentes entre preview e PDF, com resets automáticos.

---

## Phase 8: User Story 5 - Cancelar o relatório com clareza sobre o que é descartado (Priority: P2)

**Goal**: Modal Cancelar com Voltar/Cancelar e textos contextuais para relatório novo, preferência salva em uso e modo edição.

**Independent Test**: Montar relatório novo → Cancelar → Voltar mantém campos; Cancelar limpa. Usar preferência → Cancelar → confirmar que ela permanece no card e inalterada; em Editar → Cancelar descarta alterações não salvas.

### Implementation for User Story 5

- [X] T042 [P] [US5] Criar `src/components/documentos/relatorios/cancelar-relatorio-dialog.tsx` reaproveitando Dialog/ConfirmDialog oficial com botões "Voltar" e "Cancelar" e mensagens contextuais por modo: novo ("Os campos do relatório serão limpos e o relatório em construção será descartado."), usar ("Os campos do relatório serão limpos. A preferência salva **não** será excluída nem alterada e continuará disponível no card de preferências.") e editar ("As alterações não salvas serão descartadas. A preferência salva permanecerá como estava.") — depende de T003.
- [X] T043 [US5] Ligar o botão Cancelar do rodapé de `src/components/documentos/relatorios/relatorios-builder.tsx` ao `cancelar-relatorio-dialog.tsx`: Voltar fecha apenas o modal mantendo estado; Cancelar limpa `config` (entidade, filtros, colunas, ordenação, agrupamento), `filtrosIgnorados`, preview, opções e volta a `modo='novo'`; em preferência carregada mantém a preferência salva na lista sem chamar atualização/exclusão — depende de T042, T029.
- [X] T044 [US5] Garantir em `src/components/documentos/relatorios/relatorios-tab.tsx`/`relatorios-builder.tsx` que cancelar em modo `editar` não persiste alterações nem renomeia a preferência, que a lista recarrega sem mudanças e que após cancelar um relatório novo/em uso nenhum filtro ou coluna fantasma permanece na UI; adicionar feedback acessível/toast quando aplicável — depende de T030, T043.

**Checkpoint**: cancelamento nos três modos validado conforme `quickstart.md` seção K.

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: Responsividade, acessibilidade, smoke, build, QA manual e documentação.

- [X] T045 [P] Revisar e corrigir responsividade (360 px/1366 px), acessibilidade (foco, teclado, `aria-label`, modais, mensagens de erro) e dark mode/tokens em `src/components/documentos/relatorios/` e `src/components/documentos/relatorios-tab.tsx`: cards empilham em mobile, rodapé sticky utilizável (área de toque ≥ 40 px), tabela de preview com scroll horizontal interno e sem overflow da página, zero hex hardcoded — depende de T044.
- [X] T046 [P] Executar smoke dos helpers puros e regras de contrato em `src/lib/relatorios/validacao.ts`, `src/lib/relatorios/formato.ts` e `src/lib/relatorios/consulta-server.ts`: matriz operador×tipo, filtro incompleto ignorado, `entre` invertido, `contem` com caracteres especiais, formatação data/CPF/moeda/Sim-Não/enums, descrição de filtros para PDF, contagem por grupo, validação de nome de preferência; corrigir achados e registrar os resultados — depende de T024, T038.
- [X] T047 Executar verificação estática em `src/lib/relatorios/*`, `src/lib/actions/relatorios.ts`, `src/components/documentos/relatorios/*`, `src/components/documentos/relatorios-tab.tsx`, `src/components/documentos/documentos-tabs.tsx` e `src/app/(app)/documentos/page.tsx`: `npx tsc --noEmit`, `npx eslint` nos arquivos alterados/novos e `npx next build`; corrigir erros e regressões sem introduzir novos padrões — depende de T044, T045, T046.
- [ ] T048 Executar QA manual dos cenários A–M de `specs/060-relatorios-customizados/quickstart.md` (incluindo exportação em nova guia/pop-up/limite/corte, preferências, cancelamento, filtros dinâmicos, permissões/escola, auditoria, responsividade) e registrar passou/falhou/pendente de ambiente (migration em produção e perfis específicos) no relatório da feature — depende de T047.
- [X] T049 Atualizar `AGENTS.md` (seção de progresso do projeto) com o resumo da feature 060 (entidades, migration pendente de aplicação via SQL Editor, remoção dos relatórios fixos, 0 novas deps) e revisar em `src/` se restou algum arquivo/import dos relatórios fixos ou campo sensível no catálogo; ajustar `specs/060-relatorios-customizados/quickstart.md` com observações de ambiente — depende de T048.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sem dependências; pode começar pela migration (T001 → T002) e, em paralelo, tipos/formatação (T003, T004).
- **Foundational (Phase 2)**: depende de Setup e **bloqueia todas as histórias**; T005/T006 podem avançar em paralelo após T003; T007 depende de T003–T006; T008 depende de T006/T007; T009 depende de T008.
- **US1 (Phase 3)**: depende de Foundational; T010/T011 dependem de T007/T008; T012–T014/T016 em paralelo; T015 depende de T010/T012–T014; T017 depende de T015/T016; T018 depende de T008/T015; T019 depende de T018.
- **US3 (Phase 4)**: depende de Foundational e T015 (integrada em US1); T020 depende de T007/T008; T021 → T022 → T023; T024 depende de T007/T020.
- **US2 (Phase 5)**: depende de Foundational e T023 (filtros para revalidar preferências); T025 → T026; T027/T028 em paralelo; T029 depende de T023/T026/T027/T028; T030 depende de T020/T028/T029.
- **US6 (Phase 6)**: depende das actions de US1, US3 e US2 (T008, T010, T011, T020, T025); T031–T035 em sequência onde compartilham `relatorios.ts`/builder.
- **US4 (Phase 7)**: depende de US1 e US3 (T010, T013, T014, T016, T023, T024); T036/T037 em paralelo; T038 depois de T010/T024; T039 depois de T014/T038; T040 depois de T036/T037/T039; T041 depois de T016/T038.
- **US5 (Phase 8)**: depende de US2 (T029, T030) para os três modos; T042 em paralelo; T043 depende de T042/T029; T044 depende de T030/T043.
- **Polish (Phase 9)**: depende de todas as histórias; T045/T046 em paralelo; T047 depois de T044/T045/T046; T048 depois de T047; T049 depois de T048.

### User Story Dependencies

- **US1 (P1)**: primeira entrega — não depende de outras histórias além do Foundational. Base do builder usada pelas demais.
- **US3 (P1)**: depende do builder de US1 para hospedar o card de Filtros; testável independentemente pelos cenários de filtros.
- **US2 (P1)**: independente de US3 para salvar/listar, mas a revalidação de filtros ao carregar preferência usa `getOpcoesFiltroRelatorio` de US3.
- **US6 (P1)**: transversal; depende das actions existentes para aplicar/verificar as guardas de entidade, permissões e isolamento.
- **US4 (P2)**: estende `colunas-card`, `preview-card`, `consulta-server`, `relatorios-builder` e `relatorio-customizado-pdf` criados em US1/US3.
- **US5 (P2)**: depende dos modos de preferência de US2 para diferenciar os textos de cancelamento.

### Within Each User Story

- Fundação de dados/catálogo antes das actions.
- Actions antes de integrar UI quando a UI depende de contrato.
- Componentes independentes podem ser criados em paralelo (marcados `[P]`).
- Integração no `relatorios-builder.tsx`/`relatorios-tab.tsx` por último em cada história, quando houver mais de um arquivo compartilhado.
- Cada checkpoint deve ser validado antes de avançar para a próxima fase.

### Parallel Opportunities

- **Setup**: T003 e T004 em paralelo (após/na criação da migration).
- **Foundational**: T005 e T006 em paralelo; os demais são sequenciais por dependência de arquivo/contrato (T007 → T008 → T009).
- **US1**: T012, T013, T014 e T016 em paralelo; T010/T011 são sequenciais em `relatorios.ts`.
- **US3**: T021 em paralelo com T020; T022/T023 sequenciais.
- **US2**: T027 e T028 em paralelo após T026.
- **US4**: T036 e T037 em paralelo; T038 → T039 → T040 → T041 sequenciais pelos arquivos compartilhados.
- **US5**: T042 em paralelo com a finalização de US2; T043 → T044 sequenciais.
- **Polish**: T045 e T046 em paralelo.

---

## Parallel Example: User Story 1

```bash
# Após T010/T011 (actions de preview/exportação) e tipos T003:
Task: "Criar entidade-card.tsx (T012)"
Task: "Criar colunas-card.tsx base (T013)"
Task: "Criar preview-card.tsx base (T014)"
Task: "Criar relatorio-customizado-pdf.tsx (T016)"
```

## Parallel Example: User Story 2

```bash
# Após T025/T026 (actions de preferências):
Task: "Criar salvar-preferencia-dialog.tsx (T027)"
Task: "Criar preferencias-card.tsx (T028)"
```

## Parallel Example: User Story 4

```bash
# Após T038 (ordenação/contagem no servidor):
Task: "Estender colunas-card.tsx com Ordem das Colunas (T036)"
Task: "Criar ordenacao-card.tsx (T037)"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Completar Setup + Foundational (T001–T009).
2. Completar US1 (T010–T019): entidade → colunas básicas → preview → PDF em nova guia; remover relatórios fixos.
3. **PARAR e VALIDAR** o cenário A/B/E simplificado/F/G de `quickstart.md` com US1.
4. Migração aplicada no ambiente de teste antes de demonstrar.

### Incremental Delivery

1. Setup + Foundational → base pronta.
2. US1 → MVP demonstrável (gerar relatório customizado e exportar PDF).
3. US3 → filtros dinâmicos e operadores completos.
4. US2 → preferências da escola (salvar, usar, editar/renomear, excluir, auditoria).
5. US6 → permissões de módulo/escola e UI condicional validadas.
6. US4 → ordem manual, ordenação e agrupamento na preview e PDF.
7. US5 → cancelamento contextual nos três modos.
8. Polish → smoke, build, QA A–M e atualização do AGENTS.md.

### Parallel Team Strategy

1. Time conclui Setup + Foundational em conjunto.
2. Após Foundational:
   - Dev A: US1 (builder/PDF) — base;
   - Dev B: US3 (filtros/opções) em paralelo aos componentes de US1, integrando após T015;
   - Dev C: US2 (preferências/actions/UI) em paralelo, integrando após T023.
3. Depois de US1/US3/US2: US6 (segurança) e US4 (colunas/ordenação/agrupamento) podem avançar em paralelo com cuidado nos arquivos compartilhados (`relatorios.ts`, `consulta-server.ts`, `relatorios-builder.tsx`).
4. US5 e Polish ao final.

---

## Notes

- `[P]` indica arquivos diferentes e sem dependência de tarefa incompleta; tarefas que editam o mesmo arquivo (`relatorios.ts`, `relatorios-builder.tsx`, `relatorios-tab.tsx`, `consulta-server.ts`) são sequenciais.
- `[USx]` mapeia a tarefa à história de `spec.md` para rastreabilidade.
- Não há testes automatizados obrigatórios; a validação é por smoke dos helpers puros, `tsc`, `eslint`, `next build` e QA manual de `quickstart.md`.
- A migration deve ser aplicada via SQL Editor do Supabase antes do QA; registrar a pendência no relatório final se o ambiente de produção não estiver disponível.
- Evitar tarefas vagas: cada item referencia arquivo(s) e comportamento do contrato correspondente.
- Ao final de cada fase, validar o checkpoint antes de seguir para a próxima história.
