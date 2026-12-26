// Garbage collection during racing: every minor (scavenge) and major GC's pause over SECS seconds of an autopilot race on
// LOW, CPU throttled THR× (a weak laptop's stand-in) — what the garbage costs, in frames.
//   node tools/gcprobe.mjs 4417 sprint,neon        (THR=4 WARM=6 SECS=10 Q=low)
import { chromium } from 'playwright-core'
import { calm } from './loadguard.mjs'
const port = process.argv[2] ?? '4417', courses = (process.argv[3] ?? 'sprint').split(',')
const THR = +(process.env.THR ?? 4), WARM = +(process.env.WARM ?? 6), SECS = +(process.env.SECS ?? 10), Q = process.env.Q ?? 'low'
for (const c of courses) {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-gl=angle', '--ignore-gpu-blocklist'] })
  await calm()
  const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage()
  await page.goto(`http://localhost:${port}/?course=${c}&q=${Q}&nonet`)
  await page.waitForFunction('window.__g && window.__g.ready', null, { timeout: 180000 })
  const cdp = await page.context().newCDPSession(page)
  await page.evaluate(() => { const g = window.__g; g.start(); g.skipCountdown(); g.autopilot(true); g.autoBurn(true) })
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: THR })
  await page.waitForTimeout(WARM * 1000)
  const events = []
  cdp.on('Tracing.dataCollected', (e) => { for (const ev of e.value) events.push(ev) })
  const done = new Promise((r) => cdp.once('Tracing.tracingComplete', r))
  await cdp.send('Tracing.start', { categories: 'v8,disabled-by-default-v8.gc,devtools.timeline', transferMode: 'ReportEvents' })
  await page.waitForTimeout(SECS * 1000)
  await cdp.send('Tracing.end'); await done
  const pick = (re) => events.filter((e) => re.test(e.name) && e.ph === 'X' && e.dur > 0).map((e) => e.dur / 1000)
  const minor = pick(/^(MinorGC|V8\.GCScavenger|ScavengeGC)$/), major = pick(/^(MajorGC|V8\.GCFinalizeMC|V8\.GCMarkCompactor)$/)
  const fmt = (a) => a.length ? `${a.length} (${(a.length / SECS).toFixed(2)}/s), median ${a.sort((x, y) => x - y)[a.length >> 1].toFixed(1)} ms, max ${a[a.length - 1].toFixed(1)} ms, total ${a.reduce((s, x) => s + x, 0).toFixed(0)} ms` : '0'
  console.log(`${c} ×${THR}: minor GC ${fmt(minor)} | major ${fmt(major)}`)
  await b.close()
}
