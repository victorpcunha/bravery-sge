# Feature Specification: Dias e Horários de Funcionamento da Turma e Regra do Censo (Campos 7 a 13)

**Feature Branch**: `065-turma-dias-horarios-censo`

**Created**: 2026-12-30

**Status**: Draft

**Input**: User description: "As configurações de Turno da Turma e Dias de Funcionamento precisam ser ajustadas, conforme a regra do Censo Escolar — Layout de Importação e Exportação 2026 (Matrícula Inicial) v4, aba 20, campos 7 a 13 (Domingo a Sábado): pelo menos um dos campos de 7 a 13 deve ser preenchido quando o Tipo de mediação didático-pedagógica for 1 (Presencial); deve ser nulo quando a mediação não for 1; quando preenchido deve estar no formato hh:mm-hh:mm (inicial - final), horas no padrão 24 horas [00 a 23] de dois dígitos, minutos múltiplos de 5 [00 a 55] de dois dígitos e horário inicial menor que o horário final.

No modal de configuração da Turma, os cards Turno da Turma e Dias de Funcionamento devem ser ajustados para Turnos e Dias de funcionamento. A funcionalidade de seleção de Turno, com horário inicial e horário final, deve permanecer.

Subcard Dias e Horários de Funcionamento: devem permanecer as pills clicáveis dos dias de funcionamento. Além disso, deve haver 2 pills clicáveis de Sim e Não (somente uma pode ser selecionada), com o título 'Todos os dias com mesmo horário?'. Se marcado Sim, deve ter uma informação em destaque informando que todos os dias selecionados terão o mesmo horário de funcionamento (mostrando horário inicial e final), além do total de horas por dia e da Carga Horária Semanal (soma do total de todos os dias, em HH:MM). Se marcado Não, deve ser listado cada dia marcado como funcionamento com 2 campos (Horário inicial e Horário final), sendo obrigatório informar os dois para cada dia; deve haver a apresentação de Duração (total de horas de cada dia); por fim, deve haver um campo de Carga Horária Semanal (soma do total de todos os dias, em HH:MM). OBS: acredito que essa alteração deva impactar o motor de exportação do Censo Escolar."

## Product Experience Principles Applied *(mandatory)*

### Applied Principles

- **PE-101** — O modal de turma continua com um único objetivo (configurar a turma); o novo card consolida turno, dias e horários sem criar seções paralelas ou fluxos extras.
- **PE-102** — O título "Turnos e Dias de funcionamento" e o subcard "Dias e Horários de Funcionamento" deixam claro que turno, dias e horários formam uma única configuração da turma.
- **PE-201** — A seleção de turno e horários aparece antes dos dias e horários por dia; o resumo de duração e carga semanal ganha destaque por ser o resultado prático da configuração.
- **PE-203** — A informação em destaque do modo Sim (horário compartilhado, total por dia e carga semanal) tem maior peso visual que textos auxiliares, sem competir com os campos editáveis.
- **PE-204** — Turno, dias da semana, modo Sim/Não e horários por dia ficam agrupados no mesmo card, pois pertencem ao mesmo contexto de funcionamento da turma.
- **PE-205** — No modo Não, somente os dias efetivamente marcados são listados, evitando exibir campos de horário para dias que não funcionam.
- **PE-402** — Horários ausentes, fora do formato ou com início não anterior ao fim geram mensagens claras indicando exatamente qual campo/dia corrigir.
- **PE-404** — O estado de cada pill (dia marcado/desmarcado, Sim/Não selecionado) e os totais calculados são atualizados imediatamente conforme a edição.
- **PE-601** — A configuração completa dos dias, modo e horários permanece operável em celular, tablet e desktop.
- **PE-602** — As linhas de horário por dia se adaptam em coluna única em telas estreitas, sem rolagem horizontal nem perda de informação.
- **PE-901** — A seleção dos dias e do modo Sim/Não não depende apenas de cor; o estado é comunicado por rótulo/estrutura e indicador visual.
- **PE-902** — Pills, campos de horário e troca de modo são operáveis por teclado.
- **PE-904** — Pills de dia e de Sim/Não comunicam claramente os estados selecionado/não selecionado.
- **PE-905** — Rótulos e mensagens usam linguagem simples ("Todos os dias com mesmo horário?", "Horário inicial", "Horário final", "Duração", "Carga Horária Semanal").

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Configurar dias com um único horário para todos (Sim) (Priority: P1)

