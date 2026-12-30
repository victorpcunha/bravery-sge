# Feature Specification: Ajustes de Campos, Colunas e Agrupamento nos Relatórios Customizados

**Feature Branch**: `069-relatorios-ajustes-campos`

**Created**: 2026-12-30

**Status**: Draft

**Input**: User description: "Nos novos relatórios, notei algumas coisas que podem ser melhoradas/ajustadas. Para a entidade de Alunos Matriculados, no subcard 'Aluno' aparece 'Telefone Celular', mas no cadastro do aluno as opções são 'Telefone Principal (WhatsApp)' e 'Telefone Secundário'. O Telefone Celular deve ser alterado para Telefone Secundário; o WhatsApp pode ser mantido. No subcard 'Turma' aparece 'Turma Ativa' e no subcard 'Matrícula' aparece 'Matrícula Ativa'; esses checkboxes não devem aparecer. Para a Turma, pode ter o checkbox de Situação da Turma (Aberta/Fechada). Para a Matrícula, manter somente a Situação da Matrícula, removendo Matrícula Ativa. No subcard 'Etapa', pode ter o checkbox de Subetapa. Validar e corrigir as demais entidades também. No card Ordem das colunas, permitir arrastar e soltar a coluna para reordenar diretamente. No card Ordenação e Agrupamento, permitir agrupar sem apresentar a coluna do agrupamento no detalhe, mantendo a possibilidade de exibi-la se desejado."

## Contexto

O módulo de Documentos → Relatórios oferece um construtor de relatórios customizados (spec 060), com as entidades do pacote essencial: Alunos Matriculados, Turmas, Profissionais, Responsáveis, Ocorrências, Entregas de Uniformes e Mensalidades.

Após uso real do construtor foram identificadas inconsistências entre os campos oferecidos nos relatórios e os dados/labels efetivamente usados nos cadastros do sistema, além de limitações de usabilidade na ordenação de colunas e no agrupamento de resultados. Esta spec define os ajustes de comportamento observável, regras de negócio e critérios de aceite. Não define implementação.

## Clarifications

### Sessão 2026-12-30

- Q: Como representar a situação da turma? → A: **Somente 2 estados: Ativa (aberta) e Fechada**, derivados exclusivamente do status de fechamento da turma. O estado legado de "Inativa" não deve ser exposto como terceiro estado.
- Q: O agrupamento deve repetir a coluna agrupada no detalhe? → A: **Não por padrão.** A coluna do agrupamento aparece no cabeçalho do grupo; existe a opção "Exibir a coluna do agrupamento nos detalhes" (padrão desmarcado) para exibi-la também nas linhas.
- Q: "Agrupar por" deve exigir que o campo seja uma coluna selecionada? → A: **Não.** "Agrupar por" oferece todos os campos agrupáveis da entidade, mesmo os que não foram marcados como coluna. "Ordenar por" continua restrito às colunas selecionadas.
- Q: O tipo de ocorrência deve usar quais valores? → A: **Positiva e Negativa.** "Disciplinar" e "Pedagógica" não devem ser utilizados no relatório nem nos filtros.
- Q: A auditoria das demais entidades exige mudanças? → A: Sim, para manter os relatórios coerentes com os cadastros: Profissionais deve usar WhatsApp e Telefone Secundário; Responsáveis deve incluir Subetapa; Turmas deve incluir Subetapas; Entregas de Uniformes e Mensalidades não apresentaram divergências relevantes.
- Q: A listagem de Turmas também deve refletir apenas 2 estados? → A: Sim. A listagem deve exibir apenas **Ativa** ou **Fechada**; a alternância legada de turma ativa/inativa não é um estado de negócio visível e não deve ser oferecida ao usuário.

## Product Experience Principles Applied *(mandatory)*

### Applied Principles

