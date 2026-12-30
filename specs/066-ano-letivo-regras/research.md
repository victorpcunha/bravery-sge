# Research: Regras de Situação e Encerramento do Ano Letivo

**Feature**: `specs/066-ano-letivo-regras`  
**Date**: 2026-12-30  
**Refs**: [spec.md](./spec.md) · [plan.md](./plan.md)

## 1. Contexto atual identificado

- **Tela de Calendários** (`src/app/(app)/gestao-academica/estrutura-academica/TabCalendarios.tsx`):
  - O modal "Novo Ano Letivo" exibe `Select` de situação com `planejamento` e `ativo`, mas `handleCreateAno` **sempre envia `status: 'planejamento'`** — por isso a escolha "Ativo" é silenciosamente convertida.
  - A tela bloqueia no cliente a criação quando já existe um ano em `planejamento`, mas não valida situação/ano ativo no servidor.
  - A ação "Ativar" aparece para todo ano em `planejamento` e chama `updateAnoLetivo(id, { status: 'ativo' })` sem verificar se já existe outro ano ativo.
  - A ação "Encerrar" aparece para anos em `planejamento` **e** `ativo` e chama `encerrarAnoLetivo`, que apenas grava `status: 'encerrado'` sem consultar turmas.
  - A lista de anos não sinaliza anos ativos duplicados (estado legado).
- **Server Actions** (`src/lib/actions/calendarios.ts`):
  - `createAnoLetivo`, `updateAnoLetivo`, `deleteAnoLetivo` e `encerrarAnoLetivo` exigem apenas `exigirSessaoInterna({ tocarPresenca: false })` e gravam direto via `getSupabaseAdmin()` (ver R-03 para manter as permissões existentes e reforçar o escopo da escola).
  - `registrarAuditoria` é chamado após cada gravação (módulo `Estrutura Acadêmica — Anos Letivos`, entidade `academico_anos_letivos`, diff automático em edição).
  - Somente `TabCalendarios.tsx` chama as mutações de ano letivo (`createAnoLetivo`, `updateAnoLetivo`, `deleteAnoLetivo`, `encerrarAnoLetivo`). `getAnosLetivos` é lido também por documentos, comunicados, rematrículas etc., então sua assinatura/retorno não pode mudar.
- **Banco**:
  - `academico_anos_letivos`: `id`, `school_id`, `descricao`, `data_inicio`, `data_termino`, `status VARCHAR(20) NOT NULL DEFAULT 'planejamento' CHECK (status IN ('ativo','planejamento','encerrado'))`.
  - `turmas`: `id`, `school_id`, `ano_letivo_id`, `nome`, `fechada BOOLEAN NOT NULL DEFAULT false`, `ativo BOOLEAN NOT NULL DEFAULT true` (coluna `fechada` criada em `supabase-migrations/fechamento_turma.sql`).
  - Relação de turmas do ano: `turmas.ano_letivo_id = academico_anos_letivos.id`; "aberta" = `fechada = false` (NOT NULL garante estado booleano).
  - Não há rotina, cron ou trigger que altere `academico_anos_letivos.status` pela passagem de `data_termino` — a data é apenas informativa.
- **Consumidores**: diversas telas fazem `anos.find(a => a.status === 'ativo')`; duas situações ativas simultâneas quebram a premissa do sistema. A tela de Turmas (spec 064) já bloqueia criação/cópia em ano não ativo.

## 2. Decisões

### R-01 — Módulo neutro `src/lib/ano-letivo-regras.ts`

