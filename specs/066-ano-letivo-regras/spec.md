# Feature Specification: Regras de Situação e Encerramento do Ano Letivo

**Feature Branch**: `066-ano-letivo-regras`

**Created**: 2026-12-30

**Status**: Draft

**Input**: User description: "Estrutura Acadêmica - Calendários

Ao criar um novo ano letivo, foi possível criar o mesmo "Em planejamento". Isso é o correto, quando existe ano letivo ativo e quer planejar o sistema para o próximo ano.
Porém, mesmo com o ano letivo antigo com a situação "Ativo", foi possível Ativar o novo ano letivo, ficando os 2 anos ativos. Isso não está correto e é um erro grave.

Tentei criar o ano letivo diretamente como "Ativo", pois o sistema me dá essa opção, mas ao criar, ele é alterado para a situação de "Em planejamento". No caso, se houver um ano letivo ativo, a opção "Ativo" para criar um novo não deve existir. Só deve ser possível criar em planejamento.

Aproveitando, o Encerramento do ano letivo ativo, só pode ser possível se todas as turmas do ano em questão estão Fechadas. Se houver uma turma aberta, o sistema deve bloquear o encerramento, alertando que ainda existem turmas abertas e informando quais turmas estão abertas.

OBS: O ano Letivo não se encerra quando a data de término configurada para ele chega. O mesmo só será encerrado quando realizado a ação de encerrar."

## Product Experience Principles Applied *(mandatory)*

### Applied Principles

- **PE-101** — A tela de Calendários mantém seu objetivo de gerenciar anos letivos, calendários e eventos; as novas regras de situação impedem ações incoerentes e deixam claro o que pode ser feito em cada ano.
- **PE-102** — O estado de cada ano letivo (Ativo, Em planejamento, Encerrado) e as ações disponíveis para ele devem ser compreendidos rapidamente, inclusive quando uma ação está impedida.
- **PE-103** — As ações válidas ("Novo Ano Letivo", "Ativar", "Encerrar") permanecem identificáveis, enquanto ações inválidas no contexto atual não são oferecidas ou são bloqueadas com explicação objetiva.
- **PE-402** — Bloqueios informam o problema e o próximo passo: ao tentar ativar com outro ano ativo, orientar a encerrar o ano ativo atual; ao tentar encerrar com turmas abertas, listar as turmas e orientar a fechá-las.
- **PE-501** — Ao criar um novo ano letivo com ano ativo existente, o formulário orienta que o novo ano será criado em planejamento, sem oferecer uma opção que não se aplica.
- **PE-601** — As mensagens de bloqueio, a lista de turmas abertas e o formulário de criação permanecem visíveis e operáveis em qualquer dispositivo.
- **PE-602** — Formulário, avisos e listas de turmas se adaptam de larguras de celular até desktop sem rolagem horizontal nem perda de informação.
- **PE-901** — A situação dos anos letivos, os bloqueios e as listas de turmas abertas são comunicados por texto e estrutura, não apenas por cor.
- **PE-904** — Ações disponíveis mantêm rótulo e propósito claros; quando impedidas, o motivo e o próximo passo são explícitos.
- **PE-905** — Mensagens usam linguagem simples, objetiva e orientada ao próximo passo.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Garantir um único ano letivo ativo por escola (Priority: P1)

Um profissional responsável pela estrutura acadêmica mantém a escola com um único ano letivo ativo por vez. Ao criar um novo ano enquanto já existe um ano ativo, o formulário oferece apenas a situação "Em planejamento" (a opção "Ativo" não existe nesse contexto). Ao tentar ativar um ano em planejamento enquanto outro ano ainda está ativo, o sistema bloqueia a ativação e orienta a encerrar o ano ativo antes. Quando não há nenhum ano ativo, é possível criar um ano diretamente como "Ativo", e ele é salvo como "Ativo" de fato, sem ser alterado silenciosamente para "Em planejamento".

