# Quickstart: Acompanhamento de Frequências

**Feature**: `specs/052-acompanhamento-frequencias`
**Date**: 2026-12-10

Guia de validação end-to-end. Não contém implementação; os detalhes de cálculo estão em [data-model.md](./data-model.md) e os contratos em [contracts/](./contracts/).

## 1. Pré-requisitos

- Migration `supabase-migrations/patch_recurso_acompanhamento_frequencias.sql` aplicada via SQL Editor.
- Recurso `gestao-academica.acompanhamento-frequencias` liberado em **Perfis e Permissões** para o perfil de teste (visualizar).
- Escola com:
  - ano letivo ativo com `data_inicio` e `data_termino`;
  - ao menos uma turma `por_aula` com quadro de aulas ativo e disciplinas;
  - ao menos uma turma `por_dia`;
  - alunos matriculados, incluindo um com `data_saida` no meio do ano;
  - frequência lançada em pelo menos duas disciplinas e dois meses.
- Dados de referência (para o exemplo da spec): aluno com 20 aulas lançadas em Matemática — 15 `P`, 2 `FJ` abonadas, 2 `FJ` não abonadas e 1 `F`.

## 2. Comandos de verificação

```bash
npx tsc --noEmit
npx eslint src/lib/actions/acompanhamento-frequencias.ts src/lib/acompanhamento-frequencia.ts src/lib/frequencia-calculo.ts src/lib/actions/diario-classe.ts src/components/acompanhamento-frequencias
npx next build
npx next dev -p 3001
```

**Esperado**: `tsc` sem erros; eslint sem novos achados além dos pré-existentes; build verde; aplicação em `http://localhost:3001`.

## 3. Verificação do recurso (SQL)

```sql
select codigo, nome, modulo
from recursos
where codigo = 'gestao-academica.acompanhamento-frequencias';
```

**Esperado**: 1 linha com módulo `Gestão Acadêmica`.

## 4. Cenários

### 4.1 Navegação e permissões

1. Entrar como superadmin.
2. Abrir **Gestão Acadêmica > Acompanhamento de Frequências**.
3. Confirmar o item no submenu e a aba aberta.
4. Confirmar o campo **Unidade Escolar** visível.
5. Sair e entrar como usuário de escola com o recurso liberado.
6. Confirmar que o campo Unidade Escolar **não** aparece e as turmas são da própria escola.
7. Remover a permissão de visualização do perfil e recarregar.

**Esperado**: superadmin escolhe a unidade; usuário de escola vê apenas a própria unidade; sem permissão a tela exibe "Sem permissão" e as actions retornam acesso negado.

### 4.2 Filtros e estado inicial

1. Abrir a tela com ano ativo existente.
2. Confirmar o ano letivo pré-selecionado.
3. Confirmar que nenhum dado é exibido antes de escolher a turma.
4. Escolher a turma.
5. Confirmar que a visão da turma aparece.

**Esperado**: ano pré-selecionado; sem turma não há consulta; com turma a tabela da turma é exibida.

### 4.3 Visão individual — Aula Dada

1. Selecionar a turma `por_aula`.
2. Selecionar o aluno do exemplo (20 aulas em Matemática).
3. Conferir o Resumo.
4. Conferir a linha Matemática e a linha de total.
5. Conferir o bloco Por mês.
6. Escolher o mês com lançamentos no filtro Período do subcard Por disciplina (título visível); a tabela deve exibir carregamento antes dos novos dados.
7. Voltar para "Ano inteiro".
8. Acionar o botão "Voltar" no cabeçalho do card e conferir o retorno à listagem da turma.

**Esperado**:

| Informação | Valor |
|------------|-------|
| Aulas lançadas | 20 |
| Presenças | 17 (15 `P` + 2 `FJ` abonadas) |
| Faltas | 3 (1 `F` + 2 `FJ` não abonadas) |
| % de frequência | 85% |

- O Resumo exibe apenas Aulas lançadas, Presenças e Faltas; o KPI de faltas justificadas não aparece (as FJ abonadas estão em Presenças e as não abonadas em Faltas).
- As tabelas não exibem coluna de faltas justificadas.
- A linha de total do bloco Por disciplina é idêntica ao Resumo com "Ano inteiro"; o % do total fica vermelho quando abaixo da frequência mínima.
- Com um mês selecionado, o bloco Por disciplina mostra carregamento e depois apenas o mês; o total do bloco muda; o Resumo e o bloco Por mês permanecem iguais.
- O bloco Por mês exibe linha de total com a soma de lançamentos, presenças e faltas e percentual = presenças ÷ lançamentos do total (não a média das % mensais); o total coincide com o Resumo e o % fica vermelho quando abaixo da mínima.
- Disciplina ou mês abaixo da frequência mínima do método exibe ícone de atenção vermelho, faltas em vermelho e percentual em vermelho.

