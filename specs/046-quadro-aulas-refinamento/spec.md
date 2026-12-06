# Feature Specification: Quadro de Aulas — Refinamento do Preenchimento e Regras

**Feature Branch**: `046-quadro-aulas-refinamento`

**Created**: 2026-10-26

**Status**: Draft

**Input**: User description: "Gestão de Turmas > Quadro de Aulas: ajustes — formulário Novo Quadro inicia limpo (mesma solução de Alunos Matriculados); preenchimento da grade com popover compacto (máx. 2 cliques), professor automático quando único, remoção por lixeira; tabela sem rolagem lateral em 1366×768 com truncamento e tooltip; card Aulas Extras só com sábado na configuração da turma E sábado letivo no calendário da etapa; componente de horas/minutos como combobox digitável; validação das datas do quadro contra o calendário da etapa."

## Product Experience Principles Applied *(mandatory)*

### Applied Principles

- **PE-101** — A tela mantém um único objetivo: montar a grade semanal da turma com o menor esforço possível; o refinamento elimina etapas que não contribuem para esse objetivo.
- **PE-102** — A grade precisa comunicar de imediato o que está preenchido, o que está vazio e o que está fora das regras do calendário, sem exigir interpretação.
- **PE-103** — A ação principal de cada célula (atribuir/alterar aula) passa a ser a única ação disponível no popover, removendo botões concorrentes.
- **PE-201** — Os campos de vigência, turma e tempo de aula permanecem no topo; a grade e as aulas extras seguem a ordem natural de configuração, com as regras de calendário exibidas junto ao campo que as utiliza.
- **PE-204** — Disciplina e professor aparecem agrupados no mesmo popover, e o campo Professor só é exibido quando realmente acrescenta uma decisão.
- **PE-205** — A informação densa da grade é revelada progressivamente: nomes truncados na célula com o texto completo sob demanda em tooltip.
- **PE-301** — A tela continua sendo de Cadastro/Edição, agora com uma grade editável mais direta, sem transformar o fluxo em wizard.
- **PE-401** — A remoção de uma aula feita pelo próprio popover é reversível pelo contexto da edição e não exige confirmação adicional; bloqueios por uso no Diário seguem a regra existente e são explicados.
- **PE-402** — Datas fora do calendário, conflitos de professor e demais impedimentos informam o motivo e o intervalo permitido, em vez de simplesmente recusar a ação.
- **PE-403** — Atribuição, alteração e remoção de aula no popover dão retorno imediato, e o popover fecha assim que a escolha é concluída.
- **PE-501** — Células vazias e o card de Aulas Extras ausente comunicam o próximo passo ou o motivo da ausência, sem telas mudas.
- **PE-602** — A grade se adapta à largura disponível, priorizando caber em desktop 1366×768; a rolagem horizontal fica restrita a telas muito estreitas.
- **PE-604** — A prioridade da informação permanece: horário e dias visíveis primeiro, conteúdo da aula com truncamento, detalhes sob tooltip.
- **PE-704** — O fluxo de preenchimento é reduzido de três cliques para no máximo dois, com o professor já resolvido quando não há ambiguidade.
- **PE-902** — O popover, o combobox de horário e a remoção são operáveis por teclado (Tab, setas, Enter e Esc), mantendo o foco previsível.
- **PE-904** — Células preenchidas, vazias, em conflito e fora do calendário comunicam claramente seu estado.
- **PE-905** — Mensagens usam linguagem direta e orientam a correção, incluindo a faixa permitida de datas.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Novo Quadro de Aulas sempre começa limpo (Priority: P1)

A secretária abre "Novo Quadro de Aulas" pela primeira vez, volta para a listagem, salva um quadro e retorna ao cadastro. Em todas as aberturas do modo de criação, os campos — incluindo Turma, Período, tempo de aula, intervalos, grade e aulas extras — estão vazios, sem herdar dados de uma criação ou edição anterior.

**Why this priority**: Dados residuais induzem a erro e podem gerar quadro no período ou turma errados. É a base de confiança do fluxo.

**Independent Test**: Abrir o cadastro, preencher campos, voltar à listagem, abrir "Novo Quadro de Aulas" novamente e confirmar que todos os campos estão vazios; repetir após salvar um quadro.

**Acceptance Scenarios**:

1. **Given** o cadastro em modo de criação com campos preenchidos, **When** o usuário clica em "Voltar" e abre "Novo Quadro de Aulas" novamente, **Then** Turma, Data Inicial, Data Final, Tempo de Aula, Intervalos, grade gerada, conflitos e Aulas Extras estão vazios.
2. **Given** um quadro recém-salvo com retorno automático à listagem, **When** o usuário abre "Novo Quadro de Aulas", **Then** o formulário inicia limpo.
3. **Given** o cadastro em modo de edição, **When** o usuário retorna à listagem e abre um "Novo Quadro de Aulas", **Then** nenhum dado do quadro editado permanece.
4. **Given** que o usuário saiu do cadastro sem salvar e depois retorna ao mesmo modo de criação, **Then** o formulário está limpo, conforme o mesmo comportamento já aplicado em Alunos Matriculados.

---

### User Story 2 - Preencher a grade em no máximo dois cliques (Priority: P1)

O gestor clica em uma célula vazia, escolhe a disciplina no popover compacto e a célula é preenchida imediatamente. Quando a disciplina tem um único professor vinculado, ele é preenchido automaticamente; quando tem mais de um, o campo Professor aparece logo abaixo e a célula é concluída ao escolher o professor. Clicar em uma célula já preenchida abre o mesmo popover com os valores atuais, e a lixeira remove a aula.

**Why this priority**: É o ganho central de produtividade; reduz o esforço repetitivo de montagem da grade e elimina ações desnecessárias.

**Independent Test**: Em uma turma com disciplina de professor único, preencher uma célula em dois cliques; em uma disciplina com dois professores, confirmar o campo adicional; alterar e remover uma aula pelo mesmo popover.

**Acceptance Scenarios**:

1. **Given** uma célula vazia, **When** o usuário clica nela, **Then** abre um popover sobre a célula com o campo Disciplina, sem os botões "Atribuir" e "Concluir".
2. **Given** o popover aberto em uma célula vazia, **When** o usuário seleciona uma disciplina com um único professor vinculado na turma, **Then** o professor é preenchido automaticamente, a célula é salva e o popover fecha.
3. **Given** o popover aberto, **When** o usuário seleciona uma disciplina com mais de um professor vinculado na turma, **Then** o campo Professor é exibido após a disciplina e a célula só é salva quando o professor é escolhido, fechando o popover em seguida.
4. **Given** uma célula já preenchida, **When** o usuário clica nela, **Then** o popover abre com disciplina e professor atuais preenchidos, permitindo alterá-los.
5. **Given** uma célula preenchida com o popover aberto, **When** o usuário clica na lixeira, **Then** a aula é removida, a célula volta a ficar vazia e o popover fecha, sem confirmação adicional.
6. **Given** o popover aberto, **When** o usuário pressiona Esc ou clica fora, **Then** o popover fecha sem alterar a célula.
7. **Given** uma atribuição que gere conflito de horário de professor entre turmas, **When** a célula é salva, **Then** o sistema aplica a regra de conflito existente, sinaliza a célula e impede a conclusão inválida.

---

### User Story 3 - Grade sem rolagem lateral em desktop (Priority: P2)

A secretária abre o quadro em um notebook 1366×768 com todas as aulas preenchidas. A grade cabe na largura da tela, o horário permanece fixo à esquerda e os nomes longos de disciplina e professor aparecem truncados com reticências; ao passar o mouse, o nome completo é exibido em tooltip.

**Why this priority**: A rolagem lateral causada pelo conteúdo dificulta a leitura cruzada de dias e horários e torna a edição mais lenta.

**Independent Test**: Abrir um quadro com todos os dias e aulas preenchidas em 1366×768 e confirmar ausência de rolagem horizontal, truncamento e tooltips.

**Acceptance Scenarios**:

1. **Given** a grade com todos os dias e horários preenchidos, **When** exibida em 1366×768, **Then** cabe na largura disponível sem rolagem horizontal.
2. **Given** nomes de disciplina ou professor maiores que a célula, **When** renderizados, **Then** são truncados com reticências e o texto completo aparece em tooltip ao passar o mouse.
3. **Given** rolagem vertical ou navegação em tela menor, **When** o usuário percorre a grade, **Then** a coluna de horário permanece fixa à esquerda.
4. **Given** uma tela muito estreita que não comporte a grade, **When** a rolagem horizontal for inevitável, **Then** ela é o último recurso e não é provocada pelo conteúdo preenchido.

