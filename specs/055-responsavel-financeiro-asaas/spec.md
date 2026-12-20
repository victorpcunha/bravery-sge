# Feature Specification: Responsável Financeiro do Aluno e Integração de Cobranças com Asaas (Sandbox)

**Feature Branch**: `055-responsavel-financeiro-asaas`

**Created**: 2026-12-15

**Status**: Draft

**Input**: User description: "Definir o responsável financeiro único por aluno (vínculo simétrico no cadastro do aluno e do responsável, com flag exclusiva por aluno), tornar a pendência de alunos sem responsável financeiro acionável em Faturamento (lista dedicada com atalho para o cadastro do aluno na aba de responsáveis) e integrar o Faturamento ao Asaas no ambiente Sandbox: cliente por responsável financeiro, cobrança explícita por mensalidade com Pix, boleto e cartão à vista pela fatura hospedada, webhook idempotente para atualização de pagamentos, sincronização das alterações locais e configuração global server-side com preparação para futuro modelo de subcontas por escola."

## Contexto

O módulo de Faturamento (spec 043) já cobre configuração padrão, geração de planos em massa, planos individuais, mensalidades, baixa manual, isenção, cancelamento, saída do aluno, visão geral, cobranças, visão do Dashboard e auditoria. Também já existem campos reservados para um provedor de pagamentos na base, porém ainda sem uso: identificador de cliente externo no plano, identificador da cobrança, situação externa, URL da fatura e data de sincronização nas mensalidades.

Hoje o maior bloqueio para a integração com o Asaas é cadastral: o responsável financeiro de um aluno não é registrado de forma explícita. O vínculo aluno↔responsável só é editado no cadastro do responsável, sem indicar quem é o responsável financeiro; a geração em massa usa um flag legado (`principal`) que não é editável na interface e, quando não há vínculo, cria planos sem responsável. A pendência "planos sem responsável financeiro" aparece somente em Faturamento → Visão Geral e leva para a tela de Cobranças sem filtro, sem permitir resolver o problema.

Esta entrega resolve essas lacunas em duas etapas encadeadas:

1. **Responsável financeiro único por aluno** e pendência acionável, com vínculo simétrico no cadastro do aluno e do responsável.
2. **Integração com o Asaas Sandbox**: cliente de cobrança por responsável financeiro (reaproveitado entre irmãos e planos), envio explícito de mensalidades como cobranças com fatura hospedada (Pix, boleto e cartão à vista), atualização automática por webhook idempotente, sincronização das alterações locais e visibilidade do status/link da cobrança no sistema.

Nesta entrega a conta Asaas é única (conta da Bravery, ambiente Sandbox). O modelo futuro de subcontas por escola (BaaS/split) não é implementado, mas a configuração do provedor é resolvida por escola de forma que a migração futura não exija mudar o domínio financeiro nem os registros de cliente/cobrança.

Esta spec define **comportamento observável, regras de exibição e regras de negócio**. Não define implementação.

## Clarifications

### Session 2026-12-15

- Q: Onde aparece a pendência de aluno sem responsável financeiro? → A: Em Faturamento → Visão Geral (substituindo a contagem de planos por contagem de alunos com matrícula ativa sem responsável financeiro) e também na aba Financeiro do Dashboard quando ela estiver disponível para o usuário, com link direto para a lista dedicada.
- Q: "Responsável financeiro" substitui o parentesco (Mãe/Pai/Responsável Legal)? → A: Não. O parentesco permanece e o responsável financeiro é uma marcação exclusiva adicional no vínculo: a mesma pessoa pode ser "Mãe" e responsável financeiro; no máximo um vínculo por aluno pode estar marcado.
- Q: Como resolver a pendência a partir da lista? → A: Cada aluno da lista tem a ação "Vincular responsável", que abre o cadastro do aluno (tela de Usuários) diretamente na seção/aba "Responsáveis", onde o vínculo é adicionado ou marcado como financeiro.
- Q: O plano de cobrança continua permitindo escolher qualquer responsável do aluno? → A: Não. O plano usa o responsável financeiro do aluno como único responsável; a seleção manual de outro responsável deixa de ser permitida. Alterar o responsável financeiro do aluno atualiza os planos ativos do aluno automaticamente.
- Q: Quando as cobranças são criadas no Asaas? → A: Por ação explícita ("Enviar ao Asaas"), individual ou em lote, nunca automaticamente na geração em massa de planos.
- Q: Formas de pagamento do MVP? → A: Pix, boleto e cartão à vista por meio da fatura hospedada do Asaas, com o pagador escolhendo a forma habilitada. Nenhum dado de cartão passa pelo sistema. Parcelamento de cartão fica fora do escopo.
- Q: Cliente no Asaas é por aluno, por plano ou por responsável? → A: Por responsável financeiro (pessoa), vinculado à escola; o mesmo cliente é reaproveitado para todos os alunos e planos daquele responsável.
- Q: O que acontece com uma mensalidade já enviada ao Asaas quando há baixa manual, cancelamento, isenção, alteração do plano ou saída do aluno? → A: A operação local é concluída e a cobrança externa pendente correspondente é cancelada ou atualizada; se a comunicação com o provedor falhar, o item fica marcado com erro de sincronização e pode ser reprocessado, sem desfazer a operação local.

