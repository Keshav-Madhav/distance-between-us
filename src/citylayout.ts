// YAKOU (docs/YAKOU.md): the city's plan — one formula for the streets, run in JS (collisions, courses, placement)
// and GLSL (the street drawn on the ground, CITY_GLSL), and the buildings of each block, made on demand from the
// block's own seed. Everything repeats every REBASE (288 km = 80 cells), so a rebase changes nothing.
//
// The streets are a warped lattice: lines u = x − warpX(z) = i·CELL (running along z) and v = z − warpZ(x) = j·CELL
// (along x). Every 4th line is an avenue (1.6 km of carriageway), the rest streets (660 m). Their crossings are
// junctions, their corners cut round so a junction is a sweeping turn; the blocks between hold a few buildings each,
// sparse enough to drive and fly between (the user: "less noisy… wider streets and intersections… free driving").
import { REBASE } from './config'

export const CELL = 3600
/** Cells in the world's wrap (80). */
export const NC = Math.round(REBASE / CELL)
/** Half-widths of a carriageway (m): an avenue, a street; the walk beside either. */
export const AVE_HALF = 800, ST_HALF = 330, WALK = 90
const TAU = Math.PI * 2
// The warp: every period divides REBASE (the city repeats with the world). Gentle: the tightest bend ~20 km.
const WX: [number, number, number][] = [[1700, 96000, 0.6], [520, 32000, 2.1], [240, 14400, 4.0]]
const WZ: [number, number, number][] = [[1500, 72000, 1.3], [600, 36000, 5.2], [200, 16000, 0.7]]
const WX0 = WX.reduce((s, [a, , f]) => s + a * Math.sin(f), 0)
const WZ0 = WZ.reduce((s, [a, , f]) => s + a * Math.sin(f), 0)
/** How far the lines along z are pushed in x at z (0 at z = 0: avenue 0 runs through the origin). */
export function warpX(z: number): number {
  let s = -WX0
  for (let i = 0; i < 3; i++) { const w = WX[i]; s += w[0] * Math.sin((TAU * z) / w[1] + w[2]) }
  return s
}
export function warpXd(z: number): number {
  let s = 0
  for (let i = 0; i < 3; i++) { const w = WX[i]; s += w[0] * (TAU / w[1]) * Math.cos((TAU * z) / w[1] + w[2]) }
  return s
}
export function warpZ(x: number): number {
  let s = -WZ0
  for (let i = 0; i < 3; i++) { const w = WZ[i]; s += w[0] * Math.sin((TAU * x) / w[1] + w[2]) }
  return s
}
export function warpZd(x: number): number {
  let s = 0
  for (let i = 0; i < 3; i++) { const w = WZ[i]; s += w[0] * (TAU / w[1]) * Math.cos((TAU * x) / w[1] + w[2]) }
  return s
}
const mod = (a: number, n: number) => ((a % n) + n) % n
/** Line i's carriageway half-width (either family). */
export const lineHalf = (i: number): number => (mod(i, 4) === 0 ? AVE_HALF : ST_HALF)
/** The street coordinates of a point. */
export function uvOf(x: number, z: number, out: { u: number; v: number }): void { out.u = x - warpX(z); out.v = z - warpZ(x) }
/** A point at street coordinates (u, v): x = u + warpX(z), z = v + warpZ(x), solved by iteration (the warp is gentle). */
export function xzOf(u: number, v: number, out: { x: number; z: number }): void {
  let x = u, z = v
  for (let k = 0; k < 4; k++) { z = v + warpZ(x); x = u + warpX(z) }
  out.x = x; out.z = z
}

/** The districts (docs/YAKOU.md). */
export const District = { Downtown: 0, Old: 1, Bay: 2, Rain: 3 } as const
export type District = (typeof District)[keyof typeof District]
// (Seeds on the 80×80-cell torus; a block belongs to the nearest. Downtown round the origin: the first course.)
const SEEDS: [number, number, District][] = [[2, 6, District.Downtown], [42, 10, District.Old], [22, 46, District.Bay], [60, 54, District.Rain], [66, 22, District.Downtown], [14, 30, District.Rain], [46, 68, District.Old], [74, 76, District.Bay], [34, 32, District.Downtown], [54, 38, District.Bay]]
export function districtOf(i: number, j: number): District {
  let best = 1e9, d: District = District.Downtown
  const a = mod(i, NC), b = mod(j, NC)
  for (let s = 0; s < SEEDS.length; s++) {
    let dx = Math.abs(a - SEEDS[s][0]), dz = Math.abs(b - SEEDS[s][1])
    dx = Math.min(dx, NC - dx); dz = Math.min(dz, NC - dz)
    const q = dx * dx + dz * dz
    if (q < best) { best = q; d = SEEDS[s][2] }
  }
  return d
}

