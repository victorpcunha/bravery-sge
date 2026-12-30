# Feature Specification: Cópia de Turmas entre Anos Letivos

**Feature Branch**: `063-copia-turmas`

**Created**: 2026-12-30

**Status**: Draft

**Input**: User description: "Gestão de Turmas > Turmas: Cópia de Turmas (versão final). Botão 'Copiar Turmas' ao lado de 'Nova Turma'; alerta quando não houver ano encerrado ou ano ativo; alerta com 'Continuar' para abrir o modal. Modal no padrão de Nova Turma com card Identificação (ano encerrado — select único só com anos encerrados; próximo ano letivo preenchido com o ano ativo e bloqueado), card de opções (pills independentes Copiar Disciplinas e Copiar Profissionais), informativo obrigatório sobre matrículas/Rematrículas, card Turmas com total atualizado e ação Remover (sem alterar a origem), rodapé Cancelar/Copiar Turmas e confirmação com quantidade. Regras: cria as turmas no ano ativo com as configurações da origem; disciplinas só da matriz do novo ano (ausentes listadas com aviso); profissionais só com vínculo ativo na data de encerramento do ano de origem, vínculo novo iniciando no início do novo ano e mantendo apenas disciplinas copiadas; não copia matrículas, frequências, diários, notas, quadros de aulas, planos de ensino nem registros de atividade; bloqueia etapa inativa no novo ano, nome duplicado e turma já copiada; resultado informa copiadas, não copiadas com motivo e disciplinas não copiadas; auditoria com usuário, escola, anos, quantidade, opções e data/hora; permissões do perfil; responsivo em todos os tamanhos de celular."

## Product Experience Principles Applied *(mandatory)*

### Applied Principles

- **PE-101** — A operação tem um único objetivo principal: copiar as configurações das turmas de um ano letivo encerrado para o ano letivo ativo da escola.
- **PE-103** — Na tela de Turmas, "Nova Turma" permanece a ação principal e "Copiar Turmas" é uma ação secundária ao lado dela; dentro do modal, "Copiar Turmas" é a ação principal e "Cancelar" é a alternativa segura.
- **PE-204** — O modal agrupa informações relacionadas em cards distintos: Identificação (origem e destino), Opções de cópia, informativo obrigatório e Turmas (lista e total), refletindo o contexto de cada conteúdo.
- **PE-205** — O fluxo revela a confirmação antes de executar e só então apresenta o resultado detalhado, evitando que o usuário decida com base em uma lista longa de consequências antes de confirmar.
- **PE-401** — A cópia em lote é uma operação de alto impacto e exige confirmação explícita com a quantidade de turmas e o ano letivo de destino antes de executar; "Cancelar" encerra sem alterações.
- **PE-402** — Bloqueios e não cópias explicam o que aconteceu, qual turma/disciplina foi afetada e o motivo (ex.: etapa inativa no novo ano, disciplina ausente na matriz, nome duplicado, turma já copiada).
- **PE-403** — Ao concluir, o usuário recebe feedback imediato e completo: turmas copiadas, turmas não copiadas com motivo e disciplinas não copiadas com a turma correspondente.
- **PE-404** — Enquanto a cópia executa, o estado de processamento é comunicado e o botão impede envios duplicados.
- **PE-501** — Quando o ano encerrado não possui turmas ou todas foram removidas, a lista exibe estado vazio orientando o próximo passo em vez de uma área em branco.
- **PE-601** — Todo o fluxo (alertas, modal, seleção, remoção, confirmação e resultado) permanece executável em qualquer dispositivo.
- **PE-602** — Modal, cards, lista de turmas, confirmação e resultado se adaptam a todas as larguras de celular sem rolagem horizontal nem perda de informação.
- **PE-904** — As pills Copiar Disciplinas e Copiar Profissionais comunicam claramente o estado marcado/desmarcado (inclusive para tecnologias assistivas), e "Remover" identifica a ação sem ambiguidade.
- **PE-905** — Mensagens de alerta, confirmação e resultado usam linguagem simples e orientam o próximo passo.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Iniciar a cópia pela tela de Turmas com verificação de pré-requisitos (Priority: P1)

Um profissional com permissão para criar turmas está na tela de Turmas e aciona o botão "Copiar Turmas", que fica ao lado de "Nova Turma". O sistema verifica se a escola possui ao menos um ano letivo encerrado e um ano letivo ativo. Se faltar qualquer um, exibe um alerta explicando a exigência e não abre o modal. Se ambos existirem, exibe um alerta informativo com o botão "Continuar", que abre o modal de Cópia de Turmas.

