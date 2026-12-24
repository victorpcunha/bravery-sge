# Feature Specification: Sessão Segura, Financeiro por Período e Expiração do Portal

**Feature Branch**: `058-sessao-segura-financeiro-portal`

**Created**: 2026-12-23

**Status**: Draft

**Input**: User description: "Endurecer a sessão do sistema interno para impedir duas guias ou dois dispositivos autenticados simultaneamente, substituindo a sessão anterior somente com confirmação e encerrando a sessão ao fechar a guia/navegador; ajustar a aba Financeiro do Dashboard para calcular os cinco KPIs pelo período de referência (mês ou ano inteiro), tornar explícito o que cada filtro afeta, exibir skeletons apenas nos blocos afetados e responder em até cerca de 500 ms nas interações comuns; e adicionar ao Portal do Responsável logout por inatividade de 60 minutos, com contador regressivo e pop-up de confirmação quando faltarem 30 minutos."

## Contexto

O sistema interno mantém a sessão no navegador mesmo depois de fechar a aba ou o navegador. Em computadores compartilhados, isso permite que outra pessoa encontre a sessão de um profissional ainda autenticada. Além disso, hoje não há impedimento para a mesma credencial permanecer ativa em duas guias ou em dois dispositivos, o que gera dúvidas sobre qual sessão está valendo.

Na aba Financeiro do Dashboard, os indicadores misturam recortes: alguns usam o mês de referência, outros o ano inteiro, enquanto a Visão global ignora o filtro de Tipo. Isso dificulta interpretar os números. As consultas também carregam grande volume de dados e encadeiam várias operações, fazendo com que a troca de escola e de filtros leve vários segundos, muito acima da meta de cerca de 500 ms.

O Portal do Responsável é independente do sistema interno e hoje permanece conectado indefinidamente enquanto a sessão do navegador for válida. Para reduzir o risco em dispositivos compartilhados sem obrigar login imediato ao fechar o navegador, o portal passará a encerrar a sessão após 60 minutos sem atividade, avisando o responsável quando faltarem 30 minutos.

Esta spec define **comportamento observável, regras de negócio e resultados esperados**. Não define implementação.

## Clarifications

### Session 2026-12-23

- Q: "Aba" na regra de sessão é a aba interna do sistema ou a guia do navegador? → A: É a **guia do navegador**. As abas internas do sistema continuam livres dentro da mesma guia.
- Q: Pode haver duas guias do sistema autenticadas no mesmo navegador? → A: **Não**. No máximo uma guia autenticada por navegador.
- Q: Pode haver a mesma credencial autenticada em dois dispositivos? → A: **Não**. No máximo uma sessão ativa por credencial.
- Q: Ao tentar entrar com uma sessão já ativa, o sistema bloqueia ou substitui a anterior? → A: **Substitui com confirmação explícita do usuário**. Se cancelar, a sessão anterior permanece e a nova tentativa não entra.
- Q: Fechar a guia ativa mantém a sessão por algum tempo? → A: **Não**. Fechar a última guia do sistema encerra a sessão; nova guia exige login. Recarregar a mesma guia mantém a sessão.
- Q: Como ficam Em aberto, Vencido e Inadimplência em relação ao mês de referência? → A: Todos os cinco KPIs seguem o **período de referência**, que pode ser um mês ou **O ano inteiro**.
- Q: Qual o tempo de inatividade do Portal do Responsável? → A: **60 minutos**.
- Q: Quando o contador e o aviso devem aparecer no portal? → A: Quando faltarem **30 minutos** para expirar. O contador fica visível até o fim e o pop-up permite **Continuar conectado** ou **Sair agora**.
- Q: O contador visual do portal deve seguir algum padrão existente? → A: Sim, o padrão do contador da topbar do sistema interno (`Sessão: XXm XXs`), mas em contagem regressiva.
- Q: A regra de sessão única vale para o Portal do Responsável? → A: **Não**. O portal permanece independente; sua nova regra é apenas o logout por inatividade.

## Product Experience Principles Applied *(mandatory)*

### Applied Principles

