# Feature Specification: Turma Multietapa, Subetapas e Disciplinas por Etapa de Ensino

**Feature Branch**: `068-turma-multietapa-subetapas`

**Created**: 2026-12-30

**Status**: Draft

**Input**: User description: "Turmas:
Acredito que o card "Organização Curricular da Turma" deva aprecer após o card "Configurações", visto que o mesmo depende da Etapa Agregada / Etapa de Ensino selecionada.

No card Configurações:

O botão "Multietapa", deve ser apresentado antes dos outros campos.

Ao selecionar uma Etapa de Ensino que possua Subetapas criadas, em Estrutura Acadêmica - Etapas, o sistema não me apresenta a opção de selecionar a Subetapa. 
Isso está errado, pois se eu estou criando uma turma da Etapa Creche 0 a 3 anos, e tenho Subetapas criadas do Infantil 1 ao Infantil 3, por exemplo, eu devo selecionar quais Subetapas serão definidas para aquela turma, de acordo com a Etapa selecionada, podendo selecionar mais de uma Subetapa, se for da mesma Etapa.

Ao ATIVAR O BOTÃO "Multietapa", o sistema apresenta o campo Etapa de Ensino, conforme definido na Estrutura Curricular. Porém, acredito que ele esteja validando que Subetapa, são as multietapas e não está correto.

Selecionando multietapa e a Etapa de Infantil Unificada (0 a 5 anos), o sistema apresenta o card "Etapas de Ensino da Turma Multietapa". Neste card, ele apresenta:
"Nenhuma subetapa configurada para esta etapa na Estrutura Acadêmica." Porém, no momento, eu não deveria selecionar subetapas, mas sim as Etapas que correspondem aquela Etapa de Ensino selecionada no campo Etapa de Ensino (Infantil Unificada). No caso, eu iria selecionar, por exemplo:
Creche (0 a 3 anos) - E a subetapa do Infantil 3
Pré-escola (4 e 5 anos) - Com as subetapas do Infantil 4 e Infantil 5

Ou seja, essa turma atende O Infantil 3 ao 5 (SUBETAPAS), COM AS ETAPAS CRECHE E PRÉ-ESCOLA.

Se no card Configuração, selcionar no campo Etapa de Ensino a Etapa: Eisno fundamenta de 9 anos - multi, por exemplo, o sistema apresenta o card "Formas de Organização da turma antes do card Etapas de Ensino da Turma multietapa. Isso não é o corrto.

Com isso, No card Etapas de Ensino da Turma multietapa, eu deveria selecionar apenas as Etapas de Ensino do fundamental, visto que é multietapa. Então eu poderia selecionra, por exemplo:
1° ano
2° ano 
3° ano

Essas etapas são atendidas juntas, na mesma turma.

Com isso, afetaria o card Disciplinas, que deve se basear nas Etapas selecionadas acima.
Além disso, deve ser necessário selecionar as disciplinas, por Etapa de Ensino, visto que podem ser diferentes.
Ou seja, o sistema precisa manter uma separação, n ocard de Disciplinas, de acordo com as Etapas seleciondas daquela Turma, para não ficar bagunçado."

## Product Experience Principles Applied *(mandatory)*

### Applied Principles

- **PE-101** — O modal de Turma mantém um único objetivo (configurar a turma); a reorganização dos cards e os novos seletores não criam fluxos paralelos nem etapas extras de configuração.
- **PE-102** — A ordem dos cards e os títulos/rótulos deixam claro o que cada escolha depende: primeiro a estrutura da turma (Configurações), depois a composição multietapa e, só então, os campos que dependem das etapas escolhidas.
- **PE-201** — Configurações antecede os cards dependentes (Organização Curricular, Formas de Organização, Disciplinas); o controle Multietapa aparece antes dos demais campos que ele condiciona.
- **PE-204** — Subetapas ficam agrupadas sob a Etapa de Ensino à qual pertencem, e as Disciplinas ficam agrupadas por Etapa de Ensino componente, evitando misturar itens de origens diferentes.
- **PE-205** — Subetapas e Disciplinas só são apresentadas para Etapas efetivamente selecionadas; não se exige que o usuário percorra opções de etapas não escolhidas.
- **PE-402** — Seleções ausentes ou incompatíveis geram mensagens que identificam a Etapa/campo e indicam como corrigir, sem mensagens genéricas.
- **PE-404** — Selecionar/deselecionar Etapas, Subetapas e Disciplinas atualiza imediatamente os blocos exibidos e o estado selecionado, sem recarregar a página.
- **PE-601** — As novas seleções permanecem operáveis em celular, tablet e desktop, mantendo possível concluir o cadastro da turma em qualquer dispositivo.
- **PE-602** — Listas de Etapas, Subetapas e Disciplinas se adaptam em coluna única em telas estreitas, sem rolagem horizontal e sem perda de conteúdo.
- **PE-901** — Estados de selecionado/não selecionado e mensagens de pendência são comunicados por texto, rótulo e estrutura, não apenas por cor.
- **PE-902** — Pills, seletores e grupos de disciplinas são operáveis por teclado, na mesma ordem visual.
- **PE-905** — Rótulos e mensagens usam linguagem simples ("Etapas de Ensino da Turma Multietapa", "Subetapas da etapa", "Disciplinas por Etapa de Ensino"), sem tratar Subetapas como se fossem as Etapas da turma.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Configurações na ordem correta e subetapas em turma de etapa única (Priority: P1)

Um profissional responsável pelo cadastro de turmas abre o modal de Turma (criação ou edição) com Multietapa desativado, escolhe Tipo Curricular e uma Etapa de Ensino que possui Subetapas cadastradas na Estrutura Acadêmica. O sistema apresenta o controle Multietapa antes dos demais campos de Configurações, posiciona o card "Organização Curricular da Turma" somente depois de Configurações e exibe, dentro de Configurações, as Subetapas daquela Etapa para seleção múltipla.

**Why this priority**: Corrige a ordem dos cards e atende diretamente o caso em que a escola cria, por exemplo, uma turma de Creche (0 a 3 anos) e precisa indicar quais subetapas (Infantil 1, Infantil 2, Infantil 3) aquela turma atende.

