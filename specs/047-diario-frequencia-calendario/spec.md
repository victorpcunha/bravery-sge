# Feature Specification: Diário de Classe — Dias Letivos do Calendário da Etapa e KPIs

**Feature Branch**: `047-diario-frequencia-calendario`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "Diário de Classe: frequência por dia, validação do calendário e KPIs — listar todos os dias letivos do mês que pertencem ao calendário da etapa da turma, respeitando início/fim do calendário e os dias de funcionamento da turma; sem corte no meio do mês; mensagem de ausência só quando o mês realmente não tem dias letivos, com atalho para Calendários; KPI do mês igual à quantidade listada e KPI total do período igual à soma dos bimestres do calendário; ambos com a mesma função de cálculo da tela de Calendários; Quadro de Aulas não aceita datas fora do calendário e sinaliza quadros já existentes fora do intervalo."

## Product Experience Principles Applied *(mandatory)*

### Applied Principles

- **PE-101** — A aba Frequência por Dia tem um único objetivo: registrar e consultar a frequência nos dias que realmente existem para a turma. Dias que não pertencem ao calendário da etapa deixam de poluir a tarefa.
- **PE-102** — Título, mês selecionado e KPIs comunicam de imediato o escopo (mês, etapa e total do período), sem exigir que o usuário deduza por que certos dias aparecem ou faltam.
- **PE-201** — Os KPIs de dias letivos ficam antes da lista, pois condicionam a leitura e a conferência dos lançamentos.
- **PE-202** — O KPI do mês e o total do período permanecem visíveis acima da lista, sem exigir rolagem para entender a cobertura do mês.
- **PE-402** — Mensagens de data fora do calendário explicam o motivo e informam a faixa permitida, em vez de apenas recusar a seleção.
- **PE-501** — O estado vazio de mês sem dias letivos orienta o próximo passo e oferece atalho direto para o cadastro de calendários.
- **PE-502** — A ausência de dias é diferenciada de falha de carregamento ou de filtro sem resultado, para não induzir o usuário a procurar um problema inexistente.
- **PE-601** — A conferência e o lançamento continuam possíveis no celular, com o seletor de dia e os KPIs adaptados.
- **PE-801** — O resumo numérico (KPIs) acompanha a lista detalhada por dia, cada um cumprindo um papel distinto.
- **PE-804** — A navegação por mês evidencia a evolução dos dias letivos ao longo do ano letivo, inclusive após o primeiro bimestre.
- **PE-901** — Dias indisponíveis ou fora do calendário não são comunicados apenas por cor; recebem texto, tooltip ou estado explícito.
- **PE-904** — Células futuras, fora do período da matrícula e fora do calendário comunicam claramente por que não podem ser editadas.
- **PE-905** — As mensagens usam linguagem simples e orientam a correção, incluindo a faixa de datas permitida.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Frequência por Dia lista exatamente os dias letivos da etapa no mês (Priority: P1)

O professor abre o Diário de Classe de uma turma e seleciona um mês. A aba Frequência por Dia mostra todos os dias letivos daquele mês conforme o calendário da etapa da turma, começando no primeiro dia letivo e terminando no último, sem dias anteriores ao início do calendário, sem dias posteriores ao término e sem corte no meio do mês. Os dias de funcionamento da turma também são respeitados: por exemplo, sábado só aparece quando a turma funciona no sábado e o calendário marca aquele sábado como letivo.

**Why this priority**: A lista é a base de todo o lançamento de frequência. Dias indevidos geram lançamentos em datas que não existem para a turma; dias faltantes impedem o registro e distorcem os indicadores.

**Independent Test**: Selecionar meses no início, no meio e no fim do calendário de uma etapa, além de um mês posterior ao primeiro bimestre, e conferir a lista dia a dia contra o calendário da etapa e os dias de funcionamento da turma.

**Acceptance Scenarios**:

1. **Given** um calendário de etapa com início em 16/02/2026 e término em 10/12/2026, **When** o usuário seleciona fevereiro, **Then** a lista começa em 16/02 e não exibe nenhum dia de 1 a 15/02.
2. **Given** o mesmo calendário, **When** o usuário seleciona dezembro, **Then** a lista termina em 10/12 e não exibe nenhum dia de 11/12 em diante.
3. **Given** um mês com dias letivos, **When** a lista é exibida, **Then** todos os dias letivos daquele mês aparecem, sem truncamento, paginação ou corte no meio do mês.
4. **Given** um mês posterior ao primeiro bimestre (por exemplo, setembro), **When** o usuário o seleciona, **Then** os dias letivos do mês são listados normalmente, com o mesmo critério dos meses do primeiro bimestre.
5. **Given** uma turma que não funciona aos sábados e um calendário com um sábado marcado como letivo, **When** o usuário abre o mês correspondente, **Then** aquele sábado não aparece na lista.
6. **Given** uma turma que funciona aos sábados e um calendário com sábado letivo, **When** o usuário abre o mês correspondente, **Then** o sábado letivo aparece na lista.
7. **Given** uma turma que funciona aos sábados, mas o calendário não marca nenhum sábado letivo no mês, **When** o usuário abre o mês, **Then** nenhum sábado aparece.
8. **Given** um dia marcado como recesso ou não letivo no calendário, **When** o mês é exibido, **Then** esse dia não integra a lista, mesmo que seja um dia útil da semana.
9. **Given** um dia útil dentro da vigência do calendário e dos dias de funcionamento da turma, **When** o mês é exibido, **Then** o dia aparece na lista.

---

### User Story 2 - KPIs de dias letivos batem com a lista e com a tela de Calendários (Priority: P1)

Ao lado da lista, o professor vê o KPI "Dias letivos no mês" e o KPI "Total do período". O primeiro é exatamente a quantidade de dias exibidos na aba. O segundo é a soma dos dias letivos dos períodos avaliativos (bimestres) do calendário da etapa. Os dois números seguem a mesma regra de cálculo usada na tela de Calendários, de modo que, para a mesma etapa e o mesmo ano letivo, os totais das duas telas coincidem.

**Why this priority**: KPIs divergentes entre telas minam a confiança no sistema e impedem a conferência entre o planejamento do calendário e a operação do diário.

**Independent Test**: Comparar, mês a mês e no total, os números do Diário de Classe com os badges mensais e o KPI de dias letivos da tela de Calendários para a mesma etapa e ano letivo; alterar um evento no calendário e reconferir.

**Acceptance Scenarios**:

1. **Given** um mês com 18 dias listados na aba, **When** o usuário confere o KPI "Dias letivos no mês", **Then** ele exibe 18.
2. **Given** a troca de mês, **When** a nova lista é carregada, **Then** o KPI do mês é atualizado para a quantidade exata de dias da nova lista.
3. **Given** a tela de Calendários com um badge de "20 dias letivos" para um mês da etapa, **When** o usuário abre o mesmo mês no Diário de Classe, **Then** o KPI do mês e a quantidade de dias listados correspondem aos 20 dias do calendário aplicáveis à turma.
4. **Given** o KPI "Total do período" do Diário de Classe, **When** comparado ao total de dias letivos da tela de Calendários para a mesma etapa e ano letivo, **Then** os valores são iguais.
5. **Given** um evento de dia letivo, recesso ou não letivo incluído ou removido no calendário da etapa, **When** o Diário de Classe é reaberto, **Then** a lista e os dois KPIs refletem a mudança sem qualquer ajuste manual.
6. **Given** que a tela de Calendários calcula o total por período avaliativo, **When** o Diário exibe o KPI "Total do período", **Then** ele usa o mesmo critério de dias letivos, sem uma segunda regra de cálculo.
7. **Given** uma turma que não funciona aos sábados e um mês com um sábado letivo no calendário, **When** o usuário confere a lista e o KPI do mês, **Then** o sábado não é contado em nenhum dos dois e a tela explica que a diferença em relação ao calendário decorre dos dias de funcionamento da turma.

