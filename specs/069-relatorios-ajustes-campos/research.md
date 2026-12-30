# Research: Ajustes de Campos, Colunas e Agrupamento nos Relatórios Customizados

**Feature**: `069-relatorios-ajustes-campos`  
**Date**: 2026-12-30  
**Spec**: [spec.md](./spec.md)

## Sumário das decisões

| # | Tema | Decisão |
|---|------|---------|
| 1 | Situação da Turma | 2 estados derivados de `turmas.fechada` (`ativa`/`fechada`); limpar código/filtros legados de `turmas.ativo` sem dropar a coluna; listagem de Turmas sem "Inativa" |
| 2 | Telefones por entidade | Aluno e Profissionais: WhatsApp + Telefone Secundário (`people.telefone_secundario`); Responsáveis mantém Celular/Fixo/WhatsApp |
| 3 | Subetapa/Subetapas | Nova fonte dinâmica `subetapas`; Matrículas/Responsáveis usam `academico_matriculas.subetapa_id`; Turmas agregam `turmas.multietapa_subetapas_ids` |
| 4 | Ocorrências | Manter `positiva`/`negativa`; arquivo legado `ocorrencias.sql` (`disciplinar`/`pedagogica`) nunca aplicado; sem mudança de catálogo |
| 5 | Agrupamento | Permitir qualquer campo agrupável (mesmo fora das colunas); novo booleano `exibirColunaAgrupamento` default `false`; coluna do grupo oculta no detalhe por padrão e filtrada de colunas exibidas |
| 6 | Persistência | Nova coluna `relatorios_preferencias.exibir_coluna_agrupamento BOOLEAN NOT NULL DEFAULT FALSE`; sanitização de preferências legadas via módulo puro |
| 7 | Drag-and-drop | Pointer Events nativos + setas ↑/↓ acessíveis; sem novas dependências |
| 8 | Formatação | Corrigir `turnos` (objetos não podem ser stringificados antes de `nomesTurnos`); novo formato `dias_funcionamento` normalizado por `turma-horarios` |
| 9 | Migration | Patch idempotente com `CREATE OR REPLACE VIEW` acrescentando colunas ao final + `ADD COLUMN IF NOT EXISTS`; aplicar via SQL Editor |
| 10 | PDF/Preview com zero colunas visíveis | Tratar como resumo por grupo (sem cabeçalho/linhas de detalhe), validando colunas selecionadas > 0 |

---

## 1. Situação da Turma: por que existiam 3 estados e como ficar com 2

**Decisão**
- Relatórios e listagem usam apenas **Ativa** / **Fechada**, derivados de `turmas.fechada`:
  `CASE WHEN COALESCE(t.fechada, false) THEN 'fechada' ELSE 'ativa' END`.
- Na listagem, badge: `Fechada` quando `t.fechada === true`, senão `Ativa` (remover `Inativa`).
- Remover action `toggleTurmaAtiva` e handler `handleToggleAtiva` (código morto, sem botão na UI).
- Remover filtros/checagens legados de `turmas.ativo` que excluíam turmas com marcação antiga:
  - `src/lib/actions/dashboard.ts` (`buscarTurmasSemProfessor`: `.eq('turmas.ativo', true)`);
  - `src/lib/actions/censo-regras.ts` (`validarVinculosAluno` e `validarHorariosCoincidentes`: `.eq('turmas.ativo', true)`);
  - `src/lib/actions/rematriculas.ts` (condição `turma.ativo !== true`).
- **Não** remover a coluna `turmas.ativo` do banco nesta entrega.

**Rationale**
- `turmas.fechada` é o único estado operacional controlado pelo usuário (Fechamento de Turma bloqueia edição/exclusão/lançamentos). `turmas.ativo` é legado (`DEFAULT true`), sem UI real de alternância; sua presença causava o falso terceiro estado "Inativa".
- Manter a coluna evita migração destrutiva e regressões em inserções/cópia (`turmas-copia.ts` insere `ativo: true`), mas remover os filtros garante que turmas legadas com `ativo=false` continuem visíveis/coerentes com o novo modelo de 2 estados.

**Alternativas consideradas**
- *Manter 3 estados*: rejeitado pelo usuário; cria ambiguidade ("Inativa" vs "Fechada").
- *Dropar a coluna `turmas.ativo`*: rejeitado por risco em consultas/inserções existentes e escopo maior; pode ser feito em limpeza futura após confirmar que nenhum dado/rotina depende dela.
- *Manter filtros `.eq('turmas.ativo', true)`*: rejeitado; contradiz a regra de 2 estados para registros legados.

