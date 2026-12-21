# Feature Specification: Faturamento Automático e Financeiro no Portal do Responsável

**Feature Branch**: `056-faturamento-automatico-portal`

**Created**: 2026-12-20

**Status**: Draft

**Input**: User description: "Automatizar o faturamento escolar para que a secretaria configure o padrão e o sistema gere automaticamente planos, mensalidades e cobranças externas para as matrículas existentes e para as novas matrículas que entrarem no meio do ano letivo, sem envio manual aluno por aluno; disponibilizar no Portal do Responsável um módulo Financeiro para que qualquer responsável vinculado ao aluno — sendo responsável financeiro ou não — visualize as mensalidades dos seus alunos e obtenha os links de fatura/Pix/boleto/cartão para pagar sem intervenção da secretaria, mantendo a baixa manual de pagamentos em dinheiro pela opção 'Registrar pagamento'."

## Contexto

O módulo de Faturamento (spec 043) já permite configurar valores por etapa, gerar planos e mensalidades em massa e individualmente, acompanhar previsto/recebido/em aberto/vencido e registrar baixas manuais. A integração com o Asaas (spec 055) já cria/reaproveita o cliente do responsável financeiro, emite a fatura hospedada com Pix, boleto e cartão à vista, recebe notificações de pagamento de forma idempotente e sincroniza cancelamentos e atualizações.

Hoje, porém, o envio das cobranças ao provedor ainda depende de a secretaria selecionar mensalidades e acionar "Enviar ao Asaas" aluno por aluno ou em lotes manuais, e o responsável não consegue consultar mensalidades nem obter os links de pagamento pelo Portal do Responsável. Esta entrega fecha esse ciclo: a secretaria apenas configura o faturamento e o sistema cuida da geração e da emissão automática das cobranças; o responsável consulta e paga pelo portal; a secretaria só intervém em exceções e em pagamentos recebidos em dinheiro.

Esta spec define **comportamento observável, regras de negócio e resultados esperados**. Não define implementação.

## Clarifications

### Session 2026-12-20

- Q: Quem dispara a geração dos planos e mensalidades? → A: O sistema, automaticamente, ao salvar/ativar a configuração de faturamento (matrículas ativas elegíveis existentes) e ao criar uma matrícula nova elegível no meio do ano letivo; a secretaria não seleciona aluno por aluno.
- Q: O envio ao provedor continua manual? → A: Não. O fluxo padrão cria as cobranças externas automaticamente, em segundo plano, sem clique em "Enviar ao Asaas". Ações manuais de reprocessamento permanecem apenas como exceção.
- Q: Quais vínculos dão acesso ao Financeiro no portal? → A: Qualquer responsável vinculado ao aluno (financeiro ou não), desde que o acesso ao portal esteja habilitado, o aluno tenha matrícula ativa na escola do portal e o módulo Financeiro esteja visível para a escola.
- Q: Como fica o pagamento em dinheiro? → A: A secretaria continua usando "Registrar pagamento" (baixa manual), que marca a mensalidade como Paga e cancela automaticamente a cobrança externa pendente; o portal apenas reflete o novo estado.
- Q: Card/histórico de movimentos entra nesta entrega? → A: Não; histórico por cobrança e card de histórico recente ficam para uma entrega futura.

## Product Experience Principles Applied *(mandatory)*

### Applied Principles

