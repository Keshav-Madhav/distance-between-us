// Same-page A/B: what the world's fog and sky colour cost (each stubbed out in every ShaderMaterial). Was: two draw-order levers on a frozen frame: (1) the sky drawn after the solid world (not first), (2) the
// world-cut discard stripped from every shader (early depth rejection back). Times each (SwiftShader, LOW) and diffs the
// pixels against the original.     node tools/ordertest.mjs 4498 neon,sprint
import { chromium } from 'playwright-core'
import { calm } from './loadguard.mjs'
const port = process.argv[2] ?? '4498', courses = (process.argv[3] ?? 'neon').split(',')
const W = 1920, H = 1080, SW = process.env.SW !== '0'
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
  const base = await meas()
  const patch = (from, to) => p.evaluate(([from, to]) => { const g = window.__g; let n = 0; g.scene.traverse((o) => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) { if (m.isShaderMaterial && m.fragmentShader.includes(from)) { m.userData.__f = m.userData.__f ?? m.fragmentShader; m.fragmentShader = m.fragmentShader.split(from).join(to); m.needsUpdate = true; n++ } } }); return n }, [from, to])
  const restore = () => p.evaluate(() => { window.__g.scene.traverse((o) => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) if (m.userData && m.userData.__f) { m.fragmentShader = m.userData.__f; delete m.userData.__f; m.needsUpdate = true } }) })
  const draw1 = () => p.evaluate(() => { const g = window.__g; (g.drawFrame ?? g.draw)() })
  const n1 = await patch('vec3 applyFog(vec3 col, vec3 wpos) {', 'vec3 applyFog(vec3 col, vec3 wpos) { return col;'); await draw1(); const noFog = await meas(); await restore(); await draw1()
  const n2 = await patch('vec3 skyColor(vec3 d) {', 'vec3 skyColor(vec3 d) { return vec3(0.4, 0.5, 0.7);'); await draw1(); const noSkyCol = await meas(); await restore(); await draw1()
  const n3 = await patch('float seed = vMeta.x, style = vMeta.y, flags = vMeta.z;', 'gl_FragColor = vec4(0.04, 0.04, 0.07, 1.0); return; float seed = vMeta.x, style = vMeta.y, flags = vMeta.z;'); await draw1(); const flatTowers = await meas(); await restore(); await draw1()
  const base2 = await meas()
  const bm = Math.min(base, base2)
  console.log(`${c.padEnd(12)} base ${bm.toFixed(0)} ms | applyFog→nothing in ${n1} shaders: ${noFog.toFixed(0)} (${(noFog - bm).toFixed(0)}) | skyColor→const in ${n2}: ${noSkyCol.toFixed(0)} (${(noSkyCol - bm).toFixed(0)}) | towers flat colour in ${n3}: ${flatTowers.toFixed(0)} (${(flatTowers - bm).toFixed(0)})`)
  await b.close()
}
