-- ============================================
-- BRAVERY SGE - Sessão do Portal do Responsável com inatividade
-- Spec 058: Sessão Segura, Financeiro por Período e Expiração do Portal
-- Aplicar via SQL Editor do Supabase antes de usar o código.
-- ============================================

CREATE TABLE IF NOT EXISTS sessoes_portal (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash TEXT NOT NULL UNIQUE,
  auth_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  person_id UUID NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'ativa'
    CHECK (status IN ('ativa', 'expirada', 'encerrada')),
  ultima_atividade_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expira_em TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '60 minutes'),
  aviso_em TIMESTAMPTZ NULL,
  criada_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  encerrada_em TIMESTAMPTZ NULL,
  motivo_encerramento TEXT NULL,
  user_agent TEXT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessoes_portal_status_expira
  ON sessoes_portal (status, expira_em);

CREATE INDEX IF NOT EXISTS idx_sessoes_portal_auth
  ON sessoes_portal (auth_user_id, status);

ALTER TABLE sessoes_portal ENABLE ROW LEVEL SECURITY;

-- Sem policies: acesso somente via service_role (Server Actions/Route Handlers).

CREATE OR REPLACE FUNCTION sessao_portal_criar(
  p_auth_user_id UUID,
  p_person_id UUID,
  p_token_hash TEXT,
  p_user_agent TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_sessao sessoes_portal;
BEGIN
  INSERT INTO sessoes_portal (auth_user_id, person_id, token_hash, user_agent)
  VALUES (p_auth_user_id, p_person_id, p_token_hash, p_user_agent)
  RETURNING * INTO v_sessao;

  RETURN jsonb_build_object(
    'status', 'ativa',
    'id', v_sessao.id,
    'auth_user_id', v_sessao.auth_user_id,
    'person_id', v_sessao.person_id,
    'expira_em', v_sessao.expira_em,
    'ultima_atividade_em', v_sessao.ultima_atividade_em,
    'servidor_agora', NOW()
  );
END;
$$;

CREATE OR REPLACE FUNCTION sessao_portal_obter(p_token_hash TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_sessao sessoes_portal;
BEGIN
  SELECT * INTO v_sessao
    FROM sessoes_portal
   WHERE token_hash = p_token_hash
   LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'ausente');
  END IF;

  IF v_sessao.status = 'ativa' AND v_sessao.expira_em <= NOW() THEN
    UPDATE sessoes_portal
       SET status = 'expirada',
           motivo_encerramento = 'inatividade',
           encerrada_em = NOW()
     WHERE id = v_sessao.id;
    v_sessao.status := 'expirada';
  END IF;

  RETURN jsonb_build_object(
    'status', v_sessao.status,
    'id', v_sessao.id,
    'auth_user_id', v_sessao.auth_user_id,
    'person_id', v_sessao.person_id,
    'expira_em', v_sessao.expira_em,
    'ultima_atividade_em', v_sessao.ultima_atividade_em,
    'servidor_agora', NOW()
  );
END;
$$;

CREATE OR REPLACE FUNCTION sessao_portal_registrar_atividade(
  p_token_hash TEXT,
  p_renovar_em_aviso BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_sessao sessoes_portal;
  v_restante INTERVAL;
  v_renovou BOOLEAN := FALSE;
BEGIN
  SELECT * INTO v_sessao
    FROM sessoes_portal
   WHERE token_hash = p_token_hash
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'ausente');
  END IF;

  IF v_sessao.status <> 'ativa' OR v_sessao.expira_em <= NOW() THEN
    IF v_sessao.status = 'ativa' THEN
      UPDATE sessoes_portal
         SET status = 'expirada',
             motivo_encerramento = 'inatividade',
             encerrada_em = NOW()
       WHERE id = v_sessao.id;
    END IF;
    RETURN jsonb_build_object(
      'status', 'expirada',
      'expira_em', v_sessao.expira_em,
      'servidor_agora', NOW()
    );
  END IF;

  v_restante := v_sessao.expira_em - NOW();

  IF p_renovar_em_aviso OR v_restante > INTERVAL '30 minutes' THEN
    UPDATE sessoes_portal
       SET ultima_atividade_em = NOW(),
           expira_em = NOW() + INTERVAL '60 minutes',
           aviso_em = CASE WHEN v_restante <= INTERVAL '30 minutes' THEN NOW() ELSE NULL END
     WHERE id = v_sessao.id
     RETURNING * INTO v_sessao;
    v_renovou := TRUE;
  ELSIF v_sessao.aviso_em IS NULL THEN
    UPDATE sessoes_portal
       SET aviso_em = NOW()
     WHERE id = v_sessao.id;
  END IF;

  RETURN jsonb_build_object(
    'status', 'ativa',
    'id', v_sessao.id,
    'expira_em', v_sessao.expira_em,
    'ultima_atividade_em', v_sessao.ultima_atividade_em,
    'servidor_agora', NOW(),
    'renovou', v_renovou,
    'em_aviso', (v_sessao.expira_em - NOW()) <= INTERVAL '30 minutes'
  );
END;
$$;

CREATE OR REPLACE FUNCTION sessao_portal_encerrar(
  p_token_hash TEXT,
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
  UPDATE sessoes_portal
     SET status = 'encerrada',
         motivo_encerramento = COALESCE(p_motivo, 'logout'),
         encerrada_em = NOW()
   WHERE token_hash = p_token_hash
     AND status = 'ativa';
  GET DIAGNOSTICS v_qtd = ROW_COUNT;
  RETURN v_qtd > 0;
END;
$$;

REVOKE ALL ON TABLE sessoes_portal FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION sessao_portal_criar(UUID, UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION sessao_portal_obter(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION sessao_portal_registrar_atividade(TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION sessao_portal_encerrar(TEXT, TEXT) FROM PUBLIC, anon, authenticated;

GRANT ALL ON TABLE sessoes_portal TO service_role;
GRANT EXECUTE ON FUNCTION sessao_portal_criar(UUID, UUID, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION sessao_portal_obter(TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION sessao_portal_registrar_atividade(TEXT, BOOLEAN) TO service_role;
GRANT EXECUTE ON FUNCTION sessao_portal_encerrar(TEXT, TEXT) TO service_role;
