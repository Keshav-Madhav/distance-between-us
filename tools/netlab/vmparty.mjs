// Two real machines: A = Chrome on this Mac (headless), B = Edge on the Windows VM driven over CDP (SSH tunnel to its
// --remote-debugging-port on 127.0.0.1:9223). Real discovery (public brokers/relays), real WebRTC across the VM's NAT.
//   node tools/netlab/vmparty.mjs [base=https://192.168.1.10:4418] [course=sprint]   (FINISH=1: race to the end)
import { chromium } from 'playwright-core'
const [base = 'https://192.168.1.10:4418', course = 'sprint'] = process.argv.slice(2)
const t0 = Date.now(), T = () => ((Date.now() - t0) / 1000).toFixed(1).padStart(5) + 's'
const OUT = '/private/tmp/claude-502/s/927248722214/scratchpad/vm'
const G = `(() => { const f = [...document.querySelectorAll('iframe')].find((x) => x.style.opacity === '1'); return (f ? f.contentWindow : window).__g })()`
const D = `(() => { const f = [...document.querySelectorAll('iframe')].find((x) => x.style.opacity === '1'); return f ? f.contentDocument : document })()`
// B: the VM's Edge.
const vb = await chromium.connectOverCDP('http://127.0.0.1:9223')
const bctx = vb.contexts()[0]
let B = bctx.pages().find((p) => p.url().includes(':4418')) ?? await bctx.newPage()
B.on('pageerror', (e) => console.log('VM PAGEERROR', String(e).slice(0, 200)))
await B.setViewportSize({ width: 1280, height: 720 })
await B.goto(`${base}/?course=${course}&q=low`)
await B.evaluate(() => { localStorage.setItem('dbu-tips', JSON.stringify({ off: true })); localStorage.setItem('dbu-name', 'VMGUEST') })
await B.reload()
// A: Chrome here.
const ba = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-gl=angle', '--ignore-gpu-blocklist'] })
const actx = await ba.newContext({ viewport: { width: 1280, height: 720 }, ignoreHTTPSErrors: true })
await actx.addInitScript(() => { localStorage.setItem('dbu-tips', JSON.stringify({ off: true })); localStorage.setItem('dbu-name', 'MACHOST') })
const A = await actx.newPage(); A.on('pageerror', (e) => console.log('MAC PAGEERROR', String(e).slice(0, 200)))
await A.goto(`${base}/?course=${course}&q=low`)
await Promise.all([A.waitForFunction('window.__g && window.__g.ready', null, { timeout: 240000 }), B.waitForFunction('window.__g && window.__g.ready', null, { timeout: 300000 })])
console.log(T(), 'both menus up · VM UA:', (await B.evaluate('navigator.userAgent')).match(/Edg\/[\d.]+/)?.[0], '· VM GL:', await B.evaluate(`(() => { const gl = document.createElement('canvas').getContext('webgl2'); const d = gl && gl.getExtension('WEBGL_debug_renderer_info'); return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : '?' })()`))
await Promise.all([A, B].map((p) => p.waitForFunction('window.__dbuParty && window.__dbuParty.finder && window.__dbuParty.finder.up() > 0', null, { timeout: 60000 })))
console.log(T(), 'links up · Mac', await A.evaluate('window.__dbuParty.finder.up()'), '· VM', await B.evaluate('window.__dbuParty.finder.up()'))
await A.click('#pt-btn'); await A.waitForTimeout(300); await A.click('#pt-drawer [data-h]')
console.log(T(), 'Mac hosting')
await B.waitForSelector('#pt-card.on', { timeout: 60000 })
console.log(T(), 'VM card:', (await B.textContent('#pt-card')).replace(/\s+/g, ' ').slice(0, 80))
await B.screenshot({ path: `${OUT}/vm-01-card.png` })
await B.click('#pt-card [data-j]')
await A.waitForFunction('window.__dbuParty.lobby && window.__dbuParty.lobby.members.length === 2', null, { timeout: 60000 })
console.log(T(), 'VM joined · Mac grid:', (await A.textContent('#pt-grid-box .pt-grid')).replace(/\s+/g, ' ').slice(0, 100))
const link = await A.evaluate(async () => { const P = window.__dbuParty; const peer = [...P.peers.values()][0]; if (!peer) return '?'; const st = await peer.pc.getStats(); let pair = null, cands = {}; st.forEach((s) => { if (s.type === 'candidate-pair' && s.state === 'succeeded' && s.nominated) pair = s; if (s.type === 'local-candidate' || s.type === 'remote-candidate') cands[s.id] = s }); return pair ? `${cands[pair.localCandidateId]?.candidateType} ${cands[pair.localCandidateId]?.address ?? ''} ↔ ${cands[pair.remoteCandidateId]?.candidateType} ${cands[pair.remoteCandidateId]?.address ?? ''} · rtt ${((pair.currentRoundTripTime ?? 0) * 1000).toFixed(1)} ms` : 'no pair' })
console.log(T(), 'WebRTC link (Mac side):', link)
await B.waitForTimeout(1500); await B.screenshot({ path: `${OUT}/vm-02-lobby.png` })
await A.click('#start')
await Promise.all([A, B].map((p) => p.waitForFunction(`(() => { const g = ${G}; return g && (typeof g.mode === 'function' ? g.mode() : g.mode) === 'race' && g.raceObj().state === 'racing' })()`, null, { timeout: 120000 })))
const go = await Promise.all([A, B].map((p) => p.evaluate(`(() => { const g = ${G}; return { clock: g.raceObj().clock, now: g.party().now() } })()`)))
console.log(T(), 'racing · GO skew:', ((go[0].clock - go[0].now / 1000) - (go[1].clock - go[1].now / 1000)).toFixed(3), 's')
await Promise.all([A, B].map((p) => p.evaluate(`${G}.autopilot(true)`)))
for (let k = 0; k < 4; k++) {
  await A.waitForTimeout(4000)
  const s = await Promise.all([A, B].map((p) => p.evaluate(`(() => { const g = ${G}, R = g.raceObj(), me = R.racers[0], o = R.racers.find((r) => r.pilot); return { t: R.clock, lag: (g.party().now() - g.netObj().goAt) / 1000 - R.clock, me: [me.p.pos.x, me.p.pos.z, me.p.speed], other: o ? [o.p.pos.x, o.p.pos.z] : null, fps: Math.round(1000 / (performance.now() - (window.__lf ?? performance.now() - 16))) } })()`)))
  const dAB = s[0].other ? Math.hypot(s[0].other[0] - s[1].me[0], s[0].other[1] - s[1].me[1]) : -1
  const dBA = s[1].other ? Math.hypot(s[1].other[0] - s[0].me[0], s[1].other[1] - s[0].me[1]) : -1
  console.log(T(), `t=${s[0].t.toFixed(1)}/${s[1].t.toFixed(1)} Mach ${(s[0].me[2] / 340).toFixed(1)}/${(s[1].me[2] / 340).toFixed(1)} · Mac sees VM off ${dAB.toFixed(0)} m, VM sees Mac off ${dBA.toFixed(0)} m · clock behind ${s[0].lag.toFixed(2)}/${s[1].lag.toFixed(2)} s`)
}
const vmfps = await B.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); const f = () => { n++; if (performance.now() - t < 2000) requestAnimationFrame(f); else r((n / ((performance.now() - t) / 1000)).toFixed(1)) }; requestAnimationFrame(f) }))
console.log(T(), 'VM frames/s in the race:', vmfps)
await B.screenshot({ path: `${OUT}/vm-03-race.png` }); await A.screenshot({ path: `${OUT}/mac-03-race.png` })
await B.keyboard.press('1'); await A.waitForTimeout(1200)
console.log(T(), 'Mac feed after VM pressed 1:', (await A.textContent('#pops')).replace(/\s+/g, ' ').slice(0, 60))
if (process.env.FINISH) {
  await Promise.all([A, B].map((p) => p.waitForFunction(`${G}.raceObj().racers[0].finished`, null, { timeout: 400000, polling: 1000 })))
  await A.waitForTimeout(4000)
  const res = await Promise.all([A, B].map((p) => p.evaluate(`(() => { const R = ${G}.raceObj(); return R.racers.map((r) => r.name + ' ' + (r.finished ? r.finishTime.toFixed(3) : '—') + ' P' + r.place).join(' | ') })()`)))
  console.log(T(), 'results Mac:', res[0]); console.log(T(), 'results VM :', res[1])
  await B.screenshot({ path: `${OUT}/vm-04-results.png` })
}
await A.evaluate(() => window.__dbuParty.leave()); await B.evaluate(() => window.__dbuParty.leave())
await ba.close(); await vb.close()
