# Research: Turma Multietapa, Subetapas e Disciplinas por Etapa de Ensino

**Feature**: `specs/068-turma-multietapa-subetapas`  
**Date**: 2026-12-30  
**Spec**: [spec.md](./spec.md)  
**Plan**: [plan.md](./plan.md)

Este documento registra as decisões técnicas que resolvem os pontos em aberto do plano. Não há `[NEEDS CLARIFICATION]` pendente.

---

## R-01 — Persistência sem migration (reutilizar estruturas existentes)

**Decision**: Não criar tabelas/colunas novas. Reutilizar:
- `turmas.etapa_ensino_id` como Etapa de Ensino principal (em multietapa, a Etapa multietapa escolhida em Configurações);
- `turmas.multietapa` como indicador do modo;
- `turmas_multietapa (turma_id, etapa_ensino_id)` para as Etapas de Ensino componentes da turma multietapa (linhas removidas quando o modo é etapa única);
- `turmas.multietapa_subetapas_ids` como **lista única de Subetapas selecionadas da turma**, tanto em etapa única quanto em multietapa. A qual Etapa cada Subetapa pertence é derivado de `academico_subetapas.etapa_ensino_id` (não há duplicação de vínculo);
- `turmas_disciplinas (turma_id, matriz_disciplina_id)` para as disciplinas selecionadas. A qual Etapa cada disciplina pertence é derivado de `academico_matriz_disciplinas.periodo_id → academico_matriz_periodos.matriz_id → academico_matrizes_curriculares.etapa_ensino_id`;
- `turmas.etapas_ensino_ids` (JSONB) sincronizado com `[etapa_principal, ...etapas_componentes]` em multietapa e `[etapa_principal]` em etapa única, preservando os consumidores existentes (matrículas, rematrículas, calendário, fechamento, etc.).

**Rationale**:
- O repositório já possui todas as relações necessárias; não é preciso criar tabela de associação `turma_subetapas` nem coluna de Etapa em `turmas_disciplinas`.
- `turmas-copia.ts` já copia `turmas_multietapa`, `multietapa_subetapas_ids` e `turmas_disciplinas` por `origemEtapaId`; a mudança de semântica da lista de Subetapas (agora também em etapa única) é compatível com a cópia.
- Evita migration, backfill e risco operacional; o campo `multietapa_subetapas_ids` é referenciado apenas em `TurmaForm.tsx`, `turmas.ts` e `turmas-copia.ts` (confirmado por busca no repositório), e seu nome legado será documentado nos contratos como lista única de Subetapas da turma.

**Alternatives considered**:
- *Criar tabela `turmas_subetapas` ou coluna `subetapas_ids` renomeada*: exigiria migration, backfill e atualização de cópia/leitores; ganho apenas cosmético no nome da coluna. Rejeitado para manter escopo e risco baixos.
- *Adicionar `etapa_ensino_id` em `turmas_disciplinas`*: duplicaria informação já disponível na matriz; exigiria migration e cuidado com matrizes alteradas. Rejeitado.
- *Usar `academico_matrizes_curriculares.subetapa_id` para vincular disciplinas a Subetapas*: o requisito pede separação por Etapa de Ensino, não por Subetapa; a matriz por Subetapa é um detalhe de cadastro já resolvido por `getDisciplinasPorMatriz` (primeira matriz ativa da Etapa). Rejeitado.

---

## R-02 — Mapa de Etapas de Ensino componentes por Etapa multietapa

**Decision**: Definir no módulo neutro `src/lib/turma-composicao.ts` o mapa explícito por código INEP:

```ts
export const ETAPAS_COMPONENTES_POR_MULTIETAPA: Record<number, readonly number[]> = {
  3: [1, 2],                                  // Infantil unificada (0 a 5) -> Creche, Pré-escola
  22: [14, 15, 16, 17, 18, 19, 20, 21, 41],   // Fundamental 9 anos - multi -> 1º ao 9º Ano
  56: [1, 2, 14, 15, 16, 17, 18, 19, 20, 21, 41], // EI e EF multietapa -> etapas regulares de EI e EF
  72: [69, 70],                               // EJA Multietapas -> EJA Fundamental anos iniciais e finais
}
```

