// HUNT phase 2's first enemy (docs/HUNT-FLIGHT-PLAN.md §4): the Dart.
// Flights of 3–5 in a V behind a leader. Real flight — a velocity, a top speed, a turn-rate limit —
// never steered in your frame. The leader pursues you; wingmen hold their slots. Each fires 3-round
// bursts when you are in its 10° front cone; shot at, it breaks hard for a moment. It keeps clear of
// the ground and rock. Past you, it turns straight back for you (pure pursuit); left far behind, it
// runs a good deal faster than its band to close (a fight with nobody in it was the old failure).
// 3 HP; hits from behind (the engine, a 60° rear cone) count double.
import * as THREE from 'three'
import { MACH } from '../config'
import { groundH } from '../terrain'
import { leadDir, segDist, type Rounds, type Shooter, type Target } from './weapons'

export type Kind = 'dart' | 'lancer' | 'interceptor'
/** Per kind: hit points, speed band (Mach), turn rate, points, size, glint colour. */
export const KINDS: Record<Kind, { hp: number; minMach: number; maxMach: number; turn: number; points: number; scale: number; glow: [number, number, number] }> = {
  dart: { hp: 3, minMach: 2.2, maxMach: 3.0, turn: 0.9, points: 100, scale: 1, glow: [6, 0.9, 0.3] },
  // Head-on jouster: slow to turn, lines up from ahead, glows, fires a beam down its nose.
  lancer: { hp: 6, minMach: 2.4, maxMach: 2.8, turn: 0.6, points: 150, scale: 1.35, glow: [6, 3.2, 0.4] },
  // Comes from behind, faster than your throttle: locks you, fires two homing missiles.
  // (Turn 1.3 until 2026-11-28 — over your best (1.1 near cruise) and faster too: nothing shook one off. Under it
  //  now: turn hard at cruise and it goes wide; run with the burner and it falls back.)
  interceptor: { hp: 6, minMach: 3.0, maxMach: 3.8, turn: 0.95, points: 300, scale: 1.15, glow: [3.2, 1.0, 6] },
}
/** A pilot, not a turret (2026-11-28 — "sticking too close, always on my tail, ultra responsive"): each sees
 *  where you went only after a moment (`react`, s), rolls into a turn before it pulls (full rate in ~0.4 s, and a
 *  reversal unwinds first — so a reversal makes it overshoot), and gives up a tail it has held `tail` s: it breaks
 *  away, extends, and comes round again. */
const PILOT: Record<Kind, { react: number; tail: number }> = {
  dart: { react: 0.45, tail: 3 },
  lancer: { react: 0.6, tail: 3 },
  interceptor: { react: 0.35, tail: 3.5 },
}
export const LANCE = { range: 2600, charge: 1.2, fire: 0.5, width: 16, dmg: 25, cooldown: 6 }
export const SEEKER = { lockTime: 2, speedPlus: 650, turn: 1.7, life: 6, dmg: 15, radius: 14, cooldown: 8 }
export const DART = { hp: 3, minMach: 2.2, maxMach: 3.0, turn: 1.1, cone: 10, range: 2200, burst: 3, burstGap: 0.12, roundSpeed: 1400, roundLife: 1.6, dmg: 4, points: 100, scale: 2.5 }

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1)

