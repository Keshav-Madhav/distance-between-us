// A wreck at Mach 5 or 10 is an event, not a puff: on top of the usual blast (main.ts wireRacer), a fast one leaves
//   - a column of smoke that climbs hundreds of metres and hangs there (a mushroom cap on the biggest), seen for km,
//   - a wall of dust thrown out round the impact by its blast,
//   - a pale shock bubble that swells in a blink and is gone,
//   - fire at its foot for the first seconds.
// `H` (0–1) is how big: impact Mach 2.5 → 0, Mach 10 → 1 (see hugeOf). The user, 2026-12-14: "make wreks much much
// more, a mach 5 or mach 10 wrek would be HUGE".
// Cheap by design: all of it is particles from the pools already there (src/particles.ts) and three pooled spheres.
import * as THREE from 'three'
import { type Fx, resetE } from './particles'
import { groundH } from './terrain'
import { MACH } from './config'

/** How big a wreck is (0–1) from its impact speed (m/s): Mach 2.5 and under → 0, Mach 10 → 1. */
export function hugeOf(speed: number): number {
  return THREE.MathUtils.clamp((speed / MACH - 2.5) / 7.5, 0, 1)
}

interface Column { x: number; y: number; z: number; t: number; H: number; acc: number; cap: number; fire: number }
interface DustRing { x: number; z: number; t: number; H: number; acc: number; R: number }
interface Dome { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; on: boolean; t: number; R: number; life: number }

const DOME_VS = /* glsl */ `
  varying vec3 vN; varying vec3 vV;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix) * normal);
    vV = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`
const DOME_FS = /* glsl */ `
  uniform float uA;
  varying vec3 vN; varying vec3 vV;
  void main() {
    // A bright rim and a faint face: a thin shell of condensed air seen edge-on.
    float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
    float a = (0.08 + 0.92 * pow(f, 3.0)) * uA;
    gl_FragColor = vec4(vec3(1.6, 1.65, 1.75) * a, a);
  }`

export class BigWrecks {
  readonly group = new THREE.Group()
  private cols: Column[] = []
  private rings: DustRing[] = []
  private domes: Dome[] = []
  /** The wind the columns lean on (m/s). */
  wind = new THREE.Vector2(9, 4)

