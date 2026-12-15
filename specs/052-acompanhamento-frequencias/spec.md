# Feature Specification: Acompanhamento de Frequências — Consulta por Turma e por Aluno

**Feature Branch**: `052-acompanhamento-frequencias`

**Created**: 2026-12-10

**Status**: Draft

**Input**: User description: "Acompanhamento de Frequências — reunir em uma única tela, para consulta da coordenação e da secretaria, as informações de frequência dos alunos. A tela não registra frequência: consulta os registros que os professores e a coordenação lançaram. Localização em Gestão Acadêmica. Todos os percentuais desta tela, do Diário de Classe e do Dashboard vêm da mesma função de cálculo, sem lógica separada. Inclui card de filtros (Unidade Escolar apenas superadmin, Ano letivo e Turma obrigatórios, Aluno opcional), card de Acompanhamento com filtro Mês e blocos de Resumo do aluno, Por disciplina e Por mês, visão da turma sem aluno selecionado e regras de exibição para disciplina/mês sem lançamentos, aluno transferido ou desistente e faltas justificadas abonadas."

## Contexto

A coordenação e a secretaria precisam conferir a frequência de um aluno ou de uma turma inteira sem percorrer o Diário de Classe aula por aula, sem depender da leitura de cada disciplina e sem reconciliar números entre telas. Hoje essa conferência é fragmentada: o Diário mostra o percentual por aluno, o Rendimento mostra a frequência ao lado do desempenho, o Dashboard mostra indicadores por turma e o Boletim detalha a frequência por período. Cada consulta exige uma tela diferente e, em alguns casos, um recorte diferente.

Esta entrega cria uma tela **exclusivamente de consulta**, em Gestão Acadêmica, que reúne em um só lugar:

1. **O resumo do aluno** — percentual total de frequência e as contagens de lançamentos, presenças e faltas (as faltas justificadas já compõem presenças ou faltas).
2. **O detalhamento por disciplina** — somente em turmas de Aula Dada, com uma linha por disciplina e uma linha de total que fecha com o resumo.
3. **A evolução por mês** — uma linha por mês do ano letivo, com "Sem registros" nos meses sem lançamentos.
4. **A visão da turma** — quando nenhum aluno está selecionado, uma tabela única com uma linha por aluno, permitindo abrir a visão individual.

A tela não cria, altera nem exclui frequência. Ela lê os registros lançados pelos professores e pela coordenação e aplica **a mesma regra de cálculo** usada pelo Diário de Classe e pelo Dashboard, sem lógica paralela. Consultas não geram auditoria.

Esta spec define **comportamento observável, regras de exibição e regras de cálculo**. Não define implementação.

## Clarifications

### Session 2026-12-10

- Q: Sem aluno selecionado, como o card de Acompanhamento deve se organizar, considerando que o Bloco 2 (Por disciplina) e o Bloco 3 (Por mês) são definidos para a visão individual? → A: Os Blocos 2 e 3 dão lugar a **uma única tabela da turma**, com uma linha por aluno (nome, % total e faltas). Resumo, Por disciplina e Por mês aparecem apenas na visão individual.

## Product Experience Principles Applied *(mandatory)*

### Applied Principles

- **PE-101** — A tela possui um único objetivo: permitir a consulta da frequência de um aluno ou de uma turma.
- **PE-102** — O propósito fica evidente pelo título "Acompanhamento de Frequências", pela descrição e pela organização em filtros → acompanhamento.
- **PE-201** — Na visão individual, o percentual total e as contagens do Resumo são a informação principal; disciplinas e meses são detalhamentos.
- **PE-202** — Filtros aparecem antes do acompanhamento; o Resumo do aluno e o percentual ficam acima da dobra no desktop.
- **PE-203** — O percentual total recebe maior peso visual que as contagens e que as colunas secundárias.
- **PE-204** — Resumo, Por disciplina e Por mês são blocos distintos, cada um compreensível isoladamente.
- **PE-205** — Na visão da turma, a tabela é paginada; detalhes de disciplina e de mês são acessados ao abrir o aluno, não exibidos para toda a turma de uma vez.
- **PE-301** — A tela monitora indicadores de frequência de um conjunto de alunos, usando layout de acompanhamento com filtros e blocos de indicadores.
- **PE-302** — A visão da turma funciona como listagem para localizar e selecionar um aluno.
- **PE-402** — Erros de consulta informam o que aconteceu e orientam a próxima ação, sem termos técnicos.
- **PE-404** — Enquanto os dados são consultados, a tela comunica que o carregamento está em andamento.
- **PE-501** — Estados vazios orientam o próximo passo: turma sem alunos, turma sem registros no ano letivo, superadmin sem unidade selecionada.
- **PE-502** — Filtro sem resultado é diferenciado de turma sem alunos e de turma sem registros.
- **PE-601** — A consulta permanece possível em qualquer dispositivo, inclusive abrir o aluno a partir da tabela da turma.
- **PE-602** — Nenhuma tabela exige rolagem horizontal; em telas pequenas, as tabelas viram cartões e os blocos rolam verticalmente.
- **PE-603** — Filtros, pills, botões e o nome clicável do aluno mantêm área de toque adequada no celular.
- **PE-604** — Em telas pequenas, nome do aluno, percentual e faltas continuam sendo as informações prioritárias.
- **PE-701** — O fluxo tem começo e fim claros: escolher ano letivo e turma → consultar → (opcional) abrir o aluno.
- **PE-703** — O operador sempre sabe em qual escola, ano letivo, turma, aluno e recorte de mês está consultando.
- **PE-704** — Ano letivo pré-selecionado, turma obrigatória e aluno opcional reduzem a carga de escolha; nada é exibido sem contexto suficiente.
- **PE-801** — Percentuais e contagens são apresentados em tabelas; a evolução mensal usa uma tabela ordenada por mês.
- **PE-803** — Disciplinas e meses são apresentados em linhas comparáveis, com o mesmo conjunto de colunas.
- **PE-804** — O bloco Por mês evidencia a evolução da frequência ao longo do ano letivo.
- **PE-805** — Turmas grandes são paginadas e a visão individual concentra o detalhamento, evitando exposição simultânea de todos os dados.
- **PE-901** — "Sem registros", situação da disciplina e percentuais não dependem exclusivamente de cor; usam texto e/ou rótulo.
- **PE-902** — Filtros, tabelas, paginação e abertura do aluno são operáveis por teclado, com foco visível.
- **PE-904** — O filtro Período e a seleção de aluno comunicam claramente o estado selecionado.
- **PE-905** — Mensagens usam linguagem do domínio: "Sem registros", "Ainda não há registros de frequência para esta turma neste ano letivo.", "Selecione a unidade escolar".

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Consulta individual do aluno em turma de Aula Dada (Priority: P1)

