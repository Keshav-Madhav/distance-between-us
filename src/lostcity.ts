// LOST CITY's ruins (docs/LOSTCITY.md): the city the forest swallowed, laid out from the course alone (the race, the view
// and the solver see the same city). Each kind one instanced mesh of the jungle's own landform material — limestone
// streaked with wet and furred with moss (forest.ts ROCK), fig roots (BARK), creepers (VINE). All of it stands outside the
// racing corridor except the root gates, whose pillars the AI threads (course.rocks).
import * as THREE from 'three'
import type { Course } from './course'
import type { Obstacle } from './world'
import { BARK, Mesh, ROCK, rng } from './forest'
import { LC } from './terrain'

export type RuinKind = 'stela' | 'wall' | 'temple' | 'head' | 'pyramid' | 'gate'
export interface Ruin {
  kind: RuinKind
  /** Where on the course it stands (index), and how far across (the layout's lateral: x = px + tz·lat). */
  i: number; lat: number
  x: number; z: number; yaw: number; s: number
  /** Its collisions: circles (x, z, radius, top above its foot). */
  cols: [number, number, number, number][]
}

/** The ruins' creepers and moss crowns: coloured as the jungle's foliage (forest mask ≥ 0.75) but out of its sway — the
 *  sway grows with height squared (shaders.ts), and on a 390 m pyramid it threw the leaves hundreds of metres out. */
const VINE = 0.76
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
const cyl = (r0: number, r1: number, h: number, n = 7) => new THREE.CylinderGeometry(r0, r1, h, n)

