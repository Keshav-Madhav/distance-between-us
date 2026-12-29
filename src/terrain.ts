import { DataTexture, FloatType, NearestFilter, RedFormat, Vector2, Vector3, Vector4 } from 'three'
import { fbmTJS } from './noisedata'
import { REBASE } from './config'
import { CITY_GLSL, DECK_Y, hillH, onDeck, onTrunk, TRUNK_Y } from './citylayout'

/** Climbing out to space (src/space.ts): x the radius where the flat world dissolves into the planet
 *  (0 = off), y how much of all of it is gone (0…1), z climbing (0…1: the haze thins, the ground bends
 *  to the planet's curvature), w the far
 *  mountain ring gone (0…1). Zero (a material without it) = nothing changes. */
export const WORLD_FADE = { uWorldFade: { value: new Vector4() }, ...EV_U_DEF() }
/** A living-world event's touch on the world (src/events.ts), through applyFog: a storm's shadow (x, z, radius, how dark)
 *  under `uEvBase` m; the ground behind a sandstorm's front darkened (its way x, z; the front's place along it; how dark);
 *  a haze round the camera (inside the storm: colour, density). Zero: nothing. */
// (Zeroed in full: a Vector4's w is 1 by default — the haze's density, 1/m: everything went black within metres in every
//  race until a free-roam event first cleared it.)
function EV_U_DEF() { return { uEvShade: { value: new Vector4(0, 0, 0, 0) }, uEvBase: { value: 0 }, uEvLine: { value: new Vector4(0, 0, 0, 0) }, uEvFog: { value: new Vector4(0, 0, 0, 0) }, uEvTint: { value: new Vector4(0, 0, 0, 0) }, uEvGlow: { value: new Vector4(0, 0, 0, 0) }, uEvGlowC: { value: new Vector4(0, 0, 0, 1000) },
  // The aurora's curtains over the land (x, z, their line's direction; x 1e9 = none) and its clock (their folds); the
  // scorch marks impacts leave (x, z, radius, strength — over 1 still hot) and their ground heights, with how many.
  uEvAurL: { value: [0, 1, 2, 3, 4].map(() => new Vector4(1e9, 0, 1, 0)) }, uEvAurT: { value: 0 },
  uScorchP: { value: [0, 1, 2, 3, 4, 5, 6, 7].map(() => new Vector4(0, 0, 1, 0)) }, uScorchY: { value: [0, 0, 0, 0, 0, 0, 0, 0] }, uScorchN: { value: 0 } } }
export const EV_U = { uEvShade: WORLD_FADE.uEvShade, uEvBase: WORLD_FADE.uEvBase, uEvLine: WORLD_FADE.uEvLine, uEvFog: WORLD_FADE.uEvFog, uEvTint: WORLD_FADE.uEvTint, uEvGlow: WORLD_FADE.uEvGlow, uEvGlowC: WORLD_FADE.uEvGlowC, uEvAurL: WORLD_FADE.uEvAurL, uEvAurT: WORLD_FADE.uEvAurT, uScorchP: WORLD_FADE.uScorchP, uScorchY: WORLD_FADE.uScorchY, uScorchN: WORLD_FADE.uScorchN }
/** Your crash's crater (main.ts): x, z, the radius of the hole in the ground, on (1). The ground is cut away
 *  there (its bowl, a mesh of its own, drawn in its place) and the scatter cleared round it. */
export const CRATER_U = { uCrater: { value: new Vector4() } }
/** YAKOU's haze, tinted by the district the camera is in (src/world.ts): each channel × (1 + this). */
export const CITY_TINT_U = { uCityTint: { value: new Vector3() }, /** How much of the bay you are in (its striped sun in the sky). */ uCityBay: { value: 0 } }

/** The course this page was loaded for (a switch is a reload): picks the light and the world. */
const COURSE_ID: string = (() => {
  try { return new URLSearchParams(location.search).get('course') ?? localStorage.getItem('dbu-course') ?? 'sprint' } catch { return 'sprint' }
})()
/** Arriving from ORBIT: how high the star stood where you came down (degrees; null otherwise). The world's light
 *  is made to match — its own by day, dusk near the terminator, the blue hour on the night side — so coming down
 *  out of the dark side doesn't flash into noon (the user: "it suddenly switches to bright"). */
export const SUN_EL: number | null = (() => {
  try { const v = new URLSearchParams(location.search).get('sunel'); return v === null || v === '' || !Number.isFinite(+v) ? null : +v } catch { return null }
})()
/** The world: the desert, or FROSTLINE's arctic plateau (docs/MAP-FROSTLINE.md). */
/** 'space' is ORBIT: the star system (src/system.ts) — no ground of its own (it builds the desert's,
 *  hidden). */
/** 'city' is YAKOU (docs/YAKOU.md): one city over the whole planet, always night — flat streets, its buildings
 *  src/citylayout.ts's. */
export type Biome = 'desert' | 'ice' | 'lava' | 'forest' | 'jungle' | 'space' | 'city'
const COURSE_BIOME: Record<string, Biome> = { aurora: 'ice', avalanche: 'ice', frostline: 'ice', icefall: 'ice', blackice: 'ice', caldera: 'lava', ejecta: 'lava', sulphur: 'lava', faultline: 'lava', obsidian: 'lava', whiteout: 'ice', icecave: 'ice', magma: 'lava', whitewater: 'forest', giants: 'forest', balloons: 'forest', greenway: 'forest', riverrun: 'forest', timberline: 'forest', mistriver: 'jungle', understory: 'jungle', thunderhead: 'jungle', flashflood: 'jungle', lostcity: 'jungle', cloudforest: 'jungle', orbit: 'space', neon: 'city', scramble: 'city', lantern: 'city', mirror: 'city', rainline: 'city', skyway: 'city', bullet: 'city', senbon: 'city', lasttrain: 'city' }
/** Which world a course is in. */
export const biomeOf = (id: string): Biome => COURSE_BIOME[id] ?? 'desert'
export const BIOME: Biome = COURSE_BIOME[COURSE_ID] ?? 'desert'
/** AURORA (an ORBIT race): POLAR SHELF in the hour before dawn — its planet seen from orbit is night, not twilight. */
export const AURORA_NIGHT = COURSE_ID === 'aurora'
/** VERDANT and MONSOON share the green worlds' machinery (rivers, trees, the forest shaders). */
export const GREEN = BIOME === 'forest' || BIOME === 'jungle'
/** YAKOU: the city world. */
export const CITY = BIOME === 'city'
/** Racing SKYWAY (YAKOU's expressway course): the JS ground is its deck over the deck's footprint — for the race, the
 *  rivals, the course's own pieces (built at boot, so on from the start on its page). The GLSL ground stays the street:
 *  the deck is drawn by the city (src/cityview.ts). FREE ROAM and HUNT turn it off (they ride World.surfaceAt, which
 *  finds the deck as a roof when you are on it, the street when you are under it). */
/** An elevated course's deck as the ground while its race is on: SKYWAY's expressway (`on`), LAST TRAIN's trunk line
 *  (`trunk`). */
export const DECK = { on: COURSE_ID === 'skyway', trunk: COURSE_ID === 'lasttrain' }
/** Dust / spray colour for the particles (sand, snow, or ash). */
export const DUST: [number, number, number] = BIOME === 'ice' ? [0.8, 0.86, 0.96] : BIOME === 'lava' ? [0.32, 0.27, 0.26] : BIOME === 'forest' ? [0.52, 0.47, 0.32] : BIOME === 'jungle' ? [0.26, 0.24, 0.16] : BIOME === 'city' ? [0.32, 0.28, 0.36] : [0.8, 0.42, 0.21]
/** The GLSL define naming the world (every world shader gets it). */
/** A mountain course's page (AVALANCHE): its land is a massif, not a gorge — its steep faces are rock (#define MOUNTAIN). */
export const MOUNTAIN_PAGE = COURSE_ID === 'avalanche'
/** POLAR SHELF's other pages: AVALANCHE's massif stands in their open world (FREE ROAM, HUNT) — LAND2. */
export const FREE_MTN = BIOME === 'ice' && !MOUNTAIN_PAGE
// (AVALANCHE's page has LAND2 too: the region round its massif, past the race's own tile — main.ts.)
/** A night arrival: the sky's stars come out on every world (POLAR SHELF's twilight had them on its own). */
// (YAKOU is night always: its star is too far to light it — the city is its own daylight.)
/** THUNDERHEAD's storm (docs/THUNDERHEAD.md): night, a total overcast, and the lightning (uFlash) lighting everything. */
export const STORM = COURSE_ID === 'thunderhead'
const NIGHT_DEF = ((SUN_EL !== null && SUN_EL < 10) || COURSE_BIOME[COURSE_ID] === 'city' || STORM || COURSE_ID === 'blackice' ? '#ifndef NIGHT_SKY\n#define NIGHT_SKY\n#endif\n' : '') + (STORM ? '#ifndef STORM\n#define STORM\n#endif\n' : '') + (COURSE_ID === 'flashflood' ? '#ifndef FLOOD\n#define FLOOD\n#endif\n' : '') + (COURSE_ID === 'lostcity' ? '#ifndef LOSTC\n#define LOSTC\n#endif\n' : '') + (COURSE_ID === 'cloudforest' ? '#ifndef CFOREST\n#define CFOREST\n#endif\n' : '') + (COURSE_ID === 'ejecta' ? '#ifndef EJECTA\n#define EJECTA\n#endif\n' : '') + (COURSE_ID === 'sulphur' ? '#ifndef SULPH\n#define SULPH\n#endif\n' : '') + (COURSE_ID === 'giants' ? '#ifndef GIANTS\n#define GIANTS\n#endif\n' : '') + (COURSE_ID === 'balloons' ? '#ifndef BALLOONS\n#define BALLOONS\n#endif\n' : '') + (COURSE_ID === 'blackice' ? '#ifndef BLACKI\n#define BLACKI\n#endif\n' : '') + (COURSE_ID === 'crossing' ? '#ifndef CROSS\n#define CROSS\n#endif\n' : '') + (COURSE_ID === 'reentry' ? '#ifndef REENTRY\n#define REENTRY\n#endif\n' : '')
/** The sky is a night's (the events' meteors glow; by day they smoke). */
export const NIGHT_SKY = (SUN_EL !== null && SUN_EL < 10) || COURSE_BIOME[COURSE_ID] === "city" || STORM || COURSE_ID === "blackice"
const BIOME_DEF = NIGHT_DEF + (COURSE_BIOME[COURSE_ID] === 'jungle' && COURSE_ID !== 'cloudforest' ? '#ifndef CF_FREE\n#define CF_FREE\n#endif\n' : '') + (COURSE_BIOME[COURSE_ID] === 'jungle' && COURSE_ID !== 'lostcity' ? '#ifndef LC_FREE\n#define LC_FREE\n#endif\n' : '') + (COURSE_BIOME[COURSE_ID] === 'jungle' && COURSE_ID !== 'flashflood' ? '#ifndef FF_FREE\n#define FF_FREE\n#endif\n' : '') + (COURSE_BIOME[COURSE_ID] === 'ice' && COURSE_ID !== 'blackice' ? '#ifndef BI_FREE\n#define BI_FREE\n#endif\n' : '') + (COURSE_BIOME[COURSE_ID] === 'lava' && COURSE_ID !== 'ejecta' ? '#ifndef EJ_FREE\n#define EJ_FREE\n#endif\n' : '') + (COURSE_BIOME[COURSE_ID] === 'lava' && COURSE_ID !== 'sulphur' ? '#ifndef SU_FREE\n#define SU_FREE\n#endif\n' : '') + (COURSE_BIOME[COURSE_ID] === 'forest' && COURSE_ID !== 'balloons' ? '#ifndef BV_FREE\n#define BV_FREE\n#endif\n' : '') + ((COURSE_BIOME[COURSE_ID] ?? 'desert') === 'desert' && COURSE_ID !== 'crossing' ? '#ifndef CR_FREE\n#define CR_FREE\n#endif\n' : '') + (COURSE_BIOME[COURSE_ID] === 'forest' ? '#ifndef GI_FREE\n#define GI_FREE\n#endif\n' : '') + (MOUNTAIN_PAGE ? '#ifndef MOUNTAIN\n#define MOUNTAIN\n#endif\n' : '') + (FREE_MTN || MOUNTAIN_PAGE ? '#ifndef LAND2\n#define LAND2\n#endif\n' : '') + (BIOME === 'ice' ? '#ifndef BIOME_ICE\n#define BIOME_ICE\n#endif' : BIOME === 'lava' ? '#ifndef BIOME_LAVA\n#define BIOME_LAVA\n#endif' : BIOME === 'forest' ? '#ifndef BIOME_FOREST\n#define BIOME_FOREST\n#endif' : BIOME === 'jungle' ? '#ifndef BIOME_FOREST\n#define BIOME_FOREST\n#endif\n#ifndef BIOME_JUNGLE\n#define BIOME_JUNGLE\n#endif' : BIOME === 'city' ? '#ifndef BIOME_CITY\n#define BIOME_CITY\n#endif' : '')
// The ground, as one formula run in two places: here in JS (the craft hovers on it, rocks and mesas
// sit on it) and in GLSL (the terrain mesh is displaced by it). The two must stay identical.
//
// Every wave has an integer wave number over P, so the whole desert repeats every P metres — and
// REBASE (config.ts) is a multiple of P, so shifting the world back by REBASE changes nothing.
//
//   dunes:     six long sine swells, rotated
//   crests:    (1 - |sin|)² — a sharp-crested ridge line
//   riverbeds: a meandering zero line of a sine, carved 9 m deep with a flat bed: dry tracks
//              that run for kilometres, made for flying in

// P = REBASE (72 km): wave numbers are ~6× the old 12 km set, nudged off multiples of 6, so the
// pattern no longer repeats every 12 km (the top-down minimap made the tiling obvious: 2026-11-21).
const P = 72000
const TAU = Math.PI * 2
/** kx, kz, amplitude, phase */
const WAVES: readonly [number, number, number, number][] = [
  // Two long swells (~9 km): broad rises and hollows, so no stretch looks like the last.
  [7, 4, 3.0, 1.1],
  [-5, 9, 2.4, 2.3],
  // (Halved, 2026-11-20: at Mach speeds the full-height dunes read as a washboard.)
  [31, 11, 5.5, 0.3],
  [17, -43, 4, 1.7],
  [67, 23, 2.2, 2.9],
  [-37, 79, 1.6, 0.8],
  [101, -55, 0.9, 4.1],
  [-139, 83, 0.5, 5.5],
]

function smooth(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}
const k = (a: number, b: number, x: number, z: number) => (TAU * (a * x + b * z)) / P

/** How deep in a riverbed (0 none … 1 on the bed floor). */
export function riverAt(x: number, z: number): number {
  if (CITY) return 0
  // A meandering zero line (three warps), and a mask so riverbeds come and go instead of striping
  // the whole desert at a fixed spacing.
  const c = Math.sin(k(7, 17, x, z) + 0.4 + 0.9 * Math.sin(k(23, -5, x, z) + 2.0) + 0.5 * Math.sin(k(-13, 29, x, z) + 1.0))
  const m = 0.5 + 0.5 * Math.sin(k(4, -3, x, z) + 0.7) * Math.cos(k(2, 5, x, z) + 0.2)
  // (Wide, shallow banks: steep ones were ramps at Mach 6.)
  // (FROSTLINE: about four times as wide, and more of them — frozen lakes you are on for seconds.)
  // (CINDER: lava rivers, a little wider than the desert's dry beds.)
  // (SULPHUR SPRINGS: no lava in the basin or on its rim.)
  if (BIOME === 'lava') {
    const r = (1 - smooth(0.04, 0.36, Math.abs(c))) * smooth(0.25, 0.5, m) * (SULPH ? smooth(1.05, 1.25, suT(x, z)) : SU_FREE && SUR.on ? suRiverFree(x, z) : 1)
    return r
  }
  // (VERDANT: rivers, a bit wider than the desert's beds — and MONSOON's.)
  if (GREEN) { const r = (1 - smooth(0.05, 0.4, Math.abs(c))) * smooth(0.22, 0.48, m); if (CF_FREE && CFR.on && r > 0) { const l = cfLocal(x, z); if (l) return r * cfRiverK(l[0], l[1]) }
    if (LC_FREE && LCR.on && r > 0) { const l = lcLocal(x, z); if (l) return r * (1 - lcCoreK(l[0], l[1])) }
    if (FF_FREE && FFR.on && r > 0) { const l = ffLocal(x, z); if (l) return r * (1 - ffCoreK(l[0], l[1])) }
    return CFOREST && r > 0 ? r * cfRiverK(x, z) : GIANTS && r > 0 ? r * giRiverK(x, z) : GI_FREE && GIR.on && r > 0 && giLocal(x, z) ? r * giRiverK(giLocal(x, z)![0], giLocal(x, z)![1]) : BALLOONS && r > 0 ? r * bvRiverK(x, z) : BV_FREE && BVR.on && r > 0 ? r * bvRiverFree(x, z) : r }
  // (BLACK ICE: none on its lake — its ice is its own.)
  return BIOME === 'ice' ? (1 - smooth(0.1, 0.62, Math.abs(c))) * smooth(0.15, 0.4, m) * (BLACKI ? 1 - biLake(x, z) : BI_FREE && BIR.on ? biRiverFree(x, z) : 1) : (1 - smooth(0.03, 0.3, Math.abs(c))) * smooth(0.3, 0.55, m)
}

/**
 * Mounds: Gaussian humps (x, z, height, radius) — the course's jumps. Flattened into MOUNDS (JS) and
 * mirrored into the uMounds uniform (GLSL) by setMounds(); hit at speed, their crests launch you.
 */
export const MAX_MOUNDS = 32
export const MOUNDS: number[] = []
export const MOUND_U = {
  uMounds: { value: Array.from({ length: MAX_MOUNDS }, () => new Vector4()) },
  /** CLOUD FOREST's region in MONSOON's open world: 1 in FREE ROAM and HUNT (CFR.on). */
  uCfFree: { value: 0 },
  /** LOST CITY's region in MONSOON's open world: 1 in FREE ROAM and HUNT (LCR.on). */
  uLcFree: { value: 0 },
  /** FLASH FLOOD's valley in MONSOON's open world: 1 in FREE ROAM and HUNT (FFR.on). */
  uFfFree: { value: 0 },
  /** BLACK ICE's lake in POLAR SHELF's open world: 1 in FREE ROAM and HUNT (BIR.on). */
  uBiFree: { value: 0 },
  /** EJECTA's volcano in CINDER's open world: 1 in FREE ROAM and HUNT (EJR.on). */
  uEjFree: { value: 0 },
  /** SULPHUR SPRINGS' basin in CINDER's open world: 1 in FREE ROAM and HUNT (SUR.on). */
  uSuFree: { value: 0 },
  /** DAWN BALLOONS' valley in VERDANT's open world: 1 in FREE ROAM and HUNT (BVR.on). */
  uBvFree: { value: 0 },
  /** THE CROSSING's routes in RED MESA's open world: 1 in FREE ROAM and HUNT (CRR.on). */
  uCrFree: { value: 0 },
  /** GIANTS' grove in VERDANT's open world: 1 in FREE ROAM and HUNT (GIR.on). */
  uGiFree: { value: 0 },
  // VERDANT's lakes (lakeAt): the noise they are read from (set by src/shaders.ts), and how far the world's wrap has
  // shifted everything — the lakes, as the planet view, sit at the unwrapped place.
  tLakeNoise: { value: null as DataTexture | null },
  uWorldShift: { value: new Vector2() },
  // The provinces round the camera as a quadratic (see setProvFit): prov ≈ a + b·dx + c·dz + d·dx² + e·dz² + f·dx·dz,
  // dx dz in 100 km from uProvAt — nearly free per vertex (three noise reads each cost LOW 5.5% on RED MESA).
  uProvAt: { value: new Vector2() },
  uProvA: { value: new Vector4() },
  uProvB: { value: new Vector2() },
  uMoundCount: { value: 0 },
  // THUNDERHEAD's lightning (src/storm.ts): how bright the flash is now (0 … ~1.5) and which way the strike is from the
  // camera — every material that takes these lights with it (the sky, the fog and mist, the ground, the clouds).
  uFlash: { value: 0 },
  // BLACK ICE (src/blackice.ts): the storm (x how bright, y the corona overhead, z a surge, w the race clock); the aurora's
  // light on the ground (rgb); the ringing cracks running through the ice now (x, z, angle, start; length, speed, seed, —).
  uBiStorm: { value: new Vector4(1, 0, 0, 0) },
  uBiAur: { value: new Vector3() },
  uBiCrack: { value: Array.from({ length: 8 }, () => new Vector4()) },
  uBiCrackB: { value: Array.from({ length: 8 }, () => new Vector4()) },
  uFlashDir: { value: new Vector3(0, 1, 0) },
  // …and its burning trees' light on the ground (src/stormtrees.ts): x, z, intensity, radius (m) — up to six.
  uFires: { value: Array.from({ length: 6 }, () => new Vector4()) },
  // FLASH FLOOD: the race clock, for the water's level (floodLevel) as drawn.
  uFloodT: { value: 0 },
  // LOST CITY: the ruins' clearings nearest the camera (x, z, radius; radius 0 unused) — no canopy crown stands in one
  // (lostcity.ts RuinClearings, set each frame).
  uClr: { value: Array.from({ length: 24 }, () => new Vector4()) },
  // FLASH FLOOD, LOST CITY: the crafts in water nearest the camera — where, and forward × how hard it runs (wake.ts).
  uWake: { value: Array.from({ length: 10 }, () => new Vector4()) },
  // 1 while the minimap is drawn (main.ts renderMapImage): no valley mist on it, the water as a map draws it.
  uMapView: { value: 0 },
  // FOG BANKS (applyFog): x on (0 on LOW), y the clock (their drift), z the ground's height under the camera (the layer's
  // floor) — main.ts sets it each frame.
  uFogBank: { value: new Vector4() },
  /** The flood's waterline jitter (1) or none (0): tests. */
  uShoreJ: { value: 1 },
  // EJECTA: the craters landed so far (x, z, radius, when — the race clock) and the race clock (main.ts).
  uCrat: { value: Array.from({ length: 32 }, () => new Vector4()) },
  uEjT: { value: 0 },
  uCratN: { value: 0 },
  // EJECTA: how far the sky has gone to its ash dusk (0 … ~0.4, main.ts by the race clock).
  uEjDark: { value: 0 },
  // GIANTS: where the sun's shafts land on the floor near the camera (x, z, radius, 1 — main.ts; 0 unused).
  uShaft: { value: Array.from({ length: 16 }, () => new Vector4()) },
  // CLOUD FOREST: how much of the sun's direct light gets through (1 over the cloud; under it, shut out — main.ts by the
  // camera's height against the slab).
  uSunK: { value: 1 },
  // The gorge's land (src/land.ts): a height tile added to the ground, on while its gorge stands. (With the
  // mounds: every shader that asks groundH already takes these.)
  tLand: { value: null as DataTexture | null },
  /** x0, z0, step, on (0/1). */
  uLandBox: { value: new Vector4(0, 0, 1, 0) },
  uLandN: { value: new Vector4(1, 1, 0, 0) },
  /** …and the same land averaged over 4 × 4 cells (240 m), for the far rings: sampled at their 400 m vertices,
   *  the full tile's sharp gorge edges came out as staircases from the air. */
  tLandF: { value: null as DataTexture | null },
  uLandFN: { value: new Vector4(1, 1, 240, 0) },
  // POLAR SHELF's mountain (LAND2): a second tile, its own coarse twin; x0, z0, step, on; nx, nz, fnx, fnz.
  tLand2: { value: null as DataTexture | null },
  tLand2F: { value: null as DataTexture | null },
  uLand2Box: { value: new Vector4(0, 0, 1, 0) },
  uLand2N: { value: new Vector4(1, 1, 1, 1) },
  // Each land again at 16 × 16 cells (960 m), for the farthest ring (60–150 km): fnx, fnz, its cell (m).
  tLandFF: { value: null as DataTexture | null },
  uLandFFN: { value: new Vector4(1, 1, 960, 0) },
  tLand2FF: { value: null as DataTexture | null },
  uLand2FFN: { value: new Vector4(1, 1, 960, 0) },
  // …and the region round it (120 m, mountain.ts MountainGrid), its twins at 240 m and 960 m: x0, z0, step, on;
  // nx, nz, fnx, fnz; ffnx, ffnz, cell.
  tLand2R: { value: null as DataTexture | null },
  tLand2RF: { value: null as DataTexture | null },
  tLand2RFF: { value: null as DataTexture | null },
  uLand2RBox: { value: new Vector4(0, 0, 1, 0) },
  uLand2RN: { value: new Vector4(1, 1, 1, 1) },
  uLand2RFFN: { value: new Vector4(1, 1, 960, 0) },
}

/** A land tile averaged over 4 × 4 cells (its own cells only — see setLand), for the far rings. */
/** A tile's coarse twin, every 4th point: a tent filter round each, `R` fine cells (4: its own cell and half of each
 *  neighbour's; a mountain's 8 — its knife-edge crests, under the 400 m ring's vertices, drew as a comb of needles), over
 *  the land's own cells only — blended `mx` of the way to the highest cell in reach (a mountain's: averaged, its far
 *  ridges sank and its summits melted, the whole range a loaf). Separable: across, then along. */
function coarseOf(t: { nx: number; nz: number; h: Float32Array }, R = 4, mx = 0, F = 4): { hf: Float32Array; fnx: number; fnz: number } {
  const fnx = Math.floor((t.nx - 1) / F) + 1, fnz = Math.floor((t.nz - 1) / F) + 1, hf = new Float32Array(fnx * fnz)
  const hs = new Float32Array(t.nz * fnx), ws = new Float32Array(t.nz * fnx), hm = mx > 0 ? new Float32Array(t.nz * fnx) : null
  for (let jj = 0; jj < t.nz; jj++) for (let k = 0; k < fnx; k++) {
    let sum = 0, wsum = 0
    for (let dx = -R + 1; dx < R; dx++) {
      const kk = k * F + dx
      if (kk < 0 || kk >= t.nx) continue
      const v = t.h[jj * t.nx + kk]
      if (v <= 0) continue
      const w = R - Math.abs(dx)
      sum += v * w; wsum += w
      if (hm && v > hm[jj * fnx + k]) hm[jj * fnx + k] = v
    }
    hs[jj * fnx + k] = sum; ws[jj * fnx + k] = wsum
  }
  for (let j = 0; j < fnz; j++) for (let k = 0; k < fnx; k++) {
    let sum = 0, wsum = 0, top = 0
    for (let dz = -R + 1; dz < R; dz++) {
      const jj = j * F + dz
      if (jj < 0 || jj >= t.nz) continue
      const w = R - Math.abs(dz)
      sum += hs[jj * fnx + k] * w; wsum += ws[jj * fnx + k] * w
      if (hm && hm[jj * fnx + k] > top) top = hm[jj * fnx + k]
    }
    const avg = wsum > 0 ? sum / wsum : 0
    hf[j * fnx + k] = hm ? avg + (top - avg) * mx : avg
  }
  return { hf, fnx, fnz }
}
const floatTex = (d: Float32Array, w: number, h: number): DataTexture => {
  const t = new DataTexture(d, w, h, RedFormat, FloatType)
  t.minFilter = t.magFilter = NearestFilter
  t.generateMipmaps = false
  t.needsUpdate = true
  return t
}

/** POLAR SHELF's mountain in its open world (its pages but AVALANCHE's): a second land tile, added to the ground where
 *  it stands — fixed, as the gorge's is, so once in each REBASE of the wrap. */
/** Where AVALANCHE's own frame stands in the open world: its massif 60–96 km east of the gorge, z −96 … +96 km. */
export const MTN_AT: [number, number] = [78000, -76000]
export const LAND2 = { on: false, x0: 0, z0: 0, step: 60, nx: 0, nz: 0, h: null as Float32Array | null, r: null as { x0: number; z0: number; step: number; nx: number; nz: number; h: Float32Array } | null }
/** The region round the free mountain (its 120 m grid): added to it everywhere it stands. */
export function setLand2Region(t: { x0: number; z0: number; step: number; nx: number; nz: number; h: Float32Array; soft?: number; peak?: number }): void {
  LAND2.r = { x0: t.x0, z0: t.z0, step: t.step, nx: t.nx, nz: t.nz, h: t.h }
  MOUND_U.tLand2R.value = floatTex(t.h, t.nx, t.nz)
  // (Its 240 m twin, for the 400 m ring — the fine grid's own ×4 — and 960 m, for the far rings.)
  const c = coarseOf(t, t.soft ?? 4, t.peak, 2)
  MOUND_U.tLand2RF.value = floatTex(c.hf, c.fnx, c.fnz)
  const cc = coarseOf({ nx: c.fnx, nz: c.fnz, h: c.hf }, 4, t.peak)
  MOUND_U.tLand2RFF.value = floatTex(cc.hf, cc.fnx, cc.fnz)
  MOUND_U.uLand2RBox.value.set(t.x0, t.z0, t.step, LAND2.on ? 1 : 0)
  MOUND_U.uLand2RN.value.set(t.nx, t.nz, c.fnx, c.fnz)
  MOUND_U.uLand2RFFN.value.set(cc.fnx, cc.fnz, t.step * 8, 0)
}
export function setLand2(t: { x0: number; z0: number; step: number; nx: number; nz: number; h: Float32Array; soft?: number; peak?: number }): void {
  Object.assign(LAND2, { x0: t.x0, z0: t.z0, step: t.step, nx: t.nx, nz: t.nz, h: t.h })
  MOUND_U.tLand2.value = floatTex(t.h, t.nx, t.nz)
  const c = coarseOf(t, t.soft, t.peak)
  MOUND_U.tLand2F.value = floatTex(c.hf, c.fnx, c.fnz)
  MOUND_U.uLand2Box.value.set(t.x0, t.z0, t.step, LAND2.on ? 1 : 0)
  MOUND_U.uLand2N.value.set(t.nx, t.nz, c.fnx, c.fnz)
  const cc = coarseOf({ nx: c.fnx, nz: c.fnz, h: c.hf }, 4, t.peak)
  MOUND_U.tLand2FF.value = floatTex(cc.hf, cc.fnx, cc.fnz)
  MOUND_U.uLand2FFN.value.set(cc.fnx, cc.fnz, t.step * 16, 0)
}
export function land2On(on: boolean): void { LAND2.on = on && !!LAND2.h; MOUND_U.uLand2Box.value.w = LAND2.on ? 1 : 0; MOUND_U.uLand2RBox.value.w = LAND2.on && LAND2.r ? 1 : 0 }
/** A point brought to the copy of it nearest a tile's middle, the world repeating every REBASE: the free mountain's
 *  region reaches past REBASE/2 (to ~212 km east), and the wrap moved you to its other side — where, read as it was, the
 *  tile wasn't: the mountain vanished under you at its peaks, and came back when you crossed again. */
