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
  // The final pass's parts compiled out (a constant-false branch: dead code, its registers gone too), one at a time
  // and all together, on the frozen frame.
  const CUT = {
    jet: ['if (uJetK > 0.0) {', 'if (false) {'],
    blur: ['if (amt < 0.0012) {', 'if (true) {'],
    fxaa: ['if (uFxaa > 0.5) c = fxaa(uv);', 'if (false) c = fxaa(uv);'],
    sharpen: ['if (shW > 0.001) {', 'if (false) {'],
    nanGuard: ['if (any(isnan(c)) || any(isinf(c))) {', 'if (false) {'],
    streaks: ['if (uStreak > 0.004 && r > mix(0.6, 0.47, uStreak)) {', 'if (false) {'],
    haze: ['uv.x += haze * 0.0016', 'uv.x += 0.0 * haze * 0.0016'],
  }
  const set = (keys) => p.evaluate(([keys, CUT]) => {
    const g = window.__g, mt = g.post.final.material
    mt.userData.__f ??= mt.fragmentShader; let f = mt.userData.__f, miss = []
    for (const k of keys) { const [a, b] = CUT[k]; if (!f.includes(a)) miss.push(k); f = f.split(a).join(b) }
    mt.fragmentShader = f; mt.needsUpdate = true; (g.drawFrame ?? g.draw)(); return miss
  }, [keys, CUT])
  const tests = process.env.COMBOS ? [['base', []], ...process.env.COMBOS.split(';').map((x) => [x, x.split('+')]), ['all', Object.keys(CUT)], ['trivial', null]] : [['base', []], ...Object.keys(CUT).map((k) => [k, [k]]), ['all', Object.keys(CUT)], ['trivial', null]]
  const out = {}
  for (let rep = 0; rep < +(process.env.REPS ?? 2); rep++) for (const [n, keys] of tests) {
    if (keys) { const miss = await set(keys); if (miss.length) console.log('no match', miss) }
    else await p.evaluate(() => { const g = window.__g, mt = g.post.final.material; mt.fragmentShader = 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tDiffuse, vUv); }'; mt.needsUpdate = true; (g.drawFrame ?? g.draw)() })
    ;(out[n] ??= []).push(await meas())
  }
  await set([])
  const f = (a) => Math.min(...a)
  console.log(`${c.padEnd(12)} ` + tests.map(([n]) => `${n} ${f(out[n]).toFixed(2)}`).join(' | '))
  await b.close()
}
