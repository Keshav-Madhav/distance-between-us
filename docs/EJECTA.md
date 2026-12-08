# EJECTA (design, 2026-12-08)

CINDER's new race, from the approved slate: "The volcano erupts during the race. Bombs arc across the sky, and glowing
rings mark where each will land a few seconds ahead. Impacts leave craters, fire and debris that stay on the course."
Built like THUNDERHEAD — a place and something happening in it, on the race clock, driven normally.

## The run: two laps round an erupting cone, ~2 × 45 km, CINDER's dusk

| lap | What |
|---|---|
| 1 | The loop circles a great cone (~3 km high, ~25 km across) at 8–14 km from its summit, across ash plains, lava fields and a pass on its flank. From the grid it smokes; a few kilometres in it erupts: a column of ash and fire, the sky darkening, lava fountains on its rim. Bombs start to fall ahead of the field — a glowing ring on the ground 3–4 s before each lands, the bomb arcing in from the summit, a streak of fire. |
| 2 | The course you raced is changed: the craters, burning debris and spatter from lap 1 still there, new bombs falling faster, closer, in salvos. The last kilometres under a full eruption. |

## The bombs

- **On the race clock, from a seeded schedule** (as THUNDERHEAD's strikes): each salvo's time, how many, how spread.
  Where they land is set relative to the course ahead of the leader (or you, racing) at the moment they are thrown —
  1.5–4 km ahead, across the corridor — so they always matter and are always fair.
- **Telegraphed:** the bomb is visible from the moment it leaves the summit (a fireball with a smoke trail on a
  ballistic arc), and its landing point is a glowing ring on the ground, tightening as it comes, 3–4 s ahead (at Mach 8
  that is 8–10 km: you see it from far off).
- **Impact:** a flash, a shockwave ring, debris thrown, the ground shaken (camera kick by distance), the sound.
  Under it: a wreck. It leaves:
  - **a crater** — a real dent in the ground (a course mound with negative height, terrain.ts `MOUNDS`, so the physics
    and the drawn ground agree), scorched black with a glowing rim cooling over a minute; a shallow one — at Mach
    speeds a deep one's rim is a launch ramp (the FLASH FLOOD lesson) — and fun to clip as a hop.
  - **burning debris** — a few blocks of glowing rock around it, solid (the World.near hook, as the storm trees);
  - **fire** — as THUNDERHEAD's burning trees: flames and smoke that last, lighting the ground at dusk.
- **The AI** learns of each landing at the throw (as THUNDERHEAD's trees at the strike): its zone goes into
  `course.rocks` so the field steers round it; the craters and debris stay in.
- **Determinism:** everything — schedule, landing points, craters — is derived from the race clock and the course,
  recomputed at the top of each step (as `syncStormRocks`), so savestates, replays and the solver agree.

## How it looks

- **The cone:** a course term in `groundH` (JS and GLSL from the same constants), its summit crater glowing; the
  eruption column (an animated mesh: billowing ash lit from below by the vent), lava fountains, a glow on the
  undersides of the ash cloud spreading as the race goes; the sky darkening (the light preset's exposure, as FLASH
  FLOOD's downpour).
- **Ash fall:** falling ash particles thickening in lap 2.
- **REDUCE FLASHING** (THUNDERHEAD's setting) tames the impact flashes.

## Checks (as before)

A full fixed-step race with every crash logged against its context (and which were under a bomb); bughunt in every
mode; frozen-frame cost on HIGH and LOW against CALDERA; a shader check on every biome; live captures; critics on art
and on code and play; IDEAL, ROGUE and AI level from the solver (the bombs are on the race clock, so the solver sees
the same race).

## Risks to watch

- **Fairness at Mach 8:** a ring must show long enough ahead; bombs never land where a craft cannot avoid them (not
  inside a gate's width when the field is near it); salvos spread so a gap always exists.
- **The AI:** the THUNDERHEAD lessons — it must know at the throw, not the landing; drift ~200 m in bends; obstacles
  on gentle stretches.
- **Craters:** shallow enough never to wreck by themselves; the MOUNDS list is shared with the course's own mounds
  (32 at most).
- **Performance:** fire lights and smoke pooled and capped (THUNDERHEAD: pinned fires, a cap of 18).
