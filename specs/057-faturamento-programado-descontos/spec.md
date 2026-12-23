# Feature Specification: Faturamento Programado por Mês, Antecipação Manual e Descontos

**Feature Branch**: `057-faturamento-programado-descontos`

**Created**: 2026-12-23

**Status**: Draft

**Input**: User description: "Alterar o faturamento automático para enviar as faturas ao Asaas de acordo com o mês de pagamento (janela de 15 dias antes do vencimento), mantendo as faturas futuras no SGE e no Portal do Responsável com estado 'Programada'; permitir que a secretaria antecipe manualmente faturas futuras com confirmação; remover o texto '(vencimento original: ...)' da descrição das faturas; e permitir descontos manuais por mensalidade ou por bloco de meses (percentual ou valor, com motivo, auditoria e permissão própria), incluindo a opção de cobrar um bloco antecipado em uma única fatura no Asaas com o valor final."

## Contexto

A spec 056 automatizou a geração de planos/mensalidades e a emissão de cobranças no Asaas. Na prática, porém, a regra atual considera elegíveis todas as mensalidades com vencimento até o fim do mês corrente: uma matrícula de maio com plano de maio a dezembro envia de uma vez todas as parcelas já vencidas e a do mês, e as futuras entram sob demanda. Isso gera volume desnecessário no provedor, não deixa claro para a secretaria e para o responsável quais faturas são futuras e não atende à necessidade de trabalhar pagamentos antecipados com desconto.

Esta entrega ajusta o ciclo para que **cada fatura seja enviada ao provedor conforme o mês de pagamento** (com 15 dias de antecedência do vencimento), mostra as faturas futuras como **"Programada"** no SGE e no Portal do Responsável, permite **antecipação manual** pela secretaria (com confirmação) e adiciona **desconto manual** por mensalidade ou bloco de meses, com opção de cobrança antecipada consolidada em uma única fatura.

Esta spec define **comportamento observável, regras de negócio e resultados esperados**. Não define implementação.

## Clarifications

### Session 2026-12-23

- Q: Qual a antecedência para enviar automaticamente a fatura ao provedor? → A: **15 dias antes do vencimento** (ex.: vencimento 10/06 → disponível a partir de 26/05).
- Q: Como ficam as mensalidades futuras fora dessa janela? → A: São criadas normalmente no SGE, mas não são enviadas ao provedor. Aparecem como **"Programada"** na tela de Cobranças e no Portal do Responsável, com a data "Disponível a partir de dd/mm/aaaa". No portal não exibem ação de pagar/abrir fatura enquanto estiverem programadas.
- Q: O que fazer com mensalidades vencidas antigas ainda sem cobrança externa (ex.: aluno que ficou meses sem responsável financeiro)? → A: Envio **automático controlado**: a fila prioriza as mensalidades que acabaram de entrar na janela e, em seguida, as vencidas mais antigas, em lotes pequenos, sem exigir ação manual da secretaria.
- Q: O responsável pode antecipar o pagamento de uma fatura "Programada"? → A: **Apenas a secretaria** pode antecipar, por ação manual na tela de Cobranças, com **diálogo de confirmação** exibindo meses e valores. O portal não oferece antecipação.
- Q: Antecipação pode ser de uma mensalidade ou de várias? → A: Sim: uma mensalidade avulsa ou um bloco de meses, com opção de cobrar o bloco em uma única fatura no provedor.
- Q: O desconto é manual ou por regra automática? → A: **Manual, caso a caso**. Regras automáticas (ex.: irmãos, pagamento anual) ficam fora desta entrega.
- Q: Qual a forma do desconto? → A: Percentual sobre o total selecionado ou valor fixo em reais, sempre com **motivo obrigatório**. O desconto pode manter as faturas mensais (valor com desconto em cada mês) ou ser aplicado a uma **cobrança antecipada única** do bloco no valor final.
- Q: O que aparece no provedor quando há desconto? → A: O provedor recebe apenas o **valor final** (ex.: 6 mensalidades de R$ 800 com 10% → uma fatura de R$ 4.320); a descrição informa o bloco de competências e "pagamento antecipado com desconto". O campo de desconto condicionado do provedor não é usado. O SGE e o portal mantêm o histórico de valor original, desconto e valor final.
- Q: Plano inteiro com valor diferenciado continua pelo ajuste individual? → A: Sim. O botão "Ajustar plano individualmente" continua sendo a forma de alterar permanentemente o valor do plano; a ação de desconto da entrega atua em uma mensalidade ou em um bloco de meses.
- Q: Quem pode aplicar desconto e antecipar? → A: Perfis com uma nova permissão do módulo Faturamento ("Aplicar desconto e antecipar cobrança"), concedida automaticamente aos perfis que hoje já editam Cobranças e ajustável em Perfis e Permissões. Toda aplicação/remoção é auditada.
- Q: O texto "(vencimento original: ...)" permanece? → A: Não. Deve ser removido das descrições das cobranças no provedor.

