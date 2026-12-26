// Record what the game plays: its master output tapped (every node connected to the destination also feeds a
// MediaRecorder), during a scripted moment, into a .webm (Opus) — for listening A/Bs and loudness checks. Muted.
//   node tools/audiorec.mjs 5417 sprint race 8 out.webm        (moments: menu | race | burn | wreck | shots)
import { chromium } from 'playwright-core'
import { writeFileSync } from 'node:fs'
import { calm } from './loadguard.mjs'
const [port = '5417', course = 'sprint', moment = 'race', secs = '8', out = 'rec.webm'] = process.argv.slice(2)
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--ignore-gpu-blocklist'] })
await calm()
const p = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage()
// (MUSIC=0: the music slider at zero — the effects alone, for comparing them.)
if (process.env.MUSIC === '0') await p.addInitScript(() => { try { localStorage.setItem('dbu-settings', JSON.stringify({ vmu: '0' })) } catch {} })
await p.addInitScript(() => {
  const C = AudioNode.prototype.connect
  window.__tap = null
  AudioNode.prototype.connect = function (dest, ...a) {
    const r = C.call(this, dest, ...a)
    if (dest instanceof AudioDestinationNode) {
      const ctx = this.context
      if (!ctx.__md) { ctx.__md = ctx.createMediaStreamDestination(); window.__tap = ctx.__md }
      C.call(this, ctx.__md)
    }
    return r
  }
})
await p.goto(`http://localhost:${port}/?course=${course}&nonet`)
await p.waitForFunction('window.__g && window.__g.ready', null, { timeout: 180000 })
await p.mouse.click(5, 5).catch(() => {})
await p.keyboard.press('Shift').catch(() => {})
const setups = {
  menu: '',
  race: 'g.start(); g.autopilot(true); g.skipCountdown()',
  burn: 'g.start(); g.autopilot(true); g.autoBurn(true); g.skipCountdown()',
  wreck: 'g.start(); g.autopilot(true); g.autoBurn(true); g.skipCountdown()',
  // One-shots fired in turn, 1.6 s apart, from the start of the recording (SYNTH=1: their recorded layers dropped — the
  // synth they replaced, for A/Bs): land, heavy hit, light hit, clang, Mach crack, boost kick.
  // The wash held full (in water at speed) for the whole take, on the title.
  wash: `window.__fire = () => setInterval(() => g.sound.wash(1), 50)`,
  // A wall scraped (full) for the whole take, on the title.
  scrape: `window.__fire = () => setInterval(() => g.sound.scrape(1), 50)`,
  // A drift's slide (full, no charge) for the whole take, on the title.
  // (Every call held at full — the race's own per-frame slide(0) fought a timer's slide(1), and takes swung ±6 dB by frame rate.)
  slide: `window.__fire = () => { const f = g.sound.slide.bind(g.sound); g.sound.slide = () => f(1, 0, 0); setInterval(() => g.sound.slide(), 50) }`,
  // A boost pad three times, 1.6 s apart.
  pad: `window.__fire = () => { for (let i = 0; i < 3; i++) setTimeout(() => g.sound.pad(), 300 + i * 1600) }`,
  launch: `window.__fire = () => { for (let i = 0; i < 3; i++) setTimeout(() => g.sound.launch(0.7), 300 + i * 1600) }`,
  shots: `window.__fire = () => { const s = g.sound; ${process.env.SYNTH ? "for (const k of [...s.bufs.keys()]) if (k.startsWith('sfx/rec/') && !/eng_|wind_|bed_|burner/.test(k)) s.bufs.delete(k);" : ''} const L = [() => s.land(60), () => s.hit(true), () => s.hit(false), () => s.clang(1), () => s.machCrack(1), () => s.boostKick()]; L.forEach((f, i) => setTimeout(f, 300 + i * 1600)) }`,
}
await p.evaluate((js) => { const g = window.__g; new Function('g', js)(g) }, setups[moment])
await p.waitForTimeout(+(process.env.WARM ?? (moment === 'menu' ? 4000 : 6000)))
await p.waitForFunction('window.__tap', null, { timeout: 20000 })
const b64 = await p.evaluate(async (ms) => {
  const rec = new MediaRecorder(window.__tap.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 192000 })
  const parts = []; rec.ondataavailable = (e) => parts.push(e.data)
  rec.start(); if (window.__fire) window.__fire(); await new Promise((r) => setTimeout(r, ms)); rec.stop(); await new Promise((r) => { rec.onstop = r })
  const buf = new Uint8Array(await new Blob(parts).arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000)); return btoa(s)
}, +secs * 1000)
writeFileSync(out, Buffer.from(b64, 'base64'))
const st = await p.evaluate(() => window.__g.stats())
console.log(`${out}: ${course} ${moment} ${secs}s, mach ${st.mach}`)
await b.close()
