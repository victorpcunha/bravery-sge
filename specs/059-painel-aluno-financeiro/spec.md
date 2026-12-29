# Feature Specification: Painel do Aluno — Financeiro, Padronização Visual e Ajustes das Abas

**Feature Branch**: `059-painel-aluno-financeiro`

**Created**: 2026-12-28

**Status**: Draft

**Input**: User description: "Ajustar o Painel do Aluno: adicionar a aba Financeiro somente leitura entre Acadêmico e Histórico; padronizar a Visão Geral (Identificação sem avatar de iniciais e com todas as turmas, Saúde com ícones/badges no destaque e título 'Outras informações de saúde', Indicadores com ícones no destaque e tooltips nos KPIs, novo card financeiro por matrícula); simplificar Desempenho removendo subcards duplicados e rotulando filtros, incluindo cards condicionais de Parecer Descritivo e Avaliação por Indicadores; exibir professores e intervalo no Quadro de Aulas; remover subcard duplicado de Ocorrências e capitalizar badges; e substituir o accent âmbar por uma superfície índigo suave, mantendo o âmbar apenas em avisos."

## Contexto

O Painel do Aluno reúne, em uma única tela, a visão acadêmica, pedagógica e administrativa de um aluno matriculado. Hoje ele possui quatro abas — Visão Geral, Desempenho, Acadêmico e Histórico — e não oferece qualquer leitura financeira da matrícula, obrigando o usuário a alternar para o módulo de Faturamento e localizar manualmente o aluno.

Após sucessivas modernizações, alguns pontos de interface ficaram redundantes ou inconsistentes: cards exibem um segundo card com o mesmo título; a identificação do aluno ainda usa um avatar circular de iniciais; ícones e badges da Saúde e dos Indicadores aparecem em cores semânticas variadas; filtros de Desempenho não têm rótulo; o Quadro de Aulas mostra apenas a disciplina, sem professor nem o horário de intervalo; e as badges de Ocorrências aparecem em minúsculas.

Além disso, o sistema usa hoje uma cor de destaque secundária (`accent`) em âmbar que tenta cumprir dois papéis conflitantes — destaque de marca e superfície de hover/foco dos componentes — gerando combinações destoantes com a identidade índigo. Alunos com mais de uma matrícula (por exemplo, curricular e AEE/atividade complementar) também precisam que a leitura financeira deixe explícita qual matrícula está sendo considerada.

Esta spec define **comportamento observável, regras de negócio e resultados esperados**. Não define implementação.

## Clarifications

### Session 2026-12-28

- Q: Qual é a cor de destaque para ícones e badges do Painel do Aluno? → A: A cor de destaque padrão do sistema (**índigo primário**), sem fundo atrás do ícone.
- Q: O que fazer com o `accent` âmbar? → A: Deixar de usá-lo como destaque decorativo. O `accent` passa a ser uma **superfície suave de interação em índigo claro** (hover/seleção); o âmbar permanece apenas em avisos (`warning`) e recessos do calendário.
- Q: Quem pode ver o card e a aba Financeiro? → A: Apenas usuários com permissão de visualização do Faturamento (`faturamento.visao-geral` ou `faturamento.cobrancas`), validada no cliente e no servidor.
- Q: Quando exibir os cards de Parecer Descritivo e Avaliação por Indicadores? → A: Somente quando o Método de Avaliação da turma selecionada tiver, respectivamente, `parecer` ou `nivel` ativos, seguindo a mesma regra do Diário de Classe.
- Q: Qual o escopo da aba Financeiro? → A: **Somente leitura** — resumo e lista de mensalidades da matrícula selecionada, sem baixa, desconto, cancelamento ou envio de cobrança.
- Q: Como tratar o Parecer Descritivo quando o método usa registro geral (sem disciplina)? → A: O filtro de Disciplina não é oferecido e a leitura é identificada como parecer geral do período.
- Q: O que exibir na identificação quando o aluno tem mais de uma turma? → A: Listar todas as turmas vinculadas, sob o rótulo "Turmas:"; com uma única turma, usar "Turma:".
- Q: A aba Financeiro fica onde? → A: Após **Acadêmico** e antes de **Histórico**.

## Product Experience Principles Applied *(mandatory)*

### Applied Principles

