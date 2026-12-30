-- ============================================
-- BRAVERY SGE - Relatórios Customizados: Ajustes de Campos, Colunas e Agrupamento
-- Feature: 069-relatorios-ajustes-campos
-- Aplicar via SQL Editor do Supabase (idempotente).
-- ============================================

-- ----------------------------------------------------------------------------
-- 1. Preferência: exibir coluna do agrupamento no detalhe
-- ----------------------------------------------------------------------------
ALTER TABLE public.relatorios_preferencias
  ADD COLUMN IF NOT EXISTS exibir_coluna_agrupamento BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN public.relatorios_preferencias.exibir_coluna_agrupamento IS
  'Quando true, a coluna do campo de agrupamento também é exibida nas linhas de detalhe (pré-visualização/PDF). Default false.';

-- ----------------------------------------------------------------------------
-- 2. Views de relatório: acrescentar colunas ao final (CREATE OR REPLACE VIEW)
--    Colunas existentes são mantidas para compatibilidade.
-- ----------------------------------------------------------------------------

-- 2.1 Alunos Matriculados (linha = matrícula)
CREATE OR REPLACE VIEW public.relatorios_vw_matriculas AS
SELECT
  m.school_id,
  m.id AS matricula_id,
  m.aluno_id,
  m.turma_id,
  m.ano_letivo_id,
  COALESCE(m.etapa_ensino_id, t.etapa_ensino_id) AS etapa_id,
  a.nome_completo AS aluno_nome,
  a.cpf AS aluno_cpf,
  a.data_nascimento AS aluno_data_nascimento,
  a.sexo AS aluno_sexo,
  a.cor_raca AS aluno_cor_raca,
  a.nacionalidade AS aluno_nacionalidade,
  a.inep_id AS aluno_inep_id,
  a.filiacao_1 AS aluno_filiacao_1,
  a.filiacao_2 AS aluno_filiacao_2,
  a.email AS aluno_email,
  a.whatsapp AS aluno_whatsapp,
  a.telefone_celular AS aluno_telefone_celular,
  a.logradouro AS aluno_logradouro,
  a.numero AS aluno_numero,
  a.bairro AS aluno_bairro,
  a.complemento AS aluno_complemento,
  m.situacao AS matricula_situacao,
  m.data_matricula AS matricula_data,
  m.data_saida AS matricula_data_saida,
  m.forma_ingresso AS matricula_forma_ingresso,
  m.codigo_inep AS matricula_codigo_inep,
  m.codigo_matricula AS matricula_codigo,
  m.numero_chamada AS matricula_numero_chamada,
  m.ativo AS matricula_ativa,
  t.nome AS turma_nome,
  t.codigo_inep AS turma_codigo_inep,
  t.turnos AS turma_turnos,
  t.ativo AS turma_ativa,
  al.descricao AS ano_letivo_descricao,
  al.status AS ano_letivo_status,
  al.data_inicio AS ano_letivo_data_inicio,
  al.data_termino AS ano_letivo_data_fim,
  e.etapa_nome AS etapa_nome,
  s.nome_escola AS escola_nome,
  COALESCE(s.cnpj_escola, s.cnpj) AS escola_cnpj,
  s.telefone_1 AS escola_telefone,
  s.email AS escola_email,
  a.telefone_secundario AS aluno_telefone_secundario,
  CASE WHEN COALESCE(t.fechada, false) THEN 'fechada' ELSE 'ativa' END AS turma_situacao,
  m.subetapa_id AS subetapa_id,
  sb.nome AS subetapa_nome
FROM public.academico_matriculas m
LEFT JOIN public.people a ON a.id = m.aluno_id
LEFT JOIN public.turmas t ON t.id = m.turma_id
LEFT JOIN public.academico_anos_letivos al ON al.id = m.ano_letivo_id
LEFT JOIN public.academico_etapas_ensino e
  ON e.id = COALESCE(m.etapa_ensino_id, t.etapa_ensino_id)
LEFT JOIN public.schools s ON s.id = m.school_id
LEFT JOIN public.academico_subetapas sb ON sb.id = m.subetapa_id;

