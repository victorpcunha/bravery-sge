# Feature Specification: Faltas Justificadas — Catálogo, Diário e Lançamento em Lote

**Feature Branch**: `051-faltas-justificadas`

**Created**: 2026-12-10

**Status**: Draft

**Input**: User description: "Texto 1: Faltas Justificadas (justificativas, Diário e lançamento em lote) — Hoje o professor apenas marca 'Falta Justificada', sem informar motivo e sem definir se a falta é abonada. Esta entrega cria um catálogo de justificativas por escola, define o tratamento da falta a partir dessa justificativa e adiciona à coordenação e à secretaria uma forma de lançar faltas justificadas por período, inclusive em datas futuras. Inclui: Configurações > Justificativas de Falta (filtros, tabela, modal, abonada/não abonada, ativa/inativa, Salvar e continuar, regra de edição de abono); Diário de Classe com modal de justificativa por aula/dia, exclusão que restaura o tipo anterior, modo somente leitura para justificativa da coordenação/secretaria; Gestão Acadêmica > Faltas Justificadas com lançamento por período, abrangência de todas as disciplinas em turmas de Aula Dada, dias letivos em turmas de Dia Letivo, datas futuras, bloqueio de sobreposição, confirmação com lista completa de aulas e dias afetados e valores atuais; precedência da coordenação sobre o Diário, alerta ao professor e tratamento da falta (abonada ou não) em todos os cálculos de frequência."

## Contexto

Hoje o professor marca "Falta Justificada" sem registrar o motivo e sem definir se a falta é abonada. Todas as faltas justificadas recebem o mesmo tratamento nos indicadores (contam simultaneamente como presença e como falta), o que distorce percentuais de frequência, boletins e painéis. Também não existe forma de a coordenação ou a secretaria registrar um atestado que valha para o aluno inteiro por um período, sem depender do lançamento de cada professor.

Esta entrega cria três capacidades encadeadas:

1. **Catálogo de justificativas por escola**, com o motivo, a indicação de abono e a situação (ativa/inativa).
2. **Justificativa informada no Diário de Classe**, pelo professor, em cada aula ou dia marcado como falta justificada.
3. **Lançamento por período**, pela coordenação ou secretaria, que se aplica a todas as disciplinas e dias previstos do aluno, inclusive em datas futuras, prevalecendo sobre o lançamento do professor.

O tratamento da falta passa a ser determinado pela justificativa: abonada conta como presença e não gera falta; não abonada conta como falta, com a indicação de falta justificada. A regra vale para todos os cálculos de frequência do sistema.

Esta spec define **comportamento observável, regras de exibição e regras de cálculo**. Não define implementação.

## Clarifications

### Session 2026-12-10

- Q: Como tratar as faltas justificadas já existentes, sem justificativa registrada? → A: Contam como falta (não abonada) por padrão; após informar a justificativa, passam a presença ou continuam falta conforme a justificativa escolhida; a pendência fica sinalizada.
- Q: O período lançado alcança outros vínculos do aluno (ex.: AEE/complementar)? → A: Somente a turma selecionada; a sobreposição é verificada apenas nessa turma.
- Q: A Falta Justificada pode ser salva sem justificativa no Diário? → A: Sim; fica sinalizada como "justificativa pendente" e conta como falta até receber justificativa.
- Q: Ao editar um período para um intervalo menor, o que acontece com as aulas e dias removidos? → A: Voltam ao valor anterior do professor (ou ficam sem registro), com confirmação listando o que será restaurado e o que será incluído.
- Q: Como tratar a janela de matrícula do aluno no lançamento por período? → A: Considerar somente aulas e dias dentro do período ativo da matrícula e listar apenas alunos com matrícula ativa na turma.

## Product Experience Principles Applied *(mandatory)*

### Applied Principles

- **PE-101** — Cada tela mantém um único objetivo: manter o catálogo, informar a justificativa de um lançamento, lançar um período de justificativa.
- **PE-102** — O propósito de cada tela e o contexto aplicado (escola, ano letivo, turma, aluno) ficam evidentes desde o primeiro contato.
- **PE-103** — A ação principal de cada tela é única e identificável: "Nova Justificativa", "Salvar Justificativa", "Salvar" do período.
- **PE-201** — Nas telas de lançamento, aluno e período são as informações essenciais; observação e detalhes são secundários.
- **PE-202** — Filtros e seleção de aluno/turma aparecem antes da listagem e das ações de lançamento.
- **PE-203** — O tipo da justificativa (abonada/não abonada) e a situação (ativa/inativa) recebem peso visual próprio, sem competir com a descrição.
- **PE-204** — Catálogo, alunos e justificativas de cada aluno são agrupados em blocos distintos e compreensíveis isoladamente.
- **PE-205** — A lista completa de aulas e dias afetados é obrigatória na confirmação; a divulgação progressiva é usada apenas para a listagem de justificativas já existentes de um aluno.
- **PE-302** — O catálogo e a lista de alunos com justificativas são layouts de listagem para localizar e selecionar registros.
- **PE-304** — Criação e edição de justificativa e o lançamento de período usam formulários em modal, com campos agrupados e validação durante o preenchimento.
- **PE-401** — Excluir justificativa do Diário, excluir período, inativar justificativa e substituir lançamentos existentes exigem confirmação explícita.
- **PE-402** — Erros explicam o que aconteceu e como resolver: sobreposição de período informa o período existente e orienta a editar; ausência de justificativas ativas orienta procurar a coordenação.
- **PE-403** — Cada salvamento concluído é comunicado de forma imediata e discreta.
- **PE-404** — Durante a confirmação de substituição, o operador sabe que a operação está em processamento e qual será o efeito.
- **PE-405** — Falha ao salvar preserva os dados preenchidos e permite nova tentativa sem redigitar.
- **PE-501** — Estados vazios orientam o próximo passo: sem justificativas cadastradas, turma sem alunos, período sem aulas ou dias previstos.
- **PE-502** — Resultado vazio de filtro é diferenciado de "não há justificativas cadastradas" e de "turma sem alunos".
- **PE-601** — As três telas e os modais permanecem utilizáveis em celular, inclusive a leitura da lista de aulas e dias afetados.
- **PE-602** — Nenhuma tela exige rolagem horizontal em nenhum tamanho de tela; tabelas viram cartões e listas longas rolam verticalmente.
- **PE-603** — Pills, selects, botões e ícones de ação mantêm área de toque adequada em celular.
- **PE-604** — Em telas pequenas, aluno, período e tipo da justificativa continuam sendo as informações prioritárias.
- **PE-701** — O fluxo de lançamento em lote tem começo e fim claros: filtrar turma → escolher aluno → informar período → confirmar.
- **PE-703** — O operador sempre sabe em qual escola, ano letivo, turma e aluno está lançando.
- **PE-704** — Turma obrigatória e aluno opcional reduzem a carga de escolha; a listagem só aparece quando há contexto suficiente.
- **PE-802** — Faltas justificadas (abonadas ou não) e registros bloqueados pela coordenação são destacados nos lançamentos e na confirmação de substituição.
- **PE-805** — Listas extensas de aulas e dias afetados são apresentadas com rolagem dentro da confirmação, sem truncar itens.
- **PE-901** — Situação, tipo de justificativa e bloqueio não dependem exclusivamente de cor; recebem rótulo e/ou ícone.
- **PE-902** — Catálogo, modais e listas são operáveis por teclado, com foco visível.
- **PE-904** — Pills de abono e de situação comunicam claramente o estado selecionado.
- **PE-905** — Mensagens usam linguagem do domínio: "Justificativa inativa", "Justificada pela coordenação/secretaria", "Período já justificado", "Nenhuma justificativa ativa cadastrada".

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Catálogo de justificativas por escola (Priority: P1)

