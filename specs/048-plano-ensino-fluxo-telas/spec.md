# Feature Specification: Plano de Ensino — Fluxo de Acesso e Organização das Telas

**Feature Branch**: `048-plano-ensino-fluxo-telas`

**Created**: 2026-12-07

**Status**: Implemented

**Input**: User description: "Plano de Ensino: fluxo de acesso e organização da tela. 1. Tela de Plano de Ensino (listagem de turmas): no card Turmas, remover o botão 'Novo plano de ensino'; a única ação disponível nesta tela é selecionar a turma, que leva à tela de Plano de Ensino daquela turma. 2. Tela da turma: card de Filtros e card Plano de Ensino, com o botão 'Novo plano de ensino' no topo direito do card (hoje está centralizado). 3. Tela 'Novo Plano de Ensino': Ano Letivo e Turma pré-selecionados e bloqueados; 'Plano interdisciplinar' passa a ser Pill clicável; disciplinas passam a ser Pills clicáveis exibindo apenas o nome (sem sigla); ao clicar em 'Criar Plano', salva e abre a tela 'Plano de Ensino - [Disciplina] - [Turma]'. 4. Tela 'Plano de Ensino - [Disciplina] - [Turma]': abas de períodos e, dentro de cada período, os Planos de Aula da disciplina; cada período em card próprio com título 'Plano de Aula - [N]º Período'; botão renomeado para 'Novo Plano de Aula' no topo direito do card do período, abrindo o cadastro de Plano de Aula existente sem alterações no formulário."

## Contexto

O módulo Plano de Ensino possui hoje quatro telas encadeadas: a listagem de turmas (`/gestao-pedagogica/plano-ensino`), a tela da turma (`/gestao-pedagogica/plano-ensino/turma/[turmaId]`), o cadastro de plano (`/gestao-pedagogica/plano-ensino/criar`) e a tela do plano com abas de períodos (`/gestao-pedagogica/plano-ensino/[id]`).

O problema é de **fluxo e hierarquia**, não de dados:

1. A listagem oferece uma criação de plano fora de contexto (sem turma escolhida), duplicando o caminho que já existe dentro da turma.
2. O cadastro ainda permite trocar ano letivo e turma, embora a turma já tenha sido escolhida na etapa anterior — o usuário pode criar o plano na turma errada.
3. A seleção de disciplinas e o marcador de plano interdisciplinar usam padrões visuais diferentes do restante do sistema (checkbox e subcards com nome + sigla).
4. Na tela do plano, o título do período e o botão de criação ficam soltos fora de um card, quebrando o agrupamento visual entre período e seus planos de aula.

Esta spec **não altera a estrutura de dados existente** e **não altera o formulário de Plano de Aula**. Ela reorganiza navegação, estados de contexto e apresentação visual.

## Product Experience Principles Applied *(mandatory)*

### Applied Principles

- **PE-101** — Cada uma das quatro telas passa a ter um único objetivo: a listagem **seleciona a turma**, a tela da turma **gerencia os planos daquela turma**, o cadastro **cria o plano da turma já escolhida** e a tela do plano **organiza os planos de aula por período**.
- **PE-102** — Títulos e descrições deixam explícito em qual turma/disciplina o usuário está, evitando criação de plano em turma errada.
- **PE-103** — A ação principal fica sempre em um único lugar e com destaque: "Novo plano de ensino" no topo direito do card Plano de Ensino e "Novo Plano de Aula" no topo direito do card do período.
- **PE-201** — Filtros permanecem acima da lista de planos; dentro do período, o título do card antecede os planos de aula.
- **PE-202** — O botão de criação do plano fica visível no cabeçalho do card, sem exigir rolagem até o fim da lista.
- **PE-204** — O período e seus planos de aula passam a formar um agrupamento visual único (card do período), em vez de título solto + lista.
- **PE-301** — A listagem de turmas usa layout de listagem porque a tarefa é localizar e selecionar uma turma.
- **PE-302** — A tela da turma continua sendo listagem (localizar/gerenciar planos daquela turma), com filtros e ação de criação no card.
- **PE-304** — O cadastro de plano usa layout de cadastro, com contexto herdado e bloqueado, reduzindo decisões repetidas.
- **PE-403** — A criação do plano confirma o sucesso e encaminha o usuário diretamente para o plano criado.
- **PE-501** — Estados vazios da listagem de planos e do período orientam o próximo passo, sem duplicar a ação principal.
- **PE-502** — Filtro sem resultado é diferenciado de "turma ainda sem planos" e de "período sem planos de aula".
- **PE-601** — O fluxo permanece possível em telas pequenas, com o botão de criação acessível no cabeçalho do card.
- **PE-902** — Pills de disciplina/interdisciplinar são operáveis por teclado e comunicam estado.
- **PE-904** — Pills comunicam seleção por preenchimento + ícone, não apenas por cor; campos bloqueados comunicam que são de somente leitura.
- **PE-905** — Rótulos usam a linguagem do domínio ("Novo plano de ensino", "Novo Plano de Aula", "Criar Plano").

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Selecionar a turma é a única ação da listagem (Priority: P1)

