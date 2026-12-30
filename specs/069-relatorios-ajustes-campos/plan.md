# Implementation Plan: Ajustes de Campos, Colunas e Agrupamento nos Relatórios Customizados

**Branch**: `069-relatorios-ajustes-campos` | **Date**: 2026-12-30 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/069-relatorios-ajustes-campos/spec.md`

**Note**: This template is filled in by the `/speckit.plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

Ajustar o construtor de relatórios customizados (spec 060) em quatro frentes:

1. **Catálogo, views e formatação**: alinhar campos/labels ao cadastro real (Alunos Matriculados, Turmas, Profissionais, Responsáveis), adicionar Subetapa/Subetapas, substituir flags de "ativo" por **Situação da Turma** com dois estados (Ativa/Fechada derivados de `turmas.fechada`), corrigir formatação de Turnos (`[object Object]`) e normalizar Dias de Funcionamento; manter Ocorrências com Positiva/Negativa e validar que Disciplinar/Pedagógica não aparecem.
2. **Reordenação de colunas**: arrastar e soltar com pointer events (mouse e toque, sem nova dependência), mantendo setas ↑/↓ como alternativa acessível.
3. **Agrupamento**: "Agrupar por" independente das colunas selecionadas; coluna do agrupamento omitida do detalhe por padrão; opção "Exibir a coluna do agrupamento nos detalhes" persistida em nova coluna `relatorios_preferencias.exibir_coluna_agrupamento` (default `false`), aplicada à pré-visualização e ao PDF.
4. **Situação da Turma no sistema**: listagem de Turmas exibindo apenas Ativa/Fechada; remover ação/handler mortos de toggle e filtros legados de `turmas.ativo` nas consultas de Dashboard/Censo/Rematrícula; manter a coluna legada no banco sem removê-la.

Sem novas dependências npm. Uma migration patch idempotente (`supabase-migrations/patch_relatorios_ajustes.sql`) a aplicar via SQL Editor.

## Technical Context

**Language/Version**: TypeScript 5, Next.js 16.2.4 (App Router), React 19.2.4, Tailwind CSS v4 + shadcn/ui

**Primary Dependencies**: `@supabase/supabase-js` (service_role em Server Actions), `@react-pdf/renderer` + `pdfjs-dist` (PDF no cliente), `lucide-react`, `sonner`, `date-fns`; helpers existentes `@/lib/turma-horarios`, `@/lib/matriculas-regras`, `@/lib/relatorios/*`. Nenhuma nova dependência.

**Storage**: PostgreSQL (Supabase). Views `relatorios_vw_matriculas`, `relatorios_vw_turmas`, `relatorios_vw_profissionais`, `relatorios_vw_responsaveis` (e demais inalteradas); tabela `relatorios_preferencias` ganha a coluna `exibir_coluna_agrupamento BOOLEAN NOT NULL DEFAULT FALSE`. Colunas legadas das views são mantidas fisicamente (apenas deixam de ser expostas no catálogo) para compatibilidade com `CREATE OR REPLACE VIEW`.

**Testing**: Projeto sem suíte automatizada (convenção do repositório). Verificação por `npx tsc --noEmit`, `npx next build`, `npx eslint` nos arquivos alterados, smoke Node dos módulos puros (`compatibilidade.ts`, `formato.ts`, `validacao.ts`, `turma-horarios.ts`) e QA manual roteirizado em `quickstart.md`.

**Target Platform**: Aplicação web single-project Next.js (Server Actions + Client Components); uso em desktop e mobile (mouse e toque); PDF gerado no cliente e aberto em nova guia.

**Project Type**: Single project (Next.js full-stack com Supabase como backend).

**Performance Goals**: Manter debounce de 400 ms da pré-visualização; reordenação de colunas 100% local e imediata sem requisição; opções dinâmicas de Subetapa consultadas apenas quando necessário (cache/guarda de corrida existentes do `FiltrosCard`); exportação mantém blocos de 1.000 linhas e teto de 10.000 linhas; nenhuma chamada extra em telas fora de Relatórios além da limpeza de filtros.

