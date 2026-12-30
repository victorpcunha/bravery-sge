<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

<!-- BEGIN:project-summary -->
# Bravery SGE - Project Summary

## Goal
Sistema de Gestão Escolar completo: turmas, quadro de aulas, indicadores de avaliação, matrículas, perfis e permissões, funções profissionais.

## Progress
- **Turmas**: Migration, CRUD, listagem/cadastro page
- **Quadro de Aulas**: Migration, CRUD, grade editável dia×horário, validação conflitos
- **Indicadores de Avaliação**: Migration, CRUD hierárquico, import BNCC (Infantil só), Níveis de Desenvolvimento (método + personalizado), migração `indicadores_niveis`
- **Matrículas**: Migration (2 tabelas — dispensas removidas na spec 034), CRUD, Transporte, Movimentações (Transferir/Reclassificar/Remanejar/Desistir)
- **Perfis e Permissões**: Complete module — migrations (7), actions, components (PerfilFiltros, PerfilGrid, MatrizPermissoes, PerfilForm), list + detail pages, visual protection, server-side validation, audit logging
- **Funções Profissionais**: CRUD page
- **Login**: CPF ou Email; mensagem genérica "Usuário ou senha inválidos"
- **Auth**: `criarAuthUser` via `supabase.auth.admin.createUser()`, link via `user_schools`
- **Acesso ao sistema + múltiplos perfis**: `people_perfis` (N:N) é a fonte de verdade; `people.perfil_id` é espelho legado. Permissões = união (OR) dos perfis ativos; escopo de turma global se qualquer perfil for global. Edição reflete credencial existente, senha em branco mantém a atual, desmarcar bane o login, troca de e-mail sincroniza Auth e excluir pessoa remove credenciais (libera o e-mail). Ações: `getAcessoAuthPessoa`, `provisionarAcessoAcesso`, `alternarAcessoAcesso`, `atualizarEmailAcesso`, `salvarPerfisPessoa` em `people.ts`; `getPerfilIdsDaPessoa`/`pessoaUsaVinculoTurma` em `perfis.ts`. Login do sistema rejeita credencial apenas do portal (`portal_only` sem `system_access`); credencial compartilhada usa os dois flags. **Migrations a aplicar via SQL Editor**: `patch_people_perfis.sql` + `patch_fn_buscar_auth_users_pessoa.sql`
- **Sidebar**: Quadro de Aulas, Indicadores, Alunos Matriculados, Perfis e Permissões, Plano de Ensino, Painel do Aluno
- **Diário de Classe**: Frequência por Dia / por Aula (com validação de período ativo), Parecer Descritivo, Avaliação por Indicadores, Avaliações Numéricas (com recuperação)
- **Período Ativo do Aluno**: Coluna `data_saida` na `academico_matriculas`. Atualizada automaticamente ao criar movimentação. Células fora do período são desabilitadas com tooltip. Percentual de frequência calculado individualmente por aluno (presenças / dias válidos no período ativo).
- **Plano de Ensino (FASE 1–5)**:
  - Migration `plano_ensino.sql`: tables `planos_ensino`, `planos_ensino_disciplinas`, `planos_aula`
  - Migration `patch_planos_aula_periodos.sql`: `periodo` → `periodos INT[]`, `bncc_fields JSONB`
  - Server actions: CRUD planos/aula, `listarPeriodosPlanoEnsino`, `buscarBNCCBase`, `listarPlanoAulaPorMes`
  - Pages: list (`/plano-ensino`), create (`/plano-ensino/criar`), detail (`/plano-ensino/[id]`) with period tabs, multi-period checkboxes, BNCC fields per etapa (EI: campos experiência + objetivos; EF: unidades temáticas + objetos conhecimento + habilidades; EM: áreas conhecimento + competências + habilidades)
- **FASE 6 – Plano de Aula no Diário de Classe**: Nova aba "Plano de Aula" com:
  - Tabela `academico_diario_planos_aplicados` (link `plano_aula` → `data_aula`, sem duplicar dados)
  - Server actions em `diario-planos.ts`: `listarDiasComAula`, `listarPlanosAplicados`, `listarPlanosDisponiveis`, `aplicarPlanoAula`, `removerPlanoAulaAplicado`
  - Grade mensal restrita a dias com aula (filtra pelo Quadro de Horários)
  - Planos são criados **apenas** no Plano de Ensino; no diário o profissional seleciona qual aplicar ao dia
  - Remover aplicação não afeta o plano original (`planos_aula`)
  - Indicador visual BookOpen no Frequência por Aula preservado (removeu diálogo antigo)
  - Componente `plano-aula-diario.tsx`, ação `diario-planos.ts`
  - `criarPlanoAulaDoDiario` removido de `plano-ensino.ts` (dead code)
  - `disciplinaSelecionada` removido de `plano-aula-diario.tsx` (variável não usada)
- **Unidade Escolar — Acesso por perfil + atualização (spec 013)**:
  - Spec + plan + tasks em `specs/013-unidade-escolar-modernizacao/`
  - **Regras**: contrato = escola cadastrada (listagem do superadmin); a escola acessa a própria unidade pela mesma tela de edição e pode editar tudo; **Perfis e Permissões controla os ajustes** (recurso `escolas`); acesso à própria unidade é sempre garantido (visualização read-only)
  - **Server actions** (`schools.ts`): `getSchoolsEscopadas(ids|null)` substitui `getSchools` (escopo por usuário — corrige vazamento via URL); `getSchool(id, {pessoaId, escolaDoUsuario})` não exige permissão para a própria unidade; `createSchool`/`updateSchool`/`deleteSchool(pessoaId?)` com `validarPermissaoEstrita` ('criar'/'editar'/'excluir')
  - **Perfis**: nova `validarPermissaoEstrita` em `perfis.ts` (exige perfil com permissão — pessoa sem vínculo em `people_perfis` é NEGADA; `pessoaId` vazio/superadmin passa). Edição estrita (`!isSetup && pode.editar`) nas páginas
  - **Lista `/escolas`**: client component; filtros (busca nome/INEP + Selects situação/dependência/localização); cards ricos + `<Pagination>` 10/pág; "Nova Escola" condicional a `pode.criar`; empty states contextuais + estado "nenhuma escola vinculada"
  - **Tela `/escolas/[id]`**: escopo `foraDeEscopo` → ShieldAlert; banner warning "Visualização somente" + `EscolaForm readOnly` quando sem `podeEditar`; breadcrumbs só superadmin; Excluir via `ConfirmDialog` (só `podeExcluir`); loading spinner oficial
  - **Criação `/escolas/novo`**: guard `podeCriar` (nega setup) → ShieldAlert
  - **Sidebar**: link direto da escola renomeado "Escola" → **"Unidade Escolar"**
  - **Form (`escola-form.tsx`)**: prop `readOnly` via `<fieldset disabled className="contents">` (tabs continuam clicáveis para navegar); tabs modernizadas (padrão PessoaForm: `bg-card border shadow-xs`, ativa `bg-primary`); footer **sticky bottom** (h-11, "Voltar" em read-only)
  - **Notas**: 0 migrations; 0 novas deps npm; build verde
- **Painel do Aluno (Visão 360º)**:
  - **FASE 1 — Migrações**: `saude_estudantes.sql`, `ocorrencias.sql`, `historico_manual.sql`, `patch_add_permite_historico_manual.sql`, `patch_recurso_painel_aluno.sql`, `fn_buscar_pessoas_matriculadas.sql`
  - **FASE 2 — Server Actions**: `painel-pessoa.ts` (12 funções), `historico-manual.ts` (ações de histórico manual)
  - **FASE 3 — Página + Filtros**: `/gestao-usuarios/painel-aluno`, `filtro-pessoa.tsx` (busca assíncrona com debounce 300ms), `filtro-turma.tsx` (dropdown dinâmico)
  - **FASE 4 — Cards**: `card-identificacao.tsx`, `card-contato.tsx`, `card-saude.tsx` (aparecem ao selecionar aluno, independente de turma)
  - **FASE 5 — Cards dependentes de turma**: `card-desempenho.tsx` (gráfico Recharts + frequência), `card-quadro-aulas.tsx` (grade dia×horário), `card-historico.tsx` (tabela + modal manual condicional)
  - **FASE 6 — Card Ocorrências**: `card-ocorrencias.tsx` (badge colorido por tipo disciplinar/pedagógica)
  - **Modernização (spec 014)**: Spec + plan + tasks em `specs/014-painel-aluno-modernizacao/`
  - **Fundação**: removido `max-w-5xl` dos 2 `PageContainer`; `filtro-pessoa.tsx` reescrito (botão trigger estilo `SearchInput` h-9 pl-10, avatar de iniciais `bg-primary/10`, nome `text-[15px] font-semibold`, CPF formatado `000.000.000-00`, `EmptyState` oficial, mantidos Popover/Command/debounce 300ms)
  - **Identificação**: `card-identificacao.tsx` sem sub-card (content direto no `PageSection`), header com avatar de iniciais em gradiente, chips coloridos `bg-x/10 text-x`, CPF com `IdCard`, endereço com número + município via `getMunicipioByCodigo`, filiações, telefones via `whatsapp` + `telefone_secundario` (lucide `Phone`)
  - **Saúde**: `card-saude.tsx` sem sub-card; seções renomeadas p/ "Tipos de Deficiência" (destructive), "Tipos de Transtorno" (warning), "Recursos de Acessibilidade" (info); ícones Stethoscope/Brain/Activity/Pill/Heart com chips coloridos
  - **Quadro de Aulas**: `card-quadro-aulas.tsx` sem sub-card; tabela no `PageSection` com cabeçalhos `bg-muted` uppercase, badge de horário `font-mono` em `bg-muted`, pill de disciplina `bg-primary/5 text-primary`, zebra `bg-muted/20`, sticky primeira coluna
  - **Histórico**: `card-historico.tsx` sem sub-card; botão "Adicionar Histórico" movido p/ `actions` do `PageSection` (h-9); modal `ModalHistoricoManual` subiu p/ `page.tsx` com reload via prop `refreshKey`; prop `schoolId` removida do card
  - **Expansões**: `expansao-notas.tsx` com `Tooltip` na célula de período com recuperação (mostra nota original + recuperação); `expansao-indicadores.tsx` auto-seleciona a 1ª disciplina
  - **Bugs corrigidos**: `painel-tabs.tsx` e `modern-tabs.tsx` (removido `useEffect` de URL sync que revertia a aba); `getNotasDetalhadas` (faltas `F+FJ` contam como falta; critério `por_dia` usa total geral, sem granularidade por disciplina); `getIndicadoresAvaliados` (não pula indicadores sem `disciplina_id` — agrupa por `disciplina_id ?? campo_experiencia`; corrigido lookup de níveis que consultava `indicadores_niveis` por ID de indicador em vez de `nivel_id`); `PessoaForm.tsx` (removido `delete payload.telefone_secundario` que apagava o telefone secundário no save); **frequência no Painel** (`getHistoricoSistema` e `getFrequenciaGeral` sempre consultavam `academico_frequencias_dia`, ignorando `criterio_frequencia` da turma — turmas `por_aula` mostravam percentual errado; agora resolvem o critério via matriz→método com helper `resolverCriterioFrequencia` e escolhem a tabela correta; limpos 3 registros órfãos de `frequencias_dia` da turma "1° ANO - AB")
  - Cards de Identificação/Contato usam colunas da tabela `people` (`logradouro`, `bairro`, `numero`, `complemento`, `municipio_residencia`, `whatsapp`, `telefone_secundario`, `email`, `filiacao_declarada`, `filiacao_1`, `filiacao_2`)
  - Busca de alunos usa RPC `buscar_pessoas_matriculadas` (SQL) com fallback em duas queries
  - Recurso de permissão: `gestao-usuarios.painel-aluno`
  - Recharts instalado para gráfico de desempenho
- **Dashboard — Modernização visual (spec 006)**:
  - Spec + plan + tasks em `specs/006-dashboard-modernizacao/`
  - **FASE A — Fundação**: novo `<DashboardHero>` (gradiente, saudação, escola, 4 quick actions em 2×2 mobile); `--chart-4` `#8B5CF6` → `#1A6FC2` (deep blue); `PageContainer` `max-w-7xl` em `maxWidth="dashboard"`
  - **FASE B — StatCards**: prop `size="hero"`, `tabular-nums`; hero metric = Frequência Média; 4 secundárias (Alunos, Matrículas Ativas, Docentes, Turmas)
  - **FASE B+ — Hero card enriquecido**: novo `<FrequenciaHeroCard>` combinando % grande + top 5 turmas com mais faltas (cor semântica por %)
  - **FASE C — Gráficos modernos**: `chart-helpers.tsx` (paleta semantic, tooltip com `shadow-lg`/`bg-popover`); 8 charts com `CartesianGrid` + `<Legend>` + gradient primary; ocupação/frequência por turma com cor semântica (success/warning/destructive) e `SemanticLegend`
  - **FASE C+ — Polimento**: BarCharts `alunos-por-*` com cor única primary (alinha Legend); `useIsMobile()` para Y-axis `width` responsivo; `truncateLabel` para labels longos
  - **FASE D — Widgets**: `frequencia-media-card.tsx` (tipografia 36px, PieChart 160px), `ocupacao-card.tsx` (`<PageSection>` + cor semântica), `aniversariantes-list.tsx` (`<PageSection>` + `EmptyState`)
  - **FASE E — Tabs + deep-link**: novo `<DashboardTabs>` (shadcn Tabs + `useSearchParams` + `router.replace`); 4 abas (Visão Geral, Acadêmico, Frequência, Alertas) com URL `?tab=...`
  - **FASE E+ — Prominência visual das tabs**: `bg-card` + `border` + `shadow-xs` (não `bg-muted/50`); inativa `text-foreground/80 font-semibold`; hover `bg-accent/10`; ativa `bg-primary` + `text-primary-foreground`; redistribuição de conteúdo (Taxa Ocupação e Ocupação por turma → Visão Geral; Etapa e Tipo → Acadêmico; Frequência só com Frequência Média + Frequência por turma)
  - **FASE G — Acessibilidade**: `prefers-reduced-motion` global; `--muted-foreground` light `#64748B` → `#475569` (4.04:1 → 7.5:1, passa AA); `EmptyState` com `aria-live="polite"` + `role="status"`
  - **FASE H — Responsividade (PE-6xx)**: `RiscoEvasaoTable` → cards em `<md` + tabela em `≥md`; `TurmasSemProfessorList` → badges empilhados em mobile; áreas de toque ≥ 36px (hero 44, tabs 40, select default 40)
- **Usuários — Modernização visual (spec 007)**:
  - Spec + plan + tasks em `specs/007-usuarios-modernizacao/`
  - **Bug fix mobile menu**: `src/app/(app)/layout.tsx` ganhou header mobile-only com `<SidebarTrigger>` (sticky top-0, blur) — antes o menu era invisível no celular
  - **FASE A — Fundação da lista**: novo `<Pagination>` (`src/components/ui/pagination.tsx`) com 10/pág client-side, prev/next, contador "Mostrando X a Y de Z", `role="navigation"`; empty state contextual (sem cadastros vs filtro sem resultado); `text-xs` → `text-[13px]` na linha 255
  - **FASE B — Lista mobile (card-list)**: `<ul>` cards em `<md>` com nome + CPF/INEP + badges + status + 2 botões de ação (`min-h-[44px]`); tabela em `≥md`; paginação compartilhada
  - **FASE C — Dialog oficial**: `DialogContent` já era `p-0 gap-0 flex flex-col max-h-[90vh]`; ajustei `DialogHeader` com `shrink-0` + `border-b border-border` para não rolar com body; `PessoaForm` já tinha body `flex-1 overflow-y-auto` + footer `shrink-0 border-t`
  - **FASE D — PessoaForm tipografia**: eliminei todas as ~22 violações de `text-xs` (hints → `text-[13px]`, labels → `text-[14px]` via shadcn default, títulos de seção `text-sm font-semibold` → `text-[16px] font-semibold`); erro de CPF ganhou `role="alert"`
  - **FASE E — PessoaForm responsivo**: 25 ocorrências de `grid-cols-2` → `grid-cols-1 sm:grid-cols-2`; 2 ocorrências de `grid-cols-3` → `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3`; form rola naturalmente em mobile
  - **FASE F — Acessibilidade**: `aria-required="true"` em 7 inputs críticos (Nome, CPF condicional, Data Nascimento, Sexo, Cor/Raça, Nacionalidade, E-mail); `role="alert"` em erro de validação; botões do footer do Dialog `h-10` (PE-603)
  - **Ajustes pré-FASE G**: Tabs do PessoaForm modernizadas (mesmo padrão das tabs da Dashboard — `bg-card` + `border` + `shadow-xs` container, ativa `bg-primary`); campo "Perfis" renomeado para "Tipo de Pessoa" e checkboxes substituídos por **Pills clicáveis** (`<button type="button" aria-pressed>` com ícone `Check` no ativo)
  - **Pendência consciente**: ~25 outros campos com `*` no label não receberam `aria-required` (escopo reduzido para os 7 críticos que bloqueiam salvamento). Recomendação: spec futura com componente `<FormField required>` que auto-detecta `*`
- **Perfis e Permissões — Modernização visual (spec 008)**:
  - Spec + plan + tasks em `specs/008-perfis-modernizacao/`
  - **FASE A — Fundação da lista**: paginação 10/pág client-side reutilizando `<Pagination>` da spec 007; empty state contextual com `EmptyState` oficial (filtros sem resultado vs sem cadastros); loading com skeleton card; `text-sm` → `text-[14px] tabular-nums` no contador
  - **FASE B — Lista mobile (card-list)**: `<ul>` cards em `<md>` com nome + descrição (`line-clamp-2`) + badges (Tipo + Situação) + data cadastro + 2 botões de ação (`min-h-[44px]`); tabela em `≥md`; paginação compartilhada
  - **FASE C — Matriz de permissões mobile**: `<ul>` cards em `<md>` com grid 2x2 de checkboxes (Visualizar, Criar, Editar, Excluir); tabela em `≥md` (sticky left mantido); módulo label `text-sm font-semibold` → `text-[13px] font-semibold uppercase tracking-wider`; `EmptyState` oficial
  - **FASE D — Form de cadastro**: footer **sticky bottom-0** com `backdrop-blur` e `border-t`, botões `min-h-[40px] sm:min-h-[44px]`; `text-xs` → `text-[13px]` em 3 hints; `aria-required="true"` no Input "Nome do Perfil"; `id` + `htmlFor` ligando Labels aos Inputs; `role="alert"` no aviso de perfil inativo
  - **FASE E — Acessibilidade**: subsumida pela FASE D; tab cycle via Radix UI
  - **Notas**: reuso integral do `<Pagination>` da spec 007; matriz com 50+ recursos em mobile fica longa (virtualizar em spec futura)
  - **Notas**: 0 hex hardcoded; 0 novas deps npm; 11 builds verdes durante execução
