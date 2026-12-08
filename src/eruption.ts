// EJECTA's eruption (docs/EJECTA.md): bombs thrown from the cone's summit to land ahead of the field, each marked by a
// glowing ring on the ground from the throw; impacts leave a crater (a dent in the ground — terrain.ts MOUNDS — so the
// physics and the drawing agree), burning debris (solid: World.near's hook) and fire. Laid out from the course and its
// seed; thrown on the race clock as the field comes (race.ts stepBombs) — the same race in a replay, a savestate and
// the solver.
import * as THREE from 'three'
import type { Course } from './course'
import type { Obstacle } from './world'
import { rng } from './forest'
import { EJ, groundH, MOUND_U, SKY_GLSL, WORLD_FADE } from './terrain'
import { FBMT_GLSL, NOISE_TEX, WORLD_GLSL } from './shaders'

export interface Bomb {
  /** Where it lands: the course index (its lap's), the layout's lateral, the world point. */
  i: number; lat: number; x: number; z: number
  /** Its lap (0, 1) and salvo. */
  lap: number; salvo: number
  /** Its debris: [x, z, radius] — solid from the impact. */
  debris: [number, number, number][]
}

/** The flight (s): thrown, it lands this long after. */
export const FLIGHT_S = 3.0
/** Thrown when the field's reference would reach its landing this long after it lands (s): it lands ~0.7 s ahead of
 *  them — 1.5–2 km at Mach 7–8: seen all the way in, never a coin toss. */
export const LEAD_S = 0.7
/** A direct hit: within this of the impact point (m) as it lands. */
export const HIT_R = 60
/** The crater: depth (m) and radius (the Gaussian's, m) — shallow: at Mach speeds a deep one's rim was a ramp. */
export const CRATER_D = 5, CRATER_R = 55

/** The eruption's bombs along both laps: salvos of 2–4 every ~5 km on lap 1 (from ~7 km) and every ~3.5 km on lap 2,
 *  on gentle stretches only (THUNDERHEAD's lesson: obstacles in a bend, the field's drift carried it into them), their
 *  laterals spread across the corridor with a gap of ≥ 150 m left, never in the last 3 km nor near the line's start. */
export function layoutBombs(c: Course, seed: number): Bomb[] {
  const r = rng(seed * 131 + 7), out: Bomb[] = []
  const laps = c.def.laps ?? 1, lapI = Math.round((c.finishI - c.startI) / laps)
  let salvo = 0
  for (let lap = 0; lap < laps; lap++) {
    const step = lap === 0 ? 5000 : 3500
    for (let d = lap === 0 ? 7000 : 1500; d < lapI * 40 - (lap === laps - 1 ? 3000 : 800); d += step * (0.8 + r() * 0.4)) {
      let i = c.startI + lap * lapI + Math.round(d / 40)
      // (Onto a gentle stretch: search ±40 points for curvature under 1/7 km.)
      let best = -1
      for (let k = 0; k <= 40 && best < 0; k++) for (const s of [k, -k]) { const j = i + s; if (j > c.startI && j < c.finishI && c.curv[j] < 1 / 7000) { best = j; break } }
      if (best < 0) continue
      i = best
      const n = 2 + Math.floor(r() * (lap === 0 ? 1.6 : 2.4))
      // Laterals: n spread across ±300 m round a gap ~280 m wide left open somewhere across the line. (At 150 m the
      // pack funnelled through it and bumped itself into wrecks.)
      const gapAt = (r() * 2 - 1) * 150
      const lats: number[] = []
      for (let b = 0; b < n; b++) {
        let lat = 0, tries = 0
        do { lat = (r() * 2 - 1) * 300; tries++ } while ((Math.abs(lat - gapAt) < 140 || lats.some((l) => Math.abs(l - lat) < 70)) && tries < 40)
        lats.push(lat)
      }
      for (let b = 0; b < n; b++) {
        const j = Math.min(c.finishI - 80, i + Math.round((r() - 0.5) * 16))
        const [tx, tz] = c.tangent(j), lat = lats[b]
        const x = c.px[j] + tz * lat, z = c.pz[j] - tx * lat
        const debris: [number, number, number][] = []
        for (let q = 0; q < 3; q++) { const a = r() * 6.283, dd = 30 + r() * 45; debris.push([x + Math.cos(a) * dd, z + Math.sin(a) * dd, 5 + r() * 4]) }
        out.push({ i: j, lat, x, z, lap, salvo, debris })
      }
      salvo++
    }
  }
  return out
}