---

## 2. Telefones: alinhamento com os cadastros reais

**Decisão**
- **Alunos Matriculados** (`relatorios_vw_matriculas`): expor `aluno_whatsapp` (`a.whatsapp`, rótulo "WhatsApp") e `aluno_telefone_secundario` (`a.telefone_secundario`, rótulo "Telefone Secundário"); remover do catálogo `aluno_telefone_celular`.
- **Profissionais** (`relatorios_vw_profissionais`): expor `pessoa_whatsapp` e `pessoa_telefone_secundario` (`p.telefone_secundario`); remover do catálogo `pessoa_telefone_celular` e `pessoa_telefone_fixo`.
- **Responsáveis**: manter WhatsApp, Telefone Celular e Telefone Fixo (esses são os campos do bloco de responsável no `PessoaForm`).

**Rationale**
- Validado em `src/app/(app)/gestao-usuarios/usuarios/PessoaForm.tsx`:
  - Aluno: campos "Telefone principal (WhatsApp)" → `whatsapp` e "Telefone secundário" → `telefone_secundario`; não há campo `telefone_celular` para aluno.
  - Profissional/gestor (sem ser apenas responsável): mesmos campos `whatsapp` e `telefone_secundario`.
  - Responsável: "Telefone Celular" (`telefone_celular`), "Telefone Fixo" (`telefone_fixo`) e "WhatsApp" (`whatsapp`).
- Portanto, os campos antigos de Aluno/Profissional apontavam para colunas não preenchidas pelo cadastro (colunas vazias no relatório).

**Alternativas consideradas**
- *Manter ambas as colunas*: rejeitado; "Telefone Celular" vazio gera confusão. Em Responsáveis os campos continuam porque existem no cadastro.

---

## 3. Subetapa / Subetapas

**Decisão**
- Nova `FonteOpcoesDinamica` `'subetapas'`.
- `MATRICULAS`: `campoReferencia('subetapa','etapa','Subetapa','subetapa_nome','subetapa_id','subetapas',['ano_letivo','etapa'])`; view resolve `m.subetapa_id` → `academico_subetapas.nome`.
- `RESPONSAVEIS`: mesma referência usando `m.subetapa_id` da matrícula de referência no `LATERAL`.
- `TURMAS`: campo texto/list `subetapas_nomes` agregando nomes de `academico_subetapas` cujos IDs estão em `turmas.multietapa_subetapas_ids` (UUID[]; ver `patch_turmas_subetapas.sql` e spec 068).
- Opções dinâmicas com escopo de escola:
  1. Buscar `academico_etapas_ensino` (`id, ano_letivo_id`) filtrado por `school_id`;
  2. aplicar dependências `ano_letivo` e `etapa` via `valoresPorFiltroDeDependencia`;
  3. buscar `academico_subetapas` (`id, nome, etapa_ensino_id`) com `.in('etapa_ensino_id', idsPermitidos)`;
  4. `buscarOpcoesPorIds('subetapas')` valida que as subetapas pertencem a etapas da escola.

**Rationale**
- `academico_matriculas` já possui `subetapa_id` (FK para `academico_subetapas`).
- `academico_subetapas` não tem `school_id`/`ano_letivo_id`; o vínculo vem de `academico_etapas_ensino`. Consultar etapas da escola primeiro garante isolamento multi-tenant e cascata com filtros de Etapa/Ano.
- Turmas guardam múltiplas subetapas em `multietapa_subetapas_ids` (nome legado da coluna, usada também em etapa única, spec 068).

**Alternativas consideradas**
- *Enum estático por escola*: inviável (subetapas variam por escola/etapa).
- *Campo texto livre*: pior usabilidade e filtro impreciso.
- *Subetapa em Uniformes/Mensalidades*: fora do escopo; essas entidades não têm grupo Etapa.

---

## 4. Ocorrências: manter Positiva/Negativa

**Decisão**
- Não alterar o catálogo nem `TIPO_OCORRENCIA_LABEL`: permanece `{ positiva: 'Positiva', negativa: 'Negativa' }`.
- Não incluir `disciplinar`/`pedagogica` em opções/labels de relatório.
- Não alterar dados nem arquivo legado nesta entrega.

