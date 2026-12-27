// YAKOU (docs/YAKOU.md): the city's plan — one formula for the streets, run in JS (collisions, courses, placement)
// and GLSL (the street drawn on the ground, CITY_GLSL), and the buildings of each block, made on demand from the
// block's own seed. Everything repeats every REBASE (288 km = 80 cells), so a rebase changes nothing.
//
// The streets are a warped lattice: lines u = x − warpX(z) = i·CELL (running along z) and v = z − warpZ(x) = j·CELL
// (along x). Every 4th line is an avenue (1.6 km of carriageway), the rest streets (660 m). Their crossings are
// junctions, their corners cut round so a junction is a sweeping turn; the blocks between hold a few buildings each,
// sparse enough to drive and fly between (the user: "less noisy… wider streets and intersections… free driving").
import { REBASE } from './config'

// (Half the scale it was — the player, 2026-12-06: "a space ship would realistically be 2 lanes wide, let's not go that
//  far, but currently a ship is 1/2 a lane… it'll help speed show more". Blocks are still laid out at their design size
//  and built at K of it: see makeBlock.)
export const CELL = 1800
/** Cells in the world's wrap (80). */
export const NC = Math.round(REBASE / CELL)
/** Half-widths of a carriageway (m): an avenue, a street; the walk beside either. */
// (Avenues 1.2 km, streets 220 m — the player: "it feels like 50–60 km/h, not 1,100… definitely a scale issue": the
//  streets were 1.6 km and 660 m, the walls ~900 m off; closer walls, the road's own surface and things overhead read as
//  the speed it is.)
export const AVE_HALF = 300, ST_HALF = 55, WALK = 30
/** The city's scale against its design (blocks 3.6 km, avenues 1.2 km, lanes 40 m): every block is laid out in design
 *  metres and built at K of them. */
const K = 0.5
/** K, for the city's shaders: they draw in design metres (src/cityview.ts), so windows, signs and lanterns scale with the
 *  buildings. */
export const CITY_K = K
const CD = CELL / K, AH = AVE_HALF / K, SH = ST_HALF / K, WK = WALK / K
const lh = (i: number): number => lineHalf(i) / K
/** SKYWAY's junctions (cells): see SKY_JS. */
const SKY_JS_: [number, number][] = [[24, 24], [40, 24], [40, 40], [24, 40]]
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
export const District = { Downtown: 0, Old: 1, Bay: 2, Rain: 3, Shrine: 4 } as const
export type District = (typeof District)[keyof typeof District]
// The districts sit round seeds on the 80×80-cell torus, a block belonging to the nearest (docs/YAKOU.md). Placed
// so NEON CANYON's corridor (avenue 0, cells 0–26) is all downtown; each district ~100 km across, two of each.
// (In cells: twice the numbers they were at the old scale — the same places in metres.)
const SEEDS: [number, number, District][] = [[0, 24, District.Downtown], [80, 104, District.Downtown], [48, 8, District.Old], [128, 80, District.Old], [116, 20, District.Bay], [36, 92, District.Bay], [60, 52, District.Rain], [144, 132, District.Rain]]
/** The district at a point in cell units (u / CELL, v / CELL): the nearest seed's, the next one's, and how far in
 *  (0 on the border — half and half — to 1 over ~1.2 cells in). */
export function districtAtCells(cu: number, cv: number, out: { d1: District; d2: District; t: number }): void {
  let b1 = 1e9, b2 = 1e9
  out.d1 = District.Downtown; out.d2 = District.Downtown
  const a = mod(cu, NC), b = mod(cv, NC)
  for (let s = 0; s < SEEDS.length; s++) {
    let dx = Math.abs(a - SEEDS[s][0]), dz = Math.abs(b - SEEDS[s][1])
    dx = Math.min(dx, NC - dx); dz = Math.min(dz, NC - dz)
    const q = Math.sqrt(dx * dx + dz * dz)
    if (q < b1) { b2 = b1; out.d2 = out.d1; b1 = q; out.d1 = SEEDS[s][2] } else if (q < b2) { b2 = q; out.d2 = SEEDS[s][2] }
  }
  const x = Math.min(1, Math.max(0, (b2 - b1) / 2.4))
  out.t = out.d1 === out.d2 ? 1 : x * x * (3 - 2 * x)
  // The shrine hills: round, over the rest (blended over ±2.4 cells at their edge).
  const dh = hillCells(cu, cv)
  if (dh < HILL_R) { const y = Math.min(1, (HILL_R - dh) / 2.4); out.d2 = out.d1; out.d1 = District.Shrine; out.t = y * y * (3 - 2 * y) }
  else if (dh < HILL_R + 2.4) { const y = (dh - HILL_R) / 2.4; out.d2 = District.Shrine; out.t = Math.min(out.t, y * y * (3 - 2 * y)) }
}
/** Shrine hills (docs/YAKOU.md; the player picked them from the inspiration page, 2026-12-06): the city's only high
 *  ground — round districts over the rest, each a wooded hill HILL_H high, its torii tunnels down the avenues. Centres in
 *  cells (on an avenue, so one runs over each summit); radius in cells. */
export const HILLS: [number, number][] = [[28, 8], [104, 140]]
export const HILL_R = 12, HILL_H = 200, HILL_W = 13000
/** A hill's height at r m from its summit: a broad smooth dome, offset so it comes down to nothing at its district's
 *  edge. (No ridges, and no steeper: raced over at Mach 6–9, any crest sharper than this threw the field into the air —
 *  v²·curvature must stay near g; this one floats you a little over the top.) */
const HILL_E = Math.exp(-((HILL_R * CELL / HILL_W) ** 2))
export function hillProfile(r: number): number {
  return r >= HILL_R * CELL ? 0 : (HILL_H * (Math.exp(-((r / HILL_W) ** 2)) - HILL_E)) / (1 - HILL_E)
}
/** Distance (cells) from (cu, cv) to the nearest hill's centre, through the wrap. */
function hillCells(cu: number, cv: number): number {
  let best = 1e9
  for (const [hx, hz] of HILLS) {
    let dx = Math.abs(mod(cu, NC) - hx), dz = Math.abs(mod(cv, NC) - hz)
    dx = Math.min(dx, NC - dx); dz = Math.min(dz, NC - dz)
    best = Math.min(best, Math.sqrt(dx * dx + dz * dz))
  }
  return best
}
/** A street's half-width (m) as the ground paints it at street point (u, v) (CITY_GLSL's cityGround): on a shrine hill a
 *  street narrows to a 24 m footpath, an avenue to its 180 m tunnel — eased in across ±0.7 cells of the hill's edge. */
export function shrinePathHalf(u: number, v: number, half: number, ave: boolean): number {
  const dh = hillCells(u / CELL, v / CELL)
  const w = 1 - sm01((dh - (HILL_R - 2.4)) / 4.8), sK = sm01((w - 0.35) / 0.3)
  return half + ((ave ? 90 : 12) - half) * sK
}
const UVH = { u: 0, v: 0 }
/** The hills' height at (x, z): a broad rounded hill, ridged, falling to nothing at its district's edge. */
export function hillH(x: number, z: number): number {
  uvOf(x, z, UVH)
  const r = hillCells(UVH.u / CELL, UVH.v / CELL) * CELL
  return r >= HILL_R * CELL ? 0 : hillProfile(r) + hillKnoll(UVH.u, UVH.v, r)
}
/** Its knolls: between the avenues the hill heaves up in wooded mounds (to KNOLL_H), steep, the avenues — the torii
 *  tunnels, the races — left in cuttings at the dome's own smooth height (the critics: "it doesn't read as a hill";
 *  the race can't take a steeper one at Mach 7). Fading out toward the hill's edge. */
export const KNOLL_H = 260
const sm01 = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t) }
function hillKnoll(u: number, v: number, r: number): number {
  const R = HILL_R * CELL, env = 1 - sm01((r - 0.5 * R) / (0.42 * R))
  if (env <= 0) return 0
  const A = 4 * CELL, du = Math.abs(u - A * Math.round(u / A)), dv = Math.abs(v - A * Math.round(v / A))
  return KNOLL_H * env * sm01((Math.min(du, dv) - AVE_HALF - 30) / 650) * (0.72 + 0.28 * Math.sin(u / 900 + 1.3) * Math.sin(v / 1150 + 0.4))
}
const DA = { d1: District.Downtown as District, d2: District.Downtown as District, t: 1 }
/** Block (i, j)'s district (its centre's). */
export function districtOf(i: number, j: number): District { districtAtCells(i + 0.5, j + 0.5, DA); return DA.d1 }
/** At a world point (the camera's: the haze's tint, the rain). */
export function districtAt(x: number, z: number, out: { d1: District; d2: District; t: number }): void {
  uvOf(x, z, UV0)
  districtAtCells(UV0.u / CELL, UV0.v / CELL, out)
}
const UV0 = { u: 0, v: 0 }

function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

/** A building part: a box standing on the ground or on the part below. Stride B: x, z (centre), hx, hz (half sizes
 *  in its own frame), yaw (about y, from +x toward +z… see boxLocal), y0, y1, seed, style, flags. */
export const B = 10
/** style: 0 a tower, 1 a podium (shopfronts), 2 a crown (lit top), 3 a torii (vermilion), 4 an old town's wood front,
 *  5 a pagoda's tier, 6 the bay's slab (LED dots). flags: bit 0 a screen on one face; flags >> 1 the district. */
