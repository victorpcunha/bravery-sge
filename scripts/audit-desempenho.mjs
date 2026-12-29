#!/usr/bin/env node
/**
 * Harness de auditoria de desempenho (CDP + Network) — spec 061.
 *
 * Uso:
 *   node scripts/audit-desempenho.mjs --base-url http://localhost:3001 \
 *     --fase baseline --out specs/061-auditoria-desempenho-sistema/auditoria/baseline.json
 *
 * Requer o app rodando (npx next build && npx next start -p 3001) e Chrome/Edge instalado.
 * Credenciais via AUDIT_USER / AUDIT_PASS (nunca são gravadas na saída).
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'

const ROOT = process.cwd()

function parseArgs(argv) {
  const args = {
    baseUrl: 'http://localhost:3001',
    fase: 'baseline',
    out: '',
    only: [],
    viewport: '1366x900',
    rodadas: 3,
    incluirOciosidade: false,
    idleMs: 30000,
    salvarScreenshots: '',
    timeout: 9000,
    cdpPort: 9222,
    headless: true,
    help: false,
  }
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i]
    const next = () => argv[++i]
    if (a === '--base-url') args.baseUrl = next()
    else if (a === '--fase') args.fase = next()
    else if (a === '--out') args.out = next()
    else if (a === '--only') args.only = next().split(',').map(s => s.trim()).filter(Boolean)
    else if (a === '--viewport') args.viewport = next()
    else if (a === '--rodadas') args.rodadas = Math.max(1, Number(next()) || 3)
    else if (a === '--incluir-ociosidade') args.incluirOciosidade = true
    else if (a === '--idle-ms') args.idleMs = Number(next()) || 30000
    else if (a === '--salvar-screenshots') args.salvarScreenshots = next()
    else if (a === '--timeout') args.timeout = Number(next()) || 9000
    else if (a === '--cdp-port') args.cdpPort = Number(next()) || 9222
    else if (a === '--headed') args.headless = false
    else if (a === '--help' || a === '-h') args.help = true
  }
  return args
}

const args = parseArgs(process.argv)
if (args.help) {
  console.log(`Uso: node scripts/audit-desempenho.mjs [opções]
  --base-url <url>          URL do app local (default http://localhost:3001)
  --fase <baseline|depois>  Fase da medição (default baseline)
  --out <arquivo.json>      Saída JSON
  --only <slug,rota>        Executa apenas unidades correspondentes
  --viewport <1366x900>     Viewport principal (default 1366x900)
  --rodadas <n>             Rodadas por cenário (default 3)
  --incluir-ociosidade      Mede janela ociosa sem interação
  --idle-ms <ms>            Duração da janela ociosa (default 30000)
  --salvar-screenshots <dir> Salva screenshots PNG por unidade
  --timeout <ms>            Timeout por cenário (default 9000)
  --cdp-port <port>         Porta CDP do Chrome (default 9222)
  --headed                  Executa Chrome com janela visível`)
  process.exit(0)
}

function resolveManifest() {
  const p = path.join(ROOT, '.next', 'server', 'server-reference-manifest.json')
  if (!fs.existsSync(p)) return {}
  try {
    const manifest = JSON.parse(fs.readFileSync(p, 'utf8'))
    const map = {}
    const node = manifest.node || {}
    for (const [hash, data] of Object.entries(node)) {
      const name = data?.exportedName || data?.name
      if (!name) continue
      map[hash] = name
      // Hash pode vir truncado no header; guardar também prefixos úteis
      for (let len = 6; len < hash.length; len++) {
        if (!map[hash.slice(0, len)]) map[hash.slice(0, len)] = name
      }
    }
    return map
  } catch {
    return {}
  }
}

const manifestMap = resolveManifest()
function nomeAction(hash) {
  if (!hash) return ''
  return manifestMap[hash] || manifestMap[String(hash).trim()] || `acao:${String(hash).slice(0, 10)}`
}

function classificar(url, headers) {
  if (url.includes('/api/asaas/fila') || url.includes('/api/cron/asaas') || url.includes('/api/webhooks/')) {
    return 'background'
  }
  const actionHeader = headers?.['Next-Action'] || headers?.['next-action'] || headers?.['x-nextjs-action-id']
  if (actionHeader) {
    const nome = nomeAction(String(actionHeader))
    if (/verificarSessaoInterna|renovarPresencaInterna|obterContextoSessaoInterna|montarContextoPorSessao|sessao-portal|portal.*sessao/i.test(nome)) return 'sessao'
    if (/sessao/i.test(nome) && /verificar|renovar|obter|contexto/i.test(nome)) return 'sessao'
    return 'dados'
  }
  return 'asset'
}

function discoverRoutes() {
  const appDir = path.join(ROOT, 'src', 'app')
  const rotas = []
  if (!fs.existsSync(appDir)) return rotas
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        if (entry.name.startsWith('.')) continue
        walk(full)
      } else if (entry.name === 'page.tsx') {
        const rel = path.relative(appDir, path.dirname(full)).replace(/\\/g, '/')
        const segs = rel
          .split('/')
          .filter(s => s && !/^\(.+\)$/.test(s))
        const rota = '/' + segs.join('/')
        if (rota === '/login' || rota.includes('design-system-demo') || rota.includes('/portal/login')) continue
        rotas.push(rota)
      }
    }
  }
  walk(appDir)
  return [...new Set(rotas)].sort()
}

const P1_ROTAS = new Set([
  '/',
  '/gestao-usuarios/painel-aluno',
  '/gestao-pedagogica/diario-classe',
  '/gestao-academica/matriculas',
  '/faturamento',
  '/faturamento/cobrancas',
  '/faturamento/configuracao',
  '/documentos',
  '/gestao-usuarios/usuarios',
])

const ROTAS_ESPECIAIS = {
  '/gestao-usuarios/painel-aluno': { interacoes: ['selecionar aluno', 'alternar abas'], prioridade: 'P1' },
  '/gestao-pedagogica/diario-classe': { interacoes: ['selecionar turma', 'alternar abas'], prioridade: 'P1' },
  '/gestao-academica/matriculas': { interacoes: ['listar', 'abrir cadastro'], prioridade: 'P1' },
  '/faturamento': { interacoes: ['carregar visão geral'], prioridade: 'P1' },
  '/faturamento/cobrancas': { interacoes: ['filtrar', 'paginar'], prioridade: 'P1' },
  '/faturamento/configuracao': { interacoes: ['listar'], prioridade: 'P1' },
  '/documentos': { interacoes: ['alternar abas', 'carregar relatórios'], prioridade: 'P1' },
  '/gestao-usuarios/usuarios': { interacoes: ['buscar', 'paginar'], prioridade: 'P1' },
  '/': { interacoes: ['alternar abas do dashboard'], prioridade: 'P1' },
}

function montarInventario() {
  const rotas = discoverRoutes()
  const inv = []
  for (const rota of rotas) {
    if (rota.includes('[')) {
      inv.push({
        id: `rota-dinamica:${rota}`,
        modulo: rota.split('/')[1] || 'raiz',
        rota,
        tipo: 'pagina',
        perfis: rota.startsWith('/portal') ? ['responsavel_portal'] : ['superadmin', 'escola'],
        prioridade: rota.startsWith('/portal') ? 'P1' : 'P3',
        status: 'pendente',
        interacoes: ['requer contexto dinâmico'],
      })
      continue
    }
    const especial = ROTAS_ESPECIAIS[rota]
    inv.push({
      id: `pagina:${rota}`,
      modulo: rota === '/' ? 'Dashboard' : rota.split('/')[1] || 'raiz',
      rota,
      tipo: 'pagina',
      perfis: rota.startsWith('/portal') ? ['responsavel_portal'] : ['superadmin', 'escola'],
      prioridade: especial?.prioridade || (P1_ROTAS.has(rota) ? 'P1' : rota.startsWith('/portal') ? 'P1' : 'P2'),
      status: 'pendente',
      interacoes: especial?.interacoes || ['abrir tela'],
    })
  }
  return inv
}

async function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean)
  for (const c of candidates) {
    if (fs.existsSync(c)) return c
  }
  return null
}

async function waitForCdp(port, timeoutMs = 15000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/json/version`)
      if (r.ok) return true
    } catch {
      // ainda subindo
    }
    await new Promise(r => setTimeout(r, 200))
  }
  return false
}

async function abrirCdp() {
  let browserProc = null
  let profileDir = null
  let jaRodando = false
  try {
    const r = await fetch(`http://127.0.0.1:${args.cdpPort}/json/version`)
    jaRodando = r.ok
  } catch {
    jaRodando = false
  }
  if (!jaRodando && args.headless) {
    const chrome = await findChrome()
    if (!chrome) throw new Error('Chrome/Edge não encontrado. Defina CHROME_PATH.')
    profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sge-audit-chrome-'))
    const [w, h] = args.viewport.split('x').map(Number)
    browserProc = spawn(
      chrome,
      [
        '--headless=new',
        `--remote-debugging-port=${args.cdpPort}`,
        `--user-data-dir=${profileDir}`,
        `--window-size=${w},${h}`,
        '--disable-gpu',
        '--no-first-run',
        '--no-default-browser-check',
        'about:blank',
      ],
      { stdio: 'ignore', windowsHide: true }
    )
    const ok = await waitForCdp(args.cdpPort)
    if (!ok) throw new Error('Chrome não abriu a porta CDP.')
  }
  const list = await (await fetch(`http://127.0.0.1:${args.cdpPort}/json/list`)).json()
  const target = list.find(t => t.type === 'page') || list[0]
  if (!target) throw new Error('Nenhum target de página encontrado no Chrome.')
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  let id = 0
  const pending = new Map()
  const handlers = new Map()
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data)
    if (m.id && pending.has(m.id)) {
      const { resolve, reject } = pending.get(m.id)
      pending.delete(m.id)
      if (m.error) reject(new Error(JSON.stringify(m.error)))
      else resolve(m.result)
    } else if (m.method && handlers.has(m.method)) {
      for (const fn of handlers.get(m.method)) fn(m.params)
    }
  }
  await new Promise((resolve, reject) => {
    ws.onopen = resolve
    ws.onerror = reject
  })
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const i = ++id
      pending.set(i, { resolve, reject })
      ws.send(JSON.stringify({ id: i, method, params }))
    })
  const on = (method, fn) => {
    if (!handlers.has(method)) handlers.set(method, [])
    handlers.get(method).push(fn)
  }
  const evaluate = async (expression, awaitPromise = true) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise })
    if (r.exceptionDetails) {
      throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text)
    }
    return r.result?.value
  }
  const close = async () => {
    try {
      ws.close()
    } catch {
      // ignore
    }
    if (browserProc) {
      try {
        browserProc.kill()
      } catch {
        // ignore
      }
      if (profileDir) {
        try {
          fs.rmSync(profileDir, { recursive: true, force: true })
        } catch {
          // ignore
        }
      }
    }
  }
  return { send, on, evaluate, close, target }
}

const sleep = ms => new Promise(r => setTimeout(r, ms))

async function main() {
  const { send, on, evaluate, close } = await abrirCdp()
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Network.enable')
  const [vw, vh] = args.viewport.split('x').map(Number)
  await send('Emulation.setDeviceMetricsOverride', {
    width: vw,
    height: vh,
    deviceScaleFactor: 1,
    mobile: vw < 600,
  })

  const inventario = montarInventario()

  // Estado de captura
  const openRequests = new Map()
  let captura = null
  let errors = []

  const registrarHandlers = () => {
    on('Network.requestWillBeSent', p => {
      if (!captura) return
      const req = p.request || {}
      const headers = req.headers || {}
      const cat = classificar(req.url || '', headers)
      const entry = {
        requestId: p.requestId,
        url: req.url,
        method: req.method,
        postData: req.postData,
        inicioMs: Date.now(),
        status: null,
        duracaoMs: null,
        tipo: cat,
        nomeAction: null,
      }
      if (cat === 'dados') {
        const actionHeader = headers['Next-Action'] || headers['next-action'] || headers['x-nextjs-action-id']
        entry.nomeAction = nomeAction(String(actionHeader))
      }
      captura.requests.set(p.requestId, entry)
      openRequests.set(p.requestId, entry)
    })
    on('Network.responseReceived', p => {
      const entry = captura?.requests.get(p.requestId)
      if (!entry) return
      entry.status = p.response?.status ?? null
      entry.url = p.response?.url || entry.url
      entry.finishedAt = Date.now()
    })
    on('Network.loadingFinished', p => {
      const entry = captura?.requests.get(p.requestId)
      if (captura) {
        if (entry) {
          entry.finishedAt = Date.now()
          entry.duracaoMs = entry.finishedAt - entry.inicioMs
        }
      }
      openRequests.delete(p.requestId)
    })
    on('Network.loadingFailed', p => {
      const entry = captura?.requests.get(p.requestId)
      if (entry) {
        entry.finishedAt = Date.now()
        entry.duracaoMs = entry.finishedAt - entry.inicioMs
        entry.status = entry.status || 0
      }
      openRequests.delete(p.requestId)
    })
    on('Runtime.exceptionThrown', p => {
      const text = p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || 'exception'
      if (captura) captura.errors.push('EXC: ' + text)
      errors.push(text)
    })
    on('Runtime.consoleAPICalled', p => {
      if (p.type !== 'error') return
      const text = p.args.map(a => a.value ?? a.description ?? '').join(' ')
      if (captura) captura.errors.push('CONSOLE: ' + text)
      errors.push(text)
    })
  }
  registrarHandlers()

  async function login() {
    await send('Page.navigate', { url: `${args.baseUrl}/login` })
    await sleep(1200)
    const urlAtual = await evaluate('location.href')
    if (!urlAtual.includes('/login')) {
      await send('Page.navigate', { url: `${args.baseUrl}/` })
      await sleep(600)
      return
    }
    const user = process.env.AUDIT_USER
    const pass = process.env.AUDIT_PASS
    if (!user || !pass) throw new Error('Login necessário. Defina AUDIT_USER e AUDIT_PASS.')
    await evaluate(`(() => {
      const set = (sel, val) => {
        const el = document.querySelector(sel)
        if (!el) return
        const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')
        d.set.call(el, val)
        el.dispatchEvent(new Event('input', { bubbles: true }))
      }
      set('input[name=email]', ${JSON.stringify(user)})
      set('input[name=password]', ${JSON.stringify(pass)})
      const btn = document.querySelector('button[type=submit]')
      if (btn) btn.click()
    })()`)
    await sleep(2500)
    const temDialogo = await evaluate(
      `!!document.querySelector('[role="alertdialog"], [role="dialog"]')`
    )
    if (temDialogo) {
      await evaluate(`(() => {
        const btns = [...document.querySelectorAll('[role="alertdialog"] button, [role="dialog"] button')]
        const b = btns.find(x => /continuar|substituir|encerrar/i.test(x.innerText || ''))
        if (b) b.click()
      })()`)
      await sleep(2200)
    }
    const href = await evaluate('location.href')
    if (href.includes('/login')) throw new Error('Falha no login do harness.')
  }

  await login()

  async function esperarConteudo(desdeMs, timeoutMs) {
    const inicio = Date.now()
    while (Date.now() - inicio < timeoutMs) {
      try {
        const pronto = await evaluate(`(() => {
          const entry = document.querySelector('[data-tab-entry]:not(.invisible)') || document.body
          const texto = (entry.innerText || '').trim()
          const carregando = !!entry.querySelector('[aria-busy="true"], .animate-pulse')
          return texto.length > 120 && !carregando
        })()`)
        if (pronto) return Date.now() - desdeMs
      } catch {
        // navegação em andamento
      }
      await sleep(60)
    }
    return null
  }

  async function esperarEstabilizarNetwork(desdeMs, timeoutMs) {
    const inicio = Date.now()
    let quietoDesde = Date.now()
    const minElapsed = 1400
    while (Date.now() - inicio < timeoutMs) {
      const temDadosAbertos = [...openRequests.values()].some(r => r.tipo === 'dados')
      if (temDadosAbertos) quietoDesde = Date.now()
      const passouMinimo = Date.now() - desdeMs >= minElapsed
      if (passouMinimo && !temDadosAbertos && Date.now() - quietoDesde >= 600) return Date.now()
      await sleep(60)
    }
    return Date.now()
  }

  async function clicarPorExpressao(expr) {
    const res = await evaluate(`(() => {
      const el = ${expr}
      if (!el) return null
      el.scrollIntoView({ block: 'center' })
      const r = el.getBoundingClientRect()
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
    })()`)
    if (!res) return false
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: res.x, y: res.y, button: 'left', clickCount: 1 })
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: res.x, y: res.y, button: 'left', clickCount: 1 })
    return true
  }

  async function selecionarEscolaSeNecessario() {
    try {
      const abriu = await clicarPorExpressao(`(() => {
        const combos = [...document.querySelectorAll('[role="combobox"]')].filter(el => el.offsetParent !== null)
        return combos.find(el => /selecione (uma |a )?escola/i.test((el.innerText || '').trim()) || /^escola$/i.test((el.innerText || '').trim())) || null
      })()`)
      if (!abriu) return false
      await sleep(350)
      const escolhido = await clicarPorExpressao(`(() => {
        const opts = [...document.querySelectorAll('[role="option"]')].filter(el => el.offsetParent !== null)
        return opts.find(el => /escola bravery/i.test(el.innerText || '')) || opts[0] || null
      })()`)
      if (escolhido) await sleep(450)
      return escolhido
    } catch {
      return false
    }
  }

  function montarSolicitacoes(listaRequests, duplicidades) {
    const dados = []
    let ordem = 0
    for (const r of listaRequests) {
      if (r.tipo === 'dados') {
        const chave = `${r.nomeAction}|${r.postData || ''}`
        const duplicada = duplicidades.has(chave)
        if (!duplicada) duplicidades.add(chave)
        dados.push({
          ordem: ++ordem,
          acao: r.nomeAction || 'desconhecida',
          inicio_ms: r.inicioRel,
          duracao_ms: r.duracaoMs ?? (r.finishedAt ? r.finishedAt - r.inicioMs : null),
          status: r.status,
          duplicada,
          origem: 'client_react',
        })
      }
    }
    return dados
  }

  async function medirCenario(unidade, rodada) {
    const inicio = Date.now()
    const capturaAtual = {
      requests: new Map(),
      errors: [],
      duplicidades: new Set(),
    }
    captura = capturaAtual
    errors = []
    openRequests.clear()
    let tempoPrimeiro = null
    let tempoEstab = null
    try {
      await send('Page.navigate', { url: `${args.baseUrl}${unidade.rota}` })
      // aguarda documento/hydration inicial antes de checar conteúdo e rede
      const docStart = Date.now()
      while (Date.now() - docStart < 4000) {
        try {
          const pronto = await evaluate(
            `document.readyState === 'complete' && location.href !== 'about:blank'`
          )
          if (pronto) break
        } catch {
          // navegação em andamento
        }
        await sleep(50)
      }
      await sleep(500)
      await selecionarEscolaSeNecessario()
      await sleep(150)
      tempoPrimeiro = await esperarConteudo(inicio, args.timeout)
      const estabMs = await esperarEstabilizarNetwork(inicio, args.timeout)
      tempoEstab = estabMs - inicio
      await sleep(150)
    } catch (e) {
      capturaAtual.errors.push('HARNESS: ' + (e?.message || String(e)))
    }
    const requests = [...capturaAtual.requests.values()].map(r => ({
      ...r,
      inicioRel: r.inicioMs - inicio,
    }))
    const solicitacoesDados = montarSolicitacoes(requests, capturaAtual.duplicidades)
    const heartbeats = requests
      .filter(r => r.tipo === 'sessao')
      .map(r => ({
        nome: r.nomeAction || r.url,
        inicio_ms: r.inicioRel,
        duracao_ms: r.duracaoMs,
        status: r.status,
      }))
    const tarefasFundo = requests
      .filter(r => r.tipo === 'background')
      .map(r => ({
        nome: r.nomeAction || r.url,
        url: r.url,
        inicio_ms: r.inicioRel,
        duracao_ms: r.duracaoMs,
        status: r.status,
      }))
    let screenshot = null
    if (args.salvarScreenshots) {
      try {
        fs.mkdirSync(args.salvarScreenshots, { recursive: true })
        const res = await send('Page.captureScreenshot', { format: 'png' })
        const slug = unidade.rota.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'root'
        const file = path.join(args.salvarScreenshots, `r${rodada}-${slug}.png`)
        fs.writeFileSync(file, Buffer.from(res.data, 'base64'))
        screenshot = path.relative(ROOT, file).replace(/\\/g, '/')
      } catch {
        // screenshot opcional
      }
    }
    captura = null
    return {
      id: `${args.fase}.${unidade.id}.${rodada}`,
      cenario_id: `${args.fase}.${unidade.id}`,
      unidade_id: unidade.id,
      rota: unidade.rota,
      fase: args.fase,
      rodada,
      timestamp: new Date().toISOString(),
      ambiente: {
        base_url: args.baseUrl,
        viewport: args.viewport,
        commit: (() => {
          try {
            return fs.readFileSync(path.join(ROOT, '.git', 'HEAD'), 'utf8').trim()
          } catch {
            return 'local'
          }
        })(),
        navegador: 'Chrome/CDP',
      },
      solicitacoes_dados: solicitacoesDados,
      heartbeats_sessao: heartbeats,
      tarefas_fundo: tarefasFundo,
      tempo_primeiro_conteudo_ms: tempoPrimeiro,
      tempo_estabilizacao_ms: tempoEstab,
      erros_console: capturaAtual.errors,
      screenshot,
      observacoes: '',
    }
  }

  const alvo = args.only.length
    ? inventario.filter(u => {
        return args.only.some(f => {
          if (f.startsWith('/')) return u.rota === f
          return u.id.includes(f) || u.rota.includes(f)
        })
      })
    : inventario.filter(u => !u.rota.includes('[') && u.rota !== '/login')

  const selecionadas = alvo.filter(u => {
    if (args.only.length) return true
    // Matriz padrão: mede estáticas (P1/P2); rotas dinâmicas ficam no inventário
    return !u.rota.includes('[')
  })

  console.log(`[audit] inventário: ${inventario.length} unidades; medindo ${selecionadas.length} unidade(s) × ${args.rodadas} rodada(s)...`)

  const medicoes = []
  const screenshotsDir = args.salvarScreenshots
  for (const unidade of selecionadas) {
    for (let r = 1; r <= args.rodadas; r++) {
      process.stdout.write(`  ${unidade.rota} (${r}/${args.rodadas})... `)
      const m = await medirCenario(unidade, r)
      medicoes.push(m)
      console.log(
        `reqs=${m.solicitacoes_dados.length} dup=${m.solicitacoes_dados.filter(x => x.duplicada).length} t1=${m.tempo_primeiro_conteudo_ms ?? '—'}ms`
      )
    }
    unidade.status = 'medido'
  }

  const ociosidade = []
  if (args.incluirOciosidade) {
    const alvoOcio = selecionadas.find(u => u.rota === '/gestao-usuarios/painel-aluno') || selecionadas[0]
    if (alvoOcio) {
      console.log(`[audit] janela de ociosidade (${args.idleMs}ms) em ${alvoOcio.rota}...`)
      await send('Page.navigate', { url: `${args.baseUrl}${alvoOcio.rota}` })
      await sleep(Math.min(args.timeout, 5000))
      const capturaOcio = { requests: new Map(), errors: [], duplicidades: new Set() }
      captura = capturaOcio
      errors = []
      openRequests.clear()
      await sleep(args.idleMs)
      const reqs = [...capturaOcio.requests.values()].map(r => ({
        ...r,
        inicioRel: r.inicioMs,
      }))
      const dados = reqs.filter(r => r.tipo === 'dados')
      const beats = reqs.filter(r => r.tipo === 'sessao')
      const bg = reqs.filter(r => r.tipo === 'background')
      ociosidade.push({
        unidade_id: alvoOcio.id,
        rota: alvoOcio.rota,
        duracao_ms: args.idleMs,
        solicitacoes_dados: dados.map(r => ({
          acao: r.nomeAction || r.url,
          duracao_ms: r.duracaoMs,
          status: r.status,
        })),
        heartbeats_sessao: beats.map(r => ({ nome: r.nomeAction || r.url, duracao_ms: r.duracaoMs, status: r.status })),
        tarefas_fundo: bg.map(r => ({ nome: r.nomeAction || r.url, url: r.url, duracao_ms: r.duracaoMs, status: r.status })),
      })
      captura = null
      console.log(`[audit] ociosidade: dados=${dados.length} heartbeats=${beats.length} background=${bg.length}`)
    }
  }

  const saida = {
    meta: {
      fase: args.fase,
      base_url: args.baseUrl,
      viewport_principal: args.viewport,
      rodadas: args.rodadas,
      iniciado_em: new Date().toISOString(),
      gerado_por: 'scripts/audit-desempenho.mjs',
      total_unidades_inventario: inventario.length,
      unidades_medidas: selecionadas.length,
      screenshots_dir: screenshotsDir || null,
    },
    inventario,
    medicoes,
    ociosidade,
  }

  const outPath = args.out || path.join('specs', '061-auditoria-desempenho-sistema', 'auditoria', `${args.fase}.json`)
  fs.mkdirSync(path.dirname(outPath), { recursive: true })
  fs.writeFileSync(outPath, JSON.stringify(saida, null, 2), 'utf8')
  console.log(`[audit] salvo em ${outPath}`)
  await close()
}

main().catch(err => {
  console.error('[audit] erro:', err)
  process.exit(1)
})
