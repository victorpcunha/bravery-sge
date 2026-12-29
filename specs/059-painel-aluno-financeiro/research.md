# Research — Painel do Aluno: Financeiro, Padronização Visual e Ajustes das Abas

**Feature**: 059-painel-aluno-financeiro
**Date**: 2026-12-28

## 1. Leitura financeira por matrícula

**Decision**: Criar uma Server Action dedicada de leitura (`getFinanceiroMatriculaPainel`) que consulta a matrícula, o plano (`faturamento_planos`) e suas mensalidades (`faturamento_mensalidades`), deriva situação com `derivarSituacaoMensalidade` e calcula o resumo com um helper puro novo em `faturamento-calculo.ts`.

**Rationale**:
- `getPlanoPorMatricula` já existe, mas não valida permissão/escopo (é usada no contexto do módulo de Faturamento) e retorna dados operacionais de edição/sincronização (Asaas, descontos aplicados por, grupos antecipados) que não são necessários na leitura do painel.
- Uma única matrícula tem poucas mensalidades (tipicamente 12), então a agregação em TypeScript é suficiente e dispensa RPC/migration.
- Reutilizar as regras puras existentes evita divergência com o Faturamento: canceladas/isentas fora dos totais; pendente com vencimento anterior a hoje = vencida.

**Alternatives considered**:
- Reutilizar `getPlanoPorMatricula` sem alterações: rejeitado por não ter guarda de permissão/escopo e expor campos desnecessários.
- Criar RPC SQL agregada: rejeitado por complexidade sem ganho mensurável para o volume de uma matrícula.
- Reutilizar `getFinanceiroPortal`: rejeitado porque depende do vínculo do responsável e do contexto do Portal, não do usuário interno.

### Regras de resumo adotadas (por matrícula)
- **Previsto**: soma de `valor` (valor final) das mensalidades com situação `pago` ou `pendente`.
- **Pago**: soma de `valor` das mensalidades com situação `pago`.
- **Em aberto (a vencer)**: soma de `valor` das mensalidades `pendente` com vencimento ≥ hoje.
- **Vencido**: soma de `valor` das mensalidades `pendente` com vencimento < hoje.
- Canceladas e isentas não entram em nenhum total e não aparecem como pendência.
- `valor` é sempre o valor final; `valor_original` e `desconto_valor` são exibidos como complemento quando houver desconto.

## 2. Permissão financeira e escopo

**Decision**: Exigir no cliente e no servidor:
1. permissão `gestao-usuarios.painel-aluno` (`visualizar`) para qualquer action do Painel do Aluno; e
2. ao menos uma permissão financeira de leitura: `faturamento.visao-geral` **ou** `faturamento.cobrancas` (`visualizar`) para o card e a aba Financeiro.

No servidor, a nova action valida `validarEscolaDaPessoa(pessoaLogadaId, matricula.school_id)` e as permissões via `validarPermissao` (booleana, OR para as duas financeiras). No cliente, `usePermissoes` já expõe `pode.visualizar`; a aba é ocultada e o card não é renderizado quando o usuário não tem permissão financeira. Superadmin continua liberado pelo próprio `validarPermissao`/`pode`.

**Rationale**: o Painel do Aluno contém dados financeiros sensíveis; ocultar apenas na UI não é suficiente. A validação de escola evita leitura cruzada via ID de matrícula de outra unidade, não apenas a permissão na escola do ator.

**Alternatives considered**:
- Exigir apenas `gestao-usuarios.painel-aluno`: rejeitado por expor dados financeiros a perfis sem acesso ao Faturamento.
- Reutilizar `validarPermissaoServer` com uma única permissão e capturar erro: rejeitado por transformar fluxo OR em exceções de controle e por esconder a semântica.

## 3. Matrícula selecionada e múltiplas matrículas

**Decision**: Estender `TurmaResumida`/`getTurmasDaPessoa` com `matricula_id`, `ano_letivo_id` e `ano_letivo_descricao`. A página mantém a turma selecionada e passa `matricula_id`, nome da turma e ano letivo aos componentes financeiros. A identificação recebe a lista completa de turmas ativas do aluno.