Um profissional responsável pelo cadastro de turmas abre o modal de Turma (criação ou edição), seleciona o turno com horário inicial e final, marca os dias de funcionamento no subcard "Dias e Horários de Funcionamento" e mantém marcado "Sim" em "Todos os dias com mesmo horário?". O sistema exibe em destaque que todos os dias selecionados terão aquele mesmo horário, com o horário inicial e final do turno, o total de horas por dia e a carga horária semanal em HH:MM.

**Why this priority**: Preserva o caso mais comum (mesmo horário em todos os dias) e já fornece os dados necessários para os campos 7 a 13 do Censo sem exigir preenchimento repetido.

**Independent Test**: Abrir uma turma nova, selecionar turno e horário (ex.: 07:00–11:30), marcar segunda a sexta e deixar "Sim"; verificar o destaque com 07:00–11:30, total por dia 04:30 e carga semanal 22:30; salvar e reabrir a turma para conferir persistência.

**Acceptance Scenarios**:

1. **Given** o modal de Turma em criação ou edição, **When** o usuário visualiza a configuração de funcionamento, **Then** vê um único card "Turnos e Dias de funcionamento" contendo a seleção de Turno com Horário Inicial e Final e o subcard "Dias e Horários de Funcionamento" com as pills dos dias, as pills "Sim" e "Não" e o título "Todos os dias com mesmo horário?".
2. **Given** "Sim" selecionado, dias marcados e horário do turno 07:00–11:30, **When** o usuário marca Segunda, Terça, Quarta, Quinta e Sexta, **Then** o subcard exibe em destaque que todos os dias selecionados terão o mesmo horário (07:00–11:30), a Duração total por dia de 04:30 e a Carga Horária Semanal de 22:30.
3. **Given** "Sim" selecionado, **When** o usuário altera o horário inicial ou final do turno, **Then** o destaque, o total por dia e a carga horária semanal são recalculados imediatamente.
4. **Given** "Sim" selecionado e nenhum dia marcado, **When** o usuário observa o subcard, **Then** não há cálculo incorreto de carga semanal e o sistema indica que é necessário selecionar ao menos um dia para salvar.
5. **Given** "Sim" selecionado e o horário do turno ainda não preenchido ou inválido, **When** o usuário observa o subcard, **Then** o sistema indica que os horários precisam ser informados/validados no Turno e não apresenta totais incorretos; a tentativa de salvar é recusada.

---

### User Story 2 - Configurar horários diferentes por dia (Não) (Priority: P1)

Um profissional precisa de horários de funcionamento diferentes ao longo da semana (ex.: segunda a quinta 07:00–11:30 e sexta 07:00–10:00). No subcard "Dias e Horários de Funcionamento" marca "Não" em "Todos os dias com mesmo horário?", e o sistema lista cada dia marcado com campos obrigatórios de Horário Inicial e Horário Final, a Duração de cada dia e a Carga Horária Semanal calculada pela soma das durações.

**Why this priority**: É a regra específica solicitada para capturar horários distintos por dia, condição necessária para representar corretamente os campos 7 a 13 do Censo.

**Independent Test**: Em uma turma, marcar "Não", selecionar Segunda e Sexta, informar 07:00–11:30 na segunda e 07:00–10:00 na sexta; verificar Duração 04:30 e 03:00 e Carga Horária Semanal 07:30; tentar salvar com um dia sem horário e confirmar a recusa com mensagem clara.

**Acceptance Scenarios**:

1. **Given** "Não" selecionado no subcard, **When** o usuário marca Segunda, Quarta e Sexta, **Then** o subcard lista somente esses três dias, cada um com os campos "Horário Inicial" e "Horário Final" e a apresentação de "Duração".
2. **Given** dias listados no modo "Não", **When** o usuário informa 07:00–11:30 na Segunda, 07:00–11:30 na Quarta e 07:00–10:00 na Sexta, **Then** as Durações exibidas são 04:30, 04:30 e 03:00 e a Carga Horária Semanal é 12:00 (HH:MM).
3. **Given** o modo "Não" com um dia marcado e sem Horário Inicial e/ou Final, **When** o usuário tenta salvar a turma, **Then** o sistema recusa o salvamento e indica claramente qual dia e campo estão pendentes.
4. **Given** o modo "Não" com um horário inválido em um dia (ex.: minutos fora de múltiplo de 5, hora fora de 00–23 ou início maior/igual ao fim), **When** o usuário tenta salvar, **Then** o sistema recusa o salvamento com mensagem específica para o dia/campo e não grava a configuração inválida.
5. **Given** um dia marcado com horários preenchidos, **When** o usuário desmarca esse dia, **Then** a linha do dia deixa de ser exibida, sua duração sai do cálculo da Carga Horária Semanal e o dia deixa de ser exportado no Censo; ao remarcá-lo na mesma edição, os campos de horário voltam a ser exigidos.
6. **Given** o modo "Não" selecionado, **When** o usuário alterna para "Sim", **Then** os horários do turno passam a valer para todos os dias selecionados, a edição por dia deixa de ser exibida e o resumo em destaque é mostrado; ao alternar de volta para "Não", cada dia listado inicia com o horário do turno como ponto de partida, permanecendo editável.