## Product Experience Principles Applied *(mandatory)*

### Applied Principles

- **PE-101** — Cada tela/aba tem um objetivo principal: manter o cadastro do aluno/responsável, resolver pendências de responsável financeiro, enviar cobranças ao provedor.
- **PE-102** — Fica evidente o propósito da lista "Alunos sem responsável financeiro" e do que significa "Responsável financeiro" e "Enviada ao Asaas" em cada contexto.
- **PE-103** — A ação principal é única e destacada: "Vincular responsável" na pendência, "Salvar" no cadastro, "Enviar ao Asaas" no lote/plano.
- **PE-201** — Na lista de pendências, aluno e turma são as informações essenciais; dados do plano/valor são secundários.
- **PE-202** — Contexto (escola, ano letivo, turma) aparece antes da listagem e das ações.
- **PE-203** — A marcação "Responsável financeiro" e o estado de sincronização ("Enviada", "Paga", "Erro de sincronização", "Não enviada") têm peso visual próprio com rótulo textual.
- **PE-204** — Vínculos do aluno, lista de pendências e estados de sincronização ficam agrupados em blocos distintos e compreensíveis isoladamente.
- **PE-205** — Resultados de envio em lote são resumidos (enviadas, ignoradas, falhas) com lista detalhada sob demanda; falhas nunca são truncadas.
- **PE-301** — Faturamento → Visão Geral permanece em layout de monitoramento; a lista de alunos sem responsável financeiro usa layout de listagem.
- **PE-302** — A lista de alunos sem responsável financeiro e a seleção em Cobranças são layouts de listagem.
- **PE-304** — Edição de vínculos no cadastro do aluno/responsável usa o cadastro existente com seções organizadas.
- **PE-401** — Alterar o responsável financeiro de um aluno com planos/cobranças pendentes, remover vínculo financeiro, cancelar cobranças externas e reenviar itens com erro exigem confirmação explícita quando houver impacto.
- **PE-402** — Erros orientam a correção: ausência de responsável financeiro, responsável sem documento/contato obrigatório, falha de comunicação com o provedor e item já processado informam o motivo e o próximo passo.
- **PE-403** — Envios, sincronizações e alterações de vínculo comunicam imediatamente quantidades e resultado.
- **PE-404** — Durante envio em lote/sincronização, o operador sabe que a operação está em andamento e qual é o impacto.
- **PE-405** — Falha de envio não perde a seleção nem os dados preenchidos e permite nova tentativa.
- **PE-501** — Estados vazios orientam o próximo passo: nenhum aluno pendente, nenhum responsável vinculado, nenhuma mensalidade pendente para envio.
- **PE-502** — "Nenhum aluno sem responsável financeiro" é distinto de "filtro sem resultado".
- **PE-601** — Cadastro do aluno/responsável, lista de pendências e Cobranças continuam utilizáveis em celular.
- **PE-602** — Listas viram cartões em telas pequenas; nenhuma tela exige rolagem horizontal da página.
- **PE-603** — Toggles de responsável financeiro, links de fatura, seletores e ações de linha mantêm área de toque adequada.
- **PE-604** — Em telas pequenas, aluno, turma e estado de sincronização permanecem prioritários.
- **PE-701** — O fluxo de resolução da pendência tem começo e fim claros: ver pendência → abrir lista → vincular responsável no cadastro do aluno → retornar e ver a pendência atualizada.
- **PE-703** — O operador sempre sabe qual escola, ano letivo e aluno está editando, inclusive ao ser redirecionado entre Faturamento e Usuários.
- **PE-704** — Padrões inteligentes: responsável financeiro existente é pré-selecionado no plano; ano letivo ativo é padrão nas listas.
- **PE-802** — O estado de sincronização com o provedor é destacado na linha da mensalidade e no plano.
- **PE-901** — A marcação de responsável financeiro e os estados de sincronização não dependem exclusivamente de cor; usam rótulo e/ou ícone.
- **PE-902** — Toggles, busca de responsáveis, links e ações de linha são operáveis por teclado, com foco visível.
- **PE-904** — O estado selecionado/não selecionado do toggle de responsável financeiro é anunciado claramente.
- **PE-905** — Mensagens usam a linguagem do domínio: "Responsável financeiro", "Alunos sem responsável financeiro", "Enviar ao Asaas", "Enviada ao Asaas", "Erro de sincronização", "Reprocessar sincronização", "Pagar fatura".

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Definir o responsável financeiro único do aluno (Priority: P1)

