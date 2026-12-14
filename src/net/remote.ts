// A craft over the network: its state packed into 64 bytes (sent ~30 times a second on the unreliable channel), and
// a puppet driven from the latest one. On a LAN the newest state is a few ms old; it is carried forward along its
// velocity to this machine's race time, and a correction is eased in over ~0.15 s instead of jumping (no pops).
import * as THREE from 'three'
import type { Player } from '../player'

export const SNAP_BYTES = 64
/** Packet kinds (byte 0). */
export const PK_CRAFT = 1
/** The star system (FREE ROAM in space): positions are 10¹⁰ m from the star — float32 lost ~2 km there; float64. */
export const PK_SYS = 2

const F_BURN = 1, F_DRIFT = 2, F_AIR = 4, F_DEAD = 8, F_CRASH = 16, F_GHOST = 32, F_FIN = 64, F_WAIT = 128

export interface CraftWire {
  slot: number
  race: number
  /** Sender's race time (s): −countdown on the grid, the race clock after GO. */
  t: number
  x: number; y: number; z: number
  vx: number; vy: number; vz: number
  heading: number; bank: number; pitch: number
  speed: number
  flags: number
  hull: number
  throttle: number; boost: number; drift: number
  passed: number; next: number; idx: number
  finishTime: number
  /** Flying (HUNT, FREE ROAM in the air, an ORBIT race): heading, pitch and bank are the flight craft's whole attitude
   *  (three.js Euler, YXZ) — loops and rolls. (Before, a flying friend went out flat: heading only.) */
  fly: boolean
}
const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v1 = new THREE.Vector3()

/** Write one craft at `off` in `dv` (64 bytes). */
/** (`ox`, `oz`: subtracted from the position — FREE ROAM's world shift, so what goes out is the absolute place.) */
export function packCraft(dv: DataView, off: number, slot: number, race: number, t: number, p: Player, r: { passed: number; next: number; idx: number; finished: boolean; finishTime: number; waitRepair?: boolean }, ox = 0, oz = 0, att?: THREE.Quaternion): void {
  dv.setUint8(off, PK_CRAFT)
  dv.setUint8(off + 1, slot)
  dv.setUint16(off + 2, race & 0xffff, true)
  dv.setFloat32(off + 4, t, true)
  dv.setFloat32(off + 8, p.pos.x - ox, true); dv.setFloat32(off + 12, p.pos.y, true); dv.setFloat32(off + 16, p.pos.z - oz, true)
  dv.setFloat32(off + 20, p.vel.x, true); dv.setFloat32(off + 24, p.vel.y, true); dv.setFloat32(off + 28, p.vel.z, true)
  if (att) _e.setFromQuaternion(att, 'YXZ')
  dv.setFloat32(off + 32, att ? _e.y : p.heading, true)
  dv.setInt16(off + 36, Math.round(Math.max(-3.2, Math.min(3.2, att ? _e.z : p.bank)) * 10000), true)
  dv.setInt16(off + 38, Math.round(Math.max(-3.2, Math.min(3.2, att ? _e.x : p.pitch)) * 10000), true)
  dv.setFloat32(off + 40, p.speed, true)
  const f = (p.burning ? F_BURN : 0) | (p.drifting ? F_DRIFT : 0) | (p.airborne ? F_AIR : 0) | (p.dead ? F_DEAD : 0) | (p.crashing ? F_CRASH : 0) | (p.ghost > 0 ? F_GHOST : 0) | (r.finished ? F_FIN : 0) | (r.waitRepair ? F_WAIT : 0)
  dv.setUint8(off + 44, f)
  dv.setUint8(off + 45, Math.max(0, Math.min(255, Math.round(p.hull * 2.55))))
  dv.setUint8(off + 46, Math.round(Math.max(0, Math.min(1, p.throttle)) * 255))
  dv.setUint8(off + 47, Math.round(Math.max(0, Math.min(1, p.boost)) * 255))
  dv.setUint8(off + 48, Math.round(Math.max(0, Math.min(1, p.drift)) * 255))
  dv.setUint8(off + 49, att ? 1 : 0)
  dv.setUint16(off + 50, r.passed, true)
  dv.setUint16(off + 52, r.next, true)
  dv.setUint32(off + 54, r.idx, true)
  dv.setFloat32(off + 58, r.finishTime, true)
  dv.setUint16(off + 62, 0, true)
}

