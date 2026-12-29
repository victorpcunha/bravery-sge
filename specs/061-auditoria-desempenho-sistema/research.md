# Research: Auditoria de Desempenho e Requisições

**Feature**: `061-auditoria-desempenho-sistema`
**Date**: 2026-12-29
**Input**: [spec.md](./spec.md)

## 1. Medição objetiva reproduzível via Chrome DevTools Protocol (CDP)

**Decision**: Criar um harness em Node (`scripts/audit-desempenho.mjs`) usando apenas APIs nativas (`fetch`, `WebSocket`) para controlar Chrome/Edge headless com `--remote-debugging-port=9222` contra o build local de produção (`npx next build` + `npx next start -p 3001`). O script:
- captura eventos `Network.requestWillBeSent`, `Network.responseReceived`, `Network.loadingFinished`, `Runtime.exceptionThrown` e `Runtime.consoleAPICalled`;
- identifica Server Actions por `POST` same-origin com header `Next-Action`/`next-action`, mapeando o hash para o nome exportado via `.next/server/server-reference-manifest.json`;
- mede tempo até conteúdo útil e de estabilização por polling de DOM (marcadores/ausência de `aria-busy`/skeleton), além de tempo/duração/status de cada requisição;
- executa o mesmo roteiro no baseline e depois (3 rodadas, mediana), gera JSON e screenshots em 1366×900 e 360×800, e registra classificação de requisições (dados vs sessão vs background vs assets).

**Rationale**: já foi usado com sucesso nas specs 059/060 para diagnosticar o Painel do Aluno (ex.: 7 ações seriais ≈4,1 s → 2 requisições ≈0,5–0,7 s; Desempenho 11 → 1 ação ≈0,6 s; Financeiro 0 reqs; revisita de abas 0 reqs). É reproduzível, não exige instalar dependências e mede exatamente o que o usuário vê no DevTools (Network) e na tela.

**Alternatives considered**:
- *DevTools manual*: não reproduzível, difícil comparar 80 rotas/abas; descartado.
- *Playwright/Puppeteer*: exigiria nova dependência npm (contra restrição do projeto) e setup adicional; descartado.
- *React Profiler / instrumentação na app*: mede renderização no cliente, mas não mostra a serialização de Server Actions nem tempo de rede/Supabase; complementar, não principal.
- *Logs do Supabase/PostgREST*: não refletem interação do usuário, cache/abas e tempo até conteúdo útil; insuficiente.

## 2. Ações agregadas por contexto com consultas paralelas no servidor

**Decision**: Para cada tela/aba que hoje dispara múltiplas leituras, criar/ajustar uma Server Action agregada que valida sessão/permissão/escopo uma única vez (`validarPermissaoEstrita` / `obterPermissoesAtor` / `validarPermissoesComEscola` + `validarEscolaDaPessoa` conforme o caso), executa as consultas independentes em `Promise.all` no servidor e devolve um único DTO; os cards passam a ser presentacionais (recebem `dados`/`loading`/`erro`/`onRetry`). Reutilizar helpers de negócio existentes, sem duplicar regra de cálculo.

**Rationale**: o Next serializa Server Actions disparadas no cliente; cada card buscando em `useEffect` próprio gera cascata N×latência de rede. O padrão já foi validado na spec 059 no Painel do Aluno (`getPainelAlunoOverview`, `getDesempenhoPainel`, `getHistoricoPainelDados`) com ganhos de 3–10×. Também existe `validarPermissao` via RPC `sessao_interna_contexto` e helpers `obterPermissoesAtor`/`validarPermissoesComEscola` (spec 059) que reduzem validações em sequência.

**Alternatives considered**:
- *Client `Promise.all` em várias actions*: o navegador pode paralelizar HTTP, mas o Next ainda serializa Server Actions na fila do cliente; não resolve a raiz e dificulta consistência de validação; descartado.
- *Uma RPC SQL gigante por tela*: mais performático em alguns casos, porém acopla regra de negócio ao banco e aumenta complexidade; deixado apenas para gargalos comprovados (Fase 4b).
- *GraphQL/BFF*: nova arquitetura/paradigma, proibido pela Constituição sem aprovação; descartado.