---

### User Story 3 - Impacto no Censo Escolar (Registro 20, campos 7 a 13) (Priority: P1)

O profissional configura os dias e horários de funcionamento na turma e depois valida/exporta o Censo Escolar. O sistema usa exatamente essa configuração para preencher os campos 7 a 13 (Domingo a Sábado) com `hh:mm-hh:mm`, garantindo as regras do INEP: pelo menos um dia preenchido quando a mediação é Presencial; campos nulos quando a mediação é Semipresencial ou EAD; horas 00–23, minutos múltiplos de 5 e início anterior ao fim. A validação do Censo aponta erros claros quando a turma presencial não tem horários válidos e não acusa erro indevido para turmas não presenciais.

**Why this priority**: O ajuste foi motivado pela regra do Censo Escolar; sem a mudança no motor de exportação/validação, a nova configuração não cumpriria o objetivo normativo.

**Independent Test**: Exportar o Censo de uma escola com uma turma Presencial configurada em "Não" com dias/horários distintos e uma turma EAD com dias configurados; verificar no Registro 20 que a Presencial tem exatamente os dias e horários configurados nos campos 7 a 13 (nulos nos dias não marcados) e que a EAD tem os sete campos vazios; remover os horários da Presencial e confirmar que a validação acusa erro.

**Acceptance Scenarios**:

1. **Given** uma turma com mediação Presencial e configuração "Sim" (turno 07:00–11:30, Segunda a Sexta), **When** o Censo é exportado, **Then** os campos 7 (Domingo) e 13 (Sábado) saem nulos/vazios e os campos 8 a 12 (Segunda a Sexta) saem `07:00-11:30`.
2. **Given** uma turma Presencial com configuração "Não" (Segunda 07:00–11:30, Quarta 07:00–11:30, Sexta 07:00–10:00), **When** o Censo é exportado, **Then** os campos de Domingo, Terça, Quinta e Sábado saem nulos/vazios; Segunda e Quarta saem `07:00-11:30`; Sexta sai `07:00-10:00`.
3. **Given** uma turma Semipresencial ou EAD com dias e horários configurados na turma, **When** o Censo é exportado, **Then** os campos 7 a 13 saem todos nulos/vazios e a validação do Censo não exige horários para essa turma.
4. **Given** uma turma Presencial sem nenhum dia com horário válido, **When** a validação do Censo é executada, **Then** existe erro apontando a turma e a regra de que pelo menos um dos campos 7 a 13 deve ser preenchido para mediação Presencial, orientando a corrigir a configuração de Dias e Horários de Funcionamento da turma.
5. **Given** uma turma Presencial com horário legado inválido (ex.: `7:00-11:30`, `07:03-11:30`, `11:30-07:00` ou `07:00-25:00`), **When** a validação do Censo é executada, **Then** o erro aponta o dia/campo e a regra infringida (formato hh:mm-hh:mm, horas 00–23, minutos múltiplos de 5, início anterior ao fim).
6. **Given** uma turma Presencial com Quadro de Aulas preenchido mas sem configuração válida em Dias e Horários de Funcionamento, **When** o Censo é exportado, **Then** os campos 7 a 13 refletem a configuração da turma (não o Quadro de Aulas) e a validação acusa a ausência de horários da turma; alterar o Quadro de Aulas não altera os campos 7 a 13 do Censo.

---

### User Story 4 - Preservar comportamento existente, dados herdados e cópia de turmas (Priority: P2)

Profissionais continuam criando e editando turmas, copiando turmas entre anos letivos e usando os dias de funcionamento em calendário/outras telas. Turmas já cadastradas abrem com a configuração convertida de forma previsível (dias existentes + horário do turno tratados como "Sim"), sem perda de dados, e as cópias levam a configuração completa.

**Why this priority**: Evita regressões em fluxos já consolidados (turmas, calendário, cópia entre anos) e garante transição segura para os dados existentes.