A secretaria abre o cadastro de um aluno e encontra a seção **Responsáveis**, que lista os responsáveis vinculados. Ela adiciona um responsável já cadastrado informando o parentesco (Mãe, Pai ou Responsável Legal) e marca um deles como **Responsável financeiro**. Se marcar outro, o anterior é desmarcado — só pode haver um por aluno. A mesma marcação também está disponível no cadastro do responsável, na seção "Vínculo com Alunos", editando o mesmo vínculo. A remoção do vínculo financeiro deixa o aluno sem responsável financeiro e é refletida nas duas telas.

**Why this priority**: É a base cadastral de toda a cobrança (planos, pendências e cliente no Asaas). Sem um único responsável financeiro por aluno não é possível evitar duplicidade de clientes no provedor.

**Independent Test**: Vincular dois responsáveis ao mesmo aluno, marcar o primeiro como financeiro, depois marcar o segundo e conferir que o primeiro foi desmarcado nas duas telas; remover o vínculo e conferir que o aluno volta a aparecer como sem responsável financeiro.

**Acceptance Scenarios**:

1. **Given** um aluno sem vinculados, **When** a secretaria busca um responsável já cadastrado, informa o parentesco e salva o vínculo, **Then** o responsável aparece na seção Responsáveis do aluno e o aluno continua sem responsável financeiro até que um vínculo seja marcado.
2. **Given** um aluno com dois responsáveis vinculados, **When** um deles é marcado como responsável financeiro, **Then** exatamente um vínculo fica marcado.
3. **Given** um aluno já com responsável financeiro, **When** outro vínculo é marcado como responsável financeiro, **Then** o anterior é desmarcado automaticamente e o novo fica marcado, com confirmação quando houver plano pendente ou sincronizado.
4. **Given** um responsável marcado como financeiro no cadastro do aluno, **When** o cadastro do mesmo responsável é aberto em "Vínculo com Alunos", **Then** o vínculo aparece marcado como responsável financeiro daquele aluno.
5. **Given** um aluno com responsável financeiro e outro sem, **When** a listagem/cadastro do responsável é exibida, **Then** a marcação de financeiro é exibida por aluno e marcar um aluno não altera os outros.
6. **Given** um vínculo antigo marcado como principal, **When** a migração de dados é aplicada, **Then** ele passa a ser o responsável financeiro do aluno.
7. **Given** um usuário sem permissão de edição de usuários, **When** acessa o cadastro do aluno, **Then** consegue visualizar os responsáveis, mas não adicionar, remover ou alterar a marcação de financeiro.

---

### User Story 2 - Resolver a pendência de alunos sem responsável financeiro (Priority: P1)

Na **Visão Geral do Faturamento**, a pendência mostra quantos alunos com matrícula ativa no ano letivo não têm responsável financeiro. Ao acionar **"Ver alunos sem responsável financeiro"**, a secretaria vê uma lista com aluno, turma, ano letivo e, quando houver, plano e valor. Em cada linha, **"Vincular responsável"** abre o cadastro do aluno diretamente na seção **Responsáveis**. Depois de vincular/marcar o responsável financeiro e voltar, o aluno não aparece mais na lista e a pendência é recalculada. A mesma pendência também aparece na aba **Financeiro do Dashboard** quando disponível para o usuário.

**Why this priority**: Hoje a pendência não tem saída e bloqueia a cobrança. Sem uma lista acionável, a integração com o provedor não tem como cobrar de forma consistente.

**Independent Test**: Com um aluno ativo sem responsável financeiro, abrir Faturamento → Visão Geral, acionar a pendência, conferir a linha do aluno, clicar em "Vincular responsável", salvar o vínculo financeiro no cadastro do aluno, voltar à lista e conferir que a pendência zerou (ou diminuiu) e o aluno saiu da lista.

**Acceptance Scenarios**:

1. **Given** a escola com N alunos ativos no ano letivo sem responsável financeiro, **When** a Visão Geral do Faturamento é exibida, **Then** a pendência mostra a contagem de alunos (distintos) sem responsável financeiro e a ação "Ver alunos sem responsável financeiro".
2. **Given** a pendência acionada, **When** a lista abre, **Then** exibe aluno, turma e, quando existir plano ativo, plano/valor; alunos sem responsável aparecem mesmo que ainda não tenham plano.
3. **Given** uma linha da lista, **When** a secretaria aciona "Vincular responsável", **Then** o cadastro do aluno é aberto já na seção Responsáveis, preservando o contexto de retorno à lista.
4. **Given** um aluno sem responsável financeiro na lista, **When** um vínculo é marcado como financeiro e o usuário retorna à lista, **Then** o aluno deixa de aparecer e a contagem da pendência é atualizada.
5. **Given** que a aba Financeiro do Dashboard está disponível para o usuário (permissão de Faturamento), **When** o Dashboard é exibido, **Then** a pendência de alunos sem responsável financeiro é exibida com o mesmo link para a lista.
6. **Given** nenhum aluno sem responsável financeiro, **When** a lista é aberta, **Then** há estado vazio orientando que todas as matrículas ativas possuem responsável financeiro.
7. **Given** usuário com permissão de visualização de Faturamento mas sem permissão de edição de usuários, **When** tenta abrir o cadastro do aluno pela lista, **Then** vê a lista em modo somente leitura com orientação sobre quem pode vincular.
8. **Given** filtros de busca/turma na lista, **When** não há correspondência, **Then** a mensagem distingue "filtro sem resultado" de "não há alunos pendentes".