**Rationale**
- Evidências no repositório:
  - `ocorrencias_gestao.sql`: tabela canônica com `CHECK (tipo IN ('positiva','negativa'))`; notas dizem que `ocorrencias.sql` legado nunca foi aplicado como escrito.
  - `patch_portal_ocorrencias.sql`: schema real de produção já tinha `tipo CHECK ('positiva','negativa')`.
  - `src/lib/actions/ocorrencias.ts` valida apenas `positiva`/`negativa`; `ocorrencia-form.tsx` só oferece Positiva/Negativa; Portal filtra por essas naturezas.
- `src/components/painel-pessoa/card-ocorrencias.tsx` ainda tem fallbacks para `disciplinar`/`pedagogica`, mas afetam apenas exibição de dados legados; fora do escopo de relatórios.

**Alternativas consideradas**
- *Trocar labels do relatório para Disciplinar/Pedagógica*: rejeitado explicitamente pelo usuário e incompatível com o domínio real.
- *Remover coluna/fallbacks legados*: fora do escopo; poderia afetar visualização de registros antigos sem necessidade para esta feature.

---

## 5. Agrupamento sem duplicar a coluna no detalhe

**Decisão**
- `validarConfigRelatorio` deixa de exigir `colunas.includes(config.agrupamento)`; exige apenas campo existente e `agrupar === true`.
- `OrdenacaoCard` lista todos os `entidade.campos.filter(c => c.agrupar)` em "Agrupar por"; "Ordenar por" continua restrito às colunas selecionadas.
- Novo booleano em `ConfigRelatorio`: `exibirColunaAgrupamento` (default `false`).
- Servidor:
  - `formatarLinhas` inclui o valor formatado do grupo em `linha[grupo.id]` mesmo quando o campo não está entre as colunas selecionadas (linha continua sendo apenas um mapa id→valor; preview/PDF renderizam apenas as colunas exibidas).
  - `consultarPrevisualizacao` devolve em `colunas` somente as colunas visíveis: remove o campo do grupo quando `exibirColunaAgrupamento === false`.
- PDF/exportação: `exportar-relatorio-pdf.ts` filtra a coluna do grupo da lista de colunas exibidas quando oculto; `relatorio-customizado-pdf.tsx` agrupa usando `linha[agrupamento.campo]` (presente mesmo oculto).
- `relatorios-builder.tsx`: `handleColunasChange` não limpa mais `agrupamento` ao desmarcar coluna; limpa apenas `ordenacao`; `signature` inclui `exibirColunaAgrupamento`.
- Aviso de densidade (>12 colunas) usa contagem de colunas exibidas.

**Rationale**
- Atende ao caso principal (agrupar por Turma sem repetir Turma nas linhas) e mantém a opção explícita de exibir a coluna (quando o usuário marca o checkbox).
- Campo de grupo deve continuar disponível ao agrupar mesmo sem ser coluna; a remoção de coluna não deve invalidar o agrupamento escolhido.
- Persistir o flag em coluna dedicada é simples, auditável e retrocompatível (`DEFAULT FALSE`).

**Alternativas consideradas**
- *Sempre ocultar a coluna do grupo*: rejeitado; o usuário quer a possibilidade de manter os dois.
- *Inferir exibição pela presença do campo em `colunas`*: rejeitado; não permitiria escolher explicitamente "agrupar e exibir" vs "agrupar e ocultar" quando o campo está selecionado, e confundiria estado de coluna selecionada com opção de exibição no detalhe.
- *Guardar flag dentro de JSONB*: exigiria mudar tipo/estrutura de `agrupamento` (hoje TEXT) ou criar coluna JSON; coluna booleana é mais simples e segue padrão da tabela.

### Caso extremo: zero colunas visíveis
Se o usuário selecionou apenas o campo que está agrupando e escolhe ocultá-lo no detalhe, não sobram colunas de detalhe. Decisão: renderizar **resumo por grupo** (cabeçalho do grupo com valor + contagem; sem `<TableHeader>` e sem linhas de detalhe na pré-visualização; no PDF, sem cabeçalho de tabela/linhas de detalhe, apenas linhas de grupo). A validação continua exigindo ao menos uma coluna **selecionada** (`config.colunas.length > 0`), não exibida.

---

## 6. Persistência e compatibilidade de preferências

