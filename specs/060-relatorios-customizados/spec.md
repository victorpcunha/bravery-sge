# Feature Specification: Relatórios Customizados em Documentos

**Feature Branch**: `060-relatorios-customizados`

**Created**: 2026-12-28

**Status**: Draft

**Input**: User description: "A tela de Documentos, na aba de Relatórios, devemos alterar algumas coisas. A mudança será relacionada a como os relatórios podem ser criados/gerados. Atualmente, temos relatórios que são 'fixos', como Relatório de Matrículas, Relatório de Desempenho... Esses tipos de relatórios não serão utilizados. Iremos mudar a forma de como os relatórios podem ser criados e gerados. Os relatórios devem ser 'customizados', de acordo com a lista de Entidades do sistema e seus respectivos campos. Dessa forma, os profissionais das Escolas conseguem gerar o relatório, conforme a necessidade, sem precisar ter um relatório fixo, mesmo que só precise mudar um campo, por exemplo."

## Contexto

Hoje a aba **Relatórios** do módulo Documentos oferece apenas dois relatórios fixos — Relatório de Matrículas e Relatório de Desempenho. Qualquer necessidade diferente (um campo a mais, um filtro, uma ordenação, um agrupamento) exige desenvolvimento novo ou não é atendida.

Esta feature substitui os relatórios fixos por um **construtor de relatórios customizados**: o profissional escolhe uma **entidade** do sistema (o assunto do relatório), monta os filtros, seleciona e ordena as colunas, define ordenação e agrupamento, vê a pré-visualização em tempo real e exporta em PDF aberto em nova guia do navegador. As configurações usadas com frequência podem ser salvas como **preferências da escola**, reutilizáveis por qualquer usuário da mesma unidade escolar.

Esta spec define **comportamento observável, regras de negócio e resultados esperados**. Não define implementação.

## Clarifications

### Session 2026-12-28

- Q: Quais entidades entram no primeiro pacote do construtor? → A: **Pacote essencial** — Alunos Matriculados (linha = matrícula), Turmas, Profissionais (linha = vínculo), Responsáveis (linha = vínculo responsável × aluno), Ocorrências (linha = ocorrência × aluno), Entregas de Uniformes e Mensalidades. Frequência, notas e indicadores ficam para fase futura.
- Q: O que significa o operador "dentro"? → A: O valor do campo **está em uma lista de valores selecionados** (ex.: Situação dentro de [Ativa, Transferida]). "Entre" fica para faixas (datas e números).
- Q: Ao salvar uma preferência já carregada, o que acontece? → A: **Sempre cria uma nova preferência** com o nome informado no modal, sem alterar a preferência carregada. Para atualizar/renomear uma preferência existente, existe ação explícita **Editar** no card de preferências.
- Q: Quais ações o card de preferências oferece? → A: **Usar, Editar (atualizar/renomear) e Excluir**, condicionadas às permissões de criar/editar/excluir do recurso Relatórios.
- Q: As preferências são individuais ou da escola? → A: **Da escola** — qualquer usuário com acesso a Relatórios da mesma unidade escolar vê e usa todas as preferências salvas, independentemente de quem as criou.

## Product Experience Principles Applied *(mandatory)*

### Applied Principles

- **PE-102** — O propósito de cada card e campo fica explícito: a entidade é explicada em linguagem simples com exemplos para quem não é técnico; cada card indica o que faz na montagem do relatório.
- **PE-103** — A ação principal do fluxo é claramente identificável no rodapé fixo: **Exportar PDF**, com **Salvar Preferência** e **Cancelar** como ações secundárias.
- **PE-201** — A ordem dos cards reflete a jornada: preferências e tipo de relatório primeiro; filtros, colunas, ordenação e agrupamento em seguida; pré-visualização depois das escolhas.
- **PE-204** — Os campos selecionáveis são agrupados visualmente pela entidade relacionada (Aluno, Turma, Ano Letivo, Etapa, Escola…), reduzindo a carga cognitiva.
- **PE-401** — Ações destrutivas exigem confirmação explícita: excluir preferência e cancelar o relatório (com texto que deixa claro o que será descartado e o que será preservado).
- **PE-404** — Carregamento e geração comunicam estado: a pré-visualização e o botão de exportação indicam quando estão atualizando/gerando, sem bloquear os demais cards.
- **PE-501** — Sem preferências salvas, o card orienta o próximo passo (selecionar os campos e salvar como preferência). Sem entidade ou sem colunas, a pré-visualização orienta o que falta selecionar.
- **PE-502** — Consulta sem resultados é distinta de "preferências vazias" e informa que nenhum registro corresponde aos filtros aplicados.
- **PE-601 / PE-602 / PE-603** — A montagem do relatório permanece utilizável em telas menores (cards empilham, campos e botões mantêm área de toque adequada), sem perder funcionalidades.
- **PE-905** — Linguagem simples e não técnica nos rótulos, descrições de entidades e mensagens de erro, inclusive na explicação de operadores de filtro.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Montar um relatório customizado e exportar em PDF (Priority: P1)

