// LOST CITY's ruins (docs/LOSTCITY.md): the city the forest swallowed, laid out from the course alone (the race, the view
// and the solver see the same city). Each kind one instanced mesh of the jungle's own landform material — limestone
// streaked with wet and furred with moss (forest.ts ROCK), fig roots (BARK), creepers (VINE). All of it stands outside the
// racing corridor except the root gates, whose pillars the AI threads (course.rocks).
import * as THREE from 'three'
import type { CourseLine } from './course'
import type { Obstacle } from './world'
import { BARK, Mesh, ROCK, rng } from './forest'
import { groundH, LC } from './terrain'

export type RuinKind = 'stela' | 'wall' | 'temple' | 'head' | 'pyramid' | 'gate'
export interface Ruin {
  kind: RuinKind
  /** Where on the course it stands (index), and how far across (the layout's lateral: x = px + tz·lat). */
  i: number; lat: number
  x: number; z: number; yaw: number; s: number
  /** Its collisions: circles (x, z, radius, top and bottom over the ground there, that ground's height). */
  cols: [number, number, number, number, number, number][]
  /** And stepped boxes (pyramids, temples): its tiers (half x, half z, bottom, top — scale 1, local), its foot's ground. */
  tiers?: [number, number, number, number][]
  /** More stepped boxes, each at its own place (world x, z; its foot's ground), turned and scaled as the ruin: the gates'
   *  pillars. */
  boxes?: { x: number; z: number; gy: number; tiers: [number, number, number, number][] }[]
  gy: number
  /** How far from its middle anything of it reaches (m) — the collision's cull. */
  rad: number
}

/** The ruins' creepers and moss crowns: coloured as the jungle's foliage (forest mask ≥ 0.75) but out of its sway — the
 *  sway grows with height squared (shaders.ts), and on a 390 m pyramid it threw the leaves hundreds of metres out. */
const VINE = 0.76
/** The strangler figs' roots: pale bark (shaders.ts, LOST CITY: 0.55–0.75) — black-wet bark read as planks on grey stone. */
const ROOT = 0.62
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
/** A moss mat hanging over a lip: a box in strips across, its lower edge in uneven drips and its top a little broken
 *  (plain boxes read as 'square moss patches' — round 13's art critic, LOST CITY). */
const mossMat = (w: number, h: number, d: number, r: () => number): THREE.BufferGeometry => {
  const n = Math.max(3, Math.round(w / 3)), g = new THREE.BoxGeometry(w, h, d, n, 1, 1), P = g.attributes.position
  const drop: number[] = [], lift: number[] = []
  for (let i = 0; i <= n; i++) { drop.push(h * (0.05 + 0.6 * r() * r())); lift.push(h * 0.12 * r()) }
  for (let k = 0; k < P.count; k++) {
    const i = Math.round(((P.getX(k) + w / 2) / w) * n)
    if (P.getY(k) < 0) P.setY(k, -h / 2 + drop[i]); else P.setY(k, h / 2 - lift[i])
  }
  g.computeVertexNormals()
  return g
}
const cyl = (r0: number, r1: number, h: number, n = 7) => new THREE.CylinderGeometry(r0, r1, h, n)