**Constraints**:
- Sem novas dependências npm; drag-and-drop com Pointer Events nativos.
- Apenas Design Tokens (sem hex/cores hardcoded), compatível com Light/Dark Mode; shadcn/ui como padrão.
- Validação server-side autoritativa; escopo por `school_id` em todas as consultas/opções; permissões e auditoria da spec 060 preservadas.
- Migration única, idempotente e aplicável via SQL Editor (sem CLI Supabase).
- Preferências salvas antes da mudança devem abrir sem erro (descarte/adaptação previsível de campos obsoletos).
- Sem remoção da coluna `turmas.ativo` nem de dados existentes; sem novas rotas/recursos de permissão.
- Alterações de UI restritas ao construtor de relatórios + limpeza da listagem de Turmas.

**Scale/Scope**: 7 entidades do catálogo (alterações em 4 catálogos de entidade e 4 views; Ocorrências/Uniformes/Mensalidades sem alteração funcional), ~6 componentes de relatórios, 1 action de relatórios + 4 arquivos de limpeza de turma, 1 helper neutro novo e 1 migration. Volume de dados existente de relatórios permanece dentro dos limites atuais (10.000 linhas/PDF, paginação 20/pág).

## Constitution & Product Experience Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Constitution

- **I. Server Actions First**: PASS. Leituras/escritas de preferências e pré-visualização/exportação continuam em `src/lib/actions/relatorios.ts`; regras puras ficam em módulos neutros (`src/lib/relatorios/*`) sem `'use server'`; nenhuma API route nova.
- **II. Security First**: PASS. Ações mantêm `validarAcessoRelatorio`, `validarEntidadeParaAtor`, `validarConfigParaExecucao/Preferencia` e escopo de escola; novas opções `subetapas` filtram por `school_id`; validação de agrupamento/colunas permanece no servidor; cliente nunca é fonte de permissão.
- **III. Multi-Tenant by Design**: PASS. Views e queries filtram `school_id`; opções de Subetapas derivam das Etapas da escola; nenhum hardcode de escola.
- **IV. Design Tokens over Hardcoded Styles**: PASS. Novos estados visuais (alça de arraste, indicador de inserção, checkbox de exibição) usam tokens existentes (`border-primary`, `bg-primary/5`, `text-muted-foreground`, etc.).
- **V. Dark Mode Compatibility**: PASS. Apenas tokens; preview/grupo/alça seguem tokens já usados; QA em dark mode previsto.
- **VI. shadcn/ui as UI Standard**: PASS. Reutilização de `Button`, `Checkbox`, `Label`, `Table`, `PageSection`, `EmptyState`; nenhum controle nativo estilizado.
- **VII. Database Through Migrations**: PASS. Alterações estruturais (views + coluna de preferência) em `supabase-migrations/patch_relatorios_ajustes.sql`; nomenclatura segue convenções; não há remoção de coluna legada nesta entrega.
- **VIII. Auditability First**: PASS. `salvarPreferenciaRelatorio`/`atualizarPreferenciaRelatorio`/`excluirPreferenciaRelatorio` continuam auditando via `registrarAuditoria`, com snapshots incluindo `exibir_coluna_agrupamento`; remoção de handler/action mortos não altera auditoria (código sem uso).
- **IX. Feature-Based Architecture**: PASS. Alterações concentradas em `src/lib/relatorios`, `src/components/documentos/relatorios`, `src/lib/actions/relatorios.ts` e limpeza em `gestao-turmas/turmas`/actions correlatas.
- **X. No New Patterns Without Approval**: PASS. Nenhuma biblioteca/arquitetura nova; drag-and-drop é comportamento local do componente existente com apoios nativos; helper de compatibilidade é módulo puro seguindo padrão existente (`turnos`/`calendario-utils`).
- **XI. Design System First**: PASS. Nenhum componente oficial novo necessário; a lista arrastável permanece local ao construtor de relatórios, reutilizando `Button` e classes/tokens oficiais.

