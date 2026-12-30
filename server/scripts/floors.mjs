#!/usr/bin/env node
// Regenerates server/src/floors.json: the fastest time (ms) the server will accept on each course.
//
//   floorMs = floor( 0.97 × min(every known optimal run on the course) , to 10 ms )
//
// The "known optimal runs" are the game's own solver output:
//   - IDEAL_T in src/course.ts                       (IDEAL: on-track, every gate, human-drivable)
//   - public/lines/<course>.json        .time         (the IDEAL racing line the game ships)
//   - public/lines/<course>-rogue.json  .time         (ROGUE: no rules, cuts and skips gates; DUEL at IMPOSSIBLE)
//   - tools/optruns/solver/runs/<course>-{ideal,rogue}.json .time, when valid (newer solver runs, if present)
// ROGUE is included on purpose: cutting the track and skipping gates are legal player choices, so a real player can
// approach the ROGUE time, never the IDEAL one alone. The 3% margin covers solver improvements and better human lines.
// A course with none of these falls back to 0.6 × its MEDAL_H time; a course with neither fails the script (add it to
// OVERRIDES below by hand). Re-run after the solver improves a course: `cd server && npm run floors`.
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..', '..')
const MARGIN = 0.97
const FALLBACK_K = 0.6
/** Not races: ORBIT is the star system's free flight (no course, no time). */
const SKIP = new Set(['orbit'])
/** Hand-set floors (ms) for courses no solver has run yet. */
const OVERRIDES = {}

const courseTs = readFileSync(join(root, 'src', 'course.ts'), 'utf8')
const ids = [...new Set([...courseTs.matchAll(/\bid: '([a-z0-9-]+)'/g)].map((m) => m[1]))].filter((id) => !SKIP.has(id))

/** A `Record<string, number>` literal (`export const NAME: Record<string, number> = {...}`) plus `NAME.x = n` lines. */
function readRecord(name) {
  const m = courseTs.match(new RegExp(`export const ${name}: Record<string, number> = (\\{[^}]*\\})`))
  const out = m ? JSON.parse(m[1].replace(/'/g, '"')) : {}
  for (const a of courseTs.matchAll(new RegExp(`^${name}\\.([a-z0-9]+) = ([0-9.]+)`, 'gm'))) out[a[1]] = +a[2]
  return out
}
const IDEAL_T = readRecord('IDEAL_T')
const MEDAL_H = readRecord('MEDAL_H')

function timeOf(file, needValid = false) {
  if (!existsSync(file)) return null
  try {
    const j = JSON.parse(readFileSync(file, 'utf8'))
    if (needValid && j.valid !== true) return null
    return typeof j.time === 'number' && Number.isFinite(j.time) && j.time > 0 ? j.time : null
  } catch { return null }
}

const solverDir = join(root, 'tools', 'optruns', 'solver', 'runs')
const solverFiles = existsSync(solverDir) ? new Set(readdirSync(solverDir)) : new Set()
const courses = {}
const missing = []
for (const id of ids) {
  const cand = []
  if (IDEAL_T[id]) cand.push(['ideal', IDEAL_T[id]])
  const li = timeOf(join(root, 'public', 'lines', `${id}.json`)); if (li) cand.push(['ideal', li])
  const lr = timeOf(join(root, 'public', 'lines', `${id}-rogue.json`)); if (lr) cand.push(['rogue', lr])
  for (const mode of ['ideal', 'rogue']) {
    const f = `${id}-${mode}.json`
    if (solverFiles.has(f)) { const t = timeOf(join(solverDir, f), true); if (t) cand.push([mode, t]) }
  }
  if (OVERRIDES[id]) { courses[id] = { floorMs: OVERRIDES[id], bestMs: null, source: 'override' }; continue }
  if (cand.length) {
    const [source, best] = cand.reduce((a, b) => (b[1] < a[1] ? b : a))
    courses[id] = { floorMs: Math.floor((best * MARGIN * 1000) / 10) * 10, bestMs: Math.round(best * 1000), source }
  } else if (MEDAL_H[id]) {
    courses[id] = { floorMs: Math.floor((MEDAL_H[id] * FALLBACK_K * 1000) / 10) * 10, bestMs: null, source: 'medal' }
  } else missing.push(id)
}
if (missing.length) {
  console.error(`No optimal run or medal time for: ${missing.join(', ')}. Add them to OVERRIDES in scripts/floors.mjs.`)
  process.exit(1)
}
const out = {
  formula: `floorMs = floor(${MARGIN} x min(IDEAL_T, lines/<c>.json, lines/<c>-rogue.json, valid solver runs) seconds, to 10 ms); no optimal run: ${FALLBACK_K} x MEDAL_H`,
  generated: new Date().toISOString().slice(0, 10),
  courses,
}
writeFileSync(join(here, '..', 'src', 'floors.json'), JSON.stringify(out, null, 1) + '\n')
console.log(`floors.json: ${Object.keys(courses).length} courses`)
for (const [id, c] of Object.entries(courses)) console.log(`  ${id.padEnd(12)} ${(c.floorMs / 1000).toFixed(2).padStart(7)} s  (best ${c.bestMs ? (c.bestMs / 1000).toFixed(3) : '-'} s, ${c.source})`)
