# Feature Specification: Aba Financeiro do Dashboard

**Feature Branch**: `054-dashboard-financeiro`

**Created**: 2026-12-15

**Status**: Draft

**Input**: User description: "Aba Financeiro do Dashboard: 1. Visibilidade — aba aparece somente para operadores com permissão de Faturamento, no padrão do sistema (sem perfil fixo por nome); cada visualização respeita a permissão do perfil; aparece na Configuração do Dashboard para ativar/inativar visualizações. 2. Filtros — Ano letivo pré-selecionado com o ano ativo; Mês de referência padrão o mês atual, afetando indicadores de mês e o card de vencidas; Tipo de cobrança em pills de seleção única: Todas (padrão, visão global da escola somando todos os tipos), Curricular (planos gerados pela configuração de faturamento da escola) e AEE e Complementares (planos criados por matrícula); o filtro Tipo de cobrança altera todos os indicadores, gráficos e cards da aba. 3. Indicadores em faixa única de KPIs com tooltip: Previsto no mês, Recebido no mês (data efetiva de pagamento), Em aberto, Vencido e Inadimplência (vencido ÷ previsto no mês, em percentual). 4. Gráfico Previsto x Recebido por mês (duas barras por mês: Previsto em cor neutra cinza-azulada e Recebido na cor de destaque; legenda visível; tooltip; meses sem parcelas vazios sem rótulo 0). 5. Card Visão global e por tipo com Curricular, AEE e Complementares e Total; colunas Previsto no mês, Recebido no mês e Vencido; linha Total soma das outras duas e coluna Total em destaque; sempre mostra os três tipos independentemente do filtro. 6. Card Vencidas em destaque: até 5 parcelas vencidas ordenadas pelo maior tempo de atraso com aluno, turma, tipo de cobrança, valor e dias de atraso; botão Ver todas abre Cobranças filtrada por Vencidas e pelo tipo selecionado; sem CPF, dados de saúde ou dados restritos. 7. Card Próximos vencimentos: parcelas com vencimento nos próximos 7 dias ordenadas pela data de vencimento com data, aluno, turma, tipo de cobrança e valor; botão Ver todas leva a Cobranças filtrada por A vencer e pelo tipo selecionado. 8. Regras gerais: isentas e canceladas fora de todos os cálculos; parcelas de AEE e Complementares seguem as mesmas regras das curriculares; todos os valores usam a mesma função de cálculo da tela de Cobranças; valores em reais com separador de milhar e duas casas decimais. 9. Critérios de aceite conforme enunciado."

## Contexto

O Dashboard concentra a visão de acompanhamento da escola e possui abas por domínio (Visão Geral, Acadêmico e Alertas). O módulo de Faturamento já permite configurar planos de cobrança, gerar mensalidades curriculares e criar planos individuais para matrículas de AEE e Atividades Complementares, além de listar cobranças e registrar baixas, isenções e cancelamentos.

Falta ao gestor uma visão consolidada de curto e médio prazo do faturamento dentro do próprio Dashboard: quanto era previsto receber no mês, quanto foi efetivamente recebido, o que está em aberto ou vencido, qual a composição da cobrança por tipo e quais parcelas exigem ação imediata.

Esta feature adiciona a aba **Financeiro** ao Dashboard, com filtros próprios, indicadores, gráfico de previsto x recebido ao longo do ano letivo, um card de composição por tipo e dois cards operacionais (vencidas e próximos vencimentos) que encaminham para a tela de Cobranças com os filtros já aplicados.

A implementação deve preservar o princípio de fonte única de cálculo: os números exibidos na aba Financeiro devem ser idênticos aos da tela de Cobranças para o mesmo filtro e período, sem regra paralela. A feature não cria novo módulo de faturamento nem novos recursos de permissão: reutiliza o módulo e as permissões existentes de Faturamento e o mecanismo de configuração individual do Dashboard.

## Clarifications

### Session 2026-12-15

- Q: Qual numerador usar no cálculo da Inadimplência? → A: Vencido do mês de referência (parcelas pendentes vencidas com vencimento no mês) ÷ Previsto no mês, em percentual (opção B), garantindo faixa de 0% a 100% e alinhamento com o tooltip.
- Q: Qual o recorte do card "Vencidas em destaque" em relação ao mês de referência? → A: Parcelas vencidas com vencimento dentro do mês de referência, ordenadas pela data de vencimento mais antiga (opção A).
- Q: Qual a composição e o destaque do card "Visão global e por tipo"? → A: Três linhas (Curricular, AEE e Complementares, Total) e três colunas (Previsto no mês, Recebido no mês, Vencido), com a linha Total destacada (opção A).
- Q: Qual a janela de datas do card "Próximos vencimentos"? → A: Da data atual até a data atual + 6 dias corridos, inclusive, totalizando 7 datas e incluindo hoje (opção B).
- Q: Qual permissão mínima faz a aba Financeiro existir? → A: A aba aparece quando o perfil permite visualizar Faturamento — Visão Geral ou Faturamento — Cobranças; cada visualização respeita sua permissão e itens sem permissão ficam bloqueados (opção A).
- Demais lacunas e ambiguidades da descrição foram resolvidas pelos padrões do sistema e por decisões documentadas em **Assumptions** (destacadamente: classificação do tipo de cobrança, filtros necessários em Cobranças, formatação de percentual e tratamento de divisão por zero na inadimplência).

## Product Experience Principles Applied *(mandatory)*

### Applied Principles

