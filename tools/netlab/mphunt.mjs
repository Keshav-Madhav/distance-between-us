// HUNT together = PvP (dev relay): A hosts, B joins, A picks HUNT and starts the dogfight. B then sends a burst of real
// gun rounds aimed at where it sees A — A's machine must judge the hits, A goes down, and the kill is B's on both.
import { chromium } from 'playwright-core'
const [port = '5417', course = 'sprint'] = process.argv.slice(2)
const t0 = Date.now(), T = () => ((Date.now() - t0) / 1000).toFixed(1).padStart(5) + 's'
const G = `(() => { const f = [...document.querySelectorAll('iframe')].find((x) => x.style.opacity === '1'); return (f ? f.contentWindow : window).__g })()`
const mk = async (name) => {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-gl=angle', '--ignore-gpu-blocklist'] })
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 0.5 })
  await ctx.addInitScript((n) => { localStorage.setItem('dbu-tips', JSON.stringify({ off: true })); localStorage.setItem('dbu-name', n) }, name)
  const p = await ctx.newPage(); p.on('pageerror', (e) => console.log(name, 'PAGEERROR', String(e).slice(0, 200)))
  await p.goto(`http://localhost:${port}/?course=${course}&q=low&relay=dev${process.env.NETSIM ? '&netsim=' + process.env.NETSIM : ''}`)
  return [b, p]
}
const [[ba, A], [bb, B]] = await Promise.all([mk('HOSTY'), mk('GUESTY')])
await Promise.all([A, B].map((p) => p.waitForFunction('window.__g && window.__g.ready', null, { timeout: 300000 })))
await A.waitForFunction('window.__dbuParty && window.__dbuParty.finder && window.__dbuParty.finder.up() > 0', null, { timeout: 30000 })
await A.evaluate(() => document.getElementById('pt-btn').click()); await A.waitForTimeout(300); await A.evaluate(() => document.querySelector('#pt-drawer [data-h]').click())
await B.waitForSelector('#pt-card.on', { timeout: 30000 }); await B.evaluate(() => document.querySelector('#pt-card [data-j]').click())
await A.waitForFunction('window.__dbuParty.lobby && window.__dbuParty.lobby.members.length === 2', null, { timeout: 30000 })
await A.evaluate(() => document.querySelector('.tabs button[data-mode=hunt]').click()); await A.waitForTimeout(1200)
console.log(T(), 'mode', await A.evaluate('window.__dbuParty.lobby.mode'), '| A:', (await A.textContent('#start')).trim(), '| B:', (await B.textContent('#start')).trim())
await A.evaluate(() => document.getElementById('start').click())
await Promise.all([A, B].map((p) => p.waitForFunction(`${G}.mode === 'hunt' && !!${G}.netObj()`, null, { timeout: 60000 })))
await A.waitForTimeout(4000) // (the spawn grace, 3 s)
const st = await Promise.all([A, B].map((p) => p.evaluate(`(() => { const R = ${G}.raceObj(); const o = R.racers.find((r) => r.pilot); return { me: R.racers[0].p.pos.toArray().map(Math.round), other: o ? o.p.pos.toArray().map(Math.round) : null, board: document.getElementById('pvpb').textContent } })()`)))
console.log(T(), 'A at', st[0].me, 'sees B at', st[0].other, '| B at', st[1].me, 'sees A at', st[1].other)
console.log(T(), 'board on A:', st[0].board)
// B fires: rounds from 200 m behind A (as B sees A), straight at A, 12 a second for 3 s (absolute places = local here).
// (CROSS=1: from 200 m off A's side, square across its path, timed to meet it — a shot that misses if it's spawned late;
//  NOT=1 sends them unstamped, as before 2026-12-14. Run with NETSIM=60 to see the difference.)
const hull0 = await A.evaluate(`${G}.flight.hull`)
if (process.env.CROSS) await B.evaluate(`(async () => { const g = ${G}, P = g.party(), n = g.netObj(), R = g.raceObj(), o = R.racers.find((r) => r.pilot); const ws = g.worldShift ?? { x: 0, y: 0 };
  let sent = 0; for (let k = 0; k < 36; k++) { const a = o.p.pos, v = o.p.vel, sp = Math.hypot(v.x, v.z) || 1; const side = [v.z / sp, 0, -v.x / sp], tt = 200 / 2600;
    const at = [a.x + v.x * tt, a.y + v.y * tt, a.z + v.z * tt]; const from = [at[0] + side[0] * 200 - ws.x, at[1], at[2] + side[2] * 200 - ws.y]; const vel = [-side[0] * 2600, 0, -side[2] * 2600];
    const ev = { k: 'gun', race: n.race, s: n.mySlot, r: [...from, ...vel] }; if (!${!!process.env.NOT}) ev.t = g.netStepTime(); P.sendEvent(ev); sent++; await new Promise((r) => setTimeout(r, 83)) } })()`)
