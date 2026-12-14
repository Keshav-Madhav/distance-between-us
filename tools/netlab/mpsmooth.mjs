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
const HUNT = process.env.MODE === 'hunt'
if (HUNT) { await A.evaluate(() => document.querySelector('.tabs button[data-mode=hunt]').click()); await A.waitForTimeout(1200) }
await A.waitForTimeout(600); await A.click('#start')
if (HUNT) { await Promise.all(pages.map((p) => p.waitForFunction(`${G}.mode === 'hunt' && !!${G}.netObj()`, null, { timeout: 60000 }))); await A.waitForTimeout(4000) }
else await Promise.all(pages.map((p) => p.waitForFunction(`(() => { const g = ${G}; return g && g.raceObj().state === 'racing' })()`, null, { timeout: 60000 })))
// (HUNT: each pilot flies a scripted pattern of turns, rolls, climbs and boosts — different on each machine.)
let flying = HUNT
const fly = async (p, seed) => { const keys = ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyQ', 'KeyE', 'ShiftLeft']; let k = seed
  while (flying) { const a = keys[k % keys.length], b = keys[(k * 3 + 1) % keys.length]; await p.keyboard.down(a); if (k % 2) await p.keyboard.down(b); await p.waitForTimeout(700 + (k * 337) % 900); await p.keyboard.up(a); await p.keyboard.up(b); await p.waitForTimeout(200 + (k * 191) % 400); k++ } }