export const Style = { Tower: 0, Podium: 1, Crown: 2, Torii: 3, Wood: 4, Pagoda: 5, Slab: 6, Deck: 7, Barrier: 8, Post: 10, Lamp: 11, Gantry: 12, Trunk: 13, Rail: 14, Mast: 15, Cedar: 16, Stone: 17, Hidden: 18 } as const
/** A torii gate or a stone lantern, drawn whole (src/cityview.ts): stride GS — x, y, z (its foot), yaw (its beams along
 *  its own x), scale (design metres a model metre: 1 a tunnel's gate, ~4 the old town's great ones), seed, its height's
 *  stretch (a tunnel's gates 1.5: taller than wide, as Fushimi's). Solid by Hidden parts (collision only, not drawn). */
export const GS = 7

/** The railways (docs/YAKOU.md): a viaduct beside each of three avenues, on its +u side over the first row of lots, round
 *  the whole world along z (a line closes on itself through the 288 km wrap); two tracks TRAIN_TRACK either side of its
 *  middle (u = i·CELL + TRAIN_OFF), the rails TRAIN_Y up. Each line its own trains (src/citytrain.ts) — the player:
 *  "all 3, different areas have different": the pearl express through downtown, the maglev through the bay and the old
 *  town, the night express through the rain quarter. */
export const TRAIN_LINES: { i: number; look: number }[] = [{ i: 80, look: 0 }, { i: 120, look: 1 }, { i: 144, look: 2 }]
export const TRAIN_OFF = 362.5, TRAIN_Y = 75, TRAIN_HALF = 27.5, TRAIN_T = 11, TRAIN_TRACK = 13.5
const RAIL_I = new Set(TRAIN_LINES.map((l) => l.i))
/** A sign: stride S — x, y, z (its centre), w, h, rx, rz (its width's direction), cell (the word, signs.png), style
 *  (0 neon letters on dark, 1 a lightbox, 2 a screen), seed, colour index, kind (0 on a wall, 1 a blade sticking out).
 *  The rain quarter's holograms use the same layout. */
export const S = 12
/** A lantern: stride LS — x, y, z, size (m), colour (0 red, 1 amber, 2 white), seed. */
export const LS = 6
export interface Block { b: Float32Array; s: Float32Array; roof: Float32Array; lamp: Float32Array; holo: Float32Array; d: District
  /** Torii gates and stone lanterns, drawn whole (stride GS). */
  gate: Float32Array; toro: Float32Array
  /** The lantern strings' wires: segments x1 y1 z1 x2 y2 z2. */
  wire: Float32Array
  /** Parts at least this tall make the far set (the block's skyline): its 6 tallest; on LOW its 3 (at half the scale, four
   *  blocks to a block's old ground). */
  farMin: number; farMinLow: number }
const blocks = new Map<number, Block>()
const keyOf = (i: number, j: number) => (i + 4096) * 8192 + (j + 4096)

// (Cut out of each block's corners, round each junction: avenue×avenue, avenue×street, street×street — the turn's
//  room; at 1.5 km the avenues lost their walls near every junction and the canyon read as an open plain.)
const cornerR = (a: number, b: number) => (a === AH && b === AH ? 760 : a === AH || b === AH ? 480 : 320)
/** The loop courses' junctions (cells; src/course.ts). */
export const LOOP_JS: Record<string, [number, number][]> = { scramble: [[0, 8], [8, 8], [8, 16], [0, 16]], rainline: [[56, 48], [64, 48], [64, 56], [56, 56]] }
// Where a loop course turns (and SKYWAY's deck), the junction's corners cut wide — a plaza: its arc (1.2–1.5 km, taken
// near Mach 2) keeps the room it had at the old scale. (Halved with the rest, the racers ran wide into the corners.)
const RACE_JUNCTIONS = new Set([...LOOP_JS.scramble, ...LOOP_JS.rainline, ...SKY_JS_].map(([i, j]) => ((i % 160) + 160) % 160 * 1000 + (((j % 160) + 160) % 160)))
const RACE_CUT = 1640
/** The loops' turns as arcs, in street coordinates (world metres): centre, radius, the tangent points, and its angular
 *  span about the centre — the same arcs streetLoop lays (SCRAMBLE and RAINLINE at 1.2 km, SKYWAY at SKY_R). Every lot
 *  within RACE_ARC_CLEAR of one is left empty: the field's line through a turn — its racing line cutting in, the bends'
 *  wide gates, the chevrons outside — swept clear of buildings the whole way round, not just the junction (the player:
 *  "the racing line is going through the corner of the block and through buildings in turns"). */
const RACE_ARC_CLEAR = 470
const RACE_ARCS: { cx: number; cz: number; R: number; t1x: number; t1z: number; t2x: number; t2z: number; a0: number; da: number }[] = []
for (const [js, R] of [[LOOP_JS.scramble, 1200], [LOOP_JS.rainline, 1200], [SKY_JS_, 1500]] as [[number, number][], number][]) {
  const n = js.length, P = js.map(([i, j]) => [i * CELL, j * CELL])
  for (let k = 0; k < n; k++) {
    const a = P[(k + n - 1) % n], c = P[k], d = P[(k + 1) % n]
    const li = Math.hypot(c[0] - a[0], c[1] - a[1]), lo = Math.hypot(d[0] - c[0], d[1] - c[1])
    const din = [(c[0] - a[0]) / li, (c[1] - a[1]) / li], dout = [(d[0] - c[0]) / lo, (d[1] - c[1]) / lo]
    const turn = Math.sign(din[0] * dout[1] - din[1] * dout[0]) || 1
    const t1 = [c[0] - din[0] * R, c[1] - din[1] * R], t2 = [c[0] + dout[0] * R, c[1] + dout[1] * R]
    const cx = t1[0] - din[1] * turn * R, cz = t1[1] + din[0] * turn * R
    const a0 = Math.atan2(t1[1] - cz, t1[0] - cx), a1 = Math.atan2(t2[1] - cz, t2[0] - cx)
    let da = a1 - a0
    while (da > Math.PI) da -= 2 * Math.PI
    while (da < -Math.PI) da += 2 * Math.PI
    RACE_ARCS.push({ cx, cz, R, t1x: t1[0], t1z: t1[1], t2x: t2[0], t2z: t2[1], a0, da })
  }
}
/** How far (m) street point (u, v) is from the nearest loop-turn arc (through the wrap). */
function raceArcDist(u: number, v: number): number {
  const W = NC * CELL
  let best = 1e9
  for (const A of RACE_ARCS) {
    let px = u - A.cx, pz = v - A.cz
    px -= W * Math.round(px / W); pz -= W * Math.round(pz / W)
    if (Math.abs(px) > A.R + 3000 || Math.abs(pz) > A.R + 3000) continue
    let t = Math.atan2(pz, px) - A.a0
    while (t > Math.PI) t -= 2 * Math.PI
    while (t < -Math.PI) t += 2 * Math.PI
    const inSpan = A.da > 0 ? t >= 0 && t <= A.da : t <= 0 && t >= A.da
    const d = inSpan ? Math.abs(Math.hypot(px, pz) - A.R) : Math.min(Math.hypot(px + A.cx - A.t1x, pz + A.cz - A.t1z), Math.hypot(px + A.cx - A.t2x, pz + A.cz - A.t2z))
    best = Math.min(best, d)
  }
  return best
}

/** Block (i, j) (the cell between lines i, i+1 and j, j+1): its buildings, signs, roofs, lanterns and holograms —
 *  made once and kept. */
export function blockAll(i: number, j: number): Block {
  const k = keyOf(i, j)
  let m = blocks.get(k)
  if (m) return m
  // (Room for the whole drawn square and the ring made ahead, several times over.)
  if (blocks.size > 2400) blocks.clear()
  m = makeBlock(i, j)
  blocks.set(k, m)
  return m
}
/** The buildings of block (i, j). */
export function block(i: number, j: number): Float32Array { return blockAll(i, j).b }
/** Is block (i, j) made yet? (The renderer makes the ones ahead of you in spare frames.) */
export const hasBlock = (i: number, j: number): boolean => blocks.has(keyOf(i, j))
/** The signs of block (i, j). */
export function blockSigns(i: number, j: number): Float32Array { return blockAll(i, j).s }

