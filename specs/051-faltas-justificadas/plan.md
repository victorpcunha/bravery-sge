# Implementation Plan: Faltas Justificadas — Catálogo, Diário e Lançamento em Lote

**Branch**: `051-faltas-justificadas` | **Date**: 2026-12-10 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/051-faltas-justificadas/spec.md`

## Summary

Criar o catálogo de justificativas de falta por escola (Configurações), permitir que o professor informe a justificativa ao marcar Falta Justificada no Diário (com estado de pendência), e oferecer à coordenação/secretaria o lançamento de faltas justificadas por período (Gestão Acadêmica), com abrangência das disciplinas/dias, datas futuras, bloqueio de sobreposição, confirmação de substituição e precedência sobre o Diário. O tratamento da falta passa a ser determinado pela justificativa (abonada = presença; não abonada = falta justificada) em todos os cálculos de frequência.

A abordagem técnica é: (1) duas tabelas novas (catálogo e período), (2) colunas de justificativa + snapshot nas tabelas de frequência existentes, (3) aplicação do período por materialização das aulas/dias em uma função SQL transacional, e (4) uma regra única de classificação de frequência (`P`/`F`/`FJ` + abono) consumida por todos os pontos de cálculo.

## Technical Context

**Language/Version**: TypeScript 5.x + React 19, Next.js (App Router, versão instalada no projeto)

**Primary Dependencies**: Next.js, React, shadcn/ui (Radix), Tailwind CSS v4, react-hook-form + zod v4, Supabase JS com `getSupabaseAdmin()` (service role), Sonner, date-fns, lucide-react. Nenhuma dependência nova.

**Storage**: PostgreSQL (Supabase). Migrations manuais em `supabase-migrations/` (aplicação via SQL Editor). Duas funções SQL (`SECURITY INVOKER`) para operações multi-linha atômicas.

**Testing**: `npx tsc --noEmit`, `npx next build`, eslint; QA manual guiado por `quickstart.md` (o projeto não possui suíte automatizada).

**Target Platform**: Web — desktop predominante 1366×768, celular a partir de 320 px.

**Project Type**: Web application single project (Next.js full-stack: server actions + client components).

**Performance Goals**: tela de lote com turma de 40 alunos carrega em até 2 s; aplicar/restaurar período de 5 dias × 6 aulas em até 3 s; listagens sem carga dupla (padrão da spec 050); confirmação de impacto sem truncar itens.

**Constraints**: server actions com validação de permissão no servidor; isolamento por escola; sem hex/cores fixas (tokens + `pdf-palette` não aplicável); 1 aba por tela; migrações sem CLI; período máximo sem limite rígido, mas com inserções em lote e índices por aluno/turma/data.

**Scale/Scope**: ~40 alunos por turma; ~6 aulas/dia; períodos de até ~30 dias (≈180 aulas por aluno no pior caso); catálogo com dezenas de justificativas por escola. 2 telas novas, 1 modal por grade de frequência, 2 diálogos de confirmação, 3 actions novas/estendidas.

## Constitution & Product Experience Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Constitution

| Princípio | Conformidade |
|-----------|--------------|
| I. Server Actions First | Toda leitura/escrita em `src/lib/actions/*`; a função SQL é apenas primitiva de persistência transacional chamada por uma action, não expõe regra de negócio ao cliente. |
| II. Security First | `validarPermissaoEstrita` em toda escrita e `validarPermissaoServer` em leitura; validação de escola da turma/matrícula; nenhuma permissão vinda do cliente é confiada. |
| III. Multi-Tenant by Design | Todas as tabelas novas têm `school_id` e todas as consultas filtram por escola; superadmin escolhe a unidade. |
| IV. Design Tokens | Componentes oficiais (`PageContainer`, `PageHeader`, `PageSection`, `FilterBar`, `ClickablePill`, `StatusBadge`, `EmptyState`, `ConfirmDialog`, `Table`), zero hex. |
| V. Dark Mode | Uso exclusivo de tokens (`bg-card`, `text-muted-foreground`, `border-border`, `bg-warning/10` etc.). |
| VI. shadcn/ui | `Dialog`, `Select`, `Input`, `Textarea`, `Button`, `Table`, `Tooltip`, `Popover`, `Calendar` já existentes. |
| VII. Migrations | `justificativas_falta.sql` + `patch_recursos_justificativas.sql`; nenhuma alteração manual de schema. |
| VIII. Auditability | Catálogo (individual + diff), justificativa do Diário (agregada), período (agregada com contagens e substituições). |
| IX. Feature-Based | `actions/`, `components/justificativas/`, `components/faltas-justificadas/`, `components/diario-classe/`. |
| X. No New Patterns | Nenhuma lib nova; funções SQL seguem precedente do projeto (`fn_buscar_pessoas_matriculadas`, `fn_buscar_auth_users_pessoa`). |
| XI. Design System First | Listagens seguem o layout oficial; tabela vira cartões em `<md`; estados vazios e confirmações oficiais. |

Exceção justificada: funções SQL transacionais — ver **Complexity Tracking**.

### Product Experience

- PE-101/102/103: cada tela tem um objetivo e uma ação principal (Nova Justificativa, Salvar Justificativa, Salvar período), com contexto de escola/ano/turma visível.
- PE-201/202/203/204/205: filtros antes da listagem; aluno e período em destaque; catálogo/alunos/períodos agrupados; impacto completo exibido em área rolável (não truncado).
- PE-302/304: catálogo e lote em listagem + modal; formulários com validação inline.
- PE-401/402/403/404/405: confirmação para substituir/restaurar/excluir; erro de sobreposição informa o período existente; sucesso discreto; operação em andamento comunicada; rascunho preservado em falha.
- PE-501/502: estados vazios contextuais (sem justificativas × filtro sem resultado × turma sem alunos × período sem aulas/dias).
- PE-601/602/603/604: cartões em mobile, alvos ≥ 36–44 px, lista de impacto rolável, sem rolagem horizontal nas telas novas e modais; no Diário, a lista móvel de presença continua sendo usada no celular.
- PE-701/703/704: fluxo filtrar turma → aluno → período → confirmar; turma obrigatória reduz escolhas.
- PE-802/805: destaque de FJ/pendência/bloqueio; listas longas com scroll interno.
- PE-901/902/904/905: rótulos textuais além de cor; navegação por teclado; pills com `aria-pressed`; linguagem do domínio.

Nenhuma decisão do plano contradiz os princípios; não há trade-off pendente.

## Project Structure

### Documentation (this feature)

```text
specs/051-faltas-justificadas/
├── plan.md
├── research.md
├── data-model.md
├── contracts/
│   ├── justificativas-catalogo.md
│   ├── faltas-justificadas-periodo.md
│   └── diario-justificativas.md
├── quickstart.md
└── tasks.md            # gerado por /speckit.tasks
```

### Source Code (repository root)

```text
src/
├── lib/
│   ├── frequencia-regras.ts                 # NOVO (neutro): classificação P/F/FJ + abono
│   ├── justificativas-regras.ts             # NOVO (neutro): snapshots, chaves, resumo de impacto
│   ├── actions/
│   │   ├── justificativas-falta.ts          # NOVO: catálogo (CRUD + ativas)
│   │   ├── faltas-justificadas.ts           # NOVO: lote por período (simular/salvar/excluir/listar)
│   │   ├── diario-justificativas.ts         # NOVO: justificativa da célula (salvar/excluir)
│   │   ├── diario-classe.ts                 # estendido: snapshot/pendência/bloqueio + lote
│   │   ├── boletim.ts                       # estendido: coluna de abono no cálculo
│   │   ├── dashboard.ts                     # estendido
│   │   ├── rendimento.ts                    # estendido
│   │   ├── fechamento-turma.ts              # estendido
│   │   ├── conselho-classe.ts               # estendido
│   │   ├── painel-pessoa.ts                 # estendido (agregações por status)
│   │   └── portal.ts                        # comentário/engine herdado
│   ├── navegacao.tsx                        # + Configurações e Faltas Justificadas
│   ├── tab-routes.tsx                       # + 2 módulos e rotas
│   └── route-access.ts                      # derivado automaticamente
├── app/(app)/
│   ├── configuracoes/justificativas-falta/page.tsx      # NOVO
│   └── gestao-academica/faltas-justificadas/page.tsx    # NOVO
└── components/
    ├── justificativas/
    │   ├── justificativa-filtros.tsx        # NOVO
    │   ├── justificativa-form-dialog.tsx    # NOVO
    │   └── justificativa-tabela.tsx         # NOVO (tabela + cartões mobile)
    ├── faltas-justificadas/
    │   ├── faltas-filtros.tsx               # NOVO
    │   ├── aluno-faltas-card.tsx            # NOVO (aluno + períodos)
    │   ├── justificar-faltas-dialog.tsx     # NOVO
    │   ├── impacto-substituicao-dialog.tsx  # NOVO
    │   └── periodos-aluno-lista.tsx         # NOVO
    └── diario-classe/
        ├── justificativa-dialog.tsx         # NOVO (professor/coordenação)
        ├── frequencia-bloqueada-dialog.tsx  # NOVO (alerta de itens não alterados)
        ├── frequencia-por-dia.tsx           # estendido
        ├── frequencia-por-aula.tsx          # estendido
        └── lista-presenca-mobile.tsx        # estendido (ação de justificativa)

supabase-migrations/
├── justificativas_falta.sql                 # NOVO: tabelas, colunas, índices, RPCs
└── patch_recursos_justificativas.sql        # NOVO: 2 recursos de permissão
```

**Structure Decision**: manter o padrão feature-based do projeto: actions por domínio, componentes por feature, neutral helpers em `src/lib` quando precisam ser importados por server e client (sem `'use server'`).

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Duas funções SQL transacionais (aplicar/remover período) | FR-058 exige atomicidade ao substituir/restaurar dezenas de linhas; o cliente Supabase não expõe transação multi-statement | Upsert + delete em duas chamadas pode deixar o período aplicado pela metade em caso de falha; compensação manual adiciona estados inconsistentes |
| Coluna `snapshot_anterior JSONB` nas tabelas de frequência | Restaurar exatamente o que o professor lançou (inclusive FJ com justificativa) ao excluir/reduzir período (FR-048/051) | Guardar apenas o status perderia a justificativa do professor; tabela de histórico paralela duplicaria todo o registro e complicaria as consultas atuais |

## Phase 0 — Research (resumo)

Decisões completas em [research.md](./research.md). Principais:

1. **Materializar o período em linhas de frequência** (em vez de resolver virtualmente na leitura): o Diário já lê as tabelas, o bloqueio do professor vira uma checagem de coluna e os cálculos não precisam de merge de períodos.
2. **Snapshot do abono por lançamento** (`justificativa_abonada`): garante “alteração de abono vale só para lançamentos posteriores”.
3. **Snapshot JSONB do registro anterior**: restauração fiel ao excluir/reduzir período.
4. **RPC transacional**: aplica/restaura tudo ou nada; lock por aluno+turma serializa lançamentos concorrentes.
5. **Regra única `classificarRegistroFrequencia`**: elimina as 10+ cópias da lógica atual de FJ.
6. **Período como uma unidade**: editar período reaplica o tratamento a todo o intervalo; editar o catálogo não altera períodos já salvos.
7. **Elegibilidade**: dias letivos do calendário ∩ funcionamento ∩ matrícula; aulas = horários ativos ∩ dias letivos ∩ quadro vigente, mais aulas extras ativas.
8. **Sem exclusão do catálogo**: apenas ativo/inativo; rótulo “(inativa)” é derivado do `ativo=false`.
9. **Módulos próprios**: `justificativas-falta` (Configurações) e `faltas-justificadas` (Gestão Acadêmica), com recursos `modulo.recurso`.
10. **Leitura do catálogo para lançamentos**: action valida qualquer um dos três recursos (configuração, diário ou lote) para não bloquear professores.

## Phase 1 — Design & Contracts

Artefatos:

- [data-model.md](./data-model.md): tabelas, colunas, constraints, índices, máquina de estados e contratos das RPCs.
- [contracts/justificativas-catalogo.md](./contracts/justificativas-catalogo.md)
- [contracts/faltas-justificadas-periodo.md](./contracts/faltas-justificadas-periodo.md)
- [contracts/diario-justificativas.md](./contracts/diario-justificativas.md)
- [quickstart.md](./quickstart.md)

## Post-Design Constitution Re-check

- Sem novas dependências npm; sem novos padrões de UI.
- Funções SQL restritas a persistência; regra de negócio permanece nas actions (e no helper neutro).
- Auditoria e permissões previstas em todas as mutações.
- Nenhuma consulta sem `school_id`; superadmin mantém seleção explícita.
- Design system reutilizado; nenhuma cor fora dos tokens.
- Gate aprovado.
