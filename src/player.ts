// A craft's simulation (the player's and every AI racer's): the speed model (no brakes to zero;
// violent boost; the Mach 6 barrier), handling (twitchy yaw, drift, strafe), ground effect
// and flight, and collisions. Fixed 60 Hz; the renderer interpolates prev → pos.
//
// Ground and air:
//   grounded — held at hover height by a stiff ground-effect spring that follows the terrain's slope.
//              Gentle dunes never let go. A crest that would strip more than LAUNCH_DV of climb in
//              40 m (sharper crests, or the same crest taken faster) does:
//   airborne — ballistic under game gravity, still steerable (yaw at 60%), the nose following the
//              flight path and levelling for the landing. Brake in the air = dive.
//   landing  — the ground effect catches it: the hit is absorbed (suspension squash, dust, a thump)
//              and costs a little speed; only a truly brutal landing hurts.
import * as THREE from 'three'
import { rand } from './rng'
import { CFG, MACH, burnShape, creep } from './config'
import { BIOME, FLOOD, floodDepth, groundH, LOSTC } from './terrain'

/** POLAR SHELF and CINDER: a touch more grip (their long fast sweepers read as icy) — slight, on purpose. */
const WORLD_GRIP = BIOME === 'desert' ? 1 : 1.1
import type { Obstacle, World } from './world'
/** √(a² + b²): Math.hypot allocated a number on every call in the step code (audit, 2026-11-28). */
const hyp = (a: number, b: number): number => Math.sqrt(a * a + b * b)

export interface Controls {
  steer: number // -1 left … 1 right
  /** W: the throttle (cruise up to throttleMach). */
  boost: boolean
  /** Shift: the afterburner (to Mach 6+, burns energy). */
  burner?: boolean
  brake: boolean
  strafe: number // -1 … 1
}

export type BarrierPhase = 'none' | 'silence' | 'boom'

const GRAVITY = 34
/** Launch when the ground would have to take more than this much upward speed (m/s) away within 40 m. */
const LAUNCH_DV = 45
/** Per course (main.ts, from CourseDef.sureLaunch): just launched (~0.12 s), the crest still rising under the step lands you
 *  only at the hull's floor, not the hover height — off a round crest the next step's ground was still ~1 m higher and
 *  caught the craft: on CLOUD FOREST 7 of 20 launches at NORMAL (the code critic, round 2). Off elsewhere: it would move
 *  every course's solved lines. */
export const LAUNCH = { sure: false, barrierOnce: false, crest: false }
// (crest, per course — GIANTS: for its first 0.15 s a launch is held at the ground under it, with its launch's climb, so
//  the step past a fallen giant's crest — 51–74 m at Mach 9–13 — doesn't land it 30 m over the dip and drag it down at
//  hundreds of m/s: the IDEAL never flew, half the field hopped into the dip first — the code critic, round 2.)
// (barrierOnce, per course — FLASH FLOOD: the Mach 6 barrier once a race and never in the water. The water's drag kept
//  dropping you under Mach 5.4 and re-arming it: four white-outs a race — the art critic, round 2.)

export class Player {
  readonly pos = new THREE.Vector3(0, 4, 0)
  readonly prev = new THREE.Vector3(0, 4, 0)
  readonly vel = new THREE.Vector3()
  readonly fwd = new THREE.Vector3(0, 0, 1)
  readonly right = new THREE.Vector3(-1, 0, 0)
  heading = 0
  prevHeading = 0
  yawRate = 0
  /** Along-heading speed, m/s. */
  speed = 0
  lateral = 0
  /** Strafe sideways velocity (decays on its own). Turning toward it folds part of it into forward
   *  speed — strafing into a bend gains speed: a kept technique (found by an agent, worth seconds). */
  side = 0
  vy = 0
  /** The ground under the craft at its last step (the chase camera springs the craft's height above it). */
  groundY = 0
  airborne = false
  airTime = 0
  /** The vertical speed it was launched with (LAUNCH.crest). */
  launchVy = 0
  /** IMPOSSIBLE's glances: the heading at the first hit, held for a moment (s). */
  glanceA = 0
  glanceT = 0
  /** Suspension squash, 0 … 1 (visual). */
  squash = 0
  /** Height above ground. */
  agl = 0
  bank = 0
  pitch = 0
  prevBank = 0
  prevPitch = 0
  /** A flying friend over the network: its whole attitude, this step and the last (src/net/remote.ts); null otherwise. */
  flyQ: THREE.Quaternion | null = null
  flyPrevQ: THREE.Quaternion | null = null
  boost = 0
  brake = 0
  accel = 0
  hull = 100
  sinceHurt = 10
  dead = false
  /** Rubbing a wall this step (0 … 1): drives scrape sparks and sound. */
  scrape = 0
  readonly scrapeAt = new THREE.Vector3()
  barrier: BarrierPhase = 'none'
  barrierT = 0
  barrierCooldown = 0
  /** The barrier has fired this race (LAUNCH.barrierOnce). */
  barrierDone = false
  topMach = 0
  /** Speed multiplier ceiling (AI skill / rubber band). */
  maxMach = CFG.speed.boostMach
  /** The afterburner's hard ceiling (safety only). */
  /** The steering input as it reaches the craft (slew-limited by speed). */
  steerIn = 0
  /** Slew-limit the stick (yours; the AI's steering is already smooth). */
  slew = true
  /** × the burner's soft limit (AI skill spread; a racer well behind gets a little). */
  burnMul = 1
  /** How much a slipstream does for this craft (the player's is much bigger). */
  draftMul = 1
  /** 0 … 1 = within grip, > 1 = sliding (for the gauge). */
  gripLoad = 0
  /** 0 … 1: how close the slide is to a spin-out. */
  spinRisk = 0
  /** Slip angle (rad): + = travelling to the right of the nose. */
  slip = 0
  /** Seconds left of a spin-out (no control). */
  spin = 0
  /** Flip animation, 1 → 0 (visual roll of two full turns). */
  tumble = 0
  tumbleDir = 1
  /** Drift boost charge (0 … 2.6; level 1 at 0.9, level 2 at 2). */
  drift = 0
  drifting = false
  /** Past the line, cooling down: the brake keeps its grip, no drift charges and nothing spins out (braking at full lock
   *  into SCRAMBLE's hairpin after the line slid, spun out and fired a drift boost into the buildings — the finish audit). */
  cooling = false
  /** Wind clock and phase (each craft its own), and the wake it is in (0 … 1, set by the race). */
  windT = 0
  /** Each craft's wind phase (seeded per race: see Race.reset). */
  windPh = rand() * 100
  /** FLASH FLOOD: how deep the floodwater under you is (m; terrain.ts floodDepth). */
  water = 0
  wake = 0
  /** An event's wind on you (FREE ROAM, set each frame by main.ts): a push (m/s², world x/z), buffeting (0–1), drag (/s). */
  extAx = 0; extAz = 0; extTurb = 0; extDrag = 0
  /** A mountain course (CourseDef.mountain): the slope's pull along the ground (m/s² per unit grade — downhill
   *  you gain, uphill you pay), and a steep face drops you off its edge (as FREE ROAM's cliffs) instead of riding
   *  down it. */
  slopeG = 0
  dropOff = false
  /** The turn rate full lock asks for right now (rad/s): the grip limit at this speed (see step). */
  turnMax = 1
  /** Steering assist 0 … 1 (more grip, more self-align, automatic countersteer). */
  assist = 0.6
  bankV = 0
  pitchV = 0
  onSpin: ((flip: boolean) => void) | null = null
  onDriftBoost: ((level: number) => void) | null = null
  /** Seconds left as a ghost (just respawned): passes through other racers. */
  ghost = 0
  /** Whether Mach crossings fire callbacks (the player only). */
  announce = true
  onMach: ((m: number) => void) | null = null
  onBarrier: ((phase: BarrierPhase) => void) | null = null
  /** severity 0 … 1+ (normal speed / 600), contact point, outward normal. */
  onCrash: ((severity: number, big: boolean, x: number, y: number, z: number, nx: number, nz: number) => void) | null = null
  onLand: ((impact: number, airTime: number) => void) | null = null
  onLaunch: ((vy: number) => void) | null = null
  /** The burner lit; k = how much of its start kick it had (0–1: it refills over 1.5 s off the burner). */
  onBoostStart: ((k: number) => void) | null = null
  private wasBurn = false
  /** The last crash: how hard (sev), whether it broke the rock and carried on through, and which course
   *  rock that was (World's fixed index, −1 none) — main.ts shatters it and scales the ship's damage by sev. */
  crashSev = 0
  /** The speed it hit at (m/s, all three axes): how big the wreck is (src/bigwreck.ts hugeOf). */
  crashSpeed = 0
  crashThrough = false
  /** A race's rules (main.ts sets them): rock is unforgiving — only a slow touch survives it — and a spin-out at
   *  speed can trip and flip into a crash. (FREE ROAM and the menu keep the old leniency.) */
  raceRules = false
  hitFixed = -1
  /** Seconds the throttle has been held at its speed (or past it): W's level creeps up with it (config.ts, creep). */
  private atLevelT = 0
  /** Seconds since the burner last burned (its start kick refills over 1.5 s of that). */
  private burnOff = 9
  /** The afterburner is lit this step (steering mostly locked). */
  burning = false
  /** What the stick asked for (the HUD flags steering against a lit afterburner). */
  steerWant = 0
  /** Throttle, smoothed (0 … 1). `boost` is the afterburner, smoothed. */
  throttle = 0
  // ── the crash: a wreck tumbling with real momentum ──
  crashing = false
  crashT = 0
  /** Visual tumble angles (pitch, yaw offset, roll) and their rates. */
  readonly crashRot = new THREE.Vector3()
  readonly crashW = new THREE.Vector3()
  readonly crashVel = new THREE.Vector3()
  crashGround = false
  /** Set when a crash ends and the craft should be put back (race / hunt consume it). */
  recovered = false
  onCrashStart: ((sev: number, destroyed: boolean, x: number, y: number, z: number, nx: number, nz: number) => void) | null = null
  onBounce: ((impact: number) => void) | null = null
  private lastMach = 0
  private readonly obs: Obstacle[] = []

