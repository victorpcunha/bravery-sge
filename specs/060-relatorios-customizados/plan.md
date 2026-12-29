# Implementation Plan: Relatórios Customizados em Documentos

**Branch**: `060-relatorios-customizados` (trabalho atual em `main`) | **Date**: 2026-12-28 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/060-relatorios-customizados/spec.md`

## Summary

A aba **Relatórios** do módulo Documentos deixa de oferecer relatórios fixos e passa a ser um **construtor de relatórios customizados** por entidade:

1. **Catálogo + views SQL + Server Actions** — sete entidades do pacote essencial (`Alunos Matriculados`, `Turmas`, `Profissionais`, `Responsáveis`, `Ocorrências`, `Entregas de Uniformes`, `Mensalidades`) definidas em um catálogo único (campos, grupos, tipos, operadores, opções e dependências) e projetadas em views `relatorios_vw_*`. As actions validam sessão, permissão `relatorios`, escopo de escola e allowlist do catálogo, e executam filtros/ordenação/agrupamento/contagem/paginação no banco.
2. **UI do construtor** — cards na ordem pedida: Preferências de Relatórios, Tipo de Relatório (entidade com descrição leiga), Filtros dinâmicos (múltiplos, operadores por tipo, opções dependentes), Colunas e Ordenação (campos agrupados + subcard Ordem das Colunas), Ordenação e Agrupamento (apenas colunas selecionadas), Pré-visualização em tempo real (20/página) e rodapé fixo com Exportar PDF / Salvar Preferência / Cancelar.
3. **PDF em nova guia** — geração no cliente com `@react-pdf/renderer`, timbre da escola, filtros por extenso, colunas na ordem escolhida, agrupamento com contagem, orientação adaptativa, paginação e teto de 10.000 linhas; aba aberta sincronamente no clique.
4. **Preferências da escola** — tabela `relatorios_preferencias` (nome único por escola), card com Usar/Editar (atualizar/renomear)/Excluir, "Salvar Preferência" sempre cria nova, permissões granulares do recurso `relatorios`, auditoria e isolamento por escola.

Os relatórios fixos atuais (Matrículas e Desempenho) e seus arquivos são removidos. **1 migration** (`supabase-migrations/relatorios_customizados.sql`), **0 novas dependências npm**, **0 novas rotas**.

## Technical Context

**Language/Version**: TypeScript 5, Next.js 16.2.4 (App Router), React 19.2.4, Node.js 20+

**Primary Dependencies**: Next.js Server Actions, Supabase (`@supabase/supabase-js`/admin + PostgREST), PostgreSQL (Supabase), Tailwind CSS v4 + shadcn/ui + Radix, lucide-react, Sonner, `@react-pdf/renderer` 4.9, `date-fns`, `zod` (validação de config/nome). **Sem novas dependências npm.**

**Storage**: PostgreSQL/Supabase — nova tabela `relatorios_preferencias` e views `relatorios_vw_matriculas`, `relatorios_vw_turmas`, `relatorios_vw_profissionais`, `relatorios_vw_responsaveis`, `relatorios_vw_ocorrencias`, `relatorios_vw_uniformes`, `relatorios_vw_mensalidades`; leitura das tabelas existentes (`people`, `academico_matriculas`, `turmas`, `academico_anos_letivos`, `academico_etapas_ensino`, `vinculos_profissionais`, `funcoes_profissionais`, `turmas_profissionais`, `responsavel_alunos`, `ocorrencias`, `ocorrencias_alunos`, `ocorrencias_profissionais`, `academico_uniformes_entregas`, `faturamento_planos`, `faturamento_mensalidades`, `schools`, `documentos_config`, `auditoria`).

**Testing**: Sem suíte automatizada configurada. Verificação com `npx tsc --noEmit`, `npx eslint` nos arquivos novos/alterados, `npx next build`, smoke Node/TS dos helpers puros (normalização/validação de filtros, matriz operador×tipo, formatação, contagem por grupo, descrição de filtros, coerência catálogo×views) e QA manual do [quickstart.md](./quickstart.md).

**Target Platform**: Aplicação web responsiva (desktop 1366×768 como referência; mobile 360 px e tablet suportados), light e dark mode.

**Project Type**: Aplicação web full-stack Next.js (Server Actions + PostgreSQL/Supabase).

**Performance Goals**: pré-visualização atualizada automaticamente em até 2 s em condições normais (debounce 400 ms, consultas no banco com filtros/range); exportação em blocos de 1.000 linhas; contagem por grupo sem carregar todas as colunas; opções dinâmicas com limite de 100 + busca.

**Constraints**: Constituição do projeto (Server Actions first, segurança server-side, multi-tenant, tokens de design, shadcn/ui, migrations, auditoria); views sem acesso `anon`/`authenticated`; nenhuma entidade de saúde ou pedagógica calculada; preferências compartilhadas por escola; PDF não inicia download automático; sem Excel; sem campos/operadores fora do catálogo; `relatorios` visualizar/criar/editar/excluir são as únicas permissões usadas.

**Scale/Scope**: Multi-escola; entidades do pacote essencial; volume típico de centenas a milhares de linhas por escola; teto de 10.000 linhas no PDF; pré-visualização paginada em 20; até 7 entidades × ~15–40 campos cada (~150 campos no catálogo).

## Constitution & Product Experience Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Constitution

| Princípio | Como o plano atende |
|---|---|
| I — Server Actions First | Toda leitura/escrita (catálogo, opções, pré-visualização, exportação, preferências) em `src/lib/actions/relatorios.ts`; nenhuma API Route nova; helpers puros em módulos neutros. |
| II — Security First | `validarPermissaoEstrita`/`validarPermissoesComEscola` para `relatorios` em toda action; entidade filtrada por `recursosExigidos`; validação server-side de config/filtros; escola imposta no servidor. |
| III — Multi-Tenant | `school_id = schoolId` em toda consulta às views; preferências sempre por `(id, school_id)`; `validarEscolaDaPessoa`; superadmin seleciona escola na página. |
| IV — Design Tokens | Componentes novos apenas com tokens (`bg-card`, `text-muted-foreground`, `border-border`, `primary`, `accent`, etc.); PDF usa `src/lib/pdf-palette.ts`; zero hex em TSX. |
| V — Dark Mode | Cards, filtros, dialogs e preview com tokens; nenhuma cor fixa. |
| VI — shadcn/ui | Reutiliza `PageSection`, `Select`, `Combobox`, `Popover`, `Input`, `Label`, `Checkbox`, `Button`, `Dialog`/`ConfirmDialog`, `Table`, `Pagination`, `EmptyState`, `DatePicker`, `Tooltip`. |
| VII — Migrations | Nova migration `supabase-migrations/relatorios_customizados.sql` (tabela, views, índices, grants, RLS, trigger); nomes conforme convenções. |
| VIII — Auditabilidade | Preferências: `registrarAuditoria` (criar/editar/excluir) módulo `Documentos — Relatórios`; leitura/exportação não auditam. |
| IX — Feature-Based Architecture | Actions em `src/lib/actions/relatorios.ts`; catálogo/helpers em `src/lib/relatorios/`; componentes em `src/components/documentos/relatorios/`; página existente mantida. |
| X — Sem novos padrões sem aprovação | Reutiliza o padrão vigente (Server Actions + PostgREST admin + views; react-pdf no cliente; estado local com debounce/guarda de corrida como spec 050/059). Sem novas libs/estado/rotas. |
| XI — Design System First | Uso dos componentes oficiais; nenhum componente oficial novo é necessário; ajustes de integração ficam documentados no catálogo se algum componente for estendido. |

### Product Experience

| Princípio da spec | Decisão no plano |
|---|---|
| PE-102 | Cada card tem título/descrição claros; entidade explicada em linguagem simples com exemplos; rodapé identifica a ação principal. |
| PE-103 | Exportar PDF é o botão primário no rodapé fixo; Salvar Preferência e Cancelar secundários. |
| PE-201 / PE-202 | Ordem dos cards segue a jornada (preferências/entidade → filtros/colunas → preview); rodapé sempre visível. |
| PE-204 | Campos agrupados por entidade relacionada; filtros e subcard de ordem visualmente agrupados. |
| PE-401 | Excluir preferência e cancelar relatório com confirmação explícita; textos distinguem novo × preferência salva × edição. |
| PE-404 | Loading apenas no card de preview e nos botões de exportar/salvar; dados anteriores permanecem durante atualização. |
| PE-501 / PE-502 | Empty state de preferências orienta a criar; preview sem entidade/colunas orienta; "nenhum resultado" distinto de empty state. |
| PE-601 / PE-602 / PE-603 | Grid dos cards empilha em mobile; filtros em coluna; rodapé com botões ≥40 px; tabela de preview com scroll horizontal interno. |
| PE-905 | Rótulos amigáveis, descrições de operadores e mensagens de erro em português simples. |

## Project Structure

### Documentation (this feature)

```text
specs/060-relatorios-customizados/
├── plan.md                    # Este arquivo
├── research.md                # Decisões técnicas e alternativas (Fase 0)
├── data-model.md              # Tabela, views, catálogo, DTOs e validações (Fase 1)
├── quickstart.md              # Roteiro de validação ponta a ponta (Fase 1)
├── contracts/
│   ├── relatorios-actions.md  # Server Actions, permissões, erros
│   ├── config-relatorio.md    # Config, operadores, dependências, UI/UX e modais
│   └── pdf-layout.md          # Layout do PDF e fluxo da nova guia
├── checklists/requirements.md
└── tasks.md                   # Fase 2 (/speckit.tasks — NÃO criado aqui)
```

### Source Code (repository root)

```text
supabase-migrations/
└── relatorios_customizados.sql            # Tabela preferências + 7 views + índices/grants/RLS

