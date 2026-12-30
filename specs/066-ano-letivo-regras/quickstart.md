# Quickstart: Regras de Situação e Encerramento do Ano Letivo

**Feature**: `specs/066-ano-letivo-regras`  
**Date**: 2026-12-30

Roteiro de validação end-to-end. Não contém implementação; regras e contratos estão em [data-model.md](./data-model.md), [contracts/](./contracts/) e [spec.md](./spec.md).

## 1. Pré-requisitos

- **Migration a aplicar via SQL Editor do Supabase** (projeto sem CLI): `supabase-migrations/patch_ano_letivo_regras.sql` — cria as três RPCs transacionais. **Aplicar antes de testar/publicar.**
- **Permissões**: a tela usa o recurso existente `gestao-academica.estrutura-academica.calendarios` (`visualizar`). Nenhum recurso novo. Perfis de teste:
  - **Operador com acesso a Calendários**: `gestao-academica.estrutura-academica.calendarios` visualizar (mesmas regras de permissão atuais).
  - **Superadmin** (opcional): para conferir escopo por escola e visão por Unidade Escolar.
- **Dados de teste** (ideal em escola de homologação):
  - Um ano letivo ativo (ex.: 2026) com turmas (pelo menos uma aberta e uma fechada).
  - Um ano letivo em planejamento (ex.: 2027).
  - Um ano encerrado (opcional, ex.: 2025) para testar Reativar.
  - Uma escola sem ano ativo (para testar criação direta como Ativo), ou usar a mesma escola após encerrar o ativo e excluir/adequar o planejamento.

### 1.1 SQL de apoio (ambiente de teste)

```sql
-- 1) Conferir RPCs instaladas
select proname, pg_get_function_identity_arguments(oid) as args
from pg_proc
where proname in (
  'academico_ano_letivo_criar',
  'academico_ano_letivo_ativar',
  'academico_ano_letivo_encerrar'
)
order by proname;

-- 2) Situação dos anos da escola
select id, descricao, data_inicio, data_termino, status
from academico_anos_letivos
where school_id = '<SCHOOL_ID>'
order by descricao desc;

-- 3) Turmas abertas/fechadas por ano
select al.descricao as ano, t.id, t.nome, t.fechada, t.ativo
from turmas t
join academico_anos_letivos al on al.id = t.ano_letivo_id
where t.school_id = '<SCHOOL_ID>'
  and al.id = '<ANO_ID>'
order by t.nome;

-- 4) Simular cenário legado com 2 anos ativos (APENAS ambiente de teste)
update academico_anos_letivos set status = 'ativo'
where id = '<ANO_ATIVO_ANTIGO_ID>';
-- Para restaurar depois:
-- update academico_anos_letivos set status = 'planejamento' where id = '<ANO_ATIVO_ANTIGO_ID>';

-- 5) Simular turma aberta no ano ativo (APENAS ambiente de teste)
update turmas set fechada = false, data_fechamento = null, fechada_por = null
where id = '<TURMA_ID>';

-- 6) Simular data de término passada no ano ativo (APENAS ambiente de teste)
update academico_anos_letivos
set data_inicio = '2025-02-01', data_termino = '2025-12-01'
where id = '<ANO_ATIVO_ID>';

-- 7) Conferir auditoria das transições concluídas
select created_at, pessoa_id, school_id, modulo, entidade, entidade_id, acao, alteracoes
from auditoria
where entidade = 'academico_anos_letivos'
  and school_id = '<SCHOOL_ID>'
order by created_at desc
limit 20;
```

> Em ambiente real, alterar dados de anos/turmas apenas pela interface (ou reverter ajustes manuais após o teste). A migration é idempotente (`CREATE OR REPLACE FUNCTION`).

## 2. Comandos de verificação

```bash
npx tsc --noEmit
npx eslint src/lib/ano-letivo-regras.ts src/lib/actions/calendarios.ts src/components/calendarios/ano-letivo-encerramento-dialog.tsx "src/app/(app)/gestao-academica/estrutura-academica/TabCalendarios.tsx"
npx next build
npx next dev -p 3001
```

**Esperado**: `tsc` sem erros; eslint sem achados nos arquivos novos e apenas achados pré-existentes nos arquivos antigos; `next build` verde; aplicação em `http://localhost:3001`.

### 2.1 Smoke dos helpers puros (`src/lib/ano-letivo-regras.ts`)

Executar em Node (ou `npx tsx`, conforme disponibilidade), sem banco:

