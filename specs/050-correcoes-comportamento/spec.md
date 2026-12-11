# Feature Specification: Correções de Comportamento — Lançamentos, Sessão e Listagens

**Feature Branch**: `050-correcoes-comportamento`

**Created**: 2026-12-10

**Status**: Draft

**Input**: User description: "Correções de comportamento. Princípio geral: os três problemas têm o mesmo padrão — a tela mostra um estado intermediário (valor antigo, layout sem permissão, skeleton repetido) e depois corrige sozinha; o usuário vê a tela 'piscar' ou 'voltar atrás'. Antes de corrigir cada caso, reproduzir, identificar a causa e explicar no relatório. 1. Registro de nota: ao digitar uma nota, apagar e digitar outra, o campo volta ao valor anterior e só depois mostra o novo; a mesma regra vale para conceito, parecer, frequência e demais lançamentos. 2. Acesso sem login: ao acessar o sistema em aba anônima, a interface completa aparece por 1 a 2 segundos antes do login; após o login, a sidebar aparece com todos os módulos e depois é reduzida; acesso direto por URL a rota sem permissão deve ser bloqueado. 3. Tela de Turmas: o card de listagem volta ao skeleton e exibe os dados de novo; a listagem deve carregar uma única vez, o skeleton deve aparecer só no primeiro acesso e a troca de filtro deve atualizar somente a listagem. Ajustes aprovados: menu lateral e regras de acesso gerados do mesmo mapa; piloto em Avaliações Numéricas antes de aplicar o primitivo aos demais lançamentos; prioridade em Turmas, Alunos Matriculados, Quadro de Aulas, Usuários e Faturamento, com BNCC em segunda etapa; registrar como prioridade alta, e não como risco residual, que usuário sem perfil recebe acesso total e que a identidade do solicitante é informada pela interface em vez de verificada no servidor."

## Contexto

Três sintomas recorrentes compartilham a mesma natureza: a interface exibe um estado intermediário incorreto e o corrige sozinha em seguida. O usuário percebe a tela "piscando" ou "voltando atrás", perde confiança no dado exibido e, no caso dos lançamentos, pode ter o valor salvo diferente do que digitou.

1. **Lançamentos**: o campo de nota é controlado por um estado que é reescrito pela resposta de um salvamento anterior e por recargas do servidor enquanto o usuário digita. O mesmo padrão aparece em recuperações, níveis/conceitos, observações de indicadores, pareceres, frequências e no Conselho de Classe.
2. **Sessão e acesso**: a estrutura da aplicação é montada antes de a sessão ser verificada, e a navegação lateral exibe todos os módulos enquanto as permissões carregam. Além disso, não há bloqueio de rota: um perfil sem permissão consegue abrir a tela digitando o endereço.
3. **Listagens**: telas com filtro padrão (ano letivo ativo, escola) disparam uma primeira busca sem o filtro, exibem os dados, e disparam uma segunda busca com o filtro aplicado, voltando ao esqueleto de carregamento. O mesmo padrão se repete ao retornar a uma tela mantida em segundo plano.

Esta spec define **comportamento observável e regras de exibição**. Não define implementação. Também registra, como dívida de prioridade alta, dois problemas de segurança encontrados durante a investigação e que **não serão alterados nesta entrega**.

## Product Experience Principles Applied *(mandatory)*

### Applied Principles

