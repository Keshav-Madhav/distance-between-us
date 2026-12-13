// Party races back to back (the host restarts each a few seconds in): the host's JS heap and live GPU objects.
import { chromium } from 'playwright-core'
const [port = '5417', course = 'sprint'] = process.argv.slice(2)
const G = `(() => { const f = [...document.querySelectorAll('iframe')].find((x) => x.style.opacity === '1'); return (f ? f.contentWindow : window).__g })()`
const launch = (extra = []) => chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-gl=angle', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc', ...extra] })
const mk = async (b, name, leak) => {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 0.5 })
  await ctx.addInitScript((n) => { localStorage.setItem('dbu-tips', JSON.stringify({ off: true })); localStorage.setItem('dbu-name', n) }, name)
  if (leak) await ctx.addInitScript(() => { const G = WebGL2RenderingContext.prototype, L = (window.__live = { tex: 0, buf: 0, prog: 0, vao: 0 }); const pair = (mk, del, key) => { const a = G[mk], d = G[del]; G[mk] = function () { L[key]++; return a.apply(this, arguments) }; G[del] = function (o) { if (o) L[key]--; return d.apply(this, arguments) } }; pair('createTexture', 'deleteTexture', 'tex'); pair('createBuffer', 'deleteBuffer', 'buf'); pair('createProgram', 'deleteProgram', 'prog'); pair('createVertexArray', 'deleteVertexArray', 'vao') })
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log(name, 'PAGEERROR', String(e).slice(0, 200)))
  await p.goto(`http://localhost:${port}/?course=${course}&q=low&relay=dev`)
  return p
}
const [ba, bb] = await Promise.all([launch(), launch()])
const [A, B] = await Promise.all([mk(ba, 'HOSTY', true), mk(bb, 'GUESTY', false)])
await Promise.all([A, B].map((p) => p.waitForFunction('window.__g && window.__g.ready', null, { timeout: 300000 })))
await A.waitForFunction('window.__dbuParty && window.__dbuParty.finder && window.__dbuParty.finder.up() > 0', null, { timeout: 30000 })
await A.evaluate(() => document.getElementById('pt-btn').click()); await A.waitForTimeout(300); await A.evaluate(() => document.querySelector('#pt-drawer [data-h]').click())
await B.waitForSelector('#pt-card.on', { timeout: 30000 }); await B.evaluate(() => document.querySelector('#pt-card [data-j]').click())
await A.waitForFunction('window.__dbuParty.lobby && window.__dbuParty.lobby.members.length === 2', null, { timeout: 30000 })
await A.evaluate(() => { const P = window.__dbuParty; P.set({ rules: { ...P.lobby.rules, ai: -1 } }) })
const snap = () => A.evaluate(`(() => { window.gc?.(); const L = window.__live, g = ${G}; return { gc: typeof window.gc, heap: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1), tex: L.tex, buf: L.buf, prog: L.prog, vao: L.vao, field: g.raceObj().all.length } })()`)
console.log('lobby  ', JSON.stringify(await snap()))
await A.evaluate(() => document.getElementById('start').click())
for (let k = 1; k <= 20; k++) {
  await A.waitForFunction(`(() => { const g = ${G}, n = g.netObj(); return n && n.race === ${k} && g.raceObj().state === 'racing' })()`, null, { timeout: 60000 })
  await A.evaluate(`${G}.autopilot(true)`); await A.waitForTimeout(3000)
  console.log(`race ${String(k).padStart(2)}`, JSON.stringify(await snap()))
  if (k < 20) await A.evaluate(() => document.getElementById('p-restart').click())
}
await Promise.all([ba.close(), bb.close()])
