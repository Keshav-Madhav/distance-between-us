// The online boards' client (server/: a Cloudflare Worker + D1 — server/README.md). Inert unless the build sets
// VITE_DBU_API (the Worker's URL): without it every call returns null at once, no request is made, and the game plays
// exactly as offline. Nothing imports this yet (the online UI will).
//
// Identity: an anonymous player — an id and a random token, kept in localStorage (dbu-online-*); the server stores only
// the token's hash. A run: startRun() when the race begins (the countdown) → a signed run token; finishRun() at the
// finish with the time and the input tape. The server checks the token, the real time elapsed and the course's floor.
//
// Replays: the run's input tape (main.ts inputRec: 3 numbers a sim step — steer/turn, strafe/pitch, button bits) packed
// as 'DBU1' + a small JSON header + byte-shuffled float32 planes, then gzip (CompressionStream) where the browser has
// it: ~200 bytes a second of analog steering at most (measured: SPRINT's 115 s autopilot run 23 KB), less on keys.
// decodeReplay gives back main.ts's ReplayFile shape (steps: number[][]), so a downloaded ghost plays through the same
// path as a loaded replay file.
//
// Nothing here throws: every call resolves to its result or to null (offline, refused, unreachable, timed out after
// 9 s, a garbled reply); lastError() says why. Safe to call from the game loop without a try.

export type Sub = 'race' | 'trial' | 'duel'
export interface OnlinePlayer { id: string; name: string; tag: number; display: string; created?: number }
export interface BoardEntry { rank: number; player: string; name: string; tag: number; display: string; timeMs: number; ship: string; at: number; runId: number; ghost: boolean }
export interface Board { course: string; sub: Sub; total: number; top: BoardEntry[]; me: BoardEntry | null; around: BoardEntry[] | null }
export interface RunTicket { runToken: string; expiresAt: number }
/** duplicate: this run was already stored (a retried finish); the result is the stored run's. */
export interface FinishResult { runId: number; course: string; sub: Sub; timeMs: number; rank: number; total: number; pb: number; improved: boolean; ghostKept: boolean; duplicate?: boolean }
export interface HistoryRun { id: number; course: string; sub: Sub; ship: string; timeMs: number; created: number; ghost: boolean }
export interface History { player: OnlinePlayer; runs: HistoryRun[]; pbs: { course: string; sub: Sub; timeMs: number; at: number; runId: number; ship: string }[] }
export interface Achievement { id: string; at: number }
/** What a replay carries besides its inputs (main.ts ReplayFile's fields). */
export interface ReplayInfo { course: string; sub?: Sub; rivals?: string; assist?: number; engine?: string; countdown?: boolean; grid?: number; time?: number | null }
/** A run's inputs to send: 3 numbers a step, flat (inputRec / a Float32Array) or as ReplayFile steps. */
export interface ReplayTape extends ReplayInfo { steps: ArrayLike<number> | number[][] }
/** A decoded ghost: main.ts's ReplayFile (play it with playReplay), plus the inputs flat. */
export interface GhostReplay extends ReplayInfo { game: 'dbu-inputs'; v: 1; steps: number[][]; flat: Float32Array }

export class OnlineError extends Error {
  /** The server's error code (time_too_fast, rate_limited, token_expired, …), or network / timeout / bad_response /
   *  already_submitted / no_player / client. */
  code: string
  status: number
  retryAfter?: number
  constructor(code: string, status: number, message: string, retryAfter?: number) {
    super(message)
    this.code = code
    this.status = status
    this.retryAfter = retryAfter
  }
}

let api = (((import.meta.env as ImportMetaEnv | undefined)?.VITE_DBU_API as string | undefined) ?? '').trim().replace(/\/+$/, '')
/** True when the build points at a server (VITE_DBU_API). */
export function onlineEnabled(): boolean { return api !== '' }
/** Tools and tests only: point this module at a server (the game itself reads VITE_DBU_API). */
export function setApiBase(url: string | null): void { api = (url ?? '').trim().replace(/\/+$/, '') }

