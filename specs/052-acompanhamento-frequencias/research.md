# Research: Acompanhamento de Frequências

**Feature**: `specs/052-acompanhamento-frequencias`
**Date**: 2026-12-10
**Status**: Complete (sem NEEDS CLARIFICATION pendente)

Este documento registra as decisões técnicas e de produto que orientam o plano. Cada decisão informa o que foi escolhido, por quê e o que foi descartado.

---

## R-01 — Motor de cálculo: estender o acumulador existente

**Decisão**: estender `src/lib/frequencia-calculo.ts`:
- adicionar `faltasJustificadas` a `FrequenciaAcumulada` e à contagem de `acumularRegistrosFrequencia`;
- adicionar um parâmetro opcional de janela (`inicio`/`fim`) para filtrar registros pela data do lançamento;
- manter `classificarRegistroFrequencia` (`src/lib/frequencia-regras.ts`) como a única classificação de `P`/`F`/`FJ` + abono.

**Rationale**: o sistema já tem uma regra única desde a spec 051 e um acumulador usado pelo Dashboard, Boletim e Rendimento. Estender preserva a paridade por construção, evita uma quarta versão da verdade e resolve a necessidade desta tela (faltas justificadas e janela) sem duplicar lógica.

**Alternativas consideradas**:
- **Criar um motor novo para a tela**: descartado — violaria FR-019 e a regra do produto ("mesma função, sem lógica separada").
- **Calcular em RPC SQL**: descartado — duplicaria a regra no banco, dificultaria a paridade com Diário/Dashboard e aumentaria o custo de manutenção; o volume é compatível com agregação em memória.
- **Reutilizar `classificarRegistroFrequencia` sem tocar no acumulador**: descartado — a tela precisa de faltas justificadas e janela, e isso ficaria replicado em cada action.

**Impacto**: aditivo para os consumidores atuais (`presencas`, `faltas`, `total` permanecem). O novo campo e a janela opcional não alteram chamadas existentes.

---

## R-02 — Paridade com o Diário de Classe (aba Aluno)

**Decisão**: refatorar `getFrequenciasAlunosTurma` em `src/lib/actions/diario-classe.ts` para usar o acumulador único com:
- janela da matrícula (`data_matricula`…`data_saida`);
- horários ativos (grade + extras) em turmas `por_aula`;
- faltas justificadas com abono contando como presença.

**Rationale**: hoje a função agrega todos os registros da turma sem janela e sem filtrar horários inativos, enquanto o Dashboard e o Boletim já aplicam essas regras. A spec exige que o percentual da aba Aluno seja igual ao da nova tela e ao do Dashboard. Sem o alinhamento, o critério de aceite seria impossível de cumprir.

**Alternativas consideradas**:
- **Calcular diferente na nova tela e manter o Diário**: descartado — cria duas verdades e falha no critério de aceite.
- **Alinhar o Diário apenas visualmente**: descartado — o número exibido continuaria divergente.

**Impacto esperado**: alunos com registros após a data de saída ou vinculados a horários inativos passam a ter percentual corrigido. A mudança é intencional, documentada no plano e validada no quickstart. Alunos transferidos não aparecem na aba Aluno do Diário (a tela filtra `data_saida`), portanto a paridade observável é para alunos exibidos no Diário; a nova tela inclui transferidos/desistentes com a janela ativa.

---

## R-03 — Leitura completa das frequências (limite do PostgREST)

**Decisão**: toda leitura de `academico_frequencias_aula`/`academico_frequencias_dia` usa um helper de paginação com `.range(from, to)` em blocos de 1.000 linhas, ordenado por `id`, até a última página.

**Rationale**: o PostgREST aplica limite padrão de linhas (frequentemente 1.000). Uma turma de 40 alunos × 200 dias pode chegar a ~8.000 registros; uma leitura simples seria truncada e produziria percentuais menores que os reais. A paginação garante completude sem depender da configuração do projeto Supabase.

**Alternativas consideradas**:
- **Confiar no limite configurado do projeto**: descartado — não é verificável no repositório e pode variar por ambiente.
- **Consultar por aluno em loop (N+1)**: descartado para a visão da turma (40 requisições); aceitável apenas na visão individual, mas a paginação única é mais simples.
- **Somar em SQL/RPC**: descartado por R-01.