A coordenação abre **Gestão Acadêmica > Acompanhamento de Frequências**. O ano letivo já vem preenchido com o ano ativo. Ela escolhe a turma, seleciona um aluno e passa a ver o resumo da frequência daquele aluno no ano letivo: percentual total, aulas lançadas, presenças e faltas. Abaixo, vê uma linha por disciplina com as mesmas contagens e o percentual de cada uma, além de uma linha de total que fecha com o resumo. No bloco Por mês, vê a evolução de cada mês do ano letivo, com "Sem registros" nos meses sem lançamentos e uma linha de total. Ao escolher um mês no filtro Período do subcard Por disciplina, o bloco passa a mostrar somente as aulas daquele mês, mantendo o Resumo e o bloco Por mês com o ano letivo.

**Why this priority**: É o núcleo da tela — a conferência individual que hoje exige percorrer o Diário, o Rendimento e o Boletim. Entrega valor sozinha.

**Independent Test**: Em uma turma de Aula Dada com lançamentos em pelo menos duas disciplinas e em dois meses, selecionar um aluno e conferir o percentual total, as contagens do Resumo, a soma das disciplinas e as linhas mensais; depois escolher um mês e conferir que apenas o bloco Por disciplina mudou.

**Acceptance Scenarios**:

1. **Given** o módulo Gestão Acadêmica, **When** o operador com permissão abre "Acompanhamento de Frequências", **Then** vê o card de filtros com Unidade Escolar (somente superadmin), Ano letivo, Turma e Aluno.
2. **Given** a tela recém-aberta, **When** existe um ano letivo ativo, **Then** ele já vem selecionado e a tela não exibe dados até a turma ser escolhida.
3. **Given** ano letivo e turma preenchidos e nenhum aluno selecionado, **When** o card de Acompanhamento carrega, **Then** é exibida a visão da turma e não os blocos individuais.
4. **Given** um aluno selecionado, **When** o card de Acompanhamento carrega, **Then** são exibidos o Resumo do aluno, o bloco Por disciplina (turma de Aula Dada) e o bloco Por mês.
5. **Given** o Resumo do aluno, **When** exibido, **Then** apresenta percentual total, aulas lançadas, presenças e faltas, sem o KPI de faltas justificadas.
6. **Given** o bloco Por disciplina, **When** exibido, **Then** apresenta uma linha por disciplina da turma, com disciplina, aulas lançadas, presenças, faltas e percentual, seguida de uma linha de total.
7. **Given** o bloco Por disciplina com lançamentos em duas disciplinas e o filtro Período em "Ano inteiro", **When** exibido, **Then** a linha de total é igual, em lançamentos, presenças, faltas e percentual, ao Resumo do aluno.
8. **Given** uma disciplina sem aulas lançadas no período consultado, **When** exibida, **Then** a linha mostra "Sem registros" e não 0%, e essa disciplina não altera o percentual total.
9. **Given** o bloco Por mês, **When** exibido, **Then** apresenta uma linha para cada mês do ano letivo, em ordem crescente, com aulas lançadas, presenças, faltas e percentual, e uma linha de total que soma os lançamentos e calcula presenças ÷ lançamentos (não a média das porcentagens).
10. **Given** um mês sem lançamentos, **When** exibido no bloco Por mês, **Then** as colunas de contagem e o percentual mostram "Sem registros" e não 0%.
11. **Given** o filtro Período no subcard Por disciplina com "Ano inteiro" selecionado, **When** o operador escolhe um mês específico, **Then** o bloco Por disciplina exibe carregamento e depois passa a considerar somente as aulas lançadas naquele mês, e o Resumo e o bloco Por mês permanecem com o ano letivo.
12. **Given** o filtro Período com um mês selecionado, **When** o operador volta para "Ano inteiro", **Then** o bloco Por disciplina volta a considerar o ano letivo.
13. **Given** um aluno sem nenhum lançamento no ano letivo, **When** selecionado, **Then** o Resumo e o bloco Por disciplina indicam "Sem registros" em vez de 0%.
14. **Given** a turma com lançamentos, **When** o operador seleciona outro aluno no filtro Aluno, **Then** o card de Acompanhamento é recarregado para o novo aluno, mantendo ano letivo, turma e mês.
15. **Given** a turma com lançamentos, **When** o operador limpa o filtro Aluno, **Then** a tela volta para a visão da turma.

