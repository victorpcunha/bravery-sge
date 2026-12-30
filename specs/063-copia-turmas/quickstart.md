# Quickstart: Cópia de Turmas entre Anos Letivos

**Feature**: `specs/063-copia-turmas`
**Date**: 2026-12-30

Roteiro de validação end-to-end. Não contém implementação; schema e regras estão em [data-model.md](./data-model.md) e os contratos em [contracts/](./contracts/).

## 1. Pré-requisitos

- **Migration aplicada via SQL Editor** (sem CLI Supabase): `supabase-migrations/turmas_copia.sql`.
- **Permissões**: o recurso `gestao-turmas.turmas` já existe. Ter perfis de teste com:
  - **Operador completo**: `gestao-turmas.turmas` com `criar` (e `visualizar`).
  - **Operador sem criação**: `gestao-turmas.turmas` sem `criar` (pode ter só `visualizar`).
  - **Superadmin** para testes de Unidade Escolar.
- **Dados de teste** (preferencialmente em escola de homologação):
  - Ano(s) letivo(s) **encerrado(s)**: ex. 2025 encerrado (e opcionalmente 2024 encerrado e 2026 encerrado para testar a lista com 3 opções).
  - Um ano letivo **ativo**: ex. 2026 (com `data_inicio` e `data_termino` definidos).
  - Etapas no ano **ativo**: pelo menos uma etapa ativa equivalente a uma das etapas das turmas de origem e uma etapa **inativa** no ano ativo (ou etapa existente só no ano encerrado) para o cenário de bloqueio.
  - Matrizes curriculares ativas no ano ativo com um subconjunto de disciplinas da origem (deixar pelo menos uma disciplina da turma de origem fora da matriz do novo ano) e, se possível, uma etapa ativa sem nenhuma matriz ativa.
  - Turmas no ano encerrado com configurações variadas: Curricular, AEE, Atividade Complementar pura, multietapa (se existir), com atividades complementares, com disciplinas vinculadas, com profissionais: um com vínculo sem término, um com `data_encerramento` **antes** de `data_termino` do ano de origem, um com `data_encerramento` igual ou posterior a `data_termino`, e um profissional com vínculo iniciado depois de `data_termino`.
  - Uma turma já existente no ano ativo com o **mesmo nome** de uma turma do ano encerrado.
  - Idealmente uma turma de origem já copiada anteriormente (para o cenário de reenvio).
- Acesso de **Superadmin** e de um **usuário de escola** para o teste de escopo.

## 2. Comandos de verificação

```bash
npx tsc --noEmit
npx eslint src/lib/turmas-copia.ts src/lib/actions/turmas-copia.ts src/components/turmas src/app/\(app\)/gestao-turmas/turmas/page.tsx
npx next build
npx next dev -p 3001
```

**Esperado**: `tsc` sem erros; eslint sem novos achados além dos pré-existentes do projeto (regra de `any`/`set-state-in-effect` em arquivos antigos); `next build` verde; aplicação em `http://localhost:3001`.

### 2.1 Verificação SQL pós-migration

```sql
-- Coluna e índice
select column_name, data_type, is_nullable
from information_schema.columns
where table_name = 'turmas' and column_name = 'turma_origem_id';

select indexname, indexdef
from pg_indexes
where tablename = 'turmas' and indexname = 'uq_turmas_origem_ano_letivo';

-- Auditoria da operação (executar após os cenários)
select created_at, pessoa_id, school_id, modulo, entidade, registro_nome, acao,
       dados_novos->>'ano_letivo_origem' as origem,
       dados_novos->>'ano_letivo_destino' as destino,
       dados_novos->>'quantidade_turmas_copiadas' as copiadas,
       dados_novos->>'copiar_disciplinas' as opt_disc,
       dados_novos->>'copiar_profissionais' as opt_prof
from auditoria
where modulo = 'Turmas' and entidade = 'turmas_copia'
order by created_at desc
limit 5;
```

**Esperado**: 1 coluna `turma_origem_id` (`uuid`, nullable); 1 índice único parcial `(turma_origem_id, ano_letivo_id) WHERE turma_origem_id IS NOT NULL`.

## 3. Cenários

### 3.1 Botão e permissões na tela de Turmas

