// The Distance Between Us: online boards, ghosts and achievements. A Cloudflare Worker over one D1 database, sized for
// the free plan (100k requests/day, 10 ms CPU a request, D1 5 GB / 5M rows read / 100k rows written a day).
// Anti-cheat is plausibility only (a signed run token, real time elapsed, a per-course floor, rate limits) plus manual
// moderation (admin endpoints): no replay is re-simulated here. See README.md.
import floorsData from './floors.json'
import { checkName } from './names'

interface Bindings {
  DB: D1Database
  /** Comma list of origins allowed to call from a browser. */
  ALLOWED_ORIGINS?: string
  /** `rule=max/windowSeconds` comma list (see RULE_DEFAULTS). */
  RATE_LIMITS?: string
  /** Seconds a board response may be cached (browser + edge); 0 = off. */
  BOARD_CACHE_S?: string
  /** Days a run is kept once it is neither a personal best nor holding a replay; 0 = forever. */
  RUN_KEEP_DAYS?: string
  /** HMAC key for run tokens and IP hashing (`wrangler secret put RUN_SECRET`). */
  RUN_SECRET?: string
  /** Moderation key, sent as X-Admin-Key (`wrangler secret put ADMIN_KEY`). */
  ADMIN_KEY?: string
}

type Floors = Record<string, { floorMs: number }>
const FLOORS: Floors = (floorsData as { courses: Floors }).courses
const SUBS = new Set(['race', 'trial', 'duel'])
/** A run token lives this long (ms). */
const TOKEN_TTL_MS = 30 * 60_000
/** Real time since the token may fall this far (ms) short of the claimed time (a token fetched just after GO). */
const GRACE_MS = 3000
/** Replays: at most this many bytes (decoded). */
const MAX_REPLAY = 200 * 1024
/** Request bodies: the finish (base64 replay) and everything else. */
const MAX_FINISH_BODY = 300_000
const MAX_BODY = 4096
/** Replays kept per course + format besides every personal best. */
const GHOST_TOP = 50
/** Runs under floor × this get flag 1 (worth a moderator's look). */
const NEAR_FLOOR = 1.02
const FLAG_NEAR_FLOOR = 1
const FLAG_NO_REPLAY = 2
const MAX_ACHIEVEMENTS = 300
const ID_RE = /^[a-km-np-z2-9]{12}$/
const ID_ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789' // 32: no l, o, 0, 1
const RULE_DEFAULTS: Record<string, [number, number]> = {
  create: [5, 3600], // new players per IP per hour
  rename: [6, 3600], // renames per player per hour
  finish: [40, 600], // finished runs per player per 10 min
  finishIp: [120, 600], // finished runs per IP per 10 min
  start: [120, 300], // run tokens per player per 5 min (per isolate, best effort)
}

// ── errors and responses ────────────────────────────────────────────────────────────────────────────────────────────

class HttpError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly extra: Record<string, unknown> = {}) { super(message) }
  response(): Response {
    const res = json({ error: { code: this.code, message: this.message, ...this.extra } }, this.status)
    if (typeof this.extra.retryAfter === 'number') res.headers.set('Retry-After', String(this.extra.retryAfter))
    return res
  }
}
const fail = (status: number, code: string, message: string, extra?: Record<string, unknown>) => new HttpError(status, code, message, extra)

function json(data: unknown, status = 200, cache = 'no-store'): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache } })
}

async function readJson(req: Request, max: number): Promise<Record<string, unknown>> {
  const len = Number(req.headers.get('Content-Length') ?? 0)
  if (len > max) throw fail(413, 'payload_too_large', `request body over ${max} bytes`)
  const buf = await req.arrayBuffer()
  if (buf.byteLength > max) throw fail(413, 'payload_too_large', `request body over ${max} bytes`)
  let v: unknown
  try { v = JSON.parse(new TextDecoder().decode(buf)) } catch { throw fail(400, 'bad_json', 'body must be JSON') }
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw fail(400, 'bad_json', 'body must be a JSON object')
  return v as Record<string, unknown>
}

// ── bytes, hashes, tokens ───────────────────────────────────────────────────────────────────────────────────────────

const enc = new TextEncoder()
function b64url(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i])
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
/** workerd's native base64 decoder (a 200 KB replay in well under 1 ms; the JS loop below is the fallback). */
const fromBase64 = (Uint8Array as unknown as { fromBase64?: (s: string, o: { alphabet: 'base64' | 'base64url' }) => Uint8Array }).fromBase64
/** Decodes base64 (or base64url, `url`); throws on anything else. */
function unb64(s: string, url = true): Uint8Array {
  if (fromBase64) return fromBase64.call(Uint8Array, s, { alphabet: url ? 'base64url' : 'base64' })
  const bin = atob(url ? s.replace(/-/g, '+').replace(/_/g, '/') : s)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}
const randomBytes = (n: number) => crypto.getRandomValues(new Uint8Array(n))
function randomId(): string {
  let s = ''
  for (const b of randomBytes(12)) s += ID_ALPHABET[b & 31]
  return s
}
async function sha256(data: string): Promise<Uint8Array> { return new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(data))) }
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let d = 0
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]
  return d === 0
}