  reset(x = 0, z = 0, heading = 0, mach = CFG.speed.launchMach): void {
    this.extAx = this.extAz = this.extTurb = this.extDrag = 0
    this.heading = this.prevHeading = heading
    this.updateAxes()
    this.pos.set(x, this.ground(x, z) + CFG.handling.hover, z)
    this.prev.copy(this.pos)
    this.speed = mach * MACH
    this.lateral = 0
    this.side = 0
    this.vy = 0
    this.yawRate = 0
    this.airborne = false
    this.airTime = 0
    this.squash = 0
    this.slip = 0
    this.spin = 0
    this.recover = 0
    this.tumble = 0
    this.crashing = false
    this.crashT = 0
    this.crashRot.set(0, 0, 0)
    this.recovered = false
    this.throttle = 0
    // (Everything that carries state between steps, back to a fresh craft: a restarted race must run exactly
    // as the first one did — a replay of its inputs in the same page drifted on boost/steer smoothing.)
    this.agl = 0; this.boost = 0; this.brake = 0; this.accel = 0; this.sinceHurt = 10; this.steerIn = 0
    this.gripLoad = 0; this.wake = 0; this.turnMax = 1; this.steerWant = 0
    this.drift = 0
    this.cooling = false
    this.wasBurn = false; this.burnOff = 9; this.atLevelT = 0; this.crashSev = 0; this.crashThrough = false; this.hitFixed = -1
    this.bankV = this.pitchV = 0
    this.bank = this.pitch = this.prevBank = this.prevPitch = 0
    this.hull = 100
    this.dead = false
    this.barrier = 'none'
    this.barrierT = 0
    this.barrierCooldown = 0
    this.barrierDone = false
    this.topMach = 0
    this.lastMach = Math.floor(mach)
    this.vel.copy(this.fwd).multiplyScalar(this.speed)
  }

  get mach(): number { return this.speed / MACH }

  private updateAxes(): void {
    this.fwd.set(Math.sin(this.heading), 0, Math.cos(this.heading))
    this.right.set(-Math.cos(this.heading), 0, Math.sin(this.heading))
  }

  /** Set the horizontal velocity (x, z): re-split into speed along the heading + lateral slide. */
  setHorizontal(vx: number, vz: number): void {
    if (this.spin > 0 || this.recover > 0) { this.spinVx = vx; this.spinVz = vz; this.speed = hyp(vx, vz); return }
    this.speed = Math.max(0, vx * this.fwd.x + vz * this.fwd.z)
    this.lateral = vx * this.right.x + vz * this.right.z - this.side
  }

