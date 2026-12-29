# Implementation Plan: Painel do Aluno — Financeiro, Padronização Visual e Ajustes das Abas

**Branch**: `059-painel-aluno-financeiro` (trabalho atual em `main`) | **Date**: 2026-12-28 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/059-painel-aluno-financeiro/spec.md`

## Summary

A entrega tem quatro frentes coordenadas dentro do Painel do Aluno e uma correção transversal de tokens:

1. **Aba Financeiro somente leitura** — nova aba entre Acadêmico e Histórico, alimentada por uma Server Action dedicada (`getFinanceiroMatriculaPainel`) que lê plano e mensalidades da matrícula selecionada, deriva situação (paga/vencida/pendente/isenta/cancelada) e calcula o resumo com regras puras do Faturamento. Visível apenas com permissão de Painel do Aluno **e** de Faturamento (`faturamento.visao-geral` ou `faturamento.cobrancas`), validada no cliente e no servidor com escopo de escola. Inclui card-resumo na Visão Geral identificando explicitamente a matrícula.
2. **Padronização visual da Visão Geral e das seções** — Identificação sem avatar de iniciais e com todas as turmas (`Turma:`/`Turmas:`); Saúde com ícones em `primary` sem fundo, badges em `primary` e título “Outras informações de saúde”; KPIs com ícones sem fundo e tooltips; remoção de subcards/títulos duplicados em Desempenho e Ocorrências; rótulos visíveis nos filtros; Quadro de Aulas com professor e intervalo; badges de Ocorrências capitalizadas.
3. **Cards pedagógicos condicionais** — Parecer Descritivo (quando método tem `parecer`; filtros Disciplina/Período; suporte a registro geral e sanitização) e Avaliação por Indicadores (quando método tem `nivel`; filtros Disciplina/Campo de Experiência e Período; tabela Indicador/Nível/Observação).
4. **Redefinição do `accent`** — de âmbar para superfície índigo suave de hover/seleção; destaques de marca migram para `primary`, badge informativa para `--info`, avisos para `--warning`, gradientes para variações de `primary`; âmbar fica restrito a avisos e recessos (incluindo `--chart-5`).

Sem migrations de banco e sem novas dependências npm. Nenhuma rota nova.

## Technical Context

**Language/Version**: TypeScript 5, Next.js 16.2.4 (App Router), React 19.2.4, Node.js 20+

**Primary Dependencies**: Next.js Server Actions, Supabase (`@supabase/supabase-js`/admin), PostgreSQL (Supabase), Tailwind CSS v4 + shadcn/ui + Radix, lucide-react, Recharts, Sonner, `sanitize-html`. **Sem novas dependências.**

**Storage**: PostgreSQL/Supabase, somente leitura nas tabelas existentes: `academico_matriculas`, `turmas`, `academico_matrizes_curriculares`, `academico_metodos_avaliacao`, `academico_metodos_parecer`, `turmas_disciplinas`, `academico_matriz_disciplinas`, `academico_disciplinas`, `faturamento_planos`, `faturamento_mensalidades`, `academico_pareceres_descritivos`, `academico_avaliacoes_indicadores`, `indicadores_avaliacao`, `indicadores_niveis`, `quadro_aulas`, `quadro_aulas_horarios`, `people`, `ocorrencias`, `ocorrencias_alunos`. **Zero migrations.**

**Testing**: Sem suíte automatizada configurada. Verificação com `npx tsc --noEmit`, `npx eslint` nos arquivos alterados, `npx next build`, smoke Node para helpers puros novos (`calcularResumoMensalidades`, capitalização de tipo de ocorrência, agrupamento/filtro) e QA manual do [quickstart.md](./quickstart.md).

**Target Platform**: Aplicação web responsiva (desktop 1366×768 como referência; mobile 360 px e tablet suportados), light e dark mode.

**Project Type**: Aplicação web full-stack Next.js (Server Actions + PostgreSQL/Supabase).

**Performance Goals**: Card e aba financeiros resolvem a matrícula selecionada em poucas consultas paralelas (matrícula/turma/ano + plano + mensalidades + responsável); troca de turma/aluno sem manter dados do contexto anterior; filtros de Desempenho/Financeiro respondem localmente sem nova ida ao servidor quando os dados já estão carregados.

**Constraints**: Constituição do projeto (Server Actions first, segurança server-side com sessão interna, multi-tenant, tokens de design, shadcn/ui, migrations, auditoria); leitura financeira é somente leitura e não audita; nenhum dado financeiro pode ser obtido sem permissão de Faturamento; `accent` deixa de ser âmbar; sem alteração de schema.

**Scale/Scope**: Multi-escola; um plano por matrícula, tipicamente até 12 mensalidades; um aluno pode ter múltiplas matrículas ativas no mesmo ano. A mudança de `accent` toca componentes compartilhados (tabs, pills, selects, dropdowns, date-picker, login, topbar, portal, faturamento e docs de design system).

## Constitution & Product Experience Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Constitution

| Princípio | Como o plano atende |
|---|---|
| I — Server Actions First | Toda leitura nova (financeiro, contexto pedagógico, pareceres) e as alteradas (`getTurmasDaPessoa`, `getQuadroAulas`) ficam em Server Actions em `src/lib/actions/`. Nenhuma API Route. |
| II — Security First | Permissões validadas no servidor com sessão interna (`validarPermissao`), OR para as duas permissões financeiras, e `validarEscolaDaPessoa` para escopo da matrícula/turma. Cliente apenas oculta UI. |
| III — Multi-Tenant | Toda consulta financeira/pedagógica filtra pela escola da matrícula/turma; troca de unidade no superadmin não vaza dados; IDs recebidos do cliente são revalidados contra a escola do ator. |
| IV — Design Tokens | Migração do `accent` para tokens; novos componentes usam `primary`, `accent`, `info`, `warning`, `muted`, `border`, etc. Sem hex soltos em TSX novos/alterados. |
| V — Dark Mode | Novo `accent` também definido no `.dark` (`#334155`/`#F1F5F9`) e contraste verificado; `primary`/semânticos existentes preservados. |
| VI — shadcn/ui | Reutiliza `Select`, `Label`, `Table`, `Tooltip`, `StatusBadge`, `EmptyState`, `Button`, `PageSection`; estende `StatCard` com props opcionais. |
| VII — Migrations | Nenhuma alteração estrutural; somente leitura de tabelas existentes. |
| VIII — Auditabilidade | Feature é leitura; nenhuma ação de escrita/auditoria nova. |
| IX — Feature-Based Architecture | Actions em `src/lib/actions/`; componentes em `src/components/painel-pessoa/` e `src/components/ui/`; helpers puros em `src/lib/faturamento-calculo.ts`/`faturamento-tipos.ts`. |
| X — Sem novos padrões sem aprovação | Nenhum padrão arquitetural novo. Extensões pontuais (props opcionais do `StatCard`, `hiddenTabs` no `PainelTabs`, action de leitura financeira) seguem os padrões existentes e estão documentadas neste plano/spec. |
| XI — Design System First | Reutiliza componentes oficiais e atualiza `DESIGN.md`, `.impeccable/design.json`, `AGENTS.md` e `specs/002-design-system/catalog.md`. |

