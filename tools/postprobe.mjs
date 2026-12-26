// What each top-level object costs on a frozen frame (SwiftShader, LOW): hidden one at a time, the frame timed.
//     node tools/objprobe.mjs 4498 neon
import { chromium } from 'playwright-core'
import { calm } from './loadguard.mjs'
const port = process.argv[2] ?? '4498', courses = (process.argv[3] ?? 'neon').split(',')
const W = +(process.env.W ?? 1920), H = +(process.env.H ?? 1080), SW = process.env.SW !== '0'
for (const c of courses) {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--ignore-gpu-blocklist', ...(SW ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-gl=angle'])] })
  await calm()
  const p = await (await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })).newPage()
  await p.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.__freeze = false; window.requestAnimationFrame = (cb) => window.__freeze ? 0 : raf(cb) })
  await p.goto(`http://localhost:${port}/?course=${c}&q=low&fixed=1&nonet`)
  await p.waitForFunction('window.__g && window.__g.ready', null, { timeout: 180000 })
  await p.evaluate(async () => { const g = window.__g; g.start(); g.skipCountdown(); g.autopilot(true); g.hold(true); g.fastSim(8); g.snapCam(); g.hold(false); await new Promise((r) => setTimeout(r, 2500)); g.hold(true); await new Promise((r) => setTimeout(r, 300)); window.__freeze = true })
  const meas = () => p.evaluate((sw) => { const g = window.__g, gl = g.renderer.getContext(), px = new Uint8Array(4); let best = 1e9; const N = sw ? 2 : 20; for (let r = 0; r < 3; r++) { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t = performance.now(); for (let i = 0; i < N; i++) (g.drawFrame ?? g.draw)(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); best = Math.min(best, (performance.now() - t) / N) } return best }, SW)
  const grab = () => p.evaluate(() => { const g = window.__g, gl = g.renderer.getContext(); (g.drawFrame ?? g.draw)(); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, a = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a); let s = 0; for (let i = 0; i < a.length; i += 97) s = (s * 31 + a[i]) >>> 0; window.__ref = window.__ref ?? a; let diff = 0, big = 0; const R = window.__ref; for (let i = 0; i < a.length; i += 4) { const d = Math.abs(a[i] - R[i]) + Math.abs(a[i + 1] - R[i + 1]) + Math.abs(a[i + 2] - R[i + 2]); if (d > 6) diff++; if (d > 60) big++ } return { diffPct: +(100 * diff / (w * h)).toFixed(3), bigPct: +(100 * big / (w * h)).toFixed(3) } })
  await p.evaluate(() => { const u = window.__g.post.final.uniforms; u.uGrain.value = 0 })
  const draw1 = () => p.evaluate(() => { const g = window.__g; (g.drawFrame ?? g.draw)() })
  // Scene vs post: the frozen frame with the scene hidden (post only), with a trivial final pass, and the render scale.
  const mode = (m) => p.evaluate((m) => {
    const g = window.__g, mt = g.post.final.material
    mt.userData.__f ??= mt.fragmentShader; mt.fragmentShader = mt.userData.__f; g.scene.visible = true
    if (m === 'post') g.scene.visible = false
    if (m === 'trivial') mt.fragmentShader = 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tDiffuse, vUv); }'
    // (The split build: the lens pass too — 'nolens' disables it, so the grade reads the scene directly.)
    if (g.post.lens) { g.post.lens.enabled = m !== 'nolens' && m !== 'trivial' }
    mt.needsUpdate = true; (g.drawFrame ?? g.draw)(); return g.post.renderScale
  }, m)
  const out = {}; let sc = 0
  for (let rep = 0; rep < 2; rep++) for (const m of ['base', 'post', 'nolens', 'trivial']) { sc = await mode(m); (out[m] ??= []).push(await meas()) }
  await mode('base')
  const f = (a) => Math.min(...a).toFixed(1)
  console.log(`${c.padEnd(12)} ${W}x${H} scale ${sc.toFixed(2)} | frame ${f(out.base)} ms | post only (scene hidden) ${f(out.post)} | lens off ${f(out.nolens)} | lens off + grade trivial ${f(out.trivial)}`)
  await b.close()
}