## Product Experience Principles Applied *(mandatory)*

### Applied Principles

- **PE-101** — Cada tela mantém seu objetivo: Cobranças localiza e opera mensalidades; Portal → Financeiro permite ao responsável consultar e pagar; o diálogo de desconto/antecipação tem objetivo único e claro.
- **PE-102** — Fica evidente o que é uma fatura "Programada", a partir de quando ela estará disponível e o que faz uma cobrança antecipada.
- **PE-103** — Na cobrança, a ação principal continua sendo localizar/abrir a fatura; ações de antecipar e aplicar desconto ficam secundárias e condicionadas à permissão.
- **PE-201** — Cobranças disponíveis/vencidas priorizam a atenção; "Programadas" ficam visíveis sem competir com o que exige ação.
- **PE-203** — Situações são sempre textuais ("Programada", "Disponível a partir de...", "Em cobrança antecipada", "Paga", "Vencida") e nunca dependem só de cor.
- **PE-204** — Mensalidades de um mesmo bloco antecipado ficam visualmente agrupadas/identificadas como pertencentes à mesma cobrança.
- **PE-205** — Valores de desconto (original, desconto, final, motivo, responsável) ficam visíveis em resumo e com detalhes sob demanda.
- **PE-302** — Lista de Cobranças e lista de mensalidades do portal permanecem em layout de listagem; o diálogo de desconto/antecipação é um fluxo guiado.
- **PE-305** — O diálogo de desconto/antecipação usa etapas simples e dependentes (seleção → valores e motivo → formato → confirmação).
- **PE-401** — Antecipar cobrança, cancelar faturas individuais para consolidar um bloco e remover desconto exigem confirmação explícita quando houver impacto externo.
- **PE-402** — Erros orientam a correção: mensalidade não elegível, bloco com item pago, falha do provedor e permissão ausente informam motivo e próximo passo sem detalhes técnicos.
- **PE-403** — Desconto aplicado, antecipação enviada e pagamento confirmado geram feedback imediato e atualizam as telas envolvidas.
- **PE-404** — Cobranças em preparo indicam "Preparando fatura"; o envio ao provedor nunca prende a tela em espera.
- **PE-405** — Falha do provedor na cobrança antecipada não perde o desconto nem a seleção: a operação fica em erro com motivo e pode ser reprocessada sem duplicar cobrança.
- **PE-501** — Listas e seleções vazias orientam o próximo passo (ex.: nenhuma mensalidade elegível para desconto, nenhuma fatura programada).
- **PE-201/PE-602** — Em telas pequenas, as novas ações cabem em menus/cartões e o diálogo é utilizável sem rolagem horizontal da página.
- **PE-701** — O fluxo de antecipar tem começo e fim claros: escolher meses → revisar valores → confirmar → acompanhar estado.
- **PE-703** — Em todo o diálogo fica claro qual aluno, plano e competências estão sendo afetados.
- **PE-802** — "Em cobrança antecipada" e "Programada" têm destaque próprio na linha/cartão, sem parecer erro ou atraso.
- **PE-901** — Estados novos usam rótulo, ícone e/ou texto além de cor.
- **PE-902** — Diálogos, seleção de meses e confirmação são operáveis por teclado com foco visível.
- **PE-905** — Linguagem simples: "Programada", "Disponível a partir de", "Cobrança antecipada", "Desconto", "Motivo".

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Faturas enviadas ao provedor conforme o mês de pagamento (Priority: P1)

A secretaria matricula um aluno ou gera/atualiza planos. O sistema cria todas as mensalidades localmente, mas envia ao provedor apenas as que estão dentro da janela de 15 dias antes do vencimento. As demais ficam "Programadas" no SGE e no Portal do Responsável e são enviadas automaticamente quando a janela se abre, sem ação da secretaria.