- **PE-102** — O propósito de cada card e campo fica explícito: os rótulos dos campos do relatório usam a mesma nomenclatura dos cadastros (ex.: "Telefone Secundário", "Situação da Turma", "Subetapa"), reduzindo dúvida sobre o dado exibido.
- **PE-203** — O peso visual reflete a prioridade: o cabeçalho do grupo destaca o valor agrupado e a contagem, enquanto as linhas ficam dedicadas apenas aos dados de detalhe.
- **PE-204** — Conteúdos logicamente relacionados continuam agrupados visualmente por entidade relacionada (Aluno, Matrícula, Turma, Ano Letivo, Etapa, Escola etc.), inclusive com o novo campo Subetapa dentro do grupo Etapa.
- **PE-405** — Preferências salvas antes dos ajustes de campos continuam recuperáveis: campos renomeados/removidos são tratados de forma previsível, sem impedir a abertura e o uso do relatório.
- **PE-601 / PE-602 / PE-603** — A reordenação funciona em mouse e toque, sem perder funcionalidade em telas menores; as setas permanecem como alternativa e as áreas de interação continuam adequadas ao toque.
- **PE-805** — O agrupamento apoia a exploração de grandes volumes: o usuário pode organizar por um campo sem precisar poluir o detalhe com a coluna repetida, e pode optar por exibi-la quando quiser.
- **PE-902** — Toda funcionalidade é utilizável por teclado: a reordenação mantém alternativa por setas (subir/descer) além do arrastar e soltar.
- **PE-904** — Componentes interativos comunicam claramente o estado: item arrastado, posição de destino e opção de exibir/ocultar coluna do agrupamento são visualmente evidentes.
- **PE-905** — Linguagem simples e objetiva nos rótulos, descrições dos cards e mensagens (ex.: explicar que agrupar não exige marcar o campo como coluna e que a coluna do agrupamento pode ser ocultada do detalhe).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Campos das entidades coerentes com os cadastros (Priority: P1)

Um profissional monta relatórios de diferentes entidades e percebe que os campos oferecidos correspondem exatamente aos dados e nomes usados nos cadastros, sem opções redundantes ou sem dados. Por exemplo, ao relatar Alunos Matriculados, ele vê os telefones do aluno (WhatsApp e Telefone Secundário), a situação da matrícula e a situação da turma (Ativa ou Fechada), além da Subetapa quando aplicável.

**Why this priority**: Sem campos corretos, os relatórios exibem colunas vazias ou confusas, e filtros/agrupamentos deixam de corresponder à realidade do cadastro. É a base de confiança no construtor.

**Independent Test**: Em cada entidade do pacote essencial, conferir os rótulos e valores dos campos listados contra o cadastro correspondente; verificar na pré-visualização e no PDF que os valores aparecem preenchidos e formatados corretamente.

**Acceptance Scenarios**:

1. **Given** a entidade Alunos Matriculados, **When** o usuário abre "Colunas e Ordenação" no grupo Aluno, **Then** vê "WhatsApp" e "Telefone Secundário" (não vê "Telefone Celular"), e o valor de Telefone Secundário corresponde ao telefone secundário do aluno.
2. **Given** a entidade Alunos Matriculados, **When** o usuário abre o grupo Matrícula, **Then** não existe "Matrícula Ativa"; existe "Situação da Matrícula" e os demais campos da matrícula.
3. **Given** a entidade Alunos Matriculados, **When** o usuário abre o grupo Turma, **Then** não existe "Turma Ativa"; existe "Situação da Turma" com exatamente duas opções de filtro: Ativa e Fechada.
4. **Given** uma turma fechada e outra não fechada, **When** o relatório de Alunos Matriculados é gerado, **Then** os registros da turma fechada exibem "Fechada" e os da turma não fechada exibem "Ativa" em coluna, filtro, agrupamento, pré-visualização e PDF.
5. **Given** a entidade Turmas, **When** o usuário abre o grupo Turma, **Then** existe um único campo "Situação da Turma" (Ativa/Fechada), sem os campos separados "Turma Ativa" e "Turma Fechada".
6. **Given** a entidade Alunos Matriculados com matrícula que possui Subetapa, **When** o usuário abre o grupo Etapa, **Then** existe o campo "Subetapa" e, na pré-visualização/PDF, o nome da Subetapa é exibido corretamente.
7. **Given** a entidade Alunos Matriculados ou Responsáveis com filtro de Etapa ou Ano Letivo aplicado, **When** o usuário abre o filtro de Subetapa, **Then** são oferecidas apenas Subetapas pertencentes às Etapas compatíveis com os filtros aplicados.
8. **Given** a entidade Responsáveis, **When** o usuário abre o grupo Etapa, **Then** existe o campo "Subetapa" preenchido a partir da matrícula de referência do aluno; os telefones do responsável (Celular, Fixo e WhatsApp) permanecem disponíveis.
9. **Given** a entidade Turmas, **When** o usuário consulta os campos da turma, **Then** são exibidas as Subetapas vinculadas à turma (quando existirem), com nomes legíveis.
10. **Given** a entidade Profissionais, **When** o usuário abre o grupo Pessoa, **Then** vê "WhatsApp" e "Telefone Secundário", sem "Telefone Celular" e sem "Telefone Fixo" (esses permanecem na entidade Responsáveis).
11. **Given** a entidade Ocorrências, **When** o usuário visualiza ou filtra por "Tipo de Ocorrência", **Then** as únicas opções são "Positiva" e "Negativa", e os valores exibidos na pré-visualização/PDF são "Positiva" ou "Negativa"; "Disciplinar" e "Pedagógica" nunca são oferecidos nem exibidos.
12. **Given** uma turma com turnos cadastrados, **When** o relatório exibe a coluna Turnos, **Then** o texto mostra os nomes dos turnos (ex.: "Manhã", "Tarde") e nunca "[object Object]"; o mesmo vale para turnos legados salvos como texto simples.
13. **Given** uma turma com dias de funcionamento cadastrados (inclusive registros legados), **When** o relatório exibe "Dias de Funcionamento", **Then** os dias aparecem com nomes canônicos (ex.: "Segunda-feira, Terça-feira"), sem códigos ou abreviações cruas.
14. **Given** a entidade Entregas de Uniformes ou Mensalidades, **When** o usuário abre seus campos, **Then** não há campos de "ativo" redundantes e os demais campos permanecem coerentes com os cadastros.

---

### User Story 2 - Reordenar colunas arrastando e soltando (Priority: P1)

Ao montar o relatório, o usuário quer colocar uma coluna em outra posição sem clicar várias vezes nas setas. Ele arrasta a alça da coluna (por exemplo, a penúltima) e solta na posição desejada (por exemplo, a 2ª), e a nova ordem é aplicada imediatamente na pré-visualização, no PDF e ao salvar a preferência.

**Why this priority**: A reordenação é uma tarefa frequente e o modelo atual de cliques repetidos torna a montagem lenta e frustrante.

**Independent Test**: Com 5 colunas selecionadas, arrastar a 4ª para a 2ª posição em um único gesto; conferir a ordem na lista, na pré-visualização e no PDF.

**Acceptance Scenarios**:

1. **Given** o subcard "Ordem das Colunas" com várias colunas, **When** o usuário arrasta uma coluna pela alça e a solta em outra posição, **Then** a coluna é movida diretamente para a posição de destino em um único movimento, sem remover a seleção das demais.
2. **Given** o arraste em andamento, **When** o usuário move o ponteiro/toque sobre a lista, **Then** há indicação visual clara do item arrastado e da posição de inserção.
3. **Given** uma reordenação concluída, **When** a pré-visualização e o PDF são gerados, **Then** as colunas aparecem exatamente na nova ordem.
4. **Given** o usuário está em um dispositivo com tela sensível ao toque, **When** arrasta uma coluna pela alça, **Then** a reordenação funciona sem acionar a rolagem da página.
5. **Given** o usuário prefere teclado ou não consegue arrastar, **When** utiliza as setas ↑/↓, **Then** a coluna é movida uma posição por vez e a ordem também é aplicada na pré-visualização e no PDF.
6. **Given** uma coluna removida pelo X, **When** a remoção ocorre, **Then** as demais colunas mantêm a ordem relativa existente.
7. **Given** o relatório está em processo de exportação, **When** o usuário tenta reordenar, **Then** a interação fica desabilitada como os demais controles.