**Why this priority**: É a porta de entrada do fluxo e evita que o usuário chegue a um modal sem condições de concluir a cópia.

**Independent Test**: Clicar em "Copiar Turmas" em cenários com e sem ano encerrado/ativo e confirmar os alertas, o botão "Continuar" e a abertura ou não do modal.

**Acceptance Scenarios**:

1. **Given** a tela de Turmas carregada para um usuário com permissão de criar turmas, **When** visualiza as ações da listagem (ou o estado vazio), **Then** o botão "Copiar Turmas" aparece ao lado do botão "Nova Turma".
2. **Given** a escola não possui ano letivo encerrado, mas possui ano ativo, **When** clica em "Copiar Turmas", **Then** o sistema exibe um alerta informando que é necessário haver um ano letivo encerrado e outro ativo, e o modal não é aberto.
3. **Given** a escola possui ano letivo encerrado, mas não possui ano ativo, **When** clica em "Copiar Turmas", **Then** o sistema exibe o mesmo alerta de pré-requisito e o modal não é aberto.
4. **Given** a escola possui ao menos um ano letivo encerrado e ao menos um ativo, **When** clica em "Copiar Turmas", **Then** o sistema exibe um alerta informativo com o botão "Continuar".
5. **Given** o alerta informativo exibido, **When** fecha ou cancela o alerta, **Then** nenhuma alteração ocorre e o modal não é aberto; **When** clica em "Continuar", **Then** o modal de Cópia de Turmas é aberto.

---

### User Story 2 - Configurar a cópia no modal: origem, destino, opções e turmas (Priority: P1)

Já no modal de Cópia de Turmas, o profissional escolhe o ano letivo encerrado de origem, confirma o próximo ano letivo (preenchido automaticamente com o ano ativo e bloqueado), define se deseja copiar disciplinas e profissionais de forma independente, lê o informativo sobre matrículas e revisa a lista de turmas que serão copiadas, podendo remover turmas dela.

**Why this priority**: Define exatamente o que será copiado antes da confirmação; sem isso não há operação válida.

**Independent Test**: Abrir o modal, alternar o ano encerrado, ligar/desligar cada pill, remover turmas e conferir totais, informativo e estado dos botões.

**Acceptance Scenarios**:

1. **Given** o modal aberto, **When** observa o card Identificação, **Then** o Ano letivo encerrado é um select único obrigatório que lista somente anos letivos encerrados da escola (ex.: com 2024, 2025 e 2026 encerrados, aparecem os três) e o Próximo ano letivo já vem preenchido com o ano letivo ativo e não permite alteração.
2. **Given** o modal aberto, **When** observa o card de opções de cópia, **Then** "Copiar Disciplinas" e "Copiar Profissionais" são pills clicáveis e alternáveis de forma independente uma da outra.
3. **Given** o modal aberto, **When** observa o informativo, **Then** é exibido em destaque o texto: "As matrículas dos alunos não são copiadas. Para rematricular os alunos no novo ano letivo, utilize a tela de Rematrículas."
4. **Given** um ano letivo encerrado selecionado, **When** o card Turmas carrega, **Then** lista todas as turmas daquele ano letivo da escola selecionada e exibe o total de turmas que serão copiadas.
5. **Given** a lista de turmas, **When** o usuário aciona "Remover" em uma turma, **Then** a turma sai apenas da lista de cópia, o total é atualizado imediatamente e a turma do ano encerrado permanece intacta no sistema.
6. **Given** a lista de turmas, **When** altera o ano letivo encerrado selecionado, **Then** a lista e o total são recarregados com as turmas do novo ano escolhido.
7. **Given** todas as turmas removidas ou um ano encerrado sem turmas, **When** observa o card Turmas e o rodapé, **Then** vê um estado vazio orientando o próximo passo e o botão "Copiar Turmas" fica desabilitado.
8. **Given** o modal com ao menos uma turma selecionada, **When** clica em "Cancelar", **Then** o modal fecha sem qualquer alteração; **When** clica em "Copiar Turmas", **Then** uma confirmação é aberta.

---

### User Story 3 - Confirmar e executar a cópia aplicando as regras de disciplinas, profissionais e bloqueios (Priority: P1)

Na confirmação, o profissional vê a quantidade de turmas e a pergunta "Deseja continuar com a cópia de X turmas para o ano letivo [ano ativo]?". Ao confirmar, o sistema cria as novas turmas no ano letivo ativo com as configurações das turmas de origem, copiando disciplinas e profissionais apenas conforme as opções marcadas e as regras de existência/bloqueio, sem copiar nenhum registro de atividade acadêmica.