**Why priority**: É a base de todo o redesenho: evita envio antecipado de todas as parcelas do ano e reduz volume/risco no provedor.

**Independent Test**: Pode ser testado matriculando um aluno em maio com plano de maio a dezembro, verificando que apenas a fatura de maio é enviada ao provedor e que junho a dezembro aparecem como "Programada" no SGE e no portal; ao aproximar o vencimento de junho (≤15 dias), a fatura de junho é preparada/enviada sozinha e o botão de pagar aparece no portal.

**Acceptance Scenarios**:

1. **Given** uma matrícula nova em 14/05/2026 com plano de maio a dezembro e responsável financeiro válido, **When** a matrícula é salva, **Then** a mensalidade de maio (janela aberta) entra na fila do provedor e as de junho a dezembro permanecem apenas no SGE com estado "Programada" e data de disponibilidade (vencimento − 15 dias).
2. **Given** uma mensalidade "Programada" com vencimento em 10/06/2026, **When** a data atual atinge 26/05/2026 e o processamento automático roda, **Then** a fatura é preparada/enviada ao provedor sem clique da secretaria, passando a "Preparando fatura" e depois "Enviada ao Asaas".
3. **Given** uma mensalidade "Programada" no Portal do Responsável, **When** o responsável visualiza a lista, **Then** vê "Programada" e "Disponível para pagamento a partir de dd/mm/aaaa", sem botão "Abrir fatura"/"Preparar fatura"; após entrar na janela e ser enviada, vê "Abrir fatura" e "Copiar link".
4. **Given** uma mensalidade já enviada ao provedor cujo vencimento era anterior à data da emissão, **When** a fatura é gerada, **Then** a descrição não contém "(vencimento original: ...)" e segue o padrão `Mensalidade MM/AAAA - Escola - Aluno`.
5. **Given** mensalidades vencidas antigas não enviadas (ex.: aluno que ficou meses sem responsável financeiro), **When** a fila automática processa, **Then** as mensalidades da janela atual são priorizadas e as vencidas antigas são enfileiradas em lotes controlados, sem exigir ação manual e sem duplicar cobranças.
6. **Given** o volume de 300 matrículas ativas, **When** a janela do mês abre, **Then** o sistema envia somente as faturas daquela janela em lotes, sem sobrecarregar o provedor nem travar as telas.
7. **Given** uma mensalidade futura que não está na janela, **When** a secretaria abre Cobranças, **Then** a coluna Asaas exibe "Programada" (com a data de disponibilidade) e não exibe "Reprocessar".

---

### User Story 2 - Secretaria antecipa manualmente faturas futuras (Priority: P1)

Quando um responsável quer pagar antecipadamente, a secretaria seleciona uma mensalidade "Programada" ou um bloco de meses futuros e aciona a antecipação, revisa os valores e confirma. O sistema envia a cobrança ao provedor imediatamente (individualmente ou consolidada) e o portal passa a exibir o link de pagamento.

**Why priority**: É a válvula de escape para pagamentos antecipados sem retirar da secretaria o controle sobre o que é enviado fora da programação.

**Independent Test**: Pode ser testado selecionando duas mensalidades "Programadas" de um aluno, acionando "Enviar agora", confirmando e verificando que as faturas passam a "Enviada ao Asaas" e aparecem com "Abrir fatura" no portal; ao cancelar o diálogo nada muda.

**Acceptance Scenarios**:

1. **Given** mensalidades "Programadas" de um aluno, **When** a secretaria escolhe uma ou um bloco e aciona antecipar, **Then** um diálogo de confirmação mostra aluno, competências selecionadas, valores e formato escolhido antes de qualquer envio.
2. **Given** o diálogo de antecipação aberto, **When** a secretaria cancela, **Then** nenhuma cobrança é enfileirada e o estado permanece "Programada".
3. **Given** a confirmação da antecipação individual, **When** o processamento conclui, **Then** as mensalidades selecionadas passam a "Enviada ao Asaas" e o portal exibe "Abrir fatura"/"Copiar link".
4. **Given** a secretaria sem a permissão de antecipação/desconto, **When** acessa Cobranças, **Then** as ações de antecipar e aplicar desconto não ficam disponíveis.
5. **Given** a antecipação de um bloco em fatura única, **When** o bloco já possuía faturas individuais pendentes no provedor, **Then** essas faturas são canceladas antes da criação da fatura consolidada, evitando cobrança em duplicidade.
6. **Given** falha do provedor ao criar a cobrança antecipada, **When** a operação falha, **Then** o vínculo do bloco e o desconto permanecem registrados, a operação fica em erro com motivo e o reprocessamento não duplica a cobrança.

