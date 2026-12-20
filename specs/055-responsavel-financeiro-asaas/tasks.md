# Tasks: Responsável Financeiro do Aluno e Integração de Cobranças com Asaas (Sandbox)

**Input**: Design documents from `specs/055-responsavel-financeiro-asaas/`

**Prerequisites**: [plan.md](./plan.md) (required), [spec.md](./spec.md) (required), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: A spec não solicita TDD e o projeto não possui suíte automatizada. Não há tasks de teste automatizado; a verificação é feita por `npx tsc --noEmit`, `npx eslint`, `npx next build` e pelos cenários do [quickstart.md](./quickstart.md).

**Organization**: Tasks agrupadas por história de usuário (US1–US5), com setup mínimo, fundação compartilhada (migrations + client/helpers base + outbox) e polimento final.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: pode rodar em paralelo (arquivos diferentes, sem dependência de task incompleta)
- **[Story]**: US1, US2, US3, US4 ou US5
- Todos os caminhos são relativos à raiz do repositório

## Path Conventions

Projeto único Next.js: `src/`, `specs/` e `supabase-migrations/` na raiz. Sem novas dependências npm.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Preparar configuração documentada do ambiente Asaas (sem expor segredos).

- [X] T001 [P] Atualizar `.env.example` adicionando, comentadas e sem valores, as variáveis `ASAAS_BASE_URL=https://api-sandbox.asaas.com/v3`, `ASAAS_API_KEY=` e `ASAAS_WEBHOOK_TOKEN=` com aviso de que são server-only (nunca `NEXT_PUBLIC_*` e nunca commitar `.env.local`).

**Checkpoint**: Documentação de ambiente pronta.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Migrations estruturais, tipos compartilhados, mapeamento puro de status, client HTTP do Asaas e helpers da outbox/fundação. Deve estar completo antes das histórias.

**⚠️ CRITICAL**: Nenhuma história pode começar antes desta fase.

- [X] T002 [P] Criar `supabase-migrations/patch_responsavel_financeiro.sql` conforme [data-model.md](./data-model.md) §1.1: `ALTER TABLE responsavel_alunos ADD COLUMN IF NOT EXISTS responsavel_financeiro BOOLEAN NOT NULL DEFAULT FALSE`; backfill de `principal = TRUE` escolhendo um único vínculo por aluno (`updated_at DESC NULLS LAST, created_at DESC`); `CREATE UNIQUE INDEX IF NOT EXISTS uq_responsavel_financeiro_aluno ON responsavel_alunos(aluno_id) WHERE responsavel_financeiro = TRUE`; RPC `definir_responsavel_financeiro(p_aluno_id UUID, p_responsavel_id UUID)` que valida o vínculo, desmarca os demais financeiros do aluno e marca o alvo na mesma transação; `REVOKE EXECUTE ... FROM PUBLIC, anon, authenticated` e `GRANT EXECUTE ... TO service_role`; comentários explicando o legado `principal`.
- [X] T003 [P] Criar `supabase-migrations/asaas_integracao.sql` conforme [data-model.md](./data-model.md) §1.3 e §2: adicionar em `faturamento_mensalidades` as colunas `asaas_ambiente TEXT CHECK (asaas_ambiente IN ('sandbox','producao'))`, `asaas_billing_type TEXT` e `asaas_lock_em TIMESTAMPTZ`; criar `faturamento_asaas_clientes` (`school_id`, `pessoa_id`, `ambiente`, `asaas_customer_id` nullable, `reservado_em`, timestamps/trigger, unique `(school_id, pessoa_id, ambiente)`, unique parcial `(school_id, ambiente, asaas_customer_id)`), `faturamento_asaas_operacoes` (`school_id`, `mensalidade_id` FK SET NULL, `plano_id` FK SET NULL, `ambiente`, `acao`, `situacao`, `payload JSONB`, `erro`, `tentativas`, `created_at`/`updated_at`/`processado_em`, índices e unique parcial de operação aberta por mensalidade/acao/ambiente) e `faturamento_asaas_eventos_webhook` (`asaas_event_id UNIQUE`, `school_id UUID NULL REFERENCES schools(id) ON DELETE SET NULL`, `evento`, `asaas_payment_id`, `payload`, `situacao`, `erro`, `recebido_em`, `processado_em`, índices incluindo `school_id`); comentar que `faturamento_planos.asaas_customer_id` passa a ser legado/não usado.
- [X] T004 [P] Estender `src/lib/faturamento-tipos.ts` com os tipos do contrato [faturamento-actions.md](./contracts/faturamento-actions.md) §4: `SincronizacaoAsaas`, `StatusSincronizacaoAsaas`, `FiltroAsaasSituacao = 'todos' | 'estorno_chargeback'`, `ResponsavelFinanceiroResumo`, `ResultadoEnvioAsaas`, `OperacaoAsaasPendente`, `AlunoSemResponsavelFinanceiro`, `EventoWebhookComErro`; estender `CobrancaItem` com `sincronizacao: StatusSincronizacaoAsaas`; estender `DashboardFinanceiroData` com `pendenciaResponsavelFinanceiro?: { quantidade: number; href: string }`; manter `TipoCobranca`/demais tipos existentes intactos.
- [X] T005 Estender/criar `src/lib/asaas-status.ts` (módulo neutro, sem `'use server'`) com o mapeamento puro de [research.md](./research.md) R10 e [data-model.md](./data-model.md) §4.5: `mapearStatusAsaas(status)`, `derivarSincronizacaoAsaas(mensalidade, operacaoAberta?)` retornando `StatusSincronizacaoAsaas` (`nao_enviada`, `enviada`, `paga`, `estornada_chargeback`, `erro_sincronizacao`, `removida`), `statusPago`, `statusProblematicoEstornoChargeback`, `rotuloSincronizacaoAsaas`, e regra de data de pagamento (`paymentDate || clientPaymentDate || hoje`); exportar helpers testáveis puros.
- [X] T006 [P] Criar `src/lib/asaas.ts` (server-only, sem `'use server'`) conforme [research.md](./research.md) R5 e [asaas-integration.md](./contracts/asaas-integration.md): `obterConfigAsaas(schoolId)` lendo `ASAAS_BASE_URL` (default sandbox), `ASAAS_API_KEY` e `ASAAS_WEBHOOK_TOKEN`, derivando `ambiente` (`sandbox`/`producao`) da URL e lançando erro amigável se a chave faltar; `asaasRequest<T>` com `fetch`, headers `Content-Type: application/json`, `User-Agent: bravery-sge`, `access_token`, `AbortSignal.timeout(15000)`, normalização de `AsaasApiError { status, code, description }` sem logar chave; funções `criarClienteAsaas`, `atualizarClienteAsaas` (se necessário), `criarCobrancaAsaas` (`POST /v3/payments`), `atualizarCobrancaAsaas` (`PUT /v3/payments/{id}`), `cancelarCobrancaAsaas` (`DELETE /v3/payments/{id}`), `buscarCobrancasPorExternalReference` (`GET /v3/payments?externalReference=`); tipos de request/response.
- [X] T007 Criar `src/lib/asaas-integracao.ts` (server-only, sem `'use server'`) como fundação da integração, conforme [research.md](./research.md) R6/R7/R8 e [faturamento-actions.md](./contracts/faturamento-actions.md) §5: `obterResponsavelFinanceiroAtivo(alunoId)` (vínculo `responsavel_financeiro = true` + `people` com nome/CPF/email/whatsapp/telefone/endereço); `validarResponsavelParaCobranca` (nome, `cpfValido` de `src/lib/actions/censo-regras` ou helper puro, ao menos um contato; erros amigáveis); `garantirClienteAsaas(schoolId, responsavel, config, pessoaId?)` (reuso em `faturamento_asaas_clientes`, reserva `INSERT ... ON CONFLICT DO NOTHING`/`reservado_em`, claim expirado 2 min, `criarClienteAsaas`, reconciliação, persistir `asaas_customer_id`; retorna `{ customerId, criado, reutilizado }` e audita criação/reuso em `Faturamento` quando `pessoaId` fornecido); `montarPayloadCobranca(mensalidade, aluno, escola, customerId)` (`billingType:'UNDEFINED'`, `value`, `dueDate`, `description` truncada 500, `externalReference = mensalidade.id`); `enfileirarOperacaoAsaas({ schoolId, mensalidadeId, planoId, ambiente, acao, payload })` (trata conflito da unique parcial de operação aberta); `executarOperacaoAsaas(operacao, pessoaId?)` (switch `enviar`/`atualizar`/`cancelar`: lock condicional em `faturamento_mensalidades`, reconciliação por `externalReference` antes de criar, chamadas T006, persistência dos campos `asaas_*`/`sincronizado_em`, conclusão/erro da operação e `tentativas`, auditoria individual de cobrança criada/atualizada/cancelada); `obterEstadosSincronizacaoAsaas(mensalidadeIds)` (batch da última operação aberta + campos externos, usando `derivarSincronizacaoAsaas` de T005); sempre sanitizar mensagens e nunca logar segredo/payload sensível.

