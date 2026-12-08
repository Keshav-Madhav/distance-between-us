// EJECTA's eruption (docs/EJECTA.md): bombs thrown from the cone's summit to land ahead of the field, each marked from
// the throw by a beacon of light and a curtain round where it will land; impacts leave a crater (a dent in the ground —
// terrain.ts MOUNDS — so the physics and the drawing agree), debris thrown round it (drawn, not solid), fire and a
// column of smoke that stay. Laid out from the course and its seed; thrown on the race clock as the field comes (race.ts
// stepBombs) — the same race in a replay, a savestate and the solver.
import * as THREE from 'three'
import type { Course } from './course'
import { rng } from './forest'
import { EJ, groundH, MOUND_U, SKY, SKY_GLSL, WORLD_FADE } from './terrain'
import { FBMT_GLSL, NOISE_TEX, WORLD_GLSL } from './shaders'

export interface Bomb {
  /** Where it lands: the course index (its lap's), the layout's lateral, the world point. */
  i: number; lat: number; x: number; z: number
  /** Its lap (0, 1) and salvo. */
  lap: number; salvo: number
  /** Its debris: [x, z, radius] — thrown round the crater (drawn, not solid). */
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
    // (Lap 1's first from 13 km: from 7 km the first salvo was thrown as racing began and came down behind the field.)
    for (let d = lap === 0 ? 13000 : 1500; d < lapI * 40 - (lap === laps - 1 ? 3000 : 800); d += step * (0.8 + r() * 0.4)) {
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
        // (Six blocks 12–25 m round it: three of 5–9 m were specks at Mach 8.)
        for (let q = 0; q < 6; q++) { const a = r() * 6.283, dd = 50 + r() * 90; debris.push([x + Math.cos(a) * dd, z + Math.sin(a) * dd, 12 + r() * 13]) }
        out.push({ i: j, lat, x, z, lap, salvo, debris })
      }
      salvo++
    }
  }
  return out
}


/** The summit's vent (world): where every bomb is thrown from. */
export function ventAt(): THREE.Vector3 { return new THREE.Vector3(EJ.cx, EJ.H - EJ.craterD * 0.5, EJ.cz) }

/** Fog that only dims (additive light: mixed toward the sky's colour it added haze instead of fading). */
const DIM = `float dimFog(vec3 w) { float k = length(w - cameraPosition) * ${SKY.fogK.toFixed(7)}; return exp(-k * k); }`
const DEB = 6

/** The eruption as drawn: bombs in flight (a fireball on its arc; its trail the particles', main.ts), the beacon and the
 *  curtain where each will land, its impact (the ejecta curtain, a dust wall racing out), and what stays — debris that
 *  cools over a minute and a column of smoke over each crater. */