**Independent Test**: Abrir o modal de Nova Turma, selecionar Tipo Curricular e a Etapa Educação Infantil - Creche (0 a 3 anos) em uma escola/ano com as Subetapas Infantil 1, Infantil 2 e Infantil 3 cadastradas. Verificar a ordem dos cards/controles, a presença das três Subetapas somente em Configurações, selecionar mais de uma, salvar e reabrir a turma.

**Acceptance Scenarios**:

1. **Given** o modal de Turma em criação ou edição, **When** o profissional visualiza a estrutura do formulário, **Then** o card "Organização Curricular da Turma", quando exibido, aparece depois do card "Configurações".
2. **Given** o card "Configurações", **When** o profissional o visualiza, **Then** o controle "Multietapa" é o primeiro campo do card, antes de "Etapa Agregada" e "Etapa de Ensino".
3. **Given** Multietapa desativado, Tipo Curricular e a Etapa "Educação infantil - creche (0 a 3 anos)" selecionada, **When** essa Etapa possui as Subetapas "Infantil 1", "Infantil 2" e "Infantil 3" na Estrutura Acadêmica do ano letivo, **Then** o card "Configurações" exibe o seletor de Subetapas dessa Etapa, somente com essas três opções, permitindo marcar uma ou várias.
4. **Given** o seletor de Subetapas da Creche exibido, **When** o profissional marca "Infantil 1" e "Infantil 3" e salva a turma, **Then** as duas Subetapas são persistidas e reaparecem marcadas ao reabrir a turma para edição.
5. **Given** uma Etapa selecionada com Subetapas disponíveis, **When** nenhuma Subetapa é marcada e o profissional tenta salvar, **Then** o salvamento é recusado com mensagem que identifica a Etapa e informa que ao menos uma Subetapa deve ser selecionada.
6. **Given** uma Etapa de Ensino sem Subetapas cadastradas, **When** o profissional a seleciona, **Then** nenhum seletor de Subetapas é exibido e o salvamento não exige Subetapa.
7. **Given** Subetapas da Creche já selecionadas, **When** o profissional troca a Etapa de Ensino para "Pré-escola (4 e 5 anos)", **Then** as Subetapas da Creche são removidas da seleção e passam a ser exibidas somente as Subetapas da Pré-escola, se existirem.

---

### User Story 2 - Composição multietapa da Educação Infantil por Etapas e Subetapas (Priority: P1)

Um profissional ativa "Multietapa" no card Configurações, seleciona a Etapa de Ensino "Educação infantil - unificada (0 a 5 anos)" e, no card "Etapas de Ensino da Turma Multietapa", seleciona as Etapas componentes que a turma atende — por exemplo, Creche (0 a 3 anos) e Pré-escola (4 e 5 anos) — e, dentro de cada Etapa selecionada, as Subetapas correspondentes (por exemplo, Infantil 3 na Creche e Infantil 4 e Infantil 5 na Pré-escola). A turma fica configurada como Infantil 3 ao 5, com as Etapas Creche e Pré-escola.

**Why this priority**: É o caso central relatado: hoje o card tenta tratar Subetapas como se fossem as Etapas da turma multietapa e exibe "Nenhuma subetapa configurada..." quando o correto é primeiro selecionar as Etapas componentes e, nelas, as Subetapas.

**Independent Test**: Em uma escola/ano com as Etapas Creche, Pré-escola e Infantil Unificada ativas e Subetapas cadastradas em Creche (Infantil 1 a 3) e Pré-escola (Infantil 4 e 5), ativar Multietapa, escolher Infantil Unificada, selecionar Creche + Infantil 3 e Pré-escola + Infantil 4 e 5, salvar e reabrir a turma.

**Acceptance Scenarios**:

1. **Given** o botão "Multietapa" ativado, **When** o profissional visualiza o card "Configurações", **Then** o campo "Etapa Agregada" permanece desabilitado/preenchido automaticamente e o campo "Etapa de Ensino" lista somente as Etapas de Ensino multietapa ativas na Estrutura Acadêmica da escola/ano, incluindo "Educação infantil - unificada (0 a 5 anos)".
2. **Given** Multietapa ativado e a Etapa "Educação infantil - unificada (0 a 5 anos)" selecionada, **When** o card "Etapas de Ensino da Turma Multietapa" é exibido, **Then** ele apresenta como opções de topo as Etapas componentes elegíveis "Creche (0 a 3 anos)" e "Pré-escola (4 e 5 anos)", e não Subetapas nem a mensagem "Nenhuma subetapa configurada para esta etapa na Estrutura Acadêmica." no nível da Etapa unificada.
3. **Given** o card de composição multietapa com Creche e Pré-escola disponíveis e nenhuma Etapa componente selecionada, **When** o profissional observa o card, **Then** nenhum seletor de Subetapas é exibido ainda; as Subetapas só aparecem depois que a Etapa componente correspondente é selecionada.
4. **Given** Creche e Pré-escola ativas com Subetapas cadastradas, **When** o profissional seleciona Creche, **Then** são exibidas, sob Creche, as Subetapas da Creche (ex.: Infantil 1, Infantil 2, Infantil 3), permitindo selecionar mais de uma; ao selecionar Pré-escola, são exibidas sob Pré-escola as Subetapas da Pré-escola (ex.: Infantil 4, Infantil 5), sem misturar com as da Creche.
5. **Given** o cenário do exemplo, **When** o profissional seleciona Creche + Infantil 3 e Pré-escola + Infantil 4 e Infantil 5 e salva, **Then** a turma é persistida com as Etapas componentes Creche e Pré-escola e as Subetapas Infantil 3 (vinculada à Creche), Infantil 4 e Infantil 5 (vinculadas à Pré-escola), e a reabertura restaura exatamente essa composição.
6. **Given** uma Etapa componente selecionada que possui Subetapas cadastradas, **When** nenhuma Subetapa dela está marcada e o profissional tenta salvar, **Then** o salvamento é recusado com mensagem que identifica a Etapa componente e exige ao menos uma Subetapa daquela Etapa.
7. **Given** uma Etapa componente selecionada sem Subetapas cadastradas, **When** o profissional tenta salvar, **Then** a ausência de Subetapas não bloqueia o salvamento, desde que haja ao menos uma Etapa componente selecionada.
8. **Given** Multietapa ativado e nenhuma Etapa componente selecionada, **When** o profissional tenta salvar, **Then** o salvamento é recusado com mensagem indicando que ao menos uma Etapa de Ensino componente deve ser selecionada.
9. **Given** nenhuma Etapa componente elegível esteja ativa na Estrutura Acadêmica da escola/ano para a Etapa multietapa escolhida, **When** o card é exibido, **Then** ele mostra um estado vazio que orienta a ativar as Etapas de Ensino componentes na Estrutura Acadêmica - Etapas e o salvamento permanece bloqueado.
10. **Given** Creche, Pré-escola e suas Subetapas selecionadas, **When** o profissional desmarca a Pré-escola, **Then** o bloco de Subetapas da Pré-escola e suas Subetapas selecionadas desaparecem da seleção e passam a não ser persistidos no salvamento.