---

### User Story 2 - Visão da turma e abertura da visão individual (Priority: P1)

Sem selecionar um aluno, a coordenação vê a turma inteira no card de Acompanhamento: uma tabela única com uma linha por aluno, contendo nome, percentual total de frequência e faltas. O filtro Período fica no cabeçalho do card e ajusta o recorte da tabela. Clicando no nome do aluno, a visão individual é aberta na mesma tela, com o Resumo, o Por disciplina e o Por mês, e o filtro Aluno passa a refletir a escolha. Alunos sem lançamentos aparecem como "Sem registros".

**Why this priority**: É o uso mais frequente da coordenação — enxergar a turma de cima e identificar quem precisa de atenção — e é a porta de entrada para o detalhe.

**Independent Test**: Em uma turma com alunos com e sem lançamentos, abrir a tela sem aluno, conferir a tabela única, clicar no nome de um aluno e confirmar que a visão individual corresponde à linha que originou o clique.

**Acceptance Scenarios**:

1. **Given** ano letivo e turma preenchidos e nenhum aluno selecionado, **When** o card de Acompanhamento carrega, **Then** é exibida uma tabela única com uma linha por aluno e as colunas nome, % total e faltas.
2. **Given** a tabela da turma, **When** exibida, **Then** não são exibidos os blocos Por disciplina nem Por mês.
3. **Given** um aluno sem lançamentos, **When** aparece na tabela da turma, **Then** as colunas de percentual e faltas mostram "Sem registros".
4. **Given** um aluno na tabela da turma, **When** o operador clica no nome, **Then** a visão individual daquele aluno é aberta na mesma tela e o filtro Aluno passa a exibir o aluno selecionado.
5. **Given** a visão individual aberta a partir da tabela, **When** o operador limpa o filtro Aluno, **Then** a visão da turma é restaurada com o mesmo ano letivo, turma e mês.
6. **Given** a tabela da turma, **When** o operador aplica um mês no filtro Período, **Then** as colunas da tabela exibem carregamento e depois refletem apenas aquele mês.
7. **Given** a tabela da turma, **When** o operador retorna para "Ano inteiro", **Then** as colunas voltam a refletir o ano letivo.
8. **Given** uma turma com muitos alunos, **When** a tabela é exibida, **Then** a listagem é paginada e informa quantos alunos estão sendo exibidos.
9. **Given** uma turma sem alunos matriculados no ano letivo, **When** exibida, **Then** o estado vazio informa que a turma não possui alunos e não oferece ações de lançamento.
10. **Given** um aluno transferido ou desistente durante o ano letivo, **When** exibido na tabela da turma, **Then** ele permanece consultável e seu percentual considera apenas o período em que a matrícula esteve ativa na turma.
11. **Given** a tabela da turma, **When** o operador percorre as linhas pelo teclado, **Then** consegue abrir o aluno com Enter ou Espaço, com foco visível.
12. **Given** a tabela da turma em um celular, **When** exibida, **Then** cada aluno é apresentado em um cartão com nome, % total e faltas, sem rolagem horizontal.

---

### User Story 3 - Consulta em turma de Dia Letivo (Priority: P2)

Em uma turma cuja frequência é lançada por dia letivo, a coordenação consulta um aluno ou a turma. A tela mostra o Resumo e o bloco Por mês com dias lançados, sem o bloco Por disciplina, porque não há disciplina no lançamento diário. As regras de presença, falta, falta justificada e "Sem registros" são as mesmas.

**Why this priority**: Garante que a tela funcione nos dois critérios de frequência do sistema, sem oferecer um bloco de disciplina que não existe nesse critério.

**Independent Test**: Em uma turma de Dia Letivo com lançamentos em três meses, abrir um aluno e conferir o Resumo e as linhas mensais, confirmando a ausência do bloco Por disciplina; repetir na visão da turma.

**Acceptance Scenarios**:

1. **Given** uma turma cujo critério é Dia Letivo, **When** um aluno é selecionado, **Then** são exibidos o Resumo e o bloco Por mês, sem o bloco Por disciplina.
2. **Given** o bloco Por mês de uma turma de Dia Letivo, **When** exibido, **Then** a coluna de lançamentos é "Dias lançados", contendo presenças, faltas e percentual, com linha de total ao final.
3. **Given** um mês sem lançamentos em uma turma de Dia Letivo, **When** exibido, **Then** o mês mostra "Sem registros".
4. **Given** a visão da turma de Dia Letivo, **When** exibida, **Then** a tabela única de alunos é apresentada com as mesmas colunas da visão da turma de Aula Dada.
5. **Given** um aluno de turma de Dia Letivo, **When** o operador escolhe um mês, **Then** a tabela da turma passa a refletir o mês e a visão individual mantém Resumo e Por mês com o ano letivo.
6. **Given** uma turma de Dia Letivo com registros apenas em dias letivos do calendário, **When** o percentual é calculado, **Then** dias sem lançamento não entram no denominador.

---

### User Story 4 - Paridade dos percentuais com Diário e Dashboard (Priority: P2)

A coordenação confere o percentual de um aluno no Acompanhamento de Frequências e compara com o mesmo aluno no Diário de Classe (aba Aluno) e com a frequência da turma no Dashboard. Os números coincidem, porque todos usam a mesma regra: falta justificada abonada conta como presença; falta justificada não abonada (ou pendente) conta como falta; somente lançamentos efetivos entram no cálculo; a janela da matrícula é respeitada; horários inativos não entram; faltas justificadas compõem presenças ou faltas, sem coluna própria na tela.