## 3. Política de reutilização de estado e revalidação ao trocar/retornar de aba

**Decision**: 
- Manter o keep-alive do `TabWorkspace` (panes montados) e o padrão de abas internas visitadas (`PainelTabs` lazy `visitedTabs`).
- Alterar `useListagem` para **não revalidar automaticamente dados ao reativar a aba** (`revalidarNaAba` deixa de ser padrão `true`; passa a ser opcional e justificado por tela). A atualização de dados ocorre por:
  1. troca de chave/contexto (escola, ano, turma, aluno, filtros, permissões);
  2. invalidação explícita após mutações (salvar/editar/excluir/lote) nos blocos afetados;
  3. ação explícita do usuário ("Atualizar"/"Tentar novamente").
- Revisar usos diretos de `useTabActive` (Faturamento, Usuários, Perfis, Ocorrências) para não recarregar dados na reativação; efeitos colaterais de background (ex.: disparo da fila Asaas em `/api/asaas/fila`) permanecem permitidos, não bloqueiam a tela e são classificados à parte na medição.
- Chave de cache/estado sempre inclui contexto multi-tenant/perfil: `schoolId + anoLetivoId + turmaId + alunoId/matriculaId + período + filtros + perfil`.

**Rationale**: a spec (FR-005, SC-005) exige que retornar a aba já visitada não refaça busca em ≥90% dos fluxos; o usuário relatou percepção de "recarregamento" ao alternar abas. O `useListagem` atual tem `revalidarNaAba = true` por padrão (`src/hooks/use-listagem.ts:81–85`) e várias telas chamam `useTabActive` para re-executar; isso contradiz a meta de não refazer dados.

**Trade-off / risco**: dados alterados por outro usuário podem ficar obsoletos enquanto a aba permanece aberta. Mitigação: invalidação pós-mutação no próprio contexto, botão "Atualizar" visível nas listagens e revalidação explícita onde o negócio exigir; se alguma tela crítica precisar de sincronização periódica, documentar exceção e medi-la (não pode ser polling oculto).

**Alternatives considered**:
- *Manter revalidação silenciosa na aba*: gera requisições que o usuário percebe como recarregamento e contraria SC-005; descartado.
- *SWR/React Query*: nova biblioteca de estado/dados (Constituição X); desnecessária diante de hooks existentes; descartado.
- *Sempre remontar abas*: perde filtros/rolagem e refaz todas as cargas; pior; descartado.

## 4. Guarda de corrida, debounce e preservação de dados anteriores

**Decision**: usar `requestSeq`/`chaveCarregadaRef` (padrão `useListagem`) em toda carga dependente de filtros/seleção; descartar respostas antigas; debounce de 300–400 ms em campos de busca (padrão `SearchInput`/telas já corrigidas na spec 050); resetar página ao trocar filtro; manter dados anteriores durante refresh (`refreshing` discreto/skeleton só na primeira carga). Em ações de escrita, bloquear duplo envio enquanto `pending` e preservar formulário em erro.

**Rationale**: evita oscilação visual, resultados fora de ordem e cliques repetidos; padrões já validados em specs 050/059/060 e sem dependências extras.

**Alternatives considered**:
- *AbortController em Server Actions*: não cancela de forma confiável no servidor e adiciona complexidade; descartado como mecanismo principal.
- *Debounce sem guarda de sequência*: respostas antigas ainda sobrescrevem; insuficiente.

## 5. Carregamento sob demanda e keep-alive de modais/expansões/abas

**Decision**: modais/drawers/expansões só buscam dados ao abrir e reutilizam cache enquanto a chave do contexto não muda; fechar/reabrir sem mudança não repete; abas só montam na primeira visita e permanecem montadas depois; nunca pré-carregar modais fechados.

**Rationale**: PE-205 e FR-008/SC-005; evita requisições que o usuário não pediu e melhora percepção de velocidade. O `TabWorkspace` já implementa keep-alive; falta aplicar consistência nos componentes internos e modais que fazem fetch ao montar.

**Alternatives considered**:
- *Prefetch no hover*: gera requisições desnecessárias e pode disputar rede com a tela; descartado (salvo exceção medida).
- *Montar todas as abas ao abrir a página*: antecipa consultas e piora o tempo da primeira tela; descartado.

