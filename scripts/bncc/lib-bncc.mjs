import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
export const SNAPSHOT_DIR = path.join(REPO_ROOT, 'scripts', 'bncc', 'snapshot', 'dados-2026.08')

export const EXPECTED_FILES = {
  'estrutura.json': 'bb909eb1c9e41f37e0703b38b36d3a77dbc01cb28614aadf144d339bf258612e',
  'educacao-infantil.json': '80d35189eaec4053db95a2b550aceb3de747715eb0afcfe9f3ef9a27a86373a1',
  'ensino-fundamental.json': 'bdc84d6bb6f4b38ca1331b0319cb04ea8f9240d076d3097928124c0b9ba38c0b',
  'ensino-medio.json': 'febcb29cf1df94eb72344d26375d623e558c39264c6dcb9c37253e6c730311a4',
  'computacao.json': '6192c381961c55abfc886415e8ae60cc5e16ed783496c63d09bef9c6302b4f69',
  'LICENSE.md': 'c5fdaeda765cd49d557837c09de54abc06bd7567c71a73c228b121c26482394d',
}

export const EXPECTED_COUNTS = {
  eiBncc: 93,
  eiComputacao: 11,
  eiTotal: 104,
  efBncc: 1304,
  efComputacao: 104,
  efTotal: 1408,
  emBncc: 183,
  emComputacao: 26,
  emTotal: 209,
  multiplosObjetos: 255,
  multiplasCompetenciasLp: 20,
}

const EI_GRUPOS = {
  'ei-grupo-01': {
    etapa: 'creche',
    faixa: 'Bebês (zero a 1 ano e 6 meses)',
  },
  'ei-grupo-02': {
    etapa: 'creche',
    faixa: 'Crianças bem pequenas (1 ano e 7 meses a 3 anos e 11 meses)',
  },
  'ei-grupo-03': {
    etapa: 'pre-escola',
    faixa: 'Crianças pequenas (4 anos a 5 anos e 11 meses)',
  },
}

const EI_CAMPOS = {
  'ei-campo-eo': 'O eu, o outro e o nós',
  'ei-campo-cg': 'Corpo, Gestos e Movimento',
  'ei-campo-ts': 'Traços, Sons, Cores e Formas',
  'ei-campo-ef': 'Escuta, Fala, Pensamento e Imaginação',
  'ei-campo-et': 'Espaços, tempos, quantidades, relações e transformações',
}

const EF_COMPONENTES = {
  'ef-comp-ar': 'Arte',
  'ef-comp-ci': 'Ciências',
  'ef-comp-ef': 'Educação Física',
  'ef-comp-er': 'Ensino Religioso',
  'ef-comp-ge': 'Geografia',
  'ef-comp-hi': 'História',
  'ef-comp-li': 'Inglês',
  'ef-comp-lp': 'Português',
  'ef-comp-ma': 'Matemática',
}

export const EM_AREAS = {
  'em-area-lgg': 'Linguagens e suas tecnologias',
  'em-area-mat': 'Matemática e suas tecnologias',
  'em-area-cnt': 'Ciências da Natureza e suas tecnologias',
  'em-area-chs': 'Ciências Humanas e Sociais Aplicadas',
  'computacao': 'Computação',
}

const LP_CAMPO_TOKENS = {
  'em-comp-lp-catu-todos-os-campos-de-atuacao-social': 'todos_campos',
  'em-comp-lp-catu-campo-da-vida-pessoal': 'vida_pessoal',
  'em-comp-lp-catu-campo-de-atuacao-na-vida-publica': 'vida_publica',
  'em-comp-lp-catu-campo-das-praticas-de-estudo-e-pesquisa': 'praticas_estudo',
  'em-comp-lp-catu-campo-jornalistico-midiatico': 'jornalistico_midiatico',
  'em-comp-lp-catu-campo-artistico-literario': 'artistico_literario',
}

export function sha256File(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
}

export function readSnapshot() {
  const out = {}
  for (const name of Object.keys(EXPECTED_FILES)) {
    out[name] = name.endsWith('.json')
      ? JSON.parse(fs.readFileSync(path.join(SNAPSHOT_DIR, name), 'utf8'))
      : fs.readFileSync(path.join(SNAPSHOT_DIR, name), 'utf8')
  }
  return out
}