**Why this priority**: O cenário reportado é um erro grave: duas situações "Ativo" simultâneas comprometem todo o restante do sistema, que assume um único ano letivo ativo. A criação direta como "Ativo" sendo convertida para "Em planejamento" também contradiz a escolha do usuário.

**Independent Test**: Partindo de uma escola com um ano ativo (ex.: 2026) e um ano em planejamento (ex.: 2027), abrir o formulário de novo ano letivo e verificar que "Ativo" não é oferecido; tentar ativar 2027 e verificar o bloqueio com orientação para encerrar 2026; depois encerrar 2026 (com as turmas fechadas) e ativar 2027 com sucesso. Em uma escola sem ano ativo, criar um ano como "Ativo" e confirmar que ele permanece "Ativo".

**Acceptance Scenarios**:

1. **Given** a escola possui um ano letivo com situação "Ativo" (ex.: 2026), **When** o profissional abre o formulário "Novo Ano Letivo", **Then** a única situação oferecida para criação é "Em planejamento" (a opção "Ativo" não é exibida) e o ano criado é salvo como "Em planejamento".
2. **Given** a escola não possui nenhum ano letivo ativo, **When** o profissional cria um ano letivo escolhendo a situação "Ativo", **Then** o ano é salvo com situação "Ativo" e permanece assim (não é convertido para "Em planejamento").
3. **Given** a escola possui um ano ativo (ex.: 2026) e um ano em planejamento (ex.: 2027), **When** o profissional tenta ativar 2027, **Then** o sistema bloqueia a ativação, mantém 2027 como "Em planejamento" e informa que já existe um ano letivo ativo (identificando-o), orientando a encerrá-lo antes de ativar o novo ano.
4. **Given** o cenário anterior e um profissional com tentativa de ativar o ano 2027 por qualquer caminho ou interface, **When** a operação é submetida, **Then** o sistema recusa a ativação, permanece com um único ano ativo e nenhum registro é alterado.
5. **Given** o ano ativo (2026) foi encerrado conforme as regras de encerramento, **When** o profissional ativa o ano em planejamento (2027), **Then** a ativação é concluída com sucesso e 2027 passa a ser o único ano ativo da escola.
6. **Given** dois anos ativos legados na mesma escola (dados existentes anteriores à correção), **When** o profissional visualiza a tela, **Then** o sistema sinaliza a inconsistência, impede novas ativações enquanto houver mais de um ativo e permite encerrar os anos ativos (respeitando a regra de turmas fechadas) até restar um único ativo.

---

### User Story 2 - Bloquear o encerramento do ano letivo com turmas abertas (Priority: P1)

Um profissional tenta encerrar o ano letivo ativo. Se todas as turmas daquele ano estão com status "Fechada", o sistema permite concluir o encerramento após confirmação. Se houver qualquer turma ainda não fechada, o sistema bloqueia o encerramento, mantém o ano como "Ativo" e informa que ainda existem turmas abertas, listando nominalmente quais são essas turmas para que o profissional possa fechá-las antes de tentar novamente.

**Why this priority**: O encerramento de um ano letivo com turmas abertas deixa pendências acadêmicas em um período que deixa de aceitar alterações. O bloqueio com a lista das turmas abertas é o caminho para o profissional resolver a pendência.

**Independent Test**: Com um ano letivo ativo contendo uma ou mais turmas não fechadas, acionar "Encerrar" e verificar que o sistema não altera a situação do ano e exibe a lista das turmas abertas. Fechar todas as turmas e repetir: o encerramento é concluído com confirmação.

**Acceptance Scenarios**:

1. **Given** um ano letivo ativo com pelo menos uma turma cujo status não é "Fechada", **When** o profissional aciona "Encerrar" e confirma a intenção, **Then** o sistema bloqueia o encerramento, mantém o ano como "Ativo" e informa que ainda existem turmas abertas, listando o nome de cada turma aberta.
2. **Given** um ano letivo ativo cujas turmas estão todas com status "Fechada", **When** o profissional aciona "Encerrar" e confirma, **Then** o ano letivo passa para a situação "Encerrado".
3. **Given** um ano letivo ativo com várias turmas abertas, **When** o bloqueio é exibido, **Then** a mensagem apresenta a quantidade e todos os nomes das turmas abertas, de forma legível e acessível (inclusive em celular e com nomes longos ou muitos itens).
4. **Given** uma tentativa de encerrar um ano ativo com turmas abertas por qualquer caminho ou interface, **When** a operação é submetida, **Then** o sistema recusa o encerramento no servidor, mantém a situação "Ativo" e nenhum dado é alterado.
5. **Given** o cenário de bloqueio exibido, **When** o profissional fecha a última turma aberta do ano e tenta encerrar novamente, **Then** o encerramento é permitido normalmente.
6. **Given** um ano letivo ativo sem nenhuma turma cadastrada, **When** o profissional aciona "Encerrar" e confirma, **Then** o encerramento é permitido (não há turmas abertas).

---

### User Story 3 - Encerramento somente por ação explícita, sem mudança automática pela data (Priority: P2)

O ano letivo permanece com a situação "Ativo" mesmo após a data de término configurada. Ele só muda para "Encerrado" quando a ação de encerrar é executada. A data de término é apenas um dado informativo do período letivo e não dispara mudança de situação.

**Why this priority**: Evita que o sistema feche anos letivos sozinho e deixa explícito o comportamento esperado para que regras de encerramento e datas não se confundam.

**Independent Test**: Com um ano letivo ativo cuja data de término já passou, abrir a tela e verificar que ele continua "Ativo" e que nenhuma mudança de situação ocorreu; somente após a ação de encerrar (com todas as turmas fechadas) ele se torna "Encerrado".

**Acceptance Scenarios**:

1. **Given** um ano letivo ativo cuja data de término configurada já passou, **When** o sistema é acessado ou consultado, **Then** ele continua com a situação "Ativo", sem qualquer alteração automática.
2. **Given** o cenário anterior, **When** o profissional aciona a ação de encerrar com todas as turmas fechadas e confirma, **Then** o ano letivo passa para "Encerrado".
3. **Given** um ano letivo ativo com data de término futura, **When** o profissional aciona a ação de encerrar com todas as turmas fechadas e confirma, **Then** o encerramento é permitido (a data não impede o encerramento manual).

---

### User Story 4 - Manter ações coerentes com a situação do ano e preservar o restante do módulo (Priority: P2)

As ações exibidas para cada ano letivo fazem sentido com a situação atual: anos em planejamento podem ser ativados (quando não há outro ativo) ou excluídos; o ano ativo pode ser encerrado (quando todas as turmas estão fechadas); anos encerrados podem ser reativados conforme o comportamento existente. Mudanças de situação são registradas na auditoria como já ocorre hoje. Nada muda para Calendários, Eventos, permissões ou outras telas.

**Why this priority**: Evita regressões no restante do módulo e garante coerência das ações disponíveis com os novos bloqueios.

**Independent Test**: Percorrer as ações de cada situação de ano letivo, verificando as disponibilidades, o registro de auditoria das mudanças de situação concluídas e que calendários/eventos continuam funcionando sem alteração.

**Acceptance Scenarios**:

1. **Given** um ano letivo em planejamento sem outro ano ativo, **When** o profissional visualiza o ano, **Then** a ação "Ativar" está disponível e a ação "Encerrar" não é oferecida para ano em planejamento.
2. **Given** um ano letivo ativo, **When** o profissional visualiza o ano, **Then** a ação "Encerrar" está disponível e a ação "Ativar" não é oferecida.
3. **Given** uma mudança de situação concluída com sucesso (ativar ou encerrar), **When** a operação termina, **Then** a alteração fica registrada na auditoria com usuário, escola, data/hora, entidade e situação anterior/nova, conforme o padrão existente.
4. **Given** um bloqueio de criação, ativação ou encerramento, **When** a operação é recusada, **Then** nenhum dado é alterado e o registro de auditoria de sucesso não é criado.
5. **Given** a criação, edição, exibição e exclusão de calendários e eventos de um ano letivo, **When** o profissional utiliza essas funcionalidades, **Then** elas continuam funcionando sem alteração nas regras atuais.

