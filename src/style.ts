// Style runs (free roam): tricks scored as you fly and drive — skimming the ground, threading past rock, barrel rolls,
// loops, inverted runs, big air off a crest, Mach 8 down low — chained for a multiplier, banked when the chain runs out
// (3 s without a trick), lost in a wreck. The best chain kept per world. From the user's fun slate (2026-12-14).
import * as THREE from 'three'

export interface StyleIn {
  dt: number
  /** Flying (or on the ground), height over the ground (m), Mach, climb (m/s). */
  air: boolean; agl: number; mach: number; vy: number
  /** The craft's nose and top (unit vectors). */
  fwd: THREE.Vector3; up: THREE.Vector3
  /** On the ground: in the air off a crest, and for how long. */
  hop: boolean; hopT: number
  /** The nearest rock's gap (m). */
  rockGap: number
}
export interface StyleEvent { name: string; pts: number; kind: 'trick' | 'bank' | 'lost' }

const CHAIN_T = 3

export class StyleRun {
  /** The chain on: its points so far, how many tricks in it, the time left before it banks. */
  chain = 0; tricks = 0; left = 0
  /** Banked this session; the best single chain kept for the world. */
  total = 0; best = 0
  /** The tricks of the chain, newest last (names). */
  recent: string[] = []
  private roll = 0; private pitch = 0; private prevUp = new THREE.Vector3(0, 1, 0); private prevFwd = new THREE.Vector3(0, 0, 1)
  private skimT = 0; private invT = 0; private lowFastT = 0; private wasHop = false; private hopMax = 0; private rockOn = false
  private v = new THREE.Vector3(); private w = new THREE.Vector3()
  constructor(private key: string) { try { this.best = +(localStorage.getItem(key) ?? 0) || 0 } catch { /* blocked */ } }
  get mult(): number { return Math.min(8, 1 + 0.5 * Math.max(0, this.tricks - 1)) }

  private add(name: string, pts: number, out: StyleEvent[], newTrick = true): void {
    this.chain += pts; this.left = CHAIN_T
    if (newTrick) { this.tricks++; this.recent.push(name); if (this.recent.length > 4) this.recent.shift(); out.push({ name, pts, kind: 'trick' }) }
  }

  step(s: StyleIn, out: StyleEvent[]): void {
    const dt = s.dt
    // Roll and pitch turned through, from how the craft's top and nose moved.
    if (s.air) {
      this.v.copy(this.prevUp).addScaledVector(s.fwd, -this.prevUp.dot(s.fwd)).normalize()
      this.w.copy(s.up).addScaledVector(s.fwd, -s.up.dot(s.fwd)).normalize()
      const dr = Math.atan2(this.v.clone().cross(this.w).dot(s.fwd), this.v.dot(this.w))
      const right = this.v.copy(s.fwd).cross(s.up).normalize()
      const a = this.w.copy(this.prevFwd).addScaledVector(right, -this.prevFwd.dot(right)).normalize()
      const b = s.fwd.clone().addScaledVector(right, -s.fwd.dot(right)).normalize()
      const dp = Math.atan2(a.clone().cross(b).dot(right), a.dot(b))
      if (Number.isFinite(dr) && Math.abs(dr) < 1) this.roll += dr
      if (Number.isFinite(dp) && Math.abs(dp) < 1) this.pitch += dp
      // (Unwound when it stops turning — half a roll then a pause isn't a roll; unwound all the time, a 2.5 s roll lost
      //  a third of itself on the way and never came to one.)
      if (!(Math.abs(dr) > 0.25 * dt)) this.roll *= Math.exp(-dt * 1.5)
      if (!(Math.abs(dp) > 0.25 * dt)) this.pitch *= Math.exp(-dt * 1.5)
      if (Math.abs(this.roll) >= Math.PI * 2) { this.roll -= Math.sign(this.roll) * Math.PI * 2; this.add('BARREL ROLL', 500, out) }
      if (Math.abs(this.pitch) >= Math.PI * 2) { this.pitch -= Math.sign(this.pitch) * Math.PI * 2; this.add('LOOP', 900, out) }
    } else { this.roll = this.pitch = 0 }
    this.prevUp.copy(s.up); this.prevFwd.copy(s.fwd)
    // Skimming: flying within 15 m of the ground past Mach 2, not diving at it — points every moment, a trick each second.
    if (s.air && s.agl < 15 && s.mach > 2 && s.vy > -60) {
      this.skimT += dt
      this.add('SKIM', 40 * s.mach * (1 - s.agl / 15) * dt * 60, out, false)
      if (this.skimT >= 1) { this.skimT -= 1; this.add('SKIM', 100 * s.mach, out) }
    } else this.skimT = 0
    // Inverted and low.
    if (s.air && s.up.y < -0.3 && s.agl < 250 && s.mach > 1) {
      this.invT += dt
      this.add('INVERTED', 25 * s.mach * dt * 60, out, false)
      if (this.invT >= 1.5) { this.invT -= 1.5; this.add('INVERTED', 300, out) }
    } else this.invT = 0
    // Mach 8 down low (on the ground or under 50 m).
    if (s.mach > 8 && s.agl < 50) { this.lowFastT += dt; if (this.lowFastT >= 2) { this.lowFastT -= 2; this.add('MACH 8 LOW', 120 * s.mach, out) } } else this.lowFastT = 0
    // Past rock at speed (a gap under 20 m): a close call.
    const rock = s.rockGap < 20 && s.mach > 2
    if (rock && !this.rockOn) this.add('CLOSE CALL', Math.round(150 * s.mach * (1 - s.rockGap / 20) + 100), out)
    this.rockOn = rock
    // Big air off a crest (on the ground): scored on landing.
    if (!s.air) {
      if (s.hop) this.hopMax = Math.max(this.hopMax, s.hopT)
      else if (this.wasHop && this.hopMax > 1.2) this.add(`BIG AIR ${this.hopMax.toFixed(1)} S`, Math.round(250 * this.hopMax), out)
      if (!s.hop) this.hopMax = 0
    }
    this.wasHop = s.hop
    // The chain runs out: banked.
    if (this.left > 0) {
      this.left -= dt
      if (this.left <= 0) this.bank(out)
    }
  }
  private bank(out: StyleEvent[]): void {
    const pts = Math.round(this.chain * this.mult)
    if (pts > 0) {
      this.total += pts
      out.push({ name: this.tricks > 1 ? `${this.tricks} TRICKS × ${this.mult.toFixed(1)}` : 'STYLE', pts, kind: 'bank' })
      if (pts > this.best) { this.best = pts; try { localStorage.setItem(this.key, String(pts)) } catch { /* blocked */ } }
    }
    this.chain = 0; this.tricks = 0; this.left = 0; this.recent.length = 0
  }
  /** A wreck: the chain on is gone. */
  /** A fresh start without a loss (a stunt crew's dare taken: a chain begun before it doesn't count). */
  restart(): void { this.chain = 0; this.tricks = 0; this.left = 0; this.recent.length = 0 }
  wreck(out: StyleEvent[]): void {
    if (this.chain > 0) out.push({ name: 'CHAIN LOST', pts: Math.round(this.chain * this.mult), kind: 'lost' })
    this.chain = 0; this.tricks = 0; this.left = 0; this.recent.length = 0; this.roll = this.pitch = 0
  }
}