export class Dart implements Target {
  readonly pos = new THREE.Vector3()
  readonly prev = new THREE.Vector3()
  readonly vel = new THREE.Vector3()
  readonly radius = 14
  alive = false
  hp = DART.hp
  leader: Dart | null = null
  /** Slot in the V (leader's frame: right, up, back). */
  readonly slot = new THREE.Vector3()
  breakT = 0
  readonly breakDir = new THREE.Vector3()
  fireCd = 2
  burstLeft = 0
  burstT = 0
  bank = 0
  /** Set when killed (for the game's score/explosion), cleared by the game. */
  killed = false
  /** Last hit came from behind (double damage). */
  rearHit = false
  /** A test target: flies straight, never fires. */
  dummy = false
  kind: Kind = 'dart'
  /** Lancer: charging (0…charge) then firing (beamT > 0). Interceptor: lock time on you. */
  charge = 0
  beamT = 0
  beamHit = false
  lockT = 0
  special = 3
  /** A straggler the game has called in (src/main.ts): it stops holding formation and runs you down. */
  commit = false
  /** The weave's clock while you are on its tail. */
  jinkT = 0
  /** What it is steering for, as it has seen it (the want, lagged by its reaction time). */
  readonly aim = new THREE.Vector3()
  /** Its turn: an angular velocity (rad/s, world axis) that builds and unwinds at a limited rate. */
  readonly w = new THREE.Vector3()
  /** How long it has held you in its sights from behind (it breaks off past PILOT.tail). */
  tailT = 0
  hit(dmg: number, dir: THREE.Vector3): void {
    if (!this.alive) return
    const fwd = _a.copy(this.vel).normalize()
    // A hit travelling the same way the Dart flies came from behind it: into the engine.
    this.rearHit = dir.dot(fwd) > 0.5
    this.hp -= dmg * (this.rearHit ? 2 : 1)
    if (this.kind === 'lancer' && this.charge > 0 && !this.rearHit) { this.charge = 0; this.special = 2.5 } // a hit on its nose spoils the shot (and it must line up again)
    if (this.breakT <= 0) {
      this.breakT = 1.4
      // (Guarded as the weave is: flying straight up or down, fwd × up is zero.)
      this.breakDir.crossVectors(fwd, UP)
      if (this.breakDir.lengthSq() < 1e-6) this.breakDir.set(1, 0, 0)
      this.breakDir.normalize().multiplyScalar(Math.random() < 0.5 ? -1 : 1).addScaledVector(UP, (Math.random() - 0.3) * 0.6).normalize()
    }
    if (this.hp <= 0) { this.alive = false; this.killed = true }
  }
}

