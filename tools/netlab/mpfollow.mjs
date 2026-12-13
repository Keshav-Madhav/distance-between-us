// A guest's menu follows the host into another world (dev relay): A hosts on RED MESA, B joins, A picks POLAR SHELF.
import { chromium } from 'playwright-core'
const [port = '5417'] = process.argv.slice(2)
const t0 = Date.now(), T = () => ((Date.now() - t0) / 1000).toFixed(1).padStart(5) + 's'
const G = `(() => { const f = [...document.querySelectorAll('iframe')].find((x) => x.style.opacity === '1'); return (f ? f.contentWindow : window).__g })()`
const D = `(() => { const f = [...document.querySelectorAll('iframe')].find((x) => x.style.opacity === '1'); return f ? f.contentDocument : document })()`
const mk = async (name) => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-gl=angle', '--ignore-gpu-blocklist'] })
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 0.5 })
  await ctx.addInitScript((n) => { localStorage.setItem('dbu-tips', JSON.stringify({ off: true })); localStorage.setItem('dbu-name', n) }, name)
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log(name, 'PAGEERROR', String(e).slice(0, 200)))
  await p.goto(`http://localhost:${port}/?course=sprint&q=low&relay=dev`)
  return [b, p]
}
const [[ba, A], [bb, B]] = await Promise.all([mk('HOSTY'), mk('GUESTY')])
await Promise.all([A, B].map((p) => p.waitForFunction('window.__g && window.__g.ready', null, { timeout: 300000 })))
await A.waitForFunction('window.__dbuParty && window.__dbuParty.finder && window.__dbuParty.finder.up() > 0', null, { timeout: 30000 })
await A.evaluate(() => document.getElementById('pt-btn').click()); await A.waitForTimeout(300); await A.evaluate(() => document.querySelector('#pt-drawer [data-h]').click())
await B.waitForSelector('#pt-card.on', { timeout: 30000 }); await B.evaluate(() => document.querySelector('#pt-card [data-j]').click())
await A.waitForFunction('window.__dbuParty.lobby && window.__dbuParty.lobby.members.length === 2', null, { timeout: 30000 })
console.log(T(), 'joined; both on', await B.evaluate(`${G}.course.def.id`))
await A.evaluate(`${D}.querySelector('#worlds .w[data-w=ice]').click()`)
await A.waitForFunction(`(() => { const g = ${G}; return g && g.ready && g.course.def.id !== 'sprint' })()`, null, { timeout: 120000, polling: 500 })
const hostCourse = await A.evaluate(`${G}.course.def.id`)
console.log(T(), 'host now on', hostCourse, '| lobby course', await A.evaluate('window.__dbuParty.lobby.course'))
await B.waitForFunction(`(() => { const g = ${G}; return g && g.ready && g.course.def.id === '${hostCourse}' })()`, null, { timeout: 120000, polling: 500 })
console.log(T(), 'guest followed to', await B.evaluate(`${G}.course.def.id`), '| guest still in the party:', await B.evaluate('window.__dbuParty.role'))
await Promise.all([ba.close(), bb.close()])
