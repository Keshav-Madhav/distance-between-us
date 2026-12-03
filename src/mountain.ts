// A mountain course's land (docs/AVALANCHE.md): the massif round the line, as a height tile added to the world's
// ground (terrain.ts setLand — the gorges' own mechanism, without their walls or caves). Along the line the floor
// falls as the course's `top` says; across it the floor is a shallow trough `half` wide. Then a glacial valley's
// walls: a U-trough's steep lower wall, its shoulder (a bench), and the upper wall steepening to a sharp crest — cut
// by cirques (armchair hollows: flat floors, back walls up to the crest; between two the crest is a knife-edge, where
// three meet a horn), hanging side valleys, and gullies. Past the crest the outer flank falls, concave, to an apron.
// On the crest: a few great summits (pyramids, arêtes on their corners), cols at irregular intervals, and two passes
// across the whole massif (a saddle 420 m over the floor each side, a glacier falling from it to the plain) for races
// to come. At the head the walls close round the valley — the cirque the snow comes down, a horn behind it. Then
// everything off the floor is eroded: valleys and spurs down every slope, branching as they go (an erosion filter on
// the slopes' own directions). The race's floor is the tile it was, to the bit.
// The same tile stands in POLAR SHELF's open world (main.ts FREE_MOUNTAIN). Built in bands of rows, in workers
// (landjob.ts startMountain), cached.
import { fbmR, LAND_STEP, sst, vn } from './land'
import { REGION, regionAt, regionE, regionPost, regionPostAt, regionRow } from './region'

/** What the massif is built from: a mountain course's line and shape (course.ts CourseDef has them; avashape.ts
 *  AVA_SHAPE is AVALANCHE's, for the workers). */
export interface MountainCourse {
  id: string; km: number; xAt?: (z: number) => number
  mountain?: { top: (z: number) => number; half: (z: number) => number; wall: (z: number) => number; flank?: (z: number) => number; floor?: (z: number, a: number, half: number) => number }
}

/** `soft`, `peak`: its coarse twins' filter (terrain.ts coarseOf). */
export interface MountainTile { x0: number; z0: number; step: number; nx: number; nz: number; h: Float32Array; soft: number; peak: number }
export type MountainSpec = Omit<MountainTile, 'h'>
/** Which of the two grids: the massif's own at 60 m (`fine`: the race's ground, and the open world's near it) or the
 *  region round it at 120 m (`region`). One height field H fills both, split by a weight w — 1 in the fine grid's core,
 *  falling to 0 over its last 3 km: the fine grid holds w·H, the region (1 − w)·H; added, H. */
export type MountainGrid = 'fine' | 'region'
/** The fine grid's fade at its edges (m). */
const PART = 3000

const fract = (x: number) => x - Math.floor(x)
/** 0…1 from an integer and a seed. */
const hj = (k: number, sd: number) => fract(Math.sin(k * 127.1 + sd * 311.7) * 43758.5453)
/** 0…1 from two integers and a seed (the erosion's cells). */
function ih(ix: number, iz: number, sd: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(sd, 1442695041)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
const c01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)
/** Smooth min / max, blended over `k` metres. */
const smin = (a: number, b: number, k: number) => { const h = c01(0.5 + (0.5 * (b - a)) / k); return b + (a - b) * h - k * h * (1 - h) }
// (Its blend narrows as both near 0: smax(0, 0, k) is k/4 — a plateau over the whole plain.)
const smax = (a: number, b: number, k: number) => -smin(-a, -b, Math.min(k, 0.25 * Math.max(a, b) + 1e-3))

/** The valley's head (m, on the line): the cornice's back edge (course.ts AVALANCHE_TOP). Behind it the walls close
 *  round, radially. */
const HEAD = -12500
/** The massif's reach either side of the line (m): its aprons end inside this. */
const REACH = 21000
/** The apron's width past the flank's foot (m). */
const APW = 4000
/** The passes, [z (m) where each leaves the valley's floor, side]: the crest falls to a saddle 420 m over the floor
 *  (level across its ~2.6 km lip), the slot flaring to ~6 km mouths, walls under 35°; it leaves the valley ~45° down it
 *  and swings square across the outer flank (PASS_SK), a glacier 2.5 km wide falling from it to the plain at 8–11°. Two
 *  pairs, each side's ~7 km from the other's — a Z through the valley (a traverse: in, a 45° bend onto the floor, down
 *  it, a 45° bend out), and on level floor (pass 1 off the couloir's rollover). */
//  (Its third, the way it swings: E17 and W86 swing up the valley as they go out, W24 and E94 down it — so a traverse
//  in by one and out by its pair bends 45° down the floor and 45° out: built all one way, entering heading up the
//  valley, it needed a 135° turn on a 3 km floor.)
export const MTN_PASSES: [number, number, number][] = [[17000, 1, -1], [24000, -1, 1], [86000, -1, -1], [94000, 1, 1]]
/** How far down the valley (m) a pass's line has swung by the time it's crossed its inner wall. */
const PASS_SK = 4000
const passSk = (a: number, half: number) => PASS_SK * sst(half + 200, half + 6500, a)
/** A pass's line in the valley's frame: within its band, its side's cells take the row of z′ (the pass straight across
 *  in z′) — z′ = z − sk·w(u), u the distance down the valley from the pass's line; the band wide enough (sk·w′ < 1) that
 *  z′ only grows with z. */
const passFrame = (z: number, zp: number, sk: number) => z - sk * (1 - sst(6500, 14500, Math.abs(z - zp - sk)))
/** The east shelf: a ledge round the outer flank along the ~700 m contour, km 26 → 96, its floor 2.5 km wide falling
 *  900 → 300 m, a low rim on its outer edge (a road for races to come: SHELF ROAD). */
const SHELF = { z0: 26000, z1: 96000, h0: 900, h1: 300, half: 1250 }
/** The erosion: its first octave's cell (m) — valleys ~2/3 of that apart — and how many octaves (each half the last).
 *  Worked out on every other cell, every other row (120 m: its finest valleys are ~500 m apart), the rows between
 *  blended. */
const ER_CELL = 6000, ER_OCT = 3

/** A cross-section's shape at one row, one side (all heights absolute, m; distances from the line). */
interface Row {
  base: number; half: number; Hc: number; pass: number
  /** The lower wall's foot, its top (the bench), the upper wall's foot, the crest. */
  as: number; ab: number; au: number; C: number
  Hl: number; Hb: number; Hup: number
  /** The outer flank: its length, its concavity; the apron's height. */
  D: number; p: number; AP: number
  /** Each side's slope at the crest (inner, outer): the crest is rounded between them. */
  si: number; so: number
}
const newRow = (): Row => ({ base: 0, half: 0, Hc: 0, pass: 0, as: 0, ab: 0, au: 0, C: 0, Hl: 0, Hb: 0, Hup: 0, D: 1, p: 2, AP: 0, si: 1, so: 1 })
/** The crest's rounding (m): a knife-edge one cell wide, running across the 60 m grid, zigzagged cell to cell — a saw
 *  along every skyline. */
