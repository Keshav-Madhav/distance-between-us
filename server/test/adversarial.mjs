#!/usr/bin/env node
// Adversarial test: hostile and edge-case input to every endpoint, and the board's bookkeeping under ties, bans,
// deletions, concurrent finishes and the prune cron. Needs a dev server started with SHORT rate windows, a board memo
// and the rows-read header (the suite reads the limits back from 429 messages and the TTL from Cache-Control):
//   cd server && npx wrangler dev --local --port 8787 --var BOARD_CACHE_S:2 --var DEBUG_METRICS:1 --var PLACE_SCAN:8 \
//     --var RATE_LIMITS:create=3/10,rename=3/10,finish=12/10,finishIp=1000/600,start=10/10,read=30/10
//   node test/adversarial.mjs
// Like smoke.mjs it wipes its database first: the local one, or with DBU_D1=preview the PREVIEW database behind
// `wrangler dev --remote` (wrangler.toml preview_database_id; refused if that is the production id). There Cloudflare
// sets CF-Connecting-IP itself, so all requests share one IP: the suite notices, waits out 429s instead of dodging them
// with fresh IPs, and skips the checks that need two IPs. Prints the D1 rows read per request kind at the end.
import { readFileSync } from 'node:fs'
import { createHmac, createHash, randomBytes } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const serverDir = join(here, '..')
const API = (process.env.DBU_API ?? 'http://127.0.0.1:8787').replace(/\/+$/, '')
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(API)) { console.error('adversarial.mjs wipes its database: local dev servers only'); process.exit(2) }
const PREVIEW = process.env.DBU_D1 === 'preview'
const vars = Object.fromEntries(readFileSync(join(serverDir, '.dev.vars'), 'utf8').split('\n').filter((l) => /^\w+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]))
const SECRET = vars.RUN_SECRET, ADMIN = vars.ADMIN_KEY
const floors = JSON.parse(readFileSync(join(serverDir, 'src', 'floors.json'), 'utf8')).courses
const online = await import(join(serverDir, '..', 'src', 'online.ts'))
const toml = readFileSync(join(serverDir, 'wrangler.toml'), 'utf8')
const prodId = /^database_id\s*=\s*"([^"]+)"/m.exec(toml)?.[1], previewId = /^preview_database_id\s*=\s*"([^"]+)"/m.exec(toml)?.[1]
if (PREVIEW && (!previewId || previewId === prodId)) { console.error('DBU_D1=preview needs a preview_database_id (not the production id) in wrangler.toml'); process.exit(2) }
// (DBU_PERSIST=<dir>: a worker copy with its own local database — `wrangler dev --persist-to <dir>` — so a run of this suite
//  leaves the seeded one alone.)
const where = PREVIEW ? ['--remote', '--preview'] : ['--local', ...(process.env.DBU_PERSIST ? ['--persist-to', process.env.DBU_PERSIST] : [])]
const d1 = (sql) => JSON.parse(execFileSync(join(serverDir, 'node_modules', '.bin', 'wrangler'), ['d1', 'execute', 'DB', ...where, '--json', '--command', sql], { cwd: serverDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64 << 20 }))

let pass = 0, failN = 0, skipped = 0
function check(ok, what, detail = '') { if (ok) { pass++; console.log(`  ok   ${what}`) } else { failN++; console.log(`  FAIL ${what} ${detail}`) } }
const skip = (what, why) => { skipped++; console.log(`  skip ${what} (${why})`) }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let ipN = 0
const runTag = randomBytes(2).readUInt16BE(0) % 200
const freshIp = () => `10.${runTag}.${Math.floor(++ipN / 250)}.${ipN % 250}`
let SHARED_IP = false // set once we see Cloudflare replace CF-Connecting-IP (remote preview)

/** One request. A 429 is waited out and retried (unless `noRetry`: the rate-limit checks), so the short windows of this
 *  suite's config don't break the other checks. */
async function req(method, path, { body, auth, ip, origin, admin, raw, headers = {}, noRetry = false, ct } = {}) {
  for (let attempt = 0; ; attempt++) {
    const h = { ...headers }
    if (body !== undefined) h['Content-Type'] = ct ?? 'application/json'
    else if (ct) h['Content-Type'] = ct
    if (auth) h.Authorization = `Bearer ${auth.id}:${auth.token}`
    h['CF-Connecting-IP'] = ip ?? freshIp()
    if (origin) h.Origin = origin
    if (admin !== undefined) h['X-Admin-Key'] = admin
    const init = { method, headers: h, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)) }
    if (raw && typeof raw.getReader === 'function') init.duplex = 'half'
    const res = await fetch(API + path, init)
    const ctype = res.headers.get('Content-Type') ?? ''
    const data = ctype.includes('json') ? await res.json().catch(() => null) : new Uint8Array(await res.arrayBuffer())
    const out = { status: res.status, data, headers: res.headers, rows: Number(res.headers.get('X-DBU-Rows-Read') ?? NaN) }
    if (res.status === 429 && !noRetry && attempt < 8) { await sleep((Number(res.headers.get('Retry-After')) || 2) * 1000 + 200); continue }
    return out
  }
}
const code = (r) => r.data?.error?.code
const b64url = (b) => Buffer.from(b).toString('base64url')
const sha256hex = (s) => createHash('sha256').update(s).digest('hex')
function forge(player, course, sub, ageMs, ship = 'LANCE', extra = {}) {
  const body = b64url(JSON.stringify({ v: 1, p: player, c: course, s: sub, h: ship, t: Date.now() - ageMs, n: b64url(randomBytes(12)), ...extra }))
  return body + '.' + createHmac('sha256', SECRET).update(body).digest('base64url')
}
const signRaw = (payload) => { const body = b64url(payload); return body + '.' + createHmac('sha256', SECRET).update(body).digest('base64url') }
function tape(course, sub, n, seed = 1) {
  const steps = []
  for (let i = 0; i < n; i++) steps.push([Math.round(Math.sin(i / 40 + seed) * 20) / 20, 0, i % 90 < 60 ? 1 : 3])
  return { course, sub, rivals: '0', assist: 1, engine: 'chromium', countdown: true, grid: 3, time: n / 60, steps }
}
/** A raw (un-gzipped) DBU1 tape, built by hand so it can be broken on purpose. */
function rawTape(course, sub, n, { f = 1, head = null, nan = false, extra = 0 } = {}) {
  const hj = Buffer.from(head ?? JSON.stringify({ course, sub, n, f }))
  const buf = Buffer.alloc(6 + hj.length + n * 8 + n * (f ? 1 : 4) + extra)
  buf.write('DBU1', 0, 'latin1'); buf.writeUInt16LE(hj.length, 4); hj.copy(buf, 6)
  const o = 6 + hj.length
  if (nan) { buf[o + 3 * n] = 0x7f; buf[o + 2 * n] = 0xc0 } // plane 0, step 0: bytes 2,3 of a NaN
  return buf
}
const replayOf = async (t) => Buffer.from(await online.encodeReplay(t)).toString('base64')
async function newPlayer(name) {
  const ip = freshIp()
  const r = await req('POST', '/v1/players', { body: { name }, ip })
  if (r.status !== 201) throw new Error(`create ${name}: ${r.status} ${JSON.stringify(r.data)}`)
  return { ...r.data, ip }
}
async function finish(p, token, timeMs, replay, extra = {}, opts = {}) {
  return req('POST', '/v1/runs/finish', { auth: p, ip: p.ip, body: { runToken: token, timeMs, replay, ...extra }, ...opts })
}
const ID_ALPHA = 'abcdefghijkmnpqrstuvwxyz23456789'
const newId = () => Array.from(randomBytes(12), (b) => ID_ALPHA[b & 31]).join('')
const q = (s) => `'${String(s).replace(/'/g, "''")}'`
const rowsSeen = {}
const noteRows = (kind, r) => { if (Number.isFinite(r.rows)) (rowsSeen[kind] ??= []).push(r.rows) }