### Product Experience

| Princípio da spec | Decisão no plano |
|---|---|
| PE-102 | Cada seção tem um único título (sem subcard repetido); card e aba financeiros identificam a matrícula; cards pedagógicos mostram só o que o método oferece. |
| PE-201 / PE-202 | Identificação e turmas no topo da Visão Geral; resumo financeiro acima da tabela de mensalidades; em aberto/vencido com destaque. |
| PE-203 | Destaque único em `primary`; semânticos apenas onde significam estado; valores e títulos com hierarquia tipográfica existente. |
| PE-204 | Dados agrupados por matrícula; filtros junto ao bloco que afetam (Desempenho/Financeiro/Parecer/Indicadores); grade mantém disciplina+professor+intervalo juntos. |
| PE-205 | Tabela de mensalidades detalha o resumo do card; filtro por situação permite explorar sem poluir a Visão Geral. |
| PE-301 | Painel permanece Dashboard/Visualização com leitura somente; sem ações de escrita financeira. |
| PE-402 / PE-404 | Ações exibem loading/erro com retry; estados de carregamento por bloco; sem dados antigos ao trocar de matrícula; acesso negado sem vazar dados. |
| PE-501 / PE-502 | Empty states contextuais (sem turma, sem plano, sem método, sem parecer, sem ocorrências, sem quadro) e mensagem de filtro sem resultado. |
| PE-601 / PE-602 / PE-603 | Layout responsivo 360 px; tabelas/quadro com rolagem interna; filtros empilhados; áreas de toque e navegação por teclado preservadas. |
| PE-701 / PE-703 | Turma/matrícula ativa sempre visível no filtro superior e na identificação; URL `?tab=` sincronizada para F5/atalho. |
| PE-802 | Vencidas e valores em aberto com badge semântica e texto, não só cor. |
| PE-803 / PE-804 | Gráficos continuam com comparação entre disciplinas e evolução por período, com filtros rotulados e tokens de gráfico. |
| PE-901 / PE-902 / PE-904 / PE-905 | Texto além de cor, tooltips por foco/teclado, foco visível, linguagem do domínio escolar. |