### 4.4 "Sem registros"

1. Selecionar uma disciplina sem lançamentos no mês escolhido.
2. Selecionar um mês sem lançamentos.
3. Selecionar um aluno sem lançamentos.

**Esperado**: a disciplina mostra "Sem registros" (nunca 0%); o mês mostra "Sem registros"; o aluno mostra "Sem registros" no Resumo/blocos/tabela, sem quebrar a soma dos demais.

### 4.5 Visão da turma

1. Limpar o filtro Aluno.
2. Conferir a tabela única (nome, % total, faltas) e o filtro "Período" com título no cabeçalho do card.
3. Conferir a paginação (10/página) e o contador.
4. Clicar no nome de um aluno.
5. Acionar "Voltar" no cabeçalho do card.
6. Limpar o filtro Aluno.
7. Trocar o período e conferir o carregamento no lugar das linhas.

**Esperado**: tabela única, sem blocos Por disciplina/Por mês e sem badges; colunas apenas Aluno, % total e Faltas; clique abre a visão individual e preenche o filtro Aluno; "Voltar" e limpar retornam à turma preservando ano/turma/período; aluno sem lançamentos aparece com "Sem registros"; aluno abaixo da frequência mínima exibe ícone de atenção vermelho e % total em vermelho; durante a troca de período a tabela exibe carregamento; navegação por teclado (Enter/Espaço) funciona.

### 4.6 Turma de Dia Letivo

1. Selecionar a turma `por_dia`.
2. Selecionar um aluno.
3. Conferir os blocos.
4. Conferir o bloco Por mês (coluna "Dias lançados").

**Esperado**: Resumo + Por mês, sem bloco Por disciplina e sem filtro Período na visão individual; meses sem lançamentos com "Sem registros"; percentual calculado apenas com dias lançados; meses abaixo da frequência mínima com ícone vermelho, faltas e % em vermelho.

### 4.7 Paridade com Diário e Dashboard

1. Abrir o Diário de Classe da mesma turma e o mesmo aluno (aba Aluno).
2. Comparar o percentual com o Resumo do Acompanhamento.
3. Abrir o Dashboard (aba Alertas, Risco de Evasão) e comparar a frequência do aluno/turma.
4. Repetir com um aluno que tenha falta justificada abonada e não abonada.
5. Repetir com um aluno transferido no meio do ano.

**Esperado**: percentuais idênticos para o mesmo aluno/recorte; FJ abonada conta presença em todas as telas; FJ não abonada conta falta; aluno transferido considerado somente na janela ativa.

### 4.8 Horário inativo e registros órfãos

1. Escolher uma turma `por_aula` com registro vinculado a horário inativo (se existir).
2. Comparar o total do Acompanhamento com a contagem bruta da tabela.

**Esperado**: o registro do horário inativo não entra no cálculo; o total coincide com o Boletim/Dashboard.

### 4.9 Turma sem registros

1. Selecionar uma turma sem nenhum lançamento no ano.
2. Conferir a mensagem.

**Esperado**: "Ainda não há registros de frequência para esta turma neste ano letivo." — sem tabelas com 0%.

### 4.10 Turma sem alunos

1. Selecionar uma turma sem matrículas no ano.

**Esperado**: estado vazio "A turma não possui alunos", sem ações de lançamento.

### 4.11 Superadmin sem unidade

1. Entrar como superadmin sem selecionar unidade.
2. Conferir o estado.

**Esperado**: orientação "Selecione a unidade escolar"; nenhuma turma de outra escola é consultada.

### 4.12 Escopo de escola (defesa em profundidade)

1. Com um usuário de escola A, tentar chamar a action com `schoolId` da escola B (via console/rede).
2. Repetir com `turmaId` de outra escola.

**Esperado**: `Acesso negado: escola não permitida` / `Turma não encontrada`; nenhum dado é retornado.

### 4.13 Sem auditoria

1. Contar registros de `auditoria` antes de abrir a tela.
2. Navegar, trocar filtros, mudar mês, abrir aluno e voltar.
3. Contar novamente.

**Esperado**: nenhum registro novo de auditoria.

### 4.14 Responsividade