const CREST_K = 180
const inner = (P: Row, a: number) => P.base + P.Hl * sst(P.as, P.ab, a) + P.Hb * c01((a - P.ab) / (P.au - P.ab)) + P.Hup * c01((a - P.au) / (P.C - P.au)) ** 1.3
const outer = (P: Row, d: number) => { const t = 1 - Math.min(1, d / P.D), u = 1 - c01((d - 0.8 * P.D) / APW); return smax(P.Hc * (P.p === 2 ? t * t : t ** P.p), P.AP * u * u, 80) }
/** The section without its noise (cirques' floors). */
const prof = (P: Row, a: number) => (a < P.C ? inner(P, a) : outer(P, a - P.C))

/** A pyramid: `n` faces, an arête on each corner, concave (`p`). Its faces reach `R` from its summit (its corners
 *  further). */
interface Peak { x: number; z: number; S: number; R: number; p: number; ns: number[]; nc: number[]; reach: number; sd: number }
function peak(x: number, z: number, S: number, n: number, rot: number, R = 1.15 * S + 500, p = 1.6): Peak {
  const ns: number[] = [], nc: number[] = []
  for (let k = 0; k < n; k++) { const a = rot + (k * 2 * Math.PI) / n; ns.push(Math.sin(a)); nc.push(Math.cos(a)) }
  return { x, z, S, R, p, ns, nc, reach: (1.15 * R) / Math.cos(Math.PI / n), sd: Math.floor(x * 0.37 + z * 0.11) & 1023 }
}
function peakH(P: Peak, x: number, z: number): number {
  const dx = x - P.x, dz = z - P.z
  if (dx > P.reach || dx < -P.reach || dz > P.reach || dz < -P.reach) return 0
  let pd = 0
  for (let k = 0; k < P.ns.length; k++) pd = Math.max(pd, dx * P.ns[k] + dz * P.nc[k])
  // (Its faces and corners broken a little: perfect pyramids read as stamped diamonds from the air.)
  pd += 0.12 * P.R * vn(dx / (0.45 * P.R), dz / (0.45 * P.R), P.sd)
  return pd >= P.R ? 0 : P.S * (1 - Math.max(0, pd) / P.R) ** P.p
}
/** A cirque: a bowl `R` round, its floor `F`, its back wall up to `rim` (over the crest: it steepens the face below
 *  the crest, never notches it). */
interface Cirque { x: number; z: number; R: number; F: number; rim: number }
/** An outlet glacier down the outer flank from the crest at `z`: a U-trough, ending in a lobe on the plain. */
interface Glacier { z: number; side: number; pass: boolean; w: number; ph: number; sw: number }
type Lobe = [x: number, z: number, rz: number, rx: number, h: number]

/** One course's massif: where its tile lies, the rows' shape, and everything placed on it. */
interface Ctx {
  spec: MountainSpec; M: NonNullable<MountainCourse['mountain']>; L: number; z1: number
  lineX: (z: number) => number; cxH: number; Cref: number
  rowOf: (z: number, side: number, s: number, P: Row) => Row
  sOf: (z: number, side: number) => number
  peaks: Peak[]; cirques: Cirque[]; glaciers: Glacier[]; lobes: Lobe[]
  /** The east shelf's line (m off the line), every 500 m from SHELF.z0 − 6 km. */
  shelfS: number[]
  /** The region's grid (120 m). */
  rspec: MountainSpec
}
const shelfH = (z: number) => SHELF.h0 + (SHELF.h1 - SHELF.h0) * c01((z - SHELF.z0) / (SHELF.z1 - SHELF.z0))
const CTX = new Map<string, Ctx>()
const gBend = (g: Glacier, d: number) => g.z + 900 * Math.sin(d / 4500 + g.ph) * sst(0, 3000, d)