- **Decision**: Criar `src/lib/ano-letivo-regras.ts` **sem `'use server'` e sem Supabase**, importável por cliente, server actions e smoke Node, com:
  - Tipos: `SituacaoAnoLetivo`, `AnoLetivoResumo`, `TurmaAbertaResumo`, `ResultadoValidacaoAnoLetivo`.
  - `rotuloSituacaoAnoLetivo(status)` — rótulos canônicos `Ativo`, `Em planejamento`, `Encerrado`.
  - `listarAnosAtivos(anos)`, `outroAnoAtivo(anos, ignorarId?)`, `detectarAnosAtivosDuplicados(anos)`, `temAnoPlanejamento(anos)`.
  - `opcoesSituacaoCriacao(anos)` — retorna `['planejamento']` quando existe ano ativo e `['planejamento', 'ativo']` quando não existe.
  - `validarCriacaoAnoLetivo({ status, anos })` — códigos `status_invalido`, `ano_ativo_existente`, `ano_planejamento_existente`; mensagens canônicas.
  - `validarAtivacaoAnoLetivo({ ano, anos })` — exige `planejamento`, bloqueia se houver outro(s) ano(s) ativo(s) (mensagem específica para 1 ativo ou para estado legado com vários) e retorna `anosAtivos`.
  - `analisarEncerramentoAnoLetivo({ ano, turmas })` — exige `ativo`; coleta turmas com `fechada !== true` ordenadas por `nome`; retorna `codigo: 'turmas_abertas'` com lista ou `ok: true`; `mensagemTurmasAbertas(quantidade)`.
  - `mensagemAnosAtivosDuplicados(anosAtivos)` — aviso de inconsistência legada (quantidade + nomes + próximo passo).
  - `mensagemResultadoAnoLetivo(resultado)` — mapeia códigos de retorno das RPC/ações para texto canônico (fonte única de mensagens).
- **Rationale**: Centraliza regras, códigos e textos (evita divergência UI × servidor), permite smoke sem banco e segue o padrão das specs 064/065 (`turmas-contexto.ts`, `turma-horarios.ts`). `use server` não pode exportar helpers síncronos (Turbopack).
- **Alternatives considered**:
  - Espalhar validações em `TabCalendarios.tsx` e `calendarios.ts`: descartado (risco de divergência de mensagem/regra).
  - Colocar helpers em `calendarios.ts` (`'use server'`): descartado (regra do Turbopack e cliente não poderia importar).

### R-02 — Atomicidade e concorrência via RPCs transacionais (migration)

- **Decision**: Criar `supabase-migrations/patch_ano_letivo_regras.sql` (aplicar via SQL Editor) com três funções PostgreSQL `LANGUAGE plpgsql`, sem alterar tabelas/colunas, cacheadas pelo PostgREST e executadas com `GRANT EXECUTE ... TO service_role` (mesmo padrão de `justificativas_falta.sql`/`dashboard_personalizacao.sql`):
  1. `academico_ano_letivo_criar(p_school_id UUID, p_descricao TEXT, p_data_inicio DATE, p_data_termino DATE, p_status TEXT) RETURNS JSONB`
  2. `academico_ano_letivo_ativar(p_id UUID) RETURNS JSONB`
  3. `academico_ano_letivo_encerrar(p_id UUID) RETURNS JSONB`
  - Todas serializam operações da mesma escola com `pg_advisory_xact_lock(hashtext('academico_ano_letivo:' || v_school_id::text))`; relêem o estado atual dentro da transação (`FOR UPDATE`/`SELECT` após o lock).
  - Retornam JSON estruturado com `ok`, `codigo` (quando falha), e dados para mensagem: `anos_ativos: [{id, descricao}]`, `ano_planejamento: {id, descricao}`, `turmas_abertas: [{id, nome}]`; em sucesso `ano` (linha completa) e, em ativar/encerrar, `anterior` (snapshot para auditoria). **Os textos de mensagem ficam no módulo neutro TS**, não no SQL — o SQL devolve apenas código + dados.
  - `academico_ano_letivo_criar`: valida `p_status IN ('ativo','planejamento')` (`status_invalido`), campos obrigatórios/datas (`dados_invalidos`); se `ativo`, bloqueia havendo qualquer ativo na escola (`ano_ativo_existente`); se `planejamento`, preserva regra existente de no máximo um ano em planejamento (`ano_planejamento_existente`); insere e retorna `ok: true, ano`.
  - `academico_ano_letivo_ativar`: busca o ano; inexistente → `ano_nao_encontrado`; status diferente de `planejamento` → `status_invalido`; se existir outro ativo da mesma escola → `ano_ativo_existente` com `anos_ativos`; senão atualiza `status = 'ativo'` e retorna `{ ok: true, anterior, ano }`.
  - `academico_ano_letivo_encerrar`: busca o ano; inexistente → `ano_nao_encontrado`; status diferente de `ativo` → `ano_nao_ativo`; consulta `turmas` do ano com `COALESCE(fechada, false) = false` ordenadas por `nome`; se houver alguma → `turmas_abertas` com a lista; senão atualiza `status = 'encerrado'` e retorna `{ ok: true, anterior, ano }`.
  - Não cria índice único parcial em `(school_id) WHERE status='ativo'` porque a base pode conter **dados legados com 2+ ativos** (spec permite e exige regularização manual); o advisory lock garante que novas operações concorrentes não criem um segundo ativo. O estado legado é detectado na leitura/UI.