// ── 0. a clean database, plus fixtures written straight to it ──
d1('DELETE FROM runs; DELETE FROM pbs; DELETE FROM boards; DELETE FROM achievements; DELETE FROM ratelimits; DELETE FROM players;')
// Old runs first (ids rise with time, as in production): the cron must drop old runs that are no one's best and hold
// no replay, and keep old bests and old runs that still hold a replay.
const OLD = newId()
d1(`INSERT INTO players (id, name, name_key, tag, secret_hash, created) VALUES (${q(OLD)}, 'Old Timer', 'oldtimer', 0, 'x', 1000);
  INSERT INTO runs (player, course, sub, ship, time_ms, created, flags, nonce) VALUES (${q(OLD)}, 'oval', 'race', 'LANCE', 60000, 1000, 0, 'old-best'), (${q(OLD)}, 'oval', 'race', 'LANCE', 61000, 2000, 0, 'old-plain-1'), (${q(OLD)}, 'oval', 'race', 'LANCE', 62000, 3000, 0, 'old-plain-2');
  INSERT INTO runs (player, course, sub, ship, time_ms, created, flags, nonce, replay) VALUES (${q(OLD)}, 'oval', 'race', 'LANCE', 60500, 2500, 0, 'old-ghost', X'1f8b');
  INSERT INTO pbs (course, sub, player, time_ms, at, run_id, ship) SELECT course, sub, player, time_ms, created, id, ship FROM runs WHERE nonce = 'old-best';
  INSERT INTO boards (course, sub, total) VALUES ('oval', 'race', 1);
  INSERT INTO ratelimits (k, win, n) VALUES ('finish:p:ancient', ${Math.floor(Date.now() / 1000) - 5 * 86400}, 3), ('finish:p:recent', ${Math.floor(Date.now() / 1000) - 3600}, 3);`)
// A seeded board for the around/ties checks: 25 players on canyon/duel, times with exact ties (same time AND same
// moment) and same-time-later-moment ties.
const SEED = [], BC = 'canyon', BS = 'duel', BF = floors[BC].floorMs
{
  const ins = [], pbs = []
  for (let i = 0; i < 25; i++) {
    const id = newId(), token = b64url(randomBytes(32))
    // ranks by (time, at, player): pairs 3/4 and 10/11 tie exactly (same time, same at); 6/7 tie on time, 7 later.
    const t = BF + 1000 + i * 100 - (i === 4 || i === 11 ? 100 : 0) - (i === 7 ? 100 : 0)
    const at = 1_700_000_000_000 + (i === 4 ? 3 : i === 11 ? 10 : i === 7 ? 50 : i)
    SEED.push({ id, token, name: `Seed ${i}`, t, at })
    ins.push(`(${q(id)}, ${q('Seed ' + i)}, ${q('seed' + 'abcdefghijklmnopqrstuvwxy'[i])}, 0, ${q(sha256hex(token))}, 1)`)
    pbs.push({ id, t, at })
  }
  d1(`INSERT INTO players (id, name, name_key, tag, secret_hash, created) VALUES ${ins.join(', ')};
    INSERT INTO runs (player, course, sub, ship, time_ms, created, flags, nonce) VALUES ${pbs.map((p, i) => `(${q(p.id)}, '${BC}', '${BS}', 'LANCE', ${p.t}, ${p.at}, 0, 'seed-${i}')`).join(', ')};
    INSERT INTO pbs (course, sub, player, time_ms, at, run_id, ship) SELECT course, sub, player, time_ms, created, id, ship FROM runs WHERE nonce LIKE 'seed-%';
    INSERT INTO boards (course, sub, total) VALUES ('${BC}', '${BS}', 25);`)
  SEED.sort((a, b) => a.t - b.t || a.at - b.at || (a.id < b.id ? -1 : 1))
}
try { await fetch(`${API}/cdn-cgi/local/explorer/api/local/observability/clear`, { method: 'POST' }) } catch { /* optional */ }

// ── configuration read back from the server ──
let TTL = 0
{
  const r = await req('GET', `/v1/boards/${BC}?sub=${BS}&limit=1`)
  TTL = Number(/max-age=(\d+)/.exec(r.headers.get('Cache-Control') ?? '')?.[1] ?? 0)
  if (!Number.isFinite(r.rows)) { console.error('start the dev server with --var DEBUG_METRICS:1 (rows-read header missing)'); process.exit(2) }
  console.log(`(board memo TTL ${TTL} s${PREVIEW ? ', PREVIEW database' : ''})`)
}
const fresh = () => (TTL ? sleep(TTL * 1000 + 300) : Promise.resolve())

console.log('shared IP? (Cloudflare replaces CF-Connecting-IP on a remote preview)')
{
  // create is limited per IP (3 per 10 s in this suite's config): four from four fake IPs pass unless they are one IP.
  const got = []
  for (let i = 0; i < 4; i++) got.push((await req('POST', '/v1/players', { body: { name: `Probe ${i}` }, noRetry: true })).status)
  SHARED_IP = got.includes(429)
  console.log(`  ${SHARED_IP ? 'yes: one IP for every request' : 'no: fake IPs pass through'} (${got.join(',')})`)
  if (SHARED_IP) await sleep(10_500)
}

const A = await newPlayer('Alpha One')
const B = await newPlayer('Bravo Two')
const C = await newPlayer('Charlie Three')

console.log('malformed JSON, content types, empty bodies')
{
  for (const [raw, what] of [['{nope', 'broken'], ['[1,2]', 'an array'], ['"Racer"', 'a string'], ['null', 'null'], ['123', 'a number'], ['', 'empty'], ['{"name":"Ra\\ud800cer"}', 'a lone surrogate']]) {
    const r = await req('POST', '/v1/players', { raw, headers: { 'Content-Type': 'application/json' } })
    check(r.status === 400 && (code(r) === 'bad_json' || code(r) === 'name_invalid'), `POST /v1/players with ${what} body → 400`, `${r.status} ${code(r)}`)
  }
  const badUtf8 = await req('POST', '/v1/players', { raw: Buffer.concat([Buffer.from('{"name":"'), Buffer.from([0xff, 0xfe, 0x41, 0x42]), Buffer.from('"}')]), headers: { 'Content-Type': 'application/json' } })
  check(badUtf8.status === 400, 'invalid UTF-8 inside a name → 400', `${badUtf8.status} ${code(badUtf8)}`)
  const deep = '{"name":"Deep Nest","x":' + '['.repeat(1900) + ']'.repeat(1900) + '}'
  const dn = await req('POST', '/v1/players', { raw: deep, headers: { 'Content-Type': 'application/json' } })
  check(dn.status === 201, 'deeply nested JSON (1900 levels, under 4 KB) → parsed, extra field ignored', `${dn.status} ${code(dn)}`)
  const deepFinish = await req('POST', '/v1/runs/finish', { auth: A, raw: '{"runToken":"x","x":' + '['.repeat(40000) + ']'.repeat(40000) + '}', headers: { 'Content-Type': 'application/json' } })
  check(deepFinish.status < 500, 'deeply nested JSON (40000 levels) on finish → no 500', `${deepFinish.status} ${code(deepFinish)}`)
  for (const ct of ['text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data; boundary=x', 'application/jsonx', 'text/json']) {
    const r = await req('POST', '/v1/players', { raw: '{"name":"Type Test"}', headers: { 'Content-Type': ct } })
    check(r.status === 415 && code(r) === 'unsupported_media_type', `Content-Type ${ct} → 415`, `${r.status} ${code(r)}`)
  }
  for (const ct of ['application/json; charset=utf-8', 'APPLICATION/JSON', 'application/vnd.dbu+json']) {
    const r = await req('POST', '/v1/players', { raw: `{"name":"Ct ${ct.length}"}`, headers: { 'Content-Type': ct } })
    check(r.status === 201, `Content-Type ${ct} → accepted`, `${r.status} ${code(r)}`)
  }
  // (A string body gets text/plain from fetch, as in a browser: bytes go without a Content-Type.)
  const noCt = await req('POST', '/v1/players', { raw: Buffer.from('{"name":"No Type"}') })
  check(noCt.status === 201, 'no Content-Type with a JSON body → accepted (tools)', `${noCt.status}`)
  const strBody = await req('POST', '/v1/players', { raw: '{"name":"String Body"}' })
  check(strBody.status === 415, "a string body (fetch's default text/plain) → 415", `${strBody.status}`)
  for (const [path, opts] of [['/v1/runs/start', { auth: A }], ['/v1/runs/finish', { auth: A }], ['/v1/players/me/achievements', { auth: A }]]) {
    const r = await req('POST', path, { ...opts, raw: '', headers: { 'Content-Type': 'application/json' } })
    check(r.status === 400 && code(r) === 'bad_json', `POST ${path} with an empty body → 400 bad_json`, `${r.status} ${code(r)}`)
  }
  const rn = await req('PATCH', '/v1/players/me', { auth: A, raw: '', headers: { 'Content-Type': 'application/json' } })
  check(rn.status === 400 && code(rn) === 'bad_json', 'PATCH /v1/players/me with an empty body → 400')
}