1. Entrar como **Operador completo** e abrir **Gestão de Turmas > Turmas**.
2. Conferir o botão **Copiar Turmas** ao lado de **Nova Turma** (também no estado vazio, se houver filtro sem resultado).
3. Sair e entrar com **Operador sem criação**; abrir a tela.
4. Conferir que **Copiar Turmas** não aparece (Nova Turma permanece como está hoje).
5. (Opcional técnico) Chamar `copiarTurmas` com esse perfil → erro `Acesso negado: permissão insuficiente`, sem criar turmas.

**Esperado**: botão visível só com permissão de criação; ação recusada no servidor para quem não tem permissão.

### 3.2 Alertas iniciais

1. Em uma escola **sem ano encerrado** e com ano ativo, clicar em **Copiar Turmas**.
2. Conferir alerta "Não é possível copiar turmas" com o texto "Para copiar turmas, é necessário haver um ano letivo encerrado e outro ativo na escola." e o modal **não** abre.
3. Em uma escola **sem ano ativo** e com ano encerrado, repetir: mesmo alerta, modal não abre.
4. Em uma escola sem nenhum ano letivo, repetir: mesmo alerta.
5. Em uma escola com ano encerrado **e** ativo, clicar em **Copiar Turmas**: conferir alerta informativo com botões **Cancelar** e **Continuar**.
6. Clicar em **Cancelar** (ou fechar): nada muda e o modal não abre.
7. Clicar em **Continuar**: o modal de Cópia de Turmas abre.

**Esperado**: pré-requisito bloqueia a abertura do modal; existindo ambos, "Continuar" abre o modal.

### 3.3 Modal — Identificação, opções e informativo

1. No modal, conferir o card **Identificação**:
   - **Ano letivo encerrado** (`Select` único): lista **somente** anos encerrados da escola (se 2024, 2025 e 2026 estão encerrados, aparecem os três; anos ativos ou em planejamento não aparecem). O mais recente vem pré-selecionado.
   - **Próximo ano letivo**: preenchido com o ano letivo ativo (ex.: 2026) e **não editável** (input desabilitado).
2. Conferir o card **Opções de cópia**:
   - **Copiar Disciplinas** e **Copiar Profissionais** marcadas por padrão.
   - Desmarcar/re-marcar cada uma independentemente: a outra não muda.
3. Conferir o informativo em destaque com o texto exato:
   > "As matrículas dos alunos não são copiadas. Para rematricular os alunos no novo ano letivo, utilize a tela de Rematrículas."
4. Conferir que o modal segue o padrão visual do modal de Nova Turma (título, cards, rodapé com Cancelar/Copiar Turmas).

**Esperado**: campos, estados das pills e informativo conforme os critérios de aceite.

### 3.4 Card Turmas, total e Remover

1. Com o ano encerrado selecionado, conferir a lista com **todas** as turmas daquele ano da escola (nome, etapa, turno, tipo) e o total "Total: N turma(s) a copiar".
2. Clicar em **Remover** em uma turma: ela sai da lista, o total diminui em 1 imediatamente.
3. Conferir no banco (ou na tela de Turmas filtrando o ano encerrado) que a turma removida continua existindo, com disciplinas/profissionais intactos.
4. Trocar o ano encerrado selecionado: a lista recarrega com as turmas do novo ano e o total é recalculado; as remoções do ano anterior não persistem.
5. (Se disponível) Clicar em **Restaurar lista**: todas as turmas do ano voltam à lista.
6. Remover todas as turmas: estado vazio exibido e botão **Copiar Turmas** desabilitado.
7. Clicar em **Cancelar**: modal fecha sem qualquer alteração.

**Esperado**: listagem completa, total dinâmico, remoção local sem tocar no ano encerrado, botão desabilitado sem selecionadas.

### 3.5 Confirmação

1. Com ao menos uma turma selecionada, clicar em **Copiar Turmas**.
2. Conferir a confirmação com a pergunta exata:
   > "Deseja continuar com a cópia de X turmas para o ano letivo [ano ativo]?"
   (X = total atual da lista).
3. Clicar em **Cancelar**: a confirmação fecha, volta ao modal de configuração e **nenhuma** turma é criada (conferir no banco).
4. Reabrir a confirmação e clicar em **Confirmar**: o estado de processamento aparece e não é possível clicar novamente nem fechar o modal durante a execução.

**Esperado**: cancelar não altera dados; confirmar executa uma única vez.