let keyCache: { secret: string; key: CryptoKey } | null = null
async function hmacKey(env: Bindings): Promise<CryptoKey> {
  const secret = env.RUN_SECRET
  if (!secret || secret.length < 16) throw fail(503, 'server_misconfigured', 'RUN_SECRET is not set')
  if (keyCache?.secret !== secret) keyCache = { secret, key: await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']) }
  return keyCache.key
}
async function hmac(env: Bindings, data: string): Promise<Uint8Array> { return new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(env), enc.encode(data))) }
/** The caller's IP, keyed-hashed: rate limits never store an address. */
async function ipKey(req: Request, env: Bindings): Promise<string> { return b64url(await hmac(env, 'ip:' + (req.headers.get('CF-Connecting-IP') ?? 'unknown'))).slice(0, 16) }

interface RunClaim { v: 1; p: string; c: string; s: string; h: string; t: number; n: string }
async function signRun(env: Bindings, claim: RunClaim): Promise<string> {
  const body = b64url(enc.encode(JSON.stringify(claim)))
  return body + '.' + b64url(await hmac(env, body))
}
async function readRun(env: Bindings, token: unknown, now: number): Promise<RunClaim> {
  const bad = () => fail(403, 'token_invalid', 'run token is invalid')
  if (typeof token !== 'string' || token.length > 600) throw bad()
  const parts = token.split('.')
  if (parts.length !== 2 || !/^[A-Za-z0-9_-]+$/.test(parts[0]) || !/^[A-Za-z0-9_-]{43}$/.test(parts[1])) throw bad()
  if (!(await crypto.subtle.verify('HMAC', await hmacKey(env), unb64(parts[1]), enc.encode(parts[0])))) throw bad()
  let c: RunClaim
  try { c = JSON.parse(new TextDecoder().decode(unb64(parts[0]))) as RunClaim } catch { throw bad() }
  if (c?.v !== 1 || typeof c.p !== 'string' || !FLOORS[c.c] || !SUBS.has(c.s) || typeof c.t !== 'number' || typeof c.n !== 'string' || c.t > now + 60_000) throw bad()
  if (now - c.t > TOKEN_TTL_MS) throw fail(403, 'token_expired', 'run token has expired (30 min)')
  return c
}

// ── players and auth ────────────────────────────────────────────────────────────────────────────────────────────────

interface PlayerRow { id: string; name: string; tag: number; secret_hash: string; created: number; banned: number }
const display = (name: string, tag: number) => (tag ? `${name}#${tag}` : name)
const pub = (p: { id: string; name: string; tag: number; created?: number }) => ({ id: p.id, name: p.name, tag: p.tag, display: display(p.name, p.tag), created: p.created })

async function auth(req: Request, env: Bindings): Promise<PlayerRow> {
  const m = /^Bearer ([a-km-np-z2-9]{12}):([A-Za-z0-9_-]{43})$/.exec(req.headers.get('Authorization') ?? '')
  if (!m) throw fail(401, 'unauthorized', 'send Authorization: Bearer <id>:<token>')
  const [row, hash] = await Promise.all([
    env.DB.prepare('SELECT id, name, tag, secret_hash, created, banned FROM players WHERE id = ?1').bind(m[1]).first<PlayerRow>(),
    sha256(m[2]),
  ])
  if (!row || !sameBytes(enc.encode(row.secret_hash), enc.encode(hex(hash)))) throw fail(401, 'unauthorized', 'unknown player or wrong token')
  if (row.banned) throw fail(403, 'banned', 'this player is banned')
  return row
}

async function requireAdmin(req: Request, env: Bindings): Promise<void> {
  if (!env.ADMIN_KEY || env.ADMIN_KEY.length < 16) throw fail(503, 'admin_disabled', 'ADMIN_KEY is not set')
  const [a, b] = await Promise.all([sha256(req.headers.get('X-Admin-Key') ?? ''), sha256(env.ADMIN_KEY)])
  if (!sameBytes(a, b)) throw fail(401, 'unauthorized', 'bad admin key')
}

const isUnique = (e: unknown, what: string) => e instanceof Error && e.message.includes('UNIQUE constraint failed') && e.message.includes(what)

/** Stores a name: tag 0 if its skeleton is free (or the player already holds it), else a random #1000–9999. */
async function placeName(write: (tag: number) => D1PreparedStatement, keepTag: number | null): Promise<number> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const r = randomBytes(2), tag = attempt === 0 ? (keepTag ?? 0) : 1000 + (((r[0] << 8) | r[1]) % 9000)
    try { await write(tag).run(); return tag } catch (e) { if (!isUnique(e, 'players.name_key')) throw e }
  }
  throw fail(409, 'name_taken', 'that name is too popular; pick another')
}

// ── rate limits ─────────────────────────────────────────────────────────────────────────────────────────────────────

