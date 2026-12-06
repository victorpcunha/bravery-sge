# Feature Specification: Campos de Experiência em Matrizes de Educação Infantil

**Feature Branch**: `045-matriz-campos-experiencia`

**Created**: 2026-10-26

**Status**: Draft

**Input**: User description: "Estrutura Acadêmica > Matriz: Campos de Experiência para Educação Infantil. Ao criar uma matriz curricular cuja Etapa pertence ao Ensino Infantil, o sistema não exibe o botão 'Adicionar Disciplina' dentro dos Períodos. Em seu lugar, exibe o botão 'Adicionar Campos de Experiência'. O modal segue a mesma estrutura do modal 'Adicionar Disciplina': Campo de Experiência (select único, somente ativos da escola), Carga Horária (Regular/Integral independentes, com limpeza ao inativar) e Habilidades BNCC (Objetivos de Aprendizagem filtrados pelo campo selecionado e pela etapa da matriz, com Selecionar Todas, Limpar e Outras Habilidades). Um mesmo campo não pode ser adicionado duas vezes no mesmo período. Ao salvar, exige ao menos uma carga horária ativa. Matrizes de Infantil não exibem disciplinas; matrizes de outras etapas não exibem campos de experiência."

## Clarifications

### Session 2026-10-26

- Q: De onde devem vir os "Campos de Experiência ativos para a escola" exibidos no modal da matriz? → A: O catálogo é por escola **e por ano letivo**, pois a escola pode alterar ou inativar campos de um ano para outro.
- Q: Como os Objetivos de Aprendizagem devem ser filtrados pela "Etapa de Ensino da matriz"? → A: Somente pela etapa da matriz (Creche ou Pré-escola), combinada com o Campo de Experiência selecionado.
- Q: O botão "Replicar para os demais períodos" deve copiar também os Campos de Experiência? → A: Sim; nas matrizes de Infantil a replicação copia campos, cargas horárias e objetivos selecionados, como já faz com disciplinas.

## Product Experience Principles Applied *(mandatory)*

### Applied Principles

- **PE-101 / PE-102 / PE-103** — A edição da matriz mantém um único objetivo: configurar a matriz curricular. A troca de vocabulário para "Campos de Experiência" e a ação "Adicionar Campo de Experiência" tornam evidente o que a tela faz na Educação Infantil.
- **PE-201 / PE-204** — O modal agrupa os três contextos exigidos: identificação do campo, carga horária e objetivos de aprendizagem. Informações de campos já incluídos permanecem no período correspondente.
- **PE-205** — O bloco de objetivos de aprendizagem usa divulgação progressiva: só é liberado depois que um campo de experiência é selecionado.
- **PE-304** — A tela de cadastro/edição da matriz mantém o layout de criação e edição já existente; apenas o conteúdo dos períodos muda conforme a etapa.
- **PE-401** — A remoção de um campo do período e a inativação/exclusão de um campo do catálogo exigem confirmação explícita quando houver risco de perda de configuração.
- **PE-402** — Mensagens de erro explicam o que impediu o salvamento e como corrigir: nenhum campo ativo, campo repetido, nenhuma carga horária ativa, catálogo do ano não configurado.
- **PE-403 / PE-404** — O salvamento confirma a inclusão do campo; o carregamento dos objetivos de aprendizagem comunica seu estado enquanto ocorre.
- **PE-601 / PE-603** — O modal e a lista de campos permanecem utilizáveis em telas menores, com áreas de toque e ações acessíveis.
- **PE-901 / PE-905** — Situações de campo ativo/inativo, falta de carga horária e ausência de objetivos são comunicadas por texto e ícone, nunca apenas por cor.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Manter o catálogo de Campos de Experiência da escola por ano letivo (Priority: P1)

Um profissional autorizado acessa o catálogo de Campos de Experiência da escola, escolhe o ano letivo e vê os campos disponíveis com sua situação (ativo ou inativo). Ele pode ativar e inativar os campos. A configuração de um ano letivo não altera a de outro.