## 6. Consolidação das validações de sessão/permissão/escopo

**Decision**: manter validação server-side obrigatória, porém uma vez por ação agregada usando os helpers existentes: `validarPermissaoEstrita` / `validarPermissoesComEscola` / `obterPermissoesAtor` (em `src/lib/actions/perfis.ts`), `validarEscolaDaPessoa`/`validarEscolaDaTurma`, e o RPC `sessao_interna_contexto` via `montarContextoPorSessao`. Nunca confiar em permissões do cliente; flags de UI servem apenas para esconder/desabilitar.

**Rationale**: a spec 058/059 já centralizou sessão/permissões no RPC de contexto; ações agregadas evitam repetir 4–5 consultas por card sem perder a autoridade do servidor. Preserva Constituição II (Security First) e III (Multi-Tenant).

**Alternatives considered**:
- *Validação só no cliente*: proibida pela Constituição.
- *Manter validação por card dentro da action agregada*: desperdiça consultas; consolidar no início da ação é suficiente e seguro.

## 7. Paginação, payload e consultas enxutas; banco somente com evidência

**Decision**: padronizar `select` explícito de colunas (evitar `select('*')`), filtros/ordenação/paginação no servidor (`range`, `count`), cargas em blocos para listas grandes/Rendimento/Acompanhamento/Relatórios (padrão já usado em specs 052/054/060, respeitando limite de 1.000 linhas do PostgREST), e reutilizar consultas em lote com `IN` em chunks. Só criar índices/RPCs em migration aditiva se a Fase 4 comprovar gargalo (tempo de consulta/plano) com evidência antes/depois.

**Rationale**: reduz payload/latência sem alterar schema nem risco de migração desnecessária; mantém integridade dos dados (Constituição VII).

**Alternatives considered**:
- *Criar views/RPCs para todas as telas*: alto custo/risco e acoplamento; descartado como ponto de partida.
- *Carregar tudo e filtrar no cliente*: mais tráfego e processamento no navegador; descartado.

## 8. Priorização por baseline e fases incrementais

**Decision**: a ordem de correção segue o baseline medido, com fases: (0) baseline/inventário → (1) padrões compartilhados → (2) telas P1 internas → (3) Portal do Responsável → (4) módulos P2/cadastros → (5) escritas/feedback → (6) re-medição final/relatório. A varredura estática inicial serve só como lista de candidatos a conferir, não como diagnóstico fechado.

Candidatos observados por contagem de `useEffect`/importações de actions (a confirmar por medição):
- `src/components/censo/escola-form.tsx` (18 `useEffect`);
- `src/components/diario-classe/frequencia-por-aula.tsx` (10) e `frequencia-por-dia.tsx` (8);
- `src/components/documentos/relatorios/filtros-card.tsx` (8) e `documento-gerador.tsx` (7);
- `src/components/faturamento/visao-geral-client.tsx` (8), `cobrancas-client.tsx` (7), `configuracao-client.tsx`, `geracao-wizard.tsx`, `plano-dialog.tsx`;
- `src/app/(app)/comunicados/page.tsx` (8), `src/app/(app)/gestao-usuarios/usuarios/page.tsx` (8), `PessoaForm.tsx` (6);
- `src/app/(app)/gestao-pedagogica/plano-ensino/turma/[turmaId]/page.tsx` (7);
- `src/components/rendimento/rendimento-page-client.tsx` (5), `src/app/(app)/gestao-academica/matriculas/cadastro/content.tsx` (5), `src/app/(app)/gestao-turmas/quadro-aulas/cadastro/page.tsx` (5), `src/app/(app)/gestao-pedagogica/diario-classe/page.tsx` (5), `src/app/(app)/gestao-usuarios/perfis/page.tsx` (5), `src/app/(app)/gestao-academica/estrutura-academica/MatrizForm.tsx` (5), `src/app/(app)/ocorrencias/page.tsx` (5), `src/app/(app)/gestao-pedagogica/plano-ensino/page.tsx` (5), `conselho-classe-filtros.tsx` (5), `portal-provider.tsx` (6), Dashboard (`src/app/(app)/(auth)/page.tsx`, 4).

