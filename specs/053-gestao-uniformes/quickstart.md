# Quickstart: Gestão de Uniformes

**Feature**: `specs/053-gestao-uniformes`
**Date**: 2026-12-14

Guia de validação end-to-end. Não contém implementação; schema e regras estão em [data-model.md](./data-model.md) e os contratos em [contracts/](./contracts/).

## 1. Pré-requisitos

- Aplicar via SQL Editor (sem CLI Supabase), nesta ordem:
  1. `supabase-migrations/uniformes.sql`
  2. `supabase-migrations/patch_recursos_uniformes.sql`
- Em **Perfis e Permissões**, liberar para o perfil de teste o recurso **Entrega de Uniformes** (`gestao-academica.entrega-uniformes`) com as ações a testar:
  - **Operador completo**: visualizar, criar, editar, excluir.
  - **Operador somente registro**: visualizar, criar.
  - **Operador somente leitura**: visualizar.
- Escola com:
  - ano letivo **ativo** e, se possível, um ano letivo adicional (para testar isolamento anual);
  - ao menos uma turma ativa com alunos matriculados, incluindo um aluno com matrícula encerrada (transferido/desistente) e, se possível, um aluno com mais de uma matrícula na mesma turma;
  - pelo menos um aluno sem tamanho de uniforme cadastrado.
- Acesso de superadmin e de um usuário de escola para os testes de escopo.

## 2. Comandos de verificação

```bash
npx tsc --noEmit
npx eslint src/lib/uniformes.ts src/lib/actions/uniformes.ts src/lib/actions/people.ts src/components/uniformes src/components/usuarios/uniformes-aluno-fields.tsx src/lib/navegacao.tsx src/lib/tab-routes.tsx
npx next build
npx next dev -p 3001
```

**Esperado**: `tsc` sem erros; eslint sem novos achados além dos pré-existentes do projeto; build verde; aplicação em `http://localhost:3001`.

## 3. Verificação de banco (SQL)

```sql
-- Colunas novas em people
select column_name, data_type, is_nullable
from information_schema.columns
where table_name = 'people'
  and column_name in ('uniforme_camisa', 'uniforme_calca');

-- Tabela de entregas e constraints
select column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_name = 'academico_uniformes_entregas'
order by ordinal_position;

-- Recurso de permissão
select codigo, nome, modulo from recursos
where codigo = 'gestao-academica.entrega-uniformes';
```

**Esperado**: 2 colunas `TEXT` nullable em `people`; tabela `academico_uniformes_entregas` completa com checks/índices/trigger; 1 linha do recurso com módulo `Gestão Acadêmica`.

## 4. Cenários

### 4.1 Aba Uniformes — visibilidade, posição e opções

1. Abrir **Gestão de Usuários > Usuários** e criar/editar um usuário sem o tipo Aluno.
2. Confirmar que a aba **Uniformes** não aparece.
3. Marcar o tipo **Aluno**.
4. Conferir a ordem das abas: **Identificação → Condições de Saúde → Endereço → Uniformes**.
5. Abrir a aba Uniformes e conferir os grupos **Camisa** e **Calça** com as opções exatas:
   - Camisa: 2, 4, 6, 7, 10, 12, 14, PP, P, M, G, GG, EXG, 3G.
   - Calça: 2, 4, 6, 8, 10, 12, 14, 16, 34, 36, 38, 40, 42, 44, 46, 48.
6. Selecionar uma opção em cada grupo e depois trocar por outra; confirmar que apenas a nova fica selecionada.
7. Clicar novamente na opção ativa de um grupo; confirmar que o grupo fica sem seleção.
8. Desmarcar o tipo Aluno; confirmar que a aba some e que o formulário volta para Identificação se ela estava aberta.

**Esperado**: aba condicional ao tipo Aluno, na posição pedida, com as duas listas exatas e seleção única; desmarcar o tipo oculta a aba.

