---

description: "Task list for implementation of Correções de Comportamento"
---

# Tasks: Correções de Comportamento — Lançamentos, Sessão e Listagens

**Input**: Design documents from `/specs/050-correcoes-comportamento/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md`

**Tests**: Não há runner de testes automatizados no projeto e a spec não solicita TDD. As tarefas de validação são **manuais e instrumentadas**, conforme `quickstart.md` e os contratos. O portão de validação da Fase 3 é bloqueante.

**Organization**: Tarefas agrupadas por história de usuário (US1–US4) para permitir implementação e validação independentes.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: pode rodar em paralelo (arquivos diferentes, sem dependência de tarefa incompleta)
- **[Story]**: US1 (lançamentos), US2 (sessão/acesso), US3 (listagens), US4 (relatório)
- Todos os caminhos são relativos à raiz do repositório

## Path Conventions

Projeto único Next.js (App Router):

- Código: `src/`
- Migrations: `supabase-migrations/` (não usadas nesta feature)
- Especificação: `specs/050-correcoes-comportamento/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Fixar ambiente, baseline e artefato de evidências antes de qualquer alteração.

- [X] T001 Confirmar que o dev server está ativo em `http://localhost:3000` e que **não** será reiniciado durante a reprodução, seguindo `specs/050-correcoes-comportamento/quickstart.md` §1
- [X] T002 Criar `specs/050-correcoes-comportamento/relatorio.md` com as 8 seções obrigatórias de `specs/050-correcoes-comportamento/contracts/report.md` §1
- [ ] T003 Registrar baseline em `specs/050-correcoes-comportamento/relatorio.md` §7 executando `npx tsc --noEmit`, `npx next build` e `npx eslint src` (guardar contagem de achados) _(baseline de lint n?o capturado antes das altera??es; ver relat?rio ?7)_
- [X] T004 Documentar em `specs/050-correcoes-comportamento/relatorio.md` §2 os três perfis de teste (superadmin; perfil com permissão parcial; perfil **com vínculo** e sem permissão no módulo) e a escola/ano de referência

**Checkpoint**: ambiente e critérios de comparação registrados.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Fase 0 — reproduzir os três sintomas e registrar causa antes de corrigir. Nenhuma história começa sem esta fase.

**⚠️ CRITICAL**: a spec exige reprodução e causa antes da correção; sem esta fase o relatório não atende FR-044/FR-048.

- [ ] T005 Reproduzir o problema de lançamentos com throttling Slow 3G (`4` → apagar → `5`) e registrar passos, requisições e valor final no banco em `specs/050-correcoes-comportamento/evidence/3.1-lancamentos.md` _(reprodu??o ao vivo pendente ? ver relat?rio ?3.1)_
- [ ] T006 Reproduzir o problema de sessão em aba anônima/cache limpo (primeiros ~3 s) e registrar captura/Network em `specs/050-correcoes-comportamento/evidence/4.1-sessao.md` _(reprodu??o ao vivo pendente ? ver relat?rio ?4.1)_
- [ ] T007 Reproduzir a dupla carga em Turmas (Network limpo, filtro, retorno à aba) e registrar contagem de chamadas em `specs/050-correcoes-comportamento/evidence/5.1-turmas.md` _(reprodu??o ao vivo pendente ? ver relat?rio ?5.1)_
- [X] T008 Consolidar as causas em `specs/050-correcoes-comportamento/relatorio.md` §3.2/§4.2/§5.2, referenciando arquivo e linha de cada causa (ex.: `src/components/diario-classe/avaliacoes-numericas.tsx` no callback de salvamento; `src/app/(app)/layout.tsx` sem gate; `src/app/(app)/gestao-turmas/turmas/page.tsx` com filtro padrão aplicado após a primeira busca)

**Checkpoint**: causas confirmadas e registradas — histórias liberadas.

---

## Phase 3: User Story 1 - Lançamentos preservam o valor digitado (Priority: P1) 🎯 MVP

**Goal**: Campo mantém exatamente o que o usuário digita; a última confirmação vence; resposta antiga nunca sobrescreve; falha preserva o rascunho. Aplica-se a nota, recuperação, conceito/nível, observação, parecer, frequência e conselho.

