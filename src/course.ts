// The race course (one of COURSES): a route across the desert, resampled to an even 40 m polyline (the
// racing line the AI follows and the minimap draws), with:
//   gates      — every ~5 km: two 140 m towers and a glowing banner, the next one lit
//   pylons     — knee-high markers down both edges every 320 m (they read speed as much as track)
//   boost pads — glowing chevron strips on the line: run over one for a shove
//   mounds     — jumps on and beside the line (terrain.ts): their crests launch you
import * as THREE from 'three'
import { drawWear, type WearIn } from './wear'
import { REENTRY_AIR, type AirModel } from './flight'
import { BIOME, biLineX, BLACKI, reLineX, bvLineX, cfLineX, CR, crLineX, crRouteLat, crSectorAt, crSpread, floodValleyX, GI, giLineX, groundH, setMounds, STORM, suLineX } from './terrain'
/** The next-gate light: cyan in the desert, amber on the ice (cyan vanished against a cold sky). */
const NEXT = BIOME === 'ice' ? [3, 1.3, 0.3] : [0.6, 3.2, 5]
const AFTER = BIOME === 'ice' ? [1.4, 0.65, 0.18] : [0.4, 1.6, 2.4]
const CURT = BIOME === 'ice' ? [1.3, 0.6, 0.15] : [0.2, 1.4, 2.0]
import { patchStandard, SKY_FOG_ONLY } from './shaders'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { AVA_FLANK, AVA_FLOOR, AVA_HALF, AVA_LIPS, AVA_WALL, AVA_XAT, AVALANCHE_TOP } from './avashape'
import { avenueX, LOOP_JS, SKY_JS, SKY_R, streetLoop, TRUNK_I, warpX } from './citylayout'
import { uploadFirst } from './upload'
export { AVA_LIPS, AVALANCHE_TOP } from './avashape'
/** √(a² + b²): Math.hypot allocated a number on every call in the step code (audit, 2026-11-28). */
const hyp = (a: number, b: number): number => Math.sqrt(a * a + b * b)

const STEP = 40
const ROAD_SURFACE = false
export const GATE_HALF = 260
export const LAPS = 1

/**
 * A course, as data: the same desert, a different route. Distances in metres along the race unless
 * said otherwise; `xAt` gives the line's x for a world z (the course always heads +z).
 */
export interface CourseDef {
  id: string
  /** Glowing ground lines down both edges and dashes down the middle (the route at a glance). */
  ribbons?: boolean
  /** Medal pace (1 = the standard Mach 6.6 / 5.9 / 5.2 averages); twisty courses lower. */
  medalPace?: number
  /** Rivals (and the autopilot) brake for each bend ahead in time, at its own sharpness (race.ts drive) — YAKOU's
   *  loops, whose junctions come up at Mach 7 between walls. */
  brakeAhead?: boolean
  /** Gates in a tight bend this many times as wide (YAKOU's loops — the player: "make the checkpoints in turns wider to
   *  allow a wider turn radius"). */
  bendWide?: number
  /** YAKOU: a train of this line (citylayout TRAIN_LINES) placed lead m ahead of the start when the lights go
   *  (main.ts), toward the finish — a race against the express. With `pace` (Mach, low and high) it is the race's own:
   *  it runs alongside YOU, its nose about `lead` ahead, between those speeds once it's up to them (race.ts pacer). With
   *  `mach` it is the race's own at that speed, its nose past the start line on the count's 3 (BULLET LINE). */
  train?: { line: number; lead: number; pace?: [number, number]; mach?: number }
  /** The run-off past the finish (m, default 6 km). (THUNDERHEAD's field finishes at Mach 6: 6 km was 2.5 s, and they
   *  flew off the end of the line behind the results — your craft too.) */
  runoff?: number
  /** Stretches where the AI keeps within a narrower lane: [z from, z to, half-width m] (LOST CITY's causeway: its top
   *  is 120 m wide, the swamp either side drags). */
  lanes?: [number, number, number][]
  /** FLASH FLOOD (docs/FLASHFLOOD.md): the water rising through the race over its valley (terrain.ts floodLevel). */
  flood?: boolean
  /** THUNDERHEAD (docs/THUNDERHEAD.md): the storm — night, lightning, and giant trees struck down across the line
   *  (src/stormtrees.ts, race.ts stepStorm). */
  storm?: boolean
  /** YAKOU's LAST TRAIN: a train comes up the line behind the field and runs down whoever it reaches — AVALANCHE's
   *  chase (race.ts aval) on rails. */
  chase?: boolean
  /** Loops: bends tighter than this (m) get three gates through them (default 1400). */
  tightR?: number
  name: string
  /** One line for the course card. */
  blurb: string
  /** Race length (km). */
  km: number
  /** An open course: the line's x for a world z (heading +z). */
  xAt?: (z: number) => number
  /** A loop: a closed path, u 0…1 → (x, z); the race is one lap, finishing where it started. */
  loop?: (u: number) => [number, number]
  /** Gate spacing (m). */
  gateEvery: number
  /** Gates at these distances along the race (m) — besides the start and the finish — instead of one every gateEvery
   *  (THE CROSSING: only where its routes meet; a gate mid-sector would choose the route for you). */
  gatesAt?: number[]
  /** Boost pads at these (m along the race, lat m: right +) instead of every padEvery (THE CROSSING: on its side routes). */
  padsAt?: [number, number][]
  /** A rival's route here (THE CROSSING): from its number in the field and z, its route's centre (lat m, right +) and how
   *  far it may wander about it — or null off the routes. */
  routeLane?: (who: number, z: number, rot?: readonly number[]) => [number, number] | null
  /** Jumps, as fractions of the race (on the line every third; the test hooks use these). */
  jumps: number[]
  /** Runs of whoops (four small mounds), as fractions. */
  whoops: number[]
  /** Boost pad spacing (m). */
  padEvery: number
  /** Spire spacing [min, max] (m) at a world z (km), or null for none there. */
  spireGap: (zKm: number) => [number, number] | null
  /** Chance a spire gets a partner (a rock gate to thread). */
  rockGateP: number
  seed: number
  /** Named sections, shown as you enter them: [world z (km), name]. */
  sections: [number, string][]
  /** Racers on the grid, you included (default 10). */
  racers?: number
  /** A drag race: the field paces itself on you (neck and neck), no spires. */
  drag?: boolean
  /** How worn the line is (0 none … 1 a packed, scorched lane; default 1). */
  wear?: number
  /** Jump size: height ×, radius × (default 1, 1). */
  rampH?: number
  rampR?: number
  /** Each jump on one half of the track, alternating sides: take it or go round (the drag race). */
  rampHalf?: boolean
  /** Each jump's offset across the line (m; + right), in place of the usual pattern (centre, right, left). */
  jumpLat?: number[]
  /** A dip just past each jump's crest (depth, radius, how far past; m): the crest a lip. At Mach 10 a launch whose
   *  step ended 0–30 m past a round crest was caught by the hover on the next — half the field rode over it. */
  jumpDrop?: [number, number, number]
  /** Each jump laid as this many mounds across the line, a radius apart (a level crest across the corridor, ~1.77× one
   *  mound's height: a single round mound launched no one 120 m or more off the line). */
  jumpRow?: number
  /** Just launched, not caught by the crest still rising under you (player.ts LAUNCH). */
  sureLaunch?: boolean
  /** Gates made wider: [z (m), half (m)] — a gate within 1.5 km of z. */
  wideGates?: [number, number][]
  /** Gates set off the line, at their own width: [z (m), offset (m, + the line's right), half (m)] — a gate within 1.5 km
   *  of z (LOST CITY: in the root gates' openings, each off to one side). */
  gateOff?: [number, number, number][]
  /** Laps of a loop (default 1). */
  laps?: number
  /** Extra AI top speed on this course (Mach). */
  /** AI difficulty on this course (1 = par: the field's winner near a normal human's time). Tuned by
   *  tools/aitune.mjs against the player's own best times. */
  aiLevel?: number
  /** How far mesas keep from the line (m, default 850): small → a canyon. */
  clearance?: number
  /** A gorge round the loop (src/canyon.ts): continuous walls either side of a wide floor, in this style. */
  gorge?: 'desert' | 'ice' | 'lava' | 'forest'
  /** Gate width (half, m) and tower height × (default 260, 1). */
  gateHalf?: number
  gateTall?: number
  /** An ORBIT race (docs/ORBIT-RACE.md): flown, not driven. The line is the ground track; `alt` its height
   *  (m) at a fraction u (0 … 1) of the lap. The gates are rings at that height (radius `ringR`, default
   *  2.5 km); no mounds, pads, spires, pylons or towers. Its menu world is ORBIT. */
  /** An ORBIT race: the height (m) at lap fraction u, the rings' radius, where the aurora's curtains hang (one
   *  in each gap between rings in these ranges of u) and where the ice is strewn. */
  air?: {
    alt: (u: number, x?: number, z?: number) => number; ringR?: number; curtainU?: [number, number][]; iceU?: [number, number]
    /** Each ring's own radius by u (RE-ENTRY: 2.5 km in orbit … ~150 m over the runway); else `ringR` for all. */
    ringAt?: (u: number, x?: number, z?: number) => number
    /** The race's own air (flight.ts AirModel: RE-ENTRY, down to the ground); else orbitAir. */
    model?: AirModel
  }
  /** A mountain course (src/mountain.ts, docs/AVALANCHE.md): the land rises into a massif round the line. `top`(z)
   *  the floor's height (m) along the course (world z), `half`(z) the floor's half-width, `wall`(z) how high its
   *  sides climb; `slopeG` how hard the slope pulls (m/s² per unit grade); `avalanche` chases the field. */
  mountain?: {
    top: (z: number) => number; half: (z: number) => number; wall: (z: number) => number; slopeG: number; avalanche?: boolean
    /** The floor's own shape on top of `top` (m) at z, `a` metres off the line — the serac steps, cut into the floor
     *  only (the walls stand on the smooth `top`). */
    floor?: (z: number, a: number, half: number) => number
    /** How far off the line (m) the massif's outer flanks begin to fall to the plain (default half + 4.2 km). */
    flank?: (z: number) => number
    /** The serac steps' lips (z, m), for the map and the preview. */
    lips?: number[]
  }
}

const ramp8 = (z: number) => (z <= 0 ? 0 : z >= 8000 ? 1 : (z / 8000) ** 2 * (3 - (2 * z) / 8000))

/** Course 1: 165 km, nearly straight — flat out, spires to weave, micro-corrections. */
export const SPRINT: CourseDef = {
  id: 'sprint',
  name: 'THE SPRINT',
  blurb: 'NEARLY STRAIGHT · SPIRES TO WEAVE · FLAT OUT',
  km: 165,
  // A sprint, not a loop: nearly straight. Two slow sine bends (62 km and 23.5 km wavelengths, radius
  // never under ~6 km) ease in after the first 8 km. (A looping course kept turning — "why make it a
  // loop, can make it much much more straight": user, 2026-11-20.)
  xAt: (z) => {
    // Three S-bend sections (14 km wavelength, radius ≥ ~4.5 km) eased in and out of the long run.
    let ess = 0
    for (const c of [40000, 95000, 145000]) {
      const d = Math.abs(z - c) / 12000
      if (d < 1) ess += (1 - d * d) ** 2 * 1100 * Math.sin((2 * Math.PI * (z - c)) / 14000)
    }
    return ramp8(z) * (4200 * Math.sin((2 * Math.PI * z) / 62000) + 1800 * Math.sin((2 * Math.PI * z) / 23500 + 1.2) - 1800 * Math.sin(1.2) + ess)
  },
  gateEvery: 5000,
  jumps: [0.075, 0.17, 0.3, 0.41, 0.55, 0.64, 0.77, 0.88, 0.95],
  whoops: [0.22, 0.52, 0.81],
  padEvery: 8000,
  spireGap: () => [800, 2000],
  rockGateP: 0.22,
  seed: 99,
  sections: [],
}

/**
 * Course 2: 85 km, technical. Meanders, a spire forest, two hairpins you must brake for, the jump
 * fields, a last run to the line. (Plan: docs/COURSE-2.md.)
 */
export const DRY_RIVER: CourseDef = {
  id: 'dry-river',
  medalPace: 0.82,
  name: 'DRY RIVER',
  blurb: 'TECHNICAL · SPIRE FOREST · HAIRPINS · JUMPS',
  km: 85,
  xAt: (z) => {
    // Every bend is a (1 − cos) bump: no heading jump at its ends (windowed sines left stray tight
    // corners where the window closed). Peak curvature = h·(2π/L)², radius its inverse.
    const bump = (z0: number, L: number, h: number) => (z > z0 && z < z0 + L ? h * (1 - Math.cos((2 * Math.PI * (z - z0)) / L)) : 0)
    // Meanders (9–27 km): two long swings, radius ~4 km.
    const meander = bump(9000, 9000, 510) + bump(18000, 9000, -510)
    // The forest (28–40 km): a slow drift only.
    const drift = bump(28000, 12000, 260)
    // The hairpins (44–58 km): out left then out right, 7 km long and 2.4 km high — each a 47° kink
    // in, a ~95° apex of radius ~1 km (Mach ~3.5 at the limit), a 47° kink out.
    const pin = bump(44000, 7000, 1200) + bump(51000, 7000, -1200)
    // A gentle wander elsewhere, so the straights are not ruler lines.
    const wander = 900 * Math.sin((2 * Math.PI * z) / 37000 + 0.6) - 900 * Math.sin(0.6)
    return ramp8(z) * (wander + meander + drift) + pin
  },
  gateEvery: 4000,
  // The jump fields: z ~60–71 km, clear of the last hairpin's exit.
  jumps: [0.04, 0.76, 0.78, 0.8, 0.82, 0.845, 0.87, 0.89],
  whoops: [0.15, 0.77, 0.83],
  padEvery: 6500,
  spireGap: (zk) => (zk >= 28 && zk < 40 ? [260, 650] : zk >= 40 && zk < 59 ? null : [900, 2200]),
  rockGateP: 0.38,
  seed: 4242,
  sections: [[9, 'THE MEANDERS'], [28, 'SPIRE FOREST'], [42.5, 'THE HAIRPINS'], [59, 'JUMP FIELDS'], [72, 'LAST RUN']],
}

/**
 * Course 3: a 200 km drag race. Twenty racers, no spires — just the line, ramps that throw you a
 * long way, and a field that paces itself on you so it stays neck and neck. Mach 10+ is the game.
 */
export const DRAG: CourseDef = {
  id: 'drag',
  name: 'THE LONG DRAG',
  blurb: '20 RACERS · NO SPIRES · DRAFT TO WIN',
  km: 200,
  // Straight, with a breath of a curve so it is not a ruler line.
  xAt: (z) => ramp8(z) * 700 * Math.sin((2 * Math.PI * z) / 95000),
  gateEvery: 20000,
  // Three ramps, each on one side.
  // Three ramps in the whole race, each on one half of the track ("too annoying" at sixteen).
  jumps: [0.25, 0.55, 0.85],
  whoops: [],
  padEvery: 12000,
  spireGap: () => null,
  rockGateP: 0,
  seed: 7,
  sections: [],
  racers: 20,
  drag: true,
  wear: 0.3,
  // (Gentler: "too aggressive" at 2.2× — 2026-11-21.) Still launches at Mach 11; ~half the track wide.
  rampH: 1.5,
  rampR: 0.95,
  rampHalf: true,
  // Big gates ("bigger and wider for the sake of easyness"): 1.2 km between the towers, half again as tall.
  gateHalf: 600,
  gateTall: 1.5,
}

/** A loop's length (m), measured along the path. */
function loopLength(f: (u: number) => [number, number]): number {
  let L = 0, [px, pz] = f(0)
  for (let i = 1; i <= 8000; i++) { const [x, z] = f(i / 8000); L += hyp(x - px, z - pz); px = x; pz = z }
  return L
}

/**
 * Course 4: THE CIRCUIT — a huge loop, one lap, no spires: the line never stops turning. A wide
 * ellipse (~30 × 37 km) with three layers of bends on it (13, 23 and 35 per lap), so there is always
 * a sweeper coming, now and then two stacking into something you have to lift for.
 */
const circuitPath = (u: number): [number, number] => {
  const a = 2 * Math.PI * u
  // (Bend layers picked by a sweep: ~2/3 of the lap under 6 km radius, half under 4 km, the tightest
  // ~900 m; three-quarters of the lap can be taken flat out.)
  const r = 15500 + 364 * Math.sin(13 * a + 0.4) + 182 * Math.sin(23 * a + 2.0) + 84 * Math.sin(35 * a + 1.1)
  return [r * Math.sin(a) * 1.18, r * Math.cos(a) - 15500]
}
export const CIRCUIT: CourseDef = {
  id: 'circuit',
  name: 'THE CIRCUIT',
  blurb: 'A HUGE LOOP · NO SPIRES · ALWAYS TURNING',
  km: Math.round(loopLength(circuitPath) / 100) / 10,
  loop: circuitPath,
  gateEvery: 5000,
  jumps: [],
  whoops: [],
  padEvery: 9000,
  spireGap: () => null,
  rockGateP: 0,
  seed: 11,
  sections: [],
}

/**
 * Course 5: THE OVAL — two long straights (with slow S-bends you hold flat), joined by two tight
 * 180° ends (radius 1.3 km: lift above ~Mach 5.5). Drafting on the straights, braking into the ends.
 */
const ovalPath = (() => {
  const S = 32000, R = 1300, L = 2 * S + 2 * Math.PI * R
  const sOff = (t: number) => 650 * Math.sin(2 * Math.PI * 3 * t) * Math.sin(Math.PI * t) ** 2
  return (u: number): [number, number] => {
    let s = (((u % 1) + 1) % 1) * L
    if (s < S) { const t = s / S; return [-S / 2 + s, -R - sOff(t)] }
    s -= S
    if (s < Math.PI * R) { const a = -Math.PI / 2 + s / R; return [S / 2 + R * Math.cos(a), R * Math.sin(a)] }
    s -= Math.PI * R
    if (s < S) { const t = s / S; return [S / 2 - s, R + sOff(t)] }
    s -= S
    const a = Math.PI / 2 + s / R
    return [-S / 2 + R * Math.cos(a), R * Math.sin(a)]
  }
})()
export const OVAL: CourseDef = {
  id: 'oval',
  medalPace: 0.9,
  // (Two laps, 2026-11-24: one lap was over in half a minute.)
  laps: 2,
  name: 'THE OVAL',
  blurb: 'TWO STRAIGHTS · TWO TIGHT ENDS · DRAFT AND BRAKE',
  km: Math.round(loopLength(ovalPath) / 100) / 10,
  loop: ovalPath,
  gateEvery: 6000,
  jumps: [],
  whoops: [],
  padEvery: 10000,
  spireGap: () => null,
  rockGateP: 0,
  seed: 21,
  sections: [],
}

/**
 * Course 6: CANYON RUN — a pinched kidney loop with the mesas let in close (380 m from the line):
 * the rock walls stand right beside you through the bends. Two sets of jumps on the straighter side.
 */
const canyonPath = (u: number): [number, number] => {
  const a = 2 * Math.PI * u
  const r = 10500 + 2600 * Math.cos(2 * a + 0.3) + 700 * Math.sin(5 * a + 1.0) + 260 * Math.sin(11 * a + 2.0)
  return [r * Math.sin(a), r * Math.cos(a) - 10500]
}
export const CANYON: CourseDef = {
  id: 'canyon',
  medalPace: 0.93,
  name: 'CANYON RUN',
  blurb: 'A KIDNEY LOOP · DOWN A GREAT CANYON · DAWN',
  km: Math.round(loopLength(canyonPath) / 100) / 10,
  loop: canyonPath,
  gateEvery: 5000,
  jumps: [0.3, 0.33, 0.7, 0.73],
  whoops: [],
  padEvery: 8000,
  spireGap: () => null,
  rockGateP: 0,
  seed: 31,
  sections: [],
  // (A canyon now, 2026-11-24: the player asked for a very wide one with proper, unbroken walls. The
  // world's mesas stay out beyond the rim.)
  clearance: 4900,
  gorge: 'desert',
}

