# Research: Cópia de Turmas entre Anos Letivos

**Feature**: `specs/063-copia-turmas`
**Date**: 2026-12-30
**Status**: Complete (sem NEEDS CLARIFICATION pendente)

Este documento registra as decisões técnicas e de produto que orientam o plano. Cada decisão informa o que foi escolhido, por quê e o que foi descartado.

---

## R-01 — Rastreabilidade da cópia por coluna na própria turma

**Decisão**: adicionar `turmas.turma_origem_id UUID REFERENCES turmas(id) ON DELETE SET NULL` e um índice único parcial:

```sql
CREATE UNIQUE INDEX uq_turmas_origem_ano_letivo
  ON turmas (turma_origem_id, ano_letivo_id)
  WHERE turma_origem_id IS NOT NULL;
```

Semântica:
- `NULL` = turma criada manualmente ou cuja origem foi excluída;
- turma copiada aponta para a turma de origem;
- o índice único garante, no banco, no máximo uma turma copiada por (origem, ano letivo de destino), inclusive sob duplo clique/corrida;
- excluir a turma criada no destino remove a linha e libera a origem para nova cópia (FR-030);
- renomear a turma no destino não altera o vínculo, então a origem continua reconhecida como já copiada;
- excluir a turma de origem apenas limpa o vínculo (`SET NULL`) e preserva a turma do destino.

**Rationale**: o requisito "turma já copiada anteriormente para o mesmo ano letivo não é copiada novamente" precisa sobreviver a renomeações e não pode depender de comparação de nome (que falha após renomear). Uma coluna auto-referenciada resolve leitura e escrita em uma única linha, sem tabela extra nem join, e o índice parcial dá a garantia transacional que a checagem em memória não dá em concorrência.

**Alternativas consideradas**:
- **Tabela de mapeamento `turmas_copias`**: descartada — exigiria mais um join/limpeza manual ao excluir a turma de destino; o vínculo na própria turma já carrega a relação e o cascade necessário.
- **Detectar por nome/etapa/data**: descartada — renomear a turma copiada ou copiar turmas homônimas legítimas em anos diferentes quebra a heurística.
- **Bloquear cópia futura mesmo após excluir a turma copiada**: descartada — a spec (FR-030) define que excluir a turma no destino devolve a origem à elegibilidade; a linha só existe enquanto a turma existir.

---

## R-02 — Execução em Server Actions, sem API Route nem RPC

**Decisão**: criar `src/lib/actions/turmas-copia.ts` (`'use server'`) com três actions assíncronas:
1. `verificarPreRequisitosCopiaTurmas(schoolId, pessoaId)` — chamada ao clicar no botão; devolve anos encerrados, ano ativo e `podeCopiar`.
2. `listarTurmasCopia(schoolId, anoLetivoOrigemId, pessoaId)` — carrega as turmas do ano encerrado selecionado.
3. `copiarTurmas(input)` — valida, executa a cópia e devolve o resultado detalhado.

Regras puras (tipos, normalização de nome, vínculo ativo na data, rótulos de motivo, textos fixos) ficam em `src/lib/turmas-copia.ts`, módulo neutro sem `'use server'` (Turbopack exige que arquivos `'use server'` exportem apenas funções assíncronas).

**Rationale**: segue a Constituição (I — Server Actions First; IX — Feature-Based). As regras de cópia dependem de leituras e mapeamentos ricos (etapas, matrizes, disciplinas/campos de experiência, vínculos profissionais, auditoria best-effort) que já são feitos em TypeScript no restante do sistema; reproduzir tudo em PL/pgSQL aumentaria muito o custo e a superfície de erro.

**Alternativas consideradas**:
- **Função RPC transacional no PostgreSQL**: descartada — daria atomicidade total, mas concentraria regras de negócio complexas fora das Server Actions, exigiria validação de sessão/permissão dentro do banco e dificultaria devolver o resultado detalhado por turma/disciplina. A atomicidade por turma é obtida por compensação (R-09).
- **API Route**: proibida pela Constituição I.

---

## R-03 — Permissão e escopo de escola