// Kinds: 0 a podium (40–200 m), 1 a mid-rise (300–800), 2 a tower (1–2.5 km), 3 a landmark (3–5 km).
const heightOf = (kind: number, r: () => number) => (kind === 0 ? 40 + r() * 160 : kind === 1 ? 300 + r() * 500 : kind === 2 ? 1000 + Math.pow(r(), 1.3) * 1500 : 3000 + r() * 2000)
function makeBlock(i: number, j: number): Block {
  const r = rng(mod(i, NC) * 977 + mod(j, NC) * 131 + 7)
  const D = districtOf(i, j)
  const OLD = D === District.Old, BAY = D === District.Bay, RAIN = D === District.Rain, SHRINE = D === District.Shrine
  const hL = lh(i), hR = lh(i + 1), hB = lh(j), hT = lh(j + 1)
  // (A railway's corridor: the lots on its line's +u side start past its viaduct.)
  const RAILB = RAIL_I.has(mod(i, NC))
  // (LAST TRAIN's trunk line down the avenue at this block's left edge: its deck, and no gantries under it.)
  const TRUNKB = mod(i, NC) === TRUNK_I && ((jj) => jj >= TRUNK_J0 && jj < TRUNK_J1)(j - NC * Math.round((j - (TRUNK_J0 + TRUNK_J1) / 2) / NC))
  // (Is any loop's turn near this block at all? Then its lots and gantries are tested against it — RACE_ARCS.)
  const nearArc = raceArcDist(i * CELL + CELL / 2, j * CELL + CELL / 2) < CELL * 1.3 + RACE_ARC_CLEAR
  // The buildable rect, in the block's own street coordinates (0…CD).
  // (Past a railway's viaduct by its eaves too: the old town's roofs, 22 m wider than their walls, overhung the deck.)
  const u0 = RAILB ? (TRAIN_OFF + TRAIN_HALF) / K + 45 : hL + WK + 40, u1 = CD - hR - WK - 40, v0 = hB + WK + 40, v1 = CD - hT - WK - 40
  const jc = (a: number, b: number, r0: number) => (RACE_JUNCTIONS.has(mod(a, NC) * 1000 + mod(b, NC)) ? RACE_CUT : r0)
  const corners: [number, number, number][] = [[0, 0, jc(i, j, cornerR(hL, hB))], [CD, 0, jc(i + 1, j, cornerR(hR, hB))], [0, CD, jc(i, j + 1, cornerR(hL, hT))], [CD, CD, jc(i + 1, j + 1, cornerR(hR, hT))]]
  const placed: number[] = [] // u, v, hu, hv
  const out: number[] = [], sg: number[] = [], roof: number[] = [], lamp: number[] = [], holo: number[] = [], wire: number[] = [], gate: number[] = [], toro: number[] = []
  // A torii at (x, z) in the design frame, its beams across at yaw, s times a tunnel gate's size (400 m across the
  // kasagi, 158 tall), solid: its pillars, and its beams as one.
  const torii = (x: number, z: number, yaw: number, s: number, sy = 1) => {
    gate.push(x, 0, z, yaw, s, r(), sy)
    const c = Math.cos(yaw), sn = Math.sin(yaw)
    for (const sd of [-1, 1]) out.push(x + c * sd * 160 * s, z - sn * sd * 160 * s, 9 * s, 9 * s, yaw, 0, 150 * s * sy, r(), Style.Hidden, flagsOf(false))
    out.push(x, z, 210 * s, 10 * s, yaw, 118 * s * sy, 165 * s * sy, r(), Style.Hidden, flagsOf(false))
  }
  let mega = r() < (RAIN ? 0.1 : 0.07)
  // A point of the block (street coordinates) into the world, and the street along z's heading there.
  // (In the block's own design frame — cu, cv along its lines, metres at design size, no warp: done() takes everything
  //  into the world at K.)
  const toWorld = (cu: number, cv: number) => ({ x: cu, z: cv, yaw: 0 })
  const flagsOf = (screen: boolean) => (screen ? 1 : 0) + 2 * D
  // A cedar, drawn whole (Style.Cedar: not solid itself — its box was the whole crown's, 26–44 m square, from the ground:
  // a wall round every thin trunk, and on SENBON one 5 m into the tunnel's road — "ALOT of collision issues in the
  // forest", the user). Solid by Hidden parts: its trunk the whole way up, its crown's core from the lowest tier.
  const cedarPart = (x: number, z: number, hx: number, hz: number, yaw: number, h: number, seed: number) => {
    out.push(x, z, hx, hz, yaw, 0, h, seed, Style.Cedar, flagsOf(false))
    out.push(x, z, hx * 0.17, hz * 0.17, yaw, 0, h, seed, Style.Hidden, flagsOf(false))
    out.push(x, z, hx * 0.3, hz * 0.3, yaw, h * 0.18, h * 0.7, seed, Style.Hidden, flagsOf(false))
  }
  const add = (cu: number, cv: number, hu: number, hv: number, kind: number, side = -1, ave = false) => {
    placed.push(cu, cv, hu, hv)
    const { x, z, yaw } = toWorld(cu, cv)
    // The old town's fronts: low wood and paper under a tiled roof, lanterns along the eaves.
    if (OLD && kind === 0) {
      const h = 60 + r() * 150
      out.push(x, z, hu, hv, yaw, 0, h, r(), Style.Wood, flagsOf(false))
      // (The ridge along the long side: the roof's prism runs along its own z.)
      if (hu > hv) roof.push(x, z, hv + 22, hu + 22, yaw + Math.PI / 2, h, h + Math.min(hu, hv) * 0.55, r(), 9, 0)
      else roof.push(x, z, hu + 22, hv + 22, yaw, h, h + Math.min(hu, hv) * 0.55, r(), 9, 0)
      // (Its eaves' lanterns are the wood front's shader's own — src/cityview.ts — not sprites: thousands of them were
      //  a third of LOW's frame.)
      if (side >= 0) signsOn(x, z, hu, hv, yaw, h, 0, side, ave)
      return
    }
    const h = heightOf(kind, r)
    const style = BAY && kind >= 1 ? Style.Slab : kind === 0 ? Style.Podium : Style.Tower
    out.push(x, z, hu, hv, yaw, 0, h, r(), style, flagsOf(r() < (RAIN ? 0.7 : BAY ? 0.15 : 0.35)))
    if (side >= 0 && !(BAY && r() < 0.7)) signsOn(x, z, hu, hv, yaw, h, kind, side, ave)
    // Towers step back as they rise, and some wear a lit crown.
    if (kind >= 2) {
      let y = h, sx = hu, sz = hv
      const steps = kind === 3 ? 2 : r() < 0.55 ? 1 : 0
      for (let s = 0; s < steps; s++) {
        sx *= 0.62 + r() * 0.15; sz *= 0.62 + r() * 0.15
        const hh = h * (0.12 + r() * 0.18)
        out.push(x, z, sx, sz, yaw, y, y + hh, r(), style, flagsOf(false))
        y += hh
      }
      if (r() < 0.55) out.push(x, z, sx * 0.5, sz * 0.5, yaw, y, y + 40 + r() * 70, r(), Style.Crown, flagsOf(false))
    }
  }
  // The building's own axes in the world for a side of the block: the face's outward normal n and its tangent t.
  const faceOf = (x: number, z: number, hu: number, hv: number, yaw: number, side: number) => {
    const c = Math.cos(yaw), s = Math.sin(yaw)
    const ax = side < 2, sgn = side === 0 || side === 2 ? -1 : 1
    const nx = ax ? sgn * c : sgn * s, nz = ax ? -sgn * s : sgn * c
    const tx = ax ? s : c, tz = ax ? c : -s
    const half = ax ? hv : hu, depth = ax ? hu : hv
    return { nx, nz, tx, tz, half, fx: x + nx * depth, fz: z + nz * depth }
  }
  // The signs on a building's face to the street (side: which edge of the block it stands on). Blade signs — the
  // vertical ones sticking out over the walk, often stacked in a column — face along the street (you read them
  // coming); wall signs and billboards lie flat on the face, 4 m out.
  function signsOn(x: number, z: number, hu: number, hv: number, yaw: number, h: number, kind: number, side: number, ave: boolean): void {
    const { nx, nz, tx, tz, half, fx, fz } = faceOf(x, z, hu, hv, yaw, side)
    const top = kind === 0 ? h * 0.85 : Math.min(h * 0.55, 950)
    const per = (k: number) => Math.round(((2 * half) / 100) * k * (0.5 + r()))
    const sty = () => { const u = r(); return OLD ? (u < 0.4 ? 0 : 1) : u < 0.58 ? 0 : u < 0.86 ? 1 : 2 }
    const col = () => (OLD ? [0, 3, 5, 7, 8][Math.floor(r() * 5)] : Math.floor(r() * 9))
    // (No word twice on one face — the next unused one instead, with no extra draws, so nothing else moves: two
    //  '24時間営業' stacked one over the other, round 14's art critic.)
    const wu: number[] = []
    const word = (c: number, base: number, n: number) => { for (let k = 0; k < n && wu.includes(c); k++) c = base + ((c - base + 1) % n); wu.push(c); return c }
    const nb = per(ave ? 1.1 : 0.55)
    for (let q = 0; q < nb; q++) {
      const w = (OLD ? 16 : 22) + r() * (OLD ? 14 : 34), a = (r() * 2 - 1) * (half - 20)
      let y = 14 + Math.pow(r(), 1.8) * top * 0.6
      const stack = OLD ? 1 : 1 + Math.floor(Math.pow(r(), 2) * 3.4)
      for (let k = 0; k < stack && y < top; k++) {
        const hh = (OLD ? 50 : 70) + r() * (OLD ? 60 : 190)
        // (Not over the roof — or the old fronts' eaves: a fifth of the columns ran up past them.)
        if (y + hh > h - (OLD ? 24 : 8)) break
        // (From 5 m off the face: the wall signs lie at 4–5 m, and blades started inside them.)
        sg.push(fx + nx * (w / 2 + 6) + tx * a, y + hh / 2, fz + nz * (w / 2 + 6) + tz * a, w, hh, nx, nz, word(Math.floor(r() * 16), 0, 16), sty(), r(), col(), 1)
        y += hh + 8 + r() * 30
      }
    }
    const nw = per(ave ? 0.6 : 0.35)
    // (No two on a face overlapping — they shared a plane and fought over it — each a hair further out than the last.)
    const used: number[] = []
    for (let q = 0; q < nw; q++) {
      const vert = OLD || r() < 0.5
      const w = vert ? 50 + r() * 60 : Math.min(2 * half - 30, 160 + r() * 280), hh = vert ? (OLD ? 90 + r() * 80 : 170 + r() * 330) : 50 + r() * 90
      if (w < 40 || hh > top) continue
      const a = (r() * 2 - 1) * Math.max(0, half - w / 2 - 12)
      const y = 26 + hh / 2 + Math.pow(r(), 1.5) * Math.max(0, Math.min(h * 0.6, 1300) - hh - 26)
      let hit = false
      for (let k = 0; k < used.length && !hit; k += 4) if (Math.abs(a - used[k]) < (w + used[k + 2]) / 2 + 6 && Math.abs(y - used[k + 1]) < (hh + used[k + 3]) / 2 + 6) hit = true
      if (hit) continue
      used.push(a, y, w, hh)
      const off = 4 + used.length * 0.06
      sg.push(fx + nx * off + tx * a, y, fz + nz * off + tz * a, w, hh, tx, tz, vert ? word(Math.floor(r() * 16), 0, 16) : word(16 + Math.floor(r() * 8), 16, 8), sty(), r(), col(), 0)
    }
  }
  // Over the line on this block's low side (line i or j, so each stretch is done once): the old town's lantern strings
  // and its torii across the avenue; the rain quarter's holograms.
  function overLine(along: 'u' | 'v'): void {
    const ave = along === 'u' ? hL === AH : hB === AH
    const lo = along === 'u' ? v0 : u0, hi = along === 'u' ? v1 : u1
    // A point at a across the line (from its centre) and b along it, in this block's coordinates.
    const at = (a: number, b: number) => (along === 'u' ? toWorld(a, b) : toWorld(b, a))
    // The shrine hills' paths: stone lanterns down both edges, every 120 m, a light in each; down each avenue a torii
    // tunnel — vermilion gates every 60 m, 320 m wide, 160 tall (at design size; built at K: 160 m and 80 m — narrower,
    // the field at Mach 6 struck the pillars). No gantries, no signs.
    if (SHRINE) {
      const rot = along === 'u' ? 0 : Math.PI / 2
      // (The woods come right up to the paths — the critics: "a colonnade on a parking lot". A street here is a 24 m
      //  footpath between stone lanterns; an avenue, its tunnel with cedars crowding its pillars.)
      const cedar = (a: number, b: number) => { const p = at(a, b); const w = 26 + r() * 18, d = 26 + r() * 18, yw = r() * 6, h = 200 + r() * 140; cedarPart(p.x, p.z, w, d, yw, h, r()) }
      // The path as the ground paints it here (CITY_GLSL's cityGround), in design metres: a footpath only well inside the
      // hill — near its edge still most of a street. The lanterns stand at its edge and the cedars past it, wherever that
      // is (placed for a footpath everywhere, at the hill's edge they stood in a 60 m street: "misaligned", the user).
      const lineW = (along === 'u' ? hL : hB) * K
      const pathHalf = (b: number) => shrinePathHalf(along === 'u' ? i * CELL : i * CELL + b * K, along === 'u' ? j * CELL + b * K : j * CELL, lineW, ave) / K
      // (Not in the junctions: along v they stood in the tunnel along u — SENBON's — and along u in the crossing.)
      const jA = along === 'u' ? hB + WK : hL + 200, jB = along === 'u' ? CD - hT - WK : CD - hR - 200
      if (ave) for (const sd of [-1, 1]) for (let b = jA + 20 + r() * 40; b < jB - 15; b += 55 + r() * 30) { const a0 = Math.max(pathHalf(b) + 35, 215 + r() * 40); for (let a = a0; a < AH + WK + 40; a += 100 + r() * 30) cedar(sd * a, Math.min(jB - 15, b + (r() - 0.5) * 30)) }
      if (!ave) {
        for (const sd of [-1, 1]) for (let b = lo + 40; b < hi; b += 120) {
          const p = at(sd * (pathHalf(b) + 12), b)
          toro.push(p.x, 0, p.z, rot, 1, r(), 1)
          out.push(p.x, p.z, 7, 7, 0, 0, 33, r(), Style.Hidden, flagsOf(false))
          lamp.push(p.x, 21, p.z, 7, 1, r())
        }
        for (const sd of [-1, 1]) for (let b = lo; b < hi; b += 70 + r() * 30) cedar(sd * (75 + r() * 80 + pathHalf(b) - 24), b)
      }
      if (ave) {
        // (The tunnels along v stop short of each junction, its crossing open: run through, their gates stood across
        //  the tunnel along u — SENBON's, on avenue 28 — and the field struck their pillars at Mach 7.)
        // (Gates every 30 m — their walls ~60% solid red, Fushimi's; at speed they run together — and taller than wide.)
        const b0 = along === 'u' ? 0 : hL + 160, b1 = along === 'u' ? CD : CD - hR - 160
        for (let b = Math.ceil(b0 / 30) * 30; b < b1; b += 30) {
          const p = at(0, b)
          torii(p.x, p.z, rot, 1, 1.5)
          // (Paper lanterns hung under the nuki by both pillars, every fourth gate: the tunnel's light.)
          if (Math.round(b / 30) % 4 === 0) for (const sd of [-1, 1]) { const q = at(sd * 124, b); lamp.push(q.x, 158, q.z, 15, 1, r()) }
        }
        // Where a cross tunnel stops short of the junction, a taller gate marks it.
        if (along === 'v') for (const b of [b0, b1]) { const p = at(0, b); torii(p.x, p.z, rot, 1.25, 1.6) }
        // Where the tunnel comes up out of the city, a great torii over the whole avenue (clear of the junction).
        const prev = along === 'u' ? districtOf(i, j - 1) : districtOf(i - 1, j), next = along === 'u' ? districtOf(i, j + 1) : districtOf(i + 1, j)
        if (prev !== District.Shrine) { const p = at(0, along === 'u' ? 30 : b0 + 140); torii(p.x, p.z, rot, (AH + 50) / 160) }
        if (next !== District.Shrine) { const p = at(0, along === 'u' ? CD - 30 : b1 - 140); torii(p.x, p.z, rot, (AH + 50) / 160) }
      }
      return
    }
    // Gantries over the road at irregular spacing, 40–110 m up, lit banners on both faces — overhead things are what
    // you feel speed by (at 60 m one sweeps the top of the frame in a blink). Solid: flying, you go under them.
    if (!(along === 'u' && TRUNKB)) {
      const H = (ave ? AH : SH) + WK + 10, rot = along === 'u' ? 0 : Math.PI / 2
      for (let b = lo + 100 + r() * 400; b < hi - 60; b += (ave ? 450 : 700) + r() * (ave ? 1800 : 2200)) {
        // (Under a railway's viaduct where one runs beside the line.)
        const y = 40 + r() * (along === 'u' && RAILB ? 45 : 70), th = 8 + r() * 6, p = at(0, b), dz = 4 + r() * 3
        // (None whose posts stand in a loop's turn: the turn's line crosses the walks there — RACE_ARCS.)
        if (nearArc) {
          const st = (a: number) => (along === 'u' ? [i * CELL + a * K, j * CELL + b * K] : [i * CELL + b * K, j * CELL + a * K])
          if ([-1, 1].some((sd) => { const [pu, pv] = st(sd * (H - 6)); return raceArcDist(pu, pv) < RACE_ARC_CLEAR })) continue
        }
        out.push(p.x, p.z, H, dz, p.yaw + rot, y, y + th, r(), Style.Gantry, flagsOf(false))
        for (const sd of [-1, 1]) { const q = at(sd * (H - 6), b); out.push(q.x, q.z, 3, 3, q.yaw, 0, y, r(), Style.Post, flagsOf(false)) }
        // Its banners: a row of words along it, facing along the road both ways.
        const c = Math.cos(p.yaw + rot), sn = Math.sin(p.yaw + rot)
        for (let k = -2; k <= 2; k++) if (r() < 0.75) {
          const w = 80 + r() * 90, q = at(k * (H / 2.6), b), cell = 16 + Math.floor(r() * 8), st = r() < 0.5 ? 2 : 0, col = Math.floor(r() * 9)
          // (On each face, just off it: a quad in the beam's middle plane was inside the beam.)
          for (const f of [-1, 1]) sg.push(q.x + sn * f * (dz + 1), y + th / 2 + 1, q.z + c * f * (dz + 1), w, th + 10, c, -sn, cell, st, r(), col, 1)
        }
      }
    }
    // A railway's viaduct beside its avenue (on this block's side of it): a deck in ~300 m pieces from junction to junction
    // (a steel bridge over each cross street), piers between the streets, catenary masts along both edges.
    if (along === 'u' && RAILB) {
      const OFF = TRAIN_OFF / K, TY = TRAIN_Y / K, TH = TRAIN_HALF / K, TT = TRAIN_T / K
      const P = (b: number) => toWorld(OFF, b)
      const e0 = hB + WK, e1 = CD - hT - WK, n = Math.ceil((e1 - e0) / 300), cuts = [0]
      for (let k = 0; k <= n; k++) cuts.push(e0 + ((e1 - e0) * k) / n)
      cuts.push(CD)
      for (let k = 0; k + 1 < cuts.length; k++) {
        const A = P(cuts[k]), Bq = P(cuts[k + 1]), dx = Bq.x - A.x, dz = Bq.z - A.z, L = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz)
        const bridge = k === 0 || k === cuts.length - 2
        out.push((A.x + Bq.x) / 2, (A.z + Bq.z) / 2, TH, L / 2 + 4, yaw, TY - TT, TY, r(), Style.Rail, (bridge ? 1 : 0) + 2 * D)
      }
      for (let b = hB + WK + 200; b < CD - hT - WK - 100; b += 420) { const p = P(b); out.push(p.x, p.z, 16, 22, p.yaw, 0, TY - TT, r(), Style.Post, flagsOf(false)) }
      // (No catenary on the maglev's line: its masts and arms stood inside the glass tube — the critics.)
      const tube = TRAIN_LINES.some((l) => l.i === mod(i, NC) && l.look === 1)
      for (let b = 100; b < CD && !tube; b += 200) {
        const p = P(b)
        for (const sd of [-1, 1]) out.push(OFF + sd * (TH - 5), b, 1.6, 1.6, 0, TY, TY + 66, r(), Style.Mast, flagsOf(false))
        out.push(p.x, p.z, TH - 4, 1.4, p.yaw, TY + 60, TY + 63, r(), Style.Mast, flagsOf(false))
      }
    }
    if (!ave) return
    const W = AH + WK
    if (OLD) {
      for (let b = lo + 150; b < hi - 100; b += 600) {
        const n = Math.round((2 * W) / 36)
        // Its wire, sagging from facade to facade, the lanterns hanging under it (without one they floated — the
        // critics).
        const F = W + 44, wy = (a: number) => 120 + 78 * (a / W) * (a / W)
        let px = 0, py = 0, pz = 0, has = false
        const wireTo = (a: number) => { const p = at(a, b), y = wy(a); if (has) wire.push(px, py, pz, p.x, y, p.z); px = p.x; py = y; pz = p.z; has = true }
        wireTo(-F)
        for (let k = 0; k <= n; k++) {
          const a = -W + (2 * W * k) / n, uu = a / W, p = at(a, b)
          lamp.push(p.x, 112 + 78 * uu * uu, p.z, 12, k % 3 === 0 ? 1 : k % 7 === 0 ? 2 : 0, r())
          wireTo(a)
        }
        wireTo(F)
      }
      // A torii every third block: pillars on the walks, beams across the avenue (solid: flying, you go under).
      if (mod(along === 'u' ? j : i, 3) === 0) {
        const b = (lo + hi) / 2
        const p = at(0, b), rot = along === 'u' ? 0 : Math.PI / 2
        torii(p.x, p.z, rot, (AH + 45) / 160, 1)
      }
    }
    if (RAIN) {
      // Holograms hung over the avenue: giant words facing along it, scanlined, see-through.
      for (let b = lo + 200; b < hi - 150; b += 700 + r() * 500) {
        const vert = r() < 0.6, hh = vert ? 380 + r() * 420 : 140 + r() * 120, w = vert ? hh / 4 : hh * 4
        const p = at((r() * 2 - 1) * AH * 0.6, b)
        // (Facing along the line: its width across it.)
        const c = Math.cos(p.yaw), s = Math.sin(p.yaw)
        const rx = along === 'u' ? c : s, rz = along === 'u' ? -s : c
        // (Its word from its place along the avenue — 300 m steps, three words on each — not drawn per block: with eight
        //  words, neighbours a block apart matched one time in eight, and seen down the avenue the two hung one over the
        //  other, '24時間営業' twice, round 14's art critic. The old draw is still taken, so nothing else moves.)
        const hw = Math.floor(b / 300) * 3 + Math.round((along === 'u' ? u0 : v0) / 1000) * 5
        holo.push(p.x, 260 + r() * 900 + hh / 2, p.z, w, hh, rx, rz, (r(), vert ? mod(hw, 16) : 16 + mod(hw, 8)), 0, r(), Math.floor(r() * 3), 1)
      }
    }
  }
  overLine('u'); overLine('v')
  // The expressway's pieces whose middles fall in this block (its deck crosses the lines; each piece is one block's).
  {
    const segs = DECK_SEGS.get(mod(i, NC) * 1000 + mod(j, NC))
    if (segs) {
      // (Its pieces in street coordinates, into the block's design frame.)
      const ou = (i - mod(i, NC)) * CELL - i * CELL, ov = (j - mod(j, NC)) * CELL - j * CELL, A = { x: 0, z: 0 }, Bp = { x: 0, z: 0 }
      const DH = DECK_HALF / K, DY = DECK_Y / K, DT = DECK_T / K
      for (const g of segs) {
        A.x = (g.u0 + ou) / K; A.z = (g.v0 + ov) / K; Bp.x = (g.u1 + ou) / K; Bp.z = (g.v1 + ov) / K
        const dx = Bp.x - A.x, dz = Bp.z - A.z, L = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz)
        const cx = (A.x + Bp.x) / 2, cz = (A.z + Bp.z) / 2, ax = Math.cos(yaw), az = -Math.sin(yaw), tx = dx / L, tz = dz / L
        // (Each piece a little long: the bends' pieces overlap at their outer edge, not gap.)
        out.push(cx, cz, DH, L / 2 + 10, yaw, DY - DT, DY, r(), Style.Deck, flagsOf(false))
        for (const sd of [-1, 1]) out.push(cx + ax * sd * (DH - 3), cz + az * sd * (DH - 3), 3, L / 2 + 10, yaw, DY, DY + 8, r(), Style.Barrier, flagsOf(false))
        // Lamps along both edges every 160 m, the sides staggered, each arm reaching over the lanes (the deck is one-way,
        // no median: the race's line runs down its middle — lamps there were posts in the way); pillars every 640 m.
        for (let sl = Math.ceil(g.s0 / K / 80) * 80; sl < g.s1 / K; sl += 80) {
          const f = (sl - g.s0 / K) / ((g.s1 - g.s0) / K) - 0.5, px = cx + tx * f * L, pz = cz + tz * f * L
          const sd = Math.round(sl / 80) % 2 === 0 ? 1 : -1, e = DH - 12
          out.push(px + ax * sd * e, pz + az * sd * e, 1.4, 1.4, yaw, DY, DY + 30, r(), Style.Post, flagsOf(false))
          out.push(px + ax * sd * (e - 14), pz + az * sd * (e - 14), 14, 1.2, yaw, DY + 28.6, DY + 30, r(), Style.Lamp, flagsOf(false))
          if (Math.round(sl) % 640 === 0) for (const q of [-1, 1]) out.push(px + ax * q * 150, pz + az * q * 150, 22, 22, yaw, 0, DY - DT, r(), Style.Post, flagsOf(false))
        }
      }
    }
  }
  // LAST TRAIN's trunk line over the avenue at this block's left edge: its deck in ~300 m pieces the block's length (one
  // span over the cross streets), a parapet along both edges, piers in pairs, and a catenary portal over all nine tracks
  // every 200 m — the overhead beat you feel the speed by. A buffer stop across each end.
  if (TRUNKB) {
    const TY = TRUNK_Y / K, TH = TRUNK_HALF / K, TT = TRUNK_T / K, n = 12
    for (let k = 0; k < n; k++) {
      const b0 = (CD * k) / n, b1 = (CD * (k + 1)) / n, L = b1 - b0, cz = (b0 + b1) / 2
      out.push(0, cz, TH, L / 2 + 4, 0, TY - TT, TY, r(), Style.Trunk, flagsOf(false))
      for (const sd of [-1, 1]) out.push(sd * (TH - 3), cz, 3, L / 2 + 4, 0, TY, TY + 10, r(), Style.Barrier, flagsOf(false))
    }
    for (let b = hB + WK + 160; b < CD - hT - WK - 100; b += 560) for (const sd of [-1, 1]) out.push(sd * (TH - 50), b, 15, 15, 0, 0, TY - TT, r(), Style.Post, flagsOf(false))
    for (let b = 200; b < CD; b += 400) {
      for (const sd of [-1, 1]) out.push(sd * (TH - 9), b, 2.2, 2.2, 0, TY, TY + 104, r(), Style.Mast, flagsOf(false))
      // (The deck's own concrete and cool line, not a street gantry's neon: stacked down the line on a long lens the
      //  gantries' lights and colours were a wall of glow — the critics.)
      out.push(0, b, TH - 6, 3, 0, TY + 94, TY + 104, r(), Style.Trunk, flagsOf(false))
    }
    const jj = j - NC * Math.round((j - (TRUNK_J0 + TRUNK_J1) / 2) / NC)
    if (jj === TRUNK_J0) out.push(0, 20, TH, 8, 0, TY, TY + 40, r(), Style.Barrier, flagsOf(false))
    if (jj === TRUNK_J1 - 1) out.push(0, CD - 20, TH, 8, 0, TY, TY + 40, r(), Style.Barrier, flagsOf(false))
  }
  // A pagoda: five tiers of dark red wood under wide roofs, lanterns at each tier's corners.
  function pagoda(cu: number, cv: number, pw: number): void {
    placed.push(cu, cv, pw / 2 + 40, pw / 2 + 40)
    const { x, z, yaw } = toWorld(cu, cv)
    let y = 0
    for (let tier = 0; tier < 5; tier++) {
      const tw = pw * (1 - tier * 0.12), th = 70 - tier * 4
      out.push(x, z, tw / 2, tw / 2, yaw, y, y + th, r(), Style.Pagoda, flagsOf(false))
      roof.push(x, z, tw / 2 + 36, tw / 2 + 36, yaw, y + th, y + th + 26, r(), 9, 0)
      for (let q = 0; q < 4; q++) { const ang = yaw + (q * Math.PI) / 2; lamp.push(x + Math.cos(ang) * (tw / 2 + 30), y + th - 6, z - Math.sin(ang) * (tw / 2 + 30), 8, 0, r()) }
      y += th + 22
    }
  }
  // The far set's cut: a block's skyline — its 16 tallest buildings (from 12 km off the rest are behind them or in the
  // haze, and a full block's 60-odd lots, 240 blocks over, would be most of a frame).
  const done = (): Block => {
    // Into the world: the design frame at K, onto the warped lattice — positions placed, sizes and heights scaled, each
    // part turned by the lattice's heading where it stands, each sign's facing with it.
    const P = { x: 0, z: 0 }
    const place = (lx: number, lz: number): number => { xzOf(i * CELL + lx * K, j * CELL + lz * K, P); return Math.atan(warpXd(P.z)) }
    for (const arr of [out, roof]) for (let o = 0; o < arr.length; o += B) {
      const w = place(arr[o], arr[o + 1])
      arr[o] = P.x; arr[o + 1] = P.z; arr[o + 2] *= K; arr[o + 3] *= K; arr[o + 4] += w; arr[o + 5] *= K; arr[o + 6] *= K
      // (On a shrine hill, standing on its ground.)
      if (SHRINE) { const hh = hillH(P.x, P.z); arr[o + 5] += hh; arr[o + 6] += hh }
    }
    for (const arr of [sg, holo]) for (let o = 0; o < arr.length; o += S) {
      const w = place(arr[o], arr[o + 2]), c = Math.cos(w), sn = Math.sin(w), rx = arr[o + 5], rz = arr[o + 6]
      arr[o] = P.x; arr[o + 1] *= K; arr[o + 2] = P.z; arr[o + 3] *= K; arr[o + 4] *= K
      arr[o + 5] = rx * c + rz * sn; arr[o + 6] = -rx * sn + rz * c
    }
    for (let o = 0; o < lamp.length; o += LS) { place(lamp[o], lamp[o + 2]); lamp[o] = P.x; lamp[o + 1] = lamp[o + 1] * K + (SHRINE ? hillH(P.x, P.z) : 0); lamp[o + 2] = P.z; lamp[o + 3] *= K }
    for (let o = 0; o < wire.length; o += 3) { place(wire[o], wire[o + 2]); wire[o] = P.x; wire[o + 1] *= K; wire[o + 2] = P.z }
    for (const arr of [gate, toro]) for (let o = 0; o < arr.length; o += GS) {
      const w = place(arr[o], arr[o + 2])
      arr[o] = P.x; arr[o + 1] = arr[o + 1] * K + (SHRINE ? hillH(P.x, P.z) : 0); arr[o + 2] = P.z; arr[o + 3] += w; arr[o + 4] *= K
    }
    const hs: number[] = []
    for (let o = 0; o < out.length; o += B) if (out[o + 5] < 1 && out[o + 8] !== Style.Hidden) hs.push(out[o + 6])
    hs.sort((a, b) => b - a)
    const F = 125
    return { b: new Float32Array(out), s: new Float32Array(sg), roof: new Float32Array(roof), lamp: new Float32Array(lamp), holo: new Float32Array(holo), wire: new Float32Array(wire), gate: new Float32Array(gate), toro: new Float32Array(toro), d: D, farMin: Math.max(F, hs[Math.min(hs.length - 1, 5)] ?? F), farMinLow: Math.max(F, hs[Math.min(hs.length - 1, 2)] ?? F) }
  }
  // The shrine hills' woods: giant cedars — dense in a band along the paths (what you see from them), sparse inside —
  // and on a summit (a hill's centre at this block's corner) its shrine: a hall under a great roof, and a pagoda.
  if (SHRINE) {
    for (let gu = u0; gu < u1; gu += 150) for (let gv = v0; gv < v1; gv += 150) {
      const cu = gu + r() * 120, cv = gv + r() * 120
      if (cu > u1 || cv > v1) continue
      const edge = Math.min(cu - u0, u1 - cu, cv - v0, v1 - cv)
      if (edge > 320 && r() < 0.45) continue
      let bad = false
      for (const [cx, cz, rc] of corners) if ((cu - cx) ** 2 + (cv - cz) ** 2 < rc * rc) { bad = true; break }
      if (bad) continue
      const R = 26 + r() * 20
      const yw = r() * 6, h = 200 + r() * 140
      cedarPart(cu, cv, R, R, yw, h, r())
    }
    if (HILLS.some(([hx, hz]) => mod(i, NC) === hx && mod(j, NC) === hz)) {
      // (Up on the knoll beside the junction, above the tunnels: seen from them, lit, high on its slope.)
      const hx = 2400, hz = 2200
      out.push(hx, hz, 170, 110, 0, 0, 90, r(), Style.Pagoda, flagsOf(true))
      roof.push(hx, hz, 140, 200, Math.PI / 2, 90, 170, r(), 9, 0)
      for (const sd of [-1, 1]) { toro.push(hx + sd * 120, 0, hz - 220, 0, 1.6, r(), 1); lamp.push(hx + sd * 120, 34, hz - 220, 11, 1, r()) }
      pagoda(2950, 2850, 150)
    }
    return done()
  }
  // Full blocks (the player, 2026-12-06: "each block should be full… full density with very thin alleys"): the block
  // cut by alleys 22–45 m wide into lots, recursively — each lot a building nearly edge to edge. Along the avenues the
  // tall ones (their canyon), the streets' fronts lower, mixed heights inside (podiums among towers: somewhere to fly).
  const lots: number[] = []
  const split = (a0: number, a1: number, b0: number, b1: number, depth: number): void => {
    const w = a1 - a0, h = b1 - b0, big = Math.max(w, h)
    if (big < 220 || (big < 380 && r() < 0.7) || depth > 10) { lots.push(a0, a1, b0, b1); return }
    const alley = 22 + r() * 23
    if (w >= h) { const m = a0 + w * (0.35 + 0.3 * r()); split(a0, m - alley / 2, b0, b1, depth + 1); split(m + alley / 2, a1, b0, b1, depth + 1) }
    else { const m = b0 + h * (0.35 + 0.3 * r()); split(a0, a1, b0, m - alley / 2, depth + 1); split(a0, a1, m + alley / 2, b1, depth + 1) }
  }
  split(u0, u1, v0, v1, 0)
  const aveSide = [hL === AH, hR === AH, hB === AH, hT === AH]
  for (let q = 0; q < lots.length; q += 4) {
    const a0 = lots[q], a1 = lots[q + 1], b0 = lots[q + 2], b1 = lots[q + 3]
    const cu = (a0 + a1) / 2, cv = (b0 + b1) / 2, hu = (a1 - a0) / 2 - 4, hv = (b1 - b0) / 2 - 4
    if (hu < 30 || hv < 30) continue
    // Not into a junction's rounded corner (its plaza).
    let bad = false
    for (const [cx, cz, rc] of corners) {
      const dx = Math.max(Math.abs(cu - cx) - hu, 0), dz = Math.max(Math.abs(cv - cz) - hv, 0)
      if (dx * dx + dz * dz < rc * rc) { bad = true; break }
    }
    // Nor near a loop's turn (RACE_ARCS): its corners, edges' middles and centre tested, in street coordinates.
    if (!bad && nearArc) for (const [fu, fv] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0], [0, 0]]) {
      if (raceArcDist(i * CELL + (cu + fu * hu) * K, j * CELL + (cv + fv * hv) * K) < RACE_ARC_CLEAR) { bad = true; break }
    }
    if (bad) continue
    // Which street it fronts (an avenue first), if any.
    const touch = [a0 - u0 < 30, u1 - a1 < 30, b0 - v0 < 30, v1 - b1 < 30]
    let side = -1
    for (let k = 0; k < 4; k++) if (touch[k] && (side < 0 || (aveSide[k] && !aveSide[side]))) side = k
    const ave = side >= 0 && aveSide[side]
    const roll = r()
    if (side < 0) {
      // Inside: now and then an open court (4%), in the old town a pagoda; else mixed heights.
      if (roll < 0.04) continue
      if (OLD && roll < 0.1 && hu > 90 && hv > 90) { pagoda(cu, cv, Math.min(hu, hv) * 1.5); continue }
      // (The old town's towers mostly mid-rise: at 1–2.5 km they crushed its wood and lanterns to a strip — the art critic.)
      add(cu, cv, hu, hv, OLD ? (r() < 0.25 ? 2 : 1) : roll < 0.38 ? 0 : roll < 0.75 ? 1 : 2)
      continue
    }
    const kind = OLD ? 0 : ave ? (mega && roll < 0.08 ? 3 : roll < 0.55 ? 2 : roll < 0.88 ? 1 : 0) : roll < 0.28 ? 2 : roll < 0.68 ? 1 : 0
    if (kind === 3) mega = false
    add(cu, cv, hu, hv, kind, side, ave)
  }
  return done()
}

