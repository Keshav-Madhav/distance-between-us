// Your wake, bolder (the user's fun slate, "wake wrecks the world"): low and fast over the ground you leave a streak
// pressed into it that fades over seconds, and put up flocks of birds ahead of you. The soft growth lying flat is the
// scatter's own (src/scatter.ts WAKE_U); the rooster tail off a river is the water's plume (src/wake.ts WakePlumes —
// puffs of smoke behind a craft were FLASH FLOOD's lesson: cotton balls on the lens).
import * as THREE from 'three'
import { SKY_GLSL, type Biome } from './terrain'

interface StreakPt { t: number; lx: number; ly: number; lz: number; rx: number; ry: number; rz: number }
/** One craft's streak: its points, its mesh. (Every racer near you leaves one — the chase camera never sees its own
 *  craft's, behind it; the field's ahead carve the ground in front of you.) */
interface Strip { key: object | null; pts: StreakPt[]; mesh: THREE.Mesh; sp: THREE.BufferAttribute; sa: THREE.BufferAttribute; fed: boolean; edge: THREE.Color }
const STRIPS = 6
interface Bird { p: THREE.Vector3; v: THREE.Vector3; t: number; life: number; ph: number }

const STREAK_N = 96
const BIRDS = 72

export interface WakeIn {
  dt: number; time: number
  on: boolean
  pos: THREE.Vector3; fwd: THREE.Vector3; right: THREE.Vector3; vel: THREE.Vector3
  mach: number; agl: number
  /** Half-width of the swath (m). */
  w: number
  ground: (x: number, z: number) => number
}

export class WakeFx {
  readonly group = new THREE.Group()
  private strips: Strip[] = []
  private birds: Bird[] = []
  private flock: THREE.InstancedMesh; private phase: THREE.InstancedBufferAttribute
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private s = new THREE.Vector3(); private e = new THREE.Euler()
  private flockT = 0
  private birdK: number