**Decisão**: toda action exige `pessoaId` não vazio e executa, nesta ordem:
1. `validarPermissaoServer(pessoaId, 'gestao-turmas.turmas', 'criar')` (superadmin passa);
2. `validarEscolaDaPessoa(pessoaId, schoolId)`.

No cliente, o botão só aparece quando `pode.criar('gestao-turmas.turmas') && !isSetup && pessoaId` (o hook `usePermissoes` devolve `pode.criar = true` para `isSetup`, mas o setup não tem pessoa/perfil para autorizar no servidor; a página exige pessoa vinculada).

Para Superadmin, a tela usa a Unidade Escolar selecionada no filtro (`selectedSchoolId || schoolId`). Na visão agregada "Todas as escolas" (`selectedSchoolId` nulo para Superadmin), clicar em "Copiar Turmas" exibe alerta orientando a selecionar uma Unidade Escolar específica e nenhuma action é chamada.

**Rationale**: atende FR-002, FR-006, FR-040 e FR-041; a permissão de cópia é a de criação de turmas porque a operação cria turmas. A validação em duas camadas (interface + servidor) segue a Constituição II e o padrão da spec 035 (`rematriculas.ts`).

**Alternativas consideradas**:
- **Criar novo recurso de permissão**: descartado — a spec não pede novo recurso e a premissa registrada é usar a permissão de criação de Turmas.
- **Reaproveitar `validarPermWrite` de `turmas.ts`**: descartado — aquela função ignora a checagem quando `pessoaId` é ausente; a cópia deve falhar fechada.

---

## R-04 — Seleção de anos letivos e datas de referência

**Decisão**:
- Anos encerrados = `academico_anos_letivos` da escola com `status = 'encerrado'`, ordenados por `descricao DESC` (mesmo critério das telas atuais, ex.: `getAnosLetivos`); o primeiro é o pré-selecionado no select.
- Ano destino = primeiro ano da escola com `status = 'ativo'` na mesma ordenação (mais recente se houver mais de um).
- "Data de encerramento do ano letivo de origem" = `academico_anos_letivos.data_termino` (não existe coluna de data/hora de mudança de status; `data_termino` é a data letiva final do ano).
- "Data de início do novo ano letivo" = `academico_anos_letivos.data_inicio`.

**Rationale**: evita ambiguidade quando a escola tem 2024/2025/2026 encerrados ou mais de um ativo, e usa os campos existentes do modelo. A ordenação por `descricao DESC` coincide com `getAnosLetivos`/`getAnosLetivosAdmin` já usadas na tela de Turmas e em Rematrículas.

**Alternativas consideradas**:
- **Ordenar por `data_inicio`**: descartada — pode divergir da descrição exibida em telas existentes; descrições no formato ano são o padrão do sistema.
- **Usar `updated_at` como data de encerramento**: descartada — qualquer edição posterior mudaria a referência; `data_termino` é o dado letivo estável.

---

## R-05 — Mapeamento de etapas, multietapa e subetapas

**Decisão**:
- Etapas são registros por escola + ano letivo (`academico_etapas_ensino`), com unicidade por `(school_id, ano_letivo_id, etapa_codigo)` e flag `ativa`.
- Para cada etapa da turma de origem (principal `etapa_ensino_id` e todas as etapas de `turmas_multietapa`, ou `etapas_ensino_ids` se não houver linhas em `turmas_multietapa`), procurar o registro da mesma escola + ano destino com o mesmo `etapa_codigo` e `ativa = true`.
- Se qualquer etapa (principal ou multietapa) não existir/não estiver ativa no destino → turma **não copiada** com motivo `etapa_indisponivel` e detalhe nomeando a(s) etapa(s).
- Turmas sem etapa (AEE e Atividade Complementar pura, `etapa_ensino_id` nulo) são copiadas sem checagem de etapa e com `etapa_ensino_id` nulo.
- `etapas_ensino_ids` é reconstruído a partir da etapa principal + extras remapeadas (mesma lógica de `createTurma`).
- `multietapa_subetapas_ids`: IDs de `academico_subetapas` da etapa de origem; no destino, casar por nome normalizado (trim + minúsculas) entre as subetapas da etapa de destino; subetapas sem correspondente são descartadas.

