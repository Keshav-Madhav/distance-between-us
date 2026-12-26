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
  // Every visible child of the world's group (index ≥ 5) and of the scene, with its triangles and draw count.
  const list = await p.evaluate((sub) => {
    const g = window.__g, out = []
    const stat = (o) => { let tri = 0, calls = 0; o.traverseVisible((m) => { if (!m.isMesh && !m.isPoints && !m.isLine) return; const geo = m.geometry, n = geo.index ? geo.index.count : (geo.attributes.position?.count ?? 0); const inst = m.isInstancedMesh ? m.count : (geo.instanceCount ?? 1); tri += (n / 3) * (Number.isFinite(inst) ? inst : 1); calls++ }); return { tri, calls } }
    const nm = (o) => { let s = o.name || o.type; o.traverse((m) => { if (s.length < 40 && m.material && !m.__seen) { m.__seen = 1; const mt = Array.isArray(m.material) ? m.material[0] : m.material; s += ' ' + (mt.name || mt.type) } }); return s.slice(0, 60) }
    if (sub) { g.world.group.children[sub].children.forEach((o, i) => { if (o.visible) { const s = stat(o); if (s.calls) out.push({ where: 'sub', i, name: nm(o) + ' ' + (o.material?.defines ? Object.keys(o.material.defines).join(',') : '') + ' ro' + o.renderOrder + (o.material?.transparent ? ' T' : ''), ...s }) } }); return out }
    g.world.group.children.forEach((o, i) => { if (o.visible && i >= 0) { const s = stat(o); if (s.calls) out.push({ where: 'world', i, name: nm(o), ...s }) } })
    g.scene.children.forEach((o, i) => { if (o.visible && o !== g.world.group) { const s = stat(o); if (s.calls) out.push({ where: 'scene', i, name: nm(o), ...s }) } })
    return out
  }, process.env.SUB ? +process.env.SUB : 0)
  const res = []
  const base = await meas()
  for (const it of list) {
    const b0 = await meas()
    await p.evaluate(([w, i, sub]) => { const g = window.__g, o = (w === 'world' ? g.world.group : w === 'sub' ? g.world.group.children[sub] : g.scene).children[i]; o.visible = false }, [it.where, it.i, +(process.env.SUB ?? 0)])
    const t = await meas()
    await p.evaluate(([w, i, sub]) => { const g = window.__g, o = (w === 'world' ? g.world.group : w === 'sub' ? g.world.group.children[sub] : g.scene).children[i]; o.visible = true }, [it.where, it.i, +(process.env.SUB ?? 0)])
    const b1 = await meas()
    res.push({ ...it, save: Math.min(b0, b1) - t, b0, b1 })
  }
  const base2 = await meas(), bm = Math.min(base, base2)
  res.sort((a, b) => b.save - a.save)
  console.log(`${c}: base ${bm.toFixed(0)} ms (${base.toFixed(0)} / ${base2.toFixed(0)})`)
  for (const r of res.slice(0, +(process.env.TOP ?? 14))) console.log(`  ${r.save.toFixed(1).padStart(6)} ms (of ${r.b0.toFixed(0)}/${r.b1.toFixed(0)})  ${r.where}[${r.i}]  ${(r.tri / 1000).toFixed(0).padStart(5)}k tri ${String(r.calls).padStart(4)} calls  ${r.name}`)
  await b.close()
}