---

### User Story 3 - Agrupar sem duplicar a coluna do agrupamento no detalhe (Priority: P1)

O usuário quer um relatório de alunos por turma agrupado por Turma, sem que a Turma apareça repetida em cada linha do detalhe. Ele escolhe "Agrupar por: Turma", vê os blocos por turma com a contagem de registros e as linhas contendo apenas os demais campos. Se desejar, marca uma opção para exibir também a coluna Turma nas linhas.

**Why this priority**: O agrupamento é o principal recurso para relatórios resumidos por turma/etapa; exigir a coluna no detalhe polui o resultado e impede o caso de uso mais comum.

**Independent Test**: Em Alunos Matriculados, selecionar apenas Nome do Aluno e Data de Nascimento, definir "Agrupar por: Turma" e conferir que a pré-visualização e o PDF agrupam por turma sem coluna Turma no detalhe; marcar a opção de exibir e conferir que a coluna reaparece.

**Acceptance Scenarios**:

1. **Given** uma entidade selecionada, **When** o usuário abre "Agrupar por", **Then** são oferecidos todos os campos agrupáveis da entidade (além de "Nenhum"), independentemente de estarem ou não marcados como coluna.
2. **Given** apenas as colunas Nome do Aluno e Data de Nascimento selecionadas, **When** o usuário escolhe "Agrupar por: Turma", **Then** o agrupamento é aceito (sem mensagem de erro), a pré-visualização exibe cabeçalhos de grupo por turma com a quantidade de registros e as linhas mostram apenas Nome do Aluno e Data de Nascimento.
3. **Given** o mesmo agrupamento, **When** o usuário exporta o PDF, **Then** o PDF contém um bloco por turma com cabeçalho e contagem, e as linhas trazem apenas as colunas de detalhe (sem a coluna Turma repetida).
4. **Given** um agrupamento ativo, **When** o usuário consulta o card Ordenação e Agrupamento, **Then** vê a opção "Exibir a coluna do agrupamento nos detalhes" desmarcada por padrão.
5. **Given** o agrupamento por Turma com a coluna Turma também selecionada, **When** a opção de exibir a coluna do agrupamento está desmarcada, **Then** a Turma aparece apenas no cabeçalho do grupo, não nas linhas; ao marcar a opção, a Turma passa a aparecer também nas linhas da pré-visualização e do PDF.
6. **Given** um campo usado no agrupamento que estava marcado como coluna, **When** o usuário desmarca esse campo em Colunas, **Then** o agrupamento permanece ativo (o campo continua disponível para agrupar) e a coluna deixa de aparecer no detalhe.
7. **Given** o usuário troca a entidade do relatório, **When** a nova entidade não possui o campo de agrupamento anterior, **Then** o agrupamento é limpo e a pré-visualização é atualizada sem erro.
8. **Given** o relatório com agrupamento e a opção de exibir a coluna definida, **When** o usuário salva ou atualiza uma preferência, **Then** a configuração de agrupamento e a escolha de exibir/ocultar a coluna são persistidas e restauradas ao usar/editar a preferência.
9. **Given** registros com valor vazio no campo de agrupamento, **When** o relatório é agrupado por esse campo, **Then** esses registros são exibidos em um grupo identificado como "—", sem erro.
10. **Given** colunas selecionadas para ordenação, **When** o usuário define "Ordenar por", **Then** continua sendo possível ordenar apenas por colunas selecionadas, e a ordenação é aplicada dentro de cada grupo.

---

### User Story 4 - Situação da turma com apenas dois estados no sistema (Priority: P3)

Usuários e relatórios veem a situação da turma apenas como Ativa (aberta) ou Fechada, sem o estado legado "Inativa". A listagem de Turmas e os relatórios usam a mesma definição, evitando dúvida sobre qual status vale.

