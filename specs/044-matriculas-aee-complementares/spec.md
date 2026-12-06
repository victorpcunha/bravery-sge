# Feature Specification: Matrículas em AEE e Atividades Complementares

**Feature Branch**: `044-matriculas-aee-complementares`

**Created**: 2026-10-24

**Status**: Draft

**Input**: User description: "Turmas de Atendimento Educacional Especializado (AEE) e de Atividades Complementares não possuem Etapa de Ensino. Hoje o cadastro de matrícula exige a etapa, o que impede a operação. Esta entrega corrige esse bloqueio, permite vínculos simultâneos do mesmo aluno (curricular, AEE e complementares) e define o faturamento de cada matrícula de AEE e Complementar individualmente, sem alterar a configuração de faturamento da escola."

## Clarifications

### Session 2026-10-24

- Q: Quantos vínculos o mesmo aluno pode ter? → A: O cenário de referência é 1 matrícula curricular, 1 de AEE e 2 de Atividades Complementares no mesmo ano letivo; os limites finais continuam sendo os do Censo.
- Q: O que exibir no campo Etapa para turmas que não exigem etapa? → A: O campo fica visível, desabilitado e com a indicação "Não Aplicável"; Subetapa segue a mesma regra.
- Q: Quando existe conflito de horário? → A: Quando dois vínculos ativos do mesmo aluno e ano têm turno coincidente e dias de funcionamento coincidentes. Turno Integral conflita com qualquer turno nos dias em comum. Turnos ou dias não coincidentes não geram conflito.
- Q: O que fazer com turma antiga sem turno? → A: O salvamento não é concluído e a mensagem orienta a correção do turno da turma; turmas novas não podem ser criadas sem turno.
- Q: Como cobrar matrículas de AEE e Complementares? → A: Por matrícula, no card "Plano de Cobrança", com a pill "Configurar faturamento para esta matrícula"; não altera nem depende da configuração de faturamento da escola.
- Q: Como tratar parcelas na edição do plano? → A: Parcelas pagas nunca são alteradas; parcelas pendentes e vencidas são recalculadas conforme os novos valores e período.
- Q: Qual matrícula usar em documentos e no Portal? → A: A matrícula curricular ativa do aluno no ano; na ausência dela, um vínculo ativo. A escolha não é configurável pelo usuário.

## Product Experience Principles Applied *(mandatory)*

### Applied Principles

- **PE-101 / PE-102 / PE-103** — O cadastro de matrícula mantém um único objetivo: vincular o aluno à turma correta. O campo Etapa comunica "Não Aplicável" quando não se aplica, e "Salvar" continua sendo a ação principal.
- **PE-201 / PE-204** — A composição de vínculos do aluno (curricular, AEE e complementares) deve deixar explícito o que é escolarização regular e o que é atendimento complementar.
- **PE-205** — O card "Plano de Cobrança" usa divulgação progressiva: os campos de cobrança só aparecem quando a pill está em "Sim".
- **PE-301 / PE-302 / PE-304** — A visão de faturamento acompanha indicadores, a lista de cobranças localiza registros e o cadastro de matrícula usa layout de criação/edição.
- **PE-401** — Cancelamento de matrícula e exclusão de vínculo com plano seguem confirmação explícita; a exclusão é bloqueada quando há parcelas pagas.
- **PE-402** — Conflito de horário informa a turma conflitante, o turno, os dias identificados e o próximo passo para correção.
- **PE-403 / PE-404** — O salvamento confirma o vínculo e o plano criados, e comunica quando não foi possível concluir por conflito ou inconsistência.
- **PE-601 / PE-602 / PE-603** — O cadastro e o card "Plano de Cobrança" permanecem utilizáveis em telas de 360 px, sem perder campos ou ações.
- **PE-901 / PE-905** — O bloqueio de horário é comunicado por texto e ícone, não apenas por cor, com linguagem objetiva.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Matricular aluno em turma sem etapa (Priority: P1)

A secretaria seleciona um aluno e uma turma de AEE ou de Atividade Complementar. O campo Etapa fica desabilitado com "Não Aplicável" e a matrícula é salva sem exigir etapa.