Um profissional da secretaria ou coordenação abre Documentos › Relatórios, escolhe uma entidade (ex.: Alunos Matriculados), adiciona filtros, marca as colunas desejadas, ordena e agrupa como precisa, acompanha a pré-visualização em tempo real e clica em **Exportar PDF**. O PDF é aberto em uma nova guia do navegador, pronto para ser salvo ou impresso pelo usuário.

**Why this priority**: É o núcleo da feature — substitui os relatórios fixos e entrega o valor principal: gerar qualquer relatório a partir dos dados existentes, sem desenvolvimento.

**Independent Test**: Selecionar uma entidade, uma coluna e exportar o PDF; verificar que uma nova guia abre com o relatório contendo a coluna escolhida, o timbre da escola e a data de emissão.

**Acceptance Scenarios**:

1. **Given** o usuário está em Documentos › Relatórios com uma unidade escolar selecionada, **When** ele escolhe a entidade "Alunos Matriculados", **Then** a descrição em linguagem simples da entidade é exibida e os cards de Filtros, Colunas e Ordenação, Ordenação e Agrupamento e Pré-visualização passam a oferecer os campos dessa entidade.
2. **Given** ao menos uma coluna selecionada e a pré-visualização carregada, **When** o usuário clica em "Exportar PDF", **Then** o sistema gera o PDF com a escola, o título, os filtros aplicados, as colunas na ordem escolhida e os dados formatados, e o abre em uma nova guia do navegador.
3. **Given** o relatório tem linhas, **When** o PDF é gerado, **Then** ele contém o timbre da escola (identidade visual configurada), data de emissão e paginação.
4. **Given** nenhum registro corresponde aos filtros, **When** o PDF é exportado, **Then** o PDF é gerado com a mensagem explícita de que nenhum resultado foi encontrado, mantendo filtros e colunas.
5. **Given** os relatórios fixos de Matrículas e Desempenho existentes, **When** o usuário acessa a aba Relatórios, **Then** eles não são mais oferecidos; apenas o construtor customizado é apresentado.

---

### User Story 2 - Salvar e reutilizar preferências de relatório da escola (Priority: P1)

Depois de montar um relatório útil, o profissional salva a configuração com um nome. Em outro período, ele (ou outro profissional da mesma escola) abre a preferência, ajusta apenas o filtro de período e exporta, sem selecionar todos os campos novamente. A preferência carregada pode ser ajustada à vontade sem alterar a versão salva.

**Why this priority**: Elimina o retrabalho de remontar o mesmo relatório e torna o construtor prático para o dia a dia da escola.

**Independent Test**: Salvar um relatório como preferência, recarregar a aba, usar a preferência, alterar um filtro e exportar; verificar que a preferência original permanece inalterada e o PDF reflete o ajuste pontual.

**Acceptance Scenarios**:

1. **Given** a escola não possui preferências salvas, **When** o usuário abre a aba Relatórios, **Then** o card "Preferências de Relatórios" informa que não há preferências salvas e orienta a selecionar os campos e salvar como preferência.
2. **Given** o relatório está montado, **When** o usuário clica em "Salvar Preferência", **Then** um modal solicita um nome obrigatório e oferece "Salvar Preferência" e "Cancelar"; ao confirmar, a preferência fica disponível no card para qualquer usuário da escola.
3. **Given** existem preferências criadas por usuários diferentes na mesma escola, **When** qualquer usuário com acesso a Relatórios abre a aba, **Then** todas as preferências da escola são listadas com nome, entidade, autor e última atualização.
4. **Given** uma preferência listada, **When** o usuário escolhe "Usar", **Then** entidade, filtros, colunas (na ordem), ordenação e agrupamento são carregados e a pré-visualização é atualizada; alterações posteriores não modificam a preferência salva.
5. **Given** uma preferência carregada e modificada, **When** o usuário clica em "Salvar Preferência" e confirma um novo nome, **Then** uma nova preferência é criada e a original permanece exatamente como estava.
6. **Given** uma preferência já existente, **When** o usuário clica em "Editar", **Then** a configuração é aberta em modo de edição, permitindo alterar filtros, colunas, ordenação, agrupamento e o nome, e o rodapé oferece "Atualizar preferência"; ao confirmar, a preferência original é atualizada.
7. **Given** uma preferência existente, **When** o usuário escolhe "Excluir" e confirma, **Then** apenas a preferência é removida e deixa de aparecer no card.
8. **Given** o usuário tenta salvar com nome vazio ou com nome já usado por outra preferência da mesma escola, **When** confirma, **Then** o sistema impede o salvamento e explica o motivo.

---