  step(dt: number, c: Controls, world: World, frozen = false): void {
    this.prev.copy(this.pos)
    if (this.glanceT > 0) this.glanceT -= dt
    this.prevHeading = this.heading
    this.prevBank = this.bank
    this.prevPitch = this.pitch
    this.sinceHurt += dt
    this.ghost = Math.max(0, this.ghost - dt)
    this.scrape = Math.max(0, this.scrape - dt * 6)
    if (frozen) {
      // On the grid: engines live, wheels-up, held.
      const g = this.ground(this.pos.x, this.pos.z)
      this.pos.y = g + CFG.handling.hover
      this.throttle += ((c.boost ? 1 : 0) - this.throttle) * Math.min(1, dt * 6)
      this.boost += ((c.burner ? 1 : 0) - this.boost) * Math.min(1, dt * 6)
      this.speed = 0
      this.vel.set(0, 0, 0)
      return
    }
    if (this.crashing) { this.crashStep(dt, world); return }
    if (this.dead) {
      this.speed *= Math.exp(-1.2 * dt)
      this.pos.addScaledVector(this.fwd, this.speed * dt)
      this.pos.y = Math.max(this.ground(this.pos.x, this.pos.z) + 0.8, this.pos.y - 20 * dt)
      return
    }
    if (this.sinceHurt > 3) this.hull = Math.min(100, this.hull + 5 * dt)

    const S = CFG.speed
    const H = CFG.handling
    const m = this.speed / MACH

    // ── speed ──
    // W pulls you to about Mach 6.3 — a level that creeps up for as long as you hold it there, without end
    // (config.ts, creep). Shift is the afterburner: far more push, at the price of the steering (mostly locked
    // while it burns — the HUD says so); it fades past ~Mach 12 but never reaches zero (burnShape).
    // The barrier's half-second of silence pauses the burner's thrust only. (It used to switch the
    // burner off outright: its steering lock let go for exactly that half-second — full authority,
    // half the damping — and the craft snapped across from whatever steer you held; then the burner
    // 'restarted' at the boom and kicked again.)
    const burning = !!c.burner
    const thrust = burning && this.barrier !== 'silence'
    // The start kick is a charge: full after 1.5 s off the burner, a fraction of it sooner. (It was full on
    // every press: tapping the burner on and off stacked +Mach 0.3 kicks every other step — an agent rode
    // it to Mach 39 and a 9 s MISTRIVER. A press now feels the same; spamming it gains nothing.)
    if (burning && !this.wasBurn) {
      const k = Math.min(1, this.burnOff / 1.5)
      this.speed += S.boostKick * k
      this.onBoostStart?.(k)
    }
    this.burnOff = burning ? 0 : this.burnOff + dt
    this.wasBurn = burning
    this.burning = burning
    const boosting = !!c.boost || burning
    if (!boosting) this.atLevelT = 0 // (let go of the throttle and W's creep starts again from its usual level)
    this.throttle += ((boosting ? 1 : 0) - this.throttle) * Math.min(1, dt * 5)
    this.boost += ((boosting ? (burning ? 1 : 0.6) : 0) - this.boost) * Math.min(1, dt * 6)
    // The brake comes on progressively (~0.3 s), not as a wall.
    this.brake += ((c.brake ? 1 : 0) - this.brake) * Math.min(1, dt * 3.5)
    // W is the throttle. Off it, you coast down (air and sand drag); there is no cruise control.
    let target = 0
    let k = S.coastK
    let overLevel = false
    if (this.brake > 0.02 && !this.airborne && !boosting) { target = S.brakeMach * MACH; k = S.brakeK * this.brake * (Math.abs(c.steer) > 0.5 ? 0.45 : 1) }
    // (The burner includes the throttle and adds to it: it used to replace W, so a Shift launch was
    // slower than a W one — W's pull below Mach 6 is far stronger than the burner's 230 m/s².)
    else if (c.boost || burning) {
      // W's level: Mach 6.3, plus a creep that grows for as long as you hold the throttle at it — so held
      // forever, speed rises forever (no hard cap), while a race's speeds stay what they were.
      const base = Math.min(S.boostMach, this.maxMach) * MACH
      this.atLevelT = this.speed >= base - 0.3 * MACH ? this.atLevelT + dt : this.atLevelT
      target = base + creep(this.atLevelT)
      // Below Mach 1 the engines are still spooling — a slow start, then they bite.
      k = S.boostK * (0.32 + 0.68 * THREE.MathUtils.smoothstep(m, 0.55, 1.15))
      // Above the level (the burner's extra, or a downhill) the engine alone cannot hold it: air drag wins and you
      // slow back toward the level, as a car with a spent roof rocket would — burner speed is something to
      // manage, not a deposit kept all race. (It was a fixed 4%-a-second drain; now drag, growing with v².)
      overLevel = this.speed > target
    }
    // (In the air there is nothing to push against: the engines only hold speed.)
    if (this.airborne) k *= 0.35
    const before = this.speed
    // FLASH FLOOD: floodwater under you drags (it sprays — main.ts): ~12% of your speed a second per metre of it, up to
    // 40% — the engine's pull settles you ~15% slower in a metre of it. The dry line is the fast one.
    this.water = FLOOD || LOSTC ? floodDepth(this.pos.x, this.pos.z) : 0
    if (this.water > 0.02 && !this.airborne) this.speed -= this.speed * Math.min(0.4, 0.12 * this.water) * dt
    // Slipstream: in a rival's wake the air is thinner — a pull forward (and the buffeting above).
    if (this.wake > 0) this.speed += 110 * this.draftMul * this.wake * dt
    // The burner's push fades as you near its soft limit (thin air, not a wall); in a slipstream the
    // limit rises — that is how you close on someone faster.
    const soft = S.burnSoft * this.burnMul * (1 + 0.22 * this.draftMul * this.wake)
    if (thrust) this.speed += S.burnAccel * dt * (this.airborne ? 0.5 : 1) * burnShape(m, soft)
    if (overLevel && !thrust) this.speed -= S.dragK * (this.speed * this.speed - target * target) * (this.airborne ? 0.35 : 1) * dt
    else if (!thrust || this.speed < target) this.speed += (target - this.speed) * (1 - Math.exp(-k * dt))
    this.speed -= Math.abs(this.yawRate) * S.turnBleed * this.speed * dt

    // ── the barrier (the player only) ──
    if (this.announce) {
      this.barrierCooldown -= dt
      if (this.barrier === 'none' && this.speed >= 5.88 * MACH && before < 5.88 * MACH && this.barrierCooldown <= 0 && !(LAUNCH.barrierOnce && (this.barrierDone || this.water > 0.05))) {
        this.barrier = 'silence'
        this.barrierT = 0
        this.onBarrier?.('silence')
      }
      if (this.barrier === 'silence') {
        this.speed = Math.min(this.speed, 5.88 * MACH)
        this.barrierT += dt
        if (this.barrierT >= 0.5) {
          // (Only if still at the barrier: it set Mach 6.05 outright, so braking or a hit during the
          //  silence flung you from Mach 2.6 back to 6 — tools/physcheck.mjs.)
          if (this.speed >= 5.6 * MACH) {
            this.barrier = 'boom'
            this.barrierT = 0
            this.speed = Math.max(this.speed, 6.05 * MACH)
            this.barrierDone = true
            this.onBarrier?.('boom')
          } else { this.barrier = 'none'; this.barrierCooldown = 2 }
        }
      } else if (this.barrier === 'boom') {
        this.barrierT += dt
        if (this.barrierT > 1.2) { this.barrier = 'none'; this.barrierCooldown = 4 }
      }
      if (this.speed < 5.4 * MACH) this.barrierCooldown = Math.min(this.barrierCooldown, 0)
      // (Each Mach called once until you've dropped 0.25 below it: hovering at Mach 1 over hills, the boom — shake,
      //  punch, rumble — fired at every crossing.)
      const mi = Math.floor(this.speed / MACH)
      // (Every Mach number up to 12 — 6 is the barrier's own boom: the cones and callouts stopped at 5 while the races run on
      //  to Mach 10, the user.)
      if (mi > this.lastMach && mi >= 1 && mi <= 12 && mi !== 6) this.onMach?.(mi)
      if (mi > this.lastMach || this.speed / MACH < this.lastMach - 0.25) this.lastMach = mi
    }
    this.accel = (this.speed - before) / dt
    this.topMach = Math.max(this.topMach, this.speed / MACH)

    const free = this.spin > 0 || this.recover > 0
    if (free) this.spinStep(dt)
    else {
      // ── steering: slip angle, a grip curve, yaw momentum ──
      // The nose and the direction of travel are two different things. Grip pulls the travel toward the
      // nose up to a peak slip angle and falls away past it: hold too much steer at speed, trail the
      // brake into a turn, or land crooked, and the craft slides; keep sliding and it spins; spin at
      // speed and it flips. Countersteer catches it. A held, controlled slide charges a drift boost.
      const A = this.assist
      const ab0 = Math.abs(Math.atan2(this.lateral, Math.max(this.speed, 1)))
      const hs0 = hyp(this.speed, this.lateral)
      const peak = H.slipPeak
      const curveOf = (ab: number) => (ab < peak ? 0.35 + (0.65 * ab) / peak : Math.max(H.slideFloor, 1 - (ab - peak) * 1.3))
      let curve = curveOf(ab0)
      if (this.spin > 0) curve = Math.min(curve, 0.3)
      const beta0 = Math.atan2(this.lateral, Math.max(this.speed, 1))
      // The stick reaches the craft more slowly the faster you go (8/s at low speed → 2.6/s past Mach 6):
      // a tap is a small correction at Mach 6, a held lock still builds into a slide. ("A little too
      // responsive" at high speed — the authority stays, the twitch goes.)
      // …but letting go (or easing off) is quick, like a wheel that centres itself: the slow release
      // kept the craft turning ~25° after the key came up — release, overshoot, correct, wobble.
      const easing = Math.abs(c.steer) < Math.abs(this.steerIn) || c.steer * this.steerIn < 0
      const rate = !this.slew ? 100 : easing ? 12 : THREE.MathUtils.lerp(10, 4, THREE.MathUtils.clamp((m - 2) / 4, 0, 1))
      this.steerIn += THREE.MathUtils.clamp(c.steer - this.steerIn, -rate * dt, rate * dt)
      let steer = this.spin > 0 ? 0 : this.steerIn
      // Assist: automatic countersteer once past the peak — but only when you are not steering into the
      // turn yourself (neutral, or already countering). It catches the slide you let go of; it never
      // fights a turn you are asking for (it used to cancel your lock exactly when you pushed).
      if (A > 0 && ab0 > peak && steer * Math.sign(beta0) >= -0.15) steer = THREE.MathUtils.clamp(steer + Math.sign(beta0) * Math.min(1, (ab0 - peak) * 3) * A, -1, 1)
      // The stick asks for a TURN RATE, not a torque. Full lock = the tightest turn the grip can hold at
      // this speed (lateral grip at the peak slip ÷ speed); half lock half that; the craft tracks it,
      // damped. (It was a torque with yaw momentum, and full lock asked for more than the grip held at
      // speed: keys only send nothing or full lock, so a player either didn't turn or slid — while the
      // AI fed small analog amounts plus its own yaw damping. tools/gripcompare.mjs: a key driver was
      // past the grip limit 55-60% of the time, off the line 70-80%; the AI 0%.)
      // Assist sets how close to the limit full lock goes (off: a little past it, a slide if held;
      // high: just inside). The brake asks for more (and lightens the grip): a trail-brake still starts
      // a drift on purpose. The afterburner holds the line: a fraction of the turn.
      const gripPeak = (this.airborne ? H.airControl : 1) * ((H.gripK * (1 + A * 0.2) + H.gripQ * hs0) * hs0 + H.gripLow) * WORLD_GRIP
      const omegaGrip = Math.min(2.2, gripPeak / Math.max(hs0, 60))
      this.turnMax = omegaGrip * (1.12 - 0.2 * A) * (this.burning ? 0.1 : 1)
      const yawWant = -steer * this.turnMax * (1 + 0.35 * this.brake)
      // Weathervane: with grip, the nose is pulled back toward the travel.
      const align = (this.airborne ? H.airControl : 1) * -H.alignK * (1 + A * 0.5) * (1 + hs0 / 1400) * Math.sin(beta0) * curve * Math.min(1, hs0 / 250)
      this.steerWant = c.steer
      // Chaos: gusts at speed (smooth, never twitchy noise) and the wake of a rival just ahead (rough).
      this.windT += dt
      const fast = THREE.MathUtils.clamp((m - 2) / 4, 0, 1)
      const n1 = Math.sin(this.windT * 0.83 + this.windPh) * 0.55 + Math.sin(this.windT * 2.1 + this.windPh * 2) * 0.3 + Math.sin(this.windT * 4.7 + this.windPh * 3) * 0.15
      const n2 = Math.sin(this.windT * 1.37 + this.windPh * 5) * 0.6 + Math.sin(this.windT * 3.3 + this.windPh) * 0.4
      const wk = Math.max(this.wake, this.extTurb)
      const rough = wk > 0 ? Math.sin(this.windT * 23 + this.windPh) * 0.6 + Math.sin(this.windT * 37) * 0.4 : 0
      this.side += (n1 * H.gust * fast + rough * 140 * wk) * dt * (this.airborne ? 1.5 : 1)
      const gustYaw = (n2 * H.gustYaw * fast + rough * 0.9 * wk) * (this.airborne ? 1.5 : 1)
      // An event's wind: across you it drifts you, along you it slows or speeds you; the dust drags.
      if (this.extAx || this.extAz || this.extDrag) {
        this.side += (this.extAx * this.right.x + this.extAz * this.right.z) * dt
        this.speed = Math.max(0, this.speed + (this.extAx * this.fwd.x + this.extAz * this.fwd.z) * dt - this.speed * this.extDrag * dt)
      }
      // Track the asked-for rate (yawDamp: ~0.2 s to settle; in the air, slower).
      // (Unwinding — asking for less turn than there is — goes faster than winding up: the turn stops
      //  where you let go.)
      const unwind = Math.abs(yawWant) < Math.abs(this.yawRate) || yawWant * this.yawRate < 0
      const track = H.yawDamp * 1.4 * (this.airborne ? 0.6 : 1) * (this.burning ? 1.6 : 1) * (unwind ? 1.8 : 1)
      this.yawRate += ((yawWant - this.yawRate) * track + align * (this.burning ? 0.4 : 1) + gustYaw) * dt
      this.heading += this.yawRate * dt
      // Turning keeps the velocity: re-split it against the new heading (the slide is real — and the strafe
      // drift with it: strafing into a bend gains speed, a kept technique; see `side`).
      const lat0 = this.lateral + this.side
      const hvx = this.fwd.x * this.speed + this.right.x * lat0
      const hvz = this.fwd.z * this.speed + this.right.z * lat0
      this.updateAxes()
      this.setHorizontal(hvx, hvz)

      // (There was a dodge — double-tap Q/E for an instant 170 m/s sideways kick, one every 0.25 s. Removed
      // 2026-11-25: barely discoverable, and its best use — tapped 4 times a second through a bend — was out of
      // a human's reach. Strafe is the sideways control.)
      this.side += (this.spin > 0 ? 0 : c.strafe) * H.strafe * (this.airborne ? 0.5 : 1) * dt
      this.side *= Math.exp(-3.2 * dt)

      // Grip: lateral acceleration capped by the curve (and halved-ish under the brake: a trail-brake
      // breaks traction — that is how a drift is started on purpose).
      const beta = Math.atan2(this.lateral, Math.max(this.speed, 1))
      const ab = Math.abs(beta)
      curve = this.spin > 0 ? Math.min(curveOf(ab), 0.3) : curveOf(ab)
      const brakeGrip = c.brake && !this.airborne && !this.cooling ? H.driftBrakeGrip : 1
      // Ground effect grows with speed like downforce: the turn rate grip can hold is gripK + gripQ·v,
      // so a slow start is loose and twitchy, and flat-out is planted.
      const gripAcc = (this.airborne ? H.airControl : 1) * ((H.gripK * (1 + A * 0.2) + H.gripQ * hs0) * hs0 + H.gripLow) * curve * brakeGrip * WORLD_GRIP
      const dl = Math.sign(this.lateral) * Math.min(Math.abs(this.lateral), gripAcc * dt)
      this.lateral -= dl
      // (Energy: the slide joins the forward speed as a vector, never added to it. A carve keeps most
      // of it; a slide scrubs.)
      this.speed = Math.sqrt(this.speed * this.speed + dl * dl * (ab < peak * 1.4 ? 0.85 : 0.3))
      if (ab > peak && !this.airborne) this.speed *= 1 - Math.min(0.4, (ab - peak) * 0.28) * dt
      this.slip = beta
      // Grip load for the gauge: 1 = at the limit (the peak slip angle, or the turn rate grip can hold).
      const omegaMax = H.gripK * (1 + A * 0.2) + H.gripQ * hs0 + H.gripLow / Math.max(hs0, 50)
      this.gripLoad = this.airborne ? 0 : Math.max(ab / peak, Math.abs(this.yawRate) / omegaMax * brakeGrip ** -1)
      this.spinRisk = this.airborne ? 0 : THREE.MathUtils.clamp((ab - peak) / (H.spinSlip + A * 0.35 - peak), 0, 1)

      // Spin-out: past the spin angle at speed, control is gone. Fast enough: it flips too.
      if (!this.cooling && !this.airborne && ab > H.spinSlip + A * 0.35 && hs0 > 300) this.startSpin(hs0 > 1150 && ab > H.spinSlip + 0.2)
      if (this.tumble > 0) this.tumble = Math.max(0, this.tumble - dt / 1.25)

      // Drift boost: charge while sliding under control; straighten out to release it.
      const drifting = !this.cooling && !this.airborne && this.spin <= 0 && ab > 0.17 && ab < H.spinSlip && hs0 > 400
      if (this.cooling) this.drift = 0
      this.drifting = drifting
      if (drifting) this.drift = Math.min(2.6, this.drift + dt * (0.7 + ab * 2))
      else if (this.drift > 0) {
        if (ab < 0.1) {
          const lvl = this.drift >= 2 ? 2 : this.drift >= 0.9 ? 1 : 0
          if (lvl) { this.speed += (lvl === 2 ? 1.1 : 0.6) * MACH; this.onDriftBoost?.(lvl) }
          this.drift = 0
        } else this.drift = Math.max(0, this.drift - dt * 0.6)
      }
    }
    if (this.tumble > 0 && free) this.tumble = Math.max(0, this.tumble - dt / 1.25)

    // ── ground effect / flight ──
    const g0 = this.ground(this.pos.x, this.pos.z)
    this.groundY = g0
    const ax = this.vel.x, az = this.vel.z
    const hs = hyp(ax, az) || 1
    const ux = ax / hs, uz = az / hs
    // Slope along the direction of travel, here and 40 m on.
    const gA = this.ground(this.pos.x + ux * 20, this.pos.z + uz * 20)
    const gB = this.ground(this.pos.x - ux * 20, this.pos.z - uz * 20)
    const gC = this.ground(this.pos.x + ux * 60, this.pos.z + uz * 60)
    const slope = (gA - gB) / 40
    const slopeAhead = (gC - gA) / 40
    const ride = g0 + H.hover
    // (Steeper than a landform's skirt, ~1:1.1: the hover rides down a flank and only falls off a real
    //  face. At −0.7 every skirt was a cliff — a W-only drive spent a third of its time falling.)
    // The mountain's slope: the hill pulls you on (the drag above the throttle's level sets how fast it carries you).
    // (Its pull taken at no more than a 7% grade downhill: the mountain's pitches run to 26% so you see the descent,
    //  and at full strength they flung the field past Mach 14.)
    if (this.slopeG && !this.airborne) this.speed = Math.max(0, this.speed - this.slopeG * THREE.MathUtils.clamp(slope, -0.07, 0.6) * dt)
    if (!this.airborne && (this.cliffs || this.dropOff) && slope < -1.4) {
      // Off the edge of a mesa: keep the height and fall from it. (With no more lift than a crest's
      // launch: riding up a landform's flank the hover climbs at hundreds of m/s, and kept, that threw
      // the craft 1.5–2.5 km into the sky off a lip.)
      this.airborne = true
      this.airTime = 0
      this.vy = THREE.MathUtils.clamp(this.vy, 0, 10 + 2 * m)
      this.onLaunch?.(0)
    }
    if (!this.airborne) {
      const terrainVy = slope * hs
      // Launch: rising, and the ground is about to fall away faster than the ground effect can hold.
      // (The bar rises with speed: at Mach 6 every dune was a ramp and the craft lived in the air.)
      // (FREE ROAM — `cliffs` — holds the ground harder: a crest takes half as much again to let go,
      //  and its hop is low and short, ~1.3 s at Mach 6. Driving W-only, the hover was in the air 40%
      //  of the time on hops alone.)
      // (Sure-launch courses: the crest within the next step counts too — at Mach 13 a 74 m step strode over the window where
      //  the 20–60 m look-ahead had passed the crest and the ±20 m slope was still rising, and riding over kept full speed:
      //  jump 1 launched 81–88% of the time at Mach 13–14, 13 of 20 at IMPOSSIBLE, the IDEAL skipped it — the code critic,
      //  round 3.)
      let sA = slopeAhead
      if (LAUNCH.sure) { const L = hs * dt; if (L > 40) { const n1 = this.ground(this.pos.x + ux * (L + 20), this.pos.z + uz * (L + 20)), n0 = this.ground(this.pos.x + ux * (L - 20), this.pos.z + uz * (L - 20)); sA = Math.min(sA, (n1 - n0) / 40) } }
      const lThr = (LAUNCH_DV + 0.05 * hs) * (this.cliffs ? 1.5 : 1)
      let go = slope > 0.02 && (slope - sA) * hs > lThr, lVy = terrainVy
      // (Crest courses, IMPOSSIBLE's rivals: their 1.3× steps, 76–91 m at Mach 10–12, strode over a ridge's launch window,
      //  and the 1–3 that never left the ground took the podium — the code critic, BLACK ICE round 3. The step's midpoint
      //  tested too; only they take this path, so the IDEAL, the ROGUE and every lower level are untouched.)
      if (!go && LAUNCH.crest && this.unwreckable && hs * dt > 50) {
        const hh = hs * dt * 0.5, mx = this.pos.x + ux * hh, mz = this.pos.z + uz * hh
        const mA = this.ground(mx + ux * 20, mz + uz * 20), mB = this.ground(mx - ux * 20, mz - uz * 20), mC = this.ground(mx + ux * 60, mz + uz * 60)
        const ms = (mA - mB) / 40
        if (ms > 0.02 && (ms - (mC - mA) / 40) * hs > lThr) { go = true; lVy = ms * hs }
      }
      if (go) {
        this.airborne = true
        this.airTime = 0
        // (Toned down: ~3.5 s of air at Mach 11, ~2.5 s at Mach 6.)
        this.vy = Math.min(lVy, this.cliffs ? 10 + 2 * m : 18 + 4 * m)
        this.launchVy = this.vy
        this.onLaunch?.(this.vy)
      } else {
        const w = H.hoverW
        // Feed-forward on the slope, spring on the error.
        const err = ride - this.pos.y
        this.vy += (terrainVy - this.vy) * Math.min(1, dt * 18) + (w * w * err - 2 * w * (this.vy - terrainVy)) * dt * 0.25
        this.pos.y += this.vy * dt
        if (this.pos.y < g0 + 1.2) { this.pos.y = g0 + 1.2; this.vy = Math.max(this.vy, terrainVy) }
      }
    }
    if (this.airborne) {
      this.airTime += dt
      // (FREE ROAM: falling, the ground effect pulls it down harder — a hop comes back to the ground.)
      // (A mountain's steps too: off a 170 m serac step at Mach 10 you would overfly the next terrace.)
      this.vy -= (GRAVITY * ((this.cliffs || this.dropOff) && this.vy < 0 ? 1.8 : 1) + (c.brake && this.tumble <= 0 ? 120 : 0)) * dt
      this.pos.y += this.vy * dt
      // On a ramp's rising face the ground climbs far faster than the launch (~1 km/s at Mach 10
      // against ~75 m/s): it re-landed the next frame, on every course — "sticky to the floor". Riding
      // the face to the crest makes the launch real.
      if (LAUNCH.crest && this.airTime < 0.15 && this.pos.y <= ride) {
        this.pos.y = ride
        this.vy = Math.max(this.vy, this.launchVy)
      } else if (this.pos.y <= ride && this.airTime < 0.8 && slope > 0.01) {
        this.pos.y = ride
        this.vy = Math.max(this.vy, Math.min(slope * hs, this.cliffs ? 10 + 2 * m : 18 + 4 * m))
      } else if (this.pos.y <= (LAUNCH.sure && this.airTime < 0.12 ? g0 + 1.2 : ride)) {
        const terrainVy = slope * hs
        // (Against a rising slope at Mach speeds the raw number is hundreds of m/s: it is felt —
        // squash, dust, thump — but never damages. Landings are safe while in control.)
        const impact = Math.min(150, Math.max(0, terrainVy - this.vy))
        this.airborne = false
        this.pos.y = ride
        this.vy = terrainVy
        this.squash = Math.min(1, impact / 70)
        // Soft by design: you landed it. A little speed for a hard one; hull only past brutal.
        if (impact > 30) this.speed *= 1 - Math.min(0.06, (impact - 30) / 2000)
        if (this.airTime > 0.15) this.onLand?.(impact, this.airTime)
        // Landed crooked (the nose turned away from the travel in the air): it bites and spins.
        const lb = Math.abs(Math.atan2(this.lateral, Math.max(this.speed, 1)))
        if (this.spin <= 0 && this.recover <= 0 && this.tumble <= 0 && this.airTime > 0.3) {
          if (lb > 1.15 + this.assist * 0.3 && hs > 700) this.startSpin(true)
          // (0.62 until 2026-11-28: a little crooked now bites too.)
          // (At speed only: at walking pace a crooked landing span you out with the freeze, the whirl and the crash.)
          else if (lb > 0.5 + this.assist * 0.3 && hs > 300) this.startSpin(false)
        }
      }
    }
    this.squash = Math.max(0, this.squash - dt * 3.5)
    this.agl = this.pos.y - g0

    const lat = this.lateral + this.side
    if (this.spin > 0 || this.recover > 0) this.vel.set(this.spinVx, this.vy, this.spinVz)
    else this.vel.set(this.fwd.x * this.speed + this.right.x * lat, this.vy, this.fwd.z * this.speed + this.right.z * lat)
    this.pos.x += this.vel.x * dt
    this.pos.z += this.vel.z * dt
    // (The ground step above used the height before this move: at Mach 8 that is 20 m back, and rising
    //  ground could put the hull a little into it for a step. Never under the surface where it is now.)
    {
      const gN = this.ground(this.pos.x, this.pos.z)
      if (this.pos.y < gN + 1.2) this.pos.y = gN + 1.2
    }

    // ── visual attitude ──
    // Floaty: bank and pitch are under-damped springs (they lean, overshoot a touch, settle).
    const bankT = THREE.MathUtils.clamp(this.yawRate * 0.42 + Math.sin(this.slip) * 0.3 + (this.side / 400) * 0.3, -0.6, 0.6)
    this.bankV += ((bankT - this.bank) * 55 - this.bankV * 6.5) * dt
    this.bank += this.bankV * dt
    let pitchT: number
    if (this.airborne) {
      // Nose on the flight path; levelling toward the ground's slope as it comes up.
      const path = -Math.atan2(this.vy, hs) * 0.8
      const lvl = THREE.MathUtils.clamp(1 - this.agl / 40, 0, 1)
      pitchT = THREE.MathUtils.lerp(path, -Math.atan(slope), lvl * 0.8)
    } else {
      pitchT = -Math.atan(slope) - THREE.MathUtils.clamp(this.accel / 600, -0.08, 0.1)
    }
    this.pitchV += ((pitchT - this.pitch) * 40 - this.pitchV * 6) * dt
    this.pitch += this.pitchV * dt

    this.collide(world)
  }