  constructor(private fx: Fx, private dust: [number, number, number]) {
    const geo = new THREE.SphereGeometry(1, 40, 20)
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.ShaderMaterial({ vertexShader: DOME_VS, fragmentShader: DOME_FS, uniforms: { uA: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
      const mesh = new THREE.Mesh(geo, mat)
      mesh.visible = false; mesh.frustumCulled = false
      this.group.add(mesh)
      this.domes.push({ mesh, mat, on: false, t: 0, R: 0, life: 0 })
    }
  }

  /** A wreck of size `H` at (x, y, z). */
  add(x: number, y: number, z: number, H: number): void {
    if (H <= 0.02) return
    const g = groundH(x, z), low = y - g < 150
    // (High in the air — shot down, into a mountainside — no column from the ground under it, no dust wall: the
    //  fireball, its smoke and the shock bubble only.)
    if (low) {
      if (this.cols.length >= 4) this.cols.shift()
      this.cols.push({ x, y: Math.max(g, Math.min(y, g + 40)), z, t: 0, H, acc: 0, cap: 0, fire: 0 })
      if (this.rings.length >= 4) this.rings.shift()
      this.rings.push({ x, z, t: 0, H, acc: 0, R: 220 + 700 * H })
    }
    const d = this.domes.find((m) => !m.on) ?? this.domes[0]
    d.on = true; d.t = 0; d.R = 90 + 520 * H; d.life = 0.45 + 0.35 * H
    d.mesh.position.set(x, y, z); d.mesh.visible = true
    // The flash: one glow, gone in a blink (slow motion stretches it — kept short and short of white).
    const R = Math.random
    {
      const e = resetE()
      e.x = x; e.y = y + 10; e.z = z
      e.life = 0.16; e.size0 = 60 + 60 * H; e.size1 = 200 + 220 * H
      e.r = 8; e.g = 5.5; e.b = 3.2; e.a = 1; e.drag = 1
      this.fx.glow.emit(e, true)
    }
    // The fireball, and two more as the fuel goes (a moment apart, higher each time).
    this.fireball(x, y, z, H, 1)
    this.later.push({ t: 0.22, x: x + (R() - 0.5) * 40 * H, y: y + 30 + 60 * H, z: z + (R() - 0.5) * 40 * H, H, k: 0.7 })
    this.later.push({ t: 0.55, x: x + (R() - 0.5) * 60 * H, y: y + 60 + 140 * H, z: z + (R() - 0.5) * 60 * H, H, k: 0.55 })
    // The column already standing: a stalk of smoke the length of its first climb, rising faster the higher it is.
    const tall = 120 + 380 * H, nC = low ? Math.round((30 + 70 * H) * this.fx.smoke.density) : 0
    for (let i = 0; i < nC; i++) {
      const e = resetE(), u = R(), a = R() * 6.283, r = R() * (6 + 22 * H) * (0.5 + u)
      e.x = x + Math.cos(a) * r; e.y = y + 10 + u * tall; e.z = z + Math.sin(a) * r
      e.vx = this.wind.x * 0.3; e.vz = this.wind.y * 0.3; e.vy = (60 + 200 * H) * (0.4 + u)
      e.life = 10 + R() * 8 + 6 * H
      e.size0 = (18 + 30 * H) * (0.6 + u); e.size1 = (60 + 150 * H) * (0.7 + u * 0.6)
      const k = 0.045 + R() * 0.045
      e.r = k * 1.15; e.g = k; e.b = k * 0.92; e.a = 0.85
      e.r1 = 2.6; e.g1 = 2.5; e.b1 = 2.45
      e.drag = 0.8; e.grav = -2
      this.fx.smoke.emit(e)
    }
  }

  /** A fireball: deep orange, rolling up and out, black smoke billowing through it — not one white blob. `k` its share. */
  private fireball(x: number, y: number, z: number, H: number, k: number): void {
    const R = Math.random
    // (Fire as lit puffs, alpha-blended, each turning from orange to dark smoke as it goes: added glow particles this big
    //  overlapped dozens deep and burnt out to white. A few dim added ones at its heart for the heat.)
    const nF = Math.round((40 + 120 * H) * k * this.fx.smoke.density)
    for (let i = 0; i < nF; i++) {
      const e = resetE(), a = R() * 6.283, b = R() * 0.9 + 0.1, sp = (60 + 230 * H) * k * (0.4 + R() * 0.8), c = Math.sqrt(1 - b * b)
      e.x = x; e.y = y + 6; e.z = z
      e.vx = Math.cos(a) * c * sp; e.vz = Math.sin(a) * c * sp; e.vy = b * sp + 30 + 70 * H
      e.life = 1.1 + R() * 1.3 + 1.0 * H
      e.size0 = (24 + 50 * H) * k; e.size1 = (80 + 260 * H) * k * (0.6 + R() * 0.7)
      const hot = R()
      e.r = 2.2 + hot * 1.8; e.g = 0.62 + hot * 0.7; e.b = 0.12 + hot * 0.12; e.a = 0.95
      e.r1 = 0.035; e.g1 = 0.05; e.b1 = 0.12
      e.drag = 1.5; e.grav = -20
      this.fx.smoke.emit(e)
    }
    const nH = Math.round((8 + 18 * H) * k * this.fx.glow.density)
    for (let i = 0; i < nH; i++) {
      const e = resetE(), a = R() * 6.283, sp = (30 + 90 * H) * k * R()
      e.x = x; e.y = y + 10; e.z = z
      e.vx = Math.cos(a) * sp; e.vz = Math.sin(a) * sp; e.vy = 30 + 60 * H
      e.life = 0.8 + R() * 0.8
      e.size0 = (30 + 60 * H) * k; e.size1 = (90 + 180 * H) * k
      e.r = 1.4; e.g = 0.45; e.b = 0.1; e.a = 1; e.r1 = 0.3; e.g1 = 0.15; e.b1 = 0.1
      e.drag = 1.2; e.grav = -18
      this.fx.glow.emit(e)
    }
    const nB = Math.round((50 + 130 * H) * k * this.fx.smoke.density)
    for (let i = 0; i < nB; i++) {
      const e = resetE(), a = R() * 6.283, b = R() * 0.8 + 0.2, sp = (50 + 190 * H) * k * (0.4 + R() * 0.8), c = Math.sqrt(1 - b * b)
      e.x = x; e.y = y + 6; e.z = z
      e.vx = Math.cos(a) * c * sp; e.vz = Math.sin(a) * c * sp; e.vy = b * sp + 30 + 60 * H
      e.life = 6 + R() * 6 + 5 * H
      e.size0 = (30 + 60 * H) * k; e.size1 = (120 + 320 * H) * k * (0.6 + R() * 0.7)
      const g = 0.035 + R() * 0.04
      e.r = g * 1.2; e.g = g; e.b = g * 0.9; e.a = 0.9
      e.r1 = 2.2; e.g1 = 2.1; e.b1 = 2.0
      e.drag = 1.0; e.grav = -6
      this.fx.smoke.emit(e)
    }
  }
  private later: { t: number; x: number; y: number; z: number; H: number; k: number }[] = []

  update(dt: number): void {
    const R = Math.random, sd = this.fx.smoke.density
    for (let i = this.later.length - 1; i >= 0; i--) { const l = this.later[i]; if ((l.t -= dt) <= 0) { this.later.splice(i, 1); this.fireball(l.x, l.y, l.z, l.H, l.k) } }
    for (let i = this.cols.length - 1; i >= 0; i--) {
      const c = this.cols[i]
      c.t += dt
      const T = 3 + 3 * c.H
      if (c.t > T) { this.cols.splice(i, 1); continue }
      // The column: dark smoke pushed up hard from the impact, slowing as it climbs, lit paler as it spreads.
      c.acc += dt * (34 + 90 * c.H) * sd * Math.max(0.15, 1 - c.t / 1.6)
      while (c.acc >= 1) {
        c.acc--
        const e = resetE(), a = R() * 6.283, r = R() * (8 + 30 * c.H)
        e.x = c.x + Math.cos(a) * r; e.y = c.y + R() * 10; e.z = c.z + Math.sin(a) * r
        e.vx = Math.cos(a) * 6 + this.wind.x * 0.3; e.vz = Math.sin(a) * 6 + this.wind.y * 0.3
        e.vy = (110 + 260 * c.H) * (0.6 + R() * 0.6) * (1 - 0.5 * Math.min(1, c.t / T))
        e.life = 9 + R() * 7 + 8 * c.H
        e.size0 = 14 + 26 * c.H; e.size1 = (60 + 170 * c.H) * (0.8 + R() * 0.5)
        const k = 0.05 + R() * 0.05
        e.r = k * 1.15; e.g = k; e.b = k * 0.92; e.a = 0.82
        e.r1 = 2.6; e.g1 = 2.5; e.b1 = 2.45
        e.drag = 0.7; e.grav = -2
        this.fx.smoke.emit(e)
      }
      // The cap: the biggest roll out sideways at the top of their column from ~2 s.
      if (c.H > 0.45 && c.t > 0.8 && c.t < 3.5) {
        c.cap += dt * 40 * c.H * sd
        const top = c.y + (160 + 380 * c.H) * Math.min(1, (c.t - 0.4) / 1.6)
        while (c.cap >= 1) {
          c.cap--
          const e = resetE(), a = R() * 6.283, sp = 25 + R() * (40 + 50 * c.H)
          e.x = c.x + Math.cos(a) * 20; e.y = top + (R() - 0.5) * 40; e.z = c.z + Math.sin(a) * 20
          e.vx = Math.cos(a) * sp + this.wind.x * 0.5; e.vz = Math.sin(a) * sp + this.wind.y * 0.5; e.vy = 6 + R() * 10
          e.life = 12 + R() * 8
          e.size0 = 40 + 50 * c.H; e.size1 = (140 + 200 * c.H) * (0.8 + R() * 0.5)
          const k = 0.07 + R() * 0.05
          e.r = k * 1.12; e.g = k; e.b = k * 0.94; e.a = 0.8
          e.r1 = 2.8; e.g1 = 2.7; e.b1 = 2.6
          e.drag = 1.1; e.grav = -0.5
          this.fx.smoke.emit(e)
        }
      }
      // Fire at its foot, for the first second and a half.
      if (c.t < 1.5) {
        c.fire += dt * (25 + 35 * c.H) * sd
        while (c.fire >= 1) {
          c.fire--
          const e = resetE(), a = R() * 6.283, r = R() * (10 + 40 * c.H)
          e.x = c.x + Math.cos(a) * r; e.y = c.y + R() * 8; e.z = c.z + Math.sin(a) * r
          e.vx = Math.cos(a) * 12; e.vz = Math.sin(a) * 12; e.vy = 30 + R() * (60 + 80 * c.H)
          e.life = 0.6 + R() * 0.8
          e.size0 = 10 + 20 * c.H; e.size1 = (40 + 90 * c.H) * (0.7 + R() * 0.6)
          e.r = 2.4; e.g = 0.75; e.b = 0.16; e.a = 0.92; e.r1 = 0.04; e.g1 = 0.05; e.b1 = 0.12
          e.drag = 1.4; e.grav = -12
          this.fx.smoke.emit(e)
        }
      }
    }
    // The dust wall: thrown out along a ring that races outward (fast, then slowing), at the ground.
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const q = this.rings[i]
      q.t += dt
      if (q.t > 1.6) { this.rings.splice(i, 1); continue }
      const rad = q.R * (1 - Math.exp(-q.t * 2.4))
      q.acc += dt * (60 + 220 * q.H) * sd
      while (q.acc >= 1) {
        q.acc--
        const a = R() * 6.283, x = q.x + Math.cos(a) * rad, z = q.z + Math.sin(a) * rad, gy = groundH(x, z)
        const e = resetE(), out = 60 + 120 * q.H * (1 - q.t / 1.6)
        e.x = x; e.y = gy + R() * 4; e.z = z
        e.vx = Math.cos(a) * out; e.vz = Math.sin(a) * out; e.vy = 14 + R() * (24 + 40 * q.H)
        e.life = 2.6 + R() * 2.6
        e.size0 = 16 + 20 * q.H; e.size1 = (50 + 90 * q.H) * (0.8 + R() * 0.5)
        e.r = this.dust[0]; e.g = this.dust[1]; e.b = this.dust[2]; e.a = 0.6
        e.r1 = 1.1; e.g1 = 1.12; e.b1 = 1.15
        e.drag = 1.8; e.grav = 5
        this.fx.smoke.emit(e)
      }
    }
    for (const d of this.domes) {
      if (!d.on) continue
      d.t += dt
      if (d.t > d.life) { d.on = false; d.mesh.visible = false; continue }
      const u = d.t / d.life
      d.mesh.scale.setScalar(Math.max(1, d.R * (1 - Math.exp(-u * 4.5))))
      d.mat.uniforms.uA.value = (1 - u) * (1 - u) * 0.55
    }
  }

  /** Drawn for real, unseen (alpha 0, added), for a couple of frames while the title idles: SwiftShader builds a program's
   *  pipeline at its first real draw — left to the first big wreck, that was 2.4 s more of a stall at the impact. */
  warmFrames = 0
  warm(cam: THREE.Camera): void {
    const d = this.domes[0]
    if (this.warmFrames <= 0 || d.on) return
    if (--this.warmFrames === 0) { d.mesh.visible = false; return }
    cam.getWorldDirection(d.mesh.position).multiplyScalar(300).add(cam.position)
    d.mesh.scale.setScalar(60); d.mat.uniforms.uA.value = 0; d.mesh.visible = true
  }

  /** FREE ROAM's world shift. */
  shift(dx: number, dz: number): void {
    for (const c of this.cols) { c.x += dx; c.z += dz }
    for (const l of this.later) { l.x += dx; l.z += dz }
    for (const q of this.rings) { q.x += dx; q.z += dz }
    for (const d of this.domes) { d.mesh.position.x += dx; d.mesh.position.z += dz }
  }
  clear(): void {
    this.cols.length = 0; this.rings.length = 0; this.later.length = 0
    for (const d of this.domes) { d.on = false; d.mesh.visible = false }
  }
}