function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

/** A building part: a box standing on the ground or on the part below. Stride B: x, z (centre), hx, hz (half sizes
 *  in its own frame), yaw (about y, from +x toward +z… see boxLocal), y0, y1, seed, style, flags. */
export const B = 10
/** style: 0 a tower, 1 a podium/low block, 2 a crown (lit top). flags: bit 0 a screen on its street face. */
const blocks = new Map<number, Float32Array>()
const signSets = new Map<number, Float32Array>()
/** A sign: stride S — x, y, z (its centre), w, h, rx, rz (its width's direction), cell (the word, signs.png), style
 *  (0 neon letters on dark, 1 a lightbox, 2 a screen), seed, colour index, kind (0 on a wall, 1 a blade sticking out). */
export const S = 12
const keyOf = (i: number, j: number) => (i + 4096) * 8192 + (j + 4096)

// (Cut out of each block's corners, round each junction: avenue×avenue, avenue×street, street×street — the turn's
//  room; at 1.5 km the avenues lost their walls near every junction and the canyon read as an open plain.)
const cornerR = (a: number, b: number) => (a === AVE_HALF && b === AVE_HALF ? 760 : a === AVE_HALF || b === AVE_HALF ? 480 : 320)

/** The buildings of block (i, j) (the cell between lines i, i+1 and j, j+1), made once and kept. */
export function block(i: number, j: number): Float32Array {
  const k = keyOf(i, j)
  let b = blocks.get(k)
  if (b) return b
  if (blocks.size > 1200) { blocks.clear(); signSets.clear() }
  const m = makeBlock(i, j)
  blocks.set(k, m.b); signSets.set(k, m.s)
  return m.b
}
/** The signs of block (i, j). */
export function blockSigns(i: number, j: number): Float32Array {
  const k = keyOf(i, j)
  let s = signSets.get(k)
  if (!s) { block(i, j); s = signSets.get(k)! }
  return s
}

