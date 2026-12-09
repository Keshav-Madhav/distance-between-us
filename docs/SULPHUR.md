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

## Round 1 (critics, 2026-12-08)

Art critic: the colour existed — on the map, from 300 m up — but from the race camera the basin was one orange-tan
sepia wash: the orange light, a worn line that was a brown road, the colour off the line; no reveal over the rim; the
terraces khaki fields with rocks on the pools; the chimneys obelisks dark on the side you pass; the steam tubes. Code
critic: six of ten missed gate 9 coming off the lake; the steam poured in FREE ROAM and over broken chimneys; CINDER's
landforms floated off the basin's walls; pebbles on the lakes. What changed:

- **Gates ±400** (the field ran 300–360 m wide across the open floor; the line's 11 km wiggle 250 → 100 m too): no
  misses; the field finishes within ~0.8 s. One chimney wreck a race.
- **The light near-white** (`sulphur`: the sun 2.1/1.85/1.5, the sky grey-violet) and the worn line a pale packed crust
  at a third the weight.
- **The reveal:** a band of white sinter at the crest, the basin's colour from the crest itself; eight great vents'
  columns 1.7–2.3 km tall over its near half, seen from the flats.
- **The stair:** pools azure, mirroring less, behind wide scalloped white lips; no scatter on it.
- **On the line:** eight big hot springs 120–350 m across in rings, steam over each; the lakes' rings out to 12 m over
  the water.
- **The chimneys** smooth crust (`World.crustMat`), sulphur yellow but for their foot, bulges stacked up them, a flared
  lemon lip, a fill of the floor's light in their shade; broken, they shatter as sulphur.
- **The steam:** columns eroded by noise rising up them, leaning downwind, sizes varied, glowing toward the sun, gone
  near the lens; hidden with the course (FREE ROAM, HUNT) and over a broken chimney; under the particles' draw order.
  The floor's banks ~1 km across, by the point's own height.
- **The basin clear:** no landform, boulder or clutter in it or on its rim (main.ts `inRuin`); no pebbles on the lakes.
- **Still open:** wakes on the lakes, the near ground's sand ripples (a cracked salt crust), the minimap line's casing,
  blue flame, the plumes still a little brushy.

## Round 2 (critics, 2026-12-09)

Art critic: 5/10 — the plumes over the rim, the sky, the pale track work; but round 1's own fix (the lakes' rings out
to 12 m) painted ~70% of the line ochre and rust and hid the springs and salt flats, the steam read as torn paper and a
planted row of feathers, you never passed a steaming chimney (faceted lemon posts), the pools flashed mint. Code
critic: times, AI, lines, DUEL, determinism fine — but CINDER's embers per drawn frame filled the glow pool at 120 Hz
(distant rivals flickered), IMPOSSIBLE rivals thrown kilometres off by a chimney clip, 31 landforms floating on the
basin's walls, the steam over crash smoke. What changed:

- **Floor:** rings near the shore only (white 1.4 m, sulphur 3.2, ochre 5, rust 6.5); springs painted last; the fourth
  off the lake; salt, sulphur and the sun whiter; the pebbles bleached, a third as many.
- **Steam:** no twist in the wobble, each column its own wind and lean, the top dissolving, soft silhouettes, shaded
  lumps; faded per fragment near the lens (stays over a chimney as you pass); sized by kind (the field's mostly low).
- **Chimneys:** smooth normals (mergeVertices), rust→ochre→sulphur, wider salt bands, ochre run-off, a ragged lip.
- **Pools** azure, in lobes; **HUD** speed cluster backed dark on the pale floor.
- **Game-wide:** ambient particles by time (embers, snow, spores, leaves, city rain); the rivals' range glows a
  reserved slice of the pool; IMPOSSIBLE rock glances ≤ 25°. **Here:** landforms vetoed over the whole basin; steam
  under the particle pools.
- Gate flash (EJECTA's finding): confirmed gone in live 60 fps races — SULPHUR 0/14, EJECTA 0/18, CALDERA 0/16.
- **Still open:** the crest reveal (a camera pitch-down, the outer slope's crust), the lake's mirror and wakes, the
  climb out's emptiness, the floor still more tan than white at speed, the springs' sinter rims and low steam.