/** BLUE HOLLOW — POLAR SHELF's gorge: a glacier cave, roofed the whole way round, lamplit (src/canyon.ts). */
const icecavePath = (u: number): [number, number] => {
  const a = 2 * Math.PI * u
  // (Longer: ~90 km round — 2026-11-24, the player: 'a little longer'.)
  const r = 14000 + 2600 * Math.cos(2 * a + 0.8) + 1000 * Math.sin(3 * a + 0.2) + 300 * Math.sin(7 * a + 1.0)
  return [Math.sin(a) * r, -Math.cos(a) * r + 14000]
}
export const ICECAVE: CourseDef = {
  id: 'icecave',
  gateHalf: 340,
  name: 'BLUE HOLLOW',
  blurb: 'INSIDE A GLACIER · ROOFED · LAMPLIT',
  km: Math.round(loopLength(icecavePath) / 100) / 10,
  loop: icecavePath,
  gateEvery: 5000,
  jumps: [],
  whoops: [],
  padEvery: 8000,
  spireGap: () => null,
  rockGateP: 0,
  seed: 83,
  sections: [],
  clearance: 2800,
  gorge: 'ice',
}

/** MAGMA GORGE — CINDER's gorge: sheer basalt, lava along both walls' feet and in seams up them. */
const magmaPath = (u: number): [number, number] => {
  const a = 2 * Math.PI * u
  const r = 10800 + 2100 * Math.sin(2 * a + 2.1) + 700 * Math.sin(3 * a + 0.6) + 240 * Math.sin(6 * a + 1.9)
  return [Math.sin(a) * r, -Math.cos(a) * r + 10800]
}
export const MAGMA: CourseDef = {
  id: 'magma',
  gateHalf: 340,
  ribbons: true,
  name: 'MAGMA GORGE',
  blurb: 'A BASALT CANYON · LAVA AT ITS FEET',
  km: Math.round(loopLength(magmaPath) / 100) / 10,
  loop: magmaPath,
  gateEvery: 5000,
  jumps: [0.4, 0.43],
  rampH: 0.8,
  whoops: [],
  padEvery: 8000,
  spireGap: () => null,
  rockGateP: 0,
  seed: 91,
  sections: [],
  clearance: 3800,
  gorge: 'lava',
}

/** WHITEWATER — VERDANT's gorge: a river between granite banks under forest; the race is on the water. */
const whitewaterPath = (u: number): [number, number] => {
  const a = 2 * Math.PI * u
  const r = 10500 + 1600 * Math.sin(2 * a + 0.3) + 900 * Math.sin(3 * a + 2.6) + 250 * Math.sin(6 * a + 1.2)
  return [Math.sin(a) * r, -Math.cos(a) * r + 10500]
}
export const WHITEWATER: CourseDef = {
  id: 'whitewater',
  gateHalf: 340,
  name: 'WHITEWATER',
  blurb: 'DOWN A RIVER GORGE · ON THE WATER',
  km: Math.round(loopLength(whitewaterPath) / 100) / 10,
  loop: whitewaterPath,
  gateEvery: 5000,
  jumps: [],
  whoops: [],
  padEvery: 8000,
  spireGap: () => null,
  rockGateP: 0,
  seed: 97,
  sections: [],
  clearance: 3200,
  gorge: 'forest',
}

/**
 * Course 7: FROSTLINE — the second world: an arctic plateau at polar twilight (docs/MAP-FROSTLINE.md).
 * A wide, flowing loop across the frozen lakes: long sweepers (nothing under ~2 km radius), no
 * spires, one pair of snow-drift jumps. Fast and forgiving; the place is the point.
 */
const frostPath = (u: number): [number, number] => {
  const a = 2 * Math.PI * u
  const r = 13000 + 1300 * Math.sin(3 * a + 0.5) + 520 * Math.sin(6 * a + 1.3) + 160 * Math.sin(13 * a + 2.1)
  return [r * Math.sin(a) * 1.1, r * Math.cos(a) - 13000]
}
export const FROSTLINE: CourseDef = {
  id: 'frostline',
  // (Wider than the desert's 260: these worlds crowd the line with landforms.)
  gateHalf: 340,
  ribbons: true,
  name: 'FROSTLINE',
  blurb: 'A NEW WORLD · FROZEN LAKES · AURORA · FLOWING LOOP',
  km: Math.round(loopLength(frostPath) / 100) / 10,
  loop: frostPath,
  gateEvery: 5500,
  // Two laps: the world is on screen for more than 40 s. (Jumps are fractions of the whole race.)
  laps: 2,
  // (Listed once: the mounds are physical — lap two drives over the same ones.)
  jumps: [0.21, 0.225],
  whoops: [],
  padEvery: 9000,
  spireGap: () => null,
  rockGateP: 0,
  seed: 41,
  sections: [],
}

/**
 * Course 8: ICEFALL — the polar world's technical loop: a lobed course that threads close between
 * the glaciers and spike fields (clearance like CANYON), tighter bends than FROSTLINE.
 */
const icefallPath = (u: number): [number, number] => {
  const a = 2 * Math.PI * u
  const r = 9000 + 2100 * Math.sin(2 * a + 0.3) + 850 * Math.sin(5 * a + 1.1) + 240 * Math.sin(9 * a + 2.6)
  return [r * Math.sin(a), r * Math.cos(a) * 0.92 - 9000]
}
export const ICEFALL: CourseDef = {
  id: 'icefall',
  medalPace: 0.95,
  // (Wider than the desert's 260: these worlds crowd the line with landforms.)
  gateHalf: 340,
  ribbons: true,
  name: 'ICEFALL',
  blurb: 'THREAD THE GLACIERS · SPIKE FIELDS · TIGHT',
  km: Math.round(loopLength(icefallPath) / 100) / 10,
  loop: icefallPath,
  gateEvery: 4500,
  laps: 2,
  // (Tighter bends were tried — ~550-850 m: a good driver tumbled off them at Mach 7, past 'not
  //  too hard'. The challenge here is a faster pack instead.)
  // On its straightest stretch (half a lap in), and lower: the loop bends everywhere, and a long
  // flight landed off the course.
  jumps: [0.243, 0.255],
  rampH: 0.6,
  whoops: [],
  padEvery: 8000,
  spireGap: () => null,
  rockGateP: 0,
  seed: 53,
  sections: [],
  clearance: 380,
}

/**
 * Course 9: CALDERA — the third world, CINDER (volcanic badlands at dusk). A great loop round a
 * collapsed volcano: broad sweepers past basalt massifs and cinder cones, lava rivers to cross, and
 * one hard hook (~1.5 km radius) laid out with three gates.
 */
const calderaPath = (u: number): [number, number] => {
  const a = 2 * Math.PI * u
  const r = 11000 + 2400 * Math.sin(2 * a + 1) + 1300 * Math.sin(3 * a + 2.2) + 380 * Math.sin(7 * a + 0.4)
  return [r * Math.sin(a) * 1.05, r * Math.cos(a) - 11000]
}
export const CALDERA: CourseDef = {
  id: 'caldera',
  // (Wider than the desert's 260: these worlds crowd the line with landforms.)
  gateHalf: 340,
  ribbons: true,
  name: 'CALDERA',
  blurb: 'A NEW WORLD · LAVA RIVERS · BASALT · ONE HARD HOOK',
  km: Math.round(loopLength(calderaPath) / 100) / 10,
  loop: calderaPath,
  gateEvery: 5500,
  laps: 2,
  jumps: [0.12, 0.132],
  rampH: 0.8,
  whoops: [],
  padEvery: 8500,
  spireGap: () => null,
  rockGateP: 0,
  seed: 67,
  sections: [],
}

/**
 * Course 10: FAULTLINE — CINDER's sprint: 110 km down a rift, point to point. Long sweepers, a lava
 * crossing run, two linked bends, no spires on the line.
 */
export const FAULTLINE: CourseDef = {
  id: 'faultline',
  // (Wider than the desert's 260: these worlds crowd the line with landforms.)
  gateHalf: 340,
  ribbons: true,
  name: 'FAULTLINE',
  blurb: 'SPRINT · DOWN THE RIFT · EMBERS · NO PILLARS',
  km: 110,
  xAt: (z) => {
    const bump = (z0: number, L: number, h: number) => (z > z0 && z < z0 + L ? h * (1 - Math.cos((2 * Math.PI * (z - z0)) / L)) : 0)
    // Sweepers (radius ~3.5 km), a linked pair at 62-78 km, a slow wander between.
    const sweep = bump(12000, 9000, 520) + bump(30000, 10000, -600) + bump(62000, 8000, 450) + bump(70000, 8000, -450) + bump(92000, 9000, 500)
    const wander = 1200 * Math.sin((2 * Math.PI * z) / 41000 + 0.3) - 1200 * Math.sin(0.3)
    return ramp8(z) * (wander + sweep)
  },
  gateEvery: 5000,
  jumps: [0.45, 0.465],
  rampH: 0.9,
  whoops: [],
  padEvery: 7000,
  spireGap: () => null,
  rockGateP: 0,
  seed: 71,
  sections: [[12, 'THE SWEEPERS'], [45, 'THE CROSSING'], [62, 'LINKED BENDS'], [80, 'LAST RUN']],
}

/**
 * Course 11: GREENWAY — the fourth world, VERDANT (docs/MAP-VERDANT.md): a rolling loop through
 * meadows, past granite domes and through forest belts. Gentle (nothing under ~1.9 km), two laps.
 */
const greenPath = (u: number): [number, number] => {
  const a = 2 * Math.PI * u
  const r = 10500 + 1800 * Math.sin(2 * a + 0.6) + 1000 * Math.sin(4 * a + 1.9) + 380 * Math.sin(7 * a + 2.8)
  return [r * Math.sin(a) * 1.1, r * Math.cos(a) - 10500]
}
export const GREENWAY: CourseDef = {
  id: 'greenway',
  clearance: 520,
  // (Wider than the desert's 260: these worlds crowd the line with landforms.)
  gateHalf: 340,
  ribbons: true,
  name: 'GREENWAY',
  blurb: 'A NEW WORLD · MEADOWS · GRANITE DOMES · FOREST BELTS',
  km: Math.round(loopLength(greenPath) / 100) / 10,
  loop: greenPath,
  gateEvery: 5500,
  laps: 2,
  jumps: [0.1, 0.112],
  rampH: 0.8,
  whoops: [],
  padEvery: 8500,
  spireGap: () => null,
  rockGateP: 0,
  seed: 83,
  sections: [],
}

/** Course 12: RIVERRUN — VERDANT's sprint: 95 km down a long green valley, sweepers and a slalom. */
export const RIVERRUN: CourseDef = {
  id: 'riverrun',
  clearance: 520,
  gateHalf: 340,
  ribbons: true,
  name: 'RIVERRUN',
  blurb: 'SPRINT · DOWN THE VALLEY · RIVER CROSSINGS · A SLALOM',
  km: 95,
  xAt: (z) => {
    const bump = (z0: number, L: number, h: number) => (z > z0 && z < z0 + L ? h * (1 - Math.cos((2 * Math.PI * (z - z0)) / L)) : 0)
    // Sweepers (radius ~4 km), a slalom of four linked bends at 52-76 km, a slow wander between.
    const sweep = bump(10000, 10000, 600) + bump(26000, 11000, -650) + bump(84000, 9000, 450)
    const slalom = bump(52000, 6000, 380) + bump(58000, 6000, -380) + bump(64000, 6000, 380) + bump(70000, 6000, -380)
    const wander = 1100 * Math.sin((2 * Math.PI * z) / 37000 + 0.9) - 1100 * Math.sin(0.9)
    return ramp8(z) * (wander + sweep + slalom)
  },
  gateEvery: 5000,
  jumps: [0.4, 0.415],
  rampH: 0.85,
  whoops: [],
  padEvery: 7000,
  spireGap: () => null,
  rockGateP: 0,
  seed: 89,
  sections: [[10, 'THE SWEEPERS'], [40, 'THE CROSSINGS'], [52, 'THE SLALOM'], [78, 'LAST RUN']],
}

/** POLAR SHELF's sprint: WHITEOUT — 100 km straight across the shelf, long sweepers between glaciers. */
export const WHITEOUT: CourseDef = {
  id: 'whiteout',
  gateHalf: 340,
  ribbons: true,
  name: 'WHITEOUT',
  blurb: 'SPRINT · ACROSS THE SHELF · GLACIER GATES · LAKES',
  km: 100,
  xAt: (z) => {
    const bump = (z0: number, L: number, h: number) => (z > z0 && z < z0 + L ? h * (1 - Math.cos((2 * Math.PI * (z - z0)) / L)) : 0)
    const sweep = bump(14000, 11000, 650) + bump(36000, 10000, -600) + bump(58000, 9000, 500) + bump(78000, 11000, -650)
    const wander = 1000 * Math.sin((2 * Math.PI * z) / 43000 + 0.5) - 1000 * Math.sin(0.5)
    return ramp8(z) * (wander + sweep)
  },
  gateEvery: 5000,
  jumps: [0.52, 0.535],
  rampH: 0.8,
  whoops: [],
  padEvery: 7000,
  spireGap: () => null,
  rockGateP: 0,
  seed: 97,
  sections: [[14, 'THE SWEEPERS'], [46, 'THE LAKES'], [78, 'LAST RUN']],
}

/** CINDER's third: OBSIDIAN — a 70 km loop across the black glass fields, broad and fast, two laps. */
const obsidianPath = (u: number): [number, number] => {
  const a = 2 * Math.PI * u
  const r = 9500 + 1600 * Math.sin(2 * a + 0.2) + 1500 * Math.sin(3 * a + 1.4) + 350 * Math.sin(5 * a + 2.2)
  return [r * Math.sin(a) * 1.15, r * Math.cos(a) - 9500]
}
export const OBSIDIAN: CourseDef = {
  id: 'obsidian',
  gateHalf: 340,
  ribbons: true,
  name: 'OBSIDIAN',
  blurb: 'BLACK GLASS FIELDS · BROAD AND FAST · LAVA CROSSINGS',
  km: Math.round(loopLength(obsidianPath) / 100) / 10,
  loop: obsidianPath,
  gateEvery: 5500,
  laps: 2,
  jumps: [0.2, 0.212],
  rampH: 0.8,
  whoops: [],
  padEvery: 8500,
  spireGap: () => null,
  rockGateP: 0,
  seed: 101,
  sections: [],
}

/** VERDANT's third: TIMBERLINE — 61 km through the old forest, trees close on both sides, two laps. */
const timberPath = (u: number): [number, number] => {
  const a = 2 * Math.PI * u
  const r = 9000 + 2200 * Math.sin(2 * a + 2.4) + 900 * Math.sin(3 * a + 0.7) + 700 * Math.sin(5 * a + 1.1)
  return [r * Math.sin(a) * 0.95, r * Math.cos(a) - 9000]
}
export const TIMBERLINE: CourseDef = {
  id: 'timberline',
  gateHalf: 340,
  ribbons: true,
  clearance: 480,
  name: 'TIMBERLINE',
  blurb: 'THE OLD FOREST · TREES CLOSE IN · FLOWING',
  km: Math.round(loopLength(timberPath) / 100) / 10,
  loop: timberPath,
  gateEvery: 5000,
  laps: 2,
  jumps: [0.15, 0.162],
  rampH: 0.75,
  whoops: [],
  padEvery: 8000,
  spireGap: () => null,
  rockGateP: 0,
  seed: 103,
  sections: [],
}

/** MONSOON (the fifth world): MISTRIVER — an 88 km sprint down a rainforest valley, in and out of
 *  the mist, the river crossed again and again, a run of linked bends under the karst towers. */
export const MISTRIVER: CourseDef = {
  id: 'mistriver',
  // (Close: the rainforest crowds the line, the gate ribbons show the way.)
  clearance: 360,
  gateHalf: 340,
  ribbons: true,
  name: 'MISTRIVER',
  blurb: 'SPRINT · DOWN THE RAINFOREST · RIVER CROSSINGS · KARST TOWERS',
  km: 88,
  xAt: (z) => {
    const bump = (z0: number, L: number, h: number) => (z > z0 && z < z0 + L ? h * (1 - Math.cos((2 * Math.PI * (z - z0)) / L)) : 0)
    const sweep = bump(9000, 9000, -550) + bump(22000, 10000, 600) + bump(70000, 9000, -500)
    const linked = bump(42000, 5500, 360) + bump(47500, 5500, -360) + bump(53000, 5500, 360)
    const wander = 1200 * Math.sin((2 * Math.PI * z) / 31000 + 1.7) - 1200 * Math.sin(1.7)
    return ramp8(z) * (wander + sweep + linked)
  },
  gateEvery: 5000,
  jumps: [0.33, 0.345],
  rampH: 0.8,
  whoops: [],
  padEvery: 7000,
  spireGap: () => null,
  rockGateP: 0,
  seed: 107,
  sections: [[9, 'INTO THE MIST'], [36, 'THE CROSSINGS'], [42, 'UNDER THE TOWERS'], [66, 'LAST RUN']],
}

/** MONSOON's loop: UNDERSTORY — 58 km under the canopy, the trees close on both sides, two laps. */
const understoryPath = (u: number): [number, number] => {
  const a = 2 * Math.PI * u
  const r = 8600 + 1900 * Math.sin(2 * a + 1.1) + 1100 * Math.sin(3 * a + 2.6) + 500 * Math.sin(6 * a + 0.4)
  return [r * Math.sin(a) * 1.05, r * Math.cos(a) - 8600]
}
export const UNDERSTORY: CourseDef = {
  id: 'understory',
  clearance: 330,
  gateHalf: 340,
  ribbons: true,
  name: 'UNDERSTORY',
  blurb: 'UNDER THE CANOPY · TREES CLOSE IN · MIST · FLOWING',
  km: Math.round(loopLength(understoryPath) / 100) / 10,
  loop: understoryPath,
  gateEvery: 5000,
  laps: 2,
  jumps: [0.4, 0.412],
  rampH: 0.75,
  whoops: [],
  padEvery: 8000,
  spireGap: () => null,
  rockGateP: 0,
  seed: 109,
  sections: [],
}

/** MONSOON by night: THUNDERHEAD (docs/THUNDERHEAD.md) — two laps of a storm-lashed loop. Near-dark between the
 *  lightning: headlights, the glowing ribbons and gates, the rivals' engines. Each flash lights the whole forest for a
 *  breath; strikes fell burning giants across the line, and they're still down, still burning, on lap two. */
const thunderPath = (u: number): [number, number] => {
  const a = 2 * Math.PI * u
  // A long open sweep across the marsh, then a knotted run through the towers on the far side.
  const r = 6400 + 1300 * Math.sin(2 * a + 0.4) + 900 * Math.sin(3 * a + 1.9) + 380 * Math.sin(5 * a + 2.2)
  return [r * Math.sin(a) * 1.18, r * Math.cos(a) - 6400]
}
export const THUNDERHEAD: CourseDef = {
  id: 'thunderhead',
  clearance: 360,
  gateHalf: 340,
  ribbons: true,
  name: 'THUNDERHEAD',
  storm: true,
  runoff: 20000,
  blurb: 'NIGHT · TWO LAPS · LIGHTNING FELLS THE GIANTS · THEY BURN WHERE THEY FALL',
  km: Math.round(loopLength(thunderPath) / 100) / 10,
  loop: thunderPath,
  gateEvery: 4500,
  laps: 2,
  jumps: [0.3, 0.31],
  rampH: 0.75,
  whoops: [],
  padEvery: 8000,
  spireGap: () => null,
  rockGateP: 0,
  seed: 131,
  sections: [],
}

/** MONSOON's fourth: FLASH FLOOD (docs/FLASHFLOOD.md) — 92 km down a river valley as the rains break. The water rises
 *  through the race: the channel full at the start, the low side of the floor under by half way, everything but the
 *  high bank's top by the end — water drags, so the dry line is the fast one, and it changes sides every ~8 km. */
export const FLASH_FLOOD: CourseDef = {
  id: 'flashflood',
  name: 'FLASH FLOOD',
  flood: true,
  runoff: 20000,
  // (The forest back to 560 m: a craft crossing from one bank's dry line to the other's swings wide.)
  clearance: 560,
  gateHalf: 340,
  ribbons: true,
  blurb: 'SPRINT · THE RAINS BREAK · THE RIVER RISES · FIND THE DRY LINE',
  km: 92,
  xAt: floodValleyX,
  gateEvery: 4600,
  jumps: [],
  whoops: [],
  padEvery: 7000,
  spireGap: () => null,
  rockGateP: 0,
  seed: 151,
  sections: [[3, 'THE RAINS BREAK'], [30, 'THE RIVER RISES'], [62, 'THE FLOOD']],
}