- **PE-102** — O propósito de cada aba e de cada card fica evidente: o card financeiro da Visão Geral indica a matrícula à qual se refere; a aba Financeiro identifica turma, ano e plano; cards pedagógicos mostram apenas o que o método da turma oferece.
- **PE-201** — Na Visão Geral, a identificação do aluno e suas turmas precedem os demais dados; no financeiro, valores em aberto e vencidos recebem prioridade sobre valores já pagos.
- **PE-202** — Resumo financeiro e indicadores principais ficam visíveis no topo da aba, sem exigir rolagem para a primeira leitura.
- **PE-203** — O peso visual distingue indicadores principais, secundários e detalhamento; a cor de destaque única (primária) padroniza ícones e badges sem competir com alertas semânticos.
- **PE-204** — Dados financeiros ficam agrupados por matrícula; Parecer Descritivo e Avaliação por Indicadores agrupam seus próprios filtros aos respectivos conteúdos; o Quadro de Aulas mantém disciplina, professor e intervalo na mesma grade.
- **PE-205** — A tabela de mensalidades detalha o plano por trás do resumo; filtros por situação permitem explorar o volume sem expor tudo de uma vez na Visão Geral.
- **PE-301** — O Painel do Aluno mantém o layout de Dashboard/Visualização para monitorar e consultar a situação do aluno, sem transformar-se em tela de edição financeira.
- **PE-402** — Falhas ao carregar dados financeiros, pedagógicos ou o quadro de aulas explicam o problema e indicam como tentar novamente; ausência de permissão é comunicada sem expor dados.
- **PE-404** — Carregamentos exibem estado de andamento; trocas de filtro e de matrícula sinalizam atualização sem sumir com o contexto já carregado.
- **PE-501** — Estados vazios orientam o próximo passo: selecionar turma, selecionar aluno, matrícula sem plano, método sem parecer/indicadores, turma sem quadro ou sem ocorrências.
- **PE-502** — Filtros sem correspondência (por exemplo, mensalidades de uma situação inexistente) informam que a consulta não encontrou resultados, sem sugerir ausência de dados.
- **PE-601/PE-602** — Abas, cards, filtros, tabelas e o quadro de aulas permanecem utilizáveis em celular, tablet e desktop, sem rolagem horizontal da página.
- **PE-603** — Abas, filtros, pills e ações do painel respeitam áreas de toque adequadas e continuam operáveis por teclado.
- **PE-701/PE-703** — O usuário sempre sabe qual aluno, turma/matrícula e período estão ativos, inclusive ao alternar abas e filtros.
- **PE-802** — Mensalidades vencidas e valores em aberto recebem destaque visual proporcional à urgência, sem depender apenas de cor (texto de situação e ícone/indicador).
- **PE-803/PE-804** — Gráficos de Desempenho preservam comparação entre disciplinas e evolução ao longo dos períodos, agora com filtros rotulados.
- **PE-901/PE-902/PE-904/PE-905** — Situações financeiras e tipos de ocorrência usam texto além de cor; todos os filtros, abas e tooltips são acessíveis por teclado e usam linguagem do domínio escolar.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Consultar a situação financeira da matrícula no Painel do Aluno (Priority: P1)

Um profissional autorizado seleciona um aluno e uma matrícula (turma). Na Visão Geral, encontra um card com a situação financeira daquela matrícula, identificando a qual turma/ano se refere. Ao abrir a aba Financeiro, vê o plano, um resumo de valores e a lista de mensalidades da matrícula, podendo filtrar por situação. Nada é editável nessa aba.

**Why this priority**: É a capacidade nova central da entrega e resolve a necessidade de consultar o financeiro sem sair do Painel do Aluno.

**Independent Test**: Pode ser testado selecionando um aluno com plano de cobrança e conferindo o card da Visão Geral e a aba Financeiro contra os dados do módulo de Faturamento; depois, testar aluno sem plano, aluno com múltiplas matrículas e usuário sem permissão financeira.

**Acceptance Scenarios**:

1. **Given** um aluno com uma matrícula e plano ativo, **When** o usuário autorizado seleciona o aluno e a turma, **Then** a Visão Geral exibe o card financeiro com a identificação da matrícula, valor da mensalidade, totais pago, em aberto e vencido, e oferece acesso à aba Financeiro.
2. **Given** o mesmo aluno, **When** o usuário abre a aba Financeiro, **Then** vê o cabeçalho com turma, ano letivo, tipo/origem do plano (padrão ou individual), situação do plano e responsável financeiro, o resumo de valores e a tabela de mensalidades com competência, vencimento, valor (e desconto quando houver), situação e dados de pagamento.
3. **Given** mensalidades em situações diferentes, **When** o usuário filtra por situação (todas, pagas, em aberto, vencidas, isentas/canceladas), **Then** apenas as correspondentes são exibidas e um filtro sem resultados informa que não há correspondências.
4. **Given** um aluno com mais de uma matrícula, **When** o usuário troca a turma no filtro superior, **Then** o card e a aba Financeiro passam a refletir a nova matrícula e identificam explicitamente a matrícula exibida; a identificação do aluno continua listando todas as turmas vinculadas.
5. **Given** uma matrícula sem plano de cobrança, **When** o card ou a aba Financeiro é carregado, **Then** é exibido um estado vazio informando que a matrícula não possui plano de cobrança configurado, sem valores zerados enganosos.
6. **Given** um aluno com várias matrículas e nenhuma turma selecionada, **When** a Visão Geral é exibida, **Then** o card financeiro orienta a selecionar uma turma; a aba Financeiro permanece indisponível.
7. **Given** um usuário sem permissão de visualização do Faturamento, **When** acessa o Painel do Aluno, **Then** não vê o card financeiro nem a aba Financeiro, e qualquer tentativa direta de obter esses dados é recusada pelo servidor.
8. **Given** uma mensalidade pendente com vencimento anterior à data atual, **When** os dados são apresentados, **Then** ela aparece como vencida, compõe o total vencido e não é confundida com mensalidade cancelada ou isenta.
9. **Given** uma mensalidade com desconto aplicado, **When** exibida na tabela, **Then** o valor final é mostrado com indicação do valor original/desconto.
10. **Given** a aba Financeiro aberta, **When** o usuário procura ações de baixa, desconto, cancelamento ou envio de cobrança, **Then** não encontra nenhuma ação de edição.

---

### User Story 2 - Visão Geral padronizada e informativa (Priority: P1)

Um profissional seleciona um aluno e consulta a Visão Geral. A identificação mostra o nome e todas as turmas vinculadas, sem avatar de iniciais. Saúde e Indicadores usam a cor de destaque única sem fundos coloridos; os KPIs explicam o que cada valor significa por tooltip; e o card financeiro complementa a leitura acadêmica.

**Why this priority**: A Visão Geral é a primeira aba exibida e concentra os ajustes visuais mais visíveis, além do novo card financeiro.

**Independent Test**: Pode ser testado com um aluno de uma turma e com um aluno de duas turmas, conferindo nome, rótulos "Turma:"/"Turmas:", ausência de avatar, cores dos ícones/badges, tooltips dos KPIs e o texto "Outras informações de saúde".

**Acceptance Scenarios**:

1. **Given** um aluno com uma única turma, **When** a identificação é exibida, **Then** abaixo do nome aparece "Turma: {nome}" e nenhum avatar circular com iniciais.
2. **Given** um aluno com duas ou mais turmas, **When** a identificação é exibida, **Then** abaixo do nome aparece "Turmas:" seguido de todas as turmas vinculadas.
3. **Given** o card Saúde com deficiências, transtornos, recursos e informações adicionais, **When** exibido, **Then** todos os ícones usam a cor de destaque primária sem fundo, todas as badges usam o mesmo estilo de destaque e a seção de informações adicionais se chama "Outras informações de saúde".
4. **Given** uma seção de Saúde sem qualquer informação cadastrada, **When** exibida, **Then** mantém mensagem de ausência com ícone no padrão de destaque sem fundo.
5. **Given** os quatro KPIs de Indicadores, **When** o usuário posiciona o foco ou o ponteiro sobre cada um, **Then** um tooltip explica o que a métrica representa (frequência, desempenho, disciplinas da turma e ocorrências registradas).
6. **Given** o card Indicadores, **When** exibido, **Then** os ícones dos KPIs usam a cor de destaque primária sem fundo.
7. **Given** a aba Visão Geral com aluno e turma selecionados, **When** o usuário aciona o atalho do card financeiro, **Then** é levado à aba Financeiro da mesma matrícula.
8. **Given** uma mudança de aluno ou de turma, **When** a Visão Geral recarrega, **Then** os dados de Saúde, Indicadores e financeiro correspondem ao novo contexto, sem manter valores do aluno/turma anterior.

---

