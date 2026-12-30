# Quickstart: Cópia Automática de Etapas e Subetapas ao Criar Novo Ano Letivo

**Feature**: `specs/067-copia-etapas-ano-letivo`  
**Date**: 2026-12-30

Roteiro de validação end-to-end. Não contém implementação; regras e contratos estão em [data-model.md](./data-model.md), [contracts/](./contracts/) e [spec.md](./spec.md).

## 1. Pré-requisitos

- **Migration a aplicar via SQL Editor do Supabase** (projeto sem CLI): `supabase-migrations/patch_copia_etapas_ano_letivo.sql` — substitui `academico_ano_letivo_criar` com a cópia transacional de etapas/subetapas. **Aplicar antes de testar/publicar.**
- Pré-requisitos de banco já existentes: `patch_ano_letivo_regras.sql` (spec 066), `patch_etapas_ensino_ano_letivo.sql` (coluna `ano_letivo_id` e constraint `UNIQUE(school_id, ano_letivo_id, etapa_codigo)`), `patch_etapas_ensino_consolidacao.sql` (spec 062).
- **Permissões**: nenhuma nova. A criação de ano letivo continua usando as permissões/escopo atuais (`exigirSessaoInterna` + `validarEscolaDaPessoa`).
- **Dados de teste** (ideal em escola de homologação):
  - Um ano letivo `ativo` (ex.: 2026) com etapas ativas/inativas e ao menos uma etapa com subetapas (ex.: Educação Infantil com "Maternal I", "Maternal II").
  - Uma escola sem etapas cadastradas em nenhum ano (para o cenário sem origem).
  - Opcional: outra escola com etapas (para isolamento) e um usuário Superadmin.

### 1.1 SQL de apoio (ambiente de teste)

```sql
-- 1) Conferir a RPC instalada com a cópia
select proname, pg_get_function_identity_arguments(oid) as args,
       pg_get_functiondef(oid) ilike '%copia_etapas%' as tem_copia
from pg_proc
where proname = 'academico_ano_letivo_criar';

-- 2) Anos da escola
select id, descricao, status, data_inicio, data_termino
from academico_anos_letivos
where school_id = '<SCHOOL_ID>'
order by data_inicio desc;

-- 3) Etapas e subetapas por ano (comparar origem x destino)
select al.descricao as ano, al.status, e.id, e.etapa_codigo, e.etapa_nome,
       e.etapa_tipo, e.ativa,
       (select count(*) from academico_subetapas s where s.etapa_ensino_id = e.id) as subetapas
from academico_etapas_ensino e
join academico_anos_letivos al on al.id = e.ano_letivo_id
where e.school_id = '<SCHOOL_ID>'
order by al.descricao, e.etapa_codigo;

-- 4) Subetapas de uma etapa
select s.id, s.nome, s.created_at
from academico_subetapas s
where s.etapa_ensino_id = '<ETAPA_ID>'
order by s.nome;

-- 5) Auditoria recente (ano letivo + cópia de etapas)
select created_at, pessoa_id, school_id, modulo, entidade, entidade_id,
       registro_nome, acao, dados_novos
from auditoria
where school_id = '<SCHOOL_ID>'
  and (entidade = 'academico_anos_letivos'
       or (modulo = 'Estrutura Acadêmica — Etapas' and registro_nome like 'Etapas copiadas%'))
order by created_at desc
limit 20;

-- 6) Simular falha na cópia (APENAS ambiente de teste; requer origem com subetapas)
create or replace function public.tmp_falha_copia() returns trigger language plpgsql as $$
begin
  raise exception 'falha simulada na cópia';
end; $$;
create trigger tmp_falha_copia_trigger
before insert on public.academico_subetapas
for each row execute function public.tmp_falha_copia();
-- Após testar a criação (deve falhar), remover:
-- drop trigger tmp_falha_copia_trigger on public.academico_subetapas;
-- drop function public.tmp_falha_copia();
```

> Em ambiente real, alterar dados apenas pela interface (ou reverter ajustes manuais após o teste). A migration é idempotente (`CREATE OR REPLACE FUNCTION`).

## 2. Comandos de verificação

```bash
npx tsc --noEmit
npx eslint src/lib/etapas-copia.ts src/lib/actions/calendarios.ts "src/app/(app)/gestao-academica/estrutura-academica/TabCalendarios.tsx"
npx next build
npx next dev -p 3001
```

**Esperado**: `tsc` sem erros; eslint sem achados novos (apenas baseline pré-existente em arquivos antigos); `next build` verde; aplicação em `http://localhost:3001`.

### 2.1 Smoke dos helpers puros (`src/lib/etapas-copia.ts`)

