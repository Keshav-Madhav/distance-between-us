// ORBIT's asteroid belt: a broad ring of rock round the star between VERDANT and MONSOON (7.0–7.6 million km out,
// 300,000 km thick). From afar, a faint glittering band across the sky (BELT_GLSL, in ORBIT's one pass: the length of
// each ray through the ring). Inside it, real rocks round you (Belt): every 4 km cell of the ring holds one or none,
// boulders to a few km across — fixed by a hash of the cell, so the same rock is always in the same place — with a big
// asteroid in some 64 km cells and its rubble swarming round it. Drawn within ~28 km (they grow in at the edge, and
// only below cruise speeds), solid: clip one and you are shoved off it and slowed.
import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

/** The ring (m): inner and outer radius, half-thickness. */
export const BELT_RI = 7.0e9, BELT_RO = 7.6e9, BELT_H = 1.5e8
/** Its cells (m): one rock or none in each; a big asteroid in some of the large ones. */
const CELL = 4000, BIG = 64000
/** How far rocks are drawn (m), and big asteroids. */
const R_VIS = 28000, R_BIG = 160000

/** How full the ring is at a point (0 … 1): its edges soft, and clumped along its length. */
export function beltDensity(p: THREE.Vector3): number {
  const r = Math.sqrt(p.x * p.x + p.z * p.z)
  const radial = THREE.MathUtils.smoothstep(r, BELT_RI, BELT_RI + 4e7) * (1 - THREE.MathUtils.smoothstep(r, BELT_RO - 4e7, BELT_RO))
  const vert = 1 - THREE.MathUtils.smoothstep(Math.abs(p.y), BELT_H * 0.55, BELT_H)
  const a = Math.atan2(p.z, p.x)
  const clump = 0.55 + 0.45 * Math.sin(a * 7 + 1.3) * Math.sin(a * 3 + 0.4)
  return radial * vert * clump
}
/** How far along a ray (from p along the unit d, m) until it enters the ring; Infinity if it never does. */
export function beltEntry(p: THREE.Vector3, d: THREE.Vector3): number {
  let t0 = 0, t1 = Infinity
  if (Math.abs(d.y) < 1e-9) { if (Math.abs(p.y) > BELT_H) return Infinity }
  else { const ta = (-BELT_H - p.y) / d.y, tb = (BELT_H - p.y) / d.y; t0 = Math.max(Math.min(ta, tb), 0); t1 = Math.max(ta, tb) }
  if (t1 <= t0) return Infinity
  // In the ring's plane: inside the outer circle, outside the inner — the first such point in [t0, t1].
  const A = d.x * d.x + d.z * d.z, B = p.x * d.x + p.z * d.z, C0 = p.x * p.x + p.z * p.z
  if (A < 1e-18) return C0 < BELT_RO * BELT_RO && C0 > BELT_RI * BELT_RI ? t0 : Infinity
  const Do = B * B - A * (C0 - BELT_RO * BELT_RO)
  if (Do <= 0) return Infinity
  const lo = Math.max(t0, (-B - Math.sqrt(Do)) / A), hi = Math.min(t1, (-B + Math.sqrt(Do)) / A)
  if (lo >= hi) return Infinity
  const Di = B * B - A * (C0 - BELT_RI * BELT_RI)
  if (Di <= 0) return lo
  const i0 = (-B - Math.sqrt(Di)) / A, i1 = (-B + Math.sqrt(Di)) / A
  if (i1 <= lo || i0 > lo) return lo
  return i1 < hi ? i1 : Infinity
}
/** Integer hash of a cell (three ints) to four numbers in [0, 1). */
function h4(x: number, y: number, z: number, out: number[]): number[] {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(z | 0, 0x1b873593)
  for (let k = 0; k < 4; k++) {
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); h ^= h >>> 16
    out[k] = (h >>> 0) / 4294967296
    h += 0x9e3779b9
  }
  return out
}