// ---------- the expressway (docs/YAKOU.md): a ring of deck 380 m up over four avenues ----------

/** The ring: the junctions it turns at (cells; corners rounded with SKY_R), its deck's height, its half-width. */
export const SKY_JS: [number, number][] = SKY_JS_
export const SKY_R = 1500, DECK_Y = 120, DECK_HALF = 180, DECK_T = 15
const SKY_C = [32 * CELL, 32 * CELL], SKY_B = [8 * CELL, 8 * CELL]
/** Signed distance (m, in street coordinates) from (u, v) to the ring's centre line: |d| < DECK_HALF is on the deck.
 *  (A rounded square: the course's own line, streetLoop(SKY_JS, SKY_R), is exactly it.) */
export function skyDist(u: number, v: number): number {
  // (Its nearest copy in the 288 km wrap.)
  const W = NC * CELL
  let px = u - SKY_C[0], pz = v - SKY_C[1]
  px -= W * Math.round(px / W); pz -= W * Math.round(pz / W)
  const qx = Math.abs(px) - SKY_B[0] + SKY_R, qz = Math.abs(pz) - SKY_B[1] + SKY_R
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - SKY_R
}
/** LAST TRAIN's trunk line (src/course.ts): a nine-track viaduct 360 m wide (SKYWAY's deck's width: at Mach 10 the city's gentle bends slide you 100 m across) down the middle of avenue TRUNK_I, 160 m
 *  up, from cell TRUNK_J0 to TRUNK_J1 — downtown, its last 9 cells over the bay (no hill, no hologram through its deck). Built by the
 *  blocks whose left edge is the avenue; its deck is the ground while you race it (terrain.ts DECK). Tracks every
 *  TRUNK_TRACK m across, the middle one the last train's. */
