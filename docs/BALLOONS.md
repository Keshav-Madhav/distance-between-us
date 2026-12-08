# DAWN BALLOONS (design, 2026-12-08)

VERDANT's new race, from the approved slate: "A valley at sunrise, full of hot-air balloons lifting out of the mist.
The course weaves through the drifting field, low across the meadows, then rises through the flight as the sun clears
the ridge." A place and something happening in it (the balloons going up on the race clock), driven normally.

At Mach 8–11 a craft covers ~3 km a second under a field of view widened to ~110°: a real balloon (~25 m) would be a
speck. So the balloons are built at the scale they must have to read — envelopes 60–110 m tall — and there are a few
hundred of them, the near ones low over the line at the start and rising through the race.

## The run: a sprint, ~65 km, sunrise

| km | Section | What |
|---|---|---|
| 0–12 | THE VALLEY FLOOR | A long valley floor in the ridge's shadow, mist lying on the meadows; balloons standing in it, burners glowing, envelopes swelling, the first lifting. |
| 12–30 | THE LAUNCH FIELD | Low across the meadows through the field of balloons just off the ground — baskets at your height, envelopes over you; weave them. |
| 30–45 | THE DRIFT | The valley widening, the balloons risen to a few hundred metres, drifting; the mist thinning, gold where the light reaches it. |
| 45–60 | THE CLIMB | Up the valley's head toward the ridge — you rise through the flight, the balloons now beside and below you. |
| 60–65 | THE RIDGE | Over the ridge as the sun clears it: the valley below full of balloons in the light. |

## How it's built

- **The valley: a course term in `groundH`** (terrain.ts, JS and GLSL from the same constants): a broad floor along the
  line with walls either side, and at its head a long climb to a ridge crest near the finish.
- **The balloons** (src/balloons.ts): an envelope (a teardrop of gores, striped and patterned in vertex colours from a
  palette of bright dyes), a basket on lines, a burner's flame and glow. Each has a launch time and a rise rate on the
  race clock, and a slow drift — where it is is a function of the race clock, so savestates, replays and the solver
  agree. Instanced; the field's light at dawn on them (lit side gold, shade cool).
- **Where they are:** ~420 over the line and across the valley, up already as the field comes — their baskets 90 m
  and more over the line, so you race under them, higher the further along (only beside and far off, ~250 were specks
  on the horizon, dark against the dawn; lower than 90 m, one passing over the lens was smeared into a bar by the speed
  blur). ~15 standing on the meadows beside the line through THE LAUNCH FIELD, 420–650 m off it, lifting as the field
  comes: solid till their baskets are ~9 m up (`balloonsNear`), in the AI's rocks till then (race.ts). (At 150–450 m the
  rivals flew into one and six piled up behind it.) Each glows its own dye (the dawn through the fabric, the burners):
  against the low sun, unlit, they were dark shapes.
- **The light:** sunrise from behind the ridge ahead — the valley floor in its shadow (a fraction of the sun by where
  you are, as GIANTS' roof), the light reaching further down the valley as you climb; the mist on the floor lit gold
  at its top.
- **The mist:** a layer lying on the valley floor (fog by height over the floor), thinning through the race. The floor in
  the shade takes the bright sky's light (with a third of the sun and nothing else it read as asphalt).
- **Measured:** 0 wrecks (default); bughunt 14/14; frame cost +0.2 ms on HIGH vs GREENWAY, LOW the same.

## Checks (as before)

A full fixed-step race with every crash logged; the balloons' hits; bughunt in every mode; frozen-frame cost on HIGH
and LOW against GREENWAY; shader checks on every biome; frozen frames; critics on art and code/play; IDEAL, ROGUE and
AI level from the solver.

## Risks to watch

- **Wrecks:** solid balloons at Mach 10 wreck like spires — keep them sparse, never near gates or pads.
- **Performance:** hundreds of envelopes: instanced, low-poly, culled by distance; the burner flames a few sprites.
- **Readability:** many bright colours — the gates, the line and the rivals must still read through them.