### User Story 3 - Desempenho sem redundâncias e com registros pedagógicos completos (Priority: P2)

Um profissional abre a aba Desempenho e enxerga apenas um card por assunto, com filtros identificados. Além dos gráficos de desempenho e evolução, passa a consultar o Parecer Descritivo e a Avaliação por Indicadores quando o método de avaliação da turma os utiliza.

**Why this priority**: Elimina redundância visual e amplia a leitura pedagógica no painel, mas depende de dados e regras já existentes no Diário de Classe.

**Independent Test**: Pode ser testado em turmas com métodos diferentes (numérico, parecer, níveis, misto, parecer geral) conferindo presença/ausência dos cards, rótulos dos filtros, dados exibidos e estados vazios.

**Acceptance Scenarios**:

1. **Given** a aba Desempenho, **When** exibida, **Then** "Desempenho por Disciplina" e "Evolução do Desempenho" aparecem uma única vez cada, sem subcard com título repetido, e seus gráficos são exibidos diretamente no card da seção.
2. **Given** o card Desempenho por Disciplina, **When** exibido, **Then** o filtro de período tem rótulo visível ("Período") e o gráfico continua refletindo a seleção.
3. **Given** o card Evolução do Desempenho, **When** exibido, **Then** os filtros de disciplina e comparação têm rótulos visíveis ("Disciplina" e "Comparação").
4. **Given** uma turma cujo método tem `parecer` ativo, **When** a aba Desempenho é exibida, **Then** o card Parecer Descritivo aparece com filtros rotulados de Disciplina e Período, exibindo o parecer do período/disciplina selecionados ou orientação quando ainda não preenchido.
5. **Given** uma turma cujo método não tem `parecer` ativo, **When** a aba Desempenho é exibida, **Then** o card Parecer Descritivo não aparece.
6. **Given** uma turma com parecer em registro geral (sem disciplina), **When** o card Parecer Descritivo é exibido, **Then** não há filtro de Disciplina e a leitura é identificada como parecer geral do período.
7. **Given** uma turma cujo método tem `nivel` ativo, **When** a aba Desempenho é exibida, **Then** o card Avaliação por Indicadores aparece com filtros rotulados de Disciplina (ou Campo de Experiência, quando for o agrupamento do método) e Período, exibindo os indicadores avaliados com nível e observação.
8. **Given** uma turma cujo método não tem `nivel` ativo, **When** a aba Desempenho é exibida, **Then** o card Avaliação por Indicadores não aparece.
9. **Given** um parecer ou indicador sem registros para o filtro selecionado, **When** o card é exibido, **Then** há estado vazio claro, sem quebrar o restante da aba.
10. **Given** um conteúdo de parecer com marcação antiga ou insegura, **When** o texto é apresentado no painel, **Then** ele é exibido de forma segura, sem executar conteúdo indevido.
11. **Given** uma turma sem método de avaliação ou sem turma selecionada, **When** a aba Desempenho é avaliada, **Then** o comportamento atual de exigir turma é preservado e nenhum card pedagógico condicional é exibido indevidamente.

---

### User Story 4 - Quadro de Aulas e Ocorrências completos e sem duplicidade (Priority: P2)

Um profissional consulta o Quadro de Aulas na aba Acadêmico e vê, além da disciplina, o professor responsável e a linha de intervalo da grade. Na aba Histórico, o card de Ocorrências não repete o título e as badges de tipo aparecem com a inicial maiúscula.

**Why this priority**: Corrige informações ausentes no quadro (professor/intervalo) e redundâncias visuais no histórico, melhorando a leitura sem criar novos fluxos.

**Independent Test**: Pode ser testado em uma turma com professores atribuídos e intervalos configurados, e no card de Ocorrências com registros positivos e negativos (incluindo tipos legados).

**Acceptance Scenarios**:

1. **Given** uma turma com Quadro de Aulas e professores vinculados às disciplinas, **When** o Quadro de Aulas é exibido no Painel do Aluno, **Then** cada aula mostra a disciplina e o nome do professor responsável.
2. **Given** aulas sem professor vinculado, **When** exibidas, **Then** a disciplina continua visível e o espaço do professor não inventa informação.
3. **Given** um quadro com intervalo configurado, **When** a grade é exibida, **Then** o horário do intervalo aparece como uma linha própria entre os horários correspondentes; com mais de um intervalo, todos são exibidos.
4. **Given** um quadro sem intervalo configurado, **When** exibido, **Then** nenhuma linha de intervalo é inventada.
5. **Given** a aba Histórico com registros de ocorrência, **When** exibida, **Then** o título "Ocorrências" aparece uma única vez (no card da seção), sem subcard repetindo o nome.
6. **Given** ocorrências do tipo positiva ou negativa, **When** as badges são exibidas, **Then** os textos aparecem como "Positiva" e "Negativa"; tipos legados aparecem com inicial maiúscula e grafia correta.
7. **Given** um aluno sem ocorrências, **When** o card é exibido, **Then** permanece a mensagem de ausência de ocorrências, sem subcard duplicado.

---

### User Story 5 - Padronização da cor de destaque no sistema (Priority: P3)

Ao longo do sistema, a cor de destaque única passa a ser o índice primário, enquanto o papel de `accent` deixa de ser âmbar e vira uma superfície suave de interação (hover/seleção) em índigo claro. O âmbar fica reservado a avisos e recessos.

**Why this priority**: É uma correção transversal de linguagem visual que sustenta a padronização pedida no Painel do Aluno e evita regressões de contraste em componentes compartilhados.

**Independent Test**: Pode ser testado inspecionando componentes compartilhados (menus, selects, abas, pills, datas, badges), telas de login/topbar/sidebar, avisos e documentos de design system, além de medir contraste em light e dark mode.

**Acceptance Scenarios**:

1. **Given** componentes que usam a superfície de interação (hover/foco de Select, Dropdown, abas, pills, itens de lista), **When** estão em foco ou hover, **Then** exibem um fundo índigo suave, não âmbar.
2. **Given** ícones e badges de destaque de marca, **When** exibidos, **Then** usam a cor primária índigo; badges informativas usam a cor informativa; avisos usam a cor de aviso.
3. **Given** gradientes de marca (login, logos, avatar), **When** exibidos, **Then** usam variações do índigo primário, sem ponta âmbar.
4. **Given** o dia atual no seletor de data e o destaque de turno, **When** exibidos, **Then** usam a cor primária, mantendo legibilidade.
5. **Given** textos, ícones, controles e badges nos modos claro e escuro, **When** avaliados, **Then** atendem contraste mínimo AA e não dependem exclusivamente de cor.
6. **Given** os documentos de design system e contexto do projeto, **When** consultados, **Then** descrevem o novo papel do `accent`, a cor primária e os tokens semânticos atualizados.

---

### Edge Cases

- Aluno com múltiplas matrículas ativas no mesmo ano (curricular, AEE, atividade complementar): a seleção de turma determina qual matrícula alimenta Desempenho/Financeiro, enquanto a Identificação lista todas as turmas.
- Matrícula sem plano de cobrança, plano encerrado, plano sem mensalidades ou com todas as mensalidades canceladas/isentas.
- Mensalidades parcialmente pagas por cobrança antecipada consolidada (devem refletir a situação e os valores sem duplicar totais).
- Plano com descontos manuais: valor original, desconto e valor final precisam permanecer coerentes entre resumo e tabela.
- Usuário com permissão do Painel do Aluno, mas sem permissão do Faturamento; e usuário com Faturamento, mas sem Painel do Aluno (acesso ao painel continua bloqueado pela permissão do painel).
- Superadmin com e sem escola selecionada; escola sem ano letivo ativo.
- Turma sem método de avaliação, com método apenas numérico, apenas parecer, apenas níveis, misto, ou parecer em registro geral.
- Parecer com conteúdo vazio, apenas formatação vazia ou marcação legada insegura.
- Indicadores agrupados por disciplina e, na Educação Infantil, por Campo de Experiência; indicador sem nível avaliado em um período.
- Quadro de Aulas sem professores vinculados, com professores em algumas aulas apenas, sem intervalos, com múltiplos intervalos ou sem quadro ativo.
- Ocorrências sem registros, apenas positivas, apenas negativas ou com tipos legados (`disciplinar`, `pedagogica`).
- Troca rápida de aluno, turma, período ou filtro com respostas fora de ordem (não exibir dados do contexto anterior).
- Falha ao carregar dados financeiros, pedagógicos ou do quadro: estado de erro recuperável sem derrubar a aba.
- Mobile em largura de 360 px: abas roláveis, filtros empilhados, tabela de mensalidades e quadro de aulas com rolagem interna, sem rolagem horizontal da página.
- Dark mode: o novo `accent` e os destaques primários precisam manter contraste e legibilidade.

