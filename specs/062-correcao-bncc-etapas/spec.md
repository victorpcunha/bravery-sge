# Feature Specification: Correção Integral da BNCC e das Etapas de Ensino

**Feature Branch**: `062-correcao-bncc-etapas`

**Created**: 2026-12-29

**Status**: Draft

**Input**: User description: "Corrigir a base BNCC de todas as etapas (Educação Infantil, Ensino Fundamental e Ensino Médio, incluindo o complemento de Computação) usando como fonte canônica o dataset verificável bncc-dev/bncc-dados, corrigindo códigos ausentes, duplicidades, textos divergentes, campos de atuação social e vínculos de competências; corrigir também as etapas de ensino duplicadas/inconsistentes exibidas na Consulta da BNCC."

## Product Experience Principles Applied *(mandatory)*

### Applied Principles

- **PE-102** — A finalidade de cada tela de consulta e seleção de habilidades deve ficar clara: os dados exibidos precisam refletir a fonte oficial para que o usuário confie no conteúdo curricular apresentado.
- **PE-205** — Detalhes e agrupamentos (campos de atuação, competências, unidades temáticas e objetos de conhecimento) são exibidos conforme a seleção do usuário, sem induzir a escolhas incorretas.
- **PE-404** — Durante a atualização/reorganização da base, os estados de carregamento permanecem comunicados e não bloqueiam ações já disponíveis.
- **PE-405** — Falhas de carregamento ou divergência de dados são recuperáveis no próprio bloco afetado, sem perder filtros ou seleção.
- **PE-502** — Resultado vazio (ex.: disciplina sem habilidades BNCC correspondentes) continua distinto de carregamento e de falha, sem listar áreas incorretas.
- **PE-601** — Todas as correções preservam a funcionalidade nas telas em qualquer dispositivo, sem remover filtros ou ações existentes.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Etapas de ensino consistentes na Consulta da BNCC (Priority: P1)

Um profissional abre a Consulta da BNCC, escolhe o Ensino Médio e vê as séries com a mesma nomenclatura e sem opções duplicadas ou inconsistentes.

**Why this priority**: A duplicidade de etapas gera confusão no filtro e pode levar à consulta errada, além de revelar inconsistência entre a configuração da escola e o ano letivo.

**Independent Test**: Abrir a Consulta da BNCC em uma escola com Ensino Médio configurado e confirmar que o filtro "Etapa de Ensino" exibe exatamente uma opção para cada série, todas no mesmo padrão de nomenclatura.

**Acceptance Scenarios**:

1. **Given** uma escola com as etapas do Ensino Médio ativas, **When** o usuário abre o filtro "Etapa de Ensino", **Then** são exibidas apenas uma opção para a 1ª série, uma para a 2ª série e uma para a 3ª série, sem duplicatas.
2. **Given** que existam registros legados de etapa sem ano letivo e registros vinculados ao ano letivo atual, **When** a base é consolidada, **Then** prevalece um único registro por escola/código de etapa e os vínculos existentes não são perdidos.
3. **Given** as três séries do Ensino Médio, **When** o usuário compara os rótulos no filtro, **Then** todos seguem o mesmo padrão ("1ª Série", "2ª Série", "3ª Série").

---

### User Story 2 - Base BNCC completa e fiel em todas as etapas (Priority: P1)

Um profissional consulta a BNCC da Educação Infantil, Ensino Fundamental e Ensino Médio e encontra exatamente as aprendizagens oficiais, sem códigos faltando, sobrando ou duplicados, com textos fiéis à fonte canônica verificada.

**Why this priority**: Dados curriculares incorretos comprometem planejamento, matrizes, planos de ensino e documentos oficiais; a completude e a fidelidade da base são a base de confiança de todo o módulo.

**Independent Test**: Executar a conferência automática da base do sistema contra o snapshot canônico e verificar que todas as contagens, códigos e textos coincidem integralmente.

**Acceptance Scenarios**:

1. **Given** a Educação Infantil, **When** a base é conferida, **Then** existem 93 objetivos da BNCC 2018 e 11 objetivos do complemento de Computação, totalizando 104, sem duplicidades e com textos fiéis à fonte.
2. **Given** o Ensino Fundamental, **When** a base é conferida, **Then** existem 1.304 habilidades da BNCC 2018 (incluindo `EF04LP27`, `EF67LP31` e `EF05CI11`, sem duplicidade de `EF04LP25`) e 104 habilidades de Computação, totalizando 1.408.
3. **Given** o Ensino Médio, **When** a base é conferida, **Then** existem 183 habilidades da BNCC 2018 e 26 habilidades de Computação, totalizando 209, com textos alinhados à fonte canônica.
4. **Given** qualquer etapa, **When** a conferência de paridade é executada, **Then** não há códigos ausentes, excedentes ou duplicados em relação à fonte canônica.

