// The race: a grid of six, a countdown, three laps of 14 gates, AI rivals, positions, boost pads,
// racer-on-racer bumps, penalties for missed gates, and the finish.
//
// AI drivers steer at a point down the racing line (further the faster they go) offset into their
// own lane, ease off before sharp bends, swing out to pass, and are rubber-banded mildly toward the
// player so the race stays a race. They drive the same Player physics: the same jumps, pads, walls.
import * as THREE from 'three'
import { rand, seedRng } from './rng'
import { CFG, MACH } from './config'
import { Course } from './course'
import { bump, Player, type Controls } from './player'
import type { World } from './world'
/** √(a² + b²): Math.hypot allocated a number on every call in the step code (audit, 2026-11-28). */
const hyp = (a: number, b: number): number => Math.sqrt(a * a + b * b)

export interface Racer {
  /** Your wreck, at rest or tumbling, waiting for the repair (main.ts: R after a 1.5 s look, or by itself). */
  waitRepair?: boolean
  name: string
  color: number
  p: Player
  ai: boolean
  /** This tick's rubber band (Mach). */
  band?: number
  idx: number
  /** Gates passed in total (lap = floor((passed - 1) / K) + 1 once started). */
  passed: number
  next: number
  finished: boolean
  finishTime: number
  lapStart: number
  lastLap: number
  bestLap: number
  penalty: number
  place: number
  prog: number
  // AI
  skill: number
  lane: number
  laneT: number
  stuck: number
  controls: Controls
  padCool: number
  respawnT: number
  /** Debug: the lane the AI last aimed at. */
  aimLane?: number
  /** DUEL at IMPOSSIBLE: ROGUE — this racer replays the no-rules optimal run instead of driving. */
  replay?: Float32Array | null
}

/** ROGUE's recording: from the start (race clock 0), every 2 sim steps: x, y, z, heading, bank, pitch. */
export const ROGUE_N = 6, ROGUE_DT = 2 / 60

export type RaceState = 'grid' | 'racing' | 'done'

const BLK0 = new Float64Array(32), BLK1 = new Float64Array(32)
const ROSTER: [string, number][] = [
  ['VEGA', 0xff3fa4],
  ['KESTREL', 0x7dff3a],
  ['NOMAD', 0xffc21a],
  ['ION', 0x29d3ff],
  ['RUSH', 0xff3b30],
  ['ORBIT', 0xa96bff],
  ['FLINT', 0xff8a3d],
  ['ZEPHYR', 0x3dffc5],
  ['SABLE', 0xd8d8e8],
  // (The drag race's twenty.)
  ['ATLAS', 0x4f7dff],
  ['CINDER', 0xff5f1f],
  ['HALO', 0xfff27a],
  ['ROOK', 0x8a8aa0],
  ['SPECTRE', 0xc9a2ff],
  ['TEMPEST', 0x1fc2c2],
  ['MIRAGE', 0xff9ad5],
  ['VOLT', 0xc8ff2e],
  ['ECHO', 0x6fe3ff],
  ['NOVA', 0xff2e63],
]

export interface RaceEvents {
  gate(r: Racer, lapDone: boolean, missed: boolean): void
  finish(r: Racer): void
  pad(r: Racer): void
  bumped(a: Racer, b: Racer, sev: number, x: number, y: number, z: number): void
  countdown(n: number): void
  go(perfect: boolean): void
  /** `wide`: through the gate's line but outside its towers (it counts, at a price); else a gate skipped. */
  missedGate?(r: Racer, wide: boolean): void
  /** Crossed the finish line beside the finish gate: it does not count — back through it. */
  missedFinish?(r: Racer): void
}


export class Race {
  readonly racers: Racer[] = []
  /** Every racer built (racers is the ones in this race — see setMode). */
  readonly all: Racer[] = []
  /** RACE the whole field; TIME TRIAL alone (a ghost of your best — main.ts); DUEL one formidable rival. */
  sub: 'race' | 'trial' | 'duel' = 'race'
  setMode(sub: 'race' | 'trial' | 'duel'): void {
    if (!this.all.length) this.all.push(...this.racers)
    this.sub = sub
    // DUEL's rival: the field's best.
    const best = this.all.filter((r) => r.ai).sort((a, b) => b.skill - a.skill)[0]
    const keep = sub === 'race' ? this.all : sub === 'duel' ? [this.all[0], best] : [this.all[0]]
    this.racers.length = 0
    this.racers.push(...keep)
    // ROGUE: DUEL at IMPOSSIBLE, on a course with a ROGUE run — the rival is that run, replayed (a phantom:
    // it passes through you, and nothing you do touches it).
    for (const r of this.all) if (r.replay) { r.replay = null; r.p.noCollide = false; r.name = this.rogueWas }
    if (sub === 'duel' && this.aiBoost >= 4 && this.rogue && best) { this.rogueWas = best.name; best.name = 'ROGUE'; best.replay = this.rogue; best.p.noCollide = true }
    // The others out of the world (not simulated, not drawn — far away).
    for (const r of this.all) if (!keep.includes(r)) { r.p.reset(1e7 + r.skill * 1e4, 1e7, 0, 0); r.finished = false }
  }
  state: RaceState = 'grid'
  /** Tests: the field's natural pace, with no pull toward the player (tools/aitune.mjs). */
  noBand = false
  /** The player's rivals setting (Settings → RIVALS), added to every course's AI level: NORMAL 0 is the
   *  calibrated field; HARD and up for someone who has played a lot. */
  aiBoost = 0
  /** This course's ROGUE run (public/lines/<course>-rogue.json), if it has one: DUEL's IMPOSSIBLE rival. */
  rogue: Float32Array | null = null
  /** The rival's own name, while it is ROGUE. */
  private rogueWas = ''
  clock = 0
  /** Seconds left on the countdown (3 … 0). */
  countdown = 0
  private lastCount = 4
  private boostHeldSince = -1
  readonly K: number
  private readonly order: Racer[] = []