/** A tapered segment from A to B (radius r0 at A, r1 at B): roots that bend, drape and wind. */
function seg(M: Mesh, a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, mask: number): void {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length()
  if (len < 0.01) return
  const g = new THREE.CylinderGeometry(r1, r0, len, 6)
  g.translate(0, len / 2, 0)
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()))
  g.translate(a.x, a.y, a.z)
  M.add(g, mask, 0, 0, 0)
}
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** The kinds' shapes, in metres (foot at y 0, facing +z). */
function stela(): THREE.BufferGeometry {
  const M = new Mesh()
  // A monolith, its broad carved face to +z: a stepped crown, the carving a dark recessed panel, a round altar before it.
  // (Edge-on to the approach and topped with a vine blob it read as a dead stump — the critic.)
  M.add(box(7, 24, 2.6), ROCK, 0, 12, 0)
  M.add(box(8.2, 2.4, 3.4), ROCK, 0, 25.2, 0)
  M.add(box(6, 2.2, 3), ROCK, 0, 27.5, 0)
  M.add(box(9, 2, 4), ROCK, 0, 1, 0)
  M.add(box(4.6, 13, 0.5), BARK, 0, 13, 1.25)
  M.add(cyl(3.6, 4, 2, 10), ROCK, 0, 1, 8)
  M.add(new THREE.IcosahedronGeometry(1.8, 0), VINE, 2.6, 24.8, -0.6, 1.3, 0.6, 1)
  return M.geometry()
}
function wall(): THREE.BufferGeometry {
  const M = new Mesh(), r = rng(31)
  // A run of blocks, broken: some fallen, the top ragged.
  for (let i = 0; i < 8; i++) {
    if (r() < 0.18) continue
    const h = 8 + r() * 9
    M.add(box(8.5, h, 6), ROCK, -30 + i * 8.6, h / 2, 0)
    if (r() < 0.5) M.add(new THREE.IcosahedronGeometry(4.5, 0), VINE, -30 + i * 8.6, h + 1.5, 0, 1.3, 0.6, 1.1)
  }
  M.add(box(10, 4, 9), ROCK, 22, 2, 8, 1, 1, 1, 0.5)
  return M.geometry()
}
/** The temple's tiers (half x, half z, bottom, top) at scale 1 — drawn and collided alike. */
const TEMPLE_TIERS: [number, number, number, number][] = [0, 1, 2, 3].map((t) => [35 - t * 7, 30 - t * 6, t * 8, t * 8 + 8])
function temple(): THREE.BufferGeometry {
  const M = new Mesh()
  // Stepped tiers, a stair up the front, a shrine on top with its doorway and a roof comb; roots spilling over.
  for (const [hx, hz, y0, y1] of TEMPLE_TIERS) M.add(box(hx * 2, y1 - y0, hz * 2), ROCK, 0, (y0 + y1) / 2, 0)
  for (let k = 0; k < 8; k++) M.add(box(14, 4, 4), ROCK, 0, 2 + k * 4, 30 - k * 3.6)
  M.add(box(20, 14, 16), ROCK, 0, 39, -2)
  M.add(box(7, 9, 1), BARK, 0, 36.5, 6.2, 0.9, 1, 1)
  M.add(box(24, 2.5, 19), ROCK, 0, 47, -2)
  // The roof comb: a pierced crest standing over the shrine, what reads first from the line.
  M.add(box(18, 14, 2.4), ROCK, 0, 55.5, -6)
  M.add(box(4, 5, 2.6), BARK, -4.5, 56, -6); M.add(box(4, 5, 2.6), BARK, 4.5, 56, -6)
  for (let k = 0; k < 5; k++) M.add(cyl(0.9, 1.6, 26, 5), BARK, -26 + k * 12, 13, 22 - (k % 2) * 6, 1, 1, 1, 0.4 + k)
  for (let k = 0; k < 7; k++) M.add(new THREE.IcosahedronGeometry(6, 0), VINE, -24 + k * 8, 33 - (k % 3) * 8, -8 + (k % 2) * 14, 1.3, 0.7, 1.2)
  return M.geometry()
}
function head(): THREE.BufferGeometry {
  const M = new Mesh()
  // A colossal head half sunk in the moss: brow, nose, lips; a crown of creepers.
  M.add(new THREE.IcosahedronGeometry(16, 1), ROCK, 0, 10, 0, 1, 1.15, 0.9)
  M.add(box(20, 5, 6), ROCK, 0, 22, 12)
  M.add(box(5, 9, 6), ROCK, 0, 14, 15)
  M.add(box(13, 3, 4), ROCK, 0, 5, 14)
  M.add(new THREE.IcosahedronGeometry(9, 0), VINE, 0, 28, -2, 1.6, 0.5, 1.4)
  return M.geometry()
}
/** The pyramid's tiers at scale 1: twelve of 13 m stepping in 11 m a side — ~50°, a pyramid, not the squat ziggurat a
 *  27° stack of nine read as (a long wall beside you, a hump from afar). */
