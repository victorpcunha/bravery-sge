# Tasks: Cópia de Turmas entre Anos Letivos

**Input**: Design documents from `/specs/063-copia-turmas/`

**Prerequisites**: [plan.md](./plan.md) (required), [spec.md](./spec.md) (required), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: A spec não solicita TDD e o projeto não possui suíte automatizada. Não há tasks de teste automatizado; a verificação é feita por `npx tsc --noEmit`, `npx eslint`, `npx next build`, smoke dos helpers puros e pelos cenários do [quickstart.md](./quickstart.md).

**Organization**: Tasks agrupadas por história de usuário (US1–US5), com fases de setup, fundação e polimento. Cada história entrega um incremento testável.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: pode rodar em paralelo (arquivos diferentes, sem dependência de task incompleta)
- **[Story]**: US1, US2, US3, US4 ou US5
- Todos os caminhos são relativos à raiz do repositório

## Path Conventions

Projeto único Next.js: `src/`, `supabase-migrations/` e `specs/` na raiz.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Criar e aplicar a única migration da feature (rastreabilidade da cópia e bloqueio de duplicidade por origem/ano).

- [X] T001 Criar `supabase-migrations/turmas_copia.sql` (idempotente) conforme [data-model.md](./data-model.md) §2: `ALTER TABLE turmas ADD COLUMN IF NOT EXISTS turma_origem_id UUID REFERENCES turmas(id) ON DELETE SET NULL;`; `CREATE UNIQUE INDEX IF NOT EXISTS uq_turmas_origem_ano_letivo ON turmas (turma_origem_id, ano_letivo_id) WHERE turma_origem_id IS NOT NULL;`; `COMMENT ON COLUMN turmas.turma_origem_id` explicando que é a turma de origem das cópias (spec 063) e nulo para turmas manuais/origem excluída. Não criar tabelas, não semear permissões, não alterar o Censo.
- [ ] T002 Aplicar `supabase-migrations/turmas_copia.sql` no SQL Editor do Supabase (ação de ambiente, sem CLI) e validar com o SQL de `specs/063-copia-turmas/quickstart.md` §2.1: coluna `turma_origem_id` (`uuid`, nullable) e índice único parcial `uq_turmas_origem_ano_letivo` presentes.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Módulo neutro com tipos, constantes, textos canônicos e helpers puros usados por todas as actions e componentes.

**⚠️ CRITICAL**: Nenhuma história pode começar antes desta fase.

- [X] T003 Criar `src/lib/turmas-copia.ts` (neutro, sem `'use server'` e sem Supabase) conforme [contracts/actions-copia-turmas.md](./contracts/actions-copia-turmas.md) §1: constantes `RECURSO_TURMAS = 'gestao-turmas.turmas'`, `MODULO_AUDITORIA_TURMAS = 'Turmas'`, `MENSAGEM_INFORMATIVO_MATRICULAS` (texto exato da spec), `MENSAGEM_PREREQUISITO_COPIA` e `MENSAGEM_SELECIONAR_UNIDADE`; tipos `AnoLetivoCopia`, `PreRequisitosCopiaTurmas`, `TurmaCopiaLista`, `CopiarTurmasInput`, `MotivoNaoCopiaTurma`, `MotivoDisciplinaNaoCopiada`, `TurmaCopiada`, `TurmaNaoCopiada`, `DisciplinaNaoCopiada`, `ResultadoCopiaTurmas`; helpers `montarPerguntaConfirmacao(quantidade, anoLetivoAtivo)` (texto exato `Deseja continuar com a cópia de X turmas para o ano letivo [ano ativo]?`), `normalizarNomeTurma(nome)` (`trim` + `toLocaleLowerCase('pt-BR')`, sem colapsar espaços internos), `vincularAtivoNaData(link, dataEncerramentoAnoOrigem)` (`data_inicio <= D && (data_encerramento == null || data_encerramento >= D)`), `rotuloMotivoNaoCopia(motivo)` e `rotuloMotivoDisciplina(motivo)` com os rótulos do data-model §3.7.

**Checkpoint**: Fundação pronta — migration criada/aplicada e módulo neutro disponível para actions e UI.

---

## Phase 3: User Story 1 - Iniciar a cópia pela tela de Turmas com verificação de pré-requisitos (Priority: P1) 🎯 MVP

**Goal**: Exibir o botão "Copiar Turmas" ao lado de "Nova Turma"; ao clicar, verificar se a escola tem ao menos um ano letivo encerrado e um ativo; exibir alerta de pré-requisito (sem abrir o modal) ou alerta com "Continuar" que abre o modal de Cópia de Turmas.

**Independent Test**: Com usuário autorizado, abrir Turmas e conferir o botão ao lado de Nova Turma; clicar em cenários sem ano encerrado/ativo (alertas e modal não abre) e com ambos (alerta com Continuar; Continuar abre o modal; Cancelar não abre). Cenários 3.1 e 3.2 do [quickstart.md](./quickstart.md).

### Implementation for User Story 1