O gestor abre a tela de Plano de Ensino, escolhe escola e ano letivo e vê os cards de turma. Não existe mais botão de criar plano nesta tela: a única ação por turma é acessar o Plano de Ensino daquela turma.

**Why this priority**: Criar plano fora da turma permite gerar planos órfãos de contexto e duplica o caminho já existente dentro da turma. A listagem precisa ter um único objetivo.

**Independent Test**: Abrir a listagem, conferir que o card Turmas não possui ação de criação; clicar em uma turma e confirmar que a tela da turma abre com o contexto correto.

**Acceptance Scenarios**:

1. **Given** a listagem de Plano de Ensino com turmas carregadas, **When** o usuário observa o card Turmas, **Then** não existe botão "Novo plano de ensino" nem qualquer outra ação de criação.
2. **Given** a listagem com turmas, **When** o usuário clica em "Acessar Plano de Ensino" de uma turma, **Then** é levado à tela da turma com o ano letivo e a escola da seleção preservados.
3. **Given** um superadmin sem escola selecionada, **When** a listagem é exibida, **Then** continua existindo apenas a orientação de selecionar escola, sem ação de criação.
4. **Given** uma turma sem planos de ensino, **When** o usuário a acessa, **Then** a tela da turma abre normalmente e oferece a criação no card Plano de Ensino.

---

### User Story 2 - Criar o plano dentro da turma, com o botão no cabeçalho do card (Priority: P1)

Ao acessar a turma, o gestor vê o card de Filtros e o card Plano de Ensino. O botão "Novo plano de ensino" fica no topo direito do card Plano de Ensino, tanto quando há planos quanto quando a turma ainda não possui nenhum.

**Why this priority**: O botão centralizado no estado vazio quebra o padrão do sistema e faz a ação disputar atenção com a mensagem. A ação principal deve ter posição previsível.

**Independent Test**: Acessar uma turma com planos e uma turma sem planos; em ambas, confirmar que o botão está no cabeçalho do card e que não existe botão centralizado duplicado.

**Acceptance Scenarios**:

1. **Given** uma turma com planos, **When** a tela da turma é exibida, **Then** o card de Filtros aparece antes do card Plano de Ensino e o botão "Novo plano de ensino" está no topo direito deste card.
2. **Given** uma turma sem planos, **When** a tela da turma é exibida, **Then** o card Plano de Ensino mostra o estado vazio e o botão "Novo plano de ensino" continua no topo direito do card.
3. **Given** filtros aplicados que não retornam planos, **When** o resultado vazio é exibido, **Then** o estado vazio orienta a ajustar/limpar filtros e o botão "Novo plano de ensino" permanece no topo direito do card.
4. **Given** o botão "Novo plano de ensino", **When** o usuário clica, **Then** é levado ao cadastro já com a turma e o ano letivo escolhidos.

---

### User Story 3 - Cadastro herda o contexto e usa Pills no padrão do sistema (Priority: P1)

No cadastro, Ano Letivo e Turma já vêm preenchidos e não podem ser alterados, porque a turma foi escolhida na etapa anterior. "Plano interdisciplinar" e as disciplinas passam a ser Pills clicáveis, no mesmo padrão dos demais filtros e seleções do sistema. As disciplinas exibem apenas o nome — a sigla sai de cena.

**Why this priority**: O contexto herdado elimina a possibilidade de criar o plano na turma errada; as Pills eliminam a inconsistência visual com o restante do sistema.

**Independent Test**: Entrar no cadastro a partir de uma turma e verificar que ano letivo e turma não podem ser trocados, que o marcador interdisciplinar é uma pill e que cada disciplina é uma pill com apenas o nome.

**Acceptance Scenarios**:

1. **Given** o cadastro aberto a partir de uma turma, **When** a tela é exibida, **Then** Ano Letivo e Turma aparecem preenchidos com o contexto da turma e não há forma de alterá-los.
2. **Given** o cadastro aberto a partir de uma turma, **When** o usuário tenta trocar de turma, **Then** não encontra seletor ou campo editável para isso.
3. **Given** o card Disciplinas, **When** o usuário observa o marcador de plano interdisciplinar, **Then** ele é uma pill clicável com estado visível (selecionada/não selecionada) e não um checkbox.
4. **Given** o cadastro com disciplinas, **When** o usuário observa cada disciplina, **Then** ela é uma pill clicável exibindo somente o nome, sem sigla, sem subtítulo e sem subcard.
5. **Given** o modo não interdisciplinar, **When** o usuário seleciona outra disciplina, **Then** a seleção anterior é substituída (apenas uma disciplina ativa).
6. **Given** o modo interdisciplinar ativo, **When** o usuário seleciona mais disciplinas, **Then** todas as selecionadas permanecem ativas.
7. **Given** o modo interdisciplinar com várias disciplinas ativas, **When** o usuário o desativa, **Then** apenas a primeira disciplina selecionada permanece ativa.
8. **Given** nenhuma disciplina selecionada, **When** o usuário observa a ação principal, **Then** "Criar Plano" está desabilitada.
9. **Given** ao menos uma disciplina selecionada, **When** o usuário clica em "Criar Plano", **Then** o plano é salvo, o usuário recebe confirmação de sucesso e é levado à tela do plano criado.

---

### User Story 4 - Tela do plano organizada por período em cards (Priority: P1)

Após criar o plano, o usuário chega à tela "Plano de Ensino - [Disciplina] - [Turma]". A tela mantém as abas de período. Dentro de cada período, o período inteiro é um card com título "Plano de Aula - [N]º Período" e o botão "Novo Plano de Aula" no topo direito; abaixo ficam os planos de aula daquele período.

**Why this priority**: Título e botão soltos não comunicam que os planos abaixo pertencem àquele período. O card restaura o agrupamento e a ação previsível.

**Independent Test**: Abrir um plano com múltiplos períodos, percorrer as abas e confirmar, em cada uma, o card do período com título e botão no cabeçalho; criar um plano de aula e confirmar que o formulário existente abre.

**Acceptance Scenarios**:

1. **Given** um plano criado a partir de uma disciplina, **When** a tela do plano é exibida, **Then** o título segue o formato "Plano de Ensino - [Disciplina] - [Turma]".
2. **Given** a tela do plano, **When** o usuário alterna entre as abas, **Then** cada período exibe seu próprio card com o título "Plano de Aula - [N]º Período".
3. **Given** o card do período, **When** o usuário observa o cabeçalho, **Then** o título do período faz parte do card, não aparecendo solto na página.
4. **Given** o card do período, **When** o usuário observa as ações, **Then** existe um único botão "Novo Plano de Aula" no topo direito do card (não mais "Criar Plano de Aula" centralizado).
5. **Given** um período sem planos de aula, **When** o card é exibido, **Then** o estado vazio "Nenhum Plano de Aula cadastrado" aparece dentro do card do período, sem duplicar a ação de criação.
6. **Given** o botão "Novo Plano de Aula", **When** o usuário clica, **Then** o formulário de cadastro de Plano de Aula existente abre, sem alterações em seus campos ou comportamento.
7. **Given** planos de aula já cadastrados no período, **When** o card é exibido, **Then** eles permanecem listados abaixo do cabeçalho com as ações de visualizar, editar e excluir já existentes.

---

### Edge Cases