  constructor(biome: Biome, streakTint: [number, number, number]) {
    // The streak: a band the swath's width laid on the ground, darker at its edges where the ground was thrown aside.
    const side = new THREE.BufferAttribute(new Float32Array(STREAK_N * 2).map((_, i) => (i & 1 ? 1 : -1)), 1)
    const idx: number[] = []; for (let i = 0; i < STREAK_N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      uniforms: { uC: { value: new THREE.Color(...streakTint) }, uE: { value: new THREE.Color(1, 0.6, 0.3) } },
      vertexShader: 'attribute float aA; attribute float aSide; varying float vA; varying float vS; void main(){ vA = aA; vS = aSide; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      // (A groove darker at its middle with a thin edge in its rider's colour: one look that reads as a wake, on sand,
      //  grass or snow — the art critic found three looks, none of them a wake.)
      fragmentShader: `uniform vec3 uC; uniform vec3 uE; varying float vA; varying float vS;
        void main(){ float s = abs(vS); float edge = smoothstep(0.72, 0.86, s) * (1.0 - smoothstep(0.9, 1.0, s)); float mid = (1.0 - smoothstep(0.0, 0.7, s)) * 0.42;
          gl_FragColor = vec4(mix(uC, uE, edge), (edge * 0.5 + mid) * vA); }` })
    for (let k = 0; k < STRIPS; k++) {
      const g = new THREE.BufferGeometry()
      const sp = new THREE.BufferAttribute(new Float32Array(STREAK_N * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage)
      const sa = new THREE.BufferAttribute(new Float32Array(STREAK_N * 2), 1).setUsage(THREE.DynamicDrawUsage)
      g.setAttribute('position', sp); g.setAttribute('aA', sa); g.setAttribute('aSide', side); g.setIndex(idx)
      const m2 = mat.clone(); m2.uniforms = { uC: mat.uniforms.uC, uE: { value: new THREE.Color(1, 0.6, 0.3) } }
      const mesh = new THREE.Mesh(g, m2); mesh.frustumCulled = false; mesh.visible = false; this.group.add(mesh)
      this.strips.push({ key: null, pts: [], mesh, sp, sa, fed: false, edge: m2.uniforms.uE.value as THREE.Color })
    }
    // Birds: each a gull's M — body, inner wing to the wrist, outer wing swept back to the tip — flapping by its own phase,
    // the hand a beat behind the arm; climbing away as a flock. (A bare two-triangle V in flat 0.05 black, unfogged, read
    // as 'flat black triangles' over the canopy — round 20's art critic: now brown-grey, a lit back, a dark belly, in the
    // haze with distance.)
    const bg = new THREE.BufferGeometry()
    const wing = (sx: number): number[] => {
      const SL = [0.12 * sx, 0, 0.22], ST = [0.12 * sx, 0, -0.18], EL = [0.62 * sx, 0.04, 0.2], ET = [0.55 * sx, 0.02, -0.2], TP = [1.35 * sx, -0.02, -0.3]
      return [...SL, ...EL, ...ET, ...SL, ...ET, ...ST, ...EL, ...TP, ...ET]
    }
    const body = [0, 0, 0.55, 0.1, 0, 0.05, 0, 0, -0.5, 0, 0, 0.55, 0, 0, -0.5, -0.1, 0, 0.05, -0.13, 0, -0.5, 0.13, 0, -0.5, 0, 0, -0.28]
    bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...wing(1), ...wing(-1), ...body]), 3))
    this.phase = new THREE.InstancedBufferAttribute(new Float32Array(BIRDS), 1)
    bg.setAttribute('aPh', this.phase)
    const light = biome === 'ice'
    // (Faded out close to the camera: a flock passing a few metres off was four flat black triangles across a third of the
    //  view — round 5's art critic, RED MESA.)
    const bm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uC: { value: new THREE.Color(light ? 0.85 : 0.1, light ? 0.88 : 0.09, light ? 0.9 : 0.085) } },
      // (The wing's normal follows the flap — smooth across it, not lit facet by facet: 'folded paper cranes' — and the
      //  primaries darker toward the tips. Faded only right at the lens: from 45 m in they went 'half-transparent ghosts'.)
      vertexShader: `uniform float uT; attribute float aPh; varying float vD; varying vec3 vW; varying vec3 vNw; varying float vAx; void main(){ vec3 p = position; float ax = abs(p.x);
        float f = sin(uT * 13.0 + aPh), h = sin(uT * 13.0 + aPh - 0.9);
        p.y += f * min(ax, 0.6) * 0.75 + h * max(ax - 0.6, 0.0) * 0.9;
        float sl = ax < 0.58 ? f * 0.75 : h * 0.9;
        vNw = normalize(mat3(instanceMatrix) * vec3(-sign(p.x) * sl * step(0.05, ax), 1.0, 0.0)); vAx = ax;
        vec4 w = instanceMatrix * vec4(p, 1.0); vW = w.xyz; vD = distance(w.xyz, cameraPosition); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `uniform vec3 uC; varying float vD; varying vec3 vW; varying vec3 vNw; varying float vAx;
        ${SKY_GLSL}
        void main(){ float a = smoothstep(8.0, 22.0, vD); if (a < 0.01) discard;
          vec3 N = normalize(vNw);
          bool top = dot(N, cameraPosition - vW) > 0.0;
          vec3 c = top ? uC * (1.4 + 2.2 * max(dot(N, SUN_DIR), 0.0)) : uC * (0.6 + 0.3 * max(dot(-N, SUN_DIR), 0.0));
          c *= mix(1.0, 0.55, smoothstep(0.85, 1.3, vAx));
          gl_FragColor = vec4(applyFog(c, vW), a); }` })
    this.flock = new THREE.InstancedMesh(bg, bm, BIRDS); this.flock.count = 0; this.flock.frustumCulled = false
    this.flock.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    this.group.add(this.flock)
    this.birdK = biome === 'forest' || biome === 'jungle' ? 1 : biome === 'desert' || biome === 'ice' ? 0.45 : biome === 'city' ? 0.3 : 0
  }

  /** Each frame, before feed(): every strip unfed. */
  begin(): void { for (const s of this.strips) s.fed = false }
  /** A craft's streak this frame (`key` the craft): a point every ~half a swath — the ground under each edge read once,
   *  as it's laid. */
  feed(key: object, on: boolean, pos: THREE.Vector3, right: THREE.Vector3, w: number, time: number, ground: (x: number, z: number) => number, col?: THREE.Color): void {
    let st = this.strips.find((s) => s.key === key)
    if (!st) {
      if (!on) return
      st = this.strips.find((s) => !s.key) ?? this.strips.find((s) => !s.fed && !s.pts.length)
      if (!st) return
      st.key = key; st.pts.length = 0
      if (col) st.edge.copy(col).multiplyScalar(0.8)
    }
    st.fed = true
    if (!on) return
    const pts = st.pts, last = pts[pts.length - 1], cx = last ? (last.lx + last.rx) / 2 : 0, cz = last ? (last.lz + last.rz) / 2 : 0
    const gap = last ? Math.hypot(pos.x - cx, pos.z - cz) : Infinity
    if (last && gap > 600) pts.length = 0
    if (!last || gap > Math.max(30, w * 0.95)) {
      const hw = w * 0.75, rl = Math.hypot(right.x, right.z) || 1, rx = right.x / rl, rz = right.z / rl
      const lx = pos.x - rx * hw, lz = pos.z - rz * hw, Rx = pos.x + rx * hw, Rz = pos.z + rz * hw
      pts.push({ t: time, lx, lz, ly: ground(lx, lz) + 0.3, rx: Rx, rz: Rz, ry: ground(Rx, Rz) + 0.3 })
      if (pts.length > STREAK_N) pts.shift()
    }
  }
  /** After feeding: the streaks drawn (an unfed strip fades out and is freed). */
  end(time: number): void {
    for (const s of this.strips) {
      while (s.pts.length && time - s.pts[0].t > 5) s.pts.shift()
      if (!s.fed && !s.pts.length) s.key = null
      this.drawStrip(s, time)
    }
  }
  /** The birds (your own wake only). */
  update(w: WakeIn): void {
    const { dt, time } = w
    // Birds: a flock now and then, put up ahead of you off to a side as the noise reaches them; they climb and scatter.
    this.flockT -= dt
    if (w.on && this.birdK > 0 && w.agl < 40 && w.mach > 1.2 && this.flockT <= 0) {
      this.flockT = (1.0 + Math.random() * 1.8) / this.birdK
      // (Put up ~1.2 s ahead and close beside the swath, so they're in the air and big as you pass: at 900 m and 2.6 m
      //  across they were specks.) They take off as the noise reaches them — ~0.9 s before you do.
      const sp = Math.hypot(w.vel.x, w.vel.z), ahead = Math.min(3000, 80 + sp * 1.2), side = (Math.random() < 0.5 ? -1 : 1) * (w.w * (0.6 + Math.random()) + 40)
      const fx = w.pos.x + w.fwd.x * ahead + w.right.x * side, fz = w.pos.z + w.fwd.z * ahead + w.right.z * side
      const gy = w.ground(fx, fz), n = 20 + Math.floor(Math.random() * 14), away = Math.sign(side), wait = Math.max(0, ahead / Math.max(sp, 1) - 0.9)
      for (let i = 0; i < n && this.birds.length < BIRDS; i++) {
        const R = Math.random
        // (Up off the ground already, so they're seen against the sky, not lost in the meadow — the art critic.)
        this.birds.push({ p: new THREE.Vector3(fx + (R() - 0.5) * 60, gy + 25 + R() * 50, fz + (R() - 0.5) * 60),
          v: new THREE.Vector3(w.right.x * away * (18 + R() * 14) + (R() - 0.5) * 10, 16 + R() * 14, w.right.z * away * (18 + R() * 14) + (R() - 0.5) * 10),
          t: -wait - R() * 0.3, life: 7 + R() * 3, ph: R() * 6.283 })
      }
    }
    let n = 0
    for (let i = this.birds.length - 1; i >= 0; i--) {
      const b = this.birds[i]
      b.t += dt
      if (b.t > b.life) { this.birds.splice(i, 1); continue }
      if (b.t < 0) { this.e.set(0, b.ph, 0); this.m.compose(b.p, this.q.setFromEuler(this.e), this.s.setScalar(1.2)); this.flock.setMatrixAt(n, this.m); this.phase.setX(n, 0); n++; continue }
      b.v.y *= 1 - 0.25 * dt; b.p.addScaledVector(b.v, dt)
      const sc = 4.5 * Math.min(1, 0.4 + b.t * 3) * Math.min(1, (b.life - b.t) * 1.5)
      this.e.set(Math.atan2(b.v.y, Math.hypot(b.v.x, b.v.z)) * -0.5, Math.atan2(b.v.x, b.v.z), 0)
      this.m.compose(b.p, this.q.setFromEuler(this.e), this.s.setScalar(sc))
      this.flock.setMatrixAt(n, this.m); this.phase.setX(n, b.ph); n++
    }
    this.flock.count = n
    if (n) { this.flock.instanceMatrix.needsUpdate = true; this.phase.needsUpdate = true }
    ;(this.flock.material as THREE.ShaderMaterial).uniforms.uT.value = time
  }
  private drawStrip(st: Strip, time: number): void {
    const n = st.pts.length
    st.mesh.visible = n > 1
    if (n < 2) return
    const P = st.sp.array as Float32Array, A = st.sa.array as Float32Array
    for (let i = 0; i < n; i++) {
      const q = st.pts[i], o = i * 6
      P[o] = q.lx; P[o + 1] = q.ly; P[o + 2] = q.lz; P[o + 3] = q.rx; P[o + 4] = q.ry; P[o + 5] = q.rz
      // Fades over 5 s; eased in at the oldest end (no step where a point drops) and at the craft (no hard front).
      const a = Math.max(0, 1 - (time - q.t) / 5) * Math.min(1, (i + 1) / 4) * Math.min(1, (n - 1 - i) / 2 + 0.3)
      A[i * 2] = A[i * 2 + 1] = a
    }
    st.sp.needsUpdate = true; st.sa.needsUpdate = true
    st.mesh.geometry.setDrawRange(0, (n - 1) * 6)
  }
  /** Tests: birds up, strips in use and their points. */
  get state() { return { birds: this.birds.length, flying: this.birds.filter((b) => b.t >= 0).length, strips: this.strips.filter((s) => s.key).map((s) => s.pts.length) } }
  shift(dx: number, dz: number): void {
    for (const s of this.strips) for (const q of s.pts) { q.lx += dx; q.lz += dz; q.rx += dx; q.rz += dz }
    for (const b of this.birds) { b.p.x += dx; b.p.z += dz }
  }
  clear(): void { for (const s of this.strips) { s.pts.length = 0; s.key = null; s.mesh.visible = false } this.birds.length = 0; this.flock.count = 0 }
}