A secretaria abre **Configurações > Justificativas de Falta**, consulta as justificativas da escola, filtra por tipo (abonadas/não abonadas) e situação (ativas/inativas) e cadastra um novo motivo. No cadastro, informa a descrição, define se a justificativa abona a falta e se está ativa. Depois pode editar a descrição, alternar o abono ou inativar a justificativa. Inativar não apaga nada: a justificativa some das novas escolhas, mas os lançamentos que já a usam continuam existindo e são exibidos com o rótulo "(inativa)".

**Why this priority**: Sem o catálogo não existe justificativa para escolher no Diário nem no lançamento por período. É a base das demais histórias.

**Independent Test**: Cadastrar três justificativas (uma abonada, uma não abonada e uma inativa), filtrar por tipo e situação, editar o abono de uma delas e inativar outra, confirmando que a lista reflete cada mudança e que a inativa continua visível com o rótulo correspondente.

**Acceptance Scenarios**:

1. **Given** o módulo Configurações, **When** o operador com permissão abre "Justificativas de Falta", **Then** vê a tela com filtros e o card "Justificativas".
2. **Given** um superadmin, **When** a tela é aberta, **Then** o filtro "Unidade Escolar" é exibido.
3. **Given** um usuário de escola, **When** a tela é aberta, **Then** o filtro "Unidade Escolar" não é exibido e a listagem usa a escola do seu contexto.
4. **Given** os filtros "Tipo" e "Situação", **When** o operador escolhe "Abonadas" e "Ativas", **Then** a lista exibe somente justificativas abonadas e ativas, e as pills mostram apenas uma opção selecionada por filtro.
5. **Given** a tela sem justificativas cadastradas, **When** exibida, **Then** o estado vazio orienta a cadastrar a primeira justificativa.
6. **Given** filtros aplicados sem resultado, **When** exibidos, **Then** a mensagem diferencia "nenhuma justificativa para os filtros" de "nenhuma justificativa cadastrada".
7. **Given** o botão "Nova Justificativa", **When** o operador o aciona, **Then** o modal é aberto com Descrição, Abona falta e Ativa.
8. **Given** o modal, **When** o operador salva com descrição vazia, **Then** o sistema impede o salvamento e indica o campo obrigatório.
9. **Given** o modal preenchido, **When** o operador aciona "Salvar e continuar", **Then** a justificativa é salva, o modal permanece aberto com os campos limpos e as escolhas de abono e situação mantidas.
10. **Given** uma justificativa existente, **When** o operador aciona "Editar" e altera o indicador de abono, **Then** o sistema exibe confirmação informando que a mudança vale apenas para lançamentos feitos a partir de então.
11. **Given** uma justificativa ativa, **When** o operador a inativa, **Then** ela permanece na lista com situação "Inativa" e deixa de ser oferecida em novos lançamentos.
12. **Given** uma justificativa inativa, **When** o operador a edita e a reativa, **Then** ela volta a ser oferecida em novos lançamentos sem alterar registros existentes.
13. **Given** uma justificativa referenciada por lançamentos, **When** ela é inativada, **Then** os lançamentos permanecem e passam a exibir o rótulo "(inativa)".
14. **Given** um usuário sem permissão de criação, **When** abre a tela, **Then** o botão "Nova Justificativa" não é exibido; sem permissão de edição, as ações de editar e inativar não são exibidas.

---

### User Story 2 - Falta justificada informada pelo professor no Diário (Priority: P1)

No Diário de Classe, ao marcar "Falta Justificada" para um aluno em uma aula (Aula Dada) ou em um dia (Dia Letivo), o sistema abre a justificativa. O professor pode informar a justificativa e, opcionalmente, uma observação na hora — ou deixar a falta salva como "justificativa pendente" e preencher depois. O sistema define sozinho se a falta é abonada. Ao reabrir o lançamento, o professor pode trocar a justificativa, editar a observação ou excluir a justificativa — e, ao excluir, o lançamento volta ao tipo de frequência que existia antes (presença ou falta) ou fica vazio. Se a falta foi lançada pela coordenação ou secretaria, o professor apenas consulta.

**Why this priority**: É o uso diário do professor e a origem da maior parte dos lançamentos. Sem ele, o catálogo não tem aplicação prática.

