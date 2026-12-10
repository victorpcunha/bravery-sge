# Research: Dashboard — Aba Fixa, Cabeçalho Enxuto e Personalização por Profissional

**Feature**: `specs/049-dashboard-personalizacao/spec.md`

**Date**: 2026-12-09

**Status**: Completo — nenhuma pendência de clarificação no Technical Context.

## Contexto da investigação

A feature combina três frentes: (1) navegação por abas, (2) reorganização visual do Dashboard e (3) personalização individual com precedência de permissão. Não há tecnologia nova. As decisões abaixo foram tomadas após leitura do código atual do sistema de abas, do Dashboard, do modelo de permissões, das ações de dados e do motor de frequência.

---

## R1 — Persistência da configuração individual

**Decisão**: criar a tabela `dashboard_preferencias` com uma linha por `(pessoa_id, visualizacao_id)` e `ativo BOOLEAN`. Ausência de linha significa "usar o padrão da visualização" (ativo, salvo definição contrária).

**Rationale**:
- Uma linha por visualização permite adicionar novas visualizações sem alterar o schema.
- Ausência = padrão ativo atende a regra "quem nunca configurou vê tudo" e "visualizações futuras entram ativas".
- A configuração é individual e global por profissional (decisão de produto), então não há `school_id` na chave.
- `ON DELETE CASCADE` em `people` remove preferências junto com a pessoa.

**Alternativas consideradas**:
- Coluna JSONB em `people`: menos normalizado, mas exigiria sobrescrever o objeto inteiro e dificultaria validação por item. Descartado.
- `localStorage`: não é individual por profissional entre dispositivos e não atende persistência. Descartado.
- Uma linha por pessoa com JSONB: mesmo problema de atualização parcial. Descartado.

**Compatibilidade**: tabela nova, sem impacto em dados existentes. RLS habilitado; leitura/escrita somente via Server Action com `service_role`.

---

## R2 — Fonte única das abas e visualizações

**Decisão**: criar `src/lib/dashboard-config.ts`, um módulo neutro (sem `'use server'`) com `DASHBOARD_TABS` (id, label, ordem) e `DASHBOARD_VISUALIZATIONS` (id, aba, label, descrição, tipo, padrão, permissões, tooltip). Tanto a página quanto o modal iteram essa lista.

**Rationale**:
- Atende diretamente à regra "abas do modal geradas da mesma lista do Dashboard".
- Uma nova visualização/aba entra automaticamente no modal e no controle de permissão.
- Permite validar no servidor os IDs enviados pelo modal, sem duplicar listas.

**Alternativas consideradas**:
- Duas listas (uma na página e outra no modal): risco de divergência. Descartado.
- Inferir abas do DOM/children: frágil e sem metadados de permissão. Descartado.

---

## R3 — Contagem correta dos KPIs e de Alunos por Etapa

**Decisão**: criar funções SQL `dashboard_kpis`, `dashboard_alunos_por_etapa`, `dashboard_aniversariantes` e `dashboard_ocupacao_por_turma` na migration, chamadas por `supabase.rpc(...)`.

**Rationale**:
- O código atual de "Alunos" usa `count: 'exact'` sobre linhas de `academico_matriculas`, portanto conta matrículas, não pessoas distintas. O KPI "Alunos" e "Matrículas Ativas" exibem o mesmo número.
- "Docentes" conta vínculos (`turmas_profissionais`), não profissionais distintos.
- "Alunos por Etapa" seleciona `etapa_ensino_id` e o nome da etapa, mas **não seleciona `aluno_id`**; o `Set` recebe `undefined` e cada etapa termina com 1 aluno. Esse é o defeito relatado (1º e 3º ano com 1 aluno).
- `COUNT(DISTINCT ...)` no PostgREST/Supabase JS não é expressável com precisão via query builder, e agregações em JS sofrem o limite de linhas do PostgREST.
- As funções SQL garantem totais exatos e evitam tráfego desnecessário.

**Alternativas consideradas**:
- Buscar todas as linhas e deduplicar em JS: sujeito ao limite de linhas e mais lento. Descartado.
- `count: 'exact'` + `head: true`: não conta distintos. Descartado.
- `group by` via query builder: não suportado de forma confiável. Descartado.

