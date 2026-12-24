-- ============================================
-- BRAVERY SGE - Financeiro do Dashboard por período
-- Spec 058: Sessão Segura, Financeiro por Período e Expiração do Portal
-- Aplicar via SQL Editor do Supabase antes de usar o código.
-- ============================================

-- Índices de apoio à agregação
CREATE INDEX IF NOT EXISTS idx_fat_planos_school_ano_id
  ON faturamento_planos (school_id, ano_letivo_id, id);

CREATE INDEX IF NOT EXISTS idx_fat_mens_plano_situacao_venc
  ON faturamento_mensalidades (plano_id, situacao, vencimento)
  INCLUDE (valor, pago_em, competencia);

CREATE INDEX IF NOT EXISTS idx_fat_mens_plano_pago
  ON faturamento_mensalidades (plano_id, pago_em)
  INCLUDE (valor)
  WHERE situacao = 'pago';

CREATE INDEX IF NOT EXISTS idx_matriculas_school_ano_ativa
  ON academico_matriculas (school_id, ano_letivo_id, ativo, situacao)
  INCLUDE (aluno_id, turma_id);

CREATE INDEX IF NOT EXISTS idx_resp_aluno_financeiro_ativo
  ON responsavel_alunos (aluno_id, responsavel_financeiro)
  WHERE responsavel_financeiro = TRUE;

-- Classificação de tipo de cobrança espelhando src/lib/fatur.../classificarTipoCobranca
CREATE OR REPLACE FUNCTION classificar_tipo_cobranca(p_tipos JSONB)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_item TEXT;
  v_rotulo TEXT;
  v_codigo TEXT;
  v_categorias TEXT[] := ARRAY[]::TEXT[];
  v_rotulos TEXT[] := ARRAY[]::TEXT[];
  v_tipos JSONB := CASE
    WHEN p_tipos IS NULL THEN '[]'::jsonb
    WHEN jsonb_typeof(p_tipos) = 'array' THEN p_tipos
    ELSE jsonb_build_array(p_tipos #>> '{}')
  END;
BEGIN
  FOR v_item IN SELECT jsonb_array_elements_text(v_tipos) LOOP
    v_rotulo := trim(COALESCE(v_item, ''));
    v_rotulos := array_append(v_rotulos, lower(v_rotulo));
    v_codigo := CASE
      WHEN v_rotulo = 'Atividade Complementar' THEN '4'
      WHEN v_rotulo = 'Atendimento Educacional Especializado (AEE)' THEN '5'
      WHEN v_rotulo = 'Curricular' THEN '6'
      WHEN v_rotulo = 'Curricular com Atividade Complementar' THEN '9'
      WHEN v_rotulo ~ '^\d+$' THEN v_rotulo
      ELSE ''
    END;
    IF v_codigo IN ('6', '9') THEN
      v_categorias := array_append(v_categorias, 'curricular');
    ELSIF v_codigo = '5' THEN
      v_categorias := array_append(v_categorias, 'aee');
    ELSIF v_codigo = '4' THEN
      v_categorias := array_append(v_categorias, 'complementar');
    END IF;
  END LOOP;

  IF 'curricular' = ANY(v_categorias) THEN
    RETURN 'curricular';
  END IF;
  IF 'aee' = ANY(v_categorias) OR 'complementar' = ANY(v_categorias) THEN
    RETURN 'aee_complementar';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_rotulos) r WHERE r LIKE '%curricular%') THEN
    RETURN 'curricular';
  END IF;
  IF EXISTS (
    SELECT 1 FROM unnest(v_rotulos) r
     WHERE r LIKE '%aee%' OR r LIKE '%atendimento educacional%' OR r LIKE '%complementar%'
  ) THEN
    RETURN 'aee_complementar';
  END IF;
  RETURN 'curricular';
END;
$$;

