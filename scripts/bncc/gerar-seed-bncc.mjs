import fs from 'node:fs'
import path from 'node:path'
import { buildExpected, REPO_ROOT, SNAPSHOT_DIR, verifySnapshot } from './lib-bncc.mjs'

const PART_FILES = [
  'patch_bncc_01_base_contextos.sql',
  'patch_bncc_02_fundamental_parte1.sql',
  'patch_bncc_03_fundamental_parte2.sql',
]

function parseArgs(argv) {
  const args = { check: false, outDir: 'supabase-migrations' }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--check') args.check = true
    else if (argv[i] === '--out-dir') args.outDir = argv[++i]
    else if (argv[i] === '--out') args.out = argv[++i]
    else if (argv[i] === '--help' || argv[i] === '-h') {
      console.log('Uso: node scripts/bncc/gerar-seed-bncc.mjs [--check] [--out-dir supabase-migrations]')
      process.exit(0)
    }
  }
  return args
}

function jsonbSql(rows) {
  const json = JSON.stringify(rows)
  if (json.includes('$bncc$')) throw new Error('Payload JSON contém delimitador inesperado $bncc$')
  return `$bncc$${json}$bncc$::jsonb`
}

function splitHalf(arr) {
  const mid = Math.ceil(arr.length / 2)
  return [arr.slice(0, mid), arr.slice(mid)]
}

