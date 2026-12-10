# Feature Specification: Dashboard — Aba Fixa, Cabeçalho Enxuto e Personalização por Profissional

**Feature Branch**: `049-dashboard-personalizacao`

**Created**: 2026-12-09

**Status**: Implemented

**Input**: User description: "1. Comportamento da aba Dashboard: tela inicial aberta automaticamente no login, fixa, não fecha e não conta no limite de abas. Limite de 7 abas no total: 6 abas de uso livre + Dashboard fixo. 2. Cabeçalho de boas-vindas: remover bloco externo arredondado com fundo lilás, sombra e subcards internos dos botões; cabeçalho direto sobre o fundo da página, separado apenas por linha divisória inferior; conteúdo com data atual, saudação com o nome do profissional, nome da Escola (com destaque) e Ano Letivo atual; botão Configuração do Dashboard ao lado; superadmin mantém filtro de Unidade Escolar; remover botões de atalho. 3. Modal Configuração do Dashboard: individual por profissional, uma aba por aba do Dashboard (geradas da mesma lista), cada visualização com pill Ativo/Inativo; alterações pendentes entre abas e salvas juntas; Cancelar descarta; nunca configurado = tudo ativo; visualizações futuras ativas por padrão; desativar apenas oculta; permissão do perfil prevalece sobre a configuração e item sem permissão aparece bloqueado com tooltip. 4. Visão Geral: remover Frequência Média e Turmas com mais faltas; KPIs em faixa única com 4 colunas e tooltips; Aniversariantes limitado a 5 com Ver todos e modal com busca e ordenação; Ocupação por Turma sem legenda 'taxa', com espaçamento e tooltip. 5. Acadêmico: barras com cor única e sem degradê; tooltip explicativo em todos os gráficos; Alunos por Etapa baseado em matrículas curriculares ativas, com total coincidente e explicação sobre AEE/Atividades Complementares. 6. Remover a aba Frequência. 7. Alertas: Risco de Evasão passa a considerar turmas de Aula Dada; cálculo usa a mesma função das demais telas; limites de risco pendentes de confirmação do produto. 8. Layout responsivo do celular às telas maiores, sem rolagem horizontal."

## Contexto

O Dashboard é a tela inicial do sistema e concentra indicadores, gráficos e alertas. Hoje ele apresenta problemas de navegação e de leitura:

1. A aba Dashboard pode ser fechada e entra no limite de abas, embora seja a tela inicial e o ponto de retorno do sistema.
2. O cabeçalho de boas-vindas usa um bloco externo arredondado, com fundo lilás, sombra e subcards de atalho, o que adiciona peso visual e concorre com o conteúdo informativo.
3. Todo profissional vê exatamente as mesmas visualizações, sem conseguir ajustar o Dashboard ao seu trabalho.
4. A aba Visão Geral mistura cards de frequência com KPIs e perde hierarquia; a aba Acadêmico usa degradês e não explica o que cada gráfico mede; a aba Frequência será substituída por uma tela própria de Acompanhamento de Frequências.
5. O risco de evasão ignora turmas cujo critério de frequência é "Por Aula Dada" (`por_aula`), gerando alertas incompletos.
6. O gráfico "Alunos por Etapa" apresenta contagens incorretas (ex.: 1 aluno em turmas com 12 matriculados), por um defeito na origem da contagem.

Esta spec define **comportamento, conteúdo e regras de exibição**. Ela não define a implementação técnica, mas estabelece que a personalização é individual, que a permissão do perfil prevalece sobre a preferência e que a contagem dos indicadores deve ser coerente com as demais telas do sistema.

## Product Experience Principles Applied *(mandatory)*

### Applied Principles

- **PE-101** — O Dashboard tem um único objetivo: monitorar a situação atual da escola. O modal de configuração tem um único objetivo: escolher o que aparece no Dashboard.
- **PE-102** — O cabeçalho deve comunicar de imediato quem é o profissional, em qual escola e em qual ano letivo ele está, e onde fica a configuração.
- **PE-103** — A ação "Configuração do Dashboard" é a única ação principal do cabeçalho; atalhos deixam de competir com os indicadores.
- **PE-201** — KPIs, aniversariantes e ocupação são organizados por relevância; frequência sai da Visão Geral porque será tratada em tela própria.
- **PE-202** — KPIs e aniversariantes permanecem acima da dobra no desktop (1366×768).
- **PE-203** — O nome da escola recebe destaque sobre os demais metadados do cabeçalho; os KPIs têm peso visual uniforme entre si.
- **PE-204** — KPIs formam um bloco único; gráficos ficam agrupados por assunto em suas abas; cada visualização é um item configurável.
- **PE-205** — A lista completa de aniversariantes fica sob demanda no modal "Ver todos"; a configuração fica sob demanda no modal de configuração.
- **PE-301** — O Dashboard continua sendo layout de monitoramento, não de listagem ou cadastro.
- **PE-302** — Listagens completas (aniversariantes) e configurações não substituem o layout principal do Dashboard; aparecem em modais próprios.
- **PE-403** — Ao salvar a configuração, o profissional recebe confirmação clara de sucesso.
- **PE-501** — Estados vazios de aniversariantes, gráficos e alertas orientam o próximo passo sem sugerir que há erro.
- **PE-502** — Busca de aniversariante sem resultado é diferenciada de "nenhum aniversariante no mês".
- **PE-601** — O Dashboard permanece utilizável em celular, tablet e desktop, sem rolagem horizontal da página.
- **PE-602** — A faixa de KPIs e os gráficos se reorganizam conforme o espaço disponível, sem perder informação.
- **PE-603** — Ícones de informação, pills e botões respeitam áreas de toque mínimas no celular.
- **PE-604** — A ordem de prioridade (KPIs → aniversariantes/ocupação) é preservada entre breakpoints.
- **PE-701** — A aba Dashboard é o ponto de partida fixo e não pode ser perdida; as abas de trabalho têm limite explícito.
- **PE-703** — O profissional sempre sabe qual aba do Dashboard e qual aba do modal está ativa.
- **PE-704** — O modal gera suas abas a partir da mesma lista do Dashboard, reduzindo decisões e evitando divergência.
- **PE-705** — Alterações pendentes no modal são preservadas ao navegar entre abas e podem ser descartadas com Cancelar.
- **PE-801** — Cada gráfico representa a informação adequada à sua tarefa; a contagem precisa refletir a realidade da escola.
- **PE-803** — Gráficos comparáveis usam uma única cor de barras, sem degradê, facilitando a leitura.
- **PE-805** — Grandes listas (aniversariantes) priorizam busca e ordenação em vez de exposição integral na tela principal.
- **PE-901** — Pills Ativo/Inativo comunicam estado por texto e preenchimento, não apenas por cor.
- **PE-902** — Modal, abas, pills, tooltips e busca são operáveis por teclado.
- **PE-904** — O estado bloqueado por permissão é comunicado visualmente e por tooltip, sem permitir alteração.
- **PE-905** — Rótulos usam a linguagem do domínio: "Configuração do Dashboard", "Ver todos", "Alunos por Etapa de Ensino", "Risco de Evasão".

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Dashboard fixo e limite de 7 abas (Priority: P1)