console.log('giant bodies and giant replays')
{
  const mb = 'x'.repeat(1_500_000)
  const g1 = await req('POST', '/v1/players', { raw: JSON.stringify({ name: 'Giant', pad: mb }), headers: { 'Content-Type': 'application/json' } })
  check(g1.status === 413 && code(g1) === 'payload_too_large', '1.5 MB create body → 413 payload_too_large', `${g1.status} ${code(g1)}`)
  const g2 = await req('POST', '/v1/runs/finish', { auth: A, raw: JSON.stringify({ runToken: 'x', timeMs: 1, replay: 'A'.repeat(1_500_000) }), headers: { 'Content-Type': 'application/json' } })
  check(g2.status === 413 && code(g2) === 'payload_too_large', '1.5 MB finish body (a giant base64 replay) → 413', `${g2.status} ${code(g2)}`)
  // Chunked: no Content-Length, so only the streaming cut-off stops it.
  let sent = 0
  const stream = new ReadableStream({ pull(c) { if (sent > 2_000_000) { c.close(); return } sent += 65536; c.enqueue(new TextEncoder().encode(sent === 65536 ? '{"name":"' + 'y'.repeat(65527) : 'y'.repeat(65536))) } })
  let g3
  try { g3 = await req('POST', '/v1/players', { raw: stream, headers: { 'Content-Type': 'application/json' } }) } catch (e) { g3 = { status: 'closed', err: e.cause?.code ?? e.message } }
  const alive = (await req('GET', '/v1/health')).status
  check((g3.status === 413 || g3.status === 'closed') && alive === 200, '2 MB chunked body without Content-Length → 413 / connection cut while streaming; the worker is fine', `${g3.status} ${g3.err ?? code(g3)} health ${alive}`)
  const g4 = await req('POST', '/v1/players/me/achievements', { auth: A, raw: JSON.stringify({ ids: Array.from({ length: 2000 }, (_, i) => 'a' + i) }), headers: { 'Content-Type': 'application/json' } })
  check(g4.status === 413, '2000 achievement ids (over 4 KB) → 413', `${g4.status} ${code(g4)}`)
}

console.log('replays: only real tapes of this run are kept')
{
  const course = 'magma', sub = 'race', fl = floors[course].floorMs, tm = fl + 2000, age = tm + 5000
  const fin = (rep, t = tm, p = B) => finish(p, forge(p.id, course, sub, age), t, rep)
  const cases = [
    ['base64 of 66 KB of noise', Buffer.from(randomBytes(66 * 1024)).toString('base64'), 413, 'replay_too_large'],
    ['gzip magic + 60 KB of noise', Buffer.concat([Buffer.from([0x1f, 0x8b, 8, 0]), randomBytes(60 * 1024)]).toString('base64'), 400, 'replay_invalid'],
    ['a gzip bomb (10 MB of zeros, ~10 KB packed)', gzipSync(Buffer.alloc(10 << 20)).toString('base64'), 400, 'replay_invalid'],
    ['a gzip bomb with a forged small ISIZE', (() => { const z = gzipSync(Buffer.alloc(10 << 20)); z.writeUInt32LE(2000, z.length - 4); return z.toString('base64') })(), 400, 'replay_invalid'],
    ['valid gzip of text', gzipSync(Buffer.from('hello hello hello hello hello')).toString('base64'), 400, 'replay_invalid'],
    ['a real tape of another course', null, 400, 'replay_invalid'],
    ['a real tape of another format', null, 400, 'replay_invalid'],
    ['a tape with more steps than the time holds', null, 400, 'replay_invalid'],
    ['a raw tape one byte too long', rawTape(course, sub, 500, { extra: 1 }).toString('base64'), 400, 'replay_invalid'],
    ['a raw tape one byte short', rawTape(course, sub, 500).subarray(0, -1).toString('base64'), 400, 'replay_invalid'],
    ['a raw tape with a NaN input', rawTape(course, sub, 500, { nan: true }).toString('base64'), 400, 'replay_invalid'],
    ['a raw tape with a broken header', rawTape(course, sub, 500, { head: '{"course":"magma","n":500,' }).toString('base64'), 400, 'replay_invalid'],
    ['a raw tape with f=2', rawTape(course, sub, 500, { head: JSON.stringify({ course, sub, n: 500, f: 2 }) }).toString('base64'), 400, 'replay_invalid'],
    ['not base64 at all', '!!!not*base64!!!', 400, 'replay_invalid'],
    ['a number', 12345, 400, 'replay_invalid'],
    ['an object', { a: 1 }, 400, 'replay_invalid'],
  ]
  cases[5][1] = await replayOf(tape('drag', sub, 800))
  cases[6][1] = await replayOf(tape(course, 'trial', 800))
  cases[7][1] = await replayOf(tape(course, sub, Math.ceil(tm * 0.06) + 901))
  for (const [what, rep, st, c] of cases) {
    const r = await fin(rep)
    check(r.status === st && code(r) === c, `${what} → ${st} ${c}`, `${r.status} ${code(r)}`)
  }
  const raw = rawTape(course, sub, 600)
  const ok = await fin(raw.toString('base64'))
  check(ok.status === 200 && ok.data.ghostKept === true, 'a valid raw (un-gzipped) DBU1 tape → accepted and kept', `${ok.status} ${JSON.stringify(ok.data)}`)
  const g = await req('GET', `/v1/ghosts/${ok.data.runId}`)
  const dec = g.status === 200 ? await online.decodeReplay(g.data) : null
  check(g.status === 200 && Buffer.compare(Buffer.from(g.data), raw) === 0 && dec?.steps.length === 600, 'its ghost: the same bytes back, decodable')
  // The biggest replay taken: random analog inputs (incompressible), just under 64 KB, and served back intact.
  const noisy = (n) => ({ course, sub, steps: Array.from({ length: n }, (_, i) => [Math.random() * 2 - 1, Math.random() - 0.5, i % 7]) })
  let n = 9000, bytes
  for (;;) { bytes = await online.encodeReplay(noisy(n)); if (bytes.length <= 64 * 1024) break; n -= 250 }
  const bigT = Math.ceil((n - 900) / 0.06) + 1000
  const big = await finish(C, forge(C.id, course, sub, bigT + 5000), bigT, Buffer.from(bytes).toString('base64'))
  check(big.status === 200 && big.data.ghostKept, `a ${bytes.length}-byte replay (${n} noisy steps) → accepted`, `${big.status} ${code(big)}`)
  noteRows('finish (64 KB replay)', big)
  const bg = await req('GET', `/v1/ghosts/${big.data.runId}`)
  noteRows('ghost (64 KB)', bg)
  check(bg.status === 200 && Buffer.compare(Buffer.from(bg.data), Buffer.from(bytes)) === 0, 'the 64 KB ghost is served back byte for byte')
}

