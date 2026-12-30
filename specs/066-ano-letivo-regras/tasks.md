# Tasks: Regras de SituaÃ§Ã£o e Encerramento do Ano Letivo

**Input**: Design documents from `/specs/066-ano-letivo-regras/`

**Prerequisites**: [plan.md](./plan.md) (required), [spec.md](./spec.md) (required), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: A spec nÃ£o solicita TDD e o projeto nÃ£o possui suÃ­te automatizada. NÃ£o hÃ¡ tasks de teste automatizado; a verificaÃ§Ã£o Ã© feita por `npx tsc --noEmit`, `npx eslint`, `npx next build`, smoke dos helpers puros e pelos cenÃ¡rios do [quickstart.md](./quickstart.md).

**Organization**: Tasks agrupadas por histÃ³ria de usuÃ¡rio (US1â€“US4), com fases de setup, fundaÃ§Ã£o e polimento. Cada histÃ³ria entrega um incremento testÃ¡vel.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: pode rodar em paralelo (arquivos diferentes, sem dependÃªncia de task incompleta)
- **[Story]**: US1, US2, US3 ou US4
- Todos os caminhos sÃ£o relativos Ã  raiz do repositÃ³rio

## Path Conventions

Projeto Ãºnico Next.js: `src/` na raiz; migration em `supabase-migrations/`; documentos da feature em `specs/066-ano-letivo-regras/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: NÃ£o hÃ¡ infraestrutura nova a inicializar.

**Nenhuma tarefa de setup**: a feature nÃ£o cria rota, mÃ³dulo de aba, recurso de permissÃ£o nem dependÃªncia npm. A Ãºnica infraestrutura nova (migration com RPCs) e o mÃ³dulo neutro fazem parte da fundaÃ§Ã£o bloqueante.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Migration transacional, mÃ³dulo neutro de regras/mensagens e smoke dos helpers.

**âš ï¸ CRITICAL**: Nenhuma histÃ³ria pode comeÃ§ar antes desta fase.

- [X] T001 [P] Criar `supabase-migrations/patch_ano_letivo_regras.sql` (aplicar via SQL Editor) conforme [contracts/actions-ano-letivo.md](./contracts/actions-ano-letivo.md) Â§2 e [data-model.md](./data-model.md) Â§3: definir `CREATE OR REPLACE FUNCTION` para `academico_ano_letivo_criar(p_school_id UUID, p_descricao TEXT, p_data_inicio DATE, p_data_termino DATE, p_status TEXT)`, `academico_ano_letivo_ativar(p_id UUID)` e `academico_ano_letivo_encerrar(p_id UUID)`, todas `LANGUAGE plpgsql`, retorno `JSONB`, `GRANT EXECUTE ... TO service_role`; usar `pg_advisory_xact_lock(hashtext('academico_ano_letivo:' || v_school_id::text))` antes de reler/validar/escrever; `criar` valida `p_status IN ('ativo','planejamento')` (`status_invalido`), campos/datas (`dados_invalidos`), bloqueia segundo ativo (`ano_ativo_existente` + `anos_ativos[]`) e segundo planejamento (`ano_planejamento_existente` + `ano_planejamento`), insere com `p_status` e retorna `{ ok: true, ano }`; `ativar` retorna `ano_nao_encontrado`, `status_invalido` + `status_atual` se nÃ£o for `planejamento`, `ano_ativo_existente` + `anos_ativos[]` se houver outro ativo na escola, senÃ£o atualiza `status='ativo'` e retorna `{ ok: true, anterior, ano }`; `encerrar` retorna `ano_nao_encontrado`, `ano_nao_ativo` + `status_atual` se nÃ£o for `ativo`, consulta `SELECT id, nome FROM turmas WHERE ano_letivo_id = p_id AND COALESCE(fechada, false) = false ORDER BY nome` e retorna `turmas_abertas` + `turmas_abertas[]` se houver alguma, senÃ£o atualiza `status='encerrado'` e retorna `{ ok: true, anterior, ano }`; **nÃ£o** alterar tabelas/colunas/Ã­ndices e **nÃ£o** adicionar Ã­ndice Ãºnico parcial (compatÃ­vel com legado de 2+ ativos); textos de mensagem nÃ£o vÃ£o no SQL.
- [X] T002 [P] Criar `src/lib/ano-letivo-regras.ts` (mÃ³dulo neutro, sem `'use server'` e sem Supabase) conforme [contracts/actions-ano-letivo.md](./contracts/actions-ano-letivo.md) Â§1 e [data-model.md](./data-model.md) Â§4â€“Â§5: exportar tipos `SituacaoAnoLetivo`, `AnoLetivoResumo`, `TurmaAbertaResumo`, `ResultadoCriacaoAno`, `ResultadoAtivacaoAno`, `ResultadoEncerramentoAno` e helpers `rotuloSituacaoAnoLetivo`, `listarAnosAtivos`, `outroAnoAtivo`, `detectarAnosAtivosDuplicados`, `temAnoPlanejamento`, `opcoesSituacaoCriacao`, `validarCriacaoAnoLetivo`, `validarAtivacaoAnoLetivo`, `analisarEncerramentoAnoLetivo`, `mensagemTurmasAbertas`, `mensagemAnosAtivosDuplicados`, `mensagemResultadoAnoLetivo`; seguir exatamente as regras/cÃ³digos/mensagens canÃ´nicas do data-model (ordenaÃ§Ã£o de turmas abertas por `nome` em `pt-BR`, ordenaÃ§Ã£o determinÃ­stica de anos ativos por `descricao`, `fechada !== true` = aberta, ano sem turmas `ok: true`, ativaÃ§Ã£o com 1 ativo ou 2+ legado com mensagens distintas, sem dependÃªncia de data corrente e sem efeitos colaterais).
- [X] T003 Executar smoke em Node/`npx tsx` dos helpers puros de `src/lib/ano-letivo-regras.ts` conforme [quickstart.md](./quickstart.md) Â§2.1 (rÃ³tulos, `opcoesSituacaoCriacao`, `validarCriacaoAnoLetivo` para ativo/planejamento/status invÃ¡lido, `validarAtivacaoAnoLetivo` com 1 ativo, 2+ legados, alvo nÃ£o planejamento e sucesso, `analisarEncerramentoAnoLetivo` com abertas/fechadas/sem turmas/ano nÃ£o ativo, ordenaÃ§Ã£o e `detectarAnosAtivosDuplicados`); corrigir divergÃªncias no mÃ³dulo antes de seguir. (Depende de T002.)
- [ ] T004 [P] Aplicar `supabase-migrations/patch_ano_letivo_regras.sql` via SQL Editor do Supabase no ambiente de teste e conferir com o SQL de apoio do [quickstart.md](./quickstart.md) Â§1.1 #1 que as trÃªs funÃ§Ãµes existem com os argumentos/grants corretos; registrar como prÃ©-requisito de ambiente (depende de T001).

**Checkpoint**: FundaÃ§Ã£o pronta â€” RPCs instaladas no ambiente de teste e mÃ³dulo neutro validado por smoke; histÃ³rias podem comeÃ§ar.

---

## Phase 3: User Story 1 - Garantir um Ãºnico ano letivo ativo por escola (Priority: P1) ðŸŽ¯ MVP

**Goal**: Cada escola tem no mÃ¡ximo um ano `Ativo`; o modal de criaÃ§Ã£o com ano ativo oferece apenas `Em planejamento` (opÃ§Ã£o `Ativo` ausente); sem ano ativo, a criaÃ§Ã£o como `Ativo` persiste como `Ativo`; ativar um ano em planejamento com outro ativo Ã© bloqueado com mensagem clara; duplicados legados sÃ£o sinalizados e regularizÃ¡veis.

**Independent Test**: Com `2026` ativo e `2027` em planejamento, abrir "Novo Ano Letivo" e verificar ausÃªncia da opÃ§Ã£o `Ativo` e criaÃ§Ã£o como `Em planejamento`; tentar ativar `2027` e verificar bloqueio citando `2026`; em escola sem ativo, criar `2027` como `Ativo` e confirmar persistÃªncia como `Ativo`; simular 2 ativos via SQL e verificar aviso no card + bloqueio de ativaÃ§Ã£o. CenÃ¡rios 3.1, 3.2, 3.3 e 3.9 do [quickstart.md](./quickstart.md).

### Implementation for User Story 1

- [X] T005 [US1] Em `src/lib/actions/calendarios.ts`, conforme [contracts/actions-ano-letivo.md](./contracts/actions-ano-letivo.md) Â§3.1â€“Â§3.2/Â§3.5: (a) reescrever `createAnoLetivo` para exigir sessÃ£o, validar `school_id`/`descricao`/datas (`data_termino >= data_inicio`) e `status` permitido (`ativo|planejamento`, sem conversÃ£o silenciosa), validar escopo com `validarEscolaDaPessoa(pessoaId, ano.school_id)`, chamar `supabase.rpc('academico_ano_letivo_criar', ...)`, mapear `ok:false` para `throw new Error(mensagemResultado.../mensagem canÃ´nica)` sem gravar/auditar e, em `ok:true`, registrar auditoria `criar` (`Estrutura AcadÃªmica â€” Anos Letivos`, `academico_anos_letivos`, `dados_novos = ano`) e retornar `AnoLetivo`; (b) criar `ativarAnoLetivo(id, pessoaId?)` que busca o ano para escopo/auditoria, valida `validarEscolaDaPessoa`, chama `academico_ano_letivo_ativar`, em falha lanÃ§a `Error` canÃ´nico sem auditoria e em sucesso registra auditoria `editar` (anterior = `anterior` retornado, novo = `ano`) e retorna `AnoLetivo`; (c) ajustar `updateAnoLetivo` para que alteraÃ§Ãµes de `status` nÃ£o burlem as regras: `ativo` delega ao mesmo fluxo validado de ativaÃ§Ã£o; `planejamento` sÃ³ Ã© permitido a partir de `encerrado` (Reativar Ano existente, validando que nÃ£o existe outro planejamento e lanÃ§ando erro canÃ´nico se invÃ¡lido; origem `ativo` â†’ `Error` de transiÃ§Ã£o invÃ¡lida; jÃ¡ planejamento â†’ retorna atual) e `encerrado` Ã© recusado por este caminho atÃ© a delegaÃ§Ã£o da T008; campos sem mudanÃ§a de status preservam o update/auditoria atuais. Manter `getAnosLetivos`/`deleteAnoLetivo`/calendÃ¡rios/eventos inalterados.
- [X] T006 [US1] Em `src/app/(app)/gestao-academica/estrutura-academica/TabCalendarios.tsx`, conforme [contracts/ui-ano-letivo.md](./contracts/ui-ano-letivo.md) Â§2.2â€“Â§3: importar de `@/lib/ano-letivo-regras` `opcoesSituacaoCriacao`, `validarCriacaoAnoLetivo`, `validarAtivacaoAnoLetivo`, `detectarAnosAtivosDuplicados`, `rotuloSituacaoAnoLetivo`, `mensagemAnosAtivosDuplicados` e `mensagemResultadoAnoLetivo` (conforme assinaturas reais do mÃ³dulo) e `ativarAnoLetivo` de `@/lib/actions/calendarios`; (a) no modal "Novo Ano Letivo", derivar `temAnoAtivo`/`opcoesSituacaoCriacao(anosLetivos)`: com ano ativo renderizar campo SituaÃ§Ã£o em leitura exibindo **Em planejamento** com texto de apoio citando o ano ativo e **sem** a opÃ§Ã£o `Ativo`; sem ano ativo renderizar o `Select` oficial com `Em planejamento` e `Ativo`; resetar o formulÃ¡rio (status `planejamento`) ao abrir o modal (`openAnoModal`); em `handleCreateAno`, prÃ©-validar com `validarCriacaoAnoLetivo` (incluindo regra de planejamento Ãºnico), enviar `status` real escolhido (`temAnoAtivo ? 'planejamento' : anoForm.status`), nÃ£o usar hardcode `'planejamento'`, atualizar lista/seleÃ§Ã£o em sucesso e exibir toast de erro em falha; (b) no card "Anos Letivos", exibir aviso `role="status"` com tokens `bg-warning/10 border-warning/40` e Ã­cone `AlertTriangle` (`aria-hidden`) quando `detectarAnosAtivosDuplicados(anosLetivos).length > 1`, usando `mensagemAnosAtivosDuplicados`; (c) no cartÃ£o do ano selecionado, usar `rotuloSituacaoAnoLetivo` no `SelectItem`/`StatusBadge`; exibir `Ativar` somente para `planejamento`; em `handleAtivarAno`, prÃ©-validar com `validarAtivacaoAnoLetivo` e, havendo outro ativo, mostrar `toast.error(mensagem)` sem chamar a action; caso contrÃ¡rio chamar `ativarAnoLetivo(id, pessoaId)` (revalida no servidor), atualizar estado e toast de sucesso, tratando erro com toast; quando o ano selecionado estiver em planejamento e houver outro ativo, exibir linha de apoio visÃ­vel (`text-[13px] text-muted-foreground`) com o motivo/prÃ³ximo passo. Preservar `Reativar Ano`/`Excluir` e o restante da tela.

**Checkpoint**: US1 funcional e testÃ¡vel isoladamente â€” unicidade de ativo na criaÃ§Ã£o/ativaÃ§Ã£o, persistÃªncia fiel do status escolhido, aviso de legado e mensagens claras.

---

## Phase 4: User Story 2 - Bloquear o encerramento do ano letivo com turmas abertas (Priority: P1)

**Goal**: Apenas o ano `Ativo` pode ser encerrado; o encerramento sÃ³ Ã© permitido quando todas as turmas do ano estÃ£o `Fechada`; havendo turma aberta, o servidor recusa, o ano permanece `Ativo` e a interface exibe um diÃ¡logo com a quantidade e os nomes de todas as turmas abertas, revalidado ao confirmar.

**Independent Test**: Com ano ativo e ao menos uma turma `fechada = false`, clicar em Encerrar e verificar o diÃ¡logo de bloqueio listando todas as turmas abertas (e nÃ£o as fechadas), sem mudanÃ§a de status; chamar `encerrarAnoLetivo` diretamente e verificar retorno `{ ok:false, codigo:'turmas_abertas', turmasAbertas }`; fechar todas as turmas e encerrar com confirmaÃ§Ã£o; simular turma reaberta entre a prÃ©-checagem e a confirmaÃ§Ã£o e verificar bloqueio revalidado; ano sem turmas permite encerrar. CenÃ¡rios 3.4, 3.5, 3.6 e 3.10.2 do [quickstart.md](./quickstart.md).

### Implementation for User Story 2

- [X] T007 [US2] Em `src/lib/actions/calendarios.ts`, conforme [contracts/actions-ano-letivo.md](./contracts/actions-ano-letivo.md) Â§3.3â€“Â§3.5: (a) criar `getPendenciasEncerramentoAnoLetivo(id, pessoaId?)` (somente leitura, exige sessÃ£o; busca ano `id, school_id, descricao, status` e turmas `id, nome, fechada` do ano em paralelo; valida escopo com `validarEscolaDaPessoa` quando aplicÃ¡vel; retorna uniÃ£o `ok:true/ano` ou `ok:false` com `codigo`, `mensagem`, `turmasAbertas`, `ano?` usando `analisarEncerramentoAnoLetivo`; sem gravaÃ§Ã£o/auditoria); (b) alterar `encerrarAnoLetivo(id, pessoaId?)` para retornar a uniÃ£o discriminada `ResultadoEncerramentoAnoLetivo` (`ok:true, ano` | `ok:false, codigo:'turmas_abertas', mensagem, turmasAbertas` | `ok:false, codigo:'ano_nao_encontrado'|'ano_nao_ativo', mensagem`): buscar ano para escopo, validar `validarEscolaDaPessoa`, chamar `supabase.rpc('academico_ano_letivo_encerrar', { p_id: id })`, em sucesso registrar auditoria `editar` (anterior/novo do retorno) e retornar `{ ok:true, ano }`, em bloqueio retornar `{ ok:false, ... }` sem gravar/auditar; erros de infraestrutura continuam lanÃ§ando; (c) estender `updateAnoLetivo` para que `status:'encerrado'` delegue Ã  mesma validaÃ§Ã£o/RPC de encerramento, lanÃ§ando `Error` com a mensagem canÃ´nica (incluindo a lista/quantidade de turmas abertas no texto) sem gravar quando bloqueado; manter `createAnoLetivo`/`ativarAnoLetivo`/demais aÃ§Ãµes intactas.
- [X] T008 [P] [US2] Criar `src/components/calendarios/ano-letivo-encerramento-dialog.tsx` (client component) conforme [contracts/ui-ano-letivo.md](./contracts/ui-ano-letivo.md) Â§4.3: props `{ open, onOpenChange, titulo?, mensagem, turmas: { id: string; nome: string }[] }`; usar `Dialog`/`DialogContent`/`DialogHeader`/`DialogTitle`/`DialogDescription`/`DialogFooter` e `Button` oficiais; tÃ­tulo default "NÃ£o Ã© possÃ­vel encerrar o ano letivo", descriÃ§Ã£o com a mensagem canÃ´nica e contagem visÃ­vel, Ã­cone `AlertTriangle` decorativo, lista `ul` com `li` por turma (nome completo, `break-words`, container `max-h-60 overflow-y-auto`) e botÃ£o "Entendi" que fecha; tokens oficiais apenas (`bg-card`, `border-border`, `text-foreground`, `text-muted-foreground`, `bg-warning/10`, `border-warning/40`, `bg-muted`), compatÃ­vel com dark mode e 320 px; sem dependÃªncias novas.
- [X] T009 [US2] Em `src/app/(app)/gestao-academica/estrutura-academica/TabCalendarios.tsx`, conforme [contracts/ui-ano-letivo.md](./contracts/ui-ano-letivo.md) Â§2.3 e Â§4: importar `getPendenciasEncerramentoAnoLetivo` e `encerrarAnoLetivo` de `@/lib/actions/calendarios`, `mensagemTurmasAbertas`/`mensagemResultadoAnoLetivo` de `@/lib/ano-letivo-regras` e `AnoLetivoEncerramentoDialog`; exibir o botÃ£o `Encerrar` **somente** para `selectedAno.status === 'ativo'` (remover de planejamento); criar estado de bloqueio `{ mensagem, turmas }` e `verificandoEncerramento`; em `handleEncerrarAno`, chamar `getPendenciasEncerramentoAnoLetivo(id, pessoaId)` com indicador no botÃ£o: `ok:true` â†’ abrir `ConfirmDialog` existente (`anoToEncerrar`); `ok:false, codigo:'turmas_abertas'` â†’ abrir o diÃ¡logo de bloqueio com `mensagem`/`turmasAbertas`; outros cÃ³digos â†’ `toast.error(mensagem)` e recarregar anos; erro inesperado â†’ toast e liberar botÃ£o; em `confirmEncerrarAno`, chamar `encerrarAnoLetivo(id, pessoaId)` e tratar a uniÃ£o: `ok:true` â†’ atualizar `anosLetivos`/`selectedAno`, fechar confirmaÃ§Ã£o e `toast.success('Ano letivo encerrado!')`; `ok:false, codigo:'turmas_abertas'` â†’ fechar confirmaÃ§Ã£o e abrir o diÃ¡logo de bloqueio com a lista revalidada; outros bloqueios â†’ fechar confirmaÃ§Ã£o, `toast.error(mensagem)` e recarregar lista; erro de infraestrutura â†’ `toast.error` sem alterar estado local; renderizar `<AnoLetivoEncerramentoDialog>` controlado pelo estado de bloqueio. Manter cronÃ´metros/contratos existentes de `ConfirmDialog` e nÃ£o alterar criaÃ§Ã£o/ativaÃ§Ã£o implementadas em US1.

**Checkpoint**: US2 funcional e testÃ¡vel isoladamente â€” encerramento autoritativo com validaÃ§Ã£o de todas as turmas, diÃ¡logo acessÃ­vel com lista completa e revalidaÃ§Ã£o na confirmaÃ§Ã£o.

---

## Phase 5: User Story 3 - Encerramento somente por aÃ§Ã£o explÃ­cita, sem mudanÃ§a automÃ¡tica pela data (Priority: P2)

**Goal**: O ano letivo permanece `Ativo` mesmo apÃ³s `data_termino`; nenhuma rotina/trigger/agendamento/carregamento muda a situaÃ§Ã£o pela data; o encerramento manual Ã© permitido com data passada ou futura desde que as demais condiÃ§Ãµes sejam atendidas.

**Independent Test**: Com ano ativo cuja `data_termino` jÃ¡ passou, recarregar a tela e confirmar que continua `Ativo` (sem auditoria de encerramento); com todas as turmas fechadas, encerrar manualmente mesmo com data passada/futura. CenÃ¡rio 3.8 do [quickstart.md](./quickstart.md).

### Implementation for User Story 3

- [X] T010 [US3] Revisar `src/lib/actions/calendarios.ts`, `supabase-migrations/patch_ano_letivo_regras.sql` e `src/app/(app)/gestao-academica/estrutura-academica/TabCalendarios.tsx` para garantir que `data_termino` Ã© somente informativa: nenhuma das RPCs/aÃ§Ãµes/tela usa a data corrente ou `data_termino` para decidir transiÃ§Ã£o de situaÃ§Ã£o (a RPC de encerramento sÃ³ verifica `status='ativo'` e turmas abertas), nÃ£o hÃ¡ cron/trigger/rota de auto-encerramento e a passagem da data nÃ£o impede o encerramento manual; validar o cenÃ¡rio 3.8 do [quickstart.md](./quickstart.md) (SQL de data vencida, status permanece `ativo`, sem auditoria de encerramento, encerramento manual continua permitido) e corrigir qualquer lÃ³gica de data encontrada. (Depende de T005/T007/T009 para os arquivos finais.)

---

## Phase 6: User Story 4 - Manter aÃ§Ãµes coerentes com a situaÃ§Ã£o do ano e preservar o restante do mÃ³dulo (Priority: P2)

**Goal**: As aÃ§Ãµes exibidas fazem sentido com a situaÃ§Ã£o (planejamento: Ativar/Excluir; ativo: Encerrar/Excluir; encerrado: Reativar/Excluir, conforme regras existentes), a lista Ã© atualizada ao reativar a aba sem reaproveitar estado de outra escola, e calendÃ¡rios/eventos/permissÃµes/auditoria permanecem inalterados.

**Independent Test**: Percorrer as trÃªs situaÃ§Ãµes de ano conferindo as aÃ§Ãµes; alterar situaÃ§Ã£o em outra aba e reativar a aba para ver a atualizaÃ§Ã£o; testar Superadmin trocando de escola; validar criaÃ§Ã£o/ediÃ§Ã£o/exclusÃ£o de calendÃ¡rios/eventos, Reativar/Excluir ano, auditoria de transiÃ§Ãµes e ausÃªncia de novos recursos de permissÃ£o. CenÃ¡rios 3.11 e 3.12 do [quickstart.md](./quickstart.md).

### Implementation for User Story 4

- [X] T011 [US4] Em `src/app/(app)/gestao-academica/estrutura-academica/TabCalendarios.tsx`, conforme [contracts/ui-ano-letivo.md](./contracts/ui-ano-letivo.md) Â§2.3 e Â§5: usar `useTabActive()` (`@/lib/tab-params`) para revalidar a lista de anos ao reativar a aba (apÃ³s a primeira ativaÃ§Ã£o), preservando o ano selecionado por `id` (se ainda existir; senÃ£o primeiro ano) e mantendo o calendÃ¡rio/eventos selecionados quando o ano nÃ£o mudar; refletir mudanÃ§a de status do ano selecionado na matriz de aÃ§Ãµes; garantir que troca de escola (Superadmin) mantenha o reset existente de `selectedAno`/anos/calendÃ¡rios/eventos sem reaproveitar status de outra escola; conferir a matriz final de aÃ§Ãµes (Ativar somente `planejamento`, Encerrar somente `ativo`, Reativar/Excluir como hoje) e os textos de apoio/aviso de legado. (Depende de T006/T009; mesmo arquivo.)
- [ ] T012 [US4] Revisar e garantir a preservaÃ§Ã£o dos fluxos existentes conforme [contracts/actions-ano-letivo.md](./contracts/actions-ano-letivo.md) Â§3.6/Â§4â€“Â§5 e [quickstart.md](./quickstart.md) Â§3.12: manter `getAnosLetivos`, `deleteAnoLetivo`, mutaÃ§Ãµes de calendÃ¡rios/eventos e `Reativar Ano` sem mudanÃ§as de contrato; confirmar que apenas transiÃ§Ãµes concluÃ­das geram auditoria (`criar`/`editar` com snapshots), bloqueios nÃ£o auditam, nenhum recurso de permissÃ£o novo foi criado e o gate da tela continua `pode.visualizar('gestao-academica.estrutura-academica.calendarios')`; executar os cenÃ¡rios 3.12.1â€“3.12.6 do quickstart e corrigir eventuais regressÃµes (sem alterar `src/lib/actions/turmas-copia.ts`, Censo ou aÃ§Ãµes de turmas).

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: VerificaÃ§Ã£o estÃ¡tica, build, QA manual completo e documentaÃ§Ã£o da implementaÃ§Ã£o.

- [X] T013 [P] Executar `npx tsc --noEmit` e `npx eslint src/lib/ano-letivo-regras.ts src/lib/actions/calendarios.ts src/components/calendarios/ano-letivo-encerramento-dialog.tsx "src/app/(app)/gestao-academica/estrutura-academica/TabCalendarios.tsx"`; corrigir erros novos e confirmar que nÃ£o hÃ¡ achados novos alÃ©m do baseline prÃ©-existente do projeto (`any`/`set-state-in-effect`).
- [X] T014 [P] Executar `npx next build` na raiz do repositÃ³rio e confirmar build verde com as mesmas rotas (nenhuma rota nova); registrar o resultado.
- [ ] T015 Executar o QA manual dos cenÃ¡rios 3.1â€“3.12 de [quickstart.md](./quickstart.md) (criaÃ§Ã£o com/sem ativo, ativaÃ§Ã£o bloqueada, encerramento com turmas abertas/fechadas/sem turmas, data vencida, legado com 2 ativos, concorrÃªncia/RPC direta e corrida de turma reaberta, responsividade 320 pxâ€“desktop, dark mode, teclado/acessibilidade, auditoria, Superadmin e regressÃ£o de calendÃ¡rios/eventos/permissÃµes); confirmar 0 alteraÃ§Ãµes de dados em bloqueios/visualizaÃ§Ãµes e registrar pendÃªncias de ambiente (migration aplicada/T004).
- [X] T016 Atualizar `AGENTS.md` (seÃ§Ã£o Progress) com o resumo da spec 066 (1 migration `patch_ano_letivo_regras.sql` â€” aplicar via SQL Editor, 0 novas deps npm, arquivos novos/alterados, resultado das verificaÃ§Ãµes e pendÃªncias de QA/ambiente) e marcar as tasks concluÃ­das em `specs/066-ano-letivo-regras/tasks.md`; revisar o diff final confirmando que nÃ£o hÃ¡ novas rotas/permissÃµes/dependÃªncias, alteraÃ§Ãµes no Censo ou transiÃ§Ãµes automÃ¡ticas por data.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sem tarefas; nada a inicializar.
- **Foundational (Phase 2)**: T001 e T002 podem rodar em paralelo; T003 depende de T002; T004 depende de T001. **BLOQUEIA** todas as histÃ³rias.
- **User Stories (Phase 3+)**:
  - **US1 (T005â€“T006)**: T005 depende de T001/T002/T004; T006 depende de T002/T005 (e T001 aplicada para testar).
  - **US2 (T007â€“T009)**: T007 depende de T005 (mesmo arquivo `calendarios.ts`); T008 ([P], arquivo prÃ³prio) depende de T002 (tipos podem ser locais/importados) e pode rodar em paralelo com T007; T009 depende de T006/T007/T008 (mesmo `TabCalendarios.tsx` + actions + componente).
  - **US3 (T010)**: depende de T005/T007/T009 (revisÃ£o dos arquivos finais e QA de data).
  - **US4 (T011â€“T012)**: T011 depende de T006/T009 (mesmo `TabCalendarios.tsx`); T012 depende de T005/T007/T009/T010/T011 para revisÃ£o final.
- **Polish (Phase 7)**: T013/T014 apÃ³s todo o cÃ³digo das histÃ³rias; T015 apÃ³s T013/T014; T016 apÃ³s T015.

### User Story Dependencies

- **US1 (P1)**: independente apÃ³s a fundaÃ§Ã£o; entrega o MVP (criaÃ§Ã£o/ativaÃ§Ã£o com Ãºnico ativo, opÃ§Ã£o Ativo ausente quando hÃ¡ ativo, persistÃªncia fiel do status, aviso de legado).
- **US2 (P1)**: depende de US1 apenas no arquivo `calendarios.ts` (T005) e na tela (T006); entrega o bloqueio de encerramento com lista de turmas abertas.
- **US3 (P2)**: depende de US1/US2 para revisÃ£o dos arquivos finais; garante ausÃªncia de encerramento automÃ¡tico por data.
- **US4 (P2)**: depende de US1/US2 para consolidar matriz de aÃ§Ãµes, atualizaÃ§Ã£o por aba e preservaÃ§Ã£o dos fluxos existentes.

### Within Each User Story

- FundaÃ§Ã£o (T001â€“T004) antes de qualquer consumer.
- US1: actions (T005) â†’ UI criaÃ§Ã£o/legado/ativaÃ§Ã£o (T006).
- US2: actions de encerramento (T007) em paralelo ao componente de diÃ¡logo (T008) â†’ integraÃ§Ã£o na tela (T009).
- US3: revisÃ£o/validaÃ§Ã£o de data apÃ³s arquivos finais (T010).
- US4: refresh por aba/matriz final (T011) â†’ revisÃ£o de preservaÃ§Ã£o/regressÃµes (T012).
- VerificaÃ§Ã£o estÃ¡tica, build, QA manual e documentaÃ§Ã£o no polimento.

### Parallel Opportunities

- **T001** (`supabase-migrations/patch_ano_letivo_regras.sql`) e **T002** (`src/lib/ano-letivo-regras.ts`) podem rodar em paralelo (arquivos diferentes, sem dependÃªncia).
- **T004** (aplicaÃ§Ã£o da migration no ambiente) pode rodar em paralelo com **T002/T003**, apÃ³s T001.
- **T007** (actions de encerramento em `calendarios.ts`) e **T008** (novo componente `ano-letivo-encerramento-dialog.tsx`) podem rodar em paralelo apÃ³s T008 ser independente de arquivo; ambos dependem da fundaÃ§Ã£o e T007 depende de T005.
- **T013** (`tsc`/`eslint`) e **T014** (`next build`) podem rodar em paralelo (verificaÃ§Ãµes independentes de leitura/build).

---

## Parallel Example: FundaÃ§Ã£o

```text
Task: "Criar migration supabase-migrations/patch_ano_letivo_regras.sql com 3 RPCs transacionais"  # T001
Task: "Criar src/lib/ano-letivo-regras.ts com helpers puros e mensagens canÃ´nicas"             # T002
```

## Parallel Example: US2 (apÃ³s T005/T006)

```text
Task: "Implementar getPendencias/encerrarAnoLetivo em src/lib/actions/calendarios.ts"           # T007 [US2]
Task: "Criar src/components/calendarios/ano-letivo-encerramento-dialog.tsx"                     # T008 [P] [US2]
```

## Parallel Example: Polish

```text
Task: "Executar tsc --noEmit e eslint nos arquivos novos/alterados"                            # T013
Task: "Executar npx next build e confirmar rotas"                                              # T014
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 2 (T001â€“T004): migration aplicada no ambiente de teste + mÃ³dulo neutro validado por smoke.
2. Complete Phase 3: User Story 1 (T005â€“T006) â€” criaÃ§Ã£o/ativaÃ§Ã£o com um Ãºnico ativo, opÃ§Ã£o Ativo ausente quando hÃ¡ ativo, status persistido fielmente, aviso de legado.
3. **STOP and VALIDATE**: executar cenÃ¡rios 3.1, 3.2, 3.3 e 3.9 do quickstart (criaÃ§Ã£o com/sem ativo, bloqueio de ativaÃ§Ã£o, legado duplicado).
4. Deploy/demo se desejado.