### 3.6 Cópia com sucesso — configurações e isolamento de dados

1. Selecionar turmas de perfis variados (Curricular, AEE/Atividade Complementar, com atividades complementares) sem bloqueios; confirmar a cópia.
2. Conferir no resultado e na listagem de Turmas do ano ativo as novas turmas.
3. Para cada turma copiada, comparar com a origem: nome, etapa (na etapa equivalente do novo ano), tipo (`tipos_turma`), turno(s) (`turnos`), dias de funcionamento, capacidade, formas de organização (`forma_organizacao`), organização curricular/áreas, tipo de curso, local/ciclo, características (bilíngue/alternância), Atividades Complementares (`atividade_complementar_1..6`), `turma_especial`, demais campos de configuração e `turma_origem_id` preenchido.
4. Conferir que `ativo = true`, `fechada = false`, `data_fechamento`/`fechada_por` nulos, `chamada_bloqueada = false`, `codigo_inep` nulo e `ano_letivo_id` = ano ativo.
5. Conferir que a turma nova é editável e excluível normalmente na tela de Turmas.
6. Conferir que **nenhum** registro operacional foi copiado:

```sql
-- substituir :nova por uma turma criada e :origem pela turma de origem
select
  (select count(*) from academico_matriculas where turma_id = :nova) as matriculas_nova,
  (select count(*) from academico_frequencias_dia where turma_id = :nova) as freq_dia_nova,
  (select count(*) from academico_frequencias_aula where turma_id = :nova) as freq_aula_nova,
  (select count(*) from quadro_aulas where turma_id = :nova) as quadros_nova,
  (select count(*) from planos_ensino where turma_id = :nova) as planos_nova;
-- esperado: todas as contagens 0 na turma nova
```

7. Conferir que a turma de origem continua com os mesmos dados (matrículas, frequências, disciplinas, profissionais, quadro, planos) e que `turma_origem_id` dela é nulo.

**Esperado**: configurações replicadas; zero dados de atividade copiados; origem intacta.

### 3.7 Disciplinas (Copiar Disciplinas)

Preparar no ano ativo a matriz ativa da etapa com um subconjunto das disciplinas da origem (pelo menos uma ausente) e, se possível, uma etapa ativa sem matriz ativa.

1. **Marcado**: copiar uma turma cuja origem tenha disciplinas existentes e ausentes na matriz do novo ano.
   - Conferir que as existentes foram vinculadas à turma nova (pelos IDs de itens da matriz do novo ano) e as ausentes **não**.
   - Conferir no resultado a seção "Disciplinas não copiadas" com o nome da disciplina, a turma correspondente e o motivo ("Disciplina não existe na matriz curricular do novo ano letivo.").
   - Para a turma de etapa sem matriz ativa: turma criada normalmente e disciplinas listadas com motivo "Não há matriz curricular ativa para a etapa no novo ano letivo.".
2. **Desmarcado**: repetir a cópia de outra turma com "Copiar Disciplinas" desmarcada.
   - Conferir que a turma é criada sem nenhuma linha em `turmas_disciplinas` e que a seção de disciplinas não copiadas fica vazia.

```sql
-- disciplinas da turma nova e da origem
select d.matriz_disciplina_id, md.disciplina_id, md.campo_experiencia_catalogo_id
from turmas_disciplinas d
join academico_matriz_disciplinas md on md.id = d.matriz_disciplina_id
where d.turma_id = :nova;
```

**Esperado**: somente itens existentes na matriz ativa do novo ano são vinculados; ausentes informadas com turma e motivo; opção desligada não vincula nada.

### 3.8 Profissionais (Copiar Profissionais)

Preparar na turma de origem: profissional A (vínculo sem término, com disciplinas D1 e D2), profissional B (vínculo com `data_encerramento < data_termino` do ano de origem), profissional C (vínculo com `data_encerramento >= data_termino`, ou sem término), profissional D (vínculo com `data_inicio > data_termino`). Deixar D2 ausente na matriz do novo ano.

1. **Copiar Profissionais + Copiar Disciplinas marcados**: copiar a turma.
   - Conferir que A, C (e demais elegíveis) foram vinculados à turma nova; B e D **não** foram.
   - Conferir em A: `data_inicio = data_inicio` do ano letivo de destino, `data_encerramento` nulo, `ativo = true`, `person_id` e `vinculo_profissional_id` preservados.
   - Conferir em A que `disciplinas_ids` contém apenas o ID do item de destino correspondente a D1 (D2 não foi copiada); em C idem conforme suas disciplinas copiadas.
   - Conferir que campos Censo do vínculo (`funcao_censo`, `situacao_funcional`, `area_censo_*`, `leciona_*`) ficaram nulos.