export const TRUNK_I = 12, TRUNK_J0 = -8, TRUNK_J1 = 70, TRUNK_Y = 160, TRUNK_HALF = 180, TRUNK_T = 14, TRUNK_TRACK = 40
/** Street coordinates (u, v) on the trunk's deck? (Its nearest copy in the wrap.) */
export function trunkAt(u: number, v: number): boolean {
  const W = NC * CELL, mid = ((TRUNK_J0 + TRUNK_J1) / 2) * CELL
  let du = u - TRUNK_I * CELL
  du -= W * Math.round(du / W)
  const vv = v - W * Math.round((v - mid) / W)
  return Math.abs(du) < TRUNK_HALF && vv > TRUNK_J0 * CELL && vv < TRUNK_J1 * CELL
}
export function onTrunk(x: number, z: number): boolean { uvOf(x, z, UVD); return trunkAt(UVD.u, UVD.v) }
/** Is (x, z) on the deck (its footprint)? */
export function onDeck(x: number, z: number): boolean { uvOf(x, z, UVD); return Math.abs(skyDist(UVD.u, UVD.v)) < DECK_HALF }
const UVD = { u: 0, v: 0 }

// The ring's centre line in street coordinates, cut into pieces (~300 m on the straights, ~100 m on the bends), each
// built by the block its middle falls in.
interface DeckSeg { u0: number; v0: number; u1: number; v1: number; s0: number; s1: number }
const DECK_SEGS = new Map<number, DeckSeg[]>()
{
  const n = SKY_JS.length, P = SKY_JS.map(([i, j]) => [i * CELL, j * CELL])
  const pts: number[] = []
  for (let k = 0; k < n; k++) {
    const a = P[(k + n - 1) % n], c = P[k], d = P[(k + 1) % n]
    const li = Math.hypot(c[0] - a[0], c[1] - a[1]), lo = Math.hypot(d[0] - c[0], d[1] - c[1])
    const din = [(c[0] - a[0]) / li, (c[1] - a[1]) / li], dout = [(d[0] - c[0]) / lo, (d[1] - c[1]) / lo]
    const turn = Math.sign(din[0] * dout[1] - din[1] * dout[0]) || 1
    const t1 = [c[0] - din[0] * SKY_R, c[1] - din[1] * SKY_R]
    const cx = t1[0] - din[1] * turn * SKY_R, cz = t1[1] + din[0] * turn * SKY_R
    const a0 = Math.atan2(t1[1] - cz, t1[0] - cx)
    for (let q = 0; q <= 24; q++) { const ang = a0 + (turn * Math.PI * q) / 48; pts.push(cx + Math.cos(ang) * SKY_R, cz + Math.sin(ang) * SKY_R) }
  }
  const N = pts.length / 2
  let s0 = 0
  for (let q = 0; q < N; q++) {
    const ax = pts[q * 2], az = pts[q * 2 + 1], bx = pts[((q + 1) % N) * 2], bz = pts[((q + 1) % N) * 2 + 1]
    const L = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.round(L / 150))
    for (let r = 0; r < m; r++) {
      const seg: DeckSeg = { u0: ax + ((bx - ax) * r) / m, v0: az + ((bz - az) * r) / m, u1: ax + ((bx - ax) * (r + 1)) / m, v1: az + ((bz - az) * (r + 1)) / m, s0: s0 + (L * r) / m, s1: s0 + (L * (r + 1)) / m }
      const key = Math.floor((seg.u0 + seg.u1) / 2 / CELL) * 1000 + Math.floor((seg.v0 + seg.v1) / 2 / CELL)
      const list = DECK_SEGS.get(key) ?? []
      list.push(seg); DECK_SEGS.set(key, list)
    }
    s0 += L
  }
}

