// What bounds LOW on a weak GPU: one frozen race frame per course on SwiftShader (a stand-in for a weak integrated GPU),
// timed at the tier's own pixel ratio and at smaller ones (pixel-bound or not), with the scene off (the post alone),
// plus draw calls and triangles.     node tools/lowprobe.mjs 5417 sprint,neon     (Q=low W=1920 H=1080 T=8)
import { chromium } from 'playwright-core'
import { calm } from './loadguard.mjs'
const port = process.argv[2] ?? '5417', courses = (process.argv[3] ?? 'sprint').split(',')
const Q = process.env.Q ?? 'low', W = +(process.env.W ?? 1920), H = +(process.env.H ?? 1080)
for (const c of courses) {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  await calm()
  const p = await (await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })).newPage()
  await p.addInitScript((T) => { window.__T = T }, process.env.T ?? '8')
  await p.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.__freeze = false; window.requestAnimationFrame = (cb) => window.__freeze ? 0 : raf(cb) })
  await p.goto(`http://localhost:${port}/?course=${c}&q=${Q}&fixed=1&nonet`)
  await p.waitForFunction('window.__g && window.__g.ready', null, { timeout: 180000 })
  await p.evaluate(async () => { const g = window.__g; g.start(); g.skipCountdown(); g.autopilot(true); g.hold(true); g.fastSim(+(window.__T ?? 8)); g.snapCam(); g.hold(false); await new Promise((r) => setTimeout(r, 2500)); g.hold(true); await new Promise((r) => setTimeout(r, 300)); window.__freeze = true })
  const meas = () => p.evaluate(() => {
    const g = window.__g, gl = g.renderer.getContext(), px = new Uint8Array(4)
    let best = 1e9
    for (let r = 0; r < 3; r++) { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t = performance.now(); for (let i = 0; i < 2; i++) (g.drawFrame ?? g.draw)(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); best = Math.min(best, (performance.now() - t) / 2) }
    return best
  })
  const setPr = (pr) => p.evaluate((pr) => { const g = window.__g; g.renderer.setPixelRatio(pr); g.renderer.setSize(innerWidth, innerHeight, false); g.post.setSize(innerWidth, innerHeight, pr) }, pr)
  const info = await p.evaluate(() => { const g = window.__g; (g.drawFrame ?? g.draw)(); const i = g.renderer.info.render; return { calls: i.calls, tris: Math.round(i.triangles / 1000), pr: g.renderer.getPixelRatio(), dpr: devicePixelRatio } })
  const pr0 = info.pr
  const base = await meas()
  await setPr(pr0 * 0.667); const r67 = await meas()
  await setPr(pr0 * 0.5); const r50 = await meas()
  await setPr(pr0)
  await p.evaluate(() => { window.__g.scene.visible = false }); const post = await meas(); await p.evaluate(() => { window.__g.scene.visible = true })
  const base2 = await meas()
  const bm = Math.min(base, base2)
  console.log(`${c.padEnd(12)} pr ${pr0.toFixed(2)}  frame ${bm.toFixed(0)} ms | ×0.67 res ${r67.toFixed(0)} (${(100 * r67 / bm).toFixed(0)}%) | ×0.5 res ${r50.toFixed(0)} (${(100 * r50 / bm).toFixed(0)}%) | post-only ${post.toFixed(0)} | calls ${info.calls} tris ${info.tris}k`)
  await b.close()
}
