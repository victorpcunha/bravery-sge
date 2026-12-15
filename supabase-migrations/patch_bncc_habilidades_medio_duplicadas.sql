-- ============================================
-- CORREÇÃO: DUPLICATAS EM bncc_habilidades_medio (LÍNGUA PORTUGUESA)
-- ============================================
-- EM13LP01 a EM13LP18 foram inseridas 5 vezes cada (uma por campo de atuação),
-- gerando 126 linhas para 54 habilidades únicas. A BNCC classifica essas 18
-- habilidades em "Todos os campos de atuação", não em cada campo individual.
--
-- Esta migration:
-- 1. Reaponta vínculos competência↔habilidade das cópias para o registro mantido
-- 2. Remove vínculos e habilidades duplicadas (mantém o registro mais antigo)
-- 3. Normaliza campo_atuacao das habilidades de "todos os campos" para NULL
-- 4. Cria índice único para impedir novas duplicatas

BEGIN;

WITH ranked AS (
  SELECT id,
         FIRST_VALUE(id) OVER (
           PARTITION BY area_id, componente, codigo
           ORDER BY created_at NULLS LAST, id
         ) AS keeper_id,
         ROW_NUMBER() OVER (
           PARTITION BY area_id, componente, codigo
           ORDER BY created_at NULLS LAST, id
         ) AS rn
  FROM bncc_habilidades_medio
),
map AS (
  SELECT id AS old_id, keeper_id FROM ranked WHERE rn > 1
)
INSERT INTO bncc_competencia_habilidades (competencia_id, habilidade_id)
SELECT DISTINCT ch.competencia_id, m.keeper_id
FROM bncc_competencia_habilidades ch
JOIN map m ON m.old_id = ch.habilidade_id
WHERE NOT EXISTS (
  SELECT 1
  FROM bncc_competencia_habilidades existente
  WHERE existente.competencia_id = ch.competencia_id
    AND existente.habilidade_id = m.keeper_id
);

WITH ranked AS (
  SELECT id,
         ROW_NUMBER() OVER (
           PARTITION BY area_id, componente, codigo
           ORDER BY created_at NULLS LAST, id
         ) AS rn
  FROM bncc_habilidades_medio
),
map AS (
  SELECT id AS old_id FROM ranked WHERE rn > 1
)
DELETE FROM bncc_competencia_habilidades ch
USING map m
WHERE ch.habilidade_id = m.old_id;

WITH ranked AS (
  SELECT id,
         ROW_NUMBER() OVER (
           PARTITION BY area_id, componente, codigo
           ORDER BY created_at NULLS LAST, id
         ) AS rn
  FROM bncc_habilidades_medio
)
DELETE FROM bncc_habilidades_medio h
USING ranked r
WHERE h.id = r.id AND r.rn > 1;

UPDATE bncc_habilidades_medio
SET campo_atuacao = NULL
WHERE componente = 'lingua_portuguesa'
  AND codigo ~ '^EM13LP(0[1-9]|1[0-8])$';

CREATE UNIQUE INDEX IF NOT EXISTS bncc_habilidades_medio_area_componente_codigo_uidx
  ON bncc_habilidades_medio (area_id, componente, codigo);

COMMIT;