---

### User Story 3 - Enviar mensalidades ao Asaas por ação explícita (Priority: P2)

Na tela de **Cobranças**, a secretaria seleciona mensalidades pendentes de um ou mais alunos e aciona **"Enviar ao Asaas"**, ou faz o envio individual a partir do plano da matrícula. O sistema garante que o responsável financeiro do aluno existe e está válido; cria (ou reaproveita) o cliente do responsável no Asaas; cria uma cobrança por mensalidade com valor, vencimento, descrição identificando escola/aluno/competência e referência externa para conciliação; e guarda o link da fatura hospedada, onde o pagador escolhe Pix, boleto ou cartão à vista. O sistema mostra o resumo do lote (enviadas, ignoradas, falhas com motivo) e continua exibindo a mensalidade como pendente no Faturamento até que o pagamento seja confirmado.

**Why this priority**: É o núcleo da integração: transforma a mensalidade local em cobrança cobrável pelo responsável sem duplicar clientes e sem perder o controle local.

**Independent Test**: Com uma mensalidade pendente de aluno com responsável financeiro completo, enviar ao Asaas, conferir cobrança criada com link de fatura e status "Enviada ao Asaas"; reenviar e conferir que nada é duplicado; enviar uma mensalidade de aluno sem responsável financeiro e conferir a falha orientando vincular o responsável.

**Acceptance Scenarios**:

1. **Given** mensalidades pendentes selecionadas com responsáveis financeiros válidos, **When** a secretaria confirma "Enviar ao Asaas", **Then** o sistema informa quantas foram enviadas, quantas ignoradas e quantas falharam, com motivo por item.
2. **Given** um responsável financeiro com dois alunos ou vários planos, **When** cobranças de ambos são enviadas, **Then** o mesmo cliente do provedor é reutilizado e não há cliente duplicado.
3. **Given** uma mensalidade já enviada, **When** o envio é repetido, **Then** ela é reportada como ignorada/já enviada e nenhuma nova cobrança é criada.
4. **Given** um aluno sem responsável financeiro, **When** o envio é solicitado, **Then** a mensalidade falha com orientação "Vincular responsável financeiro" e não é criada cobrança.
5. **Given** um responsável financeiro sem os dados obrigatórios para cadastro de cliente (ex.: documento), **When** o envio é solicitado, **Then** a mensalidade falha com motivo claro e orientação para completar o cadastro, sem impedir as demais.
6. **Given** a cobrança criada, **When** a mensalidade é exibida em Cobranças e no plano da matrícula, **Then** mostra rótulo "Enviada ao Asaas" e permite abrir/copiar o link da fatura; a situação local permanece Pendente (ou Vencida, se aplicável) até a confirmação de pagamento.
7. **Given** envio em lote com algumas falhas de comunicação do provedor, **When** o lote termina, **Then** as bem-sucedidas permanecem enviadas, as falhas ficam marcadas com erro de sincronização e passível de reprocessamento, e a seleção não é perdida.
8. **Given** duplo clique ou envio concorrente da mesma mensalidade, **When** as requisições chegam juntas, **Then** apenas uma cobrança é criada no provedor.

---

### User Story 4 - Atualizar pagamentos automaticamente pelo retorno do Asaas (Priority: P2)

Quando o responsável paga a fatura (Pix, boleto ou cartão à vista), o Asaas envia a notificação do evento ao sistema. O sistema valida a origem, registra o evento de forma idempotente, responde rapidamente e processa a atualização: a mensalidade passa a **Pago** com a data de pagamento, status externo e data de sincronização, refletindo em Visão Geral, Cobranças, matrícula e Dashboard. Eventos repetidos ou fora de ordem não duplicam nem regridem o estado. Estornos e chargebacks ficam visíveis como estado de sincronização e geram pendência para tratamento, sem apagar o registro de pagamento local.

**Why this priority**: Sem retorno automático o Faturamento continuaria dependendo de baixa manual, tornando a integração apenas de saída e propensa a divergência.

**Independent Test**: Simular o pagamento de uma cobrança no Sandbox, receber o webhook no sistema e conferir a mensalidade como Paga com data correta; reenviar o mesmo evento e conferir que nada muda; enviar um evento anterior (pendente) após o pago e conferir que o registro não regride.

**Acceptance Scenarios**:

1. **Given** uma mensalidade enviada e ainda pendente, **When** chega a notificação de pagamento recebido/confirmado, **Then** a mensalidade passa a Pago com data de pagamento, status externo e sincronizado, e os indicadores refletem o recebimento.
2. **Given** o mesmo evento entregue mais de uma vez, **When** é processado novamente, **Then** o resultado é o mesmo e não há duplicidade de registros ou efeitos colaterais.
3. **Given** uma mensalidade já paga, **When** chega um evento atrasado de cobrança pendente ou vencida, **Then** o estado local não regride para pendente.
4. **Given** uma mensalidade paga localmente por baixa manual, **When** chega evento de pagamento do provedor para a mesma cobrança, **Then** o registro é reconhecido como já pago e não há duplicação.
5. **Given** uma notificação de estorno ou chargeback, **When** processada, **Then** a mensalidade exibe o estado externo correspondente e gera pendência de tratamento, preservando o histórico sem exclusão silenciosa.
6. **Given** uma notificação de cobrança vencida, **When** processada, **Then** o sistema não cria situação armazenada "Vencida" — mantém Pendente com vencimento passado e a exibição continua derivando "Vencida".
7. **Given** uma notificação com token inválido, **When** recebida, **Then** é rejeitada e não altera dados.
8. **Given** uma notificação cujo identificador de cobrança não corresponde a nenhuma mensalidade conhecida, **When** recebida, **Then** é registrada para auditoria/diagnóstico e não causa erro permanente nem bloqueia eventos seguintes.
9. **Given** falha no processamento após o recebimento, **When** o sistema é reprocessado, **Then** o evento persistido permite nova tentativa sem perda.

---

### User Story 5 - Manter o Asaas coerente com as alterações locais (Priority: P3)

Quando uma mensalidade já enviada ao Asaas é afetada por uma ação local — baixa manual, cancelamento em massa, isenção, alteração de valor/vencimento no plano, remoção de competência, exclusão do plano, saída do aluno ou troca do responsável financeiro do aluno — a operação local é concluída e a cobrança externa pendente correspondente é atualizada ou cancelada no Asaas. Se a comunicação falhar, o item fica sinalizado com erro de sincronização e pode ser reprocessado. Mensalidades já pagas localmente não são alteradas externamente.

**Why this priority**: Sem isso, o responsável poderia continuar recebendo cobranças canceladas ou com valor divergente, comprometendo a confiabilidade do módulo.

**Independent Test**: Enviar uma mensalidade ao Asaas, cancelá-la localmente e conferir a cobrança cancelada no provedor; simular falha do provedor, conferir o item marcado com erro e reprocessar com sucesso; alterar o valor de um plano sincronizado e conferir a atualização da cobrança pendente.

**Acceptance Scenarios**:

1. **Given** uma mensalidade pendente já enviada, **When** a secretaria registra baixa manual/cancela/isentá-la, **Then** a operação local é concluída e a cobrança externa pendente é cancelada; o item mostra o estado sincronizado.
2. **Given** alteração de valor ou vencimento de plano que atinge mensalidades pendentes já enviadas, **When** o plano é salvo, **Then** as cobranças externas pendentes correspondentes são atualizadas; mensalidades pagas locais permanecem imutáveis.
3. **Given** um plano atualizado que remove competências (canceladas) ou cria novas competências, **When** sincronizado, **Then** as cobranças externas das competências removidas são canceladas e as novas competências ficam "Não enviadas" aguardando envio explícito.
4. **Given** saída do aluno com cancelamento de mensalidades futuras, **When** confirmada, **Then** as futuras pendentes enviadas têm a cobrança cancelada e as pagas permanecem intactas.
5. **Given** falha de comunicação ao cancelar/atualizar no provedor, **When** a operação local termina, **Then** o item fica marcado com "Erro de sincronização" e ação "Reprocessar sincronização", sem desfazer a operação local.
6. **Given** a troca do responsável financeiro de um aluno com mensalidades pendentes já enviadas, **When** confirmada, **Then** os planos ativos do aluno passam ao novo responsável e as cobranças pendentes enviadas são canceladas para serem reenviadas ao novo responsável; pagas mantêm histórico.
7. **Given** uma mensalidade com erro de sincronização, **When** o responsável é corrigido no cadastro e o usuário aciona reprocessar, **Then** a sincronização é reexecutada com resultado informado por item.

---

## Edge Cases

