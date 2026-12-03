// The mountain region round AVALANCHE's massif (docs/AVALANCHE.md "The region"): the massif is its western rampart;
// three branch ranges tie it to an ice cap on a plateau (THE DOME), a basin between them (THE CAULDRON) with a finger
// lake, outlet glaciers radiating from the cap to lobes on the plain, a tributary trough (CONCORDIA) that leaps into
// AVALANCHE's valley, a third pass (THE COL), foothills all round, and on the massif's west flank a graded apron lane.
// Laid out by a race-course designer round seven future courses sharing junctions (the layout's own coordinates
// below). Built as mountain.ts builds the massif — this file only says what stands where: uplift (broad blocks under
// the troughs, ranges on them, the cap), then carving (troughs, their side valleys, the basin, the col); mountain.ts
// joins it to the massif, erodes the two together, then lays this file's smooth things over the result (`regionPost`).
// No imports but the noise and AVALANCHE's line: the workers build it. Frame: the massif's — x across (east +), z down
// the valley, km; heights m.
import { AVA_XAT } from './avashape'
import { fbmR, vn } from './land'

type P4 = [number, number, number, number]
const c01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const sst = (a: number, b: number, v: number) => { const t = c01((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const smin = (a: number, b: number, k: number) => { const h = c01(0.5 + (0.5 * (b - a)) / k); return b + (a - b) * h - k * h * (1 - h) }
const smax = (a: number, b: number, k: number) => -smin(-a, -b, Math.min(k, 0.25 * Math.max(a, b) + 1e-3))
const fract = (v: number) => v - Math.floor(v)
const hj = (k: number, sd: number) => fract(Math.sin(k * 127.1 + sd * 311.7) * 43758.5453)

/** The region's box (km, the massif's frame): inside one 288 km period, BLUE HOLLOW's gorge 8 km clear to the west. */
export const REGION = { x0: -44, x1: 134, z0: -62, z1: 172 }

// ── the layout ──
// (Lower and broader than laid out — the user, 2026-12-03: "less taller, more wider … so the peaks and cliffs are less
//  intense": at Mach 6–7, crests of 4–5 km on 8–13 km flanks read as small and spiky. The tables keep the layout's
//  numbers; VS scales the ranges' crests and the peaks, WS the ranges' half-widths, the peaks' radii and the troughs'
//  walls — away from AVALANCHE (`flat`). The cap, the blocks, the troughs' floors and every course's ground are as
//  laid out.)
const VS = 0.75, WS = 1.35
const lineX = (z: number) => AVA_XAT(Math.max(0, Math.min(150000, z * 1000))) / 1000
/** How far (x, z) is lowered and broadened (0…1): none within 6 km east of AVALANCHE's line, all of it 20 km out — the
 *  ranges that meet the massif's east crest as laid out, so the race's walls are as they were. */
let rowZ = NaN, rowLx = 0
const flat = (x: number, z: number) => { const lx = z === rowZ ? rowLx : lineX(z); return x > lx ? sst(6, 20, x - lx) : 1 }
const vsAt = (k: number) => 1 + (VS - 1) * k, wsAt = (k: number) => 1 + (WS - 1) * k
/** Ranges: crest polylines [x, z, crest m, half-width km]. */
const RANGES: Record<string, P4[]> = {
  // (Crests 3.5–5.5 km — laid out a kilometre lower, beside the massif they were rolling snow hills; the Col's shoulders
  //  ≥ 4.2 km within 6–10 km of its saddle, so it reads as a pass.)
  LINK: [[4, 6, 4300, 8], [14, 4, 4900, 12], [26, 5, 4400, 13], [36, 8, 2300, 12], [46, 12, 4300, 13], [56, 20, 4700, 12], [63, 32, 4000, 10]],
  SWSPUR: [[56, 20, 4700, 12], [66, 6, 4300, 13], [70, -12, 3600, 12], [72, -28, 2400, 9], [72, -42, 1000, 7]],
  SERANGE: [[100, 48, 4500, 10], [100, 32, 5000, 13], [100, 12, 4500, 13], [98, -8, 3600, 12], [96, -26, 2300, 9], [94, -40, 1000, 7]],
  DIVIDE: [[2, 108, 3400, 5], [12, 106.5, 3600, 7], [24, 105.5, 4200, 9], [38, 104, 4600, 10], [50, 100, 4300, 10], [61, 94, 3900, 9]],
  NORTHARM: [[5, 128, 2600, 6], [18, 126, 3800, 10], [32, 124, 4600, 11], [46, 121, 4300, 11], [60, 117, 4000, 10], [74, 112, 3600, 9]],
  NESPUR: [[106, 104, 3800, 10], [116, 122, 3400, 11], [122, 140, 2400, 9], [126, 154, 1100, 6]],
  // West foothills, en echelon, gapped where the west passes' glaciers come out (z 20–38, 80–100).
  WF1: [[-22, -14, 1100, 6], [-26, 4, 950, 7], [-29, 18, 800, 6]], WF2: [[-26, 40, 850, 6], [-30, 58, 800, 7], [-31, 78, 700, 6]], WF3: [[-29, 102, 800, 6], [-28, 124, 850, 7], [-23, 146, 600, 5]],
  // The cap's dissected west margin.
  EASTWALL: [[58, 40, 2500, 7], [53, 54, 2300, 7], [52, 66, 2100, 6], [53, 80, 2300, 6], [58, 92, 2700, 7]],
}
/** Blocks: the uplift each trough is cut into — [x, z, top m, half-width km] along it. */
const BLOCKS: Record<string, P4[]> = {
  N: [[66, 101, 2600, 12], [50, 107, 2500, 12], [32, 112, 2300, 11], [14, 113, 1800, 8]],
  S: [[84, 44, 2700, 17], [84, 20, 2400, 17], [84, 0, 1900, 15], [84, -20, 1200, 13], [85, -40, 400, 10]],
  NOUT: [[88, 107, 2600, 11], [91, 130, 1600, 10], [94, 148, 500, 8]],
  EOUT: [[104, 78, 2600, 10], [116, 80, 1600, 9], [125, 81, 500, 7]],
}
/** The named summits: [x, z, height m, faces]. */
const SUMMITS: Record<string, P4> = { SENTINEL: [16, 3, 5600, 4], WARDEN: [47, 12, 4900, 3], HORN: [56, 20, 5100, 3], SISTER: [38, 104, 4600, 3], BROTHER: [31, 124, 4800, 4], CROWN: [100, 48, 6900, 4] }
/** THE DOME: a superellipse plateau (centre, half-axes km, exponent), its bedrock S → N, its ice (a Vialov profile), its
 *  escarpment's width. */
const DOME = { cx: 84, cz: 76, ax: 23, az: 33, n: 2.5, rockS: 2100, rockN: 1900, ice: 1150, esc: 8 }
// (In clusters near the cap's margin, 3–5 jagged peaks each — six lone cones evenly spread read as stamps.)
const NUNATAKS: [number, number, number][] = [[70, 60, 650], [72.5, 58, 420], [68.5, 63, 300], [73, 62.5, 250],
  [97, 90, 700], [99, 87.5, 480], [95, 92.5, 350], [98.5, 93, 260], [100.5, 89, 220], [77, 99, 500], [79.5, 100.5, 330], [75, 101, 240]]
/** The SERPENT's trough: a meander every 28 km (radius ~6.6 km), falling to the south lobe. */
const SERP: P4[] = (() => {
  const p: P4[] = [[84, 45, 2450, 1.1], [83.5, 39, 2000, 1.4], [83, 33.5, 1720, 1.7]]
  for (let z = 30; z >= -40; z -= 3.5) {
    const x = 84 + 3 * Math.sin((2 * Math.PI * (33.5 - z)) / 28)
    const f = z > 2 ? 1680 - (30 - z) * 12 : z > -6 ? 1340 - (2 - z) * 55 : 900 - (-6 - z) * 22
    p.push([+x.toFixed(2), z, Math.round(f), 1.9])
  }
  p.push([85, -47, 140, 2.5])
  return p
})()
/** Troughs: floor polylines [x, z, floor m, floor half-width km]. */
const VALLEYS: Record<string, P4[]> = {
  // (The tributary into AVALANCHE: off the cap's NW notch, its icefall, a second rollover, an arc, and its lip 210 m
  //  over AVALANCHE's floor at km 119.)
  // (Its lip ~550 m over AVALANCHE's floor — at 210 m it read as a gentle swell.)
  CONCORDIA: [[66, 101, 2650, 1.1], [61, 103.5, 2350, 1.3], [56, 106, 1850, 1.6], [44, 110, 1650, 1.8], [36, 111.8, 1560, 2.0], [32, 112.6, 1180, 2.0], [21, 113, 1000, 1.9], [12, 113, 860, 1.7],
    [9.7, 113.3, 800, 1.6], [7.5, 114.2, 740, 1.5], [5.6, 115.5, 700, 1.4], [4.3, 117.1, 670, 1.3], [3.5, 118.9, 640, 1.2]],
  SERPENT: SERP,
  NORTHOUT: [[88, 107, 2450, 1.1], [88.5, 112, 1950, 1.4], [89, 118, 1500, 1.6], [91, 130, 1000, 1.8], [93, 142, 450, 2.0], [94, 150, 160, 2.4]],
  EASTOUT: [[104, 78, 2500, 1.1], [109, 78.5, 1900, 1.4], [114, 79, 1200, 1.6], [118, 80, 700, 1.8], [124, 81, 200, 2.4]],
  TONGUE: [[62, 72, 2250, 1.0], [59, 72, 1500, 1.3], [55, 72, 800, 1.5], [49, 71, 420, 1.8], [42, 69.5, 330, 1.8]],
  // THE COL — the third pass: up from the south plain, over a saddle in the Link Range, down into the basin.
  COLSOUTH: [[29, -34, 280, 2.2], [30, -18, 380, 1.6], [31, -10, 650, 1.5], [33, -3, 1000, 1.6], [35, 3, 1600, 1.9], [36, 8, 1900, 2.0]],
  COLNORTH: [[36, 8, 1900, 2.0], [35.6, 12, 1880, 1.8], [35, 15, 1350, 1.6], [34, 19, 1250, 1.6], [33, 22, 780, 1.6], [31, 28, 560, 1.8], [30.5, 38, 520, 1.9], [30, 48, 470, 2.0]],
  // (Under the massif's east foot: the shelf's rim keeps ≥ 350 m of air over the basin's high south end.)
  CHANNEL: [[16.5, 14, 560, 1.1], [16.8, 30, 450, 1.2], [16.5, 52, 260, 1.3]],
}
/** THE CAULDRON: superellipse [cx, cz, ax, az, n, floor S m, floor N m]; its finger lake [x, z, rx, rz, m]; the rock knob in it. */
// (Smaller than laid out — 22 × 56 km, not 29 × 74: from its rim, the far side was lost in the haze over an empty floor.)
// (Smaller again — 20 × 34 km — its outline scalloped into cirque arcs, its floor overdeepened ~250 m to the middle, the
//  lake simply its lowest water: a flat rectangle, it read as a plain.)
const BASIN = [29, 66, 10, 17, 3, 520, 300]
/** The highland the basin is cut into: superellipse [cx, cz, ax, az, n, top m, edge km] — without it the basin's floor
 *  stood up out of the low ground round it, a tray. */
const HIGHLAND = [30, 62, 21, 38, 3, 2100, 7]
// (A roche moutonnée: short, its down-ice end the steep one.)
const ISLAND: P4[] = [[31, 60, 760, 1.4], [30.6, 62.5, 640, 1.2]]
const LAKE = [29, 70, 7, 9, 170]
/** Piedmont lobes [x, z, rx, rz, m] and terminal moraine arcs [x, z, rx, rz, m]. */
const LOBES: [number, number, number, number, number][] = [[38.5, 69, 3.5, 5, 110], [125, 81, 8, 12, 180], [94, 151, 10, 7, 150], [85, -48, 9, 7, 140], [30, 31, 5, 4, 70]]
const MORAINES: [number, number, number, number, number][] = [[29, 60, 6, 4, 40], [36, 66, 5, 6, 30]]
/** Drumlin fields [x0, x1, z0, z1, their heading °]. */
// (Only where a course runs through them — the east lobe's: alone on the open plain they read as scratches.)
// (None: even where a course runs, from the air they read as comb-tooth stripes.)
const DRUMLINS: [number, number, number, number, number][] = []
/** The apron lane: a graded bench 2 km wide round the massif's west flank ~13.5 km out, falling 450 → 80 m, its rollers
 *  (a 3 km ramp up 25–40 m, a 0.2 km lip down: at Mach 6–7 a 6–9 km hop each). */
const APRON = { off: 13.5, swing: 1.2, z0: -8, z1: 150 }

// ── primitives ──
interface PQ { d: number; A: P4; B: P4; u: number; along: number }
const pq: PQ = { d: 0, A: [0, 0, 0, 0], B: [0, 0, 0, 0], u: 0, along: 0 }
function polyQ(P: P4[], x: number, z: number): PQ {
  let best = 1e18, bi = 0, bu = 0, acc = 0, bAlong = 0
  for (let i = 0; i < P.length - 1; i++) {
    const ax = P[i][0], az = P[i][1], dx = P[i + 1][0] - ax, dz = P[i + 1][1] - az, L2 = dx * dx + dz * dz
    const u = c01(((x - ax) * dx + (z - az) * dz) / L2), px = ax + u * dx - x, pz = az + u * dz - z, d = px * px + pz * pz
    if (d < best) { best = d; bi = i; bu = u; bAlong = acc + u * Math.sqrt(L2) }
    acc += Math.sqrt(L2)
  }
  pq.d = Math.sqrt(best); pq.A = P[bi]; pq.B = P[bi + 1]; pq.u = bu; pq.along = bAlong
  return pq
}
const lerpK = (q: PQ, k: number) => q.A[k] + (q.B[k] - q.A[k]) * q.u
type Box = [number, number, number, number]
const bbox = (P: number[][], pad: number): Box => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const p of P) { a = Math.min(a, p[0]); b = Math.max(b, p[0]); c = Math.min(c, p[1]); d = Math.max(d, p[1]) } return [a - pad, b + pad, c - pad, d + pad] }
const inB = (B: Box, x: number, z: number) => x > B[0] && x < B[1] && z > B[2] && z < B[3]
interface Peak { x: number; z: number; S: number; R: number; p: number; ns: number[]; nc: number[] }
function peak(x: number, z: number, S: number, n: number, rot: number, R = ((1.15 * S) / 1000 + 0.5) * wsAt(flat(x, z)), p = 1.6 - 0.2 * flat(x, z)): Peak {
  const ns: number[] = [], nc: number[] = []
  for (let k = 0; k < n; k++) { const a = rot + (k * 2 * Math.PI) / n; ns.push(Math.sin(a)); nc.push(Math.cos(a)) }
  return { x, z, S, R, p, ns, nc }
}
function peakH(P: Peak, x: number, z: number): number {
  const dx = x - P.x, dz = z - P.z
  if (Math.abs(dx) > 1.8 * P.R || Math.abs(dz) > 1.8 * P.R) return 0
  let pd = 0
  for (let k = 0; k < P.ns.length; k++) pd = Math.max(pd, dx * P.ns[k] + dz * P.nc[k])
  pd += 0.12 * P.R * vn(dx / (0.45 * P.R), dz / (0.45 * P.R), 77)
  return pd >= P.R ? 0 : P.S * (1 - Math.max(0, pd) / P.R) ** P.p
}
const seRho = (x: number, z: number, cx: number, cz: number, ax: number, az: number, n: number) => ((Math.abs(x - cx) / ax) ** n + (Math.abs(z - cz) / az) ** n) ** (1 / n)
const RB: Record<string, Box> = Object.fromEntries(Object.entries(RANGES).map(([k, P]) => [k, bbox(P, Math.max(...P.map((p) => p[3])) * WS * 2.6 + 2)]))
const RSD: Record<string, number> = Object.fromEntries(Object.keys(RANGES).map((k) => [k, k.length * 13 + k.charCodeAt(1)]))
function rangeH(name: string, x: number, z: number): number {
  if (!inB(RB[name], x, z)) return 0
  const sd = RSD[name]
  // (Each crest line bent 5–15 km over 50: ruler-straight and parallel, they read as stamped bars.)
  const bx = x + 6 * vn(x / 30 + sd, z / 30, 405 + sd), bz = z + 6 * vn(x / 30, z / 30 + sd, 406 + sd)
  const P = RANGES[name], q = polyQ(P, bx, bz)
  // (Steep under the crest, long low flanks: as laid out, 3–4 km crests evenly over 8–13 km flanks were 19° snow
  //  hills beside the massif's rock; narrowed instead, the plain showed between the ranges.)
  const k = flat(x, z), vs = vsAt(k)
  const W = lerpK(q, 3) * wsAt(k) * (1 + 0.3 * vn(q.along / 8, 3.3, 400 + sd)), s = q.d / W
  // (Summits and saddles along it: ridged, ±0.6 km over ~10 km.)
  const rg = 1 - Math.abs(vn(q.along / 10, 5.5, 415 + sd))
  const crest = lerpK(q, 2) * vs * (1 + 0.04 * vn(q.along / 2.5, 7.7, 420 + sd)) + 800 * vs * (rg * rg - 0.45) * c01(lerpK(q, 2) / 2500)
  // (Its foothills: a low, lobed skirt out to 1.8 half-widths.)
  const sk = 0.09 * crest * (1 - c01((s - 0.7) / (1.1 + 0.5 * vn(x / 7, z / 7, 430 + sd)))) ** 2 * (0.55 + 0.45 * vn(x / 3.5, z / 3.5, 431 + sd))
  if (s >= 1) return Math.max(0, sk)
  // (A broad base to half its height, a crest on it — less pointed than laid out, (1 − s)^2.4: needles.)
  return Math.max(crest * Math.max((1 - s) ** (2.4 - 0.4 * k), (0.5 + 0.05 * k) * (1 - s ** 1.5) ** (1.5 - 0.1 * k)), sk)
}
const BKB: Record<string, Box> = Object.fromEntries(Object.entries(BLOCKS).map(([k, P]) => [k, bbox(P, 18)]))
function blockH(name: string, x: number, z: number): number {
  if (!inB(BKB[name], x, z)) return 0
  const q = polyQ(BLOCKS[name], x, z), W = lerpK(q, 3) * (1 + 0.2 * vn(q.along / 9, 2.2, 450)), s = q.d / W
  return s >= 1 ? 0 : lerpK(q, 2) * (1 - s * s) ** 1.4
}
const DOMEB: Box = [DOME.cx - DOME.ax - DOME.esc - 8, DOME.cx + DOME.ax + DOME.esc + 8, DOME.cz - DOME.az - DOME.esc - 8, DOME.cz + DOME.az + DOME.esc + 8]
function domeH(x: number, z: number): number {
  if (!inB(DOMEB, x, z)) return 0
  const D = DOME, wx = x + 4 * vn(x / 16, z / 16, 501), wz = z + 4 * vn(x / 16 + 4, z / 16, 502)
  const rho = seRho(wx, wz, D.cx, D.cz, D.ax, D.az, D.n), rock = D.rockS + (D.rockN - D.rockS) * c01((z - (D.cz - D.az)) / (2 * D.az))
  // (The ice to nothing at its margin — measured from its own outline, not a shifted one: that left a step all round;
  //  smooth, but for 12 km swells of ±50 m — 1 km bumps of 14 m read as orange peel.)
  // (Its margin tapering over its last few kilometres — a true ice sheet's, ^3/8, fell ~230 m in its last 1%: a cliff
  //  of ice all round, stepped on the grid.)
  if (rho < 1) return rock + D.ice * (1 - rho ** (4 / 3)) ** 0.6 + 50 * vn(x / 12, z / 12, 503) * (1 - rho) + 4 * vn(x / 2.2, z / 2.2, 504)
  return rock * (1 - c01(((rho - 1) * D.ax) / D.esc)) ** 1.6
}
/** How much of (x, z) (km) is the cap's ice: 1 on it, 0 off it, over its last 10% (no erosion there: smooth ice). */
function iceIn(x: number, z: number): number {
  if (!inB(DOMEB, x, z)) return 0
  return 1 - sst(0.9, 1, seRho(x + 4 * vn(x / 16, z / 16, 501), z + 4 * vn(x / 16 + 4, z / 16, 502), DOME.cx, DOME.cz, DOME.ax, DOME.az, DOME.n))
}
/** On the cap's ice. */
export function regionIce(xm: number, zm: number): boolean { return iceIn(xm / 1000, zm / 1000) > 0.7 }
function carve(h: number, P: P4[], B: Box, x: number, z: number, ww: number, raise: number): number {
  if (!inB(B, x, z)) return h
  const q = polyQ(P, x, z), W = lerpK(q, 3), F = lerpK(q, 2)
  if (q.d > W + 2.2 * ww) return h
  const t = Math.max(0, q.d - W) / ww
  const tgt = F + (q.d < W ? 18 * (1 - (q.d / W) ** 2) : 0) + 2400 * t ** 1.7
  let o = smin(h, tgt, 110)
  if (raise > 0 && q.d < W + ww) o = smax(o, F * (1 - sst(W, W + ww, q.d)) * raise, 80)
  return o
}

// ── side valleys off every trough (alternating, every 6–11 km, ~55° upstream, hanging 150–450 m, a cirque at the head);
//    the cap's rim notches; the basin's east wall's hanging valleys ──
const BRANCH: P4[][] = []
const nearSummit = (x: number, z: number, r: number) => Object.values(SUMMITS).some(([sx, sz]) => Math.hypot(sx - x, sz - z) < r)
for (const [name, P] of Object.entries(VALLEYS)) {
  if (name === 'CHANNEL') continue
  let acc = 0
  const seg: number[] = []
  for (let i = 0; i < P.length - 1; i++) { const L = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); seg.push(L); acc += L }
  let s = 4 + 3 * hj(name.length, 1), side = hj(name.length, 2) < 0.5 ? -1 : 1
  for (let k = 0; s < acc - 4; k++) {
    let a = s, i = 0
    while (a > seg[i] && i < seg.length - 1) { a -= seg[i]; i++ }
    const u = Math.min(1, a / seg[i]), A = P[i], Bp = P[i + 1]
    const x = A[0] + u * (Bp[0] - A[0]), z = A[1] + u * (Bp[1] - A[1]), F = A[2] + u * (Bp[2] - A[2]), W = A[3] + u * (Bp[3] - A[3])
    const tx = (Bp[0] - A[0]) / seg[i], tz = (Bp[1] - A[1]) / seg[i], nx = -tz * side, nz = tx * side
    const th = (50 + 15 * hj(k, 3 + name.length)) * (Math.PI / 180), dx = nx * Math.sin(th) - tx * Math.cos(th), dz = nz * Math.sin(th) - tz * Math.cos(th)
    const L = 6 + 7 * hj(k, 5 + name.length), hang = 150 + 300 * hj(k, 7), bend = (hj(k, 9) - 0.5) * 0.6
    const p0 = [x + nx * (W + 0.3), z + nz * (W + 0.3)], p1 = [p0[0] + dx * L * 0.5, p0[1] + dz * L * 0.5]
    const dx2 = dx * Math.cos(bend) - dz * Math.sin(bend), dz2 = dx * Math.sin(bend) + dz * Math.cos(bend), p2 = [p1[0] + dx2 * L * 0.5, p1[1] + dz2 * L * 0.5]
    const fw = 0.55 + 0.35 * hj(k, 11)
    if (!(name === 'CONCORDIA' && x < 14) && ![p0, p1, p2].some((p) => nearSummit(p[0], p[1], 5)) && F > 300) BRANCH.push([[p0[0], p0[1], F + hang, fw], [p1[0], p1[1], F + hang + 350, fw], [p2[0], p2[1], F + hang + 1100, fw * 1.3]])
    s += 6 + 5 * hj(k, 13 + name.length); side = -side
  }
}
for (let k = 0; k < 26; k++) {
  const a = ((k + 0.6 * (hj(k, 45) - 0.5)) / 26) * 2 * Math.PI + 0.2, ca = Math.cos(a), sa = Math.sin(a)
  const r = 1 / ((Math.abs(ca) / DOME.ax) ** DOME.n + (Math.abs(sa) / DOME.az) ** DOME.n) ** (1 / DOME.n), x = DOME.cx + ca * r, z = DOME.cz + sa * r
  // (Only a few, and broad — outlet glaciers 2–3 km wide: a notch every few kilometres read as a gear.)
  if (Object.values(VALLEYS).some((P) => Math.hypot(P[0][0] - x, P[0][1] - z) < 9) || nearSummit(x, z, 7) || hj(k, 47) < 0.72) continue
  const L = 7 + 7 * hj(k, 41), j = (hj(k, 43) - 0.5) * 0.8, cj = Math.cos(a + j), sj = Math.sin(a + j), d0 = 4 + 3 * hj(k, 49)
  BRANCH.push([[x - ca * d0, z - sa * d0, 2450, 0.9 + 0.4 * hj(k, 51)], [x + ca * 1.5, z + sa * 1.5, 1500, 1.2], [x + cj * L, z + sj * L, 550, 1.4]])
}
{
  const [cx, cz, ax, az, , fS, fN] = BASIN
  for (let k = 0; k < 9; k++) {
    const zz = cz - az + 12 + k * 8.5, x = cx + ax * 0.98, F = fS + (fN - fS) * c01((zz - (cz - az)) / (2 * az))
    if (Math.abs(zz - 72) < 6) continue
    BRANCH.push([[x, zz, F + 200, 0.6], [x + 4, zz - 1.5, F + 650, 0.7], [x + 9, zz - 3, F + 1400, 0.9]])
  }
}
const VB: Record<string, Box> = Object.fromEntries(Object.entries(VALLEYS).map(([k, P]) => [k, bbox(P, 12)]))
const BB: Box[] = BRANCH.map((P) => bbox(P, 7))
// ── the peaks: lesser ones along the ranges' crests, the named summits, the nunataks ──
const PEAKS: Peak[] = []
for (const [name, P] of Object.entries(RANGES)) {
  if (name[0] === 'W' && name[1] === 'F') continue
  if (name === 'EASTWALL') continue
  let acc = 0
  const seg: number[] = []
  for (let i = 0; i < P.length - 1; i++) { const L = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); seg.push(L); acc += L }
  let s = 3 + 4 * hj(name.length, 3)
  for (let k = 0; s < acc - 2; k++) {
    let a = s, i = 0
    while (a > seg[i] && i < seg.length - 1) { a -= seg[i]; i++ }
    const u = Math.min(1, a / seg[i]), x = P[i][0] + u * (P[i + 1][0] - P[i][0]), z = P[i][1] + u * (P[i + 1][1] - P[i][1]), H = P[i][2] + u * (P[i + 1][2] - P[i][2])
    if (!(name === 'LINK' && Math.hypot(x - 36, z - 8) < 9) && !nearSummit(x, z, 5)) PEAKS.push(peak(x, z, vsAt(flat(x, z)) * (500 + 1000 * hj(k, 7 + name.length)) * Math.min(1, H / 3000), 3 + (hj(k, 9) < 0.4 ? 1 : 0), hj(k, 11 + name.length) * 6.28))
    s += 3.5 + 5 * hj(k, 13 + name.length)
  }
}
const preBase = (x: number, z: number) => { let b = domeH(x, z); for (const r of Object.keys(RANGES)) b = Math.max(b, rangeH(r, x, z)); for (const k of Object.keys(BLOCKS)) b = Math.max(b, blockH(k, x, z)); return b }
for (const [x, z, Ht, n] of Object.values(SUMMITS)) PEAKS.push(peak(x, z, Math.max(400 + 100 * (1 - flat(x, z)), Ht * vsAt(flat(x, z)) - preBase(x, z)), n, n === 4 ? Math.PI / 4 : 0.7, undefined, 1.5 - 0.15 * flat(x, z)))
for (const [x, z, S] of NUNATAKS) PEAKS.push(peak(x, z, 0.85 * S, 3, hj(x, 5) * 6.28, ((S / 1000) * 1.4 + 0.4) * WS, 1.3))

