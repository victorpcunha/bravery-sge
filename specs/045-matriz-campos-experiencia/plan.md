# Implementation Plan: Campos de Experiência em Matrizes de Educação Infantil

**Branch**: `045-matriz-campos-experiencia` | **Date**: 2026-10-26 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/045-matriz-campos-experiencia/spec.md`

## Summary

Adicionar suporte a **Campos de Experiência** nas matrizes de Educação Infantil sem criar um fluxo paralelo ao de disciplinas. A solução:

1. cria um catálogo de campos por **escola + ano letivo**, referenciando os 5 campos oficiais já existentes em `bncc_campos_experiencia`;
2. torna `academico_matriz_disciplinas` polimórfica, aceitando **ou** uma disciplina **ou** um item do catálogo de campos (exatamente um), mantendo as tabelas atuais de objetivos BNCC e habilidades manuais;
3. ramifica o modal de `MatrizForm` por etapa: disciplinas para etapas não Infantis e Campos de Experiência para Creche/Pré-escola/Infantil unificada;
4. filtra os Objetivos de Aprendizagem por campo oficial + etapa da matriz, usando `bncc_objetivos` (`tipo_ensino='infantil'` e `etapa` `creche`/`pre-escola`);
5. estende replicação, rótulos, contagens e auditoria para o novo tipo de item.

A mudança é **1 migration**, **0 novas dependências npm**, **0 novas rotas** e não altera Diário de Classe, Indicadores, Plano de Ensino, Relatórios, Censo ou documentos oficiais.

## Technical Context

**Language/Version**: TypeScript 5.x, React 19, Next.js App Router

**Primary Dependencies**: Supabase JS (`getSupabaseAdmin()`), Server Actions, shadcn/ui, lucide-react, Sonner, componentes oficiais do Design System (`ClickablePill`, `StatusBadge`, `ConfirmDialog`, `EmptyState`)

**Storage**: Supabase Postgres. Nova tabela `academico_campos_experiencia_catalogo`; extensão de `academico_matriz_disciplinas`; reutilização de `bncc_campos_experiencia`, `bncc_objetivos`, `academico_matriz_habilidades_bncc` e `academico_matriz_habilidades_manuais`

**Testing**: QA manual pelo `quickstart.md`; `npx tsc --noEmit`; `npx next build`; `npx eslint` nos arquivos alterados. O repositório não possui suíte automatizada de testes.

**Target Platform**: Aplicação web responsiva (desktop e mobile), tema claro/escuro

**Project Type**: Web application — frontend Next.js + backend via Server Actions/Supabase

**Performance Goals**:
- Catálogo com no máximo 5 campos oficiais por escola/ano.
- Objetivos de Aprendizagem carregados sob demanda ao selecionar um campo, com limite de 500 linhas e filtro em memória.
- Listagem de matrizes continua com 2 queries em batch (`getResumoMatrizes`), sem N+1.
- Nenhuma chamada de rede a cada render; catálogo e objetivos são carregados apenas ao abrir o modal ou trocar o campo.

**Constraints**:
- Server Actions First: toda escrita e leitura sensível passa por `src/lib/actions/matrizes.ts`.
- Multi-tenant: toda operação valida a escola do registro contra a escola do usuário; superadmin é a única exceção.
- Permissões existentes: recurso `gestao-academica.estrutura-academica.matrizes` (`visualizar`, `criar`, `editar`, `excluir`).
- Design Tokens apenas; zero hex hardcoded; labels e estados com texto + ícone.
- Não alterar o catálogo oficial global `/bncc/campos-experiencia`.
- Não alterar o significado atual de `carga_horaria_regular_minutos`/`carga_horaria_integral_minutos` para disciplinas; a feature usa as mesmas colunas e a mesma semântica numérica exibida hoje em horas.

**Scale/Scope**:
- 5 Campos de Experiência oficiais.
- Até ~200 Objetivos de Aprendizagem por etapa/campo.
- Matrizes por escola/ano na ordem de dezenas; itens por período na ordem de dezenas.
- Interface do catálogo sem paginação (volume fixo de 5 linhas); busca local nos objetivos.

## Constitution & Product Experience Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Constitution

| Principle | Status | Evidence in this plan |
|-----------|--------|----------------------|
| Server Actions First | PASS | Catálogo, objetivos e mutações de matriz ficam em `src/lib/actions/matrizes.ts`; nenhum CRUD client-side novo. |
| Security First | PASS | Validação server-side de tipo de item, escola, ano letivo, etapa, carga e duplicidade; permissões via `validarPermissaoEstrita`. |
| Multi-Tenant Isolation | PASS | Catálogo por `school_id` + `ano_letivo_id`; helper de escopo valida a escola-alvo em todas as operações. |
| Design System & Tokens | PASS | Reutiliza `ClickablePill`, `StatusBadge`, `ConfirmDialog`, `EmptyState`, `Select`, `Switch`, `Checkbox`; zero hex novo. |
| Auditability | PASS | Catálogo e itens de matriz registram criar/editar/excluir com usuário, escola, registro e diff. |
| Documentation | PASS | Spec, plan, research, data-model, contracts e quickstart atualizados. |
| No regressions | PASS | Etapas não Infantis continuam no caminho atual de disciplinas; testes manuais cobrem ambos. |

Nenhuma violação constitucional. A decisão de tornar a tabela de itens polimórfica é uma escolha de modelagem justificada em `research.md`, não uma exceção a princípio.

### Product Experience

| Principle | Implementation decision |
|-----------|-------------------------|
| PE-101 / PE-102 / PE-103 | A matriz mantém um único propósito; o vocabulário muda para “Campo de Experiência” apenas quando a etapa é Infantil. |
| PE-201 / PE-204 | O modal mantém os blocos Campo, Carga Horária e Objetivos de Aprendizagem no mesmo lugar do modal de disciplina. |
| PE-205 | O bloco de objetivos fica bloqueado até a seleção de um campo; ao trocar o campo, a seleção anterior é limpa. |
| PE-304 | `MatrizForm` preserva o layout atual de criação/edição; só o conteúdo dos períodos e o modal mudam. |
| PE-401 | Exclusão de item e inativação/exclusão de catálogo usam `ConfirmDialog` e mensagens explícitas. |
| PE-402 | Erros de catálogo ausente, carga inativa, duplicidade e etapa inválida explicam a causa e a correção. |
| PE-403 / PE-404 | Toasts de sucesso e estado de carregamento dos objetivos são explícitos. |
| PE-601 / PE-603 | Modal e listas usam grids responsivos, `min-h-[44px]` nas ações principais e truncamento/`line-clamp` para nomes longos. |
| PE-901 / PE-905 | Situação ativa/inativa, ausência de objetivos e falta de carga usam texto + ícone, nunca apenas cor. |

Nenhum trade-off contradiz os princípios. O único trade-off consciente é manter a semântica numérica legada das colunas `_minutos` para não regredir disciplinas existentes.

## Project Structure

### Documentation (this feature)

```text
specs/045-matriz-campos-experiencia/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── matrizes-campos-actions.md
├── checklists/
│   └── requirements.md
└── tasks.md              # criado depois por /speckit.tasks
```

### Source Code (repository root)

```text
src/
├── app/(app)/gestao-academica/estrutura-academica/
│   ├── MatrizForm.tsx                     # ramificação do modal + listagem por tipo
│   └── TabMatrizes.tsx                    # ação de catálogo + rótulos/contagens
├── components/
│   └── matrizes/
│       └── catalogo-campos-experiencia-dialog.tsx   # novo diálogo do catálogo
├── lib/
│   ├── campos-experiencia.ts              # novo helper neutro (etapa, normalização, rótulos)
│   └── actions/
│       └── matrizes.ts                    # catálogo, objetivos e CRUD polimórfico
supabase-migrations/
└── patch_matriz_campos_experiencia.sql    # novo
```

**Structure Decision**: projeto único Next.js já existente. A feature estende o módulo de Matrizes em vez de criar rota ou componente de página novo. O único componente novo é o diálogo de catálogo, reutilizável na listagem e no estado vazio do modal.

## Phase 0 — Research

Consolidado em [research.md](./research.md). Decisões principais:

- R-01: catálogo escolar/ano como tabela de junção com o catálogo oficial global, sem duplicar nome/descrição.
- R-02: tabela de itens polimórfica com `disciplina_id` nulo + `campo_experiencia_catalogo_id`, em vez de duas tabelas de itens ou uma tabela de “tipos” genérica.
- R-03: etapa Infantil detectada por `etapa_tipo === 'infantil'` e/ou códigos oficiais 1/2/3; código 56 (multietapa Infantil/Fundamental) permanece não Infantil.
- R-04: objetivos filtrados por `tipo_ensino='infantil'` + `etapa` (creche, pre-escola ou ambas) + nome oficial normalizado do campo.
- R-05: reutilizar as tabelas atuais de objetivos/habilidades manuais; nenhuma migração de dados de disciplinas.
- R-06: permissões existentes de Matrizes; catálogo não cria recurso novo.
- R-07: replicação copia o novo vínculo e mantém o comportamento atual de substituição dos períodos de destino.
- R-08: manter as colunas de carga existentes e a semântica atual, evitando conversão de dados fora do escopo.

## Phase 1 — Design & Contracts

### 1. Migration

Arquivo: `supabase-migrations/patch_matriz_campos_experiencia.sql`.

1. Criar `academico_campos_experiencia_catalogo`:
   - `id UUID PK DEFAULT gen_random_uuid()`
   - `school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE`
   - `ano_letivo_id UUID NOT NULL REFERENCES academico_anos_letivos(id) ON DELETE CASCADE`
   - `campo_experiencia_id UUID NOT NULL REFERENCES bncc_campos_experiencia(id) ON DELETE RESTRICT`
   - `ativo BOOLEAN NOT NULL DEFAULT true`
   - `created_at`, `updated_at`
   - `UNIQUE (school_id, ano_letivo_id, campo_experiencia_id)`
   - índices por `(school_id, ano_letivo_id)` e por `campo_experiencia_id`
   - trigger de `updated_at` reutilizando `update_updated_at_column()`
2. Alterar `academico_matriz_disciplinas`:
   - `ALTER COLUMN disciplina_id DROP NOT NULL`
   - adicionar `campo_experiencia_catalogo_id UUID REFERENCES academico_campos_experiencia_catalogo(id) ON DELETE RESTRICT`
   - check `chk_matriz_item_unico`: exatamente um dos vínculos preenchido
   - índice único parcial `(periodo_id, campo_experiencia_catalogo_id) WHERE campo_experiencia_catalogo_id IS NOT NULL`
   - índice simples em `campo_experiencia_catalogo_id`
3. Comentários de tabela/coluna documentando a semântica polimórfica.
4. Não alterar `bncc_*`, não criar seed de catálogo e não migrar dados de disciplinas.

Detalhes completos em [data-model.md](./data-model.md).

### 2. Helper neutro

Arquivo novo: `src/lib/campos-experiencia.ts` (sem `'use server'`, importável por client e server).

Responsabilidades:
- `ehEtapaInfantil(etapa: { etapa_tipo?: string | null; etapa_codigo?: number | string | null; etapa_nome?: string | null }): boolean`
- `etapasBnccDaMatriz(etapa): Array<'creche' | 'pre-escola'>`
- `normalizarTexto(valor: string): string` (NFD, sem acentos, minúsculas, espaços normalizados)
- `campoBnccCorresponde(nomeOficial: string, campoObjetivo: string): boolean`
- `rotuloItemMatriz(infantil: boolean, quantidade: number): string`
- `rotuloTituloModal(infantil: boolean, editando: boolean): string`

Regras:
- Códigos 1 → `creche`; 2 → `pre-escola`; 3 → ambas.
- Fallback por nome para bases legadas: “creche” → creche; “pré-escola”/“pre-escola” → pré-escola; “unificada”/“0 a 5” → ambas.
- `etapa_tipo === 'infantil'` é a fonte primária; código/nome só confirmam o recorte BNCC.
- Retornar `false`/array vazio quando não houver correspondência segura.

### 3. Server actions

Arquivo: `src/lib/actions/matrizes.ts`.

#### 3.1 Tipos

- Estender `DisciplinaMatriz`:
  - `disciplina_id: string | null`
  - `campo_experiencia_catalogo_id: string | null`
  - `campo_experiencia_nome?: string | null`
  - `campo_experiencia_sigla?: string | null`
  - `tipo_item?: 'disciplina' | 'campo_experiencia'` (campo derivado no retorno)
- Novo tipo `CampoExperienciaCatalogo` com `campo_experiencia_id`, `nome`, `sigla`, `descricao`, `catalogo_id`, `ativo`.
- `CampoExperienciaOpcao` para o select do modal.

#### 3.2 Segurança

Criar helpers internos:
- `contextoDoPeriodo(periodoId)` → `{ periodo, matriz, school_id, ano_letivo_id, etapa_ensino_id, etapa_tipo, etapa_codigo }`
- `validarAcessoMatriz(pessoaId, schoolId, acao)`:
  - chama `validarPermissaoEstrita(pessoaId, 'gestao-academica.estrutura-academica.matrizes', acao)`;
  - quando `pessoaId` existe, consulta `people(school_id, is_super_admin)` e rejeita se não for superadmin e `school_id` divergir da escola-alvo.
- `validarAcessoCatalogo(pessoaId, schoolId, anoLetivoId, acao)`:
  - valida permissão e existência/escopo do ano letivo na escola;
  - rejeita ano de outra escola.

Aplicar em leituras e mutações de matriz/catálogo/objetivos. Funções de leitura que hoje recebem apenas IDs ganham `pessoaId?: string | null` opcional, mantendo compatibilidade com chamadas existentes.

#### 3.3 Catálogo

Implementar:
- `getCatalogoCamposExperiencia(schoolId, anoLetivoId, pessoaId?)`
  - 2 queries: todos os campos oficiais + linhas do catálogo da escola/ano;
  - retorna os 5 oficiais com `catalogo_id`/`ativo` (não configurado = `catalogo_id: null`, `ativo: false`);
  - não cria linhas automaticamente.
- `adicionarCamposCatalogo(schoolId, anoLetivoId, campoIds[], pessoaId?)`
  - valida permissão `criar`, escopo e ids oficiais;
  - insere apenas os ausentes (idempotente);
  - auditoria agregada com quantidade e nomes.
- `alternarCampoCatalogo(catalogoId, ativo, pessoaId?)`
  - valida permissão `editar` e escopo via join da linha;
  - atualiza `ativo`; auditoria com valor anterior/novo.
- `excluirCampoCatalogo(catalogoId, pessoaId?)`
  - valida permissão `excluir`;
  - conta usos em `academico_matriz_disciplinas` com aquele `campo_experiencia_catalogo_id`;
  - se > 0, lança erro orientando inativar;
  - se 0, remove e audita.
- `getCamposExperienciaAtivos(schoolId, anoLetivoId, pessoaId?)`
  - retorna apenas linhas ativas com nome/sigla oficial;
  - usado pelo modal para novas inclusões.

Não criar recurso de permissão novo; reutilizar `gestao-academica.estrutura-academica.matrizes`.

#### 3.4 Objetivos de Aprendizagem

Implementar:
```ts
getObjetivosAprendizagemInfantil(
  campoExperienciaOficialId: string,
  etapaEnsinoId: string,
  schoolId: string,
  pessoaId?: string | null
): Promise<Array<{
  codigo_bncc: string
  descricao: string
  unidade_tematica: string
  objeto_conhecimento: string
}>>
```

Fluxo:
1. validar permissão `visualizar` e escopo da etapa (`academico_etapas_ensino.school_id`);
2. exigir etapa Infantil (tipo/código);
3. resolver `etapasBnccDaMatriz(etapa)` → `['creche']`, `['pre-escola']` ou ambas;
4. buscar `bncc_objetivos` com `.eq('tipo_ensino', 'infantil').in('etapa', etapas).limit(500)`;
5. carregar o nome oficial do campo em `bncc_campos_experiencia` e filtrar em memória por `campoBnccCorresponde`;
6. ordenar por `codigo_bncc` e retornar no formato plano esperado por `bnccAgrupado`:
   - `unidade_tematica = campo_experiencia`
   - `objeto_conhecimento = faixa_etaria`

Não usar `.like` com nome não escapado. Se não houver correspondência, retornar `[]` (a UI mostra estado vazio e mantém Outras Habilidades).

#### 3.5 Itens da matriz

Estender:
- `getDisciplinasPorPeriodo(periodoId, pessoaId?)`
  - select com `academico_disciplinas(nome, nome_abreviado, componente)` e
    `catalogo:academico_campos_experiencia_catalogo(id, campo_experiencia_id, ativo, campo:bncc_campos_experiencia(nome, sigla))`;
  - retornar aliases atuais (`bncc_habilidades`, `habilidades_manuais`) e `campo_experiencia_nome`;
  - derivar `tipo_item`.
- `createDisciplinaMatriz(payload, pessoaId?)`
  - validar contexto do período, permissão `editar`, escola da matriz;
  - validar exatamente um vínculo (`disciplina_id` XOR `campo_experiencia_catalogo_id`);
  - para campo: matriz Infantil, catálogo da mesma escola/ano, campo **ativo** na criação, `tipo_disciplina='base_comum'`, flags de reprovação `false`;
  - para disciplina: matriz **não** Infantil e disciplina da mesma escola;
  - validar ao menos uma carga positiva e somente entre os `tipo_turma` configurados;
  - pré-checar duplicidade no período para mensagem amigável (a constraint também protege);
  - whitelist de colunas no insert (não repassar payload arbitrário).
- `updateDisciplinaMatriz(id, payload, pessoaId?)`
  - mesmas validações;
  - permitir manter um campo atualmente inativo (edição de legado), mas não permitir **novo** vínculo com campo inativo;
  - não permitir trocar o tipo do item (disciplina ↔ campo) nem o `periodo_id` via payload.
- `deleteDisciplinaMatriz(id, pessoaId?)`
  - validar permissão `excluir` e escola;
  - remover habilidades e item; resolver nome pela disciplina **ou** pelo campo.
- `substituirHabilidades(itemId, codigos, manuais, pessoaId?)`
  - validar permissão `editar` e escola;
  - para item de campo, validar que cada código BNCC pertence ao campo + etapa da matriz; rejeitar códigos de outro campo/etapa;
  - manter comportamento atual para disciplinas;
  - auditar diff.
- `replicarDisciplinas(matrizId, origemId, destinos[], pessoaId?)`
  - validar permissão `editar` e escola da matriz;
  - buscar itens de origem e copiar `disciplina_id` **ou** `campo_experiencia_catalogo_id`;
  - em matriz Infantil, copiar apenas itens de campo; disciplinas legadas não são replicadas;
  - copiar cargas, flags, objetivos e habilidades manuais;
  - manter a substituição do conteúdo dos destinos e o registro de auditoria agregada.
- `getResumoMatrizes(matrizIds, pessoaId?)`
  - incluir o join do catálogo e o nome oficial;
  - manter as chaves atuais (`disciplinasPorPeriodo` etc.) para não quebrar consumidores, mas cada item ganha `campo_experiencia_catalogo_id`, `campo_experiencia_nome` e `tipo_item`;
  - contagem por matriz inclui ambos os tipos; a UI decide o rótulo e filtra legado.
- `getMatriz(id, pessoaId?)`, `getPeriodos(matrizId, pessoaId?)`, `getMatrizes(..., pessoaId?)`
  - validar escopo quando `pessoaId` é informado.

#### 3.6 Auditoria

- Catálogo: entidade `academico_campos_experiencia_catalogo`, módulo `Matrizes Curriculares`, `registro_nome` = nome oficial do campo.
- Itens de matriz: manter entidade `academico_matriz_disciplinas` (nome legado da tabela), mas incluir `tipo_item: 'campo_experiencia'` em `dados_novos` e usar o nome do campo em `registro_nome`.
- Replicação: auditoria agregada com `quantidade_itens`, `quantidade_campos`, `periodos_destino` e nome da matriz.
- Toda operação de catálogo e item registra `pessoa_id`, `school_id`, `ano_letivo_id` (quando aplicável) e diff.

### 4. UI

#### 4.1 `MatrizForm.tsx`

- Calcular `infantil` com `ehEtapaInfantil(etapaSelecionada)`.
- Adicionar estados:
  - `catalogoCampos: CampoExperienciaCatalogo[]`
  - `loadingCatalogo`
  - `loadingObjetivos`
  - `showCatalogoDialog`
- Reutilizar `discForm`, adicionando `campo_experiencia_catalogo_id` e `campo_experiencia_oficial_id`.
- Ao abrir o modal:
  - se Infantil, carregar catálogo do `schoolId` + `form.ano_letivo_id`;
  - se não houver ano, mostrar erro/ação para selecionar ano;
  - se não houver campo ativo, mostrar `EmptyState` com “Configurar catálogo” e impedir salvar.
- Select de campo:
  - opções = ativos + o campo atual quando editando um item inativo;
  - excluir os campos já usados no período, exceto o próprio item;
  - ao trocar, limpar `selectedBncc`, `outrasHabilidades`, busca e `bnccHabilidades`.
- Cargas:
  - renderizar apenas Regular/Integral presentes em `form.tipo_turma`;
  - se nenhum tipo configurado, mostrar aviso e desabilitar “Adicionar”;
  - ao desativar, limpar o valor; exigir ao menos uma carga > 0 no cliente.
- Objetivos:
  - enquanto nenhum campo: mensagem “Selecione um campo de experiência para visualizar os objetivos de aprendizagem”;
  - ao selecionar, chamar `getObjetivosAprendizagemInfantil` com id oficial + `form.etapa_ensino_id`;
  - exibir spinner/estado de carregamento;
  - manter busca, Selecionar Todos, Limpar, Accordion e Outras Habilidades;
  - não aplicar o filtro de ano escolar usado por disciplinas no modo campo.
- Salvar:
  - montar payload com `disciplina_id: null` e `campo_experiencia_catalogo_id` no modo campo;
  - `tipo_disciplina='base_comum'` e flags `false`;
  - validar duplicidade e carga no cliente, além do servidor;
  - toasts “Campo de Experiência adicionado/atualizado”;
  - recarregar o período.
- Listagem do período:
  - exibir apenas itens de campo no modo Infantil;
  - nome do campo, sigla, cargas e contagem de objetivos;
  - esconder “Tipo”, “Não reprova” e demais blocos exclusivos de disciplina;
  - se houver disciplinas legadas na matriz Infantil, mostrar aviso textual “Matriz contém disciplina(s) legada(s); substitua por Campos de Experiência”.
- Modal:
  - título “Adicionar/Editar Campo de Experiência”;
  - ocultar bloco “Tipo” e “Desconsiderar para reprovação” no modo campo;
  - manter a estrutura visual e o footer sticky do modal atual.
- Replicação:
  - mensagem condicional para campos;
  - toast condicional;
  - recarregar todos os períodos.
- Exclusão:
  - `ConfirmDialog` com título/descrição condicionais (“Remover Campo de Experiência”).
- Abrir o catálogo pelo estado vazio e por um botão secundário no cabeçalho da seção de períodos quando Infantil e o usuário tiver permissão.

#### 4.2 `TabMatrizes.tsx`

- Incluir `etapa_codigo` no select de `getMatrizes` e no tipo.
- Calcular `infantil` por matriz com `ehEtapaInfantil`.
- Rótulos:
  - contagem: `campo(s) de experiência` vs `disciplina(s)`;
  - período vazio: “Nenhum campo de experiência neste período” vs “Nenhuma disciplina neste período”;
  - confirmação de exclusão da matriz: “períodos e itens curriculares vinculados”.
- Filtrar a exibição por tipo quando Infantil: mostrar apenas itens com `campo_experiencia_catalogo_id`; não exibir disciplinas legadas.
- Aviso discreto para disciplinas legadas em matriz Infantil.
- Adicionar botão “Catálogo de Campos” no `CardHeader` (ao lado de “Nova Matriz”) quando houver `anoLetivoId` e `pode.visualizar`; abrir `CatalogoCamposExperienciaDialog` com `schoolId`, `anoLetivoId`, `pessoaId` e permissões.
- Passar `pessoaId` para `getResumoMatrizes`/`getMatrizes`/`deleteMatriz`.

#### 4.3 Novo `CatalogoCamposExperienciaDialog`

Arquivo: `src/components/matrizes/catalogo-campos-experiencia-dialog.tsx`.

Comportamento:
- `Dialog` oficial, `max-w-2xl`, header com escola/ano e descrição.
- Lista os 5 campos oficiais; cada linha mostra sigla, nome, descrição curta, `StatusBadge` Ativo/Inativo, `Switch` de ativação.
- Campos ainda não configurados aparecem como “Não configurado” e com ação “Adicionar”.
- Botão “Adicionar todos os campos” quando houver não configurados.
- `ConfirmDialog` para inativar campo em uso? A inativação não remove vínculos; confirmar apenas quando o campo estiver ativo, explicando que deixa de aparecer em novas inclusões. Excluir só é oferecido para campos sem uso e sempre com `ConfirmDialog`.
- Ações condicionadas por `podeCriar`, `podeEditar`, `podeExcluir`.
- Estados: loading, vazio (não deve ocorrer com os 5 oficiais), erro com `toast.error`.
- `onChanged` recarrega catálogo no pai.

### 5. Contracts & Data Model

- [data-model.md](./data-model.md): tabelas, colunas, constraints, cardinalidades, regras de validação e queries.
- [contracts/matrizes-campos-actions.md](./contracts/matrizes-campos-actions.md): assinaturas, erros esperados e efeitos de auditoria.
- [quickstart.md](./quickstart.md): roteiro de QA manual ponta a ponta.

## Implementation Phases

### Phase A — Fundação
1. Criar `src/lib/campos-experiencia.ts`.
2. Criar a migration.
3. Adicionar tipos e helpers de segurança em `matrizes.ts`.

### Phase B — Backend
1. Implementar ações de catálogo.
2. Implementar `getObjetivosAprendizagemInfantil`.
3. Estender CRUD de itens, habilidades, replicação e resumo.
4. Instrumentar auditoria.

### Phase C — Interface
1. Criar o diálogo de catálogo.
2. Ramificar `MatrizForm` (select, cargas, objetivos, listagem, replicação, exclusão).
3. Atualizar `TabMatrizes` (rótulos, filtro de legado, botão do catálogo).

### Phase D — Validação
1. `npx tsc --noEmit`.
2. `npx next build`.
3. `npx eslint` nos arquivos alterados.
4. Executar `quickstart.md` com escola de teste, catálogo em dois anos, matriz Infantil e matriz de Ensino Fundamental.
5. Conferir auditoria das operações de catálogo, inclusão, edição, exclusão e replicação.

## Risks & Mitigations

| Risk | Mitigation |
|------|------------|
| Matriz Infantil legada com disciplinas | Não apagar automaticamente; ocultar na UI, contar apenas campos, avisar legado e bloquear novas disciplinas no servidor. |
| Nomes oficiais divergentes entre `bncc_campos_experiencia` e `bncc_objetivos` | Filtro normalizado (sem acentos, minúsculas) + fallback por tokens; estado vazio seguro. |
| Duplicidade sob concorrência | Constraint única parcial no banco + pré-checagem para mensagem amigável. |
| Vazamento entre escolas/anos | Helper de escopo em toda action; catálogo sempre derivado da matriz, nunca do filtro da tela. |
| Regressão nas disciplinas | Caminho condicional por etapa; testes manuais explícitos para Fundamental/Médio; nenhuma mudança nas colunas de disciplinas existentes. |
| Semântica `_minutos` vs “horas” | Manter o comportamento atual; documentar como dívida técnica e não converter dados nesta feature. |
| Replicação não transacional | Manter a estratégia atual; validar tudo antes de escrever e reportar erro visível em caso de falha parcial. |

## Complexity Tracking

Sem violações constitucionais. A única complexidade relevante é a tabela polimórfica de itens, justificada em `research.md` (R-02) por preservar o motor atual de habilidades, auditoria e replicação com uma única constraint de unicidade por período.