function ctxOf(def: MountainCourse): Ctx {
  const had = CTX.get(def.id)
  if (had) return had
  const M = def.mountain!, L = def.km * 1000, step = LAND_STEP
  const z0 = -32000, z1 = L + 22000
  // (Past the finish the valley runs on along the line's own heading there — the runoff goes that way, and a valley
  //  stopped dead at the finish put the runout's floor under its wall.)
  const dxL = (def.xAt!(L) - def.xAt!(L - 200)) / 200
  const lineX = (z: number) => (z > L ? def.xAt!(L) + (z - L) * dxL : def.xAt!(Math.max(0, z)))
  const cxH = lineX(HEAD)
  let xmin = Infinity, xmax = -Infinity
  for (let z = z0; z <= z1; z += 500) { const x = lineX(z); xmin = Math.min(xmin, x); xmax = Math.max(xmax, x) }
  const x0 = Math.floor((xmin - REACH) / step) * step
  const nx = Math.ceil((xmax + REACH - x0) / step) + 1, nz = Math.ceil((z1 - z0) / step) + 1
  const flankOf = (zc: number) => (M.flank ? M.flank(zc) : M.half(zc) + 4200)

  // The cols: the crest dips to a window on the plain every 8–20 km, each side its own.
  const cols: [number, number, number][][] = [[], []]
  // The great summits (z, side, height, faces): irregular, alternating sides; and lesser ones between.
  const SUMMITS: [number, number, number, number][] = [
    [6000, 1, 650, 3], [32000, -1, 950, 3], [38000, 1, 2300, 4], [50000, 1, 1000, 4], [64000, -1, 2600, 3],
    [79000, 1, 800, 3], [108000, 1, 2300, 4],
    // (Down the tail the range steps down — ~4, 3, 2, 1.5, 1 km — not dying at the runout into a featureless swell.)
    [116000, -1, 2400, 3], [128000, 1, 2600, 4], [141000, -1, 1800, 3], [153000, 1, 1400, 4], [163000, -1, 1000, 3],
  ]
  for (const [si, side] of [[0, -1], [1, 1]]) {
    let z = 3000 + 6000 * hj(si, 5)
    for (let k = 0; z < 125000; k++) {
      // (Nor where CONCORDIA cuts the east crest, km 110–125.)
      const near = MTN_PASSES.some(([p, ps, sw]) => ps === side && Math.abs(z - p - sw * PASS_SK) < 9000) || (side > 0 && z > 108000 && z < 126000) || SUMMITS.some((m) => m[1] === side && Math.abs(z - m[0]) < 1.5 * m[2] + 1500)
      // (Shallow — a third to a fifth off the crest: deep, they looked like ways through and stood 1.2–2 km over the floor.)
      if (!near) cols[si].push([z, 0.18 + 0.15 * hj(k, 11 + si), 1100 + 600 * hj(k, 13 + si)])
      z += 8000 + 12000 * hj(k, 17 + si)
    }
  }
  // (Each pass's saddle, level across its lip: the floor's height where it leaves it — following the floor through the
  //  couloir's rollover, the lip sloped 380 m sideways.)
  const saddle = MTN_PASSES.map(([zp]) => M.top(zp) + 36 + 420)
  let pIdx = -1
  const passK = (z: number, side: number) => {
    let k = 0
    pIdx = -1
    for (let n = 0; n < MTN_PASSES.length; n++) {
      const [zp, ps] = MTN_PASSES[n]
      if (ps !== side) continue
      const kk = 1 - sst(1300, 6000, Math.abs(z - zp))
      if (kk > k) { k = kk; pIdx = n }
    }
    return k
  }

  // The along-crest coordinate the noise runs on: up the right side, round the head, down the left — continuous, and
  // never the same both sides.
  let Cref = 2000
  const sOf = (z: number, side: number) => (side > 0 ? -z : z - 2 * HEAD + Math.PI * Cref)
  function rowOf(z: number, side: number, s: number, P: Row): Row {
    const zc = Math.min(L, Math.max(0, z)), top = M.top(Math.max(HEAD, z)), half = M.half(zc)
    const wk = 1 - 0.75 * sst(L, L + 14000, z), wall = M.wall(zc) * wk
    const pk = z < HEAD ? 0 : passK(z, side), sad = pIdx >= 0 ? saddle[pIdx] : 0
    let col = 1
    if (z > 0) for (const c of cols[side > 0 ? 1 : 0]) { const t = (z - c[0]) / c[2]; if (t * t < 9) col *= 1 - c[1] * Math.exp(-t * t) }
    // (The head's amphitheatre: behind the grid the walls grow round the headwall, to 1.75 km over the cornice and ~3 km
    //  out — a low ramp between levees, before.)
    const hk = z < 0 ? sst(0, -HEAD, -z) : 0
    // (Round the head the rim rises and falls with the angle — a circle of one height read as a volcano's.)
    //  (Its angle from s: 0 and π where the head meets the side walls, where it fades out.)
    const rim = z < HEAD ? 1 + 0.22 * vn(s / 2300, 9.7, 79) * Math.sin(c01((s + HEAD) / (Math.PI * Cref)) * Math.PI) : 1
    // (Each side's crest its own, rising and falling ±20% over ~11 km: the same wall for 60 km read as extruded.)
    let Hrel = wall * (1 + 0.75 * hk) * rim * col * (1 + 0.2 * vn(s / 11000, 0.3, 61) + 0.08 * vn(s / 4200, 0.7, 67))
    const Hfull = top + 36 + Hrel
    if (pk > 0) Hrel += (Math.min(Hrel, sad - top - 36) - Hrel) * pk
    // (The left side's walls a quarter wider than the right's: two mirrored sides read as made.)
    let cw = (1800 + 0.62 * wall + 800 * vn(s / 26000, 2.1, 77)) * (side < 0 ? 1.25 : 1)
    // (On the shoulder the massif falls away close by: the plain is in sight from the grid.)
    if (z < 9000) cw = Math.min(cw, flankOf(zc) - half - 300)
    if (z < 0) cw += (2400 - cw) * hk
    P.base = top + 36; P.half = half; P.pass = pk
    P.as = 0.8 * half; P.C = half + cw
    // (The trough's shoulder comes and goes, none to 1.5 km wide: a bench all the way down read as a road along the
    //  valley. None round the head: its walls rise straight from the cornice.)
    const bn = vn(s / 9000, 4.4, 71), span = P.C - P.as, wl = Math.min(900, 0.35 * span), wb = Math.min(1500, 0.3 * span) * c01(0.15 + 0.85 * bn) * (1 - hk)
    P.ab = P.as + wl; P.au = P.ab + wb
    P.Hl = Math.min(650, 0.3 * Hrel) * (0.8 + 0.3 * vn(s / 3700, 6.1, 73)); P.Hb = 0.15 * wb
    P.Hc = P.base + Hrel; P.Hup = Hrel - P.Hl - P.Hb
    // (Through a pass the flank's reach holds — the saddle's glacier falls the further, gentler — so the massif's outline
    //  doesn't pinch there.)
    // (The highest ground falls the steeper: at the head, 6 km up, a flank as long as the rest's made it a volcano.)
    const Dn = Math.max(1500, (1.6 - 0.8 * sst(3500, 6000, Hfull)) * Hfull + 2200 + 1200 * vn(s / 16000, 1.3, 83))
    // (Through a pass, a straight ramp at ~11° (or longer, gentler, where the saddle's low) — concave, it was 20–35°.)
    P.D = Dn + (Math.max(sad / 0.19, 0.8 * Dn) - Dn) * pk; P.p = 2 - pk; P.AP = 0.075 * P.Hc + 40
    P.si = (1.3 * P.Hup) / Math.max(1, P.C - P.au); P.so = (P.p * P.Hc) / P.D
    return P
  }
  const RT = newRow()
  Cref = rowOf(HEAD, 1, -HEAD, RT).C

  // Features, placed on the crest by the rows.
  const peaks: Peak[] = [], cirques: Cirque[] = [], glaciers: Glacier[] = [], lobes: Lobe[] = []
  const atCrest = (z: number, side: number) => lineX(z) + side * rowOf(z, side, sOf(z, side), RT).C
  // (One arête along the crest each way for the four-sided ones; the three-sided turned at random.)
  for (const [z, side, S, n] of SUMMITS) peaks.push(peak(atCrest(z, side), z, S, n, n === 4 ? Math.PI / 4 : hj(z, 3) * 6.283))
  // And lesser peaks scattered along both crests, 5–13 km apart, 0.4–1.2 km over it (from afar a level crest with a
  // few summits read as a loaf), off the passes and clear of the great ones.
  for (const [si, side] of [[0, -1], [1, 1]]) {
    let z = 2000 + 4000 * hj(si, 61)
    for (let k = 0; z < 160000; k++) {
      const clear = !MTN_PASSES.some(([p, ps, sw]) => ps === side && Math.abs(z - p - sw * PASS_SK) < 8000) && !(side > 0 && z > 109000 && z < 126000) && !SUMMITS.some((m) => m[1] === side && Math.abs(z - m[0]) < 1.15 * m[2] + 2500)
      const P = rowOf(z, side, sOf(z, side), RT)
      if (clear) peaks.push(peak(atCrest(z, side), z, (400 + 800 * hj(k, 63 + si)) * Math.min(1, 0.3 + (P.Hc - P.base) / 1500), 3 + (hj(k, 65 + si) < 0.4 ? 1 : 0), hj(k, 67 + si) * 6.283))
      z += 5000 + 8000 * hj(k, 69 + si)
    }
  }
  // The head: a horn behind the cirque (an arête pointing down the valley, over the snow's start), and teeth on the
  // cirque's rim.
  const headAt = (phi: number, r: number): [number, number] => [cxH + Math.sin(phi) * r, HEAD - Math.cos(phi) * r]
  const headRow = (phi: number) => rowOf(HEAD, phi >= 0 ? 1 : -1, -HEAD + (Math.PI / 2 - phi) * Cref, RT)
  { const [x, z] = headAt(0, Cref + 250); peaks.push(peak(x, z, 850, 3, -Math.PI / 3, 1500, 1.4)) }
  for (const [deg, S] of [[-80, 420], [-38, 520], [35, 480], [78, 380]]) {
    const phi = (deg * Math.PI) / 180, [x, z] = headAt(phi, headRow(phi).C)
    peaks.push(peak(x, z, S, 3, hj(deg, 7) * 6.283))
  }
  const peakSum = (x: number, z: number) => { let s = 0; for (const p of peaks) s += peakH(p, x, z); return s }
  // The glaciers: from each pass, both sides; two more from cirques.
  // (A pass's: its floor 2.5 km wide, 250 m under its banks, on the pass's own swung line.)
  for (const [z, side, sw] of MTN_PASSES) glaciers.push({ z, side, pass: true, w: 2780, ph: 0, sw })
  // (The east one from km 113 is CONCORDIA's slot now: region.ts.)
  glaciers.push({ z: 52000, side: -1, pass: false, w: 1000, ph: 1.1, sw: 0 })
  // Cirques along the crest: under it on the valley's side, and on the outer side between them (staggered: the crest
  // between is a knife-edge).
  const cirque = (x: number, z: number, R: number, P: Row, aC: number, side: number) => {
    const xr = lineX(z) + side * P.C
    cirques.push({ x, z, R, F: prof(P, aC) + peakSum(x, z) * (aC < P.C ? sst(P.au, P.C, aC) : 1) - 25, rim: P.Hc + peakSum(xr, z) + 250 })
  }
  for (const [si, side] of [[0, -1], [1, 1]]) {
    for (const face of [-1, 1]) {
      let z = HEAD + 1500 + (face > 0 ? 1300 : 0) + 1000 * hj(si, 21)
      for (let k = 0; z < (face < 0 ? 128000 : 125000); k++) {
        const P = rowOf(z, side, sOf(z, side), RT)
        const skip = MTN_PASSES.some(([p, ps, sw]) => ps === side && Math.abs(z - p - (sw * PASS_SK) / 2) < PASS_SK / 2 + 7500) || (side > 0 && z > 110000 && z < 124000) || (face > 0 && glaciers.some((g) => g.side === side && Math.abs(z - g.z) < 3000))
        // (Scattered, 2–7 km apart, 0.8–2.5 km round: evenly spaced and alike they read as beads on a string.)
        let R = Math.min(0.75 * (P.Hc - P.base) + 300, 800 + 1700 * hj(k, 41 + si * 2 + (face > 0 ? 1 : 0)) ** 2)
        if (face < 0) R = Math.min(R, (P.C - P.au) / 1.05)
        if (!skip && R > 450) { const aC = P.C + face * 0.9 * R; cirque(lineX(z) + side * aC, z, R, P, aC, side) }
        z += 2000 + 5000 * hj(k, 23 + si * 2 + (face > 0 ? 1 : 0))
      }
    }
  }
  // (A big one at each cirque glacier's head.)
  for (const g of glaciers) if (!g.pass) { const P = rowOf(g.z, g.side, sOf(g.z, g.side), RT), aC = P.C + 0.9 * 1500; cirque(lineX(g.z) + g.side * aC, g.z, 1500, P, aC, g.side) }
  // The head's own: in the radial wall, and behind it.
  for (const [deg, face, R] of [[-55, -1, 850], [0, -1, 900], [52, -1, 850], [-28, 1, 1100], [26, 1, 1100]]) {
    const phi = (deg * Math.PI) / 180, P = headRow(phi), aC = P.C + face * 0.95 * R, [x, z] = headAt(phi, aC)
    cirques.push({ x, z, R, F: prof(P, aC) + peakSum(x, z) - 60, rim: P.Hc + peakSum(...headAt(phi, P.C)) + 250 })
  }
  // Each glacier's lobe on the plain past its flank's foot (piedmont ice, ~110 m), and nunataks (rock peaks out of the
  // apron) beyond the front.
  for (const g of glaciers) {
    const P = rowOf(g.z, g.side, sOf(g.z, g.side), RT), d = Math.min(0.9 * P.D, REACH - 3500 - P.C)
    // (A pass's lobe's crown off its line: on it, a 20–60 m rise at the trough's exit made a blind kicker.)
    lobes.push([lineX(g.z) + g.side * (P.C + d), g.pass ? g.z + g.sw * (PASS_SK + 2200) : gBend(g, d), 4200, 3000, 130])
  }
  for (const [si, side] of [[0, -1], [1, 1]])
    for (let k = 0; k < 3; k++) {
      const z = 8000 + k * 48000 + 20000 * hj(k, 31 + si), P = rowOf(z, side, sOf(z, side), RT)
      const a = Math.min(REACH - 2600, P.C + 0.8 * P.D + 1200 + 1800 * hj(k, 33 + si)), S = 300 + 500 * hj(k, 35 + si)
      peaks.push(peak(lineX(z) + side * a, z, S, 3 + (k & 1), hj(k, 37 + si) * 6.283, 1.3 * S + 300, 1.3))
    }
  // (And down the tail, where the walls have sunk, rock through the ice field either side — not now: lone stamped
  //  pyramids on the plain; the region's ranges stand there.)
  for (let k = 0; k < 0; k++) {
    const side = k & 1 ? 1 : -1, z = 118000 + k * 5800 + 2500 * hj(k, 51), P = rowOf(z, side, sOf(z, side), RT)
    const a = Math.min(REACH - 2600, P.C + 800 + 7000 * hj(k, 53)), S = 250 + 450 * hj(k, 55)
    peaks.push(peak(lineX(z) + side * a, z, S, 3 + (k % 3 === 0 ? 1 : 0), hj(k, 57) * 6.283, 1.3 * S + 300, 1.3))
  }
  // The shelf's line: where the bare flank (its row's own section) stands at the shelf's height, smoothed over ±4 km.
  const shelfA: number[] = []
  for (let z = SHELF.z0 - 6000; z <= SHELF.z1 + 6000; z += 500) {
    const P = rowOf(z, 1, sOf(z, 1), RT), H = shelfH(z)
    let lo = P.C, hi = P.C + P.D
    for (let it = 0; it < 30; it++) { const m = 0.5 * (lo + hi); if (outer(P, m - P.C) > H) lo = m; else hi = m }
    shelfA.push(0.5 * (lo + hi))
  }
  const shelfS = shelfA.map((_, k) => { let t = 0, n = 0; for (let q = Math.max(0, k - 8); q <= Math.min(shelfA.length - 1, k + 8); q++) { t += shelfA[q]; n++ } return t / n })
  // The region round it: 120 m, the massif's own frame.
  const RX0 = REGION.x0 * 1000, RX1 = REGION.x1 * 1000, RZ0 = REGION.z0 * 1000, RZ1 = REGION.z1 * 1000, rstep = 2 * step
  const rspec: MountainSpec = { x0: RX0, z0: RZ0, step: rstep, nx: Math.round((RX1 - RX0) / rstep) + 1, nz: Math.round((RZ1 - RZ0) / rstep) + 1, soft: 4, peak: 0.55 }
  const C: Ctx = { rspec, spec: { x0, z0, step, nx, nz, soft: 8, peak: 0.55 }, M, L, z1, lineX, cxH, Cref, rowOf, sOf, peaks, cirques, glaciers, lobes, shelfS }
  CTX.set(def.id, C)
  return C
}