**Decisão**
- Migration adiciona `exibir_coluna_agrupamento BOOLEAN NOT NULL DEFAULT FALSE` e comentário.
- `SELECT_PREFERENCIA`, `PreferenciaRow`, `PreferenciaSnapshot`, `configDaPreferencia`, payloads de insert/update e snapshots de auditoria incluem o campo.
- Novo módulo puro `src/lib/relatorios/compatibilidade.ts` com aliases por entidade e `sanitizarConfigRelatorio(entidadeId, config)`:
  - `alunos_matriculados`: `aluno_telefone_celular` → `aluno_telefone_secundario`; `turma_ativa` → `turma_situacao`; `matricula_ativa` descartado;
  - `turmas`: `turma_ativa` → `turma_situacao`; `turma_fechada` → `turma_situacao`;
  - `profissionais`: `pessoa_telefone_celular` → `pessoa_telefone_secundario`; `pessoa_telefone_fixo` descartado.
  - Aplicar alias a filtros, colunas, ordenação e agrupamento; remover IDs inexistentes no catálogo; deduplicar colunas mantendo a primeira ocorrência na ordem; limpar ordenação inválida/não-selecionada e agrupamento inválido; default `exibirColunaAgrupamento=false`.
- A sanitização ocorre na leitura (`configDaPreferencia`) e antes de validação/execução; preferências antigas abrem sem erro e, se salvas novamente, já persistem no formato novo. Nenhuma migração de dados JSON é necessária.

**Rationale**
- Preferências são JSONB com IDs de campos; renomeações/remoções quebrariam validação (`Há uma coluna inválida na seleção`, `A ordenação deve usar uma coluna selecionada`, `O agrupamento deve usar uma coluna selecionada`) e filtros inválidos já são ignorados apenas na pré-visualização, mas bloqueiam salvar preferência.
- Sanitização no servidor mantém autoridade e cobre qualquer preferência antiga sem escrever SQL complexo sobre JSONB.

**Alternativas consideradas**
- *Migrar JSONB via SQL*: frágil e desnecessário; manter sanitização pura é testável em Node e cobre também futuras compatibilidades.
- *Não sanitizar e deixar erro*: rejeitado (SC-004).

---

## 7. Reordenação por arrastar e soltar

**Decisão**
- Implementar em `colunas-card.tsx` com **Pointer Events** (`pointerdown`/`pointermove`/`pointerup`/`pointercancel`) diretamente na lista `<ol>`, usando alça (`GripVertical`) com `touch-none select-none`, `setPointerCapture` e medição dos itens (`getBoundingClientRect`/refs) para determinar o índice de inserção.
- Estado local `dragId` + `dropIndex`; indicador visual de destino usando tokens; item arrastado com opacidade/relevo; ao soltar, reordenar `selecionadas` e chamar `onChange`.
- Manter setas ↑/↓ e botão X; todos com `aria-label` e desabilitados quando `disabled`/limites.
- Nenhuma nova dependência.

**Rationale**
- HTML5 Drag and Drop tem suporte ruim a toque em mobile; Pointer Events cobre mouse, toque e caneta com um único caminho e sem bibliotecas externas (restrição da constituição X e prática do projeto de evitar novas deps).
- Setas continuam atendendo PE-902 (teclado) e usuários que não podem arrastar.

**Alternativas consideradas**
- *`@dnd-kit/core` (ou similar)*: nova dependência não aprovada e desnecessária para lista simples.
- *HTML5 DnD + fallback mobile*: dois caminhos e UX inconsistente em toque.

---

## 8. Formatação de Turnos e Dias de Funcionamento

**Decisão**
- `turnos`: criar/ajustar helper em `formato.ts` que preserva o array bruto (após `JSON.parse` se string) e passa a `nomesTurnos` de `@/lib/matriculas-regras`, que já extrai `t.turno` de objetos e aceita strings; aplicar `capitalizarLista`.
  - Causa do bug atual: `normalizarLista` faz `String(v)` em cada item antes de `nomesTurnos`, transformando objetos `{turno, ...}` em `"[object Object]"`.
- `dias_funcionamento`: novo `FormatoCampo` `'dias_funcionamento'`; normalizar itens com `normalizarDiaHorario`/`DIAS_HORARIO` (`@/lib/turma-horarios`) e exibir rótulos canônicos em ordem de `DIAS_HORARIO`; itens não reconhecidos são exibidos como estão (fallback); vazio → `—`.
- Aplicar formato no catálogo para `turma_dias_funcionamento` (Matrículas e Turmas).

