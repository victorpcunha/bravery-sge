# Quickstart: Bloqueio de Criação e Cópia de Turmas em Ano Letivo Não Ativo

**Feature**: `specs/064-turmas-ano-planejamento`
**Date**: 2026-12-30

Roteiro de validação end-to-end. Não contém implementação; regras e contratos estão em [data-model.md](./data-model.md), [contracts/](./contracts/) e [spec.md](./spec.md).

## 1. Pré-requisitos

- **Nenhuma migration** a aplicar. A feature usa dados já existentes (`academico_anos_letivos.status`).
- **Permissões**: o recurso `gestao-turmas.turmas` já existe. Ter perfis de teste com:
  - **Operador completo**: `gestao-turmas.turmas` com `criar` e `visualizar`.
  - **Operador sem criação**: `gestao-turmas.turmas` somente `visualizar` (para conferir que "Copiar Turmas" não aparece e que a criação é recusada no sistema).
  - **Superadmin** com mais de uma Unidade Escolar (para troca de escola e visão agregada).
- **Dados de teste** (preferencialmente em escola de homologação):
  - Um ano letivo **ativo** com data de início e término definidos (ex.: 2026 — Ativo).
  - Um ano letivo **em planejamento** (ex.: 2027 — Em planejamento), sem turmas.
  - Opcionalmente um ano letivo **encerrado** (ex.: 2025 — Encerrado), com ou sem turmas.
  - Turmas cadastradas no ano ativo (ex.: 3 turmas) para validar o fluxo normal.
  - Opcionalmente (cenário 3.5) uma turma legada no ano em planejamento, criada manualmente via SQL apenas no ambiente de teste e removida depois.

### 1.1 SQL de apoio (ambiente de teste)

```sql
-- Conferir anos letivos da escola e situação
select id, descricao, status, data_inicio, data_termino
from academico_anos_letivos
where school_id = '<SCHOOL_ID>'
order by descricao desc;

-- (Opcional, cenário 3.5) criar turma legada no ano em planejamento para testar o aviso
insert into turmas (school_id, ano_letivo_id, nome, tipo_mediacao, capacidade_alunos)
values ('<SCHOOL_ID>', '<ANO_PLANEJAMENTO_ID>', 'TURMA LEGADA TESTE', 'Presencial', 30);

-- Remover a turma de teste depois
delete from turmas
where school_id = '<SCHOOL_ID>'
  and ano_letivo_id = '<ANO_PLANEJAMENTO_ID>'
  and nome = 'TURMA LEGADA TESTE';
```

> Em ambiente real, alterar status de anos letivos somente pela tela de Calendários/Anos Letivos (ou reverter qualquer ajuste manual após o teste).

## 2. Comandos de verificação

```bash
npx tsc --noEmit
npx eslint src/lib/turmas-contexto.ts src/lib/actions/turmas.ts "src/app/(app)/gestao-turmas/turmas/page.tsx"
npx next build
npx next dev -p 3001
```

**Esperado**: `tsc` sem erros; eslint sem novos achados além dos pré-existentes do projeto (regra de `any`/`set-state-in-effect` em arquivos antigos); `next build` verde; aplicação em `http://localhost:3001`.

### 2.1 Smoke dos helpers puros (`src/lib/turmas-contexto.ts`)

Executar em Node (ou via `npx tsx` conforme disponibilidade do ambiente):

- `formatarOpcaoAnoLetivo({ descricao: '2027', status: 'planejamento' })` → `2027 — Em planejamento`.
- `podeCriarTurmasNoAno('ativo')` → `true`; `'planejamento'` → `false`; `'encerrado'` → `false`; `null`/desconhecido → `false`.
- `montarBloqueioAnoLetivo({ ano: { descricao: '2026', status: 'ativo' }, anoAtivoDescricao: '2026' })` → `null`.
- `montarBloqueioAnoLetivo({ ano: { descricao: '2027', status: 'planejamento' }, anoAtivoDescricao: '2026' })` → título `Ano letivo em planejamento` e descrição citando 2027 (em planejamento), 2026 (encerrar) e 2027 (ativar).
- `montarBloqueioAnoLetivo({ ano: { descricao: '2027', status: 'planejamento' }, anoAtivoDescricao: null })` → descrição orientando ativar o ano letivo (sem citar ano ativo).
- `montarBloqueioAnoLetivo({ ano: { descricao: '2025', status: 'encerrado' }, anoAtivoDescricao: '2026' })` → título `Ano letivo encerrado` e descrição orientando selecionar o ano ativo (2026).
- `normalizarSituacaoAno(undefined)` → `'encerrado'` (bloqueio defensivo).

## 3. Cenários

### 3.1 Ano em planejamento sem turmas (cenário principal)

