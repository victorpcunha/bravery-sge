# Tasks: Gestão de Uniformes — Aba no Cadastro do Aluno e Entrega de Uniformes

**Input**: Design documents from `specs/053-gestao-uniformes/`

**Prerequisites**: [plan.md](./plan.md) (required), [spec.md](./spec.md) (required), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: A spec não solicita TDD e o projeto não possui suíte automatizada. Não há tasks de teste automatizado; a verificação é feita por `tsc`, eslint, `next build` e pelos cenários do [quickstart.md](./quickstart.md).

**Organization**: Tasks agrupadas por história de usuário (US1–US4), com fases de setup, fundação e polimento. Cada história entrega um incremento testável.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: pode rodar em paralelo (arquivos diferentes, sem dependência de task incompleta)
- **[Story]**: US1, US2, US3 ou US4
- Todos os caminhos são relativos à raiz do repositório

## Path Conventions

Projeto único Next.js: `src/`, `supabase-migrations/` e `specs/` na raiz.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Criar as duas migrations da feature (estrutura + seed de permissão).

- [X]  Criar `supabase-migrations/uniformes.sql` conforme [data-model.md](./data-model.md) § 3–4: adicionar `uniforme_camisa`/`uniforme_calca` TEXT nullable em `people` com CHECKs das listas oficiais; criar `academico_uniformes_entregas` (`id`, `school_id`, `ano_letivo_id`, `aluno_id`, `camisa_tamanho`, `camisa_quantidade`, `calca_tamanho`, `calca_quantidade`, `registrado_por`, `created_at`, `updated_at`) com FKs (`school_id`/`ano_letivo_id`/`aluno_id` ON DELETE CASCADE; `registrado_por` ON DELETE SET NULL), CHECKs de tamanho oficial, quantidades ≥ 0, ao menos uma peça e coerência tamanho ↔ quantidade, índices `idx_uniformes_entregas_escola_ano_aluno`/`idx_uniformes_entregas_aluno_ano`, trigger `academico_uniformes_entregas_updated_at` usando `update_updated_at_column()` e comments; não alterar nenhuma tabela/regra do Censo.
- [X]  [P] Criar `supabase-migrations/patch_recursos_uniformes.sql` com `INSERT INTO recursos (codigo, nome, modulo) VALUES ('gestao-academica.entrega-uniformes', 'Entrega de Uniformes', 'Gestão Acadêmica') ON CONFLICT (codigo) DO NOTHING;` sem auto-grant.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Constantes/validações compartilhadas e suporte a tamanhos padrão no cadastro de pessoas. Deve estar completo antes das histórias.

**⚠️ CRITICAL**: Nenhuma história pode começar antes desta fase.

- [X]  Criar `src/lib/uniformes.ts` (neutro, sem `'use server'`): `TAMANHOS_CAMISA` (2, 4, 6, 7, 10, 12, 14, PP, P, M, G, GG, EXG, 3G) e `TAMANHOS_CALCA` (2, 4, 6, 8, 10, 12, 14, 16, 34, 36, 38, 40, 42, 44, 46, 48); tipos `TamanhoCamisa`, `TamanhoCalca`, `EntradaEntregaUniforme`, `ResultadoValidacaoUniforme`, `GrupoTamanhoUniforme` e os tipos de resposta `AnoLetivoUniforme`, `TurmaUniforme`, `AlunoUniforme`, `EntregaUniforme` (importados pelas actions); constantes `RECURSO_ENTREGA_UNIFORMES = 'gestao-academica.entrega-uniformes'` e `MODULO_AUDITORIA_UNIFORMES = 'Uniformes'`; funções `tamanhoCamisaValido`, `tamanhoCalcaValido`, `validarEntregaUniforme` (inteiros ≥ 0, ao menos uma peça, tamanho obrigatório/oficial para quantidade > 0, tamanho presente com quantidade 0 também validado, mensagens do contrato), `normalizarEntregaUniforme` (zera tamanho de grupo com quantidade 0), `calcularTotaisUniformes` e mensagens de erro do domínio.
- [X]  Estender `src/lib/actions/people.ts`: adicionar `uniforme_camisa` e `uniforme_calca` ao tipo `Person`; em `createPerson` e `updatePerson`, validar os valores (quando presentes e não vazios) com `tamanhoCamisaValido`/`tamanhoCalcaValido` de `src/lib/uniformes.ts`, normalizar `''`/`undefined` para `null` e lançar `"Tamanho de Camisa inválido."`/`"Tamanho de Calça inválido."` se fora da lista; manter o `select('*')` anterior e o diff automático de auditoria de `updatePerson`.