## Project Structure

### Documentation (this feature)

```text
specs/059-painel-aluno-financeiro/
├── plan.md                    # Este arquivo
├── research.md                # Decisões técnicas e alternativas (Fase 0)
├── data-model.md              # Entidades, DTOs, regras e tokens (Fase 1)
├── quickstart.md              # Roteiro de validação ponta a ponta (Fase 1)
├── contracts/
│   ├── painel-aluno.md        # Actions, permissões, DTOs e contratos de UI
│   └── accent-migracao.md     # Tokens e inventário de migração do accent
├── checklists/
│   └── requirements.md
└── tasks.md                   # Fase 2 (/speckit.tasks — NÃO criado aqui)
```

### Source Code (repository root)

```text
src/
├── app/
│   ├── globals.css                                  # Tokens accent light/dark + chart-5
│   ├── login/page.tsx                               # Gradiente/foco sem accent âmbar
│   ├── portal/[slug]/login/page.tsx                 # Gradiente/foco sem accent âmbar
│   └── (app)/
│       ├── gestao-usuarios/painel-aluno/page.tsx    # Aba Financeiro, seções condicionais, props
│       └── gestao-pedagogica/
│           ├── diario-classe/page.tsx               # Badge Noturno -> info
│           └── diario-classe/[turmaId]/page.tsx     # Badge Noturno -> info
├── components/
│   ├── ui/
│   │   ├── stat-card.tsx                            # Props opcionais plainIcon e tooltip
│   │   ├── button.tsx                               # Remover variante accent
│   │   ├── date-picker.tsx                          # Hoje -> primary
│   │   ├── select.tsx / dropdown-menu.tsx           # Sem alteração (já usam accent como superfície)
│   │   ├── modern-tabs.tsx / clickable-pill.tsx     # Hover bg-accent
│   │   └── ...
│   ├── feedback/status-badge.tsx                    # info -> tokens info
│   ├── painel-pessoa/
│   │   ├── painel-tabs.tsx                          # Ordem/aba financeira, hiddenTabs, URL sync
│   │   ├── card-identificacao.tsx                   # Sem avatar; turmas; ícones primary sem fundo
│   │   ├── card-saude.tsx                           # Ícones/badges primary; novo título
│   │   ├── card-kpis.tsx                            # plainIcon + tooltips
│   │   ├── card-desempenho-disciplina.tsx           # Sem Card interno; filtro rotulado; tokens
│   │   ├── card-evolucao.tsx                        # Sem Card interno; filtros rotulados
│   │   ├── card-parecer-descritivo.tsx              # NOVO
│   │   ├── card-avaliacao-indicadores.tsx           # NOVO
│   │   ├── card-financeiro-resumo.tsx               # NOVO (Visão Geral)
│   │   ├── aba-financeiro.tsx                       # NOVO (aba somente leitura)
│   │   ├── card-quadro-aulas.tsx                    # Professor + linha de intervalo
│   │   ├── card-ocorrencias.tsx                     # Sem Card interno; badges capitalizadas
│   │   └── card-historico.tsx                       # accent -> primary
│   ├── layout/topbar.tsx                            # Gradiente primary/80
│   ├── portal/portal-topbar.tsx, portal-sidebar.tsx # Gradiente primary/80
│   ├── faturamento/desconto-antecipacao-dialog.tsx  # Caixa de aviso -> warning
│   ├── censo/situacao-final-painel.tsx              # variant accent -> secondary
│   └── ...                                          # Demais hovers bg-accent (inventário em contracts/accent-migracao.md)
└── lib/
    ├── faturamento-calculo.ts                       # Novo helper calcularResumoMensalidades
    ├── faturamento-tipos.ts                         # Novos tipos do DTO financeiro do painel
    └── actions/
        ├── painel-pessoa.ts                         # getTurmasDaPessoa/getQuadroAulas/getContexto.../getPareceres...
        └── painel-financeiro.ts                     # NOVO: getFinanceiroMatriculaPainel (leitura)

DESIGN.md / .impeccable/design.json / AGENTS.md / specs/002-design-system/catalog.md
```

**Structure Decision**: mantém a arquitetura por domínio existente. O Painel do Aluno continua em `src/components/painel-pessoa/` e suas actions em `src/lib/actions/painel-pessoa.ts`; a leitura financeira fica isolada em `src/lib/actions/painel-financeiro.ts` para não acoplar regras/permissões do Faturamento ao arquivo já extenso do painel. Helpers puros ficam em `src/lib/faturamento-calculo.ts`. Nenhuma nova rota, migration ou dependência.