**Independent Test**: Em uma turma com justificativas cadastradas, marcar Falta Justificada em uma aula, informar a justificativa, reabrir e editar, excluir a justificativa e confirmar o retorno ao tipo anterior; repetir em um dia letivo e em um lançamento feito pela coordenação.

**Acceptance Scenarios**:

1. **Given** uma célula sem lançamento, **When** o professor seleciona Falta Justificada, **Then** o modal de justificativa é aberto e, se nenhuma justificativa for informada, o lançamento fica salvo como Falta Justificada com indicação "justificativa pendente", contando como falta.
2. **Given** uma célula em Falta Justificada, **When** exibida, **Then** o botão "Informar justificativa" aparece ao lado do seletor de tipo de frequência, tanto em Aula Dada quanto em Dia Letivo.
3. **Given** o modal Falta Justificada, **When** aberto, **Then** exibe Justificativa (obrigatória, apenas ativas da escola) e Observação (opcional), com "Cancelar" e "Salvar Justificativa".
4. **Given** o modal aberto, **When** o professor escolhe a justificativa, **Then** o sistema exibe que a falta será abonada ou não abonada, sem pedir que o professor informe isso.
5. **Given** o modal sem justificativa escolhida, **When** o professor tenta salvar, **Then** o sistema impede o salvamento e indica o campo obrigatório.
6. **Given** o professor cancelou o modal de uma célula sem lançamento anterior, **When** o modal fecha, **Then** a célula permanece como Falta Justificada com indicação "justificativa pendente", contando como falta, e o botão "Informar justificativa" continua visível.
7. **Given** uma falta justificada com justificativa informada, **When** o professor a reabre, **Then** o modal exibe os dados salvos e o botão "Excluir Justificativa".
8. **Given** uma falta justificada cujo lançamento anterior era Presença, **When** o professor exclui a justificativa, **Then** a célula volta a Presença.
9. **Given** uma falta justificada cujo lançamento anterior era Falta, **When** o professor exclui a justificativa, **Then** a célula volta a Falta.
10. **Given** uma falta justificada sem lançamento anterior, **When** o professor exclui a justificativa, **Then** a célula fica vazia.
11. **Given** uma falta justificada cuja justificativa foi inativada, **When** o professor a reabre, **Then** o registro é mantido e a justificativa aparece com o rótulo "(inativa)", sendo possível trocá-la por uma ativa ou excluir a justificativa.
12. **Given** a escola sem justificativas ativas, **When** o professor tenta marcar Falta Justificada, **Then** o sistema informa que não há justificativas disponíveis e orienta procurar a coordenação ou a secretaria.
13. **Given** uma falta justificada pela coordenação ou secretaria, **When** o professor abre o lançamento, **Then** o modal é somente leitura, com a indicação "Justificada pela coordenação/secretaria", e o professor só pode fechar.
14. **Given** uma falta justificada pela coordenação em um dia futuro, **When** o professor visualiza o Diário, **Then** o dia continua bloqueado para edição e aparece identificado como falta justificada.
15. **Given** um lançamento do professor em aula ou dia com justificativa da coordenação, **When** ele tenta salvar a frequência, **Then** nada é alterado nesses itens e o sistema exibe um alerta listando as aulas e os dias não alterados, com a orientação de procurar a coordenação ou a secretaria.
16. **Given** um salvamento que inclui itens livres e itens bloqueados, **When** o salvamento termina, **Then** os itens livres são gravados e o alerta lista apenas os bloqueados.
17. **Given** um lançamento de Falta Justificada, **When** ele é gravado, **Then** a operação fica registrada na auditoria com autor, data e justificativa aplicada.
18. **Given** uma Falta Justificada pendente, **When** o professor reabre o modal, **Then** o modal indica "justificativa pendente" e não exibe "Excluir Justificativa", oferecendo apenas Justificativa, Observação, "Cancelar" e "Salvar Justificativa".

---

### User Story 3 - Lançamento de faltas justificadas por período (Priority: P2)

A coordenação ou a secretaria abre **Gestão Acadêmica > Faltas Justificadas**, seleciona o ano letivo (já preenchido com o ano ativo) e a turma e vê os alunos. Para um aluno, informa a justificativa, uma observação e o período (data inicial e final) e salva. O sistema aplica a justificativa a todas as disciplinas do aluno no período (turmas de Aula Dada) ou a todos os dias letivos do período (turmas de Dia Letivo), incluindo aulas e dias ainda não lançados e datas futuras. Antes de salvar, mostra exatamente o que será alterado.

**Why this priority**: Elimina o lançamento manual de cada aula por cada professor em casos de atestado e garante que a coordenação consiga corrigir o Diário.

**Independent Test**: Em uma turma de Aula Dada com aulas já lançadas, criar um período de justificativa abrangendo aulas de duas disciplinas e uma data futura; conferir a confirmação com todas as aulas afetadas e seus valores atuais; confirmar; conferir que o Diário mostra todas as disciplinas justificadas e que o professor não consegue alterá-las.

**Acceptance Scenarios**:

1. **Given** o módulo Gestão Acadêmica, **When** o operador com permissão abre "Faltas Justificadas", **Then** vê o card de filtros com Unidade Escolar (apenas superadmin), Ano letivo, Turma (obrigatória) e Aluno (opcional).
2. **Given** a tela recém-aberta, **When** o ano letivo ativo existe, **Then** ele já vem selecionado.
3. **Given** a turma não preenchida, **When** a tela é exibida, **Then** nenhuma listagem de alunos aparece.
4. **Given** a turma preenchida e nenhum aluno selecionado, **When** a listagem carrega, **Then** todos os alunos com matrícula ativa na turma são listados.
5. **Given** um aluno selecionado no filtro, **When** a listagem carrega, **Then** somente esse aluno é exibido.
6. **Given** a turma sem alunos, **When** a listagem carrega, **Then** o estado vazio informa que a turma não possui alunos.
7. **Given** um aluno listado, **When** o operador aciona "Justificar faltas", **Then** o modal abre com Justificativa (ativas), Observação, Data inicial e Data final.
8. **Given** o modal, **When** o operador salva sem justificativa ou sem data, **Then** o sistema impede o salvamento e indica os campos obrigatórios.
9. **Given** data final anterior à inicial, **When** o operador tenta salvar, **Then** o sistema impede e explica a correção.
10. **Given** uma turma de Aula Dada, **When** o período é salvo, **Then** a justificativa vale para todas as disciplinas do aluno no período.
11. **Given** uma turma de Dia Letivo, **When** o período é salvo, **Then** a justificativa vale para os dias letivos do período.
12. **Given** um período que inclui fim de semana, **When** aplicado, **Then** sábados e domingos sem previsão de aula ou dia letivo são ignorados.
13. **Given** um período que inclui dias fora do calendário da etapa, **When** aplicado, **Then** esses dias são ignorados.
14. **Given** um período com data final futura, **When** salvo, **Then** a operação é aceita normalmente.
15. **Given** um período salvo, **When** o Diário exibe aulas ou dias ainda não lançados dentro do período, **Then** eles aparecem como faltas justificadas.
16. **Given** um aluno com período já justificado, **When** o operador tenta salvar outro período sobreposto, **Then** o sistema bloqueia e informa o período existente, orientando a editar a justificativa existente.
17. **Given** um período sem nenhuma aula prevista (turma de Aula Dada) ou sem nenhum dia letivo (turma de Dia Letivo), **When** o operador tenta salvar, **Then** o sistema informa que não há aulas ou dias a justificar e nada é criado.
18. **Given** um período que substituirá lançamentos do professor, **When** o operador aciona salvar, **Then** o sistema apresenta confirmação com a quantidade de aulas e de dias afetados, a lista completa de aulas (disciplina, data e número da aula) e de dias (data), e o valor atual de cada registro.
19. **Given** a confirmação exibida, **When** o operador cancela, **Then** nenhum registro é alterado.
20. **Given** a confirmação exibida, **When** o operador confirma, **Then** os registros do período passam a falta justificada, com o tratamento da justificativa, e a operação é registrada na auditoria.
21. **Given** um período aplicado sobre presenças e faltas existentes, **When** a confirmação é exibida, **Then** o valor atual de cada aula e de cada dia é mostrado para conferência.
22. **Given** um aluno com períodos justificados, **When** a listagem é exibida, **Then** cada justificativa mostra período, justificativa, observação e tipo (abonada ou não abonada).
23. **Given** uma justificativa de período existente, **When** o operador a edita, **Then** período, justificativa e observação podem ser alterados, com o mesmo bloqueio de sobreposição, a mesma confirmação de substituição quando aplicável e a restauração das aulas e dias removidos quando o intervalo diminuir.
24. **Given** uma justificativa de período existente, **When** o operador a exclui e confirma, **Then** as aulas e dias voltam ao que o professor havia lançado, quando esse valor existir, ou ficam sem registro.
25. **Given** uma justificativa de período cuja justificativa do catálogo foi inativada, **When** exibida na listagem, **Then** o registro é mantido e a justificativa aparece com o rótulo "(inativa)".
26. **Given** permissão apenas de visualização, **When** o operador abre a tela, **Then** pode consultar alunos e períodos, mas não vê as ações de justificar, editar ou excluir.

---

### User Story 4 - Tratamento da falta em todos os cálculos (Priority: P3)

Um gestor consulta a frequência do aluno no Diário, no Boletim, no Rendimento Escolar, no Painel do Aluno e no Dashboard. As faltas justificadas com abono aparecem como presença e não geram falta; as justificadas sem abono aparecem como falta, identificadas como justificada. O tratamento é o mesmo em todos os lugares.

**Why this priority**: É o efeito final esperado, mas depende das histórias anteriores para gerar os dados. Sem ele, os lançamentos não produzem o resultado correto.

**Independent Test**: Para um mesmo aluno, lançar uma falta justificada abonada e uma não abonada no mesmo período e conferir os totais em cada tela que exibe frequência, confirmando que os números coincidem.

**Acceptance Scenarios**:

1. **Given** uma falta justificada com abono, **When** qualquer indicador de frequência é calculado, **Then** ela conta como presença e não é somada às faltas.
2. **Given** uma falta justificada sem abono, **When** qualquer indicador de frequência é calculado, **Then** ela conta como falta e é identificada como falta justificada.
3. **Given** a mesma falta justificada, **When** consultada no Diário, no Boletim, no Rendimento Escolar, no Painel do Aluno e no Dashboard, **Then** o tratamento é o mesmo em todas as telas.
4. **Given** uma justificativa com abono alterada no catálogo, **When** indicadores de lançamentos antigos são calculados, **Then** eles mantêm o tratamento vigente na data do lançamento.
5. **Given** um lançamento feito após a alteração do abono, **When** calculado, **Then** ele usa o novo tratamento.
6. **Given** a exclusão de uma justificativa no Diário ou de um período na tela de Faltas Justificadas, **When** os indicadores são recalculados, **Then** eles refletem o estado restaurado (presença, falta ou sem registro).
7. **Given** um registro de Falta Justificada pendente (anterior à entrega ou recente), **When** os indicadores são calculados, **Then** ele conta como falta (não abonada) e o Diário sinaliza "justificativa pendente".
8. **Given** um registro legado de Falta Justificada que recebe uma justificativa, **When** os indicadores são recalculados, **Then** o registro passa a presença, se a justificativa for abonada, ou continua falta, se não for.

---

### Edge Cases