- **Plano de Ensino — Modernização de Telas (spec 012)**:
  - Spec + plan + tasks em `specs/012-plano-ensino-modernizacao/`
  - **Lista**: card de filtros (`PageSection compact` + `FilterBar`): escola p/ superadmin ("Selecione uma escola", sem "Todas as Escolas"), ano letivo com **padrão ativo** (`status==='ativo'` calculado no cliente), turma, disciplina ("Selecione uma disciplina" default + "Todas"), período em **pills multi-select** (`ClickablePill`); mini-cards ricos (disciplina em destaque, turma, bimestre = união de períodos, professor via `turmas_profissionais`, aulas+horas do Quadro de Aulas, última atualização, "Ver Plano"); botão "Novo Plano de Ensino" no header da `PageSection`; superadmin cria via `?escola=` (query param da lista)
  - **Criação**: sem breadcrumbs; card Identificação 100% largura com Ano Letivo + Turma 50/50; disciplinas como **cards interativos** (border-primary + bg-primary/5 + Check no canto superior direito); toggle interdisciplinar mantido
  - **Plano de Aula (detalhe)**: sem breadcrumbs; form extraído p/ `src/components/plano-ensino/plano-aula-form.tsx` em **3 cards** (Identificação e Conteúdo, Estrutura da BNCC, Planejamento Pedagógico); períodos e BNCC N1/N2 em pills; Habilidades com **código em Badge**; **cômputo de aulas/horas do Quadro de Aulas** por disciplina (`calcularAulasDoQuadro`, debounce 500ms) no intervalo de datas; footer **sticky bottom** com Cancelar/Salvar `h-11`
  - **Server actions**: `listarPlanosEnsino(schoolId, pessoaId, opts)` com filtros `{anoLetivoId, turmaId, matrizDisciplinaId, periodos}` + enriquecimento em batch (disciplinas c/ matriz id, professores, periodos, aulas_quadro+horas_quadro, ultima_atualizacao); nova `calcularAulasDoQuadro`
  - **Notas**: 0 migrations; 0 novas deps npm; 1 build verde (`npx next build`)

- **Navegação por Abas Internas (spec 016)**:
  - Spec + plan + tasks em `specs/016-abas-internas/`
  - **Estrutura**: `(app)/layout` não renderiza mais `{children}` — monta `<TabProvider> <TabBar/> <TabWorkspace/>`; `src/components/tabs/{tab-provider,tab-bar,tab-workspace}.tsx` + `src/lib/{tab-routes,tab-params,tab-portal-context}.tsx`
  - **Regras**: 1 aba por menu/módulo (máx. 6); re-clique foca (sem duplicar); sub-telas (detalhe/cadastro) **empilham** dentro da aba do módulo (keep-alive — listagem preserva filtros/scroll/paginação ao voltar); abrir/fechar/focar sincroniza a URL (pathname+query); F5/reabrir inicia só com o Dashboard; fechar última aba reabre o Dashboard; limite 6 → toast "Feche uma aba para abrir outra" sem navegar
  - **Keep-alive**: panes `absolute inset-0` + entradas `overflow-y-auto` com `visibility:hidden` + `inert` quando inativas (estado e scroll preservados)
  - **Modais por aba**: wrappers shadcn (Dialog, AlertDialog, Popover, DropdownMenu, Select, Tooltip, HoverCard, Sheet) montam portais **dentro da entrada** via `useTabPortalContainer()` → ficam ocultos junto com a aba; fora de aba (Topbar/Agenda) seguem em `document.body`
  - **Params**: páginas dinâmicas (`escolas/[id]`, `diario-classe/[turmaId]`, `/fechamento`, `plano-ensino/[id]`, `perfis/[id]`) usam `useTabParams()`; `matriculas/cadastro` renderizado via `content.tsx` (client) + wrapper `useSearchParams`
  - **Notas**: 0 migrations; 0 novas deps npm; `npx next build` verde (41 rotas) + `tsc --noEmit` limpo; scroll de página → scroll de container de entrada; `children` do layout permanece não utilizado; fix de narrowing TS pré-existente em `agenda-drawer.tsx`
- **Auditoria (spec 017)**:
  - Spec + plan + data-model + quickstart em `specs/017-auditoria/`
  - **Captura automática**: toda criação/edição/exclusão é registrada em `auditoria`. Master-data → registro individual com diff campo a campo (`alteracoes`, valor anterior/novo); alto volume (Frequência, Notas, Parecer, Conselho, Fechamento) → 1 registro `resumo` por salvamento (`{turma, disciplina, periodo, quantidade}`)
  - **Migration** `auditoria.sql`: tabela + índices + trigram `registro_nome` (busca livre) + backfill de `perfis_auditoria` (registros antigos migrados; tabela preservada como arquivo)
  - **Framework** `src/lib/auditoria.ts`: `registrarAuditoria` (diff automático), `registrarAuditoriaAgregada`, `computarAlteracoes`, `nomearRegistro`; captura é **best-effort** (não bloqueia a operação)
  - **Ator**: `pessoaId` adicionado ao `useAuth()` (inclusive Superadmin — antes `null` em `usePermissoes`); mutações ganharam parâmetro `pessoaId?: string|null` e call-sites atualizados
  - **Conversões**: `calendarios.ts`, `matrizes.ts` e CRUD de **Disciplinas** migraram de client-Supabase para **server actions** com `getSupabaseAdmin()` + auditoria; utils puros de calendário em `src/lib/calendario-utils.ts`
  - **Tela `/auditoria`** (exclusiva Superadmin, guard server-side `validarSuperAdmin`): card de filtros (busca em destaque por nome/identificação do registro + conteúdo JSONB, Escola "Todas"/específica, Usuário por escola, Módulo/Tela, Tipo de Ação, Data inicial/final), tabela Data/Hora · Usuário · Escola · Módulo · Registro · Ação (badge), linha expansível com diffs/conteúdo/resumo, paginação server-side 10/pág
  - **Navegação**: item top-level "Auditoria" no sidebar (só Superadmin) + módulo de aba `auditoria` em `tab-routes.tsx`
  - **Cobertura**: ~20 módulos instrumentados (Usuários, Turmas, Escolas, Matrículas/Movimentações, Quadro de Aulas, Indicadores, Disciplinas, Métodos, Matrizes, Calendários/Etapas, Funções, Plano de Ensino, Perfis, Vínculos, Agenda, Histórico + agregadas do Diário/Conselho/Fechamento)
  - **Atenção**: `desfazerFechamento` lê o snapshot na tabela `auditoria` (não mais `perfis_auditoria`); `npx next build` verde (42 rotas) + `tsc --noEmit` limpo
- **Configurações de Documentos (spec 018)**:
  - Spec + plan + data-model + quickstart em `specs/018-config-documentos/`
  - Card "Configurações de Documentos" na aba **Identificação** do cadastro da Unidade Escolar (`/escolas/[id]`), usado pelo futuro módulo de Documentos (cabeçalho/rodapé/identidade visual)
  - **Fora do Censo**: dados em tabela nova `documentos_config` (1 por escola, `school_id UNIQUE`); `updateSchool` recebe só o payload do censo (grupo `documentos` é separado no submit) — nada é exportado no Registro 00/Situação Final
  - **Replicados** (cópias independentes, editáveis só no card): nome da escola, CNPJ, logradouro, número, bairro, município (código IBGE), CEP, telefone, e-mail — seed automático via `seedDocumentosFromSchool` (`src/lib/documentos-config.ts`)
  - **Adicionais**: logo (upload base64 TEXT ≤2 MB via `FileReader`), nome fantasia, site, mantenedora (texto livre), cabeçalho, rodapé, responsável pela assinatura + cargo
  - Server actions `src/lib/actions/documentos-config.ts` (`getConfigDocumentos`/`salvarConfigDocumentos` com `validarPermissaoEstrita('escolas','editar')` + auditoria omitindo o logo dos snapshots)
  - Form: schema zod com grupo `documentos` optional + helpers `TextareaField`/`LogoField`; card só na edição (`schoolId` presente); `readOnly` herdado do fieldset
  - Notas: 1 migration; 0 novas deps npm; tipo `School` estendido com endereço/contato; `tsc` + `next build` verdes
- **Módulo Documentos (spec 019)**:
  - Spec + plan + data-model + quickstart em `specs/019-documentos/`
  - **Fase 1 — Fundação + Declaração de Matrícula**: módulo `/documentos` com seções
    **Documentos | Relatórios** e sub-abas **Documentos Oficiais | Preenchimento Manual**
    (Relatórios e Preenchimento Manual são placeholders "Em breve")
  - **Permissões granulares**: migration `patch_recursos_documentos.sql` — recursos
    `documentos.oficiais`, `documentos.preencher`, `relatorios` (módulo `Documentos`); geração usa
    permissão `visualizar` do recurso; sidebar oculta "Documentos" se o usuário não visualizar nenhum
  - **Superadmin**: sem `schoolId` (contexto null por design) — página `/documentos` ganhou seletor
    "Unidade Escolar" (via `allSchools`) visível só para superadmin, com auto-seleção quando há 1 escola;
    mensagens de "Sem permissão" orientam a pedir o recurso ao gestor
  - **PDF**: `@react-pdf/renderer` (única nova deps npm) + `pdfjs-dist` (render do preview);
    `pdf(<Doc/>).toBlob()` no cliente; **preview como imagens** (canvas via `pdfjs-dist`, worker
    embutido via `new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url)`) — sem o visualizador
    de PDF do navegador/barra de ferramentas; fonte Helvetica embutida; logo base64 em `<Image>`
  - **Declaração de Matrícula** (`declaracao-matricula.tsx`): seleção **Ano Letivo** (`getAnosLetivos`)
    + **Aluno** (busca por nome/CPF filtrada por `school_id`+`ano_letivo_id`, debounce 300ms) +
    preview em PDF + botão "Baixar PDF"; identidade visual da escola via `documentos_config` com
    fallback para `schools`; `cabecalho`/`rodape` sanitizados (`sanitize-html`) para texto puro
  - **Papel timbrado**: cabeçalho/rodapé (`documentos_config`) renderizados como `<View fixed>` no
    react-pdf com `conteudo { flexGrow: 1 }` — topo repetido em todas as páginas e rodapé **pregado na
    base da folha**; sem conteúdo, a área não aparece
  - **Divisão cabeçalho/rodapé**: o **cabeçalho** contém apenas Logo + Nome Fantasia + texto de
    cabeçalho (alinhado à coluna do nome); **rodapé** contém endereço (logradouro, número, bairro,
    município, CEP), contato (telefone, e-mail, site) e o texto de rodapé configurado
  - **Nome da escola**: cabeçalho exibe apenas o **Nome Fantasia** em destaque (fallback p/ nome oficial);
    sem nome oficial/CNPJ no rodapé (escola insere isso no texto se quiser)
  - **Turno**: `turnos` da turma é JSONB de objetos `{turno,...}` — a action extrai `.turno` e retorna
    `string[]` (corrige "turno [object Object]")
  - **Title Case**: nomes de pessoas (aluno, filiação, assinatura) exibidos com `nomeTitulo`
    (partículas da/de/do/e... em minúsculas)
  - **Datas**: `parseDataLocal` constrói Date local a partir de `YYYY-MM-DD` (evita deslocamento de um
    dia do UTC — ex.: nascimento 02/08 exibia 01/08); tabela de dados da matrícula removida
  - **Assinatura editável por emissão**: campos "Nome do responsável"/"Cargo" na Pré-visualização,
    pré-preenchidos com o padrão das Configurações, editáveis antes de gerar o PDF
  - **Server actions** `src/lib/actions/documentos.ts`: `buscarAlunosPorAnoLetivo` (dedupe por aluno,
    prefere matrícula ativa), `getDadosDeclaracaoMatricula` (matrícula + turma + etapa + ano)
  - **Notas**: 1 migration (seed de recursos, sem tabelas novas); `tsc --noEmit` + `next build` verdes
    (43 rotas); migrations aplicadas manualmente no SQL Editor (sem CLI Supabase)
- **Ficha Individual do Aluno (spec 020)**:
  - Spec + plan + data-model + quickstart em `specs/020-ficha-individual/`
  - **Galeria de Documentos**: aba "Documentos Oficiais" virou **galeria de minicards** (ícone + nome +
    descrição + botão "Gerar Documento"); ao clicar, um card com o título do documento renderiza o fluxo
    de geração (Ano Letivo + Aluno + assinatura editável + pré-visualização + "Baixar PDF") com "Voltar"
  - **Gerador genérico**: `src/components/documentos/documento-gerador.tsx` encapsula seleção/busca
    (debounce 300ms), geração `pdf(...).toBlob()` (debounce 400ms), `rasterizarPdf`, download e
    assinatura; parametrizado por `DocumentoConfig` (`carregarPdf`, `buscarDados`, `nomeArquivo`) —
    escalável para novos documentos
  - **Ficha**: `src/components/documentos/ficha-individual-aluno.tsx` (react-pdf) com layout por seções
    (label/valor em grade compacta — vários campos por linha): 1. Identificação (nome, CPF, nascimento,
    sexo, cor/raça, nacionalidade, naturalidade, INEP); 2. Filiação; 3. Endereço (CEP formatado
    `00000-000`); 4. Condições de Saúde ("Possui Deficiência, TEA ou Altas Habilidades" e "Transtornos
    que impactam a aprendizagem" com Sim/Não + listas, "Recursos de Acessibilidade"; TEA/AH junto das
    deficiências; títulos em negrito; sem dados → "Não há informações de saúde cadastradas"); 5. Dados
    de Matrícula (ano, data, etapa, turma, turno); papel timbrado e assinatura idênticos à Declaração;
    rótulos via `VALOR_DESCRICOES` + `getMunicipioByCodigo`
  - **Server action**: `getDadosFichaIndividual` em `documentos.ts` (people cadastral + flags de saúde +
    join matrícula/turma/etapa/ano, ordenação `ativo desc`)
  - **Helpers**: `src/lib/documentos-pdf.ts` extrai `parseDataLocal`, `dataNascimentoExtenso`,
    `formatarCpf`, `nomeTitulo`, `enderecoCompleto` (refactor puro da Declaração) + novos `formatarCep`,
    `formatarData`
  - **Notas**: 0 migrations; 0 novas deps npm; `tsc --noEmit` + eslint + `next build` verdes (43 rotas)
  - **Bug fix**: coluna de transcrição é `auxilio_transcricao` (correta). A migration
    `patch_cleanup_duplicate_columns.sql` **removeu** o typo `auxiliary_transcricao` — a Ficha
    selecionava a coluna removida e o `people` SELECT falhava ("Aluno ou matrícula não encontrados").
    Corrigido em `documentos.ts`, `painel-pessoa.ts` (`getSaudeEstudante` — o card de Saúde do Painel
    falhava silenciosamente), `card-saude.tsx`, `ficha-individual-aluno.tsx` e `censo-regras.ts`;
    `getDadosFichaIndividual` agora propaga erros reais de query