- **PE-102** — O propósito de cada aviso fica evidente: a confirmação de nova sessão explica que a anterior será encerrada; o pop-up do portal explica o tempo restante e o que cada ação faz.
- **PE-201** — Indicadores financeiros continuam tendo prioridade sobre gráfico e cards; o aviso de expiração do portal aparece no momento em que exige decisão, sem competir antes com a navegação normal.
- **PE-203** — O peso visual do aviso de sessão e do contador é proporcional à urgência, sem transformar toda navegação em alerta.
- **PE-204** — Os escopos de filtro são agrupados junto dos blocos afetados, e o contador/pop-up formam um conjunto único de aviso de inatividade.
- **PE-401** — A substituição de sessão ativa e a saída antecipada do portal exigem confirmação explícita e descrevem a consequência.
- **PE-402** — Sessão expirada, sessão substituída, falha ao renovar e falha ao carregar o Financeiro explicam o que aconteceu e qual é o próximo passo.
- **PE-403** — A confirmação de sessão no portal e a renovação bem-sucedida produzem feedback imediato (contador some e pop-up fecha).
- **PE-404** — Operações em andamento exibem estado de carregamento; no Financeiro, apenas os blocos afetados entram em skeleton.
- **PE-601/PE-602** — Contador, pop-up e filtros são utilizáveis em celular, tablet e desktop, sem rolagem horizontal da página.
- **PE-701/PE-703** — O operador sempre sabe qual ano letivo, período e tipo estão ativos e quais blocos reflexos cada filtro produz.
- **PE-802** — Vencidas e Próximos vencimentos continuam destacando prazos e valores que exigem ação, agora respeitando o período selecionado quando aplicável.
- **PE-901/PE-902/PE-904/PE-905** — Estados de sessão, carregamento e seleção usam texto além de cor, são operáveis por teclado e utilizam linguagem do domínio.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Uma única sessão ativa por credencial e por guia (Priority: P1)

Um profissional entra no sistema. Se já existir sessão ativa da mesma credencial em outro dispositivo — ou qualquer sessão autenticada em outra guia do mesmo navegador — o acesso não é concluído automaticamente. Depois de validar as credenciais, o usuário confirma que deseja continuar; a sessão anterior é encerrada e apenas a nova permanece. Ao fechar a guia ativa, a sessão termina; ao recarregar a mesma guia, ela continua.

**Why this priority**: É a proteção principal contra uso indevido em computador compartilhado e elimina a ambiguidade de duas sessões concorrentes.

**Independent Test**: Pode ser testado com duas guias anônimas ou dois navegadores: autenticar na primeira, tentar entrar na segunda com a mesma credencial, cancelar e confirmar a substituição, conferir o bloqueio da primeira após confirmar e a permanência da primeira após cancelar. Também pode ser testado fechando a guia ativa e reabrindo o sistema.

**Acceptance Scenarios**:

1. **Given** nenhuma sessão ativa para a credencial, **When** o usuário informa credenciais válidas, **Then** entra normalmente na guia atual.
2. **Given** uma sessão ativa em outro dispositivo para a mesma credencial, **When** o usuário informa credenciais válidas em um segundo dispositivo, **Then** o sistema exibe uma confirmação informando que a sessão existente será encerrada se continuar.
3. **Given** a confirmação do cenário anterior, **When** o usuário cancela, **Then** a nova tentativa não autentica, a sessão anterior continua ativa e inalterada.
4. **Given** a confirmação do cenário anterior, **When** o usuário confirma, **Then** a sessão anterior é encerrada, a nova passa a ser a única ativa e a guia/dispositivo anterior não consegue mais consultar nem gravar dados.
5. **Given** uma guia autenticada no navegador, **When** outra guia é aberta no mesmo navegador, **Then** ela não herda a sessão e exibe o login; após credenciais válidas e confirmação, a guia anterior é encerrada e somente a nova permanece.
6. **Given** uma guia autenticada, **When** o usuário recarrega essa mesma guia, **Then** continua autenticado e não recebe confirmação de substituição.
7. **Given** uma guia autenticada, **When** o usuário fecha essa guia, **Then** a sessão termina imediatamente e abrir novamente o sistema exige login, sem confirmação de sessão ativa.
8. **Given** o navegador é fechado e reaberto restaurando as guias anteriores, **When** a guia restaurada carrega, **Then** ela não está autenticada e exige login.
9. **Given** a sessão foi substituída em outro local, **When** a guia anterior tenta qualquer operação, **Then** a operação é recusada e a interface é bloqueada com o aviso de que a sessão foi encerrada em outro acesso.

---

### User Story 2 - KPIs financeiros coerentes com o período de referência (Priority: P1)

Um gestor escolhe ano letivo, período de referência — um mês ou O ano inteiro — e tipo de cobrança. Os cinco indicadores, o card de vencidas e a Visão global passam a refletir exatamente o período e o tipo conforme as regras exibidas, e fica explícito o que cada filtro altera.

**Why this priority**: Os números atuais misturam escopos e podem levar a decisões erradas sobre cobrança e inadimplência.

