# Quickstart: Dashboard — Aba Fixa, Cabeçalho Enxuto e Personalização por Profissional

**Feature**: `specs/049-dashboard-personalizacao/spec.md`

**Date**: 2026-12-09

Este roteiro valida a feature de ponta a ponta após a implementação. Ele não substitui os gates automáticos (`tsc`, `next build`, `eslint`).

---

## 1. Pré-requisitos

1. Aplicar a migration no SQL Editor do Supabase:

   ```text
   supabase-migrations/dashboard_personalizacao.sql
   ```

   Ela cria:
   - tabela `dashboard_preferencias`;
   - funções `dashboard_kpis`, `dashboard_alunos_por_etapa`, `dashboard_aniversariantes`, `dashboard_ocupacao_por_turma`.

2. Ter uma escola com:
   - ano letivo `status = 'ativo'`;
   - turmas ativas, com capacidade e turno;
   - matrículas ativas (curriculares e, se possível, AEE/complementar);
   - profissionais vinculados a turmas;
   - alunos com data de nascimento no mês corrente;
   - frequência lançada em turmas `por_dia` e `por_aula` (Métodos de Avaliação).
3. Ter dois perfis para testar permissões:
   - perfil completo (todos os recursos);
   - perfil parcial (sem `gestao-pedagogica.diario-classe` e sem `gestao-academica.matriculas`, por exemplo).
4. Rodar o app:

   ```bash
   npx next dev -p 3001
   ```

   Acessar `http://localhost:3001` e autenticar.

---

## 2. Gates automáticos

Executar na raiz:

```bash
npx tsc --noEmit
npx next build
npx eslint src/components/dashboard src/lib/actions/dashboard.ts src/lib/dashboard-config.ts src/components/tabs
```

**Esperado**:
- `tsc` sem erros;
- `next build` verde;
- `eslint` sem novos achados em relação à linha de base (o repo já tem achados pré-existentes de `any` e `set-state-in-effect`).

---

## 3. Cenário A — Dashboard fixo e limite de abas

1. Fazer login.
2. Confirmar que o Dashboard abre automaticamente e está ativo.
3. Observar a barra de abas: o Dashboard **não** tem botão X.
4. Abrir 6 módulos diferentes (ex.: Turmas, Matrículas, Diário, Plano de Ensino, Documentos, Faturamento).
5. Tentar abrir um 7º módulo.
   - **Esperado**: toast de limite; nenhuma aba nova é criada.
6. Fechar uma aba de trabalho e abrir outro módulo.
   - **Esperado**: abre normalmente.
7. Fechar todas as abas de trabalho.
   - **Esperado**: o Dashboard permanece aberto e ativo.
8. Clicar no item Dashboard no menu.
   - **Esperado**: foca a aba existente, sem duplicar.

**Evidência**: captura da barra com 7 abas (6 + Dashboard) e do toast do 7º módulo.

---

## 4. Cenário B — Cabeçalho

1. Abrir o Dashboard.
2. Verificar:
   - não há bloco arredondado, fundo lilás, sombra ou subcards;
   - o cabeçalho está sobre o fundo da página, com uma linha divisória inferior;
   - data atual, saudação com o nome do profissional (não o prefixo do e-mail), nome da escola e ano letivo;
   - o nome da escola tem mais destaque que o ano letivo;
   - o botão "Configuração do Dashboard" está ao lado;
   - não existem os atalhos "Nova Matrícula", "Diário de Classe", "Plano de Ensino" e "Painel do Aluno".
3. Com superadmin, conferir o `Select` de Unidade Escolar; trocar de escola e ver os dados mudarem.
4. Com profissional de escola única, conferir que o `Select` não aparece.
5. Em uma escola sem ano letivo ativo, conferir o aviso de ausência de ano letivo.

**Evidência**: capturas em desktop (1366×768) e mobile (360 px).

---

## 5. Cenário C — Modal de configuração

1. Clicar em "Configuração do Dashboard".
2. Conferir que o modal tem uma aba para cada aba do Dashboard: Visão Geral, Acadêmico, Alertas.
3. Em Visão Geral, desativar o KPI "Docentes".
4. Ir para Acadêmico e desativar "Alunos por Turno".
5. Voltar para Visão Geral.
   - **Esperado**: "Docentes" continua inativo (pendência preservada).