---

### User Story 3 - Multietapa do Ensino Fundamental e Disciplinas separadas por Etapa (Priority: P1)

Um profissional ativa "Multietapa", seleciona a Etapa de Ensino "Ensino fundamental de 9 anos - multi" e, no card "Etapas de Ensino da Turma Multietapa", escolhe as Etapas componentes que a turma atende juntas — por exemplo, 1º Ano, 2º Ano e 3º Ano. O card "Formas de Organização da Turma" deixa de aparecer antes da composição multietapa e passa a considerar as Etapas componentes escolhidas. O card "Disciplinas" passa a apresentar um grupo separado para cada Etapa componente selecionada, com as disciplinas da matriz curricular daquela Etapa, exigindo seleção independente por Etapa.

**Why this priority**: Corrige a seleção de Etapas no multietapa do Fundamental e resolve o problema de Disciplinas misturadas, permitindo escolher currículos diferentes por ano atendido na mesma turma.

**Independent Test**: Com as Etapas 1º, 2º e 3º Ano ativas e matrizes curriculares ativas para cada uma, ativar Multietapa, escolher "Ensino fundamental de 9 anos - multi", selecionar 1º, 2º e 3º Ano, verificar a posição de Formas de Organização, selecionar disciplinas distintas por ano, tentar salvar sem disciplina no 2º Ano (deve bloquear) e salvar com todas preenchidas.

**Acceptance Scenarios**:

1. **Given** Multietapa ativado e a Etapa "Ensino fundamental de 9 anos - multi" selecionada, **When** o profissional percorre o formulário, **Then** o card "Formas de Organização da Turma" não é exibido antes do card "Etapas de Ensino da Turma Multietapa"; depois de selecionada ao menos uma Etapa componente, Formas de Organização aparece após o card de composição multietapa e lista somente formas compatíveis com as Etapas componentes selecionadas.
2. **Given** Etapas regulares do Ensino Fundamental ativas na escola/ano, **When** o card "Etapas de Ensino da Turma Multietapa" é exibido para "Ensino fundamental de 9 anos - multi", **Then** ele oferece as Etapas de Ensino componentes do Fundamental (1º ao 9º Ano), e não Subetapas como opção de topo.
3. **Given** o card de composição com as Etapas 1º, 2º e 3º Ano disponíveis, **When** o profissional seleciona as três, **Then** o card "Disciplinas" exibe três grupos distintos, na ordem das Etapas (1º Ano, 2º Ano, 3º Ano), cada um identificado com o nome da Etapa componente.
4. **Given** os três grupos de Disciplinas exibidos, **When** o profissional abre/visualiza cada grupo, **Then** cada grupo lista somente as disciplinas da matriz curricular ativa daquela Etapa no ano letivo, e uma mesma disciplina com o mesmo nome em Etapas diferentes aparece em seus respectivos grupos podendo ser marcada de forma independente.
5. **Given** os grupos de 1º, 2º e 3º Ano, **When** o profissional marca disciplinas no 1º Ano, não marca nenhuma no 2º Ano e marca no 3º Ano e tenta salvar, **Then** o salvamento é recusado com mensagem que identifica a Etapa "2º Ano" e exige ao menos uma disciplina para cada Etapa componente selecionada.
6. **Given** disciplinas marcadas nos três grupos, **When** o profissional salva e reabre a turma, **Then** as Etapas componentes e exatamente as disciplinas de cada grupo são restauradas na mesma separação por Etapa.
7. **Given** os três grupos exibidos, **When** o profissional desmarca a Etapa "2º Ano" no card de composição multietapa, **Then** o grupo "2º Ano" e suas disciplinas selecionadas deixam de existir na seleção, e o salvamento deixa de exigir disciplinas dessa Etapa.
8. **Given** uma Etapa componente selecionada que não possua matriz curricular ativa ou disciplinas disponíveis no ano letivo, **When** o card "Disciplinas" é exibido, **Then** o grupo daquela Etapa informa que não há disciplinas disponíveis e o salvamento é bloqueado até que a situação da matriz seja resolvida ou a Etapa seja desmarcada.
9. **Given** disciplinas já selecionadas por Etapa componente, **When** o profissional abre o modal de um profissional da turma, **Then** as disciplinas disponíveis para vínculo refletem as disciplinas selecionadas da turma, com identificação da Etapa componente quando houver nomes iguais em Etapas diferentes, sem misturar os vínculos entre Etapas.

---

### User Story 4 - Persistência, reabertura, cópia de turmas e dados legados (Priority: P2)

As novas seleções (Etapas componentes, Subetapas por Etapa e Disciplinas por Etapa) são persistidas e restauradas ao editar a turma, copiadas ao usar "Copiar Turmas" para outro ano letivo e tratadas de forma previsível para turmas já cadastradas antes da mudança. Permissões, isolamento por escola, auditoria e validação no servidor permanecem aplicados.

