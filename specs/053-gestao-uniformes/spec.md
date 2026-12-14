# Feature Specification: Gestão de Uniformes — Aba no Cadastro do Aluno e Entrega de Uniformes

**Feature Branch**: `053-gestao-uniformes`

**Created**: 2026-12-14

**Status**: Draft

**Input**: User description: "Uniformes: aba no cadastro do aluno e tela 'Entrega de Uniformes'. Aba Uniformes no cadastro de Usuário aparece somente quando o Tipo do usuário é Aluno, depois das abas Identificação, Condições de Saúde e Endereço. Grupo Camisa com pills de seleção única (2, 4, 6, 7, 10, 12, 14, PP, P, M, G, GG, EXG, 3G) e Grupo Calça com pills de seleção única (2, 4, 6, 8, 10, 12, 14, 16, 34, 36, 38, 40, 42, 44, 46, 48). Campos opcionais no cadastro; o tamanho preenchido passa a ser o padrão do aluno; não exportados para o Censo Escolar; alterações auditadas. Tela 'Entrega de Uniformes' em Gestão Acadêmica, no padrão de Alunos Matriculados, com card de filtros (Unidade Escolar só Superadmin, Ano Letivo padrão ativo e obrigatório, Turma obrigatória, Aluno combobox opcional com alunos da turma) e card de alunos em sanfona (um expandido por vez) com totais de Camisa e Calça antes de expandir, grupos com Tamanho e Quantidade, tamanho pré-preenchido do cadastro e atualização automática do cadastro ao alterar tamanho, histórico expansível de entregas por data/hora/profissional/quantidades/tamanhos, botão Registrar entrega ao final; registro exige ao menos uma peça, grava profissional/data/hora e auditoria, é salvo por ano letivo; edição e exclusão conforme permissão do perfil, com auditoria de valor anterior/novo e recálculo dos totais; responsividade completa sem rolagem horizontal."

## Contexto

A escola precisa registrar os tamanhos de uniforme dos alunos e controlar as entregas de peças ao longo do ano letivo. Hoje não existe local para guardar o tamanho padrão do aluno nem histórico de entregas, o que dificulta a organização da distribuição de uniformes e a conferência de quantas peças cada aluno já recebeu.

Esta entrega possui dois pilares:

1. **Aba Uniformes no cadastro de usuário** — disponível apenas para usuários do tipo Aluno, depois de Identificação, Condições de Saúde e Endereço, para registrar o tamanho padrão de Camisa e de Calça do aluno. Os campos são opcionais e internos: não fazem parte do Censo Escolar.
2. **Tela "Entrega de Uniformes" em Gestão Acadêmica** — permite localizar os alunos por unidade escolar, ano letivo, turma e, opcionalmente, aluno; visualizar o acumulado de peças entregues por grupo (Camisa e Calça); registrar novas entregas; consultar o histórico; e editar ou excluir entregas conforme a permissão do perfil do operador.

O controle é de **entrega**: cada registro soma peças ao aluno e nunca sobrescreve registros anteriores. As entregas são isoladas por ano letivo. Não há controle de estoque, financeiro ou cobrança nesta feature.

## Clarifications

### Session 2026-12-14

- Sem dúvidas abertas: as lacunas da descrição foram resolvidas por padrões do sistema e documentadas em **Assumptions**.

## Product Experience Principles Applied *(mandatory)*

### Applied Principles