/** MONSOON's fifth: LOST CITY (docs/LOSTCITY.md) — 84 km into a city the forest swallowed: its outskirts, its causeway
 *  over the swamp, its terraced plazas, past its great pyramid, out through its root-strangled gates. The line runs
 *  straight from 10 to 58 km (terrain.ts LC lays the city on it). */
const lcBump = (z: number, z0: number, L: number, h: number) => (z > z0 && z < z0 + L ? h * (1 - Math.cos((2 * Math.PI * (z - z0)) / L)) : 0)
export const LOST_CITY: CourseDef = {
  id: 'lostcity',
  name: 'LOST CITY',
  blurb: 'SPRINT · INTO THE RUINS · THE CAUSEWAY · THE GREAT PYRAMID · THE ROOT GATES',
  clearance: 520,
  gateHalf: 340,
  ribbons: true,
  runoff: 20000,
  km: 84,
  // (The root gates on a straight, each set off to one side: lostcity.ts LC_GATES. Bends there failed at the field's
  //  pace — Mach 11 by then, off the causeway and plazas: at R 8 km it swung 400 m, into the trees and the pillars.)
  xAt: (z) => lcBump(z, 1500, 8000, 420) + lcBump(z, 73000, 11000, -260),
  gateEvery: 4800,
  // (Stone stairs between the plazas — the game's own jumps, painted as steps.)
  // (The second at 36.2 km, off the line at x +110: at 36.1 it stood in plaza 3's ramp, its kick cut from 21 m to ~15 —
  //  the code critic.)
  // (A hop into the next plaza, the same for all: 18 m crests launched some and caught others, and those launched flew
  //  7–11 km, over plazas 2 and 3 entirely — the code critic, round 2. A level crest across the corridor, sure launches.)
  jumps: [0.385, 0.425],
  rampH: 0.18,
  jumpRow: 7,
  sureLaunch: true,
  whoops: [],
  padEvery: 7500,
  spireGap: () => null,
  rockGateP: 0,
  seed: 173,
  lanes: [[13600, 28400, 55]],
  sections: [[3, 'THE OUTSKIRTS'], [14, 'THE CAUSEWAY'], [29, 'THE PLAZAS'], [45, 'THE GREAT PYRAMID'], [57, 'THE ROOT GATES'], [71, 'THE WAY OUT']],
  // (Where the city frames them: one between the pyramids — at 47.4 km its posts stood in front of them the whole approach
  //  — and one in each root gate's opening — they fell 1.7–2.2 km past each, stone, cyan, stone, cyan: the art critic,
  //  round 2. The rest where every 4.8 km put them.)
  gatesAt: [4659, 9307, 14067, 18827, 23587, 28347, 33107, 37867, 42627, 49200, 54600, 60000, 64500, 69000, 75930, 80667],
  gateOff: [[49200, 0, 200], [60000, 0, 205], [64500, 140, 205], [69000, -140, 205]],
}

/** EJECTA (docs/EJECTA.md): CINDER's eruption — two laps round a cone that erupts during the race; bombs thrown ahead of
 *  the field land where glowing rings mark, leaving craters, fire and debris that stay. (terrain.ts EJ: the cone.) */
const ejectaPath = (u: number): [number, number] => {
  const a = 2 * Math.PI * u
  // (An oval ~12 × 16 km, its long axis at the cone past its far end: half of each lap heads at it. Its ends ≥ ~4.4 km
  //  round.)
  const r = 7000 + 700 * Math.sin(2 * a + 0.7) + 400 * Math.sin(3 * a + 2.0) + 120 * Math.sin(5 * a + 1.1)
  return [r * Math.sin(a) * 0.85, r * Math.cos(a) * 1.15 - 8050]
}
export const EJECTA_DEF: CourseDef = {
  id: 'ejecta',
  gateHalf: 340,
  ribbons: true,
  name: 'EJECTA',
  blurb: 'TWO LAPS · THE VOLCANO ERUPTS · BOMBS RAIN AHEAD OF YOU · THE CRATERS STAY',
  km: Math.round(loopLength(ejectaPath) / 100) / 10,
  loop: ejectaPath,
  gateEvery: 5500,
  laps: 2,
  jumps: [],
  whoops: [],
  padEvery: 8500,
  spireGap: () => null,
  rockGateP: 0,
  seed: 233,
  runoff: 20000,
  sections: [],
}

/** DAWN BALLOONS (docs/BALLOONS.md): VERDANT's valley at sunrise, full of hot-air balloons lifting out of the mist — low
 *  across the meadows through the launch field, up the valley's head to the ridge as the sun clears it (terrain.ts BV,
 *  src/balloons.ts). */
export const DAWN_BALLOONS: CourseDef = {
  id: 'balloons',
  name: 'DAWN BALLOONS',
  blurb: 'SPRINT · THROUGH THE LAUNCH FIELD · UNDER THE RISING BALLOONS · UP TO THE RIDGE AT SUNRISE',
  clearance: 520,
  ribbons: true,
  runoff: 20000,
  km: 63,
  xAt: bvLineX,
  gateEvery: 5000,
  jumps: [],
  whoops: [],
  padEvery: 8000,
  spireGap: () => null,
  rockGateP: 0,
  seed: 277,
  sections: [[1, 'THE VALLEY FLOOR'], [12, 'THE LAUNCH FIELD'], [30, 'THE DRIFT'], [45, 'THE CLIMB'], [59, 'THE RIDGE']],
  // (The fastest stretch's two bend gates wider: every IMPOSSIBLE rival, your HARD autopilot and an ELITE rival missed the
  //  13° bend's at 49.2 km wide — the code critic, round 2.)
  wideGates: [[49159, 380], [34410, 360]],
}

/** GIANTS (docs/GIANTS.md): VERDANT's grove of giant trees — out of the meadows into its nave, over fallen giants, through
 *  a hollow one, among the oldest and biggest, out into a clearing to the finish (terrain.ts GI, src/giants.ts). */
export const GIANTS_DEF: CourseDef = {
  id: 'giants',
  name: 'GIANTS',
  blurb: 'SPRINT · INTO THE GROVE · OVER THE FALLEN · THROUGH THE HOLLOW GIANT · AMONG THE OLDEST TREES',
  clearance: 430,
  ribbons: true,
  runoff: 20000,
  km: 70,
  xAt: giLineX,
  gateEvery: 5000,
  // (The fallen giants are its ramps — ridges in the ground, terrain.ts giLogs — not the course's mounds.)
  jumps: [],
  whoops: [],
  padEvery: 8000,
  // (No towers: the colonnade close either side is the threading — src/giants.ts.)
  spireGap: () => null,
  rockGateP: 0,
  // (Nothing trackside nearer than 460 m the whole way — main.ts inRuin: the meadow's trees past the finish wrecked the
  //  field. In the grove the rivals' lanes inside the nave — the colonnade is solid ~430 m out: at 300 the field, swinging to
  //  ±300 off the fallen giants, hit it — and inside the hollow giant and its mouth, within its walls.)
  lanes: [[GI.span[0] - 1500, GI.span[1], 110], [GI.hollow[0] - 9000, GI.hollow[1] + 100, 50]],
  seed: 263,
  // (Where the set pieces are: THE FALLEN came at 21 km, after the first fallen giant was flown — round 2.)
  sections: [[1, 'THE MEADOW'], [9, 'THE EDGE'], [11, 'THE NAVE'], [14.2, 'THE FALLEN'], [30, 'THE DEEP GROVE'], [41.2, 'THE HOLLOW'], [43, 'AMONG THE OLDEST'], [53.3, 'THE LAST GIANT'], [61, 'THE CLEARING']],
}

/** SULPHUR SPRINGS (docs/SULPHUR.md): CINDER's hydrothermal basin — over its rim, down a stair of sulphur terraces, across
 *  the floor's acid lakes and through its fumaroles, up the far wall and off the far rim (terrain.ts SU). */
export const SULPHUR_SPRINGS: CourseDef = {
  id: 'sulphur',
  name: 'SULPHUR SPRINGS',
  blurb: 'SPRINT · OVER THE RIM · DOWN THE SULPHUR TERRACES · ACROSS THE ACID LAKES · OUT OVER THE FAR RIM',
  clearance: 480,
  // (Gates ±400: coming off the lake at Mach 10 across the open floor the field ran 300–360 m wide of the line — gates at
  //  ±260 there were missed by half of it and decided the race — the code critic.)
  gateHalf: 400,
  ribbons: true,
  runoff: 20000,
  // (The finish on the far rim's crest, terrain.ts SU: t = 1 at z 64 km.)
  km: 63.4,
  xAt: suLineX,
  gateEvery: 5000,
  // No jumps. (Off the near rim into the basin's descent the field flew 6.5 s and 15 km, over the whole stair — the
  // ground falls away faster than a craft does; off the far rim the finish came 0.8 s into a 5 s flight, and a lip on
  // a falling slope launched one craft in six. Cresting the near rim the basin opens; you ride the steps down.)
  jumps: [],
  whoops: [],
  padEvery: 8000,
  // The fumaroles' chimneys (src/fumarole.ts): the course's towers, round the line through the field (46–53.6 km), one
  // at a time to weave. (Every 260–600 m, a third of them paired, the field wrecked five of ten: under 0.2 s apart at
  // Mach 9 the rivals could not swing back in time; squeezed into the slots they bumped each other into spins.)
  spireGap: (zk) => (zk >= 46 && zk < 53.6 ? [700, 1300] : null),
  rockGateP: 0,
  seed: 241,
  sections: [[1, 'THE ASH FLATS'], [13.5, 'THE RIM'], [16.2, 'THE TERRACES'], [27.5, 'THE ACID LAKES'], [45.5, 'THE FUMAROLES'], [53.5, 'THE CLIMB OUT']],
}

/** CLOUD FOREST (docs/CLOUDFOREST.md): MONSOON at sunrise — from the river floor up a ridge into the cloud, out of its
 *  top over the cloud sea to a summit (terrain.ts CF: the ridge, its peaks, the cloud's slab). */
export const CLOUD_FOREST: CourseDef = {
  id: 'cloudforest',
  name: 'CLOUD FOREST',
  blurb: 'SPRINT · UP THE RIDGE · INTO THE CLOUD · OUT OVER THE CLOUD SEA AT SUNRISE',
  clearance: 520,
  ribbons: true,
  runoff: 20000,
  km: 80,
  xAt: cfLineX,
  gateEvery: 5000,
  // THE BREAK's lip (terrain.ts CF: the bench's end, the col past it) and the summit ridge's bench.
  // (0.735 and 0.86 until round 1: both on 6% faces, hops of under half a second.)
  jumps: [0.7081, 0.8471],
  // (Both on the line: the notch past the second is a gap to clear, not a choice of line.)
  jumpLat: [0, 0],
  // (Sharper than the usual mound: at Mach 10–11 the craft is on a crest's launching face for under a step, and on
  //  the second, on a level bench, most of the field rode over it.)
  rampH: 1.35, rampR: 0.86, jumpDrop: [22, 70, 75],
  // (Each jump a level crest across the corridor, and no catch at the launch: 7 of 20 launched at NORMAL, none 120 m or
  //  more off the line, and the solved lines skipped them — the code critic, round 2. Now every racer, Mach 6–10, at any
  //  lane in ±200 m. Gate 12, in the first jump's flight where the line turns, wider: at IMPOSSIBLE 6 of 9 missed it.)
  // (Gate 15, in jump 2's flight, wider too: at IMPOSSIBLE 3–5 of 9 missed it, your autopilot too — the code critic, round 3.)
  jumpRow: 7, sureLaunch: true, wideGates: [[60430, 420], [75675, 420]],
  whoops: [],
  padEvery: 8000,
  spireGap: () => null,
  rockGateP: 0,
  seed: 191,
  sections: [[2, 'THE RIVER FLOOR'], [13, 'THE SPUR'], [37, 'INTO THE CLOUD'], [46, 'THE MOSS FOREST'], [58, 'THE BREAK'], [63.5, 'THE SUMMIT RIDGE']],
}

/** ORBIT: no course — the star system (src/system.ts). A short straight line exists only because a
 *  world is built from a course; it is never shown. */
export const ORBIT: CourseDef = {
  id: 'orbit',
  name: 'THE SYSTEM',
  blurb: 'A STAR AND ITS SIX WORLDS · FLY DOWN TO ANY OF THEM',
  km: 20,
  xAt: () => 0,
  gateEvery: 5000,
  jumps: [],
  whoops: [],
  padEvery: 9000,
  spireGap: () => null,
  rockGateP: 0,
  seed: 113,
  sections: [],
}

/** RE-ENTRY (docs/REENTRY.md): ORBIT's second race, over RED MESA — from 160 km up through a derelict station's wreckage,
 *  down through the burn and the air in one long dive, out low over the mesas onto the runway. High, the line's height
 *  is absolute; low, it is over the ground. */
// (278: the finish — 2% past it, along the line — at the runway's threshold, ~282.8 km.)
const RE_KM = 278
/** A ramp with parabolic ends (C1): linear in the middle, its slope there 1/(1−a) of the mean. */
const trap = (t: number, a: number) => { t = Math.min(1, Math.max(0, t)); const v = 1 / (1 - a); return t < a ? (v * t * t) / (2 * a) : t > 1 - a ? 1 - (v * (1 - t) * (1 - t)) / (2 * a) : v * (t - a / 2) }
export const RE_ALT = (u: number, x?: number, z?: number): number => {
  // (By z where it's known: u stops at 1 at the finish, and the runoff's climb past the runway never came.)
  const zz = z !== undefined ? z : u * RE_KM * 1000
  // High: 160 km, the orbit; down to 100 km by ~112 km (deorbit), the burn shallow — 100 to 60 km over ~85 km, time to shed
  // the speed the heat asks (one straight dive through it and the whole field overheated for 7 s) — then the dive, to ~1 km
  // by 250 km. (Overlapping ramps: no level stretch between them.)
  const hi = 160000 - 5000 * Math.min(1, zz / 70000) - 55000 * trap((zz - 70000) / 45000, 0.3) - 40000 * trap((zz - 105000) / 90000, 0.25) - 59000 * trap((zz - 185000) / 65000, 0.25)
  // Low: over the ground — out of the dive at 1 km, down to ~120 m over the mesas by 262 km, to ~45 m over the runway.
  // (Down to ~25 m onto the runway — at 70–80 m the field crossed it and flew on: no landing; the finishers roll out on it,
  //  race.ts rollOut. Past its end up and away over the mesas, for anyone still flying. Down by 281 km: the last kilometre
  //  of the final low and level over the approach lights.)
  // (The final a 2.5° glide onto the runway's threshold (282 km), 25 m over it: eased up from the mesas' 120 m after ring 16 to
  //  ~330 m at 275 km. Level at ~120 m to ~30 m, at a 1–2° glance the runway didn't exist until ~1.3 km out and the asphalt
  //  first showed at ~0.6 km — the art critic, round 3b.)
  const base = 1000 - 880 * trap((zz - 250000) / 12000, 0.3)
  const glide = 25 + Math.max(0, 282000 - zz) * Math.tan((2.5 * Math.PI) / 180)
  const gk = smooth01(268800, 275000, zz)
  const agl = base * (1 - gk) + Math.min(glide, 560) * gk + 600 * trap((zz - 293000) / 6000, 0.3)
  const k = smooth01(244000, 252000, zz)
  if (k <= 0) return hi
  const g = x !== undefined && z !== undefined ? groundH(x, z) : 0
  return hi * (1 - k) + (g + agl) * k
}
/** Each ring's radius by u: 2.5 km in orbit, closing through the burn and the dive, ~320 m over the mesas (arches on the
 *  ground), the finish ~200 m over the runway. */
const RE_RING = (u: number, _x?: number, zIn?: number): number => {
  const z = zIn !== undefined ? zIn : u * RE_KM * 1000
  // (Low, 420 m: at 320 the field, flying at Mach 9 round the S-bends, missed one or two each.)
  // (The finish an arch ~170 m half across the runway — at 130 the fastest pilots came in wide of it.)
  // (The dive's pull-out ring ~950 m half: the field, still pitching out of a 45° dive, passed it at 0.75–0.99 of its half,
  //  440–635 m over its centre — the code critic.)
  return z < 90000 ? 2500 : z < 170000 ? 2500 - 1000 * smooth01(90000, 170000, z) : z < 245000 ? Math.max(1500 - 800 * smooth01(170000, 245000, z), 950 * smooth01(232000, 236000, z)) : z < 262000 ? 700 - 280 * smooth01(245000, 262000, z) : 420 - 250 * smooth01(279000, 282500, z)
}
export const REENTRY_DEF: CourseDef = {
  id: 'reentry',
  name: 'RE-ENTRY',
  blurb: 'FROM ORBIT TO THE GROUND · THROUGH THE WRECKAGE · THE BURN · THE DIVE · LOW OVER THE MESAS · ONTO THE RUNWAY',
  km: RE_KM,
  // (Sweeping: the flight's turn is ~4.5 km round at Mach 9 — low down, 9+ km curves, the mesas beside them.)
  xAt: reLineX,
  air: { alt: RE_ALT, ringR: 2500, ringAt: RE_RING, iceU: [0.04, 0.24], model: REENTRY_AIR },
  gateHalf: 2500,
  gateEvery: 64000,
  // (Metres along the line. The last on the straight final, ~4 km before the threshold: at 276 it sat in the bend onto
  //  the final, the field cut it wide — three to five missed it a race.)
  gatesAt: [25000, 50000, 75000, 95000, 115000, 135000, 155000, 175000, 195000, 212000, 228000, 242000, 252000, 258000, 264000, 270000, 279500],
  // (Mesas and buttes beside the line low down: none within 400 m of it.)
  clearance: 400,
  jumps: [],
  whoops: [],
  padEvery: 9000,
  spireGap: () => null,
  rockGateP: 0,
  seed: 331,
  // (THE DIVE once the heat is behind you — at 190 km it was still rising.)
  sections: [[1, 'THE ORBIT'], [70, 'DEORBIT'], [95, 'THE BURN'], [212, 'THE DIVE'], [250, 'THE MESAS'], [278, 'THE RUNWAY']],
}

/** AURORA — the first ORBIT race (docs/ORBIT-RACE.md): one lap of POLAR SHELF's auroral oval, 250 km up at
 *  the start, 1,423 km round, flown counter-clockwise from the flattest side of the ellipse. The curtains
 *  (u 0.04–0.25, 250 → 220 km), the dive (to 100 km in ~15 s), the skim (u 0.38–0.52: one long dip to 95 km in
 *  the top of the air, heading into the dawn), the climb (to 240 km), the ice (u 0.66–0.86), two last curtains
 *  and the finish. Every bend and slope is gentle enough to fly: the ellipse's tightest turn is 135 km round,
 *  the dive's and the climb's ~47 km (they were a ±3% slalom and ±4–6 km ripples that needed 50–280 g to
 *  follow, which no pilot could — "the turns are unnecessary, even the AI can't follow them", 2026-11-29). */
const AUR_A = 262000, AUR_B = 188000
const smooth01 = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
export const AURORA_ALT = (u: number): number => {
  if (u < 0.25) return 250000 - 30000 * smooth01(0.04, 0.25, u)
  if (u < 0.38) return 220000 - 120000 * smooth01(0.25, 0.38, u)
  // (The skim: one dip, 100 → 95 → 100 km, level at both ends — about Mach 26 holds even at its bottom.)
  if (u < 0.52) return 100000 - 2500 * (1 - Math.cos(((u - 0.38) / 0.14) * Math.PI * 2))
  if (u < 0.66) return 100000 + 140000 * smooth01(0.52, 0.66, u)
  return 240000 + 10000 * smooth01(0.66, 0.86, u)
}
export const AURORA: CourseDef = {
  id: 'aurora',
  name: 'AURORA',
  blurb: 'LOW ORBIT · THROUGH THE AURORA · SKIM THE AIR · 1,420 KM',
  km: 1423,
  loop: (u) => {
    const th = Math.PI / 2 + u * Math.PI * 2
    return [AUR_A * Math.cos(th), AUR_B * Math.sin(th)]
  },
  air: { alt: AURORA_ALT, ringR: 2500, curtainU: [[0.04, 0.245], [0.87, 0.975]], iceU: [0.67, 0.86] },
  // (64 km between rings — ~6 s at its speeds: "a little easier", the player, 2026-11-29; was 36 km.)
  // (The rings' radius: the map draws the lane this wide.)
  gateHalf: 2500,
  gateEvery: 64000,
  jumps: [],
  whoops: [],
  padEvery: 9000,
  spireGap: () => null,
  rockGateP: 0,
  seed: 127,
  sections: [],
}