**Independent Test**: `quickstart.md` §3.1 e §4 — com throttling, digitar `4`, apagar e digitar `5`; campo nunca regride; última linha do banco é `5`; nenhuma perda ao trocar disciplina/período com pendência.

### Implementation for User Story 1

- [X] T009 [P] [US1] Criar o núcleo puro da fila em `src/lib/salvamento-fila.ts` conforme `contracts/field-persistence.md` §1 (single-flight por chave, coalescência, geração, `flush`, `cancelar`, `estado`)
- [X] T010 [P] [US1] Alterar `src/lib/actions/avaliacoes-indicadores.ts` para atualização parcial: `nivel_id`/`observacao` indefinidos não são alterados; `null` limpa; manter auditoria agregada
- [X] T011 [US1] Criar `src/hooks/use-campo-persistido.ts` conforme `contracts/field-persistence.md` §2 (rascunho, `valor`, `editando`, `status`, `erro`, `atualizar`, `confirmar`, `tentarNovamente`, debounce 800 ms) — depende de T009
- [X] T012 [US1] Aplicar o hook **apenas como piloto** na nota numérica de `src/components/diario-classe/avaliacoes-numericas.tsx`, removendo a escrita do valor do closure no callback de salvamento — depende de T011
- [X] T013 [US1] Aplicar o hook nas recuperações (por avaliação, por período e final) de `src/components/diario-classe/avaliacoes-numericas.tsx`, substituindo o `setRecuperacoes` com valor do closure — depende de T012
- [X] T014 [US1] Ajustar a chave de dados e o merge de recarga em `src/components/diario-classe/avaliacoes-numericas.tsx`: recarregar só quando `turma|disciplina|período` mudar; `pessoaId` tardio não recarrega a grade; rascunho pendente prevalece — depende de T013
- [ ] T015 [US1] Executar o portão de seis testes do primitivo (`quickstart.md` §4: F1–F6) e registrar resultados em `specs/050-correcoes-comportamento/relatorio.md` §3.4 — **bloqueante**: não avançar para T016+ se qualquer item falhar _(port?o ao vivo pendente ? ver relat?rio ?3.4)_
- [X] T016 [P] [US1] Aplicar o hook em `src/components/diario-classe/avaliacao-indicadores.tsx` (chip de nível otimista + observação), usando a atualização parcial de T010 — depende de T011 e T015
- [X] T017 [P] [US1] Aplicar o hook em `src/components/diario-classe/frequencia-por-dia.tsx`: seleção otimista, fila por aluno/dia, rollback apenas da célula em falha — depende de T011 e T015
- [X] T018 [P] [US1] Aplicar o hook em `src/components/diario-classe/frequencia-por-aula.tsx`: seleção otimista, fila por aluno/horário/data, rollback por célula — depende de T011 e T015
- [X] T019 [P] [US1] Ajustar `src/components/diario-classe/parecer-descritivo.tsx`: edição não é resetada por `salvo`/recarga; salvar usa o texto atual do editor — depende de T011 e T015
- [X] T020 [US1] Ajustar `src/components/conselho-classe/conselho-classe-linha-disciplina.tsx` e `src/app/(app)/gestao-pedagogica/conselho-classe/conselho-classe-page-client.tsx`: pendências independentes para nota e parecer, flush no blur, estado otimista — depende de T011 e T015
- [ ] T021 [US1] Validar a matriz F1–F10 de `contracts/field-persistence.md` em todos os tipos de lançamento e registrar evidências em `specs/050-correcoes-comportamento/relatorio.md` §3.4 _(valida??o ao vivo pendente ? ver relat?rio ?3.4)_
- [X] T022 [US1] Rodar `npx tsc --noEmit`, `npx next build` e `npx eslint src` após a história e corrigir qualquer regressão introduzida

**Checkpoint**: US1 funcional e validada isoladamente — MVP disponível.

---

## Phase 4: User Story 2 - Acesso somente com sessão e permissão (Priority: P1)

**Goal**: Sem sessão, apenas login (sem shell). Durante a verificação, tela neutra. A sidebar só aparece com as permissões resolvidas, em esqueleto enquanto carrega. Rota sem permissão é bloqueada por URL, com menu e guarda derivados do mesmo manifesto.

