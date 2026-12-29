# Feature Specification: Auditoria de Desempenho e Requisições

**Feature Branch**: `061-auditoria-desempenho-sistema`

**Created**: 2026-12-29

**Status**: Draft

**Input**: User description: "Auditar e otimizar o desempenho de carregamento e as requisições de dados em todas as telas, abas e modais do sistema, reduzindo Server Actions redundantes/sequenciais e lentidão perceptível, preservando as regras de negócio e a responsividade."

## Contexto

Hoje algumas telas, abas e modais do sistema fazem várias atualizações de dados separadas para montar uma mesma visão — por exemplo, cada bloco de uma tela busca seus próprios dados de forma independente e em sequência, o que multiplica o tempo de espera e repete consultas do mesmo contexto. Em outros casos, dados já carregados são buscados de novo ao trocar de aba, retornar a uma tela ou abrir um modal, mesmo quando nada mudou.

Esta feature estabelece uma auditoria completa de todas as telas, abas e modais (sistema interno e Portal do Responsável) e a otimização dos fluxos identificados como lentos ou com solicitações redundantes, sem alterar regras de negócio, permissões, isolamento entre escolas, auditoria, layout ou responsividade.

## Escopo

**Dentro do escopo**
- Todas as telas, abas, drawers, diálogos e modais do sistema interno acessíveis a superadmin e usuários de escola.
- Todas as telas do Portal do Responsável (Início, Boletim, Documentos, Financeiro, Frequência, Horários, Comunicados, Ocorrências e seleção de aluno).
- Carregamento inicial, filtros, buscas, paginação, ordenação, troca de abas, retorno a abas visitadas, abertura/fechamento de modais e ações de salvar/editar/excluir.
- Medição antes/depois por tela e por jornada, com registro de solicitações de dados, tempo até o conteúdo útil e erros observados.

**Fora do escopo**
- Novas funcionalidades, mudanças de regra de negócio, alterações de permissões ou de escopo multi-escola.
- Redesenho visual, novas telas, novos componentes ou mudanças no Design System.
- Latência de serviços externos (ex.: provedor de pagamentos e feriados) — quando existirem, essas chamadas não podem bloquear a exibição do restante da tela.
- Alteração da cadência dos mecanismos de sessão única (verificação de presença e renovação de sessão) definidos na spec 058.
- Geração/conversão de PDF no navegador (peso de processamento local), exceto o carregamento dos dados que alimentam os documentos e relatórios.

## Product Experience Principles Applied *(mandatory)*

### Applied Principles

- **PE-205** — Informações secundárias e dados exibidos apenas em modais, drawers ou expansões são carregados sob demanda, sem antecipar consultas que o usuário não solicitou.
- **PE-404** — Operações em andamento comunicam seu estado: cada bloco indica carregamento sem bloquear a tela inteira, e indicadores desnecessários não são exibidos para operações instantâneas.
- **PE-405** — Falhas de carregamento são recuperáveis no próprio bloco afetado (tentar novamente) sem perder filtros, seleção ou recarregar toda a aplicação.
- **PE-502** — Resultado vazio continua distinto de "carregando" e de falha, inclusive durante atualizações de filtros.
- **PE-601** — A mesma tarefa permanece possível em qualquer dispositivo após as otimizações; nenhuma tela perde funcionalidade no mobile.
- **PE-602** — A interface continua se adaptando ao espaço disponível sem rolagem lateral involuntária, cortes ou sobreposição de informações em 360px e em telas grandes.
- **PE-604** — A prioridade das informações entre breakpoints é preservada: o conteúdo essencial aparece primeiro em qualquer largura de tela.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Telas de uso diário carregam com uma única atualização por contexto (Priority: P1)

Um profissional autorizado abre uma tela de uso diário — Dashboard, Painel do Aluno, Diário de Classe, Matrículas, Faturamento, Documentos/Relatórios ou Gestão de Usuários — e vê os blocos principais preenchidos de forma conjunta, sem esperar uma sequência de atualizações separadas para cada card ou seção.

**Why this priority**: Concentra as telas mais usadas no dia a dia da escola; a lentidão em cascata é o que mais gera percepção de sistema travado e retrabalho.

**Independent Test**: Abrir cada tela crítica com os dados de teste, registrar a quantidade de solicitações de dados e o tempo até o conteúdo útil, e confirmar que os blocos são preenchidos em conjunto (ou em paralelo quando independentes), sem repetição do mesmo dado.