- **Rationale**: Atende FR-006/FR-009/FR-014 e o cenário de concorrência (duas ativações simultâneas → apenas uma vence). Consultas + update em ação única não garantem atomicidade sob concorrência. A migration não altera schema de tabelas (apenas funções), é idempotente com `CREATE OR REPLACE` e segura mesmo com dados legados duplicados.
- **Alternatives considered**:
  - Apenas leitura + update via PostgREST em `calendarios.ts`: descartado (janela de corrida entre dois usuários; dois ativos possíveis).
  - Índice único parcial: descartado (falha na aplicação se existirem duplicados legados; spec proíbe corrigir automaticamente; exigiria limpeza manual antes).
  - Trigger de banco para todas as transições: descartado (não devolve lista de turmas abertas/mensagens com contexto; regra espalhada em SQL sem retorno estruturado para a UI).

### R-03 — Ações em `src/lib/actions/calendarios.ts`

- **Decision**:
  - `createAnoLetivo(ano, pessoaId?)`: mantém contrato de retorno `AnoLetivo` e `throw Error(mensagem)` em bloqueio (UI já usa `try/catch` + toast). Exige sessão; valida campos obrigatórios (`descricao`, datas e ordem) e `status` permitido; chama a RPC de criação; se `ok`, registra auditoria (`criar`, `academico_anos_letivos`, dados novos = `ano`) e retorna `ano`; se falha, lança `Error` com mensagem canônica (código/dados mapeados no módulo neutro) **sem gravar auditoria**.
  - `ativarAnoLetivo(id, pessoaId?)` **NOVA**: exige sessão; busca o ano (`id, school_id`) para escopo; valida `validarEscolaDaPessoa(pessoaId, school_id)` (não altera permissões existentes, reforça isolamento multi-tenant); chama RPC de ativação; se `ok`, registra auditoria (`editar`, anterior = snapshot retornado, novo = `ano`) e retorna `AnoLetivo`; se falha, lança `Error` com mensagem canônica; bloqueios não geram auditoria.
  - `getPendenciasEncerramentoAnoLetivo(id, pessoaId?)` **NOVA**: exige sessão; carrega `academico_anos_letivos` (`id, school_id, descricao, status`) e `turmas` do ano (`id, nome, fechada`) em paralelo; se `pessoaId` informado valida escopo da escola; retorna `{ ok: true, ano: resumo } | { ok: false, codigo, mensagem, turmasAbertas, ano }` usando `analisarEncerramentoAnoLetivo`. É usada pela UI ao clicar em "Encerrar" para decidir entre confirmação e diálogo de bloqueio; é somente leitura.
  - `encerrarAnoLetivo(id, pessoaId?)`: muda o retorno para união discriminada: `{ ok: true, ano: AnoLetivo } | { ok: false, codigo: 'turmas_abertas', mensagem, turmasAbertas: TurmaAbertaResumo[] } | { ok: false, codigo: 'ano_nao_ativo' | 'ano_nao_encontrado', mensagem }`. Exige sessão; busca `school_id` para escopo; chama RPC de encerramento; em sucesso registra auditoria (`editar`, anterior = snapshot retornado, novo = `ano`) e retorna `{ ok: true, ano }`; em bloqueio retorna `{ ok: false, ... }` sem alterar dados/auditoria; erro de infraestrutura continua lançando (tratado com toast genérico).
  - `updateAnoLetivo(id, ano, pessoaId?)`: preservado para edições/reativação, mas **não pode burlar as regras de situação**:
    - Se `ano.status === 'ativo'`: delega para o mesmo caminho validado de `ativarAnoLetivo` (único ano ativo; se outro ativo existir lança mensagem canônica).
    - Se `ano.status === 'encerrado'`: delega para a mesma validação/RPC de encerramento; se bloqueado lança `Error(mensagem)`.
    - Se `ano.status === 'planejamento'`: somente permitido a partir de `encerrado` (Reativar Ano existente); a partir de `ativo` lança erro de transição inválida (`status_invalido`); a partir de já `planejamento` não altera. Mantém regra existente de no máximo um em planejamento (validação no servidor em conjunto com a RPC; para reativação usa atualização condicional/checagem simples — não afeta unicidade de ativo).
    - Campos fora de `status` seguem o update atual com auditoria (sem mudança de contrato).
  - `getAnosLetivos` e mutações de Calendários/Eventos (`createCalendario`, `updateCalendario`, `deleteCalendario`, eventos) **não são alterados**; `deleteAnoLetivo` inalterado.
  - Mensagens/erros de negócio não revelam detalhes de infraestrutura; validação server-side é autoritativa.