- **Acesso direto ao cadastro sem turma/ano no contexto**: o cadastro não permite criar um plano solto; a tela orienta a voltar à listagem e escolher uma turma.
- **Superadmin sem escola selecionada ao acessar a tela da turma**: mantém a orientação atual de voltar à listagem e selecionar a escola.
- **Turma sem disciplinas vinculadas**: o cadastro informa a ausência e mantém "Criar Plano" desabilitada.
- **Falha ao salvar o plano**: o usuário permanece no cadastro com mensagem de erro orientando a nova tentativa; nada é criado.
- **Plano com múltiplas disciplinas (interdisciplinar)**: a tela do plano continua identificando o conjunto (rótulo "Interdisciplinar" já usado hoje) em vez de uma única disciplina.
- **Plano inexistente ou removido**: acesso por endereço direto exibe "Plano não encontrado" e não quebra a navegação.
- **Turma sem períodos configurados**: a tela do plano usa a mesma lista de períodos já disponível hoje, sem inventar períodos.
- **Retorno à tela da turma após criar/editar/excluir**: a lista é atualizada automaticamente ao voltar, preservando filtros e posição.
- **Tela estreita (celular)**: abas continuam roláveis horizontalmente e o botão do card permanece visível no cabeçalho.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: O card Turmas da listagem de Plano de Ensino MUST NOT exibir ação de criação de plano ("Novo plano de ensino" ou equivalente).
- **FR-002**: A tela de listagem MUST ter como única ação por turma o acesso ao Plano de Ensino daquela turma, preservando escola e ano letivo selecionados.
- **FR-003**: A tela da turma MUST exibir o card de Filtros e, abaixo dele, o card "Plano de Ensino".
- **FR-004**: O botão "Novo plano de ensino" MUST estar no topo direito do card "Plano de Ensino", em todos os estados do card (com planos, sem planos e com filtro sem resultado).
- **FR-005**: A ação de criação de plano MUST NOT ser duplicada em botão centralizado no estado vazio do card.
- **FR-006**: O cadastro de plano, quando aberto a partir da tela da turma, MUST receber o ano letivo e a turma dessa turma.
- **FR-007**: No cadastro, os campos Ano Letivo e Turma MUST aparecer preenchidos com o contexto recebido e MUST NOT ser alteráveis.
- **FR-008**: Quando o cadastro for acessado sem contexto de turma e ano letivo, o sistema MUST NOT permitir salvar um plano e MUST orientar o retorno à listagem.
- **FR-009**: O marcador "Plano interdisciplinar" MUST ser uma pill clicável no padrão visual do sistema, com estado selecionado/não selecionado perceptível.
- **FR-010**: As disciplinas da turma MUST ser apresentadas como pills clicáveis, exibindo apenas o nome da disciplina.
- **FR-011**: As pills de disciplina MUST NOT exibir sigla, subtítulo, carga horária ou qualquer informação além do nome.
- **FR-012**: O sistema MUST preservar a regra atual de seleção: uma disciplina por padrão, múltiplas quando o plano for interdisciplinar, e ao desativar o interdisciplinar apenas a primeira selecionada permanece.
- **FR-013**: A ação principal do cadastro MUST ser rotulada "Criar Plano" e MUST permanecer desabilitada sem disciplina selecionada.
- **FR-014**: Ao salvar com sucesso, o sistema MUST exibir confirmação e abrir a tela do plano criado.
- **FR-015**: A tela do plano MUST ser identificada no formato "Plano de Ensino - [Disciplina] - [Turma]".
- **FR-016**: A tela do plano MUST manter abas por período e exibir, em cada aba, os planos de aula daquele período.
- **FR-017**: Cada período MUST ser apresentado em um card próprio com o título "Plano de Aula - [N]º Período" dentro do card.
- **FR-018**: O card do período MUST conter o botão "Novo Plano de Aula" no topo direito.
- **FR-019**: O rótulo anterior "Criar Plano de Aula" MUST ser substituído por "Novo Plano de Aula", sem ação duplicada.
- **FR-020**: O botão "Novo Plano de Aula" MUST abrir o cadastro de Plano de Aula existente; os ajustes de campos de data, destaque de aulas/horas e layout das pills da BNCC estão definidos em FR-027 a FR-030.
- **FR-021**: O estado vazio do período MUST ser exibido dentro do card do período e MUST NOT duplicar a ação de criação.
- **FR-022**: As funcionalidades existentes de visualizar, editar e excluir planos de aula MUST ser preservadas.
- **FR-023**: O retorno do cadastro e da tela do plano MUST levar à tela da turma de origem, com filtros preservados.
- **FR-024**: Todas as telas MUST seguir os componentes e tokens oficiais do Design System, sem introduzir padrões visuais novos.
- **FR-025**: Permissões, escopo por escola e auditoria MUST permanecer inalterados.
- **FR-026**: A feature MUST NOT exigir alteração da estrutura de dados existente nem a inclusão de novos recursos externos.
- **FR-027**: Os campos Data Inicial e Data Final do Plano de Aula MUST usar o seletor de data oficial do sistema (navegação por mês no popover), e não o controle nativo do navegador; o calendário MUST abrir ao clicar no campo ou no ícone.
- **FR-028**: No Plano de Aula, as datas selecionáveis MUST ser limitadas aos dias letivos do calendário da etapa da turma, ao ano letivo da turma e às datas dos períodos avaliativos selecionados; ao selecionar apenas o 1º período, somente datas do 1º período são aceitas.
- **FR-029**: O bloco "Aulas no Período" MUST destacar visualmente o total de aulas e a carga horária, mantendo o detalhamento por disciplina quando houver mais de uma.
- **FR-030**: As pills da Estrutura da BNCC MUST ser organizadas em grade de até 4 colunas (4 em telas ≥1280 px, 3 em ≥1024 px, 2 em ≥640 px e 1 no mobile), com pills que acomodam rótulos longos sem corte.