- **PE-101** — A aba Financeiro tem um único objetivo: monitorar a situação financeira da escola no recorte escolhido. A Configuração do Dashboard continua com o objetivo único de escolher o que aparece nas abas.
- **PE-102** — O propósito fica evidente pelo nome da aba, pelos títulos dos indicadores, do gráfico e dos cards, e pela presença dos filtros no topo.
- **PE-103** — A ação principal da aba é a consulta aos indicadores; os botões "Ver todas" são ações secundárias e não competem com os números. Na Configuração do Dashboard, "Salvar" segue sendo a ação principal.
- **PE-201** — A ordem de prioridade é: filtros → indicadores → gráfico → composição por tipo → vencidas → próximos vencimentos, refletindo a decisão gerencial do gestor.
- **PE-202** — Os filtros e a faixa de indicadores ficam visíveis acima da dobra no desktop (1366×768); os cards operacionais podem ficar abaixo da dobra.
- **PE-203** — A linha Total do card Visão global e o indicador de Inadimplência recebem peso visual adequado sem competir com os demais; o alerta de vencidas destaca valor e dias de atraso.
- **PE-204** — Indicadores, gráfico, composição por tipo, vencidas e próximos vencimentos formam grupos distintos, cada um em seu card ou seção.
- **PE-205** — O card Vencidas mostra no máximo 5 itens e o card Próximos vencimentos mostra a janela de 7 dias; a lista completa fica sob demanda na tela de Cobranças via "Ver todas".
- **PE-301** — A aba utiliza o layout de monitoramento do Dashboard, não uma listagem completa de cobranças.
- **PE-402** — Falhas de carregamento e ausência de permissões explicam o problema e orientam o próximo passo (selecionar escola, solicitar acesso, tentar novamente).
- **PE-403** — Ao salvar a configuração individual das visualizações da aba Financeiro, o profissional recebe confirmação clara de sucesso.
- **PE-404** — Enquanto os dados financeiros são carregados ou os filtros são aplicados, a interface comunica que a atualização está em andamento.
- **PE-501** — Estados vazios (sem escola selecionada, sem ano letivo, sem parcelas no período, sem vencidas, sem próximos vencimentos) orientam o próximo passo sem sugerir erro.
- **PE-502** — "Nenhuma parcela no período" e "filtro de tipo sem cobranças" são tratados com mensagens distintas e compreensíveis.
- **PE-601** — A aba permanece utilizável em celular, tablet e desktop, incluindo troca de filtros, leitura de tooltips e navegação pelos botões "Ver todas".
- **PE-602** — Faixa de KPIs, gráfico, tabela de composição e cards se adaptam à largura sem rolagem horizontal da página.
- **PE-603** — Pills de tipo de cobrança, ícones de informação, botões "Ver todas" e seletores mantêm áreas de toque adequadas no celular.
- **PE-604** — No celular, os indicadores continuam prioritários sobre gráfico e cards; os cards operacionais preservam aluno, turma, tipo, valor e prazo/atraso.
- **PE-701** — O fluxo é: selecionar ano, mês e tipo → ler indicadores → comparar previsto x recebido → identificar composição e ações urgentes → aprofundar em Cobranças.
- **PE-703** — O operador sempre sabe qual ano letivo, mês de referência e tipo de cobrança estão ativos, inclusive ao abrir Cobranças via "Ver todas".
- **PE-704** — Padrões inteligentes reduzem escolhas: ano ativo pré-selecionado, mês atual pré-selecionado e tipo "Todas" pré-selecionado.
- **PE-801** — O gráfico de barras agrupadas é adequado para comparar Previsto e Recebido mês a mês.
- **PE-802** — Vencidas e Próximos vencimentos destacam prazos e valores que exigem atenção imediata.
- **PE-803** — Previsto e Recebido usam cores distintas com legenda visível porque a comparação depende da diferença entre as duas séries; essa é uma exceção justificada à cor única da aba Acadêmico.
- **PE-804** — O gráfico por mês evidencia a evolução do previsto e do recebido ao longo do ano letivo.
- **PE-805** — As listas operacionais são resumidas (5 vencidas e janela de 7 dias), com o restante disponível na tela de Cobranças.
- **PE-901** — Indicadores, séries do gráfico, pills selecionadas e estados de atraso não dependem exclusivamente de cor; usam rótulos, legendas e texto.
- **PE-902** — Filtros, pills, tooltips, gráfico e botões "Ver todas" são operáveis por teclado, com foco visível.
- **PE-904** — Pills de tipo de cobrança, itens bloqueados por permissão e estados de carregamento comunicam claramente seu estado.
- **PE-905** — Rótulos e mensagens usam a linguagem do domínio: "Previsto no mês", "Recebido no mês", "Em aberto", "Vencido", "Inadimplência", "Visão global e por tipo", "Vencidas em destaque", "Próximos vencimentos", "Ver todas".

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Acesso à aba Financeiro e configuração individual das visualizações (Priority: P1)

Um profissional com permissão de Faturamento visualiza a aba **Financeiro** no Dashboard. Um profissional sem permissão de Faturamento não vê a aba nem no Dashboard nem na Configuração do Dashboard. O profissional autorizado abre a Configuração do Dashboard e encontra uma aba Financeiro com uma pill Ativo/Inativo para cada visualização da aba (cada indicador, o gráfico e cada card). Visualizações sem permissão aparecem bloqueadas com tooltip. A configuração é individual, persistida e não afeta outros profissionais.

**Why this priority**: Sem a regra de visibilidade e sem o controle individual, a aba poderia expor dados financeiros a quem não tem permissão ou não poderia ser personalizada conforme o padrão do Dashboard.

**Independent Test**: Acessar o Dashboard com um perfil com Faturamento e outro sem Faturamento; conferir a presença/ausência da aba e do item na Configuração do Dashboard; desativar uma visualização, salvar, recarregar e conferir; testar perfil com permissão parcial e conferir item bloqueado com tooltip.

**Acceptance Scenarios**:

1. **Given** um profissional com permissão de visualização em ao menos um recurso de Faturamento aplicável à aba, **When** o Dashboard é exibido, **Then** a aba Financeiro aparece na lista de abas.
2. **Given** um profissional sem nenhuma permissão de Faturamento aplicável à aba, **When** o Dashboard é exibido, **Then** a aba Financeiro não aparece.
3. **Given** um profissional sem permissão de Faturamento, **When** ele abre a Configuração do Dashboard, **Then** a aba Financeiro não aparece no modal.
4. **Given** um profissional com permissão de Faturamento, **When** ele abre a Configuração do Dashboard, **Then** a aba Financeiro aparece com pills Ativo/Inativo para cada visualização da aba.
5. **Given** uma visualização da aba Financeiro sem permissão no perfil, **When** o modal é aberto, **Then** o item aparece bloqueado, sem possibilidade de alteração, com tooltip informando a permissão necessária.
6. **Given** uma visualização desativada na Configuração do Dashboard, **When** o Dashboard é recarregado, **Then** a visualização não é exibida na aba Financeiro.
7. **Given** um profissional nunca configurou o Dashboard, **When** ele abre a aba Financeiro, **Then** todas as visualizações permitidas pelo seu perfil estão ativas.
8. **Given** o perfil perde a permissão de Faturamento, **When** o Dashboard é exibido novamente, **Then** a aba Financeiro deixa de aparecer imediatamente, preservada a preferência salva.
9. **Given** um superadmin, **When** o Dashboard é exibido, **Then** a aba Financeiro aparece com todas as visualizações permitidas, respeitada a configuração individual.

---

### User Story 2 - Filtros e indicadores financeiros do mês (Priority: P1)

O profissional escolhe o ano letivo (pré-selecionado com o ano ativo), o mês de referência (pré-selecionado com o mês atual) e o tipo de cobrança em pills de seleção única: Todas (padrão), Curricular ou AEE e Complementares. A faixa única de indicadores exibe Previsto no mês, Recebido no mês, Em aberto, Vencido e Inadimplência, cada um com ícone de informação e tooltip com a definição. O filtro de tipo altera os indicadores, exceto o card Visão global.

**Why this priority**: Os indicadores são o núcleo da aba. Sem os filtros e sem as definições corretas de cálculo, o gestor não consegue interpretar a situação financeira.

**Independent Test**: Abrir a aba Financeiro com dados conhecidos em mais de um tipo de cobrança e em meses distintos; conferir valores padrão (ano ativo, mês atual, Todas), alternar mês e tipo e validar cada indicador contra a tela de Cobranças para o mesmo filtro e período; conferir tooltips.

**Acceptance Scenarios**:

1. **Given** a aba Financeiro aberta, **When** os filtros são exibidos, **Then** o Ano Letivo está pré-selecionado com o ano letivo ativo da escola e o Mês de Referência com o mês atual.
2. **Given** o filtro Tipo de cobrança, **When** ele é exibido, **Then** existem as pills de seleção única Todas, Curricular e AEE e Complementares, com Todas selecionada por padrão.
3. **Given** a pill Curricular selecionada, **When** o operador seleciona AEE e Complementares, **Then** apenas a nova opção fica selecionada e os indicadores, o gráfico e os cards operacionais são recalculados para o novo tipo.
4. **Given** a faixa de indicadores, **When** ela é exibida, **Then** contém exatamente, nesta ordem: Previsto no mês, Recebido no mês, Em aberto, Vencido e Inadimplência, em um único bloco com colunas separadas por linhas finas.
5. **Given** cada indicador, **When** o operador passa o mouse, foca o teclado ou toca o ícone de informação, **Then** um tooltip exibe a definição aprovada do indicador.
6. **Given** parcelas com vencimento no mês de referência, **When** Previsto no mês é calculado, **Then** são somadas as parcelas com vencimento no mês de referência, excluindo canceladas e isentas, incluindo pagas e pendentes.
7. **Given** parcelas pagas com data efetiva de pagamento no mês de referência, **When** Recebido no mês é calculado, **Then** são somados os valores efetivamente pagos no mês de referência pela data de pagamento, inclusive baixas retroativas de parcelas vencidas em outros meses.
8. **Given** parcelas pendentes ainda não vencidas, **When** Em aberto é calculado, **Then** é somado o valor das parcelas pendentes com vencimento igual ou posterior à data atual no ano letivo e tipo selecionados.
9. **Given** parcelas pendentes vencidas, **When** Vencido é calculado, **Then** é somado o valor das parcelas pendentes com vencimento anterior à data atual no ano letivo e tipo selecionados.
10. **Given** Previsto no mês maior que zero, **When** Inadimplência é calculada, **Then** é exibido o percentual resultante do Vencido do mês de referência (parcelas pendentes vencidas com vencimento no mês) ÷ Previsto no mês, entre 0% e 100%.
11. **Given** parcelas canceladas ou isentas, **When** qualquer indicador é calculado, **Then** elas não entram em Previsto, Recebido, Em aberto, Vencido nem Inadimplência.
12. **Given** o filtro Todas, **When** os indicadores são calculados, **Then** somam parcelas curriculares e de AEE e Complementares sob as mesmas regras.
13. **Given** o filtro Curricular ou AEE e Complementares, **When** os indicadores são calculados, **Then** consideram apenas parcelas do tipo selecionado.
14. **Given** a mudança do Mês de referência, **When** o operador escolhe outro mês, **Then** Previsto no mês, Recebido no mês, Inadimplência e o card Vencidas em destaque são recalculados, e o ano letivo e o tipo selecionados permanecem.
15. **Given** valores monetários em qualquer indicador, **When** são exibidos, **Then** aparecem em reais com separador de milhar e duas casas decimais.