Ao entrar no sistema, o profissional já encontra o Dashboard aberto. Ele não consegue fechar essa aba e ela não ocupa uma das vagas de trabalho. Com o Dashboard fixo, o sistema permite 6 abas de uso livre, totalizando 7 abas abertas.

**Why this priority**: O Dashboard é a tela inicial e o ponto de retorno. Se ele puder ser fechado ou consumir uma vaga, o profissional perde a referência e o limite de trabalho fica ambíguo.

**Independent Test**: Entrar no sistema, conferir o Dashboard aberto e sem ação de fechar; abrir 6 abas de módulos e tentar abrir a 7ª; fechar todas as abas de módulos e conferir que o Dashboard permanece.

**Acceptance Scenarios**:

1. **Given** um profissional autenticado, **When** ele entra no sistema, **Then** a aba Dashboard é aberta automaticamente e está ativa.
2. **Given** a aba Dashboard aberta, **When** o profissional observa a aba, **Then** não existe ação de fechar (X ou equivalente) para ela.
3. **Given** o Dashboard e nenhuma aba de módulo, **When** o profissional abre 6 módulos, **Then** as 7 abas (6 módulos + Dashboard) permanecem abertas.
4. **Given** 6 abas de módulo abertas, **When** o profissional tenta abrir um 7º módulo, **Then** o sistema bloqueia a abertura e informa que o limite de abas foi atingido, orientando a fechar uma aba.
5. **Given** 6 abas de módulo abertas, **When** o profissional fecha uma delas e abre outro módulo, **Then** a nova aba é aberta normalmente.
6. **Given** todas as abas de módulo fechadas, **When** a última é fechada, **Then** o Dashboard permanece aberto e ativo.
7. **Given** o Dashboard já aberto, **When** o profissional clica novamente no item Dashboard, **Then** a aba existente é focada, sem duplicação.

---

### User Story 2 - Cabeçalho enxuto e configuração acessível (Priority: P1)

O topo do Dashboard deixa de ser um bloco arredondado com fundo lilás, sombra e atalhos. Data, saudação, escola e ano letivo ficam diretamente sobre o fundo da página, separados do conteúdo por uma linha divisória. Ao lado, fica o botão "Configuração do Dashboard". O superadmin continua podendo escolher a unidade escolar.

**Why this priority**: O cabeçalho é o primeiro contato com o sistema; hoje ele pesa mais que os próprios indicadores e oferece atalhos redundantes com o menu.

**Independent Test**: Abrir o Dashboard em desktop e celular e verificar que não há bloco externo arredondado, sombra, subcards de atalho nem botões de atalho; que a linha divisória separa o cabeçalho do conteúdo; que o nome da escola tem destaque; e que o botão de configuração e o filtro de escola do superadmin estão presentes.

**Acceptance Scenarios**:

1. **Given** o Dashboard aberto, **When** o cabeçalho é exibido, **Then** não há bloco externo arredondado, fundo lilás, sombra ou subcards internos.
2. **Given** o cabeçalho, **When** o profissional observa sua separação do conteúdo, **Then** existe apenas uma linha divisória inferior, e o cabeçalho está diretamente sobre o fundo da página.
3. **Given** o cabeçalho, **When** o profissional o lê, **Then** encontra a data atual, a saudação com o seu nome, o nome da escola e o ano letivo atual.
4. **Given** o nome da escola no cabeçalho, **When** comparado aos demais metadados, **Then** ele possui destaque visual claramente superior.
5. **Given** o cabeçalho, **When** o profissional procura ações rápidas, **Then** os botões "Nova Matrícula", "Diário de Classe", "Plano de Ensino" e "Painel do Aluno" não existem mais.
6. **Given** um superadmin, **When** o cabeçalho é exibido, **Then** o filtro de Unidade Escolar permanece disponível e altera os dados exibidos.
7. **Given** um profissional de escola única, **When** o cabeçalho é exibido, **Then** o filtro de Unidade Escolar não aparece.
8. **Given** o botão "Configuração do Dashboard", **When** o profissional o aciona, **Then** o modal de configuração é aberto.
9. **Given** uma escola sem ano letivo ativo, **When** o cabeçalho é exibido, **Then** o sistema informa a ausência de ano letivo ativo em vez de exibir um ano incorreto.

---

### User Story 3 - Configuração individual por abas, com permissão prevalecendo (Priority: P1)

O profissional abre o modal "Configuração do Dashboard" e encontra uma aba para cada aba do Dashboard. Em cada aba, cada visualização tem uma pill Ativo/Inativo. Ele pode alternar entre as abas do modal sem perder o que alterou e salvar tudo de uma vez, ou cancelar e descartar. Visualizações que o perfil dele não permite ver aparecem bloqueadas, com tooltip, e nunca são exibidas no Dashboard, mesmo que estejam ativas.

**Why this priority**: É o núcleo da personalização. Sem pendências preservadas, o modal perde utilidade; sem a permissão prevalecendo, a configuração poderia expor dados indevidos.

**Independent Test**: Em um perfil com permissões parciais, abrir o modal, desativar uma visualização em uma aba, trocar de aba, alterar outra, voltar e salvar; conferir o resultado no Dashboard. Repetir cancelando e conferir que nada mudou. Conferir o item bloqueado com tooltip.

**Acceptance Scenarios**:

