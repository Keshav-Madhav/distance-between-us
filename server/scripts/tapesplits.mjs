#!/usr/bin/env node
// The seed ghosts' real splits: each scripts/seed-tapes/*.dbu baked through the game exactly as a downloaded ghost is
// (main.ts bakeGhost via __g.bakeTest), its clock at every gate kept → scripts/seed-tapes/splits.json, which
// seed-local.mjs puts on the ghost's run (and averages into its course's split profile). Needs the ONLINE dev server (the
// game records gate times only with the online layer): `VITE_DBU_API=http://127.0.0.1:8787 npx vite --port 5418`, then
//   node server/scripts/tapesplits.mjs            (PORT=… for another; COURSES=sprint,… for some)
// One headless, muted browser; a world boots per course. Re-run when the tapes are re-recorded.
import { chromium } from 'playwright-core'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url)), dir = join(here, 'seed-tapes')
const port = process.env.PORT ?? '5418'
const files = readdirSync(dir).filter((f) => f.endsWith('.dbu'))
const courses = [...new Set(files.map((f) => /^(.+)-(race|trial|duel)-\d+\.dbu$/.exec(f)?.[1]).filter(Boolean))].filter((c) => !process.env.COURSES || process.env.COURSES.split(',').includes(c))
let prev = {}
try { prev = JSON.parse(readFileSync(join(dir, 'splits.json'), 'utf8')).splits ?? {} } catch { /* first run */ }
const out = { ...prev }
// (SWIFTSHADER=1: drawn on the CPU — the bake is the sim alone, so the splits are the same.)
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-gl=angle', ...(process.env.SWIFTSHADER ? ['--use-angle=swiftshader'] : [])] })
try {
  const p = await (await b.newContext({ viewport: { width: 960, height: 540 } })).newPage()
  for (const c of courses) {
    await p.goto(`http://localhost:${port}/?course=${c}`, { waitUntil: 'domcontentloaded', timeout: 180000 })
    await p.waitForFunction('window.__g && window.__g.ready && window.__g.oui && window.__g.oui()', null, { timeout: 180000 })
    for (const f of files.filter((x) => x.startsWith(c + '-'))) {
      const ms = +/-(\d+)\.dbu$/.exec(f)[1]
      const bytes = [...readFileSync(join(dir, f))]
      const r = await p.evaluate(async (bs) => {
        const O = await import('/src/online.ts')
        const t = await O.decodeReplay(new Uint8Array(bs))
        return t ? window.__g.bakeTest(t) : { err: 'not a replay' }
      }, bytes)
      if (!r.splits) { console.log(f, 'FAILED', r.err ?? ''); continue }
      const t = Math.round(r.time * 1000)
      // (Kept only when the bake plays out the tape's own time: then these are that run's splits to the ms.)
      if (t !== ms) { console.log(f, `baked ${t} ms ≠ ${ms} ms: stale tape, not kept`); delete out[f]; continue }
      out[f] = r.splits
      console.log(f, `${r.splits.length} gates, ${r.ms} ms to bake`)
    }
    save()
  }
} finally { await b.close() }
function save() { writeFileSync(join(dir, 'splits.json'), JSON.stringify({ note: 'Each seed tape\'s gate splits (ms, the start line … the finish), baked in the game: scripts/tapesplits.mjs', splits: out }) + '\n') }