**Checkpoint**: Fundação pronta — migrations criadas, listas/validações compartilhadas e `people` validando os tamanhos padrão.

---

## Phase 3: User Story 1 - Aba Uniformes no cadastro do aluno (Priority: P1) 🎯 MVP

**Goal**: Exibir a aba Uniformes somente para usuários do tipo Aluno, depois de Endereço, com pills de seleção única para Camisa e Calça, opcionais, persistidas, auditadas e fora do Censo Escolar.

**Independent Test**: Editar um aluno, marcar tipo Aluno, preencher os dois tamanhos, salvar/reabrir e conferir persistência/auditoria/Censo; repetir com usuário sem Aluno e confirmar que a aba não aparece; remover/readicionar Aluno e conferir preservação.

### Implementation for User Story 1

- [X]  [P] [US1] Criar `src/components/usuarios/uniformes-aluno-fields.tsx` (client component controlado com props `camisa`, `calca`, `onChangeCamisa`, `onChangeCalca`, `disabled?`): dois blocos ("Camisa" e "Calça") com `ClickablePill` de `TAMANHOS_CAMISA`/`TAMANHOS_CALCA` em `flex flex-wrap gap-2`, seleção única com clique na opção ativa desmarcando (`onChange*('')`), `aria-pressed` via `ClickablePill`, área de toque `className="min-h-[44px] sm:min-h-[36px]"`, rótulos/ids acessíveis, texto auxiliar "Tamanhos de uso interno para entrega de uniformes. Não são enviados ao Censo Escolar." e indicação de campos opcionais; layout responsivo sem rolagem horizontal.
- [X]  [US1] Integrar a aba em `src/app/(app)/gestao-usuarios/usuarios/PessoaForm.tsx`: adicionar `uniforme_camisa: ''` e `uniforme_calca: ''` em `defaultForm`; garantir que o loop de carga da edição copie os dois campos de `person`; adicionar `TabsTrigger value="uniformes"` logo após o trigger `endereco`, condicionado a `isAluno`; adicionar `TabsContent value="uniformes"` com `<UniformesAlunoFields ... disabled={saving} />` condicionado a `isAluno`; manter os valores no payload mesmo quando a aba estiver oculta (preservação ao remover/readicionar Aluno); se `activeTab === 'uniformes'` e `isAluno` ficar falso, voltar para `'identificacao'` em efeito; não criar permissão nova.
- [X]  [P] [US1] Auditar `src/lib/actions/censo-regras.ts`, `src/lib/actions/censo.ts` e demais arquivos `src/lib/actions/censo*.ts` para confirmar que `uniforme_camisa`/`uniforme_calca` não são lidos, serializados nem exportados (Registro 00, Situação Final, Registro 30, pré-visualizações/exportações); ajustar apenas se houver vazamento, sem alterar regras do Censo.

**Checkpoint**: US1 funcional e testável isoladamente — aba condicional, tamanhos persistidos/auditados e fora do Censo.

---

## Phase 4: User Story 2 - Tela Entrega de Uniformes: filtrar, visualizar totais e registrar entrega (Priority: P1)

**Goal**: Tela em Gestão Acadêmica no padrão de Alunos Matriculados com filtros (Unidade só Superadmin, Ano ativo padrão, Turma obrigatória, Aluno opcional), lista em sanfona (um expandido por vez) com totais por grupo, formulário de registro, atualização automática do tamanho padrão, histórico expansível e registro por ano letivo com auditoria.

**Independent Test**: Com ano ativo e turma selecionada, confirmar lista recolhida com totais, expandir aluno, conferir pré-preenchimento dos tamanhos, registrar entrega válida, confirmar soma sem sobrescrita, histórico com profissional/data/hora, atualização automática do cadastro do aluno (inclusive quando não havia tamanho) e isolamento ao trocar o ano letivo.