**Acceptance Scenarios**:

1. **Given** o usuário autorizado abre uma tela de uso diário, **When** o carregamento inicia, **Then** os blocos que compartilham o mesmo contexto são preenchidos por uma única atualização consolidada de dados, sem uma solicitação separada por card/seção.
2. **Given** a tela depende de dois contextos independentes (ex.: dados cadastrais e dados financeiros), **When** a tela abre, **Then** os dois contextos são buscados simultaneamente e exibidos conforme ficam prontos, sem esperar um pelo outro em cascata.
3. **Given** a tela já está carregada, **When** o usuário altera filtro, busca ou página, **Then** apenas os dados afetados são atualizados, preservando os demais blocos e a posição/estado da tela.
4. **Given** uma consulta falha, **When** a tela termina de carregar, **Then** os blocos não afetados continuam visíveis e o bloco com falha oferece nova tentativa sem recarregar os demais.

---

### User Story 2 - Abas, retornos e modais não repetem requisições nem perdem estado (Priority: P1)

O usuário alterna entre abas internas, volta para uma aba já visitada, fecha e reabre um modal ou expande um detalhe. O conteúdo já conhecido permanece como estava e nenhuma nova busca é disparada sem necessidade.

**Why this priority**: Evita a sensação de "recarregamento" ao navegar e elimina requisições repetidas que não mudam o resultado.

**Independent Test**: Abrir uma tela com abas, alternar entre elas, voltar à primeira e reabrir um modal sem alterar dados; verificar que não há novas solicitações de dados e que filtros, rolagem e paginação foram preservados.

**Acceptance Scenarios**:

1. **Given** o usuário abriu uma aba e depois navegou para outra, **When** retorna à aba anterior, **Then** o conteúdo permanece como estava (filtros, rolagem, paginação) e nenhuma nova solicitação de dados é feita sem motivo definido.
2. **Given** o usuário fecha e reabre um modal/drawer sem que os dados de origem tenham mudado, **When** o modal reabre, **Then** os dados já conhecidos são reaproveitados e não há nova busca desnecessária.
3. **Given** o usuário alterna rapidamente entre filtros, buscas ou abas, **When** respostas antigas chegam depois da seleção atual, **Then** apenas o resultado da seleção atual é exibido, sem sobrescrever o estado mais recente.
4. **Given** a sessão expirou ou a permissão foi revogada, **When** o usuário tenta interagir com dados previamente carregados, **Then** o sistema continua bloqueando o acesso e conduz ao fluxo de autenticação/permissão, sem reaproveitar dados não autorizados.

---

### User Story 3 - Portal do Responsável ágil e sem carregamentos redundantes (Priority: P1)

Um responsável acessa o Portal do Responsável e navega entre Início, Boletim, Documentos, Financeiro, Frequência, Horários, Comunicados e Ocorrências. Cada tela carrega apenas os dados necessários para aquela finalidade, sem repetir consultas de módulos já carregados e respeitando os módulos ocultos pela escola.

**Why this priority**: O Portal é a interface externa de maior visibilidade para as famílias; lentidão e recarregamentos afetam diretamente a percepção do serviço.

**Independent Test**: Com um aluno vinculado, percorrer todas as telas do Portal e registrar, por tela, quais dados são solicitados e se há repetição ao navegar entre módulos; confirmar também o bloqueio de módulos ocultos sem carregamento de dados.

**Acceptance Scenarios**:

1. **Given** o responsável acessa o Início do Portal, **When** a tela carrega, **Then** o resumo é exibido sem múltiplas atualizações redundantes dos mesmos módulos.
2. **Given** o responsável navega entre as telas do Portal, **When** abre cada módulo, **Then** apenas os dados daquela finalidade são carregados e telas já visitadas não refazem suas consultas ao retornar.
3. **Given** um módulo está oculto na visibilidade da escola, **When** o responsável tenta acessá-lo, **Then** o bloqueio permanece e nenhum dado desse módulo é carregado.
4. **Given** o responsável seleciona outro aluno vinculado, **When** a seleção muda, **Then** os dados do aluno anterior são descartados e os do novo aluno são carregados uma única vez por tela.

---

### User Story 4 - Módulos de gestão e cadastros sem lentidão (Priority: P2)