- **PE-101** — Cada tela/aba possui um objetivo claro: a aba cadastra os tamanhos padrão do aluno; a tela de entrega registra e consulta entregas de uniformes.
- **PE-102** — O propósito fica evidente pelo nome da aba "Uniformes" e pelo título/descrição "Entrega de Uniformes", com organização filtros → alunos.
- **PE-103** — Na tela de entrega, "Registrar entrega" é a ação principal do item expandido; editar e excluir permanecem subordinadas no histórico.
- **PE-201** — Os totais acumulados de Camisa e Calça e o nome do aluno são a informação principal do item recolhido; o formulário e o histórico são detalhamentos.
- **PE-202** — Filtros aparecem antes da lista e os totais de cada aluno ficam visíveis sem expandir o item.
- **PE-203** — Totais por grupo recebem peso visual que permite compará-los rapidamente; ações destrutivas não competem com "Registrar entrega".
- **PE-204** — Camisa, Calça, Histórico de entregas e ações de registro são agrupados dentro do item do aluno; os dois tamanhos ficam agrupados na aba Uniformes.
- **PE-205** — O formulário de registro, o histórico e as ações de edição/exclusão usam divulgação progressiva dentro do item da sanfona.
- **PE-301** — A tela segue o padrão de acompanhamento/listagem da tela de Alunos Matriculados: filtros no topo e card com os alunos.
- **PE-302** — A tela permite localizar o aluno e, ao expandi-lo, registrar e consultar entregas daquele aluno.
- **PE-304** — A aba Uniformes integra o layout de Cadastro/Edição do usuário, com campos agrupados e opcionais.
- **PE-401** — A exclusão de uma entrega exige confirmação explícita antes de remover o registro.
- **PE-402** — Erros de validação e de permissão explicam o que aconteceu e como resolver (ex.: "Informe ao menos uma peça em Camisa ou Calça.").
- **PE-403** — Após registrar, editar ou excluir uma entrega, o operador recebe feedback imediato e os totais são atualizados na tela.
- **PE-404** — Enquanto os alunos e entregas são carregados ou salvos, a interface comunica que a operação está em andamento.
- **PE-501** — Estados vazios orientam o próximo passo: superadmin sem unidade selecionada, turma sem alunos, aluno sem entregas no ano letivo, filtro de aluno sem resultado.
- **PE-502** — Turma sem alunos, aluno sem entregas e busca de aluno sem resultado são estados distintos.
- **PE-601** — Aba e tela de entrega permanecem utilizáveis em todos os tamanhos de dispositivo, inclusive registrar entrega e abrir o histórico.
- **PE-602** — Nenhuma tela exige rolagem horizontal; em telas pequenas, itens e histórico se adaptam à largura disponível.
- **PE-603** — Pills de tamanho, itens da sanfona, campos de quantidade e botões mantêm área de toque adequada no celular.
- **PE-604** — No celular, nome do aluno, totais por grupo e ação de expandir continuam visíveis e prioritários.
- **PE-701** — O fluxo da entrega tem começo e fim claros: escolher ano letivo e turma → (opcional) filtrar aluno → expandir aluno → preencher quantidades/tamanhos → registrar entrega.
- **PE-703** — O operador sempre sabe em qual unidade, ano letivo, turma e aluno está atuando.
- **PE-704** — Ano letivo pré-selecionado e turma obrigatória reduzem escolhas; a lista só aparece com contexto suficiente.
- **PE-901** — Totais, tamanhos selecionados e estados não dependem exclusivamente de cor; usam texto, rótulo e estado selecionado.
- **PE-902** — Pills, sanfona, histórico, combobox e botões são operáveis por teclado, com foco visível.
- **PE-904** — A seleção de tamanho, o aluno escolhido e o estado expandido/recolhido são comunicados claramente.
- **PE-905** — Mensagens usam a linguagem do domínio: "Entrega registrada com sucesso.", "Nenhuma entrega registrada neste ano letivo.", "Selecione a unidade escolar".

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Aba Uniformes no cadastro do aluno (Priority: P1)

Um profissional cadastra ou edita um usuário e marca o tipo Aluno. Depois das abas Identificação, Condições de Saúde e Endereço, aparece a aba Uniformes, com os grupos Camisa e Calça em pills de seleção única. O profissional escolhe o tamanho de Camisa e/ou Calça (ou deixa em branco), salva o cadastro e, ao reabrir o aluno, os tamanhos escolhidos permanecem selecionados. Se o tipo Aluno for removido, a aba deixa de aparecer; se voltar a ser Aluno, os tamanhos salvos são exibidos novamente. As mudanças de tamanho ficam registradas na auditoria, e os tamanhos não aparecem em nenhuma exportação ou tela do Censo Escolar.

**Why this priority**: É a base de dados que alimenta a tela de entrega e o tamanho padrão do aluno. Entrega valor sozinha ao cadastrar os tamanhos dos alunos.

**Independent Test**: Editar um aluno, preencher os dois tamanhos, salvar, recarregar o cadastro e conferir os valores; repetir em um usuário que não é Aluno e confirmar que a aba não existe; consultar a auditoria e as exportações do Censo.

**Acceptance Scenarios**:

1. **Given** o cadastro de um usuário, **When** o Tipo do Usuário inclui Aluno, **Then** a aba Uniformes aparece imediatamente após a aba Endereço (ordem: Identificação, Condições de Saúde, Endereço, Uniformes).
2. **Given** um usuário sem o tipo Aluno, **When** o cadastro é exibido, **Then** a aba Uniformes não aparece.
3. **Given** a aba Uniformes aberta, **Then** são exibidos os grupos Camisa e Calça, cada um com pills clicáveis de seleção única.
4. **Given** o grupo Camisa, **Then** as opções são exatamente: 2, 4, 6, 7, 10, 12, 14, PP, P, M, G, GG, EXG, 3G.
5. **Given** o grupo Calça, **Then** as opções são exatamente: 2, 4, 6, 8, 10, 12, 14, 16, 34, 36, 38, 40, 42, 44, 46, 48.
6. **Given** um grupo com uma opção selecionada, **When** o operador seleciona outra opção, **Then** apenas a nova opção fica selecionada.
7. **Given** uma opção selecionada, **When** o operador clica novamente nela, **Then** o tamanho do grupo é desmarcado, pois o campo é opcional.
8. **Given** os tamanhos preenchidos, **When** o cadastro é salvo e reaberto, **Then** os tamanhos permanecem selecionados e passam a ser o tamanho padrão do aluno.
9. **Given** que os tamanhos foram alterados, **When** o cadastro é salvo, **Then** a auditoria registra o profissional, a data/hora e os valores anterior e novo de cada grupo alterado.
10. **Given** um aluno com tamanhos cadastrados, **When** o Censo Escolar é gerado ou exportado, **Then** nenhum tamanho de uniforme aparece nos dados do Censo.
11. **Given** um aluno com tamanhos preenchidos, **When** o tipo Aluno é removido e o cadastro salvo, **Then** a aba deixa de aparecer; se Aluno for marcado novamente, os tamanhos continuam preenchidos.
12. **Given** o cadastro novo de um aluno, **When** a aba Uniformes é aberta, **Then** nenhum tamanho está selecionado e o cadastro pode ser salvo normalmente sem preencher uniformes.