---

### User Story 3 - Desconto manual em mensalidade ou bloco mantendo faturas mensais (Priority: P1)

A secretaria concede um desconto negociado (percentual ou valor em reais) em uma mensalidade ou bloco de meses, com motivo obrigatório, mantendo as faturas mensais. Cada mensalidade passa a exibir valor original, desconto e valor final; as cobranças externas refletem o valor final e o portal também.

**Why priority**: Atende o caso mais comum de negociação sem alterar o plano inteiro e sem consolidar cobranças.

**Independent Test**: Pode ser testado aplicando 10% de desconto em um bloco de 3 mensalidades de R$ 800 e conferindo que cada uma fica com R$ 720, que Visão Geral/Cobranças/Portal usam o valor final e que o motivo/quem aplicou aparece no detalhe.

**Acceptance Scenarios**:

1. **Given** três mensalidades pendentes de R$ 800, **When** a secretaria aplica desconto de 10% com motivo, **Then** cada mensalidade passa a ter valor original R$ 800, desconto R$ 80 e valor final R$ 720, com motivo e autoria registrados.
2. **Given** uma mensalidade com desconto aplicado e ainda "Programada", **When** ela entra na janela de envio, **Then** a cobrança externa é criada pelo valor final (R$ 720) e a descrição mantém o padrão de competência.
3. **Given** uma mensalidade já enviada ao provedor e ainda pendente, **When** o desconto é aplicado, **Then** a cobrança externa é atualizada para o valor final sem criar segunda cobrança.
4. **Given** uma mensalidade paga, isenta ou cancelada, **When** a secretaria tenta incluir no desconto, **Then** ela não é selecionável e a ação informa o motivo.
5. **Given** um desconto aplicado em mensalidade ainda não paga, **When** a secretaria remove o desconto informando motivo, **Then** os valores voltam ao original, a cobrança externa pendente é atualizada e a remoção fica auditada.
6. **Given** desconto em valor fixo maior que o total selecionado, **When** a secretaria tenta confirmar, **Then** o sistema impede o valor final negativo e informa o limite.
7. **Given** o plano de um aluno com desconto ou cobrança antecipada, **When** a data de matrícula é corrigida e o recálculo automático do plano padrão é avaliado, **Then** o recálculo não sobrescreve o desconto nem a cobrança antecipada.

---

### User Story 4 - Cobrança antecipada consolidada de um bloco com desconto (Priority: P1)

Para o caso de um responsável que quer pagar vários meses adiantado, a secretaria seleciona o bloco, informa o desconto e escolhe cobrar tudo em uma única fatura no provedor pelo valor final. O sistema cria a cobrança consolidada, agrupa os meses cobertos e, quando o pagamento é confirmado, marca todos como pagos automaticamente.

**Why priority**: É o cenário motivador do desconto (ex.: 6 meses antecipados com 10%) e precisa funcionar ponta a ponta, incluindo pagamento e reflexo no portal.

**Independent Test**: Pode ser testado selecionando 6 mensalidades de R$ 800, aplicando 10% (total final R$ 4.320) e escolhendo fatura única; conferir a fatura de R$ 4.320 no provedor com descrição do bloco, os meses como "Em cobrança antecipada" e, após pagamento no ambiente de testes, todos os 6 meses como "Paga" no SGE e no portal.

**Acceptance Scenarios**:

1. **Given** 6 mensalidades de R$ 800 (total R$ 4.800), **When** a secretaria aplica 10% e escolhe fatura única, **Then** a pré-visualização mostra original R$ 4.800, desconto R$ 480 e total R$ 4.320 e exige confirmação com o vencimento sugerido (editável, nunca no passado).
2. **Given** a confirmação, **When** o provedor cria a cobrança, **Then** existe uma única fatura de R$ 4.320 com descrição informando as competências do bloco e "pagamento antecipado com desconto", referenciando o aluno e a escola.
3. **Given** a fatura consolidada pendente, **When** a secretaria ou o responsável consulta, **Then** os meses do bloco aparecem como "Em cobrança antecipada" (não como vencidos individualmente) e há um cartão/linha da cobrança com "Abrir fatura"/"Copiar link".
4. **Given** o pagamento confirmado pelo provedor, **When** o sistema processa a notificação, **Then** todas as mensalidades do bloco passam a "Paga" com a mesma data/forma de pagamento e o portal reflete o estado.
5. **Given** a cobrança consolidada cancelada ou removida no provedor, **When** o sistema processa o evento, **Then** os meses do bloco retornam à programação/estado normal de pendentes, com os valores finais preservados.
6. **Given** o bloco com meses já pagos ou com cobrança individual paga, **When** a secretaria seleciona o bloco, **Then** somente meses pendentes elegíveis são incluídos e o diálogo informa o que foi excluído.
7. **Given** o bloco incluindo meses com faturas individuais pendentes no provedor, **When** a cobrança consolidada é confirmada, **Then** as individuais são canceladas automaticamente antes da criação da consolidada.

---

### User Story 5 - Portal do Responsável reflete programação, desconto e cobrança antecipada (Priority: P2)

O responsável vê no portal apenas o que pode pagar: faturas "Programada" com data de disponibilidade (sem ação), faturas com desconto exibindo valor final e detalhe do desconto, e a cobrança antecipada dos meses cobertos com link de pagamento.

**Why priority**: Garante consistência da experiência do responsável com a nova regra e evita cobranças antecipadas duplicadas ou confusão sobre valores.

**Independent Test**: Pode ser testado acessando o portal de um aluno com meses programados, um bloco com desconto e uma cobrança antecipada, verificando rótulos, valores e ausência/presença de ações de pagamento.

**Acceptance Scenarios**:

1. **Given** mensalidades futuras fora da janela, **When** o responsável abre Financeiro, **Then** vê "Programada" e "Disponível para pagamento a partir de dd/mm/aaaa", sem "Abrir fatura"/"Copiar link" e sem "Preparar fatura".
2. **Given** mensalidades com desconto, **When** o responsável visualiza, **Then** vê o valor final e a indicação de desconto aplicado (com detalhe do valor original e desconto quando expandir).
3. **Given** uma cobrança antecipada de bloco pendente, **When** o responsável abre Financeiro, **Then** vê o cartão da cobrança com valor final, competências cobertas e "Abrir fatura"/"Copiar link"; os meses cobertos indicam "Em cobrança antecipada".
4. **Given** a cobrança antecipada paga, **When** o responsável atualiza o portal, **Then** o cartão e os meses aparecem como pagos.

---

### User Story 6 - Permissão e auditoria de desconto/antecipação (Priority: P2)

Administradores controlam quem pode aplicar desconto ou antecipar cobranças por meio de um recurso específico em Perfis e Permissões, e todas as operações financeiras relevantes ficam registradas na Auditoria com motivo e valores.

**Why priority**: Desconto é uma decisão financeira sensível; precisa de controle de acesso e rastreabilidade sem depender de confiança no frontend.

**Independent Test**: Pode ser testado com dois perfis (um com a permissão e outro sem), verificando que o segundo não vê/executa as ações, e consultando a Auditoria após aplicar e remover um desconto e após antecipar uma cobrança.

**Acceptance Scenarios**:

1. **Given** um perfil sem o recurso de desconto/antecipação, **When** acessa Cobranças ou tenta executar a ação, **Then** a ação é negada no servidor e não aparece na interface.
2. **Given** um perfil com o recurso, **When** aplica desconto, remove desconto, antecipa mensalidade ou antecipa bloco, **Then** a Auditoria registra usuário, escola, data/hora, operação, aluno/plano, competências, valor original, desconto, valor final e motivo.
3. **Given** os perfis que já podiam editar Cobranças antes da entrega, **When** a nova permissão é disponibilizada, **Then** esses perfis já recebem a permissão e o administrador pode ajustá-la por perfil.

---

### Edge Cases