console.log('splits: only whole, ordered gate times of this course, none past the time')
{
  const course = 'magma', sub = 'trial', fl = floors[course].floorMs, K = floors[course].gates, tm = fl + 2500, age = tm + 5000
  const n = K ?? 10, good = Array.from({ length: n }, (_, i) => (i === n - 1 ? tm : Math.round((tm * (i + 1)) / n)))
  const fin = (splits, p = B, t = tm) => finish(p, forge(p.id, course, sub, age), t, undefined, splits === undefined ? {} : { splits })
  const cases = [
    ['a string', good.join(',')], ['an object', { length: good.length }], ['nested arrays', good.map((x) => [x])], ['digit strings', good.map(String)],
    ['booleans', good.map(() => true)], ['30000 zeros (inside the body cap)', new Array(30000).fill(0)], ['K − 1', good.slice(0, -1)], ['K + 1', [...good, tm]],
    ['a huge number', good.map((x, i) => (i === 2 ? 1e300 : x))], ['minus one first', [-1, ...good.slice(1)]], ['decreasing', [...good].reverse()],
    ['one ms past the time', good.map((x, i) => (i === good.length - 1 ? tm + 1 : x))], ['a fraction', good.map((x, i) => (i === 1 ? x + 0.25 : x))], ['an empty array', []],
  ]
  for (const [what, v] of cases) {
    const r = await fin(v)
    check(r.status === 400 && code(r) === 'splits_invalid', `splits: ${what} → 400 splits_invalid`, `${r.status} ${code(r)}`)
  }
  const big = await req('POST', '/v1/runs/finish', { auth: B, raw: JSON.stringify({ runToken: forge(B.id, course, sub, age), timeMs: tm, splits: new Array(120000).fill(0) }), headers: { 'Content-Type': 'application/json' } })
  check(big.status === 413 && code(big) === 'payload_too_large', '120000 splits (over the body cap) → 413', `${big.status} ${code(big)}`)
  if (K) {
    const ok = await fin(good)
    const nul = await fin(null, C, tm + 400)
    check(ok.status === 200 && nul.status === 200, `exactly the course's ${K} gates → 200; null → 200 (none)`, `${ok.status} ${code(ok)} ${nul.status}`)
    // (The same board without splits, two runners on another course: as many rows read.)
    const c2 = 'obsidian', f2 = floors[c2].floorMs
    await finish(B, forge(B.id, c2, sub, f2 + 9000), f2 + 2500); await finish(C, forge(C.id, c2, sub, f2 + 9000), f2 + 2900)
    await fresh()
    const b = await req('GET', `/v1/boards/${course}?sub=${sub}&limit=20`), b0 = await req('GET', `/v1/boards/${c2}?sub=${sub}&limit=20`)
    noteRows('board with splits (memo miss)', b); noteRows('board without splits (memo miss)', b0)
    const eb = b.data.top.find((x) => x.player === B.id), ec = b.data.top.find((x) => x.player === C.id)
    check(eb?.splits === good.join(',') && ec && !('splits' in ec), 'stored exactly as sent, and none for the run sent without', `${eb?.splits?.slice(0, 30)}`)
    check(b.data.top.length === b0.data.top.length && b.rows === b0.rows, 'splits cost a board view no extra rows (the same board without them reads as many)', `rows ${b.rows} vs ${b0.rows} for ${b.data.top.length} entries`)
  } else skip('splits stored', `floors.json has no gate count for ${course}`)
}

console.log('names: unicode, zero-width, very long, SQL-looking, filter bypasses')
{
  const cases = [
    ["Robert'); DROP TABLE players;--", 400, 'name_invalid'], ["x' OR '1'='1", 400, 'name_invalid'], ['a'.repeat(3000), 400, 'name_invalid'], ['b'.repeat(10000), 413, 'payload_too_large'],
    ['Ra\u200bcer', 400, 'name_invalid'], ['\u202eracer', 400, 'name_invalid'], ['Racer\u0000', 400, 'name_invalid'], ['🏎 Racer', 400, 'name_invalid'],
    ['   ', 400, 'name_invalid'], ['a\u0336b\u0336c', 400, 'name_invalid'], [['Racer'], 400, 'name_invalid'], [null, 400, 'name_invalid'], [{ n: 1 }, 400, 'name_invalid'],
    ['Nıgger', 400, 'name_rejected'], ['FAGGØT', 400, 'name_rejected'], ['Fuçk You', 400, 'name_rejected'], ['ſhit', 400, 'name_rejected'], ['ｆｕｃｋ', 400, 'name_rejected'],
    ['Bịtch', 400, 'name_rejected'], ['ʃit', 400, 'name_invalid'], ['ᴀdmin', 400, 'name_invalid'], ['Аdmin', 400, 'name_invalid'], // Cyrillic А
  ]
  for (const [name, st, c] of cases) {
    const r = await req('POST', '/v1/players', { body: { name } })
    check(r.status === st && code(r) === c, `name ${JSON.stringify(name).slice(0, 40)} → ${st} ${c}`, `${r.status} ${code(r)}`)
  }
  for (const name of ['DROP TABLE runs', 'Robert--', 'Søren', 'Łukasz', 'Straße', 'Zoë-Ann', 'Ｒａｃｅｒ']) {
    const r = await req('POST', '/v1/players', { body: { name } })
    check(r.status === 201 && r.data.name === name.normalize('NFC'), `name ${JSON.stringify(name)} → created, stored as typed`, `${r.status} ${code(r)} ${JSON.stringify(r.data?.name)}`)
  }
  const bom = await req('POST', '/v1/players', { body: { name: '\ufeffBom\u00a0Name\n' } })
  check(bom.status === 201 && bom.data.name === 'Bom Name', 'BOM / no-break space / newline in a name → folded to plain spaces', JSON.stringify(bom.data?.name))
  const tables = d1(`SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name IN ('players', 'runs', 'pbs', 'boards')`)[0].results[0].n
  check(tables === 4, 'the SQL-looking names left every table in place')
}

