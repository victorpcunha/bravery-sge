# Research: Faltas Justificadas — Catálogo, Diário e Lançamento em Lote

**Feature**: 051-faltas-justificadas
**Date**: 2026-12-10

## Contexto investigado

- **Estado atual da FJ**: `P`, `F` e `FJ` são os únicos status (`academico_frequencias.sql`). Hoje `FJ` conta **simultaneamente** como presença e falta em todos os cálculos:
  - `src/lib/frequencia-calculo.ts:34-35` (Boletim, Portal, Risco de Evasão);
  - `src/lib/actions/diario-classe.ts:1213` (percentual da aba Alunos);
  - `src/lib/actions/rendimento.ts:632,640`;
  - `src/lib/actions/fechamento-turma.ts:548`;
  - `src/lib/actions/conselho-classe.ts:254-255,268-269`;
  - `src/lib/actions/painel-pessoa.ts:435,475,719,854,879,914,1352`;
  - `src/lib/actions/dashboard.ts:594` (via helper).
- **Diário**: grava célula a célula (`registrarFrequenciaDia/Aula`) e em lote (`...Lote`), bloqueando datas futuras e turma fechada. Tipos `FrequenciaDia`/`FrequenciaAula` não carregam justificativa.
- **Critério de frequência**: não é coluna de `turmas`; vem da matriz curricular → método (`resolverCriterioFrequencia` em `painel-pessoa.ts:614`), com fallback `por_dia`.
- **Calendário**: `carregarContextoCalendarioTurma` (`src/lib/calendario-turma.ts:63`) entrega `calendarios`, `diasFuncionamento`, `periodos`, `sabadosLetivos`; `listarDiasDoIntervalo`/`classificarDia` (`src/lib/calendario-utils.ts`) aplicam a precedência oficial.
- **Quadro**: `getAulasDaTurma` (`diario-classe.ts:873`) gera aulas da grade + extras, respeitando sábado letivo e vigência; `carregarExtrasDoPeriodo` e `carregarHorariosAtivosPorQuadro` (`quadro-aulas-consulta.ts`) são reutilizáveis.
- **Matrícula**: `academico_matriculas` tem `data_matricula`/`data_saida`/`situacao`; o Diário já desabilita dias fora da janela ativa.
- **Permissões**: `validarPermissaoServer` (leitura) e `validarPermissaoEstrita` (escrita) em `perfis.ts`; recursos em `recursos(codigo, nome, modulo)` com seed por migration.
- **Navegação/abas**: `NAVEGACAO` + `TAB_MODULES` + `MODULES` + `ROUTES`; `route-access.ts` deriva o bloqueio do mesmo manifesto.
- **Auditoria**: `registrarAuditoria` (diff) e `registrarAuditoriaAgregada` (resumo) em `src/lib/auditoria.ts`.

## Decisões

### D1 — Materializar o período em linhas de frequência

**Decisão**: ao salvar um período, criar/atualizar linhas em `academico_frequencias_dia` e/ou `academico_frequencias_aula` com `status='FJ'`, vínculo ao período, justificativa e snapshot do registro anterior.

**Rationale**:
- O Diário, o Boletim, o Rendimento e o Dashboard já leem essas tabelas; materializar mantém todas as leituras atuais sem merge de períodos.
- Bloqueio do professor vira uma checagem de `justificativa_periodo_id`/origem na própria linha.
- Cálculos de frequência continuam somando linhas, sem nova fonte de verdade.
- Volume é pequeno por aluno (≈6 aulas/dia × dias), compatível com inserção em lote.

**Alternativas consideradas**:
- *Resolver período virtualmente na leitura*: exigiria unir períodos a cada consulta de 10+ arquivos e reimplementar bloqueio em cada leitura; rejeitado.
- *Tabela de exceções por período*: duplicaria a mesma lógica e ainda precisaria de merge.

### D2 — Snapshot do abono por lançamento

**Decisão**: cada linha de frequência guarda `justificativa_abonada` (boolean, cópia do catálogo no momento da gravação); o cálculo lê a coluna, nunca o catálogo.

**Rationale**: FR-010/FR-062 exigem que alterar o abono no catálogo não recalcule lançamentos existentes. Sem snapshot, um `join` com o catálogo mudaria o passado.

**Alternativas**: consultar o catálogo no cálculo (viola a regra); versionar o catálogo com vigência (complexidade desnecessária para o requisito).

### D3 — Snapshot JSONB do registro anterior