let rulesCache: { src: string; rules: Record<string, [number, number]> } | null = null
function rules(env: Bindings): Record<string, [number, number]> {
  const src = env.RATE_LIMITS ?? ''
  if (rulesCache?.src === src) return rulesCache.rules
  const out = { ...RULE_DEFAULTS }
  for (const part of src.split(',')) {
    const m = /^\s*(\w+)\s*=\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(part)
    if (m && out[m[1]]) out[m[1]] = [+m[2], Math.max(1, +m[3])]
  }
  rulesCache = { src, rules: out }
  return out
}
type Check = [key: string, rule: string]
function limitStmts(env: Bindings, checks: Check[], nowS: number): D1PreparedStatement[] {
  const R = rules(env)
  return checks.map(([key, rule]) => env.DB.prepare('INSERT INTO ratelimits (k, win, n) VALUES (?1, ?2, 1) ON CONFLICT (k, win) DO UPDATE SET n = n + 1 RETURNING n').bind(key, nowS - (nowS % R[rule][1])))
}
function checkLimits(env: Bindings, results: D1Result[], checks: Check[], nowS: number): void {
  const R = rules(env)
  checks.forEach(([, rule], i) => {
    const n = (results[i].results[0] as { n: number } | undefined)?.n ?? 0
    const [max, win] = R[rule]
    if (n > max) throw fail(429, 'rate_limited', `too many requests (${rule}: ${max} per ${win} s)`, { retryAfter: win - (nowS % win) })
  })
}
async function limit(env: Bindings, checks: Check[]): Promise<void> {
  const nowS = Math.floor(Date.now() / 1000)
  checkLimits(env, await env.DB.batch(limitStmts(env, checks, nowS)), checks, nowS)
}
/** Per-isolate counters for run tokens: they cost no storage, so a best-effort brake is enough. */
const soft = new Map<string, { win: number; n: number }>()
function softLimit(env: Bindings, key: string, rule: string): void {
  const [max, w] = rules(env)[rule], nowS = Math.floor(Date.now() / 1000), win = nowS - (nowS % w)
  const h = soft.get(key)
  if (!h || h.win !== win) { if (soft.size > 5000) soft.clear(); soft.set(key, { win, n: 1 }); return }
  if (++h.n > max) throw fail(429, 'rate_limited', `too many requests (${rule}: ${max} per ${w} s)`, { retryAfter: w - (nowS % w) })
}

// ── handlers ────────────────────────────────────────────────────────────────────────────────────────────────────────

async function createPlayer(req: Request, env: Bindings): Promise<Response> {
  const body = await readJson(req, MAX_BODY)
  const nc = checkName(body.name)
  if (!nc.ok) throw fail(400, nc.code, nc.message)
  await limit(env, [[`create:ip:${await ipKey(req, env)}`, 'create']])
  const id = randomId(), token = b64url(randomBytes(32)), created = Date.now(), hash = hex(await sha256(token))
  const tag = await placeName((t) => env.DB.prepare('INSERT INTO players (id, name, name_key, tag, secret_hash, created) VALUES (?1, ?2, ?3, ?4, ?5, ?6)').bind(id, nc.name, nc.key, t, hash, created), null)
  return json({ ...pub({ id, name: nc.name, tag, created }), token }, 201)
}

async function renamePlayer(req: Request, env: Bindings): Promise<Response> {
  const me = await auth(req, env)
  const body = await readJson(req, MAX_BODY)
  const nc = checkName(body.name)
  if (!nc.ok) throw fail(400, nc.code, nc.message)
  await limit(env, [[`rename:p:${me.id}`, 'rename']])
  const cur = await env.DB.prepare('SELECT name_key FROM players WHERE id = ?1').bind(me.id).first<{ name_key: string }>()
  const tag = await placeName((t) => env.DB.prepare('UPDATE players SET name = ?2, name_key = ?3, tag = ?4 WHERE id = ?1').bind(me.id, nc.name, nc.key, t), cur?.name_key === nc.key ? me.tag : null)
  return json(pub({ id: me.id, name: nc.name, tag, created: me.created }))
}

async function startRun(req: Request, env: Bindings): Promise<Response> {
  const me = await auth(req, env)
  const body = await readJson(req, MAX_BODY)
  const course = body.course, sub = body.sub ?? 'race', ship = body.ship
  if (typeof course !== 'string' || !FLOORS[course]) throw fail(400, 'course_unknown', 'unknown course')
  if (typeof sub !== 'string' || !SUBS.has(sub)) throw fail(400, 'sub_unknown', 'sub must be race, trial or duel')
  if (typeof ship !== 'string' || !/^[A-Za-z0-9_-]{1,16}$/.test(ship)) throw fail(400, 'bad_request', 'ship must be 1-16 letters, digits, - or _')
  softLimit(env, me.id, 'start')
  const now = Date.now()
  const runToken = await signRun(env, { v: 1, p: me.id, c: course, s: sub, h: ship.toUpperCase(), t: now, n: b64url(randomBytes(12)) })
  return json({ runToken, expiresAt: now + TOKEN_TTL_MS })
}