- **PE-101** — Cada tela tem um objetivo principal: Configuração de Faturamento define o padrão; Portal → Financeiro permite ao responsável consultar e pagar as mensalidades do aluno visualizado.
- **PE-102** — O propósito fica evidente de imediato: no portal, título/descrição identificam o aluno, o plano e o que pode ser pago; na configuração, fica claro que salvar a configuração gera automaticamente os planos das matrículas elegíveis.
- **PE-103** — A ação principal é única e destacada: "Salvar configuração" na configuração; "Abrir fatura" na mensalidade pendente/vencida no portal.
- **PE-201** — No portal, aluno e mensalidades em aberto/vencidas têm prioridade visual; mensalidades pagas ficam acessíveis sem competir com o que exige ação.
- **PE-202** — Contexto (escola, aluno visualizado, ano letivo) aparece antes das mensalidades e ações.
- **PE-203** — Situações são sempre textuais ("Pendente", "Vencida", "Paga", "Isenta", "Cancelada") e o estado de disponibilidade da fatura ("Disponível", "Preparando fatura", "Indisponível") tem rótulo próprio.
- **PE-204** — Mensalidades são agrupadas por aluno e por plano/ano letivo; quando o aluno possui mais de um plano (curricular e AEE/complementar), todos aparecem em blocos identificados.
- **PE-205** — Resultados e pendências da automação são resumidos para a secretaria (quantos planos/cobranças gerados, falhas e motivos), com detalhes sob demanda.
- **PE-301** — A Visão Geral do Faturamento permanece em layout de monitoramento; o Portal → Financeiro usa layout de listagem/consulta por aluno.
- **PE-302** — A lista de mensalidades no portal e a lista de pendências da automação na gestão usam layout de listagem.
- **PE-401** — Desativar o módulo Financeiro, substituir planos ou alterar dados com cobranças pendentes exige confirmação explícita quando houver impacto.
- **PE-402** — Erros orientam a correção: responsável financeiro ausente/inválido, configuração ausente/ambígua e falha do provedor informam motivo e próximo passo; no portal, indisponibilidade de fatura orienta procurar a secretaria sem expor detalhes técnicos.
- **PE-403** — Geração e sincronização comunicam quantidades e resultado; pagamento confirmado reflete imediatamente no portal ao atualizar a consulta.
- **PE-404** — Operações automáticas em andamento são comunicadas como "Preparando fatura" / "Sincronizando" sem prender o usuário em telas de espera.
- **PE-405** — Falha do provedor não perde planos, mensalidades nem seleções: o item permanece pendente com nova tentativa automática e reprocessamento disponível.
- **PE-501** — Estados vazios orientam o próximo passo: nenhuma mensalidade no portal ("a escola ainda não gerou cobranças para este aluno"), nenhuma pendência de automação, nenhuma matrícula elegível sem plano.
- **PE-502** — "Nenhuma mensalidade cadastrada" é distinto de "filtro sem resultado".
- **PE-601** — Configuração, pendências e Portal → Financeiro são utilizáveis em celular.
- **PE-602** — Listas viram cartões em telas pequenas; o portal não exige rolagem horizontal da página.
- **PE-603** — Botões "Abrir fatura", "Copiar link", menus e ações de linha mantêm área de toque adequada.
- **PE-604** — Em telas pequenas, aluno, competência, valor, vencimento, situação e ação de pagar permanecem prioritários.
- **PE-701** — O fluxo do responsável tem começo e fim claros: entrar no portal → selecionar aluno (se houver mais de um) → abrir Financeiro → abrir/copiar fatura e pagar.
- **PE-703** — O responsável sempre sabe qual aluno está visualizando ao consultar mensalidades e faturas.
- **PE-704** — Padrões inteligentes: ano letivo ativo é o contexto inicial; o aluno principal é o primeiro selecionado; o módulo Financeiro aparece no Início quando visível.
- **PE-802** — O estado de cada mensalidade (situação local e disponibilidade da fatura) é destacado na linha/cartão.
- **PE-901** — Situações e estados de disponibilidade não dependem exclusivamente de cor; usam rótulo e/ou ícone.
- **PE-902** — Links, botões de copiar e ações de linha são operáveis por teclado, com foco visível.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Configuração gera planos e mensalidades automaticamente para matrículas existentes (Priority: P1)

A secretaria cadastra ou ativa a configuração de faturamento de um ano letivo/unidade (valor, dia de vencimento, meses, etapas abrangidas). Ao salvar, o sistema gera automaticamente os planos e mensalidades de todas as matrículas ativas elegíveis que ainda não possuem plano, sem que ela precise selecionar turmas, etapas ou alunos. Planos já existentes são preservados e eventuais pendências (configuração ausente/ambígua, sem responsável financeiro) ficam visíveis para tratamento.

**Why priority**: É o ponto de partida para eliminar o trabalho aluno por aluno; sem isso a secretaria volta a gerar planos manualmente.

**Independent Test**: Pode ser testado criando uma configuração válida em um ano com várias matrículas ativas sem plano, salvando e verificando que todas as matrículas elegíveis passam a ter plano e mensalidades corretas sem nenhuma seleção individual.

**Acceptance Scenarios**:

1. **Given** uma unidade com 300 matrículas ativas elegíveis sem plano e uma configuração válida para o ano letivo, **When** a secretaria salva a configuração, **Then** todas as 300 matrículas elegíveis passam a ter plano e mensalidades conforme valor, dia de vencimento e período da configuração, sem ação por aluno.
2. **Given** 20 matrículas que já possuem plano (inclusive com mensalidades pagas), **When** a configuração é salva novamente ou outra matrícula nova é adicionada, **Then** os 20 planos existentes permanecem intactos e nenhum plano/mensalidade duplicado é criado.
3. **Given** matrículas ativas de etapas cobertas por configurações específicas e por uma configuração geral, **When** os planos são gerados, **Then** prevalece a configuração mais específica da etapa; configurações ambíguas não geram plano e aparecem como pendência com orientação.
4. **Given** uma matrícula ativa sem responsável financeiro válido, **When** os planos são gerados, **Then** o plano e as mensalidades são criados, a pendência "sem responsável financeiro" fica visível e nenhuma cobrança externa é emitida até a regularização.
5. **Given** uma configuração já existente alterada para novo valor, **When** a secretaria a salva, **Then** os planos já existentes não são recalculados; apenas matrículas elegíveis ainda sem plano usam o novo padrão.

---

### User Story 2 - Matrícula nova entrando no meio do ano recebe plano e cobrança automaticamente (Priority: P1)

A secretaria matricula um aluno que ingressa no meio do ano letivo (por exemplo, em agosto). Sem precisar abrir o card de plano de cobrança nem enviar nada ao provedor, o sistema cria automaticamente o plano e as mensalidades a partir do mês de entrada do aluno até o mês final configurado, e disponibiliza as cobranças externas conforme as regras de emissão automática.

**Why priority**: É o caso recorrente de transferências e novas matrículas; precisa funcionar sem trabalho manual da secretaria e sem janelas passadas indevidas.