## Complexity Tracking

| Violação / complexidade | Por que é necessária | Alternativa mais simples rejeitada |
|---|---|---|
| Nenhuma violação constitucional identificada | — | — |

## Phase 0 — Research (resumo)

Consolidado em [research.md](./research.md):

- Leitura financeira via action dedicada com query única por matrícula e helper puro de resumo; sem RPC/migration; regras idênticas às do Faturamento.
- Permissão financeira em OR (`visao-geral` ou `cobrancas`) + permissão do painel; validação de escola da matrícula/turma; superadmin liberado.
- `getTurmasDaPessoa` estendido com `matricula_id`/ano letivo para vincular o Financeiro à matrícula selecionada; Identificação recebe todas as turmas.
- Quadro de Aulas: professor via join em `people`; intervalos lidos de `quadro_aulas.intervalos` e mesclados na grade.
- Parecer: `academico_pareceres_descritivos.disciplina_id` é `academico_matriz_disciplinas.id`; registro geral = `NULL`; sanitização na leitura. Indicadores: grupos de `getIndicadoresAvaliados` (disciplina ou Campo de Experiência).
- `accent`: light `#EEF2FF`/`#1E1B4B`, dark `#334155`/`#F1F5F9`; `chart-5` deixa de ser âmbar; inventário de migração de classes/componentes; docs atualizados.
- Extensões de UI: `StatCard` com `plainIcon`/`tooltip`; `PainelTabs` com aba financeira, `hiddenTabs` e sincronização de URL; remoção de subcards internos.

## Phase 1 — Design

- [data-model.md](./data-model.md): tabelas existentes consumidas, regras de derivação/situação, DTOs (`TurmaResumida`, `FinanceiroMatriculaPainel`, `ContextoPedagogicoTurma`, `QuadroAulasPainel`), matriz de permissões e tokens.
- [contracts/painel-aluno.md](./contracts/painel-aluno.md): contratos das actions (entradas, saídas, erros, escopo), contratos de UI por componente, textos dos tooltips e regras de filtro.
- [contracts/accent-migracao.md](./contracts/accent-migracao.md): tokens novos, regra de uso por papel e inventário de arquivos/ocorrências a migrar.
- [quickstart.md](./quickstart.md): roteiro de validação ponta a ponta (permissões, múltiplas matrículas, financeiro, parecer/indicadores, quadro, ocorrências, responsividade, comandos técnicos).

## Estratégia de implementação

### Fase A — Tokens `accent` e migração visual global