const wrapNear = (x: number, o: number, size: number) => x - REBASE * Math.round((x - o - size / 2) / REBASE)
const bilin = (H: Float32Array, nx: number, nz: number, fx: number, fz: number): number => {
  if (fx < 0 || fz < 0 || fx >= nx - 1 || fz >= nz - 1) return 0
  const ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz, q = iz * nx + ix
  const a = H[q], b = H[q + 1], c = H[q + nx], d = H[q + nx + 1]
  if (a === 0 && b === 0 && c === 0 && d === 0) return 0
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v
}
/** The free mountain's height above the ground at (x, z) (0 off it, or with it off). */
export function land2H(x: number, z: number): number {
  const H = LAND2.h
  if (!LAND2.on || !H) return 0
  const R = LAND2.r
  const L = LAND2, fx = wrapNear(x, L.x0, (L.nx - 1) * L.step), fz = wrapNear(z, L.z0, (L.nz - 1) * L.step)
  let h = bilin(H, L.nx, L.nz, (fx - L.x0) / L.step, (fz - L.z0) / L.step)
  if (R) h += bilin(R.h, R.nx, R.nz, (wrapNear(x, R.x0, (R.nx - 1) * R.step) - R.x0) / R.step, (wrapNear(z, R.z0, (R.nz - 1) * R.step) - R.z0) / R.step)
  return h
}

/** The gorge's land tile (src/land.ts): heights above the ground, sampled bilinearly — here and in GLSL the
 *  same way (four texel reads, no hardware filtering: the two must agree). */
export const LAND = { on: false, x0: 0, z0: 0, step: 60, nx: 0, nz: 0, h: null as Float32Array | null }
export function setLand(t: { x0: number; z0: number; step: number; nx: number; nz: number; h: Float32Array; soft?: number; peak?: number } | null): void {
  if (!t) { LAND.h = null; LAND.on = false; MOUND_U.uLandBox.value.w = 0; return }
  Object.assign(LAND, { x0: t.x0, z0: t.z0, step: t.step, nx: t.nx, nz: t.nz, h: t.h })
  const tex = new DataTexture(t.h, t.nx, t.nz, RedFormat, FloatType)
  tex.minFilter = tex.magFilter = NearestFilter
  tex.generateMipmaps = false
  tex.needsUpdate = true
  MOUND_U.tLand.value = tex
  {
    // (A mountain's twin softer: coarseOf.)
    const F = 4, soft = t.soft ? coarseOf(t, t.soft, t.peak) : null, fnx = Math.floor((t.nx - 1) / F) + 1, fnz = Math.floor((t.nz - 1) / F) + 1, hf = soft ? soft.hf : new Float32Array(fnx * fnz)
    if (!soft) for (let j = 0; j < fnz; j++) for (let k = 0; k < fnx; k++) {
      // (A tent filter centred on each coarse point: its own cell and half of each neighbour's.)
      // The land's own cells only — the floor's left out of the average (in it, the land spread over the floor
      //  and the river as 400 m teeth). Where the floor is under a far ring's vertex is the vertex's own business
      //  (see landHF): cut off here instead, on the 240 m points, the rings drew every rim as notched steps —
      //  scallops on the skyline, stair-steps from the air.
      let sum = 0, wsum = 0
      for (let dz = -F + 1; dz < F; dz++) for (let dx = -F + 1; dx < F; dx++) {
        const jj = j * F + dz, kk = k * F + dx
        if (jj < 0 || kk < 0 || jj >= t.nz || kk >= t.nx) continue
        const v = t.h[jj * t.nx + kk]
        if (v <= 0) continue
        const w = (F - Math.abs(dx)) * (F - Math.abs(dz))
        sum += v * w; wsum += w
      }
      hf[j * fnx + k] = wsum > 0 ? sum / wsum : 0
    }
    const tf = new DataTexture(hf, fnx, fnz, RedFormat, FloatType)
    tf.minFilter = tf.magFilter = NearestFilter
    tf.generateMipmaps = false
    tf.needsUpdate = true
    MOUND_U.tLandF.value = tf
    MOUND_U.uLandFN.value.set(fnx, fnz, t.step * F, 0)
    const cc = coarseOf({ nx: fnx, nz: fnz, h: hf }, 4, t.peak)
    MOUND_U.tLandFF.value = floatTex(cc.hf, cc.fnx, cc.fnz)
    MOUND_U.uLandFFN.value.set(cc.fnx, cc.fnz, t.step * 16, 0)
  }
  MOUND_U.uLandBox.value.set(t.x0, t.z0, t.step, LAND.on ? 1 : 0)
  MOUND_U.uLandN.value.set(t.nx, t.nz, 0, 0)
}
/** Land on or off (its gorge standing or not): off, groundH is exactly the world's own. */
export function landOn(on: boolean): void { LAND.on = on && !!LAND.h; MOUND_U.uLandBox.value.w = LAND.on ? 1 : 0 }
/** The land's height above the ground at (x, z) (0 off the tile, or with it off). */
export function landH(x: number, z: number): number {
  const H = LAND.h
  if (!LAND.on || !H) return 0
  const fx = (x - LAND.x0) / LAND.step, fz = (z - LAND.z0) / LAND.step
  if (fx < 0 || fz < 0 || fx >= LAND.nx - 1 || fz >= LAND.nz - 1) return 0
  const ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz, q = iz * LAND.nx + ix
  const a = H[q], b = H[q + 1], c = H[q + LAND.nx], d = H[q + LAND.nx + 1]
  if (a === 0 && b === 0 && c === 0 && d === 0) return 0
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v
}
export function setMounds(list: number[]): void {
  MOUNDS.length = 0
  MOUNDS.push(...list.slice(0, MAX_MOUNDS * 4))
  const n = MOUNDS.length / 4
  for (let i = 0; i < MAX_MOUNDS; i++) {
    const u = MOUND_U.uMounds.value[i]
    if (i < n) { u.x = MOUNDS[i * 4]; u.y = MOUNDS[i * 4 + 1]; u.z = MOUNDS[i * 4 + 2]; u.w = MOUNDS[i * 4 + 3] }
    else { u.x = u.y = u.z = 0; u.w = 0 }
  }
  MOUND_U.uMoundCount.value = n
}

/** FLASH FLOOD (docs/FLASHFLOOD.md): its valley, on its own page only — the course follows its line. */
export const FLOOD = COURSE_ID === 'flashflood'
// The valley's line x(z): long gentle meanders (amplitude m, wavelength m, phase), zero at z 0. (The shortest at 80 m, its
// bends ~8 km round: at 150 m — 4.5 km — the field drifted 200 m wide of its dry lane at Mach 6, off the floor.)
const FV: readonly [number, number, number][] = [[900, 31000, 1.7], [380, 13000, 0.4], [80, 5200, 2.1]]
// The river's channel winding across the valley floor, off its line.
const FCH: readonly [number, number, number][] = [[170, 7000, 0.5], [60, 2600, 1.3]]
/** How much of the valley there is at z: all of it over the course and its run-off, none from ~±135 km — where FREE
 *  ROAM's world shift (288 km) moves you on, so the ground there never jumps; the course and its valley recur together. */
export function floodSpan(z: number): number { return smooth(-30000, -15000, z) * (1 - smooth(118000, 133000, z)) }
export function floodValleyX(z: number): number { let x = 0; for (let _k = 0; _k < FV.length; _k++) { const _e = FV[_k], a = _e[0], L = _e[1], ph = _e[2]; x += a * (Math.sin((TAU * z) / L + ph) - Math.sin(ph)); } return x }
function floodChannelX(z: number): number { let x = 0; for (let _k = 0; _k < FCH.length; _k++) { const _e = FCH[_k], a = _e[0], L = _e[1], ph = _e[2]; x += a * Math.sin((TAU * z) / L + ph); } return x }
/** How much of the ground's own swell the valley floor keeps (its own shape rules there). */
function floodDamp(d: number): number { return 0.3 + 0.7 * smooth(300, 950, Math.abs(d)) }
/** The valley's shape across: its floor tilted toward one bank (which, changing every ~8 km: the dry side), the river's
 *  channel winding across it, and walls rising past ±620 m, gently. (From ±430 the field, drifting out of its dry lane
 *  in the bends, met them at Mach 6 — ramps: launched and wrecked, six a race.) */
function floodValleyH(d: number, z: number): number {
  const s = Math.sin((TAU * z) / 16000 + 0.8)
  const cd = d - floodChannelX(z)
  const wall = Math.max(0, Math.abs(d) - 620)
  // (The channel a broad swale, banks ~1.5%: 75 m wide and 4.5 m deep, its banks were 5% ramps — at Mach 6 a 100 m/s
  //  launch on every crossing, and a crooked landing.)
  return 0.015 * s * d - 2.5 * Math.exp(-(cd * cd) / (200 * 200)) + 26 * (1 - Math.exp(-wall / 900))
}
/** FLASH FLOOD's water: where it stands (m) at z, at race time t (s) — the channel's bed under water at the start, the
 *  low side of the floor by half way, all but the high bank's top at the end; deeper downstream. */
export const FLOOD_T = { t: 0 }
// (To 1.2 m over the floor's middle at the end — at 3 m the whole field ran its last 30 s in 2–3 m of water at Mach 3–4,
//  and the race dragged; now the high bank's top stays dry, ~250 m of it, the low side deep.) The JS and the GLSL
//  (floodLevelG) are both made from these: typed twice, a retune of one would have split the drag from the picture.
const FL = { base: -3.0, rise: 3.2, t0: 6, t1: 44, down: 1.0, zDown: 90000 }
export function floodLevel(z: number, t: number): number {
  return FL.base + FL.rise * smooth(FL.t0, FL.t1, t) + FL.down * Math.min(1, Math.max(0, z / FL.zDown))
}
/** FLASH FLOOD's valley on the ground's height h at (x, z) in its own frame (groundH's term). */
function ffH(x: number, z: number, h: number): number {
  const w = floodSpan(z)
  if (w <= 0) return h
  const d = x - floodValleyX(z)
  return h + (h * floodDamp(d) + floodValleyH(d, z) - h) * w
}
/** FLASH FLOOD's valley in MONSOON's open world (FREE ROAM, HUNT on its other pages — docs/FREE-PLACES.md): its own frame
 *  at FF_AT (once in each REBASE), 48 km west of the courses (between them and LOST CITY's); its water held where the race
 *  has it at FF_T s (the title's moment — two thirds of the floor under it). */
export const FF_FREE = BIOME === 'jungle' && !FLOOD
export const FF_AT: [number, number] = [-48000, -10000]
export const FFR = { on: false }
const FF_T = 35
const FFR_BOX = [-6000, 6000, -32000, 135000]
function ffLocal(x: number, z: number): [number, number] | null {
  const px = wrapNear(x, FF_AT[0] + FFR_BOX[0], FFR_BOX[1] - FFR_BOX[0]) - FF_AT[0], pz = wrapNear(z, FF_AT[1] + FFR_BOX[2], FFR_BOX[3] - FFR_BOX[2]) - FF_AT[1]
  return px > FFR_BOX[0] && px < FFR_BOX[1] && pz > FFR_BOX[2] && pz < FFR_BOX[3] ? [px, pz] : null
}
/** A world point in FLASH FLOOD's own frame while its region is on (null off it, or off). */
export function ffLocalPt(x: number, z: number): [number, number] | null { return FF_FREE && FFR.on ? ffLocal(x, z) : null }
/** The valley in its frame: 1 within ~1.6 km of its line over its span (its floor and walls' foot), 0 clear of it. */
function ffCoreK(x: number, z: number): number { return (1 - smooth(1300, 1900, Math.abs(x - floodValleyX(z)))) * floodSpan(z) }
/** FLASH FLOOD's region: no landform or boulder on the valley's floor or its walls' foot. */
export function ffFreeVeto(x: number, z: number, r: number): boolean {
  if (!FF_FREE || !FFR.on) return false
  const l = ffLocal(x, z)
  if (!l) return false
  const d = Math.max(0, Math.abs(l[0] - floodValleyX(l[1])) - r)
  return (1 - smooth(1300, 1900, d)) * floodSpan(l[1]) > 0.02
}
/** FLASH FLOOD's region in GLSL (TERRAIN_GLSL): uFfFree; ffLocalG(p), p in its own frame through the wrap (x = −1e9 off
 *  it, or off); ffLevelG(z), its water held at FF_T. */
const FF_FREE_FNS = `#ifndef FF_FREE_FNS
#define FF_FREE_FNS
#ifdef FREE_OFF
const float uFfFree = 0.0;
#else
uniform float uFfFree;
#endif
vec2 ffLocalG(vec2 p) {
  vec2 o = vec2(${(FF_AT[0] + FFR_BOX[0]).toFixed(1)}, ${(FF_AT[1] + FFR_BOX[2]).toFixed(1)}), sz = vec2(${(FFR_BOX[1] - FFR_BOX[0]).toFixed(1)}, ${(FFR_BOX[3] - FFR_BOX[2]).toFixed(1)});
  vec2 q = p - ${REBASE.toFixed(1)} * floor((p - o - 0.5 * sz) / ${REBASE.toFixed(1)} + 0.5) - vec2(${FF_AT[0].toFixed(1)}, ${FF_AT[1].toFixed(1)});
  return (uFfFree > 0.5 && q.x > ${FFR_BOX[0].toFixed(1)} && q.x < ${FFR_BOX[1].toFixed(1)} && q.y > ${FFR_BOX[2].toFixed(1)} && q.y < ${FFR_BOX[3].toFixed(1)}) ? q : vec2(-1e9);
}
// The valley's line at z (floodValleyX; floodValleyXG is FLASH FLOOD's page's, defined after the ground's functions).
float ffValleyXG(float z) { return ${FV.map(([a, L, ph]) => `${a.toFixed(1)} * (sin(6.2831853 * z / ${L.toFixed(1)} + ${ph.toFixed(3)}) - ${Math.sin(ph).toFixed(6)})`).join(' + ')}; }
float ffLevelG(float z) { if (smoothstep(-30000.0, -15000.0, z) * (1.0 - smoothstep(118000.0, 133000.0, z)) < 0.5) return -1e9; return ${floodLevel(0, FF_T).toFixed(3)} + ${FL.down.toFixed(2)} * clamp(z / ${FL.zDown.toFixed(1)}, 0.0, 1.0); }
#endif
`
export function floodDepth(x: number, z: number): number {
  if (FLOOD) return floodSpan(z) < 0.5 ? 0 : Math.max(0, floodLevel(z, FLOOD_T.t) - groundH(x, z))
  // (LOST CITY: the reed swamp round its causeway — drags as floodwater does, off the causeway's top.)
  if (LOSTC) { const l = lcSwampLevel(x, z); return l > -1e8 ? Math.max(0, l - groundH(x, z)) : 0 }
  return 0
}

/** EJECTA (docs/EJECTA.md): the loop circles an erupting cone — a steep stratovolcano, its summit crater glowing. The
 *  cone's centre (x, z), its base radius and height, and its crater (radius, depth). Local: zero past its base. */
export const EJECTA = COURSE_ID === 'ejecta'
// (Past the loop's far end, not in its middle: circled, it stood at 90° to the view the whole lap — out of sight. Here
//  you race straight at it for half of each lap and pass ~1.4 km from its foot.)
// (5 km high, its summit steeper: at 3.2 km, from 15–24 km off it was no bigger than CINDER's cinder cones round it —
//  the art critic. The course is 8–14 km from its summit: its foot, R, unchanged.)
export const EJ = { cx: 0, cz: -24000, R: 6500, H: 5000, craterR: 700, craterD: 340, k: 2.0 }
function ejH(x: number, z: number, h: number): number {
  // (A box first, then sqrt: hypot in the hot groundH was the slow path.)
  const ex = x - EJ.cx, ez = z - EJ.cz
  if (ex > EJ.R || ex < -EJ.R || ez > EJ.R || ez < -EJ.R) return h
  const d = Math.sqrt(ex * ex + ez * ez)
  if (d >= EJ.R) return h
  const t = 1 - d / EJ.R
  // (A stratovolcano's concave flanks — steep near the top, easing out to the plain — and the crater cut into its top.)
  return h * smooth(0, 0.25, 1 - t) + EJ.H * Math.pow(t, EJ.k) - EJ.craterD * (1 - smooth(EJ.craterR * 0.4, EJ.craterR, d))
}

/** EJECTA's volcano in CINDER's open world (FREE ROAM, HUNT on its other pages — docs/FREE-PLACES.md): its own frame at
 *  EJ_AT (once in each REBASE), the cone at EJ.cx, EJ.cz in it. */
export const EJ_FREE = BIOME === 'lava' && !EJECTA
export const EJ_AT: [number, number] = [60000, 0]
export const EJR = { on: false }
const EJR_BOX = [EJ.cx - EJ.R - 1500, EJ.cx + EJ.R + 1500, EJ.cz - EJ.R - 1500, EJ.cz + EJ.R + 1500]
function ejLocal(x: number, z: number): [number, number] | null {
  const px = wrapNear(x, EJ_AT[0] + EJR_BOX[0], EJR_BOX[1] - EJR_BOX[0]) - EJ_AT[0], pz = wrapNear(z, EJ_AT[1] + EJR_BOX[2], EJR_BOX[3] - EJR_BOX[2]) - EJ_AT[1]
  return px > EJR_BOX[0] && px < EJR_BOX[1] && pz > EJR_BOX[2] && pz < EJR_BOX[3] ? [px, pz] : null
}
/** A world point in EJECTA's own frame while its region is on (null off it, or off). */
export function ejLocalPt(x: number, z: number): [number, number] | null { return EJ_FREE && EJR.on ? ejLocal(x, z) : null }
/** EJECTA's region: nothing placed for the plain on the cone (a landform on a 5 km volcano's flank would float or sink). */
export function ejFreeVeto(x: number, z: number, r: number): boolean {
  if (!EJ_FREE || !EJR.on) return false
  const l = ejLocal(x, z)
  return !!l && Math.hypot(l[0] - EJ.cx, l[1] - EJ.cz) - r < EJ.R + 300
}
const EJ_FREE_FNS = `#ifndef EJ_FREE_FNS
#define EJ_FREE_FNS
#ifdef FREE_OFF
const float uEjFree = 0.0;
#else
uniform float uEjFree;
#endif
vec2 ejLocalG(vec2 p) {
  vec2 o = vec2(${(EJ_AT[0] + EJR_BOX[0]).toFixed(1)}, ${(EJ_AT[1] + EJR_BOX[2]).toFixed(1)}), sz = vec2(${(EJR_BOX[1] - EJR_BOX[0]).toFixed(1)}, ${(EJR_BOX[3] - EJR_BOX[2]).toFixed(1)});
  vec2 q = p - ${REBASE.toFixed(1)} * floor((p - o - 0.5 * sz) / ${REBASE.toFixed(1)} + 0.5) - vec2(${EJ_AT[0].toFixed(1)}, ${EJ_AT[1].toFixed(1)});
  return (uEjFree > 0.5 && q.x > ${EJR_BOX[0].toFixed(1)} && q.x < ${EJR_BOX[1].toFixed(1)} && q.y > ${EJR_BOX[2].toFixed(1)} && q.y < ${EJR_BOX[3].toFixed(1)}) ? q : vec2(-1e9);
}
#endif
`

/** CLOUD FOREST (docs/CLOUDFOREST.md): the line climbs a ridge out of the river floor, up through the cloud to a summit
 *  over it. Ramps: [start z, length, rise] (m) — smoothsteps, ≤ 3.6% at their steepest and each crest a kilometre or
 *  more round (the hover lets go only where the grade changes ~5% inside 40 m: none here). The ridge's top ±`top`
 *  wide, its flanks falling `flank` (a grade) to the plain; peaks off the line [z, lateral, height, radius] stand out of
 *  the cloud as islands. The cloud a slab `base`–`ceil` m. All over the span z −20…135 km only (FLASH FLOOD's rule). */
export const CFOREST = COURSE_ID === 'cloudforest'
/** CLOUD FOREST in MONSOON's open world (FREE ROAM, HUNT on its other pages — docs/FREE-PLACES.md): its ridge and island
 *  peaks stand with their own frame at CF_AT, fixed in the world as POLAR SHELF's massif is (once in each REBASE of the
 *  wrap), on when CFR.on (and uCfFree). The races there were laid without it. (The user, 2026-12-11: "i love cloud forest —
 *  are these explorable in free roam, like the mountains of the polar shelf?" — all the new race places, one at a time.) */
export const CF_FREE = BIOME === 'jungle' && !CFOREST
export const CF_AT: [number, number] = [96000, -12000]
export const CFR = { on: false }
/** CLOUD FOREST's region in GLSL (TERRAIN_GLSL and SKY_GLSL both, guarded): uCfFree; cfLocalG(p), p in its own frame
 *  through the wrap (x = −1e9 off it); cfCamL(), the camera there; cfRegW(w), how much a world point is in it (soft over
 *  its last 3 km), × uCfFree. */
const CF_FREE_FNS = `#ifndef CF_FREE_FNS
#define CF_FREE_FNS
#ifdef FREE_OFF
// (FREE_OFF: the ground while the open world's places are off — World.setFreeOff: their code folds away.)
const float uCfFree = 0.0;
#else
uniform float uCfFree;
#endif
vec2 cfLocalG(vec2 p) {
  vec2 o = vec2(${(96000 - 30000).toFixed(1)}, ${(-12000 - 20000).toFixed(1)}), sz = vec2(62000.0, 155000.0);
  vec2 q = p - ${REBASE.toFixed(1)} * floor((p - o - 0.5 * sz) / ${REBASE.toFixed(1)} + 0.5) - vec2(96000.0, -12000.0);
  return (q.x > -30000.0 && q.x < 32000.0 && q.y > -20000.0 && q.y < 135000.0) ? q : vec2(-1e9);
}
vec3 cfCamL() { vec2 q = cfLocalG(cameraPosition.xz); return vec3(q.x, cameraPosition.y, q.y); }
float cfRegW(vec3 w) {
  vec2 q = cfLocalG(w.xz);
  if (q.x < -1e8) return 0.0;
  return uCfFree * smoothstep(-30000.0, -27000.0, q.x) * (1.0 - smoothstep(29000.0, 32000.0, q.x)) * smoothstep(-20000.0, -17000.0, q.y) * (1.0 - smoothstep(132000.0, 135000.0, q.y));
}
#endif`
/** CLOUD FOREST's region: a world point in its own frame (CF_AT), or null off it. */
const CFR_BOX = [-30000, 32000, -20000, 135000]
function cfLocal(x: number, z: number): [number, number] | null {
  const px = wrapNear(x, CF_AT[0] + CFR_BOX[0], CFR_BOX[1] - CFR_BOX[0]) - CF_AT[0], pz = wrapNear(z, CF_AT[1] + CFR_BOX[2], CFR_BOX[3] - CFR_BOX[2]) - CF_AT[1]
  return px > CFR_BOX[0] && px < CFR_BOX[1] && pz > CFR_BOX[2] && pz < CFR_BOX[3] ? [px, pz] : null
}
export const CF = {
  // Six of 209 m up to a bench ~35 m under the cloud's top (in a swell of it: terrain.ts cfLipK); THE BREAK's lip at its end (the race's first jump), a col
  // 70 m deep past it, full of cloud, and the summit ridge's foot rising out of the cloud beyond — steep where you are
  // in the air over it, gentle where you come down: you launch out of the white and land over it. Then the summit
  // ridge: a ramp to a bench, the second jump over a notch the same way, and the last steep pitch to a crest at the
  // finish, the ground falling away past it.
  // (Six of 230 m until round 1: the line climbed out of the cloud's top 4 km before the jump, mid-ramp, and both jumps
  //  sat on 6% faces — the rising ground caught the craft within half a second. At Mach 10 a landing on rising ground
  //  costs speed by its grade — 6% of it on a 5% face — so the far sides ease off where the flights come down.)
  ramps: [[13000, 6000, 209], [20300, 6000, 209], [27600, 6000, 209], [34900, 6000, 209], [42200, 6000, 209], [49500, 6000, 209],
    [57400, 1200, -70], [58400, 1900, 120], [59800, 5000, 88], [64000, 4500, 300],
    [68900, 1000, -40], [69700, 1400, 70], [70600, 4000, 50], [74800, 5500, 380], [81400, 5000, -260]] as [number, number, number][],
  // (The top 550 m each side of the line, its flanks steep, and no tall forest on it: a top ±900 m under the canopy
  //  showed nothing of the climb — you look out over the flanks' crowns, falling away, to the cloud.)
  // (The flanks concave — 60% right off the top's edge, easing to the plain: a smoothstep flank began gently, and from
  //  10 m over the top its convex shoulder hid everything under the horizon, the cloud sea included.)
  top: 550, wk: 3.3,
  // Island peaks out of the cloud sea (z, off the line, height, radius): steep, ridged — spurs and gullies round them —
  // H·e^(−2ρ·f(θ)), faded out by 3 radii. (Gaussians until round 1: low domes, turtle shells, and a cliff at 3r.)
  peaks: [[52000, -9000, 2400, 4400], [58000, 12000, 2800, 5600], [66000, -14000, 2300, 3800], [74000, 10500, 3100, 6200], [84000, -6500, 2700, 4800], [96000, 15000, 3500, 7500], [70000, 26000, 2200, 5000], [40000, 16000, 2000, 5600]] as [number, number, number, number][],
  base: 700, ceil: 1300,
  // The top narrows to an arête over the cloud (550 → 400 m each side).
  narrow: [60000, 70000, 150] as [number, number, number],
  // Over the cloud the top is crowned — falling k·d² from the line (2.5e-4: 40 m at 400 m): from 10 m up a flat top's
  // edge hid everything more than 1.4° under the horizon; crowned, the ground curves away and the sea shows from ~6°.
  crown: [55000, 60000, 2.5e-4] as [number, number, number],
}
const CF_LINE: readonly [number, number, number][] = [[1200, 40000, 0.6], [300, 14000, 2.0]]
/** The ridge's top is open (no canopy, landform or track-lining tree on it) once it has risen this far (m, eased). */
const CF_OPEN = [120, 300]
/** true on the ridge's open top (a tree of radius r would stand on it). */
/** The ridge's top's half-width at z (m). */
export function cfTopW(z: number): number { return CF.top - CF.narrow[2] * smooth(CF.narrow[0], CF.narrow[1], z) }
export function cfTop(x: number, z: number, r: number): boolean {
  if (!CFOREST) return false
  // (Over the cloud: past the treeline, nothing tall — tall trees on the flanks hid the cloud sea.)
  if (Math.abs(z) < 200000 && groundH(x, z) > CF.ceil - 40) return true
  if (cfRise(z) < CF_OPEN[0]) return false
  return Math.abs(x - cfLineX(z)) < cfTopW(z) + r
}
/** CLOUD FOREST's line x(z): gentle meanders, radius ≥ ~11 km (zero at z 0). */
export function cfLineX(z: number): number { let x = 0; for (let _k = 0; _k < CF_LINE.length; _k++) { const _e = CF_LINE[_k], a = _e[0], L = _e[1], ph = _e[2]; x += a * (Math.sin((TAU * z) / L + ph) - Math.sin(ph)); } return x }
/** The ridge's height along the line (m). */
export function cfRise(z: number): number { let h = 0; for (let _k = 0; _k < CF.ramps.length; _k++) { const _e = CF.ramps[_k], z0 = _e[0], L = _e[1], dh = _e[2]; h += dh * smooth(z0, z0 + L, z); } return h }
const cfSpan = (z: number) => smooth(-20000, -8000, z) * (1 - smooth(120000, 135000, z))
/** The peaks' spurs and gullies: their radius scaled by direction (the GLSL cfAddG, the same). */
const cfPeakF = (a: number, i: number) => 1 + 0.22 * Math.sin(3 * a + i * 1.7) + 0.12 * Math.sin(5 * a + i * 3.4)
/** CLOUD FOREST's ridge and island peaks over the plain (m), before the span's fade. */
function cfAdd(x: number, z: number): number {
  const R = cfRise(z), tw = cfTopW(z), d = Math.abs(x - cfLineX(z))
  const t = Math.min(1, Math.max(0, (d - tw) / (1 + R * CF.wk)))
  const dc = Math.min(d, tw)
  // (The crown fades down the flanks with the ridge: taken off everywhere past the top it sank the whole plain 40–75 m
  //  and left cliffs round the peaks.)
  let add = (R - CF.crown[2] * smooth(CF.crown[0], CF.crown[1], z) * dc * dc) * (1 - t) * (1 - t)
  for (let i = 0; i < CF.peaks.length; i++) {
    const PK = CF.peaks[i], pz = PK[0], lat = PK[1], H = PK[2], r = PK[3]
    const dx = x - (cfLineX(pz) + lat) + 0.01, dz = z - pz, q = (dx * dx + dz * dz) / (r * r)
    if (q >= 9) continue
    add = Math.max(add, H * Math.exp(-2 * Math.sqrt(q) * cfPeakF(Math.atan2(dz, dx), i)) * (1 - smooth(4, 9, q)))
  }
  return add
}
function cfH(x: number, z: number, h: number): number {
  const w = cfSpan(z)
  return w <= 0 ? h : h + cfAdd(x, z) * w
}
/** A world point in CLOUD FOREST's own frame while its region is on in MONSOON's open world (null off it, or off). */
export function cfLocalPt(x: number, z: number): [number, number] | null { return CF_FREE && CFR.on ? cfLocal(x, z) : null }
/** Within m metres of CLOUD FOREST's region in MONSOON's open world (its sea is drawn from there). */
export function cfRegNear(x: number, z: number, m: number): boolean {
  if (!CF_FREE || !CFR.on) return false
  const px = wrapNear(x, CF_AT[0] + CFR_BOX[0] - m, CFR_BOX[1] - CFR_BOX[0] + 2 * m) - CF_AT[0], pz = wrapNear(z, CF_AT[1] + CFR_BOX[2] - m, CFR_BOX[3] - CFR_BOX[2] + 2 * m) - CF_AT[1]
  return px > CFR_BOX[0] - m && px < CFR_BOX[1] + m && pz > CFR_BOX[2] - m && pz < CFR_BOX[3] + m
}
/** CLOUD FOREST's region in MONSOON's open world: nothing placed for the plain (landforms, boulders) where its ridge or a
 *  peak stands ≳ 15 m over it (they would float, or be buried, as it comes and goes with FREE ROAM). */
export function cfFreeVeto(x: number, z: number, r: number): boolean {
  if (!CF_FREE || !CFR.on) return false
  const l = cfLocal(x, z)
  return !!l && cfAdd(l[0], l[1]) * cfSpan(l[1]) > 15 - r * 0.05
}
/** CLOUD FOREST: no rivers on the ridge or up the peaks (0 where they stand ≳ 150 m over the plain). */
export function cfRiverK(x: number, z: number): number {
  const w = cfSpan(z)
  return w <= 0 ? 1 : 1 - smooth(30, 150, cfAdd(x, z) * w)
}

