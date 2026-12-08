// THUNDERHEAD's storm trees (docs/THUNDERHEAD.md): six giant emergents standing just off the line, lap one. As the
// leader comes within ~9 km of one, lightning takes it; it burns and topples across its side of the track (2.4 s) and
// lies there, burning, for the rest of the race — on lap two you know where they are. Pure layout and geometry here,
// shared by the race (the sim: when each is struck, the AI's way round, the collisions) and the view (the meshes).
import * as THREE from 'three'
import type { Course } from './course'
import type { Obstacle } from './world'
import { MOUND_U } from './terrain'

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
  const put = (ox: number, oz: number, cr: number) => {
    let o = out[n]
    if (!o) out[n] = o = { x: 0, z: 0, cr: 0, big: false }
    o.x = ox; o.z = oz; o.cr = cr; o.big = false; o.wall = false; o.fixedI = -1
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
    if (above < 28 && (x - kx) ** 2 + (z - kz) ** 2 < (range + kr) ** 2) put(kx, kz, kr)
  }
  return n
}

/** Where each tree burns, in its own unit frame (the jungle emergent: foot 0, top 1): the crown, then down the trunk. */
const GLOWS: [number, number, number][] = [[0, 0.8, 0], [0, 0.62, 0], [0, 0.42, 0], [0, 0.22, 0]]

/** The trees as drawn: one instanced mesh of the jungle's own emergent (its geometry and the world's landform material),
 *  each standing, falling or down; and their fire — glows riding the crown from the strike (it falls as a burning arc)
 *  and along the trunk once it's down, and its light on the ground (MOUND_U.uFires: the terrain's fireLight). */
export class StormTreesView {
  readonly mesh: THREE.InstancedMesh
  readonly glow: THREE.Mesh
  /** The nearest burning tree's light on everything lit (its own crown and trunk, the trees round it, the craft). */
  readonly light: THREE.PointLight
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

  constructor(scene: THREE.Scene, geo: THREE.BufferGeometry, mat: THREE.Material, private readonly trees: StormTree[], private readonly groundY: (x: number, z: number) => number) {
    this.mesh = new THREE.InstancedMesh(geo, mat, trees.length)
    this.mesh.frustumCulled = false
    this.mesh.castShadow = true
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    scene.add(this.mesh)
    const n = trees.length * GLOWS.length
    this.gPos = new Float32Array(n * 4 * 3)
    this.gA = new Float32Array(n * 4)
    const uv = new Float32Array(n * 4 * 2), idx: number[] = []
    for (let i = 0; i < n; i++) { uv.set([-1, -1, 1, -1, -1, 1, 1, 1], i * 8); const b = i * 4; idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3) }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(this.gPos, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('aUv', new THREE.BufferAttribute(uv, 2))
    g.setAttribute('aA', new THREE.BufferAttribute(this.gA, 1).setUsage(THREE.DynamicDrawUsage))
    g.setIndex(idx)
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9)
    // Fire light: soft, hot at the heart, past bloom's threshold — the forest occludes it (depth test), it adds.
    this.glow = new THREE.Mesh(g, new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `attribute vec2 aUv; attribute float aA; varying vec2 vUv; varying float vA;
        void main() { vUv = aUv; vA = aA; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `varying vec2 vUv; varying float vA;
        void main() { float r = length(vUv); float a = pow(max(0.0, 1.0 - r), 2.2); gl_FragColor = vec4(mix(vec3(2.6, 0.7, 0.16), vec3(4.0, 2.2, 0.8), a * a) * a * vA, 1.0); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }))
    this.glow.frustumCulled = false
    this.glow.renderOrder = 3
    scene.add(this.glow)
    this.light = new THREE.PointLight(new THREE.Color(1.0, 0.45, 0.15), 0, 900, 1.2)
    this.light.layers.enableAll()
    scene.add(this.light)
    this.update(new Float64Array(trees.length).fill(-1), 0, new THREE.Camera(), 0)
  }

  update(struck: Float64Array, clock: number, cam: THREE.Camera, time: number): void {
    cam.updateMatrixWorld()
    this.right.setFromMatrixColumn(cam.matrixWorld, 0)
    this.up.setFromMatrixColumn(cam.matrixWorld, 1)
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
      // The fire: the crown from the strike (taking hold over half a second), the trunk once it's down; flickering.
      const down = age >= FALL
      for (let gI = 0; gI < GLOWS.length; gI++) {
        const [lx, ly, lz] = GLOWS[gI]
        this.v.set(lx, ly, lz).applyMatrix4(this.m)
        const ux = this.v.x, uy = this.v.y, uz = this.v.z
        // (On its near side: centred in the crown, the crown's own lumps hid it — a black mass with a rim of glow.)
        const cdx = cam.position.x - this.v.x, cdy = cam.position.y - this.v.y, cdz = cam.position.z - this.v.z, cl = Math.hypot(cdx, cdy, cdz) || 1
        const push = Math.min(cl * 0.5, gI === 0 ? T.r * 0.85 : TRUNK_R * 2.5)
        this.v.x += (cdx / cl) * push; this.v.y += (cdy / cl) * push; this.v.z += (cdz / cl) * push
        const on = age < 0 ? 0 : gI === 0 ? Math.min(1, age / 0.5) : down ? Math.min(1, (age - FALL) / (0.6 + gI * 0.4)) : 0
        const fl = 0.75 + 0.25 * Math.sin(time * (9 + gI * 3.1) + k * 2.3) * Math.sin(time * (5.3 + gI) + k)
        const a = on * fl * (gI === 0 ? 1 : 0.7), rad = gI === 0 ? T.r * 1.5 : T.r * 0.8
        const o = (k * GLOWS.length + gI) * 12, P = this.gPos
        for (let c = 0; c < 4; c++) {
          const ux = c % 2 === 0 ? -1 : 1, uy = c < 2 ? -1 : 1
          P[o + c * 3] = this.v.x + (this.right.x * ux + this.up.x * uy) * rad
          P[o + c * 3 + 1] = this.v.y + (this.right.y * ux + this.up.y * uy) * rad
          P[o + c * 3 + 2] = this.v.z + (this.right.z * ux + this.up.z * uy) * rad
          this.gA[(k * GLOWS.length + gI) * 4 + c] = a
        }
        // Its light on the ground: from the crown (where most of it burns), wider once it's down.
        // (Its light from the crown itself: from the glow, pulled ~45 m toward you, it slid as you passed.)
        if (gI === 0 && k < fires.length) fires[k].set(ux, uz, a * (down ? 1.3 : 0.9), down ? 190 : 130)
        if (gI === 0 && a > 0.05) { const d = cl * cl; if (d < best) { best = d; bx = ux; by = uy; bz = uz; ba = a } }
      }
    }
    // (One light, at the nearest fire: six point lights in every lit material would cost a weak GPU dearly.)
    this.light.position.set(bx, by + 25, bz)
    this.light.intensity = ba * 450
    this.mesh.instanceMatrix.needsUpdate = true
    ;(this.glow.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true
    ;(this.glow.geometry.attributes.aA as THREE.BufferAttribute).needsUpdate = true
  }
}