- [X] T004 [P] [US1] Criar `src/lib/actions/turmas-copia.ts` (`'use server'`) com o helper interno `validarAcessoCopia(pessoaId, schoolId)` conforme [contracts/actions-copia-turmas.md](./contracts/actions-copia-turmas.md) §2 (`pessoaId` obrigatório → `'Acesso negado: permissão insuficiente'`; `validarPermissaoServer(pessoaId, 'gestao-turmas.turmas', 'criar')`; `schoolId` obrigatório → `MENSAGEM_SELECIONAR_UNIDADE`; `validarEscolaDaPessoa(pessoaId, schoolId)`) e a action `verificarPreRequisitosCopiaTurmas(schoolId, pessoaId)` per contract §3: consultar `academico_anos_letivos` da escola com `status IN ('encerrado','ativo')` ordenado por `descricao DESC`, montar `anosEncerrados` (campos `id`, `descricao`, `dataInicio`, `dataTermino`), `anoAtivo` (primeiro `status='ativo'` ou `null`) e `podeCopiar = anosEncerrados.length > 0 && anoAtivo !== null`; não lançar erro por ausência de anos; não gerar auditoria.
- [X] T005 [P] [US1] Criar `src/components/turmas/copia-turmas-dialog.tsx` (client) como esqueleto controlado do modal (`open`, `onOpenChange`, `anoAtivo`, `onCancelar`): `DialogContent` com `max-w-3xl max-h-[90vh] flex flex-col p-0 gap-0` (padrão do modal de Nova Turma), `DialogHeader` `shrink-0 px-6 pt-6 pb-0` com `DialogTitle` "Copiar Turmas" (`font-display text-[20px] font-semibold`) e `DialogDescription`; corpo `flex-1 overflow-y-auto px-6 py-4` com conteúdo mínimo provisório (a configuração completa é implementada em T010); rodapé `shrink-0 border-t border-border px-6 py-3 bg-muted/30 flex flex-col-reverse sm:flex-row sm:justify-end gap-2` com "Cancelar" (`outline`, chama `onCancelar`) e "Copiar Turmas" (`default`, `disabled`); usar somente tokens oficiais e componentes shadcn.
- [X] T006 [US1] Criar `src/components/turmas/copia-turmas-button.tsx` (client) com props `{ schoolId, pessoaId, onCompleted }` conforme [contracts/ui-copia-turmas.md](./contracts/ui-copia-turmas.md) §2.1: botão "Copiar Turmas" (`variant="outline" size="sm"`, ícone `Copy`), estado de verificação (`disabled` + `Loader2`); ao clicar chamar `verificarPreRequisitosCopiaTurmas(schoolId, pessoaId)` (sem `schoolId`/`pessoaId` → alerta com `MENSAGEM_SELECIONAR_UNIDADE`; erro de permissão/sessão → `toast.error(e.message)`); `podeCopiar === false` → alerta informativo (`Dialog`/`AlertDialog`) com título "Não é possível copiar turmas", texto `MENSAGEM_PREREQUISITO_COPIA`, botão "Entendi" e **sem** abrir o modal; `podeCopiar === true` → alerta informativo com "Cancelar" (fecha sem abrir o modal) e "Continuar" (abre `CopiaTurmasDialog` passando `anosEncerrados` e `anoAtivo` já obtidos); gerenciar estados do fluxo (`ocioso`, `verificando`, `alerta_prerequisito`, `alerta_continuar`, `modal`) e reset ao fechar.
- [X] T007 [US1] Integrar `CopiaTurmasButton` em `src/app/(app)/gestao-turmas/turmas/page.tsx`: renderizá-lo ao lado de "Nova Turma" nas `actions` da `PageSection` de listagem (grupo `flex flex-wrap items-center justify-end gap-2` com o indicador de refresh existente) e no estado vazio (`EmptyState.action` em `div className="flex flex-col sm:flex-row items-center justify-center gap-2"`), mantendo "Nova Turma" como ação primária; passar `schoolId={effectiveSchoolId}`, `pessoaId` e `onCompleted={() => void recarregar()}`. (O condicionamento por permissão e o tratamento de visão agregada do Superadmin são adicionados em T018/T019.)

**Checkpoint**: US1 funcional e testável isoladamente — botão ao lado de Nova Turma, alertas de pré-requisito/continuar e abertura do modal (shell).

---

## Phase 4: User Story 2 - Configurar a cópia no modal: origem, destino, opções e turmas (Priority: P1)

**Goal**: Preencher o modal no padrão de Nova Turma com card Identificação (ano encerrado em select único; próximo ano ativo bloqueado), card Opções (pills independentes e alternáveis), informativo obrigatório em destaque e card Turmas (lista do ano encerrado, total dinâmico, Remover sem alterar a origem, restaurar, estados vazios/carga/erro) e rodapé Cancelar/Copiar Turmas.

**Independent Test**: Abrir o modal e conferir o select de anos encerrados (somente encerrados, mais recente pré-selecionado), o próximo ano ativo bloqueado, as duas pills independentes, o informativo exato, a lista com todas as turmas do ano encerrado, o total e a remoção sem alterar a origem, troca de ano recarregando a lista, estados vazios e botão Copiar Turmas desabilitado sem turmas; Cancelar fecha sem alterações. Cenários 3.3 e 3.4 do [quickstart.md](./quickstart.md). (A confirmação em si é entregue em T013.)

