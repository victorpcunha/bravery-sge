# Research: Plano de Ensino — Fluxo de Acesso e Organização das Telas

**Feature**: `specs/048-plano-ensino-fluxo-telas/spec.md`

**Date**: 2026-12-07

**Status**: Completo — nenhum `NEEDS CLARIFICATION` pendente no Technical Context.

## Contexto da investigação

A feature não introduz tecnologia nova. As decisões abaixo resolvem pontos de integração com o que já existe: sistema de abas internas (keep-alive), componentes oficiais e Server Actions do módulo. Todas foram tomadas após leitura do código atual.

---

## R1 — Como o "Voltar" preserva os filtros da tela da turma

**Decisão**: reconstruir o destino com exatamente a mesma query string usada na abertura da turma (`?escola=...` apenas para superadmin e `?ano=...` sempre), de modo que `pathname + search` coincida com a chave da entrada da aba já aberta.

**Rationale**:
- O `TabProvider` identifica entradas por `` `${pathname}${search}` `` e, quando a chave existe, apenas foca a entrada (estado, filtros e scroll preservados).
- `abrirTurma` (listagem) já monta os parâmetros nesse formato.
- O `voltarHref` atual da tela do plano sempre inclui `escola`, o que gera uma chave diferente para usuários comuns e cria uma entrada nova, perdendo os filtros.

**Alternativas consideradas**:
- `router.back()`: no sistema de abas o histórico do navegador não corresponde à pilha de entradas; pode sair do módulo.
- Serializar filtros na URL: aumentaria a superfície de parâmetros e não é necessário, pois o estado já vive na entrada.

---

## R2 — Como o cadastro lê o contexto (`turma`, `ano`, `escola`)

**Decisão**: usar `useTabSearchParams()` para ler a query da entrada da aba.

**Rationale**:
- `useSearchParams()` global pode devolver a query de outra entrada ativa ou da URL do navegador, que não é a fonte de verdade das abas.
- Já existe precedente no módulo vizinho: `gestao-turmas/quadro-aulas/cadastro/page.tsx` usa `useTabSearchParams()`.
- O `Suspense` existente no arquivo continua necessário, pois o hook ainda depende de `useSearchParams` como fallback.

**Alternativas consideradas**:
- Receber `turma`/`ano` via `useTabParams()`: só funciona para segmentos de rota, não para query string.
- Contexto/estado global: introduziria novo padrão de estado, proibido pela Constituição X.

---

## R3 — Como apresentar Ano Letivo e Turma bloqueados

**Decisão**: `Input` do shadcn com `disabled`, `aria-label="Ano letivo (fixo)"` / `"Turma (fixa)"` e texto de apoio informando que a turma foi escolhida na etapa anterior.

**Rationale**:
- Há precedente aprovado no sistema: `comunicado-form.tsx` exibe o ano letivo como `Input disabled` com `aria-label "(fixo)"`.
- `Input disabled` comunica somente leitura sem sugerir uma lista de opções (como um `Select` desabilitado faria) e mantém a identidade visual de campo.
- `readOnly` manteria o foco e a aparência de campo editável; texto puro romperia o padrão de formulário.

**Alternativas consideradas**:
- `Select` desabilitado: sugere um controle de escolha bloqueado, mas ainda parece um dropdown.
- Texto puro: inconsistente com o card Identificação e com o restante dos formulários.

---

## R4 — Como obter o nome da turma sem listar turmas

**Decisão**: estender `getTurmaEtapaEnsino(turmaId)` para retornar `{ etapa_id, nome }`.

**Rationale**:
- A action já é chamada no salvamento e consulta `turmas` por id; incluir `nome` no `select` não adiciona consulta.
- Permite remover `listarTurmasDiario` do cadastro, que hoje carrega todas as turmas do ano apenas para alimentar um seletor que deixa de existir.
- Evita divergência de escopo: `listarTurmasDiario` filtra por vínculo de professor; uma turma fora do vínculo poderia não aparecer e o nome ficaria vazio.