const TMPXZ = { x: 0, z: 0 }
// Kinds: 0 a podium (40–200 m), 1 a mid-rise (300–800), 2 a tower (1–2.5 km), 3 a landmark (3–5 km).
const heightOf = (kind: number, r: () => number) => (kind === 0 ? 40 + r() * 160 : kind === 1 ? 300 + r() * 500 : kind === 2 ? 1000 + Math.pow(r(), 1.3) * 1500 : 3000 + r() * 2000)
function makeBlock(i: number, j: number): { b: Float32Array; s: Float32Array } {
  const r = rng(mod(i, NC) * 977 + mod(j, NC) * 131 + 7)
  const hL = lineHalf(i), hR = lineHalf(i + 1), hB = lineHalf(j), hT = lineHalf(j + 1)
  // The buildable rect, in the block's own street coordinates (0…CELL).
  const u0 = hL + WALK + 40, u1 = CELL - hR - WALK - 40, v0 = hB + WALK + 40, v1 = CELL - hT - WALK - 40
  const corners: [number, number, number][] = [[0, 0, cornerR(hL, hB)], [CELL, 0, cornerR(hR, hB)], [0, CELL, cornerR(hL, hT)], [CELL, CELL, cornerR(hR, hT)]]
  const placed: number[] = [] // u, v, hu, hv
  const out: number[] = [], sg: number[] = []
  let mega = r() < 0.07
  const fits = (cu: number, cv: number, hu: number, hv: number, gap: number): boolean => {
    if (cu - hu < u0 - 1 || cu + hu > u1 + 1 || cv - hv < v0 - 1 || cv + hv > v1 + 1) return false
    for (const [cx, cz, rc] of corners) {
      const dx = Math.max(Math.abs(cu - cx) - hu, 0), dz = Math.max(Math.abs(cv - cz) - hv, 0)
      if (dx * dx + dz * dz < rc * rc) return false
    }
    for (let p = 0; p < placed.length; p += 4) if (Math.abs(cu - placed[p]) < hu + placed[p + 2] + gap && Math.abs(cv - placed[p + 1]) < hv + placed[p + 3] + gap) return false
    return true
  }
  const add = (cu: number, cv: number, hu: number, hv: number, kind: number, side = -1, ave = false) => {
    placed.push(cu, cv, hu, hv)
    const h = heightOf(kind, r)
    // Into the world: the centre through the warp, turned to follow the street along z there.
    xzOf(i * CELL + cu, j * CELL + cv, TMPXZ)
    const x = TMPXZ.x, z = TMPXZ.z, yaw = Math.atan(warpXd(z))
    out.push(x, z, hu, hv, yaw, 0, h, r(), kind === 0 ? 1 : 0, r() < 0.35 ? 1 : 0)
    if (side >= 0) signsOn(x, z, hu, hv, yaw, h, kind, side, ave)
    // Towers step back as they rise, and some wear a lit crown.
    if (kind >= 2) {
      let y = h, sx = hu, sz = hv
      const steps = kind === 3 ? 2 : r() < 0.55 ? 1 : 0
      for (let s = 0; s < steps; s++) {
        sx *= 0.62 + r() * 0.15; sz *= 0.62 + r() * 0.15
        const hh = h * (0.12 + r() * 0.18)
        out.push(x, z, sx, sz, yaw, y, y + hh, r(), 0, 0)
        y += hh
      }
      if (r() < 0.55) out.push(x, z, sx * 0.5, sz * 0.5, yaw, y, y + 40 + r() * 70, r(), 2, 0)
    }
  }
  // The signs on a building's face to the street (side: which edge of the block it stands on). Blade signs — the
  // vertical ones sticking out over the walk, often stacked in a column — face along the street (you read them
  // coming); wall signs and billboards lie flat on the face, 4 m out.
  function signsOn(x: number, z: number, hu: number, hv: number, yaw: number, h: number, kind: number, side: number, ave: boolean): void {
    const c = Math.cos(yaw), s = Math.sin(yaw)
    // The building's own axes in the world: local x → (c, −s), local z → (s, c).
    const ax = side < 2, sgn = side === 0 || side === 2 ? -1 : 1
    const nx = ax ? sgn * c : sgn * s, nz = ax ? -sgn * s : sgn * c
    const tx = ax ? s : c, tz = ax ? c : -s
    const half = ax ? hv : hu, depth = ax ? hu : hv
    const fx = x + nx * depth, fz = z + nz * depth
    const top = kind === 0 ? h * 0.85 : Math.min(h * 0.55, 950)
    const per = (k: number) => Math.round(((2 * half) / 100) * k * (0.5 + r()))
    const sty = () => { const u = r(); return u < 0.58 ? 0 : u < 0.86 ? 1 : 2 }
    const nb = per(ave ? 1.1 : 0.55)
    for (let q = 0; q < nb; q++) {
      const w = 22 + r() * 34, a = (r() * 2 - 1) * (half - 20)
      let y = 14 + Math.pow(r(), 1.8) * top * 0.6
      const stack = 1 + Math.floor(Math.pow(r(), 2) * 3.4)
      for (let k = 0; k < stack && y < top; k++) {
        const hh = 70 + r() * 190
        sg.push(fx + nx * (w / 2 + 3) + tx * a, y + hh / 2, fz + nz * (w / 2 + 3) + tz * a, w, hh, nx, nz, Math.floor(r() * 16), sty(), r(), Math.floor(r() * 9), 1)
        y += hh + 8 + r() * 30
      }
    }
    const nw = per(ave ? 0.6 : 0.35)
    for (let q = 0; q < nw; q++) {
      const vert = r() < 0.5
      const w = vert ? 50 + r() * 60 : Math.min(2 * half - 30, 160 + r() * 280), hh = vert ? 170 + r() * 330 : 50 + r() * 90
      if (w < 40 || hh > top) continue
      const a = (r() * 2 - 1) * Math.max(0, half - w / 2 - 12)
      const y = 26 + hh / 2 + Math.pow(r(), 1.5) * Math.max(0, Math.min(h * 0.6, 1300) - hh - 26)
      sg.push(fx + nx * 4 + tx * a, y, fz + nz * 4 + tz * a, w, hh, tx, tz, vert ? Math.floor(r() * 16) : 16 + Math.floor(r() * 8), sty(), r(), Math.floor(r() * 9), 0)
    }
  }
  // A few blocks are open: a plaza with a low hall or two (room to drive round, and to breathe).
  if (r() < 0.08) {
    for (let t = 0; t < 12 && placed.length < 8; t++) {
      const hu = 130 + r() * 170, hv = 130 + r() * 170
      const cu = u0 + hu + r() * (u1 - u0 - 2 * hu), cv = v0 + hv + r() * (v1 - v0 - 2 * hv)
      if (fits(cu, cv, hu, hv, 300)) add(cu, cv, hu, hv, 0)
    }
    return { b: new Float32Array(out), s: new Float32Array(0) }
  }
  // The street walls: along each side of the block, a run of buildings with gaps between — tall where the side is an
  // avenue (its canyon), lower and broken where it is a street.
  const sides: [number, boolean][] = [[0, hL === AVE_HALF], [1, hR === AVE_HALF], [2, hB === AVE_HALF], [3, hT === AVE_HALF]]
  for (const [side, ave] of sides) {
    const along = side < 2 ? [v0, v1] : [u0, u1]
    let a = along[0] + r() * 120
    while (a < along[1] - 150) {
      const len = ave ? 200 + r() * 260 : 180 + r() * 220, depth = ave ? 200 + r() * 200 : 170 + r() * 180
      const roll = r()
      const kind = ave ? (mega && roll < 0.35 ? 3 : roll < 0.62 ? 2 : roll < 0.9 ? 1 : 0) : roll < 0.35 ? 1 : roll < 0.75 ? 0 : 2
      const hl = len / 2, hd = depth / 2
      const ca = a + hl
      // (The side's face on the block's edge: a street wall.)
      const [cu, cv, hu, hv] = side === 0 ? [u0 + hd, ca, hd, hl] : side === 1 ? [u1 - hd, ca, hd, hl] : side === 2 ? [ca, v0 + hd, hl, hd] : [ca, v1 - hd, hl, hd]
      if ((ave || r() < 0.55) && fits(cu, cv, hu, hv, ave ? 110 : 160)) {
        add(cu, cv, hu, hv, kind === 3 && mega ? 3 : kind === 3 ? 2 : kind, side, ave)
        if (kind === 3) mega = false
      }
      a += len + (ave ? 110 + r() * 260 : 200 + r() * 400)
    }
  }
  // Inside: one or two, sparse (room to fly between).
  const inner = Math.floor(r() * 3)
  for (let t = 0, n = 0; t < 20 && n < inner; t++) {
    const kind = r() < 0.5 ? 1 : r() < 0.7 ? 2 : 0
    const hu = 110 + r() * 140, hv = 110 + r() * 140
    const cu = u0 + hu + r() * (u1 - u0 - 2 * hu), cv = v0 + hv + r() * (v1 - v0 - 2 * hv)
    if (fits(cu, cv, hu, hv, 260)) { add(cu, cv, hu, hv, kind); n++ }
  }
  return { b: new Float32Array(out), s: new Float32Array(sg) }
}