**Independent Test**: Pode ser testado com uma massa financeira conhecida (parcelas pagas no mês, pagas com atraso, pendentes futuras, vencidas no mês, vencidas em mês anterior, canceladas, isentas e com desconto), comparando os cinco KPIs e os cards em um mês e em O ano inteiro com os totais esperados e com os filtros equivalentes de Cobranças.

**Acceptance Scenarios**:

1. **Given** o filtro Período de referência, **When** o usuário abre a aba, **Then** vê os meses de janeiro a dezembro e a opção "O ano inteiro", com o mês atual pré-selecionado.
2. **Given** um mês selecionado, **When** o sistema calcula Previsto, **Then** soma as parcelas pendentes e pagas com vencimento naquele mês do ano letivo, excluindo canceladas e isentas.
3. **Given** um mês selecionado, **When** o sistema calcula Recebido, **Then** soma as parcelas pagas cuja data de pagamento está naquele mês, incluindo baixas de parcelas vencidas em meses anteriores e excluindo canceladas e isentas.
4. **Given** um mês selecionado, **When** o sistema calcula Em aberto e Vencido, **Then** Em aberto soma pendentes com vencimento dentro daquele mês e ainda não vencidas, e Vencido soma pendentes com vencimento dentro daquele mês já passado.
5. **Given** um mês selecionado, **When** o sistema calcula Inadimplência, **Then** exibe Vencido do período ÷ Previsto do período, entre 0% e 100%, ou "—" quando Previsto for zero.
6. **Given** "O ano inteiro" selecionado, **When** o sistema calcula os indicadores, **Then** considera o período de 1º de janeiro a 31 de dezembro do ano civil do ano letivo e os rótulos passam a indicar "no ano".
7. **Given** um tipo de cobrança selecionado, **When** o usuário compara os resultados, **Then** os cinco KPIs, o gráfico, Vencidas em destaque e Próximos vencimentos usam apenas aquele tipo.
8. **Given** a Visão global e por tipo, **When** o usuário troca o tipo de cobrança, **Then** o card permanece global (Curricular + AEE e Complementares + Total), com Previsto, Recebido e Vencido calculados no período selecionado.
9. **Given** o gráfico Previsto x Recebido, **When** o usuário muda o período de um mês para outro ou para O ano inteiro, **Then** o gráfico continua exibindo os 12 meses do ano letivo e apenas o destaque do mês selecionado muda; quando O ano inteiro está ativo, não há destaque de mês.
10. **Given** Vencidas em destaque, **When** o período é um mês, **Then** lista até 5 parcelas vencidas com vencimento naquele mês; quando é O ano inteiro, lista até 5 parcelas vencidas com vencimento em qualquer mês do ano, sempre priorizando as mais atrasadas e respeitando o tipo.
11. **Given** Próximos vencimentos, **When** o usuário altera o período de referência, **Then** o card não muda, pois continua mostrando pendentes entre hoje e os próximos 6 dias, filtradas por ano letivo e tipo.
12. **Given** parcelas canceladas, isentas ou com desconto, **When** qualquer indicador é calculado, **Then** canceladas e isentas não entram em nenhum cálculo e as parcelas com desconto usam o valor final.
13. **Given** o usuário está na aba Financeiro, **When** consulta os filtros e os cards, **Then** consegue identificar explicitamente que: Período afeta os cinco KPIs, Vencidas, Visão global e destaque do gráfico; Tipo afeta KPIs, gráfico, Vencidas e Próximos, mas não Visão global nem Pendência; Próximos e Pendência não dependem do período.

---

### User Story 3 - Financeiro rápido, sem recargas desnecessárias e com skeleton granular (Priority: P2)

Ao trocar a escola ou os filtros do Financeiro, o usuário recebe os dados atualizados em cerca de meio segundo nas condições normais. Somente os blocos realmente afetados pelo filtro entram em skeleton; os demais permanecem legíveis, sem piscar nem perder o conteúdo.

**Why this priority**: A demora atual de vários segundos e o carregamento de dados de abas não visíveis tornam a consulta lenta e dificultam perceber qual filtro está sendo aplicado.

**Independent Test**: Pode ser testado em ambiente de produção/homologação com massa representativa, medindo no navegador o tempo entre a ação e os dados atualizados para troca de escola, abertura da aba Financeiro e mudança de período/tipo, além de observar visualmente quais blocos entram em skeleton em cada troca.

**Acceptance Scenarios**:

1. **Given** o usuário está no Dashboard em uma aba que não é Financeiro, **When** troca a escola, **Then** somente os dados necessários à aba visível são atualizados; a aba Financeiro não é carregada antecipadamente.
2. **Given** o usuário abre a aba Financeiro, **When** os dados chegam, **Then** a aba não dispara uma segunda consulta automática apenas para confirmar o ano letivo resolvido pelo sistema.
3. **Given** o usuário troca o ano letivo, **When** a consulta é iniciada, **Then** todos os blocos dependentes entram em skeleton uma única vez e são atualizados sem exibir, ao final, valores de uma consulta anterior.
4. **Given** o usuário troca o período de referência, **When** a consulta é iniciada, **Then** os cinco KPIs, Vencidas em destaque e Visão global entram em skeleton; gráfico, Próximos vencimentos e Pendência permanecem visíveis e estáveis.
5. **Given** o usuário troca o tipo de cobrança, **When** a consulta é iniciada, **Then** os cinco KPIs, o gráfico, Vencidas e Próximos entram em skeleton; Visão global e Pendência permanecem visíveis e estáveis.
6. **Given** o usuário faz várias trocas rápidas de filtro, **When** as respostas chegam fora de ordem, **Then** apenas o resultado do filtro mais recente é exibido e o usuário não vê dados de um filtro antigo sob o filtro atual.
7. **Given** uma falha ao atualizar o Financeiro, **When** o erro é exibido, **Then** o usuário vê uma mensagem com opção de tentar novamente e os blocos não afetados que já estavam carregados não são apagados.
8. **Given** a primeira abertura do Financeiro, **When** os dados ainda não chegaram, **Then** os blocos exibem skeleton com formato compatível com o conteúdo final, sem spinner de página inteira.

---

### User Story 4 - Portal do Responsável expira após 60 minutos de inatividade (Priority: P2)

O responsável usa o portal. Se ficar 60 minutos sem interagir — com o portal aberto ou depois de fechar o navegador — a sessão expira. Quando faltarem 30 minutos, aparece um contador regressivo no portal e um pop-up pedindo confirmação para continuar. Ao confirmar, a sessão é renovada por mais 60 minutos; sem confirmar, o contador chega a zero e o portal volta ao login.

**Why this priority**: Reduz o risco de uma sessão do portal permanecer aberta indefinidamente em dispositivo compartilhado, sem exigir logout imediato ao fechar o navegador.

**Independent Test**: Pode ser testado com um relógio controlado ou espera real: ficar 30 minutos inativo e conferir contador e pop-up; confirmar e ver o contador sumir; deixar expirar e ver o redirecionamento; fechar o navegador e reabrir antes e depois de 60 minutos.

**Acceptance Scenarios**:

1. **Given** o responsável autenticado e ativo, **When** interage ou navega no portal, **Then** o contador de inatividade é renovado e nenhum aviso aparece enquanto faltarem mais de 30 minutos.
2. **Given** faltarem exatamente 30 minutos para expirar, **When** a inatividade atinge esse ponto, **Then** aparece o contador regressivo no portal no formato `Sessão: 29m 59s` e um pop-up com o mesmo tempo restante e as ações "Continuar conectado" e "Sair agora".
3. **Given** o pop-up está visível, **When** o responsável confirma "Continuar conectado", **Then** a sessão é renovada para 60 minutos, o pop-up fecha e o contador some até faltarem novamente 30 minutos.
4. **Given** o pop-up está visível, **When** o responsável fecha o pop-up sem confirmar, **Then** a sessão não é renovada, o contador continua visível e a expiração ocorre normalmente.
5. **Given** o responsável escolhe "Sair agora" ou deixa o contador chegar a `00m 00s`, **When** a sessão encerra, **Then** o portal vai para o login com a mensagem "Sessão encerrada por inatividade" e novas tentativas de usar a sessão antiga são recusadas.
6. **Given** o navegador é fechado, **When** o responsável reabre o portal antes de 60 minutos sem atividade, **Then** continua autenticado; se já estiver na faixa de aviso, o contador e o pop-up aparecem imediatamente com o tempo restante.
7. **Given** o navegador foi fechado, **When** o responsável tenta reabrir o portal depois de 60 minutos sem atividade, **Then** precisa autenticar novamente.
8. **Given** o portal está aberto e parado, **When** 60 minutos passam sem interação real, **Then** a sessão expira mesmo sem fechamento do navegador.
9. **Given** a aba fica em segundo plano, é recarregada ou o computador é suspenso, **When** volta a ficar visível, **Then** o tempo restante exibido corresponde ao tempo real decorrido, sem reiniciar nem congelar o contador.
10. **Given** o portal aberto em mais de uma guia, **When** o responsável interage ou confirma a renovação em uma delas, **Then** a atividade é compartilhada e as demais guias refletem o novo tempo restante.
11. **Given** uma tentativa de renovar a sessão exatamente após a expiração, **When** o servidor processa a confirmação, **Then** a renovação é recusada e o portal volta ao login.

