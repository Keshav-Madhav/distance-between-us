// The rivals of free roam (docs/RIVALS.md): every world has pilots who live there whether you're around or not.
// The world is cut into cells; each cell's pilots — crews and loners — are drawn from a seed of the cell, with routes
// through its ground, and go round them by the wall clock: where a pilot is is a function of the time, nothing to
// simulate far off (a traffic system). Each is out only part of the time. Near you a pool of real crafts takes the
// nearest few and flies them along (src/main.ts pilotsStep).
// The user, 2026-12-14: "not one, but multiple rivals like just going about exist, not always there, but you can find
// them going about randomly, like no mans sky or traffic systems".

export type Crew = 'courier' | 'wanderer' | 'convoy' | 'scout' | 'legend'
// (18 km: at 24 km, a few pilots a cell left the nearest one out usually 6–7 km off — empty skies.)
export const CELL = 18000

/** A deterministic random stream from a seed (mulberry32). */
function rng(seed: number): () => number {
  let s = seed >>> 0 || 1
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const hash2 = (a: number, b: number, c: number) => (Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663) ^ Math.imul(c | 0, 83492791)) >>> 0

const FIRST = ['ASH', 'BRIO', 'CALLO', 'DESH', 'ECHO', 'FENN', 'GALE', 'HALO', 'IKKO', 'JUNO', 'KAI', 'LUMEN', 'MARRO', 'NIX', 'ODA', 'PIKE', 'QUILL', 'RAVI', 'SOL', 'TAMA', 'UMBER', 'VELO', 'WREN', 'XAN', 'YUKI', 'ZEPH', 'ARLO', 'BEX', 'CRUZ', 'DOVE', 'EMBER', 'FROST', 'GRIT', 'HAZE', 'ISLA', 'JETT', 'KESTO', 'LARK', 'MOSS', 'NOVA', 'ONYX', 'PALE', 'RIFT', 'SABLE', 'TOR', 'VANE', 'WISP']
const CREW_WORD: Record<Crew, string> = { courier: 'COURIER', wanderer: 'WANDERER', convoy: 'CONVOY', scout: 'SCOUT', legend: 'THE LEGEND' }
export const crewWord = (c: Crew): string => CREW_WORD[c]

/** A closed loop through a few points, smoothed (Catmull-Rom), as a polyline with its lengths. */
export class Route {
  readonly x: Float32Array; readonly z: Float32Array; readonly cum: Float32Array
  readonly length: number
  constructor(pts: [number, number][], per = 10) {
    const n = pts.length, m = n * per
    this.x = new Float32Array(m + 1); this.z = new Float32Array(m + 1); this.cum = new Float32Array(m + 1)
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n]
      for (let k = 0; k < per; k++) {
        const t = k / per, t2 = t * t, t3 = t2 * t, j = i * per + k
        this.x[j] = 0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3)
        this.z[j] = 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
      }
    }
    this.x[m] = this.x[0]; this.z[m] = this.z[0]
    for (let j = 1; j <= m; j++) this.cum[j] = this.cum[j - 1] + Math.hypot(this.x[j] - this.x[j - 1], this.z[j] - this.z[j - 1])
    this.length = this.cum[m]
  }
  /** The place `s` metres round (wrapping), into `o`: x, z, the way along (hx, hz) and how hard it turns (1/m, signed). */
  at(s: number, o: { x: number; z: number; hx: number; hz: number; curv: number }): void {
    const L = this.length, c = this.cum
    s = ((s % L) + L) % L
    let lo = 0, hi = c.length - 1
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (c[mid] <= s) lo = mid; else hi = mid }
    const seg = c[hi] - c[lo] || 1, f = (s - c[lo]) / seg
    o.x = this.x[lo] + (this.x[hi] - this.x[lo]) * f; o.z = this.z[lo] + (this.z[hi] - this.z[lo]) * f
    const dx = this.x[hi] - this.x[lo], dz = this.z[hi] - this.z[lo], dl = Math.hypot(dx, dz) || 1
    o.hx = dx / dl; o.hz = dz / dl
    // (The turn from the next segment's heading against this one's.)
    const n2 = hi + 1 < c.length ? hi + 1 : 1, ex = this.x[n2] - this.x[hi], ez = this.z[n2] - this.z[hi], el = Math.hypot(ex, ez) || 1
    const cross = (dx * ez - dz * ex) / (dl * el), seg2 = (seg + el) / 2
    o.curv = cross / Math.max(1, seg2)
  }
}