// ---------- queries (collisions, flight, placement) ----------

const UV = { u: 0, v: 0 }
/** Calls f(b, o) for every part within `range` (m) of (x, z) — over the blocks round it. */
function eachNear(x: number, z: number, range: number, f: (b: Float32Array, o: number) => void): void {
  uvOf(x, z, UV)
  const i0 = Math.floor((UV.u - range) / CELL), i1 = Math.floor((UV.u + range) / CELL)
  const j0 = Math.floor((UV.v - range) / CELL), j1 = Math.floor((UV.v + range) / CELL)
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const b = block(i, j)
    for (let o = 0; o < b.length; o += B) f(b, o)
  }
}

/** A point in a part's own frame: local x along its yaw's axis, local z across. */
export function boxLocal(b: Float32Array, o: number, x: number, z: number, out: { x: number; z: number }): void {
  const c = Math.cos(b[o + 4]), s = Math.sin(b[o + 4]), dx = x - b[o], dz = z - b[o + 1]
  out.x = dx * c - dz * s; out.z = dx * s + dz * c
}

const LOC = { x: 0, z: 0 }
/** Distance (m) from (x, z) to the part's footprint (0 inside). */
export function boxDist(b: Float32Array, o: number, x: number, z: number): number {
  boxLocal(b, o, x, z, LOC)
  const ex = Math.max(Math.abs(LOC.x) - b[o + 2], 0), ez = Math.max(Math.abs(LOC.z) - b[o + 3], 0)
  return Math.sqrt(ex * ex + ez * ez)
}