  /** Travel during a spin-out: world-space, independent of the whirling nose. */
  spinVx = 0
  spinVz = 0
  /** After the spin: the nose settling back onto the travel (seconds left). */
  recover = 0
  private spinTime = 0

  startSpin(flip: boolean): void {
    if (this.spin > 0 || this.recover > 0 || this.crashing) return
    const lat = this.lateral + this.side
    this.spinVx = this.fwd.x * this.speed + this.right.x * lat
    this.spinVz = this.fwd.z * this.speed + this.right.z * lat
    // The violent one in a race (fast, far past the spin angle, or landed crooked at speed): it does not roll and
    // land — an edge digs in and it goes over, a crash.
    if (flip && this.raceRules && !this.unwreckable) { const hs = hyp(this.spinVx, this.spinVz); this.trip(hs, hs * 0.8); return }
    this.spin = 3
    this.spinTime = 0
    this.drift = 0
    // Whirl the way it was already going: fast, decaying — about one and a quarter turns.
    const dir = Math.abs(this.yawRate) > 0.2 ? Math.sign(this.yawRate) : this.slip > 0 ? -1 : 1
    this.yawRate = dir * (7.5 + rand() * 2)
    if (flip) {
      this.tumble = 1
      this.tumbleDir = this.slip > 0 ? 1 : -1
      this.airborne = true
      this.airTime = 0
      this.vy = 22
      this.spinVx *= 0.62
      this.spinVz *= 0.62
      this.hull -= 22
      this.sinceHurt = 0
    }
    this.onSpin?.(flip)
  }

