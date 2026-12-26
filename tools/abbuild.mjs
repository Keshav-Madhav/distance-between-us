// The same frozen frame on two builds (ports): the frame timed, and the pixels compared (sampled).
//     SW=0 W=5120 H=2880 node tools/abbuild.mjs 4498,4499 sprint,neon
import { chromium } from 'playwright-core'
import { calm } from './loadguard.mjs'
const ports = (process.argv[2] ?? '4498,4499').split(','), courses = (process.argv[3] ?? 'neon').split(',')
const W = +(process.env.W ?? 1920), H = +(process.env.H ?? 1080), SW = process.env.SW !== '0'
const R = []
for (const c of courses) for (const port of ports) {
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
  await p.evaluate(() => { const u = window.__g.post.final.uniforms; if (u.uGrain) u.uGrain.value = 0 })
  const t = []; for (let r = 0; r < +(process.env.REPS ?? 3); r++) t.push(await meas())
  const px = await p.evaluate(() => { const g = window.__g, gl = g.renderer.getContext(); (g.drawFrame ?? g.draw)(); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, a = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a); const o = []; for (let k = 0; k < a.length; k += 4 * 7) o.push(a[k], a[k + 1], a[k + 2]); return o })
  R.push({ port, c, ms: Math.min(...t), px })
  await b.close()
}

for (const c of courses) {
  const rs = R.filter((r) => r.c === c), a = rs[0], line = rs.map((r) => `${r.port} ${r.ms.toFixed(2)} ms`).join(' | ')
  const diffs = rs.slice(1).map((r) => { let s = 0, big = 0; const n = Math.min(a.px.length, r.px.length); for (let k = 0; k < n; k += 3) { const d = Math.abs(a.px[k] - r.px[k]) + Math.abs(a.px[k + 1] - r.px[k + 1]) + Math.abs(a.px[k + 2] - r.px[k + 2]); s += d; if (d > 12) big++ } return `vs ${a.port}: mean ${(s / (n / 3) / 3).toFixed(3)}/255, ${(big / (n / 3) * 100).toFixed(3)}% >12` })
  console.log(`${c.padEnd(12)} ${W}x${H} ${SW ? 'SwiftShader' : 'GPU'} | ${line} | ${diffs.join(' ')}`)
}