### User Story 3 - Filtrar dados com filtros dinâmicos e operadores de comparação (Priority: P1)

O usuário quer, por exemplo, ver as matrículas de todos os anos letivos **diferentes** de 2025 ou as turmas de 2026. Ele adiciona filtros à entidade, escolhe o operador e o valor, e as opções dos filtros relacionados se ajustam ao que já foi filtrado.

**Why this priority**: Sem filtros o relatório retorna dados demais; os filtros dinâmicos são o que torna o relatório útil para o dia a dia.

**Independent Test**: Na entidade Alunos Matriculados, adicionar filtro "Ano Letivo diferente de 2025", verificar que a pré-visualização exclui 2025; adicionar filtro de Turma e confirmar que só lista turmas de anos diferentes de 2025.

**Acceptance Scenarios**:

1. **Given** a entidade escolhida, **When** o usuário clica em "Adicionar filtro", **Then** ele pode escolher um campo, um operador compatível com o tipo do campo e um valor, além de remover o filtro.
2. **Given** vários filtros adicionados, **When** a pré-visualização é gerada, **Then** apenas os registros que atendem a todos os filtros (condição combinada) são exibidos.
3. **Given** a entidade Alunos Matriculados, **When** o usuário aplica filtro de Ano Letivo "diferente de 2025", **Then** o relatório exclui os registros de 2025 e o filtro de Turma lista apenas turmas de anos diferentes de 2025.
4. **Given** um filtro de Ano Letivo igual a "2026", **When** o usuário abre o filtro de Turma, **Then** são listadas apenas turmas de 2026.
5. **Given** um filtro de Turma selecionado, **When** o usuário muda o Ano Letivo para um valor incompatível, **Then** o valor inválido de Turma é limpo e o usuário precisa selecioná-lo novamente.
6. **Given** um campo de texto, **When** o usuário escolhe o operador "contém" e informa parte do nome, **Then** são retornados os registros que contêm o trecho informado.
7. **Given** um campo de data ou número, **When** o usuário escolhe "entre" e informa início e fim, **Then** são retornados os registros com valor dentro do intervalo, inclusive nos limites; intervalo invertido ou valor inválido é rejeitado com mensagem clara.
8. **Given** um campo com opções (ex.: Situação da Matrícula), **When** o usuário escolhe "dentro" e marca várias opções, **Then** são retornados os registros cujo valor está em qualquer uma das opções marcadas.
9. **Given** um campo que aceita valor vazio, **When** o usuário escolhe "está vazio" ou "não está vazio", **Then** o controle de valor não é exigido e o relatório considera, respectivamente, registros sem valor e com valor preenchido.

---

### User Story 4 - Selecionar, ordenar colunas, ordenar e agrupar linhas (Priority: P2)

O usuário escolhe os campos que viram colunas, vê os campos agrupados por entidade relacionada, ajusta a ordem manualmente sem desmarcar nada, define a ordenação e, se quiser, agrupa o resultado por uma coluna.

**Why this priority**: Define exatamente o que aparece no relatório e como os dados são organizados; complementa o núcleo de forma independente.

**Independent Test**: Em Alunos Matriculados, marcar Nome do Aluno, Turma e Situação; reordenar para Turma, Nome do Aluno, Situação; ordenar por Nome crescente; agrupar por Turma; conferir na pré-visualização e no PDF.

**Acceptance Scenarios**:

1. **Given** uma entidade selecionada, **When** o usuário abre "Colunas do relatório", **Then** os campos aparecem agrupados pela entidade relacionada (Aluno, Matrícula, Turma, Ano Letivo, Etapa, Escola…), com marcação múltipla.
2. **Given** campos marcados, **When** o usuário observa o subcard "Ordem das Colunas", **Then** eles aparecem na ordem em que foram selecionados e podem ser reordenados manualmente (subir/descer) e removidos sem desmarcar os demais.
3. **Given** colunas selecionadas, **When** o usuário abre "Ordenar por", **Then** apenas as colunas selecionadas são oferecidas, com escolha entre Crescente e Decrescente.
4. **Given** colunas selecionadas, **When** o usuário abre "Agrupar por", **Then** apenas as colunas selecionadas são oferecidas, além da opção "Nenhum".
5. **Given** uma coluna usada em "Ordenar por" ou "Agrupar por", **When** ela é removida das colunas, **Then** a ordenação/agrupamento correspondente volta ao padrão (nenhum) e a pré-visualização é atualizada.
6. **Given** agrupamento por Turma e ordenação por Nome crescente, **When** a pré-visualização e o PDF são exibidos, **Then** os registros aparecem em blocos por turma, com cabeçalho do grupo e contagem de linhas, ordenados por nome dentro de cada grupo.
7. **Given** colunas reordenadas manualmente, **When** a pré-visualização e o PDF são gerados, **Then** as colunas aparecem na ordem manual, com os rótulos amigáveis correspondentes.