- Aluno com vários responsáveis vinculados, nenhum marcado como financeiro: aparece na lista de pendências; nenhuma cobrança é enviada.
- Aluno cujo responsável financeiro foi inativado/excluído ou perdeu vínculo: volta a ser pendência e novos envios são bloqueados até correção.
- Responsável com filhos em escolas diferentes (contexto multi-escola): o cliente é reaproveitado por pessoa/escola; a configuração de provedor é resolvida por escola para suportar o futuro modelo de subcontas.
- Responsável financeiro com diferentes grafias/documentos incompletos: falha orientada no envio; não cria cliente incompleto.
- Mensalidade cancelada/isentada/paga antes do envio: não pode ser enviada; é reportada como ignorada.
- Mensalidade enviada e depois paga no provedor: webhook marca Paga; a baixa manual posterior é ignorada como já paga.
- Pagamento por Pix/boleto/cartão à vista: todos convergem para Paga na confirmação; cartão recusado no Sandbox não cria cobrança líquida e é reportado.
- Parcelamento, descontos, juros e multa: fora do escopo; no Sandbox descontos/juros/multa em boleto/Pix não são testáveis.
- Webhook duplicado, fora de ordem ou após exclusão local do plano: eventos são persistidos/idempotentes; cobrança desconhecida é registrada sem erro permanente.
- Evento de estorno/chargeback: não reverte silenciosamente o histórico; exibe estado e pendência.
- Timeout/indisponibilidade do provedor: operação local preservada; item com erro de sincronização; reprocessamento sem duplicar cobranças.
- Superadmin trocando de escola: contexto de escola sempre explícito em listas, envios e links.
- Aba Financeiro do Dashboard sem permissão: pendência não aparece para quem não pode visualizar Faturamento.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: O sistema DEVE permitir adicionar, editar parentesco (Mãe, Pai, Responsável Legal) e remover vínculos entre aluno e responsável existente na seção **Responsáveis** do cadastro do aluno, reutilizando os relacionamentos de pessoas existentes.
- **FR-002**: O vínculo aluno↔responsável DEVE ter uma marcação **Responsável financeiro** exclusiva por aluno: no máximo um vínculo por aluno pode ser marcado; ao marcar um novo, o anterior é desmarcado de forma atômica e auditada.
- **FR-003**: A exclusividade de responsável financeiro por aluno DEVE ser garantida no servidor e na persistência, impedindo dois vínculos financeiros para o mesmo aluno mesmo em requisições concorrentes.
- **FR-004**: A seção "Vínculo com Alunos" do cadastro do responsável DEVE refletir e permitir editar a mesma marcação de responsável financeiro por aluno, exibindo o estado atual e aplicando a mesma exclusividade.
- **FR-005**: Vínculos existentes marcados como principal DEVEM ser migrados para responsável financeiro; vínculos sem marcação permanecem sem responsável financeiro.
- **FR-006**: O cadastro do aluno DEVE exibir, para usuários com permissão, o estado dos responsáveis vinculados e permitir buscar e adicionar responsáveis já cadastrados da escola; usuários sem permissão de edição de usuários visualizam em modo somente leitura com orientação.
- **FR-007**: Toda alteração de vínculo ou de responsável financeiro DEVE gerar auditoria com usuário, escola, data/hora, operação e registros afetados, incluindo o responsável anterior e o novo.
- **FR-008**: O responsável financeiro do aluno DEVE ser a única fonte de responsável para o plano de cobrança: a geração em massa e o plano individual usam esse vínculo; o plano exibe o responsável financeiro e não permite escolher outro responsável manualmente.
- **FR-009**: Planos ativos existentes de um aluno sem responsável financeiro DEVEM receber automaticamente o responsável quando a marcação for definida; ao trocar o responsável financeiro, os planos ativos do aluno são atualizados, com confirmação explícita quando houver mensalidades pendentes já enviadas ao provedor (que são canceladas para reenvio ao novo responsável), preservando pagas.
- **FR-010**: A Visão Geral do Faturamento DEVE exibir a pendência **"Alunos sem responsável financeiro"** com a contagem de alunos distintos com matrícula ativa no ano letivo selecionado (com ou sem plano) e ação que abre a lista dedicada; a pendência antiga de "planos sem responsável" é substituída por essa.
- **FR-011**: A lista dedicada de alunos sem responsável financeiro DEVE exibir aluno, turma e, quando houver plano ativo, plano/valor; permitir busca e filtro por turma; ter estado vazio próprio e estado distinto para filtro sem resultado; e ação **"Vincular responsável"** por aluno.
- **FR-012**: A ação "Vincular responsável" DEVE abrir o cadastro do aluno na tela de Usuários já na seção/aba **Responsáveis** (deep link), preservando o caminho de retorno à lista; ao retornar, a lista e a pendência refletem a alteração.
- **FR-013**: A aba **Financeiro do Dashboard** DEVE exibir a pendência de alunos sem responsável financeiro com o mesmo link da lista, respeitando a visibilidade da aba e as permissões de Faturamento já existentes; a Visão Geral do Dashboard (não financeira) não é alterada.
- **FR-014**: O sistema DEVE permitir **envio explícito** de mensalidades pendentes ao Asaas, em lote (seleção em Cobranças) e individual (no plano da matrícula); a geração em massa de planos NUNCA cria cobranças externas automaticamente.
- **FR-015**: O envio DEVE exigir que o aluno tenha responsável financeiro ativo e com os dados obrigatórios de cliente (documento e contato); caso contrário, o item falha com motivo e orientação de correção, sem bloquear os demais itens do lote.
- **FR-016**: O sistema DEVE manter **um cliente no provedor por responsável financeiro** (reaproveitado entre alunos e planos do mesmo responsável na mesma escola/ambiente), persistindo o vínculo local e reutilizando-o em novos envios e retentativas sem duplicar clientes.
- **FR-017**: Cada mensalidade enviada DEVE gerar **uma cobrança externa** com valor, vencimento, descrição identificando escola/aluno/competência e referência externa rastreável; o envio duplicado/concorrente da mesma mensalidade DEVE gerar apenas uma cobrança.
- **FR-018**: A cobrança DEVE disponibilizar fatura hospedada no provedor para pagamento por **Pix, boleto e cartão à vista** (forma escolhida pelo pagador entre as habilitadas); nenhum dado de cartão é coletado, transmitido ou armazenado pelo sistema e o parcelamento não é oferecido.
- **FR-019**: O sistema DEVE persistir, por mensalidade enviada, o identificador externo da cobrança, o link da fatura, o status externo e a data de sincronização; a situação local permanece Pendente (ou Vencida derivada) até a confirmação de pagamento.
- **FR-020**: O resultado do envio (lote e individual) DEVE informar quantidades enviadas, ignoradas (já enviadas ou não elegíveis) e falhas, com motivo e próximo passo por item; falhas não desfazem os itens bem-sucedidos.
- **FR-021**: Cobranças e plano da matrícula DEVEM exibir o estado de sincronização com o provedor de forma textual ("Não enviada", "Enviada ao Asaas", "Paga", "Estornada/Chargeback", "Erro de sincronização") e permitir abrir/copiar o link da fatura e acionar **"Reprocessar sincronização"** quando houver erro.
- **FR-022**: O sistema DEVE receber eventos do provedor por endpoint público dedicado, validando o token de autenticação configurado no provedor, persistindo o evento antes de responder com sucesso, respondendo rapidamente e processando de forma **idempotente** e tolerante a reentrega/eventos fora de ordem.
- **FR-023**: A notificação de pagamento recebido/confirmado DEVE atualizar a mensalidade para **Pago** com a data de pagamento, status externo e sincronizado, refletindo nos indicadores; eventos de cobrança pendente/vencida não regridem uma mensalidade já paga; evento de cobrança vencida não cria situação armazenada "Vencida".
- **FR-024**: Notificações de estorno/chargeback DEVEM exibir o estado externo correspondente na mensalidade e gerar pendência de tratamento, sem apagar o registro de pagamento nem alterar silenciosamente o histórico.
- **FR-025**: Notificações de cobranças desconhecidas ou eventos não aplicáveis DEVEM ser registrados para diagnóstico/auditoria sem causar erro permanente que impeça o processamento dos demais.
- **FR-026**: Ações locais que afetam mensalidades já enviadas — baixa manual, cancelamento, isenção, atualização de valor/vencimento no plano, remoção de competência, exclusão de plano, saída do aluno e troca de responsável financeiro — DEVEM sincronizar a cobrança externa pendente correspondente (cancelar ou atualizar) mantendo o resultado local; falha externa não desfaz o resultado local e marca o item com erro de sincronização para reprocessamento.
- **FR-027**: Mensalidades pagas (localmente ou pelo provedor) NÃO são alteradas externamente; competências novas criadas por atualização de plano ficam como "Não enviadas" até envio explícito.
- **FR-028**: A lista de Cobranças e a pendência de responsável DEVEM validar permissões e escopo de escola no servidor; envio, cancelamento e reprocessamento exigem permissão de edição/criação de Cobranças; vínculo exige permissão de edição de Usuários; a lista pode ser visualizada por quem visualiza Faturamento.
- **FR-029**: Todas as operações críticas da integração (criação/reuso de cliente, criação de cobrança, envio em lote, atualização/cancelamento externo, recebimento/processamento de webhook, reprocessamento) DEVEM ser auditadas com escola, usuário (ou sistema, no webhook), data/hora, operação e registros afetados; lotes registram resumo agregado e falhas.
- **FR-030**: A configuração do provedor (endereço do ambiente, credenciais, token do webhook, ambiente Sandbox/Produção) DEVE residir somente no servidor, nunca ser exposta ao cliente ou registrada em logs, e ser resolvida por escola, permitindo no futuro credenciais/subcontas distintas por escola sem alterar o domínio de planos, mensalidades e clientes.
- **FR-031**: O ambiente desta entrega é o **Asaas Sandbox** com conta única da Bravery; a conta de produção, subcontas/BaaS, split, notificações automáticas ao responsável e conciliação bancária ficam fora do escopo.
- **FR-032**: O sistema DEVE evitar exposição de dados sensíveis: sem CPF completo em listas públicas/de dashboard, sem dados de cartão, e sem segredos em mensagens de erro.