- **Falta justificada pendente (legada ou recente)**: conta como falta, aparece com a indicação "justificativa pendente" e, ao receber justificativa, passa a presença (abonada) ou continua falta (não abonada).
- **Justificativa inativada em uso**: lançamentos permanecem, exibem "(inativa)" e mantêm o tratamento da data do lançamento; novos lançamentos não a oferecem.
- **Justificativa reativada**: volta a aparecer em novos lançamentos; lançamentos antigos não mudam de tratamento.
- **Duas justificativas ativas com a mesma descrição**: a lista exibe ambas; a escolha é feita pela descrição e pelo tipo, sem impedir o cadastro.
- **Alteração de abono com lançamentos já existentes**: somente lançamentos posteriores usam o novo tratamento; a confirmação informa o alcance da mudança.
- **Troca de justificativa no Diário**: o tratamento passa a ser o da nova justificativa para aquele lançamento, e a alteração é auditada.
- **Exclusão da justificativa da coordenação no Diário**: não disponível ao professor; somente a coordenação ou a secretaria altera pela tela de Faltas Justificadas.
- **Justificativa da coordenação em data futura**: o dia continua bloqueado no Diário, mas identificado como falta justificada.
- **Período com um único dia**: permitido, desde que exista aula ou dia letivo previsto.
- **Período muito extenso** (ex.: mês inteiro): permitido; a confirmação lista todas as aulas e dias e rola dentro do próprio diálogo, sem truncar.
- **Período que abrange aulas de várias disciplinas e professores**: cada aula é listada com disciplina, data e número da aula, e cada dia com sua data.
- **Aluno com mais de um vínculo no ano** (curricular e AEE/complementar): a justificativa é registrada no vínculo da turma selecionada; a sobreposição é verificada para o mesmo aluno na mesma turma.
- **Aula extra**: aulas extras ativas na data entram como aulas previstas da turma.
- **Sábado letivo configurado**: é tratado como dia letivo; sábado sem configuração é ignorado.
- **Período sem aulas previstas**: nenhum registro é criado e o sistema explica o motivo.
- **Sobreposição parcial** (um dia em comum): bloqueada; o sistema mostra o período existente com data inicial e final.
- **Redução do intervalo ao editar**: as aulas e dias que saem do período voltam ao valor anterior do professor (ou ficam sem registro), com confirmação listando o que será restaurado e o que será incluído.
- **Sobreposição com justificativa inativa**: continua bloqueando, porque o registro existe; o sistema indica que a justificativa existente está inativa e que pode ser reativada ou editada.
- **Período justificado sobre lançamentos de vários professores**: a confirmação mostra cada aula com disciplina, data e número da aula, independentemente do professor.
- **Falha ao salvar o período após a confirmação**: nada é aplicado parcialmente; o operador pode tentar novamente sem perder os dados informados.
- **Turma sem alunos**: a listagem informa o estado vazio e não oferece lançamento.
- **Aluno com matrícula encerrada**: não aparece na listagem; períodos lançados antes do encerramento permanecem e mantêm o tratamento.
- **Período que ultrapassa a saída do aluno**: apenas as aulas e dias dentro da janela ativa da matrícula são justificados; as datas posteriores são ignoradas.
- **Escola sem justificativas ativas**: a tela de Faltas Justificadas e o Diário informam a ausência e orientam cadastrar uma justificativa.
- **Superadmin sem escola selecionada**: a tela orienta selecionar a unidade escolar antes de listar.
- **Permissão revogada durante a sessão**: a tela passa a somente leitura ou exibe acesso negado na próxima avaliação de permissão.
- **Celular**: catálogo, listagem de alunos, modal e confirmação funcionam em uma coluna, sem rolagem horizontal; a lista de aulas e dias afetados rola verticalmente dentro do diálogo.

## Requirements *(mandatory)*

### Functional Requirements

#### Catálogo de justificativas (Configurações)

- **FR-001**: O sistema MUST oferecer o módulo Configurações com o item "Justificativas de Falta", acessível conforme a permissão do perfil.
- **FR-002**: A tela MUST exibir filtros de Unidade Escolar (somente superadmin), Tipo (Todas, Abonadas, Não abonadas — seleção única) e Situação (Todas, Ativas, Inativas — seleção única), aplicados sobre a mesma listagem.
- **FR-003**: O card "Justificativas" MUST exibir o botão "Nova Justificativa" no topo direito e a tabela com Descrição, Tipo (Abonada ou Não abonada), Situação (Ativa ou Inativa) e ações Editar e Inativar.
- **FR-004**: A lista MUST exibir justificativas ativas e inativas, identificando a situação em cada registro sem depender apenas de cor.
- **FR-005**: O cadastro e a edição MUST usar modal com Descrição (obrigatória), Abona falta (pill clicável) e Ativa (pill clicável), com os textos informativos definidos para cada opção.
- **FR-006**: O modal MUST oferecer "Cancelar", "Salvar" e "Salvar e continuar"; "Salvar e continuar" MUST salvar, manter o modal aberto, limpar a descrição e preservar as escolhas de abono e situação.
- **FR-007**: A edição do indicador de abono MUST exibir confirmação informando que a alteração vale apenas para lançamentos feitos depois da mudança.
- **FR-008**: Inativar MUST NOT excluir a justificativa: ela deixa de ser oferecida em novos lançamentos e os registros existentes são mantidos com o rótulo "(inativa)".
- **FR-009**: Reativar MUST estar disponível pela edição e MUST NOT alterar registros existentes.
- **FR-010**: O tratamento (abonada ou não abonada) MUST ser o vigente no momento de cada lançamento e MUST NOT ser recalculado quando o cadastro é editado.
- **FR-011**: A descrição MUST ser atualizável e os registros existentes MUST exibir a descrição atual do catálogo.
- **FR-012**: A exclusão definitiva de justificativa MUST NOT existir nesta entrega.
- **FR-013**: O sistema MUST registrar em auditoria a criação, a edição (incluindo mudança de abono) e a inativação/reativação.
- **FR-014**: Lista sem justificativas MUST orientar o cadastro da primeira justificativa; filtros sem resultado MUST ser diferenciados de lista vazia.
- **FR-015**: As ações de criar, editar e inativar MUST respeitar as permissões do perfil do operador, ocultando as ações não permitidas.

#### Diário de Classe — justificativa do professor