// ---------- routes (YAKOU's courses: src/course.ts) ----------

/** A route through the street lattice: the junctions (i, j) it turns at, in order (each leg along one line), the
 *  corners rounded with radius R (m — an avenue crossing has room for ~2.7 km); closed back to the first. Returns
 *  u (0…1) → (x, z), by distance along it. */
export function streetLoop(js: [number, number][], R: number): (u: number) => [number, number] {
  const n = js.length, P = js.map(([i, j]) => [i * CELL, j * CELL])
  const pts: number[] = []
  const unit = (a: number[], b: number[]) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); return [dx / l, dz / l] }
  for (let k = 0; k < n; k++) {
    const a = P[(k + n - 1) % n], c = P[k], d = P[(k + 1) % n]
    const din = unit(a, c), dout = unit(c, d)
    const th = Math.acos(Math.max(-1, Math.min(1, din[0] * dout[0] + din[1] * dout[1])))
    const t = R * Math.tan(th / 2)
    const t1 = [c[0] - din[0] * t, c[1] - din[1] * t], t2 = [c[0] + dout[0] * t, c[1] + dout[1] * t]
    // The arc from t1 to t2: its centre R to the turn's side of t1.
    const turn = Math.sign(din[0] * dout[1] - din[1] * dout[0]) || 1
    const nx = -din[1] * turn, nz = din[0] * turn, cx = t1[0] + nx * R, cz = t1[1] + nz * R
    const a0 = Math.atan2(t1[1] - cz, t1[0] - cx), a1 = Math.atan2(t2[1] - cz, t2[0] - cx)
    let da = a1 - a0
    while (da > Math.PI) da -= 2 * Math.PI
    while (da < -Math.PI) da += 2 * Math.PI
    const m = Math.max(2, Math.ceil((Math.abs(da) * R) / 60))
    for (let q = 0; q <= m; q++) { const ang = a0 + (da * q) / m; pts.push(cx + Math.cos(ang) * R, cz + Math.sin(ang) * R) }
    // The straight to the next corner's arc (its points come with that corner).
  }
  // Into the world, every ~60 m along the straights too.
  const W: number[] = []
  const o = { x: 0, z: 0 }
  const N = pts.length / 2
  for (let q = 0; q < N; q++) {
    const ax = pts[q * 2], az = pts[q * 2 + 1], bx = pts[((q + 1) % N) * 2], bz = pts[((q + 1) % N) * 2 + 1]
    const m = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 60))
    for (let r = 0; r < m; r++) { xzOf(ax + ((bx - ax) * r) / m, az + ((bz - az) * r) / m, o); W.push(o.x, o.z) }
  }
  const M = W.length / 2, cum = new Float64Array(M + 1)
  for (let q = 0; q < M; q++) cum[q + 1] = cum[q] + Math.hypot(W[((q + 1) % M) * 2] - W[q * 2], W[((q + 1) % M) * 2 + 1] - W[q * 2 + 1])
  const L = cum[M]
  return (u: number): [number, number] => {
    const s = (((u % 1) + 1) % 1) * L
    let lo = 0, hi = M
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= s) lo = mid; else hi = mid }
    const f = (s - cum[lo]) / Math.max(1e-6, cum[lo + 1] - cum[lo]), q2 = (lo + 1) % M
    return [W[lo * 2] + (W[q2 * 2] - W[lo * 2]) * f, W[lo * 2 + 1] + (W[q2 * 2 + 1] - W[lo * 2 + 1]) * f]
  }
}
/** An open course down avenue i (a line along z): its x at a world z. */
export const avenueX = (i: number) => (z: number): number => i * CELL + warpX(z)

