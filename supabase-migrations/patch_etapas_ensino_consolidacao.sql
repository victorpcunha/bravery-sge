-- ============================================================
-- BRAVERY SGE — Consolidação e padronização das Etapas de Ensino
-- ============================================================
-- Objetivo:
-- 1. Eliminar duplicatas de academico_etapas_ensino por (school_id, etapa_codigo),
--    priorizando o registro vinculado ao ano letivo ativo/não nulo.
-- 2. Remapear todas as FKs que referenciam academico_etapas_ensino antes de excluir
--    os registros duplicados.
-- 3. Padronizar os nomes das séries do Ensino Médio (códigos 25/26/27).
-- 4. Evitar recorrência de registros legados nulos duplicados.
-- Aplicar no SQL Editor do Supabase. Idempotente.
-- ============================================================

BEGIN;

-- Mapa de duplicatas: old_id -> keeper_id (mantém o registro do ano letivo ativo/não nulo)
CREATE TEMP TABLE tmp_etapa_consolidacao ON COMMIT DROP AS
WITH ranked AS (
  SELECT e.id,
         e.school_id,
         e.etapa_codigo,
         FIRST_VALUE(e.id) OVER (
           PARTITION BY e.school_id, e.etapa_codigo
           ORDER BY
             CASE
               WHEN al.status = 'ativo' THEN 0
               WHEN e.ano_letivo_id IS NOT NULL THEN 1
               ELSE 2
             END,
             e.created_at NULLS LAST,
             e.id
         ) AS keeper_id,
         ROW_NUMBER() OVER (
           PARTITION BY e.school_id, e.etapa_codigo
           ORDER BY
             CASE
               WHEN al.status = 'ativo' THEN 0
               WHEN e.ano_letivo_id IS NOT NULL THEN 1
               ELSE 2
             END,
             e.created_at NULLS LAST,
             e.id
         ) AS rn
  FROM academico_etapas_ensino e
  LEFT JOIN academico_anos_letivos al ON al.id = e.ano_letivo_id
)
SELECT id AS old_id, keeper_id
FROM ranked
WHERE rn > 1;

-- Remapeia dinamicamente todas as FKs que apontam para academico_etapas_ensino
DO $$
DECLARE
  r RECORD;
BEGIN
  IF EXISTS (SELECT 1 FROM tmp_etapa_consolidacao) THEN
    FOR r IN
      SELECT n.nspname AS schema_name,
             c.relname AS table_name,
             a.attname AS column_name
      FROM pg_constraint con
      JOIN pg_class c ON c.oid = con.conrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = ANY (con.conkey)
      WHERE con.contype = 'f'
        AND con.confrelid = 'public.academico_etapas_ensino'::regclass
    LOOP
      EXECUTE format(
        'UPDATE %I.%I t SET %I = m.keeper_id FROM tmp_etapa_consolidacao m WHERE t.%I = m.old_id',
        r.schema_name, r.table_name, r.column_name, r.column_name
      );
    END LOOP;
  END IF;
END $$;

-- Exclui os registros duplicados após remapear os vínculos
DELETE FROM academico_etapas_ensino e
USING tmp_etapa_consolidacao m
WHERE e.id = m.old_id;

-- Converte registros legados sem ano letivo para o ano letivo ativo da escola,
-- quando não houver conflito de unicidade.
UPDATE academico_etapas_ensino e
SET ano_letivo_id = al.id,
    updated_at = NOW()
FROM academico_anos_letivos al
WHERE e.ano_letivo_id IS NULL
  AND al.school_id = e.school_id
  AND al.status = 'ativo'
  AND NOT EXISTS (
    SELECT 1
    FROM academico_etapas_ensino x
    WHERE x.school_id = e.school_id
      AND x.ano_letivo_id = al.id
      AND x.etapa_codigo = e.etapa_codigo
      AND x.id <> e.id
  );

-- Padroniza os nomes das séries do Ensino Médio
UPDATE academico_etapas_ensino
SET etapa_nome = CASE etapa_codigo
  WHEN 25 THEN '1ª Série'
  WHEN 26 THEN '2ª Série'
  WHEN 27 THEN '3ª Série'
END,
updated_at = NOW()
WHERE etapa_codigo IN (25, 26, 27);

-- Impede nova duplicidade de registros legados sem ano letivo para a mesma escola/código
CREATE UNIQUE INDEX IF NOT EXISTS academico_etapas_ensino_legado_null_uidx
  ON academico_etapas_ensino (school_id, etapa_codigo)
  WHERE ano_letivo_id IS NULL;

COMMIT;
