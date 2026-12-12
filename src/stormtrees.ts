// THUNDERHEAD's storm trees (docs/THUNDERHEAD.md): six giant emergents standing just off the line, lap one. As the
// leader comes within ~9 km of one, lightning takes it; it burns and topples across its side of the track (2.4 s) and
// lies there, burning, for the rest of the race — on lap two you know where they are. Pure layout and geometry here,
// shared by the race (the sim: when each is struck, the AI's way round, the collisions) and the view (the meshes).
import * as THREE from 'three'
import type { Course } from './course'
import type { Obstacle } from './world'
import { MOUND_U } from './terrain'
import { FIRE_U } from './shaders'
import { view } from './lod'

export interface StormTree {
  /** Course index (lap one) of its foot, and of the same place on each later lap. */
  i: number
  is: number[]
  /** The pass on which lightning takes it (its foot's index on that lap): the first three on lap one, the last three
   *  on lap two — each down before anyone reaches it, lap two had nothing new (the critic: its last ~23 s dragged). */
  strikeI: number
  /** Its foot (world), the side of the line it stands (±1), how far off the line (m). */
  x: number; z: number; side: number; lat: number
  /** Height and crown radius (m). */
  h: number; r: number
  /** Which way it falls (unit, world xz): across its side of the track, a little along it. */
  dx: number; dz: number
  /** Where its fallen length lies across the track, in course lateral metres (from … to). */
  lat0: number; lat1: number
}

/** Seconds from the strike to the ground. */
export const FALL = 2.4
/** It's struck when the leader is this many course points (40 m) short of it: ~9 km, 3–4 s at Mach 7. */
export const STRIKE_AHEAD = 225
/** The fallen trunk: its radius and height off the ground (m); the crown, as a fraction of the height along the fall. */
const TRUNK_R = 5, TRUNK_H = 10, CROWN_AT = 0.8

const hash = (n: number): number => { const x = Math.sin(n * 91.345 + 47.853) * 43758.5453; return x - Math.floor(x) }