### Implementation for User Story 2

- [X] T008 [US2] Adicionar em `src/lib/actions/turmas-copia.ts` a action `listarTurmasCopia(schoolId, anoLetivoOrigemId, pessoaId)` per [contracts/actions-copia-turmas.md](./contracts/actions-copia-turmas.md) §4: chamar `validarAcessoCopia`; validar o ano de origem em `academico_anos_letivos` (inexistente/outra escola → `'Ano letivo de origem inválido para esta escola.'`; `status !== 'encerrado'` → `'Selecione um ano letivo encerrado para copiar as turmas.'`); consultar `turmas` filtrando `school_id` e `ano_letivo_id = anoLetivoOrigemId` com `id, nome, ativo, fechada, turnos, tipos_turma, academico_etapas_ensino(etapa_nome)`, ordenado por `nome`, paginando com `.range()` em blocos de 1.000 se necessário; mapear para `TurmaCopiaLista[]` (`etapaNome`, `turnos` extraídos de `turnos[].turno`, `tiposTurma`, `ativo`, `fechada`), incluindo turmas ativas/inativas/fechadas; não gerar auditoria.
- [X] T009 [P] [US2] Criar `src/components/turmas/copia-turmas-turmas-card.tsx` (client, apresentacional) conforme [contracts/ui-copia-turmas.md](./contracts/ui-copia-turmas.md) §2.2 item 4, com props `{ turmas, carregando, erro, removidas, onRemover, onRestaurar, onTentarNovamente }`: card com título "Turmas" e contador `Total: N turma(s) a copiar` (`tabular-nums`, `aria-live="polite"`), botão "Restaurar lista" (`variant="ghost" size="sm"`) quando houver removidas; skeleton (`h-10 bg-muted rounded-lg animate-pulse` × 3) durante carga; erro com `role="alert"` e botão "Tentar novamente"; `EmptyState` distinto para ano sem turmas e para todas removidas; lista `<ul className="divide-y divide-border rounded-md border border-border">` com itens `flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between` exibindo nome (`text-[15px] font-semibold break-words`), metadados (etapa, turnos, tipos) em `flex flex-wrap` e botão "Remover" (`variant="ghost"`, ícone `Trash2`, `text-destructive`, `aria-label="Remover {nome} da cópia"`, `min-h-[44px] sm:min-h-[36px]`); somente tokens oficiais, sem tabelas/rolagem horizontal.
- [X] T010 [US2] Estender `src/components/turmas/copia-turmas-dialog.tsx` para o modal completo de configuração conforme [contracts/ui-copia-turmas.md](./contracts/ui-copia-turmas.md) §2.2, recebendo `open`, `onOpenChange`, `anosEncerrados`, `anoAtivo`, `anoOrigemId`, `onAnoOrigemChange`, `copiarDisciplinas`, `onToggleDisciplinas`, `copiarProfissionais`, `onToggleProfissionais`, `turmas`, `carregandoTurmas`, `erroTurmas`, `onTentarCarregarTurmas`, `removidas`, `onRemoverTurma`, `onRestaurarTurmas`, `onCancelar`, `onSolicitarConfirmacao`: card Identificação (`Label`/`Select` "Ano letivo encerrado" listando somente `anosEncerrados` com o mais recente pré-selecionado; `Label`/`Input disabled` "Próximo ano letivo" com `anoAtivo.descricao` e `aria-label="Próximo ano letivo (fixo)"`; grid `grid-cols-1 sm:grid-cols-2 gap-4`); card Opções de cópia com duas `ClickablePill` independentes (`Copiar Disciplinas` e `Copiar Profissionais`, `className="min-h-[44px] sm:min-h-[36px]"`, textos de apoio `text-[13px] text-muted-foreground`); informativo obrigatório em destaque (`rounded-md border border-warning/40 bg-warning/10 p-3 flex items-start gap-2 text-[14px]`, ícone `TriangleAlert text-warning shrink-0`, texto exato `MENSAGEM_INFORMATIVO_MATRICULAS`, `role="note"`); `CopiaTurmasTurmasCard`; rodapé com "Cancelar" e "Copiar Turmas" (desabilitado quando não houver ano de origem, enquanto carregar turmas ou quando o total selecionado for 0; clique chama `onSolicitarConfirmacao`). Layout de body rolável e rodapé `shrink-0`, sem rolagem horizontal em 320 px.
- [X] T011 [US2] Atualizar `src/components/turmas/copia-turmas-button.tsx` para orquestrar o estado de configuração: `anoOrigemId` inicial = `anosEncerrados[0]?.id`, `copiarDisciplinas = true`, `copiarProfissionais = true`, `turmas`, `carregandoTurmas`, `erroTurmas`, `removidas: Set<string>`, contador de requisição para descartar respostas antigas; ao abrir o modal e ao trocar `anoOrigemId` chamar `listarTurmasCopia(schoolId, anoOrigemId, pessoaId)`, limpar `removidas` e tratar loading/erro/retry; calcular `totalSelecionadas = turmas.filter(t => !removidas.has(t.id)).length`; passar todas as props a `CopiaTurmasDialog`; `onRemoverTurma` adiciona ao `Set`, `onRestaurarTurmas` limpa o `Set`; `onSolicitarConfirmacao` abre um `ConfirmDialog` (`variant="warning"`, `confirmLabel="Confirmar"`, `cancelLabel="Cancelar"`, título "Copiar Turmas", descrição `montarPerguntaConfirmacao(totalSelecionadas, anoAtivo.descricao)`), cujo "Cancelar" apenas fecha a confirmação e retorna ao modal sem alterações; o handler de "Confirmar" chama `onConfirmarConfirmacao` provisório que apenas fecha a confirmação (será substituído pela execução em T013); `onCompleted` permanece reservado para o fechamento do resultado.