**Checkpoint**: Migrations, tipos, status, client Asaas e helpers da outbox prontos — US1 pode enfileirar sincronização sem depender de US3.

---

## Phase 3: User Story 1 - Responsável financeiro único do aluno (Priority: P1) 🎯 MVP

**Goal**: Marcar no máximo um responsável financeiro por aluno, editável tanto no cadastro do aluno (nova aba Responsáveis) quanto no cadastro do responsável (aba Vínculos); planos de cobrança passam a usar exclusivamente esse responsável.

**Independent Test**: Executar quickstart §1 e §3: vincular dois responsáveis a um aluno, alternar a marcação financeira nas duas telas, validar exclusividade/concorrência na RPC/índice, conferir backfill de `principal` e verificar plano individual/em massa usando o responsável financeiro e removendo o Select manual; validar modo somente leitura sem permissão de editar Usuários.

### Implementation for User Story 1

- [X] T008 [US1] Atualizar `src/lib/actions/faturamento.ts`: criar primeiro o helper `sincronizarResponsavelFinanceiroDoAluno(alunoId, novoResponsavelId, pessoaId?)` (planos ativos do aluno via `academico_matriculas.aluno_id` + `academico_matriculas.situacao = 'Ativo'`/plano `situacao = 'ativo'`, atualizar `faturamento_planos.responsavel_id`, auditar por plano; para mensalidades pendentes já enviadas ao Asaas enfileirar operação `cancelar` em `faturamento_asaas_operacoes` via `enfileirarOperacaoAsaas`/`executarOperacaoAsaas` de T007 com snapshot e tentar processar, mantendo falha em `erro`); substituir `carregarResponsaveisPrincipais` por busca em `responsavel_alunos` com `responsavel_financeiro = true` e pessoa ativa (planos em massa nascem com `responsavel_id` NULL se ausente); em `criarPlanoIndividual`/`atualizarPlano` derivar responsável financeiro do aluno (ignorar `responsavel_id` do client), exigir responsável ativo no plano individual e falhar com "Defina o responsável financeiro do aluno antes de criar o plano"; manter validações/auditoria existentes.
- [X] T009 [US1] Atualizar `src/lib/actions/people.ts` conforme [faturamento-actions.md](./contracts/faturamento-actions.md) §1: adicionar `responsavel_financeiro` ao tipo `ResponsavelAluno`; criar `getVinculosAluno(alunoId)` (join `responsavel:responsavel_id(id, nome_completo, cpf, ativo)` ordenando financeiro primeiro) e `buscarResponsaveis(schoolId, search)` (pessoas ativas da escola com `perfil` contendo `'responsavel'`, `ilike` por nome, limite 20); atualizar `vincularResponsavel` para gravar `tipo_vinculo`, `principal`, `autorizado_*`, inserir novo vínculo com `responsavel_financeiro = false` e, quando `responsavel_financeiro === true`, chamar RPC `definir_responsavel_financeiro` via `supabase.rpc`; criar `definirResponsavelFinanceiro(alunoId, responsavelId, pessoaId?)`; atualizar `desvincularResponsavel` para, se o vínculo era financeiro, chamar `sincronizarResponsavelFinanceiroDoAluno(alunoId, null, pessoaId)` (T008); validar permissão `gestao-usuarios.usuarios` (criar/editar) com `validarPermissaoEstrita`, escopo de escola e auditar (`registrarAuditoriaPessoa`, entidade `responsavel_alunos`) com anterior/novo.
- [X] T010 [US1] Criar `src/components/usuarios/aluno-responsaveis-fields.tsx` (client) usando o design system (`FormCard`, `Input`/busca, `ClickablePill`, `Checkbox`/botão toggle com `aria-pressed`, `Button`, `ConfirmDialog`/confirmação para troca/remoção com pendências): props `{ alunoId, schoolId, vinculos, onChange, readOnly, podeEditar }`; listar vínculos com nome do responsável, pills de parentesco (`1`/`2`/`3` + legado), marcação **"Responsável financeiro"** exclusiva por aluno (marcar um desmarca visualmente os demais), remover vínculo com confirmação; busca de responsável existente com debounce/limite (action `buscarResponsaveis`) e botão adicionar; mensagens de vazio ("Nenhum responsável vinculado") e modo somente leitura quando `!podeEditar` (oculta/desabilita busca, adicionar, remover e toggle) com orientação.
- [X] T011 [US1] Atualizar `src/app/(app)/gestao-usuarios/usuarios/PessoaForm.tsx`: incluir `responsavel_financeiro` no mapeamento/estado de `vinculos` (carga via `getVinculosResponsavel`/`getVinculosAluno`), adicionar props opcionais `initialTab?: string` (usada no `useState(activeTab)`) e `retornoHref?: string | null` (exibir ação "Voltar ao Faturamento" com `router.push(retornoHref)` quando for caminho interno `/faturamento...`); derivar `podeEditarUsuarios` via `usePermissoes(schoolId)` (`pode.editar('gestao-usuarios.usuarios')`) e repassar `readOnly`/`podeEditar` à aba Responsáveis; quando `isAluno`, adicionar `TabsTrigger value="responsaveis"` "Responsáveis" e `TabsContent` renderizando `AlunoResponsaveisFields`; na aba "Vínculos" do responsável (`isResponsavel`), adicionar por vínculo o toggle "Responsável financeiro" e chamar `definirResponsavelFinanceiro(alunoId, person.id, pessoaId)` ao alternar/marcar com atualização de `vinculosIniciais`; garantir que salvar vínculos do aluno/responsável envie `responsavel_financeiro` e trate erro/confirmação de troca; manter cadastro de pessoa e demais abas intactos.
- [X] T012 [US1] Atualizar `src/app/(app)/gestao-usuarios/usuarios/page.tsx`: ler `aba` e `retorno` via `useTabSearchParams` já existente; aceitar `aba === 'responsaveis'` e `retorno` somente se for caminho interno começando por `/faturamento` (caso contrário ignorar); repassar `initialTab` e `retornoHref` ao `<PessoaForm>` ao abrir por `?edit=<id>&aba=responsaveis` (incluindo o fluxo de `getPerson` quando a pessoa não está na lista atual); evitar reaplicar em outro cadastro; preservar o comportamento atual de `?edit=` e sessão (`usuarios_search`), sem quebrar a navegação por abas internas.
- [X] T013 [US1] Ajustar `src/lib/matriculas-regras.ts` e `src/lib/actions/matriculas-plano.ts`: tornar `PlanoCobrancaInput.responsavel_id` derivado/opcional na validação de servidor (ou remover a exigência de seleção manual), manter validação de responsável financeiro ativo no `salvarMatriculaComPlano` (se ausente, erro orientando cadastrar na aba Responsáveis do aluno); em `planoParaCriacao` enviar o responsável financeiro resolvido pelo servidor; atualizar callers/tipos para não depender do Select de responsável no cliente.
- [X] T014 [US1] Atualizar `src/components/faturamento/plano-dialog.tsx` e `src/components/matriculas/plano-cobranca-card.tsx`: remover o Select de "Responsável financeiro" (e a lista `getResponsaveisDaMatricula`/`getResponsaveisDoAluno` usada para escolha); exibir o responsável financeiro do aluno em modo somente leitura (nome ou aviso "Aluno sem responsável financeiro" com link/instrução para o cadastro do aluno na aba Responsáveis); ajustar validação/zod e envio de `PlanoIndividualInput` (sem `responsavel_id` escolhido pelo usuário); manter leitura de `readOnly` e demais campos do plano.