**Why this priority**: É o núcleo da funcionalidade — sem a execução correta das regras não há valor entregue.

**Independent Test**: Executar cópias com todas as combinações de opções e cenários de bloqueio (etapa inativa, nome duplicado, turma já copiada, disciplina ausente na matriz, profissional encerrado antes do fim do ano) e conferir o que foi criado.

**Acceptance Scenarios**:

1. **Given** o botão "Copiar Turmas" acionado, **When** a confirmação abre, **Then** exibe a quantidade X de turmas e a pergunta "Deseja continuar com a cópia de X turmas para o ano letivo [ano ativo]?"; **When** cancela, **Then** a operação é encerrada sem alterações.
2. **Given** a confirmação aceita, **When** a operação conclui, **Then** cada turma selecionada possui uma nova turma no ano letivo ativo com nome, etapa, tipo, turno(s), dias de funcionamento, capacidade, formas de organização, Atividades Complementares e demais campos de configuração iguais aos da origem.
3. **Given** "Copiar Disciplinas" marcado, **When** uma disciplina da turma de origem existe na matriz curricular da etapa no novo ano letivo, **Then** ela é vinculada à turma nova; **When** não existe na matriz do novo ano (ou a etapa não possui matriz ativa), **Then** ela não é vinculada, a turma é criada normalmente e a ausência é registrada para aviso no resultado com a turma correspondente e o motivo.
4. **Given** "Copiar Disciplinas" desmarcado, **When** a cópia executa, **Then** nenhuma disciplina é vinculada às turmas novas, mesmo que exista na matriz do novo ano.
5. **Given** "Copiar Profissionais" marcado, **When** um profissional tem vínculo ativo na data de encerramento do ano letivo de origem (iniciado até a data de encerramento e sem término anterior a ela), **Then** o vínculo é copiado para a turma nova com data de início igual à data de início do novo ano letivo e mantém apenas as disciplinas que tinha na origem e que foram copiadas; **When** o vínculo terminou antes do encerramento do ano de origem, **Then** o profissional não é copiado.
6. **Given** "Copiar Profissionais" desmarcado, **When** a cópia executa, **Then** nenhum profissional é vinculado às turmas novas.
7. **Given** uma turma cuja etapa está inativa (ou inexistente) no novo ano letivo, **When** a cópia executa, **Then** ela não é copiada e aparece na lista de não copiadas com o motivo.
8. **Given** já existe uma turma com o mesmo nome no ano letivo de destino, **When** a cópia executa, **Then** a turma de origem não é copiada e aparece na lista de não copiadas com o motivo de duplicidade.
9. **Given** uma turma já foi copiada anteriormente para o mesmo ano letivo, **When** nova cópia é executada, **Then** ela não é copiada novamente e aparece na lista de não copiadas com o motivo de já copiada.
10. **Given** turmas selecionadas para cópia, **When** a operação executa, **Then** nenhuma matrícula, frequência, diário, nota, avaliação, quadro de aulas, plano de ensino ou outro registro de atividade do ano encerrado é copiado ou alterado.

---

### User Story 4 - Ver o resultado final, bloqueios e auditoria da operação (Priority: P1)

Ao finalizar, o sistema exibe o resultado da operação com a quantidade de turmas copiadas, a quantidade e a lista de turmas não copiadas com o respectivo motivo, e a lista de disciplinas não copiadas por ausência na matriz do novo ano, indicando a turma correspondente. A operação fica registrada na auditoria com usuário, escola, ano letivo de origem, ano letivo de destino, quantidade de turmas copiadas, opções marcadas e data/hora.

**Why this priority**: O resultado é o que permite ao profissional entender o que foi feito e agir sobre pendências; a auditoria garante rastreabilidade da operação em lote.

**Independent Test**: Concluir uma cópia com turmas copiadas, turmas bloqueadas e disciplinas ausentes e conferir todos os blocos do resultado e o registro de auditoria.

**Acceptance Scenarios**:

1. **Given** a cópia concluída, **When** o resultado é exibido, **Then** informa a quantidade de turmas copiadas, a quantidade de turmas não copiadas com o motivo de cada uma e as disciplinas não copiadas por ausência na matriz com a turma correspondente, exibindo também valores zerados de forma explícita.
2. **Given** todas as turmas selecionadas foram bloqueadas, **When** a operação termina, **Then** o resultado informa 0 turmas copiadas e lista cada não cópia com o motivo, sem alterar nada no ano encerrado.
3. **Given** a cópia concluída, **When** o usuário fecha o resultado, **Then** a lista de turmas da tela é atualizada exibindo as turmas criadas no ano letivo ativo.
4. **Given** qualquer operação confirmada e executada (inclusive com 0 turmas copiadas), **When** a auditoria é consultada, **Then** há registro com usuário, escola, ano letivo de origem, ano letivo de destino, quantidade de turmas copiadas, opções marcadas e data/hora.
5. **Given** a cópia em andamento, **When** o usuário observa o modal, **Then** o estado de processamento é comunicado e não é possível disparar a operação duas vezes.
6. **Given** falha geral durante a execução, **When** o erro ocorre, **Then** o sistema explica o problema e permite tentar novamente sem duplicar turmas já criadas.