**Rationale**: cada ano letivo tem seus próprios registros de etapa (spec 062 consolidou duplicatas e ligou etapas ao ano), então copiar o UUID não funciona entre anos; o código INEP da etapa é a chave natural estável, e `ativa` é exatamente o critério de "etapa inativa no novo ano letivo". O fallback por `etapas_ensino_ids` cobre dados legados onde a tabela `turmas_multietapa` está vazia mas o JSONB está preenchido.

**Alternativas consideradas**:
- **Reutilizar o mesmo `etapa_ensino_id`**: descartado — apontaria a turma do novo ano para a configuração de etapa do ano encerrado.
- **Criar a etapa no ano destino automaticamente**: descartado — a spec manda bloquear a cópia quando a etapa está inativa/ausente; criar configuração silenciosamente seria efeito colateral não autorizado.
- **Subetapas por posição**: descartado — a ordem não é garantida; o nome é o identificador visível.

---

## R-06 — Cópia das configurações da turma e campos excluídos

**Decisão**: copiar todas as colunas de configuração/características da turma de origem, com exceções explícitas.

Copiadas (além de `school_id`): `nome`, `tipo_mediacao`, `tipo_ensino`, `capacidade_alunos`, `local_funcionamento`, `ciclo_inicio`, `educacao_bilingue_surdos`, `formacao_alternancia`, `turma_bilingue`, `multietapa`, `turnos`, `dias_funcionamento`, `tipos_turma`, `organizacao_curricular`, `areas_itinerario`, `tipo_curso`, `curso_tecnico_id`, `codigo_curso_tecnico`, `carga_horaria_curso`, `forma_organizacao`, `etapa_agregada`, `eixo_qualificacao`, `turma_especial`, `atividade_complementar_1..6`, `horario_domingo..horario_sabado`, `fgb`, `ifa`, `iftp`, `tipo_curso_iftp`, `ifa_linguagens`, `ifa_matematica`, `ifa_natureza`, `ifa_humanas` e os 27 booleanos `area_*` (`area_quimica`, `area_fisica`, `area_matematica_turma`, `area_biologia`, `area_ciencias`, `area_portugues`, `area_ingles`, `area_espanhol`, `area_outra_estrangeira`, `area_arte`, `area_ed_fisica`, `area_historia`, `area_geografia`, `area_filosofia`, `area_informatica`, `area_profissionalizantes`, `area_libras`, `area_pedagogicas`, `area_ensino_religioso`, `area_lingua_indigena`, `area_estudos_sociais`, `area_sociologia`, `area_frances`, `area_portugues_sl`, `area_estagio`, `area_projeto_vida`, `area_outras`).

Remapeadas: `etapa_ensino_id`, `etapas_ensino_ids` (JSONB reconstruído), `multietapa_subetapas_ids` (por nome); `etapa_codigo`/`etapa_agregada` mantêm o valor (coerente com o código da etapa remapeada).

Definidas para o novo registro: `id` novo, `ano_letivo_id` = destino, `turma_origem_id` = origem, `ativo = true`, `fechada = false`, `data_fechamento = null`, `fechada_por = null`, `chamada_bloqueada = false`, `created_at`/`updated_at` do banco.

Não copiadas: `codigo_inep` (código Censo da turma naquele ano; fica nulo) e todo o conteúdo operacional/acadêmico (matrículas, frequências, diários, notas, avaliações, quadro de aulas, plano de ensino, comunicados, planos financeiros etc. — sequer são consultados).

**Rationale**: atende "nome, etapa, tipo, turno, dias de funcionamento, capacidade, formas de organização, Atividades Complementares e demais campos de configuração" e evita arrastar estado de fluxo (fechamento, bloqueio de chamada) ou identificador Censo do ano anterior. A lista explícita de colunas no insert também protege contra campos futuros serem copiados por engano.