const BIG = 20000
export interface CityObstacle { x: number; z: number; cr: number; big: boolean; wall?: boolean; fixedI?: number }
/** Building faces within `range` of (x, z) at height y, as World.near's obstacles: each face a huge circle tangent to
 *  it at the nearest point (the gorge's walls do the same) — solid, and you glance along it. */
export function cityNear(x: number, z: number, y: number, range: number, out: CityObstacle[], n: number): number {
  eachNear(x, z, range + 10, (b, o) => {
    if (y > b[o + 6] - 1 || y < b[o + 5] - 30) return
    boxLocal(b, o, x, z, LOC)
    const hx = b[o + 2], hz = b[o + 3]
    let nx: number, nz: number, d: number
    const ex = Math.abs(LOC.x) - hx, ez = Math.abs(LOC.z) - hz
    if (ex <= 0 && ez <= 0) {
      // Inside: out through the nearer face.
      if (ex > ez) { nx = Math.sign(LOC.x) || 1; nz = 0; d = ex } else { nx = 0; nz = Math.sign(LOC.z) || 1; d = ez }
    } else {
      const qx = Math.max(ex, 0) * (Math.sign(LOC.x) || 1), qz = Math.max(ez, 0) * (Math.sign(LOC.z) || 1)
      d = Math.hypot(qx, qz)
      if (d > range) return
      nx = qx / d; nz = qz / d
    }
    // Back to the world: the face's outward normal, and the circle's centre BIG behind the nearest point.
    const c = Math.cos(b[o + 4]), s = Math.sin(b[o + 4])
    const wx = nx * c + nz * s, wz = -nx * s + nz * c
    let ob = out[n]
    if (!ob) out[n] = ob = { x: 0, z: 0, cr: 0, big: false }
    ob.big = false; ob.wall = true; ob.fixedI = -1
    ob.x = x - wx * (d + BIG); ob.z = z - wz * (d + BIG); ob.cr = BIG
    n++
  })
  return n
}

/** The highest roof within r of (x, z) (0 if none): flight and the hunt's drones keep over it. */
export function cityTop(x: number, z: number, r: number): number {
  let top = 0
  eachNear(x, z, r, (b, o) => { if (b[o + 6] > top && boxDist(b, o, x, z) < r) top = b[o + 6] })
  return top
}

/** The ground under (x, z) for something at height y: a roof it is over (and not under), else the street. */
export function citySurface(x: number, z: number, y: number): number {
  let top = 0
  eachNear(x, z, 1, (b, o) => {
    const t = b[o + 6]
    if (t > top && t <= y + 4 && boxDist(b, o, x, z) <= 0) top = t
  })
  return top
}

/** Buildings round (cx, cz) whose roofs are over minTop: x, z, reach, top for each (World.standingAround). */
export function cityStanding(cx: number, cz: number, range: number, out: number[], minTop: number): void {
  eachNear(cx, cz, range, (b, o) => {
    if (b[o + 6] <= minTop || b[o + 5] > 1) return
    const reach = Math.hypot(b[o + 2], b[o + 3])
    if (Math.max(Math.abs(b[o] - cx), Math.abs(b[o + 1] - cz)) < range + reach) out.push(b[o], b[o + 1], reach, b[o + 6])
  })
}

/** How far (m) (x, z) is inside a carriageway (positive) or out of it (negative): the open road. */
export function roadMargin(x: number, z: number): number {
  uvOf(x, z, UV)
  const i = Math.round(UV.u / CELL), j = Math.round(UV.v / CELL)
  return Math.max(lineHalf(i) - Math.abs(UV.u - i * CELL), lineHalf(j) - Math.abs(UV.v - j * CELL))
}