**Compatibilidade**: funções novas; nenhuma tabela/coluna existente é alterada. A action passa a usar RPC apenas para os agregados problemáticos; os gráficos secundários continuam com as queries atuais, acrescidas do filtro de ano letivo.

---

## R4 — Frequência do Risco de Evasão com Aula Dada

**Decisão**: extrair o acumulador puro de `calcularFrequenciaBoletim` para `src/lib/frequencia-calculo.ts` (`acumularRegistrosFrequencia`) e reutilizá-lo no Dashboard. O Risco de Evasão passa a:
1. resolver o critério de cada turma (`por_dia` ou `por_aula`) pela matriz da etapa → método de avaliação;
2. carregar os horários ativos por quadro uma única vez (`carregarHorariosAtivosPorQuadro`), incluindo aulas extras;
3. consultar em lote `academico_frequencias_dia` ou `academico_frequencias_aula`;
4. filtrar pela janela `data_matricula`/`data_saida` de cada aluno;
5. acumular com a mesma semântica do Boletim (`P`/`FJ` = presença; `F`/`FJ` = falta; `FJ` conta nos dois).

**Rationale**:
- O código atual só consulta `academico_frequencias_dia`; turmas com `criterio_frequencia = 'por_aula'` ficam invisíveis.
- A função `calcularFrequenciaBoletim` já implementa a regra correta e o filtro de horários ativos. Extrair o acumulador mantém uma única regra para Boletim, Rendimento, Diário e Dashboard.
- Consultas em lote evitam N+1 por aluno e viabilizam o Dashboard em escolas maiores.
- A janela da matrícula respeita o período ativo do aluno (spec 034).

**Alternativas consideradas**:
- Chamar `calcularFrequenciaBoletim` uma vez por aluno: correto, mas N+1 (quadro + horários + frequência por aluno). Descartado por performance.
- Duplicar a regra no Dashboard: risco de divergência. Descartado.
- Usar apenas `frequencias_dia`: é o defeito atual. Descartado.

**Compatibilidade**: o refactor do acumulador é puro; `calcularFrequenciaBoletim` mantém o mesmo retorno. O Risco de Evasão mantém o formato de saída e os limites atuais (25% de faltas) até confirmação do produto.

---

## R5 — Dashboard fixo e limite de abas

**Decisão**: manter `HOME_MODULE` sempre presente e contar apenas as abas de trabalho para o limite. `MAX_WORK_TABS = 6`; total = 6 + Dashboard = 7. A aba Dashboard não renderiza o botão de fechar. `closeTab(HOME_MODULE)` é no-op.

**Rationale**:
- O provider hoje conta todas as abas e `MAX_TABS = 6`; com o Dashboard na lista, o usuário só consegue 5 abas de trabalho.
- Separar "abas de trabalho" de "aba fixa" deixa a regra explícita e evita somar o Dashboard no limite.
- Esconder o X no Dashboard evita uma ação que seria recusada.

**Alternativas consideradas**:
- Manter `MAX_TABS = 7` e continuar contando o Dashboard: funciona no total, mas o Dashboard ainda poderia ser fechado e a regra ficaria implícita. Descartado.
- Bloquear o fechamento com toast: pior UX; o botão não deve existir. Descartado.

---

## R6 — Permissões por visualização

**Decisão**: cada visualização declara uma lista de recursos existentes (ação `visualizar`). A página usa `usePermissoes` para bloquear itens no modal e ocultar no Dashboard; a action `getDashboardData` recebe `pessoaId` e replica a checagem no servidor, retornando dados vazios para grupos sem permissão.

**Rationale**:
- A spec define o mapeamento por módulo de origem (Alunos Matriculados, Turmas, Diário de Classe).
- O superadmin tem acesso irrestrito; o modo setup (sem pessoa) preserva o comportamento atual de liberar tudo.
- A checagem no servidor evita que a configuração ou o cliente contornem a permissão.
- Visualizações que dependem de dois módulos (ex.: Ocupação por Turma) exigem ambos.

**Alternativas consideradas**:
- Recurso único `dashboard`: não permitiria bloquear itens específicos. Descartado pela spec.
- Novos recursos granulares `dashboard.*`: exigiria seed e configuração em todos os perfis. Descartado pela decisão de produto.