CREATE OR REPLACE FUNCTION dashboard_financeiro_agregado(
  p_school_id UUID,
  p_ano_letivo_id UUID,
  p_mes_ref INT,
  p_tipo TEXT,
  p_hoje DATE
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ano INT;
  v_inicio DATE;
  v_fim DATE;
  v_tipo TEXT := CASE WHEN p_tipo IN ('curricular', 'aee_complementar') THEN p_tipo ELSE 'todas' END;
  v_resultado JSONB;
BEGIN
  SELECT
    COALESCE(
      NULLIF(substring(descricao FROM '[0-9]{4}'), '')::INT,
      EXTRACT(YEAR FROM data_inicio)::INT,
      EXTRACT(YEAR FROM p_hoje)::INT
    )
    INTO v_ano
    FROM academico_anos_letivos
   WHERE id = p_ano_letivo_id
     AND school_id = p_school_id
   LIMIT 1;

  IF v_ano IS NULL THEN
    RETURN NULL;
  END IF;

  IF p_mes_ref IS NOT NULL AND p_mes_ref BETWEEN 1 AND 12 THEN
    v_inicio := make_date(v_ano, p_mes_ref, 1);
    v_fim := (v_inicio + INTERVAL '1 month' - INTERVAL '1 day')::DATE;
  ELSE
    v_inicio := make_date(v_ano, 1, 1);
    v_fim := make_date(v_ano, 12, 31);
  END IF;

  WITH parcelas AS (
    SELECT
      m.id,
      m.plano_id,
      m.valor,
      m.vencimento,
      m.situacao,
      m.pago_em,
      m.competencia,
      classificar_tipo_cobranca(t.tipos_turma) AS tipo_cobranca,
      p.nome_completo::TEXT AS aluno_nome,
      t.nome::TEXT AS turma_nome,
      (m.vencimento BETWEEN v_inicio AND v_fim) AS no_periodo
    FROM faturamento_mensalidades m
    JOIN faturamento_planos fp ON fp.id = m.plano_id
    JOIN academico_matriculas am ON am.id = fp.matricula_id
    JOIN people p ON p.id = am.aluno_id
    LEFT JOIN turmas t ON t.id = am.turma_id
    WHERE fp.school_id = p_school_id
      AND fp.ano_letivo_id = p_ano_letivo_id
      AND m.situacao NOT IN ('cancelado', 'isento')
  ),
  filtradas AS (
    SELECT * FROM parcelas
     WHERE v_tipo = 'todas' OR tipo_cobranca = v_tipo
  ),
  k AS (
    SELECT
      round(COALESCE(SUM(valor) FILTER (
        WHERE situacao IN ('pendente', 'pago') AND no_periodo
      ), 0), 2) AS previsto,
      round(COALESCE(SUM(valor) FILTER (
        WHERE situacao = 'pago' AND pago_em BETWEEN v_inicio AND v_fim
      ), 0), 2) AS recebido,
      round(COALESCE(SUM(valor) FILTER (
        WHERE situacao = 'pendente' AND no_periodo AND vencimento >= p_hoje
      ), 0), 2) AS em_aberto,
      round(COALESCE(SUM(valor) FILTER (
        WHERE situacao = 'pendente' AND no_periodo AND vencimento < p_hoje
      ), 0), 2) AS vencido
    FROM filtradas
  ),
  serie AS (
    SELECT
      gs.mes,
      round(COALESCE(SUM(f.valor) FILTER (
        WHERE f.situacao IN ('pendente', 'pago')
          AND EXTRACT(YEAR FROM f.vencimento)::INT = v_ano
          AND EXTRACT(MONTH FROM f.vencimento)::INT = gs.mes
      ), 0), 2) AS previsto,
      round(COALESCE(SUM(f.valor) FILTER (
        WHERE f.situacao = 'pago'
          AND EXTRACT(YEAR FROM f.pago_em)::INT = v_ano
          AND EXTRACT(MONTH FROM f.pago_em)::INT = gs.mes
      ), 0), 2) AS recebido
    FROM generate_series(1, 12) AS gs(mes)
    LEFT JOIN filtradas f ON TRUE
    GROUP BY gs.mes
    ORDER BY gs.mes
  ),
  visao_tipos AS (
    SELECT * FROM (VALUES ('curricular'), ('aee_complementar')) AS vt(tipo)
  ),
  visao AS (
    SELECT
      vt.tipo,
      round(COALESCE(SUM(p.valor) FILTER (
        WHERE p.tipo_cobranca = vt.tipo AND p.situacao IN ('pendente', 'pago') AND p.no_periodo
      ), 0), 2) AS previsto,
      round(COALESCE(SUM(p.valor) FILTER (
        WHERE p.tipo_cobranca = vt.tipo AND p.situacao = 'pago' AND p.pago_em BETWEEN v_inicio AND v_fim
      ), 0), 2) AS recebido,
      round(COALESCE(SUM(p.valor) FILTER (
        WHERE p.tipo_cobranca = vt.tipo AND p.situacao = 'pendente' AND p.no_periodo AND p.vencimento < p_hoje
      ), 0), 2) AS vencido
    FROM visao_tipos vt
    LEFT JOIN parcelas p ON TRUE
    GROUP BY vt.tipo
  ),
  visao_json AS (
    SELECT
      jsonb_agg(
        jsonb_build_object(
          'tipo', tipo,
          'previstoPeriodo', previsto,
          'recebidoPeriodo', recebido,
          'vencido', vencido
        )
        ORDER BY CASE WHEN tipo = 'curricular' THEN 1 ELSE 2 END
      ) AS linhas,
      round(SUM(previsto), 2) AS total_previsto,
      round(SUM(recebido), 2) AS total_recebido,
      round(SUM(vencido), 2) AS total_vencido
    FROM visao
  ),
  vencidas AS (
    SELECT
      jsonb_agg(
        jsonb_build_object(
          'id', id,
          'aluno_nome', aluno_nome,
          'turma_nome', COALESCE(turma_nome, '—'),
          'tipo_cobranca', tipo_cobranca,
          'tipo_label', CASE WHEN tipo_cobranca = 'aee_complementar' THEN 'AEE e Complementares' ELSE 'Curricular' END,
          'valor', round(valor, 2),
          'vencimento', vencimento,
          'dias_atraso', GREATEST(1, (p_hoje - vencimento))
        ) ORDER BY vencimento, aluno_nome, id
      ) AS itens
    FROM (
      SELECT * FROM filtradas
       WHERE situacao = 'pendente' AND no_periodo AND vencimento < p_hoje
       ORDER BY vencimento, aluno_nome, id
       LIMIT 5
    ) v
  ),
  proximos AS (
    SELECT
      jsonb_agg(
        jsonb_build_object(
          'id', id,
          'aluno_nome', aluno_nome,
          'turma_nome', COALESCE(turma_nome, '—'),
          'tipo_cobranca', tipo_cobranca,
          'tipo_label', CASE WHEN tipo_cobranca = 'aee_complementar' THEN 'AEE e Complementares' ELSE 'Curricular' END,
          'valor', round(valor, 2),
          'vencimento', vencimento
        ) ORDER BY vencimento, aluno_nome, id
      ) AS itens
    FROM filtradas
    WHERE situacao = 'pendente'
      AND vencimento BETWEEN p_hoje AND p_hoje + 6
  ),
  pendencia AS (
    SELECT COUNT(*)::INT AS quantidade
    FROM (
      SELECT DISTINCT m.aluno_id
      FROM academico_matriculas m
      WHERE m.school_id = p_school_id
        AND m.ano_letivo_id = p_ano_letivo_id
        AND m.ativo = TRUE
        AND m.situacao = 'Ativo'
        AND NOT EXISTS (
          SELECT 1
          FROM responsavel_alunos ra
          JOIN people rp ON rp.id = ra.responsavel_id
          WHERE ra.aluno_id = m.aluno_id
            AND ra.responsavel_financeiro = TRUE
            AND COALESCE(rp.ativo, TRUE) = TRUE
        )
    ) sem_resp
  )
  SELECT jsonb_build_object(
    'kpis', jsonb_build_object(
      'previstoPeriodo', k.previsto,
      'recebidoPeriodo', k.recebido,
      'emAberto', k.em_aberto,
      'vencido', k.vencido,
      'inadimplencia', CASE
        WHEN k.previsto > 0 THEN LEAST(100, GREATEST(0, round((k.vencido / k.previsto) * 100, 1)))
        ELSE NULL
      END
    ),
    'serieMensal', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'mes', mes,
          'previsto', CASE WHEN previsto > 0 THEN previsto ELSE NULL END,
          'recebido', CASE WHEN recebido > 0 THEN recebido ELSE NULL END,
          'temPrevisto', previsto > 0,
          'temRecebido', recebido > 0
        ) ORDER BY mes
      ) FROM serie
    ), '[]'::jsonb),
    'visaoGlobal', jsonb_build_object(
      'linhas', COALESCE((SELECT linhas FROM visao_json), '[]'::jsonb),
      'total', jsonb_build_object(
        'previstoPeriodo', COALESCE((SELECT total_previsto FROM visao_json), 0),
        'recebidoPeriodo', COALESCE((SELECT total_recebido FROM visao_json), 0),
        'vencido', COALESCE((SELECT total_vencido FROM visao_json), 0)
      )
    ),
    'vencidas', COALESCE((SELECT itens FROM vencidas), '[]'::jsonb),
    'proximosVencimentos', COALESCE((SELECT itens FROM proximos), '[]'::jsonb),
    'pendenciaResponsavelFinanceiro', COALESCE((SELECT quantidade FROM pendencia), 0),
    'ano', v_ano
  )
  INTO v_resultado
  FROM k;

  RETURN v_resultado;
END;
$$;

REVOKE ALL ON FUNCTION classificar_tipo_cobranca(JSONB) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION dashboard_financeiro_agregado(UUID, UUID, INT, TEXT, DATE) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION classificar_tipo_cobranca(JSONB) TO service_role;
GRANT EXECUTE ON FUNCTION dashboard_financeiro_agregado(UUID, UUID, INT, TEXT, DATE) TO service_role;
