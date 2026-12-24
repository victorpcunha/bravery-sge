# Research: Sessão Segura, Financeiro por Período e Expiração do Portal

**Feature**: 058-sessao-segura-financeiro-portal
**Date**: 2026-12-23

## R1 — Modelo de sessão interna por guia

**Decision**: A sessão interna será emitida e validada pelo servidor, com dois fatores de vínculo:

- cookie `HttpOnly` com segredo opaco da sessão;
- token aleatório de guia em `sessionStorage`, enviado no cabeçalho `x-sge-aba` por um interceptor único de `fetch` para chamadas de Server Action;
- registro em `sessoes_internas` com hashes dos dois segredos, ator, estado e presença.

**Rationale**: `localStorage` sobrevive ao fechamento do navegador e é restaurado junto com as abas. `sessionStorage` sozinho também pode ser restaurado pelo navegador em “continuar de onde parou”, e cookie é compartilhado por todas as guias. Separar cookie (autenticação) de token de guia (posse da guia) é o que permite ao servidor recusar uma segunda guia e revogar a primeira. O token de guia em cabeçalho não exige alterar a assinatura de todas as Server Actions.

**Alternatives considered**:

- **Apenas `sessionStorage`**: rejeitado; o navegador pode restaurar o storage e não há como bloquear a guia antiga no servidor.
- **Apenas cookie de sessão**: rejeitado; todas as guias compartilham o cookie e o servidor não distingue a guia dona.
- **Token em todas as assinaturas de action**: rejeitado pelo tamanho do refactor e risco de esquecimento em centenas de chamadas.
- **API routes para tudo**: rejeitado pela Constituição (Server Actions First).

## R2 — Presença, fechamento e restauração

**Decision**:

- Heartbeat a cada 20–30 s atualiza `visto_em` e `presenca_expira_em = agora + 120 s`.
- No `pagehide` da guia dona, enviar `POST /api/sessao/saida` com `keepalive`/`sendBeacon`, que agenda o encerramento para ~3 s (`fechar_em = agora + 3 s`).
- Ao carregar/recarregar a mesma guia, o heartbeat cancela `fechar_em`. Assim F5 mantém a sessão; fechar de fato encerra após a janela curta.
- Crash/queda de energia: sem heartbeat, a presença expira em até 120 s.
- Restauração de abas após reabrir o navegador não encontra sessão ativa/presença válida; exige login.
- BroadcastChannel `sge-sessao` avisa guias da mesma origem sobre substituição; verificação leve a cada 5 s (somente quando a guia está visível) cobre guia/dispositivo remoto; operações são recusadas imediatamente pelo servidor.

**Rationale**: `pagehide` não distingue reload de fechamento; o fechamento agendado com cancelamento por heartbeat resolve os dois casos sem logout em F5. O TTL de 120 s cobre o caso sem evento e atende ao limite de 2 minutos da spec.

**Alternatives considered**:

- **Só TTL**: rejeitado por deixar sessão viva por até 2 min após fechamento normal.
- **`beforeunload` síncrono**: rejeitado por não ser confiável em mobile e por bloquear navegação.
- **WebSocket/SSE de presença**: rejeitado por introduzir infraestrutura e novo padrão; polling leve atende.

## R3 — Sessão única e substituição com confirmação

**Decision**:

- Login valida credenciais no servidor e não cria sessão se já existir sessão ativa para a credencial (ou guia autenticada no mesmo navegador).
- É criada uma confirmação pendente com token temporário (expira em ~2 min) ligada à sessão que será substituída; o cliente apresenta o diálogo.
- Confirmar executa transação: encerra a sessão anterior com motivo `substituida`, cria a nova e apaga a confirmação.
- Cancelar apaga a confirmação e não altera a anterior.
- Um índice único parcial garante no máximo uma sessão `ativa` por `auth_user_id`; a troca é transacional.
- A guia antiga recebe a revogação por BroadcastChannel/verificação e perde acesso no servidor imediatamente.