**Why this priority**: É o critério de confiança da tela. Sem paridade, a consulta cria uma quarta versão da verdade e perde utilidade.

**Independent Test**: Para o mesmo aluno e recorte, comparar o percentual do Acompanhamento com o do Diário (aba Aluno) e com o do Dashboard da turma, incluindo dias com falta justificada abonada e não abonada e um aluno transferido no meio do ano.

**Acceptance Scenarios**:

1. **Given** uma falta justificada com abono, **When** o percentual é calculado nesta tela, no Diário e no Dashboard, **Then** ela conta como presença em todas as telas e não é somada às faltas.
2. **Given** uma falta justificada sem abono, **When** o percentual é calculado, **Then** ela conta como falta e não é somada às presenças.
3. **Given** uma falta justificada pendente ou legada (sem justificativa informada), **When** o percentual é calculado, **Then** ela é tratada como falta, conforme a regra vigente.
4. **Given** um aluno com 20 aulas lançadas, 15 presenças, 2 faltas justificadas abonadas, 2 faltas justificadas não abonadas e 1 falta comum, **When** o Resumo é exibido, **Then** presenças = 17, faltas = 3 e frequência = 85% (as 4 faltas justificadas compõem 2 presenças abonadas e 2 faltas não abonadas).
5. **Given** registros ligados a horários inativos do quadro de aulas, **When** o percentual de uma turma de Aula Dada é calculado, **Then** esses registros não entram no cálculo.
6. **Given** um aluno transferido ou desistente, **When** o percentual é calculado, **Then** somente registros entre a data de matrícula e a data de saída entram no cálculo.
7. **Given** a mesma turma e o mesmo recorte, **When** o percentual do Acompanhamento é comparado com o do Diário (aba Aluno) e com o do Dashboard, **Then** os valores coincidem.
8. **Given** um registro de frequência de uma aula extra ou de um sábado letivo, **When** o percentual é calculado, **Then** ele entra no cálculo como qualquer aula lançada.
9. **Given** um registro fora da janela do ano letivo, **When** o percentual é calculado, **Then** ele não entra no cálculo.

---

### Edge Cases

- **Turma sem nenhum registro no ano letivo**: a tela exibe a mensagem "Ainda não há registros de frequência para esta turma neste ano letivo." e não tabelas com 0%.
- **Turma de Aula Dada sem quadro de aulas ativo**: não há registros válidos; a turma é tratada como sem registros.
- **Disciplina sem lançamentos no mês selecionado**: mostra "Sem registros" e não entra no total.
- **Mês sem lançamentos**: mostra "Sem registros" e não 0%.
- **Aluno sem lançamentos**: Resumo e blocos mostram "Sem registros"; na tabela da turma, as colunas do aluno também.
- **Aluno transferido ou desistente**: aparece na consulta e tem a frequência limitada à janela ativa da matrícula; registros posteriores à saída são ignorados.
- **Aluno com mais de um vínculo no ano** (curricular e AEE/complementar): a tela considera somente a turma selecionada; não soma vínculos.
- **Aluno matriculado em mais de uma turma no ano**: cada turma é consultada isoladamente.
- **Turma multietapa ou com método misto**: o critério de frequência é o mesmo já aplicado pelo Diário de Classe para a turma; a tela não cria critério próprio.
- **Registro com horário inativo**: é ignorado, como no Boletim, no Rendimento e no Dashboard.
- **Registro sem disciplina identificada em turma de Aula Dada**: é agrupado em "Sem disciplina" no bloco Por disciplina, para que a linha de total continue fechando com o Resumo.
- **Aula extra que substitui a grade no dia**: entra como aula lançada normal.
- **Sábado letivo**: entra como dia/aula lançada quando houver registro; sábado sem registro não entra no denominador.
- **Justificativa do catálogo inativada**: o tratamento gravado no lançamento é mantido; a tela não depende do cadastro atual.
- **Falta justificada abonada**: conta como presença no percentual; não há coluna própria de faltas justificadas.
- **Percentual com dízima**: é exibido como número inteiro, com a mesma regra de arredondamento das demais telas do sistema.
- **Divisão por zero** (nenhum lançamento): o resultado é "Sem registros", nunca 0%.
- **Superadmin sem unidade escolar selecionada**: a tela orienta selecionar a unidade antes de carregar turmas e não consulta dados de escola alguma.
- **Usuário de escola**: vê apenas as turmas da própria unidade; a tentativa de consultar outra unidade é negada.
- **Permissão revogada durante a sessão**: a próxima consulta exibe acesso negado, sem expor dados.
- **Turma fechada**: a consulta continua disponível; a tela não permite nenhuma alteração.
- **Turma sem alunos no ano letivo**: estado vazio informa que a turma não possui alunos.
- **Filtro Período com um mês sem lançamentos**: o bloco Por disciplina mostra todas as disciplinas como "Sem registros" e o total como "Sem registros"; o Resumo não muda.
- **Ano letivo sem data inicial ou final**: a lista de meses do bloco Por mês é derivada do intervalo disponível; sem intervalo, o bloco informa que não há meses para exibir.
- **Volume alto de alunos**: a visão da turma é paginada; a consulta individual não carrega a turma inteira.
- **Celular**: filtros, tabela da turma, blocos e mês funcionam em uma coluna, sem rolagem horizontal.

## Requirements *(mandatory)*

### Functional Requirements