Regras associadas:
- Apenas Etapas componentes **ativas** na Estrutura Acadêmica da escola/ano são oferecidas (a UI já recebe `etapas` ativas via `getEtapasEnsino`; o servidor revalida com `academico_etapas_ensino.ativa = true`).
- A própria Etapa multietapa selecionada nunca é oferecida como componente (`3` não está na lista de `3`; `22` não está na lista de `22`; etc.).
- Ordenação das componentes por `etapa_codigo` crescente (Creche antes de Pré-escola; 1º ao 9º Ano; 69 antes de 70).
- Em etapa única (`multietapa=false`), o mapa não é usado; vale a Etapa selecionada com suas Subetapas diretas.

**Rationale**:
- `etapa_agregada` não serve como critério: o código 22 ("Ensino fundamental de 9 anos - multi") pertence à agregada 303 (Multi e correção de fluxo), mas o usuário espera as Etapas regulares do Fundamental (agregada 302); o código 3 é da agregada 301, mas suas componentes são 1 e 2 (e não 3).
- O mapa explícito reflete os exemplos do relato e o catálogo `src/data/censo/etapas-ensino.ts`, e é facilmente testável em smoke Node.

**Alternatives considered**:
- *Derivar componentes pela `etapa_agregada`*: falha para 22 (traria 22/23/56 em vez de 14..21/41) e para 3 (traria 1/2/3). Rejeitado.
- *Buscar componentes dinamicamente por tipo de etapa (`etapa_tipo`)*: `etapa_tipo` é textual e não distingue com segurança "multi" de "regular" no catálogo atual. Rejeitado.

---

## R-03 — Validação pura compartilhada + validação autoritativa no servidor

**Decision**:
- Criar em `src/lib/turma-composicao.ts` a função pura `validarComposicaoTurma(entrada)` que recebe:
  - `multietapa: boolean`;
  - `etapaPrincipalId: string | null`;
  - `componentesIds: string[]`;
  - `subetapasPorEtapa: Record<string, string[]>`;
  - `disciplinasPorEtapa: Record<string, string[]>`;
  - `estruturaPorEtapa: Record<string, EstruturaEtapaTurma>` (para cada Etapa relevante: `codigo`, `subetapas`, `disciplinas`, `temMatrizAtiva`);
  - `exigirDisciplinas: boolean` (calculado por Tipo de Turma + Etapa principal, regra atual: Curricular/Curricular+Complementar e não Infantil).
- A função retorna `ErroComposicaoTurma[]` com `codigo`, `etapaId?`, `etapaNome?`, `mensagem` e `campo` (para destacar o grupo/seletor).
- **Cliente**: usa a função com a estrutura carregada para validar em `handleSave` e mostrar mensagens inline + toast.
- **Servidor**: `createTurma`/`updateTurma` carregam do banco (sempre com `school_id`/`ano_letivo_id` da turma) as Etapas ativas, Subetapas das Etapas permitidas e itens da matriz ativa de cada Etapa permitida; montam a mesma `estruturaPorEtapa` e chamam a mesma função antes de qualquer insert/update/auditoria. Se houver erros, lançam `new Error(erros[0].mensagem)`.

Regras cobertas pela função:
1. Principal obrigatória e presente na estrutura ativa carregada.
2. Multietapa: principal precisa ter código no mapa de multietapa; `componentesIds` único, ≥ 1, todos elegíveis para o código da principal, ativos e diferentes da principal.
3. Etapa única: `componentesIds` deve ser vazio/ignorado (payload limpa).
4. Para cada Etapa permitida (principal em única; componentes em multietapa): se possui Subetapas cadastradas, exige ≥ 1 Subetapa daquela Etapa; se não possui, não exige; toda Subetapa selecionada deve pertencer a alguma Etapa permitida.
5. Se `exigirDisciplinas`: cada Etapa componente (ou principal em única) deve ter ≥ 1 disciplina da sua matriz ativa; todo item selecionado deve pertencer à matriz ativa de uma das Etapas permitidas; se a Etapa não tem matriz ativa/itens, erro específico.
6. Se `!exigirDisciplinas` (ex.: Educação Infantil pura, AEE/Atividade Complementar), disciplinas são ignoradas/limpas no payload e não há exigência.
7. Erros devem identificar a Etapa (nome) e o campo, com mensagens canônicas.