Executar em Node (ou `npx tsx`, conforme disponibilidade), sem banco:

- `copiaEtapasVazia()` → `{ origemId: null, origemDescricao: null, etapas: [] }`.
- `normalizarCopiaEtapasRpc(null)` / `undefined` / `'x'` → resumo vazio, sem lançar exceção.
- `normalizarCopiaEtapasRpc({ origem_id:'a1', origem_descricao:'2026', etapas:[{ id:'e1', etapa_codigo:1, etapa_nome:'Creche', etapa_tipo:'infantil', ativa:true, subetapas:[{id:'s1',nome:'Maternal I'}] }] })` → `origemId:'a1'`, `origemDescricao:'2026'`, 1 etapa, `codigo:1`, 1 subetapa.
- `contarEtapasCopiadas` / `contarSubetapasCopiadas` → contagens corretas (0 para vazio; soma das subetapas de todas as etapas).
- `mensagemCriacaoAnoComCopiaEtapas('2027', vazio)` → contém `Nenhuma etapa de ensino foi copiada`.
- `mensagemCriacaoAnoComCopiaEtapas('2027', 1 etapa sem subetapa, origem '2026')` → `Ano letivo criado! 1 etapa copiada de 2026.`
- `mensagemCriacaoAnoComCopiaEtapas('2027', 3 etapas e 2 subetapas, origem '2026')` → `Ano letivo criado! 3 etapas e 2 subetapas copiadas de 2026.`
- `mensagemCriacaoAnoComCopiaEtapas('2027', 1 etapa e 1 subetapa, origem '2026')` → `Ano letivo criado! 1 etapa e 1 subetapa copiadas de 2026.`
- `MENSAGEM_ERRO_CRIACAO_ANO_COM_COPIA` contém `Nenhuma alteração foi salva` e `Tente novamente`.

## 3. Cenários

### 3.1 Criação de ano em planejamento copia etapas e subetapas do ano ativo (P1)

Pré-requisito: escola com `2026` ativo contendo etapas ativas/inativas e subetapas; sem ano em planejamento.