/** SULPHUR SPRINGS (docs/SULPHUR.md): CINDER's hydrothermal basin. An ellipse round the line's middle (`cz`, half-length
 *  `rz` along it, `rx` across): a rim `rimH` over the plain, the near wall a stair of terraces down to the floor (`floor`
 *  under the plain), the far wall one long ramp back up; on the floor, lakes of acid water at `lake` — water you ride
 *  on (the ground is its level where the floor dips under it). `t` = the ellipse's radius (1 the rim's crest). */
export const SULPH = COURSE_ID === 'sulphur'
export const SU = {
  cz: 40000, rz: 24000, rx: 9000, rimH: 130, floor: -260, outer: 1.145,
  // The near wall: risers [count, width (m)], spaced evenly from the rim's crest to the floor's edge (ρ in metres along z).
  // (Steep going down — a sag never launches; the far wall climbs as one ramp, ≤ 5.6%: a riser climbed at Mach 10 is a
  //  crest that throws the craft.)
  steps: 8, riser: 450, stair: [24000, 13925], ramp: [13000, 23400],
  lake: -271,
  // Hot springs on the line (lateral, z, radius): pools 120–350 m across in rings of colour, steam over each — where the
  // racer sees them (30–90 m ones were 2 px from 4 m up, the lakes 1 km off invisible — the art critic).
  // (The fourth off the lake: on the water it was never drawn — round 2.)
  springs: [[-140, 29400, 180], [190, 31600, 240], [-60, 34300, 300], [-260, 36400, 150], [-210, 41300, 260], [80, 43300, 200], [-150, 45200, 140], [170, 52300, 170]] as [number, number, number][],
  // The great vents: columns of steam 1.7–2.3 km tall over the near half of the basin, seen from the flats over the rim.
  vents: [[-2600, 19000, 62], [3400, 21500, 70], [-1500, 24500, 58], [4800, 26800, 66], [-4200, 28500, 74], [1800, 30500, 60], [-3300, 33800, 68], [5200, 35500, 55]] as [number, number, number][],
  // Bowls in the floor (lateral off the line, z, depth, radius): flooded, they are the lakes — the widest on the line.
  bowls: [[0, 38500, 26, 2600], [-2300, 31500, 22, 1500], [2600, 33500, 24, 1700], [-3400, 42500, 28, 2100], [3800, 44500, 20, 1400], [1900, 29800, 16, 1000], [-1700, 46600, 18, 1100], [5200, 39500, 30, 2400], [-5600, 36200, 30, 2600]] as [number, number, number, number][],
}
// (Its 11 km wiggle 100 m, not 250: on top of the long swing it made a 9.7 km bend at 42–43 km coming off the lake at
//  Mach 10.5, and six of ten went wide of gate 9 — the code critic.)
const SU_LINE: readonly [number, number, number][] = [[900, 36000, 0.9], [100, 11000, 2.4]]
/** SULPHUR SPRINGS' line x(z) (zero at z 0). */
export function suLineX(z: number): number { let x = 0; for (let _k = 0; _k < SU_LINE.length; _k++) { const _e = SU_LINE[_k], a = _e[0], L = _e[1], ph = _e[2]; x += a * (Math.sin((TAU * z) / L + ph) - Math.sin(ph)); } return x }
/** The basin's radius at (x, z): 0 its middle, 1 the rim's crest (an ellipse round the line). */
export function suT(x: number, z: number): number { const d = (x - suLineX(z)) / SU.rx, e = (z - SU.cz) / SU.rz; return Math.sqrt(d * d + e * e) }
/** How far into the floor (0 on the rim and walls, 1 on the floor): the walls' drop done. */
function suS(t: number, dz: number): number {
  const r = t * SU.rz
  let st = 0
  for (let k = 0; k < SU.steps; k++) { const rk = SU.stair[0] - ((SU.stair[0] - SU.stair[1] - SU.riser) / (SU.steps - 1)) * k; st += 1 - smooth(rk - SU.riser, rk, r) }
  st /= SU.steps
  const wE = 1 - smooth(-6000, 6000, dz)
  return wE * st + (1 - wE) * (1 - smooth(SU.ramp[0], SU.ramp[1], r))
}
/** Soft max (k: how wide the blend, m): the lakes' shore a smooth fold, never a crease. */
const smax = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25 }
/** The floor's own relief and its bowls (m, before the lakes), on the floor only. */
function suFloor(x: number, z: number): number {
  let f = 7 * Math.sin(x / 1300 + 0.7) * Math.sin(z / 1700 + 1.9) + 4 * Math.sin(x / 610 + z / 890 + 2.6)
  const lx = suLineX(z)
  for (let _k = 0; _k < SU.bowls.length; _k++) { const _e = SU.bowls[_k], lat = _e[0], bz = _e[1], dep = _e[2], r = _e[3];  const dx = x - (lx + lat), dzb = z - bz, q = (dx * dx + dzb * dzb) / (r * r); if (q < 4) f -= dep * Math.exp(-q) * (1 - smooth(2, 4, q)) }
  return f
}
/** The basin over the plain: the ground's own relief damped on the floor, the rim, the walls, the floor (raw). */
function suRaw(x: number, z: number, h: number): number {
  const t = suT(x, z)
  if (t >= SU.outer) return h
  if (t >= 1) return h + SU.rimH * (1 - smooth(1, SU.outer, t))
  const S = suS(t, z - SU.cz)
  return h * (1 - 0.85 * S) + SU.rimH + (SU.floor - SU.rimH) * S + suFloor(x, z) * S
}
function suH(x: number, z: number, h: number): number {
  const r = suRaw(x, z, h)
  return suT(x, z) < 0.62 ? smax(r, SU.lake, 4) : r
}

/** SULPHUR SPRINGS' basin in CINDER's open world (FREE ROAM, HUNT on its other pages — docs/FREE-PLACES.md): its own frame
 *  at SU_AT (once in each REBASE). */
export const SU_FREE = BIOME === 'lava' && !SULPH
export const SU_AT: [number, number] = [-80000, -40000]
export const SUR = { on: false }
const SUR_BOX = [-15000, 15000, SU.cz - SU.rz * SU.outer - 2000, SU.cz + SU.rz * SU.outer + 2000]
function suLocal(x: number, z: number): [number, number] | null {
  const px = wrapNear(x, SU_AT[0] + SUR_BOX[0], SUR_BOX[1] - SUR_BOX[0]) - SU_AT[0], pz = wrapNear(z, SU_AT[1] + SUR_BOX[2], SUR_BOX[3] - SUR_BOX[2]) - SU_AT[1]
  return px > SUR_BOX[0] && px < SUR_BOX[1] && pz > SUR_BOX[2] && pz < SUR_BOX[3] ? [px, pz] : null
}
/** A world point in SULPHUR SPRINGS' own frame while its region is on (null off it, or off). */
export function suLocalPt(x: number, z: number): [number, number] | null { return SU_FREE && SUR.on ? suLocal(x, z) : null }
/** SULPHUR SPRINGS' region: no lava river in the basin or on its rim (its page's rule, in its frame). */
function suRiverFree(x: number, z: number): number { const l = suLocal(x, z); return l ? smooth(1.05, 1.25, suT(l[0], l[1])) : 1 }
/** SULPHUR SPRINGS' region: nothing placed for the plain in the basin or on its rim. */
export function suFreeVeto(x: number, z: number, r: number): boolean {
  if (!SU_FREE || !SUR.on) return false
  const l = suLocal(x, z)
  return !!l && suT(l[0], l[1]) < SU.outer + 0.06 + r / SU.rx
}
/** SULPHUR SPRINGS' region in GLSL (TERRAIN_GLSL and SKY_GLSL, guarded): uSuFree; suLocalG(p), p in its own frame through
 *  the wrap (far off it, or off — its basin's radius there is huge: everything of the basin's is off). */
const SU_FREE_FNS = `#ifndef SU_FREE_FNS
#define SU_FREE_FNS
#ifdef FREE_OFF
const float uSuFree = 0.0;
#else
uniform float uSuFree;
#endif
vec2 suLocalG(vec2 p) {
  vec2 o = vec2(${(SU_AT[0] + SUR_BOX[0]).toFixed(1)}, ${(SU_AT[1] + SUR_BOX[2]).toFixed(1)}), sz = vec2(${(SUR_BOX[1] - SUR_BOX[0]).toFixed(1)}, ${(SUR_BOX[3] - SUR_BOX[2]).toFixed(1)});
  vec2 q = p - ${REBASE.toFixed(1)} * floor((p - o - 0.5 * sz) / ${REBASE.toFixed(1)} + 0.5) - vec2(${SU_AT[0].toFixed(1)}, ${SU_AT[1].toFixed(1)});
  return (uSuFree > 0.5 && q.x > ${SUR_BOX[0].toFixed(1)} && q.x < ${SUR_BOX[1].toFixed(1)} && q.y > ${SUR_BOX[2].toFixed(1)} && q.y < ${SUR_BOX[3].toFixed(1)}) ? q : vec2(-1e9);
}
#endif
`

/** DAWN BALLOONS (docs/BALLOONS.md): a long valley — its floor ±`floor` m round the line (narrowing to `floorHead` up the
 *  head), walls rising `wall` m beyond it over `wallW` m, and past their crest the land falling back to the plain over
 *  `out` (so the valley is a valley, not a plateau round the planet — the code critic); at its head a climb (`climb`:
 *  start z, length, rise) to a ridge crest, the walls falling away over `open` so the crest is open to the sky, and past
 *  it the ground falling away (`crest`: start z, length, fall) toward the valley beyond. */
export const BALLOONS = COURSE_ID === 'balloons'
export const BV = {
  floor: 1700, floorHead: 1000, wall: 650, wallW: 3500, out: [2600, 9000] as [number, number],
  climb: [48000, 10000, 430] as [number, number, number],
  crest: [59500, 5000, 150] as [number, number, number],
  open: [54000, 60500] as [number, number],
}
const BV_LINE: readonly [number, number, number][] = [[600, 32000, 0.6], [140, 9000, 2.2]]
/** DAWN BALLOONS' line x(z) (zero at z 0). */
export function bvLineX(z: number): number { let x = 0; for (let _k = 0; _k < BV_LINE.length; _k++) { const _e = BV_LINE[_k], a = _e[0], L = _e[1], ph = _e[2]; x += a * (Math.sin((TAU * z) / L + ph) - Math.sin(ph)); } return x }
/** The floor's height over the plain at z: the climb to the ridge, and past the crest the fall. */
export function bvRise(z: number): number { return BV.climb[2] * smooth(BV.climb[0], BV.climb[0] + BV.climb[1], z) - BV.crest[2] * smooth(BV.crest[0], BV.crest[0] + BV.crest[1], z) }
/** The floor's half-width at z. */
export function bvFloorW(z: number): number { return BV.floor - (BV.floor - BV.floorHead) * smooth(46000, 56000, z) }
/** The walls' height at z (falling away over the head). */
const bvWallH = (z: number) => BV.wall * (1 - smooth(BV.open[0], BV.open[1], z))
/** The valley's span along z. */
const bvSpan = (z: number) => smooth(-12000, -4000, z) * (1 - smooth(80000, 90000, z))
/** How much of the valley's land a point is in, d off the line (1 floor and walls … 0 the plain beyond). */
const bvInD = (d: number, fw: number) => 1 - smooth(fw + BV.wallW + BV.out[0], fw + BV.wallW + BV.out[1], d)
/** How much a point is in the valley (its shade, its mist): 0 out on the plain or past either end. */
export function bvInV(x: number, z: number): number { return bvSpan(z) * bvInD(Math.abs(x - bvLineX(z)), bvFloorW(z)) }
/** DAWN BALLOONS: no rivers up the walls (pale roads curving up the hillsides) nor on the line up the climb (it ran on a
 *  lake) — the art critic. 0 there, 1 elsewhere. */
export function bvRiverK(x: number, z: number): number {
  const d = Math.abs(x - bvLineX(z)), fw = bvFloorW(z)
  // (And none along the line from the grid to the crest: the grid stood on a river, the line ran ~3 km on a reed lake
  //  like RIVERRUN's — round 2.)
  return (1 - smooth(fw * 0.8, fw + 300, d) * bvInD(d, fw)) * (1 - smooth(-3000, -2000, z) * (1 - smooth(60000, 61000, z)) * (1 - smooth(400, 600, d)))
}
/** How high the ridge's shadow reaches at z (m): the sun clearing the ridge ahead as the race goes — the walls' tops lit
 *  from the start, the light coming down them, the floor in the sun from ~54 km (the art critic: one camera-wide dimming
 *  read as an exposure change, not light arriving). */
export function bvShadeH(z: number): number { return bvRise(z) + 560 - 600 * smooth(4000, 54000, z) }
/** The sun's share at a point (1 lit … 0 in the ridge's shadow; 1 off the valley). */
export function bvLitK(x: number, y: number, z: number): number { const sh = bvShadeH(z), k = bvInV(x, z); return 1 - k * (1 - smooth(sh - 40, sh + 40, y)) }
/** DAWN BALLOONS' valley in VERDANT's open world (FREE ROAM, HUNT on its other pages — docs/FREE-PLACES.md): its own frame
 *  at BV_AT (once in each REBASE). The valley only — its dawn and its balloons are its page's. */
export const BV_FREE = BIOME === 'forest' && !BALLOONS
export const BV_AT: [number, number] = [-70000, -20000]
export const BVR = { on: false }
const BVR_BOX = [-14000, 14000, -13000, 91000]
function bvLocal(x: number, z: number): [number, number] | null {
  const px = wrapNear(x, BV_AT[0] + BVR_BOX[0], BVR_BOX[1] - BVR_BOX[0]) - BV_AT[0], pz = wrapNear(z, BV_AT[1] + BVR_BOX[2], BVR_BOX[3] - BVR_BOX[2]) - BV_AT[1]
  return px > BVR_BOX[0] && px < BVR_BOX[1] && pz > BVR_BOX[2] && pz < BVR_BOX[3] ? [px, pz] : null
}
/** A world point in DAWN BALLOONS' own frame while its region is on (null off it, or off). */
export function bvLocalPt(x: number, z: number): [number, number] | null { return BV_FREE && BVR.on ? bvLocal(x, z) : null }
/** DAWN BALLOONS' region: its page's river rule in its frame. */
function bvRiverFree(x: number, z: number): number { const l = bvLocal(x, z); return l ? bvRiverK(l[0], l[1]) : 1 }
/** DAWN BALLOONS' region: nothing placed for the plain on its floor or up its walls (a 600 m dome stood on its meadow). */
export function bvFreeVeto(x: number, z: number, r: number): boolean {
  if (!BV_FREE || !BVR.on) return false
  const l = bvLocal(x, z)
  if (!l) return false
  const d = Math.abs(l[0] - bvLineX(l[1])), fw = bvFloorW(l[1])
  return bvSpan(l[1]) > 0.02 && d - r < fw + BV.wallW + BV.out[1]
}
const BV_FREE_FNS = `#ifndef BV_FREE_FNS
#define BV_FREE_FNS
#ifdef FREE_OFF
const float uBvFree = 0.0;
#else
uniform float uBvFree;
#endif
vec2 bvLocalG(vec2 p) {
  vec2 o = vec2(${(BV_AT[0] + BVR_BOX[0]).toFixed(1)}, ${(BV_AT[1] + BVR_BOX[2]).toFixed(1)}), sz = vec2(${(BVR_BOX[1] - BVR_BOX[0]).toFixed(1)}, ${(BVR_BOX[3] - BVR_BOX[2]).toFixed(1)});
  vec2 q = p - ${REBASE.toFixed(1)} * floor((p - o - 0.5 * sz) / ${REBASE.toFixed(1)} + 0.5) - vec2(${BV_AT[0].toFixed(1)}, ${BV_AT[1].toFixed(1)});
  return (uBvFree > 0.5 && q.x > ${BVR_BOX[0].toFixed(1)} && q.x < ${BVR_BOX[1].toFixed(1)} && q.y > ${BVR_BOX[2].toFixed(1)} && q.y < ${BVR_BOX[3].toFixed(1)}) ? q : vec2(-1e9);
}
#endif
`
function bvH(x: number, z: number, h: number): number {
  const w = bvSpan(z)
  if (w <= 0) return h
  const d = Math.abs(x - bvLineX(z)), fw = bvFloorW(z), wall = smooth(fw, fw + BV.wallW, d), xk = bvInD(d, fw)
  // (The floor's own relief damped to a meadow's: the meadows read flat, the walls steep.)
  return h * (1 - 0.6 * w * (1 - wall)) + w * xk * (bvRise(z) + bvWallH(z) * wall * wall * (3 - 2 * wall))
}

/** GIANTS (docs/GIANTS.md): VERDANT's grove of giant trees. The line `giLineX`; the grove over `span` (z, m); fallen giants
 *  across the line as ridges in the ground (z, height, half-length across, radius along) — ramps, the logs drawn on them
 *  (src/giants.ts); the hollow giant lying along the line over `hollow` [z0, z1, inner radius]. */
export const GIANTS = COURSE_ID === 'giants'
export const GI = {
  span: [9000, 62000] as [number, number],
  // (A berm H·e^(−u²) along the run, r 85, and a dip 26 m deep 60 m past its crest — the course mounds' shape that
  //  launches at Mach 10: a sqrt ridge with a vertical foot launched half the field and hopped the rest. At 15, 22.5
  //  and 54 km: the one at 33 km landed its flights in the hollow giant's mouth — the code critic.)
  logs: [[15000, 36, 700, 85], [22500, 38, 650, 85], [54000, 37, 750, 85]] as [number, number, number, number][],
  // (On the straightest stretch, 13 km round: at 36.5 km, in a 7.8 km bend, the field cut the corner and slid along its
  //  outside.)
  hollow: [41500, 42600, 120] as [number, number, number],
}
const GI_LINE: readonly [number, number, number][] = [[700, 30000, 0.4], [200, 9000, 1.9]]
/** GIANTS' line x(z) (zero at z 0). */
export function giLineX(z: number): number { let x = 0; for (let _k = 0; _k < GI_LINE.length; _k++) { const _e = GI_LINE[_k], a = _e[0], L = _e[1], ph = _e[2]; x += a * (Math.sin((TAU * z) / L + ph) - Math.sin(ph)); } return x }
/** GIANTS: no river under the hollow giant (its floor is the tunnel's; 0 there, 1 elsewhere). */
/** GIANTS' grove in VERDANT's open world (FREE ROAM, HUNT on every VERDANT page, its own too — docs/FREE-PLACES.md): its
 *  own frame at GI_AT (once in each REBASE); the fallen giants' ridges here, the grove itself built by main.ts (buildGrove).
 *  (Its own page's grove stays with its race: in its FREE ROAM WHITEWATER's gorge stands over its first 13 km.) */
export const GI_FREE = BIOME === 'forest'
export const GI_AT: [number, number] = [70000, -30000]
export const GIR = { on: false }
const GIR_BOX = [-4500, 4500, 5000, 67000]
function giLocal(x: number, z: number): [number, number] | null {
  const px = wrapNear(x, GI_AT[0] + GIR_BOX[0], GIR_BOX[1] - GIR_BOX[0]) - GI_AT[0], pz = wrapNear(z, GI_AT[1] + GIR_BOX[2], GIR_BOX[3] - GIR_BOX[2]) - GI_AT[1]
  return px > GIR_BOX[0] && px < GIR_BOX[1] && pz > GIR_BOX[2] && pz < GIR_BOX[3] ? [px, pz] : null
}
/** A world point in GIANTS' own frame while its region is on (null off it, or off). */
export function giLocalPt(x: number, z: number): [number, number] | null { return GI_FREE && GIR.on ? giLocal(x, z) : null }
/** GIANTS' region: no landform or boulder in the grove (±2.6 km of its line over its span). */
export function giFreeVeto(x: number, z: number, r: number): boolean {
  if (!GI_FREE || !GIR.on) return false
  const l = giLocal(x, z)
  return !!l && l[1] > GI.span[0] - 1500 && l[1] < GI.span[1] + 1500 && Math.abs(l[0] - giLineX(l[1])) - r < 2600
}
const GI_FREE_FNS = `#ifndef GI_FREE_FNS
#define GI_FREE_FNS
#ifdef FREE_OFF
const float uGiFree = 0.0;
#else
uniform float uGiFree;
#endif
vec2 giLocalG(vec2 p) {
  vec2 o = vec2(${(GI_AT[0] + GIR_BOX[0]).toFixed(1)}, ${(GI_AT[1] + GIR_BOX[2]).toFixed(1)}), sz = vec2(${(GIR_BOX[1] - GIR_BOX[0]).toFixed(1)}, ${(GIR_BOX[3] - GIR_BOX[2]).toFixed(1)});
  vec2 q = p - ${REBASE.toFixed(1)} * floor((p - o - 0.5 * sz) / ${REBASE.toFixed(1)} + 0.5) - vec2(${GI_AT[0].toFixed(1)}, ${GI_AT[1].toFixed(1)});
  return (uGiFree > 0.5 && q.x > ${GIR_BOX[0].toFixed(1)} && q.x < ${GIR_BOX[1].toFixed(1)} && q.y > ${GIR_BOX[2].toFixed(1)} && q.y < ${GIR_BOX[3].toFixed(1)}) ? q : vec2(-1e9);
}
#endif
`
export function giRiverK(x: number, z: number): number {
  const z0 = GI.hollow[0], z1 = GI.hollow[1], R = GI.hollow[2]
  return 1 - (1 - smooth(z1, z1 + 300, z)) * smooth(z0 - 300, z0, z) * (1 - smooth(R + 60, R + 220, Math.abs(x - giLineX(z))))
}

/** BLACK ICE (docs/BLACKICE.md): a lake of clear ice along the line `biLineX` — flat at `level` over `span` (z: its near
 *  shore's foot to its far shore's), `half` m either side, narrowing to `narrow` through THE NARROWS (z from, z to, half),
 *  its shores `shoreZ` / `shoreW` m of slope (≤ 2%: a steeper shore is a ramp at Mach 10); the narrows' banks rising
 *  `banks` m beyond. Pressure ridges across it (z, height, half-length across, radius along): ramps — a berm, and past
 *  its crest an open lead (the course mounds' launching shape: GIANTS' fallen giants), the slabs heaped on it off the
 *  line (src/blackice.ts). */
export const BLACKI = COURSE_ID === 'blackice'
export const BI = {
  span: [7000, 61000] as [number, number],
  shoreZ: 2500,
  level: -26,
  half: 4800,
  // (±900 through the narrows, its banks rising 200–800 m past its shore: at ±1350 with a 1.5 km shore they were low hills
  //  4–7° tall — only the minimap showed a channel. The field swings to ±370 there.)
  narrow: [49000, 52500, 900] as [number, number, number],
  shoreW: 1500, shoreNarrow: 400,
  banks: 420,
  // (15.5 km apart: a Mach 10 flight off the first lands 11.4 km on — at 11.5 km apart it came down on the second's face,
  //  and faster it flew over it — the code critic. A broad berm, r 200, the lead 250 m past its crest: with r 85 and the
  //  lead at 60 m the crest was gone in one step, the craft landed on it and was thrown by the lead's lip — whether it
  //  flew depended on where the 60 Hz steps fell.)
  ridges: [[21500, 30, 3200, 200], [37000, 31, 3200, 200]] as [number, number, number, number][],
  lead: 250,
}
const BI_LINE: readonly [number, number, number][] = [[900, 36000, 0.8], [200, 10000, 2.4]]
/** BLACK ICE's line x(z) (zero at z 0). */
export function biLineX(z: number): number { let x = 0; for (let _k = 0; _k < BI_LINE.length; _k++) { const _e = BI_LINE[_k], a = _e[0], L = _e[1], ph = _e[2]; x += a * (Math.sin((TAU * z) / L + ph) - Math.sin(ph)); } return x }
/** The lake's half-width at z (m). */
export function biHalf(z: number): number { const n = smooth(BI.narrow[0], BI.narrow[1], z); return (BI.half + 700 * Math.sin((TAU * z) / 13000 + 1.1)) * (1 - n) + BI.narrow[2] * n }
/** Its shore's width at z (narrow through THE NARROWS: the banks rise straight from the ice). */
export function biShoreW(z: number): number { return BI.shoreW - (BI.shoreW - BI.shoreNarrow) * smooth(BI.narrow[0], BI.narrow[1], z) }
/** How much of the lake a point is in (0 above its shore … 1 on the ice). */
export function biLake(x: number, z: number): number {
  const along = smooth(BI.span[0] - BI.shoreZ, BI.span[0], z) * (1 - smooth(BI.span[1], BI.span[1] + BI.shoreZ, z))
  if (along <= 0) return 0
  const hw = biHalf(z)
  return along * (1 - smooth(hw, hw + biShoreW(z), Math.abs(x - biLineX(z))))
}
/** THE NARROWS' weight at z (its banks rise from it). */
const biNarrowK = (z: number) => smooth(BI.narrow[0] - 2000, BI.narrow[1], z) * (1 - smooth(BI.span[1] + BI.shoreZ, BI.span[1] + BI.shoreZ + 4000, z))
/** A ridge's z where it crosses d m off the line: straight within ±500 m, zig-zagging beyond. (The phase rz mod 2π: the
 *  GLSL's float32 can't hold 21500 + a small angle.) */
export function biRidgeZ(rz: number, d: number): number { return rz + 140 * Math.sin(d * 0.0011 + (rz % TAU)) * smooth(500, 1500, d) }
/** The pressure ridges over the ice (m): a berm across the line, an open lead past its crest, its ends tapering. */
export function biRidges(x: number, z: number): number {
  let add = 0
  const d = Math.abs(x - biLineX(z))
  for (let _k = 0; _k < BI.ridges.length; _k++) { const _e = BI.ridges[_k], rz = _e[0], H = _e[1], half = _e[2], r = _e[3]; 
    // (Straight where the field flies, ±500 m; beyond it zig-zagging across the lake — a ruler line shore to shore read as
    //  a causeway: the art critic.)
    const dz = z - biRidgeZ(rz, d)
    if (dz > r * 3 + BI.lead || dz < -r * 3) continue
    const u = dz / r, q = (dz - BI.lead) / 55
    add += (H * Math.exp(-u * u) - 26 * Math.exp(-q * q)) * (1 - smooth(half * 0.8, half, d))
  }
  return add
}
/** BLACK ICE's lake in POLAR SHELF's open world (FREE ROAM, HUNT on its other pages — docs/FREE-PLACES.md): its own frame
 *  at BI_AT (once in each REBASE), 60 km west of the courses (AVALANCHE's massif stands 60–96 km east). */
export const BI_FREE = BIOME === 'ice' && !BLACKI
export const BI_AT: [number, number] = [-60000, -30000]
export const BIR = { on: false }
const BIR_BOX = [-11000, 11000, 0, 72000]
function biLocal(x: number, z: number): [number, number] | null {
  const px = wrapNear(x, BI_AT[0] + BIR_BOX[0], BIR_BOX[1] - BIR_BOX[0]) - BI_AT[0], pz = wrapNear(z, BI_AT[1] + BIR_BOX[2], BIR_BOX[3] - BIR_BOX[2]) - BI_AT[1]
  return px > BIR_BOX[0] && px < BIR_BOX[1] && pz > BIR_BOX[2] && pz < BIR_BOX[3] ? [px, pz] : null
}
/** A world point in BLACK ICE's own frame while its region is on (null off it, or off). */
export function biLocalPt(x: number, z: number): [number, number] | null { return BI_FREE && BIR.on ? biLocal(x, z) : null }
/** BLACK ICE's region: no river over its lake (1 − biLake in its frame). */
function biRiverFree(x: number, z: number): number { const l = biLocal(x, z); return l ? 1 - biLake(l[0], l[1]) : 1 }
/** BLACK ICE's region: nothing placed for the plain on the lake, its shores, or the narrows' banks. */
export function biFreeVeto(x: number, z: number, r: number): boolean {
  if (!BI_FREE || !BIR.on) return false
  const l = biLocal(x, z)
  if (!l) return false
  const along = smooth(BI.span[0] - BI.shoreZ - 1500, BI.span[0] - BI.shoreZ, l[1]) * (1 - smooth(BI.span[1] + BI.shoreZ + 4000, BI.span[1] + BI.shoreZ + 5500, l[1]))
  return along > 0.02 && Math.abs(l[0] - biLineX(l[1])) - r < biHalf(l[1]) + biShoreW(l[1]) + 1000
}
/** BLACK ICE's region in GLSL (TERRAIN_GLSL): uBiFree; biLocalG(p), p in its own frame through the wrap (x = −1e9 off it,
 *  or off). */
const BI_FREE_FNS = `#ifndef BI_FREE_FNS
#define BI_FREE_FNS
#ifdef FREE_OFF
const float uBiFree = 0.0;
#else
uniform float uBiFree;
#endif
vec2 biLocalG(vec2 p) {
  vec2 o = vec2(${(BI_AT[0] + BIR_BOX[0]).toFixed(1)}, ${(BI_AT[1] + BIR_BOX[2]).toFixed(1)}), sz = vec2(${(BIR_BOX[1] - BIR_BOX[0]).toFixed(1)}, ${(BIR_BOX[3] - BIR_BOX[2]).toFixed(1)});
  vec2 q = p - ${REBASE.toFixed(1)} * floor((p - o - 0.5 * sz) / ${REBASE.toFixed(1)} + 0.5) - vec2(${BI_AT[0].toFixed(1)}, ${BI_AT[1].toFixed(1)});
  return (uBiFree > 0.5 && q.x > ${BIR_BOX[0].toFixed(1)} && q.x < ${BIR_BOX[1].toFixed(1)} && q.y > ${BIR_BOX[2].toFixed(1)} && q.y < ${BIR_BOX[3].toFixed(1)}) ? q : vec2(-1e9);
}
#endif
`
function biH(x: number, z: number, h: number): number {
  const w = biLake(x, z), nk = biNarrowK(z)
  if (nk > 0) { const hw = biHalf(z), d = Math.abs(x - biLineX(z)); h += BI.banks * nk * smooth(hw + 200, hw + 800, d) }
  return h + (BI.level - h) * w + biRidges(x, z)
}

/** THE CROSSING (docs/CROSSING.md): RED MESA crossed — per sector (start z, then its routes left, straight on, right: C the
 *  canyon, P the mesa top, S the salt pan) the land splits three ways about the line `crLineX`, each route's own profile
 *  about its own centre (swinging `lat` m out over the sector's first `split` m and back over its last), fins of rock
 *  between them once they're apart. Grades in and out ≤ ~4%. */
