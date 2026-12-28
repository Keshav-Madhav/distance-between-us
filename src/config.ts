// Every tunable in one place. The debug GUI (key G) edits this object live,
// so feel is tuned, not guessed. Units: metres, seconds, radians.

export const MACH = 343

/**
 * The world is periodic. Its patterns (dunes, riverbeds, rocks, mesas) repeat every TILE metres; the lands that stand
 * in it (a world's gorge, POLAR SHELF's mountain) every REBASE — a whole number of tiles. When the craft strays REBASE/2
 * from the origin everything is shifted back by REBASE and nothing on screen changes. Keeps float32 precise forever.
 * (REBASE was the tile itself, 72 km: no room for the mountain's 190 km beside the gorge, and both came round every
 * 72 km — "change the 72 km to much bigger", the player, 2026-12-01.)
 */
export const TILE = 72000
export const REBASE = 4 * TILE

export const CFG = {
  speed: {
    /** (Unused since W became the throttle; Hunt's tools set it.) */
    cruiseMach: 1.7,
    /** Coasting drag off the throttle (1/s toward a stop). */
    coastK: 0.11,
    /** Afterburner target. The barrier sits at 6.0. */
    boostMach: 6.3,
    /** Afterburner (Shift): constant shove (m/s²) with no target and no cap; it fades past burnSoft (burnShape). */
    burnAccel: 230,
    /** The burner's push fades around this (Mach, alone in clean air): accel × (1 − (M/soft)²), then a slow tail that never
     *  ends (burnShape). A slipstream raises it ~22% — drafting is how you catch up. */
    burnSoft: 12,
    /** Air drag (per metre: decel = dragK·v²) when only the engine pushes above its level — after the burner,
     *  holding W. Real air, for the speeds the game's engine and burner settle at (W ~6.3, burner ~12), would be
     *  1.59e-5; this is 0.3 of it, a gentler slowdown (user: "slower retardation than realistic"). Mach 8.5 →
     *  8.0 in 10 s, 7.4 in 30 s (the old fixed drain: 7.8, 7.0). */
    dragK: 4.8e-6,
    /** Air brake target. */
    brakeMach: 0.12,
    /** Approach rate toward the target, 1/s. Exponential, so the first second kicks hardest. */
    boostK: 0.62,
    cruiseK: 0.35,
    brakeK: 1.8,
    /** Instant m/s shove on pressing boost. */
    boostKick: 95,
    /** Start of a run. */
    launchMach: 0.35,
    /** Speed bled per second per unit of yaw rate (hard turns cost). */
    turnBleed: 0.05,
  },
  handling: {
    /** Max yaw rate at Mach 1 and Mach 6 (rad/s) — the AI's planning numbers. */
    yawLow: 1.35,
    yawHigh: 0.78,
    /** How fast the yaw tracks the turn rate the stick asks for (1/s; ×1.4 in Player.step). The stick
     *  asks for a turn RATE: full lock = the tightest turn the grip holds at this speed (Player.turnMax). */
    yawDamp: 4.7,
    /** Weathervane torque pulling the nose back to the travel (needs grip). */
    alignK: 2.7,
    /** Grip: lateral acceleration = (gripK + gripQ·v)·v + gripLow, shaped by the slip curve. */
    gripK: 0.8,
    gripQ: 0.00034,
    gripLow: 60,
    /** Slip angle of peak grip (rad); grip left when fully sliding; slip that spins you out. */
    slipPeak: 0.16,
    slideFloor: 0.42,
    // (1.15 until 2026-11-28: a spin-out only ever came from braking hard into a turn — now a little sooner.)
    spinSlip: 1.0,
    /** Grip multiplier under the air brake (a trail-brake starts a drift). */
    driftBrakeGrip: 0.85,
    /** Gusts: sideways buffeting at speed (m/s²) and a little yaw (rad/s²). */
    gust: 55,
    gustYaw: 0.35,
    /** In the air: the share of grip and self-align the fins give (steering bends the path). */
    airControl: 0.4,
    /** Side-thruster strafe acceleration (m/s²). */
    strafe: 340,
    hover: 3.1,
    /** Hover spring natural frequency (rad/s). */
    hoverW: 11,
  },
  camera: {
    fovBase: 68,
    /** Settings slider. */
    fovMax: 98,
    distBase: 10.5,
    distBoost: 2.5,
    height: 4.3,
    /** Heading lag (1/s): the whip on turns. */
    yawFollow: 4.8, // (6.5 → 4.8: a touch of lag in turns, the craft turning in the frame — the user, 2026-12-28)
    rollFollow: 0.22,
    /** The craft's height above the ground reaches the camera through a spring (1/s): a launch, a landing, a crest or a
     *  bump shows the craft rising and dropping in the frame before the camera catches up; along the ground it follows
     *  exactly. (It was pinned to the craft — the craft never moved in the frame, the physics critic.) 0: pinned. */
    vFollow: 3,
    /** …that lag smoothed (1/s) and scaled: the craft drifts in the frame slowly, softly limited to ~1.2 m up / 0.7 m down. */
    vSmooth: 3.5,
    vAmt: 0.85,
    shakeMax: 0.055,
    /** Constant rumble trauma at Mach 6. */
    speedTrauma: 0.2,
    reduceShake: false,
  },
  post: {
    bloom: 0.5,
    bloomThreshold: 2.4,
    // (0.032 smeared the ground to mush past Mach 6: critique 2026-11-22.)
    radialBlur: 0.022,
    aberration: 0.0025,
    streaks: 1,
    grain: 0.022,
    exposure: 0.8,
  },
  combat: {
    lockCone: 0.32,
    lockTime: 0.42,
    lockRange: 7000,
    missileAccel: 2600,
    missileRelSpeed: 1150,
    missileTurn: 9,
    fireCooldown: 0.28,
  },
}

// ── speed with no wall ──
// There is no top speed. Every throttle pulls toward a usual speed (W: Mach 6.3), but that level creeps up for as
// long as you hold the throttle at it, without end — so held forever, speed rises forever. A race's speeds stay
// what they were: speed above the level (from the burner, a dive) still drains back toward it, as before.

/** How far a held throttle's level has crept (m/s) after `t` s at it: +0.35 Mach at 30 s, +0.9 at 5 min, +2.7 at
 *  an hour — unbounded (t^0.42). */
export function creep(t: number): number { return 0.085 * MACH * Math.max(0, t) ** 0.42 }
/** The afterburner's push by Mach, as a share of its full shove: 1 − (m/soft)² up to 90% of `soft`, then a slow tail —
 *  b0 / (1 + (m − m0)/w), the same value and slope at the joint — that never reaches zero: held flat out, speed climbs on
 *  for as long as you hold it, ever more slowly (from Mach 9: 12.4 at 30 s, 13.8 at 60 s, 14.8 at 90 s, 16.4 at 150 s).
 *  (It was a tail from 97% falling as a steep power: ≈ 6 m/s² at `soft`, 0.8 at Mach 14 — 'locked at 12.57', the user,
 *  2026-12-12: 'it should allow a smooth climb up to infinite… in a drag it adds the feel of no limit'.) */
export function burnShape(m: number, soft: number): number {
  const m0 = 0.9 * soft
  if (m <= m0) return 1 - (m / soft) ** 2
  const b0 = 1 - 0.81, w = b0 / (1.8 / soft)
  return b0 / (1 + (m - m0) / w)
}