**Resultado do gate**: PASS — nenhuma violação; `Complexity Tracking` vazio.

### Product Experience

- **PE-102** (propósito claramente compreendido): rótulos do catálogo espelham os cadastros ("Telefone Secundário", "Situação da Turma", "Subetapa") e os textos de apoio dos cards explicam que agrupar não exige marcar a coluna e que ela pode ser exibida/ocultada no detalhe.
- **PE-203** (peso visual reflete prioridade): cabeçalho do grupo mantém destaque (fundo `bg-muted`, negrito e contagem) enquanto as linhas de detalhe ficam dedicadas aos dados não repetidos.
- **PE-204** (conteúdos relacionados agrupados): grupos do card "Colunas e Ordenação" permanecem por entidade relacionada; Subetapa/Subetapas entram no grupo Etapa.
- **PE-405** (recuperação de falhas): helper de compatibilidade descarta/adapta campos obsoletos de preferências antigas em vez de quebrar; filtros inválidos continuam listados/limpos com aviso existente.
- **PE-601 / PE-602 / PE-603** (mesma tarefa em qualquer dispositivo / adaptação / interação adequada): drag-and-drop por Pointer Events com `touch-action: none` na alça; setas ↑/↓ preservadas com alvo de toque ≥ 36px; layout dos cards empilha em mobile sem perda de função.
- **PE-805** (explorar grandes volumes): agrupamento disponível independentemente das colunas e com ocultação padrão da coluna agrupada reduz ruído em relatórios por turma/etapa; contagem por grupo permanece visível.
- **PE-902** (utilizável por teclado): setas ↑/↓ continuam botões focáveis com `aria-label`, garantindo reordenação completa sem arraste; alça de arraste recebe rótulo acessível.
- **PE-904** (estado de componentes interativos): item arrastado com opacidade/realce, indicador de posição de destino, checkbox de exibição com estado visível e controles desabilitados durante exportação.
- **PE-905** (linguagem simples e objetiva): textos novos/atualizados em linguagem do usuário ("Situação da Turma", "Telefone Secundário", "Exibir a coluna do agrupamento nos detalhes"), sem jargão técnico.

## Project Structure

### Documentation (this feature)

```text
specs/069-relatorios-ajustes-campos/
├── plan.md              # This file (/speckit.plan command output)
├── research.md          # Phase 0 output (/speckit.plan command)
├── data-model.md        # Phase 1 output (/speckit.plan command)
├── quickstart.md        # Phase 1 output (/speckit.plan command)
├── contracts/           # Phase 1 output (/speckit.plan command)
│   ├── catalogo-campos.md
│   ├── config-agrupamento.md
│   └── preferencias-compatibilidade.md
├── checklists/
│   └── requirements.md
├── spec.md
└── tasks.md             # Phase 2 output (/speckit.tasks command - NOT created by /speckit.plan)
```

### Source Code (repository root)

```text
src/
├── lib/
│   ├── relatorios/
│   │   ├── catalogo.ts              # Campos por entidade, nova fonte dinâmica 'subetapas'
│   │   ├── formato.ts               # Turnos corrigidos, formato dias_funcionamento, labels Turma
│   │   ├── tipos.ts                 # ConfigRelatorio + exibirColunaAgrupamento; FormatoCampo
│   │   ├── validacao.ts             # Agrupamento sem exigir estar em colunas
│   │   ├── consulta-server.ts       # Colunas exibidas, valor do grupo, fonte subetapas
│   │   └── compatibilidade.ts       # NOVO: aliases/descarte de campos legados de preferências
│   └── actions/
│       ├── relatorios.ts            # DTO/persistência do novo booleano + sanitização
│       ├── turmas.ts                # Remover action morta toggleTurmaAtiva
│       ├── dashboard.ts             # Remover filtro legado turmas.ativo
│       ├── censo-regras.ts          # Remover filtros legados turmas.ativo
│       └── rematriculas.ts          # Remover checagem legada turma.ativo
├── components/
│   └── documentos/relatorios/
│       ├── relatorios-builder.tsx   # Estado/signature/warnings; não limpar agrupamento ao remover coluna
│       ├── colunas-card.tsx         # Drag & drop por pointer events + setas/X
│       ├── ordenacao-card.tsx       # Agrupar por todos os campos agrupáveis + checkbox de exibição
│       ├── preview-card.tsx         # Suporta coluna de grupo oculta e zero colunas visíveis
│       ├── relatorio-customizado-pdf.tsx # Mesmo tratamento no PDF
│       └── exportar-relatorio-pdf.ts     # Filtra coluna do grupo; valida colunas selecionadas
└── app/(app)/gestao-turmas/turmas/
    └── page.tsx                     # Badge Ativa/Fechada; remover handler morto de toggle

supabase-migrations/
└── patch_relatorios_ajustes.sql     # NOVO: views + coluna de preferência
```

