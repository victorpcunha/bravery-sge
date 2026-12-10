# Data Model: Dashboard — Aba Fixa, Cabeçalho Enxuto e Personalização por Profissional

**Feature**: `specs/049-dashboard-personalizacao/spec.md`

**Date**: 2026-12-09

**Escopo**: uma tabela nova (`dashboard_preferencias`), quatro funções SQL de agregação e os DTOs derivados usados pela UI. Nenhuma tabela/coluna existente é alterada.

---

## 1. Entidade persistida nova

### 1.1 `dashboard_preferencias`

Preferência individual de exibição de uma visualização do Dashboard.

| Campo | Tipo | Regras |
|---|---|---|
| `id` | `UUID` | PK, `DEFAULT gen_random_uuid()` |
| `pessoa_id` | `UUID` | `NOT NULL`, FK `people(id) ON DELETE CASCADE` |
| `visualizacao_id` | `VARCHAR(120)` | `NOT NULL`; deve existir no registry `DASHBOARD_VISUALIZATIONS` |
| `ativo` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` |
| `created_at` | `TIMESTAMPTZ` | `DEFAULT NOW() NOT NULL` |
| `updated_at` | `TIMESTAMPTZ` | `DEFAULT NOW() NOT NULL`, trigger `update_updated_at_column()` |

**Chave única**: `UNIQUE (pessoa_id, visualizacao_id)`.

**Índice**: `idx_dashboard_pref_pessoa (pessoa_id)`.

**Escopo**: individual e global por profissional (decisão de produto). Não há `school_id` na chave; a mesma preferência acompanha o profissional em todas as escolas.

**RLS**: habilitado. Sem policies para `anon`/`authenticated`; o acesso ocorre exclusivamente pelas Server Actions com `service_role`, que ignora RLS.

**Semântica de ausência**: se não existir linha para `(pessoa_id, visualizacao_id)`, vale o padrão da visualização (`defaultActive` no registry; ativo por padrão). Isso garante "nunca configurou = tudo ativo" e "visualização futura = ativa".

### 1.2 DDL

```sql
CREATE TABLE IF NOT EXISTS dashboard_preferencias (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pessoa_id UUID NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  visualizacao_id VARCHAR(120) NOT NULL,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  UNIQUE (pessoa_id, visualizacao_id)
);

CREATE INDEX IF NOT EXISTS idx_dashboard_pref_pessoa
  ON dashboard_preferencias(pessoa_id);