/** BLACK ICE (docs/BLACKICE.md): POLAR SHELF at night under an aurora storm — down the shore onto a lake of clear black
 *  ice, over its pressure ridges, under the storm's corona among the bergs frozen in it, through the narrows to the far
 *  shore (terrain.ts BI, src/blackice.ts). */
export const BLACK_ICE: CourseDef = {
  id: 'blackice',
  name: 'BLACK ICE',
  blurb: 'SPRINT · OUT ONTO THE CLEAR ICE · UNDER AN AURORA STORM · OVER THE PRESSURE RIDGES · THROUGH THE NARROWS',
  clearance: 500,
  ribbons: true,
  runoff: 20000,
  km: 66,
  xAt: biLineX,
  gateEvery: 5000,
  // (The pressure ridges are its ramps — ridges in the ground, terrain.ts biRidges — not the course's mounds.)
  jumps: [],
  whoops: [],
  padEvery: 8000,
  // (None under the ridges' flights — two of seven there could only be taken by a craft that failed to launch: the code
  //  critic. One before each ridge, into it.)
  padsAt: [[4000, 0], [12600, 70], [18500, -70], [36100, 0], [53000, 70], [58500, -70]],
  spireGap: () => null,
  rockGateP: 0,
  seed: 293,
  sections: [[1, 'THE SHORE'], [7, 'THE BLACK ICE'], [20.5, 'THE PRESSURE RIDGES'], [36.5, 'THE CORONA'], [50, 'THE NARROWS'], [61, 'THE FAR SHORE']],
  // (The S-bend into THE FAR SHORE: IMPOSSIBLE at Mach 12 missed it 16 m wide in 3 of 4 fields — the code critic, round 3.)
  wideGates: [[61660, 320]],
}

/** THE CROSSING (docs/CROSSING.md): RED MESA crossed — three ways at every split (a canyon, a mesa top, a salt pan), walled
 *  apart by fins of rock, the gates only where they meet (terrain.ts CR). */
const crHash = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }
export const CROSSING_DEF: CourseDef = {
  id: 'crossing',
  name: 'THE CROSSING',
  blurb: 'SPRINT · ACROSS THE MESAS · THREE WAYS AT EVERY SPLIT · THE CANYON · THE MESA TOP · THE SALT PAN',
  clearance: 520,
  ribbons: true,
  // (Long: past the line's end the field, still flying, met the desert's landforms — every one wrecked at 97.6 km.)
  runoff: 40000,
  km: 76,
  xAt: crLineX,
  gateEvery: 8000,
  gatesAt: [4000, ...CR.sectors.map(([s0]) => s0), CR.sectors[CR.sectors.length - 1][0] + CR.len, 72000],
  jumps: [],
  whoops: [],
  padEvery: 8000,
  // (Two on each side route where it runs straight — the straight-on route is 250–700 m shorter, and with one a side route
  //  never paid: the code critic. None on the straight-on.)
  padsAt: [[2500, 0], ...CR.sectors.flatMap(([s0]): [number, number][] => [[s0 + CR.len / 2 - 2500, -CR.lat], [s0 + CR.len / 2 - 2500, CR.lat], [s0 + CR.len / 2 + 2500, -CR.lat], [s0 + CR.len / 2 + 2500, CR.lat]]), [71000, 70]],
  spireGap: () => null,
  rockGateP: 0,
  seed: 307,
  // (Each split named ~2 s before it, its three ways in their order — at the junction itself it was too late to choose.)
  sections: [[1, 'THE APPROACH'], [3, 'SPLIT · CANYON LEFT · PAN · MESA RIGHT'], [23, 'SPLIT · MESA LEFT · CANYON · PAN RIGHT'], [43, 'SPLIT · PAN LEFT · MESA · CANYON RIGHT'], [68, 'THE RUN HOME']],
  // (Each rival its own way each split: ~40% straight on, ~30% each side; in the canyon kept to ±90 m of its middle and on
  //  the mesa to ±110 — the walls and the cliffs are the ground.)
  routeLane: (who, z, rot) => {
    const s0 = crSectorAt(z)
    if (s0 < 0) return null
    // (Three to each way every split, each rival on a different way each time: by hash, the first canyon took six of nine
    //  and every rival's routes were its grid slot's, the same every race — the code critic.)
    // (rot: each split's rotation this race (race.ts routeRot) — fixed, slots 1/4/7 took three side routes every race and
    //  the same three rivals won at every level: the code critic, round 2. who −1: straight on (DUEL's rival).)
    const si = CR.sectors.findIndex(([a]) => a === s0), kinds = CR.sectors[si][1]
    const k = who < 0 ? 1 : (who + si + (crHash(si * 3.7) < 0.5 ? 0 : 1) + (rot?.[si] ?? 0)) % 3
    // (Narrowed onto the side routes' pads within 1.5 km of them: ±32 m pads, ±90–260 m lanes — hit by chance, 13 of 36,
    //  and the side routes cost the AI 0.7–2 s each.)
    const pad = k !== 1 && Math.abs(Math.abs(z - (s0 + CR.len / 2)) - 2500) < 1500
    return [crRouteLat(k, s0, z), pad ? 12 : kinds[k] === 'C' ? 90 : kinds[k] === 'P' ? 70 : 260]
  },
}

/** AVALANCHE — POLAR SHELF's mountain (docs/AVALANCHE.md): a 150 km downhill sprint from just under the summit
 *  ridge to the shelf, with an avalanche loosed behind the grid at GO. The cornice, the couloir (a steep chute),
 *  the terraces (six serac steps you fly off), the icefall (ice towers to weave) and the runout onto the shelf.
 *  The slope pulls you on — the steeper, the faster; fall behind the snow and you're buried, out of the race. */
/** A mountain course's gates by world z (start and finish aside), by the rule the Course lays them: evenly spaced,
 *  none from a lip to ~11 km on, one 1.2 km before each lip. (For the menu card of a course not loaded here.) */
export function mountainGateZ(def: CourseDef): number[] {
  const L = def.km * 1000, K0 = Math.round(L / def.gateEvery) + 1, lips = def.mountain?.lips ?? []
  const out: number[] = []
  for (let k = 1; k < K0 - 1; k++) { const z = (k * L) / (K0 - 1); if (!lips.some((p) => z > p - 900 && z < p + 11000)) out.push(z) }
  for (const p of lips) out.push(p - 1200)
  return out.sort((a, b) => a - b)
}
export const AVALANCHE: CourseDef = {
  id: 'avalanche',
  // (Wide: you come down off a serac step kilometres on, and the gate is often right there.)
  gateHalf: 560,
  ribbons: true,
  name: 'AVALANCHE',
  blurb: 'DOWNHILL · OUTRUN THE AVALANCHE · SERAC JUMPS',
  km: 150,
  xAt: AVA_XAT,
  gateEvery: 6000,
  jumps: [],
  whoops: [],
  padEvery: 9000,
  // The icefall's towers (the seracs), and a few on the terraces.
  // (Spaced for Mach 10–11: at 0.5–1.3 km the whole field wrecked in the icefall. None on the terraces: off their
  //  steps you fly kilometres, and a tower there was a crash in mid-air.)
  // (From 80 km: off the icefall's rollover (70–74 km) the field flies ~6 km, and three rivals flew into a serac at
  //  76 km — in the air they hold their nose on their travel, they cannot weave.)
  spireGap: (zk) => (zk >= 80 && zk < 110 ? [1800, 3800] : null),
  rockGateP: 0.12,
  seed: 211,
  wear: 0.35,
  sections: [[0, 'THE CORNICE'], [8, 'THE COULOIR'], [26, 'THE TERRACES'], [70, 'THE ICEFALL'], [112, 'THE RUNOUT']],
  mountain: {
    top: AVALANCHE_TOP,
    floor: AVA_FLOOR,
    lips: AVA_LIPS,
    // The floor: an open shoulder on the cornice, a chute in the couloir, wide terraces, the icefall, the shelf; the walls
    // up to the level crest; the massif's flanks close by on the shoulder (avashape.ts).
    half: AVA_HALF,
    wall: AVA_WALL,
    flank: AVA_FLANK,
    slopeG: 800,
    avalanche: true,
  },
}

/** Medal times (s) for a course: its whole race distance at average speeds of Mach 6.6 / 5.9 / 5.2
 *  (gold, silver, bronze); the drag at 9.6 / 8.6 / 7.6. */
/**
 * A normal human's time per course (s): the player's best × 1.04, estimated from their pace elsewhere where
 * they had no valid best — the same calibration the AI is tuned to (tools/aicalib.json, 2026-11-23).
 * Medals hang off it: gold about the player's best, silver a solid race, bronze a finish. (They were a
 * fixed average Mach per course, blind to how hard the course is: a bronze 11 s ahead of the field.)
 */
export const MEDAL_H: Record<string, number> = {'sprint': 87.43, 'dry-river': 46.02, 'drag': 51.86, 'circuit': 79.1, 'oval': 68.5, 'canyon': 35.18, 'frostline': 80.75, 'icefall': 67.55, 'whiteout': 39.17, 'caldera': 72.41, 'faultline': 51.37, 'obsidian': 63.58, 'greenway': 73.61, 'riverrun': 44.39, 'timberline': 59.51, 'mistriver': 40.94, 'understory': 62.26, 'icecave': 45.3, 'magma': 34.43, 'whitewater': 33.04}
// AVALANCHE: gold about the field's winner on NORMAL (~54–55 s down 150 km, the reworked mountain) — to calibrate against your runs. (Its
// real test is surviving: buried, no time counts.)
MEDAL_H.avalanche = 57
// AURORA (the first ORBIT race): gold about the field's winner on NORMAL (~135 s), the ROGUE run (tools/airrogue.mjs)
// ~13% under it — to re-tune from human runs. (The smoothed course, 2026-11-29; it was 150 on the old slalom.)
MEDAL_H.aurora = 140
// RE-ENTRY: gold about NORMAL's winner (64.4 s since the gentler heat, 2026-12-11 — AI level 0, the user's pick: NORMAL at
// ~1.12× the IDEAL, 57.13 s), so 62.6 / 66.4 / 71.0. Provisional: the user's medal choice waits on a clean run of theirs.
MEDAL_H.reentry = 64.5
/**
 * Each course's IDEAL time: the fastest run a human could input (WASD + Shift, every key held >= 0.1 s, every
 * gate, on the track) — found by tools/optruns/solver, bench-verified, the RACING LINE in public/lines/.
 */
// (YAKOU's six from the solver, 2026-12-08 — bench-verified, human-drivable; SENBON, SKYWAY, AVALANCHE, LAST TRAIN to come.)
/** The course's length as flown (km, whole): along its line, not its straight span (def.km) — FLASH FLOOD's meanders
 *  made a "92 km" course whose HUD began at 94.0 to go. Loops and courses without a line keep def.km. */
export function lineKm(d: CourseDef): number {
  // (The race's own distance: Course puts the finish RACE × 1.02 along the line's arc (finishI), so the HUD's 'to go'
  //  starts there — the line's whole length out to z = km read 181 on THE SPRINT while its HUD began at 168.5 (the UI
  //  critic, 2026-12-29): its line weaves between spires, more than 2% longer than its span.)
  if (d.loop || !d.xAt) return d.km
  return Math.round(d.km * 1.02)
}
export const IDEAL_T: Record<string, number> = {'caldera': 43.88, 'canyon': 23.92, 'circuit': 48.72, 'drag': 45.15, 'dry-river': 29.52, 'faultline': 30.27, 'frostline': 49.25, 'greenway': 43.65, 'icecave': 27.28, 'icefall': 41.53, 'magma': 22.72, 'mistriver': 26.92, 'obsidian': 39.33, 'oval': 55.12, 'riverrun': 27.77, 'sprint': 45.67, 'timberline': 37.15, 'understory': 38.77, 'whiteout': 28.37, 'whitewater': 22.13, 'neon': 24.6, 'scramble': 47.5, 'lantern': 16.78, 'mirror': 22.48, 'rainline': 48.85, 'bullet': 22.45, 'thunderhead': 31.0, 'avalanche': 40.85, 'lasttrain': 27.7, 'flashflood': 32.32, 'lostcity': 23.72, 'cloudforest': 23.68, 'ejecta': 28.95, 'sulphur': 19.77, 'giants': 22.53, 'balloons': 19.65, 'blackice': 21.15, 'crossing': 25.13}
/** Medal times (gold, silver, bronze) as multiples of IDEAL — the same bar on every course (2026-11-26). Set so a
 *  practised player takes silver comfortably and gold with a little more practice; a near-perfect gold
 *  discouraged. (They were from estimated human times, uneven: gold sat 11% off perfect on DRAG, 85% on SPRINT.) */
const MEDAL_K = [1.35, 1.6, 2.0]
/** The medal bars by the rivals' level (the picker's EASY −0.7, NORMAL 0, HARD 1, ELITE 2.2, IMPOSSIBLE 4.5), as multiples
 *  of IDEAL, interpolated between: NORMAL's are MEDAL_K; harder fields win nearer the IDEAL (~1.14× on ELITE), so their
 *  bars close in on it — 10th place took GOLD 10 s behind an ELITE field (the user, 2026-12-26: "balance medals as per
 *  difficulty"). Gold on a hard level is about the field's winner's pace. */
const MEDAL_LV: [number, [number, number, number]][] = [[-0.7, [1.5, 1.8, 2.25]], [0, [1.35, 1.6, 2.0]], [1, [1.25, 1.45, 1.8]], [2.2, [1.14, 1.27, 1.5]], [4.5, [1.06, 1.14, 1.3]]]
function medalK(level: number): [number, number, number] {
  const L = MEDAL_LV
  if (level <= L[0][0]) return L[0][1]
  for (let i = 1; i < L.length; i++) if (level <= L[i][0]) { const [a, ka] = L[i - 1], [b, kb] = L[i], u = (level - a) / (b - a); return ka.map((x, j) => x + (kb[j] - x) * u) as [number, number, number] }
  return L[L.length - 1][1]
}
export function medals(d: CourseDef, level = 0): [number, number, number] {
  const ideal = IDEAL_T[d.id], K = medalK(level)
  if (ideal) return K.map((k) => Math.round(ideal * k * 10) / 10) as [number, number, number]
  // (Courses with no IDEAL yet: their own bars, scaled as NORMAL's would be.)
  const sc = K.map((k, i) => k / MEDAL_K[i])
  const h = MEDAL_H[d.id]
  if (h) return [0.97, 1.03, 1.1].map((k, i) => Math.round(h * k * sc[i] * 10) / 10) as [number, number, number]
  const dist = d.km * 1000 * (d.laps ?? 1)
  // (Twisty courses have slower medals: their hairpins and stadium ends cost speed.)
  const pace = d.medalPace ?? 1
  const m = (d.drag ? [9.6, 8.6, 7.6] : [6.6, 5.9, 5.2]).map((x) => x * pace)
  return m.map((x, i) => Math.round((dist / (x * 343)) * sc[i] * 10) / 10) as [number, number, number]
}
/**
 * AI difficulty per course (CourseDef.aiLevel), calibrated by tools/aicalib.mjs on 2026-11-23: the field's
 * winner (rubber band off) on a normal human's time — the player's best × 1.04 (estimated from their pace
 * elsewhere where they had no valid best) — and the first two courses of each world 5% / 2% easier.
 * THE OVAL and CANYON RUN are at the top of the range and still ~7% / 3% short of their target.
 * Re-tuned 2026-11-26 (tools/aitune.mjs): OVAL (two laps now) and WHITEOUT to NORMAL ≈ 1.64× IDEAL like the rest;
 * DRAG so HARD is ~48 s (a practised straight-line run beats it); SPRINT to 0 — its field crashes in the spire
 * weave more the faster it goes, so at 2.02 HARD came out slower than NORMAL.
 */
// (YAKOU, 2026-12-08: NORMAL's winner at ~1.4 × IDEAL — the user's pick, halfway to the 1.64 elsewhere; it was 1.16–1.25.
//  MIRROR BAY's field runs paced by its train: the level barely moves its winner, so it keeps its own.)
export const AI_LEVEL: Record<string, number> = {'sprint': 0, 'dry-river': 1.25, 'drag': 0, 'circuit': 0.72, 'oval': -0.09, 'canyon': 2.2, 'frostline': 0.43, 'icefall': -0.06, 'whiteout': -0.13, 'caldera': 0.27, 'faultline': -0.34, 'obsidian': 0.76, 'greenway': -0.18, 'riverrun': 0.23, 'timberline': 0.23, 'mistriver': 0.31, 'understory': 0.76, 'icecave': 0.72, 'magma': 0.6, 'whitewater': 0.76, 'neon': 0.25, 'scramble': 0.44, 'lantern': -0.03, 'rainline': 0.37, 'bullet': 0.25, 'thunderhead': 0.32, 'flashflood': 0.38, 'lostcity': -0.6, 'cloudforest': -0.27, 'ejecta': -0.25, 'sulphur': -0.55, 'giants': -0.3, 'balloons': -0.29, 'blackice': -0.2, 'crossing': -0.25}
/** YAKOU's first course: NEON CANYON — 92 km down avenue 0 (src/citylayout.ts) through downtown, the towers a canyon
 *  either side; the line is the avenue's own bend (warpX), its junctions every 3.6 km. No spires, no jumps: the
 *  buildings are the walls. */
export const NEON: CourseDef = {
  id: 'neon',
  name: 'NEON CANYON',
  blurb: 'SPRINT · DOWNTOWN · A CANYON OF TOWERS · JUNCTIONS EVERY 3.6 KM',
  km: 92,
  xAt: (z) => warpX(z),
  gateEvery: 5000,
  gateHalf: 225,
  clearance: 450,
  wear: 0,
  jumps: [],
  whoops: [],
  padEvery: 6000,
  spireGap: () => null,
  rockGateP: 0,
  seed: 211,
  sections: [[6, 'INTO THE CANYON'], [30, 'UNDER THE BRIDGES'], [58, 'THE SCRAMBLE'], [80, 'LAST STRAIGHT']],
}
/** YAKOU, downtown: SCRAMBLE — two laps of a 14.4 km square of avenues, each corner a junction on a 1.2 km arc: tight
 *  enough that the whole field's width (the gates' 450 m either side) stays clear of the buildings through the turn — the
 *  rivals don't see buildings, so the line must keep them off — and braked for, the towers walling every side. */
const scramblePath = streetLoop(LOOP_JS.scramble, 1200)
export const SCRAMBLE: CourseDef = {
  id: 'scramble', name: 'SCRAMBLE', blurb: 'LOOP · DOWNTOWN · FOUR JUNCTIONS · TWO LAPS',
  km: Math.round(loopLength(scramblePath) / 100) / 10, loop: scramblePath, laps: 2,
  gateEvery: 5000, gateHalf: 225, clearance: 450, wear: 0, tightR: 1500, brakeAhead: true, bendWide: 1.7,
  jumps: [], whoops: [], padEvery: 7000, spireGap: () => null, rockGateP: 0, seed: 213, sections: [],
}
/** YAKOU, the old town: LANTERN ROW — 52 km down avenue 24 under strings of lanterns, through a torii every 10.8 km. */
export const LANTERN_ROW: CourseDef = {
  id: 'lantern', name: 'LANTERN ROW', blurb: 'SPRINT · THE OLD TOWN · LANTERNS OVERHEAD · TORII',
  km: 52, xAt: avenueX(48),
  gateEvery: 5000, gateHalf: 225, clearance: 450, wear: 0,
  jumps: [], whoops: [], padEvery: 6000, spireGap: () => null, rockGateP: 0, seed: 217,
  sections: [[5, 'UNDER THE LANTERNS'], [22, 'THE TORII'], [42, 'LAST STRETCH']],
}
/** YAKOU, the bay: MIRROR BAY — an 84 km drag down a glass avenue the length of the bay, the grid streaming under you,
 *  beside the maglev's tube: its train runs with you at Mach 6–7 the whole way (the player: "make it be parallel to a
 *  train… 6–7 Mach so it roughly stays by the player"). */