**Checkpoint**: US1 funcional e testável isoladamente (quickstart §1 e §3); base cadastral pronta para US2/US3.

---

## Phase 4: User Story 2 - Resolver a pendência de alunos sem responsável financeiro (Priority: P1)

**Goal**: Transformar a pendência em contagem de alunos distintos (com ou sem plano) na Visão Geral do Faturamento e na aba Financeiro do Dashboard, com lista dedicada, deep link para o cadastro do aluno na aba Responsáveis com retorno preservado.

**Independent Test**: Executar quickstart §2: conferir contagem por aluno, abrir lista por `/faturamento?pendencia=sem-responsavel`, testar busca/turma/estados vazios, clicar em "Vincular responsável", salvar vínculo e acionar "Voltar ao Faturamento" vendo o dialog reabrir com filtros preservados e o aluno fora da lista/contagem; conferir card no Dashboard Financeiro e visualização na Configuração do Dashboard; validar modo somente leitura para sem permissão de edição de usuários.

### Implementation for User Story 2

- [X] T015 [US2] Atualizar `src/lib/actions/faturamento.ts` conforme [faturamento-actions.md](./contracts/faturamento-actions.md) §2: criar `listarAlunosSemResponsavelFinanceiro(schoolId, { anoLetivoId, turmaId?, busca? }, pessoaId?)` (validar `validarEscolaDaPessoa` + permissão de visualizar `faturamento.visao-geral` OU `faturamento.cobrancas`; base em `academico_matriculas` com `ativo = true`, `situacao = 'Ativo'`, escola/ano, opcional turma; filtrar `NOT EXISTS` vínculo `responsavel_financeiro = TRUE` com responsável `ativo = TRUE`; incluir plano ativo/valor/período quando existir; busca por nome com `ilike`; ordenar por nome; retorno `{ total, itens: AlunoSemResponsavelFinanceiro[] }`); alterar `getVisaoGeral` para a pendência `sem_responsavel` contar esses alunos distintos (com filtros de turma) com ação "Ver alunos sem responsável financeiro" e `href: '/faturamento?pendencia=sem-responsavel'`, mantendo as demais pendências; atualizar `ROTULO_PENDENCIA`/uso no client.
- [X] T016 [US2] Criar `src/components/faturamento/alunos-sem-responsavel-dialog.tsx` (client) conforme [plan.md](./plan.md) R12: `Dialog` com `DialogContent` padrão (`p-0 gap-0 flex flex-col max-h-[90vh]`), header `shrink-0` com título "Alunos sem responsável financeiro" e descrição; filtros (`FilterBar`/`SearchInput` com debounce + Select de Turma + indicador de carregamento); tabela desktop (`Table`) e cards mobile (`<md`) com aluno, turma, plano/valor quando houver e botão **"Vincular responsável"** que navega via `router.push` para `/gestao-usuarios/usuarios?edit=<alunoId>&aba=responsaveis&retorno=<encodeURIComponent(urlAtualDoFaturamentoComPendenciaEscolaAnoTurma)>`; `Pagination` 10/pág; `EmptyState` distinto para "nenhum aluno pendente" vs "filtro sem resultado"; ação desabilitada/oculta com orientação quando `!podeEditarUsuarios`; recarregar ao abrir/trocar filtros/turma via `useListagem` ou estado com `requestSeq`.
- [X] T017 [US2] Atualizar `src/components/faturamento/visao-geral-client.tsx`: ler `useTabSearchParams` para `pendencia`, `escola`, `ano`, `turma` (combinando com contexto atual `effectiveSchoolId`/`anoId`/`turmaId`); abrir automaticamente `AlunosSemResponsavelDialog` quando `pendencia=sem-responsavel` com os filtros da URL (superadmin aplica `escola`/`ano`; turma aplicada ao dialog); atualizar rótulo da pendência para "aluno(s) sem responsável financeiro" e ação/link; ao fechar limpar parâmetro via `router.replace` sem perder contexto; recarregar `getVisaoGeral` ao retornar/ativar a aba (`tabActive`, já suportado) e ao fechar o dialog com retorno para refletir vínculos recém-salvos; manter `GeracaoWizard` e demais estados. O fluxo de retorno completo é: dialog → `PessoaForm` com `retornoHref` → "Voltar ao Faturamento" → URL com `pendencia=sem-responsavel&escola&ano&turma` reabre o dialog e recarrega a lista.
- [X] T018 [US2] Atualizar `src/lib/actions/dashboard-financeiro.ts`, `src/lib/dashboard-config.ts`, `src/components/dashboard/financeiro/financeiro-tab.tsx` e criar `src/components/dashboard/financeiro/financeiro-pendencia-responsavel-card.tsx`: registrar em `DASHBOARD_VISUALIZATIONS`/`FINANCEIRO` a visualização `{ id: 'financeiro.pendencia-responsavel', tabId: 'financeiro', label: 'Alunos sem responsável financeiro', description, type: 'card', defaultActive: true, permissions: [FATURAMENTO_VISAO_GERAL], tooltip }` (o `DashboardConfigDialog` e `salvarDashboardPreferencias` já a reconhecem automaticamente, sem migration); em `getDashboardFinanceiro`, calcular e retornar `pendenciaResponsavelFinanceiro: { quantidade, href }` (alunos distintos ativos sem responsável financeiro ativo no ano letivo selecionado; `href = '/faturamento?pendencia=sem-responsavel&ano=<anoLetivoId>'` + `&escola=<schoolId>` quando superadmin) somente quando o usuário tiver `faturamento.visao-geral` (mesma lógica de `permitido`); renderizar o card na aba Financeiro condicionado a `visivel('financeiro.pendencia-responsavel')` (layout `PageSection`/`Card` + botão "Ver alunos", estado quando `quantidade === 0` e link navegando para o Faturamento).