---

### User Story 3 - Mensagem de ausência de dias com atalho para Calendários (Priority: P2)

Quando o mês selecionado realmente não possui nenhum dia letivo no calendário da etapa, a aba exibe uma mensagem clara de ausência e um atalho direto para Gestão Acadêmica > Estrutura Acadêmica > Calendários. A mensagem não aparece em meses que possuem dias letivos, nem durante o carregamento.

**Why this priority**: Hoje a mensagem pode aparecer indevidamente e esconder dias que deveriam ser lançados; quando é legítima, o usuário precisa saber onde corrigir o calendário.

**Independent Test**: Selecionar um mês integralmente fora da vigência do calendário e um mês com dias letivos; confirmar que a mensagem aparece somente no primeiro caso e que o atalho leva à tela de Calendários.

**Acceptance Scenarios**:

1. **Given** um mês sem nenhum dia letivo no calendário da etapa, **When** o usuário o seleciona, **Then** a mensagem "Nenhum dia letivo encontrado para este mês" é exibida.
2. **Given** a mensagem exibida, **When** o usuário aciona o atalho, **Then** é levado a Gestão Acadêmica > Estrutura Acadêmica > Calendários.
3. **Given** um mês com ao menos um dia letivo, **When** o usuário o seleciona, **Then** a mensagem de ausência não é exibida em nenhum momento.
4. **Given** que os dados do mês ainda estão sendo carregados, **When** a aba é aberta, **Then** a mensagem de ausência não é exibida antes da conclusão do carregamento.
5. **Given** um calendário não configurado para a etapa, **When** o usuário abre a aba, **Then** a orientação informa que o calendário da etapa precisa ser configurado e mantém o atalho para Calendários, sem afirmar que o mês não possui dias letivos.

---

### User Story 4 - Quadro de Aulas bloqueia datas fora do calendário da etapa (Priority: P2)

Ao criar ou editar um Quadro de Aulas, o usuário só consegue escolher Data Inicial e Data Final dentro da vigência do calendário da etapa da turma. Ao tentar uma data fora do intervalo, o campo bloqueia a seleção e exibe a faixa permitida. Quadros já salvos com datas fora do intervalo são sinalizados na listagem e na edição, e o sistema não aceita silenciosamente essa inconsistência.

**Why this priority**: O quadro define a vigência das aulas e da frequência; datas fora do calendário geram aulas e lançamentos em períodos que não existem para a etapa.

**Independent Test**: Tentar selecionar datas antes do início e depois do fim do calendário em uma turma com calendário configurado; conferir o bloqueio e a mensagem. Abrir um quadro previamente salvo fora do intervalo e confirmar a sinalização.

**Acceptance Scenarios**:

1. **Given** uma turma com calendário de etapa entre 16/02/2026 e 10/12/2026, **When** o usuário tenta selecionar Data Inicial anterior a 16/02/2026, **Then** o campo bloqueia a data e exibe "Selecione uma data entre 16/02/2026 e 10/12/2026, conforme o calendário da etapa".
2. **Given** o mesmo calendário, **When** o usuário tenta selecionar Data Final posterior a 10/12/2026, **Then** o campo bloqueia a data e exibe a mesma faixa permitida.
3. **Given** datas dentro da faixa permitida, **When** o usuário as seleciona e salva, **Then** o quadro é aceito normalmente.
4. **Given** um quadro já existente cujas datas estão fora do calendário atual da etapa, **When** a listagem de Quadros de Aulas é aberta, **Then** o quadro é sinalizado como fora do calendário.
5. **Given** um quadro sinalizado como fora do calendário, **When** o usuário o abre para edição, **Then** a inconsistência é apresentada com a faixa permitida e o salvamento com datas inválidas é recusado.
6. **Given** que o calendário da etapa foi alterado depois do salvamento do quadro, **When** o quadro é reaberto, **Then** a sinalização é recalculada com o calendário vigente.
7. **Given** uma turma sem calendário específico da etapa, **When** o usuário define as datas do quadro, **Then** o sistema usa a vigência do ano letivo como limite e informa explicitamente essa origem.