---

### User Story 5 - Permissões e isolamento por escola (Priority: P2)

O botão "Copiar Turmas" e a ação seguem as permissões do perfil do operador: quem não tem permissão de criar turmas não vê o botão e, mesmo que acione a operação por outro meio, ela é recusada sem efeitos. A operação sempre ocorre dentro de uma única escola; o Superadmin seleciona a Unidade Escolar no filtro da tela para copiar as turmas daquela escola.

**Why this priority**: Garante segurança e o isolamento multi-escola exigido pelo sistema; não altera o fluxo principal para gestores de escola única.

**Independent Test**: Acessar com perfil sem permissão de criação de turmas e conferir a ausência do botão e a recusa da ação; com Superadmin, trocar a Unidade Escolar e conferir que anos, turmas e resultados pertencem apenas à escola escolhida.

**Acceptance Scenarios**:

1. **Given** um perfil sem permissão de criar turmas, **When** abre a tela de Turmas, **Then** o botão "Copiar Turmas" não é exibido.
2. **Given** um perfil sem permissão de criar turmas, **When** tenta executar a cópia diretamente, **Then** o sistema recusa a operação e nenhuma turma é criada.
3. **Given** um usuário Superadmin, **When** seleciona uma Unidade Escolar específica, **Then** os anos letivos, as turmas, os profissionais e as disciplinas considerados são somente daquela escola.
4. **Given** um Superadmin na visão agregada "Todas as escolas", **When** clica em "Copiar Turmas", **Then** o sistema orienta a selecionar uma Unidade Escolar específica antes de continuar.
5. **Given** a operação em andamento, **When** algum identificador de escola, ano, turma, disciplina ou profissional não pertence à escola selecionada, **Then** a operação é recusada para esse item sem afetar os demais.

---

### Edge Cases

- A escola possui vários anos letivos encerrados (ex.: 2024, 2025 e 2026): todos aparecem no select único; o mais recente é o pré-selecionado.
- A escola possui mais de um ano letivo ativo: o próximo ano letivo usa o mais recente; anos em planejamento nunca são usados como origem nem destino.
- Existe apenas ano letivo encerrado e nenhum ativo, ou apenas ativo e nenhum encerrado, ou nenhum dos dois: alerta de pré-requisito e modal não abre.
- O ano letivo encerrado selecionado não possui turmas: card Turmas exibe estado vazio e "Copiar Turmas" fica desabilitado.
- O usuário remove todas as turmas da lista: o total vai a zero, o estado vazio aparece e "Copiar Turmas" fica desabilitado.
- O usuário remove uma turma e depois troca o ano encerrado e volta ao anterior: a lista é recarregada com todas as turmas do ano.
- A turma de origem está inativa/fechada no ano encerrado: ela é listada e copiada com as configurações; a nova turma é criada ativa.
- A turma é multietapa e uma das etapas está inativa ou não existe no novo ano letivo: a turma não é copiada e o motivo indica a etapa problemática.
- A etapa existe no novo ano letivo, mas está inativa: turma não copiada com motivo de etapa inativa.
- A etapa está ativa no novo ano letivo, porém não há matriz curricular ativa para ela no novo ano: a turma é criada e todas as disciplinas de origem são listadas como não copiadas por ausência de matriz/disciplina no novo ano.
- A turma de origem não tem disciplinas ou não tem profissionais: a cópia ocorre normalmente e nada é listado nos respectivos blocos.
- Há duas turmas com o mesmo nome no próprio ano encerrado: a primeira processada é copiada e a segunda é bloqueada por nome duplicado no destino.
- Já existe no destino uma turma com o mesmo nome criada manualmente (ou por cópia de outra origem): a turma de origem é bloqueada por duplicidade.
- A turma copiada anteriormente foi renomeada no destino: a origem continua reconhecida como já copiada e não é copiada novamente.
- A turma copiada anteriormente foi excluída do destino: a turma de origem volta a ser elegível, desde que não haja outro bloqueio (como nome duplicado).
- A turma de origem tem profissional com vínculo iniciado após a data de encerramento do ano: o vínculo não estava ativo na data de encerramento e não é copiado.
- O vínculo do profissional termina exatamente na data de encerramento do ano letivo de origem: é considerado ativo na data de encerramento e é copiado.
- O profissional tinha disciplinas na origem, mas nenhuma delas foi copiada (ausentes na matriz ou opção de disciplinas desmarcada): o profissional é copiado para a turma nova sem disciplinas.
- A turma é de Educação Infantil (itens curriculares expressos como campos de experiência) ou puramente de Atividade Complementar: as mesmas regras de existência/bloqueio se aplicam aos itens curriculares e às atividades complementares da turma.
- Uma turma falha durante a criação (erro inesperado) e outras têm sucesso: as demais são concluídas e a falha é listada como não copiada com motivo.
- O ano letivo de origem deixa de estar encerrado ou o ano de destino deixa de estar ativo entre a abertura do modal e a confirmação: a operação não prossegue e o motivo é informado.
- A operação resulta em 0 turmas copiadas: o resultado informa 0 e todos os motivos, e a auditoria registra a execução.
- O usuário fecha a confirmação ou o alerta: nenhum registro é criado ou alterado.