**Checkpoint**: US2 funcional e testável isoladamente — modal completo de configuração, lista/total/remoção e confirmação exibindo a pergunta (execução conectada em US3).

---

## Phase 5: User Story 3 - Confirmar e executar a cópia aplicando as regras de disciplinas, profissionais e bloqueios (Priority: P1)

**Goal**: Ao confirmar, criar no ano letivo ativo uma nova turma por turma selecionada com as configurações da origem; copiar disciplinas só quando existirem na matriz ativa da etapa no novo ano (listando as ausentes); copiar profissionais só com vínculo ativo na data de encerramento da origem, iniciando novo vínculo no início do novo ano e mantendo só disciplinas copiadas; bloquear etapa inativa/ausente, nome duplicado e turma já copiada; não copiar nenhum registro de atividade; comunicar processamento e falha.

**Independent Test**: Confirmar a cópia e conferir no banco/cenários 3.5–3.9 e 3.13 do [quickstart.md](./quickstart.md): cancelar não altera nada; turmas criadas com configurações da origem; disciplinas só da matriz do novo ano com avisos; profissionais elegíveis por data com novo início e disciplinas filtradas; bloqueios reportados com motivo; zero dados de atividade copiados; processamento sem duplo envio e retentativa sem duplicar.

### Implementation for User Story 3

- [X] T012 [US3] Implementar `copiarTurmas(input)` em `src/lib/actions/turmas-copia.ts` conforme [contracts/actions-copia-turmas.md](./contracts/actions-copia-turmas.md) §5 e [data-model.md](./data-model.md) §§3–5: validações globais (helper de acesso; `turmaIds` não vazio após dedupe → `'Selecione ao menos uma turma para copiar.'`; carregar anos de origem/destino da escola com os erros exatos do contrato; origem `encerrado`, destino `ativo`, diferentes); pré-carga em lote (`.in` ≤ 200 IDs; `.range()` de 1.000 quando necessário) de turmas de origem, turmas do destino (`id, nome, turma_origem_id`), etapas de origem e todas as etapas do destino, `turmas_multietapa`, subetapas das etapas de destino, `turmas_disciplinas` + itens de matriz de origem (disciplina ou campo de experiência via catálogo), matrizes ativas do destino por etapa (todas as subetapas) com períodos/itens para o mapa de itens, e `turmas_profissionais` de origem; loop na ordem de `turmaIds` com a precedência do data-model §4 (`turma_invalida` → `ja_copiada` → `etapa_indisponivel` com `detalhe` das etapas → `nome_duplicado` via `normalizarNomeTurma`), inserir a nova turma com `school_id`, `ano_letivo_id` destino, `turma_origem_id`, lista explícita de colunas de configuração do data-model §3.3 (incluindo `etapa_ensino_id` remapeada por `etapa_codigo` ativa, `etapas_ensino_ids` reconstruído, `multietapa_subetapas_ids` casadas por nome, `turnos`/`dias_funcionamento`/`tipos_turma`/`organizacao_curricular`/`areas_itinerario`/atividades 1–6/`horario_*`/`fgb`/`ifa`/`iftp`/`area_*`/etc.), `ativo: true`, `fechada: false`, `data_fechamento: null`, `fechada_por: null`, `chamada_bloqueada: false`, `codigo_inep: null`; inserir `turmas_multietapa` remapeadas; se `copiarDisciplinas`, inserir `turmas_disciplinas` com os IDs de itens de destino deduplicados e registrar `disciplinasNaoCopiadas` (`sem_matriz_ativa`/`item_ausente_matriz`) somente para turmas copiadas; se `copiarProfissionais`, filtrar com `vincularAtivoNaData(link, anoOrigem.data_termino)`, deduplicar por `(person_id, vinculo_profissional_id ?? '')`, mapear `disciplinas_ids` (IDs de itens de matriz de origem) para os IDs de itens de destino efetivamente copiados na turma, copiar `atividades_ids`, inserir com `data_inicio = anoDestino.data_inicio`, `data_encerramento: null`, `ativo: true` e campos Censo nulos; em erro após o insert da turma, excluir a turma criada (cascata nos filhos) e registrar `erro` com `detalhe`; tratar `23505` do índice único como `ja_copiada`; adicionar nome normalizado ao conjunto do destino em sucesso; registrar auditoria individual de cada turma criada (`registrarAuditoria`, `modulo: 'Turmas'`, `entidade: 'turmas'`, `acao: 'criar'`, `entidade_id`, `registro_nome`, `dados_novos`); retornar `ResultadoCopiaTurmas` com `opcoes`, `totalSelecionadas`, `copiadas`, `naoCopiadas`, `disciplinasNaoCopiadas`, `totalCopiadas`, `totalNaoCopiadas`. (A auditoria da operação é adicionada em T017.)
- [X] T013 [US3] Atualizar `src/components/turmas/copia-turmas-button.tsx` para conectar a confirmação à execução: substituir o handler provisório de `ConfirmDialog` por estado `executando` (`loading` no `ConfirmDialog`, `onOpenChange` ignorado enquanto executa), fechar a confirmação e chamar `copiarTurmas({ schoolId, anoLetivoOrigemId: anoOrigemId, anoLetivoDestinoId: anoAtivo.id, turmaIds: turmas.filter(t => !removidas.has(t.id)).map(t => t.id) na ordem da lista, copiarDisciplinas, copiarProfissionais, pessoaId })`; em sucesso guardar `resultado` e definir `etapa = 'resultado'`; em erro guardar mensagem e definir `etapa = 'erro'`; adicionar `onTentarNovamente` (repete a chamada com a mesma seleção/opções) e `onFecharResultado` (fecha, limpa estados e chama `onCompleted()`); bloquear fechamento do modal enquanto `etapa === 'processando'`; passar `etapa`, `resultado`, `erroOperacao`, `onFecharResultado` e `onTentarNovamente` para `CopiaTurmasDialog`.
- [X] T014 [US3] Estender `src/components/turmas/copia-turmas-dialog.tsx` para os estados de execução conforme [contracts/ui-copia-turmas.md](./contracts/ui-copia-turmas.md) §§2.4–2.5: aceitar `etapa: 'configuracao' | 'processando' | 'resultado' | 'erro'`, `resultado`, `erroOperacao`, `onFecharResultado`, `onTentarNovamente`; em `processando` exibir spinner `Loader2` + texto `Copiando turmas para o ano letivo ${anoAtivo?.descricao}...` em container `role="status" aria-live="polite"` centralizado + texto secundário "Aguarde enquanto as turmas são criadas. Não feche esta janela.", sem rodapé, bloqueando Esc/overlay (`onEscapeKeyDown`/`onInteractOutside` com `preventDefault`) e ignorando `onOpenChange`; em `erro` exibir caixa `role="alert"` com `AlertCircle` (`text-destructive`), título "Não foi possível concluir a cópia" e a mensagem, com rodapé "Fechar" (`outline`, chama `onFecharResultado`) e "Tentar novamente" (`default`, chama `onTentarNovamente`); em `resultado` exibir estado provisório com contagens de copiadas/não copiadas e botão "Fechar" (o componente completo de resultado é criado em T015 e integrado em T016); manter `DialogTitle` em todos os estados, corpo rolável e somente tokens oficiais.