**Independent Test**: Pode ser testado criando uma matrícula ativa em agosto em uma unidade com configuração de janeiro a dezembro e verificando que são criadas apenas as mensalidades de agosto a dezembro, com plano vinculado ao responsável financeiro quando existir.

**Acceptance Scenarios**:

1. **Given** configuração de janeiro a dezembro vigente e uma matrícula nova ativa com data de matrícula em agosto, **When** a matrícula é salva, **Then** o plano é criado automaticamente com mensalidades de agosto a dezembro, sem mensalidades de janeiro a julho.
2. **Given** matrícula nova criada em mês posterior ao mês final da configuração, **When** a matrícula é salva, **Then** nenhum plano é gerado e a matrícula aparece como não afetada, sem bloquear o cadastro.
3. **Given** uma matrícula nova que já possui plano individual configurado no próprio cadastro, **When** ela é salva, **Then** o plano informado é preservado e não há duplicação.
4. **Given** matrícula nova de aluno em turma de AEE ou Atividade Complementar, **When** a matrícula é salva sem plano individual, **Then** a regra de plano individual dessas modalidades continua valendo e não é criado plano geral automático indevido.
5. **Given** uma matrícula nova elegível sem responsável financeiro definido, **When** ela é salva, **Then** o plano/mensalidades são criados, a pendência de responsável fica registrada e a emissão externa aguarda a definição do responsável.

---

### User Story 3 - Cobranças externas são emitidas automaticamente, sem envio manual (Priority: P1)

Depois que os planos e mensalidades existem, a secretaria não precisa marcar mensalidades nem clicar em "Enviar ao Asaas". O sistema prepara automaticamente as cobranças externas das mensalidades pendentes elegíveis em segundo plano, com novas tentativas em caso de falha ou indisponibilidade do provedor, sem duplicar cobranças e sem travar a configuração, a matrícula ou o portal.

**Why priority**: É o que elimina o trabalho operacional diário de envio aluno por aluno e aluno/mês; sem isso o restante do fluxo continua dependendo da secretaria.

**Independent Test**: Pode ser testado gerando planos para várias matrículas com responsáveis válidos e verificando, sem nenhum clique de envio, que as cobranças externas são criadas automaticamente, que nenhuma é duplicada se a geração for repetida e que falhas do provedor são reprocessadas automaticamente e ficam visíveis.

**Acceptance Scenarios**:

1. **Given** planos recém-gerados para matrículas com responsável financeiro válido, **When** a geração termina, **Then** o sistema cria automaticamente as cobranças externas das mensalidades pendentes elegíveis, sem que a secretaria acione "Enviar ao Asaas".
2. **Given** uma mensalidade pendente em aberto (vencida ou do mês corrente) que ainda não tenha cobrança externa, **When** o sistema processa a fila automática ou o responsável consulta a mensalidade no portal, **Then** a cobrança externa é criada automaticamente e o link da fatura fica disponível sem intervenção da secretaria.
3. **Given** o provedor indisponível, lento ou recusando temporariamente uma emissão, **When** a emissão automática falha, **Then** o plano e a mensalidade locais permanecem íntegros, o item fica sinalizado como pendente/erro com motivo, o sistema tenta novamente automaticamente e não cria cobrança duplicada quando o provedor voltar.
4. **Given** uma mensalidade paga manualmente, isenta ou cancelada antes da emissão externa, **When** o processamento automático avalia o item, **Then** nenhuma cobrança externa é criada para ele.
5. **Given** um lote grande de mensalidades pendentes (por exemplo, 1.000 itens), **When** a automação processa a fila, **Then** o processamento ocorre em segundo plano, não bloqueia a interface nem o portal e conclui sem perda de itens; itens com falha permanecem rastreáveis para nova tentativa/reprocessamento.
6. **Given** uma matrícula com troca de responsável financeiro ou plano com nova competência/valor, **When** a alteração local gera mensalidades pendentes que precisam de nova cobrança externa, **Then** essas cobranças são emitidas automaticamente, sem novo envio manual.
7. **Given** uma mensalidade já enviada e ainda pendente cujo plano foi alterado, **When** a alteração é salva, **Then** a cobrança externa correspondente é atualizada automaticamente (valor/vencimento) e não é criada uma segunda cobrança.

---

### User Story 4 - Responsável consulta mensalidades e paga pelo Portal (Priority: P1)

Um responsável habilitado no portal entra com seu login, seleciona um dos alunos aos quais está vinculado (sendo responsável financeiro ou não) e abre o módulo **Financeiro**. Ele vê todas as mensalidades do aluno naquela escola — inclusive de planos distintos, como curricular e AEE/complementar — com competência, vencimento, valor e situação; para mensalidades pendentes/vencidas com fatura disponível, abre a página de pagamento do provedor (Pix, boleto ou cartão à vista) ou copia o link, sem precisar pedir nada à secretaria.

**Why priority**: É o benefício final para as famílias e o que elimina o envio manual de faturas pela secretaria.

**Independent Test**: Pode ser testado entrando no portal com um responsável vinculado a um aluno com mensalidades pendentes e pagas, verificando que ele vê apenas os alunos vinculados, visualiza todas as mensalidades do aluno e consegue abrir/copiar a fatura de uma pendente.

**Acceptance Scenarios**:

1. **Given** um responsável vinculado ao aluno A (financeiro ou não) e sem vínculo com o aluno B, **When** ele abre o Financeiro no portal, **Then** vê apenas as mensalidades do aluno A e não consegue acessar dados do aluno B nem de outra escola por nenhuma via.
2. **Given** um aluno com plano curricular e plano de AEE/complementar na mesma escola/ano, **When** o responsável abre o Financeiro, **Then** todas as mensalidades dos dois planos são exibidas em blocos identificados, sem ocultar o plano secundário.
3. **Given** uma mensalidade pendente/vencida com fatura externa disponível, **When** o responsável aciona "Abrir fatura", **Then** é levado à página hospedada do provedor com as formas de pagamento habilitadas (Pix, boleto e cartão à vista), podendo pagar sem passar pela secretaria; "Copiar link" copia o endereço da fatura.
4. **Given** uma mensalidade pendente elegível cuja fatura ainda está sendo preparada, **When** o responsável abre o Financeiro, **Then** vê o estado "Preparando fatura" e o sistema conclui a emissão automaticamente, atualizando a tela para permitir o pagamento assim que disponível.
5. **Given** uma mensalidade paga por Pix, boleto ou cartão na página do provedor, **When** o provedor confirma o pagamento, **Then** a mensalidade passa a "Paga" com data e forma Asaas no portal e na gestão, sem ação da secretaria, e confirmações duplicadas não geram duplicidade nem regressão.
6. **Given** uma mensalidade paga manualmente em dinheiro pela secretaria, **When** o responsável atualiza o Financeiro, **Then** ela aparece como "Paga" com data e forma informadas na baixa manual, sem link de pagamento pendente.
7. **Given** uma mensalidade sem responsável financeiro válido cadastrado na escola, **When** o responsável vinculado consulta o Financeiro, **Then** vê a mensalidade e a orientação de que a fatura não está disponível e que deve procurar a secretaria, sem detalhes técnicos do erro.
8. **Given** um responsável vinculado a dois alunos ativos na mesma escola, **When** alterna o aluno visualizado, **Then** as mensalidades exibidas correspondem ao aluno selecionado.

---

### User Story 5 - Escola controla a visibilidade do Financeiro no portal (Priority: P2)

A pessoa gestora da escola acessa o cadastro da Unidade Escolar (aba Identificação, card "Portal do Responsável") e ativa ou desativa o módulo **Financeiro** do portal. Ao desativar, o item some do menu e dos acessos rápidos do portal e o acesso direto à tela é negado com orientação; ao ativar, todos os responsáveis habilitados da escola passam a ver o módulo.

**Why priority**: Dá à escola controle sobre o que disponibilizar no portal, seguindo o mesmo padrão dos demais módulos, sem bloquear o fluxo principal.

**Independent Test**: Pode ser testado alterando o módulo Financeiro no cadastro da unidade, salvando e verificando no portal do responsável o desaparecimento/aparecimento do item e o bloqueio do acesso direto quando desativado.

**Acceptance Scenarios**:

1. **Given** uma escola com portal habilitado e o módulo Financeiro ativo, **When** o responsável entra no portal, **Then** vê "Financeiro" no menu lateral e no acesso rápido do Início.
2. **Given** uma escola em que o módulo Financeiro foi desativado, **When** o responsável tenta abrir o Financeiro pelo menu ou por endereço direto, **Then** o módulo não aparece e o acesso é bloqueado com orientação para procurar a secretaria.
3. **Given** um usuário sem permissão de edição de Unidades Escolares, **When** abre o cadastro da unidade, **Then** o controle do módulo Financeiro aparece somente leitura e não pode ser alterado.

---

### User Story 6 - Pagamento em dinheiro é registrado manualmente e reflete no portal (Priority: P2)

Um responsável paga uma ou mais mensalidades em dinheiro vivo na secretaria. A secretaria localiza as mensalidades em Cobranças, seleciona-as e aciona "Registrar pagamento" informando data, forma "Dinheiro" e observação. As mensalidades ficam Pagas imediatamente; se já existia cobrança externa pendente, ela é cancelada automaticamente; o responsável vê o novo estado no portal.

**Why priority**: Garante que o pagamento presencial continue funcionando com o fluxo automático e sem deixar cobrança externa pendente que permita pagamento duplicado.

**Independent Test**: Pode ser testado com uma mensalidade pendente já com fatura externa emitida, registrando baixa manual em dinheiro e verificando que ela vira Paga no SGA e no portal e que a cobrança externa pendente é cancelada.

**Acceptance Scenarios**:

1. **Given** mensalidades pendentes com fatura externa emitida, **When** a secretaria registra pagamento manual em dinheiro, **Then** elas passam a "Paga" com data e forma informadas, sem nova emissão automática, e a cobrança externa pendente é cancelada.
2. **Given** falha temporária ao cancelar a cobrança externa após a baixa manual, **When** a baixa é concluída, **Then** o pagamento local permanece registrado, a pendência de sincronização fica visível, o sistema tenta novamente automaticamente e o portal já exibe "Paga".
3. **Given** uma mensalidade paga manualmente, **When** o responsável consulta o portal, **Then** não há botão de pagar/fatura pendente para ela e o histórico mostra a baixa manual.
4. **Given** usuário sem permissão de edição de Cobranças, **When** tenta registrar pagamento, **Then** a ação é negada pelo sistema conforme o padrão de permissões.