## Requirements *(mandatory)*

### Functional Requirements

**Navegação e abas**

- **FR-001**: O Painel do Aluno MUST exibir as abas na ordem Visão Geral, Desempenho, Acadêmico, Financeiro e Histórico.
- **FR-002**: A aba Financeiro MUST ficar indisponível enquanto não houver turma/matrícula selecionada, seguindo o padrão das abas dependentes de turma.
- **FR-003**: O card financeiro da Visão Geral e a aba Financeiro MUST ser exibidos somente para usuários com permissão de visualização do Faturamento (`faturamento.visao-geral` ou `faturamento.cobrancas`), e o servidor MUST recusar solicitações diretas sem essa permissão.
- **FR-004**: O acesso ao Painel do Aluno MUST continuar condicionado à permissão própria do painel (`gestao-usuarios.painel-aluno`).

**Visão Geral — Identificação**

- **FR-005**: A identificação do aluno MUST exibir apenas o nome, sem avatar circular e sem iniciais.
- **FR-006**: Abaixo do nome MUST constar a identificação das turmas vinculadas: no singular, "Turma: {nome}"; no plural, "Turmas:" seguido de todas as turmas vinculadas ao aluno no ano letivo vigente.
- **FR-007**: A lista de turmas da identificação MUST refletir todas as matrículas ativas do aluno, independentemente de qual turma está selecionada no filtro superior.

**Visão Geral — Saúde**

- **FR-008**: Todos os ícones do card Saúde MUST usar a cor de destaque primária sem fundo/superfície colorida.
- **FR-009**: Todas as badges do card Saúde MUST usar o mesmo estilo de destaque primário, preservando os textos das condições, transtornos e recursos.
- **FR-010**: O título "Medicamentos / Outras informações" MUST ser alterado para "Outras informações de saúde", alinhado ao cadastro do aluno.

**Visão Geral — Indicadores**

- **FR-011**: Todos os ícones dos KPIs do card Indicadores MUST usar a cor de destaque primária sem fundo.
- **FR-012**: Cada KPI MUST oferecer um tooltip explicando o que a métrica representa, acessível por ponteiro e por teclado/foco.
- **FR-013**: Os tooltips MUST descrever: frequência (percentual de presenças na turma, considerando o período ativo da matrícula e faltas justificadas abonadas como presença), desempenho (média das notas numéricas do aluno na turma), disciplinas na turma (quantidade de disciplinas vinculadas) e ocorrências registradas (total de ocorrências do aluno).

**Visão Geral — Card Financeiro**

- **FR-014**: A Visão Geral MUST exibir um card financeiro referente à matrícula da turma selecionada, identificando explicitamente a matrícula (turma e ano letivo) à qual os valores se referem.
- **FR-015**: O card financeiro MUST apresentar, no mínimo, valor da mensalidade, total pago, total em aberto e total vencido, além da origem do plano (padrão/individual) e sua situação.
- **FR-016**: Sem turma selecionada, o card MUST orientar a selecionar uma turma; com matrícula sem plano, MUST informar que não há plano de cobrança configurado, sem exibir zeros enganosos.
- **FR-017**: O card financeiro MUST oferecer acesso direto à aba Financeiro da mesma matrícula.

**Desempenho**

- **FR-018**: Os cards Desempenho por Disciplina e Evolução do Desempenho MUST ser exibidos sem subcard interno repetindo o respectivo título, com o gráfico diretamente no corpo da seção.
- **FR-019**: Os filtros de período, disciplina e comparação MUST possuir rótulos visíveis ("Período", "Disciplina", "Comparação").
- **FR-020**: O card Parecer Descritivo MUST ser exibido somente quando o Método de Avaliação da turma selecionada tiver `parecer` ativo.
- **FR-021**: O card Parecer Descritivo MUST ter filtros rotulados de Disciplina e Período; em método de registro geral (sem disciplina), o filtro de Disciplina MUST ser omitido e a leitura identificada como parecer geral do período.
- **FR-022**: O texto do parecer MUST ser apresentado de forma sanitizada/segura e, quando não houver parecer para o filtro, exibir estado vazio.
- **FR-023**: O card Avaliação por Indicadores MUST ser exibido somente quando o Método de Avaliação da turma selecionada tiver `nivel` ativo.
- **FR-024**: O card Avaliação por Indicadores MUST ter filtros rotulados de Disciplina (ou Campo de Experiência quando for o agrupamento da Educação Infantil) e Período, exibindo indicador, nível e observação do período selecionado.
- **FR-025**: Os cards pedagógicos MUST ser atualizados ao trocar de turma/aluno e MUST tolerar ausência de dados sem quebrar a aba.
- **FR-026**: Os gráficos de Desempenho MUST utilizar apenas tokens de cor do sistema, sem cores fixas fora do tema.