---

### User Story 2 - Tela Entrega de Uniformes: filtrar, visualizar totais e registrar entrega (Priority: P1)

A secretaria abre **Gestão Acadêmica > Entrega de Uniformes**. O ano letivo ativo já está selecionado. Ela escolhe a turma (e, se quiser, um aluno específico) e vê a lista de alunos em itens de sanfona, cada um mostrando os totais já entregues de Camisa e Calça naquele ano letivo. Ao expandir um aluno (apenas um por vez), aparecem os grupos Camisa e Calça com Tamanho e Quantidade preenchidos/padronizados, o histórico expansível e o botão "Registrar entrega" ao final. Ela informa as quantidades, ajusta o tamanho se necessário, e registra a entrega. Um novo registro é criado, somado ao total, o cadastro do aluno é atualizado com o tamanho usado e o formulário volta ao estado inicial para a próxima entrega.

**Why this priority**: É o núcleo operacional da distribuição de uniformes — localizar alunos e registrar entregas sem perder o histórico.

**Independent Test**: Em uma turma com alunos e um aluno com tamanho cadastrado, abrir a tela, registrar uma entrega de 2 camisas e 1 calça, conferir o total no item recolhido, reabrir o histórico e confirmar o registro com profissional/data/hora; conferir o tamanho atualizado no cadastro do aluno e a auditoria.

**Acceptance Scenarios**:

1. **Given** o módulo Gestão Acadêmica, **When** um operador com permissão abre "Entrega de Uniformes", **Then** vê a tela no padrão de Alunos Matriculados, com card de Filtros e card de Alunos.
2. **Given** a tela recém-aberta, **When** existe ano letivo ativo na unidade, **Then** o Ano Letivo já vem selecionado com o ativo e a lista de alunos não é exibida até que uma Turma seja escolhida.
3. **Given** o operador é Superadmin, **Then** vê o filtro Unidade Escolar; **Given** o operador é de uma escola, **Then** o filtro Unidade Escolar não aparece e a unidade é fixa à do operador.
4. **Given** o ano letivo selecionado, **When** as turmas são carregadas, **Then** são exibidas somente turmas da unidade escolar e do ano letivo selecionados.
5. **Given** ano letivo e turma preenchidos e nenhum aluno selecionado, **Then** a lista exibe todos os alunos da turma, cada um em um item de sanfona recolhido com o nome e os totais acumulados de Camisa e Calça no ano letivo.
6. **Given** o filtro Aluno, **When** o operador digita parte do nome, **Then** o combobox sugere apenas alunos da turma selecionada; selecionar um aluno exibe somente o item dele.
7. **Given** um aluno com entregas anteriores no ano letivo, **When** o item recolhido é exibido, **Then** mostra o total acumulado de peças por grupo (Camisa e Calça), somando todos os registros daquele ano, independentemente dos tamanhos usados.
8. **Given** um aluno sem entregas no ano letivo, **When** o item é exibido, **Then** os totais de Camisa e Calça aparecem como zero.
9. **Given** a lista de alunos, **When** o operador expande um item, **Then** apenas esse item fica expandido e qualquer outro anteriormente aberto é recolhido.
10. **Given** um aluno expandido, **Then** são exibidos o grupo Camisa (Tamanho e Quantidade), o grupo Calça (Tamanho e Quantidade), a seção expansível "Histórico de entregas" e o botão "Registrar entrega" ao final.
11. **Given** um aluno com tamanho de Camisa ou Calça cadastrado, **When** o item é expandido, **Then** o respectivo tamanho vem pré-preenchido com o cadastro do aluno; para grupo sem tamanho cadastrado, nenhum tamanho vem selecionado.
12. **Given** o formulário de entrega, **When** o operador altera o tamanho de um grupo, **Then** o tamanho padrão do aluno é atualizado automaticamente no cadastro, a alteração é auditada e permanece salva para futuras entregas.
13. **Given** um aluno sem tamanho cadastrado, **When** o operador seleciona um tamanho e registra a entrega, **Then** o tamanho escolhido fica salvo no cadastro do aluno e é pré-preenchido nas próximas entregas e na aba Uniformes.
14. **Given** o formulário preenchido com quantidade maior que zero apenas em Camisa, **When** o operador clica em "Registrar entrega", **Then** um novo registro é criado com as quantidades e tamanhos usados, o profissional, a data e a hora, e o total do aluno é recalculado somando o novo registro aos anteriores.
15. **Given** o formulário preenchido com quantidade maior que zero apenas em Calça, **Then** o registro é aceito da mesma forma, mesmo com Camisa zerada.
16. **Given** as duas quantidades zeradas, **When** o operador tenta registrar, **Then** o sistema bloqueia o registro e informa "Informe ao menos uma peça em Camisa ou Calça."
17. **Given** um grupo com quantidade maior que zero e sem tamanho selecionado, **When** o operador tenta registrar, **Then** o sistema bloqueia o registro e informa que o tamanho do grupo é obrigatório.
18. **Given** uma entrega registrada com sucesso, **Then** o novo registro aparece no histórico, o total no item recolhido é atualizado, as quantidades voltam a zero e os tamanhos voltam a refletir o padrão atual do aluno, com feedback "Entrega registrada com sucesso."
19. **Given** um ano letivo com registro de entrega, **When** o operador troca o ano letivo no filtro, **Then** são exibidos somente os totais e históricos daquele ano; o registro do ano anterior permanece preservado.
20. **Given** a tela em um celular pequeno, **When** o operador filtra, expande aluno, preenche e registra uma entrega, **Then** todas as etapas são executáveis sem rolagem horizontal.