1. Entrar como **Operador completo** e abrir **Gestão de Turmas > Turmas**.
2. Conferir no filtro de Ano Letivo as opções com situação (ex.: `2027 — Em planejamento`, `2026 — Ativo`, `2025 — Encerrado`).
3. Selecionar o ano em planejamento (ex.: 2027).
4. Conferir:
   - A lista fica vazia e **não** exibe o estado "Nenhuma turma cadastrada"/"Clique em Nova Turma".
   - Os botões **Nova Turma** e **Copiar Turmas** não aparecem em nenhum lugar.
   - É exibido o estado bloqueado com título **Ano letivo em planejamento** e descrição informando que o ano letivo 2027 está em planejamento e que novas turmas só podem ser criadas ou copiadas depois que o ano letivo ativo (2026) for encerrado e o ano letivo 2027 for ativado.
   - O gatilho do filtro mostra `2027 — Em planejamento`.

**Esperado**: nenhuma ação de criação/cópia disponível e motivo visível (FR-001, FR-003, FR-005, FR-008).

### 3.2 Ano em planejamento sem ano ativo e ano encerrado

1. Em ambiente de teste, deixar a escola sem ano ativo e com um ano em planejamento (via Calendários/Anos Letivos).
2. Selecionar o ano em planejamento na tela de Turmas.
   - **Esperado**: estado bloqueado com título **Ano letivo em planejamento** e descrição sem citar ano ativo, orientando ativar o ano letivo para criar/copiar turmas (edge case / FR-005c).
3. Em ambiente de teste, criar/selecionar um ano encerrado sem ano ativo e selecioná-lo no filtro.
   - **Esperado**: estado bloqueado com título **Ano letivo encerrado** e descrição orientando ativar um ano letivo, sem mencionar ano ativo inexistente; ações ocultas (FR-006, SC-002).

### 3.3 Ano ativo — fluxo normal preservado

1. Selecionar o ano ativo (ex.: 2026) no filtro (ou recarregar a tela, que usa o ano ativo por padrão).
2. Conferir:
   - Com turmas: "Copiar Turmas" (se `podeCopiar`) e "Nova Turma" aparecem nas ações do cabeçalho; o fluxo normal da spec 063 permanece.
   - Sem turmas: estado vazio atual com "Copiar Turmas" e "Nova Turma".
   - Clicar em "Nova Turma": modal abre com Ano Letivo = 2026, bloqueado; salvar uma turma cria normalmente e a listagem atualiza.
   - Clicar em "Copiar Turmas": alerta/fluxo de cópia da spec 063 inalterado (com êxito quando houver ano encerrado e ativo).

**Esperado**: nenhuma regressão no ano ativo (FR-004, SC-006).

### 3.4 Busca e filtro de tipo no ano bloqueado

1. Selecionar o ano em planejamento.
2. Digitar um termo na busca e alternar o filtro de Tipo (Todos/Curricular/AEE/Atividade Complementar).

**Esperado**: o estado bloqueado permanece com título/descrição do motivo; não aparece "Nenhuma turma encontrada para a busca" nem botões de ação (FR-009/FR-010). Ao selecionar o ano ativo, a busca digitada continua aplicada e a listagem responde normalmente (FR-009).

### 3.5 Ano em planejamento com turma legada (listagem não vazia)

1. Inserir a turma legada de teste no ano em planejamento (SQL §1.1) e selecionar esse ano no filtro.
2. Conferir:
   - A tabela lista a turma legada.
   - Acima/junto à listagem aparece o aviso (`role="status"`) com o título/descrição do bloqueio.
   - "Nova Turma" e "Copiar Turmas" continuam ausentes nas ações do cabeçalho.
   - As ações de linha existentes (editar/excluir, sujeitas às regras atuais de turma fechada) não foram alteradas.
3. Remover a turma de teste depois.

**Esperado**: motivo visível mesmo com lista não vazia; nenhuma ação de criação/cópia (FR-003, FR-007, edge case).

### 3.6 Validação no sistema — criação em ano não ativo

1. Com o ano ativo selecionado, abrir "Nova Turma" e preencher os campos mínimos.
2. Em outra aba (Calendários/Anos Letivos), alterar o status do ano ativo para **encerrado** (ou **planejamento**) e salvar.
3. Voltar à aba do modal e clicar em Salvar.

**Esperado**: o sistema recusa com mensagem clara (toast contendo "Turmas só podem ser criadas em um ano letivo ativo.") e nenhuma turma é criada (`turmas` sem novo registro e sem auditoria de criação). Reverter o status depois do teste (FR-012/FR-013).

> Alternativa técnica: chamar `createTurma` com `ano_letivo_id` de um ano em planejamento/encerrado (ou de outra escola) e confirmar a rejeição com a mesma mensagem, sem inserts.

