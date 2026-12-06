-- ============================================
-- BRAVERY SGE - Quadro de Aulas: Atividades Complementares
-- Permite usar o código da atividade (5 dígitos) no lugar da
-- disciplina de matriz em turmas puramente de Atividade Complementar.
-- Aplicar via SQL Editor (sem CLI Supabase).
-- ============================================

ALTER TABLE quadro_aulas_horarios
  ADD COLUMN IF NOT EXISTS atividade_complementar_codigo VARCHAR(5);

ALTER TABLE quadro_aulas_extras_horarios
  ADD COLUMN IF NOT EXISTS atividade_complementar_codigo VARCHAR(5);

-- Em cada aula, o item é ou uma disciplina de matriz ou uma atividade complementar.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'quadro_aulas_horarios_item_exclusivo'
  ) THEN
    ALTER TABLE quadro_aulas_horarios
      ADD CONSTRAINT quadro_aulas_horarios_item_exclusivo
      CHECK (NOT (disciplina_id IS NOT NULL AND atividade_complementar_codigo IS NOT NULL));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'quadro_aulas_horarios_atividade_codigo_formato'
  ) THEN
    ALTER TABLE quadro_aulas_horarios
      ADD CONSTRAINT quadro_aulas_horarios_atividade_codigo_formato
      CHECK (atividade_complementar_codigo IS NULL OR atividade_complementar_codigo ~ '^[0-9]{5}$');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'quadro_aulas_extras_horarios_item_exclusivo'
  ) THEN
    ALTER TABLE quadro_aulas_extras_horarios
      ADD CONSTRAINT quadro_aulas_extras_horarios_item_exclusivo
      CHECK (NOT (disciplina_id IS NOT NULL AND atividade_complementar_codigo IS NOT NULL));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'quadro_aulas_extras_horarios_atividade_codigo_formato'
  ) THEN
    ALTER TABLE quadro_aulas_extras_horarios
      ADD CONSTRAINT quadro_aulas_extras_horarios_atividade_codigo_formato
      CHECK (atividade_complementar_codigo IS NULL OR atividade_complementar_codigo ~ '^[0-9]{5}$');
  END IF;
END $$;

COMMENT ON COLUMN quadro_aulas_horarios.atividade_complementar_codigo
  IS 'Código INEP (5 dígitos) da atividade complementar; usado em turmas puras de Atividade Complementar.';

COMMENT ON COLUMN quadro_aulas_extras_horarios.atividade_complementar_codigo
  IS 'Código INEP (5 dígitos) da atividade complementar; usado em turmas puras de Atividade Complementar.';