---

### User Story 3 - Histórico expansível, edição e exclusão com permissão e auditoria (Priority: P2)

Dentro do item expandido de um aluno, o operador abre o "Histórico de entregas" e vê cada entrega do ano letivo com data, hora, profissional, quantidades e tamanhos de Camisa e Calça. Se o perfil do operador permitir, ele pode editar ou excluir uma entrega. A edição reaproveita o formulário, aplica as mesmas validações e recalcula o total. A exclusão pede confirmação. Sem a permissão, as ações de editar e excluir não aparecem. Toda edição e exclusão gera auditoria com valor anterior, valor novo, profissional e data/hora.

**Why this priority**: Garante correção de lançamentos e rastreabilidade, sem comprometer o fluxo principal de registro.

**Independent Test**: Com um operador que possui permissão de editar/excluir, editar a quantidade de uma entrega e conferir o total recalculado e a auditoria; excluir outra entrega, confirmar e conferir o total; repetir com um operador sem essas permissões e confirmar que as ações não aparecem e são recusadas se tentadas diretamente.

**Acceptance Scenarios**:

1. **Given** um aluno com entregas no ano letivo, **When** o histórico é expandido, **Then** cada registro é listado com data, hora, profissional que registrou, quantidade de Camisa e tamanho usado, quantidade de Calça e tamanho usado, em ordem do mais recente para o mais antigo.
2. **Given** um aluno sem entregas no ano letivo, **When** o histórico é expandido, **Then** exibe um estado vazio com "Nenhuma entrega registrada neste ano letivo." e não uma lista vazia.
3. **Given** o histórico de um aluno, **When** exibido, **Then** a seção do histórico pode ser expandida e recolhida independentemente dos demais itens da sanfona, mantendo apenas um aluno expandido por vez.
4. **Given** um operador com permissão de edição, **When** o histórico é exibido, **Then** cada registro apresenta a ação Editar.
5. **Given** um operador com permissão de exclusão, **When** o histórico é exibido, **Then** cada registro apresenta a ação Excluir.
6. **Given** um operador sem permissão de edição, **Then** a ação Editar não aparece; **Given** um operador sem permissão de exclusão, **Then** a ação Excluir não aparece.
7. **Given** a edição de uma entrega, **When** o operador confirma com valores válidos, **Then** o registro é atualizado, o total acumulado do aluno é recalculado, os demais registros não são alterados e a auditoria registra valor anterior, valor novo, profissional e data/hora.
8. **Given** a edição de uma entrega, **When** o operador zera as duas quantidades ou deixa um grupo com quantidade positiva sem tamanho, **Then** a alteração é bloqueada com a mesma validação do registro.
9. **Given** a edição de uma entrega com alteração de tamanho, **Then** o tamanho padrão do aluno no cadastro é atualizado automaticamente e a alteração de cadastro também é auditada.
10. **Given** uma entrega existente, **When** o operador exclui e confirma a exclusão, **Then** o registro é removido, o total acumulado do aluno é recalculado, os demais registros permanecem e a auditoria registra os valores anteriores, o profissional e a data/hora.
11. **Given** o pedido de exclusão, **When** o diálogo de confirmação é exibido, **Then** o operador pode cancelar sem alterar o registro; a exclusão só ocorre após confirmação explícita.
12. **Given** um operador sem permissão de editar ou excluir, **When** tenta executar a ação por qualquer meio, **Then** o sistema recusa a operação e nenhum registro é alterado.
13. **Given** um operador de uma escola, **When** tenta consultar ou alterar dados de outra unidade, **Then** a operação é negada e nenhum dado é exposto.

---

### User Story 4 - Responsividade e acessibilidade das duas telas (Priority: P3)

Em celulares pequenos, tablets e desktops, a aba Uniformes e a tela Entrega de Uniformes permanecem completas: as pills quebram linha sem cortar opções, a sanfona e o histórico se adaptam à largura, os botões continuam acessíveis e nenhuma informação ou ação se perde. O histórico usa cartões em telas pequenas para evitar rolagem horizontal.

**Why this priority**: A distribuição de uniformes pode ocorrer com celular ou tablet na secretaria/escola; perder campos ou ações em telas pequenas inviabiliza o uso.

**Independent Test**: Percorrer os dois fluxos em larguras de 320px, 375px, 768px e 1366px, confirmando ausência de rolagem horizontal, acesso a todas as opções de tamanho, expansão da sanfona/histórico e ações de registrar/editar/excluir.

