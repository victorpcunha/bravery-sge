# Quickstart: Validação da Aba Financeiro do Dashboard

**Feature**: `specs/054-dashboard-financeiro/spec.md`

**Date**: 2026-12-15

## Pré-requisitos

- Aplicação rodando (`npx next dev -p 3001`) com banco Supabase acessível.
- Migrations base do Faturamento já aplicadas (`faturamento.sql`, `patch_recursos_faturamento.sql`, `patch_matriculas_aee_complementares.sql`).
- **Nenhuma migration nova** precisa ser aplicada nesta feature.
- Uma escola com:
  - ano letivo ativo e, de preferência, outro ano letivo;
  - planos/mensalidades curriculares gerados pela configuração;
  - ao menos uma matrícula de turma AEE ou Atividade Complementar com plano criado por matrícula;
  - parcelas nos estados `pendente`, `pago`, `cancelado`, `isento`, incluindo:
    - pagamento no mês atual (incluindo uma baixa retroativa de parcela vencida em mês anterior);
    - parcelas vencidas em meses diferentes e no mês atual;
    - parcelas pendentes vencendo hoje, amanhã, dentro de 6 dias, em 7 dias e depois;
    - mês sem nenhuma parcela para validar o gráfico vazio.
- Perfis de teste:
  - **Operador A**: visualizar em `faturamento.visao-geral` e `faturamento.cobrancas`;
  - **Operador B**: somente `faturamento.cobrancas`;
  - **Operador C**: somente `faturamento.visao-geral`;
  - **Operador D**: nenhum recurso de Faturamento;
  - **Superadmin** para trocar de escola.
- Libere/negue os recursos em **Perfis e Permissões** (módulo Faturamento) conforme o caso.

## Comandos de verificação

```powershell
npx tsc --noEmit
npx eslint src/lib/faturamento-tipos.ts src/lib/faturamento-calculo.ts src/lib/actions/dashboard-financeiro.ts src/lib/actions/faturamento.ts src/lib/dashboard-config.ts src/app/"(app)"/"(auth)"/page.tsx src/components/dashboard/dashboard-kpi-strip.tsx src/components/dashboard/dashboard-config-dialog.tsx src/components/dashboard/financeiro src/components/faturamento/cobrancas-client.tsx
npx next build
```

Resultado esperado: `tsc` sem erros, `eslint` sem novos achados nos arquivos novos/alterados e `next build` verde com as mesmas rotas existentes (nenhuma rota nova).

## Consultas SQL de apoio

Use no SQL Editor para montar/validar os cenários (ajuste `:school_id` e `:ano_letivo_id`):

```sql
-- Resumo por situação no ano/escola
SELECT m.situacao, COUNT(*) AS qtd, SUM(m.valor) AS total
FROM faturamento_mensalidades m
JOIN faturamento_planos p ON p.id = m.plano_id
WHERE p.school_id = :'school_id'
  AND p.ano_letivo_id = :'ano_letivo_id'
GROUP BY m.situacao
ORDER BY m.situacao;

-- Parcelas do mês de referência (previsto/recebido/vencidas)
SELECT m.id, p.matricula_id, m.competencia, m.vencimento, m.valor, m.situacao, m.pago_em,
       a.nome_completo AS aluno, t.nome AS turma, t.tipos_turma
FROM faturamento_mensalidades m
JOIN faturamento_planos p ON p.id = m.plano_id
JOIN academico_matriculas am ON am.id = p.matricula_id
JOIN people a ON a.id = am.aluno_id
JOIN turmas t ON t.id = am.turma_id
WHERE p.school_id = :'school_id'
  AND p.ano_letivo_id = :'ano_letivo_id'
ORDER BY m.vencimento;

-- Planos por categoria de turma (conferir classificação Curricular x AEE e Complementares)
SELECT p.id, p.matricula_id, p.config_origem_id, t.nome AS turma, t.tipos_turma
FROM faturamento_planos p
JOIN academico_matriculas am ON am.id = p.matricula_id
JOIN turmas t ON t.id = am.turma_id
WHERE p.school_id = :'school_id'
  AND p.ano_letivo_id = :'ano_letivo_id';
```

> A classificação usada pela aplicação é pela categoria da turma (`tipos_turma`): turmas AEE/Complementar → **AEE e Complementares**; as demais → **Curricular**. `config_origem_id` pode ficar nulo em plano curricular editado e não deve ser usado como critério.