**Rationale**:
- A Constituição exige validação server-side autoritativa; compartilhar a função pura evita divergência entre UI e servidor e permite smoke Node.
- O servidor não confia na estrutura enviada pelo cliente: recarrega fatos do banco; só a seleção (IDs) vem do payload.

**Alternatives considered**:
- *Validar apenas no cliente*: rejeitado (Constituição II).
- *Criar RPC/trigger de validação no banco*: exigiria migration e lógica SQL complexa para regras de UI/catálogo; desnecessário, pois a gravação só ocorre via Server Actions e a validação ocorre antes do insert/update. Rejeitado.
- *Duplicar regras no cliente e no servidor*: rejeitado por risco de divergência.

---

## R-04 — Leitura em lote da estrutura acadêmica (`getEstruturaEtapasTurma`)

**Decision**: Nova Server Action em `src/lib/actions/turmas.ts`:

```ts
export async function getEstruturaEtapasTurma(input: {
  schoolId: string | null
  anoLetivoId: string
  etapaIds: string[]
  pessoaId?: string | null
}): Promise<Record<string, EstruturaEtapaTurma>>
```

Ela:
- valida sessão interna e escopo da escola (`validarEscolaDaPessoa` quando `pessoaId` informado; `schoolId` obrigatório; `anoLetivoId` da escola);
- carrega em lote (e em lotes de até 100 IDs) as Etapas ativas de `academico_etapas_ensino` para a escola/ano;
- carrega as Subetapas de todas as Etapas (`academico_subetapas` por `etapa_ensino_id`, ordenadas por nome);
- carrega as matrizes ativas de cada Etapa (`academico_matrizes_curriculares` com `ativa=true`, `school_id`, `ano_letivo_id`), escolhendo **a primeira matriz ativa por Etapa** em ordem determinística (`created_at asc`, `id asc`), preservando o comportamento atual de `getDisciplinasPorMatriz` (que usa a primeira matriz ativa da Etapa);
- carrega `academico_matriz_periodos` e `academico_matriz_disciplinas` (com label de disciplina ou campo de experiência — ver abaixo), deduplicando itens por chave `d:<disciplina_id>` / `c:<campo_experiencia_catalogo_id>` (mesmo critério de `turma-copia.ts`), e mantendo o `matriz_disciplina_id` do primeiro item;
- retorna `Record<etapaId, { etapaId, codigo, nome, subetapas, disciplinas, temMatrizAtiva }>`.

A UI chama essa action:
- em etapa única: para a Etapa selecionada;
- em multietapa: para **todas as Etapas candidatas ativas** da Etapa multietapa (filtradas de `etapas` prop pelo mapa), em uma única chamada; assim, marcar/desmarcar componente não dispara novas requisições e os grupos de Subetapas/Disciplinas aparecem instantaneamente;
- em edição: inclui também as Etapas donas de Subetapas legadas selecionadas (para identificar pendências).

**Rótulos de itens de matriz**: usar o mesmo critério de `nomeDoItemMatriz` de `turmas-copia.ts` — `academico_disciplinas.nome` quando houver `disciplina_id`, senão o nome do campo de experiência via `catalogo → bncc_campos_experiencia.nome`, com fallback `'Item curricular'`. Assim, turmas multietapa do código 56 que incluam componentes de Educação Infantil não exibem "Disciplina" genérico.

**Rationale**:
- Evita N chamadas de Server Action por seleção de componente/Etapa.
- Centraliza a fonte de verdade de Subetapas/disciplinas por Etapa e mantém paridade com a validação do servidor (que usa a mesma estratégia de consulta).
- `getSubetapas` e `getDisciplinasPorMatriz` continuam existindo para os demais consumidores; `getDisciplinasPorMatriz` pode delegar ou permanecer como está (não é usado por outro fluxo além do `TurmaForm`).

**Alternatives considered**:
- *Chamar `getSubetapas` + `getDisciplinasPorMatriz` por Etapa*: mais requisições e lógica de composição espalhada no cliente; rejeitado.
- *Carregar tudo via `getTurma`*: mistura responsabilidades de leitura da turma com estrutura acadêmica e dificulta o refresh ao trocar Etapa; rejeitado.

---

## R-05 — Estado normalizado, componentes de UI e ordem dos cards