  /** Tripped in a spin: sliding sideways at `vLat` m/s an edge digs into the ground and it flips over — a crash
   *  that carries on the way it was sliding, tumbling (as through a spire: half the speed). */
  private trip(hs: number, vLat: number): void {
    const tx = this.spinVx / (hs || 1), tz = this.spinVz / (hs || 1)
    this.vel.set(this.spinVx, this.vy, this.spinVz)
    this.scrapeAt.set(this.pos.x + tx * 3, this.pos.y - 0.5, this.pos.z + tz * 3)
    this.hitFixed = -1
    this.spin = 0; this.recover = 0
    this.startCrash(Math.min(4, 0.3 + (vLat / 600) * 0.7), -tx, -tz, true)
  }

  /** The spin-out itself: the hull whirls, the travel carries on and scrubs, control comes back. */
  private spinStep(dt: number): void {
    const travel = Math.atan2(this.spinVx, this.spinVz)
    if (this.spin > 0) {
      this.spinTime += dt
      this.heading += this.yawRate * dt
      this.yawRate *= Math.exp(-1.05 * dt)
      const k = Math.exp(-(this.airborne ? 0.05 : 0.38) * dt)
      this.spinVx *= k
      this.spinVz *= k
      this.spin -= dt
      if (this.spin <= 0 || (this.spinTime > 0.8 && Math.abs(this.yawRate) < 1.1)) {
        this.spin = 0
        this.recover = 0.7
      }
    } else {
      // Recovering: the nose eases round onto the travel, then grip takes over again.
      let dh = travel - this.heading
      dh = Math.atan2(Math.sin(dh), Math.cos(dh))
      this.heading += dh * (1 - Math.exp(-7 * dt))
      this.yawRate = 0
      this.recover -= dt
      if (this.recover <= 0 || Math.abs(dh) < 0.04) this.recover = 0
    }
    this.updateAxes()
    const hs = hyp(this.spinVx, this.spinVz)
    this.speed = hs
    this.lateral = 0
    this.side = 0
    let sl = travel - this.heading
    sl = Math.atan2(Math.sin(sl), Math.cos(sl))
    // A race: sliding sideways fast, an edge can catch and it flips — the faster the slide, the likelier (about one
    // spin in three at Mach 3 sideways, nearly every one at Mach 6). The simulation's own dice: replays repeat it.
    if (this.raceRules && this.spin > 0 && !this.airborne && !this.unwreckable) {
      const vLat = hs * Math.abs(Math.sin(sl))
      if (vLat > 650 && rand() < ((vLat - 650) / 1100) * dt) { this.trip(hs, vLat); return }
    }
    this.slip = -sl
    this.gripLoad = 0
    this.spinRisk = this.spin > 0 ? 1 : 0
    this.drifting = false
    if (this.recover === 0 && this.spin === 0) this.setHorizontal(this.spinVx, this.spinVz)
  }