6. Clicar em **Salvar**.
   - **Esperado**: toast de sucesso; o Dashboard oculta Docentes e Alunos por Turno.
7. Recarregar a página ou sair/entrar.
   - **Esperado**: a configuração permanece.
8. Abrir o modal, reativar os dois itens e clicar em **Cancelar**.
   - **Esperado**: o Dashboard continua como estava; nada muda.
9. Com o perfil parcial, abrir o modal.
   - **Esperado**: itens sem permissão aparecem bloqueados, com `Lock` e tooltip "Requer acesso a ..."; não é possível alternar.
10. Tentar ativar uma visualização bloqueada.
    - **Esperado**: não muda; ela nunca aparece no Dashboard.
11. Entrar com outro profissional.
    - **Esperado**: a configuração do primeiro não afeta o segundo.

**Evidência**: capturas do modal em cada aba, do estado bloqueado e do Dashboard após salvar.

---

## 6. Cenário D — Visão Geral

1. Abrir a aba Visão Geral.
2. Conferir:
   - não existem os cards "Frequência Média da Escola" nem "Turmas com mais faltas";
   - os 4 KPIs formam um único bloco branco com linhas finas;
   - a ordem é Alunos, Matrículas Ativas, Docentes, Turmas Ativas;
   - cada KPI tem ícone de informação; o tooltip abre por hover, foco de teclado e toque.
3. Validar os números (ver §10):
   - Alunos = pessoas distintas com matrícula ativa no ano;
   - Matrículas Ativas = total de matrículas ativas;
   - Docentes = profissionais distintos com vínculo ativo em turma ativa;
   - Turmas Ativas = turmas ativas no ano.
4. Com mais de 5 aniversariantes no mês:
   - o card mostra 5, em ordem de dia;
   - "Ver todos" abre o modal com a lista completa;
   - busca por nome filtra;
   - ordenação por dia (asc/desc) reordena.
5. Sem aniversariantes: conferir o estado vazio.
6. No gráfico Ocupação por Turma:
   - não existe legenda "taxa";
   - a legenda de faixas tem espaçamento da base do card;
   - o ícone de informação explica matrículas ÷ capacidade.
7. Desativar um KPI no modal e conferir que a faixa se ajusta sem quebrar o layout.

**Evidência**: capturas da faixa, tooltips, modal de aniversariantes e gráfico de ocupação.

---

## 7. Cenário E — Acadêmico

1. Abrir a aba Acadêmico.
2. Conferir que todas as barras usam a cor primária, sem degradê.
3. Passar o mouse/focar o ícone de informação de cada gráfico:
   - o tooltip explica o que o gráfico mostra, o período e o que entra na contagem.
4. Validar "Alunos por Etapa":
   - abrir o Supabase SQL Editor e rodar:

     ```sql
     SELECT COUNT(*) AS total_curricular
     FROM academico_matriculas
     WHERE school_id = '<ESCOLA>'
       AND ano_letivo_id = '<ANO>'
       AND ativo = TRUE
       AND situacao = 'Ativo'
       AND etapa_ensino_id IS NOT NULL;

     SELECT SUM(quantidade) AS total_grafico
     FROM dashboard_alunos_por_etapa('<ESCOLA>', '<ANO>');
     ```

   - **Esperado**: `total_curricular = total_grafico`.
5. Conferir o caso relatado: 1º ano e 3º ano devem exibir a quantidade real de matrículas, não 1.
6. Conferir o tooltip: explica que o KPI Matrículas Ativas inclui AEE/Atividades Complementares sem etapa, por isso a soma pode ser menor.
7. Reduzir a janela para 360 px:
   - sem rolagem horizontal;
   - rótulos longos truncados com tooltip.

**Evidência**: capturas dos 5 gráficos e do comparativo SQL.

---

## 8. Cenário F — Aba Frequência removida

1. Abrir o Dashboard.
2. Conferir que a aba Frequência não existe.
3. Abrir o modal de configuração e conferir que também não existe.
4. Acessar uma URL antiga com `?tab=frequencia` (se aplicável).
   - **Esperado**: o Dashboard abre na primeira aba válida, sem erro.
5. Conferir que nenhum indicador de frequência aparece na Visão Geral.

