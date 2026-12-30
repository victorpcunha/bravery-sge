-- ============================================
-- BRAVERY SGE — Cópia de Turmas (spec 063)
-- ============================================
-- Rastreia a turma de origem das turmas criadas por cópia
-- e impede cópia duplicada da mesma origem no mesmo ano letivo.
--
-- Aplicar manualmente no SQL Editor do Supabase.
-- Idempotente.
-- ============================================

ALTER TABLE turmas
  ADD COLUMN IF NOT EXISTS turma_origem_id UUID REFERENCES turmas(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_turmas_origem_ano_letivo
  ON turmas (turma_origem_id, ano_letivo_id)
  WHERE turma_origem_id IS NOT NULL;

COMMENT ON COLUMN turmas.turma_origem_id IS
  'Turma de origem quando criada por Cópia de Turmas (spec 063). NULL para turmas criadas manualmente ou cuja origem foi excluída.';