**Compatibilidade**: nenhum recurso novo; o mapa usa `gestao-academica.matriculas`, `gestao-turmas.turmas` e `gestao-pedagogica.diario-classe`. As permissões continuam sendo resolvidas pelo modelo atual (`getPermissoesPorPessoa`, com o `school_id` da pessoa); o superadmin é irrestrito e o modo setup preserva a liberação atual. A action recebe `pessoaId` do contexto autenticado do cliente, seguindo o padrão vigente do projeto (não há sessão server-side com cookies); a validação de permissão é feita no servidor com esse id.

---

## R7 — Faixa única de KPIs responsiva

**Decisão**: um único card contêiner com `grid` e `gap-px` sobre fundo `bg-border`; cada célula usa `bg-card`. Em mobile, `grid-cols-2`; em desktop, `lg:grid-cols-4`.

**Rationale**:
- O `gap-px` desenha as linhas finas divisórias horizontal e verticalmente sem cálculos de borda por célula.
- A ordem dos KPIs é preservada e o número de colunas se adapta sem overflow.
- Atende ao requisito de "um único bloco branco, sem cards individuais" e ao layout responsivo.

**Alternativas consideradas**:
- Cards individuais com `border-r`: mais difícil de manter as divisórias corretas no 2×2 mobile. Descartado.
- `divide-x`/`divide-y`: não acompanha a quebra de linha do grid. Descartado.

---

## R8 — Cor única e tooltips nos gráficos

**Decisão**: remover `linearGradient` e usar `fill="var(--primary)"` nas barras. Criar `ChartInfoTooltip` em `chart-helpers.tsx` (ícone `Info` + `Tooltip` do shadcn) e adicioná-lo ao `CardHeader` de cada gráfico. O gráfico de turno (pizza) mantém o tipo, mas usa a mesma cor primária com variação de opacidade por fatia, sem degradê.

**Rationale**:
- Atende à regra de cor única e elimina o degradê.
- O tooltip de informação é distinto do tooltip de dados do Recharts: explica o que o gráfico mede, o período e a inclusão.
- O provider global de Tooltip já existe no layout raiz.

**Alternativas consideradas**:
- Converter a pizza de turno em barras: mudaria o tipo de visualização sem pedido explícito. Descartado; a opção de opacidade mantém a leitura.
- Usar `title` nativo: menos acessível e visualmente inconsistente. Descartado.

---

## R9 — Aniversariantes: top 5 + modal completo

**Decisão**: a action retorna a lista completa de aniversariantes do mês (já deduplicada por aluno, preferindo a matrícula curricular). O card mostra os 5 primeiros por dia; "Ver todos" abre um `Dialog` com busca por nome (`SearchInput`) e ordenação por dia (crescente/decrescente).

**Rationale**:
- A lista completa precisa existir para o modal; cortar em 5 no servidor impediria "Ver todos".
- A deduplicação evita que o mesmo aluno apareça duas vezes por ter matrícula curricular e complementar.
- Busca e ordenação são locais, sem round-trip.

**Alternativas consideradas**:
- Buscar novamente no servidor ao abrir o modal: round-trip desnecessário para um volume pequeno. Descartado.
- Manter o limite de 20 atual: não atende "lista completa". Descartado.

---

## R10 — Ocupação por Turma sem a legenda "taxa"

**Decisão**: remover o `<Legend>` do Recharts (que exibe o `dataKey` "taxa"), manter a legenda semântica de faixas e movê-la para fora da área fixa do gráfico, com `mt-4`/espaçamento inferior. Adicionar `ChartInfoTooltip` no cabeçalho. Ajustar o domínio do eixo X para não cortar barras acima de 120%.

**Rationale**:
- A legenda "taxa" é o nome técnico do `dataKey`, não uma informação útil.
- A legenda de faixas precisa de respiro em relação à base do card.
- O tooltip explica a relação matrículas/capacidade.
- O domínio dinâmico evita barras cortadas em turmas acima de 120% de ocupação.

**Alternativas consideradas**:
- Renomear a série para "Ocupação": ainda seria uma legenda redundante. Descartado.
- Manter o domínio fixo em 120: corta casos de superlotação. Descartado.