  constructor(readonly course: Course, readonly player: Player, private readonly ev: RaceEvents) {
    this.K = course.cps.length
    this.racers.push(this.make('YOU', 0xffffff, player, false, 0))
    const n = (course.def.racers ?? 10) - 1
    ROSTER.slice(0, n).forEach(([name, color], i) => {
      const p = new Player()
      p.announce = false
      // The same craft as yours: the same steering lag and the same assist as the default setting.
      // (They had no lag and assist 0.85 against your 0.6: more grip, more self-align, a later spin.)
      p.assist = 0.6
      this.racers.push(this.make(name, color, p, true, n > 9 ? 0.78 + (i % 10) * 0.045 : 0.72 + i * 0.05))
    })
  }

  private make(name: string, color: number, p: Player, ai: boolean, skill: number): Racer {
    return {
      name, color, p, ai, idx: 0, passed: 0, next: 0, finished: false, finishTime: 0, lapStart: 0, lastLap: 0, bestLap: 0,
      penalty: 0, place: 0, prog: 0, skill, lane: 0, laneT: 0, stuck: 0,
      controls: { steer: 0, boost: false, burner: false, brake: false, strafe: 0 }, padCool: 0, respawnT: 0,
    }
  }

  /** Line up on the grid behind the start gate. */
  reset(): void {
    const c = this.course
    // The race's randomness from the course (a run is reproducible: see src/rng.ts).
    seedRng(c.def.seed * 7919 + 17)
    this.racers.forEach((r, i) => { r.p.windPh = (i * 37.1) % 100; r.p.windT = 0 })
    const start = c.cps[0]
    const heading = Math.atan2(start.tx, start.tz)
    // The player starts mid-pack (6th of 10); the rivals fill the other slots. Twenty: four abreast.
    const wide = this.racers.length > 10
    const cols = wide ? 4 : 2
    const mine = wide ? 9 : 5
    this.racers.forEach((r, k) => {
      const slot = k === 0 ? mine : k <= mine ? k - 1 : k
      const row = Math.floor(slot / cols), col = slot % cols
      const back = 60 + row * (wide ? 60 : 45)
      // (Four abreast, alternate rows staggered half a slot: nobody sits dead behind another.)
      const side = wide ? (col - 1.5) * 68 + (row % 2 ? 34 : 0) : (col === 0 ? -1 : 1) * 32
      const x = start.x - start.tx * back + start.tz * side
      const z = start.z - start.tz * back - start.tx * side
      r.p.reset(x, z, heading, 0)
      r.idx = c.nearest(x, z, -1)
      r.passed = 0
      r.next = 0
      r.finished = false
      r.finishTime = 0
      r.lapStart = 0
      r.lastLap = 0
      r.bestLap = 0
      r.penalty = 0
      // (Lanes are measured to the right, (−tz, tx); the grid offset above is (tz, −tx) — the opposite
      // side. lane = +side had every racer cross the whole pack off the line.)
      r.lane = -side * 1.4
      r.laneT = 0
      r.stuck = 0
      r.respawnT = 0
      r.waitRepair = false
      this.holdMe = false
      r.p.maxMach = CFG.speed.boostMach
      // The drag race tops out around Mach 11 (flat out with the burner); elsewhere the usual ceiling.
      r.p.burnMul = 1
      r.p.draftMul = r.ai ? 1 : 1.7
    })
    this.state = 'grid'
    this.clock = 0
    this.countdown = 4.4 // (0.8 s more: the menu was still fading over the first count)
    this.lastCount = 4
    this.boostHeldSince = -1
  }

  lapOf(_r: Racer): number { return 1 }
  /** Metres of line left to the finish. */
  toGo(r: Racer): number { return Math.max(0, (this.course.finishI - r.idx) * 40) }

  /** Rough distance (m) around the course, for ordering and gaps. */
  progress(r: Racer): number {
    // Finished: by finish time alone (the distance to the line kept counting as they drove on past
    // it — 19 km "behind" a racer who had only just crossed).
    if (r.finished) return 1e12 - r.finishTime * 1000
    const c = this.course.cps[Math.min(r.next, this.K - 1)]
    const d = hyp(r.p.pos.x - c.x, r.p.pos.z - c.z)
    return r.passed * (this.course.length / this.K) - d
  }

