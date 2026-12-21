-- ============================================
-- BRAVERY SGE — Faturamento automático e Financeiro no Portal do Responsável (spec 056)
-- ============================================

-- 1. Visibilidade do módulo Financeiro no Portal do Responsável (padrão visível)
ALTER TABLE schools
  ADD COLUMN IF NOT EXISTS portal_vis_financeiro BOOLEAN NOT NULL DEFAULT TRUE;

COMMENT ON COLUMN schools.portal_vis_financeiro IS
  'Portal do Responsável: módulo Financeiro visível (spec 056). FALSE = oculto e bloqueado no portal.';

-- 2. Índice de varredura da fila automática do Asaas (pendentes/erro por atualização)
CREATE INDEX IF NOT EXISTS idx_fat_asaas_ops_fila
  ON faturamento_asaas_operacoes (situacao, updated_at)
  WHERE situacao IN ('pendente', 'erro');