**Why this priority**: O modal da matriz só consegue oferecer os campos corretos se o catálogo da escola e do ano letivo da matriz estiver configurado. Sem isso, a funcionalidade principal não é confiável.

**Independent Test**: Configurar dois anos letivos da mesma escola com conjuntos diferentes de campos ativos e verificar que cada matriz enxerga apenas o conjunto do seu ano.

**Acceptance Scenarios**:

1. **Given** uma escola com catálogo configurado para um ano letivo, **When** o profissional abre o catálogo, **Then** visualiza os campos com nome, situação e identificação do ano letivo.
2. **Given** um campo ativo no catálogo, **When** o profissional o inativa, **Then** ele deixa de ser oferecido em novas inclusões nas matrizes daquele ano letivo, sem afetar os anos anteriores ou seguintes.
3. **Given** um campo já utilizado em uma matriz, **When** o profissional tenta excluí-lo do catálogo, **Then** o sistema impede a exclusão e orienta a inativá-lo.
4. **Given** um campo já cadastrado no catálogo da escola no mesmo ano letivo, **When** o profissional tenta cadastrá-lo novamente, **Then** o sistema impede a duplicidade e informa o motivo.
5. **Given** um novo ano letivo, **When** o profissional configura seu catálogo, **Then** as alterações ficam restritas àquele ano e não modificam a configuração dos demais.

---

### User Story 2 - Matriz de Educação Infantil usa Campos de Experiência nos períodos (Priority: P1)

A secretaria cria ou edita uma matriz cuja etapa pertence à Educação Infantil. Ao expandir um período, ela vê o botão "Adicionar Campos de Experiência" no lugar de "Adicionar Disciplina". Os campos incluídos aparecem no período com nome, cargas horárias e quantidade de objetivos. Nenhuma disciplina é exibida ou permitida nessa matriz.

**Why this priority**: É a mudança central solicitada e o que diferencia a matriz de Infantil das demais. Sem isso, a escola não consegue representar corretamente o currículo da Educação Infantil.

**Independent Test**: Abrir uma matriz de Infantil, expandir um período e verificar que apenas o controle de Campos de Experiência existe; abrir uma matriz de outra etapa e verificar que o comportamento de disciplinas permanece.

**Acceptance Scenarios**:

1. **Given** uma matriz cuja etapa pertence à Educação Infantil, **When** um período é expandido, **Then** o botão exibido é "Adicionar Campos de Experiência" e o botão "Adicionar Disciplina" não existe.
2. **Given** uma matriz de Infantil com campos incluídos, **When** o período é visualizado, **Then** apenas os campos de experiência aparecem, com nome, carga horária regular/integral configurada e quantidade de objetivos.
3. **Given** uma matriz cuja etapa não pertence à Educação Infantil, **When** um período é expandido, **Then** o comportamento permanece o atual, com "Adicionar Disciplina" e sem qualquer controle de Campos de Experiência.
4. **Given** uma matriz de Infantil, **When** a listagem de períodos é exibida, **Then** os rótulos e contagens usam "campo(s) de experiência" e não "disciplina(s)".
5. **Given** uma matriz de outra etapa, **When** a listagem de períodos é exibida, **Then** os rótulos e contagens continuam usando "disciplina(s)".

---

### User Story 3 - Adicionar Campo de Experiência com carga horária e objetivos de aprendizagem (Priority: P1)

A secretaria clica em "Adicionar Campos de Experiência", escolhe um campo ativo da escola para o ano letivo da matriz, ativa as cargas horárias Regular e/ou Integral e seleciona objetivos de aprendizagem da BNCC. O modal só libera os objetivos depois que o campo é escolhido. Ao salvar, o campo entra no período com todas as configurações.