**Independent Test**: Abrir uma turma legada com dias e turno/horários já preenchidos e verificar que aparece como "Sim" com esses horários; salvar uma alteração; copiar a turma para outro ano letivo e conferir que modo, dias e horários foram copiados; criar/editar sem permissão e confirmar recusa.

**Acceptance Scenarios**:

1. **Given** uma turma existente com dias de funcionamento e turno com horário inicial/final já preenchidos e sem configuração por dia salva, **When** o modal de edição é aberto, **Then** o card consolidado aparece com "Sim" selecionado, os dias existentes marcados e o horário do turno no destaque, sem exigir redigitação.
2. **Given** uma turma salva no modo "Não" com horários distintos por dia, **When** o modal é reaberto, **Then** o modo "Não", os dias marcados, os horários de cada dia, as durações e a carga semanal são restaurados exatamente como salvos.
3. **Given** a funcionalidade de Cópia de Turmas entre anos letivos, **When** uma turma é copiada, **Then** a nova turma recebe o modo (Sim/Não), os dias de funcionamento e os horários por dia (ou compartilhados) da turma de origem, abrindo com a mesma configuração e a mesma carga horária semanal.
4. **Given** os demais consumidores dos dias de funcionamento (ex.: calendário da turma) e do turno, **When** a nova configuração é salva, **Then** os dias selecionados continuam sendo os dias de funcionamento da turma e o turno/horários continuam disponíveis como antes, sem alteração automática do Quadro de Aulas.
5. **Given** um usuário sem permissão de criar/editar turmas, **When** tenta salvar alterações de dias/horários, **Then** o sistema recusa, mantendo as regras de permissão e isolamento por escola existentes.
6. **Given** a alteração da configuração de dias/horários em uma turma existente, **When** o salvamento é concluído, **Then** a alteração é registrada na auditoria da edição da turma com os valores anteriores e novos.

---

### Edge Cases

- Nenhum dia marcado: salvar é recusado (regra já existente); carga semanal não deve exibir valor enganoso (exibe zero ou estado pendente, conforme o caso), e o Censo de turma Presencial acusa ausência de horários.
- Modo "Não" com dia marcado e apenas um dos horários preenchido: salvar recusado; a Duração daquele dia e a Carga Horária Semanal não exibem totais incorretos; o dia/campo pendente é identificado.
- Horários inválidos: hora com 1 dígito (`7:00`), hora 24 ou maior, minuto não múltiplo de 5 (`07:03`, `07:58`), minuto 60+, início igual ao fim (`07:00`–`07:00`) e início posterior ao fim (`11:30`–`07:00`); todos recusados com regra específica.
- Horário que atravessa a meia-noite (ex.: `23:00`–`01:00`): inválido pela regra "horário inicial menor que o horário final"; deve ser orientado a corrigir.
- Carga horária semanal acima de 24 horas (ex.: 7 dias com 08:00 = 56:00): exibida em HH:MM sem "virar o relógio" (não vira 08:00); horas com dois dígitos ou mais conforme o total.
- Durações com minutos (ex.: 07:00–11:30 = 04:30; 07:05–08:00 = 00:55; 3 dias = 13:30): cálculo exato em minutos convertido para HH:MM, sem arredondamento.
- Nenhum dia selecionado no modo "Sim": sem cálculo de total; salvar bloqueado pela obrigatoriedade de ao menos um dia.
- Modo "Sim" com horário do turno vazio/inválido: destaque indica pendência; totais não são exibidos como válidos; salvar bloqueado.
- Alternância Sim → Não → Sim: ao voltar para "Sim", vale o horário atual do turno; horários por dia só são considerados/exibidos no modo "Não".
- Alterar o turno (ex.: Matutino → Vespertino) no modo "Sim": horário compartilhado, total por dia e carga semanal acompanham o horário do turno; no modo "Não", os horários por dia permanecem os digitados.
- Turma legada sem horário de turno preenchido: abre em "Sim" com os dias existentes e indica que o horário precisa ser informado; não inventa horários.
- Turma legada com horários registrados apenas em dados antigos do Censo ou no Quadro de Aulas, mas sem a nova configuração: a fonte para os campos 7 a 13 passa a ser a configuração da turma; o sistema deve sinalizar na validação do Censo a ausência de configuração em vez de derivar do Quadro de Aulas silenciosamente.
- Mediação alterada de Presencial para Semipresencial/EAD: a configuração de dias/horários pode continuar salva para uso interno, mas a exportação do Censo passa a emitir campos 7 a 13 nulos e a validação não exige horários.
- Mediação alterada de Semipresencial/EAD para Presencial: passa a exigir ao menos um dia com horário válido no Censo; se a configuração existente estiver completa, já é aproveitada.
- Turma não Presencial com dias e horários configurados: o Censo exporta os sete campos nulos; nenhum erro de "horários devem ser nulos" é gerado por existir configuração interna.
- Cópia de turma entre anos letivos: leva a configuração completa; se a turma de origem for legada sem configuração nova, a cópia mantém dias/turno/horários existentes e abre em "Sim".
- Dispositivos de 320px: o subcard e as linhas de dia se adaptam sem rolagem horizontal, com campos e totais legíveis.
- Duas abas/usuários editando a mesma turma: a última gravação válida prevalece; não deve persistir horário inválido em nenhuma hipótese.