---

### Edge Cases

- O que acontece se a configuração for salva várias vezes ou o salvamento for reenviado? A geração automática é idempotente: matrículas já com plano são preservadas e não há planos nem mensalidades duplicados.
- O que acontece se uma configuração cobrir a mesma etapa de formas diferentes (duas configurações específicas ou específica + geral)? Configurações específicas prevalecem sobre a geral; empate ambíguo não gera plano e vira pendência com orientação de ajuste.
- E se a matrícula for criada antes de existir configuração para a etapa/ano? Ela fica sem plano e aparece na pendência; quando a configuração aplicável for salva/ativada, o plano é gerado automaticamente para ela.
- E se o aluno entrar depois do mês final da configuração? Nenhum plano é gerado e a matrícula é reportada como não afetada, sem bloquear o cadastro.
- E se o aluno tiver múltiplas matrículas/planos na mesma escola (curricular + AEE/complementar)? O portal exibe todos os planos/mensalidades do aluno; a referência de matrícula não pode esconder planos secundários.
- E se o responsável financeiro for alterado ou removido após existirem cobranças pendentes? As cobranças antigas pendentes são canceladas e as novas pendências são emitidas automaticamente para o responsável atualizado, sem novo envio manual; mensalidades pagas são preservadas.
- E se o aluno sair da escola com cobranças automáticas em preparação? Mensalidades futuras canceladas na saída não geram cobrança externa; se já emitidas, são canceladas; o processamento automático nunca cria cobrança para mensalidade cancelada.
- E se o provedor estiver lento/indisponível durante a geração de 300 planos? A geração local dos planos/mensalidades conclui normalmente; a emissão externa fica pendente e é retomada automaticamente, sem perda e sem travar a matrícula/interface.
- Como evitar duplicidade se o mesmo processamento automático rodar concorrente ou for repetido? Cada mensalidade tem no máximo uma cobrança externa ativa por ambiente; reprocessamentos reconciliam antes de criar e operações repetidas são idempotentes.
- E se o responsável abrir a fatura de uma mensalidade futura ainda sem cobrança externa? O sistema prepara a cobrança automaticamente e disponibiliza o link quando pronta, sem ação da secretaria; a consulta repetida reutiliza a mesma cobrança.
- E se o responsável de outra escola ou sem vínculo com o aluno tentar acessar dados financeiros? O acesso é negado pelo sistema em todas as consultas; o portal só lista alunos com vínculo ativo na escola do endereço.
- E se o módulo Financeiro estiver desativado na escola e alguém acessar o endereço direto? A tela exibe orientação e não retorna dados financeiros.
- E se uma notificação de pagamento do provedor chegar duplicada ou fora de ordem (ex.: evento antigo de "pendente" após "pago")? A mensalidade não regride; duplicidades são ignoradas de forma idempotente.
- E se o responsável pagar após o vencimento local (mensalidade vencida)? Ele continua conseguindo abrir a fatura e pagar; a confirmação marca a mensalidade como Paga com a data real do pagamento, mantendo o histórico.
- E se a escola ainda não gerou nenhuma cobrança para o aluno? O portal exibe estado vazio orientando que ainda não há mensalidades cadastradas para aquele aluno/escola, sem erro.

## Requirements *(mandatory)*

### Functional Requirements

#### Geração automática de planos e mensalidades

- **FR-001**: Ao salvar ou ativar uma configuração de faturamento de um ano letivo/unidade, o sistema DEVE gerar automaticamente planos e mensalidades para todas as matrículas ativas elegíveis daquele ano/unidade que ainda não possuam plano, sem exigir seleção individual de turma, etapa ou aluno.
- **FR-002**: A geração automática DEVE aplicar as regras vigentes de configuração: configuração específica da etapa prevalece sobre a geral; ausência de configuração aplicável ou sobreposição ambígua não gera plano e registra pendência com motivo e próximo passo.
- **FR-003**: Para matrícula nova elegível criada em ano letivo/unidade com configuração aplicável, o sistema DEVE gerar automaticamente o plano e as mensalidades no momento do salvamento da matrícula, com mês inicial igual ao maior entre o mês inicial da configuração e o mês de entrada do aluno, até o mês final configurado.
- **FR-004**: A geração automática DEVE ser idempotente: salvamentos repetidos, cliques repetidos, concorrência ou reenvio não podem criar planos ou mensalidades duplicados; matrículas que já possuem plano são preservadas.
- **FR-005**: Planos existentes nunca são substituídos, recalculados ou apagados pela geração automática, inclusive quando a configuração for alterada; mensalidades pagas são imutáveis.
- **FR-006**: Matrículas de turmas de AEE e Atividades Complementares continuam fora da geração geral automática e seguem a regra de plano individual na matrícula, sem gerar plano geral indevido.
- **FR-007**: Matrículas novas que já informem plano individual no próprio cadastro DEVEM preservar o plano informado e não receber plano automático duplicado.
- **FR-008**: Matrícula ativa elegível sem responsável financeiro válido DEVE gerar o plano e as mensalidades locais, permanecer listada na pendência de responsável financeiro e ter a emissão externa bloqueada até que um responsável financeiro válido seja definido.
- **FR-009**: Matrícula cujo mês de entrada seja posterior ao mês final da configuração não gera plano, é reportada como não afetada e não bloqueia o salvamento da matrícula.
- **FR-010**: A secretaria DEVE visualizar o resultado e as pendências da geração automática (matrículas sem plano, configuração ausente/ambígua, sem responsável, não afetadas) com ação direta para correção, sem precisar localizar aluno por aluno.