## Requirements *(mandatory)*

### Functional Requirements

#### Botão e alertas iniciais

- **FR-001**: A tela de Turmas DEVE exibir o botão "Copiar Turmas" ao lado do botão "Nova Turma" (tanto nas ações da listagem quanto no estado vazio).
- **FR-002**: O botão "Copiar Turmas" DEVE ficar visível somente para perfis com permissão de criação de turmas.
- **FR-003**: Ao clicar em "Copiar Turmas", o sistema DEVE verificar se a escola selecionada possui ao menos um ano letivo encerrado e ao menos um ano letivo ativo.
- **FR-004**: Quando faltar ano letivo encerrado ou ano letivo ativo, o sistema DEVE exibir um alerta informando que, para copiar turmas, é necessário haver um ano encerrado e outro ativo, e NÃO DEVE abrir o modal.
- **FR-005**: Quando existirem ambos, o sistema DEVE exibir um alerta informativo com o botão "Continuar"; o modal de Cópia de Turmas só DEVE ser aberto após acionar "Continuar".
- **FR-006**: Para o Superadmin, a operação DEVE ocorrer sempre em uma única escola selecionada; na visão agregada "Todas as escolas", o sistema DEVE orientar a selecionar uma Unidade Escolar específica em vez de executar a cópia.

#### Modal de Cópia de Turmas

- **FR-007**: O modal DEVE seguir o padrão visual do modal de Nova Turma e conter: card Identificação, card de opções de cópia, informativo obrigatório, card Turmas e rodapé com os botões "Cancelar" e "Copiar Turmas".
- **FR-008**: O campo "Ano letivo encerrado" DEVE ser obrigatório, de seleção única, listar somente os anos letivos encerrados da escola e estar ordenado do mais recente para o mais antigo, com o mais recente pré-selecionado.
- **FR-009**: O campo "Próximo ano letivo" DEVE ser obrigatório, preenchido automaticamente com o ano letivo ativo da escola, bloqueado para alteração e usar o ano ativo mais recente quando houver mais de um.
- **FR-010**: A opção "Copiar Disciplinas" DEVE ser uma pill clicável alternável, marcada por padrão, que quando marcada copia as disciplinas das turmas de origem e quando desmarcada não copia disciplinas.
- **FR-011**: A opção "Copiar Profissionais" DEVE ser uma pill clicável alternável, marcada por padrão, que funciona de forma independente da pill "Copiar Disciplinas": quando marcada copia os profissionais vinculados às turmas com as respectivas disciplinas; quando desmarcada não copia profissionais.
- **FR-012**: O informativo obrigatório DEVE ser exibido em destaque com o texto exato: "As matrículas dos alunos não são copiadas. Para rematricular os alunos no novo ano letivo, utilize a tela de Rematrículas."
- **FR-013**: O card Turmas DEVE listar todas as turmas do ano letivo encerrado selecionado pertencentes à escola do profissional e exibir o total de turmas que serão copiadas, atualizado a cada remoção.
- **FR-014**: Cada turma listada DEVE oferecer a ação "Remover", que apenas retira a turma da cópia desta operação, sem alterar nem excluir a turma do ano letivo encerrado nem seus vínculos.
- **FR-015**: Ao trocar o ano letivo encerrado selecionado, o card Turmas DEVE recarregar a lista completa de turmas e o total do novo ano, descartando as remoções feitas para o ano anterior.
- **FR-016**: Quando o ano selecionado não tiver turmas ou todas tiverem sido removidas, o card Turmas DEVE exibir estado vazio orientando o próximo passo e o botão "Copiar Turmas" DEVE ficar desabilitado.
- **FR-017**: O rodapé DEVE conter "Cancelar" (fecha o modal sem alterações) e "Copiar Turmas" (ação principal, desabilitada quando não houver turmas selecionadas ou quando faltar o ano letivo encerrado).
- **FR-018**: Ao acionar "Copiar Turmas" no rodapé, o sistema DEVE abrir uma confirmação com a quantidade X de turmas e a pergunta exata "Deseja continuar com a cópia de X turmas para o ano letivo [ano ativo]?"; "Cancelar" encerra a operação sem alterações e "Confirmar" executa a cópia.