### Implementation for User Story 2

- [X]  [US2] Criar `src/lib/actions/uniformes.ts` (`'use server'`) com helpers/constantes de permissão/escopo (`validarPermissaoLeitura`, `carregarEscolaNoEscopo` via `validarEscolaDaPessoa`, `buscarTodasAsPaginas` com `.range()` em blocos de 1.000) e as actions de leitura do contrato [uniformes-actions.md](./contracts/uniformes-actions.md): `listarAnosLetivosUniformes(schoolId, pessoaId)` (anos da escola ordenados por descrição desc), `listarTurmasUniformes(schoolId, anoLetivoId, pessoaId)` (valida ano da escola; turmas ativas ordenadas por nome), `listarAlunosUniformes({ schoolId, anoLetivoId, turmaId, pessoaId })` (valida turma da escola/ano; matrículas de todas as situações; dedupe por aluno preferindo `Ativo` e maior `data_matricula`; `people` em lotes de 500 com `id, nome_completo, cpf, uniforme_camisa, uniforme_calca`; entregas paginadas e soma `camisaTotal`/`calcaTotal`; ordenação pt-BR) e `listarEntregasAluno({ schoolId, anoLetivoId, alunoId, pessoaId })` (histórico `created_at DESC, id DESC`, nome do profissional via `people` com fallback "Profissional não informado"); erros conforme contrato.
- [X]  [US2] Na mesma `src/lib/actions/uniformes.ts`, adicionar `validarPermissaoEscrita`/`validarPermissaoTamanho` (visualizar + criar OU editar), `sincronizarTamanhoPadrao` (lê aluno de `people`, valida escola/valores, atualiza somente campos alterados e audita `modulo: 'Uniformes'`, `entidade: 'people'`, `acao: 'editar'`, snapshots `{ uniforme_camisa, uniforme_calca }`, `registro_nome = nome_completo`), `atualizarTamanhoUniformeAluno({ schoolId, alunoId, grupo, tamanho, pessoaId })` (permite `null`; retorna tamanhos atuais sem gravar se igual) e `registrarEntregaUniforme(input)` (permissão `criar`; valida escola/ano/turma/aluno com matrícula na turma/ano; `validarEntregaUniforme`; sincroniza tamanhos padrão informados; grava registro normalizado com `registrado_por = pessoaId`; audita `acao: 'criar'` em `academico_uniformes_entregas` com snapshot completo e `registro_nome` do aluno; retorna `EntregaUniforme` com nome do profissional); nunca sobrescrever registros anteriores.
- [X]  [P] [US2] Criar `src/components/uniformes/filtro-aluno-uniformes.tsx` (client): combobox `Popover` + `Command` no padrão de `src/components/acompanhamento-frequencias/filtro-aluno.tsx`, props `alunos: AlunoUniforme[]`, `value`, `onChange`, `disabled?`; busca local por nome (normalizada, sem acento quando aplicável), exibe nome e CPF/nº de chamada opcional; opção "Todos os alunos" e botão `X` com `aria-label="Limpar aluno selecionado"`; placeholder "Todos os alunos" quando vazio; estado "Nenhum aluno encontrado"; altura/área de toque adequada (`h-9`/≥44 px no mobile); `role="combobox"`, `aria-expanded`.
- [X]  [P] [US2] Criar `src/components/uniformes/entrega-uniformes-filtros.tsx` (client): `PageSection variant="compact" title="Filtros"` em grid `grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`; props `isSuperAdmin`, `schools`, `escolaId`, `onEscolaChange`, `anos`, `anoId`, `onAnoChange`, `turmas`, `turmaId`, `onTurmaChange`, `alunos`, `alunoId`, `onAlunoChange`, `disabled?`; renderizar `Select` "Unidade Escolar" somente para superadmin, "Ano Letivo" obrigatório sem opção "todos" (placeholder "Selecione o ano letivo"), "Turma" obrigatório (desabilitado sem escola/ano; placeholder "Selecione a turma"), "Aluno" com `FiltroAlunoUniformes` (desabilitado sem turma); `aria-label` nos Selects e labels visíveis.
- [X]  [P] [US2] Criar `src/components/uniformes/entrega-uniforme-form.tsx` (client, reutilizado no registro e na edição): props para valores (`camisaTamanho`, `camisaQuantidade`, `calcaTamanho`, `calcaQuantidade`), callbacks de alteração, `onTamanhoChange(grupo, tamanho)`, `onQuantidadeChange(grupo, valor)`, `disabled?`, `errors?`, `idPrefix`; renderizar grupos "Camisa" e "Calça" com pills de `TAMANHOS_CAMISA`/`TAMANHOS_CALCA` (single-select sem limpar no clique repetido, `aria-pressed`, toque ≥44 px no mobile) e `Input type="number" min={0} step={1} inputMode="numeric"` com `Label` associada por `htmlFor`/`id`; quantidade inicial "0"; mensagens de erro inline com `role="alert"`; layout empilhado no mobile, sem overflow horizontal; não executar actions diretamente (recebe callbacks).
- [X]  [P] [US2] Criar `src/components/uniformes/historico-entregas.tsx` (client): seção expansível dentro do item expandido com botão `Button variant="ghost"` "Histórico de entregas (N)", chevron e `aria-expanded`/`aria-controls`, painel `role="region"` `aria-label="Histórico de entregas"`, iniciando recolhido; props `entregas: EntregaUniforme[]`, `loading`, `erro`, `onTentarNovamente?`, `podeEditar?`, `podeExcluir?`, `onEditar?(entrega)`, `onExcluir?(entrega)` (na US2 apenas exibição; ações opcionais ficam ocultas quando não fornecidas); estados skeleton, erro com "Tentar novamente" e vazio "Nenhuma entrega registrada neste ano letivo."; cada registro em cartão/linha flexível com data `dd/mm/aaaa`, hora `HH:mm`, profissional (`registradoPorNome` ou fallback), resumo "Camisa: {qtd} · Tam. {tamanho}" e/ou "Calça: ..." apenas para grupos com quantidade > 0; `flex-wrap`, sem tabela com largura mínima.
- [X]  [US2] Criar `src/components/uniformes/card-alunos-uniformes.tsx` (client): `Accordion type="single" collapsible` (um único aluno expandido, todos recolhidos ao abrir), gatilho `AccordionTrigger` com nome do aluno + totais sempre visíveis `Camisa: {camisaTotal}` e `Calça: {calcaTotal}` (`tabular-nums`, quebra de linha no mobile, toque ≥44 px), conteúdo com `EntregaUniformeForm`, `HistoricoEntregas` e botão "Registrar entrega" ao final; props `schoolId`, `anoLetivoId`, `turmaId`, `pessoaId`, `alunosFiltrados`, `pode`, `onRecarregar`, e estado/refresh; ao expandir carregar histórico com `listarEntregasAluno` (cache por aluno, invalidado após mutação); rascunho de quantidades/tamanhos por aluno expandido inicializado com `0` e tamanhos padrão do aluno; alteração de pill chama `atualizarTamanhoUniformeAluno` via `criarFilaSalvamento` (chave `${alunoId}:${grupo}`, 1 em voo, última vence, atualização otimista do aluno na lista, rollback + `toast.error` em falha); clique em "Registrar entrega" valida com `validarEntregaUniforme`, exibe erros inline/toast, chama `registrarEntregaUniforme` (oculto/desabilitado sem `pode.criar`), em sucesso exibe `toast.success('Entrega registrada com sucesso.')`, recarrega lista (`onRecarregar`), recarrega histórico, zera quantidades, restaura tamanhos padrão e mantém aluno expandido; botão com estado "Registrando..." durante save; estados de lista vazia/erro/skeleton vindos de props.
- [X]  [US2] Criar `src/components/uniformes/entrega-uniformes-page-client.tsx` (client): `useAuth()`/`usePermissoes(schoolId || '')`; `pessoaId = pessoaPerm || pessoaAuth`; guarda sem permissão → `EmptyState` `ShieldAlert` "Sem permissão" (sem chamar actions de dados); estado `escolaId`/`escolaOperacional` (superadmin usa seleção ou única escola; usuário comum usa `schoolId`), anos carregados com `listarAnosLetivosUniformes` (pré-seleciona `status === 'ativo'`, sem ativo mantém vazio), turmas com `listarTurmasUniformes`; resets: escola→limpa ano/turma/aluno, ano→limpa turma/aluno, turma→limpa aluno se não existir na lista; `useListagem<AlunoUniforme>` com `habilitado = Boolean(escolaOperacional && anoId && turmaId && pessoaId)` e `chave = `${escolaOperacional}|${anoId}|${turmaId}``; filtro local por `alunoId`; renderizar `PageHeader` (ícone `Shirt`, título "Entrega de Uniformes", descrição "Registre e acompanhe as entregas de uniformes dos alunos"), `EntregaUniformesFiltros` e `PageSection variant="flush" title="Alunos"` com estados: sem unidade (superadmin) "Selecione a unidade escolar", sem ano/turma "Selecione o ano letivo e a turma", loading skeleton, erro com "Tentar novamente", turma sem alunos "A turma não possui alunos", filtro sem aluno "Nenhum aluno encontrado" + "Limpar filtro"; passar `key` da chave para o card resetar expanded/históricos/rascunhos; `pode.criar/editar/excluir` via `pode.*(RECURSO_ENTREGA_UNIFORMES)`.
- [X]  [US2] Criar `src/app/(app)/gestao-academica/entrega-uniformes/page.tsx` (client): ler `schoolId` de `useAuth()` e renderizar `<PageContainer maxWidth="dashboard">` + `<EntregaUniformesPageClient schoolId={schoolId} />`.
- [X]  [P] [US2] Atualizar `src/lib/navegacao.tsx`: incluir `'gestao-academica.entrega-uniformes'` no `acesso.recursos` (anyOf) do módulo Gestão Acadêmica e adicionar item de submenu "Entrega de Uniformes" com `module: TAB_MODULES['entrega-uniformes']`, `href: '/gestao-academica/entrega-uniformes'`, `acesso: { tipo: 'anyOf', recursos: ['gestao-academica.entrega-uniformes'] }` (ícone `Shirt` importado de `lucide-react`).
- [X]  [P] [US2] Atualizar `src/lib/tab-routes.tsx`: importar `EntregaUniformesPage` de `@/app/(app)/gestao-academica/entrega-uniformes/page`, adicionar `'entrega-uniformes': 'entrega-uniformes'` em `TAB_MODULES`, entrada `{ title: 'Entrega de Uniformes', icon: Shirt }` em `MODULES` e rota `{ module: TAB_MODULES['entrega-uniformes'], match: exact('/gestao-academica/entrega-uniformes'), Component: EntregaUniformesPage }`.