---

### User Story 4 - Aulas Extras somente quando o sábado é realmente letivo (Priority: P2)

A coordenação configura a turma de segunda a sexta; mesmo com sábados cadastrados no calendário, o card "Aulas Extras" não aparece. Ao marcar sábado nos dias de funcionamento da turma e existir ao menos um sábado letivo no calendário da etapa, o card passa a aparecer com as datas correspondentes. Se o sábado for removido da configuração ou o calendário mudar, a visibilidade acompanha.

**Why this priority**: O card exibido indevidamente polui a tela e sugere aulas em dias que não existem para a turma.

**Independent Test**: Alternar o sábado na configuração da turma e o sábado letivo no calendário, reabrindo o quadro e conferindo o card e a coluna de sábado.

**Acceptance Scenarios**:

1. **Given** a turma sem sábado nos dias de funcionamento e o calendário da etapa com sábados letivos, **When** o quadro é aberto, **Then** o card "Aulas Extras" não é exibido.
2. **Given** a turma com sábado nos dias de funcionamento e o calendário da etapa sem sábados letivos, **When** o quadro é aberto, **Then** o card "Aulas Extras" não é exibido.
3. **Given** a turma com sábado configurado e ao menos um sábado letivo no calendário da etapa, **When** o quadro é aberto, **Then** o card "Aulas Extras" é exibido com as datas de sábado letivo aplicáveis.
4. **Given** a turma com sábado configurado, **When** um novo sábado letivo é criado no calendário e o quadro é reaberto, **Then** o card passa a considerá-lo sem necessidade de recriar o quadro.
5. **Given** o card exibido, **When** o sábado é removido da configuração da turma ou deixa de existir no calendário, **Then** o card deixa de aparecer na próxima abertura.
6. **Given** a grade semanal, **When** renderizada, **Then** a coluna de sábado só aparece se a turma tiver sábado nos dias de funcionamento.

---

### User Story 5 - Horário como combobox digitável (Priority: P3)

Ao cadastrar um intervalo, o usuário abre o campo de horário e pode digitar diretamente hora e minutos ou escolher na lista, sem precisar percorrer listas longas.

**Why this priority**: Melhora a eficiência de um preenchimento secundário, sem bloquear o fluxo principal.

**Independent Test**: Abrir o campo de horário de um intervalo, digitar "08:15", confirmar; repetir escolhendo apenas pela lista.

**Acceptance Scenarios**:

1. **Given** o campo de horário fechado, **When** o usuário clica, **Then** o combobox abre com o campo de digitação focado e a lista de horas e minutos disponível.
2. **Given** o combobox aberto, **When** o usuário digita um horário válido no formato hora:minuto, **Then** o valor é aceito e pode ser confirmado.
3. **Given** o combobox aberto, **When** o usuário seleciona hora e minuto na lista, **Then** o valor é preenchido da mesma forma.
4. **Given** um valor inválido (hora ou minuto fora da faixa, ou formato incompleto), **When** o usuário tenta confirmar, **Then** o campo mantém o valor anterior ou indica o formato esperado, sem gravar horário inválido.
5. **Given** o combobox aberto, **When** o usuário usa apenas o teclado, **Then** consegue navegar, selecionar e fechar com Enter/Esc.

---

### User Story 6 - Vigência limitada ao calendário da etapa (Priority: P1)

Ao definir as datas do quadro, o usuário só consegue escolher datas dentro do intervalo do calendário da etapa da turma. O campo informa a faixa permitida e bloqueia datas fora dela. Se um quadro já existente estiver fora do calendário, o sistema sinaliza a inconsistência em vez de aceitá-la silenciosamente.

**Why this priority**: Evita quadros com vigência incoerente com o calendário escolar, o que afeta frequência, diário e rendimento.

**Independent Test**: Selecionar uma turma com calendário definido e tentar escolher datas antes do início e depois do fim; abrir um quadro legado fora da faixa e conferir o alerta.

**Acceptance Scenarios**:

1. **Given** uma turma cujo calendário da etapa inicia em 16/02/2026 e termina em 10/12/2026, **When** o usuário abre o cadastro, **Then** a faixa permitida é informada e as datas fora dela ficam bloqueadas.
2. **Given** a faixa permitida exibida, **When** o usuário tenta escolher uma data anterior ou posterior, **Then** a data não é aceita e a mensagem orienta a faixa permitida.
3. **Given** as datas inicial e final preenchidas, **When** a data final é anterior à inicial, **Then** o sistema impede o salvamento com mensagem clara.
4. **Given** um quadro existente com data fora do intervalo do calendário da etapa, **When** o quadro é aberto para edição, **Then** o sistema exibe sinalização de inconsistência e não permite salvar sem corrigir as datas.
5. **Given** um quadro existente fora do intervalo, **When** a listagem é exibida, **Then** o registro é identificado como inconsistente com o calendário.

### Edge Cases

- Turma sem calendário aplicável à etapa: o sistema usa o ano letivo como limite e informa que não há calendário específico para a etapa.
- Turma multietapa: a faixa permitida considera os calendários de todas as etapas vinculadas (menor início e maior término entre os aplicáveis).
- Disciplina sem nenhum professor vinculado na turma: a célula é salva sem professor e exibe indicação de ausência, mantendo o dado consistente com o cadastro da turma.
- Professor removido da turma depois de já atribuído: a célula mantém o registro existente, mas a edição passa a oferecer apenas os professores atualmente vinculados.
- Conflito de professor identificado durante a atribuição: a célula é sinalizada com a mensagem no padrão existente e o salvamento do quadro permanece bloqueado até a correção.
- Remoção de aula já utilizada no Diário de Classe: aplica-se a regra de bloqueio existente para aulas extras/Diário, com mensagem orientando a excluir a frequência primeiro.
- Sábado letivo fora da vigência do quadro: não aparece no card, pois o card lista apenas dias dentro do período do quadro.
- Mudança de turma no formulário: os limites de calendário, a coluna de sábado e o card de Aulas Extras são recalculados para a nova turma, descartando configurações da turma anterior.
- Quadro legado sem data inicial ou final: continua carregando, com sinalização de inconsistência e exigência de correção antes de salvar.
- Intervalo digitado com horário final menor ou igual ao inicial: impede a geração e o salvamento, como hoje, com mensagem objetiva.

## Requirements *(mandatory)*

### Functional Requirements

**Formulário limpo**

- **FR-001**: O modo de criação ("Novo Quadro de Aulas") MUST iniciar com todos os campos vazios, incluindo Turma, Ano Letivo (quando aplicável), Data Inicial, Data Final, Tempo de Aula, Intervalos, grade gerada, células preenchidas, conflitos e Aulas Extras.
- **FR-002**: O formulário MUST ser limpo quando o cadastro deixa de ser a tela ativa **da rota do Quadro de Aulas** (ao usar "Voltar", após salvar ou ao fechar a aba interna), mas MUST ser preservado ao alternar para outro módulo e voltar. A limpeza só ocorre quando `tabActive` fica falso **e** o `pathname` é a listagem do módulo.
- **FR-003**: O modo de edição MUST continuar carregando o quadro selecionado, e a limpeza não pode apagar dados de uma edição em andamento antes de o usuário sair da tela.
- **FR-004**: Ao abrir uma nova criação depois de uma edição, nenhum estado da edição anterior (turma, datas, intervalos, grade, extras) MUST permanecer.

**Preenchimento da grade**

- **FR-005**: Clicar em uma célula vazia MUST abrir um popover compacto posicionado sobre a célula, contendo o campo Disciplina.
- **FR-006**: Os botões "Atribuir" e "Concluir" MUST ser removidos do fluxo de preenchimento da célula.
- **FR-007**: Ao selecionar a disciplina, o sistema MUST verificar os professores vinculados ativos da disciplina na turma.
- **FR-008**: Se houver exatamente um professor vinculado, o professor MUST ser preenchido automaticamente, a célula MUST ser salva e o popover MUST fechar.
- **FR-009**: Se houver mais de um professor vinculado, o campo Professor MUST aparecer logo após a Disciplina no mesmo popover, e a célula MUST ser salva ao selecionar o professor, fechando o popover.
- **FR-010**: Se não houver professor vinculado, a célula MUST ser salva sem professor e MUST exibir a indicação de ausência de professor.
- **FR-011**: Clicar em uma célula preenchida MUST abrir o mesmo popover com disciplina e professor atuais selecionados, permitindo alteração.
- **FR-012**: O popover MUST conter uma ação de lixeira que remove a aula daquela célula, devolvendo-a ao estado vazio, sem confirmação adicional.
- **FR-013**: O popover MUST fechar ao concluir a atribuição, ao remover a aula, ao pressionar Esc ou ao clicar fora dele, sem alterar a célula nos dois últimos casos.
- **FR-014**: Ao atribuir ou alterar o professor, o sistema MUST aplicar a validação de conflito de horário entre turmas já existente, incluindo a consideração de sobreposição de vigência, e MUST impedir o salvamento do quadro enquanto houver conflito.
- **FR-015**: A remoção de uma aula MUST respeitar a regra de bloqueio existente quando a aula já tiver sido utilizada no Diário de Classe/Aulas Extras, exibindo a orientação correspondente.