/** The finish's replay: base64 of the gzip'd tape (or the raw 'DBU1' tape where the browser can't gzip). */
function readReplay(v: unknown): Uint8Array | null {
  if (v === undefined || v === null || v === '') return null
  if (typeof v !== 'string') throw fail(400, 'replay_invalid', 'replay must be a base64 string')
  if (v.length > Math.ceil(MAX_REPLAY / 3) * 4 + 4) throw fail(413, 'replay_too_large', `replay over ${MAX_REPLAY} bytes`)
  let b: Uint8Array
  try { b = unb64(v, false) } catch { throw fail(400, 'replay_invalid', 'replay is not base64') }
  if (b.length > MAX_REPLAY) throw fail(413, 'replay_too_large', `replay over ${MAX_REPLAY} bytes`)
  const gz = b.length > 18 && b[0] === 0x1f && b[1] === 0x8b
  const raw = b.length > 6 && b[0] === 0x44 && b[1] === 0x42 && b[2] === 0x55 && b[3] === 0x31 // 'DBU1'
  if (!gz && !raw) throw fail(400, 'replay_invalid', 'replay is not a DBU tape')
  return b
}
/** Small, optional run details for moderators (rivals level, steering assist, browser engine, client version). */
function readMeta(v: unknown): string | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const o = v as Record<string, unknown>, out: Record<string, string | number> = {}
  for (const k of ['rivals', 'assist', 'engine', 'v']) {
    const x = o[k]
    if ((typeof x === 'number' && Number.isFinite(x)) || (typeof x === 'string' && x.length <= 24)) out[k] = x
  }
  const s = JSON.stringify(out)
  return s === '{}' ? null : s
}

async function finishRun(req: Request, env: Bindings): Promise<Response> {
  const me = await auth(req, env)
  const body = await readJson(req, MAX_FINISH_BODY)
  const now = Date.now(), nowS = Math.floor(now / 1000)
  const claim = await readRun(env, body.runToken, now)
  if (claim.p !== me.id) throw fail(403, 'token_mismatch', 'this run token belongs to another player')
  const timeMs = body.timeMs
  if (typeof timeMs !== 'number' || !Number.isInteger(timeMs) || timeMs <= 0 || timeMs > 3_600_000) throw fail(400, 'bad_request', 'timeMs must be a whole number of ms (1 to 3600000)')
  const replay = readReplay(body.replay)
  const { c: course, s: sub } = claim
  const floor = FLOORS[course].floorMs
  const checks: Check[] = [[`finish:p:${me.id}`, 'finish'], [`finish:ip:${await ipKey(req, env)}`, 'finishIp']]
  const db = env.DB
  // One round trip: the rate counters, this player's best, and how many kept replays are faster than this run.
  const r1 = await db.batch([
    ...limitStmts(env, checks, nowS),
    db.prepare('SELECT time_ms FROM pbs WHERE course = ?1 AND sub = ?2 AND player = ?3').bind(course, sub, me.id),
    db.prepare('SELECT COUNT(*) AS n FROM (SELECT 1 FROM runs WHERE course = ?1 AND sub = ?2 AND replay IS NOT NULL AND time_ms < ?3 LIMIT ?4)').bind(course, sub, timeMs, GHOST_TOP),
  ])
  checkLimits(env, r1, checks, nowS)
  if (timeMs < floor) throw fail(422, 'time_too_fast', `faster than ${course} allows (floor ${floor} ms)`, { floorMs: floor })
  if (now - claim.t + GRACE_MS < timeMs) throw fail(422, 'time_implausible', 'less real time passed since the run started than the time claimed')
  const prev = (r1[2].results[0] as { time_ms: number } | undefined)?.time_ms ?? null
  const faster = (r1[3].results[0] as { n: number }).n
  const better = prev === null || timeMs < prev
  const keep = !!replay && (better || faster < GHOST_TOP)
  const flags = (timeMs < floor * NEAR_FLOOR ? FLAG_NEAR_FLOOR : 0) | (replay ? 0 : FLAG_NO_REPLAY)
  const stmts = [
    db.prepare('INSERT INTO runs (player, course, sub, ship, time_ms, created, replay, flags, meta, nonce) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10) RETURNING id')
      .bind(me.id, course, sub, claim.h, timeMs, now, keep && replay ? replay : null, flags, readMeta(body.meta), claim.n),
    // (The DB decides "better", not the read above: two finishes at once still leave the faster one.)
    db.prepare(`INSERT INTO pbs (course, sub, player, time_ms, at, run_id, ship) SELECT course, sub, player, time_ms, created, id, ship FROM runs WHERE nonce = ?1
      ON CONFLICT (course, sub, player) DO UPDATE SET time_ms = excluded.time_ms, at = excluded.at, run_id = excluded.run_id, ship = excluded.ship WHERE excluded.time_ms < pbs.time_ms`).bind(claim.n),
  ]
  if (prev === null) stmts.push(boardRecount(db, course, sub))
  // Replays: every personal best's, plus the 50 fastest of the course + format; the rest go.
  if (keep || better) stmts.push(db.prepare(`UPDATE runs SET replay = NULL WHERE course = ?1 AND sub = ?2 AND replay IS NOT NULL
      AND id NOT IN (SELECT run_id FROM pbs WHERE course = ?1 AND sub = ?2)
      AND id NOT IN (SELECT id FROM runs WHERE course = ?1 AND sub = ?2 AND replay IS NOT NULL ORDER BY time_ms, id LIMIT ?3)`).bind(course, sub, GHOST_TOP))
  stmts.push(db.prepare(`SELECT p.time_ms AS pb, p.run_id AS pb_run,
      (SELECT COUNT(*) FROM pbs q WHERE q.course = ?1 AND q.sub = ?2 AND (q.time_ms, q.at) < (p.time_ms, p.at)) + 1 AS rank,
      (SELECT total FROM boards WHERE course = ?1 AND sub = ?2) AS total
    FROM pbs p WHERE p.course = ?1 AND p.sub = ?2 AND p.player = ?3`).bind(course, sub, me.id))
  let r2: D1Result[]
  try { r2 = await db.batch(stmts) } catch (e) {
    if (isUnique(e, 'runs.nonce')) throw fail(409, 'token_used', 'this run token was already used')
    throw e
  }
  const runId = (r2[0].results[0] as { id: number }).id
  const out = r2[r2.length - 1].results[0] as { pb: number; pb_run: number; rank: number; total: number }
  return json({ runId, course, sub, timeMs, rank: out.rank, total: out.total, pb: out.pb, improved: out.pb_run === runId, ghostKept: keep })
}
const boardRecount = (db: D1Database, course: string, sub: string) =>
  db.prepare('INSERT INTO boards (course, sub, total) SELECT ?1, ?2, COUNT(*) FROM pbs WHERE course = ?1 AND sub = ?2 ON CONFLICT (course, sub) DO UPDATE SET total = excluded.total').bind(course, sub)
