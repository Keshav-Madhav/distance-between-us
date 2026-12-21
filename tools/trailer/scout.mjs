// Scout a course: its ideal run (or a setup) on the game's own camera, a small frame every `every` game seconds,
// labelled with the race clock and Mach, tiled into a contact sheet.  Also writes <name>.path.json (clock, pos, heading).
//   node scout.mjs <port> <name> <query> [inputs|-] [setupJs] [every=1] [maxSeconds=90]
import { chromium } from 'playwright-core'
import nodePath from 'node:path'
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
const [port, name, q, inputsArg, setupArg, everyArg, maxArg] = process.argv.slice(2)
const every = +(everyArg ?? 1), maxS = +(maxArg ?? 90)
const DBU = nodePath.resolve(nodePath.dirname(new URL(import.meta.url).pathname), '../..')
const out = `scout/${name}`; fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true })
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-gl=angle', '--ignore-gpu-blocklist'] })
const ctx = await b.newContext({ viewport: { width: 640, height: 360 } })
const p = await ctx.newPage()
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)))
await p.addInitScript(() => {
  localStorage.setItem('dbu-tips', JSON.stringify({ off: true })); localStorage.setItem('dbu-line', '0')
  localStorage.setItem('dbu-settings', JSON.stringify({ q: 'high', 'g-fps': 'max', tipson: false, vm: '0', vmu: '0', vs: '0' }))
  let cbs = [], vt = 0, manual = false
  const raf = window.requestAnimationFrame.bind(window), pnow = performance.now.bind(performance)
  window.requestAnimationFrame = (cb) => { if (!manual) return raf(cb); cbs.push(cb); return cbs.length }
  window.__manual = () => { manual = true; vt = pnow() }
  performance.now = () => (manual ? vt : pnow())
  window.__tick = (ms) => { vt += ms; const run = cbs; cbs = []; for (const cb of run) cb(vt) }
})
await p.goto(`http://localhost:${port}/?${q}&fixed=1`)
await p.waitForFunction('window.__g && window.__g.ready', null, { timeout: 300000 })
await p.waitForTimeout(2000)
await p.addStyleTag({ content: '#tip,#tips,#hints,#inpview,#fpsbox{display:none!important}' })
let inputs = null
if (inputsArg && inputsArg !== '-') {
  const f = inputsArg.includes('/') ? `${DBU}/${inputsArg}` : `${DBU}/tools/optruns/solver/runs/${inputsArg}-ideal.json`
  const j = JSON.parse(fs.readFileSync(f, 'utf8')); inputs = (j.steps ?? j.inputs ?? j).flat()
}
await p.evaluate(([inputs, setup]) => {
  const g = window.__g
  if (setup) new Function('g', 'IN', setup)(g, inputs)
  else if (inputs) { g.replayWith(inputs); g.skipCountdown() }
  window.__manual()
}, [inputs, setupArg && setupArg !== '-' ? setupArg : ''])
const path = []
let k = 0
for (let f = 0; f < maxS * 60; f++) {
  const st = await p.evaluate(() => {
    window.__tick(1000 / 60); const g = window.__g, pl = g.player
    const rc = g.race
    return { c: +(rc.clock ?? 0).toFixed(3), st: rc.state, x: +pl.pos.x.toFixed(1), y: +pl.pos.y.toFixed(1), z: +pl.pos.z.toFixed(1), h: +pl.heading.toFixed(4), m: +(g.stats().mach ?? 0), fin: !!rc.racers?.[0]?.finished, fl: g.flight ? [+g.flight.pos.x.toFixed(1), +g.flight.pos.y.toFixed(1), +g.flight.pos.z.toFixed(1)] : null }
  })
  if (f % 6 === 0) path.push(st)
  if (f % Math.round(every * 60) === 0) {
    const file = `${out}/s${String(k).padStart(3, '0')}.jpg`
    await p.evaluate((t) => { let d = document.getElementById('__lab'); if (!d) { d = document.createElement('div'); d.id = '__lab'; d.style.cssText = 'position:fixed;left:6px;top:6px;z-index:99999;font:700 20px monospace;color:#fff;background:rgba(0,0,0,.65);padding:2px 6px'; document.body.appendChild(d) } d.textContent = t }, `${(f / 60).toFixed(0)}s c${st.c.toFixed(1)} M${st.m}`)
    await p.screenshot({ path: file, type: 'jpeg', quality: 70 })
    k++
  }
  if (st.fin && f > 120) { path.push(st); break }
}
fs.writeFileSync(`scout/${name}.path.json`, JSON.stringify(path))
await b.close()
// The sheet: 6 across.
const files = fs.readdirSync(out).filter((f) => f.endsWith('.jpg')).sort()
const cols = 6, rows = Math.ceil(files.length / cols)
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '1', '-i', `${out}/s%03d.jpg`, '-vf', `scale=320:-1,tile=${cols}x${rows}:padding=2`, '-frames:v', '1', `scout/${name}.sheet.jpg`])
console.log(`${name}: ${files.length} frames, ${path.length} path points${errs.length ? '  ERR ' + errs.slice(0, 2).join(' | ') : ''}`)