  step(dt: number, playerControls: Controls, world: World): void {
    if (this.state === 'grid') {
      this.countdown -= dt
      const n = Math.ceil(this.countdown)
      if (n !== this.lastCount && n >= 1 && n <= 3) { this.ev.countdown(n); this.lastCount = n }
      if (playerControls.boost) { if (this.boostHeldSince < 0) this.boostHeldSince = this.countdown } else this.boostHeldSince = -1
      for (const r of this.racers) if (r.replay) this.playback(r, 0); else r.p.step(dt, r.ai ? r.controls : playerControls, world, true)
      const sorted0 = [...this.racers].sort((a, b) => this.progress(b) - this.progress(a))
      sorted0.forEach((r, i) => (r.place = i + 1))
      if (this.countdown <= 0) {
        this.state = 'racing'
        // Perfect start: boost pressed in the last half second, not before.
        const perfect = this.boostHeldSince >= 0 && this.boostHeldSince < 0.5
        const early = this.boostHeldSince >= 1.2
        for (const r of this.racers) {
          // (A slow roll off the line: the engines spool up to Mach 1, then it goes.)
          // (Drag: the whole field leaves together — staggered launches had the back rows ramming the front.)
          r.p.speed = (r.ai ? (this.course.def.drag ? 0.3 : 0.18 + r.skill * 0.15) : perfect ? 0.55 : early ? 0.05 : 0.2) * MACH
        }
        this.ev.go(perfect)
      }
      return
    }
    this.clock += dt
    for (const r of this.racers) {
      if (r.replay) { if (!r.finished) { this.playback(r, this.clock); r.idx = this.course.nearest(r.p.pos.x, r.p.pos.z, r.idx); this.gates(r) } continue }
      if (r.ai) this.drive(r, dt)
      if (r.respawnT > 0) {
        r.respawnT -= dt
        if (r.respawnT <= 0) this.respawn(r)
        r.p.step(dt, r.controls, world, true)
        continue
      }
      // You: a wreck waiting for its repair goes nowhere; the rebuilt ship is held while it reassembles.
      if (!r.ai && (r.waitRepair || this.holdMe)) { r.idx = this.course.nearest(r.p.pos.x, r.p.pos.z, r.idx); continue }
      // IMPOSSIBLE rivals live 30% faster than you: the same driving, a faster clock — no line you can fly
      // keeps up with that.
      r.p.step(r.ai && r.p.unwreckable ? dt * 1.3 : dt, r.ai ? r.controls : playerControls, world)
      if (r.p.hull <= 0 && !r.p.dead && !r.p.crashing) { r.p.dead = true; if (r.ai) r.respawnT = 1.6; else r.waitRepair = true }
      // A wreck that has come to rest: destroyed → the respawn timer; otherwise straight back on the line.
      // (Yours waits for its repair: main.ts.)
      if (r.p.recovered) {
        r.p.recovered = false
        if (!r.ai) r.waitRepair = true
        else if (r.p.dead) r.respawnT = 1.2
        else this.respawnNear(r)
      }
      r.idx = this.course.nearest(r.p.pos.x, r.p.pos.z, r.idx)
      this.gates(r)
      this.pads(r, dt)
    }
    // Wakes: right behind a rival (40–300 m, within ~30 m across) you're in its turbulent slipstream.
    // (Drag: no slipstream for the first 6 s — off the grid every back row drafted into the one ahead.)
    const wakeOn = !this.course.def.drag || this.clock > 6
    for (const r of this.racers) {
      let w = 0
      for (const o of this.racers) {
        if (o === r || o.p.dead || o.p.crashing || !wakeOn) continue
        const dx = o.p.pos.x - r.p.pos.x, dz = o.p.pos.z - r.p.pos.z
        const ahead = dx * r.p.fwd.x + dz * r.p.fwd.z
        const side = Math.abs(dx * r.p.right.x + dz * r.p.right.z)
        // (The wake stretches with speed: 300 m is 80 ms at Mach 11 — it could hardly be held.)
        // (Yours is far easier to catch and hold: twice as wide, half again as long.)
        const len = (300 + r.p.speed * 0.3) * (r.ai ? 1 : 1.5), wid = r.ai ? 38 : 80
        if (ahead > 30 && ahead < len && side < wid) w = Math.max(w, (1 - side / wid) * (1 - (ahead - 30) / (len - 30)))
      }
      r.p.wake += (w - r.p.wake) * Math.min(1, dt * 4)
    }
    for (let i = 0; i < this.racers.length; i++)
      for (let j = i + 1; j < this.racers.length; j++)
        if (!this.racers[i].replay && !this.racers[j].replay) bump(this.racers[i].p, this.racers[j].p, (a, b, sev, x, y, z) => this.ev.bumped(this.find(a), this.find(b), sev, x, y, z))
    // Places (a reused array: no garbage at 60 Hz).
    this.order.length = 0
    for (const r of this.racers) { r.prog = this.progress(r); this.order.push(r) }
    this.order.sort((a, b) => b.prog - a.prog)
    for (let i = 0; i < this.order.length; i++) this.order[i].place = i + 1
    // Your catch-up: behind the leader, the burner's soft limit rises with the gap (+1% a km, up to 6%).
    const me = this.racers[0], lead = this.order[0]
    me.p.burnMul = 1 + THREE.MathUtils.clamp((lead.prog - me.prog) / 100000, 0, 0.06)
    if (this.racers[0].finished && this.state === 'racing') this.state = 'done'
  }

