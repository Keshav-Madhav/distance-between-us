// Where the craft sits on screen, frame by frame, under different chase-camera settings: an autopilot race in real time,
// the craft's projected height (NDC y) recorded after every frame's update; JSON out for plotting.
//   node tools/camtrack.mjs 5417 dry-river out.json 'pinned:{"vFollow":0}' 'v3:{}'      (SECS=20, JUMP=1 jumps first)
import { chromium } from 'playwright-core'
import { writeFileSync } from 'node:fs'
import { calm } from './loadguard.mjs'
const [port = '5417', course = 'dry-river', out = 'camtrack.json', ...vars] = process.argv.slice(2)
const SECS = +(process.env.SECS ?? 20), res = {}
for (const v of vars) {
  const name = v.slice(0, v.indexOf(':')), cfg = JSON.parse(v.slice(v.indexOf(':') + 1))
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-gl=angle', '--ignore-gpu-blocklist'] })
  await calm()
  const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
  await p.goto(`http://localhost:${port}/?course=${course}&fixed=1&nonet`)
  await p.waitForFunction('window.__g && window.__g.ready', null, { timeout: 180000 })
  await p.evaluate(([cfg, jump]) => {
    const g = window.__g
    Object.assign(g.CFG.camera, cfg)
    g.start(); g.autopilot(true); g.autoBurn(true); g.skipCountdown()
    window.__cy = []; window.__t0 = performance.now()
    const v = { x: 0, y: 0, z: 0 }
    g.capDraw(() => { const q = g.player.pos.clone().project(g.camera); window.__cy.push([+(performance.now() - window.__t0).toFixed(1), +q.y.toFixed(5), g.player.airborne ? 1 : 0, +g.player.mach.toFixed(2)]) })
    if (jump) setTimeout(() => g.toJump(3, 6), 4000)
  }, [cfg, process.env.JUMP === '1'])
  await p.waitForTimeout(SECS * 1000)
  res[name] = await p.evaluate(() => window.__cy)
  console.log(`${name}: ${res[name].length} frames`)
  await b.close()
}
writeFileSync(out, JSON.stringify(res))
