-- ============================================
-- BRAVERY SGE - Gestão de Uniformes
-- Tamanhos padrão do aluno (people) + histórico de entregas por aluno/ano letivo.
-- specs/053-gestao-uniformes
-- Aplicar via SQL Editor (sem CLI Supabase).
-- ============================================

-- ----------------------------------------------------------------------------
-- 1. Tamanho padrão de uniforme no cadastro do aluno
-- ----------------------------------------------------------------------------
ALTER TABLE people
  ADD COLUMN IF NOT EXISTS uniforme_camisa TEXT,
  ADD COLUMN IF NOT EXISTS uniforme_calca TEXT;

ALTER TABLE people DROP CONSTRAINT IF EXISTS chk_people_uniforme_camisa;
ALTER TABLE people ADD CONSTRAINT chk_people_uniforme_camisa
  CHECK (
    uniforme_camisa IS NULL
    OR uniforme_camisa IN ('2','4','6','7','10','12','14','PP','P','M','G','GG','EXG','3G')
  );

ALTER TABLE people DROP CONSTRAINT IF EXISTS chk_people_uniforme_calca;
ALTER TABLE people ADD CONSTRAINT chk_people_uniforme_calca
  CHECK (
    uniforme_calca IS NULL
    OR uniforme_calca IN ('2','4','6','8','10','12','14','16','34','36','38','40','42','44','46','48')
  );

COMMENT ON COLUMN people.uniforme_camisa IS
  'Tamanho padrão de camisa do aluno (uso interno, não exportado ao Censo) — spec 053';
COMMENT ON COLUMN people.uniforme_calca IS
  'Tamanho padrão de calça do aluno (uso interno, não exportado ao Censo) — spec 053';

-- ----------------------------------------------------------------------------
-- 2. Entregas de uniformes (por aluno, escola e ano letivo)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS academico_uniformes_entregas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  ano_letivo_id UUID NOT NULL REFERENCES academico_anos_letivos(id) ON DELETE CASCADE,
  aluno_id UUID NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  camisa_tamanho TEXT,
  camisa_quantidade INTEGER NOT NULL DEFAULT 0,
  calca_tamanho TEXT,
  calca_quantidade INTEGER NOT NULL DEFAULT 0,
  registrado_por UUID REFERENCES people(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_uniformes_camisa_tamanho CHECK (
    camisa_tamanho IS NULL
    OR camisa_tamanho IN ('2','4','6','7','10','12','14','PP','P','M','G','GG','EXG','3G')
  ),
  CONSTRAINT chk_uniformes_calca_tamanho CHECK (
    calca_tamanho IS NULL
    OR calca_tamanho IN ('2','4','6','8','10','12','14','16','34','36','38','40','42','44','46','48')
  ),
  CONSTRAINT chk_uniformes_quantidades CHECK (
    camisa_quantidade >= 0 AND calca_quantidade >= 0
  ),
  CONSTRAINT chk_uniformes_ao_menos_uma_peca CHECK (
    camisa_quantidade > 0 OR calca_quantidade > 0
  ),
  CONSTRAINT chk_uniformes_camisa_coerente CHECK (
    (camisa_quantidade > 0 AND camisa_tamanho IS NOT NULL)
    OR (camisa_quantidade = 0 AND camisa_tamanho IS NULL)
  ),
  CONSTRAINT chk_uniformes_calca_coerente CHECK (
    (calca_quantidade > 0 AND calca_tamanho IS NOT NULL)
    OR (calca_quantidade = 0 AND calca_tamanho IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_uniformes_entregas_escola_ano_aluno
  ON academico_uniformes_entregas(school_id, ano_letivo_id, aluno_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_uniformes_entregas_aluno_ano
  ON academico_uniformes_entregas(aluno_id, ano_letivo_id);

DROP TRIGGER IF EXISTS academico_uniformes_entregas_updated_at ON academico_uniformes_entregas;
CREATE TRIGGER academico_uniformes_entregas_updated_at
BEFORE UPDATE ON academico_uniformes_entregas
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

COMMENT ON TABLE academico_uniformes_entregas IS
  'Registros de entrega de uniformes por aluno e ano letivo (spec 053)';
COMMENT ON COLUMN academico_uniformes_entregas.registrado_por IS
  'Profissional que registrou a entrega; preservado em edições';
COMMENT ON COLUMN academico_uniformes_entregas.camisa_tamanho IS
  'Tamanho entregue; nulo quando camisa_quantidade = 0';
COMMENT ON COLUMN academico_uniformes_entregas.calca_tamanho IS
  'Tamanho entregue; nulo quando calca_quantidade = 0';