---

### Edge Cases

- Escola com um ano ativo e um em planejamento: criar outro ano em planejamento segue a regra existente de permitir apenas um em planejamento; a opção "Ativo" continua ausente.
- Escola sem ano ativo com um ano em planejamento: o ano em planejamento pode ser ativado normalmente (não há outro ativo) e a criação de novo ano pode oferecer "Ativo" e "Em planejamento", salvando exatamente a situação escolhida.
- Dois anos ativos legados na mesma escola: o sistema não corrige automaticamente, sinaliza a inconsistência, bloqueia novas ativações enquanto houver mais de um ativo e permite encerrar os ativos (com a regra de turmas fechadas) até restar um único ativo.
- Ano ativo com todas as turmas fechadas, mas com turma inativa ou excluída: apenas turmas existentes no ano que não estejam com status "Fechada" contam como abertas; turmas inexistentes ou excluídas não bloqueiam.
- Ano ativo com muitas turmas abertas ou com nomes longos: a mensagem lista todas as turmas abertas de forma navegável e legível, sem cortar nomes ou esconder itens em larguras de celular.
- Turma reaberta (deixou de estar "Fechada") entre a abertura da confirmação de encerramento e a confirmação: o sistema revalida no momento da ação e recusa o encerramento, informando as turmas abertas.
- Duas pessoas tentam ativar anos em planejamento diferentes ao mesmo tempo na mesma escola: apenas uma ativação é aceita; a outra é recusada com a mensagem de que já existe ano ativo.
- Ativação ou encerramento acionado enquanto outra pessoa alterou a situação do ano: o sistema revalida o estado atual antes de concluir e informa o motivo se a operação não for mais válida.
- Data de término do ano letivo já passou: a situação permanece "Ativo" indefinidamente até a ação manual de encerrar; nenhuma rotina, agendamento ou carregamento de tela muda a situação.
- Tentativa de criar ano letivo diretamente como "Ativo" quando já existe outro ano ativo, por qualquer caminho: a criação é recusada pelo sistema; a opção "Ativo" não é oferecida na interface e não há conversão silenciosa para outra situação.
- Superadmin com "Todas as escolas" selecionado: o bloqueio de ano único ativo e as regras de encerramento são por escola; ao escolher uma escola específica, valem apenas os anos e turmas dela.
- Escola sem dados de turmas ou com falha ao consultar turmas ao encerrar: o encerramento não deve ser concluído sem confirmação de que todas as turmas estão fechadas; o sistema informa que não foi possível verificar as turmas.
- Dispositivos móveis (320px ou mais): formulário de criação, mensagens de bloqueio e lista de turmas abertas permanecem legíveis e operáveis sem rolagem horizontal.

## Requirements *(mandatory)*

### Functional Requirements

#### Unicidade do ano letivo ativo