Um usuário de escola ou superadmin percorre os módulos de cadastro e gestão — Escolas/Censo, Turmas, Quadro de Aulas, Plano de Ensino, Estrutura Acadêmica/Matrizes, Métodos, Indicadores, Rendimento, Acompanhamento de Frequências, Ocorrências, Comunicados, Perfis, Auditoria, BNCC e Configurações — e as listas, filtros, formulários e modais respondem sem atraso perceptível e sem consultas desnecessárias.

**Why this priority**: São módulos de uso recorrente na operação da escola; embora não sejam todos tão frequentes quanto as telas P1, concentram formulários e listas grandes com maior chance de consultas excessivas.

**Independent Test**: Em cada módulo, abrir a tela, digitar em buscas, aplicar filtros, paginar, abrir um modal/expansão e salvar uma alteração simples; verificar que cada interação gera apenas as solicitações necessárias e que listas grandes respeitam paginação/limites.

**Acceptance Scenarios**:

1. **Given** o usuário abre uma listagem, **When** a tela carrega, **Then** os dados essenciais aparecem primeiro e listas longas são entregues em páginas/blocos limitados ao necessário para a visualização atual.
2. **Given** o usuário digita em um campo de busca, **When** a digitação é contínua, **Then** a busca só é executada após uma pausa e ignora respostas de termos intermediários que não correspondem ao texto atual.
3. **Given** o usuário abre um modal, expansão ou detalhe, **When** o conteúdo é solicitado, **Then** os dados são carregados somente naquele momento e reutilizados enquanto o contexto não mudar.
4. **Given** o usuário troca rapidamente de filtro/ano/turma, **When** os dados são atualizados, **Then** resultados de seleções antigas não substituem a seleção atual.
5. **Given** o superadmin alterna a unidade escolar selecionada, **When** a seleção muda, **Then** os dados da escola anterior são descartados e os da nova escola são carregados uma única vez por contexto.

---

### User Story 5 - Ações e carregamentos comunicam estado sem travar nem duplicar envios (Priority: P2)

Ao salvar, editar, excluir, processar em lote ou exportar dados, o usuário vê o andamento da ação, não consegue dispará-la duas vezes por engano e, em caso de falha, consegue tentar novamente sem perder o que já preencheu.

**Why this priority**: Evita duplicidade de operações e perda de contexto, completando a experiência de desempenho percebido.

**Independent Test**: Em um formulário e em uma ação em lote, clicar repetidamente no botão principal durante o processamento e simular/receber uma falha; verificar que a ação ocorre uma única vez, o botão indica andamento e a nova tentativa preserva os dados preenchidos.

**Acceptance Scenarios**:

1. **Given** o usuário clica em uma ação que salva ou processa dados, **When** a ação está em andamento, **Then** o botão indica o estado em andamento e fica impedido de disparar a mesma ação novamente até a conclusão.
2. **Given** uma ação falha por erro de rede ou indisponibilidade, **When** o usuário é informado, **Then** a mensagem explica o problema em linguagem simples e permite tentar novamente sem recarregar a página ou limpar o formulário.
3. **Given** uma ação é concluída com sucesso, **When** o resultado é atualizado, **Then** apenas os blocos afetados são atualizados, preservando filtros, seleção e posição da tela.
4. **Given** uma operação secundária está em andamento (ex.: atualizar um card), **When** o usuário continua navegando, **Then** o restante da tela permanece utilizável e não exibe um bloqueio geral sem motivo.

---

### Edge Cases