### 4.2 Aba Uniformes — persistência, auditoria e não exportação

1. Selecionar Camisa `M` e Calça `40`, salvar o cadastro e reabrir o aluno.
2. Conferir os dois tamanhos selecionados.
3. Desmarcar os dois tamanhos, salvar e reabrir; confirmar os campos vazios.
4. Selecionar novamente e salvar.
5. Consultar a auditoria do aluno:
   ```sql
   select modulo, entidade, acao, registro_nome, alteracoes, created_at
   from auditoria
   where entidade = 'people'
     and registro_nome ilike '%<NOME DO ALUNO>%'
   order by created_at desc
   limit 10;
   ```
   Conferir `alteracoes` com `uniforme_camisa` e `uniforme_calca` (anterior/novo), profissional e data/hora.
6. Gerar/baixar o Censo/exportação antes e depois de preencher os tamanhos e comparar o conteúdo (nenhum campo ou valor de uniforme deve aparecer).

**Esperado**: tamanhos persistem; cada mudança aparece na auditoria com valor anterior e novo; nenhuma saída do Censo é alterada pelos tamanhos.

### 4.3 Navegação, permissões e filtros

1. Entrar como superadmin e abrir **Gestão Acadêmica > Entrega de Uniformes**.
2. Confirmar o item no submenu, a aba aberta e o campo **Unidade Escolar** visível.
3. Confirmar que o **Ano Letivo** vem pré-selecionado com o ano ativo.
4. Confirmar que o card de alunos **não** exibe lista antes de escolher a Turma.
5. Escolher uma turma e confirmar a lista de alunos.
6. Testar o filtro **Aluno**: digitar parte do nome e escolher na lista; confirmar que só aparecem alunos da turma; selecionar um aluno e confirmar que só o item dele é exibido; limpar o filtro e confirmar que todos voltam.
7. Trocar a turma com um aluno selecionado; confirmar que o filtro Aluno é limpo (se o aluno não pertence à nova turma).
8. Trocar o ano letivo; confirmar que turma e aluno são limpos e a lista some até escolher nova turma.
9. Sair e entrar como usuário de escola com o recurso liberado: confirmar que **Unidade Escolar** não aparece e que as turmas são da própria escola.
10. Superadmin sem unidade selecionada (ex.: mais de uma escola e nada escolhido): confirmar o estado "Selecione a unidade escolar" e nenhuma consulta de turma/aluno.
11. Remover o recurso de visualização do perfil e recarregar: confirmar "Sem permissão".

**Esperado**: filtros com as regras acima; escopo de escola respeitado; nenhuma lista sem ano + turma.

### 4.4 Sanfona, totais e registro de entrega

1. Com ano e turma preenchidos, confirmar todos os itens recolhidos e cada um exibindo nome do aluno + totais `Camisa` e `Calça` (zero quando sem entregas).
2. Expandir um aluno; confirmar que o grupo Camisa exibe Tamanho + Quantidade, o grupo Calça exibe Tamanho + Quantidade, a seção "Histórico de entregas" e o botão "Registrar entrega" ao final.
3. Expandir outro aluno; confirmar que o primeiro recolhe (apenas um expandido).
4. Em um aluno com Camisa `M` e Calça `40` cadastrados, confirmar que os tamanhos vêm pré-preenchidos.
5. Em um aluno sem tamanhos cadastrados, confirmar os tamanhos vazios.
6. Sem preencher nada, clicar em "Registrar entrega": confirmar bloqueio com "Informe ao menos uma peça em Camisa ou Calça.".
7. Preencher quantidade de Camisa `> 0` sem tamanho e tentar registrar: confirmar bloqueio com "Selecione o tamanho de Camisa." (idem Calça).
8. Preencher Camisa quantidade `2`, Calça quantidade `1`, tamanhos válidos e registrar.
9. Conferir:
   - toast "Entrega registrada com sucesso.";
   - quantidades zeradas e tamanhos voltando ao padrão atual;
   - total do aluno atualizado no item recolhido (Camisa +2, Calça +1);
   - novo registro no histórico com data, hora, profissional, quantidades e tamanhos;
   - registro de auditoria em `auditoria` (módulo `Uniformes`, entidade `academico_uniformes_entregas`, ação `criar`).