**Checkpoint**: US2 funcional e testável isoladamente (filtros, sanfona, registro, tamanho automático, histórico, ano letivo); `route-access` deriva a regra do manifesto.

---

## Phase 5: User Story 3 - Histórico expansível, edição e exclusão com permissão e auditoria (Priority: P2)

**Goal**: Permitir editar e excluir entregas apenas para perfis com as permissões correspondentes, com validação igual ao registro, recálculo de totais, confirmação de exclusão e auditoria com valor anterior/novo, profissional e data/hora.

**Independent Test**: Com operador completo, editar uma entrega (quantidades/tamanhos) e conferir total, histórico, atualização de padrão e auditoria; excluir outra com confirmação e conferir total/auditoria; repetir com operador sem `editar`/`excluir` e confirmar que ações não aparecem e chamadas diretas são recusadas.

### Implementation for User Story 3

- [X]  [US3] Adicionar `editarEntregaUniforme(input)` e `excluirEntregaUniforme(input)` em `src/lib/actions/uniformes.ts` conforme [uniformes-actions.md](./contracts/uniformes-actions.md) § 7–8: permissões `editar`/`excluir` + `validarEscolaDaPessoa`; buscar entrega por `id` e `school_id` (erro "Entrega não encontrada."); na edição validar com `validarEntregaUniforme`, sincronizar tamanhos padrão via `sincronizarTamanhoPadrao`, atualizar somente quantidades/tamanhos normalizados preservando `school_id`, `ano_letivo_id`, `aluno_id`, `registrado_por` e `created_at`, auditar `acao: 'editar'` com snapshots anterior/novo (diff automático) e retornar `EntregaUniforme`; na exclusão capturar snapshot anterior, deletar a linha e auditar `acao: 'excluir'` com `dados_anteriores` e `dados_novos: null`, sem reverter o tamanho padrão.
- [X]  [P] [US3] Criar `src/components/uniformes/editar-entrega-dialog.tsx` (client): `Dialog` (`DialogContent` `p-0 gap-0 flex flex-col max-h-[90vh]`, `DialogHeader` com título "Editar entrega" e descrição com aluno/data/hora), corpo rolável reutilizando `EntregaUniformeForm` pré-preenchido com quantidades/tamanhos do registro, alteração de tamanho usando a mesma fila/ação de atualização automática (permitida com `criar` ou `editar`), footer sticky com "Cancelar" e "Salvar alterações" (desabilitado/"Salvando..." durante save); validação com `validarEntregaUniforme` e erros inline/toast; props `open`, `onOpenChange`, `entrega`, `schoolId`, `alunoId`, `pode`, `pessoaId`, `onSalvo`/`onTamanhosAtualizados` (ou callbacks equivalentes) e chamada a `editarEntregaUniforme`/`atualizarTamanhoUniformeAluno`.
- [X]  [US3] Estender `src/components/uniformes/historico-entregas.tsx`: quando `podeEditar` exibir botão Editar (`Pencil`, `Button variant="ghost" size="icon-sm"`, `aria-label="Editar entrega de {data}"`) e quando `podeExcluir` exibir botão Excluir (`Trash2`, `text-destructive`, `aria-label="Excluir entrega de {data}"`); ocultar ações quando a permissão for falsa; integrar `ConfirmDialog` destrutivo para exclusão (título "Excluir entrega", descrição com aluno/data/hora e resumo das peças, confirmação "Excluir"/cancelamento "Cancelar"); layout flexível com ações à direita em telas maiores e abaixo no mobile; props de callbacks `onEditar`/`onConfirmarExclusao` e estado de exclusão em andamento.
- [X]  [US3] Integrar edição/exclusão em `src/components/uniformes/card-alunos-uniformes.tsx` e `src/components/uniformes/entrega-uniformes-page-client.tsx`: passar `pode.editar`/`pode.excluir` e `pessoaId`/handlers; abrir `EditarEntregaDialog` a partir de `HistoricoEntregas`; ao salvar exibir `toast.success('Entrega atualizada com sucesso.')`, fechar diálogo, recarregar lista (totais/tamanhos) e histórico do aluno expandido; ao confirmar exclusão chamar `excluirEntregaUniforme`, exibir `toast.success('Entrega excluída com sucesso.')` ou `toast.error`, recarregar lista e histórico; manter aluno expandido; sem permissão, não renderizar ações e não expor chamadas no cliente.