export function verifySnapshot() {
  for (const [name, expected] of Object.entries(EXPECTED_FILES)) {
    const file = path.join(SNAPSHOT_DIR, name)
    if (!fs.existsSync(file)) throw new Error(`Snapshot ausente: ${file}`)
    const actual = sha256File(file)
    if (actual !== expected) {
      throw new Error(`Checksum divergente para ${name}: esperado ${expected}, encontrado ${actual}`)
    }
  }
  const snap = readSnapshot()
  const counts = {
    eiBncc: snap['educacao-infantil.json'].objetivos.length,
    eiComputacao: snap['computacao.json'].objetivos_ei.length,
    efBncc: snap['ensino-fundamental.json'].habilidades.length,
    efComputacao: snap['computacao.json'].habilidades_ef.length,
    emBncc: snap['ensino-medio.json'].habilidades.length,
    emComputacao: snap['computacao.json'].habilidades_em.length,
  }
  counts.eiTotal = counts.eiBncc + counts.eiComputacao
  counts.efTotal = counts.efBncc + counts.efComputacao
  counts.emTotal = counts.emBncc + counts.emComputacao
  for (const key of ['eiBncc', 'eiComputacao', 'eiTotal', 'efBncc', 'efComputacao', 'efTotal', 'emBncc', 'emComputacao', 'emTotal']) {
    if (counts[key] !== EXPECTED_COUNTS[key]) {
      throw new Error(`Contagem divergente para ${key}: esperado ${EXPECTED_COUNTS[key]}, encontrado ${counts[key]}`)
    }
  }
  return snap
}

function anosLabels(anos) {
  return (anos || []).map(n => `${n}º`)
}

function etapaPorAnos(anos) {
  return (anos || []).some(n => Number(n) >= 6) ? 'anos_finais' : 'anos_iniciais'
}

