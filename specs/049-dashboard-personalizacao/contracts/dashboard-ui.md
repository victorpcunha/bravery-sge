# Contracts: Dashboard — Aba Fixa, Cabeçalho Enxuto e Personalização por Profissional

**Feature**: `specs/049-dashboard-personalizacao/spec.md`

**Date**: 2026-12-09

**Tipo de contrato**: Server Actions, funções SQL de agregação e contrato de UI (abas, visualizações, permissões e estados). Não há API pública HTTP nova.

---

## 1. Server Actions

Todas as actions ficam em `src/lib/actions/dashboard.ts` (`'use server'`), usam `getSupabaseAdmin()` e validam escopo de escola/ano no servidor.

### 1.1 `getDashboardData(schoolId, pessoaId)`

```ts
export async function getDashboardData(
  schoolId: string | null,
  pessoaId: string | null
): Promise<DashboardData>
```

**Entrada**:
- `schoolId`: escola selecionada. Obrigatório para profissional comum; para superadmin, `null` significa "nenhuma escola selecionada".
- `pessoaId`: pessoa autenticada, usada para resolver permissões no servidor. `null` em setup.

**Comportamento**:
1. Se `schoolId` for nulo, retorna DTO vazio (`anoLetivo: null`, listas vazias, KPIs 0).
2. Resolve o ano letivo ativo (`status = 'ativo'`) da escola. Sem ano ativo, retorna dados vazios e `anoLetivo: null`.
3. Resolve permissões (`people.is_super_admin` ou `getPermissoesPorPessoa`). Sem `pessoaId`, preserva o modo setup (permissões liberadas), como `usePermissoes`.
4. Executa em paralelo:
   - `rpc('dashboard_kpis', { p_school_id, p_ano_letivo_id })`
   - `rpc('dashboard_alunos_por_etapa', ...)`
   - `rpc('dashboard_aniversariantes', { ..., p_mes: mês atual })`
   - `rpc('dashboard_ocupacao_por_turma', ...)`
   - queries de Tipo, Deficiência, Transtorno, Turno (com filtro de ano)
   - `getRiscoEvasao(...)` (ver §1.4)
   - Turmas sem Professor (com filtro de ano)
5. Grupos sem permissão retornam vazio:
   - sem `gestao-academica.matriculas`: KPIs de alunos/matrículas, aniversariantes, gráficos de alunos e ocupação (parte de matrículas);
   - sem `gestao-turmas.turmas`: KPIs de docentes/turmas, ocupação, risco, turmas sem professor;
   - sem `gestao-pedagogica.diario-classe`: risco de evasão.
6. Nunca lança erro de permissão para a página; retorna vazio. Erros de banco são propagados para a UI tratar com estado de erro.

**Saída**: `DashboardData` (ver `data-model.md` §4.1).

**Invariantes**:
- Todos os dados são filtrados por `school_id` e `ano_letivo_id`.
- Nenhum dado de outra escola é retornado.
- Superadmin sem escola não recebe dados.

---

### 1.2 `getDashboardPreferencias(pessoaId)`

```ts
export async function getDashboardPreferencias(
  pessoaId: string | null
): Promise<Record<string, boolean>>
```

**Comportamento**:
- `pessoaId` nulo → `{}`.
- Consulta `dashboard_preferencias` por `pessoa_id`.
- Retorna `{ [visualizacao_id]: ativo }`.
- Ausência de linha não é preenchida; o cliente aplica `defaultActive`.

**Erros**: falha de banco é propagada; a página usa `{}` (tudo ativo) e registra o erro no console, sem bloquear o Dashboard.

---

### 1.3 `salvarDashboardPreferencias(pessoaId, itens)`

```ts
export type DashboardPreferenciaInput = {
  visualizacaoId: string
  ativo: boolean
}

export async function salvarDashboardPreferencias(
  pessoaId: string | null,
  itens: DashboardPreferenciaInput[]
): Promise<{ ok: true }>
```

**Validações server-side**:
- `pessoaId` deve existir em `people`.
- `itens` deve ser um array; máximo = quantidade de visualizações do registry.
- Cada `visualizacaoId` deve existir no registry; itens desconhecidos são rejeitados.
- `ativo` deve ser booleano.
- A gravação é sempre para o `pessoaId` recebido; o cliente não escolhe outro profissional.

**Persistência**:
- `upsert` em `dashboard_preferencias` com `onConflict: 'pessoa_id,visualizacao_id'`.
- Grava apenas os itens enviados. Itens ausentes permanecem com o padrão.
- `revalidatePath('/')` após sucesso.

**Resposta**: `{ ok: true }`. Erros são lançados para o modal manter as pendências.

---

### 1.4 `getRiscoEvasao(schoolId, anoLetivoId, permissaoDiario)`

