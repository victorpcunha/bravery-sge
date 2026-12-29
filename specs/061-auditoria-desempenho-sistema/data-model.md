# Data Model: Auditoria de Desempenho e Requisições

**Feature**: `061-auditoria-desempenho-sistema`
**Date**: 2026-12-29

## Visão geral

Esta feature **não cria tabelas nem altera dados de negócio**. O modelo abaixo descreve os artefatos de auditoria/medição usados para inventariar telas, registrar medições antes/depois, rastrear achados e comprovar os critérios de sucesso.

Persistência dos artefatos: arquivos JSON/Markdown no diretório da feature (`specs/061-auditoria-desempenho-sistema/auditoria/`), gerados pelo harness `scripts/audit-desempenho.mjs` e pelo relatório final. Nenhuma tabela nova no banco. Se a Fase 4 comprovar gargalo de banco, índices/RPCs aditivos podem ser adicionados via migration em `supabase-migrations/`, sem modificar dados existentes.

## Entidades

### 1. UnidadeAuditoria (tela/fluxo)

Representa uma unidade navegável do sistema a ser auditada: página, aba interna, drawer, diálogo, modal ou expansão relevante.

| Campo | Tipo | Obrigatório | Descrição / regra |
|---|---|---|---|
| `id` | string (slug estável) | sim | Ex.: `painel-aluno.desempenho`, `faturamento.cobrancas`, `portal.financeiro`. Único no inventário. |
| `modulo` | string | sim | Módulo/menu de origem (ex.: Gestão de Usuários, Faturamento, Portal do Responsável). |
| `rota` | string | sim | Caminho da aplicação (ex.: `/gestao-usuarios/painel-aluno`, `/portal/[slug]/aluno/financeiro`). |
| `tipo` | enum | sim | `pagina` \| `aba` \| `drawer` \| `dialogo` \| `modal` \| `expansao`. |
| `perfis` | array de enum | sim | `superadmin` \| `escola` \| `responsavel_portal`. |
| `contexto_necessario` | objeto | sim | Ex.: `{ schoolId, anoLetivoId?, turmaId?, alunoId?, matriculaId?, periodo? }` (campos aplicáveis). |
| `permissoes` | array de string | não | Recursos/permissões exigidos (ex.: `faturamento.cobrancas`). |
| `interacoes` | array de string | sim | Ações obrigatórias do cenário (abrir, trocar aba, voltar aba, filtrar, paginar, abrir modal, salvar…). |
| `prioridade` | enum | sim | `P1` (uso diário/crítico), `P2` (gestão/cadastros), `P3` (auxiliar). |
| `status` | enum | sim | `pendente` \| `medido` \| `priorizado` \| `corrigido` \| `validado`. |

**Regras de validação**
- Todo `page.tsx` de `src/app` deve estar coberto por pelo menos uma `UnidadeAuditoria` (rota), exceto rotas de login/design-system-demo quando não fizerem parte do fluxo de negócio; rotas do Portal e sistema interno incluídas.
- Toda `aba`/modal/expansão listada como interação obrigatória deve possuir entrada correspondente no inventário.
- `contexto_necessario` deve conter `schoolId` para qualquer tela multi-tenant; `alunoId`/`turmaId`/`periodo` quando aplicável.

### 2. CenarioMedicao

Roteiro repetível para medir uma `UnidadeAuditoria`.

| Campo | Tipo | Obrigatório | Descrição / regra |
|---|---|---|---|
| `id` | string | sim | Ex.: `baseline.painel-aluno.selecionar-abrir`. |
| `unidade_id` | referência `UnidadeAuditoria.id` | sim | Unidade medida. |
| `perfil` | enum | sim | Perfil usado na execução. |
| `acao` | string | sim | Ação do usuário (ex.: "abrir tela", "trocar para aba Desempenho", "voltar para Visão Geral", "pesquisar aluno", "abrir modal Ver disciplinas", "salvar"). |
| `pre_condicao` | string | sim | Estado inicial necessário (ex.: aluno selecionado, aba já visitada). |
| `passos` | array de string | sim | Passos executados pelo harness (visíveis no relatório). |
| `resultado_esperado` | string | sim | Conteúdo/estado observável ao final. |
| `viewport` | string | sim | `1366x900` (principal) ou `360x800` (responsividade). |
| `obrigatorio` | boolean | sim | Se entra nos gates da fase. |