1. **Given** o modal de configuração aberto, **When** o profissional observa as abas do modal, **Then** existe uma aba para cada aba existente no Dashboard.
2. **Given** uma nova aba é adicionada ao Dashboard, **When** o modal é aberto, **Then** a nova aba aparece automaticamente no modal, sem ajuste manual.
3. **Given** uma aba do modal, **When** o profissional observa cada KPI, card e gráfico, **Then** cada um possui uma pill Ativo/Inativo.
4. **Given** alterações feitas na aba Visão Geral, **When** o profissional navega para a aba Acadêmico e retorna, **Then** as alterações anteriores continuam pendentes.
5. **Given** alterações pendentes em mais de uma aba, **When** o profissional clica em Salvar, **Then** todas são persistidas juntas e o Dashboard reflete o resultado.
6. **Given** alterações pendentes, **When** o profissional clica em Cancelar, **Then** todas são descartadas, o modal fecha e o Dashboard permanece como estava.
7. **Given** um profissional que nunca configurou o Dashboard, **When** ele abre o Dashboard, **Then** todas as visualizações que o perfil permite estão ativas.
8. **Given** uma visualização criada no futuro, **When** ela é adicionada ao Dashboard, **Then** ela entra ativa por padrão, salvo definição contrária da própria visualização.
9. **Given** uma visualização desativada por um profissional, **When** outro profissional acessa o Dashboard, **Then** a configuração do primeiro não afeta o segundo.
10. **Given** uma visualização sem permissão no perfil do profissional, **When** o modal é aberto, **Then** o item aparece bloqueado, sem possibilidade de alteração, com tooltip informando a permissão necessária.
11. **Given** uma visualização sem permissão marcada como ativa, **When** o Dashboard é exibido, **Then** a visualização não aparece.
12. **Given** a configuração salva, **When** o profissional recarrega ou retorna ao Dashboard em outro momento, **Then** a configuração persistida é aplicada.

---

### User Story 4 - Visão Geral enxuta, com KPIs em faixa única e aniversariantes completos (Priority: P1)

A Visão Geral deixa de exibir os cards de frequência. Os quatro KPIs passam a ocupar um único bloco branco, em quatro colunas separadas por linhas finas, cada um com ícone de informação e tooltip. Aniversariantes mostra até cinco alunos, com "Ver todos" abrindo a lista completa pesquisável e ordenável. Ocupação por Turma perde a legenda "taxa", ganha espaçamento na legenda de faixas e um tooltip explicativo.

**Why this priority**: É a aba inicial do Dashboard. A reorganização melhora a leitura e evita indicadores de frequência duplicados com a futura tela de Acompanhamento.

**Independent Test**: Abrir a Visão Geral e conferir: ausência dos cards de frequência; faixa única com quatro KPIs e tooltips; até cinco aniversariantes com "Ver todos"; modal com busca e ordenação; gráfico de ocupação sem "taxa", com legenda espaçada e tooltip.

**Acceptance Scenarios**:

1. **Given** a aba Visão Geral, **When** ela é exibida, **Then** os cards "Frequência Média da Escola" e "Turmas com mais faltas" não existem.
2. **Given** a aba Visão Geral, **When** o profissional observa os KPIs, **Then** eles formam um único bloco branco com quatro colunas separadas por linhas finas, sem cards individuais.
3. **Given** a faixa de KPIs, **When** o profissional a lê, **Then** a ordem é Alunos, Matrículas Ativas, Docentes, Turmas Ativas.
4. **Given** cada KPI, **When** o profissional passa o mouse ou foca o ícone de informação, **Then** um tooltip explica o que o número representa.
5. **Given** o KPI Alunos, **When** o tooltip é exibido, **Then** o texto corresponde à definição aprovada para esse indicador.
6. **Given** o KPI Matrículas Ativas, **When** o tooltip é exibido, **Then** ele informa que são matrículas ativas no ano letivo selecionado e que um aluno com mais de uma matrícula é contado em cada uma.
7. **Given** o KPI Docentes, **When** o tooltip é exibido, **Then** ele informa que são profissionais vinculados a pelo menos uma turma ativa, contados uma vez.
8. **Given** o KPI Turmas Ativas, **When** o tooltip é exibido, **Then** ele informa que são turmas ativas no ano letivo selecionado.
9. **Given** mais de cinco aniversariantes no mês, **When** a Visão Geral é exibida, **Then** são mostrados no máximo cinco alunos, ordenados pelo dia do aniversário.
10. **Given** a lista de aniversariantes, **When** o profissional aciona "Ver todos", **Then** um modal abre com a listagem completa contendo nome, turma e data de aniversário.
11. **Given** o modal de aniversariantes, **When** o profissional digita um nome, **Then** a lista é filtrada por nome.
12. **Given** o modal de aniversariantes, **When** o profissional escolhe a ordenação pelo dia do mês, **Then** a lista é reordenada conforme a escolha.
13. **Given** o gráfico Ocupação por Turma, **When** ele é exibido, **Then** não existe legenda "taxa".
14. **Given** o gráfico Ocupação por Turma, **When** a legenda de faixas é exibida, **Then** ela possui espaçamento adequado em relação à base do card, sem tocar ou encostar na borda.
15. **Given** o gráfico Ocupação por Turma, **When** o profissional aciona o ícone de informação, **Then** um tooltip explica que a ocupação é a quantidade de alunos matriculados em relação à capacidade da turma.

---

### User Story 5 - Aba Acadêmico com leitura única e contagem correta (Priority: P1)

Os gráficos da aba Acadêmico passam a usar uma única cor de barras, sem degradê, e cada um recebe um tooltip explicando o que mostra, qual período considera e o que entra na contagem. "Alunos por Etapa de Ensino" passa a contar matrículas curriculares ativas no ano letivo, e seu total coincide com o total dessas matrículas na escola.

**Why this priority**: A contagem incorreta compromete a confiança no Dashboard. O caso relatado (1º e 3º ano com 1 aluno, embora haja 12 matriculados) precisa ser corrigido na origem.

**Independent Test**: Abrir a aba Acadêmico e conferir a cor única das barras, os tooltips e a soma de "Alunos por Etapa" contra o total de matrículas curriculares ativas da escola/ano.

**Acceptance Scenarios**:

1. **Given** a aba Acadêmico, **When** os gráficos são exibidos, **Then** todas as barras usam a cor de destaque do sistema, sem degradê.
2. **Given** cada gráfico da aba Acadêmico, **When** o profissional aciona o ícone de informação, **Then** um tooltip explica o que o gráfico mostra, qual período considera e o que está incluído na contagem.
3. **Given** uma escola com matrículas curriculares ativas no ano letivo, **When** "Alunos por Etapa de Ensino" é exibido, **Then** a contagem por etapa reflete essas matrículas.
4. **Given** qualquer escola e ano letivo, **When** o total das barras de "Alunos por Etapa de Ensino" é somado, **Then** ele coincide com o total de matrículas curriculares ativas da mesma escola e ano.
5. **Given** matrículas de AEE ou Atividades Complementares sem etapa, **When** o tooltip de "Alunos por Etapa" é exibido, **Then** ele explica que o KPI Matrículas Ativas inclui esses vínculos e que, por isso, os totais podem não coincidir.
6. **Given** uma turma de 1º ano e outra de 3º ano com alunos matriculados, **When** o gráfico é exibido, **Then** cada etapa mostra a quantidade real de matrículas, e não 1 aluno por etapa.
7. **Given** os gráficos de Tipo de Turma, Deficiência, Transtorno e Turno, **When** exibidos, **Then** todos consideram o ano letivo ativo e a escola selecionada, e todos possuem tooltip explicativo.

