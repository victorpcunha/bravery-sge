# Implementation Plan: Gestão de Uniformes — Aba no Cadastro do Aluno e Entrega de Uniformes

**Branch**: `053-gestao-uniformes` | **Date**: 2026-12-14 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/053-gestao-uniformes/spec.md`

## Summary

Entregar o controle de uniformes em dois pilares:

1. **Aba Uniformes no cadastro de usuário**, visível somente quando o Tipo do Usuário inclui Aluno, posicionada após Endereço, com pills de seleção única para os tamanhos de Camisa e Calça (campos opcionais). Os tamanhos ficam no cadastro do aluno como padrão para entregas, são auditados e não participam do Censo Escolar.
2. **Tela "Entrega de Uniformes" em Gestão Acadêmica**, no padrão visual de Alunos Matriculados, com card de filtros (Unidade Escolar só Superadmin; Ano Letivo ativo pré-selecionado e obrigatório; Turma obrigatória; Aluno em combobox opcional), lista de alunos em sanfona (apenas um expandido por vez) com totais acumulados de Camisa e Calça antes de expandir, formulário de nova entrega (tamanho + quantidade por grupo), histórico expansível por aluno e ações de editar/excluir condicionadas a permissão. Cada registro é uma linha nova, isolada por ano letivo, com profissional/data/hora e auditoria.

A abordagem técnica é: (1) adicionar duas colunas opcionais e validadas em `people` para o tamanho padrão (`uniforme_camisa`, `uniforme_calca`) e criar a tabela `academico_uniformes_entregas` com checks de integridade e índice por escola/ano/aluno; (2) criar um módulo neutro `src/lib/uniformes.ts` com opções oficiais, tipos, validação e normalização compartilhadas entre cliente e servidor; (3) criar `src/lib/actions/uniformes.ts` com actions de leitura/escrita validadas por permissão e escopo de escola, com auditoria em toda escrita; (4) integrar a aba no `PessoaForm` reutilizando `ClickablePill` e o salvamento/auditoria já existentes de `updatePerson` (com validação server-side dos valores); (5) criar a tela e componentes reutilizando `useListagem`, `Accordion` (single), `ClickablePill`, `Popover`/`Command`, `Dialog`, `ConfirmDialog`, `EmptyState` e o padrão de listagem/filtros existente; (6) registrar o recurso `gestao-academica.entrega-uniformes`, o item no submenu Gestão Acadêmica, o módulo de aba e a rota. Não há novas dependências npm.

## Technical Context

**Language/Version**: TypeScript 5.x + React 19.2, Next.js 16.2.4 (App Router, conforme `node_modules/next/dist/docs/`)

**Primary Dependencies**: Next.js, React, shadcn/ui (Radix), Tailwind CSS v4, `getSupabaseAdmin()` (service role), Sonner, lucide-react. Nenhuma dependência nova.

**Storage**: PostgreSQL (Supabase). Duas migrations em `supabase-migrations/`, aplicadas manualmente via SQL Editor:
- `uniformes.sql`: colunas `uniforme_camisa`/`uniforme_calca` em `people` (nullable + CHECK das listas oficiais); tabela `academico_uniformes_entregas` (empresa/escola, ano letivo, aluno, quantidades/tamanhos normalizados, profissional, timestamps), checks e índices.
- `patch_recursos_uniformes.sql`: seed do recurso `gestao-academica.entrega-uniformes` (sem auto-grant; gestor libera em Perfis e Permissões).

**Testing**: `npx tsc --noEmit`, `npx next build`, `npx eslint` nos arquivos novos/alterados; QA manual guiado por [quickstart.md](./quickstart.md) (o projeto não possui suíte automatizada).

**Target Platform**: Web — desktop predominante 1366×768, responsivo de 320 px a telas maiores, sem rolagem horizontal.

**Project Type**: Web application single project (Next.js full-stack: Server Actions + client components).

**Performance Goals**: lista de alunos com totais de uma turma (~40 alunos) em até 2 s; histórico de um aluno sob demanda em até 1 s; registro/edição/exclusão refletidos na tela em até 1 s; troca de filtros sem chamadas por tecla no combobox de aluno (busca local).

**Constraints**: permissão e escopo de escola validados no servidor em toda action; `pessoaId` obrigatório; auditoria em toda escrita (best-effort); tokens de design (zero hex); sem rolagem horizontal em 320–1440 px; sem alteração no Censo Escolar; 1 módulo de aba para a tela; nenhuma escrita em tabelas de outros módulos além de `people` (tamanhos padrão) e da nova tabela de entregas.

**Scale/Scope**: ~40 alunos por turma; poucas entregas por aluno/ano (centenas por turma no pior caso); 1 tela nova + 1 aba no cadastro de usuário; 2 migrations; 8 actions; 1 helper neutro; ~7 componentes novos; 0 novas dependências.

## Constitution & Product Experience Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Constitution

| Princípio | Conformidade |
|-----------|--------------|
| I. Server Actions First | Toda leitura e escrita de uniformes ocorre em `src/lib/actions/uniformes.ts` (`'use server'`); o módulo `src/lib/uniformes.ts` é neutro (sem `'use server'`) e contém apenas constantes, tipos, validação e normalização puras. Nenhuma API Route. |
| II. Security First | Todas as actions recebem `pessoaId`, validam permissão (`validarPermissaoServer`: `visualizar`, `criar`, `editar`, `excluir`) e escopo de escola (`validarEscolaDaPessoa`); o servidor valida escola/ano/turma/aluno e regras de negócio, sem confiar no cliente. |
| III. Multi-Tenant by Design | Toda consulta e escrita filtra por `school_id`; superadmin escolhe a unidade; usuário de escola só opera a própria escola; turma/ano/aluno são validados contra a escola informada. Entregas e tamanhos são isolados por escola. |
| IV. Design Tokens | Apenas tokens (`bg-card`, `bg-muted`, `text-foreground`, `text-muted-foreground`, `border-border`, `bg-primary/10`, etc.) e componentes oficiais; zero hexadecimal. |
| V. Dark Mode | Uso exclusivo de tokens; pills, accordion, cards de histórico e diálogos herdam variáveis do tema. |
| VI. shadcn/ui | Reutiliza `Accordion`, `ClickablePill`, `Popover`/`Command`, `Dialog`, `AlertDialog` via `ConfirmDialog`, `Input`, `Label`, `Button`, `Select`, `EmptyState`, `PageSection`, `PageHeader`, `PageContainer`. Nenhum controle nativo estilizado manualmente. |
| VII. Migrations | Duas migrations em `supabase-migrations/`: estrutura (`uniformes.sql`) e seed de recurso (`patch_recursos_uniformes.sql`). Sem alteração manual de schema. |
| VIII. Auditability | Registro, edição e exclusão de entregas e alterações automáticas de tamanho padrão geram auditoria com profissional, data/hora, escola, aluno, valores anteriores e novos. Alterações na aba Uniformes entram no diff da auditoria de `updatePerson` (módulo Usuários). |
| IX. Feature-Based | `src/lib/uniformes.ts`, `src/lib/actions/uniformes.ts`, `src/components/uniformes/`, `src/app/(app)/gestao-academica/entrega-uniformes/`, e componente da aba em `src/components/usuarios/` integrado ao `PessoaForm`. |
| X. No New Patterns | Nenhuma lib nova; reutiliza `useListagem`, `criarFilaSalvamento`/padrão de salvamento, `ClickablePill`, `Accordion`, combobox Popover/Command, `ConfirmDialog`, padrões de listagem/filtros e auditoria existentes. |
| XI. Design System First | Layout de listagem/filtros no padrão de Alunos Matriculados; sanfona, histórico e formulário seguem hierarquia, tokens, foco visível, estados oficiais e responsividade sem rolagem horizontal. |

Nenhuma violação; nenhuma exceção necessária. Ver **Complexity Tracking**.

### Product Experience

| Princípio | Decisão de implementação |
|-----------|--------------------------|
| PE-101 | A aba tem objetivo único de cadastrar tamanhos padrão; a tela tem objetivo único de registrar/consultar entregas de uniformes de uma turma/aluno. |
| PE-102 | Aba nomeada "Uniformes" após Endereço; tela com `PageHeader` "Entrega de Uniformes" e descrição "Registre e acompanhe as entregas de uniformes dos alunos"; filtros antes da lista. |
| PE-103 | "Registrar entrega" é a ação principal ao final do item expandido; Editar/Excluir ficam no histórico como ações secundárias; exclusão é destrutiva e confirmada. |
| PE-201 | No item recolhido, nome do aluno e totais de Camisa e Calça são a informação principal; formulário, histórico e ações são detalhamento. |
| PE-202 | Card de filtros acima do card de alunos; totais visíveis sem expandir; aluno e filtros acima da dobra em 1366×768. |
| PE-203 | Totais por grupo em destaque com `tabular-nums` em chips/indicadores; texto secundário em `text-muted-foreground`; ações destrutivas não competem visualmente com "Registrar entrega". |
| PE-204 | Camisa e Calça agrupados em seções próprias no formulário (registro e edição); histórico separado dentro do item; grupos da aba Uniformes em blocos distintos. |
| PE-205 | Sanfona recolhida por padrão (só um aluno expandido); histórico carregado/expansível sob demanda; edição em `Dialog`; clique no aluno revela o formulário de entrega. |
| PE-301 | Layout de acompanhamento/listagem: card de filtros + card de alunos com sanfona, no mesmo padrão de Alunos Matriculados. |
| PE-302 | Busca/filtro por aluno no combobox; lista de alunos com nome + totais; expansão para registrar e consultar histórico. |
| PE-304 | Aba Uniformes integrada ao formulário de cadastro de usuário, com campos opcionais agrupados e salvos junto ao cadastro. |
| PE-401 | Exclusão de entrega usa `ConfirmDialog` com consequência explícita; cancelar mantém o registro. |
| PE-402 | Validações exibem mensagens do domínio: "Informe ao menos uma peça em Camisa ou Calça.", "Selecione o tamanho de Camisa.", "Selecione o tamanho de Calça."; erros de action em toast/estado com orientação. |
| PE-403 | Registro/edição/exclusão exibem `toast.success` e atualizam totais/histórico imediatamente; tamanho atualizado aparece na aba e nas próximas entregas. |
| PE-404 | Skeleton na primeira carga da lista; indicador discreto durante recarga/troca de filtros; botões desabilitados/estado "Salvando..." durante mutações; histórico com skeleton ao expandir. |
| PE-501 | Estados vazios contextuais: superadmin sem unidade ("Selecione a unidade escolar"), filtros incompletos (orientação para escolher ano e turma), turma sem alunos, aluno sem entregas ("Nenhuma entrega registrada neste ano letivo."), erro com "Tentar novamente". |
| PE-502 | "Turma sem alunos", "filtro de aluno sem resultado" e "aluno sem entregas" têm mensagens e ações distintas (limpar filtro quando aplicável). |
| PE-601 | Filtros, sanfona, formulário, histórico e diálogos funcionam em uma coluna no celular; registro/edição/exclusão executáveis sem rolagem horizontal. |
| PE-602 | Sem tabelas com largura mínima; histórico em cartões/linhas flexíveis com `flex-wrap`; pills quebram linha; nenhuma rolagem horizontal em 320–1440 px. |
| PE-603 | Pills de tamanho, gatilho da sanfona e botões com área de toque ≥ 44 px no celular (classe responsiva aplicada ao `ClickablePill` e botões). |
| PE-604 | No celular, o gatilho do item prioriza nome do aluno + totais de Camisa e Calça, mantendo o chevron visível. |
| PE-701 | Fluxo: (escola p/ superadmin) → ano letivo (ativo padrão) → turma → (opcional) aluno → expandir aluno → preencher tamanhos/quantidades → registrar entrega. |
| PE-703 | Contexto refletido nos filtros e no cabeçalho do card (ano, turma, aluno); o formulário exibe o aluno expandido e o ano letivo vigente. |
| PE-704 | Ano letivo pré-selecionado quando ativo; turma obrigatória; aluno opcional; lista não é carregada sem ano + turma. |
| PE-901 | Tamanho selecionado tem texto + check visual (`ClickablePill`); totais exibidos com rótulo "Camisa"/"Calça"; estados não dependem só de cor. |
| PE-902 | Pills, accordion, histórico, combobox, quantidades e botões operáveis por teclado com foco visível; `aria-label` nos selects; `aria-expanded`/`aria-controls` no histórico; `aria-pressed` nas pills. |
| PE-904 | Seleção de tamanho, aluno no combobox e estado expandido/recolhido são comunicados visual e semanticamente; aluno selecionado pode ser limpo. |
| PE-905 | Mensagens do domínio: "Entrega registrada com sucesso.", "Entrega atualizada com sucesso.", "Entrega excluída com sucesso.", "Nenhuma entrega registrada neste ano letivo.", "Selecione a unidade escolar". |

Nenhuma decisão do plano contradiz os princípios. Não há trade-off pendente.

## Project Structure

### Documentation (this feature)

```text
specs/053-gestao-uniformes/
├── plan.md              # Este arquivo
├── research.md          # Decisões técnicas (Phase 0)
├── data-model.md        # Schema, entidades, validações e invariantes
├── contracts/
│   ├── uniformes-actions.md
│   └── uniformes-ui.md
├── quickstart.md        # Validação end-to-end
├── checklists/
│   └── requirements.md
└── tasks.md             # Gerado por /speckit.tasks (não criado aqui)
```

### Source Code (repository root)

```text
src/
├── lib/
│   ├── uniformes.ts                                 # NOVO (neutro): listas oficiais, tipos, validação/normalização, recurso/módulo
│   ├── actions/
│   │   ├── uniformes.ts                             # NOVO: 8 actions (leitura + escrita) com permissão/escopo/auditoria
│   │   └── people.ts                                # ESTENDIDO: Person + validação de uniforme em create/updatePerson
│   ├── navegacao.tsx                                # + item "Entrega de Uniformes" em Gestão Acadêmica
│   ├── tab-routes.tsx                               # + módulo/aba `entrega-uniformes` e rota exata
│   └── route-access.ts                              # derivado automaticamente do manifesto (sem edição)
├── app/(app)/
│   ├── gestao-academica/entrega-uniformes/page.tsx  # NOVO: wrapper client + PageContainer
│   └── gestao-usuarios/usuarios/PessoaForm.tsx      # ESTENDIDO: aba Uniformes (somente Aluno, após Endereço)
└── components/
    ├── usuarios/
    │   └── uniformes-aluno-fields.tsx               # NOVO: grupos Camisa/Calça com ClickablePill (single-select)
    └── uniformes/
        ├── entrega-uniformes-page-client.tsx        # NOVO: estado de filtros, carga, permissões e mutações
        ├── entrega-uniformes-filtros.tsx            # NOVO: card de filtros (escola/ano/turma/aluno)
        ├── filtro-aluno-uniformes.tsx               # NOVO: combobox (Popover + Command) com busca local
        ├── card-alunos-uniformes.tsx                # NOVO: Accordion single + itens + estados vazios/carga/erro
        ├── entrega-uniforme-form.tsx                # NOVO: campos de Camisa/Calça (tamanho + quantidade), reutilizado no registro e na edição
        ├── historico-entregas.tsx                   # NOVO: seção expansível + registros + ações por permissão
        └── editar-entrega-dialog.tsx                # NOVO: Dialog de edição com validação e ConfirmDialog para exclusão