**Decision**:
- Estado do `TurmaForm`:
  - `form` mantém os campos atuais (incluindo `etapa_ensino_id`, `multietapa`, `etapa_agregada`, `etapa_codigo`), trocando a lista plana de Subetapas/Disciplinas por:
    - `componentesSelecionadas: string[]` (IDs das Etapas componentes);
    - `subetapasPorEtapa: Record<string, string[]>` (IDs de Subetapas por Etapa);
    - `disciplinasPorEtapa: Record<string, string[]>` (IDs de `matriz_disciplina_id` por Etapa);
  - estados de estrutura: `estruturaPorEtapa: Record<string, EstruturaEtapaTurma>`, `carregandoEstrutura`, `erroEstrutura`;
  - `subetapasLegadasOrfas`/`disciplinasLegadasOrfas` (IDs salvos que não pertencem às Etapas selecionadas) para exibir pendência sem descartar.
- Componentes novos em `src/components/turmas/`:
  - `subetapas-etapa-selector.tsx`: renderizado dentro do card Configurações quando `!multietapa && etapa_ensino_id` e a Etapa possui Subetapas; mostra título "Subetapas de [Etapa]" e `PillToggleGroup multiple` com as Subetapas; exibe mensagem de erro (`role="alert"`).
  - `composicao-etapas-card.tsx`: card "Etapas de Ensino da Turma Multietapa"; topo com pills das Etapas componentes elegíveis (seleção múltipla); para cada componente selecionada, sub-bloco com o nome da Etapa componente e, se houver Subetapas, pills de Subetapas daquela Etapa; se a componente não tiver Subetapas, texto neutro ("Nenhuma subetapa cadastrada para esta etapa.") sem bloquear; estado vazio geral (nenhuma componente ativa) com orientação à Estrutura Acadêmica - Etapas; erro de pendência por componente.
  - `disciplinas-por-etapa-card.tsx`: card Disciplinas em multietapa; um sub-bloco por Etapa componente selecionada (ordem das Etapas), cada um com título da Etapa, botão "Selecionar Todas"/"Limpar Todas" do grupo, pills de disciplinas daquela Etapa e mensagem de erro/pendência; props/callbacks por Etapa.
- Ordem final dos cards no `TurmaForm.tsx`:
  1. Identificação
  2. Turnos e Dias de funcionamento
  3. Tipo da Turma
  4. Atividades Complementares (se aplicável)
  5. **Configurações** (com "Multietapa" como primeiro controle; abaixo, Etapa Agregada + Etapa de Ensino; depois, se etapa única, o seletor de Subetapas)
  6. **Etapas de Ensino da Turma Multietapa** (se `multietapa` e Etapa multietapa selecionada)
  7. **Organização Curricular da Turma** (se `showOrganizacaoCurricular`, agora após Configurações)
  8. **Formas de Organização da Turma** (se aplicável; em multietapa só após ≥ 1 componente e com formas compatíveis com TODAS as componentes selecionadas = interseção)
  9. **Disciplinas** (etapa única: como hoje; multietapa: agrupado por Etapa componente)
  10. Profissionais
- Handlers de reset:
  - alternar Multietapa: limpa Etapa de Ensino, componentes, mapas de Subetapas/Disciplinas, estrutura e pendências; em OFF → limpa também `etapa_agregada`/`etapa_codigo` (comportamento atual de `handleEtapaAgregadaChange`/`handleEtapaEnsinoChange` conforme aplicável);
  - trocar Etapa de Ensino (única ou multietapa): limpa mapas/componentes e carrega nova estrutura; em multietapa carrega todas as candidatas ativas;
  - trocar Etapa Agregada: comportamento atual (limpa Etapa de Ensino e Subetapas);
  - desmarcar componente: remove `componentesSelecionadas` e apaga `subetapasPorEtapa[etapaId]` e `disciplinasPorEtapa[etapaId]`;
  - desmarcar Subetapa/Disciplina: remove apenas o ID daquela Etapa;
  - selecionar/limpar todas as disciplinas: opera apenas no grupo da Etapa.
