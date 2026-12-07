# Quickstart: Diário de Classe — Dias Letivos do Calendário da Etapa e KPIs

**Feature**: `specs/047-diario-frequencia-calendario/spec.md`

**Date**: 2026-12-06

Guia de validação manual end-to-end. Não contém implementação; serve para provar os critérios de aceite em ambiente de desenvolvimento.

## 1. Pré-requisitos

- Dependências instaladas (`npm install`).
- Variáveis de ambiente do Supabase configuradas (as mesmas usadas pelo app).
- Acesso como Superadmin ou como usuário com os recursos:
  - `gestao-pedagogica.diario-classe` (visualizar)
  - `gestao-pedagogica.diario-classe.frequencia` (visualizar)
  - `gestao-academica.*` para editar calendário/turma
  - `gestao-turmas.quadro-aulas` para criar/editar quadro
- Uma escola com ano letivo ativo e ao menos uma etapa com turma e alunos matriculados.

Comandos:

```bash
npx next dev -p 3001
```

Em outro terminal, ao final:

```bash
npx tsc --noEmit
npx next build
npm run lint
```

> O repositório não possui runner de testes. O build/tsc são gates obrigatórios; o roteiro abaixo é a validação funcional.

## 2. Massa de dados de referência

Criar (ou ajustar) pela UI em **Gestão Acadêmica > Estrutura Acadêmica > Calendários**:

- **Ano letivo**: 2026, com vigência ampla (ex.: 01/02/2026 a 20/12/2026).
- **Calendário da etapa**: vigência **16/02/2026 a 10/12/2026**.
- **Períodos avaliativos** (4 bimestres), sem sobreposição:
  - 1º: 16/02/2026 a 30/04/2026
  - 2º: 04/05/2026 a 03/07/2026
  - 3º: 04/08/2026 a 02/10/2026
  - 4º: 06/10/2026 a 10/12/2026
- **Eventos de exceção**:
  - Recesso: 20/07/2026 a 31/07/2026.
  - Não letivo: 08/06/2026 (segunda-feira).
  - Dia letivo em sábado: 07/03/2026.
- **Turma A**: dias de funcionamento segunda a sexta.
- **Turma B**: dias de funcionamento segunda a sábado.

> Se a escola já tiver dados, registrar os números atuais antes da validação para comparar.

## 3. Cenário 1 — Lista de dias no mês (US1, SC-001..SC-004)

1. Abrir **Diário de Classe > Turma A > Frequência por Dia**.
2. Selecionar **Fevereiro/2026**.
   - **Esperado**: primeira coluna é 16/02; nenhum dia de 01 a 15/02; todos os dias úteis de 16/02 a 28/02 aparecem.
3. Selecionar **Dezembro/2026**.
   - **Esperado**: última coluna é 10/12; nenhum dia de 11/12 em diante.
4. Selecionar **Setembro/2026** (posterior ao 1º bimestre).
   - **Esperado**: todos os dias letivos do mês aparecem, sem corte; o número de colunas é igual ao badge de setembro na tela de Calendários.
5. Selecionar **Janeiro/2026** (antes do calendário).
   - **Esperado**: estado vazio “Nenhum dia letivo encontrado para este mês”, com atalho para Calendários.
6. Em **Calendários**, conferir o badge de cada mês e repetir a comparação:
   - **Esperado**: para a Turma A (funciona em todos os dias letivos da etapa), a quantidade de colunas do Diário é igual ao badge em todos os meses.

## 4. Cenário 2 — Sábado e dias de funcionamento (US1, FR-003/FR-024)

1. Com a **Turma A** (segunda a sexta), abrir **Março/2026**.
   - **Esperado**: o sábado 07/03 (marcado como dia letivo no calendário) **não** aparece.
   - **Esperado**: o KPI do mês e o total de colunas são iguais; a tela informa que 1 dia letivo do calendário não faz parte do funcionamento da turma.
2. Com a **Turma B** (segunda a sábado), abrir **Março/2026**.
   - **Esperado**: o sábado 07/03 aparece na lista.
   - **Esperado**: o KPI do mês inclui o sábado.
3. Remover o sábado dos dias de funcionamento da Turma B e reabrir.
   - **Esperado**: o sábado desaparece; a nota de diferença volta a aparecer.
4. Marcar um sábado como **não letivo** no calendário e reabrir a Turma B.
   - **Esperado**: o sábado não aparece, mesmo com a turma funcionando nele.

## 5. Cenário 3 — Recesso e não letivo (US1, FR-006)

1. Abrir **Julho/2026** na Turma A.
   - **Esperado**: nenhum dia de 20/07 a 31/07 aparece; os dias 01–17/07 aparecem conforme o calendário.
2. Abrir **Junho/2026**.
   - **Esperado**: 08/06 não aparece (não letivo), mesmo sendo segunda-feira.
3. Criar um evento `dia_letivo` sobre um dia de recesso e reabrir.
   - **Esperado**: o dia continua fora da lista (recesso prevalece).

## 6. Cenário 4 — KPIs (US2, SC-004/SC-005/SC-008)

1. Na Turma A, **Abril/2026**, anotar:
   - quantidade de colunas do mês;
   - KPI “Dias letivos no mês”;
   - KPI “Total do período”;
   - legenda do total (soma dos bimestres ou total do calendário).
2. **Esperado**: KPI do mês = quantidade de colunas.
3. Em **Calendários**, somar os cards dos 4 períodos avaliativos.
   - **Esperado**: KPI “Total do período” do Diário = soma dos 4 cards.