**Acceptance Scenarios**:

1. **Given** a aba Uniformes em 320px de largura, **Then** todas as pills de Camisa e Calça são alcançáveis por quebra de linha, sem rolagem horizontal na página.
2. **Given** a tela Entrega de Uniformes em 320px, **Then** filtros, itens da sanfona, formulário, histórico e botões se organizam em uma coluna, sem rolagem horizontal.
3. **Given** o histórico em telas pequenas, **Then** cada entrega é apresentada em cartão com data/hora, profissional, quantidades e tamanhos legíveis, e ações acessíveis.
4. **Given** a sanfona em tela pequena, **When** o item é recolhido, **Then** o nome do aluno e os totais de Camisa e Calça continuam visíveis.
5. **Given** qualquer tela, **Then** pills, itens da sanfona, campos de quantidade e botões possuem área de toque adequada no celular.
6. **Given** navegação por teclado, **Then** é possível percorrer as pills, expandir/recolher a sanfona e o histórico, preencher quantidades e acionar os botões, com foco visível.
7. **Given** um leitor de tela, **Then** o estado selecionado das pills e o estado expandido/recolhido da sanfona e do histórico são comunicados.

---

### Edge Cases

- **Usuário com múltiplos tipos**: a aba Uniformes aparece se o tipo Aluno estiver entre os tipos marcados; permanece oculta se Aluno não estiver.
- **Remoção do tipo Aluno**: a aba some; os tamanhos previamente salvos são preservados e reaparecem se Aluno for marcado novamente.
- **Cadastro de aluno sem tamanhos**: permitido; na entrega os tamanhos ficam vazios e são definidos ao selecionar/registrar.
- **Desmarcar um tamanho na aba**: permitido; o aluno volta a não ter tamanho padrão para aquele grupo. A mudança é auditada.
- **Alteração de tamanho na entrega sem registrar**: o tamanho padrão do aluno é atualizado automaticamente ao ser selecionado/alterado; se o operador sair sem registrar a entrega, o novo tamanho padrão permanece e a mudança consta na auditoria.
- **Registro com quantidade negativa, decimal ou não numérica**: bloqueado; apenas inteiros maiores ou iguais a zero são aceitos.
- **Registro com quantidade positiva em grupo sem tamanho**: bloqueado com mensagem indicando o grupo e o tamanho obrigatório.
- **Registro com o grupo zerado e tamanho selecionado**: o tamanho não faz parte da quantidade entregue; apenas grupos com quantidade positiva compõem o registro, mas o tamanho selecionado continua atualizando o padrão do aluno.
- **Edição que altera apenas tamanho**: o registro é atualizado, o cadastro do aluno também, e ambos os eventos são auditados.
- **Exclusão de registro com tamanho distinto do padrão atual**: a exclusão não reverte o tamanho padrão do aluno; apenas remove o registro e recalcula totais.
- **Entrega no ano letivo anterior**: não aparece nem soma nos totais do ano letivo atual; permanece preservada no ano de origem.
- **Tamanho padrão do aluno alterado em um ano**: vale para o aluno em qualquer ano letivo, pois o tamanho padrão não é anual; as entregas é que são anuais.
- **Superadmin sem unidade selecionada**: a tela orienta a seleção da unidade ("Selecione a unidade escolar") e não carrega turmas nem alunos.
- **Ano letivo sem registro ativo**: nenhum ano vem pré-selecionado; o operador deve escolher um ano letivo; a lista não aparece sem ano e turma.
- **Turma sem alunos no ano letivo**: estado vazio informa que a turma não possui alunos; não há itens de sanfona.
- **Filtro de aluno sem correspondência**: estado vazio distinto de "turma sem alunos" e de "nenhuma entrega registrada", com opção de limpar o filtro.
- **Aluno transferido ou desistente com matrícula na turma/ano letivo**: permanece listado na turma e seus registros continuam consultáveis/registráveis conforme a matrícula existente na turma.
- **Aluno com mais de um vínculo no ano**: aparece uma única vez em cada turma consultada, não duplicado no mesmo item.
- **Troca de turma**: se o aluno selecionado não pertence à nova turma, o filtro Aluno é limpo e a lista mostra os alunos da nova turma.
- **Ano letivo alterado**: turma e aluno incompatíveis são limpos e a lista só reaparece com nova turma selecionada.
- **Operação simultânea de dois operadores no mesmo aluno**: cada registro é uma linha nova; totais refletem o conjunto de registros após recarregar a lista.
- **Permissão revogada durante a sessão**: a próxima carga ou ação exibe acesso negado, sem expor dados nem alterar registros.
- **Tentativa de enviar tamanho fora das opções oficiais**: recusada pelo sistema.
- **Censo Escolar**: geração, pré-visualização e exportação permanecem idênticas com ou sem tamanhos de uniforme cadastrados.

## Requirements *(mandatory)*

### Functional Requirements

#### Aba Uniformes no cadastro do aluno

