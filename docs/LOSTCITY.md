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
| 44–56 | THE GREAT PYRAMID | Seen from the plazas long before: 120 m of stepped stone. You climb its stair face (a smooth 12% ramp, painted as steps), cross its temple-topped summit (flat, 300 m) and drop off the far side (a cliff): 3–4 s in the air over the city, landing on the ceremonial way below. |
| 56–70 | THE ROOT GATES | Three giant gateways across the line, their stone wrapped and split by fig roots. Each is a checkpoint you fly through: wide, 300 m between its pillars, but you must line up. |
| 70–84 | THE WAY OUT | Back into the forest down terraces, the city behind you. |

## How it's built (reusing what THUNDERHEAD and FLASH FLOOD proved)

- **The ground: course terms in `groundH`**, JS and GLSL from the same constants on its page only (as FLASH
  FLOOD's valley):
  - the causeway, a raised strip along its stretch;
  - the plazas, flattened and paved;
  - the plaza stairs, smooth ramps;
  - the pyramid: a smooth ramp up the stair face to the flat summit, then the drop.

  Every face the line crosses is a gentle ramp in the physics. The steps are only painted.
- **The ruins: one instanced mesh per kind** (walls, stelae, temples, heads, the gateways, the pyramid's summit
  temple). They are built with forest.ts's `Mesh` from boxes and cylinders, with the jungle's own landform
  material: limestone streaked dark with wet and furred with moss (`ROCK`), roots as `BARK`, creepers as `LEAF`.
- **Collisions** through a `World.near` hook, as the storm trees use: walls as rows of circles, and pillars,
  stelae and temples as circles. Everything stands outside the racing corridor except the gateways' pillars.
- **AI:**
  - the gateways' pillars go in `course.rocks`, so the AI threads them;
  - the AI sees the pyramid as a jump: it lines up before the lip (as on AVALANCHE's serac steps) and flies
    hands-off;
  - the causeway's edges get the dry-lane treatment, the cost of the water below.
- **Checks (as before):**
  - a full fixed-step race with every crash logged against its context;
  - bughunt in every mode;
  - frozen-frame cost on HIGH and LOW against MISTRIVER;
  - live captures;
  - critics on art and on code and play;
  - IDEAL, ROGUE and AI level from the solver.

## Risks to watch

- **Mach 6 and stone edges:**
  - every height change the line crosses must be ramp-gentle (the FLASH FLOOD channel lesson: 5% banks
    launched the field);
  - the pyramid's drop must land on flat ground well clear of anything solid;
  - no ruin may stand where a bend's drift carries the field (the THUNDERHEAD lesson: test with the AI, not
    by eye).
- **Scale:** at Mach 6 a 20 m temple is a blink. The ruins must be big (temples 40–80 m, the pyramid 120 m,
  the gateways 300 m wide and 120 m tall) to read at speed.
- **Determinism:** nothing random outside the course's seed. The ruins are laid out from the course alone, so
  the race, the view and the solver all see the same city.
