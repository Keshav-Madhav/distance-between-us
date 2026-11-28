// Pieces torn off a ship in a crash. src/craft.ts cuts every hull into regions (the nose, each wing's tip and
// inner part, the tail); a crash takes whole regions off the hull, so its outline changes, and each comes away
// as an object of its own made of the very same triangles and materials (no new shader program: nothing
// compiles at a crash). Here they fly: the wreck's velocity and a kick outward, tumbling, slowed by the air
// harder than the wreck is, bouncing and skidding on the ground to rest, smoking while they move.
// The repair flies them home onto the hull as it is drawn (each one put back on arrival); a rival that
// respawns elsewhere has its pieces shrink away.
import * as THREE from 'three'
import { groundH } from './terrain'
import { CRAFT_LOD, PIECE, type Craft } from './craft'

/** At most this many at once (the oldest goes): each is a few draws. */
const MAX = 12
const easeIO = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _r = new THREE.Quaternion()

interface Piece {
  craft: Craft
  /** Its regions (a PIECE mask). */
  mask: number
  obj: THREE.Group
  /** Its centre in the ship's frame. */
  pivot: THREE.Vector3
  radius: number
  vel: THREE.Vector3
  /** Spin (rad/s, world axes). */
  w: THREE.Vector3
  rest: boolean
  homing: boolean
  fromP: THREE.Vector3
  fromQ: THREE.Quaternion
  delay: number
  /** Going away (s left; 0: not). */
  shrink: number
  smoke: number
  /** Cut loose for good (HUNT's craft lost): burnt, nothing to do with the hull any more, gone after `life` s. */
  loose: boolean
  life: number
}

export class HullPieces {
  readonly group = new THREE.Group()
  private readonly list: Piece[] = []
  /** Yours: never the one dropped to make room (its regions would stay gone through the repair). */
  protect: Craft | null = null
  /** Smoke from a piece on the move (main.ts puts it in the smoke pool). */
  onSmoke: ((x: number, y: number, z: number, vx: number, vz: number) => void) | null = null

  /** Pieces of `craft` still off it. */
  count(craft: Craft): number { let n = 0; for (const p of this.list) if (p.craft === craft && !p.loose) n++; return n }

  /** Tear piece `mask` (a PIECE) off `craft` as it is drawn now: away with velocity `vel` (the wreck's) and a
   *  kick of about `kick` m/s outward from the hull, tumbling. False if this hull has no such piece. */
  tear(craft: Craft, mask: number, vel: THREE.Vector3, kick: number): boolean {
    if (craft.gone & mask) return false
    return this.add(craft, mask, vel, kick, false, 0)
  }
  /** The whole ship blown apart where it is drawn now — nose, wings, tail and core, burnt — while the ship itself
   *  goes on whole (HUNT: the next craft). The pieces fly `life` s, then shrink away. */
  /** Returns the core's piece (the camera can follow it down), if the hull has one. */
  shatter(craft: Craft, vel: THREE.Vector3, kick: number, life: number): THREE.Object3D | null {
    let core: THREE.Object3D | null = null
    for (const m of [PIECE.CORE, PIECE.NOSE, PIECE.WING_L, PIECE.WING_R, PIECE.TAIL]) {
      // (The core: less kick — the heavy middle carries on the way it was going.)
      if (this.add(craft, m, vel, m === PIECE.CORE ? kick * 0.3 : kick, true, life * (0.8 + Math.random() * 0.4)) && m === PIECE.CORE) core = this.list[this.list.length - 1].obj
    }
    return core
  }
  private add(craft: Craft, mask: number, vel: THREE.Vector3, kick: number, loose: boolean, life: number): boolean {
    const made = craft.makePiece(mask, loose)
    if (!made) return false
    if (this.list.length >= MAX) {
      // The oldest that is loose or not yours. (A rival's dropped mid-flight: its hull keeps the gap until it
      // respawns, as it would anyway.)
      const i = this.list.findIndex((q) => q.loose || q.craft !== this.protect)
      if (i < 0) return false
      this.drop(i)
    }
    craft.body.updateMatrixWorld()
    craft.body.matrixWorld.decompose(_p, _q, _s)
    const obj = made.group
    obj.position.copy(made.pivot).applyMatrix4(craft.body.matrixWorld)
    obj.quaternion.copy(_q)
    // Outward: from the ship's centre through the piece's, level.
    _v.copy(made.pivot).applyQuaternion(_q)
    _v.y = 0
    const l = _v.length() || 1, out = kick * (0.6 + Math.random() * 0.8), f = 0.8 + Math.random() * 0.35
    // (Loose, in the air: it keeps the craft's climb or dive; torn off a wreck on the ground, it is thrown up.)
    const vy = loose ? vel.y * f + 4 + Math.random() * 10 : Math.max(0, vel.y) * 0.5 + 6 + Math.random() * 14
    const vel0 = new THREE.Vector3(vel.x * f + (_v.x / l) * out, vy, vel.z * f + (_v.z / l) * out)
    const w = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(4 + Math.random() * 10)
    this.list.push({ craft, mask, obj, pivot: made.pivot, radius: made.radius, vel: vel0, w, rest: false, homing: false, fromP: new THREE.Vector3(), fromQ: new THREE.Quaternion(), delay: 0, shrink: 0, smoke: 0, loose, life })
    this.group.add(obj)
    if (!loose) craft.setGone(craft.gone | mask)
    return true
  }