**Acadêmico — Quadro de Aulas**

- **FR-027**: Cada aula do Quadro de Aulas MUST exibir a disciplina e o nome do professor vinculado quando existir.
- **FR-028**: O Quadro de Aulas MUST exibir os intervalos configurados no quadro como linha(s) própria(s) de intervalo, ordenados cronologicamente entre os horários das aulas.
- **FR-029**: Quadros sem professor vinculado ou sem intervalo MUST ser exibidos normalmente, sem informações inventadas.

**Histórico — Ocorrências**

- **FR-030**: O card Ocorrências MUST ser exibido sem subcard interno repetindo o título "Ocorrências".
- **FR-031**: As badges de tipo de ocorrência MUST exibir os textos com inicial maiúscula, incluindo a normalização dos tipos legados (`disciplinar`, `pedagogica`).

**Aba Financeiro (somente leitura)**

- **FR-032**: A aba Financeiro MUST ser somente leitura, sem ações de criar, editar, excluir, baixar, descontar, cancelar ou enviar cobranças.
- **FR-033**: A aba MUST identificar a matrícula exibida com turma, ano letivo, etapa (quando houver), origem do plano (padrão/individual), situação do plano e responsável financeiro.
- **FR-034**: A aba MUST apresentar um resumo com valor da mensalidade, total previsto, total pago, total em aberto e total vencido, coerente com as regras do módulo de Faturamento.
- **FR-035**: A aba MUST listar as mensalidades da matrícula com competência/parcela, vencimento, valor final (com indicação de valor original/desconto quando houver), situação (paga, em aberto, vencida, isenta, cancelada), data de pagamento e forma de baixa quando existirem.
- **FR-036**: A aba MUST permitir filtrar as mensalidades por situação (todas, pagas, em aberto, vencidas, isentas/canceladas), com estado vazio específico quando o filtro não retornar resultados.
- **FR-037**: Mensalidades canceladas e isentas MUST ser excluídas dos totais financeiros conforme as regras existentes; mensalidades pendentes com vencimento anterior à data atual MUST ser classificadas como vencidas.
- **FR-038**: A aba MUST tratar os estados: sem turma selecionada, matrícula sem plano, plano sem mensalidades, erro de carregamento e carregamento em andamento.
- **FR-039**: A aba MUST refletir a matrícula selecionada no filtro superior e atualizar seus dados quando a seleção mudar, sem exibir dados da matrícula anterior durante a transição.

**Padronização de cor de destaque (`accent`)**

- **FR-040**: A cor de destaque de ícones, badges e ênfases de marca no Painel do Aluno MUST ser a cor primária do sistema.
- **FR-041**: O papel `accent` MUST deixar de ser âmbar e passar a representar uma superfície suave de interação em índigo claro, usada em hover/foco/seleção de componentes compartilhados.
- **FR-042**: Usos de destaque de marca que hoje dependem do `accent` MUST migrar para a cor primária; badges informativas MUST usar a cor informativa; avisos MUST usar a cor de aviso; o âmbar MUST permanecer apenas em avisos e recessos do calendário.
- **FR-043**: Gradientes de marca MUST usar variações do índigo primário, sem ponta âmbar.
- **FR-044**: A mudança de tokens MUST preservar contraste mínimo AA e funcionamento em light mode e dark mode, sem depender exclusivamente de cor.
- **FR-045**: A documentação de design system e contexto do projeto MUST refletir o novo papel do `accent` e os usos dos tokens semânticos.

### Key Entities

