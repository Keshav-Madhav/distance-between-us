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

## Round 1 (critics, 2026-12-08)

Art critic (4/10): no sunrise arc — the sun in view from the grid, its glare over the balloons and gates, the valley one
camera-wide dimming; the lower half of every frame asphalt; the balloons flat pastel stickers (faceted, no glow, a black
basket jammed on the mouth, no burner); the mist a ruler-straight stripe; on the climb every balloon far overhead, no
crest, the finish walled in. Code critic: standing balloons solid in FREE ROAM and HUNT at any height (invisible
pillars), burners strobing every frame, the valley a plateau round the planet (no x limit), its shade and mist by z
alone, nothing to weave, the AI's balloon rocks a step stale after a restore. What changed:

- **The valley a valley:** past its walls' crest the land falls back to the plain; the floor narrows up the head
  (1.7 → 1 km); the climb steeper (48–58 km, 430 m); the walls fall away over 54–60.5 km so the crest is open; past it the
  ground falls 150 m. No rivers up the walls or on the line up the climb.
- **The ridge's shadow by place** (`bvShadeH`, `bvLitK`, JS and GLSL): the walls' tops lit from the grid, the light coming
  down them as the race goes, the floor in the sun from ~54 km — the ground, the mist and every balloon by where it is,
  the craft by where the camera is. The sun behind the ridge till you top its shadow (a gold crown where it will rise).
- **The meadow:** the worn line flattened pale grass, a dew sheen in the shade, the low sun on the blades in the light; the
  shade's fill green-cool (the lilac sky alone turned it grey). A deeper blue overhead, fewer clouds.
- **The balloons:** smooth envelopes (normals of the surface of revolution, 18 rows), two dyes and a pattern each (gores,
  crown and band, stripes, zigzag — the gores' contrast fading far off), the low sun through the fabric from behind,
  the burner's glow in the throat; a gap with cables, the basket in wicker, the flame in the gap (each its own blasts,
  seeded by its instance, fogged, dim far off). Saturated dyes (crimson and gold; white rare).
- **Where they are:** eight on the meadows at the grid, some lifting in the count; pairs either side of the line through
  the launch field (the line threads between two envelopes); flights of 6–14 on a rising diagonal; up the climb by
  height over the plain; past the crest a flight of 40 in the light.
- **Solid only racing** (`balloonsNear`: the course on and a race run, and only below the envelope's top); the AI's
  balloon rocks synced at the top of each step; off a race the balloons on a slow clock of their own (they rise and
  settle over ~26 minutes; at time × 0.3 the valley emptied in four).
- **The mist** in banks, its top rising and falling 60–170 m, only in the valley, never thick on the line close by.

## Round 2 (critics, 2026-12-10)

Art critic: 5.5/10 (HIGH 5, LOW 6.5; round 1 ~4) — the balloons proper now (smooth envelopes, patterns, cables,
flights), the sun hidden till the light arrives; but on HIGH one shader term blew the envelopes near the sun into white
blobs and sparkled every distant flight, half of every frame a flat dark meadow, the climax a thin row on the horizon,
the line on water. Code critic: nothing HIGH — AI, lines, determinism, frame cost all pass; IMPOSSIBLE missed gate 10,
nothing to weave, a standing balloon wrecking you 40 m from its centre. What changed:

- **The envelopes' seam term clamped** (vU past 0–1, its sixth power far past 1): no blobs, no sparkles on HIGH.
- **The meadow:** brighter dewy shade (fill 1.1, dew 0.22), the worn line a pale flattened green; in the sun fresh
  green, glowing backlit toward the sun ahead.
- **No rivers along the line** from the grid to the crest (the grid stood on a river, ~3 km of reed lake).
- **The climax:** 50 balloons up the climb beside you (52–60 km, 250–900 m out) — you rise past them; the payoff past
  the crest 64, baskets 20–110 m over the plain, below the crest's eye line.
- **Play:** balloons collide by height as drawn (basket, cables, the envelope's profile); every other launch-field pair
  in to 230–300 m (something to weave — under the envelopes, between the baskets); the fast bend's gates wider;
  IMPOSSIBLE's glances held to the first hit's heading (game-wide).
- **Lines:** IDEAL **19.65 s**, ROGUE 19.53, AI −0.29 (NORMAL 32.20, 1.64×). Field clean; IMPOSSIBLE 2 misses. Frame cost
  2.48 → 2.06 ms HIGH, 0.59 → 0.49 LOW.
- **Still open:** a far ridge for the sun to clear (the disc fades in at a flat horizon); balloons lifting at the grid
  in the count; the burner's glow inside the envelope; near mist wisps; the middle (19–30 km) thin.
