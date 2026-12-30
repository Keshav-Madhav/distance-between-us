#!/usr/bin/env node
// Fills the LOCAL dev database (wrangler dev --local) with fake boards, so the game's online UI (the board, NEAR YOU,
// ghosts, this week) can be tried without real players:
//   cd server && npx wrangler d1 migrations apply DB --local && node scripts/seed-local.mjs
// ~230 fake players with plausible names, each with a best and a few slower runs over the last five weeks, on THE SPRINT
// (all three formats), FROSTLINE (time trial, grand prix) and CALDERA (time trial). The time-trial boards carry a few real
// ghosts: genuine input tapes recorded from the game (its autopilot, with a few seeded slow-downs: scripts/seed-tapes/*.dbu,
// each named after its course and time), every one on the runner whose time it is — the fastest is the record — so racing
// it plays out exactly that time. Other entries keep no replay (the board shows them without a ghost). Tapes go stale when
// the physics changes (a replay then drifts off its time): record new ones from the game's test hooks (__g.autopilot,
// __g.fastSim, __g.inputs) and pack them with src/online.ts encodeReplay.
// It wipes the local database first and only ever runs `wrangler d1 execute DB --local`: never the remote one.
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const serverDir = join(here, '..')
if (process.argv.some((a) => /remote|preview/.test(a))) { console.error('seed-local.mjs seeds the LOCAL database only'); process.exit(2) }
const { checkName } = await import(join(serverDir, 'src', 'names.ts'))
const floors = JSON.parse(readFileSync(join(serverDir, 'src', 'floors.json'), 'utf8')).courses

// A small seeded RNG: the same boards every run.
let seed = 20261230
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
const pick = (a) => a[Math.floor(rnd() * a.length)]

const WORDS = ['HALCYON', 'VOSS', 'WISP', 'RIDGE', 'MOTH', 'ALDER', 'QUILL', 'TALON', 'LARK', 'ORCA', 'SABLE', 'NOVA', 'DUNE', 'PIKE', 'FENNEL', 'BRISK', 'JUNO',
  'OAK', 'KITE', 'WREN', 'LUMEN', 'COMET', 'EMBER', 'VESPER', 'CINDER', 'ONYX', 'RAVEN', 'HERON', 'SPARROW', 'FLINT', 'MARLIN', 'ASPEN', 'BIRCH', 'CEDAR',
  'DRIFT', 'GALE', 'HAZE', 'IRIS', 'JADE', 'KESTREL', 'LYNX', 'MESA', 'NIMBUS', 'OSPREY', 'PRISM', 'QUARTZ', 'RUNE', 'SOLACE', 'TUNDRA', 'UMBRA', 'VELA',
  'WILLOW', 'ZEPHYR', 'AZURE', 'BLAZE', 'CORVID', 'DELTA', 'ECHO', 'FABLE', 'GLINT', 'HALO', 'INDIGO', 'JUNIPER', 'KARMA', 'LOTUS', 'MIRAGE', 'NOMAD']
const MODELS = ['VANGUARD', 'BULWARK', 'LANCE', 'ARROW', 'BRUTE', 'NEEDLE', 'HALO']
const ID_ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789'
const DAY = 86_400_000, NOW = Date.now()

// ── players ──
const players = []
const used = new Set()
while (players.length < 232) {
  const w = pick(WORDS), name = rnd() < 0.12 ? w : `${w}-${1 + Math.floor(rnd() * 98)}`
  const c = checkName(name)
  if (!c.ok || used.has(c.key)) continue
  used.add(c.key)
  let id = ''
  for (let i = 0; i < 12; i++) id += ID_ALPHABET[Math.floor(rnd() * 32)]
  // A ship and a paint each (the board's swatch: <MODEL>_<body>_<trim>, palette indices — src/online.ts shipCode).
  const ship = `${pick(MODELS)}_${Math.floor(rnd() * 9)}_${Math.floor(rnd() * 9)}`
  players.push({ id, name: c.name, key: c.key, ship, created: NOW - (36 + rnd() * 20) * DAY })
}

// ── the genuine ghosts: scripts/seed-tapes/<course>-<sub>-<ms>.dbu ──
const tapes = readdirSync(join(here, 'seed-tapes')).filter((f) => f.endsWith('.dbu')).map((f) => {
  const [, course, sub, ms] = /^(.+)-(race|trial|duel)-(\d+)\.dbu$/.exec(f)
  return { course, sub, timeMs: +ms, hex: readFileSync(join(here, 'seed-tapes', f)).toString('hex') }
})