**Checkpoint**: US2 funcional e testável isoladamente (quickstart §2); pendência resolve com deep link/retorno e card configurável no Dashboard.

---

## Phase 5: User Story 3 - Enviar mensalidades ao Asaas por ação explícita (Priority: P2)

**Goal**: Enviar mensalidades pendentes selecionadas (lote) ou individuais ao Asaas Sandbox, criando/reutilizando cliente por responsável financeiro e uma cobrança `UNDEFINED` com fatura hospedada (Pix/boleto/cartão à vista), com resultado por item, link/status/cópia visíveis e idempotência.

**Independent Test**: Executar quickstart §4: enviar lote/individual, conferir cliente/cobrança no Sandbox, reenvio ignorado sem duplicar, cliente reaproveitado entre irmãos, falhas orientadas (sem responsável/CPF/contato) sem bloquear lote, link/status/copiar exibidos em Cobranças e no plano e filtro `asaasSituacao` funcionando para estornos.

### Implementation for User Story 3

- [X] T019 [US3] Criar `src/lib/actions/faturamento-asaas.ts` (`'use server'`) conforme [faturamento-actions.md](./contracts/faturamento-actions.md) §3: `enviarMensalidadesAsaas(ids, pessoaId?)` (validar `validarPermissaoEstrita(pessoaId, 'faturamento.cobrancas', 'criar')`, validar escola de cada item via plano/matrícula com `validarEscolaDaPessoa`, limitar lote a 500, carregar mensalidades/planos/matrículas/alunos, ignorar não pendentes ou já enviadas no ambiente atual ou com lock ativo, validar responsável financeiro/CPF/contato com `validarResponsavelParaCobranca`, enfileirar/executar `enviar` via T007, retornar `{ enviadas, ignoradas, falhas }` com motivos/próximo passo, auditar agregado `operacao: 'envio_asaas'`); `enviarCobrancaMensalidadeAsaas(mensalidadeId, pessoaId?)` (envio individual com mesma regra e retorno); `listarOperacoesPendentesAsaas(schoolId, filtros?, pessoaId?)` (permissão de visualização de faturamento + escopo; retorna `OperacaoAsaasPendente[]` com nome do aluno quando aplicável). Garantir auditoria individual (melhor esforço) de criação/reuso de cliente e criação/atualização/cancelamento de cobrança (via flags/retorno de T007) além do resumo do lote; tratar erros do provedor com mensagem sanitizada + próximo passo.
- [X] T020 [US3] Atualizar `src/lib/actions/faturamento.ts` (`listarCobrancas` e `getPlanoPorMatricula`): enriquecer `CobrancaItem` com `sincronizacao` e `PlanoDetalhado`/mensalidades com `sincronizacao` e `invoice_url`/`asaas_payment_id` usando `obterEstadosSincronizacaoAsaas` (batch, sem N+1 por item) e `derivarSincronizacaoAsaas` (T005/T007); `PlanoDetalhado` expõe `responsavel_nome` vindo do responsável financeiro do aluno/plano; estender `FiltrosCobrancas` com `asaasSituacao?: FiltroAsaasSituacao` (default `'todos'`) e filtrar em `filtrarParcelasCobrancas`/`listarCobrancas` mensalidades com `asaas_status` no conjunto problemático (`estorno_chargeback`), preservando filtros/paginação existentes e ordenação estável.
- [X] T021 [P] [US3] Estender `src/components/faturamento/situacao-badge.tsx` com `SincronizacaoAsaasBadge` (ou variante do badge) conforme [plan.md](./plan.md) R12: mapear `SincronizacaoAsaas` para rótulo textual + ícone (`nao_enviada` "Não enviada", `enviada` "Enviada ao Asaas", `paga` "Paga", `estornada_chargeback` "Estornada/Chargeback", `erro_sincronizacao` "Erro de sincronização", `removida` "Removida no Asaas") usando tokens/`StatusBadge`; nunca depender só de cor; exportar componente tipado.
- [X] T022 [US3] Atualizar `src/components/faturamento/cobrancas-client.tsx` conforme [plan.md](./plan.md) R12: adicionar na barra de ações em massa o botão **"Enviar ao Asaas"** (quando há selecionadas pendentes e `pode.criar('faturamento.cobrancas')`), com dialog de confirmação exibindo quantidade/valor total; chamar `enviarMensalidadesAsaas(ids, pessoaId)` mantendo seleção em caso de falha, exibir dialog/resultado com enviadas/ignoradas/falhas (tabela/lista sem truncar, motivo/próximo passo) e recarregar via `useListagem`; em cada linha (desktop e cards mobile) exibir `SincronizacaoAsaasBadge`, link "Abrir fatura" quando houver `invoice_url` (`target="_blank" rel="noopener noreferrer"`), botão **"Copiar link"** (clipboard + toast) e botão "Enviar ao Asaas" individual para não enviadas; integrar filtro de sincronização lendo `asaasSituacao` via `useTabSearchParams` (Select/FilterField "Estorno/Chargeback" + "Todos", limpar ao resetar filtros) e enviar em `listarCobrancas`; manter filtros/colunas/paginação/estados vazios existentes; adicionar toast de resumo.
- [X] T023 [US3] Atualizar `src/components/faturamento/plano-dialog.tsx` e `src/components/matriculas/plano-cobranca-card.tsx`: exibir por mensalidade o estado de sincronização (`SincronizacaoAsaasBadge`), link "Abrir fatura", botão **"Copiar link"** (quando houver `invoice_url`) e botão **"Enviar ao Asaas"** (individual via `enviarCobrancaMensalidadeAsaas`) quando pendente e não enviada; em falha/existência de responsável inválido mostrar motivo/orientação e manter o restante da tela; recarregar plano após envio; manter leitura/edição de plano e `ConfirmDialog` existentes.