---

### User Story 3 - Gráfico Previsto x Recebido por mês (Priority: P1)

O profissional visualiza um gráfico de barras agrupadas com uma coluna por mês do ano letivo selecionado contendo duas barras: Previsto (cor neutra cinza-azulada) e Recebido (cor de destaque do sistema). O gráfico tem legenda visível e tooltip explicativo, respeita o filtro Tipo de cobrança e deixa vazios os meses sem parcelas, sem exibir rótulo de zero.

**Why this priority**: A comparação mês a mês mostra a sazonalidade e a efetividade da cobrança, sendo a principal leitura visual da aba.

**Independent Test**: Abrir a aba com dados em alguns meses e nenhum em outros; conferir as 12 posições de mês, as duas séries com cores distintas, legenda, tooltip, ausência de rótulo 0 nos meses vazios e atualização ao alternar o tipo de cobrança.

**Acceptance Scenarios**:

1. **Given** a aba Financeiro aberta, **When** o gráfico é exibido, **Then** ele apresenta os meses do ano letivo selecionado e, para cada mês com parcelas, duas barras: Previsto e Recebido.
2. **Given** as séries do gráfico, **When** são exibidas, **Then** Previsto usa cor neutra cinza-azulada e Recebido usa a cor de destaque do sistema.
3. **Given** o gráfico, **When** a legenda é exibida, **Then** ela identifica visivelmente Previsto e Recebido.
4. **Given** o gráfico, **When** o operador aciona o ícone de informação, **Then** um tooltip explica que o gráfico compara o previsto (por vencimento no mês) e o recebido (por data efetiva de pagamento no mês), excluindo canceladas e isentas.
5. **Given** um mês sem parcelas previstas nem recebidas, **When** o gráfico é exibido, **Then** o mês aparece vazio, sem barra e sem rótulo "0".
6. **Given** um mês com previsto e sem recebido, **When** o gráfico é exibido, **Then** a barra de Previsto aparece e a de Recebido não exibe rótulo "0".
7. **Given** o filtro Tipo de cobrança, **When** ele é alterado, **Then** o gráfico é recalculado para o tipo selecionado, mantendo o ano letivo e o mês de referência.
8. **Given** parcelas canceladas ou isentas, **When** o gráfico é calculado, **Then** elas não compõem nenhuma das barras.
9. **Given** parcelas recebidas, **When** a série Recebido é calculada, **Then** cada parcela é alocada no mês da sua data efetiva de pagamento.

---

### User Story 4 - Card Visão global e por tipo (Priority: P1)

O profissional visualiza um card de composição da cobrança com as linhas Curricular, AEE e Complementares e Total, e as colunas Previsto no mês, Recebido no mês e Vencido. O card mostra sempre os três componentes (as duas linhas de tipo e a linha Total), independentemente do filtro Tipo de cobrança selecionado. A linha Total soma as duas linhas de tipo e recebe destaque visual.

**Why this priority**: Permite ao gestor entender a contribuição de cada tipo de cobrança sem alternar o filtro, evitando leituras parciais.

**Independent Test**: Com dados dos dois tipos, alternar o filtro Tipo de cobrança entre todas as opções e conferir que o card permanece inalterado, com a linha Total igual à soma das linhas Curricular e AEE e Complementares em cada coluna.

**Acceptance Scenarios**:

1. **Given** o card Visão global e por tipo, **When** ele é exibido, **Then** contém as linhas Curricular, AEE e Complementares e Total.
2. **Given** o card Visão global e por tipo, **When** as colunas são exibidas, **Then** são Previsto no mês, Recebido no mês e Vencido.
3. **Given** qualquer seleção do filtro Tipo de cobrança (Todas, Curricular ou AEE e Complementares), **When** o card é exibido, **Then** ele continua mostrando os dois tipos e o Total com os mesmos valores da visão global da escola.
4. **Given** as linhas Curricular e AEE e Complementares, **When** a linha Total é calculada, **Then** cada coluna da linha Total é a soma das mesmas colunas das duas linhas de tipo.
5. **Given** a linha Total, **When** o card é exibido, **Then** ela possui destaque visual superior às linhas de tipo.
6. **Given** parcelas canceladas ou isentas, **When** o card é calculado, **Then** elas não entram em nenhuma linha nem coluna.
7. **Given** o Mês de referência alterado, **When** o card é exibido, **Then** Previsto no mês e Recebido no mês refletem o novo mês e Vencido reflete as parcelas vencidas na data atual.
8. **Given** o ano letivo alterado, **When** o card é exibido, **Then** todos os valores refletem o novo ano letivo.

---

### User Story 5 - Card Vencidas em destaque e navegação para Cobranças (Priority: P1)

O profissional visualiza até 5 parcelas vencidas, ordenadas pelo maior tempo de atraso, com aluno, turma, tipo de cobrança, valor e dias de atraso. O card não exibe CPF, dados de saúde nem qualquer dado restrito. O botão "Ver todas" abre a tela de Cobranças já filtrada por "Vencidas" e pelo tipo de cobrança selecionado na aba.

**Why this priority**: Identifica rapidamente as inadimplências mais críticas e dá continuidade à ação na tela onde o gestor pode registrar pagamento, isentar ou cancelar.

**Independent Test**: Com mais de 5 parcelas vencidas de tipos diferentes, conferir que o card mostra 5 na ordem correta, com os campos permitidos; alternar o tipo e conferir o recorte; acionar "Ver todas" e conferir que Cobranças abre com os filtros aplicados e visíveis.

**Acceptance Scenarios**:

1. **Given** parcelas pendentes com vencimento anterior à data atual, **When** o card Vencidas em destaque é exibido, **Then** ele lista no máximo 5 parcelas.
2. **Given** mais de 5 parcelas vencidas, **When** a lista é ordenada, **Then** as parcelas com maior tempo de atraso (vencimento mais antigo) aparecem primeiro.
3. **Given** cada item do card, **When** ele é exibido, **Then** apresenta aluno, turma, tipo de cobrança, valor em reais e dias de atraso.
4. **Given** um item do card, **When** seu conteúdo é inspecionado, **Then** não há CPF, dados de saúde nem qualquer dado restrito.
5. **Given** o filtro Tipo de cobrança, **When** ele é alterado, **Then** o card considera apenas parcelas vencidas do tipo selecionado.
6. **Given** o Mês de referência, **When** ele é alterado, **Then** o card considera apenas parcelas vencidas com vencimento no mês de referência.
7. **Given** parcelas canceladas, isentas ou pagas, **When** o card é exibido, **Then** elas não aparecem.
8. **Given** o botão "Ver todas", **When** o operador o aciona, **Then** a tela de Cobranças é aberta com a situação "Vencidas" e o tipo de cobrança selecionado na aba já aplicados, e os filtros visíveis refletem essa seleção.
9. **Given** o botão "Ver todas" acionado com o tipo Todas, **When** Cobranças é aberta, **Then** a situação "Vencidas" está aplicada e o filtro de tipo está em Todas ou sem restrição de tipo.
10. **Given** nenhuma parcela vencida no recorte, **When** o card é exibido, **Then** um estado vazio informativo é mostrado, sem botão "Ver todas" quando não há conteúdo a listar.

---

### User Story 6 - Card Próximos vencimentos e navegação para Cobranças (Priority: P1)

O profissional visualiza as parcelas com vencimento nos próximos 7 dias, ordenadas pela data de vencimento, com data, aluno, turma, tipo de cobrança e valor. O botão "Ver todas" leva à tela de Cobranças já filtrada por "A vencer" e pelo tipo de cobrança selecionado.

**Why this priority**: Antecipa a cobrança da semana, permitindo ação preventiva antes do vencimento.

**Independent Test**: Com parcelas pendentes vencendo hoje, nos próximos dias, depois do sétimo dia e no passado, conferir quais aparecem, a ordenação por data e a navegação para Cobranças com os filtros aplicados.

**Acceptance Scenarios**:

1. **Given** a aba Financeiro aberta, **When** o card Próximos vencimentos é exibido, **Then** ele lista parcelas pendentes com vencimento entre a data atual e a data atual + 6 dias corridos, inclusive, totalizando 7 datas contadas a partir de hoje.
2. **Given** várias parcelas no período, **When** a lista é ordenada, **Then** a parcela com vencimento mais próximo aparece primeiro.
3. **Given** cada item do card, **When** ele é exibido, **Then** apresenta data de vencimento, aluno, turma, tipo de cobrança e valor em reais.
4. **Given** o filtro Tipo de cobrança, **When** ele é alterado, **Then** o card considera apenas parcelas do tipo selecionado.
5. **Given** parcelas pagas, canceladas, isentas ou vencidas antes da data atual, **When** o card é exibido, **Then** elas não aparecem.
6. **Given** o botão "Ver todas", **When** o operador o aciona, **Then** a tela de Cobranças é aberta com a situação "A vencer" e o tipo de cobrança selecionado na aba já aplicados, e os filtros visíveis refletem essa seleção.
7. **Given** nenhuma parcela vencendo nos próximos 7 dias, **When** o card é exibido, **Then** um estado vazio informativo é mostrado, sem botão "Ver todas" quando não há conteúdo a listar.
8. **Given** um item do card, **When** seu conteúdo é inspecionado, **Then** não há CPF, dados de saúde nem qualquer dado restrito.

---

### User Story 7 - Consistência com a tela de Cobranças (Priority: P1)

Os valores exibidos na aba Financeiro batem com os da tela de Cobranças para o mesmo filtro e período, pois ambos usam a mesma regra de cálculo. A tela de Cobranças passa a oferecer o filtro de tipo de cobrança e a situação "A vencer", além de "Vencidas" já existente, de modo que os atalhos da aba cheguem com o recorte correto.

**Why this priority**: Números divergentes entre Dashboard e Cobranças destroem a confiança no módulo financeiro e geram retrabalho.

**Independent Test**: Para um mesmo ano letivo, mês e tipo, comparar Previsto no mês, Recebido no mês, Em aberto, Vencido e Inadimplência com os totais equivalentes obtidos na tela de Cobranças aplicando os mesmos filtros; repetir para os tipos Curricular, AEE e Complementares e Todas.

**Acceptance Scenarios**:

1. **Given** o mesmo ano letivo, período e tipo de cobrança, **When** os valores da aba Financeiro e os da tela de Cobranças são comparados, **Then** eles coincidem.
2. **Given** a tela de Cobranças aberta, **When** o operador observa seus filtros de situação, **Then** existe a situação "A vencer" além das situações existentes, incluindo "Vencidas".
3. **Given** a tela de Cobranças aberta, **When** o operador observa seus filtros, **Then** existe o filtro Tipo de cobrança com Todas, Curricular e AEE e Complementares.
4. **Given** a situação "A vencer" selecionada em Cobranças, **When** a lista é exibida, **Then** aparecem apenas parcelas pendentes com vencimento igual ou posterior à data atual.
5. **Given** o tipo Curricular selecionado em Cobranças, **When** a lista é exibida, **Then** aparecem apenas cobranças curriculares.
6. **Given** o tipo AEE e Complementares selecionado em Cobranças, **When** a lista é exibida, **Then** aparecem apenas cobranças de AEE e Atividades Complementares.
7. **Given** parcelas canceladas ou isentas, **When** qualquer total é calculado em qualquer uma das telas, **Then** elas ficam fora de previsto, recebido, vencido e inadimplência em ambas.
8. **Given** uma parcela paga com baixa retroativa, **When** Recebido no mês é conferido nas duas telas para o mês do pagamento efetivo, **Then** o valor é contabilizado no mês do pagamento e não no mês de vencimento.

---

### User Story 8 - Responsividade e acessibilidade da aba Financeiro (Priority: P2)

A aba Financeiro funciona do celular às telas maiores, sem rolagem horizontal. Filtros, KPIs, gráfico, card de composição e cards operacionais se reorganizam preservando a leitura. Tooltips, pills, gráfico e botões são acessíveis por toque e teclado.

**Why this priority**: O gestor pode consultar a situação financeira pelo celular, e acessibilidade é requisito transversal do Dashboard.

**Independent Test**: Abrir a aba Financeiro em 360 px, 768 px, 1366 px e 1920 px e conferir ausência de rolagem horizontal, legibilidade dos indicadores, adaptação do gráfico e dos cards e operação por teclado/toque.

**Acceptance Scenarios**:

1. **Given** uma tela de 360 px, **When** a aba Financeiro é exibida, **Then** não há rolagem horizontal da página.
2. **Given** uma tela de celular, **When** a faixa de KPIs é exibida, **Then** os cinco indicadores ativos se reorganizam sem corte de texto ou perda de informação.
3. **Given** uma tela de celular, **When** os filtros são exibidos, **Then** Ano Letivo, Mês de Referência e pills de Tipo de cobrança permanecem legíveis e operáveis.
4. **Given** uma tela de celular, **When** o gráfico é exibido, **Then** ele se ajusta à largura disponível sem gerar rolagem horizontal da página, com legenda e tooltip acessíveis.
5. **Given** uma tela de celular, **When** o card Visão global e por tipo é exibido, **Then** linhas e colunas permanecem legíveis sem rolagem horizontal da página.
6. **Given** uma tela de celular, **When** os cards Vencidas e Próximos vencimentos são exibidos, **Then** os itens se adaptam à largura e mantêm aluno, turma, tipo, valor e dias/data visíveis.
7. **Given** qualquer breakpoint, **When** o operador usa teclado, **Then** filtros, pills, ícones de informação e botões "Ver todas" são focáveis na ordem visual com foco visível.
8. **Given** qualquer breakpoint, **When** o operador usa toque, **Then** pills, ícones de informação e botões respeitam área mínima de toque adequada.

---

### Edge Cases

