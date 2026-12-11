# The race places in their worlds' open maps (FREE ROAM, HUNT)

The user, 2026-12-11: "i fucking love cloud forest — are these areas similar to the mountains of the polar shelf,
explorable and existing in the actual map in free roam?" → all the new race places, one at a time, CLOUD FOREST first.

Until now each new race's place (CLOUD FOREST's ridge and cloud sea, LOST CITY, FLASH FLOOD's valley, BLACK ICE's lake,
EJECTA's volcano, …) existed only on its own page: its terrain and look are switched on by the course id (`CFOREST =
COURSE_ID === 'cloudforest'`). From another page of the same world, that ground is plain. POLAR SHELF's AVALANCHE massif
is the model: fixed in the world's frame (`MTN_AT`), once in each `REBASE` (288 km) of the wrap, on in FREE ROAM and HUNT
only (the races there were laid without it), landforms vetoed where it stands.

## How a place goes in
1. **Terrain:** the place's height terms (already one function per place, e.g. `cfAdd`·`cfSpan`) evaluated in the place's
   own frame — `<place>_AT`, through the wrap (`wrapNear` / `<place>LocalG`) — on the world's other pages, behind a
   runtime switch (`CFR.on` / `uCfFree`) set in FREE ROAM and HUNT. Rivers kept off it; landforms vetoed (`LAND_VETO`).
2. **Look:** the place's own materials, sky and effects, made region-local (by distance from the frame) instead of page-wide.
3. **Life:** the place's set pieces that make sense without a race (CLOUD FOREST's cloud sea, wisps and streamers; not the
   beacons).
4. **Cost:** off the region, one box test per pixel; measured on LOW (SwiftShader) on and off, as the massif was.

## CLOUD FOREST in MONSOON
- **Frame:** `CF_AT` = (96 km, −12 km): its ridge runs north from there, 96 km east of every MONSOON course's line.
- **Phase 1 (2026-12-11):** the ridge and its island peaks, rivers off it, landforms vetoed. UNDERSTORY's page: race
  ground flat, FREE ROAM ridge 1,057 m at its middle, a peak 2,234 m; CLOUD FOREST's own page unchanged.
- **Phase 2a/2b (2026-12-11):** the cloud — the slab's fog and sky by the camera's and the point's place in the region
  (CF_FREE_FNS: cfLocalG, cfCamL, cfRegW; identical on CLOUD FOREST's own page), and its sea: a second cfCloudSea on
  MONSOON's pages, in CLOUD FOREST's frame, faded at the region's edges, shown within 40 km of it once over the cloud.
  Flying UNDERSTORY's FREE ROAM over it: the heaped sea and the island peaks, under MONSOON's overcast.
- **Phase 3 (2026-12-11):** the forest's CLOUD FOREST rules in the region by a per-tree weight (the ridge's clearing, the
  elfin forest dwarfed and leaning in the cloud, the treeline at its top, the crowns out of the sea culled, moss on them);
  the ground's moss and moor and the peaks' strata (cfRegW, its own frame); a clear dawn sky over the region's cloud; the
  wisps and streamers in it (main.ts, by cfLocalPt). CLOUD FOREST's own page unchanged.
- **Cost (LOW, SwiftShader, UNDERSTORY FREE ROAM, interleaved medians of 6):** at the spawn, region on 278 ms against off
  281 (nothing); over the region's cloud 290 against 259 (+12% — its sea and fog on screen, as CLOUD FOREST's own page pays).
- **Open:** the region's sea reads warmer cream than on CLOUD FOREST's page (MONSOON's light and haze colour it); the far
  view of the region's cloud from the plain.
- **Phase 2 (planned):** the cloud — the slab's fog (terrain.ts cfDepth, by height 700–1,300 m) only in the region, the sea
  (world.ts cfCloudSea) round it, the wisps and streamers inside it; the moor and the elfin forest's dwarfing and treeline.
- **Then:** the other places, one at a time (LOST CITY, FLASH FLOOD's valley, THUNDERHEAD? (a storm is a page's sky), BLACK
  ICE's lake, EJECTA's volcano, SULPHUR SPRINGS, GIANTS' grove, THE CROSSING's mesas, DAWN BALLOONS' valley).

## LOST CITY in MONSOON
- **Frame:** `LC_AT` = (−96 km, −40 km) — CLOUD FOREST's mirror, 96 km west of the courses; the box x ±7 km, z −4…92 km in
  its frame (`LCR_BOX`), its line at x ≈ 0 as on its page.
- **Phase 1 (2026-12-11):** the ground — `lcH` (causeway over the sunk swamp, plazas, the pyramids' pads) in its frame
  (the GLSL now one function, `lcHG`, used by its own page too); the paving, the swamp's water, no trees or ferns on
  the stone or in the swamp (lcLocalG in the ground, canopy and scatter); rivers kept off the city's strip and landforms
  vetoed on it (`lcCoreK`: ±2.6 km of the line, its outskirts to its root gates). UNDERSTORY's FREE ROAM against LOST
  CITY's own page, matched views: causeway, swamp, plazas and forecourt read the same; its own page unchanged; no errors.
- **Open:** on FLASH FLOOD's page the region's swamp shows no water (its water block is the flood's).
- **Phase 2 (2026-12-11):** the ruins — `layoutRuins` from `openLine(LOST_CITY)` (course.ts: the constructor's own
  resampling without its meshes or `setMounds`; on its page identical to the course's line, 2,681 points, start, finish
  and tangents exact) offset to `LC_AT`, on the region's ground; built the first time the region comes on (no boot cost
  on the other pages; the rock material's program is shared, so no compile); shown, cleared from the canopy
  (`RuinClearings` → `uClr`, `lcClear`) and solid (`world.ruinsNear`) while it is on; their limestone courses by place in
  the patched material (`lcIn`). Matched views on UNDERSTORY's FREE ROAM against LOST CITY's page: the pyramids, the
  stelae avenue, the head, the temples the same; a collision query at the great pyramid answers on both.
- **Different on purpose:** between the plazas the region's forest comes up to the way's paving; on the race's page the
  corridor (±~200 m, the track texture) is cleared for the field — a racing clearance, not the city.


## FLASH FLOOD in MONSOON
- **Frame:** `FF_AT` = (−48 km, −10 km): between the courses (their lines span x −8.5…8.4 km) and LOST CITY (−103…−89 km);
  the box x ±6 km, z −32…135 km in its frame (the valley's whole span, faded at both ends by `floodSpan`).
- **Phase 1 (2026-12-11):** the valley (`ffH` / `ffHG` — the GLSL block now one function, its own page calls it) in its
  frame; its water held at the race's 35 s (`FF_T`, the title's moment: two thirds of the floor under it) — one water
  pass for every source on a page (the page's own, LOST CITY's swamp, this), FLASH FLOOD's silt look by place (the
  analytic reflection: the mirror pass stays its page's); the floor open to the forest walls (±~700 m), no ferns in the
  water, MONSOON's rivers kept off it, landforms vetoed (±1.6 km). UNDERSTORY's FREE ROAM: a broad flooded valley
  between its forest walls; no errors.
- **Its own page in FREE ROAM** (unchanged, noted): the race's clearing (the track texture) and its race-time water are
  off outside a race, so its valley there is forested with only the channel wet.
- **Not brought:** its downpour and darker sky (the page's weather), the mirror pass, the floating debris (floodprops),
  the water's drag in FREE ROAM (LOST CITY's swamp neither).

## BLACK ICE in POLAR SHELF
- **Frame:** `BI_AT` = (−60 km, −30 km): west of the ice courses (their lines span x −15…14 km; BLUE HOLLOW's gorge near
  them) — AVALANCHE's massif stands 60–96 km east. The box x ±11 km, z 0…72 km in its frame.
- **Phase 1 (2026-12-11):** the lake, the narrows' banks and the pressure ridges (`biH` / `biHG`, its page's GLSL block now
  one function) in its frame; the ice — its page's whole block, run on the lake's own coordinates (`biP`) — with no
  storm, no cracks and no mirror pass: a steady glow in place of the storm's light (`uBiStorm`, `uBiAur` constants), so
  its bubbles and old cracks show; nothing on the ice (scatter), no river over it, landforms vetoed to the shores' edge
  + 1 km. FROSTLINE's FREE ROAM: a dark ice mirror under the polar aurora, the ridge's plates a band across it, the
  narrows' snowy banks; bubbles at 3 m; no errors (a first build missed `gCorK`, the storm's corona share — declared).
- **Not brought:** its night and storm (the page's sky), the race's cracks, the mirror pass, the slabs heaped on the
  ridges and the islets (blackice.ts) — phase 2 if wanted.

## CINDER, VERDANT and RED MESA (2026-12-11, terrain and ground look)
Every course of these worlds stays within x ±19 km (RE-ENTRY's line runs 284 km of z, at x ≈ 0); each place's frame is
put well clear of them. Same switch as the others (FREE ROAM, HUNT), its height function shared with its own page (the
GLSL blocks now one function each: `ejHG`, `suHG`, `bvHG`, `crHG`), landforms vetoed where it stands. Checked from a host
page's FREE ROAM against the place's own page, matched views, no errors:
- **EJECTA's volcano** (`EJ_AT` (60 km, 0); the cone at its frame's (0, −24 km)): the 5 km cone and its crater; the world's
  lava rivers cross it as on its page (its flank flows). Not brought: its eruption, plume and ash dusk (race-driven).
- **SULPHUR SPRINGS' basin** (`SU_AT` (−80 km, −40 km)): the rim, the stair, the floor, the acid lakes (`gSuDepth` from its
  height function), the colour block run on the basin's coordinates (`suP`; off it the basin's radius is huge, so it is
  all off with no branch), the lakes' water, steam lying on the floor (SKY's copy), no props in it. In CINDER's ember
  light its colours run orange. Not brought: the chimneys and their steam columns (fumarole.ts).
- **DAWN BALLOONS' valley** (`BV_AT` (−70 km, −20 km)): the floor, the walls, the climb to the ridge; its page's river rule;
  landforms vetoed over the floor and walls (a 600 m dome stood on its meadow). Not brought: its dawn, shadow, mist and
  balloons.
- **THE CROSSING's routes** (`CR_AT` (−60 km, −30 km)): the canyon, mesa top and salt pan splits with their fins and
  sandstone, the pan's mirage (`crP`). Matches its page closely.

## GIANTS in VERDANT (2026-12-11)
- **Frame:** `GI_AT` = (70 km, −30 km), on every VERDANT page its own included — on its own page its FREE ROAM has
  WHITEWATER's gorge over the grove's first 13 km (the world's gorge stands in every VERDANT page's open world), so its
  own grove stays with its race and the one you explore is this copy, one place in the world for all its pages.
- **What:** the fallen giants' ridges (`giLogs` in its frame), and the grove itself — main.ts `buildGrove(o, own, sky,
  naveG, seed)`, its page's whole build at a frame offset: the trunks (solid near the line), the decor trunks, the
  crowns, the vault's boughs (culled past ~8 km), the fallen giants and their ends, the hollow (its walls through the
  near hook, `hollowNear(…, org)`, chained after DAWN BALLOONS' own). Built the first time the region comes on.
- **World:** shapes can belong to a place's own group (`placeGroup`, `addFixed … own`, `addDecor … own`): drawn, solid
  and LOD-updated while that group is shown. (The static sets were updated only while the course's group was — in FREE
  ROAM a place's sets were never placed: only the boughs, a scene child, showed at first.)
- **Not brought:** the shafts, the canopy sky and the grove's haze (GIANTS-only shaders): under VERDANT's own sky.
- Checked from RIVER RUN's and GIANTS' own FREE ROAM: the nave of giant trunks, the hollow's mouth, the grove from
  above; GIANTS' race frames unchanged; no errors.