**Checkpoint**: US3 funcional e testável isoladamente — execução real com regras de configuração, disciplinas, profissionais, bloqueios, processamento e falha/retentativa.

---

## Phase 6: User Story 4 - Ver o resultado final, bloqueios e auditoria da operação (Priority: P1)

**Goal**: Exibir resultado completo (quantidade de turmas copiadas; quantidade e lista de não copiadas com motivo; lista de disciplinas não copiadas com a turma e motivo; zeros explícitos), atualizar a listagem ao fechar, registrar auditoria da operação (usuário, escola, anos de origem/destino, quantidade de turmas copiadas, opções marcadas e data/hora), inclusive com 0 copiadas.

**Independent Test**: Após uma cópia com turmas copiadas, bloqueadas e disciplinas ausentes, conferir todos os blocos do resultado (inclusive zerados), fechar e ver as turmas novas na listagem do ano ativo; consultar `/auditoria` e o SQL do quickstart §2.1 para ver o registro da operação com os campos exigidos (e também numa cópia com 0 turmas copiadas). Cenário 3.10 do [quickstart.md](./quickstart.md).

### Implementation for User Story 4

- [X] T015 [P] [US4] Criar `src/components/turmas/copia-turmas-resultado.tsx` (client, apresentacional) conforme [contracts/ui-copia-turmas.md](./contracts/ui-copia-turmas.md) §2.6, com props `{ resultado: ResultadoCopiaTurmas }`: grid `grid-cols-1 sm:grid-cols-2 gap-3` com blocos "Turmas copiadas" (`totalCopiadas`) e "Turmas não copiadas" (`totalNaoCopiadas`) exibindo número em `text-[28px] font-bold leading-none tabular-nums` e rótulo `text-[13px] text-muted-foreground`, ícones `CheckCircle2`/`AlertTriangle` com tokens; seção "Turmas não copiadas" com lista `<ul className="space-y-2">` de cartões (`rounded-md border border-border bg-card p-3`) com nome (`text-[15px] font-semibold break-words`), motivo via `rotuloMotivoNaoCopia` + `detalhe` quando houver, e mensagem "Nenhuma turma não copiada." quando vazio; seção "Disciplinas não copiadas" com lista de cartões (nome do item + "Turma: {turmaNome}" + motivo via `rotuloMotivoDisciplina`, `break-words`) e mensagem "Nenhuma disciplina não copiada." quando vazio; sempre renderizar os blocos (zerados explícitos); sem tabelas; somente tokens oficiais.
- [X] T016 [US4] Integrar `CopiaTurmasResultado` em `src/components/turmas/copia-turmas-dialog.tsx` (substituindo o estado provisório de T014) e ajustar `src/components/turmas/copia-turmas-button.tsx`: em `etapa === 'resultado'` o modal exibe título "Resultado da Cópia de Turmas", descrição com origem → destino e opções marcadas, `<CopiaTurmasResultado resultado={resultado} />` e rodapé apenas com "Fechar" (`default`); fechar por botão, Esc ou overlay (permitido fora de `processando`) chama `onFecharResultado`, que em `CopiaTurmasButton` chama `onCompleted()` e limpa o fluxo/fecha o modal; manter estados `configuracao`, `processando` e `erro` conforme T010/T014.
- [X] T017 [P] [US4] Adicionar em `copiarTurmas` (`src/lib/actions/turmas-copia.ts`) o registro de auditoria da operação logo após o loop, conforme [data-model.md](./data-model.md) §5.1: `registrarAuditoria({ school_id: schoolId, pessoa_id: pessoaId, modulo: 'Turmas', entidade: 'turmas_copia', entidade_id: null, registro_nome: 'Cópia de Turmas: {origem} → {destino}', acao: 'criar', dados_anteriores: null, dados_novos: { escola_id, escola_nome, ano_letivo_origem_id, ano_letivo_origem, ano_letivo_destino_id, ano_letivo_destino, quantidade_turmas_copiadas, quantidade_turmas_nao_copiadas, copiar_disciplinas, copiar_profissionais, turmas_copiadas, turmas_nao_copiadas, disciplinas_nao_copiadas } })` sempre que a execução concluir, inclusive com `totalCopiadas = 0`; não registrar quando a validação global/permissão falhar.

