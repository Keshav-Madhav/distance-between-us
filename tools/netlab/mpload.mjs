// Load test: one host (a real browser) and N bots (one page, real WebRTC links) racing in formation around it.
// Reports the host's field, link health and its frame cost (drawn, GPU-synced) with the bots vs alone.
//   N=24 node tools/netlab/mpload.mjs [port=5417] [course=sprint] [q=high]
import { chromium } from 'playwright-core'
const [port = '5417', course = 'sprint', q = 'high'] = process.argv.slice(2)
const N = +(process.env.N ?? 24)
const t0 = Date.now(), T = () => ((Date.now() - t0) / 1000).toFixed(1).padStart(5) + 's'
const G = `(() => { const f = [...document.querySelectorAll('iframe')].find((x) => x.style.opacity === '1'); return (f ? f.contentWindow : window).__g })()`
const bh = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-gl=angle', '--ignore-gpu-blocklist'] })
const ctx = await bh.newContext({ viewport: { width: 1280, height: 720 } })
await ctx.addInitScript(() => { localStorage.setItem('dbu-tips', JSON.stringify({ off: true })); localStorage.setItem('dbu-name', 'HOST') })
const H = await ctx.newPage(); H.on('pageerror', (e) => console.log('HOST PAGEERROR', String(e).slice(0, 200)))
await H.goto(`http://localhost:${port}/?course=${course}&q=${q}&fixed=1&relay=dev${process.env.PROF ? '&prof' : ''}`)
await H.waitForFunction('window.__g && window.__g.ready', null, { timeout: 300000 })
await H.waitForFunction('window.__dbuParty && window.__dbuParty.finder && window.__dbuParty.finder.up() > 0', null, { timeout: 30000 })
await H.evaluate(() => document.getElementById('pt-btn').click()); await H.waitForTimeout(300); await H.evaluate(() => document.querySelector('#pt-drawer [data-h]').click())
await H.waitForTimeout(500)
await H.evaluate(() => { const P = window.__dbuParty; P.set({ rules: { ...P.lobby.rules, max: 64, ai: 0 } }) })
const bb = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] })
const B = await (await bb.newContext()).newPage(); B.on('pageerror', (e) => console.log('BOTS PAGEERROR', String(e).slice(0, 200)))
await B.goto(`http://localhost:${port}/tools/netlab/bots.html?relay=dev&n=${N}`)
await H.waitForFunction(`window.__dbuParty.lobby.members.length === ${N + 1}`, null, { timeout: 120000, polling: 500 })
console.log(T(), `${N} bots in; host peers ${await H.evaluate('window.__dbuParty.peerCount()')}`)
const cost = () => H.evaluate(`(() => { const g = ${G}, gl = g.renderer.getContext(), px = new Uint8Array(4); for (let i = 0; i < 4; i++) g.drawFrame(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const runs = []; for (let k = 0; k < 4; k++) { const t = performance.now(); for (let i = 0; i < 8; i++) g.drawFrame(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); runs.push((performance.now() - t) / 8) } runs.sort((a, b) => a - b); return { ms: +runs[1].toFixed(2), tris: g.renderer.info.render.triangles, calls: g.renderer.info.render.calls } })()`)
await H.evaluate(() => document.getElementById('start').click())
await H.waitForFunction(`(() => { const g = ${G}; return g.mode === 'race' && g.raceObj().state === 'racing' })()`, null, { timeout: 90000 })
await H.evaluate(`${G}.autopilot(true)`)
// (PROF=1 THROTTLE=4: the host's own JS a frame, sections, its CPU slowed — a modest laptop hosting the crowd.)
if (process.env.PROF) {
  if (process.env.THROTTLE) { const cdp = await H.context().newCDPSession(H); await cdp.send('Emulation.setCPUThrottlingRate', { rate: +process.env.THROTTLE }) }
  await H.waitForTimeout(2000); await H.evaluate(`${G}.profReset()`); await H.waitForTimeout(6000)
  console.log(T(), 'host frame JS:\n' + (await H.evaluate(`${G}.prof()`)).split('\n').slice(0, 13).join('\n'))
  // (CPUPROF=1: a 5 s CPU profile of the host — the functions with the most self time.)
  if (process.env.CPUPROF) {
    const cdp = await H.context().newCDPSession(H)
    await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start')
    await H.waitForTimeout(5000)
    const { profile } = await cdp.send('Profiler.stop')
    const self = new Map(), byId = new Map(profile.nodes.map((n) => [n.id, n]))
    const dts = profile.timeDeltas; let total = 0
    profile.samples.forEach((id, i) => { const n = byId.get(id), f = n.callFrame; const k = `${f.functionName || '(anon)'} ${f.url.split('/').pop().split('?')[0]}:${f.lineNumber + 1}`; const d = (dts[i] ?? 0) / 1000; self.set(k, (self.get(k) ?? 0) + d); total += d })
    const top = [...self].filter(([k]) => !/^\(idle\)|^\(program\)|^\(garbage/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 28)
    console.log(T(), `CPU profile, ${total.toFixed(0)} ms sampled; idle ${(self.get('(idle) :0') ?? 0).toFixed(0)}, program ${(self.get('(program) :0') ?? 0).toFixed(0)}, GC ${(self.get('(garbage collector) :0') ?? 0).toFixed(0)}`)
    for (const [k, v] of top) console.log(`  ${v.toFixed(1).padStart(7)} ms  ${k}`)
  }
}
console.log(T(), 'racing; host field', await H.evaluate(`${G}.raceObj().racers.length`), 'racers (', await H.evaluate(`${G}.raceObj().racers.filter((r) => r.net).length`), 'puppets )')
for (let k = 0; k < 3; k++) {
  await H.waitForTimeout(4000)
  const fresh = await H.evaluate(`${G}.raceObj().racers.filter((r) => r.net && !r.net.stale()).length`)
  const near = await H.evaluate(`(() => { const R = ${G}.raceObj(), me = R.racers[0].p.pos; return R.racers.filter((r) => r.net && r.p.pos.distanceTo(me) < 400).length })()`)
  console.log(T(), `t=${(await H.evaluate(`${G}.raceObj().clock`)).toFixed(1)}  puppets live ${fresh}/${N}, within 400 m ${near}; frame`, JSON.stringify(await cost()))
}
await H.screenshot({ path: '/private/tmp/claude-502/s/927248722214/scratchpad/mp/load-host.png' })
// The same frame with the puppets hidden: what they cost.
const solo = await H.evaluate(`(() => { const g = ${G}; const hid = g.raceObj().racers.filter((r) => r.net); window.__hid = hid; return hid.length })()`)
console.log(T(), 'hiding', solo, 'puppets for comparison')
await Promise.all([bh.close(), bb.close()])