  private find(p: Player): Racer { return this.racers.find((r) => r.p === p)! }

  private gates(r: Racer): void {
    if (r.finished) return
    const p = r.p
    for (const ahead of [0, 1]) {
      const k = r.next + ahead
      if (k >= this.K) continue
      const c = this.course.cps[k]
      const s0 = (p.prev.x - c.x) * c.tx + (p.prev.z - c.z) * c.tz
      const s1 = (p.pos.x - c.x) * c.tx + (p.pos.z - c.z) * c.tz
      if (!(s0 < 0 && s1 >= 0)) continue
      const lat = Math.abs((p.pos.x - c.x) * c.tz - (p.pos.z - c.z) * c.tx)
      if (lat > 2500) continue
      // Through the gate, beside it, or past it having skipped one: every skipped or missed gate costs speed (60% kept).
      const wide = lat > this.course.gateHalf + 15
      // The finish is the one gate that must be flown through, by everyone (ROGUE too): beside it, or
      // reached by skipping the one before it wide, nothing counts — turn back through it (or R).
      // (Rivals are the exception: one that still crosses the line beside it finishes — rather than flying on
      //  for ever, hundreds of km past the end, which held whole fields out of the results on CIRCUIT.)
      if (k === this.K - 1 && wide && !(r.ai && !r.replay)) { if (ahead === 0) this.ev.missedFinish?.(r); continue }
      const missed = wide || ahead === 1
      const count = ahead + 1
      for (let q = 0; q < count; q++) {
        r.passed++
        r.next = r.next + 1
        if (r.passed === 1) r.lapStart = this.clock + r.penalty
        this.ev.gate(r, false, missed && q === 0)
        if (r.passed >= this.K) {
          r.finished = true
          r.finishTime = this.clock + r.penalty
          r.lastLap = r.bestLap = r.finishTime
          this.ev.finish(r)
          return
        }
      }
      // A missed gate is paid for on the spot: the speed is ripped away (and no time is added).
      if (missed) {
        // (×0.6, not ×0.38: one miss in a bunched pack was 1st to 10th.)
        r.p.speed *= 0.6
        r.p.lateral *= 0.6
        r.p.side *= 0.6
        if (r.p.spin > 0 || r.p.recover > 0) { r.p.spinVx *= 0.6; r.p.spinVz *= 0.6 }
        this.ev.missedGate?.(r, wide && ahead === 0)
      }
      return
    }
    // An AI racer well past its next gate without crossing it (thrown kilometres wide, or two gates
    // skipped in one tick) counted it as missed; before, it raced on uncounted for the rest of the race.
    while (r.ai && r.next < this.K - 1 && r.idx > this.course.cps[r.next].i + 40 && r.idx < this.course.cps[r.next].i + 200) {
      r.passed++
      r.next++
      if (r.passed === 1) r.lapStart = this.clock + r.penalty
      this.ev.gate(r, false, true)
      if (r.passed >= this.K) {
        r.finished = true
        r.finishTime = this.clock + r.penalty
        r.lastLap = r.bestLap = r.finishTime
        this.ev.finish(r)
        return
      }
    }
  }

  private pads(r: Racer, dt: number): void {
    r.padCool -= dt
    if (r.padCool > 0 || r.p.airborne) return
    for (const pad of this.course.pads) {
      const dx = r.p.pos.x - pad.x, dz = r.p.pos.z - pad.z
      const along = dx * pad.tx + dz * pad.tz
      const across = dx * pad.tz - dz * pad.tx
      if (Math.abs(along) < 70 && Math.abs(across) < 32) {
        r.p.speed += 0.75 * MACH
        r.padCool = 1
        this.ev.pad(r)
        return
      }
    }
  }

  /** Your ship held where it is (the repair's reassembly, main.ts). */
  holdMe = false
  /** Your repair: back on the line by the wreck — or at the last gate, if it was destroyed. */
  repair(r: Racer): void {
    r.waitRepair = false
    if (r.p.dead || r.p.hull <= 0) this.respawn(r)
    else this.respawnNear(r)
  }
  /** After a crash: back on the line just ahead of where it came to rest, rolling. */
  respawnNear(r: Racer): void {
    const c = this.course
    const i = Math.min(c.n - 1, c.nearest(r.p.pos.x, r.p.pos.z, r.idx) + 6)
    const _tx = c.tangent(i), tx = _tx[0], tz = _tx[1]
    const hull = r.p.hull
    // A lane clear of every spire in the next 2 km (so a respawn never lands you straight back on one).
    let lat = r.ai ? (rand() - 0.5) * 120 : 0
    for (let tries = 0; tries < 12; tries++) {
      const hit = c.rocks.some((rk) => rk.i >= i && rk.i < i + 50 && Math.abs(rk.lat - lat) < rk.r * 1.8 + 40)
      if (!hit) break
      lat = (tries % 2 ? -1 : 1) * (40 + tries * 20)
    }
    r.p.reset(c.px[i] - tz * lat, c.pz[i] + tx * lat, Math.atan2(tx, tz), 1.3)
    r.p.hull = Math.max(35, hull)
    r.p.ghost = 2.5
    r.idx = i
    r.stuck = 0
  }