console.log('CORS')
// (wrangler's remote-preview proxy refuses any request with a foreign Origin itself — "Disallowed remote preview
//  request" — so the worker's CORS can only be checked locally.)
if (PREVIEW) skip('CORS checks', 'the wrangler preview proxy blocks Origin headers')
else {
  for (const origin of ['http://localhost:5417', 'http://localhost:4417', 'https://distance-between-us.keshav-madhav.com']) {
    const r = await req('OPTIONS', '/v1/runs/finish', { origin, headers: { 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization,content-type' } })
    check(r.status === 204 && r.headers.get('Access-Control-Allow-Origin') === origin && /POST/.test(r.headers.get('Access-Control-Allow-Methods') ?? '') && /Authorization/.test(r.headers.get('Access-Control-Allow-Headers') ?? ''), `preflight from ${origin} → 204 + CORS`)
  }
  for (const origin of ['https://evil.example', 'null', 'http://localhost:5417.evil.com', 'https://distance-between-us.keshav-madhav.com.evil.com', 'http://localhost:5417/', 'http://LOCALHOST:5417', 'https://localhost:5417']) {
    const r = await req('OPTIONS', '/v1/runs/finish', { origin, headers: { 'Access-Control-Request-Method': 'POST' } })
    check(r.status === 403 && !r.headers.get('Access-Control-Allow-Origin'), `preflight from ${origin} → 403, no ACAO`, `${r.status}`)
  }
  const evil = await req('POST', '/v1/players', { body: { name: 'Evil Origin' }, origin: 'https://evil.example' })
  const after = await req('POST', '/v1/players', { body: { name: 'Evil Origin' } })
  check(evil.status === 403 && after.status === 201 && after.data.tag === 0, 'a POST from a foreign origin creates nothing (the name is still free)', `${evil.status} ${after.data?.tag}`)
  const simple = await req('POST', '/v1/players', { raw: '{"name":"Simple Post"}', ct: 'text/plain', origin: 'http://localhost:5417' })
  check(simple.status === 415, 'a text/plain "simple request" (no preflight) is refused even from the game origin', `${simple.status}`)
  const exp = (await req('GET', '/v1/health', { origin: 'http://localhost:5417' })).headers.get('Access-Control-Expose-Headers') ?? ''
  check(/Retry-After/.test(exp) && /X-DBU-Time-Ms/.test(exp), 'Retry-After and the ghost headers are exposed to the page')
}

console.log('run tokens: missing, forged, expired, future, reused, IDOR')
{
  const course = 'whitewater', sub = 'race', fl = floors[course].floorMs, tm = fl + 3000
  const cases = [
    [undefined, 'missing', 'token_invalid'], ['', 'empty', 'token_invalid'], [12345, 'a number', 'token_invalid'], ['a.b.c', 'three parts', 'token_invalid'],
    ['x'.repeat(10000), '10 KB long', 'token_invalid'],
    [(() => { const b = b64url(JSON.stringify({ v: 1, p: A.id, c: course, s: sub, h: 'LANCE', t: Date.now() - 60000, n: 'abc' })); return b + '.' + createHmac('sha256', 'some-other-secret-123456').update(b).digest('base64url') })(), 'signed with another key', 'token_invalid'],
    [forge(A.id, course, sub, 31 * 60_000), 'issued 31 min ago', 'token_expired'],
    [forge(A.id, course, sub, -5 * 60_000), 'issued 5 min in the future', 'token_invalid'],
    [forge(A.id, 'constructor', sub, 60_000), "for course 'constructor' (a prototype key)", 'token_invalid'],
    [forge(A.id, '__proto__', sub, 60_000), "for course '__proto__'", 'token_invalid'],
    [forge(A.id, course, 'speedrun', 60_000), 'for an unknown format', 'token_invalid'],
    [forge(A.id, course, sub, 60_000, 'LANCE', { v: 2 }), 'of version 2', 'token_invalid'],
    [signRaw('not json at all'), 'genuine signature over garbage', 'token_invalid'],
  ]
  for (const [tok, what, c] of cases) {
    const r = await finish(A, tok, tm)
    check(r.status === 403 && code(r) === c, `token ${what} → 403 ${c}`, `${r.status} ${code(r)}`)
  }
  for (const c of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
    const r = await req('POST', '/v1/runs/start', { auth: A, body: { course: c, sub, ship: 'LANCE' } })
    check(r.status === 400 && code(r) === 'course_unknown', `start on course '${c}' → 400 course_unknown`, `${r.status} ${code(r)}`)
    const b = await req('GET', `/v1/boards/${c}`)
    check(b.status === 404, `board of '${c}' → 404`, `${b.status}`)
  }
  const idor = await finish(B, forge(A.id, course, sub, 60_000), tm)
  check(idor.status === 403 && code(idor) === 'token_mismatch', "B finishing A's token → 403 token_mismatch")
  const idor2 = await req('PATCH', '/v1/players/me', { auth: { id: B.id, token: A.token }, body: { name: 'Hijacked' } })
  check(idor2.status === 401, "B's id with A's token → 401")
  const idor3 = await req('GET', '/v1/players/me/achievements', { headers: { Authorization: `Bearer ${A.id}:${A.token.slice(0, -1)}x` } })
  check(idor3.status === 401, 'a token one character off → 401')
  for (const hdr of [`bearer ${A.id}:${A.token}`, `Bearer ${A.id} ${A.token}`, `Bearer  ${A.id}:${A.token}`, `Basic ${Buffer.from(A.id + ':' + A.token).toString('base64')}`, `Bearer ${A.id.toUpperCase()}:${A.token}`]) {
    const r = await req('GET', '/v1/players/me', { headers: { Authorization: hdr } })
    check(r.status === 401, `Authorization ${JSON.stringify(hdr.slice(0, 18) + '…')} → 401`, `${r.status}`)
  }
  // Reuse: the same finish twice (a retry) → the first result; another time → 409; never a second run.
  const tok = forge(A.id, course, sub, tm + 5000)
  const f1 = await finish(A, tok, tm)
  const f2 = await finish(A, tok, tm)
  const f3 = await finish(A, tok, tm + 50)
  const f4 = await finish(B, tok, tm)
  const n = d1(`SELECT COUNT(*) AS n FROM runs WHERE player = ${q(A.id)} AND course = '${course}'`)[0].results[0].n
  check(f1.status === 200 && f2.status === 200 && f2.data.duplicate === true && f2.data.runId === f1.data.runId, 'reused token, same finish → 200 duplicate with the first runId', `${f2.status} ${JSON.stringify(f2.data)}`)
  check(f3.status === 409 && code(f3) === 'token_used' && f4.status === 403 && n === 1, 'reused token, other time → 409; by another player → 403; one run stored', `${f3.status} ${f4.status} n=${n}`)
  // Five identical finishes at once (a client retrying over a flaky link): one run.
  const tok5 = forge(B.id, course, sub, tm + 5000)
  const five = await Promise.all(Array.from({ length: 5 }, () => finish(B, tok5, tm + 7)))
  const ids = new Set(five.map((r) => r.data?.runId))
  const nB = d1(`SELECT COUNT(*) AS n FROM runs WHERE player = ${q(B.id)} AND course = '${course}'`)[0].results[0].n
  check(five.every((r) => r.status === 200) && ids.size === 1 && nB === 1, 'the same token finished 5 times at once → one run, five identical answers', `${five.map((r) => r.status)} ids=${[...ids]} n=${nB}`)
}

console.log('admin endpoints')
{
  for (const [key, what] of [[undefined, 'no key'], ['', 'an empty key'], ['wrong-key-0123456789', 'a wrong key'], [ADMIN + 'x', 'the key plus a char'], [ADMIN.slice(0, -1), 'the key minus a char'], ['k'.repeat(10000), 'a 10 KB key']]) {
    const r1 = await req('GET', '/v1/admin/runs', { admin: key })
    const r2 = await req('DELETE', '/v1/runs/1', { admin: key })
    const r3 = await req('POST', `/v1/players/${A.id}/ban`, { admin: key })
    check(r1.status === 401 && r2.status === 401 && r3.status === 401, `admin with ${what} → 401 on list, delete and ban`, `${r1.status} ${r2.status} ${r3.status}`)
  }
  check((await req('GET', '/v1/players/me', { auth: A })).status === 200, 'A was not banned by any of those')
  const garbled = await req('POST', `/v1/players/${C.id}/ban`, { admin: ADMIN, raw: '{"banned":false', headers: { 'Content-Type': 'application/json' } })
  const wrongType = await req('POST', `/v1/players/${C.id}/ban`, { admin: ADMIN, raw: '{"banned":false}', headers: { 'Content-Type': 'text/plain' } })
  check(garbled.status === 400 && wrongType.status === 415 && (await req('GET', '/v1/players/me', { auth: C })).status === 200, 'a garbled or mistyped unban body → refused, and does NOT ban', `${garbled.status} ${wrongType.status}`)
  check((await req('DELETE', '/v1/runs/abc', { admin: ADMIN })).status === 400 && (await req('DELETE', '/v1/runs/99999999', { admin: ADMIN })).status === 404, 'delete: bad id → 400, unknown → 404')
}

console.log('board memo, limit cap, rows read')
{
  const lim = await req('GET', `/v1/boards/${BC}?sub=${BS}&limit=50`)
  check(lim.status === 200 && lim.data.top.length === 20 && lim.data.total === 25, 'limit=50 → capped at 20 entries', `${lim.data.top?.length}`)
  for (const l of ['0', '-5', 'abc', '1e9', '2.7']) {
    const r = await req('GET', `/v1/boards/${BC}?sub=${BS}&limit=${l}`)
    check(r.status === 200 && r.data.top.length >= 1 && r.data.top.length <= 20, `limit=${l} → clamped (${r.data.top?.length})`)
  }
  if (TTL) {
    await fresh()
    const m1 = await req('GET', `/v1/boards/${BC}?sub=${BS}&limit=10`)
    const m2 = await req('GET', `/v1/boards/${BC}?sub=${BS}&limit=5`)
    noteRows('board top (memo miss)', m1); noteRows('board top (memo hit)', m2)
    const hit = m2.rows === 0 && JSON.stringify(m2.data.top) === JSON.stringify(m1.data.top.slice(0, 5))
    if (PREVIEW && !hit) skip('second read served from the memo', `rows ${m1.rows} then ${m2.rows}: another isolate`)
    else check(m1.rows > 0 && hit, 'a second read within the TTL comes from the memo: 0 rows read, same entries', `rows ${m1.rows} → ${m2.rows}`)
    const inTop = SEED[5]
    const a1 = await req('GET', `/v1/boards/${BC}?sub=${BS}&limit=10&around=${inTop.id}`)
    noteRows('board + around (in the top 20, memo)', a1)
    check(a1.data.me?.rank === 6 && a1.data.around.map((x) => x.rank).join() === '4,5,6,7,8', 'around a player in the top 20 is built from the memo', `rank ${a1.data.me?.rank} rows ${a1.rows}`)
    if (!PREVIEW) check(a1.rows === 0, 'and reads no rows', `${a1.rows}`)
  } else skip('memo checks', 'BOARD_CACHE_S is 0')
}

console.log('around-me: rank 1, last, no run, the top-20 edge, ties')
{
  await fresh()
  const full = await req('GET', `/v1/boards/${BC}?sub=${BS}&limit=20`)
  const order = SEED.map((s) => s.id)
  check(full.data.top.map((x) => x.player).join() === order.slice(0, 20).join() && full.data.top.map((x) => x.rank).join() === Array.from({ length: 20 }, (_, i) => i + 1).join(), 'the top 20 in (time, set-first, player id) order, ranks 1..20 with no shared rank')
  const t4 = full.data.top
  check(t4[3].timeMs === t4[4].timeMs && t4[3].at === t4[4].at && t4[3].player < t4[4].player, 'an exact tie (same ms, same moment) is ordered by player id, ranks 4 and 5')
  for (const [i, wantRanks] of [[0, '1,2,3'], [24, '23,24,25'], [18, '17,18,19,20,21'], [19, '18,19,20,21,22'], [20, '19,20,21,22,23'], [22, '21,22,23,24,25'], [3, '2,3,4,5,6'], [4, '3,4,5,6,7']]) {
    await fresh()
    const r = await req('GET', `/v1/boards/${BC}?sub=${BS}&limit=10&around=${SEED[i].id}`)
    noteRows(i >= 20 ? 'board + around (rank > 20)' : 'board + around (rank ≤ 20, memo miss)', r)
    const got = r.data.around ?? []
    const ok = r.data.me?.rank === i + 1 && got.map((x) => x.rank).join() === wantRanks && got.every((x) => x.player === order[x.rank - 1])
    check(ok, `around rank ${i + 1} → ranks ${wantRanks}, right players`, `${r.data.me?.rank} ${got.map((x) => x.rank).join()} rows ${r.rows}`)
  }
  for (const id of [SEED[3].id, SEED[4].id]) {
    const r = await req('GET', `/v1/boards/${BC}?sub=${BS}&around=${id}`)
    check(r.data.around.some((x) => x.player === SEED[3].id) && r.data.around.some((x) => x.player === SEED[4].id), 'each of an exactly tied pair sees the other in its around-view')
  }
  const none = await req('GET', `/v1/boards/${BC}?sub=${BS}&around=${A.id}`)
  check(none.status === 200 && none.data.me === null && none.data.around === null, 'around a player with no run here → me null, around null')
  const ghostPlayer = await req('GET', `/v1/boards/${BC}?sub=${BS}&around=${newId()}`)
  check(ghostPlayer.status === 200 && ghostPlayer.data.me === null, 'around an id nobody has → me null')
  for (const bad of ['short', 'ABCDEFGHIJKL', 'aaaaaaaaaaal', '%27%20OR%201%3D1', 'a'.repeat(200)]) check((await req('GET', `/v1/boards/${BC}?sub=${BS}&around=${bad}`)).status === 400, `around=${bad.slice(0, 16)} → 400`)
  // Same time, set later: the one who set it first ranks first, via the API.
  const course = 'icecave', sub = 'trial', tm = floors[course].floorMs + 4000
  const p1 = await finish(A, forge(A.id, course, sub, tm + 5000), tm)
  await sleep(30)
  const p2 = await finish(B, forge(B.id, course, sub, tm + 5000), tm)
  await fresh()
  const tb = await req('GET', `/v1/boards/${course}?sub=${sub}`)
  check(p1.data.rank === 1 && p2.data.rank === 2 && tb.data.top.map((x) => x.player).join() === [A.id, B.id].join(), 'a time tie set later ranks second (finish rank and board agree)', `${p1.data.rank} ${p2.data.rank}`)
  const one = await req('GET', `/v1/boards/${course}?sub=${sub}&around=${B.id}`)
  check(one.data.me.rank === 2 && one.data.around.map((x) => x.rank).join() === '1,2', 'around the last of a 2-entry board → 1,2')
}

console.log('places (the course index): exact near either end, bounded reads, hostile params')
{
  // The seeded 25-runner duel board, ties included. With PLACE_SCAN 8 (this suite's config) a one-course player's place
  // is counted 8 entries ahead, then 8 behind: exact for ranks 1-8 and 18-25, null (8+ ahead) in between.
  await fresh()
  const order = SEED.map((s) => s.id)
  const at = async (i) => { const r = await req('GET', `/v1/places?sub=${BS}&player=${SEED[i].id}`); return { r, p: r.data.places?.find((x) => x.course === BC) } }
  const mid = await at(12)
  const scanned = mid.p?.rank === null
  for (const i of [0, 3, 4, 6, 7, 10, 17, 18, 23, 24]) {
    const { r, p } = await at(i)
    noteRows('places (one course)', r)
    const exact = !scanned || i < 8 || i >= 17
    check(r.status === 200 && p && p.timeMs === SEED[i].t && (exact ? p.rank === i + 1 : p.rank === null && p.ahead === 8), `places: rank ${i + 1} of 25${exact ? '' : ' (past the count: null, 8+ ahead)'} → ${exact ? 'exact' : 'null'}`, JSON.stringify(p))
  }
  // (Right after another, so the format's records come from the memo: what's left is the player's own reads.)
  const mid2 = await at(11)
  noteRows('places (past the count, records memo)', mid2.r)
  if (scanned) check(mid.p.ahead === 8 && (!TTL || mid2.r.rows <= 2 * 8 + 12), 'a place past the count reads about twice the scan plus a few rows', `rows ${mid.r.rows}, then ${mid2.r.rows}`)
  else skip('places past the count', 'start the dev server with --var PLACE_SCAN:8')
  const tieA = (await at(3)).p, tieB = (await at(4)).p
  check(tieA.rank === 4 && tieB.rank === 5, 'an exact tie: ranks 4 and 5 in the board\'s own order (no shared rank)')
  const rec = (await req('GET', `/v1/places?sub=${BS}`)).data.boards?.find((x) => x.course === BC)
  check(rec?.total === 25 && rec.record?.player === order[0] && rec.record.timeMs === SEED[0].t, 'the record is the board\'s first (time, set first, id)', JSON.stringify(rec))
  if (TTL) {
    await fresh()
    const m1 = await req('GET', `/v1/places?sub=${BS}&player=${SEED[2].id}`), m2 = await req('GET', `/v1/places?sub=${BS}&player=${SEED[2].id}`)
    noteRows('places (memo miss)', m1); noteRows('places (memo hit)', m2)
    if (PREVIEW && m2.rows !== 0) skip('places memo', `rows ${m1.rows} then ${m2.rows}: another isolate`)
    else check(m1.rows > 0 && m2.rows === 0 && JSON.stringify(m1.data) === JSON.stringify(m2.data), 'a repeat within the TTL comes from the memo: 0 rows', `rows ${m1.rows} → ${m2.rows}`)
  }
  for (const bad of ['short', 'ABCDEFGHIJKL', '%27%20OR%201%3D1', 'a'.repeat(200), '..%2F..%2Fetc']) check((await req('GET', `/v1/places?sub=${BS}&player=${bad}`)).status === 400, `places player=${bad.slice(0, 16)} → 400`)
  for (const bad of ['RACE', 'trial%3B', '', '%00']) check((await req('GET', `/v1/places?sub=${bad}`)).status === 400, `places sub=${JSON.stringify(bad)} → 400`)
  const two = await req('GET', `/v1/places?sub=${BS}&player=${SEED[0].id}&player=${SEED[24].id}`)
  check(two.status === 200 && two.data.player === SEED[0].id && two.data.places.length === 1, 'a repeated player param → the first only')
  check((await req('DELETE', `/v1/places?sub=${BS}`)).status === 405 && (await req('GET', '/v1/places/extra')).status === 404, 'places: wrong method → 405, extra path → 404')
  // A banned player has no places (their bests are off every board); unbanned, they're back.
  const bp = SEED[10]
  await req('POST', `/v1/players/${bp.id}/ban`, { admin: ADMIN })
  const gone = await req('GET', `/v1/places?sub=${BS}&player=${bp.id}`), tot = gone.data.boards?.find((x) => x.course === BC)?.total
  await req('POST', `/v1/players/${bp.id}/ban`, { admin: ADMIN, body: { banned: false } })
  const back = (await req('GET', `/v1/places?sub=${BS}&player=${bp.id}`)).data.places?.find((x) => x.course === BC)
  check(gone.data.places?.length === 0 && tot === 24 && back?.timeMs === bp.t, 'a banned player has no places and the total drops; unbanned, the place is back', `${gone.data.places?.length} ${tot} ${JSON.stringify(back)}`)
}

console.log('concurrent finishes for one player')
{
  const course = 'riverrun', sub = 'race', fl = floors[course].floorMs
  const P = await newPlayer('Concurrent Cat')
  const times = [9000, 4000, 7000, 3000, 8000, 5000, 6000, 3500, 4500, 10000].map((d) => fl + d)
  const res = await Promise.all(times.map((t) => finish(P, forge(P.id, course, sub, t + 5000), t, undefined)))
  const okTimes = res.filter((r) => r.status === 200).map((r) => r.data.timeMs)
  const best = Math.min(...okTimes)
  await fresh()
  const pb = d1(`SELECT p.time_ms, p.run_id, r.time_ms AS run_time FROM pbs p JOIN runs r ON r.id = p.run_id WHERE p.player = ${q(P.id)} AND p.course = '${course}' AND p.sub = '${sub}'`)[0].results
  const bd = await req('GET', `/v1/boards/${course}?sub=${sub}&around=${P.id}`)
  const fastest = res.find((r) => r.data?.timeMs === best)
  check(okTimes.length === 10, '10 finishes at once → all accepted', res.map((r) => r.status).join(','))
  check(pb.length === 1 && pb[0].time_ms === best && pb[0].run_time === best, `the personal best is the fastest (${best} ms) and points at that run`, JSON.stringify(pb))
  check(bd.data.total === 1 && bd.data.me?.timeMs === best && fastest?.data.improved === true, 'the board counts the player once, at that time; the fastest finish said improved', `${bd.data.total} ${bd.data.me?.timeMs}`)
  // Concurrent FIRST finishes by different players: the total stays right.
  const course2 = 'mistriver', fl2 = floors[course2].floorMs
  const ps = [A, B, C]
  await Promise.all(ps.map((p, i) => finish(p, forge(p.id, course2, sub, fl2 + 9000), fl2 + 1000 + i)))
  await fresh()
  check((await req('GET', `/v1/boards/${course2}?sub=${sub}`)).data.total === 3, 'three first finishes at once → total 3')
}

console.log('banned players are hidden; deleted runs')
{
  const course = 'timberline', sub = 'race', fl = floors[course].floorMs
  const X = await newPlayer('Xray Banned')
  const fx = await finish(X, forge(X.id, course, sub, fl + 9000), fl + 1000, await replayOf(tape(course, sub, 900)))
  const fa = await finish(A, forge(A.id, course, sub, fl + 9000), fl + 2000)
  const fb1 = await finish(B, forge(B.id, course, sub, fl + 9000), fl + 3000)
  const fb2 = await finish(B, forge(B.id, course, sub, fl + 9000), fl + 2500)
  check([fx, fa, fb1, fb2].every((r) => r.status === 200) && fb2.data.improved, 'four runs on the board', [fx, fa, fb1, fb2].map((r) => r.status).join())
  const ban = await req('POST', `/v1/players/${X.id}/ban`, { admin: ADMIN })
  await fresh()
  const b = await req('GET', `/v1/boards/${course}?sub=${sub}&around=${X.id}`)
  const g = await req('GET', `/v1/ghosts/${fx.data.runId}`)
  const h = await req('GET', `/v1/players/${X.id}/history`)
  const fin = await finish(X, forge(X.id, course, sub, fl + 9000), fl + 1500)
  check(ban.status === 200 && b.data.total === 2 && !b.data.top.some((e) => e.player === X.id) && b.data.me === null, 'banned: off the top, the total and around', JSON.stringify(b.data.top.map((e) => e.display)))
  check(g.status === 404 && h.status === 404 && fin.status === 403 && code(fin) === 'banned', 'banned: ghost 404, history 404, finishing 403 banned', `${g.status} ${h.status} ${fin.status}`)
  // Deletions: B's best (2500) → back to 3000; B's only remaining run → off the board.
  const d1r = await req('DELETE', `/v1/runs/${fb2.data.runId}`, { admin: ADMIN })
  await fresh()
  const afterDel = await req('GET', `/v1/boards/${course}?sub=${sub}&around=${B.id}`)
  check(d1r.status === 200 && d1r.data.pb?.timeMs === fl + 3000 && afterDel.data.me?.timeMs === fl + 3000 && afterDel.data.me?.runId === fb1.data.runId, "deleting B's best → B's next best takes its place on the board")
  const d2 = await req('DELETE', `/v1/runs/${fb1.data.runId}`, { admin: ADMIN })
  await fresh()
  const gone = await req('GET', `/v1/boards/${course}?sub=${sub}&around=${B.id}`)
  check(d2.status === 200 && d2.data.pb === null && gone.data.total === 1 && gone.data.me === null, "deleting B's last run → B off the board, total 1", `${gone.data.total}`)
  const delPlain = await finish(A, forge(A.id, course, sub, fl + 9000), fl + 5000)
  const d3 = await req('DELETE', `/v1/runs/${delPlain.data.runId}`, { admin: ADMIN })
  check(d3.status === 200 && d3.data.pb?.timeMs === fl + 2000, "deleting a run that isn't the best leaves the best alone")
  const un = await req('POST', `/v1/players/${X.id}/ban`, { admin: ADMIN, body: { banned: false } })
  await fresh()
  const back = await req('GET', `/v1/boards/${course}?sub=${sub}`)
  check(un.status === 200 && back.data.total === 2 && back.data.top[0].player === X.id && back.data.top[0].ghost === true, 'unban: back at rank 1 with the ghost', JSON.stringify(back.data.top.map((e) => [e.display, e.timeMs])))
}

console.log('replay retention under best changes and evictions (bests ∪ the 50 fastest, nothing else)')
{
  const course = 'faultline', sub = 'trial', fl = floors[course].floorMs
  const ps = []
  for (let i = 0; i < 7; i++) ps.push(await newPlayer(`Keeper ${i}`))
  const rep = await replayOf(tape(course, sub, 1500, 2))
  let seed = 7, n = 0
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let round = 0; round < 10; round++) for (const p of ps) {
    const t = fl + 500 + Math.floor(rnd() * 20000)
    const r = await finish(p, forge(p.id, course, sub, t + 5000), t, rep)
    if (r.status === 200) n++
    noteRows('finish (retention board)', r)
  }
  const runs = d1(`SELECT id, player, time_ms, replay IS NOT NULL AS kept FROM runs WHERE course = '${course}' AND sub = '${sub}'`)[0].results
  const pbIds = d1(`SELECT run_id FROM pbs WHERE course = '${course}' AND sub = '${sub}'`)[0].results.map((x) => x.run_id)
  const top = [...runs].sort((a, b) => a.time_ms - b.time_ms || a.id - b.id).slice(0, 50).map((x) => x.id)
  const want = new Set([...pbIds, ...top]), kept = new Set(runs.filter((x) => x.kept).map((x) => x.id))
  check(n === 70 && kept.size === want.size && [...want].every((id) => kept.has(id)), `70 runs in random order → exactly the 7 bests ∪ the 50 fastest hold replays (${kept.size} kept, ${want.size} wanted)`, `n=${n} missing=${[...want].filter((id) => !kept.has(id))} extra=${[...kept].filter((id) => !want.has(id))}`)
}

console.log('rate limits: hit, then recover after the window')
{
  // read: a token bucket per IP (no D1 writes) — 30 per 10 s in this config.
  const ip = SHARED_IP ? undefined : freshIp()
  const burst = await Promise.all(Array.from({ length: 45 }, () => req('GET', `/v1/ghosts/1`, { ip, noRetry: true })))
  const passed = burst.filter((r) => r.status !== 429).length, limited = burst.find((r) => r.status === 429)
  if (PREVIEW && !limited) skip('read: a burst from one IP is cut off near 30', 'spread over isolates: the bucket is per isolate')
  else check(passed >= 28 && passed <= 36 && Number(limited?.headers.get('Retry-After')) >= 1, `read: a burst of 45 from one IP → ${passed} served, the rest 429 + Retry-After`, burst.map((r) => r.status).join(','))
  await sleep((Number(limited?.headers.get('Retry-After')) || 1) * 1000 + 400)
  check((await req('GET', `/v1/ghosts/1`, { ip, noRetry: true })).status !== 429, 'read: one token back after Retry-After')
  if (!SHARED_IP) check((await req('GET', `/v1/ghosts/1`, { ip: freshIp(), noRetry: true })).status !== 429, 'read: another IP is not affected')
  const rr = d1(`SELECT COUNT(*) AS n FROM ratelimits WHERE k LIKE 'read%'`)[0].results[0].n
  check(rr === 0, 'read limits wrote nothing to D1')
  // finish: 12 per player per 10 s (fixed windows in D1).
  const course = 'whiteout', fl = floors[course].floorMs
  const G = await newPlayer('Grinder Gus')
  const nextWindow = () => sleep(10_000 - (Date.now() % 10_000) + 1200) // early in the next 10 s window (clock skew margin)
  await nextWindow()
  const fs = []
  for (let i = 0; i < 13; i++) fs.push(await finish(G, forge(G.id, course, 'race', fl + 9000), fl + 1000 + i, undefined, {}, { noRetry: true }))
  check(fs.slice(0, 12).every((r) => r.status === 200) && fs[12].status === 429 && code(fs[12]) === 'rate_limited', 'finish: the 13th in a window → 429', fs.map((r) => r.status).join(','))
  await sleep((Number(fs[12].headers.get('Retry-After')) || 10) * 1000 + 300)
  const okAgain = await finish(G, forge(G.id, course, 'race', fl + 9000), fl + 1100, undefined, {}, { noRetry: true })
  check(okAgain.status === 200, 'finish: accepted again in the next window', `${okAgain.status}`)
  // create: 3 per IP per 10 s; start: 10 per player per 10 s (in memory); rename: 3 per player per 10 s.
  await nextWindow()
  const cip = SHARED_IP ? undefined : freshIp(), cs = []
  for (let i = 0; i < 4; i++) cs.push((await req('POST', '/v1/players', { body: { name: `Limit ${i}` }, ip: cip, noRetry: true })).status)
  check(cs.slice(0, 3).every((s) => s === 201) && cs[3] === 429, 'create: the 4th from one IP in a window → 429', cs.join(','))
  const ss = []
  for (let i = 0; i < 11; i++) ss.push((await req('POST', '/v1/runs/start', { auth: G, body: { course, sub: 'race', ship: 'LANCE' }, noRetry: true })).status)
  if (PREVIEW && ss[10] !== 429) skip('start: the 11th in a window → 429', `per-isolate counter, ${ss.join(',')}`)
  else check(ss.slice(0, 10).every((s) => s === 200) && ss[10] === 429, 'start: the 11th in a window → 429', ss.join(','))
  const rs = []
  for (let i = 0; i < 4; i++) rs.push((await req('PATCH', '/v1/players/me', { auth: G, body: { name: `Gus ${i}` }, noRetry: true })).status)
  check(rs.slice(0, 3).every((s) => s === 200) && rs[3] === 429, 'rename: the 4th in a window → 429', rs.join(','))
  await nextWindow()
  const c2 = await req('POST', '/v1/players', { body: { name: 'Limit Again' }, ip: cip, noRetry: true })
  const s2 = await req('POST', '/v1/runs/start', { auth: G, body: { course, sub: 'race', ship: 'LANCE' }, noRetry: true })
  const r2 = await req('PATCH', '/v1/players/me', { auth: G, body: { name: 'Gus Again' }, noRetry: true })
  check(c2.status === 201 && s2.status === 200 && r2.status === 200, 'create, start and rename recover in the next window', `${c2.status} ${s2.status} ${r2.status}`)
}

console.log('odd paths and methods')
{
  for (const [m, path, st] of [['GET', '/v1/boards/', 404], ['GET', '/v1/boards/senbon/extra', 404], ['GET', '//v1//health', 200], ['GET', '/v1/ghosts/-1', 400], ['GET', '/v1/ghosts/1e3', 400], ['GET', '/v1/ghosts/999999999999999', 404], ['GET', '/v1/ghosts/1234567890123456', 400], ['GET', '/v1/boards/s%C3%A9nbon', 404], ['PUT', '/v1/players', 405], ['DELETE', '/v1/players/me', 405], ['GET', '/v1/runs/finish', 405], ['GET', '/v2/health', 404], ['GET', '/', 404], ['HEAD', '/v1/health', 200], ['GET', '/v1/players/aaaaaaaaaaaa/history?limit=100000', 404]]) {
    const r = await req(m, path)
    check(r.status === st, `${m} ${path} → ${st}`, `${r.status}`)
  }
  const nul = await req('GET', '/v1/boards/senbon%00')
  check(nul.status === 404 || nul.status === 400, 'GET /v1/boards/senbon%00 → 404 (Cloudflare\'s edge answers 400 itself)', `${nul.status}`)
  const h = await req('GET', `/v1/players/${A.id}/history?limit=100000`)
  noteRows('history (limit 50)', h)
  check(h.status === 200 && h.data.runs.length <= 50, 'history limit is capped at 50')
  const gh = await req('GET', `/v1/ghosts/1`)
  noteRows('ghost (missing)', gh)
}

console.log('prune cron')
{
  // An extra replay as two concurrent finishes could leave: the slowest faultline run, no one's best, given one back.
  const extra = d1(`SELECT id FROM runs WHERE course = 'faultline' AND sub = 'trial' AND replay IS NULL AND id NOT IN (SELECT run_id FROM pbs) ORDER BY time_ms DESC LIMIT 1`)[0].results[0]?.id
  if (extra) d1(`UPDATE runs SET replay = X'1f8b0800' WHERE id = ${extra}`)
  let r = await fetch(`${API}/cdn-cgi/local/scheduled`)
  if (r.status !== 200) r = await fetch(`${API}/__scheduled`)
  check(r.status === 200, 'the scheduled handler runs', `${r.status}`)
  const swept = extra ? d1(`SELECT replay IS NULL AS gone FROM runs WHERE id = ${extra}`)[0].results[0].gone : 0
  const keptNow = d1(`SELECT COUNT(*) AS n FROM runs WHERE course = 'faultline' AND sub = 'trial' AND replay IS NOT NULL`)[0].results[0].n
  check(swept === 1 && keptNow === 50 + 7 - d1(`SELECT COUNT(*) AS n FROM (SELECT r.id FROM runs r JOIN pbs p ON p.run_id = r.id WHERE r.course = 'faultline' AND r.sub = 'trial' ORDER BY r.time_ms, r.id LIMIT 50) t WHERE t.id IN (SELECT id FROM (SELECT id FROM runs WHERE course = 'faultline' AND sub = 'trial' ORDER BY time_ms, id LIMIT 50))`)[0].results[0].n, 'cron: a stray replay beyond the 50 fastest (no one\'s best) is swept; the rest stay', `swept=${swept} kept=${keptNow}`)
  const left = d1(`SELECT nonce FROM runs WHERE nonce LIKE 'old-%' ORDER BY nonce`)[0].results.map((x) => x.nonce)
  const rl = d1(`SELECT k FROM ratelimits WHERE k IN ('finish:p:ancient', 'finish:p:recent')`)[0].results.map((x) => x.k)
  const seeds = d1(`SELECT COUNT(*) AS n FROM runs WHERE nonce LIKE 'seed-%'`)[0].results[0].n
  check(left.join() === 'old-best,old-ghost', "cron: old runs that are no one's best and hold no replay are pruned; an old best and an old ghost stay", left.join())
  check(rl.join() === 'finish:p:recent', 'cron: rate windows older than two days go, recent ones stay', rl.join())
  check(seeds === 25, 'cron: recent runs untouched', `${seeds}`)
  const again = await fetch(`${API}/cdn-cgi/local/scheduled`).catch(() => null)
  check(!again || again.status === 200 || again.status === 404, 'running it twice is harmless')
}

console.log('rows read per request (D1 meta.rows_read via X-DBU-Rows-Read)')
for (const [k, v] of Object.entries(rowsSeen)) console.log(`  ${k.padEnd(40)} ${v.join(', ')}`)
console.log(`\n${pass} passed, ${failN} failed, ${skipped} skipped`)
process.exit(failN ? 1 : 0)