---

### Edge Cases

- Mês que começa antes do início do calendário e termina dentro dele: apenas os dias a partir do início aparecem.
- Mês que começa dentro do calendário e termina depois do término: apenas os dias até o término aparecem.
- Mês inteiramente fora da vigência do calendário: nenhum dia é listado e a mensagem de ausência é exibida.
- Mês inteiramente coberto por recesso ou férias: nenhum dia é listado e a mensagem de ausência é exibida.
- Mês com dias letivos no calendário, mas todos fora dos dias de funcionamento da turma: a lista fica vazia com orientação específica sobre o funcionamento da turma, sem usar a mensagem de calendário sem dias letivos.
- Fevereiro em ano bissexto: o dia 29 é tratado como qualquer outro dia do mês, respeitando calendário e funcionamento da turma.
- Turma multietapa: são considerados os calendários aplicáveis a qualquer uma das etapas da turma, sem duplicar dias.
- Mais de um calendário aplicável à mesma etapa/ano: os dias são unificados, sem duplicidade e sem ampliar a vigência além dos limites aplicáveis.
- Sobreposição de eventos no mesmo dia: recesso e não letivo prevalecem sobre dia letivo; o dia não é exibido.
- Sábado ou domingo marcado como letivo no calendário: só aparece se também for dia de funcionamento da turma.
- Turma sem dias de funcionamento configurados: a aba deve informar a pendência de configuração em vez de listar dias por suposição.
- Alteração do calendário após lançamentos de frequência: registros existentes são preservados; dias que deixaram de ser letivos não são apagados nem escondidos silenciosamente, mas ficam claramente sinalizados como fora do calendário e não editáveis.
- Quadro de Aulas com Data Inicial igual à Data Final: é válido, desde que dentro da faixa permitida.
- Quadro salvo antes de uma mudança de calendário que o torne inválido: permanece armazenado, mas é sinalizado e não pode ser salvo novamente com as datas antigas.
- Mudança de fuso ou horário de verão: as datas são tratadas como datas civis locais, sem deslocamento de um dia.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: A aba Frequência por Dia MUST listar todos os dias letivos do mês selecionado que pertencem ao calendário da etapa da turma.
- **FR-002**: A listagem MUST respeitar o início e o término do calendário da etapa: nenhum dia anterior ao primeiro dia letivo e nenhum dia posterior ao último.
- **FR-003**: A listagem MUST respeitar os dias de funcionamento configurados na turma, incluindo o caso de sábado: o sábado só aparece quando a turma funciona nesse dia e o calendário o marca como letivo.
- **FR-004**: Quando o mês possui dias letivos, a listagem MUST exibir todos eles, sem corte, limite, paginação ou truncamento no meio do mês.
- **FR-005**: A listagem MUST funcionar igualmente para meses posteriores ao primeiro bimestre, sem regra especial que interrompa a exibição após o primeiro período.
- **FR-006**: Dias marcados como recesso ou não letivos no calendário MUST NOT integrar a listagem, ainda que sejam dias úteis da semana.
- **FR-007**: O KPI "Dias letivos no mês" MUST ser igual à quantidade de dias exibidos na aba para o mês selecionado, contando apenas os dias aplicáveis à turma (dias letivos do calendário da etapa que também são dias de funcionamento da turma).
- **FR-008**: O KPI "Total do período" MUST corresponder à soma dos dias letivos dos períodos avaliativos (bimestres) do calendário da etapa para o ano letivo.
- **FR-009**: Os dois KPIs e a listagem MUST usar a mesma regra de cálculo de dias letivos vigente na tela de Calendários, sem uma segunda lógica paralela.
- **FR-010**: Para a mesma etapa e o mesmo ano letivo, os totais de dias letivos exibidos no Diário de Classe e em Gestão Acadêmica > Estrutura Acadêmica > Calendários MUST coincidir.
- **FR-011**: A mensagem "Nenhum dia letivo encontrado para este mês" MUST ser exibida somente quando o calendário da etapa realmente não tiver dias letivos no mês selecionado, e nunca durante o carregamento.
- **FR-012**: A mensagem de ausência MUST incluir um atalho para Gestão Acadêmica > Estrutura Acadêmica > Calendários.
- **FR-013**: Quando o mês tiver dias letivos no calendário, mas nenhum deles for aplicável aos dias de funcionamento da turma, o sistema MUST exibir uma orientação específica sobre o funcionamento da turma, sem usar a mensagem de calendário sem dias letivos.
- **FR-014**: Quando o calendário da etapa não estiver configurado, o sistema MUST orientar o usuário a configurá-lo, mantendo o atalho para Calendários e sem afirmar falsamente que o mês não possui dias letivos.
- **FR-015**: A Data Inicial e a Data Final do Quadro de Aulas MUST estar dentro da vigência do calendário da etapa da turma.
- **FR-016**: Ao selecionar uma data fora da faixa permitida, o campo MUST bloquear a seleção e exibir a faixa permitida no formato "Selecione uma data entre DD/MM/AAAA e DD/MM/AAAA, conforme o calendário da etapa".
- **FR-017**: O sistema MUST revalidar as datas do Quadro de Aulas no momento do salvamento, recusando qualquer data fora da faixa permitida, inclusive em atualizações.
- **FR-018**: Quadros de Aulas já existentes com datas fora da vigência do calendário atual MUST ser sinalizados na listagem e na edição, sem serem apagados automaticamente nem aceitos silenciosamente.
- **FR-019**: A sinalização de inconsistência do Quadro de Aulas MUST ser recalculada sempre que o quadro for aberto ou o calendário da etapa for alterado.
- **FR-020**: Quando não houver calendário específico para a etapa, o sistema MUST usar a vigência do ano letivo como limite do Quadro de Aulas e informar essa origem ao usuário.
- **FR-021**: Alterações no calendário MUST refletir na lista e nos KPIs do Diário de Classe sem necessidade de ajuste manual ou recadastro.
- **FR-022**: Registros de frequência já existentes MUST ser preservados quando um dia deixar de ser letivo; esses dias MUST ser sinalizados como fora do calendário e não editáveis, em vez de desaparecerem silenciosamente.
- **FR-023**: As datas tratadas pela feature MUST ser datas civis locais, sem deslocamento de um dia por fuso horário.
- **FR-024**: Quando a quantidade de dias aplicáveis à turma for menor que o total de dias letivos do calendário no mês (por exemplo, sábado letivo em turma sem sábado), a tela MUST explicar que a diferença decorre dos dias de funcionamento da turma, para que a conferência com o badge de Calendários seja compreensível.

