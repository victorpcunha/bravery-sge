# Feature Specification: Cópia Automática de Etapas e Subetapas ao Criar Novo Ano Letivo

**Feature Branch**: `067-copia-etapas-ano-letivo`

**Created**: 2026-12-30

**Status**: Draft

**Input**: User description: "Estrutura Acadêmica - Etapas

Ao criar um novo ano letivo, na aba de Calendários, foi possível criar o mesmo "Em planejamento". Isso é o correto, quando existe ano letivo ativo e quer planejar o sistema para o próximo ano.

Porém, as Etapas de Ensino foram todas removidas para o novo ano letivo. As Etapas e Subetapas devem ser "copiadas" para o próximo ano letivo, para evitar retrabalho dos profissionais das escolas. Caso alguma etapa e/ou subetapa tenha sido removida para o novo ano letivo, por parte da escola, o profissional deve remover a mesma nas configurações."

## Product Experience Principles Applied *(mandatory)*

### Applied Principles

- **PE-101** — A tela de Etapas mantém seu objetivo único de configurar etapas e subetapas da escola; a cópia automática elimina o retrabalho de reconfigurar tudo no novo ano letivo.
- **PE-102** — O profissional compreende rapidamente que o novo ano letivo já inicia com a configuração de etapas e subetapas herdada do ano de referência, sem precisar procurar ou refazer o cadastro.
- **PE-402** — Falhas na cópia informam o problema e o próximo passo (tentar novamente), sem deixar o novo ano letivo criado pela metade ou sem etapas de forma silenciosa.
- **PE-501** — Quando não há etapas de referência para copiar, o novo ano inicia vazio e a tela de Etapas evidencia que a configuração deve ser feita pela escola.
- **PE-601** — O retorno da criação do ano letivo e a visualização das etapas copiadas permanecem visíveis e operáveis em qualquer dispositivo.
- **PE-602** — Mensagens e telas de Etapas continuam adaptáveis de celular a desktop, sem rolagem horizontal e sem perda de informação.
- **PE-901** — A confirmação da cópia e a indicação de etapas ativas/inativas são comunicadas por texto e estrutura, não apenas por cor.
- **PE-905** — Mensagens usam linguagem simples e objetiva ("etapas e subetapas copiadas do ano anterior"), sem termos técnicos internos.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Novo ano letivo já nasce com as etapas e subetapas copiadas (Priority: P1)

Um profissional responsável pela estrutura acadêmica cria um novo ano letivo (ex.: 2027, "Em planejamento", enquanto 2026 está "Ativo"). Ao acessar a tela de Etapas com o novo ano selecionado, todas as etapas de ensino e subetapas configuradas no ano de referência já estão presentes, com os mesmos nomes, códigos, tipos e situação (ativa/inativa), sem nenhuma ação adicional de configuração.

**Why this priority**: É o problema central reportado. Sem a cópia, o novo ano letivo fica com todas as etapas e subetapas vazias e os profissionais precisam reconfigurar tudo manualmente, gerando retrabalho e risco de inconsistência.

**Independent Test**: Em uma escola com ano letivo ativo contendo etapas ativas/inativas e subetapas, criar um novo ano letivo em planejamento e abrir a tela de Etapas selecionando o novo ano. Verificar que todas as etapas e subetapas aparecem exatamente como no ano de referência, sem nenhuma ação extra.

**Acceptance Scenarios**:

1. **Given** uma escola com ano letivo ativo (ex.: 2026) que possui etapas de ensino e subetapas configuradas, **When** o profissional cria um novo ano letivo (ex.: 2027 "Em planejamento"), **Then** o novo ano letivo recebe automaticamente cópias de todas as etapas e de todas as subetapas do ano de referência, mantendo código, nome, tipo e situação (ativa/inativa).
2. **Given** o cenário anterior, **When** o profissional abre a tela de Etapas e seleciona o novo ano letivo, **Then** todas as etapas e subetapas copiadas são exibidas imediatamente, sem exigir qualquer ação de cópia ou seleção.
3. **Given** uma escola que cria um ano letivo diretamente com situação "Ativo" (quando não há outro ano ativo) e possui um ano letivo anterior com etapas configuradas, **When** o novo ano é criado, **Then** as etapas e subetapas também são copiadas para ele.
4. **Given** uma escola com etapas copiadas no novo ano, **When** o profissional compara com o ano de referência, **Then** a quantidade e os nomes das etapas e subetapas são idênticos aos do ano de referência, e as etapas que estavam inativas permanecem inativas.

