// AVALANCHE's icefall (docs/AVALANCHE.md): seracs — broad blocks of glacier ice, leaning, their tops broken off — as
// the course's towers there, and the serac fields heaped along the feet of the valley's walls (decoration: nothing
// solid stands off the racing floor's middle, where the rivals fly kilometres hands-off).
import * as THREE from 'three'
import type { Course } from './course'
import { groundH } from './terrain'

/** A serac of unit radius and unit height (y 0…1, its foot sunk below 0 by the caller): a faceted prism, broader at
 *  its foot, leaning, its top broken by a tilted cut and a few jagged points. Flat-shaded triangles. */
export function seracGeometry(seed: number): THREE.BufferGeometry {
  let s = seed * 7919 + 13
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const SIDES = 6 + Math.floor(rnd() * 3), ROWS = 4
  const rad: number[] = [], ang: number[] = []
  for (let k = 0; k < SIDES; k++) { rad.push(0.75 + rnd() * 0.5); ang.push(((k + (rnd() - 0.5) * 0.5) / SIDES) * Math.PI * 2) }
  const lx = (rnd() - 0.5) * 0.5, lz = (rnd() - 0.5) * 0.5
  // The broken top: a plane tilted across it, and its points a little proud of it.
  const cx = rnd() - 0.5, cz = rnd() - 0.5
  const ring: THREE.Vector3[][] = []
  for (let j = 0; j <= ROWS; j++) {
    const t = j / ROWS, r: THREE.Vector3[] = []
    for (let k = 0; k < SIDES; k++) {
      const rr = rad[k] * (1.25 - 0.4 * t) * (1 + (rnd() - 0.5) * 0.12)
      let x = Math.cos(ang[k]) * rr + lx * t, z = Math.sin(ang[k]) * rr + lz * t
      let y = t
      if (j === ROWS) y = 1 - 0.22 * (x * cx + z * cz) * 2 - rnd() * 0.08
      else if (j > 0) y = t * (1 - 0.22 * (x * cx + z * cz) * 2 * t) + (rnd() - 0.5) * 0.04
      if (j === 0) y = 0
      r.push(new THREE.Vector3(x, y, z))
    }
    ring.push(r)
  }
  // The top: a fan round a point set a little down into it (a broken, dished top) — or up, a ridge.
  const top = new THREE.Vector3(lx, 0, lz)
  for (const v of ring[ROWS]) top.y += v.y / SIDES
  top.y += (rnd() - 0.6) * 0.1
  const pos: number[] = []
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
  for (let j = 0; j < ROWS; j++)
    for (let k = 0; k < SIDES; k++) {
      const k2 = (k + 1) % SIDES, a = ring[j][k], b = ring[j][k2], c = ring[j + 1][k], d = ring[j + 1][k2]
      tri(a, c, b); tri(b, c, d)
    }
  for (let k = 0; k < SIDES; k++) tri(ring[ROWS][k], top, ring[ROWS][(k + 1) % SIDES])
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

/** A serac's radius across it at height fraction `t`, in its own radii (the collision's and the rivals' measure:
 *  facets reach ~1.56 at the foot; the rivals keep 1.8 clear). */
export const seracProf = (_th: number, t: number): number => 1.12 * (1.25 - 0.4 * t)
/** seracGeometry(seed)'s own outline as a profile: the polygon's radius at angle θ (along its edges, not just its
 *  corners) × its taper — the circle above hit you 24–79 m before a berg's drawn ice in most directions and let you
 *  14–35 m into it in a few (BLACK ICE's code critic, round 2). The same draws as seracGeometry. */
export function seracProfOf(seed: number): (th: number, t: number) => number {
  let s = seed * 7919 + 13
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const SIDES = 6 + Math.floor(rnd() * 3)
  const pts: [number, number, number][] = []
  for (let k = 0; k < SIDES; k++) { const r = 0.75 + rnd() * 0.5, a = ((k + (rnd() - 0.5) * 0.5) / SIDES) * Math.PI * 2; pts.push([Math.cos(a) * r, Math.sin(a) * r, a]) }
  const TAU = Math.PI * 2
  return (th: number, t: number) => {
    // (θ taken from corner 0's own angle: wrapped to [0, 2π) each, a corner 0 at a negative angle sent every direction
    //  between 0 and corner 1 to the edge (SIDES−1 → 0) — out by up to a radius; seeds 37 (BLACK ICE's islets), 5 and 29 —
    //  the code critic, BLACK ICE round 3.)
    const a = ((((th - pts[0][2]) % TAU) + TAU) % TAU) + pts[0][2]
    let k = 0
    for (let i = 1; i < SIDES; i++) if (pts[i][2] <= a) k = i
    // The edge from the corner at or before θ to the next.
    const A = pts[k], B = pts[(k + 1) % SIDES], ux = Math.cos(a), uz = Math.sin(a)
    const ex = B[0] - A[0], ez = B[1] - A[1], den = ux * ez - uz * ex
    const d = Math.abs(den) > 1e-6 ? (A[0] * ez - A[1] * ex) / den : Math.hypot(A[0], A[1])
    return Math.max(0.3, Math.min(1.3, d)) * (1.25 - 0.4 * t) + 0.04
  }
}

/** The serac fields: blocks heaped in a broken jumble along both margins of the icefall's floor (70–112 km) — a
 *  clear lane down its middle, the chaos either side — as instance matrices with their [x, z, reach, height] for
 *  culling, dealt between two shapes. ~2,000 blocks (half with `low`). (Scattered singly on the walls' rock, small,
 *  they read as blue dice.) (Two sets, not 6 km chunks: a set culls item by item already, and each chunk was its own
 *  draw calls — +38 a frame.) */
export function seracField(course: Course, low: boolean): { mats: THREE.Matrix4[]; at: number[] }[] {
  const M = course.def.mountain!
  let s = 4211
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
  const sets = [{ mats: [] as THREE.Matrix4[], at: [] as number[] }, { mats: [] as THREE.Matrix4[], at: [] as number[] }]
  const put = (x: number, z: number, r: number, h: number) => {
    const c = sets[rnd() < 0.5 ? 0 : 1]
    q.setFromAxisAngle(up, rnd() * 6.283)
    // (Sunk a fifth: a broken surface, not blocks set down on the snow.)
    c.mats.push(new THREE.Matrix4().compose(v.set(x, groundH(x, z) - 0.2 * h, z), q, sc.set(r, h, r)))
    c.at.push(x, z, r * 1.6, h)
  }
  const step = low ? 280 : 140
  for (let zm = 70400; zm < 111600; zm += step) {
    const i = course.startI + Math.round(zm / 40), [tx, tz] = course.tangent(i), half = M.half(zm)
    // Densest where the icefall breaks over its rollover (70–76 km), thinning down it; none by the gates.
    const k = 1 - 0.45 * THREE.MathUtils.smoothstep(zm, 76000, 108000)
    for (const side of [-1, 1]) {
      const n = Math.floor(2 + rnd() * 4 * k)
      for (let b = 0; b < n; b++) {
        const lat = side * half * (0.6 + 0.4 * rnd() ** 0.7)
        const along = (rnd() - 0.5) * step * 1.3
        const x = course.px[i] - tz * lat + tx * along, z = course.pz[i] + tx * lat + tz * along
        if (course.cps.some((c) => Math.abs(c.z - z) < 260 && Math.abs(c.x - x) < course.gateHalf + 120)) continue
        const r = 18 + 42 * rnd() ** 1.4
        put(x, z, r, r * (0.8 + 0.9 * rnd()))
      }
    }
  }
  return sets
}