- **Aluno**: pessoa cujo painel é consultado; possui dados cadastrais, de saúde e vínculos com turmas.
- **Matrícula**: vínculo do aluno com uma turma no ano letivo vigente; define a turma selecionada e é a chave da leitura financeira; pode haver mais de uma por aluno (curricular, AEE, complementar).
- **Turma e Método de Avaliação**: definem quais cards pedagógicos aparecem (numérico, parecer, níveis, conceitos) e quantos períodos existem.
- **Plano de Cobrança**: plano financeiro vinculado à matrícula, com origem padrão ou individual, situação (ativo/encerrado), valor da mensalidade e responsável financeiro.
- **Mensalidade**: parcela do plano, com competência, vencimento, valor original, desconto, valor final, situação (pendente, paga, cancelada, isenta), data/forma de pagamento e eventual vínculo com cobrança antecipada.
- **Parecer Descritivo**: texto avaliativo do aluno por período, opcionalmente por disciplina ou geral (registro geral).
- **Avaliação por Indicadores**: níveis atribuídos a indicadores do aluno por período, agrupados por disciplina ou Campo de Experiência.
- **Quadro de Aulas**: grade da turma com horários, disciplinas, professores e intervalos.
- **Ocorrência**: registro positivo ou negativo (e tipos legados) vinculado ao aluno.
- **Permissões**: acesso ao Painel do Aluno (`gestao-usuarios.painel-aluno`) e visualização do Faturamento (`faturamento.visao-geral` ou `faturamento.cobrancas`).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% das matrículas com plano de cobrança exibem, no card da Visão Geral e na aba Financeiro, totais de pago, em aberto e vencido idênticos aos do módulo de Faturamento para a mesma matrícula.
- **SC-002**: Um usuário autorizado consegue sair da leitura acadêmica e alcançar o resumo financeiro da matrícula em no máximo 2 interações (abrir a aba ou acionar o atalho do card), sem sair do Painel do Aluno.
- **SC-003**: 0 tentativas de acesso aos dados financeiros por usuário sem permissão de Faturamento resultam em dados exibidos ou retornados pelo servidor.
- **SC-004**: Em auditoria visual das abas, 0 cards exibem título duplicado dentro de si; 100% dos filtros de Desempenho e dos cards pedagógicos possuem rótulo visível.
- **SC-005**: 100% dos KPIs de Indicadores oferecem tooltip acessível; 100% dos ícones e badges de Identificação/Saúde/Indicadores seguem a cor de destaque primária sem fundo colorido.
- **SC-006**: Em turmas de teste com métodos distintos, os cards Parecer Descritivo e Avaliação por Indicadores aparecem exatamente quando o método correspondente está ativo (0 falsos positivos e 0 falsos negativos).
- **SC-007**: 100% das aulas com professor vinculado exibem o nome do professor e 100% dos quadros com intervalo configurado exibem o(s) horário(s) de intervalo na grade.
- **SC-008**: 100% das badges de tipo de ocorrência exibem inicial maiúscula (incluindo tipos legados), e o card Ocorrências não apresenta título repetido.
- **SC-009**: 0 usos decorativos remanescentes do âmbar como cor de destaque de marca no sistema; o âmbar aparece apenas em avisos e recessos; controles e textos avaliados mantêm contraste mínimo AA em light e dark mode.
- **SC-010**: Em viewport de 360 px, todas as abas, filtros, tabelas e o quadro de aulas permanecem operáveis sem rolagem horizontal da página.

## Assumptions

- O Painel do Aluno continua restrito ao ano letivo vigente e às matrículas ativas, como no comportamento atual.
- A leitura financeira segue exatamente as regras já existentes do módulo de Faturamento (derivação de vencida, exclusão de canceladas/isentas dos totais, descontos e cobrança antecipada); não há regra financeira paralela.
- Cada matrícula possui no máximo um plano de cobrança; a leitura financeira é sempre por matrícula selecionada.
- A aba Financeiro e o card da Visão Geral são consultivos: qualquer alteração financeira continua sendo feita exclusivamente no módulo de Faturamento.
- Usuários com permissão do Painel do Aluno, mas sem permissão de Faturamento, simplesmente não veem os elementos financeiros; não há mensagem de erro invasiva por ausência dessa permissão.
- Os cards de Parecer Descritivo e Avaliação por Indicadores seguem a mesma definição de método ativo usada pelo Diário de Classe.
- O novo papel do `accent` (superfície índigo suave) foi aprovado; âmbar permanece reservado a avisos e recessos.
- Não há mudança de estrutura de dados nem de permissões nesta entrega; os dados financeiros, pedagógicos e de quadro já existem no sistema.
- A responsividade e a acessibilidade seguem os princípios do Design System e do Product Experience, incluindo navegação por teclado e foco visível.