export const CROSSING = COURSE_ID === 'crossing'
export const CR = {
  sectors: [[8000, 'CSP'], [28000, 'PCS'], [48000, 'SPC']] as [number, string][],
  // A sector's length; the routes part sideways over its first `split` m (and meet over its last); their floors sink or
  // rise only once they are apart, over `rise` (m into the sector: from, to — and the same from its end). (Sinking and
  // rising while they parted, each route's flank passed under the next one's racers: a bump every split, flights of 3–5 s.)
  // (Only once they have finished parting, 3.8 km in: the rivals lead their route as it swings, and rising while it swung
  //  the mesa's lip came in under them — hops.)
  len: 20000, split: 4000, lat: 1300, rise: [3800, 7800] as [number, number],
  // Each kind: its floor's depth (−) or height (+) against the desert, its floor's half-width, its walls' width.
  // (The canyon deeper and ~60° in three benches, the mesa's top ±150 with a caprock lip — a ±210 trench at 40° read as a
  //  ruled V, a ±230 top walled in by taller fins had no view: the art critic.)
  kinds: { C: [-150, 180, 80], P: [140, 150, 60], S: [-6, 520, 300] } as Record<string, [number, number, number]>,
  // The fins: their height, flat top's half-width, cliffs' width; their prow 2.6 km into the sector — a cliff-nosed wedge,
  // its tip ~45% taller (they rose over 1.5 km as sand-coloured dunes, seen 1 km out: the split couldn't be read).
  fin: [240, 120, 90] as [number, number, number], nose: 2600,
}
const CR_LINE: readonly [number, number, number][] = [[500, 30000, 0.3], [120, 8000, 1.7]]
/** THE CROSSING's line x(z) (zero at z 0). */
export function crLineX(z: number): number { let x = 0; for (let _k = 0; _k < CR_LINE.length; _k++) { const _e = CR_LINE[_k], a = _e[0], L = _e[1], ph = _e[2]; x += a * (Math.sin((TAU * z) / L + ph) - Math.sin(ph)); } return x }
/** How far apart a sector's routes are at z (0 joined … 1 apart). */
export function crSpread(s0: number, z: number): number { return smooth(s0, s0 + CR.split, z) * (1 - smooth(s0 + CR.len - CR.split, s0 + CR.len, z)) }
/** How far down or up its routes' floors are at z (0 the desert's level … 1 their own). */
function crDepthK(s0: number, z: number): number { return smooth(s0 + CR.rise[0], s0 + CR.rise[1], z) * (1 - smooth(s0 + CR.len - CR.rise[1], s0 + CR.len - CR.rise[0], z)) }
/** A fin's crest height at z (its side ±0.5): ragged along its length. */
function crFinH(z: number, sd: number): number { return CR.fin[0] * (0.78 + 0.14 * Math.sin(z / 900 + sd * 4.2) + 0.08 * Math.sin(z / 317 + sd * 9.1)) }
/** The walls wander: alcoves and buttresses (k the route, sd the side) — a constant slope read as extruded. */
function crWob(z: number, k: number, sd: number): number { return 30 * Math.sin(z / 610 + k * 1.7 + sd) + 14 * Math.sin(z / 233 + k * 2.9 + 2 * sd) + 6 * Math.sin(z / 89 + k * 4.3) }
/** A route's floor-ness at u m from its centre (1 on its floor … 0 past its walls): the canyon in three benches, the mesa a
 *  caprock lip then its slope, the pan a long shore. */
function crFloor(kind: string, u: number): number {
  const KD = CR.kinds[kind], w = KD[1], e = KD[2]
  if (kind === 'C') { let t = Math.min(1, Math.max(0, (u - w) / e)); const f = t * 3 - Math.floor(t * 3); t = (Math.floor(t * 3) + smooth(0.3, 0.7, f)) / 3; return 1 - t * t * (3 - 2 * t) }
  if (kind === 'P') return 1 - (0.35 * smooth(w, w + 12, u) + 0.65 * smooth(w + 8, w + e, u))
  return 1 - smooth(w, w + e, u)
}
/** The fins' envelope at z in the sector from s0: [height (the prow's tip taller), plan width (a wedge from the nose)]. */
function crFinEnv(s0: number, z: number): [number, number] {
  const nose = s0 + CR.nose, end = s0 + CR.len - CR.nose
  const hk = smooth(nose, nose + 300, z) * (1 - smooth(end - 300, end, z))
  // (Its tip ~190 m across: 50 m was finer than the far ground's 60 m cells — drawn as nothing from the approach.)
  const tw = Math.max(0.45, smooth(nose, nose + 1600, z) * (1 - smooth(end - 1600, end, z)))
  // (The tip ×1.8: at ×1.45 the one prow a split had was a small spire under 2 s out — round 2.)
  return [hk * (1 + 0.8 * (1 - smooth(nose + 300, nose + 1400, z))), tw]
}
/** Route k's (0 left, 1 straight on, 2 right) centre across the line at z in the sector starting at s0 (the AI's lane:
 *  right +; the world's x the other way — right is −x, going +z). */
export function crRouteLat(k: number, s0: number, z: number): number { return (k - 1) * CR.lat * crSpread(s0, z) }
/** The sector a z is in (its start), or −1. */
/** On THE CROSSING's routes or fins (main.ts inRuin: none of the world's landforms there). */
export function crOn(x: number, z: number, r: number): boolean {
  const [a] = CR.sectors[0], b = CR.sectors[CR.sectors.length - 1][0] + CR.len
  return z > a - 500 - r && z < b + 500 + r && Math.abs(x - crLineX(z)) < CR.lat + 900 + r
}
/** THE CROSSING in RED MESA's open world (FREE ROAM, HUNT on its other pages — docs/FREE-PLACES.md): its routes and fins
 *  with their own frame at CR_AT (once in each REBASE). */
export const CR_FREE = BIOME === 'desert' && !CROSSING
export const CR_AT: [number, number] = [-60000, -30000]
export const CRR = { on: false }
const CRR_BOX = [-5500, 5500, 5000, 71000]
function crLocal(x: number, z: number): [number, number] | null {
  const px = wrapNear(x, CR_AT[0] + CRR_BOX[0], CRR_BOX[1] - CRR_BOX[0]) - CR_AT[0], pz = wrapNear(z, CR_AT[1] + CRR_BOX[2], CRR_BOX[3] - CRR_BOX[2]) - CR_AT[1]
  return px > CRR_BOX[0] && px < CRR_BOX[1] && pz > CRR_BOX[2] && pz < CRR_BOX[3] ? [px, pz] : null
}
/** A world point in THE CROSSING's own frame while its region is on (null off it, or off). */
export function crLocalPt(x: number, z: number): [number, number] | null { return CR_FREE && CRR.on ? crLocal(x, z) : null }
/** THE CROSSING's region: none of the world's landforms on its routes or fins (its page's crOn, in its frame). */
export function crFreeVeto(x: number, z: number, r: number): boolean {
  if (!CR_FREE || !CRR.on) return false
  const l = crLocal(x, z)
  return !!l && crOn(l[0], l[1], r)
}
const CR_FREE_FNS = `#ifndef CR_FREE_FNS
#define CR_FREE_FNS
#ifdef FREE_OFF
const float uCrFree = 0.0;
#else
uniform float uCrFree;
#endif
vec2 crLocalG(vec2 p) {
  vec2 o = vec2(${(CR_AT[0] + CRR_BOX[0]).toFixed(1)}, ${(CR_AT[1] + CRR_BOX[2]).toFixed(1)}), sz = vec2(${(CRR_BOX[1] - CRR_BOX[0]).toFixed(1)}, ${(CRR_BOX[3] - CRR_BOX[2]).toFixed(1)});
  vec2 q = p - ${REBASE.toFixed(1)} * floor((p - o - 0.5 * sz) / ${REBASE.toFixed(1)} + 0.5) - vec2(${CR_AT[0].toFixed(1)}, ${CR_AT[1].toFixed(1)});
  return (uCrFree > 0.5 && q.x > ${CRR_BOX[0].toFixed(1)} && q.x < ${CRR_BOX[1].toFixed(1)} && q.y > ${CRR_BOX[2].toFixed(1)} && q.y < ${CRR_BOX[3].toFixed(1)}) ? q : vec2(-1e9);
}
#endif
`
export function crSectorAt(z: number): number { for (let _k = 0; _k < CR.sectors.length; _k++) { const _e = CR.sectors[_k], s0 = _e[0]; if (z > s0 && z < s0 + CR.len) return s0; } return -1 }
function crH(x: number, z: number, h: number): number {
  for (let _k = 0; _k < CR.sectors.length; _k++) { const _e = CR.sectors[_k], s0 = _e[0], kinds = _e[1]; 
    if (z <= s0 || z >= s0 + CR.len) continue
    const A = crSpread(s0, z), B = crDepthK(s0, z)
    if (A <= 0) continue
    const d = x - crLineX(z)
    let add = 0, damp = 0
    for (let k = 0; k < 3; k++) {
      // (The mesa's rim wanders less: wandering 50 m its lip came in under the riders — hops off it.)
      const dc = d + (k - 1) * CR.lat * A, u = Math.abs(dc) - crWob(z, k, Math.sign(dc)) * (kinds[k] === 'P' ? 0.35 : 1), on = crFloor(kinds[k], u)
      add += B * CR.kinds[kinds[k]][0] * on
      damp = Math.max(damp, B * on)
    }
    const FE = crFinEnv(s0, z), fh = FE[0], tw = FE[1]
    if (fh > 0) for (const sd of [-0.5, 0.5]) {
      // (Low beside a mesa — its own cliffs are the wall; at full height they walled its view in.)
      // (Not its prows: at 0.3 the mesa cut them too — one prow at splits 1 and 2, none at split 3: the art critic, round 2.)
      const low0 = kinds[sd < 0 ? 2 : 0] === 'P' || kinds[1] === 'P' ? 0.3 : 1
      const nose = s0 + CR.nose, fend = s0 + CR.len - CR.nose
      const low = 1 + (low0 - 1) * smooth(nose + 1400, nose + 2600, z) * (1 - smooth(fend - 2600, fend - 1400, z))
      const dq = d - sd * CR.lat * A, q = Math.abs(dq) - 0.6 * crWob(z, sd < 0 ? 3 : 4, Math.sign(dq))
      add += crFinH(z, sd) * low * fh * (1 - smooth(CR.fin[1] * tw, (CR.fin[1] + CR.fin[2]) * tw, q))
    }
    return h * (1 - 0.75 * damp) + add
  }
  return h
}

/** RE-ENTRY (docs/REENTRY.md): its line x(z) (course.ts REENTRY_DEF), and the runway at its end — a straight strip
 *  (`z0`…`z1`, ±`half`) at `level`, the ground blended to it over ~250 m either side. */
export const REENTRY = COURSE_ID === 'reentry'
// (The low S-bends ±300: at ±500 a pilot looking far enough ahead to fly them steadily cut them.)
const reBaseX = (z: number) => 900 * Math.sin((TAU * z) / 36000) + 300 * Math.sin((TAU * (z - 248000)) / 16000) * smooth(246000, 252000, z) * (1 - smooth(278000, 282000, z))
// (10 km, centred on the finish at 281.5 km — 5 km to touch down on before it, 5 km of roll-out after: the user, 2026-12-11,
//  "the runway should be placed so that the run is cut 50/50 by it". It began 500 m past the finish.)
export const RE = { z0: 276500, z1: 286500, half: 90, level: 0 }
// (Its centreline the same straight line as when it ran 282–292 km: the line's final approach onto it, its rings and the
//  lines flown on it unchanged.)
const RE_A0 = 282000, RE_A1 = 292000
const RE_X0 = reBaseX(RE_A0), RE_DX = (reBaseX(RE_A1) - RE_X0) / (RE_A1 - RE_A0)
/** The runway's centreline x at z. */
export const reRunwayX = (z: number) => RE_X0 + (z - RE_A0) * RE_DX
/** The line: its sweeping curves, then onto the runway's centreline — straight for the last 5 km before it, a final
 *  approach to line up on (straight for 1.5 km, the field came in angled across it, up to 200 m off). */
// (Eased onto it over ~8.5 km: blended in 3.5 km the line swung ~300 m sideways, and at Mach 10 a pilot slid 280 m wide of
//  the finish arch.)
export function reLineX(z: number): number { const k = smooth(RE_A0 - 13000, RE_A0 - 5000, z); return k <= 0 ? reBaseX(z) : reBaseX(z) * (1 - k) + reRunwayX(z) * k }
function reH(x: number, z: number, h: number): number {
  if (z < RE.z0 - 600 || z > RE.z1 + 600) return h
  const w = smooth(RE.z0 - 600, RE.z0, z) * (1 - smooth(RE.z1, RE.z1 + 600, z)) * (1 - smooth(RE.half, RE.half + 250, Math.abs(x - reRunwayX(z))))
  return h + (RE.level - h) * w
}
/** The fallen giants' ridges over the ground (m): a log's round top across the line, its ends tapering into the floor. */
function giLogs(x: number, z: number): number {
  let add = 0
  const d = x - giLineX(z)
  for (let _k = 0; _k < GI.logs.length; _k++) { const _e = GI.logs[_k], lz = _e[0], H = _e[1], half = _e[2], r = _e[3]; 
    const dz = z - lz
    if (dz > r * 3 || dz < -r * 3) continue
    const u = dz / r, q = (dz - 60) / 55
    add += (H * Math.exp(-u * u) - 26 * Math.exp(-q * q)) * (1 - smooth(half * 0.8, half, Math.abs(d)))
  }
  return add
}

/** LOST CITY (docs/LOSTCITY.md): its line runs straight at x = 0 from 10 to 58 km (course.ts LOST_CITY): the causeway
 *  (14–28 km), raised over a reed swamp; then terraced plazas, each a little higher, toward the great pyramid. */
export const LOSTC = COURSE_ID === 'lostcity'
export const LC = {
  cw0: 14000, cw1: 28000, cwH: 9, cwW: 60, cwS: 110, swamp: 1300, swampSink: 2.5, swampLevel: -1.0,
  // The ceremonial way: paved, its half-width, from the causeway's end to the pyramid's foot (only painted — lcPaveG).
  wayW: 150, wayEnd: 47000,
  // The great pyramid's forecourt: z from, z to, x from, x to — paved from the line to its foot and open from the last
  // plaza on, so it stands in view the whole run-up, not behind the trees till you pass it (lostcity.ts puts
  // the great pyramid at lat 900, its base 1.3 km, its twin at −760: the court runs past their far sides — trees
  // beside them in front hid them).
  fore: [44500, 51300, -1450, 1600] as [number, number, number, number],
  // The pyramids' level courts (x, z, radius flat, radius to the natural ground, level): a stepped pyramid on a slope
  // floated ~9 m at its corners (the code critic). (lostcity.ts: the great at lat 757 by 49 km, the twin −756 by 49.4.)
  // (Turned ~34° and moved out to ~757 / −756 with them — round 2.)
  pads: [[757, 49000, 560, 780, 2.0], [-756, 49400, 470, 680, 2.0]] as [number, number, number, number, number][],
  // Plazas: z from, z to, half-width, level (m) — the last, before the pyramid, the highest.
  plazas: [[30000, 31600, 380, 1.5], [33400, 35000, 420, 3.0], [36800, 38600, 460, 4.5], [41000, 44500, 520, 6.0]] as [number, number, number, number][],
}
const lcAlong = (z: number) => smooth(LC.cw0 - 900, LC.cw0, z) * (1 - smooth(LC.cw1, LC.cw1 + 900, z))
/** LOST CITY: true on its open paved courts — the plazas and the pyramid's forecourt — where no tree stands. */
export function lcCourt(x: number, z: number, r: number): boolean {
  const ax = Math.abs(x)
  for (let _k = 0; _k < LC.plazas.length; _k++) { const _e = LC.plazas[_k], z0 = _e[0], z1 = _e[1], hx = _e[2]; if (z > z0 - r && z < z1 + r && ax < hx + r) return true }
  const f0 = LC.fore[0], f1 = LC.fore[1], x0 = LC.fore[2], x1 = LC.fore[3]
  return z > f0 - r && z < f1 + r && x > x0 - r && x < x1 + r
}
/** The swamp's whole stretch, its fading ends too (the props kept out of it). */
export function lcInSwamp(x: number, z: number): boolean { return lcAlong(z) > 0.02 && Math.abs(x) < LC.swamp }
/** The swamp's water level where there is swamp (else −1e9). */
export function lcSwampLevel(x: number, z: number): number {
  const al = lcAlong(z)
  return al > 0.5 && Math.abs(x) < LC.swamp ? LC.swampLevel : -1e9
}
/** LOST CITY's own shape on top of the ground's: the causeway over its sunk swamp, the plazas flattened at their levels
 *  (all edges ramp-gentle: ≤ 9 m over 110 m across the causeway's sides, 300 m into a plaza — the FLASH FLOOD lesson). */
function lcH(x: number, z: number, h: number): number {
  const ax = Math.abs(x), al = lcAlong(z)
  if (al > 0) {
    const sw = (1 - smooth(LC.swamp - 400, LC.swamp, ax)) * al
    const top = (1 - smooth(LC.cwW, LC.cwW + LC.cwS, ax)) * al
    h = h * (1 - 0.75 * sw) - LC.swampSink * sw + (LC.cwH + LC.swampSink) * top
    // (The water only where the bed is sunk (al > 0.5), the ground lifted clear of it where the swamp begins and ends: at
    //  al > 0.02 a natural hollow on the line at the causeway's exit held a pool 4.8 m deep, a straight edge across it, and
    //  5–8 of 10 racers drove through it every race — the code critic, round 2.)
    const lift = smooth(0.2, 0.45, al) * (1 - smooth(0.5, 0.8, al))
    if (lift > 0 && ax < LC.swamp && h < LC.swampLevel + 0.3) h += (LC.swampLevel + 0.3 - h) * lift
  }
  for (let _k = 0; _k < LC.plazas.length; _k++) { const _e = LC.plazas[_k], z0 = _e[0], z1 = _e[1], hx = _e[2], lv = _e[3]; 
    const m = smooth(z0 - 300, z0, z) * (1 - smooth(z1, z1 + 300, z)) * (1 - smooth(hx, hx + 160, ax))
    if (m > 0) h += (lv - h) * m
  }
  for (let _k = 0; _k < LC.pads.length; _k++) { const _e = LC.pads[_k], px = _e[0], pz = _e[1], r0 = _e[2], r1 = _e[3], lv = _e[4]; 
    const m = 1 - smooth(r0, r1, Math.hypot(x - px, z - pz))
    if (m > 0) h += (lv - h) * m
  }
  return h
}

/** LOST CITY in MONSOON's open world (FREE ROAM, HUNT on its other pages — docs/FREE-PLACES.md): its causeway over the
 *  sunk swamp, the plazas, the pyramids' courts, with their own frame at LC_AT (once in each REBASE of the wrap), on when
 *  LCR.on (and uLcFree) — as CLOUD FOREST's ridge is (CF_AT, 96 km east), this 96 km west. */
export const LC_FREE = BIOME === 'jungle' && !LOSTC
/** Any of this page's open-world places (each on in FREE ROAM and HUNT only). */
export const ANY_FREE = FF_FREE || EJ_FREE || CF_FREE || SU_FREE || BV_FREE || GI_FREE || BI_FREE || CR_FREE || LC_FREE
/** Every open-world place off (all their uniforms 0): the ground may compile their code out (World.setFreeOff). */
export const freeAllOff = (): boolean => !(MOUND_U.uCfFree.value || MOUND_U.uLcFree.value || MOUND_U.uFfFree.value || MOUND_U.uBiFree.value || MOUND_U.uEjFree.value || MOUND_U.uSuFree.value || MOUND_U.uBvFree.value || MOUND_U.uCrFree.value || MOUND_U.uGiFree.value)
export const LC_AT: [number, number] = [-96000, -40000]
export const LCR = { on: false }
const LCR_BOX = [-7000, 7000, -4000, 92000]
function lcLocal(x: number, z: number): [number, number] | null {
  const px = wrapNear(x, LC_AT[0] + LCR_BOX[0], LCR_BOX[1] - LCR_BOX[0]) - LC_AT[0], pz = wrapNear(z, LC_AT[1] + LCR_BOX[2], LCR_BOX[3] - LCR_BOX[2]) - LC_AT[1]
  return px > LCR_BOX[0] && px < LCR_BOX[1] && pz > LCR_BOX[2] && pz < LCR_BOX[3] ? [px, pz] : null
}
/** A world point in LOST CITY's own frame while its region is on (null off it, or off). */
export function lcLocalPt(x: number, z: number): [number, number] | null { return LC_FREE && LCR.on ? lcLocal(x, z) : null }
/** The city's ground in its frame: 1 within ~2.6 km of its line from its outskirts to its root gates, 0 clear of it (the
 *  race kept the plain's things 520 m off the line and out of the ruins: here, with no course, the whole strip). */
function lcCoreK(x: number, z: number): number { return (1 - smooth(2600, 3400, Math.abs(x))) * smooth(-1500, 500, z) * (1 - smooth(82000, 86000, z)) }
/** LOST CITY's region: nothing placed for the plain (landforms, boulders) on the city's strip. */
export function lcFreeVeto(x: number, z: number, r: number): boolean {
  if (!LC_FREE || !LCR.on) return false
  const l = lcLocal(x, z) ?? lcLocal(x + r, z) ?? lcLocal(x - r, z)
  return !!l && lcCoreK(Math.max(0, Math.abs(l[0]) - r), l[1]) > 0.02
}
/** LOST CITY's region in GLSL (TERRAIN_GLSL): uLcFree; lcLocalG(p), p in its own frame through the wrap (x = −1e9 off it);
 *  lcCoreKG, the JS lcCoreK. */
const LC_FREE_FNS = `#ifndef LC_FREE_FNS
#define LC_FREE_FNS
#ifdef FREE_OFF
const float uLcFree = 0.0;
#else
uniform float uLcFree;
#endif
vec2 lcLocalG(vec2 p) {
  vec2 o = vec2(${(LC_AT[0] + LCR_BOX[0]).toFixed(1)}, ${(LC_AT[1] + LCR_BOX[2]).toFixed(1)}), sz = vec2(${(LCR_BOX[1] - LCR_BOX[0]).toFixed(1)}, ${(LCR_BOX[3] - LCR_BOX[2]).toFixed(1)});
  vec2 q = p - ${REBASE.toFixed(1)} * floor((p - o - 0.5 * sz) / ${REBASE.toFixed(1)} + 0.5) - vec2(${LC_AT[0].toFixed(1)}, ${LC_AT[1].toFixed(1)});
  return (uLcFree > 0.5 && q.x > ${LCR_BOX[0].toFixed(1)} && q.x < ${LCR_BOX[1].toFixed(1)} && q.y > ${LCR_BOX[2].toFixed(1)} && q.y < ${LCR_BOX[3].toFixed(1)}) ? q : vec2(-1e9);
}
float lcCoreKG(vec2 q) { return (1.0 - smoothstep(2600.0, 3400.0, abs(q.x))) * smoothstep(-1500.0, 500.0, q.y) * (1.0 - smoothstep(82000.0, 86000.0, q.y)); }
#endif
`

export function groundH(x: number, z: number): number {
  let h = 0
  for (let i = 0; i < MOUNDS.length; i += 4) {
    const dx = x - MOUNDS[i], dz = z - MOUNDS[i + 1], r = MOUNDS[i + 3]
    const q = (dx * dx + dz * dz) / (r * r)
    if (q < 9) h += MOUNDS[i + 2] * Math.exp(-q)
  }
  // (YAKOU: flat streets — only the course's mounds; racing SKYWAY, its deck is the ground — DECK.)
  // (Its shrine hills: the city's only high ground — citylayout hillH.)
  if (CITY) return (DECK.on && onDeck(x, z) ? h + DECK_Y : DECK.trunk && onTrunk(x, z) ? h + TRUNK_Y : h) + hillH(x, z)
  for (let i = 0; i < WAVES.length; i++) {
    const w = WAVES[i]
    h += w[2] * Math.sin(k(w[0], w[1], x, z) + w[3])
  }
  // (Smooth crests: a kinked crest launched the craft at Mach speeds on every ridge.) Their height
  // swells and fades across the desert.
  const c = Math.cos(k(47, -19, x, z) + 1.1)
  h += 3 * c * c * c * c * (0.55 + 0.45 * Math.sin(k(5, 3, x, z) + 0.4))
  h -= 5 * riverAt(x, z)
  if (FLOOD) h = ffH(x, z, h)
  if (FF_FREE && FFR.on) { const l = ffLocal(x, z); if (l) h = ffH(l[0], l[1], h) }
  if (LOSTC) h = lcH(x, z, h)
  if (LC_FREE && LCR.on) { const l = lcLocal(x, z); if (l) h = lcH(l[0], l[1], h) }
  if (CFOREST) h = cfH(x, z, h)
  if (CF_FREE && CFR.on) { const l = cfLocal(x, z); if (l) h = cfH(l[0], l[1], h) }
  if (EJECTA) h = ejH(x, z, h)
  if (EJ_FREE && EJR.on) { const l = ejLocal(x, z); if (l) h = ejH(l[0], l[1], h) }
  if (SULPH) h = suH(x, z, h)
  if (SU_FREE && SUR.on) { const l = suLocal(x, z); if (l) h = suH(l[0], l[1], h) }
  if (GIANTS) h += giLogs(x, z)
  if (GI_FREE && GIR.on) { const l = giLocal(x, z); if (l) h += giLogs(l[0], l[1]) }
  if (BALLOONS) h = bvH(x, z, h)
  if (BV_FREE && BVR.on) { const l = bvLocal(x, z); if (l) h = bvH(l[0], l[1], h) }
  if (BLACKI) h = biH(x, z, h)
  if (BI_FREE && BIR.on) { const l = biLocal(x, z); if (l) h = biH(l[0], l[1], h) }
  if (CROSSING) h = crH(x, z, h)
  if (CR_FREE && CRR.on) { const l = crLocal(x, z); if (l) h = crH(l[0], l[1], h) }
  if (REENTRY) h = reH(x, z, h)
  if (LAKES) h = lakeApply(x, z, h)
  // (Added only where there is land: + 0 elsewhere, so the race on the gorge's floor is exactly what it was.)
  if (LAND.on) { const l = landH(x, z); if (l !== 0) h += l }
  if (LAND2.on) { const l = land2H(x, z); if (l !== 0) h += l }
  return h
}
/** VERDANT's lakes: the big water the planet view shows (its dark provinces, src/space.ts) made real on the ground —
 *  seen from orbit and never reachable, until now. In a lake's province the land sinks under a flat water level over
 *  a ~15 km shore; the coast is wherever the sinking land crosses it, so hills stand as islands and capes. 6 m deep
 *  for now (an underwater race is a later plan). Far from every course: the nearest is ~125 km from the start. */
export const LAKES = BIOME === 'forest' || BIOME === 'lava'
/** (CINDER: its hot fields — the glowing patches the planet view shows from orbit — are lava lakes, the same way.) */
export const LAKE_W = BIOME === 'lava' ? -2 : -1, LAKE_DEPTH = BIOME === 'lava' ? 4 : 6
/** The wrap's shift so far (main.ts rebase): the lakes sit at the unwrapped place, as the planet view's do. */
export const WORLD_SHIFT = { x: 0, z: 0 }
export function setWorldShift(x: number, z: number): void { WORLD_SHIFT.x = x; WORLD_SHIFT.z = z; MOUND_U.uWorldShift.value.set(x, z) }
/** How much of a lake's province a point is in (0 dry land … 1 the lake proper). */
export function lakeAt(x: number, z: number): number {
  if (!LAKES) return 0
  if (BIOME === 'lava') {
    // (The planet view's hot fields, src/space.ts: regions ~400 km across, lit in patches tens of km wide.)
    const X = x - WORLD_SHIFT.x, Z = z - WORLD_SHIFT.z
    const hot = smooth(0.62, 0.74, fbmTJS(X * 2.5e-6 + 11, Z * 2.5e-6 + 11)) * smooth(0.45, 0.7, fbmTJS(X * 2e-5 + 3, Z * 2e-5 + 3))
    return smooth(0.35, 0.55, hot)
  }
  const qx = (x - WORLD_SHIFT.x) * 0.0000012, qz = (z - WORLD_SHIFT.z) * 0.0000012
  const wx = fbmTJS(qx + 1.3, qz + 1.3) - 0.5, wz = fbmTJS(qx + 8.1, qz + 8.1) - 0.5
  return smooth(0.585, 0.615, fbmTJS(qx * 1.7 + wx * 2.2 + 5.0, qz * 1.7 + wz * 2.2 + 5.0))
}
/** The planet view's provinces (its darker regions, src/space.ts), at a point (local m): 0 … 1. */
export function provAt(x: number, z: number): number {
  const qx = (x - WORLD_SHIFT.x) * 0.0000012, qz = (z - WORLD_SHIFT.z) * 0.0000012
  const wx = fbmTJS(qx + 1.3, qz + 1.3) - 0.5, wz = fbmTJS(qx + 8.1, qz + 8.1) - 0.5
  return fbmTJS(qx * 1.7 + wx * 2.2 + 5.0, qz * 1.7 + wz * 2.2 + 5.0)
}
/** Each frame (main.ts): the provinces round the camera fitted as a quadratic from six samples 40 km apart, for the
 *  ground's tint (they change over hundreds of km, the tint over ~90: within the ground's reach the fit holds). */
export function setProvFit(cx: number, cz: number): void {
  const s = 40000, k = s * 0.00001 // (the shader's dx, dz are in 100 km)
  const p0 = provAt(cx, cz), px = provAt(cx + s, cz), pmx = provAt(cx - s, cz), pz = provAt(cx, cz + s), pmz = provAt(cx, cz - s), pxz = provAt(cx + s, cz + s)
  const b = (px - pmx) / (2 * k), c = (pz - pmz) / (2 * k), d = (px + pmx - 2 * p0) / (2 * k * k), e = (pz + pmz - 2 * p0) / (2 * k * k)
  const f = (pxz - p0 - b * k - c * k - d * k * k - e * k * k) / (k * k)
  MOUND_U.uProvAt.value.set(cx, cz); MOUND_U.uProvA.value.set(p0, b, c, d); MOUND_U.uProvB.value.set(e, f)
}
/** How far under the water level the sunk land lies at the last groundH (m; −1000 off the lakes). */
export let lakeDepth = -1000
function lakeApply(x: number, z: number, h: number): number {
  const m = lakeAt(x, z)
  if (m <= 0) { lakeDepth = -1000; return h }
  const hl = h + (LAKE_W - LAKE_DEPTH - h) * m
  lakeDepth = LAKE_W - hl
  return hl + Math.max(LAKE_W - hl, 0) * smooth(0, 0.12, m)
}
/** The world's own ground, without the gorge's land (the land asks it, to stand on it). */
export function groundBase(x: number, z: number): number {
  if (!LAND.on) return groundH(x, z)
  LAND.on = false
  const h = groundH(x, z)
  LAND.on = true
  return h
}

const glslWaves = WAVES.map(
  (w) => `h += ${w[2].toFixed(3)} * sin(TAU * (${w[0].toFixed(1)} * p.x + ${w[1].toFixed(1)} * p.y) / PER + ${w[3].toFixed(3)});`,
).join('\n  ')