**Why this priority**: Alinha a terminologia e evita inconsistência entre a listagem e os relatórios; pode ser entregue de forma independente dos relatórios.

**Independent Test**: Abrir a listagem de Turmas e conferir que turmas não fechadas exibem "Ativa" e turmas fechadas exibem "Fechada"; verificar que não existe ação de tela para alternar turma ativa/inativa e que os relatórios usam os mesmos dois valores.

**Acceptance Scenarios**:

1. **Given** a listagem de Turmas, **When** uma turma está fechada, **Then** o status exibido é "Fechada".
2. **Given** a listagem de Turmas, **When** uma turma não está fechada (inclusive se tiver marcação legada de inatividade), **Then** o status exibido é "Ativa", nunca "Inativa".
3. **Given** a página de Turmas, **When** o usuário procura uma ação para ativar/inativar turma, **Then** essa ação não é oferecida.
4. **Given** os relatórios de Alunos Matriculados e Turmas, **When** o usuário filtra ou agrupa por Situação da Turma, **Then** apenas "Ativa" e "Fechada" são oferecidas e os resultados são consistentes com a listagem.

---

### Edge Cases

- Preferências salvas antes desta mudança podem conter campos removidos/renomeados (ex.: "Matrícula Ativa", "Turma Ativa", "Turma Fechada", "Telefone Celular" em Profissionais, "Telefone Celular" em Aluno). Ao abrir/usar/editar essas preferências, o sistema deve descartar ou adaptar esses campos sem erro, mantendo os demais válidos.
- Preferências salvas antes desta mudança não possuem a opção de exibir/ocultar a coluna do agrupamento; ao carregá-las, o padrão deve ser ocultar a coluna no detalhe (quando houver agrupamento).
- Um campo de agrupamento pode não ser uma coluna selecionada; a contagem do grupo e o cabeçalho devem funcionar nesse cenário.
- Um campo de agrupamento selecionado como coluna e a opção de ocultar marcada: a coluna não deve aparecer na contagem de colunas exibidas (pré-visualização/PDF) nem no aviso de excesso de colunas do PDF, sem afetar a lista de colunas selecionadas no construtor.
- Se o usuário remover todas as colunas, a pré-visualização orienta a selecionar ao menos uma coluna, mantendo o campo de agrupamento se ainda válido para a entidade.
- Arrastar e soltar sem mover (soltar na mesma posição) não altera a ordem nem dispara atualização desnecessária.
- Arrastar uma coluna durante o carregamento da pré-visualização funciona; o resultado final deve refletir a ordem mais recente.
- Turnos podem estar salvos como objetos ou como textos legados; ambos devem ser formatados em nomes legíveis.
- Dias de funcionamento podem conter registros legados em formato reduzido (chave/sigla) ou vazio; devem ser normalizados para os nomes canônicos ou exibidos como "—".
- Turmas com Subetapa vazia ou sem Subetapas cadastradas na Etapa exibem "—"/vazio de forma consistente, sem erro.
- Uma turma marcada como fechada e com marcação legada de inatividade deve ser classificada como "Fechada" (prioridade do fechamento).
- Entidades sem relação com Etapa/Subetapa (Entregas de Uniformes e Mensalidades) não devem exibir campos de Subetapa.
- O tipo de ocorrência é restrito a Positiva/Negativa; registros legados inexistentes/fora desse domínio não devem criar opções "Disciplinar"/"Pedagógica" na interface de relatórios.

## Requirements *(mandatory)*

### Functional Requirements

**Campos e catálogo das entidades**