**Checkpoint**: US4 funcional e testável isoladamente — resultado completo com listas e zeros, atualização da listagem ao fechar e auditoria da operação + turmas.

---

## Phase 7: User Story 5 - Permissões e isolamento por escola (Priority: P2)

**Goal**: Ocultar o botão sem permissão de criação de turmas; manter a ação recusada no servidor sem permissão; para Superadmin, operar somente na Unidade Escolar selecionada e, na visão agregada "Todas as escolas", orientar a selecionar uma escola específica sem executar nada; garantir que IDs de outra escola/ano sejam recusados sem afetar os demais.

**Independent Test**: Entrar com perfil sem `gestao-turmas.turmas` criar → botão não aparece e chamada direta é recusada; como Superadmin em "Todas as escolas" → alerta de seleção de unidade; selecionar uma escola → dados/resultado somente dela; tentar IDs de outra escola → recusados. Cenários 3.1 e 3.11 do [quickstart.md](./quickstart.md).

### Implementation for User Story 5

- [X] T018 [US5] Atualizar `src/components/turmas/copia-turmas-button.tsx` para aceitar `visaoAgregada: boolean` na prop: no clique, quando `visaoAgregada` ou `!schoolId`, exibir alerta informativo com `MENSAGEM_SELECIONAR_UNIDADE` ("Selecione uma Unidade Escolar específica para copiar turmas.") e botão "Entendi", sem chamar `verificarPreRequisitosCopiaTurmas`; quando `!pessoaId`, exibir `toast.error('Acesso negado: permissão insuficiente')` sem chamar action.
- [X] T019 [US5] Atualizar `src/app/(app)/gestao-turmas/turmas/page.tsx`: desestruturar `pode` e `isSetup` de `usePermissoes(schoolId)`; calcular `podeCopiar = pode.criar('gestao-turmas.turmas') && !isSetup && Boolean(pessoaId)`; renderizar `CopiaTurmasButton` somente quando `podeCopiar` (nas ações da listagem e no estado vazio, mantendo "Nova Turma" inalterada); passar `visaoAgregada={isSuperAdmin && !selectedSchoolId}` e `schoolId={effectiveSchoolId}`; manter `onCompleted={() => void recarregar()}`.
- [X] T020 [P] [US5] Revisar e reforçar o controle de acesso em `src/lib/actions/turmas-copia.ts` conforme [contracts/actions-copia-turmas.md](./contracts/actions-copia-turmas.md) §2 e §5.3: confirmar que `validarAcessoCopia(pessoaId, schoolId)` é a primeira operação de `verificarPreRequisitosCopiaTurmas`, `listarTurmasCopia` e `copiarTurmas`; que `listarTurmasCopia` valida o ano de origem pela escola e filtra `turmas` por `school_id` + `ano_letivo_id`; que `copiarTurmas` carrega origem/destino filtrando `school_id` e trata `turmaIds` inexistentes ou de outra escola/ano como `turma_invalida` em `naoCopiadas` sem afetar os válidos; que nenhuma resposta/erro exponha dados de outra escola; ajustar o que estiver faltando.

**Checkpoint**: US5 funcional e testável isoladamente — botão oculto sem permissão, recusa no servidor, visão agregada orientada e isolamento por escola.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Verificação estática, build, smoke de helpers, documentação do contexto, revisão do diff e QA manual do quickstart.