---

### User Story 3 - Língua Portuguesa do Ensino Médio com campos e competências oficiais (Priority: P2)

Um profissional seleciona Linguagens e suas Tecnologias → Língua Portuguesa na tela de Competências e Habilidades e visualiza os campos de atuação social com as contagens e habilidades corretas da BNCC final homologada, incluindo todas as competências específicas vinculadas.

**Why this priority**: A organização por campo de atuação e os vínculos de competência são usados para interpretar e selecionar habilidades; divergências induzem a erro pedagógico.

**Independent Test**: Abrir Linguagens e suas Tecnologias → Língua Portuguesa e confirmar as contagens por campo, a posição de `EM13LP18`, `EM13LP19` e `EM13LP54`, e os vínculos múltiplos de competência.

**Acceptance Scenarios**:

1. **Given** Língua Portuguesa selecionada, **When** a tela agrupa por campo de atuação, **Then** exibe Todos os Campos de Atuação (18), Vida Pessoal (4), Vida Pública (5), Práticas de Estudo e Pesquisa (8), Jornalístico-Midiático (10) e Artístico-Literário (9), totalizando 54 habilidades.
2. **Given** o código `EM13LP18`, **When** o usuário expande o campo, **Then** aparece "Utilizar softwares de edição..." em Todos os Campos de Atuação, enquanto `EM13LP19` aparece em Vida Pessoal com "Apresentar-se por meio de textos multimodais..." e `EM13LP54` aparece em Artístico-Literário.
3. **Given** habilidades que possuem mais de uma competência específica (20 habilidades de Língua Portuguesa), **When** o usuário visualiza ou consulta a habilidade, **Then** todas as competências oficiais vinculadas são preservadas e exibidas.
4. **Given** uma seleção de área/componente, **When** os dados são carregados, **Then** apenas as habilidades correspondentes à área/componente selecionada são apresentadas, sem misturar áreas incompatíveis.

---

### User Story 4 - Computação e estrutura curricular disponíveis em todas as etapas (Priority: P2)

Um profissional encontra as aprendizagens de Computação na Educação Infantil, no Ensino Fundamental e no Ensino Médio, bem como as unidades temáticas, objetos de conhecimento, campos de atuação e práticas de linguagem coerentes com as habilidades oficiais.

**Why this priority**: O complemento de Computação é parte da BNCC e está ausente no Ensino Fundamental; a estrutura curricular precisa acompanhar os códigos oficiais para os filtros e seleções funcionarem.

**Independent Test**: Consultar Computação em cada etapa e verificar as contagens oficiais; consultar habilidades do Ensino Fundamental por disciplina/unidade temática e confirmar que a hierarquia corresponde ao documento oficial.

**Acceptance Scenarios**:

1. **Given** a Consulta da BNCC no Ensino Fundamental, **When** o usuário consulta Computação, **Then** as 104 habilidades `EF..CO` oficiais estão disponíveis.
2. **Given** a Educação Infantil, **When** o usuário consulta os objetivos de Computação, **Then** os 11 objetivos `EI03CO` estão disponíveis.
3. **Given** o Ensino Médio, **When** o usuário consulta Computação, **Then** as 26 habilidades `EM13CO` estão disponíveis com textos e competências oficiais.
4. **Given** qualquer habilidade do Ensino Fundamental, **When** a estrutura curricular é conferida, **Then** unidades temáticas, objetos de conhecimento, campos de atuação e práticas de linguagem correspondem à fonte canônica.

---

### User Story 5 - Dados já usados em matrizes e planos permanecem válidos (Priority: P2)

Um profissional continua usando matrizes curriculares e planos de ensino que já possuem habilidades BNCC salvas, sem perder seleções existentes.

**Why this priority**: A correção de dados não pode causar perda de configuração curricular já feita pela escola.

**Independent Test**: Conferir que todas as referências de habilidades BNCC existentes em matrizes permanecem resolvendo para habilidades válidas após a correção.

**Acceptance Scenarios**:

1. **Given** uma matriz com habilidades do Ensino Médio salvas, **When** a base é corrigida, **Then** todas as referências continuam válidas e nenhuma seleção é removida.
2. **Given** uma referência ao código duplicado `EF04LP25`, **When** a duplicidade é corrigida, **Then** a referência permanece válida para o único registro oficial do código.
3. **Given** habilidades oficiais anteriormente ausentes, **When** a base é atualizada, **Then** elas ficam disponíveis para novas seleções em matrizes e planos de ensino.

---

### Edge Cases

- O que acontece quando uma escola possui um registro legado de etapa sem ano letivo e outro registro vinculado ao ano letivo atual para o mesmo código?
- O que acontece se existirem turmas, matrizes ou outros vínculos apontando para o registro de etapa que será consolidado/removido?
- O que acontece quando um código de habilidade aparece duplicado na base atual?
- O que acontece quando uma habilidade possui mais de uma competência específica vinculada?
- O que acontece quando uma disciplina não possui área/habilidades BNCC correspondentes (ex.: Ensino Religioso ou Projeto de Vida no Ensino Médio)?
- O que acontece quando a consulta é feita sem filtro de ano letivo ou com mais de uma etapa do mesmo código no mesmo ano?
- O que acontece com referências salvas em matrizes que apontam para códigos corrigidos ou antes ausentes?
- O que acontece se a fonte canônica evoluir de versão após a importação inicial?

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: O sistema MUST exibir no filtro "Etapa de Ensino" da Consulta da BNCC exatamente uma opção por série do Ensino Médio, sem duplicatas entre registros legados e registros vinculados ao ano letivo.
- **FR-002**: As séries do Ensino Médio MUST ser padronizadas como "1ª Série", "2ª Série" e "3ª Série", preservando os vínculos existentes ao consolidar registros duplicados.
- **FR-003**: A base de Educação Infantil MUST conter exatamente os 93 objetivos da BNCC 2018 e os 11 objetivos do complemento de Computação, totalizando 104 registros únicos e fiéis à fonte canônica.
- **FR-004**: A base de Ensino Fundamental MUST conter exatamente 1.304 habilidades da BNCC 2018 e 104 habilidades do complemento de Computação, totalizando 1.408 registros únicos e fiéis à fonte canônica.
- **FR-005**: A base de Ensino Fundamental MUST incluir as habilidades ausentes `EF04LP27`, `EF67LP31` e `EF05CI11` e MUST eliminar a duplicidade de `EF04LP25` mantendo um único registro oficial.
- **FR-006**: A base de Ensino Médio MUST conter exatamente 183 habilidades da BNCC 2018 e 26 habilidades do complemento de Computação, totalizando 209 registros únicos e fiéis à fonte canônica.
- **FR-007**: Os textos das habilidades, objetivos e competências MUST corresponder à fonte canônica oficial verificada, incluindo pontuação e acentuação, sem divergências de conteúdo.
- **FR-008**: As habilidades de Língua Portuguesa do Ensino Médio MUST respeitar a organização por campo de atuação social da BNCC final homologada: Todos os Campos de Atuação (18), Vida Pessoal (4), Vida Pública (5), Práticas de Estudo e Pesquisa (8), Jornalístico-Midiático (10) e Artístico-Literário (9).
- **FR-009**: O campo de atuação social de todas as habilidades de Língua Portuguesa MUST estar preenchido com o valor oficial correspondente, inclusive `EM13LP01` a `EM13LP18` em "Todos os Campos de Atuação".
- **FR-010**: Todos os vínculos oficiais entre habilidades e competências específicas MUST ser preservados, inclusive quando uma habilidade possui múltiplas competências.
- **FR-011**: A estrutura curricular do Ensino Fundamental (unidades temáticas, objetos de conhecimento, campos de atuação e práticas de linguagem) MUST estar alinhada à fonte canônica e coerente com os códigos das habilidades.
- **FR-012**: As aprendizagens do complemento de Computação MUST estar disponíveis nas três etapas: 11 na Educação Infantil, 104 no Ensino Fundamental e 26 no Ensino Médio.
- **FR-013**: Todas as telas que consultam/selecionam habilidades BNCC (Consulta da BNCC, Competências e Habilidades, Matrizes e Plano de Ensino) MUST consumir os dados corrigidos, sem listar habilidades de áreas incompatíveis com a disciplina selecionada.
- **FR-014**: O sistema MUST impedir duplicidade de códigos de aprendizagem dentro do mesmo escopo/etapa/componente na fonte de dados.
- **FR-015**: Referências de habilidades BNCC já salvas em matrizes curriculares MUST permanecer válidas após a correção, sem remoção de seleções existentes.
- **FR-016**: A base corrigida MUST ser rastreável a uma versão fixa da fonte canônica, com registro de versão, data e atribuição de licença, e a conferência de paridade MUST ser reproduzível sem dependência de consulta online em tempo de uso.
- **FR-017**: O sistema MUST manter o comportamento de estado vazio quando não houver habilidades BNCC correspondentes à seleção, sem exibir áreas ou habilidades incorretas.
- **FR-018**: As correções de dados MUST preservar permissões, isolamento entre escolas, auditoria e regras de negócio existentes.