const PYR_TIERS: [number, number, number, number][] = Array.from({ length: 12 }, (_, t) => [150 - t * 11, 140 - t * 10, t * 13, t * 13 + 13])
function pyramid(): THREE.BufferGeometry {
  const M = new Mesh(), r = rng(71)
  for (const [hx, hz, y0, y1] of PYR_TIERS) M.add(box(hx * 2, y1 - y0, hz * 2), ROCK, 0, (y0 + y1) / 2, 0)
  // The stair, the hero: proud of the face by ~10 m, up its whole height to the temple, balustrades either side.
  const steps = 40, top = 156
  for (let k = 0; k < steps; k++) {
    const y = (k + 0.5) * (top / steps), z = 150 - (k / steps) * 118
    M.add(box(36, top / steps + 0.2, 8), ROCK, 0, y, z)
    for (const sx of [-1, 1]) M.add(box(5, top / steps + 3, 8.4), ROCK, sx * 20.5, y + 1.5, z)
  }
  // The summit temple, its doorway to the stair, and a roof comb against the sky.
  M.add(box(46, 30, 40), ROCK, 0, 171, -2)
  M.add(box(12, 16, 1), BARK, 0, 164, 18.2)
  M.add(box(52, 4, 46), ROCK, 0, 188, -2)
  M.add(box(40, 34, 5), ROCK, 0, 207, -10)
  for (let k = -1; k <= 1; k++) M.add(box(7, 9, 5.4), BARK, k * 12, 207, -10)
  // Moss mats hanging over the tiers' lips (ragged, more toward the back and the corners), crowns on the high tiers.
  for (let k = 0; k < 60; k++) {
    const t = Math.floor(r() * 11), [hx, hz, , y1] = PYR_TIERS[t], side = Math.floor(r() * 4)
    const along = (r() * 2 - 1) * (side < 2 ? hx : hz) * 0.85, w = 10 + r() * 22, h = 5 + r() * 9
    const [x, z, ry] = side === 0 ? [along, -hz, 0] : side === 1 ? [along, hz, 0] : side === 2 ? [-hx, along, Math.PI / 2] : [hx, along, Math.PI / 2]
    if (side === 1 && Math.abs(along) < 30) continue // (not over the stair)
    // (Its raggedness from a generator of its own: drawn from r, it moved every root after it — one stood up into the sky.)
    M.add(mossMat(w, h, 1.6, rng(7001 + k * 13)), VINE, x, y1 - h / 2 + 0.8, z, 1, 1, 1, ry)
  }
  for (let k = 0; k < 14; k++) {
    const t = 7 + Math.floor(r() * 4), [hx, hz, , y1] = PYR_TIERS[t]
    M.add(new THREE.IcosahedronGeometry(7 + r() * 5, 0), VINE, (r() * 2 - 1) * hx * 0.8, y1 + 4, -hz * (0.3 + r() * 0.6), 1.3, 0.75, 1.2)
  }
  // Roots: bending chains down over the tiers' edges, diagonal, from the crowns.
  for (let k = 0; k < 8; k++) {
    const sx = k % 2 ? 1 : -1, x0 = sx * (20 + r() * 60)
    let pnt = V(x0, 150 - r() * 20, -20 - r() * 40)
    for (let j = 0; j < 9; j++) {
      const t = Math.max(0, Math.min(11, Math.floor(pnt.y / 13))), [hx] = PYR_TIERS[t]
      const nx = Math.max(-hx - 2, Math.min(hx + 2, pnt.x + sx * (8 + r() * 10)))
      const nxt = V(nx, pnt.y - 14 - r() * 4, pnt.z - 6 - r() * 6)
      // (Tapering hard, crown to tip, each run bent in two — its middle sagging and a little aside, from fixed sines so the
      //  layout's numbers are untouched: straight 5-sided sticks of one girth read as 'straight, untapered square sticks' —
      //  round 13's moss critic.)
      const ra = 3.2 * (1 - j / 11) + 0.4, rb = 3.2 * (1 - (j + 1) / 11) + 0.4
      const mid = V((pnt.x + nxt.x) / 2 + 1.6 * Math.sin(k * 2.3 + j * 1.7), (pnt.y + nxt.y) / 2 - 1.8, (pnt.z + nxt.z) / 2 + 1.2 * Math.sin(k * 1.1 + j * 2.9))
      seg(M, pnt, mid, ra, (ra + rb) / 2, BARK)
      seg(M, mid, nxt, (ra + rb) / 2, rb, BARK)
      pnt = nxt
      if (pnt.y < 4) break
    }
  }
  return M.geometry()
}
/** The gate's pillars at scale 1: battered and stepped (half widths, bottom, top), centred PILLAR_C out — their inner
 *  faces where the slim ones' were (the clear span kept). (40 m square and 225 m tall, 5.6 : 1, they read as posts.) */