**Alternativas consideradas**:
- Manter a listagem de turmas: custo desnecessário e risco de nome ausente.
- Criar action nova: duplicaria uma consulta simples já existente.
- Passar o nome por query string: dados exibidos vindos da URL, sem validação de escopo.

**Compatibilidade**: único chamador atual (o próprio cadastro). O retorno é aditivo (`etapa_id` preservado).

---

## R5 — Padrão de seleção de disciplinas e interdisciplinar

**Decisão**: reutilizar `ClickablePill` para o marcador "Plano interdisciplinar" e para cada disciplina, passando apenas `label={d.nome}`.

**Rationale**:
- `ClickablePill` já é o padrão oficial (`aria-pressed`, ícone `Check`, tokens, foco e estados).
- Remove a sigla/subcard do layout sem tocar na regra de seleção.
- Mantém acessibilidade por teclado sem implementação nova.

**Alternativas consideradas**:
- Manter checkbox e subcards: contraria o enunciado e o Design System.
- Criar pill específica do módulo: violaria a Constituição XI (reuso antes de criação).

---

## R6 — Card por período na tela do plano

**Decisão**: usar `PageSection variant="flush"` por período, com `title={`Plano de Aula - ${p}º Período`}` e `actions` contendo "Novo Plano de Aula".

**Rationale**:
- `PageSection` é o card oficial com título e ações alinhadas ao topo direito (`flex items-start justify-between`), exatamente o layout pedido.
- Evita compor manualmente `Card + CardHeader + CardTitle + CardContent` e mantém tipografia/tokens oficiais.
- O corpo `flush` (`p-0`) recebe um wrapper com padding para os cards de plano de aula existentes.

**Alternativas consideradas**:
- `Card` manual: duplicaria o padrão de cabeçalho da seção.
- `FormCard`: não expõe slot de ações no cabeçalho.

**Observação**: a lista interna continua usando `Card` por plano de aula (card dentro de card é aceitável aqui porque o externo é uma seção com cabeçalho e o interno é um item de conteúdo).

---

## R7 — Estado vazio sem duplicar a ação principal

**Decisão**: usar o `EmptyState` oficial sem `action`; a descrição orienta usar o botão do cabeçalho.

**Rationale**:
- Atende PE-501 (orientar o próximo passo) sem criar um segundo botão concorrente (PE-103/FR-005/FR-021).
- No card do período, a ação já está visível no cabeçalho do mesmo card.

**Alternativas consideradas**:
- Manter CTA no estado vazio: duplicaria a ação e reforçaria o problema relatado (botão "centralizado").

---

## R8 — Contexto obrigatório no cadastro

**Decisão**: bloquear a tela com `EmptyState` + "Voltar" quando `turma` ou `ano` não estiverem presentes; manter o estado já existente de superadmin sem escola.

**Rationale**:
- A spec define a turma como escolhida na etapa anterior (PE-101/FR-008); oferecer seletores editáveis reabriria um caminho paralelo.
- O estado vazio existente para superadmin usa exatamente esse padrão (ícone, título, descrição e ação "Voltar").

**Alternativas consideradas**:
- Manter os seletores como fallback: dois fluxos e risco de plano na turma errada.

---

## R9 — Nenhuma alteração de dados, permissões ou auditoria

**Decisão**: não alterar schema, actions de escrita, permissões ou auditoria.

**Rationale**:
- `criarPlanoEnsino` já valida `gestao-pedagogica.plano-ensino` (`editar`), grava `created_by/updated_by` e audita via `registrarPlano`.
- A feature só muda entrada (contexto bloqueado) e saída (cards/pills), não regras de persistência.

**Alternativas consideradas**:
- Nenhuma necessária; qualquer alteração de persistência estaria fora do escopo da spec.
