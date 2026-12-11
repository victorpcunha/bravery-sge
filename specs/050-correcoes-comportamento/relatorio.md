# Relatório — Correções de Comportamento (spec 050)

**Data**: 2026-12-10
**Ambiente**: `http://localhost:3000` (dev server em execução; reiniciado ao final após o `next build`, pois o build compartilha `.next`)
**Escopo**: lançamentos, sessão/acesso e listagens
**Plano**: `specs/050-correcoes-comportamento/plan.md`

> **Status da validação ao vivo**: as correções de código, a análise estática (`tsc`, `build`, `eslint`) e o smoke HTTP foram executados. Os cenários manuais com navegador autenticado (throttling, aba anônima, matriz de URL por perfil) **não foram executados nesta sessão** por ausência de credenciais/perfis de teste. Eles estão marcados como **[PENDENTE]** e o roteiro está em `quickstart.md`.

---

## 1. Resumo executivo

Os três sintomas tinham a mesma natureza: estado intermediário incorreto exibido e corrigido depois. As correções atacam a origem — ordem de escrita, verificação de sessão e resolução de filtros antes da primeira carga — sem esconder o comportamento com ajustes visuais.

- **Lançamentos**: rascunho local + fila single-flight por célula + geração de requisição. Resposta antiga não altera mais a tela; o último valor confirmado vence.
- **Sessão**: o shell interno deixou de ser montado sem sessão; a sidebar só renderiza após as permissões resolverem (esqueleto antes disso) e rotas passaram a ter guarda central derivada do mesmo manifesto do menu.
- **Listagens**: hook único com carga por chave, `hasLoadedOnce`, atualização em segundo plano, descarte de respostas fora de ordem e busca com debounce real.

---

## 2. Método

1. Leitura do fluxo real (componentes, hooks, server actions e layout) para rastrear cada sintoma até a origem.
2. Reprodução estática documentada por rastro de execução (abaixo), já que o ambiente autenticado não estava disponível.
3. Correção na origem, reutilizando componentes e padrões oficiais.
4. Verificação: `npx tsc --noEmit`, `npx next build`, `npx eslint` nos arquivos alterados e smoke HTTP em `/` e `/login`.

### 2.1 Perfis de teste previstos

| Perfil | Uso |
|---|---|
| Superadmin | Confirma acesso total e troca de escola |
| Perfil com permissão parcial | Confirma menu reduzido e rotas permitidas |
| Perfil **com vínculo** e sem o recurso do módulo | Confirma bloqueio de URL (não usar usuário sem perfil — ver §6) |

---

## 3. Problema 1 — Nota que voltava ao valor anterior

### 3.1 Reprodução (rastro de execução)

Cenário: digitar `4`, apagar, digitar `5`, com o salvamento demorando mais que o debounce.

1. `4` → `handleNotaChange` atualiza `notas` e agenda o salvamento em 800 ms.
2. O salvamento de `4` inicia; o `feedback` passa a "Salvando…".
3. O usuário apaga (`null`) e digita `5`; `notas` local passa por `null` e `5`.
4. A resposta do salvamento de `4` chega e executa `setNotas` com o `valor` capturado no closure (**4**), sobrescrevendo o que estava na tela.
5. O próximo debounce grava `5`, e só então o campo mostra `5`.

**Segunda causa**: `carregar()` dependia de `pessoaId`. Como `usePermissoes` resolve depois do primeiro render, a tela recarregava a grade do servidor e descartava edição em andamento.

### 3.2 Causa raiz

- `src/components/diario-classe/avaliacoes-numericas.tsx` (antes da correção, linhas 404–452): o callback do `setTimeout` aplicava `valor` do closure em `setNotas`, sem verificar se houve edição posterior.
- Mesmo padrão em `agendarSalvarRec` (linhas 556–615) e nos inputs de recuperação.
- `carregar` (linhas 334–390): `pessoaId` nas dependências + `setNotas(notasData)` + `setLoading(true)`.
- `avaliacao-indicadores.tsx` (linhas 220–325): escrita não otimista e payload de linha inteira (`nivel_id` + `observacao`), permitindo que um campo sobrescrevesse o outro.
- `frequencia-por-dia.tsx` (116–142) e `frequencia-por-aula.tsx` (119–156): estado só após o `await`, sem descarte de resposta antiga.
- `conselho-classe-linha-disciplina.tsx` (25–45): `pendingRef` guardava apenas um campo, perdendo nota ou parecer digitados em sequência.