export interface Pilot {
  id: string
  name: string
  crew: Crew
  model: number
  paint: { body: number; trim: number; number: string }
  route: Route
  /** Metres round its route at the epoch; its speed (m/s). */
  phase: number
  speed: number
  /** In the air (and how high over the ground), or on it. */
  air: boolean
  agl: number
  /** Out for `on` seconds of every `cycle` (by the wall clock), from `at`. */
  cycle: number; on: number; at: number
  /** In a crew: its place behind and beside the leader's line (m), and the leader. */
  back: number; side: number
}

const PAINTS: [number, number][] = [[0xe8ecf0, 0xff5a14], [0x1d2330, 0x3ec1ff], [0xf2d24a, 0x1a1a1a], [0x8a1f2c, 0xf0e6d8], [0x2e6b3a, 0xe8d36a], [0x5a2a7a, 0xff8ad8], [0xd8d2c4, 0x2a6cff], [0x202020, 0xff3030], [0xffffff, 0x18b07a], [0x3a3f48, 0xffb020]]

/** The pilots of one cell (by its whole-cell coordinates), drawn from its seed. `seed`: the world's. */
export function cellPilots(cx: number, cz: number, seed: number, models: number, water: (x: number, z: number) => boolean): Pilot[] {
  const R = rng(hash2(cx, cz, seed)), out: Pilot[] = []
  const ox = cx * CELL, oz = cz * CELL
  const name = () => FIRST[Math.floor(R() * FIRST.length)] + (R() < 0.25 ? '-' + (2 + Math.floor(R() * 8)) : '')
  const paint = () => { const p = PAINTS[Math.floor(R() * PAINTS.length)]; return { body: p[0], trim: p[1], number: String(10 + Math.floor(R() * 89)) } }
  // A loop of `n` points round (x, z) within `r` m, kept off water (a few tries each).
  const loop = (x: number, z: number, r: number, n: number): [number, number][] => {
    const pts: [number, number][] = []
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (R() - 0.5) * 0.9
      let px = x, pz = z
      for (let tr = 0; tr < 4; tr++) { const rr = r * (0.45 + R() * 0.55); px = x + Math.cos(a) * rr; pz = z + Math.sin(a) * rr; if (!water(px, pz)) break }
      pts.push([px, pz])
    }
    return pts
  }
  const sched = (busy: number) => { const cycle = 300 + R() * 600; return { cycle, on: cycle * busy, at: R() * cycle } }
  let k = 0
  const add = (p: Omit<Pilot, 'id'>) => out.push({ ...p, id: `${cx},${cz},${k++}` })
  const cxm = ox + CELL * (0.25 + R() * 0.5), czm = oz + CELL * (0.25 + R() * 0.5)
  // Couriers: one or two on a long fast loop across the cell.
  const nC = 1 + (R() < 0.5 ? 1 : 0)
  for (let i = 0; i < nC; i++) {
    const route = new Route(loop(cxm, czm, CELL * 0.45, 5 + Math.floor(R() * 3)))
    add({ name: name(), crew: 'courier', model: Math.floor(R() * models), paint: paint(), route, phase: R() * route.length, speed: 340 * (3.5 + R() * 2.5), air: false, agl: 3, ...sched(0.55), back: 0, side: 0 })
  }
  // Wanderers: alone, slow, meandering; some in the air.
  const nW = 2 + Math.floor(R() * 3)
  for (let i = 0; i < nW; i++) {
    const air = R() < 0.4
    const route = new Route(loop(ox + R() * CELL, oz + R() * CELL, 4000 + R() * 6000, 4 + Math.floor(R() * 3)))
    add({ name: name(), crew: 'wanderer', model: Math.floor(R() * models), paint: paint(), route, phase: R() * route.length, speed: 340 * (air ? 1.5 + R() * 2 : 1 + R() * 1.6), air, agl: air ? 300 + R() * 900 : 3, ...sched(0.6), back: 0, side: 0 })
  }
  // A convoy, in some cells: a column of three to five on a long loop, the same livery, kept in formation.
  if (R() < 0.6) {
    const route = new Route(loop(cxm, czm, CELL * 0.4, 6), 14)
    const n = 3 + Math.floor(R() * 3), ph = R() * route.length, sp = 340 * (1.4 + R() * 0.8), pt = paint(), model = Math.floor(R() * models), s = sched(0.5), nm = name()
    for (let i = 0; i < n; i++) add({ name: i === 0 ? nm : `${nm} ${i + 1}`, crew: 'convoy', model, paint: pt, route, phase: ph, speed: sp, air: false, agl: 3, ...s, back: i * 45, side: i === 0 ? 0 : (i % 2 ? 1 : -1) * 16 })
  }
  // A scout, in a few: up high, far out, slow circles.
  if (R() < 0.5) {
    const route = new Route(loop(ox + R() * CELL, oz + R() * CELL, 2500 + R() * 2500, 5))
    add({ name: name(), crew: 'scout', model: Math.floor(R() * models), paint: paint(), route, phase: R() * route.length, speed: 340 * (0.9 + R()), air: true, agl: 1200 + R() * 1500, ...sched(0.7), back: 0, side: 0 })
  }
  // The Legend: one in ~30 cells, golden, out rarely, impossibly fast.
  if (R() < 0.02) {
    const route = new Route(loop(cxm, czm, CELL * 0.48, 7))
    add({ name: 'THE LEGEND', crew: 'legend', model: Math.floor(R() * models), paint: { body: 0xf4d26a, trim: 0xfff4c8, number: '00' }, route, phase: R() * route.length, speed: 340 * 11, air: false, agl: 3, ...sched(0.15), back: 0, side: 0 })
  }
  return out
}