- O que acontece quando o usuário alterna filtros/abas rapidamente e a resposta anterior chega depois da atual? Deve prevalecer a seleção mais recente, sem oscilação visual.
- O que acontece quando a sessão expira durante o carregamento de uma tela ou com dados em memória? O bloqueio deve ocorrer como hoje, sem exibir dados obtidos com sessão inválida.
- O que acontece quando a permissão do usuário muda com a tela aberta (ex.: perfil alterado)? A próxima interação deve refletir a permissão atual e não reaproveitar dados de recurso agora negado.
- O que acontece quando o usuário fecha e reabre um modal que acabou de salvar dados? Deve haver atualização coerente do que mudou, sem repetir buscas de tudo.
- O que acontece com telas vazias (aluno sem matrícula, turma sem aulas, escola sem registros)? O estado vazio deve continuar distinto de carregamento e de erro, sem solicitações em loop.
- O que acontece quando o usuário clica duas vezes em salvar/excluir/processar? A ação deve ser executada no máximo uma vez enquanto estiver em andamento.
- O que acontece em 360px, 768px, 1366px e telas grandes? Nenhuma otimização pode introduzir rolagem lateral involuntária, cortes ou perda de funcionalidade.
- O que acontece em modo ocioso (sem interação)? Não deve haver solicitações de dados periódicas; apenas os mecanismos de sessão e agenda previstos devem continuar ativos.
- O que acontece quando o superadmin troca a unidade escolar ou o responsável troca o aluno vinculado? Dados do contexto anterior não podem permanecer visíveis nem ser combinados com o novo contexto.
- O que acontece quando uma integração externa demora ou falha? O restante da tela deve permanecer disponível, com estado de erro/indisponibilidade apenas no bloco afetado.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: A auditoria MUST inventariar todas as telas, abas, drawers, diálogos e modais acessíveis em cada perfil (superadmin, usuário de escola e responsável no Portal), com seus fluxos de carregamento e interação.
- **FR-002**: Telas e abas MUST carregar os dados de um mesmo contexto em uma única atualização consolidada, em vez de uma busca independente por card, seção ou componente.
- **FR-003**: Quando uma tela depender de contextos de dados independentes, as consultas MUST ser resolvidas de forma concorrente e entregues em conjunto, sem espera sequencial desnecessária entre blocos.
- **FR-004**: MUST NOT existir solicitação duplicada do mesmo dado dentro da mesma abertura de tela/aba ou da mesma interação do usuário.
- **FR-005**: Abas e telas já visitadas MUST preservar estado (filtros, paginação, rolagem e dados carregados) e MUST NOT refazer a busca ao retornar, salvo quando uma ação do usuário ou mudança de contexto exigir atualização.
- **FR-006**: Filtros, buscas, paginação e mudanças de seleção MUST cancelar ou ignorar respostas de solicitações anteriores, garantindo que apenas a seleção atual seja exibida.
- **FR-007**: Buscas por texto MUST aguardar uma pausa na digitação antes de consultar, reduzindo solicitações intermediárias.
- **FR-008**: Modais, drawers, expansões e detalhes sob demanda MUST carregar dados somente quando abertos/solicitados e MUST reutilizar dados já conhecidos quando o contexto não mudou.
- **FR-009**: Ações de salvar, editar, excluir, aplicar lote e demais escritas MUST impedir duplo envio enquanto estiverem em andamento e, ao concluir, atualizar apenas os blocos afetados preservando o contexto da tela.
- **FR-010**: Listagens, relatórios, diários e demais telas com grande volume MUST limitar/paginar a carga de dados ao necessário para a visualização atual, sem buscar o conjunto completo quando apenas uma página é exibida.
- **FR-011**: Toda operação MUST continuar validando sessão, permissão e escopo de escola no servidor; a otimização pode consolidar validações do mesmo contexto, mas MUST NOT enfraquecer ou remover qualquer controle de segurança.
- **FR-012**: Toda otimização MUST preservar regras de negócio, cálculos, resultados, auditoria, notificações, permissões, módulos visíveis do Portal e o isolamento entre escolas.
- **FR-013**: Carregamentos MUST comunicar estado por bloco (estrutura de carregamento/indicador) sem bloquear a tela inteira, e MUST NOT exibir indicador de carregamento para operações já resolvidas de forma instantânea.
- **FR-014**: Em caso de falha de carregamento, o bloco afetado MUST oferecer nova tentativa pontual, preservando filtros, seleção e os demais blocos já carregados.
- **FR-015**: O sistema MUST NOT manter solicitações periódicas de dados em ociosidade; os mecanismos de sessão única e agenda existentes permanecem permitidos e não são tratados como requisições de dados.
- **FR-016**: As otimizações MUST cobrir o sistema interno e o Portal do Responsável, respeitando os perfis e módulos permitidos em cada um.
- **FR-017**: A experiência responsiva MUST ser preservada em todas as larguras suportadas (360px a telas grandes), sem rolagem lateral involuntária, cortes ou perda de funcionalidade, mantendo os padrões do Design System.
- **FR-018**: A entrega MUST incluir medição reproduzível antes/depois por tela e jornada, registrando quantidade de solicitações de dados, tempo até conteúdo útil, erros observados e estado de ociosidade.
- **FR-019**: Todas as telas inventariadas MUST receber classificação de prioridade com base em lentidão observada, quantidade de solicitações redundantes e frequência de uso, para orientar a ordem das correções.
- **FR-020**: Quando a causa da lentidão estiver na estrutura de dados/consultas, a correção MUST preservar a integridade dos dados existentes e seguir o processo de evolução de banco do projeto.