// Every call below resolves — to its result, or to null when offline, when the server refuses, or when anything at all
// goes wrong (no network, a stalled connection, a 500, a garbled reply): nothing here ever throws into the game.
// Why the last call failed is kept for the UI: lastError().
let lastErr: OnlineError | null = null
/** Why the last online call returned null (null after a success). */
export function lastError(): OnlineError | null { return lastErr }
async function safe<T>(f: () => Promise<T | null>): Promise<T | null> {
  try {
    const v = await f()
    lastErr = null
    return v
  } catch (e) {
    lastErr = e instanceof OnlineError ? e : new OnlineError('client', 0, e instanceof Error ? e.message : String(e))
    return null
  }
}

// ── the stored identity ─────────────────────────────────────────────────────────────────────────────────────────────

const K_ID = 'dbu-online-id', K_TOKEN = 'dbu-online-token', K_NAME = 'dbu-online-name', K_BASE = 'dbu-online-base'
const mem = new Map<string, string>()
function get(k: string): string | null { try { return localStorage.getItem(k) } catch { return mem.get(k) ?? null } }
function put(k: string, v: string | null): void {
  try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v) } catch { if (v === null) mem.delete(k); else mem.set(k, v) }
}
function creds(): { id: string; token: string } | null {
  const id = get(K_ID), token = get(K_TOKEN)
  return id && token ? { id, token } : null
}
/** This browser's online player (id and last known display name), or null if none was made yet. */
export function storedPlayer(): { id: string; display: string } | null {
  const id = get(K_ID)
  return id && get(K_TOKEN) ? { id, display: get(K_NAME) ?? '' } : null
}
/** Drop this browser's online identity (the player stays on the server; without the token nobody can use it). */
export function forgetPlayer(): void { put(K_ID, null); put(K_TOKEN, null); put(K_NAME, null); put(K_BASE, null) }

// ── requests ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** A request gives up after this long (a stalled connection would otherwise hang the call forever). */
const TIMEOUT_MS = 9000
/** A finish lost to the network or a 5xx is sent once more after this long. */
const RETRY_MS = 1500
function timeoutSignal(): AbortSignal | undefined {
  try {
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(TIMEOUT_MS)
    const c = new AbortController()
    setTimeout(() => c.abort(), TIMEOUT_MS)
    return c.signal
  } catch { return undefined }
}
const failed = (e: unknown) => (e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')
  ? new OnlineError('timeout', 0, 'the online service did not answer in time')
  : new OnlineError('network', 0, 'the online service is unreachable'))

async function call<T>(method: string, path: string, body?: unknown, auth = false): Promise<T> {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (auth) {
    const c = creds()
    if (!c) throw new OnlineError('no_player', 0, 'no online player on this browser')
    headers.Authorization = `Bearer ${c.id}:${c.token}`
  }
  let res: Response
  try { res = await fetch(api + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: timeoutSignal() }) } catch (e) { throw failed(e) }
  if (!res.ok) {
    let e: { code?: string; message?: string; retryAfter?: number } | undefined
    try { e = ((await res.json()) as { error?: typeof e }).error } catch { /* not JSON */ }
    // The server no longer knows this player (or the token is wrong): forget it; the next call that needs a player
    // makes a new one under the same name (ensurePlayer).
    if (res.status === 401 && auth) { put(K_ID, null); put(K_TOKEN, null) }
    throw new OnlineError(typeof e?.code === 'string' ? e.code : `http_${res.status}`, res.status, typeof e?.message === 'string' ? e.message : res.statusText, typeof e?.retryAfter === 'number' ? e.retryAfter : undefined)
  }
  let v: unknown
  try { v = await res.json() } catch { throw new OnlineError('bad_response', res.status, 'the server sent something unreadable') }
  if (!v || typeof v !== 'object') throw new OnlineError('bad_response', res.status, 'the server sent something unreadable')
  return v as T
}

