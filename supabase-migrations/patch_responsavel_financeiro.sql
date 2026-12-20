-- ============================================
-- BRAVERY SGE — Responsável financeiro único por aluno (spec 055)
-- ============================================

-- 1. Flag exclusiva de responsável financeiro no vínculo aluno <-> responsável
ALTER TABLE responsavel_alunos
  ADD COLUMN IF NOT EXISTS responsavel_financeiro BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN responsavel_alunos.responsavel_financeiro IS
  'Marca o responsável financeiro único do aluno (no máximo um por aluno_id). Substitui o uso do legado principal no faturamento.';
COMMENT ON COLUMN responsavel_alunos.principal IS
  'Legado (contato principal). Mantido por compatibilidade; não é mais usado como responsável financeiro.';

-- 2. Backfill: migra `principal = TRUE` para responsável financeiro, escolhendo um único vínculo por aluno
WITH ranked AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY aluno_id
      ORDER BY updated_at DESC NULLS LAST, created_at DESC NULLS LAST, id
    ) AS rn
  FROM responsavel_alunos
  WHERE principal = TRUE
)
UPDATE responsavel_alunos ra
SET responsavel_financeiro = TRUE
FROM ranked r
WHERE ra.id = r.id
  AND r.rn = 1;

-- 3. Invariante: no máximo um responsável financeiro por aluno
CREATE UNIQUE INDEX IF NOT EXISTS uq_responsavel_financeiro_aluno
  ON responsavel_alunos (aluno_id)
  WHERE responsavel_financeiro = TRUE;

-- 4. RPC atômica para marcar o responsável financeiro (desmarca o anterior na mesma transação)
CREATE OR REPLACE FUNCTION definir_responsavel_financeiro(
  p_aluno_id UUID,
  p_responsavel_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM responsavel_alunos
    WHERE aluno_id = p_aluno_id
      AND responsavel_id = p_responsavel_id
  ) THEN
    RAISE EXCEPTION 'Vínculo entre aluno e responsável não encontrado';
  END IF;

  UPDATE responsavel_alunos
  SET responsavel_financeiro = FALSE
  WHERE aluno_id = p_aluno_id
    AND responsavel_financeiro = TRUE
    AND responsavel_id <> p_responsavel_id;

  UPDATE responsavel_alunos
  SET responsavel_financeiro = TRUE
  WHERE aluno_id = p_aluno_id
    AND responsavel_id = p_responsavel_id
    AND responsavel_financeiro = FALSE;
END;
$$;

REVOKE ALL ON FUNCTION definir_responsavel_financeiro(UUID, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION definir_responsavel_financeiro(UUID, UUID) FROM anon;
REVOKE ALL ON FUNCTION definir_responsavel_financeiro(UUID, UUID) FROM authenticated;
GRANT EXECUTE ON FUNCTION definir_responsavel_financeiro(UUID, UUID) TO service_role;