**Why this priority**: Garante que a correção não se limite à aparência do formulário e que turmas existentes e fluxos já consolidados continuem íntegros.

**Independent Test**: Salvar uma turma multietapa com composição e disciplinas por Etapa, reabrir para edição, copiar a turma para outro ano letivo com estrutura equivalente e conferir a composição preservada; abrir uma turma multietapa legada e verificar o agrupamento das Subetapas sob sua Etapa de origem; tentar salvar sem permissão e confirmar a recusa.

**Acceptance Scenarios**:

1. **Given** uma turma salva com composição multietapa ou Subetapas de etapa única e disciplinas por Etapa, **When** a turma é reaberta para edição, **Then** todos os vínculos são restaurados: Etapa de Ensino principal, Multietapa, Etapas componentes, Subetapas vinculadas a cada Etapa e disciplinas de cada Etapa componente.
2. **Given** uma turma com composição multietapa e disciplinas por Etapa, **When** o profissional a copia para outro ano letivo usando a Cópia de Turmas, **Then** a turma copiada recebe as Etapas componentes, as Subetapas correspondentes e as disciplinas por Etapa, remapeadas para as estruturas do ano de destino, preservando os avisos e bloqueios já existentes quando algum item não estiver disponível no destino.
3. **Given** uma turma multietapa já cadastrada com Subetapas salvas em formato legado (lista única, sem separação explícita por Etapa), **When** a turma é aberta para edição, **Then** cada Subetapa é apresentada sob a Etapa de Ensino à qual pertence, sem misturar Subetapas de Etapas diferentes e sem descartar silenciosamente os dados existentes.
4. **Given** uma turma existente que passe a ter pendência em relação às novas regras (ex.: Etapa com Subetapas cadastradas posteriormente, Etapa componente inativa ou seleção ausente), **When** ela é aberta para edição, **Then** o sistema sinaliza a pendência e exige a correção antes de salvar, sem transferir automaticamente a seleção para outra Etapa.
5. **Given** um usuário sem permissão de criar/editar turmas ou de outra escola, **When** tenta salvar alterações de composição/Subetapas/Disciplinas por qualquer caminho, **Then** a operação é recusada pelas regras de permissão e isolamento existentes.
6. **Given** uma criação ou edição de turma concluída com sucesso, **When** a auditoria é consultada, **Then** a alteração da configuração da turma (incluindo composição, Subetapas e disciplinas por Etapa) está registrada com usuário, escola, data/hora, entidade e operação.
7. **Given** uma tentativa de salvar dados inválidos diretamente no sistema (fora da interface), **When** a validação autoritativa é executada, **Then** a gravação é recusada e nenhuma configuração inválida ou seleção órfã é persistida.
8. **Given** uma turma salva, **When** o Censo Escolar é exportado, **Then** a Etapa de Ensino principal selecionada em Configurações continua sendo a referência da turma para o Censo e demais módulos, sem alteração de layout ou regras de exportação por causa desta funcionalidade.

---

### Edge Cases

- Alternar "Multietapa" de desativado para ativado ou vice-versa: as seleções da configuração anterior (Etapa de Ensino, Etapas componentes, Subetapas e disciplinas por Etapa) são limpas e o salvamento fica bloqueado até que uma nova configuração válida seja definida.
- Trocar a Etapa de Ensino multietapa (ex.: de Infantil Unificada para Ensino Fundamental - multi): as Etapas componentes, Subetapas e disciplinas da composição anterior são removidas e não podem ser salvas com a nova Etapa.
- Trocar a Etapa de Ensino em turma de etapa única: as Subetapas e disciplinas da Etapa anterior são removidas; nenhuma Subetapa de outra Etapa permanece selecionada.
- Desmarcar uma Etapa componente com Subetapas e disciplinas já selecionadas: Subetapas e disciplinas daquela Etapa são removidas da seleção e do salvamento.
- Etapa componente sem Subetapas cadastradas: pode ser selecionada e salva normalmente; nenhuma mensagem de erro de Subetapa é exibida.
- Etapa componente com Subetapas cadastradas e nenhuma Subetapa marcada: salvamento bloqueado com mensagem que identifica a Etapa componente.
- Duas Etapas componentes com Subetapas de mesmo nome (ex.: "Infantil 1" em etapas distintas): cada Subetapa é identificada pela Etapa à qual pertence e nunca é associada à outra Etapa.
- Disciplina com o mesmo nome em duas Etapas componentes: aparece nos dois grupos, e marcar/desmarcar em um grupo não altera o outro.
- Grupo de disciplinas de uma Etapa componente sem matriz ativa ou sem disciplinas: mensagem informativa e salvamento bloqueado enquanto aquela Etapa estiver selecionada.
- Turma de Educação Infantil (cuja matriz usa Campos de Experiência e não exibe o card Disciplinas): a exigência de disciplinas por Etapa não se aplica enquanto o card Disciplinas não for aplicável.
- Etapa componente ou Subetapa desativada/excluída da Estrutura Acadêmica após o salvamento da turma: ao reabrir, a seleção inválida é sinalizada e não pode ser silenciosamente realocada para outra Etapa; o salvamento exige revisão.
- Nenhuma Etapa componente elegível ativa na escola/ano: estado vazio orientando a Estrutura Acadêmica - Etapas e salvamento bloqueado.
- Turma legada com Multietapa ativado e Subetapas em lista única: Subetapas são agrupadas sob sua Etapa de origem; se alguma Subetapa não corresponder a uma Etapa componente selecionada, a pendência é exibida sem descarte silencioso.
- Duas abas ou usuários editando a mesma turma: prevalece a última gravação válida; nenhuma gravação inválida ou parcial é aceita pelo sistema.
- Dispositivos de 320px: os grupos de Etapas componentes, Subetapas e Disciplinas empilham-se verticalmente, sem rolagem horizontal e sem perda de rótulos ou controles.
- Navegação apenas por teclado: todos os seletores de Multietapa, Etapas componentes, Subetapas e Disciplinas são alcançáveis e acionáveis, com estados selecionado/não selecionado perceptíveis sem depender apenas de cor.

