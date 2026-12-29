# Contract: Padrões de Otimização (ações, estado cliente e UI)

**Feature**: `061-auditoria-desempenho-sistema`
**Date**: 2026-12-29

## 1. Ação de leitura agregada (Server Action)

Para cada tela/aba/contexto com mais de uma consulta, criar ou ajustar uma Server Action de leitura agregada (padrão das actions `getPainelAlunoOverview`, `getDesempenhoPainel`, `getHistoricoPainelDados` da spec 059).

### 1.1 Responsabilidades
1. **Validar uma única vez** no início: sessão válida + permissão do recurso + escopo de escola (e `validarEscolaDaPessoa`/`validarEscolaDaTurma` quando aplicável), usando os validadores existentes (`validarPermissaoEstrita`, `obterPermissoesAtor`, `validarPermissoesComEscola`, `validarEscolaDaPessoa`, `validarEscolaDaTurma`). Nunca confiar em flags do cliente.
2. **Resolver o contexto** (`schoolId`, ano, turma, aluno, matrícula, período, filtros) no servidor, garantindo que os dados pertencem à escola autorizada.
3. **Executar consultas independentes em paralelo** (`Promise.all`) no servidor; nunca `await` sequencial de consultas que não dependem uma da outra.
4. **Retornar um único DTO** com todos os blocos da tela/aba. Quando um bloco secundário pode falhar sem derrubar o restante (ex.: financeiro), retornar dados parciais + `erro` específico do bloco (como `financeiroErro` do overview), sem engolir erro de permissão/segurança.
5. **Reutilizar regras existentes**: motores/helpers de cálculo, formatação e permissão já usados pela tela; nunca duplicar regra de negócio na action agregada.

### 1.2 Requisitos
- Uma ação agregada por contexto/tela deve substituir N ações disparadas por cards/components no cliente.
- Consultas pesadas/listas grandes devem usar `select` explícito de colunas, filtros/ordenação/`range` no servidor e limite/paginação; não carregar o conjunto completo quando só uma página é exibida.
- Consultas `IN` grandes devem ser feitas em blocos compatíveis com o limite do PostgREST (padrão do projeto: blocos de 1.000).
- Erros devem ter mensagens claras em português, sem expor detalhes internos; erros de permissão seguem o padrão existente (`Acesso negado: permissão insuficiente` etc.).
- Nenhuma ação de escrita deixa de registrar auditoria (`registrarAuditoria`/agregada) por causa de otimização.

## 2. Estado cliente e reutilização

### 2.1 `useListagem` e listagens
- Manter `useListagem` como base para listagens (chave de contexto + `hasLoadedOnce` + `refreshing` + `requestSeq` + `erro`).
- **Alteração obrigatória**: por padrão, reativar a aba **não** deve reexecutar a busca de dados. `revalidarNaAba` deixa de ser `true` por omissão; se alguma tela precisar de revalidação automática, deve ser exceção justificada e classificada na medição.
- A atualização ocorre por: (a) mudança de chave (escola/ano/turma/aluno/filtros/permissões), (b) invalidação/atualização após mutação, (c) ação explícita do usuário ("Atualizar"/"Tentar novamente").
- Preservar dados anteriores durante refresh (`refreshing` discreto); skeleton apenas na primeira carga (`hasLoadedOnce=false`).
- Listagens devem exibir controle de atualização/recarga quando o contexto permitir dados alterados por terceiros (ex.: botão "Atualizar"), sem recarregar ao entrar/sair da aba.

### 2.2 Carga agregada por tela/aba
- Página/orquestrador mantém estado por chave de contexto (`schoolId + anoLetivoId + turmaId + alunoId/matriculaId + período + filtros + perfil`) e injeta `dados`, `loading`, `erro`, `onRetry` nos componentes presentacionais.
- Deve existir guarda de corrida (sequência/chave): resposta antiga nunca sobrescreve o contexto atual; ao trocar escola/ano/turma/aluno/filtro, limpar/ignorar dados do contexto anterior.
- Se um hook compartilhado for extraído (ex.: `use-consulta.ts`), ele deve seguir o mesmo contrato de `useListagem` (chave, `requestSeq`, `hasLoadedOnce`, `refreshing`, `erro`, `recarregar`) e não introduzir biblioteca nova.

### 2.3 Abas internas e keep-alive
- `TabWorkspace` mantém panes montados; abas internas devem seguir o padrão `PainelTabs` (`visitedTabs` + montagem lazy na primeira visita + permanência montada).
- Trocar de aba não refaz dados já carregados para a mesma chave de contexto; filtros, paginação e rolagem locais são preservados.
- Conteúdo de abas não visitadas não é montado nem consultado.
- `useTabActive` só pode disparar efeitos colaterais de background (ex.: fila Asaas) sem bloquear a UI; não deve ser usado para recarregar dados exibidos.