**Structure Decision**: Single Next.js project existente; toda a lógica de relatórios permanece em `src/lib/relatorios` (módulos puros) + `src/lib/actions/relatorios.ts` (Server Actions) + componentes em `src/components/documentos/relatorios`. A limpeza de turma ocorre nos arquivos já existentes, sem novas rotas, componentes oficiais ou dependências.

## Estratégia de Implementação

### 1. Migration e views (`supabase-migrations/patch_relatorios_ajustes.sql`)

Idempotente, aplicável via SQL Editor:

- `ALTER TABLE public.relatorios_preferencias ADD COLUMN IF NOT EXISTS exibir_coluna_agrupamento BOOLEAN NOT NULL DEFAULT FALSE;` + `COMMENT ON COLUMN`.
- `CREATE OR REPLACE VIEW` mantendo as colunas atuais e **acrescentando ao final** (exigência do Postgres para replace de view):
  - `relatorios_vw_matriculas`: `a.telefone_secundario AS aluno_telefone_secundario`; `CASE WHEN COALESCE(t.fechada, false) THEN 'fechada' ELSE 'ativa' END AS turma_situacao`; `m.subetapa_id AS subetapa_id`; `sb.nome AS subetapa_nome` com `LEFT JOIN public.academico_subetapas sb ON sb.id = m.subetapa_id`.
  - `relatorios_vw_turmas`: `CASE WHEN COALESCE(t.fechada, false) THEN 'fechada' ELSE 'ativa' END AS turma_situacao`; `subetapas_nomes` agregado por `string_agg(sb.nome, ', ' ORDER BY sb.nome)` sobre `sb.id = ANY(COALESCE(t.multietapa_subetapas_ids, '{}'::uuid[]))`.
  - `relatorios_vw_profissionais`: `p.telefone_secundario AS pessoa_telefone_secundario`.
  - `relatorios_vw_responsaveis`: no `LATERAL mr` incluir `m.subetapa_id`; acrescentar `mr.subetapa_id AS subetapa_id`, `sbr.nome AS subetapa_nome` com `LEFT JOIN public.academico_subetapas sbr ON sbr.id = mr.subetapa_id`.
- Colunas antigas (`aluno_telefone_celular`, `matricula_ativa`, `turma_ativa`, `turma_fechada`, `pessoa_telefone_celular`, `pessoa_telefone_fixo`) permanecem na view por não ser possível removê-las com `CREATE OR REPLACE VIEW`; deixam de ser expostas pelo catálogo. Nenhum consumidor fora de relatórios usa essas views.
- Reemitir `REVOKE`/`GRANT` de `SELECT` para `service_role` e `ALTER VIEW ... SET (security_invoker = true)` conforme migration original.

### 2. Catálogo e formatação (`catalogo.ts`, `formato.ts`, `tipos.ts`)