/** The kinds' shapes, in metres (foot at y 0, facing +z). */
function stela(): THREE.BufferGeometry {
  const M = new Mesh()
  M.add(box(7, 24, 2.4), ROCK, 0, 12, 0)
  M.add(box(8.5, 3, 3.2), ROCK, 0, 25, 0)
  M.add(box(9, 2, 4), ROCK, 0, 1, 0)
  M.add(cyl(0.6, 0.9, 18, 5), BARK, 3.6, 9, 1.4, 1, 1, 1, 0.3)
  M.add(new THREE.IcosahedronGeometry(3.2, 0), VINE, -2, 26.5, 0, 1.2, 0.5, 1)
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
function temple(): THREE.BufferGeometry {
  const M = new Mesh()
  // Stepped tiers, a stair up the front, a shrine on top with its doorway; roots spilling over.
  for (let t = 0; t < 4; t++) M.add(box(70 - t * 14, 8, 60 - t * 12), ROCK, 0, 4 + t * 8, 0)
  for (let k = 0; k < 8; k++) M.add(box(14, 4, 4), ROCK, 0, 2 + k * 4, 30 - k * 3.6)
  M.add(box(20, 14, 16), ROCK, 0, 39, -2)
  M.add(box(7, 9, 1), ROCK, 0, 36.5, 6.2, 0.9, 1, 1)
  M.add(box(24, 2.5, 19), ROCK, 0, 47, -2)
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
function pyramid(): THREE.BufferGeometry {
  const M = new Mesh()
  // Nine tiers, 130 m: a stair up the face toward the line, the summit temple; creepers in the tiers' corners.
  for (let t = 0; t < 9; t++) M.add(box(520 - t * 52, 13, 480 - t * 48), ROCK, 0, 6.5 + t * 13, 0)
  for (let k = 0; k < 30; k++) M.add(box(58, 4.5, 7), ROCK, 0, 2 + k * 3.9, 236 - k * 7.4)
  M.add(box(70, 34, 58), ROCK, 0, 134, -6)
  M.add(box(22, 20, 2), ROCK, 0, 128, 23)
  M.add(box(84, 6, 70), ROCK, 0, 154, -6)
  for (let k = 0; k < 16; k++) M.add(new THREE.IcosahedronGeometry(14, 0), VINE, (k % 2 ? 1 : -1) * (230 - (k >> 1) * 24), 16 + (k >> 1) * 13, ((k * 37) % 5 - 2) * 40, 1.4, 0.6, 1.3)
  for (let k = 0; k < 10; k++) M.add(cyl(2, 3.5, 60, 5), BARK, -200 + k * 44, 30, 220 - (k % 3) * 30, 1, 1, 1, 0.5 + k)
  return M.geometry()
}
function gate(): THREE.BufferGeometry {
  const M = new Mesh()
  // Two pillars 400 m apart (GATE_PILLAR), 225 m tall, a lintel; fig roots split and bind them, creepers hang from the lintel. (At
  // 115 m, under the field of view Mach 8 opens, a gate a kilometre off was a low table.)
  for (const sx of [-1, 1]) {
    const P = sx * GATE_PILLAR
    M.add(box(40, 225, 40), ROCK, P, 112.5, 0)
    M.add(box(50, 14, 50), ROCK, P, 7, 0)
    M.add(box(48, 10, 48), ROCK, P, 150, 0)
    for (let k = 0; k < 8; k++) M.add(cyl(2.6, 5.5, 215, 6), BARK, P + Math.cos(k * 0.8) * 23, 107, Math.sin(k * 0.8) * 23, 1, 1, 1, k * 0.7)
  }
  // The city wall it stands in, out into the trees each side: ragged, root-split, broken low here and there (but solid —
  // GATE_WALL: the only way on is through the gate).
  const r = rng(57)
  for (const sx of [-1, 1]) for (let k = 0; k < 58; k++) {
    const x = sx * (GATE_PILLAR + 25 + k * 9.2), h = (k % 9 === 4 ? 9 : 22) + r() * 16 // (k < 58: out to GATE_WALL)
    M.add(box(9.4, h, 14), ROCK, x, h / 2, (r() - 0.5) * 2)
    if (r() < 0.3) M.add(cyl(1.4, 2.6, h + 10, 5), BARK, x + (r() - 0.5) * 6, (h + 10) / 2, 7.5, 1, 1, 1, r() * 3)
    if (r() < 0.35) M.add(new THREE.IcosahedronGeometry(5.5, 0), VINE, x, h + 1, 0, 1.4, 0.55, 1.2)
  }
  M.add(box(2 * GATE_PILLAR + 80, 32, 44), ROCK, 0, 240, 0)
  M.add(box(2 * GATE_PILLAR + 50, 12, 38), ROCK, 0, 262, 0)
  // (Creepers as hanging clumps of leaves, not stems: thin ones read as cables strung under the lintel.)
  for (let k = 0; k < 25; k++) for (let j = 0, n = 2 + (k % 4); j < n; j++) M.add(new THREE.IcosahedronGeometry(4.5 - j * 0.6, 0), VINE, -180 + k * 15, 218 - j * 13, 9 * ((k % 3) - 1), 1, 1.6, 1)
  for (let k = 0; k < 11; k++) M.add(new THREE.IcosahedronGeometry(13, 0), VINE, -200 + k * 40, 272, 0, 1.4, 0.6, 1.2)
  return M.geometry()
}
export const RUIN_GEO: Record<RuinKind, () => THREE.BufferGeometry> = { stela, wall, temple, head, pyramid, gate }

/** The root gates: [m along the course, set off across it (the layout's lateral)] — on the straight before the way out,
 *  each to one side, so you line up for the next as you leave the last (bends there threw the field, at Mach 11, 400 m
 *  wide). Each stands in its wall, GATE_WALL out from its middle either side: past the forest's edge on both sides. */
export const LC_GATES: [number, number][] = [[60000, 0], [64500, 140], [69000, -140]]
// (400 m between the pillars: at 350 the field at a hard level, Mach 12 by then, bumped wheel to wheel through it.)
export const GATE_PILLAR = 200, GATE_WALL = 760

/** The city on the course: deterministic (the course's seed), every piece clear of the racing corridor but the gates. */
export function layoutRuins(c: Course, seed: number): Ruin[] {
  const r = rng(seed * 977 + 13), out: Ruin[] = []
  // (Every piece in the forest's clearing or its own — ruinOff below fells the trees round it — and clear of the field's
  //  corridor as the AI flies it: ±300 m outside the causeway, the drift in a bend included.)
  const at = (zW: number): number => { let i = c.startI; while (i < c.n - 1 && c.pz[i] < zW) i++; return i }
  const put = (kind: RuinKind, i: number, lat: number, s: number, yawOff = 0) => {
    const [tx, tz] = c.tangent(i), x = c.px[i] + tz * lat, z = c.pz[i] - tx * lat
    // (Facing the line: its +z toward the course.)
    const yaw = Math.atan2(-tz * Math.sign(lat), tx * Math.sign(lat)) + yawOff
    const cols: [number, number, number, number][] = []
    if (kind === 'stela') cols.push([x, z, 5 * s, 28 * s])
    else if (kind === 'head') cols.push([x, z, 17 * s, 30 * s])
    else if (kind === 'temple') cols.push([x, z, 36 * s, 50 * s])
    else if (kind === 'pyramid') cols.push([x, z, 250 * s, 160 * s])
    else if (kind === 'wall') { const ca = Math.cos(yaw), sa = Math.sin(yaw); for (let k = -3; k <= 3; k++) cols.push([x + ca * k * 9 * s, z - sa * k * 9 * s, 6 * s, 18 * s]) }
    out.push({ kind, i, lat, x, z, yaw, s, cols })
  }
  // The outskirts (2–14 km): fallen walls, lone stelae, a head — rarer, then commoner.
  // (Every 500-1000 m from 2.5 km, a side or both — the first ones lone, by 10 km a street's worth.)
  for (let zW = 2500; zW < 13600; zW += 500 + r() * 500) for (const side of [-1, 1]) {
    const roll = r()
    const kind: RuinKind = roll < 0.45 ? 'wall' : roll < 0.85 ? 'stela' : 'head'
    if (r() < 0.25 + 0.55 * (zW / 13600)) put(kind, at(zW + r() * 200), side * (400 + r() * 110), 1.3 + r() * 0.8, (r() - 0.5) * 0.8)
  }
  // The causeway: stelae either side every ~600 m, standing in the swamp — 50 m monoliths (at Mach 8 a 24 m one was a
  // speck you never saw).
  for (let zW = LC.cw0 + 200; zW < LC.cw1; zW += 600) for (const side of [-1, 1]) put('stela', at(zW), side * 200, 2.1)
  // The plazas: temples round their edges, walls between.
  for (const [z0, z1, hx] of LC.plazas) {
    for (let zW = z0 + 200; zW < z1; zW += 560) for (const side of [-1, 1]) if (r() < 0.8) put('temple', at(zW), side * (hx + 70 + r() * 40), 1.2 + r() * 0.5)
    for (const side of [-1, 1]) put('wall', at(z1 + 600), side * (hx + 40), 1.2, Math.PI / 2)
  }
  // The great pyramid: beside the line, its stair toward it.
  // (×2.5 — 390 m, its base 1.3 km: Mach 8's field of view made a 150 m one a hump on the horizon till you were on it.)
  // Its lesser twin across the line, further on: the two frame the way like a gate from kilometres off, their near
  // faces ~250 and ~330 m out (the field: ≤ 120 m there).
  put('pyramid', at(49000), 900, 2.5)
  put('pyramid', at(50600), -760, 1.7)
  put('temple', at(46800), -470, 1.3)
  put('head', at(50200), -400, 1.4)
  // The root gates: across the line (its middle on the line, square to it).
  for (const [zW, off] of LC_GATES) {
    const i = at(zW), [tx, tz] = c.tangent(i)
    const cols: [number, number, number, number][] = []
    for (const sd of [-1, 1]) {
      const pl = off + sd * GATE_PILLAR
      cols.push([c.px[i] + tz * pl, c.pz[i] - tx * pl, 25, 250])
      for (let d = GATE_PILLAR + 37; d <= GATE_WALL; d += 16) { const l = off + sd * d; cols.push([c.px[i] + tz * l, c.pz[i] - tx * l, 10, 40]) }
    }
    out.push({ kind: 'gate', i, lat: off, x: c.px[i] + tz * off, z: c.pz[i] - tx * off, yaw: Math.atan2(tx, tz), s: 1, cols })
  }
  // The way out (70–84 km): a few walls and stelae, thinning. (480 m out: the field swings ~390 m wide in its bend at
  // a hard level.)
  for (let zW = 70500; zW < 82000; zW += 1400 + r() * 1200) if (r() < 0.6) put(r() < 0.5 ? 'wall' : 'stela', at(zW), (r() < 0.5 ? -1 : 1) * (480 + r() * 70), 1.2 + r() * 0.4, (r() - 0.5) * 0.5)
  return out
}

/** The ground each ruin clears (centre, radius): no tree of the forest's stands in it. */
const FOOT_R: Record<RuinKind, number> = { stela: 30, wall: 60, temple: 75, head: 45, pyramid: 330, gate: 0 }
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
    const near = this.list.slice().sort((a, b) => a.d - b.d)
    this.out.forEach((v, k) => { const c = near[k]; if (c) v.set(c.x, c.z, c.r, 0); else v.set(0, 0, 0, 0) })
  }
}