> O MVP jÃ¡ cobre o erro grave reportado (dois anos ativos e conversÃ£o silenciosa). O bloqueio de encerramento por turmas abertas entra em US2 (T007â€“T009); a garantia de data em US3 (T010) e a consolidaÃ§Ã£o/preservaÃ§Ã£o em US4 (T011â€“T012). Para entrega completa, concluir US1 + US2 + US3 + US4 antes do polish.

### Incremental Delivery

1. FundaÃ§Ã£o (T001â€“T004) â†’ RPCs transacionais + helpers puros prontos.
2. US1 (T005â€“T006) â†’ Ãºnico ano ativo, criaÃ§Ã£o fiel ao status e aviso de legado (MVP).
3. US2 (T007â€“T009) â†’ encerramento bloqueado com lista de turmas abertas e revalidaÃ§Ã£o.
4. US3 (T010) â†’ garantia de que a data nÃ£o encerra automaticamente.
5. US4 (T011â€“T012) â†’ matriz de aÃ§Ãµes/refresh por aba e preservaÃ§Ã£o de calendÃ¡rios/eventos/permissÃµes/auditoria.
6. Polish (T013â€“T016) â†’ `tsc`, `eslint`, `next build`, QA manual do quickstart, `AGENTS.md` e diff final.

### Parallel Team Strategy

