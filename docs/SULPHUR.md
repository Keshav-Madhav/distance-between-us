# SULPHUR SPRINGS (design, 2026-12-08)

CINDER's sixth race, from the approved slate: "A basin of acid-green lakes, yellow sulphur crusts and steaming vents:
the one colourful place in a black world." Built like LOST CITY and CLOUD FOREST — a place, and the field racing
through it, driven normally.

## The run: a sprint, ~64 km, late light under the ash ceiling

| km | Section | What |
|---|---|---|
| 0–14 | THE ASH FLATS | CINDER's black plain. Ahead a long low rim, and over it white columns of steam lit amber by the low sun. |
| 14–17 | THE RIM | Up the rim's outer slope and over its crest — and the basin opens under you: yellow, white, rust and green. |
| 17–28 | THE TERRACES | Down its inner wall in a stair of sulphur terraces: yellow crust, white salt rims, a shallow green pool on each step. |
| 28–50 | THE ACID LAKES | The floor: lakes of milky acid green and turquoise in rings of colour, steam lying on them; the line crosses the widest on its surface. |
| 50–57 | THE FUMAROLES | A field of sulphur chimneys venting steam, close round the line; blue flame flickering at their feet in their shade. |
| 54–64 | THE CLIMB OUT | Up the far wall to the finish on the far rim's crest. |

## How it's built

- **The basin: a course term in `groundH`** (terrain.ts `SU`, JS and GLSL from the same constants): an ellipse round the
  line's middle — a rim ~130 m over the plain, an inner wall stepped in terraces down to a floor ~260 m under it, the
  far wall a long ramp to the finish on the far rim's crest. No jumps: launched off the near rim into the basin's
  descent the field flew 6.5 s and 15 km over the whole stair (the ground falls away faster than a craft does), and a
  lip on the far rim's falling side launched one craft in six. The steps ride down smooth: a crest only launches where
  the grade changes ~5% inside 40 m and the ground is rising.
- **The lakes: water you ride on.** In the floor's hollows the ground is the lake's level (`max(h, level)`), so the
  craft hovers over the surface — flat, fast, a mirror for the steam and the light; the line crosses the widest.
- **The colours: the ground shader under `#define SULPH`**, by where a point is in the basin: ash and yellow crust
  streaks on the rim; the stair as rimstone — each tread a shallow pool behind a lip of white salt, the risers cream
  streaked rust; on the floor sulphur, kilometres of white salt flat and rust, hot springs 30–90 m across in rings
  (deep blue, turquoise, green, yellow, orange, rust), rings of colour round every lake by height over its water; the
  lakes milky acid green going turquoise deep, lit through, the sky in them. The worn line pale crust in the basin
  (CINDER's black crust ran a road through all of it); CINDER's own scatter (embers, char, cinder heaps) only outside
  the rim, nothing on the water. Its own light, `sulphur`: late sun low to the side and a little behind (ahead, every
  chimney and terrace faced you in its own shade).
- **Steam:** a layer lying on the floor in `applyFog` (in banks, gone ~150 m over the lakes' level) and a column over
  every chimney (src/fumarole.ts `SteamColumns`: one instanced mesh, the billows in its shader — no particles).
- **The fumaroles** (src/fumarole.ts): chimneys of sulphur crust — rust at the foot, yellow banded with salt, a
  ragged lip round a burnt throat. Through the field (46–53.6 km) the course's towers, one every 0.7–1.3 km within
  ±170 m of the line (`spireGap`: solid, `World.near`, and in `course.rocks` for the AI); ~200 smaller ones off the
  line (decoration). Like every course's spires they wreck you: two of ten wrecked there in a fixed-step race at
  default and at hard (SPRINT's spires: 22 in one race). Denser — every 260–600 m, a third paired — five of ten did.
  Blue flame at their feet: not yet.

## Checks (as before)

A full fixed-step race with every crash logged against its context; flights off both lips; bughunt in every mode;
frozen-frame cost on HIGH and LOW against CALDERA; a shader check on every biome; frozen frames along the run;
critics on art and on code and play; IDEAL, ROGUE and AI level from the solver.

## Risks to watch

- **The descent at Mach 10:** the terraces' risers must not throw the craft (the hover follows a falling grade; a sag
  never launches) — measured flight by flight.
- **The lakes:** a hard edge where the ground meets the level is a step in the ground; the shore must be a smooth
  blend (`max` softened) or it is a ramp.
- **Readability in steam:** the line and the rivals must read through it — the steam is low and patchy, never a wall.
- **Shared GLSL:** every new term behind `SULPH`, shader-checked on every biome.