else await B.evaluate(`(async () => { const g = ${G}, P = g.party(), n = g.netObj(), R = g.raceObj(), o = R.racers.find((r) => r.pilot); const ws = g.worldShift ?? { x: 0, y: 0 };
  for (let k = 0; k < 36; k++) { const a = o.p.pos, v = o.p.vel, sp = Math.hypot(v.x, v.y, v.z) || 1; const f = [v.x / sp, v.y / sp, v.z / sp];
    const from = [a.x - f[0] * 200 - ws.x, a.y - f[1] * 200, a.z - f[2] * 200 - ws.y]; const vel = [v.x + f[0] * 2600, v.y + f[1] * 2600, v.z + f[2] * 2600];
    P.sendEvent({ k: 'gun', race: n.race, s: n.mySlot, r: [...from, ...vel] }); await new Promise((r) => setTimeout(r, 83)) } })()`)
await A.waitForTimeout(700)
console.log(T(), "B's marker for A just after the kill:", await B.evaluate(`(() => { const f = [...document.querySelectorAll('iframe')].find((x) => x.style.opacity === '1'); const d = f ? f.contentDocument : document; const t = d.querySelector('#tags .tag.pilot'); return t ? t.textContent + ' [' + t.className + ']' : '(none)' })()`))
await A.waitForTimeout(1800)
const after = await Promise.all([A, B].map((p) => p.evaluate(`({ hull: ${G}.flight.hull, board: document.getElementById('pvpb').textContent })`)))
console.log(T(), `A's hull ${hull0} → ${after[0].hull.toFixed(1)}`)
console.log(T(), "B's controls card ends:", await B.evaluate(`(() => { const f = [...document.querySelectorAll('iframe')].find((x) => x.style.opacity === '1'); const d = f ? f.contentDocument : document; return d.getElementById('hints').textContent.slice(-90) })()`))
console.log(T(), 'board on A:', after[0].board); console.log(T(), 'board on B:', after[1].board)
// B fires a missile at A (as a real launch would announce it): A should see it coming (smoke) — no errors either side.
await B.evaluate(`(() => { const g = ${G}, P = g.party(), n = g.netObj(), o = g.raceObj().racers.find((r) => r.pilot), ws = g.worldShift ?? { x: 0, y: 0 }; const a = o.p.pos; P.sendEvent({ k: 'msl', race: n.race, s: n.mySlot, to: o.gridSlot, p: [a.x - 900 - ws.x, a.y, a.z - ws.y, 1500, 0, 0] }) })()`)
await A.waitForTimeout(400)
await A.screenshot({ path: '/private/tmp/claude-502/s/927248722214/scratchpad/mp/hunt-A.png' }); await B.screenshot({ path: '/private/tmp/claude-502/s/927248722214/scratchpad/mp/hunt-B.png' })
await Promise.all([ba.close(), bb.close()])
