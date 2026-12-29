# Quickstart — Painel do Aluno: Financeiro, Padronização Visual e Ajustes das Abas

**Feature**: 059-painel-aluno-financeiro
**Date**: 2026-12-28

## Pré-requisitos

- `npm run dev` (ou build de produção) apontando para o ambiente de homologação com as migrations já existentes do Faturamento, Parecer/Indicadores e Quadro de Aulas aplicadas. **Esta feature não cria migrations.**
- Usuário A: perfil com `gestao-usuarios.painel-aluno` **e** `faturamento.visao-geral` (ou `faturamento.cobrancas`), visualizar.
- Usuário B: perfil com `gestao-usuarios.painel-aluno` **sem** permissões do Faturamento.
- Usuário C: superadmin, para testar troca de escola.
- Massa de teste sugerida:
  - Aluno 1 — uma matrícula com plano de cobrança contendo: 1 mensalidade paga, 1 pendente vencida, 1 pendente futura, 1 isenta e 1 cancelada; pelo menos uma com desconto.
  - Aluno 2 — duas matrículas ativas no ano (ex.: curricular + AEE ou atividade complementar), sendo pelo menos uma sem plano.
  - Turma com método numérico e método com `parecer` por disciplina; turma com parecer `registro_geral`; turma com `nivel` ativo (idealmente uma da Educação Infantil com Campo de Experiência); turma só numérica.
  - Turma com Quadro de Aulas ativo contendo professores em algumas aulas e um intervalo configurado (idealmente também um quadro com dois intervalos).
  - Aluno com ocorrências positivas e negativas (e, se possível, um registro legado `pedagogica`/`disciplinar`).

## 1. Tokens e `accent`

1. Abra qualquer tela com `Select`/`DropdownMenu` e passe o mouse/foco nos itens.
   - **Esperado:** fundo de hover/foco em índigo claro suave, nunca âmbar.
2. Abra a tela de login do sistema e do portal.
   - **Esperado:** logos/barras em gradiente de índigo (sem ponta âmbar); foco dos campos com borda/anel índigo.
3. Verifique avisos (ex.: caixa de aviso no diálogo de desconto/antecipação do Faturamento) e recessos no calendário.
   - **Esperado:** âmbar apenas nesses contextos semânticos.
4. Abra o DatePicker e uma tela com badge “Noturno”.
   - **Esperado:** “hoje” em índigo primário; Noturno em estilo informativo.
5. Alterne para dark mode (se aplicável no ambiente) e confira contraste dos hovers/menus e textos.
   - **Esperado:** superfícies de hover legíveis e foco visível.

## 2. Abas e Visão Geral

1. Selecione o Aluno 1 e a turma. Verifique a ordem das abas:
   - **Esperado:** `Visão Geral | Desempenho | Acadêmico | Financeiro | Histórico`.
2. Sem turma selecionada (aluno com duas matrículas), observe abas e Visão Geral.
   - **Esperado:** Desempenho, Acadêmico e Financeiro indisponíveis; card financeiro orienta selecionar uma turma.
3. Selecione o Usuário B (sem permissão financeira) e abra o painel.
   - **Esperado:** aba Financeiro oculta e card financeiro ausente; demais abas funcionam. Tentar chamar a action financeira diretamente (console/rede) é recusado.
4. Selecione o Aluno 1 (uma turma) e confira o card Identificação.
   - **Esperado:** nome sem avatar/iniciais; abaixo “Turma: {nome}”; todos os ícones em índigo primário sem fundo.
5. Selecione o Aluno 2 (duas turmas) e confira a Identificação e o seletor de turma.
   - **Esperado:** “Turmas: {turma A} · {turma B}”; trocar a turma no topo não altera a lista de turmas exibida, mas atualiza os cards dependentes.
6. Confira o card Saúde de um aluno com dados.
   - **Esperado:** ícones em índigo sem fundo; todas as badges em índigo primário; seção “Outras informações de saúde” (não mais “Medicamentos / Outras informações”).
7. Confira os 4 KPIs do card Indicadores (ponteiro e teclado).
   - **Esperado:** ícones em índigo sem fundo; cada KPI exibe tooltip explicativo ao focar/passar o mouse.
8. Confira o novo card Financeiro na Visão Geral com o Aluno 1.
   - **Esperado:** identifica a matrícula (turma/ano), mostra origem/situação do plano, mensalidade, pago, em aberto e vencido; “Ver detalhes na aba Financeiro” leva à aba Financeiro.
9. Troque para o Aluno 2 e selecione a matrícula sem plano.
   - **Esperado:** card informa que a matrícula não possui plano de cobrança configurado (sem zeros).

## 3. Aba Financeiro (somente leitura)

1. Com o Aluno 1 e o Usuário A, abra a aba Financeiro.
   - **Esperado:** cabeçalho com turma, ano letivo, etapa (se houver), plano Padrão/Individual, situação e responsável financeiro; resumo com previsto/pago/em aberto/vencido coerente com as mensalidades; tabela com competência, parcela, vencimento, valor (e desconto quando houver), situação, data/forma de pagamento.