### Key Entities *(include if feature involves data)*

- **Etapa de Ensino**: configuração por escola/ano letivo com código, nome, tipo e status ativo; deve haver um único registro efetivo por código no escopo da escola/ano.
- **Objetivo de Aprendizagem (Educação Infantil)**: código oficial `EI...`, texto, campo de experiência, faixa/grupo etário e origem; inclui os objetivos de Computação.
- **Habilidade BNCC (Ensino Fundamental e Médio)**: código oficial (`EF...`/`EM13...`), texto, componente/área, etapa/anos de vigência e origem; inclui as habilidades de Computação.
- **Estrutura Curricular**: áreas, componentes, competências específicas, unidades temáticas, objetos de conhecimento, campos de atuação social e práticas de linguagem que organizam as aprendizagens.
- **Vínculo Habilidade–Competência**: relação N:N entre habilidades do Ensino Médio e competências específicas oficiais.
- **Fonte Canônica da BNCC**: snapshot versionado do dataset verificado (`bncc-dev/bncc-dados`) com versão, data de obtenção e licença de uso.
- **Vínculo Curricular Existente**: seleções de habilidades BNCC já gravadas em matrizes e planos de ensino, que devem permanecer válidas após a correção.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% das contagens oficiais conferem: Educação Infantil 104 (93 + 11 Computação), Ensino Fundamental 1.408 (1.304 + 104 Computação) e Ensino Médio 209 (183 + 26 Computação).
- **SC-002**: 0 códigos ausentes, excedentes ou duplicados em relação à fonte canônica em todas as etapas.
- **SC-003**: 100% dos textos de objetivos, habilidades e competências correspondem integralmente à fonte canônica verificada.
- **SC-004**: 100% dos vínculos oficiais habilidade–competência estão preservados, incluindo as 20 habilidades de Língua Portuguesa com múltiplas competências.
- **SC-005**: O filtro de etapas do Ensino Médio exibe exatamente uma entrada padronizada para cada série ("1ª Série", "2ª Série", "3ª Série"), sem duplicatas.
- **SC-006**: Língua Portuguesa exibe as contagens por campo de atuação 18/4/5/8/10/9 totalizando 54, com `EM13LP18`, `EM13LP19` e `EM13LP54` nos campos corretos.
- **SC-007**: 100% das habilidades de Computação do Ensino Fundamental (104) ficam disponíveis para consulta e seleção.
- **SC-008**: 100% das referências de habilidades BNCC já salvas em matrizes permanecem válidas, sem perda de seleções.
- **SC-009**: A conferência automática de paridade entre sistema e fonte canônica termina com 0 divergências e é reproduzível a partir da versão fixada.

## Assumptions

- A fonte canônica adotada é o repositório público `bncc-dev/bncc-dados` (dataset `dados-2026.08`, schema `schema-v1.1.0`), com licença CC BY 4.0 para os dados; será fixada uma versão específica e mantido um snapshot reproduzível com atribuição.
- O PDF `documentacao_interna/BNCC/bncc_ensino_medio.pdf` é o rascunho pré-homologação de 2018 documentado pelo próprio dataset e não deve ser usado como fonte de verdade para textos/numeração do Ensino Médio.
- A BNCC final homologada mantém 54 habilidades de Língua Portuguesa no Ensino Médio (18 em Todos os Campos de Atuação), com `EM13LP18` = "Utilizar softwares..." e `EM13LP54` = "Criar obras autorais...".
- A padronização das séries do Ensino Médio será "1ª Série", "2ª Série" e "3ª Série".
- Os códigos atuais do Ensino Médio no sistema coincidem com a fonte canônica; portanto não há necessidade de remapear seleções existentes, apenas corrigir textos, campos e vínculos de competência.
- Os PDFs de Educação Infantil e Ensino Fundamental em `documentacao_interna/BNCC/` são baseados em imagem e não serão usados como fonte de extração; o snapshot JSON do `bncc-dados` é a fonte estruturada.
- As correções não incluem novas telas, novos módulos, alterações de permissões ou mudanças no Design System.