// ── where it stands ──
/** The region stands east of the valley's east crest, and west of the massif's west flank (its foothills) — never on
 *  the massif's east flank along the shelf (km 12–102: the shelf and the east passes' glaciers stay the massif's). */
function regionMask(x: number, z: number): number {
  const lx = lineX(z)
  return (x < lx - 12 ? 1 : sst(lx + 1.5, lx + 6, x)) * (1 - sst(12, 16, z) * (1 - sst(100, 104, z)) * (1 - sst(13, 19, x)))
}

// ── per row: what reaches it (each row's cells then look at these only) ──
const ACT = { ranges: [] as string[], blocks: [] as string[], valleys: [] as string[], branches: [] as number[], peaks: [] as Peak[], dome: false, basin: false, island: false }
const ISB = bbox(ISLAND, 8)
const BASB: Box = [HIGHLAND[0] - HIGHLAND[2] - HIGHLAND[6] - 6, HIGHLAND[0] + HIGHLAND[2] + HIGHLAND[6] + 6, HIGHLAND[1] - HIGHLAND[3] - HIGHLAND[6] - 6, HIGHLAND[1] + HIGHLAND[3] + HIGHLAND[6] + 6]
/** The row at z (m): call before its cells' `regionAt`. */
export function regionRow(zm: number): void {
  const z = zm / 1000, A = ACT
  rowZ = z; rowLx = lineX(z)
  A.ranges.length = A.blocks.length = A.valleys.length = A.branches.length = A.peaks.length = 0
  for (const k in RB) if (z > RB[k][2] && z < RB[k][3]) A.ranges.push(k)
  for (const k in BKB) if (z > BKB[k][2] && z < BKB[k][3]) A.blocks.push(k)
  for (const k in VB) if (z > VB[k][2] && z < VB[k][3]) A.valleys.push(k)
  for (let b = 0; b < BB.length; b++) if (z > BB[b][2] && z < BB[b][3]) A.branches.push(b)
  for (const p of PEAKS) if (Math.abs(z - p.z) < 1.8 * p.R) A.peaks.push(p)
  A.dome = z > DOMEB[2] && z < DOMEB[3]
  A.basin = z > BASB[2] && z < BASB[3]
  A.island = z > ISB[2] && z < ISB[3]
}