- **PE-101** — Cada tela mantém seu objetivo único: registrar lançamento, localizar registros, acessar o sistema.
- **PE-102** — O usuário entende de imediato se está autenticado e qual é o escopo da tela (escola, ano letivo, filtros aplicados).
- **PE-103** — A ação principal de cada tela (salvar lançamento, abrir registro) permanece identificável durante carregamentos.
- **PE-301** — Listagens continuam sendo layout de localização de registros; a correção não muda a tarefa da tela.
- **PE-302** — Filtros e listagem permanecem no mesmo layout; a correção não introduz etapas ou telas intermediárias.
- **PE-303** — A continuidade da tarefa é preservada: retornar a uma lista não apaga o contexto nem os dados já vistos.
- **PE-304** — O preenchimento de lançamentos não é interrompido por recargas, esqueleto de carregamento ou reversão de valor.
- **PE-401** — Ações destrutivas continuam exigindo confirmação; esta feature não altera esse fluxo.
- **PE-402** — Falha ao salvar explica o que ocorreu e orienta como resolver, sem reverter silenciosamente o valor digitado.
- **PE-403** — O salvamento concluído é comunicado de forma imediata e discreta.
- **PE-404** — Operações em andamento (salvamento e atualização em segundo plano) comunicam seu estado sem bloquear a leitura.
- **PE-405** — Em caso de falha, o usuário consegue tentar novamente sem redigitar o conteúdo.
- **PE-501** — Estados vazios de listagem e de acesso negado orientam o próximo passo, sem sugerir erro de sistema.
- **PE-502** — Resultado vazio de busca ou filtro é diferenciado de "não há registros cadastrados".
- **PE-703** — O usuário sempre sabe em qual tela e em qual contexto (escola/ano) está, inclusive durante a atualização.
- **PE-704** — Navegação e autorização usam a mesma definição, reduzindo carga cognitiva e evitando divergência entre menu e acesso.
- **PE-901** — Estado de salvamento, de carregamento e de acesso negado não dependem exclusivamente de cor.
- **PE-902** — Campos de lançamento, filtros e navegação permanecem operáveis por teclado.
- **PE-904** — Campos salvos, pendentes e com falha comunicam claramente seu estado.
- **PE-905** — Mensagens usam linguagem do domínio: "Salvando...", "Salvo às...", "Sem permissão", "Nenhuma turma encontrada".

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Lançamentos preservam o valor digitado (Priority: P1)

Um profissional do Diário de Classe digita uma nota, apaga e digita outra. O campo mostra exatamente o que ele está digitando, em qualquer velocidade e mesmo com a rede lenta. Ao sair do campo, o valor salvo é o último digitado. Se o salvamento falhar, o valor digitado permanece na tela, com aviso e possibilidade de tentar novamente. A regra vale para nota, nota de recuperação, nível/conceito, observação de indicador, parecer, frequência por dia, frequência por aula e nota/parecer do Conselho de Classe.

**Why this priority**: Um valor salvo diferente do digitado compromete o resultado acadêmico do aluno e a confiança no Diário. É o sintoma com maior impacto sobre dados.

**Independent Test**: Com latência simulada, digitar `4`, apagar e digitar `5`; confirmar que o campo nunca exibe `4` depois de apagar, que a última informação persistida é `5` e que nenhum valor é perdido ao trocar de disciplina ou período com salvamento pendente.

**Acceptance Scenarios**:

1. **Given** um campo de nota vazio, **When** o profissional digita `4` e apaga, **Then** o campo permanece vazio e não retorna a `4`.
2. **Given** o profissional apagou e digitou `5`, **When** a resposta do salvamento de `4` chega, **Then** o campo continua exibindo `5`.
3. **Given** um salvamento de `4` em andamento, **When** o profissional altera o valor para `5`, **Then** o valor persistido ao final é `5`.
4. **Given** um campo com foco, **When** o profissional digita `7` sem sair do campo, **Then** nenhuma requisição é enviada e nenhum indicador de salvamento é exibido.
5. **Given** um campo com o valor `7` já salvo, **When** o profissional foca e sai sem alterar, **Then** nenhuma requisição é enviada.
6. **Given** o campo com o valor `7` digitado, **When** o profissional sai do campo, **Then** uma única gravação é enviada.
7. **Given** dois campos diferentes sendo editados em sequência, **When** as respostas chegam fora de ordem, **Then** cada campo mantém o próprio valor.
8. **Given** uma resposta antiga de salvamento, **When** ela chega depois de uma edição mais recente do mesmo campo, **Then** ela é ignorada e não altera a tela.
9. **Given** um salvamento pendente, **When** o profissional sai do campo, pressiona Enter ou troca de tela, **Then** o valor é confirmado antes de abandonar o contexto.
10. **Given** falha de rede no salvamento, **When** a operação termina, **Then** o valor digitado permanece, o sistema informa a falha e permite nova tentativa.
11. **Given** o profissional está digitando, **When** o sistema atualiza dados em segundo plano, **Then** a digitação não é interrompida nem substituída.
12. **Given** uma nota acima do máximo permitido, **When** o profissional digita, **Then** a interface não impede a conclusão do número nem corrige o valor parcialmente digitado de forma que surpreenda o usuário.
13. **Given** um perfil sem permissão de edição, **When** o campo é exibido, **Then** permanece somente leitura e não inicia salvamento.