- **Rationale**: Mantém compatibilidade da UI existente para criação/ativação (toast de erro) e oferece retorno estruturado para o encerramento bloqueado (lista de turmas). A delegação em `updateAnoLetivo` fecha caminhos alternativos (chamada direta) sem quebrar o fluxo de Reativar. O escopo por escola (`validarEscolaDaPessoa`) cumpre a Constituição III sem criar novos recursos de permissão (Constituição II/spec FR-025).
- **Alternatives considered**:
  - Lançar `Error` com string contendo nomes de turmas no encerramento: descartado (difícil renderizar lista estruturada/acessível e propenso a divergência; UI precisa de `turmasAbertas[]`).
  - Retornar união em `create`/`ativar` também: descartado (UI atual já trata via toast/catch; menos churn).
  - Adicionar checagem de permissão `validarPermissaoServer(..., criar/editar)` nas mutações: descartado neste escopo porque a tela/autorização atual usa apenas `pode.visualizar` e a spec FR-025 manda **não alterar** as regras de permissão existentes; mantém-se `exigirSessaoInterna` + escopo de escola.

### R-04 — Interface em `TabCalendarios.tsx` e diálogo de bloqueio

- **Decision**:
  - **Criação**: derivar `temAnoAtivo = anosLetivos.some(a => a.status === 'ativo')` e `opcoesStatus = opcoesSituacaoCriacao(anosLetivos)`. No modal "Novo Ano Letivo":
    - sem ano ativo: `Select` de situação com "Em planejamento" e "Ativo" (ambos válidos); `status` inicial `planejamento`; `handleCreateAno` envia `anoForm.status` (sem hardcode).
    - com ano ativo: a opção "Ativo" **não existe** — exibir campo somente leitura/destaque com "Em planejamento" e texto de apoio (`Já existe um ano letivo ativo (2026). Novos anos letivos são criados em planejamento.`); o payload usa `planejamento`. Ao abrir o modal, resetar o formulário (status conforme contexto).
    - validação de dados atuais (descrição/datas) preservada; erro do servidor via toast.
  - **Anos ativos legados duplicados**: `detectarAnosAtivosDuplicados(anosLetivos)`; quando > 1, exibir aviso `role="status"` com tokens `bg-warning/10 border-warning/40` e ícone `AlertTriangle` (`aria-hidden`), com mensagem canônica e nomes dos anos; permanece visível independentemente do ano selecionado.
  - **Ativação**: botão "Ativar" aparece apenas para `status === 'planejamento'`. Ao clicar, `validarAtivacaoAnoLetivo` pré-valida no cliente; havendo outro ativo, mostra `toast.error(mensagem)` imediato (identificando o ativo e orientando encerrá-lo) sem chamar a action; senão chama `ativarAnoLetivo` (que revalida no servidor), atualiza estado e toast de sucesso. Quando o ano selecionado está em planejamento e existe outro ativo, exibir também uma linha de apoio visível (`text-[13px] text-muted-foreground`) com o motivo/próximo passo.
  - **Encerramento**: botão "Encerrar" aparece apenas para `status === 'ativo'` (não mais para planejamento). Ao clicar, chama `getPendenciasEncerramentoAnoLetivo(selectedAno.id, pessoaId)` com estado `verificandoEncerramento` (botão desabilitado/spinner até retornar):
    - resultado `ok`: abre `ConfirmDialog` existente ("Encerrar Ano Letivo?") e, ao confirmar, chama `encerrarAnoLetivo` (revalida no servidor). `ok: true` atualiza lista/ano selecionado e toast de sucesso; `ok: false` com `turmas_abertas` fecha confirmação e abre o diálogo de bloqueio com a lista retornada; outros bloqueios mostram toast e recarregam a lista.
    - resultado bloqueado (`turmas_abertas`): abre diálogo de bloqueio diretamente, sem confirmação.
  - **Novo componente** `src/components/calendarios/ano-letivo-encerramento-dialog.tsx` (client): `Dialog` oficial shadcn com título "Não é possível encerrar o ano letivo", descrição com a mensagem canônica (inclui quantidade de turmas abertas), lista `ul` com todos os nomes (quebra de linha, `max-h-60 overflow-y-auto`, sem truncar), contagem em badge/`StatusBadge` e botão "Entendi" no `DialogFooter`; tokens oficiais, `aria-labelledby`/descrição do Radix, foco gerenciado, funciona de 320 px ao desktop e dark mode.
  - **Atualização de estado**: recarregar anos letivos ao reativar a aba (`useTabActive`) preservando o ano/calendário selecionados quando existirem, para refletir ativação/encerramento feito em outra aba; recarregar a página também reflete. Troca de escola (Superadmin) mantém reset atual (sem reaproveitar status).
  - **Sem mudanças**: `getAnosLetivos` e consumidores; permissões (`pode.visualizar` continua sendo o gate da tela); calendários/eventos; Estilos via tokens oficiais; textos em português objetivo.
