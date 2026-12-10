-- ============================================
-- BRAVERY SGE - Dashboard: preferências e agregações
-- Feature: 049-dashboard-personalizacao
-- Aplicar via SQL Editor do Supabase antes de usar o Dashboard.
-- ============================================

-- 1. Preferência individual de visualização do Dashboard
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

DROP TRIGGER IF EXISTS dashboard_preferencias_updated_at ON dashboard_preferencias;
CREATE TRIGGER dashboard_preferencias_updated_at
BEFORE UPDATE ON dashboard_preferencias
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- Acesso somente via Server Actions (service_role). Sem policies para anon/authenticated.
ALTER TABLE dashboard_preferencias ENABLE ROW LEVEL SECURITY;

-- 2. KPIs da faixa única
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

-- 3. Alunos por etapa (matrículas curriculares ativas)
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

-- 4. Aniversariantes do mês (um aluno por linha, prefere matrícula curricular)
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

-- 5. Ocupação por turma (capacidade x matrículas ativas)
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

COMMENT ON TABLE dashboard_preferencias IS 'Preferência individual de exibição das visualizações do Dashboard';
COMMENT ON FUNCTION dashboard_kpis(UUID, UUID) IS 'KPIs do Dashboard: alunos distintos, matrículas, docentes distintos e turmas ativas';
COMMENT ON FUNCTION dashboard_alunos_por_etapa(UUID, UUID) IS 'Matrículas curriculares ativas agrupadas por etapa';
COMMENT ON FUNCTION dashboard_aniversariantes(UUID, UUID, INT) IS 'Aniversariantes do mês com matrícula ativa, um por aluno';
COMMENT ON FUNCTION dashboard_ocupacao_por_turma(UUID, UUID) IS 'Capacidade e matrículas ativas por turma ativa';
