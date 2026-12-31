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
  /** Optional Workers rate-limiting binding for public reads (wrangler.toml [[ratelimits]]); the in-isolate bucket
   *  (RATE_LIMITS `read`) applies either way. */
  READ_RL?: RateLimit
  /** "1": responses carry X-DBU-Rows-Read (D1 rows read by the request) — for tests and measurements. */
  DEBUG_METRICS?: string
  /** GET /v1/places: index entries one request may count to find a player's places (default PLACE_SCAN); tests set it low
   *  to reach a place past the count. */
  PLACE_SCAN?: string
}

// (A Map, not the JSON object: FLOORS['constructor'] or ['__proto__'] were truthy, so a run on course 'constructor'
//  was signed, and its floor — undefined — let any time through.)
const COURSES = Object.entries((floorsData as { courses: Record<string, { floorMs: number; gates?: number }> }).courses)
const FLOORS = new Map(COURSES.map(([k, v]) => [k, v.floorMs]))
/** Each course's gates, the start line and the finish included (the game's course.cps.length — tools/gatecount.mjs): the
 *  number of splits a finish carries (readSplits). */
const GATES = new Map(COURSES.filter(([, v]) => Number.isInteger(v.gates) && v.gates! >= 2).map(([k, v]) => [k, v.gates!]))
const isCourse = (c: unknown): c is string => typeof c === 'string' && FLOORS.has(c)
const SUBS = new Set(['race', 'trial', 'duel'])
/** A run token lives this long (ms). */
const TOKEN_TTL_MS = 30 * 60_000
/** Real time since the token may fall this far (ms) short of the claimed time (a token fetched just after GO). */
const GRACE_MS = 3000
/** Replays: at most this many bytes as sent (gzip'd). Measured (2026-12-30, the autopilot's analog steering, the
 *  least compressible input): ~200 bytes per second of racing — SPRINT's 115 s run 23 KB, SKYWAY 49 s 9.7 KB, ORBIT
 *  races ~5 B/s. 64 KB holds a 5-minute analog run; a longer one finishes without its replay (src/online.ts). */
const MAX_REPLAY = 64 * 1024
/** A tape's steps: one a sim step (60 a second) from the grid (AVALANCHE's is 10.2 s) to the finish. */
const STEPS_PER_MS = 0.06
const GRID_STEPS = 900
/** A tape's JSON header, and the whole tape unpacked (also bounds the gunzip: ~15 min of steps). */
const MAX_HEAD = 1024
const MAX_TAPE = 512 * 1024
/** A finish's gate splits: at most this many where the course's gate count isn't known (the longest course has 45). */
const MAX_SPLITS = 400
/** Request bodies: the finish (base64 replay, the splits) and everything else. */
const MAX_FINISH_BODY = Math.ceil(MAX_REPLAY / 3) * 4 + 8192
const MAX_BODY = 4096
/** Boards: entries a request may ask for, and how many the in-isolate memo keeps per board. */
const BOARD_MAX = 20
/** Boards: entries either side of the `around` player (span), at most. */
const SPAN_MAX = 10
/** A `since` board (bests set since a moment, e.g. this week) reaches back at most this far (ms), floored to a minute
 *  (so the memo, the edge cache and the browser share one key for a minute's requests). */
const SINCE_MAX = 31 * 86_400_000
/** In-isolate memos hold at most this many boards / around-views before starting over. */
const MEMO_MAX = 500
/** GET /v1/places: the index entries one request may count for a player's places (the runners ahead, then behind),
 *  split evenly over the courses they're on, at most PLACE_EACH a course and side. */
const PLACE_SCAN = 200
const PLACE_EACH = 100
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
  read: [60, 60], // GETs per IP per minute (a token bucket per isolate: nothing written to D1)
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

/** The body, read only up to `max` bytes: a chunked upload (no Content-Length) is cut off there, not buffered whole. */
async function readBody(req: Request, max: number): Promise<Uint8Array> {
  const tooBig = () => fail(413, 'payload_too_large', `request body over ${max} bytes`)
  if (Number(req.headers.get('Content-Length') ?? 0) > max) throw tooBig()
  if (!req.body) return new Uint8Array(0)
  const reader = req.body.getReader(), parts: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > max) { reader.cancel().catch(() => {}); throw tooBig() }
    parts.push(value)
  }
  if (parts.length === 1) return parts[0]
  const out = new Uint8Array(total)
  let o = 0
  for (const p of parts) { out.set(p, o); o += p.byteLength }
  return out
}