---

### User Story 6 - Aba Frequência removida (Priority: P2)

A aba Frequência deixa de existir no Dashboard e no modal de configuração. As informações de frequência serão tratadas em uma tela própria de Acompanhamento de Frequências, no futuro.

**Why this priority**: Evita duplicidade de responsabilidade e prepara a futura tela sem manter uma aba provisória.

**Independent Test**: Abrir o Dashboard e o modal de configuração e confirmar que a aba Frequência não aparece em nenhum dos dois.

**Acceptance Scenarios**:

1. **Given** o Dashboard, **When** as abas são exibidas, **Then** a aba Frequência não existe.
2. **Given** o modal de configuração, **When** as abas são exibidas, **Then** a aba Frequência não existe.
3. **Given** acesso anterior por endereço com a aba Frequência selecionada, **When** o Dashboard carrega, **Then** ele abre em uma aba válida, sem erro.
4. **Given** a remoção da aba, **When** o profissional procura frequência no Dashboard, **Then** não há indicador de frequência na Visão Geral nem na aba Alertas além do risco de evasão.

---

### User Story 7 - Risco de Evasão considera Aula Dada (Priority: P2)

O alerta de risco de evasão deixa de ignorar as turmas cujo critério de frequência é "Por Aula Dada" (`por_aula`). O cálculo passa a usar a mesma frequência das demais telas, respeitando a fonte correta de cada turma, e permanece preparado para a futura regra de abono de faltas justificadas.

**Why this priority**: Turmas de Aula Dada podem ter alunos em risco que hoje não aparecem no alerta, mascarando evasão.

**Independent Test**: Selecionar uma escola com turmas dos dois critérios (`por_dia` e `por_aula`), com faltas registradas, e conferir que ambas aparecem no alerta quando há risco.

**Acceptance Scenarios**:

1. **Given** uma turma com critério de frequência "Por Aula Dada", **When** o risco de evasão é calculado, **Then** os lançamentos de frequência dessa turma são considerados.
2. **Given** uma turma com critério "Por Dia Letivo", **When** o risco é calculado, **Then** o comportamento atual é preservado.
3. **Given** turmas dos dois critérios na mesma escola, **When** o alerta é exibido, **Then** as duas fontes contribuem para o resultado.
4. **Given** uma turma sem lançamentos de frequência, **When** o risco é calculado, **Then** ela não é classificada como risco por ausência de dados.
5. **Given** a regra de risco vigente, **When** o alerta é exibido, **Then** os limites aplicados são os mesmos até que o produto confirme novos limites.
6. **Given** a futura regra de abono de faltas justificadas, **When** ela for implementada, **Then** o risco passa a refletir o abono sem alterar a estrutura do alerta.

---

### User Story 8 - Dashboard responsivo, sem rolagem horizontal (Priority: P2)

O Dashboard funciona do celular às telas maiores, sem rolagem horizontal. Cabeçalho, faixa de KPIs, gráficos, tabs e modais se adaptam ao espaço disponível.

**Why this priority**: O Dashboard é a primeira tela; a leitura precisa ser confortável em qualquer dispositivo.

**Independent Test**: Abrir o Dashboard em 360 px, 768 px, 1366 px e 1920 px e conferir ausência de rolagem horizontal, KPIs legíveis, gráficos sem corte e modais operáveis.

**Acceptance Scenarios**:

1. **Given** uma tela de 360 px, **When** o Dashboard é exibido, **Then** não há rolagem horizontal da página.
2. **Given** uma tela de celular, **When** a faixa de KPIs é exibida, **Then** as colunas se reorganizam sem perder nenhum indicador ativo e sem cortar texto.
3. **Given** uma tela de celular, **When** o cabeçalho é exibido, **Then** data, saudação, escola, ano letivo e botão de configuração permanecem legíveis e acessíveis.
4. **Given** uma tela de celular, **When** o modal de configuração ou o modal de aniversariantes é aberto, **Then** o conteúdo é operável e as abas permanecem acessíveis.
5. **Given** qualquer breakpoint suportado, **When** um gráfico é exibido, **Then** rótulos longos são truncados com tooltip, sem gerar rolagem horizontal.
6. **Given** qualquer breakpoint suportado, **When** o profissional usa toque ou teclado, **Then** ícones de informação, pills e botões possuem área de interação adequada.

---

### Edge Cases

- **Dashboard é a única aba aberta**: não pode ser fechado; o sistema nunca fica sem aba ativa.
- **Limite de abas atingido**: a 7ª aba de uso livre é bloqueada com mensagem clara; a tentativa não abre uma aba parcial.
- **Superadmin sem escola selecionada**: o Dashboard permanece acessível; as visualizações de dados exibem estado vazio/orientação de seleção, e a configuração continua disponível.
- **Escola sem ano letivo ativo**: KPIs e gráficos não inventam dados; exibem zero ou estado vazio e o cabeçalho informa a ausência de ano letivo ativo.
- **Nenhum aniversariante no mês**: estado vazio é exibido; não há lista nem botão "Ver todos" sem conteúdo.
- **Busca de aniversariante sem resultado**: mensagem informa que a busca não encontrou correspondências, distinta de "nenhum aniversariante no mês".
- **Aniversariante com nome repetido**: a lista identifica o aluno pela turma e pela data, sem mesclar pessoas.
- **Turma com capacidade zero ou não informada**: não gera divisão por zero; a ocupação não é apresentada como 100% ou infinita.
- **Gráfico sem dados**: estado vazio orienta o próximo passo; não exibe eixos vazios como se houvesse dados.
- **Visualização desativada na configuração e sem permissão**: continua oculta; a permissão nunca é relaxada pela preferência.
- **Permissão revogada depois de configurada**: a visualização deixa de aparecer imediatamente; a preferência salva é preservada para quando a permissão retornar.
- **Nova aba adicionada ao Dashboard**: aparece automaticamente no modal, com suas visualizações ativas por padrão.
- **Falha ao salvar configuração**: o sistema informa o erro, mantém o modal aberto com as alterações pendentes e não aplica estado parcial.
- **Configuração salva por outro dispositivo**: ao recarregar, a configuração persistida do profissional é aplicada.
- **Turma de Aula Dada sem horários ativos**: não é contada como risco por dados órfãos ou inativos.
- **Escola com matrículas curriculares e vínculos AEE/complementares**: "Alunos por Etapa" considera apenas curriculares; "Matrículas Ativas" considera todos, com explicação no tooltip.