const recountAll = (db: D1Database) => [db.prepare('DELETE FROM boards'), db.prepare('INSERT INTO boards (course, sub, total) SELECT course, sub, COUNT(*) FROM pbs WHERE 1 GROUP BY course, sub')]

const ENTRY = `SELECT p.player, p.time_ms, p.at, p.run_id, p.ship, pl.name, pl.tag, (r.replay IS NOT NULL) AS ghost
  FROM pbs p JOIN players pl ON pl.id = p.player LEFT JOIN runs r ON r.id = p.run_id`
interface EntryRow { player: string; time_ms: number; at: number; run_id: number; ship: string; name: string; tag: number; ghost: number; rank?: number }
const entry = (r: EntryRow, rank: number) => ({ rank, player: r.player, name: r.name, tag: r.tag, display: display(r.name, r.tag), timeMs: r.time_ms, ship: r.ship, at: r.at, runId: r.run_id, ghost: !!r.ghost })

async function board(url: URL, course: string, env: Bindings): Promise<Response> {
  if (!FLOORS[course]) throw fail(404, 'course_unknown', 'unknown course')
  const sub = url.searchParams.get('sub') ?? 'race'
  if (!SUBS.has(sub)) throw fail(400, 'sub_unknown', 'sub must be race, trial or duel')
  const lim = Math.min(50, Math.max(1, Math.floor(Number(url.searchParams.get('limit') ?? 10)) || 10))
  const around = url.searchParams.get('around')
  if (around !== null && !ID_RE.test(around)) throw fail(400, 'bad_request', 'around must be a player id')
  const db = env.DB
  const stmts = [
    db.prepare(`${ENTRY} WHERE p.course = ?1 AND p.sub = ?2 ORDER BY p.time_ms, p.at LIMIT ?3`).bind(course, sub, lim),
    db.prepare('SELECT total FROM boards WHERE course = ?1 AND sub = ?2').bind(course, sub),
  ]
  if (around) {
    const mine = '(SELECT time_ms, at FROM pbs WHERE course = ?1 AND sub = ?2 AND player = ?3)'
    stmts.push(
      db.prepare(`SELECT * FROM (${ENTRY} WHERE p.course = ?1 AND p.sub = ?2 AND p.player = ?3) m,
        (SELECT COUNT(*) + 1 AS rank FROM pbs q WHERE q.course = ?1 AND q.sub = ?2 AND (q.time_ms, q.at) < ${mine})`).bind(course, sub, around),
      db.prepare(`${ENTRY} WHERE p.course = ?1 AND p.sub = ?2 AND (p.time_ms, p.at) < ${mine} ORDER BY p.time_ms DESC, p.at DESC LIMIT 2`).bind(course, sub, around),
      db.prepare(`${ENTRY} WHERE p.course = ?1 AND p.sub = ?2 AND (p.time_ms, p.at) > ${mine} ORDER BY p.time_ms, p.at LIMIT 2`).bind(course, sub, around),
    )
  }
  const res = await db.batch(stmts)
  const top = (res[0].results as unknown as EntryRow[]).map((r, i) => entry(r, i + 1))
  const total = (res[1].results[0] as { total: number } | undefined)?.total ?? 0
  let me = null, near = null
  if (around) {
    const m = res[2].results[0] as EntryRow | undefined
    if (m) {
      const rank = m.rank!
      me = entry(m, rank)
      const before = (res[3].results as unknown as EntryRow[]).map((r, i) => entry(r, rank - 1 - i)).reverse()
      const after = (res[4].results as unknown as EntryRow[]).map((r, i) => entry(r, rank + 1 + i))
      near = [...before, me, ...after]
    }
  }
  const ttl = Math.max(0, Math.floor(Number(env.BOARD_CACHE_S ?? 15)) || 0)
  return json({ course, sub, total, top, me, around: near }, 200, ttl ? `public, max-age=${ttl}` : 'no-store')
}