/** GLSL: groundH(vec2 xz) and riverAt(vec2 xz), the same as above. */
export const TERRAIN_GLSL = /* glsl */ `${BIOME_DEF}
#ifndef TAU
#define TAU 6.283185307
#endif
${CF_FREE ? CF_FREE_FNS : ''}
${LC_FREE ? LC_FREE_FNS : ''}
${FF_FREE ? FF_FREE_FNS : ''}
${BI_FREE ? BI_FREE_FNS : ''}
${EJ_FREE ? EJ_FREE_FNS : ''}
${SU_FREE ? SU_FREE_FNS : ''}
${BV_FREE ? BV_FREE_FNS : ''}
${CR_FREE ? CR_FREE_FNS : ''}
${GI_FREE ? GI_FREE_FNS : ''}
#define PER ${P.toFixed(1)}
#define KW(a, b) (TAU * ((a) * p.x + (b) * p.y) / PER)
${CFOREST || CF_FREE ? `// CLOUD FOREST: the ridge's line and its rise (terrain.ts cfLineX, cfRise, the same); 1 on the ridge's open top; the
// ridge and its island peaks over the plain (cfAdd, term for term).
float cfLineXG(float z) { return ${CF_LINE.map(([a, L, ph]) => `${a.toFixed(1)} * (sin(6.2831853 * z / ${L.toFixed(1)} + ${ph.toFixed(3)}) - ${Math.sin(ph).toFixed(6)})`).join(' + ')}; }
float cfRiseG(float z) { return ${CF.ramps.map(([z0, L, dh]) => `${dh.toFixed(1)} * smoothstep(${z0.toFixed(1)}, ${(z0 + L).toFixed(1)}, z)`).join(' + ')}; }
float cfTopWG(float z) { return ${CF.top.toFixed(1)} - ${CF.narrow[2].toFixed(1)} * smoothstep(${CF.narrow[0].toFixed(1)}, ${CF.narrow[1].toFixed(1)}, z); }
float cfTopG(vec2 p) { return smoothstep(${CF_OPEN[0].toFixed(1)}, ${CF_OPEN[1].toFixed(1)}, cfRiseG(p.y)) * (1.0 - smoothstep(-80.0, 30.0, abs(p.x - cfLineXG(p.y)) - cfTopWG(p.y))); }
// The canopy's clearing on the ridge (1 inside it): its open top — but in the cloud only ±290 m each side, so the elfin
// trees loom out of the white beside you (cleared ±550 m, the fog hid every one — the art critic). Each tree in or out
// whole (a band of it shrank crowns on full-height trunks: posts). (±330 in round 1: faint crowns at the frame's edges, the
// stretch empty — round 2.)
float cfClearG(vec2 p) {
  float R = cfRiseG(p.y);
  float inC = smoothstep(${(CF.base - 100).toFixed(1)}, ${(CF.base + 50).toFixed(1)}, R) * (1.0 - smoothstep(${(CF.ceil - 80).toFixed(1)}, ${(CF.ceil - 20).toFixed(1)}, R));
  return step(0.5, smoothstep(${CF_OPEN[0].toFixed(1)}, ${CF_OPEN[1].toFixed(1)}, R) * (1.0 - smoothstep(-80.0, 30.0, abs(p.x - cfLineXG(p.y)) - mix(cfTopWG(p.y), 290.0, inC))));
}
float cfAddG(vec2 p) {
  float R = cfRiseG(p.y), tw = cfTopWG(p.y), d = abs(p.x - cfLineXG(p.y));
  float t = clamp((d - tw) / (1.0 + R * ${CF.wk.toFixed(3)}), 0.0, 1.0), dc = min(d, tw);
  float add = (R - ${CF.crown[2].toExponential(3)} * smoothstep(${CF.crown[0].toFixed(1)}, ${CF.crown[1].toFixed(1)}, p.y) * dc * dc) * (1.0 - t) * (1.0 - t);
  ${CF.peaks.map(([pz, lat, H, r], i) => `{ vec2 q = p - vec2(${(cfLineX(pz) + lat - 0.01).toFixed(2)}, ${pz.toFixed(1)}); float qq = dot(q, q) / ${(r * r).toFixed(1)}; if (qq < 9.0) { float a = atan(q.y, q.x); add = max(add, ${H.toFixed(1)} * exp(-2.0 * sqrt(qq) * (1.0 + 0.22 * sin(3.0 * a + ${(i * 1.7).toFixed(2)}) + 0.12 * sin(5.0 * a + ${(i * 3.4).toFixed(2)}))) * (1.0 - smoothstep(4.0, 9.0, qq))); } }`).join('\n  ')}
  return add;
}
float cfSpanG(float z) { return smoothstep(-20000.0, -8000.0, z) * (1.0 - smoothstep(120000.0, 135000.0, z)); }` : ''}
${BALLOONS || BV_FREE ? `// DAWN BALLOONS: the valley (terrain.ts bvLineX, bvRise, bvH, the same).
float bvLineXG(float z) { return ${BV_LINE.map(([a, L, ph]) => `${a.toFixed(1)} * (sin(6.2831853 * z / ${L.toFixed(1)} + ${ph.toFixed(3)}) - ${Math.sin(ph).toFixed(6)})`).join(' + ')}; }
float bvRiseG(float z) { return ${BV.climb[2].toFixed(1)} * smoothstep(${BV.climb[0].toFixed(1)}, ${(BV.climb[0] + BV.climb[1]).toFixed(1)}, z) - ${BV.crest[2].toFixed(1)} * smoothstep(${BV.crest[0].toFixed(1)}, ${(BV.crest[0] + BV.crest[1]).toFixed(1)}, z); }
float bvFloorWG(float z) { return ${BV.floor.toFixed(1)} - ${(BV.floor - BV.floorHead).toFixed(1)} * smoothstep(46000.0, 56000.0, z); }
// DAWN BALLOONS: no rivers up the walls nor on the line up the climb (terrain.ts bvRiverK).
float bvRiverKG(vec2 p) { float d = abs(p.x - bvLineXG(p.y)), fw = bvFloorWG(p.y); return (1.0 - smoothstep(fw * 0.8, fw + 300.0, d) * (1.0 - smoothstep(fw + ${(BV.wallW + BV.out[0]).toFixed(1)}, fw + ${(BV.wallW + BV.out[1]).toFixed(1)}, d))) * (1.0 - smoothstep(-3000.0, -2000.0, p.y) * (1.0 - smoothstep(60000.0, 61000.0, p.y)) * (1.0 - smoothstep(400.0, 600.0, d))); }` : ''}
${CROSSING || CR_FREE ? `// THE CROSSING: the routes (terrain.ts crLineX, crSpread, crDepthK, crWob, crFloor, crFinEnv, crFinH, crH — the same).
// look: how much of a point is on a route's floor (x canyon, y mesa top, z salt pan — each pixel only its nearest route's,
// from the junction on) and w a fin; wall: on a wall or a fin.
float crLineXG(float z) { return ${CR_LINE.map(([a, L, ph]) => `${a.toFixed(1)} * (sin(6.2831853 * z / ${L.toFixed(1)} + ${ph.toFixed(3)}) - ${Math.sin(ph).toFixed(6)})`).join(' + ')}; }
float crWobG(float z, float k, float sd) { return 30.0 * sin(z / 610.0 + k * 1.7 + sd) + 14.0 * sin(z / 233.0 + k * 2.9 + 2.0 * sd) + 6.0 * sin(z / 89.0 + k * 4.3); }
float crFloorC(float u) { float t = clamp((u - ${CR.kinds.C[1].toFixed(1)}) / ${CR.kinds.C[2].toFixed(1)}, 0.0, 1.0); float f = t * 3.0 - floor(t * 3.0); t = (floor(t * 3.0) + smoothstep(0.3, 0.7, f)) / 3.0; return 1.0 - t * t * (3.0 - 2.0 * t); }
float crFloorP(float u) { return 1.0 - (0.35 * smoothstep(${CR.kinds.P[1].toFixed(1)}, ${(CR.kinds.P[1] + 12).toFixed(1)}, u) + 0.65 * smoothstep(${(CR.kinds.P[1] + 8).toFixed(1)}, ${(CR.kinds.P[1] + CR.kinds.P[2]).toFixed(1)}, u)); }
float crFloorS(float u) { return 1.0 - smoothstep(${CR.kinds.S[1].toFixed(1)}, ${(CR.kinds.S[1] + CR.kinds.S[2]).toFixed(1)}, u); }
// How far a point is from the nearest route's centre in its sector (1e9 outside them): the scatter keeps tall things
// 320 m clear of every route the whole sector — the floors' look fades in the first and last 2.4 km, where the side
// routes cross open desert, and pillars stood in their lanes (the art critic, round 2).
float crRouteDG(vec2 p) {
  ${CR.sectors.map(([s0]) => `if (p.y > ${s0.toFixed(1)} && p.y < ${(s0 + CR.len).toFixed(1)}) { float A = smoothstep(${s0.toFixed(1)}, ${(s0 + CR.split).toFixed(1)}, p.y) * (1.0 - smoothstep(${(s0 + CR.len - CR.split).toFixed(1)}, ${(s0 + CR.len).toFixed(1)}, p.y)), d = p.x - crLineXG(p.y); return min(abs(d), min(abs(d - ${CR.lat.toFixed(1)} * A), abs(d + ${CR.lat.toFixed(1)} * A))); }`).join(' ')}
  return 1e9;
}
float crAddG(vec2 p, out float damp, out vec4 look, out float wall) {
  float add = 0.0; damp = 0.0; look = vec4(0.0); wall = 0.0;
  float d = p.x - crLineXG(p.y);
  ${CR.sectors.map(([s0, kinds]) => `if (p.y > ${s0.toFixed(1)} && p.y < ${(s0 + CR.len).toFixed(1)}) {
    float A = smoothstep(${s0.toFixed(1)}, ${(s0 + CR.split).toFixed(1)}, p.y) * (1.0 - smoothstep(${(s0 + CR.len - CR.split).toFixed(1)}, ${(s0 + CR.len).toFixed(1)}, p.y));
    float B = smoothstep(${(s0 + CR.rise[0]).toFixed(1)}, ${(s0 + CR.rise[1]).toFixed(1)}, p.y) * (1.0 - smoothstep(${(s0 + CR.len - CR.rise[1]).toFixed(1)}, ${(s0 + CR.len - CR.rise[0]).toFixed(1)}, p.y));
    float L = smoothstep(${(s0 + 1200).toFixed(1)}, ${(s0 + 2400).toFixed(1)}, p.y) * (1.0 - smoothstep(${(s0 + CR.len - 2400).toFixed(1)}, ${(s0 + CR.len - 1200).toFixed(1)}, p.y));
    float best = 1e9;
    ${[0, 1, 2].map((k) => { const kind = kinds[k], [dh, w, e] = CR.kinds[kind], li = kind === 'C' ? 'x' : kind === 'P' ? 'y' : 'z'; return `{ float dc = d + ${((k - 1) * CR.lat).toFixed(1)} * A, u = abs(dc) - crWobG(p.y, ${k.toFixed(1)}, sign(dc)) * ${kind === 'P' ? '0.35' : '1.0'}, on = crFloor${kind}(u);
      add += B * ${dh.toFixed(1)} * on; damp = max(damp, B * on); wall = max(wall, B * 4.0 * on * (1.0 - on));
      if (abs(dc) < best) { best = abs(dc); look.xyz = vec3(0.0); look.${li} = L * (1.0 - smoothstep(${w.toFixed(1)}, ${(w + Math.min(e, 80)).toFixed(1)}, u)); } }` }).join('\n    ')}
    float nose = ${(s0 + CR.nose).toFixed(1)}, fend = ${(s0 + CR.len - CR.nose).toFixed(1)};
    float hk = smoothstep(nose, nose + 300.0, p.y) * (1.0 - smoothstep(fend - 300.0, fend, p.y));
    float tw = max(0.45, smoothstep(nose, nose + 1600.0, p.y) * (1.0 - smoothstep(fend - 1600.0, fend, p.y)));
    float fh = hk * (1.0 + 0.8 * (1.0 - smoothstep(nose + 300.0, nose + 1400.0, p.y)));
    float lz = smoothstep(nose + 1400.0, nose + 2600.0, p.y) * (1.0 - smoothstep(fend - 2600.0, fend - 1400.0, p.y));
    if (fh > 0.0) {
      float dq0 = d + ${(0.5 * CR.lat).toFixed(1)} * A, dq1 = d - ${(0.5 * CR.lat).toFixed(1)} * A;
      float q0 = abs(dq0) - 0.6 * crWobG(p.y, 3.0, sign(dq0)), q1 = abs(dq1) - 0.6 * crWobG(p.y, 4.0, sign(dq1));
      float h0 = ${CR.fin[0].toFixed(1)} * (0.78 + 0.14 * sin(p.y / 900.0 - 2.1) + 0.08 * sin(p.y / 317.0 - 4.55)) * mix(1.0, ${(kinds[2] === 'P' || kinds[1] === 'P' ? 0.3 : 1).toFixed(2)}, lz);
      float h1 = ${CR.fin[0].toFixed(1)} * (0.78 + 0.14 * sin(p.y / 900.0 + 2.1) + 0.08 * sin(p.y / 317.0 + 4.55)) * mix(1.0, ${(kinds[0] === 'P' || kinds[1] === 'P' ? 0.3 : 1).toFixed(2)}, lz);
      float f0 = 1.0 - smoothstep(${CR.fin[1].toFixed(1)} * tw, ${(CR.fin[1] + CR.fin[2]).toFixed(1)} * tw, q0), f1 = 1.0 - smoothstep(${CR.fin[1].toFixed(1)} * tw, ${(CR.fin[1] + CR.fin[2]).toFixed(1)} * tw, q1);
      add += fh * (h0 * f0 + h1 * f1);
      look.w = hk * max(f0, f1);
      wall = max(wall, look.w);
      look.xyz *= 1.0 - look.w;
    }
  }`).join(' else ')}
  return add;
}` : ''}
${REENTRY ? `// RE-ENTRY: the runway (terrain.ts reRunwayX, reH — the same).
float reRunwayXG(float z) { return ${RE_X0.toFixed(3)} + (z - ${RE_A0.toFixed(1)}) * ${RE_DX.toExponential(6)}; }
float reRunwayW(vec2 p) { return smoothstep(${(RE.z0 - 600).toFixed(1)}, ${RE.z0.toFixed(1)}, p.y) * (1.0 - smoothstep(${RE.z1.toFixed(1)}, ${(RE.z1 + 600).toFixed(1)}, p.y)) * (1.0 - smoothstep(${RE.half.toFixed(1)}, ${(RE.half + 250).toFixed(1)}, abs(p.x - reRunwayXG(p.y)))); }` : ''}
${BLACKI || BI_FREE ? `// BLACK ICE: the lake (terrain.ts biLineX, biHalf, biLake, biRidges, biH — the same).
float biLineXG(float z) { return ${BI_LINE.map(([a, L, ph]) => `${a.toFixed(1)} * (sin(6.2831853 * z / ${L.toFixed(1)} + ${ph.toFixed(3)}) - ${Math.sin(ph).toFixed(6)})`).join(' + ')}; }
float biHalfG(float z) { float n = smoothstep(${BI.narrow[0].toFixed(1)}, ${BI.narrow[1].toFixed(1)}, z); return (${BI.half.toFixed(1)} + 700.0 * sin(6.2831853 * z / 13000.0 + 1.1)) * (1.0 - n) + ${BI.narrow[2].toFixed(1)} * n; }
float biLakeG(vec2 p) {
  float along = smoothstep(${(BI.span[0] - BI.shoreZ).toFixed(1)}, ${BI.span[0].toFixed(1)}, p.y) * (1.0 - smoothstep(${BI.span[1].toFixed(1)}, ${(BI.span[1] + BI.shoreZ).toFixed(1)}, p.y));
  if (along <= 0.0) return 0.0;
  float hw = biHalfG(p.y), sw = ${BI.shoreW.toFixed(1)} - ${(BI.shoreW - BI.shoreNarrow).toFixed(1)} * smoothstep(${BI.narrow[0].toFixed(1)}, ${BI.narrow[1].toFixed(1)}, p.y);
  return along * (1.0 - smoothstep(hw, hw + sw, abs(p.x - biLineXG(p.y))));
}
float biNarrowKG(float z) { return smoothstep(${(BI.narrow[0] - 2000).toFixed(1)}, ${BI.narrow[1].toFixed(1)}, z) * (1.0 - smoothstep(${(BI.span[1] + BI.shoreZ).toFixed(1)}, ${(BI.span[1] + BI.shoreZ + 4000).toFixed(1)}, z)); }
float biRidgesG(vec2 p) {
  float add = 0.0, d = abs(p.x - biLineXG(p.y));
  ${BI.ridges.map(([rz, H, half, r]) => `{ float dz = p.y - ${rz.toFixed(1)} - 140.0 * sin(d * 0.0011 + ${(rz % (2 * Math.PI)).toFixed(6)}) * smoothstep(500.0, 1500.0, d); if (dz > ${(-r * 3).toFixed(1)} && dz < ${(r * 3 + BI.lead).toFixed(1)}) { float u = dz / ${r.toFixed(1)}, q = (dz - ${BI.lead.toFixed(1)}) / 55.0; add += (${H.toFixed(1)} * exp(-u * u) - 26.0 * exp(-q * q)) * (1.0 - smoothstep(${(half * 0.8).toFixed(1)}, ${half.toFixed(1)}, d)); } }`).join('\n  ')}
  return add;
}` : ''}
${GIANTS || GI_FREE ? `// GIANTS: the line and the fallen giants' ridges (terrain.ts giLineX, giLogs, the same); where the sun's shafts land.
uniform vec4 uShaft[16];
float giShaftG(vec2 p) { float l = 0.0; for (int i = 0; i < 16; i++) { vec4 s = uShaft[i]; if (s.w < 0.5) continue; vec2 d = (p - s.xy) / vec2(s.z, s.z * 1.8); l = max(l, 1.0 - smoothstep(0.55, 1.0, length(d))); } return l; }
float giLineXG(float z) { return ${GI_LINE.map(([a, L, ph]) => `${a.toFixed(1)} * (sin(6.2831853 * z / ${L.toFixed(1)} + ${ph.toFixed(3)}) - ${Math.sin(ph).toFixed(6)})`).join(' + ')}; }
float giLogsG(vec2 p) {
  float add = 0.0, d = p.x - giLineXG(p.y);
  ${GI.logs.map(([lz, H, half, r]) => `{ float dz = p.y - ${lz.toFixed(1)}; if (abs(dz) < ${(r * 3).toFixed(1)}) { float u = dz / ${r.toFixed(1)}, q = (dz - 60.0) / 55.0; add += (${H.toFixed(1)} * exp(-u * u) - 26.0 * exp(-q * q)) * (1.0 - smoothstep(${(half * 0.8).toFixed(1)}, ${half.toFixed(1)}, abs(d))); } }`).join('\n  ')}
  return add;
}` : ''}
${SULPH || SU_FREE ? `// SULPHUR SPRINGS: the basin (terrain.ts suLineX, suT, suS, suFloor, suRaw, the same, term for term). gSuDepth: how
// deep the acid lake is where groundH last looked (m; ≤ 0 dry, −1000 off the floor) — as gLakeDepth.
float gSuDepth = -1000.0;
float suLineXG(float z) { return ${SU_LINE.map(([a, L, ph]) => `${a.toFixed(1)} * (sin(6.2831853 * z / ${L.toFixed(1)} + ${ph.toFixed(3)}) - ${Math.sin(ph).toFixed(6)})`).join(' + ')}; }
float suTG(vec2 p) { float d = (p.x - suLineXG(p.y)) / ${SU.rx.toFixed(1)}, e = (p.y - ${SU.cz.toFixed(1)}) / ${SU.rz.toFixed(1)}; return sqrt(d * d + e * e); }
float suSG(float t, float dz) {
  float r = t * ${SU.rz.toFixed(1)}, st = 0.0;
  ${Array.from({ length: SU.steps }, (_, k) => { const rk = SU.stair[0] - ((SU.stair[0] - SU.stair[1] - SU.riser) / (SU.steps - 1)) * k; return `st += 1.0 - smoothstep(${(rk - SU.riser).toFixed(1)}, ${rk.toFixed(1)}, r);` }).join(' ')}
  st /= ${SU.steps.toFixed(1)};
  float wE = 1.0 - smoothstep(-6000.0, 6000.0, dz);
  return wE * st + (1.0 - wE) * (1.0 - smoothstep(${SU.ramp[0].toFixed(1)}, ${SU.ramp[1].toFixed(1)}, r));
}
float suFloorG(vec2 p) {
  float f = 7.0 * sin(p.x / 1300.0 + 0.7) * sin(p.y / 1700.0 + 1.9) + 4.0 * sin(p.x / 610.0 + p.y / 890.0 + 2.6);
  float lx = suLineXG(p.y);
  ${SU.bowls.map(([lat, bz, dep, r]) => `{ vec2 q = p - vec2(lx + ${lat.toFixed(1)}, ${bz.toFixed(1)}); float qq = dot(q, q) / ${(r * r).toFixed(1)}; if (qq < 4.0) f -= ${dep.toFixed(1)} * exp(-qq) * (1.0 - smoothstep(2.0, 4.0, qq)); }`).join('\n  ')}
  return f;
}
float suRawG(vec2 p, float h, float t) {
  if (t >= ${SU.outer.toFixed(3)}) return h;
  if (t >= 1.0) return h + ${SU.rimH.toFixed(1)} * (1.0 - smoothstep(1.0, ${SU.outer.toFixed(3)}, t));
  float S = suSG(t, p.y - ${SU.cz.toFixed(1)});
  return h * (1.0 - 0.85 * S) + ${SU.rimH.toFixed(1)} + ${(SU.floor - SU.rimH).toFixed(1)} * S + suFloorG(p) * S;
}
float suSmax(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return max(a, b) + h * h * k * 0.25; }` : ''}
float riverAt(vec2 p) {
  #ifdef BIOME_CITY
  return 0.0;
  #endif
  float c = sin(KW(7.0, 17.0) + 0.4 + 0.9 * sin(KW(23.0, -5.0) + 2.0) + 0.5 * sin(KW(-13.0, 29.0) + 1.0));
  float m = 0.5 + 0.5 * sin(KW(4.0, -3.0) + 0.7) * cos(KW(2.0, 5.0) + 0.2);
  #if defined(BIOME_ICE)
  ${BLACKI ? `{ float r = (1.0 - smoothstep(0.1, 0.62, abs(c))) * smoothstep(0.15, 0.4, m); if (r > 0.0) r *= 1.0 - biLakeG(p); return r; }` : ''}
  ${BI_FREE ? `{ float r = (1.0 - smoothstep(0.1, 0.62, abs(c))) * smoothstep(0.15, 0.4, m); if (r > 0.0) { vec2 bq = biLocalG(p); if (bq.x > -1e8) r *= 1.0 - biLakeG(bq); } return r; }` : ''}
  return (1.0 - smoothstep(0.1, 0.62, abs(c))) * smoothstep(0.15, 0.4, m);
  #elif defined(BIOME_LAVA)
  float rl = (1.0 - smoothstep(0.04, 0.36, abs(c))) * smoothstep(0.25, 0.5, m)${SULPH ? ' * smoothstep(1.05, 1.25, suTG(p))' : ''};
  ${SU_FREE ? `if (rl > 0.0) { vec2 sq = suLocalG(p); if (sq.x > -1e8) rl *= smoothstep(1.05, 1.25, suTG(sq)); }` : ''}
  return rl;
  #elif defined(BIOME_FOREST)
  float r = (1.0 - smoothstep(0.05, 0.4, abs(c))) * smoothstep(0.22, 0.48, m);
  ${CFOREST ? `if (r > 0.0) r *= 1.0 - smoothstep(30.0, 150.0, cfAddG(p) * cfSpanG(p.y));` : ''}
  ${CF_FREE ? `if (r > 0.0 && uCfFree > 0.5) { vec2 lp = cfLocalG(p); if (lp.x > -1e8) r *= 1.0 - smoothstep(30.0, 150.0, cfAddG(lp) * cfSpanG(lp.y)); }` : ''}
  ${LC_FREE ? `if (r > 0.0) { vec2 lq = lcLocalG(p); if (lq.x > -1e8) r *= 1.0 - lcCoreKG(lq); }` : ''}
  ${FF_FREE ? `if (r > 0.0) { vec2 fq = ffLocalG(p); if (fq.x > -1e8) r *= 1.0 - (1.0 - smoothstep(1300.0, 1900.0, abs(fq.x - ffValleyXG(fq.y)))) * smoothstep(-30000.0, -15000.0, fq.y) * (1.0 - smoothstep(118000.0, 133000.0, fq.y)); }` : ''}
  ${BALLOONS ? `if (r > 0.0) r *= bvRiverKG(p);` : ''}${BV_FREE ? `if (r > 0.0) { vec2 vq = bvLocalG(p); if (vq.x > -1e8) r *= bvRiverKG(vq); }` : ''}
  ${GIANTS ? `if (r > 0.0) r *= 1.0 - (1.0 - smoothstep(${GI.hollow[1].toFixed(1)}, ${(GI.hollow[1] + 300).toFixed(1)}, p.y)) * smoothstep(${(GI.hollow[0] - 300).toFixed(1)}, ${GI.hollow[0].toFixed(1)}, p.y) * (1.0 - smoothstep(${(GI.hollow[2] + 60).toFixed(1)}, ${(GI.hollow[2] + 220).toFixed(1)}, abs(p.x - giLineXG(p.y))));` : ''}
  ${GI_FREE ? `if (r > 0.0) { vec2 gq = giLocalG(p); if (gq.x > -1e8) r *= 1.0 - (1.0 - smoothstep(${GI.hollow[1].toFixed(1)}, ${(GI.hollow[1] + 300).toFixed(1)}, gq.y)) * smoothstep(${(GI.hollow[0] - 300).toFixed(1)}, ${GI.hollow[0].toFixed(1)}, gq.y) * (1.0 - smoothstep(${(GI.hollow[2] + 60).toFixed(1)}, ${(GI.hollow[2] + 220).toFixed(1)}, abs(gq.x - giLineXG(gq.y)))); }` : ''}
  return r;
  #else
  return (1.0 - smoothstep(0.03, 0.3, abs(c))) * smoothstep(0.3, 0.55, m);
  #endif
}
/** The river's strength along its course here — the most riverAt reaches across it (its deepest line): the scatter puts
 *  reeds in the outer part of each reach's own water, wherever its edge lies. */
float riverM(vec2 p) {
  #ifdef BIOME_CITY
  return 0.0;
  #endif
  float m = 0.5 + 0.5 * sin(KW(4.0, -3.0) + 0.7) * cos(KW(2.0, 5.0) + 0.2);
  #if defined(BIOME_ICE)
  return smoothstep(0.15, 0.4, m);
  #elif defined(BIOME_LAVA)
  return smoothstep(0.25, 0.5, m);
  #elif defined(BIOME_FOREST)
  return smoothstep(0.22, 0.48, m);
  #else
  return smoothstep(0.3, 0.55, m);
  #endif
}
#define MAX_MOUNDS ${MAX_MOUNDS}
uniform vec4 uMounds[MAX_MOUNDS];
uniform int uMoundCount;
uniform sampler2D tLand;
uniform vec4 uLandBox;
uniform vec4 uLandN;
float land1H(vec2 p) {
  if (uLandBox.w < 0.5) return 0.0;
  vec2 f = (p - uLandBox.xy) / uLandBox.z;
  if (f.x < 0.0 || f.y < 0.0 || f.x >= uLandN.x - 1.0 || f.y >= uLandN.y - 1.0) return 0.0;
  ivec2 i = ivec2(floor(f));
  vec2 t = f - vec2(i);
  float a = texelFetch(tLand, i, 0).r, b = texelFetch(tLand, i + ivec2(1, 0), 0).r;
  float c = texelFetch(tLand, i + ivec2(0, 1), 0).r, d = texelFetch(tLand, i + ivec2(1, 1), 0).r;
  return mix(mix(a, b, t.x), mix(c, d, t.x), t.y);
}
uniform sampler2D tLandF;
uniform vec4 uLandFN;
/** The land, coarse (see tLandF): for the far rings' vertices. */
float land1HF(vec2 p) {
  if (uLandBox.w < 0.5) return 0.0;
  vec2 f = (p - uLandBox.xy) / uLandFN.z;
  if (f.x < 0.0 || f.y < 0.0 || f.x >= uLandFN.x - 1.0 || f.y >= uLandFN.y - 1.0) return 0.0;
  ivec2 i = ivec2(floor(f));
  vec2 t = f - vec2(i);
  float a = texelFetch(tLandF, i, 0).r, b = texelFetch(tLandF, i + ivec2(1, 0), 0).r;
  float c = texelFetch(tLandF, i + ivec2(0, 1), 0).r, d = texelFetch(tLandF, i + ivec2(1, 1), 0).r;
  // (0 only where the land itself is at its point — the floor, a way in: the coarse points beside the floor
  //  are the land's own average, never pulled down to it.)
  return mix(mix(a, b, t.x), mix(c, d, t.x), t.y) * smoothstep(0.5, 8.0, land1H(p));
}
#ifdef LAND2
uniform sampler2D tLand2;
uniform sampler2D tLand2F;
uniform vec4 uLand2Box;
uniform vec4 uLand2N;
uniform sampler2D tLand2R;
uniform sampler2D tLand2RF;
uniform sampler2D tLand2RFF;
uniform vec4 uLand2RBox;
uniform vec4 uLand2RN;
uniform vec4 uLand2RFFN;
/** p brought to the copy of it nearest a tile's middle (the world repeats every REBASE — see wrapNear). */
vec2 wrapNear(vec2 p, vec2 o, vec2 size) { return p - ${REBASE.toFixed(1)} * floor((p - o - 0.5 * size) / ${REBASE.toFixed(1)} + 0.5); }
/** A tile's bilinear height at p: its origin and cell, its size. */
float tileAt(sampler2D tx, vec2 o, float cell, vec2 n, vec2 p) {
  vec2 f = (wrapNear(p, o, cell * (n - 1.0)) - o) / cell;
  if (f.x < 0.0 || f.y < 0.0 || f.x >= n.x - 1.0 || f.y >= n.y - 1.0) return 0.0;
  ivec2 i = ivec2(floor(f));
  vec2 t = f - vec2(i);
  float a = texelFetch(tx, i, 0).r, b = texelFetch(tx, i + ivec2(1, 0), 0).r;
  float c = texelFetch(tx, i + ivec2(0, 1), 0).r, d = texelFetch(tx, i + ivec2(1, 1), 0).r;
  return mix(mix(a, b, t.x), mix(c, d, t.x), t.y);
}
#endif
/** The free world's mountain (LAND2): 0 off it — away from it, one test against its box. */
float land2H(vec2 p) {
  #ifdef LAND2
  if (uLand2Box.w < 0.5) return 0.0;
  // (Its own grid, and the region's round it: one height between them — mountain.ts MountainGrid.)
  float h = tileAt(tLand2, uLand2Box.xy, uLand2Box.z, uLand2N.xy, p);
  if (uLand2RBox.w > 0.5) h += tileAt(tLand2R, uLand2RBox.xy, uLand2RBox.z, uLand2RN.xy, p);
  return h;
  #else
  return 0.0;
  #endif
}
float land2HF(vec2 p) {
  #ifdef LAND2
  if (uLand2Box.w < 0.5) return 0.0;
  vec2 f = (wrapNear(p, uLand2Box.xy, uLand2Box.z * (uLand2N.xy - 1.0)) - uLand2Box.xy) / (uLand2Box.z * 4.0);
  if (f.x < 0.0 || f.y < 0.0 || f.x >= uLand2N.z - 1.0 || f.y >= uLand2N.w - 1.0) return uLand2RBox.w > 0.5 ? tileAt(tLand2RF, uLand2RBox.xy, uLand2RBox.z * 2.0, uLand2RN.zw, p) * smoothstep(0.5, 8.0, land2H(p)) : 0.0;
  ivec2 i = ivec2(floor(f));
  vec2 t = f - vec2(i);
  float a = texelFetch(tLand2F, i, 0).r, b = texelFetch(tLand2F, i + ivec2(1, 0), 0).r;
  float c = texelFetch(tLand2F, i + ivec2(0, 1), 0).r, d = texelFetch(tLand2F, i + ivec2(1, 1), 0).r;
  float h = mix(mix(a, b, t.x), mix(c, d, t.x), t.y);
  if (uLand2RBox.w > 0.5) h += tileAt(tLand2RF, uLand2RBox.xy, uLand2RBox.z * 2.0, uLand2RN.zw, p);
  return h * smoothstep(0.5, 8.0, land2H(p));
  #else
  return 0.0;
  #endif
}
/** Half a cell of the mountain's grid at p: the fine grid's inside its box, the region's round it (blended over the
 *  band where they share H — mountain.ts PART). The span its normals are taken over (world.ts). */
float land2Half(vec2 p) {
  #ifdef LAND2
  if (uLand2Box.w < 0.5) return 3.0;
  vec2 f = (wrapNear(p, uLand2Box.xy, uLand2Box.z * (uLand2N.xy - 1.0)) - uLand2Box.xy) / uLand2Box.z;
  float din = min(min(f.x, f.y), min(uLand2N.x - 1.0 - f.x, uLand2N.y - 1.0 - f.y)) * uLand2Box.z;
  float r = uLand2RBox.w > 0.5 ? uLand2RBox.z : uLand2Box.z;
  return 0.5 * mix(r, uLand2Box.z, smoothstep(0.0, 3000.0, din));
  #else
  return 3.0;
  #endif
}
/** All the land: the gorge's and the free mountain's. */
float landH(vec2 p) { return land1H(p) + land2H(p); }
float landHF(vec2 p) { return land1HF(p) + land2HF(p); }
uniform sampler2D tLandFF;
uniform vec4 uLandFFN;
#ifdef LAND2
uniform sampler2D tLand2FF;
uniform vec4 uLand2FFN;
#endif
/** A land's 960 m twin (the farthest ring, 60–150 km): sampled in its box, 0 off it. */
float landFFat(sampler2D tx, vec4 box, vec4 n, vec2 p) {
  if (box.w < 0.5) return 0.0;
  vec2 f = (p - box.xy) / n.z;
  if (f.x < 0.0 || f.y < 0.0 || f.x >= n.x - 1.0 || f.y >= n.y - 1.0) return 0.0;
  ivec2 i = ivec2(floor(f));
  vec2 u = f - vec2(i);
  float a = texelFetch(tx, i, 0).r, b = texelFetch(tx, i + ivec2(1, 0), 0).r;
  float c = texelFetch(tx, i + ivec2(0, 1), 0).r, d = texelFetch(tx, i + ivec2(1, 1), 0).r;
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float land2HFF(vec2 p) {
  #ifdef LAND2
  return landFFat(tLand2FF, uLand2Box, uLand2FFN, wrapNear(p, uLand2Box.xy, uLand2FFN.z * (uLand2FFN.xy - 1.0))) + landFFat(tLand2RFF, uLand2RBox, uLand2RFFN, wrapNear(p, uLand2RBox.xy, uLand2RFFN.z * (uLand2RFFN.xy - 1.0)));
  #else
  return 0.0;
  #endif
}
float landHFF(vec2 p) { return landFFat(tLandFF, uLandBox, uLandFFN, p) + land2HFF(p); }
// VERDANT's lakes (lakeAt in the JS above, identical): gLakeDepth is how far under the water level the sunk land lies
// at the last groundH (m; −1000 off the lakes) — the terrain's water, the trees and the scatter read it.
uniform sampler2D tLakeNoise;
uniform vec2 uWorldShift;
float gLakeDepth = -1000.0;
#if defined(BIOME_FOREST) && !defined(BIOME_JUNGLE)
float lakeAt(vec2 p) {
  vec2 q = (p - uWorldShift) * 0.0000012;
  vec2 wq = vec2(textureLod(tLakeNoise, (q + 1.3) * 0.125, 0.0).r, textureLod(tLakeNoise, (q + 8.1) * 0.125, 0.0).r) - 0.5;
  return smoothstep(0.585, 0.615, textureLod(tLakeNoise, (q * 1.7 + wq * 2.2 + 5.0) * 0.125, 0.0).r);
}
#elif defined(BIOME_LAVA)
float lakeAt(vec2 p) {
  vec2 X = p - uWorldShift;
  float hot = smoothstep(0.62, 0.74, textureLod(tLakeNoise, (X * 2.5e-6 + 11.0) * 0.125, 0.0).r) * smoothstep(0.45, 0.7, textureLod(tLakeNoise, (X * 2e-5 + 3.0) * 0.125, 0.0).r);
  return smoothstep(0.35, 0.55, hot);
}
#endif
#if (defined(BIOME_FOREST) && !defined(BIOME_JUNGLE)) || defined(BIOME_LAVA)
float lakeApply(vec2 p, float h) {
  float m = lakeAt(p);
  if (m <= 0.0) { gLakeDepth = -1000.0; return h; }
  float hl = h + (${LAKE_W.toFixed(1)} - ${LAKE_DEPTH.toFixed(1)} - h) * m;
  gLakeDepth = ${LAKE_W.toFixed(1)} - hl;
  return hl + max(${LAKE_W.toFixed(1)} - hl, 0.0) * smoothstep(0.0, 0.12, m);
}
#else
float lakeApply(vec2 p, float h) { return h; }
#endif
// The planet view's provinces (src/space.ts spgroundCol), on the ground too: its darker regions, hundreds of km
// across (VERDANT's are its lakes). Read per vertex: they change over tens of km.
uniform vec2 uProvAt;
uniform vec4 uProvA;
uniform vec2 uProvB;
float provAt(vec2 p) {
  vec2 d = (p - uProvAt) * 0.00001;
  return uProvA.x + uProvA.y * d.x + uProvA.z * d.y + uProvA.w * d.x * d.x + uProvB.x * d.y * d.y + uProvB.y * d.x * d.y;
}
${CITY ? CITY_GLSL : ''}
${CROSSING || CR_FREE ? `// THE CROSSING's routes and fins: p in its own frame.
float crHG(vec2 p, float h) {
    // THE CROSSING's routes and fins (the JS crH).
    float damp, wall; vec4 look;
    float add = crAddG(p, damp, look, wall);
    h = h * (1.0 - 0.75 * damp) + add;
  return h;
}` : ''}
${BALLOONS || BV_FREE ? `// DAWN BALLOONS' valley: p in its own frame.
float bvHG(vec2 p, float h) {
    // DAWN BALLOONS' valley (the JS bvH).
    float d = abs(p.x - bvLineXG(p.y)), w = smoothstep(-12000.0, -4000.0, p.y) * (1.0 - smoothstep(80000.0, 90000.0, p.y));
    float fw = bvFloorWG(p.y), wl = smoothstep(fw, fw + ${BV.wallW.toFixed(1)}, d);
    float xk = 1.0 - smoothstep(fw + ${(BV.wallW + BV.out[0]).toFixed(1)}, fw + ${(BV.wallW + BV.out[1]).toFixed(1)}, d);
    float wh = ${BV.wall.toFixed(1)} * (1.0 - smoothstep(${BV.open[0].toFixed(1)}, ${BV.open[1].toFixed(1)}, p.y));
    h = h * (1.0 - 0.6 * w * (1.0 - wl)) + w * xk * (bvRiseG(p.y) + wh * wl * wl * (3.0 - 2.0 * wl));
  return h;
}` : ''}
${SULPH || SU_FREE ? `// SULPHUR SPRINGS' basin and its lakes: p in its own frame (sets gSuDepth).
float suHG(vec2 p, float h) {
    // SULPHUR SPRINGS' basin and its lakes (the JS suH).
    float t = suTG(p);
    float r = suRawG(p, h, t);
    gSuDepth = t < 0.62 ? ${SU.lake.toFixed(1)} - r : -1000.0;
    h = t < 0.62 ? suSmax(r, ${SU.lake.toFixed(1)}, 4.0) : r;
  return h;
}` : ''}
${EJECTA || EJ_FREE ? `// EJECTA's cone: p in its own frame.
float ejHG(vec2 p, float h) {
    // EJECTA's cone (the JS ejH, term for term).
    float d = length(p - vec2(${EJ.cx.toFixed(1)}, ${EJ.cz.toFixed(1)}));
    if (d < ${EJ.R.toFixed(1)}) {
      float t = 1.0 - d / ${EJ.R.toFixed(1)};
      h = h * smoothstep(0.0, 0.25, 1.0 - t) + ${EJ.H.toFixed(1)} * pow(t, ${EJ.k.toFixed(2)}) - ${EJ.craterD.toFixed(1)} * (1.0 - smoothstep(${(EJ.craterR * 0.4).toFixed(1)}, ${EJ.craterR.toFixed(1)}, d));
    }
  return h;
}` : ''}
${BLACKI || BI_FREE ? `// BLACK ICE's lake: p in its own frame.
float biHG(vec2 p, float h) {
    // BLACK ICE's lake, the narrows' banks, the pressure ridges (the JS biH).
    float w = biLakeG(p), nk = biNarrowKG(p.y);
    if (nk > 0.0) { float hw = biHalfG(p.y); h += ${BI.banks.toFixed(1)} * nk * smoothstep(hw + 200.0, hw + 800.0, abs(p.x - biLineXG(p.y))); }
    h = h + (${BI.level.toFixed(1)} - h) * w + biRidgesG(p);
  return h;
}` : ''}
${FLOOD || FF_FREE ? `// FLASH FLOOD's valley: p in its own frame.
float ffHG(vec2 p, float h) {
    // FLASH FLOOD's valley (the JS groundH's floodValleyH, term for term), over its span only (floodSpan: none where the
    // world's shift moves you on — an endless valley jumped hundreds of metres there, the ground under you 26 m).
    vec2 pu = p;
    float vw = smoothstep(-30000.0, -15000.0, pu.y) * (1.0 - smoothstep(118000.0, 133000.0, pu.y));
    float vx = ${FV.map(([a, L, ph]) => `${a.toFixed(1)} * (sin(TAU * pu.y / ${L.toFixed(1)} + ${ph.toFixed(3)}) - ${Math.sin(ph).toFixed(6)})`).join(' + ')};
    float d = pu.x - vx;
    float chx = ${FCH.map(([a, L, ph]) => `${a.toFixed(1)} * sin(TAU * pu.y / ${L.toFixed(1)} + ${ph.toFixed(3)})`).join(' + ')};
    float s = sin(TAU * pu.y / 16000.0 + 0.8), cd = d - chx, wall = max(0.0, abs(d) - 620.0);
    h += (h * (0.3 + 0.7 * smoothstep(300.0, 950.0, abs(d))) + 0.015 * s * d - 2.5 * exp(-(cd * cd) / 40000.0) + 26.0 * (1.0 - exp(-wall / 900.0)) - h) * vw;
  return h;
}` : ''}
${LOSTC || LC_FREE ? `// LOST CITY's causeway, swamp and plazas (the JS lcH, term for term): p in its own frame.
float lcHG(vec2 p, float h) {
    float ax = abs(p.x);
    float al = smoothstep(${(LC.cw0 - 900).toFixed(1)}, ${LC.cw0.toFixed(1)}, p.y) * (1.0 - smoothstep(${LC.cw1.toFixed(1)}, ${(LC.cw1 + 900).toFixed(1)}, p.y));
    if (al > 0.0) {
      float sw = (1.0 - smoothstep(${(LC.swamp - 400).toFixed(1)}, ${LC.swamp.toFixed(1)}, ax)) * al;
      float tp = (1.0 - smoothstep(${LC.cwW.toFixed(1)}, ${(LC.cwW + LC.cwS).toFixed(1)}, ax)) * al;
      h = h * (1.0 - 0.75 * sw) - ${LC.swampSink.toFixed(2)} * sw + ${(LC.cwH + LC.swampSink).toFixed(2)} * tp;
      float lift = smoothstep(0.2, 0.45, al) * (1.0 - smoothstep(0.5, 0.8, al));
      if (ax < ${LC.swamp.toFixed(1)} && h < ${(LC.swampLevel + 0.3).toFixed(2)}) h += (${(LC.swampLevel + 0.3).toFixed(2)} - h) * lift;
    }
    ${LC.plazas.map(([z0, z1, hx, lv]) => `{ float m = smoothstep(${(z0 - 300).toFixed(1)}, ${z0.toFixed(1)}, p.y) * (1.0 - smoothstep(${z1.toFixed(1)}, ${(z1 + 300).toFixed(1)}, p.y)) * (1.0 - smoothstep(${hx.toFixed(1)}, ${(hx + 160).toFixed(1)}, ax)); h += (${lv.toFixed(2)} - h) * m; }`).join('\n    ')}
    ${LC.pads.map(([px, pz, r0, r1, lv]) => `{ float m = 1.0 - smoothstep(${r0.toFixed(1)}, ${r1.toFixed(1)}, length(p - vec2(${px.toFixed(1)}, ${pz.toFixed(1)}))); h += (${lv.toFixed(2)} - h) * m; }`).join('\n    ')}
  return h;
}` : ''}
float groundH(vec2 p) {
  float h = 0.0;
  for (int i = 0; i < MAX_MOUNDS; i++) {
    if (i >= uMoundCount) break;
    vec4 m = uMounds[i];
    vec2 d = p - m.xy;
    float q = dot(d, d) / max(m.w * m.w, 1.0);
    if (q < 9.0) h += m.z * exp(-q);
  }
  #ifdef BIOME_CITY
  return h + cityHill(p);
  #endif
  ${glslWaves}
  float c = cos(KW(47.0, -19.0) + 1.1);
  h += 3.0 * c * c * c * c * (0.55 + 0.45 * sin(KW(5.0, 3.0) + 0.4));
  h -= 5.0 * riverAt(p);
  ${FLOOD ? `
  h = ffHG(p, h);` : ''}${FF_FREE ? `
  // …and in MONSOON's open world, in its own frame (the JS ffLocal).
  { vec2 fq = ffLocalG(p); if (fq.x > -1e8) h = ffHG(fq, h); }` : ''}
${EJECTA ? `
  h = ejHG(p, h);` : ''}${EJ_FREE ? `
  // …and in CINDER's open world, in its own frame (the JS ejLocal).
  { vec2 eq = ejLocalG(p); if (eq.x > -1e8) h = ejHG(eq, h); }` : ''}
${CFOREST ? `
  // CLOUD FOREST's ridge and its island peaks (the JS cfH).
  h += cfAddG(p) * cfSpanG(p.y);` : ''}
${CF_FREE ? `
  // …and in MONSOON's open world, in its own frame (the JS cfLocal).
  if (uCfFree > 0.5) { vec2 lp = cfLocalG(p); if (lp.x > -1e8) h += cfAddG(lp) * cfSpanG(lp.y); }` : ''}
${GIANTS ? `
  // GIANTS' fallen giants (the JS giLogs).
  h += giLogsG(p);` : ''}${GI_FREE ? `
  // …and in VERDANT's open world, in its own frame (the JS giLocal).
  { vec2 gq = giLocalG(p); if (gq.x > -1e8) h += giLogsG(gq); }` : ''}
${BALLOONS ? `
  h = bvHG(p, h);` : ''}${BV_FREE ? `
  // …and in VERDANT's open world, in its own frame (the JS bvLocal).
  { vec2 vq = bvLocalG(p); if (vq.x > -1e8) h = bvHG(vq, h); }` : ''}
${REENTRY ? `{
    // RE-ENTRY's runway (the JS reH).
    if (p.y > ${(RE.z0 - 600).toFixed(1)} && p.y < ${(RE.z1 + 600).toFixed(1)}) h = h + (${RE.level.toFixed(1)} - h) * reRunwayW(p);
  }` : ''}
${CROSSING ? `
  h = crHG(p, h);` : ''}${CR_FREE ? `
  // …and in RED MESA's open world, in its own frame (the JS crLocal).
  { vec2 rq = crLocalG(p); if (rq.x > -1e8) h = crHG(rq, h); }` : ''}
${BLACKI ? `
  h = biHG(p, h);` : ''}${BI_FREE ? `
  // …and in POLAR SHELF's open world, in its own frame (the JS biLocal).
  { vec2 bq = biLocalG(p); if (bq.x > -1e8) h = biHG(bq, h); }` : ''}
${SULPH ? `
  h = suHG(p, h);` : ''}${SU_FREE ? `
  // …and in CINDER's open world, in its own frame (the JS suLocal).
  { vec2 sq = suLocalG(p); if (sq.x > -1e8) h = suHG(sq, h); }` : ''}
${LOSTC ? `
  h = lcHG(p, h);` : ''}${LC_FREE ? `
  // …and in MONSOON's open world, in its own frame (the JS lcLocal).
  { vec2 lq = lcLocalG(p); if (lq.x > -1e8) h = lcHG(lq, h); }` : ''}
    // (The lakes before the gorge's land, as in the JS: the land stands on whatever the ground is.)
  h = lakeApply(p, h);
  return h + landH(p);
}
#ifdef EJECTA
uniform vec4 uCrat[32];
uniform float uEjT;
uniform int uCratN;
// EJECTA's craters at p: (scorch 0–1, the rim's glow — hot as it lands, cooling over ~25 s).
vec2 ejCrater(vec2 p) {
  float sc = 0.0, gl = 0.0;
  // (Only as many as there are: all 32 on every ground pixel cost a millisecond at the start, with three.)
  for (int i = 0; i < 32; i++) {
    if (i >= uCratN) break;
    vec4 c = uCrat[i];
    float d = length(p - c.xy);
    if (d > c.z * 3.1) continue;
    // Scorched, and in rays thrown out to three times its radius (the scorch alone could not be seen at a grazing angle).
    float ang = atan(p.y - c.y, p.x - c.x), seed = fract(c.x * 0.013 + c.y * 0.007) * 6.283;
    float ray = pow(abs(sin(ang * 2.5 + seed) * sin(ang * 1.5 + seed * 2.0)), 6.0) * (1.0 - smoothstep(c.z, c.z * 3.0, d)) * step(c.z * 0.6, d);
    sc = max(sc, max((1.0 - smoothstep(c.z * 0.5, c.z * 2.4, d)) * (0.78 + 0.22 * fract(sin(dot(floor(p * 0.2) - floor(c.xy * 0.2), vec2(12.9, 78.2))) * 437.5)), ray * 0.85));
    float age = max(0.0, uEjT - c.w);
    // Its rim glowing for a minute and more, its floor half a minute (a lap is ~20 s: at 25 s and 9 s lap 2 found
    // them nearly cold).
    // (The floor fainter and quicker to crust over — by lap 2 a black crust with a few live cracks; overlapping craters
    //  capped, not summed past the bloom: flat yellow planes filled the lower half of the screen — round 2.)
    gl += exp(-(d - c.z * 0.9) * (d - c.z * 0.9) / 140.0) * exp(-age / 90.0) + exp(-d * d / (c.z * c.z * 0.15)) * exp(-age / 20.0) * 0.6;
  }
  return vec2(sc, min(gl, 1.0));
}
#endif
// (LOST CITY's, FLASH FLOOD's and CLOUD FOREST's helpers live in the terrain chunk: the scatter includes only this one,
//  and it keeps its ferns and litter out of the water.)
#if defined(LOSTC) || defined(LC_FREE)
uniform vec4 uClr[24];
// 0 in a ruin's clearing, 1 clear of them all (a 60 m fringe).
float lcClear(vec2 p) {
  float k = 1.0;
  for (int i = 0; i < 24; i++) { vec4 c = uClr[i]; if (c.z > 0.0) k *= smoothstep(c.z, c.z + 60.0, distance(p, c.xy)); }
  return k;
}
// LOST CITY's stone underfoot: 1 on the causeway's top, the plazas and the ceremonial way between them (to the pyramid's
// foot); 0.6 on the causeway's revetted sides; 0 elsewhere.
float lcPaveG(vec2 p) {
  // (Nothing of the city's stone out here: ~24 smoothsteps on every ground pixel 50 km from it — the code critic.)
  if (abs(p.x) > 1900.0 || p.y < ${(LC.cw0 - 1000).toFixed(1)} || p.y > ${(LC.fore[1] + 300).toFixed(1)}) return 0.0;
  float ax = abs(p.x);
  float al = smoothstep(${(LC.cw0 - 900).toFixed(1)}, ${LC.cw0.toFixed(1)}, p.y) * (1.0 - smoothstep(${LC.cw1.toFixed(1)}, ${(LC.cw1 + 900).toFixed(1)}, p.y));
  float k = al * (1.0 - smoothstep(${(LC.cwW - 4).toFixed(1)}, ${(LC.cwW + 2).toFixed(1)}, ax));
  k = max(k, 0.6 * al * smoothstep(${LC.cwW.toFixed(1)}, ${(LC.cwW + 6).toFixed(1)}, ax) * (1.0 - smoothstep(${(LC.cwW + LC.cwS - 14).toFixed(1)}, ${(LC.cwW + LC.cwS).toFixed(1)}, ax)));
  ${LC.plazas.map(([z0, z1, hx]) => `k = max(k, smoothstep(${(z0 - 60).toFixed(1)}, ${z0.toFixed(1)}, p.y) * (1.0 - smoothstep(${z1.toFixed(1)}, ${(z1 + 60).toFixed(1)}, p.y)) * (1.0 - smoothstep(${(hx - 12).toFixed(1)}, ${hx.toFixed(1)}, ax)));`).join('\n  ')}
  k = max(k, smoothstep(${(LC.fore[0] - 30).toFixed(1)}, ${LC.fore[0].toFixed(1)}, p.y) * (1.0 - smoothstep(${LC.fore[1].toFixed(1)}, ${(LC.fore[1] + 30).toFixed(1)}, p.y)) * smoothstep(${(LC.fore[2] - 10).toFixed(1)}, ${LC.fore[2].toFixed(1)}, p.x) * (1.0 - smoothstep(${LC.fore[3].toFixed(1)}, ${(LC.fore[3] + 12).toFixed(1)}, p.x)));
  k = max(k, smoothstep(${(LC.cw1 - 200).toFixed(1)}, ${LC.cw1.toFixed(1)}, p.y) * (1.0 - smoothstep(${LC.wayEnd.toFixed(1)}, ${(LC.wayEnd + 300).toFixed(1)}, p.y)) * (1.0 - smoothstep(${(LC.wayW - 8).toFixed(1)}, ${LC.wayW.toFixed(1)}, ax)));
  return k;
}
// The swamp's whole stretch, its fading ends too (terrain.ts lcInSwamp): no trees in it.
bool lcInSwampG(vec2 p) {
  float al = smoothstep(${(LC.cw0 - 900).toFixed(1)}, ${LC.cw0.toFixed(1)}, p.y) * (1.0 - smoothstep(${LC.cw1.toFixed(1)}, ${(LC.cw1 + 900).toFixed(1)}, p.y));
  return al > 0.02 && abs(p.x) < ${LC.swamp.toFixed(1)};
}
// LOST CITY's swamp (terrain.ts lcSwampLevel, the same).
float lcSwampLevelG(vec2 p) {
  float al = smoothstep(${(LC.cw0 - 900).toFixed(1)}, ${LC.cw0.toFixed(1)}, p.y) * (1.0 - smoothstep(${LC.cw1.toFixed(1)}, ${(LC.cw1 + 900).toFixed(1)}, p.y));
  return al > 0.5 && abs(p.x) < ${LC.swamp.toFixed(1)} ? ${LC.swampLevel.toFixed(2)} : -1e9;
}
#endif
#if defined(FLOOD) || defined(LOSTC) || defined(LC_FREE)
uniform vec4 uWake[10];
// The crafts' wakes on the water (wake.ts): behind each a V of foam (±15°, out to ~320 m by how hard it runs) and a
// churned trail down its middle. Returns the arms; the trail in \`trail\`.
float wakeFoam(vec2 p, out float trail) {
  float f = 0.0; trail = 0.0;
  for (int i = 0; i < 10; i++) {
    vec4 w = uWake[i];
    float s = length(w.zw);
    if (s < 0.01) continue;
    vec2 fd = w.zw / s, d = p - w.xy;
    float along = -dot(d, fd);
    // (≤110 m, feathered into short chevrons fading by 60% of their length, the trail churned and broken; none within ~40 m
    //  of the camera — two solid white stripes 300 m long read as road paint, your own as headlight beams: round 2.)
    float Lw = 110.0 * s;
    if (along < -6.0 || along > Lw) continue;
    float al = max(along, 0.0), across = abs(d.x * fd.y - d.y * fd.x);
    float fade = (1.0 - smoothstep(0.0, 0.6 * Lw, al)) * s * smoothstep(-6.0, 2.0, along) * smoothstep(30.0, 60.0, length(p - cameraPosition.xz));
    float arm = 4.0 + al * 0.27, wdt = 1.6 + al * 0.03;
    float feather = 0.5 + 0.5 * sin(al * 0.3 - across * 0.6);
    f = max(f, (1.0 - smoothstep(wdt * 0.35, wdt, abs(across - arm))) * fade * feather * 0.6);
    float churn = 0.5 + 0.5 * sin(al * 0.7 + across * 1.3) * sin(al * 0.23 - across * 0.9);
    trail = max(trail, (1.0 - smoothstep(2.0 + al * 0.03, 4.0 + al * 0.07, across)) * fade * churn);
  }
  return f;
}
#endif
#ifdef FLOOD
uniform float uFloodT;
// FLASH FLOOD's water level at z (terrain.ts floodLevel, the same).
// (None off the valley's span — floodSpan: low ground out there is not flooded.)
float floodLevelG(float z) { if (smoothstep(-30000.0, -15000.0, z) * (1.0 - smoothstep(118000.0, 133000.0, z)) < 0.5) return -1e9; return ${FL.base.toFixed(2)} + ${FL.rise.toFixed(2)} * smoothstep(${FL.t0.toFixed(1)}, ${FL.t1.toFixed(1)}, uFloodT) + ${FL.down.toFixed(2)} * clamp(z / ${FL.zDown.toFixed(1)}, 0.0, 1.0); }
// The valley's line at z, as floodValleyX.
float floodValleyXG(float z) { return ${FV.map(([a, L, ph]) => `${a.toFixed(1)} * (sin(6.2831853 * z / ${L.toFixed(1)} + ${ph.toFixed(3)}) - ${Math.sin(ph).toFixed(6)})`).join(' + ')}; }
#endif
`

