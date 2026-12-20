// Instant replay (T in a race): the last seconds, recorded every simulation step — each racer's place, attitude and
// state — and the crashes and bounces as events. Played back by setting the racers' visual state from the record (the
// race itself held still), the crashes' fire set off again at their moments, through cinematic cameras; then the race is
// put back exactly as it was. (Not a re-simulation: the world's own changes — a spire broken, a crater — are not in a
// savestate, and a re-run that met them already broken went differently.)
// The user, 2026-12-14, picked "instant replay + clips" from the fun slate.
import * as THREE from 'three'
import type { Player } from './player'

export const REPLAY_SECS = 12
const STEP = 1 / 60
/** Floats a racer a step. */
const F = 29
// 0–2 pos · 3 heading · 4 bank · 5 pitch · 6–8 crashRot · 9 flags · 10 speed · 11 boost · 12 throttle · 13 crashT ·
// 14 crashSev · 15 hull · 16–18 vel · 19 drift · 20 ghost · 21 wake · 22 brake · 23 spare · 24–27 the flight's attitude
// (FREE ROAM in the air: the craft is posed by it, not by heading/bank/pitch) · 28 flying (1) or not
const FL_CRASH = 1, FL_DEAD = 2, FL_BURN = 4, FL_DRIFT = 8, FL_AIR = 16

/** `wx`: a weather event's strike / bomb / meteor set off (a[0] its kind, the rest its data — src/events.ts onSpawn). */
export interface ReplayEvent { step: number; ri: number; kind: 'crash' | 'bounce' | 'wx'; a: number[] }

export class ReplayBuffer {
  readonly len = Math.round(REPLAY_SECS / STEP)
  private data = new Float32Array(0)
  private n = 0
  /** Next slot to write; how many steps held; the absolute step number of the next write. */
  private head = 0
  count = 0
  stepNo = 0
  events: ReplayEvent[] = []

  /** Per step: where the weather event's centre stands (FREE ROAM — a sandstorm's front moves). */
  private ext = new Float32Array(0)
  /** Per step: a mode's own state, `B` floats (HUNT: everything combat draws — src/combat.ts capture). */
  private bl = new Float32Array(0)
  private B = 0
  reset(racers: number, blob = 0): void {
    this.n = racers; this.B = blob
    if (this.bl.length !== this.len * blob) this.bl = new Float32Array(this.len * blob)
    if (this.data.length !== this.len * racers * F) this.data = new Float32Array(this.len * racers * F)
    if (this.ext.length !== this.len * 2) this.ext = new Float32Array(this.len * 2)
    this.head = 0; this.count = 0; this.stepNo = 0; this.events.length = 0
  }
  /** `fly(i)`: racer i's flight attitude when it's flying (FREE ROAM in the air), else null. `ev`: the event's centre. */
  record(ps: readonly Player[], fly?: (i: number) => THREE.Quaternion | null, evX = 0, evZ = 0, blob?: (o: Float32Array, k: number) => void): void {
    if (ps.length !== this.n) return
    this.ext[this.head * 2] = evX; this.ext[this.head * 2 + 1] = evZ
    if (this.B && blob) blob(this.bl, this.head * this.B)
    const d = this.data, base = this.head * this.n * F
    for (let i = 0; i < this.n; i++) {
      const p = ps[i], o = base + i * F
      d[o] = p.pos.x; d[o + 1] = p.pos.y; d[o + 2] = p.pos.z
      d[o + 3] = p.heading; d[o + 4] = p.bank; d[o + 5] = p.pitch
      d[o + 6] = p.crashRot.x; d[o + 7] = p.crashRot.y; d[o + 8] = p.crashRot.z
      d[o + 9] = (p.crashing ? FL_CRASH : 0) | (p.dead ? FL_DEAD : 0) | (p.burning ? FL_BURN : 0) | (p.drifting ? FL_DRIFT : 0) | (p.airborne ? FL_AIR : 0)
      d[o + 10] = p.speed; d[o + 11] = p.boost; d[o + 12] = p.throttle
      d[o + 13] = p.crashT; d[o + 14] = p.crashSev; d[o + 15] = p.hull
      d[o + 16] = p.vel.x; d[o + 17] = p.vel.y; d[o + 18] = p.vel.z
      d[o + 19] = p.drift; d[o + 20] = p.ghost; d[o + 21] = p.wake; d[o + 22] = p.brake
      const q = fly?.(i)
      if (q) { d[o + 24] = q.x; d[o + 25] = q.y; d[o + 26] = q.z; d[o + 27] = q.w; d[o + 28] = 1 } else d[o + 28] = 0
    }
    this.head = (this.head + 1) % this.len
    this.count = Math.min(this.count + 1, this.len)
    this.stepNo++
    const oldest = this.stepNo - this.count
    while (this.events.length && this.events[0].step < oldest) this.events.shift()
  }
  event(ri: number, kind: ReplayEvent['kind'], a: number[]): void { this.events.push({ step: this.stepNo, ri, kind, a }) }