- **FR-001**: A entidade Alunos Matriculados MUST oferecer, no grupo Aluno, o campo "Telefone Secundário" com o telefone secundário do aluno, mantendo "WhatsApp"; o campo "Telefone Celular" MUST NOT ser oferecido nessa entidade.
- **FR-002**: A entidade Alunos Matriculados MUST NOT oferecer o campo "Matrícula Ativa"; a situação da matrícula continua disponível pelo campo "Situação da Matrícula".
- **FR-003**: A entidade Alunos Matriculados MUST substituir "Turma Ativa" por "Situação da Turma", com exatamente dois valores possíveis: Ativa e Fechada.
- **FR-004**: A entidade Turmas MUST oferecer um único campo "Situação da Turma" (Ativa/Fechada), removendo os campos separados "Turma Ativa" e "Turma Fechada".
- **FR-005**: A entidade Turmas MUST oferecer o campo de Subetapas da turma, com os nomes das Subetapas vinculadas, quando existirem.
- **FR-006**: As entidades Alunos Matriculados e Responsáveis MUST oferecer o campo "Subetapa" no grupo Etapa, preenchido a partir da matrícula correspondente.
- **FR-007**: O filtro de Subetapa MUST oferecer apenas Subetapas pertencentes às Etapas/Anos compatíveis com os filtros de Etapa e Ano Letivo já aplicados, quando presentes.
- **FR-008**: A entidade Profissionais MUST oferecer "WhatsApp" e "Telefone Secundário", removendo "Telefone Celular" e "Telefone Fixo" dessa entidade; a entidade Responsáveis MUST manter seus campos de telefone próprios (Celular, Fixo e WhatsApp).
- **FR-009**: A entidade Ocorrências MUST exibir e filtrar o campo "Tipo de Ocorrência" exclusivamente com os valores Positiva e Negativa; "Disciplinar" e "Pedagógica" MUST NOT ser oferecidos nem exibidos nos relatórios.
- **FR-010**: Os valores do campo Turnos MUST ser exibidos como nomes de turno legíveis, tanto para registros estruturados quanto para registros legados em texto, sem jamais exibir representação de objeto (`[object Object]`).
- **FR-011**: Os valores do campo Dias de Funcionamento MUST ser exibidos com nomes canônicos de dias da semana (ex.: "Segunda-feira"), normalizando registros legados.
- **FR-012**: As entidades Entregas de Uniformes e Mensalidades MUST permanecer sem campos de "ativo" redundantes; demais campos não devem sofrer alteração funcional por esta feature.
- **FR-013**: Os campos de Situação da Turma MUST refletir o status de fechamento da turma: turma fechada → "Fechada"; turma não fechada → "Ativa" (mesmo que exista marcação legada de inatividade).
- **FR-014**: Preferências de relatório salvas antes desta feature MUST permanecer utilizáveis: campos removidos/renomeados devem ser descartados/adaptados de forma previsível na leitura, sem impedir a abertura, pré-visualização, edição ou exportação, mantendo os campos válidos restantes.

**Reordenação de colunas**

- **FR-015**: O usuário MUST conseguir reordenar as colunas selecionadas arrastando e soltando uma coluna diretamente para qualquer posição da lista, em um único gesto, sem precisar clicar repetidamente nas setas.
- **FR-016**: O arraste MUST funcionar com mouse e com interação por toque, sem acionar a rolagem da página durante o gesto.
- **FR-017**: Durante o arraste, a interface MUST indicar visualmente o item que está sendo movido e a posição de destino.
- **FR-018**: As setas ↑/↓ MUST permanecer disponíveis como alternativa acessível e por teclado, movendo uma posição por acionamento, e o botão X MUST continuar removendo apenas a coluna escolhida sem afetar a seleção das demais.
- **FR-019**: A ordem resultante MUST ser refletida imediatamente na lista, na pré-visualização, no PDF e nas preferências salvas/atualizadas.
- **FR-020**: A reordenação MUST ficar indisponível enquanto uma exportação estiver em andamento, assim como os demais controles do construtor.

**Agrupamento**