1. Abrir **Gestão Acadêmica > Estrutura Acadêmica > Calendários** e clicar em **Novo Ano Letivo**.
2. Criar `2027` com datas válidas (situação **Em planejamento**).
3. Conferir o toast: `Ano letivo criado! {E} etapas e {S} subetapas copiadas de 2026.` (ou sem subetapas, se for o caso).
4. Abrir **Estrutura Acadêmica > Etapas** e selecionar o ano `2027`: conferir que todas as etapas e subetapas do `2026` aparecem com os mesmos nomes, códigos INEP e situação (Ativa/Inativa).
5. Conferir no SQL (1.1 #3): `2027` tem a mesma quantidade de etapas do `2026`, com `ativa` preservado; `2026` permanece inalterado (mesmos IDs e `updated_at`).

**Esperado**: FR-001–FR-005, FR-012, FR-023; SC-001, SC-002; US1 cenários 1–2.

### 3.2 Criação de ano diretamente como "Ativo" copia do ano anterior (P1)

Pré-requisito: escola sem ano ativo, com um ano anterior (ex.: `2025` encerrado ou `2026` em planejamento) contendo etapas.

1. Criar um novo ano escolhendo situação **Ativo** (opção disponível sem ano ativo).
2. Conferir que o ano é salvo como `ativo` e o toast informa as etapas/subetapas copiadas do ano anterior.
3. Abrir **Etapas** no novo ano e confirmar as etapas/subetapas copiadas.

**Esperado**: FR-005, FR-008, FR-009; SC-001; US1 cenário 3; US3 cenário 2.

### 3.3 Remoção/ajuste no novo ano não afeta o ano de origem (P1)

Pré-requisito: cenário 3.1 concluído (2026 ativo; 2027 com cópias).

1. Em **Etapas**, ano `2027`, desativar uma etapa que está ativa no `2026`.
2. Excluir (ou editar o nome de) uma subetapa copiada.
3. Voltar o filtro para `2026`: conferir que a etapa continua ativa e a subetapa continua existente com o nome original.
4. Conferir no SQL (1.1 #3/#4): IDs e `updated_at` do `2026` inalterados; alterações apenas nos registros do `2027`.

**Esperado**: FR-004, FR-012–FR-014; SC-003; US2 cenários 1–2, 4.

### 3.4 Cópia futura reflete a configuração atual do ano (P1)

Pré-requisito: `2027` em planejamento com a etapa X desativada e a subetapa Y removida (cenário 3.3); `2026` ativo (cenário sem planejamento pendente é necessário para criar outro ano — em ambiente de teste, encerrar/ajustar conforme regras ou usar outra escola preparada).

1. Tornar o `2027` a referência (ex.: encerrar `2026`, ativar `2027`; ou em ambiente de teste usar uma escola com `2027` ativo).
2. Criar `2028` (em planejamento).
3. Abrir **Etapas** no `2028`: a etapa X deve constar como **Inativa** e a subetapa Y **não** deve existir; os demais itens vêm conforme o `2027`.

**Esperado**: FR-013, FR-015; SC-007; US2 cenário 3.

### 3.5 Regras de origem (fallback, ativo vazio, sem etapas) (P2)

1. **Sem ano ativo**: escola sem ano ativo, com dois anos anteriores com etapas (ex.: `2025` encerrado com 2 etapas e `2026` planejamento com 5 etapas) → criar novo ano; conferir que as 5 etapas do ano de `data_inicio` mais recente são copiadas.
2. **Ativo sem etapas**: escola com ano `ativo` sem etapas e ano anterior com etapas → criar novo ano; conferir que a cópia usa o ano anterior com etapas (não sai vazio).
3. **Sem nenhuma etapa**: escola nova, sem etapas em nenhum ano → criar ano; conferir toast `Ano letivo criado! Nenhuma etapa de ensino foi copiada (não há etapas configuradas em anos anteriores).`; nenhum erro; ano criado; Etapas vazias como hoje.

**Esperado**: FR-008–FR-010, FR-020; SC-006; US3 cenários 1–4.

### 3.6 Estado ativo/inativo e subetapas preservados (P2)

Pré-requisito: origem com etapas ativas e inativas, e subetapas em etapas de diferentes tipos (Infantil, Multietapa, EJA).

1. Criar novo ano e comparar SQL (1.1 #3/#4) origem × destino.
2. Conferir que etapas inativas permanecem inativas, que todas as subetapas foram copiadas com os mesmos nomes e que a relação etapa→subetapa está correta (cada subetapa aponta para a etapa correspondente do novo ano).

**Esperado**: FR-002–FR-003; SC-001, SC-004; US1 cenário 4.

### 3.7 Isolamento entre escolas (P2)

Pré-requisito: duas escolas com etapas configuradas; usuário Superadmin.

1. Selecionar a Escola A e criar um ano letivo.
2. Conferir que as etapas copiadas têm exatamente os códigos/nomes da Escola A (SQL 1.1 #3 com `school_id` da Escola A e da Escola B).
3. Conferir que nenhum registro da Escola B foi criado/alterado.

**Esperado**: FR-011; SC-003, SC-004; US3 cenário 5.

### 3.8 Atomicidade: falha na cópia não cria ano parcial (P2)

Pré-requisito: origem com etapas e ao menos 1 subetapa; ambiente de teste; sem ano em planejamento na escola.

1. Aplicar o SQL 1.1 #6 (trigger que falha no insert de subetapas).
2. Pela interface, tentar criar um novo ano letivo (preencha dados válidos e salve).
3. Conferir: toast de erro com `Não foi possível criar o ano letivo e copiar as etapas de ensino. Nenhuma alteração foi salva. Tente novamente.`; modal permanece aberto; ano não aparece na lista.
4. Conferir SQL: nenhum ano novo na tabela; nenhuma etapa/subetapa com o `ano_letivo_id` desse ano; nenhuma auditoria de sucesso.
5. Remover o trigger/função (SQL 1.1 #6 comentado) e repetir a criação: deve concluir com sucesso e copiar etapas/subetapas.

**Esperado**: FR-016, FR-017, FR-019; SC-005; US4 cenário 2.

### 3.9 Retentativa e prevenção de duplicidade (P2)

1. Com um ano em planejamento já criado (com etapas copiadas), tentar criar outro ano em planejamento pela tela/RPC: deve ser recusado pela regra existente (`ano_planejamento_existente`), sem alterar etapas/subetapas ou duplicar registros.
2. Conferir SQL: para cada ano, no máximo uma linha por `etapa_codigo` (`group by ano_letivo_id, etapa_codigo having count(*) > 1` vazio).
3. Opcional (SQL de teste): inserir manualmente uma etapa com um código existente no novo ano e chamar a RPC em uma situação que force o `ON CONFLICT`; a etapa existente é preservada e nenhuma subetapa duplicada é criada.

**Esperado**: FR-018; SC-004; edge de duplicidade/retentativa.

### 3.10 Outras operações não disparam cópia (P2)

1. **Ativar** o ano em planejamento: nenhuma nova etapa/subetapa é criada (o ano já tinha as suas desde a criação).
2. **Encerrar** o ano ativo (com turmas fechadas): nenhuma etapa criada/alterada.
3. **Reativar** ano encerrado: nenhuma cópia.
4. **Editar** ano (descrição/datas): nenhuma cópia.
5. Conferir SQL 1.1 #3: contagens por ano inalteradas após essas operações.

**Esperado**: FR-007; SC-003; US3/FR-007.

### 3.11 Interface: toast, tela de Etapas, responsividade e dark mode (P2)

1. Em `1366×768`, `768` e `320 px`: criar ano com cópia e conferir que o toast exibe o texto correto, sem rolagem horizontal e sem cortar a mensagem (quebra de linha).
2. Conferir que a tela de Etapas do novo ano exibe os grupos/etapas/subetapas copiados como no ano de origem, com switches no estado correto e botões de subetapa operantes.
3. Alternar para dark mode (`.dark`) e conferir contraste do toast e da tela de Etapas.
4. Operar por teclado: abrir modal "Novo Ano Letivo", preencher, salvar, navegar na tela de Etapas e alterar uma etapa copiada (teclado/espaço no switch).

**Esperado**: FR-020, FR-023, FR-024; SC-008, SC-010; PE-601/602/901.

### 3.12 Regressão e preservação (P2)

1. **Calendários/Eventos**: criar/editar/excluir calendário e evento em ano novo (com etapas copiadas) e em ano antigo continuam funcionando.
2. **Regras da spec 066**: criação em planejamento com ativo existente; bloqueio de ativação com outro ativo; encerramento com turmas abertas/fechadas; data de término não altera situação — tudo inalterado.
3. **Excluir ano**: a regra existente de pendências permanece; um ano com etapas copiadas exibe a dependência "Etapas de ensino" e o bloqueio de exclusão (comportamento preservado — a escola pode ativar/usar o ano). Ano sem nenhuma dependência (ex.: escola sem origem) continua excluível como antes.
4. **Auditoria**: conferir em `/auditoria` o registro de criação do ano (`Estrutura Acadêmica — Anos Letivos` → `academico_anos_letivos`) e o registro consolidado da cópia (`Estrutura Acadêmica — Etapas` → `academico_etapas_ensino`, `Etapas copiadas — 2027`) com usuário, escola, data/hora e `dados_novos` contendo origem e itens copiados.
5. **Permissões**: usuário sem acesso/permissão de criação continua bloqueado; nenhum recurso novo; sessão inválida recusada por `exigirSessaoInterna`; escola de terceiros recusada por `validarEscolaDaPessoa`.
6. **Superadmin**: com unidade selecionada, criar ano copia apenas daquela escola (cenário 3.7).

**Esperado**: FR-021, FR-022, FR-025, FR-026; SC-009, SC-010.

## 4. Matriz de rastreabilidade

| Critério / FR | Cenários |
|---------------|----------|
| FR-001–FR-005 (cópia automática, etapas/subetapas, independência, planejamento/ativo) | 3.1, 3.2, 3.6 |
| FR-006–FR-007 (sem passo extra; não copiar em outras operações) | 3.10, 3.11, 3.12.2 |
| FR-008–FR-011 (origem: ativo, fallback, sem origem, mesma escola) | 3.2, 3.5, 3.7 |
| FR-012 (origem não é alterada) | 3.1, 3.3, 3.4 |
| FR-013–FR-015 (independência, remoção nas configurações, cópia futura reflete atual) | 3.3, 3.4, 3.6 |
| FR-016–FR-019 (atomicidade, erro, sem duplicidade, autoritativo) | 3.8, 3.9 |
| FR-020 (feedback de quantidades / sem origem) | 3.1, 3.5, 3.11 |
| FR-021–FR-022 (auditoria, permissões) | 3.7, 3.12.4–5 |
| FR-023–FR-025 (etapas visíveis, responsividade/dark mode, preservação) | 3.1, 3.11, 3.12 |
| FR-026 (só etapas/subetapas; sem turmas/matrizes/calendários) | 3.1, 3.6, 3.12.1 |
| SC-001 / SC-002 (100% cópia fiel; zero configuração manual) | 3.1, 3.2, 3.6 |
| SC-003 (origem intacta) | 3.3, 3.7 |
| SC-004 / SC-005 (sem duplicatas; sem estado parcial) | 3.8, 3.9 |
| SC-006 (sem origem → vazio sem erro) | 3.5 |
| SC-007 (cópia futura reflete alterações) | 3.4 |
| SC-008 (operação única + retorno imediato) | 3.1, 3.11 |
| SC-009 (auditoria completa; origem não auditada como alterada) | 3.1, 3.12.4 |
| SC-010 (sem regressão/permissões) | 3.12 |