#### Regras da cópia

- **FR-019**: Para cada turma selecionada, o sistema DEVE criar uma nova turma no ano letivo ativo da mesma escola, mantendo as configurações da turma de origem: nome, etapa, tipo, turno(s), dias de funcionamento, capacidade, formas de organização, organização curricular, áreas de itinerário, tipo de curso/curso técnico, local de funcionamento, ciclo, educação bilíngue, formação por alternância, configuração multietapa e Atividades Complementares.
- **FR-020**: A turma nova DEVE ser um registro independente e ativo, e alterações posteriores na turma nova ou na de origem NÃO DEVEM se propagar entre si.
- **FR-021**: A cópia NÃO DEVE copiar nem alterar matrículas, frequências, diários, notas, avaliações, quadros de aula, planos de ensino ou qualquer outro registro de atividade do ano letivo encerrado.
- **FR-022**: Quando "Copiar Disciplinas" estiver marcado, o sistema DEVE copiar apenas as disciplinas/componentes curriculares da turma de origem que existirem na matriz curricular ativa da etapa no novo ano letivo.
- **FR-023**: Disciplinas/componentes ausentes na matriz curricular do novo ano letivo (incluindo o caso de a etapa não ter matriz ativa no novo ano) NÃO DEVEM ser vinculados à turma nova; a turma DEVE ser criada normalmente e a ausência DEVE ser registrada para aviso no resultado, listando a turma correspondente e o motivo.
- **FR-024**: Quando "Copiar Disciplinas" estiver desmarcado, nenhuma disciplina DEVE ser vinculada às turmas novas.
- **FR-025**: Quando "Copiar Profissionais" estiver marcado, o sistema DEVE copiar somente os vínculos de profissionais com a turma que estavam ativos na data de encerramento do ano letivo de origem — vínculo iniciado até a data de encerramento e sem data de término anterior a ela; vínculos encerrados antes do encerramento do ano de origem NÃO DEVEM ser copiados.
- **FR-026**: O vínculo copiado DEVE começar na data de início do novo ano letivo e pertencer ao mesmo profissional na turma nova; o profissional DEVE manter apenas as disciplinas que tinha na turma de origem que também foram copiadas, omitindo as demais; se nenhuma disciplina restar ou se "Copiar Disciplinas" estiver desmarcado, o profissional DEVE ser copiado sem disciplinas.
- **FR-027**: Quando "Copiar Profissionais" estiver desmarcado, nenhum profissional DEVE ser vinculado às turmas novas.
- **FR-028**: Uma turma NÃO DEVE ser copiada quando: (a) a etapa principal — ou qualquer etapa que componha uma turma multietapa — estiver inativa ou não existir no novo ano letivo; (b) já existir no ano letivo de destino uma turma com o mesmo nome (comparação sem distinção de maiúsculas/minúsculas e espaços nas extremidades); (c) a turma já tiver sido copiada anteriormente dessa mesma turma de origem para o mesmo ano letivo de destino.
- **FR-029**: Toda turma não copiada DEVE aparecer no resultado com o respectivo motivo (etapa inativa/ausente, nome duplicado no novo ano letivo ou turma já copiada anteriormente).
- **FR-030**: O reconhecimento de "turma já copiada" DEVE ser mantido mesmo que a turma criada no destino tenha sido renomeada; se a turma criada no destino for excluída, a turma de origem volta a ser elegível, desde que não haja outro bloqueio.
- **FR-031**: Se houver duas turmas de origem com o mesmo nome, a primeira processada DEVE ser copiada e a seguinte DEVE ser bloqueada por nome duplicado no destino.
- **FR-032**: Cada turma selecionada DEVE ser processada de forma independente: falha em uma turma NÃO DEVE impedir a cópia das demais e a turma com falha DEVE aparecer como não copiada com motivo.
- **FR-033**: Qualquer remoção de itens da lista, cancelamento de alerta/modal/confirmação ou bloqueio de turma NÃO DEVE alterar nem excluir dados do ano letivo encerrado.
- **FR-034**: Os estados de ano letivo encerrado (origem) e ativo (destino) DEVEM ser revalidados no momento da confirmação; se deixarem de ser válidos, a operação NÃO DEVE prosseguir e o motivo DEVE ser informado.