- `useEffect` de carregamento de estrutura com guarda de sequência (request id) para evitar resposta antiga sobrescrever seleção nova.
- `showFormasOrganizacao` em multietapa: `componentesSelecionadas.length > 0` e `formasDisponiveis.length > 0`; `formasDisponiveis` = interseção dos conjuntos `FORMAS_POR_ETAPA` das Etapas componentes selecionadas. Em etapa única, regra atual.
- `isInfantil`/`isMedio`/`showDisciplinas`: mantidos a partir da Etapa principal (código/ agregada) como hoje; em multietapa, `showDisciplinas` continua sendo `isCurricular && !isInfantil` (código 3 → oculto; código 22 → visível; código 56 → visível).
- Modal de profissional: monta a lista de disciplinas selecionadas a partir de `disciplinasPorEtapa` (todos os grupos), exibindo `nome da disciplina — nome da Etapa componente` quando o mesmo nome aparece em mais de uma Etapa; ao salvar, continua enviando os `matriz_disciplina_id` selecionados. Para etapa única mantém o rótulo atual.

**Rationale**:
- Mapas por Etapa eliminam ambiguidade e tornam natural o reset por componente.
- Pré-carregar estrutura + estado normalizado atende PE-404/SC-012 (sem latência por clique).
- Extrair componentes reduz o tamanho e a complexidade do `TurmaForm.tsx` (hoje ~1.600 linhas), mantendo o padrão de componentes de domínio em `src/components/turmas/`.

**Alternatives considered**:
- *Manter listas planas (`selectedDisciplinas`, `multietapaEtapas`) e filtrar por etapa em render*: exigiria consultas repetidas para saber a Etapa de cada item e aumentaria risco de mistura; rejeitado.
- *Criar wizard ou modal separado para composição*: contraria PE-101 (objetivo único do modal de turma) e aumenta carga cognitiva; rejeitado.

---

## R-06 — Persistência, contrato das actions e sincronização

**Decision**:
- O payload de `createTurma`/`updateTurma` mantém os campos atuais:
  - `etapa_ensino_id`: Etapa principal (multietapa em modo multietapa; única em modo etapa única);
  - `multietapa: boolean`;
  - `multietapa_etapas: string[]` (componentes; `[]` em etapa única);
  - `multietapa_subetapas_ids: string[]` (lista achatada de todas as Subetapas selecionadas — etapa única ou componentes);
  - `disciplinas: string[]` (lista achatada de `matriz_disciplina_id` selecionados; `[]` quando card não se aplica);
  - `etapa_agregada`, `etapa_codigo`, demais campos atuais.
- `createTurma`:
  1. permissões + validações atuais (`validarMatrizTipoEtapa`, `validarAtividadesTurma`, ano letivo ativo);
  2. validação de composição (R-03) com `school_id`, `ano_letivo_id`, `tipos_turma` e payload;
  3. normaliza: deduplica listas, limpa componentes/subetapas/disciplinas não aplicáveis; `etapas_ensino_ids = [principal, ...componentes]` (dedup);
  4. insere turma (incluindo `multietapa_subetapas_ids`), disciplinas e `turmas_multietapa` como hoje; auditoria existente.
- `updateTurma`:
  1. permissões, `garantirTurmaAberta`, validações atuais sobre estado final (`anterior + updateData`);
  2. validação de composição usando `school_id`/`ano_letivo_id` do estado final;
  3. normaliza e atualiza turma (incluindo `etapas_ensino_ids` sincronizado e `multietapa_subetapas_ids`), substitui `turmas_disciplinas` e `turmas_multietapa` (delete+insert como hoje; em etapa única, `multietapa_etapas=[]` limpa componentes);
  4. auditoria existente (`anterior`/`final`).
- `getTurma(id, schoolId?)`:
  - mantém retorno `{ turma, disciplinas, profissionais, multietapa }` e adiciona `subetapas` (linhas de `academico_subetapas` correspondentes a `turma.multietapa_subetapas_ids`, com `id`, `etapa_ensino_id`, `nome`);
  - melhora o select de `turmas_multietapa` para incluir `etapa_codigo`, `etapa_nome`, `ativa` da Etapa; se a tabela estiver vazia mas `turma.multietapa` for true e `etapas_ensino_ids` tiver extras além da principal, resolve essas Etapas em `academico_etapas_ensino` e retorna como `multietapa` (fallback legado, mesma lógica de `extrasDaTurma` da cópia);
  - `disciplinas` continua com `id`, `matriz_disciplina_id` e nome da disciplina/campo (incluir `periodo_id`/matriz? não é necessário, o cliente mapeia pelo `matriz_disciplina_id` contra a estrutura carregada).