ALTER VIEW public.relatorios_vw_matriculas SET (security_invoker = true);
REVOKE ALL ON TABLE public.relatorios_vw_matriculas FROM anon, authenticated;
GRANT SELECT ON TABLE public.relatorios_vw_matriculas TO service_role;
COMMENT ON VIEW public.relatorios_vw_matriculas IS
  'Relatório customizado — Alunos Matriculados (uma linha por matrícula; spec 060 + ajustes 069)';

-- 2.2 Turmas (linha = turma)
CREATE OR REPLACE VIEW public.relatorios_vw_turmas AS
SELECT
  t.school_id,
  t.id AS turma_id,
  t.ano_letivo_id,
  t.etapa_ensino_id AS etapa_id,
  t.nome AS turma_nome,
  t.codigo_inep AS turma_codigo_inep,
  t.ativo AS turma_ativa,
  t.capacidade_alunos AS turma_capacidade,
  t.turnos AS turma_turnos,
  t.dias_funcionamento AS turma_dias_funcionamento,
  t.tipos_turma AS turma_tipos,
  t.created_at AS turma_criada_em,
  COALESCE(t.fechada, false) AS turma_fechada,
  al.descricao AS ano_letivo_descricao,
  al.status AS ano_letivo_status,
  al.data_inicio AS ano_letivo_data_inicio,
  al.data_termino AS ano_letivo_data_fim,
  e.etapa_nome AS etapa_nome,
  s.nome_escola AS escola_nome,
  (
    SELECT string_agg(DISTINCT p.nome_completo, ', ' ORDER BY p.nome_completo)
    FROM public.turmas_profissionais tp
    JOIN public.people p ON p.id = tp.person_id
    WHERE tp.turma_id = t.id AND tp.ativo = true
  ) AS profissionais_nomes,
  CASE WHEN COALESCE(t.fechada, false) THEN 'fechada' ELSE 'ativa' END AS turma_situacao,
  (
    SELECT string_agg(sb.nome, ', ' ORDER BY sb.nome)
    FROM public.academico_subetapas sb
    WHERE sb.id = ANY(COALESCE(t.multietapa_subetapas_ids, '{}'::uuid[]))
  ) AS subetapas_nomes
FROM public.turmas t
LEFT JOIN public.academico_anos_letivos al ON al.id = t.ano_letivo_id
LEFT JOIN public.academico_etapas_ensino e ON e.id = t.etapa_ensino_id
LEFT JOIN public.schools s ON s.id = t.school_id;

ALTER VIEW public.relatorios_vw_turmas SET (security_invoker = true);
REVOKE ALL ON TABLE public.relatorios_vw_turmas FROM anon, authenticated;
GRANT SELECT ON TABLE public.relatorios_vw_turmas TO service_role;
COMMENT ON VIEW public.relatorios_vw_turmas IS
  'Relatório customizado — Turmas (uma linha por turma; spec 060 + ajustes 069)';

-- 2.3 Profissionais (linha = vínculo profissional)
CREATE OR REPLACE VIEW public.relatorios_vw_profissionais AS
SELECT
  v.school_id,
  v.id AS vinculo_id,
  v.person_id AS pessoa_id,
  v.funcao_id,
  p.nome_completo AS pessoa_nome,
  p.cpf AS pessoa_cpf,
  p.data_nascimento AS pessoa_data_nascimento,
  p.sexo AS pessoa_sexo,
  p.email AS pessoa_email,
  p.telefone_celular AS pessoa_telefone_celular,
  p.telefone_fixo AS pessoa_telefone_fixo,
  p.whatsapp AS pessoa_whatsapp,
  f.nome AS funcao_nome,
  v.regime_contratacao AS vinculo_regime,
  v.situacao AS vinculo_situacao,
  v.data_inicio AS vinculo_data_inicio,
  v.data_termino AS vinculo_data_termino,
  v.carga_horaria AS vinculo_carga_horaria,
  v.observacoes AS vinculo_observacoes,
  s.nome_escola AS escola_nome,
  p.telefone_secundario AS pessoa_telefone_secundario
FROM public.vinculos_profissionais v
LEFT JOIN public.people p ON p.id = v.person_id
LEFT JOIN public.funcoes_profissionais f ON f.id = v.funcao_id
LEFT JOIN public.schools s ON s.id = v.school_id;