#### Emissão automática de cobranças externas

- **FR-011**: O sistema DEVE criar automaticamente a cobrança externa (fatura) de cada mensalidade pendente elegível — plano ativo, aluno/situação regular, responsável financeiro válido — sem exigir que a secretaria clique em "Enviar ao Asaas" ou selecione mensalidades.
- **FR-012**: No fluxo padrão, a secretaria NÃO deve precisar executar nenhum envio manual de cobrança aluno por aluno, mensalidade por mensalidade ou responsável por responsável; ações manuais de reprocessamento permanecem apenas para exceções e itens em erro.
- **FR-013**: A emissão automática DEVE ocorrer em segundo plano, sem bloquear o salvamento da configuração, o salvamento da matrícula, a listagem de Cobranças ou o carregamento do portal.
- **FR-014**: Mensalidades pendentes em aberto (vencidas ou do mês corrente) DEVEM ter cobrança externa criada automaticamente; mensalidades futuras podem ser emitidas antecipadamente ou sob demanda, mas qualquer mensalidade pendente exibida no portal DEVE conseguir ter sua fatura preparada e disponibilizada automaticamente, sem intervenção da secretaria.
- **FR-015**: Enquanto uma cobrança externa estiver sendo preparada, a mensalidade DEVE exibir estado textual próprio ("Preparando fatura" / em sincronização) na gestão e no portal, atualizando para disponível ou erro sem exigir recarregamento manual infinito.
- **FR-016**: Falhas do provedor (indisponibilidade, lentidão, recusa temporária, limite de requisições) NÃO podem perder planos/mensalidades nem desfazer operações locais; o item DEVE ficar pendente/erro com motivo, ter novas tentativas automáticas e permitir reprocessamento sem duplicar a cobrança.
- **FR-017**: A emissão automática DEVE ser idempotente e concorrência-segura: uma mensalidade tem no máximo uma cobrança externa ativa por ambiente; reprocessamento/repetição reconcilia a existente antes de criar nova.
- **FR-018**: Mensalidades pagas localmente, isentas ou canceladas NÃO devem gerar cobrança externa; se o processamento automático encontrar o item nesses estados, deve ignorá-lo.
- **FR-019**: Alterações locais que criem novas necessidades de cobrança externa (nova competência, plano novo, troca de responsável financeiro após cancelamento das pendentes anteriores) DEVEM entrar automaticamente no fluxo de emissão, sem novo clique em "Enviar ao Asaas".
- **FR-020**: Alterações locais em mensalidades já emitidas e pendentes (valor/vencimento, cancelamento, isenção, baixa manual, saída do aluno) DEVEM continuar sincronizando a cobrança externa automaticamente e de forma idempotente; se a sincronização falhar, a operação local prevalece e a pendência fica visível/retentável.
- **FR-021**: O sistema DEVE suportar volume de centenas/milhares de mensalidades pendentes em processamento automático sem perda de itens, sem duplicidade, sem bloquear a interface e com registro de tentativas/falhas por item.
- **FR-022**: O responsável consultar o portal ou abrir uma fatura DEVE reutilizar a cobrança externa existente da mensalidade, sem criar cobranças duplicadas nem exigir uma nova chamada de criação a cada visualização.
- **FR-023**: A emissão de cobrança externa só é possível com responsável financeiro válido (conforme regras vigentes de nome, CPF e contato); ausência/invalidez deve ser reportada como pendência com orientação para regularização.

#### Portal do Responsável — módulo Financeiro