CREATE TRIGGER dashboard_preferencias_updated_at
BEFORE UPDATE ON dashboard_preferencias
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE dashboard_preferencias ENABLE ROW LEVEL SECURITY;
```

---

## 2. Funções SQL de agregação

As funções são `STABLE`, recebem `school_id` e `ano_letivo_id` e são chamadas via `supabase.rpc(...)` pela action `getDashboardData`. Elas usam `service_role` (bypass de RLS) no contexto das Server Actions.

### 2.1 `dashboard_kpis(p_school_id UUID, p_ano_letivo_id UUID)`

Retorna uma linha com os quatro KPIs da faixa única.

| Campo | Definição |
|---|---|
| `alunos` | `COUNT(DISTINCT m.aluno_id)` em `academico_matriculas` com `ativo = TRUE`, `situacao = 'Ativo'`, escola e ano. Inclui AEE/Atividades Complementares; cada pessoa conta uma vez. |
| `matriculas` | `COUNT(*)` nas mesmas condições. Cada matrícula conta individualmente. |
| `docentes` | `COUNT(DISTINCT tp.person_id)` em `turmas_profissionais` com `tp.ativo = TRUE`, join em `turmas` com `t.ativo = TRUE`, escola e ano. |
| `turmas` | `COUNT(*)` em `turmas` com `ativo = TRUE`, escola e ano. |

```sql
CREATE OR REPLACE FUNCTION dashboard_kpis(
  p_school_id UUID,
  p_ano_letivo_id UUID
)
RETURNS TABLE (
  alunos BIGINT,
  matriculas BIGINT,
  docentes BIGINT,
  turmas BIGINT
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    (
      SELECT COUNT(DISTINCT m.aluno_id)::BIGINT
      FROM academico_matriculas m
      WHERE m.school_id = p_school_id
        AND m.ano_letivo_id = p_ano_letivo_id
        AND m.ativo = TRUE
        AND m.situacao = 'Ativo'
    ),
    (
      SELECT COUNT(*)::BIGINT
      FROM academico_matriculas m
      WHERE m.school_id = p_school_id
        AND m.ano_letivo_id = p_ano_letivo_id
        AND m.ativo = TRUE
        AND m.situacao = 'Ativo'
    ),
    (
      SELECT COUNT(DISTINCT tp.person_id)::BIGINT
      FROM turmas_profissionais tp
      JOIN turmas t ON t.id = tp.turma_id
      WHERE t.school_id = p_school_id
        AND t.ano_letivo_id = p_ano_letivo_id
        AND t.ativo = TRUE
        AND tp.ativo = TRUE
    ),
    (
      SELECT COUNT(*)::BIGINT
      FROM turmas t
      WHERE t.school_id = p_school_id
        AND t.ano_letivo_id = p_ano_letivo_id
        AND t.ativo = TRUE
    );
$$;
```

### 2.2 `dashboard_alunos_por_etapa(p_school_id UUID, p_ano_letivo_id UUID)`

Conta **matrículas curriculares ativas** agrupadas por etapa. Exclui vínculos sem etapa (AEE/Atividades Complementares), garantindo que a soma das barras seja exatamente o total de matrículas curriculares ativas da escola/ano.

```sql
CREATE OR REPLACE FUNCTION dashboard_alunos_por_etapa(
  p_school_id UUID,
  p_ano_letivo_id UUID
)
RETURNS TABLE (
  etapa TEXT,
  quantidade BIGINT
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    e.etapa_nome::TEXT,
    COUNT(*)::BIGINT
  FROM academico_matriculas m
  JOIN academico_etapas_ensino e ON e.id = m.etapa_ensino_id
  WHERE m.school_id = p_school_id
    AND m.ano_letivo_id = p_ano_letivo_id
    AND m.ativo = TRUE
    AND m.situacao = 'Ativo'
    AND m.etapa_ensino_id IS NOT NULL
  GROUP BY e.etapa_nome
  ORDER BY COUNT(*) DESC;
$$;
```

### 2.3 `dashboard_aniversariantes(p_school_id UUID, p_ano_letivo_id UUID, p_mes INT)`

Retorna a lista completa de alunos com matrícula ativa no ano e aniversário no mês. Deduplica por aluno, preferindo a matrícula curricular (etapa preenchida) e a mais recente.

```sql
CREATE OR REPLACE FUNCTION dashboard_aniversariantes(
  p_school_id UUID,
  p_ano_letivo_id UUID,
  p_mes INT
)
RETURNS TABLE (
  aluno_id UUID,
  nome TEXT,
  turma TEXT,
  data_nascimento DATE
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    sub.aluno_id,
    sub.nome,
    sub.turma,
    sub.data_nascimento
  FROM (
    SELECT DISTINCT ON (p.id)
      p.id AS aluno_id,
      p.nome_completo::TEXT AS nome,
      t.nome::TEXT AS turma,
      p.data_nascimento
    FROM academico_matriculas m
    JOIN people p ON p.id = m.aluno_id
    JOIN turmas t ON t.id = m.turma_id
    WHERE m.school_id = p_school_id
      AND m.ano_letivo_id = p_ano_letivo_id
      AND m.ativo = TRUE
      AND m.situacao = 'Ativo'
      AND p.data_nascimento IS NOT NULL
      AND EXTRACT(MONTH FROM p.data_nascimento) = p_mes
    ORDER BY
      p.id,
      (m.etapa_ensino_id IS NOT NULL) DESC,
      m.data_matricula DESC
  ) sub
  ORDER BY
    EXTRACT(DAY FROM sub.data_nascimento),
    sub.nome;
$$;
```

### 2.4 `dashboard_ocupacao_por_turma(p_school_id UUID, p_ano_letivo_id UUID)`

Retorna capacidade e matrículas ativas por turma ativa. O card de Taxa de Ocupação é calculado pela soma em memória.

```sql
CREATE OR REPLACE FUNCTION dashboard_ocupacao_por_turma(
  p_school_id UUID,
  p_ano_letivo_id UUID
)
RETURNS TABLE (
  turma TEXT,
  capacidade INTEGER,
  matriculas BIGINT
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    t.nome::TEXT,
    t.capacidade_alunos,
    COUNT(m.id)::BIGINT
  FROM turmas t
  LEFT JOIN academico_matriculas m
    ON m.turma_id = t.id
   AND m.ano_letivo_id = p_ano_letivo_id
   AND m.ativo = TRUE
   AND m.situacao = 'Ativo'
  WHERE t.school_id = p_school_id
    AND t.ano_letivo_id = p_ano_letivo_id
    AND t.ativo = TRUE
  GROUP BY t.id, t.nome, t.capacidade_alunos
  ORDER BY
    CASE
      WHEN t.capacidade_alunos > 0
        THEN COUNT(m.id)::NUMERIC / t.capacidade_alunos
      ELSE 0
    END DESC;
$$;
```

---

## 3. Entidades de definição (código, não persistidas)

### 3.1 `DashboardTabDefinition`

| Campo | Tipo | Uso |
|---|---|---|
| `id` | `'visao-geral' \| 'academico' \| 'alertas'` | Valor da aba no Dashboard e no modal |
| `label` | `string` | Rótulo exibido nas duas telas |
| `order` | `number` | Ordem canônica |
| `visualizations` | `DashboardVisualization[]` | Itens configuráveis da aba |

### 3.2 `DashboardVisualization`

| Campo | Tipo | Uso |
|---|---|---|
| `id` | `string` | Chave persistida em `visualizacao_id`; único no registry |
| `tabId` | `DashboardTabId` | Aba de origem |
| `label` | `string` | Nome no modal e título do item |
| `description` | `string` | Texto curto no modal |
| `type` | `'kpi' \| 'card' \| 'chart'` | Categoria |
| `defaultActive` | `boolean` | Padrão para ausência de linha (true nesta feature) |
| `permissions` | `{ recurso: string; label: string }[]` | Recursos necessários (todos) |
| `tooltip` | `string` | Texto do ícone de informação (KPI/gráfico) |

**IDs canônicos**:
- Visão Geral: `visao-geral.alunos`, `visao-geral.matriculas`, `visao-geral.docentes`, `visao-geral.turmas`, `visao-geral.aniversariantes`, `visao-geral.ocupacao-card`, `visao-geral.ocupacao-turma`.
- Acadêmico: `academico.alunos-etapa`, `academico.alunos-tipo`, `academico.alunos-deficiencia`, `academico.alunos-transtorno`, `academico.alunos-turno`.
- Alertas: `alertas.risco-evasao`, `alertas.turmas-sem-professor`.

**Mapeamento de permissões**: o da spec (seção "Mapeamento de permissões por visualização"). Todos usam a ação `visualizar`.

---

## 4. DTOs derivados da action

### 4.1 `DashboardData`

```ts
export type DashboardData = {
  alunos: number
  matriculas: number
  docentes: number
  turmas: number
  anoLetivo: { id: string; descricao: string } | null

  alunosPorEtapa: { etapa: string; quantidade: number }[]
  alunosPorTipoTurma: { tipo: string; quantidade: number }[]
  alunosPorDeficiencia: { nome: string; quantidade: number }[]
  alunosPorTranstorno: { nome: string; quantidade: number }[]
  alunosPorTurno: { turno: string; quantidade: number }[]

  aniversariantes: { alunoId: string; nome: string; data: string; turma: string }[]
  ocupacao: { capacidadeTotal: number; matriculasAtivas: number }
  ocupacaoPorTurma: { turma: string; capacidade: number; matriculas: number }[]
  riscoEvasao: {
    turma: string
    totalAlunos: number
    alunosBaixaFrequencia: number
    percentualMedioFaltas: number
  }[]
  turmasSemProfessor: { turma: string; disciplinas: string[] }[]
}
```

**Removidos**: `frequenciaMedia` e `frequenciaPorTurma` (a aba Frequência deixa de existir).

### 4.2 `DashboardPreferencias`

```ts
export type DashboardPreferencias = Record<string, boolean>
```

Mapa `visualizacao_id → ativo`. Ausência da chave = `defaultActive`.

### 4.3 `DashboardPermissoes`

```ts
export type DashboardPermissoes = Record<string, boolean>
```

Mapa `visualizacao_id → permitido`. Calculado no cliente por `usePermissoes` e no servidor por `getPermissoesPorPessoa` + `people.is_super_admin`.

---

## 5. Regras de validação

| ID | Regra | Onde |
|---|---|---|
| V-01 | `visualizacao_id` deve pertencer ao registry; IDs desconhecidos são ignorados ou rejeitados | `salvarDashboardPreferencias` |
| V-02 | `ativo` deve ser booleano; o payload máximo é o tamanho do registry | `salvarDashboardPreferencias` |
| V-03 | `pessoa_id` deve existir em `people`; preferência é sempre da própria pessoa | `salvarDashboardPreferencias` / `getDashboardPreferencias` |
| V-04 | Ausência de linha = padrão ativo | Página e modal |
| V-05 | Permissão negada prevalece sobre preferência ativa | Página + action |
| V-06 | Visualização bloqueada não pode ser alterada no modal | `dashboard-config-dialog.tsx` |
| V-07 | Configuração não afeta outro profissional | Chave `pessoa_id` |
| V-08 | Ano letivo ativo é obrigatório para dados; sem ano, retorna vazio | `getDashboardData` |
| V-09 | Turmas com capacidade 0 não geram divisão por zero | Card/gráfico de ocupação |
| V-10 | Risco só considera alunos com `total > 0` lançamentos no período ativo | `getRiscoEvasao` |
| V-11 | Por aula: só horários ativos (grade + extras) entram | `carregarHorariosAtivosPorQuadro` |
| V-12 | `FJ` conta como presença e como falta, igual ao Boletim | `acumularRegistrosFrequencia` |

---

## 6. Transições de estado

### 6.1 Preferência

```text
[ausente] --(nunca configurou)--> padrão ativo
[ausente] --(usuário desativa e salva)--> ativo = false
[ativo=true] --(usuário desativa e salva)--> ativo=false
[ativo=false] --(usuário ativa e salva)--> ativo=true
[qualquer] --(Cancelar)--> permanece como estava
[qualquer] --(permissão revogada)--> oculta no Dashboard; valor persistido preservado
```

### 6.2 Abas

```text
login --> Dashboard (fixo, não fecha)
Dashboard + 6 abas de trabalho --> limite total (7)
tentativa de 7ª aba de trabalho --> bloqueio + mensagem
fechar última aba de trabalho --> Dashboard permanece
```

### 6.3 Risco de Evasão

```text
turma ativa no ano
  --> resolver critério (por_dia | por_aula)
  --> carregar frequência do período ativo do aluno
  --> acumular (P/FJ presença; F/FJ falta)
  --> taxa = faltas / total
  --> taxa > 25%? conta aluno em risco
  --> turma com ≥ 1 aluno em risco entra no alerta
```

---

## 7. Invariantes

- Nenhum dado acadêmico, de matrícula, de turma ou de frequência é alterado por esta feature.
- A soma de `dashboard_alunos_por_etapa` é sempre o total de matrículas curriculares ativas da escola/ano.
- `dashboard_kpis.alunos` é sempre ≤ `dashboard_kpis.matriculas` (pessoas distintas vs. matrículas).
- A configuração nunca concede acesso: só oculta ou mantém oculto.
- A remoção da aba Frequência não remove lançamentos nem altera o motor de frequência.
- O Dashboard permanece a primeira aba e nunca pode ser fechado.