---

### User Story 5 - Cancelar o relatório com clareza sobre o que é descartado (Priority: P2)

O usuário decide abandonar o relatório em construção. O sistema pergunta se ele quer voltar ou cancelar de fato, deixando explícito que cancelar limpa os campos; se havia uma preferência salva carregada, ela continua salva.

**Why this priority**: Evita perda acidental de trabalho e evita que o usuário pense que cancelar apaga uma preferência da escola.

**Independent Test**: Montar um relatório novo, clicar em Cancelar, escolher Voltar (modal fecha, campos permanecem) e depois Cancelar (campos são limpos). Repetir usando uma preferência salva e confirmar que ela continua no card.

**Acceptance Scenarios**:

1. **Given** o usuário está montando um relatório, **When** clica em "Cancelar", **Then** um modal de confirmação apresenta "Voltar" e "Cancelar" com mensagem explícita sobre o que cada escolha faz.
2. **Given** o modal de cancelamento aberto, **When** o usuário escolhe "Voltar", **Then** apenas o modal fecha e todos os campos permanecem como estavam.
3. **Given** um relatório novo (sem preferência carregada), **When** o usuário confirma "Cancelar", **Then** entidade, filtros, colunas, ordenação, agrupamento e pré-visualização são limpos.
4. **Given** uma preferência salva carregada (modo "Usar" ou "Editar"), **When** o usuário confirma "Cancelar" no modo de uso, **Then** os campos de trabalho são limpos, a preferência salva permanece disponível no card e a mensagem deixa claro que ela não foi excluída nem alterada.
5. **Given** o modo de edição de uma preferência, **When** o usuário cancela, **Then** as alterações não salvas são descartadas e a preferência original permanece intacta.

---

### User Story 6 - Respeitar permissões, escola e módulos sensíveis (Priority: P1)

Um usuário só vê e gera relatórios da sua unidade escolar e apenas com dados de módulos que ele pode acessar. Por exemplo, a entidade Mensalidades não aparece para quem não tem permissão de Faturamento.

**Why this priority**: Relatórios expõem dados de toda a escola; o isolamento entre escolas e o respeito a módulos restritos são requisitos de segurança obrigatórios.

**Independent Test**: Com um usuário sem permissão de Faturamento, confirmar que Mensalidades não é oferecida e que uma tentativa direta de execução é recusada; com um usuário da escola A, confirmar que dados da escola B nunca aparecem.

**Acceptance Scenarios**:

1. **Given** um usuário sem permissão de visualizar Relatórios, **When** tenta acessar a aba Relatórios, **Then** não tem acesso à geração de relatórios, conforme o bloqueio já existente do módulo Documentos.
2. **Given** um usuário sem permissão financeira, **When** abre o seletor de entidades, **Then** a entidade Mensalidades não é oferecida; uma solicitação direta dessa entidade é recusada pelo sistema.
3. **Given** um usuário vinculado à escola A, **When** gera qualquer relatório, **Then** apenas dados da escola A são considerados, mesmo que solicite outra escola.
4. **Given** um superadmin, **When** seleciona uma unidade escolar no topo da tela, **Then** relatórios e preferências exibidos são exclusivamente daquela escola.
5. **Given** um usuário sem permissão de excluir no recurso Relatórios, **When** observa o card de preferências, **Then** ações para as quais não tem permissão não lhe são oferecidas; uma tentativa direta é recusada pelo sistema.

---

### Edge Cases

- **Troca de entidade**: ao mudar a entidade do relatório, filtros, colunas, ordenação, agrupamento e pré-visualização anteriores são descartados (não fazem sentido na nova entidade).
- **Pré-visualização sem colunas**: com entidade e filtros prontos, mas nenhuma coluna marcada, a pré-visualização orienta a selecionar ao menos uma coluna; exportar fica indisponível.
- **Preferência com opção removida**: se uma preferência carregada referencia uma opção que não existe mais na escola (ex.: turma excluída), o relatório abre sem quebrar, sinalizando/limpando o filtro inválido para o usuário revisar antes de exportar.
- **Nome duplicado**: nomes de preferência são comparados sem diferenciar maiúsculas/minúsculas dentro da mesma escola; outra escola pode ter preferência com o mesmo nome.
- **Preferência de outra escola**: nunca aparece no card nem pode ser carregada/alterada por solicitação direta.
- **Muitas colunas**: acima de 12 colunas, a tela avisa que o PDF ficará denso, sem impedir a geração; acima de 6 colunas o PDF passa a usar orientação paisagem.
- **Muitas linhas**: a pré-visualização é paginada; na exportação, o limite de linhas do PDF é informado ao usuário quando atingido.
- **Bloqueio de nova guia**: se o navegador bloquear a abertura da nova guia, o usuário recebe mensagem clara com orientação para permitir pop-ups nesta tela e tentar novamente.
- **Erro ao carregar pré-visualização**: a seleção é preservada, o erro é explicado no card de pré-visualização e o usuário pode tentar novamente.
- **Filtro com valor incompleto**: filtros sem campo, operador ou valor exigido não são aplicados e são sinalizados, sem impedir a edição.
- **Nenhuma unidade escolar selecionada (superadmin)**: a aba mantém o estado já existente que solicita selecionar a unidade escolar.
- **Concorrência**: alterações rápidas seguidas de filtros/colunas só exibem o resultado da última configuração; respostas antigas não sobrescrevem a pré-visualização atual.

