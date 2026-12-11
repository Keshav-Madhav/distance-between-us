# GIANTS (design, 2026-12-08)

VERDANT's new race, from the approved slate: "The redwood idea without the tether. A cathedral grove of trunks 10 m
wide and 120 m tall, with shafts of light through the haze. Fallen giants become ramps, and one hollow log is a
tunnel. You thread the trunks at Mach speed." Built like LOST CITY and CLOUD FOREST — a place, raced through.

At Mach 8–11 a craft covers 3 km a second and the camera's field of view widens to ~110°: a 10 m trunk 120 m tall is a
twig there. So the grove is built at the scale it has to have to read as giants at speed — trunks 22–45 m across and
220–330 m tall, their crowns a roof 180–300 m up — and the line runs through its nave.

## The run: a sprint, ~70 km, morning haze

| km | Section | What |
|---|---|---|
| 0–9 | THE MEADOW | VERDANT's open meadows in morning light; ahead a wall of forest rising higher than anything in the world. |
| 9–12 | THE EDGE | Into the grove: the light drops, the trunks rise out of the haze on both sides. |
| 12–21 | THE NAVE | A long aisle between the giants: a colonnade either side, the crowns high, shafts of sun slanting down onto ferns. |
| 21–37 | THE FALLEN | Fallen giants lying across the line at 22, 33 and 46 km: ramps — over each, ~3 s in the air down the nave. |
| 37–41 | THE DEEP GROVE | The oldest and biggest trunks, the haze thicker, the light in shafts. |
| 41–43 | THE HOLLOW | One giant lies along the line, hollow: through it, a tunnel of wood 240 m across with light at its far end. |
| 43–61 | THE DEEP GROVE | On among the oldest, the third fallen giant, out toward the light. |
| 61–70 | THE CLEARING | Out into a clearing full of light to the finish. |

## How it's built