supabase-migrations/
├── uniformes.sql                                    # NOVO: colunas em people + tabela academico_uniformes_entregas + checks/índices
└── patch_recursos_uniformes.sql                     # NOVO: seed do recurso gestao-academica.entrega-uniformes
```

**Structure Decision**: manter o padrão feature-based do projeto: constantes/validações puras em `src/lib/uniformes.ts` (importáveis por server e client, respeitando a regra de que arquivos `'use server'` só exportam funções assíncronas), actions em `src/lib/actions/uniformes.ts`, componentes em `src/components/uniformes/` e `src/components/usuarios/`, tela em `src/app/(app)/gestao-academica/entrega-uniformes/`, e registro da navegação/aba em `navegacao.tsx` + `tab-routes.tsx`. A tela é 1 rota e 1 módulo de aba, seguindo o padrão "1 submenu = 1 aba" da spec 016.

## Complexity Tracking

Nenhuma violação constitucional. Não há exceções a justificar.

## Phase 0 — Research (resumo)

Decisões completas em [research.md](./research.md). Principais:

1. **Tamanho padrão em `people`**: adicionar `uniforme_camisa`/`uniforme_calca` (nullable + CHECK das listas oficiais) em vez de tabela separada. Simplifica o cadastro, o carregamento no `PessoaForm` e o diff automático de auditoria do `updatePerson`, e mantém o Censo isolado (exportação monta campos explicitamente).
2. **Entregas em tabela dedicada** `academico_uniformes_entregas` por aluno/escola/ano letivo (não por turma), com quantidades/tamanhos normalizados, checks no banco e índices para listagem/agregação; `registrado_por` e `created_at` preservados na edição.
3. **Módulo neutro `src/lib/uniformes.ts`**: listas oficiais, tipos, `validarEntregaUniforme`, `normalizarEntregaUniforme`, mensagens e constantes de recurso; compartilhado entre UI e actions sem duplicar regras.
4. **8 actions em `src/lib/actions/uniformes.ts`**: leitura de anos/turmas/alunos com totais e histórico por aluno; atualização automática de tamanho padrão; registrar, editar e excluir entrega. Todas validam `pessoaId`, permissão específica e `validarEscolaDaPessoa`.
5. **Atualização automática do tamanho padrão**: selecionar/alterar pill no formulário de entrega chama action dedicada imediatamente (fila de 1 escrita em voo por aluno/grupo, última vence, rollback em erro). O registro/edição também garante a sincronização no servidor para grupos com peças entregues. Alterações são auditadas em `Uniformes`; na aba Uniformes o diff entra na auditoria de `Usuários` via `updatePerson`.
6. **Isolamento por ano letivo**: toda listagem/agregação/histórico filtra `ano_letivo_id`; o tamanho padrão do aluno é global (não anual). Editar/excluir recalcula totais por soma direta dos registros (sem total persistido).
7. **Alunos da turma**: reutilizar a consulta/dedupe de `listarAlunosAcompanhamento` (todas as matrículas da turma/ano, preferindo `Ativo` e depois maior `data_matricula`), ordenados por nome; inclui transferidos/desistentes; combobox filtra em memória por nome.
8. **Carga e recálculo**: `listarAlunosUniformes` retorna alunos com tamanhos atuais e totais; histórico é carregado ao expandir (`listarEntregasAluno`); após registrar/editar/excluir, recarrega lista (totais/tamanhos) e histórico do aluno expandido. `useListagem` para alunos; componente da sanfona remontado por chave escola/ano/turma para limpar estado.
9. **Auditoria**: usa `registrarAuditoria` (best-effort) com `modulo: 'Uniformes'`, entidade/tabela, `registro_nome` do aluno, snapshots completos (diff automático em edição), profissional (`pessoa_id`) e data/hora; exclusão grava snapshot anterior; tamanho padrão auditado com valores anterior/novo.
10. **Recurso e navegação**: seed `gestao-academica.entrega-uniformes` sem auto-grant; item "Entrega de Uniformes" no submenu Gestão Acadêmica; módulo `entrega-uniformes` em `TAB_MODULES`/`MODULES` e rota exata; `route-access` deriva do manifesto.
11. **UI e design system**: `Accordion type="single" collapsible` para garantir um único aluno expandido; histórico expansível com botão `aria-expanded` (independente do accordion externo); `ClickablePill` com altura de toque ≥ 44 px no mobile; histórico em linhas/cartões flexíveis (sem tabela com rolagem); `Dialog` para edição e `ConfirmDialog` para exclusão; estados oficiais de vazio/carregamento/erro/permissão.
12. **Censo intacto**: nenhuma alteração nas regras/exportações do Censo; quickstart valida que os campos de uniforme não aparecem em Registro 00, Situação Final, pré-visualização ou exportação e que `validarRegistro00`/exportações usam campos explícitos.
13. **Sem novas dependências**: `radix-ui`/shadcn já instalados; `criarFilaSalvamento` existente reutilizado para a atualização de tamanho; nenhuma lib nova.

## Phase 1 — Design & Contracts

Artefatos:

- [data-model.md](./data-model.md): schema das duas migrations, entidades, tipos, checks, índices, validações, invariantes de totais e regras de sincronização/auditoria.
- [contracts/uniformes-actions.md](./contracts/uniformes-actions.md): assinaturas, inputs, retornos, permissões, escopo, erros e auditoria das 8 actions.
- [contracts/uniformes-ui.md](./contracts/uniformes-ui.md): integração da aba Uniformes no `PessoaForm` e contrato dos componentes da tela (filtros, combobox, sanfona, formulário, histórico, edição/exclusão, responsividade e acessibilidade).
- [quickstart.md](./quickstart.md): cenários de validação end-to-end, comandos de verificação e consultas SQL de apoio.

### Ordem de implementação sugerida

1. Aplicar migrations (`uniformes.sql` + `patch_recursos_uniformes.sql`) conforme contrato; validar constraints com SQL.
2. Criar `src/lib/uniformes.ts` (constantes, tipos, validação/normalização) e cobrir com `tsc`.
3. Estender `Person` e validação de `uniforme_camisa`/`uniforme_calca` em `src/lib/actions/people.ts`.
4. Integrar a aba Uniformes no `PessoaForm` (`uniformes-aluno-fields.tsx`, defaultForm, trigger/content após Endereço, fallback de aba quando Aluno é desmarcado).
5. Criar `src/lib/actions/uniformes.ts` com as 8 actions (permissão/escopo/auditoria + sync de tamanho padrão).
6. Registrar recurso/navegação/aba (`navegacao.tsx`, `tab-routes.tsx`).
7. Criar página e componentes da tela (filtros, combobox, sanfona, formulário, histórico, edição/exclusão) com estados, permissões e responsividade.
8. Verificação: `tsc`, `eslint` nos arquivos alterados, `next build` e quickstart (incluindo regressão do Censo e auditoria).

## Riscos e Mitigações

| Risco | Mitigação |
|-------|-----------|
| Censo passar a enxergar colunas novas em `people` (algum `select('*')` ou exportação) | Exportações/validações do Censo montam campos explicitamente; nenhuma referência a colunas de uniforme no código do Censo; quickstart compara saídas antes/depois e inspeciona o TXT/exportação. |
| Pills de tamanho clicadas rapidamente gerarem escritas fora de ordem no cadastro do aluno | Fila de 1 escrita em voo por aluno/grupo (`criarFilaSalvamento`), coalescência para o último valor, rollback visual + toast em erro; registro/edição re-sincroniza no servidor. |
| Totais divergirem do histórico após criar/editar/excluir | Totais são sempre somados a partir da tabela no servidor; após cada mutação a lista de alunos e o histórico do aluno expandido são recarregados. |
| Aluno com múltiplas matrículas/turmas no ano | Dedupe por aluno na turma (prefere `Ativo`, depois maior `data_matricula`); entregas são por aluno/ano e compartilhadas entre turmas, refletindo o total real do aluno. |
| Lista de entregas truncada em turmas grandes (limite PostgREST) | Leitura paginada com `.range()` em blocos de 1.000 quando necessário, ordenada por `id`/`created_at`. |
| Edição/exclusão exibidas indevidamente | UI esconde ações sem `pode.editar`/`pode.excluir`; actions validam a permissão específica e o escopo da escola no servidor; teste de tentativa direta no quickstart. |
| Recurso sem auto-grant deixar a tela invisível para usuários comuns | Documentado no quickstart: gestor libera `gestao-academica.entrega-uniformes` por ação (visualizar/criar/editar/excluir) em Perfis e Permissões; superadmin tem acesso irrestrito. |
| Conflito de interação entre accordion externo e seção de histórico | Histórico usa botão próprio com `aria-expanded`/`aria-controls` e painel condicional, sem aninhar Accordion; accordion externo permanece `type="single" collapsible`. |
| Regressão em salvar usuário sem uniformes | Campos são opcionais com default vazio→null; `createPerson`/`updatePerson` aceitam ausência/null; quickstart cobre salvar aluno sem tamanhos e usuário não-aluno. |

## Post-Design Constitution Re-check

- Nenhuma dependência nova; 2 migrations (estrutura + seed de recurso) aplicadas via SQL Editor; nenhuma alteração em tabelas do Censo.
- Toda lógica de leitura/escrita em Server Actions com validação de permissão e escola; helpers neutros somente para constantes/validação pura.
- Auditoria em 100% das escritas de entrega e alterações de tamanho padrão; consultas não auditam.
- Design System reutilizado (Accordion, ClickablePill, Popover/Command, Dialog, ConfirmDialog, EmptyState, inputs shadcn), tokens exclusivos, responsividade sem rolagem horizontal de 320 px a 1440 px.
- Regras de negócio centralizadas: listas/validação/normalização em `src/lib/uniformes.ts`; totais derivados dos registros; mesmo contrato para criação e edição.
- Gate aprovado.
