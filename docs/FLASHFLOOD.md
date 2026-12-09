# FLASH FLOOD

MONSOON's fourth race (approved 2026-12-08): a 92 km sprint down a river valley as the rains break. The water rises
through the race. At the start it is only in the channel; by half way it is over the low side of the floor; by the
end it covers everything but the high bank's top. Water drags, so the dry line is the fast one, and it changes
sides every ~8 km.

Like THUNDERHEAD, it is built around the place and what happens in it, not a new control.

## The valley (`terrain.ts`, `FLOOD`)

On this course's page only, the ground carries a valley. It is a few sines, with the same terms in the JS
`groundH` and in the GLSL (baked in as constants: a course switch reloads the page):

- **Its line:** `floodValleyX(z)`, three meanders: 900 m over 31 km, 380 m over 13 km, 80 m over 5.2 km. The
  course's `xAt` is this line.
- **The floor:** tilted toward one bank, 1.5% (±5 m at the gate edge). Which bank is high changes every ~8 km
  (`sin(2πz/16 km)`), and that is the dry side.
- **The river's channel:** a broad swale 2.5 m deep, 200 m wide, winding ±230 m across the floor
  (`floodChannelX`).
- **Walls:** rising gently past ±620 m.
- **The ground's own swell:** kept at 30% on the floor, so the valley's shape rules.

## The water

- **The level.** `floodLevel(z, t) = −3.0 + 3.2·smoothstep(6, 44, t) + 1.0·min(1, z/90 km)`, keyed to the race
  clock, so a replay, a ghost or the solver sees the same flood. In the sim, `FLOOD_T.t = race.clock`
  (race.ts); drawn, `MOUND_U.uFloodT`.
- **Drawn on the ground** (`world.ts`, `#ifdef FLOOD`):
  - brown, darker the deeper;
  - at a grazing angle it mirrors the valley's forest walls as a dark band, with the grey sky higher up;
  - a sheet drawn downstream and stirred by the rain;
  - foam at its edge, and the mud soaked dark just above it;
  - shallow, the ground shows through.

  Puddles spread before the river comes up.
- **Drag** (`player.ts`): ~12% of your speed a second per metre of water, up to 40%.
- **Spray:** every craft in water throws a rooster tail (`particles.spray`).
- **Rain** (`src/rain.ts`): from thin to a downpour over the first ~28 s.

## The AI and the dry line (`race.ts dryLaneAt`)

- Ten times a second each racer reads across ±250 m, 1.2 s ahead, for the lane with the least water. Depth costs
  100 per metre, moving 0.08 per metre.
- The dry lane is followed at most 250 m a second, so a crossing between banks is a diagonal.
- Each racer weaves about it on its own.
- On this course the AI may use the gate's whole width.

## Tuning (full fixed-step races: autopilot plus nine rivals, every crash logged with its context)

| What it was | What happened | Now |
|---|---|---|
| Water to 3 m at the end | The field ran its last 30 s at Mach 3–4 and the race dragged | 1.2 m; the high bank's top stays dry |
| Channel 75 m wide, 4.5 m deep | 5% banks: a launch on every crossing at Mach 6, and crooked landings | 200 m wide, 2.5 m deep |
| Walls from ±430 m, bends ~4.5 km round | The field drifted out of its lane onto the walls, which acted as ramps | Walls from ±620 m, bends ~8 km round |
| AI lane clamped to ±220 m | The field could not reach the dry line | The gate's whole width |
| Dry lane jumped up to 500 m at once | A swing across, a 400 m overshoot, into the forest | 250 m/s, and the forest 560 m back |
| AI on the same 50 m lane step | Nose to tail on one lane, pile-ups | Each racer's own weave |

Result: 1–2 crashes a race (6–7 before) and the field within 4–8 s at the finish. Speeds are Mach 6.5–6.9 early and
4.3–5.6 in the flood.

## Checks (2026-12-08)

- **Modes:** `C=flashflood node tools/bughunt.mjs 5417`. Boot, race, TIME TRIAL, DUEL, both extreme levels and
  ghost plus replay all pass.
- **Frame cost** (frozen frame, T=36): 6.19 ms on HIGH, against MISTRIVER's 6.51.

## Round 2 (critics, 2026-12-09)

Art critic: 5.5/10 — round 1's breakages fixed (the water's value, the lens puffs, the grey wall), the dry line taught; but
the water no mirror (a sand flat with road paint), your own craft never touching it, the rain the speed lines every
course has, the Mach 6 white-out four times a race. Code critic: every level clean of wrecks and deterministic — but the
IDEAL drove 18.4 s of 37.9 in the water (15.6 s with a dry lane in its own corridor: the RACING LINE, ROGUE, the medals
and the AI's 1.64× all on a soft IDEAL), the grid converging and spinning at the start, pile-ups on one dry lane, the AI
riding the waterline, respawns in the deepest water. What changed:

- **A mirror in the water** (HIGH): YAKOU's and BLACK ICE's planar mirror at the flood's level under the camera, each
  frame — the forest walls and the gates' posts in it, shimmering with the ripples; only the gates, the crafts and the
  canopy drawn into it; more of the reflection at a grazing angle far off, the near water brown.
- **No road paint:** foam soft, broken, gone by ~500 m, no second line; scum the mud's own colour; wakes ≤110 m, feathered,
  the trail churned, none within ~40 m of the camera; the water's streaks ≤ 1:4 and faded far off (a bow-tie smear).
- **Spray** you see: faded only right at the lens, from mid-hull, in clumps lighter at the top (made visible, fine streaks
  along the throw read as radial speed lines).
- **Rain** streaks ≤ 2.5 m, the near ones fainter, on their own layer (not in the mirror).
- **HUD:** IN WATER and the ochre Mach with hysteresis; the Mach 6 barrier once a race and never in the water.
- **The field:** each racer's dry lane from its own grid lane; lanes scored with a 50 m margin from the water; in a dry
  band narrower than 300 m each racer its own slot, the weave scaled to it; respawns on the driest lane within ±250 m.
  NORMAL 0 spins / crashes / misses (band off).
- **The solver** plans round the water (core.js: each leg's length × its mean depth by when it gets there): IDEAL
  **32.32 s** (was 37.90) — 8.0 s in the water (was 18.4), 2.4 s deep (was 9.4); ROGUE 29.82 s; AI 0.38 (NORMAL 52.98).
- **Still open:** rain curtains ahead and a darkening sky, set pieces that show the level (a stilt village, a bridge),
  the gate posts as flood gauges, the props in view; with the rubber band on, NORMAL still has 2 spins and a miss.