**Decisão**: `snapshot_anterior JSONB` nas duas tabelas de frequência. Guarda o registro anterior completo (`status`, justificativa, observação, origem, abono e vínculo de período) quando o professor marca FJ ou quando a coordenação substitui um lançamento. `{}` significa “não havia registro”; `NULL` significa “sem snapshot” (legado).

**Rationale**: FR-023/FR-051 restauram o valor anterior — inclusive quando o professor havia lançado FJ com a própria justificativa (remover só o status perderia a justificativa). Uma tabela de histórico paralela duplicaria todas as linhas e exigiria limpeza.

**Alternativas**: `status_anterior` simples (perde justificativa); tabela `frequencias_historico` (mais volume e mais código).

### D4 — RPC transacional para aplicar/restaurar período

**Decisão**: `aplicar_justificativa_periodo(...)` e `remover_justificativa_periodo(...)` em `justificativas_falta.sql`, chamadas por `supabase.rpc()`.

**Rationale**: FR-058 exige atomicidade ao substituir/restaurar dezenas de linhas. O client Supabase não expõe transação multi-statement. A função:
- adquire `pg_advisory_xact_lock` por `aluno|turma` (serializa lançamentos concorrentes);
- valida sobreposição no mesmo intervalo (FR-044);
- grava/atualiza o período e as linhas em uma transação;
- restaura linhas que saíram do intervalo (FR-050) e devolve contagens.

**Alternativas**: upsert + delete em duas chamadas (pode falhar no meio); `Promise.all` (não é transação).

### D5 — Regra única de classificação

**Decisão**: novo módulo neutro `src/lib/frequencia-regras.ts` com `classificarRegistroFrequencia(status, abonada)`:
- `P` → presença;
- `F` → falta;
- `FJ` + abono `true` → presença;
- `FJ` + abono `false`/`null` → falta justificada.

`acumularRegistrosFrequencia` passa a usar a regra; os demais pontos que contam por `count`/loops manuais são migrados para leitura de linha + regra.

**Rationale**: hoje existem 10+ cópias da regra “FJ = presença e falta”. Uma única função garante FR-065 (mesmo tratamento em todas as telas) e deixa o legado (abono `null`) como falta, conforme clarificação.

**Alternativas**: atualizar cada arquivo com `if` próprio (divergência futura); view SQL (não cobre cálculos em JS que já têm janelas e filtros).

### D6 — Pendência de justificativa

**Decisão**: FJ sem `justificativa_id` é pendente e conta como falta. Não há coluna “pendente”: a condição é derivada (`status='FJ' AND justificativa_id IS NULL`). O modal abre ao marcar FJ; cancelar mantém a célula em FJ pendente; o botão “Informar justificativa” permanece visível. Só há “Excluir Justificativa” quando há justificativa informada.

**Rationale**: atende à clarificação de que a falta pode ser salva pendente, sem criar estado novo no schema e sem perder o snapshot anterior.

### D7 — Catálogo sem exclusão

**Decisão**: apenas `ativo` booleano; “Inativar” na linha e “Ativa” no modal. Sem DELETE. O rótulo “(inativa)” é derivado de `ativo=false` na leitura.

**Rationale**: FR-008/FR-012; histórico preservado; auditoria simples.

### D8 — Elegibilidade de aulas e dias

**Decisão**:
- **Dia Letivo**: `listarDiasDoIntervalo(contexto.calendarios, inicio, fim, { etapaRefs, diasFuncionamento })` filtrando `isLetivo`, recortado pela janela ativa da matrícula.
- **Aula Dada**: dias letivos acima ∩ `quadro_aulas` vigente (data inicial/final) ∩ horários ativos cujo `dia_semana` coincide; sábados só quando letivos; **aulas extras ativas** incluídas na data, mesmo que o dia não seja letivo (exceção explícita do quadro, spec 046).
- Fins de semana sem previsão e dias fora do calendário são ignorados (FR-040).

**Rationale**: alinha o lote ao que o Diário e o Calendário consideram previsto (spec 047); evita justificar feriados.

**Trade-off documentado**: a grade de Frequência por Aula ainda exibe células em feriados (comportamento anterior). O lote não justifica esses dias, conforme a spec (“dias fora do calendário são ignorados”). O professor continua podendo lançar ali pelo Diário; a coordenação não cria FJ nesses dias.

### D9 — Período como unidade de tratamento

**Decisão**: editar um período (datas, justificativa ou observação) reaplica a justificativa e o abono a todo o intervalo. Editar o catálogo não altera períodos salvos.

**Rationale**: o período é o lançamento da coordenação; o snapshot do catálogo acontece no salvamento do período. A edição do período é uma nova gravação do lançamento, então o tratamento acompanha a justificativa escolhida.

### D10 — Módulos e permissões