**Rationale**: Evita bloqueio permanente em caso de perda de dispositivo e atende à escolha do usuário. Só depois de credenciais válidas o sistema revela que existe sessão ativa, evitando enumeração de contas.

**Alternatives considered**:

- **Bloquear nova sessão**: rejeitado pela decisão do usuário.
- **Encerrar a anterior sem confirmar**: rejeitado por risco de derrubar alguém no meio de um formulário sem intenção.
- **Confiar só em BroadcastChannel**: rejeitado para dispositivos diferentes.

## R4 — Autorização server-side e bootstrap de contexto

**Decision**:

- Toda Server Action protegida chama um guard central que lê cookie + cabeçalho de guia, valida a sessão/presença e retorna `{ sessaoId, authUserId, pessoaId, isSuperAdmin }`. Perfis/escola/permissões são derivados do ator, nunca do `pessoaId`/`schoolId` enviados.
- Corrigir `validarPermissao`, `validarEscolaDaPessoa` e `validarPermissaoEstrita` para negar quando pessoa/contexto não existir (hoje há retornos `true`/`return` fail-open).
- Um novo contexto de sessão (RPC/consulta única) retorna pessoa, superadmin, escolas acessíveis, permissões do vínculo e ano letivo ativo. `AuthProvider`/`usePermissoes` leem desse contexto e não repetem `getUserAuthInfo`, `getPessoaPorEmail` e `getPermissoesPorPessoa`.
- Cache do contexto no cliente por sessão + escola; invalidar ao salvar perfis/usuários/escolas e ao trocar escola; ao voltar o foco, revalidar com TTL curto.
- Senhas e troca de senha passam a Server Actions; o browser interno não guarda sessão Supabase. Consultas diretas atuais (`bncc/*`, agenda, fila Asaas) migram para actions autenticadas. O Portal mantém seu próprio fluxo separado (R8).

**Rationale**: Hoje o identificador vem do cliente e os validadores são repetidos e caros. A mudança atende à Constituição II e elimina uma cadeia de chamadas responsável por boa parte dos 1,5 s de inicialização.

**Alternatives considered**:

- **Manter Supabase Auth no browser e só validar JWT nas actions**: rejeitado; o token continuaria persistente e compartilhado entre guias, e a migração de todas as actions ainda seria necessária.
- **RLS no Supabase com JWT do usuário**: rejeitado nesta entrega por exigir reescrever todo o acesso hoje feito com `service_role` e não resolver sozinho sessão única/presença.

## R5 — Fechamento de guia sem API de negócio

**Decision**: A rota `POST /api/sessao/saida` recebe apenas o cookie e o cabeçalho da guia e chama o mesmo módulo de sessão usado pelas actions; não contém regra própria.

**Rationale**: `sendBeacon`/`keepalive` só funciona com URL; Server Actions não são endereçáveis dessa forma. A Constituição proíbe API Routes para lógica de negócio, mas esta rota é transporte.

**Alternatives considered**:

- **Server Action no unload**: rejeitado por não ser garantido em fechamento de aba.
- **Não encerrar no fechamento**: rejeitado pela spec (logout imediato).

## R6 — Financeiro: agregação no PostgreSQL em uma chamada

**Decision**:

- Nova RPC `dashboard_financeiro_agregado(school_id, ano_letivo_id, ano, mes_ref nullable, tipo, hoje)` retorna JSON com KPIs, série mensal, visão global, vencidas, próximos vencimentos e pendência de responsável.
- A RPC resolve o ano letivo selecionado e faz os agregados com CTEs sobre planos do ano/escola, mensalidades e matrículas/turmas; `mes_ref = null` significa ano inteiro.
- Função SQL `classificar_tipo_cobranca(tipos_turma)` espelha `classificarTurma`/`classificarTipoCobranca` para classificar Curricular vs AEE/Complementares sem trazer linhas ao app.
- Uma RPC por atualização; o frontend não pagina planos/mensalidades.
- Índices: planos `(school_id, ano_letivo_id, id)`, mensalidades `(plano_id, situacao, vencimento) INCLUDE (valor, pago_em, competencia)` e índice de pagos por `(plano_id, pago_em)`, matrículas `(school_id, ano_letivo_id, ativo, situacao) INCLUDE (aluno_id, turma_id)`, responsáveis `(aluno_id, responsavel_financeiro)`.
- A permissão de leitura de visão geral/cobranças continua validada na action, que decide quais blocos devolver; `service_role` é o único executor da função.

