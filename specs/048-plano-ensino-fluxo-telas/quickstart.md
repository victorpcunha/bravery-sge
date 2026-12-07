# Quickstart: Plano de Ensino — Fluxo de Acesso e Organização das Telas

**Feature**: `specs/048-plano-ensino-fluxo-telas/spec.md`

**Objetivo**: validar manualmente o fluxo completo (listagem → turma → cadastro → tela do plano) e os critérios de aceite, em desktop e mobile.

## Pré-requisitos

- Aplicação em execução: `npx next dev -p 3001`.
- Usuário com permissão `gestao-pedagogica.plano-ensino` (visualizar e editar).
- Uma escola com:
  - ano letivo ativo;
  - ao menos uma turma com disciplinas vinculadas;
  - uma turma **sem** planos de ensino;
  - uma turma **com** plano de ensino e mais de um período com planos de aula.
- Um usuário superadmin para os cenários de escola.

## Gates automáticos

```bash
npx tsc --noEmit
npx next build
npx eslint "src/app/(app)/gestao-pedagogica/plano-ensino" "src/lib/actions/plano-ensino.ts"
```

**Esperado**: `tsc` limpo; build verde com o mesmo número de rotas; eslint sem novos achados frente à linha de base do repositório.

---

## Cenário 1 — Listagem apenas seleciona a turma (US1)

1. Acesse **Gestão Pedagógica > Plano de Ensino**.
2. Selecione escola (superadmin) e ano letivo.
3. Observe o card **Turmas**.

**Esperado**:
- Não existe botão "Novo plano de ensino" nem qualquer ação de criação no card Turmas.
- Cada card de turma oferece apenas "Acessar Plano de Ensino".
- Clicar no card abre `/gestao-pedagogica/plano-ensino/turma/{id}` com o ano selecionado preservado.

## Cenário 2 — Tela da turma com a ação no cabeçalho (US2)

1. Acesse uma turma **com** planos de ensino.

**Esperado**:
- Card **Filtros** aparece primeiro; card **Plano de Ensino** abaixo.
- Botão "Novo plano de ensino" no **topo direito** do card.
- Nenhum botão de criação centralizado na lista.

2. Repita com uma turma **sem** planos de ensino.

**Esperado**:
- O estado vazio aparece dentro do card.
- O botão continua no topo direito do card e não há botão centralizado duplicado.

3. Aplique filtro de disciplina/período sem resultado.

**Esperado**:
- Mensagem "Nenhum plano com esses filtros" com ação "Limpar filtros".
- O botão de criação permanece no topo direito.

## Cenário 3 — Cadastro com contexto herdado e Pills (US3)

1. Na tela da turma, clique em "Novo plano de ensino".

**Esperado**:
- URL contém `turma` e `ano` (e `escola`, se superadmin).
- Card **Identificação** exibe Ano Letivo e Turma preenchidos.
- Os dois campos estão desabilitados (não há seletor de turma nem de ano).
- Texto de apoio informa que a turma foi escolhida na etapa anterior.

2. Observe o card **Disciplinas**.

**Esperado**:
- "Plano interdisciplinar" é uma pill clicável (sem checkbox).
- Cada disciplina é uma pill com **apenas o nome** (sem sigla/subtítulo/subcard).
- Nenhuma disciplina selecionada → "Criar Plano" desabilitada.

3. Selecione uma disciplina e depois outra (modo simples).

**Esperado**: a segunda substitui a primeira (apenas uma ativa).

4. Ative "Plano interdisciplinar" e selecione três disciplinas.

**Esperado**: as três permanecem ativas.

5. Desative "Plano interdisciplinar".

**Esperado**: apenas a primeira selecionada permanece ativa.

6. Clique em **Criar Plano**.

**Esperado**:
- Toast de sucesso.
- Redirecionamento para `/gestao-pedagogica/plano-ensino/{id}`.
- Título exibido no formato `Plano de Ensino - {Disciplina} - {Turma}` (ex.: `Plano de Ensino - Matemática - 3º Ano A`).

7. Acesse diretamente `/gestao-pedagogica/plano-ensino/criar` (sem parâmetros).

**Esperado**: estado vazio "Selecione uma turma" com ação "Voltar"; "Criar Plano" não é oferecida.

## Cenário 4 — Tela do plano por período em cards (US4)

1. Abra um plano com múltiplos períodos.