## Requirements *(mandatory)*

### Functional Requirements

#### Ordem dos cards e hierarquia das dependências

- **FR-001**: No modal de Turma (criação e edição), o controle **"Multietapa"** DEVE ser o primeiro campo do card **"Configurações"**, aparecendo antes de "Etapa Agregada" e "Etapa de Ensino".
- **FR-002**: O card **"Organização Curricular da Turma"** NÃO DEVE aparecer antes do card **"Configurações"**; quando exibido, DEVE ser posicionado depois de "Configurações" e continuar condicionado à Etapa Agregada/Etapa de Ensino selecionada e ao Tipo de Turma.
- **FR-003**: O card **"Etapas de Ensino da Turma Multietapa"** DEVE aparecer somente quando "Multietapa" estiver ativado e uma Etapa de Ensino multietapa estiver selecionada em Configurações.
- **FR-004**: O card **"Formas de Organização da Turma"**, quando exibido em turma multietapa, DEVE aparecer depois do card "Etapas de Ensino da Turma Multietapa" e somente após ao menos uma Etapa componente selecionada; suas opções DEVEM considerar as Etapas componentes selecionadas.
- **FR-005**: Em turma de etapa única (Multietapa desativado), a exibição e a posição relativa dos demais cards existentes (Identificação, Turnos e Dias de funcionamento, Tipo da Turma, Atividades Complementares, Formas de Organização, Disciplinas e Profissionais) permanecem como hoje, ressalvadas as novas regras de Subetapas e Disciplinas definidas nesta especificação.

#### Configurações — Subetapas em turma de etapa única

- **FR-006**: Com "Multietapa" desativado, ao selecionar uma Etapa de Ensino que possua Subetapas cadastradas na Estrutura Acadêmica para a escola/ano letivo, o sistema DEVE exibir no card "Configurações", abaixo de "Etapa de Ensino", um seletor de Subetapas daquela Etapa.
- **FR-007**: O seletor de Subetapas DEVE listar somente as Subetapas pertencentes à Etapa de Ensino selecionada e permitir seleção múltipla (uma ou várias Subetapas da mesma Etapa).
- **FR-008**: Quando a Etapa de Ensino selecionada possuir Subetapas cadastradas, ao menos uma Subetapa DEVE ser selecionada para permitir o salvamento da turma; a ausência de seleção DEVE bloquear o salvamento com mensagem que identifica a Etapa e o campo pendente.
- **FR-009**: Quando a Etapa de Ensino selecionada não possuir Subetapas cadastradas, nenhum seletor de Subetapas DEVE ser exibido e nenhuma Subetapa pode ser exigida no salvamento.
- **FR-010**: Alterar a Etapa de Ensino selecionada em turma de etapa única DEVE limpar as Subetapas (e disciplinas) selecionadas da Etapa anterior, impedindo que uma Subetapa de outra Etapa permaneça marcada ou seja persistida.

#### Multietapa — Etapa principal e Etapas componentes

- **FR-011**: Com "Multietapa" ativado, o campo "Etapa Agregada" DEVE permanecer desabilitado e preenchido automaticamente a partir da Etapa de Ensino multietapa selecionada; o campo "Etapa de Ensino" DEVE listar somente as Etapas de Ensino multietapa ativas na Estrutura Acadêmica da escola/ano letivo.
- **FR-012**: Selecionar "Multietapa" DEVE exigir a escolha de uma Etapa de Ensino multietapa; ao ativar ou desativar o botão, as seleções anteriores dependentes da configuração anterior DEVEM ser limpas e o salvamento bloqueado até nova configuração válida.
- **FR-013**: Após selecionar uma Etapa de Ensino multietapa, o card **"Etapas de Ensino da Turma Multietapa"** DEVE permitir selecionar uma ou mais **Etapas de Ensino componentes** elegíveis para aquela Etapa multietapa e ativas na Estrutura Acadêmica da escola/ano letivo.
- **FR-014**: A seleção de topo do card "Etapas de Ensino da Turma Multietapa" DEVE ser de Etapas de Ensino componentes, nunca de Subetapas; a própria Etapa multietapa selecionada em Configurações NÃO DEVE ser oferecida como sua própria Etapa componente.
- **FR-015**: Ao menos uma Etapa de Ensino componente DEVE ser selecionada para permitir o salvamento de uma turma com "Multietapa" ativado; sem Etapa componente, o salvamento DEVE ser bloqueado com mensagem específica.
- **FR-016**: Para cada Etapa de Ensino componente selecionada que possua Subetapas cadastradas na Estrutura Acadêmica da escola/ano letivo, o sistema DEVE exibir, vinculado àquela Etapa componente, um seletor de Subetapas com seleção múltipla, contendo somente as Subetapas daquela Etapa componente.
- **FR-017**: Quando uma Etapa componente selecionada possuir Subetapas cadastradas, ao menos uma Subetapa dessa Etapa DEVE ser selecionada para permitir o salvamento; a mensagem de bloqueio DEVE identificar a Etapa componente pendente.
- **FR-018**: Quando uma Etapa componente selecionada não possuir Subetapas cadastradas, ela DEVE poder ser mantida selecionada e salva sem exigir Subetapa.
- **FR-019**: Subetapas só podem ser exibidas/selecionadas sob a Etapa de Ensino à qual pertencem; selecionar ou desmarcar Subetapas de uma Etapa componente NÃO DEVE afetar as Subetapas de outra Etapa componente.
- **FR-020**: O card "Etapas de Ensino da Turma Multietapa" NÃO DEVE exibir a mensagem "Nenhuma subetapa configurada para esta etapa na Estrutura Acadêmica." no nível da Etapa multietapa selecionada em Configurações. A ausência de Subetapas só pode ser informada de forma neutra para uma Etapa componente já selecionada que não possua Subetapas, sem bloquear o salvamento por esse motivo.
- **FR-021**: Quando não houver nenhuma Etapa componente elegível ativa na Estrutura Acadêmica da escola/ano para a Etapa multietapa selecionada, o card DEVE exibir um estado vazio que oriente a ativar as Etapas de Ensino componentes na Estrutura Acadêmica - Etapas, e o salvamento DEVE permanecer bloqueado.
- **FR-022**: Desmarcar uma Etapa componente DEVE remover da seleção e do salvamento as Subetapas e disciplinas a ela vinculadas; a Etapa não deve constar da composição final da turma.
- **FR-023**: Alterar a Etapa de Ensino multietapa selecionada em Configurações DEVE limpar as Etapas componentes, Subetapas e disciplinas por Etapa da composição anterior, bloqueando o salvamento até que uma nova composição válida seja definida.
- **FR-024**: Em turma multietapa, o card "Formas de Organização da Turma" permanece opcional como hoje e, quando exibido, DEVE oferecer apenas as formas compatíveis com todas as Etapas componentes selecionadas; sem Etapa componente selecionada, o card não deve ser exibido.