### 3.3 Correção aplicada

| Arquivo | Mudança |
|---|---|
| `src/lib/salvamento-fila.ts` (novo) | Fila por chave: 1 escrita em voo, coalescência, geração, `flush`, `cancelar` |
| `src/hooks/use-campo-persistido.ts` (novo) | Rascunho local; grava **somente** na confirmação (blur/Enter/troca de contexto); sem auto-save; suprime gravação sem alteração; descarta resposta antiga; retry; flush global |
| `src/components/diario-classe/campo-persistido.tsx` (novo) | Wrapper render-prop para uma instância de hook por célula |
| `avaliacoes-numericas.tsx` | Nota e recuperações migradas para o primitivo; chave de dados `turma\|disciplina\|período`; `salvarDataAvaliacao` evita clobber do valor ao mudar a data; limpar notas faz flush antes |
| `src/lib/actions/avaliacoes-numericas.ts` | Nova action `salvarDataAvaliacao` (atualiza apenas a data) |
| `avaliacao-indicadores.tsx` | Chips otimistas e observação via primitivo |
| `src/lib/actions/avaliacoes-indicadores.ts` | Atualização parcial: campo indefinido não é alterado |
| `frequencia-por-dia.tsx` / `frequencia-por-aula.tsx` | Seleção otimista + fila por célula + rollback só da célula; lote aguarda pendências |
| `conselho-classe-linha-disciplina.tsx` | Nota e parecer com pendências independentes, controlados e com flush |
| `parecer-descritivo.tsx` | Verificado: editor com `key` por aluno/período/disciplina; salvar compara com o texto atual e não envia quando não houve alteração |

### 3.3.1 Regra de confirmação (refinamento após teste do usuário)

| Situação | Comportamento |
|---|---|
| Digitar sem sair do campo | **Nenhuma requisição**; indicador permanece neutro (sem "Salvando…") |
| Sair do campo com valor diferente | **Uma** gravação |
| Sair do campo sem alterar | **Nenhuma** requisição (compara com o último valor salvo/carregado, incluindo normalização numérica) |
| Enter | Mesma confirmação do blur |
| Trocar disciplina/período/aluno com rascunho pendente | Gravação única no contexto original antes de trocar |
| Falha | Rascunho preservado, estado "Não salvo", retry |
| Resposta antiga | Descartada pela geração; nunca substitui edição em andamento |
| Clique em chip (nível/conceito) | O clique é a confirmação: uma gravação |
| Frequência (dia/aula) | Clique em status diferente grava; repetir o mesmo status não envia |
| Parecer descritivo | Botão Salvar compara com o texto atual; sem alteração, não envia |

**Implementação**: `use-campo-persistido` mantém `sujo`, `referencia` (último salvo/carregado) e `enviado`. `atualizar` só altera o rascunho; `confirmar` compara e envia; `enviado` evita dupla gravação em blur + Enter. Comparadores por tipo: numérico (`7` = `7,0` = `7.0`), texto com `trim`, e `Object.is` para níveis.

### 3.4 Evidência depois

**[PARCIAL]** — validado por código e análise estática; captura autenticada com Slow 3G pendente de credenciais. O código garante:
- `exibido = rascunho ?? valorServidor` (o valor digitado é a fonte da verdade);
- digitar não chama `salvar` e não altera o status para "saving";
- `confirmar` só envia quando `sujo` e o valor difere de `referencia`;
- resposta com geração diferente da última é descartada;
- fila impede escrita concorrente na mesma célula;
- falha preserva o rascunho e expõe "Não salvo".

**Critérios de aceite do refinamento**:

| Critério | Status |
|---|---|
| Digitar 7 sem sair do campo não gera requisição | Implementado (sem timer de auto-save) — validação de rede **[PENDENTE]** |
| Sair do campo com 7 gera uma única gravação | Implementado (`confirmar` + `enviado`) — **[PENDENTE]** |
| Clicar e sair sem alterar não gera requisição | Implementado (comparação com `referencia`) — **[PENDENTE]** |
| Cada carregamento uma vez no build de produção | Guardas por chave + `resolved`; build/start verdes (§7) — captura de rede **[PENDENTE]** |
| Slow 3G: valor permanece e o salvo é o último confirmado | Implementado (rascunho + geração) — **[PENDENTE]** |
| Relatório atualizado com o build de produção | Atualizado (§5.3 e §7) |

---

## 4. Problema 2 — Aplicação visível antes do login e menu sem permissão

### 4.1 Reprodução (rastro de execução)

1. Aba anônima em `/`.
2. `AuthProvider` inicia com `loading = true`; o layout interno monta `SidebarProvider + AppSidebar + Topbar`.
3. `usePermissoes` marca `loaded: true` mesmo sem `schoolId`, e `sidebar.tsx` calculava `showAll = !permLoaded`; logo a sidebar exibia **todos** os módulos.
4. Quando a sessão resolvia sem usuário, `TabWorkspace`/páginas redirecionavam para `/login` — depois do primeiro paint.

**Acesso por URL**: não havia guarda. `listarPerfis`, `getTurmas` e demais leituras não validavam permissão, e várias telas (Turmas, Quadro de Aulas, Matrículas, Faturamento) não tinham sequer estado "Sem permissão".

### 4.2 Causa raiz

- `src/app/(app)/layout.tsx` (antes): shell renderizado sem gate de sessão.
- `src/components/layout/sidebar.tsx:211` (antes): `showAll = !permLoaded || isSuperAdmin || isSetup`.
- `src/hooks/use-permissoes.ts:31-39` (antes): estado transitório "sem escola" marcado como carregado.
- `src/components/tabs/tab-workspace.tsx`: redirecionava, mas após montar o shell.
- Ausência de guarda de rota por recurso.

### 4.3 Correção aplicada

| Arquivo | Mudança |
|---|---|
| `src/components/providers/app-auth-gate.tsx` (novo) | `loading` → tela neutra; sem usuário → `/login` sem montar shell |
| `src/app/(app)/layout.tsx` | Envolvido pelo gate |
| `src/components/providers/auth-provider.tsx` | Novo `schoolResolved` (informação de escola/usuário concluída) |
| `src/hooks/use-permissoes.ts` | `resolved` real; não trata "sem escola" como carregado; compartilha requisição em voo |
| `src/lib/navegacao.tsx` (novo) | Manifesto único de menu e acesso (inclui `/docentes` oculto) |
| `src/lib/route-access.ts` (novo) | `MODULE_ACCESS` derivado do manifesto; rota sem regra = `negado` |
| `src/components/layout/sidebar.tsx` | Renderiza o manifesto; `!resolved` → esqueleto; sem `showAll` |
| `src/components/layout/sidebar-skeleton.tsx` (novo) | Esqueleto de itens com tokens |
| `src/components/tabs/tab-access-guard.tsx` (novo) | Esqueleto → conteúdo → "Sem permissão" |
| `src/components/tabs/tab-workspace.tsx` | Guarda em cada entrada de aba |
| `src/components/tabs/tab-provider.tsx` | Entrada passou a carregar o `module` |

### 4.4 Matriz rota × perfil

**[PENDENTE — executar com os perfis reais]**

| Rota | Perfil sem permissão | Superadmin |
|---|---|---|
| `/gestao-turmas/turmas` | bloquear | liberar |
| `/gestao-turmas/quadro-aulas` | bloquear | liberar |
| `/gestao-usuarios/perfis` e `/perfis/[id]` | bloquear | liberar |
| `/gestao-academica/matriculas` | bloquear | liberar |
| `/gestao-pedagogica/diario-classe` e `/[turma]` | bloquear | liberar |
| `/documentos` | bloquear | liberar |
| `/auditoria` | bloquear | liberar |
| `/faturamento/cobrancas` | bloquear | liberar |
| `/bncc/consulta` | bloquear | liberar |
| `/docentes` | bloquear | liberar (oculta) |

