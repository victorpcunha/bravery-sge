-- ============================================
-- BRAVERY SGE - Recursos: Entrega de Uniformes
-- Registra o recurso da tela de Gestão Acadêmica (spec 053).
-- Sem auto-grant: o gestor libera visualizar/criar/editar/excluir
-- por perfil em Perfis e Permissões.
-- Aplicar via SQL Editor (sem CLI Supabase).
-- ============================================

INSERT INTO recursos (codigo, nome, modulo) VALUES
  ('gestao-academica.entrega-uniformes', 'Entrega de Uniformes', 'Gestão Acadêmica')
ON CONFLICT (codigo) DO NOTHING;