---

### User Story 2 - Configuração copiada é independente e a remoção é feita nas configurações (Priority: P1)

Após a cópia, a escola decide que não quer algumas etapas ou subetapas no novo ano letivo. O profissional desativa a etapa ou exclui/edita a subetapa na própria tela de Etapas (configurações), usando os controles já existentes. Essa remoção afeta somente o novo ano letivo: o ano de origem permanece intacto. Da mesma forma, alterações posteriores no ano de origem não mudam o que foi copiado.

**Why this priority**: A cópia automática só é segura se cada ano letivo tiver configuração própria. Se a remoção em um ano afetasse o outro, a escola perderia a configuração do ano vigente. Também atende diretamente à orientação do usuário de que cabe à escola remover o que não quiser no novo ano.

**Independent Test**: Com etapas copiadas para o novo ano, desativar uma etapa e excluir uma subetapa no novo ano e verificar que o ano de referência mantém essas etapas/subetapas inalteradas. Em seguida, criar um terceiro ano letivo a partir do novo ano e confirmar que as etapas/subetapas removidas não são copiadas para ele.

**Acceptance Scenarios**:

1. **Given** um novo ano letivo com etapas e subetapas copiadas, **When** o profissional desativa uma etapa no novo ano, **Then** a etapa fica inativa apenas no novo ano e continua ativa no ano de referência.
2. **Given** o cenário anterior, **When** o profissional exclui ou edita uma subetapa no novo ano, **Then** a subetapa do ano de referência não é alterada nem excluída.
3. **Given** o novo ano após remoções, **When** o profissional cria outro ano letivo posterior (ex.: 2028), **Then** a cópia para o ano mais novo reflete a configuração atual do ano que serve de referência, e as etapas/subetapas removidas não reaparecem.
4. **Given** o ano de referência, **When** o profissional altera a configuração dele após a cópia, **Then** o novo ano já copiado não é alterado.
5. **Given** o fluxo de criação de um novo ano letivo, **When** o profissional abre o formulário, **Then** não existe etapa de seleção de etapas/subetapas para copiar: a cópia é automática e a remoção do que não interessa é feita depois, nas configurações do novo ano.

---

### User Story 3 - Origem da cópia é previsível em qualquer situação da escola (Priority: P2)

O sistema escolhe de forma previsível qual ano letivo serve de referência para a cópia. Quando existe um ano letivo ativo com etapas configuradas, ele é a referência. Quando não existe ano ativo (ou o ano ativo não possui etapas cadastradas), o sistema usa o ano letivo da mesma escola com etapas configuradas mais recente. Quando não há nenhuma etapa cadastrada em nenhum ano da escola, o novo ano é criado normalmente e começa vazio, sem erro.

**Why this priority**: Garante comportamento previsível e evita falhas ou cópias inesperadas em escolas novas, escolas com anos encerrados ou escolas que já têm mais de um ano cadastrado.

**Independent Test**: Criar um novo ano em uma escola sem ano ativo, mas com um ano encerrado contendo etapas, e confirmar que as etapas do ano encerrado são copiadas. Depois, em uma escola sem nenhuma etapa cadastrada, criar um novo ano e confirmar que ele é criado vazio, com orientação para configurar.

**Acceptance Scenarios**:

1. **Given** uma escola com ano letivo ativo contendo etapas configuradas, **When** um novo ano letivo é criado, **Then** a origem da cópia é o ano ativo.
2. **Given** uma escola sem ano letivo ativo, mas com um ano letivo encerrado ou anterior contendo etapas configuradas, **When** um novo ano letivo é criado, **Then** as etapas e subetapas são copiadas do ano letivo da mesma escola com etapas configuradas mais recente.
3. **Given** uma escola com ano ativo sem nenhuma etapa configurada e outro ano anterior com etapas, **When** um novo ano letivo é criado, **Then** a cópia usa o ano anterior com etapas configuradas, evitando um novo ano vazio.
4. **Given** uma escola sem nenhuma etapa de ensino cadastrada em qualquer ano letivo, **When** o profissional cria um novo ano letivo, **Then** o ano é criado normalmente, sem etapas copiadas, sem erro, e a tela de Etapas mantém o estado vazio orientando o cadastro pela escola.
5. **Given** uma escola com etapas configuradas em outra escola vizinha, **When** um novo ano letivo é criado na escola atual, **Then** somente as etapas da própria escola são consideradas como origem; nenhuma configuração de outra escola é copiada.

---

### User Story 4 - Criação, cópia e feedback formam uma única operação confiável (Priority: P2)

O profissional cria o novo ano letivo e recebe um retorno claro de que as etapas e subetapas foram copiadas (ou de que não havia etapas de referência). Se a cópia não puder ser concluída, o novo ano letivo não é criado pela metade: o sistema informa o problema e orienta a tentar novamente. A operação respeita as permissões existentes e fica registrada na auditoria.

**Why this priority**: Evita um ano letivo criado com etapas incompletas ou silenciosamente vazias, que é exatamente o defeito reportado. Também preserva a rastreabilidade e a segurança já existentes no módulo.

**Independent Test**: Simular falha na cópia durante a criação do ano letivo e verificar que o ano não permanece criado sem as etapas, e que a mensagem orienta tentar novamente. Em uma criação bem-sucedida, verificar o retorno informando a cópia e o registro na auditoria.

**Acceptance Scenarios**:

1. **Given** uma criação de ano letivo com etapas de referência disponíveis, **When** a operação é concluída, **Then** o profissional recebe um retorno confirmando que as etapas e subetapas foram copiadas, informando as quantidades.
2. **Given** uma criação de ano letivo com etapas de referência disponíveis, **When** a cópia não pode ser concluída por qualquer motivo, **Then** o ano letivo não é criado sem as etapas (nenhum estado parcial é deixado), o sistema informa que não foi possível copiar e orienta tentar novamente.
3. **Given** uma criação de ano letivo sem etapas de referência, **When** a operação é concluída, **Then** o profissional recebe o retorno normal de criação e o novo ano inicia vazio, sem mensagem de erro.
4. **Given** um usuário sem permissão para criar ano letivo, **When** tenta criar um ano letivo por qualquer caminho, **Then** a operação continua bloqueada pelas regras existentes e nenhuma cópia é executada.
5. **Given** uma criação de ano letivo concluída com cópia, **When** a auditoria é consultada, **Then** o registro da configuração copiada no novo ano letivo existe com usuário, escola, data/hora, entidade e operação, e os registros do ano de origem não constam como alterados.

---

### Edge Cases

