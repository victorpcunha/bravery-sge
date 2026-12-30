# Feature Specification: Bloqueio de Criação e Cópia de Turmas em Ano Letivo Não Ativo

**Feature Branch**: `064-turmas-ano-planejamento`

**Created**: 2026-12-30

**Status**: Draft

**Input**: User description: "Turmas:

Ao acessar a tela de turmas e selecionar o ano letivo de 2027 no filtro, ( que está Em planejmaneto), o sistema apresenta que não há turmas para o ano letivo em questão e pede pra Copiar Turmas ou Criar uma nova. 
Não deve ser possível criar nova turma, pois o ano letivo anterior ainda está ativo. Inclusive, ao clicar em nova turma, o modal abre com o campo "Ano Letivo" selecionado e sem possibilidade de alteração, com o ano letivo de 2026, pois ainda está ativo.

Ou seja, a opção de Criar nova turma e/ou Copiar não deveria aparecer ainda e o sistema deveria informar o motivo. "

## Product Experience Principles Applied *(mandatory)*

### Applied Principles

- **PE-101** — A tela de Turmas mantém um único objetivo principal (gerenciar as turmas do ano letivo em contexto); quando o ano selecionado ainda não está ativo, a tela não oferece ações que criariam registros em outro ano.
- **PE-102** — Ao selecionar um ano em planejamento (ou encerrado), o propósito fica imediatamente compreensível: a tela explica por que não há turmas nem ações de criação/cópia naquele contexto.
- **PE-103** — As ações principais só aparecem quando são válidas para o ano em contexto; no ano ativo, "Nova Turma" e "Copiar Turmas" permanecem claramente identificáveis como hoje.
- **PE-402** — O bloqueio explica o problema e indica como resolvê-lo (concluir/encerrar o ano ativo atual e ativar o novo ano), sem deixar o usuário sem próximo passo.
- **PE-501** — O estado vazio do ano em planejamento/encerrado orienta o usuário sobre o que fazer, em vez de sugerir ações impossíveis.
- **PE-502** — O estado vazio distingue "ano sem turmas porque ainda não está ativo" de "busca/filtro sem resultado".
- **PE-601** — O bloqueio e a mensagem de motivo permanecem visíveis e compreensíveis em qualquer dispositivo.
- **PE-602** — Estado vazio, aviso e ações se adaptam de larguras de celular até desktop sem rolagem horizontal nem perda de informação.
- **PE-901** — A ausência das ações e o motivo não dependem apenas de cor; são comunicados por texto e estrutura visual.
- **PE-904** — Quando ações estão disponíveis, continuam com rótulo e propósito claros; quando indisponíveis, a ausência é explicada explicitamente.
- **PE-905** — Mensagens usam linguagem simples, objetiva e orientada ao próximo passo.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Ver a tela de um ano em planejamento sem ações inválidas e com o motivo claro (Priority: P1)

Um profissional acessa a tela de Turmas e seleciona no filtro de Ano Letivo um ano que está "Em planejamento" (por exemplo, 2027, enquanto 2026 ainda é o ano ativo). A tela não lista turmas porque ainda não existem, mas também não oferece "Nova Turma" nem "Copiar Turmas". Em vez disso, explica que o ano letivo está em planejamento e que turmas só podem ser criadas ou copiadas depois que o ano ativo atual for encerrado e o novo ano for ativado.

**Why this priority**: É o cenário reportado pelo usuário e o valor central da correção: impedir ações que criariam turmas no ano errado e informar o motivo.

**Independent Test**: Com uma escola que possui um ano ativo (ex.: 2026) e um ano em planejamento (ex.: 2027), selecionar o ano em planejamento no filtro e verificar: lista vazia, ausência dos botões "Nova Turma" e "Copiar Turmas" e exibição do motivo.

**Acceptance Scenarios**:

1. **Given** a escola possui ano letivo ativo (2026) e ano letivo em planejamento (2027), **When** o profissional seleciona 2027 no filtro de Ano Letivo, **Then** a lista de turmas de 2027 é exibida vazia (sem registros), os botões "Nova Turma" e "Copiar Turmas" não aparecem em nenhum ponto da tela (nem no estado vazio, nem em ações do cabeçalho) e a tela exibe mensagem informando que o ano letivo está em planejamento e que novas turmas só podem ser criadas ou copiadas após o encerramento do ano ativo (2026) e a ativação de 2027.
2. **Given** o cenário anterior, **When** o profissional observa o filtro de Ano Letivo, **Then** a situação de cada ano (Ativo, Em planejamento, Encerrado) é identificável junto à sua descrição, permitindo entender o contexto antes mesmo de selecionar.
3. **Given** a escola não possui nenhum ano letivo ativo e possui um ano em planejamento, **When** o profissional seleciona esse ano, **Then** as ações continuam ocultas e a mensagem informa que o ano está em planejamento e que é necessário ativá-lo para criar ou copiar turmas.
4. **Given** o ano em planejamento possua alguma turma legada listada, **When** o profissional visualiza a lista, **Then** "Nova Turma" e "Copiar Turmas" continuam ocultos e a tela exibe aviso informando que aquele ano está em planejamento e não aceita criação/cópia de turmas.
5. **Given** a tela de um ano em planejamento com o motivo exibido, **When** o profissional troca o filtro para o ano ativo (2026), **Then** os botões "Nova Turma" e "Copiar Turmas" voltam a aparecer conforme as permissões e a listagem de turmas do ano ativo é carregada.

---

### User Story 2 - Impedir criação de turma fora do ano letivo ativo (transição e proteção) (Priority: P1)

O profissional não consegue abrir o formulário de Nova Turma enquanto o ano em contexto não está ativo, nem salvar uma turma cujo ano letivo não esteja ativo. Quando o ano é finalmente ativado (após o encerramento do ano anterior), o fluxo normal de criação volta a funcionar e o formulário abre com o ano ativo, que é o único ano permitido para novas turmas.

**Why this priority**: Evita o comportamento confuso de abrir o modal de Nova Turma mostrando o ano ativo (2026) enquanto o usuário navegava por 2027; garante que a regra não dependa apenas da interface.

**Independent Test**: Tentar abrir "Nova Turma" em um ano em planejamento (botão ausente) e tentar salvar uma turma apontando para um ano não ativo (deve ser recusado com mensagem clara); depois ativar o ano de destino e confirmar que a criação funciona normalmente.

**Acceptance Scenarios**:

1. **Given** o filtro de Ano Letivo seleciona um ano em planejamento ou encerrado, **When** o profissional procura a ação "Nova Turma", **Then** ela não está disponível e o formulário de nova turma não pode ser aberto por essa tela.
2. **Given** um profissional com permissão de criar turmas e o ano ativo selecionado (ou filtro padrão no ano ativo), **When** aciona "Nova Turma", **Then** o modal abre normalmente com o Ano Letivo igual ao ano ativo da escola, bloqueado para alteração, como hoje.
3. **Given** uma tentativa de salvar uma nova turma vinculada a um ano letivo que não está ativo (em planejamento ou encerrado), **When** a operação é submetida, **Then** o sistema recusa a criação com mensagem clara informando que turmas só podem ser criadas em ano letivo ativo e nenhuma turma é gravada.
4. **Given** o modal de Nova Turma aberto enquanto o ano de destino estava ativo, **When** o ano é encerrado por outro usuário antes de salvar, **Then** ao tentar salvar o sistema recusa a criação e explica que o ano letivo não está mais ativo.
5. **Given** a escola encerra o ano ativo (2026) e ativa o ano seguinte (2027), **When** o profissional volta à tela de Turmas e seleciona 2027, **Then** 2027 passa a ser o ano ativo, os botões "Nova Turma" e "Copiar Turmas" reaparecem conforme as permissões e a mensagem de bloqueio desaparece.

---

### User Story 3 - Manter o comportamento do ano ativo e da cópia de turmas (Priority: P1)

No ano letivo ativo, a tela continua oferecendo "Nova Turma" e "Copiar Turmas" exatamente como definido na funcionalidade existente, respeitando permissões e o isolamento por escola. A cópia continua tendo como origem apenas anos encerrados e como destino apenas o ano ativo; nenhuma cópia pode gravar turmas em ano em planejamento ou encerrado.

**Why this priority**: Garante que a correção não quebre o fluxo existente de criação nem a Cópia de Turmas entre anos letivos.

**Independent Test**: No ano ativo, executar a criação de uma turma e uma cópia de turmas de um ano encerrado; conferir que ambos funcionam e que tentativas de cópia com destino em ano não ativo são recusadas.

**Acceptance Scenarios**:

1. **Given** o filtro no ano ativo e um perfil com permissão de criar turmas, **When** a tela carrega (com ou sem turmas), **Then** "Copiar Turmas" aparece ao lado de "Nova Turma" conforme a funcionalidade de cópia existente.
2. **Given** um perfil sem permissão de criar turmas, **When** acessa a tela, **Then** "Copiar Turmas" não aparece (regra de permissão existente) e "Nova Turma" mantém o comportamento atual de exibição, com a criação recusada pelo sistema; em um ano em planejamento, ambas as ações ficam ocultas pelo bloqueio de situação do ano.
3. **Given** um ano em planejamento, **When** se tenta executar uma cópia com destino nesse ano por qualquer meio, **Then** o sistema recusa a operação e nenhuma turma é criada.
4. **Given** um Superadmin com uma Unidade Escolar específica selecionada, **When** escolhe um ano em planejamento dessa escola no filtro, **Then** o bloqueio e o motivo são exibidos para aquela escola; na visão agregada "Todas as escolas", permanece o comportamento existente de orientar a selecionar uma unidade.
5. **Given** o bloqueio exibido no ano em planejamento, **When** o profissional consulta turmas de anos ativos ou encerrados pela troca de filtro, **Then** a navegação e a listagem continuam funcionando normalmente, sem alterar dados de nenhum ano.

---

### Edge Cases

- Escola com um ano ativo e vários anos em planejamento (cenário atípico): todos os anos em planejamento selecionáveis exibem o bloqueio com o motivo, e o ano ativo continua liberado.
- Escola com ano em planejamento e sem nenhum ano ativo: o bloqueio é exibido e o motivo orienta a ativar o ano letivo; não há indicação de ano ativo inexistente na mensagem.
- Escola com apenas anos encerrados e sem ano ativo: a tela do ano encerrado bloqueia criação/cópia e orienta a selecionar/ativar um ano ativo; a cópia mantém o alerta de pré-requisito existente quando acionada em contexto sem ano ativo.
- Ano em planejamento selecionado e busca textual preenchida: o estado vazio continua sendo o de bloqueio por situação do ano, sem sugerir criar/copiar; o texto de busca permanece visível e funcional após a ativação do ano.
- Filtro "Tipo" ou busca aplicados sobre um ano em planejamento: o bloqueio independe dos demais filtros.
- Ano em planejamento com turmas legadas: a lista é exibida, mas as ações de criação/cópia permanecem ocultas e o aviso de situação aparece; edição/exclusão de turmas existentes seguem as regras atuais do módulo.
- O status do ano selecionado muda enquanto a tela está aberta (ex.: ano em planejamento é ativado em outra aba/usuário): ao recarregar os dados ou reabrir a tela, o bloqueio some e as ações passam a aparecer, sem exigir logout.
- O status do ano ativo muda entre a abertura do modal de Nova Turma e o salvamento: o salvamento é recusado com mensagem específica, sem criar a turma.
- Usuário sem permissão de criar turmas acessando um ano em planejamento: não vê "Copiar Turmas" (regra existente) nem "Nova Turma" (bloqueio por situação do ano) e vê o mesmo motivo de situação do ano.
- Superadmin alternando entre "Todas as escolas" e uma escola específica: o estado de bloqueio é recalculado para a escola e o ano efetivamente selecionados; não há reaproveitamento de status de outra escola.
- Dispositivos móveis (320px ou mais): mensagem de motivo, estado vazio, filtro e listagem permanecem legíveis e operáveis, sem rolagem horizontal.
- Abertura do formulário de nova turma por outro caminho que não o botão (ex.: link direto/atalho): a validação de ano ativo continua impedindo salvar turma em ano não ativo.

## Requirements *(mandatory)*

### Functional Requirements

#### Contexto do ano letivo na tela de Turmas