export class EruptionView {
  private readonly balls: THREE.InstancedMesh
  private readonly rings: THREE.InstancedMesh
  private readonly rocks: THREE.InstancedMesh
  private readonly beams: THREE.InstancedMesh
  private readonly shocks: THREE.InstancedMesh
  private readonly curtains: THREE.InstancedMesh
  private readonly plumes: THREE.InstancedMesh
  private readonly ringT: THREE.InstancedBufferAttribute
  private readonly beamT: THREE.InstancedBufferAttribute
  private readonly shockT: THREE.InstancedBufferAttribute
  private readonly curtT: THREE.InstancedBufferAttribute
  private readonly heat: THREE.InstancedBufferAttribute
  private readonly plumeT: THREE.InstancedBufferAttribute
  private readonly m = new THREE.Matrix4()
  private readonly zero = new THREE.Matrix4().makeScale(0, 0, 0)
  private readonly v = new THREE.Vector3()
  private readonly vent = ventAt()
  /** Each bomb's landed debris placed (its matrices set once, at landing: recomputed each frame they cost ~150 ground
   *  lookups a frame and every buffer's upload). */
  private readonly placed: Uint8Array
  private readonly gy: Float32Array
  private readonly uCalm = { value: 0 }
  private readonly uTime = { value: 0 }
  constructor(scene: THREE.Scene, private readonly bombs: Bomb[]) {
    const N = bombs.length
    this.placed = new Uint8Array(N)
    this.gy = new Float32Array(N).fill(NaN)
    this.balls = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(30, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.4, 0.9) }), N)
    const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }
    const vsT = /* glsl */ `
      attribute float aT;
      varying float vT; varying float vY; varying vec3 vW; varying vec3 vN; varying vec3 vC;
      void main() {
        vT = aT; vY = position.y; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz;
        vN = normalize(mat3(modelMatrix * instanceMatrix) * vec3(position.x, 0.0, position.z));
        vC = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`
    // The curtain where it will land: an upright ring of light 35 m tall closing from 320 m to the hit's own radius as
    // it comes (a flat ring on the ground was under a pixel from a craft's height — the art critic).
    const rg = new THREE.CylinderGeometry(1, 1, 1, 64, 1, true)
    rg.translate(0, 0.5, 0)
    this.ringT = new THREE.InstancedBufferAttribute(new Float32Array(N), 1)
    rg.setAttribute('aT', this.ringT)
    const rm = new THREE.ShaderMaterial({
      ...add, side: THREE.DoubleSide,
      uniforms: { uTime: this.uTime, uCalm: this.uCalm },
      vertexShader: vsT,
      fragmentShader: /* glsl */ `
        ${SKY_GLSL}
        ${DIM}
        uniform float uTime, uCalm;
        varying float vT; varying float vY; varying vec3 vW; varying vec3 vN; varying vec3 vC;
        void main() {
          if (vT <= 0.0 || vT >= 1.0) discard;
          float pulse = mix(0.8 + 0.2 * sin(uTime * (6.0 + 10.0 * vT)), 0.9, uCalm);
          float a = (1.0 - vY) * (0.35 + 0.65 * vT) * pulse * smoothstep(0.0, 0.08, vT);
          vec3 c = mix(vec3(3.4, 0.8, 0.15), vec3(3.2, 2.4, 1.6), smoothstep(0.75, 1.0, vT));
          gl_FragColor = vec4(c * a * dimFog(vW) * mix(1.0, 0.6, uCalm), 1.0);
        }`,
    })
    this.rings = new THREE.InstancedMesh(rg, rm, N)
    // The beacon over each landing: a column of light 1.5 km tall, a white-hot core in an orange glow, steady with a
    // slow beat, brighter as it comes — seen from kilometres off. (Faces toward you only, soft across its width, and
    // gone near the lens: up close the old one was a flat orange slab a quarter of the screen wide.)
    const bg = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true)
    bg.translate(0, 0.5, 0)
    this.beamT = new THREE.InstancedBufferAttribute(new Float32Array(N), 1)
    bg.setAttribute('aT', this.beamT)
    const bm = new THREE.ShaderMaterial({
      ...add, side: THREE.FrontSide,
      uniforms: { uTime: this.uTime, uCalm: this.uCalm },
      vertexShader: vsT,
      fragmentShader: /* glsl */ `
        ${SKY_GLSL}
        ${DIM}
        uniform float uTime, uCalm;
        varying float vT; varying float vY; varying vec3 vW; varying vec3 vN; varying vec3 vC;
        void main() {
          if (vT <= 0.0 || vT >= 1.0) discard;
          vec3 V = normalize(cameraPosition - vW);
          float rim = pow(abs(dot(V, normalize(vN))), 2.0);
          float pulse = mix(0.8 + 0.2 * sin(uTime * (5.0 + 8.0 * vT)), 0.95, uCalm);
          float a = (1.0 - vY) * (1.0 - vY) * (0.3 + 0.7 * vT) * pulse * rim * smoothstep(0.0, 0.08, vT);
          a *= smoothstep(120.0, 500.0, length(cameraPosition.xz - vC.xz));
          vec3 c = mix(vec3(3.2, 0.75, 0.12), vec3(3.0, 2.2, 1.4), pow(rim, 6.0));
          c += vec3(2.4, 1.6, 0.9) * pow(1.0 - vY, 14.0);
          gl_FragColor = vec4(c * a * 0.6 * dimFog(vW) * mix(1.0, 0.6, uCalm), 1.0);
        }`,
    })
    this.beams = new THREE.InstancedMesh(bg, bm, N)
    // The impact's dust wall: an upright ring of brown dust ~30 m tall racing out from 60 m to 1.1 km over a second (a
    // flat ring on the ground could not be seen from a craft's height).
    const sg = new THREE.CylinderGeometry(1, 1, 1, 64, 1, true)
    sg.translate(0, 0.5, 0)
    this.shockT = new THREE.InstancedBufferAttribute(new Float32Array(N), 1)
    sg.setAttribute('aT', this.shockT)
    const sm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: this.uTime },
      vertexShader: vsT,
      fragmentShader: /* glsl */ `
        ${SKY_GLSL}
        varying float vT; varying float vY; varying vec3 vW; varying vec3 vN; varying vec3 vC;
        void main() {
          if (vT <= 0.0 || vT >= 1.0) discard;
          float a = (1.0 - vY) * (1.0 - vY) * (1.0 - vT) * smoothstep(0.0, 0.1, vT) * 0.7;
          vec3 c = mix(vec3(0.24, 0.17, 0.13), vec3(0.9, 0.35, 0.1), (1.0 - vY) * (1.0 - vT) * 0.6);
          gl_FragColor = vec4(applyFog(c, vW), a);
        }`,
    })
    this.shocks = new THREE.InstancedMesh(sg, sm, N)
    // The ejecta curtain: an inverted cone of dark rock and ash thrown up and out from the crater over ~1.2 s, its inner
    // lip glowing — the strike's shape, where a disc of glow read as a second sunset.
    const cg = new THREE.CylinderGeometry(1, 0.12, 1, 40, 4, true)
    cg.translate(0, 0.5, 0)
    this.curtT = new THREE.InstancedBufferAttribute(new Float32Array(N), 1)
    cg.setAttribute('aT', this.curtT)
    const cm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: this.uTime, tNoise: { value: NOISE_TEX } },
      vertexShader: vsT,
      fragmentShader: /* glsl */ `
        ${SKY_GLSL}
        ${FBMT_GLSL}
        varying float vT; varying float vY; varying vec3 vW; varying vec3 vN; varying vec3 vC;
        void main() {
          if (vT <= 0.0 || vT >= 1.0) discard;
          float b = fbmT(vec2(atan(vW.z - vC.z, vW.x - vC.x) * 3.0, vY * 2.0 - vT * 1.5) + 4.0);
          float a = smoothstep(0.3, 0.6, b) * (1.0 - smoothstep(0.5, 1.0, vT)) * (1.0 - smoothstep(0.6, 1.0, vY)) * 0.9;
          if (a < 0.01) discard;
          vec3 c = mix(vec3(0.12, 0.08, 0.06), vec3(0.26, 0.18, 0.13), b);
          c += vec3(3.0, 0.9, 0.2) * smoothstep(0.35, 0.0, vY) * (1.0 - vT);
          gl_FragColor = vec4(applyFog(c, vW), a);
        }`,
    })
    this.curtains = new THREE.InstancedMesh(cg, cm, N)
    // The debris: six blocks round each crater, glowing in their cracks as they land and cooling over a minute.
    this.heat = new THREE.InstancedBufferAttribute(new Float32Array(N * DEB), 1)
    const dg = new THREE.DodecahedronGeometry(1, 0)
    dg.setAttribute('aHeat', this.heat)
    const dm = new THREE.ShaderMaterial({
      uniforms: { uTime: this.uTime, ...MOUND_U },
      vertexShader: /* glsl */ `
        attribute float aHeat;
        varying float vH; varying vec3 vW; varying vec3 vN; varying vec3 vL;
        void main() { vH = aHeat; vL = position; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        ${SKY_GLSL}
        varying float vH; varying vec3 vW; varying vec3 vN; varying vec3 vL;
        void main() {
          vec3 n = normalize(vN);
          vec3 c = vec3(0.09, 0.075, 0.07) * (SUN_COL * max(dot(n, SUN_DIR), 0.0) + skyColor(n) * 0.5 + 0.08);
          // Cracks: thin seams in the block, glowing by its heat.
          float s = abs(sin(vL.x * 7.1 + vL.y * 5.3) * sin(vL.z * 6.7 - vL.y * 4.1));
          c += vec3(3.2, 0.9, 0.18) * smoothstep(0.12, 0.0, s) * vH + vec3(0.6, 0.15, 0.03) * vH * 0.3;
          gl_FragColor = vec4(applyFog(c, vW), 1.0);
        }`,
    })
    this.rocks = new THREE.InstancedMesh(dg, dm, N * DEB)
    // The smoke over each crater: a column from where it struck, rising and spreading downwind as the race goes on — the
    // course you raced changed in lap 2 (the scorch alone could not be seen at a grazing angle).
    const pg = new THREE.CylinderGeometry(1, 1, 1, 14, 10, true)
    pg.translate(0, 0.5, 0)
    this.plumeT = new THREE.InstancedBufferAttribute(new Float32Array(N), 1)
    pg.setAttribute('aT', this.plumeT)
    const pm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: this.uTime, ...MOUND_U },
      vertexShader: /* glsl */ `
        attribute float aT;
        uniform float uTime;
        varying vec3 vW; varying float vY; varying vec3 vN; varying float vT; varying float vS; varying vec3 vO;
        void main() {
          vec3 o = instanceMatrix[3].xyz;
          vO = o;
          vS = fract(sin(dot(o.xz, vec2(12.9898, 78.233))) * 43758.5453);
          vT = aT; vY = position.y;
          float grow = smoothstep(0.0, 6.0, aT), H = 650.0 * grow + 50.0;
          float wob = 1.0 + 0.2 * sin(vY * 8.0 - uTime * 1.3 + vS * 6.3 + atan(position.z, position.x) * 2.0);
          float rr = (40.0 + 230.0 * pow(vY, 0.9)) * wob;
          vec3 w = o + vec3(position.x * rr, vY * H, position.z * rr) + vec3(0.6, 0.0, 0.3) * H * vY * vY * 0.6;
          vW = w; vN = normalize(vec3(position.x, 0.0, position.z));
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        ${SKY_GLSL}
        uniform float uTime;
        varying vec3 vW; varying float vY; varying vec3 vN; varying float vT; varying float vS; varying vec3 vO;
        void main() {
          if (vT <= 0.0) discard;
          vec3 V = normalize(cameraPosition - vW);
          float a = smoothstep(0.05, 0.55, abs(dot(V, vN))) * (1.0 - smoothstep(0.4, 1.0, vY)) * smoothstep(0.0, 0.05, vY);
          a *= (0.6 + 0.4 * sin(vY * 15.0 - uTime * 1.8 + vS * 9.0)) * 0.75;
          // (Gone as you pass close: flown by at a few hundred metres it was a grey sheet across the screen.)
          a *= smoothstep(150.0, 650.0, length(cameraPosition.xz - vO.xz));
          // Ash grey-brown, lit orange from the fire at its foot.
          vec3 c = vec3(0.13, 0.11, 0.1) + vec3(1.6, 0.45, 0.08) * exp(-vY * 9.0) * exp(-vT / 60.0);
          gl_FragColor = vec4(applyFog(c, vW), a);
        }`,
    })
    this.plumes = new THREE.InstancedMesh(pg, pm, N)
    for (const im of [this.balls, this.rings, this.rocks, this.beams, this.shocks, this.curtains, this.plumes]) { im.frustumCulled = false; scene.add(im) }
    this.plumes.renderOrder = 2
    this.hideAll()
  }
  private hideAll(): void {
    const z = this.zero
    for (const im of [this.balls, this.rings, this.rocks, this.beams, this.shocks, this.curtains, this.plumes]) { for (let k = 0; k < im.count; k++) im.setMatrixAt(k, z); im.instanceMatrix.needsUpdate = true }
    this.placed.fill(0)
  }
  /** Where bomb k is at `clock` (thrown at t0): its arc from the vent to its landing, peaking ~1.6 km up. */
  ballAt(k: number, t0: number, clock: number, out: THREE.Vector3): THREE.Vector3 {
    const B = this.bombs[k], u = Math.min(1, Math.max(0, (clock - t0) / FLIGHT_S))
    if (Number.isNaN(this.gy[k])) this.gy[k] = groundH(B.x, B.z)
    const gy = this.gy[k]
    out.set(this.vent.x + (B.x - this.vent.x) * u, 0, this.vent.z + (B.z - this.vent.z) * u)
    out.y = this.vent.y + (gy - this.vent.y) * u + 1600 * 4 * u * (1 - u)
    return out
  }
  update(T: Float64Array, clock: number, time: number, calm = false): void {
    this.uTime.value = time
    this.uCalm.value = calm ? 1 : 0
    const zero = this.zero
    for (let k = 0; k < this.bombs.length; k++) {
      const B = this.bombs[k], t0 = T[k]
      const flying = t0 >= 0 && clock < t0 + FLIGHT_S, landed = t0 >= 0 && clock >= t0 + FLIGHT_S
      if (Number.isNaN(this.gy[k])) this.gy[k] = groundH(B.x, B.z)
      const gy = this.gy[k]
      if (flying) {
        this.ballAt(k, t0, clock, this.v)
        this.balls.setMatrixAt(k, this.m.makeTranslation(this.v.x, this.v.y, this.v.z))
        const u = (clock - t0) / FLIGHT_S, R = 320 - (320 - 1.1 * HIT_R) * u
        this.m.makeScale(R, 35, R).setPosition(B.x, gy - 2, B.z)
        this.rings.setMatrixAt(k, this.m)
        this.ringT.array[k] = Math.max(0.001, u)
        this.m.makeScale(60, 1500, 60).setPosition(B.x, gy, B.z)
        this.beams.setMatrixAt(k, this.m)
        this.beamT.array[k] = Math.max(0.001, u)
      } else {
        this.balls.setMatrixAt(k, zero)
        this.rings.setMatrixAt(k, zero)
        this.ringT.array[k] = 0
        this.beams.setMatrixAt(k, zero)
        this.beamT.array[k] = 0
      }
      const age = landed ? clock - t0 - FLIGHT_S : -1
      // The dust wall (1.1 s) and the ejecta curtain (1.2 s).
      const sA = age / 1.1
      if (sA > 0 && sA < 1) { const R = 60 + 1040 * Math.sqrt(sA); this.shocks.setMatrixAt(k, this.m.makeScale(R, 32, R).setPosition(B.x, gy - 2, B.z)); this.shockT.array[k] = sA }
      else { this.shocks.setMatrixAt(k, zero); this.shockT.array[k] = 0 }
      const cA = age / 1.2
      if (cA > 0 && cA < 1) { const e = Math.sqrt(cA), R = 60 + 640 * e; this.curtains.setMatrixAt(k, this.m.makeScale(R, 30 + 320 * e, R).setPosition(B.x, gy - 4, B.z)); this.curtT.array[k] = cA }
      else { this.curtains.setMatrixAt(k, zero); this.curtT.array[k] = 0 }
      // What stays: its smoke and its debris (placed once), cooling.
      if (landed) {
        this.plumes.setMatrixAt(k, this.m.makeTranslation(B.x, gy - 3, B.z))
        this.plumeT.array[k] = age
        if (!this.placed[k]) {
          this.placed[k] = 1
          for (let q = 0; q < DEB; q++) {
            const [x, z, rr] = B.debris[q]
            this.m.makeRotationY(k * 1.7 + q).scale(this.v.set(rr, rr * 0.75, rr)).setPosition(x, groundH(x, z) + rr * 0.3, z)
            this.rocks.setMatrixAt(k * DEB + q, this.m)
          }
          this.rocks.instanceMatrix.needsUpdate = true
        }
        for (let q = 0; q < DEB; q++) this.heat.array[k * DEB + q] = Math.exp(-age / 60)
      } else {
        this.plumes.setMatrixAt(k, zero)
        this.plumeT.array[k] = 0
        if (this.placed[k]) { this.placed[k] = 0; for (let q = 0; q < DEB; q++) this.rocks.setMatrixAt(k * DEB + q, zero); this.rocks.instanceMatrix.needsUpdate = true }
        for (let q = 0; q < DEB; q++) this.heat.array[k * DEB + q] = 0
      }
    }
    for (const im of [this.balls, this.rings, this.beams, this.shocks, this.curtains, this.plumes]) im.instanceMatrix.needsUpdate = true
    this.ringT.needsUpdate = true; this.beamT.needsUpdate = true; this.shockT.needsUpdate = true; this.curtT.needsUpdate = true; this.heat.needsUpdate = true; this.plumeT.needsUpdate = true
  }
}