- **FR-001**: O cadastro de usuário MUST exibir a aba "Uniformes" somente quando o Tipo do Usuário incluir Aluno.
- **FR-002**: A aba "Uniformes" MUST aparecer imediatamente após a aba "Endereço", na ordem Identificação, Condições de Saúde, Endereço, Uniformes (para alunos).
- **FR-003**: A aba MUST conter o grupo Camisa com pills clicáveis de seleção única, nas opções exatas: 2, 4, 6, 7, 10, 12, 14, PP, P, M, G, GG, EXG, 3G.
- **FR-004**: A aba MUST conter o grupo Calça com pills clicáveis de seleção única, nas opções exatas: 2, 4, 6, 8, 10, 12, 14, 16, 34, 36, 38, 40, 42, 44, 46, 48.
- **FR-005**: Selecionar uma opção de um grupo MUST substituir a seleção anterior daquele grupo; clicar novamente na opção selecionada MUST desmarcá-la (campo opcional).
- **FR-006**: Os dois grupos MUST ser opcionais; o cadastro MUST poder ser salvo com nenhum, um ou os dois tamanhos preenchidos.
- **FR-007**: Os tamanhos salvos MUST persistir no cadastro do aluno e passar a ser o tamanho padrão de Camisa e/ou Calça do aluno.
- **FR-008**: Toda alteração de tamanho de uniforme no cadastro MUST gerar registro de auditoria contendo o aluno, o grupo alterado, o valor anterior, o valor novo, o profissional e a data/hora.
- **FR-009**: O sistema MUST recusar valores de tamanho que não pertençam às listas oficiais de Camisa ou Calça.
- **FR-010**: Os tamanhos de uniforme MUST ser de uso interno: MUST NOT aparecer no Censo Escolar (Registro 00, Situação Final, pré-visualizações e exportações) nem alterar qualquer dado do Censo.
- **FR-011**: Ao remover o tipo Aluno, a aba MUST ficar oculta e os tamanhos MUST ser preservados no cadastro; ao marcar Aluno novamente, os tamanhos salvos MUST ser exibidos.

#### Localização, acesso e permissões

- **FR-012**: O sistema MUST oferecer a tela "Entrega de Uniformes" no módulo Gestão Acadêmica, no item de menu correspondente, com permissão própria configurável em Perfis e Permissões.
- **FR-013**: A tela MUST ser acessível apenas a operadores com permissão de visualização do recurso "Entrega de Uniformes"; sem permissão, MUST exibir acesso negado sem expor dados.
- **FR-014**: O operador de escola MUST ver e alterar somente dados da própria unidade escolar; o Superadmin MUST poder selecionar e operar qualquer unidade escolar.
- **FR-015**: Registrar uma entrega MUST exigir permissão de criação do recurso; editar MUST exigir permissão de edição; excluir MUST exigir permissão de exclusão. Sem a permissão correspondente, a ação MUST NOT aparecer e MUST ser recusada pelo sistema se tentada por qualquer outra via.
- **FR-016**: Consultas da tela MUST NOT gerar auditoria; apenas registros, edições, exclusões e alterações de tamanho padrão geram auditoria.

#### Filtros e contexto

- **FR-017**: O card de Filtros MUST conter: Unidade Escolar (visível somente para Superadmin), Ano Letivo (obrigatório), Turma (obrigatória) e Aluno (opcional, combobox).
- **FR-018**: O Ano Letivo MUST vir pré-selecionado com o ano letivo ativo da unidade escolar, quando existir.
- **FR-019**: O filtro Turma MUST listar somente turmas da unidade escolar e do ano letivo selecionados; no caso do Superadmin, apenas após haver unidade selecionada.
- **FR-020**: O filtro Aluno MUST ser um combobox que permite digitar parte do nome e escolher na lista, exibindo somente alunos da turma selecionada; a seleção MUST ser única e poder ser limpa.
- **FR-021**: A lista de alunos MUST NOT ser exibida enquanto Ano Letivo e Turma não estiverem preenchidos.
- **FR-022**: Sem aluno selecionado, a tela MUST exibir todos os alunos da turma; com aluno selecionado, MUST exibir apenas o item daquele aluno.
- **FR-023**: Ao trocar a turma, se o aluno selecionado não pertence à nova turma, o filtro Aluno MUST ser limpo; ao trocar o ano letivo, os filtros Turma e Aluno MUST ser limpos até nova seleção de turma.
- **FR-024**: A lista de alunos MUST incluir os alunos com matrícula na turma e ano letivo selecionados, sem duplicar um mesmo aluno no mesmo item, inclusive os que tiveram transferência ou desistência registrada.
- **FR-025**: O Superadmin sem unidade escolar selecionada MUST ser orientado a selecionar a unidade, sem carregar turmas ou alunos de qualquer escola.

#### Card de Alunos, sanfona e totais