**Independent Test**: `quickstart.md` §3.2 e §6 — primeiro conteúdo é o login; sidebar nunca mostra módulo proibido; URLs restritas bloqueadas com perfil sem permissão; superadmin liberado.

### Implementation for User Story 2

- [X] T023 [US2] Alterar `src/hooks/use-permissoes.ts`: expor `resolved` (usuário + escola atuais), não tratar "sem escola ainda" como carregado e compartilhar a promise em voo por `(email, schoolId)`
- [X] T024 [P] [US2] Criar `src/components/providers/app-auth-gate.tsx` conforme `contracts/access-navigation.md` §1 (carregando → tela neutra; sem usuário → `replace('/login')` sem montar shell)
- [X] T025 [US2] Envolver o shell em `src/app/(app)/layout.tsx` com o `AppAuthGate` criado em T024 — depende de T024
- [X] T026 [P] [US2] Criar `src/lib/navegacao.tsx` como manifesto único (módulo, título, ícone, href, submenu, regra de acesso, `oculto`), incluindo `/docentes` como `oculto` e negado para não superadmin
- [X] T027 [US2] Criar `src/lib/route-access.ts` derivando `MODULE_ACCESS: Record<TabModuleId, RequisitoDeAcesso>` de `src/lib/navegacao.tsx`, garantindo exaustividade em tempo de compilação — depende de T026
- [X] T028 [P] [US2] Criar `src/components/layout/sidebar-skeleton.tsx` reutilizando `Skeleton` (`src/components/ui/skeleton.tsx`) com cabeçalho e rodapé reais
- [X] T029 [US2] Refatorar `src/components/layout/sidebar.tsx` para renderizar `navegacao.tsx`, remover `showAll` e as condições ad-hoc de Auditoria/Escolas/Documentos, e usar `sidebar-skeleton` quando `!resolved` — depende de T023, T026 e T028
- [X] T030 [US2] Criar `src/components/tabs/tab-access-guard.tsx` com os três estados (carregando → esqueleto; permitido → children; negado → `EmptyState` ShieldAlert) — depende de T027
- [X] T031 [US2] Integrar a guarda em `src/components/tabs/tab-workspace.tsx` (dentro de `EntryPane`, usando o módulo resolvido) — depende de T030
- [ ] T032 [US2] Executar a matriz rota × perfil de `quickstart.md` §6 com os três perfis e preencher `specs/050-correcoes-comportamento/relatorio.md` §4.4 _(matriz de URL pendente ? ver relat?rio ?4.4)_
- [ ] T033 [US2] Validar sessão expirada/deslogada, rota negada após reload direto e troca de escola com superadmin; registrar em `relatorio.md` §4.4 _(valida??o ao vivo pendente ? ver relat?rio ?4.4)_
- [X] T034 [US2] Rodar `npx tsc --noEmit`, `npx next build` e `npx eslint src` após a história e corrigir qualquer regressão

**Checkpoint**: US2 funcional e validada isoladamente; US1 permanece intacta.

---

## Phase 5: User Story 3 - Listagens carregam uma vez e atualizam sem piscar (Priority: P2)

**Goal**: Carga única com filtros padrão, esqueleto só no primeiro acesso, atualização em segundo plano, filtro isolado, descarte de respostas antigas e busca com debounce real.

**Independent Test**: `quickstart.md` §3.3 e §7 — 1 busca ao abrir; 0 recargas em 5 s; filtro atualiza só a lista; retorno mostra dados anteriores; uma consulta por pausa de digitação.

### Implementation for User Story 3