- **Sem permissão de Faturamento**: a aba não aparece no Dashboard nem na Configuração do Dashboard; se URL ou estado anterior apontar para a aba Financeiro, o Dashboard abre em uma aba válida, sem erro.
- **Permissão parcial**: profissional com acesso apenas a uma parte das visualizações vê a aba com o que é permitido; itens sem permissão nunca aparecem no Dashboard, mesmo marcados ativos, e ficam bloqueados com tooltip no modal.
- **Superadmin sem escola selecionada**: a aba permanece acessível na configuração, mas as visualizações de dados exibem estado vazio orientando a selecionar a unidade escolar.
- **Escola sem ano letivo ativo**: o filtro de ano não inventa seleção; a aba exibe estado vazio/orientação sem valores fictícios.
- **Ano letivo sem parcelas**: indicadores zeram, gráfico fica sem barras, cards exibem estados vazios.
- **Mês sem parcelas**: Previsto no mês e Recebido no mês zeram; meses sem parcelas ficam vazios no gráfico sem rótulo "0".
- **Previsto no mês igual a zero**: a inadimplência não é calculada; o indicador exibe "—" (não 0%) com tooltip explicando que não há previsto no mês para servir de base.
- **Inadimplência entre 0% e 100%**: o numerador é o Vencido do mês de referência (pendentes vencidas com vencimento no mês), subconjunto do Previsto no mês, portanto o percentual nunca ultrapassa 100%; o KPI Vencido continua acumulando todo o vencido do ano letivo.
- **Mês de referência futuro**: Previsto pode ter valores futuros, Recebido fica zerado enquanto não houver pagamento no mês e o card Vencidas fica vazio se o mês não tiver parcelas já vencidas.
- **Baixa retroativa**: parcela vencida em mês anterior e paga no mês de referência entra em Recebido no mês do pagamento real e não compõe mais Vencido/Em aberto após o pagamento.
- **Parcela paga com vencimento no mês de referência**: compõe Previsto no mês (previsto inclui pagas) e Recebido no mês apenas se o pagamento ocorreu no mês de referência.
- **Parcela cancelada ou isenta**: fora de todos os indicadores, do gráfico, do card Visão global e dos cards operacionais.
- **Parcela de AEE e Complementares sem etapa letiva**: segue as mesmas regras das curriculares e é classificada como AEE e Complementares pelo plano criado por matrícula.
- **Aluno com mais de uma matrícula/plano**: cada parcela é identificada pelo aluno e pela turma do plano correspondente; parcelas de planos diferentes não são mescladas em um único item.
- **Mais de 5 vencidas**: apenas as 5 com maior atraso aparecem; as demais ficam disponíveis em Cobranças via "Ver todas".
- **Vencimento exatamente hoje**: não é vencida (vencimento anterior à data atual é passado); é considerada "A vencer"/em aberto e aparece em Próximos vencimentos.
- **Vencimento no limite da janela de 7 dias**: incluído em Próximos vencimentos (janela inclusiva da data atual até data atual + 6 dias corridos); vencimento em data atual + 7 dias já não entra.
- **Virada de mês na janela de 7 dias**: o card Próximos vencimentos considera os próximos 7 dias corridos independentemente de mudar de mês ou de ano.
- **Falha ao carregar dados financeiros**: a aba exibe estado de erro com orientação de tentar novamente, sem valores parciais ou zerados enganosos.
- **Alteração de filtros durante carregamento**: somente o resultado do filtro mais recente é exibido, evitando respostas fora de ordem.
- **Configuração salva com visualização desativada**: alterar filtros não reexibe a visualização desativada.
- **Aba Financeiro adicionada como nova aba**: aparece automaticamente na Configuração do Dashboard com suas visualizações ativas por padrão, respeitadas as permissões.

## Requirements *(mandatory)*

### Functional Requirements

#### Visibilidade, permissões e configuração

- **FR-001**: A aba Financeiro MUST aparecer no Dashboard somente para profissionais com permissão de visualização em pelo menos um recurso de Faturamento aplicável às visualizações da aba.
- **FR-002**: A decisão de visibilidade MUST ser baseada em permissões do perfil em recursos de Faturamento, e MUST NOT depender de nome de perfil ou função fixa (como "secretaria").
- **FR-003**: Profissionais sem permissão de Faturamento aplicável MUST NOT ver a aba Financeiro no Dashboard nem na Configuração do Dashboard.
- **FR-004**: Cada visualização da aba Financeiro MUST declarar a permissão de perfil necessária e MUST ser exibida apenas se o profissional possuir essa permissão e a visualização estiver ativa na sua configuração individual.
- **FR-005**: O sistema MUST validar a permissão no servidor, não apenas na interface.
- **FR-006**: A permissão do perfil MUST prevalecer sobre a preferência: visualização sem permissão MUST NOT ser exibida mesmo que esteja ativa.
- **FR-007**: A aba Financeiro MUST aparecer na Configuração do Dashboard para profissionais autorizados, com uma pill Ativo/Inativo para cada visualização da aba.
- **FR-008**: As visualizações da aba Financeiro MUST seguir o mesmo mecanismo de configuração individual por profissional do Dashboard: pendências preservadas entre abas do modal, Salvar persiste tudo junto, Cancelar descarta, nunca configurado = tudo ativo e novas visualizações ativas por padrão.
- **FR-009**: Visualizações sem permissão no perfil MUST aparecer bloqueadas no modal, sem possibilidade de alteração, com tooltip informando a permissão necessária em linguagem de domínio.
- **FR-010**: Desativar uma visualização MUST apenas ocultá-la da aba Financeiro; os dados financeiros MUST NOT ser apagados ou alterados.
- **FR-011**: A configuração MUST ser individual e MUST NOT afetar outros profissionais, persistindo entre acessos e recargas.
- **FR-012**: O superadmin MUST visualizar todas as visualizações da aba Financeiro, respeitada sua configuração individual.
- **FR-013**: A feature MUST reutilizar os recursos de permissão existentes do Faturamento e MUST NOT criar novos recursos de permissão.
- **FR-014**: Se o estado/URL apontar para a aba Financeiro sem permissão ou após remoção de acesso, o Dashboard MUST carregar em uma aba válida, sem erro.

##### Mapeamento de permissões por visualização

Todas as permissões referem-se à ação **visualizar** em recursos existentes do módulo Faturamento.

| Aba | Visualização | Permissão necessária |
|-----|--------------|----------------------|
| Financeiro | Previsto no mês | Faturamento — Visão Geral (`faturamento.visao-geral`) |
| Financeiro | Recebido no mês | Faturamento — Visão Geral (`faturamento.visao-geral`) |
| Financeiro | Em aberto | Faturamento — Visão Geral (`faturamento.visao-geral`) |
| Financeiro | Vencido | Faturamento — Visão Geral (`faturamento.visao-geral`) |
| Financeiro | Inadimplência | Faturamento — Visão Geral (`faturamento.visao-geral`) |
| Financeiro | Gráfico Previsto x Recebido por mês | Faturamento — Visão Geral (`faturamento.visao-geral`) |
| Financeiro | Card Visão global e por tipo | Faturamento — Visão Geral (`faturamento.visao-geral`) |
| Financeiro | Card Vencidas em destaque | Faturamento — Cobranças (`faturamento.cobrancas`) |
| Financeiro | Card Próximos vencimentos | Faturamento — Cobranças (`faturamento.cobrancas`) |

- **FR-015**: Se o profissional possuir apenas permissão de Cobranças, a aba Financeiro MUST exibir somente os cards operacionais permitidos; se possuir apenas Visão Geral, MUST exibir somente indicadores, gráfico e card de composição. A aba só deixa de existir quando nenhuma visualização for permitida.

#### Filtros da aba