1. Atualizar `src/app/globals.css`: `--accent`/`--accent-foreground` light e dark; `--chart-5` (light) para violeta `#7C3AED`; comentários dos tokens.
2. Migrar usos conforme `contracts/accent-migracao.md`: hovers para `hover:bg-accent`; gradientes para `from-primary to-primary/80`; foco do login para `primary`; `StatusBadge info` para tokens `info`; caixa de aviso do diálogo de desconto para `warning`; “hoje” do DatePicker, ícones/badges de destaque e badges de turno Noturno para `primary`/`info`.
3. Remover a variante `accent` do `Button` e migrar os 2 usos do Censo para `secondary`.
4. Atualizar `DESIGN.md`, `.impeccable/design.json`, `AGENTS.md` (Regras #1–#4/#7/#10 e tabela de tokens) e `specs/002-design-system/catalog.md` para o novo papel do `accent`, `chart-5` e gradientes/foco.
5. Conferir contraste e varredura final por `text-accent`, `bg-accent/10` de marca, `from-primary to-accent` e `focus:border-accent`.

### Fase B — Base do Painel, Visão Geral, Desempenho simples, Acadêmico e Ocorrências

1. `painel-tabs.tsx`: incluir `financeiro` na ordem; suportar `hiddenTabs`; sincronizar aba ativa com `?tab=`; manter `disabledWhenNoTurma` para Desempenho, Acadêmico e Financeiro.
2. `getTurmasDaPessoa`: retornar `matricula_id`, `ano_letivo_id`, `ano_letivo_descricao`; manter deduplicação/filtro de ativas.
3. `stat-card.tsx`: props opcionais `plainIcon` (ícone em `text-primary` sem caixa) e `tooltip` (rótulo com `Tooltip`, foco por teclado); atualizar `card-kpis.tsx` com textos de tooltip e ícones sem fundo.
4. `card-identificacao.tsx`: remover avatar/iniciais; exibir todas as turmas com rótulo singular/plural; ícones `text-primary` sem fundo.
5. `card-saude.tsx`: `SectionHeader` sem chip; badges todas `primary`; título “Outras informações de saúde”; ajustar estado vazio.
6. `card-desempenho-disciplina.tsx` e `card-evolucao.tsx`: remover `Card`/título interno; filtros com `Label`; trocar hex fixos por tokens do gráfico; manter loading/empty.
7. `card-ocorrencias.tsx`: remover `Card`/título interno; helper de rótulo capitalizado com mapas legados.
8. `getQuadroAulas` + `card-quadro-aulas.tsx`: retornar `{ aulas, intervalos }`, incluir professor e mesclar linha(s) de intervalo na grade; tratar estados sem professor/intervalo/quadro.
9. `page.tsx`: armazenar a turma selecionada completa (`turmaId`, `matriculaId`, nome, ano), calcular permissão financeira, passar `turmas` à Identificação, adicionar `hiddenTabs` conforme permissão e preparar o atalho para a aba Financeiro.

### Fase C — Financeiro (somente leitura)

1. `faturamento-calculo.ts`: adicionar helper puro `calcularResumoMensalidades(mensalidades, hoje?)` com as regras do `data-model.md §2.2`; tipos em `faturamento-tipos.ts`.
2. `src/lib/actions/painel-financeiro.ts`: `getFinanceiroMatriculaPainel(matriculaId, pessoaLogadaId?)` com:
   - validação de sessão/permissões (`painel-aluno` + `faturamento.visao-geral` OR `faturamento.cobrancas`) e `validarEscolaDaPessoa`;
   - consulta de matrícula/turma/ano/etapa, plano, mensalidades e responsável (plano → fallback responsável financeiro ativo);
   - retorno do DTO sem dados de escrita/Asaas;
   - `plano: null` quando não há plano.
3. `card-financeiro-resumo.tsx`: busca por `matriculaId`, estados loading/erro/sem plano/sucesso, cabeçalho “Matrícula: {turma} — {ano}”, valores (mensalidade, pago, em aberto, vencido) e atalho para a aba Financeiro; ignora respostas fora de ordem ao trocar de matrícula.
4. `aba-financeiro.tsx`: cabeçalho completo da matrícula (turma, ano, etapa, origem/situação do plano, responsável), resumo (previsto, pago, em aberto, vencido), filtro de situação rotulado, tabela de mensalidades (competência/parcela, vencimento, valor com desconto, `MensalidadeBadge` de situação derivada, pagamento), empty states e estados de erro/loading; sem ações de escrita.
5. `page.tsx`: renderizar PageSection “Financeiro” na Visão Geral e a aba Financeiro apenas com permissão; sem turma → estado “Selecione uma turma”; matrícula sem plano → estado específico.

### Fase D — Parecer Descritivo e Avaliação por Indicadores

1. Actions em `painel-pessoa.ts` (ou módulo dedicado de leitura pedagógica, mantendo o padrão da feature):
   - `getContextoPedagogicoTurma(turmaId, pessoaLogadaId?)` com método/tipos/períodos/registro geral e disciplinas (`matriz_disciplina_id`, `disciplina_id`, `nome`), validando permissão do painel e escola da turma;
   - `getPareceresPainelAluno(alunoId, turmaId, pessoaLogadaId?)` com sanitização na leitura e allowlist equivalente ao salvamento.
2. `card-parecer-descritivo.tsx`: filtros rotulados Disciplina (omitido em registro geral) e Período; renderiza HTML sanitizado com classes de tipografia; estado vazio/loading/erro; seleção atualiza texto exibido.
3. `card-avaliacao-indicadores.tsx`: filtros rotulados Disciplina/Campo de Experiência e Período; tabela Indicador · Nível · Observação; estado vazio; usa dados de `getIndicadoresAvaliados` e contexto para períodos.
4. `page.tsx`: carregar contexto ao selecionar turma (com guarda de corrida); renderizar as PageSections “Parecer Descritivo” e “Avaliação por Indicadores” somente quando os respectivos flags estiverem ativos; ocultar quando não há método; manter estado ao trocar filtros sem refetch desnecessário.

### Fase E — Verificação e documentação

1. `npx tsc --noEmit`, `npx eslint` nos arquivos alterados/novos e `npx next build`.
2. Smoke Node dos helpers puros (resumo financeiro em datas de fronteira; capitalização de ocorrência; filtro de situação).
3. QA manual do [quickstart.md](./quickstart.md) (incluindo usuário sem permissão financeira, aluno com múltiplas matrículas, métodos de avaliação variados, professores/intervalos, dark mode e 360 px).
4. Atualizar `AGENTS.md` (seção de progresso) e referências de design system após a implementação; nenhuma migration a aplicar.