- **FR-016**: Ao marcar Falta Justificada em uma aula ou em um dia, o sistema MUST abrir a solicitação de justificativa e, se nenhuma justificativa for informada, MUST manter o lançamento como Falta Justificada com a indicação "justificativa pendente".
- **FR-017**: O botão "Informar justificativa" MUST aparecer ao lado do seletor de tipo de frequência sempre que a célula estiver como Falta Justificada, tanto em Aula Dada quanto em Dia Letivo.
- **FR-018**: O modal "Falta Justificada" MUST conter Justificativa (obrigatória para salvar a justificativa, apenas ativas da escola), Observação (opcional), "Cancelar" e "Salvar Justificativa"; em registro pendente, MUST indicar "justificativa pendente" e MUST NOT exibir "Excluir Justificativa".
- **FR-019**: Ao escolher a justificativa, o sistema MUST determinar e exibir o tratamento (abonada ou não abonada), sem pedir essa informação ao professor.
- **FR-020**: O salvamento MUST registrar, no lançamento, a justificativa escolhida, a observação, a origem "professor" e o tratamento vigente; enquanto não houver justificativa informada, o lançamento MUST ser tratado como falta (não abonada).
- **FR-021**: Cancelar o modal MUST manter a Falta Justificada já marcada (pendente ou justificada) e MUST preservar, para restauração, o tipo de frequência anterior ao lançamento da falta.
- **FR-022**: Ao reabrir uma falta justificada com justificativa informada, o modal MUST exibir os dados salvos e o botão "Excluir Justificativa".
- **FR-023**: Excluir a justificativa MUST restaurar o tipo de frequência anterior (presença ou falta) quando existir e MUST deixar a célula vazia quando não existir.
- **FR-024**: Falta justificada com origem coordenação/secretaria MUST ser somente leitura para o professor, com a indicação "Justificada pela coordenação/secretaria" e apenas a ação de fechar.
- **FR-025**: Justificativa inativa referenciada por um lançamento MUST ser exibida com o rótulo "(inativa)" e MUST poder ser substituída por uma ativa ou excluída.
- **FR-026**: Sem justificativas ativas na escola, o sistema MUST impedir a marcação de Falta Justificada e orientar a procurar a coordenação ou a secretaria.
- **FR-027**: Dia futuro com justificativa da coordenação MUST continuar bloqueado para edição e MUST aparecer identificado como falta justificada.
- **FR-028**: Ao tentar salvar frequência em aula ou dia com justificativa da coordenação/secretaria, o sistema MUST NOT alterar esses itens e MUST exibir alerta listando as aulas e os dias não alterados, com a orientação de procurar a coordenação ou a secretaria.
- **FR-029**: O alerta MUST distinguir aulas de dias e MUST listar todos os itens bloqueados da tentativa de salvamento.
- **FR-030**: A grade de frequência MUST identificar visualmente a falta justificada, o seu tratamento e a condição de justificativa pendente, sem depender apenas de cor.
- **FR-031**: Criação, edição e exclusão de justificativa no Diário MUST ser registradas em auditoria.

#### Lançamento em lote por período (Gestão Acadêmica)

- **FR-032**: O sistema MUST oferecer a tela "Faltas Justificadas" no módulo Gestão Acadêmica, acessível conforme a permissão do perfil.
- **FR-033**: A tela MUST exibir filtros de Unidade Escolar (somente superadmin), Ano letivo (pré-selecionado com o ano ativo), Turma (obrigatória) e Aluno (opcional).
- **FR-034**: A listagem de alunos MUST aparecer somente após a turma estar preenchida; sem aluno selecionado, MUST listar todos os alunos com matrícula ativa na turma.
- **FR-035**: Cada aluno listado MUST oferecer a ação "Justificar faltas".
- **FR-036**: O modal "Justificar Faltas" MUST conter Justificativa (obrigatória, apenas ativas), Observação (opcional), Data inicial (obrigatória), Data final (obrigatória), "Cancelar" e "Salvar".
- **FR-037**: O sistema MUST validar data final igual ou posterior à inicial e MUST NOT salvar com campos obrigatórios vazios.
- **FR-038**: Em turmas de Aula Dada, a justificativa MUST valer para todas as disciplinas do aluno no período, sem lançamento por disciplina.
- **FR-039**: Em turmas de Dia Letivo, a justificativa MUST valer para os dias letivos do período.
- **FR-040**: Somente aulas e dias previstos para a turma e dentro do período ativo da matrícula do aluno MUST ser considerados; fins de semana sem previsão, dias fora do calendário da etapa e dias sem funcionamento MUST ser ignorados.
- **FR-041**: Sábados letivos configurados e aulas extras ativas na data MUST ser tratados como previstos.
- **FR-042**: Datas futuras MUST ser aceitas.
- **FR-043**: A justificativa MUST ser armazenada como período vinculado ao aluno e à turma, e o Diário MUST aplicar o tratamento automaticamente a cada aula ou dia do período, inclusive os ainda não lançados.
- **FR-044**: O sistema MUST impedir período sobreposto a outra justificativa do mesmo aluno na mesma turma, informando o período existente e orientando a editar a justificativa existente.
- **FR-045**: Período sem nenhuma aula ou dia elegível MUST NOT criar registros; o sistema MUST informar que não há aulas ou dias a justificar.
- **FR-046**: Antes de aplicar o período, o sistema MUST exibir confirmação com a quantidade de aulas e de dias afetados, a lista completa de aulas (disciplina, data e número da aula), a lista completa de dias (data) e o valor atual de cada registro.
- **FR-047**: A confirmação MUST permitir cancelar sem qualquer alteração e confirmar aplicando a substituição.
- **FR-048**: Ao confirmar, os registros existentes no período MUST ser substituídos pela falta justificada e o valor anterior MUST ser preservado para restauração.
- **FR-049**: Cada justificativa de período MUST aparecer na listagem do aluno com período, justificativa, observação e tipo (abonada ou não abonada), com ações de editar e excluir.
- **FR-050**: Editar o período MUST recalcular a aplicação, respeitar o bloqueio de sobreposição e, quando o intervalo for reduzido, restaurar o valor anterior (ou deixar sem registro) das aulas e dias que saíram do período; a confirmação MUST listar o que será restaurado e o que será incluído.
- **FR-051**: Excluir o período MUST restaurar os lançamentos anteriores do professor quando preservados e MUST deixar sem registro quando não houver lançamento anterior, sempre após confirmação.
- **FR-052**: A criação, a edição e a exclusão de período MUST ser registradas em auditoria, incluindo as substituições realizadas.
- **FR-053**: Justificativa inativa referenciada por um período MUST ser exibida com o rótulo "(inativa)" e o período MUST ser mantido.
- **FR-054**: As ações de visualizar, justificar, editar e excluir MUST respeitar as permissões do perfil do operador.