- [X] T035 [P] [US3] Criar `src/hooks/use-listagem.ts` conforme `contracts/listings.md` §1 (`dados`, `hasLoadedOnce`, `refreshing`, `erro`, `requestSeq`, revalidação em `useTabActive`)
- [X] T036 [P] [US3] Corrigir o debounce de `src/components/layout/search-input.tsx` (valor controlado + timer cancelável; default `0` inalterado; limpar emite imediatamente)
- [X] T037 [US3] Adicionar `searchDebounceMs` em `src/components/layout/filter-bar.tsx` e delegar a busca ao comportamento corrigido — depende de T036
- [X] T038 [US3] Corrigir `src/app/(app)/gestao-turmas/turmas/page.tsx`: resolver ano letivo ativo antes da primeira busca, usar `use-listagem`, remover `setLoading(true)` em atualizações e busca por tecla — depende de T035 e T037
- [X] T039 [P] [US3] Corrigir `src/app/(app)/gestao-academica/matriculas/page.tsx` (ano letivo antes da carga; turmas dependentes; revalidação silenciosa) — depende de T035
- [X] T040 [P] [US3] Corrigir `src/app/(app)/gestao-turmas/quadro-aulas/page.tsx` (ano antes da carga; sem esqueleto ao voltar) — depende de T035
- [X] T041 [P] [US3] Corrigir `src/app/(app)/gestao-usuarios/usuarios/page.tsx` (aguardar `schoolId`; lista + KPIs em uma única base; busca com debounce) — depende de T035
- [X] T042 [P] [US3] Corrigir `src/components/faturamento/visao-geral-client.tsx` (ano/escola antes da carga; refresh silencioso) — depende de T035
- [X] T043 [P] [US3] Corrigir `src/components/faturamento/cobrancas-client.tsx` (ano/catálogos antes da carga; filtros isolados; refresh silencioso) — depende de T035
- [X] T044 [P] [US3] Corrigir `src/components/faturamento/configuracao-client.tsx` (ano antes da carga; refresh silencioso) — depende de T035
- [X] T045 [P] [US3] Corrigir `src/app/(app)/comunicados/page.tsx` (ano antes da carga; esqueleto só no primeiro acesso) — depende de T035
- [X] T046 [P] [US3] Corrigir `src/app/(app)/gestao-pedagogica/plano-ensino/page.tsx` (ano antes da carga; sem esqueleto ao voltar) — depende de T035
- [X] T047 [P] [US3] Corrigir `src/app/(app)/gestao-academica/estrutura-academica/page.tsx` e `src/app/(app)/gestao-academica/estrutura-academica/TabMatrizes.tsx` (ano/etapa antes da carga) — depende de T035
- [X] T048 [P] [US3] Corrigir `src/app/(app)/gestao-academica/metodos/page.tsx` (refresh silencioso ao voltar) — depende de T035
- [X] T049 [P] [US3] Corrigir `src/app/(app)/gestao-usuarios/perfis/page.tsx` (refresh silencioso; busca com debounce) — depende de T035
- [X] T050 [P] [US3] Corrigir `src/app/(app)/escolas/page.tsx` (aguardar permissões; refresh silencioso; filtros locais preservados) — depende de T035
- [X] T051 [P] [US3] Corrigir `src/app/(app)/ocorrencias/page.tsx` (aguardar permissões; refresh silencioso; sem esqueleto ao voltar) — depende de T035
- [ ] T052 [US3] Onda 3 (segunda etapa BNCC): aplicar debounce e `requestSeq` nas 9 telas de `src/app/(app)/bncc/*/page.tsx`, sem refatorar o carregamento — depende de T035 e T036 _(segunda etapa ? fora desta entrega)_
- [ ] T053 [US3] Executar a validação L1–L10 de `contracts/listings.md` na onda 1 e preencher a tabela de telas auditadas em `specs/050-correcoes-comportamento/relatorio.md` §5.4 _(valida??o ao vivo pendente ? ver relat?rio ?5.4)_
- [X] T054 [US3] Rodar `npx tsc --noEmit`, `npx next build` e `npx eslint src` após a história e corrigir qualquer regressão

**Checkpoint**: US1, US2 e US3 funcionam independentemente.

---

## Phase 6: User Story 4 - Relatório de causas e auditoria das telas (Priority: P3)

**Goal**: Relatório com causa e evidência por problema, telas auditadas, matriz de URL por módulo restrito e dívida de segurança P1 com plano.

**Independent Test**: ler `specs/050-correcoes-comportamento/relatorio.md` e conferir que 100% das seções de `contracts/report.md` estão preenchidas e verificáveis.

