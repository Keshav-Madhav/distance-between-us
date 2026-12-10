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

## Round 1 (critics, 2026-12-08)

Art critic (4/10): the layout works — the field on all three ways every split, the junction gates read — but it was the
plan, not the place: the three routes alike (a flat floor between two ruled ramps), the split unseen till 1 km out (the
prows sand dunes), the mesa boxed in by taller fins with no view, the canyon a broad V below CANYON RUN, the pan with no
polygons or mirage (salt painted on the fins' tops), racing into a high sun, LOW aliasing. Code critic: places and gaps
wrong at every junction (progress by passed × mean gate spacing — the gates are 4–20 km apart), rivals lagging their route
350–550 m through every parting (~11 junction gates missed a race, up the canyon's walls), everything cutting the line's
bends ~150 m (the autopilot down the mesa's cliff), side routes never faster, every rival's routes its grid slot's,
tall pillars on the side routes' floors, the bughunt's TRIAL and DUEL never run. What changed:

- **The land:** prows — cliff-nosed wedges 2.6 km into each split, their tips ~45% taller and ~190 m across (narrower
  than the far ground's cells, drawn as nothing); walls that wander (alcoves, buttresses); the canyon −150 m in three
  benches ~60°, the mesa's top ±150 with a caprock lip, the fins beside a mesa a third as tall (its own cliffs are the
  wall); the floors sink and rise only once the routes have finished parting (3.8–7.8 km in: led by the rivals'
  anticipation, the mesa's lip came in under them as it rose).
- **The look:** RED MESA's own sandstone (CANYON RUN's and the mesas') on every wall and fin; the canyon's floor a dry wash
  in the shade of its sun-side wall; the mesa buff slickrock, thin staggered joints, a pale lip; the pan the dry beds'
  cracked clay whitened, a mirage far off at a grazing angle; each route's look from the junction, the nearest route's
  only, never on a fin; the sun behind and to the right.
- **The race:** progress by each gate's real distance; the rivals' route looked up a third of a second ahead, no burner
  while it swings or far off it; the short look-ahead (LAST TRAIN's) and your autopilot inside the straight-on route;
  three rivals to each way every split, each on a different way each time; two pads on each side route; each split named
  ~2 s before it, its three ways in order; nothing tall on the routes' floors; a longer runoff (past the line's end the
  field met the desert's landforms).
- **Measured:** no flights; no wrecks in the race; 3/3/3 on every split; bughunt with TRIAL (1 racer) and DUEL (2) really
  run; frame cost HIGH 3.06 vs SPRINT 3.34 ms, LOW 0.45 vs 0.53.

## Round 2 (critics, 2026-12-10)

Art critic: 6/10 (round 1: 4) — the canyon a benched sandstone canyon now, the pan a salt flat, the light fixed; but the
mesa still no view and a runway grid that strobed, one prow at splits 1 and 2 and none at split 3, pylon boxes and
pillars in the side routes' path, the HUD washed out on the salt. Code critic: places by real distance, junctions
nearly never missed, no wrecks, lines exact — but the grid decided the race (routes fixed by slot, side routes costing
the AI 0.7–2 s, the same three rivals winning at every level, DUEL's rival on three side routes), repaired rivals unable
to get back, walls/fins/prows without collision. What changed:

- **Prows** exempt from the mesa's 0.3 fin height, tips ×1.8 — six at the splits and merges.
- **No pylons** where the routes part; **tall scatter** 320 m clear of every route (crRouteDG).
- **The mesa's deck** warm slickrock, cross-bedded, wavy joints along, sparse irregular cracks across (no strobe).
- **HUD** backed dark (paleworld); long section titles smaller (the splits' banners covered the minimap).
- **The field:** routes drawn each race (routeRot); rivals narrowed onto their side route's pads (41 pads hit at NORMAL,
  was 19); the burner cut only on a hard turn; DUEL's rival straight on; repairs onto your own route; a rival ~450 m
  off its route put back on it.
- **Lines** unchanged (IDEAL 25.13, ROGUE 24.97); AI −0.25 (NORMAL 41.50, 1.65×; the scan monotone, its winners
  varied). Field clean at NORMAL and band on; IMPOSSIBLE 1 miss.
- **Still open:** soft walls on the routes' walls, fins and prows (with per-route bounds for the solver: the IDEAL rides
  105 m up split 2's canyon wall, worth ≤ 0.07 s); the mesa's overlook (a window in the fin, the pads at the lip); the
  route beacons fanning from each junction; the canyon's shade walls; the mirage.