- **The trunks** (src/giants.ts): a tapered column with a flared, buttressed foot and deep vertical bark furrows,
  red-brown, mossy at the foot; a redwood's crown — foliage in clumps up the top half to a narrow spire (broad flat
  masses read as umbrella acacias). A colonnade lines the nave both sides from ~430 m, a second rank behind, the grove
  thinning out to 2.4 km; within 650 m solid (`World.near`). No giants in the aisle: dodging one, the rivals' lanes
  widened to 280 m, into the colonnade — ten wrecks a race; with the colonnade at 300 m the field, swinging to ±300
  off the fallen giants, hit it. The rivals' lanes kept within ±110 m in the grove (`lanes`); nothing trackside nearer
  than 460 m the whole way (main.ts `inRuin`: the meadow's trees past the finish wrecked the field).
- **The fallen giants: ramps in the ground.** A log across the line is a ridge in `groundH` (JS and GLSL from the same
  list), the log mesh lying on it: its round top a crest that launches at Mach speed.
- **The hollow giant: a tunnel.** A 3/4 shell of wood over the line for 1.1 km (41.5–42.6 km), 240 m across inside,
  its shell a solid ring (`hollowNear`: its inner face from inside, its outer face from beside — one wall circle
  covering everything past the inner face pulled in and wrecked whoever flew beside the log), the rivals' lanes
  narrowed to ±50 m from 9 km before its mouth (the field's swing settles over kilometres at Mach 9); on the
  straightest stretch of the line (at 36.5 km, in a 7.8 km bend, the field cut the corner and slid along its outside);
  no river under it. Dark inside, light at its far end.
- **Light:** its own morning (`grove`), low enough for shafts; under the roof a third of the sun (`uSunK`, as CLOUD
  FOREST's cloud; the sun light too), the haze gold-green (fog by place); shafts of light as additive slanted beams
  turned to you about their axis (a pow of a hair under 0 at their edges was NaN — black blocks spread by the bloom),
  full sun on the floor where each lands (`uShaft`).
- **The floor:** under the trees, needle litter and ferns, sunlit patches where the shafts land (the ground shader
  under `#define GIANTS`).

## Checks (as before)

A full fixed-step race with every crash logged against its context; flights off every fallen giant; through the
hollow; bughunt in every mode; frozen-frame cost on HIGH and LOW against GREENWAY; a shader check on every biome;
frozen frames along the run; critics on art and on code and play; IDEAL, ROGUE and AI level from the solver.

## Risks to watch

- **Wrecks:** dense solid trunks at Mach 10 wreck the field (SULPHUR's chimneys: every 260–600 m, five of ten) — the
  nave wide and the giants in it spaced like a course's spires.
- **The tunnel:** a narrow solid tube at Mach 10 — its mouth must funnel, its walls glance (never stop) a craft.
- **Readability:** dark under the roof; the line, the gates and the rivals must read in the gloom.
- **Performance:** hundreds of giant trunks and crowns: instanced, culled, low-poly with the detail in the shader.

## Round 1 (critics, 2026-12-08)

Art critic: not delivered — a dirt boulevard through a park of stubby conifers under open sky: no roof, the haze
backwards (a low band from outside, muddy olive inside), no peak of scale, the fallen giants invisible, the hollow a
stone culvert, rock-like flat-shaded material, a ploughed-field floor. Code critic: the fallen giants launched half the
field (a sqrt ridge with a vertical foot), their meshes turned off their ridges, the hollow wrecked one or two a race
and was an invisible wall at any height in FREE ROAM and HUNT, trunks shattered like spires, the grove's floor, haze and
shade a band round the planet, ~4× GREENWAY's triangles. What changed:

- **The fallen giants** a berm H·e^(−u²) (r 85) with a dip 26 m deep 60 m past its crest (the course mounds' shape):
  ~80% of the field flies each, 2.5–3.7 s; their meshes built to that profile, square to it; at 15, 22.5 and 54 km
  (none lands its flights at the hollow's mouth).
- **The hollow** smooth, charred inside; its shell glances (`Obstacle.soft`: never a wreck — at 2° into it at Mach 9.6 a
  wall's limit wrecked whoever brushed it); gone with the course and over its top.
- **Trunks unbreakable** (`addFixed` `unbreakable`); redwood proportions (15–19× as tall as wide, tapering 0.3); smooth
  bark and foliage with a fill (`crustMat`); crowns at a quarter of their triangles; the grove 1.8 km deep.
- **The vault:** boughs from the first rank reaching in over the nave at 0.6 and 0.72 of their height, 280–460 m long —
  a roof with gaps of sky; off the minimap (drawn by the scene).
- **Titans** 0.9–1.4 km tall well off the line: the grove's mouth, the deep grove, the clearing.
- **Light:** the haze warm gold and only while you are in the grove; the shafts every ~1 km, half on the line, 60–140
  m wide, twice as strong; the floor, haze and shade by the grove's width and with the course on.
- **Measured:** 0 wrecks at default (2 at hard: a swing to −448 m, one past the hollow).
- **Still open:** the boughs' edges jagged; root plates and snapped tops for the fallen giants; a crack of sun in the
  hollow; the clearing ringed with giants; the near ground's ripples under the grove.

## Round 2 (critics, 2026-12-09/10)

Art critic: 5/10 (round 1 ~3) — the nave a real cathedral now, but the sun flashed the whole screen ~18 times a race,
the vault's sky slivers flickered like breaking glass, the fallen giants were clay ramps, the hollow a dome with a
mouse-hole, the nave's rivers bright blue with lily pads. Code critic: six HIGHs — the AI drifted (1.58×), the logs
never launched the IDEAL or ROGUE (one step past the crest landed it 30 m up), the hollow's walls wrecked you, the log
meshes stood 6–30 m over the ridges, the grove's sky floated in FREE ROAM, the grove 1.7× GREENWAY on a weak GPU.
What changed:

- **Flashes:** under the roof the sun's disc a tenth, the bloom down with uSunK (live: 19 → 3 flashes a race).
- **The roof:** a dark backing over the boughs (vaultBacking) with a few big ragged windows where the shafts come down
  and over each log (the top band's frame change halved). **Shafts:** soft open cones, faded as you pass their axis.
- **The hollow:** pale sapwood rims in growth rings, heartwood, an ember band, then char; its own faint glow; light
  pools inside the mouths. **Rivers** under the grove dark teal-brown, gold where a shaft lands, no lily pads.
- **The logs:** each laid on its ridge vertex by vertex (no more flying inside it); a moss crest; trunks running on
  beyond the ridges to a root plate and a snapped top; a beam on each crossing.
- **Floor** lit by a warm fill under the roof; **haze** thicker at eye level (no meadow between the trunks);
  **sections** where the set pieces are.
- **Play:** launches held over the crests (LAUNCH.crest); soft walls glance (no spin, a scrape); the grove's sky with
  the course only; the vault drawn within ~8 km; the shafts' ground light only under the roof.
- **Lines:** IDEAL **22.53 s** (flown now; was 21.53, never flying), ROGUE 22.08, AI −0.3 (NORMAL 35.68). Every racer
  flies all three logs; NORMAL, EASY, band on clean. Frame cost 1.69 → 1.60 ms HIGH, 0.48 → 0.42 LOW.
- **Still open:** the crowns as stacked pancakes and the titans as cairns, never seen from the line; the start and the
  clearing still GREENWAY's meadow; log 1's flight overflies log 2 at IDEAL pace and above; IMPOSSIBLE's weave and gate
  7; the remaining grove flicker (the colonnade at Mach 7); LOW's clump counts.

## Round 3 (art critic, 2026-12-11)

The user: "the giants looks very very very very weird". Art critic: 4/10 (round 2: 5) — the reason: round 2's dark backing
plane under the vault, 205–240 m up, below where the crowns start: from the line not one crown was seen, the trunks stumpy
columns holding up a flat slab, the boughs shelves, the openings over the logs skylights. Also toy-lollipop trees (one crown
mesh of stacked plates), one rank deep with white sky strobing between the trunks, the hollow a radial warp tunnel.

- **No ceiling:** the backing plane gone; inside the grove the sky is its canopy (world.ts sky, GIANTS) — gold haze at eye
  level, dark canopy from ~4° up, a ragged glow on the sun's side; the boughs at 0.78 and 0.9 of the height, 160–300 m.
- **Redwood crowns:** 18–21 lumps in whorls, smooth normals, per-lump shade and hue, four variants (one a dead spike top),
  from 0.40 of the height, 0.6 of it tall, 0.9–1.25 wide.
- **The hollow:** its inner wall uneven, the char in broad patches, the ember band ragged, smooth-shaded — no spokes.
- **GPU:** the trunks and crowns skip the refined close-up tier (16× the triangles, invisible at 400 m+): frozen HIGH frame
  2.61 → 2.36 ms at 12 s, 2.88 → 1.97 ms at 24 s, with the richer crowns.
- **Trunks (SHOULD 1, part):** 70% slender redwoods, 26–32 times as tall as wide (the heights kept; by a hash of the place,
  so the layout's random stream is unchanged), the rest the stout giants; the foot darkened where it meets the litter.
  The colonnade reads as a forest of mixed girth, not a row of identical pillars.
- **Still open:** roots, lean, trunk variants and bark (the rest of SHOULD 1), the logs from the line, shafts as light not searchlights,
  the meadow and clearing, the exit's blow-out, something of ordinary size for scale; the titans' candelabra tops.