---

### Edge Cases

- Fechamento anormal do navegador (crash, encerramento forçado ou queda de energia) não permite aviso imediato: a sessão interna deixa de ser reconhecida em até 2 minutos; se o usuário tentar entrar antes disso, a confirmação de substituição ainda protege contra duas sessões.
- Nova guia aberta com outra credencial enquanto existe uma guia autenticada no mesmo navegador: após o login, a confirmação encerra a guia anterior, pois o navegador só pode ter uma guia autenticada por vez.
- Cancelar a substituição em nova guia/dispositivo mantém a sessão anterior e devolve o usuário ao login, sem revelar dados da sessão existente.
- A sessão substituída pode ter formulários não salvos na guia anterior; a confirmação avisa que alterações não salvas podem ser perdidas.
- O usuário pode estar trabalhando em uma guia há mais de 60 minutos: no sistema interno, o tempo de sessão exibido não é limite de inatividade; a sessão só termina por fechamento, logout ou substituição.
- Primeira parcela de um plano do ano letivo com vencimento no ano civil seguinte: por estar fora do período de 1º de janeiro a 31 de dezembro, não entra nos indicadores por período do Dashboard, mas continua visível em Cobranças e no Portal.
- Parcela paga em janeiro de um ano para vencimento de dezembro do ano anterior não entra no Recebido do ano anterior nem no do ano seguinte quando o plano pertence ao ano letivo anterior; a data de pagamento é sempre a referência do Recebido.
- Mês de referência futuro: Em aberto pode ter valor, Vencido e Inadimplência ficam zerados; mês passado: Em aberto fica zerado e Vencido concentra as pendências do mês.
- Tipo selecionado sem nenhuma parcela no período: KPIs zerados (ou "—" na Inadimplência) e cards com estado vazio contextual, sem erro.
- Pop-up do portal aberto quando a sessão expira: o pop-up fecha, o contador some e o usuário vai para o login com a mensagem de inatividade.
- Relógio do dispositivo diferente do horário do sistema: a contagem exibida e a expiração devem seguir o horário de referência do sistema, não a diferença do relógio local.

## Requirements *(mandatory)*

### Functional Requirements

#### Sessão do sistema interno

- **FR-001**: O sistema MUST permitir no máximo uma sessão ativa por credencial, considerando todas as guias, navegadores e dispositivos.
- **FR-002**: O sistema MUST permitir no máximo uma guia autenticada por navegador.
- **FR-003**: Uma nova guia do navegador MUST iniciar sem sessão autenticada, mesmo que exista outra guia autenticada no mesmo navegador.
- **FR-004**: Ao informar credenciais válidas quando já existe sessão ativa da mesma credencial, o sistema MUST solicitar confirmação explícita antes de concluir o novo acesso, informando que a sessão anterior será encerrada.
- **FR-005**: Quando a confirmação de nova sessão for aceita, o sistema MUST encerrar a sessão anterior e manter somente a nova.
- **FR-006**: Quando a confirmação de nova sessão for cancelada, o sistema MUST recusar a nova tentativa e manter a sessão anterior ativa.
- **FR-007**: A confirmação de substituição MUST informar que a sessão anterior será encerrada e que alterações não salvas nela podem ser perdidas.
- **FR-008**: Após a substituição, a guia/dispositivo anterior MUST perder o acesso a consultas e gravações imediatamente e ser levada a uma tela de sessão encerrada com caminho para novo login.
- **FR-009**: Recarregar a guia que detém a sessão MUST manter o usuário autenticado.
- **FR-010**: Fechar a guia autenticada ou fechar o navegador MUST encerrar a sessão, sem período de carência; nova tentativa exige login.
- **FR-011**: Restaurar guias ao reabrir o navegador MUST NOT restaurar a autenticação.
- **FR-012**: Quando o fechamento não puder ser comunicado (crash ou encerramento forçado), a sessão MUST deixar de ser reconhecida em até 2 minutos.
- **FR-013**: A sessão MUST expirar imediatamente após o logout explícito.
- **FR-014**: Toda consulta ou gravação protegida MUST ser autorizada com base na sessão ativa e nas permissões do usuário, nunca em identificadores de usuário ou escola enviados pela tela.
- **FR-015**: A sessão substituída MUST NOT conseguir executar ações mesmo que a interface antiga continue aberta.
- **FR-016**: Se a sessão ativa no navegador pertencer a outra credencial, a confirmação de novo login MUST encerrar a guia anterior antes de permitir a nova.
- **FR-017**: A tela de sessão encerrada por substituição MUST explicar o motivo e permitir novo login sem revelar dados da sessão anterior.

