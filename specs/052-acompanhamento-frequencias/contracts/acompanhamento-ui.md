# Contract: UI de Acompanhamento de Frequências

**Rota**: `/gestao-academica/acompanhamento-frequencias`
**Módulo de aba**: `acompanhamento-frequencias`
**Recurso**: `gestao-academica.acompanhamento-frequencias`

## Estrutura da tela

```text
PageContainer (maxWidth="dashboard")
├── PageHeader
│   ├── title: "Acompanhamento de Frequências"
│   ├── description: "Consulte a frequência da turma e de cada aluno"
│   └── icon: Activity
├── PageSection (compact, title="Filtros")
│   └── Unidade Escolar* · Ano Letivo* · Turma* · Aluno (opcional)
└── PageSection (flush, title="Acompanhamento", actions=<Voltar | Filtro Período>)
    ├── [sem aluno] Filtro Período + TabelaTurma
    └── [com aluno] ResumoAluno + TabelaDisciplinas (com Filtro Período) + TabelaMeses
```

\* Unidade Escolar visível somente para superadmin.

## Card de Filtros

| Campo | Tipo | Regras |
|-------|------|--------|
| Unidade Escolar | `Select` | somente superadmin; placeholder "Selecione a unidade escolar"; auto-seleciona quando há 1 escola |
| Ano Letivo | `Select` | obrigatório; pré-selecionado com `status = 'ativo'`; recarrega turmas/alunos |
| Turma | `Select` | obrigatório; lista apenas o nome da turma (sem etapa de ensino); placeholder "Selecione a turma" |
| Aluno | `Popover` + `Command` | opcional; busca por nome/CPF; botão "Limpar" dentro do campo; placeholder "Todos os alunos" |

- Mudança de escola/ano limpa turma, aluno e mês.
- Mudança de turma limpa aluno e mês.
- A tela só carrega dados com ano + turma preenchidos.
- Operador de escola não vê o campo Unidade Escolar.

## Filtro Período

- `Select` com título visível "Período".
- Visão da turma: no cabeçalho (`actions`) do card de Acompanhamento.
- Visão individual de Aula Dada: no cabeçalho do subcard Por disciplina.
- Visão individual de Dia Letivo: não exibido.
- Opções: "Ano inteiro" (padrão) + meses do ano letivo (rótulos `MesRef.label`).
- Altera somente:
  - `TabelaDisciplinas` na visão individual;
  - colunas de `TabelaTurma` na visão da turma.
- Não altera `ResumoAluno` nem `TabelaMeses`.
- Durante a troca, a tabela afetada exibe esqueleto de carregamento e o `Select` fica desabilitado até concluir.

## Cabeçalho do card

- Sem aluno: título "Acompanhamento" + Filtro Período.
- Com aluno: título "Acompanhamento" + botão "Voltar" (retorna à visão da turma); sem badges de ano, turma, aluno ou período.

## Bloco 1 — Resumo do Aluno

Visível apenas com aluno selecionado.

- Percentual total em destaque (`text-[36px] font-bold tabular-nums`), com cor semântica:
  - `text-success` ≥ frequência mínima do método;
  - `text-destructive` < mínima;
  - `text-muted-foreground` + "Sem registros" quando `percentual = null`.
- Três métricas: Aulas/Dias lançados, Presenças, Faltas (sem o KPI de faltas justificadas).
- Tooltip no percentual: "Presenças ÷ aulas ou dias lançados. Faltas justificadas abonadas contam como presença."
- `aria-live="polite"` no valor.

## Bloco 2 — Por disciplina

Visível apenas em turma `por_aula`, com aluno selecionado.

| Coluna | Conteúdo |
|--------|----------|
| Disciplina | nome; `font-medium text-foreground` |
| Aulas lançadas | inteiro `tabular-nums` |
| Presenças | inteiro |
| Faltas | inteiro (inclui FJ não abonada) |
| % de frequência | inteiro + `%`; "Sem registros" quando `percentual = null` |

- Linha "Sem disciplina" quando houver registros sem disciplina resolvível.
- Linha de total ao final, com `bg-muted/40 font-semibold`; o `%` do total fica vermelho quando abaixo da frequência mínima.
- Disciplina sem lançamentos: todas as células numéricas mostram "Sem registros" (não 0%).
- Disciplina abaixo da frequência mínima do método: ícone `AlertTriangle` vermelho + faltas e % em vermelho.
- Filtro Período no cabeçalho do subcard; durante a troca, o corpo exibe esqueleto de carregamento no lugar das linhas.
- Em `<md`: cartões por disciplina com nome no topo e métricas em grade 2×2; total em cartão destacado, com `%` vermelho quando abaixo da mínima.
- Com mês selecionado, o subtítulo do bloco indica o mês e o total reflete o mês.