- **FR-026**: O card de Alunos MUST apresentar cada aluno em um item de sanfona.
- **FR-027**: Apenas um item de aluno MUST permanecer expandido por vez; ao expandir outro, o anterior MUST ser recolhido.
- **FR-028**: Antes de expandir, cada item MUST exibir o nome do aluno e o total acumulado de peças entregues por grupo (Camisa e Calça) no ano letivo selecionado, somando as quantidades de todos os registros do aluno naquele ano.
- **FR-029**: O total de cada grupo MUST ser exibido mesmo quando zero e MUST ser recalculado após registrar, editar ou excluir qualquer entrega.
- **FR-030**: Ao expandir um aluno, MUST ser exibidos os grupos Camisa (Tamanho e Quantidade) e Calça (Tamanho e Quantidade), a seção expansível "Histórico de entregas" e o botão "Registrar entrega" ao final do item.
- **FR-031**: Os tamanhos no formulário de entrega MUST usar as mesmas opções oficiais e seleção única da aba Uniformes, e vir pré-preenchidos com o tamanho padrão atual do aluno, se existir.

#### Registro de entrega

- **FR-032**: A quantidade de cada grupo MUST aceitar somente números inteiros maiores ou iguais a zero.
- **FR-033**: O registro de entrega MUST exigir ao menos uma peça, ou seja, quantidade maior que zero em Camisa ou em Calça; com ambas zeradas, MUST ser bloqueado com mensagem clara.
- **FR-034**: Para qualquer grupo com quantidade maior que zero, o respectivo tamanho MUST ser obrigatório; sem tamanho, o registro MUST ser bloqueado com mensagem indicando o grupo pendente.
- **FR-035**: Cada acionamento de "Registrar entrega" válido MUST criar um novo registro, sem sobrescrever nem alterar registros anteriores.
- **FR-036**: O registro MUST gravar o aluno, a unidade escolar, o ano letivo selecionado, as quantidades e tamanhos de Camisa e Calça, o profissional que registrou e a data e hora do registro.
- **FR-037**: Os registros MUST ser separados por ano letivo; totais e histórico de um ano MUST NOT incluir nem afetar registros de outro ano.
- **FR-038**: Ao selecionar ou alterar um tamanho no formulário de entrega, o tamanho padrão do aluno MUST ser atualizado automaticamente no cadastro, sem exigir ação adicional de salvar, e essa alteração MUST ser auditada.
- **FR-039**: Se o aluno não possuir tamanho padrão cadastrado, ao selecionar um tamanho e finalizar o registro da entrega, o sistema MUST atribuir o tamanho selecionado ao cadastro do aluno, mantendo-o salvo para futuras entregas e visível na aba Uniformes.
- **FR-040**: Após registrar com sucesso, o formulário MUST limpar as quantidades (zerar), restaurar os tamanhos para o padrão atual do aluno, atualizar os totais/histórico e exibir feedback de sucesso.
- **FR-041**: O registro de entrega MUST gerar auditoria contendo o aluno, a unidade escolar, o ano letivo, os valores registrados, o profissional e a data/hora.

#### Histórico, edição e exclusão

- **FR-042**: O "Histórico de entregas" MUST ser uma seção expansível dentro do item expandido do aluno, listando os registros do ano letivo selecionado em ordem do mais recente para o mais antigo.
- **FR-043**: Cada registro do histórico MUST exibir data, hora, profissional que registrou, quantidade e tamanho de Camisa (quando houver peças) e quantidade e tamanho de Calça (quando houver peças).
- **FR-044**: Sem registros no ano letivo, o histórico MUST exibir estado vazio informando que não há entregas registradas naquele ano letivo.
- **FR-045**: A edição MUST permitir alterar quantidades e tamanhos de um registro existente, reutilizando as mesmas validações do registro (inteiros ≥ 0, ao menos uma peça, tamanho obrigatório para grupo com quantidade positiva).
- **FR-046**: Ao editar uma entrega, o registro MUST ser atualizado sem afetar os demais, os totais do aluno MUST ser recalculados e a auditoria MUST registrar o valor anterior, o valor novo, o profissional que editou e a data/hora.
- **FR-047**: Se a edição alterar o tamanho de um grupo, o tamanho padrão do aluno MUST ser atualizado automaticamente no cadastro e auditado.
- **FR-048**: A exclusão MUST exigir confirmação explícita em diálogo destrutivo, remover apenas o registro selecionado, recalcular os totais e gerar auditoria com os valores anteriores, o profissional e a data/hora.
- **FR-049**: As ações de editar e excluir MUST aparecer no histórico somente para operadores com as respectivas permissões e MUST ser validadas pelo sistema no momento da execução.
- **FR-050**: A edição e a exclusão MUST gerar auditoria com profissional, data/hora, valor anterior e valor novo (na exclusão, os valores removidos), identificando o aluno, o ano letivo e o registro.

#### Responsividade, acessibilidade e estados

- **FR-051**: A aba Uniformes e a tela Entrega de Uniformes MUST funcionar em todos os tamanhos de dispositivo, de celulares pequenos a telas maiores, sem rolagem horizontal e sem perda de campos, ações ou informações.
- **FR-052**: As pills de tamanho MUST quebrar linha e permanecer todas acessíveis em telas pequenas; a sanfona, o histórico, o formulário e os botões MUST se adaptar à largura disponível.
- **FR-053**: Em telas pequenas, o histórico MUST apresentar cada entrega em formato de cartão, com ações acessíveis, sem rolagem horizontal.
- **FR-054**: Pills, itens da sanfona, campos de quantidade e botões MUST ter área de toque adequada em dispositivos móveis.
- **FR-055**: Os controles MUST ser operáveis por teclado com foco visível, e os estados selecionado/expandido/recolhido MUST ser comunicados a tecnologias assistivas.
- **FR-056**: A tela MUST usar os estados oficiais do sistema para carregamento, erro, permissão negada e vazios, com mensagens que indiquem o próximo passo e distingam turma sem alunos, aluno sem entregas e filtro sem resultado.

