# Research: Diário de Classe — Dias Letivos do Calendário da Etapa e KPIs

**Feature**: `specs/047-diario-frequencia-calendario/spec.md`

**Date**: 2026-12-06

**Status**: decisões fechadas; nenhum `NEEDS CLARIFICATION` remanescente.

## 1. Fonte única de cálculo de dias letivos

**Decisão**: transformar `src/lib/calendario-utils.ts` no módulo puro canônico de dias letivos, com tipos, classificador de dia, listagem por mês/intervalo e totais por período. `TabCalendarios`, `getDiasLetivosDaTurma` e a classificação usada por `getEstatisticasFrequencia` passam a consumir esse módulo. Remover as implementações paralelas `contarDiasLetivosNoIntervalo` (local em `TabCalendarios.tsx`) e `resolverTipoDia` (privada em `diario-classe.ts`).

**Motivo**: hoje existem três regras diferentes para o mesmo conceito:

- `getDiasLetivosPorMes` aplica `recesso > dia_letivo > nao_letivo > padrão` e ignora etapas;
- `contarDiasLetivosNoIntervalo` usa o primeiro evento encontrado e `toISOString()` (risco de fuso);
- `resolverTipoDia` aplica `recesso/nao_letivo > dia_letivo > padrão`.

Isso produz badges e KPIs divergentes. FR-009 exige uma única regra.

**Alternativas descartadas**:
- Manter três funções e sincronizá-las por testes: mantém a duplicação e volta a divergir na próxima alteração.
- Criar um pacote/novo diretório de domínio: complexidade desnecessária; `src/lib/calendario-utils.ts` já é o local neutro usado pela tela de Calendários.

## 2. Representação de datas sem fuso horário

**Decisão**: operar exclusivamente com strings `YYYY-MM-DD` (datas civis), reutilizando `normalizarData`, `listarDatas`, `ehSabado` e `indiceDiaSemana` de `src/lib/quadro-calendario.ts`. O dia da semana é derivado de `Date.UTC(ano, mes-1, dia)` ou de `new Date(ano, mes-1, dia, 12, 0, 0)`, nunca de `toISOString()`.

**Motivo**: `contarDiasLetivosNoIntervalo` usa `toISOString().split('T')[0]`, que desloca um dia em fusos negativos (Brasil, UTC-3). A spec exige o mesmo dia civil em qualquer fuso.

**Alternativas descartadas**:
- Usar `date-fns` com `parseISO`: correto, porém adiciona conversões desnecessárias em um fluxo que já compara strings; o repo já tem helpers puros de data.
- Persistir timestamps: mudaria o modelo e não é necessário para dias letivos.

## 3. Precedência de eventos

**Decisão**: em um mesmo dia, `recesso` e `nao_letivo` prevalecem sobre `dia_letivo`; `dia_letivo` prevalece sobre o padrão; `periodo_avaliativo` não altera a natureza do dia. Fins de semana são não letivos por padrão e só se tornam letivos com `dia_letivo` explícito.

**Motivo**: é a regra já usada no Diário (`resolverTipoDia`) e a única semanticamente segura: um recesso não pode ser anulado por um evento de dia letivo criado depois. A tela de Calendários hoje faz o contrário em sobreposições, o que explica divergências.

**Alternativas descartadas**:
- “Último evento criado vence”: depende de ordem de criação e é imprevisível.
- `dia_letivo` sempre vence: permite que um dia de recesso volte a ser letivo por acidente.

## 4. Dias de funcionamento da turma

**Decisão**: `turmas.dias_funcionamento` (JSONB com rótulos como `Segunda-feira`, `Sábado`) é convertido para índices `0..6` via `indiceDiaSemana`. A lista e os KPIs do Diário só consideram dias cujo índice está configurado. Sábado/domingo continuam exigindo `dia_letivo` explícito no calendário. Turma com `dias_funcionamento` vazio entra no estado `sem_funcionamento` (não listar por suposição).

**Motivo**: FR-003/FR-024. A decisão de produto registrada na spec é que lista e KPIs contam apenas os dias aplicáveis à turma. O exemplo do sábado é o caso concreto.

**Alternativas descartadas**:
- Ignorar `dias_funcionamento` e listar todos os letivos: contraria o exemplo do sábado e permite lançamentos em dias sem aula.
- Assumir segunda a sexta quando vazio: esconde uma configuração incompleta e pode gerar lançamentos indevidos.