#### Acesso, localização e permissões

- **FR-001**: O sistema MUST oferecer a tela "Acompanhamento de Frequências" no módulo Gestão Acadêmica, acessível conforme a permissão do perfil do operador.
- **FR-002**: A tela MUST ser exclusivamente de consulta: MUST NOT criar, alterar, excluir ou importar registros de frequência.
- **FR-003**: Consultas MUST NOT gerar registros de auditoria; as alterações de frequência e de faltas justificadas continuam auditadas nas telas de origem.
- **FR-004**: O operador MUST ver somente as turmas da própria unidade escolar; o superadmin MUST poder consultar qualquer unidade.
- **FR-005**: A tela MUST ser negada quando o operador não possuir permissão de visualização, sem expor dados de nenhuma escola.

#### Filtros e contexto

- **FR-006**: O card de filtros MUST conter Unidade Escolar (visível somente para superadmin), Ano letivo (obrigatório), Turma (obrigatória) e Aluno (opcional).
- **FR-007**: O Ano letivo MUST vir pré-selecionado com o ano ativo, quando existir.
- **FR-008**: A tela MUST NOT exibir dados de acompanhamento enquanto Ano letivo e Turma não estiverem preenchidos.
- **FR-009**: A lista de turmas MUST ser limitada à unidade escolar do operador (ou à unidade escolhida pelo superadmin) e ao ano letivo selecionado.
- **FR-010**: O filtro Aluno MUST permitir buscar por nome ou CPF e MUST listar somente alunos com matrícula na turma e ano letivo selecionados, incluindo matrículas transferidas ou encerradas.
- **FR-011**: Com aluno selecionado, a tela MUST exibir a visão individual; sem aluno selecionado, MUST exibir a visão da turma.
- **FR-012**: O superadmin sem unidade escolar selecionada MUST receber orientação para selecionar a unidade, sem consulta de dados.
- **FR-013**: O filtro Aluno MUST poder ser limpo, retornando à visão da turma, preservando ano letivo, turma e mês.

#### Card de Acompanhamento e filtro Mês

- **FR-014**: O filtro de período ("Ano inteiro" como padrão e os meses do ano letivo como opções) MUST ter um título visível ("Período") e MUST ficar no cabeçalho do card Acompanhamento na visão da turma e no subcard Por disciplina na visão individual de Aula Dada; na visão individual de Dia Letivo, o filtro não é exibido.
- **FR-015**: A visão individual MUST conter, nesta ordem, o botão "Voltar" (que retorna à visão da turma), o Resumo do aluno, o bloco Por disciplina (somente em turma de Aula Dada) e o bloco Por mês; não exibe badges de ano, turma, aluno ou período.
- **FR-016**: A visão da turma MUST substituir os blocos Por disciplina e Por mês por uma única tabela de alunos; não exibe badges de ano, turma ou período.
- **FR-017**: O filtro de período MUST alterar somente o bloco Por disciplina, na visão individual, e as colunas da tabela de alunos, na visão da turma; durante a atualização, a tabela afetada MUST exibir estado de carregamento no lugar dos dados anteriores, sem manter os dados do período anterior visíveis.
- **FR-018**: O filtro de período MUST NOT alterar o Resumo do aluno nem o bloco Por mês, que permanecem com o ano letivo.

#### Regra de cálculo

- **FR-019**: Todos os percentuais da tela MUST usar a mesma regra de cálculo do Diário de Classe e do Dashboard, sem lógica paralela.
- **FR-020**: Presenças MUST ser a soma dos registros de presença com as faltas justificadas abonadas.
- **FR-021**: Faltas MUST ser a soma das faltas não justificadas com as faltas justificadas não abonadas, pendentes ou legadas.
- **FR-022**: Faltas justificadas MUST ser o total de faltas justificadas, abonadas ou não, calculado para compor presenças e faltas; a tela MUST NOT exibir KPI nem coluna própria de faltas justificadas.
- **FR-023**: Aulas ou dias lançados MUST ser o total de registros efetivamente lançados com presença, falta ou falta justificada, sem usar o total previsto no quadro de aulas.
- **FR-024**: O percentual de frequência MUST ser presenças ÷ aulas ou dias lançados, exibido como número inteiro com a mesma regra de arredondamento das demais telas.
- **FR-025**: Quando não houver lançamentos, o percentual MUST ser exibido como "Sem registros", nunca como 0%.
- **FR-026**: Faltas justificadas abonadas MUST contar como presença no percentual e MUST NOT ser somadas às faltas; não há coluna própria de faltas justificadas.
- **FR-027**: Faltas justificadas não abonadas MUST contar como falta no percentual; não há coluna própria de faltas justificadas.
- **FR-028**: Somente registros dentro da janela ativa da matrícula do aluno (data de matrícula até data de saída, quando houver) MUST entrar no cálculo.
- **FR-029**: Somente registros dentro da janela do ano letivo MUST entrar no cálculo.
- **FR-030**: Em turmas de Aula Dada, somente registros vinculados a horários ativos do quadro de aulas ativo (grade e aulas extras ativas) MUST entrar no cálculo.
- **FR-031**: Em turmas de Dia Letivo, MUST ser considerados os registros de frequência por dia da turma.
- **FR-032**: Registros com status vazio MUST ser ignorados.
- **FR-033**: Aulas extras e sábados letivos com registro MUST entrar no cálculo como qualquer aula ou dia lançado.

#### Resumo do aluno