async function makePlayer(name: string): Promise<OnlinePlayer> {
  const r = await call<OnlinePlayer & { token: string }>('POST', '/v1/players', { name })
  if (typeof r.id !== 'string' || typeof r.token !== 'string') throw new OnlineError('bad_response', 201, 'the server sent something unreadable')
  put(K_ID, r.id); put(K_TOKEN, r.token); put(K_NAME, r.display); put(K_BASE, r.name)
  return { id: r.id, name: r.name, tag: r.tag, display: r.display, created: r.created }
}
let remaking: Promise<OnlinePlayer> | null = null
/** A player to act as: the stored one, or — if the server forgot it (a 401) — a new one under the same name. */
async function ensurePlayer(): Promise<boolean> {
  if (creds()) return true
  const base = get(K_BASE)
  if (!base) return false
  remaking ??= makePlayer(base).finally(() => { remaking = null })
  await remaking
  return true
}

/** Makes this browser's anonymous player (and remembers it). Name: 2–16 characters; a taken name gets a #1234 tag. */
export async function createPlayer(name: string): Promise<OnlinePlayer | null> {
  return safe(async () => (api ? makePlayer(name) : null))
}
/** The stored player as the server knows it (checks the token still works). */
export async function me(): Promise<OnlinePlayer | null> {
  return safe(async () => {
    if (!api || !(await ensurePlayer())) return null
    const r = await call<OnlinePlayer>('GET', '/v1/players/me', undefined, true)
    put(K_NAME, r.display)
    return r
  })
}
export async function rename(name: string): Promise<OnlinePlayer | null> {
  return safe(async () => {
    if (!api || !(await ensurePlayer())) return null
    const r = await call<OnlinePlayer>('PATCH', '/v1/players/me', { name }, true)
    put(K_NAME, r.display); put(K_BASE, r.name)
    return r
  })
}

/** Call when the race begins (at the countdown, not after GO): the server times the run from here. Valid 30 min. */
export async function startRun(course: string, sub: Sub, ship: string): Promise<RunTicket | null> {
  return safe(async () => {
    if (!api || !(await ensurePlayer())) return null
    return call<RunTicket>('POST', '/v1/runs/start', { course, sub, ship }, true)
  })
}
/** Replays the server takes (as sent, gzip'd) and steps a tape may hold unpacked (server/src/index.ts MAX_REPLAY,
 *  MAX_TAPE): a bigger one is left out, and the run still counts. */
const MAX_REPLAY = 64 * 1024
const MAX_STEPS = 43_000
/** Call at the finish: the run's time (ms, as the game shows it, penalties in) and its input tape for the ghost.
 *  A finish lost to the network or a server error is sent once more; if the first one did arrive, the server answers
 *  the second with the first's result (duplicate: true). A replay the server refuses is dropped and the run sent
 *  without it. */
export async function finishRun(runToken: string, timeMs: number, tape?: ReplayTape | null, meta?: { rivals?: string | number; assist?: number; engine?: string; v?: string }): Promise<FinishResult | null> {
  return safe(async () => {
    if (!api || !creds()) return null
    let replay: string | undefined
    if (tape) {
      try {
        const b = tape.steps.length / (Array.isArray((tape.steps as number[][])[0]) ? 1 : 3) <= MAX_STEPS ? await encodeReplay(tape) : null
        if (b && b.length <= MAX_REPLAY) replay = toBase64(b)
      } catch { /* sent without its replay */ }
    }
    const send = () => call<FinishResult>('POST', '/v1/runs/finish', { runToken, timeMs: Math.round(timeMs), replay, meta }, true)
    let retried = false
    for (;;) {
      try { return await send() } catch (e) {
        if (!(e instanceof OnlineError)) throw e
        if (replay !== undefined && (e.code === 'replay_invalid' || e.code === 'replay_too_large' || e.code === 'payload_too_large')) { replay = undefined; continue }
        if (retried && e.code === 'token_used') throw new OnlineError('already_submitted', 409, 'this run was already submitted')
        const transient = e.code === 'network' || e.code === 'timeout' || e.code === 'bad_response' || e.status >= 500
        if (retried || !transient) throw e
        retried = true
        await new Promise((r) => setTimeout(r, RETRY_MS))
      }
    }
  })
}