- **FR-016**: A aba Financeiro MUST possuir os filtros Ano Letivo, Mês de Referência e Tipo de cobrança.
- **FR-017**: O filtro Ano Letivo MUST listar os anos letivos da escola selecionada e MUST iniciar pré-selecionado com o ano letivo ativo.
- **FR-018**: O filtro Mês de Referência MUST listar os meses do ano e MUST iniciar pré-selecionado com o mês atual.
- **FR-019**: O filtro Tipo de cobrança MUST ser apresentado como pills de seleção única com as opções Todas, Curricular e AEE e Complementares.
- **FR-020**: O valor padrão do filtro Tipo de cobrança MUST ser Todas, correspondendo à visão global da escola com a soma de todos os tipos.
- **FR-021**: A opção Curricular MUST considerar os planos gerados pela configuração de faturamento da escola.
- **FR-022**: A opção AEE e Complementares MUST considerar os planos criados por matrícula para vínculos de AEE e Atividades Complementares.
- **FR-023**: O filtro Tipo de cobrança MUST alterar todos os indicadores, o gráfico e os cards Vencidas em destaque e Próximos vencimentos.
- **FR-024**: O filtro Tipo de cobrança MUST NOT alterar o card Visão global e por tipo.
- **FR-025**: O filtro Mês de Referência MUST afetar Previsto no mês, Recebido no mês, Inadimplência e o card Vencidas em destaque.
- **FR-026**: A troca de filtros MUST recalcular todas as visualizações afetadas e MUST manter os demais filtros selecionados.
- **FR-027**: O filtro Ano Letivo MUST afetar todos os indicadores, o gráfico, o card Visão global e os cards operacionais.

#### Indicadores (faixa única de KPIs)

- **FR-028**: Os indicadores MUST ser exibidos em uma faixa única de KPIs, no mesmo padrão visual da Visão Geral, com colunas separadas por linhas finas e sem cards individuais.
- **FR-029**: A faixa MUST conter, nesta ordem: Previsto no mês, Recebido no mês, Em aberto, Vencido e Inadimplência.
- **FR-030**: Cada indicador MUST possuir ícone de informação com tooltip acessível por mouse, foco de teclado e toque.
- **FR-031**: O indicador Previsto no mês MUST somar as parcelas com vencimento no mês de referência, excluindo canceladas e isentas, e incluindo pagas e pendentes.
- **FR-032**: O tooltip de Previsto no mês MUST informar: "Total que deveria ser recebido com vencimento neste mês, sem contar parcelas canceladas ou isentas."
- **FR-033**: O indicador Recebido no mês MUST somar as parcelas pagas com data efetiva de pagamento no mês de referência, independentemente do mês de vencimento.
- **FR-034**: O tooltip de Recebido no mês MUST informar: "Total efetivamente pago neste mês, pela data em que o pagamento ocorreu. Baixas retroativas entram no mês do pagamento real."
- **FR-035**: O indicador Em aberto MUST somar as parcelas pendentes com vencimento igual ou posterior à data atual no ano letivo e tipo selecionados.
- **FR-036**: O tooltip de Em aberto MUST informar: "Total pendente, com vencimento ainda por vir."
- **FR-037**: O indicador Vencido MUST somar as parcelas pendentes com vencimento anterior à data atual no ano letivo e tipo selecionados.
- **FR-038**: O tooltip de Vencido MUST informar: "Total pendente com vencimento já passado."
- **FR-039**: O indicador Inadimplência MUST ser calculado como Vencido do mês de referência (parcelas pendentes com vencimento anterior à data atual e vencimento dentro do mês de referência) ÷ Previsto no mês, em percentual, resultando em valor entre 0% e 100%.
- **FR-040**: O tooltip de Inadimplência MUST informar: "Percentual do previsto do mês que está vencido e não foi pago."
- **FR-041**: Quando Previsto no mês for zero, a Inadimplência MUST NOT causar divisão inválida e MUST ser exibida como "—", com explicação de base insuficiente.
- **FR-042**: Parcelas canceladas e isentas MUST NOT entrar em nenhum indicador (Previsto, Recebido, Em aberto, Vencido ou Inadimplência).
- **FR-043**: Todos os indicadores MUST usar a mesma regra de cálculo da tela de Cobranças, sem lógica paralela.
- **FR-044**: Todos os valores monetários MUST ser exibidos em reais, com separador de milhar e duas casas decimais.
- **FR-045**: A Inadimplência MUST ser exibida em percentual com uma casa decimal e símbolo "%", dentro da faixa de 0% a 100%.

#### Gráfico Previsto x Recebido por mês

- **FR-046**: A aba MUST exibir um gráfico com uma posição por mês do ano letivo selecionado e, para cada mês com parcelas, duas barras agrupadas: Previsto e Recebido.
- **FR-047**: A série Previsto MUST ser calculada por vencimento dentro de cada mês do ano letivo, excluindo canceladas e isentas.
- **FR-048**: A série Recebido MUST ser calculada pela data efetiva de pagamento dentro de cada mês do ano letivo, excluindo canceladas e isentas.
- **FR-049**: A série Previsto MUST usar cor neutra cinza-azulada e a série Recebido MUST usar a cor de destaque do sistema, com contraste adequado em Light Mode e Dark Mode.
- **FR-050**: O gráfico MUST ter legenda visível identificando Previsto e Recebido.
- **FR-051**: O gráfico MUST possuir ícone de informação com tooltip explicando o que ele mostra, o recorte temporal e o que é excluído.
- **FR-052**: Meses sem parcelas previstas e recebidas MUST aparecer vazios, sem barra e sem rótulo "0"; séries sem valor em um mês com movimentação também MUST NOT exibir rótulo "0".
- **FR-053**: O gráfico MUST respeitar os filtros Ano Letivo, Mês de Referência (destaque de leitura, sem alterar os 12 meses) e Tipo de cobrança.
- **FR-054**: O gráfico MUST adaptar rótulos e área de desenho ao espaço disponível, sem gerar rolagem horizontal e com tooltip acessível por teclado e toque.

#### Card Visão global e por tipo

- **FR-055**: A aba MUST exibir o card "Visão global e por tipo" com as linhas Curricular, AEE e Complementares e Total.
- **FR-056**: O card MUST possuir as colunas Previsto no mês, Recebido no mês e Vencido.
- **FR-057**: Cada linha de tipo MUST ser calculada com as mesmas regras dos indicadores homônimos, restrita ao tipo correspondente.
- **FR-058**: A linha Total MUST ser, em cada coluna, a soma das linhas Curricular e AEE e Complementares.
- **FR-059**: O card MUST mostrar sempre as duas linhas de tipo e a linha Total, independentemente do filtro Tipo de cobrança selecionado.
- **FR-060**: O card MUST sempre refletir a visão global da escola (todos os tipos) para o ano letivo e mês de referência selecionados.
- **FR-061**: A linha Total MUST receber destaque visual (peso, contraste ou fundo) em relação às linhas de tipo.
- **FR-062**: Parcelas canceladas e isentas MUST NOT entrar em nenhuma linha ou coluna do card.
- **FR-063**: O card MUST possuir legenda/tooltip explicando que a visão global ignora o filtro de tipo e como Total é formado.
- **FR-064**: O card MUST permanecer legível em todos os breakpoints, sem rolagem horizontal da página.

#### Card Vencidas em destaque