ALTER VIEW public.relatorios_vw_profissionais SET (security_invoker = true);
REVOKE ALL ON TABLE public.relatorios_vw_profissionais FROM anon, authenticated;
GRANT SELECT ON TABLE public.relatorios_vw_profissionais TO service_role;
COMMENT ON VIEW public.relatorios_vw_profissionais IS
  'Relatório customizado — Profissionais (uma linha por vínculo profissional; spec 060 + ajustes 069)';

-- 2.4 Responsáveis (linha = vínculo responsável × aluno; turma/ano/etapa/subetapa da matrícula de referência)
CREATE OR REPLACE VIEW public.relatorios_vw_responsaveis AS
SELECT
  a.school_id,
  ra.id AS vinculo_id,
  ra.responsavel_id,
  ra.aluno_id,
  mr.turma_id,
  mr.ano_letivo_id,
  r.nome_completo AS responsavel_nome,
  r.cpf AS responsavel_cpf,
  r.email AS responsavel_email,
  r.whatsapp AS responsavel_whatsapp,
  r.telefone_celular AS responsavel_telefone_celular,
  r.telefone_fixo AS responsavel_telefone_fixo,
  COALESCE(ra.responsavel_financeiro, false) AS responsavel_financeiro,
  ra.tipo_vinculo AS vinculo_tipo,
  COALESCE(ra.principal, false) AS vinculo_principal,
  COALESCE(ra.autorizado_retirar, false) AS autorizado_retirar,
  COALESCE(ra.autorizado_boleto, false) AS autorizado_boleto,
  a.nome_completo AS aluno_nome,
  a.cpf AS aluno_cpf,
  a.data_nascimento AS aluno_data_nascimento,
  tr.nome AS turma_nome,
  COALESCE(mr.etapa_ensino_id, tr.etapa_ensino_id) AS etapa_id,
  alr.descricao AS ano_letivo_descricao,
  alr.status AS ano_letivo_status,
  alr.data_inicio AS ano_letivo_data_inicio,
  alr.data_termino AS ano_letivo_data_fim,
  er.etapa_nome AS etapa_nome,
  s.nome_escola AS escola_nome,
  mr.subetapa_id AS subetapa_id,
  sbr.nome AS subetapa_nome
FROM public.responsavel_alunos ra
JOIN public.people a ON a.id = ra.aluno_id
LEFT JOIN public.people r ON r.id = ra.responsavel_id
LEFT JOIN public.schools s ON s.id = a.school_id
LEFT JOIN LATERAL (
  SELECT m.turma_id, m.ano_letivo_id, m.etapa_ensino_id, m.subetapa_id
  FROM public.academico_matriculas m
  LEFT JOIN public.turmas t ON t.id = m.turma_id
  WHERE m.aluno_id = ra.aluno_id
    AND m.school_id = a.school_id
  ORDER BY
    public.relatorios_categoria_turma(t.tipos_turma),
    CASE WHEN m.ativo AND m.situacao = 'Ativo' THEN 0 ELSE 1 END,
    m.data_matricula DESC NULLS LAST,
    m.created_at DESC NULLS LAST
  LIMIT 1
) mr ON true
LEFT JOIN public.turmas tr ON tr.id = mr.turma_id
LEFT JOIN public.academico_anos_letivos alr ON alr.id = mr.ano_letivo_id
LEFT JOIN public.academico_etapas_ensino er
  ON er.id = COALESCE(mr.etapa_ensino_id, tr.etapa_ensino_id)
LEFT JOIN public.academico_subetapas sbr ON sbr.id = mr.subetapa_id;

ALTER VIEW public.relatorios_vw_responsaveis SET (security_invoker = true);
REVOKE ALL ON TABLE public.relatorios_vw_responsaveis FROM anon, authenticated;
GRANT SELECT ON TABLE public.relatorios_vw_responsaveis TO service_role;
COMMENT ON VIEW public.relatorios_vw_responsaveis IS
  'Relatório customizado — Responsáveis (uma linha por vínculo responsável × aluno; matrícula de referência para turma/ano/etapa/subetapa; spec 060 + ajustes 069)';