#### Financeiro por período

- **FR-018**: O filtro de mês MUST passar a se chamar Período de referência e oferecer os 12 meses e a opção "O ano inteiro", mantendo o mês atual como padrão.
- **FR-019**: O período mensal MUST considerar o mês selecionado dentro do ano civil do ano letivo; O ano inteiro MUST considerar 1º de janeiro a 31 de dezembro do ano civil do ano letivo.
- **FR-020**: Previsto MUST somar parcelas pendentes e pagas com vencimento dentro do período selecionado, excluindo canceladas e isentas.
- **FR-021**: Recebido MUST somar parcelas pagas cuja data de pagamento esteja dentro do período selecionado, excluindo canceladas e isentas, independentemente do mês de vencimento.
- **FR-022**: Em aberto MUST somar parcelas pendentes, ainda não vencidas, com vencimento dentro do período selecionado.
- **FR-023**: Vencido MUST somar parcelas pendentes, com vencimento já passado, dentro do período selecionado.
- **FR-024**: Inadimplência MUST ser Vencido do período ÷ Previsto do período, limitada entre 0% e 100%, com uma casa decimal, e exibir "—" quando Previsto for zero.
- **FR-025**: Os rótulos dos KPIs MUST indicar o período: "Previsto no mês"/"Previsto no ano", "Recebido no mês"/"Recebido no ano" e "Inadimplência do mês"/"Inadimplência do ano".
- **FR-026**: O filtro de Tipo de cobrança MUST aplicar-se aos cinco KPIs, ao gráfico, a Vencidas em destaque e a Próximos vencimentos.
- **FR-027**: A Visão global e por tipo MUST permanecer global, independente do Tipo selecionado, com linhas Curricular, AEE e Complementares e Total, e colunas Previsto, Recebido e Vencido calculadas no período selecionado.
- **FR-028**: A linha Total da Visão global MUST ser a soma das duas linhas de tipo em cada coluna.
- **FR-029**: Vencidas em destaque MUST listar até 5 parcelas pendentes vencidas com vencimento dentro do período selecionado, ordenadas das mais atrasadas para as menos atrasadas e filtradas por Tipo.
- **FR-030**: O gráfico Previsto x Recebido MUST continuar exibindo os 12 meses do ano letivo, filtrado por Tipo, independente do período de referência; quando um mês estiver selecionado, ele MUST ser destacado; quando O ano inteiro estiver selecionado, nenhum mês MUST ser destacado.
- **FR-031**: Próximos vencimentos MUST continuar exibindo pendentes entre hoje e os próximos 6 dias, filtradas por ano letivo e Tipo, independente do período de referência.
- **FR-032**: A pendência de alunos sem responsável financeiro MUST depender apenas do ano letivo, independente de período e Tipo.
- **FR-033**: Parcelas canceladas e isentas MUST ficar fora de todos os cálculos financeiros; parcelas com desconto MUST usar o valor final.
- **FR-034**: A interface MUST tornar explícito, junto aos filtros ou aos blocos, quais visualizações são afetadas por Ano letivo, Período de referência e Tipo de cobrança.
- **FR-035**: A Visão global MUST indicar visivelmente que não muda com o Tipo, e o gráfico MUST indicar que mostra os 12 meses independentemente do período.
- **FR-036**: As regras de cálculo do Dashboard MUST ser iguais às usadas em Cobranças para os mesmos recortes de ano, período e tipo.

#### Desempenho e carregamento