**Checkpoint**: US3 funcional e testável isoladamente (quickstart §4); cobranças criadas no Sandbox com link/status/cópia visíveis e filtro de estorno funcionando.

---

## Phase 6: User Story 4 - Atualizar pagamentos automaticamente pelo retorno do Asaas (Priority: P2)

**Goal**: Receber webhooks do Asaas em endpoint público, validar token, persistir eventos de forma idempotente, processar após resposta, permitir reprocessamento de eventos em erro e refletir pagamentos/estornos/remoções localmente sem regressão.

**Independent Test**: Executar quickstart §5: configurar webhook Sandbox/túnel, simular pagamento PIX/boleto/cartão, conferir mensalidade Paga/data e indicadores; reenviar evento duplicado sem efeito; simular evento em `erro` e validar reentrega/reprocessamento manual; enviar evento antigo sem regredir; token inválido 401; desconhecido 200/ignorado; conferir pendência e filtro de estorno/chargeback.

### Implementation for User Story 4

- [X] T024 [US4] Criar `src/lib/asaas-webhook.ts` (server-only, sem `'use server'`) conforme [research.md](./research.md) R9/R10 e [data-model.md](./data-model.md) §4.5: `processarEventoWebhookAsaas(eventoId: string, opts?: { forcar?: boolean })`; carregar evento em `faturamento_asaas_eventos_webhook`; se `processado`/`ignorado` (e não `forcar`) retornar sem efeito; se `erro`/`recebido` pode processar/reabrir; identificar mensalidade por `asaas_payment_id` (preferindo `asaas_ambiente` atual quando houver) ou fallback `payment.externalReference = mensalidade.id` (adotando `id`/`status`/`invoiceUrl` quando reconciliar cobrança criada sem persistência); persistir `school_id` do plano/matrícula no evento ao correlacionar; aplicar `mapearStatusAsaas`/regras de [research.md](./research.md) R10: pagamento confirmado/recebido/caixa → `situacao='pago'`, `pago_em = paymentDate || clientPaymentDate || hojeISO()`, `forma_baixa='Asaas'`, `baixa_por=null`, sem sobrescrever `observacao`; nunca regredir pago; atualizar `asaas_status`/`sincronizado_em` em todos os casos; estorno/chargeback preserva `pago` e apenas registra status problemático; `PAYMENT_DELETED` registra `DELETED`; eventos desconhecidos/sem mensalidade → `ignorado` com `erro` sanitizado; atualizar evento para `processado`/`erro`/`ignorado` com `processado_em`; auditar módulo `Faturamento` com `pessoa_id = null` (sistema) e escola derivada do plano/mensalidade.
- [X] T025 [US4] Criar `src/app/api/webhooks/asaas/route.ts` (Route Handler, `export const runtime = 'nodejs'`, `export const dynamic = 'force-dynamic'`) conforme [asaas-integration.md](./contracts/asaas-integration.md) §2: `POST` lê header `asaas-access-token` e compara com `ASAAS_WEBHOOK_TOKEN` (401 se inválido; 503 se env não configurado); parse JSON e valida `id` (400 se inválido); persiste em `faturamento_asaas_eventos_webhook` com `INSERT ... ON CONFLICT (asaas_event_id) DO NOTHING` (`situacao='recebido'`, `payload`, `evento`, `asaas_payment_id`); se duplicado: consulta situação — `processado`/`ignorado` → `200 { received: true, duplicate: true }` sem processar; `erro`/`recebido` antigo → reabre (`situacao='recebido'`, `erro=NULL`, `processado_em=NULL`) e agenda novamente (`200 { received: true, reprocessando: true }`); se inseriu, agenda `after(() => processarEventoWebhookAsaas(eventoId))` importado de `next/server` (`src/lib/asaas-webhook.ts`) e responde `200 { received: true }`; em falha de banco responde `500`; nunca expor segredo/dados sensíveis em log/resposta.
- [X] T026 [US4] Atualizar `src/lib/actions/faturamento-asaas.ts` adicionando `listarEventosWebhookComErro(schoolId, pessoaId?)` e `reprocessarEventoWebhookAsaas(eventoId, pessoaId?)` conforme [faturamento-actions.md](./contracts/faturamento-actions.md) §3: permissão de visualização de Faturamento para listar (escopo por `school_id`; superadmin vê sem escola); `reprocessar` exige `validarPermissaoEstrita(pessoaId, 'faturamento.cobrancas', 'editar')`, valida escola derivada (`school_id`/mensalidade do payment; evento sem escola/payment conhecido exige superadmin), reabre evento em `erro` (`situacao='recebido'`, `erro=NULL`, `processado_em=NULL`) e chama `processarEventoWebhookAsaas(eventoId, { forcar: true })`, retornando `{ ok, motivo?, proximoPasso? }` e auditando em `Faturamento` com o usuário que acionou; erros do provedor sanitizados.
- [X] T027 [US4] Atualizar `src/lib/actions/faturamento.ts` (`getVisaoGeral`) e `src/components/faturamento/visao-geral-client.tsx`: incluir pendências adicionais conforme [data-model.md](./data-model.md) §6 — `sync_asaas` (contagem de operações `pendente`/`erro` abertas no ambiente atual + eventos de webhook em `erro`; ação "Ver pendências de sincronização", `href: '/faturamento?pendencia=sync-asaas'`) e `estorno_chargeback` (mensalidades com `asaas_status` problemático; ação "Ver cobranças com estorno/chargeback", `href: '/faturamento/cobrancas?asaasSituacao=estorno_chargeback'`); atualizar `ROTULO_PENDENCIA` para os novos tipos; manter pendências existentes e permissões; (o dialog de pendências é concluído em T032/US5).