---

### User Story 2 - Acesso somente com sessão e permissão (Priority: P1)

Um visitante abre o endereço do sistema sem sessão e vê apenas a tela de login, sem qualquer parte da aplicação. Durante a verificação da sessão, vê uma tela neutra de carregamento, sem menu. Depois do login, a navegação lateral só aparece quando as permissões do perfil já são conhecidas — e já com os módulos corretos. Um perfil sem permissão para um módulo não consegue abrir sua rota digitando o endereço.

**Why this priority**: Exibir a estrutura interna sem sessão transmite a impressão de acesso indevido e, no caso de rota protegida, permite visualizar dados de módulos não autorizados.

**Independent Test**: Abrir o endereço em aba anônima e confirmar que o primeiro conteúdo visível é o login, sem sidebar ou topbar; autenticar com um perfil restrito e confirmar que a sidebar nunca exibe módulo não permitido; digitar diretamente a URL de um módulo restrito e confirmar o bloqueio.

**Acceptance Scenarios**:

1. **Given** nenhuma sessão válida, **When** o usuário abre o endereço do sistema, **Then** o login é exibido sem renderizar menu, barra superior ou conteúdo interno.
2. **Given** a sessão em verificação, **When** a tela é exibida, **Then** aparece apenas uma tela neutra de carregamento, sem menu.
3. **Given** uma sessão expirada ou invalidada durante o uso, **When** o sistema percebe, **Then** o usuário é levado ao login sem que a estrutura interna permaneça visível.
4. **Given** um login recém-concluído, **When** as permissões ainda estão carregando, **Then** a navegação lateral exibe um esqueleto de carregamento, e não a lista completa de módulos.
5. **Given** as permissões carregadas, **When** a navegação lateral é exibida, **Then** mostra somente os módulos permitidos ao perfil.
6. **Given** qualquer instante do carregamento, **When** a navegação lateral é observada, **Then** nenhum módulo sem permissão é exibido, nem temporariamente.
7. **Given** um perfil sem permissão para um módulo, **When** ele digita o endereço da rota desse módulo, **Then** o acesso é bloqueado com estado de "sem permissão", sem exibir o conteúdo protegido.
8. **Given** uma sub-tela de um módulo (detalhe, cadastro, fechamento), **When** o perfil não tem permissão para o módulo, **Then** a sub-tela também é bloqueada.
9. **Given** uma rota interna não mapeada, **When** o usuário tenta acessá-la, **Then** o acesso é negado por padrão.
10. **Given** um superadmin, **When** acessa qualquer módulo, **Then** o acesso é permitido.
11. **Given** o menu lateral e a autorização de rota, **When** as regras de acesso são avaliadas, **Then** ambas usam a mesma definição — não existem duas listas de permissões.
12. **Given** um superadmin que troca a escola selecionada, **When** a troca ocorre, **Then** a navegação e as permissões refletem o novo contexto.

---

### User Story 3 - Listagens carregam uma vez e atualizam sem piscar (Priority: P2)

Ao abrir Turmas, o profissional vê os filtros padrão já aplicados e a listagem carregada uma única vez. O esqueleto de carregamento aparece apenas no primeiro acesso. Ao voltar para a tela, os dados anteriores continuam visíveis enquanto uma atualização acontece em segundo plano. Trocar um filtro atualiza apenas a listagem, sem recarregar os filtros. O mesmo comportamento vale para Alunos Matriculados, Quadro de Aulas, Usuários e Faturamento nesta entrega, e para as demais listagens afetadas na sequência.