### Key Entities

- **Vínculo aluno↔responsável**: relacionamento existente entre uma pessoa responsável e um aluno, com parentesco (Mãe/Pai/Responsável Legal e legados) e a marcação exclusiva **responsável financeiro** (no máximo um por aluno). Editável tanto pelo aluno quanto pelo responsável; auditado.
- **Responsável financeiro**: pessoa já cadastrada e vinculada ao aluno, marcada como financeira; fonte única do responsável dos planos de cobrança e do cliente no provedor. Pessoa com múltiplos alunos/planos compartilha o mesmo cliente externo.
- **Plano de cobrança (existente)**: continua vinculado à matrícula e deixa de ser a origem da escolha do responsável; o responsável do plano acompanha o responsável financeiro do aluno.
- **Cliente externo (Asaas)**: cadastro do responsável financeiro no provedor, com identificador externo persistido localmente, reutilizado em todos os envios daquele responsável; um por responsável (por escola/ambiente).
- **Cobrança externa da mensalidade**: cobrança no provedor vinculada a uma mensalidade, com valor, vencimento, referência externa rastreável, link da fatura, situação externa, data de sincronização e estado de erro quando houver; 1:1 com a mensalidade enquanto existir no provedor.
- **Evento de webhook**: notificação recebida do provedor, identificada unicamente para idempotência, persistida antes do processamento, com resultado/erro de processamento registrado.
- **Configuração do provedor**: ambiente (Sandbox/Produção), endereço, credencial e token de webhook, somente no servidor, resolvida por escola (global nesta entrega; apta a credenciais/subcontas por escola no futuro).
- **Pendência de responsável financeiro**: aluno com matrícula ativa no ano letivo sem responsável financeiro marcado, com dados de turma e plano/valor quando houver.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% dos alunos com responsável financeiro definido possuem exatamente um vínculo marcado; nenhum aluno possui mais de um responsável financeiro após qualquer operação (inclusive concorrente).
- **SC-002**: A secretaria resolve a pendência de um aluno em no máximo 3 interações a partir da Visão Geral do Faturamento (pendência → lista → cadastro do aluno) e o aluno deixa de aparecer na lista imediatamente ao retornar.
- **SC-003**: 100% dos alunos com matrícula ativa e sem responsável financeiro aparecem na lista dedicada e são contabilizados na pendência (com ou sem plano), sem depender de abrir cada matrícula.
- **SC-004**: Um lote de 300 ou mais mensalidades pendentes pode ser enviado com resumo de enviadas/ignoradas/falhas, sem duplicar cobranças em retentativas ou envios concorrentes.
- **SC-005**: 100% das mensalidades enviadas exibem link de fatura funcional e estado de sincronização textual; pagamento no Sandbox reflete como Pago com data correta após o processamento do evento, sem intervenção manual.
- **SC-006**: Eventos de webhook duplicados, fora de ordem ou desconhecidos não geram registros duplicados, não regridem mensalidades pagas e não bloqueiam o processamento dos eventos seguintes.
- **SC-007**: 100% das operações críticas de vínculo, envio, sincronização e webhook geram registro de auditoria com usuário (ou sistema), escola, data/hora, operação e registros afetados.
- **SC-008**: Nenhuma credencial do provedor, dado de cartão ou documento sensível é exposto no cliente, em logs ou em mensagens de erro; a troca para credenciais por escola no futuro não exige alterar planos, mensalidades ou vínculos de cliente.