**Why this priority**: É o fluxo de preenchimento que dá sentido à matriz de Infantil. Sem ele, o botão existe, mas a escola não consegue registrar o currículo.

**Independent Test**: Adicionar um campo com carga regular e objetivos, reabrir a edição e confirmar que campo, carga, objetivos da BNCC e outras habilidades foram preservados.

**Acceptance Scenarios**:

1. **Given** o modal de adicionar campo, **When** ele abre, **Then** o título é "Adicionar Campo de Experiência" (ou "Editar Campo de Experiência" na edição) e a estrutura mantém os blocos Campo, Carga Horária e Objetivos de Aprendizagem.
2. **Given** o seletor de Campo de Experiência, **When** o profissional o abre, **Then** são listados apenas os campos ativos da escola e do ano letivo da matriz, excluindo os que já estão naquele período.
3. **Given** que nenhum campo está selecionado, **When** o modal é exibido, **Then** o bloco de objetivos permanece vazio e bloqueado com a mensagem "Selecione um campo de experiência para visualizar os objetivos de aprendizagem".
4. **Given** um campo selecionado, **When** o bloco de objetivos é carregado, **Then** são exibidos apenas os Objetivos de Aprendizagem da BNCC daquele campo e da etapa da matriz (Creche ou Pré-escola).
5. **Given** a ativação de carga horária Regular, **When** o profissional a desativa, **Then** o valor é limpo e o campo de carga fica bloqueado; o mesmo comportamento vale para Integral.
6. **Given** que nenhuma carga horária está ativa, **When** o profissional tenta salvar, **Then** o sistema impede o salvamento e informa que ao menos uma carga horária deve estar ativa.
7. **Given** que o mesmo campo já existe no período, **When** o profissional tenta adicioná-lo novamente, **Then** o sistema impede a duplicidade e informa o motivo.
8. **Given** objetivos marcados, **When** o profissional clica em "Selecionar Todos", **Then** todos os objetivos listados são marcados; ao clicar em "Limpar", todos são desmarcados.
9. **Given** o bloco de Outras Habilidades, **When** o profissional informa Código e Descrição, **Then** a habilidade é adicionada à lista e pode ser removida antes de salvar.
10. **Given** um campo com carga e objetivos preenchidos, **When** o profissional salva, **Then** o campo aparece no período com as configurações e os objetivos persistidos.

---

### User Story 4 - Replicar Campos de Experiência entre períodos (Priority: P2)

Na matriz de Infantil, a secretaria usa "Replicar para os demais períodos" a partir do primeiro período. Ao confirmar, os campos de experiência, suas cargas horárias, objetivos da BNCC e outras habilidades são copiados para os demais períodos, substituindo o que houver neles.

**Why this priority**: A replicação já acelera o preenchimento de disciplinas e deve manter a mesma utilidade na Educação Infantil. Sem ela, a escola precisa repetir manualmente a configuração em todos os períodos.

**Independent Test**: Configurar campos no primeiro período, replicar e verificar que os demais períodos recebem exatamente os mesmos campos, cargas e objetivos.

**Acceptance Scenarios**:

1. **Given** uma matriz de Infantil com mais de um período e campos no primeiro período, **When** o profissional clica em "Replicar para os demais períodos", **Then** a confirmação descreve que campos, cargas horárias, objetivos da BNCC e outras habilidades serão copiados.
2. **Given** a confirmação da replicação, **When** ela é concluída, **Then** todos os demais períodos ficam com os mesmos campos, cargas, objetivos e habilidades manuais do período de origem.
3. **Given** uma matriz de outra etapa, **When** a replicação é usada, **Then** o comportamento atual de disciplinas permanece inalterado.
4. **Given** a replicação concluída, **When** o catálogo de Campos de Experiência é consultado, **Then** ele não foi alterado.

---

### User Story 5 - Editar, remover e rastrear Campos de Experiência da matriz (Priority: P3)