/** Where a course's mountain tile lies — its fine grid, or the region's (cheap: no heights). */
export function mountainSpec(def: MountainCourse, grid: MountainGrid = 'fine'): MountainSpec { const X = ctxOf(def); return grid === 'fine' ? X.spec : X.rspec }

// The erosion filter (after Clay John's "eroded terrain noise"): in each octave, stripes running straight down the
// slope — cosines along the contour — jittered cell by cell and blended; the next octave's run down the slope as the
// last ones left it, so the small valleys branch off the big ones. Its output: eV (−1…1: ridges +, valleys −) and its
// derivatives (per octave cell).
let eV = 0, eX = 0, eZ = 0
function eros(px: number, pz: number, dx: number, dz: number, sd: number, ridged: boolean): void {
  const cx0 = Math.round(px - 0.25), cz0 = Math.round(pz - 0.25)
  let va = 0, vx = 0, vz = 0, wt = 0
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      const cx = cx0 + i, cz = cz0 + j
      const qx = px - cx - 0.5 * ih(cx, cz, sd), qz = pz - cz - 0.5 * ih(cx, cz, sd + 7)
      // (A kernel that reaches 0 at 1.25 cells: these nine cells are then every cell in reach. A Gaussian's tail,
      //  cut off where the nine changed, stepped the result — a cliff line every cell.)
      const d2 = qx * qx + qz * qz
      if (d2 >= 1.5625) continue
      // (Each cell's stripes their own spacing, ±30%: all alike, spurs seen end-on lined up as the teeth of a saw.)
      const fk = 0.7 + 0.6 * ih(cx, cz, sd + 13)
      const w0 = 1 - d2 / 1.5625, w = w0 * w0 * w0, m = 6.2832 * fk * (qx * dx + qz * dz)
      wt += w
      if (ridged) {
        // (Sharp crests, rounded hollows — arêtes over glacier troughs — where a cosine is soft both ways.)
        const sh = Math.sin(0.5 * m), ch = Math.cos(0.5 * m), sg = sh < 0 ? -1 : 1
        va += (1 - 2 * sh * sg) * w; vx -= sg * ch * fk * dx * w; vz -= sg * ch * fk * dz * w
      } else { const sn = Math.sin(m); va += Math.cos(m) * w; vx -= sn * fk * dx * w; vz -= sn * fk * dz * w }
    }
  eV = va / wt; eX = vx / wt; eZ = vz / wt
}

