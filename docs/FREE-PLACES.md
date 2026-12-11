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
- **Phase 2 (next):** the ruins (lostcity.ts layoutRuins from a stand-in of its line: outskirts, stelae, temples, the
  pyramids, the root gates), their clearings in the canopy, their collisions; then the limestone of the ruins' material.

