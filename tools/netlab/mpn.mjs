// N browsers in one party (dev relay): one hosts, the rest join from the card; a race with AI fill; checks each
// machine sees every other player where that player is (guest↔guest goes through the host's relay).
//   N=3 node tools/netlab/mpn.mjs [port=5417] [course=sprint]
import { chromium } from 'playwright-core'
const [port = '5417', course = 'sprint'] = process.argv.slice(2)
const N = +(process.env.N ?? 3)
const t0 = Date.now(), T = () => ((Date.now() - t0) / 1000).toFixed(1).padStart(5) + 's'
const G = `(() => { const f = [...document.querySelectorAll('iframe')].find((x) => x.style.opacity === '1'); return (f ? f.contentWindow : window).__g })()`
const browsers = [], pages = []
for (let i = 0; i < N; i++) {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-gl=angle', '--ignore-gpu-blocklist'] })
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 0.5 })
  await ctx.addInitScript(([n, s]) => { localStorage.setItem('dbu-tips', JSON.stringify({ off: true })); localStorage.setItem('dbu-name', n); localStorage.setItem('dbu-ship', String(s)) }, [`P${i}`, i % 6])
  const p = await ctx.newPage()
  p.on('pageerror', (e) => console.log(`P${i}`, 'PAGEERROR', String(e).slice(0, 200)))
  browsers.push(b); pages.push(p)
}
await Promise.all(pages.map((p) => p.goto(`http://localhost:${port}/?course=${course}&q=low&relay=dev`)))
await Promise.all(pages.map((p) => p.waitForFunction('window.__g && window.__g.ready', null, { timeout: 300000 })))
console.log(T(), N, 'menus up')
const [H, ...guests] = pages
await H.waitForFunction('window.__dbuParty && window.__dbuParty.finder && window.__dbuParty.finder.up() > 0', null, { timeout: 30000 })
await H.click('#pt-btn'); await H.waitForTimeout(300); await H.click('#pt-drawer [data-h]')
for (const g of guests) { await g.waitForSelector('#pt-card.on', { timeout: 30000 }); await g.click('#pt-card [data-j]') }
await H.waitForFunction(`window.__dbuParty.lobby && window.__dbuParty.lobby.members.length === ${N}`, null, { timeout: 40000 })
console.log(T(), 'all joined:', (await H.textContent('#pt-grid-box .pt-grid')).replace(/\s+/g, ' ').slice(0, 160))
await H.evaluate(() => document.querySelector('#pt-grid-box [data-rules]').click()); await H.waitForTimeout(200); await H.evaluate(() => document.querySelector('#pt-grid-box [data-k=ai][data-v="-1"]').click()); await H.waitForTimeout(500)
// (Pages that open on another tab — ORBIT's opens on FREE ROAM: the race tab first.)
await H.evaluate(() => document.querySelector('.tabs button[data-mode=race]').click()); await H.waitForTimeout(800)
if (process.env.DUEL) { await H.evaluate(() => document.querySelector('#submodes [data-sub=duel]').click()); await H.waitForTimeout(800); console.log(T(), 'mode', await H.evaluate('window.__dbuParty.lobby.mode'), '| start:', (await H.textContent('#start')).trim()) }
await H.click('#start')
await Promise.all(pages.map((p) => p.waitForFunction(`(() => { const g = ${G}; return g && g.mode === 'race' && g.raceObj().state === 'racing' })()`, null, { timeout: 60000 })))
console.log(T(), 'racing:', await pages[N - 1].evaluate(`${G}.raceObj().racers.map((r) => r.name + (r.net ? '*' : '')).join(' ')`))
await Promise.all(pages.map((p) => p.evaluate(`${G}.autopilot(true)`)))
if (process.env.MIGRATE) {
  // The host closes its tab mid-race: the next player by slot hosts the party on, the others rejoin it.
  await H.waitForTimeout(3000)
  await browsers[0].close()
  const [B, C] = guests
  await B.waitForFunction("window.__dbuParty.role === 'host' && window.__dbuParty.lobby", null, { timeout: 60000, polling: 300 })
  console.log(T(), 'P1 hosts now')
  await C.waitForFunction("window.__dbuParty.role === 'guest' && window.__dbuParty.lobby && window.__dbuParty.lobby.members.length === 2", null, { timeout: 60000, polling: 300 })
  console.log(T(), 'P2 rejoined P1; members:', await C.evaluate("window.__dbuParty.lobby.members.map((m) => m.name + (m.host ? '*' : '')).join(' ')"), '| rules kept:', await C.evaluate("JSON.stringify(window.__dbuParty.lobby.rules.ai)"))
  await Promise.all(browsers.slice(1).map((b) => b.close())); process.exit(0)
}
for (let k = 0; k < 2; k++) {
  await H.waitForTimeout(5000)
  const s = await Promise.all(pages.map((p) => p.evaluate(`(() => { const R = ${G}.raceObj(); return { t: R.clock, me: R.racers[0].name, pos: [R.racers[0].p.pos.x, R.racers[0].p.pos.z], others: Object.fromEntries(R.racers.filter((r) => r.pilot).map((r) => [r.name, [r.p.pos.x, r.p.pos.z]])) } })()`)))
  const truth = Object.fromEntries(s.map((x, i) => [`P${i}`, x.pos]))
  const errs = s.map((x, i) => Object.entries(x.others).map(([n, q]) => `${n}:${Math.hypot(q[0] - truth[n][0], q[1] - truth[n][1]).toFixed(0)}m`).join(' '))
  console.log(T(), `t≈${s[0].t.toFixed(1)}`, errs.map((e, i) => `P${i} sees ${e}`).join(' | '))
}
await pages[N - 1].screenshot({ path: '/private/tmp/claude-502/s/927248722214/scratchpad/mp/mpn-last.png' })
await Promise.all(browsers.map((b) => b.close()))