10. Registrar uma segunda entrega (ex.: só Camisa quantidade `1`); confirmar que o total soma (+3 Camisa, +1 Calça) e o histórico lista os dois registros, sem sobrescrever o primeiro.
11. Em um aluno sem tamanho padrão, selecionar tamanhos nos grupos com quantidade, registrar e depois abrir o cadastro do aluno: confirmar que os tamanhos escolhidos ficaram salvos na aba Uniformes e são pré-preenchidos na próxima entrega.
12. Alterar uma pill de tamanho no formulário de entrega **sem registrar**; reabrir o cadastro do aluno e confirmar que o novo tamanho foi salvo automaticamente e consta na auditoria (evento de `people` no módulo `Uniformes`).
13. Consultar:
    ```sql
    select entidade, acao, dados_anteriores, dados_novos, alteracoes, pessoa_id, created_at
    from auditoria
    where modulo = 'Uniformes'
    order by created_at desc
    limit 10;
    ```
    Conferir profissional, data/hora e valores nos snapshots.

**Esperado**: todas as validações e a soma acumulada funcionam; cada registro é linha nova; tamanhos padrão são atualizados automaticamente.

### 4.5 Histórico e isolamento por ano letivo

1. Expandir o aluno e abrir "Histórico de entregas"; conferir ordem do mais recente para o mais antigo e os dados de cada registro.
2. Confirmar aluno sem entregas: histórico exibe "Nenhuma entrega registrada neste ano letivo.".
3. Com entregas no ano ativo, trocar o filtro para outro ano letivo e escolher a turma novamente.
4. Confirmar totais zerados e histórico vazio no outro ano (se não houver entregas nele).
5. Voltar ao ano original e confirmar totais e histórico preservados.

**Esperado**: registros isolados por ano letivo; tamanho padrão do aluno permanece o mesmo entre anos.

### 4.6 Edição e exclusão com e sem permissão

1. Com o operador completo (visualizar/criar/editar/excluir), expandir o histórico de um aluno com entregas e conferir as ações **Editar** e **Excluir** em cada registro.
2. Editar um registro alterando quantidades e/ou tamanhos e salvar:
   - confirmar toast "Entrega atualizada com sucesso.";
   - total recalculado;
   - registro atualizado no histórico; os demais registros inalterados;
   - se o tamanho mudou, cadastro do aluno atualizado e auditado;
   - auditoria `editar` com `alteracoes` mostrando anterior/novo, profissional que editou e data/hora.
3. Tentar salvar edição com as duas quantidades zero ou grupo positivo sem tamanho: confirmar bloqueio com as mesmas mensagens do registro.
4. Excluir um registro: confirmar diálogo com aluno, data/hora e peças; cancelar e conferir que nada mudou; repetir e confirmar a exclusão:
   - toast "Entrega excluída com sucesso.";
   - total recalculado;
   - demais registros preservados;
   - auditoria `excluir` com os valores anteriores, profissional e data/hora;
   - tamanho padrão do aluno **não** é revertido.
5. Entrar com o operador somente registro (visualizar/criar): confirmar que **Editar** e **Excluir** não aparecem no histórico e que o botão "Registrar entrega" aparece.
6. Entrar com o operador somente leitura: confirmar que nenhuma ação de escrita aparece.
7. Tentar chamar diretamente as actions de editar/excluir sem permissão (via console/rede): confirmar `Acesso negado: permissão insuficiente` e nenhum dado alterado.

**Esperado**: ações condicionadas às permissões, validação consistente, totais recalculados e auditoria completa.

### 4.7 Escopo de escola (defesa em profundidade)