**Alternativas consideradas**:
- **Clonar a linha inteira (`select('*')` sem exceções)**: descartado — copiaria `codigo_inep`, estado de fechamento/bloqueio e qualquer coluna operacional futura.
- **Copiar só os campos exibidos no `TurmaForm`**: descartado — deixaria de fora características da turma preenchidas pelo Censo (`area_*`, `ifa_*`, `horario_*`, `turma_bilingue`), que fazem parte da configuração.

---

## R-07 — Regras de bloqueio, precedência e nome duplicado

**Decisão**:
- Precedência dos motivos de não cópia (determinística):
  1. `turma_invalida` — ID não encontrado ou não pertence à escola/ano de origem;
  2. `ja_copiada` — já existe turma no destino com `turma_origem_id = origem.id` (o índice único também é capturado como `ja_copiada` em corrida);
  3. `etapa_indisponivel` — etapa principal ou alguma multietapa ausente/inativa no novo ano;
  4. `nome_duplicado` — já existe turma no ano destino com nome normalizado igual (ou já criada nesta execução);
  5. `erro` — falha inesperada durante a criação da turma (com `detalhe`).
- Normalização de nome: `trim()` + `toLocaleLowerCase('pt-BR')` (sem colapsar espaços internos), conforme FR-028.
- Conjunto de nomes do destino é carregado uma vez (todas as turmas da escola/ano destino, ativas ou não) e atualizado após cada criação bem-sucedida; isso implementa "primeira turma copiada, subsequentes bloqueadas" quando o próprio ano de origem tem nomes repetidos.
- Ordem de processamento = ordem em que as turmas aparecem no card (ordem recebida em `turmaIds`, que reflete a lista exibida).
- Itens inválidos/adulterados são reportados individualmente em `naoCopiadas` sem interromper os válidos.

**Rationale**: a precedência evita mensagens confusas (uma turma já copiada, por exemplo, também tem nome duplicado; informar "já copiada" é mais útil). A comparação em memória + atualização incremental cobre duplicidade dentro do próprio lote sem consultas por turma.

**Alternativas consideradas**:
- **Constraint única de nome por ano no banco**: descartada nesta feature — dados legados podem conter homônimos e a spec não autoriza saneamento/migração de nomes; risco residual de concorrência entre dois operadores é documentado no plano.
- **Checar nome no banco a cada iteração**: descartada — a checagem única + conjunto incremental é suficiente para o fluxo single-operator e evita N consultas extras.

---

## R-08 — Disciplinas: mapa pela matriz curricular ativa do novo ano

**Decisão**:
- Origem: `turmas_disciplinas` da turma → `academico_matriz_disciplinas` (item de matriz). Identidade do item:
  - `disciplina_id` não nulo → chave `('disciplina', disciplina_id)`; nome de exibição em `academico_disciplinas.nome`;
  - `campo_experiencia_catalogo_id` não nulo → catálogo do ano de origem → `campo_experiencia_id` (BNCC global); chave `('campo', campo_experiencia_id)`; nome em `bncc_campos_experiencia.nome`.
- A etapa dona do item de origem é obtida pela matriz do item (`periodo → matriz.etapa_ensino_id`); se não resolvida, usa a etapa principal da turma. Ela é então mapeada para a etapa de destino (R-05).
- Destino: considerar **todas** as matrizes ativas (`ativa = true`) da escola + ano destino + etapa de destino (pode haver mais de uma por subetapa, no caso da Educação Infantil), todos os seus períodos e itens `academico_matriz_disciplinas`. Construir mapa chave → id do item de destino:
  - disciplina → por `disciplina_id`;
  - campo de experiência → pelo `campo_experiencia_id` do catálogo referenciado.
- Item de origem com correspondência no mapa → inserir `turmas_disciplinas (turma_id, matriz_disciplina_id)` com o ID do item de destino (deduplicando IDs de destino; `turmas_disciplinas` tem unique por turma+item).
- Item sem correspondência → **não** inserir; registrar `DisciplinaNaoCopiada` com a turma de origem, `itemNome`, o motivo (`sem_matriz_ativa` quando a etapa destino não tem nenhuma matriz ativa; `item_ausente_matriz` quando há matriz ativa, mas o item não existe nela) e `detalhe` opcional. O aviso só é gerado para turmas efetivamente copiadas (turmas bloqueadas não têm "disciplinas que ficaram de fora").
- Se `copiarDisciplinas = false`: não copiar disciplinas nem gerar avisos de disciplinas.