## Cenários de validação end-to-end

### 1. Visibilidade e permissões

1. Entrar como **Operador D**: abrir o Dashboard e a Configuração do Dashboard → a aba **Financeiro** não aparece em nenhum dos dois.
2. Entrar como **Operador B** (`faturamento.cobrancas`): a aba Financeiro aparece; no modal, apenas os itens de KPIs/gráfico/Visão global aparecem bloqueados com tooltip "Requer acesso a Faturamento — Visão Geral"; os cards Vencidas e Próximos vencimentos aparecem permitidos. Na aba, apenas os dois cards operacionais aparecem (se ativos).
3. Entrar como **Operador C** (`faturamento.visao-geral`): a aba aparece com KPIs, gráfico e Visão global; Vencidas e Próximos vencimentos ficam bloqueados no modal e não aparecem na aba.
4. Entrar como **Operador A**: todas as 9 visualizações aparecem permitidas no modal e ativas por padrão.
5. Com **Operador A**, desativar uma visualização (ex.: Vencido), salvar, recarregar o Dashboard → o KPI não aparece; reabrir o modal → pill permanece Inativo. Alternar entre abas do modal antes de salvar preserva as pendências; Cancelar descarta.
6. Revogar um recurso de Faturamento do perfil: ao recarregar, a aba/itens deixam de aparecer conforme a permissão; a preferência salva permanece no banco (`dashboard_preferencias`).
7. Superadmin: todas as visualizações permitidas; a aba aparece mesmo sem escola selecionada, exibindo "Selecione uma escola".

### 2. Filtros e indicadores

1. Abrir a aba Financeiro como **Operador A** com escola que tenha ano ativo: conferir Ano Letivo pré-selecionado com o ano ativo, Mês de Referência com o mês atual e pill **Todas** ativa.
2. Conferir a ordem dos KPIs: Previsto no mês, Recebido no mês, Em aberto, Vencido, Inadimplência, em faixa única.
3. Passar mouse, focar por teclado e tocar cada ícone de informação: conferir os textos exatos dos tooltips (ver `contracts/dashboard-financeiro-actions.md` §4).
4. Validar os valores com dados conhecidos (usar as consultas SQL acima):
   - **Previsto no mês** = soma das parcelas (pendentes + pagas) com vencimento no mês de referência do ano selecionado; canceladas/isentas fora.
   - **Recebido no mês** = soma das pagas com `pago_em` no mês de referência; a baixa retroativa de parcela vencida em mês anterior entra no mês do pagamento.
   - **Em aberto** = pendentes com vencimento >= hoje (todo o ano); **Vencido** = pendentes com vencimento < hoje (todo o ano); conferir que a parcela que vence hoje conta em Em aberto e não em Vencido.
   - **Inadimplência** = pendentes vencidas com vencimento no mês de referência ÷ Previsto no mês × 100, com 1 casa e entre 0% e 100%; se Previsto no mês = 0, deve exibir "—".
5. Alternar **Tipo de cobrança** entre Todas, Curricular e AEE e Complementares: KPIs, gráfico, Vencidas e Próximos vencimentos mudam; o card **Visão global** permanece igual.
6. Alterar o **Mês de Referência**: Previsto, Recebido, Inadimplência e Vencidas mudam; Em aberto, Vencido, gráfico anual e Próximos vencimentos permanecem (exceto pelo filtro de tipo/ano).
7. Alterar o **Ano Letivo**: todos os blocos refletem o ano selecionado (ou estado vazio se não houver ano/parcelas).

### 3. Gráfico Previsto x Recebido por mês

1. Conferir 12 posições de mês do ano selecionado, duas barras por mês com parcela: Previsto em cinza-azulado neutro (`var(--muted-foreground)`) e Recebido na cor de destaque (`var(--primary)`).
2. Conferir legenda visível com as duas séries e tooltip explicativo no ícone de informação; passar o mouse nas barras e conferir valores em R$ no tooltip do gráfico.
3. Em mês sem parcelas: não há barra nem rótulo "0". Em mês com previsto e sem recebido: só a barra de Previsto, sem rótulo "0" na outra série.
4. Alternar o tipo de cobrança e conferir recálculo das duas séries.
5. Conferir que parcelas canceladas/isentas não aparecem nas barras.

### 4. Card Visão global e por tipo