src/lib/relatorios/
├── tipos.ts                               # Tipos neutros (ConfigRelatorio, Filtro, operadores, DTOs)
├── formato.ts                             # Formatação neutra (data, CPF, moeda, Sim/Não, enums, turnos, filtros por extenso)
├── validacao.ts                           # Normalização/validação pura de config e filtros (compartilhada)
├── catalogo.ts                            # Catálogo server-side: entidades, grupos, campos, view/colunas, opções, dependências, permissões
└── consulta-server.ts                     # Allowlist → query PostgREST (filtros/ordem/range/count), formatação de linhas, opções dinâmicas

src/lib/actions/
└── relatorios.ts                          # Server Actions: catálogo, opções, preview, exportação, escola, preferências

src/components/documentos/
├── relatorios-tab.tsx                     # Reescreito: carrega catálogo/preferências e monta o builder
└── relatorios/
    ├── relatorios-builder.tsx             # Orquestra estado, debounce, preview, rodapé e modais
    ├── preferencias-card.tsx              # Card de preferências (lista, empty state, usar/editar/excluir)
    ├── entidade-card.tsx                  # Select de entidade + descrição leiga/exemplos
    ├── filtros-card.tsx                   # Lista de filtros, operador/valor, dependências e erros inline
    ├── filtro-valor.tsx                   # Controles por tipo (combobox/busca, multi, data, número, texto, booleano)
    ├── colunas-card.tsx                   # Seleção agrupada + subcard Ordem das Colunas
    ├── ordenacao-card.tsx                 # Ordenar por/direção + Agrupar por
    ├── preview-card.tsx                   # Tabela paginada, grupos, estados, avisos
    ├── salvar-preferencia-dialog.tsx      # Modal salvar (novo) e atualizar (edição)
    ├── cancelar-relatorio-dialog.tsx      # Modal Voltar/Cancelar com textos contextuais
    └── relatorio-customizado-pdf.tsx      # Documento react-pdf + fluxo de exportação em nova guia (helper)

