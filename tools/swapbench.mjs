// Moving between races, timed: finish a race (fast-simulated), sit on the results while NEXT COURSE pre-boots, press it,
// and record the tab's frame gaps (a rAF loop on the top page — the whole tab's main thread) and long tasks (with the
// iframes') from the results appearing to a few seconds into the next race.
//   node tools/swapbench.mjs 5417 sprint        (WAIT=7 s on the results, AFTER=6 s after the press)
import { chromium } from 'playwright-core'
import { calm } from './loadguard.mjs'
const [port = '5417', course = 'sprint'] = process.argv.slice(2)
const WAIT = +(process.env.WAIT ?? 7), AFTER = +(process.env.AFTER ?? 6)
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-gl=angle', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] })
await calm()
const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage()
await p.addInitScript(() => {
  if (window.parent !== window) return
  window.__ft = []; window.__lt = []; window.__mark = []
  let last = performance.now()
  const loop = (t) => { window.__ft.push([t, t - last]); last = t; requestAnimationFrame(loop) }
  requestAnimationFrame(loop)
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push([e.startTime, e.duration, e.attribution?.[0]?.containerType ?? '']) }).observe({ type: 'longtask', buffered: true }) } catch {}
})
await p.goto(`http://localhost:${port}/?course=${course}&nonet${process.env.EXTRA ? "&" + process.env.EXTRA : ""}`)
await p.waitForFunction('window.__g && window.__g.ready', null, { timeout: 180000 })
await p.evaluate(() => { const g = window.__g; g.start(); g.autopilot(true); g.autoBurn(true); g.skipCountdown(); g.fastSim(120) })
// (From the line: the post-finish camera's frames count too.)
await p.waitForFunction(() => window.__g.race.racers[0].finished, null, { timeout: 180000 })
const tFin = await p.evaluate(() => performance.now())
await p.waitForFunction(() => !document.querySelector('#over').classList.contains('hide'), null, { timeout: 180000 })
const tRes = await p.evaluate(() => performance.now())
await p.waitForTimeout(WAIT * 1000)
// The pre-booting frame's own boot steps, put on the top page's clock (each document's timeOrigin differs).
const top0 = await p.evaluate(() => performance.timeOrigin)
for (const fr of p.frames()) {
  if (fr === p.mainFrame()) continue
  const bt = await fr.evaluate(() => ({ o: performance.timeOrigin, b: window.__boot ?? null })).catch(() => null)
  if (!bt || !bt.b) continue
  const off = bt.o - top0, steps = []
  for (let i = 1; i < bt.b.length; i++) { const d = bt.b[i][1] - bt.b[i - 1][1]; if (d > 25) steps.push(`${bt.b[i][0]} ${Math.round(d)}ms@${Math.round(bt.b[i - 1][1] + off - tFin)}`) }
  console.log(`  pre-boot steps over 25 ms (step, length, start after the line): ${steps.join(' | ')}`)
}
if (process.env.TRACE) await b.startTracing(p, { path: process.env.TRACE, categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'gpu', 'v8.execute'] })
const tClick = await p.evaluate(() => { document.querySelector('#b-next').click(); return performance.now() })
await p.waitForTimeout(200)
if (process.env.TRACE) { await p.waitForTimeout(1300); await b.stopTracing() }
await p.waitForTimeout(AFTER * 1000)
const r = await p.evaluate(([tRes, tClick, AFTER, tFin]) => {
  const ft = window.__ft, lt = window.__lt
  const win = (a, z) => { const f = ft.filter(([t]) => t >= a && t < z).map(([, d]) => d); f.sort((x, y) => y - x); return { n: f.length, max: f[0] ?? 0, over50: f.filter((d) => d > 50).length, over100: f.filter((d) => d > 100).length, sumOver33: f.filter((d) => d > 33).reduce((s, d) => s + d, 0), top: f.slice(0, 6).map((d) => Math.round(d)) } }
  const lts = (a, z) => lt.filter(([t]) => t >= a && t < z).map(([t, d, c]) => `${Math.round(t - a)}ms+${Math.round(d)}${c ? '(' + c + ')' : ''}`)
  const frames = [...document.querySelectorAll('iframe')].map((f) => f.src.match(/course=([^&]+)/)?.[1] + ':' + f.style.opacity)
  return { finish: win(tFin, tRes), results: win(tRes, tClick), after: win(tClick, tClick + AFTER * 1000), ltRes: lts(tRes, tClick).slice(0, 12), ltAfter: lts(tClick, tClick + AFTER * 1000).slice(0, 16), frames }
}, [tRes, tClick, AFTER, tFin])
console.log(`${course} → next | finish → card: ${JSON.stringify(r.finish)}\n on the results (${WAIT}s): ${JSON.stringify(r.results)}\n  long tasks: ${r.ltRes.join(' ')}\n after NEXT (${AFTER}s): ${JSON.stringify(r.after)}\n  long tasks: ${r.ltAfter.join(' ')}\n  frames: ${r.frames.join(' ')}`)
await b.close()