export function readCraft(dv: DataView, off: number): CraftWire {
  return {
    slot: dv.getUint8(off + 1), race: dv.getUint16(off + 2, true), t: dv.getFloat32(off + 4, true),
    x: dv.getFloat32(off + 8, true), y: dv.getFloat32(off + 12, true), z: dv.getFloat32(off + 16, true),
    vx: dv.getFloat32(off + 20, true), vy: dv.getFloat32(off + 24, true), vz: dv.getFloat32(off + 28, true),
    heading: dv.getFloat32(off + 32, true), bank: dv.getInt16(off + 36, true) / 10000, pitch: dv.getInt16(off + 38, true) / 10000,
    speed: dv.getFloat32(off + 40, true), flags: dv.getUint8(off + 44), hull: dv.getUint8(off + 45) / 2.55,
    throttle: dv.getUint8(off + 46) / 255, boost: dv.getUint8(off + 47) / 255, drift: dv.getUint8(off + 48) / 255,
    passed: dv.getUint16(off + 50, true), next: dv.getUint16(off + 52, true), idx: dv.getUint32(off + 54, true),
    finishTime: dv.getFloat32(off + 58, true), fly: (dv.getUint8(off + 49) & 1) === 1,
  }
}

/** A craft in the star system: its place from the star in float64 (the rest as PK_CRAFT, fewer fields). */
export function packSys(dv: DataView, off: number, slot: number, race: number, t: number, x: number, y: number, z: number, p: Player, att?: THREE.Quaternion): void {
  dv.setUint8(off, PK_SYS); dv.setUint8(off + 1, slot); dv.setUint16(off + 2, race & 0xffff, true); dv.setFloat32(off + 4, t, true)
  dv.setFloat64(off + 8, x, true); dv.setFloat64(off + 16, y, true); dv.setFloat64(off + 24, z, true)
  dv.setFloat32(off + 32, p.vel.x, true); dv.setFloat32(off + 36, p.vel.y, true); dv.setFloat32(off + 40, p.vel.z, true)
  if (att) _e.setFromQuaternion(att, 'YXZ')
  dv.setFloat32(off + 44, att ? _e.y : p.heading, true)
  dv.setInt16(off + 48, Math.round(Math.max(-3.2, Math.min(3.2, att ? _e.z : p.bank)) * 10000), true)
  dv.setInt16(off + 50, Math.round(Math.max(-3.2, Math.min(3.2, att ? _e.x : p.pitch)) * 10000), true)
  dv.setFloat32(off + 52, p.speed, true)
  dv.setUint8(off + 56, (p.burning ? F_BURN : 0) | (p.dead ? F_DEAD : 0) | (p.crashing ? F_CRASH : 0))
  dv.setUint8(off + 57, Math.round(Math.max(0, Math.min(1, p.throttle)) * 255))
  dv.setUint8(off + 58, Math.round(Math.max(0, Math.min(1, p.boost)) * 255))
  dv.setUint8(off + 59, att ? 1 : 0)
}
export function readSys(dv: DataView, off: number): CraftWire {
  return {
    slot: dv.getUint8(off + 1), race: dv.getUint16(off + 2, true), t: dv.getFloat32(off + 4, true),
    x: dv.getFloat64(off + 8, true), y: dv.getFloat64(off + 16, true), z: dv.getFloat64(off + 24, true),
    vx: dv.getFloat32(off + 32, true), vy: dv.getFloat32(off + 36, true), vz: dv.getFloat32(off + 40, true),
    heading: dv.getFloat32(off + 44, true), bank: dv.getInt16(off + 48, true) / 10000, pitch: dv.getInt16(off + 50, true) / 10000,
    speed: dv.getFloat32(off + 52, true), flags: dv.getUint8(off + 56), hull: 100,
    throttle: dv.getUint8(off + 57) / 255, boost: dv.getUint8(off + 58) / 255, drift: 0,
    passed: 0, next: 0, idx: 0, finishTime: 0, fly: (dv.getUint8(off + 59) & 1) === 1,
  }
}