Função interna (não exportada como action pública) usada por `getDashboardData`.

**Passos**:
1. Buscar turmas ativas da escola/ano (`id, nome, etapa_ensino_id`).
2. Resolver o critério de cada turma pela matriz da etapa → método (`criterio_frequencia = 'por_aula' | 'por_dia'`; default `por_dia`).
3. Buscar matrículas ativas (`aluno_id, turma_id, data_matricula, data_saida`).
4. Separar turmas por critério.
5. `por_dia`: consultar `academico_frequencias_dia` em lote (`turma_id`, `aluno_id`, `status`, `dia_letivo`).
6. `por_aula`: obter `quadro_aulas.id` ativos das turmas, chamar `carregarHorariosAtivosPorQuadro` uma vez, consultar `academico_frequencias_aula` em lote (`turma_id`, `aluno_id`, `status`, `horario_id`, `data_aula`).
7. Filtrar registros pela janela `data_matricula`/`data_saida` de cada aluno e, em `por_aula`, por `horario_id` ativo.
8. Acumular com `acumularRegistrosFrequencia` (mesma regra do Boletim).
9. Para cada aluno com `total > 0`, calcular `taxa = faltas / total`; se `taxa > 0.25`, contar em `alunosBaixaFrequencia`.
10. Retornar apenas turmas com pelo menos 1 aluno em risco, ordenadas por `alunosBaixaFrequencia` desc, limitadas a 10.

**Saída**: `DashboardData['riscoEvasao']`.

---

## 2. Contrato do registry (`src/lib/dashboard-config.ts`)

```ts
export type DashboardTabId = 'visao-geral' | 'academico' | 'alertas'

export type DashboardPermission = {
  recurso: string
  label: string
}

export type DashboardVisualization = {
  id: string
  tabId: DashboardTabId
  label: string
  description: string
  type: 'kpi' | 'card' | 'chart'
  defaultActive: boolean
  permissions: DashboardPermission[]
  tooltip: string
}

export type DashboardTabDefinition = {
  id: DashboardTabId
  label: string
  order: number
  visualizations: DashboardVisualization[]
}

export const DASHBOARD_TABS: DashboardTabDefinition[]
export const DASHBOARD_VISUALIZATIONS: DashboardVisualization[]
export const DASHBOARD_VISUALIZATION_IDS: ReadonlySet<string>
```

**Regras**:
- `DASHBOARD_TABS` é a única fonte para as abas do Dashboard e do modal.
- `DASHBOARD_VISUALIZATIONS` é a concatenação das visualizações de todas as abas.
- Nenhum ID pode se repetir.
- `defaultActive` é `true` nesta feature; novas visualizações entram ativas.
- `permissions` usa os recursos existentes; a visualização só aparece se **todos** forem permitidos.

**IDs canônicos**: ver `data-model.md` §3.2.

---

## 3. Contrato de UI

### 3.1 Abas do Dashboard

- Abas: `Visão Geral`, `Acadêmico`, `Alertas` (ordem do registry).
- A aba `Frequência` não existe.
- A lista renderizada no Dashboard e no modal vem de `DASHBOARD_TABS`.
- URL `?tab=frequencia` cai na primeira aba válida (comportamento do `ModernTabs`).

### 3.2 Modal de Configuração

| Elemento | Contrato |
|---|---|
| Abertura | Botão "Configuração do Dashboard" no cabeçalho |
| Abas | Uma `TabsTrigger` por `DASHBOARD_TABS`, na ordem |
| Item | Label + descrição + pill Ativo/Inativo |
| Pill ativa | Texto "Ativo", preenchimento primário, ícone `Check`, `aria-pressed=true` |
| Pill inativa | Texto "Inativo", fundo neutro, `aria-pressed=false` |
| Item bloqueado | Pill desabilitada com `Lock` e tooltip "Requer acesso a {label}"; não altera |
| Pendências | Estado local único (`draft`) compartilhado entre abas |
| Salvar | Persiste todo o `draft`; toast de sucesso; fecha |
| Cancelar | Descarta o `draft`; fecha; nada é persistido |
| Falha | Mantém o modal aberto, pendências preservadas, toast de erro |
| Responsivo | `max-h-[90vh]`, corpo rolável, abas roláveis no mobile |

### 3.3 Visibilidade de uma visualização

```text
visível = (preferencia[id] ?? defaultActive) && permissao[id]
```

- `permissao[id] = permissions.every(p => pode.visualizar(p.recurso))`.
- Superadmin: `permissao[id] = true`.
- Setup (sem pessoa): `permissao[id] = true` (comportamento atual).
- Se a aba não tiver nenhuma visualização visível, exibir `EmptyState` com ação para abrir a configuração.

### 3.4 Cabeçalho