export function buildExpected(snap = verifySnapshot()) {
  const est = snap['estrutura.json']
  const ei = snap['educacao-infantil.json']
  const ef = snap['ensino-fundamental.json']
  const em = snap['ensino-medio.json']
  const co = snap['computacao.json']

  // ── Educação Infantil ────────────────────────────────────────────────
  const eiRows = []
  for (const o of ei.objetivos) {
    const grupo = EI_GRUPOS[o.grupo_etario]
    if (!grupo) throw new Error(`Grupo etário desconhecido: ${o.grupo_etario}`)
    const campo = EI_CAMPOS[o.campo_experiencias]
    if (!campo) throw new Error(`Campo de experiência desconhecido: ${o.campo_experiencias}`)
    eiRows.push({
      tipo_ensino: 'infantil',
      etapa: grupo.etapa,
      faixa_etaria: grupo.faixa,
      campo_experiencia: campo,
      codigo_bncc: o.codigo,
      descricao: o.texto,
    })
  }
  for (const o of co.objetivos_ei) {
    eiRows.push({
      tipo_ensino: 'infantil',
      etapa: 'pre-escola',
      faixa_etaria: 'Crianças pequenas (4 anos a 5 anos e 11 meses)',
      campo_experiencia: 'Computação',
      codigo_bncc: o.codigo,
      descricao: o.texto,
    })
  }
  eiRows.sort((a, b) => a.codigo_bncc.localeCompare(b.codigo_bncc))

  // ── Ensino Fundamental ───────────────────────────────────────────────
  const efCtxById = new Map((ef.contextos_organizacao || []).map(c => [c.id, c]))
  const coEixos = new Map((co.eixos || []).map(e => [e.id, e.nome]))
  const coObjs = new Map((co.objetos_conhecimento || []).map(o => [o.id, o.nome]))

  const unitsMap = new Map()
  const objectsMap = new Map()
  const efRows = []
  const multiplosObjetosSet = new Set()

  function addUnit(disciplina, etapa_ensino, unidade_tematica) {
    const key = `${disciplina}|${etapa_ensino}|${unidade_tematica}`
    if (!unitsMap.has(key)) {
      unitsMap.set(key, { key, disciplina, unidade_tematica, etapa_ensino })
    }
    return key
  }

  function addObject(unitKey, disciplina, etapa_ensino, unidade_tematica, objeto_conhecimento) {
    const key = `${unitKey}|${objeto_conhecimento}`
    if (!objectsMap.has(key)) {
      objectsMap.set(key, {
        key,
        unitKey,
        disciplina,
        unidade_tematica,
        etapa_ensino,
        objeto_conhecimento,
      })
    }
    return key
  }

  for (const h of ef.habilidades) {
    const disciplina = EF_COMPONENTES[h.componente]
    if (!disciplina) throw new Error(`Componente EF desconhecido: ${h.componente}`)
    const org = h.organizacao || {}
    let unitCtxId = null
    let eixo = null
    if (org.tipo === 'campo_pratica') {
      unitCtxId = org.pratica_linguagem
    } else if (org.tipo === 'eixo') {
      unitCtxId = org.unidade_tematica
      const eixoCtx = efCtxById.get(org.eixo)
      eixo = eixoCtx?.nome || null
    } else {
      unitCtxId = org.unidade_tematica
    }
    const unitCtx = efCtxById.get(unitCtxId)
    if (!unitCtx) throw new Error(`Contexto de unidade não encontrado para ${h.codigo}: ${unitCtxId}`)

    let campo_atuacao = null
    if (h.componente === 'ef-comp-lp') {
      const campoId = (org.campos_atuacao || [])[0]
      campo_atuacao = efCtxById.get(campoId)?.nome || null
    }

    const etapa_ensino = etapaPorAnos(h.anos)
    const unitKey = addUnit(disciplina, etapa_ensino, unitCtx.nome)
    const objectKeys = []
    for (const ocId of h.objetos_conhecimento || []) {
      const oc = efCtxById.get(ocId)
      if (!oc) throw new Error(`Objeto de conhecimento não encontrado para ${h.codigo}: ${ocId}`)
      objectKeys.push(addObject(unitKey, disciplina, etapa_ensino, unitCtx.nome, oc.nome))
    }
    if (objectKeys.length === 0) throw new Error(`Habilidade EF sem objeto de conhecimento: ${h.codigo}`)
    if (objectKeys.length > 1) multiplosObjetosSet.add(h.codigo)

    efRows.push({
      codigo_bncc: h.codigo,
      descricao: h.texto,
      anos: anosLabels(h.anos),
      etapa_ensino,
      campo_atuacao,
      eixo,
      primaryObjectKey: objectKeys[0],
      objectKeys,
      unidade_tematica: unitCtx.nome,
      disciplina,
    })
  }

  // Computação — Ensino Fundamental
  for (const h of co.habilidades_ef) {
    const disciplina = 'Computação'
    const eixo = coEixos.get(h.eixo)
    if (!eixo) throw new Error(`Eixo de Computação desconhecido: ${h.eixo}`)
    const etapa_ensino = etapaPorAnos(h.anos)
    const unitKey = addUnit(disciplina, etapa_ensino, eixo)
    const objectKeys = []
    for (const ocId of h.objetos_conhecimento || []) {
      const nome = coObjs.get(ocId)
      if (!nome) throw new Error(`Objeto de Computação desconhecido: ${ocId}`)
      objectKeys.push(addObject(unitKey, disciplina, etapa_ensino, eixo, nome))
    }
    if (objectKeys.length === 0) throw new Error(`Habilidade de Computação EF sem objeto: ${h.codigo}`)
    if (objectKeys.length > 1) multiplosObjetosSet.add(h.codigo)
    efRows.push({
      codigo_bncc: h.codigo,
      descricao: h.texto,
      anos: anosLabels(h.anos),
      etapa_ensino,
      campo_atuacao: null,
      eixo,
      primaryObjectKey: objectKeys[0],
      objectKeys,
      unidade_tematica: eixo,
      disciplina,
    })
  }
  efRows.sort((a, b) => a.codigo_bncc.localeCompare(b.codigo_bncc))

  // ── Ensino Médio ─────────────────────────────────────────────────────
  const areas = Object.values(EM_AREAS)
  const competencias = []
  for (const c of est.competencias_especificas || []) {
    if (!String(c.id).startsWith('em-')) continue
    const areaName = EM_AREAS[c.area]
    if (!areaName) throw new Error(`Área EM desconhecida em competência: ${c.id}`)
    competencias.push({ areaName, codigo: String(Number(c.numero)), descricao: c.texto })
  }
  for (const c of co.competencias || []) {
    if (c.tipo !== 'especifica_em_computacao') continue
    competencias.push({ areaName: 'Computação', codigo: String(Number(c.numero)), descricao: c.texto })
  }
  competencias.sort((a, b) => a.areaName.localeCompare(b.areaName) || Number(a.codigo) - Number(b.codigo))

  const emCtxById = new Map((em.contextos_organizacao || []).map(c => [c.id, c]))
  const emRows = []
  for (const h of em.habilidades) {
    const areaName = EM_AREAS[h.area]
    if (!areaName) throw new Error(`Área EM desconhecida em ${h.codigo}: ${h.area}`)
    const componente = h.componente === 'em-comp-lp' ? 'lingua_portuguesa' : 'geral'
    let campo_atuacao = null
    if (h.componente === 'em-comp-lp') {
      const campoId = (h.campos_atuacao_social || [])[0]
      const ctx = emCtxById.get(campoId)
      campo_atuacao = LP_CAMPO_TOKENS[campoId] || null
      if (!campo_atuacao) throw new Error(`Campo de atuação LP desconhecido: ${campoId} (${ctx?.nome || 'sem nome'})`)
    }
    const compLinks = (h.competencias_especificas || []).map(id => {
      const m = /^(em-area-[a-z]+)-ce-(\d+)$/.exec(id)
      if (!m) throw new Error(`Competência EM inválida em ${h.codigo}: ${id}`)
      return { areaName: EM_AREAS[m[1]], codigo: String(Number(m[2])) }
    })
    if (compLinks.length === 0) throw new Error(`Habilidade EM sem competência: ${h.codigo}`)
    emRows.push({
      codigo: h.codigo,
      descricao: h.texto,
      areaName,
      componente,
      campo_atuacao,
      competencia_codigo: compLinks[0].codigo,
      competencias: compLinks,
      origem: 'bncc-2018',
    })
  }
  for (const h of co.habilidades_em) {
    const m = /^computacao-em-ce-(\d+)$/.exec(h.competencia)
    if (!m) throw new Error(`Competência de Computação inválida em ${h.codigo}: ${h.competencia}`)
    const codigoComp = String(Number(m[1]))
    emRows.push({
      codigo: h.codigo,
      descricao: h.texto,
      areaName: 'Computação',
      componente: 'geral',
      campo_atuacao: null,
      competencia_codigo: codigoComp,
      competencias: [{ areaName: 'Computação', codigo: codigoComp }],
      origem: 'computacao-2022',
    })
  }
  emRows.sort((a, b) => a.codigo.localeCompare(b.codigo))

  const lpMulti = emRows.filter(h => h.componente === 'lingua_portuguesa' && h.competencias.length > 1)
  if (lpMulti.length !== EXPECTED_COUNTS.multiplasCompetenciasLp) {
    throw new Error(`Esperadas ${EXPECTED_COUNTS.multiplasCompetenciasLp} habilidades LP com múltiplas competências; encontradas ${lpMulti.length}`)
  }
  if (multiplosObjetosSet.size !== EXPECTED_COUNTS.multiplosObjetos) {
    throw new Error(`Esperados ${EXPECTED_COUNTS.multiplosObjetos} vínculos múltiplos de objetos; encontrados ${multiplosObjetosSet.size}`)
  }

  return {
    ei: eiRows,
    ef: {
      units: [...unitsMap.values()].sort((a, b) => a.key.localeCompare(b.key)),
      objects: [...objectsMap.values()].sort((a, b) => a.key.localeCompare(b.key)),
      habilidades: efRows,
    },
    em: {
      areas,
      competencias,
      habilidades: emRows,
    },
    summary: {
      ei: eiRows.length,
      ef: efRows.length,
      efUnits: unitsMap.size,
      efObjects: objectsMap.size,
      efMultiObjetos: multiplosObjetosSet.size,
      em: emRows.length,
      emCompetencias: competencias.length,
      emMultiCompetenciasLp: lpMulti.length,
    },
  }
}
