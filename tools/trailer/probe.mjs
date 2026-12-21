// Boot a course and run JS against __g; print the JSON it returns.  node probe.mjs <port> <query> '<js returning value>' [waitAfterStartMs]
import { chromium } from 'playwright-core'
const [port, q, js, wait] = process.argv.slice(2)
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-gl=angle', '--ignore-gpu-blocklist'] })
const p = await (await b.newContext({ viewport: { width: 960, height: 540 } })).newPage()
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
await p.addInitScript(() => { localStorage.setItem('dbu-tips', JSON.stringify({ off: true })) })
await p.goto(`http://localhost:${port}/?${q}&fixed=1`); await p.waitForFunction('window.__g && window.__g.ready', null, { timeout: 300000 })
await p.waitForTimeout(1500)
const out = await p.evaluate(async ([js, wait]) => { const g = window.__g; const f = new Function('g', 'sleep', `return (async () => { ${js} })()`); return await f(g, (ms) => new Promise((r) => setTimeout(r, ms))) }, [js, +(wait ?? 0)])
console.log(JSON.stringify(out, null, 0)); if (errs.length) console.log('ERR', errs.slice(0, 3).join(' | '))
await b.close()