#### Disciplinas por Etapa de Ensino

- **FR-025**: Em turma com "Multietapa" ativado e para a qual o card "Disciplinas" é aplicável (turma curricular não pertencente à Educação Infantil), o card **"Disciplinas"** DEVE ser organizado em grupos distintos, um para cada Etapa de Ensino componente selecionada, na ordem das Etapas, cada grupo identificado com o nome da Etapa componente.
- **FR-026**: Cada grupo de Disciplinas DEVE listar somente as disciplinas da matriz curricular ativa da respectiva Etapa componente para a escola/ano letivo, mantendo a seleção independente por Etapa.
- **FR-027**: Uma disciplina com o mesmo nome (ou mesma origem) em Etapas componentes diferentes DEVE ser apresentada no grupo de cada Etapa e suas marcações DEVEM ser independentes entre si, sem que marcar/desmarcar em uma Etapa altere a outra.
- **FR-028**: Em turma multietapa, para cada Etapa componente selecionada, DEVE ser exigida ao menos uma disciplina selecionada naquele grupo para permitir o salvamento; a mensagem de bloqueio DEVE identificar a(s) Etapa(s) componente(s) sem disciplina.
- **FR-029**: Quando uma Etapa componente selecionada não possuir matriz curricular ativa ou disciplinas disponíveis no ano letivo, o grupo correspondente DEVE informar a ausência e o salvamento DEVE ser bloqueado enquanto a Etapa permanecer selecionada.
- **FR-030**: O card "Disciplinas" de turma multietapa DEVE oferecer controles de seleção por grupo (incluindo selecionar/limpar todas as disciplinas daquele grupo), sem que a ação em um grupo altere os demais.
- **FR-031**: Desmarcar uma Etapa componente DEVE remover o grupo de Disciplinas e todas as seleções daquela Etapa; ao salvar e reabrir a turma, as Etapas componentes e exatamente as disciplinas selecionadas em cada grupo DEVEM ser restauradas.
- **FR-032**: Em turma de etapa única, o card "Disciplinas" continua baseado na Etapa de Ensino selecionada e mantém a exigência de ao menos uma disciplina quando aplicável; alterar a Etapa de Ensino DEVE limpar as disciplinas selecionadas da Etapa anterior.
- **FR-033**: No modal de profissional da turma, as disciplinas disponíveis para vínculo DEVEM refletir as disciplinas selecionadas na turma; quando houver disciplinas de Etapas componentes diferentes com o mesmo nome, a interface DEVE identificar a Etapa para evitar ambiguidade, preservando a seleção por par Etapa-disciplina.

#### Persistência, validação autoritativa e integrações

- **FR-034**: O salvamento da turma DEVE persistir de forma consistente: Etapa de Ensino principal, indicador de Multietapa, Etapas de Ensino componentes, Subetapas vinculadas a cada Etapa (principal na turma de etapa única; componentes na turma multietapa) e disciplinas selecionadas por Etapa componente.
- **FR-035**: A validação das regras de composição, Subetapas e disciplinas por Etapa DEVE ser autoritativa no sistema, rejeitando qualquer gravação que viole esta especificação, independentemente da interface utilizada.
- **FR-036**: O sistema DEVE recusar o salvamento, sem persistir configuração inválida, quando: Multietapa ativado sem Etapa componente; Etapa componente com Subetapas sem Subetapa selecionada; Subetapa selecionada que não pertence à Etapa correspondente; disciplina selecionada de Etapa não selecionada; Etapa componente selecionada sem ao menos uma disciplina quando o card Disciplinas se aplica; Etapa de etapa única com Subetapas sem Subetapa selecionada; ou seleções remanescentes de uma Etapa/configuração anterior.
- **FR-037**: Ao reabrir uma turma para edição, o sistema DEVE restaurar a configuração exata salva (Etapa principal, Multietapa, Etapas componentes, Subetapas por Etapa e disciplinas por Etapa).
- **FR-038**: Turmas já cadastradas DEVEM abrir com seus dados preservados; Subetapas legadas de turmas multietapa DEVEM ser associadas à Etapa de Ensino à qual pertencem e exibidas sob a Etapa componente correspondente, sem mistura e sem descarte silencioso. Pendências decorrentes das novas regras DEVEM ser sinalizadas e exigir revisão antes de novo salvamento.
- **FR-039**: A funcionalidade de Cópia de Turmas entre anos letivos DEVE copiar também as Etapas componentes, as Subetapas vinculadas a cada Etapa e as disciplinas selecionadas por Etapa, remapeando-as para as estruturas equivalentes do ano de destino e preservando os avisos, bloqueios e a compensação já existentes.
- **FR-040**: A Etapa de Ensino selecionada em Configurações permanece sendo a Etapa de Ensino principal/referência da turma para o Censo Escolar e demais módulos; a composição multietapa e as Subetapas não DEVEM alterar silenciosamente a Etapa principal, o layout do Censo ou as regras de exportação existentes.
- **FR-041**: As permissões existentes de criação/edição de turmas, o isolamento por escola e os registros de auditoria do módulo DEVEM ser mantidos; nenhum novo recurso de permissão é criado, e alterações de composição/Subetapas/Disciplinas DEVEM constar da auditoria da turma.
- **FR-042**: As novas seleções e mensagens DEVEM funcionar de 320px ao desktop, empilhando grupos em coluna única em telas estreitas, sem rolagem horizontal e sem perda de informação.