- Matrícula em dezembro cuja primeira parcela vence em janeiro (regra de carência de 5 dias da spec 056): a janela de envio considera o vencimento real (janeiro), de modo que a fatura não é enviada meses antes.
- Mensalidade "Programada" cujo vencimento se aproxima e o responsável financeiro está ausente/inválido: permanece "Programada"/pendente de responsável; nada é enviado ao provedor até regularizar.
- Mensalidade vencida há meses e ainda não enviada: entra automaticamente em lote controlado (não bloqueia a janela atual e não gera enxurrada de uma vez).
- Data atual exatamente igual a `vencimento − 15 dias`: considera-se dentro da janela.
- Antecipação de mensalidade isolada que já tem cobrança externa pendente: não duplica; reaproveita a existente.
- Cobrança consolidada com vencimento sugerido no passado: o sistema ajusta para a data atual (o provedor não aceita vencimento retroativo).
- Pagamento manual (dinheiro) de um mês incluído em cobrança consolidada pendente: a cobrança externa é cancelada e o bloco é desagrupado, preservando os demais meses; o mês pago sai da cobrança consolidada.
- Remoção de desconto em mês já pago: bloqueada (não altera histórico de pagamento).
- Desconto percentual com centavos: arredondamento por mensalidade com ajuste de diferença na última mensalidade do bloco para o total fechar exatamente.
- Bloco com 1 única mensalidade e opção "fatura única": equivale a antecipar/envio individual, sem criar agrupamento desnecessário.
- Duas secretárias antecipando/descontando o mesmo bloco simultaneamente: operação bloqueada/atualizada com aviso, sem cobranças duplicadas.
- Exclusão/troca de responsável financeiro com cobrança consolidada pendente: segue o fluxo já existente de cancelamento via fila e o bloco é desagrupado.
- Migração de dados existentes: mensalidades já enviadas/pagas permanecem como estão; mensalidades futuras ainda não enviadas passam a ser exibidas como "Programada" sem nenhuma ação manual.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: O sistema MUST considerar elegível para envio automático ao provedor a mensalidade pendente cujo vencimento esteja a até **15 dias** da data atual (inclusive), priorizando as da janela corrente sobre vencidas antigas.
- **FR-002**: O sistema MUST continuar criando localmente todas as mensalidades do plano, independentemente da janela de envio; a janela afeta apenas o envio ao provedor.
- **FR-003**: Mensalidades pendentes fora da janela de envio MUST ser exibidas com o estado **"Programada"** e a data "Disponível a partir de dd/mm/aaaa" (vencimento − 15 dias) na tela de Cobranças e no Portal do Responsável.
- **FR-004**: Mensalidades "Programada" MUST NOT exibir "Reprocessar" nem ação de pagar/abrir/preparar fatura; ao entrarem na janela e serem processadas, MUST exibir "Preparando fatura" e depois "Enviada ao Asaas" com "Abrir fatura"/"Copiar link".
- **FR-005**: O sistema MUST remover o complemento "(vencimento original: dd/mm/aaaa)" das descrições de cobranças no provedor, mantendo o padrão de descrição por competência/escola/aluno.
- **FR-006**: Mensalidades vencidas antigas ainda sem cobrança externa MUST entrar automaticamente na fila em lotes controlados, priorizando as mais antigas depois da janela atual, com limites por processamento, sem duplicar cobranças.
- **FR-007**: O processamento automático (agendado e ao abrir/reativar telas de Faturamento) MUST conseguir escoar a fila mensal de centenas de matrículas em lotes, sem travar a interface e sem exigir ação manual.
- **FR-008**: A secretaria com a permissão específica MUST poder antecipar manualmente uma mensalidade ou um bloco de mensalidades "Programada"/pendentes, mediante diálogo de confirmação com aluno, competências, valores e formato.
- **FR-009**: A antecipação manual MUST permitir dois formatos: cobranças individuais enviadas imediatamente ou uma **cobrança única consolidada** do bloco no provedor.
- **FR-010**: Ao consolidar um bloco, o sistema MUST cancelar no provedor cobranças individuais pendentes dos meses incluídos antes de criar a cobrança consolidada, evitando duplicidade.
- **FR-011**: A cobrança consolidada MUST ser criada no provedor com o valor final do bloco (após desconto, se houver) e descrição contendo as competências do bloco, escola e aluno, indicando pagamento antecipado com desconto quando aplicável.
- **FR-012**: O vencimento da cobrança consolidada MUST ser sugerido como a maior data entre o primeiro vencimento do bloco e a data atual, editável pela secretaria antes da confirmação, nunca anterior à data atual.
- **FR-013**: Mensalidades cobertas por cobrança consolidada pendente MUST ser exibidas como **"Em cobrança antecipada"** (não como vencidas individualmente), agrupadas a uma cobrança com "Abrir fatura"/"Copiar link" em Cobranças e no Portal.
- **FR-014**: Ao confirmar o pagamento da cobrança consolidada, o sistema MUST marcar todas as mensalidades vinculadas como **Paga** com a mesma data/forma de pagamento, de forma idempotente.
- **FR-015**: Ao cancelar/remover a cobrança consolidada, o sistema MUST desagrupar os meses, mantendo-os pendentes com seus valores finais e retornando à programação normal.
- **FR-016**: A secretaria com a permissão específica MUST poder aplicar desconto manual, em percentual ou valor fixo, a uma mensalidade ou a um bloco de mensalidades pendentes, exigindo motivo obrigatório.
- **FR-017**: O sistema MUST impedir desconto em mensalidades pagas, isentas, canceladas ou com cobrança externa já paga, e MUST impedir valor final negativo ou zero quando não permitido pela regra de valores existente.
- **FR-018**: Cada mensalidade com desconto MUST exibir e armazenar valor original, valor do desconto, valor final, motivo, quem aplicou e quando; o cálculo percentual MUST fechar o total do bloco com ajuste de arredondamento na última mensalidade.
- **FR-019**: A aplicação de desconto MUST atualizar automaticamente cobranças externas pendentes individuais já existentes para o valor final, sem criar nova cobrança; mensalidades ainda programadas MUST ser enviadas já com o valor final quando entrarem na janela.
- **FR-020**: O sistema MUST permitir remover desconto de mensalidade ainda não paga (com motivo), revertendo valores e atualizando cobranças externas pendentes, mantendo histórico auditado.
- **FR-021**: Visão Geral, Cobranças, Dashboard Financeiro, relatórios e Portal MUST calcular valores usando o valor final das mensalidades (com desconto), sem alterar o conceito de previsto/em aberto/vencido.
- **FR-022**: O Portal do Responsável MUST exibir valores finais, indicação/detalhe do desconto e a cobrança antecipada com os meses cobertos, refletindo pagamento/cancelamento.
- **FR-023**: O sistema MUST oferecer um recurso de permissão específico do módulo Faturamento para "Aplicar desconto e antecipar cobrança", validado no servidor, concedido automaticamente aos perfis que já editam Cobranças e ajustável em Perfis e Permissões.
- **FR-024**: Toda aplicação/remoção de desconto, antecipação individual, criação/cancelamento de cobrança consolidada MUST gerar registro de auditoria com usuário, escola, data/hora, operação, aluno/plano, competências, valores e motivo.
- **FR-025**: O recálculo automático do plano padrão (spec 056) MUST NOT sobrescrever mensalidades com desconto ou vínculo de cobrança antecipada.
- **FR-026**: As telas de Cobranças, card do plano na matrícula e Portal MUST indicar claramente os estados novos ("Programada", "Em cobrança antecipada") com texto/ícone além de cor, mantendo acessibilidade e uso em celular.
- **FR-027**: A entrega MUST preservar o comportamento existente da primeira parcela (carência de 5 dias, ajuste para dia útil), da configuração de etapas sem sobreposição, da baixa manual, do webhook idempotente e do envio automático sem clique em "Enviar ao Asaas".
- **FR-028**: Mensalidades e cobranças já existentes MUST permanecer válidas: pagas/enviadas continuam como estão; pendentes futuras ainda não enviadas passam a aparecer como "Programada" sem migração manual de dados pela secretaria.