const PILLAR_TIERS: [number, number, number][] = [[45, 0, 60], [40, 60, 130], [35, 130, 190], [31, 190, 226]]
function gate(): THREE.BufferGeometry {
  const M = new Mesh(), r = rng(57)
  for (const sx of [-1, 1]) {
    const P = sx * PILLAR_C
    // (The left one split: its upper part shifted, a root in the crack.)
    PILLAR_TIERS.forEach(([hw, y0, y1], t) => M.add(box(hw * 2, y1 - y0, hw * 2), ROCK, P + (sx < 0 && t >= 2 ? 4 : 0), (y0 + y1) / 2, sx < 0 && t >= 2 ? -3 : 0))
    M.add(box(96, 8, 96), ROCK, P, 4, 0)
    // A strangler fig: roots from the crowns on the lintel draping over it and winding down the pillar, hugging its faces
    // (within ~2 m: a circle round a square pillar stood 5% off its faces and inside its corners), crossing and merging,
    // tapering, flaring into buttresses at the foot. (Ten 25 m segments read as planks — the art critic, round 2.)
    for (let k = 0; k < 8; k++) {
      let a = (k / 8) * Math.PI * 2 + r() * 0.5
      const turn = (k % 3 === 1 ? -1 : 1) * (0.16 + r() * 0.14)
      const onFace = (ang: number, y: number, out: number) => {
        const hw = (PILLAR_TIERS.find(([, y0, y1]) => y >= y0 && y < y1) ?? PILLAR_TIERS[0])[0] + out
        const c = Math.cos(ang), sn = Math.sin(ang), m = Math.max(Math.abs(c), Math.abs(sn))
        return V(P + (c / m) * hw, Math.max(0, y), (sn / m) * hw)
      }
      let pnt = V(P + Math.cos(a) * 30, 262, Math.sin(a) * 18)
      // (Wandering, not even spirals: 8 roots at one turn rate, both ways, crossed as clean X's down every face — 'the
      //  ruins read as scaffolding', the art critics, rounds 4–5. Shorter segments, the turn and the stand-off varied as
      //  they go, the thickness swelling and thinning smoothly; a couple dropping almost straight.)
      const N = 30, drop = k % 4 === 3, swell = 0.85 + r() * 0.3
      let rr = 4
      for (let j = 0; j < N; j++) {
        const y = 250 - (j + 1) * (250 / N) + (r() - 0.5) * 2.5
        a += (drop ? 0.25 : 1) * turn * (0.4 + 1.2 * r()) * (12.5 / (250 / N) > 1 ? 250 / N / 12.5 : 1) + (r() - 0.5) * 0.06
        const flare = j >= N - 4 ? 1 + (j - (N - 5)) * 1.7 : 1.3 + r() * 1.4
        const nxt = onFace(a, y, flare)
        const r1 = (4 - ((j + 1) / N) * 2.5) * swell * (1 + 0.12 * Math.sin(j * 0.9 + k * 2.3)) + (j >= N - 4 ? 1.6 : 0)
        seg(M, pnt, nxt, rr, r1, ROOT)
        rr = r1
        pnt = nxt
      }
    }
    // Its crowns: broad, flat, canopy-sized, spread over the lintel toward the middle and spilling down the outer side.
    for (let k = 0; k < 6; k++) {
      const inward = k < 4, w = 18 + r() * 9
      const x = inward ? P - sx * (r() * 110) : P + sx * (40 + r() * 25), y = inward ? 276 + r() * 14 : 205 + r() * 40
      M.add(new THREE.IcosahedronGeometry(w, 1), VINE, x, y, (r() - 0.5) * 40, 1.5, inward ? 0.6 : 0.9, 1.3)
    }
  }
  // The city wall it stands in, out into the trees each side: tall by the gate (45–60 m), stepping down outward, ragged,
  // root-split, broken low here and there (but solid — GATE_WALL: the only way on is through the gate).
  for (const sx of [-1, 1]) for (let k = 0; k < 53; k++) {
    const d = PILLAR_C + 50 + k * 9.2, base = Math.max(22, 58 - (d - PILLAR_C - 50) * 0.09)
    const x = sx * d, h = (k % 9 === 4 ? base * 0.35 : base) + r() * 12
    M.add(box(9.4, h, 16), ROCK, x, h / 2, (r() - 0.5) * 2)
    if (r() < 0.25) M.add(cyl(1.6, 3, h + 10, 5), BARK, x + (r() - 0.5) * 6, (h + 10) / 2, 8.5, 1, 1, 1, r() * 3)
    if (r() < 0.3) M.add(new THREE.IcosahedronGeometry(6, 0), VINE, x, h + 1, 0, 1.4, 0.55, 1.2)
  }
  // The lintel, its far corner broken away.
  M.add(box(2 * PILLAR_C + 40, 32, 46), ROCK, -8, 242, 0)
  M.add(box(2 * PILLAR_C, 12, 40), ROCK, -14, 264, 0)
  M.add(box(40, 18, 40), ROCK, PILLAR_C + 18, 236, 4, 1, 1, 1, 0.4)
  // Creepers: few, long, hanging from the lintel as tapering curtains by the pillars (stacked balls read as beads).
  for (let k = 0; k < 8; k++) {
    const sx = k % 2 ? 1 : -1, x = sx * (PILLAR_C - 50 - r() * 80), len = 30 + r() * 70, z = (r() < 0.5 ? -1 : 1) * 23.5
    // (A fringe of strands, each its own length, tapering — three stacked slabs read as green boxes hung in the air,
    //  round 4's art critic.)
    const ns = 7 + Math.floor(r() * 4)
    for (let j = 0; j < ns; j++) {
      const l = len * (0.35 + 0.65 * r()) * (1 - Math.abs(j / (ns - 1) - 0.5) * 0.8), xo = (j / (ns - 1) - 0.5) * 12 + (r() - 0.5) * 1.5
      M.add(cyl(0.25, 0.9 + r() * 0.5, l, 5), VINE, x + xo, 226 - l / 2, z + (r() - 0.5) * 1.2)
    }
  }
  return M.geometry()
}
export const RUIN_GEO: Record<RuinKind, () => THREE.BufferGeometry> = { stela, wall, temple, head, pyramid, gate }

/** The root gates: [m along the course, set off across it (the layout's lateral)] — on the straight before the way out,
 *  each to one side, so you line up for the next as you leave the last (bends there threw the field, at Mach 11, 400 m
 *  wide). Each stands in its wall, GATE_WALL out from its middle either side: past the forest's edge on both sides. */
export const LC_GATES: [number, number][] = [[60000, 0], [64500, 140], [69000, -140]]
// (400 m between the pillars: at 350 the field at a hard level, Mach 12 by then, bumped wheel to wheel through it.)
export const GATE_WALL = 760
/** The pillars' centres (m from the gate's middle): battered, 90 m at the foot, their inner faces at 210 — a 420 m
 *  opening. (At 360 the pack at Mach 11 still bumped wheel to wheel through it, and a rival spun into the next gate.) */
export const PILLAR_C = 255