**Tabela**

- **FR-016**: A grade MUST caber na largura da tela em desktop 1366×768, com todos os dias configurados e as células preenchidas, sem gerar rolagem horizontal.
- **FR-017**: O conteúdo de disciplina e professor em cada célula MUST ser truncado com reticências quando exceder o espaço disponível.
- **FR-018**: O nome completo de disciplina e professor MUST ser exibido em tooltip ao passar o mouse sobre a célula.
- **FR-019**: A coluna de horário MUST permanecer fixa à esquerda durante a rolagem vertical e horizontal.
- **FR-020**: A rolagem horizontal MUST existir apenas quando a largura da tela for insuficiente para a grade, nunca como consequência do conteúdo preenchido.

**Aulas Extras**

- **FR-021**: O card "Aulas Extras" MUST ser exibido somente quando a turma tiver Sábado selecionado nos dias de funcionamento E existir ao menos um sábado letivo aplicável no calendário da etapa da turma.
- **FR-022**: O card MUST NOT ser exibido quando a turma não tiver sábado configurado, mesmo que o calendário tenha sábados letivos.
- **FR-023**: O card MUST NOT ser exibido quando a turma tiver sábado configurado, mas o calendário da etapa não tiver sábados letivos.
- **FR-024**: O card MUST listar apenas os sábados letivos aplicáveis que estejam dentro da vigência do quadro.
- **FR-025**: A condição de exibição MUST ser recalculada a cada abertura/carregamento do quadro e ao trocar a turma, refletindo mudanças na configuração da turma ou no calendário sem exigir recriação do quadro.
- **FR-026**: A coluna de Sábado na grade semanal MUST aparecer somente quando a turma tiver Sábado nos dias de funcionamento.
- **FR-027**: A detecção de sábado letivo MUST considerar eventos de dia letivo do calendário aplicável à(s) etapa(s) da turma, incluindo turmas multietapa.

**Componente de horário**

- **FR-028**: O campo de hora/minuto dos intervalos MUST funcionar como combobox: ao abrir, permite digitação direta de hora e minutos e, simultaneamente, apresenta listas de seleção.
- **FR-029**: O combobox MUST aceitar horário válido no formato hora:minuto e MUST rejeitar valores fora da faixa ou incompletos, sem gravar horário inválido.
- **FR-030**: O combobox MUST ser operável por mouse, toque e teclado, com foco visível e fechamento por Enter/Esc.
- **FR-031**: O componente MUST manter o padrão visual e de acessibilidade do Design System, podendo ser reutilizado por outros campos de horário do sistema.

**Validação de datas**

- **FR-032**: A Data Inicial e a Data Final do quadro MUST ser limitadas ao intervalo do calendário aplicável à etapa da turma.
- **FR-033**: A interface MUST exibir a faixa permitida no formato "Selecione uma data entre DD/MM/AAAA e DD/MM/AAAA, conforme o calendário da etapa".
- **FR-034**: Datas fora da faixa MUST ser bloqueadas na seleção e MUST NOT ser aceitas no salvamento.
- **FR-035**: Quadros existentes com datas fora do intervalo do calendário MUST ser sinalizados na edição e na listagem, e o salvamento MUST ser bloqueado até a correção.
- **FR-036**: Na ausência de calendário aplicável à etapa, o sistema MUST usar o ano letivo como limite e informar essa condição.
- **FR-037**: Em turmas multietapa, a faixa permitida MUST considerar a união dos calendários aplicáveis (menor data inicial e maior data final).