### Key Entities *(include if feature involves data)*

- **Mensalidade**: competência, vencimento, situação local (pendente/pago/cancelado/isento), valor final, valor original, desconto aplicado (valor e percentual), motivo do desconto, autoria/data do desconto, estado de disponibilidade no provedor ("Programada", "Preparando fatura", "Enviada", "Em cobrança antecipada", etc.) e vínculo opcional à cobrança antecipada.
- **Cobrança antecipada consolidada**: agrupamento de uma ou mais mensalidades de um plano, com escola, aluno, responsável financeiro, competências cobertas, valor original, desconto, valor final, vencimento, motivo, situação (pendente/preparando/enviada/paga/cancelada/erro), pendência no provedor e link da fatura.
- **Janela de envio**: regra derivada (vencimento − 15 dias) que define quando uma mensalidade futura deixa de ser "Programada" e se torna elegível ao envio automático.
- **Permissão de desconto/antecipação**: recurso do módulo Faturamento atribuído a perfis, validado no servidor.
- **Registro de auditoria**: trilha das operações de desconto e antecipação com valores, motivo e responsável.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Em uma matrícula nova com plano de 8 meses, apenas as mensalidades dentro da janela de 15 dias são enviadas ao provedor; os demais meses aparecem como "Programada" no SGE e no Portal — 100% dos casos.
- **SC-002**: 100% das mensalidades futuras elegíveis passam de "Programada" para "Enviada ao Asaas" automaticamente até a data `vencimento − 15 dias`, sem ação da secretaria.
- **SC-003**: Um lote de 300 matrículas com faturas na janela é processado em lotes sem travar telas de Configuração/Cobranças/Visão Geral (tempo de carregamento permanece abaixo de 3 segundos) e sem cobranças duplicadas.
- **SC-004**: Antecipar uma mensalidade ou bloco pela secretaria leva menos de 1 minuto entre abrir a ação, revisar e confirmar; 100% das antecipações exigem confirmação explícita.
- **SC-005**: Aplicar desconto em um bloco fecha o total exato (ex.: 6 × R$ 800 com 10% → R$ 4.320,00 em uma fatura única ou R$ 720,00 por mês no formato mensal) em 100% dos casos, sem diferença de centavos.
- **SC-006**: 100% das mensalidades cobertas por cobrança consolidada paga são marcadas como pagas automaticamente na confirmação do pagamento, e 0 cobranças duplicadas são observadas ao consolidar blocos que já tinham faturas individuais pendentes.
- **SC-007**: 100% das operações de desconto, remoção e antecipação aparecem na Auditoria com motivo, valores e usuário; nenhum perfil sem a permissão consegue executá-las.
- **SC-008**: Nenhuma descrição de cobrança nova no provedor contém o texto "(vencimento original: ...)".
- **SC-009**: No portal, 100% das faturas "Programada" não exibem ação de pagamento; 100% das enviadas/vencidas exibem "Abrir fatura"/"Copiar link".
- **SC-010**: Os cenários de regressão da spec 056 (carência de 5 dias, recálculo de plano padrão sem pagamentos, bloqueio de etapas sobrepostas, baixa manual) continuam passando sem alteração de comportamento esperado.