**Rationale**: `turmas_disciplinas.matriz_disciplina_id` aponta para o item da matriz do ano/escola; copiar o mesmo UUID seria inválido para o novo ano. A chave por disciplina/campo global é a mesma usada nas telas e na spec 045 (itens polimórficos da matriz). Olhar todas as matrizes ativas da etapa cobre subetapas da Educação Infantil sem perder itens.

**Alternativas consideradas**:
- **Reaproveitar `getDisciplinasPorMatriz`**: descartado — ele pega apenas a primeira matriz da etapa (`.limit(1)`) e não expõe a identidade polimórfica para mapeamento; será usado apenas como referência de consulta.
- **Casamento por nome da disciplina**: descartado — renomeações/duplicidades tornam o UUID da disciplina/campo a chave oficial.

---

## R-09 — Profissionais, datas de vínculo e disciplinas do profissional

**Decisão**:
- Origem: linhas de `turmas_profissionais` da turma de origem.
- Elegível = vínculo ativo na data de encerramento do ano de origem `D = ano_origem.data_termino`:
  `data_inicio <= D` **e** (`data_encerramento` nula **ou** `data_encerramento >= D`).
  O flag `ativo` atual **não** é usado como critério: ele reflete o estado de hoje, e um vínculo inativado depois do encerramento do ano letivo estava ativo na data de encerramento (FR-025).
- Deduplicar vínculos de origem por `(person_id, vinculo_profissional_id ?? '')` (legado com `NULL` pode repetir; o unique do banco não distingue NULLs).
- Nova linha: `turma_id` = turma nova; `person_id`; `vinculo_profissional_id` mantido da origem (nullable); `data_inicio = ano_destino.data_inicio`; `data_encerramento = null`; `ativo = true`.
- `disciplinas_ids` na origem armazena IDs de itens de matriz (`academico_matriz_disciplinas.id`), conforme o `TurmaForm` (as opções do profissional são os `selectedDisciplinas` da turma). No destino:
  - montar o mapa item de origem → item de destino usando o mesmo mapeamento das disciplinas da turma;
  - manter apenas os IDs que (a) existiam no vínculo de origem, (b) foram mapeados para item de destino e (c) esse item de destino foi efetivamente copiado para a turma nova;
  - resultado: array de IDs de itens de matriz de destino (sem duplicatas);
  - se `copiarDisciplinas = false` ou nenhuma disciplina restar → array vazio (o profissional é copiado sem disciplinas, FR-026).
- `atividades_ids` (códigos de atividades complementares, usados em turma puramente de Atividade Complementar) são copiados como estão quando `copiarProfissionais = true`.
- Campos Censo do vínculo profissional–turma (`funcao_censo`, `situacao_funcional`, `area_censo_1..25`, `leciona_*`) **não** são copiados (ficam nulos; são reavaliados no Censo do novo ano).
- Se `copiarProfissionais = false`: nenhuma linha copiada.
- Profissionais inelegíveis ou não copiados não geram item no resultado (a spec só exige listas de turmas e disciplinas não copiadas).

**Rationale**: o requisito fala em "vínculos ativos na data de encerramento do ano letivo de origem" e "o vínculo copiado começa na data de início do novo ano letivo"; a regra por datas é a única que não depende do estado atual (`ativo`) e considera corretamente inativações posteriores ao encerramento. Manter o `vinculo_profissional_id` preserva a referência cadastral e pode ser ajustado na tela da turma se necessário.

**Alternativas consideradas**:
- **Filtrar por `ativo = true`**: descartado — vínculos inativados após o encerramento (com `data_encerramento` posterior) estavam ativos na data de encerramento e devem ser copiados; vínculos sem data de término marcados inativos ficariam ambíguos.
- **Manter `data_inicio` da origem**: descartado — a spec exige início na data de início do novo ano letivo.
- **Copiar todos os campos Censo do profissional**: descartado — são dados apurados para o Censo daquele ano/contexto; copiar poderia gerar inconsistência no Registro 20 do novo ano.