/** A lumpy rock: an icosphere pushed in and out by value noise, squashed a little (variant v). */
function rockGeometry(v: number, detail: number, fine = false): THREE.BufferGeometry {
  // (Merged: three's icosphere shares no vertices, so its normals were per face — the big ones a faceted lump.)
  const g = mergeVertices(new THREE.IcosahedronGeometry(1, detail).deleteAttribute('normal').deleteAttribute('uv'))
  const p = g.attributes.position as THREE.BufferAttribute, o: number[] = []
  const noise = (x: number, y: number, z: number): number => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi
    const s = (t: number) => t * t * (3 - 2 * t)
    let acc = 0
    for (let k = 0; k < 8; k++) {
      const dx = k & 1, dy = (k >> 1) & 1, dz = (k >> 2) & 1
      const w = (dx ? s(xf) : 1 - s(xf)) * (dy ? s(yf) : 1 - s(yf)) * (dz ? s(zf) : 1 - s(zf))
      acc += w * h4(xi + dx + v * 101, yi + dy, zi + dz, o)[0]
    }
    return acc
  }
  const sq = [[1, 0.72, 0.86], [1, 0.9, 0.6], [0.8, 0.75, 1]][v % 3]
  // The shade of the stone: darker in the hollows, lighter on the knobs (a vertex colour, times each rock's own).
  const col = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    let k = 0.72 + 0.5 * noise(x * 1.6 + 7, y * 1.6, z * 1.6) + 0.16 * noise(x * 4.3, y * 4.3 + 3, z * 4.3)
    // (The big ones lumpier on finer scales — clay-smooth, one read as a blob; faceted small, as stone breaks.)
    let f = 0
    if (fine) { f = 0.12 * noise(x * 9, y * 9, z * 9 + 5) + 0.07 * noise(x * 19 + 2, y * 19, z * 19) + 0.035 * noise(x * 41, y * 41 + 1, z * 41); k += f }
    p.setXYZ(i, x * k * sq[0], y * k * sq[1], z * k * sq[2])
    const sh = THREE.MathUtils.clamp(0.55 + (k - 1.0) * 1.6 + (fine ? (f - 0.11) * 2.5 : 0), 0.35, 1.15)
    col[i * 3] = sh; col[i * 3 + 1] = sh * 0.98; col[i * 3 + 2] = sh * 0.95
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}