**Why this priority**: Afeta a percepção de desempenho e a leitura de dados em todas as telas de consulta. É menos crítico que a integridade dos lançamentos e o bloqueio de acesso, mas ocorre em uso diário.

**Independent Test**: Abrir Turmas com o painel de rede limpo e confirmar uma única busca ao montar; trocar filtro e confirmar que apenas a listagem é atualizada; sair e retornar à tela e confirmar que os dados anteriores permanecem visíveis durante a atualização.

**Acceptance Scenarios**:

1. **Given** a tela de Turmas fechada, **When** o profissional a abre, **Then** os filtros padrão (ano letivo ativo e escola) já estão aplicados e a listagem é carregada uma única vez.
2. **Given** o primeiro carregamento, **When** a tela é exibida, **Then** o esqueleto de carregamento aparece.
3. **Given** a tela já carregada, **When** os dados são atualizados, **Then** a listagem anterior permanece visível e a atualização é comunicada de forma discreta.
4. **Given** a tela em segundo plano, **When** o profissional retorna a ela, **Then** os dados anteriores continuam visíveis durante a atualização.
5. **Given** a listagem carregada, **When** o profissional altera um filtro, **Then** somente a listagem é atualizada; filtros, ano letivo e escola permanecem como estavam.
6. **Given** alterações rápidas de filtro, **When** as respostas chegam fora de ordem, **Then** o resultado exibido corresponde ao filtro mais recente.
7. **Given** uma busca por texto, **When** o profissional digita, **Then** a busca aguarda uma pausa na digitação e não dispara uma consulta por tecla.
8. **Given** falha na atualização em segundo plano, **When** o erro ocorre, **Then** os dados anteriores permanecem e o erro é informado, sem esvaziar a lista.
9. **Given** uma listagem sem registros, **When** exibida, **Then** o estado vazio orienta o próximo passo e diferencia "sem cadastros" de "filtro sem resultado".

---

### User Story 4 - Relatório de causas e auditoria das telas (Priority: P3)

O responsável técnico recebe um relatório que explica, para cada um dos três problemas, qual foi a causa identificada, como foi reproduzido e o que mudou. O relatório lista todas as telas com listagem e filtros avaliadas, indicando quais tinham o padrão e quais foram corrigidas, o resultado do teste de acesso por URL em cada módulo restrito e o plano de remediação dos dois problemas de segurança de prioridade alta.

**Why this priority**: Garante rastreabilidade e evita que correções de aparência escondam o comportamento, além de registrar dívidas que não podem ser esquecidas.

**Independent Test**: Ler o relatório e conferir que cada problema tem causa e evidência; que a lista de telas auditadas está completa; que ao menos uma rota de cada módulo restrito foi testada; e que os dois itens de segurança têm plano e spec futura indicada.

**Acceptance Scenarios**:

1. **Given** os três problemas corrigidos, **When** o relatório é lido, **Then** cada um possui causa identificada e evidência de reprodução, não apenas descrição da correção.
2. **Given** a auditoria de listagens, **When** o relatório é lido, **Then** todas as telas avaliadas aparecem com o resultado (tinha o problema / não tinha / corrigida / pendente).
3. **Given** o teste de acesso por URL, **When** o relatório é lido, **Then** há resultado para ao menos uma rota de cada módulo restrito, com o perfil utilizado.
4. **Given** os dois problemas de segurança, **When** o relatório é lido, **Then** eles aparecem como prioridade alta, com proposta de solução (negar por padrão sem perfil e verificar a identidade no servidor) e indicação de spec própria.

---

### Edge Cases

