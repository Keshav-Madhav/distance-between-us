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
const THREE_P = !!process.env.N3
const [ba, bb, bc] = await Promise.all([launch(), launch(), THREE_P ? launch() : null])
const mk = async (b, name) => { const ctx = await b.newContext({ viewport: { width: 960, height: 540 } }); await ctx.addInitScript((n) => { localStorage.setItem('dbu-tips', JSON.stringify({ off: true })); localStorage.setItem('dbu-name', n) }, name); const p = await ctx.newPage(); p.on('pageerror', (e) => console.log(name, 'PAGEERROR', String(e).slice(0, 200))); return p }
const A = await mk(ba, 'HOSTY'), B = await mk(bb, 'GUESTY'), C = THREE_P ? await mk(bc, 'GUESTC') : null
const pages = C ? [A, B, C] : [A, B]
const G = `(() => { const f = [...document.querySelectorAll('iframe')].find((x) => x.style.opacity === '1'); return (f ? f.contentWindow : window).__g })()`
if (process.env.NETW) await Promise.all(pages.map((p) => p.addInitScript((w) => { globalThis.__netW = w }, +process.env.NETW)))
await Promise.all(pages.map((p) => p.goto(`http://localhost:${port}/?course=${course}&q=low&relay=dev${NS}`)))
await Promise.all(pages.map((p) => p.waitForFunction('window.__g && window.__g.ready && window.__dbuParty && window.__dbuParty.finder && window.__dbuParty.finder.up() > 0', null, { timeout: 240000 })))
if (process.env.THROTTLE_B) { const cdp = await B.context().newCDPSession(B); await cdp.send('Emulation.setCPUThrottlingRate', { rate: +process.env.THROTTLE_B }) }
await A.click('#pt-btn'); await A.waitForTimeout(300); await A.click('#pt-drawer [data-h]')
for (const G2 of pages.slice(1)) { await G2.waitForSelector('#pt-card.on', { timeout: 30000 }); await G2.click('#pt-card [data-j]') }
await A.waitForFunction(`window.__dbuParty.lobby && window.__dbuParty.lobby.members.length === ${pages.length}`, null, { timeout: 30000 })
await A.waitForTimeout(600); await A.click('#start')
await Promise.all(pages.map((p) => p.waitForFunction(`(() => { const g = ${G}; return g && g.raceObj().state === 'racing' })()`, null, { timeout: 60000 })))
// Log every sim step: [clock, me.x, me.z, then each friend's puppet x, z by name order].
await Promise.all(pages.map((p) => p.evaluate(`(() => { const g = ${G}, R = g.raceObj(); g.autopilot(true); window.__log = []; window.__names = R.racers.filter((x) => x.pilot).map((x) => x.name).sort(); const st = R.step.bind(R); R.step = (...a) => { const r = st(...a); const mp = R.racers[0].p, row = [R.clock, mp.pos.x, mp.pos.z, mp.heading, mp.bank]; for (const n of window.__names) { const o = R.racers.find((x) => x.name === n); row.push(o.p.pos.x, o.p.pos.z, o.p.heading, o.p.bank) } window.__log.push(row); return r } })()`)))
await A.waitForTimeout(+secs * 1000)
const logs = await Promise.all(pages.map((p) => p.evaluate('({ log: window.__log, names: window.__names })')))
await Promise.all([ba, bb, bc].filter(Boolean).map((b) => b.close()))
// A view: the viewer's puppet of `name`, as rows [clock, -, -, x, z], against that player's own log.
const col = (L, name) => { const i = L.names.indexOf(name); return L.log.map((r) => [r[0], r[1], r[2], r[5 + 4 * i], r[6 + 4 * i], r[7 + 4 * i], r[8 + 4 * i]]) }
const la = logs[0].log, lb = logs[1].log
const dt = 1 / 60
const truthAt = (log, t) => { // where this side really was at race time t (interpolated)
  let lo = 0, hi = log.length - 1
  if (t <= log[0][0] || t >= log[hi][0]) return null
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (log[m][0] <= t) lo = m; else hi = m }
  const a = log[lo], b = log[hi], k = (t - a[0]) / (b[0] - a[0] || 1)
  const wr = (x) => Math.atan2(Math.sin(x), Math.cos(x))
  return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + wr(b[3] - a[3]) * k, a[4] + (b[4] - a[4]) * k]
}
const q = (arr, p) => { const s = [...arr].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? 0 }
const view = (viewer, other, name) => {
  const err = [], acc = []
  const skip = 120 // (the first 2 s: the grid and the launch)
  const herr = [], berr = [], hjerk = []
  for (let i = skip; i < viewer.length; i++) { const tr = truthAt(other, viewer[i][0]); if (tr) { err.push(Math.hypot(viewer[i][3] - tr[0], viewer[i][4] - tr[1])); herr.push(Math.abs(Math.atan2(Math.sin(viewer[i][5] - tr[2]), Math.cos(viewer[i][5] - tr[2]))) * 57.3); berr.push(Math.abs(viewer[i][6] - tr[3]) * 57.3) } }
  // (The puppet's bank, step to step: a 30 Hz staircase shows as a big second difference every other step.)
  for (let i = skip + 1; i < viewer.length - 1; i++) hjerk.push(Math.abs(viewer[i + 1][6] - 2 * viewer[i][6] + viewer[i - 1][6]) * 57.3)
  for (let i = skip + 1; i < viewer.length - 1; i++) {
    const h0 = viewer[i][0] - viewer[i - 1][0], h1 = viewer[i + 1][0] - viewer[i][0]
    if (Math.abs(h0 - dt) > 0.002 || Math.abs(h1 - dt) > 0.002) continue // (only even steps)
    const ax = (viewer[i + 1][3] - 2 * viewer[i][3] + viewer[i - 1][3]) / (dt * dt), az = (viewer[i + 1][4] - 2 * viewer[i][4] + viewer[i - 1][4]) / (dt * dt)
    acc.push(Math.hypot(ax, az))
  }
  const real = [], rjerk = []
  for (let i = skip + 1; i < other.length - 1; i++) rjerk.push(Math.abs(other[i + 1][4] - 2 * other[i][4] + other[i - 1][4]) * 57.3)
  for (let i = skip + 1; i < other.length - 1; i++) { const ax = (other[i + 1][1] - 2 * other[i][1] + other[i - 1][1]) / (dt * dt), az = (other[i + 1][2] - 2 * other[i][2] + other[i - 1][2]) / (dt * dt); real.push(Math.hypot(ax, az)) }
  const snaps = acc.filter((a) => a > 1500).length, realSnaps = real.filter((a) => a > 1500).length
  console.log(`${name}: error median ${q(err, 0.5).toFixed(1)} · p95 ${q(err, 0.95).toFixed(1)} · max ${q(err, 1).toFixed(0)} m | puppet accel p99 ${q(acc, 0.99).toFixed(0)} m/s² (the real craft's ${q(real, 0.99).toFixed(0)}) · snaps ${snaps} (the real craft ${realSnaps}) of ${acc.length}\n    heading off median ${q(herr, 0.5).toFixed(1)}° p95 ${q(herr, 0.95).toFixed(1)}° · bank off median ${q(berr, 0.5).toFixed(1)}° p95 ${q(berr, 0.95).toFixed(1)}° · bank step-jerk p99 ${q(hjerk, 0.99).toFixed(2)}° (real ${q(rjerk, 0.99).toFixed(2)}°)`)
}
console.log(T(), `${course}${NS ? ' netsim ' + process.env.NETSIM : ''}: ${la.length} / ${lb.length} steps logged`)
view(col(logs[1], 'HOSTY'), la, 'guest sees host')
view(col(logs[0], 'GUESTY'), lb, 'host sees guest')
if (C) view(col(logs[1], 'GUESTC'), logs[2].log, 'guest sees guest (relayed)')