### Key Entities *(include if feature involves data)*

- **Turma**: unidade de origem do plano. Define escola, ano letivo, etapa e as disciplinas elegíveis. É o único critério de seleção da listagem.
- **Plano de Ensino**: registro por turma, com ano letivo, etapa e marcação de interdisciplinaridade, associado a uma ou mais disciplinas da turma.
- **Disciplina da turma**: item associado ao currículo da turma, identificado pelo nome; é o que o usuário seleciona no cadastro e o que identifica a tela do plano.
- **Período**: divisão avaliativa da turma (ex.: 1º Período), usada como aba na tela do plano e como agrupador dos planos de aula.
- **Plano de Aula**: registro de planejamento pertencente a um plano de ensino e a um ou mais períodos; listado dentro do card do período.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% das turmas listadas oferecem exatamente uma ação — acessar o plano — e nenhuma delas oferece criação de plano na listagem.
- **SC-002**: Em 100% dos estados do card Plano de Ensino (com planos, sem planos, filtro sem resultado), o botão de criação está no topo direito do card e existe no máximo um botão para essa ação.
- **SC-003**: 0 campos de turma ou ano letivo editáveis no cadastro acessado a partir da turma, em qualquer permissão.
- **SC-004**: 100% das disciplinas exibidas no cadastro mostram apenas o nome, sem sigla.
- **SC-005**: Em 100% dos planos com uma disciplina, o título da tela exibido é exatamente "Plano de Ensino - [Disciplina] - [Turma]".
- **SC-006**: 100% dos períodos disponíveis aparecem em card com o título "Plano de Aula - [N]º Período" e com o botão "Novo Plano de Aula" no topo direito.
- **SC-007**: Um usuário que já conhece a turma conclui o caminho turma → novo plano → salvar em até 3 interações (abrir criação, selecionar disciplina, criar plano), sem precisar reescolher turma ou ano.
- **SC-008**: 0 regressões nas operações de criar, visualizar, editar e excluir plano de aula, e 0 alterações em dados, permissões ou auditoria.
- **SC-009**: Nenhuma nova complexidade de dados: 0 alterações na estrutura de dados e 0 novos recursos externos.

## Assumptions

- **Título da tela do plano**: o formato "[Disciplina] - [Turma]" usa o nome da turma como exibido no sistema, que já carrega o ano/etapa (ex.: "3º Ano A"). O exemplo do enunciado — "Plano de Ensino - Matemática - 3º Ano A" — é interpretado como disciplina + nome da turma, sem um campo adicional de ano.
- **Plano interdisciplinar**: quando o plano agrega várias disciplinas, a tela mantém a identificação "Interdisciplinar" já existente; a exigência de formato por disciplina se aplica a planos de uma disciplina.
- **Contexto obrigatório**: o cadastro é acessado exclusivamente pela tela da turma. Sem o contexto, prioriza-se bloquear a criação a criar um caminho paralelo de escolha de turma.
- **Períodos**: a quantidade e a numeração dos períodos continuam vindo da configuração já existente da turma/metodologia; a feature apenas reorganiza a apresentação.
- **Formulário de Plano de Aula**: preserva campos, validações, cômputo de aulas/horas e footer; os ajustes solicitados na revisão pós-implementação alteram apenas os seletores de data, o destaque do bloco de aulas/horas e o layout das pills da BNCC (FR-027 a FR-030).
- **Datas do Plano de Aula**: o período numerado do Plano de Ensino é associado ao período avaliativo do calendário pela ordem de `data_inicio` (mesma regra do Boletim). Sábados e demais dias só entram quando o calendário e os dias de funcionamento da turma os marcam como letivos.
- **Permissões**: o acesso continua regido pelos recursos existentes de Plano de Ensino; nenhuma nova permissão é criada.
- **Dados e histórico**: planos já existentes continuam acessíveis pela tela do plano; a mudança é apenas de navegação e apresentação.
