# Implementation Plan: Cópia Automática de Etapas e Subetapas ao Criar Novo Ano Letivo

**Branch**: `main` | **Date**: 2026-12-30 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/067-copia-etapas-ano-letivo/spec.md`

## Summary

Ao criar um novo ano letivo (**Gestão Acadêmica > Estrutura Acadêmica > Calendários**), o sistema passa a copiar automaticamente para o novo ano todas as etapas de ensino e subetapas configuradas no ano letivo de referência da mesma escola. O profissional não precisa reconfigurar nada; depois, na tela de **Etapas**, remove/ajusta o que não quiser apenas no novo ano (desativando etapas, editando/excluindo subetapas), sem afetar o ano de origem.

Abordagem técnica:
- **Migration** `supabase-migrations/patch_copia_etapas_ano_letivo.sql` (**aplicar via SQL Editor**): `CREATE OR REPLACE FUNCTION public.academico_ano_letivo_criar(...)` estendida para, na mesma transação do insert do ano letivo (e sob o mesmo lock por escola), localizar o ano de referência e copiar etapas (`academico_etapas_ensino`) e subetapas (`academico_subetapas`), retornando o detalhamento do que foi copiado em `copia_etapas`. Falha na cópia reverte tudo (sem ano parcial, sem etapas parciais).
- **Módulo neutro** `src/lib/etapas-copia.ts` (sem `'use server'`/Supabase): tipos do resumo da cópia, normalização do retorno da RPC, contagem de etapas/subetapas, mensagem canônica de retorno e mensagem de erro atômico.
- **Server Action** `src/lib/actions/calendarios.ts`: `createAnoLetivo` passa a retornar `{ ano, copiaEtapas }`, interpreta `copia_etapas` da RPC, registra auditoria da cópia no módulo `Estrutura Acadêmica — Etapas` (criação consolidada com o detalhamento das etapas/subetapas) e converte exceções da RPC em mensagem clara de tentar novamente.
- **UI** `TabCalendarios.tsx`: consome o novo retorno e exibe toast de sucesso com as quantidades copiadas (ou informando que não havia etapas de referência). Nenhuma etapa adicional no formulário de criação e nenhuma alteração na tela/actions de Etapas (a cópia é automática e a remoção usa os controles existentes).

**1 migration; 0 novas dependências npm; 0 novas rotas/permissões; 0 alterações de schema (tabelas/colunas/índices).**

## Technical Context

**Language/Version**: TypeScript 5.x + React 19.2, Next.js 16.2.4 (App Router, conforme `node_modules/next/dist/docs/`), Node.js 24.

**Primary Dependencies**: Next.js Server Actions, Supabase (`@supabase/supabase-js` via `getSupabaseAdmin()`), PostgreSQL/Supabase RPCs (padrão já usado em `patch_ano_letivo_regras.sql`, `justificativas_falta.sql`), shadcn/ui (`Sonner`/toast existente; nenhum componente novo), módulos neutros compartilhados (`src/lib/ano-letivo-regras.ts`, novo `src/lib/etapas-copia.ts`). Nenhuma dependência nova.

**Storage**: PostgreSQL (Supabase).
- **Migration nova** `supabase-migrations/patch_copia_etapas_ano_letivo.sql` (**aplicar via SQL Editor antes de publicar/testar**):
  - `CREATE OR REPLACE FUNCTION public.academico_ano_letivo_criar(p_school_id UUID, p_descricao TEXT, p_data_inicio DATE, p_data_termino DATE, p_status TEXT) RETURNS JSONB` — mesmo contrato de entrada e mesmas validações/bloqueios da spec 066; acrescenta a cópia transacional e o campo de retorno `copia_etapas`.
  - Tabelas existentes usadas (sem alteração de schema): `academico_anos_letivos`, `academico_etapas_ensino` (`school_id`, `ano_letivo_id` ON DELETE CASCADE, `etapa_codigo`, `etapa_nome`, `etapa_tipo`, `ativa`, `created_at`, `updated_at`; UNIQUE `(school_id, ano_letivo_id, etapa_codigo)`), `academico_subetapas` (`etapa_ensino_id` ON DELETE CASCADE, `nome`, timestamps).
  - Reassert de `REVOKE`/`GRANT EXECUTE ... TO service_role` e `COMMENT` da função.
  - Sem `CREATE TABLE`, `ALTER TABLE`, índices ou triggers novos.

**Testing**: o projeto não possui suíte automatizada. Verificação por `npx tsc --noEmit`, `npx eslint` nos arquivos novos/alterados, `npx next build`, smoke Node dos helpers puros de `src/lib/etapas-copia.ts` (sem banco) e QA manual guiado por [quickstart.md](./quickstart.md) (cenários 3.1–3.12 + SQL de apoio, incluindo simulação de falha atômica e isolamento por escola).

**Target Platform**: Web — desktop predominante 1366×768; responsivo de 320 px a telas maiores; Light Mode e Dark Mode via tokens do Design System.

**Project Type**: Aplicação web single project (Next.js full-stack: Server Actions + client components).

**Performance Goals**:
- Criação de ano letivo + cópia: uma única chamada RPC (antes já era uma chamada) — mesmo tempo percebido de salvamento (≤ 2 s), sem requisições adicionais no caminho crítico.
- Cópia de dezenas de etapas/subetapas na mesma transação, em laço por etapa (volume típico 5–60 etapas); sem chamadas de rede por item.
- Feedback por toast imediato após a conclusão; sem recarregar a página.

**Constraints**:
- Cópia **atômica** com a criação: falha na cópia reverte o ano letivo e não deixa etapas/subetapas parciais (transação PostgreSQL única).
- Origem: ano letivo da mesma escola com etapas cadastradas, priorizando o ano `ativo` e, na ausência dele (ou de etapas nele), o ano com `data_inicio` mais recente (desempate por `created_at` e `id`); exclui o próprio novo ano. Sem origem → nenhuma cópia, sem erro.
- Preservar código, nome, tipo e `ativa` das etapas; copiar todas as subetapas vinculadas; registros novos e independentes (IDs novos; `ano_letivo_id` = novo ano).
- Prevenção de duplicidade: `ON CONFLICT (school_id, ano_letivo_id, etapa_codigo) DO NOTHING`; subetapas só para etapas efetivamente inseridas.
- Nunca copiar entre escolas; `school_id` da origem = `school_id` do destino; nenhum dado do ano de origem é alterado.
- Servidor autoritativo: toda criação via `academico_ano_letivo_criar` recebe a cópia; regras existentes da spec 066 preservadas (unicidade de ativo/planejamento, bloqueios, `data_termino` informativa).
- Permissões existentes preservadas (`exigirSessaoInterna`, `validarEscolaDaPessoa`); nenhum recurso novo.
- Auditoria: criação do ano mantida em `Estrutura Acadêmica — Anos Letivos`; cópia registrada em `Estrutura Acadêmica — Etapas` (best-effort, após sucesso); falhas/bloqueios não auditam sucesso.
- Interfaces `'use server'` exportam apenas funções assíncronas; tipos/helpers/mensagens ficam no módulo neutro `src/lib/etapas-copia.ts` (importável por client component e smoke Node).
- Sem novas dependências npm, rotas, permissões, tabelas/colunas, alterações no Censo ou em calendários/eventos.

**Scale/Scope**: 2–10 anos letivos por escola; ~5–60 etapas/subetapas por escola; 1 migration (1 função substituída); 1 módulo neutro novo; 2 arquivos de código alterados (`calendarios.ts`, `TabCalendarios.tsx`); 0 novas rotas/permissões/deps npm.

## Constitution & Product Experience Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Constitution

| Princípio | Conformidade |
|-----------|--------------|
| I. Server Actions First | A regra de cópia é exposta à aplicação apenas por `createAnoLetivo` (Server Action em `src/lib/actions/calendarios.ts`). A RPC SQL permanece como mecanismo de atomicidade transacional chamado exclusivamente pela action (mesmo padrão das RPCs da spec 066); helpers puros/mensagens em `src/lib/etapas-copia.ts` (neutro). Sem API Routes. |
| II. Security First | `createAnoLetivo` mantém `exigirSessaoInterna` e `validarEscolaDaPessoa(pessoaId, schoolId)`; a cópia é feita no servidor/SQL, de forma autoritativa, sempre a partir de anos da própria escola. Nenhuma confiança em dados do frontend; mensagens não expõem detalhes internos. |
| III. Multi-Tenant by Design | Origem e destino filtram por `school_id`; nunca há cópia entre escolas. Superadmin opera na escola selecionada; sem hardcode. |
| IV. Design Tokens over Hardcoded Styles | Não há UI nova; apenas mensagem em toast (Sonner) já estilizado pelo sistema. Nenhum hex/estilo hardcoded. |
| V. Dark Mode Compatibility | Toast/componentes existentes já usam tokens; nenhum elemento visual novo. |
| VI. shadcn/ui as UI Standard | Nenhum componente de UI novo; reutiliza toast (Sonner) e telas existentes. |
| VII. Database Through Migrations | A alteração da função SQL fica exclusivamente em `supabase-migrations/patch_copia_etapas_ano_letivo.sql`; nenhuma alteração manual de schema; sem mudança estrutural de tabelas/colunas/índices. Convenções existentes (`nome`, `descricao`, `ativa`, `status`) preservadas. |
| VIII. Auditability First | Criação do ano continua auditada em `academico_anos_letivos`; a criação das etapas/subetapas copiadas é registrada em auditoria (`modulo: 'Estrutura Acadêmica — Etapas'`, `entidade: 'academico_etapas_ensino'`, `acao: 'criar'`, `entidade_id: novo.id`, snapshot completo em `dados_novos` com origem e itens copiados). Best-effort; bloqueios não auditam. |
| IX. Feature-Based Architecture | Regras puras/textos em `src/lib/etapas-copia.ts`; persistência/ação em `src/lib/actions/calendarios.ts`; UI na tela existente `TabCalendarios.tsx`; sem estruturas paralelas. |
| X. No New Patterns Without Approval | Nenhuma biblioteca, estado global, API Route, tabela, permissão ou padrão novo. Reutiliza RPC transacional (padrão aprovado na spec 066), Server Action e toast Sonner existentes. |
| XI. Design System First | Nenhum componente novo; feedback via toast oficial já existente. Sem alteração visual das telas de Calendários/Etapas. |

Nenhuma violação constitucional identificada; nenhuma exceção necessária (ver **Complexity Tracking**).

### Product Experience

| Princípio | Decisão de implementação |
|-----------|--------------------------|
| PE-101 | A tela de Etapas continua com o objetivo único de configurar etapas/subetapas por ano letivo; a cópia elimina o retrabalho de recadastrar tudo no novo ano. |
| PE-102 | Ao selecionar o novo ano na tela de Etapas, as etapas/subetapas já aparecem; o toast de criação informa o que foi copiado, tornando o comportamento evidente. |
| PE-402 | Falha na cópia informa o problema e o próximo passo ("Nenhuma alteração foi salva. Tente novamente."), sem deixar ano parcial. |
| PE-501 | Sem etapas de referência, o ano é criado vazio normalmente e a tela de Etapas mantém o estado vazio orientando o cadastro pela escola; o toast explica que não havia etapas anteriores para copiar. |
| PE-601 | Toast e tela de Etapas operáveis em qualquer dispositivo; nenhum passo adicional no formulário de criação. |
| PE-602 | Nenhuma mudança de layout; telas existentes já adaptadas de 320 px ao desktop; textos de toast curtos. |
| PE-901 | Feedback da cópia é textual (quantidades e origem) e não depende de cor. |
| PE-905 | Mensagens objetivas: "Ano letivo criado! 3 etapas e 2 subetapas copiadas de 2026.", "Ano letivo criado! Nenhuma etapa de ensino foi copiada (não há etapas configuradas em anos anteriores)." |

Nenhuma decisão do plano contradiz os princípios selecionados. Não há trade-off pendente.

## Project Structure

### Documentation (this feature)

```text
specs/067-copia-etapas-ano-letivo/
├── spec.md              # Especificação funcional
├── plan.md              # Este arquivo (/speckit.plan)
├── research.md          # Decisões técnicas (Phase 0)
├── data-model.md        # Entidades, regra de origem, contrato da RPC, mensagens (Phase 1)
├── contracts/
│   ├── actions-copia-etapas.md   # Módulo neutro + RPC + Server Action + auditoria
│   └── ui-copia-etapas.md        # Toast de retorno e comportamento das telas
├── quickstart.md        # Validação end-to-end (cenários 3.1–3.12 + SQL)
├── checklists/
│   └── requirements.md  # Qualidade da spec
└── tasks.md             # Gerado por /speckit.tasks (não criado aqui)
```

### Source Code (repository root)

```text
supabase-migrations/
└── patch_copia_etapas_ano_letivo.sql        # NOVO: academico_ano_letivo_criar com cópia transacional