export const MIRROR_BAY: CourseDef = {
  id: 'mirror', name: 'MIRROR BAY', blurb: 'DRAG · THE BAY · A GLASS AVENUE · THE MAGLEV BESIDE YOU',
  km: 84, xAt: avenueX(120), drag: true, train: { line: 1, lead: 80, pace: [6, 12] },
  gateEvery: 5000, gateHalf: 225, clearance: 450, wear: 0,
  jumps: [], whoops: [], padEvery: 5000, spireGap: () => null, rockGateP: 0, seed: 219, sections: [],
}
/** YAKOU, the rain quarter: RAINLINE — two laps of its avenues in the rain, under the holograms. */
const rainPath = streetLoop(LOOP_JS.rainline, 1200)
export const RAINLINE: CourseDef = {
  id: 'rainline', name: 'RAINLINE', blurb: 'LOOP · THE RAIN QUARTER · HOLOGRAMS · TWO LAPS',
  km: Math.round(loopLength(rainPath) / 100) / 10, loop: rainPath, laps: 2,
  gateEvery: 5000, gateHalf: 225, clearance: 450, wear: 0, tightR: 1500, brakeAhead: true, bendWide: 1.7,
  jumps: [], whoops: [], padEvery: 7000, spireGap: () => null, rockGateP: 0, seed: 223, sections: [],
}
/** YAKOU: SKYWAY — one lap of the expressway (src/citylayout.ts SKY_JS): a 113 km ring of deck 240 m up over four
 *  avenues, across downtown, the old town and the rain quarter; barriers both sides, lamps on the median, 1.5 km
 *  bends you brake for. Its deck is the ground while you race it (terrain.ts DECK). */
const skyPath = streetLoop(SKY_JS, SKY_R)
export const SKYWAY: CourseDef = {
  id: 'skyway', name: 'SKYWAY', blurb: 'LOOP · THE EXPRESSWAY · 240 M UP · ACROSS THE DISTRICTS',
  km: Math.round(loopLength(skyPath) / 100) / 10, loop: skyPath,
  gateEvery: 6000, gateHalf: 120, clearance: 300, wear: 0, tightR: 1300, brakeAhead: true, bendWide: 1.4,
  jumps: [], whoops: [], padEvery: 8000, spireGap: () => null, rockGateP: 0, seed: 227, sections: [],
}
/** YAKOU: BULLET LINE — 80 km down avenue 80 beside the pearl express's viaduct, from the old town into the rain
 *  quarter. The express comes up behind the grid and blows past the start line on the count's 3 at Mach 5.5 (the
 *  player: at 2.5 "way too slow… should pass players in starting line on 3 only so we catch up and surpass it"); flat
 *  out, you run it down. */
export const BULLET: CourseDef = {
  id: 'bullet', name: 'BULLET LINE', blurb: 'SPRINT · RACE THE MACH 5.5 EXPRESS · OLD TOWN TO THE RAIN',
  km: 80, xAt: avenueX(80),
  gateEvery: 5000, gateHalf: 225, clearance: 450, wear: 0, train: { line: 0, lead: 0, mach: 5.5 },
  jumps: [], whoops: [], padEvery: 6000, spireGap: () => null, rockGateP: 0, seed: 229,
  sections: [[4, 'THE EXPRESS'], [42, 'INTO THE RAIN'], [70, 'LAST STRETCH']],
}
/** YAKOU's shrine hill: SENBON (千本, "a thousand gates") — 36 km up avenue 28 over the hill through its torii tunnel,
 *  the gates 160 m apart at either hand, past the shrine at the summit and down. Six racers: the tunnel is narrow. */
export const SENBON: CourseDef = {
  id: 'senbon', name: 'SENBON', blurb: 'SPRINT · THE SHRINE HILL · A THOUSAND TORII · SIX RACERS',
  km: 36, xAt: avenueX(28), racers: 6,
  gateEvery: 5000, gateHalf: 48, clearance: 160, wear: 0,
  jumps: [], whoops: [], padEvery: 6000, spireGap: () => null, rockGateP: 0, seed: 231,
  sections: [[4, 'INTO THE GATES'], [14, 'THE SUMMIT'], [26, 'DOWN THE HILL']],
}
/** YAKOU: LAST TRAIN (終電) — 110 km down the trunk line, its last few over the bay, a nine-track viaduct 160 m over downtown, with the night's
 *  last train coming up the line behind you at Mach 7 and more. AVALANCHE's chase on rails (the player: "we are on
 *  train tracks and racing to stay ahead of the train while it's high speed and coming behind us"). Eight racers: the
 *  deck is 360 m wide. */
export const LAST_TRAIN: CourseDef = {
  id: 'lasttrain', name: 'LAST TRAIN', blurb: 'CHASE · OUTRUN THE LAST TRAIN · 160 M UP THE TRUNK LINE · CAUGHT IS OUT',
  km: 110, xAt: avenueX(TRUNK_I), racers: 8, chase: true,
  gateEvery: 5000, gateHalf: 120, clearance: 160, wear: 0,
  jumps: [], whoops: [], padEvery: 6000, spireGap: () => null, rockGateP: 0, seed: 233,
  sections: [[4, 'THE TRUNK LINE'], [55, 'HALFWAY'], [96, 'OVER THE BAY']],
}
export const COURSES: CourseDef[] = [SPRINT, DRY_RIVER, DRAG, CIRCUIT, OVAL, CANYON, CROSSING_DEF, FROSTLINE, ICEFALL, WHITEOUT, ICECAVE, AVALANCHE, BLACK_ICE, CALDERA, FAULTLINE, OBSIDIAN, MAGMA, EJECTA_DEF, SULPHUR_SPRINGS, GREENWAY, RIVERRUN, TIMBERLINE, WHITEWATER, GIANTS_DEF, DAWN_BALLOONS, MISTRIVER, UNDERSTORY, THUNDERHEAD, FLASH_FLOOD, LOST_CITY, CLOUD_FOREST, NEON, SCRAMBLE, LANTERN_ROW, MIRROR_BAY, RAINLINE, SKYWAY, BULLET, SENBON, LAST_TRAIN, ORBIT, AURORA, REENTRY_DEF]
for (const d of COURSES) d.aiLevel ??= AI_LEVEL[d.id]


/** The race's line as points (x, z) every ~200 m, start to finish — for previews. */
export function centerline(def: CourseDef): { xs: number[]; zs: number[] } {
  const xs: number[] = [], zs: number[] = []
  if (def.loop) for (let i = 0; i <= 600; i++) { const [x, z] = def.loop(i / 600); xs.push(x); zs.push(z) }
  else for (let z = 0; z <= def.km * 1000; z += 200) { xs.push(def.xAt!(z)); zs.push(z) }
  return { xs, zs }
}

export interface Checkpoint {
  x: number; z: number
  /** An ORBIT race's ring height (m); 0 on the ground. */
  y: number
  tx: number; tz: number
  /** Polyline index. */
  i: number
  /** Its half-width (m): the course's gateHalf, wider in a tight bend where the course asks (CourseDef.bendWide). */
  half: number
  /** RE-ENTRY (an air course with ringAt): the line's climb there (dy per horizontal m) — its rings face along the line in
   *  3D (normalize(tx, climb, tz)), drawn and passed. (Standing upright on a 30–60° dive they were crossed edge-on, half
   *  their height: "the checkpoints always point up instead of the direction of track" — the user, 2026-12-11.) */
  climb?: number
}

/** A checkpoint's facing as a unit 3D vector: along the line, climbing as it does on RE-ENTRY (Checkpoint.climb). */
export function cpDir(c: Checkpoint, out: [number, number, number] = [0, 0, 0]): [number, number, number] {
  const cl = c.climb ?? 0, L = Math.hypot(1, cl)
  out[0] = c.tx / L; out[1] = cl / L; out[2] = c.tz / L
  return out
}

export interface Pad { x: number; z: number; tx: number; tz: number }

/** A glowing basic material dimmed as it comes near the camera (to `floor` within `d0` m, full by `d1`), and with `clamp` its
 *  colour held under the bloom's threshold near (0.5 within ~d0, 8 far). Passed close at Mach speed, 4–5× HDR glow bloomed
 *  into a one-frame white flash across the screen. */
function nearDim<M extends THREE.MeshBasicMaterial>(mat: M, d0: number, d1: number, floor: number, clamp = false, dissolve = false): M {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying float vNearK;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n  vNearK = smoothstep(${d0.toFixed(1)}, ${d1.toFixed(1)}, -mvPosition.z);`)
    sh.fragmentShader = 'varying float vNearK;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n  diffuseColor.rgb *= mix(${floor.toFixed(3)}, 1.0, vNearK);${clamp ? '\n  diffuseColor.rgb = min(diffuseColor.rgb, vec3(mix(0.5, 8.0, vNearK)));' : ''}${dissolve ? '\n  diffuseColor.rgb *= vNearK;' : ''}`)
  }
  // (Dissolving: added light, faded out — it is a lamp. A noise discard over 60–260 m read as a block of white static at
  //  any render scale under 1, mid-fade — "a garbage texture", round 3's art critic, CINDER.)
  if (dissolve) { mat.transparent = true; mat.blending = THREE.AdditiveBlending; mat.depthWrite = false }
  // (Its own program per setting: three keys a program by onBeforeCompile's source, the same text for every call.)
  mat.customProgramCacheKey = () => `nearDim-${d0}-${d1}-${floor}-${clamp}-${dissolve}`
  return mat
}

/** An open course's line alone — the constructor's own resampling, start and finish, tangents; no meshes, and no mounds
 *  set (the Course constructor sets the page's): a place laid out off its own page (LOST CITY's ruins in MONSOON's open
 *  world, docs/FREE-PLACES.md). */
export interface CourseLine { readonly n: number; readonly px: Float64Array; readonly pz: Float64Array; readonly startI: number; readonly finishI: number; tangent(i: number): readonly [number, number] }
export function openLine(def: CourseDef): CourseLine {
  const RUNUP = 3000, RACE = def.km * 1000, RUNOFF = def.runoff ?? 6000
  const raw: [number, number][] = []
  for (let z = -RUNUP; z <= RACE + RUNOFF; z += 5) raw.push([def.xAt!(z), z])
  const M = raw.length, seg: number[] = []
  let total = 0
  for (let i = 0; i < M - 1; i++) { const d = hyp(raw[i + 1][0] - raw[i][0], raw[i + 1][1] - raw[i][1]); seg.push(d); total += d }
  const n = Math.floor(total / STEP), px = new Float64Array(n), pz = new Float64Array(n)
  let acc = 0, j = 0
  for (let k = 0; k < n; k++) {
    const target = k * STEP
    while (j < M - 2 && acc + seg[j] < target) { acc += seg[j]; j++ }
    const u = Math.min(1, (target - acc) / seg[j]), p = raw[j], q = raw[j + 1]
    px[k] = p[0] + (q[0] - p[0]) * u
    pz[k] = p[1] + (q[1] - p[1]) * u
  }
  let startI = 0
  while (startI < n - 1 && pz[startI] < 0) startI++
  const finishI = Math.min(n - 1, startI + Math.round((RACE * 1.02) / STEP))
  const tans: (readonly [number, number])[] = []
  for (let k = 0; k < n; k++) {
    const a = Math.max(0, Math.min(n - 1, k - 2)), b = Math.max(0, Math.min(n - 1, k + 2))
    const dx = px[b] - px[a], dz = pz[b] - pz[a], l = Math.sqrt(dx * dx + dz * dz) || 1
    tans.push([dx / l, dz / l])
  }
  return { n, px, pz, startI, finishI, tangent: (i) => tans[Math.max(0, Math.min(n - 1, i))] ?? tans[0] }
}

/** The wear images kept between boots (Cache Storage; same origin, every frame of the game). */
const WEAR_CACHE = 'dbu-wear'
/** A wear image's key: its size, its box and a fingerprint of the line and of the drawing code — any change, a new image. */
function wearKey(d: WearIn): string {
  let h = 2166136261
  const mix = (v: number) => { h = Math.imul(h ^ (Math.round(v * 16) | 0), 16777619) >>> 0 }
  for (let i = 0; i < d.n; i += 7) { mix(d.px[i]); mix(d.pz[i]) }
  const src = drawWear.toString()
  for (let i = 0; i < src.length; i += 3) h = Math.imul(h ^ src.charCodeAt(i), 16777619) >>> 0
  return `/__wear/${d.W}x${d.H}/${Math.round(d.x0)}/${Math.round(d.z0)}/${d.n}/${d.gateHalf}/${src.length}/${h.toString(36)}.png`
}

export class Course {
  /** Polyline x, z (open: a run-up, the race, a run-off). */
  readonly px: Float64Array
  readonly pz: Float64Array
  readonly n: number
  readonly length: number
  readonly cps: Checkpoint[] = []
  readonly pads: Pad[] = []
  /** Spires standing on the straights (collide; the AI steers round them). lat: offset to the right. */
  /** `bomb`: EJECTA — the bomb whose landing zone it is (race.ts: an obstacle only to a racer arriving as it lands). */
  readonly rocks: { x: number; z: number; r: number; h: number; i: number; lat: number; bomb?: number }[] = []
  /** The jump ramps and whoops (x, z, height, radius, …), as laid: for tools (tools/perfectdrive.mjs). */
  mounds: number[] = []
  /** An ORBIT race's height (m) at every point of the line (null on the ground). */
  readonly py: Float64Array | null = null
  /** An ORBIT race's gate ring radius (m). */
  readonly ringR: number = 0
  readonly group = new THREE.Group()
  /** Polyline indices of the start and finish lines (the line runs on past both). */
  readonly startI: number
  readonly finishI: number
  readonly box: { x0: number; x1: number; z0: number; z1: number }
  readonly def: CourseDef
  /** Half the gap between a gate's towers (m), and the towers' height ×. */
  readonly gateHalf: number
  readonly gateTall: number
  /** How sharply the line turns at each index (rad per metre). */
  readonly curv: Float32Array
  private readonly beamMesh!: THREE.InstancedMesh
  /** Multi-lap loops: each gate's lap, its instance sets' matrices, and the next gate they were last shown for. */
  private gateLap: Int32Array | null = null
  /** The finish gate's posts (and their lights): their matrices as built, to put back. */
  private postSets: { im: THREE.InstancedMesh; per: number; keep: Float32Array }[] = []
  private postGates: number[] = []
  /** The photo finish's bare view: 0 every gate as ever; 1 every gate's posts gone but the finish's; 2 all gone. */
  private bare = 0
  /** The edge pylons in the bare view, posts and lit tips: a tip, blooming, stood at a rival's crossing beside the gate;
   *  a head-on camera stood inside a post (CIRCUIT). */
  private pyHidden(): boolean { return this.bare !== 0 }
  private bareHides(k: number): boolean { return this.bare === 2 || (this.bare === 1 && !this.postGates.includes(k)) }
  /** The photo finish's camera on the line looks along it with a long lens: other gates' 140 m posts, kilometres off,
   *  stood behind the crossing (CANYON: a black slab behind a rival); and a craft crossing at or beside the gate's edge
   *  went behind the finish's own far post. Their glowing pillars too. */
  gatesBare(mode: number): void {
    if (this.bare === mode) return
    this.bare = mode
    const K = this.cps.length
    for (const S of this.postSets) {
      const A = S.im.instanceMatrix.array as Float32Array, n = S.per * 16
      for (let k = 0; k < K; k++) { const o = k * n; if (this.bareHides(k)) A.fill(0, o, o + n); else A.set(S.keep.subarray(o, o + n), o) }
      S.im.instanceMatrix.needsUpdate = true
    }
    // (A loop of laps shows only its lap's gates: redone at the next update.)
    this.gateShownFor = Number.NaN
    for (const im of this.pyMeshes) im.visible = im.count > 0 && !this.pyHidden()
  }
  /** A point d metres back along the line from index i, and the line's direction there: [x, z, tx, tz]. */
  back(i: number, d: number): [number, number, number, number] {
    let k = Math.max(0, Math.min(this.n - 1, i)), left = d
    while (k > 0) {
      const dx = this.px[k] - this.px[k - 1], dz = this.pz[k] - this.pz[k - 1], l = Math.hypot(dx, dz)
      if (l >= left) { const u = left / (l || 1); const [tx, tz] = this.tangent(k); return [this.px[k] - dx * u, this.pz[k] - dz * u, tx, tz] }
      left -= l; k--
    }
    const [tx, tz] = this.tangent(0)
    return [this.px[0], this.pz[0], tx, tz]
  }
  private gateSets: { im: THREE.InstancedMesh; per: number; all: Float32Array }[] = []
  private gateShownFor = -2
  /** The pylons and their lit tips, every one's matrix (the meshes draw only a window of them: see cullTo). */
  private pyAll: Float32Array | null = null
  private pyIdx: Int32Array | null = null
  private pyMeshes: THREE.InstancedMesh[] = []
  private pyWin = [-1, -1]
  /** CINDER's edge posts, kept whole and drawn in a window round you (cullTo): all 4,118, drawn uncull every frame, were
   *  76 ms of LOW's ~210 ms frame on SwiftShader — the course's whole cost on the other worlds is 5–11 ms. */
  private mk: { mesh: THREE.InstancedMesh; all: Float32Array; col: Float32Array; idx: Int32Array; win: [number, number] } | null = null
  private readonly towerLights!: THREE.InstancedMesh
  private readonly curtain!: THREE.Mesh
  private readonly curtainMat!: THREE.ShaderMaterial
  /** The drawn height of the view in pixels (main.ts, each frame): the pillars keep ~2 px wide however far. */
  readonly viewH = { value: 720 }
  /** The next gate's curtain, how much (main.ts: 0 in AVALANCHE's intro shot, the camera in front of the grid looking
   *  back through the START gate — its curtain face-on, its glowing crossbar edge-on across the whole picture, and their
   *  bloom washed it all out). Below 1% the crossbars go too. */
  curtainK = 1
  private readonly padMat!: THREE.ShaderMaterial
  /** Two light pillars into the sky over the next gate: visible from kilometres away. */
  private readonly pillars: THREE.Mesh[] = []
  private readonly pillarMat!: THREE.ShaderMaterial
  private readonly pillarMat2!: THREE.ShaderMaterial
  private readonly col = new THREE.Color()

