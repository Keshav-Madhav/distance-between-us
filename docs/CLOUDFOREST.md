# CLOUD FOREST (design, 2026-12-08)

MONSOON's sixth race, from the approved slate. From the river floor up a ridge into the cloud: moss-hung trees looming
out of the white, in and out of the fog, and out of its top into sunrise, the cloud sea below to the horizon, peaks
standing out of it as islands. As with THUNDERHEAD, FLASH FLOOD and LOST CITY it is built around a place and something
happening in it, driven normally.

## The run: a point-to-point climb, ~80 km, dawn

| km | Section | What |
|---|---|---|
| 0–12 | THE RIVER FLOOR | The misty valley floor under the cloud's base: dim, grey-green, the forest close. |
| 13–35 | THE SPUR | The line climbs onto a spur: the ground rises in long ramps and benches, the valleys fall away to either side, the cloud's base (700 m) overhead coming down to meet you. |
| 35–46 | INTO THE CLOUD | Into the cloud: the white closes in, a few hundred metres of sight; the trees loom out of it and are gone; the gates' light is the line. |
| 46–58 | THE MOSS FOREST | Inside it, near its top: dwarfed, gnarled trees hung with moss; the fog thins and thickens in waves — glimpses of sky, then white again. |
| 58–68 | THE BREAK | Out of the cloud's top (1,300 m) into the sunrise, off a jump: the cloud sea to the horizon, gold where the low sun catches it, other peaks standing out of it. |
| 68–80 | THE SUMMIT RIDGE | Up the ridge's last steep ramps above the cloud — the sea falling away below, a second jump — to the finish on the summit (~2,300 m), the sun ahead. |

## How it's built

