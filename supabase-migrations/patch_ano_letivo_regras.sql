-- ============================================
-- BRAVERY SGE - Regras de Situação e Encerramento do Ano Letivo
-- RPCs transacionais (criar, ativar e encerrar ano letivo)
-- ============================================
-- Regras:
--  - No máximo um ano letivo 'ativo' por escola (legado com 2+ ativos é preservado;
--    novas ativações/criações como ativo são bloqueadas enquanto houver ativo).
--  - No máximo um ano letivo 'planejamento' por escola (regra existente).
--  - Encerramento somente de ano 'ativo' e somente quando todas as turmas do ano
--    estiverem com fechada = true (turma aberta = COALESCE(fechada, false) = false).
--  - data_termino é apenas informativa: nenhuma transição é feita por data.
--  - Operações da mesma escola são serializadas com pg_advisory_xact_lock.
--  - Os textos das mensagens ficam no módulo neutro TS (src/lib/ano-letivo-regras.ts);
--    as funções retornam códigos e dados estruturados.
-- ============================================

CREATE OR REPLACE FUNCTION public.academico_ano_letivo_criar(
  p_school_id UUID,
  p_descricao TEXT,
  p_data_inicio DATE,
  p_data_termino DATE,
  p_status TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
  v_anos_ativos JSONB;
  v_anos_planejamento JSONB;
  v_ano public.academico_anos_letivos%ROWTYPE;
BEGIN
  IF p_status IS NULL OR p_status NOT IN ('ativo', 'planejamento') THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'status_invalido');
  END IF;

  IF p_school_id IS NULL
     OR p_descricao IS NULL
     OR btrim(p_descricao) = ''
     OR p_data_inicio IS NULL
     OR p_data_termino IS NULL
     OR p_data_termino < p_data_inicio THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'dados_invalidos');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('academico_ano_letivo:' || p_school_id::text));

  IF p_status = 'ativo' THEN
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object('id', a.id, 'descricao', a.descricao)
        ORDER BY a.descricao DESC
      ),
      '[]'::jsonb
    )
    INTO v_anos_ativos
    FROM public.academico_anos_letivos a
    WHERE a.school_id = p_school_id
      AND a.status = 'ativo';

    IF jsonb_array_length(v_anos_ativos) > 0 THEN
      RETURN jsonb_build_object(
        'ok', false,
        'codigo', 'ano_ativo_existente',
        'anos_ativos', v_anos_ativos
      );
    END IF;
  ELSE
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object('id', a.id, 'descricao', a.descricao)
        ORDER BY a.descricao DESC
      ),
      '[]'::jsonb
    )
    INTO v_anos_planejamento
    FROM public.academico_anos_letivos a
    WHERE a.school_id = p_school_id
      AND a.status = 'planejamento';

    IF jsonb_array_length(v_anos_planejamento) > 0 THEN
      RETURN jsonb_build_object(
        'ok', false,
        'codigo', 'ano_planejamento_existente',
        'ano_planejamento', v_anos_planejamento->0
      );
    END IF;
  END IF;

  INSERT INTO public.academico_anos_letivos (
    school_id,
    descricao,
    data_inicio,
    data_termino,
    status
  )
  VALUES (
    p_school_id,
    btrim(p_descricao),
    p_data_inicio,
    p_data_termino,
    p_status
  )
  RETURNING * INTO v_ano;

  RETURN jsonb_build_object('ok', true, 'ano', to_jsonb(v_ano));
END;
$$;

