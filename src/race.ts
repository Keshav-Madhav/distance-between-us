// The race: a grid of six, a countdown, three laps of 14 gates, AI rivals, positions, boost pads,
// racer-on-racer bumps, penalties for missed gates, and the finish.
//
// AI drivers steer at a point down the racing line (further the faster they go) offset into their
// own lane, ease off before sharp bends, swing out to pass, and are rubber-banded mildly toward the
// player so the race stays a race. They drive the same Player physics: the same jumps, pads, walls.
import * as THREE from 'three'
import { rand, seedRng } from './rng'
import { CFG, MACH } from './config'
import { Course, cpDir } from './course'
const _cpd: [number, number, number] = [0, 0, 0]
import { bump, Player, type Controls } from './player'
import type { World } from './world'
import type { NetTrack } from './net/remote'
import { FlightCraft, ORBIT_F, orbitAir, type FlightControls } from './flight'
import { FOLD_BOOST, FOLD_TIME, type AirTrack } from './airtrack'
import { layoutStormTrees, STRIKE_AHEAD, type StormTree } from './stormtrees'
import { GATE_WALL, layoutRuins, PILLAR_C } from './lostcity'
import { type Bomb, CRATER_D, CRATER_R, FLIGHT_S, HIT_R, layoutBombs, LEAD_S } from './eruption'
import { clearAt, layoutBalloons } from './balloons'
import { MAX_MOUNDS, setMounds } from './terrain'
import { FLOOD_T, floodLevel, groundH, RE, reRunwayX } from './terrain'
/** √(a² + b²): Math.hypot allocated a number on every call in the step code (audit, 2026-11-28). */
const hyp = (a: number, b: number): number => Math.sqrt(a * a + b * b)
const _aim = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _eul = new THREE.Euler()

export interface Racer {
  /** Your wreck, at rest or tumbling, waiting for the repair (main.ts: R after a 1.5 s look, or by itself). */
  waitRepair?: boolean
  /** RE-ENTRY: its place in the parked field — the order it finished in (rollOut). */
  parkSlot?: number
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
  /** How far its nose is ahead of where it is (m, its model's): the finish is timed at the nose, as a photo judges it. */
  nose: number
  place: number
  prog: number
  // AI
  skill: number
  lane: number
  laneT: number
  /** FLASH FLOOD: the dry lane it's heading for, and when it last looked (race clock). */
  dryLane?: number
  dryT?: number
  /** FLASH FLOOD: how wide the dry band it rides is (m) — its weave scaled to it. */
  dryW?: number
  stuck: number
  /** Stall watch (rivals): its course index a few seconds ago and when; how many stalled respawns from one gate. */
  stallI?: number
  stallT?: number
  stallGate?: number
  stallN?: number
  controls: Controls
  padCool: number
  respawnT: number
  /** Debug: the lane the AI last aimed at. */
  aimLane?: number
  /** DUEL at IMPOSSIBLE: ROGUE — this racer replays the no-rules optimal run instead of driving. */
  replay?: Float32Array | null
  /** An ORBIT race (course.def.air): its flight craft (yours is main.ts's), its pilot's controls, its lane's
   *  height (m, with `lane` across), a curtain fold's boost still to come (s) and the last curtain taken. */
  fl?: FlightCraft
  fc?: FlightControls
  laneY?: number
  foldT?: number
  foldLast?: number
  /** The launch at GO (ORBIT race): the speed still to come (m/s), over the launch's last seconds. */
  launchV?: number
  launchT?: number
  /** Curtain folds taken this race. */
  folds?: number
  /** AVALANCHE: the race clock when the snow took it (it is out: `finished`, ranked below every finisher). */
  buried?: number
  /** LAN party: someone else's craft (or the host's AI, on a guest) — a puppet driven from the network (src/net/remote.ts),
   *  not simulated here. Its gates and finish come from its owner. */
  net?: NetTrack | null
  /** LAN party: its slot on the grid (the lobby's order), the same on every machine. */
  gridSlot?: number
  /** LAN party: the player's id, for a puppet that is a person (an AI puppet has none). */
  pilot?: string
}

/** ROGUE's recording: from the start (race clock 0), every 2 sim steps: x, y, z, heading, bank, pitch. */
/** An ORBIT race's launch at GO: how long it takes to throw the field to orbital speed (s). */
const LAUNCH_T = 1.2
export const ROGUE_N = 6, ROGUE_DT = 2 / 60
/** AVALANCHE's grid (docs/AVALANCHE.md): the snow breaks from the release zone at the mountain's top and pours down
 *  behind the grid while the camera watches it (the shot), the view swings round behind you (`AVAL_SETTLE`), then
 *  3-2-1. From the menu all of it (10.2 s, the first 0.8 under the menu's fade); a restart cuts in near the shot's
 *  end (6.2 s). */
export const AVAL_GRID = 10.2, AVAL_GRID_SHORT = 6.2, AVAL_SETTLE = 1.6
/** The snow `c` seconds before GO: loosed under the cornice 11.8 km above the start line (1,850 m higher) as the grid
 *  forms, up to Mach 3 down the headwall in 2.5 s and on at that, 2.6 km above the line at GO. (It waited, still,
 *  3.2 km up for GO: "have it start a while back… a tich closer when starting and slightly faster", the player,
 *  2026-11-30. Gathering speed all the way to GO, it came only 1.7 km down while the intro watched it.) The same
 *  for every grid's length — a restart's grid starts later on it. */
