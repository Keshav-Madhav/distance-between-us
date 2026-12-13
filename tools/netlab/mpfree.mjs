// FREE ROAM together (dev relay): A hosts, B joins, A picks FREE ROAM and starts; both fly; each sees the other where
// the other is (absolute world places — every machine shifts its own world as it travels).
import { chromium } from 'playwright-core'
const [port = '5417', course = 'sprint'] = process.argv.slice(2)
const t0 = Date.now(), T = () => ((Date.now() - t0) / 1000).toFixed(1).padStart(5) + 's'
const G = `(() => { const f = [...document.querySelectorAll('iframe')].find((x) => x.style.opacity === '1'); return (f ? f.contentWindow : window).__g })()`
const mk = async (name) => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-gl=angle', '--ignore-gpu-blocklist'] })
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 0.5 })
  await ctx.addInitScript((n) => { localStorage.setItem('dbu-tips', JSON.stringify({ off: true })); localStorage.setItem('dbu-name', n) }, name)
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log(name, 'PAGEERROR', String(e).slice(0, 200)))
  await p.goto(`http://localhost:${port}/?course=${course}&q=low&relay=dev`)
  return [b, p]
}
const [[ba, A], [bb, B]] = await Promise.all([mk('HOSTY'), mk('GUESTY')])
await Promise.all([A, B].map((p) => p.waitForFunction('window.__g && window.__g.ready', null, { timeout: 300000 })))
await A.waitForFunction('window.__dbuParty && window.__dbuParty.finder && window.__dbuParty.finder.up() > 0', null, { timeout: 30000 })
await A.evaluate(() => { document.getElementById('pt-btn').click() }); await A.waitForTimeout(300); await A.evaluate(() => document.querySelector('#pt-drawer [data-h]').click())
await B.waitForSelector('#pt-card.on', { timeout: 30000 }); await B.evaluate(() => document.querySelector('#pt-card [data-j]').click())
await A.waitForFunction('window.__dbuParty.lobby && window.__dbuParty.lobby.members.length === 2', null, { timeout: 30000 })
await A.evaluate(() => document.querySelector('.tabs button[data-mode=free]').click()); await A.waitForTimeout(1200)
console.log(T(), 'lobby mode', await A.evaluate('window.__dbuParty.lobby.mode'), '| B start label:', (await B.textContent('#start')).trim(), '| A:', (await A.textContent('#start')).trim())
await A.evaluate(() => document.getElementById('start').click())
await Promise.all([A, B].map((p) => p.waitForFunction(`${G}.mode === 'free' && !!${G}.netObj()`, null, { timeout: 60000 })))
console.log(T(), 'both in FREE ROAM together')
// Each flies its own way for a while (throttle + a little steer), then compare.
await A.evaluate(`${G}.force({ steer: 0.2, boost: true, burner: false, brake: false, strafe: 0 })`)
await B.evaluate(`${G}.force({ steer: -0.3, boost: true, burner: true, brake: false, strafe: 0 })`)
for (let k = 0; k < 3; k++) {
  await A.waitForTimeout(4000)
  const s = await Promise.all([A, B].map((p) => p.evaluate(`(() => { const g = ${G}, R = g.raceObj(), me = R.racers[0], o = R.racers.find((r) => r.pilot); const ws = g.worldShift ?? { x: 0, y: 0 }; return { me: [me.p.pos.x, me.p.pos.z], other: o ? [o.p.pos.x, o.p.pos.z] : null, mach: me.p.speed / 340 } })()`)))
  const d = (a, b) => (a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]).toFixed(0) : '?')
  console.log(T(), `A at Mach ${s[0].mach.toFixed(2)}, B at Mach ${s[1].mach.toFixed(2)}; apart ${d(s[0].me, s[0].other)} m on A's screen, ${d(s[1].me, s[1].other)} m on B's`)
}
await A.screenshot({ path: '/private/tmp/claude-502/s/927248722214/scratchpad/mp/free-A.png' }); console.log(T(), 'A friend tag:', await A.evaluate(() => [...document.querySelectorAll('#tags .tag.pilot')].filter((t) => t.style.display === 'block').map((t) => t.textContent).join(', ')))
await Promise.all([ba.close(), bb.close()])