/** The ruins' collisions (World.near's hook). */
export function ruinsNear(ruins: Ruin[], groundY: (x: number, z: number) => number, x: number, z: number, y: number, range: number, out: Obstacle[], n: number): number {
  for (const R of ruins) {
    if (Math.abs(x - R.x) > 700 || Math.abs(z - R.z) > 700) continue
    for (const [cx, cz, cr, top] of R.cols) {
      if ((x - cx) ** 2 + (z - cz) ** 2 > (range + cr) ** 2) continue
      if (y - groundY(cx, cz) > top) continue
      let o = out[n]
      if (!o) out[n] = o = { x: 0, z: 0, cr: 0, big: false }
      o.x = cx; o.z = cz; o.cr = cr; o.big = cr > 30; o.wall = false; o.fixedI = -1
      n++
    }
  }
  return n
}

/** The city as drawn: one static mesh per kind, every piece baked in where it stands. (Not instanced: the landform
 *  material sinks an instance into the ground 1.5-3.6 km out — the tiled clutter's fade — and the pyramid, the gates
 *  and the temples are meant to be seen from kilometres off.) */
export class RuinsView {
  readonly meshes: THREE.Mesh[] = []
  constructor(scene: THREE.Scene, mat: THREE.Material, ruins: Ruin[], groundY: (x: number, z: number) => number) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
    const nm = new THREE.Matrix3()
    for (const kind of Object.keys(RUIN_GEO) as RuinKind[]) {
      const list = ruins.filter((R) => R.kind === kind)
      if (!list.length) continue
      const g0 = RUIN_GEO[kind](), P0 = g0.attributes.position.array as Float32Array, N0 = g0.attributes.normal.array as Float32Array
      const C0 = g0.attributes.aCrev.array as Float32Array, nv = P0.length / 3
      const P = new Float32Array(P0.length * list.length), N = new Float32Array(P.length), C = new Float32Array(nv * list.length)
      const v = new THREE.Vector3()
      list.forEach((R, k) => {
        // (Sunk a little: ruins settle, and on a slope no corner floats.)
        p.set(R.x, groundY(R.x, R.z) - 1.5 * R.s, R.z)
        q.setFromAxisAngle(up, R.yaw)
        s.setScalar(R.s)
        m.compose(p, q, s)
        nm.getNormalMatrix(m)
        for (let i = 0; i < nv; i++) {
          v.set(P0[i * 3], P0[i * 3 + 1], P0[i * 3 + 2]).applyMatrix4(m)
          P[(k * nv + i) * 3] = v.x; P[(k * nv + i) * 3 + 1] = v.y; P[(k * nv + i) * 3 + 2] = v.z
          v.set(N0[i * 3], N0[i * 3 + 1], N0[i * 3 + 2]).applyMatrix3(nm).normalize()
          N[(k * nv + i) * 3] = v.x; N[(k * nv + i) * 3 + 1] = v.y; N[(k * nv + i) * 3 + 2] = v.z
        }
        C.set(C0, k * nv)
      })
      g0.dispose()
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
  }
}