## Assumptions

- A antecedência de envio é fixa em **15 dias corridos** antes do vencimento, sem configuração por escola nesta entrega (ajustável em código se a escola decidir 16 dias ou outra regra).
- A data de disponibilidade considera dias corridos; não há feriados/calendário letivo nessa conta.
- O provedor de pagamentos continua sendo o Asaas, com a integração existente (cliente único por responsável, cobrança hospedada com Pix/boleto/cartão, webhook idempotente); não há mudança de plano/contrato do provedor nesta entrega.
- O Asaas não aceita vencimento retroativo; por isso a cobrança consolidada de meses passados usa a data atual (ou a escolhida pela secretaria) como vencimento externo, mantendo as competências na descrição.
- O provedor recebe o valor final da cobrança; o campo de desconto condicionado do Asaas não é utilizado.
- Descontos automáticos por regra (irmãos, pagamento anual, pontualidade) e parcelamento/carnê ficam fora do escopo desta entrega.
- A alteração permanente do valor do plano inteiro continua sendo feita pelo ajuste individual do plano ("Ajustar plano individualmente"), que transforma o plano em exceção.
- A permissão nova é concedida automaticamente aos perfis que já têm edição em Cobranças, podendo ser revogada/atribuída em Perfis e Permissões.
- O volume mensal por escola pode chegar a centenas de faturas; o processamento em lotes e o agendador existente (cron + disparos nos acessos) serão suficientes com os limites ajustados nesta entrega.
- Mensalidades já enviadas/pagas antes da entrega permanecem como estão; nenhuma cobrança existente é recriada ou alterada retroativamente, exceto quando a própria secretaria aplicar desconto/antecipação a itens pendentes elegíveis.
