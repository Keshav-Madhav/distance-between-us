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
const F = 24
// 0–2 pos · 3 heading · 4 bank · 5 pitch · 6–8 crashRot · 9 flags · 10 speed · 11 boost · 12 throttle · 13 crashT ·
// 14 crashSev · 15 hull · 16–18 vel · 19 drift · 20 ghost · 21 wake · 22 brake · 23 spare
const FL_CRASH = 1, FL_DEAD = 2, FL_BURN = 4, FL_DRIFT = 8, FL_AIR = 16

export interface ReplayEvent { step: number; ri: number; kind: 'crash' | 'bounce'; a: number[] }

export class ReplayBuffer {
  readonly len = Math.round(REPLAY_SECS / STEP)
  private data = new Float32Array(0)
  private n = 0
  /** Next slot to write; how many steps held; the absolute step number of the next write. */
  private head = 0
  count = 0
  stepNo = 0
  events: ReplayEvent[] = []

  reset(racers: number): void {
    this.n = racers
    if (this.data.length !== this.len * racers * F) this.data = new Float32Array(this.len * racers * F)
    this.head = 0; this.count = 0; this.stepNo = 0; this.events.length = 0
  }
  record(ps: readonly Player[]): void {
    if (ps.length !== this.n) return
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
  apply(ri: number, s: number, p: Player): void {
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
  }
}

/** The replay's cameras. Each holds a shot a few seconds; C picks the next. */
export type ShotKind = 'chase' | 'trackside' | 'drone' | 'side' | 'wide'
export const SHOTS: ShotKind[] = ['chase', 'trackside', 'drone', 'side']

export class ReplayCam {
  kind: ShotKind = 'chase'
  t = 0
  /** Auto: cut to the next shot every few seconds. */
  auto = true
  private pos = new THREE.Vector3()
  private look = new THREE.Vector3()
  private fix = new THREE.Vector3()
  private fresh = true
  private m = new THREE.Matrix4()
  private q = new THREE.Quaternion()
  private up = new THREE.Vector3(0, 1, 0)
  private spin = Math.random() * 6.283
  private wideAt = new THREE.Vector3()
  private wideH = 0
  /** A wide shot of a crash about to happen at `at`, from `camPos` (the replay's director picks it: src/main.ts). */
  wide(at: THREE.Vector3, camPos: THREE.Vector3, H: number): void {
    this.kind = 'wide'; this.t = 0; this.fresh = true; this.fix.copy(camPos); this.wideAt.copy(at); this.wideH = H
  }
  cut(kind?: ShotKind): void {
    this.kind = kind ?? SHOTS[(SHOTS.indexOf(this.kind) + 1) % SHOTS.length]
    this.t = 0; this.fresh = true
  }
  /** Place the camera on `subj` (its place now, its velocity, and where it will be `ahead` from now). */
  /** Seconds the subject has been hidden from a trackside camera. */
  private hid = 0
  update(dt: number, cam: THREE.PerspectiveCamera, subj: THREE.Vector3, vel: THREE.Vector3, ahead: THREE.Vector3, ground: (x: number, z: number) => number,
    clear?: (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => boolean): void {
    this.t += dt
    if (this.t > (this.kind === 'wide' ? 4.5 : 1e9) || (this.auto && this.kind !== 'wide' && this.t > (this.kind === 'trackside' ? 4.5 : 3.5))) this.cut()
    const sp = Math.hypot(vel.x, vel.z) || 1, fx = vel.x / sp, fz = vel.z / sp, rx = -fz, rz = fx
    const k = this.fresh ? 1 : 1 - Math.exp(-dt * 6)
    if (this.kind === 'chase') {
      this.pos.set(subj.x - fx * 26, subj.y + 7, subj.z - fz * 26)
      this.look.set(subj.x + fx * 30, subj.y + 2, subj.z + fz * 30)
    } else if (this.kind === 'side') {
      this.pos.set(subj.x + rx * 22 - fx * 4, subj.y + 3, subj.z + rz * 22 - fz * 4)
      this.look.set(subj.x + fx * 6, subj.y + 1.5, subj.z + fz * 6)
    } else if (this.kind === 'drone') {
      this.spin += dt * 0.35
      const r = 70
      this.pos.set(subj.x + Math.cos(this.spin) * r, subj.y + 38, subj.z + Math.sin(this.spin) * r)
      this.look.copy(subj)
    } else if (this.kind === 'wide') {
      this.pos.copy(this.fix)
      this.look.copy(this.wideAt).lerp(subj, 0.22); this.look.y += (60 + 160 * this.wideH) * Math.min(1, this.t / 1.5)
    } else {
      // Trackside: a fixed camera ahead on its path, a little off it, panning as it goes by; moved on once it's past.
      // (Its subject lost — behind a tower, a spire, or a dot 1.4 km off — the shot moves on: a frame of a tower and no ship
      //  was the art critic's. Nearer re-placing, and a place that sees both the ship and where it's going.)
      if (clear && !this.fresh) this.hid = clear(this.fix.x, this.fix.y, this.fix.z, subj.x, subj.y + 2, subj.z) ? 0 : this.hid + dt
      if (this.fresh || this.hid > 0.35 || this.fix.distanceToSquared(subj) > 750 * 750 || ((subj.x - this.fix.x) * fx + (subj.z - this.fix.z) * fz > 400)) {
        let ok = false
        for (const [lat, up] of [[70, 14], [-70, 14], [140, 30], [-140, 30], [60, 60]]) {
          const x = ahead.x + rx * lat, z = ahead.z + rz * lat, y = ground(x, z) + up
          if (!clear || (clear(x, y, z, subj.x, subj.y + 2, subj.z) && clear(x, y, z, ahead.x, ahead.y + 2, ahead.z))) { this.fix.set(x, y, z); ok = true; break }
        }
        if (!ok) { this.cut('chase'); return this.update(0, cam, subj, vel, ahead, ground, clear) }
        this.fresh = true; this.hid = 0
      }
      this.pos.copy(this.fix)
      this.look.copy(subj)
    }
    this.pos.y = Math.max(this.pos.y, ground(this.pos.x, this.pos.z) + 3)
    if (this.fresh || this.kind === 'trackside' || this.kind === 'wide') cam.position.copy(this.pos)
    else cam.position.lerp(this.pos, k)
    this.m.lookAt(cam.position, this.look, this.up); this.q.setFromRotationMatrix(this.m)
    if (this.fresh) cam.quaternion.copy(this.q); else cam.quaternion.slerp(this.q, this.kind === 'trackside' ? 1 : this.kind === 'wide' ? 1 - Math.exp(-dt * 3) : k)
    this.fresh = false
  }
}
