// FREE ROAM together (dev relay), event impacts shared: the same event forced at one absolute place on both machines —
// lightning strikes, lava bombs and meteor landings must match (place, within tens of metres) on both.
//   node tools/netlab/mpevents.mjs 5417 sprint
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
const near = (a, b, tol) => { let hit = 0; for (const p of a) if (b.some((q) => q[0] === p[0] && Math.hypot(q[1] - p[1], q[2] - p[2]) < tol)) hit++; return hit }
const run = async (kind, off, wait, k, tol) => {
  const [ax, az] = await A.evaluate(`${G}.meAbs`)
  await Promise.all([A, B].map((p) => p.evaluate(`${G}.eventForceAt('${kind}', ${ax + off}, ${az})`)))
  await A.waitForTimeout(wait)
  const la = (await A.evaluate(`${G}.impLog`)).filter((x) => x[0] === k), lb = (await B.evaluate(`${G}.impLog`)).filter((x) => x[0] === k)
  const ab = near(la, lb, tol), ba = near(lb, la, tol)
  const ok = la.length >= 3 && ab >= la.length * 0.8 && ba >= lb.length * 0.8
  console.log(T(), `${kind}: A ${la.length} impacts, B ${lb.length}; A's on B ${ab}/${la.length}, B's on A ${ba}/${lb.length} (within ${tol} m) — ${ok ? 'PASS' : 'FAIL'}`)
}
await run('lightning', 1500, 8000, 1, 30)
await run('eruption', 3000, 22000, 2, 60)
await run('meteors', 0, 40000, 3, 80)
await Promise.all([ba.close(), bb.close()])