/** The city on the course: deterministic (the course's seed), every piece clear of the racing corridor but the gates. */
export function layoutRuins(c: CourseLine, seed: number, o: readonly [number, number] = [0, 0]): Ruin[] {
  // (o: the city's frame in the world — LOST CITY's own page 0, 0; MONSOON's open world LC_AT, terrain.ts.)
  const r = rng(seed * 977 + 13), out: Ruin[] = []
  // (Every piece in the forest's clearing or its own — ruinOff below fells the trees round it — and clear of the field's
  //  corridor as the AI flies it: ±300 m outside the causeway, the drift in a bend included.)
  const at = (zW: number): number => { let i = c.startI; while (i < c.n - 1 && c.pz[i] < zW) i++; return i }
  const finish = (R: Omit<Ruin, 'rad' | 'gy'>): Ruin => {
    let rad = 0
    for (const [cx, cz, cr] of R.cols) rad = Math.max(rad, Math.hypot(cx - R.x, cz - R.z) + cr)
    if (R.tiers) for (const [hx, hz] of R.tiers) rad = Math.max(rad, Math.hypot(hx, hz) * R.s)
    if (R.boxes) for (const B of R.boxes) for (const [hx, hz] of B.tiers) rad = Math.max(rad, Math.hypot(B.x - R.x, B.z - R.z) + Math.hypot(hx, hz) * R.s)
    return { ...R, gy: groundH(R.x, R.z), rad }
  }
  const circ = (x: number, z: number, cr: number, top: number, bot = -1e9): [number, number, number, number, number, number] => [x, z, cr, top, bot, groundH(x, z)]
  /** `face`: 'line' — its front to the course; 'back' — to the field coming up the course (the causeway's stelae). */
  const put = (kind: RuinKind, i: number, lat: number, s: number, yawOff = 0, face: 'line' | 'back' = 'line') => {
    const [tx, tz] = c.tangent(i), x = c.px[i] + tz * lat + o[0], z = c.pz[i] - tx * lat + o[1]
    const yaw = (face === 'back' ? Math.atan2(-tx, -tz) : Math.atan2(-tz * Math.sign(lat), tx * Math.sign(lat))) + yawOff
    const cols: Ruin['cols'] = []
    let tiers: Ruin['tiers']
    if (kind === 'stela') cols.push(circ(x, z, 5 * s, 28 * s))
    else if (kind === 'head') cols.push(circ(x, z, 17 * s, 30 * s))
    else if (kind === 'temple') tiers = TEMPLE_TIERS
    else if (kind === 'pyramid') tiers = PYR_TIERS
    else if (kind === 'wall') { const ca = Math.cos(yaw), sa = Math.sin(yaw); for (let k = -3; k <= 3; k++) cols.push(circ(x + ca * k * 9 * s, z - sa * k * 9 * s, 6 * s, 18 * s)) }
    out.push(finish({ kind, i, lat, x, z, yaw, s, cols, tiers }))
  }
  // The outskirts (2–14 km): fallen walls, lone stelae, a head — rarer, then commoner.
  // (Every 500-1000 m from 2.5 km, a side or both — the first ones lone, by 10 km a street's worth.)
  for (let zW = 2500; zW < 13600; zW += 500 + r() * 500) for (const side of [-1, 1]) {
    const roll = r()
    const kind: RuinKind = roll < 0.45 ? 'wall' : roll < 0.85 ? 'stela' : 'head'
    if (r() < 0.25 + 0.55 * (zW / 13600)) put(kind, at(zW + r() * 200), side * (400 + r() * 110), 1.3 + r() * 0.8, (r() - 0.5) * 0.8)
  }
  // Its skyline: temple tops, 130–150 m, 0.7–1.2 km out, breaking the canopy ahead of you from kilometres off — the city
  // before you reach it. (Ruins 400–510 m out behind four rows of trunks never showed: the outskirts read as forest.)
  // (A third bigger — combs ~230 m up: at 2.6–3.0 they stayed under the canopy's line from the course: round 2.)
  for (const [zW, lat, s] of [[4200, -820, 2.7], [6900, 1050, 3.0], [8800, -700, 2.6], [10600, 900, 2.9], [12700, -1100, 3.0]]) put('temple', at(zW), lat * 1.08, s * 1.3)
  // And on the straight into the causeway (10–14 km) the colossal head and a run of wall close by, ~260 m out.
  put('head', at(11300), 265, 2.0)
  for (const zW of [12300, 12900, 13500]) put('wall', at(zW), -262, 1.5, Math.PI / 2)
  // The causeway: stelae either side every ~600 m, standing in the swamp — 50 m monoliths, their carved faces to the
  // field coming up it. (Edge-on, they read as stumps.)
  for (let zW = LC.cw0 + 200; zW < LC.cw1; zW += 600) for (const side of [-1, 1]) put('stela', at(zW), side * 200, 2.1, (r() - 0.5) * 0.3, 'back')
  // The plazas: temples round their edges — big, 105–135 m to their combs — walls between.
  for (const [z0, z1, hx] of LC.plazas) {
    for (let zW = z0 + 200; zW < z1; zW += 560) for (const side of [-1, 1]) if (r() < 0.8) put('temple', at(zW), side * (hx + 110 + r() * 50), 2.2 + r() * 0.6)
    for (const side of [-1, 1]) put('wall', at(z1 + 600), side * (hx + 40), 1.2, Math.PI / 2)
  }
  // The court before the pyramids: an avenue of paired stelae, a beat every 400 m.
  for (let zW = 44700; zW < 48000; zW += 400) for (const side of [-1, 1]) put('stela', at(zW), side * 200, 2.1, 0, 'back')
  // The great pyramid and its lesser twin, either side of the way within a few hundred metres of each other — two peaks
  // and the line between (the twin 1.6 km on never framed it); their near faces ~250 and ~330 m out (the field: ≤ 120).
  // (Each turned ~34° toward the oncoming field: square to the line, its stair — the hero — was edge-on through the whole
  //  approach and seen for a tenth of a second — the art critic, round 2.)
  //  approach and seen for a tenth of a second — the art critic, round 2. Turned, their corners reach ~170 m further in:
  //  out to ~760, the near corners ~250 and ~330 m out again.)
  put('pyramid', at(49000), 757, 2.5, -0.6)
  put('pyramid', at(49400), -756, 2.1, 0.6)
  put('temple', at(46800), -470, 1.3)
  // (The head stood inside the twin's first tiers.)
  put('head', at(46200), -430, 1.4)
  // The root gates: across the line (its middle on the line, square to it).
  for (const [zW, off] of LC_GATES) {
    const i = at(zW), [tx, tz] = c.tangent(i)
    const cols: Ruin['cols'] = []
    const P = (l: number): [number, number] => [c.px[i] + tz * l + o[0], c.pz[i] - tx * l + o[1]]
    // (The pillars as the boxes they are drawn — a 45 m circle let you through 22 m of drawn stone at their corners, and
    //  blocked 8 m short of the upper tiers' faces; the wall to its drawn end — the code critic, round 2.)
    const boxes: NonNullable<Ruin['boxes']> = []
    for (const sd of [-1, 1]) {
      const [bx, bz] = P(off + sd * PILLAR_C)
      boxes.push({ x: bx, z: bz, gy: groundH(bx, bz), tiers: [[48, 48, -40, 8], ...PILLAR_TIERS.filter(([, , y1]) => y1 > 8).map(([hw, y0, y1]): [number, number, number, number] => [hw, hw, Math.max(8, y0), y1])] })
      for (let d = PILLAR_C + 50; d <= GATE_WALL + 30; d += 16) cols.push(circ(...P(off + sd * d), 10, 70))
    }
    // (The lintel: solid in the air too — FREE ROAM flew through it.)
    for (let l = -PILLAR_C; l <= PILLAR_C; l += 25) cols.push(circ(...P(off + l), 23, 268, 226))
    const [gx, gz] = P(off)
    out.push(finish({ kind: 'gate', i, lat: off, x: gx, z: gz, yaw: Math.atan2(tx, tz), s: 1, cols, boxes }))
  }
  // The verge, where the canopy hid the city (round 2: 0–14 and 51–84 km read as MIST RIVER — the art critic): ruins
  // at the forest's edge, just outside the field's ±220 m, each in its own clearing. The straight after the pyramids: wall stubs,
  // stelae, a second head; between the root gates the city wall's stubs along the way and stelae pairs.
  // (At the forest's edge, ~262 m as on the 10–14 km straight: at 290–330 they stood behind the trunks, unseen.)
  for (const [zW, kind, lat, sc, yo] of [[51500, 'wall', -262, 1.7, Math.PI / 2], [52300, 'stela', 258, 2.4, 0], [53200, 'head', 275, 1.8, 0.3],
    [55600, 'wall', 262, 1.6, Math.PI / 2], [56400, 'stela', -258, 2.4, 0], [57200, 'wall', -262, 1.7, Math.PI / 2]] as [number, RuinKind, number, number, number][])
    put(kind, at(zW), lat, sc, yo, kind === 'stela' ? 'back' : 'line')
  // (Between the root gates only on the side away from the next gate's offset: the field lines up for each gate's
  //  opening ~4 km out, out to ~265 m on its side — a stela pair there took two rivals.)
  for (const [zW, side] of [[61600, -1], [62600, -1], [66000, 1], [67000, 1]]) put('wall', at(zW), side * 262, 1.6, Math.PI / 2)
  for (const [zW, side] of [[63300, -1], [67800, 1]]) put('stela', at(zW), side * 258, 2.4, 0, 'back')
  // (Low walls and stelae at the forest's edge read as dark bars at best: temples, their combs over the canopy, near
  //  faces ~270 m out.)
  for (const [zW, lat] of [[52800, 330], [56000, -335], [63300, -330], [67800, 330]]) put('temple', at(zW), lat, 1.7)
  // The finish framed: a pair of stelae just outside its posts, facing the field.
  { const fz = c.pz[c.finishI]; for (const side of [-1, 1]) put('stela', at(fz), side * 395, 2.3, 0, 'back') }
  // The way out (70–84 km): a few walls and stelae, thinning. (480 m out: the field swings ~390 m wide in its bend at
  // a hard level.)
  // (640 m out: at IMPOSSIBLE the field swings 430–530 m wide in the bend — a rival clipped one at 531, spun and was lost.)
  for (let zW = 70500; zW < 82000; zW += 1400 + r() * 1200) if (r() < 0.6) put(r() < 0.5 ? 'wall' : 'stela', at(zW), (r() < 0.5 ? -1 : 1) * (640 + r() * 70), 1.2 + r() * 0.4, (r() - 0.5) * 0.5)
  return out
}

