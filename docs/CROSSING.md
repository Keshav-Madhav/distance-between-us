# THE CROSSING (design, 2026-12-08)

RED MESA's seventh race, from the approved slate: "A long point-to-point across the mesas with three routes per sector:
canyon, plateau or salt pan." A place — the mesa country, crossed — and a choice in it, made at speed: at each junction
the land splits into three ways, walled apart by fins of red rock, and you commit to one. You drive as you always do.

At Mach 8–11 a craft covers ~3 km a second and the FOV widens to ~110°: so each route is a corridor hundreds of metres
wide, the fins between them ~190 m tall, and the routes ~1.3 km apart — far enough to be three places, near enough that
from the mesa top you look down on the rivals in the canyon and out on the pan.

## The run: a sprint, ~72 km, a hot clear day

| km | Section | What |
|---|---|---|
| 0–8 | THE APPROACH | Across the open desert toward a line of red fins on the horizon. |
| 8–28 | FIRST SPLIT | Canyon left, salt pan straight on, mesa top right. |
| 28–48 | SECOND SPLIT | Mesa top left, canyon straight on, salt pan right. |
| 48–68 | THIRD SPLIT | Salt pan left, mesa top straight on, canyon right. |
| 68–76 | THE RUN HOME | The routes together again, out across the open desert to the finish. |

Each sector (20 km): the routes part sideways over its first 4 km; only once they are apart (2.1–6.1 km in) do the
canyon sink and the mesa rise, and the fins come up between them (3–4.5 km in); the same the other way at its end; a
gate where they meet (the only gates in a sector: a gate in the middle would choose the route for you). (Sinking and
rising while they parted — 16 km sectors — each route's flank passed under the next one's racers: a bump every split,
flights of 3–5 s, mine among them.)

## The routes

- **THE CANYON:** a slot cut ~110 m into the desert, its floor ±210 m, its walls banded sandstone — the craft in the
  shade between red walls, the sky a strip overhead. Narrow: the walls are the ground (ride up one and you're thrown).
- **THE MESA TOP:** up a long ramp onto a mesa ~140 m over the desert, its top ±320 m of pale caprock, cliffs either
  side — the view: the canyon's slot and the pan's white below, the rivals in them.
- **THE SALT PAN:** a white salt flat ±520 m, crusted in polygons, a shimmer of mirage over it — wide and safe.
- **Fair:** the straight-on route is the shortest (the side routes swing ~1.3 km out and back: ~0.36 km, ~0.12 s at Mach
  10); each side route has a boost pad where it runs straight, to make it up. Each kind is straight-on once.

## How it's built

- **The land: a course term in `groundH`** (terrain.ts `CR`, JS and GLSL from the same constants): per sector, each route's
  profile (the canyon's slot, the mesa's top and cliffs, the pan's shallow floor) about its own centre — which swings out
  from the line and back with the sector — and the fins between them (in only once the routes are apart). Grades in and
  out ≤ ~4%: a steeper one is a ramp at Mach 10.
- **The gates:** at the junctions only (CourseDef `gatesAt`).
- **The rivals:** each picks a route per sector (by its own and the sector's hash: ~40% straight on, ~30% each side) —
  its lane centred on that route, its wander kept inside it (the canyon's narrower) (CourseDef `routes`, race.ts).
- **The pads:** on the side routes (CourseDef `padsAt`), none on the straight-on ones.
- **The look: the ground shader under `#define CROSS`:** banded red sandstone wherever it's steep (the canyon's walls,
  the mesa's cliffs, the fins), pale caprock on the mesa tops, white salt in polygons on the pan.
- **The world's own landforms** none on the routes or the fins (main.ts `inRuin`).

## Measured (first build)

- A fixed-step race: no flights at any split; no wrecks (one of mine past the finish, in the runoff); the rivals spread over
  all three routes in every split (6 of 9 in the first canyon, the rest straight on and on the mesa), all on the ground.
- Bughunt 14/14; shader checks clean on THE CROSSING, SPRINT, CANYON RUN, DRY RIVER.
- Frame cost at 15 s (the canyon): HIGH 5.80 vs SPRINT 5.63 ms; LOW 0.49 vs 0.71.
- The look: the fins rock with flat tops and cliffs (Gaussians read as sand dunes), ragged crests; the canyon's walls ~40°
  and the mesa's cliffs ~55° (at 30° sand slopes); strata in broad bands each its own red (thin bands every 11 m read as
  ruled lines); nothing of the near scatter on the walls, the fins or the salt; the mesa's top ±230 (at ±320 a plain).

## Checks (as before)

A full fixed-step race with every crash logged against its context, rivals on every route; bughunt in every mode;
frozen-frame cost on HIGH and LOW against SPRINT; a shader check on every biome; frozen frames on every route;
critics on art and on code and play; IDEAL, ROGUE and AI level from the solver (the solver keeps near the line: its
IDEAL takes the straight-on route each sector).

## Risks to watch

- **Wrecks in the canyon:** its walls are ground — the rivals' lanes there kept narrow.
- **Choosing at Mach 10:** the split must be readable ~2 s out (6 km): the fins' prows are the signal.
- **Readability:** three corridors and the line through only one of them — the gates at the junctions carry it; the
  minimap shows the line.