#### Apresentação, feedback e acessibilidade

- **FR-043**: Os controles de Multietapa, Etapas componentes, Subetapas e Disciplinas DEVEM ser operáveis por teclado, com foco visível e ordem de navegação coerente com a ordem visual.
- **FR-044**: Os estados selecionado/não selecionado, pendente e erro NÃO DEVEM depender exclusivamente de cor; DEVEM ser comunicados também por texto, rótulo, estrutura ou indicador visual adicional.
- **FR-045**: Mensagens de erro DEVEM usar linguagem simples, identificar a Etapa/campo pendente e informar a ação necessária (ex.: "Selecione ao menos uma subetapa de Creche (0 a 3 anos)." ou "Selecione ao menos uma disciplina para o 2º Ano.").

### Key Entities *(include if feature involves data)*

- **Turma**: cadastro da turma, com sua Etapa de Ensino principal, indicador de Multietapa, Tipo de Turma, Turnos/Dias, Formas de Organização e demais dados existentes. Passa a manter uma composição de Etapas/Subetapas e disciplinas por Etapa.
- **Configuração de Etapas da Turma**: conjunto das escolhas de estrutura acadêmica da turma. Pode ser de dois tipos: (a) etapa única — Etapa de Ensino principal + Subetapas daquela Etapa; ou (b) multietapa — Etapa de Ensino multietapa principal + Etapas de Ensino componentes + Subetapas de cada Etapa componente.
- **Etapa de Ensino Principal**: Etapa selecionada no campo "Etapa de Ensino" do card Configurações. Em turma multietapa, é a Etapa multietapa (ex.: Infantil Unificada, Ensino Fundamental - multi) que define o universo de Etapas componentes elegíveis e permanece como referência para o Censo e demais módulos.
- **Etapa de Ensino Componente**: Etapa regular que compõe uma turma multietapa (ex.: Creche, Pré-escola, 1º Ano, 2º Ano, EJA anos iniciais). Selecionável apenas no card "Etapas de Ensino da Turma Multietapa", entre as Etapas elegíveis e ativas para a Etapa multietapa principal.
- **Mapa de Etapas Componentes por Etapa Multietapa**: regra de domínio que relaciona cada Etapa de Ensino multietapa às Etapas regulares que podem compô-la. Por exemplo: Educação Infantil Unificada (0 a 5 anos) → Creche (0 a 3 anos) e Pré-escola (4 e 5 anos); Ensino Fundamental de 9 anos - multi → 1º ao 9º Ano; Educação Infantil e Ensino Fundamental - multietapa → Etapas regulares de Educação Infantil e Ensino Fundamental; EJA Multietapas → EJA Fundamental anos iniciais e anos finais.
- **Subetapa da Turma**: Subetapa cadastrada na Estrutura Acadêmica, vinculada a uma Etapa de Ensino (principal, em turma de etapa única; ou componente, em turma multietapa). A turma pode selecionar uma ou várias Subetapas da mesma Etapa; uma Subetapa nunca pertence a mais de uma Etapa da turma.
- **Disciplina da Turma por Etapa**: vínculo entre a turma, uma Etapa de Ensino componente e uma disciplina da matriz curricular ativa daquela Etapa no ano letivo. A mesma disciplina pode existir em Etapas diferentes com vínculos independentes; a seleção é obrigatória por Etapa componente quando o card Disciplinas se aplica.
- **Validação de Composição da Turma**: conjunto de regras que verifica presença de Etapa componente, vínculo das Subetapas à Etapa correta, obrigatoriedade de Subetapas quando existirem, presença de disciplinas por Etapa e coerência entre seleções e Etapas ativas.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Em 100% dos cenários de criação/edição avaliados, o controle "Multietapa" aparece antes de "Etapa Agregada" e "Etapa de Ensino", o card "Organização Curricular da Turma" aparece depois de "Configurações" e, em turma multietapa, "Formas de Organização da Turma" não aparece antes de "Etapas de Ensino da Turma Multietapa" nem antes de haver Etapa componente selecionada.
- **SC-002**: Em 100% das Etapas de Ensino que possuem Subetapas cadastradas na escola/ano, ao selecioná-la em turma de etapa única, o seletor de Subetapas é exibido no card Configurações somente com as Subetapas daquela Etapa, e 100% das seleções múltiplas válidas são salvas e restauradas.
- **SC-003**: Em 100% das seleções de Etapa de Ensino sem Subetapas cadastradas, nenhum seletor de Subetapas é exibido e nenhum bloqueio indevido ocorre; em 100% das Etapas com Subetapas cadastradas, tentativas de salvar sem selecionar ao menos uma Subetapa são recusadas com mensagem que identifica a Etapa.
- **SC-004**: No cenário de Multietapa + Infantil Unificada, 100% das vezes o card de composição oferece Creche e Pré-escola como Etapas componentes e exibe as Subetapas dentro de cada Etapa selecionada; a combinação Creche + Infantil 3 e Pré-escola + Infantil 4 e 5 é salva e restaurada exatamente, e 0 Subetapas aparecem no nível da Etapa unificada ou associadas à Etapa errada.
- **SC-005**: Em 100% das turmas multietapa salvas, existe ao menos uma Etapa componente e ao menos uma Subetapa para cada Etapa componente que possua Subetapas cadastradas; 100% das tentativas de salvar sem esses requisitos são recusadas com identificação da Etapa pendente.
- **SC-006**: No cenário de Multietapa + Ensino Fundamental - multi com seleção de 1º, 2º e 3º Ano, o card Disciplinas exibe 3 grupos distintos na ordem das Etapas, 100% das disciplinas listadas pertencem à matriz da respectiva Etapa e seleções independentes são salvas/restauradas exatamente; 100% das tentativas de salvar sem disciplina em qualquer Etapa selecionada são recusadas com mensagem que identifica a Etapa.
- **SC-007**: Em 100% das trocas de Etapa, trocas de configuração de Multietapa e desmarcações de Etapa componente, nenhuma Subetapa ou disciplina da configuração removida permanece selecionada ou é persistida (0 seleções órfãs).
- **SC-008**: Em 100% das tentativas de gravação inválida (sem Etapa componente, Subetapa de Etapa incorreta, disciplina de Etapa não selecionada, ausência de Subetapa/disciplina obrigatória, seleção residual), o sistema recusa o salvamento e 0 registros inválidos são persistidos.
- **SC-009**: Em 100% das turmas salvas com as novas configurações, a reabertura restaura exatamente Etapa principal, Multietapa, Etapas componentes, Subetapas por Etapa e disciplinas por Etapa; a Cópia de Turmas preserva essas informações no destino em 100% dos casos com estruturas equivalentes.
- **SC-010**: Em larguras de 320px a 1920px, os grupos de Etapas componentes, Subetapas e Disciplinas permanecem legíveis e operáveis sem rolagem horizontal e sem perda de conteúdo; um usuário consegue concluir o cadastro de uma turma multietapa apenas com teclado.
- **SC-011**: 0 regressões são observadas nos fluxos existentes de turma de etapa única sem Subetapas, permissões, isolamento por escola, auditoria, Censo Escolar e demais consumidores da Etapa de Ensino principal da turma; 100% das alterações relevantes permanecem auditadas.
- **SC-012**: Ao selecionar/deselecionar Etapa componente, Subetapa ou disciplina, os blocos dependentes (Subetapas, Disciplinas, Formas de Organização) e mensagens de pendência são atualizados sem recarregar a página em menos de 1 segundo.