**Rationale**: Trazer milhares de linhas e fazer dezenas de round trips é a causa dos 3–8 s. Uma única agregação no banco, com índices, tende a ficar abaixo de 500 ms e reduz o volume trafegado.

**Alternatives considered**:

- **Otimizar as consultas atuais mantendo o carregamento no app**: reduziria round trips, mas ainda transfere todas as mensalidades do ano; insuficiente para a meta.
- **View materializada**: rejeitada por complexidade de invalidação a cada baixa/edição/Asaas; o volume por escola não exige.
- **Cache em memória**: rejeitado por risco de números financeiros desatualizados e por não funcionar de forma confiável em serverless.

## R7 — Semântica do período financeiro

**Decision**:

- O filtro vira **Período de referência**: 12 meses + “O ano inteiro”; padrão mês atual.
- Limites de data: mês selecionado dentro do ano civil do ano letivo, ou 1º/jan–31/dez do ano civil do ano letivo.
- Todas as regras dos cinco KPIs usam o período: Previsto por vencimento; Recebido por `pago_em`; Em aberto pendente com vencimento ≥ hoje dentro do período; Vencido pendente com vencimento < hoje dentro do período; Inadimplência = Vencido ÷ Previsto do período.
- Visão global ignora Tipo, mas usa o período nas três colunas; Total = soma das linhas.
- Gráfico mostra 12 meses do ano, filtrado por Tipo, com destaque do mês selecionado (nenhum destaque no ano inteiro).
- Vencidas usa o período e Tipo (mais atrasadas primeiro, até 5).
- Próximos vencimentos independe do período (hoje..hoje+6), filtrado por ano letivo e Tipo.
- Pendência de responsável independe de período e Tipo.
- Parcelas que vencem fora do ano civil do ano letivo não entram nos indicadores por período, mesmo pertencendo a plano do ano; continuam em Cobranças/Portal.

**Rationale**: Elimina a mistura de escopos que hoje faz “Vencido” ser anual e “Inadimplência” mensal. O ano inteiro continua disponível como escolha explícita.

**Alternatives considered**:

- **Vencido/Em aberto sempre anuais**: rejeitado pelo usuário; ele quer que sigam o período, com ano inteiro opcional.
- **Usar competência em vez de vencimento/pagamento**: rejeitado; a spec e a regra atual usam vencimento para Previsto e data de pagamento para Recebido.

## R8 — Portal do Responsável com inatividade de 60 minutos

**Decision**:

- Sessão de portal emitida pelo servidor com cookie opaco `HttpOnly` persistente (para permitir reabertura antes de 60 min) e registro `sessoes_portal` com `auth_user_id`, `person_id`, `ultima_atividade_em`, `expira_em = ultima_atividade + 60 min`, status.
- Login do portal passa a ser Server Action que valida credenciais no Supabase Auth e cria a sessão de portal; o browser do portal deixa de guardar sessão Supabase. Logout revoga.
- `obterSessaoPortalAtual` somente lê estado e retorna `expiraEm` + `servidorAgora` + `emAviso`; não renova.
- `registrarAtividadePortal` é chamado com throttle por interação real (clique/teclado/scroll/touch/navegação) enquanto `restante > 30 min`; não renova dentro da faixa de aviso e nunca é chamado por polling/background.
- Ao cruzar 30 min restantes, UI mostra timer `Sessão: XXm XXs` e pop-up. “Continuar conectado” chama `renovarSessaoPortal` e zera a inatividade; “Sair agora” revoga; fechar pop-up não renova.
- `expira_em` é a autoridade. Guard de todas as actions do portal recusa sessão expirada. Timer usa `expiraEm - servidorAgora` + recalculo ao voltar a visibilidade, imune a throttling de timers.
- Multi-guias do portal compartilham a mesma sessão de cookie; atividade/renovação em uma atualiza as demais via BroadcastChannel/localStorage e reconsulta leve.
- Portal continua independente do sistema interno e sem regra de guia única.