// ── boards: entries per course + format; the field from `from` s, spreading `spread` s behind. A time-trial board's
//    fastest ghost is its record: every ghost is a real run of today's build, so racing one plays out its time. ──
const PLAN = [
  { course: 'sprint', sub: 'trial', n: 214, from: 92.4, spread: 104 },
  { course: 'sprint', sub: 'race', n: 156, from: 94.9, spread: 110 },
  { course: 'sprint', sub: 'duel', n: 92, from: 93.2, spread: 100 },
  { course: 'frostline', sub: 'trial', n: 120, from: 81.6, spread: 70 },
  { course: 'frostline', sub: 'race', n: 74, from: 84.5, spread: 70 },
  { course: 'caldera', sub: 'trial', n: 101, from: 69.9, spread: 62 },
]
const runs = [], pbs = [], boards = []
let nonce = 0
const q = (s) => `'${String(s).replace(/'/g, "''")}'`
for (const b of PLAN) {
  const floor = floors[b.course].floorMs
  const ghosts = tapes.filter((t) => t.course === b.course && t.sub === b.sub)
  const field = [...players].sort(() => rnd() - 0.5).slice(0, b.n)
  // Times: a few quick ones up front, most of the field in the middle, a long tail; never under the floor.
  const times = field.map(() => Math.max(floor + 500, Math.round((b.from + b.spread * Math.pow(rnd(), 0.9)) * 1000)))
  // Each ghost on its own runner, at exactly its time (racing it plays out that time): the nearest time becomes it.
  for (const g of ghosts) {
    let k = 0
    for (let i = 1; i < times.length; i++) if (Math.abs(times[i] - g.timeMs) < Math.abs(times[k] - g.timeMs) && !ghosts.some((h) => h.timeMs === times[i])) k = i
    times[k] = g.timeMs
  }
  times.sort((x, y) => x - y)
  const ghostAt = new Map(ghosts.map((g) => [g.timeMs, g]))
  field.forEach((p, i) => {
    const pb = times[i], g = ghostAt.get(pb)
    if (g) ghostAt.delete(pb)
    // The best set some day in the last five weeks (a quarter of them this week), a few slower runs round it.
    const pbAt = Math.round(NOW - (rnd() < 0.25 ? rnd() * 6.5 : 7 + rnd() * 28) * DAY)
    const extra = Math.floor(rnd() * 6)
    const list = [{ t: pb, at: pbAt, replay: g ? g.hex : null }]
    for (let k = 0; k < extra; k++) list.push({ t: pb + Math.round((0.3 + rnd() * 9) * 1000), at: Math.round(Math.max(p.created + DAY, pbAt - rnd() * 20 * DAY + rnd() * 10 * DAY)), replay: null })
    list.sort((x, y) => x.at - y.at)
    for (const r of list) {
      const id = runs.length + 1
      runs.push(`(${id}, ${q(p.id)}, ${q(b.course)}, ${q(b.sub)}, ${q(p.ship)}, ${r.t}, ${Math.min(NOW - 60_000, r.at)}, ${r.replay ? `X'${r.replay}'` : 'NULL'}, ${r.replay ? 0 : 2}, '{"rivals":"0","assist":1,"engine":"chromium","v":"seed"}', 'seed-${++nonce}')`)
      if (r.t === pb && r.at === pbAt) pbs.push(`(${q(b.course)}, ${q(b.sub)}, ${q(p.id)}, ${pb}, ${Math.min(NOW - 60_000, pbAt)}, ${id}, ${q(p.ship)})`)
    }
  })
  boards.push(`(${q(b.course)}, ${q(b.sub)}, ${field.length})`)
  console.log(`${b.course} ${b.sub}: ${field.length} runners, record ${(times[0] / 1000).toFixed(3)} s, ${ghosts.length} ghosts`)
}

const sql = [
  'DELETE FROM runs; DELETE FROM pbs; DELETE FROM boards; DELETE FROM achievements; DELETE FROM ratelimits; DELETE FROM players;',
  ...chunks(players.map((p) => `(${q(p.id)}, ${q(p.name)}, ${q(p.key)}, 0, ${q('seed'.padEnd(64, '0'))}, ${Math.round(p.created)}, 0)`), 'INSERT INTO players (id, name, name_key, tag, secret_hash, created, banned) VALUES '),
  // (A run holding a replay goes in alone: D1 caps a statement at 100 KB, and a tape is 3-24 KB, twice that as hex.)
  ...chunks(runs.filter((r) => !r.includes("X'")), 'INSERT INTO runs (id, player, course, sub, ship, time_ms, created, replay, flags, meta, nonce) VALUES '),
  ...runs.filter((r) => r.includes("X'")).map((r) => `INSERT INTO runs (id, player, course, sub, ship, time_ms, created, replay, flags, meta, nonce) VALUES ${r};`),
  ...chunks(pbs, 'INSERT INTO pbs (course, sub, player, time_ms, at, run_id, ship) VALUES '),
  ...chunks(boards, 'INSERT INTO boards (course, sub, total) VALUES '),
].join('\n')
function chunks(rows, head) {
  const out = [], n = 200
  for (let i = 0; i < rows.length; i += n) out.push(head + rows.slice(i, i + n).join(',\n') + ';')
  return out
}
const dir = mkdtempSync(join(tmpdir(), 'dbu-seed-'))
const file = join(dir, 'seed.sql')
writeFileSync(file, sql)
try {
  execFileSync(join(serverDir, 'node_modules', '.bin', 'wrangler'), ['d1', 'execute', 'DB', '--local', '--file', file, '--yes'], { cwd: serverDir, stdio: ['ignore', 'ignore', 'inherit'] })
} finally { rmSync(dir, { recursive: true, force: true }) }
console.log(`seeded the local database: ${players.length} players, ${runs.length} runs, ${tapes.length} ghosts (restart wrangler dev or wait out BOARD_CACHE_S to see fresh boards)`)