- **FR-024**: O Portal do Responsável DEVE oferecer um módulo **Financeiro** acessível pelo menu lateral e pelo acesso rápido do Início, exibido apenas quando o módulo estiver visível para a escola do portal e o responsável estiver habilitado com vínculo a aluno ativo naquela escola.
- **FR-025**: A visibilidade do módulo Financeiro DEVE ser configurável por escola no cadastro da Unidade Escolar (card "Portal do Responsável"), seguindo o padrão dos demais módulos: editável apenas por quem tem permissão de edição de escolas, somente leitura para os demais, e, quando desativado, oculto no menu/Início e bloqueado também no acesso direto com orientação.
- **FR-026**: O acesso do responsável ao Financeiro DEVE ser autorizado pelo sistema em toda consulta/ação com base em: acesso ao portal habilitado, vínculo responsável-aluno na escola, matrícula ativa do aluno e visibilidade do módulo; tentativas de acessar aluno de outra escola, aluno sem vínculo ou módulo desativado devem ser negadas sem retornar dados financeiros.
- **FR-027**: O módulo Financeiro DEVE ser acessível a qualquer responsável vinculado ao aluno, sendo ele o responsável financeiro ou não; a consulta não pode depender da flag de responsável financeiro para permitir visualização.
- **FR-028**: O Financeiro DEVE exibir todas as mensalidades dos planos do aluno naquela escola (incluindo planos de matrículas distintas, como curricular e AEE/complementar), agrupadas por aluno e por plano/ano letivo, com o ano letivo ativo em destaque e o histórico de pagamentos preservado.
- **FR-029**: Para cada mensalidade, o portal DEVE exibir competência, vencimento, valor e situação textual ("Pendente", "Vencida", "Paga", "Isenta", "Cancelada"); para pagas, exibir data e forma de pagamento/baixa.
- **FR-030**: Para cada mensalidade pendente ou vencida cuja fatura externa esteja disponível, o portal DEVE oferecer ação **"Abrir fatura"** (abrindo a página hospedada do provedor com Pix, boleto e cartão à vista habilitados) e ação **"Copiar link"** (copiando o endereço da fatura), sem intervenção da secretaria.
- **FR-031**: Quando a mensalidade estiver pendente mas a fatura ainda estiver sendo preparada, o portal DEVE exibir estado "Preparando fatura" e atualizar a disponibilidade automaticamente; quando não for possível emitir por pendência cadastral do responsável financeiro, o portal DEVE explicar de forma simples que a fatura está indisponível e orientar procurar a secretaria, sem expor erros técnicos ou dados de outra pessoa.
- **FR-032**: O pagamento DEVE ocorrer na página hospedada do provedor (Pix, boleto ou cartão à vista); o sistema NÃO pode coletar, processar ou armazenar dados de cartão.
- **FR-033**: A confirmação de pagamento enviada pelo provedor DEVE atualizar automaticamente a mensalidade para "Paga", com data de pagamento e forma de baixa Asaas, refletindo no portal e na gestão sem ação da secretaria; mensalidade paga nunca regride e confirmações duplicadas/fora de ordem não geram duplicidade.
- **FR-034**: O módulo Financeiro do portal DEVE ser somente leitura: o responsável pode consultar e obter o link de pagamento, mas não pode alterar valores/vencimentos, isentar, cancelar, marcar como paga manualmente nem excluir planos/mensalidades.
- **FR-035**: O portal DEVE exibir estados vazios e de erro orientadores: aluno sem mensalidades cadastradas, nenhuma fatura disponível no momento, falha temporária ao consultar, com ação de tentar novamente ou orientação para a secretaria.

#### Baixa manual e administração

- **FR-036**: A opção **"Registrar pagamento"** em Cobranças DEVE permanecer disponível para pagamentos presenciais (ex.: dinheiro), registrando data, forma e observação, marcando as mensalidades pendentes selecionadas como Pagas e preservando o padrão atual de ignorar itens que já não estão pendentes com orientação.
- **FR-037**: Ao registrar baixa manual de mensalidade que possua cobrança externa pendente, o sistema DEVE cancelar automaticamente essa cobrança externa (sem criar nova emissão automática para a mensalidade paga); se o cancelamento externo falhar, a baixa local permanece, a pendência de sincronização fica visível e é retomada automaticamente/reprocessável.
- **FR-038**: Mensalidades pagas manualmente devem refletir no portal como "Paga" com a data e forma informadas na baixa manual, sem botão de pagamento/fatura pendente.
- **FR-039**: Geração automática, emissão/cancelamento/atualização externa, confirmações de pagamento e baixas manuais DEVEM gerar rastreabilidade/auditoria com escola, entidade, data/hora, origem (sistema/automática ou usuário) e resultado; operações automáticas usam origem sistema.
- **FR-040**: As permissões internas existentes de Faturamento (configuração, geração, cobranças, baixa/reprocessamento) e de Unidades Escolares (configuração do módulo no portal) continuam sendo a autoridade para autorizar as operações; nenhuma permissão informada pelo usuário no navegador pode ser confiada.

### Key Entities *(include if feature involves data)*