- **FR-065**: A aba MUST exibir o card "Vencidas em destaque" com até 5 parcelas vencidas, considerando o ano letivo, o mês de referência e o tipo de cobrança selecionados.
- **FR-066**: Uma parcela vencida é uma parcela pendente com vencimento anterior à data atual.
- **FR-067**: As parcelas MUST ser ordenadas pelo maior tempo de atraso (data de vencimento mais antiga primeiro).
- **FR-068**: Cada item MUST exibir aluno, turma, tipo de cobrança, valor em reais e dias de atraso.
- **FR-069**: Os dias de atraso MUST ser calculados como a diferença em dias entre a data atual e a data de vencimento.
- **FR-070**: O card MUST NOT exibir CPF, dados de saúde ou qualquer dado restrito, exibindo somente os campos previstos.
- **FR-071**: Parcelas pagas, canceladas ou isentas MUST NOT aparecer no card.
- **FR-072**: O card MUST possuir o botão "Ver todas", exibido quando houver parcelas vencidas no recorte.
- **FR-073**: O botão "Ver todas" MUST abrir a tela de Cobranças com a situação "Vencidas" e o tipo de cobrança selecionado na aba já aplicados, refletidos nos filtros visíveis.
- **FR-074**: Quando não houver parcelas vencidas no recorte, o card MUST exibir estado vazio informativo, sem sugerir erro.
- **FR-075**: O card MUST possuir tooltip explicando o recorte (vencidas, ordenação por atraso e limite de 5).
- **FR-076**: Valores no card MUST seguir a formatação monetária em reais com separador de milhar e duas casas decimais.

#### Card Próximos vencimentos

- **FR-077**: A aba MUST exibir o card "Próximos vencimentos" com as parcelas pendentes com vencimento entre a data atual e a data atual + 6 dias corridos (inclusive nos dois extremos, totalizando 7 datas com hoje), no ano letivo e tipo selecionados.
- **FR-078**: As parcelas MUST ser ordenadas pela data de vencimento, da mais próxima para a mais distante.
- **FR-079**: Cada item MUST exibir data de vencimento, aluno, turma, tipo de cobrança e valor em reais.
- **FR-080**: Parcelas pagas, canceladas, isentas ou com vencimento anterior à data atual MUST NOT aparecer no card.
- **FR-081**: O card MUST NOT exibir CPF, dados de saúde ou qualquer dado restrito.
- **FR-082**: O card MUST possuir o botão "Ver todas", exibido quando houver parcelas no período.
- **FR-083**: O botão "Ver todas" MUST abrir a tela de Cobranças com a situação "A vencer" e o tipo de cobrança selecionado na aba já aplicados, refletidos nos filtros visíveis.
- **FR-084**: Quando não houver parcelas vencendo nos próximos 7 dias, o card MUST exibir estado vazio informativo e orientar o próximo passo.
- **FR-085**: O card MUST possuir tooltip explicando a janela de 7 dias e o que entra na lista.
- **FR-086**: Valores no card MUST seguir a formatação monetária em reais com separador de milhar e duas casas decimais.

#### Consistência com Cobranças e regras gerais de cálculo

- **FR-087**: Todos os cálculos da aba Financeiro MUST derivar da mesma fonte/regra de cálculo da tela de Cobranças, sem implementação paralela de totais.
- **FR-088**: Para o mesmo ano letivo, período, situação e tipo de cobrança, os valores da aba Financeiro MUST coincidir com os totais da tela de Cobranças.
- **FR-089**: A tela de Cobranças MUST oferecer o filtro de tipo de cobrança com as opções Todas, Curricular e AEE e Complementares.
- **FR-090**: A tela de Cobranças MUST oferecer a situação "A vencer", correspondente a parcelas pendentes com vencimento igual ou posterior à data atual.
- **FR-091**: A tela de Cobranças MUST manter as situações existentes, incluindo "Vencidas".
- **FR-092**: Cobranças MUST aceitar e refletir nos controles visíveis os filtros recebidos via navegação da aba Financeiro (situação e tipo de cobrança).
- **FR-093**: Parcelas de planos de AEE e Complementares MUST seguir exatamente as mesmas regras de cálculo, exclusões e formatação das parcelas curriculares.
- **FR-094**: Parcelas canceladas e isentas MUST ficar fora de todos os cálculos da aba Financeiro e de todos os totais comparados em Cobranças.
- **FR-095**: A classificação de tipo de cobrança MUST ser consistente entre a aba Financeiro e a tela de Cobranças.

#### Responsividade, acessibilidade e Design System

- **FR-096**: A aba Financeiro MUST ser utilizável de telas de 360 px a telas maiores, sem rolagem horizontal da página.
- **FR-097**: A faixa de KPIs, o gráfico, o card Visão global e os cards operacionais MUST se reorganizar conforme o espaço disponível, sem perda de informação essencial.
- **FR-098**: Tooltips, pills de tipo, filtros e botões "Ver todas" MUST ser acessíveis por teclado e toque, com foco visível e área de toque adequada.
- **FR-099**: Estados de carregamento, erro, vazio e ausência de permissão MUST usar os componentes e padrões oficiais do Design System, com mensagens que orientem o próximo passo.
- **FR-100**: A aba MUST utilizar exclusivamente Design Tokens oficiais, funcionar em Light Mode e Dark Mode e não introduzir padrões visuais novos fora da exceção de duas cores no gráfico comparativo.
- **FR-101**: A exceção de cor única da aba Acadêmico MUST NOT ser aplicada ao gráfico Previsto x Recebido; as duas séries do gráfico financeiro MUST ter cores distintas e legenda.

### Key Entities *(include if data involved)*

- **Aba Financeiro**: aba do Dashboard dedicada ao monitoramento do faturamento, com definição única de suas visualizações e permissões, compartilhada entre o Dashboard e a Configuração do Dashboard.
- **Visualização financeira**: item configurável da aba (cada indicador, o gráfico, o card de composição e os dois cards operacionais), com permissão necessária, estado ativo padrão e preferência individual do profissional.
- **Plano de cobrança**: vínculo de cobrança de uma matrícula no ano letivo. Classifica-se como Curricular quando gerado pela configuração de faturamento da escola e como AEE e Complementares quando criado por matrícula para vínculo de AEE ou Atividade Complementar.
- **Parcela/Mensalidade**: cobrança individual de um plano, com competência, vencimento, valor, situação (pendente, paga, cancelada ou isenta) e data efetiva de pagamento. É a unidade de cálculo de todos os indicadores e cards.
- **Tipo de cobrança**: classificação agregada da parcela em Curricular ou AEE e Complementares, com opção de filtro Todas para a visão global da escola.
- **Mês de referência**: mês do ano selecionado que define Previsto no mês, Recebido no mês, base da Inadimplência e recorte do card Vencidas em destaque.
- **Aluno e Turma da parcela**: identificação do aluno e da turma do plano correspondente, usada nos cards operacionais sem dados pessoais restritos.
- **Preferência de visualização do Dashboard**: escolha individual do profissional (ativa/inativa) por visualização, persistida e reaplicada em acessos futuros.
- **Filtros de Cobranças**: situação (incluindo Vencidas e A vencer) e tipo de cobrança que permitem à tela de Cobranças reproduzir o mesmo recorte iniciado no Dashboard.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% dos profissionais sem permissão de Faturamento deixam de ver a aba Financeiro no Dashboard e na Configuração do Dashboard; 100% dos autorizados a veem.
- **SC-002**: 100% das visualizações sem permissão no perfil permanecem ocultas no Dashboard e bloqueadas com tooltip no modal, mesmo quando marcadas como ativas.
- **SC-003**: 100% das visualizações da aba Financeiro possuem pill Ativo/Inativo no modal e respeitam a configuração individual persistida.
- **SC-004**: Na abertura da aba, 100% dos filtros iniciam nos padrões definidos: ano letivo ativo, mês atual e tipo Todas.
- **SC-005**: 100% dos cinco indicadores exibem tooltip com o texto aprovado e são acessíveis por mouse, teclado e toque.
- **SC-006**: Para o mesmo filtro e período, 100% dos valores de Previsto no mês, Recebido no mês, Em aberto, Vencido e Inadimplência coincidem com os da tela de Cobranças.
- **SC-007**: 100% das parcelas pagas com baixa retroativa são contabilizadas em Recebido no mês do pagamento efetivo, e não no mês de vencimento.
- **SC-008**: 0 parcelas canceladas ou isentas influenciam qualquer indicador, série, linha ou item de card da aba Financeiro.
- **SC-009**: O gráfico exibe 100% dos meses do ano letivo, duas séries com cores distintas e legenda visível, e 0 meses sem parcelas exibem rótulo "0".
- **SC-010**: O card Visão global exibe Curricular, AEE e Complementares e Total em 100% das seleções de filtro de tipo, com Total igual à soma das duas linhas em todas as colunas.
- **SC-011**: O card Vencidas exibe no máximo 5 itens, ordenados do maior para o menor atraso, e "Ver todas" abre Cobranças com situação Vencidas e tipo selecionado aplicados em 100% dos casos.
- **SC-012**: O card Próximos vencimentos exibe somente parcelas pendentes vencendo entre hoje e os próximos 7 dias, ordenadas por data, e "Ver todas" abre Cobranças com situação A vencer e tipo selecionado aplicados em 100% dos casos.
- **SC-013**: 0 itens da aba Financeiro exibem CPF, dados de saúde ou dados restritos.
- **SC-014**: 100% dos valores monetários da aba são exibidos em reais com separador de milhar e duas casas decimais.
- **SC-015**: Nenhuma tela da aba Financeiro apresenta rolagem horizontal em 360 px, 768 px, 1366 px e 1920 px.
- **SC-016**: Em até 1 minuto, um profissional familiarizado consegue trocar o tipo de cobrança, interpretar os indicadores e abrir Cobranças filtrada a partir dos cards operacionais.
- **SC-017**: Em 100% dos casos, a Inadimplência usa o Vencido do mês de referência sobre o Previsto no mês e permanece entre 0% e 100%, alinhada ao tooltip.