- **FR-037**: Em condições normais de produção aquecida, 95% das interações de troca de escola no Dashboard, abertura da aba Financeiro e troca de período, tipo ou ano letivo MUST exibir os dados atualizados em até 500 ms.
- **FR-038**: O Dashboard MUST carregar dados somente da aba ativa; abas não visíveis MUST NOT disparar suas consultas.
- **FR-039**: A primeira abertura da aba Financeiro MUST NOT disparar uma segunda consulta automática para o mesmo recorte.
- **FR-040**: Ao trocar o ano letivo, todos os blocos dependentes MUST entrar em skeleton e ser atualizados.
- **FR-041**: Ao trocar o período de referência, somente os cinco KPIs, Vencidas em destaque e Visão global MUST entrar em skeleton; gráfico, Próximos vencimentos e Pendência MUST permanecer estáveis.
- **FR-042**: Ao trocar o Tipo de cobrança, somente os cinco KPIs, o gráfico, Vencidas em destaque e Próximos vencimentos MUST entrar em skeleton; Visão global e Pendência MUST permanecer estáveis.
- **FR-043**: Respostas de consultas antigas MUST NOT sobrescrever o resultado do filtro mais recente.
- **FR-044**: Em erro de atualização, os blocos não afetados já carregados MUST ser preservados e o erro MUST oferecer nova tentativa com explicação.
- **FR-045**: O carregamento inicial do Financeiro MUST usar skeleton compatível com o conteúdo, e não spinner de página inteira.
- **FR-046**: A seleção de escola no Dashboard MUST NOT carregar nem esperar dados de abas não visíveis.

#### Portal do Responsável

- **FR-047**: A sessão do portal MUST expirar após 60 minutos sem atividade do responsável.
- **FR-048**: Atividade MUST ser interação real do usuário ou navegação no portal; atualizações automáticas em segundo plano MUST NOT renovar a inatividade.
- **FR-049**: Quando faltarem 30 minutos para expirar, o portal MUST exibir um contador regressivo no padrão visual `Sessão: XXm XXs` e um pop-up com o tempo restante.
- **FR-050**: O contador MUST aparecer somente quando faltarem 30 minutos ou menos e permanecer visível até a renovação ou a expiração.
- **FR-051**: O pop-up MUST conter "Continuar conectado", "Sair agora" e o tempo restante atualizado.
- **FR-052**: "Continuar conectado" MUST renovar a sessão para 60 minutos, fechar o pop-up e ocultar o contador até faltarem novamente 30 minutos.
- **FR-053**: "Sair agora" MUST encerrar a sessão imediatamente e levar ao login.
- **FR-054**: Fechar o pop-up sem confirmar MUST NOT renovar a sessão; o contador continua e a expiração ocorre normalmente.
- **FR-055**: Ao chegar a zero, a sessão MUST ser encerrada, o portal MUST ir para o login com a mensagem "Sessão encerrada por inatividade" e novas operações com a sessão antiga MUST ser recusadas.
- **FR-056**: Se o responsável reabrir o portal com 30 minutos ou menos restantes, o contador e o pop-up MUST aparecer imediatamente com o tempo restante; se a sessão já tiver expirado, o portal MUST exigir login.
- **FR-057**: Recarregar, colocar a aba em segundo plano ou suspender o dispositivo MUST NOT reiniciar nem congelar a contagem.
- **FR-058**: O tempo restante exibido e a expiração MUST seguir o horário de referência do sistema, não o relógio local do dispositivo.
- **FR-059**: Atividade em qualquer guia aberta do portal MUST ser compartilhada entre as guias do portal.
- **FR-060**: A renovação solicitada após a expiração MUST ser recusada e levar ao login.
- **FR-061**: O contador e o pop-up MUST ser acessíveis por teclado, ter foco gerenciado no pop-up e anunciar o tempo restante sem atualizar a leitura a cada segundo de forma excessiva.
- **FR-062**: A regra de sessão única e de guia única do sistema interno MUST NOT ser aplicada ao Portal do Responsável; o portal continua permitindo mais de uma guia, compartilhando apenas a inatividade.

### Key Entities