**Observação importante**: o teste deve usar perfil **com vínculo** e sem o recurso. Usuário sem perfil continua com acesso amplo (`isSetup`) por decisão de escopo — ver §6.

---

## 5. Problema 3 — Turmas recarregando ao abrir

### 5.1 Reprodução (rastro de execução)

1. Tela abre com `loading = true`, `anoLetivo = null`, `anoLetivoFiltro = ''`.
2. O efeito do ano busca o ano ativo e só depois faz `setAnoLetivo` + `setAnoLetivoFiltro`.
3. Antes disso, `loadTurmas` já rodou com ano indefinido: exibe dados de todos os anos e `setLoading(false)`.
4. Quando o ano chega, `loadTurmas` muda de identidade, roda de novo com `setLoading(true)` → skeleton → dados.
5. A busca é server-side e está nas dependências: cada tecla dispara requisição, sem debounce e sem descarte.

### 5.2 Causa raiz

`src/app/(app)/gestao-turmas/turmas/page.tsx` (antes): efeito do ano letivo (58–75) aplicando o filtro padrão **depois** da primeira busca; `loadTurmas` (77–93) com `setLoading(true)` em toda execução; `search` nas dependências.

### 5.3 Correção aplicada

| Arquivo | Mudança |
|---|---|
| `src/hooks/use-listagem.ts` (novo) | `hasLoadedOnce`, `refreshing`, `requestSeq`, revalidação silenciosa na aba |
| `src/components/layout/search-input.tsx` | Debounce corrigido (timer cancelável; sem cleanup inválido no `onChange`) |
| `src/components/layout/filter-bar.tsx` | `searchDebounceMs`, delegando ao `SearchInput` |
| `turmas/page.tsx` | Ano resolvido antes da carga; uma única busca; esqueleto só no primeiro acesso; erro com retry |
| `matriculas/page.tsx` | Idem (ano antes da carga) |
| `quadro-aulas/page.tsx` | Idem |
| `usuarios/page.tsx` | Aguarda `schoolId`; KPIs não consultam sem escola; lista sem carga pré-escopo |
| `faturamento/cobrancas-client.tsx` | Ano antes da carga; sem carga em cascata |
| `faturamento/visao-geral-client.tsx` | Sem esqueleto ao voltar; sequência de requisição |
| `faturamento/configuracao-client.tsx` | Hook de listagem; sem esqueleto ao voltar |
| `comunicados/page.tsx` | Ano antes da carga; `jaCarregou` evita esqueleto ao voltar |
| `plano-ensino/page.tsx` | Idem |
| `metodos/page.tsx`, `perfis/page.tsx`, `escolas/page.tsx`, `ocorrencias/page.tsx` | Esqueleto apenas no primeiro carregamento |
| `estrutura-academica/TabMatrizes.tsx` | Catálogo carregado uma vez por escola (sem recarga ao definir o ano) |
| `diario-classe/[turmaId]/page.tsx` | Efeito bloqueado até `resolved` + `carregouRef` por turma: turma, alunos, disciplinas, método e profissionais carregam uma única vez |
| `frequencia-por-dia.tsx`, `frequencia-por-aula.tsx`, `avaliacao-indicadores.tsx`, `parecer-descritivo.tsx` | `carregar` só após `resolved` + guarda de chave (`turma\|disciplina\|mês\|pessoa`), evitando duplicidade por resolução tardia ou StrictMode |
| `avaliacoes-numericas.tsx` | `dadosKeyRef` por `turma\|disciplina\|período\|método`; `pessoaId` tardio não recarrega |

### 5.4 Telas auditadas

