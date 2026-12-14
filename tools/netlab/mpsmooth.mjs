// Puppet smoothness and accuracy: two browsers race on autopilot (optionally through ?netsim=latency,jitter,loss on
// both), every sim step each logs its own place and the other's puppet. Reports, for each side's view of the other:
//   error  — the puppet vs where the other really was at that race time (median / p95 / max, m)
//   snaps  — steps where the puppet's acceleration exceeds anything a craft does (> 1,500 m/s²), and its p99 accel
//   NETSIM=60,30,2 node tools/netlab/mpsmooth.mjs [port=5417] [course=circuit] [secs=20]
import { chromium } from 'playwright-core'
const [port = '5417', course = 'circuit', secs = '20'] = process.argv.slice(2)
const NS = process.env.NETSIM ? `&netsim=${process.env.NETSIM}` : ''
const t0 = Date.now(), T = () => ((Date.now() - t0) / 1000).toFixed(1).padStart(5) + 's'
const launch = () => chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-gl=angle', '--ignore-gpu-blocklist'] })
const [ba, bb] = await Promise.all([launch(), launch()])
const mk = async (b, name) => { const ctx = await b.newContext({ viewport: { width: 960, height: 540 } }); await ctx.addInitScript((n) => { localStorage.setItem('dbu-tips', JSON.stringify({ off: true })); localStorage.setItem('dbu-name', n) }, name); const p = await ctx.newPage(); p.on('pageerror', (e) => console.log(name, 'PAGEERROR', String(e).slice(0, 200))); return p }
const A = await mk(ba, 'HOSTY'), B = await mk(bb, 'GUESTY')
const G = `(() => { const f = [...document.querySelectorAll('iframe')].find((x) => x.style.opacity === '1'); return (f ? f.contentWindow : window).__g })()`
if (process.env.NETW) await Promise.all([A, B].map((p) => p.addInitScript((w) => { globalThis.__netW = w }, +process.env.NETW)))
await Promise.all([A, B].map((p) => p.goto(`http://localhost:${port}/?course=${course}&q=low&relay=dev${NS}`)))
await Promise.all([A, B].map((p) => p.waitForFunction('window.__g && window.__g.ready && window.__dbuParty && window.__dbuParty.finder && window.__dbuParty.finder.up() > 0', null, { timeout: 240000 })))
await A.click('#pt-btn'); await A.waitForTimeout(300); await A.click('#pt-drawer [data-h]')
await B.waitForSelector('#pt-card.on', { timeout: 30000 }); await B.click('#pt-card [data-j]')
await A.waitForFunction('window.__dbuParty.lobby && window.__dbuParty.lobby.members.length === 2', null, { timeout: 30000 })
await A.waitForTimeout(600); await A.click('#start')
await Promise.all([A, B].map((p) => p.waitForFunction(`(() => { const g = ${G}; return g && g.raceObj().state === 'racing' })()`, null, { timeout: 60000 })))
// Log every sim step: [clock, me.x, me.z, other.x, other.z].
await Promise.all([A, B].map((p) => p.evaluate(`(() => { const g = ${G}, R = g.raceObj(); g.autopilot(true); window.__log = []; const st = R.step.bind(R); R.step = (...a) => { const r = st(...a); const me = R.racers[0].p.pos, o = R.racers.find((x) => x.pilot); if (o) window.__log.push([R.clock, me.x, me.z, o.p.pos.x, o.p.pos.z]); return r } })()`)))
await A.waitForTimeout(+secs * 1000)
const [la, lb] = await Promise.all([A, B].map((p) => p.evaluate('window.__log')))
await Promise.all([ba.close(), bb.close()])
const dt = 1 / 60
const truthAt = (log, t) => { // where this side really was at race time t (interpolated)
  let lo = 0, hi = log.length - 1
  if (t <= log[0][0] || t >= log[hi][0]) return null
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (log[m][0] <= t) lo = m; else hi = m }
  const a = log[lo], b = log[hi], k = (t - a[0]) / (b[0] - a[0] || 1)
  return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
}
const q = (arr, p) => { const s = [...arr].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? 0 }
const view = (viewer, other, name) => {
  const err = [], acc = []
  const skip = 120 // (the first 2 s: the grid and the launch)
  for (let i = skip; i < viewer.length; i++) { const tr = truthAt(other, viewer[i][0]); if (tr) err.push(Math.hypot(viewer[i][3] - tr[0], viewer[i][4] - tr[1])) }
  for (let i = skip + 1; i < viewer.length - 1; i++) {
    const h0 = viewer[i][0] - viewer[i - 1][0], h1 = viewer[i + 1][0] - viewer[i][0]
    if (Math.abs(h0 - dt) > 0.002 || Math.abs(h1 - dt) > 0.002) continue // (only even steps)
    const ax = (viewer[i + 1][3] - 2 * viewer[i][3] + viewer[i - 1][3]) / (dt * dt), az = (viewer[i + 1][4] - 2 * viewer[i][4] + viewer[i - 1][4]) / (dt * dt)
    acc.push(Math.hypot(ax, az))
  }
  const real = []
  for (let i = skip + 1; i < other.length - 1; i++) { const ax = (other[i + 1][1] - 2 * other[i][1] + other[i - 1][1]) / (dt * dt), az = (other[i + 1][2] - 2 * other[i][2] + other[i - 1][2]) / (dt * dt); real.push(Math.hypot(ax, az)) }
  const snaps = acc.filter((a) => a > 1500).length, realSnaps = real.filter((a) => a > 1500).length
  console.log(`${name}: error median ${q(err, 0.5).toFixed(1)} · p95 ${q(err, 0.95).toFixed(1)} · max ${q(err, 1).toFixed(0)} m | puppet accel p99 ${q(acc, 0.99).toFixed(0)} m/s² (the real craft's ${q(real, 0.99).toFixed(0)}) · snaps ${snaps} (the real craft ${realSnaps}) of ${acc.length}`)
}
console.log(T(), `${course}${NS ? ' netsim ' + process.env.NETSIM : ''}: ${la.length} / ${lb.length} steps logged`)
view(lb, la, 'guest sees host')
view(la, lb, 'host sees guest')