- Nenhuma RPC/trigger/migration; a validação ocorre antes de qualquer escrita. Em falha de insert de disciplinas/componentes após criar turma, comportamento atual é mantido (não faz parte do escopo criar transação nova).

**Rationale**:
- Mantém contrato existente e compatibilidade com `turmas-copia.ts` e demais consumidores.
- `etapas_ensino_ids` sincronizado evita quebrar matrículas/rematrículas/calendário que leem esse JSON.

**Alternatives considered**:
- *Criar RPC transacional para turma + disciplinas + componentes*: escopo maior, migration e mudança de padrão de gravação; rejeitado (não exigido pela spec; validação antes da escrita já impede dados inválidos).
- *Guardar componentes apenas em `etapas_ensino_ids` e não em `turmas_multietapa`*: quebraria leitores existentes (`calendario-turma`, `quadro-aulas`, `comunicados`, `matriculas`, cópia) que consultam `turmas_multietapa`; rejeitado.

---

## R-07 — Integrações: Cópia de Turmas, Censo, modal de profissional

**Decision**:
- **Cópia de Turmas** (`src/lib/actions/turmas-copia.ts`): sem alteração estrutural. Verificado no código:
  - `extrasDaTurma` usa `turmas_multietapa` (com fallback para `etapas_ensino_ids`), copiando as Etapas componentes;
  - `subetapasOrigemIds` e o loop de cópia usam `multietapa_subetapas_ids` de todas as turmas, então Subetapas de etapa única também são copiadas e remapeadas por nome dentro da Etapa de destino (pai via `academico_subetapas.etapa_ensino_id`);
  - itens de `turmas_disciplinas` têm `origemEtapaId` derivado da matriz e são remapeados para a matriz equivalente da mesma Etapa no destino; a cópia respeita o checkbox existente "copiar disciplinas".
  - QA 3.12 cobre etapa única com Subetapas, multietapa EI e multietapa EF com disciplinas por Etapa.
- **Censo Escolar**: nenhuma alteração em `censo.ts`/`censo-regras.ts`. A Etapa principal (`etapa_ensino_id`) e `etapa_agregada`/`etapa_codigo` continuam vindo da Etapa selecionada em Configurações; componentes/Subetapas não alteram o layout/regras de exportação. A Etapa componente em `turmas_multietapa`/`etapas_ensino_ids` segue o comportamento atual dos consumidores.
- **Modal de profissional**: `TurmaForm.tsx` passa a listar, em "Disciplinas do Profissional", os itens selecionados na turma agregando `disciplinasPorEtapa`; quando o mesmo nome de disciplina ocorre em mais de uma Etapa componente, o rótulo inclui a Etapa (ex.: "Matemática — 1º Ano"). O valor persistido continua sendo o `matriz_disciplina_id` em `turmas_profissionais.disciplinas_ids`. A seleção "Selecionar Todas" do modal continua baseada na lista de disciplinas selecionadas da turma (agora agregada).

**Rationale**:
- Evita alterar código já correto e testado de cópia/Censo; QA confirma o comportamento.
- O modal de profissional precisa refletir a separação por Etapa para não confundir disciplinas homônimas (FR-033).

**Alternatives considered**:
- *Modificar `turmas-copia.ts` para nova estrutura*: desnecessário e aumentaria risco de regressão na spec 063.
- *Incluir Etapa componente na exportação do Censo*: fora de escopo e contraria FR-040/assumptions.

---

## R-08 — Dados legados e pendências

