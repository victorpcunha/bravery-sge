# Implementation Plan: Acompanhamento de Frequências — Consulta por Turma e por Aluno

**Branch**: `052-acompanhamento-frequencias` | **Date**: 2026-12-10 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/052-acompanhamento-frequencias/spec.md`

## Summary

Criar a tela de consulta **Acompanhamento de Frequências** em Gestão Acadêmica, com filtros de Unidade Escolar (superadmin), Ano letivo, Turma e Aluno, e um card de acompanhamento com filtro Mês. Com aluno selecionado, a tela exibe o Resumo do aluno, o bloco Por disciplina (somente Aula Dada) e o bloco Por mês; sem aluno, exibe uma tabela única da turma com uma linha por aluno e abertura da visão individual pelo nome. A tela é somente leitura e não gera auditoria.

A abordagem técnica é: (1) estender o acumulador de frequência existente (`frequencia-calculo.ts`) com faltas justificadas e janela de datas, mantendo `classificarRegistroFrequencia` como a única regra de classificação; (2) criar um módulo neutro de agregação por disciplina, mês e aluno; (3) criar as actions de consulta com escopo de escola e permissão; (4) alinhar a aba Aluno do Diário de Classe ao mesmo acumulador, corrigindo a divergência atual de janela da matrícula e horários inativos; (5) registrar o recurso `gestao-academica.acompanhamento-frequencias`, o item de menu e o módulo de aba. Nenhuma tabela nova é criada; a única migration é o seed do recurso de permissão.

## Technical Context

**Language/Version**: TypeScript 5.x + React 19, Next.js 16.2.4 (App Router, conforme `node_modules/next/dist/docs/`)

**Primary Dependencies**: Next.js, React, shadcn/ui (Radix), Tailwind CSS v4, `getSupabaseAdmin()` (service role), Sonner, lucide-react. Nenhuma dependência nova.

**Storage**: PostgreSQL (Supabase). Nenhuma tabela ou coluna nova. Uma migration de seed em `supabase-migrations/patch_recurso_acompanhamento_frequencias.sql`, aplicada manualmente via SQL Editor.

**Testing**: `npx tsc --noEmit`, `npx next build`, `npx eslint`; QA manual guiado por [quickstart.md](./quickstart.md) (o projeto não possui suíte automatizada).

**Target Platform**: Web — desktop predominante 1366×768, responsivo de 320 px a telas maiores, sem rolagem horizontal.

**Project Type**: Web application single project (Next.js full-stack: Server Actions + client components).

**Performance Goals**: tabela da turma com ~40 alunos e ~8 mil registros anuais carrega em até 2 s; visão individual em até 1,5 s; troca de mês preserva os dados exibidos e conclui em até 1 s; nenhuma consulta é truncada pelo limite de linhas do PostgREST (leitura paginada).

**Constraints**: permissão validada no servidor; isolamento por escola; consultas não geram auditoria; tokens de design (zero hex); 1 aba por tela; sem rolagem horizontal em 320–1440 px; tabelas viram cartões em `<md`; nenhuma escrita em frequência; nenhuma alteração em regras de aprovação, recuperação ou fechamento.

**Scale/Scope**: ~40 alunos por turma; ~200 dias letivos; até ~6 aulas/dia (≈8 mil registros aluno-dia por turma/ano no pior caso); 1 tela nova, 4 actions de leitura, 1 helper neutro, 1 componente de filtro de aluno, 3 blocos de visão individual + 1 tabela de turma.

## Constitution & Product Experience Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Constitution

| Princípio | Conformidade |
|-----------|--------------|
| I. Server Actions First | Toda leitura ocorre em `src/lib/actions/acompanhamento-frequencias.ts`; o helper `src/lib/acompanhamento-frequencia.ts` é neutro (sem `'use server'`) e contém apenas agregação pura. Nenhuma API Route. |
| II. Security First | `validarPermissaoServer` no recurso `gestao-academica.acompanhamento-frequencias` em toda action; `validarEscolaDaPessoa` contra URL/parâmetros adulterados; `pessoaId` obrigatório; nenhuma permissão confiada ao cliente. |
| III. Multi-Tenant by Design | Toda consulta filtra por `school_id`; superadmin escolhe a unidade; usuário de escola não acessa outra unidade; turma e matrículas validadas contra a escola informada. |
| IV. Design Tokens | `PageContainer`, `PageHeader`, `PageSection`, `Select`, `Table`, `Pagination`, `EmptyState`, `StatusBadge`; zero hexadecimal; percentuais usam tokens semânticos (`text-success`, `text-destructive`, `text-muted-foreground`). |
| V. Dark Mode | Uso exclusivo de tokens (`bg-card`, `bg-muted`, `text-foreground`, `border-border`, `bg-primary/10`). |
| VI. shadcn/ui | `Select`, `Popover`, `Command`, `Button`, `Table`, `Tooltip`, `Skeleton` já existentes; nenhum `<select>`/`<table>` nativo estilizado. |
| VII. Migrations | Apenas `patch_recurso_acompanhamento_frequencias.sql` (seed de recurso). Nenhuma alteração estrutural. |
| VIII. Auditability | Consultas não geram auditoria (FR-003); as alterações de frequência continuam auditadas nas telas de origem. Nenhuma escrita nesta feature. |
| IX. Feature-Based | `actions/acompanhamento-frequencias.ts`, `components/acompanhamento-frequencias/`, `app/(app)/gestao-academica/acompanhamento-frequencias/`. |
| X. No New Patterns | Nenhuma lib nova; nenhuma tabela nova; reutiliza o acumulador de frequência da spec 049, o padrão de filtros do Rendimento, o padrão de listagem mobile das specs 007/008 e o `Pagination` oficial. |
| XI. Design System First | Layout de acompanhamento com filtros e blocos; tabela da turma segue o padrão de listagem com cartões em `<md`; estados vazios e carregamento oficiais. |

Nenhuma violação; nenhuma exceção necessária. Ver **Complexity Tracking**.

### Product Experience

| Princípio | Decisão de implementação |
|-----------|--------------------------|
| PE-101 | A tela tem um objetivo único: consultar frequência. Não há ação de escrita; o único comando é a abertura do aluno na tabela da turma. |
| PE-102 | `PageHeader` "Acompanhamento de Frequências" com descrição "Consulte a frequência da turma e de cada aluno"; filtros antes do conteúdo. |
| PE-201 | Na visão individual, o Resumo vem primeiro; o percentual total é o maior elemento; disciplinas e meses são detalhamentos. |
| PE-202 | Filtros no topo; Resumo e percentual visíveis acima da dobra em 1366×768. |
| PE-203 | Percentual com tipografia de KPI (36 px, `tabular-nums`); contagens em cards secundários; colunas de apoio em `text-muted-foreground`. |
| PE-204 | Resumo, Por disciplina e Por mês são blocos com cabeçalho próprio, separados visualmente dentro do card de Acompanhamento. |
| PE-205 | Visão da turma paginada (10/página); detalhamento por disciplina/mês só na visão individual. |
| PE-301 | Layout de acompanhamento: card de filtros + card de indicadores/tabelas, sem formulário de escrita. |
| PE-302 | A visão da turma usa tabela/lista com nome acionável, paginação e busca no filtro Aluno. |
| PE-402 | Falha de consulta exibe `toast.error` com mensagem do domínio e `EmptyState` com ação "Tentar novamente". |
| PE-404 | Skeleton na primeira carga e indicador discreto de atualização nas trocas de filtro; dados anteriores permanecem visíveis. |
| PE-501 | Estados vazios contextuais: superadmin sem escola, turma sem alunos, turma sem registros, aluno sem registros, erro de consulta. |
| PE-502 | "Filtro sem resultado" (busca de aluno) é distinto de "turma sem alunos" e de "turma sem registros". |
| PE-601 | A tabela da turma, o filtro de aluno e os blocos funcionam em uma coluna no celular. |
| PE-602 | Tabelas em `≥md`; cartões em `<md`; nenhuma rolagem horizontal em 320–1440 px; colunas numéricas com `tabular-nums`. |
| PE-603 | Selects, botões, pills e o nome do aluno com área de toque ≥ 44 px no celular. |
| PE-604 | No celular, cada cartão de aluno prioriza nome, %, faltas e faltas justificadas; métricas secundárias ficam abaixo. |
| PE-701 | Fluxo: escola (quando superadmin) → ano letivo → turma → (opcional) aluno → consulta. |
| PE-703 | Contexto visível no cabeçalho do card: ano letivo, turma, aluno e mês selecionado. |
| PE-704 | Ano letivo pré-selecionado; turma obrigatória; aluno opcional; nenhuma consulta sem contexto. |
| PE-801 | Percentuais e contagens em tabelas, com cabeçalhos claros e linha de total. |
| PE-803 | Disciplinas e meses usam o mesmo conjunto de colunas, permitindo comparação vertical. |
| PE-804 | O bloco Por mês ordena os meses cronologicamente e evidencia a evolução da frequência. |
| PE-805 | Paginação na turma; Visão individual concentra o detalhamento; nenhuma tabela gigante sem paginação. |
| PE-901 | "Sem registros" é texto; percentuais usam cor + valor; nenhum estado depende só de cor. |
| PE-902 | Filtros, tabela, paginação e nome do aluno são operáveis por teclado; foco visível; `aria-label` nos selects. |
| PE-904 | O filtro Mês e o filtro Aluno exibem o valor selecionado e permitem limpar; pills/ícones comunicam estado. |
| PE-905 | Mensagens do domínio: "Sem registros", "Ainda não há registros de frequência para esta turma neste ano letivo.", "Selecione a unidade escolar". |

Nenhuma decisão do plano contradiz os princípios. Não há trade-off pendente.

## Project Structure

### Documentation (this feature)

```text
specs/052-acompanhamento-frequencias/
├── plan.md
├── research.md
├── data-model.md
├── contracts/
│   ├── acompanhamento-actions.md
│   └── acompanhamento-ui.md
├── quickstart.md
└── tasks.md            # gerado por /speckit.tasks
```

### Source Code (repository root)

```text
src/
├── lib/
│   ├── acompanhamento-frequencia.ts            # NOVO (neutro): meses, recortes e agregações puras
│   ├── frequencia-calculo.ts                   # ESTENDIDO: faltasJustificadas + janela de datas
│   ├── frequencia-regras.ts                    # REUTILIZADO: classificação única P/F/FJ + abono
│   ├── actions/
│   │   ├── acompanhamento-frequencias.ts       # NOVO: 4 actions de consulta
│   │   └── diario-classe.ts                    # ESTENDIDO: getFrequenciasAlunosTurma usa o acumulador único
│   ├── navegacao.tsx                           # + item "Acompanhamento de Frequências"
│   ├── tab-routes.tsx                          # + módulo e rota
│   └── route-access.ts                         # derivado automaticamente (nenhuma edição)
├── app/(app)/gestao-academica/acompanhamento-frequencias/page.tsx   # NOVO
└── components/acompanhamento-frequencias/
    ├── acompanhamento-page-client.tsx          # NOVO: estado, filtros e orquestração
    ├── acompanhamento-filtros.tsx              # NOVO: card de filtros
    ├── filtro-aluno.tsx                        # NOVO: busca por nome/CPF, limpar
    ├── resumo-aluno.tsx                        # NOVO: Bloco 1
    ├── tabela-disciplinas.tsx                  # NOVO: Bloco 2 (tabela/cartões)
    ├── tabela-meses.tsx                        # NOVO: Bloco 3 (tabela/cartões)
    ├── tabela-turma.tsx                        # NOVO: visão da turma (tabela/cartões)
    └── format.ts                               # NOVO: percentual, inteiro e "Sem registros"