2. **Copiar Profissionais marcado + Copiar Disciplinas desmarcado**: copiar outra turma; profissionais elegíveis copiados com `disciplinas_ids = []`.
3. **Copiar Profissionais desmarcado**: copiar outra turma; nenhuma linha em `turmas_profissionais` da turma nova.
4. Turma puramente de Atividade Complementar: conferir que `atividades_ids` do profissional elegível foi copiado.

```sql
select person_id, vinculo_profissional_id, data_inicio, data_encerramento, ativo, disciplinas_ids, atividades_ids
from turmas_profissionais
where turma_id = :nova;
```

**Esperado**: somente vínculos ativos na data de encerramento; início no início do novo ano; apenas disciplinas copiadas; campos Censo nulos.

### 3.9 Bloqueios de turma

1. **Etapa inativa/ausente no novo ano**: incluir na seleção uma turma cuja etapa (principal ou alguma multietapa) esteja inativa ou não exista no ano ativo.
   - Conferir que ela aparece em "Turmas não copiadas" com motivo "Etapa inativa ou não cadastrada no novo ano letivo." e o detalhe com o nome da etapa, e que nenhuma turma nova foi criada para ela.
   - Conferir que as demais turmas da seleção foram copiadas normalmente.
2. **Nome duplicado**: incluir uma turma cujo nome já existe no ano ativo (criada manualmente ou por cópia de outra origem).
   - Conferir motivo "Já existe uma turma com este nome no novo ano letivo.".
   - Conferir que só há uma turma com o nome no ano ativo.
3. **Nomes iguais no próprio ano de origem**: havendo duas turmas com o mesmo nome no ano encerrado, a primeira processada (ordem do card) é copiada e a segunda é bloqueada por nome duplicado.
4. **Já copiada**: reexecutar a cópia selecionando a mesma turma de origem já copiada.
   - Conferir motivo "Turma já copiada anteriormente para este ano letivo." e que nenhuma segunda turma foi criada.
   - Renomear a turma copiada no destino e tentar copiar a origem novamente: continua bloqueada como já copiada.
   - Excluir a turma copiada no destino e tentar novamente: a origem volta a ser elegível (copiada com sucesso), desde que não haja nome duplicado.
5. Consulta de conferência:

```sql
select id, nome, ano_letivo_id, turma_origem_id, ativo, fechada, chamada_bloqueada
from turmas
where turma_origem_id = :origem_id;
-- esperado: no máximo 1 linha por ano letivo de destino
```

**Esperado**: bloqueios reportados com motivo correto; nenhuma duplicidade criada; demais turmas copiadas.

### 3.10 Resultado final, auditoria e atualização da lista

1. Após uma cópia com turmas copiadas, bloqueadas e disciplinas ausentes, conferir no modal de resultado:
   - "Turmas copiadas" com a quantidade;
   - "Turmas não copiadas" com a quantidade e a lista (nome + motivo + detalhe quando houver);
   - "Disciplinas não copiadas" com a lista (disciplina + turma + motivo);
   - quando não houver itens em um bloco, mensagem "Nenhuma turma não copiada." / "Nenhuma disciplina não copiada." (e contagem 0).
2. Clicar em **Fechar**: a listagem de Turmas é atualizada e exibe as novas turmas do ano ativo.
3. Cópia em que todas as turmas foram bloqueadas: resultado com 0 copiadas e todas as turmas não copiadas com motivo; nenhuma alteração na origem; auditoria da operação registrada.
4. Consultar a auditoria na tela `/auditoria` (Superadmin) filtrando módulo **Turmas**:
   - Conferir o registro da operação (registro "Cópia de Turmas: {origem} → {destino}") com usuário, escola, ano de origem, ano de destino, quantidade de turmas copiadas, opções marcadas e data/hora (expandir para ver o conteúdo).
   - Conferir os registros individuais de criação de cada turma copiada.
5. Executar o SQL de auditoria da seção 2.1.