| Tela | Busca dupla | Esqueleto ao voltar | Busca por tecla | Situação |
|---|---|---|---|---|
| Turmas | sim | sim | sim | Corrigida |
| Alunos Matriculados | sim | sim | filtro local | Corrigida |
| Quadro de Aulas | sim | sim | filtro local | Corrigida |
| Usuários | sim (antes do `schoolId`) | não | sim | Corrigida |
| Faturamento — Visão Geral | sim | sim | não | Corrigida |
| Faturamento — Cobranças | sim | sim | não | Corrigida |
| Faturamento — Configuração | sim | sim | não | Corrigida |
| Comunicados | sim | sim | não | Corrigida |
| Plano de Ensino | sim | sim | não | Corrigida |
| Estrutura / Matrizes | sim | não (já sem skeleton) | não | Corrigida |
| Métodos | não | sim | não | Corrigida |
| Perfis | não | sim | sim (filtro próprio) | Corrigida (skeleton) |
| Escolas | não | sim | filtro local | Corrigida |
| Ocorrências | não | sim | não | Corrigida |
| BNCC (9 telas) | conforme filtro | n/a | sim | **Segunda etapa** (debounce + `requestSeq`) |

---

## 6. Dívida de segurança — prioridade alta (não alterada nesta entrega)

| Item | Por que é prioridade alta | Proposta de solução | Spec futura |
|---|---|---|---|
| Usuário sem vínculo de perfil recebe acesso amplo (`isSetup`) | Qualquer usuário autenticado sem perfil acessa todos os módulos e rotas | Negar por padrão; configuração inicial via superadmin ou concessão explícita e auditada | `specs/051-autorizacao-servidor` |
| Identidade do solicitante informada pela interface | As operações recebem `pessoaId` do cliente e usam conexão administrativa; a autorização não é autoritativa | Derivar identidade da sessão no servidor, resolver pessoa por escola, validar permissão em toda leitura/escrita e negar sem sessão | idem |

**Risco residual declarado**: a guarda implementada é de interface. Ela impede a navegação e a montagem do conteúdo, mas não substitui autorização no servidor. Isso está registrado como pendência de prioridade alta, não como risco aceito.

---

## 7. Evidências e comandos

| Verificação | Resultado |
|---|---|
| `npx tsc --noEmit` | limpo |
| `npx next build` | verde (exit 0, mesmo conjunto de rotas) |
| `npx next start -p 3100` (build de produção) | servidor subiu; `GET /login` 200; `GET /` 200 com "Verificando sessão…” e sem shell |
| Duplicidade de carregamento no Diário | Garantida por código: efeito único com `resolved` + `carregouRef` na página e guarda de chave nos filhos. Em **desenvolvimento**, o React StrictMode pode invocar efeitos duas vezes no mount; o `next.config.ts` não desativa o padrão. Em **produção**, não há dupla invocação de efeitos. Captura de rede autenticada **[PENDENTE]** |
| `npx eslint` nos arquivos alterados | somente achados pré-existentes do padrão do projeto (`any`, `set-state-in-effect`, `exhaustive-deps`); nenhum `react-hooks/refs` remanescente nos arquivos novos |
| Smoke HTTP `GET /login` (dev) | 200 |
| Smoke HTTP `GET /` (dev) | 200 |
| Porta | 3000 (dev) e 3100 (teste do build de produção, encerrado após a verificação) |
| SSR sem sessão em `/` | 200; HTML contém "Verificando sessão…" e **não** contém "Gestão de Turmas" (shell não renderizado sem sessão) |

---

## 8. Pendências e próximos passos

1. **[PENDENTE]** Executar `quickstart.md` §4 (portão F1–F6) e §5 (rollout dos lançamentos) com usuário autenticado e throttling, incluindo os novos critérios (digitar sem sair, sair sem alterar, Slow 3G).
2. **[PENDENTE]** Executar `quickstart.md` §6 (matriz rota × perfil) com os três perfis reais.
3. **[PENDENTE]** Executar `quickstart.md` §7 (L1–L10 das listagens prioritárias) e §8 (regressão: filtros, paginação, KPIs, dark mode, teclado).
4. **[PENDENTE]** Captura de rede autenticada no Diário de Classe em `next start`, por ação de carregamento (turma, alunos, disciplinas, avaliações, frequência), para registrar a contagem observada.
5. **Segunda etapa**: BNCC (9 telas) — debounce + `requestSeq`.
6. **Spec própria**: autorização no servidor e remoção do acesso amplo para usuário sem perfil.
7. Se os testes ao vivo revelarem divergência, a correção deve ocorrer na origem (fila/guarda/carga), nunca por ajuste visual.
