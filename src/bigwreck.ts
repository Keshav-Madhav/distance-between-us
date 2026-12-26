// A wreck at Mach 5 or 10 is an event, not a puff: on top of the usual blast (main.ts wireRacer), a fast one leaves
//   - a column of smoke that climbs hundreds of metres and hangs there (a mushroom cap on the biggest), seen for km,
//   - a wall of dust thrown out round the impact by its blast,
//   - a pale shock bubble that swells in a blink and is gone,
//   - fire at its foot for the first seconds, a chain of blasts down the way it was going, burning streamers flung out,
//     a sheet of fire thrown across the ground.
// `H` (0–1) is how big: impact Mach 2.5 → 0, Mach 10 → 1 (see hugeOf). The user, 2026-12-14: "make wreks much much
// more, a mach 5 or mach 10 wrek would be HUGE".
// Cheap by design: all of it is particles from the pools already there (src/particles.ts) and three pooled spheres.
import * as THREE from 'three'
import { type Fx, resetE } from './particles'
import { groundH } from './terrain'
import { MACH } from './config'
import { Puffs } from './puffs'

/** How big a wreck is (0–1) from its impact speed (m/s): Mach 2.5 and under → 0, Mach 10 → 1. */
export function hugeOf(speed: number): number {
  return THREE.MathUtils.clamp((speed / MACH - 2.5) / 7.5, 0, 1)
}