- **FR-034**: O Resumo MUST exibir percentual total de frequência, aulas ou dias lançados, presenças e faltas; o KPI de faltas justificadas MUST NOT ser exibido, pois as faltas justificadas abonadas já compõem as presenças e as não abonadas já compõem as faltas.
- **FR-035**: O percentual total do Resumo MUST ser igual ao percentual exibido na aba Aluno do Diário de Classe para o mesmo aluno, turma e recorte.
- **FR-036**: O Resumo MUST considerar o ano letivo inteiro, independentemente do filtro Mês.
- **FR-037**: Quando o aluno não tiver lançamentos no ano letivo, o Resumo MUST indicar "Sem registros" em vez de 0%.

#### Bloco Por disciplina

- **FR-038**: O bloco Por disciplina MUST existir somente em turmas de Aula Dada.
- **FR-039**: O bloco MUST listar uma linha por disciplina da turma no ano letivo, com Disciplina, Aulas lançadas, Presenças, Faltas e % de frequência.
- **FR-040**: O bloco MUST exibir uma linha de total que soma todas as disciplinas. Com "Ano inteiro", a linha de total MUST coincidir com o Resumo do aluno em lançamentos, presenças, faltas e percentual; com um mês selecionado, a linha de total MUST refletir a soma das disciplinas naquele mês, e o Resumo MUST permanecer com o ano letivo.
- **FR-041**: Com um mês selecionado, o bloco MUST considerar somente as aulas lançadas naquele mês; com "Ano inteiro", MUST considerar o ano letivo.
- **FR-042**: Disciplina sem aulas lançadas no período MUST exibir "Sem registros" e MUST NOT entrar no percentual total.
- **FR-043**: Registros sem disciplina identificada MUST ser agrupados em "Sem disciplina", para preservar a igualdade entre a linha de total e a soma dos lançamentos do recorte.
- **FR-044**: As disciplinas MUST ser ordenadas de forma estável (ordem alfabética), com a linha de total ao final.

#### Bloco Por mês

- **FR-045**: O bloco Por mês MUST existir na visão individual, nos dois critérios de frequência.
- **FR-046**: O bloco MUST listar uma linha para cada mês do ano letivo, em ordem cronológica crescente, somando todas as disciplinas.
- **FR-047**: Em turmas de Aula Dada, as linhas MUST usar a coluna "Aulas lançadas"; em turmas de Dia Letivo, "Dias lançados"; ambas com Presenças, Faltas e % de frequência. O bloco MUST exibir uma linha de total com a soma de lançamentos, presenças e faltas e o percentual calculado como presenças ÷ lançamentos do total, MUST NOT ser a média das porcentagens mensais.
- **FR-048**: Mês sem lançamentos MUST exibir "Sem registros" nas contagens e no percentual, nunca 0%.
- **FR-049**: O bloco Por mês MUST NOT ser afetado pelo filtro Mês.
- **FR-050**: A soma dos lançamentos, presenças e faltas dos meses MUST coincidir com o Resumo do aluno e com a linha de total do bloco Por mês; o percentual do total MUST ser presenças ÷ lançamentos do total, nunca a média das porcentagens mensais.

#### Visão da turma

- **FR-051**: Sem aluno selecionado, a tela MUST exibir uma única tabela com uma linha por aluno, contendo nome, % total e faltas.
- **FR-052**: A tabela da turma MUST considerar todos os alunos com matrícula na turma no ano letivo, incluindo transferidos e desistentes.
- **FR-053**: Aluno sem lançamentos MUST exibir "Sem registros" nas colunas de percentual e faltas.
- **FR-054**: O nome do aluno MUST ser acionável e MUST abrir a visão individual do aluno na mesma tela, atualizando o filtro Aluno.
- **FR-055**: A tabela da turma MUST ser paginada e MUST informar quantos alunos estão sendo exibidos.
- **FR-056**: O filtro Mês MUST ajustar o recorte das colunas da tabela da turma; "Ano inteiro" MUST usar o ano letivo.
- **FR-057**: A tabela da turma MUST permitir abrir o aluno por teclado, com foco visível.

#### Exibição, estados e mensagens