**Correção pós-QA — formulário, datas e atividades complementares (2026-12-06)**

- **FR-038**: Alternar para outro módulo e voltar à aba do Quadro de Aulas MUST preservar o cadastro em andamento; o reset MUST NOT ser disparado pela troca de módulo.
- **FR-039**: Apagar o texto do `DatePicker` MUST limpar a data interna e exibir o placeholder; uma data visível não pode permanecer enquanto `value` está vazio.
- **FR-040**: Em turma **puramente** de Atividade Complementar (`tipos_turma = ['Atividade Complementar']`), o Quadro MUST oferecer as atividades do catálogo INEP configuradas em `atividade_complementar_1..6` no lugar das disciplinas.
- **FR-041**: Em turmas curriculares ou mistas, o Quadro MUST continuar oferecendo disciplinas, sem alterar o comportamento existente.
- **FR-042**: A grade e as Aulas Extras MUST persistir `atividade_complementar_codigo` (5 dígitos) como alternativa a `disciplina_id`, com exclusividade entre os dois campos.
- **FR-043**: Os professores disponíveis para uma atividade MUST ser filtrados por `turmas_profissionais.atividades_ids`; para disciplinas, por `disciplinas_ids`.
- **FR-044**: A reabertura de um quadro salvo MUST reconstruir corretamente o item (disciplina ou atividade) e o professor em cada célula/extra.
- **FR-045**: O Frequência/Diário de Classe MUST NOT ser estendido para atividades nesta correção; a mudança é restrita ao Quadro de Aulas.

**Correção pós-QA — encoding e Aulas Extras (2026-12-06)**

- **FR-046**: Os rótulos dos dias de funcionamento MUST ser comparados por normalização (sem acento, sem diferenciação de caixa e sem sufixo `-feira`), sem literais acentuados duplicados, para que `Sábado` e `Terça-feira` sejam reconhecidos tanto na geração da grade quanto na elegibilidade das Aulas Extras.
- **FR-047**: O cadastro MUST derivar `temSabadoTurma` do contexto do calendário e, como fallback, da configuração da turma já carregada, mantendo card, dica e coluna de sábado consistentes mesmo antes do contexto responder.
- **FR-048**: O arquivo `src/lib/actions/quadro-aulas.ts` MUST permanecer em UTF-8 íntegro; textos de erro e comentários não podem exibir caracteres duplicados (`Ã¡`, `Ã§`, etc.).

**Correção pós-QA — sábado fixo, substituição e frequência de extras (2026-12-06)**

- **FR-049**: A coluna de sábado da grade MUST representar uma programação fixa aplicada somente aos sábados `dia_letivo` aplicáveis à etapa dentro da vigência do quadro; sábados sem evento não geram aulas.
- **FR-050**: Se um sábado letivo tiver ao menos uma aula extra ativa, a programação daquele dia MUST ser a das Aulas Extras, substituindo a grade de sábado; data extra vazia MUST NOT substituir a grade.
- **FR-051**: O card da grade MUST exibir aviso com a regra de precedência e o cabeçalho de sábado MUST ter tooltip explicativo; cada data do card de Aulas Extras MUST exibir badge “Substitui a grade” ou “Segue a grade”, sem `ConfirmDialog` de duplicidade.
- **FR-052**: `registrarFrequenciaAula`/`registrarFrequenciaAulaLote` MUST resolver a disciplina tanto em `quadro_aulas_horarios` quanto em `quadro_aulas_extras_horarios`, validando que o horário pertence à turma.
- **FR-053**: Boletim, Rendimento e estatísticas do Diário MUST considerar as frequências de aulas extras ativas; sábados `dia_letivo` MUST entrar no total de dias letivos do Diário.
- **FR-054**: `saveExtrasDoQuadro` MUST preservar os IDs das aulas extras inalteradas e bloquear alteração/remoção quando houver frequência registrada.

### Key Entities *(include if feature involves data)*