## Assumptions

- **Mês de referência e Vencido**: Vencido, Em aberto e as demais regras do ano seguem a definição literal do enunciado (todo o ano letivo selecionado), enquanto Previsto no mês, Recebido no mês e Inadimplência usam o mês de referência. A Inadimplência usa como numerador o Vencido do mês de referência (pendentes vencidas com vencimento dentro do mês), e não o Vencido acumulado do ano, resultando sempre entre 0% e 100%. O card Vencidas em destaque é recortado pelo mês de referência (vencimento no mês), conforme o enunciado afirma que o mês afeta "os indicadores de mês e o card de vencidas".
- **Inadimplência sem base**: quando Previsto no mês é zero, o indicador exibe "—" em vez de 0% ou erro, com tooltip explicando a ausência de base de cálculo.
- **Linhas do card Visão global**: a expressão "Curricular, AEE e Complementares, e Total" foi interpretada como três linhas — Curricular, AEE e Complementares (agrupando AEE e Atividades Complementares em uma única linha, como no filtro) e Total —, pois o enunciado afirma que a linha Total é a soma "das outras duas". A referência a "coluna Total em destaque" foi interpretada como destaque da linha Total, pois as colunas definidas são Previsto no mês, Recebido no mês e Vencido.
- **Classificação do tipo de cobrança**: Curricular corresponde aos planos gerados pela configuração de faturamento da escola; AEE e Complementares corresponde aos planos criados por matrícula para vínculos de AEE e Atividades Complementares. A classificação é a mesma em qualquer tela que filtre por tipo de cobrança.
- **Janela de próximos vencimentos**: considera vencimento entre a data atual e a data atual + 6 dias corridos, inclusive nos dois extremos, totalizando 7 datas contando hoje. Parcelas com vencimento hoje entram no card e não são consideradas vencidas.
- **Dia do vencimento**: uma parcela pendente cujo vencimento é exatamente a data atual não é vencida; é "a vencer"/em aberto.
- **Recebido no mês**: considera apenas parcelas de planos do ano letivo selecionado cuja data efetiva de pagamento cai no mês de referência, independentemente do mês de vencimento ou competência. Parcelas pagas em outro ano/mês não entram no Recebido do mês de referência.
- **Ano letivo e mês**: o filtro de ano lista os anos letivos da escola; o mês de referência é sempre um mês do ano (1 a 12) e a seleção do mês é preservada ao trocar o ano letivo. Sem ano letivo ativo, o filtro não seleciona ano fictício e a aba informa a ausência.
- **Superadmin**: sem escola selecionada, a aba exibe estado vazio orientando a seleção da unidade; a configuração individual continua disponível.
- **Permissões**: são reutilizados os recursos existentes de Faturamento (`faturamento.visao-geral` e `faturamento.cobrancas`). O recurso de configuração de faturamento não concede, por si só, visualização de indicadores financeiros. Nenhum novo recurso é criado.
- **Modal de configuração**: usuários sem qualquer visualização financeira permitida não veem a aba Financeiro no modal; usuários com permissão parcial veem a aba com os itens não permitidos bloqueados por tooltip, seguindo o padrão de permissões do Dashboard.
- **Cobranças**: para cumprir os atalhos e a paridade de números, a tela de Cobranças passa a ter o filtro Tipo de cobrança (Todas, Curricular, AEE e Complementares) e a situação "A vencer" (pendentes com vencimento hoje ou no futuro), além de manter "Vencidas". A navegação da aba Financeiro abre Cobranças com situação e tipo aplicados e visíveis nos filtros.
- **Escopo do "Ver todas"**: em Vencidas, "Ver todas" abre Cobranças com situação Vencidas e tipo selecionado, mostrando todas as vencidas daquele tipo no ano letivo, não apenas as 5 do card. Em Próximos vencimentos, "Ver todas" abre Cobranças com situação A vencer e tipo selecionado, mostrando todas as parcelas a vencer daquele tipo, não apenas a janela de 7 dias.
- **Formatação**: valores monetários em Real (R$) com separador de milhar brasileiro e duas casas decimais; percentual com uma casa decimal e símbolo "%". Dias de atraso são exibidos como número inteiro de dias.
- **Design System e Dark Mode**: a implementação reutiliza os componentes oficiais do Dashboard, tooltips, pills, estados vazios, tabelas e gráficos; a única exceção visual é o uso de duas cores no gráfico comparativo Previsto x Recebido, com legenda, justificada pela natureza comparativa.
- **Configuração e dados**: a configuração individual é a mesma do Dashboard (Item de Configuração), e desativar visualizações não exclui nem altera dados financeiros.

## Dependencies

- Dashboard existente, com sistema de abas, cabeçalho, faixa de KPIs, tooltips, componentes oficiais e modal de Configuração do Dashboard por profissional.
- Modelo de perfis e permissões por recurso (`modulo.recurso`) existente, especificamente os recursos do módulo Faturamento.
- Módulo de Faturamento existente: configurações, planos de cobrança, mensalidades, situations (pendente, paga, cancelada, isenta), data efetiva de pagamento e regras de cálculo da tela de Cobranças.
- Tela de Cobranças existente e sua listagem de parcelas, a ser estendida com filtro de tipo de cobrança e situação "A vencer", além de aceitar filtros iniciais via navegação.
- Classificação de matrículas/turmas em Curricular, AEE e Complementar existente.
- Contexto de escola e ano letivo ativos no Dashboard; contexto de superadmin com seleção de unidade escolar.
- Componentes oficiais do Design System (PageSection, cards, KPIs, tooltips, pills, gráficos, estados vazios e loading) e tokens de cor para Light e Dark Mode.

## Out of Scope

- Alterações nas regras de geração de planos, baixa, isenção ou cancelamento de mensalidades.
- Novos relatórios financeiros, exportações, gráficos ou indicadores além dos especificados.
- Integração com meios de pagamento, provedores externos, emissão de boletos ou notas fiscais.
- Alteração da estrutura de dados acadêmicos, matrículas ou permissões.
- Novos recursos de permissão ou perfis fixos por nome de função.
- Mudanças no Portal do Responsável ou em telas fora do Dashboard e dos ajustes de filtro/navegação em Cobranças descritos nesta spec.
- Notificações, e-mails ou alertas externos de vencimento.