**Rationale**: Evita depender de `setInterval` ou do relógio local, funciona com navegador fechado (o tempo simplesmente passa) e mantém o comportamento “continua logado se voltar antes de 60 min”.

**Alternatives considered**:

- **Só timer no cliente com `setTimeout`**: rejeitado; não expira com navegador fechado e congela em aba suspensa.
- **Expiração do token Supabase**: rejeitada; o SDK renova automaticamente e não mede inatividade real.
- **Logout imediato ao fechar navegador**: rejeitado pelo usuário; ele pediu 60 min de inatividade.

## R9 — Financeiro no frontend: filtros, skeleton e corrida

**Decision**:

- Remover o eco do ano resolvido: o estado `anoId` do cliente só muda por ação do usuário; o valor efetivo vem de `filtrosAplicados`.
- Matriz única de dependências (`FINANCEIRO_DEPENDENCIAS`) define grupos `periodo`, `tipo` e `ano`. Ao iniciar uma consulta, o hook compara os filtros anteriores com os próximos e marca apenas os grupos afetados como carregando.
- Dados atuais permanecem para blocos não afetados; resposta é aplicada só se a sequência for a mais recente. Em erro, preserva o que já existia e mostra retry.
- Série/gráfico não é recarregada por período; apenas o destaque muda no cliente.
- Abas do Dashboard: carregar somente a aba ativa; manter cache por aba/escola dentro da sessão do componente; limpar na troca de escola; não montar/consultar Financeiro enquanto não estiver ativo.

**Rationale**: Atende aos critérios de skeleton granular e evita a sensação de tela recarregando tudo; resolve também a consulta duplicada observada nos logs.

**Alternatives considered**:

- **Skeleton de página inteira**: rejeitado por não deixar claro o que mudou e por perda de contexto.
- **Uma action por bloco**: mais idas ao banco e mais complexidade; uma RPC já retorna tudo rápido.

## R10 — Meta de 500 ms e método de medição

**Decision**:

- Medir em `next build` + `next start` ou ambiente de homologação/produção aquecido, com massa de pelo menos 500 matrículas e 6.000 mensalidades.
- Registrar no DevTools/Network o tempo de 5 execuções de: troca de escola, abertura do Financeiro e troca de ano/período/tipo; calcular p95.
- Antes de medir, reduzir auth/bootstrap a uma chamada e o Financeiro a uma RPC; comparar.
- Se após isso o RTT rede+banco dominar, avaliar região do deploy próxima ao Supabase; não introduzir cache financeiro longo.
- Cold start/compilação do `next dev` são reportados à parte e não entram na meta.

**Rationale**: A meta de 500 ms precisa ser verificável e não pode ser “alcançada” escondendo latência com dados velhos ou medindo em dev com compilação.

## R11 — Validação de paridade financeira

**Decision**: Manter a função pura TS atual como referência e criar um script de smoke que roda os mesmos casos na regra TS e compara com o JSON da RPC em banco de teste. Casos obrigatórios: pagamento no mês, pagamento retroativo, vencida em mês anterior, futura, cancelada, isenta, desconto, AEE/complementar, mês futuro, mês passado, ano inteiro e parcela vencendo em ano civil seguinte.

**Rationale**: Mover a agregação para SQL cria risco de divergência silenciosa; os testes de paridade e os totais de Cobranças são a barreira.

## R12 — Decisões fora do escopo

- Inatividade automática do sistema interno (15 min sugeridos em conversa) não foi confirmada e fica fora desta entrega.
- Sessão única no portal não é aplicada; apenas inatividade.
- Não há novas permissões nem novos recursos de menu.
- Não há novas dependências npm previstas; se a implementação precisar, exigirá aprovação conforme Constituição X.