---

## R-10 — Transações, compensação e limite de leitura

**Decisão**:
- Leituras em lote antes do loop: turmas de origem (`*`), etapas de origem/destino, `turmas_multietapa`, subetapas do destino, `turmas_disciplinas` + itens de matriz de origem, matrizes/períodos/itens ativos de destino, `turmas_profissionais` de origem, turmas do destino (nomes + `turma_origem_id`), anos letivos.
- Consultas `.in(...)` em blocos de 100–200 IDs e leituras longas com `.range()` em blocos de 1.000 (limite PostgREST), quando o volume justificar.
- Loop sequencial na ordem de `turmaIds`: para cada turma, checagens em memória → `insert` da turma com `turma_origem_id` → inserts de `turmas_disciplinas` e `turmas_profissionais` (filhos) → auditoria. Em falha de qualquer passo após o insert da turma, executar exclusão compensatória da turma criada (os filhos têm `ON DELETE CASCADE`: `turmas_disciplinas`, `turmas_profissionais`, `turmas_multietapa`), registrar `naoCopiadas` com motivo `erro` e seguir para a próxima turma.
- Erro `23505` do índice único `(turma_origem_id, ano_letivo_id)` no insert → tratar como `ja_copiada` (sem compensação).
- Não há transação única para o lote inteiro: cada turma é independente (FR-032); falha em uma não reverte as demais. Retry após falha global: turmas já criadas passam a cair em `ja_copiada`, sem duplicar.

**Rationale**: o Supabase JS via PostgREST não expõe transações multi-statement; a compensação por turma garante que nenhuma turma fique parcialmente criada. A carga em lote evita N+1 (uma turma típica tem ~10–20 disciplinas e alguns profissionais) e mantém a cópia de 20 turmas bem abaixo do limite de tempo.

**Alternativas consideradas**:
- **RPC única com transação**: descartada em R-02.
- **Uma inserção em massa de todas as turmas**: descartada — impede relatar bloqueios por turma com motivo, aplicar ordem "primeira vence" em nomes repetidos e compensar falhas individualmente.

---

## R-11 — Auditoria da operação e das turmas criadas

**Decisão**: usar `registrarAuditoria` (framework existente, best-effort) em dois níveis:
1. **Operação de cópia** (sempre que `copiarTurmas` conclui, inclusive com 0 turmas copiadas):
   - `modulo: 'Turmas'`; `entidade: 'turmas_copia'`; `acao: 'criar'`; `entidade_id: null`;
   - `registro_nome: 'Cópia de Turmas: {origem} → {destino}'`;
   - `dados_novos`: `{ escola_id, escola_nome, ano_letivo_origem_id, ano_letivo_origem, ano_letivo_destino_id, ano_letivo_destino, quantidade_turmas_copiadas, quantidade_turmas_nao_copiadas, copiar_disciplinas, copiar_profissionais, turmas_copiadas: [{ origem_id, nova_turma_id, nome }], turmas_nao_copiadas: [{ nome, motivo }], disciplinas_nao_copiadas: [{ turma, item, motivo }] }`.
   - `pessoa_id` = operador; `school_id` = escola; data/hora = `created_at` gerado pelo banco.
2. **Cada turma criada**: registro individual com `modulo: 'Turmas'`, `entidade: 'turmas'`, `acao: 'criar'`, `entidade_id: nova.id`, `registro_nome: nova.nome`, `dados_novos: nova` (inclui `turma_origem_id`), padrão do módulo de Turmas.

**Rationale**: atende FR-038 e a Constituição VIII. `acao` só aceita `'criar' | 'editar' | 'excluir'` no schema/TypeScript; a operação é um evento de criação. A auditoria individual preserva a rastreabilidade padrão de turmas. Falha de auditoria não bloqueia a cópia (comportamento do framework).

**Alternativas consideradas**:
- **Só registro agregado**: descartado — perderia o padrão de auditoria individual de criação de turma já usado em `createTurma`.
- **Só registros individuais**: descartado — a spec exige um registro da operação com origem, destino, quantidade e opções marcadas.