- [X] T021 [P] Rodar `npx tsc --noEmit` e corrigir erros de tipos nos arquivos novos/alterados (`src/lib/turmas-copia.ts`, `src/lib/actions/turmas-copia.ts`, `src/components/turmas/`, `src/app/(app)/gestao-turmas/turmas/page.tsx`).
- [X] T022 [P] Rodar `npx eslint` nos arquivos novos/alterados (`src/lib/turmas-copia.ts`, `src/lib/actions/turmas-copia.ts`, `src/components/turmas/`, `src/app/(app)/gestao-turmas/turmas/page.tsx`) e corrigir apenas os achados novos, sem regredir o baseline pré-existente do projeto.
- [X] T023 Rodar `npx next build` e confirmar build verde com as mesmas rotas (nenhuma rota nova) contemplando `src/app/(app)/gestao-turmas/turmas/page.tsx`, `src/components/turmas/`, `src/lib/actions/turmas-copia.ts` e `src/lib/turmas-copia.ts`.
- [X] T024 [P] Executar smoke dos helpers puros de `src/lib/turmas-copia.ts` (ex.: com `node` sobre o módulo/TypeScript ou checagem inline): `normalizarNomeTurma` (`'  Turma A '` → `'turma a'`, preserva espaço interno), `vincularAtivoNaData` (início antes/igual/depois de `D`, término nulo/antes/igual/depois de `D`), `montarPerguntaConfirmacao(3, '2026')` = `Deseja continuar com a cópia de 3 turmas para o ano letivo 2026?` e todos os rótulos de motivos.
- [X] T025 Atualizar `AGENTS.md` (bloco `<!-- BEGIN:project-summary -->`) com a feature 063 implementada: 1 migration `turmas_copia.sql` (**aplicar via SQL Editor**), 0 novas deps npm, `src/lib/turmas-copia.ts` + 3 actions em `src/lib/actions/turmas-copia.ts`, componentes em `src/components/turmas/`, integração em `src/app/(app)/gestao-turmas/turmas/page.tsx`, coluna `turmas.turma_origem_id` + índice `uq_turmas_origem_ano_letivo`, auditoria `turmas_copia`/`turmas`, regras de bloqueio/mapeamento, resultados de `tsc`/`eslint`/`next build` e pendências de ambiente.
- [X] T026 Revisar `git diff` de `supabase-migrations/turmas_copia.sql`, `src/lib/turmas-copia.ts`, `src/lib/actions/turmas-copia.ts`, `src/components/turmas/`, `src/app/(app)/gestao-turmas/turmas/page.tsx` e `AGENTS.md`: confirmar 0 alterações no Censo, 0 novas dependências npm, 0 rotas/recursos de permissão novos, 0 hex/`bg-white`/cores hardcoded, `turma_origem_id` ausente de `createTurma`/`updateTurma`, origem nunca alterada (somente inserts em `turmas`, `turmas_disciplinas`, `turmas_profissionais`, `turmas_multietapa` e auditoria), permissão+escola validadas nas 3 actions e botão oculto sem permissão.
- [ ] T027 Executar os cenários 3.1–3.13 do `specs/063-copia-turmas/quickstart.md` (migration aplicada, SQLs de verificação, botão/permissões, alertas, modal, lista/remoção, confirmação, cópia e configurações, disciplinas, profissionais, bloqueios, resultado/auditoria, Superadmin/escopo, responsividade 320/360/390/768/1366 px, dark mode, teclado e erros/retentativa) e registrar resultados e pendências de ambiente.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: T001 sem dependências; T002 depende de T001.
- **Foundational (Phase 2)**: T003 pode rodar em paralelo com T001/T002 (arquivo distinto) — **bloqueia todas as histórias**.
- **US1 (Phase 3, P1)**: T004 depende de T003; T005 depende de T003; T006 depende de T003, T004 e T005; T007 depende de T006.
- **US2 (Phase 4, P1)**: T008 depende de T003 e T004 (mesmo arquivo de actions); T009 depende de T003 (e pode rodar em paralelo com T004/T005/T006/US1); T010 depende de T005, T009 e T003; T011 depende de T006, T008 e T010.
- **US3 (Phase 5, P1)**: T012 depende de T003, T008 (mesmo arquivo) e T001 (coluna/índice para execução); T013 depende de T011 e T012; T014 depende de T010 e T013.
- **US4 (Phase 6, P1)**: T015 depende de T003 (pode rodar em paralelo com T012–T014); T016 depende de T014 e T015; T017 depende de T012 (mesmo arquivo de actions) e pode rodar em paralelo com T016.
- **US5 (Phase 7, P2)**: T018 depende de T006; T019 depende de T007 e T018; T020 depende de T004/T008/T012 (mesmo arquivo) e pode rodar em paralelo com T018/T019 (arquivo distinto).
- **Polish (Phase 8)**: T021, T022 e T023 dependem de todas as histórias; T024 depende de T003; T025 depende de T021–T023 e T024; T026 depende de T025; T027 depende de T026.

### User Story Dependencies