/** A course's board: the top `limit` (≤ 20) and, with `around` (true = you, or a player id), the entries round them. */
export async function board(course: string, opts: { sub?: Sub; limit?: number; around?: boolean | string } = {}): Promise<Board | null> {
  return safe(async () => {
    if (!api) return null
    const q = new URLSearchParams({ sub: opts.sub ?? 'race', limit: String(opts.limit ?? 10) })
    const around = opts.around === true ? creds()?.id : opts.around || undefined
    if (around) q.set('around', around)
    return call<Board>('GET', `/v1/boards/${encodeURIComponent(course)}?${q}`)
  })
}
/** A run's ghost (kept for personal bests and each board's 50 fastest), decoded; null if offline or not kept. */
export async function ghost(runId: number): Promise<GhostReplay | null> {
  return safe(async () => {
    if (!api) return null
    let res: Response
    try { res = await fetch(`${api}/v1/ghosts/${encodeURIComponent(String(runId))}`, { signal: timeoutSignal() }) } catch (e) { throw failed(e) }
    if (res.status === 404) return null
    if (!res.ok) throw new OnlineError(`http_${res.status}`, res.status, res.statusText)
    let bytes: Uint8Array
    try { bytes = new Uint8Array(await res.arrayBuffer()) } catch (e) { throw failed(e) }
    const g = await decodeReplay(bytes)
    if (!g) throw new OnlineError('bad_response', res.status, 'the ghost is not a replay')
    return g
  })
}
/** A player's recent runs and personal bests (default: yours). */
export async function history(playerId?: string, limit = 20): Promise<History | null> {
  return safe(async () => {
    const id = playerId ?? creds()?.id
    if (!api || !id) return null
    return call<History>('GET', `/v1/players/${encodeURIComponent(id)}/history?limit=${limit}`)
  })
}
export async function achievements(): Promise<Achievement[] | null> {
  return safe(async () => {
    if (!api || !(await ensurePlayer())) return null
    return (await call<{ achievements: Achievement[] }>('GET', '/v1/players/me/achievements', undefined, true)).achievements ?? null
  })
}
/** Reports unlocks (client-side, unverified; up to 50 ids a call). */
export async function unlockAchievements(ids: string[]): Promise<{ added: number; achievements: Achievement[] } | null> {
  return safe(async () => {
    if (!api || !ids.length || !(await ensurePlayer())) return null
    return call<{ added: number; achievements: Achievement[] }>('POST', '/v1/players/me/achievements', { ids }, true)
  })
}

// ── the replay format ───────────────────────────────────────────────────────────────────────────────────────────────
// 'DBU1' · u16 header length · header JSON (ReplayInfo + n steps + f: 1 if the button plane is bytes) · plane 0 (n
// float32: steer / turn) · plane 1 (n float32: strafe / pitch) · plane 2 (n bytes of button bits, or n float32). Float
// planes are byte-shuffled (all first bytes, then all second bytes, …): steady inputs repeat, and gzip finds them.
// Float32 is lossless here: main.ts plays every replay from a Float32Array.

const MAGIC = [0x44, 0x42, 0x55, 0x31] // 'DBU1'
const MAX_TAPE = 4 << 20

function flatten(steps: ArrayLike<number> | number[][]): Float32Array {
  if (steps.length && Array.isArray((steps as number[][])[0])) {
    const s = steps as number[][], out = new Float32Array(s.length * 3)
    for (let i = 0; i < s.length; i++) { out[i * 3] = s[i][0]; out[i * 3 + 1] = s[i][1]; out[i * 3 + 2] = s[i][2] }
    return out
  }
  const a = steps as ArrayLike<number>
  return Float32Array.from({ length: a.length - (a.length % 3) }, (_, i) => a[i])
}