**Implementação**: helper local `buscarTodasAsPaginas(queryFactory)` nas actions; chave de ordenação `id` (UUID) é estável e indexada pela PK. Nas consultas por aluno, o volume é menor, mas o mesmo helper é usado por segurança.

---

## R-04 — Estratégia de carga por visão

**Decisão**:
- **Visão da turma**: uma leitura de matrículas da turma, uma leitura das frequências do ano (tipo correto), uma leitura de horários ativos (somente `por_aula`) e uma leitura de nomes; agregação em memória por aluno.
- **Visão individual**: as mesmas leituras, porém as frequências são filtradas por `aluno_id`; agregação do ano (Resumo + Por mês) e do mês selecionado (Por disciplina).

**Rationale**: o volume por turma é pequeno o suficiente para agregação em memória; uma única ida ao banco por tabela evita N+1 e mantém a tela previsível. A visão individual reduz o payload.

**Alternativas consideradas**:
- **Uma action por bloco**: descartado — múltiplas idas ao banco e risco de números inconsistentes entre blocos.
- **Cache no cliente**: descartado para a primeira versão; a revalidação ao ativar a aba (`useListagem`) já cobre o retorno à tela.

---

## R-05 — Janela de datas e meses

**Decisão**:
- A janela do ano letivo é `[data_inicio, data_termino]` (strings `YYYY-MM-DD`).
- A janela da matrícula é `[data_matricula, data_saida]`; `data_saida` nula significa sem limite final.
- A janela efetiva é a interseção das duas.
- O mês é representado por `YYYY-MM` (ex.: `2026-03`); o recorte do mês é o primeiro e o último dia daquele mês, intersectado com a janela efetiva.
- Os meses exibidos no bloco Por mês e no filtro Mês são os meses do ano letivo, em ordem cronológica.

**Rationale**: strings de data evitam deslocamento de fuso (problema já corrigido no projeto com `parseDataLocal`); `YYYY-MM` elimina ambiguidade quando o ano letivo cruza o ano civil. A interseção com a matrícula atende FR-028 e o critério de aluno transferido/desistente.

**Alternativas consideradas**:
- **Número do mês (1–12)**: descartado — ambíguo em ano letivo que cruza o ano.
- **`Date` do JavaScript em todo o cálculo**: descartado — risco de fuso; usar strings e aritmética local apenas para montar rótulos.

**Rótulos**: nome do mês em pt-BR; incluir o ano quando o intervalo do ano letivo abranger mais de um ano civil (ex.: "Fevereiro/2026").

---

## R-06 — Agrupamento por disciplina

**Decisão**:
- Em turmas `por_aula`, a linha do bloco Por disciplina representa a **disciplina curricular** (dedupe por `disciplina_id`), não o item de matriz.
- Os registros de `academico_frequencias_aula.disciplina_id` referenciam `academico_matriz_disciplinas.id`; o mapeamento item → disciplina é feito pela matriz da turma.
- Registros cujo item não pertence à turma (ou não tem disciplina resolvível) são agrupados em **"Sem disciplina"** para que a soma das linhas continue igual ao total.
- A lista de disciplinas inclui todas as disciplinas da turma, mesmo sem lançamentos (linha "Sem registros").
- A ordem é alfabética por nome; a linha de total vem ao final.

**Rationale**: a mesma disciplina pode aparecer em mais de um período da matriz; exibir uma linha por item duplicaria a disciplina e confundiria a coordenação. O fallback "Sem disciplina" preserva a invariante do total.

**Alternativas consideradas**:
- **Uma linha por item de matriz**: descartado — duplicaria disciplinas e divergiria da visão da coordenação.
- **Ocultar registros sem disciplina**: descartado — a soma do bloco não fecharia com o Resumo.

**Campos de experiência (Educação Infantil)**: se um item de matriz for um campo de experiência (sem `disciplina_id`), o nome exibido é o do campo; como turmas de Infantil normalmente usam `por_dia`, a linha não aparece. O fallback "Sem disciplina" cobre itens não resolvidos.

---

## R-07 — Matrícula, dedupe e alunos exibidos