## Bloco 3 — Por mês

Visível com aluno selecionado, nos dois critérios.

| Coluna | Conteúdo |
|--------|----------|
| Mês | `MesRef.label` |
| Aulas/Dias lançados | "Aulas lançadas" (`por_aula`) ou "Dias lançados" (`por_dia`) |
| Presenças | inteiro |
| Faltas | inteiro |
| % de frequência | inteiro + `%` ou "Sem registros" |

- Uma linha por mês do ano letivo, em ordem cronológica.
- Meses sem lançamentos: "Sem registros" nas contagens e no percentual.
- Mês abaixo da frequência mínima do método: ícone `AlertTriangle` vermelho + faltas e % em vermelho.
- Linha de total ao final (`bg-muted/40 font-semibold`) com a soma dos lançamentos, presenças e faltas e percentual = presenças ÷ lançamentos do total (não é a média das porcentagens mensais); `%` do total vermelho quando abaixo da mínima.
- O bloco não reage ao filtro Período; o subtítulo indica "Ano letivo".
- Em `<md`: cartões por mês e cartão de total.
- A linha de total coincide com o `Resumo` (validado no quickstart).

## Visão da Turma (sem aluno)

- Uma única tabela: **Aluno · % total · Faltas**.
- Nome é `Button variant="link"` (teclado: Enter/Espaço), abre a visão individual atualizando o filtro Aluno.
- Aluno abaixo da frequência mínima do método: ícone `AlertTriangle` vermelho junto ao nome e `% total` em vermelho.
- Aluno sem lançamentos: "Sem registros" nas duas colunas numéricas.
- Paginação 10/página com `<Pagination>`; contador "Mostrando X a Y de Z".
- Ordem alfabética por nome.
- Em `<md`: cartões com nome, % e faltas; toque no nome abre o aluno.
- Não exibe os blocos Por disciplina nem Por mês; durante a troca de período, exibe esqueleto de carregamento no lugar das linhas.

## Estados

| Estado | Condição | Exibição |
|--------|----------|----------|
| `sem_escola` | superadmin sem unidade | `EmptyState` "Selecione a unidade escolar" |
| `sem_turma` | ano/turma não preenchidos | `EmptyState` "Selecione o ano letivo e a turma" |
| `turma_sem_alunos` | turma sem matrículas no ano | `EmptyState` "A turma não possui alunos" |
| `turma_sem_registros` | nenhum lançamento válido no ano | `EmptyState` "Ainda não há registros de frequência para esta turma neste ano letivo." |
| `aluno_sem_registros` | aluno sem lançamentos no recorte | bloco com "Sem registros" (não substitui o card) |
| `filtro_sem_resultado` | busca de aluno sem correspondência | "Nenhum aluno encontrado para a busca" dentro do filtro |
| `carregando` | primeira carga | skeleton de filtros + card |
| `carregando_tabela` | troca de período | esqueleto no corpo da tabela afetada (disciplinas ou turma), sem dados antigos |
| `erro` | falha de consulta | `toast.error` + `EmptyState` "Não foi possível carregar o acompanhamento" com "Tentar novamente" |

## Responsividade

- `PageContainer maxWidth="dashboard"`.
- Grade de filtros: `grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`.
- Tabelas: `hidden md:block`; cartões: `md:hidden`.
- Nenhuma rolagem horizontal em 320–1440 px.
- Áreas de toque ≥ 44 px no celular (selects, botões, nome do aluno).
- Números com `tabular-nums`; nomes truncados com `truncate` + `title`.

## Acessibilidade

- `aria-label` nos selects ("Ano letivo", "Turma", "Período", "Aluno").
- Nome do aluno como botão focável; foco visível.
- `aria-live="polite"` no percentual, nos esqueletos de carregamento e nas mensagens de estado.
- "Sem registros" é texto, não apenas cor.
- Ícone de atenção acompanhado de `sr-only` "Abaixo da frequência mínima" e `title`.
- Tooltip do percentual acessível por teclado (`TooltipTrigger` focável).
- Cabeçalhos de tabela com `scope="col"` (padrão shadcn `TableHead`).

## Regras visuais

- Somente tokens do Design System (zero hexadecimal).
- Percentual: 36 px em desktop e 28 px em mobile, `font-bold tabular-nums`.
- Títulos de bloco: `text-[18px] font-semibold` (sans) ou `font-display text-[20px]` quando `PageSection`.
- Cabeçalhos de tabela: `bg-muted text-foreground uppercase text-[11px] tracking-wider`.
- Linhas alternadas: `bg-muted/20`.
- Total: `bg-muted/40 font-semibold border-t border-border`.