#### Resultado e auditoria

- **FR-035**: Ao concluir, o sistema DEVE exibir o resultado com: quantidade de turmas copiadas; quantidade e lista de turmas não copiadas com o motivo de cada uma; lista de disciplinas não copiadas por ausência na matriz do novo ano letivo, com a turma correspondente e o motivo.
- **FR-036**: O resultado DEVE exibir valores zerados de forma explícita (ex.: 0 turmas não copiadas; nenhuma disciplina não copiada), sem omitir blocos quando vazios.
- **FR-037**: Enquanto a cópia estiver em andamento, o sistema DEVE comunicar o estado de processamento e impedir disparos duplicados; ao fechar o resultado, a listagem de turmas da tela DEVE ser atualizada.
- **FR-038**: Toda cópia confirmada e executada — inclusive quando resultar em 0 turmas copiadas — DEVE gerar registro de auditoria com usuário, escola, ano letivo de origem, ano letivo de destino, quantidade de turmas copiadas, opções marcadas e data/hora.
- **FR-039**: Em falha geral da operação, o sistema DEVE explicar o problema e permitir tentar novamente sem duplicar turmas já criadas.

#### Permissões, isolamento e responsividade

- **FR-040**: A ação de cópia DEVE validar no sistema a permissão de criação de turmas do perfil do operador; sem permissão, a operação DEVE ser recusada sem criar ou alterar dados.
- **FR-041**: O sistema DEVE restringir anos letivos, turmas, disciplinas/componentes, profissionais e vínculos à escola selecionada, recusando itens de outras escolas.
- **FR-042**: O alerta inicial, o modal, o card Turmas, a confirmação e a lista de resultados DEVEM funcionar em todos os tamanhos de celular e em telas maiores, sem rolagem horizontal e sem perda de funcionalidade.
- **FR-043**: As pills de opção e os diálogos DEVEM comunicar estado e propósito também a tecnologias assistivas (estado marcado/desmarcado não dependente apenas de cor) e ser operáveis por teclado.

### Key Entities *(include if feature involves data)*

- **Ano Letivo**: período letivo da escola com descrição, data de início, data de término e situação (ativo, encerrado ou em planejamento). A cópia usa um ano encerrado como origem e o ano ativo como destino.
- **Turma**: configuração de uma turma em um ano letivo (nome, etapa, tipo, turnos, dias de funcionamento, capacidade, formas de organização, Atividades Complementares etc.). A turma de origem serve de modelo; a turma copiada é um novo registro independente no ano letivo ativo.
- **Item Curricular da Turma (Disciplina/Componente)**: disciplina ou campo de experiência vinculado à turma, obtido a partir da matriz curricular ativa da etapa no ano letivo.
- **Vínculo Profissional–Turma**: associação de um profissional a uma turma, com data de início, data de término, situação de atividade e disciplinas sob sua responsabilidade.
- **Vínculo de Cópia (rastreabilidade)**: relação entre a turma de origem e a turma criada no destino, usada para impedir cópia repetida da mesma origem para o mesmo ano letivo.
- **Operação de Cópia**: execução confirmada com origem, destino, opções marcadas, turmas selecionadas, resultado (copiadas, não copiadas com motivo, disciplinas não copiadas) e registro de auditoria (usuário, escola, data/hora).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Um profissional conclui a cópia de um conjunto de até 20 turmas em menos de 2 minutos, do acionamento de "Copiar Turmas" até a exibição do resultado.
- **SC-002**: 100% das turmas copiadas possuem nome, etapa, tipo, turno(s), dias de funcionamento, capacidade, formas de organização e Atividades Complementares idênticos aos da turma de origem.
- **SC-003**: 0 registros de matrícula, frequência, diário, nota, avaliação, quadro de aula ou plano de ensino são criados ou alterados por uma cópia.
- **SC-004**: 100% das disciplinas ausentes na matriz curricular do novo ano letivo são informadas no resultado com a turma correspondente e o motivo; 0 dessas disciplinas ficam vinculadas às turmas novas.
- **SC-005**: 100% dos profissionais com vínculo encerrado antes do encerramento do ano letivo de origem ficam fora da cópia; 100% dos vínculos copiados iniciam na data de início do novo ano letivo.
- **SC-006**: 100% das turmas bloqueadas por etapa inativa/ausente, nome duplicado ou cópia anterior aparecem no resultado com motivo; 0 turmas duplicadas são criadas no ano letivo de destino.
- **SC-007**: 100% das cópias confirmadas — inclusive as que resultam em 0 turmas copiadas — geram registro de auditoria com usuário, escola, ano letivo de origem, ano letivo de destino, quantidade de turmas copiadas, opções marcadas e data/hora.
- **SC-008**: 0 usuários sem permissão de criação de turmas visualizam o botão "Copiar Turmas" e 100% das tentativas de execução sem permissão são recusadas sem efeitos.
- **SC-009**: 100% dos cancelamentos no alerta, no modal ou na confirmação resultam em 0 registros criados ou alterados.
- **SC-010**: O fluxo completo (alerta, modal, card Turmas, confirmação e resultado) é operável em larguras de 320px até telas desktop, sem rolagem horizontal e sem perda de funcionalidade.
- **SC-011**: 100% das execuções com "Copiar Disciplinas" desmarcado criam turmas sem disciplinas; 100% das execuções com "Copiar Profissionais" desmarcado criam turmas sem profissionais.