**Decision**:
- `getTurma` retorna `subetapas` selecionadas com `etapa_ensino_id`; o formulário inicializa `subetapasPorEtapa` agrupando cada Subetapa pela sua Etapa dona, mesmo que essa Etapa ainda não esteja em `componentesSelecionadas`.
- Subetapas cuja Etapa dona não pertence às Etapas permitidas selecionadas (principal em única ou componentes em multietapa) são mantidas em `subetapasOrfas` e exibidas como pendência ("Subetapa X pertence a [Etapa], que não está selecionada como etapa componente desta turma"). O salvamento é bloqueado até o usuário selecionar a Etapa componente correspondente ou remover a Subetapa; nada é apagado silenciosamente.
- Disciplinas salvas cujo `matriz_disciplina_id` não pertence à matriz ativa de nenhuma Etapa selecionada (ex.: matriz alterada/inativada) também são tratadas como pendência. Para identificar a Etapa de origem sem depender da estrutura ativa, `getTurma` enriquece cada item de `turmas_disciplinas` com `etapa_ensino_id` derivado da própria matriz (mesmo caminho `matriz_disciplina → período → matriz` usado por `turmas-copia.ts`). O formulário mantém esses IDs em `disciplinasPorEtapa` (ou em `disciplinasOrfas` quando a Etapa não está selecionada) e exibe pendência no grupo correspondente; o salvamento é bloqueado até o usuário ajustar a seleção ou o servidor recusar com mensagem clara.
- Turmas legadas em etapa única com `multietapa_subetapas_ids` preenchido (se houver) abrem com essas Subetapas agrupadas na Etapa principal; se a Etapa não tiver Subetapas, ficam como pendência.
- Turmas existentes cuja Etapa passou a ter Subetapas depois do cadastro: ao abrir, o seletor aparece vazio e o salvamento fica bloqueado até selecionar ≥ 1 (regra FR-008/FR-017).

**Rationale**:
- Atende FR-038 e casos de borda sem descarte silencioso, mantendo o usuário no controle.

**Alternatives considered**:
- *Auto-selecionar a Etapa componente a partir das Subetapas legadas*: poderia alterar a composição da turma sem consentimento e mascarar dados antigos; rejeitado (spec pede sinalizar pendência).
- *Ignorar Subetapas/Disciplinas não encontradas ao salvar*: descarte silencioso; rejeitado.

---

## R-09 — Estratégia de verificação

**Decision**:
- **Estático**: `npx tsc --noEmit`, `npx eslint` nos arquivos novos/alterados (sem novos achados; baseline pré-existente de `any`/`set-state-in-effect` aceito), `npx next build`.
- **Smoke Node** dos helpers puros (`src/lib/turma-composicao.ts`), sem banco:
  - mapa de componentes para 3, 22, 56, 72; ordenação por código;
  - validação: multietapa sem componente, componente inválida/não elegível, etapa única com componentes ignoradas, Subetapa obrigatória por Etapa com Subetapas, Subetapa órfã/de outra Etapa, disciplinas obrigatórias por componente, disciplina de Etapa não selecionada, Educação Infantil sem exigência de disciplinas, item de matriz sem matriz ativa;
  - agrupamento de Subetapas/disciplinas por Etapa e geração de mensagens canônicas.
- **QA manual** pelo [quickstart.md](./quickstart.md) (cenários 3.1–3.15): ordem dos cards, Subetapas em etapa única, multietapa EI (Creche + Infantil 3; Pré-escola + Infantil 4/5), multietapa EF (1º/2º/3º + grupos de disciplinas), validação/bloqueio, resets, legado, cópia, Censo, permissões/auditoria, 320 px/dark mode/teclado.

**Rationale**:
- Alinhado ao padrão do projeto (sem suíte automatizada); smoke Node cobre a lógica pura crítica e o QA manual cobre UI/banco/integrações.

**Alternatives considered**:
- *Adicionar framework de testes (Vitest/Jest)*: nova dependência/padrão sem aprovação (Constituição X); rejeitado.

---

## Resumo de decisões

| ID | Decisão |
|----|---------|
| R-01 | Reutilizar tabelas/colunas existentes; sem migration; `multietapa_subetapas_ids` como lista única de Subetapas da turma. |
| R-02 | Mapa explícito em código INEP para Etapas componentes (3, 22, 56, 72). |
| R-03 | `validarComposicaoTurma` pura compartilhada; servidor recarrega fatos do banco e valida antes de gravar. |
| R-04 | Nova action `getEstruturaEtapasTurma` em lote (Subetapas + disciplinas + label polimórfico). |
| R-05 | Estado normalizado por Etapa; 3 componentes novos; ordem dos cards e resets definidos. |
| R-06 | Payload atual preservado; `etapas_ensino_ids` sincronizado; `getTurma` enriquecido com Subetapas/fallback legado. |
| R-07 | Cópia e Censo sem alteração estrutural; modal de profissional identifica Etapa em nomes repetidos. |
| R-08 | Legado agrupado pela Etapa dona; pendências explícitas; sem descarte silencioso. |
| R-09 | `tsc`/`eslint`/`next build` + smoke Node + QA manual. |