- **FR-058**: Turma sem nenhum registro no ano letivo MUST exibir a mensagem "Ainda não há registros de frequência para esta turma neste ano letivo." e MUST NOT exibir tabelas com 0%.
- **FR-059**: Turma sem alunos no ano letivo MUST exibir estado vazio informando que a turma não possui alunos.
- **FR-060**: A tela MUST diferenciar "turma sem alunos", "turma sem registros", "filtro sem resultado" e "aluno sem registros".
- **FR-061**: Enquanto os dados forem consultados, a tela MUST comunicar o carregamento.
- **FR-062**: Erros de consulta MUST informar o que aconteceu e orientar a próxima ação, sem termos técnicos.
- **FR-063**: "Sem registros", percentuais e demais estados MUST NOT depender exclusivamente de cor; MUST usar texto e/ou rótulo.
- **FR-064**: A tela MUST ser responsiva de 320 px a telas maiores, sem rolagem horizontal, convertendo tabelas em cartões em telas pequenas.
- **FR-065**: Filtros, pills, paginação e nomes de alunos MUST manter área de toque adequada no celular.
- **FR-066**: O contexto consultado MUST continuar identificável pelos filtros e pelo filtro de período; não há exigência de badges de ano, turma, aluno ou período.
- **FR-067**: A visão individual MUST oferecer o botão "Voltar", que limpa o aluno selecionado e retorna à visão da turma preservando ano letivo, turma e período.
- **FR-068**: O filtro de período MUST ter título visível ("Período") tanto no cabeçalho do card Acompanhamento (visão da turma) quanto no subcard Por disciplina (visão individual de Aula Dada).
- **FR-069**: Ao trocar o período, a tabela afetada MUST exibir estado de carregamento (esqueleto/«Carregando...») no lugar dos dados do período anterior até a conclusão da consulta.
- **FR-070**: No bloco Por disciplina, a disciplina com percentual abaixo da frequência mínima do método da turma MUST exibir ícone de atenção vermelho, a quantidade de faltas em vermelho e o percentual em vermelho; disciplinas sem lançamentos não são sinalizadas.
- **FR-071**: No bloco Por mês, o mês com percentual abaixo da frequência mínima do método da turma MUST exibir ícone de atenção vermelho, a quantidade de faltas em vermelho e o percentual em vermelho; meses sem lançamentos não são sinalizados.
- **FR-072**: Na visão da turma, o aluno com % total abaixo da frequência mínima do método da turma MUST exibir ícone de atenção vermelho e o % total em vermelho; alunos sem lançamentos não são sinalizados.
- **FR-073**: O filtro Turma MUST exibir apenas o nome da turma, sem a etapa de ensino ao lado.
- **FR-074**: O controle de limpar do filtro Aluno MUST ficar dentro do campo de seleção, sem quebrar o layout.
- **FR-075**: A linha de total do bloco Por disciplina MUST exibir o % de frequência em vermelho quando o total estiver abaixo da frequência mínima do método.
- **FR-076**: A linha de total do bloco Por mês MUST exibir o % de frequência em vermelho quando o total estiver abaixo da frequência mínima do método.

## Key Entities

- **Registro de frequência**: presença, falta ou falta justificada de um aluno em uma aula (Aula Dada) ou em um dia letivo (Dia Letivo), com data, vínculo à disciplina e ao horário quando aplicável, e o tratamento da justificativa (abonada ou não abonada).
- **Matrícula**: vínculo do aluno com a turma no ano letivo, com data de matrícula e data de saída; define a janela de validade da frequência.
- **Turma**: agrupamento de alunos com etapa, ano letivo, disciplinas e critério de frequência (Aula Dada ou Dia Letivo).
- **Ano letivo**: período de referência da consulta, com data inicial e final; define os meses exibidos no bloco Por mês.
- **Disciplina**: componente curricular da turma em turmas de Aula Dada; unidade do bloco Por disciplina.
- **Aluno**: pessoa matriculada na turma; unidade da visão da turma e da visão individual.
- **Período consultado**: combinação de ano letivo e mês ("Ano inteiro" ou um mês específico), usada para recortar o bloco Por disciplina e as colunas da tabela da turma.
- **Indicador de frequência**: conjunto de totais e percentual — lançamentos, presenças, faltas e % de frequência — exibido no Resumo, nos blocos e na tabela da turma.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Em 10 de 10 alunos comparados entre o Acompanhamento e a aba Aluno do Diário de Classe, o percentual total é idêntico.
- **SC-002**: Em 10 de 10 comparações entre o Acompanhamento e o Dashboard para a mesma turma e recorte, o percentual coincide.
- **SC-003**: Em 20 de 20 conferências com o filtro Mês em "Ano inteiro", a linha de total do bloco Por disciplina é idêntica ao Resumo do aluno em todas as colunas.
- **SC-004**: Em 20 de 20 conferências, a linha de total do bloco Por mês (soma dos lançamentos, presenças e faltas) e o seu percentual (presenças ÷ lançamentos) são idênticos ao Resumo do aluno, nunca a média das porcentagens mensais.
- **SC-005**: Em 10 de 10 casos, falta justificada abonada conta como presença; em 10 de 10, falta justificada não abonada conta como falta.
- **SC-006**: Em 10 de 10 consultas com filtro Mês, somente o bloco Por disciplina (ou a tabela da turma) muda; o Resumo e o bloco Por mês permanecem iguais.
- **SC-007**: Em 10 de 10 turmas, todos os meses do ano letivo aparecem no bloco Por mês, com "Sem registros" onde não houver lançamentos.
- **SC-008**: Em 10 de 10 disciplinas sem lançamentos, a linha mostra "Sem registros" e nunca 0%.
- **SC-009**: Em 10 de 10 alunos transferidos ou desistentes, nenhum registro posterior à data de saída entra no cálculo.
- **SC-010**: Em 10 de 10 turmas de Dia Letivo, a visão individual exibe Resumo e Por mês e não exibe Por disciplina.
- **SC-011**: Em 10 de 10 turmas sem registros no ano letivo, a mensagem "Ainda não há registros de frequência para esta turma neste ano letivo." é exibida.
- **SC-012**: Em 10 de 10 tentativas, o operador sai da tabela da turma para a visão individual em no máximo 1 clique no nome e a consulta é concluída em menos de 15 segundos.
- **SC-013**: Em 100% das consultas, nenhum registro de auditoria é gerado.
- **SC-014**: A tela não apresenta rolagem horizontal em larguras de 320 px a 1440 px, em nenhuma das visões.
- **SC-015**: Em 10 de 10 tentativas de consulta por um usuário de escola, nenhuma turma de outra unidade é acessível; o superadmin consegue alternar de unidade em 10 de 10 tentativas.
- **SC-016**: Em 10 de 10 turmas, o total de aulas ou dias lançados corresponde exatamente aos registros efetivamente lançados no recorte, e não ao total previsto no quadro de aulas.

