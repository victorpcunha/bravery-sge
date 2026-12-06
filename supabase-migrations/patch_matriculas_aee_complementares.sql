-- ============================================
-- BRAVERY SGE - Matrículas em AEE e Atividades Complementares
-- Spec 044: etapa opcional, múltiplos vínculos e plano por matrícula
-- Aplicar via SQL Editor.
-- ============================================

-- 1. AEE e Atividade Complementar não possuem etapa de ensino obrigatória.
ALTER TABLE academico_matriculas
  ALTER COLUMN etapa_ensino_id DROP NOT NULL;

COMMENT ON COLUMN academico_matriculas.etapa_ensino_id IS
  'Etapa de ensino do vínculo. Nula para matrículas em AEE ou Atividade Complementar; obrigatória para turmas curriculares.';

-- 2. Apoio à resolução da matrícula de referência e à listagem de vínculos ativos.
CREATE INDEX IF NOT EXISTS idx_matriculas_aluno_ano_ativa
  ON academico_matriculas (aluno_id, ano_letivo_id, situacao)
  WHERE ativo = true;

COMMENT ON INDEX idx_matriculas_aluno_ano_ativa IS
  'Acelera a busca de vínculos ativos do aluno por ano letivo.';

-- 3. Plano individual exige valor maior que zero. O legado com valor zero
-- permanece legível, por isso a constraint é adicionada como NOT VALID.
DO $$
DECLARE
  v_constraint TEXT;
BEGIN
  FOR v_constraint IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'faturamento_planos'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%valor_mensalidade%'
      AND pg_get_constraintdef(c.oid) ILIKE '%>= 0%'
  LOOP
    EXECUTE format('ALTER TABLE public.faturamento_planos DROP CONSTRAINT %I', v_constraint);
  END LOOP;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'faturamento_planos'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%valor_mensalidade%'
      AND pg_get_constraintdef(c.oid) ILIKE '%> 0%'
  ) THEN
    ALTER TABLE public.faturamento_planos
      ADD CONSTRAINT faturamento_planos_valor_mensalidade_positivo_check
      CHECK (valor_mensalidade > 0) NOT VALID;
  END IF;
END $$;