**Why this priority**: É o defeito que bloqueia a operação. Sem corrigi-lo, nenhuma matrícula em AEE ou Atividade Complementar pode ser concluída.

**Independent Test**: Criar uma turma de AEE e uma de Atividade Complementar sem etapa, matricular um aluno em cada uma e verificar que o salvamento conclui sem erro de campo obrigatório.

**Acceptance Scenarios**:

1. **Given** uma turma de AEE sem etapa, **When** a secretaria seleciona a turma, **Then** o campo Etapa fica desabilitado com "Não Aplicável" e não impede o salvamento.
2. **Given** uma turma de Atividade Complementar sem etapa, **When** a secretaria salva, **Then** o vínculo é criado sem mensagem de campo obrigatório.
3. **Given** uma turma Curricular, **When** a secretaria tenta salvar sem etapa, **Then** o sistema exige a etapa e indica o que falta.
4. **Given** uma turma Curricular com Atividade Complementar, **When** a secretaria salva, **Then** a etapa continua obrigatória.
5. **Given** uma matrícula de AEE ou Complementar com etapa registrada, **When** é editada e salva, **Then** a etapa deixa de ser aplicada e o vínculo permanece íntegro.
6. **Given** que a turma é trocada no cadastro, **When** o novo tipo exige etapa, **Then** a etapa passa a ser obrigatória antes de salvar; se o novo tipo não exige, o campo é limpo.

---

### User Story 2 - Manter múltiplos vínculos sem conflito de horário (Priority: P1)

A secretaria cadastra vínculos adicionais para um aluno já matriculado no ensino regular. O sistema permite a composição quando turno ou dias não coincidem, e bloqueia quando coincidem, indicando a turma conflitante.

**Why this priority**: A correção da etapa só tem valor se a escola puder operar a composição real de vínculos sem sobreposição de horários e sem tratar vínculos legítimos como duplicidade.

**Independent Test**: Com um aluno em turma curricular matutina de segunda a sexta, cadastrar AEE vespertino e duas atividades complementares sem coincidência; depois tentar um vínculo matutino de segunda a sexta e confirmar o bloqueio na interface e no servidor.

**Acceptance Scenarios**:

1. **Given** um aluno com matrícula curricular no Matutino (seg. a sex.), **When** a secretaria cadastra AEE no Vespertino, **Then** o vínculo é criado.
2. **Given** um aluno com matrícula curricular no Matutino (seg. a sex.), **When** a secretaria cadastra AEE no Matutino com os mesmos dias, **Then** o sistema bloqueia, informa a turma conflitante, o turno e os dias identificados, e orienta a correção.
3. **Given** um aluno com matrícula curricular no Matutino (seg. a sex.), **When** a secretaria cadastra AEE no Matutino apenas aos sábados, **Then** o vínculo é criado, pois não há dia coincidente.
4. **Given** que a mesma validação é feita diretamente no servidor, **Then** o resultado é o mesmo da interface.
5. **Given** um aluno já vinculado a uma turma, **When** a secretaria tenta cadastrar a mesma turma novamente, **Then** o sistema bloqueia a duplicidade.
6. **Given** um aluno com 1 curricular, 1 AEE e 2 complementares sem coincidência de turno e dias, **When** os quatro vínculos são salvos, **Then** todos coexistem sem mensagem de duplicidade.

---

### User Story 3 - Configurar o faturamento de uma matrícula de AEE ou Complementar (Priority: P1)

Na matrícula de uma turma de AEE ou de Atividade Complementar, após o card "Dados da Matrícula", aparece o card "Plano de Cobrança", com a pill "Configurar faturamento para esta matrícula" (Sim ou Não).

Com a pill em Sim, são exibidos os campos, todos obrigatórios: Valor, Vencimento, Responsável (escolhido entre os responsáveis vinculados ao aluno), Mês inicial e Mês final.

Com a pill em Não, os campos são limpos, bloqueados e ocultados. Nenhum plano é criado.

**Why this priority**: AEE e Complementares precisam de cobrança própria, sem alterar a configuração da escola nem cobrar vínculos que a escola não deseja faturar.