**Checkpoint**: US3 funcional e testável isoladamente, com permissões granulares e auditoria completa.

---

## Phase 6: User Story 4 - Responsividade e acessibilidade das duas telas (Priority: P3)

**Goal**: Garantir que a aba Uniformes e a tela Entrega de Uniformes funcionem de celulares pequenos a telas maiores, sem rolagem horizontal e com operação por teclado/tecnologias assistivas.

**Independent Test**: Percorrer os dois fluxos em 320, 375, 768, 1024, 1366 e 1440 px, conferindo ausência de rolagem horizontal, acesso a todas as opções de tamanho, expansão da sanfona/histórico, ações de registrar/editar/excluir e navegação por teclado.

### Implementation for User Story 4

- [X]  [P] [US4] Passagem responsiva na aba Uniformes em `src/components/usuarios/uniformes-aluno-fields.tsx` e `src/app/(app)/gestao-usuarios/usuarios/PessoaForm.tsx`: pills quebrando linha sem corte, grupos empilhados/2 colunas conforme largura, área de toque ≥ 44 px no celular, textos sem overflow e aba acessível na lista horizontal de abas sem rolagem da página.
- [X]  [P] [US4] Passagem responsiva na tela em `src/components/uniformes/entrega-uniformes-filtros.tsx`, `src/components/uniformes/filtro-aluno-uniformes.tsx`, `src/components/uniformes/entrega-uniforme-form.tsx`, `src/components/uniformes/card-alunos-uniformes.tsx`, `src/components/uniformes/historico-entregas.tsx`, `src/components/uniformes/editar-entrega-dialog.tsx` e `src/components/uniformes/entrega-uniformes-page-client.tsx`: filtros em 1/2/4 colunas, gatilho da sanfona com nome + totais visíveis no recolhido, formulário em 1 coluna no mobile, histórico em cartões/linhas com `flex-wrap`, ações acessíveis e diálogo ocupando a largura disponível, sem rolagem horizontal em 320–1440 px e sem perder campos/ações.
- [X]  [US4] Passagem de acessibilidade nas duas telas (`src/components/usuarios/uniformes-aluno-fields.tsx`, `src/app/(app)/gestao-usuarios/usuarios/PessoaForm.tsx`, `src/components/uniformes/entrega-uniformes-filtros.tsx`, `src/components/uniformes/filtro-aluno-uniformes.tsx`, `src/components/uniformes/entrega-uniforme-form.tsx`, `src/components/uniformes/card-alunos-uniformes.tsx`, `src/components/uniformes/historico-entregas.tsx`, `src/components/uniformes/editar-entrega-dialog.tsx`): `aria-label` nos Selects, `Label`/`htmlFor` nos inputs de quantidade, `aria-pressed` nas pills, `aria-expanded`/`aria-controls` no histórico e sanfona, `role="alert"` nas mensagens de validação, foco visível, operação completa por Tab/Shift+Tab/Enter/Espaço/Escape, áreas de toque ≥ 44 px no celular e estados selecionado/expandido comunicados.