## 5. KPIs: mês e total do período

**Decisão**:
- “Dias letivos no mês” = quantidade de dias retornados pela mesma listagem da aba, já filtrados por calendário, etapa e funcionamento da turma.
- “Total do período” = soma dos dias letivos de cada `periodo_avaliativo` do calendário aplicável, calculados pela mesma função de intervalo. Quando não há período avaliativo, usar o total do calendário aplicável e rotular o critério.
- Não calcular “Dias c/ Registro”/“Dias Pendentes” no servidor para a aba diária: derivar dos registros já carregados (`listarFrequenciasDia`), restritos aos dias listados.

**Motivo**: FR-007/FR-008 e a decisão Q1 (lista e KPIs acompanham a turma). `getEstatisticasFrequencia` hoje calcula sobre toda a vigência do quadro, não sobre o mês, e é usado pela aba diária com o rótulo errado.

**Alternativas descartadas**:
- Reutilizar `getEstatisticasFrequencia` com o mês escondido: continuaria com uma segunda lógica e com o total do quadro.
- Contar o KPI do mês pelo badge do calendário: violaria a igualdade KPI × lista no caso de sábado não configurado (opção B descartada na clarificação).

## 6. Vigência e união de calendários

**Decisão**: carregar os calendários aplicáveis à(s) etapa(s) da turma no ano letivo (incluindo `turmas_multietapa`), enumerar a união das vigências desses calendários e classificar cada data com os eventos combinados e filtrados por etapa. Não usar simplesmente `min(início)`/`max(fim)` para listar, porque isso criaria dias em lacunas entre calendários disjuntos.

**Motivo**: FR-002/FR-010 e o edge case de multietapa. A união de datas evita buracos e duplicidade; a combinação de eventos garante que um recesso de qualquer calendário aplicável prevaleça.

**Alternativas descartadas**:
- Usar apenas a faixa mínima/máxima (comportamento atual de `resolverFaixaAplicavel`): mantém a faixa para o Quadro, mas criaria dias indevidos entre calendários disjuntos no Diário.
- Escolher apenas o primeiro calendário: perde etapas em turmas multietapa.

## 7. Paridade com a tela de Calendários

**Decisão**: a tela de Calendários passa a calcular badges mensais e KPIs de período com a mesma função, filtrando eventos pelas etapas do calendário selecionado (`academico_calendarios.etapas`). Para calendários de uma etapa, a paridade com o Diário é exata quando a turma funciona em todos os dias letivos. Para calendários multi-stage, o badge representa a união das etapas do calendário; o Diário de uma turma específica pode ser menor, e a diferença é explicada (FR-024).

**Motivo**: FR-009/FR-010. A tela hoje ignora `eventos.etapas`, o que pode contar recesso de outra etapa.

**Alternativas descartadas**:
- Adicionar seletor de etapa na tela de Calendários: melhora a precisão multi-stage, mas amplia o escopo visual e não é necessário para o caso padrão (um calendário por etapa).
- Calcular o badge sem filtrar etapas: mantém a divergência atual.

## 8. Taxonomia de estado vazio

**Decisão**: `getDiasLetivosDaTurma` retorna um `motivo` explícito:

| Motivo | Condição | UI |
|---|---|---|
| `ok` | Há dias aplicáveis | Lista + KPIs |
| `sem_calendario` | Nenhum calendário aplicável à etapa/ano | Orienta configurar calendário + atalho |
| `sem_dias_no_calendario` | Calendário existe, mas o mês não tem letivos | “Nenhum dia letivo encontrado para este mês” + atalho |
| `sem_dias_aplicaveis` | Calendário tem letivos no mês, mas nenhum é dia de funcionamento da turma | Mensagem específica + atalhos |
| `sem_funcionamento` | Turma sem dias de funcionamento | Orienta ajustar a turma |

**Motivo**: FR-011/FR-013 e PE-501/PE-502. Hoje qualquer lista vazia vira a mesma mensagem, inclusive quando o problema é configuração da turma.

**Alternativas descartadas**:
- Um único estado vazio: induz o usuário a procurar o lugar errado.
- Esconder o problema e listar dias úteis: contraria a spec.

## 9. Registros de frequência fora do calendário

**Decisão**: manter os registros existentes. A aba carrega os registros do mês mesmo quando a lista de dias está vazia e exibe um aviso com as datas que possuem frequência mas não estão no calendário/funcionamento atual. Esses dias não entram na lista editável nem nos KPIs de dias letivos; o aviso informa que foram preservados e não são editáveis.