/** Boards through the edge cache (on a custom domain; a no-op elsewhere is fine). Cached without CORS headers. */
async function cachedBoard(req: Request, url: URL, course: string, env: Bindings, ctx: ExecutionContext): Promise<Response> {
  const ttl = Math.max(0, Math.floor(Number(env.BOARD_CACHE_S ?? 15)) || 0)
  if (!ttl) return board(url, course, env)
  const k = new URL(url.origin + url.pathname)
  for (const p of ['sub', 'limit', 'around']) { const v = url.searchParams.get(p); if (v !== null) k.searchParams.set(p, v) }
  const key = new Request(k.toString(), { method: 'GET' })
  const hit = await caches.default.match(key)
  if (hit) return new Response(hit.body, hit)
  const res = await board(url, course, env)
  if (res.status === 200 && req.method === 'GET') ctx.waitUntil(caches.default.put(key, res.clone()))
  return res
}

async function ghost(id: string, env: Bindings): Promise<Response> {
  if (!/^\d{1,15}$/.test(id)) throw fail(400, 'bad_request', 'run id must be a number')
  const row = await env.DB.prepare(`SELECT r.replay, r.course, r.sub, r.time_ms, r.player, r.ship FROM runs r JOIN players pl ON pl.id = r.player
    WHERE r.id = ?1 AND pl.banned = 0 AND r.replay IS NOT NULL`).bind(Number(id)).first<{ replay: ArrayBuffer | number[]; course: string; sub: string; time_ms: number; player: string; ship: string }>()
  if (!row) throw fail(404, 'ghost_not_found', 'no replay kept for this run')
  const bytes = row.replay instanceof ArrayBuffer ? new Uint8Array(row.replay) : Uint8Array.from(row.replay)
  return new Response(bytes, {
    headers: {
      'Content-Type': 'application/octet-stream', 'Cache-Control': 'public, max-age=3600',
      'X-DBU-Course': row.course, 'X-DBU-Sub': row.sub, 'X-DBU-Time-Ms': String(row.time_ms), 'X-DBU-Player': row.player, 'X-DBU-Ship': row.ship,
    },
  })
}

async function history(url: URL, id: string, env: Bindings): Promise<Response> {
  if (!ID_RE.test(id)) throw fail(404, 'not_found', 'no such player')
  const lim = Math.min(100, Math.max(1, Math.floor(Number(url.searchParams.get('limit') ?? 20)) || 20))
  const [p, runs, pbs] = await env.DB.batch([
    env.DB.prepare('SELECT id, name, tag, created, banned FROM players WHERE id = ?1').bind(id),
    env.DB.prepare('SELECT id, course, sub, ship, time_ms, created, (replay IS NOT NULL) AS ghost FROM runs WHERE player = ?1 ORDER BY id DESC LIMIT ?2').bind(id, lim),
    env.DB.prepare('SELECT course, sub, time_ms, at, run_id, ship FROM pbs WHERE player = ?1').bind(id),
  ])
  const pl = p.results[0] as { id: string; name: string; tag: number; created: number; banned: number } | undefined
  if (!pl || pl.banned) throw fail(404, 'not_found', 'no such player')
  type Run = { id: number; course: string; sub: string; ship: string; time_ms: number; created: number; ghost: number }
  type Pb = { course: string; sub: string; time_ms: number; at: number; run_id: number; ship: string }
  return json({
    player: pub(pl),
    runs: (runs.results as unknown as Run[]).map((r) => ({ id: r.id, course: r.course, sub: r.sub, ship: r.ship, timeMs: r.time_ms, created: r.created, ghost: !!r.ghost })),
    pbs: (pbs.results as unknown as Pb[]).map((r) => ({ course: r.course, sub: r.sub, timeMs: r.time_ms, at: r.at, runId: r.run_id, ship: r.ship })),
  })
}