**Rationale**
- `nomesTurnos` já é o helper canônico e testado; o erro está apenas na conversão prévia em `formato.ts`.
- `DIAS_HORARIO` fornece chave ↔ rótulo ("Segunda-feira") e normaliza variações legadas ("segunda", "segunda-feira", "Segunda"); evita exibir chaves cruas/sem acento.
- Não exige migração de dados; funciona para registros atuais e legados.

**Alternativas consideradas**
- *Formatar no SQL da view*: duplicaria regras de apresentação, perderia fallback para formatos mistos e dificultaria manutenção; manter na camada de formatação pura é mais simples e testável.

---

## 9. Migration e compatibilidade das views

**Decisão**
- Um único arquivo `supabase-migrations/patch_relatorios_ajustes.sql`:
  - `ALTER TABLE public.relatorios_preferencias ADD COLUMN IF NOT EXISTS exibir_coluna_agrupamento BOOLEAN NOT NULL DEFAULT FALSE;`
  - `CREATE OR REPLACE VIEW` nas 4 views alteradas, acrescentando colunas ao final e mantendo todas as existentes.
  - Reaplicar `security_invoker = true`, `REVOKE ALL ... FROM anon, authenticated` e `GRANT SELECT ... TO service_role`.
- Não usar `DROP VIEW` para evitar dependências e perda de grants; colunas antigas não usadas ficam inertes até eventual limpeza futura.

**Rationale**
- `CREATE OR REPLACE VIEW` no Postgres permite apenas acrescentar colunas ao final; manter as antigas garante aplicação segura e idempotente em bancos já migrados pela spec 060.
- Projeto aplica migrations via SQL Editor, sem CLI Supabase; arquivo idempotente pode ser reaplicado sem efeitos colaterais.

**Alternativas consideradas**
- *Dropar e recriar views*: mais limpo visualmente, porém arriscado caso existam dependências/grants e exige recriação total; sem benefício funcional nesta entrega.
- *Várias migrations separadas*: desnecessário; mudanças pequenas e coesas em uma migration patch.

---

## 10. Opções de filtro para Subetapa e cascata

**Decisão**
- Em `consulta-server.ts`, a fonte `'subetapas'` segue o mesmo padrão de `etapas`/`turmas`:
  - `valoresPorFiltroDeDependencia(aplicaveis, 'ano_letivo')` e `valoresPorFiltroDeDependencia(aplicaveis, 'etapa')`.
  - `academico_etapas_ensino` filtrado por `school_id`; aplicar inclusões/exclusões de ano e de etapa (campo `etapa` usa `colunaFiltro='etapa_id'`, e os valores de filtro são IDs UUID).
  - `academico_subetapas` com `.in('etapa_ensino_id', idsPermitidos)` (limitar/ordenar em memória com `ordenarEfiltrarOpcoes`, já existente, que faz busca sem acento e prioriza selecionados).
- `buscarOpcoesPorIds`: buscar subetapas por IDs, depois validar `etapa_ensino_id` em etapas da escola; retornar `{valor:id, rotulo:nome}`.

**Rationale**
- Reaproveita exatamente os helpers existentes (`valoresPorFiltroDeDependencia`, `ordenarEfiltrarOpcoes`, `buscarOpcoesPorIds`) e o comportamento de cascata/limpeza do `FiltrosCard` (spec 060).
- Nenhum endpoint/API novo.

**Alternativas consideradas**
- *Embedded join Supabase (`academico_etapas_ensino!inner`)*: nome de FK/relacionamento não garantido por migration custom; duas consultas explícitas com `.in` são previsíveis e seguem o padrão do arquivo.

---

## 11. Verificação sem suíte automatizada

**Decisão**
- Comandos de build/type/lint + smoke Node de módulos puros (sem banco) + QA manual roteirizado (`quickstart.md`).
- Não introduzir framework de testes nem dependências nesta feature.

**Rationale**
- Repositório não possui suíte automatizada (AGENTS.md); seguir padrão das specs recentes (`npx tsc --noEmit`, `npx next build`, eslint, smoke Node).

**Alternativas consideradas**
- *Adicionar Vitest/Jest*: fora de escopo e violaria restrição de não introduzir novos padrões/dependências sem aprovação.