- `rotuloSituacaoAnoLetivo('ativo')` → `Ativo`; `('planejamento')` → `Em planejamento`; `('encerrado')` → `Encerrado`.
- `opcoesSituacaoCriacao([{status:'ativo'},{status:'planejamento'}])` → `['planejamento']`; `opcoesSituacaoCriacao([])` → `['planejamento','ativo']`; `opcoesSituacaoCriacao([{status:'planejamento'}])` → `['planejamento','ativo']`.
- `validarCriacaoAnoLetivo({ status: 'ativo', anos: [{ id:'1', descricao:'2026', status:'ativo' }] })` → `ok:false`, `codigo:'ano_ativo_existente'`, mensagem contendo `2026`.
- `validarCriacaoAnoLetivo({ status: 'ativo', anos: [] })` → `ok:true`.
- `validarCriacaoAnoLetivo({ status: 'planejamento', anos: [{ status:'planejamento', descricao:'2027' }] })` → `ok:false`, `codigo:'ano_planejamento_existente'`.
- `validarCriacaoAnoLetivo({ status: 'encerrado', anos: [] })` → `ok:false`, `codigo:'status_invalido'`.
- `validarAtivacaoAnoLetivo({ ano:{ id:'2027', descricao:'2027', status:'planejamento' }, anos:[{ id:'2026', descricao:'2026', status:'ativo' }, { id:'2027', descricao:'2027', status:'planejamento' }] })` → `ok:false`, `codigo:'ano_ativo_existente'`, `anosAtivos` com 2026, mensagem orientando encerrar.
- `validarAtivacaoAnoLetivo` com 2 ativos (legado) → mensagem contendo `2 anos letivos ativos` e ambos os nomes.
- `validarAtivacaoAnoLetivo` com ano alvo `ativo` → `codigo:'status_invalido'`.
- `validarAtivacaoAnoLetivo` sem ativo e alvo planejamento → `ok:true`.
- `analisarEncerramentoAnoLetivo({ ano:{id:'2026', status:'ativo'}, turmas:[{id:'t1',nome:'1º Ano A',fechada:false},{id:'t2',nome:'2º Ano B',fechada:true}] })` → `ok:false`, `codigo:'turmas_abertas'`, `turmasAbertas` somente `t1`.
- `analisarEncerramentoAnoLetivo` com todas `fechada:true` → `ok:true`; com `turmas: []` → `ok:true`; ano `planejamento` → `codigo:'ano_nao_ativo'`.
- Ordenação: turmas abertas retornam ordenadas por `nome` (`pt-BR`); `detectarAnosAtivosDuplicados` retorna `[]` com 1 ativo e lista com 2+.
- `mensagemAnosAtivosDuplicados` inclui quantidade, nomes e orientação.

## 3. Cenários

### 3.1 Criação com ano letivo ativo existente — apenas "Em planejamento"

Pré-requisito: escola com `2026` ativo (e sem planejamento existente).

