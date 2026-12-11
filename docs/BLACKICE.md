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
| 20.5–36.5 | THE PRESSURE RIDGES | Ridges of shoved ice across the lake (21.5 and 37 km), blue slabs heaped either side: over both, your reflection coming up to meet you as you land — off the second, into THE CORONA. |
| 36.5–50 | THE CORONA | The storm at its peak: the aurora's corona overhead, curtains all round the sky and in the ice; bergs frozen in, standing in their reflections. |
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

## Round 1 (critics, 2026-12-08)

Art critic (6/10): on HIGH the place works — it looks like no other race — but the spectacle didn't land: the ringing cracks
read as rivers, roads and lane lines, and broke 4–6 km ahead (1–3 px: heard, never seen); snow blobs flashed the whole
lower screen teal; the ridges were pale causeways; the corona was overhead, never in frame; the islets black cut-outs;
LOW green glass; the bubbles road studs; the old cracks too faint; magenta overload; the storm didn't build. Code critic:
the mirror hid the world's lights (5 programs compiled 1.5 km in — a 67–183 ms hitch every HIGH race — and the reflections
unlit); POLAR's set pieces stood on the lake (the hero filter took BLUE HOLLOW's veto alone) and its glaciers too (the
clear margin 3 km, the lake 7 km); ridge-1 flights at Mach 10 landed on ridge 2; the ridges' crest gone in one step —
whether you flew depended on the 60 Hz phase (the player didn't fly ridge 1); two pads under the flights; the bench
left out the mirror. What changed:

- **The mirror keeps the world's lights** (no hitch, the reflections lit as the things are); `drawFrame` draws it (benches).
- **Every hero veto applies**, not the first that exists (BLACK ICE; also GIANTS' and SULPHUR SPRINGS', which never ran);
  the clear margin the whole lake.
- **The ridges:** at 21.5 and 37 km; a broad berm (r 200) with its lead 250 m past the crest — 420 of 420 approaches fly
  (M7–M11, ±300 m, six step phases; 14 failed before), every racer flies both, every speed lands before ridge 2; straight
  ±500 m where the field flies, zig-zagging beyond; ice, not snow — upended plates with bright seams; slabs denser and
  bigger near the line, tilted on edge. The pads off the flights, one before each ridge.
- **The cracks:** straight runs that kink, hairlines, a tight glow, 12 s after they stop; breaking 0.9–2 km ahead of the
  pack (its own time, not the leader's), across the line in front of you, a white-blue flare running with each tip.
- **The ice:** snow in thin streaks off the line, lit as snow; bubbles in fields, compact strings, milky, the near ones
  faded at speed; the old cracks white sheets slanting into the ice (where the view ray crosses the plane); LOW's
  reflection with the curtains' rays. The ridge's profile only near a ridge (on every lake pixel it cost LOW ~0.1 ms).
- **The storm builds** (one or two thin arcs at the grid, the full sky by 20 km); crimson tops, the magenta hem only in
  surges; **the corona ahead along the course ~32° up** — in frame through the flight off ridge 2 — its rays fine.
- **THE NARROWS:** ±900 m, its shore 400 m, rock banks rising 200–800 m past it; islets 650–950 m off, lit by the aurora.
- **The bergs' shade** glows blue; the speed streaks gentler on the ice.
- **Measured:** 0 wrecks; bughunt 14/14; shader checks clean (BLACK ICE, FROSTLINE, GIANTS, SULPHUR, THUNDERHEAD); frame
  cost with the mirror on HIGH +0.9 ms (open ice) to +2.5 ms (the ridge) over FROSTLINE; LOW +0.07 ms.

## Round 2 (critics, 2026-12-10)

Art critic: 5/10 (round 1: 6) — round 1's fixes held (no teal snow flashes, THE NARROWS a channel, LOW's ice streaked,
the corona in frame) and the black mirror under the storm is the best floor in the game; but the worn line's scratches
were radial warp-speed bars over two-thirds of the lake, the ridges a cyan Tron grid, the corona a laser starburst on
the vanishing point, the old cracks white ribbons near the camera, a tan trapezoid under the craft on HIGH. Code critic:
the ridges launched only off the lead's far lip (3–4 of 10 hopped at NORMAL), the narrows' banks were ramps, the bergs
collided 24–79 m before their ice, the smoke pool full all race on the ice worlds. What changed:

- **Scratches** few, ~0.8 m, gone by 600 m, a third as bright. **Ridges** shoved blue plates (Voronoi), dim seams.
- **Corona** ~19° right of the line, soft broken rays pulsing in from a green glow, a smaller band.
- **Crack sheets** 1.5 m deep, antialiased, the near ones faded at speed; the ringing cracks timed to the pack's 2220 m/s.
- **The mirror** only at a grazing angle, its sample capped (no tan trapezoid; the gates and bergs keep theirs).
- **Play:** LAUNCH.crest (every racer flies both ridges; IDEAL and ROGUE unchanged); THE NARROWS' banks soft walls while
  racing; the bergs' collision from their drawn outline (seracProfOf); the ice worlds' snow in its own pool.
- **Lines** unchanged: IDEAL 21.15, ROGUE 20.75, AI −0.2 (NORMAL 34.97, 1.65×). Frame cost +0.1 ms HIGH, −0.15 LOW.
- **Still open:** bubbles never seen in play; the storm flat for 24 km before the corona; the islets as teal gems; the
  mirror doubling the shock rings; cracks keyed to your own progress (fast runs meet them behind); AVALANCHE's serac
  towers still the circle profile.

## Round 3 (critics, 2026-12-10)

Art critic: 6/10 (round 2: 5) — round 2's scratch bars, tan wedge and warp tunnel gone, the storm builds, the flight off
ridge 1 the best floor in the game; but the mirror drew see-through things as black boxes (a slab in every gate, squares
round every mote, a straight grey band across the lake), a fresh crack along the view a blocky neon band, every crack broke
1.3–3 km behind the leader, the ridges a pale-blue pool floor (luma 52 → 98), the thruster pool five times the ice. Code
critic: IMPOSSIBLE's 1.3× steps strode over the ridges' launch and the rivals that never flew took the podium; the islets
still a circle (31–62 m of wall) and the profile helper wrong for their seed. What changed:

- **The mirror** draws only the course and the crafts besides the kept world (as FLASH FLOOD's): no fx, shock rings or race
  line in the ice. Additive course and craft materials no longer write alpha (the boxes).
- **Cracks:** a crack's width from its own footprint across it (fwidth of the distance), its light never past 1, dimmer far
  off. Each breaks by the followed racer's own progress — across ones 0.9–2 km ahead, alongside ones 200–600 m —
  re-derived every frame (restores and seeks agree). On the pack's pace no medal run saw one break ahead.
- **Ridges:** dark glassy plates, each its own mirror (a mosaic of black and aurora), the seams white fractures.
- **Thruster pool** a third on BLACK ICE; the sand wisps small, faint ice dust (snowball bokeh on the mirror).
- **Play:** an IMPOSSIBLE rival on a crest course also tests its step's midpoint for the launch: 10/10 at both ridges,
  winner 15.95 s. seracProfOf searches from corner 0's own angle; the islets on it (6–8 m of wall, 2–5 m into). The last
  gate 320 m wide. Finished rivals ease apart (parked ≥ 9 m apart, was 0.7–2.7). The in-air tip goes 0.3 s after landing.
- **Behind the results** (every course): the next course's boot compiles a few objects at a time and waits 1.5 s for the
  card (600–900 ms frames on HIGH).
- **Lines** unchanged: IDEAL 21.15, ROGUE 20.75 replay exactly. NORMAL 34.97 (1.65×), levels as before.
- **Still open:** the corona still a white starburst and mirrored as one (art SHOULD 6); the old cracks double chalk lines
  near and rivers from the air; the islets as teal gems; no bubbles; snow and motes living mostly behind the camera (L4);
  crack-tip flares per drawn frame (L5); THE CORONA flown over by the fastest runs.

## Round 4 (art critic, 2026-12-11)

Art critic: 6.5/10 — no boxes in the mirror, every crack now breaks ahead of you, no snowball wisps, the ridges dark glass;
but the gates had left the ice (round 3's alpha change), near cracks were white lane lines with a grey road between
(THE NARROWS a lit motorway), an overtaken crack tip washed the lower half white on afterburner runs, no across crack ever
crossed in front of you, nothing moved past on the open ice. What changed:

- **The mirror** as light over the sky (opaque replaces, additive adds; cleared black): the gates and flames are back in it.
- **Cracks:** near the camera dark seams with a glint, no sheen; eased jitter; the glow on the leading stretch only; THE
  NARROWS a third alongside, on alternate sides; no alongside crack within 250 m of you; across cracks break off to one
  side and shoot across the line ahead.
- **The tip** a point of light of about constant screen size, never within ~150–450 m; its flares on the race clock, not
  within 450 m, under 1.
- **A speed cue on the ice:** dust as thin pale streaks low at the sides.
- **Ridges** one tone per plate, tilted harder, seams lit on the lifted edge and dark on the dipped one.
- **Thruster pool** halved again and narrowed. **THE CORONA** rays at 0.4 between the curtains, capped; a glow in the ice.
- **Still open:** the old cracks' chalk lines, the islets as teal gems, no bubbles, the narrows' banks not in the mirror,
  the mirror unantialiased (stair-stepped islets).

## Round 5 (art critic, 2026-12-11)

Art critic: 7/10 (round 4: 6.5) — the narrows' lanes gone, the gates back in the mirror, the pool right; but the old cracks
chalk rivers under the craft, a one-frame white bloom on afterburner runs, THE CORONA a spoked wheel, the across crack a
dot, stair-stepped reflections, near cracks still pale.

- **Old cracks** straight Voronoi fractures (HIGH/MEDIUM), faint near.
- **The edge pylons' tips** dimmed within ~160 m on every course (the bloom flash), ×0.5 on BLACK ICE: afterburner clip's
  biggest jump 7.2 (was 21.6).
- **THE CORONA** uneven rays, no hub, the aurora capped by luminance.
- **Ringing cracks:** near ones darken the mirrored sky; a far one's leading stretch a fine running line; flares streak.
- **The mirror** ×4 multisampled on BLACK ICE. **Ice dust** nearer and wider, snow streaks across the line: flow 3.4 (4 the
  target).