/** The bombs' debris as solid circles (World.near's hook): the ones landed by `clock` (throw times `T`, −1 not yet). */
export function bombsNear(bombs: Bomb[], T: Float64Array, clock: number, x: number, z: number, y: number, range: number, out: Obstacle[], n: number): number {
  for (let k = 0; k < bombs.length; k++) {
    if (T[k] < 0 || clock < T[k] + FLIGHT_S) continue
    const B = bombs[k]
    if (Math.abs(x - B.x) > 200 + range || Math.abs(z - B.z) > 200 + range) continue
    for (const [cx, cz, cr] of B.debris) {
      if ((x - cx) ** 2 + (z - cz) ** 2 > (range + cr) ** 2) continue
      if (y - groundH(cx, cz) > 10) continue
      let o = out[n]
      if (!o) out[n] = o = { x: 0, z: 0, cr: 0, big: false }
      o.x = cx; o.z = cz; o.cr = cr; o.big = false; o.wall = false; o.fixedI = -1
      n++
    }
  }
  return n
}

/** The summit's vent (world): where every bomb is thrown from. */
export function ventAt(): THREE.Vector3 { return new THREE.Vector3(EJ.cx, EJ.H - EJ.craterD * 0.5, EJ.cz) }

/** The eruption as drawn: bombs in flight (a fireball on its arc; its trail the particles', main.ts), the rings where
 *  they will land, and the debris that stays. */