const flights = HUNT ? pages.map((p, i) => fly(p, i * 5 + 1)) : []
// Log every sim step: [clock, me.x, me.z, then each friend's puppet x, z by name order].
await Promise.all(pages.map((p) => p.evaluate(`(() => { const g = ${G}, R = g.raceObj(); if (!${HUNT}) g.autopilot(true); window.__log = []; window.__names = R.racers.filter((x) => x.pilot).map((x) => x.name).sort(); g.setStepHook(() => { const fq = (p, me) => { const q = me ? g.flight.quat : p.flyQ; return q ? [q.x, q.y, q.z, q.w] : [0, 0, 0, 1] }; const ws = g.worldShift || { x: 0, y: 0 }, mp = R.racers[0].p, row = [${HUNT} ? g.netStepTime() : R.clock, mp.pos.x - ws.x, mp.pos.y, mp.pos.z - ws.y, mp.heading, mp.bank]; for (const n of window.__names) { const o = R.racers.find((x) => x.name === n); row.push(o.p.pos.x - ws.x, o.p.pos.y, o.p.pos.z - ws.y, o.p.heading, o.p.bank) } row.push(...fq(mp, true)); for (const n of window.__names) row.push(...fq(R.racers.find((x) => x.name === n).p, false)); window.__log.push(row); (window.__air || (window.__air = [])).push(mp.airborne || mp.crashing || mp.dead ? 1 : 0); { const hv = (p) => p.pos.y - p.ground(p.pos.x, p.pos.z); (window.__hov || (window.__hov = [])).push([hv(mp), ...window.__names.map((n) => hv(R.racers.find((x) => x.name === n).p))]) } const st = window.__st || (window.__st = { dead: 0, shifts: 0, ws: '' }); if (mp.dead || mp.crashing) st.dead++; { const o = R.racers.find((x) => x.pilot); if (o && o.net && o.net.last) { (st.ah || (st.ah = [])).push(+((row[0] - o.net.last.t) * 1000).toFixed(0)) } const P = g.party(); st.off = [P.offset, P.offTarget, P.rtt].map((v) => +v.toFixed(1)) } const k = ws.x + ',' + ws.y; if (k !== st.ws) { st.shifts++; st.ws = k } }) })()`)))
await A.waitForTimeout(+secs * 1000)
flying = false; await Promise.all(flights)
const logs = await Promise.all(pages.map((p) => p.evaluate('({ log: window.__log, names: window.__names, st: window.__st, air: window.__air, hov: window.__hov })')))
if (process.env.DUMP) for (const [n, L] of [['host', logs[0]], ['guest', logs[1]]]) { const g = L.log; let s = ''; for (let i = 600; i < 640; i++) s += `${((g[i][0] - g[i - 1][0]) * 1000).toFixed(1)}ms:${Math.hypot(g[i][1] - g[i - 1][1], g[i][2] - g[i - 1][2], g[i][3] - g[i - 1][3]).toFixed(1)}m  `; console.log(n, 'own steps:', s); const pv = L.log; s = ''; for (let i = 600; i < 640; i++) s += `${Math.hypot(pv[i][6] - pv[i - 1][6], pv[i][7] - pv[i - 1][7], pv[i][8] - pv[i - 1][8]).toFixed(1)}  `; console.log(n, 'its puppet steps (m):', s) }
if (process.env.DUMP) for (const [n, L] of [['host', logs[0]], ['guest', logs[1]]]) { const ah = L.st.ah || []; const s = [...ah].sort((x, y) => x - y); console.log(n, 'ahead of the newest state (ms): p5', s[Math.floor(s.length * 0.05)], 'median', s[s.length >> 1], 'p95', s[Math.floor(s.length * 0.95)], '| offset, target, rtt', JSON.stringify(L.st.off), '| a run:', ah.slice(600, 630).join(' ')) }
console.log('steps dead or crashing / world shifts:', logs.map((L) => `${L.st.dead} / ${L.st.shifts}`).join(' · '))
await Promise.all([ba, bb, bc].filter(Boolean).map((b) => b.close()))
// A view: the viewer's puppet of `name`, as rows [clock, -, -, x, z], against that player's own log.
// A view as rows [clock, puppet x, y, z, heading, bank]; a log of one's own rows is [clock, x, y, z, heading, bank] too.
const col = (L, name) => { const i = L.names.indexOf(name), o = 6 + 5 * i, nq = 6 + 5 * L.names.length + 4 * (i + 1); return L.log.map((r) => [r[0], r[o], r[o + 1], r[o + 2], r[o + 3], r[o + 4], ...(HUNT ? r.slice(nq, nq + 4) : [])]) }
const own = (L) => { const nq = 6 + 5 * L.names.length; return L.log.map((r) => [...r.slice(0, 6), ...(HUNT ? r.slice(nq, nq + 4) : [])]) }
const la = logs[0].log, lb = logs[1].log
const dt = 1 / 60
const truthAt = (log, t) => { // where this side really was at race time t (interpolated)
  let lo = 0, hi = log.length - 1
  if (t <= log[0][0] || t >= log[hi][0]) return null
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (log[m][0] <= t) lo = m; else hi = m }
  const a = log[lo], b = log[hi], k = (t - a[0]) / (b[0] - a[0] || 1)
  const wr = (x) => Math.atan2(Math.sin(x), Math.cos(x))
  return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k, a[4] + wr(b[4] - a[4]) * k, a[5] + (b[5] - a[5]) * k]
}
const truthAtQ = (log, t) => { let lo = 0, hi = log.length - 1; if (t <= log[0][0] || t >= log[hi][0]) return null; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (log[m][0] <= t) lo = m; else hi = m } return log[lo].slice(6, 10) }
const q = (arr, p) => { const s = [...arr].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? 0 }
const view = (viewer, other, name, air) => {
  // viewer: [clock, puppet x, y, z, heading, bank] a step; other: the same player's own [clock, x, y, z, heading, bank].
  const skip = 120 // (the first 2 s: the grid and the launch)
  const err = [], verr = [], verrA = [], herr = [], berr = [], acc = [], real = [], jerk = [], rjerk = []
  const wr = (x) => Math.atan2(Math.sin(x), Math.cos(x))
  for (let i = skip; i < viewer.length; i++) {
    const tr = truthAt(other, viewer[i][0]); if (!tr) continue
    err.push(Math.hypot(viewer[i][1] - tr[0], viewer[i][2] - tr[1], viewer[i][3] - tr[2]))
    { const k = other.findIndex((o) => o[0] >= viewer[i][0]); if (air && k >= 0 && air[k]) verrA.push(Math.abs(viewer[i][2] - tr[1])); else verr.push(Math.abs(viewer[i][2] - tr[1])) }
    herr.push(Math.abs(wr(viewer[i][4] - tr[3])) * 57.3); berr.push(Math.abs(wr(viewer[i][5] - tr[4])) * 57.3)
  }
  const a3 = (L, i) => Math.hypot(...[1, 2, 3].map((c) => (L[i + 1][c] - 2 * L[i][c] + L[i - 1][c]) / (dt * dt)))
  const even = (L, i) => Math.abs(L[i][0] - L[i - 1][0] - dt) < 0.004 && Math.abs(L[i + 1][0] - L[i][0] - dt) < 0.004
  // (The bank, step to step: a 30 Hz staircase shows as a big second difference every other step.)
  for (let i = skip + 1; i < viewer.length - 1; i++) { if (!even(viewer, i)) continue; acc.push(a3(viewer, i)); jerk.push(Math.abs(wr(viewer[i + 1][5] - viewer[i][5]) - wr(viewer[i][5] - viewer[i - 1][5])) * 57.3) }
  for (let i = skip + 1; i < other.length - 1; i++) { if (!even(other, i)) continue; real.push(a3(other, i)); rjerk.push(Math.abs(wr(other[i + 1][5] - other[i][5]) - wr(other[i][5] - other[i - 1][5])) * 57.3) }
  if (viewer[0].length > 6) { // (HUNT: the attitude, puppet vs real, as the angle between the two quaternions)
    const qe = []
    for (let i = skip; i < viewer.length; i++) { const tr = truthAtQ(other, viewer[i][0]); if (!tr) continue; const v = viewer[i]; const d = Math.abs(v[6] * tr[0] + v[7] * tr[1] + v[8] * tr[2] + v[9] * tr[3]); qe.push(2 * Math.acos(Math.min(1, d)) * 57.3) }
    console.log(`    attitude off median ${q(qe, 0.5).toFixed(1)}° p95 ${q(qe, 0.95).toFixed(1)}°`)
  }
  const snaps = acc.filter((a) => a > 1500).length, realSnaps = real.filter((a) => a > 1500).length
  console.log(`${name}: error median ${q(err, 0.5).toFixed(1)} · p95 ${q(err, 0.95).toFixed(1)} · max ${q(err, 1).toFixed(0)} m (height off, grounded: median ${q(verr, 0.5).toFixed(1)} p95 ${q(verr, 0.95).toFixed(1)}; in the air/crashing ${verrA.length} steps p95 ${q(verrA, 0.95).toFixed(1)}) | puppet accel p99 ${q(acc, 0.99).toFixed(0)} m/s² (the real craft's ${q(real, 0.99).toFixed(0)}) · snaps ${snaps} (the real craft ${realSnaps}) of ${acc.length}`)
  console.log(`    heading off median ${q(herr, 0.5).toFixed(1)}° p95 ${q(herr, 0.95).toFixed(1)}° · bank off median ${q(berr, 0.5).toFixed(1)}° p95 ${q(berr, 0.95).toFixed(1)}° · bank step-jerk p99 ${q(jerk, 0.99).toFixed(2)}° (real ${q(rjerk, 0.99).toFixed(2)}°)`)
}
console.log(T(), `${course}${NS ? ' netsim ' + process.env.NETSIM : ''}: ${la.length} / ${lb.length} steps logged`)
view(col(logs[1], 'HOSTY'), own(logs[0]), 'guest sees host', logs[0].air)
view(col(logs[0], 'GUESTY'), own(logs[1]), 'host sees guest', logs[1].air)
// Height over the ground under it, puppet vs the real craft (grounded steps): what the eye sees as sinking or floating.
for (const [vi, oi, nm, name] of [[1, 0, 'HOSTY', 'guest sees host'], [0, 1, 'GUESTY', 'host sees guest']]) {
  const V = logs[vi], O = logs[oi], j = 1 + V.names.indexOf(nm), e = []
  for (let i = 120; i < V.log.length; i++) { const k = O.log.findIndex((o) => o[0] >= V.log[i][0]); if (k < 0 || O.air[k]) continue; e.push(Math.abs(V.hov[i][j] - O.hov[k][0])) }
  console.log(`  ${name}: hover height off, grounded: median ${q(e, 0.5).toFixed(2)} p95 ${q(e, 0.95).toFixed(2)} max ${q(e, 1).toFixed(1)} m`)
}
if (C) view(col(logs[1], 'GUESTC'), own(logs[2]), 'guest sees guest (relayed)')