- Escola sem nenhum ano letivo anterior: o novo ano é criado sem etapas, sem erro, e a tela de Etapas mostra o estado vazio com orientação para configurar.
- Ano de referência com etapas, mas sem subetapas: somente as etapas são copiadas.
- Ano de referência com etapas inativas e/ou subetapas vinculadas a elas: a cópia preserva fielmente a situação (ativa/inativa) e as subetapas existentes.
- Ano de referência com muitas etapas e subetapas: todas são copiadas de uma vez, na mesma operação de criação, sem exigir múltiplas ações.
- Criação bloqueada pelas regras existentes de ano letivo (ex.: já existe ano em planejamento, situação inválida, dados inválidos): nenhuma cópia é executada e nenhum dado é alterado.
- Tentativa de criar ano letivo por outro caminho ou interface: a cópia também acontece de forma automática e autoritativa no sistema, ou a criação é recusada conforme as regras existentes.
- Duplicidade: se uma etapa do novo ano já existir para o mesmo código (ex.: reprocessamento ou tentativa repetida), a cópia não cria duplicatas; a configuração existente é preservada.
- Alteração simultânea das etapas do ano de referência enquanto o novo ano é criado: a cópia representa a configuração do momento da criação; o ano de origem não é bloqueado nem alterado.
- Falha durante a cópia (ex.: erro inesperado no meio do processo): nenhum registro parcial é deixado no novo ano e o ano letivo não é criado; o usuário pode tentar novamente.
- Edição, ativação, encerramento ou reativação de um ano letivo existente não dispara cópia de etapas.
- Anos letivos já criados antes desta funcionalidade e que estão com etapas vazias não são alterados automaticamente; a escola configura ou usa os controles atuais.
- Superadmin com visão de várias escolas: a origem e o destino da cópia pertencem sempre à mesma escola selecionada; nunca há cópia entre escolas diferentes.
- Remoção de uma etapa ou subetapa no novo ano: a etapa é desativada e a subetapa excluída/editada pelos controles existentes da tela de Etapas, sem afetar o ano de origem.
- Dispositivos móveis (320px ou mais): o retorno da criação e a tela de Etapas com as etapas copiadas permanecem legíveis e operáveis sem rolagem horizontal.

## Requirements *(mandatory)*

### Functional Requirements

#### Cópia automática ao criar ano letivo

- **FR-001**: Ao criar um novo ano letivo para uma escola, o sistema DEVE copiar automaticamente para o novo ano a configuração de etapas de ensino e subetapas de um ano letivo de referência da mesma escola.
- **FR-002**: A cópia DEVE incluir todas as etapas de ensino do ano de referência, preservando código, nome, tipo e situação (ativa/inativa).
- **FR-003**: Para cada etapa copiada, o sistema DEVE copiar todas as subetapas vinculadas a ela no ano de referência, preservando seus nomes e a relação com a etapa correspondente no novo ano.
- **FR-004**: Cada etapa e subetapa copiada DEVE ser um registro próprio do novo ano letivo, independente do registro de origem; a cópia não pode compartilhar o mesmo registro entre anos letivos.
- **FR-005**: A cópia DEVE acontecer na criação do ano letivo tanto para situação "Em planejamento" quanto para situação "Ativo" (quando permitida), independentemente de qual tela ou caminho iniciou a criação.
- **FR-006**: A cópia DEVE ser automática e não pode exigir do usuário seleção de etapas/subetapas, confirmação adicional ou ação separada durante a criação do ano letivo.
- **FR-007**: A cópia NÃO DEVE ocorrer em edição, ativação, encerramento, reativação ou exclusão de ano letivo existente; essas operações permanecem como hoje.

#### Origem da cópia

- **FR-008**: O ano letivo de referência DEVE ser o ano letivo ativo da mesma escola que possua ao menos uma etapa de ensino cadastrada.
- **FR-009**: Quando a escola não possuir ano letivo ativo com etapas cadastradas, a referência DEVE ser o ano letivo da mesma escola com etapas cadastradas que tiver a data de início mais recente (incluindo anos planejamento, encerrados ou legados), excluindo o próprio novo ano.
- **FR-010**: Quando a escola não possuir nenhuma etapa de ensino cadastrada em nenhum ano letivo, a criação do novo ano letivo DEVE prosseguir normalmente sem cópia, sem erro, e o novo ano inicia vazio.
- **FR-011**: A origem da cópia DEVE ser sempre da mesma escola do novo ano letivo; nenhuma configuração de outra escola pode ser copiada ou alterada.
- **FR-012**: O ano letivo de origem NÃO DEVE ser alterado pela cópia (nenhum dado, situação de etapa ou subetapa é modificado nele).

#### Independência e remoção no novo ano

- **FR-013**: Alterações feitas no novo ano letivo (ativar/desativar etapa, editar ou excluir subetapa, adicionar nova subetapa) NÃO DEVEM afetar o ano letivo de origem, e vice-versa.
- **FR-014**: O profissional DEVE poder remover ou ajustar etapas e subetapas indesejadas no novo ano pelos controles já existentes da tela de Etapas (desativar etapa; editar ou excluir subetapa), sem etapa adicional no formulário de criação do ano letivo.
- **FR-015**: Uma cópia futura feita a partir do novo ano (ex.: criação de um ano posterior) DEVE refletir a configuração atual desse ano, incluindo as etapas desativadas e subetapas removidas ou editadas pela escola.

