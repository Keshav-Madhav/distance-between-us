// Garbage made per second of racing, and where: a sampling heap profile (collected objects included) over SECS seconds
// of an autopilot race after WARM, its sites ranked by bytes. Garbage is the weak device's stutter: each minor GC
// is a pause, and a busy frame plus a pause is a dropped frame.
//   node tools/allocprobe.mjs 4417 sprint,neon        (WARM=6 SECS=8 Q=low TOP=25; NOINLINE=1: each site its own function)
import { chromium } from 'playwright-core'
import { calm } from './loadguard.mjs'
const port = process.argv[2] ?? '4417', courses = (process.argv[3] ?? 'sprint').split(',')
const WARM = +(process.env.WARM ?? 6), SECS = +(process.env.SECS ?? 8), Q = process.env.Q ?? 'low', TOP = +(process.env.TOP ?? 25)
for (const c of courses) {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-gl=angle', '--ignore-gpu-blocklist', ...(process.env.NOINLINE ? ['--js-flags=--no-turbo-inlining --no-maglev-inlining'] : [])] })
  await calm()
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage()
  await page.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.__fr = 0; window.requestAnimationFrame = (cb) => raf((t) => { window.__fr++; cb(t) }) })
  await page.goto(`http://localhost:${port}/?course=${c}&q=${Q}&nonet`)
  await page.waitForFunction('window.__g && window.__g.ready', null, { timeout: 180000 })
  const cdp = await page.context().newCDPSession(page)
  await page.evaluate(() => { const g = window.__g; g.start(); g.skipCountdown(); g.autopilot(true); g.autoBurn(true) })
  await page.waitForTimeout(WARM * 1000)
  await cdp.send('HeapProfiler.enable')
  await cdp.send('HeapProfiler.startSampling', { samplingInterval: 4096, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true })
  const f0 = await page.evaluate(() => window.__fr)
  await page.waitForTimeout(SECS * 1000)
  const { profile } = await cdp.send('HeapProfiler.stopSampling')
  const st = await page.evaluate(() => ({ ...window.__g.stats(), frame: window.__fr }))
  const sites = new Map()
  let total = 0
  const walk = (n, stack) => {
    const cf = n.callFrame, name = `${cf.functionName || '(anon)'} ${(cf.url.split('/').pop() || '').split('?')[0]}:${cf.lineNumber + 1}`
    const self = n.selfSize
    if (self > 0) { total += self; const s = sites.get(name) ?? { b: 0, up: stack.slice(-3).join(' < ') }; s.b += self; sites.set(name, s) }
    for (const k of n.children) walk(k, [...stack, `${cf.functionName || '(anon)'}:${cf.lineNumber + 1}`])
  }
  walk(profile.head, [])
  const fr = st.frame != null ? st.frame - f0 : null
  console.log(`${c}: ${(total / 1024 / 1024 / SECS).toFixed(2)} MB/s of allocations${fr ? `, ${(total / fr / 1024).toFixed(1)} KB a frame (${fr} frames)` : ''} | mach ${st.mach} tier ${st.tier}`)
  for (const [k, v] of [...sites].sort((a, b) => b[1].b - a[1].b).slice(0, TOP)) console.log(`  ${(v.b / 1024 / SECS).toFixed(0).padStart(6)} KB/s  ${k}   [${v.up}]`)
  await b.close()
}
