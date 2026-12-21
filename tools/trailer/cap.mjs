// DBU trailer footage, frame-exact. The page's rAF and performance.now run on a virtual clock, so every clip is a
// smooth 60 fps of game time whatever the machine is doing, and slow motion is real (the sim steps at 60 Hz, the
// renderer interpolates between steps, so a 2 ms tick draws a new in-between frame).
//
//   node cap.mjs <port> <shots.mjs> <outdir> [name,name...] [--preview] [--sheet]
//
// A shot (shots.mjs exports an array):
//   name, q: 'course=neon'             URL query (q=ultra and fixed=1 are added)
//   ls: { key: value }                 extra localStorage
//   inputs: 'neon'                     an ideal run, tools/optruns/solver/runs/<x>-ideal.json (or a path)
//   setup: 'js'                        once, after boot (g = __g, IN = inputs or null)
//   warm: s                            game seconds run before the first frame (normal speed)
//   dur: s                             output seconds
//   speed: n | [[t, n], ...]           game seconds per output second (ramped linearly between keys)
//   each: 'js'                         every frame before the tick (S: { t, f, gt, g })
//   rig: 'js'                          the camera, every frame: (c, dt, at, q, S) => {...}; R holds helpers
//   clean: true                        speed blur / streaks / aberration off (rig shots)
//   hud: true                          keep the game's HUD
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import { execSync, execFileSync } from 'node:child_process'

const args = process.argv.slice(2)
const flags = new Set(args.filter((a) => a.startsWith('--')))
const [port, specFile, outDir, only] = args.filter((a) => !a.startsWith('--'))
const PREVIEW = flags.has('--preview')
const W = PREVIEW ? 960 : 1920, H = PREVIEW ? 540 : 1080, FPS = PREVIEW ? 30 : 60
const DBU = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..')
const shots = (await import(path.resolve(specFile))).default.filter((s) => !only || only.split(',').includes(s.name))
fs.mkdirSync(outDir, { recursive: true })
const load = () => +execSync('sysctl -n vm.loadavg').toString().split(' ')[1]

const SETTINGS = {
  q: 'ultra', 'g-fps': 'max', 'g-dist': '26', 'g-part': '1', 'g-bloom': true, 'g-grain': false, 'g-scale': '100',
  'g-blur': '100', 'g-sharp': '40', shadows: true, tipson: false, 'g-map': false, 'g-fhud': false, lineon: false,
  ghoston: false, fpson: false, 'g-cloud': true, fov: '98', vm: '0', vmu: '0', vs: '0',
}

// Camera helpers available to rigs as R.
const HELPERS = `
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
  const R = {
    v: V, a: V(), b: V(), c: V(), d: V(),
    clamp: (x, a, b) => Math.max(a, Math.min(b, x)),
    lerp: (a, b, t) => a + (b - a) * t,
    ss: (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t) },
    sss: (t) => { t = Math.max(0, Math.min(1, t)); return t * t * t * (t * (t * 6 - 15) + 10) },
    ease: (t) => { t = Math.max(0, Math.min(1, t)); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2 },
    // Place the camera at p looking at t, with a lens (vertical FOV, degrees) and a roll (radians).
    look(c, p, t, fov, roll = 0) {
      c.position.copy(p); c.up.set(0, 1, 0); c.lookAt(t)
      if (roll) c.rotateZ(roll)
      if (fov && Math.abs(c.fov - fov) > 1e-4) { c.fov = fov; c.updateProjectionMatrix() }
    },
    // A point in a ship's frame: right r, up u, forward f (metres) from its drawn position at, heading h (rad).
    shipPt(out, at, h, r, u, f) { const fx = Math.sin(h), fz = Math.cos(h); return out.set(at.x + fx * f - fz * r, at.y + u, at.z + fz * f + fx * r) },
    // The same in a flying ship's frame (its quaternion q).
    airPt(out, at, q, r, u, f) { return out.set(-r, u, f).applyQuaternion(q).add(at) },
  }
`

