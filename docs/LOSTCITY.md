# LOST CITY (design, 2026-12-08)

MONSOON's fifth race, approved from the new-races pitch. An overgrown stepped city swallowed by the forest. The
discovery is the race: you come out of the trees into its outskirts, cross its causeway, race its plazas, climb
its great pyramid's stair and drop off the top, and leave through a gateway strangled by roots. As with
THUNDERHEAD and FLASH FLOOD, it is built around a place, not a new control.

## The run: a point-to-point sprint, ~84 km, daylight under MONSOON's overcast

| km | Section | What it is |
|---|---|---|
| 0–14 | THE OUTSKIRTS | Forest. Ruins begin at the line's edges: fallen walls, lone stelae, a toppled head half sunk in moss. Rarer, then commoner. |
| 14–28 | THE CAUSEWAY | A raised paved road, 9 m above a reed swamp, ~11 km dead straight toward the city. Its edges slope gently (no ramps at Mach 6). Off it you drop into shallow water and drag. Stelae stand along it every ~600 m, the rhythm of speed. |
| 28–44 | THE PLAZAS | Three great courts in a row, each flat and paved with temples round its edge. The line threads the open middle. A plaza's far side is a broad stair you drive up (smooth, as a ramp). |
| 44–56 | THE GREAT PYRAMID | Out of the last plaza into a vast open court, the great pyramid rising on its left (390 m, its base 1.3 km, its near face ~250 m off the line) and its lesser twin across the way further on: the two frame the line like a gate from kilometres off. |
| 57–71 | THE ROOT GATES | On a straight, three giant gateways across the line, each set in its city wall that runs out into the trees, their stone wrapped and split by fig roots: 225 m pillars, 400 m between them. The second and third are set 140 m to either side: you line up for each as you leave the last. |
| 71–84 | THE WAY OUT | Back into the forest down terraces, the city behind you. |

## How it's built

- **The ground: course terms in `groundH`**, JS and GLSL from the same constants (terrain.ts `LC`): the causeway (a
  raised strip, ramp-gentle sides), the swamp sunk either side of it, the plazas flattened at their levels. The line is
  straight at x = 0 from 10 to 73 km, so these are written in x and z.
- **Paving: painted, not modelled** (world.ts, `lcPaveG`): the causeway's top and revetted sides, the plazas, the
  ceremonial way between them and the pyramids' court. Limestone in long courses of unequal width along the way — those
  joints run with you and read as paving at any speed; the joints across them, a 4–9 m pattern, fade near the camera at
  speed (at Mach 8 the ground moves ~45 m a frame and a fine grid across the way strobed). Moss in the joints and
  patches, mud taking it back in places.
- **Open ground:** the swamp is open water to the forest's edge (no canopy, landforms or trees in it), and no tree stands
  on the plazas, in the pyramids' court (lcCourt) or in a ruin's clearing (lostcity.ts `ruinOff` for the landforms, the
  clutter and the track-lining trees; `RuinClearings` → `uClr` for the GPU-placed canopy, the 24 nearest each frame).
- **The ruins** (lostcity.ts): walls, stelae, temples, a colossal head, two pyramids, three gates, laid out from the
  course alone, each kind **baked into one static mesh** of the jungle's landform material. (Not instanced: that
  material sinks instances 1.5–3.6 km out — the tiled clutter's fade — and the pyramids are meant to be seen from
  kilometres off.) Their creepers use the foliage mask at 0.76, not 1: the foliage's sway grows with height squared, and
  on a 390 m pyramid it threw the leaves hundreds of metres out.
- **Scale for the view:** at Mach 8–12 the camera's vertical field of view opens to ~110°, and a 150 m pyramid 3 km off
  was a hump 17 px tall. Everything that must read is big: stelae 50 m, temples to 80 m, gates 225 m, the pyramid 390 m.
- **Collisions** through a `World.near` hook, as the storm trees use: walls as rows of circles; pillars, stelae, temples
  and pyramids as circles. Everything stands outside the field's corridor except the gates' pillars and walls.
- **AI:** each gate's pillars are rocks in `course.rocks`, and past each pillar its wall is one wide rock, so the only gap
  the AI finds is the gate's. The map draws the walls as bars.
- **The field's corridor, measured** (scratchpad lccheck: the widest |lat| any rival flew, per 2 km): ~280 m in the
  outskirts' bend, ≤ 65 m on the causeway (its lane cap), ≤ 140 m through the plazas, the pyramids and the gates, ~390 m
  in the way out's bend at a hard level. The ruins stand clear of it: outskirts 400+ m, causeway stelae 200 m, temples
  hx + 70 m, pyramids' near faces 250/330 m, way out 480+ m.
- **Past the line** (every course): rivals and your autopilot lift off and brake. Flat out, a field at Mach 10 ran out
  its 20 km run-off in ~6 s and crashed at its end.

## What changed from the first design, and why

- **The pyramid stands beside the line, not on it.** A climb up a 12% stair face launches the craft at Mach speed (the
  FLASH FLOOD lesson: 5% banks launched the field), so you race past its face instead, and a twin across the way makes
  the approach a gate.
- **The root gates are on a straight.** Bends there failed at the field's pace: off the causeway and plazas it is Mach 11
  by 60 km, and at R 3–8 km it swung 400–600 m wide, into the trees and the pillars. On the straight, setting the gates
  off to either side keeps the "line up" without a bend.
- **The gates are 400 m wide, not 300.** At 350 m the field at a hard level bumped wheel to wheel through the first one
  and two spun out.