export class Darts {
  readonly list: Dart[] = []
  readonly mesh: THREE.InstancedMesh
  readonly glow: THREE.InstancedMesh
  /** Fires when a Dart shoots (for sound), with its position. */
  onFire: ((p: THREE.Vector3) => void) | null = null
  constructor(n = 16) {
    for (let i = 0; i < n; i++) this.list.push(new Dart())
    // A dart: a fighter — a shaped fuselage, a dark canopy, swept wings and canted fins with real thickness, a
    // nozzle, and red running lights. (A cone, one flat delta and two fins in a red-tinted grey read as a flat red
    // triangle — a placeholder — to the trailer's cold viewer.) Colours per vertex; the running lights glow (aGlow).
    const geo = dartGeometry()
    geo.scale(DART.scale, DART.scale, DART.scale)
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55, side: THREE.DoubleSide, flatShading: true })
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow;\nvarying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;')
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vGlow * 1.7;')
    }
    mat.customProgramCacheKey = () => 'hunt-dart-v2'
    this.mesh = new THREE.InstancedMesh(geo, mat, n)
    this.mesh.frustumCulled = false
    this.mesh.count = 0
    // The engine and a glint, additive: a red point that reads at 4 km.
    const g2 = new THREE.SphereGeometry(1, 8, 6)
    this.glow = new THREE.InstancedMesh(g2, new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 0.9, 0.3), toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), n)
    this.glow.frustumCulled = false
    this.glow.count = 0
    this.glow.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3)
    // The lance beams: long thin bars, additive, one per lancer (shown while charging and firing).
    const bg = new THREE.BoxGeometry(1, 1, 1); bg.translate(0, 0, 0.5)
    this.beams = new THREE.InstancedMesh(bg, new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 3.5, 0.6), toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), n)
    this.beams.frustumCulled = false
    this.beams.count = 0
    const sg = new THREE.ConeGeometry(0.9, 6, 6).rotateX(Math.PI / 2)
    this.seekerMesh = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 1.2, 4), toneMapped: false }), 24)
    this.seekerMesh.frustumCulled = false
    this.seekerMesh.count = 0
    for (let i = 0; i < 24; i++) this.seekers.push({ on: false, pos: new THREE.Vector3(), prev: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0 })
  }
  readonly beams: THREE.InstancedMesh
  readonly seekerMesh: THREE.InstancedMesh
  readonly seekers: { on: boolean; pos: THREE.Vector3; prev: THREE.Vector3; vel: THREE.Vector3; life: number }[] = []
  /** Events for the game: a lancer starts charging / fires; an interceptor locks / launches; a seeker
   *  or a beam hits you (damage). */
  onCharge: ((d: Dart) => void) | null = null
  onLockOn: ((d: Dart) => void) | null = null
  onLaunch: ((d: Dart) => void) | null = null
  onPlayerHit: ((dmg: number, from: THREE.Vector3) => void) | null = null
  /** Any interceptor locking you right now (for the warning). */
  lockWarn = 0

  get alive(): number { let n = 0; for (const d of this.list) if (d.alive) n++; return n }

  /** A flight of n ahead of (pos, heading) at distance dist, around altitude y. */
  spawnFlight(n: number, around: THREE.Vector3, heading: number, dist: number, toward: THREE.Vector3, kind: Kind = 'dart'): void {
    const free = this.list.filter((d) => !d.alive).slice(0, n)
    if (!free.length) return
    const cx = around.x + Math.sin(heading) * dist, cz = around.z + Math.cos(heading) * dist
    const cy = Math.max(groundH(cx, cz) + 250, around.y + (Math.random() - 0.3) * 300)
    // Head toward the player, roughly (a head-on opening pass, then the dogfight).
    _a.subVectors(toward, _b.set(cx, cy, cz)).setY(0).normalize()
    const lead = free[0]
    free.forEach((d, i) => {
      d.kind = kind; d.charge = 0; d.beamT = 0; d.lockT = 0; d.special = 3 + Math.random() * 2
      d.alive = true; d.dummy = false; d.killed = false; d.commit = false; d.jinkT = 0; d.hp = KINDS[kind].hp; d.breakT = 0; d.burstLeft = 0; d.fireCd = 1.5 + Math.random() * 2
      d.aim.set(0, 0, 0); d.w.set(0, 0, 0); d.tailT = 0
      d.leader = i === 0 || kind !== 'dart' ? null : lead
      const k = Math.ceil(i / 2), side = i % 2 ? 1 : -1
      d.slot.set(side * 70 * k, 0, -60 * k)
      d.pos.set(cx + side * 70 * k * _a.z, cy, cz - side * 70 * k * _a.x).addScaledVector(_a, -60 * k)
      d.prev.copy(d.pos)
      d.vel.copy(_a).multiplyScalar((KINDS[kind].minMach + KINDS[kind].maxMach) / 2 * MACH)
    })
  }

  step(dt: number, me: Shooter, rounds: Rounds, topAt: (x: number, z: number, r: number) => number): void {
    for (const d of this.list) {
      if (!d.alive) continue
      d.prev.copy(d.pos)
      if (d.dummy) { d.pos.addScaledVector(d.vel, dt); continue }
      const fwd = _a.copy(d.vel).normalize()
      // Where it wants to go.
      const want = _b
      // (Dodging is a reflex, not a read of you: a break or the weave goes in at once.)
      let reflex = false
      if (d.breakT > 0) { d.breakT -= dt; want.copy(d.breakDir); reflex = true }
      else if (d.leader?.alive && !d.commit) {
        // Hold the slot: a point beside and behind the leader, in the leader's frame.
        const lf = _c.copy(d.leader.vel).normalize()
        const lr = new THREE.Vector3().crossVectors(lf, UP).normalize()
        want.copy(d.leader.pos).addScaledVector(lr, d.slot.x).addScaledVector(lf, d.slot.z).sub(d.pos)
        const dist = want.length()
        want.normalize().multiplyScalar(Math.min(1, dist / 400)).addScaledVector(lf, 1).normalize()
      } else if (d.kind === 'lancer' && (d.charge > 0 || d.beamT > 0)) {
        // Charging or firing: committed — only a slow drift toward you (so a late dodge works).
        want.copy(me.pos).sub(d.pos).normalize().lerp(fwd, 0.85)
      } else if (d.kind === 'interceptor') {
        // Get on your tail: a point behind you.
        want.copy(me.pos).addScaledVector(me.fwd, -500).addScaledVector(me.vel, 0.6).sub(d.pos).normalize()
      } else {
        const to = _c.subVectors(me.pos, d.pos), dist = to.length()
        const behind = to.dot(fwd) < 0
        // You on its tail, nose on it: it weaves, gently, rather than reversing on the spot — a tail chase
        // has to be winnable (a hard jink at its full turn put it ~65 m off any lead in a round's flight),
        // and a hit makes it break anyway. After ~5 s of it, it reverses into you (it outran a pilot off
        // the throttle for minutes).
        const chased = behind && dist < 3000 && -to.dot(me.fwd) > dist * 0.82
        if (!behind) d.jinkT = 0
        if (chased && d.jinkT < 5) {
          d.jinkT += dt
          // (Its side from fwd × up — straight up or down that is zero, and normalised a NaN: any side then.)
          _s.crossVectors(fwd, UP)
          if (_s.lengthSq() < 1e-6) _s.set(1, 0, 0)
          want.copy(fwd).addScaledVector(_s.normalize(), 0.3 * Math.sin(d.jinkT * 0.8)).normalize()
          reflex = true
        } else {
          // Pursue: aim a little ahead of where you will be — but once you are behind it (just after a
          // pass) or it has been called in, straight at you: the lead point then lies even further back
          // and it came round late and wide.
          want.copy(me.pos).addScaledVector(me.vel, behind || d.commit ? 0 : 0.8).sub(d.pos).normalize()
        }
      }
      // What it sees of that: a moment late (its reaction). A break is a reflex — straight away.
      want.normalize()
      if (d.aim.lengthSq() < 0.5 || reflex) d.aim.copy(want)
      else d.aim.lerp(want, 1 - Math.exp(-dt / PILOT[d.kind].react)).normalize()
      want.copy(d.aim)
      // Held you in its sights from behind long enough: it breaks off and extends, then comes round again.
      if (!d.leader?.alive || d.commit) {
        const to = _c.subVectors(me.pos, d.pos), dist = to.length()
        const onTail = dist < 1500 && to.dot(me.fwd) > 0 && to.dot(fwd) > dist * Math.cos(0.21)
        d.tailT = onTail ? d.tailT + dt : Math.max(0, d.tailT - dt * 0.5)
        if (d.tailT > PILOT[d.kind].tail && d.breakT <= 0) {
          d.tailT = 0
          d.breakT = 1.8
          d.breakDir.crossVectors(fwd, UP)
          if (d.breakDir.lengthSq() < 1e-6) d.breakDir.set(1, 0, 0)
          d.breakDir.normalize().multiplyScalar(Math.random() < 0.5 ? -1 : 1).addScaledVector(fwd, 0.6).addScaledVector(UP, 0.25).normalize()
          want.copy(d.breakDir)
        }
      }
      // Keep clear of the ground and rock ahead.
      const look = d.vel.length() * 1.2
      const top = topAt(d.pos.x + fwd.x * look, d.pos.z + fwd.z * look, 200)
      const floor = Math.max(top, groundH(d.pos.x, d.pos.z)) + 90
      if (d.pos.y + fwd.y * look < floor) want.y = Math.max(want.y, 0.7)
      want.normalize()
      // Turn toward it: the turn rate it asks for (proportional near the target, capped), reached at a limited
      // angular acceleration — rolling in, and unwinding before a reversal.
      const ang = fwd.angleTo(want)
      const K = KINDS[d.kind]
      const rateMax = K.turn * (d.breakT > 0 ? 1.4 : 1)
      _s.crossVectors(fwd, want)
      if (_s.lengthSq() < 1e-8) _s.set(0, 0, 0)
      else _s.normalize().multiplyScalar(Math.min(rateMax, ang * 2.5))
      const acc = K.turn * 2.5 * (d.breakT > 0 ? 1.4 : 1) * dt
      _c.subVectors(_s, d.w)
      const cl = _c.length()
      if (cl > acc) _c.multiplyScalar(acc / cl)
      d.w.add(_c)
      const before = fwd.clone()
      const wl = d.w.length()
      if (wl > 1e-6) fwd.applyAxisAngle(_c.copy(d.w).divideScalar(wl), wl * dt).normalize()
      // Bank into the turn (for drawing).
      const turnSide = before.cross(fwd).y
      d.bank += (THREE.MathUtils.clamp(-turnSide * 40, -1.2, 1.2) - d.bank) * Math.min(1, dt * 4)
      // Speed: keep up with you, within its band.
      // Their own speed (mid band), a little more to keep formation or close a long gap — not yours:
      // matching it tethered every fight (you could never extend away or line up a clean pass).
      // Far off (past 3 km) or called in: up to +0.6 Mach past the top of its band, to close the gap.
      // (+0.25 from 4.5 km, inside the band: after a pass they closed at ~155 m/s from 13 km.)
      // (Called in, from 1.5 km: closer than that, a Dart 0.6 Mach faster than its band only overshoots.)
      const dist = d.pos.distanceTo(me.pos)
      const far = 0.6 * (d.commit ? THREE.MathUtils.smoothstep(dist, 1500, 2500) : THREE.MathUtils.smoothstep(dist, 3000, 4500))
      const target = THREE.MathUtils.clamp(((K.minMach + K.maxMach) / 2 + far + (d.leader ? 0.08 : 0)) * MACH, K.minMach * MACH, (K.maxMach + far) * MACH)
      const sp = d.vel.length() + THREE.MathUtils.clamp(target - d.vel.length(), -150 * dt, 120 * dt)
      d.vel.copy(fwd).multiplyScalar(sp)
      d.pos.addScaledVector(d.vel, dt)
      const g = groundH(d.pos.x, d.pos.z) + 25
      if (d.pos.y < g) { d.pos.y = g; if (d.vel.y < 0) d.vel.y = 0 }
      d.special -= dt
      if (d.kind === 'lancer') { this.lance(d, fwd, dt, me); continue }
      if (d.kind === 'interceptor') { this.intercept(d, fwd, dt, me); continue }
      // Fire: you in its front cone and in range — a 3-round burst, led.
      d.fireCd -= dt
      if (d.burstLeft > 0) {
        d.burstT -= dt
        if (d.burstT <= 0) {
          d.burstT = DART.burstGap
          d.burstLeft--
          const shooter: Shooter = { pos: d.pos, vel: d.vel, fwd, right: _c.crossVectors(fwd, UP).normalize(), up: UP }
          const dir = leadDir(shooter, me, DART.roundSpeed, new THREE.Vector3()) ?? fwd.clone()
          // A little scatter: the lead is not perfect.
          // (0.012 until 2026-11-28.)
          dir.x += (Math.random() - 0.5) * 0.02; dir.y += (Math.random() - 0.5) * 0.02; dir.z += (Math.random() - 0.5) * 0.02
          rounds.spawn(d.pos.clone().addScaledVector(fwd, 14), d.vel.clone().addScaledVector(dir.normalize(), DART.roundSpeed), DART.roundLife, false, DART.dmg)
          this.onFire?.(d.pos)
        }
      } else if (d.fireCd <= 0) {
        const to = _c.subVectors(me.pos, d.pos)
        const dist = to.length()
        if (dist < DART.range && to.normalize().angleTo(fwd) < (DART.cone * Math.PI) / 180) {
          d.burstLeft = DART.burst; d.burstT = 0; d.fireCd = 2.5 + Math.random()
        }
      }
    }
  }

  /** Lancer: in front of you and pointing at you → charge (glow), then a beam down its nose. */
  private lance(d: Dart, fwd: THREE.Vector3, dt: number, me: Shooter): void {
    if (d.beamT > 0) {
      d.beamT -= dt
      if (!d.beamHit) {
        const end = _c.copy(d.pos).addScaledVector(fwd, LANCE.range)
        if (segDist(d.pos, end, me.pos) < LANCE.width) { d.beamHit = true; this.onPlayerHit?.(LANCE.dmg, d.pos) }
      }
      if (d.beamT <= 0) d.special = LANCE.cooldown
      return
    }
    if (d.charge > 0) {
      d.charge += dt
      if (d.charge >= LANCE.charge) { d.charge = 0; d.beamT = LANCE.fire; d.beamHit = false; this.onLaunch?.(d) }
      return
    }
    if (d.special > 0) return
    const to = _c.subVectors(me.pos, d.pos), dist = to.length()
    if (dist < LANCE.range * 1.3 && to.normalize().angleTo(fwd) < 0.2) { d.charge = 0.0001; this.onCharge?.(d) }
  }

  /** Interceptor: you in its nose cone, near → a lock builds (you hear it); at 2 s, two seekers. */
  private intercept(d: Dart, fwd: THREE.Vector3, dt: number, me: Shooter): void {
    const to = _c.subVectors(me.pos, d.pos), dist = to.length()
    const inCone = dist < 3500 && to.normalize().angleTo(fwd) < 0.35
    if (inCone && d.special <= 0) {
      if (d.lockT === 0) this.onLockOn?.(d)
      d.lockT += dt
      this.lockWarn = Math.max(this.lockWarn, d.lockT / SEEKER.lockTime)
      if (d.lockT >= SEEKER.lockTime) {
        d.lockT = 0; d.special = SEEKER.cooldown
        for (const side of [-1, 1]) {
          const m = this.seekers.find((x) => !x.on)
          if (!m) break
          m.on = true; m.life = SEEKER.life
          m.pos.copy(d.pos).addScaledVector(_b.crossVectors(fwd, UP).normalize(), side * 8); m.prev.copy(m.pos)
          m.vel.copy(d.vel)
        }
        this.onLaunch?.(d)
      }
    } else d.lockT = Math.max(0, d.lockT - dt * 2)
  }

  /** Enemy seekers: home on you with a limited turn (hard turns and the air brake make them overshoot). */
  stepSeekers(dt: number, me: Shooter): void {
    this.lockWarn = Math.max(0, this.lockWarn - dt * 0.5)
    for (const m of this.seekers) {
      if (!m.on) continue
      m.prev.copy(m.pos)
      const sp = me.vel.length() + SEEKER.speedPlus
      const dir = _a.copy(m.vel).normalize()
      const want = _b.copy(me.pos).sub(m.pos).normalize()
      const ang = dir.angleTo(want)
      if (ang > 1e-4) dir.lerp(want, Math.min(1, (SEEKER.turn * dt) / ang)).normalize()
      // Once it has overshot (you are behind it), it is spent.
      if (ang > 1.6) m.life = Math.min(m.life, 0.3)
      m.vel.copy(dir).multiplyScalar(sp)
      m.pos.addScaledVector(m.vel, dt)
      m.life -= dt
      if (m.life <= 0 || m.pos.y < groundH(m.pos.x, m.pos.z)) { m.on = false; continue }
      if (segDist(m.prev, m.pos, me.pos) < SEEKER.radius) { m.on = false; this.onPlayerHit?.(SEEKER.dmg, m.prev) }
    }
  }

  draw(alpha: number, cam: THREE.Vector3): void {
    let k = 0
    for (const d of this.list) {
      if (!d.alive) continue
      _a.lerpVectors(d.prev, d.pos, alpha)
      _q.setFromUnitVectors(Z, _b.copy(d.vel).normalize())
      _q.multiply(new THREE.Quaternion().setFromAxisAngle(Z, d.bank))
      const K = KINDS[d.kind]
      _m.compose(_a, _q, _s.set(K.scale, K.scale, K.scale))
      this.mesh.setMatrixAt(k, _m)
      // (On the nozzle: 11 units back it hung 14 m behind the new model's tail — an orange ball following the jet.)
      _c.copy(_a).addScaledVector(_b, -6.2 * DART.scale * K.scale)
      // The glint grows with distance (about 5 px on screen far off): a red point you can find at 4 km. Close by, a
      // hot nozzle's size.
      const dc = _c.distanceTo(cam), tn = Math.min(1, Math.max(0, (dc - 60) / 290)), gs = Math.max(0.9 + 1.3 * tn, dc * 0.005)
      _m.compose(_c, _q, _s.set(gs, gs, gs))
      this.glow.setMatrixAt(k, _m)
      // A charging lancer's nose blazes (the warning); a locking interceptor pulses.
      const flare = d.kind === 'lancer' && d.charge > 0 ? 1 + 3 * (d.charge / LANCE.charge) : d.kind === 'interceptor' && d.lockT > 0 ? 1.5 + Math.sin(d.lockT * 30) : 1
      // Close by, the glint dims to a hot nozzle: a point meant for 4 km, at 50 m its bloom washed the whole frame red
      // (and hid the dart). Not a warning flare: that stays at full.
      const near = flare > 1 ? 1 : 0.18 + 0.82 * tn * tn * (3 - 2 * tn)
      this._col.setRGB(K.glow[0] * flare * near, K.glow[1] * flare * near, K.glow[2] * flare * near)
      this.glow.setColorAt(k, this._col)
      k++
    }
    this.mesh.count = k; this.glow.count = k
    if (this.glow.instanceColor) this.glow.instanceColor.needsUpdate = true
    // Beams: a thin sighting line while charging, a thick lance while firing.
    let b = 0
    for (const d of this.list) {
      if (!d.alive || d.kind !== 'lancer' || (d.charge <= 0 && d.beamT <= 0)) continue
      _b.copy(d.vel).normalize()
      _q.setFromUnitVectors(Z, _b)
      const w = d.beamT > 0 ? LANCE.width * 0.9 : 0.8 + 1.5 * (d.charge / LANCE.charge)
      _m.compose(d.pos, _q, _s.set(w, w, LANCE.range))
      this.beams.setMatrixAt(b++, _m)
    }
    this.beams.count = b; this.beams.instanceMatrix.needsUpdate = true
    let n = 0
    for (const m of this.seekers) {
      if (!m.on) continue
      _q.setFromUnitVectors(Z, _b.copy(m.vel).normalize())
      _m.compose(m.pos, _q, _s.set(1.4, 1.4, 1.4))
      this.seekerMesh.setMatrixAt(n++, _m)
    }
    this.seekerMesh.count = n; this.seekerMesh.instanceMatrix.needsUpdate = true
    this.mesh.instanceMatrix.needsUpdate = true; this.glow.instanceMatrix.needsUpdate = true
  }

  private readonly _col = new THREE.Color()
  clear(): void { for (const d of this.list) { d.alive = false; d.killed = false } for (const m of this.seekers) m.on = false; this.mesh.count = 0; this.glow.count = 0; this.beams.count = 0; this.seekerMesh.count = 0; this.lockWarn = 0 }
  shift(dx: number, dz: number): void {
    for (const d of this.list) if (d.alive) { d.pos.x += dx; d.pos.z += dz; d.prev.x += dx; d.prev.z += dz }
    for (const m of this.seekers) if (m.on) { m.pos.x += dx; m.pos.z += dz; m.prev.x += dx; m.prev.z += dz }
  }
}