## Requirements *(mandatory)*

### Functional Requirements

#### Navegação por abas

- **FR-001**: O Dashboard MUST ser aberto automaticamente como aba inicial após o login.
- **FR-002**: A aba Dashboard MUST ser fixa, sem ação de fechamento.
- **FR-003**: A aba Dashboard MUST NOT contar no limite de abas de uso livre.
- **FR-004**: O sistema MUST permitir 6 abas de uso livre simultâneas, totalizando 7 abas com o Dashboard.
- **FR-005**: Ao atingir 6 abas de uso livre, o sistema MUST bloquear a abertura de uma nova aba e MUST informar o limite, orientando a fechar uma aba.
- **FR-006**: Ao fechar todas as abas de uso livre, o Dashboard MUST permanecer aberto e ativo.
- **FR-007**: Reabrir o Dashboard pelo menu MUST focar a aba existente, sem duplicá-la.
- **FR-008**: O comportamento atual de manter uma aba por módulo e empilhar sub-telas MUST ser preservado, exceto pelo novo limite total.

#### Cabeçalho de boas-vindas

- **FR-009**: O cabeçalho MUST NOT possuir bloco externo arredondado, fundo lilás, sombra ou subcards internos.
- **FR-010**: O cabeçalho MUST ficar diretamente sobre o fundo da página, separado do conteúdo apenas por uma linha divisória inferior.
- **FR-011**: O cabeçalho MUST exibir a data atual, a saudação com o nome do profissional, o nome da escola e o ano letivo atual.
- **FR-012**: O nome da escola MUST ter destaque visual superior aos demais metadados do cabeçalho.
- **FR-013**: A saudação MUST usar o nome do profissional cadastrado, não um identificador derivado de e-mail.
- **FR-014**: O cabeçalho MUST exibir o botão "Configuração do Dashboard" ao lado do conteúdo informativo.
- **FR-015**: O botão "Configuração do Dashboard" MUST abrir o modal de configuração.
- **FR-016**: Os botões de atalho "Nova Matrícula", "Diário de Classe", "Plano de Ensino" e "Painel do Aluno" MUST ser removidos do Dashboard.
- **FR-017**: Para superadmin, o filtro de Unidade Escolar MUST permanecer visível e funcional no cabeçalho.
- **FR-018**: Para profissional de escola única, o filtro de Unidade Escolar MUST NOT ser exibido.
- **FR-019**: Quando a escola não possuir ano letivo ativo, o cabeçalho MUST informar a ausência em vez de exibir um ano incorreto.
- **FR-020**: O cabeçalho MUST ser responsivo, empilhando conteúdo e ações no celular sem rolagem horizontal.

#### Modal de Configuração do Dashboard

- **FR-021**: O modal MUST possuir uma aba para cada aba existente no Dashboard.
- **FR-022**: As abas do modal MUST ser geradas a partir da mesma definição/lista de abas do Dashboard, de modo que uma nova aba apareça automaticamente.
- **FR-023**: Dentro de cada aba do modal, cada visualização (KPI, card ou gráfico) MUST possuir uma pill Ativo/Inativo.
- **FR-024**: As alterações feitas em uma aba do modal MUST permanecer pendentes ao navegar entre as abas.
- **FR-025**: O botão Salvar MUST persistir todas as alterações pendentes de todas as abas de uma única vez.
- **FR-026**: O botão Cancelar MUST descartar todas as alterações pendentes e fechar o modal, mantendo a configuração anterior.
- **FR-027**: Para um profissional que nunca configurou o Dashboard, todas as visualizações MUST iniciar ativas, respeitada a permissão do perfil.
- **FR-028**: Visualizações adicionadas no futuro MUST iniciar ativas por padrão, salvo definição contrária da própria visualização.
- **FR-029**: A configuração MUST ser individual por profissional e MUST NOT afetar outros profissionais.
- **FR-030**: Desativar uma visualização MUST apenas ocultá-la do Dashboard; os dados MUST NOT ser apagados ou alterados.
- **FR-031**: A permissão do perfil MUST prevalecer sobre a configuração: uma visualização sem permissão MUST NOT ser exibida, mesmo que esteja ativa.
- **FR-032**: No modal, uma visualização sem permissão MUST aparecer bloqueada, sem possibilidade de alteração, com tooltip informando a permissão necessária.
- **FR-033**: Ativar uma visualização que o perfil não pode ver MUST NOT torná-la visível no Dashboard.
- **FR-034**: A configuração MUST ser persistida por profissional e reaplicada em acessos futuros, inclusive após recarregar a página ou trocar de dispositivo.
- **FR-035**: Ao salvar com sucesso, o sistema MUST fornecer feedback imediato de confirmação.
- **FR-036**: Em caso de falha ao salvar, o sistema MUST informar o erro, manter o modal aberto e preservar as alterações pendentes.
- **FR-037**: O modal MUST ser operável por teclado, com foco visível e pills que comunicam estado por texto e preenchimento.
- **FR-038**: O modal MUST ser responsivo, com abas acessíveis no celular e sem rolagem horizontal da página.

#### Visão Geral