- **Sessão interna**: vínculo entre uma credencial, o dispositivo/navegador, a guia autenticada, o momento de início e o estado (ativa, substituída, encerrada, expirada). Serve para autorizar operações e impedir sessões simultâneas.
- **Confirmação de nova sessão**: solicitação pendente criada quando um login válido encontra outra sessão ativa; guarda o resultado da decisão do usuário e a sessão anterior que pode ser encerrada.
- **Presença da guia**: sinal de que a guia autenticada continua aberta e ativa; sua ausência ou expiração encerra a validade da sessão.
- **Sessão do portal**: vínculo entre o responsável autenticado no portal, a última atividade real e o prazo de expiração de 60 minutos, com estado ativa ou expirada.
- **Período de referência financeiro**: escolha entre um mês específico ou o ano civil inteiro do ano letivo, usada para delimitar os indicadores e cards financeiros.
- **Indicadores financeiros por período**: Previsto, Recebido, Em aberto, Vencido e Inadimplência, todos calculados sob o mesmo período e tipo quando aplicável.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Em 100% dos cenários de sessão interna, nunca existem duas guias autenticadas no mesmo navegador nem duas sessões ativas para a mesma credencial ao mesmo tempo.
- **SC-002**: Após a confirmação de substituição, 100% das tentativas de consulta ou gravação da sessão anterior são recusadas imediatamente e a interface anterior é bloqueada em até 5 segundos.
- **SC-003**: Cancelar a substituição mantém a sessão anterior funcional em 100% dos testes, sem autenticar a nova tentativa.
- **SC-004**: Recarregar a guia autenticada preserva a sessão em 100% dos testes; fechar a guia/navegador ou restaurar guias após reabrir exige login em 100% dos testes.
- **SC-005**: Com massa representativa de pelo menos 500 matrículas e 6.000 mensalidades, 95% das trocas de escola, aberturas do Financeiro e alterações de filtro exibem dados atualizados em até 500 ms em produção aquecida.
- **SC-006**: A aba Financeiro deixa de disparar consulta duplicada na primeira abertura e o Dashboard não consulta dados de abas não visíveis em 100% dos testes de navegação.
- **SC-007**: Em cada troca de filtro, apenas os blocos listados como afetados entram em skeleton e nenhum bloco não afetado perde o conteúdo exibido.
- **SC-008**: Em 100% dos casos de teste financeiro — incluindo pagamento retroativo, vencimento em mês anterior, cancelamento, isenção, desconto, AEE/complementar e virada de ano — os cinco KPIs, Vencidas e Visão global batem com os totais esperados e com os recortes equivalentes de Cobranças.
- **SC-009**: Pelo menos 90% dos usuários testados identificam corretamente, sem ajuda, quais blocos são afetados por Período de referência e por Tipo de cobrança.
- **SC-010**: A sessão do portal expira em até 5 segundos após 60 minutos sem atividade, tanto com o portal aberto quanto após fechar e reabrir o navegador.
- **SC-011**: Em 100% dos testes, o contador e o pop-up aparecem quando faltam 30 minutos e exibem o tempo restante com erro máximo de 2 segundos em relação ao horário do sistema.
- **SC-012**: Confirmar "Continuar conectado" renova a sessão por mais 60 minutos em 100% dos testes e o aviso não reaparece antes de faltarem novamente 30 minutos.
- **SC-013**: Nenhum usuário ativo no portal é desconectado antes de 60 minutos sem atividade, e 100% das tentativas de uso após a expiração são recusadas.
- **SC-014**: A nova regra do portal não altera a independência entre a sessão do portal e a sessão do sistema interno, nem as permissões e regras financeiras existentes.

## Assumptions

- A regra de sessão única e de guia única vale para o sistema interno, incluindo contas de superadmin; o Portal do Responsável mantém autenticação independente e permite várias guias, compartilhando apenas o relógio de inatividade.
- O tempo de inatividade automática do sistema interno não faz parte desta entrega; lá, a sessão termina por fechamento da guia/navegador, logout ou substituição. O contador atual da topbar continua sendo referência visual e não é transformado em limite de inatividade.
- Fechamento normal de guia/navegador encerra a sessão imediatamente; em crash ou encerramento forçado, a detecção ocorre em até 2 minutos.
- Credenciais são individuais por profissional; compartilhar a mesma credencial entre pessoas fará a sessão anterior ser substituída, conforme a regra de sessão única.
- O ano inteiro do Financeiro corresponde ao ano civil do ano letivo selecionado (1º de janeiro a 31 de dezembro). Parcelas de planos desse ano letivo com vencimento em outro ano civil continuam disponíveis em Cobranças e no Portal, mas não entram nos indicadores por período do Dashboard.
- O período padrão continua sendo o mês atual; o ano letivo padrão continua sendo o ativo da escola; o Tipo padrão continua sendo "Todas".
- As permissões atuais do Financeiro são mantidas; esta entrega não cria novo recurso de permissão.
- A meta de 500 ms considera produção/homologação aquecida, rede estável e massa representativa; a primeira compilação após implantação e startups a frio são avaliadas separadamente e não fazem parte do limite de 500 ms.
- O Portal do Responsável tem credencial própria, separada do sistema interno, e seu logout por inatividade não interfere no contador nem na sessão do sistema interno.
- O pop-up de inatividade do portal não bloqueia a tela por tempo indeterminado: fechá-lo sem confirmar não renova a sessão, e a expiração continua valendo.
- Não há requisito de aplicar a mesma sessão única ao portal nesta entrega.
