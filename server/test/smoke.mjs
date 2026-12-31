#!/usr/bin/env node
// Smoke test: every endpoint of the local Worker, rejections included. Needs the local dev server:
//   cd server && npx wrangler d1 migrations apply DB --local
//   npx wrangler dev --local --port 8787 --var BOARD_CACHE_S:0      (board caching off, so boards read fresh)
//   node test/smoke.mjs                                               (DBU_API=… for another URL; --keep keeps the data)
// It wipes the LOCAL database first (never a remote one), forges aged run tokens with the RUN_SECRET from .dev.vars (to
// test finishes without waiting out a race), and uses one fake CF-Connecting-IP per player (local dev passes it through;
// in production Cloudflare sets it). Ends with the per-request worker time from the dev server's traces.
// DBU_D1=preview: the worker is `wrangler dev --remote` on the PREVIEW database (wrangler.toml preview_database_id,
// never the production one: checked below); the wipe goes there. Cloudflare sets the real CF-Connecting-IP there, so
// every request shares one IP: start it with generous create / finishIp / read limits; the per-IP checks are skipped.
import { readFileSync } from 'node:fs'
import { createHmac, randomBytes } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const serverDir = join(here, '..')
const API = (process.env.DBU_API ?? 'http://127.0.0.1:8787').replace(/\/+$/, '')
const LOCAL = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(API)
if (!LOCAL) { console.error('smoke.mjs wipes its database: local dev servers only'); process.exit(2) }
const PREVIEW = process.env.DBU_D1 === 'preview'
const vars = Object.fromEntries(readFileSync(join(serverDir, '.dev.vars'), 'utf8').split('\n').filter((l) => /^\w+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]))
const SECRET = vars.RUN_SECRET, ADMIN = vars.ADMIN_KEY
const floors = JSON.parse(readFileSync(join(serverDir, 'src', 'floors.json'), 'utf8')).courses
const online = await import(join(serverDir, '..', 'src', 'online.ts'))

let pass = 0, failN = 0
function check(ok, what, detail = '') {
  if (ok) { pass++; console.log(`  ok   ${what}`) } else { failN++; console.log(`  FAIL ${what} ${detail}`) }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let ipN = 0
const runTag = randomBytes(2).readUInt16BE(0) % 200
const freshIp = () => `10.${runTag}.${Math.floor(++ipN / 250)}.${ipN % 250}`
const skip = (what) => console.log(`  skip ${what} (preview: one shared IP)`)

async function req(method, path, { body, auth, ip, origin, admin, raw, headers = {} } = {}) {
  const h = { ...headers }
  if (body !== undefined) h['Content-Type'] = 'application/json'
  if (auth) h.Authorization = `Bearer ${auth.id}:${auth.token}`
  // (Reads are limited per IP: those not tied to a player get an IP of their own.)
  h['CF-Connecting-IP'] = ip ?? (method === 'GET' ? freshIp() : '10.250.0.1')
  if (origin) h.Origin = origin
  if (admin) h['X-Admin-Key'] = admin
  const res = await fetch(API + path, { method, headers: h, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)) })
  const ct = res.headers.get('Content-Type') ?? ''
  const data = ct.includes('json') ? await res.json() : new Uint8Array(await res.arrayBuffer())
  return { status: res.status, data, headers: res.headers }
}
const code = (r) => r.data?.error?.code

const b64url = (b) => Buffer.from(b).toString('base64url')
/** A run token as the server makes it, issued `ageMs` ago (what a real race of that length would hold). */
function forge(player, course, sub, ageMs, ship = 'LANCE') {
  const body = b64url(JSON.stringify({ v: 1, p: player, c: course, s: sub, h: ship, t: Date.now() - ageMs, n: b64url(randomBytes(12)) }))
  return body + '.' + createHmac('sha256', SECRET).update(body).digest('base64url')
}
/** A plausible input tape: n steps of steer, strafe, button bits. */
function tape(course, sub, n, seed) {
  const steps = []
  for (let i = 0; i < n; i++) steps.push([Math.round(Math.sin(i / 40 + seed) * 20) / 20, 0, i % 90 < 60 ? 1 : 3])
  return { course, sub, rivals: '0', assist: 1, engine: 'chromium', countdown: true, grid: 3, time: n / 60, steps }
}
const replayOf = async (t) => Buffer.from(await online.encodeReplay(t)).toString('base64')
async function newPlayer(name) {
  const ip = freshIp()
  const r = await req('POST', '/v1/players', { body: { name }, ip })
  if (r.status !== 201) throw new Error(`create ${name}: ${r.status} ${JSON.stringify(r.data)}`)
  return { ...r.data, ip }
}
async function finish(p, token, timeMs, replay, extra = {}) {
  return req('POST', '/v1/runs/finish', { auth: p, ip: p.ip, body: { runToken: token, timeMs, replay, meta: { rivals: '0', assist: 1, engine: 'chromium' }, ...extra } })
}