### 2.4 Busca, filtros e paginação
- Campos de busca: debounce de 300–400 ms (padrão `SearchInput`/telas já ajustadas) e guarda de sequência.
- Mudança de filtro: resetar paginação para a primeira página; carregar apenas o necessário; preservar filtros ao voltar de modais/detalhes.
- Cancelar/ignorar respostas intermediárias; nunca exibir resultado de consulta anterior sobre seleção atual.
- Paginação/ordenação: consultar servidor com `range`/ordem ou reutilizar dados carregados quando o conjunto já estiver completo na página (sem nova busca por clique de página se a paginação for client-side, como nas listagens existentes).

### 2.5 Modais, drawers, diálogos e expansões
- **Somente sob demanda**: montar/fechar modal fechado não dispara consulta; buscar ao abrir.
- Cache por chave de entidade/contexto enquanto a tela/contexto não mudar; fechar e reabrir sem alterações não repete a busca.
- Exibir estados de carregamento, erro com retry, vazio e sucesso dentro do modal/drawer; não bloquear a tela de fundo.
- Expansões (ex.: histórico escolar, detalhes de turma/aluno) carregam dados na primeira expansão e reutilizam para o mesmo item/contexto.

## 3. Ações de escrita e feedback

- Ação em andamento: botão/controle indica carregamento e fica desabilitado; não permitir duplo envio por clique repetido (usar estado `pending`/fila existente).
- Sucesso: atualizar/invalidar apenas os blocos afetados (por chave de contexto), preservando filtros, seleção, rolagem e paginação; não recarregar a página inteira.
- Erro: mostrar mensagem clara (toast/inline/`role=alert` conforme padrão), manter os dados preenchidos e oferecer nova tentativa; não limpar o formulário.
- Operações em lote/processamentos (ex.: Faturamento, fila Asaas, matrículas, notas): manter feedback de andamento e não bloquear a navegação/outras áreas; integrações externas nunca entram no caminho crítico de abertura de tela.
- Persistência por campo/autosave existente (spec 050) permanece com fila de salvamento, sem aumentar requisições por tecla.

## 4. Componentes e responsividade

- Componentes de card/seção que hoje buscam dados tornam-se **presentacionais**: recebem dados/estados via props e mantêm exatamente o layout, tokens e breakpoints atuais.
- Reutilizar `PageSection`, `EmptyState`, `StatusBadge`, `Button`, `Dialog`, `Sheet`, `Table`, `Pagination`, `Tooltip`, `Skeleton`/classes de pulso já usadas; nenhum novo padrão visual.
- Preservar responsividade já corrigida (ex.: Painel do Aluno em 360px: gráficos sem rolagem lateral, tabelas em minicards, financeiro em cartões) e light/dark mode.
- Estados de carregamento/erro/vazio devem comunicar claramente (PE-404/405/502) e ser acessíveis (`aria-busy`, `role=alert`, textos alternativos quando aplicável).

## 5. Ociosidade, sessão e background

- Proibido polling/timer de dados em ociosidade (setInterval/setTimeout para recarregar tela).
- Heartbeats de sessão da spec 058 (`verificarSessaoInterna` ~5 s; `renovarPresencaInterna` ~25 s) permanecem inalterados e não contam como requisição de dados.
- Tarefas de fundo (ex.: disparo da fila Asaas via `/api/asaas/fila`) podem ocorrer ao abrir/ativar aba, desde que não bloqueiem a renderização nem sejam contadas como dados; preferir execução oportunista não aguardada.
- Nenhuma requisição de dados pode depender de sessão/permissão expirada; validadores existentes continuam bloqueando corretamente.

## 6. Banco e evolução

- Nenhuma alteração estrutural inicial.
- Se a Fase 4 comprovar gargalo de consulta/índice, criar migration aditiva idempotente em `supabase-migrations/` (índices e/ou RPCs agregadas) com grants/RLS/segurança no padrão do projeto e sem alterar dados existentes; medir antes/depois.
- Toda consulta continua escopada por `school_id` no servidor (Constituição III).

## 7. Aceite por lote de alteração

Antes de considerar um lote/tela concluído:
1. `npx tsc --noEmit` sem erros; `npx eslint` sem novos achados nos arquivos alterados; `npx next build` verde.
2. Medição com `scripts/audit-desempenho.mjs` antes/depois para os cenários do lote (sem duplicidades, SC aplicáveis atendidos).
3. Nenhuma regressão funcional em regras de negócio, permissões, auditoria, isolamento entre escolas, estados vazios/erro e responsividade (360 px e 1366 px).
4. Registro do achado/estratégia/resultado no relatório da auditoria.