### 3. Medicao

Resultado de uma execução de `CenarioMedicao` em uma fase.

| Campo | Tipo | Obrigatório | Descrição / regra |
|---|---|---|---|
| `id` | string | sim | Identificador único da medição. |
| `cenario_id` | referência `CenarioMedicao.id` | sim | Cenário medido. |
| `fase` | enum | sim | `baseline` \| `depois`. |
| `rodada` | número inteiro (1..3) | sim | 3 rodadas por cenário; comparação usa mediana. |
| `timestamp` | ISO 8601 | sim | Momento da execução. |
| `ambiente` | objeto | sim | `base_url`, `viewport`, `navegador`, `commit` (hash git/versão local). |
| `solicitacoes_dados` | array de `SolicitacaoDados` | sim | Ver abaixo; pode ser vazio. |
| `heartbeats_sessao` | array de `SolicitacaoClassificada` | sim | `verificarSessaoInterna`, `renovarPresencaInterna` (não contam como dados). |
| `tarefas_fundo` | array de `SolicitacaoClassificada` | sim | Ex.: fila Asaas/cron; não contam como dados, mas não podem bloquear a tela. |
| `tempo_primeiro_conteudo_ms` | número \| null | sim | Do início da ação/navegação até o bloco primário exibir conteúdo útil (sem skeleton/`aria-busy`). `null` em cenários sem carregamento (ex.: modal fechado). |
| `tempo_estabilizacao_ms` | número \| null | sim | Até última resposta de dados do cenário e DOM estável (sem `aria-busy` nos blocos esperados). |
| `erros_console` | array de string | sim | Erros/exceções capturados no cenário. |
| `screenshot` | string \| null | não | Caminho do PNG gerado pelo harness. |
| `observacoes` | string | não | Anotações do executor. |

**`SolicitacaoDados`**: `{ ordem, acao, nome_exportado, inicio_ms, duracao_ms, status, duplicada, origem }`, onde `acao` é o nome da Server Action mapeado do manifest, `duplicada` é `true` quando a mesma ação + mesmo contexto ocorre mais de uma vez no cenário sem ação do usuário/mudança de contexto entre elas, e `origem` é `client_react` (esperado) ou `outro` (investigar).

**`SolicitacaoClassificada`**: `{ nome, url, inicio_ms, duracao_ms, status, categoria }`, com `categoria` em `sessao` \| `background`.

**Classificação das requisições**
- **Dados**: `POST` same-origin cujo header `Next-Action`/`next-action` existe e cujo nome exportado não está nas listas de sessão/background.
- **Sessão**: `verificarSessaoInterna`, `renovarPresencaInterna` e chamadas equivalentes de `sessao-interna`/`sessao-portal` de controle de presença.
- **Background**: rotas `/api/asaas/fila`, `/api/cron/asaas`, webhooks e afins.
- **Assets/navegação**: GETs de HTML, chunks JS/CSS, fontes, imagens, ícones — fora da contagem de dados.

**Derivados por cenário**: `total_requisicoes_dados`, `total_duplicadas`, `mediana_tempo_primeiro_conteudo_ms`, `mediana_tempo_estabilizacao_ms` (calculados em relatório, não necessariamente gravados no JSON bruto).

### 4. Achado

Problema de desempenho/requisição identificado e sua priorização.