async function readJson(req: Request, max: number, emptyOk = false): Promise<Record<string, unknown>> {
  // JSON only: a form or text/plain post is what a page elsewhere can send without a preflight.
  const ct = req.headers.get('Content-Type')
  if (ct !== null && !/^\s*application\/([\w.-]+\+)?json\s*(;|$)/i.test(ct)) throw fail(415, 'unsupported_media_type', 'send Content-Type: application/json')
  const buf = await readBody(req, max)
  if (emptyOk && buf.byteLength === 0) return {}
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
  if (c?.v !== 1 || typeof c.p !== 'string' || !isCourse(c.c) || !SUBS.has(c.s) || typeof c.t !== 'number' || typeof c.n !== 'string' || c.t > now + 60_000) throw bad()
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
/** Public reads (boards, ghosts, history — no account needed): a token bucket per IP in this isolate (`read`: max
 *  per window, refilled evenly), and the Workers rate-limiting binding as well where one is bound. Nothing is written
 *  to D1, so a flood of reads can't spend the free plan's rows written either. (The IP is held in memory only.) */
const buckets = new Map<string, { t: number; tokens: number }>()
async function readLimit(req: Request, env: Bindings): Promise<void> {
  const [max, win] = rules(env).read, ip = req.headers.get('CF-Connecting-IP') ?? 'unknown', now = Date.now() / 1000
  let b = buckets.get(ip)
  if (!b) { if (buckets.size > 10_000) buckets.clear(); b = { t: now, tokens: max }; buckets.set(ip, b) }
  b.tokens = Math.min(max, b.tokens + ((now - b.t) * max) / win); b.t = now
  if (b.tokens < 1) throw fail(429, 'rate_limited', `too many requests (read: ${max} per ${win} s)`, { retryAfter: Math.max(1, Math.ceil(((1 - b.tokens) * win) / max)) })
  b.tokens -= 1
  if (env.READ_RL && !(await env.READ_RL.limit({ key: 'read:' + ip })).success) throw fail(429, 'rate_limited', 'too many requests (read)', { retryAfter: 60 })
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
  if (!isCourse(course)) throw fail(400, 'course_unknown', 'unknown course')
  if (typeof sub !== 'string' || !SUBS.has(sub)) throw fail(400, 'sub_unknown', 'sub must be race, trial or duel')
  if (typeof ship !== 'string' || !/^[A-Za-z0-9_-]{1,16}$/.test(ship)) throw fail(400, 'bad_request', 'ship must be 1-16 letters, digits, - or _')
  softLimit(env, me.id, 'start')
  const now = Date.now()
  const runToken = await signRun(env, { v: 1, p: me.id, c: course, s: sub, h: ship.toUpperCase(), t: now, n: b64url(randomBytes(12)) })
  return json({ runToken, expiresAt: now + TOKEN_TTL_MS })
}

/** The finish's replay: base64 of the gzip'd tape (or the raw 'DBU1' tape where the browser can't gzip). It is
 *  unpacked and checked as src/online.ts decodeReplay reads it — so every replay kept can be played — and must fit the
 *  run: this course and format, no more steps than its time (plus the grid) holds. */
async function readReplay(v: unknown, course: string, sub: string, timeMs: number): Promise<Uint8Array | null> {
  if (v === undefined || v === null || v === '') return null
  const invalid = (why: string) => fail(400, 'replay_invalid', why)
  if (typeof v !== 'string') throw invalid('replay must be a base64 string')
  if (v.length > Math.ceil(MAX_REPLAY / 3) * 4 + 4) throw fail(413, 'replay_too_large', `replay over ${MAX_REPLAY} bytes`)
  let b: Uint8Array
  try { b = unb64(v, false) } catch { throw invalid('replay is not base64') }
  if (b.length > MAX_REPLAY) throw fail(413, 'replay_too_large', `replay over ${MAX_REPLAY} bytes`)
  const maxSteps = Math.ceil(timeMs * STEPS_PER_MS) + GRID_STEPS
  const maxRaw = Math.min(MAX_TAPE, 6 + MAX_HEAD + maxSteps * 12)
  let tape = b
  if (b.length > 18 && b[0] === 0x1f && b[1] === 0x8b) {
    // The gzip trailer's ISIZE (the unpacked length) first: junk, or a bomb, is refused before anything is inflated.
    const isize = (b[b.length - 4] | (b[b.length - 3] << 8) | (b[b.length - 2] << 16) | (b[b.length - 1] << 24)) >>> 0
    if (isize < 6 || isize > maxRaw) throw invalid('replay is not a DBU tape of this run')
    const u = await gunzip(b, maxRaw)
    if (!u || u.length !== isize) throw invalid('replay is not a DBU tape')
    tape = u
  } else if (b.length > maxRaw) throw invalid('replay is not a DBU tape of this run')
  if (!checkTape(tape, course, sub, maxSteps)) throw invalid('replay is not a DBU tape of this run')
  return b
}
/** 'DBU1' · u16 header length · header JSON {course, sub?, n, f, …} · two float32 planes · the button plane (n bytes
 *  if f, else float32), float planes byte-shuffled (src/online.ts encodeReplay). Exactly that long, every float finite. */
function checkTape(t: Uint8Array, course: string, sub: string, maxSteps: number): boolean {
  if (t.length < 6 || t[0] !== 0x44 || t[1] !== 0x42 || t[2] !== 0x55 || t[3] !== 0x31) return false
  const hl = t[4] | (t[5] << 8)
  if (hl < 2 || hl > MAX_HEAD || 6 + hl > t.length) return false
  let h: { course?: unknown; sub?: unknown; n?: unknown; f?: unknown }
  try { h = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(t.subarray(6, 6 + hl))) } catch { return false }
  if (!h || typeof h !== 'object' || h.course !== course || (h.sub !== undefined && h.sub !== null && h.sub !== sub)) return false
  const n = h.n, bytesFlags = h.f === 1
  if (typeof n !== 'number' || !Number.isInteger(n) || n < 2 || n > maxSteps || !(h.f === 0 || h.f === 1 || h.f === undefined)) return false
  const o = 6 + hl
  if (t.length !== o + n * 8 + n * (bytesFlags ? 1 : 4)) return false
  // A float32 is NaN or ±∞ when its exponent bits are all ones: the top 7 bits of byte 3 and the top bit of byte 2.
  for (let p = 0, planes = bytesFlags ? 2 : 3; p < planes; p++) {
    const b2 = o + p * 4 * n + 2 * n, b3 = b2 + n
    for (let i = 0; i < n; i++) if ((t[b3 + i] & 0x7f) === 0x7f && t[b2 + i] & 0x80) return false
  }
  return true
}
/** Gunzips, refusing anything that inflates past `max` bytes. */
async function gunzip(b: Uint8Array, max: number): Promise<Uint8Array | null> {
  try {
    const reader = new Response(b).body!.pipeThrough(new DecompressionStream('gzip')).getReader()
    const parts: Uint8Array[] = []
    let total = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > max) { reader.cancel().catch(() => {}); return null }
      parts.push(value)
    }
    const out = new Uint8Array(total)
    let o = 0
    for (const p of parts) { out.set(p, o); o += p.byteLength }
    return out
  } catch { return null }
}
/** A finish's gate splits, as stored: the race clock (whole ms, penalties in) at each of the course's gates, the start line
 *  first and the finish last, as a comma list ("1520,6480,…,89252"); null when none were sent. Refused (400
 *  splits_invalid — the game then sends the run without them) unless they are exactly as many as the course has gates
 *  (2 to MAX_SPLITS where floors.json doesn't know the count), whole ms, never decreasing, from 0 to no later than the
 *  run's time. Their length is checked before any is read, so a huge array costs nothing. */