- **Quadro de Aulas**: vigência (data inicial/final), turma, ano letivo, tempo de aula, intervalos e status; agora validado contra o calendário da etapa.
- **Horário do Quadro**: célula da grade semanal com dia, horário inicial/final, **disciplina ou atividade complementar** e professor; pode ser criado, alterado ou removido pelo popover.
- **Configuração da Turma**: dias de funcionamento (incluindo ou não Sábado), turnos e etapas vinculadas; define colunas da grade, elegibilidade das Aulas Extras e o modo disciplina × atividade.
- **Atividade Complementar da Turma**: códigos de 5 dígitos em `atividade_complementar_1..6`, resolvidos pelo catálogo INEP; usados apenas em turmas complementares puras.
- **Calendário da Etapa**: intervalo de vigência e eventos de dia letivo; define os limites de datas do quadro e os sábados letivos elegíveis.
- **Data Extra / Aula Extra**: bloco de dia letivo extra com intervalos e aulas; só é oferecido quando as condições de sábado são atendidas.
- **Intervalo**: faixa de hora/minuto que pausa a geração da grade; passa a ser preenchida por combobox digitável.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Em 100% das aberturas do modo de criação (após Voltar, após salvar e após editar), todos os campos e estados derivados começam vazios, verificado por checklist de 10 campos.
- **SC-002**: Preencher uma aula exige no máximo 2 cliques quando a disciplina tem um professor e no máximo 3 quando tem mais de um, sem os botões "Atribuir"/"Concluir" presentes.
- **SC-003**: Em resolução 1366×768 com a grade totalmente preenchida, não há rolagem horizontal; nomes longos exibem reticências e tooltip com o texto completo.
- **SC-004**: O card "Aulas Extras" e a coluna de Sábado aparecem apenas nos cenários em que turma e calendário atendem simultaneamente às condições, com 0 falsos positivos nos quatro cenários de teste (sábado sim/não × calendário sim/não).
- **SC-005**: A visibilidade do card e da coluna é atualizada após alteração da turma ou do calendário, sem recriar o quadro, em 100% dos casos testados.
- **SC-006**: O preenchimento de intervalo aceita digitação válida e seleção em lista, rejeitando 100% dos horários inválidos testados.
- **SC-007**: Datas fora do calendário da etapa são bloqueadas em 100% das tentativas, e a faixa permitida é exibida de forma legível; quadros legados fora da faixa são sinalizados e não podem ser salvos sem correção.
- **SC-008**: As validações existentes de permissão, escola, conflito de professor, sobreposição de vigência e uso no Diário continuam sendo aplicadas em 100% dos salvamentos.
- **SC-009**: Em turma puramente complementar, 100% das aulas salvas reabrem com a atividade correta; em turmas curriculares/mistas, 100% das aulas continuam reabrindo com a disciplina. Alternar de módulo e voltar preserva o formulário em 100% dos testes.

## Assumptions

- "Salvar a célula" significa confirmar a atribuição no estado do quadro em edição; a persistência definitiva continua acontecendo no botão "Salvar Quadro de Aulas", como no fluxo atual.
- A limpeza do formulário detecta a desativação da entrada no sistema de abas com keep-alive, porém só quando a rota ativa é a listagem do Quadro de Aulas; assim, edições e criações em andamento sobrevivem à troca de módulo.
- Turmas complementares **puras** são `tipos_turma` contendo apenas “Atividade Complementar”; turmas mistas mantêm o fluxo por disciplinas.
- O calendário aplicável à etapa é o(s) calendário(s) do ano letivo da turma cujo campo de etapas inclui a etapa principal ou qualquer etapa multietapa; quando não há correspondência, usa-se o ano letivo.
- A faixa permitida em turmas multietapa usa o menor início e o maior término entre os calendários aplicáveis.
- Sábado letivo elegível é um evento de dia letivo que cai em sábado, aplicável à etapa, dentro da vigência do quadro; sábados fora do período não geram card nem bloco.
- A célula pode permanecer sem professor quando a disciplina não tem profissional vinculado; a ausência é indicada visualmente e não bloqueia o salvamento.
- A remoção de aula no popover não pede confirmação adicional; quando a aula já estiver em uso no Diário, aplica-se o bloqueio já existente com mensagem orientativa.
- Quadros com data fora do calendário continuam visíveis na listagem, porém sinalizados e impossibilitados de salvar até correção.
- A feature original não previa migração. A correção pós-QA adiciona `atividade_complementar_codigo` em `quadro_aulas_horarios` e `quadro_aulas_extras_horarios` via `supabase-migrations/patch_quadro_aulas_atividades_complementares.sql` (aplicar no SQL Editor).
- As regras de permissão, escopo de escola, auditoria e conflito de professor permanecem as já implementadas.