**Independent Test**: Criar uma matrícula de AEE com a pill em Não e confirmar que nenhum plano foi criado; repetir com a pill em Sim, preencher os campos e confirmar as parcelas; editar o plano com uma parcela paga e confirmar que ela permanece inalterada.

**Acceptance Scenarios**:

1. **Given** uma matrícula de AEE, **When** a pill está em Não, **Then** os campos não aparecem e nenhum plano é criado.
2. **Given** a pill em Sim, **When** algum campo obrigatório está vazio, **Then** o salvamento é bloqueado e cada campo pendente é sinalizado.
3. **Given** a pill em Sim e todos os campos preenchidos, **When** a matrícula é salva, **Then** o plano é criado com as parcelas do mês inicial ao mês final.
4. **Given** uma matrícula com plano e parcelas pagas, **When** o valor é alterado, **Then** as parcelas pagas permanecem inalteradas e as pendentes e vencidas recebem o novo valor.
5. **Given** uma matrícula cancelada por desistência, **When** há parcelas futuras não pagas, **Then** elas são canceladas.
6. **Given** "Salvar e continuar" em Nova Matrícula, **When** a matrícula é salva com sucesso, **Then** o card "Plano de Cobrança" volta ao estado inicial (pill em Não, campos ocultos).
7. **Given** uma matrícula curricular, **When** é criada, **Then** o card "Plano de Cobrança" não aparece e a cobrança segue a configuração existente.

---

### User Story 4 - Usar a matrícula curricular em documentos e no Portal (Priority: P2)

Documentos oficiais e o Portal do Responsável usam uma matrícula de referência por aluno e ano letivo. A referência é a matrícula curricular ativa. Sem matrícula curricular no ano, usa-se um vínculo ativo, e a etapa aparece como "Não Aplicável".

**Why this priority**: Sem uma referência única, documentos e Portal podem mostrar a turma errada, duplicar informações ou falhar ao buscar etapa.

**Independent Test**: Emitir documentos e abrir o Portal para um aluno com múltiplos vínculos; confirmar que turma, etapa e ano correspondem à matrícula curricular. Repetir com um aluno apenas de AEE e conferir "Não Aplicável".

**Acceptance Scenarios**:

1. **Given** um aluno com matrícula curricular e vínculos de AEE e Complementares, **When** um documento oficial é emitido, **Then** a referência é a curricular, independentemente da ordem de cadastro.
2. **Given** um aluno sem matrícula curricular, **When** há vínculo ativo de AEE ou Complementar, **Then** esse vínculo é a referência e a etapa aparece como "Não Aplicável".
3. **Given** que a referência não tem avaliação numérica, **When** um documento que depende de nota é emitido, **Then** o bloqueio já existente é mantido, sem trocar silenciosamente de vínculo.
4. **Given** mais de um vínculo ativo, **Then** o usuário não escolhe manualmente a matrícula de referência.

## Edge Cases