  /** `cam`: pieces past a wreck's detail range (1.6× the ships' far LOD) are not drawn — a few pixels each, a
   *  ship's worth of triangles and ~8 draws apiece at any range (audit, 2026-11-28). Their smoke still shows. */
  update(dt: number, cam: THREE.Vector3): void {
    const reach = CRAFT_LOD.far * 1.6
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i]
      p.obj.visible = p.obj.position.distanceToSquared(cam) < reach * reach
      if (p.homing) continue
      if (p.loose && p.shrink === 0) { p.life -= dt; if (p.life <= 0) p.shrink = 0.45 }
      if (p.shrink > 0) {
        p.shrink -= dt
        p.obj.scale.setScalar(Math.max(0.001, p.shrink / 0.45))
        if (p.shrink <= 0) this.drop(i)
        continue
      }
      if (p.rest) continue
      const v = p.vel, o = p.obj.position
      v.y -= 22 * dt
      // (Lighter than the wreck for its size: the air slows it harder — the pieces fall behind it.)
      v.multiplyScalar(1 / (1 + 3e-4 * v.length() * dt))
      o.addScaledVector(v, dt)
      const wl = p.w.length()
      if (wl > 1e-3) p.obj.quaternion.premultiply(_r.setFromAxisAngle(_v.copy(p.w).divideScalar(wl), wl * dt))
      const g = groundH(o.x, o.z) + p.radius * 0.22
      if (o.y < g) {
        o.y = g
        if (v.y < -2) {
          // A bounce: up a little, skidding on, the spin knocked down.
          v.y *= -0.28; v.x *= 0.75; v.z *= 0.75
          p.w.multiplyScalar(0.65)
        } else v.y = Math.max(0, v.y)
        const fr = Math.exp(-3 * dt)
        v.x *= fr; v.z *= fr
        p.w.multiplyScalar(Math.exp(-4 * dt))
        if (Math.hypot(v.x, v.z) < 3 && Math.abs(v.y) < 2) p.rest = true
      }
      p.smoke += dt * 12
      while (p.smoke >= 1) { p.smoke--; this.onSmoke?.(o.x, o.y, o.z, v.x, v.z) }
    }
  }

  /** The repair begins: every piece of `craft` sets off home from where it lies. */
  beginHome(craft: Craft): void {
    for (const p of this.list) {
      if (p.craft !== craft || p.loose) continue
      p.homing = true; p.shrink = 0
      p.obj.scale.setScalar(1)
      p.fromP.copy(p.obj.position); p.fromQ.copy(p.obj.quaternion)
      p.delay = 0.04 + Math.random() * 0.22
    }
  }
  /** The repair at `t` (0–1): each piece eased from where it lay to its place on the hull as drawn now, over an
   *  arc; one that has arrived goes back on the hull (its regions restored). */
  home(craft: Craft, t: number): void {
    craft.body.updateMatrixWorld()
    const M = craft.body.matrixWorld
    M.decompose(_p, _q, _s)
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i]
      if (p.craft !== craft || !p.homing) continue
      const u = THREE.MathUtils.clamp((t - p.delay) / 0.7, 0, 1), e = easeIO(u)
      _v.copy(p.pivot).applyMatrix4(M)
      const d = p.fromP.distanceTo(_v)
      p.obj.position.lerpVectors(p.fromP, _v, e)
      p.obj.position.y += Math.sin(Math.PI * e) * Math.min(40, 2 + d * 0.08)
      p.obj.quaternion.slerpQuaternions(p.fromQ, _q, e)
      if (u >= 1) { craft.setGone(craft.gone & ~p.mask); this.drop(i) }
    }
  }
  /** `craft` is whole again elsewhere (a rival's respawn): its pieces shrink away where they lie. */
  release(craft: Craft): void {
    for (const p of this.list) if (p.craft === craft && !p.loose && !p.shrink) { p.shrink = 0.45; p.homing = false }
  }
  /** Every piece of `craft` gone at once (its repair ended), or everyone's. */
  clear(craft?: Craft): void {
    for (let i = this.list.length - 1; i >= 0; i--) if (!craft || (this.list[i].craft === craft && !this.list[i].loose)) this.drop(i)
  }
  shift(dx: number, dz: number): void {
    for (const p of this.list) { p.obj.position.x += dx; p.obj.position.z += dz; p.fromP.x += dx; p.fromP.z += dz }
  }
  private drop(i: number): void {
    const p = this.list[i]
    this.group.remove(p.obj)
    this.list.splice(i, 1)
  }
}