**Decisão**:
- `TAB_MODULES['justificativas-falta']` + grupo “Configurações” em `NAVEGACAO` → `/configuracoes/justificativas-falta`; recurso `configuracoes.justificativas-falta`.
- `TAB_MODULES['faltas-justificadas']` no submenu Gestão Acadêmica → `/gestao-academica/faltas-justificadas`; recurso `gestao-academica.faltas-justificadas`.
- Seed em `patch_recursos_justificativas.sql`; sem auto-grant (padrão do sistema, exceto superadmin que ignora).

**Rationale**: menu e bloqueio de rota derivam do mesmo manifesto (`route-access.ts`); 1 aba por tela.

### D11 — Leitura do catálogo nos lançamentos

**Decisão**: `listarJustificativasAtivas(schoolId, pessoaId)` valida **qualquer** um dos recursos `configuracoes.justificativas-falta`, `gestao-pedagogica.diario-classe.frequencia` ou `gestao-academica.faltas-justificadas` (visualizar).

**Rationale**: professores não têm o recurso de Configurações; exigir só ele impediria o Diário de listar justificativas. A leitura retorna apenas descrição/tipo/ativo da própria escola.

### D12 — UI do Diário

**Decisão**:
- Marcar FJ abre o `JustificativaDialog` (também acionável pelo item “Informar justificativa” no popover quando a célula já é FJ).
- O popover da célula mostra o item “Informar justificativa” apenas quando FJ.
- Célula FJ pendente exibe ícone com contorno + tooltip “Justificativa pendente”; FJ justificada exibe o ícone cheio + tooltip com descrição/tipo.
- Justificativa de coordenação: modal somente leitura com o texto “Justificada pela coordenação/secretaria”.
- Conflito ao salvar: `frequencia-bloqueada-dialog.tsx` lista aulas (disciplina, data, nº da aula) e dias (data), separadamente.
- Mobile: ação “Justificativa” abaixo dos botões de status quando FJ.

**Rationale**: cabe no grid compacto sem novo layout; atende PE-205 e FR-028/029.

### D13 — Confirmação de impacto

**Decisão**: `simularPeriodoJustificativa` retorna `{ aulas: [...], dias: [...], resumo: { totalAulas, totalDias, aulasComRegistro, diasComRegistro } }`; a UI mostra contadores + listas completas em área rolável com o valor atual de cada item. Salvar reexecuta o cálculo no servidor e chama a RPC. Exclusão e redução de intervalo usam o mesmo diálogo com o resumo de restauração.

**Rationale**: FR-046/047/050 e PE-805; evita confiar no cliente.

### D14 — Desempenho e volume

**Decisão**:
- Índices: `(school_id, ativo)` no catálogo; `(aluno_id, turma_id, data_inicial, data_final)` e `(turma_id, aluno_id)` nos períodos; `justificativa_periodo_id` e `justificativa_id` nas duas tabelas de frequência.
- Inserções/updates em lote dentro da RPC (set-based, quando possível) e consultas com `in()` em chunks nas listagens.
- Listagem da tela de lote carrega alunos ativos e seus períodos em uma consulta por turma/ano; não há N+1 por aluno.

**Rationale**: turma de 40 alunos e período de 30 dias continuam abaixo de ~200 linhas por aluno.

### D15 — Segurança e escopo

**Decisão**: toda action valida permissão no servidor e confere que turma/matrícula/justificativa pertencem à escola informada; superadmin precisa informar a escola. A dívida de identidade da spec 050 (pessoaId vindo da interface) permanece fora de escopo, seguindo o padrão atual do projeto.

**Rationale**: consistência com o restante do sistema e com a spec 050 (que registra a dívida como prioridade alta).

## Riscos e mitigação

| Risco | Mitigação |
|-------|-----------|
| Orfandade de linhas materializadas se o quadro mudar | Cálculos já ignoram horários inativos (spec 046); excluir o período restaura; a tela lista o período com as datas, permitindo correção |
| Período muito longo gerar muitas linhas | Inserção set-based na RPC + índices; UI mostra a contagem antes de confirmar |
| Divergência entre grade de Aula Dada (mostra feriados) e lote (ignora) | Documentado em D8; o lote segue a spec; o Diário não muda de comportamento nesta entrega |
| Concorrência entre dois operadores | `pg_advisory_xact_lock` por aluno+turma + revalidação de sobreposição na RPC |
| Falha no meio da restauração | RPC transacional: tudo ou nada |
| Cálculo divergente em algum ponto esquecido | Varredura por `'FJ'` e por `.in('status'` como checklist de migração; helper único |