## Assumptions

- **Ordem completa dos cards**: a sequência visual esperada no modal de Turma é Identificação → Turnos e Dias de funcionamento → Tipo da Turma → [Atividades Complementares, se aplicável] → Configurações → [Etapas de Ensino da Turma Multietapa, se aplicável] → [Organização Curricular da Turma, se aplicável] → [Formas de Organização da Turma, se aplicável] → [Disciplinas, se aplicável] → Profissionais. Cards condicionais só aparecem quando seus critérios de aplicabilidade forem atendidos.
- **Subetapas obrigatórias quando existirem**: a partir do relato de que o profissional "deve selecionar quais Subetapas serão definidas para aquela turma", foi assumido que, quando a Etapa (única ou componente) possui Subetapas cadastradas na Estrutura Acadêmica do ano, a seleção de ao menos uma Subetapa daquela Etapa é obrigatória para salvar; se não houver Subetapas cadastradas, nenhuma é exigida.
- **Mapa de Etapas componentes**: para a Etapa multietapa selecionada, as Etapas componentes elegíveis são as Etapas regulares ativas na escola/ano, conforme o mapa de domínio: Infantil Unificada (código INEP 3) → Creche (1) e Pré-escola (2); Ensino Fundamental de 9 anos - multi (22) → 1º ao 9º Ano (14 a 21 e 41); Educação Infantil e Ensino Fundamental - multietapa (56) → Etapas regulares de Educação Infantil e Ensino Fundamental (1, 2, 14 a 21, 41), sem incluir a própria Etapa multietapa; EJA Multietapas (72) → EJA Fundamental anos iniciais (69) e anos finais (70). Apenas Etapas componentes ativas na Estrutura Acadêmica da escola/ano são oferecidas.
- **Multietapa desativado não cria composição**: com o botão Multietapa desativado, a turma é de etapa única e usa a Etapa de Ensino selecionada como Etapa principal, com suas Subetapas diretas; o comportamento multietapa (Etapas componentes e Subetapas por componente) só se aplica com o botão ativado.
- **Disciplinas por Etapa**: a exigência de ao menos uma disciplina por Etapa componente selecionada vale quando o card "Disciplinas" é aplicável (turmas curriculares que não sejam de Educação Infantil). Em Educação Infantil, o card continua não sendo exibido e a seleção de disciplinas por Etapa não é exigida.
- **Formas de Organização em multietapa**: a seleção de Forma de Organização continua opcional como hoje; em multietapa, quando exibida, considera apenas as formas compatíveis com todas as Etapas componentes selecionadas (interseção) e só aparece após ao menos uma Etapa componente selecionada. Sem Etapa componente, o card não é exibido.
- **Etapa principal e Censo**: a Etapa de Ensino escolhida no campo "Etapa de Ensino" de Configurações continua sendo a Etapa de Ensino principal da turma para o Censo Escolar e os demais módulos; as Etapas componentes e Subetapas compõem a turma sem alterar automaticamente a Etapa principal nem o layout/regras de exportação do Censo.
- **Compatibilidade com dados legados**: turmas já cadastradas não são descartadas; Subetapas legadas de turmas multietapa são agrupadas sob sua Etapa de origem. Quando uma turma existente não atender às novas exigências (por exemplo, passar a haver Subetapas na Etapa, ou haver seleção pendente), a edição sinaliza a pendência e exige correção antes de salvar, sem transferir seleções automaticamente.
- **Cópia de Turmas**: a cópia entre anos letivos continua copiando apenas configuração da turma (não dados operacionais), agora incluindo composição multietapa, Subetapas por Etapa e disciplinas por Etapa, com remapeamento para o ano de destino e os mesmos avisos/bloqueios já existentes para itens ausentes.
- **Permissões e auditoria**: nenhum novo recurso de permissão é criado; valem as permissões existentes de Turmas e o registro de auditoria das alterações da turma.
- **Interface e Design System**: a implementação reutiliza os componentes oficiais (pills, seletores, inputs, tokens e layouts do Design System), sem novas bibliotecas ou padrões visuais; o resultado deve funcionar em Light Mode, Dark Mode e larguras de 320px a desktop.
- **Fora de escopo**: alterar as regras de cadastro de Etapas/Subetapas na Estrutura Acadêmica, alterar o layout ou as regras do Censo Escolar, alterar matrículas/rematrículas, mudar o funcionamento do Quadro de Aulas ou criar novos módulos/relatórios.