/** The sky's colours, shared by the sky dome, the fog on everything, and the env map. */
interface Light { zenith: number[]; horizon: number[]; haze: number[]; sunDir: number[]; fogK: number; sunCol: number[]; tint: number[] }
/**
 * Each course has its own hour: the light is chosen as the page loads (a course switch is a reload),
 * before any shader compiles — the sky's colours are constants in the shaders.
 */
const LIGHTS: Record<string, Light> = {
  // The Sprint: high noon.
  noon: { zenith: [0.06, 0.24, 0.72], horizon: [0.42, 0.64, 0.92], haze: [0.98, 0.82, 0.62], sunDir: [0.36, 0.78, -0.52], fogK: 0.000062, sunCol: [2.4, 2.16, 1.87], tint: [1, 1, 1] },
  // Dry River: late afternoon, warmer and lower.
  afternoon: { zenith: [0.07, 0.2, 0.6], horizon: [0.55, 0.62, 0.78], haze: [1.0, 0.72, 0.48], sunDir: [0.55, 0.45, -0.7], fogK: 0.000066, sunCol: [2.45, 1.95, 1.45], tint: [1.02, 0.92, 0.8] },
  // The Circuit: a low sun under a clear blue sky (RED MESA keeps blue skies: sunset is CINDER's).
  golden: { zenith: [0.07, 0.25, 0.7], horizon: [0.58, 0.68, 0.86], haze: [1.0, 0.74, 0.52], sunDir: [0.62, 0.3, -0.74], fogK: 0.00007, sunCol: [2.5, 2.0, 1.5], tint: [1.03, 0.94, 0.84] },
  // The Long Drag: late day, the sun low but the sky still blue.
  // Frostline: polar twilight — the sun just over the horizon, deep blue overhead, rose haze.
  // VERDANT: a clear highland morning — deep blue overhead, a pale horizon, a low warm sun.
  meadow: { zenith: [0.09, 0.28, 0.72], horizon: [0.58, 0.72, 0.88], haze: [0.92, 0.86, 0.72], sunDir: [-0.62, 0.36, 0.68], fogK: 0.000048, sunCol: [2.45, 2.15, 1.75], tint: [1.02, 1.0, 0.94] },
  // GIANTS: VERDANT's morning in the grove — the sun ~24° up and to the side, warm, low enough to slant its shafts down
  // through the roof; a hazy blue-gold sky.
  grove: { zenith: [0.1, 0.25, 0.6], horizon: [0.62, 0.7, 0.78], haze: [0.95, 0.84, 0.62], sunDir: [-0.7, 0.45, 0.55], fogK: 0.00005, sunCol: [2.5, 2.1, 1.6], tint: [1.03, 1.0, 0.93] },
  // DAWN BALLOONS: sunrise up the valley — the sun just over the ridge ahead and a little to the side, gold and low; a
  // clear pale sky, rose and gold at the horizon (the valley floor in the ridge's shadow: uSunK).
  // (A deeper blue overhead and a warmer haze: a lilac midday sky gave the balloons nothing to stand out against.)
  balloondawn: { zenith: [0.09, 0.19, 0.46], horizon: [0.86, 0.66, 0.6], haze: [1.0, 0.62, 0.32], sunDir: [0.36, 0.13, 0.92], fogK: 0.00005, sunCol: [2.4, 1.75, 1.15], tint: [1.04, 0.97, 0.9] },
  // CINDER: volcanic dusk — a smoky red sky, a low bloody sun, ash haze.
  ember: { zenith: [0.02, 0.018, 0.03], horizon: [0.3, 0.12, 0.07], haze: [0.85, 0.32, 0.12], sunDir: [-0.55, 0.05, 0.84], fogK: 0.000075, sunCol: [1.7, 0.75, 0.42], tint: [1.0, 0.62, 0.5] },
  // SULPHUR SPRINGS: CINDER's late afternoon under its ash ceiling — the sun low, to the side and a little behind, warm,
  // breaking under the ash; enough daylight that the basin's colours read (the ember dusk turned sulphur and acid green
  // to rust; with the sun ahead every chimney and terrace faced you in its own shade).
  // (Near-white, not orange: the orange sun turned salt to (186,141,92) — its own ratio — and the whole basin to one
  //  sepia wash; the sky the ground's hue — the art critic.)
  sulphur: { zenith: [0.08, 0.085, 0.11], horizon: [0.44, 0.41, 0.42], haze: [0.74, 0.66, 0.58], sunDir: [0.9, 0.3, -0.3], fogK: 0.00006, sunCol: [2.1, 1.95, 1.75], tint: [1.0, 0.98, 0.95] },
  // MONSOON: under the rain clouds — a dark green-grey overcast, the sun a pale smear, mist in the valleys.
  monsoon: { zenith: [0.08, 0.1, 0.095], horizon: [0.25, 0.3, 0.27], haze: [0.31, 0.37, 0.32], sunDir: [0.3, 0.72, -0.45], fogK: 0.00012, sunCol: [1.3, 1.36, 1.2], tint: [0.86, 1.0, 0.88] },
  // THUNDERHEAD: MONSOON at night under the storm — no moon, no stars, a total overcast. Almost black between the
  // flashes: the haze a deep green-grey, the sun's light gone (well under the horizon), rain thickening the air.
  storm: { zenith: [0.004, 0.006, 0.006], horizon: [0.022, 0.03, 0.028], haze: [0.03, 0.04, 0.037], sunDir: [0.3, -0.3, -0.45], fogK: 0.00016, sunCol: [0.02, 0.024, 0.024], tint: [0.7, 0.82, 0.8] },
  // FLASH FLOOD: MONSOON as the rains break — darker and lower than its own overcast, the air full of water.
  // CLOUD FOREST: MONSOON at sunrise over the cloud — the sun just up, low ahead of the line; a clear deep sky, the
  // horizon and the haze gold. (Under the cloud its direct light is shut out: uSunK.)
  // (The sun ~32° off the line, not dead ahead: 14° off, with the line ±10°, the last gates and the finish sat in its
  //  glare, and back-lit the sea and the peaks flat. A rose-lilac horizon away from it — the art critic.)
  // (Round 2: ~48° off +z — the line's last 4 km head 10–16° its way, and at 30° the sun sat on the last gate and the finish.)
  sunrise: { zenith: [0.045, 0.1, 0.27], horizon: [0.62, 0.5, 0.56], haze: [1.0, 0.7, 0.44], sunDir: [0.73, 0.13, 0.67], fogK: 0.000045, sunCol: [2.3, 1.65, 1.05], tint: [1.02, 0.94, 0.86] },
  rains: { zenith: [0.05, 0.065, 0.065], horizon: [0.19, 0.23, 0.215], haze: [0.24, 0.28, 0.255], sunDir: [0.25, 0.75, -0.5], fogK: 0.00015, sunCol: [0.95, 1.0, 0.92], tint: [0.82, 0.95, 0.88] },
  // AURORA (an ORBIT race over POLAR SHELF): the hour before dawn — the sun ~4° under the horizon, so the
  // aurora shows over the whole course (the space pass fades it where the ground is sunlit), the dawn
  // glow and the star itself over the limb from orbit, the craft lit low from ahead.
  aurora: { zenith: [0.003, 0.008, 0.03], horizon: [0.1, 0.12, 0.24], haze: [0.62, 0.36, 0.44], sunDir: [0.971, -0.07, -0.226], fogK: 0.00006, sunCol: [1.5, 0.95, 0.8], tint: [0.85, 0.8, 1.0] },
  // AVALANCHE: high on the mountain, a clear cold noon — a deep blue sky, the sun high and to the side so the
  // valley walls and the avalanche's billows model in light and shadow.
  alpine: { zenith: [0.012, 0.045, 0.2], horizon: [0.4, 0.55, 0.82], haze: [0.72, 0.8, 0.95], sunDir: [-0.55, 0.45, 0.7], fogK: 0.000022, sunCol: [1.65, 1.5, 1.3], tint: [0.96, 0.98, 1.0] },
  // YAKOU: night always — a dark violet sky, a horizon glowing magenta with the city's light. Its star is under the
  // horizon (the city is on the world's night side: ORBIT's view of it agrees — src/space.ts climbing out).
  yakou: { zenith: [0.006, 0.004, 0.02], horizon: [0.1, 0.035, 0.17], haze: [0.36, 0.08, 0.3], sunDir: [0.28, -0.42, 0.86], fogK: 0.00007, sunCol: [0.02, 0.018, 0.025], tint: [1.0, 0.9, 1.05] },
  // BLACK ICE: POLAR SHELF at night under an aurora storm — the sun far under the horizon, a black sky, clear air; the
  // aurora the light (MOUND_U.uBiAur: on the snow, the ice, the craft), the haze a faint green where it lights the air.
  blackice: { zenith: [0.002, 0.004, 0.012], horizon: [0.022, 0.04, 0.06], haze: [0.03, 0.06, 0.058], sunDir: [0.4, -0.32, -0.85], fogK: 0.000034, sunCol: [0.02, 0.028, 0.032], tint: [0.86, 0.97, 1.0] },
  // THE CROSSING: a hot clear late morning over the mesas — the sun high and ahead to one side, so a canyon's one wall is
  // lit and the other in shade and the fins model; a deep sky, a pale hot horizon.
  // (The sun behind and to the right: racing into it, a white glare at the centre bleached the walls and the prows — the
  //  art critic; SPRINT, DRY RIVER and CIRCUIT all have it behind.)
  crossing: { zenith: [0.04, 0.18, 0.62], horizon: [0.5, 0.64, 0.9], haze: [1.0, 0.8, 0.6], sunDir: [-0.62, 0.62, -0.48], fogK: 0.00006, sunCol: [2.5, 2.2, 1.85], tint: [1.03, 0.98, 0.92] },
  // (Fog a little thicker: the far glacier blocks sink into the lilac air, not painted boxes — the world critic.)
  polar: { zenith: [0.006, 0.014, 0.05], horizon: [0.17, 0.21, 0.38], haze: [0.78, 0.48, 0.52], sunDir: [0.6, 0.04, -0.8], fogK: 0.00008, sunCol: [1.5, 0.95, 0.8], tint: [0.85, 0.8, 1.0] },
  // ICEFALL: its own light — alpenglow, the sun just over the ridges from the other side, the snow rose and the sky
  // above it violet (it shared FROSTLINE's and the two read as one place — the world critic).
  alpenglow: { zenith: [0.012, 0.014, 0.06], horizon: [0.3, 0.2, 0.36], haze: [0.95, 0.55, 0.6], sunDir: [-0.72, 0.05, -0.69], fogK: 0.00007, sunCol: [1.75, 0.9, 0.78], tint: [0.95, 0.84, 0.95] },
  // RE-ENTRY: its own dawn, low — the sun ~7° up, ~73° to the right of the run, so the mesas throw long shadows across
  // the line; an orange haze, a deep sky overhead. (It shared CANYON RUN's dawn, ~19° up: low down a hazy late morning —
  // the art critic. Ahead, ~27° off, its glare sat over the runway and bleached the craft; at ~50° the S-bends swung it
  // into view and it washed out half the frame.)
  reentry: { zenith: [0.05, 0.16, 0.5], horizon: [0.75, 0.6, 0.55], haze: [1.0, 0.62, 0.38], sunDir: [-0.95, 0.12, 0.29], fogK: 0.00006, sunCol: [2.4, 1.55, 0.95], tint: [1.03, 0.93, 0.85] },
  // Canyon Run: dawn — cool blue-pink sky, a low sun from the east, rose light on the rock.
  dawn: { zenith: [0.07, 0.24, 0.68], horizon: [0.6, 0.7, 0.9], haze: [0.96, 0.8, 0.72], sunDir: [-0.7, 0.32, 0.65], fogK: 0.000068, sunCol: [2.4, 2.05, 1.75], tint: [1.0, 0.94, 0.9] },
  dusk: { zenith: [0.05, 0.17, 0.52], horizon: [0.55, 0.62, 0.82], haze: [0.96, 0.66, 0.48], sunDir: [-0.66, 0.24, -0.73], fogK: 0.000072, sunCol: [2.35, 1.8, 1.3], tint: [1.0, 0.9, 0.8] },
}
const COURSE_LIGHT: Record<string, string> = { aurora: 'aurora', avalanche: 'alpine', sprint: 'noon', 'dry-river': 'afternoon', circuit: 'golden', drag: 'dusk', oval: 'noon', canyon: 'dawn', reentry: 'reentry', crossing: 'crossing', frostline: 'polar', icefall: 'alpenglow', blackice: 'blackice', caldera: 'ember', ejecta: 'ember', sulphur: 'sulphur', giants: 'grove', balloons: 'balloondawn', faultline: 'ember', greenway: 'meadow', riverrun: 'meadow', timberline: 'meadow', obsidian: 'ember', whiteout: 'polar', mistriver: 'monsoon', understory: 'monsoon', thunderhead: 'storm', flashflood: 'rains', lostcity: 'monsoon', cloudforest: 'sunrise', icecave: 'polar', magma: 'ember', whitewater: 'meadow', neon: 'yakou', scramble: 'yakou', lantern: 'yakou', mirror: 'yakou', rainline: 'yakou', skyway: 'yakou', bullet: 'yakou', senbon: 'yakou', lasttrain: 'yakou' }
/** The course's light moved to a lower sun (el, degrees): the sky through dusk to the blue hour, the sun's light
 *  warming and dimming; its bearing kept. Not below −6° — darker was unplayable — nor above the course's own. */