export interface Where { x: number; z: number; hx: number; hz: number; curv: number; out: boolean }
const _w = { x: 0, z: 0, hx: 0, hz: 0, curv: 0 }
/** Where pilot `p` is at wall-clock `t` (s): absolute x, z, its way, its turn; `out` false while it's away. */
export function pilotAt(p: Pilot, t: number, o: Where): Where {
  o.out = ((t - p.at) % p.cycle + p.cycle) % p.cycle < p.on
  p.route.at(p.phase + t * p.speed - p.back, _w)
  o.hx = _w.hx; o.hz = _w.hz; o.curv = _w.curv
  // (A crew's place: beside the leader's line — to the right of its way is (hz, −hx).)
  o.x = _w.x + _w.hz * p.side; o.z = _w.z - _w.hx * p.side
  return o
}

/** The pilots of the cells round (x, z) (absolute), cached by cell. */
export class PilotWorld {
  private cache = new Map<string, Pilot[]>()
  constructor(private seed: number, private models: number, private water: (x: number, z: number) => boolean) {}
  near(x: number, z: number, out: Pilot[]): Pilot[] {
    out.length = 0
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL)
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const key = `${cx + i},${cz + j}`
      let ps = this.cache.get(key)
      if (!ps) { ps = cellPilots(cx + i, cz + j, this.seed, this.models, this.water); this.cache.set(key, ps); if (this.cache.size > 64) this.cache.delete(this.cache.keys().next().value!) }
      for (const p of ps) out.push(p)
    }
    return out
  }
}