### Key Entities *(include if data involved)*

- **Calendário da etapa**: vigência (início e término), vínculo com o ano letivo e com uma ou mais etapas; define quais dias pertencem ao período letivo.
- **Evento de calendário**: registro que altera a natureza de um dia ou intervalo — dia letivo, recesso, não letivo ou período avaliativo; pode ter abrangência por etapa.
- **Período avaliativo (bimestre)**: intervalo do calendário que delimita a soma de dias letivos exibida no KPI "Total do período".
- **Dia letivo aplicável**: data que pertence ao calendário da etapa, não é recesso/não letivo e respeita os dias de funcionamento da turma.
- **Turma**: possui etapa(s) de ensino, ano letivo e dias de funcionamento que determinam quais dias letivos são aplicáveis.
- **Quadro de Aulas**: vigência (data inicial e final) que precisa estar contida no calendário da etapa; pode carregar a marca de inconsistência quando estiver fora.
- **Indicador (KPI) de dias letivos**: contagem do mês selecionado e total dos períodos avaliativos, sempre derivada da mesma regra de cálculo do calendário.
- **Registro de frequência diária**: presença, falta ou justificativa por aluno e dia letivo; preservado mesmo se o dia deixar de ser letivo, passando a ser sinalizado.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Em 100% dos meses verificados, a lista e o KPI do mês refletem exatamente o subconjunto de dias letivos do calendário da etapa aplicáveis à turma. Quando o funcionamento da turma cobre todos os dias letivos do mês, esse número é idêntico ao badge de Calendários; quando não cobre, a diferença é igual aos dias letivos fora do funcionamento e está explicada na tela.
- **SC-002**: Zero dias fora da vigência do calendário aparecem na listagem em todos os meses verificados (antes do início e depois do término).
- **SC-003**: Em 100% dos meses com dias letivos, nenhum dia é omitido no meio do mês; a lista cobre do primeiro ao último dia letivo do mês.
- **SC-004**: O KPI "Dias letivos no mês" é igual à quantidade de dias listados em 100% das verificações, inclusive em meses posteriores ao primeiro bimestre.
- **SC-005**: O KPI "Total do período" é igual ao total de dias letivos da tela de Calendários para a mesma etapa e ano letivo, com diferença zero em 100% das comparações.
- **SC-006**: 100% das tentativas de selecionar Data Inicial ou Data Final fora da faixa do calendário são bloqueadas com a mensagem de faixa permitida.
- **SC-007**: 100% dos Quadros de Aulas previamente salvos com datas fora do calendário vigente são sinalizados na primeira abertura da listagem, sem necessidade de ação do usuário.
- **SC-008**: A mensagem "Nenhum dia letivo encontrado para este mês" aparece em 0% dos meses que possuem ao menos um dia letivo no calendário da etapa e em 100% dos meses que realmente não possuem nenhum, considerando os 12 meses de um ano letivo; meses com dias letivos não aplicáveis ao funcionamento da turma usam a orientação específica, distinta da mensagem de calendário sem dias letivos.
- **SC-009**: Nenhum registro de frequência existente é perdido em decorrência da feature; 100% dos registros em dias que deixaram de ser letivos permanecem armazenados e são sinalizados.