async function achievements(req: Request, env: Bindings): Promise<Response> {
  const me = await auth(req, env)
  const list = env.DB.prepare('SELECT id, at FROM achievements WHERE player = ?1 ORDER BY at, id').bind(me.id)
  if (req.method === 'GET') return json({ achievements: (await list.all()).results })
  const body = await readJson(req, MAX_BODY)
  const ids = body.ids
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 50 || !ids.every((x) => typeof x === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,39}$/.test(x))) throw fail(400, 'bad_request', 'ids: 1-50 achievement ids (letters, digits, . _ -, up to 40)')
  const now = Date.now()
  const res = await env.DB.batch([
    ...[...new Set(ids as string[])].map((id) => env.DB.prepare('INSERT OR IGNORE INTO achievements (player, id, at) SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM achievements WHERE player = ?1) < ?4').bind(me.id, id, now, MAX_ACHIEVEMENTS)),
    list,
  ])
  const added = res.slice(0, -1).reduce((a, r) => a + (r.meta.changes ?? 0), 0)
  return json({ added, achievements: res[res.length - 1].results })
}

async function adminDeleteRun(id: string, env: Bindings): Promise<Response> {
  if (!/^\d{1,15}$/.test(id)) throw fail(400, 'bad_request', 'run id must be a number')
  const db = env.DB
  const run = await db.prepare('SELECT r.id, r.player, r.course, r.sub, (p.run_id = r.id) AS was_pb FROM runs r LEFT JOIN pbs p ON p.course = r.course AND p.sub = r.sub AND p.player = r.player WHERE r.id = ?1').bind(Number(id)).first<{ id: number; player: string; course: string; sub: string; was_pb: number | null }>()
  if (!run) throw fail(404, 'not_found', 'no such run')
  const stmts = [db.prepare('DELETE FROM runs WHERE id = ?1').bind(run.id)]
  if (run.was_pb) {
    stmts.push(
      db.prepare('DELETE FROM pbs WHERE course = ?1 AND sub = ?2 AND player = ?3').bind(run.course, run.sub, run.player),
      // The player's next best run (its replay may be gone) becomes the entry; none: off the board.
      db.prepare(`INSERT INTO pbs (course, sub, player, time_ms, at, run_id, ship) SELECT course, sub, player, time_ms, created, id, ship FROM runs
        WHERE player = ?3 AND course = ?1 AND sub = ?2 ORDER BY time_ms, id LIMIT 1`).bind(run.course, run.sub, run.player),
      boardRecount(db, run.course, run.sub),
    )
  }
  await db.batch(stmts)
  const pb = await db.prepare('SELECT time_ms, run_id FROM pbs WHERE course = ?1 AND sub = ?2 AND player = ?3').bind(run.course, run.sub, run.player).first<{ time_ms: number; run_id: number }>()
  return json({ deleted: run.id, player: run.player, course: run.course, sub: run.sub, pb: pb ? { timeMs: pb.time_ms, runId: pb.run_id } : null })
}

async function adminBan(req: Request, id: string, env: Bindings): Promise<Response> {
  if (!ID_RE.test(id)) throw fail(404, 'not_found', 'no such player')
  const body: Record<string, unknown> = await readJson(req, MAX_BODY).catch(() => ({}))
  const ban = body.banned !== false
  const db = env.DB
  const p = await db.prepare('SELECT id FROM players WHERE id = ?1').bind(id).first()
  if (!p) throw fail(404, 'not_found', 'no such player')
  // Banned: off every board (their runs stay, for the record; their ghosts stop being served). Unbanned: boards rebuilt.
  await db.batch(ban
    ? [db.prepare('UPDATE players SET banned = 1 WHERE id = ?1').bind(id), db.prepare('DELETE FROM pbs WHERE player = ?1').bind(id), ...recountAll(db)]
    : [db.prepare('UPDATE players SET banned = 0 WHERE id = ?1').bind(id),
      db.prepare('INSERT OR REPLACE INTO pbs (course, sub, player, time_ms, at, run_id, ship) SELECT course, sub, player, MIN(time_ms), created, id, ship FROM runs WHERE player = ?1 GROUP BY course, sub').bind(id),
      ...recountAll(db)])
  return json({ player: id, banned: ban })
}

async function adminRuns(url: URL, env: Bindings): Promise<Response> {
  const lim = Math.min(200, Math.max(1, Math.floor(Number(url.searchParams.get('limit') ?? 50)) || 50))
  const flagged = url.searchParams.get('flagged') === '1' ? 1 : 0
  const player = url.searchParams.get('player')
  const rows = await env.DB.prepare(`SELECT r.id, r.player, pl.name, pl.tag, pl.banned, r.course, r.sub, r.ship, r.time_ms, r.created, r.flags, r.meta, (r.replay IS NOT NULL) AS ghost
    FROM runs r JOIN players pl ON pl.id = r.player WHERE (?1 = 0 OR (r.flags & 1) = 1) AND (?2 IS NULL OR r.player = ?2) ORDER BY r.id DESC LIMIT ?3`).bind(flagged, player, lim).all()
  return json({ runs: rows.results })
}

// ── routing ─────────────────────────────────────────────────────────────────────────────────────────────────────────