CREATE OR REPLACE FUNCTION public.academico_ano_letivo_ativar(
  p_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
  v_ano public.academico_anos_letivos%ROWTYPE;
  v_anterior public.academico_anos_letivos%ROWTYPE;
  v_anos_ativos JSONB;
BEGIN
  IF p_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'ano_nao_encontrado');
  END IF;

  SELECT * INTO v_ano
  FROM public.academico_anos_letivos
  WHERE id = p_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'ano_nao_encontrado');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('academico_ano_letivo:' || v_ano.school_id::text));

  SELECT * INTO v_ano
  FROM public.academico_anos_letivos
  WHERE id = p_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'ano_nao_encontrado');
  END IF;

  IF v_ano.status <> 'planejamento' THEN
    RETURN jsonb_build_object(
      'ok', false,
      'codigo', 'status_invalido',
      'status_atual', v_ano.status
    );
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object('id', a.id, 'descricao', a.descricao)
      ORDER BY a.descricao DESC
    ),
    '[]'::jsonb
  )
  INTO v_anos_ativos
  FROM public.academico_anos_letivos a
  WHERE a.school_id = v_ano.school_id
    AND a.status = 'ativo'
    AND a.id <> p_id;

  IF jsonb_array_length(v_anos_ativos) > 0 THEN
    RETURN jsonb_build_object(
      'ok', false,
      'codigo', 'ano_ativo_existente',
      'anos_ativos', v_anos_ativos
    );
  END IF;

  v_anterior := v_ano;

  UPDATE public.academico_anos_letivos
  SET status = 'ativo'
  WHERE id = p_id
  RETURNING * INTO v_ano;

  RETURN jsonb_build_object(
    'ok', true,
    'anterior', to_jsonb(v_anterior),
    'ano', to_jsonb(v_ano)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.academico_ano_letivo_encerrar(
  p_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
AS $$
DECLARE
  v_ano public.academico_anos_letivos%ROWTYPE;
  v_anterior public.academico_anos_letivos%ROWTYPE;
  v_turmas_abertas JSONB;
BEGIN
  IF p_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'ano_nao_encontrado');
  END IF;

  SELECT * INTO v_ano
  FROM public.academico_anos_letivos
  WHERE id = p_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'ano_nao_encontrado');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('academico_ano_letivo:' || v_ano.school_id::text));

  SELECT * INTO v_ano
  FROM public.academico_anos_letivos
  WHERE id = p_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'codigo', 'ano_nao_encontrado');
  END IF;

  IF v_ano.status <> 'ativo' THEN
    RETURN jsonb_build_object(
      'ok', false,
      'codigo', 'ano_nao_ativo',
      'status_atual', v_ano.status
    );
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object('id', t.id, 'nome', t.nome)
      ORDER BY t.nome
    ),
    '[]'::jsonb
  )
  INTO v_turmas_abertas
  FROM public.turmas t
  WHERE t.ano_letivo_id = p_id
    AND COALESCE(t.fechada, false) = false;

  IF jsonb_array_length(v_turmas_abertas) > 0 THEN
    RETURN jsonb_build_object(
      'ok', false,
      'codigo', 'turmas_abertas',
      'turmas_abertas', v_turmas_abertas
    );
  END IF;

  v_anterior := v_ano;

  UPDATE public.academico_anos_letivos
  SET status = 'encerrado'
  WHERE id = p_id
  RETURNING * INTO v_ano;

  RETURN jsonb_build_object(
    'ok', true,
    'anterior', to_jsonb(v_anterior),
    'ano', to_jsonb(v_ano)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.academico_ano_letivo_criar(UUID, TEXT, DATE, DATE, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.academico_ano_letivo_ativar(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.academico_ano_letivo_encerrar(UUID) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.academico_ano_letivo_criar(UUID, TEXT, DATE, DATE, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.academico_ano_letivo_ativar(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.academico_ano_letivo_encerrar(UUID) TO service_role;

COMMENT ON FUNCTION public.academico_ano_letivo_criar(UUID, TEXT, DATE, DATE, TEXT) IS
  'Cria ano letivo validando unicidade de ativo/planejamento por escola (transacional).';
COMMENT ON FUNCTION public.academico_ano_letivo_ativar(UUID) IS
  'Ativa ano em planejamento validando ausência de outro ano ativo na escola (transacional).';
COMMENT ON FUNCTION public.academico_ano_letivo_encerrar(UUID) IS
  'Encerra ano ativo validando que todas as turmas do ano estão fechadas (transacional).';
