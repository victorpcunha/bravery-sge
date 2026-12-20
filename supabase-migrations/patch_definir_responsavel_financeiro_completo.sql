-- ============================================
-- BRAVERY SGE — Definição rápida do responsável financeiro do aluno
-- Executa em uma única chamada (RPC) tudo que antes eram várias idas ao banco:
--   1) marca o responsável financeiro em responsavel_alunos;
--   2) atualiza o responsável_id dos planos ativos do aluno;
--   3) grava as auditorias (vínculo e planos alterados);
--   4) devolve as cobranças Asaas pendentes para cancelamento no app (se houver).
-- ============================================

CREATE OR REPLACE FUNCTION definir_responsavel_financeiro_completo(
  p_aluno_id UUID,
  p_responsavel_id UUID,
  p_pessoa_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_vinculo responsavel_alunos%ROWTYPE;
  v_novo_vinculo responsavel_alunos%ROWTYPE;
  v_plano faturamento_planos%ROWTYPE;
  v_novo_plano faturamento_planos%ROWTYPE;
  v_aluno_nome TEXT;
  v_aluno_school_id UUID;
  v_responsavel_anterior_id UUID;
  v_anterior_json JSONB;
  v_alteracoes JSONB;
  v_planos_atualizados JSONB := '[]'::jsonb;
  v_pendencia_asaas JSONB := '[]'::jsonb;
BEGIN
  -- Vínculo solicitado (snapshot anterior às alterações)
  SELECT ra.*
    INTO v_vinculo
  FROM responsavel_alunos ra
  WHERE ra.aluno_id = p_aluno_id
    AND ra.responsavel_id = p_responsavel_id
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Vínculo entre aluno e responsável não encontrado';
  END IF;

  SELECT p.nome_completo, p.school_id
    INTO v_aluno_nome, v_aluno_school_id
  FROM people p
  WHERE p.id = p_aluno_id
  LIMIT 1;

  -- Responsável financeiro anterior (se houver)
  SELECT ra.responsavel_id
    INTO v_responsavel_anterior_id
  FROM responsavel_alunos ra
  WHERE ra.aluno_id = p_aluno_id
    AND ra.responsavel_financeiro = TRUE
  LIMIT 1;

  -- Marca o novo responsável financeiro (mesma regra da RPC original)
  UPDATE responsavel_alunos
  SET responsavel_financeiro = FALSE
  WHERE aluno_id = p_aluno_id
    AND responsavel_financeiro = TRUE
    AND responsavel_id <> p_responsavel_id;

  UPDATE responsavel_alunos
  SET responsavel_financeiro = TRUE
  WHERE aluno_id = p_aluno_id
    AND responsavel_id = p_responsavel_id
    AND responsavel_financeiro = FALSE;

  SELECT ra.*
    INTO v_novo_vinculo
  FROM responsavel_alunos ra
  WHERE ra.aluno_id = p_aluno_id
    AND ra.responsavel_id = p_responsavel_id
  LIMIT 1;

  -- Atualiza planos ativos do aluno e registra auditoria de cada plano alterado
  FOR v_plano IN
    SELECT fp.*
    FROM faturamento_planos fp
    JOIN academico_matriculas am ON am.id = fp.matricula_id
    WHERE am.aluno_id = p_aluno_id
      AND fp.situacao = 'ativo'
    ORDER BY fp.id
  LOOP
    IF v_plano.responsavel_id IS DISTINCT FROM p_responsavel_id THEN
      UPDATE faturamento_planos
      SET responsavel_id = p_responsavel_id
      WHERE id = v_plano.id
      RETURNING * INTO v_novo_plano;

      v_planos_atualizados := v_planos_atualizados || jsonb_build_array(v_plano.id);

      v_alteracoes := jsonb_build_array(jsonb_build_object(
        'campo', 'responsavel_id',
        'anterior', COALESCE(v_plano.responsavel_id::text, ''),
        'novo', COALESCE(v_novo_plano.responsavel_id::text, '')
      ));

      BEGIN
        INSERT INTO auditoria (
          school_id, pessoa_id, modulo, entidade, entidade_id, registro_nome,
          acao, dados_anteriores, dados_novos, alteracoes
        ) VALUES (
          v_plano.school_id,
          p_pessoa_id,
          'Faturamento',
          'faturamento_planos',
          v_plano.id,
          v_aluno_nome,
          'editar',
          to_jsonb(v_plano),
          to_jsonb(v_novo_plano),
          v_alteracoes
        );
      EXCEPTION WHEN OTHERS THEN
        NULL; -- auditoria é best-effort e nunca bloqueia a operação principal
      END;
    END IF;
  END LOOP;

  -- Cobranças externas pendentes (Asaas) dos planos ativos do aluno
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', fm.id,
    'plano_id', fm.plano_id,
    'school_id', fp.school_id,
    'asaas_payment_id', fm.asaas_payment_id,
    'asaas_status', fm.asaas_status,
    'asaas_ambiente', fm.asaas_ambiente
  )), '[]'::jsonb)
    INTO v_pendencia_asaas
  FROM faturamento_mensalidades fm
  JOIN faturamento_planos fp ON fp.id = fm.plano_id
  JOIN academico_matriculas am ON am.id = fp.matricula_id
  WHERE am.aluno_id = p_aluno_id
    AND fp.situacao = 'ativo'
    AND fm.situacao = 'pendente'
    AND fm.asaas_payment_id IS NOT NULL;

  -- Auditoria do vínculo aluno x responsável (best-effort)
  v_anterior_json := to_jsonb(v_vinculo) || jsonb_build_object(
    'responsavel_financeiro_anterior_id',
    CASE
      WHEN v_responsavel_anterior_id IS NOT NULL AND v_responsavel_anterior_id <> p_responsavel_id
        THEN v_responsavel_anterior_id::text
      ELSE NULL
    END
  );

  IF v_vinculo.responsavel_financeiro IS DISTINCT FROM v_novo_vinculo.responsavel_financeiro THEN
    v_alteracoes := jsonb_build_array(jsonb_build_object(
      'campo', 'responsavel_financeiro',
      'anterior', v_vinculo.responsavel_financeiro,
      'novo', v_novo_vinculo.responsavel_financeiro
    ));
  ELSE
    v_alteracoes := '[]'::jsonb;
  END IF;

  BEGIN
    INSERT INTO auditoria (
      school_id, pessoa_id, modulo, entidade, entidade_id, registro_nome,
      acao, dados_anteriores, dados_novos, alteracoes
    ) VALUES (
      v_aluno_school_id,
      p_pessoa_id,
      'Usuários',
      'responsavel_alunos',
      v_vinculo.id,
      v_vinculo.id::text,
      'editar',
      v_anterior_json,
      to_jsonb(v_novo_vinculo),
      v_alteracoes
    );
  EXCEPTION WHEN OTHERS THEN
    NULL; -- auditoria é best-effort
  END;

  RETURN jsonb_build_object(
    'aluno_nome', v_aluno_nome,
    'planos_atualizados', v_planos_atualizados,
    'cobrancas_asaas_pendentes', v_pendencia_asaas
  );
END;
$$;

REVOKE ALL ON FUNCTION definir_responsavel_financeiro_completo(UUID, UUID, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION definir_responsavel_financeiro_completo(UUID, UUID, UUID) FROM anon;
REVOKE ALL ON FUNCTION definir_responsavel_financeiro_completo(UUID, UUID, UUID) FROM authenticated;
GRANT EXECUTE ON FUNCTION definir_responsavel_financeiro_completo(UUID, UUID, UUID) TO service_role;