1. Conferir linhas **Curricular**, **AEE e Complementares** e **Total**; colunas **Previsto no mês**, **Recebido no mês**, **Vencido**.
2. Conferir que a linha Total é a soma exata das duas linhas em cada coluna e está visualmente destacada.
3. Alternar o filtro Tipo de cobrança nas três opções e conferir que o card não muda.
4. Conferir que canceladas/isentas não entram em nenhuma linha.
5. Alterar mês/ano e conferir atualização do card.

### 5. Card Vencidas em destaque e navegação

1. Com mais de 5 parcelas vencidas no mês de referência, conferir no máximo 5 itens, ordenados pelo maior atraso (vencimento mais antigo primeiro), com aluno, turma, tipo de cobrança, valor em R$ e dias de atraso.
2. Conferir que o card não exibe CPF, dados de saúde nem outros dados restritos (inspecionar DOM/rede).
3. Confirmar que parcelas pagas, canceladas e isentas não aparecem; ao trocar tipo, apenas o tipo selecionado aparece.
4. Alterar o mês de referência e conferir que o card passa a mostrar vencidas daquele mês (ou estado vazio se não houver).
5. Clicar **Ver todas**: a tela de Cobranças deve abrir com Situação = **Vencidas** e Tipo de cobrança = tipo selecionado na aba (além de ano e escola), refletidos nos controles visíveis.
6. Sem vencidas no recorte: estado vazio informativo, sem botão "Ver todas".

### 6. Card Próximos vencimentos e navegação

1. Com parcelas pendentes vencendo hoje, amanhã, dentro de 6 dias, em 7 dias e no passado: conferir que entram hoje até hoje + 6 dias (inclusive) e que a de 7 dias e as passadas não entram.
2. Conferir ordenação pela data de vencimento (mais próxima primeiro) e campos data, aluno, turma, tipo de cobrança e valor.
3. Confirmar ausência de CPF/dados restritos; pagas/canceladas/isentas fora; filtro de tipo aplicado.
4. Clicar **Ver todas**: Cobranças abre com Situação = **A vencer** e Tipo de cobrança = tipo selecionado (além de ano e escola), refletidos nos controles visíveis.
5. Em Cobranças, com "A vencer", conferir que só aparecem pendentes com vencimento >= hoje.
6. Sem parcelas na janela: estado vazio informativo, sem botão "Ver todas".

### 7. Paridade com Cobranças

1. Para o mesmo ano, escola e tipo, aplicar em Cobranças os filtros correspondentes e conferir totais/contagens contra a aba Financeiro:
   - tipo **Curricular** / **AEE e Complementares** / **Todas**: a lista de Cobranças deve conter as mesmas parcelas consideradas nos cálculos (descontando canceladas/isentas quando conferir previsto/recebido/vencido);
   - situação **Vencidas** com o mês de referência: a contagem do mês deve bater com a base do card Vencidas e do numerador da Inadimplência;
   - situação **A vencer**: contagem/soma das pendentes com vencimento >= hoje devem bater com o KPI Em aberto (para o mesmo tipo);
   - pagamento retroativo: conferir que ele aparece no Recebido do mês do pagamento efetivo nas duas telas.
2. Conferir que o novo Select **Tipo de cobrança** e a opção **A vencer** existem em Cobranças e funcionam isoladamente.
3. Validar que uma chamada direta à action sem permissão/escola válida é rejeitada no servidor (teste de segurança).

### 8. Responsividade, acessibilidade e regressão

1. Abrir a aba Financeiro em 360 px, 768 px, 1366 px e 1920 px: sem rolagem horizontal da página; faixa de KPIs se reorganiza sem corte; gráfico, Visão global e cards operacionais legíveis.
2. No celular: pills com área de toque adequada, tooltips acessíveis por toque, cards empilhados preservando aluno/turma/tipo/valor/prazo.
3. Operar filtros, pills, tooltips, gráfico e botões "Ver todas" apenas por teclado, com foco visível e ordem coerente.
4. Alternar Light/Dark Mode: contraste adequado no gráfico (duas séries e legenda), cards e textos.
5. Regressão: conferir que as abas Visão Geral, Acadêmico e Alertas continuam funcionando, com a faixa de 4 KPIs intacta no desktop e mobile; Configuração do Dashboard continua salvando preferências das abas existentes.
6. Testar URL inválida `/?tab=financeiro` com Operador D: Dashboard abre em aba válida sem erro.
