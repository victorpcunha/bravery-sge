-- ============================================
-- BRAVERY SGE - Recursos: Justificativas de Falta
-- Registra os recursos do catálogo (Configurações) e do lançamento
-- por período (Gestão Acadêmica) no sistema de permissões.
-- specs/051-faltas-justificadas
-- Aplicar via SQL Editor (sem CLI Supabase).
-- ============================================

INSERT INTO recursos (codigo, nome, modulo) VALUES
  ('configuracoes.justificativas-falta', 'Justificativas de Falta', 'Configurações'),
  ('gestao-academica.faltas-justificadas', 'Faltas Justificadas', 'Gestão Acadêmica')
ON CONFLICT (codigo) DO NOTHING;