## Assumptions

- "Dia letivo" segue a definição já usada na tela de Calendários: dias úteis são letivos por padrão; recesso e não letivo prevalecem; dia letivo explícito sobrepõe o padrão; fins de semana só são letivos quando marcados explicitamente e quando a turma funciona nesse dia.
- O KPI "Total do período" soma os dias letivos de todos os períodos avaliativos (bimestres) do calendário da etapa no ano letivo, conforme exibido na tela de Calendários; quando não houver períodos avaliativos cadastrados, o total do calendário é usado como referência e a tela deixa claro o critério.
- A consistência entre telas é avaliada para a mesma etapa e o mesmo ano letivo. Quando a turma restringe dias de funcionamento, o Diário de Classe reflete apenas os dias aplicáveis à turma; a diferença em relação ao badge do calendário decorre dessa restrição e é explicada na tela (decisão de produto: KPIs acompanham a lista).
- A turma pode ter mais de uma etapa (multietapa); nesse caso, valem os calendários de todas as etapas vinculadas, sem duplicação de dias.
- A ausência de calendário específico da etapa não impede o uso do sistema: o ano letivo serve como limite para o Quadro de Aulas, com aviso explícito, e a aba de frequência orienta a configuração do calendário.
- Registros de frequência existentes nunca são excluídos automaticamente por mudança de calendário; a feature apenas sinaliza e restringe a edição de dias que deixaram de ser letivos.
- Os dados de calendário, turma e quadro já existentes são reaproveitados; a feature não introduz um novo cadastro de dias letivos nem uma configuração paralela de funcionamento.
- O comportamento é consistente entre desktop e celular, preservando os mesmos dias listados e os mesmos totais.