---

## R11 — Nome do profissional no cabeçalho

**Decisão**: usar `nomeCompleto` do `useAuth()` (já carregado de `people.nome_completo`) na saudação, em vez de derivar do e-mail.

**Rationale**:
- O `AuthProvider` já resolve o nome da pessoa e o disponibiliza.
- O código atual do Dashboard usa o prefixo do e-mail, contrariando a spec.

**Alternativas consideradas**:
- Nova action para buscar o nome: desnecessária; o dado já está no contexto. Descartado.

---

## R12 — Ano letivo ativo como recorte único

**Decisão**: resolver o ano letivo ativo (`status = 'ativo'`) da escola no início de `getDashboardData` e usá-lo em todas as queries/RPCs. O cabeçalho recebe `{ id, descricao }`.

**Rationale**:
- A spec define "ano letivo selecionado" como o ano ativo exibido no cabeçalho.
- O código atual só usa o ano para a frequência; os KPIs e gráficos não filtram por ano, misturando anos.
- A resolução prévia permite filtrar `turmas`, `academico_matriculas` e `turmas_profissionais` corretamente.

**Alternativas consideradas**:
- Adicionar seletor de ano no Dashboard: fora do escopo. Descartado.
- Filtrar pelo ano apenas nos KPIs: deixaria gráficos inconsistentes. Descartado.

---

## R13 — Comportamento em setup, superadmin e escola única

**Decisão**:
- Superadmin com escola selecionada: todos os dados e todas as visualizações permitidas; a configuração individual continua valendo.
- Superadmin sem escola: dados vazios/estado de seleção; modal de configuração disponível.
- Profissional de escola única: sem seletor de escola; dados da própria escola.
- Setup (sem pessoa vinculada): permissões liberadas como hoje (`usePermissoes.isSetup`); a action não bloqueia por permissão quando `pessoaId` é nulo.

**Rationale**:
- Preserva o comportamento atual de setup e superadmin.
- Evita regressão em ambientes recém-criados.

**Alternativas consideradas**:
- Bloquear tudo sem pessoa: quebraria o setup. Descartado.

---

## R14 — Auditoria e privacidade

**Decisão**: a gravação de preferências não gera auditoria (não é operação acadêmica/financeira nem altera dados de negócio). A action valida que o `pessoa_id` existe e grava somente as preferências daquele profissional.

**Rationale**:
- A Constituição VIII exige rastreabilidade para operações críticas; preferência de visualização é estado de UI individual, sem impacto em outros usuários ou dados.
- Evita ruído na tela de Auditoria.

**Alternativas consideradas**:
- Auditar cada toggle: volume alto e baixo valor. Descartado.

---

## Resumo das decisões

| # | Decisão | Artefato principal |
|---|---------|--------------------|
| R1 | Tabela `dashboard_preferencias` (pessoa + visualização) | migration |
| R2 | Registry único `dashboard-config.ts` | `src/lib/dashboard-config.ts` |
| R3 | RPCs para KPIs, etapa, aniversariantes e ocupação | migration + `dashboard.ts` |
| R4 | Acumulador compartilhado de frequência + consultas em lote | `src/lib/frequencia-calculo.ts` + `dashboard.ts` |
| R5 | Dashboard fixo, 6 abas de trabalho | `tab-provider.tsx` / `tab-bar.tsx` |
| R6 | Permissões por visualização com recursos existentes | `dashboard-config.ts` + actions |
| R7 | Faixa de KPIs com `gap-px` | `dashboard-kpi-strip.tsx` |
| R8 | Cor única + `ChartInfoTooltip` | charts + `chart-helpers.tsx` |
| R9 | Lista completa de aniversariantes + modal | `aniversariantes-list.tsx` + RPC |
| R10 | Ocupação sem legenda "taxa" | `ocupacao-por-turma-chart.tsx` |
| R11 | Nome do profissional via `useAuth` | `dashboard-hero.tsx` |
| R12 | Ano letivo ativo em todas as consultas | `dashboard.ts` |
| R13 | Setup/superadmin/escola única preservados | página + actions |
| R14 | Sem auditoria para preferências | action de preferências |