interface Column { x: number; y: number; z: number; t: number; H: number; acc: number; cap: number; fire: number }
interface DustRing { x: number; z: number; t: number; H: number; acc: number; R: number; fire?: number }
interface Dome { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; on: boolean; t: number; R: number; life: number }
/** A burning streamer: a chunk flung out on its arc, trailing fire that turns to smoke. */
interface Streamer { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; H: number; acc: number; vac: boolean }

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
    // A soft rim and a faint face: a thin shell of condensed air seen edge-on. (Its rim was hard and glassy — "a glass
    // paperweight", the art critic: softer, dimmer.)
    float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
    float a = (0.04 + 0.3 * pow(f, 2.0) * (1.0 - smoothstep(0.9, 1.0, f))) * uA;
    gl_FragColor = vec4(vec3(1.6, 1.65, 1.75) * a, a);
  }`

export class BigWrecks {
  readonly group = new THREE.Group()
  private cols: Column[] = []
  private rings: DustRing[] = []
  private domes: Dome[] = []
  /** The wind the columns lean on (m/s). */
  wind = new THREE.Vector2(9, 4)

  /** `dustK`: how much dust wall (YAKOU's paved streets: none — even a third filled the street like fog). `domeK`: the
   *  shock bubble's size (YAKOU: a third — from a street between the towers a full one spanned the whole view). */
  /** The column's smoke: lit 3D puffs (src/puffs.ts) billowing and widening as they climb — particles went up as a
   *  string of same-size beads (the critics, three rounds). */
  private smokeP = new Puffs(420)
  /** LOW: half the column's puffs, bigger (SwiftShader LOW: the full column cost 12% of a frame 3.5 s in). */
  lite = false
  private smoke: { x: number; y: number; z: number; vx: number; vy: number; vz: number; s0: number; s1: number; age: number; life: number; seed: number; cap: boolean; H: number }[] = []
  constructor(private fx: Fx, private dust: [number, number, number], private dustK = 1, private domeK = 1) {
    this.group.add(this.smokeP.mesh)
    // (Crisper billows, a harder turn from shade to light: soft, it was a smooth grey funnel.)
    // (Shaded mostly as one heap (0.7): each puff lit as its own ball, the column read as stacked rings — "an egg with bands",
    //  the blind critic, round 2.)
    // (Softer-edged and flatter-shaded, its shadow side a brown-grey: crisp rims on near-black read as "an opaque black balloon
    //  with a banded rim" — the art critic, the replay, 2026-12-17; backlit it was pitch black. Still sooty at the foot.)
    this.smokeP.look({ dark: new THREE.Color(0.13, 0.115, 0.1), lit: new THREE.Color(0.42, 0.385, 0.34), warm: new THREE.Color(2.6, 0.85, 0.22), fog: 0.45, soft: 0.58, contrast: 0.2, near: 1.3, flat: 0.7 })
    const geo = new THREE.SphereGeometry(1, 40, 20)
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.ShaderMaterial({ vertexShader: DOME_VS, fragmentShader: DOME_FS, uniforms: { uA: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
      const mesh = new THREE.Mesh(geo, mat)
      mesh.visible = false; mesh.frustumCulled = false
      this.group.add(mesh)
      this.domes.push({ mesh, mat, on: false, t: 0, R: 0, life: 0 })
    }
  }

  /** Seconds since the last big wreck. */
  since = 1e9
  /** How much hotter and whiter the fire's heart (0–1; CINDER 1). */
  coreK = 0
  /** A big wreck's fire and smoke still hang about (~20 s). */
  busy(): boolean { return this.since < 20 }

  /** Velocity the fire and smoke set off with (m/s) — an air burst carries its craft's way, slowing (ground: none). */
  private iv = new THREE.Vector3()
  private dragK = 1

  /** A wreck of size `H` at (x, y, z), going (dx, dz) (any length; zero: no way). `iv`: the velocity its fire carries
   *  (a craft blown apart in the air: a share of its own, so the fireball streaks on along its path as it slows). */
  add(x: number, y: number, z: number, H: number, dx = 0, dz = 0, iv?: THREE.Vector3, vac = false): void {
    if (H <= 0.02) return
    this.since = 0; this.last.set(x, y, z)
    this.iv.set(0, 0, 0); if (iv) this.iv.copy(iv)
    // (In vacuum — an ORBIT race up at 250 km — nothing slows it: the fireball goes on with the wreck at its 9 km/s. With
    //  air's drag it was left behind in a blink and seen by nobody.)
    this.dragK = vac ? 0.03 : 1
    const dl = Math.hypot(dx, dz) || 1, fx = dx / dl, fz = dz / dl
    const g = groundH(x, z), low = y - g < 150
    // (High in the air — shot down, into a mountainside — no column from the ground under it, no dust wall: the
    //  fireball, its smoke and the shock bubble only.)
    if (low) {
      if (this.cols.length >= 4) this.cols.shift()
      this.cols.push({ x, y: Math.max(g, Math.min(y, g + 40)), z, t: 0, H, acc: 0, cap: 0, fire: 0 })
      if (this.rings.length >= 4) this.rings.shift()
      this.rings.push({ x, z, t: 0, H, acc: 0, R: 220 + 700 * H })
    }
    // One shock bubble at a time: a bounce's own blast beside the crash's stood a small half-dome next to the big one.
    if (!this.domes.some((m) => m.on && m.t < m.life * 0.8)) {
      const d = this.domes.find((m) => !m.on) ?? this.domes[0]
      d.on = true; d.t = 0; d.R = (90 + 520 * H) * this.domeK; d.life = 0.35 + 0.25 * H
      d.mesh.position.set(x, y, z); d.mesh.visible = true
    }
    // The flash: one glow, gone in a blink (slow motion stretches it — kept short and short of white).
    const R = Math.random
    {
      const e = resetE()
      e.x = x; e.y = y + 10; e.z = z
      e.vx = this.iv.x; e.vy = this.iv.y; e.vz = this.iv.z
      // (Sized and dimmed by the camera's distance: from the chase camera ~50 m off, at 200–440 m and 8× white it filled
      //  the whole frame — "a featureless white bloom", the art critic; far off it's whole.)
      const cm = this.camAt, dc = cm ? Math.hypot(x - cm.x, y - cm.y, z - cm.z) : 1e9, kc = Math.min(1, dc / 320)
      e.life = 0.16; e.size0 = Math.min((60 + 60 * H) * (0.35 + 0.65 * kc), dc * 0.22); e.size1 = Math.min((200 + 220 * H) * (0.3 + 0.7 * kc), dc * 0.55)
      const kb = 0.3 + 0.7 * kc
      e.r = 8 * kb; e.g = 5.5 * kb; e.b = 3.2 * kb; e.a = 1; e.drag = this.dragK
      this.fx.glow.emit(e, true)
    }
    // The fireball, and a chain more as the fuel goes — strung out down the way it was going, each a beat later and higher.
    this.fireball(x, y, z, H, 1)
    const nChain = Math.round(2 + 4 * H)
    for (let i = 1; i <= nChain; i++) {
      const u = i / nChain, along = (40 + 260 * H) * u * (0.7 + R() * 0.6), side = (R() - 0.5) * 80 * H
      const cx = x + fx * along - fz * side, cz = z + fz * along + fx * side
      const tl = 0.1 + 1.0 * u * (0.8 + R() * 0.4)
      // (An air burst's chain goes off where its fire has got to: on along the path, slowing.)
      const ax = this.iv.x * tl * 0.5, ay = this.iv.y * tl * 0.5, az = this.iv.z * tl * 0.5
      this.later.push({ t: tl, x: cx + ax, y: (low ? Math.max(groundH(cx, cz), y) : y) + ay + 10 + (40 + 140 * H) * u * R(), z: cz + az, H, k: 0.75 - 0.3 * u, ivx: this.iv.x * (vac ? 1 : 0.4), ivy: this.iv.y * (vac ? 1 : 0.4), ivz: this.iv.z * (vac ? 1 : 0.4), dk: this.dragK })
    }
    // Burning streamers: chunks flung up and out (more of them forward), each trailing fire.
    const nS = Math.round((4 + 10 * H) * Math.min(1, this.fx.smoke.density + 0.3))
    for (let i = 0; i < nS; i++) {
      const a = R() * 6.283, up = 0.25 + R() * 0.65, sp = (140 + 300 * H) * (0.5 + R() * 0.7)
      const hx = Math.cos(a) * 0.7 + fx * 0.6, hz = Math.sin(a) * 0.7 + fz * 0.6, hl = Math.hypot(hx, hz) || 1
      if (this.streams.length >= 40) this.streams.shift()
      this.streams.push({ x, y: y + 5, z, vx: (hx / hl) * sp * (1 - up) + this.iv.x, vy: sp * up + 40 + this.iv.y, vz: (hz / hl) * sp * (1 - up) + this.iv.z, t: 0, life: 1.4 + R() * 1.4, H, acc: 0, vac })
    }
    // The column already standing: a stalk of smoke the length of its first climb, rising faster the higher it is — as
    // overlapping puffs (particles here were the beads at the start of the shot — the critic).
    const tall = 120 + 380 * H, nC = low ? Math.round((14 + 30 * H) * Math.max(0.4, this.fx.smoke.density) * (this.lite ? 0.55 : 1)) : 0
    for (let i = 0; i < nC && this.smoke.length < 420; i++) {
      const u = (i + R()) / nC, a = R() * 6.283, r = R() * (6 + 22 * H) * (0.5 + u)
      this.smoke.push({ x: x + Math.cos(a) * r, y: y + 10 + u * tall, z: z + Math.sin(a) * r, vx: this.wind.x * 0.3, vz: this.wind.y * 0.3, vy: (60 + 200 * H) * (0.4 + u) * 0.7,
        s0: (50 + 110 * H) * (0.6 + u), s1: (180 + 460 * H) * (0.7 + 0.6 * u), age: -u * 1.1 + R() * 0.15, life: 12 + R() * 8 + 6 * H, seed: R(), cap: H > 0.45 && u > 0.7, H })
    }
  }

  /** A fireball: deep orange, rolling up and out, black smoke billowing through it — not one white blob. `k` its share. */
  private fireball(x: number, y: number, z: number, H: number, k: number): void {
    const R = Math.random
    // (Fire as lit puffs, alpha-blended, each turning from orange to dark smoke as it goes: added glow particles this big
    //  overlapped dozens deep and burnt out to white. A few dim added ones at its heart for the heat.)
    const nF = Math.round((55 + 160 * H) * k * this.fx.smoke.density)
    for (let i = 0; i < nF; i++) {
      const q = R(), e = resetE(), a = R() * 6.283, b = R() * 0.9 + 0.1, sp = (70 + 300 * H) * k * (0.35 + q * 0.85), c = Math.sqrt(1 - b * b)
      e.x = x + (R() - 0.5) * 20 * H; e.y = y + 6; e.z = z + (R() - 0.5) * 20 * H
      e.vx = Math.cos(a) * c * sp; e.vz = Math.sin(a) * c * sp; e.vy = b * sp + 40 + 90 * H
      e.vx += this.iv.x; e.vy += this.iv.y; e.vz += this.iv.z
      e.life = 1.4 + R() * 1.6 + 1.4 * H
      e.size1 = (110 + 360 * H) * k * (0.6 + R() * 0.7)
      // (Over half its size at once: grown from a third over its 1.4–3 s life the fireball swelled slowly, like a balloon
      //  inflating, its smoke column already standing — the physics critic: a blast is at its widest in ~0.2 s.)
      e.size0 = Math.max((32 + 70 * H) * k, e.size1 * 0.55)
      // (Its end colour less dark than a smoke's: through most of its life it stays fire, then goes brown.)
      // (Hot at its heart — the slow puffs, yellow — redder out at its edge, where the fast ones go.)
      const hot = (1 - q) * (0.7 + R() * 0.3), ck = this.coreK
      // (coreK: a hotter, whiter heart — CINDER's fire was the lava's own orange.)
      e.r = 2.0 + hot * 2.6; e.g = 0.36 + hot * 1.2 * (1 + 0.7 * ck); e.b = 0.06 + hot * (0.18 + 0.9 * ck); e.a = 0.95
      // (Ageing to a warm brown, not a blue-black: the old puffs in its heart read as "a dark hole" — the art critic.)
      e.r1 = 0.3; e.g1 = 0.16; e.b1 = 0.08
      // (In vacuum no smoke: it burns out to embers — black smoke billowing at Mach 28 in near-space looked wrong.)
      if (this.dragK < 0.1) { e.r1 = e.r * 0.25; e.g1 = e.g * 0.18; e.b1 = e.b * 0.1; e.life *= 0.6 }
      e.drag = 1.35 * this.dragK; e.grav = -26 * this.dragK
      this.fx.smoke.emit(e)
    }
    const nH = Math.round((8 + 18 * H) * k * this.fx.glow.density)
    for (let i = 0; i < nH; i++) {
      const e = resetE(), a = R() * 6.283, sp = (30 + 90 * H) * k * R()
      e.x = x; e.y = y + 10; e.z = z
      e.vx = Math.cos(a) * sp; e.vz = Math.sin(a) * sp; e.vy = 30 + 60 * H
      e.vx += this.iv.x; e.vy += this.iv.y; e.vz += this.iv.z
      e.life = 0.8 + R() * 0.8
      // (Sized and dimmed by the camera's distance too: ~26 of them overlapping round a camera ~50 m off burnt out to white.)
      const cm = this.camAt, dc = cm ? Math.hypot(x - cm.x, y - cm.y, z - cm.z) : 1e9, kb = 0.35 + 0.65 * Math.min(1, dc / 320)
      e.size0 = Math.min((30 + 60 * H) * k, dc * 0.18); e.size1 = Math.min((90 + 180 * H) * k, dc * 0.4)
      e.r = 1.4 * kb; e.g = 0.45 * kb; e.b = 0.1 * kb; e.a = 1; e.r1 = 0.3; e.g1 = 0.15; e.b1 = 0.1
      e.drag = 1.2 * this.dragK; e.grav = -18 * this.dragK
      this.fx.glow.emit(e)
    }
    // The black smoke a beat after the fire (0.22 s): emitted with it, its grey ball stood first and the fire grew inside
    // it — backwards (the physics critic).
    if (this.dragK >= 0.1) this.laterSmoke.push({ t: 0.22, x: x + this.iv.x * 0.11, y: y + this.iv.y * 0.11, z: z + this.iv.z * 0.11, H, k, ivx: this.iv.x, ivy: this.iv.y, ivz: this.iv.z, dk: this.dragK })
  }
  /** The fireball's black smoke (see fireball). */
  private smokeBurst(x: number, y: number, z: number, H: number, k: number): void {
    const R = Math.random
    const nB = Math.round((50 + 130 * H) * k * this.fx.smoke.density)
    for (let i = 0; i < nB; i++) {
      const e = resetE(), a = R() * 6.283, b = R() * 0.8 + 0.2, sp = (50 + 190 * H) * k * (0.4 + R() * 0.8), c = Math.sqrt(1 - b * b)
      e.x = x; e.y = y + 6; e.z = z
      e.vx = Math.cos(a) * c * sp; e.vz = Math.sin(a) * c * sp; e.vy = b * sp + 30 + 60 * H
      e.vx += this.iv.x; e.vy += this.iv.y; e.vz += this.iv.z
      e.life = 6 + R() * 6 + 5 * H
      e.size0 = (30 + 60 * H) * k; e.size1 = (120 + 320 * H) * k * (0.6 + R() * 0.7)
      // (Dark grey-brown greying to a light grey, a little thinner: near-black going to 2.2 (white) it read as "an opaque
      //  black balloon with a grey disc inside" — the art critic, in the replay, 2026-12-17.)
      const g = 0.06 + R() * 0.045
      e.r = g * 1.18; e.g = g; e.b = g * 0.84; e.a = 0.8
      e.r1 = 0.5; e.g1 = 0.47; e.b1 = 0.43
      e.drag = 1.0 * this.dragK; e.grav = -6 * this.dragK
      this.fx.smoke.emit(e)
    }
  }
  /** A small burst of fire puffs (a streamer coming down). */
  private puffs(x: number, y: number, z: number, n: number, size: number, k: number): void {
    const R = Math.random
    n = Math.round(n * this.fx.smoke.density)
    for (let i = 0; i < n; i++) {
      const e = resetE(), a = R() * 6.283, sp = 10 + R() * 30
      e.x = x; e.y = y; e.z = z
      e.vx = Math.cos(a) * sp; e.vz = Math.sin(a) * sp; e.vy = 15 + R() * 25
      e.life = 0.8 + R() * 0.8
      e.size0 = size * 0.4; e.size1 = size * (0.9 + R() * 0.5)
      e.r = 2.4 * k + 0.6; e.g = 0.7 * k + 0.2; e.b = 0.14; e.a = 0.9
      e.r1 = 0.06; e.g1 = 0.07; e.b1 = 0.14
      e.drag = 1.5; e.grav = -12
      this.fx.smoke.emit(e)
    }
  }
  private later: { t: number; x: number; y: number; z: number; H: number; k: number; ivx: number; ivy: number; ivz: number; dk: number }[] = []
  private laterSmoke: { t: number; x: number; y: number; z: number; H: number; k: number; ivx: number; ivy: number; ivz: number; dk: number }[] = []
  private streams: Streamer[] = []

  /** The camera's place, from the last update (the flash is sized by its distance). */
  private camAt: THREE.Vector3 | null = null
  update(dt: number, cam?: THREE.Vector3): void {
    if (cam) this.camAt = cam
    this.since += dt
    this.smokeStep(dt, cam)
    const R = Math.random, sd = this.fx.smoke.density
    for (let i = this.laterSmoke.length - 1; i >= 0; i--) { const l = this.laterSmoke[i]; if ((l.t -= dt) <= 0) { this.laterSmoke.splice(i, 1); const iv0 = this.iv.clone(), dk0 = this.dragK; this.iv.set(l.ivx, l.ivy, l.ivz); this.dragK = l.dk; this.smokeBurst(l.x, l.y, l.z, l.H, l.k); this.iv.copy(iv0); this.dragK = dk0 } }
    for (let i = this.later.length - 1; i >= 0; i--) { const l = this.later[i]; if ((l.t -= dt) <= 0) { this.later.splice(i, 1); this.iv.set(l.ivx, l.ivy, l.ivz); this.dragK = l.dk; this.fireball(l.x, l.y, l.z, l.H, l.k); this.iv.set(0, 0, 0); this.dragK = 1 } }
    for (let i = this.streams.length - 1; i >= 0; i--) {
      const s = this.streams[i]
      s.t += dt
      const gy = groundH(s.x, s.z)
      if (s.t > s.life || s.y < gy) {
        // (Down: a last burst where it lands.)
        if (s.y < gy + 30) this.puffs(s.x, gy + 4, s.z, 6, 20 + 40 * s.H, 0.6)
        this.streams.splice(i, 1); continue
      }
      const f = s.vac ? 1 : 1 / (1 + 0.6 * dt)
      s.vx *= f; s.vz *= f; s.vy = s.vy * f - (s.vac ? 0 : 34) * dt
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt
      s.acc += dt * 55 * sd * (1 - 0.5 * s.t / s.life)
      while (s.acc >= 1) {
        s.acc--
        const e = resetE(), fade = 1 - s.t / s.life
        e.x = s.x + (R() - 0.5) * 3; e.y = s.y + (R() - 0.5) * 3; e.z = s.z + (R() - 0.5) * 3
        e.vx = s.vx * 0.12 + (R() - 0.5) * 8; e.vy = s.vy * 0.12 + 6; e.vz = s.vz * 0.12 + (R() - 0.5) * 8
        e.life = 0.9 + R() * 1.0 + 0.8 * s.H
        e.size0 = (6 + 10 * s.H) * (0.6 + fade * 0.6); e.size1 = (24 + 50 * s.H) * (0.7 + R() * 0.6)
        const hot = R() * fade
        e.r = 2.2 + hot * 2.2; e.g = 0.6 + hot * 0.9; e.b = 0.12 + hot * 0.12; e.a = 0.92
        e.r1 = 0.05; e.g1 = 0.06; e.b1 = 0.13
        e.drag = 1.2; e.grav = -10
        this.fx.smoke.emit(e)
      }
    }
    for (let i = this.cols.length - 1; i >= 0; i--) {
      const c = this.cols[i]
      c.t += dt
      const T = 3 + 3 * c.H
      if (c.t > T) { this.cols.splice(i, 1); continue }
      // The column: dark smoke puffs pushed up hard from the impact, slowing as they climb so they pile into billows,
      // growing, lit by the fire at the foot at first; the biggest roll out into a cap at the top.
      // (Three times as many, and longer: sparse ones climbing apart were beads on a string — the critic.)
      c.acc += dt * (20 + 36 * c.H) * Math.max(0.3, sd) * Math.max(0.4, 1 - c.t / 3) * (this.lite ? 0.5 : 1)
      while (c.acc >= 1 && this.smoke.length < (this.lite ? 220 : 420)) {
        c.acc--
        const a = R() * 6.283, r = R() * (10 + 40 * c.H)
        this.smoke.push({ x: c.x + Math.cos(a) * r, y: c.y + R() * 10, z: c.z + Math.sin(a) * r, vx: Math.cos(a) * (6 + 14 * R()) + this.wind.x * 0.3, vz: Math.sin(a) * (6 + 14 * R()) + this.wind.y * 0.3,
          vy: (90 + 230 * c.H) * (0.7 + R() * 0.55) * (1 - 0.5 * Math.min(1, c.t / T)), s0: (50 + 90 * c.H) * (0.7 + R() * 0.6) * (this.lite ? 1.2 : 1), s1: (200 + 520 * c.H) * (0.6 + R() * 0.8) * (this.lite ? 1.2 : 1), age: 0, life: 14 + R() * 10 + 6 * c.H, seed: R(), cap: c.H > 0.45 && R() < 0.5, H: c.H })
      }
      // Fire at its foot and climbing it, for the first two seconds.
      if (c.t < 2) {
        c.fire += dt * (35 + 60 * c.H) * sd
        while (c.fire >= 1) {
          c.fire--
          const e = resetE(), a = R() * 6.283, r = R() * (10 + 40 * c.H)
          e.x = c.x + Math.cos(a) * r; e.y = c.y + R() * 8; e.z = c.z + Math.sin(a) * r
          e.vx = Math.cos(a) * 12; e.vz = Math.sin(a) * 12; e.vy = 40 + R() * (90 + 180 * c.H)
          e.life = 0.9 + R() * 1.1
          e.size0 = 14 + 30 * c.H; e.size1 = (50 + 130 * c.H) * (0.7 + R() * 0.6)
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
      // A sheet of fire thrown across the ground with it, the first moments only, a little inside the dust.
      if (q.t < 0.7) {
        q.fire = (q.fire ?? 0) + dt * (40 + 90 * q.H) * sd
        while (q.fire >= 1) {
          q.fire--
          const a = R() * 6.283, rr = rad * (0.45 + R() * 0.45), px = q.x + Math.cos(a) * rr, pz = q.z + Math.sin(a) * rr
          const e = resetE(), out = 40 + 80 * q.H
          e.x = px; e.y = groundH(px, pz) + 3; e.z = pz
          e.vx = Math.cos(a) * out; e.vz = Math.sin(a) * out; e.vy = 10 + R() * 30
          e.life = 0.8 + R() * 0.9
          e.size0 = 12 + 18 * q.H; e.size1 = (40 + 80 * q.H) * (0.7 + R() * 0.6)
          e.r = 2.4 + R() * 1.4; e.g = 0.7 + R() * 0.5; e.b = 0.14; e.a = 0.9
          e.r1 = 0.06; e.g1 = 0.07; e.b1 = 0.14
          e.drag = 1.6; e.grav = -14
          this.fx.smoke.emit(e)
        }
      }
      q.acc += dt * (60 + 220 * q.H) * sd * this.dustK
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
      // (Gone before it comes near the camera: near and from inside, its rim ran round the edge of the whole view — a white
      //  veil, worst at night in YAKOU's streets.)
      const near = cam ? THREE.MathUtils.smoothstep(cam.distanceTo(d.mesh.position) / Math.max(1, d.mesh.scale.x), 1.25, 1.9) : 1
      d.mat.uniforms.uA.value = (1 - u) * (1 - u) * 0.55 * near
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
    for (const p of this.smoke) { p.x += dx; p.z += dz }
    for (const l of this.later) { l.x += dx; l.z += dz }
    for (const s of this.streams) { s.x += dx; s.z += dz }
    for (const q of this.rings) { q.x += dx; q.z += dz }
    for (const d of this.domes) { d.mesh.position.x += dx; d.mesh.position.z += dz }
  }
  private smokeStep(dt: number, cam?: THREE.Vector3): void {
    const kv = Math.exp(-0.32 * dt), kh = Math.exp(-0.25 * dt)
    this.smokeP.begin()
    for (let i = this.smoke.length - 1; i >= 0; i--) {
      const p = this.smoke[i]
      p.age += dt
      if (p.age > p.life) { this.smoke.splice(i, 1); continue }
      // (The column builds from the foot up over ~1.1 s — each puff waits, unmoved and unseen, by its height (age < 0) —
      //  not standing whole at the first frame while the fireball was still growing: the physics critic.)
      if (p.age < 0) continue
      // The wind leans it more the higher it climbs (shear), spreading the top.
      const shear = 1 + Math.max(0, p.y - this.last.y) / 120
      p.vy *= kv; p.vx = p.vx * kh + this.wind.x * shear * (1 - kh); p.vz = p.vz * kh + this.wind.y * shear * (1 - kh)
      // The cap: the slowing ones near the top roll outward.
      if (p.cap && p.vy < 40 && p.age > 1.2) { const ox = p.x - (this.last.x), oz = p.z - (this.last.z), ol = Math.hypot(ox, oz) || 1; p.vx += (ox / ol) * 18 * p.H * dt; p.vz += (oz / ol) * 18 * p.H * dt }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt
      const g = 1 - Math.exp(-p.age / 3.5), size = p.s0 + (p.s1 - p.s0) * g * (p.cap && p.age > 2 ? 1.3 : 1)
      const a = Math.min(1, p.age / 0.4) * Math.min(1, (p.life - p.age) / 5) * 0.9
      // (Fire-lit only at the column's foot: lit all the way up it was a pale cream pillar.)
      // (Sooty black at the foot, greyer higher up: an even pale grey read as steam.)
      const hk = Math.min(1, Math.max(0, p.y - this.last.y) / 700)
      this.smokeP.add(p.x, p.y, p.z, size, a, (0.4 + 0.75 * hk) * (0.75 + p.seed * 0.5), Math.max(0, 1.3 - p.age / 2.5) * Math.exp(-Math.max(0, p.y - this.last.y) / 90), p.seed)
    }
    if (cam) this.smokeP.end(cam); else this.smokeP.hide()
  }
  /** A small blast (an event's impact — a meteor, a lava bomb): its fireball only — no column, no dust wall, no shock
   *  bubble, and it leaves the big wreck's state alone (the last place, the mirror's quiet). The code critic: a shower's
   *  far impacts through add() filled the smoke pool and pushed your own crash's column out. */
  blast(x: number, y: number, z: number, H: number, dx = 0, dz = 0): void {
    void dx; void dz
    this.iv.set(0, 0, 0); this.dragK = 1
    this.fireball(x, y, z, H, 0.6)
  }
  /** Your repair: the burning streamers and the chain still to go off stop — a streak and a glow hung across the view
   *  as you were handed back (the art critic). The smoke stays. */
  calm(): void { this.streams.length = 0; this.later.length = 0 }
  /** Where the last one was (for the near fade). */
  readonly last = new THREE.Vector3(1e9, 0, 0)
  clear(): void {
    this.since = 1e9; this.smoke.length = 0; this.smokeP.hide()
    this.cols.length = 0; this.rings.length = 0; this.later.length = 0; this.streams.length = 0
    for (const d of this.domes) { d.on = false; d.mesh.visible = false }
  }
}