const VARIANTS = 3, MAX = 700, MAX_BIG = 24, MAX_GRAVEL = 500
/** Gravel close in (m): one stone or none per 1 km cell within 7 km — the sense of speed. */
const GCELL = 1000, R_GRAVEL = 7000
export class Belt {
  readonly group = new THREE.Group()
  private readonly meshes: THREE.InstancedMesh[] = []
  private readonly big: THREE.InstancedMesh
  private readonly gravel: THREE.InstancedMesh
  /** The rocks drawn now (system coordinates, m): centre and radius — what the ship can hit. */
  readonly rocks: { x: number; y: number; z: number; r: number }[] = []
  /** The system point the instances are placed relative to (m). */
  private readonly origin = new THREE.Vector3()
  private cell = ''
  private on = false
  /** LOW: fewer rocks, drawn less far, lighter shapes, no gravel (inside the belt its rocks were 4.8 ms of
   *  LOW's ~35 ms frame in software rendering with the full set). */
  thin = false
  private thinGeo = false
  private readonly geoFull: THREE.BufferGeometry[] = []
  private readonly geoLow: THREE.BufferGeometry[] = []
  private readonly m4 = new THREE.Matrix4()
  private readonly q = new THREE.Quaternion()
  private readonly e = new THREE.Euler()
  private readonly v = new THREE.Vector3()
  private readonly s = new THREE.Vector3()
  private readonly c = new THREE.Color()
  private readonly hb: number[] = []
  constructor() {
    // (Lambert: rough stone needs no physically based shading, and on LOW the belt cost 17% of a frame.)
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, vertexColors: true })
    for (let v = 0; v < VARIANTS; v++) {
      this.geoFull.push(rockGeometry(v, 2)); this.geoLow.push(rockGeometry(v, 1))
      const m = new THREE.InstancedMesh(this.geoFull[v], mat, MAX)
      m.count = 0
      m.frustumCulled = false
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      m.setColorAt(0, this.c.setRGB(1, 1, 1))
      this.meshes.push(m)
      this.group.add(m)
    }
    const fine = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, vertexColors: true })
    this.geoFull.push(rockGeometry(1, 14, true)); this.geoLow.push(rockGeometry(1, 7, true))
    this.big = new THREE.InstancedMesh(this.geoFull[VARIANTS], fine, MAX_BIG)
    this.gravel = new THREE.InstancedMesh(rockGeometry(2, 1), mat, MAX_GRAVEL)
    for (const m of [this.big, this.gravel]) { m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, this.c.setRGB(1, 1, 1)); this.group.add(m) }
    this.group.visible = false
  }
  /** Each frame: where the ship is in the system (m), where it is drawn (world), how fast it goes (m/s). */
  update(sysPos: THREE.Vector3, at: THREE.Vector3, speed: number): void {
    // (Not at cruise speeds — a rock a frame would flicker past — and not where the ring has none.)
    const dens = beltDensity(sysPos)
    const want = dens > 0.01 && speed < 3.4e4
    if (want !== this.on) { this.on = want; this.group.visible = want; this.cell = ''; if (!want) this.rocks.length = 0 }
    if (!want) return
    if (this.thin !== this.thinGeo) {
      this.thinGeo = this.thin
      const set = this.thin ? this.geoLow : this.geoFull
      this.meshes.forEach((m, v) => { m.geometry = set[v] }); this.big.geometry = set[VARIANTS]
      this.cell = ''
    }
    const ix = Math.floor(sysPos.x / CELL), iy = Math.floor(sysPos.y / CELL), iz = Math.floor(sysPos.z / CELL)
    const key = `${ix},${iy},${iz}`
    if (key !== this.cell) { this.cell = key; this.rebuild(sysPos, ix, iy, iz) }
    // The instances sit relative to `origin`: the group carries them to the ship each frame.
    this.group.position.set(at.x + (this.origin.x - sysPos.x), at.y + (this.origin.y - sysPos.y), at.z + (this.origin.z - sysPos.z))
    // (Grow in at the edge of their range: the group's distance-scaled fade is per rock, at rebuild.)
  }
  private rebuild(sysPos: THREE.Vector3, ix: number, iy: number, iz: number): void {
    this.origin.set((ix + 0.5) * CELL, (iy + 0.5) * CELL, (iz + 0.5) * CELL)
    this.rocks.length = 0
    const counts = new Array(VARIANTS + 1).fill(0)
    // (LOW: three-quarters the range at 0.8 the density — at 0.6 and half, LOW's belt was all but empty.)
    const rv = this.thin ? R_VIS * 0.75 : R_VIS, n = Math.ceil(rv / CELL), h = this.hb
    const put = (x: number, y: number, z: number, r: number, hv: number[]) => {
      const dx = x - sysPos.x, dy = y - sysPos.y, dz = z - sysPos.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz)
      const reach = r > 1500 ? R_BIG : rv
      if (d > reach) return
      // (Big ones in their own smooth, fine mesh; the rest by variant.)
      const v = r > 1500 ? VARIANTS : Math.floor(hv[3] * VARIANTS) % VARIANTS
      if (counts[v] >= (v === VARIANTS ? MAX_BIG : MAX)) return
      // (Grows in over the last fifth of its range.)
      const g = 1 - THREE.MathUtils.smoothstep(d, reach * 0.8, reach)
      this.e.set(hv[0] * 6.28, hv[1] * 6.28, hv[2] * 6.28)
      this.q.setFromEuler(this.e)
      this.m4.compose(this.v.set(x - this.origin.x, y - this.origin.y, z - this.origin.z), this.q, this.s.setScalar(r * g))
      const m = v === VARIANTS ? this.big : this.meshes[v]
      m.setMatrixAt(counts[v], this.m4)
      // Grey to brown, a few darker: carbon-rich, stony, a little metal.
      const t = hv[1], b = 0.24 + 0.26 * hv[2]
      m.setColorAt(counts[v], this.c.setRGB(b * (1 + 0.12 * t), b * (1 + 0.04 * t), b * (0.96 - 0.1 * t)))
      counts[v]++
      this.rocks.push({ x, y, z, r })
    }
    // Big asteroids (and how much rubble swarms round each, for the small cells below).
    const bigs: { x: number; y: number; z: number; r: number }[] = []
    const bx = Math.floor(sysPos.x / BIG), by = Math.floor(sysPos.y / BIG), bz = Math.floor(sysPos.z / BIG), nb = Math.ceil(R_BIG / BIG)
    for (let a = -nb; a <= nb; a++) for (let b = -nb; b <= nb; b++) for (let c = -nb; c <= nb; c++) {
      h4(bx + a, by + b, bz + c, h)
      if (h[0] > 0.22) continue
      const x = (bx + a + 0.2 + 0.6 * h[1]) * BIG, y = (by + b + 0.2 + 0.6 * h[2]) * BIG, z = (bz + c + 0.5) * BIG
      this.v.set(x, y, z)
      if (beltDensity(this.v) < 0.05) continue
      const r = 1600 + 5200 * h[3] * h[3]
      bigs.push({ x, y, z, r })
      put(x, y, z, r, [h[1], h[2], h[3], h[0] * 4.5])
    }
    // The small rocks: one in a cell with the ring's density (more round a big one), boulders mostly, a few large.
    const dens0 = beltDensity(sysPos) * (this.thin ? 0.8 : 1)
    for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) for (let c = -n; c <= n; c++) {
      const cx = ix + a, cy = iy + b, cz = iz + c
      h4(cx, cy, cz, h)
      const x = (cx + 0.15 + 0.7 * h[1]) * CELL, y = (cy + 0.15 + 0.7 * h[2]) * CELL, z = (cz + 0.15 + 0.7 * h[3]) * CELL
      let swarm = 0
      for (const g of bigs) { const dx = x - g.x, dy = y - g.y, dz = z - g.z; swarm = Math.max(swarm, 1 - Math.sqrt(dx * dx + dy * dy + dz * dz) / (g.r * 5)) }
      if (h[0] > dens0 * 0.5 + swarm * 0.5) continue
      const k = h4(cx + 7, cy, cz, [0, 0, 0, 0])
      const r = 60 + 1300 * Math.pow(k[0], 4)
      put(x, y, z, r, k)
    }
    this.meshes.forEach((m, v) => { m.count = counts[v]; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true })
    this.big.count = counts[VARIANTS]; this.big.instanceMatrix.needsUpdate = true; if (this.big.instanceColor) this.big.instanceColor.needsUpdate = true
    // Gravel: stones of 3-25 m in 1 km cells within 7 km, thick where the ring is (and not on LOW).
    let ng = 0
    if (!this.thin) {
      const gx = Math.floor(sysPos.x / GCELL), gy = Math.floor(sysPos.y / GCELL), gz = Math.floor(sysPos.z / GCELL), m = Math.ceil(R_GRAVEL / GCELL)
      for (let a = -m; a <= m; a++) for (let b = -m; b <= m; b++) for (let c = -m; c <= m; c++) {
        h4(gx + a + 911, gy + b, gz + c, h)
        if (h[0] > dens0 * 0.5 || ng >= MAX_GRAVEL) continue
        const x = (gx + a + h[1]) * GCELL, y = (gy + b + h[2]) * GCELL, z = (gz + c + h[3]) * GCELL
        const dx = x - sysPos.x, dy = y - sysPos.y, dz = z - sysPos.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz)
        if (d > R_GRAVEL) continue
        const f = h[0] / Math.max(dens0 * 0.5, 1e-6)
        const r = (5 + 35 * f * f) * (1 - THREE.MathUtils.smoothstep(d, R_GRAVEL * 0.75, R_GRAVEL))
        this.e.set(h[1] * 9, h[2] * 9, h[3] * 9); this.q.setFromEuler(this.e)
        this.m4.compose(this.v.set(x - this.origin.x, y - this.origin.y, z - this.origin.z), this.q, this.s.setScalar(r))
        this.gravel.setMatrixAt(ng, this.m4)
        const bb = 0.25 + 0.2 * h[2]
        this.gravel.setColorAt(ng, this.c.setRGB(bb * 1.1, bb, bb * 0.92))
        ng++
      }
    }
    this.gravel.count = ng; this.gravel.instanceMatrix.needsUpdate = true; if (this.gravel.instanceColor) this.gravel.instanceColor.needsUpdate = true
  }
}