1. Com usuário de escola A, tentar chamar as actions com `schoolId` da escola B.
2. Repetir passando `turmaId`/`alunoId`/`entregaId` de outra escola com o `schoolId` correto.

**Esperado**: `Acesso negado: escola não permitida`, `Turma não encontrada`, `Aluno não encontrado nesta turma` ou `Entrega não encontrada`; nenhum dado é retornado/alterado.

### 4.8 Responsividade e acessibilidade

1. Abrir a aba Uniformes e a tela Entrega de Uniformes em 320 px, 375 px, 768 px, 1024 px, 1366 px e 1440 px.
2. Percorrer filtros, combobox, sanfona, formulário, histórico, edição e exclusão.
3. Testar teclado (Tab/Shift+Tab/Enter/Espaço/Escape) e leitor de tela/inspeção de atributos (`aria-pressed`, `aria-expanded`, `aria-controls`).

**Esperado**:

- nenhuma rolagem horizontal em nenhuma largura;
- todas as pills de tamanho alcançáveis por quebra de linha;
- histórico em cartões/linhas empilháveis no celular, com ações acessíveis;
- nome do aluno e totais de Camisa/Calça visíveis no item recolhido, inclusive no celular;
- áreas de toque ≥ 44 px no celular; foco visível; estados selecionado/expandido comunicados;
- textos essenciais não truncados a ponto de esconder informação.

### 4.9 Regressões

1. Salvar um aluno sem preencher uniformes e um usuário não-aluno (profissional/responsável): cadastro salva normalmente; abas e fluxos existentes inalterados.
2. Abrir **Gestão Acadêmica** e demais abas; confirmar que a nova aba "Entrega de Uniformes" abre/fecha dentro das regras de abas existentes (limite de abas, keep-alive, fechar aba).
3. Confirmar que o item **Entrega de Uniformes** só aparece no sidebar para perfis com o recurso (ou superadmin).
4. Confirmar que nenhuma permissão de outros recursos foi alterada pela migration.

**Esperado**: nenhuma regressão nos fluxos existentes.

## 5. Consultas de apoio

### 5.1 Tamanhos padrão dos alunos

```sql
select id, nome_completo, uniforme_camisa, uniforme_calca
from people
where school_id = '<SCHOOL_ID>'
  and perfil @> ARRAY['aluno']
order by nome_completo
limit 20;
```

### 5.2 Totais por aluno/ano (deve bater com a tela)

```sql
select
  p.nome_completo,
  coalesce(sum(e.camisa_quantidade), 0) as camisa_total,
  coalesce(sum(e.calca_quantidade), 0) as calca_total
from people p
left join academico_uniformes_entregas e
  on e.aluno_id = p.id
 and e.school_id = '<SCHOOL_ID>'
 and e.ano_letivo_id = '<ANO_LETIVO_ID>'
where p.id in (
  select distinct aluno_id
  from academico_matriculas
  where turma_id = '<TURMA_ID>'
    and ano_letivo_id = '<ANO_LETIVO_ID>'
)
group by p.id, p.nome_completo
order by p.nome_completo;
```

### 5.3 Histórico de um aluno/ano

```sql
select e.created_at, e.camisa_tamanho, e.camisa_quantidade,
       e.calca_tamanho, e.calca_quantidade,
       p.nome_completo as registrado_por
from academico_uniformes_entregas e
left join people p on p.id = e.registrado_por
where e.school_id = '<SCHOOL_ID>'
  and e.ano_letivo_id = '<ANO_LETIVO_ID>'
  and e.aluno_id = '<ALUNO_ID>'
order by e.created_at desc, e.id desc;
```

### 5.4 Auditoria do módulo

```sql
select created_at, modulo, entidade, acao, registro_nome,
       pessoa_id, alteracoes, dados_anteriores, dados_novos
from auditoria
where modulo = 'Uniformes'
order by created_at desc
limit 20;
```