- **FR-039**: A aba Visão Geral MUST NOT exibir o card "Frequência Média da Escola".
- **FR-040**: A aba Visão Geral MUST NOT exibir o card "Turmas com mais faltas".
- **FR-041**: Os quatro KPIs MUST ser apresentados em um único bloco branco, com quatro colunas separadas por linhas finas, sem cards individuais.
- **FR-042**: A ordem dos KPIs MUST ser Alunos, Matrículas Ativas, Docentes, Turmas Ativas.
- **FR-043**: Cada KPI MUST possuir um ícone de informação com tooltip, acessível por mouse, foco de teclado e toque.
- **FR-044**: O KPI Alunos MUST contar pessoas distintas com matrícula ativa na escola no ano letivo ativo, contabilizando cada pessoa uma única vez mesmo que possua mais de uma matrícula (curricular e AEE/Atividade Complementar).
- **FR-045**: O tooltip de Alunos MUST informar: "Aluno (pessoa) com matrícula ativa na escola; se tiver mais de uma matrícula (Turma Curricular e Turma Atividade Complementar), é contabilizado apenas 1 vez."
- **FR-046**: O KPI Matrículas Ativas MUST contar as matrículas ativas no ano letivo ativo da escola, somando cada matrícula de um mesmo aluno.
- **FR-047**: O tooltip de Matrículas Ativas MUST informar que são matrículas ativas no ano letivo selecionado e que um aluno com mais de uma matrícula é contado em cada uma.
- **FR-048**: O KPI Docentes MUST contar profissionais distintos vinculados a pelo menos uma turma ativa no ano letivo ativo, uma única vez por profissional.
- **FR-049**: O tooltip de Docentes MUST informar que são profissionais vinculados a pelo menos uma turma ativa, contados uma vez mesmo atuando em mais de uma turma.
- **FR-050**: O KPI Turmas Ativas MUST contar as turmas ativas no ano letivo ativo da escola.
- **FR-051**: O tooltip de Turmas Ativas MUST informar que são turmas ativas no ano letivo selecionado.
- **FR-052**: Os KPIs MUST refletir a escola selecionada e o ano letivo ativo, e MUST ser recalculados quando o superadmin trocar de escola.
- **FR-053**: A lista de Aniversariantes do Mês MUST exibir no máximo 5 alunos, ordenados pelo dia do aniversário.
- **FR-054**: A lista MUST considerar alunos com matrícula ativa no ano letivo ativo da escola e aniversário no mês corrente.
- **FR-055**: O botão "Ver todos" MUST abrir um modal com a listagem completa de aniversariantes do mês.
- **FR-056**: A listagem completa MUST exibir nome, turma e data de aniversário de cada aluno.
- **FR-057**: O modal de aniversariantes MUST permitir busca por nome.
- **FR-058**: O modal de aniversariantes MUST permitir ordenação pelo dia do mês.
- **FR-059**: A busca sem resultado MUST exibir mensagem específica, distinta do estado "nenhum aniversariante no mês".
- **FR-060**: A lista principal e o modal MUST respeitar a mesma escola e ano letivo do Dashboard.
- **FR-061**: O gráfico Ocupação por Turma MUST NOT exibir a legenda "taxa".
- **FR-062**: A legenda de faixas (Saudável até 80%, Atenção de 80% a 100%, Lotada acima de 100%) MUST manter espaçamento adequado em relação à base do card.
- **FR-063**: O gráfico Ocupação por Turma MUST possuir ícone de informação com tooltip explicando que a ocupação é a quantidade de alunos matriculados em relação à capacidade da turma.
- **FR-064**: Turmas com capacidade zero ou não informada MUST NOT gerar divisão inválida nem exibição de ocupação infinita.
- **FR-065**: O card de Taxa de Ocupação existente MUST ser preservado, exceto pelos ajustes de legenda, espaçamento e tooltip do gráfico.

#### Aba Acadêmico

- **FR-066**: Todos os gráficos da aba Acadêmico MUST usar uma única cor de barras — a cor de destaque do sistema — sem degradê.
- **FR-067**: Cada gráfico da aba Acadêmico MUST possuir ícone de informação com tooltip explicando o que mostra, qual período considera e o que está incluído na contagem.
- **FR-068**: "Alunos por Etapa de Ensino" MUST contar matrículas curriculares ativas no ano letivo ativo, agrupadas por etapa.
- **FR-069**: O total das barras de "Alunos por Etapa de Ensino" MUST coincidir com o total de matrículas curriculares ativas da mesma escola e ano letivo.
- **FR-070**: "Alunos por Etapa de Ensino" MUST NOT contar matrículas de AEE ou Atividades Complementares sem etapa.
- **FR-071**: O tooltip de "Alunos por Etapa de Ensino" MUST explicar que o KPI Matrículas Ativas inclui AEE e Atividades Complementares sem etapa e que, por isso, os totais podem não coincidir.
- **FR-072**: A contagem de "Alunos por Etapa de Ensino" MUST identificar corretamente cada aluno/matrícula, corrigindo a origem do defeito que fazia etapas exibirem 1 aluno.
- **FR-073**: Os gráficos de Tipo de Turma, Deficiência, Transtorno e Turno MUST considerar a escola selecionada e o ano letivo ativo.
- **FR-074**: Os tooltips dos gráficos de Tipo de Turma, Deficiência, Transtorno e Turno MUST explicar o que cada um mostra, o período considerado e o que entra na contagem.
- **FR-075**: Os gráficos MUST adaptar rótulos longos com truncamento e tooltip, sem gerar rolagem horizontal.

#### Remoção da aba Frequência

- **FR-076**: A aba Frequência MUST ser removida do Dashboard.
- **FR-077**: A aba Frequência MUST ser removida do modal de configuração.
- **FR-078**: A remoção MUST NOT apagar dados de frequência nem alterar os lançamentos existentes.
- **FR-079**: O Dashboard MUST carregar em uma aba válida quando a URL ou o estado anterior apontar para a aba Frequência.
- **FR-080**: A Visão Geral MUST NOT exibir indicadores de frequência após a remoção; a frequência permanece apenas como insumo do Risco de Evasão na aba Alertas.

#### Aba Alertas

- **FR-081**: O Risco de Evasão MUST considerar as turmas cujo critério de frequência é "Por Aula Dada" (`por_aula`).
- **FR-082**: O Risco de Evasão MUST continuar considerando as turmas cujo critério é "Por Dia Letivo" (`por_dia`).
- **FR-083**: O cálculo de frequência do Risco de Evasão MUST usar a mesma regra/função das demais telas, respeitando a fonte correta de cada turma e os horários ativos.
- **FR-084**: O Risco de Evasão MUST NOT contar registros de frequência órfãos ou vinculados a horários inativos.
- **FR-085**: O Risco de Evasão MUST considerar a escola selecionada e o ano letivo ativo.
- **FR-086**: O Risco de Evasão MUST preservar os limites vigentes até a confirmação de novos limites pelo produto.
- **FR-087**: A regra de abono de faltas justificadas, quando implementada, MUST refletir automaticamente no cálculo do Risco de Evasão sem exigir mudança na estrutura do alerta.
- **FR-088**: Turmas sem lançamentos de frequência MUST NOT ser classificadas como risco por ausência de dados.
- **FR-089**: A lista "Turmas sem Professor" MUST ser preservada e MUST considerar turmas ativas no ano letivo ativo.
- **FR-090**: Estados vazios de Risco de Evasão e Turmas sem Professor MUST orientar o próximo passo sem sugerir erro.