### Key Entities *(include if feature involves data)*

- **Tela/Fluxo**: página, aba, drawer, diálogo ou modal do sistema interno ou do Portal, com perfil de acesso, permissões aplicáveis e interações principais.
- **Medição de Desempenho**: registro reproduzível de uma tela/interação contendo cenário, quantidade de solicitações de dados, tempo até o conteúdo útil, erros e observações de ociosidade.
- **Dados de negócio existentes**: alunos, turmas, matrículas, mensalidades, ocorrências, documentos, relatórios, indicadores, usuários e demais registros do sistema; nenhuma entidade de negócio nova é criada e nenhum dado existente pode ser alterado por esta feature.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% das telas, abas, drawers e modais do sistema interno e do Portal são inventariados e medidos no baseline antes das correções.
- **SC-002**: 100% das duplicidades de solicitação de dados observadas no baseline são eliminadas (o mesmo dado não é solicitado duas vezes na mesma abertura de tela/interação).
- **SC-003**: Telas que hoje exibem conteúdo útil em mais de 2 segundos passam a exibi-lo em até 1 segundo nas mesmas condições de medição, e nenhuma tela de uso diário ultrapassa 2 segundos em condições normais.
- **SC-004**: O total de solicitações de dados nas jornadas principais (abertura das telas P1 e navegação entre abas) é reduzido em pelo menos 50% em relação ao baseline.
- **SC-005**: Retornar a uma aba/tela já visitada ou reabrir um modal sem alterações não gera novas solicitações de dados em pelo menos 90% dos fluxos verificados, com conteúdo visível em até 300ms.
- **SC-006**: Zero respostas fora de ordem sobrescrevem a seleção atual em testes de alternância rápida de filtros, busca e abas.
- **SC-007**: Zero erros técnicos não tratados no navegador e zero falhas de carregamento sem tratamento nos cenários de teste das telas revisadas.
- **SC-008**: 100% dos cenários de aceite funcionais, regras de negócio, cálculos, permissões, auditoria e isolamento entre escolas permanecem com o mesmo resultado de antes da otimização.
- **SC-009**: A experiência responsiva permanece preservada de 360px a 1366px, sem rolagem lateral involuntária nem perda de funcionalidade nas telas revisadas.
- **SC-010**: Em ociosidade não há solicitações de dados além dos mecanismos de sessão/agenda previstos.
- **SC-011**: Usuários conseguem concluir as principais tarefas do dia a dia sem esperar sequências de atualização por bloco, e nenhuma ação é enviada em duplicidade por duplo clique durante processamento.

## Assumptions

- A auditoria e a validação usam os acessos de teste disponíveis (superadmin `admin@escola.com`, unidade escolar com dados de exemplo e Portal do Responsável com aluno vinculado); se alguma tela depender de perfil específico de escola, o acesso correspondente será solicitado antes da validação.
- As medições antes/depois são feitas no mesmo ambiente local de produção, com rede e dados equivalentes, para comparação justa.
- Os mecanismos de sessão única definidos na spec 058 (verificação de presença e renovação) permanecem inalterados e não são considerados requisições de dados.
- Integrações externas (ex.: provedor de pagamentos e calendário de feriados) não fazem parte do alvo de latência; quando chamadas, devem ser isoladas para não bloquear os demais blocos da tela.
- O projeto não possui suíte automatizada; a validação combina medição real no navegador, verificação de tipos, análise estática, build de produção e QA manual dos cenários de aceite.
- Não haverá mudança de identidade visual, de padrões do Design System nem de responsividade além do necessário para manter o comportamento atual; tokens e componentes oficiais continuam sendo a referência.
- A otimização é incremental por fases e cada fase deve deixar o sistema funcional, com ganhos mensuráveis e sem regressões nas regras de negócio.
- Caso seja necessário ajustar estrutura de banco para gargalos de consulta, isso seguirá o processo de migração do projeto e não alterará dados existentes.