# Removidos (relatórios fixos):
# src/components/documentos/relatorio-matriculas.tsx
# src/components/documentos/relatorio-matriculas-pdf.tsx
# src/components/documentos/relatorio-desempenho.tsx
# src/components/documentos/relatorio-desempenho-pdf.tsx
# src/lib/actions/relatorio-matriculas.ts
# src/lib/actions/relatorio-desempenho.ts

src/app/(app)/documentos/page.tsx          # Ajuste: repassar permissões criar/editar/excluir de relatorios (via usePermissoes) a DocumentosTabs/RelatoriosTab
src/components/documentos/documentos-tabs.tsx  # Ajuste de props opcionais para permissões de preferências
```

**Structure Decision**: mantém a organização feature-based existente (actions em `src/lib/actions`, feature em `src/components/documentos/relatorios`, helpers neutros em `src/lib/relatorios`). A única alteração estrutural é a criação da tabela/views via migration, dentro do padrão do projeto (SQL Editor).

## Technical Design

### 1. Migration `relatorios_customizados.sql`

1. `relatorios_preferencias` (colunas/constraints/índices/trigger/RLS/grants conforme [data-model.md](./data-model.md) §2), incluindo índice único `relatorios_preferencias_school_nome_uniq ON (school_id, lower(btrim(nome)))`.
2. Sete views `relatorios_vw_*` (definições em data-model §3), com:
   - `ALTER VIEW ... SET (security_invoker = true);`
   - `REVOKE ALL ON TABLE public.relatorios_vw_* FROM anon, authenticated;`
   - `GRANT SELECT ON TABLE public.relatorios_vw_* TO service_role;`
3. Índices de apoio `IF NOT EXISTS` (data-model §3.8).
4. Idempotência (`CREATE TABLE IF NOT EXISTS`, `CREATE OR REPLACE VIEW`, `DROP INDEX IF EXISTS`/`CREATE INDEX IF NOT EXISTS`, `DROP TRIGGER IF EXISTS`), seguindo as migrations recentes.
5. Comentários `COMMENT ON TABLE/VIEW` documentando a finalidade.

### 2. Catálogo e consulta (servidor)

- `catalogo.ts` define:
  - `ENTIDADES`: 7 entidades com `id`, `nome`, `descricaoLeiga`, `exemplos`, `view`, `recursosExigidos`, `grupos` (ordem) e `campos`.
  - Cada campo: `id`, `grupo`, `rotulo`, `tipo`, `colunaExibicao`, `colunaFiltro?`, `colunaOrdenacao?`, `formatar?`, `filtrar`, `ordenar`, `agrupar`, `operadores` (derivados do tipo via helper), `opcoes` (`estatica` com mapa ou `dinamica` com fonte e `dependeDe`).
  - Campos de referência × rótulo: p.ex. filtro `ano_letivo_id` para opções/labels via opções; coluna de exibição `ano_letivo_descricao`; um mesmo "campo lógico" pode ter `colunaExibicao` e `colunaFiltro`. Para simplificar IDs, cada coluna exibível é um campo; quando um campo é uma referência (ex.: `Turma`), sua coluna de exibição é `turma_nome` e `colunaFiltro = 'turma_id'`; `ordenar/agrupar` usam `turma_nome`. O campo `Turma` tem `id: 'turma'` (não `turma_id`), com opções dinâmicas `fonte: 'turmas'`. O mesmo vale para `ano_letivo`, `aluno`, `etapa`, `funcao`, `responsavel`. Os campos de ID não aparecem separadamente ao usuário (exceto uso interno do filtro). Demais campos de texto/data/número/enum são colunas diretas (`matricula_situacao`, `aluno_nome`, etc.).
  - Catálogo público (retornado pela action) omite `view`, `coluna*` e metadados SQL; inclui apenas o necessário para UI/PDF.
- `consulta-server.ts`:
  - `resolverConfig(entidade, config)` valida e devolve `{ view, colunasExibicao[], filtrosResolvidos[], ordenacaoResolvida, agrupamentoResolvido, filtrosIgnorados[] }`.
  - `aplicarFiltros(query, filtrosResolvidos)` encadeia os operadores PostgREST (research §3); valores já normalizados/validados.
  - `consultarPagina`, `contarTotal`, `contarPorGrupo`, `consultarOpcoes`.
  - Formatação de linhas: `formatarLinhas(entity, rows, camposFormatadores)` reutilizando `formato.ts`; devolve strings prontas (mantendo `null` como "—" ou vazio definido no contrato do PDF/preview — usar `—` para nulos em colunas e vazio para textos vazios).
- `validacao.ts` (neutro): `filtroCompleto`, `normalizarFiltro`, `validarConfig`, `descricaoFiltro` (texto para PDF), `agruparLinhas` (contagem). Usado pelo cliente (sinalizar filtros incompletos) e servidor (autoritativo).

### 3. Server Actions (`src/lib/actions/relatorios.ts`)

Assinaturas e regras em [contracts/relatorios-actions.md](./contracts/relatorios-actions.md):

- `getCatalogoRelatorios` — catálogo público filtrado por permissão de módulo + permissões de preferências.
- `getOpcoesFiltroRelatorio` — opções estáticas/dinâmicas com dependências, termo e valores selecionados.
- `previsualizarRelatorio` — valida config, consulta página (20), total exato, contagens de grupo.
- `getEscolaRelatorio` / `getPaginaExportacaoRelatorio` — identidade/timbre e blocos de 1.000 até 10.000.
- `listarPreferenciasRelatorio` / `salvarPreferenciaRelatorio` / `atualizarPreferenciaRelatorio` / `excluirPreferenciaRelatorio` — permissões granulares de `relatorios`, escopo `(id, school_id)`, validação de nome/config, conflito de nome, auditoria.

Todas usam `getSupabaseAdmin()` para as views/tabela e `pessoaId` do cliente apenas para conferência contra a sessão (via validadores existentes). Superadmin passa por `validarEscolaDaPessoa`.

### 4. Estado e UI do builder

- `relatorios-tab.tsx` (client) recebe `schoolId`, `pessoaId`, flags de permissão; ao montar com `schoolId`, chama `getCatalogoRelatorios` e `listarPreferenciasRelatorio` em paralelo, com estado de carregamento inicial; ao mudar `schoolId`, refaz e limpa o builder.
- `relatorios-builder.tsx` mantém `EstadoBuilder` (contracts/config-relatorio §1), `preview`, estados de carregamento/erro, opções por filtro, cache de rótulos. Cards são componentes controlados.
- **Filtros dinâmicos**: `filtros-card` renderiza linhas; cada linha escolhe campo (agrupado por grupo via Select), operador (lista conforme tipo), valor via `filtro-valor.tsx` (Combobox/Command com busca para listas grandes; pills multi-seleção com busca para `dentro`; `DatePicker`; Input numérico/texto; Select booleano). Ao mudar dependência, limpa dependentes, recarrega opções e mostra aviso discreto. Validação inline para incompletos/entre invertido.
- **Colunas/ordem**: checkboxes agrupados; subcard lista ordenada com ↑/↓/remover (botões `variant="ghost" size="icon-sm"` acessíveis); ordenação/agrupamento derivados das colunas selecionadas com reset automático.
- **Preview**: gatilho debounced, `requestSeq`, página resetada; tabela com cabeçalhos na ordem, blocos de grupo e `<Pagination>`; avisos de filtros ignorados/corte/>12 colunas.
- **Rodapé sticky**: dentro do pane da aba (respeitando `overflow` do TabWorkspace); `sticky bottom-0 z-10 border-t border-border bg-card/95 backdrop-blur` com ações; em telas pequenas empilha ou mantém scroll horizontal sem quebrar.
- **Modais**: `SalvarPreferenciaDialog` (RHF/zod ou estado controlado com validação local + erro do servidor), `CancelarRelatorioDialog` (`Dialog` oficial com botões Voltar/Cancelar e texto contextual), exclusão com `ConfirmDialog` destrutivo.
- **`documentos-tabs.tsx` / `page.tsx`**: passar `podeRelatoriosCriar/Editar/Excluir` (de `usePermissoes().pode`) para o builder (UI condicional); servidor segue autoritativo. Sem alterar o comportamento das demais abas.

### 5. Exportação PDF em nova guia

- `exportarRelatorioPdf(docInput, config, schoolId, pessoaId)` em `relatorios/relatorio-customizado-pdf.tsx` (client):
  1. valida `colunas.length > 0`;
  2. `window.open('', '_blank')` sincronamente; se bloqueado → toast/erro e aborta;
  3. grava placeholder "Gerando relatório…", `opener = null`;
  4. em paralelo: `getEscolaRelatorio` + primeira página de exportação; depois laço de `getPaginaExportacaoRelatorio` em blocos de 1.000 até `min(total, 10000)`;
  5. monta `RelatorioCustomizadoPdf` (contrato pdf-layout) e `pdf(...).toBlob()`;
  6. `janela.location.replace(blobUrl)`; revoga URL após 60 s; toast de sucesso/corte;
  7. em erro: fecha a janela provisória, mantém config e mostra toast de erro.
- Layout react-pdf: reutiliza `PDF_PALETTE`, `formatarData`/`nomeTitulo`/helpers de `documentos-pdf.ts` e o padrão de timbre fixo (cabeçalho/rodapé) dos PDFs atuais; componentes `TableHeader` fixo, linhas, blocos de grupo, paginação via `render`; `orientation` e pesos de coluna conforme contrato.

### 6. Preferências — regras de UI

- Card `preferencias-card`: lista com título, entidade, autor ("Criado por…"), "Atualizado em dd/mm/aaaa por…"; ações **Usar**, **Editar** (se `podeEditar`), **Excluir** (se `podeExcluir`); empty state orientando o próximo passo.
- **Usar**: copia config; preview recalcula; filtros revalidam opções e limpam inválidos com banner. "Salvar Preferência" abre modal de nova preferência (nome novo; sempre cria nova).
- **Editar**: `modo='editar'`, `rascunhoNome` editável no card/modal; botão "Atualizar preferência" chama `atualizarPreferenciaRelatorio`; Cancelar descarta e volta a `'usar'`/inicial conforme contexto.
- **Excluir**: `ConfirmDialog`; recarrega lista; se era a preferência em uso/edição, limpa o builder.
- **Cancelar**: `CancelarRelatorioDialog` com textos por modo (contracts/config-relatorio §5); Voltar mantém estado; Cancelar limpa.

### 7. Limpeza dos relatórios fixos

- Excluir os 6 arquivos listados em Project Structure; garantir que nenhum import permaneça (grep final). `validarPermissaoDocumentos` em `documentos.ts` permanece (usado por outros documentos) e `montarEscola` é reutilizado pela nova action.
- Sem alteração de rotas do menu (`/documentos` já existe) ou recursos de permissão.

## Implementation Strategy (ordem sugerida para `/speckit.tasks`)

1. **Fundação de dados**: migration `relatorios_customizados.sql`; verificar criação das views/grants; catálogo (`tipos.ts`, `formato.ts`, `validacao.ts`, `catalogo.ts`) e `consulta-server.ts`; smoke de coerência catálogo×views e helpers.
2. **Actions de leitura**: `getCatalogoRelatorios`, `getOpcoesFiltroRelatorio`, `previsualizarRelatorio`, `getEscolaRelatorio`, `getPaginaExportacaoRelatorio` com validação de permissão/escola/entidade.
3. **UI base do builder**: estado, card de entidade, filtros (incluindo controles por tipo e dinâmica), colunas/ordem, ordenação/agrupamento, preview paginada/agrupada e avisos; responsividade.
4. **Preferências**: actions de CRUD/auditoria, card, modais salvar/atualizar/cancelar/excluir, modos Usar/Editar, permissões na página/tabs.
5. **PDF + limpeza**: componente react-pdf, fluxo de nova guia/limites/pop-up, remoção dos relatórios fixos e ajustes finais de UI.
6. **Validação**: `tsc`, eslint, `next build`, smoke puro, QA manual do quickstart A–M, revisão de tokens/responsividade/dark mode.

## Riscos e mitigação

| Risco | Mitigação |
|---|---|
| Performance de views/contagens em grandes volumes | Índices por escola/ano/turma; filtros/ordenação/range no banco; contagem de grupo só da coluna necessária em blocos; teto de 10.000 na exportação |
| PDF largo/ilegível | Aviso >12 colunas; paisagem >6; pesos/fonte/padding adaptativos; quebra de texto |
| Concorrência nas opções/preview | Debounce + sequência de requisição por preview e por campo; limpeza de dependentes ao mudar filtro |
| Preferência com opção inexistente | Revalidar opções ao carregar; limpar valor inválido + banner para revisão |
| Pop-up bloqueado | Abrir janela sincronamente no clique; mensagem orientando permitir pop-ups; sem perda de configuração |
| Vazamento via PostgREST público | `REVOKE` de `anon`/`authenticated` nas views e na tabela; apenas `service_role`; `security_invoker = true` |
| Entidade financeira acessível sem permissão | `recursosExigidos` valida `faturamento.visao-geral`/`faturamento.cobrancas` no catálogo e em toda execução |
| Regressão em `documentos-tabs`/página | Alterações mínimas (props de permissão opcionais) e QA das abas Documentos/Preenchimento Manual |
| Divergência catálogo × views | Smoke que percorre o catálogo e confere cada coluna pública contra a definição/consulta; revisão no build |

## Complexity Tracking

Nenhuma violação constitucional. Não há exceções ou padrões novos a justificar: a feature usa Server Actions + PostgREST admin + views (padrão vigente), react-pdf no cliente (padrão dos PDFs atuais), estado local com debounce/guarda de corrida (padrão das specs 050/059) e componentes oficiais.

## Out of Scope (reafirmado)

- Relatórios fixos/Excel; entidades pedagógicas calculadas e campos de saúde; CSV/e-mail/agendamento/link público; gráficos e subtotais numéricos além de contagem por grupo; combinação "OU"; edição de dados; preferências individuais por usuário.
