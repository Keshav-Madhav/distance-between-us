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
  // The near city mesh (world.group's 'city' → its child 3, CITY_LOW facades): where its cost goes.
  const cityIdx = await p.evaluate(() => window.__g.world.group.children.findIndex((o) => o.name === 'city'))
  const setMode = (mode) => p.evaluate(([ci, mode]) => {
    const g = window.__g, m = g.world.group.children[ci].children[3], mt = m.material
    mt.userData.__v ??= mt.vertexShader; mt.userData.__f ??= mt.fragmentShader
    mt.vertexShader = mt.userData.__v; mt.fragmentShader = mt.userData.__f; m.visible = true
    if (mode === 'flat') mt.fragmentShader = mt.fragmentShader.replace(/void main\(\) \{/, 'void main() { gl_FragColor = vec4(0.04, 0.04, 0.07, 1.0); return;')
    if (mode === 'clip') mt.vertexShader = mt.vertexShader.replace(/gl_Position = projectionMatrix \* viewMatrix \* vec4\(w, 1.0\);/, 'gl_Position = vec4(2.0, 2.0, 2.0, 1.0);')
    if (mode === 'hide') m.visible = false
    mt.needsUpdate = true; (g.drawFrame ?? g.draw)()
    return [m.count, m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count]
  }, [cityIdx, mode])
  const out = {}
  for (let rep = 0; rep < 2; rep++) for (const mode of ['base', 'flat', 'clip', 'hide']) { const info = await setMode(mode); const t = await meas(); (out[mode] ??= []).push(t); out.info = info }
  await setMode('base')
  // How many times the mesh's fragments are shaded per covered pixel, as drawn (instance order, depth-tested).
  const od = await p.evaluate((ci) => {
    const g = window.__g, gl = g.renderer.getContext(), m = g.world.group.children[ci].children[3], mt = m.material
    const f0 = mt.fragmentShader
    mt.fragmentShader = f0.replace(/void main\(\) \{/, 'void main() { gl_FragColor = vec4(1.0 / 255.0, 0.0, 0.0, 1.0); return;'); mt.blending = THREE_ADD; mt.transparent = false
    return null
  }, cityIdx).catch(() => null)
  const f = (a) => Math.min(...a).toFixed(0)
  console.log(`${c}: near city mesh ${out.info[0]} instances × ${out.info[1] / 3} tris | base ${f(out.base)} | flat shader ${f(out.flat)} | all clipped ${f(out.clip)} | hidden ${f(out.hide)}  (ms; runs ${JSON.stringify(out).slice(0, 200)})`)
  await b.close()
}