- **FR-021**: "Agrupar por" MUST oferecer todos os campos agrupáveis da entidade selecionada, além de "Nenhum", independentemente de esses campos estarem marcados como coluna.
- **FR-022**: O sistema MUST aceitar um campo de agrupamento que não esteja entre as colunas selecionadas, tanto na validação quanto na pré-visualização, contagem de grupos e exportação em PDF.
- **FR-023**: Quando houver agrupamento ativo, por padrão a coluna do campo agrupado MUST ser omitida das linhas de detalhe (pré-visualização e PDF), aparecendo apenas no cabeçalho de cada grupo junto com a contagem de registros.
- **FR-024**: Quando houver agrupamento ativo, MUST existir a opção "Exibir a coluna do agrupamento nos detalhes", desmarcada por padrão; quando marcada, a coluna do campo agrupado MUST aparecer também nas linhas de detalhe da pré-visualização e do PDF.
- **FR-025**: Desmarcar como coluna um campo que está sendo usado no agrupamento MUST NOT limpar o agrupamento; a coluna deixa de aparecer no detalhe, mas o agrupamento permanece ativo.
- **FR-026**: "Ordenar por" MUST continuar restrito às colunas selecionadas, e a ordenação MUST ser aplicada dentro de cada grupo.
- **FR-027**: A escolha de exibir/ocultar a coluna do agrupamento MUST ser persistida junto com a preferência de relatório e restaurada ao usar ou editar a preferência.
- **FR-028**: Os cabeçalhos de grupo e as contagens exibidos na pré-visualização e no PDF MUST continuar refletindo todos os registros filtrados do grupo, mesmo quando a coluna do agrupamento estiver oculta no detalhe.
- **FR-029**: O aviso de densidade do PDF (excesso de colunas) MUST considerar apenas as colunas de fato exibidas no relatório, descontando a coluna do agrupamento quando ocultada.

**Situação da Turma no sistema**

- **FR-030**: A listagem de Turmas MUST exibir apenas "Ativa" ou "Fechada" como situação, nunca "Inativa".
- **FR-031**: A interface MUST NOT oferecer ação para alternar uma turma entre ativa e inativa; o estado legado de ativação não é um estado de negócio visível nesta feature.
- **FR-032**: A listagem de Turmas e os relatórios MUST usar a mesma definição de situação da turma (fechada vs. não fechada).

### Key Entities