## Requirements *(mandatory)*

### Functional Requirements

#### Estrutura do modal e controles

- **FR-001**: No modal de configuração da Turma (criação e edição), os cards "Turno da Turma" e "Dias de Funcionamento" DEVEM ser consolidados em um único card intitulado **"Turnos e Dias de funcionamento"**.
- **FR-002**: O card consolidado DEVE manter a funcionalidade de seleção de **Turno** (seleção única entre Matutino, Vespertino, Integral e Noturno) e os campos **"Horário Inicial"** e **"Horário Final"** do turno, preservando o comportamento existente.
- **FR-003**: Dentro do card consolidado, a configuração de dias DEVE ficar no subcard intitulado **"Dias e Horários de Funcionamento"**, mantendo as pills clicáveis de dias de funcionamento (Domingo, Segunda-feira, Terça-feira, Quarta-feira, Quinta-feira, Sexta-feira, Sábado), com seleção múltipla.
- **FR-004**: O subcard DEVE apresentar o título **"Todos os dias com mesmo horário?"** com duas pills clicáveis **"Sim"** e **"Não"**, em seleção exclusiva, havendo sempre exatamente uma selecionada.
- **FR-005**: Com **"Sim"** selecionado, o subcard DEVE exibir uma informação em destaque informando que todos os dias selecionados terão o mesmo horário de funcionamento, mostrando o horário inicial e o horário final (os horários do Turno), o **total de horas por dia** e a **Carga Horária Semanal**. Esse destaque DEVE ser compreensível por texto e estrutura visual (não apenas cor).
- **FR-006**: Com **"Não"** selecionado, o subcard DEVE listar cada dia marcado como dia de funcionamento, em ordem de semana (domingo a sábado), com dois campos por dia — **"Horário Inicial"** e **"Horário Final"** — obrigatórios, a apresentação de **"Duração"** de cada dia e, ao final, o campo **"Carga Horária Semanal"**.
- **FR-007**: A **Duração** de cada dia DEVE ser calculada como o total de horas entre o Horário Inicial e o Horário Final, exibida em `HH:MM`.
- **FR-008**: A **Carga Horária Semanal** DEVE ser calculada automaticamente como a soma das durações de todos os dias de funcionamento selecionados, exibida em `HH:MM`, e não deve ser um valor digitado pelo usuário. No modo "Sim", corresponde à duração diária multiplicada pela quantidade de dias selecionados; no modo "Não", à soma das durações de cada dia.
- **FR-009**: Duração e Carga Horária Semanal DEVEM ser atualizadas imediatamente sempre que o usuário alterar os dias selecionados, o modo Sim/Não, os horários do turno (no modo Sim) ou os horários por dia (no modo Não), sem necessidade de salvar.
- **FR-010**: No modo "Não", marcar um dia adiciona a linha de horários do dia; desmarcar remove a linha e retira a duração do dia da Carga Horária Semanal. No modo "Sim", marcar/desmarcar dias atualiza a quantidade de dias considerada na Carga Horária Semanal.
- **FR-011**: Ao alternar de "Sim" para "Não", cada dia selecionado DEVE iniciar com os horários do turno vigentes como ponto de partida, editáveis individualmente. Ao alternar de "Não" para "Sim", todos os dias selecionados passam a adotar o horário do turno (os horários por dia não são considerados na Carga Horária Semanal nem na exportação enquanto "Sim" estiver selecionado).
- **FR-012**: Com nenhum dia selecionado, a Carga Horária Semanal DEVE apresentar `00:00` (ou estado claramente pendente) e não deve ser possível salvar a turma sem ao menos um dia de funcionamento.

#### Regras de tempo, formato e validação