- **FR-001**: Cada escola DEVE possuir no máximo um ano letivo com situação "Ativo" em qualquer momento.
- **FR-002**: Quando a escola já possuir um ano letivo "Ativo", o formulário de criação de novo ano letivo NÃO DEVE oferecer a situação "Ativo"; a única situação de criação oferecida nesse contexto DEVE ser "Em planejamento".
- **FR-003**: Quando a escola não possuir nenhum ano letivo ativo, o formulário de criação PODE oferecer as situações "Em planejamento" e "Ativo", e a situação escolhida DEVE ser persistida exatamente como selecionada, sem conversão silenciosa.
- **FR-004**: A criação de um novo ano letivo como "Ativo" DEVE ser recusada quando a escola já possuir outro ano letivo ativo, sem gravar registro.
- **FR-005**: A ativação de um ano em planejamento DEVE ser permitida somente quando a escola não possuir outro ano letivo ativo; havendo outro ativo, a ativação DEVE ser bloqueada com mensagem clara que identifica o ano ativo existente e orienta a encerrá-lo antes de ativar o novo ano.
- **FR-006**: As regras de unicidade do ano ativo, criação e ativação DEVEM ser validadas no sistema de forma autoritativa, independentemente da interface, de modo que nenhuma tentativa por qualquer caminho resulte em dois anos ativos ou em alteração parcial de dados.
- **FR-007**: Após o encerramento do ano ativo, a ativação do ano em planejamento DEVE ser concluída com sucesso, passando a ser o único ano ativo da escola.
- **FR-008**: Se a escola já possuir mais de um ano letivo ativo (situação legada), o sistema NÃO DEVE alterá-los automaticamente; DEVE sinalizar a inconsistência, impedir novas ativações enquanto houver mais de um ativo e permitir encerrar os anos ativos conforme a regra de turmas fechadas até restar um único ativo.
- **FR-009**: A unicidade do ano ativo é por escola; ações em uma escola não podem bloquear nem alterar anos letivos de outra escola.

#### Encerramento do ano letivo

- **FR-010**: A ação de encerrar um ano letivo DEVE ser aplicada somente a um ano letivo com situação "Ativo"; anos em planejamento não podem ser encerrados (podem ser ativados ou excluídos conforme regras existentes).
- **FR-011**: O encerramento de um ano letivo ativo DEVE ser permitido somente quando todas as turmas vinculadas a esse ano letivo existirem com o status "Fechada".
- **FR-012**: Havendo pelo menos uma turma vinculada ao ano letivo cujo status não seja "Fechada", o sistema DEVE bloquear o encerramento e manter o ano letivo com situação "Ativo".
- **FR-013**: Ao bloquear o encerramento, o sistema DEVE informar que ainda existem turmas abertas e listar o nome de todas as turmas abertas do ano em questão (com a quantidade), de forma legível também em telas pequenas e acessível a tecnologias assistivas.
- **FR-014**: A validação de turmas abertas no encerramento DEVE ser feita no sistema de forma autoritativa, inclusive revalidando o estado atual no momento da ação, de modo que nenhuma tentativa por qualquer caminho encerre um ano com turmas abertas.
- **FR-015**: Se não houver nenhuma turma vinculada ao ano letivo, o encerramento DEVE ser permitido (não existem turmas abertas).
- **FR-016**: Se não for possível verificar a situação das turmas do ano no momento do encerramento, o encerramento NÃO DEVE ser concluído e o sistema DEVE informar que não foi possível verificar as turmas.
- **FR-017**: Após todas as turmas estarem "Fechada", a nova tentativa de encerramento DEVE ser permitida normalmente, mediante confirmação.
- **FR-018**: O encerramento concluído com sucesso DEVE registrar a mudança de situação ("Ativo" para "Encerrado") na auditoria com usuário, escola, data/hora, entidade e valores anterior/novo.

#### Data de término e ações por situação

- **FR-019**: A passagem da data de término configurada do ano letivo NÃO DEVE alterar sua situação; o ano permanece "Ativo" até a execução explícita da ação de encerrar.
- **FR-020**: Nenhuma rotina automática, agendamento, carregamento de tela ou cálculo DEVE encerrar ano letivo com base na data de término.
- **FR-021**: A data de término NÃO deve impedir o encerramento manual do ano letivo quando as demais condições forem atendidas (seja futura, atual ou passada).
- **FR-022**: As ações exibidas para cada ano letivo DEVEM ser coerentes com sua situação: "Ativar" somente para ano em planejamento (com a condição de não haver outro ativo), "Encerrar" somente para ano ativo, e as ações existentes de reativar ano encerrado e excluir permanecem como hoje.
- **FR-023**: Quando uma ação estiver impedida, a interface DEVE comunicar o impedimento e o próximo passo de forma visível, sem depender apenas de cor ou de dica em hover, funcionando também em dispositivos de toque.
- **FR-024**: O sistema DEVE revalidar as regras no servidor no momento de criar, ativar e encerrar, refletindo o estado atual mesmo que a tela esteja desatualizada; em recusa, nenhum dado é alterado.