function buildParts(expected) {
  const objectByKey = new Map(expected.ef.objects.map(o => [o.key, o]))
  const [skills1, skills2] = splitHalf(expected.ef.habilidades)

  const emCompPayload = expected.em.competencias.map(c => ({
    area_nome: c.areaName,
    codigo: c.codigo,
    descricao: c.descricao,
  }))
  const emHabPayload = expected.em.habilidades.map(h => ({
    area_nome: h.areaName,
    codigo: h.codigo,
    descricao: h.descricao,
    competencia_codigo: h.competencia_codigo,
    componente: h.componente,
    campo_atuacao: h.campo_atuacao,
  }))
  const emJunctionPayload = []
  for (const h of expected.em.habilidades) {
    for (const c of h.competencias) {
      emJunctionPayload.push({ codigo: h.codigo, area_nome: c.areaName, competencia_codigo: c.codigo })
    }
  }
  const efUnitsPayload = expected.ef.units.map(u => ({
    disciplina: u.disciplina,
    unidade_tematica: u.unidade_tematica,
    etapa_ensino: u.etapa_ensino,
  }))
  const efObjectsPayload = expected.ef.objects.map(o => ({
    disciplina: o.disciplina,
    unidade_tematica: o.unidade_tematica,
    etapa_ensino: o.etapa_ensino,
    objeto_conhecimento: o.objeto_conhecimento,
  }))
  const areaDescriptions = {
    'Linguagens e suas tecnologias': 'Área de Linguagens e suas Tecnologias do Ensino Médio.',
    'Matemática e suas tecnologias': 'Área de Matemática e suas Tecnologias do Ensino Médio.',
    'Ciências da Natureza e suas tecnologias': 'Área de Ciências da Natureza e suas Tecnologias do Ensino Médio.',
    'Ciências Humanas e Sociais Aplicadas': 'Área de Ciências Humanas e Sociais Aplicadas do Ensino Médio.',
    'Computação': 'Complemento de Computação da BNCC (Parecer CNE/CEB 2/2022).',
  }
  const areasPayload = expected.em.areas.map(nome => ({ nome, descricao: areaDescriptions[nome] || null }))

  function header(partLabel) {
    return [
      '-- ============================================================',
      `-- BRAVERY SGE — Seed oficial da BNCC (${partLabel})`,
      '-- GERADO AUTOMATICAMENTE por scripts/bncc/gerar-seed-bncc.mjs',
      '-- Fonte: bncc-dev/bncc-dados — commit 9c268978efa2aa250834c6a9edb6074432752838',
      '-- Dataset: dados-2026.08 | Schema: schema-v1.1.0 | Dados: CC BY 4.0',
      '-- Aplicar no SQL Editor do Supabase NA ORDEM: 01, 02, 03. Idempotente.',
      '-- ============================================================',
      '',
      'BEGIN;',
      '',
    ]
  }

  function efChunkSql(skillsChunk, includeCleanup) {
    const lines = []
    const add = (...parts) => lines.push(...parts)
    const habPayload = skillsChunk.map(h => {
      const primary = objectByKey.get(h.primaryObjectKey)
      if (!primary) throw new Error(`Objeto primário ausente para ${h.codigo_bncc}`)
      return {
        codigo_bncc: h.codigo_bncc,
        descricao: h.descricao,
        anos: h.anos,
        etapa_ensino: h.etapa_ensino,
        campo_atuacao: h.campo_atuacao,
        eixo: h.eixo,
        disciplina: primary.disciplina,
        unidade_tematica: primary.unidade_tematica,
        objeto_principal: primary.objeto_conhecimento,
      }
    })
    const junctionPayload = []
    for (const h of skillsChunk) {
      for (const key of h.objectKeys) {
        const obj = objectByKey.get(key)
        if (!obj) throw new Error(`Objeto ausente ${key} em ${h.codigo_bncc}`)
        junctionPayload.push({
          codigo_bncc: h.codigo_bncc,
          disciplina: obj.disciplina,
          unidade_tematica: obj.unidade_tematica,
          etapa_ensino: obj.etapa_ensino,
          objeto_conhecimento: obj.objeto_conhecimento,
        })
      }
    }

    add(
      `INSERT INTO bncc_habilidades (objeto_conhecimento_id, codigo_bncc, descricao, anos, etapa_ensino, campo_atuacao, eixo)`,
      `SELECT oc.id, x.codigo_bncc, x.descricao, x.anos, x.etapa_ensino, x.campo_atuacao, x.eixo`,
      `FROM jsonb_to_recordset(${jsonbSql(habPayload)}) AS x(codigo_bncc text, descricao text, anos jsonb, etapa_ensino text, campo_atuacao text, eixo text, disciplina text, unidade_tematica text, objeto_principal text)`,
      `JOIN bncc_unidades_tematicas u ON u.disciplina = x.disciplina AND u.unidade_tematica = x.unidade_tematica AND u.etapa_ensino = x.etapa_ensino`,
      `JOIN bncc_objetos_conhecimento oc ON oc.unidade_tematica_id = u.id AND oc.objeto_conhecimento = x.objeto_principal`,
      `ON CONFLICT (codigo_bncc) DO UPDATE SET objeto_conhecimento_id = EXCLUDED.objeto_conhecimento_id, descricao = EXCLUDED.descricao, anos = EXCLUDED.anos, etapa_ensino = EXCLUDED.etapa_ensino, campo_atuacao = EXCLUDED.campo_atuacao, eixo = EXCLUDED.eixo;`,
      ''
    )

    add(
      `INSERT INTO bncc_habilidade_objetos_conhecimento (habilidade_id, objeto_conhecimento_id)`,
      `SELECT h.id, oc.id`,
      `FROM jsonb_to_recordset(${jsonbSql(junctionPayload)}) AS x(codigo_bncc text, disciplina text, unidade_tematica text, etapa_ensino text, objeto_conhecimento text)`,
      `JOIN bncc_habilidades h ON h.codigo_bncc = x.codigo_bncc`,
      `JOIN bncc_unidades_tematicas u ON u.disciplina = x.disciplina AND u.unidade_tematica = x.unidade_tematica AND u.etapa_ensino = x.etapa_ensino`,
      `JOIN bncc_objetos_conhecimento oc ON oc.unidade_tematica_id = u.id AND oc.objeto_conhecimento = x.objeto_conhecimento`,
      `WHERE NOT EXISTS (SELECT 1 FROM bncc_habilidade_objetos_conhecimento j WHERE j.habilidade_id = h.id AND j.objeto_conhecimento_id = oc.id);`,
      ''
    )

    if (includeCleanup) {
      add(
        '-- Limpeza de objetos/unidades legados não referenciados e constraints finais',
        'DELETE FROM bncc_objetos_conhecimento oc',
        'WHERE NOT EXISTS (SELECT 1 FROM bncc_habilidades h WHERE h.objeto_conhecimento_id = oc.id)',
        '  AND NOT EXISTS (SELECT 1 FROM bncc_habilidade_objetos_conhecimento j WHERE j.objeto_conhecimento_id = oc.id);',
        'DELETE FROM bncc_unidades_tematicas ut',
        'WHERE NOT EXISTS (SELECT 1 FROM bncc_objetos_conhecimento oc WHERE oc.unidade_tematica_id = ut.id);',
        'CREATE UNIQUE INDEX IF NOT EXISTS bncc_unidades_tematicas_disciplina_unidade_etapa_uidx ON bncc_unidades_tematicas (disciplina, unidade_tematica, etapa_ensino);',
        'CREATE UNIQUE INDEX IF NOT EXISTS bncc_objetos_conhecimento_unidade_objeto_uidx ON bncc_objetos_conhecimento (unidade_tematica_id, objeto_conhecimento);',
        ''
      )
    }
    return lines
  }

  // ── Parte 1: schema, dedupe, EM, EI, contextos EF ────────────────────
  const p1 = header('Parte 1/3 — estrutura, Ensino Médio, Educação Infantil e contextos do Fundamental')
  p1.push(
    '-- 1. Extensões de schema para contextos e múltiplos objetos (EF)',
    'ALTER TABLE bncc_habilidades ADD COLUMN IF NOT EXISTS campo_atuacao TEXT;',
    'ALTER TABLE bncc_habilidades ADD COLUMN IF NOT EXISTS eixo TEXT;',
    'CREATE TABLE IF NOT EXISTS bncc_habilidade_objetos_conhecimento (',
    '  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),',
    '  habilidade_id UUID NOT NULL REFERENCES bncc_habilidades(id) ON DELETE CASCADE,',
    '  objeto_conhecimento_id UUID NOT NULL REFERENCES bncc_objetos_conhecimento(id) ON DELETE CASCADE,',
    '  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),',
    '  UNIQUE (habilidade_id, objeto_conhecimento_id)',
    ');',
    'CREATE INDEX IF NOT EXISTS bncc_habilidade_objetos_hab_idx ON bncc_habilidade_objetos_conhecimento (habilidade_id);',
    'CREATE INDEX IF NOT EXISTS bncc_habilidade_objetos_obj_idx ON bncc_habilidade_objetos_conhecimento (objeto_conhecimento_id);',
    'ALTER TABLE bncc_habilidade_objetos_conhecimento ENABLE ROW LEVEL SECURITY;',
    'DO $$',
    'BEGIN',
    '  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = \'public\' AND tablename = \'bncc_habilidade_objetos_conhecimento\' AND policyname = \'bncc_habilidade_objetos_leitura\') THEN',
    '    CREATE POLICY "bncc_habilidade_objetos_leitura" ON bncc_habilidade_objetos_conhecimento FOR SELECT USING (true);',
    '  END IF;',
    'END $$;',
    '',
    '-- 2. Limpeza de duplicatas antes de criar constraints únicas',
    'WITH ranked AS (',
    '  SELECT id, FIRST_VALUE(id) OVER (PARTITION BY area_id, componente, codigo ORDER BY created_at NULLS LAST, id) AS keeper_id,',
    '         ROW_NUMBER() OVER (PARTITION BY area_id, componente, codigo ORDER BY created_at NULLS LAST, id) AS rn',
    '  FROM bncc_habilidades_medio',
    '), map AS (SELECT id AS old_id, keeper_id FROM ranked WHERE rn > 1)',
    'INSERT INTO bncc_competencia_habilidades (competencia_id, habilidade_id)',
    'SELECT DISTINCT ch.competencia_id, m.keeper_id',
    'FROM bncc_competencia_habilidades ch JOIN map m ON m.old_id = ch.habilidade_id',
    'WHERE NOT EXISTS (SELECT 1 FROM bncc_competencia_habilidades x WHERE x.competencia_id = ch.competencia_id AND x.habilidade_id = m.keeper_id);',
    'WITH ranked AS (',
    '  SELECT id, ROW_NUMBER() OVER (PARTITION BY area_id, componente, codigo ORDER BY created_at NULLS LAST, id) AS rn',
    '  FROM bncc_habilidades_medio',
    '), map AS (SELECT id AS old_id FROM ranked WHERE rn > 1)',
    'DELETE FROM bncc_competencia_habilidades ch USING map m WHERE ch.habilidade_id = m.old_id;',
    'WITH ranked AS (',
    '  SELECT id, ROW_NUMBER() OVER (PARTITION BY area_id, componente, codigo ORDER BY created_at NULLS LAST, id) AS rn',
    '  FROM bncc_habilidades_medio',
    ')',
    'DELETE FROM bncc_habilidades_medio h USING ranked r WHERE h.id = r.id AND r.rn > 1;',
    'CREATE UNIQUE INDEX IF NOT EXISTS bncc_habilidades_medio_codigo_uidx ON bncc_habilidades_medio (codigo);',
    'CREATE UNIQUE INDEX IF NOT EXISTS bncc_habilidades_medio_area_componente_codigo_uidx ON bncc_habilidades_medio (area_id, componente, codigo);',
    'WITH ranked AS (',
    '  SELECT id, ROW_NUMBER() OVER (PARTITION BY codigo_bncc ORDER BY created_at NULLS LAST, id) AS rn',
    '  FROM bncc_habilidades',
    ')',
    'DELETE FROM bncc_habilidades h USING ranked r WHERE h.id = r.id AND r.rn > 1;',
    'CREATE UNIQUE INDEX IF NOT EXISTS bncc_habilidades_codigo_bncc_uidx ON bncc_habilidades (codigo_bncc);',
    'WITH ranked AS (',
    '  SELECT id, ROW_NUMBER() OVER (PARTITION BY tipo_ensino, codigo_bncc ORDER BY created_at NULLS LAST, id) AS rn',
    '  FROM bncc_objetivos',
    ')',
    'DELETE FROM bncc_objetivos o USING ranked r WHERE o.id = r.id AND r.rn > 1;',
    'CREATE UNIQUE INDEX IF NOT EXISTS bncc_objetivos_tipo_codigo_uidx ON bncc_objetivos (tipo_ensino, codigo_bncc);',
    'WITH ranked AS (',
    '  SELECT id, ROW_NUMBER() OVER (PARTITION BY competencia_id, habilidade_id ORDER BY id) AS rn',
    '  FROM bncc_competencia_habilidades',
    ')',
    'DELETE FROM bncc_competencia_habilidades ch USING ranked r WHERE ch.id = r.id AND r.rn > 1;',
    'CREATE UNIQUE INDEX IF NOT EXISTS bncc_competencia_habilidades_competencia_habilidade_uidx ON bncc_competencia_habilidades (competencia_id, habilidade_id);',
    'CREATE UNIQUE INDEX IF NOT EXISTS bncc_competencias_area_codigo_uidx ON bncc_competencias (area_id, codigo);',
    '',
    '-- 3. Áreas do Ensino Médio',
    `INSERT INTO bncc_areas_conhecimento (nome, tipo_ensino, descricao)`,
    `SELECT x.nome, 'medio', x.descricao`,
    `FROM jsonb_to_recordset(${jsonbSql(areasPayload)}) AS x(nome text, descricao text)`,
    `WHERE NOT EXISTS (SELECT 1 FROM bncc_areas_conhecimento a WHERE a.tipo_ensino = 'medio' AND a.nome = x.nome);`,
    '',
    '-- 4. Competências específicas do Ensino Médio / Computação',
    `INSERT INTO bncc_competencias (area_id, codigo, descricao)`,
    `SELECT a.id, x.codigo, x.descricao`,
    `FROM jsonb_to_recordset(${jsonbSql(emCompPayload)}) AS x(area_nome text, codigo text, descricao text)`,
    `JOIN bncc_areas_conhecimento a ON a.tipo_ensino = 'medio' AND a.nome = x.area_nome`,
    `ON CONFLICT (area_id, codigo) DO UPDATE SET descricao = EXCLUDED.descricao;`,
    '',
    '-- 5. Habilidades do Ensino Médio / Computação',
    `INSERT INTO bncc_habilidades_medio (area_id, codigo, descricao, competencia_codigo, componente, campo_atuacao)`,
    `SELECT a.id, x.codigo, x.descricao, x.competencia_codigo, x.componente, x.campo_atuacao`,
    `FROM jsonb_to_recordset(${jsonbSql(emHabPayload)}) AS x(area_nome text, codigo text, descricao text, competencia_codigo text, componente text, campo_atuacao text)`,
    `JOIN bncc_areas_conhecimento a ON a.tipo_ensino = 'medio' AND a.nome = x.area_nome`,
    `ON CONFLICT (codigo) DO UPDATE SET area_id = EXCLUDED.area_id, descricao = EXCLUDED.descricao, competencia_codigo = EXCLUDED.competencia_codigo, componente = EXCLUDED.componente, campo_atuacao = EXCLUDED.campo_atuacao;`,
    '',
    '-- 6. Vínculos habilidade × competência (EM / Computação)',
    'DELETE FROM bncc_competencia_habilidades ch USING bncc_habilidades_medio h WHERE ch.habilidade_id = h.id;',
    `INSERT INTO bncc_competencia_habilidades (competencia_id, habilidade_id)`,
    `SELECT c.id, h.id`,
    `FROM jsonb_to_recordset(${jsonbSql(emJunctionPayload)}) AS x(codigo text, area_nome text, competencia_codigo text)`,
    `JOIN bncc_habilidades_medio h ON h.codigo = x.codigo`,
    `JOIN bncc_areas_conhecimento a ON a.tipo_ensino = 'medio' AND a.nome = x.area_nome`,
    `JOIN bncc_competencias c ON c.area_id = a.id AND c.codigo = x.competencia_codigo`,
    `WHERE NOT EXISTS (SELECT 1 FROM bncc_competencia_habilidades y WHERE y.competencia_id = c.id AND y.habilidade_id = h.id);`,
    '',
    '-- 7. Objetivos de Aprendizagem da Educação Infantil + Computação EI',
    `INSERT INTO bncc_objetivos (tipo_ensino, etapa, faixa_etaria, campo_experiencia, codigo_bncc, descricao)`,
    `SELECT x.tipo_ensino, x.etapa, x.faixa_etaria, x.campo_experiencia, x.codigo_bncc, x.descricao`,
    `FROM jsonb_to_recordset(${jsonbSql(expected.ei)}) AS x(tipo_ensino text, etapa text, faixa_etaria text, campo_experiencia text, codigo_bncc text, descricao text)`,
    `ON CONFLICT (tipo_ensino, codigo_bncc) DO UPDATE SET etapa = EXCLUDED.etapa, faixa_etaria = EXCLUDED.faixa_etaria, campo_experiencia = EXCLUDED.campo_experiencia, descricao = EXCLUDED.descricao;`,
    '',
    '-- 8. Contextos curriculares do Ensino Fundamental',
    `INSERT INTO bncc_unidades_tematicas (disciplina, unidade_tematica, etapa_ensino)`,
    `SELECT x.disciplina, x.unidade_tematica, x.etapa_ensino`,
    `FROM jsonb_to_recordset(${jsonbSql(efUnitsPayload)}) AS x(disciplina text, unidade_tematica text, etapa_ensino text)`,
    `WHERE NOT EXISTS (SELECT 1 FROM bncc_unidades_tematicas u WHERE u.disciplina = x.disciplina AND u.unidade_tematica = x.unidade_tematica AND u.etapa_ensino = x.etapa_ensino);`,
    `INSERT INTO bncc_objetos_conhecimento (unidade_tematica_id, objeto_conhecimento)`,
    `SELECT u.id, x.objeto_conhecimento`,
    `FROM jsonb_to_recordset(${jsonbSql(efObjectsPayload)}) AS x(disciplina text, unidade_tematica text, etapa_ensino text, objeto_conhecimento text)`,
    `JOIN bncc_unidades_tematicas u ON u.disciplina = x.disciplina AND u.unidade_tematica = x.unidade_tematica AND u.etapa_ensino = x.etapa_ensino`,
    `WHERE NOT EXISTS (SELECT 1 FROM bncc_objetos_conhecimento oc WHERE oc.unidade_tematica_id = u.id AND oc.objeto_conhecimento = x.objeto_conhecimento);`,
    'DELETE FROM bncc_habilidade_objetos_conhecimento;',
    '',
    'COMMIT;'
  )

  // ── Parte 2: EF habilidades + vínculos (1ª metade) ──────────────────
  const p2 = header('Parte 2/3 — habilidades e vínculos do Ensino Fundamental (1ª metade)')
  p2.push(...efChunkSql(skills1, false), 'COMMIT;')

  // ── Parte 3: EF habilidades + vínculos (2ª metade) + finalização ─────
  const p3 = header('Parte 3/3 — habilidades e vínculos do Ensino Fundamental (2ª metade) e finalização')
  p3.push(...efChunkSql(skills2, true), 'COMMIT;')

  return [
    { file: PART_FILES[0], content: p1.join('\n') + '\n' },
    { file: PART_FILES[1], content: p2.join('\n') + '\n' },
    { file: PART_FILES[2], content: p3.join('\n') + '\n' },
  ]
}

const args = parseArgs(process.argv.slice(2))
try {
  const snap = verifySnapshot()
  const expected = buildExpected(snap)
  console.log('Snapshot verificado:', SNAPSHOT_DIR)
  console.log('Contagens:', JSON.stringify(expected.summary, null, 2))
  if (!args.check) {
    const outDir = path.resolve(REPO_ROOT, args.outDir || 'supabase-migrations')
    fs.mkdirSync(outDir, { recursive: true })
    const parts = buildParts(expected)
    for (const part of parts) {
      const outPath = path.join(outDir, part.file)
      fs.writeFileSync(outPath, part.content, 'utf8')
      const bytes = Buffer.byteLength(part.content, 'utf8')
      if (bytes > 900000) throw new Error(`Arquivo ${part.file} excede 900 KB (${bytes} bytes) — ajustar divisão`)
      console.log(`SQL gerado: ${outPath} (${bytes} bytes)`)
    }
    if (args.out) {
      console.warn('Aviso: --out foi descontinuado; use --out-dir. Nenhum arquivo único foi gerado.')
    }
  } else {
    console.log('--check OK: snapshot íntegro e contagens esperadas conferem.')
  }
} catch (err) {
  console.error('ERRO:', err?.message || err)
  process.exit(1)
}