- **Digitação muito rápida**: alternar entre apagar e digitar várias vezes mantém o último valor digitado, sem oscilação.
- **Salvamento em voo + troca de disciplina/período**: a escrita pendente não é aplicada ao novo contexto nem descartada silenciosamente.
- **Duas células iguais em contextos diferentes** (mesmo aluno em períodos distintos): cada uma mantém seu próprio valor.
- **Rede intermitente**: alternar online/offline durante o salvamento preserva o rascunho e informa o estado.
- **Campo esvaziado intencionalmente**: o vazio é um valor válido e deve ser persistido como remoção, não revertido ao valor anterior.
- **Valor decimal com vírgula ou ponto**: a interpretação não pode impedir a digitação nem trocar o valor por outro durante a edição.
- **Sessão expirada no meio de um lançamento**: o usuário é levado ao login; o conteúdo não permanece visível e o rascunho não é confundido com valor salvo.
- **Acesso direto por URL com sessão válida e sem permissão**: bloqueio com estado de acesso negado, sem carregar dados do módulo.
- **Superadmin sem escola selecionada**: navegação e rotas continuam acessíveis, com conteúdo exibindo orientação de seleção de escola.
- **Usuário sem vínculo de perfil**: comportamento atual preservado nesta entrega (acesso amplo) e registrado como dívida de prioridade alta no relatório.
- **Permissão revogada durante a sessão**: o módulo deixa de aparecer e a rota passa a ser bloqueada na próxima avaliação, sem exigir novo login.
- **Filtro padrão inexistente** (escola sem ano letivo ativo): a listagem carrega com o escopo disponível e informa a ausência, em vez de exibir listas divergentes.
- **Tela sem filtros**: o comportamento de carga única e atualização em segundo plano continua válido.
- **Lista vazia após atualização em segundo plano**: o estado vazio substitui os dados apenas quando a resposta mais recente realmente não tem registros.
- **Retorno rápido entre abas**: navegação repetida não acumula requisições nem faz a listagem voltar ao esqueleto.

## Requirements *(mandatory)*

### Functional Requirements

#### Lançamentos (nota, recuperação, conceito, observação, parecer, frequência, conselho)

- **FR-001**: O campo MUST manter exatamente o valor que o usuário está digitando, inclusive vazio, enquanto a edição está em andamento.
- **FR-002**: Uma resposta de salvamento iniciada antes de uma edição mais recente MUST NOT alterar o valor exibido no campo.
- **FR-003**: O valor persistido MUST ser o último confirmado pelo usuário para aquele campo.
- **FR-004**: Escritas do mesmo campo MUST ser aplicadas em ordem; uma escrita antiga MUST NOT sobrescrever uma escrita mais recente.
- **FR-005**: A gravação MUST ocorrer somente na confirmação do usuário (sair do campo, Enter ou troca de contexto). Digitar MUST NOT disparar gravação nem exibir "Salvando...".
- **FR-006**: Em caso de falha, o valor digitado MUST permanecer visível, a falha MUST ser comunicada com orientação e o usuário MUST poder tentar novamente sem redigitar.
- **FR-006a**: Se o valor confirmado for igual ao último valor salvo ou carregado do servidor, o sistema MUST NOT enviar requisição.
- **FR-007**: O estado de salvamento MUST ser comunicado durante a operação e após a conclusão.
- **FR-008**: Atualizações de dados em segundo plano MUST NOT descartar edição em andamento.
- **FR-009**: A regra vale para nota numérica, recuperação por avaliação, recuperação por período, recuperação final, nível/conceito, observação de indicador, parecer descritivo, frequência por dia, frequência por aula e nota/parecer do Conselho de Classe.
- **FR-010**: Alterar o contexto (turma, disciplina, período, aba) MUST cancelar ou concluir as escritas pendentes daquele contexto, sem aplicá-las a outro.
- **FR-011**: A interface MUST NOT corrigir ou limitar o valor enquanto o número está incompleto, de forma que impeça a conclusão da digitação.
- **FR-012**: Usuário sem permissão de edição MUST ver o campo somente leitura e MUST NOT iniciar salvamento.
- **FR-013**: Edições em campos independentes MUST NOT interferir entre si.
- **FR-014**: O valor registrado na auditoria MUST corresponder ao valor efetivamente persistido.

#### Sessão, navegação e autorização de rota