  /**
   * A crash: the craft bounces off what it hit (normal speed reflected at 0.3, the rest scrubbed),
   * is thrown into the air and cartwheels — pitch, roll and yaw at rates set by how hard it was —
   * then bounces and grinds along the sand until it stops. (nx, nz): away from the obstacle.
   */
  startCrash(sev: number, nx: number, nz: number, through = false): void {
    if (this.crashing || this.dead) return
    this.crashSev = sev
    this.crashThrough = through
    this.crashSpeed = Math.hypot(this.vel.x, this.vel.y, this.vel.z)
    // (How big: Mach 2.5 → 0, Mach 10 → 1. A fast wreck keeps far more of its way — it cartwheels on for kilometres
    //  instead of stopping short at 650 m/s, whatever it hit at: "a mach 5 or mach 10 wrek would be HUGE", the user.)
    const huge = Math.min(1, Math.max(0, (this.crashSpeed / MACH - 2.5) / 7.5))
    // Off the rock, not back up the track: the tangential part carries on, a share of the original
    // momentum skids it round the obstacle, the normal part bounces weakly. Low and fast — it
    // cartwheels and grinds along the sand rather than flying.
    const vx = this.vel.x, vz = this.vel.z
    const vn = vx * nx + vz * nz
    const tx = vx - vn * nx, tz = vz - vn * nz
    const sp = hyp(vx, vz) || 1
    let cx = tx * 0.6 + (vx / sp) * sp * 0.22 - Math.min(vn, 0) * 0.25 * nx + nx * 35
    let cz = tz * 0.6 + (vz / sp) * sp * 0.22 - Math.min(vn, 0) * 0.25 * nz + nz * 35
    // Head-on, the tangential part is ~0: glance it off to one side instead of straight back.
    if (hyp(tx, tz) < sp * 0.3) { const sd = rand() < 0.5 ? 1 : -1; cx += -nz * sd * sp * 0.25; cz += nx * sd * sp * 0.25 }
    const ch = hyp(cx, cz)
    const capH = 650 + huge * Math.max(0, 0.45 * sp - 650)
    if (ch > capH) { cx *= capH / ch; cz *= capH / ch }
    // Through a spire it broke: most of the momentum carries on the way it was going (half the speed, a few
    // degrees off line) — the wreck, its pieces and its fire all go on together. (A rock that stood stops you:
    // the bounce above, capped.)
    if (through) {
      const a = (rand() - 0.5) * 0.25, c = Math.cos(a), s = Math.sin(a)
      cx = (vx * c - vz * s) * 0.5; cz = (vx * s + vz * c) * 0.5
    }
    this.crashVel.set(cx, 8 + Math.min(20, sev * 7) + huge * 30, cz)
    const k = Math.min(1.6, 0.5 + sev) + huge * 0.8
    const r = () => (rand() < 0.5 ? -1 : 1) * (0.6 + rand() * 0.6)
    this.crashW.set(r() * 9 * k, r() * 5 * k, r() * 13 * k)
    this.crashRot.set(0, 0, 0)
    this.crashing = true
    this.crashT = 0
    this.crashGround = false
    this.spin = 0
    this.recover = 0
    this.tumble = 0
    this.drift = 0
    this.airborne = true
    this.hull -= Math.min(65, 18 + sev * 40)
    this.sinceHurt = 0
    // (Not from a scrape — a racer's bump, FREE ROAM's hit on the ground: the last scrape point is stale, anywhere; the
    //  blast went off there, kilometres away. Where the craft is.)
    if (this.scrapeAt.distanceToSquared(this.pos) > 30 * 30) this.scrapeAt.set(this.pos.x, this.pos.y - 0.5, this.pos.z)
    this.onCrashStart?.(sev, this.hull <= 0, this.scrapeAt.x, this.scrapeAt.y, this.scrapeAt.z, nx, nz)
  }