A secretaria edita um campo já incluído em um período, altera sua carga horária ou seus objetivos, ou o remove do período com confirmação. Todas as operações ficam registradas para consulta posterior.

**Why this priority**: Ajustes são necessários durante a configuração e após revisões pedagógicas. A rastreabilidade é exigida pelas regras de auditoria do sistema.

**Independent Test**: Editar um campo, remover outro e conferir que as alterações aparecem na matriz e no registro de auditoria.

**Acceptance Scenarios**:

1. **Given** um campo incluído no período, **When** o profissional clica em editar, **Then** o modal reabre com campo, cargas, objetivos da BNCC e outras habilidades preenchidos.
2. **Given** que o profissional troca o campo na edição, **When** a troca é feita, **Then** os objetivos do campo anterior são limpos para evitar vínculo incorreto.
3. **Given** um campo incluído no período, **When** o profissional clica em excluir, **Then** o sistema pede confirmação e, após confirmar, remove o campo somente daquele período.
4. **Given** qualquer inclusão, edição ou exclusão de campo no período, **When** a operação é concluída, **Then** o sistema registra usuário, escola, data/hora, operação e campo afetado.

---

### User Story 6 - Matrizes de outras etapas permanecem inalteradas (Priority: P3)

A secretaria continua usando o modal de disciplinas nas matrizes de Anos Iniciais, Anos Finais, Ensino Médio, EJA e demais etapas, sem qualquer mudança de comportamento.

**Why this priority**: A mudança não pode regredir o fluxo já utilizado pelas outras etapas.

**Independent Test**: Executar o fluxo completo de adicionar, editar, replicar e excluir disciplinas em uma matriz de Ensino Fundamental e comparar com o comportamento anterior.

**Acceptance Scenarios**:

1. **Given** uma matriz de etapa não Infantil, **When** o profissional adiciona uma disciplina, **Then** o modal, a carga horária, as habilidades BNCC, as outras habilidades e a persistência funcionam como antes.
2. **Given** uma matriz de etapa não Infantil, **When** o catálogo de Campos de Experiência é alterado, **Then** a matriz não é afetada.
3. **Given** uma matriz de etapa não Infantil, **When** a replicação é executada, **Then** apenas disciplinas são copiadas, como antes.

---

### Edge Cases

- Quando a escola não possui nenhum Campo de Experiência ativo para o ano letivo da matriz, o modal informa a ausência e impede a inclusão até que o catálogo seja configurado.
- Quando a matriz não possui Regular nem Integral configurados, o modal informa que é necessário configurar o tipo de turma antes de adicionar campos e impede o salvamento.
- Quando um campo é inativado no catálogo depois de já ter sido usado em uma matriz, os vínculos existentes continuam visíveis e editáveis, mas o campo deixa de ser oferecido para novas inclusões.
- Quando um campo do catálogo é excluído, o sistema impede a operação se houver matrizes que o utilizem, orientando a inativação.
- Quando o campo selecionado não possui objetivos de aprendizagem cadastrados para a etapa da matriz, o bloco exibe um estado vazio e as Outras Habilidades continuam disponíveis.
- Quando a etapa da matriz não possui correspondência com os objetivos da BNCC, o bloco exibe um estado vazio e as Outras Habilidades continuam disponíveis.
- Quando o ano letivo da matriz não possui catálogo configurado, nenhum campo de outro ano é oferecido.
- Quando o superadministrador está com uma escola selecionada no filtro, o catálogo usado no modal é sempre o da escola da matriz, não o do filtro.
- Quando o mesmo campo é incluído em períodos diferentes da mesma matriz, a operação é permitida; a restrição de duplicidade vale apenas dentro do mesmo período.
- Quando o profissional troca o campo selecionado após marcar objetivos, a seleção anterior é descartada.
- Quando o nome ou a descrição de um campo é longo, a interface mantém a leitura e as ações sem quebrar o layout em telas menores.