#### Permissões e escopo

- **FR-091**: Cada visualização do Dashboard MUST declarar a permissão de perfil necessária para exibi-la, usando os recursos dos módulos de origem conforme o mapeamento abaixo.
- **FR-092**: O sistema MUST validar a permissão de exibição no servidor, não apenas na interface.
- **FR-093**: O superadmin MUST visualizar todas as visualizações, independentemente de configuração de perfil.
- **FR-094**: Profissionais de uma escola MUST ver apenas dados da escola em escopo.
- **FR-095**: Alterar a configuração MUST ser permitido ao próprio profissional, sem exigir permissão administrativa.
- **FR-096**: A configuração MUST NOT conceder acesso a dados, telas ou recursos que o perfil não permita.

##### Mapeamento de permissões por visualização

Todas as permissões abaixo referem-se à ação **visualizar**. Uma visualização que exija mais de um recurso só aparece quando todos estiverem permitidos.

| Aba | Visualização | Permissão necessária |
|-----|--------------|----------------------|
| Visão Geral | KPI Alunos | `gestao-academica.matriculas` |
| Visão Geral | KPI Matrículas Ativas | `gestao-academica.matriculas` |
| Visão Geral | KPI Docentes | `gestao-turmas.turmas` |
| Visão Geral | KPI Turmas Ativas | `gestao-turmas.turmas` |
| Visão Geral | Aniversariantes do Mês | `gestao-academica.matriculas` |
| Visão Geral | Card Taxa de Ocupação | `gestao-turmas.turmas` + `gestao-academica.matriculas` |
| Visão Geral | Gráfico Ocupação por Turma | `gestao-turmas.turmas` + `gestao-academica.matriculas` |
| Acadêmico | Alunos por Etapa de Ensino | `gestao-academica.matriculas` |
| Acadêmico | Alunos por Tipo de Turma | `gestao-academica.matriculas` + `gestao-turmas.turmas` |
| Acadêmico | Alunos por Deficiência | `gestao-academica.matriculas` |
| Acadêmico | Alunos por Transtorno | `gestao-academica.matriculas` |
| Acadêmico | Alunos por Turno | `gestao-academica.matriculas` + `gestao-turmas.turmas` |
| Alertas | Risco de Evasão | `gestao-turmas.turmas` + `gestao-pedagogica.diario-classe` |
| Alertas | Turmas sem Professor | `gestao-turmas.turmas` |

- **FR-097**: O mapeamento de permissões MUST usar os recursos existentes; esta feature MUST NOT criar novos recursos de permissão.
- **FR-098**: A tooltip de uma visualização bloqueada MUST informar qual permissão está faltando em linguagem de domínio (ex.: "Requer acesso a Alunos Matriculados").

#### Responsividade e acessibilidade

- **FR-099**: O Dashboard MUST ser utilizável de telas de 360 px a telas maiores, sem rolagem horizontal da página.
- **FR-100**: A faixa de KPIs MUST reorganizar as colunas conforme o espaço, mantendo todos os KPIs ativos e legíveis.
- **FR-101**: Gráficos MUST ajustar rótulos e áreas de desenho ao espaço disponível, sem cortar conteúdo essencial.
- **FR-102**: Modais (configuração e aniversariantes) MUST ser operáveis em celular, com abas e controles acessíveis.
- **FR-103**: Tooltips MUST ser acessíveis por foco de teclado e toque, não apenas por hover.
- **FR-104**: Pills Ativo/Inativo MUST comunicar estado por texto e preenchimento, não apenas por cor.
- **FR-105**: Componentes interativos MUST respeitar área mínima de toque adequada.
- **FR-106**: A ordem de leitura e navegação por teclado MUST refletir a ordem visual do cabeçalho, KPIs, modais e gráficos.
- **FR-107**: Todas as telas e componentes MUST usar os componentes e tokens oficiais do Design System, sem introduzir padrões visuais novos.

### Key Entities *(include if data involved)*

- **Profissional**: usuário autenticado dono da configuração individual do Dashboard. Possui perfis/permissões que determinam o que pode ver.
- **Escola**: unidade cujo contexto define os dados exibidos. O superadmin pode alternar entre escolas; os demais profissionais ficam restritos à sua escola.
- **Ano letivo ativo**: período letivo corrente da escola, usado como recorte de todos os KPIs, gráficos e alertas.
- **Aba do Dashboard**: definição de uma aba (ex.: Visão Geral, Acadêmico, Alertas), com identificador, rótulo, ordem e lista de visualizações. É a fonte única para o Dashboard e para as abas do modal de configuração.
- **Visualização do Dashboard**: item configurável (KPI, card ou gráfico) pertencente a uma aba, com identificador, tipo, estado ativo padrão e permissão necessária.
- **Preferência de visualização**: escolha individual de um profissional sobre uma visualização (ativa/inativa), persistida por profissional e sem efeito sobre outros.
- **Matrícula**: vínculo de um aluno a uma turma no ano letivo. Pode ser curricular, de AEE ou de Atividade Complementar; matrículas curriculares possuem etapa de ensino.
- **Turma**: agrupamento de alunos com capacidade, turno, etapa e critério de frequência. Turmas ativas no ano letivo alimentam os KPIs e os gráficos.
- **Profissional vinculado à turma**: vínculo ativo de um profissional com uma turma, usado para contar Docentes e identificar Turmas sem Professor.
- **Frequência**: lançamentos por dia letivo ou por aula dada, usados no Risco de Evasão conforme o critério da turma.
- **Aniversariante**: aluno com matrícula ativa no ano letivo e data de nascimento no mês corrente.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% dos acessos autenticados abrem o Dashboard automaticamente, e a aba Dashboard não possui ação de fechamento em nenhum estado.
- **SC-002**: Em 100% das tentativas com 6 abas de uso livre, a abertura de uma 7ª aba é bloqueada com mensagem clara; nenhuma aba parcial é criada.
- **SC-003**: O Dashboard permanece ativo em 100% dos casos em que todas as abas de uso livre são fechadas.
- **SC-004**: O cabeçalho não apresenta bloco arredondado, fundo lilás, sombra, subcards ou atalhos em nenhum breakpoint; a linha divisória inferior está presente em 100% dos casos.
- **SC-005**: O nome da escola é o elemento de maior destaque entre os metadados do cabeçalho em 100% das exibições.
- **SC-006**: 100% das abas do Dashboard aparecem automaticamente no modal de configuração, sem ajuste manual.
- **SC-007**: Em 100% dos testes de navegação entre abas do modal, as alterações pendentes são preservadas; em 100% dos Cancelar, são descartadas sem efeito no Dashboard.
- **SC-008**: Um profissional que nunca configurou o Dashboard vê 100% das visualizações permitidas ativas.
- **SC-009**: 0 visualizações sem permissão são exibidas no Dashboard, mesmo quando marcadas como ativas.
- **SC-010**: 100% das visualizações sem permissão aparecem bloqueadas no modal, com tooltip, sem possibilidade de alteração.
- **SC-011**: A configuração de um profissional não altera o Dashboard de nenhum outro profissional em 100% dos casos testados.
- **SC-012**: A Visão Geral não exibe os cards de frequência e não exibe a legenda "taxa" no gráfico de ocupação em nenhum estado.
- **SC-013**: A faixa de KPIs é um único bloco com quatro colunas no desktop e permanece legível, sem rolagem horizontal, em 360 px.
- **SC-014**: 100% dos KPIs e gráficos possuem tooltip explicativo acessível por mouse, teclado e toque.
- **SC-015**: A lista de aniversariantes exibe no máximo 5 alunos; o modal "Ver todos" exibe 100% dos aniversariantes do mês com nome, turma e data, e permite busca e ordenação.
- **SC-016**: Em 100% das escolas e anos letivos validados, a soma de "Alunos por Etapa de Ensino" coincide com o total de matrículas curriculares ativas da escola/ano.
- **SC-017**: A diferença entre "Matrículas Ativas" e a soma de "Alunos por Etapa" é explicada no tooltip sempre que houver vínculos AEE/complementares.
- **SC-018**: 100% dos gráficos da aba Acadêmico usam uma única cor de barras, sem degradê.
- **SC-019**: A aba Frequência não aparece no Dashboard nem no modal em nenhum estado.
- **SC-020**: 100% das turmas de Aula Dada com faltas lançadas participam do cálculo de Risco de Evasão.
- **SC-021**: Nenhuma tela do Dashboard apresenta rolagem horizontal em 360 px, 768 px, 1366 px e 1920 px.
- **SC-022**: O tempo para abrir o modal de configuração e salvar uma alteração é inferior a 1 minuto para um profissional familiarizado com o sistema.