  private readonly cobs: Obstacle[] = []
  private crashStep(dt: number, world: World): void {
    this.crashT += dt
    const cv = this.crashVel
    cv.y -= 34 * dt
    this.pos.addScaledVector(cv, dt)
    const g = this.ground(this.pos.x, this.pos.z)
    this.crashGround = false
    if (this.pos.y < g + 1.1) {
      this.pos.y = g + 1.1
      if (cv.y < -6) {
        const impact = -cv.y
        cv.y = impact * 0.34
        // Each bounce kicks the tumble about.
        this.crashW.x += (rand() - 0.5) * impact * 0.12
        this.crashW.z += (rand() - 0.5) * impact * 0.16
        this.onBounce?.(impact)
      } else { cv.y = Math.max(cv.y, 0); this.crashGround = true }
    }
    const hs = hyp(cv.x, cv.z)
    if (this.crashGround) {
      // Grinding along the sand: friction on the speed and on the spin; it settles flat.
      const f = Math.exp(-1.5 * dt)
      cv.x *= f; cv.z *= f
      this.crashW.multiplyScalar(Math.exp(-2.6 * dt))
      this.crashRot.x *= Math.exp(-2 * dt)
      this.crashRot.z += (Math.round(this.crashRot.z / Math.PI) * Math.PI - this.crashRot.z) * Math.min(1, dt * 2)
    } else {
      this.crashW.multiplyScalar(Math.exp(-0.25 * dt))
      // A tumbling wreck in the air: drag growing with the square of its speed (it barely matters below the
      // old 650 m/s; through a broken spire at Mach 5 it is what slows the wreck before it lands).
      const f = 1 / (1 + 1.2e-4 * hs * dt)
      cv.x *= f; cv.z *= f
    }
    this.crashRot.addScaledVector(this.crashW, dt)
    // Rock still stops a wreck.
    const n = world.near(this.pos.x, this.pos.z, this.pos.y, 20, this.cobs)
    for (let i = 0; i < n; i++) {
      const o = this.cobs[i]
      const dx = this.pos.x - o.x, dz = this.pos.z - o.z, d = hyp(dx, dz)
      if (d >= o.cr + 2) continue
      const nx = dx / (d || 1), nz = dz / (d || 1)
      // (At most 25 m a step: coming down onto a landform from above put the wreck deep inside it, and
      //  one push threw it 100+ m sideways. Now it slides off over a few frames.)
      const push = Math.min(o.cr + 2 - d, 25)
      this.pos.x += nx * push; this.pos.z += nz * push
      const vn = cv.x * nx + cv.z * nz
      if (vn < 0) { cv.x -= 1.3 * vn * nx; cv.z -= 1.3 * vn * nz; this.onBounce?.(-vn * 0.5) }
    }
    this.vel.copy(cv)
    this.speed = hs
    this.lateral = 0
    this.side = 0
    this.vy = cv.y
    this.agl = this.pos.y - g
    this.yawRate = 0
    this.boost = 0
    this.throttle = 0
    if (this.crashT > 3.6 || (this.crashGround && hs < 60 && this.crashT > 1.5)) {
      this.crashing = false
      if (this.hull <= 0) this.dead = true
      this.recovered = true
    }
  }