## Requirements *(mandatory)*

### Functional Requirements

#### Estrutura da aba e escopo

- **FR-001**: A aba Relatórios do módulo Documentos MUST apresentar o construtor de relatórios com os cards, nesta ordem: Preferências de Relatórios; Tipo de Relatório; Filtros; Colunas e Ordenação (contendo o subcard Ordem das Colunas); Ordenação e Agrupamento; Pré-visualização.
- **FR-002**: O rodapé da página MUST ser fixo (sticky) e oferecer Exportar PDF, Salvar Preferência e Cancelar.
- **FR-003**: Os relatórios fixos atualmente existentes (Relatório de Matrículas e Relatório de Desempenho) MUST deixar de ser oferecidos na aba Relatórios, incluindo a exportação em Excel desses relatórios.
- **FR-004**: Todo relatório MUST ser gerado no contexto de uma única unidade escolar selecionada; o sistema MUST impor o escopo da escola no servidor em toda consulta, independentemente do que a interface enviar.

#### Entidades e campos

- **FR-005**: O card "Tipo de Relatório" MUST oferecer um campo de seleção única com as entidades disponíveis para a escola e para o perfil do usuário.
- **FR-006**: Ao selecionar uma entidade, o sistema MUST exibir uma descrição em linguagem simples explicando o que é uma entidade e o que aquela entidade representa, com exemplos acessíveis a profissionais não técnicos.
- **FR-007**: O primeiro pacote MUST contemplar as entidades:
  - **Alunos Matriculados** — uma linha por matrícula, com grupos de campos de Aluno, Matrícula, Turma, Ano Letivo, Etapa e Escola;
  - **Turmas** — uma linha por turma, com grupos de Turma, Ano Letivo, Etapa, Escola e profissionais da turma;
  - **Profissionais** — uma linha por vínculo profissional, com grupos de Pessoa, Vínculo e Escola;
  - **Responsáveis** — uma linha por vínculo responsável × aluno, com grupos de Responsável, Aluno, Turma de referência, Ano Letivo e Escola;
  - **Ocorrências** — uma linha por ocorrência × aluno, com grupos de Ocorrência, Aluno, Profissional registrador, Turma e Escola;
  - **Entregas de Uniformes** — uma linha por entrega, com grupos de Entrega, Aluno, Turma, Ano Letivo e Escola;
  - **Mensalidades** — uma linha por mensalidade, com grupos de Mensalidade, Plano, Aluno, Turma, Ano Letivo, Responsável financeiro e Escola.
- **FR-008**: Campos de saúde do aluno e dados pedagógicos calculados (frequência, notas, indicadores) MUST NOT fazer parte deste pacote.
- **FR-009**: Campos de filtro e de coluna MUST vir do mesmo catálogo de campos da entidade; cada campo MUST ter rótulo amigável e tipo conhecido (texto, número, data, booleano, opção/lista ou referência).
- **FR-010**: Valores exibidos na pré-visualização e no PDF MUST ser formatados para leitura: datas no padrão dd/mm/aaaa, CPF formatado, booleanos como Sim/Não e opções/referências com seu rótulo (não o código interno).
- **FR-011**: Uma entidade vinculada a módulo restrito MUST ser oferecida e executada somente para perfis com permissão de visualização desse módulo (ex.: Mensalidades exige permissão de Faturamento) além da permissão de Relatórios.

#### Filtros