/** The ground each ruin clears (centre, radius): no tree of the forest's stands in it. */
// (Pyramids: their new base, ~300 × 280 at scale 1. A gate: its opening and pillars — crowns stood in gates 2 and 3.)
// (A gate's clearing out along its wall too — in the trees past ~330 m the wall never read: round 2.)
const FOOT_R: Record<RuinKind, number> = { stela: 30, wall: 60, temple: 75, head: 45, pyramid: 220, gate: 520 }
/** true where a tree of radius r would stand in a ruin's clearing (a grid of 1 km cells — called per tree placed). */
export function ruinOff(ruins: Ruin[]): (x: number, z: number, r: number) => boolean {
  const cell = new Map<string, Ruin[]>(), key = (a: number, b: number) => a + ',' + b
  for (const R of ruins) {
    const f = FOOT_R[R.kind] * R.s
    if (!f) continue
    for (let a = Math.floor((R.x - f - 200) / 1000); a <= Math.floor((R.x + f + 200) / 1000); a++)
      for (let b = Math.floor((R.z - f - 200) / 1000); b <= Math.floor((R.z + f + 200) / 1000); b++) {
        const k = key(a, b), l = cell.get(k)
        if (l) l.push(R); else cell.set(k, [R])
      }
  }
  return (x, z, rr) => {
    const l = cell.get(key(Math.floor(x / 1000), Math.floor(z / 1000)))
    if (!l) return false
    for (const R of l) { const f = FOOT_R[R.kind] * R.s + Math.min(rr, 200); if ((x - R.x) ** 2 + (z - R.z) ** 2 < f * f) return true }
    return false
  }
}