- **Configuração de Faturamento**: regra padrão de um ano letivo/unidade por etapa (valor, dia de vencimento, período de meses, ativação) usada pela geração automática.
- **Matrícula**: vínculo do aluno a turma/ano letivo; define elegibilidade, mês de entrada e exceções (AEE/complementar).
- **Plano de Cobrança**: plano por matrícula (valor, meses, dia, responsável financeiro, situação, origem padrão/individual) que agrupa as mensalidades.
- **Mensalidade**: parcela do plano (competência, vencimento, valor, situação local Pendente/Paga/Cancelada/Isenta, data/forma de pagamento) e sua relação com a cobrança externa/fatura.
- **Cobrança Externa / Fatura**: cobrança emitida no provedor vinculada a uma mensalidade (referência rastreável, valor, vencimento, situação externa, link da fatura, sincronização, erro quando houver).
- **Responsável do Aluno / Vínculo**: relação pessoa-aluno que concede acesso ao portal e, quando marcada como financeira, define o pagador/cliente no provedor.
- **Portal do Responsável / Configuração do Módulo**: preferência por escola que define se o módulo Financeiro aparece no portal, além dos dados de acesso e vínculo do responsável.
- **Processamento de Sincronização**: trabalho automático pendente/concluído/erro relacionado à emissão/atualização/cancelamento de cobrança ou processamento de notificação, com tentativas e motivo de falha.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Ao salvar uma configuração para uma unidade com 300 matrículas ativas elegíveis sem plano, 100% delas recebem plano e mensalidades corretos em até 5 minutos, sem nenhuma ação individual por aluno.
- **SC-002**: 100% das matrículas novas elegíveis criadas no meio do ano recebem plano e mensalidades automáticos em até 1 minuto do salvamento, com o mês inicial igual ao mês de entrada, sem ação manual.
- **SC-003**: No fluxo padrão, a secretaria executa zero cliques de envio manual ("Enviar ao Asaas") e, em até 24 horas da elegibilidade, pelo menos 99% das mensalidades pendentes elegíveis têm cobrança externa criada automaticamente, com zero cobranças duplicadas por mensalidade/aluno em cenários de repetição/concorrência.
- **SC-004**: Um responsável vinculado a um aluno consegue, a partir do login no portal, localizar as mensalidades do aluno e abrir ou copiar o link da fatura em no máximo 3 interações, sem contatar a secretaria; 100% dos responsáveis vinculados (financeiros ou não) visualizam apenas seus próprios alunos nos testes de acesso.
- **SC-005**: O Financeiro do portal exibe as mensalidades de um aluno com até 24 parcelas em até 2 segundos em conexão padrão; atualizações/visualizações do portal não geram novas cobranças externas nem duplicam faturas.
- **SC-006**: O processamento automático suporta um lote de 1.000 mensalidades pendentes sem perda de itens, sem duplicidade, sem bloquear a geração de planos/matrículas ou o portal, atingindo pelo menos 99% de sucesso após retentativas e mantendo os itens restantes visíveis para reprocessamento.
- **SC-007**: Pagamento confirmado pelo provedor (Pix, boleto ou cartão à vista) aparece como "Paga" no portal e na gestão sem ação da secretaria em 100% dos eventos processados; eventos duplicados/antigos não alteram o estado pago e não criam registros duplicados.
- **SC-008**: 100% das baixas manuais de pagamento em dinheiro refletem "Paga" no portal e cancelam (ou sinalizam pendência de cancelamento da) cobrança externa pendente correspondente, sem permitir cobrança duplicada.
- **SC-009**: Em testes de acesso cruzado, 100% das tentativas de responsável acessar aluno sem vínculo, aluno de outra escola ou módulo Financeiro desativado são negadas pelo sistema sem retorno de dados financeiros.
- **SC-010**: 100% das configurações salvas repetidamente, matrículas salvas em duplicidade e processamentos repetidos resultam em no máximo um plano por matrícula e uma cobrança externa ativa por mensalidade/ambiente.

## Assumptions

- O provedor de pagamentos continua sendo o Asaas, com página hospedada de fatura que oferece Pix, boleto e cartão à vista (fatura criada com forma "a definir" e escolhida pelo pagador); geração direta de QR Pix/boleto separado e parcelamento de cartão ficam fora do escopo.
- Permanece o modelo atual de configuração do provedor por ambiente implantado (conta Asaas configurada para o ambiente); credenciais/subcontas por escola (Modelo B) ficam para entrega futura e não alteram o domínio financeiro.
- Todas as regras já existentes de Faturamento e Asaas são preservadas: responsável financeiro único por aluno, plano por matrícula, configuração mais específica por etapa, mês inicial pelo ingresso, exceção individual de AEE/complementar, imutabilidade de mensalidades pagas, cancelamento de futuras na saída do aluno, vencimento vencido ajustado para a data atual na cobrança externa, atualização/cancelamento idempotentes e não regressão de pagamento.
- A emissão externa pode ser escalonada ou sob demanda (não é requisito criar todas as parcelas futuras de uma vez no mesmo instante); o resultado exigido é que mensalidades em aberto e qualquer mensalidade pendente consultada no portal tenham fatura disponível automaticamente, sem ação da secretaria.
- O sistema de implantação dispõe de processamento em segundo plano/rotina agendada para fila e retentativas; indisponibilidade temporária do provedor gera atraso, nunca perda de planos/mensalidades nem bloqueio das operações locais.
- O módulo Financeiro do portal é disponibilizado por padrão quando o portal da escola está habilitado, podendo ser desativado por escola no card "Portal do Responsável" do cadastro da Unidade Escolar.
- Notificações automáticas por e-mail, SMS ou WhatsApp ao responsável (pelo provedor ou pelo SGE) não fazem parte desta entrega; o responsável acessa o portal para consultar e pagar. A secretaria pode compartilhar o link copiado quando desejar.
- O Portal do Responsável continua sendo acessado por slug da escola, com login e vínculo já existentes; a autorização não depende de perfil interno do SGE, e sim do vínculo responsável-aluno + acesso ao portal + matrícula ativa + módulo visível.
- Card de histórico recente e histórico por cobrança (linha do tempo da mensalidade) discutidos separadamente ficam fora do escopo desta entrega.
- Os cenários manuais remanescentes do roteiro da spec 055 (Pix/boleto, estorno/chargeback, cenários de falha etc.) serão tratados separadamente, sem alterar os requisitos desta spec.
- Permissões, componentes visuais e auditoria existentes do SGE são reutilizados; nenhuma nova biblioteca ou padrão arquitetural é introduzido por esta funcionalidade.