  /** Back on the line at the last gate passed (crashed out, or the R key). */
  respawn(r: Racer): void {
    const c = this.course.cps[Math.max(0, Math.min(this.K - 1, r.next - 1))]
    const heading = Math.atan2(c.tx, c.tz)
    const off = r.ai ? (rand() - 0.5) * 80 : 0
    r.p.reset(c.x + c.tx * 40 + c.tz * off, c.z + c.tz * 40 - c.tx * off, heading, 1.4)
    // (From the gate's own index: a global search put a lap-two respawn back on lap one.)
    r.idx = this.course.nearest(r.p.pos.x, r.p.pos.z, c.i)
    r.respawnT = 0
    r.stuck = 0
    r.p.ghost = 2.5
  }

  // ───────────────────────── AI ─────────────────────────

  /** Tests (tools/optline.mjs): your autopilot driven by a searched policy — the lane at every `step`
   *  points of the course, its level (how hard it corners and lights the burner) and a burner factor. */
  playerPolicy: { lane: Float32Array; step: number; L: number; burn: number } | null = null
  /** ROGUE at race time t: placed from its recording (between two samples), its speed from the motion. */
  private playback(r: Racer, t: number): void {
    const R = r.replay!, n = R.length / ROGUE_N
    // Past the end of the recording: carried on along its last motion (it stops a sample short of the finish
    // crossing — held at the last sample, ROGUE parked 100–200 m before the line and never finished).
    const over = Math.max(0, t / ROGUE_DT - (n - 1))
    const f = Math.min(n - 1, t / ROGUE_DT), i0 = Math.min(n - 2, Math.floor(f)), i1 = i0 + 1, u = f - i0 + over
    const a = i0 * ROGUE_N, b = i1 * ROGUE_N, L = (k: number) => R[a + k] + (R[b + k] - R[a + k]) * u
    const p = r.p
    p.prev.copy(p.pos); p.prevHeading = p.heading; p.prevBank = p.bank; p.prevPitch = p.pitch
    p.pos.set(L(0), L(1), L(2))
    // (Headings wrap: the short way round between the two samples.)
    let dh = R[b + 3] - R[a + 3]; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI
    p.heading = R[a + 3] + dh * u; p.bank = L(4); p.pitch = L(5)
    const sp = hyp(R[b] - R[a], R[b + 2] - R[a + 2]) / ROGUE_DT
    p.speed = sp
    p.vel.set(Math.sin(p.heading) * p.speed, 0, Math.cos(p.heading) * p.speed)
  }

