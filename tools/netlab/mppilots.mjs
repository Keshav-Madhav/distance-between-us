// FREE ROAM together (dev relay), pilots shared: A hosts, B joins, both in FREE ROAM; the same crews summoned on both; A puts
// the nearest pilot after itself — B must see it chasing A (same pilot, same place); then a forced event — the host's storm
// chasers must be the same three on both.  node tools/netlab/mppilots.mjs 5417 sprint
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
// Pilot sync: both summon the same convoy + wanderers (one schedule: the party clock), A bumps the nearest pilot; B should
// see the outriders chasing A's craft. Then a forced event: the host's storm chasers, the same three on both.
const slotA = await A.evaluate(`${G}.mySlot`), slotB = await B.evaluate(`${G}.mySlot`)
console.log(T(), 'slots A', slotA, 'B', slotB)
await Promise.all([A, B].map((p) => p.evaluate(`(() => { const g = ${G}; g.crewNow('convoy'); g.crewNow('wanderer') })()`)))
await A.waitForTimeout(2500)
const near = await A.evaluate(`${G}.pilotSync`)
console.log(T(), 'A sees', near.length, 'pilots:', near.slice(0, 4).map((s) => `${s.n}/${s.c} ${s.d}m`).join(', '))
const bumped = await A.evaluate(`${G}.pilotModeNearest('chase')`)
console.log(T(), 'A set chasing:', bumped)
await A.waitForTimeout(3000)
const sa = await A.evaluate(`${G}.pilotSync`), sb = await B.evaluate(`${G}.pilotSync`)
const chA = sa.filter((s) => s.m === 'chase'), chB = sb.filter((s) => s.m === 'chase')
console.log(T(), `A: ${chA.length} chasing (${chA.map((s) => `${s.n} tgt ${s.tgt} ${s.d}m`).join(', ')})`)
console.log(T(), `B: ${chB.length} chasing (${chB.map((s) => `${s.n} tgt ${s.tgt} ${s.d}m`).join(', ')})`)
const ok1 = chA.length > 0 && chB.length > 0 && chB.every((s) => s.tgt === slotA) && chA.every((s) => chB.some((b) => b.n === s.n))
console.log(T(), 'B sees', sb.length, 'pilots:', sb.slice(0, 5).map((s) => `${s.n}/${s.c} ${s.m}`).join(', '))
console.log(T(), ok1 ? 'PASS chase shared' : 'FAIL chase shared')
// Storm chasers: force the same event on both (the host's chasers are sent; a guest spawns none of its own)
await Promise.all([A, B].map((p) => p.evaluate(`${G}.eventForce('sandstorm', 9000)`)))
await A.waitForTimeout(2500)
const ca = await A.evaluate(`${G}.chaserNames`), cb = await B.evaluate(`${G}.chaserNames`)
console.log(T(), 'chasers A', ca.join(','), '| B', cb.join(','))
console.log(T(), ca.length >= 3 && ca.join() === cb.join() ? 'PASS chasers shared' : 'FAIL chasers shared')
// Scavengers at B's big wreck: the same three on A.
await B.evaluate(`${G}.scavHere()`); await A.waitForTimeout(1500)
const va = await A.evaluate(`${G}.scavNames`), vb = await B.evaluate(`${G}.scavNames`)
console.log(T(), 'scavengers A', va.join(','), '| B', vb.join(','))
console.log(T(), vb.length === 3 && va.join() === vb.join() ? 'PASS scavengers shared' : 'FAIL scavengers shared')
await Promise.all([ba.close(), bb.close()])
