// THUNDERHEAD's storm (docs/THUNDERHEAD.md): the lightning. Strikes come on a schedule keyed to the race clock (the
// same flashes in a replay, a ghost run or a fixed-step sim), each a few pulses of light over half a second. The flash
// lights everything that takes MOUND_U.uFlash (the sky, the clouds, the fog and mist, the ground) and, through a
// hemisphere light, every lit material (trees, rocks, rivals, your craft). Close strikes draw their bolt and crack
// overhead; far ones are sheet lightning inside the cloud and a long roll.
import * as THREE from 'three'
import { MOUND_U } from './terrain'

const hash = (n: number): number => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }

/** One strike: when (race clock, s), where, how close it is meant to be, its pulses. */
interface Strike { t: number; ahead: number; side: number; x: number; z: number; close: boolean; pulses: [number, number][]; seed: number; bottom: number; fixed?: boolean; big?: boolean }

// (Low, as storm bases are: a 1.5 km bolt 2–5 km ahead stood out of the chase camera's frame.)
const CLOUD_BASE = 1000
const BOLT_SEGS = 26, BRANCHES = 3, BRANCH_SEGS = 9
const MAX_QUADS = BOLT_SEGS + BRANCHES * BRANCH_SEGS

export interface StormView {
  /** The race clock (s; negative in the count). */
  clock: number
  cam: THREE.Vector3
  /** Where the player is, and the course's heading there (to put strikes ahead, where you'll see them). */
  px: number; pz: number; tx: number; tz: number
}

export class Storm {
  readonly bolt: THREE.Mesh
  readonly light: THREE.HemisphereLight
  private readonly geo: THREE.BufferGeometry
  private readonly pos: Float32Array
  private readonly alpha: Float32Array
  private next = 0
  private cur: Strike | null = null
  private k = 0
  /** Called once per strike as it starts: distance (m) and a pan (−1 … 1) for the thunder. */
  onStrike: ((dist: number, pan: number, close: boolean, big: boolean) => void) | null = null
  /** REDUCE FLASHING (settings, from prefers-reduced-motion): one soft capped swell per strike, not 2–5 hard pulses
   *  50–140 ms apart (a 7–20 Hz flicker — past the 3-a-second guideline for photosensitive players). */
  calm = false