/** Packs a run's inputs (and gzips them where the browser can); null if they can't be packed. */
export async function encodeReplay(tape: ReplayTape): Promise<Uint8Array | null> {
  try { return await encode(tape) } catch { return null }
}
async function encode(tape: ReplayTape): Promise<Uint8Array> {
  const flat = flatten(tape.steps), n = flat.length / 3
  let bytesFlags = true
  for (let i = 0; i < n; i++) { const f = flat[i * 3 + 2]; if (!(Number.isInteger(f) && f >= 0 && f <= 255)) { bytesFlags = false; break } }
  const info: Record<string, unknown> = { course: tape.course, sub: tape.sub, rivals: tape.rivals, assist: tape.assist, engine: tape.engine, countdown: tape.countdown, grid: tape.grid, time: tape.time, n, f: bytesFlags ? 1 : 0 }
  const head = new TextEncoder().encode(JSON.stringify(info))
  const size = 6 + head.length + n * 8 + n * (bytesFlags ? 1 : 4)
  const out = new Uint8Array(size), dv = new DataView(out.buffer)
  out.set(MAGIC, 0); dv.setUint16(4, head.length, true); out.set(head, 6)
  let o = 6 + head.length
  const scratch = new DataView(new ArrayBuffer(4))
  const floatPlane = (col: number) => {
    for (let i = 0; i < n; i++) {
      scratch.setFloat32(0, flat[i * 3 + col], true)
      for (let k = 0; k < 4; k++) out[o + k * n + i] = scratch.getUint8(k)
    }
    o += n * 4
  }
  floatPlane(0); floatPlane(1)
  if (bytesFlags) { for (let i = 0; i < n; i++) out[o + i] = flat[i * 3 + 2]; o += n } else floatPlane(2)
  return gzip(out)
}

/** Unpacks a replay (gzip'd or raw) into main.ts's ReplayFile shape; null if it isn't one. */
export async function decodeReplay(bytes: Uint8Array): Promise<GhostReplay | null> {
  try { return await decode(bytes) } catch { return null }
}
async function decode(bytes: Uint8Array): Promise<GhostReplay | null> {
  let b = bytes
  if (b.length > 2 && b[0] === 0x1f && b[1] === 0x8b) { const u = await gunzip(b); if (!u) return null; b = u }
  if (b.length < 6 || MAGIC.some((m, i) => b[i] !== m)) return null
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength), hl = dv.getUint16(4, true)
  let info: ReplayInfo & { n?: number; f?: number }
  try { info = JSON.parse(new TextDecoder().decode(b.subarray(6, 6 + hl))) } catch { return null }
  const n = info.n
  if (typeof info.course !== 'string' || typeof n !== 'number' || !Number.isInteger(n) || n < 2) return null
  let o = 6 + hl
  if (b.length !== o + n * 8 + n * (info.f ? 1 : 4)) return null
  const flat = new Float32Array(n * 3), scratch = new DataView(new ArrayBuffer(4))
  const floatPlane = (col: number) => {
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 4; k++) scratch.setUint8(k, b[o + k * n + i])
      flat[i * 3 + col] = scratch.getFloat32(0, true)
    }
    o += n * 4
  }
  floatPlane(0); floatPlane(1)
  if (info.f) { for (let i = 0; i < n; i++) flat[i * 3 + 2] = b[o + i] } else floatPlane(2)
  if (!flat.every(Number.isFinite)) return null
  const steps: number[][] = []
  for (let i = 0; i < n; i++) steps.push([flat[i * 3], flat[i * 3 + 1], flat[i * 3 + 2]])
  const { course, sub, rivals, assist, engine, countdown, grid, time } = info
  return { game: 'dbu-inputs', v: 1, course, sub, rivals, assist, engine, countdown, grid, time, steps, flat }
}

async function gzip(b: Uint8Array): Promise<Uint8Array> {
  if (typeof CompressionStream === 'undefined') return b
  try {
    const s = new Blob([b as BlobPart]).stream().pipeThrough(new CompressionStream('gzip'))
    return new Uint8Array(await new Response(s).arrayBuffer())
  } catch { return b }
}
/** Gunzips, refusing anything that inflates past MAX_TAPE (a hostile file). */
async function gunzip(b: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null
  try {
    const reader = new Blob([b as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip')).getReader()
    const parts: Uint8Array[] = []
    let total = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.length
      if (total > MAX_TAPE) { void reader.cancel(); return null }
      parts.push(value)
    }
    const out = new Uint8Array(total)
    let o = 0
    for (const p of parts) { out.set(p, o); o += p.length }
    return out
  } catch { return null }
}
function toBase64(b: Uint8Array): string {
  let s = ''
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000))
  return btoa(s)
}