**Decisão**:
- A visão da turma e o filtro Aluno incluem todas as matrículas da turma no ano letivo: ativas, transferidas, desistentes e demais situações encerradas.
- Quando existir mais de uma matrícula do mesmo aluno na turma, deduplicar preferindo `situacao = 'Ativo'` e, em empate, a maior `data_matricula` (mesma regra do Rendimento).
- A janela ativa de cada matrícula limita os registros considerados.
- A ordem da tabela da turma é alfabética por nome (assunção da spec).

**Rationale**: permite consulta histórica e atende ao critério de aluno transferido/desistente. O dedupe evita duplicar a linha do aluno em rematrículas dentro da mesma turma.

**Alternativas consideradas**:
- **Somente matrículas ativas**: descartado — impediria consultar transferidos/desistentes, exigido pela spec.
- **Uma linha por matrícula**: descartado — duplicaria o aluno e confundiria a leitura.

---

## R-08 — Critério de frequência da turma

**Decisão**: reutilizar `getMetodoAvaliacaoDaTurma(turmaId)` (`diario-classe.ts`) para resolver `criterio_frequencia` da turma selecionada. O resultado determina:
- `por_aula`: exibe o bloco Por disciplina e lê `academico_frequencias_aula`;
- `por_dia`: não exibe o bloco Por disciplina e lê `academico_frequencias_dia`;
- ausência de método/matriz: fallback `por_dia` (mesma regra do Diário).

**Rationale**: é a função que o Diário já usa; evita uma resolução paralela e mantém o comportamento em turmas multietapa/AEE. A lista de turmas do filtro não precisa do critério (só a turma selecionada).

**Alternativas consideradas**:
- **Replicar o mapa matriz→método em todas as actions**: descartado — mais uma cópia da regra.
- **Guardar o critério em `turmas`**: descartado — mudaria o modelo e não é necessário.

---

## R-09 — Filtros e fontes de dados

**Decisão**:
- **Unidade Escolar**: `useAuth().allSchools`, visível somente para superadmin; auto-seleção quando há uma escola (padrão do Rendimento/Documentos). Operador comum usa `schoolId` do contexto.
- **Ano letivo**: `getAnosLetivos(schoolId)`; pré-selecionar `status === 'ativo'` (mesma regra do Rendimento).
- **Turma**: action `listarTurmasAcompanhamento(schoolId, anoLetivoId, pessoaId)` com turmas ativas da escola/ano, respeitando vínculo de turma quando o profissional usa vínculo (mesma regra de `listarTurmasFaltas`).
- **Aluno**: `listarAlunosAcompanhamento(turmaId, schoolId, pessoaId)` retorna todos os alunos da turma com nome, CPF, número de chamada e janela; o filtro busca por nome/CPF em memória.
- **Mês**: `Select` com "Ano inteiro" + meses do ano letivo (rótulos de R-05), no cabeçalho do card de Acompanhamento.

**Rationale**: reutiliza fontes e padrões existentes; evita uma action de busca por tecla para listas pequenas; mantém o escopo de escola no servidor.

**Alternativas consideradas**:
- **Reutilizar `listarTurmasFaltas`**: descartado — valida o recurso de Faltas Justificadas, não o novo recurso.
- **Reutilizar `listarTurmasDiario`**: descartado — faz contagens por turma e filtros não usados; custo extra desnecessário.
- **Busca de aluno no servidor (RPC `buscar_pessoas_matriculadas`)**: descartado — a lista da turma é pequena e já está carregada para a tabela.

---

## R-10 — Permissões, módulo e navegação

**Decisão**:
- Novo recurso `gestao-academica.acompanhamento-frequencias` na migration `patch_recurso_acompanhamento_frequencias.sql` (módulo "Gestão Acadêmica").
- Item "Acompanhamento de Frequências" no submenu Gestão Acadêmica, logo após "Faltas Justificadas".
- Módulo `acompanhamento-frequencias` em `TAB_MODULES`/`MODULES`, rota `/gestao-academica/acompanhamento-frequencias`.
- `route-access.ts` deriva a regra do manifesto; a rota é negada por padrão se o item não existir.
- Todas as actions de leitura usam `validarPermissaoServer(pessoaId, RECURSO, 'visualizar')` e `validarEscolaDaPessoa`; `pessoaId` é obrigatório.
- Nenhuma ação de escrita e nenhuma auditoria.

