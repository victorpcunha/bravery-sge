-- ============================================
-- BRAVERY SGE - Recursos: Acompanhamento de Frequências
-- Registra o recurso da tela de consulta da
-- Gestão Acadêmica (spec 052) no sistema de permissões.
-- Aplicar via SQL Editor (sem CLI Supabase).
-- ============================================

INSERT INTO recursos (codigo, nome, modulo) VALUES
  ('gestao-academica.acompanhamento-frequencias', 'Acompanhamento de Frequências', 'Gestão Acadêmica')
ON CONFLICT (codigo) DO NOTHING;
