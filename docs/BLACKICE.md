# BLACK ICE (design, 2026-12-08)

POLAR SHELF's new race, from the approved slate: "A clear frozen lake mirroring an aurora storm, white bubbles frozen
inside, cracks ringing — a race through the sky's reflection." A place and something happening in it (the storm
building to its peak overhead; the ice singing and cracking as the field crosses it), driven normally.

Black ice is lake ice frozen still and clear: you see down through it into black water, the bubbles of gas that rose
while it froze caught in it as white discs stacked in columns, the cracks white planes slanting down into it. From a
skater's height it is a window; toward the horizon it becomes a mirror. At night under an aurora it holds the sky.
And it sings: a crack running through it rings like a struck wire — a falling "pew" that crosses the lake in a breath.

At Mach 8–11 a craft covers ~3 km a second under a field of view widened to ~110°: so the bubbles are discs metres
across (they stream under you), the cracks kilometres long, the bergs locked in the ice hundreds of metres tall.

## The run: a sprint, ~66 km, night, an aurora storm

| km | Section | What |
|---|---|---|
| 0–7 | THE SHORE | Down a long snowfield to the shore. Ahead the lake is a black floor with the aurora in it. |
| 7–22 | THE BLACK ICE | Out onto the clear ice: the sky above and below, bubbles frozen at every depth under you; the ice rings, and cracks shoot out from the field. |
| 20.5–34 | THE PRESSURE RIDGES | Ridges of shoved ice across the lake (21.5 and 33 km), blue slabs heaped either side: over both, your reflection coming up to meet you as you land — off the second, into THE CORONA. |
| 34–50 | THE CORONA | The storm at its peak: the aurora's corona overhead, curtains all round the sky and in the ice; bergs frozen in, standing in their reflections. |
| 50–61 | THE NARROWS | Between islands of black rock and snow; cracks racing alongside the field. |
| 61–66 | THE FAR SHORE | Up off the ice onto the snow to the finish. |

## How it's built

- **The lake: a course term in `groundH`** (terrain.ts `BI`, JS and GLSL from the same constants): along the line, a
  flat level a few metres under the snow, kilometres wide either side (narrowing through THE NARROWS), its shores
  long gentle slopes (≤2%: a shore is a ramp at Mach 10). The islands of THE NARROWS rise out of it well off the line.
  The world's own landforms (glaciers, spike fields) none on the lake (main.ts `inRuin`).
- **The pressure ridges: ramps in the ground** — a berm across the line with a dip past its crest (the shape GIANTS'
  fallen giants and the course mounds launch from: an open lead of black water), the ridge's heaped slabs
  (src/blackice.ts) from 430 m off the line either side. 11.5 km apart, ~30 m: 6.5 km apart at 34–36 m the field flew
  2.2–3.6 s and up to 10.5 km, half of it landing on the second ridge.
- **The ice: the ground shader under `#define BLACKI`**, where the lake is: black-green water under clear ice; bubbles
  at three depths seen through the surface (the view ray bent into the ice and stepped to each depth — parallax, so
  they stack into columns and stream past at different speeds), faded where they shrink under a pixel; cracks as
  white planes slanting down (two depths of the same line); a Fresnel mirror — a window under you, a mirror toward
  the horizon — of the sky and the aurora. Wind-blown snow in thin streaks and patches over it, sparse. The worn line
  pale scratches in the ice, catching the light.
- **The mirror** (src/cityreflect.ts, YAKOU's, generalised to a plane at the lake's level): your craft, the rivals,
  the gates, the bergs and the ridges' slabs drawn again from under the ice, into the ice's reflection. HIGH only (as
  in YAKOU); on LOW and MEDIUM the sky and the aurora alone.
- **The storm** (the sky's `aurora()` under `BLACKI`): more curtains, brighter, quicker, red fringes at their tops,
  building through the race to a corona overhead in THE CORONA (rays converging on a point near the zenith), surging
  on the race clock (the same in a replay and a savestate). Its light on everything: a green-violet hemisphere light
  that breathes with it (the aurora is the only light — the sun far under the horizon).
- **The ringing cracks** (src/blackice.ts): on a schedule keyed to the race clock, as the leader comes, a crack shoots
  out across the ice from near the line — 1.5–2 km/s, 2–8 km long, a bright tip running ahead, a white fracture left
  behind; drawn in the ice shader from a small uniform array. Each rings: a dispersive "pew" falling from high to low
  (audio.ts `iceSing`, by distance and side).
- **The bergs**: blue-white bergs frozen into the lake through THE CORONA, 150–400 m tall, ≥650 m off the line, solid
  (`addFixed` `unbreakable`) and only while racing; lit by the aurora, glowing faintly blue in their depths.

## Measured (first build)

- A fixed-step race: every racer flies both ridges 2.8–3.6 s and lands on open ice; 1 wreck (a rival at 43 km, nothing
  solid near: a bump between racers), one past the finish in the runoff.
- Bughunt 14/14. Shader checks clean on BLACK ICE, FROSTLINE, WHITEOUT, AVALANCHE, AURORA, THUNDERHEAD.
- Frame cost at 15 s (THE CORONA, the mirror on): HIGH 6.76 vs FROSTLINE 6.10 ms; LOW 0.51 vs 0.44 (LOW: the aurora in
  the ice a soft glow, one depth of bubbles, one of cracks — at full detail LOW was 0.91; and none of POLAR SHELF's own
  frozen-lake reflection under the black ice: it ran the aurora a second time).
- The bubbles small and white (16 m cells of 2 m discs lit by the aurora read as green lily pads); the ice not a perfect
  plane (long low swells — a perfect mirror read as green glass); the cracks hairlines that never widen past a pixel
  (widened, kilometres off they were white roads); the bergs lit from within a little, edged by the aurora (in the
  serac material at night they were flat navy cut-outs); nothing of the near scatter on the ice (grey cobbles).

## Checks (as before)

A full fixed-step race with every crash logged against its context; flights off both ridges; bughunt in every mode;
frozen-frame cost on HIGH and LOW against FROSTLINE; a shader check on every biome; frozen frames along the run;
critics on art and on code and play; IDEAL, ROGUE and AI level from the solver. And (DAWN BALLOONS' code critic):
every course-only obstacle gated on the course being on and a race being run, never an invisible pillar in FREE
ROAM or HUNT; every effect bounded in x as well as z.

## Risks to watch

- **Readability on black:** the line, the gates and the rivals must read on a black floor at night — the gates and
  craft lights carry it, the worn line's scratches, the aurora's light on the craft.
- **Aliasing:** discs and cracks under a pixel shimmer at speed — faded by their footprint.
- **Performance:** the aurora per pixel in the sky and again in the ice (FROSTLINE's reflection cost 5 ms when it ran
  on every snow pixel: here only on the ice); the mirror pass on HIGH (YAKOU's costs).
- **Wrecks:** the bergs and islands far enough off the line that the field's swing (±300–400 m) never reaches them.