#### Precedência e conflitos

- **FR-055**: O lançamento da coordenação ou da secretaria MUST prevalecer sobre o lançamento do professor nas aulas e dias abrangidos pelo período.
- **FR-056**: Enquanto existir justificativa da coordenação/secretaria, a alteração pelo professor MUST ser bloqueada e MUST ser acompanhada do alerta definido em FR-028 e FR-029.
- **FR-057**: A liberação de uma aula ou dia bloqueado MUST ocorrer somente por ajuste ou exclusão da justificativa na tela de Faltas Justificadas.
- **FR-058**: A substituição de lançamentos MUST ocorrer de forma atômica: ou todas as aulas e dias do período são aplicados, ou nenhum é.

#### Tratamento da falta e cálculos

- **FR-059**: Falta justificada com abono MUST contar como presença e MUST NOT ser somada às faltas em nenhum cálculo.
- **FR-060**: Falta justificada sem abono MUST contar como falta, MUST ser identificada como falta justificada e MUST NOT ser somada às presenças.
- **FR-061**: O tratamento MUST ser aplicado em todos os indicadores de frequência do sistema, incluindo Diário, Boletim, Rendimento Escolar, Painel do Aluno, Dashboard, Fechamento e Conselho de Classe.
- **FR-062**: O tratamento de cada lançamento MUST corresponder ao vigente na data do lançamento, preservado mesmo após edição do catálogo.
- **FR-063**: Exclusões e restaurações MUST refletir imediatamente nos indicadores.
- **FR-064**: Registros de Falta Justificada anteriores a esta entrega, sem justificativa informada, MUST contar como falta (não abonada) e MUST ser sinalizados no Diário como "justificativa pendente"; ao receber uma justificativa, o registro MUST passar a presença, se a justificativa for abonada, ou continuar como falta, se não for.
- **FR-065**: O mesmo lançamento MUST produzir o mesmo tratamento em todas as telas, sem regra divergente entre Diário e indicadores.

#### Transversais

- **FR-066**: Todas as consultas e gravações MUST respeitar o isolamento por escola.
- **FR-067**: As permissões MUST seguir o padrão do sistema por recurso, com visualizar, criar, editar e excluir, aplicadas no servidor.
- **FR-068**: As três telas e seus modais MUST ser responsivos de telas pequenas a telas maiores, sem rolagem horizontal.
- **FR-069**: Pills, seletores, botões e ações MUST ser operáveis por teclado e MUST comunicar estado sem depender apenas de cor.
- **FR-070**: Mensagens de erro MUST usar linguagem do domínio e orientar a correção, sem termos técnicos.

### Key Entities

- **Justificativa de falta (catálogo)**: motivo cadastrado por escola; possui descrição, indicador de abono, situação (ativa/inativa) e histórico de alterações. É a origem do tratamento aplicado aos lançamentos.
- **Lançamento de frequência justificado**: registro de um aluno em uma aula ou dia, com status de falta justificada, situação da justificativa (informada ou pendente), justificativa utilizada, observação, origem (professor ou coordenação/secretaria) e o tratamento vigente no momento do lançamento.
- **Período de justificativa**: intervalo de datas vinculado a um aluno e a uma turma, com justificativa, observação, origem e tratamento; abrange todas as aulas ou dias previstos do período.
- **Registro substituído**: valor anterior de uma aula ou dia, preservado quando a coordenação/secretaria aplica um período, usado para restauração em caso de exclusão.
- **Tratamento da falta**: resultado da justificativa — abonada (conta presença) ou não abonada (conta falta justificada); gravado por lançamento.
- **Indicador de frequência**: qualquer total ou percentual de presenças, faltas e faltas justificadas exibido nas telas do sistema.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Em 100% dos lançamentos com justificativa abonada, todos os indicadores de frequência contam o registro como presença e nenhum o soma como falta.
- **SC-002**: Em 100% dos lançamentos com justificativa não abonada, todos os indicadores contam o registro como falta e o identificam como justificada.
- **SC-003**: Em 10 de 10 consultas cruzadas entre Diário, Boletim, Rendimento Escolar, Painel do Aluno e Dashboard para o mesmo aluno e período, os totais de presenças, faltas e faltas justificadas coincidem.
- **SC-004**: Um operador cadastra uma justificativa em até 30 segundos, incluindo abrir o modal, preencher, salvar e ver o resultado na lista.
- **SC-005**: Um professor informa a justificativa de uma falta em até 3 interações (marcar falta justificada, escolher justificativa, salvar) e a conclusão leva menos de 20 segundos.
- **SC-006**: Em 10 de 10 tentativas de excluir a justificativa de um lançamento, o tipo anterior de frequência é restaurado corretamente; quando não havia lançamento, a célula fica vazia em 10 de 10.
- **SC-007**: Em 100% dos períodos aplicados, a confirmação lista todas as aulas e todos os dias afetados, sem truncamento, com o valor atual de cada registro.
- **SC-008**: Em 10 de 10 tentativas de período sobreposto, o sistema bloqueia e informa o período existente com data inicial e final.
- **SC-009**: Em 100% dos casos de falta justificada pela coordenação, o professor não consegue alterar o registro; em 10 de 10 tentativas, o alerta lista todos os itens bloqueados.
- **SC-010**: Inativar uma justificativa não altera nenhum registro existente em 100% dos casos testados; os registros continuam visíveis com o rótulo "(inativa)".
- **SC-011**: Alterar o abono de uma justificativa não altera nenhum lançamento anterior em 100% dos casos testados e altera os lançamentos posteriores em 100% deles.
- **SC-012**: Um operador lança um período de 5 dias para um aluno de uma turma de 30 alunos em menos de 1 minuto, incluindo a conferência da confirmação.
- **SC-013**: Períodos com fim de semana, feriado e dia fora do calendário geram registros apenas para as aulas e dias previstos em 100% dos casos testados.
- **SC-014**: As três telas e seus modais não apresentam rolagem horizontal em larguras de 320 px a 1440 px.
- **SC-015**: Registros de Falta Justificada anteriores à entrega contam como falta — e nunca como presença — em 100% dos indicadores enquanto não receberem justificativa; após receberem uma justificativa abonada, passam a contar como presença, e, se não abonada, continuam como falta, em 100% dos casos verificados.
- **SC-016**: 100% das operações de criação, edição, inativação, exclusão e substituição aparecem na auditoria com autor, data e escola.
- **SC-017**: Em 10 de 10 marcações de Falta Justificada sem preenchimento imediato da justificativa, o lançamento fica salvo, sinalizado como "justificativa pendente" e conta como falta.
- **SC-018**: Em 10 de 10 edições que reduzem o intervalo de um período, as aulas e dias removidos voltam ao valor anterior (ou ficam sem registro) e nenhum permanece justificado indevidamente.
- **SC-019**: Em 10 de 10 períodos que ultrapassam a data de saída do aluno, nenhuma aula ou dia posterior à saída é justificado.