**Checkpoint**: US4 verificada — as duas telas funcionam em todos os breakpoints e por teclado/leitor de tela sem perda de informação.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Verificação estática, build, quickstart end-to-end, documentação do contexto e revisão final.

- [X]  [P] Rodar `npx tsc --noEmit` e corrigir erros de tipos nos arquivos novos/alterados (`src/lib/uniformes.ts`, `src/lib/actions/uniformes.ts`, `src/lib/actions/people.ts`, `src/components/uniformes/`, `src/components/usuarios/uniformes-aluno-fields.tsx`, `src/app/(app)/gestao-usuarios/usuarios/PessoaForm.tsx`, `src/app/(app)/gestao-academica/entrega-uniformes/page.tsx`, `src/lib/navegacao.tsx`, `src/lib/tab-routes.tsx`).
- [X]  [P] Rodar `npx eslint` nos mesmos caminhos de T026 e corrigir apenas os achados novos (não regredir o baseline pré-existente do projeto).
- [X]  [P] Rodar `npx next build` e confirmar as rotas existentes + a nova rota `/gestao-academica/entrega-uniformes` definida em `src/app/(app)/gestao-academica/entrega-uniformes/page.tsx`.
- [ ] T029 Executar os cenários 4.1–4.9 do [quickstart.md](./quickstart.md) (`specs/053-gestao-uniformes/quickstart.md`), incluindo migrations/consultas SQL, permissões, edição/exclusão, auditoria, isolamento anual, regressão do Censo e responsividade; registrar resultados e pendências de ambiente.
- [X]  [P] Atualizar `AGENTS.md` (bloco `<!-- BEGIN:project-summary -->`) com a feature 053: 2 migrations a aplicar via SQL Editor, 0 novas deps npm, colunas em `people` + tabela `academico_uniformes_entregas`, 8 actions, recurso `gestao-academica.entrega-uniformes`, aba após Endereço, tela em Gestão Acadêmica, auditoria em `Uniformes`/`Usuários`, resultados de `tsc`/`eslint`/`next build` e pendências.
- [X]  Revisar `git diff` com foco em `supabase-migrations/uniformes.sql`, `supabase-migrations/patch_recursos_uniformes.sql`, `src/lib/uniformes.ts`, `src/lib/actions/uniformes.ts`, `src/lib/actions/people.ts`, `src/components/uniformes/`, `src/components/usuarios/uniformes-aluno-fields.tsx`, `src/app/(app)/gestao-academica/entrega-uniformes/`, `src/lib/navegacao.tsx` e `src/lib/tab-routes.tsx`: confirmar 0 alterações no Censo, 0 hex hardcoded, 0 novas dependências npm, 0 escritas fora de `people`/`academico_uniformes_entregas`, permissões e escopo de escola em todas as actions, e ações editar/excluir ocultas sem permissão.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sem dependências.
- **Foundational (Phase 2)**: depende da Setup — **bloqueia todas as histórias**. T004 depende de T003.
- **US1 (Phase 3, P1)**: depende de T003/T004; T006 depende de T005; T007 é independente.
- **US2 (Phase 4, P1)**: depende de T003/T004; T009 depende de T008 (mesmo arquivo); T010–T013 são paralelos entre si e consumem T003/T008; T014 depende de T009–T013; T015 depende de T014; T016 depende de T015; T017/T018 dependem da rota/page existir (T016 para o import de `tab-routes`).
- **US3 (Phase 5, P2)**: depende de US2 (T008/T009/T014/T015); T020 pode rodar em paralelo com T019 (arquivos distintos); T021 depende de T020; T022 depende de T019/T021.
- **US4 (Phase 6, P3)**: T023/T024 podem rodar em paralelo após US1/US2/US3; T025 depende de T023/T024.
- **Polish (Phase 7)**: depende de todas as histórias; T029 depende de T026–T028; T030 pode rodar em paralelo; T031 ao final.