  /** The absolute step number of the oldest held. */
  oldest(): number { return this.stepNo - this.count }
  private slot(abs: number): number {
    const k = Math.max(0, Math.min(this.count - 1, abs - this.oldest()))
    return (this.head - this.count + k + this.len * 2) % this.len
  }
  /** Racer `ri` at absolute step `s` (fractional): its place into `out`, (and with `p`) its whole visual state. */
  pos(ri: number, s: number, out: THREE.Vector3): THREE.Vector3 {
    const s0 = Math.floor(s), f = s - s0, a = this.slot(s0) * this.n * F + ri * F, b = this.slot(s0 + 1) * this.n * F + ri * F, d = this.data
    return out.set(d[a] + (d[b] - d[a]) * f, d[a + 1] + (d[b + 1] - d[a + 1]) * f, d[a + 2] + (d[b + 2] - d[a + 2]) * f)
  }
  /** The weather event's centre at step `s` into `out` (x, z). */
  evAt(s: number, out: { x: number; z: number }): void {
    const s0 = Math.floor(s), f = s - s0, a = this.slot(s0) * 2, b = this.slot(s0 + 1) * 2
    out.x = this.ext[a] + (this.ext[b] - this.ext[a]) * f; out.z = this.ext[a + 1] + (this.ext[b + 1] - this.ext[a + 1]) * f
  }
  /** The mode's own state at step `s` (the nearest held): `fn` reads it from `o` at `k`. */
  blobAt(s: number, fn: (o: Float32Array, k: number) => void): void { if (this.B) fn(this.bl, this.slot(Math.round(s)) * this.B) }
  /** The world moved under everything (FREE ROAM's rebase): every place held moves with it (`blobShift`: the mode's). */
  shift(dx: number, dz: number, blobShift?: (o: Float32Array, k: number, n: number, dx: number, dz: number) => void): void {
    if (this.B && blobShift) for (let k = 0; k < this.len; k++) blobShift(this.bl, k * this.B, this.B, dx, dz)
    const d = this.data
    for (let k = 0; k < this.len * this.n; k++) { d[k * F] += dx; d[k * F + 2] += dz }
    for (let k = 0; k < this.len; k++) { this.ext[k * 2] += dx; this.ext[k * 2 + 1] += dz }
    for (const e of this.events) {
      if (e.kind === 'crash') { e.a[2] += dx; e.a[4] += dz }
      else if (e.kind === 'wx') { if (e.a[0] === 1) { e.a[1] += dx; e.a[2] += dz } else { e.a[1] += dx; e.a[3] += dz } }
    }
  }
  /** Racer `ri`'s whole visual state at step `s`; flying, its attitude into `q` (returns whether it was flying). */
  apply(ri: number, s: number, p: Player, q?: THREE.Quaternion): boolean {
    const s0 = Math.floor(s), f = s - s0, d = this.data
    const a = this.slot(s0) * this.n * F + ri * F, b = this.slot(s0 + 1) * this.n * F + ri * F
    const L = (k: number) => d[a + k] + (d[b + k] - d[a + k]) * f
    const W = (k: number) => { let x = d[b + k] - d[a + k]; x = Math.atan2(Math.sin(x), Math.cos(x)); return d[a + k] + x * f }
    // (A jump — a respawn, back to the line: no sweep across the map between.)
    const jump = (d[b] - d[a]) ** 2 + (d[b + 2] - d[a + 2]) ** 2 > 400 * 400
    const k = jump ? (f < 0.5 ? a : b) : -1
    p.pos.set(k >= 0 ? d[k] : L(0), k >= 0 ? d[k + 1] : L(1), k >= 0 ? d[k + 2] : L(2))
    p.prev.copy(p.pos)
    p.heading = p.prevHeading = W(3); p.bank = p.prevBank = L(4); p.pitch = p.prevPitch = L(5)
    p.crashRot.set(W(6), W(7), W(8))
    const fl = d[(f < 0.5 ? a : b) + 9]
    p.crashing = !!(fl & FL_CRASH); p.dead = !!(fl & FL_DEAD); p.burning = !!(fl & FL_BURN); p.drifting = !!(fl & FL_DRIFT); p.airborne = !!(fl & FL_AIR)
    p.speed = L(10); p.boost = L(11); p.throttle = L(12); p.crashT = L(13); p.crashSev = L(14); p.hull = L(15)
    p.vel.set(L(16), L(17), L(18)); p.drift = L(19); p.ghost = L(20); p.wake = L(21); p.brake = L(22)
    p.fwd.set(Math.sin(p.heading), 0, Math.cos(p.heading))
    p.right.set(-Math.cos(p.heading), 0, Math.sin(p.heading))
    const fa = d[a + 28] > 0.5, fb = d[b + 28] > 0.5
    if (q && (fa || fb)) {
      const qa = this.qa.set(d[a + 24], d[a + 25], d[a + 26], d[a + 27]), qb = this.qb.set(d[b + 24], d[b + 25], d[b + 26], d[b + 27])
      if (fa && fb) q.slerpQuaternions(qa, qb, f); else q.copy(fa ? qa : qb)
    }
    return f < 0.5 ? fa : fb
  }
  private qa = new THREE.Quaternion()
  private qb = new THREE.Quaternion()
}