## Assumptions

- A permissão exigida para ver e executar a cópia é a permissão de criação de turmas (recurso de Turmas do módulo Gestão de Turmas); a permissão é validada no sistema, não apenas na interface.
- Para o Superadmin, a cópia opera sobre a Unidade Escolar selecionada no filtro da tela de Turmas; a tela inicia com uma escola específica selecionada, e a visão agregada "Todas as escolas" exige escolher uma escola antes de copiar.
- O "ano letivo ativo" é o ano com situação ativa; havendo mais de um, usa-se o mais recente. Anos em planejamento não são origem nem destino.
- Todos os anos encerrados da escola aparecem no select de origem; o mais recente é o pré-selecionado.
- As pills "Copiar Disciplinas" e "Copiar Profissionais" iniciam marcadas por padrão, pois a cópia tem como propósito replicar a configuração das turmas.
- A seleção de turmas da cópia é sempre o conjunto de todas as turmas do ano encerrado selecionado menos as que o usuário removeu; as remoções não são persistidas entre aberturas do modal e são descartadas ao trocar o ano encerrado.
- Todas as turmas do ano encerrado são listadas, inclusive as inativas/fechadas, e a turma criada no novo ano nasce ativa.
- A comparação de nome duplicado ignora diferenças entre maiúsculas/minúsculas e espaços nas extremidades do nome.
- Para turmas multietapa, a cópia só ocorre se todas as etapas da turma estiverem ativas e existirem no novo ano letivo.
- A correspondência de disciplinas considera a matriz curricular ativa da etapa no novo ano letivo. Para Educação Infantil, os campos de experiência seguem a mesma regra como itens curriculares da matriz.
- Em turmas de Atividade Complementar, as Atividades Complementares fazem parte das configurações da turma e são sempre copiadas com a turma; atribuições de atividades a profissionais seguem a cópia de profissionais quando a turma não usa disciplinas.
- O "vínculo ativo na data de encerramento" do profissional refere-se ao vínculo profissional–turma: considera-se ativo quando a data de início é igual ou anterior à data de encerramento do ano letivo de origem e a data de término é nula ou igual/posterior a essa data.
- Profissionais são copiados mesmo que nenhuma de suas disciplinas tenha sido copiada; nesse caso ficam vinculados à turma nova sem disciplinas.
- A turma criada no destino mantém rastreabilidade da origem, de modo que renomeá-la não permite copiar a mesma origem novamente para o mesmo ano letivo; se a turma copiada for excluída, a origem volta a ser elegível desde que não exista outro bloqueio.
- A ordem de processamento das turmas é a ordem em que aparecem no card Turmas; em caso de nomes iguais no próprio ano de origem, a primeira é copiada e a seguinte é bloqueada por duplicidade.
- Operações confirmadas e executadas geram registro de auditoria mesmo quando nenhuma turma é copiada; os registros individuais de criação de cada turma seguem o padrão de auditoria já adotado no módulo de Turmas.
- O resultado final é exibido no próprio fluxo do modal (substituindo ou antecedendo a lista) até que o usuário o feche; ao fechar, a listagem de turmas é atualizada.
- Controle de acesso, auditoria, isolamento por escola e padrões visuais seguem os padrões já adotados pelo sistema, sem criação de novos módulos, recursos de permissão ou padrões arquiteturais.
