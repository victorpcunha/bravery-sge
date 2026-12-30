-- ============================================================================
-- BRAVERY SGE - Turma: Dias e Horários de Funcionamento (Censo 2026, campos 7-13)
-- - Adiciona o modo "Todos os dias com mesmo horário?" (dias_mesmo_horario)
-- - Garante as colunas de horário por dia (horario_domingo..horario_sabado)
-- - Backfill legado: turmas sem nenhum horario_* e com turno válido passam a
--   ter o horário do turno nos dias de funcionamento (modo Sim)
-- Aplicar via SQL Editor do Supabase (idempotente).
-- ============================================================================

ALTER TABLE turmas
  ADD COLUMN IF NOT EXISTS dias_mesmo_horario BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE turmas ADD COLUMN IF NOT EXISTS horario_domingo VARCHAR(11);
ALTER TABLE turmas ADD COLUMN IF NOT EXISTS horario_segunda VARCHAR(11);
ALTER TABLE turmas ADD COLUMN IF NOT EXISTS horario_terca VARCHAR(11);
ALTER TABLE turmas ADD COLUMN IF NOT EXISTS horario_quarta VARCHAR(11);
ALTER TABLE turmas ADD COLUMN IF NOT EXISTS horario_quinta VARCHAR(11);
ALTER TABLE turmas ADD COLUMN IF NOT EXISTS horario_sexta VARCHAR(11);
ALTER TABLE turmas ADD COLUMN IF NOT EXISTS horario_sabado VARCHAR(11);

DO $$
DECLARE
  r RECORD;
  inicio TEXT;
  fim TEXT;
  labels TEXT[];
  intervalo TEXT;
BEGIN
  FOR r IN
    SELECT id, turnos, dias_funcionamento
    FROM turmas
    WHERE horario_domingo IS NULL
      AND horario_segunda IS NULL
      AND horario_terca IS NULL
      AND horario_quarta IS NULL
      AND horario_quinta IS NULL
      AND horario_sexta IS NULL
      AND horario_sabado IS NULL
  LOOP
    IF r.turnos IS NULL OR jsonb_typeof(r.turnos) <> 'array' OR jsonb_array_length(r.turnos) = 0 THEN
      CONTINUE;
    END IF;

    inicio := btrim(COALESCE(r.turnos->0->>'horario_inicial', ''));
    fim := btrim(COALESCE(r.turnos->0->>'horario_final', ''));

    IF inicio !~ '^([01][0-9]|2[0-3]):[0-5][05]$'
      OR fim !~ '^([01][0-9]|2[0-3]):[0-5][05]$'
      OR inicio >= fim THEN
      CONTINUE;
    END IF;

    IF r.dias_funcionamento IS NULL
      OR jsonb_typeof(r.dias_funcionamento) <> 'array'
      OR jsonb_array_length(r.dias_funcionamento) = 0 THEN
      CONTINUE;
    END IF;

    SELECT array_agg(
      regexp_replace(
        lower(
          translate(
            btrim(dia),
            'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇç',
            'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCc'
          )
        ),
        '\s*-\s*feira$',
        '',
        'g'
      )
    )
    INTO labels
    FROM jsonb_array_elements_text(r.dias_funcionamento) AS t(dia);

    IF labels IS NULL OR NOT (labels && ARRAY['domingo','segunda','terca','quarta','quinta','sexta','sabado']) THEN
      CONTINUE;
    END IF;

    intervalo := inicio || '-' || fim;

    UPDATE turmas
    SET
      dias_mesmo_horario = TRUE,
      horario_domingo = CASE WHEN 'domingo' = ANY(labels) THEN intervalo ELSE NULL END,
      horario_segunda = CASE WHEN 'segunda' = ANY(labels) THEN intervalo ELSE NULL END,
      horario_terca = CASE WHEN 'terca' = ANY(labels) THEN intervalo ELSE NULL END,
      horario_quarta = CASE WHEN 'quarta' = ANY(labels) THEN intervalo ELSE NULL END,
      horario_quinta = CASE WHEN 'quinta' = ANY(labels) THEN intervalo ELSE NULL END,
      horario_sexta = CASE WHEN 'sexta' = ANY(labels) THEN intervalo ELSE NULL END,
      horario_sabado = CASE WHEN 'sabado' = ANY(labels) THEN intervalo ELSE NULL END
    WHERE id = r.id;
  END LOOP;
END $$;