src/
├── lib/
│   ├── etapas-copia.ts                      # NOVO (neutro): tipos, normalização, contagens, mensagens
│   └── actions/
│       └── calendarios.ts                   # ALTERADO: createAnoLetivo retorna { ano, copiaEtapas },
│                                            # normaliza copia_etapas, audita cópia, mensagem de erro atômico
└── app/(app)/gestao-academica/estrutura-academica/
    └── TabCalendarios.tsx                   # ALTERADO: consome novo retorno e exibe toast com resumo
```

**Structure Decision**: manter o padrão feature-based do projeto: regra de formatação/normalização da cópia e mensagens no módulo neutro `src/lib/etapas-copia.ts` (importável por client component e smoke Node); persistência transacional na RPC `academico_ano_letivo_criar` da migration `patch_copia_etapas_ano_letivo.sql`, chamada exclusivamente pela Server Action existente `createAnoLetivo` em `src/lib/actions/calendarios.ts`; UI na tela existente `TabCalendarios.tsx`. A tela de Etapas e suas actions (`etapas-ensino.ts`, `TabEtapas.tsx`) não mudam — a cópia usa os mesmos registros que a tela já lê e os controles existentes de desativação/exclusão. Sem novas rotas, recursos de permissão, tabelas ou dependências.

## Complexity Tracking

Nenhuma violação constitucional. Não há exceções a justificar.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| - | - | - |

## Phase 0 - Research (resumo)

Decisões completas em [research.md](./research.md). Principais:

1. **Cópia dentro da RPC de criação (R-01)**: estender `academico_ano_letivo_criar` (transação única, lock por escola já existente) para copiar etapas/subetapas após inserir o ano. Alternativa de copiar em TS após a RPC rejeitada por risco de estado parcial (ano criado sem etapas / cópia incompleta); trigger de insert rejeitada por ser implícita, dificultar auditoria/erros e disparar em cargas/backfills.
2. **Seleção da origem no SQL (R-02)**: anos da mesma escola que possuam etapas, ordenados por `(status = 'ativo') DESC`, `data_inicio DESC NULLS LAST`, `created_at DESC`, `id DESC`; exclui o novo ano. Garante ano ativo com etapas como prioridade e fallback para o ano mais recente com etapas (inclusive sem ano ativo ou com ativo vazio).
3. **Cópia fiel com proteção de duplicidade (R-03)**: laço por etapa de origem em ordem de `etapa_codigo`, `INSERT ... ON CONFLICT (school_id, ano_letivo_id, etapa_codigo) DO NOTHING RETURNING id`; subetapas inseridas apenas para etapas efetivamente criadas; preserva `etapa_nome`, `etapa_tipo` e `ativa`; não altera origem.
4. **Retorno detalhado + módulo neutro (R-04)**: a RPC retorna `copia_etapas` com origem e lista de etapas copiadas (com subetapas); `src/lib/etapas-copia.ts` normaliza o payload, conta itens e gera as mensagens canônicas (singular/plural, caso sem origem), testável em Node.
5. **Contrato da action (R-05)**: `createAnoLetivo` passa de `Promise<AnoLetivo>` para `Promise<{ ano: AnoLetivo; copiaEtapas: ResumoCopiaEtapas }>`; único chamador é `TabCalendarios.tsx`. Erros de exceção da RPC viram mensagem atômica clara; bloqueios de negócio (`ok:false`) mantêm o tratamento/mensagens atuais.
6. **Auditoria (R-06)**: manter auditoria existente do ano letivo e adicionar um registro de criação consolidada no módulo `Estrutura Acadêmica — Etapas` com `dados_novos` contendo ano de origem e etapas/subetapas copiadas (IDs novos); somente quando houve cópia; best-effort.
7. **Verificação (R-07)**: `tsc`, `eslint`, `next build`, smoke Node dos helpers puros e QA manual do [quickstart.md](./quickstart.md) (incluindo falha simulada, fallback de origem, isolamento por escola e regressão).

## Phase 1 - Design & Contracts

Artefatos:

- [data-model.md](./data-model.md): entidades existentes usadas, regra determinística de seleção da origem, mapeamento dos campos copiados, contrato JSON da RPC `academico_ano_letivo_criar` (entrada/saída e `copia_etapas`), módulo neutro, mensagens canônicas e registro de auditoria.
- [contracts/actions-copia-etapas.md](./contracts/actions-copia-etapas.md): exports do módulo neutro, contrato e invariantes da RPC, assinatura/retorno de `createAnoLetivo`, tratamento de erro, auditoria, permissões/escopo e garantias de atomicidade/isolamento.
- [contracts/ui-copia-etapas.md](./contracts/ui-copia-etapas.md): comportamento do módulo neutro na UI, mensagens de sucesso/erro, tela de Etapas (nenhuma mudança de fluxo) e acessibilidade/responsividade/dark mode.
- [quickstart.md](./quickstart.md): pré-requisitos (migration via SQL Editor), comandos de verificação, SQL de apoio, smoke dos helpers puros, cenários 3.1–3.12 e matriz de rastreabilidade FR/SC.

### Ordem de implementação sugerida

1. Criar `src/lib/etapas-copia.ts` (tipos, normalização, contagens e mensagens canônicas); rodar smoke Node e `npx tsc --noEmit`.
2. Criar `supabase-migrations/patch_copia_etapas_ano_letivo.sql` com a `CREATE OR REPLACE FUNCTION public.academico_ano_letivo_criar` estendida + grants/comment; aplicar via SQL Editor no ambiente de teste.
3. Alterar `src/lib/actions/calendarios.ts`: `createAnoLetivo` com novo retorno `{ ano, copiaEtapas }`, normalização do `copia_etapas`, mensagem atômica de erro e auditoria da cópia.
4. Alterar `src/app/(app)/gestao-academica/estrutura-academica/TabCalendarios.tsx`: consumir `{ ano, copiaEtapas }` e exibir o toast via helper.
5. Verificação: `npx tsc --noEmit`, `npx eslint` nos arquivos novos/alterados, `npx next build`, smoke Node dos helpers puros e QA manual do [quickstart.md](./quickstart.md) (incluindo falha simulada, fallback de origem, isolamento por escola e regressão).

## Riscos e Mitigações

| Risco | Mitigação |
|-------|-----------|
| Cópia parcial se feita fora da transação do insert do ano | Toda a cópia acontece dentro de `academico_ano_letivo_criar`; exceção reverte ano + etapas + subetapas. QA 3.8 com trigger de falha simulada. |
| Migration não aplicada (RPC antiga sem cópia) | Pré-requisito explícito no quickstart e na entrega: aplicar `patch_copia_etapas_ano_letivo.sql` via SQL Editor antes de publicar/testar. `CREATE OR REPLACE` idempotente. |
| Selecionar origem errada (ex.: ano em planejamento com etapas antigas em vez do ativo) | Ordenação determinística no SQL (`status='ativo'` primeiro, depois `data_inicio` mais recente); somente anos com etapas; exclui o novo ano. QA 3.1/3.5. |
| Duplicar etapas/subetapas em retry ou conflito | `ON CONFLICT (school_id, ano_letivo_id, etapa_codigo) DO NOTHING`; subetapas somente para etapas inseridas; constraint existente `UNIQUE(school_id, ano_letivo_id, etapa_codigo)`. |
| Vazamento entre escolas | Filtro `school_id = p_school_id` na seleção da origem e no insert; QA 3.7 com superadmin/duas escolas. |
| Alterar o ano de origem | Nenhum `UPDATE/DELETE` em registros de origem; apenas `SELECT`; inserts novos com IDs próprios. QA 3.3/3.4. |
| Novo ano com etapas copiadas bloqueado para exclusão pela regra existente de dependências | Comportamento preservado de propósito (FR-025: exclusão de ano não muda). Documentado no quickstart 3.12; exclusão segue regra atual (`Etapas de ensino` como dependência). |
| Mudança de retorno de `createAnoLetivo` quebrar outro chamador | Busca no repositório confirma único chamador (`TabCalendarios.tsx`); atualização junto na mesma entrega; `tsc` valida. |
| Toast não refletir o que foi copiado | Mensagens canônicas no módulo neutro com contagens derivadas do retorno real da RPC (não de estimativas da UI); smoke Node cobre 0 etapas, só etapas e etapas+subetapas. |
| Erro de negócio (bloqueio) mascarado como falha genérica | Códigos `ok:false` da RPC continuam tratados por `mensagemResultadoAnoLetivo` (spec 066); apenas exceções da RPC caem na mensagem atômica. |

## Phase 1 - Reavaliação da Constituição e Product Experience (pós-design)

- Nenhum artefato de design (data-model, contracts, quickstart) introduziu alteração de schema, nova dependência, nova rota, nova permissão ou novo padrão arquitetural.
- A RPC permanece restrita à atomicidade transacional chamada pela Server Action; regras puras e textos ficam no módulo neutro `src/lib/etapas-copia.ts`, preservando a Constituição I e II.
- Todos os princípios PE referenciados em `spec.md` têm decisão correspondente no plano e nos contratos de UI.
- Nenhuma violação constitucional pendente; gate aprovado.