#### Integridade e prevenção de duplicidade

- **FR-016**: A criação do ano letivo e a cópia das etapas/subetapas DEVEM ser tratadas como uma única operação: se a cópia não puder ser concluída, o ano letivo NÃO DEVE permanecer criado sem as etapas, nem devem restar registros parciais copiados.
- **FR-017**: Em caso de falha na cópia, o sistema DEVE informar o problema de forma compreensível e orientar o usuário a tentar novamente; nenhum dado parcial é deixado.
- **FR-018**: A cópia NÃO DEVE gerar etapas duplicadas para o mesmo código dentro do novo ano letivo; se a etapa já existir no novo ano, a configuração existente é preservada e as subetapas não são duplicadas.
- **FR-019**: A cópia DEVE ser validada de forma autoritativa no sistema, de modo que qualquer criação de ano letivo resulte na mesma configuração copiada, independentemente da interface utilizada.

#### Retorno, auditoria, permissões e apresentação

- **FR-020**: Após a criação concluída, o sistema DEVE informar ao usuário que as etapas e subetapas foram copiadas, com as quantidades copiadas; quando não havia etapas de referência, deve informar que o ano foi criado sem etapas copiadas (sem tratar como erro).
- **FR-021**: A cópia DEVE ser registrada na auditoria com usuário, escola, data/hora, entidade e operação, identificando a criação das etapas e subetapas no novo ano letivo; recusas ou falhas não podem gerar registro de sucesso nem alterar dados.
- **FR-022**: A funcionalidade NÃO DEVE criar novas permissões nem alterar as permissões existentes: apenas usuários autorizados a criar ano letivo conseguem disparar a criação e a cópia; tentativas indevidas continuam recusadas pelo sistema.
- **FR-023**: As etapas e subetapas copiadas DEVEM aparecer na tela de Etapas ao selecionar o novo ano letivo, com os mesmos nomes, códigos, tipos e situação do ano de referência, sem ação adicional do usuário.
- **FR-024**: O retorno da criação e a tela de Etapas DEVEM continuar funcionando em todos os breakpoints suportados (320px até desktop), em Light Mode e Dark Mode, sem rolagem horizontal e sem perda de informação, comunicando estados por texto e estrutura além de cor.
- **FR-025**: Os fluxos existentes de Calendários, Eventos, criação/edição/exclusão de ano letivo, regras de unicidade do ano ativo e encerramento do ano letivo, bem como os demais controles da tela de Etapas, NÃO DEVEM ser alterados por esta funcionalidade.
- **FR-026**: Somente etapas de ensino e subetapas são copiadas; turmas, matrizes curriculares, calendários, eventos e demais configurações do ano letivo NÃO fazem parte da cópia.

### Key Entities *(include if feature involves data)*