function lightAt(base: Light, el: number): Light {
  const [x, y, z] = base.sunDir, l = Math.hypot(x, y, z), baseEl = (Math.asin(y / l) * 180) / Math.PI
  if (el >= baseEl - 3) return base
  const e = Math.max(-6, el), er = (e * Math.PI) / 180, h = Math.hypot(x, z) || 1
  const dusk: Omit<Light, 'sunDir' | 'fogK'> = { zenith: [0.04, 0.1, 0.34], horizon: [0.6, 0.48, 0.5], haze: [0.98, 0.58, 0.4], sunCol: [2.1, 1.3, 0.85], tint: [1.0, 0.86, 0.76] }
  // (The haze dark too: it is the fog's colour, and from a few km up a pale one was a glowing pink sea at night.)
  // (No direct light once it's under: the world's own shaders light any slope facing the sun's bearing by SUN_COL, a
  //  sun 6° under lit VERDANT's hills as by day, and MONSOON's cloud deck white.)
  const night: Omit<Light, 'sunDir' | 'fogK'> = { zenith: [0.004, 0.009, 0.03], horizon: [0.05, 0.065, 0.14], haze: [0.14, 0.11, 0.18], sunCol: [0.04, 0.035, 0.05], tint: [0.7, 0.74, 0.95] }
  const lerp = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t)
  // Base → dusk as the sun comes down to 2°, dusk → the blue hour from 2° to −6°.
  const t1 = Math.min(1, Math.max(0, (baseEl - e) / Math.max(1, baseEl - 2))), t2 = Math.min(1, Math.max(0, (2 - e) / 8))
  const mix = (k: keyof typeof dusk) => lerp(lerp(base[k], dusk[k], t1), night[k], t2)
  // The sun's own light goes as it sets (gone 4° under), faster than the sky darkens.
  const above = Math.min(1, Math.max(0, (e + 4) / 5)), sunAbove = above * above * (3 - 2 * above)
  const sunCol = lerp(night.sunCol, mix('sunCol'), sunAbove)
  return { zenith: mix('zenith'), horizon: mix('horizon'), haze: mix('haze'), sunCol, tint: mix('tint'), fogK: base.fogK, sunDir: [(x / h) * Math.cos(er), Math.sin(er), (z / h) * Math.cos(er)] }
}
/** CINDER's dusk (round 3, a blind A/B — 4 of 4 for it over the old all-orange one): a deep indigo zenith over the red
 *  horizon, so the lit cliffs and the lava stand against a cool sky; the fill in shade cool too (FILL_*) — "one orange tone",
 *  the critics, rounds 2–3. Test only, `?ember=a`: the old light; `?ember=c`: the sky alone, the warm fills kept. */
const EMBER_V = (() => { try { return new URLSearchParams(location.search).get('ember') ?? '' } catch { return '' } })()
const EMBER_OLD = LIGHTS.ember
if (EMBER_V !== 'a') LIGHTS.ember = { ...LIGHTS.ember, zenith: EMBER_V === 'c' ? [0.04, 0.045, 0.11] : [0.028, 0.032, 0.085], horizon: [0.22, 0.1, 0.1], haze: [0.7, 0.3, 0.18], sunCol: [1.8, 0.85, 0.5], tint: [0.95, 0.78, 0.72] }
const EMBER = COURSE_LIGHT[COURSE_ID] === 'ember'
/** The dusk palette on (CINDER's ember light, not the test's old one). */
export const EMBER_COOL = EMBER && LIGHTS.ember !== EMBER_OLD
const EMBER_FILL = EMBER_COOL && EMBER_V !== 'c'
const g3 = (c: number[]) => `vec3(${c.map((x) => x.toFixed(3)).join(', ')})`
/** The ground's constant fill in shade (warm sun-bounce everywhere; CINDER's dusk a violet sky-glow). */
export const FILL_GROUND = g3(EMBER_FILL ? [0.26, 0.24, 0.42] : [0.5, 0.22, 0.1])
/** CINDER's ground lit by its sky (× albedo): the orange sky's, or the dusk's indigo. */
export const SKYLIGHT_LAVA = g3(EMBER_FILL ? [0.2, 0.18, 0.27] : [0.37, 0.192, 0.144])
/** The basalt landforms' own fill in shade (src/shaders.ts lava). */
export const FILL_LAVA = g3(EMBER_FILL ? [0.34, 0.31, 0.46] : [0.55, 0.32, 0.25])
const BASE_LIGHT: Light = LIGHTS[COURSE_LIGHT[COURSE_ID] ?? 'noon'] ?? LIGHTS.noon
export const LIGHT: Light = SUN_EL === null || CITY ? BASE_LIGHT : lightAt(BASE_LIGHT, SUN_EL)
/** 1 by day; arriving by night, the day left at this sun's height (0 at the blue hour, 1 from 10° up). */
export const DAYK: number = (() => {
  if (CITY || STORM || COURSE_ID === 'blackice') return 0
  if (SUN_EL === null) return 1
  const [x, y, z] = LIGHT.sunDir, e = (Math.asin(y / Math.hypot(x, y, z)) * 180) / Math.PI, t = Math.min(1, Math.max(0, (e + 6) / 16))
  return t * t * (3 - 2 * t)
})()
export const SKY = {
  zenith: LIGHT.zenith,
  horizon: LIGHT.horizon,
  haze: LIGHT.haze,
  sunDir: LIGHT.sunDir,
  /** Fog density: 1 - exp(-(d·k)²). */
  fogK: LIGHT.fogK,
}

const v3 = (a: number[]) => `vec3(${a.map((n) => n.toFixed(4)).join(',')})`
const sd = (() => {
  const [x, y, z] = SKY.sunDir
  const l = Math.hypot(x, y, z)
  return [x / l, y / l, z / l]
})()
export const SUN_DIR = sd
/** The star's true direction here, for the world's view of itself from orbit (src/space.ts): arriving by night it
 *  is the real height (the ground's light stops at −6°; from 1,000 km up a sun only 6° under lit most of the
 *  planet below, and the dark side came down into a sunlit world). */
export const ORBIT_SUN: number[] = (() => {
  // (Every arrival, by day too: POLAR SHELF's own twilight drew its orbital view at dusk, aurora and all, the moment
  //  after ORBIT showed it sunlit.)
  if (SUN_EL === null) return sd
  const [x, , z] = sd, h = Math.hypot(x, z) || 1, er = (SUN_EL * Math.PI) / 180
  return [(x / h) * Math.cos(er), Math.sin(er), (z / h) * Math.cos(er)]
})()

/** RE-ENTRY's sun from orbit: ~25° right of the run and ~13° up, over the limb in the opening (its ground sun, ~73° right
 *  for the low dawn's shadows, was off-screen from orbit — the opening lost its sun: the art critic). main.ts swings the
 *  space pass's and the craft's sun from this to SUN_DIR through the burn, 110–45 km, behind its glow. */
export const REENTRY_ORBIT_SUN: number[] = (() => { const v = [-0.42, 0.22, 0.88], l = Math.hypot(v[0], v[1], v[2]); return v.map((x) => x / l) })()

/** GLSL: skyColor(dir) and applyFog(col, worldPos). Needs cameraPosition. */
/** FOG BANKS per world (applyFog's fogBanks): the layer's depth (m), density (per m), the noise's scale (per m) and the mist's
 *  tint over the horizon sky; none in YAKOU's night streets or in ORBIT. */
const FB: { h: number; d: number; s: number; t: number[] } | null =
  // (Blind A/B, 8 views: CINDER won 'warm low haze, the mountains' feet sink into it, the lamps glow through'; MONSOON and POLAR
  //  SHELF tied; VERDANT lost — a milky dome, sheets across the trunks (GIANTS has its own warm haze) — and RED MESA lost — 'a flat
  //  white strip': its dust now thinner and warmer. None in VERDANT or POLAR SHELF.)
  BIOME === 'desert' ? { h: 45, d: 0.0009, s: 0.0012, t: [0.98, 0.82, 0.64] } :
  BIOME === 'lava' ? { h: 70, d: 0.0018, s: 0.001, t: [0.62, 0.46, 0.4] } : null // (MONSOON tied twice — it has its own mist: none)
export const SKY_GLSL = /* glsl */ `${BIOME_DEF}
${LC_FREE ? LC_FREE_FNS : ''}
${CF_FREE ? CF_FREE_FNS : `#ifdef CFOREST
vec3 cfCamL() { return cameraPosition; }
float cfRegW(vec3 w) { return 1.0; }
#endif`}
const vec3 SKY_ZENITH = ${v3(SKY.zenith)};
const vec3 SKY_HORIZON = ${v3(SKY.horizon)};
const vec3 SKY_HAZE = ${v3(SKY.haze)};
const vec3 SUN_DIR = ${v3(sd)};
const vec3 SUN_COL = ${v3(LIGHT.sunCol)};
const vec3 SUN_TINT = ${v3(LIGHT.tint)};
// How much day there is (1 on every course; arriving by night, toward 0 at the blue hour): the ground's fixed fills —
// water's teal, snow's cool ambient, the meadow's glow — scale by it (they lit the night like day).
const float DAYK = ${DAYK.toFixed(3)};
// By night, the moon's light on the ground — faint, cold: without it the land went pitch black (3/255) and only water,
// mirroring the sky's glow, showed.
const vec3 MOONFILL = vec3(0.06, 0.075, 0.12) * (1.0 - DAYK);
#ifdef STORM
uniform float uFlash;
uniform vec3 uFlashDir;
// The lightning's light: blue-white, the whole sky at once, strongest toward the strike.
vec3 flashLight(vec3 d) { return vec3(0.5, 0.58, 0.78) * uFlash * (0.3 + 0.7 * pow(max(dot(d, uFlashDir), 0.0), 2.0)); }
uniform vec4 uFires[6];
#endif
#ifdef STORM
// The burning trees' light on the ground round them: warm, falling off over its radius.
vec3 fireLight(vec3 p) {
  vec3 c = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    vec4 f = uFires[i];
    if (f.z <= 0.0) continue;
    vec2 d = p.xz - f.xy;
    c += vec3(1.0, 0.42, 0.12) * f.z * exp(-dot(d, d) / (f.w * f.w));
  }
  return c;
}
#endif
#ifdef BIOME_ICE
uniform float uAurT;
#ifdef BLACKI
uniform vec4 uBiStorm;
uniform vec3 uBiAur;
/** BLACK ICE's storm: the polar curtains, more of them, lower, brighter and quicker, a magenta hem on the brightest folds
 *  and red high up; at its peak (uBiStorm.y) the corona overhead — rays converging on the magnetic zenith. */
// The corona's share: 1 in the sky; the ice sets it to 0.25 round its reflection (a glow there, not a second starburst).
float gCorK = 1.0;
vec3 aurora(vec3 d) {
  if (d.y < 0.02) return vec3(0.0);
  // (Whole-number azimuth frequencies only: atan wraps at ±π — see the polar aurora below.)
  float az = atan(d.x, d.z), t = uAurT * 0.11;
  vec3 acc = vec3(0.0);
  for (int k = 0; k < 4; k++) {
    float fk = float(k);
    float base = 0.11 + fk * 0.085 + 0.07 * sin(az * (2.0 + fk) + t * (1.0 + fk * 0.6)) + 0.04 * sin(az * 5.0 - t * 1.7 + fk * 2.0) + 0.018 * sin(az * 13.0 + t * 2.6 + fk);
    float above = d.y - base;
    float curtain = smoothstep(-0.02, 0.03, above) * exp(-max(above, 0.0) * (3.0 + fk * 1.4));
    float ph = az * 61.0 + 7.0 * sin(az * 4.0 + t + fk) + 3.0 * sin(az * 11.0 - t * 0.9);
    // (ph × 37/61: 61 × 0.6 = 36.6 is not whole — the same seam as the plain aurora's.)
    float rays = 0.45 + 0.55 * smoothstep(0.0, 1.0, abs(sin(ph * (37.0 / 61.0)) * sin(az * 17.0 - t * 1.4 + fk * 1.3 + 2.0 * sin(az * 6.0))));
    float dens = smoothstep(0.25, 0.9, 0.5 + 0.5 * sin(az * 2.0 + t * 0.9 + fk * 1.7) * sin(az * 1.0 - t * 0.6 + fk));
    // (Crimson high up, dimmer — the red tops, the hem and the corona all landing on hot pink read as a hyperspace tunnel:
    //  the art critic.)
    vec3 col = mix(vec3(0.12, 1.0, 0.42), vec3(0.55, 0.05, 0.14), smoothstep(0.16, 0.5, above));
    // (The hem: in a surge a storm's brightest folds go magenta along their lower edge.)
    col += vec3(1.0, 0.25, 0.75) * smoothstep(0.015, -0.01, above) * smoothstep(0.6, 0.95, dens) * (0.15 + uBiStorm.z);
    // (The storm builds: one or two thin arcs at the grid, the sky filling as it goes — a full wall from the start built
    //  nothing.)
    acc += col * curtain * rays * dens * (1.0 - fk * 0.16) * smoothstep(0.3 + fk * 0.25, 0.5 + fk * 0.25, uBiStorm.x);
  }
  // The corona: rays from all round converging, turning slowly, a dark eye at their centre — ahead along the course, ~32°
  // up, where the race camera sees it (overhead, at ~78°, it was never in frame: the art critic).
  if (uBiStorm.y > 0.001) {
    // (~19° right of the line: on the vanishing point its spokes continued the ice's bars into a hyperspace tunnel — the
    //  art critic, round 2.)
    vec3 mz = normalize(vec3(0.38, 0.62, 1.0));
    float cz = dot(d, mz);
    if (cz > 0.2) {
      vec3 e1 = normalize(cross(mz, vec3(1.0, 0.0, 0.0))), e2 = cross(mz, e1);
      float phi = atan(dot(d, e2), dot(d, e1)), r = acos(clamp(cz, -1.0, 1.0));
      // The curtains' own rays seen converging: ~2/3 of 56 drawn, each its own width, each starting and ending at its own
      // radius, flickering on its own; no hub. (31 even spokes between two fixed radii round a glowing hub read as a spoked
      // wheel — BLACK ICE's art critic, round 5; before that broad bars, a laser starburst.)
      float nR = 56.0, ph = phi / 6.2832 * nR, kr = floor(ph);
      float hr = fract(sin(kr * 12.9898 + 3.1) * 43758.5453), fx = fract(ph) - 0.5;
      float ray = exp(-fx * fx / (0.015 + 0.03 * hr)) * step(0.3, hr);
      float r0 = 0.1 + 0.3 * fract(sin(kr * 12.9898 + 7.0) * 43758.5453), r1 = r0 + 0.2 + 0.35 * fract(sin(kr * 12.9898 + 9.0) * 43758.5453);
      ray *= smoothstep(r0, r0 + 0.08, r) * (1.0 - smoothstep(r1 - 0.12, r1, r)) * (0.55 + 0.45 * sin(t * (0.8 + 2.0 * hr) + hr * 40.0));
      vec3 cor = mix(vec3(0.15, 0.9, 0.45), vec3(0.6, 0.08, 0.25), smoothstep(0.15, 0.6, r)) * ray * uBiStorm.y * 0.4;
      acc += cor * (1.0 - 0.7 * smoothstep(0.3, 0.9, dot(acc, vec3(0.3, 0.6, 0.1)))) * gCorK;
    }
  }
  // (Its luminance capped, not each channel: clamped per channel the bright curtains went pale mint — round 5.)
  vec3 aOut = acc * uBiStorm.x * (1.0 + uBiStorm.z);
  float aL = dot(aOut, vec3(0.3, 0.6, 0.1));
  return aOut * min(1.0, 0.85 / max(aL, 1e-3)) * smoothstep(0.02, 0.1, d.y);
}
#else
/** Aurora curtains: a bright wavy lower edge fading upward, fine vertical rays, green into magenta. */
vec3 aurora(vec3 d) {
  if (d.y < 0.05) return vec3(0.0);
  // (Every azimuth term uses a whole-number frequency: atan wraps at ±π, and any other frequency
  //  cut a hard vertical edge into the sky there.)
  float az = atan(d.x, d.z), t = uAurT * 0.05;
  vec3 acc = vec3(0.0);
  for (int k = 0; k < 3; k++) {
    float fk = float(k);
    // The curtain's foot snakes across the sky, high (well clear of the land), never a ruler line.
    float base = 0.24 + fk * 0.1 + 0.06 * sin(az * (2.0 + fk) + t * (1.0 + fk * 0.6)) + 0.035 * sin(az * 5.0 - t * 1.3 + fk * 2.0) + 0.015 * sin(az * 13.0 + t * 2.1 + fk);
    float above = d.y - base;
    float curtain = smoothstep(-0.025, 0.035, above) * exp(-max(above, 0.0) * (4.5 + fk * 2.0));
    // Rays at uneven spacing: a warped phase, so they bunch and thin like real folds.
    float ph = az * 53.0 + 7.0 * sin(az * 4.0 + t + fk) + 3.0 * sin(az * 11.0 - t * 0.7);
    // (Soft folds, not bars: the hard sine rays read as vertical stripes from the air.)
    // (ph × 32/53, not × 0.6: 53 × 0.6 = 31.8 rays round the sky is not a whole number, and atan's wrap cut a one-pixel
    //  vertical seam through the curtains there — 'the edge of a pasted card', round 13's critics.)
    float rays = 0.55 + 0.45 * smoothstep(0.0, 1.0, abs(sin(ph * (32.0 / 53.0)) * sin(az * 17.0 - t + fk * 1.3 + 2.0 * sin(az * 6.0))));
    // Curtains in a few bright folds with dark sky between, ends feathered.
    float dens = smoothstep(0.4, 0.95, 0.5 + 0.5 * sin(az * 2.0 + t * 0.7 + fk * 1.7) * sin(az * 1.0 - t * 0.45 + fk));
    vec3 col = mix(vec3(0.1, 1.0, 0.45), vec3(0.75, 0.22, 0.95), smoothstep(0.08, 0.35, above));
    acc += col * curtain * rays * dens * (1.0 - fk * 0.3);
  }
  // Dimmer, and stronger in some stretches than others (it comes and goes along the course).
  float swell = 0.55 + 0.45 * sin(cameraPosition.x * 0.00011 + 1.3) * sin(cameraPosition.z * 0.00009 + 0.4);
  return acc * 0.9 * swell * smoothstep(0.05, 0.16, d.y);
}
#endif
#endif
#ifdef BIOME_CITY
// YAKOU: the haze takes the district's colour (src/world.ts sets it from where the camera is; 0 = downtown's own, and
// any material without the uniform keeps downtown's).
uniform vec3 uCityTint;
uniform float uCityBay;
#endif
#ifdef EJECTA
uniform float uEjDark;
#endif
vec3 skyColor(vec3 d) {
  float up = clamp(d.y, -0.2, 1.0);
  float sunAmt = max(dot(d, SUN_DIR), 0.0);
  vec3 c = mix(SKY_HORIZON, SKY_ZENITH, pow(clamp(up, 0.0, 1.0), 0.55));
  // A warm haze band low in the sky, strongest toward the sun.
  float band = exp(-max(up, 0.0) * 9.0);
  #ifdef REENTRY
  // (RE-ENTRY: a narrower lobe — its sun ~7° up; as the S-bends swung the nose toward it the haze toward it, through the
  //  fog, washed the right ~40% of the frame pale beige, sky and ground — the art critic.)
  c = mix(c, SKY_HAZE, band * (0.35 + 0.4 * pow(sunAmt, 10.0)));
  #else
  c = mix(c, SKY_HAZE, band * (0.35 + 0.55 * pow(sunAmt, 3.0)));
  #endif
  // Below the horizon: the far desert's dust.
  c = mix(c, SKY_HAZE * 0.92, 1.0 - smoothstep(-0.12, 0.0, up));
  #ifdef BIOME_CITY
  c *= max(vec3(0.05), 1.0 + uCityTint);
  #endif
  #ifdef STORM
  // (The flash fills the air — and through applyFog the mist and the rain haze with it.)
  c += flashLight(d) * 0.6;
  #endif
  #ifdef EJECTA
  // EJECTA: the sky going to a red-brown ash dusk as the eruption builds — the light, so the lava and the fire, their own,
  // stand out the more (the ambient, the haze and the sky all take it).
  c = mix(c, vec3(0.15, 0.06, 0.035) * (0.75 + 0.5 * clamp(up, 0.0, 1.0)), uEjDark);
  #endif
  #if defined(CF_FREE) && defined(FREE_OFF) && !defined(CFOREST)
  // (FREE_OFF, no CLOUD FOREST region: cfRegW is 0. THUNDERHEAD keeps the old weight — exactly 1 there, the grey
  //  underside alone; the other MONSOON courses keep their own sky — weight exactly 0, nothing to do. The merge of the
  //  sky fix with FREE_OFF: without the STORM guard every race painted the underside back over the fixed sky.)
  #ifdef STORM
  c = mix(vec3(0.27, 0.31, 0.29), vec3(0.31, 0.34, 0.34), clamp(up * 4.0, 0.0, 1.0));
  #endif
  #elif defined(CFOREST) || defined(CF_FREE)
  // CLOUD FOREST: under the cloud the whole sky is its grey underside — the haze, the valley mist and the ground's
  // skylight take it. (The clear dawn, gold toward the sun, was lighting the river floor's mist — the critics.)
  // (Only in its region: the weight was 1 − smoothstep·cfRegW, 1 wherever cfRegW is 0 — every MONSOON race lit, fogged and
  //  reflected with the underside instead of its own darker, greener sky. Blind critics, 2026-12-14: the darker sky won
  //  MIST RIVER, FLASH FLOOD, UNDERSTORY and LOST CITY 22–7 (3 ties). THUNDERHEAD keeps the old weight: with its own night
  //  sky the storm went pitch-dark between flashes and the flash turned steel-blue — it lost there 4–12.)
  #ifdef STORM
  float cfUnder = 1.0 - smoothstep(${(CF.base - 100).toFixed(1)}, ${(CF.ceil - 40).toFixed(1)}, cameraPosition.y) * cfRegW(cameraPosition);
  #else
  float cfUnder = (1.0 - smoothstep(${(CF.base - 100).toFixed(1)}, ${(CF.ceil - 40).toFixed(1)}, cameraPosition.y)) * cfRegW(cameraPosition);
  #endif
  c = mix(c, mix(vec3(0.27, 0.31, 0.29), vec3(0.31, 0.34, 0.34), clamp(up * 4.0, 0.0, 1.0)), cfUnder);
  #endif
  return c * 1.3;
}
uniform vec4 uWorldFade;
uniform vec4 uEvShade; uniform float uEvBase; uniform vec4 uEvLine; uniform vec4 uEvFog; uniform vec4 uEvTint; uniform vec4 uEvGlow; uniform vec4 uEvGlowC;
uniform vec4 uEvAurL[5]; uniform float uEvAurT; uniform vec4 uScorchP[8]; uniform float uScorchY[8]; uniform int uScorchN;
/** Interleaved-gradient dither (a per-pixel threshold for dissolving geometry). */
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float wfHash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float wfNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wfHash(i), wfHash(i + vec2(1.0, 0.0)), f.x), mix(wfHash(i + vec2(0.0, 1.0)), wfHash(i + 1.0), f.x), f.y); }
/** Fragment-only: is this point of the flat world dissolved into the planet? (pass gl_FragCoord.xy) */
bool worldCutBand(vec3 w, vec2 fc, float a, float b) {
  if (uWorldFade.x <= 0.0 && uWorldFade.y <= 0.0) return false;
  float r = length(w.xz - cameraPosition.xz);
  float cut = max(uWorldFade.y, uWorldFade.x > 0.0 ? smoothstep(uWorldFade.x * a, uWorldFade.x * b, r) : 0.0);
  // Patches kilometres across (with a fine dither only at their edges), not a stipple ring.
  float th = mix(wfNoise(w.xz * 0.0007) * 0.6 + wfNoise(w.xz * 0.0031) * 0.4, ign(fc), 0.18);
  return th < cut;
}
/** Things standing on the flat world (rocks, trees, pebbles): gone over the band where the ground
 *  turns into the planet (they have no planet colour to turn into). */