const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-gl=angle', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--disable-background-timer-throttling'] })
for (const s of shots) { try {
  while (load() > 60) await new Promise((r) => setTimeout(r, 10000))
  const t0 = Date.now()
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })
  const p = await ctx.newPage()
  const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 300)))
  p.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)) })
  await p.addInitScript(([ls, settings]) => {
    localStorage.setItem('dbu-line', '0'); localStorage.setItem('dbu-tips', JSON.stringify({ off: true }))
    localStorage.setItem('dbu-settings', JSON.stringify(settings))
    for (const [k, v] of Object.entries(ls ?? {})) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))
    let cbs = [], vt = 0, manual = false
    const raf = window.requestAnimationFrame.bind(window), pnow = performance.now.bind(performance)
    window.requestAnimationFrame = (cb) => { if (!manual) return raf(cb); cbs.push(cb); return cbs.length }
    window.__manual = () => { manual = true; vt = pnow() }
    performance.now = () => (manual ? vt : pnow())
    window.__tick = (ms) => { vt += ms; const run = cbs; cbs = []; for (const cb of run) cb(vt) }
  }, [s.ls ?? {}, { ...SETTINGS, ...(s.settings ?? {}) }])
  const q = `${s.q}&q=ultra${s.q.includes('fixed') ? '' : '&fixed=1'}`
  await p.goto(`http://localhost:${port}/?${q}`)
  await p.waitForFunction('window.__g && window.__g.ready', null, { timeout: 300000 })
  await p.waitForTimeout(s.bootWait ?? 3000)
  // three.js itself (the dev server's module: the same instance the game uses), for capture-only lights
  await p.evaluate(async () => { const u = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /deps\/three\.js/.test(n)); if (u) window.__THREE = await import(u) })
  await p.addStyleTag({ content: s.hud === 'mach' ? 'body *:not(#game){visibility:hidden!important} #game, #mach, #mach .lab, #mach .num, #mach .kms{visibility:visible!important} #mach #grip, #mach #bar{visibility:hidden!important}' : s.hud ? '#inpview,#hints,#tip,#tips,#fpsbox,#swapcard,#title,#pause,#over,#open-settings,#freeze{display:none!important}' : 'body *:not(#game){visibility:hidden!important} #game{visibility:visible!important}' })
  let inputs = null
  if (s.inputs) {
    const f = s.inputs.includes('/') ? `${DBU}/${s.inputs}` : `${DBU}/tools/optruns/solver/runs/${s.inputs}-ideal.json`
    const j = JSON.parse(fs.readFileSync(f, 'utf8')); inputs = (j.steps ?? j.inputs ?? j).flat()
  }
  const setupErr = await p.evaluate(([setup, inputs, rig, each, clean, helpers, HUD, DUR, SPEEDFN, KEY]) => {
    try {
      const g = window.__g
      window.__S = { t: -1, f: -1, gt: 0, g, dur: DUR }
      // THREE isn't global: borrow its classes from objects the game hands us.
      const T = { Vector3: g.camera.position.constructor, Quaternion: g.camera.quaternion.constructor }
      const mk = new Function('THREE', helpers + '; return R')
      window.R = mk(T)
      const IN = inputs
      if (setup) new Function('g', 'IN', 'R', 'S', setup)(g, IN, window.R, window.__S)
      if (KEY && window.__THREE) {
        // A key light on the hero ship (YAKOU's sky fill turns white paint purple): white, short reach, on its craft.
        const T3 = window.__THREE, root = g.vis(g.player).craft.root
        for (const [x, y, z, i] of KEY.lights) { const L = new T3.PointLight(KEY.color ?? 0xfff2e6, i, KEY.dist ?? 45, 2); L.position.set(x, y, z); root.add(L) }
      }
      if (rig) { const fn = new Function('c', 'dt', 'at', 'q', 'S', 'R', 'g', rig); g.capCam((c, dt, at, q) => fn(c, dt, at, q, window.__S, window.R, g)) }
      window.__each = each ? new Function('S', 'R', 'g', each) : null
      window.__speedFn = SPEEDFN ? new Function('S', 'R', 'g', SPEEDFN) : null
      if (clean) g.capDraw(() => { const u = g.post.final.uniforms; u.uBlur.value = 0; u.uAberr.value = 0; u.uStreak.value = 0; u.uWhite.value = 0; u.uSpeed.value = 0; if (u.uDamage) u.uDamage.value = 0 })
      window.__hud = HUD
      if (!HUD && g.capClean) g.capClean(true)
      window.__manual()
      return null
    } catch (e) { return String(e && e.stack || e) }
  }, [s.setup ?? '', inputs, s.rig ?? '', s.each ?? '', !!s.clean, HELPERS, s.hud === true, s.dur, s.speedFn ?? '', s.key ?? null])
  if (setupErr) { console.log(`${s.name}: SETUP ERROR ${setupErr}`); await ctx.close(); continue }
  const cdp = await ctx.newCDPSession(p)
  const step = (f, t, ms) => p.evaluate(([f, t, ms]) => { const S = window.__S; S.f = f; S.t = t; S.gt += ms / 1000; if (!window.__hud) document.getElementById('mini')?.classList.remove('on'); if (window.__each) window.__each(S, window.R, S.g); window.__tick(ms); return window.__speedFn ? window.__speedFn(S, window.R, S.g) : null }, [f, t, ms])
  const warmN = Math.round((s.warm ?? 0) * 60)
  for (let f = 0; f < warmN; f++) await step(-1, -(warmN - f) / 60, 1000 / 60)
  const sp = Array.isArray(s.speed) ? s.speed : [[0, s.speed ?? 1]]
  const speedAt = (t) => { if (t <= sp[0][0]) return sp[0][1]; for (let i = 1; i < sp.length; i++) if (t <= sp[i][0]) { const [a, va] = sp[i - 1], [bb, vb] = sp[i]; return va + (vb - va) * (t - a) / Math.max(1e-6, bb - a) } return sp[sp.length - 1][1] }
  const N = Math.round(s.dur * FPS)
  const dir = `${outDir}/_${s.name}`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true })
  await step(0, 0, 0.0001) // (a frame for the rig to land before the first picture)
  let dyn = null
  for (let f = 0; f < N; f++) {
    const t = f / FPS
    const r = await step(f, t, (1000 / FPS) * (dyn ?? speedAt(t)))
    if (typeof r === 'number') dyn = r
    if (process.env.DBG && f < +process.env.DBG) console.log('f', f, 't', t.toFixed(3), 'speed', r, await p.evaluate(() => { const S = window.__S; return [S.fs, S.camAt ? +S.camAt.distanceTo(S.g.player.pos).toFixed(0) : null] }))
    const shot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: PREVIEW ? 80 : 94, fromSurface: true })
    fs.writeFileSync(`${dir}/f${String(f).padStart(5, '0')}.jpg`, Buffer.from(shot.data, 'base64'))
  }
  const stats = await p.evaluate(() => { const g = window.__g; try { const st = g.stats(); return { mach: st.mach, calls: g.drawInfo?.calls, bt: window.__S.btT } } catch { return null } })
  await ctx.close()
  const out = `${outDir}/${s.name}${PREVIEW ? '.preview' : ''}.mp4`
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', `${dir}/f%05d.jpg`, '-c:v', 'libx264', '-crf', PREVIEW ? '23' : '12', '-preset', PREVIEW ? 'veryfast' : 'medium', '-g', '30', '-pix_fmt', 'yuv420p', out])
  if (flags.has('--sheet')) {
    const n = Math.min(12, N), idx = Array.from({ length: n }, (_, i) => Math.round(i * (N - 1) / Math.max(1, n - 1)))
    const list = idx.map((i) => `${dir}/f${String(i).padStart(5, '0')}.jpg`)
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...list.flatMap((f) => ['-i', f]), '-filter_complex', `${list.map((_, i) => `[${i}]scale=480:-1[s${i}]`).join(';')};${list.map((_, i) => `[s${i}]`).join('')}xstack=inputs=${n}:layout=${list.map((_, i) => `${(i % 4) ? Array.from({ length: i % 4 }, () => 'w0').join('+') : '0'}_${Math.floor(i / 4) ? Array.from({ length: Math.floor(i / 4) }, () => 'h0').join('+') : '0'}`).join('|')}`, `${outDir}/${s.name}.sheet.jpg`])
  }
  fs.rmSync(dir, { recursive: true, force: true })
  console.log(`${s.name}: ${N} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s${stats ? ` (mach ${stats.mach}, calls ${stats.calls}${stats.bt !== undefined ? ', bullet time from ' + stats.bt.toFixed(3) + ' s' : ''})` : ''}${errs.length ? '  ERRORS: ' + [...new Set(errs)].slice(0, 3).join(' | ') : ''}`)
  } catch (e) { console.log(`${s.name}: FAILED ${String(e).slice(0, 200)}`); try { for (const c of b.contexts()) await c.close() } catch {} }
}
await b.close()