const wrap = (a: number) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a }

/** A remote craft's latest state, and the eased correction its puppet still carries. */
export class NetTrack {
  last: CraftWire | null = null
  /** When it last arrived (performance.now ms): silent for 3 s = the link is gone. */
  at = 0
  /** The puppet's offset from where the state says it is (m / rad), easing to zero. */
  private ox = 0; private oy = 0; private oz = 0; private oh = 0
  private placed = false
  private fx = NaN; private fy = NaN; private fz = NaN
  /** Its acceleration, from the last two states' velocities (m/s², smoothed and capped): the forward guess curves with
   *  the craft instead of running straight off every corner. */
  private ax = 0; private ay = 0; private az = 0
  /** How fast the gap itself is closing (m/s): the gap is a critically damped spring, so a correction eases in and out
   *  — an exponential set off at full speed the instant a state arrived, a jolt every time (the rubber band). */
  private vx = 0; private vy = 0; private vz = 0
  /** Turn, roll and pitch rates from the last two states (rad/s), and the angle gaps with their own springs: set straight
   *  from each 30 Hz state, the puppet's roll moved in steps (measured 40× the real craft's step-to-step change) and its
   *  heading trailed the turn by ~5°. */
  private hr = 0; private br = 0; private pr = 0
  /** The ground under the newest state (m), and for which state. */
  private gw = 0; private gwFor: CraftWire | null = null
  private ohv = 0; private ob = 0; private obv = 0; private op = 0; private opv = 0
  /** Flying: the attitude it's eased toward, and its spin from the last two states (rad/s, world axis × rate). */
  private qW = new THREE.Quaternion(); private spin = new THREE.Vector3(); private qHas = false

  feed(w: CraftWire): void {
    const o = this.last
    if (o && w.race === o.race && w.t < o.t) return // (out of order: older than what we have)
    if (o && w.race === o.race) {
      const h = w.t - o.t
      if (h > 0.01 && h < 0.25) {
        let gx = (w.vx - o.vx) / h, gy = (w.vy - o.vy) / h, gz = (w.vz - o.vz) / h
        const m = Math.hypot(gx, gy, gz), cap = 900
        if (m > cap) { gx *= cap / m; gy *= cap / m; gz *= cap / m }
        this.ax += (gx - this.ax) * 0.5; this.ay += (gy - this.ay) * 0.5; this.az += (gz - this.az) * 0.5
        const cl = (x: number, m: number) => Math.max(-m, Math.min(m, x))
        this.hr += (cl(wrap(w.heading - o.heading) / h, 6) - this.hr) * 0.5
        this.br += (cl(wrap(w.bank - o.bank) / h, 8) - this.br) * 0.5
        this.pr += (cl(wrap(w.pitch - o.pitch) / h, 8) - this.pr) * 0.5
        // (Flying: the spin from the two attitudes as quaternions — Euler rates blow up through the vertical of a loop.)
        if (w.fly && o.fly) {
          _q1.setFromEuler(_e.set(o.pitch, o.heading, o.bank, 'YXZ')); _q2.setFromEuler(_e.set(w.pitch, w.heading, w.bank, 'YXZ'))
          _q2.multiply(_q1.invert())
          if (_q2.w < 0) { _q2.x = -_q2.x; _q2.y = -_q2.y; _q2.z = -_q2.z; _q2.w = -_q2.w }
          const sn = Math.hypot(_q2.x, _q2.y, _q2.z), ang = 2 * Math.atan2(sn, _q2.w), rate = Math.min(6, ang / h)
          _v1.set(_q2.x, _q2.y, _q2.z).multiplyScalar(sn > 1e-9 ? rate / sn : 0)
          this.spin.lerp(_v1, 0.5)
        }
      }
    } else { this.ax = this.ay = this.az = 0; this.hr = this.br = this.pr = 0; this.spin.set(0, 0, 0) }
    if (!w.fly) this.spin.set(0, 0, 0)
    this.last = w
    this.at = performance.now()
  }
  stale(): boolean { return !this.last || performance.now() - this.at > 3000 }