- **FR-012**: O card de Filtros MUST apresentar os campos disponíveis de acordo com a entidade selecionada e permitir adicionar vários filtros, cada um com campo, operador, valor e ação de remover.
- **FR-013**: O sistema MUST oferecer, conforme o tipo do campo, os operadores: igual, diferente, maior, maior ou igual, menor, menor ou igual, entre, dentro, está vazio e não está vazio; para campos de texto, também "contém".
- **FR-014**: O operador **entre** MUST solicitar dois valores (início e fim) para campos de data e número, considerando o intervalo inclusivo nos limites, e MUST rejeitar valores inválidos ou intervalo invertido com mensagem compreensível.
- **FR-015**: O operador **dentro** MUST permitir selecionar múltiplos valores de uma lista de opções do campo e retornar registros cujo valor esteja em qualquer um dos valores selecionados.
- **FR-016**: Os operadores **está vazio** e **não está vazio** MUST ser oferecidos apenas para campos que aceitam valor vazio e MUST dispensar a escolha de valor.
- **FR-017**: O controle de valor do filtro MUST ser adequado ao tipo do campo: seleção/combobox com busca para referências e opções, seletor de data para datas, campo numérico para números, campo de texto para texto e seleção Sim/Não para booleanos.
- **FR-018**: As opções de valor de um filtro MUST ser dinâmicas: MUST refletir os filtros já aplicados de campos relacionados (ex.: Ano Letivo igual a 2026 restringe Turma às turmas de 2026; filtro de Turma restringe Aluno aos alunos daquela turma; filtro de Ano Letivo diferente de 2025 lista turmas de outros anos).
- **FR-019**: Quando a alteração de um filtro tornar inválido o valor escolhido em um filtro dependente, o sistema MUST limpar o valor inválido e permitir que o usuário escolha novamente, atualizando a pré-visualização.
- **FR-020**: Todos os filtros ativos MUST ser combinados por conjunção (o registro precisa atender a todos), e filtros incompletos (sem campo, operador ou valor exigido) MUST NOT ser aplicados.

#### Colunas, ordem, ordenação e agrupamento

- **FR-021**: O card de Colunas MUST listar os campos da entidade selecionada para marcação múltipla, agrupados visualmente pela entidade relacionada a que pertencem.
- **FR-022**: Os campos marcados MUST formar as colunas do relatório na ordem de seleção e serem exibidos no subcard **Ordem das Colunas**, onde o usuário pode reordená-los manualmente (mover para cima/baixo) e removê-los sem precisar desmarcar e remarcar os demais.
- **FR-023**: A pré-visualização e a exportação MUST exigir ao menos uma coluna selecionada; sem colunas, a pré-visualização orienta o próximo passo e a exportação fica indisponível.
- **FR-024**: O campo **Ordenar por** MUST ser uma seleção única contendo apenas as colunas selecionadas, com escolha de direção Crescente ou Decrescente e opção padrão sem ordenação definida.
- **FR-025**: O campo **Agrupar por** MUST ser uma seleção única contendo apenas as colunas selecionadas, com a opção "Nenhum" como padrão.
- **FR-026**: Ao remover uma coluna usada como ordenação ou agrupamento, o sistema MUST redefinir a ordenação/agrupamento correspondente para o padrão e atualizar a pré-visualização.
- **FR-027**: Ao trocar a entidade, filtros, colunas, ordenação, agrupamento e pré-visualização MUST ser reiniciados, pois não se aplicam à nova entidade.
- **FR-028**: Com agrupamento definido, a pré-visualização e o PDF MUST organizar os registros em blocos por grupo, com cabeçalho identificando o valor do grupo e a contagem de linhas, mantendo a ordenação escolhida dentro de cada grupo.

#### Pré-visualização

- **FR-029**: A pré-visualização MUST ser atualizada automaticamente conforme filtros, colunas, ordenação e agrupamento mudam (sem botão "Gerar"), indicando carregamento apenas no próprio card e garantindo que apenas a configuração mais recente seja exibida.
- **FR-030**: A pré-visualização MUST exibir as colunas na ordem escolhida, com rótulos amigáveis, valores formatados, blocos de agrupamento quando houver, total de registros e paginação (20 linhas por página).
- **FR-031**: A pré-visualização MUST ter estados distintos e orientadores: sem entidade selecionada, sem colunas selecionadas, carregando, erro com possibilidade de tentar novamente (preservando a configuração) e nenhum resultado para os filtros aplicados.
- **FR-032**: Múltiplas alterações rápidas seguidas MUST resultar apenas na exibição do resultado da última configuração, sem que respostas antigas sobrescrevam as atuais.

#### Exportação em PDF

- **FR-033**: "Exportar PDF" MUST gerar o PDF com base exatamente na última configuração válida (entidade, filtros aplicados, colunas na ordem escolhida, ordenação e agrupamento) e abri-lo em uma nova guia do navegador, sem iniciar download automático; cabe ao usuário salvar ou imprimir.
- **FR-034**: O PDF MUST conter identidade visual/timbre da escola, título do relatório com a entidade, data de emissão, resumo dos filtros aplicados em linguagem natural, cabeçalhos das colunas na ordem escolhida, linhas formatadas, cabeçalhos/contagem de grupos quando houver agrupamento e paginação.
- **FR-035**: Sem resultados, o PDF MUST ser gerado com a mensagem explícita de que nenhum registro corresponde aos filtros, mantendo o título, os filtros e as colunas.
- **FR-036**: O PDF MUST usar orientação retrato até 6 colunas e paisagem acima disso; acima de 12 colunas o sistema MUST avisar na tela que o PDF ficará denso, sem impedir a exportação.
- **FR-037**: A exportação MUST suportar até 10.000 linhas; se o conjunto filtrado exceder esse limite, o PDF inclui as primeiras 10.000 linhas e o sistema informa claramente que houve corte, orientando a refinar os filtros.
- **FR-038**: Se o navegador bloquear a nova guia, o sistema MUST informar o ocorrido e orientar como permitir pop-ups e tentar novamente, sem perder a configuração do relatório.