1. Time conclui FundaÃ§Ã£o: Dev A cria migration (T001) + aplica em teste (T004); Dev B cria mÃ³dulo neutro (T002) + smoke (T003).
2. ApÃ³s fundaÃ§Ã£o:
   - Dev A: US1 actions/UI (T005â€“T006) â†’ US2 actions/tela (T007, T009) â†’ US4 (T011â€“T012).
   - Dev B: componente de diÃ¡logo (T008) em paralelo; revisÃ£o de US3 (T010) e QA do quickstart;
   - Dev C: preparar SQL de apoio/QA, revisar acessibilidade/responsividade e auditoria.
3. Integrar e executar Polish em conjunto.

---

## Notes

- Sem tasks de teste automatizado: o projeto nÃ£o possui suÃ­te; a validaÃ§Ã£o usa `npx tsc --noEmit`, `npx eslint`, `npx next build`, smoke dos helpers puros e o [quickstart.md](./quickstart.md).
- **1 migration** (`patch_ano_letivo_regras.sql`, aplicar via SQL Editor antes de testar/publicar), 0 novas dependÃªncias npm, 0 novas rotas/permissÃµes, 0 alteraÃ§Ãµes no Censo.
- T005â€“T007, T009 e T011 editam `src/lib/actions/calendarios.ts`/`TabCalendarios.tsx` e devem ser executadas em sequÃªncia; T001, T002, T004, T008, T013 e T014 sÃ£o os pontos de paralelismo real.
- O estado das tasks deve ser atualizado para `[X]` conforme a implementaÃ§Ã£o avanÃ§ar (T016).
- Bloqueios nÃ£o geram dados nem auditoria; transiÃ§Ãµes concluÃ­das registram `criar`/`editar` em `academico_anos_letivos`; dados legados com 2+ ativos nÃ£o sÃ£o corrigidos automaticamente.
