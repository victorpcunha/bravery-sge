-- ============================================
-- BRAVERY SGE - Cópia automática de Etapas e Subetapas ao criar Ano Letivo
-- ============================================
-- Estende public.academico_ano_letivo_criar (spec 066) para copiar, na mesma
-- transação do insert do ano letivo:
--   1. Localiza o ano letivo de referência da mesma escola (ativo com etapas
--      tem prioridade; depois o ano com etapas de data_inicio mais recente).
--   2. Copia todas as etapas de ensino (código, nome, tipo, ativa preservados)
--      e todas as subetapas vinculadas, com novos IDs e ano_letivo_id = novo ano.
--   3. Retorna o detalhamento em `copia_etapas`.
-- Qualquer exceção reverte toda a operação (ano + etapas + subetapas).
-- Sem alteração de schema (tabelas/colunas/índices/triggers).
-- Aplicar no SQL Editor do Supabase. Idempotente (CREATE OR REPLACE FUNCTION).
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
  v_origem_id UUID;
  v_origem_descricao TEXT;
  v_etapa public.academico_etapas_ensino%ROWTYPE;
  v_nova_etapa_id UUID;
  v_subetapas_json JSONB;
  v_copia_etapas JSONB := '[]'::jsonb;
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

  -- Ano de referência: mesmo school_id, com etapas, excluindo o próprio novo ano.
  -- Prioridade: ano ativo; depois o de data_inicio mais recente (desempates determinísticos).
  SELECT al.id, al.descricao
  INTO v_origem_id, v_origem_descricao
  FROM public.academico_anos_letivos al
  WHERE al.school_id = p_school_id
    AND al.id <> v_ano.id
    AND EXISTS (
      SELECT 1
      FROM public.academico_etapas_ensino e
      WHERE e.school_id = p_school_id
        AND e.ano_letivo_id = al.id
    )
  ORDER BY (al.status = 'ativo') DESC,
           al.data_inicio DESC NULLS LAST,
           al.created_at DESC,
           al.id DESC
  LIMIT 1;

  IF v_origem_id IS NOT NULL THEN
    FOR v_etapa IN
      SELECT *
      FROM public.academico_etapas_ensino
      WHERE school_id = p_school_id
        AND ano_letivo_id = v_origem_id
      ORDER BY etapa_codigo, id
    LOOP
      v_nova_etapa_id := NULL;

      INSERT INTO public.academico_etapas_ensino (
        school_id,
        ano_letivo_id,
        etapa_codigo,
        etapa_nome,
        etapa_tipo,
        ativa
      )
      VALUES (
        p_school_id,
        v_ano.id,
        v_etapa.etapa_codigo,
        v_etapa.etapa_nome,
        v_etapa.etapa_tipo,
        v_etapa.ativa
      )
      ON CONFLICT (school_id, ano_letivo_id, etapa_codigo) DO NOTHING
      RETURNING id INTO v_nova_etapa_id;

      IF v_nova_etapa_id IS NOT NULL THEN
        WITH inseridas AS (
          INSERT INTO public.academico_subetapas (etapa_ensino_id, nome)
          SELECT v_nova_etapa_id, s.nome
          FROM public.academico_subetapas s
          WHERE s.etapa_ensino_id = v_etapa.id
          RETURNING id, nome
        )
        SELECT COALESCE(
          jsonb_agg(
            jsonb_build_object('id', i.id, 'nome', i.nome)
            ORDER BY i.nome, i.id
          ),
          '[]'::jsonb
        )
        INTO v_subetapas_json
        FROM inseridas i;

        v_copia_etapas := v_copia_etapas || jsonb_build_array(
          jsonb_build_object(
            'id', v_nova_etapa_id,
            'etapa_codigo', v_etapa.etapa_codigo,
            'etapa_nome', v_etapa.etapa_nome,
            'etapa_tipo', v_etapa.etapa_tipo,
            'ativa', v_etapa.ativa,
            'subetapas', v_subetapas_json
          )
        );
      END IF;
    END LOOP;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'ano', to_jsonb(v_ano),
    'copia_etapas', jsonb_build_object(
      'origem_id', v_origem_id,
      'origem_descricao', v_origem_descricao,
      'etapas', v_copia_etapas
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.academico_ano_letivo_criar(UUID, TEXT, DATE, DATE, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.academico_ano_letivo_criar(UUID, TEXT, DATE, DATE, TEXT) TO service_role;

COMMENT ON FUNCTION public.academico_ano_letivo_criar(UUID, TEXT, DATE, DATE, TEXT) IS
  'Cria ano letivo validando unicidade de ativo/planejamento por escola e copia etapas/subetapas do ano de referência na mesma transação.';