**Evidência**: captura das abas do Dashboard e do modal.

---

## 9. Cenário G — Risco de Evasão com Aula Dada

1. Selecionar uma escola com turmas dos dois critérios (`por_dia` e `por_aula`).
2. Garantir que há alunos com faltas acima de 25% em cada critério.
3. Abrir a aba Alertas.
   - **Esperado**: as turmas dos dois critérios aparecem, com totais e percentual médio de faltas.
4. Conferir uma turma `por_aula` que antes não aparecia.
5. Conferir que registros de horários inativos (órfãos) não entram:
   - comparar com a frequência exibida no Diário de Classe.
6. Em uma turma sem lançamentos, conferir que ela não é classificada como risco.
7. Conferir que a lista "Turmas sem Professor" continua funcionando no ano ativo.

**Evidência**: capturas das turmas `por_dia` e `por_aula` no alerta e do Diário correspondente.

---

## 10. Validação dos números (SQL)

Substituir `<ESCOLA>` e `<ANO>` pelos IDs reais.

### 10.1 KPIs

```sql
SELECT * FROM dashboard_kpis('<ESCOLA>', '<ANO>');
```

Conferir:
- `alunos` = pessoas distintas com matrícula ativa (inclui AEE/complementar);
- `matriculas` = total de matrículas ativas;
- `docentes` = profissionais distintos com vínculo ativo em turma ativa;
- `turmas` = turmas ativas no ano.

### 10.2 Alunos por etapa

```sql
SELECT * FROM dashboard_alunos_por_etapa('<ESCOLA>', '<ANO>');
```

A soma deve coincidir com o total de matrículas curriculares ativas.

### 10.3 Aniversariantes

```sql
SELECT * FROM dashboard_aniversariantes('<ESCOLA>', '<ANO>', EXTRACT(MONTH FROM CURRENT_DATE)::INT);
```

Conferir que não há aluno duplicado e que a turma exibida é a curricular quando houver mais de uma matrícula.

### 10.4 Ocupação

```sql
SELECT * FROM dashboard_ocupacao_por_turma('<ESCOLA>', '<ANO>');
```

Conferir que `matriculas` por turma bate com a listagem de Alunos Matriculados e que capacidade 0 não gera divisão inválida.

---

## 11. Cenário H — Responsividade e acessibilidade

Validar em 360 px, 768 px, 1366 px e 1920 px:

1. Nenhuma rolagem horizontal da página.
2. Faixa de KPIs em 2×2 no mobile e 4 colunas no desktop.
3. Cabeçalho empilhado no mobile, com botão de configuração acessível.
4. Modais operáveis no mobile, com abas roláveis.
5. Tooltips acessíveis por teclado (Tab + Enter/Espaço) e toque.
6. Pills Ativo/Inativo comunicam estado por texto + preenchimento.
7. Ordem de foco reflete a ordem visual.
8. Áreas de toque dos ícones/pills/botões ≥ 44 px quando aplicável.

**Evidência**: capturas em cada breakpoint e teste de teclado.

---

## 12. Critérios de aceite finais

- [ ] Dashboard fixo, não fecha e não conta no limite de abas.
- [ ] Limite total de 7 abas (6 de trabalho + Dashboard).
- [ ] Cabeçalho sem bloco arredondado, com linha divisória inferior.
- [ ] Botão "Configuração do Dashboard" abre o modal por abas.
- [ ] Abas do modal geradas da mesma lista do Dashboard.
- [ ] Alterações salvas juntas; Cancelar descarta tudo.
- [ ] Configuração individual por profissional.
- [ ] Permissão do perfil prevalece; item bloqueado com tooltip.
- [ ] Visão Geral sem os cards de frequência.
- [ ] KPIs em faixa única, com tooltips.
- [ ] Aniversariantes limitados a 5, com modal completo.
- [ ] Ocupação por Turma sem legenda "taxa", com espaçamento e tooltip.
- [ ] Barras da aba Acadêmico com cor única.
- [ ] Todos os gráficos com tooltip explicativo.
- [ ] Alunos por Etapa bate com as matrículas curriculares ativas.
- [ ] Aba Frequência removida.
- [ ] Risco de Evasão considera turmas de Aula Dada.
- [ ] Layout responsivo, sem rolagem horizontal.
