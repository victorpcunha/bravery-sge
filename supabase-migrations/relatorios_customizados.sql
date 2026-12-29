-- ============================================
-- BRAVERY SGE - Relatórios Customizados em Documentos
-- Feature: 060-relatorios-customizados
-- Aplicar via SQL Editor do Supabase antes de usar a aba Relatórios.
-- ============================================

-- ----------------------------------------------------------------------------
-- 1. Preferências de relatórios (da escola, independentes do usuário criador)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS relatorios_preferencias (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  nome VARCHAR(120) NOT NULL CHECK (btrim(nome) <> ''),
  entidade TEXT NOT NULL CHECK (btrim(entidade) <> ''),
  filtros JSONB NOT NULL DEFAULT '[]'::jsonb,
  colunas JSONB NOT NULL DEFAULT '[]'::jsonb,
  ordenacao JSONB NULL,
  agrupamento TEXT NULL,
  criado_por UUID REFERENCES people(id) ON DELETE SET NULL,
  atualizado_por UUID REFERENCES people(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_relatorios_pref_filtros_array CHECK (jsonb_typeof(filtros) = 'array'),
  CONSTRAINT chk_relatorios_pref_colunas_array CHECK (jsonb_typeof(colunas) = 'array')
);

CREATE UNIQUE INDEX IF NOT EXISTS relatorios_preferencias_school_nome_uniq
  ON relatorios_preferencias (school_id, lower(btrim(nome)));

CREATE INDEX IF NOT EXISTS relatorios_preferencias_school_updated_idx
  ON relatorios_preferencias (school_id, updated_at DESC);

DROP TRIGGER IF EXISTS relatorios_preferencias_updated_at ON relatorios_preferencias;
CREATE TRIGGER relatorios_preferencias_updated_at
BEFORE UPDATE ON relatorios_preferencias
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- Acesso somente via Server Actions (service_role). Sem policies para anon/authenticated.
ALTER TABLE relatorios_preferencias ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.relatorios_preferencias FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.relatorios_preferencias TO service_role;

COMMENT ON TABLE relatorios_preferencias IS
  'Preferências de relatórios customizados compartilhadas pelos usuários de uma escola (spec 060)';
COMMENT ON COLUMN relatorios_preferencias.filtros IS
  'Lista JSON de filtros: [{ campo, operador, valor, valorAte? }] com valores brutos (UUID/enum/data ISO/número em string)';
COMMENT ON COLUMN relatorios_preferencias.colunas IS
  'Lista JSON ordenada de ids de campos selecionados como colunas';
COMMENT ON COLUMN relatorios_preferencias.ordenacao IS
  'Ordenação: { campo: string, direcao: "asc" | "desc" } ou NULL';
COMMENT ON COLUMN relatorios_preferencias.agrupamento IS
  'Id do campo de agrupamento (presente em colunas) ou NULL para nenhum';

-- ----------------------------------------------------------------------------
-- 2. Função auxiliar: categoria da turma (mesma precedência de matricula-referencia.ts)
--    0 = curricular, 1 = AEE, 2 = complementar, 3 = outra
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.relatorios_categoria_turma(p_tipos JSONB)
RETURNS INTEGER
LANGUAGE sql
IMMUTABLE
AS $$
  WITH vals AS (
    SELECT lower(btrim(x)) AS v
    FROM jsonb_array_elements_text(
      CASE
        WHEN p_tipos IS NULL THEN '[]'::jsonb
        WHEN jsonb_typeof(p_tipos) = 'array' THEN p_tipos
        ELSE jsonb_build_array(p_tipos #>> '{}')
      END
    ) AS t(x)
  )
  SELECT CASE
    WHEN EXISTS (
      SELECT 1 FROM vals WHERE v IN ('6', '9') OR v LIKE '%curricular%'
    ) THEN 0
    WHEN EXISTS (
      SELECT 1 FROM vals WHERE v = '5' OR v LIKE '%aee%' OR v LIKE '%atendimento educacional%'
    ) THEN 1
    WHEN EXISTS (
      SELECT 1 FROM vals WHERE v = '4' OR v LIKE '%complementar%'
    ) THEN 2
    ELSE 3
  END;
$$;

REVOKE ALL ON FUNCTION public.relatorios_categoria_turma(jsonb) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.relatorios_categoria_turma(jsonb) TO service_role;

-- ----------------------------------------------------------------------------
-- 3. Views das entidades do pacote essencial
--    Acesso apenas via service_role; security_invoker como defesa adicional.
-- ----------------------------------------------------------------------------

-- 3.1 Alunos Matriculados (linha = matrícula)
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
  s.email AS escola_email
FROM public.academico_matriculas m
LEFT JOIN public.people a ON a.id = m.aluno_id
LEFT JOIN public.turmas t ON t.id = m.turma_id
LEFT JOIN public.academico_anos_letivos al ON al.id = m.ano_letivo_id
LEFT JOIN public.academico_etapas_ensino e
  ON e.id = COALESCE(m.etapa_ensino_id, t.etapa_ensino_id)
LEFT JOIN public.schools s ON s.id = m.school_id;

ALTER VIEW public.relatorios_vw_matriculas SET (security_invoker = true);
REVOKE ALL ON TABLE public.relatorios_vw_matriculas FROM anon, authenticated;
GRANT SELECT ON TABLE public.relatorios_vw_matriculas TO service_role;
COMMENT ON VIEW public.relatorios_vw_matriculas IS
  'Relatório customizado — Alunos Matriculados (uma linha por matrícula; spec 060)';

-- 3.2 Turmas (linha = turma)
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
  ) AS profissionais_nomes
FROM public.turmas t
LEFT JOIN public.academico_anos_letivos al ON al.id = t.ano_letivo_id
LEFT JOIN public.academico_etapas_ensino e ON e.id = t.etapa_ensino_id
LEFT JOIN public.schools s ON s.id = t.school_id;

ALTER VIEW public.relatorios_vw_turmas SET (security_invoker = true);
REVOKE ALL ON TABLE public.relatorios_vw_turmas FROM anon, authenticated;
GRANT SELECT ON TABLE public.relatorios_vw_turmas TO service_role;
COMMENT ON VIEW public.relatorios_vw_turmas IS
  'Relatório customizado — Turmas (uma linha por turma; spec 060)';

-- 3.3 Profissionais (linha = vínculo profissional)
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
  s.nome_escola AS escola_nome
FROM public.vinculos_profissionais v
LEFT JOIN public.people p ON p.id = v.person_id
LEFT JOIN public.funcoes_profissionais f ON f.id = v.funcao_id
LEFT JOIN public.schools s ON s.id = v.school_id;

ALTER VIEW public.relatorios_vw_profissionais SET (security_invoker = true);
REVOKE ALL ON TABLE public.relatorios_vw_profissionais FROM anon, authenticated;
GRANT SELECT ON TABLE public.relatorios_vw_profissionais TO service_role;
COMMENT ON VIEW public.relatorios_vw_profissionais IS
  'Relatório customizado — Profissionais (uma linha por vínculo profissional; spec 060)';

-- 3.4 Responsáveis (linha = vínculo responsável × aluno; turma/ano da matrícula de referência)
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
  s.nome_escola AS escola_nome
FROM public.responsavel_alunos ra
JOIN public.people a ON a.id = ra.aluno_id
LEFT JOIN public.people r ON r.id = ra.responsavel_id
LEFT JOIN public.schools s ON s.id = a.school_id
LEFT JOIN LATERAL (
  SELECT m.turma_id, m.ano_letivo_id, m.etapa_ensino_id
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
  ON er.id = COALESCE(mr.etapa_ensino_id, tr.etapa_ensino_id);

ALTER VIEW public.relatorios_vw_responsaveis SET (security_invoker = true);
REVOKE ALL ON TABLE public.relatorios_vw_responsaveis FROM anon, authenticated;
GRANT SELECT ON TABLE public.relatorios_vw_responsaveis TO service_role;
COMMENT ON VIEW public.relatorios_vw_responsaveis IS
  'Relatório customizado — Responsáveis (uma linha por vínculo responsável × aluno; matrícula de referência para turma/ano; spec 060)';

-- 3.5 Ocorrências (linha = ocorrência × aluno)
CREATE OR REPLACE VIEW public.relatorios_vw_ocorrencias AS
SELECT
  o.school_id,
  o.id AS ocorrencia_id,
  oa.aluno_id,
  o.turma_id,
  o.titulo AS ocorrencia_titulo,
  o.tipo AS ocorrencia_tipo,
  o.data_ocorrencia AS ocorrencia_data,
  o.detalhes AS ocorrencia_detalhes,
  COALESCE(o.apresentar_portal, false) AS ocorrencia_apresentar_portal,
  a.nome_completo AS aluno_nome,
  a.cpf AS aluno_cpf,
  (
    SELECT string_agg(DISTINCT p.nome_completo, ', ' ORDER BY p.nome_completo)
    FROM public.ocorrencias_profissionais op
    JOIN public.people p ON p.id = op.profissional_id
    WHERE op.ocorrencia_id = o.id
  ) AS profissionais_nomes,
  rp.nome_completo AS registrado_por_nome,
  t.nome AS turma_nome,
  s.nome_escola AS escola_nome
FROM public.ocorrencias_alunos oa
JOIN public.ocorrencias o ON o.id = oa.ocorrencia_id
LEFT JOIN public.people a ON a.id = oa.aluno_id
LEFT JOIN public.people rp ON rp.id = o.created_by
LEFT JOIN public.turmas t ON t.id = o.turma_id
LEFT JOIN public.schools s ON s.id = o.school_id;

ALTER VIEW public.relatorios_vw_ocorrencias SET (security_invoker = true);
REVOKE ALL ON TABLE public.relatorios_vw_ocorrencias FROM anon, authenticated;
GRANT SELECT ON TABLE public.relatorios_vw_ocorrencias TO service_role;
COMMENT ON VIEW public.relatorios_vw_ocorrencias IS
  'Relatório customizado — Ocorrências (uma linha por ocorrência × aluno; spec 060)';

-- 3.6 Entregas de Uniformes (linha = entrega; turma da matrícula de referência no ano)
CREATE OR REPLACE VIEW public.relatorios_vw_uniformes AS
SELECT
  u.school_id,
  u.id AS entrega_id,
  u.aluno_id,
  mr.turma_id,
  u.ano_letivo_id,
  u.camisa_tamanho AS entrega_camisa_tamanho,
  u.camisa_quantidade AS entrega_camisa_quantidade,
  u.calca_tamanho AS entrega_calca_tamanho,
  u.calca_quantidade AS entrega_calca_quantidade,
  u.created_at AS entrega_data,
  rp.nome_completo AS entrega_registrado_por,
  a.nome_completo AS aluno_nome,
  a.cpf AS aluno_cpf,
  tr.nome AS turma_nome,
  al.descricao AS ano_letivo_descricao,
  al.status AS ano_letivo_status,
  al.data_inicio AS ano_letivo_data_inicio,
  al.data_termino AS ano_letivo_data_fim,
  s.nome_escola AS escola_nome
FROM public.academico_uniformes_entregas u
LEFT JOIN public.people a ON a.id = u.aluno_id
LEFT JOIN public.people rp ON rp.id = u.registrado_por
LEFT JOIN public.academico_anos_letivos al ON al.id = u.ano_letivo_id
LEFT JOIN public.schools s ON s.id = u.school_id
LEFT JOIN LATERAL (
  SELECT m.turma_id
  FROM public.academico_matriculas m
  LEFT JOIN public.turmas t ON t.id = m.turma_id
  WHERE m.aluno_id = u.aluno_id
    AND m.ano_letivo_id = u.ano_letivo_id
    AND m.school_id = u.school_id
  ORDER BY
    public.relatorios_categoria_turma(t.tipos_turma),
    CASE WHEN m.ativo AND m.situacao = 'Ativo' THEN 0 ELSE 1 END,
    m.data_matricula DESC NULLS LAST,
    m.created_at DESC NULLS LAST
  LIMIT 1
) mr ON true
LEFT JOIN public.turmas tr ON tr.id = mr.turma_id;

ALTER VIEW public.relatorios_vw_uniformes SET (security_invoker = true);
REVOKE ALL ON TABLE public.relatorios_vw_uniformes FROM anon, authenticated;
GRANT SELECT ON TABLE public.relatorios_vw_uniformes TO service_role;
COMMENT ON VIEW public.relatorios_vw_uniformes IS
  'Relatório customizado — Entregas de Uniformes (uma linha por entrega; spec 060)';

-- 3.7 Mensalidades (linha = mensalidade)
CREATE OR REPLACE VIEW public.relatorios_vw_mensalidades AS
SELECT
  p.school_id,
  m.id AS mensalidade_id,
  p.id AS plano_id,
  p.matricula_id,
  mat.aluno_id,
  mat.turma_id,
  p.ano_letivo_id,
  p.responsavel_id,
  m.competencia AS mensalidade_competencia,
  m.numero_parcela AS mensalidade_numero_parcela,
  m.valor AS mensalidade_valor,
  m.valor_original AS mensalidade_valor_original,
  m.desconto_valor AS mensalidade_desconto_valor,
  m.desconto_percentual AS mensalidade_desconto_percentual,
  m.vencimento AS mensalidade_vencimento,
  m.situacao AS mensalidade_situacao,
  m.pago_em AS mensalidade_pago_em,
  m.forma_baixa AS mensalidade_forma_baixa,
  (m.situacao = 'pendente' AND m.vencimento < CURRENT_DATE) AS mensalidade_vencida,
  p.valor_mensalidade AS plano_valor_mensalidade,
  p.dia_vencimento AS plano_dia_vencimento,
  p.situacao AS plano_situacao,
  p.mes_inicial AS plano_mes_inicial,
  p.mes_final AS plano_mes_final,
  a.nome_completo AS aluno_nome,
  a.cpf AS aluno_cpf,
  t.nome AS turma_nome,
  al.descricao AS ano_letivo_descricao,
  al.status AS ano_letivo_status,
  al.data_inicio AS ano_letivo_data_inicio,
  al.data_termino AS ano_letivo_data_fim,
  r.nome_completo AS responsavel_nome,
  r.cpf AS responsavel_cpf,
  s.nome_escola AS escola_nome
FROM public.faturamento_mensalidades m
JOIN public.faturamento_planos p ON p.id = m.plano_id
LEFT JOIN public.academico_matriculas mat ON mat.id = p.matricula_id
LEFT JOIN public.people a ON a.id = mat.aluno_id
LEFT JOIN public.turmas t ON t.id = mat.turma_id
LEFT JOIN public.people r ON r.id = p.responsavel_id
LEFT JOIN public.academico_anos_letivos al ON al.id = p.ano_letivo_id
LEFT JOIN public.schools s ON s.id = p.school_id;

ALTER VIEW public.relatorios_vw_mensalidades SET (security_invoker = true);
REVOKE ALL ON TABLE public.relatorios_vw_mensalidades FROM anon, authenticated;
GRANT SELECT ON TABLE public.relatorios_vw_mensalidades TO service_role;
COMMENT ON VIEW public.relatorios_vw_mensalidades IS
  'Relatório customizado — Mensalidades (uma linha por mensalidade; vencida derivada; spec 060)';

-- ----------------------------------------------------------------------------
-- 4. Índices de apoio para as views (todos idempotentes)
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_rel_matriculas_school_ano_turma
  ON public.academico_matriculas (school_id, ano_letivo_id, turma_id);
CREATE INDEX IF NOT EXISTS idx_rel_matriculas_aluno_ano
  ON public.academico_matriculas (aluno_id, ano_letivo_id);
CREATE INDEX IF NOT EXISTS idx_rel_turmas_school_ano
  ON public.turmas (school_id, ano_letivo_id);
CREATE INDEX IF NOT EXISTS idx_rel_vinculos_school_funcao
  ON public.vinculos_profissionais (school_id, funcao_id);
CREATE INDEX IF NOT EXISTS idx_rel_responsavel_alunos_aluno
  ON public.responsavel_alunos (aluno_id);
CREATE INDEX IF NOT EXISTS idx_rel_responsavel_alunos_responsavel
  ON public.responsavel_alunos (responsavel_id);