- **The ridge: a course term in `groundH`** (terrain.ts `CF`), JS and GLSL from the same constants: the line's height
  `R(z)` — six smooth ramps of 230 m over 6 km up to the cloud's top, three of 320 m over 7 km above it (≤ 6.9%; the
  hover only lets go where the grade changes ~5% inside 40 m, so these never launch: two placed jumps do, at the break
  and on the summit ridge). Across it a top ±550 m (narrowing to ±400 over the summit ridge), crowned over the cloud
  (k·d², 40 m at 400 m), then concave flanks — 60% off the top's edge, easing to the plain. A flat top hid the cloud
  sea from a camera 10 m over it (its edge covered everything more than 1.4° under the horizon); crowned, the ground
  curves away and the sea shows from ~6° down. Peaks off the line (1.8–3.2 km) stand out of the cloud. All over the
  span z −20…135 km only (FLASH FLOOD's rule).
- **The cloud: a slab 700–1,300 m.** Its fog is the optical depth of each view ray inside it (terrain.ts `cfDepth`,
  `applyFog` and the sky's own ray): inside, a few hundred metres of sight, thinning and thickening in waves through
  the moss forest; from above, the ground under it goes white; from below, the sky above goes grey. Its top a sheet
  (world.ts's cloud deck at 1,300 m, near-total cover, billowing, gold on its sun side and lilac in its hollows). Not on
  the minimap.
- **The light: sunrise** (terrain.ts `sunrise`), the sun ~9° up, ahead of the line. Under the cloud its direct light is
  shut out — `uSunK` (ground and canopy shaders) and the scene's sun light, by the camera's height against the slab:
  a fifth under it, full over it. The sky over the cloud: a clear dawn, a few high clouds and cirrus, gold.
- **The forest by height:** the canopy dwarfs as the ridge climbs (half height by the cloud's top — an elfin forest)
  and stops at the treeline, the cloud's top: past it the flanks are bare and the sea shows below (crowns there hid
  everything under the horizon). Nothing tall on the ridge's top (terrain.ts `cfTop`: canopy, landforms, track-lining
  trees, clutter, boulders).
- **The field's corridor, measured** (fixed-step races, default and hard+boost): 0 wrecks, the widest swing ~310 m —
  inside the ±400 m top.

## Risks to watch

- **Mach 6–11 and the grade:** a crest sharper than ~5% in 40 m launches the field; the ramps must stay smooth. Benches
  long enough that the field is settled before the next ramp.
- **Fog and the field:** in the cloud the rivals and the line must stay readable — gates' light, rivals' glow and
  ribbons have to cut through it (the fog on them is the same slab fog).
- **Performance:** the slab fog is a few multiplies per fragment; the cloud-top sheet one more transparent layer.
- **Shared GLSL:** every new term behind a define and shader-checked on every biome.

## Round 1 (critics, 2026-12-08)

Art critic: the pitch not delivered — the break came ~6 km early, mid-ramp, not off the jump; nothing loomed in the
cloud; the sea a flat lake with low brown domes; puddles and rivers over the summit; the ground asphalt under the
cloud. Code critic: the crown sank the whole plain and left cliffs round the peaks, shadows inverted under the cloud,
the moss wiping the worn line, gold fog under an overcast, trunks dark on the white, the ranges through the cloud,
reflections always overcast, the map fogged. What changed:

- **THE BREAK, rebuilt.** Six ramps of 209 m to a bench ~35 m under the cloud's top, its lip the race's first jump;
  past it a col 70 m deep, full of cloud; the summit ridge's foot rising out of it beyond — steep where you are in the
  air, gentle where you come down (at Mach 10 a landing on rising ground costs speed by its grade: on a 5% face the
  full 6%). Over the bench the cloud swells (terrain.ts `cfLipK`: its top ~70 m higher, three times as thick, by the
  camera's place), so you are in solid white until the lip and out into the sun as you leave it. Measured (fixed-step):
  1.4–1.6 s in the air, 105–125 m over the col, landing 20–50 m over the cloud's top, 0.5–5% speed. The second jump
  the same way over a 40 m notch on the summit ridge: 1.6–1.9 s. Then the last steep pitch to a crest at the finish,
  the ground falling away past it.
- **Jumps that launch at Mach 10.** A launch whose step ended 0–30 m past a round crest was caught by the hover on the
  next step (the craft is held to 1.2 m on a steep face, under its 3.1 m ride) — half the field rode over the second
  jump. Sharper mounds (`rampH` 1.35, `rampR` 0.86) and a dip just past each crest (course.ts `jumpDrop`) make each
  crest a lip: 5 of 6 launch. (Not in the player's physics: that would move every course's solved lines.)
- **The ridge's terms** (`cfAdd`, JS and GLSL): the crown fades down the flanks with the ridge (it was taken off the
  whole plain); the peaks steep and ridged — H·e^(−2ρ·f(θ)), spurs and gullies, faded out by 3 radii (no cliff there);
  no rivers on the ridge or up the peaks (`cfRiverK`; MONSOON's took the forest branch of `riverAt`).
- **Under the cloud the light is the overcast's:** the sky (haze, valley mist, skylight) its grey underside by the
  camera's height; every sun term × the sun's share (`SUNK`: the bounce in shadow too, glints, pebbles), what the sun
  loses partly given back by the cloud's own light at the ground's height. Over it, the sea's light thrown back up on
  the moor. The sun 32° off the line (it sat on the last gates and the finish).
- **The cloud:** density 1/340 (was 1/230); the far ranges fogged through it; trunk mist before the fog; the sky's
  level-ray band and the slab's depth smooth at its edges; the deck replaced by **the cloud sea** (world.ts
  `cfCloudSea`): a grid round the camera, billows and cumulus heaps away from the ridge, gold on their sun side and
  lilac in their shade, a soft shore where it laps the ground, drawn once you are out of the top.
- **The forest in the cloud:** the canopy's clearing ±330 m in the slab (it was ±550: nothing showed), the crowns
  squat a few metres up, wide, the trunks leaning; at the treeline each tree whole or gone.
- **The moor:** tawny tussock and lit moss (the worn line now over it, pale), no ferns or bushes past the treeline, no
  puddles over the cloud (the shader's noise runs above the JS twin: "1 in 50" was a third of the moor).
- **Reflections:** a second environment map from over the cloud, swapped as the camera crosses its top. **The map:**
  every patched material takes `uMapView` (and the sun's share), so it is drawn clear.

## Round 2 (critics, 2026-12-09)

Art critic: 5/10 — the break itself works (solid white at the lip, the sky opening as you leave the ground), the overcast
honest; but the cloud stretch empty, the sea at the break a blank cream floor, the summit a desert (sand-rippled tan dune,
tan pyramids), the reveal spent in the moss forest, rivals unreadable in the white. Code critic: everything clean at every
level — but the jumps optional (7 of 20 launched at NORMAL, none 120 m or more off the line; the solved lines skipped
them: round 1's fix never worked), gate 12 missed by 6 of 9 at IMPOSSIBLE, the glow's strength not the fog's. What changed:

- **The jumps:** each a level crest across the corridor, seven mounds a radius apart (CourseDef `jumpRow`); just launched,
  the crest under you lands you only at the hull's floor (player.ts `LAUNCH`, CourseDef `sureLaunch` — CLOUD FOREST only:
  elsewhere it would move every solved line). Every racer launches both jumps at NORMAL (1.5–1.95 s, 80–126 m up), the
  winner 38.75 s, 0 wrecks or misses. Re-solved: IDEAL 23.77 s, ROGUE 23.18 s (both jumps), AI −0.27 (winner 39.07).
- **Gate 12** (in the first jump's flight, where the line turns) 420 m half (CourseDef `wideGates`): IMPOSSIBLE misses 9 → 5.
- **In the white:** snags 35–55 m leaning in over the corridor (src/cfsnags.ts) — moss crowns and streamers, looming
  silhouettes; ~300 wisps streaming past, thickest in the waves; the canopy's clearing ±290 m; rivals a soft blob of
  their own colour (normal-blended, as strong as the shader's own fog on them, 12 m toward the eye); amber edge beacons
  with a strobe running on toward the next gate (billboards: as point sprites they were never seen).
- **The reveal kept for the break:** inside the slab, rays looking up take its full depth and more near its top.
- **The sea:** its top ~60 m lower past the lip (you fly out over it); low billows near the line, full over the col; a
  hard gold/lilac terminator, long self-shadows from the 9° sun, turrets, a 25 m broken shore; clear air over the cloud.
- **Over the cloud:** an olive and tawny moor, lichen-grey tors, no sand ripples; the island peaks grey-green rock in strata
  with dark forest skirts into the sea. The sun ~48° off +z (at 30° it sat on the last gates and the finish).
- **Under it:** the ceiling's bellies (darken only: bright seams lit the puddles in reflection), a fine octave near the base;
  a wet clay track; more of the overcast's light; no puddles near the top.
- **Still open:** moss cushions, tree ferns and logs on the corridor floor; the spur's flanks (see down into the valleys);
  the treeline fringe; the near sea at the lip still hazy; karst pinnacles; the FREE ROAM sea's rim; the post-finish
  hitch while the next course boots (generic).

## Round 3 (critics, 2026-12-10)

Art critic: 5.5/10 (round 2: 5). The moss forest no longer gives away the sky, and rivals read in the white. But the sky
blinked mid-jump, the ground in the cloud was cut into hard-edged blocks, the sea was still a cream floor and the white
still empty. Code critic: no H. At Mach 13 and up the jumps could be ridden over (the IDEAL skipped jump 1), gate 15 was
the new gate 12, it rained over the cloud, and the doubled sand wisps overflowed the pool. What changed:

- **The "fog blocks" and stacked bands:** the cloud wisps. Their quads were never faded to nothing at the edges (~7% left,
  more in the corners), and a few hundred overlapping drew straight edges. Their box, which moves with the camera, was
  150 m tall, so where the ground fell under its floor the layer ended in a line. Found by hiding the scene's meshes in
  halves. Now:
  - each wisp fades to nothing inside its quad;
  - the box is 500 m tall and faded toward every face;
  - the wisps fade out as the camera leaves the cloud's top, and over ~180 m under it.
  - The slab's base and top are also ragged (±~25 m by place) and soft (~60 m smooth min and max). The ground streaks from
    the speed-feel work are kept near only (within ~140 m): farther out their slow change along the way also banded.
- **The sky blink:** the sea is kept 30 m under the camera within ~900 m (a smooth minimum) and faded above it. Its full
  billows over the col reached the airborne camera.
- **The sea:** billows 38 m near the line, the lumps' slope ×2.2 in the light, and a harder terminator.
- **The white:**
  - beacons every ~120 m at 0.85 of the gate's half, 3× the size within ~250 m;
  - wisps lower, 3:1, darker than the fog low down and lighter near the top;
  - every third snag a 75–95 m giant leaning 37–45°.
- **In the cloud:** no sand wisps (grey discs on the lens), and the edge blur ×0.6. No tips in a race's last 6 km.
- **The wear mask:** square texels where a course is narrow enough. CLOUD FOREST's were 40 m across.
- **The jumps:** on sure-launch courses the crest within the next step counts too.
  - The field launches both jumps at every level, IMPOSSIBLE included (it was 6–7 of 10).
  - Re-solved: IDEAL 23.68 s (both jumps), ROGUE 23.15 s.
  - LOST CITY, the other sure-launch course: unchanged (23.72 / 23.43).
- **Gate 15** is 420 m wide: IMPOSSIBLE's misses went from 6 to 1.
- **No rain** over the cloud's top.
- **Measured:** NORMAL 39.13 s band off (1.65 × IDEAL) and 37.98 band on; EASY 49.37; IMPOSSIBLE 17.55 (the ×1.3 clock).
  0 wrecks, both jumps 10/10, bughunt 16/16 (with LOST CITY).
- **Still open:**
  - the break's sunrise (the sun is out of frame at the lip);
  - the moor still brown, and the peaks without landforms;
  - the spur reads as the floor;
  - the treeline fringe;
  - the orange exhaust pool, the most saturated thing in the cloud;
  - snags not solid where ROGUE runs;
  - the post-finish hitch.

## Round 3b (art critic, 2026-12-10)

Art critic: 5/10 (round 3: 5.5) — no sky blink, no bands over the landing ridge, smooth slab fog on the ground, the giant
snags loom; but the cloud sea had never been drawn from above (its faces pointed down and were culled: the "cream floor"
was the slab's fog on the ground), round 3's fade over eye height flattened every heap to the horizon (the far ranges a
skyline), the wisps cut into shelves by the ground and one-frame grey veils ~6 a second, the col a milky haze with crowns
floating in it, the beacons gold half-domes. What changed:

- **The sea faces up**, drawn from above at last: softer light, every term under 1; under the ground within ~500 m of the
  line where the ground comes near it (it buried the landing ridge's foot); full over the col; the col's billows off the
  line. Its fade over eye height only in the cap's window round the camera. LOW: no shadow march or fine lumps (the
  visible sea ≈ +3% of a SwiftShader frame at the col).
- **Wisps:** 600 of 15–60 m, clear of the ground and faded into it, gone as they grow large in view and out of the path
  ahead, alpha ≤ 0.35, nearer the fog's grey, gone above the top. Deterministic 60 fps through the moss forest: 3
  lower-half jumps over 8 (max 13), was 15 of 30–60.
- **Beacons** lifted clear of the ground, core under 1 (no bloom streak), off above the cloud's top.
- **Still open:** the far ranges' ring sunk under the sea (S3); the moor and the peaks (S4); the break's sunrise (S5); the
  giant snags as discs on a pole (S2); the strobe not reading as a running light.

## Round 4 (art critic, 2026-12-11)

Art critic: 5/10 — inside the cloud the frame is clean (no shelves, no veils, round amber beacons); but round 3b's line
clamp dug a crater and a trench in the sea along the col at THE BREAK, the newly drawn sea read as camouflage or a
snowfield (and blank white on LOW), the horizon heaps white on white, canopy crowns and snags poked through the sea as dark
blobs, nothing streamed past in the white, the beacons' strobe ran back at you. What changed:

- **The col** exempt from the clamp; the shore thins over 6–16 m.
- **The sea's form:** a smooth sum of soft bumps on ~140 m cells plus a third-size layer (one 280 m layer on LOW), an
  analytic normal, dim hollows; its base capped under 1, a softer falloff, warm gold and lilac only past ~3 km, less near
  fog. (A max of spheres gave flat facets with straight creases; a noise-tilted normal, two-tone patches.) Lower half at
  26.6 s: median 202 (the critic's target 190 — the form reads; left there).
- **Camera fade** of the sea over 100 m (a second flash at the lip).
- **No crowns through the sea:** canopy trees standing in it with their crowns at its top go once you are out of the
  cloud; no snags in the col.
- **Wisps:** a band close at the sides, stretched across the screen; the 60 fps gate holds (its one extra jump a puddle).
- **Beacons:** a light running from ~240 m to ~1.4 km ahead of you every 0.8 s, by your own place.
- **Still open:** the moor and the peaks, the far ranges' skyline, the sunrise at the break, the snags' shape, the white
  craft losing its outline over the white sea.

## Round 5 (art critic, 2026-12-11)

Art critic: 5.5/10 (round 4: 5) — the trench and the crowns gone, the sea soft heaps from 300 m, LOW no longer blank, no
shimmer, the running light runs; but the landing ridge an ink blot in the white (median 67) and a slam onto it, the
horizon still white, the side wisps a one-frame veil, the beacons popping at the edges, the sea one popcorn texture.

- **The ridge:** the sea's bounce light by its own top (60 m lower over the col), and brightest at the waterline fading up
  the slope; the ridge at 27.2 s median 95. The shore thins over 2–4 m with a lit collar.
- **Warm cloud tops at every distance** (mid-tones), heaps within ~0.7–2 km of the line round the col; clustered heaps.
- **Wisps** capped on screen, faded past ~250 m, near side ones with a grey core — the 60 fps gate holds.
- **Beacons:** the running light wider, brighter, with a tail; near ones smaller and gone under ~60 m.
- **Still open:** the ridge's moor colour (S5 carried), a one-frame dip at the lip in some framings, the peaks, the sunrise.

## Round 6 (art critic, 2026-12-11)

Art critic: 6/10 (round 5: 5.5) — the warm sea not camouflage, the towers block nothing, the bounce no glow; but the
landing still a slam onto a puck with no shore, LOW's ridge a dark lens, nothing streaming in the white, the moor's
camouflage print plainer, the col's heaps sand dunes close up.

- **Cloud tongues** lapping up the landing ridge's lower flank, painted on the ground per pixel (a skin of the sea's mesh
  cut the flank in stair-steps — its triangles are 35–110 m there).
- **The bounce and the tongues from the real waterline:** near the line the sea is held under ground within ~45 m, so the
  land comes out ~35 m under the sea's mean top — measured from the mean they never reached it. An albedo floor: LOW's
  ridge 50 → 87. The landing's 5-frame drop 82 → 78 (the gate's 50 still open), the ridge settling ~117.
- **Moor** moss soft and on the flats, tussock gold on sunward slopes. **Heaps** lumped, a silver-gold rim.
- **Streamers:** 48 thin ribbons along the course at the sides, 6–30 m up.
- **Lesson:** cf3bfix/stepu.mjs (from the critic) defaults to port 4492 — pass PORT=5417, or it measures the frozen build.