- `FonteOpcoesDinamica` ganha `'subetapas'`; helper `campoSubetapa()` → `campoReferencia('subetapa','etapa','Subetapa','subetapa_nome','subetapa_id','subetapas',['ano_letivo','etapa'])`.
- `MATRICULAS`: trocar `aluno_telefone_celular` por `aluno_telefone_secundario` ("Telefone Secundário"); remover `matricula_ativa`; remover `turma_ativa` e inserir `turma_situacao` ("Situação da Turma") via `campoEnum` com labels Ativa/Fechada; adicionar `campoSubetapa()` após `campoEtapa()`.
- `TURMAS`: remover `turma_ativa` e `turma_fechada`; adicionar `turma_situacao`; adicionar `campoTexto('subetapas_nomes','etapa','Subetapas','subetapas_nomes')` no grupo etapa.
- `PROFISSIONAIS`: remover `pessoa_telefone_celular` e `pessoa_telefone_fixo`; adicionar `pessoa_telefone_secundario` ("Telefone Secundário"); manter `pessoa_whatsapp`.
- `RESPONSAVEIS`: adicionar `campoSubetapa()`; manter telefones do responsável.
- `OCORRENCIAS`, `UNIFORMES`, `MENSALIDADES`: sem alterações de catálogo; confirmar em teste que Ocorrências continua Positiva/Negativa (não usar disciplinar/pedagogica).
- `formato.ts`:
  - `TURMA_SITUACAO_LABEL = { ativa: 'Ativa', fechada: 'Fechada' }` em `ENUM_LABELS` (chave `turma_situacao`).
  - Corrigir `formato === 'turnos'`: interpretar JSON string sem stringificar objetos e passar o array bruto para `nomesTurnos`; `capitalizarLista` continua formatando os nomes.
  - Novo `FormatoCampo` `'dias_funcionamento'`: normalizar itens com `normalizarDiaHorario`/`DIAS_HORARIO` (`@/lib/turma-horarios`), retornar rótulos canônicos em ordem de `DIAS_HORARIO`; fallback para o texto original quando não reconhecido. Aplicar em `turma_dias_funcionamento` no catálogo.
  - Manter `TIPO_OCORRENCIA_LABEL = { positiva: 'Positiva', negativa: 'Negativa' }`.
- `tipos.ts`: `ConfigRelatorio` ganha `exibirColunaAgrupamento: boolean`; `configInicial` default `false`; `FormatoCampo` ganha `'dias_funcionamento'`.

### 3. Validação, resolução e opções dinâmicas (`validacao.ts`, `consulta-server.ts`)

- `validarConfigRelatorio`: remover a exigência `colunas.includes(config.agrupamento)`; manter validação de existência e `campo.agrupar`.
- `resolverConfigRelatorio`: incluir `exibirColunaAgrupamento: config.exibirColunaAgrupamento === true` em `ConfigResolvida`; `colunas` continua com todas as selecionadas para formatação.
- `formatarLinhas`: além das colunas selecionadas, quando houver `grupo` formatar também `linha[grupo.id]` (se não estiver nas colunas) para permitir agrupamento no cliente/PDF sem expor a coluna.
- `consultarPrevisualizacao`: retornar em `colunas` apenas as colunas exibidas (`colunasSelecionadas` menos `grupo.id` quando `exibirColunaAgrupamento === false` e `grupo` existir). `agrupamento`/`contagensGrupo` inalterados.
- `consultarOpcoesFiltro`/`consultarOpcoesDinamicas`/`buscarOpcoesPorIds`: implementar fonte `'subetapas'`:
  - Etapas da escola (`academico_etapas_ensino` com `school_id`), respeitando dependências `ano_letivo` e `etapa` via `valoresPorFiltroDeDependencia`.
  - Subetapas (`academico_subetapas`) filtradas por `etapa_ensino_id` permitido; rótulo = `nome`; `buscarOpcoesPorIds` valida que a subetapa pertence a Etapa da escola.
  - Nenhum resultado quando não houver etapas permitidas.
- `consultarPaginaExportacao`: sem mudança de assinatura; linhas passam a carregar o campo de grupo formatado quando ele não é coluna selecionada.

### 4. Preferências e compatibilidade (`actions/relatorios.ts`, `compatibilidade.ts`)