// ---------- queries (collisions, flight, placement) ----------

const UV = { u: 0, v: 0 }
/** The blocks round (x, z) a query of `range` m can reach (NB[0…NBn)): no closure, no allocation — these queries run
 *  for every racer every step, and Firefox's collector felt the garbage as stutter. */
const NB: Float32Array[] = []
let NBn = 0
function nearBlocks(x: number, z: number, range: number): void {
  uvOf(x, z, UV)
  // (+350 m: an expressway piece belongs to the block its middle is in, and reaches ~250 m over the line.)
  const R = range + 350
  const i0 = Math.floor((UV.u - R) / CELL), i1 = Math.floor((UV.u + R) / CELL)
  const j0 = Math.floor((UV.v - R) / CELL), j1 = Math.floor((UV.v + R) / CELL)
  NBn = 0
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) NB[NBn++] = block(i, j)
}
/** Roughly whether part o can be within r of (x, z): its centre against its half-diagonal (no trig). */
const mayReach = (b: Float32Array, o: number, x: number, z: number, r: number): boolean => {
  const dx = b[o] - x, dz = b[o + 1] - z, e = b[o + 2] + b[o + 3] + r
  return dx * dx + dz * dz < e * e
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
  nearBlocks(x, z, range + 10)
  for (let k = 0; k < NBn; k++) n = partsNear(NB[k], NB[k].length, x, z, y, range, out, n)
  return n
}
/** Parts (stride B, the first len floats of b) near (x, z) as walls: each face a huge circle tangent to it (cityNear;
 *  the trains' cars too). */
