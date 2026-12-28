// Boot every world on the dev server (strict TDZ) with saved settings present; report any page error.
import { chromium } from 'playwright-core'
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-gl=angle'] })
const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } })
await ctx.addInitScript(() => { try { localStorage.setItem('dbu-settings', JSON.stringify({ invp: true, rs: false, shadows: true, tipson: true })) } catch {} })
const p = await ctx.newPage()
const errs = []
p.on('pageerror', (e) => errs.push(e.message))
// (Shader compile failures too: three reports them as console errors, not page errors — a fragment missing a uniform
//  passed this check, 2026-12-28.)
p.on('console', (m) => { if (m.type() === 'error' && /Shader Error|WebGLProgram|ERROR: 0:/.test(m.text())) errs.push(m.text().slice(0, 300)) })
p.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()) })
for (const c of (process.argv[2] ?? 'sprint,frostline,caldera,greenway').split(',')) {
  await p.goto(`http://localhost:5417/?course=${c}`); await p.waitForFunction('window.__g && window.__g.ready', null, { timeout: 120000 }); await p.waitForTimeout(800)
  const failed = await p.evaluate(() => document.querySelector('#loading .t')?.textContent ?? '')
  console.log(c, failed.includes('FAILED') ? 'LOAD FAILED' : 'ok')
}
console.log(errs.length ? errs.slice(0, 5).join('\n') : 'no errors')
await b.close()