/** The ruins' clearings nearest the camera into the canopy's uniforms (terrain.ts uClr): the canopy is placed on the
 *  GPU round the camera, so it is told of the nearest 24 (re-picked each ~150 m the camera moves). */
export class RuinClearings {
  private readonly list: { x: number; z: number; r: number; d: number }[]
  private lx = 1e9; private lz = 1e9
  constructor(ruins: Ruin[], private readonly out: THREE.Vector4[]) {
    // (The canopy's crowns are ~40 m across: the clearing a crown's width wider than the ruin's own.)
    this.list = ruins.filter((R) => FOOT_R[R.kind] > 0).map((R) => ({ x: R.x, z: R.z, r: FOOT_R[R.kind] * R.s + 30, d: 0 }))
  }
  update(x: number, z: number): void {
    if ((x - this.lx) ** 2 + (z - this.lz) ** 2 < 150 * 150) return
    this.lx = x; this.lz = z
    for (const c of this.list) c.d = (c.x - x) ** 2 + (c.z - z) ** 2
    // (Sorted in place, no copy: this runs every few frames at Mach 10.)
    this.list.sort((a, b) => a.d - b.d)
    this.out.forEach((v, k) => { const c = this.list[k]; if (c) v.set(c.x, c.z, c.r, 0); else v.set(0, 0, 0, 0) })
  }
}

/** The ruins' collisions (World.near's hook): circles where they stand (each tested at its own ground, between its
 *  bottom and top), and the stepped boxes of pyramids and temples — the tier at the craft's height, its nearest face.
 *  (One cylinder each, a pyramid let you through its first tier's ends and stopped you in the air ~365 m off its top.) */
/** A box of a ruin (centred at bx, bz; local z offset cz; half hx, hz, scale 1 — turned and scaled as the ruin): an 8 m
 *  obstacle with its edge on the face nearest you (its middle 8 m behind it: on the face, it blocked 8 m short), or, from
 *  inside, just behind you from the nearest face so the push is out through it. */
function boxNear(R: Ruin, bx: number, bz: number, x: number, z: number, cz: number, hx: number, hz: number, range: number, push: (x: number, z: number, cr: number, n: number) => number, n: number): number {
  const ca = Math.cos(R.yaw), sa = Math.sin(R.yaw), dx = x - bx, dz = z - bz
  const lx = (dx * ca - dz * sa) / R.s, lz = (dx * sa + dz * ca) / R.s - cz
  let qx = Math.max(-hx, Math.min(hx, lx)), qz = Math.max(-hz, Math.min(hz, lz))
  if (qx === lx && qz === lz) {
    if (hx - Math.abs(lx) < hz - Math.abs(lz)) { qx = lx - Math.sign(lx) * 4 / R.s; qz = lz } else { qz = lz - Math.sign(lz) * 4 / R.s; qx = lx }
  } else {
    const ex = lx - qx, ez = lz - qz, el = Math.hypot(ex, ez)
    qx -= (ex / el) * 8 / R.s; qz -= (ez / el) * 8 / R.s
  }
  qz += cz
  const wx = bx + (qx * ca + qz * sa) * R.s, wz = bz + (-qx * sa + qz * ca) * R.s
  return (x - wx) ** 2 + (z - wz) ** 2 < (range + 8) ** 2 ? push(wx, wz, 8, n) : n
}