export function partsNear(b: Float32Array, len: number, x: number, z: number, y: number, range: number, out: CityObstacle[], n: number): number {
  for (let o = 0; o < len; o += B) {
    // (A part's underside solid from 12 m under it: at the half scale the gantries hang 20 m up, and the old 30 m had
    //  every racer at hover height striking them.)
    if (y > b[o + 6] - 1 || y < b[o + 5] - 12 || b[o + 8] === Style.Cedar || !mayReach(b, o, x, z, range)) continue
    boxLocal(b, o, x, z, LOC)
    const hx = b[o + 2], hz = b[o + 3]
    let nx: number, nz: number, d: number
    const ex = Math.abs(LOC.x) - hx, ez = Math.abs(LOC.z) - hz
    if (ex <= 0 && ez <= 0) {
      // Inside: out through the nearer face.
      if (ex > ez) { nx = Math.sign(LOC.x) || 1; nz = 0; d = ex } else { nx = 0; nz = Math.sign(LOC.z) || 1; d = ez }
    } else {
      const qx = Math.max(ex, 0) * (Math.sign(LOC.x) || 1), qz = Math.max(ez, 0) * (Math.sign(LOC.z) || 1)
      d = Math.sqrt(qx * qx + qz * qz)
      if (d > range) continue
      nx = qx / d; nz = qz / d
    }
    // Back to the world: the face's outward normal, and the circle's centre BIG behind the nearest point.
    const c = Math.cos(b[o + 4]), s = Math.sin(b[o + 4])
    const wx = nx * c + nz * s, wz = -nx * s + nz * c
    let ob = out[n]
    if (!ob) out[n] = ob = { x: 0, z: 0, cr: 0, big: false, wall: true, fixedI: -1 }
    ob.big = false; ob.wall = true; ob.fixedI = -1
    ob.x = x - wx * (d + BIG); ob.z = z - wz * (d + BIG); ob.cr = BIG
    n++
  }
  return n
}

/** The highest roof within r of (x, z) (0 if none): flight and the hunt's drones keep over it. */
export function cityTop(x: number, z: number, r: number): number {
  let top = 0
  nearBlocks(x, z, r)
  for (let k = 0; k < NBn; k++) {
    const b = NB[k]
    for (let o = 0; o < b.length; o += B) if (b[o + 6] > top && mayReach(b, o, x, z, r) && boxDist(b, o, x, z) < r) top = b[o + 6]
  }
  return top
}

/** The ground under (x, z) for something at height y: a roof it is over (and not under), else the street. */
export function citySurface(x: number, z: number, y: number): number {
  let top = 0
  nearBlocks(x, z, 1)
  for (let k = 0; k < NBn; k++) {
    const b = NB[k]
    for (let o = 0; o < b.length; o += B) {
      const t = b[o + 6]
      if (t > top && t <= y + 4 && b[o + 8] !== Style.Cedar && mayReach(b, o, x, z, 1) && boxDist(b, o, x, z) <= 0) top = t
    }
  }
  return top
}

/** Buildings round (cx, cz) whose roofs are over minTop: x, z, reach, top for each (World.standingAround). */
export function cityStanding(cx: number, cz: number, range: number, out: number[], minTop: number): void {
  nearBlocks(cx, cz, range)
  for (let k = 0; k < NBn; k++) {
    const b = NB[k]
    for (let o = 0; o < b.length; o += B) {
      if (b[o + 6] <= minTop || b[o + 5] > 1) continue
      const reach = Math.sqrt(b[o + 2] * b[o + 2] + b[o + 3] * b[o + 3])
      if (Math.max(Math.abs(b[o] - cx), Math.abs(b[o + 1] - cz)) < range + reach) out.push(b[o], b[o + 1], reach, b[o + 6])
    }
  }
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
// The shrine hills (hillH): their height, and (cityShrine, set by cityDistricts) how much of one a point is in.
float cityShrine = 0.0;
vec2 cityHillD(vec2 c) {
  vec2 best = vec2(1e9);
  ${HILLS.map(([x, z]) => `{ vec2 d = mod(c, ${NC.toFixed(1)}) - vec2(${x.toFixed(1)}, ${z.toFixed(1)}); d -= ${NC.toFixed(1)} * floor(d / ${NC.toFixed(1)} + 0.5); if (dot(d, d) < dot(best, best)) best = d; }`).join(' ')}
  return best;
}
float cityHill(vec2 xz) {
  vec2 uv = vec2(xz.x - cityWarpX(xz.y), xz.y - cityWarpZ(xz.x));
  float r = length(cityHillD(uv / CITY_CELL)) * CITY_CELL, R = ${(HILL_R * CELL).toFixed(1)};
  if (r >= R) return 0.0;
  float h = ${HILL_H.toFixed(1)} * (exp(-(r / ${HILL_W.toFixed(1)}) * (r / ${HILL_W.toFixed(1)})) - ${HILL_E.toFixed(6)}) / ${(1 - HILL_E).toFixed(6)};
  float env = 1.0 - smoothstep(0.0, 1.0, (r - 0.5 * R) / (0.42 * R));
  vec2 dd = abs(uv - ${(4 * CELL).toFixed(1)} * floor(uv / ${(4 * CELL).toFixed(1)} + 0.5));
  return h + ${KNOLL_H.toFixed(1)} * env * smoothstep(0.0, 1.0, (min(dd.x, dd.y) - ${(AVE_HALF + 30).toFixed(1)}) / 650.0) * (0.72 + 0.28 * sin(uv.x / 900.0 + 1.3) * sin(uv.y / 1150.0 + 0.4));
}
// The districts' weights at a point in cell units (downtown, old town, bay, rain quarter) — districtAtCells, blended
// across ~1.2 cells at each border.
vec4 cityDistrictVec(float d) { return d < 0.5 ? vec4(1.0, 0.0, 0.0, 0.0) : d < 1.5 ? vec4(0.0, 1.0, 0.0, 0.0) : d < 2.5 ? vec4(0.0, 0.0, 1.0, 0.0) : vec4(0.0, 0.0, 0.0, 1.0); }
vec4 cityDistricts(vec2 c) {
  c = mod(c, ${NC.toFixed(1)});
  float b1 = 1e9, b2 = 1e9, d1 = 0.0, d2 = 0.0;
  ${SEEDS.map(([x, z, d]) => `{ vec2 q = abs(c - vec2(${x.toFixed(1)}, ${z.toFixed(1)})); q = min(q, ${NC.toFixed(1)} - q); float l = length(q); if (l < b1) { b2 = b1; d2 = d1; b1 = l; d1 = ${d.toFixed(1)}; } else if (l < b2) { b2 = l; d2 = ${d.toFixed(1)}; } }`).join(' ')}
  float a = d1 == d2 ? 1.0 : 0.5 + 0.5 * smoothstep(0.0, 2.4, b2 - b1);
  cityShrine = 1.0 - smoothstep(${(HILL_R - 2.4).toFixed(2)}, ${(HILL_R + 2.4).toFixed(2)}, length(cityHillD(c)));
  return (1.0 - cityShrine) * (cityDistrictVec(d1) * a + cityDistrictVec(d2) * (1.0 - a));
}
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
  vec2 bc = floor(xz / 210.0);
  float speck = step(0.8, cityH(bc + 5.0)) * (1.0 - smoothstep(27.0 - px * 0.2, 27.0 + px, length(xz - (bc + 0.5) * 210.0)));
  // (Once a street is under a pixel: its mean.)
  // (1 while a street is wider than a pixel — it was the wrong way round, and from above the streets never lit.)
  float lineK = 1.0 - smoothstep(165.0, 660.0, px);
  st = mix(0.25, max(st, speck * 0.6), lineK);
  float dens = smoothstep(0.3, 0.75, cityN(xz * 0.0000021 + 4.0) * 0.7 + cityN(xz * 0.000013 + 1.0) * 0.3);
  // (Districts hundreds of km across: at tens of km the hues made a camouflage of the whole ground.)
  vec3 hue = mix(vec3(1.0, 0.5, 0.22), mix(vec3(1.0, 0.2, 0.65), vec3(0.2, 0.75, 1.0), smoothstep(0.45, 0.6, cityN(xz * 0.0000032 + 2.0))), smoothstep(0.4, 0.6, cityN(xz * 0.0000009 + 9.0)));
  vec3 lc = mix(hue, vec3(1.0, 0.86, 0.7), 0.4 * step(0.7, max(bu * onU * (au ? 1.0 : 0.0), bv * onV * (av ? 1.0 : 0.0))));
  // (The blocks nearly black: from up there the eye adapts to a dark world, and a dim fill came up as colour.)
  return lc * (0.006 + 0.3 * st) * (0.45 + 0.8 * dens);
}
`