**Motivo**: FR-022. Apagar ou esconder silenciosamente perde histórico; transformar esses dias em colunas quebraria a igualdade KPI × lista.

**Alternativas descartadas**:
- Excluir registros órfãos automaticamente: perda de dados inaceitável.
- Incluir como colunas extras: KPI deixaria de bater com a lista.

## 10. Validação de datas do Quadro de Aulas

**Decisão**: manter `validarFaixaQuadro` como autoridade server-side (já usada em `createQuadroAula`/`updateQuadroAula`). Completar as lacunas de UI:
- `DatePicker` tipado passa a validar também `minDate` (hoje só valida `maxDate`) e restaura o valor anterior quando a data digitada está fora da faixa.
- Adicionar `mensagemFaixaPermitida(resolucao)` em `quadro-calendario.ts` para centralizar o texto exato “Selecione uma data entre ...”.
- Exibir a mensagem no campo (não só no rodapé) e um banner na edição de quadro legado fora da faixa.
- Enriquecer a listagem com `faixa_permitida`/`origem_faixa` e mostrar o intervalo no tooltip do badge “Fora do calendário”.

**Motivo**: FR-014..FR-019. O servidor já bloqueia, mas a UI atual só mostra “Data fora do calendário da etapa” e o input digitado não valida o mínimo.

**Alternativas descartadas**:
- Criar um novo date picker: o componente existente já tem `minDate`/`maxDate` e só precisa de correção.
- Bloquear apenas no salvamento: a spec exige bloquear a seleção no campo.

## 11. Segurança, multi-tenant e permissões

**Decisão**: `getDiasLetivosDaTurma` passa a receber `schoolId` e `pessoaId`, validar `gestao-pedagogica.diario-classe.frequencia` (leitura) e conferir `turma.school_id === schoolId` no contexto. O novo helper de contexto valida a escola (mesma regra de `getContextoCalendarioTurma`). Nenhuma escrita nova; as mutações de calendário/quadro já são auditadas.

**Motivo**: Constitution II/III e VIII. A action atual é pública e não valida permissão nem escola.

**Alternativas descartadas**:
- Confiar no `turmaId` vindo do cliente: permite leitura cross-tenant.
- Validar só no client: viola a Constitution.

## 12. Performance e consultas

**Decisão**: uma carga de contexto por mudança de mês/turma, com consultas em lote (turma, multietapa, etapas, ano letivo, calendários, eventos). O cálculo é em memória sobre no máximo ~366 datas e poucas centenas de eventos. Não criar N+1 por dia/aluno. A tela diária deixa de chamar `getEstatisticasFrequencia` (economiza uma consulta e elimina o KPI de período inteiro).

**Motivo**: simplicidade e previsibilidade; o volume é pequeno. A lista continua sendo server-side e escopada.

**Alternativas descartadas**:
- Cache global de calendário: invalidação complexa e desnecessária para o volume.
- Calcular no cliente a partir de todos os eventos: exporia eventos desnecessariamente e duplicaria queries.

## 13. Testes e validação

**Decisão**: o repo não possui runner de testes. O gate será `npx tsc --noEmit` + `npx next build` + `npm run lint` (comparando achados pré-existentes) + o roteiro manual `quickstart.md`, com foco nos cenários de borda de data e nas comparações Calendários × Diário. Não adicionar framework de testes nesta feature.

**Motivo**: Constitution X (sem novos padrões/dependências) e precedente das specs 039/046.

**Alternativas descartadas**:
- Adicionar Vitest/Jest: nova dependência e padrão de testes não aprovado.
- Testes E2E com Playwright: não instalado no projeto.

## 14. Migrations e dependências

**Decisão**: nenhuma migration e nenhuma dependência npm nova. Todos os dados necessários já existem em `academico_calendarios`, `academico_calendario_eventos`, `turmas`, `turmas_multietapa`, `academico_etapas_ensino`, `quadro_aulas` e `academico_frequencias_dia`.

**Motivo**: a feature é de cálculo/validação/UI sobre dados existentes. Não há novo campo persistido; a inconsistência do quadro é derivada.

**Alternativas descartadas**:
- Persistir um snapshot de dias letivos: ficaria obsoleto a cada mudança de calendário.
- Adicionar coluna de “fora do calendário”: dado derivado, sem valor transacional.