async function route(req: Request, env: Bindings, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(req.url)
  const p = url.pathname.split('/').filter(Boolean)
  const m = req.method
  if (p[0] !== 'v1') throw fail(404, 'not_found', 'no such endpoint')
  const nope = () => fail(405, 'method_not_allowed', `${m} not allowed here`)
  switch (p[1]) {
    case 'health':
      if (p.length === 2) return json({ ok: true, courses: Object.keys(FLOORS).length })
      break
    case 'players':
      if (p.length === 2) { if (m === 'POST') return createPlayer(req, env); throw nope() }
      if (p[2] === 'me' && p.length === 3) {
        if (m === 'GET') { const me = await auth(req, env); return json(pub(me)) }
        if (m === 'PATCH') return renamePlayer(req, env)
        throw nope()
      }
      if (p[2] === 'me' && p[3] === 'achievements' && p.length === 4) { if (m === 'GET' || m === 'POST') return achievements(req, env); throw nope() }
      if (p.length === 4 && p[3] === 'history') { if (m === 'GET') return history(url, p[2], env); throw nope() }
      if (p.length === 4 && p[3] === 'ban') { if (m === 'POST') { await requireAdmin(req, env); return adminBan(req, p[2], env) } throw nope() }
      break
    case 'runs':
      if (p[2] === 'start' && p.length === 3) { if (m === 'POST') return startRun(req, env); throw nope() }
      if (p[2] === 'finish' && p.length === 3) { if (m === 'POST') return finishRun(req, env); throw nope() }
      if (p.length === 3) { if (m === 'DELETE') { await requireAdmin(req, env); return adminDeleteRun(p[2], env) } throw nope() }
      break
    case 'boards':
      if (p.length === 3) { if (m === 'GET') return cachedBoard(req, url, p[2], env, ctx); throw nope() }
      break
    case 'ghosts':
      if (p.length === 3) { if (m === 'GET') return ghost(p[2], env); throw nope() }
      break
    case 'admin':
      if (p[2] === 'runs' && p.length === 3) { if (m === 'GET') { await requireAdmin(req, env); return adminRuns(url, env) } throw nope() }
      break
  }
  throw fail(404, 'not_found', 'no such endpoint')
}

const EXPOSE = 'Retry-After, X-DBU-Course, X-DBU-Sub, X-DBU-Time-Ms, X-DBU-Player, X-DBU-Ship'
let originsCache: { src: string; set: Set<string> } | null = null
function origins(env: Bindings): Set<string> {
  const src = env.ALLOWED_ORIGINS ?? ''
  if (originsCache?.src !== src) originsCache = { src, set: new Set(src.split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean)) }
  return originsCache.set
}
function withCors(res: Response, origin: string | null): Response {
  const out = new Response(res.body, res)
  if (origin) {
    out.headers.set('Access-Control-Allow-Origin', origin)
    out.headers.set('Access-Control-Expose-Headers', EXPOSE)
    out.headers.append('Vary', 'Origin')
  }
  return out
}

export default {
  async fetch(req: Request, env: Bindings, ctx: ExecutionContext): Promise<Response> {
    const origin = req.headers.get('Origin')
    // Browsers: only the game's own origins. (Tools without an Origin — curl, the admin — pass.)
    if (origin && !origins(env).has(origin)) return fail(403, 'origin_not_allowed', 'this origin may not call the API').response()
    if (req.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': origin ?? '*', 'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Admin-Key', 'Access-Control-Max-Age': '86400', Vary: 'Origin',
        },
      })
    }
    let res: Response
    try { res = await route(req, env, ctx) } catch (e) {
      if (e instanceof HttpError) res = e.response()
      else {
        // (No request data in the log: bodies carry tokens.)
        console.error('internal error:', e instanceof Error ? e.message : 'unknown')
        res = fail(500, 'internal', 'internal error').response()
      }
    }
    return withCors(res, origin)
  },
  /** Daily (wrangler.toml [triggers]): drop rate-limit windows older than two days, and runs older than RUN_KEEP_DAYS
   *  that are no one's personal best and hold no replay (history rows; the database stays far under D1's 500 MB). */
  async scheduled(_ev: ScheduledController, env: Bindings): Promise<void> {
    const now = Date.now(), keep = Math.max(0, Math.floor(Number(env.RUN_KEEP_DAYS ?? 180)) || 0)
    const stmts = [env.DB.prepare('DELETE FROM ratelimits WHERE win < ?1').bind(Math.floor(now / 1000) - 2 * 86400)]
    // (Ids rise with time: the scan stops at the first run inside the window, so it reads only the old rows.)
    if (keep) stmts.push(env.DB.prepare(`DELETE FROM runs WHERE replay IS NULL
        AND id < COALESCE((SELECT id FROM runs WHERE created >= ?1 ORDER BY id LIMIT 1), (SELECT MAX(id) + 1 FROM runs), 0)
        AND NOT EXISTS (SELECT 1 FROM pbs p WHERE p.course = runs.course AND p.sub = runs.sub AND p.player = runs.player AND p.run_id = runs.id)`).bind(now - keep * 86_400_000))
    await env.DB.batch(stmts)
  },
} satisfies ExportedHandler<Bindings>