export function layoutStormTrees(c: Course, seed: number): StormTree[] {
  const laps = c.def.laps ?? 1, lapN = Math.round((c.finishI - c.startI) / laps)
  const F = [0.09, 0.24, 0.4, 0.55, 0.71, 0.86]
  const out: StormTree[] = []
  const bendAt = (i: number) => { const [ax, az] = c.tangent(i), j = Math.min(c.n - 1, i + 50); return (c.px[j] - c.px[i]) * -az + (c.pz[j] - c.pz[i]) * ax }
  for (let k = 0; k < F.length; k++) {
    const h = (j: number) => hash(seed * 1.37 + k * 7.1 + j * 3.3)
    // Where it stands: near its share of the lap, searched outward for a spot clear of every gate on either lap by 600 m
    // (the first came down beside gate 1 — two obstacles in one place; the gates are spaced over the race, not the lap,
    // so lap two's fall between lap one's), on a gentle stretch (the line 2 km on within 150 m of straight: in a hard
    // bend the field cuts the inside and slides to the outside — a tree down in it took the whole field either way), and
    // 3 km from the others (sliding along to the next valid spot stacked two in one place).
    const ok = (i: number, bendMax: number) => {
      if (i < c.startI + 40 || i > c.startI + lapN - 40) return false
      if (c.cps.some((cp) => Math.abs(((cp.i - i) % lapN + lapN + lapN / 2) % lapN - lapN / 2) < 15)) return false
      if (Math.abs(bendAt(i)) > bendMax) return false
      // (Clear of the jumps — a ramp, its flight and landing — and of the pads: two things to read at once.)
      const x = c.px[i], z = c.pz[i]
      for (let m = 0; m < c.mounds.length; m += 4) if (Math.hypot(c.mounds[m] - x, c.mounds[m + 1] - z) < c.mounds[m + 3] * 3 + 1500) return false
      if (c.pads.some((pd) => Math.hypot(pd.x - x, pd.z - z) < 700)) return false
      return out.every((o) => Math.abs(o.i - i) > 75)
    }
    const t0 = c.startI + Math.round(F[k] * lapN)
    let i = t0
    search: for (const bendMax of [150, 260, 1e9]) for (let d = 0; d <= 100; d += 4) for (const sgn of [1, -1]) { if (ok(t0 + sgn * d, bendMax)) { i = t0 + sgn * d; break search } }
    const [tx, tz] = c.tangent(i)
    // The side: the INSIDE of the bend it's in (where the line 1 km on swings to) — at Mach 6 a craft slides to the outside
    // of a bend, and a tree down on the outside was where the whole field drifted into it, aim as they might (their lane
    // clear by 70 m, they slid 100 m into it). On a straight, either side.
    const j = Math.min(c.n - 1, i + 25), bend = (c.px[j] - c.px[i]) * -tz + (c.pz[j] - c.pz[i]) * tx
    // (bend: course-lateral, right +; a tree's foot sits at course lateral −side·lat.)
    const side = Math.abs(bend) > 25 ? (bend > 0 ? -1 : 1) : (k + (h(1) < 0.5 ? 0 : 1)) % 2 === 0 ? 1 : -1
    const lat = 300 + 45 * h(2)
    const x = c.px[i] + tz * lat * side, z = c.pz[i] - tx * lat * side
    const H = 200 + 40 * h(3), R = 46 + 10 * h(4)
    // Across the line toward the other side, leaning up to ~25° along it (either way).
    const lean = (h(5) - 0.5) * 0.9
    const ax = -tz * side, az = tx * side
    let dx = ax * Math.cos(lean) + tx * Math.sin(lean), dz = az * Math.cos(lean) + tz * Math.sin(lean)
    const dl = Math.hypot(dx, dz); dx /= dl; dz /= dl
    // How far across it reaches: its tip — the crown's far edge as the collisions have it (stormNear: centred 0.3 R past
    // the trunk's end, 0.62 R wide). (0.6 R here left the AI's picture 18 m short: they clipped the crown.)
    const reach = (H * CROWN_AT + R * 0.92) * Math.cos(lean)
    const tip = side * (lat - reach)
    // (Every pass of it on the line, the run-off's too: the field ran on into the first lap's fallen trees after the finish.)
    const is: number[] = []
    for (let L = 0; i + L * lapN < c.n; L++) is.push(i + L * lapN)
    out.push({ i, is, strikeI: is[k >= 3 && is.length > 1 ? 1 : 0], x, z, side, lat, h: H, r: R, dx, dz, lat0: Math.min(side * lat, tip), lat1: Math.max(side * lat, tip) })
  }
  return out
}

/** How far over it is at `age` s after the strike (0 upright … 1 down): slow to start, accelerating, as trees fall. */
export function fallK(age: number): number {
  if (age <= 0) return 0
  const u = Math.min(1, age / FALL)
  return u * u
}

/** The fallen trees' collisions (World.near's hook): the trunk as a row of circles, the crown one wide one. */
export function stormNear(trees: StormTree[], struck: Float64Array, clock: number, groundY: (x: number, z: number) => number,
  x: number, z: number, y: number, range: number, out: Obstacle[], n: number): number {
  const put = (ox: number, oz: number, cr: number, soft = false) => {
    let o = out[n]
    if (!o) out[n] = o = { x: 0, z: 0, cr: 0, big: false }
    o.x = ox; o.z = oz; o.cr = cr; o.big = false; o.wall = false; o.fixedI = -1; o.soft = soft
    n++
  }
  for (let k = 0; k < trees.length; k++) {
    const T = trees[k]
    // (Cheap reject: the whole tree's reach.)
    const cx = T.x + T.dx * T.h * 0.5, cz = T.z + T.dz * T.h * 0.5
    if ((x - cx) ** 2 + (z - cz) ** 2 > (T.h * 0.6 + T.r + range) ** 2) continue
    const gy = groundY(x, z), above = y - gy
    // Standing (or going over): its trunk at the foot, solid to ~half its height — you could fly through one.
    if (struck[k] < 0 || clock - struck[k] < FALL) {
      if (above < T.h * 0.55 && (x - T.x) ** 2 + (z - T.z) ** 2 < (range + 7) ** 2) put(T.x, T.z, 7)
      continue
    }
    const len = T.h * CROWN_AT
    if (above < TRUNK_H) for (let s = 6; s < len; s += 8) {
      const ox = T.x + T.dx * s, oz = T.z + T.dz * s
      if ((x - ox) ** 2 + (z - oz) ** 2 < (range + TRUNK_R) ** 2) put(ox, oz, TRUNK_R)
    }
    const kx = T.x + T.dx * (len + T.r * 0.3), kz = T.z + T.dz * (len + T.r * 0.3), kr = T.r * 0.62
    // (The crown soft — branches and leaves glance you off, never a wreck; the trunk stays solid: "too much crashing" — the
    //  user, 2026-12-11, flying THUNDERHEAD.)
    if (above < 28 && (x - kx) ** 2 + (z - kz) ** 2 < (range + kr) ** 2) put(kx, kz, kr, true)
  }
  return n
}