function readSplits(v: unknown, course: string, timeMs: number): string | null {
  if (v === undefined || v === null) return null
  const bad = (why: string) => fail(400, 'splits_invalid', why)
  if (!Array.isArray(v)) throw bad('splits must be an array of whole ms')
  const want = GATES.get(course)
  if (want !== undefined ? v.length !== want : v.length < 2 || v.length > MAX_SPLITS) throw bad(`splits must hold ${want ?? `2-${MAX_SPLITS}`} gate times`)
  let prev = 0
  for (const x of v) {
    if (typeof x !== 'number' || !Number.isInteger(x) || x < prev || x > timeMs) throw bad('splits must be whole ms, never decreasing, none past the time')
    prev = x
  }
  return v.join(',')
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

/** D1 rows read by a request (X-DBU-Rows-Read with DEBUG_METRICS=1). */
interface Metrics { rows: number }
function track(m: Metrics, rs: D1Result | D1Result[]): void { for (const r of Array.isArray(rs) ? rs : [rs]) m.rows += r.meta?.rows_read ?? 0 }
/** A board's order: time, then who set it first, then the player id — so ties (even to the ms) still have one order,
 *  and "around" never loses a tied neighbour. pbs_rank holds (course, sub, time_ms, at) + the key's player. */
const RANK = (q: string, p: string, course: string, sub: string) => `(SELECT COUNT(*) FROM pbs ${q} WHERE ${q}.course = ${course} AND ${q}.sub = ${sub} AND (${q}.time_ms, ${q}.at, ${q}.player) < (${p}.time_ms, ${p}.at, ${p}.player)) + 1`

async function finishRun(req: Request, env: Bindings, m: Metrics): Promise<Response> {
  const me = await auth(req, env)
  const body = await readJson(req, MAX_FINISH_BODY)
  const now = Date.now(), nowS = Math.floor(now / 1000)
  const claim = await readRun(env, body.runToken, now)
  if (claim.p !== me.id) throw fail(403, 'token_mismatch', 'this run token belongs to another player')
  const timeMs = body.timeMs
  if (typeof timeMs !== 'number' || !Number.isInteger(timeMs) || timeMs <= 0 || timeMs > 3_600_000) throw fail(400, 'bad_request', 'timeMs must be a whole number of ms (1 to 3600000)')
  const { c: course, s: sub } = claim
  const floor = FLOORS.get(course)!
  const checks: Check[] = [[`finish:p:${me.id}`, 'finish'], [`finish:ip:${await ipKey(req, env)}`, 'finishIp']]
  const db = env.DB
  // One round trip: the rate counters, this player's best, and how many kept replays rank before this run (ties
  // included: a new run has the highest id, so it ranks after every equal time).
  const r1 = await db.batch([
    ...limitStmts(env, checks, nowS),
    db.prepare('SELECT time_ms, run_id FROM pbs WHERE course = ?1 AND sub = ?2 AND player = ?3').bind(course, sub, me.id),
    db.prepare('SELECT COUNT(*) AS n FROM (SELECT 1 FROM runs WHERE course = ?1 AND sub = ?2 AND replay IS NOT NULL AND time_ms <= ?3 LIMIT ?4)').bind(course, sub, timeMs, GHOST_TOP),
  ])
  track(m, r1)
  checkLimits(env, r1, checks, nowS)
  if (timeMs < floor) throw fail(422, 'time_too_fast', `faster than ${course} allows (floor ${floor} ms)`, { floorMs: floor })
  if (now - claim.t + GRACE_MS < timeMs) throw fail(422, 'time_implausible', 'less real time passed since the run started than the time claimed')
  // (After the rate counters: a stream of bad replays is limited like any other finish.)
  const replay = await readReplay(body.replay, course, sub, timeMs)
  const splits = readSplits(body.splits, course, timeMs)
  const prevRow = r1[2].results[0] as { time_ms: number; run_id: number } | undefined
  const prev = prevRow?.time_ms ?? null
  const faster = (r1[3].results[0] as { n: number }).n
  const better = prev === null || timeMs < prev
  const inTop = faster < GHOST_TOP
  const keep = !!replay && (better || inTop)
  const flags = (timeMs < floor * NEAR_FLOOR ? FLAG_NEAR_FLOOR : 0) | (replay ? 0 : FLAG_NO_REPLAY)
  const stmts = [
    db.prepare('INSERT INTO runs (player, course, sub, ship, time_ms, created, replay, flags, meta, nonce, splits) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11) RETURNING id')
      .bind(me.id, course, sub, claim.h, timeMs, now, keep && replay ? replay : null, flags, readMeta(body.meta), claim.n, splits),
    // The board's total: one more if this player wasn't on it, decided inside the batch (a transaction), so two first
    // finishes at once count once. (A recount here read the whole board on every newcomer's first finish.)
    db.prepare(`INSERT INTO boards (course, sub, total) SELECT ?1, ?2, 1 WHERE NOT EXISTS (SELECT 1 FROM pbs WHERE course = ?1 AND sub = ?2 AND player = ?3)
      ON CONFLICT (course, sub) DO UPDATE SET total = total + 1`).bind(course, sub, me.id),
    // (The DB decides "better", not the read above: two finishes at once still leave the faster one.)
    db.prepare(`INSERT INTO pbs (course, sub, player, time_ms, at, run_id, ship) SELECT course, sub, player, time_ms, created, id, ship FROM runs WHERE nonce = ?1
      ON CONFLICT (course, sub, player) DO UPDATE SET time_ms = excluded.time_ms, at = excluded.at, run_id = excluded.run_id, ship = excluded.ship WHERE excluded.time_ms < pbs.time_ms`).bind(claim.n),
  ]
  // Replays: every personal best's, plus the 50 fastest of the course + format; the rest go. Only what this run can
  // change is touched (the whole board was scanned before: ~2-3 rows read per player on it, every finish — past the
  // free plan's 5M rows a day at a few hundred players a board). The daily cron sweeps up after concurrent finishes.
  // - The best this run replaced: its replay goes unless it is among the 50 fastest (≤ 50 index entries read).
  if (better && prevRow) stmts.push(db.prepare(`UPDATE runs SET replay = NULL WHERE id = ?3 AND replay IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM pbs p WHERE p.course = ?1 AND p.sub = ?2 AND p.player = runs.player AND p.run_id = runs.id)
      AND (SELECT COUNT(*) FROM (SELECT 1 FROM runs r2 WHERE r2.course = ?1 AND r2.sub = ?2 AND r2.replay IS NOT NULL AND (r2.time_ms, r2.id) < (runs.time_ms, runs.id) LIMIT ?4)) >= ?4`).bind(course, sub, prevRow.run_id, GHOST_TOP))
  // - A replay kept for being among the 50 fastest pushes the 51st out, unless that one is someone's best.
  if (keep && inTop) stmts.push(db.prepare(`UPDATE runs SET replay = NULL WHERE id = (SELECT id FROM runs WHERE course = ?1 AND sub = ?2 AND replay IS NOT NULL ORDER BY time_ms, id LIMIT 1 OFFSET ?3)
      AND NOT EXISTS (SELECT 1 FROM pbs p WHERE p.course = ?1 AND p.sub = ?2 AND p.player = runs.player AND p.run_id = runs.id)`).bind(course, sub, GHOST_TOP))
  stmts.push(db.prepare(`SELECT p.time_ms AS pb, p.run_id AS pb_run, ${RANK('q', 'p', '?1', '?2')} AS rank,
      (SELECT total FROM boards WHERE course = ?1 AND sub = ?2) AS total
    FROM pbs p WHERE p.course = ?1 AND p.sub = ?2 AND p.player = ?3`).bind(course, sub, me.id))
  let r2: D1Result[]
  try { r2 = await db.batch(stmts) } catch (e) {
    // The token was used. The same finish sent again (a retry after a lost response) gets the first one's result;
    // anything else is refused. Either way no second run is stored.
    if (isUnique(e, 'runs.nonce')) return finishedBefore(db, me.id, claim, timeMs, m)
    throw e
  }
  track(m, r2)
  forgetBoard(course, sub)
  const runId = (r2[0].results[0] as { id: number }).id
  const out = r2[r2.length - 1].results[0] as { pb: number; pb_run: number; rank: number; total: number }
  return json({ runId, course, sub, timeMs, rank: out.rank, total: out.total, pb: out.pb, improved: out.pb_run === runId, ghostKept: keep })
}
async function finishedBefore(db: D1Database, player: string, claim: RunClaim, timeMs: number, m: Metrics): Promise<Response> {
  const r = await db.prepare(`SELECT r.id, r.player, r.time_ms, (r.replay IS NOT NULL) AS kept, p.time_ms AS pb, p.run_id AS pb_run, ${RANK('q', 'p', 'r.course', 'r.sub')} AS rank,
      (SELECT total FROM boards b WHERE b.course = r.course AND b.sub = r.sub) AS total
    FROM runs r LEFT JOIN pbs p ON p.course = r.course AND p.sub = r.sub AND p.player = r.player WHERE r.nonce = ?1`).bind(claim.n).all()
  track(m, r)
  const row = r.results[0] as { id: number; player: string; time_ms: number; kept: number; pb: number | null; pb_run: number | null; rank: number | null; total: number | null } | undefined
  if (!row || row.player !== player || row.time_ms !== timeMs) throw fail(409, 'token_used', 'this run token was already used')
  return json({ runId: row.id, course: claim.c, sub: claim.s, timeMs, rank: row.rank, total: row.total, pb: row.pb, improved: row.pb_run === row.id, ghostKept: !!row.kept, duplicate: true })
}
const boardRecount = (db: D1Database, course: string, sub: string) =>
  db.prepare('INSERT INTO boards (course, sub, total) SELECT ?1, ?2, COUNT(*) FROM pbs WHERE course = ?1 AND sub = ?2 ON CONFLICT (course, sub) DO UPDATE SET total = excluded.total').bind(course, sub)
const recountAll = (db: D1Database) => [db.prepare('DELETE FROM boards'), db.prepare('INSERT INTO boards (course, sub, total) SELECT course, sub, COUNT(*) FROM pbs WHERE 1 GROUP BY course, sub')]

// (The run's splits come from the run row the entry already joins for its ghost flag: no extra rows read.)
const ENTRY = `SELECT p.player, p.time_ms, p.at, p.run_id, p.ship, pl.name, pl.tag, (r.replay IS NOT NULL) AS ghost, r.splits
  FROM pbs p JOIN players pl ON pl.id = p.player LEFT JOIN runs r ON r.id = p.run_id`
interface EntryRow { player: string; time_ms: number; at: number; run_id: number; ship: string; name: string; tag: number; ghost: number; splits?: string | null; rank?: number }
const entry = (r: EntryRow, rank: number) => ({ rank, player: r.player, name: r.name, tag: r.tag, display: display(r.name, r.tag), timeMs: r.time_ms, ship: r.ship, at: r.at, runId: r.run_id, ghost: !!r.ghost, ...(r.splits ? { splits: r.splits } : {}) })
type Entry = ReturnType<typeof entry>
const boardTtl = (env: Bindings) => Math.max(0, Math.floor(Number(env.BOARD_CACHE_S ?? 15)) || 0)

// In-isolate memos of boards (top BOARD_MAX + total) and of around-views, for BOARD_CACHE_S. On workers.dev the
// Cache API does nothing, so without these every view was a D1 read. A finish or a moderation in this isolate drops
// what it changed; other isolates catch up within the TTL, as an edge cache would.
interface Memo<T> { exp: number; v: T }
const boardMemo = new Map<string, Memo<{ total: number; top: Entry[] }>>()
const aroundMemo = new Map<string, Memo<{ me: Entry | null; around: Entry[] | null }>>()
/** `since` boards: every entry of the window's board (a week of one course + format is small). */
const sinceMemo = new Map<string, Memo<Entry[]>>()
/** GET /v1/places: every board's total and record per format (shared), and one player's places per format. */
type Record1 = { timeMs: number; player: string; name: string; tag: number; display: string }
const recordMemo = new Map<string, Memo<{ course: string; total: number; record: Record1 | null }[]>>()
type Place = { course: string; timeMs: number; rank: number | null; ahead?: number }
const placeMemo = new Map<string, Memo<Place[]>>()
function memoGet<T>(map: Map<string, Memo<T>>, k: string, now: number): T | undefined {
  const e = map.get(k)
  if (e && e.exp > now) return e.v
  if (e) map.delete(k)
  return undefined
}
function memoPut<T>(map: Map<string, Memo<T>>, k: string, v: T, exp: number): void { if (map.size >= MEMO_MAX) map.clear(); map.set(k, { exp, v }) }
function forgetBoard(course: string, sub: string): void {
  const k = `${course}|${sub}`
  boardMemo.delete(k)
  for (const a of aroundMemo.keys()) if (a.startsWith(k + '|')) aroundMemo.delete(a)
  for (const a of sinceMemo.keys()) if (a.startsWith(k + '|')) sinceMemo.delete(a)
  // (The format's index: the board's record may have moved, and so may the places of everyone on it.)
  recordMemo.delete(sub)
  for (const a of placeMemo.keys()) if (a.endsWith('|' + sub)) placeMemo.delete(a)
}
function forgetAll(): void { boardMemo.clear(); aroundMemo.clear(); sinceMemo.clear(); recordMemo.clear(); placeMemo.clear() }

async function board(url: URL, course: string, env: Bindings, m: Metrics): Promise<Response> {
  if (!isCourse(course)) throw fail(404, 'course_unknown', 'unknown course')
  const sub = url.searchParams.get('sub') ?? 'race'
  if (!SUBS.has(sub)) throw fail(400, 'sub_unknown', 'sub must be race, trial or duel')
  const lim = Math.min(BOARD_MAX, Math.max(1, Math.floor(Number(url.searchParams.get('limit') ?? 10)) || 10))
  const around = url.searchParams.get('around')
  if (around !== null && !ID_RE.test(around)) throw fail(400, 'bad_request', 'around must be a player id')
  // span: entries either side of the around player (default 2).
  const spanQ = url.searchParams.get('span')
  const span = spanQ === null ? 2 : /^\d{1,2}$/.test(spanQ) ? Number(spanQ) : 0
  if (span < 1 || span > SPAN_MAX) throw fail(400, 'bad_request', `span must be 1-${SPAN_MAX}`)
  const sinceQ = url.searchParams.get('since')
  if (sinceQ !== null) {
    const since = Math.floor(Number(sinceQ) / 60_000) * 60_000
    if (!/^\d{1,15}$/.test(sinceQ) || !Number.isFinite(since) || since < Date.now() - SINCE_MAX) throw fail(400, 'bad_request', 'since must be a time in ms, at most 31 days ago')
    return boardSince(course, sub, since, lim, around, span, env, m)
  }
  const db = env.DB, ttl = boardTtl(env), now = Date.now(), key = `${course}|${sub}`
  let b = ttl ? memoGet(boardMemo, key, now) : undefined
  if (!b) {
    const res = await db.batch([
      db.prepare(`${ENTRY} WHERE p.course = ?1 AND p.sub = ?2 ORDER BY p.time_ms, p.at, p.player LIMIT ?3`).bind(course, sub, ttl ? BOARD_MAX : lim),
      db.prepare('SELECT total FROM boards WHERE course = ?1 AND sub = ?2').bind(course, sub),
    ])
    track(m, res)
    b = { top: (res[0].results as unknown as EntryRow[]).map((r, i) => entry(r, i + 1)), total: (res[1].results[0] as { total: number } | undefined)?.total ?? 0 }
    if (ttl) memoPut(boardMemo, key, b, now + ttl * 1000)
  }
  let a: { me: Entry | null; around: Entry[] | null } | undefined
  if (around) {
    const ak = `${key}|${around}|${span}`
    a = ttl ? memoGet(aroundMemo, ak, now) : undefined
    if (!a) {
      const i = b.top.findIndex((e) => e.player === around), whole = b.top.length >= b.total
      // From the top list when it holds the player and the `span` after (or is the whole board): no reads at all.
      if (i >= 0 && (i + span < b.top.length || whole)) a = { me: b.top[i], around: b.top.slice(Math.max(0, i - span), i + span + 1) }
      else if (i < 0 && whole) a = { me: null, around: null }
      else {
        // Index-only rank (pbs_rank), then `span` either side: reads ~ rank entries of the index + a few rows.
        const mine = '(SELECT time_ms, at, player FROM pbs WHERE course = ?1 AND sub = ?2 AND player = ?3)'
        const res = await db.batch([
          db.prepare(`SELECT m.*, ${RANK('q', 'm', '?1', '?2')} AS rank FROM (${ENTRY} WHERE p.course = ?1 AND p.sub = ?2 AND p.player = ?3) m`).bind(course, sub, around),
          db.prepare(`${ENTRY} WHERE p.course = ?1 AND p.sub = ?2 AND (p.time_ms, p.at, p.player) < ${mine} ORDER BY p.time_ms DESC, p.at DESC, p.player DESC LIMIT ?4`).bind(course, sub, around, span),
          db.prepare(`${ENTRY} WHERE p.course = ?1 AND p.sub = ?2 AND (p.time_ms, p.at, p.player) > ${mine} ORDER BY p.time_ms, p.at, p.player LIMIT ?4`).bind(course, sub, around, span),
        ])
        track(m, res)
        const mr = res[0].results[0] as EntryRow | undefined
        if (mr) {
          const rank = mr.rank!, me = entry(mr, rank)
          const before = (res[1].results as unknown as EntryRow[]).map((r, k) => entry(r, rank - 1 - k)).reverse()
          const after = (res[2].results as unknown as EntryRow[]).map((r, k) => entry(r, rank + 1 + k))
          a = { me, around: [...before, me, ...after] }
        } else a = { me: null, around: null }
      }
      if (ttl) memoPut(aroundMemo, ak, a, now + ttl * 1000)
    }
  }
  return json({ course, sub, total: b.total, top: b.top.slice(0, lim), me: a?.me ?? null, around: a?.around ?? null }, 200, ttl ? `public, max-age=${ttl}` : 'no-store')
}

/** A board of the bests set since a moment (this week): each player's fastest run of the course + format created since
 *  then (not banned), ranked as the all-time board is (time, then who set it first, then the player id). Read from the
 *  runs in the window (index runs_board), so it costs ~ one row per run in it; memoised like the boards. The entries'
 *  runId is that run's (ghost: whether it still holds a replay). */
async function boardSince(course: string, sub: string, since: number, lim: number, around: string | null, span: number, env: Bindings, m: Metrics): Promise<Response> {
  const db = env.DB, ttl = boardTtl(env), now = Date.now(), key = `${course}|${sub}|s${since}`
  let rows = ttl ? memoGet(sinceMemo, key, now) : undefined
  if (!rows) {
    // (SQLite: with one MIN() the bare columns come from that row — its created, id, ship and splits.)
    const res = await db.prepare(`WITH w AS (SELECT player, MIN(time_ms) AS time_ms, created AS at, id AS run_id, ship, splits FROM runs WHERE course = ?1 AND sub = ?2 AND created >= ?3 GROUP BY player)
      SELECT w.player, w.time_ms, w.at, w.run_id, w.ship, w.splits, pl.name, pl.tag, (SELECT r.replay IS NOT NULL FROM runs r WHERE r.id = w.run_id) AS ghost
      FROM w JOIN players pl ON pl.id = w.player WHERE pl.banned = 0 ORDER BY w.time_ms, w.at, w.player`).bind(course, sub, since).all()
    track(m, res)
    rows = (res.results as unknown as EntryRow[]).map((r, i) => entry(r, i + 1))
    if (ttl) memoPut(sinceMemo, key, rows, now + ttl * 1000)
  }
  const i = around ? rows.findIndex((e) => e.player === around) : -1
  const me = i >= 0 ? rows[i] : null
  return json({ course, sub, since, total: rows.length, top: rows.slice(0, lim), me, around: around ? (me ? rows.slice(Math.max(0, i - span), i + span + 1) : null) : null }, 200, ttl ? `public, max-age=${ttl}` : 'no-store')
}

/** Boards through the edge cache (on a custom domain; a no-op elsewhere is fine). Cached without CORS headers. */
async function cachedBoard(req: Request, url: URL, course: string, env: Bindings, ctx: ExecutionContext, m: Metrics): Promise<Response> {
  if (!boardTtl(env)) return board(url, course, env, m)
  const k = new URL(url.origin + url.pathname)
  for (const p of ['sub', 'limit', 'around', 'span']) { const v = url.searchParams.get(p); if (v !== null) k.searchParams.set(p, v) }
  // (since floored to the minute, as board() reads it: a minute's requests share one cache entry.)
  { const v = url.searchParams.get('since'); if (v !== null) k.searchParams.set('since', /^\d{1,15}$/.test(v) ? String(Math.floor(Number(v) / 60_000) * 60_000) : v) }
  const key = new Request(k.toString(), { method: 'GET' })
  const hit = await caches.default.match(key)
  if (hit) return new Response(hit.body, hit)
  const res = await board(url, course, env, m)
  if (res.status === 200 && req.method === 'GET') ctx.waitUntil(caches.default.put(key, res.clone()))
  return res
}

/** Every board of a format at a glance (the game's course index): each course with runners — its total and its record —
 *  and, with `player`, that player's place on each board they're on. Rows read: the records ~3 per board plus the boards
 *  table (memoised per format and shared by everyone: 0 on a repeat); the player's bests (an index entry each, every
 *  format); then per course they're on, the runners ahead of them counted through pbs_rank — at most PLACE_SCAN split
 *  over their courses (≤ PLACE_EACH each) — and where that runs out, the runners behind, as many: a place is exact
 *  within that many of either end of its board, else null with `ahead` (at least that many ahead). So a request reads
 *  at most ~2 × PLACE_SCAN + its bests + the records, however many courses or runners. */
async function places(url: URL, env: Bindings, m: Metrics): Promise<Response> {
  const sub = url.searchParams.get('sub') ?? 'race'
  if (!SUBS.has(sub)) throw fail(400, 'sub_unknown', 'sub must be race, trial or duel')
  const player = url.searchParams.get('player')
  if (player !== null && !ID_RE.test(player)) throw fail(400, 'bad_request', 'player must be a player id')
  const db = env.DB, ttl = boardTtl(env), now = Date.now()
  let boards = ttl ? memoGet(recordMemo, sub, now) : undefined
  if (!boards) {
    // (The record is the board's first in pbs_rank order — time, who set it first, the player id: one index entry.)
    const res = await db.prepare(`SELECT b.course, b.total, p.time_ms, p.player, pl.name, pl.tag FROM boards b
      LEFT JOIN pbs p ON p.course = b.course AND p.sub = b.sub AND p.player = (SELECT q.player FROM pbs q WHERE q.course = b.course AND q.sub = b.sub ORDER BY q.time_ms, q.at, q.player LIMIT 1)
      LEFT JOIN players pl ON pl.id = p.player WHERE b.sub = ?1 AND b.total > 0 ORDER BY b.course`).bind(sub).all<{ course: string; total: number; time_ms: number | null; player: string | null; name: string | null; tag: number | null }>()
    track(m, res)
    boards = res.results.filter((r) => isCourse(r.course)).map((r) => ({
      course: r.course, total: r.total,
      record: r.player && r.time_ms !== null && r.name !== null ? { timeMs: r.time_ms, player: r.player, name: r.name, tag: r.tag ?? 0, display: display(r.name, r.tag ?? 0) } : null,
    }))
    if (ttl) memoPut(recordMemo, sub, boards, now + ttl * 1000)
  }
  let mine: Place[] | null = null
  if (player) {
    const pk = `${player}|${sub}`
    mine = ttl ? memoGet(placeMemo, pk, now) ?? null : null
    if (!mine) {
      const pbs = await db.prepare('SELECT course, time_ms, at FROM pbs WHERE player = ?1 AND sub = ?2 ORDER BY course').bind(player, sub).all<{ course: string; time_ms: number; at: number }>()
      track(m, pbs)
      const rows = pbs.results.filter((r) => isCourse(r.course))
      const scan = Math.max(1, Math.floor(Number(env.PLACE_SCAN ?? PLACE_SCAN)) || PLACE_SCAN)
      const each = Math.max(1, Math.min(PLACE_EACH, Math.floor(scan / Math.max(1, rows.length))))
      // (The board's total read beside each count, in the same batch: rank from the foot is total − those behind.)
      const count = (dir: '<' | '>', list: typeof rows) => list.length ? db.batch(list.map((r) => db.prepare(`SELECT (SELECT COUNT(*) FROM (SELECT 1 FROM pbs WHERE course = ?1 AND sub = ?2 AND (time_ms, at, player) ${dir} (?3, ?4, ?5) LIMIT ?6)) AS n,
        ${dir === '>' ? '(SELECT total FROM boards WHERE course = ?1 AND sub = ?2)' : '0'} AS total`).bind(r.course, sub, r.time_ms, r.at, player, each))) : Promise.resolve([] as D1Result[])
      const ahead = await count('<', rows)
      track(m, ahead)
      const n = ahead.map((r) => (r.results[0] as { n: number }).n)
      // (Past the count ahead: from the other end — a newcomer's place near the foot of a long board is as exact.)
      const far = rows.filter((_, i) => n[i] >= each)
      const behind = await count('>', far)
      track(m, behind)
      const nb = new Map(far.map((r, i) => [r.course, behind[i].results[0] as { n: number; total: number | null }]))
      mine = rows.map((r, i) => {
        if (n[i] < each) return { course: r.course, timeMs: r.time_ms, rank: n[i] + 1 }
        const b = nb.get(r.course)!
        return b.n < each && b.total !== null ? { course: r.course, timeMs: r.time_ms, rank: b.total - b.n } : { course: r.course, timeMs: r.time_ms, rank: null, ahead: each }
      })
      if (ttl) memoPut(placeMemo, pk, mine, now + ttl * 1000)
    }
  }
  return json({ sub, player, boards, places: mine }, 200, ttl ? `public, max-age=${ttl}` : 'no-store')
}

async function ghost(id: string, env: Bindings, m: Metrics): Promise<Response> {
  if (!/^\d{1,15}$/.test(id)) throw fail(400, 'bad_request', 'run id must be a number')
  const res = await env.DB.prepare(`SELECT r.replay, r.course, r.sub, r.time_ms, r.player, r.ship FROM runs r JOIN players pl ON pl.id = r.player
    WHERE r.id = ?1 AND pl.banned = 0 AND r.replay IS NOT NULL`).bind(Number(id)).all<{ replay: ArrayBuffer | ArrayBufferView | number[]; course: string; sub: string; time_ms: number; player: string; ship: string }>()
  track(m, res)
  const row = res.results[0]
  if (!row) throw fail(404, 'ghost_not_found', 'no replay kept for this run')
  // (D1 may hand a BLOB over as bytes or as an array of numbers; either way one native copy, at most MAX_REPLAY long.)
  const r = row.replay
  const bytes = r instanceof ArrayBuffer ? new Uint8Array(r) : ArrayBuffer.isView(r) ? new Uint8Array(r.buffer, r.byteOffset, r.byteLength) : new Uint8Array(r)
  return new Response(bytes, {
    headers: {
      'Content-Type': 'application/octet-stream', 'Cache-Control': 'public, max-age=3600',
      'X-DBU-Course': row.course, 'X-DBU-Sub': row.sub, 'X-DBU-Time-Ms': String(row.time_ms), 'X-DBU-Player': row.player, 'X-DBU-Ship': row.ship,
    },
  })
}

async function history(url: URL, id: string, env: Bindings, m: Metrics): Promise<Response> {
  if (!ID_RE.test(id)) throw fail(404, 'not_found', 'no such player')
  const lim = Math.min(50, Math.max(1, Math.floor(Number(url.searchParams.get('limit') ?? 20)) || 20))
  const res = await env.DB.batch([
    env.DB.prepare('SELECT id, name, tag, created, banned FROM players WHERE id = ?1').bind(id),
    env.DB.prepare('SELECT id, course, sub, ship, time_ms, created, (replay IS NOT NULL) AS ghost FROM runs WHERE player = ?1 ORDER BY id DESC LIMIT ?2').bind(id, lim),
    env.DB.prepare('SELECT course, sub, time_ms, at, run_id, ship FROM pbs WHERE player = ?1').bind(id),
  ])
  track(m, res)
  const [p, runs, pbs] = res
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
  forgetAll()
  const pb = await db.prepare('SELECT time_ms, run_id FROM pbs WHERE course = ?1 AND sub = ?2 AND player = ?3').bind(run.course, run.sub, run.player).first<{ time_ms: number; run_id: number }>()
  return json({ deleted: run.id, player: run.player, course: run.course, sub: run.sub, pb: pb ? { timeMs: pb.time_ms, runId: pb.run_id } : null })
}

async function adminBan(req: Request, id: string, env: Bindings): Promise<Response> {
  if (!ID_RE.test(id)) throw fail(404, 'not_found', 'no such player')
  // (No body bans. A body that isn't JSON is refused: it used to be read as no body, so a garbled unban banned.)
  const body = await readJson(req, MAX_BODY, true)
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
  forgetAll()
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

async function route(req: Request, env: Bindings, ctx: ExecutionContext, mt: Metrics): Promise<Response> {
  const url = new URL(req.url)
  const p = url.pathname.split('/').filter(Boolean)
  const m = req.method
  if (p[0] !== 'v1') throw fail(404, 'not_found', 'no such endpoint')
  if ((m === 'GET' || m === 'HEAD') && p[1] !== 'health') await readLimit(req, env)
  const nope = () => fail(405, 'method_not_allowed', `${m} not allowed here`)
  switch (p[1]) {
    case 'health':
      if (p.length === 2) return json({ ok: true, courses: FLOORS.size })
      break
    case 'players':
      if (p.length === 2) { if (m === 'POST') return createPlayer(req, env); throw nope() }
      if (p[2] === 'me' && p.length === 3) {
        if (m === 'GET') { const me = await auth(req, env); return json(pub(me)) }
        if (m === 'PATCH') return renamePlayer(req, env)
        throw nope()
      }
      if (p[2] === 'me' && p[3] === 'achievements' && p.length === 4) { if (m === 'GET' || m === 'POST') return achievements(req, env); throw nope() }
      if (p.length === 4 && p[3] === 'history') { if (m === 'GET') return history(url, p[2], env, mt); throw nope() }
      if (p.length === 4 && p[3] === 'ban') { if (m === 'POST') { await requireAdmin(req, env); return adminBan(req, p[2], env) } throw nope() }
      break
    case 'runs':
      if (p[2] === 'start' && p.length === 3) { if (m === 'POST') return startRun(req, env); throw nope() }
      if (p[2] === 'finish' && p.length === 3) { if (m === 'POST') return finishRun(req, env, mt); throw nope() }
      if (p.length === 3) { if (m === 'DELETE') { await requireAdmin(req, env); return adminDeleteRun(p[2], env) } throw nope() }
      break
    case 'boards':
      if (p.length === 3) { if (m === 'GET') return cachedBoard(req, url, p[2], env, ctx, mt); throw nope() }
      break
    case 'ghosts':
      if (p.length === 3) { if (m === 'GET') return ghost(p[2], env, mt); throw nope() }
      break
    case 'places':
      if (p.length === 2) { if (m === 'GET') return places(url, env, mt); throw nope() }
      break
    case 'admin':
      if (p[2] === 'runs' && p.length === 3) { if (m === 'GET') { await requireAdmin(req, env); return adminRuns(url, env) } throw nope() }
      break
  }
  throw fail(404, 'not_found', 'no such endpoint')
}

const EXPOSE = 'Retry-After, X-DBU-Course, X-DBU-Sub, X-DBU-Time-Ms, X-DBU-Player, X-DBU-Ship, X-DBU-Rows-Read'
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
    const mt: Metrics = { rows: 0 }
    try { res = await route(req, env, ctx, mt) } catch (e) {
      if (e instanceof HttpError) res = e.response()
      else {
        // (No request data in the log: bodies carry tokens.)
        console.error('internal error:', e instanceof Error ? e.message : 'unknown')
        res = fail(500, 'internal', 'internal error').response()
      }
    }
    const out = withCors(res, origin)
    if (env.DEBUG_METRICS === '1') out.headers.set('X-DBU-Rows-Read', String(mt.rows))
    return out
  },
  /** Daily (wrangler.toml [triggers]): drop rate-limit windows older than two days, and runs older than RUN_KEEP_DAYS
   *  that are no one's personal best and hold no replay (history rows; the database stays far under D1's 500 MB). */
  async scheduled(_ev: ScheduledController, env: Bindings): Promise<void> {
    const now = Date.now(), keep = Math.max(0, Math.floor(Number(env.RUN_KEEP_DAYS ?? 180)) || 0)
    const stmts = [
      env.DB.prepare('DELETE FROM ratelimits WHERE win < ?1').bind(Math.floor(now / 1000) - 2 * 86400),
      // Replays beyond each board's 50 fastest that are no one's best (a finish trims only what it changed, so two at
      // once can leave one over). One pass over the kept replays.
      env.DB.prepare(`UPDATE runs SET replay = NULL WHERE id IN (SELECT w.id FROM (SELECT id, player, course, sub, ROW_NUMBER() OVER (PARTITION BY course, sub ORDER BY time_ms, id) AS k
          FROM runs WHERE replay IS NOT NULL) w WHERE w.k > ?1 AND NOT EXISTS (SELECT 1 FROM pbs p WHERE p.course = w.course AND p.sub = w.sub AND p.player = w.player AND p.run_id = w.id))`).bind(GHOST_TOP),
    ]
    // (Ids rise with time: the scan stops at the first run inside the window, so it reads only the old rows.)
    if (keep) stmts.push(env.DB.prepare(`DELETE FROM runs WHERE replay IS NULL
        AND id < COALESCE((SELECT id FROM runs WHERE created >= ?1 ORDER BY id LIMIT 1), (SELECT MAX(id) + 1 FROM runs), 0)
        AND NOT EXISTS (SELECT 1 FROM pbs p WHERE p.course = runs.course AND p.sub = runs.sub AND p.player = runs.player AND p.run_id = runs.id)`).bind(now - keep * 86_400_000))
    await env.DB.batch(stmts)
  },
} satisfies ExportedHandler<Bindings>
