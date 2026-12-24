-- ============================================
-- BRAVERY SGE - Sessão interna por credencial e guia
-- Spec 058: Sessão Segura, Financeiro por Período e Expiração do Portal
-- Aplicar via SQL Editor do Supabase antes de usar o código.
-- ============================================

CREATE TABLE IF NOT EXISTS sessoes_internas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  pessoa_id UUID NULL REFERENCES people(id) ON DELETE SET NULL,
  email TEXT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  aba_token_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ativa'
    CHECK (status IN ('ativa', 'substituida', 'encerrada', 'expirada')),
  motivo_encerramento TEXT NULL,
  substituida_por UUID NULL REFERENCES sessoes_internas(id) ON DELETE SET NULL,
  user_agent TEXT NULL,
  criada_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  visto_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  presenca_expira_em TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '120 seconds'),
  fechar_em TIMESTAMPTZ NULL,
  encerrada_em TIMESTAMPTZ NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_sessoes_internas_ativa_por_auth
  ON sessoes_internas (auth_user_id)
  WHERE status = 'ativa';

CREATE INDEX IF NOT EXISTS idx_sessoes_internas_presenca
  ON sessoes_internas (status, presenca_expira_em);

CREATE INDEX IF NOT EXISTS idx_sessoes_internas_fechar
  ON sessoes_internas (status, fechar_em)
  WHERE fechar_em IS NOT NULL;

CREATE TABLE IF NOT EXISTS sessoes_internas_confirmacoes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash TEXT NOT NULL UNIQUE,
  auth_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  pessoa_id UUID NULL REFERENCES people(id) ON DELETE SET NULL,
  email TEXT NULL,
  sessao_anterior_id UUID NULL REFERENCES sessoes_internas(id) ON DELETE SET NULL,
  sessao_guia_anterior_id UUID NULL REFERENCES sessoes_internas(id) ON DELETE SET NULL,
  expira_em TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '120 seconds'),
  criada_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  usada_em TIMESTAMPTZ NULL
);

CREATE INDEX IF NOT EXISTS idx_sessoes_internas_confirmacoes_expira
  ON sessoes_internas_confirmacoes (expira_em)
  WHERE usada_em IS NULL;

ALTER TABLE sessoes_internas ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessoes_internas_confirmacoes ENABLE ROW LEVEL SECURITY;

-- Sem policies: acesso somente via service_role (Server Actions/Route Handler).