- **FR-015**: Sem sessão válida, o sistema MUST exibir o login e MUST NOT renderizar menu, barra superior ou conteúdo interno.
- **FR-016**: Enquanto a sessão é verificada, o sistema MUST exibir apenas uma tela neutra de carregamento, sem menu.
- **FR-017**: Sessão expirada ou invalidada MUST levar ao login sem manter a estrutura interna visível.
- **FR-018**: Após o login, a navegação lateral MUST ser exibida somente depois que as permissões do perfil forem conhecidas para o usuário e a escola atuais.
- **FR-019**: Enquanto as permissões carregam, a navegação lateral MUST exibir um esqueleto de carregamento, e MUST NOT exibir a lista completa de módulos.
- **FR-020**: Em nenhum momento MUST ser exibido módulo sem permissão, inclusive durante o carregamento inicial.
- **FR-021**: O menu lateral e a autorização de rota MUST derivar da mesma definição de acesso, sem lista paralela de permissões.
- **FR-022**: Toda rota protegida MUST bloquear acesso direto por URL quando o perfil não tiver a permissão correspondente, exibindo estado de acesso negado.
- **FR-023**: Sub-telas (detalhe, cadastro, edição, fechamento e equivalentes) MUST herdar a regra de acesso do módulo a que pertencem.
- **FR-024**: Rota não mapeada ou sem regra de acesso MUST ser negada por padrão.
- **FR-025**: O superadmin MUST ter acesso a todas as rotas, sem depender de perfil.
- **FR-026**: O sistema MUST NOT tratar "escola ainda não resolvida" como "permissões carregadas".
- **FR-027**: O bloqueio de rota MUST ocorrer antes de montar o conteúdo protegido da página.
- **FR-028**: A troca de escola (superadmin) MUST recalcular permissões e navegação para o novo contexto.
- **FR-029**: O estado de acesso negado MUST seguir o padrão oficial de permissão negada, com orientação ao usuário.
- **FR-030**: O comportamento atual de usuário sem perfil MUST ser preservado nesta entrega e documentado como dívida de prioridade alta, com plano de remediação.

#### Listagens e filtros

- **FR-031**: Ao abrir uma tela de listagem, o sistema MUST aplicar os filtros padrão antes da primeira busca e realizar uma única carga.
- **FR-032**: O esqueleto de carregamento MUST aparecer apenas no primeiro carregamento da tela em cada sessão de aba.
- **FR-033**: Em carregamentos posteriores, a listagem anterior MUST permanecer visível enquanto os dados são atualizados.
- **FR-034**: Ao retornar a uma tela já carregada, o sistema MUST manter os dados anteriores e atualizar em segundo plano.
- **FR-035**: A alteração de um filtro MUST atualizar somente a listagem, sem recarregar os filtros nem resetar o contexto.
- **FR-036**: Respostas de buscas antigas MUST ser descartadas quando uma busca mais recente já foi concluída.
- **FR-037**: A busca por texto MUST aguardar uma pausa na digitação antes de consultar e MUST descartar resultados de termos anteriores.
- **FR-038**: Falha em atualização em segundo plano MUST manter os dados anteriores e informar o erro, sem esvaziar a listagem.
- **FR-039**: A prioridade de correção MUST ser: Turmas, Alunos Matriculados, Quadro de Aulas, Usuários e Faturamento (Visão Geral, Cobranças e Configuração); em seguida, as demais listagens afetadas.
- **FR-040**: As telas de BNCC MUST ser tratadas em segunda etapa, com espera na digitação e descarte de respostas antigas.
- **FR-041**: Estado vazio MUST diferenciar "sem cadastros" de "filtro sem resultado", conforme o padrão do sistema.
- **FR-042**: Quando não houver filtro padrão aplicável, a lista MUST carregar com o escopo disponível e informar a ausência do filtro.
- **FR-043**: A correção MUST NOT alterar as regras de negócio, os totais, a ordenação padrão ou a paginação das listagens.

#### Relatório