/** The replay's cameras. Each holds a shot a few seconds; C picks the next.
 *  (Rebuilt 2026-12-16 — the user: "replay is EXTREMELY BAD". The moving shots smoothed the camera's place in the world:
 *  at Mach 5 (1.7 km/s) that trailed ~280 m behind, the ship a speck; trackside waited 2.8 km ahead — a dot, then a blur;
 *  and the race's own camera ran under it every frame. Now every moving shot rides the ship — its offset from the ship is
 *  what eases — the flyby stands just off the path under a second ahead, in slow motion as it passes.) */
export type ShotKind = 'chase' | 'low' | 'side' | 'front' | 'drone' | 'flyby' | 'wide' | 'boom'
export const SHOTS: ShotKind[] = ['chase', 'side', 'flyby', 'low', 'front', 'drone']
/** Each shot's length (s of real time; the flyby ends when the ship is past) and lens. */
const LEN: Record<ShotKind, number> = { chase: 3, low: 2.6, side: 2.8, front: 2.4, drone: 3.4, flyby: 4, wide: 4, boom: 1.5 }
const FOV: Record<ShotKind, number> = { chase: 62, low: 74, side: 52, front: 48, drone: 58, flyby: 42, wide: 50, boom: 30 }

export class ReplayCam {
  kind: ShotKind = 'chase'
  t = 0
  /** Auto: cut to the next shot every few seconds. */
  auto = true
  private off = new THREE.Vector3()
  private lookOff = new THREE.Vector3()
  private tOff = new THREE.Vector3()
  private tLook = new THREE.Vector3()
  private fix = new THREE.Vector3()
  private dir = new THREE.Vector2(0, 1)
  private fresh = true
  private m = new THREE.Matrix4()
  private q = new THREE.Quaternion()
  private up = new THREE.Vector3(0, 1, 0)
  private look = new THREE.Vector3()
  private spin = Math.random() * 6.283
  private side = 1
  private passed = -1
  private wideAt = new THREE.Vector3()
  private wideH = 0
  /** The replay's speed for this shot: the flyby slows as the ship goes by (src/main.ts replayRate). */
  slow = 1
  /** HUNT: the nearest threat (a drone in range), or null — the chase and side shots turn to keep it in frame. */
  focus: THREE.Vector3 | null = null
  private boomAt = new THREE.Vector3()
  private boomBack: ShotKind = 'chase'
  private fovT = 0
  /** Something blew up near the one followed: held where the camera is, turned to it and zoomed in (HUNT's kills), then
   *  back to the shot it was. */
  boom(at: THREE.Vector3, cam: THREE.PerspectiveCamera): void {
    if (this.kind === 'wide' || this.kind === 'boom') return
    this.boomBack = this.kind; this.kind = 'boom'; this.t = 0; this.fresh = true; this.boomAt.copy(at); this.fix.copy(cam.position)
  }
  private pend: { at: THREE.Vector3; dx: number; dz: number; H: number; t: number; hit: boolean } | null = null
  /** A crash coming: ride it in from behind (from a fixed camera at Mach 5 the ship was a streak, then a white sun), and the
   *  wide shot of the wreck and its fire ~1 s after, once the wreck has slowed by it. */
  crash(at: THREE.Vector3, dx: number, dz: number, H: number): void {
    if (this.kind !== 'chase' && this.kind !== 'low') this.cut('chase')
    this.pend = { at: at.clone(), dx, dz, H, t: 1.1, hit: false }
  }
  /** The followed ship's crash happening now: the wide shot's wait starts here (from the cue, slowed round the crash, it
   *  came at the impact itself — the riding camera should have that moment). */
  crashHit(): void { if (this.pend) this.pend.hit = true }
  /** A wide shot of a crash about to happen at `at`, going (dx, dz): from behind it and off to a side, near enough that
   *  the ship is more than a speck (placed ~1 km off by the big-wreck rule, the crash read as empty desert). */
  wide(at: THREE.Vector3, dx: number, dz: number, H: number, ground: (x: number, z: number) => number): void {
    this.kind = 'wide'; this.t = 0; this.fresh = true; this.wideAt.copy(at); this.wideH = H
    const sd = Math.random() < 0.5 ? -1 : 1, back = 260 + 480 * H, lat = 180 + 320 * H
    const x = at.x - dx * back - dz * lat * sd, z = at.z - dz * back + dx * lat * sd
    this.fix.set(x, Math.max(at.y, ground(x, z)) + 35 + 110 * H, z)
  }
  cut(kind?: ShotKind): void {
    if (kind !== 'chase' && kind !== 'low') this.pend = null
    this.kind = kind ?? SHOTS[(SHOTS.indexOf(this.kind as ShotKind) + 1) % SHOTS.length]
    this.t = 0; this.fresh = true; this.passed = -1; this.side = Math.random() < 0.5 ? -1 : 1
  }
  /** Place the camera on `subj` (its place now, its velocity, and where it will be `ahead` — ~0.4 s on). */
  update(dt: number, cam: THREE.PerspectiveCamera, subj: THREE.Vector3, vel: THREE.Vector3, ahead: THREE.Vector3, ground: (x: number, z: number) => number,
    clear?: (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => boolean): void {
    this.t += dt
    if (this.pend && this.pend.hit && (this.pend.t -= dt) <= 0) { const w = this.pend; this.pend = null; this.wide(w.at, w.dx, w.dz, w.H, ground) }
    if (this.t > LEN[this.kind] && (this.auto || this.kind === 'wide' || this.kind === 'flyby' || this.kind === 'boom')) this.cut(this.kind === 'wide' ? 'chase' : this.kind === 'boom' ? this.boomBack : undefined)
    // Its way: the velocity's, eased (a crash's tumble or a stop doesn't whip the camera round).
    const sp = Math.hypot(vel.x, vel.z)
    if (sp > 40) { const k = this.fresh ? 1 : 1 - Math.exp(-dt * 4); this.dir.x += (vel.x / sp - this.dir.x) * k; this.dir.y += (vel.z / sp - this.dir.y) * k; this.dir.normalize() }
    const fx = this.dir.x, fz = this.dir.y, rx = -fz, rz = fx, sd = this.side
    this.slow = 1
    let ride = true
    this.fovT = FOV[this.kind]
    if (this.kind === 'chase') { const cr = this.pend ? 1 : 0; this.tOff.set(-fx * (24 + 22 * cr), 6.5 + 6 * cr, -fz * (24 + 22 * cr)); this.tLook.set(fx * 40, 1.5, fz * 40) }
    else if (this.kind === 'low') { this.tOff.set(-fx * 13 + rx * 4 * sd, 1.4, -fz * 13 + rz * 4 * sd); this.tLook.set(fx * 30, 1.2, fz * 30) }
    else if (this.kind === 'side') { this.tOff.set(rx * 16 * sd + fx * 1.5, 2.2, rz * 16 * sd + fz * 1.5); this.tLook.set(fx * 2.5, 0.9, fz * 2.5) }
    else if (this.kind === 'front') { this.tOff.set(fx * 19 + rx * 5 * sd, 2.6, fz * 19 + rz * 5 * sd); this.tLook.set(0, 0.8, 0) }
    else if (this.kind === 'drone') { this.spin += dt * 0.55 * sd; this.tOff.set(Math.cos(this.spin) * 26, 9, Math.sin(this.spin) * 26); this.tLook.set(fx * 6, 0, fz * 6) }
    else if (this.kind === 'flyby') {
      // Standing just off the path under a second ahead, low; slow motion as the ship goes by; on once it's well past.
      ride = false
      // (No line-of-sight test: the one the wide shots use wants the line above the treetops all the way, and from 6 m up to
      //  a ship skimming the ground every flyby failed it and fell back to the chase.)
      if (this.fresh) { const x = ahead.x + rx * 16 * sd, z = ahead.z + rz * 16 * sd; this.fix.set(x, Math.max(ground(x, z) + 2.5, ahead.y + 1.5), z) }
      const along = (subj.x - this.fix.x) * fx + (subj.z - this.fix.z) * fz, dist = Math.hypot(subj.x - this.fix.x, subj.z - this.fix.z)
      // (Slowest at the pass itself, eased either side: the frames missed the ship — a streak far off, then only its trail.)
      this.slow = THREE.MathUtils.lerp(0.18, 1, THREE.MathUtils.smoothstep(dist, 25, 520))
      if (along > 0 && this.passed < 0) this.passed = this.t
      if (this.passed >= 0 && this.t - this.passed > 0.5) { this.cut(); return this.update(0, cam, subj, vel, ahead, ground, clear) }
      cam.position.copy(this.fix); this.look.copy(subj); this.look.y += 1
      // (A lens that keeps the ship a size in frame: at 700 m it was a dot for most of the shot — the art critic.)
      const d3 = Math.max(8, cam.position.distanceTo(subj))
      this.fovT = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(5 / d3)) / 0.13, 10, 58)
    } else if (this.kind === 'boom') {
      ride = false
      cam.position.copy(this.fix); this.look.copy(this.boomAt)
      const d3 = Math.max(10, cam.position.distanceTo(this.boomAt))
      this.fovT = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(45 / d3)) / 0.55, 8, 55)
    } else {
      ride = false
      cam.position.copy(this.fix)
      this.look.copy(subj).lerp(this.wideAt, 0.4); this.look.y += (10 + 120 * this.wideH) * Math.min(1, this.t / 1.5)
    }
    if (ride) {
      // The offset from the ship eases — never the place in the world (that trailed hundreds of metres at Mach 5).
      const k = this.fresh ? 1 : 1 - Math.exp(-dt * 5)
      this.off.lerp(this.tOff, k); this.lookOff.lerp(this.tLook, k)
      // (Pulled in to the ship where the land comes between them: hugging a canyon wall, the chase sat inside the rock.)
      let kt = 1
      for (let i = 1; i <= 6; i++) { const u = i / 6, x = subj.x + this.off.x * u, z = subj.z + this.off.z * u; if (subj.y + this.off.y * u < ground(x, z) + 1) { kt = Math.max(0.2, (i - 1) / 6); break } }
      cam.position.copy(subj).addScaledVector(this.off, kt)
      // (A little shake by speed: alongside at Mach 5 read as parked — the art critic.)
      if (this.kind !== 'drone') { const sk = 0.06 * Math.min(1, sp / 1200), tt = performance.now() * 0.001; cam.position.x += Math.sin(tt * 37.1) * sk; cam.position.y += Math.sin(tt * 43.7 + 1.3) * sk; cam.position.z += Math.sin(tt * 31.3 + 2.1) * sk }
      cam.position.y = Math.max(cam.position.y, ground(cam.position.x, cam.position.z) + 1.2)
      this.look.copy(subj).add(this.lookOff)
      // (HUNT: the threat kept in frame — the hunt replay showed only your ship, the drones red pinpricks.)
      if (this.focus && (this.kind === 'chase' || this.kind === 'side' || this.kind === 'low')) this.look.lerp(this.focus, 0.35)
    }
    const fov = this.fovT
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = this.fresh ? fov : cam.fov + (fov - cam.fov) * (1 - Math.exp(-dt * 6)); cam.updateProjectionMatrix() }
    this.m.lookAt(cam.position, this.look, this.up); this.q.setFromRotationMatrix(this.m)
    if (this.fresh || !ride) cam.quaternion.copy(this.q); else cam.quaternion.slerp(this.q, 1 - Math.exp(-dt * 10))
    this.fresh = false
  }
}
