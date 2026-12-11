-- ============================================
-- BRAVERY SGE - Faltas Justificadas
-- Catálogo de justificativas por escola + lançamento por período
-- e vínculo do tratamento nas linhas de frequência.
-- specs/051-faltas-justificadas
-- Aplicar via SQL Editor (sem CLI Supabase).
-- ============================================

-- ----------------------------------------------------------------------------
-- 1. Catálogo de justificativas (por escola)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS academico_justificativas_falta (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  descricao TEXT NOT NULL CHECK (length(btrim(descricao)) > 0),
  abona_falta BOOLEAN NOT NULL DEFAULT FALSE,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES people(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES people(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_justificativas_falta_school
  ON academico_justificativas_falta(school_id, ativo);
CREATE INDEX IF NOT EXISTS idx_justificativas_falta_descricao
  ON academico_justificativas_falta(school_id, descricao);

DROP TRIGGER IF EXISTS academico_justificativas_falta_updated_at ON academico_justificativas_falta;
CREATE TRIGGER academico_justificativas_falta_updated_at
BEFORE UPDATE ON academico_justificativas_falta
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE academico_justificativas_falta IS 'Catálogo de motivos de falta justificada por escola (spec 051)';
COMMENT ON COLUMN academico_justificativas_falta.abona_falta IS 'Se true, a falta justificada com este motivo conta como presença';
COMMENT ON COLUMN academico_justificativas_falta.ativo IS 'Inativar mantém os lançamentos existentes; apenas deixa de ser oferecido';

-- ----------------------------------------------------------------------------
-- 2. Períodos de justificativa lançados pela coordenação/secretaria
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS academico_justificativas_periodo (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  turma_id UUID NOT NULL REFERENCES turmas(id) ON DELETE CASCADE,
  aluno_id UUID NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  ano_letivo_id UUID NOT NULL REFERENCES academico_anos_letivos(id) ON DELETE CASCADE,
  justificativa_id UUID NOT NULL REFERENCES academico_justificativas_falta(id),
  observacao TEXT,
  data_inicial DATE NOT NULL,
  data_final DATE NOT NULL,
  abonada BOOLEAN NOT NULL,
  origem VARCHAR(20) NOT NULL DEFAULT 'coordenacao'
    CHECK (origem IN ('coordenacao', 'secretaria')),
  created_by UUID REFERENCES people(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES people(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT academico_justificativas_periodo_datas_check CHECK (data_final >= data_inicial)
);

CREATE INDEX IF NOT EXISTS idx_justificativas_periodo_turma_aluno
  ON academico_justificativas_periodo(turma_id, aluno_id, data_inicial);
CREATE INDEX IF NOT EXISTS idx_justificativas_periodo_aluno_intervalo
  ON academico_justificativas_periodo(aluno_id, turma_id, data_inicial, data_final);
CREATE INDEX IF NOT EXISTS idx_justificativas_periodo_school_ano
  ON academico_justificativas_periodo(school_id, ano_letivo_id);

DROP TRIGGER IF EXISTS academico_justificativas_periodo_updated_at ON academico_justificativas_periodo;
CREATE TRIGGER academico_justificativas_periodo_updated_at
BEFORE UPDATE ON academico_justificativas_periodo
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE academico_justificativas_periodo IS 'Período de falta justificada vinculado a aluno/turma (spec 051)';
COMMENT ON COLUMN academico_justificativas_periodo.abonada IS 'Snapshot do abono do catálogo no momento do salvamento do período';

-- ----------------------------------------------------------------------------
-- 3. Vínculo da justificativa nas linhas de frequência
-- ----------------------------------------------------------------------------
ALTER TABLE academico_frequencias_dia
  ADD COLUMN IF NOT EXISTS justificativa_id UUID REFERENCES academico_justificativas_falta(id),
  ADD COLUMN IF NOT EXISTS justificativa_observacao TEXT,
  ADD COLUMN IF NOT EXISTS justificativa_origem VARCHAR(20)
    CHECK (justificativa_origem IN ('professor', 'coordenacao', 'secretaria')),
  ADD COLUMN IF NOT EXISTS justificativa_abonada BOOLEAN,
  ADD COLUMN IF NOT EXISTS justificativa_periodo_id UUID REFERENCES academico_justificativas_periodo(id),
  ADD COLUMN IF NOT EXISTS snapshot_anterior JSONB;

ALTER TABLE academico_frequencias_aula
  ADD COLUMN IF NOT EXISTS justificativa_id UUID REFERENCES academico_justificativas_falta(id),
  ADD COLUMN IF NOT EXISTS justificativa_observacao TEXT,
  ADD COLUMN IF NOT EXISTS justificativa_origem VARCHAR(20)
    CHECK (justificativa_origem IN ('professor', 'coordenacao', 'secretaria')),
  ADD COLUMN IF NOT EXISTS justificativa_abonada BOOLEAN,
  ADD COLUMN IF NOT EXISTS justificativa_periodo_id UUID REFERENCES academico_justificativas_periodo(id),
  ADD COLUMN IF NOT EXISTS snapshot_anterior JSONB;

CREATE INDEX IF NOT EXISTS idx_freq_dia_justificativa
  ON academico_frequencias_dia(justificativa_id);
CREATE INDEX IF NOT EXISTS idx_freq_dia_justificativa_periodo
  ON academico_frequencias_dia(justificativa_periodo_id);
CREATE INDEX IF NOT EXISTS idx_freq_aula_justificativa
  ON academico_frequencias_aula(justificativa_id);
CREATE INDEX IF NOT EXISTS idx_freq_aula_justificativa_periodo
  ON academico_frequencias_aula(justificativa_periodo_id);

COMMENT ON COLUMN academico_frequencias_dia.justificativa_abonada IS
  'Snapshot do abono no lançamento; NULL = legado/pendente (conta como falta)';
COMMENT ON COLUMN academico_frequencias_dia.snapshot_anterior IS
  'Registro anterior completo para restauração; {} = não havia registro; NULL = legado';
COMMENT ON COLUMN academico_frequencias_aula.justificativa_abonada IS
  'Snapshot do abono no lançamento; NULL = legado/pendente (conta como falta)';
COMMENT ON COLUMN academico_frequencias_aula.snapshot_anterior IS
  'Registro anterior completo para restauração; {} = não havia registro; NULL = legado';

-- ----------------------------------------------------------------------------
-- 4. Restauração de uma linha de frequência a partir do snapshot
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION restaurar_linha_frequencia_aula(p_row_id UUID, p_snapshot JSONB)
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
  IF p_snapshot IS NULL THEN
    UPDATE academico_frequencias_aula
       SET justificativa_id = NULL,
           justificativa_observacao = NULL,
           justificativa_origem = NULL,
           justificativa_abonada = NULL,
           justificativa_periodo_id = NULL,
           snapshot_anterior = NULL,
           updated_at = NOW()
     WHERE id = p_row_id;
    RETURN;
  END IF;

  IF p_snapshot = '{}'::jsonb OR (p_snapshot ->> 'status') IS NULL THEN
    DELETE FROM academico_frequencias_aula WHERE id = p_row_id;
    RETURN;
  END IF;

  UPDATE academico_frequencias_aula
     SET status = p_snapshot ->> 'status',
         justificativa_id = NULLIF(p_snapshot ->> 'justificativa_id', '')::UUID,
         justificativa_observacao = p_snapshot ->> 'justificativa_observacao',
         justificativa_origem = NULLIF(p_snapshot ->> 'justificativa_origem', ''),
         justificativa_abonada = (p_snapshot ->> 'justificativa_abonada')::BOOLEAN,
         justificativa_periodo_id = NULLIF(p_snapshot ->> 'justificativa_periodo_id', '')::UUID,
         snapshot_anterior = NULLIF(p_snapshot -> 'snapshot_anterior', 'null'::JSONB),
         updated_at = NOW()
   WHERE id = p_row_id;
END;
$$;

CREATE OR REPLACE FUNCTION restaurar_linha_frequencia_dia(p_row_id UUID, p_snapshot JSONB)
RETURNS VOID
LANGUAGE plpgsql
AS $$
BEGIN
  IF p_snapshot IS NULL THEN
    UPDATE academico_frequencias_dia
       SET justificativa_id = NULL,
           justificativa_observacao = NULL,
           justificativa_origem = NULL,
           justificativa_abonada = NULL,
           justificativa_periodo_id = NULL,
           snapshot_anterior = NULL,
           updated_at = NOW()
     WHERE id = p_row_id;
    RETURN;
  END IF;

  IF p_snapshot = '{}'::jsonb OR (p_snapshot ->> 'status') IS NULL THEN
    DELETE FROM academico_frequencias_dia WHERE id = p_row_id;
    RETURN;
  END IF;

  UPDATE academico_frequencias_dia
     SET status = p_snapshot ->> 'status',
         justificativa_id = NULLIF(p_snapshot ->> 'justificativa_id', '')::UUID,
         justificativa_observacao = p_snapshot ->> 'justificativa_observacao',
         justificativa_origem = NULLIF(p_snapshot ->> 'justificativa_origem', ''),
         justificativa_abonada = (p_snapshot ->> 'justificativa_abonada')::BOOLEAN,
         justificativa_periodo_id = NULLIF(p_snapshot ->> 'justificativa_periodo_id', '')::UUID,
         snapshot_anterior = NULLIF(p_snapshot -> 'snapshot_anterior', 'null'::JSONB),
         updated_at = NOW()
   WHERE id = p_row_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. Aplicação transacional de um período (e restauração das linhas removidas)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION aplicar_justificativa_periodo(
  p_id UUID,
  p_school_id UUID,
  p_turma_id UUID,
  p_aluno_id UUID,
  p_ano_letivo_id UUID,
  p_justificativa_id UUID,
  p_observacao TEXT,
  p_data_inicial DATE,
  p_data_final DATE,
  p_abonada BOOLEAN,
  p_origem VARCHAR,
  p_aulas JSONB,
  p_dias JSONB,
  p_pessoa_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
  v_just RECORD;
  v_existente RECORD;
  v_periodo_existente RECORD;
  v_e RECORD;
  v_row RECORD;
  v_snapshot JSONB;
  v_horario UUID;
  v_disciplina UUID;
  v_data_aula DATE;
  v_dia DATE;
  v_aulas INT := 0;
  v_dias INT := 0;
  v_restaurados INT := 0;
  v_chaves_aula TEXT[];
  v_chaves_dia TEXT[];
BEGIN
  IF p_id IS NULL THEN
    RAISE EXCEPTION 'PERIODO_ID_OBRIGATORIO';
  END IF;
  IF p_data_inicial IS NULL OR p_data_final IS NULL OR p_data_final < p_data_inicial THEN
    RAISE EXCEPTION 'PERIODO_INVALIDO';
  END IF;
  IF p_origem NOT IN ('coordenacao', 'secretaria') THEN
    RAISE EXCEPTION 'ORIGEM_INVALIDA';
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended(p_aluno_id::TEXT || '|' || p_turma_id::TEXT, 0)
  );

  IF NOT EXISTS (
    SELECT 1 FROM turmas WHERE id = p_turma_id AND school_id = p_school_id
  ) THEN
    RAISE EXCEPTION 'ESCOPO_INVALIDO';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM academico_justificativas_periodo
     WHERE id = p_id
       AND (aluno_id <> p_aluno_id OR turma_id <> p_turma_id OR school_id <> p_school_id)
  ) THEN
    RAISE EXCEPTION 'ESCOPO_INVALIDO';
  END IF;

  SELECT id, school_id, abona_falta, ativo
    INTO v_just
    FROM academico_justificativas_falta
   WHERE id = p_justificativa_id;

  IF NOT FOUND OR v_just.school_id <> p_school_id THEN
    RAISE EXCEPTION 'JUSTIFICATIVA_INVALIDA';
  END IF;

  IF NOT v_just.ativo AND NOT EXISTS (
    SELECT 1
      FROM academico_justificativas_periodo
     WHERE id = p_id
       AND justificativa_id = p_justificativa_id
  ) THEN
    RAISE EXCEPTION 'JUSTIFICATIVA_INVALIDA';
  END IF;

  SELECT id, data_inicial, data_final
    INTO v_periodo_existente
    FROM academico_justificativas_periodo
   WHERE aluno_id = p_aluno_id
     AND turma_id = p_turma_id
     AND id <> p_id
     AND daterange(data_inicial, data_final, '[]') && daterange(p_data_inicial, p_data_final, '[]')
   LIMIT 1;

  IF FOUND THEN
    RAISE EXCEPTION 'PERIODO_SOBREPOSTO: % a %',
      to_char(v_periodo_existente.data_inicial, 'DD/MM/YYYY'),
      to_char(v_periodo_existente.data_final, 'DD/MM/YYYY');
  END IF;

  INSERT INTO academico_justificativas_periodo (
    id, school_id, turma_id, aluno_id, ano_letivo_id, justificativa_id, observacao,
    data_inicial, data_final, abonada, origem, created_by, updated_by
  ) VALUES (
    p_id, p_school_id, p_turma_id, p_aluno_id, p_ano_letivo_id, p_justificativa_id, p_observacao,
    p_data_inicial, p_data_final, p_abonada, p_origem, p_pessoa_id, p_pessoa_id
  )
  ON CONFLICT (id) DO UPDATE SET
    justificativa_id = EXCLUDED.justificativa_id,
    observacao = EXCLUDED.observacao,
    data_inicial = EXCLUDED.data_inicial,
    data_final = EXCLUDED.data_final,
    abonada = EXCLUDED.abonada,
    origem = EXCLUDED.origem,
    updated_by = EXCLUDED.updated_by,
    updated_at = NOW();

  v_chaves_aula := ARRAY(
    SELECT (t.elemento ->> 'horario_id') || '|' || (t.elemento ->> 'data_aula')
      FROM jsonb_array_elements(COALESCE(p_aulas, '[]'::JSONB)) AS t(elemento)
  );
  v_chaves_dia := ARRAY(
    SELECT (t.elemento ->> 'dia_letivo')
      FROM jsonb_array_elements(COALESCE(p_dias, '[]'::JSONB)) AS t(elemento)
  );

  -- Restaura aulas que saíram do intervalo
  FOR v_row IN
    SELECT f.id, f.snapshot_anterior
      FROM academico_frequencias_aula f
     WHERE f.justificativa_periodo_id = p_id
       AND NOT ((f.horario_id::TEXT || '|' || f.data_aula::TEXT) = ANY (v_chaves_aula))
     FOR UPDATE
  LOOP
    PERFORM restaurar_linha_frequencia_aula(v_row.id, v_row.snapshot_anterior);
    v_restaurados := v_restaurados + 1;
  END LOOP;

  -- Restaura dias que saíram do intervalo
  FOR v_row IN
    SELECT f.id, f.snapshot_anterior
      FROM academico_frequencias_dia f
     WHERE f.justificativa_periodo_id = p_id
       AND NOT (f.dia_letivo::TEXT = ANY (v_chaves_dia))
     FOR UPDATE
  LOOP
    PERFORM restaurar_linha_frequencia_dia(v_row.id, v_row.snapshot_anterior);
    v_restaurados := v_restaurados + 1;
  END LOOP;

  -- Aplica as aulas
  FOR v_e IN
    SELECT t.elemento
      FROM jsonb_array_elements(COALESCE(p_aulas, '[]'::JSONB)) AS t(elemento)
  LOOP
    v_horario := (v_e.elemento ->> 'horario_id')::UUID;
    v_data_aula := (v_e.elemento ->> 'data_aula')::DATE;
    v_disciplina := NULLIF(v_e.elemento ->> 'disciplina_id', '')::UUID;

    SELECT f.id, f.status, f.justificativa_id, f.justificativa_observacao,
           f.justificativa_origem, f.justificativa_abonada, f.justificativa_periodo_id,
           f.snapshot_anterior
      INTO v_existente
      FROM academico_frequencias_aula f
     WHERE f.horario_id = v_horario
       AND f.aluno_id = p_aluno_id
       AND f.data_aula = v_data_aula
     FOR UPDATE;

    IF FOUND THEN
      IF v_existente.justificativa_origem IN ('coordenacao', 'secretaria')
         AND v_existente.justificativa_periodo_id IS DISTINCT FROM p_id THEN
        RAISE EXCEPTION 'CONFLITO_JUSTIFICATIVA';
      END IF;

      IF v_existente.justificativa_periodo_id IS DISTINCT FROM p_id THEN
        v_snapshot := jsonb_build_object(
          'status', v_existente.status,
          'justificativa_id', v_existente.justificativa_id,
          'justificativa_observacao', v_existente.justificativa_observacao,
          'justificativa_origem', v_existente.justificativa_origem,
          'justificativa_abonada', v_existente.justificativa_abonada,
          'justificativa_periodo_id', v_existente.justificativa_periodo_id,
          'snapshot_anterior', v_existente.snapshot_anterior
        );
      ELSE
        v_snapshot := COALESCE(v_existente.snapshot_anterior, '{}'::JSONB);
      END IF;

      UPDATE academico_frequencias_aula
         SET status = 'FJ',
             justificativa_id = p_justificativa_id,
             justificativa_observacao = p_observacao,
             justificativa_origem = p_origem,
             justificativa_abonada = p_abonada,
             justificativa_periodo_id = p_id,
             snapshot_anterior = v_snapshot,
             updated_by = p_pessoa_id,
             updated_at = NOW()
       WHERE id = v_existente.id;
    ELSE
      INSERT INTO academico_frequencias_aula (
        school_id, turma_id, horario_id, aluno_id, disciplina_id, data_aula, status,
        justificativa_id, justificativa_observacao, justificativa_origem,
        justificativa_abonada, justificativa_periodo_id, snapshot_anterior,
        created_by, updated_by
      ) VALUES (
        p_school_id, p_turma_id, v_horario, p_aluno_id, v_disciplina, v_data_aula, 'FJ',
        p_justificativa_id, p_observacao, p_origem,
        p_abonada, p_id, '{}'::JSONB,
        p_pessoa_id, p_pessoa_id
      );
    END IF;

    v_aulas := v_aulas + 1;
  END LOOP;

  -- Aplica os dias
  FOR v_e IN
    SELECT t.elemento
      FROM jsonb_array_elements(COALESCE(p_dias, '[]'::JSONB)) AS t(elemento)
  LOOP
    v_dia := (v_e.elemento ->> 'dia_letivo')::DATE;

    SELECT f.id, f.status, f.justificativa_id, f.justificativa_observacao,
           f.justificativa_origem, f.justificativa_abonada, f.justificativa_periodo_id,
           f.snapshot_anterior
      INTO v_existente
      FROM academico_frequencias_dia f
     WHERE f.turma_id = p_turma_id
       AND f.aluno_id = p_aluno_id
       AND f.dia_letivo = v_dia
     FOR UPDATE;

    IF FOUND THEN
      IF v_existente.justificativa_origem IN ('coordenacao', 'secretaria')
         AND v_existente.justificativa_periodo_id IS DISTINCT FROM p_id THEN
        RAISE EXCEPTION 'CONFLITO_JUSTIFICATIVA';
      END IF;

      IF v_existente.justificativa_periodo_id IS DISTINCT FROM p_id THEN
        v_snapshot := jsonb_build_object(
          'status', v_existente.status,
          'justificativa_id', v_existente.justificativa_id,
          'justificativa_observacao', v_existente.justificativa_observacao,
          'justificativa_origem', v_existente.justificativa_origem,
          'justificativa_abonada', v_existente.justificativa_abonada,
          'justificativa_periodo_id', v_existente.justificativa_periodo_id,
          'snapshot_anterior', v_existente.snapshot_anterior
        );
      ELSE
        v_snapshot := COALESCE(v_existente.snapshot_anterior, '{}'::JSONB);
      END IF;

      UPDATE academico_frequencias_dia
         SET status = 'FJ',
             justificativa_id = p_justificativa_id,
             justificativa_observacao = p_observacao,
             justificativa_origem = p_origem,
             justificativa_abonada = p_abonada,
             justificativa_periodo_id = p_id,
             snapshot_anterior = v_snapshot,
             updated_by = p_pessoa_id,
             updated_at = NOW()
       WHERE id = v_existente.id;
    ELSE
      INSERT INTO academico_frequencias_dia (
        school_id, turma_id, aluno_id, dia_letivo, status,
        justificativa_id, justificativa_observacao, justificativa_origem,
        justificativa_abonada, justificativa_periodo_id, snapshot_anterior,
        created_by, updated_by
      ) VALUES (
        p_school_id, p_turma_id, p_aluno_id, v_dia, 'FJ',
        p_justificativa_id, p_observacao, p_origem,
        p_abonada, p_id, '{}'::JSONB,
        p_pessoa_id, p_pessoa_id
      );
    END IF;

    v_dias := v_dias + 1;
  END LOOP;

  RETURN jsonb_build_object(
    'aulas', v_aulas,
    'dias', v_dias,
    'restaurados', v_restaurados
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. Remoção transacional de um período (restaura tudo)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION remover_justificativa_periodo(p_id UUID, p_pessoa_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
  v_periodo RECORD;
  v_row RECORD;
  v_aulas INT := 0;
  v_dias INT := 0;
BEGIN
  SELECT * INTO v_periodo
    FROM academico_justificativas_periodo
   WHERE id = p_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('aulas', 0, 'dias', 0);
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended(v_periodo.aluno_id::TEXT || '|' || v_periodo.turma_id::TEXT, 0)
  );

  FOR v_row IN
    SELECT id, snapshot_anterior
      FROM academico_frequencias_aula
     WHERE justificativa_periodo_id = p_id
     FOR UPDATE
  LOOP
    PERFORM restaurar_linha_frequencia_aula(v_row.id, v_row.snapshot_anterior);
    v_aulas := v_aulas + 1;
  END LOOP;

  FOR v_row IN
    SELECT id, snapshot_anterior
      FROM academico_frequencias_dia
     WHERE justificativa_periodo_id = p_id
     FOR UPDATE
  LOOP
    PERFORM restaurar_linha_frequencia_dia(v_row.id, v_row.snapshot_anterior);
    v_dias := v_dias + 1;
  END LOOP;

  DELETE FROM academico_justificativas_periodo WHERE id = p_id;

  RETURN jsonb_build_object('aulas', v_aulas, 'dias', v_dias);
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. Permissões de execução (apenas service_role)
-- ----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION aplicar_justificativa_periodo(
  UUID, UUID, UUID, UUID, UUID, UUID, TEXT, DATE, DATE, BOOLEAN, VARCHAR, JSONB, JSONB, UUID
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION aplicar_justificativa_periodo(
  UUID, UUID, UUID, UUID, UUID, UUID, TEXT, DATE, DATE, BOOLEAN, VARCHAR, JSONB, JSONB, UUID
) TO service_role;

REVOKE ALL ON FUNCTION remover_justificativa_periodo(UUID, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION remover_justificativa_periodo(UUID, UUID) TO service_role;

REVOKE ALL ON FUNCTION restaurar_linha_frequencia_aula(UUID, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION restaurar_linha_frequencia_aula(UUID, JSONB) TO service_role;

REVOKE ALL ON FUNCTION restaurar_linha_frequencia_dia(UUID, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION restaurar_linha_frequencia_dia(UUID, JSONB) TO service_role;