bool worldCut(vec3 w, vec2 fc) { return worldCutBand(w, fc, 0.3, 0.75); }
/** The ground itself: it has already become the planet's colour by its rim; cut only there. */
bool worldCutGround(vec3 w, vec2 fc) { return worldCutBand(w, fc, 0.88, 1.0); }
uniform float uMapView;
uniform vec4 uFogBank;
uniform float uShoreJ;
${GIANTS ? `// GIANTS: its line (terrain.ts giLineX; its own copy here, as suTS).
float giLineXS(float z) { return ${GI_LINE.map(([a, L, ph]) => `${a.toFixed(1)} * (sin(6.2831853 * z / ${L.toFixed(1)} + ${ph.toFixed(3)}) - ${Math.sin(ph).toFixed(6)})`).join(' + ')}; }` : ''}
${SU_FREE ? SU_FREE_FNS : ''}
${SULPH || SU_FREE ? `// SULPHUR SPRINGS: the basin's radius (terrain.ts suT; its own copy here: this chunk is drawn without the terrain's).
float suTS(vec2 p) { float lx = ${SU_LINE.map(([a, L, ph]) => `${a.toFixed(1)} * (sin(6.2831853 * p.y / ${L.toFixed(1)} + ${ph.toFixed(3)}) - ${Math.sin(ph).toFixed(6)})`).join(' + ')}; float d = (p.x - lx) / ${SU.rx.toFixed(1)}, e = (p.y - ${SU.cz.toFixed(1)}) / ${SU.rz.toFixed(1)}; return sqrt(d * d + e * e); }` : ''}
${BALLOONS ? `// DAWN BALLOONS: the valley and the ridge's shadow (terrain.ts bvLineX, bvRise, bvFloorW, bvInV, bvShadeH, bvLitK; its own
// copy here: this chunk is drawn without the terrain's).
float bvLineXS(float z) { return ${BV_LINE.map(([a, L, ph]) => `${a.toFixed(1)} * (sin(6.2831853 * z / ${L.toFixed(1)} + ${ph.toFixed(3)}) - ${Math.sin(ph).toFixed(6)})`).join(' + ')}; }
float bvRiseS(float z) { return ${BV.climb[2].toFixed(1)} * smoothstep(${BV.climb[0].toFixed(1)}, ${(BV.climb[0] + BV.climb[1]).toFixed(1)}, z) - ${BV.crest[2].toFixed(1)} * smoothstep(${BV.crest[0].toFixed(1)}, ${(BV.crest[0] + BV.crest[1]).toFixed(1)}, z); }
float bvInVS(vec2 p) {
  float fw = ${BV.floor.toFixed(1)} - ${(BV.floor - BV.floorHead).toFixed(1)} * smoothstep(46000.0, 56000.0, p.y);
  return smoothstep(-12000.0, -4000.0, p.y) * (1.0 - smoothstep(80000.0, 90000.0, p.y)) * (1.0 - smoothstep(fw + ${(BV.wallW + BV.out[0]).toFixed(1)}, fw + ${(BV.wallW + BV.out[1]).toFixed(1)}, abs(p.x - bvLineXS(p.y))));
}
float bvShadeS(float z) { return bvRiseS(z) + 560.0 - 600.0 * smoothstep(4000.0, 54000.0, z); }
float bvLitK(vec3 w) { float sh = bvShadeS(w.z); return 1.0 - bvInVS(w.xz) * (1.0 - smoothstep(sh - 40.0, sh + 40.0, w.y)); }` : ''}
#if defined(CFOREST) || defined(GIANTS) || defined(BALLOONS)
uniform float uSunK;
// (The sun's share of the light: under the cloud a fifth, under the grove's roof a third — not on the map. Every sun
// term takes it, glints and bounce too.)
#ifdef BALLOONS
// (DAWN BALLOONS: by where the point is — the ridge's shadow over the valley, the wall tops lit from the start and the
//  light coming down them: one camera-wide share read as an exposure change — the art critic. Its users have vW.)
#define SUNK mix(bvLitK(vW), 1.0, uMapView)
#else
#define SUNK mix(uSunK, 1.0, uMapView)
#endif
#endif
#if defined(CFOREST) || defined(CF_FREE)
// CLOUD FOREST's cloud: a slab ${CF.base}–${CF.ceil} m. Its density (1/m) by where the camera is along the course: in the moss
// forest (km 47–58) it thins and thickens in waves — sky, then white again.
// THE BREAK: over the bench before the lip the cloud swells — its top ~70 m higher, three times as thick — so you are in
// solid white until the lip and out of it into the sun as you leave it. (By the camera's place along the course: the
// swell goes with you, and behind you the top is level again. From 30 m under a level top the sky showed through.)
float cfLipK() { float z = cfCamL().z; return smoothstep(54000.0, 55600.0, z) * (1.0 - smoothstep(57050.0, 57650.0, z)); }
// Past the lip the top drops ~60 m (over the col to the summit's foot): the field, airborne off the lip, flies out over the
// sea 60–80 m up, not skimming a cream floor 7–18 m under it (round 2).
float cfDropK(float z) { return smoothstep(57700.0, 58300.0, z) * (1.0 - smoothstep(61500.0, 62500.0, z)); }
float cfCeil() { return ${CF.ceil.toFixed(1)} + 70.0 * cfLipK() - 60.0 * cfDropK(cfCamL().z); }
// (The moss forest's waves stand along the course — the density by the sample's z, averaged along the ray from the
//  camera: walls of white you fly into and out of, ~1 s apart. By the camera's z alone the whole screen faded in and out,
//  every ~3 s — the art critic.)
float cfKAt(float z1) {
  float z = cfCamL().z, dz = z1 - z;
  float wv = abs(dz) > 1.0 ? 600.0 * (cos(z / 600.0) - cos(z1 / 600.0)) / dz : sin(z / 600.0);
  return mix(1.0, 0.35 + 0.65 * (0.5 + 0.5 * wv), smoothstep(46000.0, 48000.0, z) * (1.0 - smoothstep(55000.0, 56500.0, z))) * (1.0 + 2.5 * cfLipK()) / 340.0;
}
float cfK() { return cfKAt(cfCamL().z); }
/** A world point's z in CLOUD FOREST's frame (its own page: the point's). */
float cfLZ(vec3 w) {
#ifdef CF_FREE
  return cfLocalG(w.xz).y;
#else
  return w.z;
#endif
}
// The cloud's colour as seen from a camera at height y looking along d: its grey base from under it, white inside, its
// sunlit top from above (gold toward the low sun).
vec3 cfCloudCol(float y, vec3 d) {
  vec3 baseC = vec3(0.42, 0.44, 0.45), inC = vec3(0.74, 0.75, 0.76);
  vec3 topC = vec3(1.02, 0.93, 0.84) + vec3(0.55, 0.32, 0.12) * pow(max(dot(normalize(vec3(d.x, 1e-4, d.z)), normalize(vec3(SUN_DIR.x, 0.0, SUN_DIR.z))), 0.0), 3.0);
  vec3 c = mix(baseC, inC, smoothstep(${(CF.base - 60).toFixed(1)}, ${(CF.base + 80).toFixed(1)}, y));
  return mix(c, topC, smoothstep(${(CF.ceil - 60).toFixed(1)}, ${(CF.ceil + 40).toFixed(1)}, y));
}
// The slab's soft in-cloud weight at height y (60 m edges), and its integral from below.
float cfIn(float y, float base, float top) { return smoothstep(base - 30.0, base + 30.0, y) - smoothstep(top - 30.0, top + 30.0, y); }
float cfSsI(float y, float e) { float t = (y - e + 30.0) / 60.0; return 60.0 * (t <= 0.0 ? 0.0 : t < 1.0 ? t * t * t - 0.5 * t * t * t * t : t - 0.5); }
float cfInt(float y, float base, float top) { return cfSsI(y, base) - cfSsI(y, top); }
// How much of the slab a segment from the camera to w crosses (m).
float cfDepth(vec3 w) {
  float y0 = cameraPosition.y, y1 = w.y, lo = min(y0, y1), hi = max(y0, y1), len = length(w - cameraPosition);
  // (The level ray's limit taken smoothly: a hard switch at 1 m drew contour bands and flickered the deck crossing
  //  the top — the code critic.)
  // (Its base and top ragged by the far point's place, ±~25 m in ~250 m cells: flat planes, where the climbing ground
  //  crossed them the fog changed along a ruler-straight contour — a hard step across the ground all through the cloud,
  //  stacked bands over the ridge out of its top: the art critic, round 3.)
  float rg = wfNoise(w.xz * 0.004) + 0.5 * wfNoise(w.xz * 0.011 + 7.3) - 0.75;
  float top = cfCeil() + 34.0 * rg, base = ${CF.base.toFixed(1)} + 46.0 * rg;
  // (Soft edges, ~60 m: a hard min/max made the fog jump over a few metres of height at the slab's top and base, and the
  //  ground's LOD rings, a few metres apart in height there, drew it as stacked bands with straight edges.)
  // The share of the segment in the cloud: the soft in-cloud weight (the camera's own, camIn) averaged over its heights —
  // exactly, by its integral — so a level ray's share is the eye's own weight and the two meet smoothly. (A soft min/max
  // for the share and a separate rule for rays under 2 m of rise disagreed in the edges: with the eye in the base's soft
  // edge, rays rising a few metres took no cloud and the level row all of camIn — a bright ruled line across the whole
  // frame, through the trees, round 15's art critic.)
  float span = hi - lo;
  float frac = span > 0.5 ? (cfInt(hi, base, top) - cfInt(lo, base, top)) / span : cfIn(0.5 * (lo + hi), base, top);
  return len * frac;
}
#endif
#if !defined(CFOREST) && !defined(GIANTS) && !defined(BALLOONS)
#define SUNK 1.0
#endif
${FB ? `#define FOG_BANKS
// FOG BANKS (the user, 2026-12-28: 'volumetric lighting, fog and clouds'): patches of low mist lying on the land and drifting —
// the run of the view ray inside a layer ${FB.h} m deep over the ground under you, its density from slow noise read at the
// run's middle and its far end, so banks stand in depth, thicken as you fly into them and leave clear gaps; lit by the sky
// at the horizon and glowing toward the sun. (Its own hash, no texture: every material that fogs has it; off on LOW.)
float fbHash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float fbNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(fbHash(i), fbHash(i + vec2(1.0, 0.0)), f.x), mix(fbHash(i + vec2(0.0, 1.0)), fbHash(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbBank(vec2 p) { return fbNoise(p) * 0.65 + fbNoise(p * 2.7 + 5.3) * 0.35; }
vec3 fogBanks(vec3 res, vec3 wpos, vec3 d, float dist) {
  // (Its floor the ground under the camera — or the point's own ground where that lies lower: from over a plateau the
  //  canyon below, hundreds of metres under the layer's floor, sat 'inside' it at full density and went to flat pale
  //  sheets cut along the plateau's contour — 'a weird fog ghost world', the user, over RED MESA's canyon at Mach 11.)
  float base = min(uFogBank.z, wpos.y) - 8.0, top = base + ${FB.h.toFixed(1)};
  float y0 = cameraPosition.y, y1 = wpos.y, tA = 0.0, tB = 1.0, dy = y1 - y0;
  if (y0 > top && y1 > top) return res;
  if (abs(dy) > 1e-3) { float tH = (top - y0) / dy; if (y0 > top) tA = clamp(tH, 0.0, 1.0); else if (y1 > top) tB = clamp(tH, 0.0, 1.0); }
  if (tB <= tA) return res;
  // (From 40 m out: the craft and the ground beside it stay crisp unless you are deep in a bank — the first pass washed the
  //  whole near plain pale.)
  float run = (tB - tA) * dist;
  vec2 dr = vec2(uFogBank.y * 4.0, uFogBank.y * 1.5);
  vec3 pm = cameraPosition + d * (0.5 * (tA + tB)), pe = cameraPosition + d * tB;
  float bank = smoothstep(0.52, 0.68, 0.5 * (fbBank((pm.xz + dr) * ${FB.s.toFixed(5)}) + fbBank((pe.xz + dr) * ${FB.s.toFixed(5)} + 3.7)));
  float ym = max(0.0, 0.5 * (mix(y0, y1, tA) + mix(y0, y1, tB)) - base);
  // (Gone by the layer's top, smoothly: cut there at a tenth of its density it drew 'a hard-edged white band at trunk height'.)
  float yq = clamp(ym / ${FB.h.toFixed(1)}, 0.0, 1.0);
  float dens = ${(FB.d * 3.5).toFixed(5)} * bank * exp(-2.5 * yq) * (1.0 - yq) * (1.0 - yq);
  // (Fading in with distance — the craft and the ground beside it crisp — not cut at 40 m: a hard sphere round the camera read as
  //  'a dome of milky white with a hard round edge'.)
  float fb = (1.0 - exp(-run * dens)) * smoothstep(25.0, 220.0, dist) * (1.0 - uMapView) * uFogBank.x;
  vec3 dn = d / max(dist, 1e-3);
  vec3 fc = skyColor(normalize(vec3(dn.x, 0.06, dn.z))) * vec3(${FB.t.map((v) => v.toFixed(3)).join(', ')});
  fc += SUN_COL * 0.16 * pow(max(dot(dn, SUN_DIR), 0.0), 4.0);
  return mix(res, fc, fb * 0.9);
}
` : ''}vec3 applyFog(vec3 col, vec3 wpos) {
  // An event's light thrown on the land (the aurora's green on the snow): by the colour's own brightness, as lit before
  // its shade (under the aurora's night the shade darkened the green away with the snow).
  vec3 evT = vec3(0.0);
  if (uEvTint.w > 0.0) {
    // Brightest under the curtains, with their folds (the curtain mesh's own): even everywhere, the green on the snow
    // wasn't the curtains' light — a first viewer.
    float g = 0.0;
    for (int i = 0; i < 5; i++) {
      vec4 L = uEvAurL[i]; if (L.x > 1e8) continue;
      vec2 d = wpos.xz - L.xy; float al = dot(d, L.zw);
      float fold = sin(al * 0.00012 + uEvAurT * 0.15) * 4000.0 + sin(al * 0.00041 - uEvAurT * 0.3) * 1200.0;
      float pp = abs(dot(d, vec2(-L.w, L.z)) - fold);
      g += exp(-pp / 2800.0) * (1.0 - smoothstep(13000.0, 17000.0, abs(al)));
    }
    // (Banded harder: "a uniform teal wash, no brighter band under the folds" — the art critic.)
    float gb = min(g, 1.0);
    evT = uEvTint.rgb * uEvTint.w * dot(col, vec3(0.3, 0.5, 0.2)) * (0.08 + 2.3 * gb * gb);
  }
  // Scorch marks where impacts landed: burnt dark, glowing at first; only on the ground round them (not the smoke over).
  for (int i = 0; i < 8; i++) {
    if (i >= uScorchN) break;
    // (Faded with height above where it landed, not cut: a hard cut drew a pale box on a canyon wall — a first viewer.)
    // (The cheap reject first — a squared distance against its widest reach — before anything else per mark.)
    vec4 S = uScorchP[i]; vec2 dv2 = wpos.xz - S.xy; float d2 = dot(dv2, dv2), rr0 = S.z * 2.4;
    if (S.w <= 0.0 || d2 > rr0 * rr0) continue;
    float hk = 1.0 - smoothstep(uScorchY[i] + 25.0, uScorchY[i] + 50.0 + 0.25 * S.z, wpos.y);
    if (hk <= 0.0) continue;
    float dd = sqrt(d2);
    float big = smoothstep(60.0, 140.0, S.z);
    if (dd > S.z * mix(1.2, 2.4, big)) continue;
    // White-hot at first, charring as it cools (a black stain at the very moment it landed — the art critic); a graded
    // core with soot fading into the sand and fine noisy edges (a crisp black cog stamp, a cut-out decal — both critics);
    // on the big ones a faint paler rim and uneven rays of varied length; a strike's only the burn.
    float ang = atan(dv2.y, dv2.x), rn = 0.86 + 0.14 * sin(ang * 5.0 + S.x * 0.013) * sin(ang * 3.0 - S.y * 0.011);
    float en = sin(wpos.x * 0.071 + wpos.z * 0.053) * sin(wpos.x * 0.043 - wpos.z * 0.067) * 0.6 + sin(wpos.x * 0.21 - wpos.z * 0.17) * sin(wpos.x * 0.13 + wpos.z * 0.19) * 0.4;
    float q = dd / (S.z * rn) + 0.09 * en, hot = clamp((S.w - 1.0) / 0.6, 0.0, 1.0), w1 = min(S.w, 1.0) * hk * (1.0 - 0.85 * hot);
    float core = (1.0 - smoothstep(0.42, 0.72, q)) * 0.7 + (1.0 - smoothstep(0.72, 1.55, q)) * 0.3;
    float rim = smoothstep(0.95, 1.05, q) * (1.0 - smoothstep(1.05, 1.3, q)) * big;
    float rr2 = sin(ang * 19.0 + S.x * 0.007) * sin(ang * 7.0 - S.y * 0.005) * 0.5 + 0.5, rl = sin(ang * 13.0 + S.y * 0.003) * 0.5 + 0.5, mot = sin(ang * 31.0 + dd * 0.06) * 0.5 + 0.5;
    float rays = smoothstep(0.5, 0.95, rr2) * smoothstep(0.95, 1.2, q) * (1.0 - smoothstep(1.2, 1.3 + 1.1 * rl, q)) * (0.6 + 0.4 * mot) * big;
    // (And a small darker crisp centre — from 900 m the graded mark alone read as a soft smudge.)
    float pit = 1.0 - smoothstep(0.24, 0.34, q);
    col *= (1.0 - 0.88 * w1 * core) * (1.0 - 0.65 * w1 * pit) * (1.0 + 0.18 * w1 * rim) * (1.0 - 0.42 * w1 * rays);
    col += vec3(1.0, 0.42, 0.1) * hot * hk * 2.2 * (1.0 - smoothstep(0.0, 0.8, q));
  }
  // A living-world event's shadow on what's under it (a storm's footprint; behind a sandstorm's front).
  if (uEvShade.w > 0.0 && wpos.y < uEvBase) col *= 1.0 - uEvShade.w * (1.0 - smoothstep(uEvShade.z * 0.55, uEvShade.z, length(wpos.xz - uEvShade.xy)));
  col += evT;
  // A flash's light on the land round it (an impact's, a strike's): uEvGlow xyz where, w how bright; uEvGlowC its colour
  // and reach. (The flash lit the sky and nothing on the ground — the art critic; "lights nothing".)
  // (Bright pixels take less of it: everything patched runs through here — the craft too — and on its already bright
  //  centre nozzle a strike's or the vent's light blew out into "a white spot fixed to the craft", the art critic.)
  // (And capped: a tree crown or a peak by a strike still lit into "a soft white orb on the ridge line", and a craft's
  //  exhaust plume into a white glow — the art critic. A flash lifts what it lights, it doesn't blow it out.)
  if (uEvGlow.w > 0.0) { float gl = dot(col, vec3(0.3, 0.5, 0.2)); col += uEvGlowC.rgb * min(uEvGlow.w * gl * (1.0 - smoothstep(0.35, 1.1, gl)) * exp(-distance(wpos, uEvGlow.xyz) / uEvGlowC.w), 0.3); }
  if (uEvLine.w > 0.0 && wpos.y < uEvBase) { float bh = uEvLine.z - dot(wpos.xz, uEvLine.xy); col *= 1.0 - uEvLine.w * smoothstep(0.0, 2500.0, bh) * (1.0 - smoothstep(6000.0, 11000.0, bh)); }
  vec3 d = wpos - cameraPosition;
  float dist = length(d);
  float k = dist * ${SKY.fogK.toFixed(7)};
  // Up high there is less air between you and the ground: the haze thins with the mean height.
  if (uWorldFade.z > 0.0) k *= mix(1.0, exp(-max(0.5 * (cameraPosition.y + wpos.y), 0.0) / 2200.0), uWorldFade.z);
  float f = 1.0 - exp(-k * k);
  // Thinner up high: mesa tops stand clear of the ground haze.
  #ifndef BIOME_CITY
  f *= mix(1.0, 0.55, smoothstep(0.0, 500.0, wpos.y));
  #else
  // (YAKOU: its haze is the city's light lying low — looking down from over the towers the air between is thin.)
  k *= exp(-max(0.5 * (cameraPosition.y + wpos.y), 0.0) / 2600.0);
  f = 1.0 - exp(-k * k);
  #endif
  #ifdef BIOME_JUNGLE
  // Valley mist: a layer lying on the forest — dense low down, gone by ~200 m, so the tall crowns
  // and the karst towers stand up out of it.
  // (Not on the minimap: seen from 4 km up it was three quarters mist — MONSOON's map a pale grey sheet.)
  float mist = (1.0 - exp(-dist * 0.00042)) * (1.0 - smoothstep(10.0, 200.0, wpos.y)) * (1.0 - uMapView);
  f = max(f, mist * 0.92);
  #endif
  #if defined(CFOREST) || (defined(CF_FREE) && !defined(FREE_OFF))
  // (Over the cloud the air is clear and dry: the sea and the peaks above the top mostly out of the haze within ~15 km —
  //  round 2.)
  f *= mix(1.0, 0.3 + 0.7 * smoothstep(15000.0, 40000.0, dist), smoothstep(${(CF.ceil - 20).toFixed(1)}, ${(CF.ceil + 40).toFixed(1)}, cameraPosition.y) * smoothstep(${(CF.ceil - 80).toFixed(1)}, ${(CF.ceil - 20).toFixed(1)}, wpos.y) * cfRegW(cameraPosition));
  #endif
  vec3 res = mix(col, skyColor(d / max(dist, 1e-3)), clamp(f, 0.0, 1.0));
  #ifdef FOG_BANKS
  if (uFogBank.x > 0.0) res = fogBanks(res, wpos, d, dist);
  #endif
  #ifdef BALLOONS
  // DAWN BALLOONS: mist lying on the valley floor — dense on the meadows, gone ~150 m up, thinning as the morning goes
  // (by place along the valley); cool in the ridge's shadow, gold where the sun reaches it.
  // (In banks, its top rising and falling 60–170 m — a ruler-straight stripe at the horizon, the art critic; in the valley
  //  only — by z alone it misted every low place round the planet, the code critic; never thick on the line close by.)
  {
    float fl = bvRiseS(wpos.z);
    float bank = 0.5 + 0.5 * sin(wpos.x * 0.0011 + 1.3 + 0.8 * sin(wpos.z * 0.0007)) * sin(wpos.z * 0.0009 + 0.4 + 0.6 * sin(wpos.x * 0.0005));
    float top = 60.0 + 110.0 * (0.5 + 0.5 * sin(wpos.x * 0.0004 - wpos.z * 0.0006 + 2.0));
    float mist = (1.0 - exp(-dist * 0.0009)) * (1.0 - smoothstep(top * 0.15, top, wpos.y - fl)) * mix(0.3, 1.0, smoothstep(0.15, 0.85, bank)) * (1.0 - 0.7 * smoothstep(26000.0, 52000.0, wpos.z)) * bvInVS(wpos.xz) * (1.0 - uMapView);
    mist = min(mist, mix(0.6, 1.0, smoothstep(300.0, 700.0, dist)));
    res = mix(res, mix(vec3(0.62, 0.66, 0.74), vec3(1.15, 0.92, 0.7), bvLitK(wpos + vec3(0.0, 60.0, 0.0))), mist * 0.8);
  }
  #endif
  #ifdef GIANTS
  // GIANTS: inside the grove the air is hazed warm gold — the far trunks stand back in it rank on rank and the nave ends
  // in a door of light. Only from inside it (keyed to where the point is, from the meadow the grove faded into a low
  // band, and inside it was a muddy olive — the art critic).
  {
    float cz = cameraPosition.z, cx = cameraPosition.x - giLineXS(cz);
    float cin = smoothstep(${(GI.span[0] - 800).toFixed(1)}, ${(GI.span[0] + 800).toFixed(1)}, cz) * (1.0 - smoothstep(${(GI.span[1] - 800).toFixed(1)}, ${(GI.span[1] + 800).toFixed(1)}, cz)) * (1.0 - smoothstep(2000.0, 2800.0, abs(cx))) * (1.0 - smoothstep(300.0, 520.0, cameraPosition.y));
    float g = cin * (1.0 - smoothstep(380.0, 620.0, wpos.y));
    float hz = (1.0 - exp(-dist * 0.00038)) * g * (1.0 - uMapView);
    // (Thicker at eye level — the colonnade recedes into gold by ~2 km rather than opening onto the meadow's sky and hills
    //  between the trunks: the art critic, round 2.)
    hz = max(hz, (1.0 - exp(-dist * 0.0007)) * cin * (1.0 - smoothstep(cameraPosition.y + 80.0, cameraPosition.y + 260.0, wpos.y)) * (1.0 - uMapView));
    res = mix(res, vec3(0.98, 0.86, 0.6) * (0.6 + 0.35 * uSunK), hz * 0.62);
  }
  #endif
  #if defined(SULPH) || defined(SU_FREE)
  // SULPHUR SPRINGS: steam lying on the basin's floor — thick within a few tens of metres of the lakes' level, gone by
  // ~150 m over it, in banks and gaps (never a wall: the line and the field read through it). Not on the map.
  {
    #ifdef SULPH
    float inB = 1.0 - smoothstep(0.56, 0.7, suTS(wpos.xz));
    #else
    // (In CINDER's open world, in its own frame: off it suLocalG is far away, its radius huge.)
    float inB = 1.0 - smoothstep(0.56, 0.7, suTS(suLocalG(wpos.xz)));
    #endif
    if (inB > 0.0) {
      // (By the point's own height over the lakes: by the camera's too, from the rim the floor was clear of it.)
      float hg = wpos.y - ${SU.lake.toFixed(1)};
      // (Banks ~1 km across, not 3–5: at that size the steam was never near you — the art critic.)
      float bank = smoothstep(0.15, 0.85, 0.5 + 0.5 * sin(wpos.x * 0.006 + 1.3 * sin(wpos.z * 0.0035)) * sin(wpos.z * 0.0045 + 0.8 * sin(wpos.x * 0.0028) + 1.7));
      float st = (1.0 - exp(-dist * 0.00045)) * (1.0 - smoothstep(15.0, 150.0, hg)) * inB * mix(0.25, 1.0, bank) * (1.0 - uMapView);
      res = mix(res, vec3(0.86, 0.83, 0.77) * (0.55 + 0.25 * SUN_COL.g), st * 0.75);
    }
  }
  #endif
  #if defined(CFOREST) || (defined(CF_FREE) && !defined(FREE_OFF))
  // (Not on the minimap: from 4 km up the whole course lies under the slab.)
  // (In MONSOON's open world, only in CLOUD FOREST's region: by the point's place or the camera's — the camera in the white
  //  sees everything white.)
  res = mix(res, cfCloudCol(cameraPosition.y, d / max(dist, 1e-3)), (1.0 - exp(-cfDepth(wpos) * cfKAt(cfLZ(wpos)))) * (1.0 - uMapView) * max(cfRegW(wpos), cfRegW(cameraPosition)));
  #endif
  // Inside a sandstorm: everything goes to its dust within a few hundred metres.
  // (Bright light through it — lava, a fireball — less hidden than the dull ground: in the ashfall the lava rivers went
  //  to "grey ground with orange line-art", a first viewer.)
  if (uEvFog.w > 0.0) res = mix(res, uEvFog.rgb, (1.0 - exp(-dist * uEvFog.w)) * (1.0 - 0.65 * smoothstep(1.2, 4.0, dot(col, vec3(0.3, 0.59, 0.11)))));
  return res;
}
`
