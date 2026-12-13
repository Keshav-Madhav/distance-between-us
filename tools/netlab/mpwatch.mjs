// A late joiner watches the race under way: A hosts and starts alone; B joins mid-race, presses START (WATCH THE RACE)
// and the finish camera follows A; A goes back to the lobby and B is brought back to the menu with it.
//   node tools/netlab/mpwatch.mjs [port=5417] [course=sprint]
import { chromium } from 'playwright-core'
const [port = '5417', course = 'sprint'] = process.argv.slice(2)
const t0 = Date.now(), T = () => ((Date.now() - t0) / 1000).toFixed(1).padStart(5) + 's'
const launch = () => chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-gl=angle', '--ignore-gpu-blocklist'] })
const [ba, bb] = await Promise.all([launch(), launch()])
const mk = async (b, name) => {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } })
  await ctx.addInitScript((n) => { localStorage.setItem('dbu-tips', JSON.stringify({ off: true })); localStorage.setItem('dbu-name', n) }, name)
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log(name, 'PAGEERROR', String(e).slice(0, 200)))
  return p
}
const A = await mk(ba, 'HOSTY'), B = await mk(bb, 'LATEY')
const G = `(() => { const f = [...document.querySelectorAll('iframe')].find((x) => x.style.opacity === '1'); return (f ? f.contentWindow : window).__g })()`
await A.goto(`http://localhost:${port}/?course=${course}&q=low&relay=dev`)
await A.waitForFunction('window.__g && window.__g.ready && window.__dbuParty && window.__dbuParty.finder && window.__dbuParty.finder.up() > 0', null, { timeout: 240000 })
await A.click('#pt-btn'); await A.waitForTimeout(300); await A.click('#pt-drawer [data-h]'); await A.waitForTimeout(600)
await A.click('#start')
await A.waitForFunction(`(() => { const g = ${G}; return g && g.raceObj().state === 'racing' })()`, null, { timeout: 60000 })
await A.evaluate(`${G}.autopilot(true)`)
console.log(T(), 'A racing alone')
await B.goto(`http://localhost:${port}/?course=${course}&q=low&relay=dev`)
await B.waitForFunction('window.__g && window.__g.ready', null, { timeout: 240000 })
// (A racing party pops no card — it's in the finder, IN PLAY.)
await B.waitForFunction('window.__dbuParty && window.__dbuParty.list().length > 0', null, { timeout: 30000 })
await B.click('#pt-btn'); await B.waitForTimeout(400)
console.log(T(), 'B finder:', (await B.textContent('#pt-drawer')).replace(/\s+/g, ' ').slice(0, 90))
await B.click('#pt-drawer [data-j]')
await B.waitForFunction('window.__dbuParty.lobby', null, { timeout: 30000 })
await B.waitForTimeout(2500)
console.log(T(), 'B start button:', (await B.evaluate(`(() => { const f = [...document.querySelectorAll('iframe')].find((x) => x.style.opacity === '1'); return (f ? f.contentDocument : document).getElementById('start').textContent })()`)).replace(/\s+/g, ' '))
await B.evaluate(`(() => { const f = [...document.querySelectorAll('iframe')].find((x) => x.style.opacity === '1'); (f ? f.contentDocument : document).getElementById('start').click() })()`)
await B.waitForFunction(`(() => { const g = ${G}; return g && (typeof g.mode === 'function' ? g.mode() : g.mode) === 'race' })()`, null, { timeout: 60000 })
await B.waitForTimeout(5000)
const doc = `(() => { const f = [...document.querySelectorAll('iframe')].find((x) => x.style.opacity === '1'); return f ? f.contentDocument : document })()`
console.log(T(), 'B watch line:', await B.evaluate(`(${doc}.getElementById('watch') || {}).textContent || '(none)'`))
console.log(T(), 'B sees A at', await B.evaluate(`(() => { const R = ${G}.raceObj(); const a = R.racers.find((r) => r.pilot); return a ? Math.round(R.toGo(a) / 100) / 10 + ' km to go' : 'no A' })()`), '| A really', await A.evaluate(`(() => { const R = ${G}.raceObj(); return Math.round(R.toGo(R.racers[0]) / 100) / 10 + ' km to go' })()`))
await B.screenshot({ path: '/private/tmp/claude-502/s/927248722214/scratchpad/mp/watch-late.png' })
await B.keyboard.press('c'); await B.waitForTimeout(1500)
console.log(T(), 'after C:', await B.evaluate(`(${doc}.getElementById('watch') || {}).textContent || '(none)'`))
await B.screenshot({ path: '/private/tmp/claude-502/s/927248722214/scratchpad/mp/watch-late-c.png' })
await A.evaluate(`${G}.toTitle ? ${G}.toTitle() : null`)
await A.keyboard.press('Escape'); await A.waitForTimeout(400)
await A.evaluate(() => { const P = window.__dbuParty; if (P.lobby && P.lobby.state !== 'lobby') P.set({ state: 'lobby' }) })
await B.waitForFunction(`(() => { const g = ${G}; return g && (typeof g.mode === 'function' ? g.mode() : g.mode) === 'title' })()`, null, { timeout: 30000 })
console.log(T(), 'host back in the lobby → B back on the menu; watching class:', await B.evaluate(`${doc}.body.classList.contains('watching')`))
// The next race: the late joiner on the grid, racing.
await A.waitForTimeout(1500)
await A.evaluate(`(() => { const f = [...document.querySelectorAll('iframe')].find((x) => x.style.opacity === '1'); (f ? f.contentDocument : document).getElementById('start').click() })()`)
await Promise.all([A, B].map((p) => p.waitForFunction(`(() => { const g = ${G}; return g && (typeof g.mode === 'function' ? g.mode() : g.mode) === 'race' && g.raceObj().state === 'racing' })()`, null, { timeout: 60000 })))
console.log(T(), 'race 2 — B on the grid:', await B.evaluate(`(() => { const g = ${G}, n = g.netObj(); return 'slot ' + n.mySlot + ', field ' + g.raceObj().racers.map((r) => r.name).join(' ') })()`), '| watching:', await B.evaluate(`${doc}.body.classList.contains('watching')`))
await Promise.all([ba.close(), bb.close()])
