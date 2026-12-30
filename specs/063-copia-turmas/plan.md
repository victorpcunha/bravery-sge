# Implementation Plan: Cópia de Turmas entre Anos Letivos

**Branch**: `063-copia-turmas` | **Date**: 2026-12-30 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/063-copia-turmas/spec.md`

## Summary

Adicionar o fluxo **Copiar Turmas** na tela **Gestão de Turmas > Turmas**, ao lado de "Nova Turma":

1. **Entrada e alertas**: botão "Copiar Turmas" (visível só com permissão de criação de turmas). Ao clicar, o sistema verifica se a escola selecionada possui ao menos um ano letivo encerrado e um ativo: faltando algum, exibe alerta explicativo sem abrir o modal; existindo ambos, exibe alerta com "Continuar", que abre o modal de Cópia de Turmas.
2. **Modal no padrão do modal de Nova Turma**: card **Identificação** (Ano letivo encerrado — select único só com anos encerrados da escola; Próximo ano letivo — preenchido com o ano ativo e bloqueado), card **Opções de cópia** (pills independentes e alternáveis "Copiar Disciplinas" e "Copiar Profissionais"), **informativo obrigatório** sobre matrículas/Rematrículas, card **Turmas** (todas as turmas do ano encerrado selecionado, total atualizado a cada remoção, ação "Remover" que só tira da cópia) e rodapé com "Cancelar" e "Copiar Turmas".
3. **Confirmação**: pergunta exata "Deseja continuar com a cópia de X turmas para o ano letivo [ano ativo]?", com Cancelar sem alterações e Confirmar executando.
4. **Execução no servidor** (`copiarTurmas`): para cada turma selecionada cria uma nova turma no ano letivo ativo com as configurações da origem; copia disciplinas (somente se marcado) apenas quando existirem na matriz curricular ativa da etapa no novo ano, listando as ausentes com a turma e o motivo; copia profissionais (somente se marcado) somente com vínculo ativo na data de encerramento do ano de origem, iniciando o novo vínculo na data de início do novo ano e mantendo apenas as disciplinas copiadas; não copia nenhum registro de atividade acadêmica; bloqueia turmas com etapa inativa/ausente no novo ano, nome duplicado ou já copiadas anteriormente para o destino, sempre com motivo.
5. **Resultado**: quantidade de turmas copiadas, turmas não copiadas com motivo e disciplinas não copiadas com a turma correspondente, com valores zerados explícitos; ao fechar, a listagem de turmas é atualizada.
6. **Auditoria**: registro da operação com usuário, escola, ano letivo de origem, ano letivo de destino, quantidade de turmas copiadas, opções marcadas e data/hora (mais os registros individuais de criação de cada turma). **Permissões**: botão e ação seguem a permissão de criação de turmas do perfil, validada no servidor. **Responsividade**: todo o fluxo funciona de 320 px a telas maiores, sem rolagem horizontal.

Abordagem técnica: (1) uma migration mínima (`turmas_copia.sql`) com `turmas.turma_origem_id` (auto-referência) e índice único parcial `(turma_origem_id, ano_letivo_id)` para rastrear a cópia e impedir duplicidade por origem/ano; (2) módulo neutro `src/lib/turmas-copia.ts` com tipos, constantes, textos canônicos e helpers puros; (3) três Server Actions em `src/lib/actions/turmas-copia.ts` (pré-requisitos, lista de turmas do ano encerrado, cópia), com permissão + escopo de escola + auditoria; (4) componentes em `src/components/turmas/` reutilizando `Dialog`, `ConfirmDialog`, `Select`, `Input`, `Button`, `ClickablePill`, `EmptyState`, `StatusBadge` e tokens Atlas; (5) integração mínima na página de Turmas (botão + permissão + refresh). Zero novas dependências npm, zero novos recursos de permissão, zero rotas novas, zero alterações no Censo.

## Technical Context

**Language/Version**: TypeScript 5.x + React 19.2, Next.js 16.2.4 (App Router, conforme `node_modules/next/dist/docs/`), Node.js 24.

**Primary Dependencies**: Next.js Server Actions, Supabase (`@supabase/supabase-js` via `getSupabaseAdmin()`), shadcn/ui (Radix: Dialog, AlertDialog via `ConfirmDialog`, Select, Input, Label, Button), `ClickablePill`, `EmptyState`, `StatusBadge`, `lucide-react`, Sonner. Nenhuma dependência nova.

**Storage**: PostgreSQL (Supabase). **1 migration** em `supabase-migrations/` aplicada manualmente via SQL Editor:
- `turmas_copia.sql`: coluna `turmas.turma_origem_id UUID REFERENCES turmas(id) ON DELETE SET NULL` + índice único parcial `uq_turmas_origem_ano_letivo (turma_origem_id, ano_letivo_id) WHERE turma_origem_id IS NOT NULL` + comentário. Sem novas tabelas, sem seed de permissão, sem alterações no Censo.

**Testing**: o projeto não possui suíte automatizada. Verificação por `npx tsc --noEmit`, `npx eslint` nos arquivos novos/alterados, `npx next build`, smoke dos helpers puros de `src/lib/turmas-copia.ts` (funções sem banco) e QA manual guiado por [quickstart.md](./quickstart.md) (seções 3.1–3.13 + SQL de apoio).

**Target Platform**: Web — desktop predominante 1366×768; responsivo de 320 px a telas maiores (celulares do menor ao maior), sem rolagem horizontal.

**Project Type**: Aplicação web single project (Next.js full-stack: Server Actions + client components).

**Performance Goals**:
- Verificação de pré-requisitos ao clicar no botão: ≤ 1,5 s em condições normais.
- Carregamento da lista de turmas do ano encerrado (até ~200 turmas): ≤ 2 s.
- Cópia de 20 turmas (com disciplinas e profissionais): ≤ 20 s, com estado de processamento visível e sem permitir reenvio.
- Atualização da listagem após fechar o resultado: ≤ 1,5 s.
- Leituras em lote (sem N+1): uma carga inicial por entidade + no máximo ~4 inserts por turma.

**Constraints**:
- Permissão `gestao-turmas.turmas` ação `criar` + `pessoaId` obrigatório + `validarEscolaDaPessoa(pessoaId, schoolId)` em **todas** as actions do fluxo (inclusive leituras).
- Superadmin opera em uma única escola selecionada; visão agregada "Todas as escolas" exibe alerta de orientação e não executa nada.
- Nenhuma escrita em dados do ano de origem; nenhuma cópia de matrículas, frequências, diários, notas, avaliações, quadros de aulas, planos de ensino, financeiro ou qualquer registro de atividade.
- Nenhuma nova dependência npm; nenhum novo recurso de permissão; nenhuma rota/módulo de aba novo; nenhuma alteração no Censo ou nas actions existentes de `turmas.ts`.
- Design tokens oficiais apenas (zero hex/bg-white/cinza hardcoded); dark mode por tokens; componentes shadcn oficiais; dialog fecha bloqueado durante o processamento.
- Migration pendente de aplicação manual no SQL Editor (documentada no quickstart).
- Arquivos `'use server'` exportam somente funções assíncronas (tipos/helpers puros em `src/lib/turmas-copia.ts`).

**Scale/Scope**: ~10–100 turmas por ano letivo (pico pontual ~200); ~15 disciplinas e ~10 profissionais por turma; até 6 atividades complementares; cópia em lote de todas as turmas selecionadas do ano encerrado. 1 migration, 1 módulo neutro, 3 Server Actions, 4 componentes novos (botão/orquestrador, diálogo, card de turmas e resultado), 1 página estendida; 0 novas deps.

## Constitution & Product Experience Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Constitution

| Princípio | Conformidade |
|-----------|--------------|
| I. Server Actions First | Toda lógica de leitura/escrita da cópia fica em `src/lib/actions/turmas-copia.ts` (`'use server'`): `verificarPreRequisitosCopiaTurmas`, `listarTurmasCopia`, `copiarTurmas`. Sem API Routes. Constantes/tipos/helpers puros em `src/lib/turmas-copia.ts` (neutro, sem `'use server'`). |
| II. Security First | Todas as actions exigem `pessoaId` e validam no servidor: `validarPermissaoServer(pessoaId, 'gestao-turmas.turmas', 'criar')` + `validarEscolaDaPessoa(pessoaId, schoolId)`. A UI apenas oculta o botão; a validação autoritativa é server-side. Escopo de escola/ano/turma/disciplina/profissional é revalidado; IDs adulterados são recusados sem efeitos. |
| III. Multi-Tenant by Design | Todas as consultas/escritas filtram por `school_id`; anos, turmas, etapas, matrizes, disciplinas e profissionais são validados contra a escola selecionada; Superadmin opera uma única escola por vez (visão agregada bloqueada com orientação). Nenhum hardcode de escola. |
| IV. Design Tokens over Hardcoded Styles | Somente tokens do `globals.css` (Atlas v6): `bg-card`, `bg-muted`, `bg-muted/30`, `border-border`, `text-foreground`, `text-muted-foreground`, `bg-warning/10`, `border-warning/40`, `text-warning`, `text-destructive`, `bg-primary/10`, `text-primary`. Zero hexadecimal, `bg-white`, `text-gray-*`, `border-slate-*`. |
| V. Dark Mode Compatibility | Todos os elementos novos (modal, cards, informativo, listas, resultado, alertas) usam exclusivamente tokens/variantes compatíveis com `.dark`; nenhuma cor fixa. Teste de dark mode no quickstart. |
| VI. shadcn/ui as UI Standard | Reutiliza `Dialog`, `AlertDialog` via `ConfirmDialog`, `Select`, `Input`, `Label`, `Button`, `EmptyState`, `StatusBadge` e `ClickablePill`; ícones `lucide-react`; nenhum controle nativo estilizado manualmente. |
| VII. Database Through Migrations | Uma migration versionada em `supabase-migrations/turmas_copia.sql` (coluna + índice único parcial), idempotente, com comentário; sem alteração manual de schema. |
| VIII. Auditability First | Toda cópia executada gera registro da operação (`modulo: 'Turmas'`, `entidade: 'turmas_copia'`, `acao: 'criar'`) com usuário, escola, ano de origem, ano de destino, quantidade de turmas copiadas, opções marcadas e data/hora, além do registro individual de criação de cada turma (`entidade: 'turmas'`, `acao: 'criar'`). Framework `registrarAuditoria` (best-effort) reutilizado. |
| IX. Feature-Based Architecture | Novos arquivos nos lugares padrão: `src/lib/turmas-copia.ts` (neutro), `src/lib/actions/turmas-copia.ts`, `src/components/turmas/*`, integração em `src/app/(app)/gestao-turmas/turmas/page.tsx`, migration em `supabase-migrations/`. Sem misturar features. |
| X. No New Patterns Without Approval | Nenhuma biblioteca nova, nenhum estado global novo, nenhuma API Route, nenhuma tabela nova, nenhum recurso de permissão novo. Reutiliza `usePermissoes`, `Dialog` padrão Nova Turma, `ConfirmDialog`, `ClickablePill`, `registrarAuditoria`, helpers `validarPermissaoServer`/`validarEscolaDaPessoa`. |
| XI. Design System First | Modal segue o layout de Dialog/Cadastro oficial (header `shrink-0`, body `flex-1 overflow-y-auto`, footer `shrink-0 border-t`); botão ao lado de "Nova Turma" (ação secundária, `outline`), "Copiar Turmas" como ação principal do modal; listas em cartões/linhas (sem tabelas no modal) com estados oficiais de vazio/carregamento/erro; tipografia da escala oficial (títulos de seção `text-[16px] font-semibold`, corpo `text-[15px]`, apoio `text-[13px]`, numerais `tabular-nums`). |

Nenhuma violação constitucional identificada; nenhuma exceção necessária (ver **Complexity Tracking**).

### Product Experience

| Princípio | Decisão de implementação |
|-----------|--------------------------|
| PE-101 | O fluxo tem um único objetivo: copiar turmas de um ano letivo encerrado para o ano letivo ativo; todo o modal e as etapas giram em torno dessa tarefa. |
| PE-103 | Na tela, "Nova Turma" permanece a ação principal (default) e "Copiar Turmas" é secundária (`outline`) ao lado; no modal, "Copiar Turmas" é a ação principal do rodapé e "Cancelar" a alternativa segura; na confirmação, "Confirmar" é a ação principal e "Cancelar" a saída segura. |
| PE-204 | Conteúdos agrupados em cards próprios: Identificação (origem/destino), Opções de cópia, informativo obrigatório em destaque e Turmas (lista + total); no resultado, blocos separados de resumo, turmas não copiadas e disciplinas não copiadas. |
| PE-205 | O detalhamento do resultado só aparece após a confirmação; a mensagem de erro de operação aparece sob demanda com ações de fechar/retentar; os avisos de disciplinas ausentes são listados no bloco próprio do resultado. |
| PE-401 | A cópia em lote exige confirmação explícita com a quantidade e o ano de destino (`ConfirmDialog` em variant `warning`), com "Cancelar" encerrando sem alterações; a remoção de turma da lista não é destrutiva (não altera a origem). |
| PE-402 | Todo bloqueio/falha explica o motivo: motivos de não cópia e de disciplinas não copiadas têm rótulos no domínio com a turma/disciplina afetada; erros de carregamento no card exibem "Tentar novamente"; erro da operação mostra a mensagem e permite retentar. |
| PE-403 | Ao concluir, o resultado exibe imediatamente as quantidades (copiadas/não copiadas) e as listas detalhadas; a listagem é atualizada ao fechar o resultado. |
| PE-404 | Durante `verificarPreRequisitos...` o botão demonstra verificação; durante a cópia o modal mostra estado "Copiando turmas..." com `role="status"`, bloqueia fechamento e impede duplo envio; listas em carregamento exibem skeleton. |
| PE-501 | Estados vazios orientam o próximo passo: ano encerrado sem turmas; todas as turmas removidas (com "Restaurar lista" e botão desabilitado); resultado sem turmas não copiadas / sem disciplinas não copiadas exibem mensagens próprias. O alerta de pré-requisito existente orienta a criar/encerrar/ativar anos letivos. |
| PE-601 | Toda a tarefa (alertas, modal, seleção/remoção, confirmação, resultado) é executável em qualquer dispositivo; botões empilhados no mobile e pills/lista com área de toque ≥ 44 px. |
| PE-602 | Layout de uma coluna abaixo de `sm` (grids de identificação/resumo, itens de lista, rodapé), listas em linhas/cartões com `break-words`, sem tabelas de largura mínima → nenhuma rolagem horizontal de 320 px a desktop; rolagem somente no corpo do modal com rodapé fixo. |
| PE-904 | Pills via `ClickablePill` com `aria-pressed` e ícone `Check` no estado ativo (não dependem só de cor); botão "Remover" com texto e `aria-label` incluindo o nome da turma; contador com `aria-live="polite"`; processamento com `role="status"`; erros com `role="alert"`. |
| PE-905 | Textos objetivo e de domínio em português: "Copiar Turmas", "Ano letivo encerrado", "Próximo ano letivo", "Copiar Disciplinas", "Copiar Profissionais", informativo literal, pergunta literal da confirmação, motivos legíveis para cada bloqueio/ausência na matriz, estados vazios e mensagens de erro orientadoras. |

Nenhuma decisão do plano contradiz os princípios selecionados. Não há trade-off pendente.

## Project Structure

### Documentation (this feature)

```text
specs/063-copia-turmas/
├── spec.md              # Especificação funcional
├── plan.md              # Este arquivo (/speckit.plan)
├── research.md          # Decisões técnicas (Phase 0)
├── data-model.md        # Migration, mapeamentos, tipos, validações, auditoria
├── contracts/
│   ├── actions-copia-turmas.md   # Módulo neutro + 3 Server Actions + erros + auditoria
│   └── ui-copia-turmas.md        # Botão, máquina de estados, modal, confirmação, resultado, responsividade
├── quickstart.md        # Validação end-to-end (cenários 3.1–3.13 + SQL)
├── checklists/
│   └── requirements.md  # Qualidade da spec
└── tasks.md             # Gerado por /speckit.tasks (não criado aqui)
```

### Source Code (repository root)

```text
src/
├── lib/
│   ├── turmas-copia.ts                              # NOVO (neutro): tipos, constantes, textos canônicos, helpers puros
│   └── actions/
│       └── turmas-copia.ts                          # NOVO ('use server'): 3 actions com permissão, escopo, auditoria
├── app/(app)/gestao-turmas/turmas/
│   └── page.tsx                                     # ESTENDIDO: deriva podeCopiar, botão ao lado de Nova Turma (lista e vazio), onCompleted → recarregar()
└── components/
    └── turmas/
        ├── copia-turmas-button.tsx                  # NOVO: botão, chamada de pré-requisitos, alertas, estado do fluxo
        ├── copia-turmas-dialog.tsx                  # NOVO: modal (config, processando, erro, resultado) + confirmação
        ├── copia-turmas-turmas-card.tsx             # NOVO: card Turmas (lista, total, remover/restaurar, skeleton/erro/vazio)
        └── copia-turmas-resultado.tsx               # NOVO: resumo + turmas não copiadas + disciplinas não copiadas

supabase-migrations/
└── turmas_copia.sql                                 # NOVO: turmas.turma_origem_id + índice único parcial + comentário
```

**Structure Decision**: manter o padrão feature-based já adotado: constantes/tipos/helpers puros no módulo neutro `src/lib/turmas-copia.ts` (importável por cliente e servidor, respeitando a regra de que `'use server'` só exporta funções assíncronas); actions em `src/lib/actions/turmas-copia.ts`; componentes da feature em `src/components/turmas/`; integração mínima na página existente de Turmas; migration única em `supabase-migrations/`. Não há novas rotas, módulos de aba, recursos de permissão ou alterações em `src/lib/actions/turmas.ts`.

## Complexity Tracking

Nenhuma violação constitucional. Não há exceções a justificar.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| — | — | — |

## Phase 0 — Research (resumo)

Decisões completas em [research.md](./research.md). Principais:

1. **Rastreabilidade (R-01)**: `turmas.turma_origem_id` (auto-FK `ON DELETE SET NULL`) + índice único parcial `(turma_origem_id, ano_letivo_id)`; renomear não destrava; excluir a copiada destrava; excluir a origem preserva a cópia. Erro `23505` tratado como `ja_copiada`.
2. **Server Actions (R-02)**: 3 actions em `src/lib/actions/turmas-copia.ts`; sem API Route, sem RPC; helpers/tipos/textos em `src/lib/turmas-copia.ts`.
3. **Permissão e escopo (R-03)**: `pessoaId` obrigatório + `validarPermissaoServer(..., 'gestao-turmas.turmas', 'criar')` + `validarEscolaDaPessoa`; botão gated por `pode.criar(...) && !isSetup && pessoaId`; Superadmin opera a escola selecionada; visão agregada só alerta.
4. **Anos e datas (R-04)**: encerrados e ativo ordenados por `descricao DESC` (mais recente pré-selecionado/mais recente ativo); data de encerramento = `data_termino` da origem; início do novo vínculo = `data_inicio` do destino.
5. **Etapas (R-05)**: remapeamento por `etapa_codigo` para registro da mesma escola/ano destino com `ativa = true`; qualquer etapa (principal ou multietapa) ausente/inativa bloqueia; turmas sem etapa (AEE/complementar pura) passam sem checagem; `etapas_ensino_ids` reconstruído; subetapas por nome.
6. **Configurações (R-06)**: lista explícita de colunas de configuração copiadas (inclui características Censo, horários, áreas, itinerário, atividades 1–6); `codigo_inep` e estado de fluxo (`fechada`, `data_fechamento`, `fechada_por`, `chamada_bloqueada`) não são copiados; nova turma nasce `ativo = true`; nada operacional é copiado.
7. **Bloqueios e nome (R-07)**: precedência `turma_invalida` → `ja_copiada` → `etapa_indisponivel` → `nome_duplicado` → `erro`; comparação `trim` + minúsculas `pt-BR` sem colapsar espaços internos; conjunto do destino carregado uma vez e atualizado a cada criação; ordem = ordem do card.
8. **Disciplinas (R-08)**: origem ligada a `turmas_disciplinas → academico_matriz_disciplinas`; identidade por `disciplina_id` ou `campo_experiencia_id` (via catálogo do ano); destino = itens de todas as matrizes ativas da etapa de destino no novo ano; falta de correspondência não bloqueia a turma e gera aviso (`sem_matriz_ativa` / `item_ausente_matriz`) apenas para turmas copiadas.
9. **Profissionais (R-09)**: elegível = `data_inicio <= data_termino(origem)` e (`data_encerramento` nula ou `>= data_termino`), ignorando o flag `ativo` atual; dedupe por `(person_id, vinculo_profissional_id ?? '')`; novo vínculo inicia em `data_inicio` do destino, `data_encerramento = null`, `ativo = true`; `disciplinas_ids` (IDs de itens de matriz) remapeado e restrito às disciplinas copiadas; `atividades_ids` copiadas; campos Censo do vínculo não copiados.
10. **Compensação e carga (R-10)**: pré-carga em lote (`.in` ≤ 200 IDs; `.range()` 1.000); loop sequencial por turma; em falha após o insert da turma, excluir a turma criada (cascata em filhos) e reportar `erro`; falha em uma não interrompe as demais; sem transação de lote.
11. **Auditoria (R-11)**: um registro de operação (`entidade: 'turmas_copia'`, `acao: 'criar'`, `registro_nome: 'Cópia de Turmas: ORIGEM → DESTINO'`, `dados_novos` com escola, anos, quantidade, opções e listas) + um registro individual por turma criada (`entidade: 'turmas'`, `acao: 'criar'`), ambos via `registrarAuditoria` (best-effort). Gerado inclusive com 0 turmas copiadas.
12. **UI e responsividade (R-12)**: orquestrador com máquina de estados (`ocioso → alertas → modal → confirmação → processando → resultado/erro`); `Dialog` no padrão de Nova Turma; `ConfirmDialog` para confirmação; confirmação cancelada volta ao modal sem alterações; listas em cartões/linhas sem tabelas no modal; pills `ClickablePill` com `aria-pressed` e toque ≥ 44 px; rodapé fixo no Dialog; zero hex.

## Phase 1 — Design & Contracts

Artefatos:

- [data-model.md](./data-model.md): SQL da migration, colunas copiadas/remapeadas/reiniciadas/excluídas da turma, resolução de etapas e subetapas, mapeamento das disciplinas/campos de experiência, regra de elegibilidade e remapeamento dos profissionais, tipos de resultado e motivos, regras de validação/invariantes, ordem de checagem por turma, payloads de auditoria e notas de performance.
- [contracts/actions-copia-turmas.md](./contracts/actions-copia-turmas.md): exports do módulo neutro (constantes, textos canônicos, helpers puros), validação comum, assinaturas de `verificarPreRequisitosCopiaTurmas`, `listarTurmasCopia` e `copiarTurmas`, entradas/saídas, erros de domínio, garantias e exemplo de retorno.
- [contracts/ui-copia-turmas.md](./contracts/ui-copia-turmas.md): integração do botão na página (permissão, posicionamento na lista e no estado vazio, `onCompleted`), máquina de estados do fluxo, textos canônicos, layout/responsividade/acessibilidade, estrutura dos componentes e critérios de aceite visuais.
- [quickstart.md](./quickstart.md): pré-requisitos, comandos de verificação, SQL de apoio, cenários 3.1–3.13 e matriz de rastreabilidade dos critérios de aceite.

### Ordem de implementação sugerida

1. Aplicar `supabase-migrations/turmas_copia.sql` via SQL Editor e validar com o SQL da §2.1 do quickstart.
2. Criar `src/lib/turmas-copia.ts` (constantes, tipos, `normalizarNomeTurma`, `vincularAtivoNaData`, `montarPerguntaConfirmacao`, rótulos de motivos) e checar com `tsc`.
3. Criar `src/lib/actions/turmas-copia.ts` com as 3 actions (permissão, escopo, auditoria, mapeamentos, compensação por turma, resultado tipado).
4. Criar os componentes em `src/components/turmas/`: card de turmas, resultado, diálogo do fluxo (config/confirm/processando/erro/resultado) e botão/orquestrador com alertas.
5. Integrar na página `src/app/(app)/gestao-turmas/turmas/page.tsx`: `podeCopiar`, botão ao lado de "Nova Turma" (ações da listagem e estado vazio), `onCompleted → recarregar()`.
6. Verificação: `npx tsc --noEmit`, `npx eslint` nos arquivos novos/alterados, `npx next build`, smoke dos helpers puros e QA manual do [quickstart.md](./quickstart.md) (incluindo responsividade 320–1440 px e dark mode).

## Riscos e Mitigações

| Risco | Mitigação |
|-------|-----------|
| Migration não aplicada no ambiente antes do uso → erro ao inserir `turma_origem_id` | Documentado como pré-requisito no quickstart; error de action exibido no modal com `role="alert"`; SQL de verificação da coluna/índice. |
| Nome duplicado criado por concorrência entre dois operadores ao mesmo tempo (não há constraint única de nome) | Checagem em memória com conjunto do destino + nomes criados no lote; índice único protege a cópia da mesma origem; cenário concorrente é raro e documentado como risco residual. |
| Falha no meio de uma turma deixar registro parcial | Exclusão compensatória da turma criada em qualquer erro após o insert (cascata em `turmas_disciplinas`, `turmas_profissionais`, `turmas_multietapa`); turma com falha vai para `naoCopiadas` com motivo `erro`. |
| Lote grande ultrapassar o limite de 1.000 linhas do PostgREST ou ficar lento | Leituras em lote com `.range()` em blocos de 1.000 e `.in` ≤ 200 IDs; inserções de filhos em lote por turma; loop sequencial com resultado por turma; UI com estado de processamento e sem duplo envio. |
| Duplo clique/reenvio criar turmas duplicadas | Botão/confirmar desabilitados durante a chamada; modal bloqueado em `processando`; índice único `(turma_origem_id, ano_letivo_id)` no banco → erro `23505` tratado como `ja_copiada`. |
| Retry após falha global confundir turmas já criadas | Turmas já criadas aparecem como `ja_copiada` (sem duplicar); resultado/erro explica; botão "Tentar novamente" reenvia a mesma seleção. |
| Cópia de disciplina/campo de experiência para item de matriz errado no novo ano | Mapa por identidade estável (`disciplina_id` ou `campo_experiencia_id` via catálogo do ano) nas matrizes ativas da etapa remapeada; itens ausentes não são vinculados e geram aviso com turma/motivo; quickstart 3.7 cobre. |
| Profissional inativado depois do encerramento ser copiado indevidamente (ou ativo antes ser perdido) | Critério exclusivamente por datas na data de encerramento (`data_termino` da origem), ignorando o flag `ativo` atual; quickstart 3.8 com casos A–D. |
| Coluna nova `turma_origem_id` aparecer em Censo/listagens/auditoria de edição | Coluna nullable, ignorada por exportações/validações do Censo (campos explícitos); `createTurma` não a informa (fica nula); `updateTurma` não a altera; diff de auditoria ignora valores inalterados; quickstart valida turma copiada editável/excluível e sem impacto no Censo. |
| Profissionais copiados sem campos Censo (`funcao_censo`, `situacao_funcional`, `area_censo_*`, `leciona_*`) | Decisão documentada (dados apurados no Censo do novo ano); não é regressão do Registro 20 — campos ficam nulos até preenchimento no novo ano; validar no quickstart. |
| Turmas multietapa/subetapas com mapeamentos ausentes | Etapa principal/multietapa remapeada por código; qualquer ausência/inatividade bloqueia a turma com motivo; subetapas sem correspondência são descartadas (campo auxiliar); quickstart cobre. |
| Perfil sem permissão ver o botão ou burlar a interface | Botão condicionado a `pode.criar('gestao-turmas.turmas') && !isSetup && pessoaId`; actions revalidam `validarPermissaoServer(..., 'criar')` + `validarEscolaDaPessoa` e recusam sem efeitos; quickstart 3.1/3.11. |
| Relação origem × resultado de disciplinas confusa quando a turma é bloqueada | Avisos de disciplinas não copiadas são emitidos somente para turmas efetivamente copiadas (documentado no data-model §3.5 e no contrato). |
| Layout do modal/lista/resultado estourar em 320 px | Sem tabelas no modal; listas em linhas/cartões com `flex-col sm:flex-row` e `break-words`; grids 1 coluna abaixo de `sm`; botões empilhados; QA em 320/360/390/768/1366 px e dark mode. |
| Falha de auditoria bloquear a cópia | `registrarAuditoria` é best-effort por design (captura e loga falha); a operação continua. |
| Esquecer dependência de estado/refresh da listagem | `onCompleted` chama `recarregar()` do `useListagem` ao fechar o resultado; lista do ano ativo reflete as novas turmas. |

## Post-Design Constitution Re-check

- **Server Actions First**: 3 actions assíncronas em `src/lib/actions/turmas-copia.ts`; nenhuma API Route; helpers puros em módulo neutro. ✔
- **Security First**: `pessoaId` obrigatório, permissão `criar` e `validarEscolaDaPessoa` em todas as actions; validações de origem/destino/turma/etapa/matriz/profissional no servidor; botão apenas visual. ✔
- **Multi-Tenant**: todas as consultas/escritas filtram `school_id`; Superadmin em escola única; visão agregada sem ação. ✔
- **Design Tokens / Dark Mode / shadcn**: somente tokens oficiais, componentes shadcn oficiais, zero cores hardcoded; dark mode coberto. ✔
- **Migrations**: 1 migration idempotente com coluna + índice único parcial; sem novos recursos de permissão; sem alteração no Censo. ✔
- **Auditoria**: registro da operação + registros individuais das turmas via `registrarAuditoria`; documento de payload no data-model §5. ✔
- **Complexidade / padrões**: nenhuma nova dependência, nenhuma tabela nova, nenhuma rota/módulo novo, nenhum padrão novo; reutiliza `usePermissoes`, `Dialog`, `ConfirmDialog`, `ClickablePill`, `EmptyState`, `StatusBadge`, `registrarAuditoria`. ✔
- **Gate aprovado** (pré e pós-design).
