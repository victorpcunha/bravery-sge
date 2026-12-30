# Implementation Plan: Turma Multietapa, Subetapas e Disciplinas por Etapa de Ensino

**Branch**: `main` | **Date**: 2026-12-30 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/068-turma-multietapa-subetapas/spec.md`

## Summary

Corrigir o modal de **Turmas** para que a configuração acadêmica da turma siga a dependência real entre os campos:

1. **Ordem dos cards**: "Multietapa" passa a ser o primeiro controle de "Configurações"; "Organização Curricular da Turma" vai para depois de Configurações; "Etapas de Ensino da Turma Multietapa" antecede "Formas de Organização da Turma" e "Disciplinas".
2. **Turma de etapa única**: quando a Etapa de Ensino selecionada possui Subetapas cadastradas na Estrutura Acadêmica, o modal passa a exibir a seleção múltipla dessas Subetapas (dentro do próprio card Configurações), persistindo-as na turma.
3. **Turma multietapa**: o card "Etapas de Ensino da Turma Multietapa" deixa de tratar Subetapas como se fossem as Etapas da turma e passa a selecionar primeiro as **Etapas de Ensino componentes** elegíveis para a Etapa multietapa escolhida (ex.: Infantil Unificada → Creche e Pré-escola; Fundamental – multi → 1º ao 9º Ano). As Subetapas são exibidas e selecionadas dentro de cada Etapa componente que as possua.
4. **Disciplinas por Etapa**: em turma multietapa, o card "Disciplinas" é separado em grupos por Etapa de Ensino componente, cada um com as disciplinas da matriz ativa daquela Etapa, seleção independente e obrigatoriedade de ao menos uma disciplina por Etapa componente selecionada (quando o card Disciplinas se aplica).
5. **Integridade**: validação autoritativa no servidor, limpeza de seleções incompatíveis ao trocar Etapa/Multietapa, persistência/reabertura completas, agrupamento de Subetapas legadas pela Etapa de origem, preservação da cópia de turmas e da Etapa principal para o Censo.

Abordagem técnica:
- **Sem migration**: reutilizar as estruturas existentes — `turmas_multietapa` para Etapas componentes, `turmas.multietapa_subetapas_ids` como lista única de Subetapas selecionadas da turma (etapa única ou multietapa; a Etapa dona vem de `academico_subetapas.etapa_ensino_id`), `turmas_disciplinas` com `matriz_disciplina_id` (a Etapa dona vem da matriz via período) e `turmas.etapas_ensino_ids` sincronizado com principal + componentes.
- **Módulo neutro** `src/lib/turma-composicao.ts`: mapa de Etapas componentes por Etapa multietapa (códigos INEP), tipos, normalização, helpers de agrupamento e validação pura compartilhada entre cliente e servidor, além das mensagens canônicas.
- **Server Actions** em `src/lib/actions/turmas.ts`: nova leitura em lote `getEstruturaEtapasTurma` (Subetapas + disciplinas por Etapa), `getTurma` enriquecido com Subetapas selecionadas/componentes (com fallback legado), validação autoritativa em `createTurma`/`updateTurma` antes de qualquer escrita.
- **UI**: reorganização do `TurmaForm.tsx` + extração de componentes de domínio em `src/components/turmas/` (`composicao-etapas-card.tsx`, `subetapas-etapa-selector.tsx`, `disciplinas-por-etapa-card.tsx`), reutilizando `PillToggleGroup` e tokens do Design System.

**0 migrations; 0 novas dependências npm; 0 novas rotas/permissões; 0 alterações no Censo; 1 módulo neutro novo; 3 componentes novos; 2 arquivos existentes alterados.**

## Technical Context

**Language/Version**: TypeScript 5.x + React 19.2, Next.js 16.2.4 (App Router, conforme `node_modules/next/dist/docs/`), Node.js 24.

**Primary Dependencies**: Next.js Server Actions, Supabase (`@supabase/supabase-js` via `getSupabaseAdmin()`), shadcn/ui existente (`PillToggleGroup`, `Select`, `Input`, `Button`, `EmptyState`, `StatusBadge`/tokens), ícones `lucide-react` já instalados, `sonner` para toast. Nenhuma dependência nova.

**Storage**: PostgreSQL (Supabase), **sem alteração de schema**:
- `turmas` (`etapa_ensino_id`, `etapa_agregada`, `etapa_codigo`, `multietapa`, `etapas_ensino_ids`, `multietapa_subetapas_ids`, `tipos_turma`, ...).
- `turmas_multietapa` (`turma_id`, `etapa_ensino_id` — Etapas componentes da turma multietapa).
- `turmas_disciplinas` (`turma_id`, `matriz_disciplina_id` — itens de matriz; Etapa derivada pela matriz/período).
- `academico_etapas_ensino` (Etapas ativas da escola/ano), `academico_subetapas` (Subetapas da Etapa), `academico_matrizes_curriculares` + `academico_matriz_periodos` + `academico_matriz_disciplinas` (+ joins de disciplina/campo para rótulo).
- Nenhuma coluna, tabela, índice, RPC ou trigger novo.

**Testing**: o projeto não possui suíte automatizada. Verificação por `npx tsc --noEmit`, `npx eslint` nos arquivos novos/alterados, `npx next build`, smoke Node dos helpers puros de `src/lib/turma-composicao.ts` (sem banco) e QA manual guiado por [quickstart.md](./quickstart.md).

**Target Platform**: Web — desktop predominante 1366×768; responsivo de 320 px a telas maiores; Light Mode e Dark Mode via tokens do Design System.

**Project Type**: Aplicação web single project (Next.js full-stack: Server Actions + client components).

**Performance Goals**:
- Selecionar/deselecionar Etapa componente, Subetapa ou disciplina atualiza blocos e mensagens em **< 1 s**, sem recarregar a página (SC-012).
- Carregar a estrutura de todas as Etapas candidatas em **uma única Server Action** (`getEstruturaEtapasTurma`), evitando N chamadas por Etapa (até 11 Etapas candidatas no código 56; típico 2–9).
- Salvamento mantém o número de operações atual (validação adicional em poucas consultas em lote + insert/update existentes); sem mudança no fluxo de gravação.

**Constraints**:
- **Sem migration**: reutilizar `multietapa_subetapas_ids` como lista única de Subetapas da turma (etapa única ou multietapa); a Etapa dona é sempre derivada de `academico_subetapas.etapa_ensino_id`, nunca duplicada em nova coluna.
- **Etapa principal preservada**: em multietapa, `turmas.etapa_ensino_id` continua sendo a Etapa multietapa (ex.: Infantil Unificada, Fundamental – multi); as Etapas componentes ficam em `turmas_multietapa` e em `etapas_ensino_ids` (principal + componentes), como já ocorre para consumidores de matrícula/rematrícula/calendário.
- **Mapa de Etapas componentes** (códigos INEP): `3 → [1, 2]`; `22 → [14..21, 41]`; `56 → [1, 2, 14..21, 41]`; `72 → [69, 70]`. Somente Etapas componentes ativas na escola/ano são oferecidas; a própria Etapa multietapa nunca é componente.
- **Subetapas obrigatórias quando existirem**: se a Etapa (principal em etapa única ou componente selecionada em multietapa) possui Subetapas cadastradas, exige-se ≥ 1 Subetapa dela; se não possui, nenhuma é exigida.
- **Disciplinas por Etapa**: exigido ≥ 1 item de matriz por Etapa componente selecionada quando o card "Disciplinas" se aplica (turma curricular e Etapa principal não classificada como Infantil, regra atual); cada item selecionado precisa pertencer à matriz ativa daquela Etapa/ano. Em Educação Infantil pura o card continua oculto.
- **Validação autoritativa**: `createTurma`/`updateTurma` recusam payload inválido antes de qualquer insert/update/auditoria; cliente usa a mesma função pura para feedback imediato.
- **Sem regressão**: permissões/escopo por escola, auditoria, Censo (Etapa principal/regras atuais), cópia de turmas, matrículas, Quadro de Aulas e demais consumidores de `etapas_ensino_ids` preservados.
- **Interface**: apenas componentes oficiais/tokens; zero hex hardcoded; acessível por teclado, não dependente de cor, responsiva 320 px+ e compatível com dark mode.
- **Sem `'use server'` em helpers**: `src/lib/turma-composicao.ts` é neutro (sem I/O, sem imports com alias para permitir smoke Node); Server Actions em `src/lib/actions/turmas.ts` exportam somente funções assíncronas.

**Scale/Scope**:
- 1 modal (`TurmaForm.tsx`), 1 arquivo de actions (`turmas.ts`), 1 módulo neutro novo, 3 componentes de domínio novos.
- 0 migrations, 0 rotas novas, 0 recursos de permissão, 0 dependências npm.
- 4 user stories, 45 FRs, 12 SCs; QA manual cobre ~15 cenários.

## Constitution & Product Experience Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Constitution

| Princípio | Conformidade |
|-----------|--------------|
| I. Server Actions First | Leitura em lote (`getEstruturaEtapasTurma`) e validação/persistência (`createTurma`/`updateTurma`) ficam em `src/lib/actions/turmas.ts`; regras puras em `src/lib/turma-composicao.ts`. Sem API Routes. |
| II. Security First | Escritas mantêm `validarPermWrite('gestao-turmas.turmas', ...)` e validação server-side autoritativa; a nova leitura valida sessão/escopo da escola e do ano letivo e filtra etapas/subetapas/matrizes por `school_id`/`ano_letivo_id`. Nenhuma confiança em payload do cliente. |
| III. Multi-Tenant by Design | Todas as consultas de Etapas, Subetapas e matrizes são filtradas por `school_id` (e `ano_letivo_id` nas matrizes/etapas); componentes/subetapas de outra escola são rejeitados no servidor. |
| IV. Design Tokens over Hardcoded Styles | Novos componentes usam apenas tokens (`bg-card`, `bg-muted`, `text-muted-foreground`, `border-border`, `primary`, `destructive`, etc.) e classes já padronizadas no `TurmaForm`; zero hex. |
| V. Dark Mode Compatibility | Todos os novos blocos usam tokens já definidos em `globals.css`; QA em dark mode no quickstart. |
| VI. shadcn/ui as UI Standard | Reutiliza `PillToggleGroup`, `Button`, `Select`, `Input`, `EmptyState`/estilos de card existentes; nenhum controle nativo estilizado novo. |
| VII. Database Through Migrations | Nenhuma alteração de schema é necessária; os dados usam colunas/tabelas já criadas por migrations. Nenhuma alteração manual de banco. |
| VIII. Auditability First | `createTurma`/`updateTurma` continuam registrando auditoria da turma com `dados_anteriores`/`dados_novos` (incluindo `multietapa_subetapas_ids`, `etapas_ensino_ids` e componentes/ disciplinas resultantes). Falhas de validação não auditam sucesso. |
| IX. Feature-Based Architecture | Regras/diagramação de etapas em `src/lib/turma-composicao.ts`; persistência em `src/lib/actions/turmas.ts`; UI de domínio em `src/components/turmas/*`; integração no `TurmaForm.tsx`. Sem estruturas paralelas. |
| X. No New Patterns Without Approval | Nenhuma biblioteca, estado global, rota, tabela, permissão ou padrão novo; reutiliza Server Actions, `getSupabaseAdmin()`, `PillToggleGroup` e o padrão de componentes de domínio já usado em `src/components/turmas/`. |
| XI. Design System First | Cards, pills e mensagens seguem os padrões já adotados no `TurmaForm` (cards `border border-border rounded-lg p-5 bg-muted/40`, títulos `font-semibold text-base`, pills oficiais). Nenhum componente oficial novo é necessário. |

Nenhuma violação constitucional identificada; nenhuma exceção necessária (ver **Complexity Tracking**).

### Product Experience

| Princípio | Decisão de implementação |
|-----------|--------------------------|
| PE-101 | O modal continua com um único objetivo (configurar a turma); a nova composição é uma etapa interna do mesmo formulário, sem wizard ou tela paralela. |
| PE-102 | A ordem dos cards e os títulos ("Etapas de Ensino da Turma Multietapa", "Disciplinas por Etapa" nos subgrupos, "Subetapas da etapa") tornam explícita a dependência entre escolhas. |
| PE-201 | Multietapa é o primeiro controle de Configurações; Configurações antecede Organização Curricular; o card de composição antecede Formas de Organização e Disciplinas. |
| PE-204 | Subetapas ficam dentro do bloco da Etapa componente correspondente (ou do seletor da Etapa única); Disciplinas são separadas em um grupo por Etapa componente. |
| PE-205 | Subetapas só aparecem para Etapas componentes selecionadas; grupos de Disciplinas só aparecem para Etapas componentes selecionadas; Formas só aparece após seleção de componente. |
| PE-402 | Validação pura retorna mensagens específicas por Etapa/campo (ex.: "Selecione ao menos uma subetapa de Creche (0 a 3 anos)."), exibidas em `role="alert"` e no toast de bloqueio. |
| PE-404 | Handlers atualizam mapas de seleção e derivam grupos imediatamente; nenhum refetch por clique (estrutura pré-carregada em lote); estado selecionado das pills é imediato. |
| PE-601 | Layout em coluna única em telas estreitas, pills com quebra e cards empilhados; cadastro completo possível em mobile/tablet/desktop. |
| PE-602 | Subgrupos de Subetapas/Disciplinas usam `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3/4` e não geram rolagem horizontal; textos quebram linha. |
| PE-901 | Estado selecionado usa preenchimento + estrutura do `PillToggleGroup`; erros usam texto e `role="alert"`, não apenas cor. |
| PE-902 | Pills, seletores e subgrupos são `<button>`/controles focáveis na ordem visual (Configurações → composição → Formas → Disciplinas); `PillToggleGroup` já expõe `aria-pressed`. |
| PE-905 | Textos objetivos: "Etapas componentes", "Subetapas de [Etapa]", "Selecione ao menos uma disciplina para [Etapa]"; elimina-se a mensagem de "Nenhuma subetapa..." no nível da Etapa multietapa. |

Nenhuma decisão contradiz os princípios; não há trade-off pendente.

## Project Structure

### Documentation (this feature)

```text
specs/068-turma-multietapa-subetapas/
├── spec.md              # Especificação funcional
├── plan.md              # Este arquivo (/speckit.plan)
├── research.md          # Decisões técnicas (Phase 0)
├── data-model.md        # Entidades, mapeamentos e invariantes (Phase 1)
├── contracts/
│   ├── actions-composicao-turma.md  # Módulo neutro + Server Actions + validação/cópia
│   └── ui-composicao-turma.md       # Modal, ordem dos cards, estados e acessibilidade
├── quickstart.md        # Roteiro de validação end-to-end
├── checklists/
│   └── requirements.md  # Qualidade da spec
└── tasks.md             # Gerado por /speckit.tasks (não criado aqui)
```

### Source Code (repository root)

```text
src/
├── lib/
│   ├── turma-composicao.ts                  # NOVO (neutro): mapa de componentes, tipos, agrupamento,
│   │                                        # validação pura e mensagens canônicas
│   └── actions/
│       └── turmas.ts                        # ALTERADO: getEstruturaEtapasTurma, getTurma enriquecido,
│                                            # validação em createTurma/updateTurma e payloads
├── components/
│   └── turmas/
│       ├── composicao-etapas-card.tsx       # NOVO: Etapas componentes + Subetapas aninhadas
│       ├── subetapas-etapa-selector.tsx     # NOVO: Subetapas da Etapa única (dentro de Configurações)
│       └── disciplinas-por-etapa-card.tsx   # NOVO: grupos de Disciplinas por Etapa componente
└── app/(app)/gestao-turmas/turmas/
    └── TurmaForm.tsx                        # ALTERADO: ordem dos cards, estado por Etapa, load/payload
```

**Structure Decision**: manter o padrão feature-based do projeto. Regras de composição (mapa INEP, ordenação, validação pura, formatação de mensagens) ficam no módulo neutro `src/lib/turma-composicao.ts` (sem `'use server'`, sem Supabase, sem alias imports, importável por client components, Server Actions e smoke Node). A leitura em lote e a validação autoritativa/persistência ficam em `src/lib/actions/turmas.ts`. A UI de domínio vai para `src/components/turmas/` e o `TurmaForm.tsx` atua como orquestrador de estado/handlers, reutilizando `PillToggleGroup` e os cards existentes. `src/lib/actions/turmas-copia.ts` não precisa de alteração estrutural (já copia `turmas_multietapa`, `multietapa_subetapas_ids` e disciplinas por `origemEtapaId`), mas será validado no quickstart. Nenhuma alteração em `etapas-ensino.ts`, `censo.ts` ou `censo-regras.ts`.

## Complexity Tracking

Nenhuma violação constitucional. Não há exceções a justificar.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| - | - | - |

## Phase 0 - Research (resumo)

Decisões completas em [research.md](./research.md). Principais:

1. **Reutilizar estruturas existentes (R-01)**: sem migration; `turmas_multietapa` guarda componentes, `multietapa_subetapas_ids` vira lista única de Subetapas da turma (dona derivada de `academico_subetapas.etapa_ensino_id`), `turmas_disciplinas` continua guardando `matriz_disciplina_id` (Etapa derivada da matriz). Alternativa de criar tabelas/colunas de associação foi rejeitada por complexidade e por duplicar dados já deriváveis.
2. **Mapa explícito de Etapas componentes (R-02)**: usar códigos INEP fixos no módulo neutro (`3 → 1,2`; `22 → 14..21,41`; `56 → 1,2,14..21,41`; `72 → 69,70`) em vez de derivar de `etapa_agregada` (o código 22 pertence à agregada 303, mas suas componentes são do Fundamental/302).
3. **Validação pura compartilhada + fatos do banco (R-03)**: `validarComposicaoTurma` recebe a estrutura normalizada (etapas ativas, subetapas, itens de matriz) e a seleção; cliente usa para feedback imediato e servidor usa os mesmos critérios com dados carregados do banco antes de gravar. Alternativa de duplicar regras na UI e na action foi rejeitada por risco de divergência.
4. **Leitura em lote da estrutura (R-04)**: nova action `getEstruturaEtapasTurma` retorna, por Etapa, `subetapas` + `disciplinas` + `temMatrizAtiva`; pré-carrega todas as Etapas candidatas da Etapa multietapa selecionada (até 11) em uma chamada, garantindo updates instantâneos ao marcar/desmarcar componentes. Rótulos de itens de matriz suportam disciplina e campo de experiência (mesmo critério de `turma-copia`).
5. **Estado normalizado no modal (R-05)**: mapas `subetapasPorEtapa` e `disciplinasPorEtapa` (chave = ID da Etapa), `componentesSelecionadas` e `estruturaPorEtapa`; toda troca de Etapa/Multietapa limpa mapas incompatíveis e recarrega a estrutura. Componentes de UI extraídos para `src/components/turmas/`.
6. **Persistência e sincronização (R-06)**: payload mantém o contrato atual (`etapa_ensino_id`, `multietapa`, `multietapa_etapas`, `multietapa_subetapas_ids`, `disciplinas`); `etapas_ensino_ids` = `[principal, ...componentes]` em multi e `[principal]` em etapa única; `multietapa_etapas` é `[]` em etapa única (limpa `turmas_multietapa`). Nenhuma RPC nova; validação ocorre antes de qualquer escrita.
7. **Integrações (R-07)**: Etapa principal mantida para Censo/matrículas/calendário; `turmas-copia.ts` já copia Subetapas (campo único) e disciplinas por Etapa via `origemEtapaId`, então não muda; modal de profissional passa a exibir a Etapa componente quando houver nomes iguais em Etapas diferentes, mantendo o array de `matriz_disciplina_id`.
8. **Legado e pendências (R-08)**: `getTurma` retorna as Subetapas selecionadas com `etapa_ensino_id`; a UI agrupa pela Etapa dona, sinaliza Subetapas cuja Etapa não está selecionada e não descarta dados. Componentes legadas vêm de `turmas_multietapa` com fallback para extras de `etapas_ensino_ids` (paridade com `turmas-copia`). Se novas regras exigirem seleção ausente, salvar fica bloqueado com mensagem de pendência.
9. **Verificação (R-09)**: `tsc`, `eslint`, `next build`, smoke Node dos helpers puros e quickstart manual (ordem/subetapas, multietapa EI/EF, validação, legado, cópia, permissão/auditoria, responsividade/dark mode).

## Phase 1 - Design & Contracts

Artefatos:

- [data-model.md](./data-model.md): tabelas/colunas existentes reutilizadas, mapeamento de persistência em etapa única × multietapa, mapa de Etapas componentes, regras de validação, leitura/agrupamento de legado e invariantes.
- [contracts/actions-composicao-turma.md](./contracts/actions-composicao-turma.md): exports/tipos do módulo neutro, contrato de `getEstruturaEtapasTurma`, alterações de `getTurma`/`createTurma`/`updateTurma`, payload, validação, permissões/auditoria e compatibilidade com cópia/Censo.
- [contracts/ui-composicao-turma.md](./contracts/ui-composicao-turma.md): ordem dos cards, comportamento dos componentes novos, estados de carregamento/vazio/erro/pendência, reset de seleções, modal de profissional, responsividade, acessibilidade e dark mode.
- [quickstart.md](./quickstart.md): pré-requisitos (sem migration), comandos de verificação, smoke dos helpers puros, SQL de apoio, cenários 3.1–3.15 e matriz de rastreabilidade FR/SC.

### Ordem de implementação sugerida

1. Criar `src/lib/turma-composicao.ts` (mapa, tipos, helpers de agrupamento, validação pura e mensagens); rodar smoke Node e `npx tsc --noEmit`.
2. Alterar `src/lib/actions/turmas.ts`: `getEstruturaEtapasTurma`, `getTurma` enriquecido/fallback legado, validação em `createTurma`/`updateTurma`, normalização de payload e sincronização de `turmas_multietapa`/`etapas_ensino_ids`.
3. Criar componentes `src/components/turmas/composicao-etapas-card.tsx`, `subetapas-etapa-selector.tsx`, `disciplinas-por-etapa-card.tsx`.
4. Refatorar `TurmaForm.tsx`: estado normalizado, load em lote/estrutura, handlers de reset, nova ordem dos cards, validação cliente, payload e modal de profissional com identificação de Etapa.
5. Verificar: `npx tsc --noEmit`, `npx eslint` (arquivos novos/alterados), `npx next build`, smoke Node e QA manual do [quickstart.md](./quickstart.md).

## Riscos e Mitigações

| Risco | Mitigação |
|-------|-----------|
| Persistir Subetapa de uma Etapa componente em outra (ou órfã após desmarcar componente) | Seleção normalizada por mapa `etapaId → subetapaIds`; ao desmarcar componente, o mapa da Etapa é removido; servidor revalida `academico_subetapas.etapa_ensino_id` contra as Etapas permitidas e exige pertencimento. |
| Disciplina homônima em Etapas diferentes ser tratada como uma só | UI agrupa por Etapa usando `matriz_disciplina_id` (cada Etapa tem seu próprio item); servidor valida cada item contra a matriz ativa da Etapa correspondente; nunca deduplica por nome entre Etapas. |
| Matriz ativa ausente/ambígua em uma Etapa componente | `getEstruturaEtapasTurma` e validação do servidor usam o mesmo critério determinístico (primeira matriz ativa da Etapa/ano por `created_at`, `id`) e retornam `temMatrizAtiva`/itens; UI bloqueia salvamento com mensagem por Etapa. |
| Cliente e servidor divergirem na validação | Uma única função pura `validarComposicaoTurma` em `src/lib/turma-composicao.ts` é usada nos dois lados; servidor sempre recarrega os fatos do banco (não confia na estrutura enviada). |
| Subetapas legadas em lista única sem Etapa componente selecionada | `getTurma` retorna Subetapas com `etapa_ensino_id`; UI agrupa pela Etapa dona e exibe pendência para Subetapas fora das Etapas selecionadas; nada é descartado silenciosamente e salvar exige correção. |
| Regressão em turmas de etapa única existentes (Subetapas novas ou não) | Regra só exige Subetapa quando a Etapa possui Subetapas cadastradas; turmas sem Subetapas continuam salvando sem seleção; turmas legadas abrem com pendência explícita se necessário. |
| `multietapa_subetapas_ids` continuar semanticamente ligado só a multietapa em outros pontos | Busca no repositório confirma uso apenas em `TurmaForm.tsx`, `turmas.ts` e `turmas-copia.ts`; o contrato/documentação passam a tratá-lo como lista única de Subetapas da turma; nenhum outro módulo lê o campo. |
| Cópia de turmas não preservar a nova composição | `turmas-copia.ts` já copia `turmas_multietapa`, `multietapa_subetapas_ids` (agora também em etapa única) e disciplinas por `origemEtapaId`; QA 3.12 valida os três casos (etapa única com Subetapas, multietapa EI, multietapa EF com disciplinas por Etapa). |
| Alterar Etapa/Multietapa e deixar seleções antigas no payload | Handlers limpam os mapas dependentes antes de qualquer nova seleção; payload é montado a partir do estado atual e o servidor rejeita seleções de Etapas não permitidas. |
| Censo/matrículas/calendário passarem a interpretar Etapa principal diferente | `etapa_ensino_id` continua sendo a Etapa principal (multietapa em turmas multietapa); componentes entram apenas em `turmas_multietapa`/`etapas_ensino_ids` como já ocorre; nenhuma alteração em `censo.ts`/`censo-regras.ts`. |
| Modal de profissional exibir disciplinas ambíguas em multietapa | Lista do modal usa os itens selecionados por Etapa e acrescenta o nome da Etapa componente quando há nomes repetidos; `disciplinas_ids` continua sendo lista de `matriz_disciplina_id`, preservando persistência existente. |
| Performance ao carregar muitas Etapas candidatas | Uma única action em lote (`getEstruturaEtapasTurma`) retorna mapas por Etapa; sem chamadas por clique; cenário máximo teórico de 11 Etapas (código 56). |

## Phase 1 - Reavaliação da Constituição e Product Experience (pós-design)

- Nenhum artefato de design introduziu migration, nova dependência, rota, permissão ou padrão arquitetural; a persistência reutiliza exatamente as tabelas/colunas existentes.
- A nova leitura em lote valida sessão/escopo de escola/ano e não expõe dados de outra escola; as escritas permanecem protegidas por `validarPermWrite` e validação autoritativa antes de qualquer alteração.
- Todos os princípios PE referenciados em `spec.md` (PE-101, PE-102, PE-201, PE-204, PE-205, PE-402, PE-404, PE-601, PE-602, PE-901, PE-902, PE-905) têm decisão correspondente no plano e nos contratos de UI.
- Nenhuma violação constitucional pendente; gate aprovado.