export class EruptionView {
  private readonly balls: THREE.InstancedMesh
  private readonly rings: THREE.InstancedMesh
  private readonly rocks: THREE.InstancedMesh
  private readonly beams: THREE.InstancedMesh
  private readonly shocks: THREE.InstancedMesh
  private readonly ringT: THREE.InstancedBufferAttribute
  private readonly beamT: THREE.InstancedBufferAttribute
  private readonly shockT: THREE.InstancedBufferAttribute
  private readonly m = new THREE.Matrix4()
  private readonly zero = new THREE.Matrix4().makeScale(0, 0, 0)
  private readonly v = new THREE.Vector3()
  private readonly vent = ventAt()
  constructor(scene: THREE.Scene, private readonly bombs: Bomb[]) {
    const N = bombs.length
    this.balls = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(28, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 1.6, 0.4) }), N)
    // The ring: a flat annulus, pulsing, its alpha and size by how near the impact is (aT: 0 thrown → 1 landing).
    const rg = new THREE.RingGeometry(0.82, 1, 48, 1)
    rg.rotateX(-Math.PI / 2)
    this.ringT = new THREE.InstancedBufferAttribute(new Float32Array(N), 1)
    rg.setAttribute('aT', this.ringT)
    const rm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute float aT;
        varying float vT;
        varying vec3 vW;
        void main() { vT = aT; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        ${SKY_GLSL}
        uniform float uTime;
        varying float vT;
        varying vec3 vW;
        void main() {
          if (vT <= 0.0 || vT >= 1.0) discard;
          // (Pulsing faster as it comes; brightest at the end.)
          float pulse = 0.6 + 0.4 * sin(uTime * (8.0 + 18.0 * vT));
          vec3 c = vec3(3.2, 0.9, 0.15) * (0.4 + 0.9 * vT) * pulse;
          gl_FragColor = vec4(applyFog(c, vW) * (0.4 + 0.6 * vT), 1.0);
        }`,
    })
    this.rings = new THREE.InstancedMesh(rg, rm, N)
    // The beacon over each landing: a column of light 700 m tall, pulsing, brighter as it comes — at Mach 8 a ring on the
    // ground was a line 2 km off; a column stands up out of the plain from kilometres away.
    const bg = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true)
    bg.translate(0, 0.5, 0)
    this.beamT = new THREE.InstancedBufferAttribute(new Float32Array(N), 1)
    bg.setAttribute('aT', this.beamT)
    const bm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute float aT;
        varying float vT; varying float vY; varying vec3 vW;
        void main() { vT = aT; vY = position.y; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        ${SKY_GLSL}
        uniform float uTime;
        varying float vT; varying float vY; varying vec3 vW;
        void main() {
          if (vT <= 0.0 || vT >= 1.0) discard;
          float pulse = 0.55 + 0.45 * sin(uTime * (7.0 + 16.0 * vT));
          float a = (1.0 - vY) * (1.0 - vY) * (0.25 + 0.75 * vT) * pulse;
          gl_FragColor = vec4(applyFog(vec3(3.0, 0.7, 0.12), vW) * a * 0.55, 1.0);
        }`,
    })
    this.beams = new THREE.InstancedMesh(bg, bm, N)
    // The shockwave: a ring racing out over the ground from each impact for a second (aT its age 0–1).
    const sg = new THREE.RingGeometry(0.9, 1, 64, 1)
    sg.rotateX(-Math.PI / 2)
    this.shockT = new THREE.InstancedBufferAttribute(new Float32Array(N), 1)
    sg.setAttribute('aT', this.shockT)
    const sm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute float aT;
        varying float vT; varying vec3 vW;
        void main() { vT = aT; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        ${SKY_GLSL}
        varying float vT; varying vec3 vW;
        void main() {
          if (vT <= 0.0 || vT >= 1.0) discard;
          gl_FragColor = vec4(applyFog(vec3(3.5, 1.4, 0.4), vW) * (1.0 - vT) * (1.0 - vT), 1.0);
        }`,
    })
    this.shocks = new THREE.InstancedMesh(sg, sm, N)
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x1a1412, roughness: 0.9, flatShading: true, emissive: new THREE.Color(1.6, 0.45, 0.08), emissiveIntensity: 1 })
    this.rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), rockMat, N * 3)
    for (const im of [this.balls, this.rings, this.rocks, this.beams, this.shocks]) { im.frustumCulled = false; scene.add(im) }
    this.hideAll()
  }
  private hideAll(): void {
    const z = new THREE.Matrix4().makeScale(0, 0, 0)
    for (const im of [this.balls, this.rings, this.rocks, this.beams, this.shocks]) { for (let k = 0; k < im.count; k++) im.setMatrixAt(k, z); im.instanceMatrix.needsUpdate = true }
  }
  /** Where bomb k is at `clock` (thrown at t0): its arc from the vent to its landing, peaking ~1.6 km up. */
  ballAt(k: number, t0: number, clock: number, out: THREE.Vector3): THREE.Vector3 {
    const B = this.bombs[k], u = Math.min(1, Math.max(0, (clock - t0) / FLIGHT_S))
    const gy = groundH(B.x, B.z)
    out.set(this.vent.x + (B.x - this.vent.x) * u, 0, this.vent.z + (B.z - this.vent.z) * u)
    out.y = this.vent.y + (gy - this.vent.y) * u + 1600 * 4 * u * (1 - u)
    return out
  }
  update(T: Float64Array, clock: number, time: number): void {
    ;(this.rings.material as THREE.ShaderMaterial).uniforms.uTime.value = time
    ;(this.beams.material as THREE.ShaderMaterial).uniforms.uTime.value = time
    const zero = this.zero
    for (let k = 0; k < this.bombs.length; k++) {
      const B = this.bombs[k], t0 = T[k]
      const flying = t0 >= 0 && clock < t0 + FLIGHT_S, landed = t0 >= 0 && clock >= t0 + FLIGHT_S
      if (flying) {
        this.ballAt(k, t0, clock, this.v)
        this.balls.setMatrixAt(k, this.m.makeTranslation(this.v.x, this.v.y, this.v.z))
        const u = (clock - t0) / FLIGHT_S, R = 230 - 140 * u, gy = groundH(B.x, B.z)
        this.m.makeScale(R, 1, R).setPosition(B.x, gy + 1.5, B.z)
        this.rings.setMatrixAt(k, this.m)
        this.ringT.array[k] = Math.max(0.001, u)
        this.m.makeScale(45, 700, 45).setPosition(B.x, gy, B.z)
        this.beams.setMatrixAt(k, this.m)
        this.beamT.array[k] = Math.max(0.001, u)
      } else {
        this.balls.setMatrixAt(k, zero)
        this.rings.setMatrixAt(k, zero)
        this.ringT.array[k] = 0
        this.beams.setMatrixAt(k, zero)
        this.beamT.array[k] = 0
      }
      const age = t0 >= 0 ? (clock - t0 - FLIGHT_S) / 1.1 : -1
      if (age > 0 && age < 1) {
        const R = 60 + 1100 * Math.sqrt(age)
        this.m.makeScale(R, 1, R).setPosition(B.x, groundH(B.x, B.z) + 3, B.z)
        this.shocks.setMatrixAt(k, this.m)
        this.shockT.array[k] = age
      } else { this.shocks.setMatrixAt(k, zero); this.shockT.array[k] = 0 }
      for (let q = 0; q < 3; q++) {
        if (landed) {
          const [x, z, rr] = B.debris[q]
          this.m.makeRotationY(k * 1.7 + q).scale(this.v.set(rr, rr * 0.8, rr)).setPosition(x, groundH(x, z) + rr * 0.4, z)
          this.rocks.setMatrixAt(k * 3 + q, this.m)
        } else this.rocks.setMatrixAt(k * 3 + q, zero)
      }
    }
    // (The debris cooling: its glow fades over a minute of the race.)
    for (const im of [this.balls, this.rings, this.rocks, this.beams, this.shocks]) im.instanceMatrix.needsUpdate = true
    this.ringT.needsUpdate = true; this.beamT.needsUpdate = true; this.shockT.needsUpdate = true
  }
}

/** The eruption's column over the summit: billowing ash 9 km up, spreading as it rises, lit from below by the vent —
 *  orange at its foot, its cauliflower edges catching the dusk — with lava fountains at the vent (main.ts's glow). Its
 *  strength `k` 0 (smoking) → 1 (full eruption). */
export class EruptionColumn {
  private readonly mat: THREE.ShaderMaterial
  constructor(scene: THREE.Scene) {
    const g = new THREE.CylinderGeometry(1, 1, 1, 48, 24, true)
    g.translate(0, 0.5, 0)
    // (Widening with height: 450 m at the vent to ~4.5 km at the top, the top bulging.)
    const P = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < P.count; i++) {
      const y = P.getY(i), w = 450 + 4000 * Math.pow(y, 1.4) + 800 * Math.sin(y * Math.PI) * y
      P.setXYZ(i, P.getX(i) * w, y * 9000, P.getZ(i) * w)
    }
    g.computeVertexNormals()
    const vent = ventAt()
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uK: { value: 0 }, tNoise: { value: NOISE_TEX }, ...WORLD_FADE, ...MOUND_U },
      vertexShader: /* glsl */ `
        varying vec3 vW; varying vec3 vN; varying float vY;
        void main() { vY = position.y / 9000.0; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        ${WORLD_GLSL}
        ${FBMT_GLSL}
        uniform float uTime, uK;
        varying vec3 vW; varying vec3 vN; varying float vY;
        void main() {
          // (What can't show is dropped before the noise: the column fills much of the screen looking at the cone, and
          //  two noise reads on all of it cost ~1 ms at Retina.)
          vec3 V = normalize(cameraPosition - vW);
          float rim = abs(dot(V, normalize(vN)));
          float a0 = smoothstep(0.05, 0.4, rim) * (1.0 - smoothstep(0.75, 1.0, vY)) * smoothstep(0.0, 0.02, vY) * mix(0.35, 1.0, uK) * (vY < 0.2 + 0.8 * uK ? 1.0 : 0.0);
          if (a0 < 0.01) discard;
          // Billows rising: noise scrolled up the column, its edge torn by it.
          vec2 q = vec2(atan(vW.x - ${vent.x.toFixed(1)}, vW.z - ${vent.z.toFixed(1)}) * 3.0, vW.y * 0.0012 - uTime * 0.12);
          float b = fbmT(q * 1.6 + 3.0);
          float a = smoothstep(0.32, 0.6, b) * a0;
          if (a < 0.01) discard;
          // Ash: dark, browner low down; lit orange from the vent below, fading up; its tops the dusk's.
          vec3 ash = mix(vec3(0.07, 0.055, 0.05), vec3(0.16, 0.13, 0.13), b);
          ash += vec3(2.2, 0.6, 0.12) * exp(-vY * 7.0) * (0.5 + 0.5 * b) * uK;
          ash += SUN_COL * 0.06 * smoothstep(0.4, 1.0, vY);
          gl_FragColor = vec4(applyFog(ash, vW), a * 0.92);
        }`,
    })
    const m = new THREE.Mesh(g, this.mat)
    m.position.copy(vent)
    m.frustumCulled = false
    m.renderOrder = 1
    scene.add(m)
  }
  update(time: number, k: number): void { this.mat.uniforms.uTime.value = time; this.mat.uniforms.uK.value = k }
}