- **Rationale**: Atende os fluxos e princípios PE-102/103/402/501/601/602/901/904/905; a pré-checagem evita mostra uma confirmação destrutiva seguida de erro; a revalidação no servidor garante a regra.
- **Alternatives considered**:
  - Mostrar "Ativo" desabilitado no modal quando há ano ativo: descartado (FR-002 diz que a opção "Ativo" não deve existir; campo em leitura com explicação é mais claro).
  - Confiar apenas na validação client no clique de Ativar: descartado (servidor é autoritativo; pré-checagem é só UX).
  - Usar `ConfirmDialog` com lista em descrição textual: descartado (lista longa/estruturada precisa de `ul` rolável, nome sem truncar e leitura acessível; `Dialog` oficial atende melhor).

### R-05 — Estratégia de verificação

- **Decision**: Sem suíte automatizada no projeto; validar com `npx tsc --noEmit`, `npx eslint` nos arquivos novos/alterados, `npx next build`, smoke Node dos helpers puros de `src/lib/ano-letivo-regras.ts` e QA manual do [quickstart.md](./quickstart.md) (criação com/sem ativo, ativação bloqueada, encerramento com turmas abertas/fechadas, sem turmas, data de término vencida, legado duplicado, concorrência, corrida entre pré-checagem/confirmação, responsividade/dark mode/acessibilidade, auditoria e regressão de calendários/eventos/permissões).
- **Rationale**: Alinhado às specs 063/064/065; cobre critérios mensuráveis sem introduzir framework novo.
- **Alternatives considered**: adicionar Vitest/Jest — descartado (nova dependência/padrão sem aprovação; fora do escopo).