**Esperado**:
- Abas de período no topo.
- Cada aba exibe **um card** com título `Plano de Aula - {N}º Período` (ex.: `Plano de Aula - 1º Período`).
- O título está dentro do card (não solto na página).
- Botão `Novo Plano de Aula` no **topo direito** do card; não existe mais "Criar Plano de Aula" centralizado.

2. Acesse um período sem planos de aula.

**Esperado**: estado vazio dentro do card, sem botão duplicado; a ação do cabeçalho permanece disponível.

3. Clique em "Novo Plano de Aula".

**Esperado**: o formulário de Plano de Aula existente abre exatamente como antes (3 cards, BNCC, aulas/horas, footer sticky), sem alterações.

4. Salve o plano de aula.

**Esperado**: retorno à listagem do período com o novo plano no card correspondente.

## Cenário 5 — Retorno preservando filtros

1. Na tela da turma, aplique filtros de disciplina e período.
2. Abra uma criação de plano (ou um plano existente) e clique em **Voltar**.

**Esperado**:
- Retorno à tela da turma da mesma turma, escola e ano.
- Filtros aplicados anteriormente continuam ativos (entrada da aba reutilizada).
- A lista reflete inclusões/exclusões feitas no caminho.

## Cenário 6 — Superadmin

1. Sem escola selecionada, abra a listagem.

**Esperado**: apenas orientação para selecionar escola, sem criação.

2. Selecione escola e ano, acesse uma turma e crie um plano.

**Esperado**:
- `escola` viaja em todas as rotas.
- "Voltar" da tela do plano retorna à turma com a escola e o ano corretos.
- O plano criado é exibido.

## Cenário 7 — Responsividade e acessibilidade

1. Repita os cenários 2, 3 e 4 em viewport mobile (≤ 640 px).

**Esperado**:
- Abas roláveis horizontalmente.
- Botões do card no cabeçalho, com área de toque adequada.
- Pills quebram em múltiplas linhas sem corte.
- Navegação por teclado funciona nas pills (`aria-pressed`) e nos botões.

2. Ative o tema escuro.

**Esperado**: cards, pills, campos desabilitados e estados vazios legíveis, usando tokens.

## Cenário 8 — Plano de Aula: datas do calendário e apresentação

1. Na tela do plano, abra **Novo Plano de Aula** e clique no campo **Data Inicial**.

**Esperado**:
- Abre o calendário do sistema (não o seletor nativo do navegador), tanto clicando no campo quanto no ícone.
- Navegação por mês limitada ao ano letivo da turma; anos fora da faixa não são acessíveis.
- Dias não letivos, feriados/recessos e dias fora dos períodos selecionados ficam desabilitados.

2. Selecione apenas o **1º Período** e confira o calendário.

**Esperado**: apenas datas do 1º período avaliativo (dias letivos) podem ser escolhidas; a legenda abaixo dos campos informa a faixa disponível.

3. Troque para o **2º Período**.

**Esperado**: datas já escolhidas fora da nova janela são limpas; o calendário passa a aceitar somente as datas do 2º período.

4. Informe datas válidas e observe o bloco **Aulas no Período**.

**Esperado**: total de aulas e carga horária em destaque (números grandes); detalhamento por disciplina quando houver mais de uma.

5. Abra a **Estrutura da BNCC** em um monitor 1920×1080 e reduza a janela.

**Esperado**: pills em 4 colunas no desktop largo, 3 em telas médias, 2 em tablets e 1 no mobile; rótulos longos quebram linha sem corte.

---

## Critérios de aceite (checklist final)

- [ ] Card Turmas sem "Novo plano de ensino".
- [ ] Selecionar a turma exibe Card de Filtros + Card Plano de Ensino.
- [ ] Botão "Novo plano de ensino" no topo direito do card, em todos os estados.
- [ ] Ano Letivo e Turma pré-selecionados e bloqueados no cadastro.
- [ ] "Plano interdisciplinar" é pill clicável.
- [ ] Disciplinas são pills clicáveis com apenas o nome.
- [ ] "Criar Plano" abre a tela `Plano de Ensino - [Disciplina] - [Turma]`.
- [ ] Cada período é um card com `Plano de Aula - [N]º Período`.
- [ ] "Novo Plano de Aula" no topo direito do card do período e abre o cadastro existente.
- [ ] `tsc`, build e lint verdes; formulário de Plano de Aula inalterado.