## Assumptions

- **Módulo Configurações**: o módulo é introduzido nesta entrega apenas com o item "Justificativas de Falta"; outros itens de configuração ficam fora de escopo.
- **Escopo da justificativa por período**: o período é vinculado ao aluno no contexto da turma selecionada; a verificação de sobreposição considera o mesmo aluno na mesma turma e ano letivo. Em alunos com mais de um vínculo (curricular e AEE/complementar), a justificativa não se propaga automaticamente entre vínculos.
- **Snapshot do tratamento**: o indicador de abono é copiado para cada lançamento no momento da gravação; por isso a edição do catálogo só afeta lançamentos posteriores.
- **Descrição do catálogo**: a descrição é um rótulo vivo — edições aparecem também em registros antigos. Apenas o tratamento é preservado por lançamento.
- **Falta justificada pendente**: a Falta Justificada pode ser salva sem justificativa; nesse estado fica sinalizada como "justificativa pendente", conta como falta e não oferece "Excluir Justificativa". O tipo de frequência anterior é preservado para restauração quando a justificativa for informada e depois excluída.
- **Sem justificativas ativas**: o sistema não permite lançar falta justificada e orienta a procurar a coordenação ou a secretaria; não há justificativa padrão automática.
- **Registros legados**: Faltas Justificadas anteriores a esta entrega, sem justificativa, contam como falta (não abonada) por padrão e são sinalizadas como "justificativa pendente"; ao informar a justificativa, o registro passa a presença ou continua falta conforme o abono. A regularização é opcional e feita pelo Diário.
- **Critério da turma**: a aplicação segue o critério de frequência da turma selecionada — Aula Dada abrange todas as disciplinas; Dia Letivo abrange os dias letivos.
- **Aulas extras e sábados letivos**: são considerados previstos quando ativos na data; sábados sem configuração de dia letivo são ignorados.
- **Justificativa da coordenação**: bloqueia a edição do professor por tempo indeterminado, até ajuste ou exclusão na tela de Faltas Justificadas; não há expiração automática.
- **Exclusão de período**: restaura o valor do professor preservado no momento da substituição; quando não havia lançamento, o registro fica ausente (não vira presença nem falta). A mesma restauração vale para aulas e dias que saem do intervalo ao editar o período.
- **Salvar e continuar**: preserva as escolhas de abono e situação para o próximo cadastro e limpa apenas a descrição.
- **Auditoria**: segue o padrão do sistema, com registro individual para o catálogo e resumo com contagens para aplicações em lote, incluindo as substituições.
- **Permissões**: as telas usam recursos no padrão `modulo.recurso` já adotado pelo sistema; não há novos tipos de permissão além de visualizar, criar, editar e excluir.
- **Sem anexos**: atestados e documentos comprobatórios não são anexados nesta entrega; a observação é texto livre.
- **Janela da matrícula**: a listagem mostra apenas alunos com matrícula ativa na turma e a aplicação considera somente aulas e dias dentro do período ativo da matrícula; datas fora da janela são ignoradas.
- **Sem notificações**: não há aviso automático a responsáveis, professores ou portal nesta entrega.
- **Sem novas dependências**: a entrega reutiliza componentes, padrões e bibliotecas existentes.

## Dependencies

- Catálogo de escolas, ano letivo ativo e contexto da escola do usuário.
- Perfis e permissões por recurso (`modulo.recurso`).
- Cadastro de turmas, critério de frequência (Aula Dada / Dia Letivo) e quadro de aulas.
- Calendário da etapa, dias de funcionamento e sábados letivos.
- Matrículas, vínculo do aluno com a turma e período ativo da matrícula.
- Diário de Classe (frequência por aula e por dia).
- Indicadores de frequência: Boletim, Rendimento Escolar, Painel do Aluno, Dashboard, Fechamento e Conselho de Classe.
- Auditoria do sistema.
- Design System: listagens, filtros, modais, estados vazios, confirmações e componentes de feedback.

## Out of Scope

- Anexar ou armazenar atestados e documentos comprobatórios.
- Notificar responsáveis, professores ou portal sobre a justificativa.
- Exibir justificativas no Portal do Responsável.
- Integração com sistemas externos ou importação em lote de justificativas.
- Cálculo de abono por disciplina específica dentro da mesma turma.
- Limite de quantidade de faltas justificadas por período ou por aluno.
- Relatório analítico específico de justificativas (a tela de Faltas Justificadas é operacional).
- Exclusão definitiva de justificativas do catálogo.
- Alteração das regras de aprovação, recuperação ou fechamento além do tratamento da frequência.
- Redesenho visual das telas do Diário de Classe.