### 3.7 Ativação do novo ano — bloqueio desaparece

1. Com o filtro no ano em planejamento (2027), em Calendários/Anos Letivos: encerrar o ano ativo (2026) e ativar 2027.
2. Voltar à aba de Turmas (reativar a aba, sem recarregar a página) ou trocar o filtro e voltar.

**Esperado**: ao reativar a aba, o contexto de anos é recarregado; o filtro passa a exibir `2027 — Ativo`; o bloqueio/motivo desaparece e "Copiar Turmas" (se aplicável) e "Nova Turma" reaparecem; "Nova Turma" abre o modal com Ano Letivo = 2027 (FR-020 / US2 cenário 5). Reverter o cenário conforme necessário no ambiente de teste.

### 3.8 Cópia de Turmas — destino não ativo recusado

1. No ano ativo, abrir o fluxo "Copiar Turmas" e confirmar uma cópia (origem: ano encerrado; destino: ano ativo) — deve funcionar como na spec 063 (SC-006).
2. Em outra aba, encerrar o ano ativo antes de confirmar a cópia no modal aberto e então confirmar.

**Esperado**: `copiarTurmas` recusa com `O ano letivo de destino precisa estar ativo para receber as turmas.` e nenhuma turma é criada; o modal exibe o erro e permite fechar/retentar (FR-014).

### 3.9 Superadmin — troca de escola e visão agregada

1. Entrar como **Superadmin**, abrir Turmas e selecionar a Escola A com um ano em planejamento no filtro → bloqueio e motivo exibidos.
2. Trocar para a Escola B (com ano ativo selecionado/padrão) → o filtro de ano é limpo, o contexto recarrega e o bloqueio/motivo da Escola A não aparece; ações da Escola B aparecem conforme o contexto dela.
3. Selecionar "Todas as escolas" (visão agregada) e clicar em "Copiar Turmas" (se exibido) → permanece o alerta "Selecione uma Unidade Escolar específica para copiar turmas." da spec 063, sem bloqueio de ano indevido.

**Esperado**: isolamento por escola e comportamento agregado preservado (FR-017, FR-020, SC-010).

### 3.10 Permissões

1. Entrar com **Operador sem criação** e abrir Turmas no ano ativo: "Copiar Turmas" não aparece (regra da spec 063); "Nova Turma" mantém o comportamento atual e, se acionada, a criação é recusada pelo sistema.
2. Selecionar um ano em planejamento com esse perfil: "Nova Turma" e "Copiar Turmas" ficam ocultos e o motivo é exibido.
3. Entrar com **Operador completo** em um ano em planejamento: mesmas ações ocultas e mesmo motivo.

**Esperado**: nenhuma regra de permissão alterada; bloqueio por situação vale para todos (FR-016, SC-006).

### 3.11 Troca de filtro e estado sem recarregar

1. Em um ano em planejamento, trocar o filtro para o ano ativo e de volta para o planejamento, várias vezes.
2. Observar o console/rede: não deve haver requisições extras apenas por causa da troca de situação (a lista recarrega por causa do filtro de turmas, como hoje).

**Esperado**: ações e mensagem aparecem/somem imediatamente na troca de filtro; bloqueio não depende de recarregar a página (FR-009, SC-007).

### 3.12 Responsividade, acessibilidade e dark mode

1. Abrir a tela em 320 px, 360 px, 390 px, 768 px e 1366 px no ano em planejamento (vazio e com turma legada).
2. Conferir: sem rolagem horizontal; mensagem/aviso legíveis com quebra de linha; filtro e botões operáveis por teclado; leitor de tela anuncia título/descrição do estado bloqueado e o aviso (`role="status"`); situação do ano lida como texto no filtro.
3. Alternar para dark mode (classe `dark` no `<html>`) e conferir contraste do aviso/estado vazio usando apenas tokens.
4. Com o ano ativo, conferir que os botões continuam com área de toque adequada e layout inalterado.

**Esperado**: FR-018/FR-019, SC-009, PE-601/602/901/904.

## 4. Matriz de rastreabilidade

| Critério | Cenários |
|----------|----------|
| SC-001 | 3.1, 3.4, 3.5 |
| SC-002 | 3.2 (passo 3 — ano encerrado) |
| SC-003 | 3.1, 3.2, 3.5 |
| SC-004 | 3.6 |
| SC-005 | 3.8 |
| SC-006 | 3.3, 3.8, 3.10 |
| SC-007 | 3.11 |
| SC-008 | 3.1 (revisão de texto com usuário) |
| SC-009 | 3.12 |
| SC-010 | 3.3, 3.9, 3.11 |
| FR-001..FR-020 | 3.1–3.12 |
