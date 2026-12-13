// Screens of the whole party flow for review (dev relay): the found card, host/guest lobbies, rules, a race with a
// friend in view, results, FREE ROAM markers, the dogfight HUD.  node tools/netlab/mpshots.mjs <outdir>
import { chromium } from 'playwright-core'
const [out = '/tmp/mpshots'] = process.argv.slice(2)
const port = '5417', course = 'sprint'
const G = `(() => { const f = [...document.querySelectorAll('iframe')].find((x) => x.style.opacity === '1'); return (f ? f.contentWindow : window).__g })()`
const mk = async (name, ship) => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-gl=angle', '--ignore-gpu-blocklist'] })
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } })
  await ctx.addInitScript(([n, s]) => { localStorage.setItem('dbu-tips', JSON.stringify({ off: true })); localStorage.setItem('dbu-name', n); localStorage.setItem('dbu-ship', String(s)) }, [name, ship])
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log(name, 'PAGEERROR', String(e).slice(0, 200)))
  await p.goto(`http://localhost:${port}/?course=${course}&q=high&relay=dev`)
  return [b, p]
}
const shot = (p, n) => p.screenshot({ path: `${out}/${n}.png` })
const [[ba, A], [bb, B]] = await Promise.all([mk('MAYA', 3), mk('KESHAV', 5)])
await Promise.all([A, B].map((p) => p.waitForFunction('window.__g && window.__g.ready', null, { timeout: 300000 })))
await A.waitForFunction('window.__dbuParty && window.__dbuParty.finder && window.__dbuParty.finder.up() > 0', null, { timeout: 30000 })
await A.evaluate(() => document.getElementById('pt-btn').click()); await A.waitForTimeout(400); await shot(A, '01-finder-drawer-empty')
await A.evaluate(() => document.querySelector('#pt-drawer [data-h]').click())
await B.waitForSelector('#pt-card.on', { timeout: 30000 }); await B.waitForTimeout(500); await shot(B, '02-found-card')
await B.evaluate(() => document.querySelector('#pt-card [data-j]').click())
await A.waitForFunction('window.__dbuParty.lobby && window.__dbuParty.lobby.members.length === 2', null, { timeout: 30000 })
await A.evaluate(() => { const P = window.__dbuParty, L = P.lobby; P.set({ points: Object.fromEntries(L.members.map((m, i) => [m.id, i ? 18 : 25])), raced: 1, rules: { ...L.rules, ai: 2 } }) })
await A.waitForTimeout(2500); await shot(A, '03-host-lobby'); await shot(B, '04-guest-lobby')
await A.evaluate(() => document.querySelector('#pt-grid-box [data-rules]').click()); await A.waitForTimeout(300); await shot(A, '05-host-rules')
// (Two rivals set before the lobby shots, so the screens agree with the race — critics flagged "no rivals" then two.)
await A.evaluate(() => document.querySelector('#pt-grid-box [data-rules]').click()); await A.waitForTimeout(600)
await A.evaluate(() => document.getElementById('start').click())
await Promise.all([A, B].map((p) => p.waitForFunction(`(() => { const g = ${G}; return g.mode === 'race' })()`, null, { timeout: 60000 })))
await A.waitForTimeout(400); await shot(A, '06-countdown')
await Promise.all([A, B].map((p) => p.waitForFunction(`${G}.raceObj().state === 'racing'`, null, { timeout: 30000 })))
await Promise.all([A, B].map((p) => p.evaluate(`${G}.autopilot(true)`)))
await A.waitForTimeout(5000); await B.keyboard.press('1'); await A.waitForTimeout(700); await shot(A, '07-race-host'); await shot(B, '08-race-guest')
await Promise.all([A, B].map((p) => p.waitForFunction(`${G}.raceObj().racers[0].finished`, null, { timeout: 200000, polling: 1000 })))
await A.waitForTimeout(5000); await shot(A, '09-results-host'); await shot(B, '10-results-guest')
// FREE ROAM together
await A.evaluate(() => document.getElementById('b-menu').click()); await A.waitForTimeout(1500)
await A.evaluate(() => document.querySelector('.tabs button[data-mode=free]').click()); await A.waitForTimeout(1500); await shot(A, '11-host-lobby-free'); await shot(B, '12-guest-lobby-free')
await A.evaluate(() => document.getElementById('start').click())
await Promise.all([A, B].map((p) => p.waitForFunction(`${G}.mode === 'free'`, null, { timeout: 60000 })))
await A.evaluate(`${G}.force({ steer: 0.25, boost: true, burner: false, brake: false, strafe: 0 })`); await B.evaluate(`${G}.force({ steer: -0.3, boost: true, burner: false, brake: false, strafe: 0 })`)
await A.waitForTimeout(7000); await shot(A, '13-free-markers')
// Dogfight
await A.evaluate(`${G}.force(null)`); await A.keyboard.press('Escape'); await A.waitForTimeout(500)
await A.evaluate(() => document.getElementById('p-menu').click()); await A.waitForTimeout(2500)
await A.evaluate(() => document.querySelector('.tabs button[data-mode=hunt]').click()); await A.waitForTimeout(1500); await shot(A, '14-host-lobby-hunt')
await A.evaluate(() => document.getElementById('start').click())
await Promise.all([A, B].map((p) => p.waitForFunction(`${G}.mode === 'hunt'`, null, { timeout: 60000 })))
await A.waitForTimeout(6000); await shot(A, '15-dogfight-host'); await shot(B, '16-dogfight-guest')
await Promise.all([ba.close(), bb.close()])
console.log('done')