## Assumptions

- **Recorte de ano letivo**: "ano letivo selecionado" é o ano letivo ativo da escola exibido no cabeçalho. Não há seletor de ano letivo no Dashboard nesta feature.
- **Definição de Alunos**: "Alunos" conta pessoas distintas com matrícula ativa na escola no ano letivo ativo, uma única vez mesmo com múltiplas matrículas. O código atual contava registros de matrícula, o que fazia "Alunos" e "Matrículas Ativas" exibirem o mesmo número; a correção elimina essa duplicidade.
- **Configuração individual**: a preferência pertence ao profissional e vale para o Dashboard em qualquer escola que ele acesse. Se o profissional atuar em mais de uma escola, a mesma preferência é aplicada; a permissão continua sendo avaliada por escola/perfil.
- **Permissões por visualização**: usa os recursos existentes dos módulos de origem, conforme a tabela de mapeamento. Nenhum recurso novo de permissão é criado. Visualizações que dependem de mais de um módulo só aparecem quando o perfil pode visualizar todos eles.
- **Superadmin**: possui acesso total e não é bloqueado por permissão de perfil; a configuração individual continua valendo para ele.
- **Limite de abas**: 6 abas de uso livre + Dashboard fixo = 7 abas no total. O Dashboard não consome vaga.
- **Risco de Evasão**: os limites vigentes (atualmente falta superior a 25% por aluno) são preservados até a confirmação do produto. A feature garante apenas que as turmas de Aula Dada passam a ser consideradas e que a mesma regra de frequência das demais telas é usada.
- **Abono de faltas justificadas**: a regra será implementada em momento futuro; esta feature apenas garante que o Risco de Evasão use a função compartilhada de frequência, de modo a refletir o abono quando ele existir.
- **Aba Frequência**: a remoção é apenas de navegação/exibição. Nenhum dado de frequência é apagado. A futura tela de Acompanhamento de Frequências não faz parte desta feature.
- **Alunos por Etapa**: a contagem é de matrículas curriculares ativas, não de pessoas únicas. Como o sistema impede matrícula curricular duplicada do mesmo aluno no mesmo ano, o total também representa alunos curriculares distintos.
- **Aniversariantes**: "Ver todos" é exibido quando há pelo menos um aniversariante no mês. Com até 5, a lista principal já mostra todos; o modal continua disponível para busca e ordenação.
- **Ocupação**: turmas com capacidade zero ou não informada não entram no cálculo percentual do gráfico, para evitar divisão inválida.
- **Docentes**: "profissionais" são todos os vínculos ativos em turmas ativas, independentemente do tipo de função, conforme a definição do enunciado. Se o produto quiser restringir a docentes, a regra precisará ser refinada.
- **Configuração não altera dados**: desativar uma visualização não exclui dados, não altera permissões e não modifica o Dashboard de outros profissionais.
- **Feedback e erros**: mensagens seguem o padrão do sistema; falhas de carregamento exibem estado de erro com orientação de nova tentativa.
- **Design System**: a implementação reutiliza cabeçalho, tabs, modais, tooltips, pills e estados vazios oficiais; nenhum novo padrão visual é introduzido sem aprovação.

## Dependencies

- Sistema de abas interno existente (abas por módulo, empilhamento de sub-telas, foco e fechamento).
- Autenticação e contexto de escola/ano letivo ativos.
- Modelo de perfis e permissões por recurso (`modulo.recurso`), com ação de visualização.
- Dados de matrículas, turmas, profissionais, etapas, pessoas, saúde e frequência já existentes.
- Função compartilhada de cálculo de frequência usada pelo Diário de Classe, Boletim e Rendimento.
- Componentes oficiais do Design System (containers de página, cabeçalho, seções, diálogos, abas, tooltips, pills, estados vazios, cards de estatística e gráficos).

## Out of Scope

- Criação da tela de Acompanhamento de Frequências.
- Implementação da regra de abono de faltas justificadas.
- Definição de novos limites de risco de evasão (pendente do produto).
- Alteração da estrutura de dados acadêmicos, matrículas ou frequência.
- Novos indicadores, gráficos ou abas além dos existentes reorganizados.
- Notificações, e-mails ou alertas externos.
- Mudanças no Portal do Responsável ou em telas fora do Dashboard.