**Rationale**: FR-019 e escopo grande (~80 rotas); fases permitem validar ganho e evitar regressões generalizadas.

**Alternatives considered**:
- *Big-bang em todas as telas*: risco alto de regressão e difícil isolar causa; descartado.
- *Só candidatos estáticos*: pode deixar telas sem muitos `useEffect`, mas com ação lenta/duplicada em handlers, sem cobertura; baseline é obrigatório.

## 9. Métricas, classificação de requisições e critérios de aceite

**Decision** (detalhado em [contracts/auditoria-medicao.md](./contracts/auditoria-medicao.md)):
- **Requisição de dados**: `POST` same-origin de Server Action (`Next-Action`), mapeada pelo manifest; conta para nº de solicitações/duplicatas.
- **Sessão**: `verificarSessaoInterna` (5 s) e `renovarPresencaInterna` (25 s) — não contam como dados; devem continuar funcionando.
- **Background**: chamadas de fila/cron/webhooks internos (ex.: `/api/asaas/fila`) — não contam como dados, mas não podem bloquear a UI.
- **Assets/navegação**: GETs de scripts/estilos/imagens/HTML — fora da contagem de dados.
- **Duplicidade**: mesma ação com mesmo contexto chamada mais de uma vez no mesmo cenário/interação sem mudança de contexto/ação do usuário.
- **Métricas por cenário**: nº de requisições de dados, duplicadas, tempo até primeiro conteúdo útil, tempo de estabilização, erros, ociosidade. 3 rodadas, mediana; baseline e depois no mesmo ambiente.
- **Gates**: SC-001..SC-011 da spec; fase só fecha com `tsc`/eslint/build verdes + QA do quickstart e sem regressão funcional.

**Rationale**: métricas claras e comparáveis evitam "sensação" de melhoria e permitem cobrir 100% do inventário.

## 10. Perfis, dados de teste e segurança

**Decision**: medir com o superadmin de teste já fornecido (`admin@escola.com`, escola de exemplo) para o sistema interno; para o Portal do Responsável, usar/obter um acesso de responsável vinculado ao aluno de teste (ou registrar bloqueio e validar por código/QA se não houver acesso). Nunca salvar credenciais em artefatos; usar variáveis de ambiente/argumentos do harness. Tratar o diálogo "Sessão já ativa" quando aplicável e encerrar Chrome/servidor ao final.

**Rationale**: o Portal tem autenticação/sessão próprias e módulos visíveis por escola; sem um responsável real não é possível medir com fidelidade. O sistema interno é coberto pelo superadmin (que enxerga todas as telas) + checagem estática de permissões por perfil.

**Alternatives considered**:
- *Bypass de autenticação para testar Portal*: proibido (Security First).
- *Só admin*: deixaria lacuna no Portal; mitigado solicitando acesso ou registrando limitação.

## 11. Estratégia de verificação sem suíte automatizada

**Decision**: `npx tsc --noEmit`, `npx eslint` nos arquivos novos/alterados, `npx next build`, execução do harness baseline/depois, QA manual do [quickstart.md](./quickstart.md) (A–H), checagem de responsividade 360×800/1366×900 e dark mode nas telas-chave, atualização do `AGENTS.md` com resumo e pendências ambientais.

**Rationale**: segue a convenção do projeto (sem framework de testes) e cobre regressão funcional, tipagem, lint, build, rede/tempo e layout.

**Alternatives considered**:
- *Introduzir Vitest/Playwright*: nova dependência/estrutura não aprovada; fora do escopo da spec.

## 12. Dependências externas e sessão única

**Decision**: heartbeats de sessão da spec 058 permanecem inalterados e são excluídos da contagem de dados; chamadas externas (Asaas/BrasilAPI) não fazem parte do alvo de latência, mas devem ser isoladas (não bloquear abertura/carregamento de telas) e classificadas à parte. Nenhuma alteração em `sessao-interna.ts`/`SessaoInternaMonitor` além de eventual ajuste de classificação na medição.

**Rationale**: spec assume essa separação; remover heartbeats quebraria controle de sessão única; integrações externas são lentas por natureza e não devem ditar o carregamento da UI.