- **Configuração de relatório**: entidade escolhida, filtros, colunas selecionadas (com ordem), ordenação, agrupamento e opção de exibir/ocultar a coluna do agrupamento no detalhe.
- **Preferência de relatório da escola**: configuração salva com nome, reutilizável por usuários da mesma escola; deve persistir também a opção de exibição da coluna do agrupamento e permanecer compatível com configurações antigas.
- **Catálogo de entidades e campos**: definição dos campos oferecidos por Alunos Matriculados, Turmas, Profissionais, Responsáveis, Ocorrências, Entregas de Uniformes e Mensalidades, com rótulos alinhados aos cadastros.
- **Situação da Turma**: estado de negócio binário derivado do fechamento da turma: Ativa (aberta) ou Fechada.
- **Subetapa**: subdivisão de uma Etapa de Ensino vinculada à matrícula do aluno e/ou à composição da turma; exibida como campo/filtro nos relatórios que possuem grupo Etapa.
- **Turno**: nome legível do turno da turma (ex.: Manhã, Tarde, Noite, Integral), exibido no relatório como lista formatada.
- **Grupo de linhas do relatório**: agrupamento visual por um campo agrupável, com cabeçalho contendo valor do grupo e contagem de registros, podendo omitir a coluna correspondente das linhas de detalhe.
- **Ordem das colunas**: sequência ordenada de colunas selecionadas, alterável por arrastar e soltar ou por setas.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% dos campos exibidos nas entidades do pacote essencial correspondem aos rótulos/dados dos cadastros; 0 ocorrências de "Telefone Celular" no grupo Aluno, 0 ocorrências de "Telefone Celular"/"Telefone Fixo" em Profissionais, 0 ocorrências de "Matrícula Ativa" em Alunos Matriculados e 0 ocorrências de "Turma Ativa"/"Turma Fechada" como campos separados em Turmas.
- **SC-002**: Em um relatório de Alunos Matriculados agrupado por Turma com a opção de exibição desmarcada, a coluna Turma aparece 0 vezes nas linhas de detalhe (pré-visualização e PDF) e exatamente 1 vez no cabeçalho de cada grupo, com a contagem correta de registros.
- **SC-003**: Reordenar uma coluna da penúltima para a 2ª posição exige 1 único arraste (contra N cliques de seta), preservando todas as colunas selecionadas e refletindo a ordem na pré-visualização e no PDF.
- **SC-004**: 100% das preferências de relatório salvas antes desta feature abrem sem erro após os ajustes de campos, mantendo os campos ainda válidos e descartando/adaptando os obsoletos.
- **SC-005**: "Situação da Turma" apresenta exatamente 2 valores (Ativa e Fechada) em filtros, colunas, agrupamentos, pré-visualização, PDF e listagem de Turmas; 0 ocorrências de "Inativa" como situação exibida.
- **SC-006**: O campo "Tipo de Ocorrência" apresenta exclusivamente Positiva e Negativa; 0 ocorrências de "Disciplinar" ou "Pedagógica".
- **SC-007**: Um usuário consegue concluir a reordenação de colunas apenas com teclado (setas) e um usuário de toque consegue concluir a mesma reordenação por arraste, sem perda de funcionalidade.
- **SC-008**: 0 ocorrências de `[object Object]` ou representações cruas de códigos de dia em Turnos e Dias de Funcionamento em pré-visualização/PDF; 100% dos turnos e dias exibidos com nomes legíveis.
- **SC-009**: O filtro de Subetapa retorna apenas Subetapas compatíveis com a Etapa/Ano selecionados, e 100% dos relatórios de Alunos Matriculados, Responsáveis e Turmas com Subetapa/Subetapas exibem os nomes corretos quando existirem.
- **SC-010**: Todos os fluxos existentes de filtros, paginação, exportação em PDF (limite de linhas), permissões e preferências continuam funcionando sem regressão.

## Assumptions

- A base é o construtor de relatórios customizados entregue na spec 060; nenhuma nova entidade é adicionada ao pacote essencial.
- "Situação da Turma" significa única e exclusivamente: **Fechada** (quando a turma está fechada) ou **Ativa** (quando não está fechada). O conceito legado de ativação da turma continua existindo internamente apenas por compatibilidade com o funcionamento atual do sistema, sem ser exposto como estado de negócio nesta feature; não há remoção de estrutura de dados nesta entrega.
- O estado legado "Inativa" deixa de ser exibido na listagem e nos relatórios; a limpeza de código morto de alternância de turma ativa/inativa faz parte da entrega, sem alterar permissões ou regras de fechamento existentes.
- O agrupamento padrão oculta a coluna agrupada no detalhe; a exibição é opt-in por meio de opção no card de Ordenação e Agrupamento, persistida na preferência.
- "Agrupar por" é livre para todos os campos agrupáveis da entidade; "Ordenar por" permanece restrito às colunas selecionadas, conforme decisão do usuário.
- Campos de Subetapa só se aplicam a entidades com grupo Etapa e dados de Subetapa (Alunos Matriculados, Responsáveis e Turmas); Entregas de Uniformes e Mensalidades não recebem Subetapa nesta entrega.
- O domínio de ocorrências no sistema é e permanece Positiva/Negativa; "Disciplinar" e "Pedagógica" não fazem parte do domínio atual e não devem aparecer nos relatórios. Não há alteração nos dados de ocorrências nesta feature.
- Turnos e Dias de Funcionamento podem conter registros legados em formatos diferentes; o relatório deve formatar ambos para os nomes canônicos sem exigir conversão prévia dos dados existentes.
- A entrega reaproveita os componentes e padrões existentes do construtor de relatórios, incluindo a alternativa por teclado para reordenação; não são introduzidos novos padrões de interface ou de arquitetura.
- Permissões, escopo por escola, auditoria de preferências e demais regras da spec 060 permanecem inalterados.
