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
  // The final pass split in two at the bloom: A (the lens — distortion, blur, fringe, sharpen, NaN guard) writes the HDR
  // image, B (bloom, streaks, flash, tone, grade, vignette, grain, bars) reads it once. Same picture (to the packed
  // target's precision); timed against the one-pass original, and the pixels compared.
  await p.evaluate(() => { const u = window.__g.post.final.uniforms; if (u.uGrain) u.uGrain.value = 0 })
  const toggle = (on) => p.evaluate((on) => {
    const g = window.__g, P = g.post, fin = P.final, mt = fin.material
    mt.userData.__f ??= mt.fragmentShader
    const F = mt.userData.__f
    const S0 = '      // Heat haze: a shimmer low in the frame', S1 = '      // The bloom, over the scene'
    if (!F.includes(S0) || !F.includes(S1)) return 'no anchor'
    if (on && !P.__A) {
      const A = F.slice(0, F.indexOf(S1)) + '      gl_FragColor = vec4(c, 1.0);\n    }'
      const B = F.slice(0, F.indexOf(S0)) + '      vec2 uv = vUv; vec3 c = texture2D(tDiffuse, vUv).rgb;\n' + F.slice(F.indexOf(S1))
      const mA = mt.clone(); mA.uniforms = mt.uniforms; mA.fragmentShader = A; mA.needsUpdate = true
      const pa = new fin.constructor(mA); P.__A = pa; P.__B = B
      P.composer.insertPass(pa, P.composer.passes.indexOf(fin))
      mt.fragmentShader = B; mt.needsUpdate = true
    } else if (!on && P.__A) {
      P.composer.removePass(P.__A); P.__A = null; mt.fragmentShader = F; mt.needsUpdate = true
    }
    // (B reads A's output at full size: no corner scale there.)
    ;(g.drawFrame ?? g.draw)(); return 'ok'
  }, on)
  const grab2 = () => p.evaluate(() => { const g = window.__g, gl = g.renderer.getContext(); (g.drawFrame ?? g.draw)(); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, a = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a); let s = 0, big = 0, n = 0; const ref = window.__ref; if (!ref) { window.__ref = a; return null } for (let i = 0; i < a.length; i += 16) { const d = Math.abs(a[i] - ref[i]) + Math.abs(a[i + 1] - ref[i + 1]) + Math.abs(a[i + 2] - ref[i + 2]); s += d; if (d > 12) big++; n++ } return { mean: s / n / 3, bigPct: big / n * 100 } })
  const out = { one: [], two: [] }
  console.log('toggle', await toggle(false)); await grab2()
  for (let rep = 0; rep < +(process.env.REPS ?? 3); rep++) { await toggle(false); out.one.push(await meas()); await toggle(true); out.two.push(await meas()) }
  const diff = await grab2()
  await toggle(false)
  const f = (a) => Math.min(...a).toFixed(2)
  console.log(`${c.padEnd(12)} one pass ${f(out.one)} ms | split in two ${f(out.two)} ms | pixels vs one pass: mean ${diff.mean.toFixed(3)}/255, ${diff.bigPct.toFixed(3)}% off by >12  (${JSON.stringify(out)})`)
  await b.close()
}