- **FR-013**: Todos os horários informados (Horário Inicial/Final do Turno e Horários Iniciais/Finais por dia) DEVEM seguir a regra do Censo Escolar: formato de 24 horas, horas de `00` a `23` com dois dígitos e minutos de `00` a `55`, múltiplos de 5, com dois dígitos; o horário inicial DEVE ser estritamente menor que o horário final.
- **FR-014**: O sistema DEVE recusar e sinalizar claramente valores que violem FR-013, indicando o campo e, quando aplicável, o dia específico, com mensagem simples (ex.: horário inválido, minutos devem ser múltiplos de 5, horário inicial deve ser anterior ao final).
- **FR-015**: Com "Sim" selecionado, os Horários Inicial e Final do Turno DEVEM estar preenchidos e válidos; com "Não" selecionado, cada dia marcado DEVE ter Horário Inicial e Horário Final preenchidos e válidos. O preenchimento dos horários do Turno permanece obrigatório sempre que houver turno selecionado.
- **FR-016**: A tentativa de salvar a turma DEVE ser bloqueada, com indicação do que corrigir e sem gravar alterações, quando: não houver turno selecionado; não houver ao menos um dia de funcionamento; os horários do turno estiverem ausentes/inválidos; no modo "Não", qualquer dia selecionado estiver sem Horário Inicial e/ou Final válidos.
- **FR-017**: Quando algum horário obrigatório estiver ausente ou inválido, o sistema NÃO DEVE exibir Duração/Carga Horária Semanal como se fossem válidas; os campos pendentes devem ser evidentes e o total deve permanecer indicando pendência até que todos os horários necessários sejam válidos.
- **FR-018**: A validação de formato e obrigatoriedade DEVE ser aplicada no sistema de forma autoritativa (não apenas na interface), impedindo que dados inválidos sejam persistidos por qualquer caminho.

#### Carga horária e cálculos

- **FR-019**: O cálculo de Duração e Carga Horária Semanal DEVE ser exato em minutos e convertido para `HH:MM` sem arredondamento, sem limite de 24 horas (ex.: 56:00 é válido) e sem deslocamento por fuso horário (horários representam relógio local).
- **FR-020**: A Duração de um dia com horário inicial maior que o final, ou com minutos inválidos, não deve ser calculada como se o intervalo fosse válido; o campo deve ser tratado como pendente/inválido.

#### Censo Escolar — Registro 20, campos 7 a 13

- **FR-021**: A exportação do Censo Escolar DEVE preencher os campos 7 a 13 do Registro 20 (Domingo, Segunda-feira, Terça-feira, Quarta-feira, Quinta-feira, Sexta-feira, Sábado) exclusivamente a partir da configuração de **Dias e Horários de Funcionamento da Turma**, no formato `hh:mm-hh:mm`.
- **FR-022**: Para turma com mediação **Presencial (código 1)**: cada dia selecionado DEVE ser exportado com seu horário efetivo (horário do Turno quando "Sim"; horário específico do dia quando "Não"), e os dias não selecionados DEVEM ser exportados nulos/vazios; pelo menos um dos campos 7 a 13 DEVE estar preenchido.
- **FR-023**: Para turma com mediação **Semipresencial (código 2)** ou **Educação a Distância – EAD (código 3)**: os campos 7 a 13 DEVEM ser exportados nulos/vazios, independentemente de a turma possuir dias/horários configurados para fins internos; a validação do Censo NÃO DEVE exigir horários nem emitir esses campos para essas mediações.
- **FR-024**: A validação do Censo para turmas **Presenciais** DEVE acusar erro quando não houver ao menos um dia com horário válido, identificando a turma e a regra dos campos 7 a 13; DEVE também acusar erro com indicação do dia/campo quando os valores exportáveis violarem FR-013 (formato, horas 00–23, minutos múltiplos de 5, início anterior ao fim), inclusive em dados legados.
- **FR-025**: A exportação e a validação do Censo DEVEM usar a mesma fonte e as mesmas regras para os campos 7 a 13 (configuração de Dias e Horários de Funcionamento da Turma), e **NÃO DEVEM mais derivar esses campos do Quadro de Aulas**; o Quadro de Aulas permanece inalterado para o planejamento de aulas e demais funcionalidades.
- **FR-026**: O restante do layout do Registro 20 (demais campos, ordem, quantidades e separadores) e dos demais registros do arquivo de exportação DEVE permanecer inalterado.
- **FR-027**: Mensagens da validação do Censo relacionadas aos campos 7 a 13 DEVEM orientar a correção na configuração de Dias e Horários de Funcionamento da turma, em linguagem simples, sem orientar a revisar o Quadro de Aulas.

#### Persistência, integração e permissões