  constructor(scene: THREE.Scene, private readonly seed: number) {
    this.pos = new Float32Array(MAX_QUADS * 6 * 3)
    this.alpha = new Float32Array(MAX_QUADS * 6)
    this.geo = new THREE.BufferGeometry()
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage))
    this.geo.setAttribute('aA', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage))
    this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9)
    // The bolt: blinding white-violet, well past bloom's threshold; additive, never fogged, never writing depth.
    const mat = new THREE.ShaderMaterial({
      uniforms: { uI: { value: 0 } },
      vertexShader: /* glsl */ `attribute float aA; varying float vA; void main() { vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `uniform float uI; varying float vA; void main() { gl_FragColor = vec4(vec3(5.0, 5.4, 7.5) * uI * vA, 1.0); }`,
      // (Both faces: a ribbon's winding depends on which way it was turned to the camera.)
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    })
    this.bolt = new THREE.Mesh(this.geo, mat)
    this.bolt.frustumCulled = false
    // (Always drawn — dark between strikes, one zero-size quad: hidden till the first strike, its program compiled then,
    //  a hitch on the first flash.)
    this.geo.setDrawRange(0, 6)
    this.bolt.renderOrder = 5
    scene.add(this.bolt)
    // The flash on everything lit by three's lights: a cold sky light from above, nothing from below.
    this.light = new THREE.HemisphereLight(new THREE.Color(0.62, 0.7, 0.95), new THREE.Color(0.03, 0.035, 0.04), 0)
    this.light.layers.enableAll()
    scene.add(this.light)
  }

  /** Back to the start of the schedule (a new race, a restart). */
  reset(): void { this.next = 0; this.cur = null; this.k = 0; this.set(0) }

  /** The strike after `k`: 2–6.5 s later; every fourth or so close (its bolt seen, its crack heard). */
  private make(k: number, after: number): Strike {
    const h = (i: number) => hash(this.seed * 7.13 + k * 11.37 + i * 3.71)
    const t = after + 2.0 + 4.5 * h(1)
    const close = h(2) < 0.32
    // Ahead of you along the course: close ones 2.5–5 km on, inside the view (off the line by up to a quarter of the
    // way — you see the whole bolt fall); far ones 3–9 km away anywhere ahead, sheet lightning in the cloud.
    const ahead = close ? 2500 + 2500 * h(3) : 3000 + 6000 * h(3)
    const side = (h(4) < 0.5 ? -1 : 1) * (close ? 150 + ahead * 0.25 * h(5) : 3000 + 6000 * h(5))
    // Pulses: the leader, then 1–3 return strokes, each weaker (a bolt flickers).
    const n = 2 + Math.floor(h(6) * 3), pulses: [number, number][] = []
    let dt = 0
    for (let i = 0; i < n; i++) { pulses.push([dt, (i === 0 ? 1 : 0.55 + 0.4 * h(10 + i)) * (close ? 1.35 : 0.5 + 0.35 * h(7))]); dt += 0.05 + 0.09 * h(20 + i) }
    return { t, ahead, side, x: 0, z: 0, close, pulses, seed: k, bottom: 0 }
  }

  /** A strike at a place, now (THUNDERHEAD's trees, race.ts stepStorm): close, its channel ending at height y — the
   *  schedule carries on after it. */
  strikeAt(x: number, y: number, z: number, clock: number, k: number): void {
    const h = (i: number) => hash(this.seed * 5.9 + k * 13.1 + i * 2.7)
    this.cur = { t: clock, ahead: 0, side: 0, x, z, close: true, pulses: [[0, 1.5], [0.07, 0.95], [0.17, 0.6 + 0.3 * h(1)], [0.31, 0.45]], seed: 500 + k, bottom: y, fixed: true, big: true }
    this.next = 0
  }

  update(v: StormView): void {
    // Before the first, and after a rewind (a restart): the schedule from the clock.
    if (this.cur && v.clock < this.cur.t - 0.01) this.reset()
    if (!this.cur) { this.cur = this.make(0, Math.min(v.clock, -3)); this.k = 0 }
    // The next strike once this one is over.
    while (v.clock > this.cur.t + 1.2) { this.k++; this.cur = this.make(this.k, this.cur.t); this.next = 0 }
    const s = this.cur, age = v.clock - s.t
    if (age < 0) { this.set(0); (this.bolt.material as THREE.ShaderMaterial).uniforms.uI.value = 0; return }
    if (this.next === 0) {
      this.next = 1
      // (Placed as it falls, from where you are then: at Mach 6 you cover 12+ km between strikes.)
      if (!s.fixed) { s.x = v.px + v.tx * s.ahead - v.tz * s.side; s.z = v.pz + v.tz * s.ahead + v.tx * s.side }
      this.build(s, v.cam)
      const dx = s.x - v.cam.x, dz = s.z - v.cam.z, dist = Math.hypot(dx, dz)
      // (Pan: which side of your heading it struck.)
      const pan = (dx * v.tz - dz * v.tx) / Math.max(1, dist)
      this.onStrike?.(dist, -pan, s.close, !!s.big)
      MOUND_U.uFlashDir.value.set(dx, CLOUD_BASE * 0.6 - v.cam.y, dz).normalize()
    }
    // The flash: each pulse a sharp rise and a ~45 ms fall.
    let f = 0
    if (this.calm) f = 0.55 * (s.close ? 1 : 0.6) * THREE.MathUtils.smoothstep(age, 0, 0.12) * (1 - THREE.MathUtils.smoothstep(age, 0.12, 0.7))
    else for (const [t0, a] of s.pulses) { const u = age - t0; if (u >= 0) f += a * Math.exp(-u / 0.045) * Math.min(1, u / 0.006) }
    this.set(f)
    // The bolt only in the pulses (a close strike's channel stays faintly lit between them).
    const m = this.bolt.material as THREE.ShaderMaterial
    m.uniforms.uI.value = s.close && age < 0.6 ? Math.min(1.6, f * 1.3 + (age < 0.45 ? 0.08 : 0)) : 0
  }

  private set(f: number): void {
    MOUND_U.uFlash.value = f
    this.light.intensity = f * 2.6
  }

  /** The channel: a jagged walk from the cloud base down to the ground, wandering less as it nears the ground, with a few
   *  forks; each segment a ribbon turned to face the camera where it was when the bolt fell. */
  private build(s: Strike, cam: THREE.Vector3): void {
    const h = (i: number) => hash(this.seed * 3.3 + s.seed * 17.9 + i * 1.618)
    let q = 0
    const quad = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, w: number, a: number) => {
      // Sideways: across the segment and the view.
      const sx = bx - ax, sy = by - ay, sz = bz - az, vx = (ax + bx) / 2 - cam.x, vy = (ay + by) / 2 - cam.y, vz = (az + bz) / 2 - cam.z
      let cx = sy * vz - sz * vy, cy = sz * vx - sx * vz, cz = sx * vy - sy * vx
      const cl = Math.hypot(cx, cy, cz) || 1
      // (At least ~1.5 px wide however far: a far bolt is thin, but never a broken thread.)
      const ww = Math.max(w, Math.hypot(vx, vy, vz) * 0.0016)
      cx = (cx / cl) * ww; cy = (cy / cl) * ww; cz = (cz / cl) * ww
      const P = this.pos, o = q * 18
      const v = [ax - cx, ay - cy, az - cz, ax + cx, ay + cy, az + cz, bx + cx, by + cy, bz + cz, ax - cx, ay - cy, az - cz, bx + cx, by + cy, bz + cz, bx - cx, by - cy, bz - cz]
      for (let i = 0; i < 18; i++) P[o + i] = v[i]
      for (let i = 0; i < 6; i++) this.alpha[q * 6 + i] = a
      q++
    }
    // The main channel.
    const pts: [number, number, number][] = []
    let x = s.x + (h(1) - 0.5) * 900, y = CLOUD_BASE + s.bottom * 0.5, z = s.z + (h(2) - 0.5) * 900
    for (let i = 0; i <= BOLT_SEGS; i++) {
      const u = i / BOLT_SEGS
      pts.push([x, y, z])
      const wob = 260 * (1 - u * 0.8)
      x += (s.x - x) / (BOLT_SEGS - i + 1) + (h(10 + i) - 0.5) * wob
      z += (s.z - z) / (BOLT_SEGS - i + 1) + (h(40 + i) - 0.5) * wob
      y = s.bottom + (CLOUD_BASE + s.bottom * 0.5 - s.bottom) * (1 - (i + 1) / BOLT_SEGS)
    }
    pts[BOLT_SEGS] = [s.x, s.bottom, s.z]
    for (let i = 0; i < BOLT_SEGS; i++) quad(...pts[i], ...pts[i + 1], 7, 1)
    // Forks off the upper two thirds, fading as they go.
    for (let b = 0; b < BRANCHES; b++) {
      const i0 = 2 + Math.floor(h(80 + b) * BOLT_SEGS * 0.6)
      let [bx, by, bz] = pts[i0]
      const dx = (h(90 + b) - 0.5) * 2, dz = (h(95 + b) - 0.5) * 2
      for (let j = 0; j < BRANCH_SEGS; j++) {
        const nx = bx + dx * 160 + (h(100 + b * 20 + j) - 0.5) * 220, ny = by - 70 - 60 * h(130 + b * 20 + j), nz = bz + dz * 160 + (h(160 + b * 20 + j) - 0.5) * 220
        quad(bx, by, bz, nx, ny, nz, 3.5, 0.6 * (1 - j / BRANCH_SEGS))
        bx = nx; by = ny; bz = nz
      }
    }
    this.geo.setDrawRange(0, q * 6)
    ;(this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true
    ;(this.geo.attributes.aA as THREE.BufferAttribute).needsUpdate = true
  }
}