- **FR-001**: A tela de Turmas DEVE considerar como "ano em contexto" o ano letivo selecionado no filtro de Ano Letivo; quando nenhum filtro estiver selecionado, o ano em contexto DEVE ser o ano letivo ativo da escola.
- **FR-002**: O filtro de Ano Letivo DEVE exibir, junto à descrição de cada ano, a sua situação (Ativo, Em planejamento, Encerrado), de forma legível também para tecnologias assistivas.
- **FR-003**: A tela de Turmas DEVE ocultar as ações "Nova Turma" e "Copiar Turmas" sempre que o ano em contexto não estiver ativo (situação "Em planejamento" ou "Encerrado"), tanto no estado vazio quanto nas ações do cabeçalho da listagem (inclusive quando houver turmas listadas).
- **FR-004**: As ações "Nova Turma" e "Copiar Turmas" DEVEM continuar visíveis e funcionando no ano ativo exatamente conforme as regras de permissão e de Cópia de Turmas já existentes.
- **FR-005**: Quando o ano em contexto estiver em planejamento, a tela DEVE exibir o motivo do bloqueio em linguagem simples, informando: (a) o ano letivo selecionado está em planejamento; (b) novas turmas só podem ser criadas ou copiadas depois que o ano letivo ativo atual for encerrado e o ano em planejamento for ativado (citando o ano ativo atual quando existir); (c) quando não houver ano ativo, orientando a ativá-lo.
- **FR-006**: Quando o ano em contexto estiver encerrado, a tela DEVE exibir o motivo do bloqueio informando que o ano está encerrado e orientando a selecionar o ano letivo ativo (ou ativar um ano) para criar ou copiar turmas.
- **FR-007**: O motivo do bloqueio DEVE ser exibido no estado vazio no lugar do texto que orienta criar/copiar turmas; quando houver turmas listadas no ano não ativo, o motivo DEVE ser exibido em aviso visível acima ou junto à listagem.
- **FR-008**: O estado vazio de um ano em planejamento/encerrado NÃO DEVE conter botões, links ou textos que sugiram "Nova Turma", "Copiar Turmas" ou cadastro de turmas naquele ano.
- **FR-009**: Trocar o filtro para o ano ativo DEVE restaurar as ações e a listagem normal sem exigir recarregar a página; trocar para um ano não ativo DEVE aplicar o bloqueio imediatamente.
- **FR-010**: O bloqueio DEVE ser independente de busca textual e do filtro de Tipo de turma, e a mensagem de motivo não pode ser confundida com "Nenhuma turma encontrada para a busca".

#### Proteção da criação e da cópia

- **FR-011**: O formulário de Nova Turma NÃO DEVE ser aberto a partir de um ano em contexto não ativo.
- **FR-012**: A criação de turma DEVE ser aceita somente quando o ano letivo de destino estiver ativo; tentativas de criar turma vinculada a ano em planejamento ou encerrado DEVEM ser recusadas no sistema com mensagem clara de que turmas só podem ser criadas em ano letivo ativo, sem gravar nenhum registro.
- **FR-013**: Se o ano letivo de destino deixar de estar ativo entre a abertura do formulário e o salvamento, o sistema DEVE recusar o salvamento com a mesma mensagem de bloqueio e não criar a turma.
- **FR-014**: A Cópia de Turmas DEVE continuar aceitando somente ano encerrado como origem e ano ativo como destino, recusando no sistema qualquer cópia cujo destino não esteja ativo, sem criar turmas; o comportamento da funcionalidade de cópia existente permanece inalterado no ano ativo.
- **FR-015**: O sistema NÃO DEVE copiar, mover, alterar nem excluir turmas de anos em planejamento/encerrados em razão do bloqueio; a troca de filtro e a exibição do motivo são operações somente de leitura.

#### Permissões, escopo e apresentação

- **FR-016**: O bloqueio por situação do ano NÃO DEVE alterar as regras de permissão existentes: "Copiar Turmas" continua condicionado à permissão de criação de turmas (sem permissão, não aparece) e "Nova Turma" mantém sua exibição atual no ano ativo; tentativas de criação/cópia sem permissão continuam recusadas pelo sistema. Em ano não ativo, ambas as ações ficam ocultas também para usuários com permissão, pelo bloqueio de situação do ano.
- **FR-017**: Para Superadmin, o ano em contexto e o bloqueio DEVEM ser calculados para a Unidade Escolar selecionada; na visão agregada "Todas as escolas", permanece o comportamento existente de orientar a selecionar uma unidade específica.
- **FR-018**: O estado vazio com motivo, o aviso em listagem e o filtro com situação do ano DEVEM funcionar em todos os breakpoints suportados (de 320px a desktop), sem rolagem horizontal e sem perda de informação.
- **FR-019**: A situação do ano no filtro, a ausência das ações e o motivo do bloqueio DEVEM ser comunicados por texto/estrutura (não apenas por cor) e ser compreensíveis por tecnologias assistivas.
- **FR-020**: Quando o status de um ano for alterado (ex.: planejamento → ativo), a tela DEVE refletir o novo estado ao recarregar os dados, sem reaproveitar estado antigo de outra escola, ano ou sessão.

### Key Entities *(include if feature involves data)*