/** GLSL: beltGlow(d, o, tMax) — the ring's faint light along a ray from o (the camera, relative to the star, km) along
 *  d, up to tMax (km): how much of the ring it passes through, lit by the star, with a glitter of rocks. Needs fbmT. */
export const BELT_GLSL = /* glsl */ `
        const float BELT_RI = ${(BELT_RI / 1000).toFixed(1)}, BELT_RO = ${(BELT_RO / 1000).toFixed(1)}, BELT_H = ${(BELT_H / 1000).toFixed(1)};
        // The part of [t0, t1] where the ray's distance from the star's axis (in the ring's plane) is under R.
        vec2 be_disc(vec2 ox, vec2 dx, float R, float t0, float t1) {
          float A = max(dot(dx, dx), 1e-12), B = dot(ox, dx), C = dot(ox, ox) - R * R, D = B * B - A * C;
          if (D <= 0.0) return vec2(0.0);
          float s = sqrt(D), u0 = (-B - s) / A, u1 = (-B + s) / A;
          return vec2(max(u0, t0), min(u1, t1));
        }
        vec3 beltGlow(vec3 d, vec3 o, float tMax) {
          float t0 = 0.0, t1 = tMax;
          if (abs(d.y) < 1e-7) { if (abs(o.y) > 2.5 * BELT_H) return vec3(0.0); }
          // (Through a slab 2.5× its thickness, weighted by how near its middle the ray passes: the plain slab cut the
          //  band off hard top and bottom, a stripe across the sky.)
          else { float ta = (-2.5 * BELT_H - o.y) / d.y, tb = (2.5 * BELT_H - o.y) / d.y; t0 = max(min(ta, tb), 0.0); t1 = min(max(ta, tb), tMax); }
          if (t1 <= t0) return vec3(0.0);
          vec2 outer = be_disc(o.xz, d.xz, BELT_RO, t0, t1), inner = be_disc(o.xz, d.xz, BELT_RI, t0, t1);
          float col = max(outer.y - outer.x, 0.0) - max(inner.y - inner.x, 0.0);
          if (col <= 0.0) return vec3(0.0);
          // (Saturating: along the ring's plane a ray runs millions of km through it.)
          float k = 1.0 - exp(-col / (2.0 * BELT_H) * 0.6);
          // Its structure where the ray crosses it: ringlets and gaps across its width, clumps along it, and soft top
          // and bottom (a flat, hard-edged strip read as a contrail).
          vec3 m = o + d * (0.5 * (outer.x + outer.y));
          float r = length(m.xz), an = atan(m.z, m.x);
          float w = (r - BELT_RI) / (BELT_RO - BELT_RI);
          float ringlet = 0.45 + 0.55 * fbmT(vec2(w * 18.0, 0.5)) * smoothstep(0.0, 0.08, w) * smoothstep(1.0, 0.92, w);
          float clump = 0.6 + 0.4 * sin(an * 7.0 + 1.3) * sin(an * 3.0 + 0.4);
          float yy = m.y / BELT_H, soft = exp(-yy * yy * 1.4);
          // Lit from the star: brighter looking toward it (dust scatters forward).
          float fw = 0.5 + 0.5 * dot(d, normalize(-o));
          // A glitter of rocks too small to draw: points fixed on the sky, only within the band.
          vec3 sp = d * 900.0, sc = floor(sp);
          // (The sky's sin-free hash: three sin() a pixel cost SwiftShader dearly, as they did the moons.)
          vec3 hh = sky_h3(sc + 31.0);
          float gl = step(0.985, hh.x) * exp(-dot(sp - sc - 0.5, sp - sc - 0.5) * 9.0) * (0.4 + hh.y);
          float lum = k * ringlet * clump * soft;
          return vec3(0.95, 0.82, 0.66) * lum * (0.07 + 0.11 * fw * fw) + vec3(1.0, 0.92, 0.8) * gl * sqrt(lum) * 3.0;
        }
`