/** Where each tree burns, in its own unit frame (the jungle emergent: foot 0, top 1): its crown, then flames down its trunk
 *  (ten, ~18 m apart once it's down: four round glows read as a boulder and the trunk you hit didn't show), and a smoke
 *  column over the crown, lit from below — what marks the place from kilometres off, and on lap two. */
const EMBERS = 10
const PER = 1 + EMBERS + 1

/** The trees as drawn: one instanced mesh of the jungle's own emergent (its geometry and the world's landform material),
 *  each standing, falling or down; and their fire (above), and its light on the ground (MOUND_U.uFires: the terrain's
 *  fireLight) and on everything lit near the nearest one (a point light). */
export class StormTreesView {
  readonly mesh: THREE.InstancedMesh
  readonly glow: THREE.Mesh
  // (The nearest burning tree's light on everything lit — its own crown and trunk, the trees round it, the craft — is
  //  FIRE_U, src/shaders.ts: a three PointLight cost every lit pixel at any range.)
  private readonly gPos: Float32Array
  private readonly gA: Float32Array
  private readonly m = new THREE.Matrix4()
  private readonly q = new THREE.Quaternion()
  private readonly ax = new THREE.Vector3()
  private readonly p = new THREE.Vector3()
  private readonly s = new THREE.Vector3()
  private readonly v = new THREE.Vector3()
  private readonly right = new THREE.Vector3()
  private readonly up = new THREE.Vector3()
  private readonly keep: THREE.InstancedBufferAttribute