4. Comparar o total de dias letivos do calendário (KPI geral de Calendários) com a soma dos meses do Diário.
   - **Esperado**: iguais para a Turma A; para a Turma B, a diferença é exatamente o(s) sábado(s) letivo(s) não configurados, explicada na tela.
5. Alterar um evento (adicionar um `nao_letivo` em um dia útil), salvar e reabrir o Diário.
   - **Esperado**: lista e KPIs refletem a mudança sem recadastro.
6. Selecionar um mês sem períodos avaliativos cadastrados (se aplicável).
   - **Esperado**: o total usa o calendário inteiro e a legenda informa “Total do calendário (sem bimestres)”.

## 7. Cenário 5 — Mensagens de ausência (US3, SC-008)

1. **Mês sem letivos**: Janeiro/2026.
   - **Esperado**: “Nenhum dia letivo encontrado para este mês” + atalho.
2. **Mês com letivos**: Fevereiro/2026.
   - **Esperado**: a mensagem não aparece em nenhum momento (nem durante o carregamento).
3. **Turma sem funcionamento**: criar/editar uma turma e deixar os dias de funcionamento vazios (se a UI permitir; caso contrário, usar uma turma legada sem configuração).
   - **Esperado**: mensagem específica “Dias de funcionamento da turma não configurados”, sem listar dias por suposição.
4. **Sem calendário**: usar uma etapa/ano sem calendário cadastrado.
   - **Esperado**: mensagem “Calendário da etapa não configurado” + atalho; nunca a mensagem de “mês sem dias letivos”.
5. Clicar no atalho de cada estado.
   - **Esperado**: abre **Gestão Acadêmica > Estrutura Acadêmica > Calendários**.

## 8. Cenário 6 — Registros fora do calendário (FR-022, SC-009)

1. Na Turma A, lançar frequência em um dia letivo (ex.: 10/03/2026).
2. Em **Calendários**, criar um evento `recesso` cobrindo 10/03/2026.
3. Reabrir o Diário em Março/2026.
   - **Esperado**: 10/03 some da lista editável.
   - **Esperado**: aparece um aviso de que existe frequência registrada fora do calendário atual, com a data.
   - **Esperado**: os registros continuam no banco (conferir via reabertura ou consulta).
   - **Esperado**: o KPI do mês não conta 10/03.
4. Remover o recesso e reabrir.
   - **Esperado**: 10/03 volta à lista com os registros originais.

## 9. Cenário 7 — Quadro de Aulas (US4, SC-006/SC-007)

1. Abrir **Gestão de Turmas > Quadro de Aulas > Novo Quadro** para a Turma A.
2. Tentar selecionar **Data Inicial = 10/02/2026**.
   - **Esperado**: o campo bloqueia a data e exibe “Selecione uma data entre 16/02/2026 e 10/12/2026, conforme o calendário da etapa”.
3. Tentar selecionar **Data Inicial = 15/02/2026** pelo calendário e digitando.
   - **Esperado**: bloqueado nos dois modos; o texto digitado inválido não permanece como valor.
4. Tentar **Data Final = 15/12/2026**.
   - **Esperado**: bloqueada com a mesma faixa.
5. Selecionar datas válidas (16/02/2026 a 10/12/2026) e salvar.
   - **Esperado**: quadro salvo.
6. Editar o calendário da etapa para começar em 01/03/2026 (deixando o quadro salvo com início em 16/02).
   - **Esperado**: na listagem, o quadro exibe o badge “Fora do calendário” e o tooltip com a faixa permitida.
   - **Esperado**: ao abrir a edição, um banner de inconsistência aparece; salvar sem corrigir é recusado; corrigir para 01/03 ou depois permite salvar.
7. Turma sem calendário específico da etapa.
   - **Esperado**: a faixa usa o ano letivo e a mensagem informa “conforme o ano letivo (não há calendário específico para a etapa)”.

## 10. Cenário 8 — Responsividade e regressão

1. Abrir a Frequência por Dia em viewport mobile (≤ 768px).
   - **Esperado**: seletor de dia, KPIs e lista continuam funcionando; o dia selecionado pertence à mesma lista.
2. Abrir **Frequência por Aula** e conferir que os KPIs de aulas continuam coerentes.
   - **Esperado**: a aba por aula não regride (o contrato de `getEstatisticasFrequencia` é preservado; apenas a classificação de dia é compartilhada).
3. Abrir **Painel do Aluno**, **Boletim** e **Rendimento Escolar** para uma turma com sábado letivo.
   - **Esperado**: os números de frequência não mudam por causa da feature (escopo restrito ao Diário/Calendários/Quadro).

## 11. Matriz de cobertura dos critérios de aceite

| Critério | Cenário |
|---|---|
| Lista apenas dias letivos do calendário da etapa no mês | 1, 3 |
| Nenhum dia anterior ao início do calendário | 1.2 |
| Todos os dias letivos do mês aparecem, sem corte | 1.3, 1.4 |
| Meses posteriores ao primeiro bimestre | 1.4 |
| KPI do mês bate com a lista | 6.2 |
| KPI do total do período bate com Calendários | 6.3 |
| Quadro não aceita data inicial anterior | 9.2 |
| Quadro não aceita data final posterior | 9.4 |
| Mensagem de ausência só quando o mês realmente não tem letivos | 7.1, 7.2 |
| Consistência entre telas | 1.6, 6.4 |

## 12. Critérios de saída

- `npx tsc --noEmit` sem erros.
- `npx next build` verde.
- `npm run lint` sem novos achados em relação ao baseline (o repo tem achados pré-existentes de `any`/set-state-in-effect).
- Todos os cenários acima com o resultado esperado.
- Nenhuma migration aplicada; nenhuma dependência npm adicionada.