/** The region's shape at (x, z) (m), before erosion — uplift, then carving — times where it stands (`regionMask`); and
 *  its erosion's depth there (`regionE`). 0 where it doesn't stand. Its row first (`regionRow`). */
export let regionE = 0
export function regionAt(xm: number, zm: number): number {
  const x = xm / 1000, z = zm / 1000
  regionE = 0
  if (x < REGION.x0 || x > REGION.x1 || z < REGION.z0 || z > REGION.z1) return 0
  const mk = regionMask(x, z)
  if (mk <= 0) return 0
  const A = ACT
  let r = 0
  for (const name of A.ranges) { const v = rangeH(name, x, z); if (v > 0) r = smax(r, v, 350) }
  for (const name of A.blocks) { const v = blockH(name, x, z); if (v > 0) r = smax(r, v, 400) }
  const dh = A.dome ? domeH(x, z) : 0
  if (dh > 0) r = smax(r, dh, 300)
  if (A.basin) {
    const [cx, cz, ax, az, n, top, edge] = HIGHLAND, rho = seRho(x + 3 * vn(x / 12, z / 12, 640), z + 4 * vn(x / 12 + 5, z / 12, 641), cx, cz, ax, az, n)
    const hl = top * (1 + 0.12 * vn(x / 9, z / 9, 642)) * (1 - c01(((rho - 1) * ax) / edge)) ** 1.6
    if (hl > 0) r = smax(r, hl, 300)
  }
  let pk = 0
  for (const P of A.peaks) pk += peakH(P, x, z)
  if (pk > 0) r += pk * (dh > 1900 ? 1 : c01(r / 1800))
  // The basin, cut deep into the uplift (a superellipse, its walls rising 2.6 km over 5 km).
  if (A.basin) {
    const [cx, cz, ax, az, n, fS, fN] = BASIN, wx = x + 3.5 * vn(x / 9, z / 9, 610), wz = z + 3.5 * vn(x / 11, z / 11 + 3, 612)
    // (Scalloped: a few cirque arcs round it.)
    const th = Math.atan2(wz - cz, wx - cx), rho = seRho(wx, wz, cx, cz, ax, az, n) * (1 + 0.1 * Math.sin(5 * th + 0.7) + 0.05 * Math.sin(9 * th + 2.1))
    if (rho < 1.6) {
      const e = 0.05, gr = Math.hypot(seRho(wx + e, wz, cx, cz, ax, az, n) - seRho(wx - e, wz, cx, cz, ax, az, n), seRho(wx, wz + e, cx, cz, ax, az, n) - seRho(wx, wz - e, cx, cz, ax, az, n)) / (2 * e)
      const dOut = Math.max(0, rho - 1) / Math.max(1e-4, gr), f = fS + (fN - fS) * c01((z - (cz - az)) / (2 * az)) + 12 * vn(x / 1.5, z / 1.5, 611) - 250 * (1 - Math.min(1, rho) ** 2)
      // (Its walls steepening to rock in their upper part — laid back from 2.6 km over 4.5.)
      const kb = flat(x, z)
      r = smin(r, f + (2600 - 300 * kb) * (dOut / (4.5 + 1.7 * kb)) ** 1.25, 150)
      if (rho < 1) r = smax(r, f, 60)
    }
  }
  if (A.island) { const q = polyQ(ISLAND, x, z), Wi = lerpK(q, 3); if (q.d < 1.6 * Wi) r = smax(r, lerpK(q, 2) * (1 - c01(q.d / Wi) ** 1.3) ** 1.8 * (1 + 0.25 * vn(x / 3, z / 3, 620)), 80) }
  // (The SERPENT's walls steeper: narrower to their tops.)
  // (CONCORDIA's as laid out: regionPost cuts its slot through the massif's crest by the same walls.)
  const ws = wsAt(flat(x, z))
  for (const name of A.valleys) r = carve(r, VALLEYS[name], VB[name], x, z, name === 'CONCORDIA' ? 3.5 : name === 'SERPENT' ? 2.6 * ws : 4 * ws, name === 'COLSOUTH' || name === 'COLNORTH' || name === 'CHANNEL' ? 0 : 1)
  // (Side valleys only cut: filling to their floors, they stood up as capsules on the open plain.)
  for (const b of A.branches) r = carve(r, BRANCH[b], BB[b], x, z, 2.2 * ws, 0)
  r *= mk
  // (Its erosion: as deep as a third of its height, to 0.9 km — two-fifths, to 1.2 km, cut gullies too deep for the
  //  lower ranges; fading out onto the cap's ice. Cut off at the ice's edge, the step in its depth — up to 0.9 km — stood
  //  along the margin as a stepped fin.)
  const ke = flat(x, z)
  if (r > 60) regionE = Math.min(1200 - 300 * ke, (0.42 - 0.08 * ke) * r) * c01((r - 60) / 240) * (1 - (dh > 1700 ? iceIn(x, z) * sst(1700, 2000, dh) : 0))
  return r
}

