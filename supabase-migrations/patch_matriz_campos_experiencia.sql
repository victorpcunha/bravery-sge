-- ============================================
-- Ficha 045: Campos de Experiência em Matrizes de Educação Infantil
-- ============================================
-- 1. Catálogo escolar de Campos de Experiência por ano letivo
-- 2. Item de matriz polimórfico: disciplina OU campo de experiência
--
-- Aplicar manualmente no SQL Editor do Supabase.
-- Não altera o catálogo global `bncc_campos_experiencia`.
-- ============================================

-- ============================================
-- 1. Catálogo de Campos de Experiência por escola/ano
-- ============================================
CREATE TABLE IF NOT EXISTS academico_campos_experiencia_catalogo (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  ano_letivo_id UUID NOT NULL REFERENCES academico_anos_letivos(id) ON DELETE CASCADE,
  campo_experiencia_id UUID NOT NULL REFERENCES bncc_campos_experiencia(id) ON DELETE RESTRICT,
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT uq_campo_experiencia_escola_ano
    UNIQUE (school_id, ano_letivo_id, campo_experiencia_id)
);

CREATE INDEX IF NOT EXISTS idx_campos_experiencia_catalogo_escola_ano
  ON academico_campos_experiencia_catalogo (school_id, ano_letivo_id);

CREATE INDEX IF NOT EXISTS idx_campos_experiencia_catalogo_campo
  ON academico_campos_experiencia_catalogo (campo_experiencia_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'update_campos_experiencia_catalogo_updated_at'
  ) THEN
    CREATE TRIGGER update_campos_experiencia_catalogo_updated_at
      BEFORE UPDATE ON academico_campos_experiencia_catalogo
      FOR EACH ROW
      EXECUTE FUNCTION update_updated_at_column();
  END IF;
END $$;

ALTER TABLE academico_campos_experiencia_catalogo ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE academico_campos_experiencia_catalogo IS
  'Campos de Experiência habilitados por escola e ano letivo para uso em matrizes de Educação Infantil.';
COMMENT ON COLUMN academico_campos_experiencia_catalogo.campo_experiencia_id IS
  'Referência ao catálogo oficial global da BNCC.';
COMMENT ON COLUMN academico_campos_experiencia_catalogo.ativo IS
  'Quando falso, o campo não é oferecido para novas inclusões, mas permanece em itens existentes.';

-- ============================================
-- 2. Item polimórfico da matriz
-- ============================================
ALTER TABLE academico_matriz_disciplinas
  ALTER COLUMN disciplina_id DROP NOT NULL;

ALTER TABLE academico_matriz_disciplinas
  ADD COLUMN IF NOT EXISTS campo_experiencia_catalogo_id UUID
  REFERENCES academico_campos_experiencia_catalogo(id) ON DELETE RESTRICT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_matriz_item_unico'
      AND conrelid = 'academico_matriz_disciplinas'::regclass
  ) THEN
    ALTER TABLE academico_matriz_disciplinas
      ADD CONSTRAINT chk_matriz_item_unico CHECK (
        (disciplina_id IS NOT NULL AND campo_experiencia_catalogo_id IS NULL)
        OR
        (disciplina_id IS NULL AND campo_experiencia_catalogo_id IS NOT NULL)
      );
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_matriz_periodo_campo
  ON academico_matriz_disciplinas (periodo_id, campo_experiencia_catalogo_id)
  WHERE campo_experiencia_catalogo_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_matriz_disciplinas_campo_catalogo
  ON academico_matriz_disciplinas (campo_experiencia_catalogo_id);

COMMENT ON COLUMN academico_matriz_disciplinas.disciplina_id IS
  'Disciplina do item. Nula quando o item é um Campo de Experiência.';
COMMENT ON COLUMN academico_matriz_disciplinas.campo_experiencia_catalogo_id IS
  'Campo de Experiência do catálogo escolar. Nulo quando o item é uma disciplina.';
COMMENT ON CONSTRAINT chk_matriz_item_unico ON academico_matriz_disciplinas IS
  'Garante exatamente um vínculo: disciplina OU campo de experiência.';