- **FR-028**: Ao salvar a turma, o sistema DEVE persistir o modo escolhido ("Sim"/"Não") e os horários configurados (horário compartilhado via Turno e/ou horários por dia) junto aos demais dados da turma, de modo que a reabertura da edição restaure exatamente o modo, os dias, os horários, as durações e a Carga Horária Semanal.
- **FR-029**: Turmas existentes que já possuem dias de funcionamento e horário de turno devem ser apresentadas com "Sim" selecionado e esses horários como horário compartilhado, preservando os dados atuais sem exigir redigitação; quando não houver horário de turno, o sistema deve indicar a pendência sem inventar valores.
- **FR-030**: A funcionalidade de Cópia de Turmas entre anos letivos DEVE copiar a configuração completa de dias e horários (modo Sim/Não, dias selecionados, horários por dia e/ou horário compartilhado), preservando a configuração na turma copiada.
- **FR-031**: Os dias selecionados nesta configuração DEVEM continuar sendo os Dias de Funcionamento da turma para os demais módulos que já os utilizam (ex.: calendário da turma); a seleção de Turno e seus horários DEVEM continuar disponíveis como antes para os consumidores existentes.
- **FR-032**: A configuração de dias/horários não deve alterar automaticamente o Quadro de Aulas nem outros dados operacionais da turma.
- **FR-033**: As permissões existentes de criação/edição de turmas e o isolamento por escola DEVEM ser mantidos; nenhum novo recurso de permissão é criado. Alterações de dias/horários DEVEM ser registradas na auditoria da edição da turma com os valores anteriores e novos.
- **FR-034**: O card consolidado, o subcard, os campos por dia e os totais DEVEM funcionar em larguras de 320px até desktop, sem rolagem horizontal e sem perda de informação.
- **FR-035**: As pills de dias e de Sim/Não, os campos de horário e a alternância de modo DEVEM ser operáveis por teclado e comunicar seu estado sem depender exclusivamente de cor, com rótulos/estados acessíveis.

### Key Entities *(include if feature involves data)*

- **Turma**: cadastro da turma com turno selecionado (turno + horário inicial + horário final), dias de funcionamento e demais dados existentes. Passa a possuir uma configuração de dias e horários de funcionamento associada.
- **Configuração de Dias e Horários de Funcionamento**: dados da turma formados por: modo "Todos os dias com mesmo horário?" (Sim/Não), dias selecionados, horário compartilhado (horário do Turno quando Sim) ou horários inicial/final por dia (quando Não). Dela derivam a Duração por dia e a Carga Horária Semanal.
- **Dia de Funcionamento**: um dos dias da semana (Domingo a Sábado) marcado para a turma; possui um intervalo de horário efetivo (do Turno ou próprio do dia) no modo correspondente.
- **Registro 20 do Censo (campos 7 a 13)**: sete campos do arquivo de exportação, um por dia da semana (Domingo a Sábado), preenchidos com `hh:mm-hh:mm` quando aplicável ou nulos; regra de preenchimento condicionada ao Tipo de mediação didático-pedagógica (Presencial = 1 exige ao menos um; Semipresencial/EAD = nulos).
- **Carga Horária Semanal**: valor derivado em `HH:MM` correspondente à soma das durações diárias dos dias selecionados.
- **Validação do Censo**: conjunto de regras do Registro 20 que verifica os campos 7 a 13 usando a configuração da turma como fonte, retornando erros por turma/dia/campo.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Em 100% das turmas com mediação Presencial configuradas, os campos 7 a 13 exportados correspondem exatamente aos dias selecionados e seus horários efetivos, no formato `hh:mm-hh:mm`, com dias não selecionados nulos.
- **SC-002**: Em 100% das turmas Semipresenciais/EAD exportadas, os sete campos 7 a 13 saem nulos, mesmo quando a turma possui dias/horários configurados.
- **SC-003**: 100% das turmas Presenciais sem ao menos um dia com horário válido são sinalizadas pela validação do Censo com erro que identifica a turma e orienta a correção na configuração de Dias e Horários de Funcionamento; 0 turmas não presenciais geram erro por ausência de horário.
- **SC-004**: 100% das tentativas de salvar horários inválidos (formato, hora 00–23, minutos múltiplos de 5, início não anterior ao fim, campos obrigatórios ausentes) são recusadas, com 0 registros inválidos persistidos e mensagem clara do campo/dia.
- **SC-005**: Para 100% das combinações válidas testadas (de 1 a 7 dias, horários iguais ou diferentes, durações com minutos e totais acima de 24h), a Duração diária e a Carga Horária Semanal exibidas coincidem exatamente com o cálculo em minutos convertido para `HH:MM`, sem arredondamento e sem "virar" 24 horas.
- **SC-006**: 100% dos dias marcados no modo "Não" exigem Horário Inicial e Final e contribuem para a carga semanal; 100% dos dias desmarcados deixam de ser exigidos, somados e exportados.
- **SC-007**: A alteração de qualquer controle (dia, Sim/Não, horário do turno ou horário por dia) atualiza Duração/Carga Horária Semanal na tela em menos de 1 segundo, sem recarregar a página.
- **SC-008**: 100% das turmas salvas reabrem com o modo, dias, horários e totais idênticos aos salvos; 100% das turmas legadas com dias e turno preenchidos abrem em "Sim" com o horário do turno, sem perda de dados.
- **SC-009**: 100% das cópias de turmas entre anos letivos preservam a configuração completa de dias/horários (modo, horários e carga semanal).
- **SC-010**: Em larguras de 320px a 1920px, o card consolidado, o subcard, as linhas de dia, os totais e mensagens de erro permanecem legíveis e operáveis sem rolagem horizontal e sem perda de informação.
- **SC-011**: 100% dos fluxos existentes de criação/edição de turmas, seleção de turno, dias de funcionamento no calendário e permissões continuam funcionando; 0 alterações automáticas no Quadro de Aulas são causadas pela nova configuração.
- **SC-012**: Em teste de compreensão com usuários do perfil de secretaria/gestão escolar, 100% dos participantes identificam que "Sim" aplica o horário do turno a todos os dias e "Não" permite horário distinto por dia, e localizam a Carga Horária Semanal em `HH:MM`.