// ── laid over it all after erosion: CONCORDIA's slot through the massif's east crest, the lake, the lobes and moraines,
//    the drumlins, the apron lane ──
const APB: Box = [-60, 0, APRON.z0 - 4, APRON.z1 + 4]
const ROLL: number[] = []
{ let z = APRON.z0 + 6; for (let k = 0; z < APRON.z1 - 4; k++) { ROLL.push(+z.toFixed(1)); z += 7 + 4 * hj(k, 91) } }
const apronX = (z: number) => lineX(Math.max(-1, Math.min(150, z))) - (APRON.off + APRON.swing * Math.sin((2 * Math.PI * z) / 36 + 0.8))
const apronFloor = (z: number) => 450 + (80 - 450) * c01((z - APRON.z0) / (APRON.z1 - APRON.z0))
const CONB = VB.CONCORDIA
/** Smooth things over the eroded ground (m): `h` the ground there, `floor` whether it's AVALANCHE's floor (left as it
 *  is), `nearLine` m from the race's line, `half` the floor's half-width there. */
export function regionPost(h: number, xm: number, zm: number, nearLine: number, half: number): number {
  const x = xm / 1000, z = zm / 1000
  if (x < REGION.x0 || x > REGION.x1 || z < REGION.z0 || z > REGION.z1) return h
  // (CONCORDIA's slot through the crest — and its lip's apron kept off AVALANCHE's floor's edge.)
  if (inB(CONB, x, z)) h = carve(h, VALLEYS.CONCORDIA, CONB, x, z, 3.5, sst(half + 300, half + 1100, nearLine))
  // (The lake only fills what lies under its level: its shore is the basin's own contour.)
  { const [lx, lz, lrx, lrz, lh] = LAKE, le = ((x - lx) / lrx) ** 2 + ((z - lz) / lrz) ** 2; if (le < 1.3 && h < lh) h += (lh - h) * (1 - sst(0.95, 1.3, le)) }
  for (const [lx, lz, rx, rz, A] of LOBES) {
    const q = ((x - lx) / rx) ** 2 + ((z - lz) / rz) ** 2
    if (q < 1.4) h = smax(h, (q < 1 ? A * (1 - q) ** 0.8 : 0) + 35 * Math.exp(-(((Math.sqrt(q) - 1.02) / 0.05) ** 2)), 25)
  }
  for (const [mx, mz, rx, rz, A] of MORAINES) {
    const q = Math.sqrt(((x - mx) / rx) ** 2 + ((z - mz) / rz) ** 2)
    if (Math.abs(q - 1) < 0.2 && z < mz + 1) h = smax(h, h + A * Math.exp(-(((q - 1) / 0.05) ** 2)), 10)
  }
  for (const [x0, x1, z0, z1, deg] of DRUMLINS) {
    if (x < x0 - 1 || x > x1 + 1 || z < z0 - 1 || z > z1 + 1) continue
    const a = (deg * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a), u = x * sa + z * ca, v = x * ca - z * sa
    const cu = Math.floor(u / 2.6), cv = Math.floor(v / 0.9)
    let m = 0
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const ku = cu + i, kv = cv + j
      if (hj(ku * 31 + kv, 17) < 0.6) continue
      const pu = (ku + 0.5 + 0.3 * (hj(ku + kv * 7, 19) - 0.5)) * 2.6, pv = (kv + 0.5 + 0.4 * (hj(ku * 3 + kv, 23) - 0.5)) * 0.9
      const du = (u - pu) / (0.9 + 0.5 * hj(ku, kv)), dv = (v - pv) / 0.22, e = du * du + dv * dv
      if (e < 4) m = Math.max(m, (12 + 16 * hj(kv, ku)) * Math.exp(-e))
    }
    h += m * sst(0, 3, Math.min(x - x0, x1 - x, z - z0, z1 - z))
  }
  // The apron lane: cut and filled to its grade, its rollers' lips skewed ±14° by turns.
  if (inB(APB, x, z)) {
    // (Feathered wider on its uphill side, toward the massif: there the cut met the wall in a hard white crease.)
    const ax = apronX(z), d = Math.abs(x - ax), k = (1 - (x > ax ? sst(1.0, 2.5, d) : sst(1.0, 1.9, d))) * sst(APRON.z0 - 4, APRON.z0, z) * (1 - sst(APRON.z1, APRON.z1 + 4, z))
    if (k > 0) {
      let r = 0
      for (let i = 0; i < ROLL.length; i++) {
        const zl = ROLL[i] + 0.25 * (x - ax) * (i & 1 ? 1 : -1), A = 25 + 15 * hj(i, 93)
        if (z > zl - 3 && z < zl) r += A * ((z - zl + 3) / 3)
        else if (z >= zl && z < zl + 0.2) r += A * (1 - (z - zl) / 0.2)
      }
      // (Cut into the slope only, its rollers on what's left: filled up to grade where the ground was low, it stood out of
      //  the plain as a flat embankment with straight edges.)
      const tgt = apronFloor(z) + 6 * fbmR(x / 1.3, z / 1.3, 2, 95)
      if (h > tgt) h += (tgt - h) * k
      h += r * k
    }
  }
  return Math.max(0, h)
}
/** Whether `regionPost` touches (x, z) at all (m): cheap, for the cells it doesn't. */
const POSTB: Box[] = [CONB, APB, [LAKE[0] - LAKE[2] * 1.2, LAKE[0] + LAKE[2] * 1.2, LAKE[1] - LAKE[3] * 1.2, LAKE[1] + LAKE[3] * 1.2],
  ...LOBES.map(([x, z, rx, rz]): Box => [x - rx * 1.2, x + rx * 1.2, z - rz * 1.2, z + rz * 1.2]),
  ...MORAINES.map(([x, z, rx, rz]): Box => [x - rx * 1.25, x + rx * 1.25, z - rz * 1.25, z + rz * 1.25]),
  ...DRUMLINS.map(([x0, x1, z0, z1]): Box => [x0 - 1, x1 + 1, z0 - 1, z1 + 1])]
export function regionPostAt(xm: number, zm: number): boolean {
  const x = xm / 1000, z = zm / 1000
  for (const B of POSTB) if (inB(B, x, z)) return true
  return false
}