#### Permissões, auditoria e apresentação

- **FR-025**: As regras novas NÃO DEVEM alterar as permissões existentes do módulo de Estrutura Acadêmica/Calendários; usuários sem permissão continuam impedidos pelas regras atuais e tentativas indevidas seguem recusadas pelo sistema.
- **FR-026**: Mudanças de situação concluídas com sucesso DEVEM continuar sendo registradas na auditoria com usuário, escola, data/hora, operação, entidade e situação anterior/nova; bloqueios não devem gerar registro de sucesso nem alterar dados.
- **FR-027**: Mensagens de bloqueio, formulário de criação e lista de turmas abertas DEVEM funcionar em todos os breakpoints suportados (320px até desktop), sem rolagem horizontal e sem perda de informação, em Light Mode e Dark Mode.
- **FR-028**: O bloqueio de encerramento com lista de turmas abertas DEVE ser apresentado em componente de feedback/diálogo oficial do Design System, com título, descrição, quantidade e nomes das turmas, permitindo ao usuário fechar o aviso e agir.
- **FR-029**: A criação, edição, exibição e exclusão de calendários e eventos NÃO DEVEM ser alteradas por esta funcionalidade.

### Key Entities *(include if feature involves data)*

- **Ano Letivo**: período letivo de uma escola, com descrição, data de início, data de término e situação (`Ativo`, `Em planejamento` ou `Encerrado`). Atributos-chave: identificação da escola, descrição, datas, situação. Regras: no máximo um `Ativo` por escola; situação escolhida na criação é persistida sem conversão; mudança de situação só por ação explícita, nunca pela data de término.
- **Turma**: configuração de turma vinculada a um ano letivo e a uma escola, com nome e status que inclui `Fechada` (fechamento acadêmico). Usada para decidir se o encerramento do ano letivo é permitido: qualquer turma vinculada ao ano que não esteja `Fechada` bloqueia o encerramento e é listada no aviso.
- **Transição de Situação do Ano Letivo**: operação de criar como `Ativo` ou `Em planejamento`, ativar (`Em planejamento` → `Ativo`), encerrar (`Ativo` → `Encerrado`) e reativar (`Encerrado` → `Em planejamento`, comportamento existente). Regras: ativar exige ausência de outro `Ativo` na mesma escola; encerrar exige ano `Ativo` e todas as turmas `Fechada`; toda transição concluída é auditada.
- **Mensagem de Bloqueio**: comunicação ao usuário com o motivo do impedimento e o próximo passo; no encerramento bloqueado, inclui a quantidade e os nomes de todas as turmas abertas do ano.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 0 cenários resultam em dois anos letivos ativos na mesma escola, por qualquer caminho (interface ou chamada direta); 100% das tentativas de criar ou ativar um segundo ano ativo são recusadas sem alterar dados.
- **SC-002**: Em 100% das aberturas do formulário de novo ano letivo com um ano ativo existente, a opção "Ativo" está ausente e apenas "Em planejamento" é oferecida; o ano criado é salvo como "Em planejamento".
- **SC-003**: Em 100% das criações de ano letivo como "Ativo" quando não existe outro ano ativo, o ano é salvo como "Ativo" e permanece assim (0 conversões silenciosas para "Em planejamento").
- **SC-004**: Em 100% das tentativas de ativar um ano em planejamento enquanto existe outro ano ativo, a operação é bloqueada, 0 registros são alterados e a mensagem identifica o ano ativo existente e orienta a encerrá-lo.
- **SC-005**: Após o encerramento do ano ativo, em 100% dos casos a ativação do ano em planejamento é concluída com sucesso e a escola volta a ter exatamente um ano ativo.
- **SC-006**: Em 100% das tentativas de encerrar ano letivo com pelo menos uma turma não fechada, o encerramento é bloqueado, 0 situações são alteradas e a mensagem lista todas as turmas abertas (quantidade e nomes) corretamente.
- **SC-007**: Em 100% dos encerramentos com todas as turmas fechadas (ou sem turmas), o ano letivo passa para "Encerrado" após confirmação.
- **SC-008**: Em 100% dos casos em que a data de término passou, o ano letivo continua "Ativo" até a ação manual de encerrar (0 encerramentos automáticos).
- **SC-009**: Usuários que tentam ativar ou encerrar em situação impedida compreendem o motivo e o próximo passo pela mensagem exibida (validável em teste de compreensão com 100% dos participantes identificando o problema e a ação necessária).
- **SC-010**: Mensagens, lista de turmas abertas e formulário de criação funcionam em larguras de 320px até desktop, em Light Mode e Dark Mode, sem rolagem horizontal e sem perda de informação; auditoria registra todas as transições concluídas.
- **SC-011**: 0 permissões existentes são alteradas e 100% dos fluxos atuais de Calendários, Eventos, reativar ano encerrado e excluir ano continuam funcionando sem regressão.