const FINE: [number, number][] = [[700, 103], [330, 107]]

/** A course's mountain, rows `ja` … `jb` of one of its grids: their heights, row after row. Each band is built whole
 *  (it needs five rows either side), so the bands of a tile join exactly. */
export function mountainRows(def: MountainCourse, ja: number, jb: number, grid: MountainGrid = 'fine'): Float32Array {
  const X = ctxOf(def), { M, L, z1, lineX, cxH, Cref, rowOf, sOf } = X, G = grid === 'fine' ? X.spec : X.rspec, { x0, z0, step, nx, nz } = G
  const F = X.spec, fx1 = F.x0 + (F.nx - 1) * F.step, fz1 = F.z0 + (F.nz - 1) * F.step, fine = grid === 'fine'
  // (The weight: the fine grid's share of H here.)
  const wOf = (x: number, z: number) => sst(0, PART, Math.min(x - F.x0, fx1 - x, z - F.z0, fz1 - z))
  // (Worked on every other cell on the fine grid, every cell on the region's: its finest stripes stay ≥ 5 cells.)
  const ES = step < 100 ? 2 : 1, sk = step / 60
  // (Five rows either side: the erosion's slopes reach two rows, the odd rows blend from the even ones beside, and the
  //  last two passes each read a cell's neighbours.)
  const ra = Math.max(0, ja - 5), rb = Math.min(nz, jb + 5), NR = rb - ra
  // Per cell: B the shape (everything but the erosion and the rock), E the erosion's depth here (m), A the rock and
  // the finest gullies; then S the erosion (m), on the even cells of the even rows, the rest blended.
  const B = new Float32Array(NR * nx), E = new Float32Array(NR * nx), A = new Float32Array(NR * nx), S = new Float32Array(NR * nx)
  // (The wall's first 180 m left out of the smoothing: it carries the floor's serac steps out to their ends.)
  const edge = new Uint8Array(NR * nx)
  // (Each cell's share of H, for the smooth things laid over it after erosion.)
  const SH = new Float32Array(NR * nx)
  // The region's land first (region.ts), on its own: on the fine grid only every other cell of every other row (it's
  // shaped at 120 m), the rest blended from those — a quarter of the work.
  const RS = step < 100 ? 2 : 1, RG = new Float32Array(NR * nx), RGE = new Float32Array(NR * nx)
  for (let r = 0; r < NR; r++) {
    const j = ra + r
    if (RS === 2 && j & 1) continue
    const z = z0 + j * step
    regionRow(z)
    for (let i = 0; i < nx; i += RS) { const q = r * nx + i; RG[q] = regionAt(x0 + i * step, z); RGE[q] = regionE }
  }
  if (RS === 2) for (let r = 0; r < NR; r++) {
    const j = ra + r, ev = !(j & 1)
    for (let i = 0; i < nx; i++) {
      const q = r * nx + i, ip = i + 1 < nx ? 1 : 0
      if (ev && !(i & 1)) continue
      if (ev) { RG[q] = 0.5 * (RG[q - 1] + RG[q + ip]); RGE[q] = 0.5 * (RGE[q - 1] + RGE[q + ip]) }
      else if (r > 0 && r < NR - 1) {
        if (!(i & 1)) { RG[q] = 0.5 * (RG[q - nx] + RG[q + nx]); RGE[q] = 0.5 * (RGE[q - nx] + RGE[q + nx]) }
        else { RG[q] = 0.25 * (RG[q - nx - 1] + RG[q - nx + ip] + RG[q + nx - 1] + RG[q + nx + ip]); RGE[q] = 0.25 * (RGE[q - nx - 1] + RGE[q - nx + ip] + RGE[q + nx - 1] + RGE[q + nx + ip]) }
      }
    }
  }
  const R0 = newRow(), R1 = newRow(), RT = newRow()
  const pk: Peak[] = [], cq: Cirque[] = [], gl: Glacier[] = [], lb: Lobe[] = []
  // (The rows of a pass's frame, by z′ to 5 m: each cell of its band takes one.)
  const frame = new Map<number, Row>()
  // (The last hanging valley's own sizes: the next cell's is nearly always the same one.)
  let hvK = NaN, hvW = 0, hvD = 0, hvH = 0
  const frameRow = (zf: number, side: number) => {
    const k = Math.round(zf / 5) * 2 + (side > 0 ? 1 : 0)
    let P = frame.get(k)
    if (!P) { const zq = Math.round(zf / 5) * 5; P = rowOf(zq, side, sOf(zq, side), newRow()); frame.set(k, P) }
    return P
  }
  for (let r = 0; r < NR; r++) {
    const j = ra + r, z = z0 + j * step
    const head = z < HEAD, inZ = z > F.z0 && z < fz1
    const cx = head ? cxH : lineX(z)
    if (!head && inZ) { rowOf(z, -1, sOf(z, -1), R0); rowOf(z, 1, sOf(z, 1), R1) }
    // (What reaches this row.)
    pk.length = cq.length = gl.length = lb.length = 0
    for (const p of X.peaks) if (Math.abs(z - p.z) < p.reach) pk.push(p)
    for (const c of X.cirques) if (Math.abs(z - c.z) < 1.3 * c.R) cq.push(c)
    for (const g of X.glaciers) if (Math.abs(z - g.z - (g.sw * PASS_SK) / 2) < (g.pass ? PASS_SK / 2 : 900) + 2.2 * 1.6 * g.w) gl.push(g)
    // (Which passes' bands reach this row, each side.)
    let bandL = -1, bandR = -1, swL = 1, swR = 1
    for (const [zp, ps, sw] of MTN_PASSES) if (Math.abs(z - zp - (sw * PASS_SK) / 2) < PASS_SK / 2 + 15000) { if (ps > 0) { bandR = zp; swR = sw } else { bandL = zp; swL = sw } }
    const sh = !head && z > SHELF.z0 - 4000 && z < SHELF.z1 + 4000
    const shA = sh ? (() => { const f = (z - SHELF.z0 + 6000) / 500, k = Math.min(X.shelfS.length - 2, Math.max(0, Math.floor(f))), t = f - k; return X.shelfS[k] + (X.shelfS[k + 1] - X.shelfS[k]) * c01(t) })() : 0
    const shK = sh ? sst(SHELF.z0 - 4000, SHELF.z0, z) * (1 - sst(SHELF.z1, SHELF.z1 + 4000, z)) : 0, shH = shelfH(z)
    for (const l of X.lobes) if (Math.abs(z - l[1]) < l[2]) lb.push(l)
    // (Behind the release zone the massif's back falls to the plain; past the finish its walls sink and the valley ends.)
    const endK = sst(F.z0, F.z0 + 3000, z) * (1 - sst(L + 6000, z1 - 2000, z))
    for (let i = 0; i < nx; i++) {
      const x = x0 + i * step, q = r * nx + i
      // (This grid's share here: none, nothing to do.)
      const inF = inZ && x > F.x0 && x < fx1, wk = inF ? wOf(x, z) : 0, share = fine ? wk : 1 - wk
      if (share <= 0) {
        // (The region's cells in the fine grid's core: marked, so neither erosion nor smoothing reads their zeros.)
        if (!fine) E[q] = -1
        continue
      }
      SH[q] = share
      // The massif (inside the fine grid), then the region's land joined to it (region.ts).
      let mB = 0, mE = 0, mA = 0, nearA = 1e9, nearHalf = 0
      massif: if (inF) {
      let a: number, side: number, s: number, P: Row
      if (!head) {
        side = x >= cx ? 1 : -1; a = Math.abs(x - cx); s = sOf(z, side); P = side > 0 ? R1 : R0
        // In a pass's band, off the floor: the row of the pass's own frame.
        const zp = side > 0 ? bandR : bandL
        if (zp >= 0 && a > P.half + 200) {
          const zf = passFrame(z, zp, (side > 0 ? swR : swL) * passSk(a, P.half))
          if (Math.abs(zf - z) > 0.5) { P = frameRow(zf, side); s = sOf(zf, side) }
        }
      }
      else {
        const dx = x - cxH, dz = z - HEAD, phi = Math.atan2(dx, -dz)
        side = dx >= 0 ? 1 : -1; a = Math.hypot(dx, dz); s = -HEAD + (Math.PI / 2 - phi) * Cref
        P = rowOf(HEAD, side, s, RT)
      }
      // The floor: a shallow trough (its middle lowest), rolling a few metres — snow, not moguls — and its own steps.
      const v = P.base - 36 + 36 * Math.min(1, (a / P.half) ** 2) + 4 * vn(x / 520, z / 520, 7) + (M.floor ? M.floor(z, a, P.half) : 0)
      // (The floor: nothing but itself — E < 0 marks it.)
      if (a <= P.as) { B[q] = v * endK * share; E[q] = -1; continue }
      nearA = a; nearHalf = P.half
      const isIn = a < P.C, d = a - P.C
      if (a < P.as + 180) edge[q] = 1
      // (Past the apron nothing but a nunatak or a lobe: skip the rest unless one reaches this cell.)
      if (!isIn && d > 1.2 * (0.8 * P.D + APW) + 300) {
        let near = false
        for (const p of pk) if (Math.abs(x - p.x) < p.reach) { near = true; break }
        if (!near) for (const l of lb) if (Math.abs(x - l[0]) < 1.25 * l[3]) { near = true; break }
        if (!near) break massif
      }
      const fl = v - P.base
      let hh: number, er: number
      if (isIn) {
        // Ribs: spurs down the upper wall between the cirques.
        let ar = a
        if (a > P.au) {
          const rb2 = 1 - Math.abs(vn(s / 2600 + 0.3 * vn(s / 7000, a / 5000, 43), (P.C - a) / 6000, 41))
          ar = P.C - (P.C - a) / (1 + 0.35 * (rb2 * rb2 - 0.4) * sst(P.au, P.au + 600, a))
        }
        // (The crest rounded: this side's wall against the far side's, carried on past the crest.)
        hh = smin(inner(P, ar) + fl, P.Hc + P.so * (P.C - a), CREST_K)
        // Hanging valleys: side glaciers' troughs down the upper wall, their floors left high over the valley's (on
        // the bench, never below it).
        if (a > P.au - 300) {
          const dIn = P.C - a, qv = (s + 900 * vn(s / 5000, dIn / 4000, 117)) / 6800, k = Math.round(qv), f = Math.abs(qv - k) * 6800
          const kk = k * 2 + (side > 0 ? 1 : 0), hb = P.base + P.Hl + P.Hb
          if (kk !== hvK) { hvK = kk; hvW = 450 + 450 * hj(kk, 127); hvD = 0.3 + 0.35 * hj(kk, 129); hvH = 150 + 700 * hj(kk, 131) }
          const cut = hvD * sst(hvH, 1400, dIn) * (1 - sst(0.45 * hvW, hvW, f))
          if (hh > hb) hh = hb + (hh - hb) * (1 - cut)
        }
        // (The erosion: on the upper wall, none on the trough's — its U is the glacier's — and fading out onto the crest,
        //  as the outer side's does: full on this side and none on that, every crest was a cliff edge.)
        er = Math.min(900, 0.35 * (hh - P.base)) * sst(P.ab, P.au + 500, a) * sst(40, 600, P.C - a)
      } else {
        // The front lobed in and out a couple of kilometres (from the air a smooth oval, edged like a lawn, before).
        const dw = d + 2400 * vn(s / 11000 + 0.4 * vn(s / 5000, d / 6000, 141), d / 9000, 143) * sst(0.25 * P.D, 0.8 * P.D, d)
        const o = outer(P, Math.max(0, dw))
        hh = smin(o + fl * Math.min(1, o / P.Hc), P.Hc + P.si * d, CREST_K)
        // (From just under the crest — its line holds — out onto the apron.)
        er = (Math.min(1800, 0.55 * o) + (o > 1 ? 140 : 0)) * sst(40, 600, d)
      }
      // The summits (none on the valley's floor: they rise from the bench).
      if (pk.length) { let ps = 0; for (const p of pk) ps += peakH(p, x, z); hh += ps * (isIn ? sst(P.au, P.C, a) : 1) }
      for (const c of cq) {
        const cx2 = x - c.x
        if (cx2 > 1.3 * c.R || cx2 < -1.3 * c.R) continue
        const rho = Math.sqrt(cx2 * cx2 + (z - c.z) * (z - c.z))
        // (Its rim blended wide: a 65° wall meeting the slope at a crease ran across the 60 m grid as a row of teeth.)
        if (rho < 1.3 * c.R) hh = smin(hh, c.F + (c.rim - c.F) * (Math.max(0, rho - 0.32 * c.R) / (0.68 * c.R)) ** 1.5, 170)
      }
      // A pass's lip, rounded.
      if (P.pass > 0) hh += (smin(hh, P.Hc - 30, 350) - hh) * P.pass
      // The glaciers: U-troughs down the outer flank (their floors smooth ice: little erosion).
      if (!isIn) for (const g of gl) {
        if (g.side !== side) continue
        const w = g.w * (1 + (g.pass ? 0.25 : 0.6) * sst(0.3 * P.D, P.D, d)), dz = Math.abs(z - (g.pass ? g.z + g.sw * passSk(a, P.half) : gBend(g, d)))
        if (dz > 2.2 * w) continue
        const dep = (g.pass ? 250 : 230) * sst(g.pass ? 0 : 700, g.pass ? 1500 : 2600, d) * (1 - 0.6 * sst(0.6 * P.D, 0.95 * P.D, d)) + 15
        // (Its ice and moraines end at its lobe: run on, the moraines drew two straight lines across the plain.)
        const gb = outer(P, d) - dep, on = sst(300, 1500, d) * (1 - sst(0.8 * P.D, 0.95 * P.D, d))
        hh = smin(hh, gb + (dep + 260) * (Math.max(0, dz - 0.45 * w) / (0.55 * w)) ** 2, 50)
        // The ice in it, its surface convex across (~60 m proud of its edges), and a lateral moraine along each.
        if (dz < 0.45 * w) hh = Math.max(hh, gb + 60 * on * (1 - (dz / (0.45 * w)) ** 2))
        const mo = (dz - 0.52 * w) / (0.07 * w)
        if (mo * mo < 9) hh = smax(hh, gb + 50 * on * Math.exp(-mo * mo), 15)
        // (A pass's glacier clear of erosion 1.8 km either side of its line: gullies beside it cut deeper than it.)
        er *= g.pass ? sst(1800, 2600, dz) : sst(0.35 * w, 0.9 * w, dz)
      }
      // The east shelf: a ledge cut into the flank (filled out where it's low), a low rim on its outer edge, smooth.
      let shm = 0
      if (shK > 0 && side > 0 && !isIn) {
        const ds = a - shA, ad = Math.abs(ds)
        if (ad < SHELF.half + 1600) {
          // (The rim 40–140 m, breached three times — even all the way, it read as a kerb.)
          let rk = 0.4 + 0.6 * c01(0.5 + vn(z / 4200, 1.7, 153))
          for (const zb of [44000, 62000, 81000]) rk *= sst(600, 1400, Math.abs(z - zb))
          const rim = 140 * rk * Math.exp(-(((ds - SHELF.half - 150) / (230 + 80 * vn(z / 2600, 4.1, 155))) ** 2))
          const surf = shH + 8 * vn(z / 1500, 3.3, 151) + rim - (ds > SHELF.half + 150 ? ds - SHELF.half - 150 : 0)
          shm = shK * (ds < 0 ? 1 - sst(SHELF.half, SHELF.half + 650, -ds) : 1)
          const tgt = ds < SHELF.half + 150 ? surf : Math.max(hh, surf)
          hh += (tgt - hh) * shm
          er *= 1 - shm
        }
      }
      for (const l of lb) {
        const ql = ((x - l[0]) / l[3]) ** 2 + ((z - l[1]) / l[2]) ** 2
        if (ql < 1.5) {
          // (A piedmont bulb, and its terminal moraine round its edge.)
          const rq = Math.sqrt(ql), ice = ql < 1 ? l[4] * (1 - ql) ** 0.8 : 0, mr = 38 * Math.exp(-(((rq - 1.02) / 0.05) ** 2))
          hh = smax(hh, Math.max(ice, mr), 25); er *= sst(0.4, 1.2, ql)
        }
      }
      // The finest gullies (under the erosion's), and broken rock — rougher the steeper (the shape's slope here).
      const sl = Math.abs(prof(P, a + 40) - prof(P, a - 40)) / 80
      let fn = 0
      if (sl > 0.06) {
        // (Not on the crest's last few hundred metres: they cut its line into a row of even teeth.)
        // (In patches: everywhere at once they were a uniform corrugation down the lower walls.)
        const m = Math.min(1.3, sl) * sst(P.half, P.half + 400, a) * sst(150, 600, Math.abs(a - P.C)) * 0.085 * (0.3 + 0.7 * c01(0.5 + vn(s / 5000, a / 5000, 97))), sg = s + 500 * vn(s / 2100, a / 2100, 95)
        for (const [lam, sd] of FINE) { if (lam < 4 * step) continue; const c = Math.max(0, 1 - 3 * Math.abs(vn(sg / lam, a / (2.6 * lam), sd))); fn -= m * lam * c * Math.sqrt(c) }
      }
      // (Softer on the crest: its 200 m octave sawed a knife-edge into even teeth.)
      fn += 120 * fbmR(x / 420, z / 420, step < 100 ? 2 : 1, 53) * (0.3 + 0.7 * Math.min(1, sl)) * (isIn ? sst(P.as, P.C, a) : c01(hh / (0.4 * P.Hc))) * (0.3 + 0.7 * sst(100, 700, Math.abs(a - P.C)))
      fn *= 1 - shm
      mB = hh * endK; mE = er * endK; mA = fn * endK
      }
      // (None within 300 m of AVALANCHE's floor's edge, fading in over 1.2 km.)
      const rr = RG[q] * (nearA < 1e8 ? sst(nearHalf + 300, nearHalf + 1500, nearA) : 1), rE = RGE[q]
      let b = mB, e = mE, ra2 = mA
      if (rr > 0) {
        // (Where it stands over the massif it's the ground — and its erosion's and rock's.)
        const t = c01(0.5 + (rr - mB) / 300)
        b = smax(mB, rr, 150); e = mE + (rE - mE) * t; ra2 = mA * (1 - t) + 60 * fbmR(x / 420, z / 420, 1, 57) * c01(rr / 1500) * t
      }
      B[q] = b * share; E[q] = e * share; A[q] = ra2 * share
    }
  }
  // The erosion, on the even cells of the even rows (of the whole tile: every band agrees) where it has depth: the
  // shape's own slope there (its rock aside) gives each octave's direction.
  const SL = 1.2, BR = 1.2
  for (let r = 1; r < NR - 1; r++) {
    const j = ra + r
    if (ES === 2 && j & 1) continue
    const z = z0 + j * step
    for (let i = 2; i < nx - 2; i += ES) {
      const q = r * nx + i
      // (The erosion's reach: two cells round, so the odd cells between blend from it.)
      if (E[q] <= 0 && E[q - ES] <= 0 && E[q + ES] <= 0 && (r < ES || E[q - ES * nx] <= 0) && (r >= NR - ES || E[q + ES * nx] <= 0)) continue
      // (Each way the steeper side's, over two cells: on a knife-edge the two sides cancel — level, so spared — and
      //  every crest cell stood up out of its eroded flanks, a comb of needles.)
      const q2 = r >= 2 && r < NR - 2 ? 2 * nx : nx, s2 = q2 === nx ? 1 : 2
      const xl = B[q] - B[q - 2], xr = B[q + 2] - B[q], zl = (B[q] - B[q - q2]) * (2 / s2), zr = (B[q + q2] - B[q]) * (2 / s2)
      const gx = (Math.abs(xl) > Math.abs(xr) ? xl : xr) / (2 * step), gz = (Math.abs(zl) > Math.abs(zr) ? zl : zr) / (2 * step), g2 = Math.hypot(gx, gz)
      if (g2 < 0.02) continue
      // (Along the contour, unit: the stripes' phase runs along it, so they run downhill.)
      const ux = (gz / g2) * SL, uz = (-gx / g2) * SL, x = x0 + i * step
      // (The first octave the strongest: the big valleys and spurs; the rest branch off them. Each octave's depth
      //  (m) no more than its stripes' spacing allows — slopes to ~35°, all three ~60°: deep 500 m stripes were
      //  needles.)
      let sum = 0, hx = 0, hz = 0, amp = 0.6, f = 1
      for (let o = 0; o < ER_OCT; o++) {
        // (Its stripes no closer than half a cell, nor ~700 m: their phase is q·dir, and far from a cell's point a
        //  fast-turning dir made stripes far finer than |dir| says — single-cell needles on the 120 m grid.)
        let dx = ux + hz * BR, dz = uz - hx * BR
        const cell = ER_CELL / f, cap = Math.min(2.2, cell / 700), dm = Math.hypot(dx, dz)
        if (dm > cap) { dx *= cap / dm; dz *= cap / dm }
        eros((x / ER_CELL) * f + o * 17.3, (z / ER_CELL) * f - o * 9.1, dx, dz, 211 + o * 31, o === 0)
        sum += eV * Math.min(E[q] * amp, (0.11 * cell) / Math.max(0.3, Math.min(dm, cap)))
        hx += eX * amp * f; hz += eZ * amp * f
        amp *= 0.45; f *= 2
      }
      // (Steeper, deeper: none where it's level.)
      S[q] = sum * Math.min(1, g2 / 0.45)
    }
  }
  // The odd cells: blended from their even neighbours.
  if (ES === 2) for (let r = 0; r < NR; r++) {
    const j = ra + r, ev = !(j & 1)
    for (let i = 0; i < nx; i++) {
      const q = r * nx + i, ip = i + 1 < nx ? 1 : 0
      if (ev && !(i & 1)) continue
      if (ev) S[q] = 0.5 * (S[q - 1] + S[q + ip])
      else if (r > 0 && r < NR - 1) {
        if (!(i & 1)) S[q] = 0.5 * (S[q - nx] + S[q + nx])
        else S[q] = 0.25 * (S[q - nx - 1] + S[q - nx + ip] + S[q + nx - 1] + S[q + nx + ip])
      }
    }
  }
  // The heights: the shape, and its erosion and rock — never more than 60% of the way down to the plain (they holed the
  // low ground at the tail) — then smoothed over its 3×3 (1-2-1 each way: an edge one cell wide, running across the
  // grid, zigzagged cell to cell — a saw along every skyline), and any cell still standing alone over its eight
  // neighbours, or sunk under them, brought to within 20 m of them. The floor is its own.
  const V0 = new Float32Array(NR * nx)
  for (let q = 0; q < NR * nx; q++) V0[q] = E[q] < 0 ? B[q] : B[q] + Math.max(S[q] + A[q], -0.6 * B[q])
  // The region's smooth things over it all: CONCORDIA's slot, the lake, lobes, moraines, drumlins, the apron lane.
  for (let r = 0; r < NR; r++) {
    const z = z0 + (ra + r) * step, lx = lineX(Math.max(0, z)), half = M.half(Math.min(L, Math.max(0, z)))
    for (let i = 0; i < nx; i++) {
      const q = r * nx + i, x = x0 + i * step, sh = SH[q]
      if (E[q] < 0 || sh < 1e-3 || !regionPostAt(x, z)) continue
      V0[q] = regionPost(V0[q] / sh, x, z, Math.abs(x - lx), half) * sh
    }
  }
  // (First, no cell more than 14 m over its eight neighbours' mean: a ridge across the mesh's quad diagonals dipped
  //  at every quad — a saw down every backlit crest — wherever its cells stood sharper than that over their sides.)
  const V = new Float32Array(NR * nx)
  for (let r = 0; r < NR; r++)
    for (let i = 0; i < nx; i++) {
      const q = r * nx + i
      if (E[q] < 0 || edge[q] || r === 0 || r === NR - 1 || i === 0 || i === nx - 1) { V[q] = V0[q]; continue }
      const m8 = (V0[q - nx - 1] + V0[q - nx] + V0[q - nx + 1] + V0[q - 1] + V0[q + 1] + V0[q + nx - 1] + V0[q + nx] + V0[q + nx + 1]) / 8
      V[q] = Math.min(V0[q], m8 + 14 * sk)
    }
  const out = new Float32Array((jb - ja) * nx), OFF = [-nx - 1, -nx, -nx + 1, -1, 1, nx - 1, nx, nx + 1]
  for (let j = ja; j < jb; j++)
    for (let i = 0; i < nx; i++) {
      const q = (j - ra) * nx + i
      let v = V[q]
      if (E[q] >= 0 && !edge[q] && i > 0 && i < nx - 1 && j > ra && j < rb - 1) {
        let lo = Infinity, hi = -Infinity
        for (const o of OFF) { const u = V[q + o]; if (u < lo) lo = u; if (u > hi) hi = u }
        v = (4 * v + 2 * (V[q - 1] + V[q + 1] + V[q - nx] + V[q + nx]) + V[q - nx - 1] + V[q - nx + 1] + V[q + nx - 1] + V[q + nx + 1]) / 16
        v = Math.min(hi + 20 * sk, Math.max(lo - 20 * sk, v))
      }
      out[(j - ja) * nx + i] = v > 0.5 ? v : 0
    }
  return out
}

/** A whole grid, on this thread. */
export function mountainTile(def: MountainCourse, grid: MountainGrid = 'fine'): MountainTile {
  const sp = mountainSpec(def, grid)
  return { ...sp, h: mountainRows(def, 0, sp.nz, grid) }
}