/** Swing unit vector fwd toward want by at most maxTurn (rad); ang is the angle between them. A true
 *  rotation: lerping two near-opposite vectors barely turned at all — a Dart just past you flew on
 *  for seconds before it began to come round. Dead astern it turns level, about the world's up. */
/** Merge non-indexed position-only geometries. */
/** The dart's model (before DART.scale; nose +z, up +y, span ±6.6, length ~10): position, color and aGlow (1 on the
 *  running lights), non-indexed for flat shading. */
function dartGeometry(): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], glo: number[] = []
  const add = (g: THREE.BufferGeometry, c: [number, number, number], glow = 0) => {
    const gg = g.index ? g.toNonIndexed() : g, a = gg.attributes.position.array as ArrayLike<number>
    for (let k = 0; k < a.length; k += 3) { pos.push(a[k], a[k + 1], a[k + 2]); col.push(c[0], c[1], c[2]); glo.push(glow) }
  }
  // A flat polygon (x, z pairs, convex, either winding) with thickness t, its middle at height y: a prism.
  const prism = (poly: number[][], y: number, t: number): THREE.BufferGeometry => {
    const v: number[] = [], n = poly.length, yt = y + t / 2, yb = y - t / 2
    for (let k = 1; k < n - 1; k++) {
      v.push(poly[0][0], yt, poly[0][1], poly[k][0], yt, poly[k][1], poly[k + 1][0], yt, poly[k + 1][1])
      v.push(poly[0][0], yb, poly[0][1], poly[k + 1][0], yb, poly[k + 1][1], poly[k][0], yb, poly[k][1])
    }
    for (let k = 0; k < n; k++) {
      const [ax, az] = poly[k], [bx, bz] = poly[(k + 1) % n]
      v.push(ax, yt, az, bx, yt, bz, bx, yb, bz, ax, yt, az, bx, yb, bz, ax, yb, az)
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); return g
  }
  // (A light gunmetal hull, darker wings: in a dark hull the dusk and the neon read only as a red silhouette.)
  const BODY: [number, number, number] = [0.52, 0.54, 0.58], DARK: [number, number, number] = [0.3, 0.32, 0.36]
  const GLASS: [number, number, number] = [0.025, 0.03, 0.045], RED: [number, number, number] = [1.0, 0.16, 0.06]
  // The fuselage: lathed, eight-sided, a little flattened; nose at +z.
  const prof = [[0, 5.2], [0.3, 4.5], [0.75, 3.0], [1.0, 1.2], [1.08, -1.4], [0.95, -3.5], [0.8, -4.5]].map(([r, y]) => new THREE.Vector2(r, y))
  const fus = new THREE.LatheGeometry(prof, 8).rotateX(Math.PI / 2).scale(1, 0.78, 1)
  add(fus, BODY)
  // The canopy: a dark half-dome on its back, forward.
  add(new THREE.SphereGeometry(0.62, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.8, 0.62, 1.9).translate(0, 0.5, 1.7), GLASS)
  for (const s of [-1, 1]) {
    // A wing: swept, its tip clipped, 0.3 thick.
    add(prism([[s * 0.8, 2.0], [s * 6.6, -2.9], [s * 6.3, -3.7], [s * 0.8, -3.5]], -0.15, 0.3), DARK)
    // Its running light: a thin red strip along the leading edge, on top.
    add(prism([[s * 1.4, 1.35], [s * 6.2, -2.55], [s * 6.0, -2.95], [s * 1.4, 0.85]], 0.03, 0.06), RED, 1)
    // A fin, canted out 18°: built flat, stood up.
    const fin = prism([[0, -1.7], [2.5, -3.9], [2.5, -4.6], [0, -4.5]], 0, 0.18)
    fin.rotateZ(s > 0 ? Math.PI / 2 - 0.31 : -(Math.PI / 2 - 0.31)).translate(s * 0.75, 0.35, 0)
    add(fin, BODY)
  }
  // A red stripe down the spine, behind the canopy.
  add(prism([[-0.14, 0.4], [0.14, 0.4], [0.14, -3.6], [-0.14, -3.6]], 0.82, 0.05), RED, 1)
  // The nozzle.
  add(new THREE.CylinderGeometry(0.72, 0.86, 1.1, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, -4.9), [0.05, 0.05, 0.06])
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('aGlow', new THREE.Float32BufferAttribute(glo, 1))
  g.computeVertexNormals()
  return g
}