const AV_SGO = -2600, AV_VGO = 3 * MACH, AV_ACC = 2.5
const AV_S0 = AV_SGO - AV_VGO * (AVAL_GRID - AV_ACC / 2)
function avalOnGrid(c: number, A: { s: number; v: number; t: number }): void {
  const t = THREE.MathUtils.clamp(AVAL_GRID - c, 0, AVAL_GRID), a = AV_ACC
  A.s = AV_S0 + AV_VGO * (t < a ? t ** 3 / a ** 2 - t ** 4 / (2 * a ** 3) : t - a / 2)
  A.v = AV_VGO * THREE.MathUtils.smoothstep(t, 0, a)
  A.t = t
}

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
  /** THUNDERHEAD: lightning took storm tree k (it burns and falls — src/stormtrees.ts). */
  stormStrike?(k: number): void
  /** EJECTA: bomb k thrown from the summit (its ring shows where it will land), and landed — `hit` the racers it wrecked
   *  (src/eruption.ts). */
  bombThrown?(k: number): void
  bombLand?(k: number, hit: Racer[]): void
  /** An ORBIT race: a racer burnt up in the air, or met the debris. */
  wrecked?(r: Racer, kind: 'heat' | 'debris' | 'ground' | 'rock'): void
  /** An ORBIT race: a racer took a curtain's fold (its boost). */
  fold?(r: Racer): void
  /** AVALANCHE: the snow loosed at GO, and a racer it has buried. */
  avalanche?(): void
  buried?(r: Racer): void
  /** The chase going for you (its lunge begins): LAST TRAIN's horn. */
  lunge?(): void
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
    // (The course's own field — a LAN party may have added racers past it, addRacer; they sit out a solo race.)
    const own = this.all.slice(0, this.baseN)
    // DUEL's rival: the field's best.
    const best = own.filter((r) => r.ai).sort((a, b) => b.skill - a.skill)[0]
    const keep = sub === 'race' ? own : sub === 'duel' ? [this.all[0], best] : [this.all[0]]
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
  /** Tests: your burner × this — a faster pilot than the autopilot (a player flat out on Shift + W). */
  testEngine = 1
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
  /** An ORBIT race (course.def.air): flown, not driven — every racer a flight craft. */
  readonly isAir: boolean
  /** Its curtains and debris (main.ts sets it) and your controls this step. */
  air: AirTrack | null = null
  meFc: FlightControls | null = null

  constructor(readonly course: Course, readonly player: Player, private readonly ev: RaceEvents) {
    this.K = course.cps.length
    this.isAir = !!course.def.air
    // (And RE-ENTRY's rings, 4–25 km apart: by passed × the mean spacing a racer passing an orbit ring fell ~10 km "behind"
    //  and passing a low one jumped ~9 km ahead — places flipped 10 → 1 → 10 at ring passes: the code critic, round 3b.)
    if ((course.def.gatesAt && !course.def.air) || course.def.air?.ringAt) {
      let acc = 0, i0 = course.cps[0].i
      this.gateDist = course.cps.map((cp) => { for (let i = i0; i < cp.i; i++) acc += hyp(course.px[i + 1] - course.px[i], course.pz[i + 1] - course.pz[i]); i0 = Math.max(i0, cp.i); return acc })
    }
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
    this.baseN = this.racers.length
    // The rivals' flight craft (yours: setMeFlight).
    if (this.isAir) for (const r of this.racers) if (r.ai) {
      r.fl = new FlightCraft(); r.fl.orbitRules = true
      // (RE-ENTRY: the race's own air down to the ground, and the ground's and the rocks' lethal hits there.)
      if (course.def.air?.model) { r.fl.airModel = course.def.air.model; r.fl.hardHits = true }
      r.fc = { pitch: 0, turn: 0, roll: 0, throttle: true, brake: false, burner: false, aim: new THREE.Vector3(0, 0, 1) }
    }
  }
  /** An ORBIT race: your flight craft (main.ts's), flown by your controls (meFc). */
  /** How many racers the course's own field has (a LAN party can add more: addRacer). */
  baseN = 0
  /** LAN party: one more racer, for a party bigger than the course's grid. Not in any race until a party lines it up. */
  addRacer(name: string, color: number): Racer {
    if (!this.all.length) this.all.push(...this.racers)
    const p = new Player()
    p.announce = false
    p.assist = 0.6
    const r = this.make(name, color, p, true, 0.8)
    // (An ORBIT race: every racer flies — a party's extra one too.)
    if (this.isAir) {
      r.fl = new FlightCraft(); r.fl.orbitRules = true
      if (this.course.def.air?.model) { r.fl.airModel = this.course.def.air.model; r.fl.hardHits = true }
      r.fc = { pitch: 0, turn: 0, roll: 0, throttle: true, brake: false, burner: false, aim: new THREE.Vector3(0, 0, 1) }
    }
    this.all.push(r)
    return r
  }
  setMeFlight(f: FlightCraft): void { this.racers[0].fl = f; f.orbitRules = true; f.airModel = this.course.def.air?.model ?? null; f.hardHits = !!f.airModel }

  private make(name: string, color: number, p: Player, ai: boolean, skill: number): Racer {
    return {
      name, color, p, ai, idx: 0, passed: 0, next: 0, finished: false, finishTime: 0, lapStart: 0, lastLap: 0, bestLap: 0,
      penalty: 0, nose: 0, place: 0, prog: 0, skill, lane: 0, laneT: 0, stuck: 0,
      controls: { steer: 0, boost: false, burner: false, brake: false, strafe: 0 }, padCool: 0, respawnT: 0,
    }
  }

  /** Line up on the grid behind the start gate. (`short`: a restart — AVALANCHE's grid cuts its intro short.) */
  reset(short = false): void {
    const c = this.course
    // The race's randomness from the course (a run is reproducible: see src/rng.ts).
    seedRng(c.def.seed * 7919 + 17)
    this.raceCount++
    this.routeRot = [0, 1, 2].map((si) => Math.floor(((Math.sin(this.raceCount * 12.9898 + si * 78.233) * 43758.5453) % 1 + 1) % 1 * 3))
    // AVALANCHE: the snow, loosed from the release zone above the grid (avalOnGrid).
    this.aval = c.def.mountain?.avalanche || c.def.chase ? { s: AV_S0, v: 0, t: 0 } : null
    // MIRROR BAY's maglev: waiting with its nose `lead` down the course (stepPacer).
    this.pacerDone = null; this.jumpStart = false
    // BULLET LINE's express (train.mach): at its speed from the first, its nose on the start line as the count shows 3.
    const tm = c.def.train?.mach
    this.pacer = c.def.train?.pace ? { s: c.def.train.lead, v: 0, cruise: false } : tm ? { s: -tm * MACH * 1.4, v: tm * MACH, cruise: true } : null
    for (const r of this.all) r.buried = undefined
    // LOST CITY: its root gates' pillars in the AI's rocks (once; the layout is the course's own — lostcity.ts).
    if (c.def.id === 'lostcity' && !this.lcRocks) {
      this.lcRocks = true
      for (const R of layoutRuins(c, c.def.seed)) if (R.kind === 'gate') {
        // (The AI's lateral is the layout's turned over: right +.)
        const i = R.i, [tx, tz] = c.tangent(i), o = -R.lat
        const P = (l: number): [number, number] => [c.px[i] - tz * l, c.pz[i] + tx * l]
        // (r: the AI's footprint r·1.8 — the pillar's 25 m and 25 more; and past each pillar its wall, as one rock out to
        //  ~480 m — past the widest lane the AI ever searches — so the only gap it finds is the gate's.)
        for (const sd of [-1, 1]) {
          // (The pillars battered: 90 m at the foot, centred PILLAR_C out, their inner faces 45 m in from it.)
          const [x, z] = P(o + sd * PILLAR_C)
          c.rocks.push({ x, z, r: 70 / 1.8, h: 250, i, lat: o + sd * PILLAR_C })
          // (lcWall, x0…z1: the wall as the map draws it — a ring 280 m across said "a spire" there.)
          const [wx, wz] = P(o + sd * (PILLAR_C + 140)), [x0, z0] = P(o + sd * (PILLAR_C + 45)), [x1, z1] = P(o + sd * GATE_WALL)
          const w = { x: wx, z: wz, r: 140 / 1.8, h: 40, i, lat: o + sd * (PILLAR_C + 140), lcWall: true, x0, z0, x1, z1 }
          c.rocks.push(w)
        }
      }
      c.rocks.sort((a, b) => a.i - b.i)
    }
    // DAWN BALLOONS: the balloons standing near the line in the AI's rocks while they are still low (src/balloons.ts — by
    // the race clock: synced at the top of each step), laid once; none, past each one's lift.
    if (c.def.id === 'balloons' && !this.balloonRocks.length) {
      for (const b of layoutBalloons(c.def.seed)) {
        if (!b.near) continue
        let i = c.startI
        while (i < c.n - 1 && c.pz[i] < b.z) i++
        const [tx, tz] = c.tangent(i), lat = (b.x - c.px[i]) * -tz + (b.z - c.pz[i]) * tx
        const rk = { x: b.x, z: b.z, r: b.r * 0.55, h: 60, i: -1e9, lat }
        c.rocks.push(rk)
        this.balloonRocks.push({ rk, i, until: clearAt(b) })
      }
      c.rocks.sort((a, b) => a.i - b.i)
    }
    // EJECTA: the eruption's bombs, none thrown; each landing zone's place in course.rocks laid once, live from its throw
    // till just after it lands (then its crater is a dip you can drive: with every zone kept, lap 2 was a slalom of
    // dozens and the field bumped itself into wrecks dodging them).
    if (c.def.id === 'ejecta') {
      if (!this.bombs.length) {
        this.bombs = layoutBombs(c, c.def.seed)
        this.bombs.forEach((B, k) => {
          for (const i of [B.i]) {
            const [tx, tz] = c.tangent(i), lat = -B.lat
            // (r: the AI's footprint r·1.8 — the hit's 60 m and 25 more for the craft: at 95, plus drive()'s 30, each zone
            //  blocked ±125 m and squeezed the salvo's gap to 20–40 m — the code critic, round 2.)
            const rk = { x: c.px[i] - tz * lat, z: c.pz[i] + tx * lat, r: 85 / 1.8, h: 10, i: -1e9, lat, storm: true as const, x0: B.x, z0: B.z, x1: B.x, z1: B.z, bomb: k }
            c.rocks.push(rk)
            this.bombRocks.push({ rk, i, k })
          }
        })
        c.rocks.sort((a, b) => a.i - b.i)
      }
      this.bombT = new Float64Array(this.bombs.length).fill(-1)
      this.bombL = new Float64Array(this.bombs.length)
      // (A key no set of craters joins to: '' — none landed — equalled it, and a restart kept the last race's 32 craters
      //  in the ground until the first landing — the code critic, round 2.)
      this.#craterKey = '-'
      this.syncBombs()
    }
    // THUNDERHEAD: the storm trees all standing; their place in course.rocks laid once (the AI's way round them, by
    // course index — the AI scans rocks in that order).
    if (c.def.storm) {
      if (!this.stormTrees.length) {
        this.stormTrees = layoutStormTrees(c, c.def.seed)
        const add: typeof this.stormRocks = []
        this.stormTrees.forEach((T, k) => {
          // (Course lateral: right +, the AI's; the layout's is the heroes' — the other way.)
          const mid = -(T.lat0 + T.lat1) / 2, half = (T.lat1 - T.lat0) / 2
          for (const i of T.is) {
            const [tx, tz] = c.tangent(i)
            // (r: the AI reads a spire's footprint as r·1.8 — the fallen length's half-width and 45 m more: the craft's own
            //  width, and at Mach 7 its lane drifts tens of metres off its aim — with 30 the field still clipped the crown.)
            // (x0…z1: its fallen length, foot to crown's tip — the map draws it; storm: CLOSE CALL leaves it be.)
            const reach = T.h * 0.8 + T.r * 0.92
            add.push({ rk: { x: c.px[i] - tz * mid, z: c.pz[i] + tx * mid, r: (half + 45) / 1.8, h: 12, i: -1e9, lat: mid, storm: true, x0: T.x, z0: T.z, x1: T.x + T.dx * reach, z1: T.z + T.dz * reach }, i, k })
          }
        })
        add.sort((a, b) => a.i - b.i)
        for (const s of add) { c.rocks.push(s.rk); this.stormRocks.push(s) }
      }
      this.stormT = new Float64Array(this.stormTrees.length).fill(-1)
      for (const s of this.stormRocks) s.rk.i = -1e9
    }
    this.racers.forEach((r, i) => { r.p.windPh = (i * 37.1) % 100; r.p.windT = 0 })
    // FLASH FLOOD: each racer's dry lane defined from the start (numbers ride in the savestate: a restored state never
    // carries one from its future).
    // (From its own grid lane: all from 0, the grid converged on the centreline and two rivals spun at 1 s every NORMAL
    //  race — the code critic, round 2.)
    if (c.def.flood) for (const r of this.racers) { r.dryLane = 0; r.dryW = 600; r.dryT = -1 }
    const start = c.cps[0]
    const heading = Math.atan2(start.tx, start.tz)
    // The player starts mid-pack (6th of 10); the rivals fill the other slots. Twenty: four abreast.
    const wide = this.racers.length > 10
    const cols = wide ? 4 : 2
    const mine = wide ? 9 : 5
    this.racers.forEach((r, k) => {
      const slot = r.gridSlot ?? (k === 0 ? mine : k <= mine ? k - 1 : k)
      const row = Math.floor(slot / cols), col = slot % cols
      const back = 60 + row * (wide ? 60 : 45)
      // (Four abreast, alternate rows staggered half a slot: nobody sits dead behind another.)
      const side = wide ? (col - 1.5) * 68 + (row % 2 ? 34 : 0) : (col === 0 ? -1 : 1) * 32
      const x = start.x - start.tx * back + start.tz * side
      const z = start.z - start.tz * back - start.tx * side
      r.p.reset(x, z, heading, 0)
      // (A mountain course: the slope pulls, and its steps drop you off their edges.)
      r.p.slopeG = c.def.mountain?.slopeG ?? 0; r.p.dropOff = !!c.def.mountain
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
      r.stuck = 0; r.stallN = 0; r.stallGate = undefined; r.stallT = undefined
      r.respawnT = 0
      r.waitRepair = false
      this.holdMe = false
      r.p.maxMach = CFG.speed.boostMach
      // The drag race tops out around Mach 11 (flat out with the burner); elsewhere the usual ceiling.
      r.p.burnMul = 1
      r.p.draftMul = r.ai ? 1 : 1.7
    })
    // An ORBIT race: the grid holds station in the air behind the start ring — rows 700 m apart, staggered up
    // and down — and goes at GO, launched at orbital speed.
    if (this.isAir) {
      const g0 = c.cps[0], wide = this.racers.length > 10, cols = wide ? 4 : 2, mine = wide ? 9 : 5
      this.racers.forEach((r, k) => {
        const f = r.fl
        if (!f) return
        const slot = r.gridSlot ?? (k === 0 ? mine : k <= mine ? k - 1 : k)
        const row = Math.floor(slot / cols), col = slot % cols
        const back = 900 + row * 700, side = wide ? (col - 1.5) * 520 : (col === 0 ? -1 : 1) * 420, up = (row % 2 ? 1 : -1) * 160
        const x = g0.x - g0.tx * back + g0.tz * side, z = g0.z - g0.tz * back - g0.tx * side
        f.reset(x, z, heading, 0, 0)
        f.pos.y = g0.y + up; f.prev.copy(f.pos); f.vel.set(0, 0, 0); f.speed = 0
        f.orbitRules = true
        f.syncTo(r.p)
        r.idx = c.nearest(x, z, -1)
        r.lane = Math.max(-1200, Math.min(1200, -side * 1.6)); r.laneY = up * 2
        r.foldT = 0; r.foldLast = -1; r.folds = 0
      })
    }
    // (FLASH FLOOD: once the grid lanes are set — from its own grid lane.)
    if (c.def.flood) for (const r of this.racers) r.dryLane = r.lane
    this.state = 'grid'
    this.clock = 0
    // (0.8 s more than the count: the menu was still fading over the first count.)
    this.gridLen = this.aval ? (short ? AVAL_GRID_SHORT : AVAL_GRID) : 4.4
    this.countdown = this.gridLen
    if (this.aval) avalOnGrid(this.countdown, this.aval)
    this.snowPace = 0
    // (LAST TRAIN's first lunge sooner: its race is ~35 s, AVALANCHE's ~50.)
    this.lungeT = -1; this.lungeEnd = -99; this.lungeNext = this.course.def.chase ? 10 : 12
    this.lastCount = 4
    this.boostHeldSince = -1
  }

  lapOf(_r: Racer): number { return 1 }
  /** Metres of line left to the finish. */
  toGo(r: Racer): number { return Math.max(0, (this.course.finishI - r.idx) * 40) }

  /** Rough distance (m) around the course, for ordering and gaps. */
  /** AVALANCHE's snow: how far down the course its front has come (m from the start line), its speed, and the
   *  seconds since it broke away. */
  aval: { s: number; v: number; t: number } | null = null
  /** MIRROR BAY's train (CourseDef.train.pace): its nose's metres down the course from the start line, its speed, and
   *  whether it has come up to its cruising band yet. */
  pacer: { s: number; v: number; cruise: boolean } | null = null
  /** THUNDERHEAD's storm trees (src/stormtrees.ts) and the race clock when lightning took each (−1: standing). A typed
   *  array, so it rides in the savestate: a replay, a ghost or a restart sees the same falls. */
  stormTrees: StormTree[] = []
  stormT: Float64Array | null = null
  /** EJECTA's bombs (src/eruption.ts) and the race clock each was thrown at (−1 not yet, −2 never: passed unthrown). A
   *  typed array — the savestate carries it. */
  bombs: Bomb[] = []
  bombT: Float64Array | null = null
  /** DAWN BALLOONS: the standing balloons' entries in the AI's rocks, each live till its lift clears it (race clock). */
  private balloonRocks: { rk: { i: number }; i: number; until: number }[] = []
  /** Each bomb landed (1) — its impact handled once (a window on the clock missed or doubled one at a binade's edge). */
  bombL: Float64Array | null = null
  private bombRocks: { rk: { i: number }; i: number; k: number }[] = []
  /** Which craters are in the ground now (their indices): not in the savestate (an ES private field: snapObj copies own
   *  enumerable fields) — restored, the ground is laid again from the bombs, never kept from the abandoned future. */
  #craterKey = ''
  /** LOST CITY's gate pillars laid in course.rocks. */
  private lcRocks = false
  /** Each fallen tree's entry in course.rocks on each lap: the AI's way round it once it's down (i −1e9 till then). */
  private stormRocks: { rk: { x: number; z: number; r: number; h: number; i: number; lat: number; storm: true; x0: number; z0: number; x1: number; z1: number }; i: number; k: number }[] = []
  /** When the race's train crossed the finish line (race seconds), or null. */
  pacerDone: number | null = null
  /** Launched slow for holding the throttle from well before GO (main.ts says so). */
  jumpStart = false
  /** The pace the snow runs at while it hunts you: your speed, smoothed (stepAval). */
  private snowPace = 0
  /** Its lunge: seconds into it (−1: none), how deep, when the last ended, when the next comes (stepAval). */
  private lungeT = -1
  private lungeDepth = 1
  private lungeEnd = -99
  private lungeNext = 12
  /** The grid's length (s): the countdown's start. (AVALANCHE's is longer: its intro.) */
  gridLen = 4.4
  /** Metres down the course from the start line (a sprint's own measure; the avalanche's too). */
  arcOf(r: Racer): number { return (r.idx - this.course.startI) * 40 }

  /** The avalanche, paced on you — and never said so (the user, 2026-12-04: "too easy to outrun… no one in my race
   *  was even close… should change with the hardness less and also be a little faster maybe even dynamically without
   *  telling the user so its always nerve racking with a real possibility of elimination").
   *  While you race it keeps a time behind YOU: ~7 s at first, closing to ~3.2 s by the end, and in surges — a slow
   *  wave every ~22 s, stronger some times than others — it presses in by up to 40% for a few seconds before easing.
   *  It runs at the pace you've been keeping (your speed smoothed over ~3 s), not the field's, so the RIVALS level barely
   *  moves it (HARD and up a few per cent closer); and it keeps its own momentum, so a wreck or a missed gate lets it
   *  in — early that's a scare, late it's the end. Anyone further behind you than that is taken.
   *  With you out of it (buried, finished, watching), the old rule: the middle of the pack, 13 km behind → 6.5 km.
   *  (It first chased the last racer at +3–12%: every wreck was a burial, 8 of 10. Then the middle of the pack: a
   *  leader never saw it — "no one was even close".) */
  private stepAval(dt: number): void {
    const A = this.aval!
    A.t += dt
    // (At GO it comes on at Mach 3, its floor building to 4.5 over the first 8 s, and it buries no one before 8 s — at
    //  Mach 4 from GO it once buried a racer who spun on the grid within 4 s.)
    const floor = (3 + 1.5 * THREE.MathUtils.smoothstep(this.clock, 0, 8)) * MACH
    const me = this.racers[0]
    const meIn = !!me && !me.ai && me.buried === undefined && !me.finished && !me.replay && this.state === 'racing'
    let target: number, pace: number
    if (meIn) {
      this.snowPace += (me.p.speed - this.snowPace) * Math.min(1, dt / 3)
      pace = Math.max(this.snowPace, 4 * MACH)
      // (LAST TRAIN: late by how far down the line you are, not the clock — flat out its race is over in ~30 s, and a
      //  clock to 40 s never got late: the train never came within 4.5 km of a burning player — the racing critic.)
      const late = this.course.def.chase ? THREE.MathUtils.smoothstep(this.arcOf(me) / (this.course.def.km * 1000), 0.1, 0.85) : THREE.MathUtils.smoothstep(this.clock, 8, 40)
      // It chases (the user: "6km means i dont have a fear… i dont want the snow to always hard follow, i want it to
      // chase to try to catch up"): between its lunges it hangs some kilometres back — 7 early, under 3 late — and
      // every ~15 s it goes for you: in over ~3 s, close for ~1.5, then it tires and falls back over ~4. Late, a lunge
      // comes within ~600–900 m (the bar red): a stumble then and it has you. (Metres, not seconds: held in seconds, flat
      // out at Mach 10+ it sat 13–14 km back.)
      // (When it lunges is its own: 7–13 s after the last one ended — how long, from where you are on the course, so no
      //  two races alike and a replay of your inputs the same — or at once when you stumble, your speed under ~82% of the
      //  pace you've kept: a predator, not a clock.)
      const meArc = this.arcOf(me)
      if (this.lungeT < 0 && this.clock >= 9 && (this.clock >= this.lungeNext || (me.p.speed < 0.82 * pace && this.clock - this.lungeEnd > 4))) {
        this.lungeT = 0
        this.ev.lunge?.()
        this.lungeDepth = me.p.speed < 0.82 * pace ? 0.85 : 0.8 + 0.2 * ((meArc * 0.000731) % 1)
      }
      let lunge = 0
      if (this.lungeT >= 0) {
        const ph = (this.lungeT += dt)
        lunge = (ph < 3 ? THREE.MathUtils.smoothstep(ph, 0, 3) : ph < 4.5 ? 1 : 1 - THREE.MathUtils.smoothstep(ph, 4.5, 8.5)) * this.lungeDepth
        if (ph >= 8.5) { this.lungeT = -1; this.lungeEnd = this.clock; this.lungeNext = this.clock + (this.course.def.chase ? 5 + 4 * ((meArc * 0.000137) % 1) : 7 + 6 * ((meArc * 0.000137) % 1)) }
      }
      const d = Math.max((7200 - 4000 * late) * (1 - lunge * (0.45 + 0.3 * late)), 0.25 * pace) * (1 - 0.04 * THREE.MathUtils.clamp(this.aiBoost, -1, 3))
      target = this.arcOf(me) - d
    } else {
      const arcs: number[] = []
      for (const r of this.racers) if (r.buried === undefined && !r.finished && !r.replay) arcs.push(this.arcOf(r))
      arcs.sort((a, b) => a - b)
      const mid = arcs.length ? arcs[Math.floor((arcs.length - 1) / 2)] : A.s + 20000
      // (13 → 6.5 km: a little closer than it was, 14 → 7 — "slightly faster", the player, 2026-11-30.)
      target = mid - (13000 - 6500 * THREE.MathUtils.smoothstep(this.clock, 6, 48))
      pace = 6 * MACH
    }
    // Toward the speed that holds it there, eased (it surges and slows as a flow does).
    // (LAST TRAIN: its top at least 1.3× your pace — at Mach 12 a 14 cap left it 700 m/s to close.)
    const want = THREE.MathUtils.clamp((target - A.s) * 0.6 + pace, floor, this.course.def.chase ? Math.max(14 * MACH, 1.3 * pace) : 14 * MACH)
    // (It tires quickly once a lunge has come as close as it meant to: slowing at 0.4/s, it ran on past and took a clean
    //  run.)
    A.v += (want - A.v) * Math.min(1, dt * (A.v < want ? 0.8 : 1.2))
    A.s += A.v * dt
    // LAST TRAIN: no cloud to hide a rival in — whoever its nose reaches is run down — so it holds back behind any rival
    // racing within 2.5 km behind you until its quota (below) lets it take one: right on a rival's tail, it reads as the
    // train hunting it. (Run down on reaching, with no such hold, it took all seven rivals in 20 s behind a burning
    // autopilot.) A rival further back than that is its own lookout.
    if (this.course.def.chase && meIn && this.clock > 8) {
      let taken = 0
      for (const r of this.racers) if (r.ai && r.buried !== undefined) taken++
      if (taken >= Math.max(0, Math.floor((this.clock - 15) / 11))) {
        const meArc = this.arcOf(me)
        let hold = Infinity, holdV = A.v
        for (const r of this.racers) if (r.ai && r.buried === undefined && !r.finished && !r.replay) { const a = this.arcOf(r); if (a > meArc - 2500 && a > A.s - 40 && a - 60 < hold) { hold = a - 60; holdV = r.p.speed } }
        if (A.s > hold) { A.s = hold; A.v = Math.min(A.v, Math.max(holdV, 3 * MACH)) }
      }
    }
    // LAST TRAIN's first 8 s, when it takes no one: kept 600 m behind the hindmost racer, at no more than its speed
    // (Mach 2 at least) — it once drove through a slow starter and was 4 km up the line when it "ran him down" at 8 s.
    // A fumbled launch is 8 s of its headlights at your back; still not going by then, it has you.
    if (this.course.def.chase && this.clock <= 8) {
      let last = Infinity, lastV = A.v
      for (const r of this.racers) if (r.buried === undefined && !r.finished && !r.replay) { const a = this.arcOf(r); if (a < last) { last = a; lastV = r.p.speed } }
      if (A.s > last - 600) { A.s = last - 600; A.v = Math.min(A.v, Math.max(lastV, 2 * MACH)) }
    }
    if (this.clock <= 8) return
    // You: the moment it reaches you.
    const bury = (r: Racer) => {
      r.buried = this.clock; r.finished = true; r.finishTime = this.clock
      r.p.dead = true; r.respawnT = 0; r.waitRepair = false
      this.ev.buried?.(r)
    }
    if (meIn && this.arcOf(me) < A.s) bury(me)
    // The rivals: slowest first, a few a race — one about every 11 s from ~26 s on — however far the field has strung
    // out behind its front; the rest ride inside the powder, unseen from your seat, pulling hard to get back out (the
    // catch-up, chase). (Paced to your run and burying everyone it reached, it took half the field and more —
    // "the rivals on elite all got burried".)
    // (Not one deep in it, though — more than ~4.5 s at its own speed behind the front: a rival a minute back that still
    //  finished, behind you by more than the snow ever was, would give the game away.)
    // (LAST TRAIN: none — a train is no cloud to hide in; whoever its nose reaches, it runs down.)
    const grace = this.course.def.chase ? 0 : 4.5
    for (const r of this.racers) if (r.ai && r.buried === undefined && !r.finished && !r.replay && this.arcOf(r) < A.s - grace * Math.max(r.p.speed, 4 * MACH)) bury(r)
    const quota = Math.max(0, Math.floor((this.clock - 15) / 11))
    let taken = 0
    for (const r of this.racers) if (r.ai && r.buried !== undefined) taken++
    if (taken >= quota) return
    let last: Racer | null = null
    for (const r of this.racers) {
      if (!r.ai || r.buried !== undefined || r.finished || r.replay || this.arcOf(r) >= A.s) continue
      if (!last || this.arcOf(r) < this.arcOf(last)) last = r
    }
    // (With you out of it — buried, finished, watching — the same: the field keeps its race.)
    if (last) bury(last)
  }

  /** MIRROR BAY's maglev, run alongside you: its nose about `lead` ahead of you — its cars beside you, drifting ~180 m
   *  either way over ~12 s, as if racing you (450 m ahead ± 350 had the whole train in front of you: "never reads as
   *  beside you") — at your speed, held between the course's Mach band once it's up to it (pulling away if you crash,
   *  left behind if you burn past its top). Its own momentum: ~2.6 Mach a second, twice that off the line (slower,
   *  your launch left it a kilometre and more behind). */
  /** THUNDERHEAD's storm trees: each struck as the leader comes within STRIKE_AHEAD of it (~9 km — they see it fall);
   *  in the AI's rocks from the strike (where it will lie: a human sees it go — told only once it was down, ~1.3 s out
   *  at Mach 7, the field couldn't get across), solid once down FALL s later (World.near's hook, main.ts). */
  private stepStorm(): void {
    // Keyed to YOU while you're racing (the leader otherwise: finished, wrecked, watching): keyed to the leader, a
    // player a second or three back saw most of them fall 11–17 km off through the rain, if at all.
    const me = this.racers[0]
    let ref = -1e9
    if (!me.ai && !me.replay && !me.p.dead && !me.finished && me.buried === undefined) ref = me.idx
    else for (const r of this.racers) if (!r.p.dead && r.buried === undefined) ref = Math.max(ref, r.idx)
    const T = this.stormT!
    for (let k = 0; k < this.stormTrees.length; k++) if (T[k] < 0 && ref >= this.stormTrees[k].strikeI - STRIKE_AHEAD) { T[k] = this.clock; this.ev.stormStrike?.(k) }
    this.syncStormRocks()
  }
  /** EJECTA: each bomb thrown as the field's reference (you, racing; the leader otherwise) would reach its landing LEAD_S
   *  after it lands — at its own speed now; landed FLIGHT_S after the throw: whoever is within HIT_R is wrecked. */
  private stepBombs(_dt: number): void {
    const me = this.racers[0], T = this.bombT!, L = this.bombL!
    // Who it is thrown for: you, racing; else the leading racer still racing. Cancelled (never thrown) only once every
    // racer still racing is past it. (A finished or replayed racer counted: once one had finished, a wreck of yours
    // cancelled every bomb left — a wreck rewrote the rest of the course.)
    const live = (r: Racer) => !r.replay && !r.p.dead && !r.finished && r.buried === undefined
    let ref: Racer | null = null, back: Racer | null = null
    for (const r of this.racers) if (live(r)) { if (!ref || r.idx > ref.idx) ref = r; if (!back || r.idx < back.idx) back = r }
    if (!me.ai && live(me)) ref = me
    if (ref && this.clock > 4) {
      const v = Math.max(400, ref.p.speed)
      for (let k = 0; k < this.bombs.length; k++) {
        if (T[k] !== -1) continue
        const d = (this.bombs[k].i - ref.idx) * 40
        if (back && (this.bombs[k].i - back.idx) * 40 < -100) T[k] = -2
        // (Never one already closer than it can fly in its time: thrown as racing began, the first salvo came down behind.)
        // (Not one it would land less than ~0.2 s ahead of at today's speed: at 0.85 the reference, accelerating, overflew it.)
        else if (d <= v * (FLIGHT_S + LEAD_S) && d > v * (FLIGHT_S + 0.2)) { T[k] = this.clock; this.ev.bombThrown?.(k) }
        else if (d <= v * (FLIGHT_S + 0.2) && d > -100) T[k] = -2
      }
    }
    // The landings this step: craters into the ground first (the fire set on the crater's floor, not 5 m over it).
    let any = false
    for (let k = 0; k < this.bombs.length; k++) if (T[k] >= 0 && !L[k] && this.clock >= T[k] + FLIGHT_S) { L[k] = 2; any = true }
    if (any) this.syncBombs()
    if (any) for (let k = 0; k < this.bombs.length; k++) {
      if (L[k] !== 2) continue
      L[k] = 1
      const B = this.bombs[k], hit: Racer[] = []
      for (const r of this.racers) {
        const p = r.p
        if (r.replay || p.dead || p.crashing || r.finished || r.buried !== undefined) continue
        const dx = p.pos.x - B.x, dz = p.pos.z - B.z, d = Math.hypot(dx, dz)
        // (Over it — off a crater's rim or a bump, 40 m up and more — it passes under you; nor through the ghost after a
        //  respawn.)
        if (d > HIT_R || p.agl > 40 || p.ghost > 0) continue
        if (p.raceRules && !p.unwreckable) { p.startCrash(3.2, dx / (d || 1), dz / (d || 1)); hit.push(r) }
      }
      this.ev.bombLand?.(k, hit)
    }
    this.syncBombs()
  }
  /** EJECTA: each thrown bomb's zone in the AI's rocks; the craters of the landed ones in the ground (terrain.ts MOUNDS —
   *  the course's own mounds and theirs: the physics and the drawn ground the same). The ground holds 32: the craters
   *  nearest ahead of the rearmost racer still racing, lap by lap (lap 1's still there in lap 2 — the race's premise);
   *  laid again whenever that set changes (by its indices: a count missed a change of which). */
  private syncBombs(): void {
    const T = this.bombT!, L = this.bombL!, c = this.course
    for (const s of this.bombRocks) s.rk.i = T[s.k] >= 0 && this.clock < T[s.k] + FLIGHT_S + 0.5 ? s.i : -1e9
    let back = Infinity
    for (const r of this.racers) if (!r.replay && !r.p.dead && !r.finished && r.buried === undefined) back = Math.min(back, r.idx)
    if (back === Infinity) back = this.racers[0].idx
    const lapI = Math.max(1, Math.round((c.finishI - c.startI) / (c.def.laps ?? 1)))
    const room = Math.max(0, MAX_MOUNDS - c.mounds.length / 4)
    const pick: number[] = []
    for (let k = 0; k < T.length; k++) if (L[k] === 1 || L[k] === 2) pick.push(k)
    if (pick.length > room) {
      // (Behind the field by up to 2 km still counts as near: a crater just passed stays under the stragglers.)
      const ahead = (k: number) => { const d = this.bombs[k].i - back + 50; return ((d % lapI) + lapI) % lapI }
      pick.sort((a, b) => ahead(a) - ahead(b) || a - b)
      pick.length = room
      pick.sort((a, b) => a - b)
    }
    const key = pick.join(',')
    if (key === this.#craterKey) return
    this.#craterKey = key
    const list = c.mounds.slice()
    for (const k of pick) list.push(this.bombs[k].x, this.bombs[k].z, -CRATER_D, CRATER_R)
    setMounds(list)
  }
  /** EJECTA: the ground's craters laid again for the bombs as they stand (after a restore: one frame drew the abandoned
   *  future's). */
  syncGround(): void { if (this.bombT) { this.#craterKey = '-'; this.syncBombs() } }
  /** Each tree in the AI's rocks from its strike (where it will lie). */
  private syncStormRocks(): void {
    const T = this.stormT!
    for (const s of this.stormRocks) s.rk.i = T[s.k] >= 0 ? s.i : -1e9
  }

  /** FLASH FLOOD: the lane (course lateral, right +) with the least floodwater 1.2 s ahead — its depth and the depth 50 m
   *  either side (a margin: on the first dry step the weave put it in the water half the time, ~13 s a race), 100 a metre,
   *  moving across 0.08 a metre; and where the dry band is narrower than the field (300 m), each racer its own slot in it
   *  (all on one lane, the field piled up — paired spins, a crash, wide misses: the code critic, round 2). Sets r.dryW. */
  private dryLaneAt(r: Racer, speed: number, cur: number): number {
    const c = this.course, L = Math.min(c.n - 1, r.idx + Math.round((speed * 1.2 + 200) / 40)), [tx, tz] = c.tangent(L)
    const lvl = floodLevel(c.pz[L], this.clock + 1.2)
    const dep = (lat: number) => Math.max(0, lvl - groundH(c.px[L] - tz * lat, c.pz[L] + tx * lat))
    const N = 23, D: number[] = []
    for (let k = 0; k < N; k++) D.push(dep(-275 + 25 * k))
    let bi = 0, bs = Infinity
    for (let k = 0; k < N; k++) {
      const lat = -275 + 25 * k
      // (±250: the high bank's dry top is 150–340 m out at the end; further out and a bend's drift took them off the floor.)
      if (Math.abs(lat) > 250) continue
      const m = D[k] + 0.5 * (D[Math.max(0, k - 2)] + D[Math.min(N - 1, k + 2)])
      const sc = m * 100 + Math.abs(lat - cur) * 0.08
      if (sc < bs) { bs = sc; bi = k }
    }
    let lo = bi, hi = bi
    while (lo > 0 && D[lo - 1] <= D[bi] + 0.05) lo--
    while (hi < N - 1 && D[hi + 1] <= D[bi] + 0.05) hi++
    const a = Math.max(-250, -275 + 25 * lo), b = Math.min(250, -275 + 25 * hi)
    r.dryW = b - a
    if (b - a >= 300) return -275 + 25 * bi
    const k = this.racers.indexOf(r), n = this.racers.length
    return a + (b - a) * ((k + 0.5) / n)
  }

  /** FLASH FLOOD: the driest lane (course lateral, right +) at point i and race time t, within ±250 m — for a respawn
   *  (at the gate's centre, by 35 s 12 of 20 respawn points were over 1.5 m deep: the code critic, round 2). */
  private driestLat(i: number, t: number): number {
    const c = this.course, [tx, tz] = c.tangent(i), lvl = floodLevel(c.pz[i], t)
    let best = 0, bs = Infinity
    for (let lat = -250; lat <= 250; lat += 25) {
      const d = Math.max(0, lvl - groundH(c.px[i] - tz * lat, c.pz[i] + tx * lat))
      const sc = d * 100 + Math.abs(lat) * 0.02
      if (sc < bs) { bs = sc; best = lat }
    }
    return best
  }

  private stepPacer(dt: number): void {
    const P = this.pacer!, tr = this.course.def.train!
    const fin = (this.course.finishI - this.course.startI) * 40
    if (this.pacerDone === null && P.s + P.v * dt >= fin) this.pacerDone = this.clock + Math.max(0, fin - P.s) / Math.max(1, P.v)
    // (BULLET LINE's express: its own speed, whatever you do.)
    if (!tr.pace) { P.s += P.v * dt; return }
    const [lo, hi] = tr.pace, me = this.racers[0]
    let want = P.v
    if (me && !me.finished && !me.replay) {
      const target = this.arcOf(me) + tr.lead + 180 * Math.sin((this.clock * 2 * Math.PI) / 12)
      want = me.p.speed + (target - P.s) * 0.5
    }
    if (P.v >= lo * MACH) P.cruise = true
    want = THREE.MathUtils.clamp(want, P.cruise ? lo * MACH : 0, hi * MACH)
    // (Off the line as hard as you: at 900 m/s² you out-launched it by 1.5 km.)
    const acc = P.cruise ? 900 : 1800
    P.v += THREE.MathUtils.clamp(want - P.v, -acc * dt, acc * dt)
    P.s += P.v * dt
  }

  progress(r: Racer): number {
    // (Buried: below every finisher and everyone still racing — the later the snow took it, the higher.)
    if (r.buried !== undefined) return -1e12 + r.buried * 1000
    // Finished: by finish time alone (the distance to the line kept counting as they drove on past
    // it — 19 km "behind" a racer who had only just crossed).
    if (r.finished) return 1e12 - r.finishTime * 1000
    const c = this.course.cps[Math.min(r.next, this.K - 1)]
    const d = hyp(r.p.pos.x - c.x, r.p.pos.z - c.z)
    // (Gates where the course puts them — THE CROSSING's 4–20 km apart: by passed × the mean spacing the places inverted
    //  at every junction, racers 7.7 km apart swapped: the code critic. Their real distance along the course.)
    if (this.gateDist) return this.gateDist[Math.min(r.next, this.K - 1)] - d
    return r.passed * (this.course.length / this.K) - d
  }

  /** THE CROSSING: each split's route rotation this race (a new draw each race, by the race's count this session — the
   *  course's seeded rng is reseeded every race). In the state: a savestate carries it. */
  routeRot: number[] = [0, 0, 0]
  private raceCount = 0
  private rankFor = -1
  private readonly skillRank = new Map<Racer, number>()
  /** Whose route (routeLane's `who`): its grid slot; DUEL's rival straight on (with three side routes it ran 6.4 s
   *  behind your autopilot; straight on it wins by 0.02 s — the code critic, round 2). */
  routeWho(r: Racer): number {
    if (this.racers.length <= 2) return -1
    // (ELITE: the field's four best know the fast way and take it every split; IMPOSSIBLE: all of them. Spread over the
    //  three ways as before, THE CROSSING's ELITE winner sat at ~30 s whatever its level while you ran 26 — 'a little easy',
    //  the user, 2026-12-12.)
    if (r.ai && this.aiBoost >= 2) {
      if (this.aiBoost >= 4) return -1
      // (Each rival's place by skill, once a race: counted per rival per step it was an array a call — the code critic.)
      if (this.rankFor !== this.raceCount) {
        this.rankFor = this.raceCount; this.skillRank.clear()
        for (const a of this.racers) if (a.ai) this.skillRank.set(a, this.racers.filter((o) => o.ai && o !== a && o.skill > a.skill).length)
      }
      if ((this.skillRank.get(r) ?? 99) < 4) return -1
    }
    return this.racers.indexOf(r)
  }
  /** Each gate's distance along the course from the start (only a course that places its own gates: gatesAt). */
  private gateDist: number[] | null = null

  step(dt: number, playerControls: Controls, world: World): void {
    if (this.isAir) { this.stepAir(dt, world); return }
    // FLASH FLOOD: the water rises on the race clock (terrain.ts floodLevel) — the same in a replay and a ghost.
    if (this.course.def.flood) FLOOD_T.t = this.clock
    // THUNDERHEAD: the fallen trees in the AI's rocks as the savestate has them, before anyone drives (synced only at the
    // end of a step, the first step after a restore steered round trees from the abandoned future).
    if (this.stormT) this.syncStormRocks()
    if (this.bombT) this.syncBombs()
    // (DAWN BALLOONS: likewise the standing balloons — the first step after a restore steered by the abandoned future's.)
    for (const s of this.balloonRocks) s.rk.i = this.clock < s.until ? s.i : -1e9
    if (this.state === 'grid') {
      this.countdown -= dt
      const n = Math.ceil(this.countdown)
      if (n !== this.lastCount && n >= 1 && n <= 3) { this.ev.countdown(n); this.lastCount = n }
      if (playerControls.boost) { if (this.boostHeldSince < 0) this.boostHeldSince = this.countdown } else this.boostHeldSince = -1
      if (this.aval) avalOnGrid(Math.max(0, this.countdown), this.aval)
      if (this.pacer && this.course.def.train?.mach) this.pacer.s = this.pacer.v * (3 - this.countdown)
      for (const r of this.racers) if (r.replay) this.playback(r, 0); else if (r.net) r.net.apply(r.p, -this.countdown, dt); else r.p.step(dt, r.ai ? r.controls : playerControls, world, true)
      const sorted0 = [...this.racers].sort((a, b) => this.progress(b) - this.progress(a))
      sorted0.forEach((r, i) => (r.place = i + 1))
      if (this.countdown <= 0) {
        this.state = 'racing'
        // Perfect start: boost pressed in the last half second, not before.
        const perfect = this.boostHeldSince >= 0 && this.boostHeldSince < 0.5
        const early = this.boostHeldSince >= 1.2
        this.jumpStart = early
        for (const r of this.racers) {
          // (A slow roll off the line: the engines spool up to Mach 1, then it goes.)
          // (Drag: the whole field leaves together — staggered launches had the back rows ramming the front.)
          r.p.speed = (r.ai ? (this.course.def.drag ? 0.3 : 0.18 + r.skill * 0.15) : perfect ? 0.55 : early ? 0.05 : 0.2) * MACH
        }
        this.ev.go(perfect)
        if (this.aval) this.ev.avalanche?.()
      }
      return
    }
    this.clock += dt
    this.tickDt = dt
    for (const r of this.racers) {
      if (r.buried !== undefined) continue
      if (r.net) { this.netStep(r, dt); continue }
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
        if (o === r || o.p.dead || o.p.crashing || !wakeOn || o.finished) continue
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
    const c0Chase = !!this.course.def.chase || !!this.aval
    for (let i = 0; i < this.racers.length; i++)
      for (let j = i + 1; j < this.racers.length; j++)
        if (!this.racers[i].replay && !this.racers[j].replay && this.contact(this.racers[i], this.racers[j]) && this.racers[i].buried === undefined && this.racers[j].buried === undefined && (c0Chase || (!this.racers[i].finished && !this.racers[j].finished))) bump(this.racers[i].p, this.racers[j].p, (a, b, sev, x, y, z) => this.ev.bumped(this.find(a), this.find(b), sev, x, y, z))
    if (this.aval) this.stepAval(dt)
    if (this.pacer) this.stepPacer(dt)
    if (this.stormT) this.stepStorm()
    if (this.bombT) this.stepBombs(dt)
    // Places (a reused array: no garbage at 60 Hz).
    this.order.length = 0
    for (const r of this.racers) { r.prog = this.progress(r); this.order.push(r) }
    this.order.sort((a, b) => b.prog - a.prog)
    for (let i = 0; i < this.order.length; i++) this.order[i].place = i + 1
    // Your catch-up: behind the leader, the burner's soft limit rises with the gap (+1% a km, up to 6%).
    const me = this.racers[0], lead = this.order[0]
    me.p.burnMul = (1 + THREE.MathUtils.clamp((lead.prog - me.prog) / 100000, 0, 0.06)) * this.testEngine
    if (this.racers[0].finished && this.state === 'racing') this.state = 'done'
  }

  private find(p: Player): Racer { return this.racers.find((r) => r.p === p)! }

  /** LAN party: players touching — 'ghost' lets two people pass through each other (the AI still shoves). */
  netGhost = false
  private contact(a: Racer, b: Racer): boolean {
    if (!this.netGhost) return true
    const human = (r: Racer) => r === this.racers[0] || !!r.pilot
    return !(human(a) && human(b))
  }
  /** An ORBIT race's puppet: its flight craft follows it (the slipstream and the far-off heads read the craft). */
  private netFl(r: Racer): void {
    const f = r.fl
    if (!f) return
    f.prev.copy(r.p.prev); f.pos.copy(r.p.pos); f.vel.copy(r.p.vel); f.speed = r.p.speed
    // (Its attitude too — sent since 2026-12-14: before, an ORBIT friend kept the attitude its flight craft started in.)
    if (r.p.flyQ && r.p.flyPrevQ) { f.prevQuat.copy(r.p.flyPrevQ); f.quat.copy(r.p.flyQ) }
  }
  /** A puppet's step: placed from the network at this race time; its gates and finish are its owner's. */
  private netStep(r: Racer, dt: number): void {
    const n = r.net!
    n.apply(r.p, this.clock, dt)
    // (Silent 3 s — a stalled link, not a player gone: no bumps into a frozen ship until it speaks again.)
    if (n.stale()) r.p.ghost = Math.max(r.p.ghost, 0.5)
    r.idx = this.course.nearest(r.p.pos.x, r.p.pos.z, r.idx)
    const w = n.last
    if (!w) return
    r.passed = w.passed; r.next = w.next
    r.waitRepair = n.waiting()
    if (!r.finished && n.finished()) {
      r.finished = true
      r.finishTime = r.lastLap = r.bestLap = w.finishTime
      this.ev.finish(r)
    }
  }

  /** The last step's length (s): a finish is timed where in it the line was crossed. */
  private tickDt = 0
  /** A crossing's moment within the last step, by how far through it the craft was (u, 0…1, from the planes' signed
   *  distances): the step's start + u of it. (Timed by the step alone every finish was a 1/60 s tick — 26.283, 26.300,
   *  26.317 — and two in the same tick tied and were ordered by chance: the user, 2026-12-11.) */
  private crossedAt(u: number): number { return this.clock - (1 - Math.min(1, Math.max(0, u))) * this.tickDt }

  private gates(r: Racer): void {
    if (r.finished) return
    const p = r.p
    for (const ahead of [0, 1]) {
      const k = r.next + ahead
      if (k >= this.K) continue
      const c = this.course.cps[k]
      // (The finish: at the nose, along the way it points — the photo finish shows noses on the line; timed at the
      //  craft's middle, a longer-nosed loser's could be over first. The gates before it, by the middle, as ever.)
      const nz = k === this.K - 1 ? r.nose * Math.max(0, p.fwd.x * c.tx + p.fwd.z * c.tz) : 0
      const s0 = (p.prev.x - c.x) * c.tx + (p.prev.z - c.z) * c.tz + nz
      const s1 = (p.pos.x - c.x) * c.tx + (p.pos.z - c.z) * c.tz + nz
      if (!(s0 < 0 && s1 >= 0)) continue
      const lat = Math.abs((p.pos.x - c.x) * c.tz - (p.pos.z - c.z) * c.tx)
      if (lat > 2500) continue
      // Through the gate, beside it, or past it having skipped one: every skipped or missed gate costs speed (60% kept).
      const wide = lat > c.half + 15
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
          r.finishTime = this.crossedAt(s0 / (s0 - s1)) + r.penalty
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
    // (Not while cooling down past the line: a pad kicked a finished craft back through Mach 1 — banner, vapour and all.)
    if (r.padCool > 0 || r.p.airborne || r.p.cooling) return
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
    if (this.isAir) { this.respawnAir(r); return }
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
    if (c.def.flood) lat = THREE.MathUtils.clamp(this.driestLat(i, this.clock) + lat * 0.3, -250, 250)
    // THE CROSSING: back on its own route — a rival's, or the one you were on (the nearest to the wreck). (On the line —
    // the straight-on route — a rival 1.3 km off steered back across a fin and a mesa, flying 11.6 s and losing 12 s; you
    // were moved onto the shortest route: the code critic, round 2.)
    if (c.def.routeLane) {
      const myLat = (r.p.pos.x - c.px[i]) * -tz + (r.p.pos.z - c.pz[i]) * tx
      let rl = r.ai ? c.def.routeLane(this.routeWho(r), c.pz[i], this.routeRot) : null
      if (!r.ai) for (let w = 0; w < 3; w++) { const q = c.def.routeLane(w, c.pz[i], this.routeRot); if (q && (!rl || Math.abs(q[0] - myLat) < Math.abs(rl[0] - myLat))) rl = q }
      if (rl) lat = rl[0] + (r.ai ? (rand() - 0.5) * Math.min(120, rl[1]) : 0)
    }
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
  /** `ahead`: course points past the gate (a rival stalled there again and again). */
  respawn(r: Racer, ahead = 0): void {
    if (this.isAir) { this.respawnAir(r); return }
    const c = this.course.cps[Math.max(0, Math.min(this.K - 1, r.next - 1))]
    let x = c.x, z = c.z, tx = c.tx, tz = c.tz, at = c.i
    // (AVALANCHE, LAST TRAIN: never back behind what's chasing you — the last gate could be kilometres back, under the
    //  snow or the train: "R TO RETURN" and then BURIED. At least 2.5 km ahead of its front.)
    if (this.aval) {
      const need = Math.min(this.course.n - 1, this.course.startI + Math.ceil((this.aval.s + 2500) / 40))
      if (c.i < need) { const t = this.course.tangent(need); x = this.course.px[need]; z = this.course.pz[need]; tx = t[0]; tz = t[1]; at = need }
    }
    // (A rival stalled again and again from the same gate: each time ~600 m further on, past whatever held it — back to the
    //  gate every time, a trouble spot past it repeated for good.)
    if (ahead > 0) {
      const j = Math.min(this.course.n - 1, at + ahead)
      const t = this.course.tangent(j); x = this.course.px[j]; z = this.course.pz[j]; tx = t[0]; tz = t[1]; at = j
    }
    r.stallT = undefined
    const heading = Math.atan2(tx, tz)
    let off = r.ai ? (rand() - 0.5) * 80 : 0
    if (this.course.def.flood) off = THREE.MathUtils.clamp(-this.driestLat(at, this.clock) + off * 0.5, -250, 250)
    r.p.reset(x + tx * 40 + tz * off, z + tz * 40 - tx * off, heading, 1.4)
    // (From the gate's own index: a global search put a lap-two respawn back on lap one.)
    r.idx = this.course.nearest(r.p.pos.x, r.p.pos.z, at)
    // (Put past gates by the chase: they count as flown — not missed.)
    while (r.next < this.K - 1 && this.course.cps[r.next].i <= at) { r.next++; r.passed++ }
    r.respawnT = 0
    r.stuck = 0
    r.p.ghost = 2.5
  }

  // ───────────────────────── ORBIT races ─────────────────────────

  /** An ORBIT race's step: the grid held in the air, then every racer flown (yours by your controls, the rest
   *  by their pilots); the curtains' folds, the debris, burning up; the rings; places. */
  private stepAir(dt: number, world: World): void {
    const me = this.racers[0], mc = this.meFc
    if (this.state === 'grid') {
      this.countdown -= dt
      const n = Math.ceil(this.countdown)
      if (n !== this.lastCount && n >= 1 && n <= 3) { this.ev.countdown(n); this.lastCount = n }
      if (mc && (mc.throttle || mc.burner)) { if (this.boostHeldSince < 0) this.boostHeldSince = this.countdown } else this.boostHeldSince = -1
      for (const r of this.racers) { const f = r.fl!; if (r.replay) { this.airReplay(r, 0, dt); continue } if (r.net) { r.net.apply(r.p, -this.countdown, dt); this.netFl(r); continue } f.prev.copy(f.pos); f.syncTo(r.p) }
      if (this.countdown <= 0) {
        this.state = 'racing'
        const perfect = this.boostHeldSince >= 0 && this.boostHeldSince < 0.5
        const early = this.boostHeldSince >= 1.2
        // Launched along the line to orbital speed in 1.2 s (the perfect start a little more, too early a little
        // less) — from Mach 8, not all at once: it went from 0 to Mach 19 in a frame, and you never felt it.
        for (const r of this.racers) {
          const f = r.fl!
          f.speed = ORBIT_F.floorMach * MACH
          r.launchV = (r.ai ? 21.5 + r.skill * 2 : perfect ? 24.5 : early ? 19 : 22) * MACH - f.speed
          r.launchT = LAUNCH_T
          f.vel.copy(f.fwd).multiplyScalar(f.speed)
        }
        this.ev.go(perfect)
      }
      return
    }
    this.clock += dt
    this.tickDt = dt
    // The slipstream: in a rival's trail — behind it along its travel, near its path. Yours is far easier to find
    // and hold than theirs (a few hundred metres wide, ~0.9 s of its travel long; theirs a third as wide, half as
    // long). Orbit's catch-up, as the draft is the ground's: "there's no way for me to catch up", 2026-11-30.
    for (const r of this.racers) {
      const f = r.fl!
      let w = 0
      if (this.clock > 3 && !r.replay && !r.finished) for (const o of this.racers) {
        const of = o.fl
        if (o === r || !of || o.p.dead || o.finished) continue
        const vl = of.vel.length()
        if (vl < 500) continue
        const dx = f.pos.x - of.pos.x, dy = f.pos.y - of.pos.y, dz = f.pos.z - of.pos.z
        const behind = -(dx * of.vel.x + dy * of.vel.y + dz * of.vel.z) / vl
        const len = vl * (r.ai ? 0.45 : 0.9), wid = r.ai ? 110 : 320
        if (behind < 120 || behind > len) continue
        const lat2 = dx * dx + dy * dy + dz * dz - behind * behind
        if (lat2 > wid * wid) continue
        w = Math.max(w, (1 - Math.sqrt(Math.max(0, lat2)) / wid) * (1 - (behind - 120) / (len - 120)))
      }
      f.wake += (w - f.wake) * Math.min(1, dt * 4)
      r.p.wake = f.wake
    }
    // Your catch-up: behind the leader, the throttle's and burner's speeds rise with the gap (+1% each 5 km behind,
    // up to 6% at 30 km — three seconds).
    {
      let lead = me
      for (const r of this.racers) if (!r.finished && r.idx > lead.idx) lead = r
      if (me.fl) me.fl.capMul = 1 + THREE.MathUtils.clamp(((lead.idx - me.idx) * 40) / 500000, 0, 0.06)
    }
    for (const r of this.racers) {
      const f = r.fl!
      // (RE-ENTRY: ROGUE lands too — past its recording it carried on straight at Mach 10, under the ground ~10 s on: the
      //  code critic.)
      if (r.net) { this.netStep(r, dt); this.netFl(r); continue }
      if (r.replay && r.finished && f.airModel) { this.rollOut(r, dt); continue }
      if (r.replay) { this.airReplay(r, this.clock, dt); r.idx = this.course.nearest(r.p.pos.x, r.p.pos.z, r.idx); this.gatesAir(r); continue }
      // A wreck (yours waiting for its repair, a rival's before its respawn) carries on along its path, falling.
      if (r.respawnT > 0 || (!r.ai && r.waitRepair)) {
        f.prev.copy(f.pos)
        f.vel.y -= ORBIT_F.gravity * dt
        f.vel.multiplyScalar(1 - Math.min(0.5, 0.04 + 40 * (f.airModel ? f.airModel.drag(f.pos.y) : orbitAir(f.pos.y))) * dt)
        f.pos.addScaledVector(f.vel, dt)
        // (RE-ENTRY: it comes down on the ground and stays.)
        if (f.airModel) { const g = groundH(f.pos.x, f.pos.z) + 2; if (f.pos.y < g) { f.pos.y = g; f.vel.set(0, 0, 0) } }
        f.syncTo(r.p); r.p.dead = true; r.p.hull = 0
        if (r.ai) { r.respawnT -= dt; if (r.respawnT <= 0) this.respawnAir(r) }
        r.idx = this.course.nearest(r.p.pos.x, r.p.pos.z, r.idx)
        continue
      }
      // RE-ENTRY: a finisher lands — down onto the runway and braked to a stop along it (at Mach 8 the field crossed it at
      // 75 m and flew on: no landing — the art critic).
      if (r.finished && f.airModel) { this.rollOut(r, dt); continue }
      // Yours, rebuilt and held while it reassembles (main.ts).
      if (!r.ai && this.holdMe) { f.prev.copy(f.pos); f.syncTo(r.p); continue }
      const c = r.ai ? this.pilot(r) : mc!
      f.step(r.ai && r.p.unwreckable ? dt * 1.3 : dt, c, world)
      // (RE-ENTRY's last ~4 km: a rival eased onto the glide line, across and in height, harder toward the threshold — on the
      //  2.5° glide the pilots, slow to pitch, crossed it 80–110 m high and up to 320 m off the runway's centreline, then
      //  dropped onto it.)
      if (r.ai && f.airModel && this.course.def.air?.ringAt) {
        const dFin = (this.course.cps[this.K - 1].i - r.idx) * 40
        if (dFin < 4000 && dFin > -100) {
          const i = r.idx, k = Math.min(1, 3 * (1 - Math.max(0, dFin) / 4000) * dt)
          f.pos.x += (this.course.px[i] - f.pos.x) * k
          f.pos.y += (this.course.py![i] - f.pos.y) * k
        }
      }
      // The launch: thrown on, hardest at first.
      if ((r.launchT ?? 0) > 0) {
        const k = Math.min(dt, r.launchT!), w = (2 * r.launchT!) / LAUNCH_T
        f.speed += (r.launchV! * w * k) / LAUNCH_T; f.vel.setLength(f.speed)
        r.launchT! -= dt
      }
      if (this.air) {
        // A curtain's fold: thrown on (once a curtain).
        const j = this.air.foldCrossed(f.prev, f.pos)
        if (j >= 0 && j !== r.foldLast) { r.foldLast = j; r.foldT = FOLD_TIME; r.folds = (r.folds ?? 0) + 1; this.ev.fold?.(r) }
        if ((r.foldT ?? 0) > 0) {
          const k = Math.min(dt, r.foldT!)
          f.speed += (FOLD_BOOST * k) / FOLD_TIME; f.vel.setLength(f.speed)
          r.foldT! -= dt
        }
        // The ice: a chunk met is a wreck.
        if (!f.lethal && f.ghost <= 0 && this.air.chunkHit(f.prev, f.pos, r.idx, 7)) { f.lethal = { kind: 'debris', speed: f.speed }; f.hull = 0 }
      }
      f.syncTo(r.p)
      if (f.lethal && !r.p.dead) {
        r.p.dead = true; r.p.hull = 0
        this.ev.wrecked?.(r, f.lethal.kind)
        if (r.ai) r.respawnT = 1.6
        else r.waitRepair = true
      }
      r.idx = this.course.nearest(r.p.pos.x, r.p.pos.z, r.idx)
      this.gatesAir(r)
    }
    this.order.length = 0
    for (const r of this.racers) { r.prog = this.progress(r); this.order.push(r) }
    this.order.sort((a, b) => b.prog - a.prog)
    for (let i = 0; i < this.order.length; i++) this.order[i].place = i + 1
    if (me.finished && this.state === 'racing') this.state = 'done'
  }

  /** ROGUE in an ORBIT race (DUEL at IMPOSSIBLE): its recorded flight at race time t — where it was, and its
   *  attitude (heading, bank, pitch: the craft's own, recorded from its flight). */
  private airReplay(r: Racer, t: number, dt: number): void {
    const f = r.fl!, p = r.p
    this.playback(r, t)
    f.prev.copy(p.prev); f.pos.copy(p.pos)
    f.prevQuat.copy(f.quat); f.quat.setFromEuler(_eul.set(-p.pitch, p.heading, p.bank, 'YXZ'))
    if (t === 0) f.prevQuat.copy(f.quat)
    f.vel.subVectors(f.pos, f.prev).divideScalar(dt); f.speed = f.vel.length(); p.speed = f.speed
    // (The race's own air where it has one: RE-ENTRY's orbit formula low down is ~92,000.)
    f.rho = f.airModel ? f.airModel.drag(f.pos.y) : orbitAir(f.pos.y); f.heat = 0; f.burning = false
    p.dead = false
  }

  /** RE-ENTRY's roll-out after the finish: the nose level along the runway, down to it over ~1 s, braked at ~450 m/s² to a
   *  stop (from Mach 8 in ~6 s, ~8 km — the runway's length); each keeps its own lane, so the field parks side by side. */
  private rollOut(r: Racer, dt: number): void {
    const f = r.fl!, t = this.course.tangent(r.idx), hx = t[0], hz = t[1]
    f.prev.copy(f.pos); f.prevQuat.copy(f.quat)
    // (Braked to stop ~300 m short of the runway's end, at least 450 m/s²; drawn in to a parking lane on it, each its own
    //  — rolled out straight from where they crossed, they ran off its end and stood 200–600 m beside it.)
    // (By the order they finished: five lanes 32 m apart, rows 220 m apart — by racer index, at IMPOSSIBLE every finisher
    //  braked to the same stop and five pairs stood inside each other: the code critic.)
    const slot = r.parkSlot ?? this.racers.indexOf(r)
    const left = Math.max(50, RE.z1 - 300 - 220 * Math.floor(slot / 5) - f.pos.z)
    // (Braked exactly onto its slot — v²/2d, not "at least 450 m/s²": at 450 each stopped where its finish speed took it,
    //  ~9.7–10.3 km on, the rows' 220 m lost in that spread, and slots 0 and 5 (one lane) parked 14 m apart.)
    // (At least 60 m/s²: v²/2d alone tailed off — still creeping at 7–12 m/s 15 s after the finish.)
    f.speed = Math.max(0, f.speed - Math.max(60, (f.speed * f.speed) / (2 * left)) * dt)
    f.levelAlong(hx, hz, 3 * dt)
    const lane = reRunwayX(f.pos.z) + ((slot % 5) - 2) * 32
    f.vel.set(hx * f.speed, 0, hz * f.speed)
    f.pos.x += f.vel.x * dt + (lane - f.pos.x) * Math.min(1, 1.2 * dt); f.pos.z += f.vel.z * dt
    const g = groundH(f.pos.x, f.pos.z) + 3
    f.pos.y += (g - f.pos.y) * Math.min(1, 1.8 * dt)
    f.heat = Math.max(0, f.heat - dt)
    f.syncTo(r.p)
    r.idx = this.course.nearest(r.p.pos.x, r.p.pos.z, r.idx)
  }

  /** The rings: crossing a gate's plane through its ring (within ringR of its centre — across and up). A miss
   *  or a skip costs speed as on the ground; the finish must be flown through. */
  private gatesAir(r: Racer): void {
    if (r.finished) return
    const p = r.p, f = r.fl!, perRing = !!this.course.def.air?.ringAt
    for (const ahead of [0, 1]) {
      const k = r.next + ahead
      if (k >= this.K) continue
      const c = this.course.cps[k]
      // (RE-ENTRY: the ring's plane square to the line in 3D, as it is drawn — upright, on the dive it was crossed edge-on.)
      const [dx, dy, dz] = perRing ? cpDir(c, _cpd) : (_cpd[0] = c.tx, _cpd[1] = 0, _cpd[2] = c.tz, _cpd)
      const s0 = (p.prev.x - c.x) * dx + (p.prev.y - c.y) * dy + (p.prev.z - c.z) * dz
      const s1 = (p.pos.x - c.x) * dx + (p.pos.y - c.y) * dy + (p.pos.z - c.z) * dz
      if (!(s0 < 0 && s1 >= 0)) continue
      // Where it crossed (between the two steps): across, and up.
      const u = -s0 / (s1 - s0)
      const x = p.prev.x + (p.pos.x - p.prev.x) * u, y = p.prev.y + (p.pos.y - p.prev.y) * u, z = p.prev.z + (p.pos.z - p.prev.z) * u
      const off = perRing ? Math.hypot(x - c.x, y - c.y, z - c.z) : hyp((x - c.x) * c.tz - (z - c.z) * c.tx, y - c.y)
      if (off > 40000) continue
      const wide = off > (perRing ? c.half : this.course.ringR)
      if (k === this.K - 1 && wide && !(r.ai && !r.replay)) { if (ahead === 0) this.ev.missedFinish?.(r); continue }
      const missed = wide || ahead === 1
      for (let q = 0; q < ahead + 1; q++) {
        r.passed++
        r.next++
        if (r.passed === 1) r.lapStart = this.clock + r.penalty
        this.ev.gate(r, false, missed && q === 0)
        if (r.passed >= this.K) {
          r.finished = true
          r.finishTime = this.crossedAt(u) + r.penalty
          r.lastLap = r.bestLap = r.finishTime
          r.parkSlot = this.racers.filter((q) => q.finished && q !== r).length
          this.ev.finish(r)
          return
        }
      }
      if (missed) { f.speed *= 0.6; f.vel.setLength(f.speed); p.speed = f.speed; this.ev.missedGate?.(r, wide && ahead === 0) }
      return
    }
    // A rival well past its next ring without crossing it: counted as missed.
    while (r.ai && r.next < this.K - 1 && r.idx > this.course.cps[r.next].i + 60 && r.idx < this.course.cps[r.next].i + 3000) {
      r.passed++
      r.next++
      this.ev.gate(r, false, true)
    }
  }

  /** Back at the last ring passed, along the line, at Mach 20, a moment's grace (no heat, no debris). */
  respawnAir(r: Racer): void {
    const c = this.course.cps[Math.max(0, Math.min(this.K - 1, r.next - 1))]
    const f = r.fl!
    const off = r.ai ? (rand() - 0.5) * 1200 : 0
    // (RE-ENTRY: at the speed of the air there — Mach 20 a few hundred metres over the mesas would hit the next one; and
    //  under the speed its heat holds even at, in the burn — at Mach 20 a repair at ring 8 overheated at once: the code critic.)
    const am = this.course.def.air?.model ?? null
    // (Burnt up: back with the hull still hot, 0.7 — with nothing stored, a repair was a free reset of the heat, and burning up
    //  beat braking for it by 6 s: the user, 2026-12-11.)
    const burnt = !!am && f.lethal?.kind === 'heat'
    f.reset(c.x + c.tx * 600 + c.tz * off * (am ? Math.min(1, c.half / 2500) : 1), c.z + c.tz * 600 - c.tx * off * (am ? Math.min(1, c.half / 2500) : 1), Math.atan2(c.tx, c.tz), 0, am ? Math.min(20, am.throttle(c.y), 0.95 * Math.cbrt(ORBIT_F.cool / (ORBIT_F.heatK * Math.max(1e-9, am.heat(c.y)))) / MACH) : 20)
    f.pos.y = c.y; f.prev.copy(f.pos)
    f.orbitRules = true; f.airModel = am; f.hardHits = !!am
    f.ghost = 2.5
    if (burnt) f.heat = 0.7
    f.syncTo(r.p)
    r.p.dead = false; r.p.hull = 100
    r.idx = this.course.nearest(r.p.pos.x, r.p.pos.z, c.i)
    r.respawnT = 0; r.stuck = 0; r.foldT = 0
  }

  /** A rival's (or the autopilot's) flying: along the line ahead in its own lane — across and up, well inside
   *  the rings — for the better pilots up or down to a curtain's fold; the throttle always, the burner while
   *  there is energy and nothing hot ahead, the retro when the air ahead would burn it at this speed. */
  pilot(r: Racer): FlightControls {
    const c = this.course, f = r.fl!, fc = r.fc ?? (r.fc = { pitch: 0, turn: 0, roll: 0, throttle: true, brake: false, burner: false, aim: new THREE.Vector3(0, 0, 1) })
    const py = c.py!, n = c.n, i = r.idx
    // (RE-ENTRY low down: nearer — 6 km ahead the chord across its curves strayed ~480 m off the line, wider than the arches.)
    const lowK = c.def.air?.ringAt ? 1 - THREE.MathUtils.smoothstep(py[i] - groundH(c.px[i], c.pz[i]), 15000, 40000) : 0
    // (~1.4 s: at 0.5 s the craft, slower to pitch than to aim, overshot the dive's pull-out into the ground; at 1 s it swung
    //  ±300 m round the low line at Mach 10 and came in wide of the finish arch.)
    // (RE-ENTRY's final approach — the line straight and level onto the runway for its last 5 km: nearer, ~0.6 s, to line up on
    //  it in time; at ~1.4 s the field closed on it too slowly and crossed the threshold 40–110 m off.)
    const finK = c.def.air?.ringAt ? 1 - THREE.MathUtils.smoothstep((c.cps[this.K - 1].i - i) * 40, 3000, 8000) : 0
    const ahead = (Math.min(18000, Math.max(6000, f.speed * 1.15)) * (1 - lowK) + Math.min(7000, Math.max(3000, f.speed * 1.4)) * lowK) * (1 - finK) + Math.max(1200, f.speed * 0.6) * finK
    const j = Math.min(n - 1, i + Math.round(ahead / 40))
    // (RE-ENTRY: within ~1.5 s of a low arch, aimed across at the arch itself, not past it — the chord to a point 3–7 km on
    //  cut ring 16's edge off the S-bend at 0.99 of its half: the code critic, round 3. Across only, the height still from
    //  the far point: aimed at the arch in height too the chord dipped to 3 m over the ground. The last arch before the finish
    //  too (left out, the field cut it at 1.14 of its half): 550 m off the runway's axis, the field once crossed the finish
    //  up to 357 m wide after it — the final's landing assist (drive) brings them in now — round 3b. The low
    //  arches only: on the orbit's 5 km rings the nearer aim moved the field into the wreckage.)
    let jl = j
    if (c.def.air?.ringAt && r.next < this.K - 1 && c.cps[r.next].half < 1000) { const ri = c.cps[r.next].i; if (ri > i && ri < j && (ri - i) * 40 > 600 && (ri - i) * 40 < f.speed * 1.5) jl = ri }
    const t = c.tangent(j), tx = t[0], tz = t[1]
    // Its place in the rings' tube (across, up): its grid slot eased toward the line over the first ~15 s, then a
    // slow wander of its own — not a fixed slot ("always flying in the same formations", 2026-11-30).
    const k0 = THREE.MathUtils.smoothstep(this.clock, 2, 16), ph = r.skill * 37.7 + r.name.charCodeAt(0) * 0.61
    let lx = r.lane * (1 - 0.7 * k0) + k0 * 520 * Math.sin(this.clock * (0.15 + 0.06 * r.skill) + ph)
    let ly = (r.laneY ?? 0) * (1 - 0.6 * k0) + k0 * 420 * Math.sin(this.clock * (0.12 + 0.05 * r.skill) + ph * 1.7)
    // The rival just ahead within ~1.5 s: into its trail for the slipstream (the better pilots more readily), and
    // out past it when closing on it.
    if (this.clock > 4) {
      let o: Racer | null = null, od = Infinity
      for (const q of this.racers) {
        if (q === r || q.p.dead || q.finished || !q.fl) continue
        const d = (q.idx - i) * 40
        if (d > 150 && d < f.speed * 1.5 && d < od) { od = d; o = q }
      }
      if (o) {
        const oi = o.idx, ot = c.tangent(oi), op = o.fl!.pos
        const ox = -(op.x - c.px[oi]) * ot[1] + (op.z - c.pz[oi]) * ot[0], oy = op.y - py[oi]
        if (od < 2600 && f.speed > o.fl!.speed - 60) {
          // (Out to its side — the side it is already on, so it never cuts across the rival's nose.)
          const sd = lx >= ox ? 1 : -1
          lx = ox + sd * 900; ly = oy
        } else {
          const wk = THREE.MathUtils.clamp(1.5 - od / (f.speed * 1.0), 0, 1) * (0.45 + 0.5 * Math.min(1, r.skill))
          lx += (ox - lx) * wk; ly += (oy - ly) * wk
        }
      }
    }
    // A curtain's fold (along the tube's top or floor): the better pilots go for every one, the others now and then.
    if (this.air) for (let q = 0; q < this.air.curtains.length; q++) {
      const cu = this.air.curtains[q]
      if (cu.i <= i || cu.i - i > 22000 / 40) continue
      const roll = Math.abs(Math.sin(q * 12.9898 + r.skill * 78.233) * 43758.5453) % 1
      if (r.foldLast !== q && (r.skill > 0.8 || roll < 0.2 + 0.5 * r.skill)) ly = cu.hf - py[cu.i]
      break
    }
    // Inside the tube. (RE-ENTRY: the next ring's own size; low down the wander up and down kept to a share of the height
    //  over the ground, and never under it.)
    const perRing = !!c.def.air?.ringAt, R = perRing ? c.cps[Math.min(this.K - 1, r.next)].half : c.ringR
    const lr = Math.sqrt(lx * lx + ly * ly), lim = perRing ? R - Math.min(650, 0.55 * R) : c.ringR - 650
    if (lr > lim) { lx *= lim / lr; ly *= lim / lr }
    // (RE-ENTRY's final approach: the wander gone over the last 9–4 km before the finish — lined up on the runway's centreline
    //  and down on the line. Riding the tube's edge, the field came in angled across the runway up to 200 m off it.)
    if (perRing) { const fk = 1 - THREE.MathUtils.smoothstep((c.cps[this.K - 1].i - i) * 40, 4000, 9000); lx *= 1 - fk; ly *= 1 - fk }
    let ty = py[j] + ly
    // (Down to 20 m over the ground for the small rings — the runway's arch — else 40.)
    if (perRing) { const g = groundH(c.px[j] - tz * lx, c.pz[j] + tx * lx), agl = py[j] - g; ty = Math.max(g + (R < 250 ? 20 : 40), py[j] + THREE.MathUtils.clamp(ly, -0.4 * agl, 0.6 * agl)) }
    _aim.set(c.px[j] - tz * lx, ty, c.pz[j] + tx * lx)
    // (The low arch's own place across, the slope to the far point kept: its height scaled by the nearer distance, and never
    //  under 40 m over the ground there. Height taken whole from the far point with the arch's place, the aim sat kilometres
    //  under ring 11 in the dive (every rival missed it) and into the ground under the low arches.)
    if (jl !== j) {
      const tl = c.tangent(jl), ax = c.px[jl] - tl[1] * lx, az = c.pz[jl] + tl[0] * lx
      const dj = Math.max(1, hyp(_aim.x - f.pos.x, _aim.z - f.pos.z)), dr = hyp(ax - f.pos.x, az - f.pos.z)
      _aim.set(ax, Math.max(groundH(ax, az) + 40, f.pos.y + (ty - f.pos.y) * Math.min(1, dr / dj)), az)
    }
    // The ice ahead (the next ~4 s): the first chunk the path toward the aim would meet — that path carried on
    // past the aim — and the pilot aims beside it instead, on the side the path already passes it, until it is
    // by. (Nudging the far aim point off it turned the nose too little, too late: a rival flying its lane into
    // a chunk on it was wrecked there ten times in a race, after every respawn.)
    if (this.air) {
      const reach = Math.round((f.speed * 4) / 40)
      const ex = _aim.x - f.pos.x, ey = _aim.y - f.pos.y, ez = _aim.z - f.pos.z, L = ex * ex + ey * ey + ez * ez
      let hit: { x: number; y: number; z: number; r: number } | null = null, hu = Infinity, sx = 0, sy = 0, sz = 0
      if (L > 0) for (const h of this.air.chunks) {
        if (h.i < i - 3 || h.i > i + reach) continue
        const u = ((h.x - f.pos.x) * ex + (h.y - f.pos.y) * ey + (h.z - f.pos.z) * ez) / L
        if (u <= 0 || u >= hu) continue
        const dx = f.pos.x + ex * u - h.x, dy = f.pos.y + ey * u - h.y, dz = f.pos.z + ez * u - h.z
        if (dx * dx + dy * dy + dz * dz < (h.r + 300) ** 2) { hit = h; hu = u; sx = dx; sy = dy; sz = dz }
      }
      if (hit) {
        // (Dead on: round it over the top — any side will do, the same one every time.)
        let sl = Math.sqrt(sx * sx + sy * sy + sz * sz)
        if (sl < 1) { sx = 0; sy = 1; sz = 0; sl = 1 }
        const off = hit.r + 450, Ls = Math.sqrt(L)
        _aim.set(hit.x + (sx / sl) * off + (ex / Ls) * 1500, hit.y + (sy / sl) * off + (ey / Ls) * 1500, hit.z + (sz / sl) * off + (ez / Ls) * 1500)
        // Toward that point, but harder: its angle off the travel ×4 (a few hundred metres seen 30 km off is a
        // hair's turn — begun that gently, the dodge came too late).
        const d = fc.aim!.set(_aim.x - f.pos.x, _aim.y - f.pos.y, _aim.z - f.pos.z).normalize(), v = _v2.copy(f.vel).normalize()
        const k = d.dot(v)
        d.addScaledVector(_v3.copy(d).addScaledVector(v, -k), 3).normalize()
        fc.turn = 0; fc.pitch = 0; fc.roll = 0
        return this.pilotThrottle(r, fc)
      }
    }
    fc.aim!.set(_aim.x - f.pos.x, _aim.y - f.pos.y, _aim.z - f.pos.z).normalize()
    fc.turn = 0; fc.pitch = 0; fc.roll = 0
    return this.pilotThrottle(r, fc)
  }

  /** RE-ENTRY's heat ahead of a racer: the speed the hottest air on the next `sec` seconds of the line holds even at
   *  (Infinity: none ahead) — the AI's own judgement (pilotThrottle), for your HEAT AHEAD cue. */
  safeAhead(r: Racer, sec = 10): number {
    const c = this.course, f = r.fl
    if (!f?.airModel) return Infinity
    let rho = 0
    for (let k = r.idx; k < Math.min(c.n, r.idx + Math.round((f.speed * sec) / 40)); k += 25) rho = Math.max(rho, f.airModel.heat(c.py![k]))
    return rho > 1e-5 ? Math.cbrt(ORBIT_F.cool / (ORBIT_F.heatK * rho)) : Infinity
  }

  /** RE-ENTRY: the heat a racer would peak at coasting on from here for `sec` s along the line's air (drag and heat as
   *  flight.ts steps them) — your HEAT AHEAD cue marks the point of no return, not the even-heat speed. (Over that speed was
   *  normal and safe for a long while: the old cue showed from 4 s in, 157 km up, for 17–34 s of every race, and obeying
   *  it cost 9 s — the code critic, round 3.) */
  heatPeak(r: Racer, sec = 8): number {
    const c = this.course, f = r.fl
    if (!f?.airModel) return 0
    const A = f.airModel, py = c.py!
    let v = f.speed, h = f.heat, pk = h, k = r.idx
    for (let t = 0; t < sec && k < c.n; t += 0.25) {
      const y = py[k]
      v = Math.max(A.floor(y) * MACH, v - ORBIT_F.drag * A.drag(y) * v * v * 0.25)
      h = Math.max(0, h + (ORBIT_F.heatK * A.heat(y) * v * v * v - ORBIT_F.cool) * 0.25)
      if (h > pk) pk = h
      k += Math.max(1, Math.round((v * 0.25) / 40))
    }
    return pk
  }

  /** The pilot's throttle, burner and retro (Race.pilot). */
  private pilotThrottle(r: Racer, fc: FlightControls): FlightControls {
    const c = this.course, f = r.fl!, py = c.py!, n = c.n, i = r.idx
    // The air ahead: its lowest point in the next ~8 s, and the speed that holds even there (heat ∝ ρv³). The
    // better pilots run a little over it and let the heat build — braking only when it has.
    // (The hottest air ahead: with RE-ENTRY's heat a band, its lowest point ahead was cold — a safe speed of Infinity where
    //  the hottest allowed Mach 11.5: the code critic. With the orbit's air the hottest is the lowest, as before.)
    let rho = 0
    for (let k = i; k < Math.min(n, i + Math.round((f.speed * 8) / 40)); k += 25) rho = Math.max(rho, f.airModel ? f.airModel.heat(py[k]) : orbitAir(py[k]))
    const sk = Math.min(1, r.skill)
    // Its pace: the better pilots hold the throttle nearer its full speed and spend the burner more freely; the
    // course's level and the RIVALS setting on top (as on the ground). (RE-ENTRY: the level also how hot it runs — it only
    // moved the top speed, which the heat and the air cap anyway: EASY to IMPOSSIBLE moved the winner 1.5 s.)
    const lvl = (c.def.aiLevel ?? 0) + this.aiBoost
    const hotK = f.airModel ? lvl : 0
    // (Below NORMAL the level bites harder in the burn — the race's time is mostly there, and at 0.03 a level EASY's winner
    //  came in level with NORMAL's: round 3.)
    const safe = rho > 1e-5 ? Math.cbrt(ORBIT_F.cool / (ORBIT_F.heatK * rho)) * (1 + 0.06 * sk + (hotK < 0 ? 0.08 : 0.03) * hotK) : Infinity
    // A mild pull toward you, as on the ground: well ahead of you a rival eases a little and lights the burner
    // less; behind you it pushes (a few per cent; 12 km is ~1.2 s).
    const me = this.racers[0]
    const band = r === me || this.noBand ? 0 : THREE.MathUtils.clamp(-((r.idx - me.idx) * 40) / 12000, -0.2, 0.3)
    r.band = band
    const top = ((f.airModel ? f.airModel.throttle(f.pos.y) : ORBIT_F.throttleMach) * (0.92 + 0.08 * Math.min(1.2, r.skill)) + lvl * 0.8) * MACH * (1 + 0.1 * band)
      // (RE-ENTRY: the level a pace on the whole low course too, steeper below NORMAL — its additive Mach barely moved the
      //  winner, and EASY to HARD came out in no order: the code critic, round 3.)
      // (Faded out over the last ~25 km: at IMPOSSIBLE the field came onto the final ~11% faster, too fast to slow for the
      //  landing in time, and flew past the finish arch.)
      * (f.airModel ? 1 + (lvl < 0 ? 0.1 : 0.025) * lvl * THREE.MathUtils.smoothstep((c.cps[this.K - 1].i - i) * 40, 12000, 25000) : 1)
    fc.throttle = f.speed < Math.min(safe, top)
    fc.brake = f.speed > safe * 1.05 || f.heat > Math.min(0.9, 0.4 + 0.28 * sk + 0.08 * hotK)
    fc.burner = !fc.brake && f.energy > 50 - 35 * Math.min(1, r.skill) + (band < -0.1 ? 35 : 0) && f.speed < Math.min(safe - 400, top + (4 + 6 * r.skill + lvl) * (1 + band) * MACH) && f.heat < 0.25
      // (RE-ENTRY: never in hot air unless well under its safe speed — the heat caps the speed there anyway, and the better
      //  pilots spent their energy in the burn and ran dry in the dive: EASY's field beat NORMAL's — the code critic, round 3.)
      && (!f.airModel || rho <= 1e-5 || f.speed < safe * 0.9)
    // RE-ENTRY's final approach (its last ~7 km): a landing — no burner, down to ~Mach 9.5 (the better pilots a little
    // faster). At IMPOSSIBLE your autopilot came in at Mach 12.4: the straight final was 1.2 s, too short to line up, and it
    // went wide of the finish arch and on round the line's end.
    if (c.def.air?.ringAt && (c.cps[this.K - 1].i - i) * 40 < 7000) {
      const vmax = (9.5 + 0.4 * Math.min(1, r.skill)) * MACH
      fc.burner = false
      if (f.speed > vmax) { fc.throttle = false; fc.brake = f.speed > vmax * 1.03 }
    }
    return fc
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
    // FLASH FLOOD: the dry line — across the track 1.2 s ahead, the lane with the least water (and the least move from
    // where it's going), looked at ten times a second.
    if (c.def.flood) {
      // (It moves toward the dry lane at most 250 m a second: where the dry side changes banks it jumped 500 m at once,
      //  the craft swung across, overshot 400 m out and met the forest.)
      if (r.dryLane === undefined || r.dryT === undefined || this.clock - r.dryT > 0.1 || this.clock < r.dryT) {
        const cur = r.dryLane ?? lane, want = this.dryLaneAt(r, p.speed, cur)
        r.dryLane = cur + THREE.MathUtils.clamp(want - cur, -25, 25); r.dryT = this.clock
      }
      // (Each its own weave about it: on the one dry lane the field rode nose to tail and piled up.)
      lane = r.dryLane + (lane - r.lane) * 0.6 * THREE.MathUtils.clamp((r.dryW ?? 600) / 300, 0.3, 1)
    }
    // (Drag: no swerving off the grid — every racer has one 60 m ahead in its lane, and all swung at once.)
    // (Drag: no lane swings at all — the side thrusters below do the dodging, only when closing.)
    const settled = !c.def.drag
    for (const o of this.racers) {
      if (o === r || !settled || o.finished) continue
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
    // (Never past most of the course's own width: YAKOU's halved avenues and SKYWAY's deck are narrower than 220 m a side.)
    const gw = this.course.gateHalf
    // (FLASH FLOOD: the whole gate's width — its dry line is the high bank's edge, 150–340 m out.)
    // (A narrower lane where the course says — LOST CITY's causeway.)
    let laneCap = Infinity
    if (c.def.lanes) { const z = c.pz[r.idx]; for (const [z0, z1, hw] of c.def.lanes) if (z > z0 && z < z1) laneCap = Math.min(laneCap, hw) }
    const fl = !!c.def.flood
    const laneLim = toGate > 0 && toGate < p.speed * (fin ? 2.0 : 1.0) + 300 ? Math.min(fin ? 110 : fl ? 280 : 175, gw * (fin ? 0.5 : fl ? 0.85 : 0.7)) : Math.min(fl ? 300 : 220, gw * (fl ? 0.9 : 0.85))
    // (Your autopilot inside the straight-on route: it ran 64 m down the mesa's cliff.)
    if (!r.ai && c.def.routeLane && c.def.routeLane(0, c.pz[r.idx])) laneCap = Math.min(laneCap, 80)
    const laneLimC = Math.min(laneLim, laneCap)
    // THE CROSSING: a rival's route this split — its lane centred on it, its wander kept inside it (course.ts routeLane).
    // (Looked up a third of a second ahead: the route swings 1.3 km sideways as it parts and meets, and steering after the
    //  line's heading the rivals lagged it 350–550 m — ~11 junction gates missed a race, up the canyon's walls as they
    //  formed: the code critic.)
    const rlI = Math.min(n - 1, r.idx + Math.round((p.speed * 0.33) / 40))
    const rWho = this.routeWho(r)
    const rl = r.ai && c.def.routeLane ? c.def.routeLane(rWho, c.pz[rlI], this.routeRot) : null
    const rlNow = rl && c.def.routeLane ? c.def.routeLane(rWho, c.pz[r.idx], this.routeRot) : null
    // (By how hard it turns, not whenever the route moves: cut through every parting and meeting — 8 km of each 20 km
    //  sector on a side route, never straight on — the burner cost the side routes 0.7–2 s: the code critic, round 2.)
    const rlMoving = !!rl && !!rlNow && Math.abs(rl[0] - rlNow[0]) > 25 + 0.06 * p.speed
    // A gate of its own width, off the line (LOST CITY's root gates, the one between the pyramids: CourseDef.gateOff): in
    // the last ~1 s before it the lane centred on it, inside 60% of its half — lanes about the line missed it (a miss keeps
    // 60% of your speed) or met a pillar.
    const gOwn = !rl && r.ai && toGate > 0 && toGate < p.speed + 300 && nextGate.half < gw
    const gOff = gOwn ? (nextGate.x - c.px[nextGate.i]) * -nextGate.tz + (nextGate.z - c.pz[nextGate.i]) * nextGate.tx : 0
    const rlC = rl ? rl[0] : gOff, rlW = rl ? Math.min(laneLimC, rl[1]) : gOwn ? Math.min(laneLimC, nextGate.half * 0.6) : laneLimC
    const rlOn = !!rl || gOwn

    // (tools/optline.mjs: a searched racing line for your autopilot — the lane at points along the course.)
    const pol = !r.ai ? this.playerPolicy : null
    if (pol) { const f = THREE.MathUtils.clamp(r.idx / pol.step, 0, pol.lane.length - 1.001), k = Math.floor(f), u = f - k; lane = pol.lane[k] + (pol.lane[k + 1] - pol.lane[k]) * u }
    // (A narrower lane — LOST CITY's causeway: the field's spread scaled into it, not clamped — clamped, 38–48% of the field
    //  rode its two edges, and every contact on the causeway was there: the code critic, round 2.)
    if (!rl && laneCap < laneLim) lane *= laneCap / laneLim
    lane = rlOn ? rlC + THREE.MathUtils.clamp(lane, -rlW, rlW) : THREE.MathUtils.clamp(lane, -laneLimC, laneLimC)
    const horizon = r.idx + Math.round((p.speed * 3.5 + 400) / 40)
    // Where it actually is across the line (right = +).
    const _t0x = c.tangent(r.idx), t0x = _t0x[0], t0z = _t0x[1]
    const myLat = (p.pos.x - c.px[r.idx]) * -t0z + (p.pos.z - c.pz[r.idx]) * t0x
    let aimI = -1
    // EJECTA: a bomb's zone only for a racer that would get there as it lands (±0.4 s) — it strikes at its landing and
    // never after; every rival steered round every zone from throw to landing, and the pack funnelled into each salvo's
    // gap: every crash, spin and contact of the field (the code critic, round 2).
    const bT = this.bombT, bSpd = Math.max(50, p.speed)
    const bombOff = (o: { i: number; bomb?: number }) => o.bomb !== undefined && !!bT && Math.abs(((o.i - r.idx) * 40) / bSpd - (bT[o.bomb] + FLIGHT_S - this.clock)) > 0.4
    for (const rk of this.course.rocks) {
      // (Until it is actually behind: dropping it 80 m out swung the AI back into it at Mach 5.)
      if (rk.i < r.idx - 1 || rk.i > horizon) continue
      if (bombOff(rk)) continue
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
        if (Math.abs(o.i - rk.i) >= 12 || bombOff(o)) continue
        const b0 = o.lat - o.r * 1.8 - 30, b1 = o.lat + o.r * 1.8 + 30
        let j = nb++
        while (j > 0 && BLK0[j - 1] > b0) { BLK0[j] = BLK0[j - 1]; BLK1[j] = BLK1[j - 1]; j-- }
        BLK0[j] = b0; BLK1[j] = b1
        if (nb >= BLK0.length - 1) break
      }
      // A spire coming up soon may be passed on the side the craft is already on even outside the
      // squeeze (crossing through it is never the way round): search a wider band then.
      const lim = soon ? Math.max(laneLimC, 280) : laneLimC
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
    if (aimI < 0) lane = rlOn ? rlC + THREE.MathUtils.clamp(lane - rlC, -rlW, rlW) : THREE.MathUtils.clamp(lane, -laneLimC, laneLimC)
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
    // (YAKOU's loops: a nearer look — taken 0.45 s ahead the line's heading round a 1.5 km junction turn, it cut the
    //  corner ~200 m, off SKYWAY's deck.)
    // (LAST TRAIN: the near look and the firm pull of the finish all the way — at Mach 11 the 0.45 s look is 1.7 km down
    //  the city's 15 km S-bends: the field weaved parapet to parapet across its 360 m deck and struck them.)
    // (THUNDERHEAD: the same while going round a fallen tree — on the 0.45 s look the field cut 100 m inside its lane.)
    // (THE CROSSING too: on the 0.45 s look everything cut the line's bends ~150 m — down the mesa's cliff.)
    const tight = autoFin || !!c.def.chase || !!c.def.routeLane || ((!!c.def.storm || !!this.bombT) && aimI >= 0)
    const look = Math.min(n - 1, r.idx + Math.round((p.speed * (tight ? 0.1 : c.def.brakeAhead ? 0.2 : 0.45) + 60) / 40))
    const _tx = c.tangent(look), tx = _tx[0], tz = _tx[1]
    const lineH = Math.atan2(tx, tz)
    const cte = lane - myLat
    // (The firmer pull only at speed: off the grid at Mach 1 it threw them across the deck into the far parapet.)
    const want = lineH - Math.atan2((autoFin ? 5 : tight ? 3 + 2 * THREE.MathUtils.smoothstep(p.mach, 4, 8) : 3) * cte, p.speed + 60)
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
    // A mountain course's serac steps: lined up for the jump — the last ~1.4 s before a lip no lane change, the nose on
    // the course — and in the air the nose kept on the travel (it lands straight). (Steering for the line in the air,
    // a rival landed crooked and spun; hands off, one taking off mid-correction flew 2 km across the valley and missed
    // the next gate — every rival missed one.)
    if (c.def.mountain?.lips) {
      const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
      if (p.airborne) {
        const dh = wrap(Math.atan2(p.vel.x, p.vel.z) - p.heading)
        ctl.steer = THREE.MathUtils.clamp(-(dh * 4) / Math.max(p.turnMax, 0.15), -1, 1)
      } else if (c.def.mountain.lips.some((L) => L - p.pos.z > 0 && L - p.pos.z < p.speed * 1.4 + 200)) {
        const t = c.tangent(r.idx), dh = wrap(Math.atan2(t[0], t[1]) - p.heading)
        ctl.steer = THREE.MathUtils.clamp(-(dh * 4) / Math.max(p.turnMax, 0.15), -1, 1)
      }
    }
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
    // (Never under −1.2: below it the grip factor went negative and every racer's speed NaN within a second — found by
    //  tools/aitune.mjs searching down to −2.)
    const L = pol ? pol.L : Math.max(-1.2, (c.def.aiLevel ?? 1) + this.aiBoost + (this.sub === 'duel' ? 1.2 : 0))
    // IMPOSSIBLE: never wreck (hits glance off), and racer-to-racer knocks never wreck them either.
    p.unwreckable = this.aiBoost >= 4
    const gripSafe = kap > H.gripQ ? (H.gripK / (kap - H.gripQ)) * (0.84 + r.skill * 0.08 + (L - 1) * 0.3) / MACH : 99
    let safe = Math.max((H.yawHigh * 1000) / Math.max(bend, 1e-3) / MACH, gripSafe)
    // YAKOU's loops (CourseDef.brakeAhead): each bend ahead at its own sharpness, braked for in time. (The look above
    // averages the turn from here, so a junction 6 km off read as a gentle curve and the field arrived at Mach 7; on
    // the city's half-scale avenues the slide wide went into the corner's buildings.)
    if (c.def.brakeAhead) {
      const kB = CFG.speed.brakeK, reach = Math.round((p.speed * 4) / 40) + 10
      for (let s = 5; s <= reach; s += 5) {
        const i1 = Math.min(n - 1, r.idx + s), i0 = i1 - 5
        if (i0 <= r.idx - 5) continue
        const _a = c.tangent(i0), _b = c.tangent(i1)
        const k = Math.acos(THREE.MathUtils.clamp(_a[0] * _b[0] + _a[1] * _b[1], -1, 1)) / 200
        if (k < 2e-5) continue
        const gs = k > H.gripQ ? (H.gripK / (k - H.gripQ)) * (0.84 + r.skill * 0.08 + (L - 1) * 0.3) : 99 * MACH
        const vs = Math.max(H.yawHigh / k, gs) * 0.9
        // (Exponential braking: Δv ≈ brakeK × distance, less the time the brake takes to come on — taken at 60%: the
        //  brake is weaker steering, and at 100% the field still reached the turn at Mach 7.)
        safe = Math.min(safe, (vs + 0.6 * kB * Math.max(0, s * 40 - p.speed * 0.6)) / MACH)
      }
    }
    // Rubber band toward the player (mild): ahead → a lower ceiling, behind → a higher one.
    const gap = this.progress(r) - this.progress(this.racers[0])
    // (Raised again, 2026-11-21: "I crashed twice and still won". Ahead of you they ease a little;
    // behind, they push hard.)
    // (Up again after a playtest win from 10th: the field must hold Mach 6 like you do.)
    // (Narrowed: at -0.4…+0.6 the pack stayed within a second of you all race — places felt assigned.)
    // (No speed cap, 2026-11-23: the player asked for none. The pull toward you is a few per cent of
    // engine strength — ahead of you a little weaker, behind a little stronger — not a ceiling.)
    // (AVALANCHE: a rival behind you is chasing too — the snow hunts YOU, and a field left 5–10 s behind a player flat out
    //  on the burner was buried whole, "the rivals on elite all got burried". Its pull toward you goes on growing to 1
    //  at 2.5 km behind, and it lights the burner on a shorter clear look ahead: below.)
    const chase = !!this.aval && !this.noBand && r.ai && gap < -600
    // (ELITE and up race honestly: no easing ahead of you, no surge from behind — 'they feel like they're rubber banding',
    //  the user, 2026-12-12; below it, softer ahead than it was: -0.12, not -0.2.)
    const honest = this.aiBoost >= 2 && !chase
    const band = this.noBand || honest ? 0 : THREE.MathUtils.clamp(-gap / 2500, -0.12, chase ? 1 : 0.3)
    r.band = band
    // Throttle commitment by level (and more when behind you): how close to full cruise they hold. The
    // burner on top has no ceiling — a bold or trailing rival goes past any speed you reach.
    // (Only a rival's engine: the autopilot flying you must not change your craft — a replay of its inputs
    // then flew a different ship.)
    if (r.ai) p.maxMach = CFG.speed.boostMach * Math.min(1, 0.8 + 0.2 * L + Math.max(0, band) * 0.15)
    if (r.ai) p.burnMul = (1 + (L - 1) * 0.35) * (1 + (r.skill - 0.95) * 0.05) * (1 + band * (chase ? 0.45 : 0.12))

    const corner = p.mach > safe * 0.92
    ctl.boost = !corner && Math.abs(err) < 0.5
    // The afterburner on the long straights only (it locks the steering), and only when the line
    // and their lane are clear for a while; the bolder ones light it more.
    // (In bursts, as you do: clear means nothing in its own lane for ~1.2 s — 3 s and anything near the
    // lane kept them off the burner 97% of the time on the spire courses, at Mach 4 while you ran 7+.)
    const clearAhead = !this.course.rocks.some((rk) => rk.i > r.idx && rk.i < r.idx + (p.speed * (chase ? 0.5 : 0.9 + 0.3 * L)) / 40 && Math.abs(rk.lat - lane) < rk.r * 1.3 + 35)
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
    // AVALANCHE is a downhill: they hold the burner as you do (the user drives it on Shift + W the whole way, 47 s, and
    // left ELITE 5–10 s behind — all of it buried) wherever their lane is clear for ~0.5 s and the bend is one the
    // burner's steering can hold; their level is in the engine (burnMul), not in how rarely they light it.
    if (this.aval && this.state === 'racing' && !p.unwreckable) {
      // (On unless something stands in their actual path within ~0.45 s, or the bend is past what the burner's steering
      //  holds: with the field's usual tests — settled in a lane clear for ~1 s — they burned 17–33% of the race, and
      //  you on Shift all of it.)
      const blocked = this.course.rocks.some((rk) => rk.i > r.idx && rk.i < r.idx + (p.speed * 0.45) / 40 && Math.abs(rk.lat - myLat) < rk.r * 1.2 + 25)
      // (LAST TRAIN: only where the burner's steering holds the bend with room to spare — its deck is 360 m between
      //  parapets, and burning on through the city's 15 km bends at Mach 13 the whole field slid into them together.)
      // (And pointing down the line: lit 14° off it, the burner's tenth of a stick couldn't bring it back before the far
      //  parapet.)
      ctl.burner = p.mach > 2.5 && !blocked && p.speed * kap < burnTurn * (this.course.def.chase ? 0.7 : 0.9 + 0.4 * L) && (!this.course.def.chase || Math.abs(err) < 0.05)
      if (ctl.burner) ctl.boost = true
    }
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
    // (THE CROSSING: no burner while the route swings across, or far off it — on the burner at IMPOSSIBLE a rival 500 m off
    //  its lane couldn't turn, and flew the rising fins.)
    if (rlMoving || (rl && Math.abs(lane - myLat) > 120)) ctl.burner = false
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
    // Past the line: off the throttle and braking down to a cruise — flat out, your craft ran out the 20 km run-off and
    // crashed 46 km past the line behind the results (LOST CITY's code critic, round 2). Finishers are out of the
    // contacts, the wakes and the lane swings (braked, they were obstacles past the line — round 1); not on a chase
    // (LAST TRAIN's train, AVALANCHE's snow run on behind them).
    if (r.finished && !c.def.chase && !this.aval) { ctl.boost = false; ctl.burner = false; ctl.brake = p.mach > 1.5 }
    p.cooling = r.finished && !c.def.chase && !this.aval
    // (…and a finished rival eases off sideways from any finisher within ~14 m: out of the contacts, braked rivals drifted
    //  together and parked 0.7–2.7 m apart, two crafts drawn through each other — the code critic, BLACK ICE round 3.)
    if (r.ai && r.finished && !c.def.chase && !this.aval) {
      let push = 0
      for (const o of this.racers) {
        if (o === r || !o.finished || o.p.dead) continue
        const dx = o.p.pos.x - p.pos.x, dz = o.p.pos.z - p.pos.z
        const ahead = dx * p.fwd.x + dz * p.fwd.z, side = dx * p.right.x + dz * p.right.z
        if (Math.abs(ahead) < 30 && Math.abs(side) < 14) push += side > 0 ? -1 : side < 0 ? 1 : (this.racers.indexOf(r) & 1 ? 1 : -1)
      }
      if (push) ctl.strafe = THREE.MathUtils.clamp(push, -1, 1)
    }
    // Stuck on something: back on the line. (Rivals only: flying you, the autopilot must not move your craft
    // by anything but its inputs — a replay could not reproduce the teleport.)
    // (Also once you have finished — the state is 'done' and a rival stalled then showed 'N KM TO GO' on the card for good — and
    //  by progress too: SKYWAY's two rivals sat ~50 km out all race, sliding along a barrier too fast for 'speed < 120'.)
    if (r.ai && this.state !== 'grid' && !r.finished && r.buried === undefined && r.respawnT <= 0 && !p.crashing) {
      r.stuck = p.speed < 120 ? r.stuck + dt : 0
      if (r.stallT === undefined || r.stallI === undefined || this.clock < r.stallT) { r.stallT = this.clock; r.stallI = r.idx }
      else if (this.clock - r.stallT > 5) {
        // (Under ~25 course points — 1 km — in 5 s: not racing, whatever its speed.)
        if (r.idx - r.stallI < 25) r.stuck = 99
        r.stallT = this.clock; r.stallI = r.idx
      }
      if (r.stuck > 2.5) {
        // (Only stalls count: the second from one gate goes ~600 m on, then more — past whatever held it.)
        r.stallN = r.stallGate === r.next ? (r.stallN ?? 0) + 1 : 0
        r.stallGate = r.next
        this.respawn(r, !this.aval && r.stallN >= 1 ? Math.min(3, r.stallN) * 15 : 0)
      }
      // THE CROSSING: a rival knocked ~450 m off its route (onto a fin, another route) is put back on it — steering across
      // it flew over fins and mesas for 10–12 s, 900 m off and 214 m up a wall (the code critic, round 2).
      else if (rl && !p.airborne && Math.abs(myLat - rl[0]) > 450) this.respawnNear(r)
    }
  }

  shift(dx: number, dz: number): void {
    for (const r of this.racers) if (r.p !== this.player) r.p.shift(dx, dz)
  }
}