- **SC-019**: Em 10 de 10 conferências, toda disciplina, mês ou aluno com percentual abaixo da frequência mínima do método exibe ícone de atenção vermelho e o percentual em vermelho; os itens sem lançamentos não são sinalizados.
- **SC-020**: Em 10 de 10 trocas de período, a tabela afetada exibe carregamento e não mantém os dados do período anterior visíveis durante a consulta.
- **SC-021**: Em 10 de 10 aberturas de aluno, o botão "Voltar" está disponível no card Acompanhamento e retorna à visão da turma.
- **SC-022**: Em 10 de 10 conferências, o Resumo do aluno exibe apenas percentual total, aulas/dias lançados, presenças e faltas, sem o KPI de faltas justificadas.

- **SC-023**: Em 10 de 10 casos de total abaixo da frequência mínima, o % de frequência da linha Total (Por disciplina e Por mês) é exibido em vermelho; a linha Total de Por mês coincide com a soma dos meses e com o Resumo, nunca com a média das porcentagens.

## Assumptions

- **Visão da turma em tabela única**: sem aluno selecionado, os blocos Por disciplina e Por mês são substituídos por uma tabela única de alunos, conforme decisão registrada em Clarifications. Resumo, Por disciplina e Por mês existem apenas na visão individual.
- **Escopo do filtro Mês**: o mês recorta o bloco Por disciplina (e as colunas da tabela da turma). O Resumo e o bloco Por mês permanecem com o ano letivo, para que o total do Resumo continue igual ao do Diário e a evolução mensal continue completa.
- **Meses disponíveis**: o filtro Mês e o bloco Por mês usam os meses compreendidos entre a data inicial e a data final do ano letivo. Meses fora desse intervalo não são exibidos.
- **Alunos listados**: a tabela da turma inclui todos os alunos com matrícula na turma no ano letivo, inclusive transferidos e desistentes; a janela ativa de cada matrícula limita o cálculo.
- **Filtro Aluno**: lista os alunos com matrícula na turma e ano letivo, inclusive os que já saíram, para permitir consulta histórica.
- **Disciplinas listadas**: todas as disciplinas vinculadas à turma no ano letivo; disciplinas sem lançamentos aparecem como "Sem registros".
- **Ordenação**: disciplinas em ordem alfabética, meses em ordem cronológica e alunos em ordem alfabética pelo nome.
- **Arredondamento**: percentuais são exibidos como inteiros, com a mesma regra das telas existentes; o cálculo interno usa os valores exatos.
- **Registros sem disciplina**: em turmas de Aula Dada, são agrupados em "Sem disciplina" para preservar a soma do bloco Por disciplina.
- **Turma multietapa ou mista**: o critério de frequência é o já aplicado pelo Diário de Classe para a turma; a tela não cria regra própria.
- **Aulas extras e sábados letivos**: entram no cálculo quando houver registro; não há previsão de aulas não lançadas.
- **Vínculos AEE/complementares**: a consulta é sempre da turma selecionada, sem somar outros vínculos do aluno.
- **Turma fechada**: a consulta continua disponível, pois a tela não altera dados.
- **Sem exportação**: PDF, planilha e impressão ficam fora desta entrega (construtor de relatórios).
- **Sem portal e sem alerta de evasão**: a visão do responsável e o alerta automático de risco de evasão têm regras próprias e não são alterados.
- **Permissão**: a tela usa o padrão de recurso `modulo.recurso` do sistema, com visualização, criação, edição e exclusão; como a tela é de consulta, apenas a visualização é exigida.
- **Sem novas dependências**: a entrega reutiliza componentes, padrões e bibliotecas existentes.
- **Dados de origem**: a tela depende dos lançamentos já existentes no Diário (Aula Dada e Dia Letivo) e do tratamento de faltas justificadas definido no catálogo e no lançamento; não recalcula o passado com regras novas.

## Dependencies

- Catálogo de escolas, unidade escolar do usuário e seleção de escola pelo superadmin.
- Ano letivo ativo, com data inicial e final.
- Perfis e permissões por recurso (`modulo.recurso`).
- Cadastro de turmas, etapa, disciplinas e critério de frequência (Aula Dada / Dia Letivo).
- Quadro de aulas ativo, horários ativos e aulas extras.
- Calendário da etapa, dias letivos e sábados letivos.
- Matrículas, vínculo do aluno com a turma, data de matrícula e data de saída.
- Registros de frequência por aula e por dia.
- Catálogo de justificativas de falta e tratamento (abonada / não abonada) gravado em cada lançamento.
- Regra única de cálculo de frequência já usada pelo Diário de Classe e pelo Dashboard.
- Diário de Classe (aba Aluno), Dashboard e Rendimento Escolar como referências de paridade.
- Design System: filtros, tabelas, cards, paginação, pills, estados vazios, carregamento e feedback.

## Out of Scope

- Exportação em PDF, planilha ou impressão (construtor de relatórios).
- Visão do responsável no Portal do Responsável.
- Alerta automático de risco de evasão (regra própria do Dashboard).
- Lançamento, edição ou exclusão de frequência e de faltas justificadas.
- Relatório por período avaliativo, bimestre ou trimestre (a tela usa ano letivo e mês).
- Comparação entre turmas, entre escolas ou ranking de frequência.
- Gráficos e dashboards adicionais.
- Notificações automáticas a professores, coordenação, responsáveis ou portal.
- Integração com sistemas externos e importação de frequência.
- Alteração das regras de aprovação, recuperação, fechamento ou conselho de classe.
- Redesenho das telas existentes do Diário de Classe e do Dashboard.