- Turma de AEE ou Complementar com etapa preenchida por engano: a etapa não é exigida e é tratada como não aplicável ao salvar.
- Turma sem turno (dado legado): bloqueia a conclusão com mensagem para corrigir a turma.
- Turno Integral: conflita com qualquer turno nos dias em comum.
- Vínculo com dias de funcionamento vazios: não há dia coincidente, portanto não conflita por dia.
- Aluno com mais vínculos do que o Censo permite: o cadastro não cria regra paralela; a exportação continua bloqueando com mensagem de limite e indicação das turmas envolvidas.
- Novo ano letivo: a composição de vínculos é específica do ano; o ano anterior não contamina a validação.
- Exclusão de vínculo: planos, referências de documentos e Portal são recalculados sem apontar para registro inexistente.
- Exclusão de vínculo com plano: exige que o plano não tenha parcelas pagas; caso contrário, a exclusão é bloqueada.
- Documento para aluno apenas de AEE: a etapa aparece como "Não Aplicável", sem inventar etapa.
- Edição de plano com redução de período: parcelas pagas permanecem; parcelas pendentes e vencidas fora do novo período são canceladas.
- Edição de plano com ampliação de período: as novas competências são geradas sem alterar parcelas pagas.
- Matrícula de AEE ou Complementar sem nenhum plano: a ausência de plano não é erro e não gera pendência.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: O sistema permite criar e editar matrícula em turma de AEE ou Atividade Complementar sem Etapa de Ensino.
- **FR-002**: O sistema exige Etapa de Ensino para turmas Curriculares e Curriculares com Atividade Complementar.
- **FR-003**: Para turmas que não exigem etapa, o campo Etapa fica visível, desabilitado e com a indicação "Não Aplicável". O campo Subetapa segue a mesma regra.
- **FR-004**: No servidor, a etapa de uma matrícula de AEE ou Complementar é ignorada. A ausência de etapa só é recusada quando o tipo da turma exigir etapa.
- **FR-005**: Ao trocar a turma no cadastro, a exigência de etapa é reavaliada conforme o novo tipo; se o novo tipo não exigir etapa, o valor é limpo.
- **FR-006**: O aluno pode ter simultaneamente 1 matrícula curricular, 1 de AEE e 2 de Atividade Complementar no mesmo ano letivo, sem duplicidade.
- **FR-007**: A matrícula duplicada na mesma turma é bloqueada, independentemente do tipo; vínculos de tipos diferentes não são duplicidade entre si.
- **FR-008**: Há conflito entre dois vínculos ativos do mesmo aluno e ano letivo quando turno e dias de funcionamento coincidem. Turno Integral conflita com qualquer turno nos dias em comum. Turnos ou dias não coincidentes não geram conflito. A regra vale entre todos os vínculos ativos, incluindo AEE e Complementares entre si.
- **FR-009**: A validação de conflito é obrigatória no servidor. A interface antecipa o alerta, mas não é a única barreira.
- **FR-010**: Turmas novas não podem ser criadas sem turno. Se uma turma antiga sem turno participar de uma validação de vínculo, o salvamento não é concluído e a mensagem orienta a correção da turma.
- **FR-011**: As mensagens de conflito identificam a turma conflitante, o turno e os dias identificados, e o próximo passo para correção.
- **FR-012**: O card "Plano de Cobrança" aparece após o card "Dados da Matrícula" e, com a pill "Configurar faturamento para esta matrícula", somente para turmas de AEE e de Atividade Complementar.
- **FR-013**: Com a pill em Sim, os campos Valor, Vencimento, Responsável, Mês inicial e Mês final são exibidos e obrigatórios.
- **FR-014**: Com a pill em Não, os campos são limpos, bloqueados e ocultados, e nenhum plano é criado.
- **FR-015**: O plano da matrícula gera uma parcela por competência, do mês inicial ao mês final, com vencimento no dia informado, seguindo as regras de geração e validação existentes: valor maior que zero, dia de vencimento válido, mês inicial não posterior ao mês final e período dentro do ano letivo. Cada vínculo tem no máximo um plano de cobrança.
- **FR-016**: O plano da matrícula pode ser editado. Parcelas pagas nunca são alteradas, em nenhuma hipótese. Parcelas pendentes e vencidas são recalculadas conforme os novos valores de Valor, Vencimento, Responsável e período. Se o período for reduzido, parcelas pendentes e vencidas fora do novo período são canceladas; se ampliado, as novas competências são geradas.
- **FR-017**: Ao cancelar a matrícula (por exemplo, desistência), as parcelas futuras não pagas do plano são canceladas, pela regra existente.
- **FR-018**: O plano da matrícula não altera nem é afetado pela configuração de faturamento da escola.
- **FR-019**: A criação, a edição e a exclusão do plano de cobrança geram auditoria com usuário, escola, data/hora, vínculo afetado e valores anteriores e novos.
- **FR-020**: A exportação do Censo gera um registro por vínculo ativo, com a etapa vazia para AEE e Complementar e preenchida para turmas curriculares.
- **FR-021**: Os limites e validações do Censo sobre vínculos continuam válidos e bloqueiam a exportação com mensagem clara, sem regra paralela de cadastro.
- **FR-022**: Documentos oficiais e o Portal usam uma matrícula de referência por aluno e ano, priorizando a curricular ativa. A escolha não é configurável pelo usuário.
- **FR-023**: Na ausência de matrícula curricular, um vínculo ativo é a referência, e a etapa aparece como "Não Aplicável" quando não existir.
- **FR-024**: O cadastro de matrícula e o card "Plano de Cobrança" são utilizáveis em telas de 360 px, sem perda de campos ou ações.
- **FR-025**: Permissões existentes de matrícula, faturamento, documentos e Portal são respeitadas. Não há novo recurso de permissão.
- **FR-026**: A exclusão de vínculo com plano exige que não existam parcelas pagas; caso contrário, a exclusão é bloqueada com mensagem que explica o motivo e o próximo passo.

