// A frozen race frame's GPU time per course on LOW — the weak laptop's stand-in: this GPU at 5120×2880 (W, H) — best of
// three batches of 20 synced redraws; the draw calls and triangles.     node tools/frameprobe.mjs 4417 sprint,neon
//   (W=5120 H=2880 Q=low; SW=1: SwiftShader at 1920×1080 instead)
import { chromium } from 'playwright-core'
import { calm } from './loadguard.mjs'
const port = process.argv[2] ?? '4417', courses = (process.argv[3] ?? 'sprint').split(',')
const SW = process.env.SW === '1', W = +(process.env.W ?? (SW ? 1920 : 5120)), H = +(process.env.H ?? (SW ? 1080 : 2880)), Q = process.env.Q ?? 'low'
for (const c of courses) {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--ignore-gpu-blocklist', ...(SW ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-gl=angle'])] })
  await calm()
  const p = await (await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })).newPage()
  await p.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.__freeze = false; window.requestAnimationFrame = (cb) => window.__freeze ? 0 : raf(cb) })
  try {
    await p.goto(`http://localhost:${port}/?course=${c}&q=${Q}&fixed=1&nonet`)
    await p.waitForFunction('window.__g && window.__g.ready', null, { timeout: 240000 })
    await p.evaluate(async () => { const g = window.__g; g.start(); g.skipCountdown(); g.autopilot(true); g.hold(true); g.fastSim(8); g.snapCam(); g.hold(false); await new Promise((r) => setTimeout(r, 2500)); g.hold(true); await new Promise((r) => setTimeout(r, 600)); window.__freeze = true })
    // OFF=js: run before timing (an ablation, e.g. OFF='g.post.space.enabled = false').
    if (process.env.OFF) await p.evaluate((js) => { const g = window.__g; new Function('g', js)(g) }, process.env.OFF)
    // AB='jsA|jsB': the two set alternately on this same frozen frame, each timed three times (A B A B A B).
    if (process.env.AB) {
      const [ja, jb] = process.env.AB.split('|'), res = { A: [], B: [] }
      const t1 = () => p.evaluate((sw) => { const g = window.__g, gl = g.renderer.getContext(), px = new Uint8Array(4), draw = () => (g.drawFrame ?? g.draw)(); let best = 1e9; const N = sw ? 2 : 20; for (let k = 0; k < 3; k++) { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t = performance.now(); for (let i = 0; i < N; i++) draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); best = Math.min(best, (performance.now() - t) / N) } return best }, SW)
      for (let rep = 0; rep < 3; rep++) for (const [kk, js] of [['A', ja], ['B', jb]]) { await p.evaluate((js) => { const g = window.__g; new Function('g', js)(g); (g.drawFrame ?? g.draw)() }, js); res[kk].push(await t1()) }
      if (process.env.SHOT) for (const [kk, js] of [['A', ja], ['B', jb]]) { await p.evaluate((js) => { const g = window.__g; new Function('g', js)(g); (g.drawFrame ?? g.draw)() }, js); await p.screenshot({ path: `${process.env.SHOT}-${c}-${kk}.png` }) }
      const f = (a) => a.map((x) => x.toFixed(2)).join('/')
      console.log(`${c.padEnd(12)} A ${f(res.A)} ms | B ${f(res.B)} ms`)
      await b.close(); continue
    }
    const r = await p.evaluate((sw) => {
      const g = window.__g, gl = g.renderer.getContext(), px = new Uint8Array(4), draw = () => (g.drawFrame ?? g.draw)()
      let best = 1e9; const N = sw ? 2 : 20
      for (let k = 0; k < 3; k++) { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t = performance.now(); for (let i = 0; i < N; i++) draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); best = Math.min(best, (performance.now() - t) / N) }
      const st = g.stats(); return { ms: best, calls: st.calls, tris: st.tris, scale: st.scale, px: st.px }
    }, SW)
    if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}-${c}.png` })
    console.log(`${c.padEnd(12)} ${r.ms.toFixed(2)} ms | calls ${r.calls} tris ${(r.tris / 1e6).toFixed(2)}M | ${r.px.join('×')} scale ${r.scale}`)
  } catch (e) { console.log(`${c.padEnd(12)} FAILED ${String(e).slice(0, 120)}`) }
  await b.close()
}