**Checkpoint**: US4 funcional e testável isoladamente (quickstart §5); pagamentos atualizam automaticamente, eventos são idempotentes e reprocessáveis, pendência/filtro de estorno operantes.

---

## Phase 7: User Story 5 - Manter o Asaas coerente com as alterações locais (Priority: P3)

**Goal**: Sincronizar alterações locais (baixa manual, isenção, cancelamento, atualização/exclusão de plano, saída, troca/remoção de responsável) com cobranças externas pendentes, com outbox durável, erro visível e reprocessamento (operações e eventos de webhook em erro).

**Independent Test**: Executar quickstart §6: baixar/isentar/cancelar mensalidade enviada e conferir `DELETE` no Sandbox; alterar plano e conferir `PUT`; saída cancelar futuras; excluir plano com falha simulada gera erro/pendência; reprocessar via linha/plano e via dialog `?pendencia=sync-asaas` (operações e eventos de webhook em erro) sem duplicar.

### Implementation for User Story 5

- [X] T028 [US5] Atualizar `src/lib/actions/faturamento.ts` para enfileirar e tentar processar operações Asaas conforme [data-model.md](./data-model.md) §4.3 e [faturamento-actions.md](./contracts/faturamento-actions.md) §2: em `baixarMensalidades`, para cada mensalidade baixada que possua `asaas_payment_id` em ambiente atual com status operacional (não pago/estornado), enfileirar `cancelar` com snapshot e tentar executar após a baixa local; em `isentarMensalidades`/`cancelarMensalidades`, mesmo fluxo; em `atualizarPlano`, antes/depois das mutações de mensalidades, enfileirar `atualizar` para pendentes enviadas com novo `valor`/`vencimento` e `cancelar` para competências removidas/canceladas; em `excluirPlano`, enfileirar `cancelar` para cobranças externas pendentes antes do delete (usando snapshot que sobrevive ao cascade) e tentar processar; em `tratarSaidaMatricula`, enfileirar `cancelar` para futuras canceladas enviadas; nunca desfazer a operação local se a externa falhar; preservar permissões/auditoria existentes e adicionar auditoria das operações; chamar helpers de `asaas-integracao.ts` (T007).
- [X] T029 [US5] Atualizar `src/lib/actions/faturamento-asaas.ts` adicionando `reprocessarSincronizacaoAsaas(alvo: { mensalidadeId?: string; operacaoId?: string }, pessoaId?)` conforme [faturamento-actions.md](./contracts/faturamento-actions.md) §3: permissão `faturamento.cobrancas` `editar`, validar escopo de escola, localizar operações `erro`/`pendente` do alvo (incluindo órfãs `mensalidade_id NULL` via snapshot `payload`), reabrir para `pendente`/`processando`, executar com `executarOperacaoAsaas` (T007), atualizar resultado/erro/`tentativas`/`processado_em` e auditar em `Faturamento` com o usuário; retornar `{ ok, motivo?, proximoPasso?, operacao? }`; adicionar `reprocessarOperacoesPendentesAsaas(schoolId, pessoaId?)` se necessário para o dialog de pendências; garantir que erro de provedor não vaze segredo.
- [X] T030 [US5] Atualizar `src/components/faturamento/cobrancas-client.tsx`: exibir estado "Erro de sincronização" e ação **"Reprocessar sincronização"** por linha/card quando aplicável (`sincronizacao.estado === 'erro_sincronizacao'` ou operação pendente da mensalidade), chamando `reprocessarSincronizacaoAsaas({ mensalidadeId })`, com toast/resultado e recarregamento via `useListagem`; manter seleção/estado ao falhar; não duplicar lógica de envio.
- [X] T031 [P] [US5] Atualizar `src/components/faturamento/plano-dialog.tsx` e `src/components/matriculas/plano-cobranca-card.tsx`: exibir erro de sincronização por mensalidade e botão **"Reprocessar sincronização"** (quando erro/pendente) chamando `reprocessarSincronizacaoAsaas` com feedback e recarga do plano; manter `SincronizacaoAsaasBadge`, link da fatura, copiar link e ações existentes.
- [X] T032 [US5] Criar `src/components/faturamento/pendencias-sincronizacao-dialog.tsx` e integrar em `src/components/faturamento/visao-geral-client.tsx`: dialog aberto por `?pendencia=sync-asaas` (lido via `useTabSearchParams`, mesma abordagem de T017) com duas seções — **Operações pendentes/erro** (`listarOperacoesPendentesAsaas`: aluno/mensalidade/plano, ação, erro, tentativas, data, botão "Reprocessar" → `reprocessarSincronizacaoAsaas({ operacaoId })`) e **Eventos de webhook com erro** (`listarEventosWebhookComErro`: evento, cobrança, erro, recebido em, botão "Reprocessar" → `reprocessarEventoWebhookAsaas(eventoId)`); botão opcional "Reprocessar todos"; estados vazios próprios por seção/geral; recarregar Visão Geral/pendências após reprocessar; limpar query param ao fechar; manter demais pendências e o `AlunosSemResponsavelDialog` de T016 convivendo no mesmo fluxo de URL.