export function ruinsNear(ruins: Ruin[], x: number, z: number, y: number, range: number, out: Obstacle[], n: number): number {
  const push = (ox: number, oz: number, cr: number, k = n) => {
    let o = out[k]
    if (!o) out[k] = o = { x: 0, z: 0, cr: 0, big: false }
    o.x = ox; o.z = oz; o.cr = cr; o.big = cr > 30; o.wall = false; o.fixedI = -1
    n = k + 1
    return n
  }
  for (const R of ruins) {
    const rr = R.rad + range
    if ((x - R.x) ** 2 + (z - R.z) ** 2 > rr * rr) continue
    for (const [cx, cz, cr, top, bot, gy] of R.cols) {
      if ((x - cx) ** 2 + (z - cz) ** 2 > (range + cr) ** 2) continue
      const h = y - gy
      if (h > top || h < bot) continue
      push(cx, cz, cr)
    }
    if (R.tiers) {
      // (The tiers from where they are drawn — sunk 1.5·s; collided from the ground they blocked 3.75 m over each ledge.)
      const h = (y - R.gy + 1.5 * R.s) / R.s, T = R.tiers.find(([, , y0, y1]) => h >= y0 && h < y1)
      if (T) {
        n = boxNear(R, R.x, R.z, x, z, 0, T[0], T[1], range, push, n)
        // The pyramid's hero stair, solid: 46 m wide, proud of the face, its front climbing back with the tiers.
        if (R.kind === 'pyramid' && h < 156) { const zf = 154 - (h * 118) / 156; if (zf > T[1]) n = boxNear(R, R.x, R.z, x, z, (T[1] + zf) / 2, 23, (zf - T[1]) / 2, range, push, n) }
      }
    }
    if (R.boxes) for (const B of R.boxes) {
      const h = (y - B.gy + 1.5 * R.s) / R.s, T = B.tiers.find(([, , y0, y1]) => h >= y0 && h < y1)
      if (T) n = boxNear(R, B.x, B.z, x, z, 0, T[0], T[1], range, push, n)
    }
  }
  return n
}

/** The city as drawn: static meshes, every piece baked in where it stands — one per kind per ~6 km of course, so each
 *  is culled (and kept out of the shadow's passes) when out of view. (Not instanced: the landform material sinks an
 *  instance 1.5–3.6 km out — the tiled clutter's fade — and the pyramids, gates and temples are meant to be seen from
 *  kilometres off.) Each vertex of a wall, gate, stela or head stands on the ground under it — on a slope a whole piece
 *  set at its middle's height floated metres clear; the pyramids stand on their own level courts (terrain.ts LC.pads). */
export class RuinsView {
  readonly meshes: THREE.Mesh[] = []
  constructor(scene: THREE.Scene, mat: THREE.Material, ruins: Ruin[], groundY: (x: number, z: number) => number) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
    const nm = new THREE.Matrix3(), v = new THREE.Vector3()
    const gCache = new Map<number, number>()
    const gAt = (x: number, z: number) => { const k = Math.round(x / 4) * 100003 + Math.round(z / 4); let g = gCache.get(k); if (g === undefined) gCache.set(k, (g = groundY(x, z))); return g }
    const groups = new Map<string, Ruin[]>()
    for (const R of ruins) { const k = R.kind + ':' + Math.floor(R.z / 6000); const l = groups.get(k); if (l) l.push(R); else groups.set(k, [R]) }
    const geos = new Map<RuinKind, THREE.BufferGeometry>()
    for (const [key, list] of groups) {
      const kind = key.split(':')[0] as RuinKind
      let g0 = geos.get(kind)
      if (!g0) geos.set(kind, (g0 = RUIN_GEO[kind]()))
      const P0 = g0.attributes.position.array as Float32Array, N0 = g0.attributes.normal.array as Float32Array
      const C0 = g0.attributes.aCrev.array as Float32Array, nv = P0.length / 3
      const P = new Float32Array(P0.length * list.length), N = new Float32Array(P.length), C = new Float32Array(nv * list.length)
      const follow = kind !== 'pyramid'
      list.forEach((R, k) => {
        // (Sunk a little: ruins settle, and on a slope no corner floats.)
        const g = R.gy
        p.set(R.x, g - 1.5 * R.s, R.z)
        q.setFromAxisAngle(up, R.yaw)
        s.setScalar(R.s)
        m.compose(p, q, s)
        nm.getNormalMatrix(m)
        for (let i = 0; i < nv; i++) {
          v.set(P0[i * 3], P0[i * 3 + 1], P0[i * 3 + 2]).applyMatrix4(m)
          if (follow) v.y += gAt(v.x, v.z) - g
          P[(k * nv + i) * 3] = v.x; P[(k * nv + i) * 3 + 1] = v.y; P[(k * nv + i) * 3 + 2] = v.z
          v.set(N0[i * 3], N0[i * 3 + 1], N0[i * 3 + 2]).applyMatrix3(nm).normalize()
          N[(k * nv + i) * 3] = v.x; N[(k * nv + i) * 3 + 1] = v.y; N[(k * nv + i) * 3 + 2] = v.z
        }
        C.set(C0, k * nv)
      })
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(P, 3))
      g.setAttribute('normal', new THREE.BufferAttribute(N, 3))
      g.setAttribute('aCrev', new THREE.BufferAttribute(C, 1))
      g.computeBoundingSphere()
      const mesh = new THREE.Mesh(g, mat)
      mesh.castShadow = true
      scene.add(mesh)
      this.meshes.push(mesh)
    }
    for (const g0 of geos.values()) g0.dispose()
  }
}