- **US1 (P1)**: independente após a fundação (T003); entrega o MVP (botão + verificação + alertas + abertura do modal).
- **US2 (P1)**: depende do esqueleto do modal (T005) e da action de pré-requisitos (T004); pode evoluir em paralelo ao restante da US1; o T009 é independente.
- **US3 (P1)**: depende do modal configurado (US2) e da confirmação (T011); conecta a execução real.
- **US4 (P1)**: depende da execução (US3) para exibir o resultado real e da auditoria em `copiarTurmas`; T015 é independente.
- **US5 (P2)**: depende do botão (US1), da página (T007) e do action de execução (US3); aplica gating de permissão/visão agregada e endurece o escopo.

### Within Each User Story

- Módulo neutro (T003) antes de actions e componentes que o consomem.
- Actions antes dos componentes que as chamam; componentes antes da integração na página/ação.
- Estados de erro/vazio/carregamento e acessibilidade junto da implementação do componente correspondente.
- Verificação estática, build, smoke, documentação e QA manual no polimento.

### Parallel Opportunities

- Fase 1/2: T001 e T003 em paralelo (arquivos distintos); T002 após T001.
- US1: T004 e T005 em paralelo (arquivos distintos) após T003.
- US2: T009 pode rodar em paralelo com T008 (e até com a US1) após T003.
- US4: T015 (componente) e T017 (auditoria da operação em action) podem rodar em paralelo; T015 pode começar logo após T003.
- US5: T020 (actions) em paralelo com T018/T019 (UI), pois são arquivos distintos.
- Polimento: T021, T022 e T024 em paralelo; T023 (build) após/independente dos demais de leitura; T025 depois dos resultados.

---

## Parallel Example: User Story 1

```text
Task: "Criar src/lib/actions/turmas-copia.ts (validarAcessoCopia + verificarPreRequisitosCopiaTurmas)"
Task: "Criar src/components/turmas/copia-turmas-dialog.tsx (esqueleto do modal)"
```

## Parallel Example: User Story 2

```text
Task: "Adicionar listarTurmasCopia em src/lib/actions/turmas-copia.ts"
Task: "Criar src/components/turmas/copia-turmas-turmas-card.tsx"
```

## Parallel Example: User Story 4 e US5

```text
Task: "Criar src/components/turmas/copia-turmas-resultado.tsx"
Task: "Adicionar auditoria da operação em copiarTurmas (src/lib/actions/turmas-copia.ts)"

Task: "Revisar/reforçar controle de acesso em src/lib/actions/turmas-copia.ts"
Task: "Adicionar visaoAgregada em src/components/turmas/copia-turmas-button.tsx"
Task: "Atualizar gating de permissão em src/app/(app)/gestao-turmas/turmas/page.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1 (T001–T002) e Phase 2 (T003).
2. Complete Phase 3: User Story 1 (T004–T007) — botão, verificação, alertas e abertura do modal.
3. **STOP and VALIDATE**: executar cenários 3.1 e 3.2 do quickstart (botão ao lado de Nova Turma, alertas de pré-requisito/continuar, Continuar abre o modal; Cancelar não abre).

> O MVP funcional ponta a ponta (copiar turmas de fato) é concluído com US1–US4 (todas P1): US2 configura o modal, US3 executa a cópia com regras e US4 exibe resultado/auditoria. US1 é o primeiro incremento entregável conforme priorização da spec.

### Incremental Delivery

1. Setup + Foundational → migration e módulo neutro prontos.
2. US1 (P1) → botão + pré-requisitos + alertas + modal shell.
3. US2 (P1) → modal completo (identificação, opções, informativo, card Turmas, confirmação exibida).
4. US3 (P1) → action `copiarTurmas` completa, confirmação conectada, processamento/erro/retentativa.
5. US4 (P1) → resultado completo, atualização da listagem e auditoria da operação.
6. US5 (P2) → gating de permissão, visão agregada do Superadmin e reforço de escopo.
7. Polish → `tsc`, `eslint`, `next build`, smoke dos helpers, `AGENTS.md`, revisão do diff e QA manual.

### Parallel Team Strategy

1. Time conclui Setup + Foundational (T001–T003).
2. Dividir:
   - Dev A: US1 (T004–T007) → US2 (T008, T010, T011) → US3 (T012–T014).
   - Dev B: T009 (card de turmas) → T015 (resultado) → T017 (auditoria da operação).
   - Dev C: revisão de acesso/escopo (T020) após T012, QA e documentação.
3. Integrar e executar Polish em conjunto.

---

## Notes

- Sem tasks de teste automatizado: o projeto não possui suíte; a validação usa `npx tsc --noEmit`, `npx eslint`, `npx next build`, smoke dos helpers puros e o [quickstart.md](./quickstart.md).
- A migration `supabase-migrations/turmas_copia.sql` é aplicada manualmente via SQL Editor (T002, ação de ambiente) antes do QA de runtime.
- Nenhuma dependência npm nova; nenhuma rota, módulo de aba ou recurso de permissão novo; nenhuma alteração no Censo.
- T011 deixa o `onConfirm` do `ConfirmDialog` fechando a confirmação sem executar (provisório) e T013 o substitui pela chamada a `copiarTurmas`; T014 exibe resultado provisório e T016 o substitui por `CopiaTurmasResultado` — dependências explícitas para manter o build verde a cada incremento.
- O estado das tasks deve ser atualizado para `[X]` conforme a implementação avançar.