- Novo módulo neutro `src/lib/relatorios/compatibilidade.ts`:
  - Mapa de aliases por entidade:
    - `alunos_matriculados`: `aluno_telefone_celular` → `aluno_telefone_secundario`; `turma_ativa` → `turma_situacao`; `matricula_ativa` → descartar.
    - `turmas`: `turma_ativa` → `turma_situacao`; `turma_fechada` → `turma_situacao`.
    - `profissionais`: `pessoa_telefone_celular` → `pessoa_telefone_secundario`; `pessoa_telefone_fixo` → descartar.
  - `sanitizarConfigRelatorio(entidadeId, config)`: aplica aliases em filtros/colunas/ordenacao/agrupamento; deduplica colunas preservando ordem; remove colunas/filtros que não existem no catálogo atual; limpa `ordenacao` se campo não existe/não ordenável/não está em `colunas`; limpa `agrupamento` se campo não existe/não agrupável; garante `exibirColunaAgrupamento: Boolean(...)` default `false`. Usa `getEntidadeCatalogo`/`paraCampoPublico` e `validarConfigRelatorio`? (puro, sem Supabase).
- `actions/relatorios.ts`:
  - `PreferenciaRow`/`Snapshot` + `SELECT_PREFERENCIA` + `configDaPreferencia` + payloads insert/update + snapshots de auditoria incluem `exibir_coluna_agrupamento`.
  - `configDaPreferencia` aplica `sanitizarConfigRelatorio`.
  - `validarConfigParaExecucao`/`Preferencia` retornam `exibirColunaAgrupamento: config.exibirColunaAgrupamento === true` no config normalizado.
  - `PrevisualizacaoRelatorio`/DTOs não mudam de assinatura além do comportamento de `colunas`.

### 5. UI do construtor

- `relatorios-builder.tsx`:
  - `clonarConfig`/`signature` incluem `exibirColunaAgrupamento`.
  - `handleColunasChange`: continua limpando `ordenacao` se a coluna saiu, mas **não** limpa mais `agrupamento` ao remover a coluna.
  - Passa `exibirColunaAgrupamento` e `onChangeExibirColunaAgrupamento` ao `OrdenacaoCard`.
  - Aviso de densidade do PDF usa contagem de colunas exibidas (descontando a coluna do grupo quando `agrupamento` ativo e `exibirColunaAgrupamento` falso).
- `ordenacao-card.tsx`:
  - "Agrupar por" lista `entidade.campos.filter(c => c.agrupar)` (todos), não apenas `camposDisponiveis`.
  - Quando há agrupamento, exibir `Checkbox` + `Label` "Exibir a coluna do agrupamento nos detalhes", controlado, desabilitado quando `disabled`.
  - Atualizar texto de apoio.
- `colunas-card.tsx`:
  - Adicionar alça (`GripVertical`) e reordenação por **Pointer Events** (mouse/toque): `onPointerDown` na alça captura ponteiro (`setPointerCapture`), mede os `li` via refs para achar o índice de destino durante `pointermove` (indicador de inserção com token `primary`), `pointerup` comita nova ordem via `onChange`; `pointercancel` reseta. `touch-none select-none` na alça para não rolar página. Item arrastado com opacidade/realce.
  - Manter setas ↑/↓ (com `aria-label`, `disabled`) e X; botão desabilitado durante `disabled`.
  - Texto atualizado: arraste para reordenar ou use as setas; `aria-live` opcional para anunciar posição (token/ícone não exclusivo de cor).
  - Ordenar sobre a lista `selecionadas`.
- `preview-card.tsx` / `relatorio-customizado-pdf.tsx` / `exportar-relatorio-pdf.ts`:
  - Preview já renderiza `preview.colunas`; ajustar `GrupoLinhas` para `colSpan={Math.max(1, preview.colunas.length)}` e só renderizar `<TableHeader>`/`LinhaTabela` quando houver colunas visíveis (caso extremo: só a coluna agrupada selecionada → resumo por grupo).
  - PDF: receber colunas já filtradas; se `colunas.length === 0` (escondidas por agrupamento), não renderizar cabeçalho/linhas de detalhe, apenas linhas de grupo; guardar cálculos de pesos/dimensões. `exportar-relatorio-pdf.ts` valida `config.colunas.length > 0`, monta colunas exibidas removendo a do agrupamento quando `!config.exibirColunaAgrupamento`, e passa ao PDF.