---

## R-12 — Composição de UI, estados e responsividade

**Decisão**:
- Botão "Copiar Turmas" (`variant="outline"`, ícone `Copy`) ao lado de "Nova Turma" nas ações da `PageSection` e no estado vazio da listagem (grupo flex com quebra em telas estreitas).
- Fluxo em um orquestrador `CopiaTurmasButton` com máquina de estados: `ocioso → verificando → alerta_prerequisito | alerta_continuar → modal → confirmacao → processando → resultado | erro_operacao`.
  - Alerta de pré-requisito: `Dialog`/`AlertDialog` informativo com botão "Entendi"; não abre o modal.
  - Alerta de continuar: `AlertDialog` com "Cancelar" e "Continuar"; "Continuar" abre o modal reaproveitando os anos retornados por `verificarPreRequisitosCopiaTurmas`.
  - Modal (`Dialog` no padrão de Nova Turma, `max-w-3xl max-h-[90vh] flex flex-col p-0 gap-0`): cards Identificação (select de ano encerrado + input bloqueado de próximo ano), Opções de cópia (duas `ClickablePill` independentes), informativo em destaque e Card Turmas (lista + total + Remover + estado vazio). Corpo `flex-1 overflow-y-auto`; rodapé `shrink-0 border-t` com "Cancelar" e "Copiar Turmas"; `Dialog` não fecha durante `processando`.
  - Confirmação: `ConfirmDialog` (`variant="warning"`, `confirmLabel="Confirmar"`, `cancelLabel="Cancelar"`, `loading` durante a chamada) com a pergunta exata. "Cancelar" fecha apenas a confirmação e volta ao modal de configuração sem alterações. "Confirmar" fecha a confirmação, muda o conteúdo do modal para `processando` e chama `copiarTurmas`.
  - Resultado: dentro do modal, com resumo (copiadas/não copiadas), lista de não copiadas com motivo e lista de disciplinas não copiadas com turma/motivo; rodapé "Fechar"; fechar (botão/Esc/overlay) chama `onCompleted` para `recarregar()` da listagem.
- Sem tabelas no modal: o card Turmas e os resultados usam listas em cartões/linhas flexíveis com quebra de linha (`break-words`), garantindo 320 px sem rolagem horizontal. Pills com `min-h-[44px] sm:min-h-[36px]`; rodapé com botões `h-11 sm:h-10` e empilhados no mobile (`flex-col-reverse sm:flex-row`).
- Tokens oficiais apenas (`bg-card`, `bg-muted`, `border-border`, `text-foreground`, `text-muted-foreground`, `bg-warning/10`, `text-warning`, `text-destructive`, `bg-primary/10` etc.); informativo usa `bg-warning/10` + `border-warning/40` (âmbar é o token de aviso do sistema), sem hex.
- Acessibilidade: `DialogTitle`/`DialogDescription` em todos os passos; `aria-pressed` vem do `ClickablePill`; input bloqueado com `aria-label="Próximo ano letivo (fixo)"`; contagem com `aria-live="polite"`; processamento com `role="status"`; erros com `role="alert"`; foco gerenciado pelo Dialog (retorna ao botão ao fechar).

**Rationale**: segue o padrão visual do modal de Nova Turma (specs 007/029/053), usa componentes oficiais (Dialog, ConfirmDialog, Select, Input, Button, ClickablePill, EmptyState, StatusBadge) e atende PE-401/PE-402/PE-404/PE-601/PE-602/PE-904.

**Alternativas consideradas**:
- **Tabela no card Turmas / resultado**: descartada — em 320 px geraria rolagem horizontal ou exigiria versões duplicadas; lista em linhas flexíveis atende todos os tamanhos com um único componente.
- **Etapas em páginas/rotas separadas**: descartada — o fluxo é uma tarefa única com confirmação e resultado; manter tudo em diálogos preserva contexto e evita navegação desnecessária.
- **Executar a cópia ao confirmar e mostrar só toast**: descartado — o resultado precisa listar turmas não copiadas e disciplinas não copiadas com motivo (FR-035/FR-036).