## Requirements *(mandatory)*

### Detecção e comportamento por etapa

- **FR-001**: O sistema MUST identificar como matriz de Educação Infantil toda matriz cuja etapa de ensino pertença ao grupo da Educação Infantil (Creche ou Pré-escola).
- **FR-002**: Em matriz de Educação Infantil, cada período MUST exibir o botão "Adicionar Campos de Experiência" e MUST NOT exibir o botão "Adicionar Disciplina".
- **FR-003**: Em matriz de etapa não Infantil, o comportamento de disciplinas MUST permanecer exatamente como o atual, sem qualquer controle de Campos de Experiência.
- **FR-004**: A lista de itens de um período de matriz de Infantil MUST conter apenas Campos de Experiência, nunca disciplinas.
- **FR-005**: Em matriz de Infantil, contagens e rótulos de itens MUST usar "campo(s) de experiência"; em matriz de outra etapa, MUST continuar usando "disciplina(s)".

### Catálogo de Campos de Experiência

- **FR-006**: O catálogo de Campos de Experiência MUST ser delimitado por escola e por ano letivo.
- **FR-007**: Cada item do catálogo MUST possuir identificação, situação ativa ou inativa e vínculo com o Campo de Experiência oficial da BNCC que representa.
- **FR-008**: Apenas campos com situação ativa no catálogo da escola e do ano letivo da matriz MUST ser oferecidos no modal.
- **FR-009**: A configuração do catálogo de um ano letivo MUST NOT alterar a configuração de outro ano letivo da mesma escola e MUST poder ser realizada independentemente da existência de catálogo em anos anteriores.
- **FR-010**: Profissionais autorizados MUST poder cadastrar, ativar e inativar os campos do catálogo; a autorização MUST ser validada no momento da operação.
- **FR-011**: O sistema MUST impedir a exclusão de um campo do catálogo que esteja sendo utilizado por qualquer matriz da mesma escola e ano letivo, orientando a inativação.
- **FR-012**: O sistema MUST impedir a duplicidade do mesmo Campo de Experiência oficial no catálogo da mesma escola e ano letivo.
- **FR-013**: Toda criação, alteração de situação ou exclusão no catálogo MUST ser registrada com usuário, escola, ano letivo, data/hora e operação.
- **FR-014**: Quando não houver campo ativo para a escola e ano letivo da matriz, o sistema MUST informar a ausência e MUST impedir a inclusão de campos até que o catálogo seja configurado.

### Modal de Campo de Experiência

- **FR-015**: O modal MUST manter a mesma estrutura do modal de disciplina, com os blocos Campo de Experiência, Carga Horária e Objetivos de Aprendizagem.
- **FR-016**: O campo de seleção MUST ser de escolha única e MUST listar apenas campos ativos da escola e do ano letivo da matriz.
- **FR-017**: O modal MUST omitir os campos que já estão incluídos no período em edição, exceto o próprio campo em edição.
- **FR-018**: Ao trocar o Campo de Experiência selecionado, o sistema MUST limpar os objetivos de aprendizagem e as outras habilidades vinculados ao campo anterior.
- **FR-019**: O modal MUST oferecer ativação independente de carga horária Regular e Integral, apenas para os tipos de turma configurados na matriz.
- **FR-020**: Ao desativar uma carga horária, o sistema MUST bloquear o respectivo campo de valor e MUST limpá-lo.
- **FR-021**: O sistema MUST exigir ao menos uma carga horária ativa para salvar o Campo de Experiência no período.
- **FR-022**: O sistema MUST impedir a inclusão do mesmo Campo de Experiência duas vezes no mesmo período da mesma matriz.
- **FR-023**: Ao salvar, o sistema MUST persistir o Campo de Experiência no período com as cargas horárias, objetivos da BNCC e outras habilidades selecionadas.
- **FR-024**: Ao editar, o sistema MUST restaurar o Campo de Experiência, as cargas horárias, os objetivos da BNCC e as outras habilidades já registrados.
- **FR-025**: Ao cancelar, o sistema MUST descartar as alterações não salvas.
- **FR-026**: O modal MUST informar que a matriz precisa ter Regular e/ou Integral configurados quando nenhum tipo de turma estiver definido, impedindo o salvamento.