- **Ano Letivo**: período letivo de uma escola (descrição, datas, situação). Entidade de destino da cópia e, quando existente com etapas, entidade de origem (ano ativo ou ano mais recente com etapas).
- **Etapa de Ensino**: configuração da escola para um ano letivo, identificada por código INEP, com nome, tipo e situação (ativa/inativa). Na cópia, cada etapa de origem gera uma nova etapa no novo ano letivo, com os mesmos dados e situação.
- **Subetapa**: subdivisão opcional de uma etapa de ensino, com nome próprio. Na cópia, cada subetapa de origem gera uma nova subetapa vinculada à etapa copiada correspondente no novo ano letivo.
- **Configuração de Etapas do Ano Letivo**: conjunto das etapas e subetapas de um ano letivo de uma escola. É copiado como um retrato independente no momento da criação do novo ano letivo; alterações posteriores em qualquer um dos anos não se propagam ao outro.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Em 100% das criações de ano letivo em escolas que possuem etapas de referência, o novo ano começa com a mesma quantidade e os mesmos nomes de etapas e subetapas do ano de referência, preservando códigos, tipos e situação (ativa/inativa).
- **SC-002**: 100% dos novos anos letivos criados com etapas de referência já exibem as etapas e subetapas na tela de Etapas sem nenhuma ação adicional de configuração ou cópia pelo usuário (0 etapas recadastradas manualmente para esse fim).
- **SC-003**: Em 100% das remoções ou alterações de etapas/subetapas feitas no novo ano, o ano de origem permanece inalterado (0 registros do ano de origem modificados).
- **SC-004**: Em 100% das criações bem-sucedidas, não existem etapas duplicadas por código nem subetapas duplicadas no novo ano letivo.
- **SC-005**: Em 0% dos casos uma falha de cópia deixa um ano letivo criado sem as etapas de referência ou com cópia parcial; em 100% das falhas o usuário recebe mensagem clara com orientação para tentar novamente.
- **SC-006**: Em 100% das escolas sem nenhuma etapa cadastrada em anos anteriores, a criação de novo ano letivo conclui com sucesso e o ano inicia vazio, sem mensagem de erro.
- **SC-007**: Em 100% das cópias realizadas a partir de um ano cuja configuração foi alterada (etapas desativadas ou subetapas removidas), a nova cópia reflete a configuração atual, sem ressuscitar itens removidos.
- **SC-008**: A criação com cópia acontece como uma única operação para o usuário: o retorno de confirmação com as quantidades é exibido imediatamente após a criação, sem etapa intermediária.
- **SC-009**: 100% das criações com cópia geram registros de auditoria completos (usuário, escola, data/hora, entidade, operação) para as etapas/subetapas copiadas, e 0 registros do ano de origem são marcados como alterados.
- **SC-010**: 0 permissões existentes são alteradas e 100% dos fluxos atuais de Calendários, Eventos, regras de ano letivo vigentes e configuração de Etapas continuam funcionando sem regressão.

## Assumptions

- "Copiar" etapas e subetapas significa criar registros independentes no novo ano letivo com os mesmos dados e situação do ano de referência, não compartilhar registros entre anos.
- A cópia é automática e obrigatória na criação de qualquer novo ano letivo; não há opção para pular a cópia no formulário. Se a escola não quiser determinada etapa/subetapa no novo ano, ela remove/ajusta pelos controles já existentes na tela de Etapas.
- O ano letivo de referência é preferencialmente o ano ativo da escola com etapas cadastradas; na falta dele, usa-se o ano letivo da mesma escola com etapas cadastradas de data de início mais recente. Se a escola nunca configurou etapas, nada é copiado.
- A cópia preserva a situação de cada etapa (ativa permanece ativa; inativa permanece inativa) e todas as subetapas existentes das etapas copiadas.
- O formulário de criação de ano letivo não ganha seleção de etapas nem novo botão de "copiar etapas"; a remoção do que não interessa é feita nas configurações do novo ano, conforme orientação do usuário.
- A cópia acontece somente na criação do ano letivo; anos já existentes com etapas vazias (anteriores a esta funcionalidade) não são preenchidos retroativamente e podem ser configurados pela escola.
- Criação do ano letivo e cópia das etapas são atômicas (tudo ou nada), seguindo o princípio de segurança do projeto: falhas bloqueiam a operação sem deixar estado parcial.
- Permissões existentes do módulo de Estrutura Acadêmica/Calendários/Etapas são suficientes; nenhum novo recurso de permissão é criado.
- A funcionalidade reaproveita as telas, mensagens e componentes oficiais do Design System, sem novas bibliotecas, novas telas ou novos padrões visuais.
- O módulo já dispõe das informações de etapas de ensino (código, nome, tipo, ativa) e subetapas (nome e vínculo com a etapa) por ano letivo; não há dados operacionais (turmas, matrizes, calendários, eventos) envolvidos na cópia.
- A validação das regras de criação e cópia ocorre de forma autoritativa no sistema, refletindo o estado atual da escola no momento da criação.