/** The eruption's column over the summit: a near-vertical trunk of billowing ash ~600 m wide for its first 3 km,
 *  spreading above into the umbrella at 8–10 km (EruptionUmbrella), lit orange from the vent below, its top darker than
 *  the sky with the low sun on one side. Opaque at its core: the noise eats only its edges (the old one, see-through
 *  and V-shaped, read as a wine glass — the art critic). Its strength `k` 0 (smoking) → 1 (full eruption) raises it. */
export class EruptionColumn {
  private readonly mat: THREE.ShaderMaterial
  constructor(scene: THREE.Scene) {
    const g = new THREE.CylinderGeometry(1, 1, 1, 48, 30, true)
    g.translate(0, 0.5, 0)
    const vent = ventAt()
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.FrontSide,
      uniforms: { uTime: { value: 0 }, uK: { value: 0 }, tNoise: { value: NOISE_TEX }, ...WORLD_FADE, ...MOUND_U },
      vertexShader: /* glsl */ `
        uniform float uTime, uK;
        varying vec3 vW; varying vec3 vN; varying float vY;
        float h1(float x) { return fract(sin(x * 91.7) * 43758.5453); }
        void main() {
          float y = position.y;
          // The trunk then the spread: 550 m + 900 m a unit of height to y 0.35, then out to ~2.6 km.
          float w = 550.0 + 900.0 * min(y, 0.35) + 2100.0 * smoothstep(0.35, 1.0, y) * smoothstep(0.35, 1.0, y);
          // Billows: pushed out along the normal by up to a quarter of its width, rising with time.
          float a = atan(position.z, position.x);
          float bil = 0.13 * sin(a * 3.0 + y * 11.0 - uTime * 0.5) + 0.08 * sin(a * 7.0 - y * 23.0 - uTime * 0.9) + 0.05 * sin(a * 13.0 + y * 37.0 - uTime * 1.4);
          w *= 1.0 + bil;
          float H = 9000.0 * (0.25 + 0.75 * uK);
          vec4 wp = modelMatrix * vec4(position.x * w, y * H, position.z * w, 1.0);
          vW = wp.xyz; vY = y;
          vN = normalize(mat3(modelMatrix) * vec3(position.x, 0.12, position.z));
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: /* glsl */ `
        ${WORLD_GLSL}
        ${FBMT_GLSL}
        uniform float uTime, uK;
        varying vec3 vW; varying vec3 vN; varying float vY;
        void main() {
          vec3 V = normalize(cameraPosition - vW);
          vec3 n = normalize(vN);
          float rim = abs(dot(V, n));
          // Opaque at its core; the noise tears only its silhouette; a soft noisy dome at its top.
          vec2 q = vec2(atan(vW.x - ${vent.x.toFixed(1)}, vW.z - ${vent.z.toFixed(1)}) * 3.0, vW.y * 0.0011 - uTime * 0.1);
          float b = fbmT(q * 1.6 + 3.0);
          float edge = 1.0 - smoothstep(0.15, 0.6, rim), cut = 0.55 * edge;
          float a = smoothstep(cut, cut + 0.15, b) * smoothstep(0.0, 0.02, vY);
          a *= 1.0 - smoothstep(0.88, 1.0, vY + 0.08 * (b - 0.5));
          if (a < 0.01) discard;
          // Ash: dark, lit orange from the vent below; the low sun on its sunward side only; its upper parts darker than
          // the sky.
          vec3 ash = mix(vec3(0.06, 0.05, 0.045), vec3(0.14, 0.115, 0.11), b);
          ash += vec3(2.4, 0.65, 0.12) * exp(-vY * 6.0) * (0.5 + 0.5 * b) * uK;
          ash += SUN_COL * 0.12 * max(dot(n, SUN_DIR), 0.0) * smoothstep(0.3, 0.9, vY);
          gl_FragColor = vec4(applyFog(ash, vW), a * 0.96);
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

/** The umbrella: the eruption's cloud spreading flat at 8–10 km over the whole course as the race goes on — 3 km across
 *  at first, ~25 km by lap 2, its edge torn, its underside lit orange over the vent. Over the field it is the sky. */
export class EruptionUmbrella {
  private readonly mat: THREE.ShaderMaterial
  constructor(scene: THREE.Scene) {
    const g = new THREE.CircleGeometry(1, 96, 0, Math.PI * 2)
    g.rotateX(Math.PI / 2)
    const vent = ventAt()
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uR: { value: 3000 }, tNoise: { value: NOISE_TEX }, ...WORLD_FADE, ...MOUND_U },
      vertexShader: /* glsl */ `
        uniform float uR;
        varying vec3 vW; varying float vR;
        void main() {
          vR = length(position.xz);
          vec4 wp = modelMatrix * vec4(position.x * uR * 1.25, -700.0 * (1.0 - vR * vR), position.z * uR * 1.25, 1.0);
          vW = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: /* glsl */ `
        ${WORLD_GLSL}
        ${FBMT_GLSL}
        uniform float uTime, uR;
        varying vec3 vW; varying float vR;
        void main() {
          vec2 p = vW.xz - vec2(${vent.x.toFixed(1)}, ${vent.z.toFixed(1)});
          float b = fbmT(p * 0.00012 + vec2(uTime * 0.004, 0.0) + 2.0) * 0.6 + fbmT(p * 0.0005 + 5.0) * 0.4;
          float r = length(p) / uR;
          float a = 1.0 - smoothstep(0.65 + 0.3 * b, 1.0, r);
          if (a < 0.01) discard;
          vec3 c = mix(vec3(0.05, 0.04, 0.04), vec3(0.13, 0.1, 0.095), b);
          // Lit from below over the vent: the fountains and the lava in its underside.
          float below = step(vW.y, cameraPosition.y) < 0.5 ? 1.0 : 0.0;
          c += vec3(1.6, 0.42, 0.08) * exp(-length(p) / 2500.0) * below;
          gl_FragColor = vec4(applyFog(c, vW), a * 0.95);
        }`,
    })
    const m = new THREE.Mesh(g, this.mat)
    m.position.set(vent.x, vent.y + 8500, vent.z)
    m.frustumCulled = false
    m.renderOrder = 0
    scene.add(m)
  }
  /** `clock`: the race clock — it spreads 3 → 25 km over ~45 s. */
  update(time: number, clock: number): void { this.mat.uniforms.uTime.value = time; this.mat.uniforms.uR.value = 3000 + 22000 * THREE.MathUtils.smoothstep(clock, 4, 50) }
}