1. Abrir em 320 px, 375 px, 768 px, 1024 px, 1366 px e 1440 px.
2. Testar tabela da turma, blocos, filtros, paginação e abertura do aluno.
3. Testar teclado (Tab/Enter/Espaço) e zoom 200%.

**Esperado**: nenhuma rolagem horizontal; cartões em `<md`; áreas de toque ≥ 44 px; foco visível; textos não truncados de forma que escondam informação essencial.

## 5. Consultas de apoio

### 5.1 Totais por aluno (`por_aula`, horários ativos e janela)

```sql
with horarios as (
  select h.id
  from quadro_aulas q
  join quadro_aulas_horarios h on h.quadro_aula_id = q.id
  where q.turma_id = :turma_id and q.ativo = true and h.ativo = true
  union
  select eh.id
  from quadro_aulas q
  join quadro_aulas_datas_extras de on de.quadro_aula_id = q.id
  join quadro_aulas_extras_horarios eh on eh.data_extra_id = de.id
  where q.turma_id = :turma_id and q.ativo = true and eh.ativo = true
)
select
  f.aluno_id,
  count(*) as lancamentos,
  count(*) filter (where f.status = 'P' or (f.status = 'FJ' and f.justificativa_abonada is true)) as presencas,
  count(*) filter (where f.status = 'F' or (f.status = 'FJ' and f.justificativa_abonada is not true)) as faltas,
  count(*) filter (where f.status = 'FJ') as faltas_justificadas
from academico_frequencias_aula f
join horarios h on h.id = f.horario_id
join academico_matriculas m
  on m.turma_id = f.turma_id and m.aluno_id = f.aluno_id
where f.turma_id = :turma_id
  and f.data_aula between :ano_inicio and :ano_fim
  and f.data_aula >= m.data_matricula
  and (m.data_saida is null or f.data_aula <= m.data_saida)
  and f.status is not null
group by f.aluno_id;
```

### 5.2 Totais por aluno (`por_dia` e janela)

```sql
select
  f.aluno_id,
  count(*) as lancamentos,
  count(*) filter (where f.status = 'P' or (f.status = 'FJ' and f.justificativa_abonada is true)) as presencas,
  count(*) filter (where f.status = 'F' or (f.status = 'FJ' and f.justificativa_abonada is not true)) as faltas,
  count(*) filter (where f.status = 'FJ') as faltas_justificadas
from academico_frequencias_dia f
join academico_matriculas m
  on m.turma_id = f.turma_id and m.aluno_id = f.aluno_id
where f.turma_id = :turma_id
  and f.dia_letivo between :ano_inicio and :ano_fim
  and f.dia_letivo >= m.data_matricula
  and (m.data_saida is null or f.dia_letivo <= m.data_saida)
  and f.status is not null
group by f.aluno_id;
```

> O percentual esperado é `round(presencas::numeric / nullif(lancamentos, 0) * 100)`; `lancamentos = 0` → "Sem registros".

## 6. Mapa dos critérios de aceite

| Critério | Cenário |
|----------|---------|
| Percentual do aluno = Diário (aba Aluno) | 4.7 |
| FJ abonada conta presença | 4.3, 4.7 |
| FJ sem abono conta falta | 4.3, 4.7 |
| Percentual por disciplina usa só lançados | 4.3, 5.1 |
| Total por disciplina coincide com o Resumo | 4.3 (Ano inteiro) |
| Filtro Mês altera o Bloco 2 | 4.3 |
| Bloco 3 lista todos os meses com "Sem registros" | 4.4, 4.6 |
| Disciplina sem lançamentos = "Sem registros" | 4.4 |
| Transferido/desistente só na janela ativa | 4.7 |
| Dia Letivo mostra Resumo + Por mês | 4.6 |
| Superadmin escolhe unidade; demais só a própria | 4.1, 4.11, 4.12 |
| Percentuais = Dashboard | 4.7 |
| Responsivo sem rolagem horizontal | 4.14 |
| Consultas não geram auditoria | 4.13 |

## 7. Checklist de encerramento

- [ ] Migration aplicada e recurso visível em Perfis e Permissões.
- [ ] `tsc --noEmit` limpo.
- [ ] `next build` verde.
- [ ] Cenários 4.1–4.14 executados.
- [ ] Paridade Diário × Acompanhamento × Dashboard comprovada.
- [ ] Nenhuma alteração de dados de frequência ou auditoria.
- [ ] Nenhuma rolagem horizontal em 320–1440 px.