// ---------- GLSL: the same streets, for the ground's shader ----------
const g = (a: number) => a.toFixed(6)
const glslWarp = (name: string, W: [number, number, number][], w0: number) =>
  `float ${name}(float t) { return ${W.map(([a, p, f]) => `${g(a)} * sin(${g(TAU / p)} * t + ${g(f)})`).join(' + ')} - ${g(w0)}; }`
export const CITY_GLSL = /* glsl */ `
const float CITY_CELL = ${g(CELL)};
const float AVE_HALF = ${g(AVE_HALF)};
const float ST_HALF = ${g(ST_HALF)};
const float CITY_WALK = ${g(WALK)};
${glslWarp('cityWarpX', WX, WX0)}
${glslWarp('cityWarpZ', WZ, WZ0)}
float cityLineHalf(float i) { return mod(i, 4.0) < 0.5 ? AVE_HALF : ST_HALF; }
float cityH(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float cityN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(cityH(i), cityH(i + vec2(1.0, 0.0)), f.x), mix(cityH(i + vec2(0.0, 1.0)), cityH(i + 1.0), f.x), f.y); }
// The city's light as seen from above (px: a pixel's footprint, m): each stretch of street between two junctions lit
// its own way (some dark), the avenues brightest and whitest, the blocks dark but for the specks of their towers; the
// districts' hues over tens of km. Shared by the ground seen from high up (src/world.ts) and the planet below
// (src/space.ts), so the one becomes the other unseen.
vec3 cityAbove(vec2 xz, float px) {
  float u = xz.x - cityWarpX(xz.y), v = xz.y - cityWarpZ(xz.x);
  float iu = floor(u / CITY_CELL + 0.5), iv = floor(v / CITY_CELL + 0.5);
  float du = abs(u - CITY_CELL * iu), dv = abs(v - CITY_CELL * iv);
  float lu = cityLineHalf(iu), lv = cityLineHalf(iv);
  float su = cityH(vec2(iu, floor(v / CITY_CELL)) + 3.1), sv = cityH(vec2(floor(u / CITY_CELL), iv) + 17.0);
  bool au = mod(iu, 4.0) < 0.5, av = mod(iv, 4.0) < 0.5;
  float bu = au ? 0.75 + 0.5 * su : su * su * 0.8, bv = av ? 0.75 + 0.5 * sv : sv * sv * 0.8;
  float onU = smoothstep(lu + px, lu - px, du), onV = smoothstep(lv + px, lv - px, dv);
  float st = max(onU * bu, onV * bv);
  vec2 bc = floor(xz / 420.0);
  float speck = step(0.8, cityH(bc + 5.0)) * (1.0 - smoothstep(55.0 - px * 0.2, 55.0 + px, length(xz - (bc + 0.5) * 420.0)));
  // (Once a street is under a pixel: its mean.)
  float lineK = 1.0 - smoothstep(px * 0.5, px * 2.0, 660.0);
  st = mix(0.25, max(st, speck * 0.6), lineK);
  float dens = smoothstep(0.3, 0.75, cityN(xz * 0.0000021 + 4.0) * 0.7 + cityN(xz * 0.000013 + 1.0) * 0.3);
  // (Districts hundreds of km across: at tens of km the hues made a camouflage of the whole ground.)
  vec3 hue = mix(vec3(1.0, 0.5, 0.22), mix(vec3(1.0, 0.2, 0.65), vec3(0.2, 0.75, 1.0), smoothstep(0.45, 0.6, cityN(xz * 0.0000032 + 2.0))), smoothstep(0.4, 0.6, cityN(xz * 0.0000009 + 9.0)));
  vec3 lc = mix(hue, vec3(1.0, 0.86, 0.7), 0.4 * step(0.7, max(bu * onU * (au ? 1.0 : 0.0), bv * onV * (av ? 1.0 : 0.0))));
  // (The blocks nearly black: from up there the eye adapts to a dark world, and a dim fill came up as colour.)
  return lc * (0.006 + 0.3 * st) * (0.45 + 0.8 * dens);
}
`