**Rationale**: o aluno pode ter mais de uma matrícula ativa (curricular, AEE, complementar). A seleção de turma já existe e governa Desempenho/Acadêmico; usá-la também no Financeiro mantém um único seletor de contexto e evita nova UI de escolha de matrícula. A identificação precisa mostrar todas as turmas, independentemente da selecionada.

**Alternatives considered**:
- Criar um seletor separado de matrícula na aba Financeiro: rejeitado por duplicar contexto e contrariar o filtro superior existente.
- Usar apenas `turma_id` para buscar o plano: rejeitado porque o vínculo financeiro é por matrícula.

## 4. Quadro de Aulas: professores e intervalo

**Decision**:
- Selecionar `professor_id` em `quadro_aulas_horarios` e resolver nomes em `people` (mesmo padrão de `getHorariosPortal`).
- Ler `quadro_aulas.intervalos` (JSONB com `{ hora_inicial, hora_final }`) e retornar em separado (`{ aulas, intervalos }`) para a UI montar uma linha de intervalo entre os horários das aulas.
- Manter `getQuadroAulas` como única fonte para o card do Painel.

**Rationale**: o portal já resolve professor e trata intervalo, mas por outra action; o painel precisa da mesma informação. Os intervalos não são linhas de `quadro_aulas_horarios` (são parte da configuração do quadro usada na geração dos slots), então devem ser lidos da coluna `intervalos` e mesclados visualmente na grade.

**Alternatives considered**:
- Inserir horários sintéticos no servidor: rejeitado por misturar dados persistidos com dados derivados.
- Reutilizar `getHorariosPortal`: rejeitado porque exige vínculo de responsável do portal, incompatível com o usuário interno.

## 5. Parecer Descritivo e Avaliação por Indicadores

**Decision**:
- Nova action de contexto pedagógico da turma (`getContextoPedagogicoTurma`) que retorna: método (flags `parecer`, `nivel`), quantidades de períodos, `registro_geral` do parecer e disciplinas da turma (`matriz_disciplina_id`, `disciplina_id`, `nome`).
- Parecer: nova action `getPareceresPainelAluno(alunoId, turmaId, pessoaLogadaId)` que resolve `school_id` pela turma, valida escopo/permissão de painel, consulta `academico_pareceres_descritivos` filtrando aluno e escola, e sanitiza `texto_parecer` no servidor com a mesma allowlist usada no salvamento (`sanitize-html`). A coluna `disciplina_id` de parecer referencia `academico_matriz_disciplinas.id` (conforme `patch_pareceres_disciplina.sql`); quando o método é `registro_geral`, o parecer tem `disciplina_id = NULL`.
- Indicadores: reutilizar `getIndicadoresAvaliados` (já agrupado por disciplina ou Campo de Experiência, com níveis/observações) e filtrar no cliente por grupo + período; o filtro de grupo usa as chaves já normalizadas pelo retorno (`disciplina_id` do grupo). Para períodos, usar `quantidade_periodos_nivel` do método.
- O card de Parecer só é renderizado com método `parecer` ativo; o de Indicadores, com método `nivel` ativo. Em `registro_geral`, o filtro de Disciplina do parecer é omitido.

**Rationale**: segue a mesma classificação de método e as mesmas chaves de vínculo do Diário de Classe, evitando dados divergentes. A sanitização na leitura protege contra registros legados não sanitizados.

**Alternatives considered**:
- Chamar `getMetodoAvaliacaoDaTurma`, `getDisciplinasDiario` e `listarPareceresDaTurma`: rejeitado porque essas actions exigem permissões do Diário de Classe e o usuário do Painel do Aluno pode não tê-las.
- Renderizar HTML do parecer sem sanitizar: rejeitado por risco de XSS.

## 6. Padronização do `accent`

**Decision**: alterar os tokens de `accent`:
- Light: `--accent: #EEF2FF` (índigo claro), `--accent-foreground: #1E1B4B`.
- Dark: `--accent: #334155`, `--accent-foreground: #F1F5F9` (superfície de hover legível sobre `#1E293B`).
- `--chart-5` deixa de ser âmbar (`#F59E0B`) e passa a violeta (`#7C3AED`) para que o âmbar fique restrito a `--warning` e `--calendar-recesso`.

Mapa de migração dos usos atuais:

| Uso atual | Uso novo |
|---|---|
| `hover:bg-accent/10`, `/15`, `/5` em tabs, pills, listas, filtros | `hover:bg-accent` |
| `focus:bg-accent focus:text-accent-foreground` (Select, Dropdown, menu) | mantido (agora é superfície clara) |
| `from-primary to-accent` em logos/topbar/login/barra | `from-primary to-primary/80` |
| `focus:border-accent focus:ring-accent/20` no login | `focus:border-primary focus:ring-primary/20` |
| `StatusBadge info` com `bg-accent/10 text-accent` | `bg-info/10 text-info border-info/20` |
| Caixa de alerta do diálogo de desconto (`border-accent/50 bg-accent/10`, ícone `text-accent-foreground`) | `border-warning/50 bg-warning/10` e ícone `text-warning` |
| `text-accent` em ícones/badges de destaque (histórico, demo, cards do painel) | `text-primary` (ou `bg-primary/10 text-primary`) |
| “Hoje” do DatePicker (`bg-accent/20 text-accent`) | `bg-primary/10 text-primary` |
| Badge de turno “Noturno” (`accent`) | `bg-info/10 text-info border-info/20` |
| `variant="accent"` do Button (2 usos no Censo) | `variant="secondary"`; remover a variante `accent` do botão |
| Gradientes/avatares do Painel do Aluno | removidos (avatar de iniciais) |

**Rationale**: o `accent` volta a cumprir o papel de superfície de interação esperado pelos componentes shadcn, enquanto a marca fica em um único eixo índigo (`primary`). Semânticos (`info`, `warning`, `success`, `destructive`) passam a ter usos explícitos.

**Alternatives considered**:
- Manter o âmbar e apenas trocar usos no Painel: rejeitado pelo pedido explícito de alterar o `accent` no sistema e porque o âmbar em hover de menu continuaria inconsistente.
- Definir `accent` como azul/teal escuro: rejeitado porque `bg-accent/10`/`text-accent` deixariam de funcionar como superfície suave e como texto em fundo claro.

## 7. Padrão de UI dos cards e abas

**Decision**:
- `StatCard`: adicionar props opcionais `plainIcon?: boolean` (ícone sem caixa e em `text-primary`) e `tooltip?: string` (aplicado ao rótulo com sublinhado pontilhado, acionável por foco/teclado). O comportamento padrão do Dashboard permanece idêntico.
- `PainelTabs`: adicionar a aba `financeiro` na ordem; suportar `hiddenTabs` (permissão); sincronizar o estado ativo com o parâmetro `tab` da URL (para o atalho do card financeiro e navegação por histórico).
- Remover wrappers `Card` internos dos cards de Desempenho e Ocorrências; manter o `PageSection` como único card e mover título/filtros para o corpo da seção.
- Filtros: usar `Label` + `Select` com rótulos visíveis (“Período”, “Disciplina”, “Comparação”); alinhar em grade responsiva.
- Ocorrências: helper de rótulo com mapa `positiva → Positiva`, `negativa → Negativa`, `pedagogica → Pedagógica`, `disciplinar → Disciplinar` e fallback de capitalização da primeira letra.

**Rationale**: reutiliza os componentes oficiais, preserva o design system e evita dois padrões para o mesmo card. A extensão opcional do `StatCard` não impacta as telas existentes.

**Alternatives considered**:
- Criar um novo card de KPI só para o painel: rejeitado por duplicar componente oficial.
- Controlar a aba apenas por estado local: rejeitado porque o atalho do card e o F5 precisam refletir a aba ativa.

## 8. Verificação

**Decision**: sem suíte automatizada no projeto, a verificação será:
- `npx tsc --noEmit`, `npx eslint` nos arquivos alterados e `npx next build`;
- smoke Node para `calcularResumoMensalidades` (novo helper puro) e para os helpers de rótulo/filtro de situação;
- QA manual do `quickstart.md` cobrindo permissões, múltiplas matrículas, métodos de avaliação, professores/intervalos e ocorrências;
- auditoria de contraste/tokens nos modos claro e escuro (sem hex soltos em TSX).

**Rationale**: alinhado à realidade do projeto (sem Playwright/Vitest configurados) e à constituição (validação server-side obrigatória).