2. Confira os totais contra o módulo de Faturamento para a mesma matrícula.
   - **Esperado:** pago + em aberto (a vencer) + vencido = previsto; cancelada e isenta fora dos totais; pendente vencida aparece como Vencida.
3. Troque o filtro de situação entre Todas, Pagas, Em aberto, Vencidas e Isentas/Canceladas.
   - **Esperado:** lista filtrada corretamente; filtro sem resultados exibe mensagem de consulta sem correspondência.
4. Procure ações de baixa/desconto/cancelamento/envio.
   - **Esperado:** nenhuma ação de escrita na aba.
5. Troque a turma no filtro superior para o Aluno 2.
   - **Esperado:** aba recarrega para a nova matrícula sem exibir dados da anterior; matrícula sem plano mostra estado vazio; matrícula com plano mostra os dados corretos.
6. Como Usuário A em escola diferente (superadmin alterando unidade) ou chamando action com matrícula de outra escola:
   - **Esperado:** erro de escopo/permissão, sem dados da outra escola.

## 4. Desempenho, Parecer Descritivo e Indicadores

1. Abra a aba Desempenho em uma turma numérica.
   - **Esperado:** “Desempenho por Disciplina” e “Evolução do Desempenho” aparecem uma única vez (sem subcard/título repetido); filtros com rótulos “Período”, “Disciplina” e “Comparação”.
2. Abra em uma turma com método `parecer` por disciplina.
   - **Esperado:** card “Parecer Descritivo” com filtros rotulados Disciplina e Período; ao selecionar, mostra o parecer salvo no Diário (com formatação permitida) ou estado vazio.
3. Abra em uma turma com parecer `registro_geral`.
   - **Esperado:** card Parecer Descritivo aparece sem filtro de Disciplina, identificando parecer geral do período.
4. Abra em uma turma cujo método não tem `parecer`.
   - **Esperado:** card Parecer Descritivo ausente.
5. Abra em uma turma com `nivel` ativo.
   - **Esperado:** card “Avaliação por Indicadores” com filtros rotulados de Disciplina (ou Campo de Experiência) e Período; tabela mostra indicadores, nível e observação; período sem avaliação mostra `—`/estado vazio.
6. Abra em uma turma sem `nivel`.
   - **Esperado:** card de Indicadores ausente.
7. Em um parecer com conteúdo legado contendo tag não permitida (ex.: `<script>` ou `onerror`), se possível em ambiente de teste:
   - **Esperado:** conteúdo não executa e não aparece como HTML perigoso.

## 5. Acadêmico — Quadro de Aulas

1. Abra a aba Acadêmico em uma turma com professores atribuídos e intervalo configurado.
   - **Esperado:** cada aula exibe disciplina + professor; há linha “Intervalo” com o horário configurado, posicionada entre os horários corretos.
2. Confira uma aula sem professor.
   - **Esperado:** disciplina visível sem nome de professor inventado.
3. Confira uma turma sem quadro ativo.
   - **Esperado:** mensagem de quadro não configurado.
4. Em quadro com dois intervalos, ambos aparecem em ordem cronológica.

## 6. Histórico — Ocorrências

1. Abra a aba Histórico com ocorrências positivas e negativas.
   - **Esperado:** “Ocorrências” aparece uma única vez (sem subcard repetido); badges exibem “Positiva” e “Negativa”.
2. Confira ocorrências legadas `pedagogica`/`disciplinar`, se existirem.
   - **Esperado:** “Pedagógica” / “Disciplinar”.
3. Confira um aluno sem ocorrências.
   - **Esperado:** mensagem de ausência sem subcard duplicado.

## 7. Responsividade e acessibilidade

1. Em viewport de 360 px, percorra todas as abas, filtros, tabela financeira e quadro de aulas.
   - **Esperado:** sem rolagem horizontal da página; tabelas/quadro rolam internamente; toque/áreas de toque adequadas.
2. Navegue por teclado: abas, filtros, tooltips dos KPIs, atalho do card financeiro.
   - **Esperado:** foco visível, tooltips abrem no foco, ordem de tabulação coerente.
3. Verifique que situações financeiras e tipos de ocorrência usam texto além de cor.

## 8. Verificação técnica (obrigatória)

```bash
npx tsc --noEmit
npx eslint src/components/painel-pessoa src/lib/actions/painel-pessoa.ts src/lib/actions/painel-financeiro.ts src/components/ui/stat-card.tsx src/components/feedback/status-badge.tsx
npx next build
```

- **Esperado:** `tsc` limpo; `eslint` sem novos achados (baseline de `any`/`set-state-in-effect` permanece); build verde com as mesmas rotas (nenhuma rota nova).
- Smoke de helpers puros (Node/tsx): validar `calcularResumoMensalidades` para mensalidades pago/pendente a vencer/pendente vencida/cancelada/isenta e datas de fronteira (hoje), e o helper de capitalização de tipo de ocorrência.