  /** Drive the puppet to this machine's race time `t` (s, same scale as the sender's). (`sx`, `sz`: this machine's
   *  FREE ROAM world shift, added to the absolute place.) */
  apply(p: Player, t: number, dt: number, sx = 0, sz = 0, sy = 0): void {
    const w = this.last
    if (!w) return
    // (This machine's frame moved — FREE ROAM's world shift, the star system's anchor riding with you: the puppet moves
    //  with it first, so the easing below sees only the puppet's own motion, not ours.)
    if (this.placed && !Number.isNaN(this.fx)) {
      const dx = sx - this.fx, dy = sy - this.fy, dz = sz - this.fz
      if (dx || dy || dz) { p.pos.x += dx; p.pos.y += dy; p.pos.z += dz; p.prev.x += dx; p.prev.y += dy; p.prev.z += dz }
    }
    this.fx = sx; this.fy = sy; this.fz = sz
    // Carried forward along its motion and its turn — at most 0.4 s (a longer gap is a stall, not latency; the host
    // relays a friend over 15 km away every 8th tick, 264 ms: capped at 0.25 s, such a puppet stopped dead each time).
    const ahead = Math.max(-0.05, Math.min(0.4, t - w.t)), ha = 0.5 * Math.max(0, ahead) * Math.max(0, ahead)
    const tx = w.x + sx + w.vx * ahead + this.ax * ha, tz = w.z + sz + w.vz * ahead + this.az * ha
    const ty = w.y + sy + w.vy * ahead + this.ay * ha
    // On the ground the height is eased as height over the ground, and put over the ground where the puppet is drawn:
    // carried along its climb, a friend sank into crests and floated off dips (AVALANCHE: p95 9–12 m off at 40 ms Wi-Fi).
    const grounded = !w.fly && !(w.flags & (F_AIR | F_CRASH | F_DEAD))
    let hovT = 0
    if (grounded) {
      if (this.gwFor !== w) { this.gwFor = w; this.gw = p.ground(w.x + sx, w.z + sz) }
      hovT = w.y + sy - this.gw
    }
    p.prev.copy(p.pos); p.prevHeading = p.heading; p.prevBank = p.bank; p.prevPitch = p.pitch
    // (Angles carried forward too, but less far: a turn's rate changes faster than a speed.)
    const ra = Math.max(0, Math.min(0.15, ahead))
    const th = wrap(w.heading + this.hr * ra), tb = wrap(w.bank + this.br * ra), tp = wrap(w.pitch + this.pr * ra)
    let snap = false
    if (!this.placed) { this.placed = true; this.ox = this.oy = this.oz = this.oh = 0; this.vx = this.vy = this.vz = 0; this.zeroAngles(); snap = true }
    else {
      // Where the puppet would be moving on its old course, against where the newest state puts it: the gap is eased.
      const px = p.pos.x + p.vel.x * dt, py = p.pos.y + p.vel.y * dt, pz = p.pos.z + p.vel.z * dt
      this.ox = px - tx; this.oz = pz - tz
      this.oy = grounded ? p.pos.y - p.ground(p.pos.x, p.pos.z) - hovT : py - ty
      this.oh = wrap(p.heading + this.hr * dt - th); this.ob = wrap(p.bank + this.br * dt - tb); this.op = wrap(p.pitch + this.pr * dt - tp)
      // (A teleport — respawn, back to the gate, a new race: snap.)
      if (this.ox * this.ox + this.oz * this.oz > 400 * 400) { this.ox = this.oy = this.oz = this.oh = 0; this.vx = this.vy = this.vz = 0; this.zeroAngles(); snap = true }
    }
    // The gap closes as a critically damped spring (ω 18/s: most of it in ~0.15 s, no overshoot, no jolt at the start; tuned on mpsmooth.mjs — 9 laggy, 22 jolty).
    // (Closed by an exponential over 0.06 s, every correction was a lurch: puppets measured at 3–4× the acceleration any
    //  craft really has — the rubber-banding players see; tools/netlab/mpsmooth.mjs.)
    const W = (globalThis as { __netW?: number }).__netW ?? 18, w2 = W * W, w2d = 2 * W
    this.vx += (-w2 * this.ox - w2d * this.vx) * dt; this.ox += this.vx * dt
    this.vy += (-w2 * this.oy - w2d * this.vy) * dt; this.oy += this.vy * dt
    this.vz += (-w2 * this.oz - w2d * this.vz) * dt; this.oz += this.vz * dt
    // The angles: the same spring, a little stiffer (a late turn reads worse than a small wobble).
    const A = W * 1.2, a2 = A * A, a2d = 2 * A
    this.ohv += (-a2 * this.oh - a2d * this.ohv) * dt; this.oh += this.ohv * dt
    this.obv += (-a2 * this.ob - a2d * this.obv) * dt; this.ob += this.obv * dt
    this.opv += (-a2 * this.op - a2d * this.opv) * dt; this.op += this.opv * dt
    p.pos.set(tx + this.ox, 0, tz + this.oz)
    p.pos.y = grounded ? p.ground(p.pos.x, p.pos.z) + hovT + this.oy : ty + this.oy
    if (snap) p.prev.copy(p.pos)
    p.vel.set(w.vx + this.ax * Math.max(0, ahead), w.vy + this.ay * Math.max(0, ahead), w.vz + this.az * Math.max(0, ahead))
    p.heading = wrap(th + this.oh)
    p.bank = wrap(tb + this.ob); p.pitch = wrap(tp + this.op)
    if (w.fly) {
      // The attitude: the newest, turned on by its spin for the time it's carried forward, eased into (~40 ms).
      this.qW.setFromEuler(_e.set(w.pitch, w.heading, w.bank, 'YXZ'))
      const sl = this.spin.length() * ra
      if (sl > 1e-6) this.qW.premultiply(_q1.setFromAxisAngle(_v1.copy(this.spin).normalize(), sl))
      if (!p.flyQ || !p.flyPrevQ) { p.flyQ = this.qW.clone(); p.flyPrevQ = this.qW.clone() }
      p.flyPrevQ.copy(p.flyQ)
      if (!this.qHas) { p.flyQ.copy(this.qW); p.flyPrevQ.copy(this.qW); this.qHas = true }
      else p.flyQ.slerp(this.qW, 1 - Math.exp(-dt / 0.04))
      // (The body takes no pitch or bank of its own: the whole attitude is on the root.)
      p.bank = p.pitch = p.prevBank = p.prevPitch = 0; this.ob = this.obv = this.op = this.opv = 0
    } else if (p.flyQ) { p.flyQ = p.flyPrevQ = null; this.qHas = false }
    p.speed = w.speed
    if (p.flyQ) { p.fwd.set(0, 0, 1).applyQuaternion(p.flyQ); p.right.set(-1, 0, 0).applyQuaternion(p.flyQ) }
    else { p.fwd.set(Math.sin(p.heading), 0, Math.cos(p.heading)); p.right.set(-Math.cos(p.heading), 0, Math.sin(p.heading)) }
    p.burning = !!(w.flags & F_BURN); p.drifting = !!(w.flags & F_DRIFT); p.airborne = !!(w.flags & F_AIR)
    p.dead = !!(w.flags & F_DEAD); p.crashing = !!(w.flags & F_CRASH); p.ghost = w.flags & F_GHOST ? 1 : 0
    p.hull = w.hull; p.throttle = w.throttle; p.boost = w.boost; p.drift = w.drift
  }
  private zeroAngles(): void { this.oh = this.ohv = this.ob = this.obv = this.op = this.opv = 0 }
  reset(): void { this.qHas = false; this.spin.set(0, 0, 0); this.last = null; this.placed = false; this.fx = this.fy = this.fz = NaN; this.ax = this.ay = this.az = 0; this.hr = this.br = this.pr = 0; this.zeroAngles() }
  finished(): boolean { return !!this.last && !!(this.last.flags & F_FIN) }
  waiting(): boolean { return !!this.last && !!(this.last.flags & F_WAIT) }
}