| Campo | Tipo | Obrigatório | Descrição / regra |
|---|---|---|---|
| `id` | string | sim | Ex.: `ACH-001`. |
| `unidade_id` | referência `UnidadeAuditoria.id` | sim | Unidade onde ocorre. |
| `padrao` | enum | sim | `acao_por_card` \| `cascata_sequencial` \| `duplicidade_mesmo_contexto` \| `refetch_ao_retornar` \| `revalidacao_aba_automatica` \| `modal_precarregado` \| `validacao_repetida` \| `race_condition` \| `polling_ocioso` \| `payload_excessivo` \| `consulta_sem_limite` \| `outro`. |
| `evidencia` | string | sim | Referência à(s) medição(ões)/arquivos/linhas que comprovam. |
| `impacto` | string | sim | Tempo/requisições percebidos (com números do baseline). |
| `causa` | string | sim | Causa técnica resumida (sem virar implementação). |
| `prioridade` | enum | sim | `P1` \| `P2` \| `P3`. |
| `estrategia_id` | referência `EstrategiaOtimizacao.id` | não | Estratégia que resolve o achado. |
| `status` | enum | sim | `aberto` \| `em_correcao` \| `corrigido` \| `validado` \| `descartado`. |

**Regras**
- Todo achado deve ter evidência de baseline (medição/screenshot/linha) antes de ser priorizado.
- Não registrar como achado o que for heartbeat de sessão/background esperado (a menos que esteja bloqueando a UI ou gerando dados indevidos).
- Achados sem impacto mensurável podem ser `P3` ou descartados com justificativa.

### 5. EstrategiaOtimizacao

Tipo de correção aplicada a um ou mais achados.

| Campo | Tipo | Obrigatório | Descrição / regra |
|---|---|---|---|
| `id` | string | sim | Ex.: `EST-001`. |
| `tipo` | enum | sim | `agregar_acao` \| `paralelizar_servidor` \| `consolidar_validacao` \| `keep_alive_estado` \| `carregar_sob_demanda` \| `guarda_corrida_debounce` \| `paginacao_limite` \| `invalidacao_pos_escrita` \| `indice_rpc` \| `outro`. |
| `descricao` | string | sim | O que muda no comportamento/carga de dados. |
| `arquivos_afetados` | array de string | sim | Caminhos relativos dos arquivos alterados. |
| `riscos` | string | sim | Regressão de negócio/estado/segurança e mitigação. |
| `validacao` | string | sim | Como foi verificado (medição, QA, testes existentes). |
| `status` | enum | sim | `proposta` \| `implementada` \| `validada` \| `revertida`. |

### 6. RelatorioAntesDepois (por unidade/cenário)

Consolidação para o relatório final e gates.

| Campo | Tipo | Obrigatório | Descrição / regra |
|---|---|---|---|
| `unidade_id` | referência `UnidadeAuditoria.id` | sim | Unidade/cenário. |
| `baseline` | objeto | sim | `{ requisicoes_dados, duplicadas, tempo_primeiro_conteudo_ms, tempo_estabilizacao_ms, erros }` (medianas). |
| `depois` | objeto | sim | Mesmas chaves após correção. |
| `delta` | objeto | sim | Variação absoluta/percentual. |
| `criterios` | array de string | sim | SCs aplicáveis (SC-002..SC-010). |
| `aprovado` | boolean | sim | `true` somente se todos os critérios aplicáveis passarem. |
| `observacoes` | string | não | Limitações/exceções justificadas. |

## Regras transversais

1. **Contexto/cache**: chave de estado/carga = `schoolId + anoLetivoId + turmaId + alunoId/matriculaId + periodo + filtros + perfil`. Troca de qualquer campo invalida dados do contexto anterior.
2. **Sem credenciais em artefatos**: JSON/Markdown de auditoria nunca contêm senha/token/cookie.
3. **Sem novas tabelas**: o banco de negócio não é alterado por esta feature; migrations apenas aditivas (índices/RPCs) se comprovado gargalo, com grants/RLS no padrão do projeto.
4. **Ciclo de vida**: `UnidadeAuditoria` e `Achado` evoluem `pendente/aberto → medido → priorizado → corrigido → validado`; `EstrategiaOtimizacao` `proposta → implementada → validada`; `RelatorioAntesDepois` aprovado apenas com baseline e depois comparáveis (mesmo ambiente/mediana de 3 rodadas).
5. **Cobertura**: 100% das rotas/abas/modais inventariados (SC-001) e 100% das duplicidades do baseline eliminadas (SC-002); qualquer exceção deve constar no relatório com justificativa e impacto medido.