## Assumptions

- A conta Asaas Sandbox da Bravery já existe e as credenciais são fornecidas apenas no servidor via configuração de ambiente local; o token de webhook será definido quando o endpoint existir.
- Nesta entrega a conta Asaas é única (Modelo A — Bravery); o modelo de subcontas por escola (Modelo B) será especificado futuramente, mas a resolução de configuração por escola e o vínculo aluno→responsável financeiro único já preparam o terreno.
- O cliente no provedor é por responsável financeiro (pessoa), não por aluno nem por plano; irmãos e planos diferentes do mesmo responsável compartilham o cliente.
- O envio ao provedor é sempre explícito (lote ou individual); a geração de planos/mensalidades permanece local.
- O pagamento acontece em página hospedada do Asaas (fatura) com Pix, boleto ou cartão à vista; o sistema não coleta dados de cartão e não oferece parcelamento.
- Eventos de pagamento do provedor chegam ao sistema por endpoint público acessível (deploy de preview ou túnel no ambiente Sandbox) e são a fonte autoritativa de pagamento para cobranças enviadas; a baixa manual continua disponível para os demais casos.
- Notificações automáticas por e-mail/SMS/WhatsApp do Asaas ao responsável não fazem parte desta entrega; o sistema disponibiliza o link da fatura.
- Descontos, juros e multa não fazem parte do escopo e não são testáveis no Sandbox para boleto/Pix.
- O requisito de integridade do vínculo financeiro será efetivado por migration manual no SQL Editor, como as demais mudanças estruturais do projeto; o `principal` legado é migrado para responsável financeiro.
- O contexto multi-escola é preservado em todas as operações (escola ativa, superadmin com seleção de unidade) e a lista/pendência respeitam permissões existentes de Faturamento e Usuários.
- A integração usa a infraestrutura de Server Actions e banco existente, sem introduzir novos padrões arquiteturais; o endpoint público de webhook é a exceção necessária ao modelo de Server Actions por ser chamado por terceiros.