- **FR-044**: O relatório MUST documentar, para cada um dos três problemas, a causa identificada e a evidência de reprodução, além da correção aplicada.
- **FR-045**: O relatório MUST listar todas as telas de listagem auditadas, com o resultado da avaliação e se foram corrigidas nesta entrega.
- **FR-046**: O relatório MUST registrar o resultado do teste de acesso direto por URL para ao menos uma rota de cada módulo restrito, informando o perfil utilizado.
- **FR-047**: O relatório MUST registrar, como prioridade alta, (a) usuário sem vínculo de perfil recebendo acesso amplo e (b) identidade do solicitante informada pela interface em vez de verificada no servidor, com proposta de solução e indicação de spec própria.
- **FR-048**: O relatório MUST registrar o resultado da reprodução antes e depois de cada correção, inclusive quando um sintoma não ocorrer no ambiente.

### Key Entities

- **Lançamento**: valor registrado pelo profissional em um contexto (aluno, turma, disciplina, período, avaliação). Pode ser nota, recuperação, nível/conceito, observação, parecer, frequência ou nota/parecer de conselho.
- **Salvamento pendente**: edição ainda não confirmada de um lançamento. Possui contexto próprio e não pode ser aplicado a outro contexto.
- **Sessão**: vínculo autenticado do usuário com o sistema, verificado antes de qualquer conteúdo interno ser exibido.
- **Perfil de acesso**: conjunto de permissões por recurso que determina o que o usuário pode visualizar, criar, editar e excluir.
- **Mapa de acesso da navegação**: definição única que relaciona cada módulo/rota ao seu requisito de acesso; alimenta simultaneamente o menu lateral e o bloqueio de rota.
- **Listagem**: tela de consulta com filtros e conjunto de registros. Possui estado de primeiro carregamento, dados exibidos e atualização em segundo plano.
- **Relatório de auditoria**: documento que registra causas, evidências, telas avaliadas, resultados de teste de acesso e dívidas de segurança.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Em 20 repetições do cenário "digitar, apagar e digitar outro valor" com latência simulada de pelo menos 1 segundo, o campo não retorna ao valor anterior em nenhuma execução.
- **SC-002**: Em 100% dos lançamentos testados (todos os tipos listados em FR-009), o valor persistido corresponde ao último valor confirmado pelo usuário.
- **SC-003**: Nenhum valor é perdido em 10 de 10 trocas de disciplina, período ou aba realizadas com salvamento pendente.
- **SC-004**: Em 10 de 10 acessos sem sessão, o primeiro conteúdo visível é o login, sem menu, barra superior ou conteúdo interno.
- **SC-005**: Em 3 perfis distintos com permissões diferentes, nenhum módulo não autorizado aparece na navegação em nenhum momento do carregamento.
- **SC-006**: 100% das rotas restritas testadas bloqueiam o acesso direto por URL para perfil sem permissão, cobrindo ao menos uma rota de cada módulo restrito.
- **SC-007**: Cada uma das cinco telas prioritárias realiza exatamente uma busca ao ser aberta e nenhuma recarga automática nos 5 segundos seguintes.
- **SC-008**: Em 10 de 10 retornos a uma tela já carregada, os dados anteriores permanecem visíveis durante a atualização.
- **SC-009**: Em 10 de 10 trocas de filtro, somente a listagem é atualizada; filtros e contexto permanecem inalterados.
- **SC-010**: Nenhuma tela prioritária troca conteúdo por esqueleto de carregamento após o primeiro carregamento, em 10 navegações.
- **SC-011**: O relatório cobre 100% das telas de listagem auditadas e 100% dos módulos restritos, com causa e evidência para os três problemas.
- **SC-012**: Os dois itens de segurança de prioridade alta aparecem no relatório com proposta de solução e spec futura identificada.
- **SC-013**: Em 10 de 10 digitações sem sair do campo, nenhuma requisição é enviada e nenhum indicador de salvamento é exibido.
- **SC-014**: Em 10 de 10 focos seguidos de saída sem alteração, nenhuma requisição é enviada.
- **SC-015**: No build de produção, cada carregamento do Diário de Classe (turma, alunos, disciplinas, avaliações e frequência) é disparado uma única vez ao abrir a turma; eventual duplicidade apenas em desenvolvimento (StrictMode) fica documentada.