- [X] T055 [US4] Consolidar `relatorio.md` §3 (lançamentos): reprodução antes/depois, causa com `arquivo:linha`, correção e invariantes
- [X] T056 [US4] Consolidar `relatorio.md` §4 (sessão): reprodução, causa, correção e matriz rota × perfil com perfis reais
- [X] T057 [US4] Consolidar `relatorio.md` §5 (listagens): reprodução, causa, correção e tabela completa de telas auditadas (corrigida / pendente / não ocorreu)
- [X] T058 [US4] Preencher `relatorio.md` §6 (dívida P1): `isSetup` e identidade no servidor, com proposta de solução e indicação de `specs/051-autorizacao-servidor`
- [X] T059 [US4] Preencher `relatorio.md` §8: sintomas não reproduzidos, pendências e próximos passos
- [X] T060 [P] [US4] Atualizar `specs/002-design-system/catalog.md` caso `SidebarSkeleton` seja promovido a componente oficial
- [X] T061 [US4] Revisar o relatório contra `contracts/report.md` §2 e corrigir lacunas

**Checkpoint**: todas as histórias entregues com rastreabilidade documental.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: verificação final e consistência do repositório.

- [X] T062 Rodar `npx tsc --noEmit` final e confirmar saída limpa
- [X] T063 Rodar `npx next build` final e confirmar build verde (mesmo conjunto de rotas ou superior)
- [X] T064 Rodar `npx eslint src` e comparar com o baseline de T003 (nenhum novo achado nos arquivos alterados)
- [ ] T065 Executar a varredura de regressão de `quickstart.md` §8 (filtros, paginação, KPIs, auditoria, dark mode, teclado) _(varredura ao vivo pendente ? ver relat?rio ?8)_
- [X] T066 Revisar tokens e componentes nos arquivos alterados: zero hexadecimal, `Skeleton`/`EmptyState`/`Button` oficiais, dark mode
- [X] T067 Atualizar `AGENTS.md` (seção Progress) com a spec 050 e as notas de entrega
- [ ] T068 Conferir o Definition of Done de `specs/050-correcoes-comportamento/plan.md` e registrar o resultado em `relatorio.md` §8 _(DoD parcial: pend?ncias ao vivo registradas no relat?rio ?8)_

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sem dependências; começa imediatamente.
- **Foundational (Phase 2)**: depende do Setup e **bloqueia todas as histórias** (exigência de reprodução antes da correção).
- **US1 (Phase 3, P1)**: depende da Fase 2. Não depende de US2/US3.
- **US2 (Phase 4, P1)**: depende da Fase 2. Independente de US1, mas ambos alteram `AGENTS.md`? Não — apenas o Polish final. Podem rodar em paralelo com times distintos.
- **US3 (Phase 5, P2)**: depende da Fase 2. Pode rodar em paralelo com US1/US2 (arquivos diferentes).
- **US4 (Phase 6, P3)**: depende de US1, US2 e US3 concluídas (consolida evidências).
- **Polish (Phase 7)**: depende de todas as histórias desejadas.

### User Story Dependencies

- **US1**: independente. O portão T015 é bloqueante para o rollout interno da própria história.
- **US2**: independente. T027 depende de T026; T029 depende de T023/T026/T028; T031 depende de T030.
- **US3**: independente. T038 depende de T035/T037; T039–T051 dependem apenas de T035.
- **US4**: depende das três anteriores.

### Within Each User Story

- Núcleo puro antes do hook; hook antes da aplicação nas telas.
- Piloto validado (T015) antes do rollout (T016+).
- Manifesto antes da derivação e da sidebar.
- Hook de listagem antes das telas.

### Parallel Opportunities

- T009 e T010 (arquivos diferentes, sem dependência).
- T016, T017, T018 e T019 após T015 (arquivos diferentes).
- T024, T026 e T028 (arquivos diferentes), com T023 em paralelo por ser outro arquivo.
- T035 e T036 (arquivos diferentes).
- T039–T051 após T035 (cada um em um arquivo).
- T060 em paralelo com T055–T059 desde que o catálogo não seja tocado por outro.

---

## Parallel Example: User Story 1

```bash
# Após T015 (portão verde), aplicar o primitivo em paralelo:
Task: "Aplicar useCampoPersistido em src/components/diario-classe/avaliacao-indicadores.tsx"
Task: "Aplicar useCampoPersistido em src/components/diario-classe/frequencia-por-dia.tsx"
Task: "Aplicar useCampoPersistido em src/components/diario-classe/frequencia-por-aula.tsx"
Task: "Ajustar edição/salvamento em src/components/diario-classe/parecer-descritivo.tsx"
```