1. Abrir **Gestão Acadêmica > Estrutura Acadêmica > Calendários** e clicar em **Novo Ano Letivo**.
2. Conferir no modal: o campo Situação exibe **Em planejamento** não editável (ou somente a opção Em planejamento); a opção **Ativo não existe**; texto de apoio informa que já existe ano ativo (2026).
3. Preencher `2027` e datas válidas e salvar.
4. Conferir no SQL (1.1 #2) que `2027` foi criado com `status = 'planejamento'`; o `2026` continua `ativo`.

**Esperado**: FR-001, FR-002, FR-025; SC-002; US1 cenário 1.

### 3.2 Criação sem ano ativo — "Ativo" persiste como "Ativo"

Pré-requisito: escola sem nenhum ano `ativo` (encerrar o ativo com turmas fechadas e, se necessário, excluir/ativar planejamento em ambiente de teste).

1. Abrir **Novo Ano Letivo**: conferir que o campo Situação oferece **Em planejamento** e **Ativo**.
2. Escolher **Ativo**, preencher dados e salvar.
3. Conferir no SQL que o ano foi salvo com `status = 'ativo'` (não foi convertido para planejamento) e aparece como Ativo na lista/cartão.

**Esperado**: FR-003; SC-003; US1 cenário 2.

### 3.3 Ativação bloqueada com outro ano ativo

Pré-requisito: escola com `2026` ativo e `2027` em planejamento.

1. Selecionar `2027` no seletor de anos.
2. Conferir que o cartão exibe apenas **Ativar** e **Excluir** (sem Encerrar) e linha de apoio informando que existe ano ativo (2026) e que é necessário encerrá-lo antes de ativar.
3. Clicar em **Ativar**.
4. Conferir o toast de erro identificando `2026` e orientando encerrar o ano ativo; `2027` permanece **Em planejamento** e `2026` permanece o único **Ativo**.
5. (Opcional, chamada direta) Tentar ativar `2027` chamando a action/RPC com `2026` ativo: a operação é recusada (`ano_ativo_existente`) sem alterar dados.

**Esperado**: FR-001, FR-005, FR-006, FR-023, FR-024; SC-001, SC-004; US1 cenários 3–4.

### 3.4 Encerramento bloqueado por turmas abertas

Pré-requisito: ano `2026` ativo com pelo menos uma turma `fechada = false` (ex.: `1º Ano A`) e, se possível, outras turmas fechadas.

1. Selecionar `2026`: conferir que **Encerrar** aparece (e **Ativar** não).
2. Clicar em **Encerrar**.
3. Conferir que o diálogo de bloqueio abre com título "Não é possível encerrar o ano letivo", mensagem de turmas abertas com quantidade e a lista com os nomes de todas as turmas abertas (ex.: `1º Ano A`); turmas fechadas não aparecem.
4. Fechar com **Entendi**.
5. Conferir no SQL que `2026` continua `status = 'ativo'` e que nenhum registro de auditoria de encerramento foi criado.
6. (Opcional, chamada direta) Chamar `encerrarAnoLetivo`/RPC com turma aberta: retorno `{ ok: false, codigo: 'turmas_abertas', turmasAbertas: [...] }`, sem alteração.

**Esperado**: FR-010–FR-014, FR-018; SC-006; US2 cenários 1, 3–4.

### 3.5 Encerramento permitido com todas as turmas fechadas

Pré-requisito: `2026` ativo com todas as turmas `fechada = true` (fechar as turmas em Diário/Fechamento, ou SQL de teste).

1. Selecionar `2026` e clicar em **Encerrar**.
2. Conferir que abre o `ConfirmDialog` ("Encerrar Ano Letivo?"); confirmar.
3. Conferir toast de sucesso, ano exibido como **Encerrado**, ações agora **Reativar Ano** e **Excluir** (sem Encerrar/Ativar).
4. Conferir SQL: `status = 'encerrado'`; auditoria de `editar` em `academico_anos_letivos` com diff de `status` `ativo → encerrado` e usuário/escola.

**Esperado**: FR-011, FR-015, FR-017, FR-018; SC-007, SC-010; US2 cenários 2, 5.

### 3.6 Encerramento de ano sem turmas

1. Em ambiente de teste, com um ano ativo sem turmas vinculadas, clicar em **Encerrar** e confirmar.
2. Conferir que o encerramento é permitido (não há turmas abertas) e o status muda para **Encerrado**.

**Esperado**: FR-015; US2 cenário 6; assumption de conjunto vazio.

### 3.7 Ativação do planejamento após encerrar o ativo

1. Após 3.5 (2026 encerrado), selecionar `2027` (em planejamento) e clicar em **Ativar**.
2. Conferir toast de sucesso; `2027` passa a **Ativo** e `2026` permanece **Encerrado**.
3. Conferir SQL: apenas um ano `ativo` na escola; auditoria da ativação registrada.

**Esperado**: FR-007; SC-005; US1 cenário 5.

### 3.8 Data de término não encerra automaticamente

1. Em ambiente de teste, aplicar SQL 1.1 #6 em um ano ativo (data de término no passado) ou usar ano ativo cuja data já passou.
2. Recarregar a tela/abrir Calendários e conferir que o ano continua **Ativo** e não há alteração de status nem auditoria de encerramento.
3. Conferir que o botão **Encerrar** continua disponível e, com todas as turmas fechadas, o encerramento manual é permitido (mesmo com data de término passada).

**Esperado**: FR-019–FR-021; SC-008; US3 cenários 1–3.

### 3.9 Estado legado com dois anos ativos

1. Em ambiente de teste, aplicar SQL 1.1 #4 (dois anos `ativo`).
2. Recarregar a tela: conferir aviso `role="status"` no card com quantidade e nomes dos anos ativos e orientação para encerrar excedentes.
3. Selecionar um ano em planejamento e tentar **Ativar**: bloqueado com mensagem citando os anos ativos excedentes.
4. Encerrar cada ano ativo excedente (respeitando turmas fechadas) até restar um único ativo; conferir que o aviso desaparece e o planejamento passa a poder ser ativado após encerrar o ativo restante.

**Esperado**: FR-008, FR-009; US1 cenário 6; edge de legado.

### 3.10 Concorrência e corrida

1. **Ativações simultâneas**: com `2026` encerrado? (não deve haver ativo) e dois anos em planejamento? (regra de planejamento único pode impedir; para testar o lock, criar planejamento A e, com outro contexto, ativar A enquanto se tenta criar um ano `ativo` simultaneamente via RPC direta). Chamar `academico_ano_letivo_ativar` e `academico_ano_letivo_criar(status='ativo')` em paralelo (duas abas/scripts): apenas uma operação retorna `ok:true`; a outra retorna `ano_ativo_existente`. Conferir SQL: exatamente 1 `ativo`.
2. **Corrida entre pré-checagem e confirmação**: com todas as turmas fechadas, clicar em **Encerrar** (pré-checagem ok, confirmação aberta); reabrir uma turma via Fechamento > Desfazer fechamento (ou SQL 1.1 #5); confirmar o encerramento: o servidor recusa, abre o diálogo de bloqueio com a turma reaberta e o ano continua **Ativo**.
3. **Status alterado em outra aba**: alterar status do ano selecionado em outra aba/usuário e tentar agir na aba antiga: a action revalida e retorna bloqueio/mensagem coerente; ao reativar a aba, a lista de anos é atualizada.

**Esperado**: FR-006, FR-014, FR-024; SC-001, SC-006; edge de concorrência/corrida/estado desatualizado.

### 3.11 Interface: ações por situação, responsividade, dark mode e acessibilidade

1. Percorrer as três situações de ano selecionado e conferir a matriz de ações (planejamento: Ativar/Excluir; ativo: Encerrar/Excluir; encerrado: Reativar/Excluir).
2. Testar em `1366×768`, `768` e `320 px`: modal de criação, cartão de ano, linha de apoio, diálogo de bloqueio com lista longa (muitas turmas/nomes longos) sem rolagem horizontal e com nomes completos visíveis (rolagem vertical interna quando necessário).
3. Alternar para dark mode (`.dark`) e conferir contraste de aviso/botões/diálogo/listas.
4. Operar por teclado: abrir modal, alternar situação (quando disponível), acionar Ativar/Encerrar, navegar no diálogo de bloqueio e fechar com Esc/Entendi; foco visível/retorno de foco; textos dos estados não dependem apenas de cor.

**Esperado**: FR-022, FR-023, FR-027, FR-028; SC-010; PE-601/602/901/904/905.

### 3.12 Regressão e preservação

1. **Calendários/Eventos**: criar/editar/excluir calendário e evento em ano ativo e encerrado continuam funcionando.
2. **Reativar Ano**: em ano encerrado, **Reativar Ano** volta para **Em planejamento** (respeitando planejamento único); conferir auditoria.
3. **Excluir ano**: exclusão segue regra atual (cascata de calendários/eventos), sem alteração.
4. **Turmas/Cópia**: criação/cópia de turmas em ano ativo continuam funcionando (specs 063/064); ano em planejamento segue bloqueado.
5. **Superadmin**: com Unidade Escolar selecionada, regras valem apenas para aquela escola; trocar de escola recalcula anos/aviso/ações sem reaproveitar estado.
6. **Permissões**: usuário sem acesso à tela continua impedido; nenhum recurso de permissão novo foi criado; tentativas de mutação sem sessão válida continuam recusadas.

**Esperado**: FR-025, FR-029; SC-011; edge de Superadmin/escola.

## 4. Matriz de rastreabilidade

| Critério / FR | Cenários |
|---------------|----------|
| FR-001–FR-009 (unicidade ativo, criação, ativação, legado, por escola) | 3.1, 3.2, 3.3, 3.7, 3.9, 3.10, 3.12.5 |
| FR-010–FR-018 (encerramento, turmas abertas, sem turmas, revalidação, auditoria) | 3.4, 3.5, 3.6, 3.10, 3.12.2–3 |
| FR-019–FR-021 (data de término não encerra) | 3.8 |
| FR-022–FR-024 (ações por situação, comunicação, revalidação/atualização) | 3.3, 3.4, 3.10, 3.11 |
| FR-025–FR-026 (permissões, auditoria) | 3.3, 3.5, 3.12.6 |
| FR-027–FR-028 (responsividade, dark mode, diálogo oficial) | 3.11 |
| FR-029 (calendários/eventos preservados) | 3.12.1 |
| SC-001 (0 dois ativos; recusa) | 3.1, 3.3, 3.7, 3.9, 3.10 |
| SC-002 (só Em planejamento com ativo) | 3.1 |
| SC-003 (criar Ativo sem ativo persiste) | 3.2 |
| SC-004 (ativação bloqueada com mensagem) | 3.3, 3.9 |
| SC-005 (ativar após encerrar) | 3.7 |
| SC-006 (bloqueio encerramento + lista) | 3.4, 3.10 |
| SC-007 (encerrar todas fechadas/sem turmas) | 3.5, 3.6 |
| SC-008 (data de término não encerra) | 3.8 |
| SC-009 (compreensão das mensagens) | 3.3, 3.4 (teste com usuários) |
| SC-010 (320px–desktop, dark mode, auditoria) | 3.5, 3.11 |
| SC-011 (0 permissões alteradas; regressão) | 3.12 |