| Elemento | Contrato |
|---|---|
| Container | `<header>` sem card, sem sombra, sem fundo lilás; `border-b border-border pb-5 mb-6` |
| Data | Texto uppercase, `text-[13px] text-muted-foreground` |
| Saudação | "Olá, {nomeCompleto}" com o nome em `text-primary`; `text-[28px] font-display font-bold` |
| Escola | Nome em `text-[18px] font-semibold text-foreground` (destaque sobre o ano) |
| Ano letivo | "Ano letivo {descricao}" em `text-[15px] text-muted-foreground`; sem ano → aviso |
| Configuração | `Button variant="outline"` com `Settings2` + "Configuração do Dashboard"; `min-h-[44px]` |
| Superadmin | `Select` de Unidade Escolar ao lado do botão |
| Escola única | Sem `Select` |
| Atalhos | Nenhum dos quatro atalhos antigos |

### 3.5 Faixa de KPIs

- Um único contêiner `bg-card border border-border rounded-xl shadow-xs`.
- `grid grid-cols-2 lg:grid-cols-4 gap-px bg-border`.
- Cada célula `bg-card p-4 sm:p-5`, com ícone, valor `text-[28px] font-bold tabular-nums`, label e info tooltip.
- Ordem: Alunos, Matrículas Ativas, Docentes, Turmas Ativas.
- KPIs desativados não renderizam; a faixa se ajusta às colunas restantes.
- Tooltips:
  - Alunos: definição aprovada (pessoas distintas com matrícula ativa, uma vez).
  - Matrículas Ativas: matrículas ativas no ano; aluno com mais de uma conta em cada.
  - Docentes: profissionais distintos com pelo menos uma turma ativa.
  - Turmas Ativas: turmas ativas no ano.

### 3.6 Aniversariantes

- Card mostra no máximo 5, ordenados pelo dia.
- "Ver todos" visível quando há pelo menos 1 aniversariante.
- Modal: nome, turma, data (dd/mm); busca por nome; ordenação por dia (asc/desc).
- Busca sem resultado: `EmptyState` "Nenhum aniversariante encontrado para esta busca".
- Sem aniversariantes no mês: `EmptyState` "Nenhum aniversariante este mês".

### 3.7 Gráficos

| Gráfico | Cor | Tooltip de informação |
|---|---|---|
| Alunos por Etapa | `var(--primary)` | Matrículas curriculares ativas; exclusão de AEE/complementares; explicação da diferença para o KPI |
| Alunos por Tipo de Turma | `var(--primary)` | Alunos ativos por tipo, uma vez por tipo |
| Alunos por Deficiência | `var(--primary)` | Alunos ativos com cada condição; pode haver mais de uma |
| Alunos por Transtorno | `var(--primary)` | Alunos ativos com cada transtorno; pode haver mais de um |
| Alunos por Turno | `var(--primary)` com opacidade por fatia | Alunos ativos por turno da turma |
| Ocupação por Turma | cores semânticas por faixa | Matrículas ativas ÷ capacidade da turma |

- Todos os gráficos de barras: sem `linearGradient`; `fill="var(--primary)"`.
- O gráfico de ocupação: sem `<Legend>` "taxa"; legenda semântica com `mt-4`; domínio X dinâmico (`max(120, dataMax arredondado)`).
- Cada gráfico tem `ChartInfoTooltip` no `CardHeader` (ícone `Info`, `aria-label="Sobre este gráfico"`).

---

## 4. Contrato de abas internas

| Regra | Contrato |
|---|---|
| Aba inicial | Dashboard (`HOME_MODULE`) sempre presente |
| Fechamento | Dashboard não tem botão X; `closeTab(HOME_MODULE)` é no-op |
| Limite | 6 abas de trabalho + Dashboard = 7 |
| Excesso | 7ª aba de trabalho bloqueada com toast "Limite de 6 abas de trabalho atingido. Feche uma aba para abrir outra." |
| Reabertura | Clicar no Dashboard foca a aba existente |
| Última aba | Fechar todas as abas de trabalho mantém o Dashboard |
| Sub-telas | Empilhamento por módulo preservado |

---

## 5. Contrato das funções SQL

As assinaturas e o DDL estão em `data-model.md` §2. Resumo:

| Função | Retorno |
|---|---|
| `dashboard_kpis(school, ano)` | `alunos, matriculas, docentes, turmas` |
| `dashboard_alunos_por_etapa(school, ano)` | `etapa, quantidade` |
| `dashboard_aniversariantes(school, ano, mes)` | `aluno_id, nome, turma, data_nascimento` |
| `dashboard_ocupacao_por_turma(school, ano)` | `turma, capacidade, matriculas` |

**Pré-requisito**: aplicar `supabase-migrations/dashboard_personalizacao.sql` no SQL Editor antes de usar o Dashboard.