### Key Entities

- **Tamanho padrão de uniforme do aluno**: tamanho de Camisa e tamanho de Calça associados ao usuário do tipo Aluno; opcionais; não anuais; usados como padrão nas entregas.
- **Entrega de uniforme**: registro imutável de uma entrega pontual, vinculado a aluno, unidade escolar e ano letivo, contendo quantidade e tamanho de Camisa, quantidade e tamanho de Calça, profissional responsável e data/hora do registro; pode ser editado ou excluído conforme permissão.
- **Item de aluno na sanfona**: agrupamento visual de um aluno na turma/ano, com total acumulado por grupo e formulário/histórico expansíveis.
- **Permissões de Entrega de Uniformes**: permissão do módulo Gestão Acadêmica com ações de visualizar, criar, editar e excluir.
- **Registro de auditoria**: evento gerado por alterações de tamanho padrão e por registro, edição ou exclusão de entregas.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% dos usuários com o tipo Aluno exibem a aba Uniformes na quarta posição (após Endereço), e 0% dos usuários sem o tipo Aluno a exibem.
- **SC-002**: 100% dos tamanhos salvos na aba são reabertos corretamente e ficam disponíveis como padrão na tela de entrega.
- **SC-003**: 0 campos de uniforme aparecem em qualquer saída do Censo Escolar (Registro 00, Situação Final, pré-visualizações e exportações) antes ou depois do cadastro dos tamanhos.
- **SC-004**: Um operador consegue localizar um aluno e registrar uma entrega em menos de 1 minuto após a tela carregada, mantendo o padrão de uso das telas do sistema.
- **SC-005**: 100% dos registros de entrega criados preservam os anteriores e os totais acumulados exibidos são iguais à soma das quantidades de todos os registros do aluno no ano letivo após qualquer criação, edição ou exclusão.
- **SC-006**: 100% das tentativas de registrar sem nenhuma peça ou com grupo de quantidade positiva sem tamanho são bloqueadas com mensagem compreensível.
- **SC-007**: 100% das alterações de tamanho, registros, edições e exclusões geram auditoria com profissional, data/hora e valores anterior/novo, e as entradas ficam consultáveis na tela de Auditoria.
- **SC-008**: 100% dos operadores sem permissão de edição/exclusão não visualizam essas ações, e 100% das tentativas diretas de executá-las são recusadas sem alterar dados.
- **SC-009**: As duas telas são utilizáveis em larguras de 320px a 1366px sem rolagem horizontal e sem ocultar campos, opções de tamanho ou ações.
- **SC-010**: 100% das entregas registradas em um ano letivo permanecem isoladas: alternar o filtro de ano exibe somente os registros e totais do ano selecionado.

## Assumptions

- O "Tipo do Usuário" é o campo de perfis da pessoa no cadastro de usuários, que admite múltiplos tipos; a aba Uniformes é exibida quando Aluno está entre os tipos marcados.
- O cadastro do usuário continua sendo salvo pela ação existente de salvar pessoa; os tamanhos de uniforme viajam nesse salvamento e são auditados quando alterados.
- Clicar novamente na pill selecionada desmarca o tamanho, permitindo deixar o campo vazio novamente.
- O tamanho padrão do aluno é único por aluno e não varia por ano letivo; o isolamento anual se aplica aos registros de entrega.
- A quantidade padrão ao abrir o formulário de um aluno é zero em ambos os grupos; ao registrar, quantidades voltam a zero.
- Um grupo com quantidade zero não compõe o registro mesmo que tenha tamanho selecionado; ainda assim, alterar o tamanho atualiza o padrão do aluno, conforme regra de atualização automática.
- Em edição, o histórico continua exibindo o profissional e a data/hora originais do registro; a auditoria registra o profissional que editou e a data/hora da edição.
- Excluir uma entrega não reverte o tamanho padrão do aluno para um valor anterior.
- A tela de Entrega de Uniformes possui permissão própria no módulo Gestão Acadêmica, com ações de visualizar, criar, editar e excluir, administrada em Perfis e Permissões; o Superadmin tem acesso integral.
- Não fazem parte do escopo: controle de estoque, reserva de peças, cobrança/financeiro, relatórios de compras, exportação de uniformes e exibição no Portal do Responsável.
- Os alunos elegíveis na turma são os que possuem matrícula na turma e ano letivo selecionados, incluindo matrículas encerradas por transferência ou desistência; a lista é única por aluno dentro da turma.
- O ano letivo segue a regra existente do sistema (pré-seleção pelo registro com status ativo); se não houver ano ativo, o operador escolhe manualmente um ano letivo disponível.
- As listas de tamanhos são fixas nesta versão, sem cadastro configurável de tamanhos por escola.
- A responsividade segue os breakpoints e padrões já usados nas telas do sistema, sem introduzir layout ou padrão visual novo.