- **Boletim Escolar (spec 021)**:
  - Spec + plan + data-model + quickstart em `specs/021-boletim-escolar/`
  - Novo documento oficial **numérico** na galeria de Documentos Oficiais (minicard com `GraduationCap`);
    turmas sem `tipos_avaliacao.numerico` são **bloqueadas** na emissão com mensagem explicativa
    ("Esta turma utiliza avaliação por [Conceito/Parecer Descritivo]; o Boletim Numérico não está
    disponível para este Método de Avaliação"); turma com vários métodos gera apenas a parte numérica
  - **Períodos** = Períodos Avaliativos do calendário (`academico_calendario_eventos`
    `tipo='periodo_avaliativo'`), ordenados por `data_inicio`; ordem 1-based = coluna `periodo` do
    motor; label = `descricao` + faixa de datas; filtro por `etapas` quando preenchido; fallback
    `quantidade_periodos_numerico` ("Período N", sem datas)
  - **Server actions** `src/lib/actions/boletim.ts`: `getPeriodosBoletim(alunoId, anoLetivoId,
    schoolId, pessoaId?)` → `{periodos, bloqueado, motivo}`; `getDadosBoletim(alunoId, anoLetivoId,
    schoolId, pessoaId?, periodo?)` — notas por disciplina via **`calcularDesempenhoAluno`** (mesmas
    regras do Diário/Fechamento); frequência do período filtrada pela faixa de datas do Período
    Avaliativo ∩ janela ativa da matrícula (`por_aula` agrupada por `disciplina_id`; `por_dia` geral);
    `FJ` = presença (%) + falta (total); Resultado Geral = Média do Período entre disciplinas (+
    Freq. geral e faltas em `por_dia`); **sem** veredito de aprovação/reprovação
  - **Gerador**: `documento-gerador.tsx` ganhou `buscarPeriodos?` opcional no `DocumentoConfig` +
    5º param `periodo` em `buscarDados` (retrocompatível); Select "Período de Avaliação" só quando
    aplicável; bloco de bloqueio via `EmptyState` `ShieldAlert`; grid `lg:grid-cols-3`
  - **PDF** `src/components/documentos/boletim-escolar.tsx`: papel timbrado (padrão Ficha), seções
    Identificação Acadêmica · Resultado por Disciplina (tabela condicional por_aula/por_dia com zebra)
    · Resultado Geral do Período · Data de Emissão (data de geração, local) + assinatura editável
  - **Reuso**: `validarPermissaoDocumentos`/`montarEscola`/`IdentidadeEscola` exportados de
    `documentos.ts`
  - **Notas**: 0 migrations; 0 novas deps npm; `tsc --noEmit` + eslint + `next build` verdes (43 rotas)
  - **Bug fix (frequência)**: turma `por_aula` com quadro editado gerava horários duplicados (antigos
    `ativo=false`) e os lançamentos antigos de frequência continuavam na tabela — o Boletim contava
    cada aula em dobro (ex.: 6 faltas em vez de 5 em Português). `calcularFrequenciaBoletim` agora
    conta apenas registros de `academico_frequencias_aula` cujo `horario_id` pertence aos horários
    **ativos** do quadro ativo (mesma regra visível no Diário); **56 registros órfãos** (referenciando
    horários inativos, todos com gêmeo ativo) foram removidos do banco — Diário/Painel/Fechamento
    ficam consistentes
- **Comunicados do Portal (spec 025)**:
  - Spec + plan + data-model + contracts + quickstart + tasks em `specs/025-comunicados-portal/`
  - **Gestão interna** (origem dos comunicados do Portal): listagem `/comunicados` (filtros Ano
    ativo + Data envio/final via Calendar `captionLayout="dropdown"` + Etapa/Turma, minicards com
    envio/fim, título, descrição 100 chars, estado Vigente/Agendado/Expirado, Editar/Excluir,
    paginação 10/pág) + criação `/comunicados/novo` (ano travado, etapas em pills, turmas
    dependentes pré-marcadas) + edição `/comunicados/[id]` (Voltar + Excluir com ConfirmDialog)
  - **Período de visualização**: Calendar `mode="range"` + 2 `Input type="time"` (sem time-picker
    dedicado no repo — padrão agenda/TurmaForm); janela `visivel_de/ate` filtra o Portal, fora dela
    some do Portal mas permanece na gestão
  - **Dados**: estende `comunicados` (spec 023) via `patch_comunicados_periodo_visibilidade.sql`
    (`ano_letivo_id`, `visivel_de/ate`, backfill `visivel_de=data_comunicado`, NULL = ilimitado p/
    legados);     `escopo` JSONB ganha `etapa_ids[]` (snapshot do cadastro; Portal decide por
    `turma_ids`); recurso `portal.comunicados` (módulo `Gestão Acadêmica`) via `patch_recursos_portal.sql`;
    item `Comunicados` no submenu Gestão Acadêmica do sidebar (rota `/comunicados`, sem colidir com
    `/portal/[slug]`); auditoria módulo `Portal — Comunicados`
  - Server actions `src/lib/actions/comunicados.ts` (CRUD + validação server-side + snapshot
    multietapa-aware); `portal.ts` filtra janela em `listarComunicadosPortal`/`marcarComunicadoLido`
  - Notas: 2 migrations (aplicar via SQL Editor); 0 novas deps npm; `tsc` + `next build` verdes (46 rotas)
- **Painel de Rendimento Escolar (spec 028)**:
  - Spec + plan + data-model + contracts + quickstart + tasks em `specs/028-painel-rendimento-escolar/`
  - Rota `/gestao-pedagogica/rendimento` (módulo Gestão Pedagógica); recurso `gestao-pedagogica.rendimento`
    (migration seed); item "Rendimento Escolar" no sidebar + módulo de aba `rendimento`
  - **Cálculo sem regra paralela**: `src/lib/actions/rendimento-calculo.ts` (módulo neutro sem
    `'use server'`) com `computarMediasPeriodo` (movido de `avaliacoes-numericas.ts` sem alterar a
    regra), `computarMediaAnual`, `classificarLinha`, `FAIXAS_RENDIMENTO`, `MARGEM_TENDENCIA=1,0`,
    `ROTULOS_MOTIVO`; frequência com semântica `calcularFrequenciaBoletim` (FJ, horários ativos,
    janela matrícula ∩ período); parâmetros do Método da turma (`media_minima`, `frecuencia_minima`)
  - **Carga progressiva**: `getPanoramaRendimento` (só agregados, bulk `turma_id IN` em chunks) →
    `getListaSituacao` (só Atenção/Risco) → drill-downs sob demanda (`getDetalheTurma`,
    `getDetalheAluno`, `getSituacaoFinal`, `getCruzamentoRendimento`); 7 actions em `rendimento.ts`
  - **UI** (`src/components/rendimento/`): Resumo fixo (Ano/Período/Escola p/ superadmin + 4 StatCards),
    Geral (Período c/ linha Recharts + distribuição, Etapas, Turmas c/ paginação 10/pág + Dialog
    drill-down), Situação (blocos + tabela + Sheet do aluno + tendência), Situação Final (blocos
    dinâmicos rotulados via `labelSituacaoMatricula`, tabela por turma, aviso de abertas, cruzamento)
  - **Faixa de Atenção**: coluna `faixa_atencao_pp DEFAULT 5` (`patch_metodo_faixa_atencao.sql`) + campo
    na tela de Métodos (0–50); banda média = pp/100×escala, banda frequência = pp somado
  - Só turmas com avaliação numérica entram (mistas contam só o numérico); "Avaliado" = ≥1 nota no recorte
  - Notas: 2 migrations (aplicar via SQL Editor); 0 novas deps npm; `tsc` + `next build` verdes
- **Turmas — Ajustes e Alinhamento Censo 2026 (spec 029)**:
  - Spec + plan + data-model + quickstart + tasks em `specs/029-turmas-ajustes-censo-2026/` (fontes: `Tabela de Etapas 2026.xlsx` + `Tabela de Tipo de Atividade Complementar 2026.xlsx` em `documentacao_interna/.../Tabelas Auxiliares/`)
  - **Catálogos**: `atividades-complementares.ts` (~150 itens, nomes vazios excluídos), `etapas-ensino.ts` corrigido (69=iniciais, 70=finais, 64→308, nomes oficiais; 30–34/"Escolarização" excluídos — só constam das colunas auxiliares), `tipo-turma-mediacao.ts` (+EAD/305, tipo 9 sem 56/305), novo `tipo-turma-codigos.ts` (mapa canônico rótulo→código, sem migração de dados)
  - **Modal Turma**: filtros "Tipo" rotulados; tabela full-width (`bg-muted text-foreground` no header); "Turma de:" + "Educação Especial"; Multietapa alinhada; Etapa Agregada nula/bloqueada fora de Curricular/9 + só agregadas das etapas ativas + matriz oficial Tipo×Etapa no save e nos selects (client + server); Formas/Disciplinas em 4 cols + "Selecionar Todas"; card condicional Atividades Complementares (select Área/Subárea só-nomes + Adicionar, 6, dedupe)
  - **Profissional**: Calendar padrão (início + término), swap Disciplinas→Atividades em turma complementar pura (`atividades_ids`), Inativar (`ativo=false`+`data_encerramento`, histórico preservado) + Reativar, lixeira via `ConfirmDialog` (zero `confirm()` nativo)
  - **Modalidade removida**: coluna da tabela, `turmas.ts`, gráfico `alunos-por-modalidade-chart.tsx` (delete) + `dashboard.ts` + `(auth)/page.tsx`; migration `patch_turmas_remove_modalidade.sql`
  - **Etapas**: 7 grupos oficiais em `TabEtapas.tsx` (novo tipo `tecnico` p/ 308 + labels no diário/comunicados)
  - **Motor Censo**: `buildRegistro20` emite códigos (tipo/mediação/forma via mapa) + `atividade_complementar_1..6` em ordem (nulos nos excedentes); validação usa matriz oficial + etapa nula p/ 4/5; corrigidos `turmaHasTipo` (morto com rótulos), selects com coluna inexistente `tipo_turma`, regras 50 de função×tipo
  - Notas: 3 migrations (**aplicar via SQL Editor**: M-01/M-02 obrigatórias antes de usar, M-03 após); 0 novas deps; `tsc` + `next build` verdes; lint só com achados pré-existentes
- **Paleta Atlas v3 (2026-09-15)**:
  - `globals.css` light migrado steel-blue → verde-bosque single-hue (`--primary #14532D` 9.11:1 AAA, `--secondary/--accent #2E7D4F`, `--ring` acompanha primary, sidebar `#13291D`, sombras retintadas); `.dark` preservado intacto
  - `DESIGN.md` reescrito do zero como fonte canônica única (cores com contrastes medidos, tipografia 9 níveis, espaçamento 4pt + mínimo toque 44px, radius 6 níveis, regra minicard `<md`, changelog v3)
  - `AGENTS.md` (tabela Regra #1 + Regra #4) e `catalog.md` (tokens v3) atualizados
  - Correção incidental: `.badge-teal` usava texto `foreground` sobre fundo escuro → `primary-foreground`
  - Notas: 0 migrations; 0 novas deps npm; `tsc` + `next build` verdes
- **Atlas v4 — cores sistema todo + fontes (2026-09-15)**:
  - Auditoria: 0 hex hardcoded em `src` (só `globals.css`, `preview-atlas` e literals dos PDFs); `button.tsx` 100% em tokens
  - 6 PDFs oficiais alinhados aos literals Atlas (`#14532D`/`#4C6353`/`#13291D`)
  - Fontes definidas: Spectral 500/600/700 p/ títulos (`--font-display`, `font-heading` aponta p/ ela; PageHeader/PageSection + títulos de Dialog/Sheet + wordmark), Jakarta segue no operável, numerais sempre sans+`tabular-nums`, mono p/ códigos, Helvetica nos PDFs
  - `DESIGN.md` v4 + sidecar `.impeccable/design.json` regenerado; Regra #10 atualizada
  - Notas: 0 migrations; 1 nova fonte via `next/font` (0 deps npm); `tsc` + `next build` verdes
- **Atlas v5 — redefinição teal (2026-09-15)**:
  - Âncora `#3f9ea8` (material do usuário); rampa própria: `--primary #1b4d52` (9.42:1 AAA), `--secondary/--accent #2c747c` (5.39:1), âncora só p/ fills/gráficos (3.15:1, NUNCA texto), sidebar `#0a292c`, sombras retintadas
  - Skill `design-taste-frontend`: 1 acento travado, contraste de botão verificado, sem glow roxo, serifada já justificada (decisão do usuário)
  - Tokens + 6 PDFs + `DESIGN.md` v5 + sidecar + `AGENTS.md` + `catalog.md` migrados em um passe; `.dark` preservado
  - Notas: 0 migrations; 0 novas deps npm; `tsc` + `next build` verdes
- **Atlas v6 — paleta índigo do usuário (2026-09-15, só light)**:
  - Tokens exatos do material: primary `#4F46E5` (6.02:1), secondary/muted `#F1F2F9`, accent âmbar `#F59E0B`, semânticos c/ fills claros, sidebar `#1E1B4B` + pastilha `#4F46E5`, sombras índigo; `.dark` preservado
  - `DESIGN.md` v6 + sidecar + `AGENTS.md` + `catalog.md`; 6 PDFs nos literals novos
  - Limite honesto: success/info como texto pequeno ficam abaixo de AA — badges usam fills claros, nunca corpo
  - Notas: 0 migrations; 0 novas deps npm; `tsc` + `next build` verdes
- **Importação Inicial de Usuários (spec 039, implementada 2026-09-17)**:
  - Spec + plan + data-model + contracts + quickstart + tasks em `specs/039-importacao-inicial-usuarios/`
  - **Módulo "Importação e Exportação"** no sidebar (submenu: Censo Escolar — rota/recurso inalterados — + Importação Inicial); tab-routes com módulo próprio para `/importacao-inicial` (padrão 1 submenu = 1 aba, como Gestão de Usuários)
  - **Fluxo**: unidade (fixa p/ usuário comum, Select p/ superadmin) → tipo (cards Alunos/Profissionais) → download do modelo (Alunos CSV 7 cols; **Profissionais CSV 5 cols — só dados pessoais, sem vínculo**) → upload (`.csv`/`.xlsx`) → validar (preview) → confirmar (revalida + insere só válidas)
  - **Arquivos**: `src/lib/importacao-modelos.ts` (neutro: tipos, cabeçalhos, `validarCabecalho`, consts), `src/lib/importacao-validacao.ts` (neutro: normalizadores código↔rótulo, `validarLinhasAluno/Profissional`, `resolverFuncaoPorNome`, `exigirEscopoEscola`; reusa `cpfValido` do Censo), `src/lib/actions/importacao.ts` (só actions async: `validarLoteImportacao`/`confirmarLoteImportacao` com `validarPermissaoEstrita` + reuso de `createPerson`/`createVinculoProfissional` + auditoria agregada), `src/components/importacao/` (form, upload via `xlsx` dinâmico, resultado com paginação, download do modelo via Blob), `src/app/(app)/(auth)/importacao-inicial/page.tsx`
  - **Regras aplicadas**: só CSV (`;` c/ fallback `,`, UTF-8/BOM, `raw:false` p/ preservar zeros); cabeçalho exato com gate duplo cliente+servidor; aluno exige CPF **ou** certidão; filiação vazia → "Não declarado" (`filiacao_declarada 0/1`); profissional exige os 5 campos pessoais (vínculo completado na tela de Usuários); duplicado (arquivo + ativos da escola) = rejeitado; sem `criarAuthUser` em lote; lote efêmero (0 tabelas novas)
  - **Seed**: `supabase-migrations/patch_recursos_importacao.sql` (`importacao-exportacao.importacao-inicial` — **aplicar via SQL Editor**)
  - **Verificado**: `tsc` limpo + `next build` verde (54 rotas) + smoke executado (cabeçalhos + 25 asserts nos helpers puros, incl. `cpfValido` real); E2E do quickstart pendente de ambiente
  - Notas: 0 migrations de tabela; 0 novas deps npm (`xlsx` já instalado); `'use server'` exporta só async (helpers em módulos neutros — Turbopack exige)
- **Visibilidade do Portal por Escola (spec 040, implementada 2026-09-27)**:
  - Spec + plan + data-model + contracts + quickstart + tasks em `specs/040-configurar-visibilidade-portal/`
  - **Config por escola** (sem perfil de responsável): grupo "Módulos visíveis no portal" com 6 `ClickablePill` no card "Portal do Responsável" (`escola-form.tsx`, só com portal ativo, herda `readOnly`); valores `'1'`/`'0'` viajam no `censo` p/ `updateSchool` (permissão `escolas/editar` + auditoria automáticas)
  - **Persistência**: `supabase-migrations/patch_portal_modulos_visiveis.sql` (6 booleans `portal_vis_*` em `schools`, `DEFAULT TRUE` — **aplicar via SQL Editor**); Registro 00 ignora por construção (colunas explícitas)
  - **Enforcement**: `exigirModuloVisivel` (`portal-escola.ts`) após `validarVinculoPortal` nas 8 actions de módulo (`portal.ts`); erro `Módulo indisponível no portal desta escola` (distinto de `Acesso negado`); `getInicioPortal` pula consultas de módulos ocultos via `getModulosVisiveis`
  - **Portal**: `modulosVisiveis` em `getEscolaPortal` → `EscolaPortalCtx` → sidebar filtra `ITENS` (Início sempre), acesso rápido/KPIs/blocos do Início filtrados, páginas de módulo com `<ModuloBloqueado>` (`EmptyState` ShieldAlert + "Procure a secretaria"); mapa canônico em `src/lib/portal-modulos.ts` (neutro)
  - **Verificado**: `tsc` limpo + `next build` verde; eslint só com achados pré-existentes; migration + quickstart E2E pendentes de ambiente
- **Documentos no Portal do Responsável (spec 041, implementada 2026-09-27)**:
  - Spec + plan + research + data-model + contracts + quickstart + tasks em `specs/041-documentos-portal/`
  - **Config por escola**: seção "Documentos disponíveis no portal" no card "Portal do Responsável" (`escola-form.tsx`, `ClickablePill` por documento agrupado Oficial/Manual, herda `readOnly`); grupo `portal_documentos` (mapa id→boolean) salvo por action própria `salvarDocumentosPortal` após `updateSchool` (permissão `escolas/editar` + auditoria módulo `Portal — Documentos`)
  - **Persistência**: `supabase-migrations/patch_portal_documentos_escola.sql` (tabela `escola_portal_documentos` PK `(school_id, documento_id)`, **ausência = liberado/opt-out** — **aplicar via SQL Editor**); zero colunas novas em `schools`; Registro 00 ignora por construção (campos explícitos)
  - **Catálogo**: `src/lib/portal-documentos.ts` (neutro, espelha `portal-modulos.ts`): `DOCUMENTOS_PORTAL` (declaracao/ficha/boletim/historico) + `normalizarDocumentosLiberados`; futuros docs entram sozinhos (FR-009)
  - **Portal**: `listarDocumentosDisponiveisPortal` + 5 wrappers em `portal.ts` (vínculo → módulo → `exigirDocumentoLiberado` → motor com `pessoaId` undefined, ctx do `PortalCtx`); `DocumentoGerador` com props opcionais `alunoFixo`/`anoLetivoFixo` (ocultam selects/busca); galeria em `src/components/portal/documentos-portal.tsx` (remount por chave aluno+escola, `EmptyState` + "Procure a secretaria" quando vazio, motivo do Boletim adaptado); `anoLetivoId` em `AlunoVinculado`
  - **Verificado**: `tsc` limpo + `next build` verde; eslint zero novos achados (17=17 baseline); migration + quickstart E2E §1–§5 pendentes de ambiente
- **Feriados Nacionais Automáticos (spec 042, implementada 2026-09-27)**:
  - Spec + plan + research + data-model + contracts + quickstart + tasks em `specs/042-feriados-nacionais/`
  - **Automático sem botão**: `createCalendario` semeia o intervalo inteiro; `updateCalendario` semeia só faixas novas vs. `anterior` + retry integral quando zero eventos com o prefixo (exclusão manual nunca ressuscita sem ampliação)
  - **Fonte**: BrasilAPI `GET /api/feriados/v1/{ano}` (gratuita, sem chave) em `src/lib/feriados-api.ts` (neutro: `anosDoIntervalo`, `filtrarPorIntervalo`, `mapearParaEvento`, `buscarFeriadosNacionais` com `AbortSignal.timeout(8000)`); eventos `tipo='recesso'`, `descricao='Feriado Nacional – {nome}'`, dia único, `etapas=[]`; dedupe por sobreposição (`recesso`/`nao_letivo`/`dia_letivo` bloqueiam, `periodo_avaliativo` não)
  - **Falha best-effort**: retorno `{calendario, feriados:{inseridos, ignorados, erro?}}`, nunca lança pela fonte; leitura 100% banco local (zero chamadas em grid/KPIs/modal/Boletim/Rendimento); toasts de contagem + warning orientando novo save
  - **Backfill legados** (P2): `scripts/seed-feriados-existentes.mjs` (REST + service_role, `--dry-run`, idempotente, com auditoria)
  - **Verificado**: `tsc` limpo + `next build` verde; QA vivo do quickstart §1–§6 pendente de ambiente
  - Notas: 0 migrations; 0 novas deps npm
- **Gestão de Faturamento (spec 043, implementada 2026-09-30)**:
  - Spec + plan + research + data-model + contracts + quickstart + tasks em `specs/043-gestao-faturamento/`
  - **Módulo próprio top-level** `Faturamento` (Visão Geral `/faturamento`, Cobranças `/faturamento/cobrancas`, Configuração `/faturamento/configuracao`); sidebar + 3 módulos de aba (`faturamento`, `faturamento-cobrancas`, `faturamento-configuracao` — 1 aba por tela, padrão dos demais módulos); recursos `faturamento.visao-geral/cobrancas/configuracao` com auto-grant de `gestao-academica.matriculas`
  - **Domínio**: Matrícula → Plano (`faturamento_planos`, UNIQUE `matricula_id`, `config_origem_id` NULL = exceção, responsável único via `responsavel_alunos`) → Mensalidades (`faturamento_mensalidades`, UNIQUE por competência, `pendente/pago/cancelado/isento`; "Vencida" derivada); config por escola/ano com `etapa_ids[]` (NULL = geral) + resolução mais-específica-vence
  - **Fluxo**: `simularGeracao` (só leitura) → wizard abrangência→revisão→confirmar → `gerarPlanosEmMassa` (preserva por padrão, `substituir` com confirmação dupla, inserts em lote, auditoria só agregada); baixa manual em lote + isenção/cancelamento com motivo; `tratarSaidaMatricula` via checkbox no diálogo de movimentações (cancela pendentes com vencimento > `data_saida`, preserva pagas, plano → `encerrado`); `PlanoDialog` acessível da listagem de matrículas (botão Financeiro/Wallet)
  - **Integração futura**: colunas `asaas_*` NULL e invisíveis (FR-024); sem provedor no MVP
  - **Verificado**: `tsc` limpo + `next build` verde (59 rotas); lint só com achados do padrão pré-existente (`any`, set-state-in-effect); migrations `faturamento.sql` + `patch_recursos_faturamento.sql` **pendentes de aplicação via SQL Editor** (T003); QA do quickstart §1–§7 pendente de ambiente
  - Notas: 2 migrations (a aplicar); 0 novas deps npm
- **Matrículas em AEE e Atividades Complementares (spec 044, implementada 2026-10-26)**:
  - Spec + plan + data-model + contracts + quickstart + tasks em `specs/044-matriculas-aee-complementares/`
  - **Domínio**: `etapa_ensino_id` passa a ser opcional na matrícula (AEE/complementar sem etapa); múltiplos vínculos ativos por aluno/ano permitidos, bloqueando apenas conflito de turno × dia (Integral conflita com qualquer turno) e impedindo matrícula curricular duplicada no mesmo ano; vínculo de referência por aluno/ano prioriza curricular, depois AEE/complementar, ativo e mais recente
  - **Plano por matrícula**: card `PlanoCobrancaCard` no cadastro da matrícula (visível para turmas AEE/complementar/curricular com permissão de Faturamento) cria/edita plano individual; `salvarMatriculaComPlano` grava matrícula + plano de forma coordenada (rollback do vínculo novo se o plano falhar); `atualizarPlano` preserva mensalidades pagas/isentas/canceladas e sincroniza apenas pendentes no intervalo; exclusão de vínculo/plano bloqueada com mensalidades pagas
  - **Referência única**: `src/lib/actions/matricula-referencia.ts` (`buscarMatriculaReferencia`/`buscarMatriculasReferencia`) usado por Declaração, Ficha, Boletim, Histórico Escolar, Portal e listagens, evitando que um vínculo AEE novo esconda o curricular; etapa nula renderizada como "Não Aplicável" nos PDFs e telas
  - **Censo**: `validarVinculosAluno` classifica escolarização por código de tipo (exclui 4/5) em vez de exigir etapa preenchida, mantendo limites 4/2/4
  - **Verificado**: `npx tsc --noEmit` limpo + `npx next build` verde (56 rotas); migration `supabase-migrations/patch_matriculas_aee_complementares.sql` **pendente de aplicação via SQL Editor** e QA do quickstart §1–§6 pendente de ambiente
  - Notas: 1 migration (a aplicar); 0 novas deps npm

- **Campos de Experiência em Matrizes de Educação Infantil (spec 045, implementada 2026-10-26)**:
  - Spec + plan + data-model + contracts + quickstart + tasks em `specs/045-matriz-campos-experiencia/`
  - **Catálogo por escola/ano**: tabela `academico_campos_experiencia_catalogo` (FK escola, ano letivo e campo oficial da BNCC; unique triplo; `ativo`); dialog `catalogo-campos-experiencia-dialog.tsx` (adicionar individual/todos, ativar/inativar, excluir; exclusão bloqueada em uso); acesso pela listagem de Matrizes e pelo modal do item. Campos ativos são os únicos oferecidos para novos itens; campo inativo legado permanece editável.
  - **Matriz polimórfica**: `academico_matriz_disciplinas.disciplina_id` nullable + `campo_experiencia_catalogo_id`; check XOR e unique parcial por período. Matrizes Infantis exibem “Campo de Experiência” (nome/sigla/cargas/objetivos); etapas não Infantis mantêm “Disciplina”, bloco Tipo/reprovação e BNCC por disciplina.
  - **Objetivos**: `getObjetivosAprendizagemInfantil` filtra `bncc_objetivos` por etapa (`creche`/`pre-escola`/Infantil unificada) e campo normalizado; objetivos validados ao salvar; manuais preservados.
  - **Validações**: `create/update/deleteDisciplinaMatriz`, `substituirHabilidades` e `replicarDisciplinas` com `validarPermissaoEstrita`, escopo de escola e período, carga por turno configurado (campo exige ≥1), duplicidade por item/período e bloqueio de troca disciplina↔campo; auditoria com `tipo_item`, nome e diff. `pessoaId` propagado em `getMatrizes/getMatriz/getPeriodos/getResumoMatrizes/getDisciplinasPorPeriodo`.
  - **Notas**: 1 migration `supabase-migrations/patch_matriz_campos_experiencia.sql` (**aplicar via SQL Editor**); 0 novas deps npm; `tsc` + `next build` verdes (56 rotas); QA manual do quickstart pendente de ambiente.

- **Quadro de Aulas — Refinamento (spec 046, implementada 2026-12-06)**:
  - Spec + plan + data-model + contracts + quickstart + tasks em `specs/046-quadro-aulas-refinamento/`
  - **UI**: formulário de criação inicia limpo (reset por aba/rota), popover compacto de célula (disciplina + professor automático quando único, lixeira), grade sem rolagem em 1366×768 com truncamento/tooltip, `TimePicker` digitável e datas limitadas ao calendário da etapa
  - **Atividades complementares**: turmas puramente complementares usam `atividade_complementar_1..6` + catálogo INEP; `atividade_complementar_codigo` persiste em grade/extras (migration `patch_quadro_aulas_atividades_complementares.sql` **pendente de aplicação**)
  - **Sábado fixo**: coluna de sábado vale apenas para sábados `dia_letivo` da etapa dentro da vigência; aviso no card da grade + tooltip no cabeçalho; quando a turma tem sábado mas a grade salva não tem a coluna, um aviso explica como regenerar ou usar extras
  - **Aulas Extras como exceção**: data com ao menos uma aula extra ativa substitui a grade daquele sábado; data extra vazia segue a grade; card mostra badges “Substitui a grade”/“Segue a grade” (sem `ConfirmDialog` de duplicidade)
  - **Frequência**: `quadro-aulas-consulta.ts` resolve disciplina grade/extra, valida a turma e fornece horários ativos (grade + extras) para Boletim/Rendimento; `getEstatisticasFrequencia` inclui extras e sábados letivos; `saveExtrasDoQuadro` preserva IDs e bloqueia alteração/remoção com frequência; badge “Extra” na Frequência por Aula
  - **Verificado**: `npx tsc --noEmit` limpo + `npx next build` verde (56 rotas); auditoria de dados: 0 frequências órfãs e 0 datas com grade+extra; 0 migrations nesta correção
- **Diário de Classe — Dias Letivos do Calendário da Etapa e KPIs (spec 047, implementada 2026-12-06)**:
  - Spec/plan/research/data-model/contracts/quickstart/tasks em `specs/047-diario-frequencia-calendario/`
  - **Cálculo único**: `src/lib/calendario-utils.ts` reescrito como fonte canônica (`classificarDia`, `listarDiasLetivos`, `contarDiasLetivosNoIntervalo`, `getDiasLetivosPorMes`, `getTotaisPeriodos`), usado por Calendários e Diário; precedência `recesso/nao_letivo > dia_letivo > padrão` e datas como strings `YYYY-MM-DD`
  - **Contexto server-side**: `src/lib/calendario-turma.ts` (`carregarContextoCalendarioTurma`) resolve etapas/multietapa, calendários aplicáveis, eventos, períodos, faixa, dias de funcionamento e sábados letivos; `getContextoCalendarioTurma` delega a ele
  - **Frequência por Dia**: lista exatamente os dias letivos do mês aplicáveis à turma (calendário ∩ dias de funcionamento), sem corte; KPIs “Dias letivos no mês” (= lista) e “Total do período” (soma dos períodos avaliativos) usam a mesma regra de Calendários; “Dias c/ Registro”/“Pendentes” derivados dos registros do mês; nota explica diferença de sábado não configurado
  - **Estados vazios**: `sem_calendario`, `sem_dias_no_calendario`, `sem_dias_aplicaveis` e `sem_funcionamento`, com atalhos para Calendários/Turmas; mensagem literal “Nenhum dia letivo encontrado para este mês” só no caso real
  - **Registros órfãos**: dias com frequência fora do calendário atual são preservados e sinalizados em banner, sem entrar na lista/KPIs
  - **Quadro de Aulas**: `mensagemFaixaPermitida` centralizada, bloqueio de `minDate`/`maxDate` no input digitado, mensagens por campo, banner de edição para quadro legado fora da faixa e tooltip da listagem com o intervalo; servidor continua recusando datas inválidas
  - **Ajuste pós-QA (aba Alunos)**: tooltip da coluna “Frequência” condicionado ao critério (`por_aula` mantém o texto de disciplinas; `por_dia` descreve os lançamentos por dia letivo); a coluna passa a atualizar após lançamentos em Frequência por Dia/Aula via callback debounced (250 ms, single-flight) que mescla apenas `frequencia` no estado de alunos
  - Notas: 0 migrations; 0 novas deps npm; `npx tsc --noEmit` + `npx next build` verdes (56 rotas); QA manual do quickstart pendente de ambiente
- **Plano de Ensino — Fluxo de Acesso e Organização das Telas (spec 048, implementada 2026-12-07)**:
  - Spec/plan/research/data-model/contracts/quickstart/tasks em `specs/048-plano-ensino-fluxo-telas/`
  - **Listagem** (`plano-ensino/page.tsx`): removido o botão "Novo Plano de Ensino" do card Turmas; a única ação por turma é "Acessar Plano de Ensino" (preserva `escola` p/ superadmin e `ano`)
  - **Tela da turma** (`turma/[turmaId]/page.tsx`): um único `PageSection variant="flush"` "Plano de Ensino" com o botão "Novo plano de ensino" no topo direito em todos os estados (loading, vazio, filtro sem resultado, grade); estado vazio não duplica a ação
  - **Cadastro** (`criar/page.tsx`): lê `turma`/`ano`/`escola` via `useTabSearchParams`; Ano Letivo e Turma são `Input disabled` (`aria-label "... (fixo)"`) com texto de apoio; sem contexto → `EmptyState` "Selecione uma turma"; checkbox/subcards substituídos por `ClickablePill` ("Plano interdisciplinar" + disciplinas só com nome); ação "Criar Plano" redireciona ao plano criado
  - **Tela do plano** (`[id]/page.tsx`): cada período é um `PageSection` card com título "Plano de Aula - Nº Período" e "Novo Plano de Aula" no topo direito; estado vazio via `EmptyState` sem ação; `voltarHref` inclui `escola` só p/ superadmin, preservando a entrada da turma (filtros)
  - **Action**: `getTurmaEtapaEnsino` agora retorna `{ etapa_id, nome }` (mesma consulta); cadastro deixa de chamar `listarTurmasDiario`
  - **Ajuste pós-QA (Plano de Aula)**: Data Inicial/Final usam o `DatePicker` oficial (popover por mês, abre no campo ou no ícone); `DatePicker` ganhou `allowedDates` (dias permitidos) e navegação limitada ao intervalo; nova action `getContextoDatasPlanoAula` resolve dias letivos do calendário da etapa ∩ funcionamento, períodos avaliativos ordenados (regra do Boletim) e a faixa do ano letivo; selecionar apenas 1 período limita as datas àquele período e trocar períodos limpa datas fora da nova janela; bloco "Aulas no Período" destaca total de aulas e carga horária; pills da BNCC em grade 4/3/2/1 colunas (xl/lg/sm/base) com rótulos longos sem corte
  - 0 migrations; 0 novas deps; `tsc` + `next build` verdes (56 rotas); eslint sem novos achados (form e action mantêm 23+17 achados pré-existentes); QA manual do quickstart pendente de ambiente

- **Dashboard — Aba Fixa, Cabeçalho e Personalização (spec 049, implementada 2026-12-10)**:
  - Spec/plan/research/data-model/contracts/quickstart/tasks em `specs/049-dashboard-personalizacao/`
  - **Abas**: Dashboard fixo (não fecha, fora do limite); 6 abas de trabalho + Dashboard = 7; `MAX_WORK_TABS` substitui `MAX_TABS`; X removido no Dashboard e `closeTab(HOME_MODULE)` no-op
  - **Cabeçalho**: `dashboard-hero.tsx` plano (sem card lilás/sombra/subcards/atalhos), linha divisória inferior, nome do profissional via `useAuth().nomeCompleto`, escola em destaque, ano letivo e botão "Configuração do Dashboard"; superadmin mantém select de escola
  - **Configuração individual**: registry único `src/lib/dashboard-config.ts` (3 abas, 14 visualizações, permissões e tooltips); modal `dashboard-config-dialog.tsx` com pills Ativo/Inativo, pendências preservadas, Salvar/Cancelar e item bloqueado com `Tooltip`
  - **Persistência**: tabela `dashboard_preferencias` + RPCs `dashboard_kpis`, `dashboard_alunos_por_etapa`, `dashboard_aniversariantes`, `dashboard_ocupacao_por_turma` em `supabase-migrations/dashboard_personalizacao.sql` (**aplicar via SQL Editor**); ausência de linha = padrão ativo
  - **Visão Geral**: cards de frequência removidos; KPIs em faixa única (`dashboard-kpi-strip.tsx`) com tooltips; aniversariantes top 5 + modal com busca/ordenação; Ocupação por Turma sem legenda "taxa", com espaçamento e tooltip
  - **Acadêmico**: barras em `var(--primary)` sem degradê; `ChartInfoTooltip` em todos os gráficos; Alunos por Etapa via RPC (corrige o caso 1º/3º ano) e tooltip explicando AEE/complementares
  - **Frequência**: aba e componentes removidos; **Risco de Evasão** agora considera `por_aula` com acumulador compartilhado (`src/lib/frequencia-calculo.ts`) e consultas em lote (grade + extras, janela da matrícula)
  - **Verificado**: `npx tsc --noEmit` limpo + `npx next build` verde (56 rotas) + eslint sem novos achados nos arquivos alterados; migration e QA do quickstart §3–§11 pendentes de ambiente
  - 1 migration (a aplicar); 0 novas deps npm; 0 novos recursos de permissão

- **Correções de Comportamento — Lançamentos, Sessão e Listagens (spec 050, implementada 2026-12-10)**:
  - Spec/plan/research/data-model/contracts/quickstart/tasks/relatorio em `specs/050-correcoes-comportamento/`
  - **Lançamentos**: `src/lib/salvamento-fila.ts` (1 escrita em voo por chave, coalescência, geração) + `src/hooks/use-campo-persistido.ts` (rascunho local, flush em blur/Enter, retry) + `campo-persistido.tsx`; aplicado em nota/recuperações, indicadores (nível + observação), frequência por dia/aula e conselho de classe; `salvarDataAvaliacao` evita regravar o valor ao mudar a data; `salvarAvaliacaoIndicador` aceita atualização parcial
  - **Sessão e acesso**: `app-auth-gate.tsx` no layout interno (sem sessão → login sem shell; verificando → tela neutra); `schoolResolved` no AuthProvider; `resolved` em `use-permissoes`; `navegacao.tsx` (manifesto único) + `route-access.ts` (`MODULE_ACCESS` derivado, rota sem regra = negada); `sidebar-skeleton.tsx`; `tab-access-guard.tsx` no `EntryPane`; `/docentes` como rota oculta e negada
  - **Listagens**: `use-listagem.ts` (`hasLoadedOnce`, `refreshing`, `requestSeq`, revalidação na aba); `SearchInput` com debounce cancelável + `FilterBar.searchDebounceMs`; correção de carga dupla/skeleton em Turmas, Alunos Matriculados, Quadro de Aulas, Usuários, Faturamento (3 telas), Comunicados, Plano de Ensino, Matrizes, Métodos, Perfis, Escolas e Ocorrências; BNCC fica para segunda etapa (debounce + `requestSeq`)
  - **Verificado**: `npx tsc --noEmit` limpo + `npx next build` verde (mesmas rotas) + smoke HTTP 200 em `/` e `/login`; eslint apenas com achados pré-existentes (`any`, `set-state-in-effect`, `exhaustive-deps`)
  - **Pendências**: QA ao vivo do throttle, matriz rota × perfil e L1–L10 das listagens; dívida P1 registrada no relatório (isSetup + identidade no servidor)
  - Notas: 0 migrations; 0 novas deps npm; 0 novos recursos de permissão

- **Faltas Justificadas (spec 051, implementada 2026-12-10)**:
  - Spec/plan/research/data-model/contracts/quickstart/tasks em `specs/051-faltas-justificadas/`
  - **Catálogo** em Configurações > Justificativas de Falta (recurso `configuracoes.justificativas-falta`): filtros por tipo/situação, "Salvar e continuar", inativação sem exclusão (rótulo "(inativa)" nos registros) e confirmação ao alterar o abono
  - **Diário**: `FJ` pode ser salva pendente (conta como falta) e justificada depois; modal com justificativa/observação e prévia do tratamento; excluir restaura o tipo anterior; justificativa da coordenação/secretaria é somente leitura e bloqueia o professor, com alerta listando aulas/dias não alterados
  - **Lançamento em lote** em Gestão Acadêmica > Faltas Justificadas (recurso `gestao-academica.faltas-justificadas`): período por aluno com elegibilidade calendário∩quadro∩matrícula, sábados letivos e aulas extras, datas futuras, bloqueio de sobreposição, confirmação com listas completas e restauração na edição/exclusão
  - **Regra única de cálculo** `src/lib/frequencia-regras.ts`: `FJ` abonada = presença; `FJ` não abonada, pendente ou legada = falta justificada; aplicada em Diário, Boletim, Rendimento, Painel do Aluno, Dashboard, Fechamento, Conselho e Portal
  - **Dados**: `justificativas_falta.sql` (catálogo + períodos + 6 colunas em cada tabela de frequência + RPCs `aplicar_justificativa_periodo`/`remover_justificativa_periodo`) e `patch_recursos_justificativas.sql` — **aplicar via SQL Editor**
  - **Verificado**: `npx tsc --noEmit` limpo + `npx next build` verde (58 rotas); eslint sem erros nos arquivos novos (1 warning de RHF); QA do quickstart e migrations pendentes de ambiente
  - Notas: 2 migrations (a aplicar); 0 novas deps npm

- **Acompanhamento de Frequências (spec 052, implementada 2026-12-10)**:
  - Spec/plan/research/data-model/contracts/quickstart/tasks em `specs/052-acompanhamento-frequencias/`
  - **Tela** `/gestao-academica/acompanhamento-frequencias` (recurso `gestao-academica.acompanhamento-frequencias`; submenu Gestão Acadêmica + aba própria): filtros Unidade (superadmin), Ano (ativo), Turma, Aluno; card Acompanhamento com Mês ("Ano inteiro"); visão individual (Resumo, Por disciplina em Aula Dada, Por mês) e visão da turma (tabela única, nome clicável, paginação 10/pág)
  - **Cálculo único**: `acumularRegistrosFrequencia` estendido com `faltasJustificadas` + janela de datas; `src/lib/acompanhamento-frequencia.ts` agrega por aluno/disciplina/mês; FJ abonada = presença; janela ano∩matrícula; horários ativos; leitura paginada em blocos de 1.000 (limite PostgREST)
  - **Paridade**: `getFrequenciasAlunosTurma` (Diário, aba Aluno) alinhado ao mesmo acumulador (janela + horários ativos); validado em runtime na turma `1° ANO - A` (7 alunos) — percentuais idênticos ao Acompanhamento; invariantes Resumo = total de disciplinas = soma dos meses (ex.: 43/30/13/6 = 70%)
  - **Dados**: `patch_recurso_acompanhamento_frequencias.sql` — **aplicar via SQL Editor**; nenhuma tabela nova
  - **Verificado**: `tsc` limpo, eslint sem novos achados, `next build` verde (59 rotas), smoke HTTP 200 na rota; QA visual/responsivo e cenários de aluno transferido/horário inativo pendentes de ambiente
  - **Ajustes pós-QA (2026-12-14)**: filtro Turma só com o nome; limpar Aluno (X) dentro do campo; botão Voltar e remoção dos badges na visão individual; filtro "Período" com título no cabeçalho da turma e no subcard Por disciplina (oculto em Dia Letivo individual); KPI e colunas de Faltas Justificadas removidos (FJ seguem somadas em presenças/faltas); loading nas tabelas ao trocar o período; ícone vermelho + faltas/% em vermelho para disciplina, mês e aluno abaixo da frequência mínima do método; linha de total em Por mês (soma dos lançamentos; % = presenças ÷ lançamentos, nunca média das %) e % do total em vermelho quando abaixo da mínima
  - Notas: 1 migration (a aplicar); 0 novas deps npm; 0 auditoria (somente leitura)

- **Gestão de Uniformes — Aba no Cadastro e Entrega de Uniformes (spec 053, implementada 2026-12-14)**:
  - Spec/plan/research/data-model/contracts/quickstart/tasks em `specs/053-gestao-uniformes/`
  - **Aba Uniformes** no `PessoaForm` (`src/components/usuarios/uniformes-aluno-fields.tsx`): visível só com tipo Aluno, após Endereço; pills únicas Camisa (14 opções) e Calça (16 opções), opcionais, desmarcáveis; `uniforme_camisa`/`uniforme_calca` em `people` (CHECK oficiais); persistência via `updatePerson` com auditoria por diff no módulo Usuários; campos fora do Censo
  - **Tela** `/gestao-academica/entrega-uniformes` (recurso `gestao-academica.entrega-uniformes`, módulo/aba própria, submenu Gestão Acadêmica): filtros Unidade (só superadmin), Ano (ativo padrão), Turma (obrigatória), Aluno (combobox opcional local); sanfona `Accordion single` com totais Camisa/Calça antes de expandir; formulário Tamanho+Quantidade; histórico expansível; edição em `Dialog`; exclusão com `ConfirmDialog`; ações condicionadas a `criar`/`editar`/`excluir`
  - **Dados**: `uniformes.sql` (colunas `people` + tabela `academico_uniformes_entregas` com checks/índices/trigger) e `patch_recursos_uniformes.sql` (seed do recurso, sem auto-grant) — **aplicar via SQL Editor**
  - **Regras**: `src/lib/uniformes.ts` centraliza listas/validação/normalização; `src/lib/actions/uniformes.ts` tem 8 actions com `validarPermissao*` + `validarEscolaDaPessoa` + `pessoaId`; alteração de tamanho na entrega atualiza automaticamente o padrão do aluno (fila `criarFilaSalvamento`, otimista + rollback); totais derivados por soma; registros isolados por ano letivo; auditoria em `Uniformes` para entregas/tamanho (criação/edição/exclusão com snapshots anterior/novo) e em `Usuários` para a aba
  - **Verificado**: `npx tsc --noEmit` limpo, `npx eslint` sem achados novos nos arquivos novos/alterados (PessoaForm/people mantêm baseline pré-existente), `npx next build` verde (60 rotas, rota nova presente); QA do quickstart e migrations pendentes de ambiente
  - Notas: 2 migrations (a aplicar); 0 novas deps npm; 0 alterações no Censo

- **Aba Financeiro do Dashboard (spec 054, implementada 2026-12-15)**:
  - Spec/plan/research/data-model/contracts/quickstart/tasks em `specs/054-dashboard-financeiro/`
  - **Aba e visualizações**: aba `Financeiro` (ordem 4) e 9 visualizações `financeiro.*` no registry `src/lib/dashboard-config.ts` — 5 KPIs (Previsto no mês, Recebido no mês, Em aberto, Vencido, Inadimplência), gráfico Previsto x Recebido por mês, card Visão global e por tipo, Vencidas em destaque e Próximos vencimentos; permissões `faturamento.visao-geral` (KPIs/gráfico/visão global) e `faturamento.cobrancas` (cards operacionais); aba/itens filtrados por permissão no Dashboard e no modal de Configuração; preferências em `dashboard_preferencias` (sem migration); `DashboardConfigDialog` oculta a aba Financeiro sem permissão; `DashboardKpiStrip` suporta 5 itens e valores formatados
  - **Cálculo e action**: `src/lib/actions/dashboard-financeiro.ts` (`getDashboardFinanceiro`: valida pessoa/permissão/escopo, leitura paginada/chunked, ano ativo padrão sem seleção fictícia, retorno apenas dos blocos permitidos); regras puras compartilhadas em `src/lib/faturamento-calculo.ts` (`classificarTipoCobranca` pela categoria da turma — AEE/Complementar vs Curricular, `calcularResumoFinanceiro`, `filtrarParcelasCobrancas`, helpers de data local); Inadimplência = vencido do mês de referência ÷ previsto do mês (0–100%, "—" sem previsto); Vencidas restrita ao mês de referência; Próximos vencimentos = hoje até hoje+6 dias; canceladas/isentas fora de todos os cálculos; moeda BRL
  - **Cobranças**: `listarCobrancas` ganhou filtro `tipo`, situação `a_vencer`, validação de permissão/escopo e classificação compartilhada; `cobrancas-client.tsx` ganhou Select Tipo de cobrança, opção "A vencer" e leitura de `situacao`/`tipo`/`ano`/`escola` via `useTabSearchParams`; botões "Ver todas" navegam para `/faturamento/cobrancas?...`
  - **UI**: componentes em `src/components/dashboard/financeiro/` (`financeiro-tab`, `financeiro-filtros`, `financeiro-kpis`, `financeiro-previsto-recebido-chart`, `financeiro-visao-global-card`, `financeiro-vencidas-card`, `financeiro-proximos-card`) com tokens oficiais, tooltips, legenda, estados vazios/erro/carregamento e layout responsivo 360–1920 px
  - **Verificado**: `npx tsc --noEmit` limpo, `npx eslint` sem achados novos nos arquivos novos/alterados (baseline pré-existente em `faturamento.ts`/`cobrancas-client.tsx`), `npx next build` verde (mesmas rotas), smoke das funções puras com asserts; QA visual/E2E do quickstart pendente de ambiente
  - Notas: 0 migrations; 0 novas deps npm; 0 novos recursos de permissão

- **Sessão Segura, Financeiro por Período e Expiração do Portal (spec 058, em implementação)**:
  - Spec/plan/research/data-model/contracts/quickstart/tasks em `specs/058-sessao-segura-financeiro-portal/`.
  - **Sessão interna**: cookie HttpOnly `sge_sid` + token de guia (`sessionStorage`/`x-sge-aba` via interceptor de fetch), tabelas `sessoes_internas` e `sessoes_internas_confirmacoes`, RPCs de criar/validar/contexto; login/confirmar/cancelar/sair/heartbeat em `src/lib/actions/sessao-interna.ts`; monitor com presença, revogação, BroadcastChannel e fechamento por `pagehide` (`/api/sessao/saida`); confirmação de substituição no login e bloqueio de guia duplicada; validadores de `perfis.ts` agora exigem sessão e falham fechados; AuthProvider/usePermissoes usam contexto único.
  - **Financeiro**: migration `dashboard_financeiro_periodo.sql` com índices, `classificar_tipo_cobranca` e RPC `dashboard_financeiro_agregado`; período `mês | ano` em `faturamento-periodo.ts`; KPIs, Visão global, Vencidas e gráfico ajustados; hook `use-financeiro-dashboard.ts` com grupos de skeleton e guarda de corrida; Dashboard carrega dados por aba ativa.
  - **Portal**: migration `sessao_portal_inatividade.sql`, sessão de portal no servidor (60 min, aviso aos 30 restantes), `portal-provider` sem Supabase Auth, timer/pop-up (`sessao-portal-timer.tsx`, `inatividade-portal-dialog.tsx`) e proteção via `exigirSessaoPortal` em `validarVinculoPortal`/`getSessaoPortal`.
  - **Pendências de ambiente**: aplicar as 3 migrations via SQL Editor; validar QA do quickstart; build local bloqueado por erro de download do `next/font/google` no ambiente (não relacionado ao código); tarefas de paridade/medição de performance e QA manual ainda abertas em `tasks.md`.

- **Cópia Automática de Etapas e Subetapas ao Criar Novo Ano Letivo (spec 067, implementada 2026-12-30)**:
  - Spec/plan/research/data-model/contracts/quickstart/tasks em `specs/067-copia-etapas-ano-letivo/`
  - **Regra**: ao criar um novo ano letivo (planejamento ou ativo), o sistema copia automaticamente para o novo ano todas as etapas de ensino e subetapas do ano letivo de referência da mesma escola (prioridade: ano `ativo` com etapas; depois o ano com etapas de `data_inicio` mais recente; sem origem → ano inicia vazio sem erro). Cópia preserva `etapa_codigo`, `etapa_nome`, `etapa_tipo`, `ativa` e todas as subetapas, com IDs novos e `ano_letivo_id` do novo ano; remoção/ajuste no novo ano é feita nas configurações de Etapas (desativar etapa, editar/excluir subetapa) sem afetar o ano de origem
  - **Migration (aplicar via SQL Editor)**: `supabase-migrations/patch_copia_etapas_ano_letivo.sql` estende `academico_ano_letivo_criar` (transação única + lock da spec 066) com a seleção da origem, cópia via `ON CONFLICT (school_id, ano_letivo_id, etapa_codigo) DO NOTHING` e retorno `copia_etapas`; falha reverte ano + etapas + subetapas (atomicidade); sem alteração de schema
  - **Arquivos**: `src/lib/etapas-copia.ts` (novo neutro: tipos, normalização do retorno, contagens, mensagens canônicas), `src/lib/actions/calendarios.ts` (`createAnoLetivo` retorna `{ ano, copiaEtapas }`, trata exceção da RPC com mensagem atômica, audita cópia consolidada em `Estrutura Acadêmica — Etapas`), `src/app/(app)/gestao-academica/estrutura-academica/TabCalendarios.tsx` (toast com quantidades copiadas)
  - **Verificado**: smoke Node dos helpers puros OK; `npx tsc --noEmit` limpo; `npx eslint` sem achados novos (apenas baseline pré-existente em `TabCalendarios.tsx`); `npx next build` verde (61 páginas, mesmas rotas)
  - **Pendências de ambiente**: aplicar a migration via SQL Editor e executar QA manual dos cenários 3.1–3.12 do `quickstart.md` (T004, T007–T009, T012–T014, T017)
  - Notas: 0 novas deps npm; 0 novas rotas/recursos de permissão; 0 alterações de schema no Censo; exclusão de ano com etapas copiadas segue a regra existente de dependências (sem alteração)

- **Turma Multietapa, Subetapas e Disciplinas por Etapa de Ensino (spec 068, implementada 2026-12-30)**:
  - Spec/plan/research/data-model/contracts/quickstart/tasks em `specs/068-turma-multietapa-subetapas/`
  - **Regras**: "Multietapa" é o primeiro controle de Configurações; "Organização Curricular da Turma" vem depois de Configurações; "Etapas de Ensino da Turma Multietapa" antecede "Formas de Organização da Turma" e "Disciplinas". Em etapa única, Etapa com Subetapas cadastradas exibe seleção múltipla de Subetapas em Configurações. Em multietapa, o card de composição seleciona Etapas de Ensino componentes elegíveis (mapa INEP: Infantil Unificada → Creche/Pré-escola; Fundamental – multi → 1º ao 9º Ano; EI+EF multietapa → etapas regulares de EI/EF; EJA Multietapas → 69/70) e, sob cada componente, suas Subetapas; o card Disciplinas é separado por Etapa componente, com seleção independente e obrigatória por Etapa quando aplicável. Validação pura compartilhada + validação autoritativa no servidor; 0 migrations (reutiliza `turmas_multietapa`, `multietapa_subetapas_ids` como lista única de Subetapas da turma, `turmas_disciplinas` e `etapas_ensino_ids`).
  - **Arquivos**: `src/lib/turma-composicao.ts` (novo neutro: mapa de componentes, validação pura, agrupamento/achatamento e mensagens), `src/lib/actions/turmas.ts` (`getEstruturaEtapasTurma` em lote, `getTurma` enriquecido com Subetapas/componentes/Etapa das disciplinas/fallback legado, validação/persistência em `createTurma`/`updateTurma`), `src/components/turmas/subetapas-etapa-selector.tsx` (novo), `src/components/turmas/composicao-etapas-card.tsx` (novo), `src/components/turmas/disciplinas-por-etapa-card.tsx` (novo), `src/app/(app)/gestao-turmas/turmas/TurmaForm.tsx` (ordem dos cards, estado normalizado, carga em lote, handlers, validação/payload, modal de profissional com Etapa em nomes homônimos)
  - **Verificado**: smoke Node de `src/lib/turma-composicao.ts` OK; `npx tsc --noEmit` limpo; `npx next build` verde (61 páginas, mesmas rotas); `npx eslint` sem achados novos nos arquivos novos/alterados (baseline pré-existente de `any`/`set-state-in-effect`/`exhaustive-deps` em `TurmaForm.tsx`/`turmas.ts`).
  - **Pendências de ambiente**: executar QA manual dos cenários 3.1–3.15 do `quickstart.md` (T012, T016, T020, T022–T026, T029) em escola com Etapas/Subetapas/Matrizes de teste; validar cópia de turmas, legado e Censo em ambiente real.
  - Notas: 0 migrations; 0 novas deps npm; 0 novas rotas/permissões; 0 alterações no Censo; `turmas-copia.ts` sem alteração estrutural (já copia composição/Subetapas/disciplinas por Etapa).

- **Relatórios Customizados — Ajustes de Campos, Colunas e Agrupamento (spec 069, implementada 2026-12-30)**:
  - Spec + plan + research + data-model + contracts + quickstart + tasks em `specs/069-relatorios-ajustes-campos/`.
  - **Campos**: Alunos Matriculados passa a usar WhatsApp + Telefone Secundário (`telefone_secundario`), sem Matrícula Ativa/Turma Ativa, com Situação da Turma (Ativa/Fechada) e Subetapa no grupo Etapa; Turmas troca Turma Ativa/Turma Fechada por Situação da Turma e adiciona Subetapas; Profissionais usa WhatsApp + Telefone Secundário (sem Telefone Celular/Fixo); Responsáveis adiciona Subetapa; Ocorrências permanecem somente Positiva/Negativa. Turnos corrigidos (`[object Object]` → nomes) e Dias de Funcionamento normalizados para nomes canônicos via `turma-horarios`.
  - **Reordenação/Agrupamento**: `ColunasCard` ganhou drag-and-drop por Pointer Events (mouse/toque) com alça e indicador visual, mantendo setas ↑/↓ e X; `OrdenacaoCard` permite agrupar por qualquer campo agrupável (mesmo fora das colunas) e oferece "Exibir a coluna do agrupamento nos detalhes" (padrão desmarcado). `ConfigRelatorio.exibirColunaAgrupamento` é persistido em `relatorios_preferencias.exibir_coluna_agrupamento`; preview/PDF filtram a coluna oculta; zero colunas visíveis renderiza resumo por grupo; `compatibilidade.ts` sanitiza preferências antigas (aliases/descarte de campos obsoletos).
  - **Situação da Turma**: listagem exibe somente Fechada/Ativa (sem Inativa); removidos handler/action mortos `toggleTurmaAtiva` e filtros legados de `turmas.ativo` em Dashboard/Censo/Rematrícula; coluna `turmas.ativo` mantida no banco sem uso como filtro de negócio.
  - **Migration (aplicar via SQL Editor)**: `supabase-migrations/patch_relatorios_ajustes.sql` (coluna `exibir_coluna_agrupamento` + colunas nas views `relatorios_vw_matriculas/turmas/profissionais/responsaveis`; idempotente). **Pendência de ambiente**: aplicar migration e executar QA manual do `specs/069-relatorios-ajustes-campos/quickstart.md` §§1–12.
  - **Verificado**: `npx tsc --noEmit` limpo, `npx next build` verde (61 páginas/mesmas rotas), smoke Node dos helpers puros OK (`formatarValorCampo`, `validarConfigRelatorio`, `sanitizarConfigRelatorio`); eslint sem novos achados nos arquivos alterados (baseline pré-existente em `page.tsx`/`turmas.ts`/`censo-regras.ts`/`rematriculas.ts`). 0 novas deps npm; 0 novas rotas/permissões.

## Known Issues
- All server actions use `'use server'` + `getSupabaseAdmin()` (service_role, bypass RLS)
- `academico_anos_letivos` usa coluna `status` (string), NÃO `ativo` (boolean)

## UI & Design System

### Catálogo de Componentes Oficiais

Referência canônica: `DESIGN.md` (v3 Atlas — vence em caso de divergência); contratos de componentes em `specs/002-design-system/catalog.md`

**Layout**:
- `PageContainer` — `src/components/layout/page-container.tsx` — Container de página com `maxWidth="default"|"dashboard"`
- `PageHeader` — `src/components/layout/page-header.tsx` — Cabeçalho com título, descrição, ícone, breadcrumbs, ações
- `PageSection` — `src/components/layout/page-section.tsx` — Seção com `variant="default"|"flush"|"compact"`
- `FilterBar` — `src/components/layout/filter-bar.tsx` — Barra de filtros com busca (SearchInput) e ações
- `SearchInput` — `src/components/layout/search-input.tsx` — Campo de busca com ícone
- `FormCard` — `src/components/layout/form-card.tsx` — Seção de formulário com título e descrição

**Feedback**:
- `StatusBadge` — `src/components/feedback/status-badge.tsx` — Badge semântico (`success|warning|destructive|info|primary|muted`)
- `ConfirmDialog` — `src/components/feedback/confirm-dialog.tsx` — Confirmação destrutiva com `variant="destructive"|"warning"`
- `EmptyState` — `src/components/ui/empty-state.tsx` — Estado vazio com ícone, título, descrição, ação
- `StatCard` — `src/components/ui/stat-card.tsx` — Card de estatística

**Layouts Oficiais**:
1. **Listagem**: `PageContainer > PageHeader + PageSection(compact, title="Filtros") > FilterBar + PageSection(flush, actions={Nova}) > Table + EmptyState`
   - Botão "Nova" vai no `PageSection(flush) actions`, NÃO no `PageHeader` ou `FilterBar`
   - Tabela: `font-medium text-foreground` para nome, `text-muted-foreground` para colunas secundárias, `<StatusBadge>` para status
   - Ações: `<Button variant="ghost" size="icon-sm"><Pencil/></Button>` + `<Trash2 className="text-destructive"/>`
   - Loading: `<Card><div className="p-6 space-y-3"><div className="h-10 bg-muted rounded-lg animate-pulse"/></div></Card>`
   - Empty: `<Card><EmptyState icon=... action={<Button>Nova</Button>}/></Card>`
2. **Listagem com Modal**: `PageContainer (lista) + Dialog(max-w-4xl, max-h-90vh, flex flex-col, p-0 gap-0) > DialogHeader(shrink-0) + NomeForm(flex-1 overflow-y-auto body + shrink-0 border-t footer)`
   - `DialogContent` sempre `p-0 gap-0` para zerar padding padrão
   - Body do form: `flex-1 overflow-y-auto px-6 py-4`
   - Footer: `shrink-0 border-t border-border px-6 py-3 flex justify-end gap-2 bg-muted/30`
3. **Cadastro/Edição**: `PageContainer > PageHeader(breadcrumbs) + FormCard(s) + ações`
4. **Visualização**: `PageContainer > PageHeader(breadcrumbs) + PageSection(s)`
5. **Dashboard**: `PageContainer(maxWidth="dashboard") > PageHeader + StatCards + PageSections`

**Estados Globais**:
- **Loading**: Spinner centralizado com `animate-spin rounded-full h-8 w-8 border-b-2 border-primary` + texto `text-muted-foreground`
- **Error**: `toast.error()` do Sonner para ações; `<EmptyState icon={AlertCircle} ...>` para erros de página
- **Permission Denied**: `<EmptyState icon={ShieldAlert} title="Sem permissão" ...>`
- **Empty**: `<EmptyState icon={...} title="..." description="..." action={<Button>...</Button>} />`

### Regra #1: NUNCA use cores hexadecimais (#XXXXXX) em componentes ou páginas
Use SEMPRE os tokens Tailwind v4 derivados das CSS variables do `globals.css`.
Nos PDFs react-pdf (sem acesso a tokens CSS), use SEMPRE `src/lib/pdf-palette.ts` — zero hex solto nos 6 stylesheets.

| Uso | Token Tailwind | Hex (referência) |
|-----|---------------|------------------|
| Marca principal (índigo, 6.02:1) | `primary` / `bg-primary` / `text-primary` | #4F46E5 |
| Texto em primary | `primary-foreground` | #FAFAFA |
| Texto em secondary (14.32:1) | `secondary-foreground` | #1E1B4B |
| Botão secundário / chip (lavanda) | `secondary` / `bg-secondary` | #F1F2F9 |
| Superfície suave de hover/foco/seleção (índigo claro) | `accent` / `bg-accent` | #EEF2FF |
| Texto em accent | `accent-foreground` | #1E1B4B |
| Fundo de página (névoa, distingue do card) | `background` / `bg-background` | #F8F9FC |
| Fundo de seção (névoa fria) | `surface` / `bg-surface` | #F8F9FC |
| Fundo de card | `card` / `bg-card` | #FFFFFF |
| Texto principal (15.99:1) | `foreground` / `text-foreground` | #1E1B4B |
| Texto secundário (4.76:1) | `muted-foreground` / `text-muted-foreground` | #64748B |
| Bordas / borda de input | `border` / `border-border` | #E2E5F0 |
| Fundo muted (neutro) | `muted` / `bg-muted` | #F1F2F9 |
| Foco (= primary) | `ring` / `bg-ring` / `text-ring` | #4F46E5 |
| Destruição (4.83:1) | `destructive` / `bg-destructive` | #DC2626 |
| Sucesso (só c/ fill claro) | `success` / `bg-success` / `text-success` | #22C55E |
| Aviso | `warning` / `bg-warning` / `text-warning` | #F59E0B |
| Info (só c/ fill claro) | `info` / `text-info` | #3B82F6 |
| Sidebar fundo (índigo profundo) | `sidebar` / `bg-sidebar` | #1E1B4B |
| Sidebar texto (12.98:1) | `sidebar-foreground` | #E0E7FF |
| Sidebar hover (índigo fundo) | `sidebar-accent` | #312E81 |
| Sidebar ativo (pastilha índigo, 6.29:1) | `sidebar-primary` | #4F46E5 |

### Regra #2: Componentes de formulário
- SEMPRE use componentes shadcn/ui: `<Select>`, `<Input>`, `<Textarea>`, `<Button>`, etc.
- NUNCA use `<select>`, `<input type="text">` nativo com classes inline de estilo.
- Use `border-border` para bordas (não `border-slate-300`, `border-[#e2e8f0]`, etc.).
- Use `focus:border-primary focus:ring-primary/20` para estados de foco.
- Use `bg-card` para fundo de card (não `bg-white` ou `bg-[#fff]`).
- Use `bg-background` para fundo de página (não `bg-[#f8fafc]`).
- Use `bg-muted` para fundo de seções/zonas (não `bg-slate-50` ou `bg-[#f1f5f9]`).
- Use `text-muted-foreground` para texto secundário (não `text-slate-500` ou `text-[#64748b]`).

### Regra #3: Variantes de opacidade
- Use `primary/10`, `primary/80`, `foreground/60`, `accent` (superfície clara), etc. para opacidade.
- NUNCA use `bg-[#0F2B46]/10` ou `bg-[#1D3557]/10` — use `bg-primary/10`.
- Para badges de perfil: `bg-warning/10 text-warning`, `bg-primary/10 text-primary`, etc.

### Regra #4: Sidebar
- SEMPRE use tokens `sidebar-*`: `bg-sidebar`, `text-sidebar-foreground`, `bg-sidebar-accent`, `border-sidebar-border`, `bg-sidebar-primary`.
- NUNCA hardcode `#1D3557`, `#457B9D`, `#4FB3BF`, `#0F2B46`, `#294C69`, `#4682B4`, `#14532D`, `#2E7D4F`, `#3f9ea8` no sidebar.
- Sidebar é **índigo profundo** em light mode (`bg-sidebar` `#1E1B4B`, texto lavanda `#E0E7FF`) e slate-950 em dark mode.
- Para ativo: pastilha índigo (`bg-sidebar-primary`) com glifo branco (`text-sidebar-primary-foreground`) — vale p/ módulo e p/ sub-item (tela interna, ex.: Unidade Escolar).
- Para hover: índigo fundo (`hover:bg-sidebar-accent`), texto sempre `text-sidebar-foreground` (nunca branco puro sem fill — contraste).
- Para sub-item ativo: `bg-sidebar-accent/80`.
- Logo do sidebar usa gradiente `from-primary to-primary/80`.

### Regra #5: Tabelas com sticky
- Primeira coluna em tabelas com scroll horizontal: `sticky left-0 bg-background z-10`.
- Header correspondente: `sticky left-0 bg-muted z-10`.
- Container: `overflow-x-auto`.
- Use `border-border` para bordas de tabela (não `border-[#cbd5e1]`).

### Regra #6: Dark mode
- ThemeProvider (`next-themes`) está instalado no root layout.
- Classes CSS no `.dark` já estão definidas em `globals.css`.
- Ao criar componentes, use tokens (nunca `bg-white`, `text-gray-900`, etc.) para garantir compatibilidade com dark mode.
- Para testar dark mode, adicione `class="dark"` no `<html>`.
- Dark mode usa paleta slate: background `#0F172A` (slate-950), card `#1E293B` (slate-800), border `#334155` (slate-700).
- Primary permanece `#1F88EB` em dark mode (não é invertido; `.dark` preservado da geração anterior, fora do escopo Atlas v3).
- Sidebar em dark mode: `#0F172A` (slate-950).

### Regra #7: Gradientes
- Use `from-primary to-primary/80` (variações do índigo primário).
- NUNCA use `from-primary to-accent` (accent agora é superfície clara) nem `from-[#0F2B46] to-[#2E8BA3]` ou `from-[#1D3557] to-[#457B9D]` em gradientes.
- Destaques de marca/ícones usam `primary`; `info` para informativo; `warning` para avisos (único uso decorativo remanescente do âmbar, junto com `calendar-recesso`).

### Regra #8: Componentes oficiais do Design System
- SEMPRE use os componentes oficiais listados acima para layouts, feedback e estados.
- NUNCA use `container mx-auto py-8 px-4` inline — use `<PageContainer>`.
- NUNCA use headings manuais (`<h1>` com classes) — use `<PageHeader>`.
- NUNCA use `card-glass` ou `shadow-[rgba]` — use `<PageSection>` ou `<Card>`.
- NUNCA use `<button>` nativo para ações — use `<Button>` shadcn.
- NUNCA use `<table>` nativo com estilos inline — use `<Table>` shadcn.
- NUNCA use cores hardcoded em badges — use `<StatusBadge>`.
- NUNCA use `text-white` em botões sobre fundo primary — use `text-primary-foreground` ou Button variante padrão.

### Regra #9: Anti-padrões proibidos
- `text-white` em botões → `text-primary-foreground` ou Button default
- `shadow-[rgba]` → `shadow-xs`, `shadow-sm`, `shadow-md`
- `card-glass` → `PageSection` ou `Card`
- `<button>` nativo → `<Button>` shadcn ou `variant="ghost"`
- `<table>` nativo → `<Table>` shadcn
- Heading manual → `<PageHeader>`
- `shadow-lg shadow-blue-500/20` → `shadow-sm` ou `shadow-md`
- `bg-purple-100 text-purple-700` → `<StatusBadge>`
- `ml-64` (sidebar hardcoded) → remover (layout gerencia sidebar)
- `text-foreground/80` → `text-muted-foreground`
- `border-2 border-border` → `border-border` (1px padrão)
- `bg-white` → `bg-card` ou `bg-background`
- `text-gray-*`, `text-slate-*` → `text-foreground` ou `text-muted-foreground`
- `border-slate-*` → `border-border`
- Gradientes hardcoded (`from-[#0F2B46] to-[#2E8BA3]`, `from-[#1D3557] to-[#457B9D]`) → `from-primary to-accent`
- Nome completo: `nome_completo` (NÃO `name`)
- Login CPF/email: colunas `cpf`, `email`
- Contato: `telefone_celular`, `telefone_fixo`
- Endereço: `logradouro`, `bairro`, `numero`, `complemento`

### Regra #10: Escala Tipográfica (v4 — Atlas)
- Corpo padrão do sistema é **15px** — não `text-sm` (14px). Use `text-[15px]` para descrições, parágrafos e texto corrido.
- Título de página (PageHeader): Spectral `font-display text-[28px] font-bold leading-tight`
- Título de seção (PageSection/FormCard): Spectral `font-display text-[20px] font-semibold leading-snug`
- Títulos de Dialog/Sheet e wordmark do sidebar: serifada via `font-heading` (aponta p/ Spectral)
- Headline de card e nomes em lista: sans `text-[16px] font-semibold` (serifada NÃO desce p/ lista — escaneabilidade)
- Rótulos/botões: `text-[14px] font-medium` (sans)
- KPI/display (StatCard value): sans `text-[36px] font-bold leading-none` + `tabular-nums` (numerais NUNCA em serifada)
- Códigos/horários/INEP: `font-mono` + `tabular-nums`
- **Proibido**: usar `text-sm` como corpo de descrição — use `text-[15px]`
- **Proibido**: usar `text-base` como título de seção — use `text-[20px]`
- **Proibido**: usar `text-2xl font-semibold` como título de página — use `text-[28px] font-bold`
- **Proibido**: serifada em botões, corpo, tabela ou numerais — só títulos
- Pesos carregados: Spectral 500/600/700, Jakarta 400/500/600/700 (sem itálico, sem all-caps)
- PDFs oficiais: Helvetica/Helvetica-Bold (builtins do react-pdf, nunca webfont)

### Regra #11: Escala de Radius (v2 — Visual Language)
- 6 níveis oficiais: `rounded-sm` (6px), `rounded-md` (8px), `rounded-lg` (12px), `rounded-xl` (16px), `rounded-2xl` (24px), `rounded-full` (9999px)
- Inputs/badges: `rounded-sm` (6px)
- Botões/tabs: `rounded-md` (8px)
- Cards/modais: `rounded-lg` (12px)
- **Proibido**: `calc()` para radius — apenas valores da escala oficial
- **Proibido**: `rounded-3xl` e `rounded-4xl` — removidos da escala oficial

### Relacionamentos de disciplinas (query pattern)
- `turmas_disciplinas.matriz_disciplina_id` → `academico_matriz_disciplinas.id`
- `academico_matriz_disciplinas.disciplina_id` → `academico_disciplinas.id`
- `academico_disciplinas.nome` — coluna `nome`, NÃO `name`
- Query correta: `.select('matriz_disciplina_id, academico_matriz_disciplinas(disciplina_id, academico_disciplinas(nome))')`

## Commands
- Build: `npx next build`
- Dev: `npx next dev -p 3001`
- **Responsável Financeiro do Aluno e Integração Asaas Sandbox (spec 055, implementada 2026-12-15)**:
  - Spec + plan + research + data-model + contracts + quickstart + tasks em `specs/055-responsavel-financeiro-asaas/`
  - **Responsável financeiro único**: `responsavel_alunos.responsavel_financeiro` (índice único parcial por aluno + RPC `definir_responsavel_financeiro`), backfill de `principal`; aba **Responsáveis** no cadastro do aluno (`aluno-responsaveis-fields.tsx`) e toggle na aba Vínculos do responsável; planos derivam o responsável exclusivamente desse vínculo; troca/remoção sincroniza planos ativos e enfileira cancelamento de cobranças pendentes enviadas.
  - **Pendência acionável**: `getVisaoGeral` conta alunos distintos com matrícula ativa sem responsável financeiro ativo e abre `AlunosSemResponsavelDialog` (`?pendencia=sem-responsavel`); deep link `/gestao-usuarios/usuarios?edit=<alunoId>&aba=responsaveis&retorno=<url /faturamento...>` com botão "Voltar ao Faturamento" e reabertura do dialog; card `financeiro.pendencia-responsavel` registrado em `dashboard-config.ts` e exibido na aba Financeiro do Dashboard.
  - **Integração Asaas (Modelo A, env global)**: `src/lib/asaas.ts` (config server-only `ASAAS_BASE_URL`/`ASAAS_API_KEY`/`ASAAS_WEBHOOK_TOKEN`, client `fetch` no `access_token`/`User-Agent`), `asaas-status.ts` (mapeamento puro), `asaas-integracao.ts` (cliente único por responsável em `faturamento_asaas_clientes`, lock condicional, outbox `faturamento_asaas_operacoes`, cobrança `billingType=UNDEFINED` + `invoiceUrl` Pix/boleto/cartão à vista, reconciliação por `externalReference`), actions `faturamento-asaas.ts` (envio em lote/individual, reprocessamento, eventos de webhook).
  - **Webhook**: `POST /api/webhooks/asaas` valida `asaas-access-token`, persiste em `faturamento_asaas_eventos_webhook` (idempotente por `asaas_event_id`, reabre evento em `erro` na reentrega), processa via `after()` em `src/lib/asaas-webhook.ts`; pagamento confirmado/recebido marca `pago` com data, sem regredir; estorno/chargeback vira estado externo + pendência; `PAYMENT_DELETED` vira `DELETED`.
  - **Sincronização local**: baixa manual, isenção, cancelamento, alteração de plano (valor/vencimento `PUT`, competência removida `DELETE`), exclusão de plano, saída do aluno e troca/remoção de responsável usam a outbox (`pendente/processando/concluida/erro`); UI de Cobranças/plano exibe badge, abrir/copiar fatura, enviar, reprocessar; dialog `?pendencia=sync-asaas` lista operações e eventos de webhook em erro; filtro `asaasSituacao=estorno_chargeback` em Cobranças.
  - **Migrations (aplicar via SQL Editor)**: `supabase-migrations/patch_responsavel_financeiro.sql` e `supabase-migrations/asaas_integracao.sql`. `.env.example` documenta variáveis Asaas.
  - **Verificado**: `npx tsc --noEmit` limpo + `npx next build` verde (rota `/api/webhooks/asaas` presente); eslint tem apenas achados basais de `any`/`set-state-in-effect` (projeto sem suíte automatizada); QA manual do quickstart §1–§7 no Sandbox (incl. túnel de webhook) e migrations pendentes de ambiente.
  - Notas: 2 migrations (a aplicar); 0 novas deps npm; 0 novos recursos de permissão.

- **Faturamento Automático e Financeiro no Portal do Responsável (spec 056, implementada 2026-12-20)**:
  - Spec + plan + research + data-model + contracts + quickstart + tasks em `specs/056-faturamento-automatico-portal/`.
  - **Geração automática de planos**: `src/lib/faturamento-automatico.ts` extrai resolução/inserção em lote; `salvarConfiguracao` gera automaticamente planos/mensalidades das matrículas ativas elegíveis sem plano e retorna `geracao_automatica`; `createMatricula` gera o plano da matrícula nova no mês de entrada; regras existentes preservadas (etapa específica > geral, ambiguidade, AEE/complementar excluídos, plano existente preservado, sem responsável vira pendência); `gerarPlanosEmMassa` reutiliza o helper.
  - **Fila automática Asaas**: `src/lib/asaas-fila.ts` enfileira mensalidades pendentes elegíveis (vencidas/mês corrente; futuras sob demanda no portal) no outbox existente com `payload.origem='automatica'`, claim condicional, retry/backoff (até 5 tentativas), varredura e processamento em lotes limitados; `processarFilaAsaasAutomatica` em `faturamento-asaas.ts` + `GET/POST /api/cron/asaas` autenticado por `CRON_SECRET` (`.env.example`, `vercel.json` diário) + disparo oportunista nas telas de Configuração/Cobranças/Visão Geral; `SincronizacaoAsaas` ganhou `preparando` ("Preparando fatura"); hooks automáticos em `salvarConfiguracao`, `gerarPlanosEmMassa`, `criarPlanoIndividual`, `atualizarPlano`, matrícula/plano individual e responsável financeiro.
  - **Portal Financeiro**: `src/lib/actions/portal-financeiro.ts` (`getFinanceiroPortal`/`prepararFaturaPortal`) valida `validarVinculoPortal` + `exigirModuloVisivel('financeiro')`, retorna todos os planos/mensalidades do aluno na escola (incluindo AEE/complementar) com estado de fatura (`disponivel`/`preparando`/`sob_demanda`/`indisponivel_cadastro`); `FinanceiroPortal` em `src/components/portal/financeiro-portal.tsx` + página `src/app/portal/[slug]/aluno/financeiro/page.tsx`, item no sidebar e acesso rápido no Início, "Abrir fatura"/"Copiar link"/"Preparar fatura" com polling e estados vazios/erro; pagamento segue no Asaas e webhook atualiza Paga.
  - **Visibilidade por escola**: coluna `schools.portal_vis_financeiro BOOLEAN DEFAULT TRUE` + índice `idx_fat_asaas_ops_fila` (`supabase-migrations/patch_faturamento_automatico_portal.sql`, **aplicar via SQL Editor**); módulo no catálogo `portal-modulos.ts`/`portal-escola.ts`; pill "Financeiro" no card Portal do Responsável de `escola-form.tsx` com confirmação ao desativar e modo somente leitura.
  - **Baixa manual**: `baixarMensalidades` mantém baixa local e cancelamento externo via outbox, retorna `comCobrancaExterna`; feedback em `cobrancas-client.tsx` indica cancelamento em processamento; envio automático nunca enfileira itens pagos/isentos/cancelados.
  - **Verificado**: `npx tsc --noEmit` limpo, `npx next build` verde (rota `/api/cron/asaas` e `/portal/[slug]/aluno/financeiro` presentes), smoke Node dos helpers puros de janela/estado de sincronização OK; eslint sem novos achados nos arquivos novos (baseline pré-existente de `any`/`set-state-in-effect`). **Pendências de ambiente**: homologar `quickstart.md` A–G no Asaas Sandbox após deploy (migration aplicada e `CRON_SECRET` configurado pelo usuário em 2026-12-20).
  - **Ajustes pós-QA (2026-12-21/23)**: primeira mensalidade usa carência de 5 dias corridos a partir da matrícula (`max(vencimento normal, matrícula + 5 dias)`, próximo dia útil se sábado/domingo, pode cair no mês seguinte — `ajustarVencimentoPrimeiraParcela` em `faturamento-calculo.ts`); `atualizarPlano` permite editar plano sem responsável financeiro (mantém pendência até vincular) e `PlanoDialog` valida campos no cliente para evitar erro genérico de produção; `salvarMatriculaComPlano` alerta quando a data de matrícula não corresponde ao período do plano existente ou quando nenhum plano automático pôde ser gerado (orientando ajuste manual no card), aceita plano individual para qualquer matrícula e preserva plano automático ao salvar card em "Não"; **correção de data em plano padrão sem pagamentos/operações recalcula automaticamente os meses e mantém o plano como padrão** (`tentarRecalcularPlanoPadrao` + `atualizarPlano(..., {manterConfiguracaoPadrao:true})`); card **Plano de Cobrança** aparece em Nova/Editar Matrícula para turmas curriculares e exibe selo **"Plano padrão"** + botão "Ajustar plano individualmente" (em vez de toggle "Sim"); **Configuração de Faturamento bloqueia etapas já usadas em outra configuração ativa do mesmo ano e limita a uma "Padrão geral"** (UI + validação server-side); disparo oportunista da fila migrou para a rota autenticada `POST /api/asaas/fila` (JWT Supabase + permissão no servidor, fora da fila de Server Actions) para não bloquear o carregamento de Configuração/Cobranças/Visão Geral (lentidão de ~15s), agora acionado também ao reativar a aba (`useTabActive`) com até 3 ciclos de 5 itens por abertura e recarregamento automático da lista; `preparando` não exibe mais `acao_pendente`/botão "Reprocessar"; descrição da cobrança Asaas de mensalidade vencida inclui `(vencimento original: dd/mm/aaaa)` (dueDate externo continua sendo a data da emissão, pois o Asaas recusa data passada). `quickstart.md` da spec 056 atualizado com os novos cenários.
  - Notas: 1 migration (aplicada pelo usuário em 2026-12-20); 0 novas deps npm; 0 novos recursos de permissão.

- **Faturamento Programado por Mês, Antecipação Manual e Descontos (spec 057)**:
  - Spec + plan + research + data-model + contracts + quickstart + tasks em `specs/057-faturamento-programado-descontos/`.
  - **Envio por mês (janela de 15 dias)**: `faturamento-calculo.ts` ganhou `DIAS_ANTECEDENCIA_ENVIO = 15`, `dataDisponibilidadeEnvio`, `estaNaJanelaAutomatica` (hoje >= vencimento − 15 dias), `estaProgramada` e `primeiroDiaDoMesISO`; `asaas-fila.ts` enfileira só a janela e prioriza (`prioridade 0` manual/antecipação/consolidada, `1` janela corrente, `2` vencidas antigas limitadas a 5 por ciclo) usando novas colunas `prioridade`/`vencimento` do outbox; cron processa `limiteItens=30`/`orcamentoMs=50000`; descrição Asaas sem `(vencimento original: ...)`; `SincronizacaoAsaas` += `programada` com `disponivel_em`; Cobranças e Portal exibem "Programada" + "Disponível a partir de dd/mm/aaaa" e o portal não oferece "Preparar fatura" fora da janela (`prepararFaturaPortal` retorna `programada` sem enfileirar).
  - **Desconto manual e antecipação**: novo módulo neutro `faturamento-descontos-calculo.ts` (distribuição %/R$ com ajuste na última mensalidade, vencimento sugerido, descrição consolidada) e `src/lib/actions/faturamento-descontos.ts` (`listarMensalidadesElegiveisAjuste`, `previsualizarDesconto`, `aplicarDesconto`, `removerDesconto`, `anteciparMensalidades`, `criarCobrancaAntecipada`, `cancelarCobrancaAntecipada`, `reprocessarCobrancaAntecipada`) com permissão `faturamento.descontos` (`editar`) + escopo de escola + auditoria. Colunas `valor_original`, `desconto_valor`, `desconto_percentual`, `desconto_motivo`, `desconto_aplicado_por/em`, `cobranca_antecipada_id` em `faturamento_mensalidades`; `valor` permanece o valor final.
  - **Cobrança antecipada consolidada**: tabela `faturamento_cobrancas_antecipadas` + operações de outbox `enviar_antecipada`/`cancelar_antecipada` (`asaas-integracao.ts` cria uma única cobrança com `externalReference = grupo.id` e `valor_final`; `asaas-webhook.ts` localiza grupo por `asaas_payment_id`/`externalReference`, marca o grupo e todos os meses como pagos, desagrupa em cancelamento/`PAYMENT_DELETED`); `faturamento-grupos.ts` (neutro) cancela grupos em baixa manual, isenção/cancelamento, exclusão de plano, saída de matrícula e troca/remoção de responsável; `atualizarPlano` bloqueia alteração com grupo ativo e preserva meses com desconto; `tentarRecalcularPlanoPadrao` ignora plano com desconto/grupo; envio manual rejeita mês coberto.
  - **UI**: `desconto-antecipacao-dialog.tsx` (seleção de meses, %/R$, motivo, prévia, formato mensal × fatura única, vencimento sugerido, etapa de confirmação), `cobranca-antecipada-card.tsx`, Cobranças (valor final + "De R$ X · desconto R$ Y", Programada/data, ações Antecipar/Desconto/Remover desconto, cartão do grupo, diálogos de cancelamento/reprocessamento), PlanoDialog/PlanoCobrancaCard e Portal (cartão de cobrança antecipada, "Em cobrança antecipada", "De R$ X por R$ Y", polling).
  - **Migration (aplicar via SQL Editor)**: `supabase-migrations/patch_faturamento_programado_descontos.sql` (colunas/tabela/outbox/backfill + recurso `faturamento.descontos` com auto-grant aos perfis que editam Cobranças). `.env.example`/`vercel.json` inalterados.
  - **Verificado**: `npx tsc --noEmit` limpo, `npx next build` verde (60 páginas, mesmas rotas), smoke Node dos helpers puros (janela 15 dias/Programada, distribuição de desconto com arredondamento, vencimento sugerido, descrição consolidada, derivação de estado) OK; eslint sem novos achados nos arquivos novos (baseline pré-existente em arquivos antigos). **Pendências de ambiente**: aplicar `patch_faturamento_programado_descontos.sql` no SQL Editor antes de publicar; homologar `quickstart.md` A–F no Asaas Sandbox. 0 novas deps npm; 0 novas rotas/recursos além de `faturamento.descontos`.

- **Painel do Aluno — Financeiro, Padronização Visual e Ajustes das Abas (spec 059, implementada 2026-12-28)**:
  - Spec + plan + research + data-model + contracts + quickstart + tasks em `specs/059-painel-aluno-financeiro/`.
  - **Nova aba Financeiro somente leitura** entre Acadêmico e Histórico (`PainelTabs` com `hiddenTabs`, sincronização de `?tab=` e ordem de 5 abas) + card financeiro na Visão Geral identificando a matrícula (turma/ano). Nova action `getFinanceiroMatriculaPainel` em `src/lib/actions/painel-financeiro.ts` (permissões `painel-aluno` E OR `faturamento.visao-geral`/`faturamento.cobrancas` + `validarEscolaDaPessoa`; sem escrita/Asaas); helper puro `calcularResumoMensalidades` em `faturamento-calculo.ts` (previsto/pago/em aberto/vencido; canceladas/isentas fora); `getTurmasDaPessoa` retorna `matricula_id`, `ano_letivo_id`, `ano_letivo_descricao`; componentes `card-financeiro-resumo.tsx` e `aba-financeiro.tsx` (resumo, filtro de situação, tabela de mensalidades com `MensalidadeBadge`).
  - **Visão Geral padronizada**: Identificação sem avatar de iniciais e com todas as turmas (`Turma:`/`Turmas:`); Saúde com ícones em `primary` sem fundo, todas as badges `primary` e título "Outras informações de saúde"; `StatCard` ganhou `plainIcon`/`tooltip` opcionais e KPIs com tooltips; `CardIdentificacao` usa todas as turmas. Desempenho e Ocorrências sem subcards/títulos duplicados; filtros de Desempenho rotulados (Período, Disciplina, Comparação) e gráfico com tokens; Ocorrências com rótulos capitalizados (mapa de legados).
  - **Parecer Descritivo e Avaliação por Indicadores**: `getContextoPedagogicoTurma` (método, flags, períodos, registro geral, disciplinas com `matriz_disciplina_id`/campo de experiência) e `getPareceresPainelAluno` (sanitização na leitura) em `painel-pessoa.ts`, com validação de escopo; `card-parecer-descritivo.tsx` (filtros Disciplina/Período; registro geral sem Disciplina) e `card-avaliacao-indicadores.tsx` (filtros Disciplina/Campo de Experiência e Período; tabela Indicador/Nível/Observação) exibidos só com `parecer`/`nivel` ativos.
  - **Quadro de Aulas**: `getQuadroAulas` retorna `{ aulas, intervalos }` com professor de `people` e intervalos de `quadro_aulas.intervalos`; card exibe disciplina + professor e linha(s) de intervalo; `card-ocorrencias.tsx` sem `Card` interno e com capitalização.
  - **Tokens `accent`**: light `--accent #EEF2FF`/`#1E1B4B`, dark `#334155`/`#F1F5F9`, `--chart-5 #7C3AED` (sem âmbar); hovers migrados para `hover:bg-accent`; gradientes `from-primary to-primary/80`; `StatusBadge info` → tokens `info`; aviso do diálogo de desconto → `warning`; “hoje” do DatePicker e destaques → `primary`; variante `accent` do `Button` removida (Censo → `secondary`); `DESIGN.md`, `.impeccable/design.json`, `AGENTS.md` e `catalog.md` atualizados.
  - **Verificado**: `npx tsc --noEmit` limpo, `npx next build` verde (61 páginas, mesmas rotas), smoke Node de `calcularResumoMensalidades` OK; eslint sem novos achados nos arquivos novos (baseline pré-existente de `set-state-in-effect`/`any` em arquivos antigos). **Pendência de ambiente**: QA manual do `quickstart.md` (perfis com/sem permissão financeira, múltiplas matrículas, métodos de avaliação, professores/intervalos, dark mode/360px). 0 migrations; 0 novas deps npm; 0 novas rotas.
  - **Ajustes pós-QA (2026-12-28)**: KPIs do painel reduzidos a 3 (Presenças, Disciplinas na turma, Ocorrências registradas; removido o KPI de desempenho/média da turma); tooltips com ícone `CircleHelp`; ações nos KPIs — "Acompanhar frequências" (confirmação → redireciona para `/gestao-academica/acompanhamento-frequencias?escola&ano&turma&aluno`, com a tela lendo os parâmetros via `useTabSearchParams`), "Ver disciplinas" (modal `modal-disciplinas-turma.tsx` + action `getDisciplinasProfissionaisTurma`, cruzando `turmas_profissionais` e quadro de aulas) e "Ver ocorrências" (confirmação → aba Histórico com scroll/foco no card Ocorrências). `PainelTabs` voltou ao estado local com abas visitadas mantidas montadas (`visitedTabs`, lazy keep-alive) e URL via `history.replaceState`, eliminando o `router.replace` que causava lentidão/remontagem/perda de filtros ao trocar de aba.
  - **Otimização de rede do Painel do Aluno (2026-12-28)**: causa identificada via CDP/DevTools — ações de servidor são serializadas no cliente e cada card buscava seus dados em efeito próprio (Visão Geral 7 ações ≈4,1s; Desempenho 11 ações ≈3,8s; Histórico 3 ações ≈1,5s), enquanto `verificarSessaoInterna` (5s) e `renovarPresencaInterna` (25s) são heartbeats de sessão da spec 058 e não recarregam dados. Criadas ações agregadas com validação única e consultas paralelas: `getPainelAlunoOverview` (identificação+saúde+KPIs+financeiro, 2 requisições no total ao selecionar aluno), `getDesempenhoPainel` (contexto+períodos+comparativos+parecer+indicadores em 1 requisição), `getHistoricoPainelDados` (sistema+manual+ocorrências em 1), `PainelFinanceiro` reaproveitado do overview (aba Financeiro com 0 requisições), `getQuadroAulas` otimizado; `validarPermissao` passou a usar o RPC de contexto da sessão (`montarContextoPorSessao`) e foi criado `obterPermissoesAtor`/`validarPermissoesComEscola`; `src/lib/painel-financeiro-dados.ts` neutraliza a leitura financeira. Medido em produção local: Visão Geral ~0,5–0,7s (2 reqs), Desempenho ~0,6s (1), Acadêmico ~0,4s (1), Financeiro 0 reqs (instantâneo), Histórico ~0,56s (1); abas já visitadas não refazem requisições; ociosidade mantém apenas heartbeats de sessão.
  - **Responsividade 360px do Painel do Aluno (2026-12-28)**: Desempenho por Disciplina em barras horizontais (lista) no mobile/tablet (`<lg`) e gráfico vertical no desktop; Evolução do Desempenho com margens/labels compactos no mobile via `useIsMobile` (sem rolagem lateral); Avaliação por Indicadores (card) em minicards no mobile e tabela no desktop; Parecer Descritivo com períodos em `ClickablePill` multi-seleção + "Todos" (padrão nenhum selecionado); Quadro de Aulas em minicards por dia no mobile (`<md`) e tabela sem overflow no desktop (células com quebra de texto); Financeiro com resumos em coluna única no 360px e tabela de mensalidades em cartões no mobile; Histórico Escolar em cartões de linha com expansão no mobile e tabela no desktop; Expansão de Avaliação Numérica e de Indicadores em cartões por disciplina/indicador no mobile e tabelas no desktop. Validado via CDP em 360×800 e 1366×900 (0 overflow de documento/painel, 0 scrollers laterais e 0 erros de console).

- **Relatórios Customizados em Documentos (spec 060, implementada 2026-12-28)**:
  - Spec/plan/research/data-model/contracts/quickstart/tasks em `specs/060-relatorios-customizados/`
  - **Aba Relatórios** substituiu os relatórios fixos (Matrículas/Desempenho removidos) por um construtor customizado: Preferências da escola → Tipo de Relatório (entidade com descrição leiga) → Filtros dinâmicos → Colunas e Ordem das Colunas → Ordenação/Agrupamento → Pré-visualização em tempo real (20/pág) → rodapé sticky (Exportar PDF, Salvar Preferência, Cancelar)
  - **7 entidades**: Alunos Matriculados, Turmas, Profissionais, Responsáveis, Ocorrências, Entregas de Uniformes e Mensalidades (exige permissão financeira); campos em `src/lib/relatorios/catalogo.ts`, views `relatorios_vw_*` na migration `supabase-migrations/relatorios_customizados.sql` (**aplicar via SQL Editor**)
  - **Filtros**: operadores por tipo (igual, diferente, maior/≥, menor/≤, entre, dentro = lista, vazio/não vazio, contém em texto/referência); opções dinâmicas em cascata (ano letivo → turma → aluno/etapa/responsável), com limpeza de valores inválidos; validação allowlist server-side e `school_id` imposto
  - **Colunas/ordem/ordenação/agrupamento** e **preferências da escola** (`relatorios_preferencias`, nome único por escola via índice em `lower(btrim(nome))`): Usar/Editar (atualizar/renomear)/Excluir, "Salvar Preferência" sempre cria nova em modo Usar, permissões criar/editar/excluir de `relatorios` + auditoria `Documentos — Relatórios`; cancelar com Voltar/Cancelar e textos contextuais (preserva preferência salva)
  - **PDF em nova guia**: `exportar-relatorio-pdf.ts` abre a aba sincronamente e gera via `@react-pdf/renderer` (timbre, filtros por extenso, colunas/ordem, agrupamento com contagem, retrato ≤6 / paisagem >6, teto 10.000 linhas, paginação); aviso >12 colunas
  - **Verificado**: `npx tsc --noEmit` limpo, `npx eslint` sem achados nos arquivos novos/alterados, `npx next build` verde; smoke Node (paridade catálogo×SQL, validação/operadores, formatação, descrição de filtros, contagens) OK; **pendências de ambiente**: aplicar migration no SQL Editor e executar QA manual A–M do `quickstart.md`
  - Notas: 1 migration (a aplicar); 0 novas deps npm; 0 novas rotas; 0 novos recursos de permissão

- **Auditoria de Desempenho e Requisições (spec 061, implementada 2026-12-29)**:
  - Spec/plan/research/data-model/contracts/quickstart/tasks em `specs/061-auditoria-desempenho-sistema/`; relatório e JSONs em `specs/061-auditoria-desempenho-sistema/auditoria/`.
  - **Harness**: `scripts/audit-desempenho.mjs` (CDP/Network nativo, sem deps) com inventário de 72 unidades, classificação dados/sessão/background/asset, medições baseline/depois, screenshots, ociosidade e seleção automática de escola.
  - **Padrões compartilhados**: `src/lib/consulta-chave.ts` (chave de contexto), `src/hooks/use-consulta.ts` (carga agregada por chave), `useListagem` sem refetch ao alternar módulos (revalida só ao retornar de sub-tela do mesmo módulo ou por recarregar()), `ModernTabs` com `keepMounted` padrão (lazy keep-alive por aba visitada).
  - **Ações agregadas**: `getVisaoGeralPagina`, `getFaturamentoCobrancasContexto`, `getFaturamentoConfiguracaoContexto`, `getDiarioClassePagina`, `getDiarioTurmaInicial`, `getMatriculasPagina`, `getMatriculasCadastroBase`, `getComunicadosPagina`, `getRendimentoPagina`, `getPortalSessaoCompleta`; Dashboard carrega só aba ativa (preferências incluídas no DTO), `PortalShell` remonta conteúdo por aluno, `modal-historico-manual` cacheia opções, `escola-form` carrega profissionais apenas ao abrir a aba.
  - **Resultado**: 50 rotas estáticas medidas sem erros de console e 0 duplicidades; ociosidade de 15 s com 0 requisições de dados (só heartbeats de sessão); reduções ex.: Faturamento Visão Geral 4→1, Comunicados 4–5→1, Diário/Matrículas 3→1, Portal bootstrap 2→1, rotas sem contexto com prefetch oculto 1→0. `tsc`, `next build` verdes; 65/65 tarefas no `tasks.md`; sem migrations.
  - **Login do Portal (medição real em produção 2026-12-29)**: produção levava ~10,8 s até conteúdo útil (login ~2 s + `getSessaoPortal` de 3,5–4,6 s repetido 2×). Correções locais: `src/lib/sessoes/sessao-portal-dados.ts` (queries paralelas + matrículas em lote), `getPortalSessaoCompleta` sem RPC de sessão duplicado, `iniciarLoginPortal` cria sessão e carrega dados em paralelo devolvendo o bootstrap completo, `PortalProvider.aplicarLogin` + dependência por `escola.schoolId` (sem recarga ao navegar), login redireciona direto para termo/aluno/selecionar-aluno, `getEscolaPortal`/`listarPeriodosAvaliativos`/`getInicioPortal`/`validarVinculoPortal` com consultas paralelas. Medido localmente: login ~0,8–0,9 s (antes 2,77 s) e Início ao clicar no aluno ~1,1–1,4 s (antes ~2,2 s). **Pendente de deploy para medir produção.**
  - **Portal — demais módulos (auditoria 2026-12-29)**: em produção o build antigo também estava lento em todas as telas do Portal (SPA 1,6–7,3 s; reload 5,7–11,7 s) por consultas sequenciais nas ações e bootstrap de sessão em toda carga. Otimizações locais: `getInicioPortal`/`getMediasInicio`, `getBoletimPortal`, `getFrequenciaPortal` (e aba Bimestre lazy, sem 2ª ação), `getHorariosPortal`, `getOcorrenciasPortal`/`getComunicadosPortal` (leituras em paralelo), `listarDocumentosDisponiveisPortal`/`ctxDocumentoPortal`, `getFinanceiroPortal`, `listarPeriodosAvaliativos` (2 ondas) e motor de documentos (Declaração/Ficha/Histórico/Boletim + `montarEscola`) paralelizado. **Correção**: geração de documentos no Portal dava 500 por `validarPermissaoDocumentos` exigir sessão interna; criado `src/lib/documentos-autorizacao.ts` (AsyncLocalStorage) usado só nos wrappers do Portal. Local pós-otimização: SPA 0,3–1,2 s e reload 1,0–1,9 s; Declaração ~1,2–1,4 s total. Avaliar co-localização Vercel × Supabase se a latência por consulta persistir em produção.

- **Correção Integral da BNCC e Etapas de Ensino (spec 062, implementada 2026-12-29)**:
  - Spec/plan/research/data-model/contracts/quickstart/tasks em `specs/062-correcao-bncc-etapas/`.
  - **Fonte canônica**: snapshot versionado `bncc-dev/bncc-dados` (commit `9c268978efa2aa250834c6a9edb6074432752838`, `dados-2026.08`, schema `v1.1.0`, CC BY 4.0) em `scripts/bncc/snapshot/dados-2026.08/` com `FONTE.md`/checksums; pipeline em `scripts/bncc/` (`lib-bncc.mjs`, `gerar-seed-bncc.mjs`, `validar-paridade-bncc.mjs`); scripts/seeds legados de BNCC marcados como LEGADO.
  - **Dados**: EI 104 (93 BNCC + 11 Computação), EF 1.408 (1.304 BNCC + 104 Computação, corrigindo `EF04LP27`/`EF67LP31`/`EF05CI11` e duplicidade `EF04LP25`), EM 209 (183 BNCC + 26 Computação); contextos EF com múltiplos objetos (255 vínculos via `bncc_habilidade_objetos_conhecimento`, colunas `campo_atuacao`/`eixo` em `bncc_habilidades`); EM com 28 competências, vínculos N:N completos (incluindo 20 habilidades LP com múltiplas competências) e `campo_atuacao` LP 18/4/5/8/10/9; 14 textos EM/25 EF alinhados ao snapshot.
  - **Etapas**: migration `patch_etapas_ensino_consolidacao.sql` consolida duplicatas por escola/código remapeando FKs, normaliza códigos 25/26/27 para `1ª Série`/`2ª Série`/`3ª Série`, `getEtapasEnsino` com dedupe determinístico e `TabEtapas.tsx` com rótulos canônicos.
  - **Telas/actions**: Competências e Habilidades agrupa LP por `campo_atuacao` e exibe competências vinculadas; Consulta BNCC e telas de gestão reconhecem alias `Computação`/`Informática/Computação`; Matrizes/Plano de Ensino paginam habilidades (1.408) e usam dados corrigidos.
  - **Migrations (aplicar via SQL Editor)**: `patch_bncc_01_base_contextos.sql`, `patch_bncc_02_fundamental_parte1.sql` e `patch_bncc_03_fundamental_parte2.sql` (geradas em partes < 1 MB) e `supabase-migrations/patch_etapas_ensino_consolidacao.sql`; validação com `node scripts/bncc/validar-paridade-bncc.mjs` (exit 0 após aplicar).
  - **Verificado**: `npx tsc --noEmit` limpo, `node scripts/bncc/gerar-seed-bncc.mjs --check` OK; eslint mantém baseline pré-existente de `any`/`set-state-in-effect`; `next build` conforme execução local.

- **Cópia de Turmas entre Anos Letivos (spec 063, implementada 2026-12-30)**:
  - Spec/plan/research/data-model/contracts/quickstart/tasks em `specs/063-copia-turmas/`.
  - **Migration**: `supabase-migrations/turmas_copia.sql` (`turmas.turma_origem_id` auto-FK `ON DELETE SET NULL` + índice único parcial `uq_turmas_origem_ano_letivo (turma_origem_id, ano_letivo_id)`; copiar turma existente para o mesmo destino é bloqueado também no banco) — **aplicar via SQL Editor**.
  - **Lógica**: `src/lib/turmas-copia.ts` (neutro: tipos, textos canônicos, `normalizarNomeTurma`, `vincularAtivoNaData`, rótulos de motivos); `src/lib/actions/turmas-copia.ts` (`verificarPreRequisitosCopiaTurmas`, `listarTurmasCopia`, `copiarTurmas`) com `validarPermissaoServer('gestao-turmas.turmas','criar')` + `validarEscolaDaPessoa` em todas as actions, leituras em lote (`.in` ≤ 100 IDs, `.range` 1.000), remapeamento de etapas por `etapa_codigo` ativa no destino (principal e multietapa; turma sem etapa passa direto), disciplinas/campos de experiência por `disciplina_id`/`campo_experiencia_id` nas matrizes ativas do novo ano (ausentes viram avisos `sem_matriz_ativa`/`item_ausente_matriz` sem bloquear a turma), profissionais ativos em `data_termino` da origem (ignora `ativo` atual) com novo vínculo iniciando em `data_inicio` do destino, `disciplinas_ids` remapeadas para itens copiados e `atividades_ids` copiadas, bloqueios (`turma_invalida`, `ja_copiada`, `etapa_indisponivel`, `nome_duplicado`), compensação por turma em falha e auditoria da operação (`entidade: 'turmas_copia'`) + de cada turma criada (`entidade: 'turmas'`). Nenhum dado operacional (matrículas/frequências/diários/notas/quadros/planos) é copiado.
  - **UI**: `src/components/turmas/` (`copia-turmas-button.tsx` orquestrador/alertas, `copia-turmas-dialog.tsx` config/processando/erro/resultado + confirmação, `copia-turmas-turmas-card.tsx`, `copia-turmas-resultado.tsx`); integrado em `src/app/(app)/gestao-turmas/turmas/page.tsx` ao lado de "Nova Turma" (lista e estado vazio), botão condicionado a `pode.criar('gestao-turmas.turmas') && !isSetup && pessoaId`, alerta de seleção de unidade na visão agregada do Superadmin e refresh da listagem via `onCompleted`.
  - **Verificado**: `npx tsc --noEmit` limpo; `npx eslint` sem achados nos arquivos novos (`src/lib/turmas-copia.ts`, `src/lib/actions/turmas-copia.ts`, `src/components/turmas`); `npx next build` verde (mesmas rotas); smoke dos helpers puros OK. **Pendências de ambiente**: aplicar `turmas_copia.sql` via SQL Editor e executar o QA manual do `specs/063-copia-turmas/quickstart.md` §3.1–3.13 (permissões, Superadmin, responsividade/dark mode, auditoria).
  - Notas: 1 migration (a aplicar); 0 novas deps npm; 0 novas rotas/recursos de permissão; 0 alterações no Censo.

- **Bloqueio de Criação e Cópia de Turmas em Ano Letivo Não Ativo (spec 064, implementada 2026-12-30)**:
  - Spec/plan/research/data-model/contracts/quickstart/tasks em `specs/064-turmas-ano-planejamento/`.
  - **Regra**: "Nova Turma" e "Copiar Turmas" só aparecem quando o ano em contexto (filtro de Ano Letivo ou ano ativo padrão) está `ativo`; em ano `planejamento`/`encerrado` as ações somem (estado vazio e cabeçalho, inclusive com turmas legadas) e a tela exibe o motivo (estado vazio ou aviso `role="status"` com tokens `bg-warning/10 border-warning/40`). Filtro exibe `descricao — situação` (`2027 — Em planejamento`).
  - **Arquivos**: `src/lib/turmas-contexto.ts` (novo, neutro: tipos, `ROTULO_SITUACAO_ANO`, `MENSAGEM_CRIACAO_APENAS_ANO_ATIVO`, `normalizarSituacaoAno`, `rotuloSituacaoAno`, `formatarOpcaoAnoLetivo`, `podeCriarTurmasNoAno`, `montarBloqueioAnoLetivo`); `src/lib/actions/turmas.ts` (`createTurma` valida que `ano_letivo_id` existe, pertence à escola e está ativo antes de qualquer insert/auditoria); `src/app/(app)/gestao-turmas/turmas/page.tsx` (situação no filtro, derivação `anoEmContexto`/`bloqueioAno`/`acoesAnoLiberadas`, estados vazios/bloqueio e aviso, guarda em `handleOpenNew`, reset do contexto ao trocar de escola, revalidação do contexto ao reativar a aba via `useTabActive`).
  - **Preservado**: fluxo do ano ativo e Cópia de Turmas (spec 063) sem alteração; permissões existentes inalteradas; visão agregada do Superadmin mantém o alerta de selecionar unidade; Superadmin com escola específica recebe bloqueio por escola/ano.
  - **Verificado**: `npx tsc --noEmit` limpo; `npx next build` verde (61 páginas, mesmas rotas); smoke Node dos helpers puros OK; `npx eslint` sem achados novos (apenas baseline pré-existente de `any`/`set-state-in-effect` em `page.tsx`/`turmas.ts`). **Pendência de ambiente**: QA manual dos cenários 3.1–3.12 de `specs/064-turmas-ano-planejamento/quickstart.md` (T013) em escola com ano ativo + ano em planejamento.
  - Notas: 0 migrations; 0 novas deps npm; 0 novas rotas/recursos de permissão; 0 alterações no Censo.

- **Dias e Horários de Funcionamento da Turma e Regra do Censo (spec 065, implementada 2026-12-30)**:
  - Spec/plan/research/data-model/contracts/quickstart/tasks em `specs/065-turma-dias-horarios-censo/`.
  - **Modal de Turma**: cards Turno da Turma + Dias de Funcionamento consolidados em **"Turnos e Dias de funcionamento"**; subcard **"Dias e Horários de Funcionamento"** com pills de dias, pergunta **"Todos os dias com mesmo horário?"** (pills Sim/Não, padrão Sim), modo Sim em destaque (horário compartilhado = horário do Turno, Total por dia e Carga horária semanal em HH:MM) e modo Não com lista só dos dias marcados (TimePicker Inicial/Final obrigatórios, Duração por dia, Carga Horária Semanal readOnly em HH:MM); validação inline + servidor com regra do Censo (HH:MM, horas 00–23, minutos múltiplos de 5, início < fim). `TimePicker` ganhou `invalid` opcional; `PillToggleGroup` ganhou `aria-pressed`.
  - **Arquivos**: `src/lib/turma-horarios.ts` (novo, neutro: catálogo de dias/campos 7–13, validação, duração/carga HH:MM, montagem dos campos efetivos, `horariosParaCenso`, `validarHorariosCenso`); `src/components/turmas/dias-horarios-funcionamento.tsx` (novo subcard); `TurmaForm.tsx`; `src/lib/actions/turmas.ts` (validação/normalização em `createTurma`/`updateTurma` + tipos); `turmas-copia.ts` (copia `dias_mesmo_horario`); `censo.ts` e `censo-regras.ts` (campos 7–13 só da configuração da turma; removida derivação do Quadro de Aulas; Presencial exige ≥1 dia válido; Semipresencial/EAD exporta nulo e não gera erro por configuração interna; duplicadas usam a mesma fonte).
  - **Persistência**: reutiliza `turmas.horario_domingo..horario_sabado` (`HH:MM-HH:MM`, nulo em dia não selecionado) + nova coluna `turmas.dias_mesmo_horario BOOLEAN NOT NULL DEFAULT TRUE`; migration `supabase-migrations/patch_turma_dias_horarios_censo.sql` faz backfill idempotente de turmas legadas com dias + turno válidos (modo Sim), preservando `horario_*` existentes — **aplicar via SQL Editor antes de publicar/testar**.
  - **Verificado**: `npx tsc --noEmit` limpo; `npx next build` verde (61 páginas, mesmas rotas); smoke Node dos helpers puros OK; `npx eslint` sem achados nos arquivos novos (`turma-horarios.ts`, `dias-horarios-funcionamento.tsx`, `time-picker.tsx`, `pill-toggle.tsx`, `turmas-copia.ts`) e apenas baseline pré-existente em `TurmaForm.tsx`/`turmas.ts`/`censo.ts`/`censo-regras.ts`. **Pendências de ambiente**: aplicar migration via SQL Editor e executar QA manual dos cenários 3.1–3.15 de `specs/065-turma-dias-horarios-censo/quickstart.md` (T002, T013, T017, T021–T026).
  - Notas: 1 migration (a aplicar); 0 novas deps npm; 0 novas rotas/recursos de permissão; 1 componente novo + 1 módulo neutro; Quadro de Aulas inalterado.

- **Regras de Situação e Encerramento do Ano Letivo (spec 066, implementada 2026-12-30)**:
  - Spec/plan/research/data-model/contracts/quickstart/tasks em `specs/066-ano-letivo-regras/`.
  - **Unicidade do ano ativo**: no máximo um ano letivo `Ativo` por escola. Com ano ativo, o modal "Novo Ano Letivo" oferece apenas "Em planejamento" (opção "Ativo" ausente, situação em leitura); sem ano ativo, permite criar como "Ativo" e persiste exatamente a situação escolhida (sem conversão silenciosa). Ativar planejamento com outro ativo é bloqueado com mensagem citando o ano ativo; legado com 2+ ativos é sinalizado no card e permite encerrar excedentes (sem correção automática).
  - **Encerramento**: ação disponível apenas para ano `Ativo`; permitido somente quando todas as turmas do ano estão `fechada = true`; havendo turma aberta, bloqueia no servidor e exibe diálogo oficial com contagem e nomes de todas as turmas abertas. Confirmação revalida o estado; ano sem turmas pode ser encerrado. `data_termino` é apenas informativa (nenhuma transição automática por data).
  - **Arquivos**: `supabase-migrations/patch_ano_letivo_regras.sql` (novo: RPCs transacionais `academico_ano_letivo_criar/ativar/encerrar` com advisory lock por escola, sem alterar tabelas/colunas); `src/lib/ano-letivo-regras.ts` (novo, neutro: tipos, rótulos, validações puras e mensagens canônicas); `src/lib/actions/calendarios.ts` (`createAnoLetivo` via RPC, nova `ativarAnoLetivo`, nova `getPendenciasEncerramentoAnoLetivo`, `encerrarAnoLetivo` com união discriminada/`turmasAbertas`, `updateAnoLetivo` sem bypass de transições, escopo por escola + auditoria preservados); `src/components/calendarios/ano-letivo-encerramento-dialog.tsx` (novo diálogo de bloqueio); `src/app/(app)/gestao-academica/estrutura-academica/TabCalendarios.tsx` (modal condicional, aviso de legado, matriz de ações por situação, linha de apoio de ativação, fluxo de pré-checagem/confirmação/encerramento, refresh de anos ao reativar a aba).
  - **Proteção da exclusão do ano letivo (complemento)**: `deleteAnoLetivo` agora retorna união discriminada e bloqueia no servidor quando existem registros vinculados (turmas, alunos matriculados, matrizes, etapas, campos de experiência, quadro de aulas, planos de ensino, indicadores, histórico manual, faturamento, justificativas em lote, uniformes, comunicados e lançamentos por turma como frequências/notas/recuperações/avaliações por indicadores/conselho/planos aplicados), sem excluir nem auditar; nova `getPendenciasExclusaoAnoLetivo` (leitura, com escopo de escola) faz a pré-checagem; novo diálogo `src/components/calendarios/ano-letivo-exclusao-dialog.tsx` lista as dependências com quantidades; confirmação revalida no servidor. Calendários/eventos continuam em cascata apenas quando não há dependências (texto do modal preservado).
  - **Verificado**: `npx tsc --noEmit` limpo; `npx next build` verde (61 páginas, mesmas rotas); smoke Node dos helpers puros OK; `npx eslint` sem achados nos arquivos novos/alterados (`ano-letivo-regras.ts`, `calendarios.ts`, `ano-letivo-encerramento-dialog.tsx`, `ano-letivo-exclusao-dialog.tsx`) e apenas baseline pré-existente (`any`/`set-state-in-effect`) em `TabCalendarios.tsx`. **Pendências de ambiente**: aplicar `patch_ano_letivo_regras.sql` via SQL Editor (T004) e executar QA manual dos cenários 3.1–3.12 de `specs/066-ano-letivo-regras/quickstart.md` (T012/T015), incluindo chamadas RPC diretas/concorrência, legado com 2 ativos, corrida de turma reaberta, 320 px/dark mode e auditoria; QA da proteção de exclusão (ano vazio, ano com cada tipo de vínculo, corrida e confirmação revalidada).
  - Notas: 1 migration (a aplicar); 0 novas deps npm; 0 novas rotas/recursos de permissão; 2 componentes novos + 1 módulo neutro; 0 alterações no Censo.

<!-- END:project-summary -->

<!-- SPECKIT START -->
Current plan: specs/069-relatorios-ajustes-campos/plan.md
Feature: Ajustes de Campos, Colunas e Agrupamento nos Relatórios Customizados
Spec: specs/069-relatorios-ajustes-campos/spec.md
Data model: specs/069-relatorios-ajustes-campos/data-model.md
Quickstart: specs/069-relatorios-ajustes-campos/quickstart.md
Contracts: specs/069-relatorios-ajustes-campos/contracts/
<!-- SPECKIT END -->