## Assumptions

- **Semântica de salvamento (refinada após teste do usuário)**: a gravação ocorre somente na confirmação (blur, Enter ou troca de contexto); não há auto-save durante a digitação. Valor confirmado igual ao último salvo/carregado não gera requisição. A correção garante que o valor não regride e que o último valor confirmado vence.
- **Contexto de reprodução**: a validação usa o ambiente de desenvolvimento em `localhost:3000` e, para a contagem de carregamentos, o build de produção em `next start` (porta alternativa).
- **Escopo de dados**: esta feature não cria tabelas, colunas, recursos de permissão nem alterações estruturais de dados.
- **Sem novas dependências**: a correção reutiliza os componentes e padrões existentes; a introdução de qualquer padrão novo exige aprovação prévia.
- **Autorização no servidor fora de escopo**: o bloqueio de rota desta entrega é de interface. A verificação de identidade no servidor e a remoção do acesso amplo para usuário sem perfil ficam documentadas como prioridade alta e serão tratadas em spec própria.
- **Usuário sem perfil**: o comportamento atual (acesso amplo) é preservado nesta entrega para não bloquear o fluxo de configuração inicial; o risco é registrado no relatório.
- **Listagens**: a prioridade desta entrega são Turmas, Alunos Matriculados, Quadro de Aulas, Usuários e Faturamento; as demais listagens com o mesmo padrão são corrigidas na sequência, e BNCC em segunda etapa.
- **Permissões**: as regras de acesso usam os recursos e códigos já existentes (`modulo.recurso`), sem criar novos.
- **Sessão válida**: considera-se sessão válida a sessão do provedor de autenticação ainda não expirada no navegador.
- **Sem redesenho**: a correção não altera layout, identidade visual, textos de negócio ou fluxos de cadastro.

## Dependencies

- Autenticação existente e contexto de escola/ano letivo.
- Modelo de perfis e permissões por recurso (`modulo.recurso`).
- Sistema de abas internas com manutenção de estado entre telas.
- Navegação lateral e telas de listagem existentes.
- Telas do Diário de Classe, Avaliações Numéricas, Avaliações por Indicadores, Parecer Descritivo, Frequência por Dia, Frequência por Aula e Conselho de Classe.
- Componentes oficiais do Design System (estados vazios, acesso negado, esqueletos de carregamento, feedback de salvamento).
- Relatório da feature como entregável documental.

## Out of Scope

- Verificação de identidade no servidor e remoção da dependência de identificador enviado pela interface.
- Alteração do comportamento de usuário sem vínculo de perfil (acesso amplo).
- Mudança da semântica de salvamento para confirmação exclusiva por botão.
- Redesenho visual de telas, componentes ou navegação.
- Novos módulos, telas, recursos de permissão ou alterações estruturais de dados.
- Correção de telas de BNCC nesta entrega (segunda etapa).
- Correção de defeitos não relacionados aos três sintomas descritos.
- Alteração de regras de cálculo acadêmico ou financeiro.

## Dívida de Segurança Registrada (prioridade alta — não alterar nesta entrega)

Os dois itens abaixo foram identificados durante a investigação e **não serão corrigidos nesta feature**. Devem constar do relatório como prioridade alta, com plano de remediação e spec própria.

1. **Usuário sem vínculo de perfil recebe acesso amplo.** Um usuário autenticado sem vínculo de perfil é tratado como configuração inicial e recebe acesso a todos os módulos. Proposta: negar por padrão; usuário sem perfil não acessa módulo algum; a configuração inicial passa a ser feita por superadmin ou por concessão explícita e auditada.
2. **Identidade do solicitante informada pela interface.** As operações de servidor recebem o identificador da pessoa a partir da interface e usam conexão com privilégios administrativos que ignora o isolamento por escola. Proposta: derivar a identidade no servidor a partir da sessão, resolver a pessoa pela escola, validar permissão em toda leitura e escrita e negar sem sessão; a conexão administrativa só é usada após a checagem.

Ambos exigem decisão de produto e migração de dados, e serão tratados em spec dedicada.
