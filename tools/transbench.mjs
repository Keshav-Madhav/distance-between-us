// The same-world transitions, timed by the tab's frame gaps (a rAF loop on the page): START from the menu, RACE AGAIN and
// MENU from the results, and the menu's course picker (within the world). Each window 4 s.
//   node tools/transbench.mjs 4500 sprint
import { chromium } from 'playwright-core'
import { calm } from './loadguard.mjs'
const [port = '4500', course = 'sprint'] = process.argv.slice(2)
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-gl=angle', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] })
await calm()
const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage()
await p.addInitScript(() => { if (window.parent !== window) return; window.__ft = []; let last = performance.now(); const loop = (t) => { window.__ft.push([t, t - last]); last = t; requestAnimationFrame(loop) }; requestAnimationFrame(loop) })
await p.goto(`http://localhost:${port}/?course=${course}&nonet${process.env.EXTRA ? "&" + process.env.EXTRA : ""}`)
await p.waitForFunction('window.__g && window.__g.ready', null, { timeout: 180000 })
await p.waitForTimeout(3000)
const win = (t0, ms) => p.evaluate(([t0, ms]) => { const f = window.__ft.filter(([t]) => t >= t0 && t < t0 + ms).map(([, d]) => d).sort((x, y) => y - x); return `${f.length} frames, max ${Math.round(f[0] ?? 0)} ms, >50: ${f.filter((d) => d > 50).length}, top ${f.slice(0, 5).map(Math.round).join(' ')}` }, [t0, ms])
const act = async (label, js) => { const t0 = await p.evaluate((js) => { const t = performance.now(); new Function('g', js)(window.__g); return t }, js); await p.waitForTimeout(4000); console.log(`${label.padEnd(26)} ${await win(t0, 4000)}`) }
await act('START (menu → race)', `document.querySelector('#start').click()`)
await p.evaluate(() => { const g = window.__g; g.autopilot(true); g.autoBurn(true); g.skipCountdown(); g.fastSim(120) })
await p.waitForFunction(() => !document.querySelector('#over').classList.contains('hide'), null, { timeout: 180000 })
await p.waitForTimeout(6000)
await act('RACE AGAIN (results)', `document.querySelector('#b-again').click()`)
await p.evaluate(() => { const g = window.__g; g.autopilot(true); g.autoBurn(true); g.skipCountdown(); g.fastSim(120) })
await p.waitForFunction(() => !document.querySelector('#over').classList.contains('hide'), null, { timeout: 180000 })
await p.waitForTimeout(6000)
await act('MENU (results → title)', `document.querySelector('#b-menu').click()`)
await b.close()