**Checkpoint**: US5 funcional e testável isoladamente (quickstart §6); operações locais refletidas no Sandbox com recuperação de falhas (operações + eventos de webhook).

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Validação final, build e documentação.

- [X] T033 Executar `npx tsc --noEmit`, `npx eslint` nos arquivos novos/alterados e `npx next build`; corrigir erros de tipo/build e evitar novos achados de lint (baseline pré-existente preservada), garantindo que `'use server'` só exporte funções async e que imports server-only (`asaas.ts`, `asaas-integracao.ts`, `asaas-webhook.ts`, webhook route) não vazem para componentes client.
- [X] T034 [P] Validar o [quickstart.md](./quickstart.md) §1–§7 no ambiente Sandbox (executar os cenários manuais; se o túnel/webhook não estiver disponível no ambiente, registrar explicitamente o que ficou pendente) e auditar segurança: nenhum `aact_`/chave em client/logs, nenhum dado de cartão em tabela do SGE, permissões negadas corretamente no servidor, auditoria gravada para vínculos/clientes/cobranças/envios/sincronização/webhook/reprocessamento; revisar mensagens e tokens visuais.
- [X] T035 [P] Atualizar `AGENTS.md` (bloco de progresso do projeto) com o resumo da spec 055 implementada: arquivos/migrations aplicáveis via SQL Editor (`patch_responsavel_financeiro.sql`, `asaas_integracao.sql`), actions/rotas/componentes criados, decisões de integração Sandbox e pendências de QA; manter o bloco `SPECKIT` apontando para o plano da spec 055.