- `colunas-card.tsx`/UI: todos os novos elementos com tokens existentes e sem dependências.

### 6. Situação da Turma em 2 estados (limpeza de código)

- `src/app/(app)/gestao-turmas/turmas/page.tsx`: badge `t.fechada ? <StatusBadge status="warning">Fechada</StatusBadge> : <StatusBadge status="success">Ativa</StatusBadge>`; remover import/handler `toggleTurmaAtiva`/`handleToggleAtiva`.
- `src/lib/actions/turmas.ts`: remover export `toggleTurmaAtiva` (código morto; nenhum outro consumidor).
- Remover filtros legados de `turmas.ativo` nas consultas que devem considerar todas as turmas da escola/ano: `dashboard.ts` (`buscarTurmasSemProfessor`), `censo-regras.ts` (`validarVinculosAluno`, `validarHorariosCoincidentes`), `rematriculas.ts` (checagem `turma.ativo !== true`).
- Manter `turmas.ativo` no banco e nos inserts/cópia (default true) sem removê-la; views/relatórios ignoram `ativo` e derivam `turma_situacao` apenas de `fechada`.
- Verificar que não restam referências visíveis/funcionais a "Inativa" para turma (`grep` de `turmas.ativo`/`toggleTurmaAtiva`).

### 7. Riscos e mitigação

| Risco | Mitigação |
|---|---|
| `CREATE OR REPLACE VIEW` falhar por ordem/remoção de colunas | Apenas acrescentar colunas ao final; manter assinatura existente; não remover/reordenar. |
| Preferências antigas inválidas quebrarem edição/salvamento | `sanitizarConfigRelatorio` no servidor + teste de smoke com configs legadas. |
| Zero colunas visíveis ao ocultar a única coluna agrupada | Tratar preview/PDF como resumo por grupo (sem cabeçalho/linhas de detalhe), validando colunas selecionadas (>0), não exibidas. |
| Drag-and-drop conflitar com rolagem/teclado em mobile | Pointer events com `touch-action: none` apenas na alça; setas permanecem e QA em 360px + toque. |
| Remoção de filtros `turmas.ativo` alterar Censo/Dashboard/Rematrícula | Mudança restrita a filtros/checagem sempre verdadeiros; QA dos fluxos citados no quickstart; coluna preservada. |
| Opções de Subetapa vazarem entre escolas | Consulta em duas etapas com `school_id` em `academico_etapas_ensino`; `buscarOpcoesPorIds` valida pertencimento à escola. |
| Regressão de formatação de Turnos/Dias | Manter fallback para formatos legados e smoke com arrays de texto e objetos. |
| Auditoria/DTO dessincronizados com nova coluna | Atualizar SELECT, insert/update, snapshots, DTO e sanitização no mesmo módulo + build/tsc. |

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| — | — | — |

## Verification

- `npx tsc --noEmit` limpo.
- `npx next build` verde (mesmas rotas; 0 novas dependências).
- `npx eslint` nos arquivos novos/alterados sem novos achados (baseline pré-existente de `any`/`set-state-in-effect` mantido).
- Smoke Node (sem banco) dos helpers puros: formatação de Turnos (array de objetos e legado string), Dias de Funcionamento, `validarConfigRelatorio` aceitando agrupamento fora das colunas, `sanitizarConfigRelatorio` com campos legados, filtro de colunas exibidas.
- QA manual conforme `quickstart.md` (após aplicar `patch_relatorios_ajustes.sql` via SQL Editor), incluindo desktop/mobile/dark mode, preferências antigas, PDF, Censo/Dashboard/Rematrícula e listagem de Turmas.