## Assumptions

- "Ano letivo ativo" refere-se ao ano com situação `Ativo` na tabela de anos letivos da escola; a unicidade é por escola, não global entre escolas.
- Existe no máximo um ano letivo em planejamento por escola conforme regra já existente no sistema; a criação de novo ano em planejamento quando já existe um em planejamento permanece bloqueada como hoje (não faz parte do escopo alterar essa regra).
- Quando não há ano ativo, a criação direta como "Ativo" é permitida e deve ser persistida como "Ativo"; a conversão silenciosa observada hoje é um defeito a corrigir.
- A ativação de um ano em planejamento não encerra automaticamente o ano ativo anterior; o sistema bloqueia e orienta o usuário a encerrar o ano ativo primeiro, preservando o controle explícito sobre o encerramento.
- "Turma fechada" significa a turma vinculada ao ano letivo com status `Fechada` (fechamento acadêmico já existente). Qualquer turma vinculada ao ano que não esteja `Fechada` é considerada aberta para fins de encerramento, independentemente de estar ativa ou inativa.
- O encerramento do ano letivo é permitido quando não há turmas vinculadas ao ano (conjunto vazio de turmas abertas).
- Encerrar é uma ação exclusiva do ano letivo com situação `Ativo`; anos em planejamento não são encerrados e anos encerrados continuam seguindo o fluxo existente de reativação para planejamento.
- A data de término do ano letivo é apenas informativa para o período letivo; não há rotina automática de encerramento por data e o encerramento manual pode ocorrer antes ou depois da data de término.
- A revalidação das regras acontece no servidor em cada operação (criar, ativar, encerrar), seguindo a constituição do projeto; falhas de verificação bloqueiam a operação de forma segura (fail-closed).
- As permissões existentes do módulo de Calendários/Estrutura Acadêmica continuam sendo as únicas necessárias; nenhum novo recurso de permissão é criado.
- As mensagens de bloqueio usam os componentes oficiais de feedback/diálogo e tokens do Design System, sem novos padrões visuais, novas bibliotecas ou novas telas.
- O estado legado com mais de um ano ativo pode existir em bases atuais; o sistema não corrige automaticamente esses dados, apenas orienta e permite a regularização encerrando os anos ativos excedentes.
- Dados de backend necessários já existem (situação do ano letivo e status `Fechada` das turmas); não são necessárias novas tabelas nem migração de dados.