supabase-migrations/
└── patch_recurso_acompanhamento_frequencias.sql   # NOVO: seed do recurso de permissão
```

**Structure Decision**: manter o padrão feature-based do projeto: actions por domínio, componentes por feature, helpers neutros em `src/lib` (importáveis por server e client), módulo próprio na navegação/abas. A tela é 1 rota e 1 módulo de aba, seguindo o padrão "1 submenu = 1 aba" da spec 016.

## Complexity Tracking

Nenhuma violação constitucional. Não há exceções a justificar.

**Mudança de comportamento intencional (não é violação)**: `getFrequenciasAlunosTurma` (Diário de Classe, aba Aluno) passa a usar o acumulador único com janela da matrícula e horários ativos. Isso pode alterar percentuais exibidos para alunos com registros fora da janela ativa ou vinculados a horários inativos — exatamente os casos em que o Diário divergia do Dashboard. A mudança é exigida pela paridade da spec (FR-019/FR-035) e será validada no quickstart antes da entrega.

## Phase 0 — Research (resumo)

Decisões completas em [research.md](./research.md). Principais:

1. **Estender o acumulador existente** (`acumularRegistrosFrequencia`) com `faltasJustificadas` e janela opcional, em vez de criar um motor novo. Mantém `classificarRegistroFrequencia` como única regra e garante paridade por construção.
2. **Alinhar o Diário** (`getFrequenciasAlunosTurma`) ao acumulador, com janela da matrícula e horários ativos; a aba Aluno passa a coincidir com Dashboard e com a nova tela.
3. **Leitura paginada** com `.range()` em loop para não truncar em 1.000 linhas (limite padrão do PostgREST); uma consulta por tabela de frequência, ordenada por `id` para estabilidade.
4. **Bulk por turma** na visão da turma (uma leitura de frequências + matrículas + horários); **bulk por aluno** na visão individual (uma leitura do ano, agregada em memória).
5. **Mês como `YYYY-MM`** para suportar ano letivo que cruza o ano civil; rótulo com o nome do mês e o ano quando o intervalo abrange mais de um ano.
6. **Janela efetiva = ano letivo ∩ matrícula** (data_matricula…data_saida); registros fora da janela não entram em nenhum bloco.
7. **Disciplina = disciplina curricular**, com dedupe por `disciplina_id` a partir dos itens de matriz; registros sem item reconhecido vão para "Sem disciplina" para fechar a soma do total.
8. **Sem RPC/tabela nova**: a regra permanece em TypeScript; o banco só fornece os registros. Evita duplicar o motor em SQL e mantém a paridade com Diário/Dashboard.
9. **Filtro de aluno local**: a turma carrega todos os alunos uma vez (≤ ~50) e o `filtro-aluno` busca por nome/CPF em memória; evita uma action de busca por tecla.
10. **Sem auditoria**: nenhuma escrita; as consultas não geram registro de auditoria.
11. **Recurso e módulo próprios**: `gestao-academica.acompanhamento-frequencias`, item no submenu Gestão Acadêmica e módulo `acompanhamento-frequencias` em `tab-routes`.
12. **Estados e mensagens**: "Sem registros" quando não há lançamentos; a mensagem de turma sem registros é exibida uma vez, no nível do card, e não substitui os estados de aluno.

## Phase 1 — Design & Contracts

Artefatos:

- [data-model.md](./data-model.md): entidades existentes reutilizadas, campos, janelas, invariantes de cálculo, validações e consultas.
- [contracts/acompanhamento-actions.md](./contracts/acompanhamento-actions.md): assinaturas, permissões, escopo, retornos e erros das 4 actions.
- [contracts/acompanhamento-ui.md](./contracts/acompanhamento-ui.md): contratos dos blocos, estados, responsividade e acessibilidade.
- [quickstart.md](./quickstart.md): cenários de validação end-to-end e comandos de verificação.

### Ordem de implementação sugerida

1. Estender `frequencia-calculo.ts` (faltas justificadas + janela) e cobrir os consumidores existentes com `tsc`.
2. Criar `acompanhamento-frequencia.ts` (meses, recortes, agrupamentos) e as 4 actions.
3. Alinhar `getFrequenciasAlunosTurma` ao acumulador único.
4. Seed do recurso, navegação e módulo de aba.
5. Página + filtros + filtro de aluno.
6. Blocos da visão individual e tabela da turma (desktop + mobile).
7. Estados vazios, carregamento, erros, acessibilidade e ajustes de responsividade.
8. Verificação: `tsc`, `eslint`, `next build` e quickstart.

## Riscos e Mitigações

| Risco | Mitigação |
|-------|-----------|
| Percentuais do Diário mudarem para alguns alunos | Mudança intencional e documentada; quickstart compara Diário × Acompanhamento × Dashboard antes da entrega; registrar no relatório os casos corrigidos. |
| Consulta anual truncada pelo limite do PostgREST | Leitura paginada com `.range()` e ordenação estável; quickstart valida contagem de linhas contra `count` do banco. |
| Ano letivo que cruza o ano civil | Chave de mês `YYYY-MM`, rótulo com ano quando necessário e testes manuais com intervalo fictício. |
| Registros vinculados a itens de matriz duplicados (mesma disciplina em períodos) | Dedupe por `disciplina_id`; fallback "Sem disciplina" para preservar a soma. |
| Turma AEE/complementar sem etapa/matriz | Critério `por_dia` por fallback (mesma regra do Diário); bloco Por disciplina não aparece. |
| Performance do Diário após o alinhamento | Reutiliza os mesmos índices por turma/aluno; paginação só quando necessário; quickstart mede a atualização após salvar frequência. |

## Post-Design Constitution Re-check

- Sem dependências novas, sem tabelas novas e sem RPC; apenas 1 migration de seed de recurso.
- Regra de negócio permanece em TypeScript, com uma única classificação (`frequencia-regras.ts`) e um único acumulador (`frequencia-calculo.ts`).
- Permissão e escopo de escola validados no servidor em todas as leituras; `pessoaId` obrigatório.
- Consultas não geram auditoria; nenhuma escrita em frequência.
- Design System reutilizado; zero cores fora dos tokens; tabelas viram cartões em mobile.
- Paridade Diário × Acompanhamento × Dashboard coberta por decisão de arquitetura e por cenário de quickstart.
- Gate aprovado.
