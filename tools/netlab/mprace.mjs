// Two browsers (own profiles, same machine = same network): A hosts from the menu, B joins from the pop-up card,
// A starts; both race on autopilot. Checks the field lines up, GO is together, and each sees the other where it is.
//   node tools/netlab/mprace.mjs [port=5417] [course=sprint]
import { chromium, webkit } from 'playwright-core'
import fs from 'node:fs'
const [port = '5417', course = 'sprint'] = process.argv.slice(2)
// (The dev server's own relay by default — REAL=1 for the public brokers and relays.)
const RELAY = process.env.REAL ? '' : '&relay=dev'
const t0 = Date.now(), T = () => ((Date.now() - t0) / 1000).toFixed(1).padStart(5) + 's'
const launch = () => chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-gl=angle', '--ignore-gpu-blocklist'] })
// (GUEST=webkit: the guest in WebKit — Safari's engine — muted by an init script; WebKit has no mute flag.)
const WK = process.env.GUEST === 'webkit'
const [ba, bb] = await Promise.all([launch(), WK ? webkit.launch({ headless: true }) : launch()])
const mk = async (b, name) => {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, ignoreHTTPSErrors: true })
  await ctx.addInitScript((n) => { localStorage.setItem('dbu-tips', JSON.stringify({ off: true })); localStorage.setItem('dbu-name', n) }, name)
  if (b === bb && WK) await ctx.addInitScript({ content: fs.readFileSync('/private/tmp/claude-502/s/927248722214/scratchpad/perf/mute.js', 'utf8') })
  const p = await ctx.newPage()
  p.on('pageerror', (e) => console.log(name, 'PAGEERROR', String(e).slice(0, 200)))
  return p
}
const A = await mk(ba, 'HOSTY'), B = await mk(bb, 'GUESTY')
// The active world's game (the top window, or a world frame after a swap).
const G = (p) => `(() => { const f = [...document.querySelectorAll('iframe')].find((x) => x.style.opacity === '1'); return (f ? f.contentWindow : window).__g })()`
// (BASE=https://192.168.31.40:4418 — the HTTPS LAN copy, as friends open it; its certificate is self-signed.)
const BASE = process.env.BASE ?? `http://localhost:${port}`
await Promise.all([A.goto(`${BASE}/?course=${course}&q=low${RELAY}`), B.goto(`${BASE}/?course=${course}&q=low${RELAY}`)])
await Promise.all([A.waitForFunction('window.__g && window.__g.ready', null, { timeout: 240000 }), B.waitForFunction('window.__g && window.__g.ready', null, { timeout: 240000 })])
console.log(T(), 'both menus up')
// (THROTTLE_B=4: the guest's CPU 4× slower — a weak machine in the party.)
if (process.env.THROTTLE_B) { const cdp = await B.context().newCDPSession(B); await cdp.send('Emulation.setCPUThrottlingRate', { rate: +process.env.THROTTLE_B }); console.log(T(), 'B throttled ×' + process.env.THROTTLE_B) }
await A.waitForFunction('window.__dbuParty && window.__dbuParty.finder && window.__dbuParty.finder.up() > 0', null, { timeout: 30000 })
await A.click('#pt-btn'); await A.waitForTimeout(300)
await A.click('#pt-drawer [data-h]')
console.log(T(), 'A hosting')
await B.waitForSelector('#pt-card.on', { timeout: 30000 })
console.log(T(), 'B card:', (await B.textContent('#pt-card')).replace(/\s+/g, ' ').slice(0, 90))
await B.click('#pt-card [data-j]')
await A.waitForFunction('window.__dbuParty.lobby && window.__dbuParty.lobby.members.length === 2', null, { timeout: 30000 })
console.log(T(), 'joined; A grid:', (await A.textContent('#pt-grid-box .pt-grid')).replace(/\s+/g, ' ').slice(0, 120))
await A.waitForTimeout(800)
await A.click('#pt-grid-box [data-rules]'); await A.waitForTimeout(200)
await A.click('#pt-grid-box [data-k=ai][data-v="2"]'); await A.waitForTimeout(600)
console.log(T(), 'B sees rules:', (await B.textContent('#pt-grid-box .pt-sum')).replace(/\s+/g, ' '))
await A.screenshot({ path: '/private/tmp/claude-502/s/927248722214/scratchpad/mp/mp-A-lobby.png' })
await B.screenshot({ path: '/private/tmp/claude-502/s/927248722214/scratchpad/mp/mp-B-lobby.png' })
await A.click('#start')
console.log(T(), 'A START')
await Promise.all([A, B].map((p) => p.waitForFunction(`(() => { const g = ${G()}; return g && (typeof g.mode === 'function' ? g.mode() : g.mode) === 'race' && g.raceObj().state === 'racing' })()`, null, { timeout: 60000 })))
const go = await Promise.all([A, B].map((p) => p.evaluate(`(() => { const g = ${G()}; return { clock: g.raceObj().clock, now: g.party().now(), field: g.raceObj().racers.map((r) => r.name + (r.net ? '*' : '') + '@' + r.gridSlot).join(' ') } })()`)))
console.log(T(), 'racing. A', JSON.stringify(go[0])); console.log(T(), '        B', JSON.stringify(go[1]))
console.log(T(), 'GO skew (race clock vs party clock):', ((go[0].clock - go[0].now / 1000) - (go[1].clock - go[1].now / 1000)).toFixed(3), 's')
await Promise.all([A, B].map((p) => p.evaluate(`${G()}.autopilot(true)`)))
if (process.env.HOLD_A) { await A.evaluate(`${G()}.autopilot(false)`); setTimeout(() => { A.evaluate(`${G()}.autopilot(true)`).catch(() => {}) }, +process.env.HOLD_A * 1000) }
for (let k = 0; k < 3; k++) {
  await A.waitForTimeout(4000)
  const s = await Promise.all([A, B].map((p) => p.evaluate(`(() => { const g = ${G()}, R = g.raceObj(); const me = R.racers[0]; const other = R.racers.find((r) => r.pilot); return { lag: (g.party().now() - g.netObj().goAt) / 1000 - R.clock, hull: me.p.hull, t: R.clock, me: [me.p.pos.x, me.p.pos.z, me.p.speed], other: other ? [other.p.pos.x, other.p.pos.z] : null, place: me.place } })()`)))
  // Each one's view of the other vs where the other says it is (same race time, roughly).
  const dAB = s[0].other ? Math.hypot(s[0].other[0] - s[1].me[0], s[0].other[1] - s[1].me[1]) : -1
  const dBA = s[1].other ? Math.hypot(s[1].other[0] - s[0].me[0], s[1].other[1] - s[0].me[1]) : -1
  console.log(T(), `t=${s[0].t.toFixed(1)}/${s[1].t.toFixed(1)} speeds ${(s[0].me[2] / 340).toFixed(2)}/${(s[1].me[2] / 340).toFixed(2)} Mach  A's view of B off by ${dAB.toFixed(0)} m, B's view of A off by ${dBA.toFixed(0)} m  places ${s[0].place}/${s[1].place}  clock behind party ${s[0].lag.toFixed(2)}/${s[1].lag.toFixed(2)} s  hull ${s[0].hull.toFixed(0)}/${s[1].hull.toFixed(0)}`)
}
if (process.env.TAGS) for (const [n, p] of [['A', A], ['B', B]]) console.log(T(), n, 'tags:', await p.evaluate(`(() => { const f = [...document.querySelectorAll('iframe')].find((x) => x.style.opacity === '1'); const d = f ? f.contentDocument : document; const g = (f ? f.contentWindow : window).__g, R = g.raceObj(), cam = g.camera ?? null; return [...d.querySelectorAll('#tags .tag')].filter((t) => t.classList.contains('pilot') || t.dataset.n).map((t) => t.dataset.n + '[' + t.className + '] ' + t.style.display + ' op ' + t.style.opacity).join(' | ') + ' || pilots: ' + R.racers.filter((r) => r.pilot).map((r) => r.name + ' d=' + (cam ? r.p.pos.distanceTo(cam.position).toFixed(0) : '?')).join(',') })()`))
await A.screenshot({ path: '/private/tmp/claude-502/s/927248722214/scratchpad/mp/mp-A-race.png' })
await B.screenshot({ path: '/private/tmp/claude-502/s/927248722214/scratchpad/mp/mp-B-race.png' })
if (process.env.LEAVE) {
  // The host closes the tab mid-race (its links drop): the guest is told and goes back to the menu.
  await ba.close()
  await B.waitForFunction(`(() => { const g = ${G()}; return g.mode === 'title' || (typeof g.mode === 'function' && g.mode() === 'title') })()`, null, { timeout: 40000, polling: 300 })
  await B.waitForTimeout(600)
  console.log(T(), 'host gone; guest on the menu; notice:', (await B.textContent('#pt-card')).replace(/\s+/g, ' '), '| card shown:', await B.evaluate("document.getElementById('pt-card').classList.contains('on')"))
  await B.screenshot({ path: '/private/tmp/claude-502/s/927248722214/scratchpad/mp/mp-B-hostleft.png' })
  await bb.close(); process.exit(0)
}
if (process.env.FINISH) {
  if (process.env.RESETS) await Promise.all([A, B].map((p) => p.evaluate(() => { window.__msgs = []; addEventListener('message', (e) => { const ty = e.data && e.data.type; if (ty === 'dbu-swap' || ty === 'dbu-prewarm') { const f = [...document.querySelectorAll('iframe')].find((x) => x.contentWindow === e.source); window.__msgs.push(performance.now().toFixed(0) + ' ' + ty + ' ' + JSON.stringify(e.data) + ' from ' + (f ? new URL(f.src).search : 'top?')) } }) })))
  if (process.env.RESETS) await Promise.all([A, B].map((p) => p.evaluate(() => { window.__swaps = []; const o = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'dbu-course') window.__swaps.push(performance.now().toFixed(0) + ' ' + v + ': ' + new Error().stack.split('\n').slice(2, 9).map((s) => s.trim().replace(/\(?http:\/\/localhost:\d+\//, '').replace(/\?t=\d+/, '')).join(' < ')); return o.call(this, k, v) } })))
  if (process.env.RESETS) await Promise.all([A, B].map((p) => p.evaluate(`(() => { const g = ${G()}, R = g.raceObj(), o = R.reset.bind(R); window.__resets = []; R.reset = (...a) => { window.__resets.push(R.clock.toFixed(1) + ': ' + new Error().stack.split('\\n').slice(2, 9).map((s) => s.trim().replace(/\\(?http:\\/\\/localhost:\\d+\\//, '').replace(/\\?t=\\d+/, '')).join(' < ')); return o(...a) } })()`)))
  if (process.env.WATCH) {
    // B finishes first (HOLD_A): B's finish camera on A, still racing.
    await B.waitForFunction(`${G()}.raceObj().racers[0].finished`, null, { timeout: 180000, polling: 500 })
    await B.waitForTimeout(3500)
    console.log(T(), 'B watch line:', await B.evaluate("(document.getElementById('watch') || {}).textContent || '(none)'"))
    await B.screenshot({ path: '/private/tmp/claude-502/s/927248722214/scratchpad/mp/mp-B-watch.png' })
  }
  await Promise.all([A, B].map((p) => p.waitForFunction(`${G()}.raceObj().racers[0].finished`, null, { timeout: 180000, polling: 500 })))
  await A.waitForTimeout(4500)
  const res = await Promise.all([A, B].map((p) => p.evaluate(`(() => { const R = ${G()}.raceObj(); return R.racers.map((r) => r.name + ' ' + (r.finished ? r.finishTime.toFixed(3) : '—') + ' P' + r.place).join(' | ') })()`)))
  console.log(T(), 'results A:', res[0]); console.log(T(), 'results B:', res[1])
  if (process.env.RESETS) for (const [n, p] of [['A', A], ['B', B]]) console.log(T(), n, 'swaps:', JSON.stringify(await p.evaluate('window.__swaps')))
  if (process.env.RESETS) for (const [n, p] of [['A', A], ['B', B]]) console.log(T(), n, 'msgs:', JSON.stringify(await p.evaluate('window.__msgs')))
  if (process.env.RESETS) for (const [n, p] of [['A', A], ['B', B]]) console.log(T(), n, 'frames:', await p.evaluate(() => [...document.querySelectorAll('iframe')].map((f) => new URL(f.src).search + ' op=' + f.style.opacity + ' z=' + f.style.zIndex).join(' || ') + ' | top mode: ' + (window.__g ? (typeof window.__g.mode === 'function' ? window.__g.mode() : window.__g.mode) : '?') + ' finished: ' + (window.__g ? window.__g.raceObj().racers[0].finished : '?') + ' clock ' + (window.__g ? window.__g.raceObj().clock.toFixed(1) : '?')))
  if (process.env.RESETS) for (const [n, p] of [['A', A], ['B', B]]) console.log(T(), n, 'resets:', JSON.stringify(await p.evaluate(`(() => { const f = [...document.querySelectorAll('iframe')].find((x) => x.style.opacity === '1'); return (f ? f.contentWindow : window).__resets })()`)))
  console.log(T(), 'results screen A/B:', await A.evaluate("!document.getElementById('over').classList.contains('hide')"), await B.evaluate("!document.getElementById('over').classList.contains('hide')"))
  await A.screenshot({ path: '/private/tmp/claude-502/s/927248722214/scratchpad/mp/mp-A-results.png' })
  await B.screenshot({ path: '/private/tmp/claude-502/s/927248722214/scratchpad/mp/mp-B-results.png' })
  await A.click('#b-again')
  await Promise.all([A, B].map((p) => p.waitForFunction(`(() => { const g = ${G()}, n = g.netObj(); return n && n.race === 2 && g.raceObj().state === 'racing' })()`, null, { timeout: 60000 })))
  console.log(T(), 'race 2 under way on both:', await B.evaluate(`${G()}.raceObj().racers.map((r) => r.name + '@' + r.gridSlot).join(' ')`))
  console.log(T(), 'the evening so far (guest sees):', await B.evaluate("JSON.stringify(Object.fromEntries(window.__dbuParty.lobby.members.map((m) => [m.name, window.__dbuParty.lobby.points?.[m.id] ?? 0])))"))
}
await Promise.all([ba.close(), bb.close()])