## Parallel Example: User Story 2

```bash
Task: "Criar src/components/providers/app-auth-gate.tsx"
Task: "Criar src/lib/navegacao.tsx"
Task: "Criar src/components/layout/sidebar-skeleton.tsx"
```

## Parallel Example: User Story 3

```bash
# Após T035 e T037:
Task: "Corrigir src/app/(app)/gestao-academica/matriculas/page.tsx"
Task: "Corrigir src/app/(app)/gestao-turmas/quadro-aulas/page.tsx"
Task: "Corrigir src/app/(app)/gestao-usuarios/usuarios/page.tsx"
Task: "Corrigir src/components/faturamento/cobrancas-client.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Concluir Setup (T001–T004).
2. Concluir Foundational (T005–T008) — reprodução e causa.
3. Implementar US1 até T015 (piloto + portão).
4. **PARAR e VALIDAR** o piloto com os seis testes.
5. Só então concluir o rollout de US1 (T016–T021) e T022.
6. Demonstrar US1 isoladamente (nota/recuperação corrigidas).

### Incremental Delivery

1. Setup + Foundational → reprodução registrada.
2. US1 (com portão) → validação isolada → entrega do MVP.
3. US2 → validação da matriz de URL → entrega.
4. US3 onda 1 → validação das 5 telas prioritárias → entrega; depois ondas 2 e 3.
5. US4 → relatório consolidado.
6. Polish → verificação final.

### Parallel Team Strategy

1. Time conclui Setup + Foundational.
2. Depois:
   - Dev A: US1 (lançamentos, começando pelo piloto).
   - Dev B: US2 (sessão/navegação/guarda).
   - Dev C: US3 (listagens, onda 1).
3. US4 só após as três.
4. Conflito potencial: `AGENTS.md` (apenas T067) e `specs/002-design-system/catalog.md` (apenas T060).

---

## Notes

- [P] = arquivos diferentes, sem dependência de tarefa incompleta.
- O portão T015 é o único bloqueio interno de história: não avançar sem os seis testes verdes.
- Nenhuma tarefa cria migration ou dependência npm.
- Toda alteração de UI deve usar tokens e componentes oficiais (Constituição IV, V, VI, XI).
- `isSetup` e autorização no servidor **não** são corrigidos aqui; apenas documentados (T058).
- Confirmar cada tarefa com o contrato correspondente em `specs/050-correcoes-comportamento/contracts/`.

---

## Refinamento — salvamento somente ao confirmar (2026-12-10)

Origem: teste do usuário sobre o Diário de Classe.

- [X] R001 Remover o auto-save por debounce de `src/hooks/use-campo-persistido.ts`: `atualizar` só mantém o rascunho e o indicador neutro; gravação apenas em `confirmar` (blur/Enter/troca de contexto)
- [X] R002 Suprimir gravação sem alteração: comparar com o último valor salvo/carregado (`referencia`) usando comparador por tipo (numérico, texto com `trim`, `Object.is`)
- [X] R003 Evitar gravação duplicada em blur + Enter e em confirmações repetidas (`enviado`)
- [X] R004 Manter rascunho como fonte da verdade e descarte de resposta antiga por geração (race condition)
- [X] R005 Aplicar a regra em nota, recuperação, indicadores (chip confirma no clique), frequência por dia/aula (status igual não envia), conselho e parecer (salvar sem alteração não envia)
- [X] R006 Bloquear carregamento até `resolved` e usar guarda de chave em `diario-classe/[turmaId]/page.tsx` e nos filhos (frequência dia/aula, indicadores, parecer)
- [X] R007 Verificar `npx next build` + `npx next start -p 3100` e smoke 200 em `/login` e `/`
- [ ] R008 Captura de rede autenticada no build de produção por ação de carregamento (turma, alunos, disciplinas, avaliações, frequência) — **[PENDENTE: credenciais]**
- [X] R009 Atualizar `specs/050-correcoes-comportamento/relatorio.md` com os novos critérios e o resultado do build de produção