  constructor(def: CourseDef = SPRINT) {
    this.def = def
    this.gateHalf = def.gateHalf ?? GATE_HALF
    this.gateTall = def.gateTall ?? 1
    // A 3 km run-up holds the grid; a 6 km run-off past the finish.
    // (An ORBIT race's grid stands kilometres back, its rows 700 m apart: 25 km of run-up, 30 of run-off.)
    const RUNUP = def.air ? 25000 : 3000, RACE = def.km * 1000, RUNOFF = def.air ? 30000 : def.runoff ?? 6000
    const raw: [number, number][] = []
    /** (An ORBIT race: each raw point's lap fraction, unwrapped — its height comes from it.) */
    const rawU: number[] = []
    // A loop: the path from a little before u = 0 (the grid) round past u = 1 (the run-off carries on
    // into the first bends). An open course: x(z) from the run-up to the run-off.
    let rawStart = 0
    if (def.loop) {
      const f = def.loop, laps = def.laps ?? 1, u0 = -RUNUP / RACE, u1 = laps + RUNOFF / RACE
      // (Every 5 m for the ground's tight bends; an ORBIT race's lap is 1,400 km of gentle curve: every 50.)
      const N = Math.ceil((RACE * laps + RUNUP + RUNOFF) / (def.air ? 50 : 5))
      for (let i = 0; i <= N; i++) {
        const u = u0 + ((u1 - u0) * i) / N
        if (u < 0) rawStart = i + 1
        raw.push(f(((u % 1) + 1) % 1))
        rawU.push(u)
      }
    } else for (let z = -RUNUP; z <= RACE + RUNOFF; z += 5) raw.push([def.xAt!(z), z])
    const M = raw.length
    let total = 0
    const seg: number[] = []
    for (let i = 0; i < M - 1; i++) {
      const d = hyp(raw[i + 1][0] - raw[i][0], raw[i + 1][1] - raw[i][1])
      seg.push(d)
      total += d
    }
    const n = Math.floor(total / STEP)
    this.n = n
    this.length = n * STEP
    this.px = new Float64Array(n)
    this.pz = new Float64Array(n)
    const pu = def.air && def.loop ? new Float64Array(n) : null
    let acc = 0, j = 0
    for (let k = 0; k < n; k++) {
      const target = k * STEP
      while (j < M - 2 && acc + seg[j] < target) { acc += seg[j]; j++ }
      const u = Math.min(1, (target - acc) / seg[j])
      const p = raw[j], q = raw[j + 1]
      this.px[k] = p[0] + (q[0] - p[0]) * u
      this.pz[k] = p[1] + (q[1] - p[1]) * u
      if (pu) pu[k] = rawU[j] + (rawU[j + 1] - rawU[j]) * u
    }
    if (def.air) {
      const py = new Float64Array(n), A = def.air.alt
      // (With x and z: RE-ENTRY's line low down is its height over the ground.)
      for (let k = 0; k < n; k++) py[k] = A(pu ? ((pu[k] % 1) + 1) % 1 : Math.min(1, Math.max(0, this.pz[k] / RACE)), this.px[k], this.pz[k])
      this.py = py
      this.ringR = def.air.ringR ?? 2500
    }
    // Arc-length index of a distance (m) from the start line.
    let startI = 0
    if (def.loop) {
      let a0 = 0
      for (let i = 0; i < rawStart - 1; i++) a0 += seg[i]
      startI = Math.round(a0 / STEP)
    } else while (startI < n - 1 && this.pz[startI] < 0) startI++
    this.startI = startI
    const at = (m: number) => Math.min(n - 1, startI + Math.round(m / STEP))
    // The race distance along the line (not z): find the finish by walking the arc. (A loop: one lap,
    // the finish back on the start line.)
    let lapLen = 0
    if (def.loop) { let [px0, pz0] = def.loop(0); for (let i = 1; i <= 8000; i++) { const [x, z] = def.loop(i / 8000); lapLen += hyp(x - px0, z - pz0); px0 = x; pz0 = z } }
    const finishI = Math.min(n - 1, startI + Math.round((def.loop ? lapLen * (def.laps ?? 1) : RACE * 1.02) / STEP))
    this.finishI = finishI
    const raceLen = (finishI - startI) * STEP

    // Gates: the start, one every ~5 km, the finish.
    const K0 = Math.round(raceLen / def.gateEvery) + 1
    /** Gates in a tight bend (CourseDef.bendWide). */
    const bendGates = new Set<number>()
    let gi: number[] = []
    for (let k = 0; k < K0; k++) gi.push(k === K0 - 1 ? finishI : startI + Math.round((k * raceLen) / (K0 - 1) / STEP))
    if (def.gatesAt) gi = [startI, ...def.gatesAt.map((m) => at(m)).filter((i) => i > startI && i < finishI), finishI]
    // The tight turns of a loop each get three gates through them — entry, apex, exit — so the
    // bend is laid out in front of you; the regular gates near them stand aside.
    if (def.loop) {
      const tightR = def.tightR ?? 1400
      bendGates.clear()
      const W = 8
      const radiusAt = (i: number) => {
        const [ax, az] = this.tangent(i - W), [bx, bz] = this.tangent(i + W)
        const dh = Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz))
        return dh > 1e-6 ? (2 * W * STEP) / dh : Infinity
      }
      // Each tight stretch as a whole (a stadium's end is one long constant-radius arc): its three
      // gates spread round it — 15%, the middle, 85% — so they mark the outside of the whole bend.
      // (Taking the first point under the limit as the "apex" bunched them at the entry.)
      const runs: [number, number][] = []
      let s0 = -1
      for (let i = startI + 60; i < finishI - 60; i++) {
        const tight = radiusAt(i) < tightR
        if (tight && s0 < 0) s0 = i
        if (!tight && s0 >= 0) { if (i - s0 > 4) runs.push([s0, i - 1]); s0 = -1 }
      }
      if (s0 >= 0) runs.push([s0, finishI - 61])
      for (const [r0, r1] of runs) {
        const len = r1 - r0
        const g3 = [r0 + Math.round(len * 0.15), Math.round((r0 + r1) / 2), r1 - Math.round(len * 0.15)]
        for (const g of g3) bendGates.add(g)
        gi = gi.filter((i, k) => k === 0 || i === finishI || i < r0 - 1500 / STEP || i > r1 + 1500 / STEP)
        gi.push(...g3)
      }
      gi.sort((a, b) => a - b)
    }
    // A mountain's serac steps: no gate where you come down off one (from the lip to ~11 km on — you land kilometres
    // on, off the line's bends, and missed it); one just before each lip instead, where everyone is lined up.
    if (def.mountain?.lips) {
      const lips = def.mountain.lips
      gi = gi.filter((i, k) => k === 0 || i === finishI || !lips.some((L) => this.pz[i] > L - 900 && this.pz[i] < L + 11000))
      for (const L of lips) { let i = startI; while (i < finishI && this.pz[i] < L - 1200) i++; gi.push(i) }
      gi.sort((a, b) => a - b)
    }
    const K = gi.length
    for (const i of gi) {
      const [tx, tz] = this.tangent(i)
      const ringAt = def.air?.ringAt
      const off = def.gateOff?.find(([oz]) => Math.abs(this.pz[i] - oz) < 1500)
      if (off) { this.cps.push({ x: this.px[i] + tz * off[1], z: this.pz[i] - tx * off[1], tx, tz, i, y: this.py ? this.py[i] : 0, half: off[2] }); continue }
      const climb = ringAt && this.py ? (() => { const a = Math.max(0, i - 12), b = Math.min(this.py!.length - 1, i + 12); return (this.py![b] - this.py![a]) / Math.max(1, Math.hypot(this.px[b] - this.px[a], this.pz[b] - this.pz[a])) })() : undefined
      this.cps.push({ x: this.px[i], z: this.pz[i], tx, tz, i, y: this.py ? this.py[i] : 0, climb, half: ringAt ? ringAt(Math.min(1, Math.max(0, this.pz[i] / RACE)), this.px[i], this.pz[i]) : Math.max(this.gateHalf * (bendGates.has(i) ? def.bendWide ?? 1 : 1), ...(def.wideGates ?? []).map(([wz, wh]) => (Math.abs(this.pz[i] - wz) < 1500 ? wh : 0))) })
    }

    // Jumps: big mounds on the line, a few beside it (a choice of line); a few runs of whoops.
    // (An ORBIT race has none of the ground's things: no mounds, pads or spires.)
    const mounds: number[] = []
    const clear = (i: number) => i > startI + 75 && i < finishI - 50 && !def.air
    def.jumps.forEach((f, k) => {
      const i = at(f * raceLen)
      if (!clear(i)) return
      const [tx, tz] = this.tangent(i)
      const off = k % 3 === 1 ? 110 : k % 3 === 2 ? -110 : 0
      const h = (26 + (k % 4) * 4) * (def.rampH ?? 1), rr = (125 + (k % 3) * 20) * (def.rampR ?? 1)
      const o = def.jumpLat ? def.jumpLat[k] ?? 0 : def.rampHalf ? (k % 2 ? 125 : -125) : off
      const row = def.jumpRow ?? 1
      for (let j = 0; j < row; j++) {
        const oj = o + (j - (row - 1) / 2) * rr
        mounds.push(this.px[i] + tz * oj, this.pz[i] - tx * oj, row > 1 ? h / 1.77 : h, rr)
        if (def.jumpDrop) { const [dh, dr, da] = def.jumpDrop; mounds.push(this.px[i] + tz * oj + tx * da, this.pz[i] - tx * oj + tz * da, -dh / (row > 1 ? 1.15 : 1), dr) }
      }
    })
    for (const f of def.whoops) {
      for (let w = 0; w < 4; w++) {
        const i = at(f * raceLen) + w * 8
        if (clear(i)) mounds.push(this.px[i], this.pz[i], 7, 90)
      }
    }
    setMounds(mounds)
    this.mounds = mounds

    // (THE CROSSING: where the course puts them — on its side routes.)
    for (const [m, lat] of def.padsAt ?? []) {
      const i = at(m), [tx, tz] = this.tangent(i)
      this.pads.push({ x: this.px[i] - tz * lat, z: this.pz[i] + tx * lat, tx, tz })
    }
    // Boost pads, every ~9 km, alternating sides.
    for (let k = 0, m = 4000; !def.air && !def.padsAt && m < raceLen - 3000; k++, m += def.padEvery + ((k * 2711) % 2000)) {
      const i = at(m)
      const off = k % 3 === 0 ? 0 : k % 3 === 1 ? 70 : -70
      const [tx, tz] = this.tangent(i)
      this.pads.push({ x: this.px[i] + tz * off, z: this.pz[i] - tx * off, tx, tz })
    }

    // Rock spires: on and beside the line, every 0.8–2 km, to weave through at speed. Never at a gate,
    // a pad or a jump, nor in the first 4 km.
    {
      let seed = def.seed
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
      let i = startI + Math.round(4000 / STEP)
      while (!def.air && i < finishI - 40) {
        const gap = def.spireGap(this.pz[i] / 1000)
        if (!gap) { i += Math.round(500 / STEP); continue }
        i += Math.round((gap[0] + rnd() * (gap[1] - gap[0])) / STEP)
        if (i >= finishI - 40) break
        const lat = (rnd() * 2 - 1) * 170
        const [tx, tz] = this.tangent(i)
        const x = this.px[i] - tz * lat, z = this.pz[i] + tx * lat
        // (A mountain's are seracs: broad blocks of glacier ice, 230–370 m tall and about as wide — src/icefall.ts. As
        //  spires 70–180 m they were lost against kilometre walls ("the icefall needs real ice", the terrain critic);
        //  as 90 m-wide towers 370 m tall, they read as chimneys.)
        const big = !!def.mountain
        const r = big ? 85 + rnd() * 45 : 18 + rnd() * 22
        if (this.cps.some((c) => hyp(c.x - x, c.z - z) < 500)) continue
        if (this.pads.some((p) => hyp(p.x - x, p.z - z) < 400)) continue
        let nearMound = false
        for (let m = 0; m < mounds.length; m += 4) if (hyp(mounds[m] - x, mounds[m + 1] - z) < mounds[m + 3] * 1.6 + 80) nearMound = true
        if (nearMound) continue
        // (Full height: these are the intentional obstacles — they are meant to look dangerous. Only the
        // decorative spires and poles near the track are kept short.)
        this.rocks.push({ x, z, r, h: big ? 230 + rnd() * 140 : 70 + rnd() * 110, i, lat })
        // Now and then a rock gate: a second spire across the line, leaving a slot to thread.
        if (rnd() < def.rockGateP && Math.abs(lat) < 120) {
          const gap = 120 + rnd() * 60
          const lat2 = lat + (lat > 0 ? -1 : 1) * (gap + r * 2)
          const r2 = big ? 70 + rnd() * 30 : 18 + rnd() * 16
          this.rocks.push({ x: this.px[i] - tz * lat2, z: this.pz[i] + tx * lat2, r: r2, h: big ? 200 + rnd() * 120 : 80 + rnd() * 100, i, lat: lat2 })
        }
      }
    }
    this.curv = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      const [ax, az] = this.tangent(Math.max(0, i - 3)), [bx, bz] = this.tangent(Math.min(n - 1, i + 3))
      this.curv[i] = Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz)) / (6 * STEP)
    }
    // (The z range measured, not taken from the ends: a loop doubles back — its box was 1 km deep and
    // the mesa clearance never looked at most of it.)
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
    for (let i = 0; i < n; i++) { x0 = Math.min(x0, this.px[i]); x1 = Math.max(x1, this.px[i]); z0 = Math.min(z0, this.pz[i]); z1 = Math.max(z1, this.pz[i]) }
    this.box = { x0, x1, z0, z1 }
    // (An ORBIT race: its gates and the rest are drawn by src/airtrack.ts — none of the ground's.)
    if (def.air) return

    // ── gates ──
    // (RED MESA's towers lit as well as mirroring: near-black at 0.8 metal, their faces away from the sun were flat black
    //  slabs — round 4's art critic, the wide and front views.)
    // (Its shaded faces stone-grey, not charcoal: no sky light reaches a tower's back but its emissive, and at 0x2a2622 it
    //  stood as 'a flat pure-black slab' against the haze from a camera looking back down the course — round 10's critic,
    //  as round 8's. Flipped frame to frame on one shot: brown-grey desert stone at 0x6a5f54; between the two here.)
    const dark = new THREE.MeshStandardMaterial({ color: 0x6e6b66, roughness: 0.5, metalness: 0.2, emissive: 0x5a5048 })
    // (Polar night: no warm desert bounce for metal to mirror — it went pure black. Painted, sky-lit.)
    if (BIOME !== 'desert') { dark.color.set(0x9aa6be); dark.metalness = 0; dark.roughness = 0.55; dark.emissive.set(0x23324c) }
    // (Each world's own stone, not polar night's blue-grey everywhere: by LOST CITY's vine-hung arches the post read as 'a plain
    //  blue box', on FAULTLINE's basalt 'a bare grey box — placeholder geometry', round 21's art critic.)
    if (BIOME === 'jungle') { dark.color.set(0x8c947e); dark.emissive.set(0x26301f) }
    if (BIOME === 'lava') { dark.color.set(0x6a5c54); dark.emissive.set(0x3a2218) }
    patchStandard(dark)
    // Panels: a seam every 9 m up the towers and each course of panels its own shade — 'every post still an untextured
    // box', the blind critic. Faded where the seams would alias. Its own program key: the other patched things keep theirs.
    {
      const obc = dark.onBeforeCompile.bind(dark), key = dark.customProgramCacheKey.bind(dark)
      dark.customProgramCacheKey = () => key() + '-gate'
      dark.onBeforeCompile = (sh, r) => {
        obc(sh, r)
        sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        {
          float gy = vFogW.y / 9.0, gb = floor(gy);
          float gAA = 1.0 - smoothstep(0.12, 0.35, fwidth(gy));
          float gs = smoothstep(0.43, 0.5, abs(fract(gy) - 0.5));
          float gt = fract(sin(gb * 91.7 + 13.1) * 43758.5453);
          diffuseColor.rgb *= mix(1.0, (1.0 - 0.32 * gs) * (0.93 + 0.14 * gt), gAA);
        }`)
      }
    }
    // Square towers (faces along the track), a lit strip pair on each inner face.
    // (A plinth and a step at the foot, a cap and a crown over the beam: bare 11 m boxes read as 'grey sticks with no base,
    //  caps or lamps — unfinished', the blind critics, rounds 15 and 16. The strips on the inner faces (13–135 m) clear both.)
    const box = (w: number, h: number, y0: number) => new THREE.BoxGeometry(w, h, w).translate(0, y0 + h / 2, 0)
    // (A skirt 12 m further down under the plinth: on a riverbank the terrain's grid, interpolating between its vertices,
    //  lay metres under the true ground at the tower and its foot hung in the air — RIVER RUN's 'flat slab floating over
    //  the ground', the critics. Out of sight wherever the ground is where it should be.)
    const towerGeo = mergeGeometries([box(11, 140, 0), box(15, 8, 0), box(13, 2, 8), box(14.5, 5, 138), box(9, 3, 143), box(15, 12, -12)])!
    const towers = new THREE.InstancedMesh(towerGeo, dark, K * 2)
    const lightGeo = new THREE.BoxGeometry(0.8, 122, 2.2)
    lightGeo.translate(0, 74, 0)
    this.towerLights = new THREE.InstancedMesh(lightGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), K * 4)
    const beamGeo = new THREE.BoxGeometry(this.gateHalf * 2 + 11, 5, 2.5)
    this.beamMesh = new THREE.InstancedMesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), K)
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3()
    const sTall = new THREE.Vector3(this.gateTall, this.gateTall, this.gateTall)
    const Y = new THREE.Vector3(0, 1, 0)
    for (let k = 0; k < K; k++) {
      const c = this.cps[k]
      const yaw = Math.atan2(c.tx, c.tz)
      q.setFromAxisAngle(Y, yaw)
      let hmax = -1e9
      for (const side of [-1, 1]) {
        // Normal to the right: (tz, -tx).
        const x = c.x + c.tz * c.half * side, z = c.z - c.tx * c.half * side
        const g = groundH(x, z)
        hmax = Math.max(hmax, g)
        towers.setMatrixAt(k * 2 + (side > 0 ? 1 : 0), m.compose(v.set(x, g - 4, z), q, sTall))
        for (const off of [-2.8, 2.8]) {
          // On the face toward the track: −side along the normal (tz, −tx).
          const lx = x + c.tx * off * this.gateTall - c.tz * 5.7 * side * this.gateTall, lz = z + c.tz * off * this.gateTall + c.tx * 5.7 * side * this.gateTall
          this.towerLights.setMatrixAt(k * 4 + (side > 0 ? 2 : 0) + (off > 0 ? 1 : 0), m.compose(v.set(lx, g - 4, lz), q, sTall))
        }
      }
      this.beamMesh.setMatrixAt(k, m.compose(v.set(c.x, hmax + 132 * this.gateTall, c.z), q, s.set((c.half * 2 + 11) / (this.gateHalf * 2 + 11), this.gateTall, this.gateTall)))
      s.set(1, 1, 1)
    }
    // (The beams and strips are light: no shadow. The long stripes across the course at a low sun are the towers' own.)
    this.towerLights.userData.noCast = true; this.beamMesh.userData.noCast = true
    for (const im of [towers, this.towerLights, this.beamMesh]) { im.frustumCulled = false; this.group.add(im) }
    // (A loop's start gate stands where its finish does: both.)
    const fc = this.cps[K - 1]
    this.postGates = this.cps.map((_, k) => k).filter((k) => Math.hypot(this.cps[k].x - fc.x, this.cps[k].z - fc.z) < 5)
    this.postSets = [[towers, 2], [this.towerLights, 4]].map(([im, per]) => {
      const I = im as THREE.InstancedMesh, P = per as number
      return { im: I, per: P, keep: Float32Array.from(I.instanceMatrix.array as Float32Array) }
    })
    // A loop of more than one lap: its gates are spaced over every lap, so lap 2's stood in lap 1's way, between your own
    // (EJECTA's art critic, round 3). Each gate's lap and its instances' matrices, kept: update() shows the lap you are on.
    if (def.loop && (def.laps ?? 1) > 1) {
      const lapI = (this.finishI - this.startI) / (def.laps ?? 1)
      this.gateLap = Int32Array.from(this.cps.map((c) => Math.min((def.laps ?? 1) - 1, Math.max(0, Math.floor((c.i - this.startI) / lapI - 1e-6)))))
      this.gateSets = [[towers, 2], [this.towerLights, 4], [this.beamMesh, 1]].map(([im, per]) => ({ im: im as THREE.InstancedMesh, per: per as number, all: Float32Array.from((im as THREE.InstancedMesh).instanceMatrix.array as Float32Array) }))
    }

    // The next gate's holographic curtain: you see that you fly through it.
    this.curtainMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, // (additive, alpha left alone: as AdditiveBlending it wrote alpha 1 into BLACK ICE's mirror target and drew a black box there — the art critic, round 3)
      uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(0.2, 1.4, 2.0) }, uA: { value: 1 }, uFrameFix: { value: 1 } },
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform vec3 uColor; uniform float uA; uniform float uFrameFix; varying vec2 vUv; varying vec3 vW;
        void main() {
          // Mostly see-through: thin scan lines and a bright frame read from kilometres away, and the
          // whole curtain fades out as you close in, so whatever stands behind the gate shows early.
          float scan = smoothstep(0.82, 1.0, sin(vUv.y * 70.0 - uTime * 6.0));
          float edge = smoothstep(0.0, 0.04, vUv.x) * (1.0 - smoothstep(0.96, 1.0, vUv.x));
          float bottom = smoothstep(0.0, 0.25, vUv.y);
          // (The right edge's term was inverted — 1 everywhere but the last 1% — so from the start every curtain was a flat
          //  half-strength panel with no right edge. The panel stays, as a fill of its own: three blind critic rounds picked it
          //  over the bare frame and over a dimming glass at mid range — 'the fill is what makes a gate read'. uFrameFix: tests.)
          float frame = max(1.0 - smoothstep(0.0, 0.01, vUv.x), mix(1.0 - smoothstep(0.99, 1.0, vUv.x), smoothstep(0.99, 1.0, vUv.x), uFrameFix));
          float d = length(vW - cameraPosition);
          float near = smoothstep(350.0, 1500.0, d);
          // The fill: the finish's louder uA on the frame only (on the fill too, over a bright sky it whitened into a wall — 'an
          // opaque cream slab'), and gone past 2.5–6 km, where the opening is a few pixels ('a floating cyan box', round 7).
          // (Fading out up its height: the plane is 128 m tall under posts that reach the sky, and its even fill ended in a
          //  hard top edge — 'an opaque cyan slab filling the bottom of the gate', 'a window onto a different scene', round
          //  14's art critic. Rising from the ground it reads as light, not a box; the fill itself stays — three blind rounds
          //  picked it over the bare frame.)
          float fill = 0.5 * uFrameFix * (1.0 - smoothstep(2500.0, 6000.0, d)) * min(uA, 1.0) * (1.0 - smoothstep(0.25, 0.95, vUv.y));
          gl_FragColor = vec4(uColor * ((0.035 * scan * edge * bottom + frame * 0.5) * uA + fill) * near, 1.0);
        }`,
    })
    this.curtain = new THREE.Mesh(new THREE.PlaneGeometry(this.gateHalf * 2, 128), this.curtainMat)
    this.curtain.frustumCulled = false
    this.group.add(this.curtain)

    this.pillarMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, // (additive, alpha left alone: as AdditiveBlending it wrote alpha 1 into BLACK ICE's mirror target and drew a black box there — the art critic, round 3)
      uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(0.2, 1.4, 2.0) }, uViewH: this.viewH },
      // (Never thinner than ~1.8 pixels, dimmed as it widens: far off a 14 m pillar is under a pixel wide, and without
      //  MSAA — LOW, MEDIUM — it broke into dashes that crawled as you moved.)
      vertexShader: /* glsl */ `
        uniform float uViewH;
        varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vWp; varying float vDim;
        void main(){
          vUv = uv;
          vec3 ax = (modelMatrix * vec4(0.0, position.y, 0.0, 1.0)).xyz;
          float R = 7.0 * length(modelMatrix[0].xyz), d = length(ax - cameraPosition);
          float k = max(1.0, 0.9 * d * 2.0 / (projectionMatrix[1][1] * uViewH) / R);
          vDim = 1.0 / k;
          vec3 lp = vec3(position.x * k, position.y, position.z * k);
          vWp = (modelMatrix * vec4(lp, 1.0)).xyz;
          vec4 mv = modelViewMatrix * vec4(lp, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform vec3 uColor; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vWp; varying float vDim;
        void main() {
          float core = pow(abs(dot(vN, vV)), 2.0) * vDim;
          float up = pow(clamp(1.0 - vUv.y, 0.0, 1.0), 1.4);
          float pulse = 0.8 + 0.2 * sin(uTime * 5.0 - vUv.y * 30.0);
          // (Gone as you close in: at a few hundred metres the 2.4 km pillars slashed across the screen.)
          float nearP = smoothstep(140.0, 520.0, length(vWp.xz - cameraPosition.xz));
          gl_FragColor = vec4(uColor * core * up * pulse * 1.3 * nearP, 1.0);
        }`,
    })
    const pillarGeo = new THREE.CylinderGeometry(7, 7, 2400, 16, 1, true)
    pillarGeo.translate(0, 1200, 0)
    // The gate after next: thinner, fainter pillars (you see the next turn coming).
    this.pillarMat2 = this.pillarMat.clone()
    this.pillarMat2.uniforms.uViewH = this.viewH // (clone copies uniforms: the shared one, not a copy)
    this.pillarMat2.uniforms.uColor.value = new THREE.Color(0.05, 0.35, 0.5)
    for (let j = 0; j < 4; j++) {
      const p = new THREE.Mesh(pillarGeo, j < 2 ? this.pillarMat : this.pillarMat2)
      if (j >= 2) p.scale.set(0.55, 0.75, 0.55)
      p.frustumCulled = false
      p.renderOrder = 6
      this.pillars.push(p)
      this.group.add(p)
    }

    // ── pylons along both edges ──
    const pylonEvery = 8 // × 40 m
    const nPy = Math.ceil(n / pylonEvery) * 2
    const pyGeo = new THREE.CylinderGeometry(0.5, 0.9, 7, 6)
    pyGeo.translate(0, 3.5, 0)
    // The tip a lamp: a glowing lens between a dark cap and base, the lens brighter by the area it lost (the same light far
    // off). (A plain lit box, dimmed near the camera below, passed as a flat grey cube on a post — "a placeholder", round
    // 6's art critic, POLAR SHELF.)
    const tipPart = (w: number, h: number, y: number, k: number) => {
      const b = new THREE.BoxGeometry(w, h, w).translate(0, y, 0)
      b.setAttribute('color', new THREE.Float32BufferAttribute(new Array(b.attributes.position.count * 3).fill(k), 3))
      return b
    }
    const pyTip = mergeGeometries([tipPart(1.4, 0.2, 6.9, 0.05), tipPart(1.15, 1.05, 7.525, 1.85), tipPart(1.5, 0.35, 8.225, 0.05)])!
    const pylons = new THREE.InstancedMesh(pyGeo, dark, nPy)
    // (Dimmed as one comes within ~160 m of the camera: 4–5× white for reading the edges kilometres off, passed at 19 m a
    //  1.4 × 1.6 m tip filled ~100 px and bloomed into a one-frame white flash across a third of the screen on afterburner
    //  runs — BLACK ICE's art critic, round 5. Every course.)
    // (Its near floor raised by the light the lens lost: 0.12 left it flat paper white, "not switched on" — the blind critic.)
    const tipMat = nearDim(new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true }), 25, 160, 0.2)
    const tips = new THREE.InstancedMesh(pyTip, tipMat, nPy)
    let pi = 0
    for (let i = 0; i < n; i += pylonEvery) {
      const [tx, tz] = this.tangent(i)
      // (THE CROSSING: none where its routes part — every side route crossed the line's rows at a shallow angle twice a
      //  split, a pylon's lit box filling a quarter of the screen — the art critic, round 2.)
      if (this.def.routeLane) { const s0 = crSectorAt(this.pz[i]); if (s0 >= 0 && crSpread(s0, this.pz[i]) > 0.02) continue }
      for (const side of [-1, 1]) {
        const edge = Math.min(this.gateHalf - 10, 250 + Math.max(0, this.gateHalf - 260))
        const x = this.px[i] + tz * edge * side, z = this.pz[i] - tx * edge * side
        m.compose(v.set(x, groundH(x, z) - 0.3, z), q.identity(), s)
        pylons.setMatrixAt(pi, m)
        tips.setMatrixAt(pi, m)
        // Orange on the outside of each turn's left, white on the right: you read the edges.
        tips.setColorAt(pi, this.col.setRGB(side < 0 ? 5 : 4, side < 0 ? 1.4 : 4, side < 0 ? 0.3 : 4.5).multiplyScalar(STORM ? 0.4 : BLACKI ? 0.5 : 1))
        pi++
      }
    }
    tips.userData.noCast = true
    for (const im of [pylons, tips]) { im.frustumCulled = false; im.count = pi; this.group.add(im) }
    // (Every pylon's matrix kept; only those near you drawn — cullTo. All 1,182 of FROSTLINE's were drawn every
    //  frame, in the view and again in the map: on a weak GPU a tenth of the frame, for posts 7 m tall that are
    //  sub-pixel past a few km.)
    this.pyAll = Float32Array.from((pylons.instanceMatrix.array as Float32Array).subarray(0, pi * 16))
    this.pyIdx = new Int32Array(pi)
    { let k = 0; for (let i = 0; i < n; i += pylonEvery) { this.pyIdx[k++] = i; this.pyIdx[k++] = i } }
    this.pyCol = Float32Array.from((tips.instanceColor!.array as Float32Array).subarray(0, pi * 3))
    this.pyMeshes = [pylons, tips]
    // CINDER: the route's edges were lost on its dark ash floor in the haze (pylons every 320 m read as
    // a few specks). Low glowing markers every 80 m along both edges — amber left, white right, like the
    // pylon tips — so the edges stream past.
    if (BIOME === 'lava') {
      const every = 2, nm = Math.ceil(n / every) * 2
      // (Posts 5 m tall: the edges are 330 m to each side — flat markers vanished into the horizon line.)
      // (Dimmed near the camera and held under the bloom's threshold within ~150 m: crossed by a line off the corridor, the
      //  edge glow washed the screen white — EJECTA's art critic, round 3.)
      // (Dissolving as they come near, not dimmed: dark and unshaded, a dimmed marker took the haze's colour — flat grey-lavender
      //  panels floating over the track at ~40 m, EJECTA 23 s, the perf pass's frames, 2026-12-11.)
      const mk = new THREE.InstancedMesh(new THREE.BoxGeometry(2.4, 5, 2.4).translate(0, 2.5, 0), nearDim(new THREE.MeshBasicMaterial({ color: 0xffffff }), 60, 260, 1, true, true), nm)
      let mi = 0
      for (let i = 0; i < n; i += every) {
        const [tx, tz] = this.tangent(i)
        for (const side of [-1, 1]) {
          const edge = Math.min(this.gateHalf - 10, 250 + Math.max(0, this.gateHalf - 260))
          const x = this.px[i] + tz * edge * side, z = this.pz[i] - tx * edge * side
          q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(tx, tz))
          m.compose(v.set(x, groundH(x, z), z), q, s)
          mk.setMatrixAt(mi, m)
          mk.setColorAt(mi, this.col.setRGB(side < 0 ? 6 : 3.4, side < 0 ? 1.8 : 3.4, side < 0 ? 0.35 : 3.8))
          mi++
        }
      }
      q.identity()
      mk.count = mi; mk.frustumCulled = false; this.group.add(mk)
      const idx = new Int32Array(mi)
      { let k = 0; for (let i = 0; i < n; i += every) { idx[k++] = i; idx[k++] = i } }
      this.mk = { mesh: mk, all: Float32Array.from((mk.instanceMatrix.array as Float32Array).subarray(0, mi * 16)), col: Float32Array.from((mk.instanceColor!.array as Float32Array).subarray(0, mi * 3)), idx, win: [-1, -1] }
      // And a glowing line along each edge on the ground: at racing height the edges are 330 m off to the
      // sides and only show far ahead, near the horizon — lines converging there read; posts were dots.
      for (const side of [-1, 1]) {
        const pos: number[] = [], idx: number[] = []
        const edge = Math.min(this.gateHalf - 10, 250 + Math.max(0, this.gateHalf - 260))
        for (let i = 0; i < n; i += 2) {
          const [tx, tz] = this.tangent(i)
          for (const w of [-2.5, 2.5]) {
            const o = edge * side + w
            const x = this.px[i] + tz * o, z = this.pz[i] - tx * o
            pos.push(x, groundH(x, z) + 0.35, z)
          }
          const k = pos.length / 3 - 2
          if (i > 0) idx.push(k - 2, k, k - 1, k - 1, k, k + 1)
        }
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
        g.setIndex(idx)
        // (As the markers; laid over the ground with an offset, depth-write off: on LOW the coarse ground cut it into a white
        //  staircase.)
        const line = new THREE.Mesh(g, nearDim(new THREE.MeshBasicMaterial({ color: side < 0 ? new THREE.Color(4, 1.2, 0.25) : new THREE.Color(2.6, 2.6, 3), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, depthWrite: false }), 40, 400, 0.06, true))
        line.frustumCulled = false
        this.group.add(line)
      }
    }

    // ── route ribbons ──
    // Two glowing lines on the ground at the edges (amber left, white right, like the pylon tips) and
    // dashes down the middle: where the course goes reads at a glance, and the dashes stream past.
    // (On by default: the desert courses had none, and their route showed only on the minimap.)
    // (The painted road is off: the course is ground worn by racing — see wearTexture.)
    if (ROAD_SURFACE && def.ribbons !== false) {
      const laps = def.laps ?? 1
      const i0 = def.loop ? Math.max(0, startI - 40) : 0
      const i1 = def.loop ? Math.min(n - 1, startI + Math.round((finishI - startI) / laps) + 40) : n - 1
      // THE ROAD: a racing surface laid on the ground the whole width between the gates — its own
      // material per world, lane lines running with you (lengthwise lines don't strobe at Mach 6),
      // glowing edges, chevrons pointing on every 300 m. (Before, the course was the same sand as
      // everything round it, a thin line at each edge: it never read as a road.)
      const COLS = 26, half = this.gateHalf - 6
      const pos: number[] = [], uv: number[] = [], idx: number[] = []
      let along = 0
      for (let i = i0; i <= i1; i++) {
        const [tx, tz] = this.tangent(i)
        for (let c = 0; c <= COLS; c++) {
          const u = c / COLS, l = (u * 2 - 1) * half
          const x = this.px[i] + tz * l, z = this.pz[i] - tx * l
          pos.push(x, groundH(x, z) + 0.3, z)
          uv.push(u, along)
        }
        if (i > i0) {
          const r0 = (i - i0 - 1) * (COLS + 1), r1 = (i - i0) * (COLS + 1)
          for (let c = 0; c < COLS; c++) idx.push(r0 + c, r1 + c, r0 + c + 1, r0 + c + 1, r1 + c, r1 + c + 1)
        }
        along += STEP
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
      g.setIndex(idx)
      // Per world: surface colour, its alpha over the ground, edge glow, lane-line colour.
      const RS: Record<string, [string, string, string, string]> = {
        desert: ['vec3(0.24, 0.13, 0.09)', '0.78', 'vec3(3.0, 1.1, 0.3)', 'vec3(0.95, 0.85, 0.7)'],
        ice: ['vec3(0.42, 0.56, 0.78)', '0.5', 'vec3(0.6, 1.9, 3.0)', 'vec3(0.85, 0.95, 1.0)'],
        lava: ['vec3(0.07, 0.06, 0.06)', '0.8', 'vec3(3.2, 0.9, 0.2)', 'vec3(1.0, 0.6, 0.25)'],
        forest: ['vec3(0.26, 0.24, 0.2)', '0.7', 'vec3(1.2, 2.4, 1.0)', 'vec3(0.95, 0.95, 0.88)'],
        jungle: ['vec3(0.12, 0.1, 0.07)', '0.72', 'vec3(1.0, 2.2, 1.3)', 'vec3(0.8, 0.9, 0.7)'],
      }
      const [rc, ra, eg, lc] = RS[BIOME] ?? RS.desert
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position,1.0); }',
        fragmentShader: /* glsl */ `
          varying vec2 vUv; varying vec3 vW;
          ${SKY_FOG_ONLY}
          float rh(vec2 p) { p = fract(p * vec2(0.1031, 0.103)); p += dot(p, p.yx + 33.3); return fract((p.x + p.y) * p.x); }
          void main() {
            float d = length(vW - cameraPosition);
            float aaW = clamp(d * 0.0016, 0.0, 1.0);           // lines widen with distance (no shimmer)
            float lat = (vUv.x * 2.0 - 1.0) * ${half.toFixed(1)}; // metres from the centre line
            float ax = abs(lat);
            // Surface: worn darker down the lanes, lighter between, a slow mottle so it isn't flat.
            vec3 c = ${rc};
            float n = rh(floor(vW.xz / 9.0)) * 0.5 + rh(floor(vW.xz / 37.0)) * 0.5;
            c *= 0.86 + 0.22 * n;
            c *= 1.0 - 0.18 * (1.0 - smoothstep(10.0, 40.0, abs(mod(lat + 30.0, 60.0) - 30.0)));
            float a = ${ra} * smoothstep(${half.toFixed(1)}, ${(half - 14).toFixed(1)}, ax);
            // Lane lines every 60 m (lengthwise), a double line at the centre.
            float lw = 0.35 + aaW * 2.5;
            float lane = 1.0 - smoothstep(lw, lw + 0.6, abs(mod(lat + 30.0, 60.0) - 30.0));
            lane *= step(14.0, ax);
            float ctr = 1.0 - smoothstep(lw, lw + 0.6, abs(ax - 1.6));
            // Dashes on the lane lines (long, 24 m in 40): rush past without strobing.
            lane *= step(fract(vUv.y / 40.0), 0.6);
            vec3 L = ${lc};
            c = mix(c, L, max(lane * 0.75, ctr * 0.9));
            a = max(a, max(lane, ctr) * 0.85 * step(ax, ${(half - 8).toFixed(1)}));
            // Chevrons every 300 m, pointing on.
            float cy = mod(vUv.y, 300.0);
            float chev = abs(cy - 10.0 - ax * 0.22) < 3.5 + aaW * 4.0 && ax < 110.0 ? 1.0 : 0.0;
            c = mix(c, L, chev * 0.55);
            a = max(a, chev * 0.6);
            // Glowing edges.
            float edge = 1.0 - smoothstep(0.0, 3.0 + aaW * 6.0, abs(ax - ${(half - 10).toFixed(1)}));
            vec3 col = c + ${eg} * edge * 0.55;
            a = max(a, edge * 0.9);
            float f = fogAmount(vW);
            a *= (1.0 - f) * (1.0 - smoothstep(4000.0, 9000.0, d));
            gl_FragColor = vec4(col, a);
          }`,
      })
      const mesh = new THREE.Mesh(g, mat)
      mesh.frustumCulled = false
      mesh.renderOrder = 1
      this.group.add(mesh)
    }

    // ── boost pads ──
    this.padMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, // (additive, alpha left alone: as AdditiveBlending it wrote alpha 1 into BLACK ICE's mirror target and drew a black box there — the art critic, round 3)
      uniforms: { uTime: { value: 0 } },
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position,1.0); }',
      fragmentShader: /* glsl */ `
        uniform float uTime; varying vec2 vUv; varying vec3 vW;
        ${SKY_FOG_ONLY}
        void main() {
          // Chevrons racing forward along the strip.
          float x = abs(vUv.x - 0.5) * 2.0;
          float ch = fract(vUv.y * 7.0 - x * 0.6 - uTime * 2.5);
          float band = smoothstep(0.0, 0.08, ch) * (1.0 - smoothstep(0.32, 0.4, ch));
          float edge = 1.0 - smoothstep(0.85, 1.0, x);
          float rim = smoothstep(0.86, 0.96, x) * (1.0 - smoothstep(0.96, 1.0, x));
          vec3 c = vec3(0.25, 1.4, 2.4) * (band * edge * 0.9 + rim * 0.8 + 0.06);
          c *= 1.0 - fogAmount(vW);
          gl_FragColor = vec4(c, 1.0);
        }`,
    })
    // (All the pads one mesh, one draw: each was its own, never culled — 15 draws a frame on greenway for one
    //  material whose vertices are already in the world. Audit, 2026-11-29.)
    if (this.pads.length) {
      const parts = this.pads.map((p) => this.padGeo(p))
      const mesh = new THREE.Mesh(mergeGeometries(parts), this.padMat)
      for (const g of parts) g.dispose()
      mesh.frustumCulled = false
      mesh.renderOrder = 1
      this.group.add(mesh)
    }
  }

  /**
   * Where races have worn the ground: R = packed, darker sand along the line (soft falloff over
   * ~250 m), G = scorch lanes (broken streaks from a thousand exhausts). Box = (minX, minZ, w, h).
   */
  /** The wear's frame: the course's box (margin 700 m), the texture's size and scale, and the line's arrays for drawWear. */
  private wearIn(size: number): WearIn {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
    for (let i = 0; i < this.n; i++) { x0 = Math.min(x0, this.px[i]); x1 = Math.max(x1, this.px[i]); z0 = Math.min(z0, this.pz[i]); z1 = Math.max(z1, this.pz[i]) }
    const m = 700
    x0 -= m; x1 += m; z0 -= m; z1 += m
    // (A weak machine's at half: a loop's box is near square — 8192² is ~256 MB of texture, 4096² a quarter.)
    // (Square texels where the course is narrow enough — CLOUD FOREST's are 10 m along and were 40 m across, and its scorched
    //  lanes, darkened hard in the cloud, came out as blocky dark rectangles with straight edges: the art critic, round 3 —
    //  but never wider than a quarter of the height: a loop's near-square box at 8192² would be ~256 MB.)
    const H = size, W = Math.max(64, Math.ceil(Math.min(((x1 - x0) / (z1 - z0)) * H, H / 4) / 4) * 4)
    const kx = W / (x1 - x0), kz = H / (z1 - z0)
    const tx = new Float32Array(this.n), tz = new Float32Array(this.n)
    for (let i = 0; i < this.n; i++) { const [a, b] = this.tangent(i); tx[i] = a; tz[i] = b }
    return { px: Float32Array.from(this.px), pz: Float32Array.from(this.pz), tx, tz, n: this.n, gateHalf: this.gateHalf, W, H, x0, z0, kx, kz }
  }
  private wearOut(img: HTMLCanvasElement | ImageBitmap, d: WearIn): { tex: THREE.Texture; box: THREE.Vector4 } {
    const tex = img instanceof HTMLCanvasElement ? new THREE.CanvasTexture(img) : new THREE.Texture(img)
    tex.flipY = false
    tex.colorSpace = THREE.NoColorSpace
    tex.anisotropy = 4
    tex.needsUpdate = true
    return { tex, box: new THREE.Vector4(d.x0, d.z0, d.W / d.kx, d.H / d.kz) }
  }
  /** The lane field: each texel's signed distance (m) from the course's centreline, on the wear's box (so the ground reads it
   *  at the same uv), ~50 m a texel, float. Across the corridor it is linear, so bilinear filtering gives it back
   *  exactly at any scale (interpolated in the shader, below) — the ground draws metre-scale ruts along the line from it (the
   *  wear map is 13–42 m a pixel and its grooves can't; 'a flat untextured plane under the craft', round 11). Null: no wear. */
  laneTexture(): THREE.DataTexture | null {
    if (this.def.air || this.def.wear === 0) return null
    const d = this.wearIn(1024), bw = d.W / d.kx, bh = d.H / d.kz
    const W = Math.max(2, Math.min(2048, Math.ceil(bw / 50))), H = Math.max(2, Math.min(2048, Math.ceil(bh / 50)))
    const cx = bw / W, cz = bh / H, R = this.gateHalf + 300, f = new Float32Array(W * H).fill(4000)
    for (let i = 0; i < this.n - 1; i++) {
      const ax = this.px[i], az = this.pz[i], ex = this.px[i + 1] - ax, ez = this.pz[i + 1] - az, l2 = ex * ex + ez * ez
      if (l2 < 1e-6) continue
      const xa = Math.max(0, Math.floor((Math.min(ax, ax + ex) - R - d.x0) / cx)), xb = Math.min(W - 1, Math.ceil((Math.max(ax, ax + ex) + R - d.x0) / cx))
      const za = Math.max(0, Math.floor((Math.min(az, az + ez) - R - d.z0) / cz)), zb = Math.min(H - 1, Math.ceil((Math.max(az, az + ez) + R - d.z0) / cz))
      for (let y = za; y <= zb; y++) {
        const qz = d.z0 + (y + 0.5) * cz - az
        for (let x = xa; x <= xb; x++) {
          const qx = d.x0 + (x + 0.5) * cx - ax
          const t = Math.max(0, Math.min(1, (qx * ex + qz * ez) / l2)), dx = qx - ex * t, dz = qz - ez * t
          const dist = Math.sqrt(dx * dx + dz * dz), k = y * W + x
          if (dist < Math.abs(f[k])) f[k] = ex * qz - ez * qx < 0 ? -dist : dist
        }
      }
    }
    // (Float32, read nearest and interpolated in the shader: the GPU's own bilinear weights have ~8 bits, so across a 50 m texel
    //  the field moved in ~0.2 m steps and the ruts' edges came out as 'chunky staircases, like Lego' — a blind critic; and
    //  half floats are 0.5 m apart past 512 m.)
    const tex = new THREE.DataTexture(f, W, H, THREE.RedFormat, THREE.FloatType)
    tex.minFilter = tex.magFilter = THREE.NearestFilter
    tex.generateMipmaps = false
    tex.flipY = false
    tex.colorSpace = THREE.NoColorSpace
    tex.needsUpdate = true
    return tex
  }
  private wearNone(): { tex: THREE.Texture; box: THREE.Vector4 } { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return { tex: t, box: new THREE.Vector4(0, 0, 1, 1) } }
  wearTexture(size = 8192): { tex: THREE.Texture; box: THREE.Vector4 } {
    // (An ORBIT race wears no ground; nor do YAKOU's (wear 0): their streets never read it, and its 8192² canvas was
    //  ~256 MB of texture for nothing — enough for a software renderer to lose its context.)
    if (this.def.air || this.def.wear === 0) return this.wearNone()
    const d = this.wearIn(size)
    const cv = document.createElement('canvas')
    cv.width = d.W; cv.height = d.H
    drawWear(cv.getContext('2d')!, d)
    return this.wearOut(cv, d)
  }
  /** The same, drawn by a worker on an OffscreenCanvas (src/wearworker.ts) — the main thread free meanwhile; on the main thread
   *  where a worker or OffscreenCanvas can't. */
  async wearTextureAsync(size = 8192): Promise<{ tex: THREE.Texture; box: THREE.Vector4 }> {
    if (this.def.air || this.def.wear === 0) return this.wearNone()
    if (typeof OffscreenCanvas === 'undefined' || typeof Worker === 'undefined') return this.wearTexture(size)
    const d = this.wearIn(size)
    // Kept from an earlier boot (the same line, size and drawing): its PNG decoded off the main thread instead of drawn —
    // the worker's strokes kept Zen's boot waiting ~260 ms on every load of a course.
    const key = wearKey(d)
    try {
      const hit = typeof caches !== 'undefined' ? await (await caches.open(WEAR_CACHE)).match(key) : undefined
      if (hit) return this.wearOut(await createImageBitmap(await hit.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), d)
    } catch { /* drawn below */ }
    try {
      const bmp = await new Promise<ImageBitmap>((ok, no) => {
        const w = new Worker(new URL('./wearworker.ts', import.meta.url), { type: 'module' })
        let got = false
        w.onmessage = (e: MessageEvent<ImageBitmap | Blob | null>) => {
          if (!got) { got = true; ok(e.data as ImageBitmap); return }
          w.terminate()
          const png = e.data as Blob | null
          if (png && typeof caches !== 'undefined') void caches.open(WEAR_CACHE).then((c) => c.put(key, new Response(png, { headers: { 'Content-Type': 'image/png' } }))).catch(() => {})
        }
        w.onerror = (e) => { w.terminate(); if (!got) no(e) }
        w.postMessage(d, [d.px.buffer, d.pz.buffer, d.tx.buffer, d.tz.buffer])
      })
      return this.wearOut(bmp, d)
    } catch { return this.wearTexture(size) }
  }
  /** A strip 60 × 140 m draped on the terrain. */
  private padGeo(p: Pad): THREE.BufferGeometry {
    const g = new THREE.PlaneGeometry(60, 140, 6, 14)
    g.rotateX(-Math.PI / 2)
    const pos = g.attributes.position as THREE.BufferAttribute
    const yaw = Math.atan2(p.tx, p.tz)
    const c = Math.cos(yaw), s = Math.sin(yaw)
    for (let i = 0; i < pos.count; i++) {
      // Plane local: x across, -z along (rotated): map so +along = tangent.
      const lx = pos.getX(i), lz = -pos.getZ(i)
      const x = p.x + lx * c + lz * s
      const z = p.z - lx * s + lz * c
      pos.setXYZ(i, x, groundH(x, z) + 0.35, z)
    }
    return g
  }

  /** The line's direction at index i. (One tuple per index, built once and shared — read it, never change it:
   *  a fresh array a call was garbage at every AI step and every minimap point. Audit, 2026-11-28.) */
  tangent(i: number): readonly [number, number] {
    const n = this.n
    if (!this.tans) {
      this.tans = []
      for (let k = 0; k < n; k++) {
        const a = Math.max(0, Math.min(n - 1, k - 2)), b = Math.max(0, Math.min(n - 1, k + 2))
        const dx = this.px[b] - this.px[a], dz = this.pz[b] - this.pz[a]
        const l = Math.sqrt(dx * dx + dz * dz) || 1
        this.tans.push([dx / l, dz / l])
      }
    }
    return this.tans[Math.max(0, Math.min(n - 1, i))] ?? this.tans[0]
  }
  private tans: (readonly [number, number])[] | null = null

  /** Nearest polyline index to (x, z), searched around `hint` (or everywhere when hint < 0). */
  nearest(x: number, z: number, hint: number): number {
    const n = this.n
    let best = 0, bd = Infinity
    if (hint < 0) {
      // Near ties go to the earliest index: a loop's later laps and run-off lie over its start. (Within
      // 60 m of the closest, not 20 m²: lap points do not line up, and a racer on the grid snapped to
      // lap two — its gates then never counted.)
      for (let i = 0; i < n; i++) {
        const d = (this.px[i] - x) ** 2 + (this.pz[i] - z) ** 2
        if (d < bd) bd = d
      }
      const lim = (Math.sqrt(bd) + 60) ** 2
      for (let i = 0; i < n; i++) if ((this.px[i] - x) ** 2 + (this.pz[i] - z) ** 2 <= lim) return i
      return best
    }
    for (let k = -30; k <= 60; k++) {
      const i = hint + k
      if (i < 0 || i >= n) continue
      const d = (this.px[i] - x) ** 2 + (this.pz[i] - z) ** 2
      if (d < bd) { bd = d; best = i }
    }
    return best
  }

  /** The line's points (every other one) by 1 km cell, in runs of up to 32 consecutive points with their bounding box
   *  (x0, x1, z0, z1, first index, last index): a query skips every run whose box is already too far. */
  private grid: Map<number, Float64Array> | null = null
  private gridOf(): Map<number, Float64Array> {
    if (this.grid) return this.grid
    const G = 1000, runs = new Map<number, number[]>()
    let key = NaN, run: number[] | null = null, n = 0
    for (let i = 0; i < this.n; i += 2) {
      const k = Math.floor(this.px[i] / G) * 100003 + Math.floor(this.pz[i] / G)
      if (k !== key || n >= 32 || !run) {
        let a = runs.get(k)
        if (!a) runs.set(k, (a = []))
        run = a; a.push(Infinity, -Infinity, Infinity, -Infinity, i, i); key = k; n = 0
      }
      const o = run.length - 6, x = this.px[i], z = this.pz[i]
      if (x < run[o]) run[o] = x; if (x > run[o + 1]) run[o + 1] = x
      if (z < run[o + 2]) run[o + 2] = z; if (z > run[o + 3]) run[o + 3] = z
      run[o + 5] = i; n++
    }
    this.grid = new Map([...runs].map(([k, a]) => [k, Float64Array.from(a)]))
    return this.grid
  }
  /** The cells within R cells of a cell the line crosses (R = 1…3), for within()'s quick no. */
  private near: (Set<number> | null)[] = [null, null, null, null]
  private nearOf(R: number): Set<number> {
    let s = this.near[R]
    if (s) return s
    s = new Set()
    for (const k of this.gridOf().keys()) {
      const cx = Math.round(k / 100003), cz = k - cx * 100003
      for (let ix = -R; ix <= R; ix++) for (let iz = -R; iz <= R; iz++) s.add((cx + ix) * 100003 + cz + iz)
    }
    return (this.near[R] = s)
  }
  /** How far (m) the course is from (x, z), up to ~3 km (beyond that: Infinity). A 1 km grid of the
   *  line's points keeps the tens of thousands of startup queries (mesa placement) cheap. */
  distance(x: number, z: number): number {
    const G = 1000, grid = this.gridOf()
    const cx = Math.floor(x / G), cz = Math.floor(z / G)
    let bd = Infinity
    for (let ix = -3; ix <= 3; ix++) for (let iz = -3; iz <= 3; iz++) {
      const a = grid.get((cx + ix) * 100003 + cz + iz)
      if (!a) continue
      for (let o = 0; o < a.length; o += 6) {
        const ex = Math.max(a[o] - x, 0, x - a[o + 1]), ez = Math.max(a[o + 2] - z, 0, z - a[o + 3])
        if (ex * ex + ez * ez >= bd) continue
        for (let i = a[o + 4]; i <= a[o + 5]; i += 2) {
          const d = (this.px[i] - x) ** 2 + (this.pz[i] - z) ** 2
          if (d < bd) bd = d
        }
      }
    }
    return Math.sqrt(bd)
  }

  /** Whether the course passes within `lim` m of (x, z) — distance(x, z) < lim, the same points, but only the grid cells
   *  that can hold one, runs whose box is near enough, and stopping at the first: startup placement asks this tens of
   *  thousands of times (clearAt), over every copy of the repeating world in the course's box. (An ORBIT race's box is
   *  hundreds of km and its line dense: its world's placement was 1.1 s of distance().) */
  within(x: number, z: number, lim: number): boolean {
    const G = 1000, grid = this.gridOf()
    const R = Math.min(3, Math.floor(lim / G) + 1), cx = Math.floor(x / G), cz = Math.floor(z / G), l2 = lim * lim
    // (Far from the line — most queries, most copies of the world — in one lookup: no cell of it within R.)
    if (!this.nearOf(R).has(cx * 100003 + cz)) return false
    for (let ix = -R; ix <= R; ix++) for (let iz = -R; iz <= R; iz++) {
      const a = grid.get((cx + ix) * 100003 + cz + iz)
      if (!a) continue
      for (let o = 0; o < a.length; o += 6) {
        const ex = Math.max(a[o] - x, 0, x - a[o + 1]), ez = Math.max(a[o + 2] - z, 0, z - a[o + 3])
        if (ex * ex + ez * ez >= l2) continue
        for (let i = a[o + 4]; i <= a[o + 5]; i += 2) { const dx = this.px[i] - x, dz = this.pz[i] - z; if (dx * dx + dz * dz < l2) return true }
      }
    }
    return false
  }

  /** Light the gates: `next` bright (pulsing), the finish orange, the rest dim. */
  private pyCol: Float32Array | null = null
  /** Draw the pylons from 2 km behind course index `i` to 8 km ahead of it (and the map's window: it shows less). */
  cullTo(i: number): void {
    this.cullPosts(i)
    const A = this.pyAll, I = this.pyIdx
    if (!A || !I) return
    const lo = i - 50, hi = i + 200
    // (Rewritten only when the window gains or loses a pylon: every 320 m.)
    let a = 0, b = I.length
    while (a < I.length && I[a] < lo) a++
    b = a
    while (b < I.length && I[b] <= hi) b++
    if (a === this.pyWin[0] && b === this.pyWin[1]) return
    this.pyWin[0] = a; this.pyWin[1] = b
    for (const im of this.pyMeshes) {
      const M = im.instanceMatrix.array as Float32Array
      M.set(A.subarray(a * 16, b * 16), 0)
      uploadFirst(im.instanceMatrix, (b - a) * 16)
      if (im.instanceColor && this.pyCol) { (im.instanceColor.array as Float32Array).set(this.pyCol.subarray(a * 3, b * 3), 0); uploadFirst(im.instanceColor, (b - a) * 3) }
      im.count = b - a
      im.visible = b > a && !this.pyHidden()
    }
  }

  /** CINDER's posts from 2 km behind to 8 km ahead (the pylons' window; past it the haze has them, and the glowing edge
   *  lines carry the route to the horizon). Rewritten only when the window gains or loses a post. */
  private cullPosts(i: number): void {
    const P = this.mk
    if (!P) return
    const lo = i - 50, hi = i + 200, I = P.idx
    let a = 0
    while (a < I.length && I[a] < lo) a++
    let b = a
    while (b < I.length && I[b] <= hi) b++
    if (a === P.win[0] && b === P.win[1]) return
    P.win[0] = a; P.win[1] = b
    const im = P.mesh
    ;(im.instanceMatrix.array as Float32Array).set(P.all.subarray(a * 16, b * 16), 0)
    uploadFirst(im.instanceMatrix, (b - a) * 16)
    if (im.instanceColor) { (im.instanceColor.array as Float32Array).set(P.col.subarray(a * 3, b * 3), 0); uploadFirst(im.instanceColor, (b - a) * 3) }
    im.count = b - a
  }

  /** `cam`: the camera — a gate's crossbar and tower lights dimmed as you pass under them (HDR, in the bloom, they
   *  flooded the whole frame cyan for ~0.15 s at every gate on the dark worlds — EJECTA's art critic, round 2). */
  update(next: number, time: number, finalLap: boolean, cam?: THREE.Vector3): void {
    if (this.def.air) return
    const K = this.cps.length
    // (Only your lap's gates, the start/finish, your next and the one after: the other lap's, spaced between yours, stood in
    //  your way. All of them before the start or with no racer to follow, as before.)
    if (this.gateLap && next !== this.gateShownFor) {
      this.gateShownFor = next
      const lap = next >= 0 ? this.gateLap[Math.min(K - 1, next)] : -1
      for (const S of this.gateSets) {
        const A = S.im.instanceMatrix.array as Float32Array
        for (let k = 0; k < K; k++) {
          const show = !(S.per !== 1 && this.bareHides(k)) && (lap < 0 || this.gateLap[k] === lap || k === next || k === next + 1 || k === 0 || k === K - 1)
          for (let j = 0; j < S.per; j++) { const o = (k * S.per + j) * 16; if (show) A.set(S.all.subarray(o, o + 16), o); else A.fill(0, o, o + 16) }
        }
        S.im.instanceMatrix.needsUpdate = true
      }
    }
    for (let k = 0; k < K; k++) {
      const cp = this.cps[k], nearD = cam ? THREE.MathUtils.smoothstep(Math.hypot(cp.x - cam.x, cp.z - cam.z), 150, 600) : 1
      const isNext = k === next
      const isAfter = next >= 0 && k === next + 1
      const pulse = 0.75 + 0.25 * Math.sin(time * 6)
      if (k === 0 || k === K - 1) this.col.setRGB(5, 1.6, 0.3).multiplyScalar(isNext ? pulse * 1.4 : isAfter ? 1 : 0.7)
      else if (isNext) this.col.setRGB(NEXT[0], NEXT[1], NEXT[2]).multiplyScalar(pulse)
      else if (isAfter) this.col.setRGB(AFTER[0], AFTER[1], AFTER[2]).multiplyScalar(0.6)
      // (THUNDERHEAD: the far gates a dim teal — cream planks floating in the black, louder than the route.)
      else if (STORM) this.col.setRGB(0.1, 0.35, 0.5).multiplyScalar(0.35)
      // (The rest — passed, or further on — a dim light in the gates' own colour, dimmed only to half close by: cream and
      //  a quarter near the camera, a gate just passed read from the front camera as 'two dull grey posts with a thin pale
      //  bar, no glow — unfinished next to the glowing cyan gates', round 15's art critic.)
      else this.col.setRGB(AFTER[0], AFTER[1], AFTER[2]).multiplyScalar(0.35)
      this.col.multiplyScalar(isNext || isAfter || k === 0 || k === K - 1 ? 0.25 + 0.75 * nearD : 0.5 + 0.5 * nearD)
      this.beamMesh.setColorAt(k, this.col)
      for (let j = 0; j < 4; j++) this.towerLights.setColorAt(k * 4 + j, this.col)
    }
    if (this.beamMesh.instanceColor) this.beamMesh.instanceColor.needsUpdate = true
    this.beamMesh.visible = this.curtainK > 0.01
    if (this.towerLights.instanceColor) this.towerLights.instanceColor.needsUpdate = true
    const c = this.cps[next]
    if (c) {
      const g = Math.max(groundH(c.x + c.tz * c.half, c.z - c.tx * c.half), groundH(c.x - c.tz * c.half, c.z + c.tx * c.half))
      this.curtain.position.set(c.x, g + 62 * this.gateTall, c.z)
      this.curtain.scale.set(c.half / this.gateHalf, this.gateTall, 1)
      for (let j = 0; j < 2; j++) {
        const sd = j === 0 ? 1 : -1
        const x = c.x + c.tz * c.half * sd, z = c.z - c.tx * c.half * sd
        this.pillars[j].position.set(x, groundH(x, z), z)
      }
      this.curtain.rotation.set(0, Math.atan2(c.tx, c.tz), 0)
      this.curtainMat.uniforms.uColor.value.setRGB(...((next === 0 || next === K - 1 ? [2.4, 0.9, 0.2] : CURT) as [number, number, number]))
      this.curtainMat.uniforms.uA.value = (next === K - 1 || finalLap ? 1.6 : 1) * this.curtainK
      this.pillarMat.uniforms.uColor.value.copy(this.curtainMat.uniforms.uColor.value)
    }
    const c2 = next >= 0 ? this.cps[next + 1] : undefined
    if (c2) for (let j = 0; j < 2; j++) {
      const sd = j === 0 ? 1 : -1
      const x = c2.x + c2.tz * c2.half * sd, z = c2.z - c2.tx * c2.half * sd
      this.pillars[2 + j].position.set(x, groundH(x, z), z)
    }
    for (let j = 0; j < 4; j++) this.pillars[j].visible = this.bare === 0 && (j < 2 ? !!c : !!c2)
    this.pillarMat.uniforms.uTime.value = time
    this.pillarMat2.uniforms.uTime.value = time
    this.curtainMat.uniforms.uTime.value = time
    this.padMat.uniforms.uTime.value = time
  }
}