#### Preferências de Relatórios

- **FR-039**: O card "Preferências de Relatórios" MUST listar todas as preferências salvas para a unidade escolar selecionada, independentemente do usuário que as criou, exibindo nome, entidade, autor e data da última atualização.
- **FR-040**: Quando a escola não tiver preferências, o card MUST exibir um estado vazio explicando que não há preferências salvas e que, para criar uma, o usuário deve selecionar os campos e salvar o que foi selecionado como preferência.
- **FR-041**: A ação **Usar** MUST carregar a preferência (entidade, filtros, colunas na ordem, ordenação e agrupamento) como cópia de trabalho, atualizar a pré-visualização e permitir ajustes que MUST NOT alterar a preferência salva.
- **FR-042**: "Salvar Preferência" MUST abrir um modal com campo de nome obrigatório e os botões "Salvar Preferência" e "Cancelar"; ao confirmar, MUST criar uma nova preferência da escola, mesmo quando houver uma preferência carregada, sem alterar a original.
- **FR-043**: O sistema MUST rejeitar nome vazio e nome já existente em outra preferência da mesma escola (comparação sem diferenciar maiúsculas/minúsculas), exibindo mensagem clara no modal; escolas diferentes podem ter preferências com o mesmo nome.
- **FR-044**: A ação **Editar** do card MUST carregar a preferência em modo de edição, permitindo alterar a configuração e o nome e confirmar com "Atualizar preferência"; ao cancelar, as alterações não salvas são descartadas e a preferência original permanece intacta.
- **FR-045**: A ação **Excluir** do card MUST exigir confirmação explícita e remover apenas a preferência, sem afetar dados do sistema.
- **FR-046**: Uma preferência salva MUST registrar entidade, filtros (campo, operador e valor), colunas na ordem, ordenação (campo e direção), agrupamento e nome, de modo que carregá-la reproduza fielmente a configuração.
- **FR-047**: Se uma preferência fizer referência a uma opção que não existe mais na escola (ex.: turma removida), o carregamento MUST ocorrer sem erro, com o filtro inválido limpo/sinalizado para revisão antes da exportação.
- **FR-048**: Ver, usar e exportar preferências MUST exigir permissão de visualizar no recurso Relatórios; salvar, editar/renomear e excluir MUST exigir, respectivamente, as permissões de criar, editar e excluir desse recurso, validadas no servidor e refletidas na interface.
- **FR-049**: Criação, atualização e exclusão de preferências MUST ser registradas na auditoria do sistema no módulo de Documentos › Relatórios, com autor, escola e dados alterados.
- **FR-050**: O sistema MUST validar no servidor que a preferência pertence à escola selecionada em toda leitura, atualização e exclusão, recusando solicitações de outra escola.

#### Cancelamento e feedback

- **FR-051**: A ação **Cancelar** MUST abrir um modal de confirmação com os botões "Voltar" e "Cancelar" e uma mensagem explícita sobre o efeito de cada escolha.
- **FR-052**: "Voltar" MUST fechar apenas o modal e manter todos os campos e a pré-visualização como estavam.
- **FR-053**: "Cancelar" MUST limpar entidade, filtros, colunas, ordenação, agrupamento e pré-visualização, retornando ao estado inicial do construtor.
- **FR-054**: Quando houver uma preferência salva carregada (modo Usar), o cancelamento MUST limpar apenas os campos de trabalho, preservando a preferência salva no card; a mensagem do modal MUST deixar explícito que a preferência salva não será excluída nem alterada.
- **FR-055**: Ações concluídas (preferência salva/atualizada/excluída) e falhas MUST gerar feedback imediato e compreensível; operações em andamento (pré-visualização, exportação, salvamento) MUST indicar estado ocupado e impedir envio duplicado.

### Key Entities

