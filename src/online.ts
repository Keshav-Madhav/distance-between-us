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
// it: a 40 s run is ~2-5 KB. decodeReplay gives back main.ts's ReplayFile shape (steps: number[][]), so a downloaded
// ghost plays through the same path as a loaded replay file.

export type Sub = 'race' | 'trial' | 'duel'
export interface OnlinePlayer { id: string; name: string; tag: number; display: string; created?: number }
export interface BoardEntry { rank: number; player: string; name: string; tag: number; display: string; timeMs: number; ship: string; at: number; runId: number; ghost: boolean }
export interface Board { course: string; sub: Sub; total: number; top: BoardEntry[]; me: BoardEntry | null; around: BoardEntry[] | null }
export interface RunTicket { runToken: string; expiresAt: number }
export interface FinishResult { runId: number; course: string; sub: Sub; timeMs: number; rank: number; total: number; pb: number; improved: boolean; ghostKept: boolean }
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
  /** The server's error code (time_too_fast, rate_limited, token_expired, …), or network / bad_response. */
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

// ── the stored identity ─────────────────────────────────────────────────────────────────────────────────────────────

const K_ID = 'dbu-online-id', K_TOKEN = 'dbu-online-token', K_NAME = 'dbu-online-name'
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
export function forgetPlayer(): void { put(K_ID, null); put(K_TOKEN, null); put(K_NAME, null) }

// ── requests ────────────────────────────────────────────────────────────────────────────────────────────────────────

async function call<T>(method: string, path: string, body?: unknown, auth = false): Promise<T> {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (auth) { const c = creds()!; headers.Authorization = `Bearer ${c.id}:${c.token}` }
  let res: Response
  try { res = await fetch(api + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }) } catch { throw new OnlineError('network', 0, 'the online service is unreachable') }
  if (!res.ok) {
    let e: { code?: string; message?: string; retryAfter?: number } | undefined
    try { e = ((await res.json()) as { error?: typeof e }).error } catch { /* not JSON */ }
    throw new OnlineError(e?.code ?? `http_${res.status}`, res.status, e?.message ?? res.statusText, e?.retryAfter)
  }
  try { return (await res.json()) as T } catch { throw new OnlineError('bad_response', res.status, 'the server sent something unreadable') }
}

/** Makes this browser's anonymous player (and remembers it). Name: 2–16 characters; a taken name gets a #1234 tag. */
export async function createPlayer(name: string): Promise<OnlinePlayer | null> {
  if (!api) return null
  const r = await call<OnlinePlayer & { token: string }>('POST', '/v1/players', { name })
  put(K_ID, r.id); put(K_TOKEN, r.token); put(K_NAME, r.display)
  return { id: r.id, name: r.name, tag: r.tag, display: r.display, created: r.created }
}
/** The stored player as the server knows it (checks the token still works). */
export async function me(): Promise<OnlinePlayer | null> {
  if (!api || !creds()) return null
  const r = await call<OnlinePlayer>('GET', '/v1/players/me', undefined, true)
  put(K_NAME, r.display)
  return r
}
export async function rename(name: string): Promise<OnlinePlayer | null> {
  if (!api || !creds()) return null
  const r = await call<OnlinePlayer>('PATCH', '/v1/players/me', { name }, true)
  put(K_NAME, r.display)
  return r
}

/** Call when the race begins (at the countdown, not after GO): the server times the run from here. Valid 30 min. */
export async function startRun(course: string, sub: Sub, ship: string): Promise<RunTicket | null> {
  if (!api || !creds()) return null
  return call<RunTicket>('POST', '/v1/runs/start', { course, sub, ship }, true)
}
/** Call at the finish: the run's time (ms, as the game shows it, penalties in) and its input tape for the ghost. */
export async function finishRun(runToken: string, timeMs: number, tape?: ReplayTape | null, meta?: { rivals?: string | number; assist?: number; engine?: string; v?: string }): Promise<FinishResult | null> {
  if (!api || !creds()) return null
  const replay = tape ? toBase64(await encodeReplay(tape)) : undefined
  return call<FinishResult>('POST', '/v1/runs/finish', { runToken, timeMs: Math.round(timeMs), replay, meta }, true)
}

/** A course's board: the top `limit` (≤ 50) and, with `around` (true = you, or a player id), the entries round them. */
export async function board(course: string, opts: { sub?: Sub; limit?: number; around?: boolean | string } = {}): Promise<Board | null> {
  if (!api) return null
  const q = new URLSearchParams({ sub: opts.sub ?? 'race', limit: String(opts.limit ?? 10) })
  const around = opts.around === true ? creds()?.id : opts.around || undefined
  if (around) q.set('around', around)
  return call<Board>('GET', `/v1/boards/${encodeURIComponent(course)}?${q}`)
}
/** A run's ghost (kept for personal bests and each board's 50 fastest), decoded; null if offline or not kept. */
export async function ghost(runId: number): Promise<GhostReplay | null> {
  if (!api) return null
  let res: Response
  try { res = await fetch(`${api}/v1/ghosts/${runId}`) } catch { throw new OnlineError('network', 0, 'the online service is unreachable') }
  if (res.status === 404) return null
  if (!res.ok) throw new OnlineError(`http_${res.status}`, res.status, res.statusText)
  return decodeReplay(new Uint8Array(await res.arrayBuffer()))
}
/** A player's recent runs and personal bests (default: yours). */
export async function history(playerId?: string, limit = 20): Promise<History | null> {
  const id = playerId ?? creds()?.id
  if (!api || !id) return null
  return call<History>('GET', `/v1/players/${encodeURIComponent(id)}/history?limit=${limit}`)
}
export async function achievements(): Promise<Achievement[] | null> {
  if (!api || !creds()) return null
  return (await call<{ achievements: Achievement[] }>('GET', '/v1/players/me/achievements', undefined, true)).achievements
}
/** Reports unlocks (client-side, unverified; up to 50 ids a call). */
export async function unlockAchievements(ids: string[]): Promise<{ added: number; achievements: Achievement[] } | null> {
  if (!api || !creds() || !ids.length) return null
  return call<{ added: number; achievements: Achievement[] }>('POST', '/v1/players/me/achievements', { ids }, true)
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

/** Packs a run's inputs (and gzips them where the browser can). */
export async function encodeReplay(tape: ReplayTape): Promise<Uint8Array> {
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