- **Ano Letivo**: período letivo da escola com descrição e situação (ativo, em planejamento ou encerrado). A situação determina se a tela permite criar/copiar turmas: somente o ano ativo permite.
- **Turma**: configuração de uma turma vinculada a um ano letivo da escola. Continua sendo criada apenas em ano letivo ativo; turmas de anos não ativos permanecem apenas consultáveis/editáveis conforme regras existentes.
- **Contexto da Tela de Turmas**: combinação escola selecionada + ano letivo selecionado no filtro (ou ano ativo padrão) + filtros de busca/tipo, que define quais ações estão disponíveis e qual motivo de bloqueio é exibido.
- **Operação de Criação/Cópia de Turma**: tentativa de criar uma turma (tela) ou copiar turmas entre anos (fluxo existente); ambas dependem de o ano de destino estar ativo e são recusadas quando não está.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Em 100% das visualizações de um ano letivo em planejamento (com ou sem turmas listadas, com qualquer combinação de busca e filtro de tipo), os botões "Nova Turma" e "Copiar Turmas" ficam ausentes e o motivo do bloqueio é exibido.
- **SC-002**: Em 100% das visualizações de um ano encerrado, os botões de criação/cópia ficam ausentes e o motivo orienta a usar o ano ativo.
- **SC-003**: 100% das mensagens de bloqueio de ano em planejamento identificam o ano selecionado, explicam que ele está em planejamento e orientam o próximo passo (encerrar o ano ativo/ativar o ano), sem mencionar ações de criar/copiar como disponíveis.
- **SC-004**: 100% das tentativas de criar turma vinculada a ano não ativo (por qualquer caminho) são recusadas, com 0 turmas gravadas e mensagem clara ao usuário.
- **SC-005**: 100% das tentativas de cópia com destino em ano não ativo são recusadas com 0 turmas criadas.
- **SC-006**: No ano ativo, 100% dos fluxos existentes de criação e cópia continuam funcionando sem regressão, e 0 permissões existentes são alteradas.
- **SC-007**: Ao trocar do ano em planejamento para o ano ativo no filtro, as ações e a listagem normal aparecem sem recarregar a página; ao voltar para o ano em planejamento, o bloqueio e o motivo reaparecem imediatamente.
- **SC-008**: Usuários que acessam pela primeira vez um ano em planejamento entendem, pela mensagem exibida, que não podem criar/copiar turmas naquele ano — validável em teste de compreensão com 100% dos participantes identificando o motivo e o próximo passo.
- **SC-009**: O estado bloqueado, o aviso e o filtro com situação do ano são operáveis e legíveis em larguras de 320px até desktop, sem rolagem horizontal e sem perda de informação.
- **SC-010**: 0 registros de turmas, vínculos, disciplinas ou profissionais são criados, alterados ou excluídos pela simples exibição do bloqueio ou pela troca de filtro.

## Assumptions

- A regra central é que **somente o ano letivo ativo permite criar ou copiar turmas**, pois ambas as operações sempre gravam no ano ativo; anos em planejamento e encerrados são apenas visualização/consulta de turmas.
- O "ano em contexto" é o ano selecionado no filtro de Ano Letivo; quando o filtro está sem seleção (estado padrão), vale o ano letivo ativo da escola, preservando o comportamento atual.
- O bloqueio de ações vale para qualquer ano não ativo (planejamento e encerrado), e não apenas para o ano em planejamento do exemplo, para eliminar a inconsistência de a tela exibir ações que gravariam em outro ano.
- O filtro de Ano Letivo passa a exibir a situação de cada ano (Ativo, Em planejamento, Encerrado) para tornar o contexto visível; não são criadas novas telas nem novos filtros.
- A ausência de ano letivo ativo é tratada como contexto bloqueado para criação/cópia; a cópia mantém o alerta de pré-requisito existente quando acionada em cenários sem ano ativo/encerrado.
- A permissão necessária continua sendo a permissão existente de criar turmas (recurso de Turmas do módulo Gestão de Turmas), validada no sistema; nenhum novo recurso de permissão é criado e as regras atuais de exibição de "Nova Turma" no ano ativo não são alteradas.
- A validação de "ano de destino ativo" é aplicada tanto na interface quanto no sistema, seguindo a constituição do projeto (a validação no sistema é a autoritativa); a cópia já valida isso e não muda de regra.
- Para Superadmin, a regra vale para a Unidade Escolar selecionada; a visão agregada "Todas as escolas" mantém o comportamento atual de orientar a escolher uma unidade.
- Turmas já existentes em anos não ativos continuam podendo ser visualizadas e, quando aplicável, editadas/excluídas pelas regras atuais; apenas criação e cópia são bloqueadas.
- A mensagem de bloqueio usa os componentes oficiais de estado vazio/aviso e tokens do Design System, sem novos padrões visuais ou novas dependências.
- Não são necessárias alterações estruturais nos dados nem migração de registros existentes; a regra usa a situação do ano letivo já disponível no sistema.
- Datas e fusos não se aplicam: a regra depende apenas da situação do ano letivo, não da data corrente.