**Checkpoint**: Build verde, documentação atualizada e homologação registrada.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sem dependências.
- **Foundational (Phase 2)**: depende do Setup — bloqueia todas as histórias; inclui a outbox/helpers (`asaas-integracao.ts`) para que US1 e US3 não dependam entre si.
- **US1 (Phase 3, P1)**: depende apenas da fundação; entrega o MVP cadastral (responsável financeiro único + planos usando-o e outbox de cancelamento pronta).
- **US2 (Phase 4, P1)**: depende de US1 (precisa de `responsavel_financeiro` e ações de vínculo) e da fundação; pode ser validada isoladamente após US1.
- **US3 (Phase 5, P2)**: depende da fundação + US1 (responsável financeiro); usa tabelas/campos Asaas criados na fundação; não depende visualmente de US2, mas o envio deve bloquear aluno sem responsável.
- **US4 (Phase 6, P2)**: depende de US3 (cobranças com `asaas_payment_id`) e da fundação; a ação de reprocessar eventos usa `faturamento-asaas.ts` de US3.
- **US5 (Phase 7, P3)**: depende de US3 (helpers/ações de envio/reprocessar) e US4 (pendências/eventos e status); reutiliza `getVisaoGeral` de US2/US4.
- **Polish (Phase 8)**: depende de todas as histórias desejadas.

### User Story Dependencies

- **US1 (P1)**: pode começar após Phase 2 — sem dependência de outra história (T008 antes de T009).
- **US2 (P1)**: depende de US1 (vínculo financeiro) para contagem/lista fazerem sentido; integra com US1.
- **US3 (P2)**: depende de US1 para derivar responsável financeiro e de Phase 2; entrega valor sem depender de US2.
- **US4 (P2)**: depende de US3 para haver cobranças externas a conciliar.
- **US5 (P3)**: depende de US3/US4 e de US1 (troca/remoção de responsável).

### Within Each User Story

- Migrations/helpers/tipos primeiro; actions depois; UI por último; integração e auditoria junto das actions.
- Sem tarefas de teste automatizado (projeto sem suíte); validação por build/lint e quickstart.
- Ordem interna de US1: T008 → T009 → T010 → T011 → T012 → T013 → T014 (T010 pode ser preparada em paralelo a T009 usando o contrato das actions; T012 depende do contrato de `initialTab`/`retornoHref` de T011).

### Parallel Opportunities

- T001, T002, T003, T004, T006 (arquivos independentes na fundação/setup; T002/T003 migrations independentes).
- T010 e T012 podem ser desenvolvidos em paralelo a T009/T011 com contrato acordado (arquivos diferentes), desde que os exports/props esperados sejam respeitados.
- T021 (badge) é independente e pode rodar em paralelo a T019–T020.
- Na Polônia, T034 e T035 podem rodar em paralelo após T033.

---

## Parallel Example: User Story 1

```bash
# Podem ser preparados em paralelo (arquivos diferentes) após T008/T009 definirem o contrato:
Task: "T010 [US1] Criar src/components/usuarios/aluno-responsaveis-fields.tsx"
Task: "T012 [US1] Atualizar src/app/(app)/gestao-usuarios/usuarios/page.tsx"
# Em sequência: T008 → T009 → T011 → T013 → T014
```

## Parallel Example: User Story 3

```bash
# Após T019/T020:
Task: "T021 [P] [US3] Estender src/components/faturamento/situacao-badge.tsx"
# T022 e T023 depois de T020/T021
```

---

## Implementation Strategy

### MVP First (User Story 1 + US2)

1. Completar Phase 1 (Setup) e Phase 2 (Foundational, incluindo T007 `asaas-integracao.ts`).
2. Implementar US1 (responsável financeiro único + plano derivado) e validar quickstart §1 e §3.
3. Implementar US2 (pendência acionável + dashboard + registry) e validar quickstart §2.
4. **STOP and VALIDATE**: base cadastral e pendência prontas para a integração.

### Incremental Delivery

1. Setup + Foundational → migrations/tipos/client/outbox prontos.
2. US1 → responsável financeiro único (MVP cadastral).
3. US2 → pendência acionável com deep link/retorno e Dashboard.
4. US3 → envio ao Asaas Sandbox (customer + cobrança + link/status/cópia).
5. US4 → webhook idempotente, reprocessamento de eventos e atualização de pagamentos.
6. US5 → sincronização das alterações locais + reprocessamento (operações + eventos).
7. Polish → build, quickstart, documentação.

### Parallel Team Strategy

- Fundação: T002/T003/T004/T006 em paralelo; T005 após T004; T007 após T005/T006.
- US1: T010/T012 em paralelo com T009/T011; depois T013–T014.
- US3: T021 em paralelo com actions T019–T020; depois UI T022–T023.
- US4/US5 são sequenciais entre si (US4 entrega webhook/reprocessamento de eventos; US5 consome status/outbox); partes independentes podem ser paralelizadas (UI de reprocessar T030/T031 vs. backend T028/T029).

---

## Notes

- [P] = arquivos diferentes, sem dependência de task incompleta.
- [Story] mapeia a tarefa à história do `spec.md` para rastreabilidade.
- Migrations são manuais (SQL Editor): T002 e T003 devem ser aplicadas antes de testar as histórias; registrar como pendentes no `AGENTS.md` se o ambiente ainda não as tiver.
- Respeitar convenções do projeto: `'use server'` somente funções async; helpers puros/neutros sem `'use server'`; service_role somente no servidor; tokens do design system; sem `confirm()` nativo; `academico_anos_letivos.status` (não `ativo`).
- Antes de alterar route handler/webhook, consultar `node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md` e `.../04-functions/after.md` (Next 16.2.4).
- Nunca commitar `.env.local` nem expor `ASAAS_API_KEY`/`ASAAS_WEBHOOK_TOKEN`; nenhum dado de cartão no SGE.
- Campos persistidos usam `sincronizado_em` (não `asinronizado_em`); `asaas_customer_id` de `faturamento_planos` é legado e o vínculo ativo fica em `faturamento_asaas_clientes`.
- O card do Dashboard só aparece se `financeiro.pendencia-responsavel` estiver registrado em `src/lib/dashboard-config.ts` e `visivel(id)` for verdadeiro; o dialog de pendências de sincronização cobre operações e eventos de webhook em erro.