  drive(r: Racer, dt: number): void {
    const p = r.p
    const c = this.course
    const ctl = r.controls
    const n = c.n
    // Lane: a slow drift across the line, and a swing out when someone is just ahead in it.
    r.laneT += dt
    // (Drag: the first 10 s each holds its grid lane — no wander through a four-wide pack.)
    let lane = r.lane + Math.sin(r.laneT * 0.21 + r.skill * 9) * 70 * (c.def.drag ? THREE.MathUtils.clamp((this.clock - 10) / 8, 0, 1) : 1)
    // (Drag: no swerving off the grid — every racer has one 60 m ahead in its lane, and all swung at once.)
    // (Drag: no lane swings at all — the side thrusters below do the dodging, only when closing.)
    const settled = !c.def.drag
    for (const o of this.racers) {
      if (o === r || !settled) continue
      const dx = o.p.pos.x - p.pos.x, dz = o.p.pos.z - p.pos.z
      const ahead = dx * p.fwd.x + dz * p.fwd.z
      const side = dx * p.right.x + dz * p.right.z
      // Look further the faster you are closing (220 m is 65 ms at Mach 10); and never sit beside one.
      const closing = Math.max(0, (p.vel.x - o.p.vel.x) * p.fwd.x + (p.vel.z - o.p.vel.z) * p.fwd.z)
      if (ahead > 0 && ahead < 220 + closing * 1.6 && Math.abs(side) < 26) lane += side > 0 ? -55 : 55
      else if (Math.abs(ahead) < 60 && Math.abs(side) < 24) lane += side > 0 ? -30 : 30
    }
    // The course's spires ahead: the first one in the lane decides the line — aim at the gap beside
    // it (the side clear of every spire standing there, rock gates included), not at a point
    // kilometres on, which cut diagonally through it.
    // Near a gate, the lane is squeezed inside its towers (a miss now costs most of your speed). The
    // gap search below works inside the same limit — clamping after it pushed racers into spires.
    const nextGate = this.course.cps[Math.min(r.next, this.K - 1)]
    const toGate = (nextGate.i - r.idx) * 40
    // (Squeezed only in the last ~1 s before a gate: at Mach 6 the old 2 s + 600 m window held it for
    // 4.7 km, leaving no room beside spires near the edge — the field crossed through them instead.)
    // (The finish is squeezed tighter and earlier: it must be flown through — a wide one doesn't count.)
    // (For every user of drive() — rivals, the autopilot flying you, optline policies, spectating — on
    // purpose: rivals may still finish wide (see gates()), but you may not, and the autopilot needs it.)
    const fin = r.next >= this.K - 1
    const finNear = fin && toGate > 0 && toGate < p.speed * 2.0 + 300
    const laneLim = toGate > 0 && toGate < p.speed * (fin ? 2.0 : 1.0) + 300 ? (fin ? 110 : 175) : 220
    // (tools/optline.mjs: a searched racing line for your autopilot — the lane at points along the course.)
    const pol = !r.ai ? this.playerPolicy : null
    if (pol) { const f = THREE.MathUtils.clamp(r.idx / pol.step, 0, pol.lane.length - 1.001), k = Math.floor(f), u = f - k; lane = pol.lane[k] + (pol.lane[k + 1] - pol.lane[k]) * u }
    lane = THREE.MathUtils.clamp(lane, -laneLim, laneLim)
    const horizon = r.idx + Math.round((p.speed * 3.5 + 400) / 40)
    // Where it actually is across the line (right = +).
    const _t0x = c.tangent(r.idx), t0x = _t0x[0], t0z = _t0x[1]
    const myLat = (p.pos.x - c.px[r.idx]) * -t0z + (p.pos.z - c.pz[r.idx]) * t0x
    let aimI = -1
    for (const rk of this.course.rocks) {
      // (Until it is actually behind: dropping it 80 m out swung the AI back into it at Mach 5.)
      if (rk.i < r.idx - 1 || rk.i > horizon) continue
      const soon = (rk.i - r.idx) * 40 < p.speed * 1.6 + 200
      // (Spires flare to ~1.7× their radius at the base: the footprint is r·1.8.)
      // (Where it actually is matters as far out as it looks: tested only in the last 1.6 s, a craft that
      // lagged its drifting lane saw the spire too late to move ~100 m across at Mach 6.)
      if (Math.abs(lane - rk.lat) >= rk.r * 1.8 + 55 && Math.abs(myLat - rk.lat) >= rk.r * 1.8 + 40) continue
      // The free gaps across the line at this spire (and any partner standing with it): block each
      // rock's width plus a margin, then take the clear point nearest to where the craft already is.
      // (Preallocated: this runs per racer per tick — fresh arrays here were GC pauses mid-race.)
      let nb = 0
      for (const o of this.course.rocks) {
        if (Math.abs(o.i - rk.i) >= 12) continue
        const b0 = o.lat - o.r * 1.8 - 30, b1 = o.lat + o.r * 1.8 + 30
        let j = nb++
        while (j > 0 && BLK0[j - 1] > b0) { BLK0[j] = BLK0[j - 1]; BLK1[j] = BLK1[j - 1]; j-- }
        BLK0[j] = b0; BLK1[j] = b1
        if (nb >= BLK0.length - 1) break
      }
      // A spire coming up soon may be passed on the side the craft is already on even outside the
      // squeeze (crossing through it is never the way round): search a wider band then.
      const lim = soon ? Math.max(laneLim, 280) : laneLim
      BLK0[nb] = lim; BLK1[nb] = lim; nb++
      let best = NaN, bestD = Infinity, lo = -lim
      for (let q = 0; q < nb; q++) {
        const b0 = BLK0[q], b1 = BLK1[q]
        if (b0 - lo > 16) {
          const cand = Math.max(lo + 8, Math.min(b0 - 8, myLat))
          if (Math.abs(cand - myLat) < bestD) { bestD = Math.abs(cand - myLat); best = cand }
        }
        lo = Math.max(lo, b1)
      }
      if (Number.isNaN(best)) continue
      lane = best
      aimI = rk.i
      // (The nearest conflict decides; a farther spire overwriting the lane put it back into this one.)
      break
    }
    // (Not after a spire's gap was chosen: clamping that pushed racers back into the spire.)
    if (aimI < 0) lane = THREE.MathUtils.clamp(lane, -laneLim, laneLim)
    // Flying you into the finish (see below): the lane through the finish gate is its middle, moved toward
    // the inside of the bend there — a craft at speed slides to the outside, and the drifting lane (−110 m
    // on CIRCUIT, on the outside) left nothing for the slide. Blended in over the approach: a step in the
    // lane 4 km out swung it 300 m across and back.
    const autoFin = !r.ai && finNear && !c.def.drag && aimI < 0
    if (autoFin) {
      const gi = nextGate.i, j = Math.min(n - 1, gi + 10)
      const _gx = c.tangent(gi), gx = _gx[0], gz = _gx[1]
      // (How far the line 400 m past the gate sits off the gate's own heading: ~0 on a straight, ~50 m
      // through CIRCUIT's 1.7 km bend there.)
      const inside = (c.px[j] - c.px[gi]) * -gz + (c.pz[j] - c.pz[gi]) * gx
      const w = THREE.MathUtils.clamp(1.4 - toGate / (p.speed * 2.0 + 300), 0, 1)
      lane += (THREE.MathUtils.clamp(inside * 2, -100, 100) - lane) * w
    }
    r.aimLane = lane
    // Stanley-style steering: the line's heading a little ahead, plus a correction that closes the
    // cross-track error to the lane fast (the old far-point aim drifted 80 m off its own lane).
    // (Into the finish, flying you: the line's heading only ~0.1 s ahead and a firmer pull onto the lane.
    // Looking 0.45 s ahead across CIRCUIT's S-bend at the finish pointed the craft along the next bend's
    // heading, 0.2 rad off the line it was on — at Mach 5 it crossed 300 m sideways in the last km.)
    const look = Math.min(n - 1, r.idx + Math.round((p.speed * (autoFin ? 0.1 : 0.45) + 60) / 40))
    const _tx = c.tangent(look), tx = _tx[0], tz = _tx[1]
    const lineH = Math.atan2(tx, tz)
    const cte = lane - myLat
    const want = lineH - Math.atan2((autoFin ? 5 : 3) * cte, p.speed + 60)
    let err = want - p.heading
    err = Math.atan2(Math.sin(err), Math.cos(err))
    void aimI
    // The stick asks for a turn rate (Player.turnMax at full lock), as yours does: the line's own turn
    // here (feed-forward) plus a correction toward the heading wanted.
    const _t2x = c.tangent(Math.min(n - 1, look + 6)), t2x = _t2x[0], t2z = _t2x[1]
    let lineTurn = Math.atan2(t2x, t2z) - lineH
    lineTurn = Math.atan2(Math.sin(lineTurn), Math.cos(lineTurn))
    const yawWant = (lineTurn / 240) * p.speed + err * 3.6
    ctl.steer = THREE.MathUtils.clamp(-yawWant / Math.max(p.turnMax, 0.15), -1, 1)
    // Bends ahead: how much the line turns over the next ~2.5 s.
    // The sharpest the line turns, per km, over the next ~3 s: what speed it can be taken at.
    let bend = 0
    const _ax = c.tangent(r.idx), ax = _ax[0], az = _ax[1]
    for (let s = 10; s <= Math.round((p.speed * 3) / 40) + 10; s += 10) {
      const _bx = c.tangent(Math.min(n - 1, r.idx + s)), bx = _bx[0], bz = _bx[1]
      bend = Math.max(bend, Math.acos(THREE.MathUtils.clamp(ax * bx + az * bz, -1, 1)) / (s * 0.04))
    }
    // Turn radius at speed v is v / yawMax; the line's radius is 1 / bend (km⁻¹ → m).
    // …and what grip can hold: lateral (gripK + gripQ·v)·v ≥ v²κ ⇒ v ≤ gripK / (κ − gripQ) — above a
    // radius of ~3 km grip holds anything. Take most of it (the yaw limit alone braked to Mach ~2.3
    // for a bend grip holds at 3.5+).
    const H = CFG.handling, kap = bend / 1000
    // The course's AI level (1 = par; see CourseDef.aiLevel): how hard they corner, how readily they
    // light the burner, how strong their engines are. Never a speed cap — they race your physics.
    // (DUEL: the one rival a clear step up — formidable, still fair: it can wreck.)
    const L = pol ? pol.L : (c.def.aiLevel ?? 1) + this.aiBoost + (this.sub === 'duel' ? 1.2 : 0)
    // IMPOSSIBLE: never wreck (hits glance off), and racer-to-racer knocks never wreck them either.
    p.unwreckable = this.aiBoost >= 4
    const gripSafe = kap > H.gripQ ? (H.gripK / (kap - H.gripQ)) * (0.84 + r.skill * 0.08 + (L - 1) * 0.3) / MACH : 99
    const safe = Math.max((H.yawHigh * 1000) / Math.max(bend, 1e-3) / MACH, gripSafe)
    // Rubber band toward the player (mild): ahead → a lower ceiling, behind → a higher one.
    const gap = this.progress(r) - this.progress(this.racers[0])
    // (Raised again, 2026-11-21: "I crashed twice and still won". Ahead of you they ease a little;
    // behind, they push hard.)
    // (Up again after a playtest win from 10th: the field must hold Mach 6 like you do.)
    // (Narrowed: at -0.4…+0.6 the pack stayed within a second of you all race — places felt assigned.)
    // (No speed cap, 2026-11-23: the player asked for none. The pull toward you is a few per cent of
    // engine strength — ahead of you a little weaker, behind a little stronger — not a ceiling.)
    const band = this.noBand ? 0 : THREE.MathUtils.clamp(-gap / 2500, -0.2, 0.3)
    r.band = band
    // Throttle commitment by level (and more when behind you): how close to full cruise they hold. The
    // burner on top has no ceiling — a bold or trailing rival goes past any speed you reach.
    // (Only a rival's engine: the autopilot flying you must not change your craft — a replay of its inputs
    // then flew a different ship.)
    if (r.ai) p.maxMach = CFG.speed.boostMach * Math.min(1, 0.8 + 0.2 * L + Math.max(0, band) * 0.15)
    if (r.ai) p.burnMul = (1 + (L - 1) * 0.35) * (1 + (r.skill - 0.95) * 0.05) * (1 + band * 0.12)

    const corner = p.mach > safe * 0.92
    ctl.boost = !corner && Math.abs(err) < 0.5
    // The afterburner on the long straights only (it locks the steering), and only when the line
    // and their lane are clear for a while; the bolder ones light it more.
    // (In bursts, as you do: clear means nothing in its own lane for ~1.2 s — 3 s and anything near the
    // lane kept them off the burner 97% of the time on the spire courses, at Mach 4 while you ran 7+.)
    const clearAhead = !this.course.rocks.some((rk) => rk.i > r.idx && rk.i < r.idx + (p.speed * (0.9 + 0.3 * L)) / 40 && Math.abs(rk.lat - lane) < rk.r * 1.3 + 35)
    // (The rubber band reaches the burner too: well ahead of you it lights it less.)
    // (No upper limit: on a straight they burn as you would. A bolder level lights it in gentler bends.)
    // (Settled in its lane first: the burner locks the stick, and lit mid-swerve it could not finish the
    // move into the gap — straight into the spire.)
    // Through a bend as long as the burner's steering (a tenth of full lock) can hold the turn it needs
    // here — speed × curvature — with a margin set by the level. (A flat 'bend < 0.06/km' kept them off it
    // 64-91% of the time: on a straight-ish course at Mach 6 while you burned to 9.)
    const burnTurn = (p.burning ? p.turnMax * 10 : p.turnMax) * 0.1
    // (IMPOSSIBLE: spires glance off at full speed — nothing ahead holds them back.)
    ctl.burner = ctl.boost && p.speed * kap < burnTurn * (0.45 + 0.4 * L) * (pol ? pol.burn : 1) && Math.abs(err) < 0.12 && (p.unwreckable || (Math.abs(lane - myLat) < 25 && clearAhead)) && p.mach > 3.5
    ctl.brake = p.mach > safe * 1.08
    // Drag race: they race their own race, flat out — the same physics as you, a skill spread of a few
    // per cent in the burner's soft limit, and the slipstream. Nobody waits for you: drop to Mach 4 and
    // you lose (they used to slow down to pace you — "that doesn't make sense", 2026-11-21). The only
    // help is one way: a rival far behind you gets a little extra so it is not out of it for good.
    if (c.def.drag && this.state === 'racing') {
      const gap = this.progress(r) - this.progress(this.racers[0])
      p.maxMach = 30
      // (A spread of ±1–2%: a 6% spread strung the field out over 90 km.)
      p.burnMul = (0.985 + (r.skill - 0.78) * 0.06 + (this.noBand ? 0 : THREE.MathUtils.clamp(-gap / 40000, 0, 0.03))) * (1 + (L - 1) * 0.35)
      ctl.boost = true
      ctl.burner = p.mach > 1.5 && !p.airborne
      ctl.brake = false
    }
    ctl.strafe = 0
    // Side thrusters toward the gap when a spire decides the lane (as you dodge: steering alone moves a
    // craft across too slowly at Mach 6 — the field ran into the spires it was aiming round).
    if (aimI >= 0 && Math.abs(lane - myLat) > 15) ctl.strafe = THREE.MathUtils.clamp((lane - myLat) / 40, -1, 1)
    // A long way to go across for the gap: lift, as you would (no burner past 40 m off it, no throttle past 80).
    if (aimI >= 0 && Math.abs(lane - myLat) > 40 && !c.def.drag && !p.unwreckable) { ctl.burner = false; if (Math.abs(lane - myLat) > 80) ctl.boost = false }
    // Flying YOU into the finish: it must be flown through (a wide one doesn't count for you), and the lane
    // squeeze alone was not enough — CIRCUIT's line bends to a ~1.7 km radius right at the finish, and at
    // Mach 6 the craft slides through it on steering alone: 50 m off its lane 1 km out, 560 m wide at the
    // line. So the last ~2 s: side thrusters onto the lane, no burner, and off the throttle (braking when
    // well off it) until it is back. (Your autopilot only: rivals keep their calibrated driving — they may
    // finish wide.)
    if (!r.ai && finNear && !c.def.drag) {
      const off = Math.abs(lane - myLat)
      if (off > 10) ctl.strafe = THREE.MathUtils.clamp((lane - myLat) / 40, -1, 1)
      if (off > 30) ctl.burner = false
      if (off > 60) ctl.boost = false
      if (off > 160 && p.mach > 2.5) ctl.brake = true
    }
    // Drag race: dodge on the side thrusters (the burner locks the stick, not the thrusters) — a
    // racer closing in your lane ahead, or one right beside you.
    if (c.def.drag && this.state === 'racing' && this.clock > 8) {
      let push = 0
      for (const o of this.racers) {
        if (o === r || o.p.dead || o.p.crashing) continue
        const dx = o.p.pos.x - p.pos.x, dz = o.p.pos.z - p.pos.z
        const ahead = dx * p.fwd.x + dz * p.fwd.z, side = dx * p.right.x + dz * p.right.z
        const closing = Math.max(0, (p.vel.x - o.p.vel.x) * p.fwd.x + (p.vel.z - o.p.vel.z) * p.fwd.z)
        // (Only when actually closing: at matched speed the whole grid saw one ahead and swerved at once.)
        if ((closing > 25 && ahead > -10 && ahead < 120 + closing * 1.2 && Math.abs(side) < 26) || (Math.abs(ahead) < 40 && Math.abs(side) < 18)) push += side > 0 ? -1 : 1
      }
      ctl.strafe = THREE.MathUtils.clamp(push, -1, 1)
    }
    // Stuck on something: back on the line. (Rivals only: flying you, the autopilot must not move your craft
    // by anything but its inputs — a replay could not reproduce the teleport.)
    if (r.ai && this.state === 'racing' && !r.finished) {
      r.stuck = p.speed < 120 ? r.stuck + dt : 0
      if (r.stuck > 2.5) this.respawn(r)
    }
  }

  shift(dx: number, dz: number): void {
    for (const r of this.racers) if (r.p !== this.player) r.p.shift(dx, dz)
  }
}