### Objetivos de Aprendizagem

- **FR-027**: Enquanto nenhum Campo de Experiência estiver selecionado, o bloco de objetivos MUST permanecer vazio e bloqueado, exibindo a mensagem "Selecione um campo de experiência para visualizar os objetivos de aprendizagem".
- **FR-028**: Com um Campo de Experiência selecionado, o sistema MUST listar os Objetivos de Aprendizagem pré-cadastrados da BNCC filtrados pelo campo selecionado e pela etapa da matriz.
- **FR-029**: O bloco de objetivos MUST permitir busca por código ou descrição.
- **FR-030**: O comando "Selecionar Todos" MUST marcar todos os objetivos listados; o comando "Limpar" MUST desmarcar todos.
- **FR-031**: O bloco de Outras Habilidades MUST permitir incluir itens com Código e Descrição e MUST permitir removê-los antes de salvar.
- **FR-032**: Quando não houver objetivo correspondente ao campo e à etapa, o sistema MUST exibir um estado vazio e MUST manter as Outras Habilidades disponíveis.
- **FR-033**: Os objetivos selecionados MUST pertencer somente àquele Campo de Experiência naquele período, sem afetar outros campos ou períodos.
- **FR-034**: Os objetivos da BNCC e as outras habilidades MUST ser persistidos junto ao Campo de Experiência no período.

### Replicação entre períodos

- **FR-035**: Em matriz de Infantil, o comando "Replicar para os demais períodos" MUST copiar os Campos de Experiência do período de origem, incluindo cargas horárias, objetivos da BNCC e outras habilidades.
- **FR-036**: A confirmação da replicação MUST descrever que campos, cargas horárias, objetivos e outras habilidades serão copiados e substituirão o conteúdo dos períodos de destino.
- **FR-037**: A replicação MUST substituir o conteúdo dos demais períodos pelo conteúdo do período de origem, mantendo o comportamento atual.
- **FR-038**: A replicação MUST NOT alterar o catálogo de Campos de Experiência nem outras matrizes.

### Exibição, permissões e auditoria

- **FR-039**: A lista de Campos de Experiência de um período MUST exibir nome, carga horária Regular e/ou Integral configurada e quantidade de objetivos.
- **FR-040**: O sistema MUST fornecer feedback de sucesso após salvar, editar, excluir ou replicar Campos de Experiência.
- **FR-041**: O sistema MUST comunicar o carregamento dos objetivos de aprendizagem enquanto a consulta estiver em andamento.
- **FR-042**: Toda operação de inclusão, edição, exclusão e replicação MUST ser validada no momento da gravação, independentemente da validação da interface.
- **FR-043**: O sistema MUST impedir o acesso a campos de outra escola ou de outro ano letivo em qualquer operação.
- **FR-044**: Toda inclusão, edição e exclusão de Campo de Experiência em matriz MUST ser registrada com usuário, escola, data/hora, operação e campo afetado.
- **FR-045**: O uso dos objetivos selecionados em Diário de Classe, Indicadores de Avaliação, Plano de Ensino ou Relatórios MUST NOT ser alterado por esta entrega.

### Key Entities *(include if feature involves data)*