### User Story Dependencies

- **US1 (P1)**: independente após a fundação; entrega o MVP da aba Uniformes.
- **US2 (P1)**: independente após a fundação; reutiliza os helpers de `uniformes.ts`/`people.ts`, mas não depende da UI da US1.
- **US3 (P2)**: depende da tela/lista/histórico da US2 e das actions de US2; adiciona edição/exclusão.
- **US4 (P3)**: depende das duas telas implementadas (US1–US3) para a passagem responsiva/acessível.

### Within Each User Story

- Helper neutro antes de actions que o consomem.
- Actions antes dos componentes/integração que as chamam.
- Componentes de UI antes da integração no page client.
- Estados de erro/vazio/carregamento e acessibilidade junto da integração.
- Verificação estática e manual no polimento.

### Parallel Opportunities

- Fase 1: T001 e T002 em paralelo.
- US1: T005 e T007 podem rodar em paralelo (arquivos distintos); T006 depende de T005 e T004.
- US2: T010, T011, T012 e T013 em paralelo após T008/T009; T017 e T018 em paralelo após T016 (arquivos distintos).
- US3: T019 e T020 podem rodar em paralelo.
- US4: T023 e T024 em paralelo.
- Polish: T026, T027, T028 e T030 em paralelo; T029 e T031 após as verificações.