  constructor(scene: THREE.Scene, geo: THREE.BufferGeometry, mat: THREE.Material, private readonly trees: StormTree[], private readonly groundY: (x: number, z: number) => number) {
    // (Its own view of the geometry, for a per-tree aKeep — the landform material's dither (lod.ts): faded out round the
    //  camera, below.)
    const g0 = view(geo)
    this.keep = new THREE.InstancedBufferAttribute(new Float32Array(trees.length).fill(1), 1).setUsage(THREE.DynamicDrawUsage)
    g0.setAttribute('aKeep', this.keep)
    this.mesh = new THREE.InstancedMesh(g0, mat, trees.length)
    this.mesh.frustumCulled = false
    this.mesh.castShadow = true
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    scene.add(this.mesh)
    const n = trees.length * PER
    this.gPos = new Float32Array(n * 4 * 3)
    this.gA = new Float32Array(n * 4)
    const uv = new Float32Array(n * 4 * 2), kind = new Float32Array(n * 4), idx: number[] = []
    for (let i = 0; i < n; i++) {
      uv.set([-1, -1, 1, -1, -1, 1, 1, 1], i * 8)
      const g = i % PER, kd = g === 0 ? 0 : g <= EMBERS ? 1 : 2
      kind.fill(kd, i * 4, i * 4 + 4)
      const b = i * 4; idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(this.gPos, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aUv', new THREE.BufferAttribute(uv, 2))
    g.setAttribute('aA', new THREE.BufferAttribute(this.gA, 1).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aK', new THREE.BufferAttribute(kind, 1))
    g.setIndex(idx)
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9)
    // Fire: a soft hot glow at the crown, tongues of flame down the trunk, smoke lit from below. Past bloom's threshold
    // where it burns hottest; the forest occludes it (depth test); it adds.
    this.glow = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 } },
      vertexShader: /* glsl */ `attribute vec2 aUv; attribute float aA; attribute float aK; varying vec2 vUv; varying float vA; varying float vK;
        void main() { vUv = aUv; vA = aA; vK = aK; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `uniform float uT; varying vec2 vUv; varying float vA; varying float vK;
        void main() {
          vec3 c;
          if (vK < 0.5) {
            float a = pow(max(0.0, 1.0 - length(vUv)), 2.2);
            c = mix(vec3(2.6, 0.7, 0.16), vec3(4.0, 2.2, 0.8), a * a) * a;
          } else if (vK < 1.5) {
            // A tongue of flame: wide and white-hot at its root, narrowing and reddening up to a flickering tip.
            float y = vUv.y * 0.5 + 0.5;
            float sway = sin(uT * 9.0 + vUv.y * 3.0 + vA * 40.0) * 0.12 * y;
            float x = abs(vUv.x + sway) / max(mix(0.95, 0.08, y), 0.05);
            float a = (1.0 - smoothstep(0.55, 1.0, x)) * (1.0 - smoothstep(0.45, 1.0, y)) * smoothstep(0.0, 0.12, y);
            c = mix(vec3(2.4, 0.5, 0.08), vec3(4.6, 2.8, 1.0), (1.0 - y) * (1.0 - x)) * a;
          } else {
            // Smoke lit from below: a soft column, orange at its foot, fading up into the dark.
            float y = vUv.y * 0.5 + 0.5, x = abs(vUv.x + 0.15 * sin(y * 4.0 + uT * 0.6) * y);
            float a = (1.0 - smoothstep(0.25, 1.0, x)) * (1.0 - smoothstep(0.05, 1.0, y)) * smoothstep(0.0, 0.06, y);
            c = vec3(0.85, 0.32, 0.09) * a * 0.6;
          }
          gl_FragColor = vec4(c * vA, 1.0);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }))
    this.glow.frustumCulled = false
    this.glow.renderOrder = 3
    scene.add(this.glow)
    this.update(new Float64Array(trees.length).fill(-1), 0, new THREE.Camera(), 0)
  }

  private put(slot: number, cx: number, cy: number, cz: number, rw: number, rh: number, upX: number, upY: number, upZ: number, a: number): void {
    const P = this.gPos, o = slot * 12
    for (let c = 0; c < 4; c++) {
      const ux = c % 2 === 0 ? -1 : 1, uy = c < 2 ? -1 : 1
      P[o + c * 3] = cx + this.right.x * ux * rw + upX * uy * rh
      P[o + c * 3 + 1] = cy + this.right.y * ux * rw + upY * uy * rh
      P[o + c * 3 + 2] = cz + this.right.z * ux * rw + upZ * uy * rh
      this.gA[slot * 4 + c] = a
    }
  }

  update(struck: Float64Array, clock: number, cam: THREE.Camera, time: number): void {
    cam.updateMatrixWorld()
    this.right.setFromMatrixColumn(cam.matrixWorld, 0)
    this.up.setFromMatrixColumn(cam.matrixWorld, 1)
    ;(this.glow.material as THREE.ShaderMaterial).uniforms.uT.value = time
    const fires = MOUND_U.uFires.value
    let best = 1e18, bx = 0, by = 0, bz = 0, ba = 0
    for (let k = 0; k < this.trees.length; k++) {
      const T = this.trees[k], age = struck[k] < 0 ? -1 : clock - struck[k], f = fallK(age)
      // About the foot, round the horizontal axis square to its fall; lying, it rests on its trunk (raised by it).
      this.ax.set(T.dz, 0, -T.dx)
      this.q.setFromAxisAngle(this.ax, f * (Math.PI / 2 - 0.04))
      this.p.set(T.x, this.groundY(T.x, T.z) + f * TRUNK_R * 0.8, T.z)
      this.s.set(T.r, T.h, T.r)
      this.m.compose(this.p, this.q, this.s)
      this.mesh.setMatrixAt(k, this.m)
      const down = age >= FALL, base = k * PER
      const fl = (j: number) => 0.75 + 0.25 * Math.sin(time * (9 + j * 1.7) + k * 2.3) * Math.sin(time * (5.3 + j * 0.6) + k)
      // The crown: from the strike (taking hold over half a second), on the side facing you (centred, its own lumps hid it).
      this.v.set(0, 0.8, 0).applyMatrix4(this.m)
      const ux = this.v.x, uy = this.v.y, uz = this.v.z
      const cdx = cam.position.x - ux, cdy = cam.position.y - uy, cdz = cam.position.z - uz, cl = Math.hypot(cdx, cdy, cdz) || 1
      const push = Math.min(cl * 0.5, T.r * 0.85)
      const crownA = age < 0 ? 0 : Math.min(1, age / 0.5) * fl(0)
      // Never in the lens (THUNDERHEAD 'nearly impossible: trees in the camera, can't see anything ahead' — the user,
      // 2026-12-12): the crown is soft to fly through (only 0.62 R of it pushes you) and the camera followed you into its
      // leaves, and its fire — an 80 m glow pulled toward you, flames 30 m tall down the trunk — filled the screen. All of it
      // dissolves as the camera comes within ~1.6 crowns of its middle, or 40 m of the trunk, and is gone inside.
      const ex = this.v.x - this.p.x, ey = this.v.y - this.p.y, ez = this.v.z - this.p.z, el = ex * ex + ey * ey + ez * ez || 1
      const tq = Math.max(0, Math.min(1, ((cam.position.x - this.p.x) * ex + (cam.position.y - this.p.y) * ey + (cam.position.z - this.p.z) * ez) / el))
      const dTrunk = Math.hypot(cam.position.x - this.p.x - ex * tq, cam.position.y - this.p.y - ey * tq, cam.position.z - this.p.z - ez * tq)
      const near = Math.min(THREE.MathUtils.smoothstep(cl, T.r * 0.8, T.r * 1.6), THREE.MathUtils.smoothstep(dTrunk, 14, 40))
      this.keep.setX(k, near >= 0.999 ? 1 : Math.max(0.002, near))
      this.put(base, ux + (cdx / cl) * push, uy + (cdy / cl) * push, uz + (cdz / cl) * push, T.r * 1.5, T.r * 1.5, this.up.x, this.up.y, this.up.z, crownA * near)
      // Flames down the trunk once it's down, rising (world up) from it: its outline across the lane.
      for (let j = 0; j < EMBERS; j++) {
        this.v.set(0, 0.06 + (0.6 * j) / (EMBERS - 1), 0).applyMatrix4(this.m)
        const a = down ? Math.min(1, (age - FALL) / (0.4 + j * 0.12)) * fl(j + 1) * 0.85 : 0
        // (10–14 m wide, 2.5× as tall: at 7 they were specks a few hundred metres off.)
        const rw = 12 + 2.5 * Math.sin(k * 3.1 + j * 1.9), rh = rw * 2.5
        const fd = Math.hypot(cam.position.x - this.v.x, cam.position.y - this.v.y - rh * 0.8, cam.position.z - this.v.z)
        this.put(base + 1 + j, this.v.x, this.v.y + rh * 0.8, this.v.z, rw, rh, 0, 1, 0, a * THREE.MathUtils.smoothstep(fd, rh * 0.8, rh * 2))
      }
      // Smoke over the crown, lit from below — 380 m of it, from the strike on.
      const smokeA = age < 0 ? 0 : Math.min(1, age / 2.5)
      this.put(base + 1 + EMBERS, ux, uy + 190, uz, 70, 190, 0, 1, 0, smokeA)
      // Its light from the crown itself (from the glow pulled toward you, it slid as you passed).
      if (k < fires.length) fires[k].set(ux, uz, crownA * (down ? 1.3 : 0.9), down ? 190 : 130)
      if (crownA > 0.05) { const d = cl * cl; if (d < best) { best = d; bx = ux; by = uy; bz = uz; ba = crownA } }
    }
    // (One light, at the nearest fire: six point lights in every lit material would cost a weak GPU dearly.)
    FIRE_U.uFireP.value.set(bx, by + 25, bz)
    FIRE_U.uFireC.value.set(1.0, 0.45, 0.15).multiplyScalar(ba * 450)
    this.mesh.instanceMatrix.needsUpdate = true
    this.keep.needsUpdate = true
    ;(this.glow.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true
    ;(this.glow.geometry.attributes.aA as THREE.BufferAttribute).needsUpdate = true
  }
}
