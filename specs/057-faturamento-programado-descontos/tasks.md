---
description: "Task list for feature 057-faturamento-programado-descontos"
---

# Tasks: Faturamento Programado por Mês, Antecipação Manual e Descontos

**Input**: Design documents from `/specs/057-faturamento-programado-descontos/`

**Prerequisites**: `plan.md` (required), `spec.md` (required), `research.md`, `data-model.md`, `contracts/`, `quickstart.md`

**Tests**: O projeto não possui suíte automatizada e a spec não solicita TDD; não há tarefas de testes unitários obrigatórias. A validação ocorre pelo quality gate (`tsc`, `eslint`, `next build`), smoke Node dos helpers puros e pelos cenários A–F do `quickstart.md` (Fase Final).

**Organization**: Tarefas agrupadas por história de usuário (US1–US6) para implementação e validação independentes; prioridade conforme `spec.md` (US1–US4 P1, US5–US6 P2).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Pode rodar em paralelo (arquivos diferentes, sem dependência de tarefa incompleta)
- **[Story]**: História de usuário (`[US1]`…`[US6]`); Setup, Foundational e Polish não têm story label
- Cada descrição inclui o caminho exato do arquivo

## Path Conventions

- Aplicação única full-stack Next.js: `src/`, `supabase-migrations/`, `specs/057-faturamento-programado-descontos/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Migration aditiva (schema, outbox, recurso de permissão) e aplicação manual no Supabase.

- [X] T001 Criar `supabase-migrations/patch_faturamento_programado_descontos.sql` conforme `data-model.md`: colunas `valor_original`, `desconto_valor`, `desconto_percentual`, `desconto_motivo`, `desconto_aplicado_por`, `desconto_aplicado_em`, `cobranca_antecipada_id` em `faturamento_mensalidades` (+ índice parcial); tabela `faturamento_cobrancas_antecipadas` com checks/índices/trigger `updated_at` e comentários; colunas `cobranca_antecipada_id`, `prioridade`, `vencimento` e constraint `acao` ampliada em `faturamento_asaas_operacoes`; índices `idx_fat_asaas_ops_fila_prioridade` e unique parcial `uq_fat_asaas_ops_antecipada_aberta`; backfill de `vencimento` das operações existentes; seed do recurso `faturamento.descontos` + auto-grant aos perfis com `faturamento.cobrancas` `editar=true`.
- [ ] T002 Aplicar manualmente `supabase-migrations/patch_faturamento_programado_descontos.sql` no SQL Editor do Supabase e confirmar tabela/colunas/índices/recurso criados (depende de T001). *(Passo manual do usuário; a implementação de código pode avançar antes.)*

**Checkpoint**: Migration pronta e aplicada; recurso de permissão disponível.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Base compartilhada de cálculo puro, tipos, estado de sincronização, badges e extensão do outbox/derivação Asaas. Deve ser concluída antes das histórias.

**⚠️ CRITICAL**: Nenhuma história inicia antes desta fase.

- [X] T003 [P] Adicionar helpers puros de janela em `src/lib/faturamento-calculo.ts`: `DIAS_ANTECEDENCIA_ENVIO = 15`, `dataDisponibilidadeEnvio(vencimento)` (vencimento − 15 dias ISO), redefinir `estaNaJanelaAutomatica(vencimento, hoje)` para `hoje >= vencimento − 15 dias` e criar `estaProgramada(vencimento, hoje)` (`hoje < vencimento − 15 dias`), preservando `derivarSituacaoMensalidade`/`derivarSituacaoMatricula` (situação local inalterada).
- [X] T004 [P] Criar `src/lib/faturamento-descontos-calculo.ts` (módulo neutro, sem `'use server'`): `distribuirDesconto` (modo percentual/valor fixo, arredondamento em centavos e ajuste na última mensalidade para total exato, validações de valor), `somarTotais`, `sugerirVencimentoConsolidada(vencimentos, hoje)` (`max(1º vencimento, hoje)`), `descreverCobrancaConsolidada` (`Mensalidades MM/AAAA a MM/AAAA - Escola - Aluno` + `(pagamento antecipado com desconto)` quando houver desconto, truncando em 500).
- [X] T005 [P] Estender `src/lib/faturamento-tipos.ts`: `SincronizacaoAsaas` += `'programada'`; `StatusSincronizacaoAsaas` += `disponivel_em: string | null`; `EstadoFaturaPortal` += `'programada' | 'cobranca_antecipada'`; novos tipos `ModoDesconto`, `FormatoCobranca`, `DescontoInfo`, `CobrancaAntecipadaResumo`, `CobrancaAntecipadaPortal`, `MensalidadeElegivelAjuste`, `PreviaDesconto`, `ResultadoDesconto`, `ResultadoAntecipacao`; campos novos em `MensalidadeFinanceiraPortal` (`valorOriginal`, `descontoValor`, `descontoPercentual`, `disponivelEm`) e `PlanoFinanceiroPortal` (`cobrancasAntecipadas`).
- [X] T006 [P] Atualizar `src/lib/asaas-status.ts`: rótulo `programada: 'Programada'`; `derivarSincronizacaoAsaas` aceita `vencimento` e `hoje`, retornando `programada` com `disponivel_em = dataDisponibilidadeEnvio(vencimento)` e `acao_pendente = null` quando pendente sem pagamento/operação aberta e fora da janela, respeitando a precedência do contrato `contracts/faturamento-programado-fila.md`.
- [X] T007 [P] Atualizar `src/lib/asaas-integracao.ts`: `obterEstadosSincronizacaoAsaas` seleciona `vencimento` e passa a `derivarSincronizacaoAsaas`; `OperacaoAsaasRow`/`enfileirarOperacaoAsaas` aceitam `cobrancaAntecipadaId?`, `prioridade?`, `vencimento?` e as ações `'enviar_antecipada' | 'cancelar_antecipada'` (inserindo as novas colunas); incluir `disponivel_em: null` nos fallbacks de `StatusSincronizacaoAsaas` do próprio arquivo.
- [X] T008 [P] Atualizar `src/components/faturamento/situacao-badge.tsx`: incluir `programada` em `STATUS_SINCRONIZACAO_ASAAS` (status `muted`/`info`) e no ícone (`CalendarClock`), mantendo `SincronizacaoAsaasBadge` compatível; preparar badge/estado `Em cobrança antecipada` reutilizável pelo portal/plano.
- [X] T009 Propagar o novo campo obrigatório `disponivel_em: null` nos fallbacks/casts de `StatusSincronizacaoAsaas` em `src/lib/actions/faturamento.ts`, `src/lib/actions/faturamento-asaas.ts` e demais call-sites apontados pelo `tsc` (depende de T005).

**Checkpoint**: Helpers puros, tipos, estado Programada e outbox estendido prontos — histórias podem iniciar.

---

## Phase 3: User Story 1 - Faturas enviadas ao provedor conforme o mês de pagamento (Priority: P1) 🎯 MVP

**Goal**: Enviar automaticamente ao Asaas somente mensalidades com vencimento a até 15 dias (priorizando a janela corrente e limitando vencidas antigas em lotes); futuras fora da janela aparecem como "Programada" (com data de disponibilidade) no SGE e no Portal, sem ação de pagamento; descrição sem "(vencimento original: ...)".

**Independent Test**: Matricular aluno em maio com plano maio–dezembro (ou usar aluno com mensalidades futuras) e verificar que só a mensalidade na janela é enviada, as demais aparecem como "Programada" + "Disponível a partir de dd/mm/aaaa" em Cobranças e no Portal; ao atingir `vencimento − 15 dias`, a mensalidade é preparada/enviada sozinha e o link aparece; descrição da fatura nova não contém "(vencimento original: ...)".

### Implementation for User Story 1

- [X] T010 [US1] Remover o complemento de vencimento original em `src/lib/asaas-integracao.ts`: `montarPayloadCobranca` passa a gerar apenas `Mensalidade MM/AAAA - Escola - Aluno` (remover `formatarDataBR` e lógica condicional), mantendo `dueDate = adequarVencimentoAsaas(vencimento, hoje)`.
- [X] T011 [US1] Ajustar `src/lib/asaas-fila.ts`: elegibilidade automática por `estaNaJanelaAutomatica` (pré-filtro SQL `vencimento <= hoje + 15 dias` em `carregarMensalidadesPorPlanos` e checagem final; caminho explícito por `mensalidadeIds` sem janela); gravar `prioridade` (1 = `vencimento >= primeiro dia do mês corrente`; 2 = vencidas de meses anteriores) e `vencimento` no outbox; em `selecionarCandidatas`, ordenar pendentes por `prioridade ASC, vencimento ASC, created_at ASC` e limitar `prioridade=2` a `LIMITE_VENCIDAS_ANTIGAS_POR_CICLO=5` por ciclo, preservando backoff/teto/stale.
- [X] T012 [US1] Ajustar limites/lotes do processamento mantendo rotas e autenticação: `src/app/api/cron/asaas/route.ts` com `limiteItens=30`, `orcamentoMs=50000` (rota já tem `maxDuration=60`); revisar `src/app/api/asaas/fila/route.ts` e `src/lib/actions/faturamento-asaas.ts` (`processarFilaAsaasAutomatica`) para manter lotes oportunistas pequenos e prioridade 0 em envios manuais (depende de T011).
- [X] T013 [P] [US1] Atualizar `src/components/faturamento/cobrancas-client.tsx`: exibir "Programada" com texto secundário "Disponível a partir de dd/mm/aaaa" (via `sincronizacao.disponivel_em`), esconder "Reprocessar"/"Enviar" quando estado `programada` e manter "Preparando fatura" sem ação manual indevida.
- [X] T014 [US1] Atualizar `src/lib/actions/portal-financeiro.ts`: derivar estado `programada` com `disponivelEm = dataDisponibilidadeEnvio(vencimento)` para pendentes fora da janela (sem operação aberta/responsável pendente/fatura disponível); em `prepararFaturaPortal`, retornar `{ estado: 'programada', invoiceUrl: null }` sem enfileirar quando fora da janela; estender `MensalidadeFinanceiraPortal` com `disponivelEm`.
- [X] T015 [US1] Atualizar `src/components/portal/financeiro-portal.tsx`: `rotuloEstadoFatura`/`EstadoFaturaBadge` com "Programada" (ícone `CalendarClock` + status `info`/`muted`) e texto "Disponível para pagamento a partir de dd/mm/aaaa"; não exibir botão "Preparar fatura"/"Abrir fatura" em `programada` (depende de T014).
- [X] T016 [US1] Revisar/os gatilhos de enfileiramento automático (`src/lib/faturamento-automatico.ts`, `src/lib/actions/faturamento.ts` `salvarConfiguracao`/`criarPlanoIndividual`/`atualizarPlano`, `src/lib/actions/matriculas.ts`, `src/lib/actions/matriculas-plano.ts`, `src/lib/actions/people.ts`) para confirmar que só enfileiram a janela via `asaas-fila.ts`, que envio manual explícito continua funcionando e que nenhuma leitura de tela chama o provedor.

**Checkpoint**: US1 funcional e testável isoladamente (janela, Programada no SGE/Portal, remoção do sufixo, lote priorizado).

---

## Phase 4: User Story 2 - Secretaria antecipa manualmente faturas futuras (Priority: P1)

**Goal**: Permitir à secretaria com permissão antecipar uma mensalidade ou bloco "Programada"/pendente, individualmente, com diálogo de confirmação e envio imediato ao provedor (a opção de fatura única consolidada é entregue na US4).

**Independent Test**: Selecionar uma ou mais mensalidades "Programada" em Cobranças, acionar "Antecipar", cancelar o diálogo (nada muda) e depois confirmar; verificar que vão para "Preparando fatura"/"Enviada ao Asaas", que o portal passa a exibir "Abrir fatura" e que perfil sem `faturamento.descontos` não vê/executa a ação.

### Implementation for User Story 2

- [X] T017 [US2] Em `src/lib/asaas-fila.ts`, adicionar fluxo de enfileiramento para antecipação individual (`enfileirarAntecipacaoIndividual({ schoolId, mensalidadeIds, pessoaId? })` ou parâmetro dedicado em `enfileirarCobrancasAutomaticas`) com `payload.origem='manual_antecipada'`, `prioridade=0`, `vencimento`, validações de plano ativo/pendência/sem cobrança ativa/sem grupo, sem duplicar cobrança (depende de T011).
- [X] T018 [US2] Criar `src/lib/actions/faturamento-descontos.ts` (`'use server'`, apenas funções async): helper de permissão/escopo (`faturamento.descontos` `editar` via `validarPermissaoEstrita` + validação de escola no padrão de `faturamento-asaas.ts`), `listarMensalidadesElegiveisAjuste(planoId, pessoaId?)` (retorna meses com situação/valor/desconto/grupo/programada/elegibilidade/motivo, ordenados por competência) e `anteciparMensalidades({ schoolId, mensalidadeIds, pessoaId? })` (valida, enfileira prioridade 0, processa via `processarFilaAsaas({ schoolId, apenasMensalidadeId, limiteItens:1, orcamentoMs:15000 })`, retorna `ResultadoAntecipacao`, audita `antecipacao_cobranca`) (depende de T017).
- [X] T019 [US2] Criar `src/components/faturamento/desconto-antecipacao-dialog.tsx` com o modo **antecipação**: carrega meses elegíveis via action, permite marcar/desmarcar meses pendentes, mostra aluno/plano/competências, escolhe formato "Cobrar individualmente" (formato "fatura única" entra na US4), exibe etapa de confirmação, estados de carregamento/erro/sucesso, layout `DialogContent p-0 gap-0 flex flex-col max-h-[90vh]` com body rolável/footer fixo e acessibilidade por teclado (depende de T018).
- [X] T020 [US2] Integrar em `src/components/faturamento/cobrancas-client.tsx`: ação "Antecipar" por linha (estado `programada`/pendente) e na barra de seleção quando houver selecionados, condicionada a `pode.editar('faturamento.descontos')`, abrindo `desconto-antecipacao-dialog` e recarregando a lista ao concluir; esconder ação para `em cobrança antecipada`/não pendente (depende de T019).

**Checkpoint**: US2 funcional e testável isoladamente (antecipação individual manual com confirmação/permissão/reflexo no portal).

---

## Phase 5: User Story 3 - Desconto manual em mensalidade ou bloco mantendo faturas mensais (Priority: P1)

**Goal**: Aplicar desconto manual (`%` ou `R$`, motivo obrigatório) em mensalidade/bloco pendente mantendo faturas mensais, com valor original/desconto/final visíveis, atualização das cobranças externas individuais pendentes, remoção auditada e bloqueios em meses pagos/cobertos.

**Independent Test**: Aplicar 10% em 3 mensalidades de R$ 800 e conferir R$ 720 em cada uma com valor original/desconto/motivo/autoria em Cobranças/plano e na Visão Geral/Portal; aplicar em mensalidade já enviada e conferir atualização da cobrança externa sem duplicar; remover desconto de mês pendente; tentar incluir mês pago (bloqueado).

### Implementation for User Story 3

- [X] T021 [US3] Em `src/lib/actions/faturamento-descontos.ts`, implementar `previsualizarDesconto`, `aplicarDesconto` (formato `'mensal'`) e `removerDesconto` conforme `contracts/faturamento-descontos-actions.md`: validação de permissão/escopo/motivo, revalidação de elegibilidade antes de gravar, distribuição via `faturamento-descontos-calculo.ts`, persistência de `valor_original`/`desconto_valor`/`desconto_percentual`/`valor`/motivo/autor/data, atualização de cobranças individuais pendentes via outbox `atualizar` (falha fica rastreável), bloqueio de pagos/cancelados/isentos/cobertos por grupo e auditoria `desconto_aplicado`/`desconto_removido`.
- [X] T022 [US3] Estender `src/lib/actions/faturamento.ts`: `listarCobrancas` seleciona novas colunas de desconto e retorna `desconto: DescontoInfo | null` em `CobrancaItem` (nomes de `desconto_aplicado_por` resolvidos em lote, sem N+1); `getPlanoPorMatricula` retorna campos de desconto em cada mensalidade; atualizar tipos `CobrancaItem`/`PlanoDetalhado` (depende de T005).
- [X] T023 [US3] Estender `src/components/faturamento/desconto-antecipacao-dialog.tsx` com o modo **desconto**: seleção de meses, alternância `%`/`R$`, valor, motivo obrigatório (`Textarea`), prévia via `previsualizarDesconto` (total original/desconto/final e valor final por mês), formato "Manter faturas mensais", validação de erros e confirmação (depende de T019, T021).
- [X] T024 [US3] Atualizar `src/components/faturamento/cobrancas-client.tsx`: coluna Valor com valor final e linha secundária "De R$ X · desconto R$ Y" (quando houver desconto); ações "Aplicar desconto" (barra de seleção, condicionada a `pode.editar('faturamento.descontos')`) e "Remover desconto" (itens com desconto pendente, com motivo/confirmação) integradas ao diálogo/action, recarregando a lista (depende de T023).
- [X] T025 [P] [US3] Atualizar `src/components/faturamento/plano-dialog.tsx` e `src/components/matriculas/plano-cobranca-card.tsx`: exibir valor final e indicação de desconto/original quando presentes, mantendo badges/estados (Programada) e ações existentes sem quebrar o fluxo de plano individual (depende de T022).
- [X] T026 [US3] Proteger fluxos existentes contra sobrescrita de desconto: em `src/lib/actions/matriculas-plano.ts`, `tentarRecalcularPlanoPadrao` retorna `false` se houver mensalidade com `desconto_valor > 0`/`valor_original` preenchido (ou grupo/operação de grupo); em `src/lib/actions/faturamento.ts`, `atualizarPlano` não sobrescreve `valor`/vencimento de meses com desconto (preserva `valor_original`/`valor` atuais).

**Checkpoint**: US3 funcional e testável isoladamente (desconto percentual/valor fixo, remoção, sincronização externa, bloqueios e proteção do recálculo).

---

## Phase 6: User Story 4 - Cobrança antecipada consolidada de um bloco com desconto (Priority: P1)

**Goal**: Cobrar um bloco de meses em uma única fatura no Asaas pelo valor final (com ou sem desconto), agrupando os meses ("Em cobrança antecipada"), cancelando faturas individuais pendentes antes, marcando todos os meses como pagos no webhook e desagrupando em cancelamento.

**Independent Test**: Selecionar 6 mensalidades de R$ 800, aplicar 10% (R$ 4.320) e escolher fatura única; conferir uma única cobrança no Asaas com descrição do bloco, meses como "Em cobrança antecipada" e cartão com link; simular pagamento no Sandbox e confirmar 6 meses "Paga"; cancelar outro grupo e confirmar retorno dos meses à programação sem duplicar cobranças.

### Implementation for User Story 4

- [X] T027 [US4] Implementar em `src/lib/asaas-integracao.ts` as operações de grupo: `executarEnvioAntecipada` (carrega grupo + meses vinculados, valida pendência, garante cliente Asaas do responsável financeiro, reconcilia por `externalReference = cobranca.id`, cria cobrança única com `value = valor_final`, `dueDate = adequarVencimentoAsaas(vencimento, hoje)`, `billingType='UNDEFINED'`, descrição via `descreverCobrancaConsolidada`; grava `asaas_payment_id`/`invoice_url`/`asaas_status`/`ambiente`/`situacao='enviada'` no grupo; audita) e `executarCancelamentoAntecipada` (bloqueia grupo pago, cancela cobrança no provedor, marca `cancelada`/`DELETED`), com dispatch em `executarOperacaoAsaas` e encerramento de erros antigos do mesmo grupo/ação/ambiente.
- [X] T028 [US4] Em `src/lib/actions/faturamento-descontos.ts`, implementar `criarCobrancaAntecipada` (também chamada por `aplicarDesconto` com `formato: 'consolidada'`), `cancelarCobrancaAntecipada` e `reprocessarCobrancaAntecipada`: validações/permissão/escopo/motivo/vencimento `>= hoje`, cálculo/distribuição do desconto, criação do grupo `pendente` + vínculo dos meses + campos de desconto/valor final, cancelamento síncrono (outbox `cancelar`) de cobranças individuais pendentes dos meses e encerramento de `enviar` abertos, enfileiramento `enviar_antecipada` prioridade 0 e processamento imediato, retorno do grupo atualizado, auditoria (`cobranca_antecipada_criada`/`cancelada`/`reprocessar_cobranca_antecipada`).
- [X] T029 [US4] Atualizar `src/lib/asaas-webhook.ts`: localizar grupo em `faturamento_cobrancas_antecipadas` por `asaas_payment_id` ou `id = externalReference` antes do lookup de mensalidade; em pagamento confirmado/recebido, atualizar grupo (`situacao='paga'`, status/link) e todas as mensalidades vinculadas (`situacao='pago'`, mesma `pago_em`, `forma_baixa='Asaas'`, sem regredir pagas) de forma idempotente; em `PAYMENT_DELETED`/cancelamento, marcar grupo `cancelada` e desvincular meses mantendo valores finais; em estorno/chargeback, propagar status problemático ao grupo/meses; auditar e manter `asaas_event_id` idempotente.
- [X] T030 [US4] Integrar grupo nas ações existentes: `src/lib/actions/faturamento.ts` (`listarCobrancas` e `getPlanoPorMatricula` retornam `cobrancaAntecipada`/`cobrancasAntecipadas`; `baixarMensalidades`/`isentarMensalidades`/`cancelarMensalidades` cancelam o grupo pendente e desagrupam meses; `excluirPlano`/`tratarSaidaMatricula` cancelam grupos ativos; `atualizarPlano` bloqueia alteração de valor/meses com grupo ativo e preserva meses com desconto), `src/lib/actions/people.ts` (troca/remoção de responsável financeiro cancela grupo pendente antes de cancelar cobranças individuais) e `src/lib/actions/faturamento-asaas.ts` (envio manual rejeita mensalidade coberta por grupo ativo) (depende de T027, T028).
- [X] T031 [US4] Interface de grupo: criar `src/components/faturamento/cobranca-antecipada-card.tsx` (valor original/desconto/final, competências cobertas, vencimento, situação, "Abrir fatura"/"Copiar link", "Cancelar" com confirmação/motivo, "Reprocessar" em erro); integrar em `src/components/faturamento/cobrancas-client.tsx` (badge "Em cobrança antecipada" nas linhas cobertas, cartão/linha do grupo com ações, ocultar ações individuais conflitantes); estender `desconto-antecipacao-dialog.tsx` com formato "Cobrar bloco em fatura única", campo de vencimento sugerido editável (não aceita passado) e confirmação de cancelamento de faturas individuais; atualizar `src/components/faturamento/pendencias-sincronizacao-dialog.tsx` para incluir operações de grupo em erro/reprocessar (depende de T023, T028).

**Checkpoint**: US4 funcional e testável isoladamente (fatura única, desconto, agrupamento, webhook, cancelamento/reprocessamento e proteções).

---

## Phase 7: User Story 5 - Portal do Responsável reflete programação, desconto e cobrança antecipada (Priority: P2)

**Goal**: Refletir no Financeiro do Portal os valores finais com desconto, o cartão de cobrança antecipada com meses cobertos e os estados "Programada"/"Em cobrança antecipada", mantendo leitura sem chamadas ao provedor e link de pagamento no grupo.

**Independent Test**: Acessar o portal de um aluno com meses programados, desconto aplicado e cobrança antecipada pendente/paga e conferir rótulos, valores (original/desconto/final), ausência de ação em Programada, cartão do grupo com Abrir/Copiar, meses com "Em cobrança antecipada" e atualização após pagamento/cancelamento.

### Implementation for User Story 5

- [X] T032 [US5] Estender `src/lib/actions/portal-financeiro.ts`: selecionar `valor_original`, `desconto_valor`, `desconto_percentual`, `cobranca_antecipada_id`; carregar grupos de `faturamento_cobrancas_antecipadas` por plano em lote e retornar `cobrancasAntecipadas` em `PlanoFinanceiroPortal`; derivar `cobranca_antecipada` para meses cobertos por grupo ativo; expor `valorOriginal`/`descontoValor`/`descontoPercentual` em `MensalidadeFinanceiraPortal`; manter totais somando `valor` final; incluir grupos `pendente`/`preparando` em `temPreparoEmAndamento`; em `prepararFaturaPortal`, retornar `{ estado: 'cobranca_antecipada', invoiceUrl: null }` sem enfileirar (depende de T014, T030).
- [X] T033 [US5] Atualizar `src/components/portal/financeiro-portal.tsx`: cartão de cobrança antecipada no bloco do plano (competências cobertas, valor original/desconto/final, vencimento, situação textual, "Abrir fatura"/"Copiar link", erro genérico orientando secretaria, "Paga" com data); badge "Em cobrança antecipada" nos meses cobertos; linha de desconto "De R$ X por R$ Y" na mensalidade; manter polling de 3 s para `preparando` inclusive grupos; layout responsivo/acessível com rótulo+ícone (depende de T032).
- [X] T034 [US5] Revisar o portal (código/UI) para garantir que não exponha ações de desconto/antecipação/cancelamento, não mostre motivo interno do desconto, não vaze detalhes técnicos de erro do provedor e mantenha acesso negado a aluno sem vínculo/escola errada; ajustar se necessário em `src/lib/actions/portal-financeiro.ts` e `src/components/portal/financeiro-portal.tsx`.

**Checkpoint**: US5 funcional e testável isoladamente no portal (Programada, desconto e cobrança antecipada refletidos com segurança).

---

## Phase 8: User Story 6 - Permissão e auditoria de desconto/antecipação (Priority: P2)

**Goal**: Garantir que somente perfis com `faturamento.descontos` executem desconto/remoção/antecipação/consolidada no servidor e na UI, que o recurso apareça em Perfis e Permissões e que todas as operações financeiras relevantes fiquem auditadas com motivo e valores.

**Independent Test**: Testar com perfil com e sem `faturamento.descontos` (ações visíveis/negadas no servidor), conferir o recurso em Perfis e Permissões e consultar a Auditoria após aplicar/remover desconto, antecipar, criar/cancelar/reprocessar cobrança antecipada e pagar via webhook.

### Implementation for User Story 6

- [X] T035 [US6] Revisar/aplicar a validação de permissão e escopo em todas as ações de `src/lib/actions/faturamento-descontos.ts` (`validarPermissaoEstrita(pessoaId, 'faturamento.descontos', 'editar')` + validação de escola; `listarMensalidadesElegiveisAjuste` com `faturamento.cobrancas` `visualizar`), garantindo que nenhuma ação confie no cliente; verificar que a tela de Perfis e Permissões lista o novo recurso do módulo Faturamento (ajustar catálogo se houver hardcode) (depende de T018, T021, T028).
- [X] T036 [US6] Revisar/completar os registros de auditoria de todas as operações (`desconto_aplicado`, `desconto_removido`, `antecipacao_cobranca`, `cobranca_antecipada_criada`, `cobranca_antecipada_cancelada`, `cobranca_antecipada_paga` no webhook, reprocessamentos) com usuário, escola, aluno/plano, competências, valor original/desconto/final, motivo, formato e `asaas_payment_id` quando houver, usando o framework existente (`registrarAuditoria`/`registrarAuditoriaAgregada`) (depende de T028, T029).
- [X] T037 [US6] Garantir gating consistente na UI com `pode.editar('faturamento.descontos')` em `src/components/faturamento/cobrancas-client.tsx`, `src/components/faturamento/desconto-antecipacao-dialog.tsx`, `src/components/faturamento/plano-dialog.tsx`, `src/components/faturamento/cobranca-antecipacao-card.tsx` e `src/components/matriculas/plano-cobranca-card.tsx` (ações ocultas/desabilitadas sem permissão) e mensagens claras em caso de acesso negado (depende de T031).

**Checkpoint**: US6 funcional e testável isoladamente (permissão server-side + UI, recurso em Perfis e Permissões, auditoria completa).

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: Documentação, quality gate, smoke de regras puras e roteiro de entrega.

- [X] T038 [P] Atualizar `AGENTS.md` (resumo da spec 057 na seção de progresso, incluindo migration pendente e novas regras de janela/desconto/cobrança antecipada) e revisar `specs/057-faturamento-programado-descontos/quickstart.md` para refletir qualquer ajuste de rótulo/comportamento feito na implementação.
- [X] T039 [P] Rodar `npx tsc --noEmit` e `npx eslint` nos arquivos novos/alterados (`src/lib/faturamento-calculo.ts`, `src/lib/faturamento-descontos-calculo.ts`, `src/lib/faturamento-tipos.ts`, `src/lib/asaas-status.ts`, `src/lib/asaas-integracao.ts`, `src/lib/asaas-fila.ts`, `src/lib/asaas-webhook.ts`, `src/lib/actions/faturamento-descontos.ts`, `src/lib/actions/faturamento.ts`, `src/lib/actions/portal-financeiro.ts`, `src/components/faturamento/*.tsx`, `src/components/portal/financeiro-portal.tsx`) e corrigir erros/achados novos (baseline de `any`/`set-state-in-effect` permitido apenas onde já existia).
- [X] T040 [P] Rodar `npx next build` e confirmar build verde com as mesmas rotas (sem novas rotas/dependências npm/variáveis de ambiente).
- [X] T041 [P] Executar smoke Node dos helpers puros (`estaNaJanelaAutomatica`/`estaProgramada`/`dataDisponibilidadeEnvio`, distribuição de desconto percentual/valor fixo com total exato, `sugerirVencimentoConsolidada`, `descreverCobrancaConsolidada`, descrição sem "(vencimento original: ...)") com asserts e conferir por revisão que leituras de Cobranças/Configuração/Visão Geral/Portal não chamam o Asaas.
- [X] T042 Validar o roteiro `specs/057-faturamento-programado-descontos/quickstart.md` (revisão final de aderência aos critérios de aceite), confirmar que a migration `supabase-migrations/patch_faturamento_programado_descontos.sql` foi aplicada no SQL Editor e registrar no relatório final o que o usuário deve validar após o deploy (cenários A–F).

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: T001 → T002 (aplicação manual da migration; não bloqueia codificação das fases seguintes, mas é obrigatória antes da validação E2E).
- **Foundational (Phase 2)**: T003–T008 podem rodar em paralelo; T009 depende de T005. Bloqueia todas as histórias.
- **User Story 1 (Phase 3, P1)**: T010, T011, T013 após Foundational; T012 depende de T011; T014 → T015; T016 depende de T011. Entrega o MVP.
- **User Story 2 (Phase 4, P1)**: T017 depende de T011; T018 depende de T017; T019 depende de T018; T020 depende de T019 (e T013 para UI de Programada).
- **User Story 3 (Phase 5, P1)**: T021 depende de T004/T018 (módulo de actions e helper puro); T022 depende de T005; T023 depende de T019/T021; T024 depende de T023; T025 depende de T022; T026 depende de T021.
- **User Story 4 (Phase 6, P1)**: T027 depende de T007/T004; T028 depende de T027/T021; T029 depende de T027/T028; T030 depende de T027/T028; T031 depende de T023/T028.
- **User Story 5 (Phase 7, P2)**: T032 depende de T014/T030; T033 depende de T032; T034 depende de T032/T033.
- **User Story 6 (Phase 8, P2)**: T035 depende de T018/T021/T028; T036 depende de T028/T029; T037 depende de T031/T024/T025.
- **Polish (Phase 9)**: após todas as histórias desejadas; T038–T041 podem rodar em paralelo; T042 por último.

### User Story Dependencies

- **US1 (P1)**: independente após Foundational; é o MVP e base para o comportamento "Programada".
- **US2 (P1)**: depende de US1 apenas para estado Programada/fila; entrega antecipação individual.
- **US3 (P1)**: depende de US2 apenas pelo diálogo/actions já criados (T019/T021); pode ser testada sem US4.
- **US4 (P1)**: estende US2/US3 (dialogo/ações) com formato consolidada e webhook; testável isoladamente com 1 bloco.
- **US5 (P2)**: depende de US1 (Programada no portal) e US4 (grupo/desconto) para dados completos.
- **US6 (P2)**: consolida permissão/auditoria/UI das histórias anteriores; pode ser revisada incrementalmente durante US2–US4.

### Parallel Opportunities

- Foundational: T003, T004, T005, T006, T007, T008 em paralelo (arquivos diferentes).
- US1: T010, T011 e T013 em paralelo; T014/T015 em sequência; T012/T016 após T011.
- US2: T018 e T019 podem avançar em paralelo após T017 (action vs componente novo).
- US3: T021 e T022 em paralelo (actions vs listagem); T025 em paralelo com T023/T024.
- US4: T027 e T029 em arquivos distintos (integração vs webhook) após T004/T007; T028 depende de T027.
- US5: T032 e T033 em sequência; T034 após ambos.
- US6: T035/T036/T037 em arquivos/escopos diferentes após suas dependências.
- Polish: T038, T039, T040, T041 em paralelo.

### Parallel Example: Foundational

```bash
Task: "T003 helpers de janela em src/lib/faturamento-calculo.ts"
Task: "T004 módulo puro de desconto em src/lib/faturamento-descontos-calculo.ts"
Task: "T005 tipos em src/lib/faturamento-tipos.ts"
Task: "T006 estado programada em src/lib/asaas-status.ts"
Task: "T007 extensão do outbox/derivação em src/lib/asaas-integracao.ts"
Task: "T008 badge programada em src/components/faturamento/situacao-badge.tsx"
```

### Parallel Example: User Story 3

```bash
Task: "T021 ações de desconto mensal em src/lib/actions/faturamento-descontos.ts"
Task: "T022 listagem/plano com DescontoInfo em src/lib/actions/faturamento.ts"
Task: "T025 exibição de desconto em plano-dialog.tsx e plano-cobranca-card.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Concluir Phase 1 (migration criada; aplicar no SQL Editor quando possível) + Phase 2 (Foundational).
2. Implementar Phase 3 (US1): janela de 15 dias, Programada no SGE/Portal, lote priorizado e descrição sem sufixo.
3. **PARAR e VALIDAR** US1 com o cenário A do `quickstart.md` (matrícula/plano com meses na janela e futuros; conferir Cobranças/Portal/Asaas/descrição).
4. Deploy/demonstração do MVP.

### Incremental Delivery

1. Setup + Foundational → base pronta.
2. US1 → validar → deploy (MVP: envio por mês).
3. US2 → validar → deploy (antecipação individual).
4. US3 → validar → deploy (desconto mantendo faturas mensais).
5. US4 → validar → deploy (cobrança consolidada + webhook).
6. US5 → validar → deploy (portal completo).
7. US6 → validar (permissões/auditoria/UI) + Polish (quality gate/smoke/docs) → deploy final.

### Notes

- A migration é obrigatória antes de testar desconto/grupo; até aplicá-la, funcionalidades que consultam colunas novas falharão no banco real (o código deve tratar ausência de dados sem quebrar telas quando possível).
- Não introduzir novas dependências npm, variáveis de ambiente ou rotas; reutilizar outbox, webhook e rotas de fila/cron existentes.
- `'use server'` exporta apenas funções async; helpers de cálculo permanecem em módulos neutros (`faturamento-calculo.ts`, `faturamento-descontos-calculo.ts`).
- Toda leitura de tela é local (sem chamar o Asaas); toda escrita financeira valida permissão/escopo no servidor e gera auditoria.
- Marcar tarefas concluídas no `tasks.md` apenas após `tsc`/`eslint`/`build` verdes no conjunto afetado.
