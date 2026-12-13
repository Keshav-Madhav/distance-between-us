// END PARTY ends it for everyone: the guest is told and leaves, and nobody hosts on (no migration).
//   node tools/netlab/mpend.mjs [port=5417]
import { chromium } from 'playwright-core'
const [port = '5417'] = process.argv.slice(2)
const t0 = Date.now(), T = () => ((Date.now() - t0) / 1000).toFixed(1).padStart(5) + 's'
const launch = () => chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-gl=angle'] })
const [ba, bb] = await Promise.all([launch(), launch()])
const mk = async (b, name) => { const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }); await ctx.addInitScript((n) => { localStorage.setItem('dbu-tips', JSON.stringify({ off: true })); localStorage.setItem('dbu-name', n) }, name); const p = await ctx.newPage(); p.on('pageerror', (e) => console.log(name, 'PAGEERROR', String(e).slice(0, 200))); return p }
const A = await mk(ba, 'HOSTY'), B = await mk(bb, 'GUESTY')
await Promise.all([A, B].map((p) => p.goto(`http://localhost:${port}/?course=sprint&q=low&relay=dev`)))
await Promise.all([A, B].map((p) => p.waitForFunction('window.__g && window.__g.ready && window.__dbuParty && window.__dbuParty.finder && window.__dbuParty.finder.up() > 0', null, { timeout: 240000 })))
await A.click('#pt-btn'); await A.waitForTimeout(300); await A.click('#pt-drawer [data-h]')
await B.waitForSelector('#pt-card.on', { timeout: 30000 }); await B.click('#pt-card [data-j]')
await A.waitForFunction('window.__dbuParty.lobby && window.__dbuParty.lobby.members.length === 2', null, { timeout: 30000 })
console.log(T(), 'joined')
await A.click('#pt-grid-box [data-leave]')
await B.waitForTimeout(3000)
console.log(T(), 'guest after END PARTY:', JSON.stringify(await B.evaluate(() => { const P = window.__dbuParty; return { role: P.role, lobby: !!P.lobby, error: P.error, migrating: !!P.migrating, notice: (document.getElementById('pt-card')?.textContent ?? '').replace(/\s+/g, ' ').slice(0, 60) } })))
console.log(T(), 'host after:', await A.evaluate(() => window.__dbuParty.role))
// A guest's own LEAVE: the guest goes, the host keeps the party, nobody migrates.
await A.waitForTimeout(800); await A.evaluate(() => document.getElementById('pt-btn').click()); await A.waitForTimeout(300); await A.click('#pt-drawer [data-h]')
await B.waitForFunction(() => window.__dbuParty.list().some((n) => n.state === 'lobby'), null, { timeout: 30000 })
await B.evaluate(() => { const n = window.__dbuParty.list().find((x) => x.state === 'lobby'); return window.__dbuParty.join(n.id) })
await A.waitForFunction('window.__dbuParty.lobby && window.__dbuParty.lobby.members.length === 2', null, { timeout: 30000 })
await B.click('#pt-grid-box [data-leave]')
await B.waitForTimeout(2500)
console.log(T(), 'guest LEAVE → guest', await B.evaluate(() => window.__dbuParty.role), '· host', await A.evaluate(() => window.__dbuParty.role + ' with ' + window.__dbuParty.lobby?.members.length))
await Promise.all([ba.close(), bb.close()])