**Esperado**: resultado completo; listagem atualizada; auditoria com todos os campos exigidos, inclusive com 0 turmas copiadas.

### 3.11 Escopo de escola e Superadmin

1. Entrar como **Superadmin**, abrir Turmas, selecionar a opção **"Todas as escolas"** no filtro e clicar em **Copiar Turmas**.
   - Conferir o alerta "Selecione uma Unidade Escolar específica para copiar turmas." e que nenhuma ação é executada.
2. Selecionar uma **Unidade Escolar específica** e repetir o fluxo: anos, turmas, profissionais e disciplinas exibidos/considerados são somente daquela escola; o resultado cria turmas nela.
3. (Opcional técnico) Chamar `listarTurmasCopia`/`copiarTurmas` com `anoLetivoOrigemId`, `turmaIds` ou `schoolId` de outra escola → erro de validação/escopo, sem criar turmas.
4. Com usuário de escola A, tentar copiar usando o `schoolId` da escola B → recusado (`ESCOLA_NAO_PERMITIDA`).

**Esperado**: operação sempre em uma única escola; dados de outra escola não são lidos nem gravados.

### 3.12 Responsividade, acessibilidade e dark mode

1. Testar o fluxo completo (alerta, modal, lista, confirmação, processando, resultado) nas larguras **320×568**, **360×800**, **390×844**, **768×1024** e **1366×768** (DevTools/emulação e/ou aparelho).
   - Conferir ausência de rolagem horizontal no documento e dentro dos diálogos.
   - Conferir que o corpo do modal rola internamente e o rodapé permanece visível; listas longas não estouram a largura; botões são tocáveis (≥ 44 px no mobile).
2. Navegar todo o fluxo apenas com **teclado** (Tab/Shift+Tab, Enter/Espaço, Esc): pills alternáveis com foco visível, selects operáveis, diálogos fecham com Esc quando permitido (e não fecham durante "processando").
3. Testar com **dark mode** ativado (`class="dark"` no `<html>`): textos, cards, informativo e botões legíveis (somente tokens oficiais).
4. Conferir que o estado das pills não depende só de cor (ícone de check + `aria-pressed`).

**Esperado**: fluxo 100% utilizável de 320 px a desktop, sem rolagem horizontal, acessível e compatível com dark mode.

### 3.13 Erros e retentativa

1. Simular falha global (ex.: indisponibilidade momentânea do banco/erro forçado) ao confirmar: conferir mensagem de erro no modal (`role="alert"`), botões "Fechar" e "Tentar novamente".
2. Clicar em **Tentar novamente** após restabelecer: turmas já criadas na tentativa anterior aparecem como "já copiada" e não são duplicadas; as restantes são criadas.
3. Duplo clique rápido em **Copiar Turmas** ou **Confirmar**: confirmar que apenas uma execução ocorre e não há turmas duplicadas.

**Esperado**: falhas explicadas com possibilidade de retentativa sem duplicar turmas.

## 4. Matriz de rastreabilidade dos critérios de aceite

| Critério de aceite | Cenário |
|--------------------|---------|
| Botão Copiar Turmas ao lado de Nova Turma | 3.1 |
| Alerta quando não houver ano encerrado ou ano ativo | 3.2 |
| Ano letivo encerrado lista somente anos encerrados da escola, seleção única | 3.3 |
| Próximo ano letivo preenchido com ano ativo e bloqueado | 3.3 |
| Pills Copiar Disciplinas e Copiar Profissionais independentes | 3.3 |
| Informativo sobre matrículas exibido no modal | 3.3 |
| Card Turmas mostra total e permite remover sem alterar origem | 3.4 |
| Confirmação mostra quantidade e permite cancelar sem alterações | 3.5 |
| Turmas copiadas mantêm configurações da origem | 3.6 |
| Disciplinas ausentes na matriz do novo ano não são copiadas, com aviso | 3.7 |
| Profissionais com vínculo encerrado antes do fim do ano de origem não são copiados | 3.8 |
| Etapa inativa, nome duplicado e turma já copiada são bloqueados e informados | 3.9 |
| Matrículas, frequências, diários e notas não são copiados | 3.6 |
| Resultado final informa copiadas, não copiadas com motivo e disciplinas não copiadas | 3.10 |
| Operação gera auditoria | 3.10 |
| Layout responsivo em todos os tamanhos de celular e telas maiores | 3.12 |
