// CPU per frame on a weak laptop's stand-in: Chrome's CPU throttled (THR, default 4×), the time inside every
// requestAnimationFrame callback during an autopilot race on LOW (median, p90, p99 over SECS seconds after WARM).
//   node tools/cpuw.mjs 4498 sprint,neon        (THR=4 WARM=6 SECS=8 Q=low)
import { chromium } from 'playwright-core'
import { calm } from './loadguard.mjs'
const port = process.argv[2] ?? '4498', courses = (process.argv[3] ?? 'sprint').split(',')
const THR = +(process.env.THR ?? 4), WARM = +(process.env.WARM ?? 6), SECS = +(process.env.SECS ?? 8), Q = process.env.Q ?? 'low'
for (const c of courses) {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-gl=angle', '--ignore-gpu-blocklist'] })
  await calm()
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage()
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window)
    window.__cpu = []; window.__rec = false
    window.requestAnimationFrame = (cb) => raf((t) => { const a = performance.now(); cb(t); if (window.__rec) window.__cpu.push(performance.now() - a) })
  })
  await page.goto(`http://localhost:${port}/?course=${c}&q=${Q}&nonet`)
  await page.waitForFunction('window.__g && window.__g.ready', null, { timeout: 180000 })
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: THR })
  await page.evaluate(() => { const g = window.__g; g.start(); g.skipCountdown(); g.autopilot(true); g.autoBurn(true) })
  await page.waitForTimeout(WARM * 1000)
  await page.evaluate(() => { window.__rec = true })
  await page.waitForTimeout(SECS * 1000)
  const r = await page.evaluate(() => { const a = window.__cpu.slice().sort((x, y) => x - y), q = (k) => a[Math.min(a.length - 1, Math.floor(a.length * k))]; return { n: a.length, med: q(0.5), p90: q(0.9), p99: q(0.99), st: window.__g.stats() } })
  console.log(`${c.padEnd(12)} ×${THR} CPU: ${r.n} frames in ${SECS}s | rAF median ${r.med.toFixed(1)} ms, p90 ${r.p90.toFixed(1)}, p99 ${r.p99.toFixed(1)} | mach ${r.st.mach} calls ${r.st.calls} tier ${r.st.tier}`)
  await b.close()
}