**Rationale**: segue o padrão `modulo.recurso` da Constituição e o padrão de abas (1 submenu = 1 aba) das specs 016/043/051. A permissão granular permite liberar a tela para coordenação/secretaria sem liberar Faltas Justificadas.

**Alternativas consideradas**:
- **Reutilizar o recurso de Faltas Justificadas**: descartado — são telas com finalidades diferentes; a permissão deve ser independente.
- **Tela oculta/sem recurso**: descartado — violaria a permissão por perfil e o padrão do sistema.

---

## R-11 — UI, estados e responsividade

**Decisão**:
- Página com `PageContainer maxWidth="dashboard"` (tabelas largas, sem estourar em 1366), `PageHeader` e dois cards: **Filtros** (`PageSection compact`) e **Acompanhamento** (`PageSection flush`).
- O filtro Mês fica nas `actions` do card de Acompanhamento.
- Visão individual: `ResumoAluno` (percentual em destaque + 4 métricas), `TabelaDisciplinas` e `TabelaMeses`, separados por cabeçalhos internos.
- Visão da turma: `TabelaTurma` com nome acionável (`Button variant="link"`), `Pagination` 10/página.
- Em `<md`, cada tabela vira cartões (`<ul>`/cards) com as informações prioritárias; nenhuma rolagem horizontal.
- Estados: skeleton inicial; atualização preservando dados; `EmptyState` para superadmin sem escola, turma sem alunos, turma sem registros, aluno sem registros e erro; `toast.error` para falhas.
- Acessibilidade: `aria-label` nos selects, foco visível, nome do aluno operável por teclado, textos além de cor, `tabular-nums` nos números.
- Tooltip no percentual explicando a regra (presenças ÷ lançamentos, FJ abonada como presença).

**Rationale**: segue o Design System e os padrões de listagem/dashboard já usados. A tabela única da turma foi confirmada com o usuário (Clarifications da spec).

**Alternativas consideradas**:
- **Três tabelas separadas por bloco na visão da turma**: descartado pelo usuário — repetiria dados e perderia foco.
- **Rolagem horizontal nas tabelas**: descartado — critério de aceite proíbe em 320–1440 px.

---

## R-12 — Testes e verificação

**Decisão**:
- Verificação estática: `npx tsc --noEmit`, `npx eslint` e `npx next build`.
- QA manual guiado por `quickstart.md`, com dados de teste e valores esperados (incluindo o exemplo 20/15/2/2/1 = 17 presenças, 3 faltas, 4 justificadas, 85%).
- Conferência de paridade Diário × Acompanhamento × Dashboard para o mesmo aluno/recorte.
- Conferência de completude das leituras paginadas contra `count` do banco.
- Nenhum framework de teste é adicionado (o projeto não possui suíte).

**Rationale**: manter o padrão do projeto e evitar novas dependências. A verificação manual cobre os critérios de aceite e os casos de borda.

**Alternativas consideradas**:
- **Adicionar Vitest/Jest**: descartado nesta entrega — nova dependência e padrão, exigiria aprovação (Constituição X).

---

## R-13 — Auditoria

**Decisão**: nenhuma chamada de auditoria nesta feature. Consultas são leituras puras; as alterações de frequência e de faltas justificadas continuam auditadas nas telas de origem (Diário e Faltas Justificadas).

**Rationale**: atende FR-003 e evita ruído na auditoria com consultas.

**Alternativas consideradas**:
- **Auditar consultas**: descartado — a spec determina explicitamente que consultas não geram auditoria.

---

## R-14 — Limitações e não objetivos

**Decisão**:
- Não há exportação, impressão, gráficos, comparação entre turmas, relatório por período avaliativo, portal ou alerta de evasão.
- Não há cache persistente nem materialização de totais.
- Não há alteração nas regras de aprovação, recuperação, fechamento ou conselho.

**Rationale**: mantém o escopo da spec e evita acoplamento com o construtor de relatórios e com o Portal.

**Alternativas consideradas**:
- **Aproveitar a tela para exportar**: descartado — fora de escopo (spec, item 10).