- **Campo de Experiência do Catálogo da Escola**: Representa um Campo de Experiência disponível para uma escola em um ano letivo. Possui identificação, vínculo com o campo oficial da BNCC, situação ativa/inativa e possíveis ajustes de apresentação.
- **Objetivo de Aprendizagem da BNCC**: Objetivo oficial pré-cadastrado, com código, descrição, Campo de Experiência e etapa de ensino. Serve de base para a seleção no modal.
- **Campo de Experiência da Matriz**: Configuração de um Campo de Experiência dentro de um período da matriz. Possui o campo do catálogo, carga horária Regular e/ou Integral, objetivos da BNCC selecionados e outras habilidades.
- **Matriz Curricular**: Configuração curricular de uma escola para um ano letivo e etapa. A etapa determina se a matriz usa Campos de Experiência ou disciplinas.
- **Período da Matriz**: Divisão da matriz que agrupa os Campos de Experiência ou disciplinas.
- **Ano Letivo**: Delimita o catálogo de Campos de Experiência e as matrizes correspondentes.
- **Escola**: Delimita o catálogo e as matrizes, garantindo isolamento entre escolas.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% das matrizes de Educação Infantil exibem "Adicionar Campos de Experiência" e nenhuma exibe "Adicionar Disciplina".
- **SC-002**: 100% das matrizes de etapas não Infantis mantêm o fluxo de disciplinas sem alteração.
- **SC-003**: 100% dos campos oferecidos no modal pertencem à escola e ao ano letivo da matriz e estão ativos no catálogo.
- **SC-004**: 100% dos salvamentos sem ao menos uma carga horária ativa são bloqueados com mensagem explicativa.
- **SC-005**: 100% dos objetivos listados correspondem ao Campo de Experiência selecionado e à etapa da matriz.
- **SC-006**: Nenhuma inclusão duplicada do mesmo Campo de Experiência no mesmo período é aceita.
- **SC-007**: A replicação reproduz em 100% dos períodos de destino os campos, cargas, objetivos e outras habilidades do período de origem.
- **SC-008**: Um usuário consegue adicionar um Campo de Experiência com carga horária e objetivos em menos de 2 minutos, a partir de um catálogo já configurado.
- **SC-009**: 95% dos usuários concluem a inclusão de um Campo de Experiência na primeira tentativa, sem apoio externo.
- **SC-010**: 100% das operações de catálogo e de matriz ficam rastreáveis por usuário, escola e data/hora.

## Assumptions

- "Educação Infantil" abrange as etapas classificadas como Creche e Pré-escola; demais etapas são tratadas como não Infantis.
- Nesta especificação, "Habilidades BNCC" é o nome do bloco de seleção exibido no modal; os itens listados nesse bloco são os Objetivos de Aprendizagem oficiais da BNCC.
- O catálogo de Campos de Experiência é configurado por escola e por ano letivo; a cópia automática de um ano para outro não é requisito desta entrega.
- O catálogo usa os Campos de Experiência oficiais da BNCC como referência; a criação de campos fora da BNCC não faz parte desta entrega. Por isso, todo item do catálogo possui vínculo com um campo oficial e pode ser relacionado aos objetivos de aprendizagem correspondentes.
- A carga horária é informada em horas, seguindo a apresentação atual do modal de disciplinas.
- A matriz deve ter ao menos um tipo de turma (Regular ou Integral) configurado para que cargas horárias sejam oferecidas.
- Matrizes de Infantil criadas antes desta entrega que eventualmente possuam disciplinas serão tratadas como legado: não poderão receber novas disciplinas e deverão ser revisadas para substituição por Campos de Experiência.
- O catálogo de Campos de Experiência não substitui a consulta pública da BNCC; ele apenas define o que a escola utiliza em determinado ano letivo.
- Permissões existentes de acesso à estrutura acadêmica e ao catálogo de Campos de Experiência são reutilizadas, sem criação de novo perfil de acesso nesta entrega.
- Alterações em Diário de Classe, Indicadores de Avaliação, Plano de Ensino, Relatórios e documentos oficiais estão fora do escopo desta entrega.
- Não há exigência de alteração no Censo Escolar nem nos documentos oficiais gerados pelo sistema.