## Assumptions

- **Horário compartilhado no modo "Sim"**: quando "Todos os dias com mesmo horário?" = Sim, o horário inicial/final exibido e aplicado a todos os dias selecionados é o próprio Horário Inicial/Final do Turno; não são criados campos extras de horário para o modo Sim.
- **Modo padrão**: "Sim" é o modo padrão ao abrir uma turma sem configuração específica por dia, preservando o comportamento atual de um único horário de turno para os dias de funcionamento.
- **Turno único**: o modal continua com a seleção de um único turno por turma, conforme comportamento atual; não há mudança na quantidade de turnos.
- **Regra de tempo**: as regras de formato do Censo (24h, horas 00–23, minutos múltiplos de 5, inicial < final) são aplicadas igualmente aos horários do Turno e aos horários por dia, pois alimentam a mesma configuração; horários que atravessam a meia-noite não são permitidos.
- **Fuso horário**: horários são valores de relógio local, sem conversão de fuso; cálculos são feitos por diferença de minutos no mesmo dia.
- **Carga semanal**: HH:MM com horas podendo exceder 23 (ex.: 30:00, 56:00); sem dias selecionados, o total é 00:00; totais só são apresentados como válidos quando todos os horários exigidos para o modo estão preenchidos e válidos.
- **Fonte única no Censo**: a configuração de Dias e Horários de Funcionamento da Turma substitui o Quadro de Aulas como fonte dos campos 7 a 13 do Registro 20, tanto na exportação quanto na validação; o Quadro de Aulas não é alterado e continua sendo a fonte para suas próprias telas/atividades.
- **Mediação não Presencial**: dias e horários continuam configuráveis/obrigatórios no cadastro da turma para fins internos (calendário etc.), mas o Censo exporta os campos 7 a 13 como nulos para Semipresencial/EAD e não os exige.
- **Compatibilidade com dados existentes**: turmas já cadastradas com dias de funcionamento e turno com horários são interpretadas como modo "Sim" com esses horários; turmas sem horário de turno abrem indicando pendência, sem valores inventados. A validação do Censo passa a acusar ausência de configuração válida em vez de recorrer silenciosamente ao Quadro de Aulas ou a registros legados.
- **Cópia de turmas**: a cópia entre anos letivos continua sendo cópia de configuração da turma (não copia dados operacionais), incluindo a nova configuração de dias/horários.
- **Permissões e auditoria**: não são criados novos recursos de permissão; valem as permissões existentes de turmas e o registro de auditoria da edição da turma.
- **Interface**: a implementação reutiliza os componentes oficiais (pills clicáveis, inputs, tokens do Design System) sem novas bibliotecas ou padrões visuais; o layout segue responsivo e acessível.
- **Fora de escopo**: alteração do Quadro de Aulas, mudança de quantidade de turnos, novos relatórios, alteração de outros registros do Censo e das demais regras de matrícula.