---

## Parallel Example: User Story 2

```text
Task: "Create src/components/uniformes/filtro-aluno-uniformes.tsx"
Task: "Create src/components/uniformes/entrega-uniformes-filtros.tsx"
Task: "Create src/components/uniformes/entrega-uniforme-form.tsx"
Task: "Create src/components/uniformes/historico-entregas.tsx"

Task: "Update src/lib/navegacao.tsx"
Task: "Update src/lib/tab-routes.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup (migrations criadas; aplicar via SQL Editor no ambiente).
2. Complete Phase 2: Foundational (`src/lib/uniformes.ts` + validação em `people.ts`).
3. Complete Phase 3: User Story 1 (aba Uniformes no cadastro de usuário).
4. **STOP and VALIDATE**: executar cenários 4.1–4.2 do quickstart e confirmar persistência, auditoria e Censo intacto.

### Incremental Delivery

1. US1 (P1) → aba Uniformes funcional e auditada.
2. US2 (P1) → tela Entrega de Uniformes com filtros, sanfona, totais, registro, atualização automática de tamanho e histórico.
3. US3 (P2) → edição/exclusão com permissões, confirmação e auditoria.
4. US4 (P3) → responsividade e acessibilidade completas.
5. Polish → `tsc`, `eslint`, `next build`, quickstart, atualização do `AGENTS.md` e revisão do diff.

### Notes

- Sem tasks de teste automatizado: o projeto não possui suíte; a validação usa `tsc`, eslint, `next build` e quickstart.
- Migrations são aplicadas manualmente via SQL Editor (sem CLI Supabase).
- Nenhuma dependência npm nova; nenhuma alteração no Censo Escolar.
- O estado das tasks deve ser atualizado para `[X]` conforme a implementação avançar.