- **Catálogo de Entidades e Campos**: conjunto de entidades disponíveis para relatório, com descrição leiga, exemplos, grupos/entidades relacionadas, campos com rótulo, tipo, formatação, se podem filtrar/ordenar/agrupar e exigência de permissão de módulo. Define o que pode ser consultado e exibido.
- **Entidade do Relatório**: assunto principal escolhido; determina a granularidade de cada linha (ex.: uma matrícula, uma turma, uma mensalidade) e os campos relacionados disponíveis.
- **Filtro de Relatório**: condição composta por campo, operador e valor (ou valores) aplicada sobre a entidade escolhida; filtros ativos combinam-se todos obrigatoriamente.
- **Configuração de Relatório**: conjunto formado por entidade, filtros, colunas ordenadas, ordenação (campo e direção) e agrupamento — é o que a pré-visualização, o PDF e as preferências utilizam.
- **Preferência de Relatório**: configuração nomeada persistida para uma unidade escolar, com autor e última atualização; visível e reutilizável por usuários da mesma escola.
- **Opções Dinâmicas de Filtro**: lista de valores possíveis de um campo considerando os filtros já aplicados em campos relacionados (ex.: turmas de um ano letivo).
- **Dados do Relatório**: resultado da consulta (linhas e grupos) usado apenas para pré-visualização e geração do PDF; não é persistido.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Um profissional sem conhecimento técnico consegue montar um relatório com ao menos um filtro e duas colunas e abrir o PDF em uma nova guia em até 3 minutos, sem ajuda.
- **SC-002**: Alterações em filtros, colunas, ordenação ou agrupamento refletem na pré-visualização em até 2 segundos em condições normais de uso, sem recarregar a tela.
- **SC-003**: Um relatório salvo como preferência pode ser reutilizado em outro período alterando apenas um filtro e exportando em até 1 minuto, sem remarcar colunas.
- **SC-004**: 100% das preferências salvas por qualquer usuário ficam visíveis para todos os usuários da mesma escola, e 0 preferências ou dados de outra escola são exibidos em qualquer cenário.
- **SC-005**: 100% dos PDFs gerados contêm exatamente as colunas selecionadas na ordem escolhida, os filtros aplicados, a ordenação/agrupamento definidos, o timbre da escola e a data de emissão.
- **SC-006**: Em teste com filtro de Ano Letivo ativo, 100% das opções de Turma oferecidas pertencem ao recorte de anos letivos filtrado; ao mudar o ano, valores de turma incompatíveis são limpos em 100% dos casos.
- **SC-007**: Em 100% dos cancelamentos confirmados, os campos da configuração não salva são limpos; em preferência carregada no modo Usar, a preferência permanece disponível e inalterada em 100% dos casos.
- **SC-008**: Nenhuma entidade de módulo restrito é oferecida ou retornada a perfis sem a permissão do módulo correspondente (0 vazamentos em teste com perfil sem acesso financeiro).
- **SC-009**: Salvar preferência com nome vazio ou duplicado na mesma escola é bloqueado em 100% das tentativas, com mensagem compreensível.
- **SC-010**: Usuários conseguem concluir as tarefas principais (montar, pré-visualizar, salvar preferência, usar preferência, exportar PDF) em telas de 360 px de largura sem perda de funcionalidade.

## Assumptions

- A permissão existente **Relatórios** (`relatorios`) do módulo Documentos é reaproveitada: visualizar cobre gerar/usar/exportar; as ações de criar, editar e excluir do mesmo recurso controlam salvar, atualizar/renomear e excluir preferências. Nenhum recurso de permissão novo é criado.
- As preferências são da escola (não individuais); o autor é exibido apenas para informação. "Usar" sempre cria uma cópia de trabalho e "Salvar Preferência" sempre cria uma nova; atualização/renomeação só pelo modo "Editar".
- Todos os filtros ativos são combinados com "E" (todos precisam ser atendidos); não há combinação "OU" nesta versão.
- "Contém" também é oferecido para campos de texto, além dos operadores originalmente listados; "entre" é inclusivo; "dentro" equivale a "está em uma lista de valores selecionados".
- O catálogo de campos inclui dados cadastrais e operacionais já existentes no sistema, sem campos de saúde e sem métricas calculadas (frequência, notas, indicadores) nesta versão.
- A pré-visualização exibe 20 linhas por página e o total real de registros; a exportação em PDF é limitada a 10.000 linhas com aviso de corte, e acima de 6 colunas o PDF é gerado em orientação paisagem.
- A identidade visual do PDF usa a configuração de documentos da escola com fallback para o cadastro da unidade, seguindo o padrão dos documentos oficiais existentes.
- O navegador do usuário permite abrir novas guias; quando bloqueado, o sistema orienta a liberação e permite tentar novamente.
- Relatórios refletem os dados no momento da geração (não há versionamento histórico/snapshot).
- Não há exportação em Excel nesta versão; o único formato de saída é PDF.

## Out of Scope

- Relatórios fixos ou modelos prontos de relatório (Matrículas, Desempenho e outros): são descontinuados.
- Entidades pedagógicas calculadas (frequência, notas, indicadores, pareceres) e campos de saúde.
- Exportação em Excel/CSV, envio por e-mail, agendamento de relatórios, compartilhamento externo ou link público.
- Gráficos, subtotais/agregações numéricas além de contagem por grupo, tabela dinâmica (pivô) e combinação "OU" entre filtros.
- Edição de dados a partir do relatório e criação de preferências individuais por usuário.