### Key Entities

- **Matrícula (vínculo aluno–turma)**: vínculo do aluno com uma turma no ano letivo. A etapa é aplicável somente quando o tipo da turma exige escolarização regular.
- **Tipo de Turma**: define a exigência de etapa e o papel do vínculo (Curricular, Curricular com Atividade Complementar, AEE, Atividade Complementar).
- **Plano de Cobrança da Matrícula**: plano vinculado a uma matrícula de AEE ou Complementar, com valor, vencimento, responsável e período próprios.
- **Matrícula de Referência**: vínculo usado em documentos e Portal, com prioridade para a curricular ativa.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% das turmas de AEE e Atividade Complementar sem etapa podem ser usadas em uma matrícula sem erro de campo obrigatório.
- **SC-002**: Turmas curriculares continuam recusando matrícula sem etapa em 100% das tentativas.
- **SC-003**: Um aluno com 1 curricular, 1 AEE e 2 complementares sem coincidência de turno e dias conclui os quatro vínculos sem mensagem de duplicidade indevida.
- **SC-004**: 100% das tentativas de vínculo com turno e dias coincidentes são bloqueadas na interface e no servidor, com mensagem que identifica a turma conflitante.
- **SC-005**: 100% das parcelas pagas permanecem inalteradas após qualquer edição do plano de cobrança da matrícula.
- **SC-006**: 100% das matrículas de AEE e Complementar com a pill em Não não geram cobrança.
- **SC-007**: A exportação do Censo continua gerando um registro por vínculo ativo, sem novos erros por etapa ausente em AEE e Complementar.
- **SC-008**: 100% das consultas de documentos e do Portal para alunos com múltiplos vínculos usam a matrícula curricular como referência.

## Assumptions

- "Curricular" abrange os tipos Curricular e Curricular com Atividade Complementar. Ambos exigem etapa e contam como escolarização regular.
- Vínculos antigos de AEE ou Complementar com etapa têm a etapa ignorada e removida ao serem salvos novamente.
- O Responsável do plano é escolhido entre os responsáveis já vinculados ao aluno.
- Parcelas canceladas por desistência não são reativadas por edição posterior do plano.
- A configuração de múltiplas matrículas por escola não faz parte desta entrega, pois o plano por matrícula a substitui para AEE e Complementar.
- Cálculo de carga horária computada uma única vez entre vínculos está fora de escopo, pois o Censo não possui campo por vínculo para isso.
- Turmas novas não podem ser criadas sem turno; a ausência de turno é tratada como dado legado excepcional.
- A validação dos campos do plano segue a mesma regra da configuração de faturamento: valor maior que zero, dia de vencimento válido, mês inicial não posterior ao mês final e período dentro do ano letivo.
- Os limites finais de vínculos continuam sendo os do Censo; a composição 1 curricular + 1 AEE + 2 complementares é apenas o cenário de referência.

## Out of Scope

- Alterar o layout ou as regras do Censo além de preservar a consistência dos vínculos.
- Cálculo de carga horária computada uma única vez entre vínculos.
- Alterar a definição dos indicadores do Dashboard.
- Migrar ou recriar planos existentes em lote.
- Escolha manual da matrícula de referência em documentos ou Portal.
- Integração com provedores de pagamento.
- Novo recurso de permissão.
- Criar ou alterar configuração de faturamento por múltiplas matrículas na escola.
