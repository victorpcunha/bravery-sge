import fs from 'node:fs'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { buildExpected, REPO_ROOT, verifySnapshot } from './lib-bncc.mjs'

const args = process.argv.slice(2)
const jsonMode = args.includes('--json')

function loadEnv() {
  const env = { ...process.env }
  const file = path.join(REPO_ROOT, '.env.local')
  if (fs.existsSync(file)) {
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      if (!line || line.startsWith('#') || !line.includes('=')) continue
      const i = line.indexOf('=')
      const key = line.slice(0, i).trim()
      if (!env[key]) env[key] = line.slice(i + 1).trim().replace(/^"|"$/g, '')
    }
  }
  return env
}

async function fetchAll(supabase, table, select = '*') {
  const rows = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from(table).select(select).range(from, from + 999)
    if (error) throw new Error(`${table}: ${error.message}`)
    rows.push(...(data || []))
    if (!data || data.length < 1000) break
  }
  return rows
}

function norm(s) {
  return String(s ?? '')
}

function sameJson(a, b) {
  return JSON.stringify(a) === JSON.stringify(b)
}

function pushDiff(diffs, key, expected, actual) {
  diffs.push({ key, expected, actual })
}

async function main() {
  const snap = verifySnapshot()
  const expected = buildExpected(snap)
  const env = loadEnv()
  const url = env.NEXT_PUBLIC_SUPABASE_URL || env.SUPABASE_URL
  const key = env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('Defina NEXT_PUBLIC_SUPABASE_URL/SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env.local')
  const supabase = createClient(url, key, { auth: { persistSession: false } })

  const report = {
    fonte: 'bncc-dev/bncc-dados@9c268978efa2aa250834c6a9edb6074432752838 (dados-2026.08)',
    contagens: {},
    divergencias: [],
    etapas: { ok: true, divergencias: [] },
    referencias: { total: 0, orfas: [] },
    ok: true,
  }
  const diffs = report.divergencias

  // ── Educação Infantil ─────────────────────────────────────────────
  const eiDb = (await fetchAll(supabase, 'bncc_objetivos')).filter(o => o.tipo_ensino === 'infantil')
  const eiCodeCount = new Map()
  for (const o of eiDb) eiCodeCount.set(o.codigo_bncc, (eiCodeCount.get(o.codigo_bncc) || 0) + 1)
  for (const [code, n] of eiCodeCount) if (n > 1) pushDiff(diffs, `EI duplicado ${code}`, 1, n)
  const eiByCode = new Map(eiDb.map(o => [o.codigo_bncc, o]))
  for (const e of expected.ei) {
    const d = eiByCode.get(e.codigo_bncc)
    if (!d) { pushDiff(diffs, `EI ausente ${e.codigo_bncc}`, e.codigo_bncc, null); continue }
    if (norm(d.descricao) !== norm(e.descricao)) pushDiff(diffs, `EI texto ${e.codigo_bncc}`, e.descricao, d.descricao)
    if (d.etapa !== e.etapa) pushDiff(diffs, `EI etapa ${e.codigo_bncc}`, e.etapa, d.etapa)
    if (d.faixa_etaria !== e.faixa_etaria) pushDiff(diffs, `EI faixa ${e.codigo_bncc}`, e.faixa_etaria, d.faixa_etaria)
    if (d.campo_experiencia !== e.campo_experiencia) pushDiff(diffs, `EI campo ${e.codigo_bncc}`, e.campo_experiencia, d.campo_experiencia)
  }
  const eiExpectedCodes = new Set(expected.ei.map(e => e.codigo_bncc))
  for (const o of eiDb) if (!eiExpectedCodes.has(o.codigo_bncc)) pushDiff(diffs, `EI excedente ${o.codigo_bncc}`, null, o.codigo_bncc)
  report.contagens.ei = { esperado: expected.ei.length, encontrado: eiDb.length, unicos: eiCodeCount.size }

  // ── Ensino Fundamental: contextos ─────────────────────────────────
  const utDb = await fetchAll(supabase, 'bncc_unidades_tematicas')
  const utById = new Map(utDb.map(u => [u.id, u]))
  const utKey = u => `${u.disciplina}|${u.etapa_ensino}|${u.unidade_tematica}`
  const utExpected = new Map(expected.ef.units.map(u => [`${u.disciplina}|${u.etapa_ensino}|${u.unidade_tematica}`, u]))
  const utCounts = new Map()
  for (const u of utDb) {
    const k = utKey(u)
    utCounts.set(k, (utCounts.get(k) || 0) + 1)
  }
  for (const [k, n] of utCounts) if (n > 1) pushDiff(diffs, `EF unidade duplicada ${k}`, 1, n)
  for (const k of utExpected.keys()) if (!utCounts.has(k)) pushDiff(diffs, `EF unidade ausente ${k}`, k, null)
  for (const k of utCounts.keys()) if (!utExpected.has(k)) pushDiff(diffs, `EF unidade excedente ${k}`, null, k)

  const objetoDb = await fetchAll(supabase, 'bncc_objetos_conhecimento')
  const objetoById = new Map(objetoDb.map(o => [o.id, o]))
  const objetoKey = o => {
    const u = utById.get(o.unidade_tematica_id)
    return `${u ? utKey(u) : 'sem-unidade'}|${o.objeto_conhecimento}`
  }
  const objExpected = new Map(expected.ef.objects.map(o => [`${o.disciplina}|${o.etapa_ensino}|${o.unidade_tematica}|${o.objeto_conhecimento}`, o]))
  const objCounts = new Map()
  for (const o of objetoDb) {
    const k = objetoKey(o)
    objCounts.set(k, (objCounts.get(k) || 0) + 1)
  }
  for (const [k, n] of objCounts) if (n > 1) pushDiff(diffs, `EF objeto duplicado ${k}`, 1, n)
  for (const k of objExpected.keys()) if (!objCounts.has(k)) pushDiff(diffs, `EF objeto ausente ${k}`, k, null)
  for (const k of objCounts.keys()) if (!objExpected.has(k)) pushDiff(diffs, `EF objeto excedente ${k}`, null, k)

  // ── Ensino Fundamental: habilidades ───────────────────────────────
  const efDb = await fetchAll(supabase, 'bncc_habilidades', `
    *,
    objeto_conhecimento:bncc_objetos_conhecimento(
      id, objeto_conhecimento,
      unidade_tematica:bncc_unidades_tematicas(id, disciplina, unidade_tematica, etapa_ensino)
    )
  `)
  const efCounts = new Map()
  for (const h of efDb) efCounts.set(h.codigo_bncc, (efCounts.get(h.codigo_bncc) || 0) + 1)
  for (const [code, n] of efCounts) if (n > 1) pushDiff(diffs, `EF duplicado ${code}`, 1, n)
  const efByCode = new Map(efDb.map(h => [h.codigo_bncc, h]))
  const efExpectedByCode = new Map(expected.ef.habilidades.map(h => [h.codigo_bncc, h]))
  for (const e of expected.ef.habilidades) {
    const d = efByCode.get(e.codigo_bncc)
    if (!d) { pushDiff(diffs, `EF ausente ${e.codigo_bncc}`, e.codigo_bncc, null); continue }
    if (norm(d.descricao) !== norm(e.descricao)) pushDiff(diffs, `EF texto ${e.codigo_bncc}`, e.descricao, d.descricao)
    if (!sameJson(d.anos, e.anos)) pushDiff(diffs, `EF anos ${e.codigo_bncc}`, e.anos, d.anos)
    if (d.etapa_ensino !== e.etapa_ensino) pushDiff(diffs, `EF etapa ${e.codigo_bncc}`, e.etapa_ensino, d.etapa_ensino)
    if (norm(d.campo_atuacao ?? null) !== norm(e.campo_atuacao ?? null)) pushDiff(diffs, `EF campo_atuacao ${e.codigo_bncc}`, e.campo_atuacao, d.campo_atuacao)
    if (norm(d.eixo ?? null) !== norm(e.eixo ?? null)) pushDiff(diffs, `EF eixo ${e.codigo_bncc}`, e.eixo, d.eixo)
    const objKeyDb = d.objeto_conhecimento
      ? `${d.objeto_conhecimento.unidade_tematica?.disciplina}|${d.objeto_conhecimento.unidade_tematica?.etapa_ensino}|${d.objeto_conhecimento.unidade_tematica?.unidade_tematica}|${d.objeto_conhecimento.objeto_conhecimento}`
      : null
    const primaryObj = expected.ef.objects.find(o => o.key === e.primaryObjectKey)
    const expectedPrimaryKey = primaryObj ? `${primaryObj.disciplina}|${primaryObj.etapa_ensino}|${primaryObj.unidade_tematica}|${primaryObj.objeto_conhecimento}` : null
    if (objKeyDb !== expectedPrimaryKey) pushDiff(diffs, `EF objeto principal ${e.codigo_bncc}`, expectedPrimaryKey, objKeyDb)
  }
  for (const h of efDb) if (!efExpectedByCode.has(h.codigo_bncc)) pushDiff(diffs, `EF excedente ${h.codigo_bncc}`, null, h.codigo_bncc)
  report.contagens.ef = { esperado: expected.ef.length, encontrado: efDb.length, unicos: efCounts.size }

  // junction objetos
  const junctionDb = await fetchAll(supabase, 'bncc_habilidade_objetos_conhecimento')
  const junctionKeys = new Set()
  for (const j of junctionDb) {
    const h = efByCode.get(Array.from(efByCode.values()).find(x => x.id === j.habilidade_id)?.codigo_bncc)
    const hRow = efDb.find(x => x.id === j.habilidade_id)
    const o = objetoById.get(j.objeto_conhecimento_id)
    const code = hRow?.codigo_bncc || '?'
    junctionKeys.add(`${code}|${o ? objetoKey(o) : '?'}`)
  }
  const expectedJunctionKeys = new Set()
  for (const h of expected.ef.habilidades) {
    for (const key of h.objectKeys) {
      const o = expected.ef.objects.find(x => x.key === key)
      if (o) expectedJunctionKeys.add(`${h.codigo_bncc}|${o.disciplina}|${o.etapa_ensino}|${o.unidade_tematica}|${o.objeto_conhecimento}`)
    }
  }
  for (const k of expectedJunctionKeys) if (!junctionKeys.has(k)) pushDiff(diffs, `EF vínculo objeto ausente ${k}`, k, null)
  for (const k of junctionKeys) if (!expectedJunctionKeys.has(k)) pushDiff(diffs, `EF vínculo objeto excedente ${k}`, null, k)
  report.contagens.efVinculosObjetos = { esperado: expectedJunctionKeys.size, encontrado: junctionDb.length }

  // ── Ensino Médio ──────────────────────────────────────────────────
  const emDb = await fetchAll(supabase, 'bncc_habilidades_medio', '*, area:area_id(nome, tipo_ensino)')
  const emCounts = new Map()
  for (const h of emDb) emCounts.set(h.codigo, (emCounts.get(h.codigo) || 0) + 1)
  for (const [code, n] of emCounts) if (n > 1) pushDiff(diffs, `EM duplicado ${code}`, 1, n)
  const emByCode = new Map(emDb.map(h => [h.codigo, h]))
  for (const e of expected.em.habilidades) {
    const d = emByCode.get(e.codigo)
    if (!d) { pushDiff(diffs, `EM ausente ${e.codigo}`, e.codigo, null); continue }
    if (norm(d.descricao) !== norm(e.descricao)) pushDiff(diffs, `EM texto ${e.codigo}`, e.descricao, d.descricao)
    if ((d.area?.nome || '') !== e.areaName) pushDiff(diffs, `EM área ${e.codigo}`, e.areaName, d.area?.nome)
    if ((d.componente || '') !== e.componente) pushDiff(diffs, `EM componente ${e.codigo}`, e.componente, d.componente)
    if ((d.campo_atuacao || null) !== (e.campo_atuacao || null)) pushDiff(diffs, `EM campo_atuacao ${e.codigo}`, e.campo_atuacao, d.campo_atuacao)
    if (String(d.competencia_codigo ?? '') !== String(e.competencia_codigo ?? '')) pushDiff(diffs, `EM competencia_codigo ${e.codigo}`, e.competencia_codigo, d.competencia_codigo)
  }
  for (const h of emDb) if (!emByCode.has(h.codigo) || !expected.em.habilidades.some(e => e.codigo === h.codigo)) pushDiff(diffs, `EM excedente ${h.codigo}`, null, h.codigo)
  report.contagens.em = { esperado: expected.em.length, encontrado: emDb.length, unicos: emCounts.size }

  // Competências EM
  const compDb = (await fetchAll(supabase, 'bncc_competencias', '*, area:area_id(nome, tipo_ensino)'))
    .filter(c => c.area?.tipo_ensino === 'medio')
  const compByKey = new Map(compDb.map(c => [`${c.area?.nome}|${c.codigo}`, c]))
  for (const e of expected.em.competencias) {
    const d = compByKey.get(`${e.areaName}|${e.codigo}`)
    if (!d) { pushDiff(diffs, `EM competência ausente ${e.areaName} ${e.codigo}`, e.descricao, null); continue }
    if (norm(d.descricao) !== norm(e.descricao)) pushDiff(diffs, `EM competência texto ${e.areaName} ${e.codigo}`, e.descricao, d.descricao)
  }
  for (const c of compDb) if (!expected.em.competencias.some(e => e.areaName === c.area?.nome && e.codigo === c.codigo)) pushDiff(diffs, `EM competência excedente ${c.area?.nome} ${c.codigo}`, null, c.codigo)
  report.contagens.emCompetencias = { esperado: expected.em.competencias.length, encontrado: compDb.length }

  // Vínculos competência × habilidade EM
  const jEmDb = await fetchAll(supabase, 'bncc_competencia_habilidades')
  const compById = new Map(compDb.map(c => [c.id, c]))
  const emIdToCode = new Map(emDb.map(h => [h.id, h.codigo]))
  const jEmKeys = new Set()
  for (const j of jEmDb) {
    const hCode = emIdToCode.get(j.habilidade_id)
    const c = compById.get(j.competencia_id)
    if (hCode && c) jEmKeys.add(`${hCode}|${c.area?.nome}|${c.codigo}`)
  }
  const expectedJEm = new Set()
  for (const h of expected.em.habilidades) for (const c of h.competencias) expectedJEm.add(`${h.codigo}|${c.areaName}|${c.codigo}`)
  for (const k of expectedJEm) if (!jEmKeys.has(k)) pushDiff(diffs, `EM vínculo competência ausente ${k}`, k, null)
  for (const k of jEmKeys) if (!expectedJEm.has(k)) pushDiff(diffs, `EM vínculo competência excedente ${k}`, null, k)
  report.contagens.emVinculosCompetencias = { esperado: expectedJEm.size, encontrado: jEmDb.length }

  // Distribuição de campos LP
  const lpDist = {}
  for (const h of emDb.filter(x => x.componente === 'lingua_portuguesa')) lpDist[h.campo_atuacao || 'NULL'] = (lpDist[h.campo_atuacao || 'NULL'] || 0) + 1
  report.contagens.lpCampos = lpDist

  // ── Referências curriculares existentes ───────────────────────────
  const refs = await fetchAll(supabase, 'academico_matriz_habilidades_bncc')
  const allValidCodes = new Set([...efExpectedByCode.keys(), ...emByCode.keys()])
  const orfas = []
  for (const r of refs) {
    if (!r.habilidade_codigo || !allValidCodes.has(r.habilidade_codigo)) {
      orfas.push({ id: r.id, matriz_disciplina_id: r.matriz_disciplina_id, habilidade_codigo: r.habilidade_codigo })
    }
  }
  report.referencias = { total: refs.length, orfas }
  if (orfas.length) pushDiff(diffs, 'Referências curriculares órfãs', 0, orfas.length)

  // ── Etapas de Ensino ──────────────────────────────────────────────
  const etapas = await fetchAll(supabase, 'academico_etapas_ensino')
  const porEscolaCodigo = new Map()
  for (const e of etapas) {
    const k = `${e.school_id}|${e.etapa_codigo}`
    if (!porEscolaCodigo.has(k)) porEscolaCodigo.set(k, [])
    porEscolaCodigo.get(k).push(e)
  }
  const etapaDiffs = []
  for (const [k, rows] of porEscolaCodigo) {
    if (rows.length > 1) etapaDiffs.push({ key: k, problema: 'duplicidade', quantidade: rows.length, nomes: rows.map(r => r.etapa_nome) })
    for (const r of rows) {
      if ([25, 26, 27].includes(Number(r.etapa_codigo))) {
        const expectedName = { 25: '1ª Série', 26: '2ª Série', 27: '3ª Série' }[Number(r.etapa_codigo)]
        if (r.etapa_nome !== expectedName) etapaDiffs.push({ key: k, problema: 'nome divergente', esperado: expectedName, encontrado: r.etapa_nome })
      }
    }
  }
  report.etapas = { ok: etapaDiffs.length === 0, divergencias: etapaDiffs }
  if (etapaDiffs.length) pushDiff(diffs, 'Etapas de ensino divergentes', 0, etapaDiffs.length)

  report.ok = diffs.length === 0
  if (jsonMode) {
    console.log(JSON.stringify(report, null, 2))
  } else {
    console.log('Fonte:', report.fonte)
    console.log('Contagens:', JSON.stringify(report.contagens, null, 2))
    console.log(`Referências curriculares: ${report.referencias.total} (órfãs: ${report.referencias.orfas.length})`)
    console.log('Etapas:', report.etapas.ok ? 'OK' : `FALHA (${report.etapas.divergencias.length})`)
    if (diffs.length) {
      console.error(`\nDIVERGÊNCIAS: ${diffs.length}`)
      for (const d of diffs.slice(0, 50)) console.error(`- ${d.key}: esperado=${JSON.stringify(d.expected)?.slice(0, 160)} encontrado=${JSON.stringify(d.actual)?.slice(0, 160)}`)
      if (diffs.length > 50) console.error(`... e mais ${diffs.length - 50} divergências`)
    } else {
      console.log('\nOK: 0 divergências — banco em paridade com o snapshot oficial.')
    }
  }
  process.exit(report.ok ? 0 : 1)
}

main().catch(err => {
  console.error('ERRO:', err?.message || err)
  process.exit(1)
})