CREATE OR REPLACE FUNCTION sessao_interna_criar(
  p_auth_user_id UUID,
  p_pessoa_id UUID,
  p_email TEXT,
  p_token_hash TEXT,
  p_aba_token_hash TEXT,
  p_user_agent TEXT,
  p_encerrar_sessoes_usuario BOOLEAN,
  p_encerrar_sessao_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_nova sessoes_internas;
BEGIN
  IF p_encerrar_sessoes_usuario THEN
    UPDATE sessoes_internas
       SET status = 'substituida',
           motivo_encerramento = 'substituicao',
           encerrada_em = NOW()
     WHERE auth_user_id = p_auth_user_id
       AND status = 'ativa';
  END IF;

  IF p_encerrar_sessao_id IS NOT NULL THEN
    UPDATE sessoes_internas
       SET status = 'encerrada',
           motivo_encerramento = 'substituicao',
           encerrada_em = NOW()
     WHERE id = p_encerrar_sessao_id
       AND status = 'ativa';
  END IF;

  INSERT INTO sessoes_internas (
    auth_user_id, pessoa_id, email, token_hash, aba_token_hash, user_agent
  ) VALUES (
    p_auth_user_id, p_pessoa_id, p_email, p_token_hash, p_aba_token_hash, p_user_agent
  )
  RETURNING * INTO v_nova;

  IF p_encerrar_sessoes_usuario THEN
    UPDATE sessoes_internas
       SET substituida_por = v_nova.id
     WHERE auth_user_id = p_auth_user_id
       AND status = 'substituida'
       AND motivo_encerramento = 'substituicao'
       AND substituida_por IS NULL;
  END IF;

  RETURN to_jsonb(v_nova);
END;
$$;

CREATE OR REPLACE FUNCTION sessao_interna_validar(
  p_token_hash TEXT,
  p_aba_token_hash TEXT,
  p_tocar_presenca BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_sessao sessoes_internas;
BEGIN
  SELECT * INTO v_sessao
    FROM sessoes_internas
   WHERE token_hash = p_token_hash
   LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'ausente');
  END IF;

  IF v_sessao.status <> 'ativa' THEN
    RETURN jsonb_build_object('status', v_sessao.status, 'id', v_sessao.id);
  END IF;

  IF v_sessao.aba_token_hash <> p_aba_token_hash THEN
    RETURN jsonb_build_object('status', 'aba_nao_autorizada', 'id', v_sessao.id);
  END IF;

  IF v_sessao.fechar_em IS NOT NULL AND v_sessao.fechar_em <= NOW() THEN
    UPDATE sessoes_internas
       SET status = 'encerrada',
           motivo_encerramento = 'fechamento_guia',
           encerrada_em = NOW()
     WHERE id = v_sessao.id AND status = 'ativa';
    RETURN jsonb_build_object('status', 'encerrada', 'id', v_sessao.id);
  END IF;

  IF v_sessao.presenca_expira_em <= NOW() THEN
    UPDATE sessoes_internas
       SET status = 'expirada',
           motivo_encerramento = 'presenca_expirada',
           encerrada_em = NOW()
     WHERE id = v_sessao.id AND status = 'ativa';
    RETURN jsonb_build_object('status', 'expirada', 'id', v_sessao.id);
  END IF;

  IF p_tocar_presenca THEN
    UPDATE sessoes_internas
       SET visto_em = NOW(),
           presenca_expira_em = NOW() + INTERVAL '120 seconds',
           fechar_em = NULL
     WHERE id = v_sessao.id
     RETURNING * INTO v_sessao;
  END IF;

  RETURN jsonb_build_object(
    'status', 'ativa',
    'id', v_sessao.id,
    'auth_user_id', v_sessao.auth_user_id,
    'pessoa_id', v_sessao.pessoa_id,
    'email', v_sessao.email,
    'iniciada_em', v_sessao.criada_em,
    'servidor_agora', NOW()
  );
END;
$$;

CREATE OR REPLACE FUNCTION sessao_interna_agendar_fechamento(
  p_token_hash TEXT,
  p_aba_token_hash TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_id UUID;
BEGIN
  SELECT id INTO v_id
    FROM sessoes_internas
   WHERE token_hash = p_token_hash
     AND aba_token_hash = p_aba_token_hash
     AND status = 'ativa'
     AND presenca_expira_em > NOW()
     AND (fechar_em IS NULL OR fechar_em > NOW())
   LIMIT 1;

  IF v_id IS NULL THEN
    RETURN FALSE;
  END IF;

  UPDATE sessoes_internas
     SET fechar_em = NOW() + INTERVAL '5 seconds'
   WHERE id = v_id;
  RETURN TRUE;
END;
$$;

CREATE OR REPLACE FUNCTION sessao_interna_encerrar(
  p_token_hash TEXT,
  p_aba_token_hash TEXT,
  p_motivo TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_qtd INT;
BEGIN
  UPDATE sessoes_internas
     SET status = 'encerrada',
         motivo_encerramento = COALESCE(p_motivo, 'logout'),
         encerrada_em = NOW()
   WHERE token_hash = p_token_hash
     AND aba_token_hash = p_aba_token_hash
     AND status = 'ativa';
  GET DIAGNOSTICS v_qtd = ROW_COUNT;
  RETURN v_qtd > 0;
END;
$$;

-- Contexto único de sessão: pessoa, superadmin, escolas, permissões e ano ativo.
CREATE OR REPLACE FUNCTION sessao_interna_contexto(
  p_auth_user_id UUID,
  p_pessoa_id UUID,
  p_email TEXT
)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  WITH pessoa AS (
    SELECT p.id, p.nome_completo, p.email, p.is_super_admin, p.school_id, p.perfil_id
      FROM people p
     WHERE (p_pessoa_id IS NOT NULL AND p.id = p_pessoa_id)
        OR (p_pessoa_id IS NULL AND lower(p.email) = lower(p_email))
     ORDER BY (p.id = p_pessoa_id) DESC NULLS LAST
     LIMIT 1
  ),
  superadmin AS (
    SELECT COALESCE((SELECT is_super_admin FROM pessoa), FALSE) AS valor
  ),
  vinculos AS (
    SELECT us.school_id
      FROM user_schools us
     WHERE us.user_id = p_auth_user_id
  ),
  escolas_base AS (
    SELECT s.id, s.nome_escola::TEXT AS nome_escola
      FROM schools s
     WHERE (SELECT valor FROM superadmin)
        OR s.id IN (SELECT school_id FROM vinculos)
        OR (
          NOT EXISTS (SELECT 1 FROM vinculos)
          AND s.id = (SELECT school_id FROM pessoa)
        )
  ),
  perfis_ativos AS (
    SELECT pp.perfil_id
      FROM people_perfis pp
      JOIN perfis pf ON pf.id = pp.perfil_id AND pf.ativo = TRUE
     WHERE pp.person_id = (SELECT id FROM pessoa)
    UNION
    SELECT (SELECT perfil_id FROM pessoa)
     WHERE (SELECT perfil_id FROM pessoa) IS NOT NULL
       AND NOT EXISTS (
         SELECT 1 FROM people_perfis pp WHERE pp.person_id = (SELECT id FROM pessoa)
       )
  ),
  perms AS (
    SELECT r.codigo,
           bool_or(pp.visualizar) AS visualizar,
           bool_or(pp.criar) AS criar,
           bool_or(pp.editar) AS editar,
           bool_or(pp.excluir) AS excluir
      FROM perfis_permissoes pp
      JOIN perfis_ativos pa ON pa.perfil_id = pp.perfil_id
      JOIN recursos r ON r.id = pp.recurso_id
     WHERE pp.school_id = (SELECT school_id FROM pessoa)
     GROUP BY r.codigo
  ),
  escola_padrao AS (
    SELECT CASE
      WHEN (SELECT valor FROM superadmin) THEN NULL
      ELSE COALESCE(
        (SELECT school_id FROM pessoa),
        (SELECT id FROM escolas_base ORDER BY nome_escola LIMIT 1)
      )
    END AS id
  )
  SELECT jsonb_build_object(
    'pessoa', (
      SELECT jsonb_build_object(
        'id', id,
        'nomeCompleto', nome_completo,
        'email', email,
        'isSuperAdmin', is_super_admin,
        'schoolId', school_id
      ) FROM pessoa
    ),
    'isSuperAdmin', (SELECT valor FROM superadmin),
    'escolas', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', id, 'nome_escola', nome_escola) ORDER BY nome_escola)
        FROM escolas_base
    ), '[]'::jsonb),
    'schoolIds', COALESCE((
      SELECT jsonb_agg(id) FROM escolas_base
    ), '[]'::jsonb),
    'escolaPadraoId', (SELECT id FROM escola_padrao),
    'permissoes', COALESCE((
      SELECT jsonb_object_agg(
        codigo,
        jsonb_build_object(
          'visualizar', visualizar,
          'criar', criar,
          'editar', editar,
          'excluir', excluir
        )
      ) FROM perms
    ), '{}'::jsonb),
    'anoLetivoAtivo', (
      SELECT jsonb_build_object('id', a.id, 'descricao', a.descricao)
        FROM academico_anos_letivos a
       WHERE a.school_id = (SELECT id FROM escola_padrao)
         AND a.status = 'ativo'
       ORDER BY a.descricao DESC
       LIMIT 1
    )
  );
$$;

REVOKE ALL ON TABLE sessoes_internas FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE sessoes_internas_confirmacoes FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION sessao_interna_criar(UUID, UUID, TEXT, TEXT, TEXT, TEXT, BOOLEAN, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION sessao_interna_validar(TEXT, TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION sessao_interna_agendar_fechamento(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION sessao_interna_encerrar(TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION sessao_interna_contexto(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE sessoes_internas TO service_role;
GRANT ALL ON TABLE sessoes_internas_confirmacoes TO service_role;
GRANT EXECUTE ON FUNCTION sessao_interna_criar(UUID, UUID, TEXT, TEXT, TEXT, TEXT, BOOLEAN, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION sessao_interna_validar(TEXT, TEXT, BOOLEAN) TO service_role;
GRANT EXECUTE ON FUNCTION sessao_interna_agendar_fechamento(TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION sessao_interna_encerrar(TEXT, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION sessao_interna_contexto(UUID, UUID, TEXT) TO service_role;