  /** Rock: push out along the true surface normal; keep the tangential speed (a glancing hit scrapes,
   *  a head-on one stops you hard); turn the nose part-way along the wall. */
  /** Tools: no rock collisions (handling tests on open ground). */
  noCollide = false
  /** IMPOSSIBLE rivals: a hard hit glances off instead of wrecking. */
  unwreckable = false
  /** The surface the hover rides (FREE ROAM swaps in World.surfaceAt: up the landforms). */
  ground: (x: number, z: number) => number = groundH
  /** FREE ROAM: a drop steeper than a landform's flank is a cliff edge — off it you fall, not slide down the face; hops are lower and fall faster. */
  cliffs = false
  /** FREE ROAM's damage is the game's (main.ts): when set, a rock hit is reported here — the speed into
   *  it (m/s), and whether it was solid (a landform or a gorge wall, not a boulder) — and slides along
   *  instead of wrecking or costing this hull. */
  onRockFree: ((impact: number, solid: boolean) => void) | null = null
  private collide(world: World): void {
    if (this.noCollide) return
    // Swept: at Mach 8+ a step is longer than a spire is wide. Walk the step in 12 m samples and stop
    // at the first one inside rock, then resolve there.
    const sx = this.pos.x - this.prev.x, sz = this.pos.z - this.prev.z
    const len = hyp(sx, sz)
    if (len > 12) {
      const steps = Math.ceil(len / 12)
      const n0 = world.near(this.prev.x + sx / 2, this.prev.z + sz / 2, this.pos.y, len / 2 + 40, this.obs)
      if (n0 > 0) {
        outer: for (let k = 1; k < steps; k++) {
          const x = this.prev.x + (sx * k) / steps, z = this.prev.z + (sz * k) / steps
          for (let i = 0; i < n0; i++) {
            const o = this.obs[i]
            if (hyp(x - o.x, z - o.z) < o.cr + 2.6) { this.pos.x = x; this.pos.z = z; break outer }
          }
        }
      }
    }
    const n = world.near(this.pos.x, this.pos.z, this.pos.y, 40, this.obs)
    for (let i = 0; i < n; i++) {
      const o = this.obs[i]
      const dx = this.pos.x - o.x
      const dz = this.pos.z - o.z
      const d = hyp(dx, dz)
      const rr = o.cr + 2.6
      if (d >= rr) continue
      const nx = dx / (d || 1)
      const nz = dz / (d || 1)
      // (Capped per step, like the wreck's: falling onto a landform's shoulder from a jump put the craft
      //  inside it, and one push threw it up to 190 m sideways.)
      const push = Math.min(rr - d, 25)
      this.pos.x += nx * push
      this.pos.z += nz * push
      const vx = this.vel.x, vz = this.vel.z
      const vn = vx * nx + vz * nz
      if (vn >= 0) continue
      const e = o.big ? 0.25 : 0.35
      const tx = vx - vn * nx, tz = vz - vn * nz
      const tl = hyp(tx, tz)
      // Friction: proportional to how hard you hit.
      // (A soft wall — GIANTS' hollow — glances: the speed along it nearly all kept, a small push off it; a 2° brush at Mach
      //  10 span you out and usually wrecked you, against the design's "its walls glance, never stop" — the code critic,
      //  round 2.)
      const fr = o.soft ? 0.97 : Math.max(0, 1 - (o.big ? 0.9 : 0.5) * (-vn) / Math.max(tl + -vn, 1))
      const nvx = tx * fr - (o.soft ? 0.1 : e) * vn * nx
      const nvz = tz * fr - (o.soft ? 0.1 : e) * vn * nz
      const sev = -vn / 600
      // Hard into rock: not a deflection — a wreck. Off the race, only a real hit: more than 300 m/s into a big
      // rock (a shallow one at Mach 5 scrapes; walls and trackside blocks only ever glance you off). In a race
      // (raceRules) anything but a slow touch: 80 m/s into a rock, 110 into a gorge wall, 200 into a block.
      const lim = o.soft ? Infinity : this.raceRules ? (o.big ? 80 : o.wall ? 110 : 200) : o.big ? 300 : Infinity
      if (-vn > lim && this.ghost <= 0 && !this.unwreckable && !this.onRockFree) {
        this.scrapeAt.set(o.x + nx * o.cr, this.pos.y - 0.5, o.z + nz * o.cr)
        // Hard enough (over ~1,200 m/s into it, Mach 3.5) a course spire does not survive it: it shatters and
        // the wreck carries on through where it stood. (A mesa or a butte stays.)
        const fi = o.fixedI ?? -1
        const through = fi >= 0 && sev > 2 && world.breakable(fi)
        if (through) world.breakFixed(fi)
        this.hitFixed = through ? fi : -1
        this.startCrash(sev, nx, nz, through)
        return
      }
      // Nose follows the new direction part of the way (a deflection, not a snap).
      let nh = Math.atan2(nvx, nvz)
      // (FREE ROAM: the nose is put along the face, a few degrees out, the way it was already going —
      //  the craft runs on beside it. Part-way, W drove it back into a gorge wall every few seconds; onto
      //  the bounce, it crossed the gorge into the other wall: Mach 5 hits until the hull was gone.)
      if (this.onRockFree || o.soft) {
        const s = this.fwd.x * -nz + this.fwd.z * nx >= 0 ? 1 : -1
        nh = Math.atan2(-nz * s + nx * 0.1, nx * s + nz * 0.1)
      }
      let dh = nh - this.heading
      dh = Math.atan2(Math.sin(dh), Math.cos(dh))
      // (By how hard it was: a touch at a crawl only nudges the nose, a real hit turns it — at a fixed share, a bump
      //  at Mach 0.1 swung the nose, and the camera behind it, up to 90° in one step: "like a Mach 100 collision",
      //  the player.)
      const hard = THREE.MathUtils.smoothstep(-vn, 15, 260)
      // (And never all at once: at most ~2-9° a step, so even a hard hit turns it over a few frames — at 54° a step a
      //  head-on bump at Mach 1 flung the camera round.)
      dh = THREE.MathUtils.clamp(dh, -(0.035 + 0.12 * hard), 0.035 + 0.12 * hard)
      this.heading += dh * (this.onRockFree || o.soft ? 1 : o.big ? 0.65 : 0.3) * (0.2 + 0.8 * hard)
      this.updateAxes()
      // IMPOSSIBLE rivals slide along the rock at full speed (only its direction changes) — turned at most 25° from where
      // they were going: a glance, never a bounce (on a round chimney, near head-on, the tangent pointed across or back
      // up the track and the rival was thrown 1.5–6.9 km off the course at Mach 8 — SULPHUR's code critic, round 2).
      if (this.unwreckable) {
        // (Against the direction at the first hit for a moment after it, and the nose turned with it: per step, two props
        //  on consecutive steps turned a rival 48° and it slid out ~40° to its nose, 3 km off the course — DAWN BALLOONS'
        //  code critic, round 2.)
        const sp0 = hyp(this.vel.x, this.vel.z), a0 = this.glanceT > 0 ? this.glanceA : Math.atan2(this.vel.x, this.vel.z)
        if (this.glanceT <= 0) this.glanceA = a0
        this.glanceT = 0.3
        let da = Math.atan2(nvx, nvz) - a0
        da = Math.atan2(Math.sin(da), Math.cos(da))
        const a1 = a0 + THREE.MathUtils.clamp(da, -0.436, 0.436)
        this.setHorizontal(Math.sin(a1) * sp0, Math.cos(a1) * sp0)
        this.heading = a1; this.updateAxes()
      }
      else this.setHorizontal(nvx, nvz)
      this.yawRate *= 0.3
      // (A race: clipping the rock at speed — it survived, just — kicks the tail out: a spin-out.)
      // (From 60 m/s into it: at 35, a 3° graze at Mach 1.75 span you out.)
      if (this.raceRules && -vn > 60 && hyp(nvx, nvz) > 600 && !this.unwreckable && !o.soft) this.startSpin(false)
      this.scrape = Math.min(1, this.scrape + 0.5 + sev)
      this.scrapeAt.set(o.x + nx * o.cr, this.pos.y - 0.5, o.z + nz * o.cr)
      if (sev > 0.02 || !o.big) this.onCrash?.(sev, o.big, this.scrapeAt.x, this.scrapeAt.y, this.scrapeAt.z, nx, nz)
      if (this.onRockFree) this.onRockFree(-vn, o.big || !!o.wall)
      else if (this.unwreckable) { /* no damage */ } else if (o.soft) this.hull -= 1.5 * hard
      else if (o.big) this.hull -= Math.min(45, sev * 40)
      // (A rub at a crawl costs next to nothing: 2 a step, grinding a wall slowly drained the hull.)
      else this.hull -= (2 + sev * 10) * hard
      this.sinceHurt = 0
    }
  }

  shift(dx: number, dz: number): void {
    this.pos.x += dx; this.pos.z += dz
    this.prev.x += dx; this.prev.z += dz
  }
}

const _n = new THREE.Vector3()
/** Racer-on-racer: separate, swap the closing speed (a bump that shoves), report the hit. */
export function bump(a: Player, b: Player, onHit: (a: Player, b: Player, severity: number, x: number, y: number, z: number) => void): void {
  if (a.dead || b.dead || a.ghost > 0 || b.ghost > 0 || a.crashing || b.crashing) return
  const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, dy = b.pos.y - a.pos.y
  if (Math.abs(dy) > 3.5) return
  const d2 = dx * dx + dz * dz
  const R = 7.2
  if (d2 >= R * R) return
  const d = Math.sqrt(d2) || 0.01
  _n.set(dx / d, 0, dz / d)
  const pen = R - d
  a.pos.x -= _n.x * pen * 0.5; a.pos.z -= _n.z * pen * 0.5
  b.pos.x += _n.x * pen * 0.5; b.pos.z += _n.z * pen * 0.5
  const rel = (b.vel.x - a.vel.x) * _n.x + (b.vel.z - a.vel.z) * _n.z
  // (Not closing — or not a number: a NaN here went on into both velocities, and the sound threw out of the frame.)
  if (!(rel < 0)) return
  const j = Math.min(-rel * 0.75, 220) // e = 0.5, equal mass; capped: a bump shoves, never launches
  a.setHorizontal(a.vel.x - _n.x * j, a.vel.z - _n.z * j)
  b.setHorizontal(b.vel.x + _n.x * j, b.vel.z + _n.z * j)
  a.vel.x -= _n.x * j; a.vel.z -= _n.z * j
  b.vel.x += _n.x * j; b.vel.z += _n.z * j
  const sev = -rel / 400
  if (sev > 0.15) { const d = Math.min(12, sev * 3); a.hull -= d; b.hull -= d }
  // A hard side-swipe (a race): the one hit on its flank, at speed, spins out — the other is shoved.
  if (sev > 0.3) for (const [p, s] of [[a, -1], [b, 1]] as const) {
    if (p.raceRules && !p.unwreckable && p.speed > 400 && Math.abs(_n.x * s * p.right.x + _n.z * s * p.right.z) > 0.6) p.startSpin(false)
  }
  a.sinceHurt = b.sinceHurt = 0
  onHit(a, b, sev, (a.pos.x + b.pos.x) / 2, (a.pos.y + b.pos.y) / 2, (a.pos.z + b.pos.z) / 2)
  // A real T-bone at a closing speed of 700 m/s+: both go down.
  if (sev > 1.75) { if (!a.unwreckable) a.startCrash(sev * 0.5, -_n.x, -_n.z); if (!b.unwreckable) b.startCrash(sev * 0.5, _n.x, _n.z) }
}