// ── 0. a clean local database ──
const toml = readFileSync(join(serverDir, 'wrangler.toml'), 'utf8')
const prodId = /^database_id\s*=\s*"([^"]+)"/m.exec(toml)?.[1], previewId = /^preview_database_id\s*=\s*"([^"]+)"/m.exec(toml)?.[1]
if (PREVIEW && (!previewId || previewId === prodId)) { console.error('DBU_D1=preview needs a preview_database_id (not the production id) in wrangler.toml'); process.exit(2) }
// (DBU_PERSIST=<dir>: a worker copy with its own local database — `wrangler dev --persist-to <dir>` — so a run of this suite
//  leaves the seeded one alone.)
const where = PREVIEW ? ['--remote', '--preview'] : ['--local', ...(process.env.DBU_PERSIST ? ['--persist-to', process.env.DBU_PERSIST] : [])]
const d1 = (sql) => JSON.parse(execFileSync(join(serverDir, 'node_modules', '.bin', 'wrangler'), ['d1', 'execute', 'DB', ...where, '--json', '--command', sql], { cwd: serverDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))
if (!process.argv.includes('--keep')) {
  d1('DELETE FROM runs; DELETE FROM pbs; DELETE FROM boards; DELETE FROM achievements; DELETE FROM ratelimits; DELETE FROM players;')
  // Two year-old runs (the cron prunes old runs that are no one's best and hold no replay): one a best, one not.
  d1(`INSERT INTO runs (player, course, sub, ship, time_ms, created, flags, nonce) VALUES ('oldoldoldold', 'drag', 'race', 'LANCE', 50000, 1000, 0, 'old-best'), ('oldoldoldold', 'drag', 'race', 'LANCE', 52000, 2000, 0, 'old-plain');
      INSERT INTO pbs (course, sub, player, time_ms, at, run_id, ship) SELECT course, sub, player, time_ms, created, id, ship FROM runs WHERE nonce = 'old-best';`)
}
try { await fetch(`${API}/cdn-cgi/local/explorer/api/local/observability/clear`, { method: 'POST' }) } catch { /* traces optional */ }

console.log('health, routing, CORS')
{
  const h = await req('GET', '/v1/health')
  check(h.status === 200 && h.data.ok === true && h.data.courses === Object.keys(floors).length, 'GET /v1/health', JSON.stringify(h.data))
  check((await req('GET', '/v1/nope')).status === 404, 'unknown route → 404 not_found')
  const m = await req('PUT', '/v1/runs/start')
  check(m.status === 405 && code(m) === 'method_not_allowed', 'wrong method → 405 method_not_allowed')
  // (wrangler's remote-preview proxy refuses any request with a foreign Origin itself — "Disallowed remote preview
  //  request" — so the worker's CORS can only be checked locally.)
  if (PREVIEW) console.log('  skip CORS checks (preview: the wrangler proxy blocks Origin headers)')
  else {
    const pre = await req('OPTIONS', '/v1/runs/start', { origin: 'http://localhost:5417', headers: { 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization,content-type' } })
    check(pre.status === 204 && pre.headers.get('Access-Control-Allow-Origin') === 'http://localhost:5417' && /Authorization/.test(pre.headers.get('Access-Control-Allow-Headers') ?? ''), 'preflight from an allowed origin → 204 + CORS')
    const ok = await req('GET', '/v1/health', { origin: 'https://distance-between-us.keshav-madhav.com' })
    check(ok.status === 200 && ok.headers.get('Access-Control-Allow-Origin') === 'https://distance-between-us.keshav-madhav.com', 'GET from the public site origin → ACAO set')
    const bad = await req('GET', '/v1/health', { origin: 'https://evil.example' })
    check(bad.status === 403 && code(bad) === 'origin_not_allowed' && !bad.headers.get('Access-Control-Allow-Origin'), 'other origin → 403 origin_not_allowed')
  }
}

console.log('players: create, names, auth, rename')
const A = await newPlayer('Racer')
const B = await newPlayer('R4CER') // the same skeleton as Racer → a #tag
const C = await newPlayer('Kshitij')
const D = await newPlayer('Cockpit Ace')
const E = await newPlayer('Banned Soon')
const F = await newPlayer('Scunthorpe')
check(A.tag === 0 && A.display === 'Racer' && /^[a-km-np-z2-9]{12}$/.test(A.id) && A.token.length === 43, 'POST /v1/players → id + 32-byte token', JSON.stringify(A))
check(B.tag >= 1000 && B.tag <= 9999 && B.display === `R4CER#${B.tag}`, 'look-alike name gets a #tag', B.display)
check(C.tag === 0 && D.tag === 0 && F.tag === 0, 'innocent names with rude substrings pass (Kshitij, Cockpit Ace, Scunthorpe)')
for (const [name, want] of [['A', 'name_invalid'], ['x'.repeat(17), 'name_invalid'], ['<script>', 'name_invalid'], ['FuckFace', 'name_rejected'], ['sh1t', 'name_rejected'], ['ADMIN', 'name_rejected'], [42, 'name_invalid']]) {
  const r = await req('POST', '/v1/players', { body: { name }, ip: freshIp() })
  check(r.status === 400 && code(r) === want, `bad name ${JSON.stringify(name)} → 400 ${want}`, `${r.status} ${code(r)}`)
}
{
  const r = await req('POST', '/v1/players', { raw: '{nope', headers: { 'Content-Type': 'application/json' }, ip: freshIp() })
  check(r.status === 400 && code(r) === 'bad_json', 'malformed JSON → 400 bad_json')
  if (PREVIEW) skip('create: 6th from one IP in an hour → 429')
  else {
    const ip = freshIp(), got = []
    for (let i = 0; i < 6; i++) got.push(await req('POST', '/v1/players', { body: { name: `Flood ${i}` }, ip }))
    const last = got[5]
    check(got.slice(0, 5).every((x) => x.status === 201) && last.status === 429 && code(last) === 'rate_limited' && Number(last.headers.get('Retry-After')) > 0, 'create: 6th from one IP in an hour → 429 rate_limited + Retry-After', got.map((x) => x.status).join(','))
  }
}
{
  const r = await req('GET', '/v1/players/me', { auth: A })
  check(r.status === 200 && r.data.id === A.id && r.data.display === 'Racer', 'GET /v1/players/me')
  const wrong = await req('GET', '/v1/players/me', { auth: { id: A.id, token: B.token } })
  check(wrong.status === 401 && code(wrong) === 'unauthorized', 'wrong token → 401 unauthorized')
  const none = await req('GET', '/v1/players/me')
  check(none.status === 401, 'no Authorization → 401')
  const mal = await req('GET', '/v1/players/me', { headers: { Authorization: 'Bearer nonsense' } })
  check(mal.status === 401, 'malformed Authorization → 401')
  const rn = await req('PATCH', '/v1/players/me', { auth: A, ip: A.ip, body: { name: 'Racer Prime' } })
  check(rn.status === 200 && rn.data.display === 'Racer Prime' && rn.data.tag === 0, 'PATCH /v1/players/me renames', JSON.stringify(rn.data))
  const rnCase = await req('PATCH', '/v1/players/me', { auth: A, ip: A.ip, body: { name: 'RACER PRIME' } })
  check(rnCase.status === 200 && rnCase.data.tag === 0, 'renaming to a case variant keeps the tag')
  const clash = await req('PATCH', '/v1/players/me', { auth: B, ip: B.ip, body: { name: 'racer prime' } })
  check(clash.status === 200 && clash.data.tag >= 1000, 'renaming onto a taken name gets a #tag', JSON.stringify(clash.data))
  const badRn = await req('PATCH', '/v1/players/me', { auth: B, ip: B.ip, body: { name: 'nazi' } })
  check(badRn.status === 400 && code(badRn) === 'name_rejected', 'rename to an abusive name → 400 name_rejected')
}

console.log('runs: start (real tokens, finished later after real time passes)')
const COURSE = 'senbon', SUB = 'race', FLOOR = floors[COURSE].floorMs
const tickets = {}
const realStart = Date.now()
for (const p of [A, B, C, D]) {
  const r = await req('POST', '/v1/runs/start', { auth: p, body: { course: COURSE, sub: SUB, ship: 'needle' } })
  tickets[p.id] = r.data.runToken
  if (p === A) check(r.status === 200 && typeof r.data.runToken === 'string' && r.data.expiresAt - Date.now() > 29 * 60_000, 'POST /v1/runs/start → signed token, ~30 min', JSON.stringify(r.data))
}
{
  const r1 = await req('POST', '/v1/runs/start', { auth: A, body: { course: 'atlantis', sub: SUB, ship: 'LANCE' } })
  check(r1.status === 400 && code(r1) === 'course_unknown', 'start: unknown course → 400 course_unknown')
  const r2 = await req('POST', '/v1/runs/start', { auth: A, body: { course: COURSE, sub: 'speedrun', ship: 'LANCE' } })
  check(r2.status === 400 && code(r2) === 'sub_unknown', 'start: unknown format → 400 sub_unknown')
  const r3 = await req('POST', '/v1/runs/start', { body: { course: COURSE, sub: SUB, ship: 'LANCE' } })
  check(r3.status === 401, 'start without auth → 401')
  const r4 = await req('POST', '/v1/runs/start', { auth: A, body: { course: COURSE, sub: SUB, ship: '../../etc' } })
  check(r4.status === 400, 'start: bad ship → 400')
}

console.log('finish: rejections')
{
  const fresh = (await req('POST', '/v1/runs/start', { auth: A, body: { course: COURSE, sub: SUB, ship: 'LANCE' } })).data.runToken
  const [body, sig] = fresh.split('.')
  const tampered = body + '.' + (sig[0] === 'A' ? 'B' : 'A') + sig.slice(1)
  let r = await finish(A, tampered, FLOOR + 5000)
  check(r.status === 403 && code(r) === 'token_invalid', 'tampered signature → 403 token_invalid', `${r.status} ${code(r)}`)
  r = await finish(A, 'garbage.token', FLOOR + 5000)
  check(r.status === 403 && code(r) === 'token_invalid', 'garbage token → 403 token_invalid')
  const forgedOtherKey = body + '.' + createHmac('sha256', 'not-the-secret-0123456789').update(body).digest('base64url')
  r = await finish(A, forgedOtherKey, FLOOR + 5000)
  check(r.status === 403 && code(r) === 'token_invalid', 'token signed with another key → 403 token_invalid')
  r = await finish(B, forge(A.id, COURSE, SUB, 60_000), FLOOR + 5000)
  check(r.status === 403 && code(r) === 'token_mismatch', "another player's token → 403 token_mismatch")
  r = await finish(A, forge(A.id, COURSE, SUB, 31 * 60_000), FLOOR + 5000)
  check(r.status === 403 && code(r) === 'token_expired', 'token older than 30 min → 403 token_expired')
  r = await finish(A, forge(A.id, COURSE, SUB, 60_000), FLOOR - 10)
  check(r.status === 422 && code(r) === 'time_too_fast' && r.data.error.floorMs === FLOOR, `time under the course floor (${FLOOR} ms) → 422 time_too_fast`)
  r = await finish(A, fresh, FLOOR + 5000)
  check(r.status === 422 && code(r) === 'time_implausible', 'time longer than the real time since the token → 422 time_implausible', `${r.status} ${code(r)}`)
  r = await finish(A, forge(A.id, COURSE, SUB, 60_000), 20000.5)
  check(r.status === 400 && code(r) === 'bad_request', 'fractional timeMs → 400 bad_request')
  r = await finish(A, forge(A.id, COURSE, SUB, 60_000), FLOOR + 5000, Buffer.from(randomBytes(65 * 1024 + 1)).toString('base64'))
  check(r.status === 413 && code(r) === 'replay_too_large', 'replay over 64 KB → 413 replay_too_large', `${r.status} ${code(r)}`)
  r = await finish(A, forge(A.id, COURSE, SUB, 60_000), FLOOR + 5000, Buffer.from('definitely not a replay, just text').toString('base64'))
  check(r.status === 400 && code(r) === 'replay_invalid', 'replay that is not a DBU tape → 400 replay_invalid')
  r = await req('POST', '/v1/runs/finish', { auth: A, raw: JSON.stringify({ runToken: fresh, timeMs: 20000, replay: 'A'.repeat(320_000) }), headers: { 'Content-Type': 'application/json' } })
  check(r.status === 413 && code(r) === 'payload_too_large', 'request body over ~90 KB → 413 payload_too_large')
}

console.log('finish: real runs (waiting out the race clock)')
const times = new Map([[A.id, FLOOR + 380], [B.id, 15000], [C.id, 16000], [D.id, 17000]])
const tapes = new Map()
{
  const wait = Math.max(...times.values()) - 3000 + 500 - (Date.now() - realStart)
  if (wait > 0) { console.log(`  … ${Math.ceil(wait / 1000)} s until the slowest claimed time is plausible`); await sleep(wait) }
  const res = {}
  for (const p of [A, B, C, D]) {
    const t = tape(COURSE, SUB, Math.round((times.get(p.id) / 1000) * 60) + 180, p.tag + 1)
    tapes.set(p.id, t)
    res[p.id] = await finish(p, tickets[p.id], times.get(p.id), await replayOf(t))
  }
  const a = res[A.id]
  check(a.status === 200 && a.data.rank === 1 && a.data.improved === true && a.data.pb === times.get(A.id) && a.data.ghostKept === true, 'POST /v1/runs/finish → rank, total, pb, improved', JSON.stringify(a.data))
  check(res[D.id].status === 200 && res[D.id].data.rank === 4 && res[D.id].data.total === 4, 'fourth finisher: rank 4 of 4', JSON.stringify(res[D.id].data))
  A.pbRun = a.data.runId
  const again = await finish(A, tickets[A.id], times.get(A.id))
  check(again.status === 200 && again.data.duplicate === true && again.data.runId === a.data.runId && again.data.rank === 1, 'the same finish sent twice (a retry) → 200, the first run\'s result, duplicate: true', JSON.stringify(again.data))
  const other = await finish(A, tickets[A.id], times.get(A.id) + 1)
  check(other.status === 409 && code(other) === 'token_used', 'the same run token with another time → 409 token_used')
  const runsA = (await req('GET', `/v1/admin/runs?player=${A.id}`, { admin: ADMIN })).data.runs
  check(runsA.length === 1, 'still one run stored for that token', `${runsA.length}`)
}
{
  // More of the board, from tokens aged like real races.
  const e = await finish(E, forge(E.id, COURSE, SUB, 60_000), 15500, await replayOf(tape(COURSE, SUB, 1100, 7)))
  const f = await finish(F, forge(F.id, COURSE, SUB, 60_000), 18000, await replayOf(tape(COURSE, SUB, 1260, 8)))
  check(e.status === 200 && e.data.rank === 3 && f.data.rank === 6 && f.data.total === 6, 'two more finishers slot in by time', `${JSON.stringify(e.data)} ${JSON.stringify(f.data)}`)
  const slower = await finish(A, forge(A.id, COURSE, SUB, 60_000), 16500, await replayOf(tape(COURSE, SUB, 1170, 9)))
  check(slower.status === 200 && slower.data.improved === false && slower.data.pb === times.get(A.id) && slower.data.rank === 1 && slower.data.ghostKept === true, 'a slower run: improved false, pb unchanged, its replay kept (top 50)', JSON.stringify(slower.data))
  A.slowRun = slower.data.runId
  const faster = await finish(A, forge(A.id, COURSE, SUB, 60_000), FLOOR + 150, await replayOf(tape(COURSE, SUB, 1030, 10)))
  check(faster.status === 200 && faster.data.improved === true && faster.data.pb === FLOOR + 150, 'a faster run: improved true, new pb', JSON.stringify(faster.data))
  A.oldPb = A.pbRun; A.pbRun = faster.data.runId
}

console.log('boards')
{
  const b = await req('GET', `/v1/boards/${COURSE}?sub=${SUB}&limit=3&around=${C.id}`)
  const top = b.data.top ?? []
  check(b.status === 200 && b.data.total === 6 && top.length === 3 && top.map((x) => x.player).join() === [A.id, B.id, E.id].join() && top.map((x) => x.rank).join() === '1,2,3', 'GET /v1/boards/:course → top 3 in time order', JSON.stringify(top.map((x) => [x.rank, x.display, x.timeMs])))
  check(top[0].timeMs === FLOOR + 150 && top[0].ghost === true && top[0].runId === A.pbRun && top[0].display === 'RACER PRIME' && top[0].ship === 'LANCE' && top.find((x) => x.player === B.id)?.ship === 'NEEDLE', 'entries carry time, ghost flag, run id, name, ship')
  const ar = b.data.around ?? []
  check(b.data.me?.rank === 4 && ar.map((x) => x.rank).join() === '2,3,4,5,6' && ar[2].player === C.id && ar[4].player === F.id, 'around=<player> → two either side, ranks right', JSON.stringify(ar.map((x) => [x.rank, x.display])))
  const def = await req('GET', `/v1/boards/${COURSE}`)
  check(def.status === 200 && def.data.sub === 'race' && def.data.top.length === 6 && def.data.me === null && def.data.around === null, 'defaults: sub=race, limit 10, no around')
  const nobody = await req('GET', `/v1/boards/${COURSE}?around=aaaaaaaaaaaa`)
  check(nobody.status === 200 && nobody.data.me === null, 'around a player not on the board → me null')
  const empty = await req('GET', '/v1/boards/skyway?sub=duel')
  check(empty.status === 200 && empty.data.total === 0 && empty.data.top.length === 0, 'an empty board')
  check((await req('GET', '/v1/boards/atlantis')).status === 404, 'unknown course → 404')
  check((await req('GET', `/v1/boards/${COURSE}?sub=nope`)).status === 400, 'unknown sub → 400')
  check((await req('GET', `/v1/boards/${COURSE}?around=../x`)).status === 400, 'bad around → 400')
}

console.log('boards: span, since (this week)')
{
  const s3 = await req('GET', `/v1/boards/${COURSE}?sub=${SUB}&limit=1&around=${C.id}&span=3`)
  check(s3.status === 200 && s3.data.top.length === 1 && (s3.data.around ?? []).map((x) => x.rank).join() === '1,2,3,4,5,6', 'span=3 → three either side (clipped to the board)', JSON.stringify((s3.data.around ?? []).map((x) => x.rank)))
  const s1 = await req('GET', `/v1/boards/${COURSE}?sub=${SUB}&around=${C.id}&span=1`)
  check((s1.data.around ?? []).map((x) => x.rank).join() === '3,4,5' && s1.data.me?.player === C.id, 'span=1 → one either side')
  for (const bad of ['0', '11', 'x', '2.5']) check((await req('GET', `/v1/boards/${COURSE}?around=${C.id}&span=${bad}`)).status === 400, `span=${bad} → 400`)
  // B's runs, and A's best run, moved 10 days back: this week's board has no B, and A at A's best run of the week.
  const DAY = 86_400_000
  d1(`UPDATE runs SET created = created - ${10 * DAY} WHERE (player = '${B.id}' AND course = '${COURSE}' AND sub = '${SUB}') OR id = ${A.pbRun}`)
  const since = Date.now() - 7 * DAY
  const wk = await req('GET', `/v1/boards/${COURSE}?sub=${SUB}&since=${since}&limit=10&around=${C.id}&span=1`)
  const wt = wk.data.top ?? []
  check(wk.status === 200 && wk.data.total === 5 && wt.map((x) => x.player).join() === [A.id, E.id, C.id, D.id, F.id].join() && wt.map((x) => x.rank).join() === '1,2,3,4,5', 'since=<a week ago> → only runs set since, each player once, ranked', JSON.stringify(wt.map((x) => [x.rank, x.display, x.timeMs])))
  check(wt[0].timeMs === FLOOR + 380 && wt[0].runId !== A.pbRun && wt[0].display === 'RACER PRIME', "a player's best of the week, not their all-time best (that run is older)", JSON.stringify(wt[0]))
  check(wk.data.me?.rank === 3 && (wk.data.around ?? []).map((x) => x.player).join() === [E.id, C.id, D.id].join(), 'since + around + span: me and one either side, by this week\'s ranks')
  const all = await req('GET', `/v1/boards/${COURSE}?sub=${SUB}&limit=10`)
  check(all.data.total === 6 && all.data.top[1].player === B.id && all.data.top[0].runId === A.pbRun, 'the all-time board is unchanged')
  const later = await req('GET', `/v1/boards/${COURSE}?sub=${SUB}&since=${Date.now() + DAY}`)
  check(later.status === 200 && later.data.total === 0 && later.data.top.length === 0, 'since in the future → an empty board')
  check((await req('GET', `/v1/boards/${COURSE}?since=${Date.now() - 40 * DAY}`)).status === 400, 'since over 31 days ago → 400')
  check((await req('GET', `/v1/boards/${COURSE}?since=yesterday`)).status === 400, 'since not a number → 400')
  d1(`UPDATE runs SET created = created + ${10 * DAY} WHERE (player = '${B.id}' AND course = '${COURSE}' AND sub = '${SUB}') OR id = ${A.pbRun}`)
}

console.log('splits: where you lose time (gate times with the finish, on the board\'s entries)')
{
  const course = 'circuit', sub = 'trial', fl = floors[course].floorMs, K = floors[course].gates ?? 12
  // (Evenly spaced, or bunched toward the end: two runners' profiles; the last split is the run's time.)
  const sp = (t, k = 1) => Array.from({ length: K }, (_, i) => (i === K - 1 ? t : Math.round(t * Math.pow((i + 1) / K, k))))
  const S1 = await newPlayer('Splitter One'), S2 = await newPlayer('Splitter Two'), S3 = await newPlayer('Splitter Three')
  const t1 = fl + 3000, t2 = fl + 4200, t3 = fl + 3600
  const f1 = await finish(S1, forge(S1.id, course, sub, 120_000), t1, undefined, { splits: sp(t1) })
  const f2 = await finish(S2, forge(S2.id, course, sub, 120_000), t2, undefined, { splits: sp(t2, 1.15) })
  const f3 = await finish(S3, forge(S3.id, course, sub, 120_000), t3)
  check(f1.status === 200 && f2.status === 200 && f3.status === 200, `finishes with ${K} gate splits (and one without) → 200`, `${f1.status} ${f2.status} ${f3.status} ${code(f1) ?? ''}`)
  const b = await req('GET', `/v1/boards/${course}?sub=${sub}&limit=10&around=${S2.id}`)
  const e1 = b.data.top?.find((x) => x.player === S1.id), e2 = b.data.top?.find((x) => x.player === S2.id), e3 = b.data.top?.find((x) => x.player === S3.id)
  check(e1?.splits === sp(t1).join(',') && e2?.splits === sp(t2, 1.15).join(','), "board entries carry their run's splits, exactly as sent", `${e1?.splits?.slice(0, 40)}…`)
  check(e3 && !('splits' in e3), 'an entry whose run sent none carries no splits key')
  check(b.data.me?.splits === e2.splits && b.data.around?.find((x) => x.player === S1.id)?.splits === e1.splits, 'me and around carry them too')
  const wk = await req('GET', `/v1/boards/${course}?sub=${sub}&since=${Date.now() - 86_400_000}&limit=5`)
  check(wk.data.top?.find((x) => x.player === S1.id)?.splits === e1.splits, 'this week\'s board carries them (the week\'s run)')
  const st1 = online.sectorTimes(online.parseSplits(e1.splits), e1.timeMs), st2 = online.sectorTimes(online.parseSplits(e2.splits), e2.timeMs)
  const d = online.sectorDeltas(online.parseSplits(e1.splits), e1.timeMs, online.parseSplits(e2.splits), e2.timeMs)
  check(st1.length === Math.min(6, K - 1) && st1.reduce((a, x) => a + x, 0) === t1 && d.reduce((a, x) => a + x, 0) === t1 - t2 && d.some((x) => x > 0) && d.some((x) => x < 0), 'sectors add up to the board time; the gaps add up to the gap — faster overall, slower in a sector', JSON.stringify(d))
  const bad = [
    ['one split too few', sp(t1).slice(1)], ['one too many', [...sp(t1), t1]], ['a split going back', (() => { const a = sp(t1); a[3] = a[2] - 1; return a })()],
    ['a split past the time', (() => { const a = sp(t1); a[K - 1] = t1 + 1; return a })()], ['a negative split', (() => { const a = sp(t1); a[0] = -5; return a })()],
    ['a fraction', (() => { const a = sp(t1); a[1] = a[1] + 0.5; return a })()], ['a string of them', sp(t1).join(',')], ['digits as strings', sp(t1).map(String)], ['an object', { 0: 1 }],
  ]
  for (const [what, v] of bad) {
    const r = await finish(S3, forge(S3.id, course, sub, 120_000), t1, undefined, { splits: v })
    check(r.status === 400 && code(r) === 'splits_invalid', `splits: ${what} → 400 splits_invalid`, `${r.status} ${code(r)}`)
  }
  // The client (src/online.ts): splits refused are dropped and the run posted without them; good ones post.
  online.setApiBase(API)
  online.forgetPlayer()
  const w = await online.createPlayer('Split Wrapper')
  const wb = await online.finishRun(forge(w.id, course, sub, 120_000), t3 - 100, null, undefined, [...sp(t3 - 100).slice(0, -2), t3 - 100])
  const w1 = await online.finishRun(forge(w.id, course, sub, 120_000), t3 - 200, null, undefined, sp(t3 - 200))
  const wbE = (await req('GET', `/v1/boards/${course}?sub=${sub}&limit=10`)).data.top.find((x) => x.player === w.id)
  check(wb?.improved === true && w1?.improved === true && wbE?.splits === sp(t3 - 200).join(','), 'finishRun: refused splits dropped (the run still posts), good ones kept', `${JSON.stringify(wb)} ${wbE?.splits?.slice(0, 30)}`)
  online.forgetPlayer()
}

console.log('places: every board of a format at a glance, and one player\'s place on each')
{
  // C on a second board (oval, nobody else there) — C's places: oval #1 of 1, senbon #4 of 6.
  const o = await finish(C, forge(C.id, 'oval', SUB, 90_000), floors.oval.floorMs + 4000)
  check(o.status === 200 && o.data.rank === 1 && o.data.total === 1, 'a run on a second course', JSON.stringify(o.data))
  const r = await req('GET', `/v1/places?sub=${SUB}&player=${C.id}`)
  const sb = r.data.boards?.find((x) => x.course === COURSE), ob = r.data.boards?.find((x) => x.course === 'oval')
  check(r.status === 200 && r.data.sub === SUB && r.data.player === C.id && sb?.total === 6 && ob?.total === 1, 'GET /v1/places → each board with runners and its total', JSON.stringify(r.data.boards))
  check(sb?.record?.player === A.id && sb.record.timeMs === FLOOR + 150 && sb.record.display === 'RACER PRIME' && ob?.record?.player === C.id, "each board's record: the fastest, by name", JSON.stringify(sb?.record))
  check(!r.data.boards.some((x) => x.course === 'skyway' || x.total === 0), 'boards nobody is on are left out')
  const pl = r.data.places ?? []
  check(pl.length === 2 && pl[0].course === 'oval' && pl[0].rank === 1 && pl[1].course === COURSE && pl[1].rank === 4 && pl[1].timeMs === 16000, "the player's place on each board they're on, with their time", JSON.stringify(pl))
  const fRow = (await req('GET', `/v1/places?sub=${SUB}&player=${F.id}`)).data.places?.find((x) => x.course === COURSE)
  check(fRow?.rank === 6, 'last on a board → #6', JSON.stringify(fRow))
  const anon = await req('GET', `/v1/places?sub=${SUB}`)
  check(anon.status === 200 && anon.data.places === null && anon.data.boards.length === r.data.boards.length, 'without a player → the boards only (places null)')
  const none = await req('GET', `/v1/places?sub=duel&player=${C.id}`)
  check(none.status === 200 && Array.isArray(none.data.places) && none.data.places.length === 0, 'a format they have no time in → no places')
  const nobody = await req('GET', '/v1/places?sub=trial&player=aaaaaaaaaaaa')
  check(nobody.status === 200 && nobody.data.places.length === 0, 'an unknown player → no places (no error)')
  check((await req('GET', '/v1/places')).data.sub === 'race', 'default sub: race')
  check((await req('GET', '/v1/places?sub=nope')).status === 400, 'unknown sub → 400')
  check((await req('GET', '/v1/places?sub=race&player=../x')).status === 400, 'bad player id → 400')
  check((await req('POST', '/v1/places?sub=race')).status === 405, 'POST → 405')
  // A faster run moves the place at once (the finish forgets the format's index).
  const up = await finish(C, forge(C.id, COURSE, SUB, 60_000), FLOOR + 480)
  const r2 = await req('GET', `/v1/places?sub=${SUB}&player=${C.id}`)
  check(up.data.rank === 2 && r2.data.places.find((x) => x.course === COURSE)?.rank === 2 && r2.data.places.find((x) => x.course === COURSE)?.timeMs === FLOOR + 480, 'after a faster run the place follows', JSON.stringify(r2.data.places))
}

console.log('ghosts')
{
  // (A's first best, beaten since, is still among this course's 50 fastest replays: it stays.)
  const old = await req('GET', `/v1/ghosts/${A.oldPb}`)
  check(old.status === 200, "a superseded pb still in the course's 50 fastest keeps its replay")
  const dRun = (await req('GET', `/v1/boards/${COURSE}?limit=6`)).data.top.find((x) => x.player === D.id).runId
  const g = await req('GET', `/v1/ghosts/${dRun}`)
  const decoded = g.status === 200 ? await online.decodeReplay(g.data) : null
  const sent = tapes.get(D.id)
  check(g.status === 200 && g.headers.get('Content-Type') === 'application/octet-stream' && g.headers.get('X-DBU-Course') === COURSE && Number(g.headers.get('X-DBU-Time-Ms')) === 17000, 'GET /v1/ghosts/:runId → bytes + headers')
  check(decoded && decoded.course === COURSE && decoded.steps.length === sent.steps.length && decoded.steps.every((s, i) => s[0] === Math.fround(sent.steps[i][0]) && s[2] === sent.steps[i][2]) && decoded.game === 'dbu-inputs', 'the ghost decodes back to the tape sent (ReplayFile shape)')
  check((await req('GET', '/v1/ghosts/999999')).status === 404, 'unknown run → 404 ghost_not_found')
  check((await req('GET', '/v1/ghosts/abc')).status === 400, 'non-numeric run id → 400')
}

console.log('replay retention: personal bests + the 50 fastest per course and format')
{
  const course = 'lantern', sub = 'trial', fl = floors[course].floorMs
  const ps = [A, B, C, D, E, F]
  const rep = await replayOf(tape(course, sub, 1200, 3))
  let n = 0, allOk = true
  for (let round = 0; round < 9; round++) {
    for (const [i, p] of ps.entries()) {
      // Each player's runs get slower round by round; players interleave.
      const r = await finish(p, forge(p.id, course, sub, 120_000), fl + 1000 + round * 600 + i * 50, rep)
      allOk &&= r.status === 200; n++
    }
  }
  const list = await req('GET', `/v1/admin/runs?limit=200`, { admin: ADMIN })
  const mine = list.data.runs.filter((r) => r.course === course && r.sub === sub)
  const kept = mine.filter((r) => r.ghost).length
  const board = await req('GET', `/v1/boards/${course}?sub=${sub}&limit=6`)
  const pbsKept = board.data.top.every((x) => x.ghost)
  check(allOk && mine.length === n && kept === 50 && pbsKept, `${n} runs → exactly 50 replays kept, every personal best among them`, `ok=${allOk} runs=${mine.length} kept=${kept} pbs=${pbsKept}`)
  const slowest = [...mine].sort((a, b) => b.time_ms - a.time_ms).slice(0, n - 50)
  check(slowest.every((r) => !r.ghost), 'the slowest non-best runs hold no replay')
}

console.log('finish rate limit')
{
  const G = await newPlayer('Grinder')
  const course = 'magma', fl = floors[course].floorMs
  const statuses = []
  let last
  for (let i = 0; i < 41; i++) { last = await finish(G, forge(G.id, course, 'race', 120_000), fl + 2000 + i * 10); statuses.push(last.status) }
  check(statuses.slice(0, 40).every((s) => s === 200) && last.status === 429 && code(last) === 'rate_limited' && Number(last.headers.get('Retry-After')) > 0, 'finish: 41st in 10 min from one player → 429 rate_limited', statuses.filter((s) => s !== 200).join(','))
  const noReplayFlag = (await req('GET', `/v1/admin/runs?player=${G.id}&limit=1`, { admin: ADMIN })).data.runs[0]
  check(noReplayFlag && (noReplayFlag.flags & 2) === 2 && noReplayFlag.ghost === 0, 'a run sent without a replay is flagged 2, no ghost')
}

console.log('history, achievements')
{
  const h = await req('GET', `/v1/players/${A.id}/history?limit=5`)
  check(h.status === 200 && h.data.player.id === A.id && h.data.runs.length === 5 && h.data.runs[0].id > h.data.runs[4].id && h.data.pbs.some((x) => x.course === COURSE && x.timeMs === FLOOR + 150), 'GET /v1/players/:id/history → newest runs + personal bests', JSON.stringify(h.data.pbs))
  check((await req('GET', '/v1/players/aaaaaaaaaaaa/history')).status === 404, 'history of an unknown player → 404')
  const a1 = await req('POST', '/v1/players/me/achievements', { auth: A, body: { ids: ['first-finish', 'gold-senbon', 'first-finish'] } })
  check(a1.status === 200 && a1.data.added === 2 && a1.data.achievements.length === 2, 'POST /v1/players/me/achievements → added 2', JSON.stringify(a1.data))
  const a2 = await req('POST', '/v1/players/me/achievements', { auth: A, body: { ids: ['gold-senbon'] } })
  check(a2.status === 200 && a2.data.added === 0, 'reporting the same unlock again adds nothing')
  const a3 = await req('GET', '/v1/players/me/achievements', { auth: A })
  check(a3.status === 200 && a3.data.achievements.map((x) => x.id).sort().join() === 'first-finish,gold-senbon', 'GET /v1/players/me/achievements')
  const a4 = await req('POST', '/v1/players/me/achievements', { auth: A, body: { ids: ['<bad id>'] } })
  check(a4.status === 400, 'bad achievement id → 400')
  check((await req('GET', '/v1/players/me/achievements')).status === 401, 'achievements without auth → 401')
}

console.log('moderation')
{
  check((await req('DELETE', `/v1/runs/${A.pbRun}`)).status === 401, 'admin without key → 401')
  check((await req('DELETE', `/v1/runs/${A.pbRun}`, { admin: 'wrong-key-0123456789' })).status === 401, 'admin with a wrong key → 401')
  const flagged = await req('GET', '/v1/admin/runs?flagged=1', { admin: ADMIN })
  check(flagged.status === 200 && flagged.data.runs.length > 0 && flagged.data.runs.every((r) => (r.flags & 1) === 1) && flagged.data.runs.some((r) => r.id === A.pbRun), 'GET /v1/admin/runs?flagged=1 lists near-floor runs', `${flagged.data.runs?.length}`)
  const del = await req('DELETE', `/v1/runs/${A.pbRun}`, { admin: ADMIN })
  check(del.status === 200 && del.data.deleted === A.pbRun && del.data.pb?.timeMs === times.get(A.id), 'DELETE /v1/runs/:id → the pb falls back to the next best run', JSON.stringify(del.data))
  check((await req('GET', `/v1/ghosts/${A.pbRun}`)).status === 404, 'a deleted run has no ghost')
  check((await req('DELETE', `/v1/runs/${A.pbRun}`, { admin: ADMIN })).status === 404, 'deleting it again → 404')
  const ban = await req('POST', `/v1/players/${E.id}/ban`, { admin: ADMIN, body: { reason: 'test' } })
  check(ban.status === 200 && ban.data.banned === true, 'POST /v1/players/:id/ban')
  const b = await req('GET', `/v1/boards/${COURSE}?limit=10`)
  check(b.data.total === 5 && !b.data.top.some((x) => x.player === E.id), 'a banned player is off the board, total recounted', JSON.stringify(b.data.top.map((x) => x.display)))
  const eMe = await req('GET', '/v1/players/me', { auth: E })
  check(eMe.status === 403 && code(eMe) === 'banned', 'a banned player is refused → 403 banned')
  check((await req('GET', `/v1/players/${E.id}/history`)).status === 404, "a banned player's history → 404")
  const un = await req('POST', `/v1/players/${E.id}/ban`, { admin: ADMIN, body: { banned: false } })
  const b2 = await req('GET', `/v1/boards/${COURSE}?limit=10`)
  check(un.status === 200 && un.data.banned === false && b2.data.total === 6 && b2.data.top.some((x) => x.player === E.id && x.timeMs === 15500), 'unban restores their bests to the boards')
  check((await req('POST', '/v1/players/aaaaaaaaaaaa/ban', { admin: ADMIN })).status === 404, 'banning an unknown player → 404')
}

console.log('client module (src/online.ts) against the server')
{
  online.setApiBase(null)
  check(!online.onlineEnabled() && (await online.createPlayer('Offline')) === null && (await online.board(COURSE)) === null && (await online.startRun(COURSE, 'race', 'LANCE')) === null, 'without VITE_DBU_API every call is a no-op returning null')
  online.setApiBase(API)
  online.forgetPlayer()
  const p = await online.createPlayer('Wrapper Test')
  check(p && online.storedPlayer()?.id === p.id && (await online.me())?.id === p.id, 'createPlayer + me (identity in storage)')
  const rn = await online.rename('Wrapper Two')
  check(rn?.display === 'Wrapper Two' && online.storedPlayer()?.display === 'Wrapper Two', 'rename')
  const t = await online.startRun('canyon', 'trial', 'HALO')
  check(typeof t?.runToken === 'string', 'startRun')
  let threw = false, res
  try { res = await online.finishRun(t.runToken, floors.canyon.floorMs + 3000) } catch { threw = true }
  const err = online.lastError()
  check(!threw && res === null && err instanceof online.OnlineError && err.code === 'time_implausible' && err.status === 422, 'finishRun: a refusal resolves null, lastError() says why (OnlineError code)')
  const id = online.storedPlayer().id
  const fr = await online.finishRun(forge(id, 'canyon', 'trial', 90_000, 'HALO'), floors.canyon.floorMs + 3000, tape('canyon', 'trial', 1600, 2))
  check(fr?.improved === true && fr.rank === 1 && fr.ghostKept === true, 'finishRun with a tape → result', JSON.stringify(fr))
  const bd = await online.board('canyon', { sub: 'trial', around: true })
  check(bd?.me?.player === id && bd.around?.length === 1 && bd.top[0].ghost, 'board(around: true)')
  const pl = await online.places('trial')
  check(pl?.player === id && pl.boards.some((x) => x.course === 'canyon' && x.total === 1 && x.record?.player === id) && pl.places?.length === 1 && pl.places[0].rank === 1, 'places(sub) → the boards, your place on each', JSON.stringify(pl?.places))
  check((await online.places('trial', false))?.places === null, 'places(sub, false) → the boards only')
  const gh = await online.ghost(bd.top[0].runId)
  check(gh && gh.course === 'canyon' && gh.steps.length === 1600 && gh.sub === 'trial', 'ghost() → decoded replay')
  check((await online.history())?.runs.length === 1, 'history()')
  check((await online.unlockAchievements(['wrapper']))?.added === 1 && (await online.achievements())?.length === 1, 'unlockAchievements + achievements')
  online.forgetPlayer()
  check(online.storedPlayer() === null && (await online.startRun('canyon', 'race', 'LANCE')) === null, 'forgetPlayer → auth calls return null')
}

console.log('cron')
{
  let r = await fetch(`${API}/cdn-cgi/local/scheduled`)
  if (r.status !== 200) r = await fetch(`${API}/__scheduled`) // wrangler dev --remote --test-scheduled
  check(r.status === 200, 'scheduled handler runs', `${r.status}`)
  if (!process.argv.includes('--keep')) {
    const left = d1(`SELECT nonce FROM runs WHERE nonce LIKE 'old-%'`)[0].results.map((x) => x.nonce)
    const rl = d1(`SELECT COUNT(*) AS n FROM ratelimits`)[0].results[0].n
    check(left.join() === 'old-best' && rl > 0, 'cron: an old run that is no one\'s best is pruned, an old best stays, current rate windows stay', `${left} ${rl}`)
  }
}

// ── worker time per request, from the dev server's traces: each request's span minus its D1 spans. Wall time, so an
//    upper bound on CPU; on a busy machine the median inflates, the minimum over repeats stays near the real cost. ──
console.log('worker time per request outside D1 (local workerd), min / median of repeats')
try {
  const obs = `${API}/cdn-cgi/local/explorer/api/local/observability`
  const q = async (sql) => (await (await fetch(`${obs}/query`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sql }) })).json()).result.rows
  const all = await q(`SELECT s.duration_ms - COALESCE((SELECT SUM(c.duration_ms) FROM spans c WHERE c.parent_id = s.span_id), 0) FROM spans s WHERE s.parent_id IS NULL AND s.service = 'dbu-online'`)
  const own = all.map((r) => Math.max(0, r[0])).sort((a, b) => a - b)
  console.log(`  all ${own.length} requests above: median ${own[own.length >> 1]} ms`)
  const H = await newPlayer('Timer')
  // The biggest replay the server takes: random analog inputs (the least compressible), just under 64 KB.
  const noisy = (n) => ({ course: 'drag', sub: 'race', steps: Array.from({ length: n }, (_, i) => [Math.sin(i * 1.7) * Math.random(), Math.random() - 0.5, i % 7]) })
  let bigN = 9000, bigBytes
  for (;;) { bigBytes = await online.encodeReplay(noisy(bigN)); if (bigBytes.length <= 64 * 1024) break; bigN -= 300 }
  const big = Buffer.from(bigBytes).toString('base64'), bigMs = Math.ceil((bigN - 900) / 0.06) + 1000
  console.log(`  (big replay: ${bigN} steps, ${bigBytes.length} bytes, for a ${bigMs} ms run)`)
  const small = await replayOf(tape('drag', 'race', 3000, 1))
  const kinds = [
    ['GET board + around', () => req('GET', `/v1/boards/${COURSE}?limit=10&around=${C.id}`)],
    ['POST runs/start', () => req('POST', '/v1/runs/start', { auth: H, body: { course: 'drag', sub: 'race', ship: 'LANCE' } })],
    ['POST runs/finish 5 KB', () => finish(H, forge(H.id, 'drag', 'race', 120_000), floors.drag.floorMs + 9000, small)],
    ['POST runs/finish 64 KB', () => finish(H, forge(H.id, 'drag', 'race', bigMs + 5000), bigMs, big)],
    ['GET ghost', () => req('GET', `/v1/ghosts/${A.oldPb}`)],
  ]
  for (const [name, run] of kinds) {
    await fetch(`${obs}/clear`, { method: 'POST' })
    for (let i = 0; i < 8; i++) { const r = await run(); if (r.status !== 200) console.log(`  (${name}: ${r.status} ${code(r)})`) }
    const t = (await q(`SELECT s.duration_ms - COALESCE((SELECT SUM(c.duration_ms) FROM spans c WHERE c.parent_id = s.span_id), 0) FROM spans s WHERE s.parent_id IS NULL AND s.service = 'dbu-online'`)).map((r) => Math.max(0, r[0])).sort((a, b) => a - b)
    console.log(`  ${name.padEnd(24)} min ${t[0]} ms, median ${t[t.length >> 1]} ms (${t.length} requests)`)
  }
} catch (e) { console.log('  (traces unavailable)', e.message) }

console.log(`\n${pass} passed, ${failN} failed`)
process.exit(failN ? 1 : 0)
