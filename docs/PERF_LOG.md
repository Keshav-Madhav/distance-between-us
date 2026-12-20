# Perf log

Measured with `node tools/shot.mjs` (headless Chrome, ANGLE/Metal, M-series Mac, 1280×720, tier
high = DPR 1.5 + MSAA 4 + bloom, `?fixed` so no dynamic resolution). Frame times are capped by vsync
at 60 Hz.

| date | scene | fps | avg / p95 / p99 ms | calls | tris | particles |
|---|---|---|---|---|---|---|
| 2026-11-20 | title | 60 | 16.7 | 49 | 798k | 0 |
| 2026-11-20 | Mach 6 cruise | 60 | 16.7 | 57 | 800k | 250 |
| 2026-11-20 | combat, 5 s sample | 60 | 16.60 / 16.70 / 16.80 | 60 | 802k | 1,485 |
| 2026-11-20 | Walker fight | 60 | 16.7 | 77 | 799k | 113 |
| 2026-11-20 | Walker collapse | 60 | 16.7 | 82 | 805k | 2,480 |
| 2026-11-20 | race, 6 racers, 5 s sample | 60 | 16.70 p50 / 16.80 p99 | 92 | 835k | 1,170 |
| 2026-11-20 | race start (all 6 near) | 60 | 16.7 | 111 | 880k | 1,250 |

The triangle count is dominated by about 350 mesas (each around 1–2k tris, all drawn with no LODs)
and the near terrain ring. The next lever is mesa LODs and per-instance culling.

## 2026-11-28 — a laptop report: "i7 + RTX 3050, lowest graphics, unstable 60 fps, lag and hitches"

**Frame pacing on high-refresh screens (the likely cause).** AUTO capped at 16.7 ms when it missed frames. On a
144 Hz screen (most RTX 3050 laptops) that skips any refresh under 14.7 ms, so it rendered every *third* refresh:
48 fps, not 60. It then retried the full rate every 8–60 s, a burst of missed frames each time. Now the cap is a
whole number of refreshes (144 Hz: 72 then 48; 120: 60 then 40; 165: 82 then 55), it steps down only, never retries
mid-race, and the rate it settles on is remembered (`dbu-pace`). The explicit "60" setting uses the even rate
nearest 60 (72 on 144 Hz). Checked on a virtual 144/120/165/60 Hz clock: renders land on every Nth refresh.

**LOW's triangles** (`tools/tris.mjs`, scatter by kind, per-world averages over a 12 s race at 1920×1080):

| world (course) | before | after |
|---|---|---|
| RED MESA (sprint) | 1.54M | 0.96M |
| RED MESA (canyon) | 1.46M | 0.88M |
| POLAR SHELF (frostline) | 1.24M | 0.78M |
| POLAR SHELF (icecave) | 1.49M | 1.03M |
| CINDER (caldera) | 1.47M | 0.90M |
| VERDANT (greenway) | 1.27M | 0.79M |
| MONSOON (mistriver) | 2.38M | 1.86M |

- The middle terrain ring (60 m cells to 12 km, 315k triangles in one draw) has a LOW twin at 120 m cells (79k).
- LOW's scatter reach 0.6 → 0.42: shrubs are 152 triangles and tumbleweeds 452, and every instance in reach runs
  the vertex shader even where the density hides it (647k of RED MESA's triangles at 0.6).
- Rival ships switch to the merged far model at 180 m on LOW (was 600 m): a detailed ship is ~12 draws.
- MONSOON keeps its canopy (thinning it on LOW was rejected: bare patches).

Measured on the M5 Pro the CPU-slowed (×4) race barely moves (the M5's GPU is not the bottleneck); `tools/stutter.mjs`
prints each spike with what caused it (program links, uploads, GC, the game's own sections) — no mid-race shader
programs were linked on any world.

## 2026-11-28 — audit after the crash, HUNT and race-rule work (9 commits on ac68d7f)

A/B against `origin/main` (ac68d7f), both production builds, M5 Pro, one run at a time, interleaved.

**Regressions the day's work had brought, fixed:**
- Boot +146 ms ("models"). The hull regions (what a crash tears off) were computed for the whole fleet on the main
  thread at load, all nine piece meshes per model with them. Now a lookup table for the zig-zag cuts (each vertex's
  four cuts evaluated once, not ~20 sines). The regions are primed a part at a time in idle callbacks after boot,
  and a crash before that does them on the spot. Pieces are built the first time they're torn off. The models
  phase is back to 29–66 ms (was 29–65); boot medians are level.
- A wreck kept its detailed model at any range: one 1.7 km off was 80k triangles and 14 draws for ~9 px. Now
  1.6× the far LOD. Torn-off pieces had no LOD at all; now they're not drawn past the same range (their smoke
  still is).
- The "H · CONTROLS" label was rewritten in the DOM every frame; now only on a change.

**Improvements beyond the baseline:**

| | before | after |
|---|---|---|
| garbage in a race (heap sampler, greenway, LOW) | 74.7 MB/s | 10.3 MB/s |
| GCs in 20 s of a race (sprint / greenway, LOW 1080p) | 98 / 135 | 36 / 31 |
| `world.update()` per frame (greenway) | 175 KB garbage, 119 µs | 23 KB, 34 µs |
| `world.near()` / `topAt()` per call | 10.3 / 11.3 µs | 5.2 / 6.4 µs |
| a race's simulation step (10 racers; greenway / frostline) | 329–353 / 197–200 µs | 169–178 / 89–94 µs |

- The causes: the wrapped scenery items gained fields at different moments (vx, bx, h0…), so the items of one set
  had different hidden shapes and the per-frame stores of x, z and grow boxed a number each. All items are now made
  with every field (`newPlaced`). `for…of` loops in the per-step queries and in `LodPair.end()` (a literal of
  tuples a set a frame) made iterators. `Math.hypot` allocated on every call in the step code and the per-item
  loops; it's now `sqrt` / `hyp()`. `course.tangent()` returned a new array a call; it now returns a shared tuple
  per index, built once (readonly).
- Frame cost, frozen at the green light (identical scenes, the same draws and triangles): HIGH equal within
  noise on all five worlds, LOW no regression. Through a real Mach 10 crash (JS a frame), new is equal or lower
  despite the pieces, crater and fires. HUNT's frame sections are equal (1.2 vs 1.3 ms median JS). Its live fps
  in longbench was lower because the autopilot now kills 4× as often: more explosions and hulks on screen.
- No leaks: crash → repair → restart and HUNT kill → loss → next craft, five cycles. Geometries, textures,
  programs and scene objects are flat after the first cycle (pieces are built and cached once); the heap moves
  +0.8 MB over four cycles.
- Shipped JS +12 KB gzipped (+2.6%). Programs 78 → 80 (the crater bowl and its scorch, compiled at boot: about
  +10 ms of compile here, more on Windows/ANGLE).

## 2026-11-29 — "too CPU heavy, use the GPU": the whole browser's CPU, not just the game's JS

The player sees Activity Monitor: every process of the browser. Measured that way (`ps` over the browser's
process tree, production builds, headless Chrome, greenway HIGH, a live race at 60 fps; the player's 120 Hz
screen doubles every per-frame part), a race was **56–61 % of a core**: the GPU process ~28 % (Chrome turns each
draw call into Metal commands and paints the page's changed pixels there), the page's renderer ~29 %. Main-thread
JS was only ~15 % of that.

**Where it went** (ablations, then a Chrome trace of the GPU process's slices a frame):
- HUD hidden: 57 → 35 %. All WebGL drawing stopped: only → 42 %. The page's overlay cost more than the 3D.
- The HUD's numbers and markers changed every frame: speed, timer, distances, tag positions. Each change is a
  repaint in the GPU process, and HUNT's markers moved by `left`/`top`, re-laying out the page each frame.
- The minimap was a 2D canvas redrawn every frame (stroked paths, a dash, two blurred glows): 0.4 ms of GPU-process
  CPU a frame on its own (paint 1.04 → 0.64 ms with its drawing stubbed).
- The sound: 7–9.5 % of a core in the renderer (same page, sound on vs suspended), much of it silent voices.

**Changed:**
- HUD: changing numbers rewritten 20×/s (`hudTxtT`), not every frame. Moving markers (tags, gate diamonds, edge
  arrow and label, HUNT's aim ring, velocity cross, pipper, paint box, lock, hit mark) are compositor layers
  (`will-change: transform`) moved by whole-pixel transforms (`moveTo`/`moveTag`). The grip, energy, heat and lock
  bars scale instead of resizing. Score, gaps and race panel are written only on a change.
- Minimap on the GPU (`src/minimap.ts`): the course's edges and centre line are ribbons built once per course and
  placed by the shader; spires, gates, racers, your arrow, the panel and the strip are one instanced draw of SDF
  shapes (fill, stroke, glow). Same look as the canvas, sharper on Retina. 4 draws; programs compiled at boot.
- Sound: silent voices are cut out of the graph (`Gate`: afterburner, slide, sizzle, brake, lock, scrape, breath,
  the generated bass and pads under a recorded score, rival engines out of earshot) — cut after 3 s asked for
  silence and reading quiet, rejoined before any audible level. Per-frame params re-aimed only on a change (`aim`).
- Earlier the same day (render CPU, −28 %): every light on every layer (the shadow and map passes' different light
  sets had made three.js re-pick programs each pass); the shadow pass sorts by instancing; one `updateMatrixWorld`
  a frame (`matrixWorldAutoUpdate = false`); each ship casts one merged shadow proxy (ship shadow draws 132 → 15,
  same triangles); far ships' flames hidden.

**A/B against the pushed build (bfbf599), interleaved, same sitting:**

| | pushed | now |
|---|---|---|
| whole browser, race (3 pairs) | 56 / 61 / 57 % | 50 / 50 / 50 % |
| GPU process | 27–30 % | 21 % |
| GPU process main thread, ms a frame (trace) | 2.88–2.92 | 2.13–2.19 |
| …of which painting the page (HUD, canvas) | 1.45–1.48 | 0.69–0.70 |
| renderer main thread, ms a frame | 2.96 | 2.58–2.64 |
| render CPU per pass: main / near shadow / far / map (ms) | 0.60 / 0.32 / 0.155 / 0.085 | 0.43 / 0.25 / 0.105 / 0.025 |
| sound gates, renderer CPU (same page, alternating) | open 26.5–29.3 % | gated 23.0–25.3 % |

- Bug hunt 52/52. Programs 83 → 85 (the minimap's two, at boot). Fixed on the way: since 5c8858a the gate
  diamond and its "GATE n · distance" label sat on the gate after next (over the small second diamond), and the
  edge arrow pointed there — `proj` held the second gate by then. Checked numerically: diamond x = next gate's x.
- Short windows (≤ 640 px tall): the minimap scales with the height and the controls card sits right, under the
  standings — at 960×540 it covered the map's foot, the arrow label and the gate split.
- Tools (scratchpad): `cputotal.mjs` (whole-browser CPU by process, `ABL=` ablations), `gputrace.mjs` (trace
  self-time by slice; `BRIEF=1`), `muts.mjs` (DOM mutations a frame), `threadcpu.mjs` (renderer CPU by phase in one
  page, `STEPS=`). Measure total CPU this way: per-thread `ps -M` rows can't be matched across snapshots.

**Next levers:** the sound's always-on voices (~7 %, constant); WebGL command processing (~1.1 ms a frame in the
GPU process, ~280 draws); three.js's per-draw overhead (~0.7 ms JS); `world.near()` (0.16 ms).

### Same day, second pass: draw calls and the collision query

- A frame's draws 180 → 144 (the main view 113 → 78): the 15 boost pads are one mesh (one material, vertices
  already in the world); instanced pools while empty are hidden (`hideEmptyPools`: HUNT's darts, rounds and
  missiles and the wreckage pools were set up every frame in a race — three.js skips an empty instanced draw
  only after binding its program, uniforms and buffers); the trails are on the GPU (`src/trails.ts`: every
  trail's ring of points a texture row, the strip turned, aged and faded in the vertex shader — 15–25 draws
  and 2 uploads each became 2 draws and one texture). Same look, checked side by side.
- `world.near()` (the costliest JS function): a grid per wrapped set over each item's place within the tile
  (static: every copy is that place plus whole tiles), cells looked up modulo the tile, candidates sorted back
  into index order. 27k random and on-item queries on three courses: identical results, same order. Per query:
  greenway 6.4 → 2.8 µs, sprint 3.0 → 2.3, frostline 3.9 → 3.7 (its few big formations still scan).
- Measured: page JS 1.62 → 1.52 ms a frame; the whole browser not measurably different (below this meter's
  ±3 points). The GPU process's time is not set by the draw count: about half is Chrome's own command handling,
  much of the rest Apple's driver setting up render passes (~12 a frame, the bloom chain most of them).
- Tried and left: audio params at k-rate (−1.9 points, but a fast oscillator sweep like the kick's could step
  audibly); folding bloom's composite and blend into the final pass (the whole post chain is 4–9 % of a core;
  this would save ~1 %).
- The bug hunt caught the trail set's first fixed size (24): THE DRAG fields 20 racers (25 trails). Sized from
  the field now, the per-trail values in the texture (no uniform-array limit).

### 60 vs 120 on a 120 Hz screen (headed Chrome, the M5's own display, greenway, 1280×720)

- Uncapped (120 fps): 69.5 % of a core, the whole browser. Capped at 60: 43.5–47 %. A third less, not half:
  the sound and the browser's own baseline don't scale with frames.
- Nothing else ran at the screen's rate except a hidden screen's CSS animation: the title's and results'
  blinking prompt kept ticking under `.screen.hide` (opacity 0) — a style update every refresh, whatever the
  frame cap. Paused while hidden (`animation-play-state`). Cheap in Chrome (it spares fully transparent
  content); other browsers may not spare it.
- Tried and dropped: asking for the next frame only after the refreshes a cap skips (a timer, then
  requestAnimationFrame) — at a 1 fps cap it measured the same as asking every refresh (empty callbacks cost
  under 1 % of a core), and it let a slot slip now and then.
- Test hook: `__g.capTest(ms)` forces a cap (headless runs at 60 Hz). It trips AUTO's step-down in that
  profile: measure with a fresh one.

## 2026-11-30 — "weak devices struggle; a game like this should be much lighter"

Measured where a weak machine spends a frame before changing anything:
- **GPU** — SwiftShader (the software GPU: cost follows the real vertex and pixel work) at LOW, 1280×720, a frozen race
  frame, each feature toggled off and on alternately five times and medians compared (scratchpad `ablate2.mjs`; the
  old A-B-A ablation's baseline swung 260–525 ms with the machine's load). Run again at 640×360 to split vertex work
  (stays) from pixel work (scales).
- **CPU** — the game's own per-section profile (`?prof`) and a CDP sampling profile under a 4× CPU throttle: 60 fps
  held, JS ~5 ms a frame, no hot spot. Weak machines are GPU-bound.
- **Work counts** — vertices and draws per object and per pass (a hook on `renderBufferDirect`).

FROSTLINE at LOW, before: the near terrain ring 35% (pixels: its fragment shader), all terrain 46%, scatter 16% and
pebbles 13% (vertices), the course's meshes 12% (vertices), post 9%. MONSOON: ~3.5 M vertices a frame on LOW (canopy
0.9 M, groves 1.1 M, ...).

What changed (every tier unless marked):
- **The pylons** (1,182 on FROSTLINE, every one drawn every frame, in the view and again in the map): only those
  from 2 km behind you to 8 km ahead (`Course.cullTo`), rewritten when the window gains or loses one.
- **Placement passes** (`src/placepass.ts`, `Scatter.place`): the scatter's props and MONSOON's canopy crowns placed
  themselves in every vertex — hashes, the wear map, the rivers, the terrain height, 420 times for a shrub, 456 for
  a crown. Each instance is placed once a frame into a small float texture (one draw), the vertices read it with one
  fetch; out-of-reach instances skip all their vertex work. Off where float targets cannot be drawn to (the old
  path). Checked pixel for pixel: the same props.
- **Pebbles**: past 520 m (60% of their tile) no terrain lookup; LOW a third as many.
- **The map's ground**: its own 80 m grid on layer 1 (16.6k vertices), not the view's three rings (the 12.5 m one's
  66k among them) every other frame.
- **Terrain, LOW** (`uDetail`, a uniform — no recompile on a tier change): no third sand scale, gravel texture,
  fine variation, near relief, wind ridges or grain — about half the ground's ~25 texture reads a pixel. Every tier:
  the clay and the ice's cracks read only where a riverbed or bare ice is. A 25 m near ring (a quarter of the
  vertices; the shortest ground wave is 444 m: the mesh strays < 0.1 m, ~1 m on the steepest jump mound).
- **LOW**: the shapes' full forms drawn as a 60% welded twin (`setLodMid`, built in the workers when first asked —
  MONSOON's groves are 15–23k non-indexed vertices each); no close-up surface grain; no canopy leaf noise.
- **Resolution on 1× screens**: under ~1.1 drawn pixels per screen pixel (any tier on a 1× screen, LOW anywhere) the
  post's floor was 1 — the speed LOD and the governor's trim were off on exactly the weak machines. Now down to
  0.7 (LOW), 0.8 (MEDIUM), 0.85.

**Result** (SwiftShader, LOW, 1280×720, frozen frame, best of 2–3, A/B interleaved; ±20 ms between runs):

| | before | after, same resolution | after, at speed (speed LOD) |
|---|---|---|---|
| FROSTLINE | 221–238 ms | 118–141 ms (−37–47%) | 132 ms |
| SPRINT | 284–302 ms | 188–196 ms (−31–38%) | 209 ms |
| MONSOON | 357–361 ms | 299–312 ms (−13–16%) | 318 ms |

MONSOON is still the heaviest world, and it is all vertices (the same cost at a quarter of the pixels). A second
pass for it, LOW only: the canopy's crowns and the bushes built of octahedra, not icosahedra (168 vertices a prop, not
420 — flatter and wider, or the crowns read as diamonds, a coniferous canopy), and the shapes' near twin at 45% of their
triangles. Canopy 44 → 22 ms of the frame (alternating ablation, same run); the bushes 164k → 66k vertices, though the
scatter's measured cost barely moved — under SwiftShader it does not follow its vertex count. Boot: unchanged (shader compile 265–370 ms in
both builds on repeat loads; the first load of a new build is cold). CPU at 4× throttle: p50 4.1 → 4.9 ms, p99 5.9 →
7.8 ms (the two placement passes' render calls) — well inside the frame.

**MEDIUM** (what AUTO gives Iris Xe, Radeon integrated and M1): it cost ~7× LOW on the weak-GPU stand-in. Its ground's
finest layers are off now (`setGroundDetail` 0.5: gravel kept; the third sand scale, finest variation, near relief and
wind ridges not) and its scatter's reach is 0.65 (was 0.8). MSAA stays (29% of its frame, but without it the edges
stair-step at 1× resolution).

**The whole pass, against the build before it** (85aaa65, served from a worktree; scratchpad `quickab.mjs`: both
pages at the same race moment, frozen, measured alternately, 7 samples each, medians; SwiftShader, 1280×720, full
resolution — the speed LOD now working on 1× screens comes on top):

| | LOW before | LOW now | MEDIUM before | MEDIUM now |
|---|---|---|---|---|
| FROSTLINE | 242 ms | 117 ms (−52%) | 836 ms | 680 ms (−19%) |
| SPRINT | 301 ms | 162 ms (−46%) | 1,059 ms | 826 ms (−22%) |
| MONSOON | 437 ms | 298 ms (−32%) | — | — |
| AVALANCHE | 272 ms | 156 ms (−43%) | — | — |

**MEDIUM's anti-aliasing**: MSAA 2× was 29% of its frame on the weak-GPU stand-in. Now an FXAA-like edge smoothing in
the final pass (`uFxaa`: the corners' luma give the edge's direction, two reads along it; one read where it is flat; off
where the speed blur works) — MEDIUM 932 → 388 ms (FROSTLINE), 1,054 → 416 ms (SPRINT). (SwiftShader overstates
MSAA; on an integrated GPU it is a bandwidth cost of the same kind.) Edges on the ship and the gates look the same.
What MSAA had been holding together: the gates' light pillars far off (14 m wide, under a pixel at 20 km) broke into
crawling dashes without it — as they always had on LOW. They are never drawn under ~1.8 px wide now, dimmed as they
widen (`uViewH`): whole soft beams on every tier.

**LOW's LOD**: shapes under ~34 px tall drawn as the simplified twin (bias 0.55 → 0.4), under ~8 px dissolved (cut
0.16 → 0.28) — MONSOON 302 → 276 ms; no visible change at racing views.

## 2026-12-01 — AVALANCHE's massif off the main thread

The massif (src/mountain.ts) grew to ~2.8 M cells (42 × 204 km at 60 m: the whole range, eroded, for the open world
as well as the race) and ~0.9 s of work. It was built on the main thread on every load (~170 ms for the old one); it's
now built in workers in 12 bands of rows (src/landjob.ts `startMountain`, the gorges' pattern) and cached in IndexedDB
keyed by its code. Boot, AVALANCHE's page on this machine: the mountain is ready ~350 ms after start on a first load
(the main thread idle meanwhile), ~70 ms from the cache after. In the open world nothing waits for it. Its cost in the
frame (LOW, SwiftShader, off/on): noise away from it, +2.5–6% with it filling the view — any land's cost.

## 2026-12-04 — The mountain region: skirts, smooth normals, lower and broader ranges

LOW, SwiftShader, 960×540, frozen frames (best of 8 × 30 draws), a fresh browser per page, load waits capped. (A
SwiftShader GPU helper once kept spinning at ~930% after its page closed; the bench's wait for load < 8 never passed
and sat for five hours. Close the browser, not just the context, and cap every wait.)
- **Building the region**: 2.4 → 2.8 s of work (single thread, total): the wider ranges reach more cells. In the worker
  pool on a first visit, cached after.
- **Ring skirts**: as part of each ring, shaded as ground, they were 6.5% of AVALANCHE's valley view (same page, on vs
  off). Then a skirt test inside the ground's shader (a branch and an early return in every vertex and pixel) made
  every view 8–15% slower. Now meshes of their own (`skirtGeometry`, the ground's material with `SKIRT`: height only, a
  flat fogged colour, depth scaled by slope): same page, on vs off, +0.5% — noise. Cracks counted on 14 views (sky
  hidden, magenta clear): none through the ground.
- **Normals over a whole cell** (`land2Half`): the same two samples; on vs off, +2.1% — noise.
- **The far rings** in the valley view (same page, on vs off): old build 8.8 ms (6.0%), new 5.2 ms (3.6%). The frame
  there: old 154.0 ms, new 149.3 ms.
- **Old (f770d0b) vs new, head to head** (best of 3; ship height in the region, overview, valley): +0.8%, +3.1%, +7.4% —
  but the new build's readings swung the most (149–184 ms in the valley across runs, the old's 154–166); its best is
  the lowest of all. Nothing in it can be pinned on any change.

Lesson: with other work on this machine, one SwiftShader reading swings ±10–20%, and a page's order in a round (heat)
moves it too. Attribute cost with same-page toggles of one thing; cross-build A/Bs only bound it.

## 2026-12-11 — THUNDERHEAD: no lights at intensity 0

A per-part breakdown of THUNDERHEAD's frame (frozen, GPU-synced, each top-level part hidden in turn) put a PointLight
and a HemisphereLight near the top. Both were always in the scene: the burning trees' fire light (lit all race — some
tree is always burning) and the lightning flash (intensity 0 between strikes). three works every visible light on every
lit pixel, at any intensity and any range.
- **The flash** is added into the world's own hemisphere light (`Storm.setLight`): two hemisphere lights sum to one with
  the colours summed — exact.
- **The fire** is `FIRE_U` in every patched material (src/shaders.ts): three's own `RE_Direct` with the PointLight's
  falloff, but skipped beyond its 900 m.
- **Same frozen frame, old lights recreated vs new:** 0.16–0.2% of pixels differ by more than 12 (noise), with a flash
  and without, and with a fire placed 200 m ahead (which itself changes 2.2% of the frame: the craft and ground orange).
- **Frame (HIGH, DPR 1, frozen, 4491 old vs 5417 new):** 12 s 5.04 → 4.63 ms, 33 s 4.31 → 4.43 (noise), 48 s
  7.06 → 6.18 ms. (The hide-one-part breakdown claimed 2.4 + 1.1 ms: hiding a light also changes every program —
  measure a replacement head to head.)

## 2026-12-11 — HIGH survey: the new races against the old (742a5b7, frozen at 20 s, DPR 1, 1280×720)

UNDERSTORY 7.59 ms, MIST RIVER 6.69, SPRINT 4.11, CANYON 5.27 (old) — CLOUD FOREST 7.86, FLASH FLOOD 7.49, LOST CITY
6.53, THUNDERHEAD 6.39, BLACK ICE 6.36, EJECTA 5.48, SULPHUR 5.21, GIANTS 5.06 (new). After GIANTS' noRefine and
THUNDERHEAD's lights the new races sit with their worlds' old ones on a fast GPU (the MONSOON three within 0.3 ms of
UNDERSTORY); none is an outlier. Their breakdowns are flat (CLOUD FOREST's biggest part, its ground's mid ring, ~1 ms of
9.5). Left: LOW on a weak GPU (SwiftShader), which needs a quiet machine — with another session's builds running
(load 25–35) the same-page toggles swung ±1 s and were thrown away.

## 2026-12-11 — THUNDERHEAD on LOW (SwiftShader, 960×540, frozen at 48 s): what a weak GPU pays
Same-page toggles, alternating, medians of 3–5 (only on a quiet machine: with another session's builds running, single
parts swung ±600 ms and the runs were thrown away). THUNDERHEAD 271 ms against UNDERSTORY ~190 at the same moment.
Per part (THUNDERHEAD / UNDERSTORY, ms): scatter 52 / <6, canopy 50 / 29, near ground ring 44 / 28, the course's
obstacles (spires, storm trees) 41 / 20, the storm trees' fire glow and smoke 16 / —, rain 11 / —, the map's own ground
29 / 29. Tried and dropped:
- The fire's light (FIRE_U) on and off at 48 s: −2.7 ms (noise; the nearest fire was ~3 km off, past its 900 m reach).
- The map's ground at 160 m on LOW instead of 80 m (a quarter of the vertices): 215.8 vs 221.7 ms — noise; its cost is
  not its vertices (reverted).
Open: why THUNDERHEAD's scatter costs ~9× UNDERSTORY's at its moment (no storm rules in scatter.ts — the view, or the
night's lift); the smoke columns' overdraw on LOW.
- **Correction (same day, like for like):** scatter, canopy, the near ground ring and the map's ground measured alone on
  both pages at 20, 35 and 48 s (medians of 5): THUNDERHEAD 254–310 ms frames, scatter 23–39, canopy 28–38, near ring
  33–44, map ground 32–36; UNDERSTORY 303–472 ms, scatter 28–63, canopy ~25–28, near ring 37–97, map ground 27–58. The
  "52 vs <6" was the top-list's sampling, the "~190" an older day's baseline: THUNDERHEAD on LOW is in line with its
  world's old course, its own extras (smoke, rain) ~25 ms. The map image's cost here is doubled by the frozen harness
  (drawFrame does not advance frameNo: it renders every call; the game renders it every other frame at half size).

## 2026-12-12 — HIGH at 120 Hz on Retina: the stretch pass and bloom's blend folded into the final pass

At a MacBook's density (1512×900 @2 = 3024×1800 drawn), UNDERSTORY on HIGH: 10.6 ms at the start, 8.5 ms at speed
(scene at 0.6, stretched) — over a 120 Hz screen's 8.3 ms. Per part (frozen, same page, alternating): the final pass
~4 ms of it (sharpen 1.1, edge blur 0.5, streaks 0.6, engine heat 0.2 at speed), the stretch pass 0.55, bloom 0.68.
- **The stretch pass gone**: the final pass and bloom's bright pass read the scene's corner of its target through
  min(uv·uScl, uMaxS) — the same samples the stretch pass took (identical at pixel centres).
- **Bloom's blend gone**: bloom stops at its composite (half resolution); the final pass adds it once, after the blur
  and sharpen (it is smooth: they leave it as it was).
- **Same page, same frame (Post.legacy toggles the old chain)**: at speed 8.57 → 7.74 ms (PSNR 54 dB), at the start
  10.80 → 10.35 ms (71 dB); MEDIUM and LOW at 1× unchanged on the M5 (47 / 52 dB) — one full-screen pass fewer whenever
  a weak GPU draws the scene below full size.
Also measured, kept off: the HDR image packed as R11F_G11F_B10F (post.setPacked, ?r11) — 9.07 vs 9.03 ms on the M5
(not bandwidth-bound), 51.8 dB; may help bandwidth-bound phone GPUs, unproven. Safari (WebKit) draws the same frames
within ±8% of Chrome.

## 2026-12-12/13 — Zen measured; START, boot and the wear

Zen (the user's Firefox) runs headless here as a separate instance over WebDriver BiDi (scratchpad perf/zen.mjs, outside
the Bash sandbox). It has no KHR_parallel_shader_compile: every program link blocks the page's main thread.
- **START after picking a course** (Zen): 1.8 s → 0.13 s. Worlds can't boot behind the menu there (the menu stuttered),
  so a picked course now boots at once with the menu's picture held still and START reading LOADING (prewarm's pick).
- **A world's boot** (Zen, warm shader cache, returning player): 1.24 → ~0.97 s. The track's wear (a worker's 604–2048 ×
  8192 canvas) is drawn once per course and kept in Cache Storage as a PNG (same pixels, checked by hash), started as the
  course is made; the ground's JPEGs are collected just before upload. Chrome: the wear wait 144 → 0 ms (SPRINT),
  385 → 5 ms (FROSTLINE) from the second load.
- What's left in Zen: ~0.5 s of program links; a cold Metal shader cache (first load after a shader change) ~9 s.
  3–8 frames of 50–100 ms in the first seconds after any load, with the game's own frame work 1–3 ms (the browser's GC or
  its GPU process).
- **AURORA's boot** 1.94 → 1.0 s: placement's course distance (Course.within, exact — 0 mismatches vs brute force).
- **CLOUD FOREST's snags**: a window from 3 km behind to 12 km ahead (was one mesh drawn whole in 9 passes, 213k tris on LOW).
- Tried, no gain: compiling hidden objects after boot (the hidden ones share programs with shown ones), stripping shader
  comments (compile time is the code, not the text), warming programs on a multisampled target, delaying the old world's
  teardown. Context loss → restore: the world comes back whole.
- LOW frames: 0.55–0.97 M triangles; the start grid's ships are the largest owner (231k on SPRINT) — the Sculta ship ports
  (−22% triangles, same look) help there.
- (2026-12-13) FLASH FLOOD at speed, Retina HIGH: 8.25 ms after the post changes (terrain 2.4, props 1.4, scatter 0.1,
  shadows 0.3 — same page, alternating) — inside 120 Hz. Zen draws a frozen frame as fast as Chrome (2.87 vs 2.69 ms
  HIGH, ~227 draws); its slower live frames headless are its offscreen compositing.
- First download: the bundle 692 KB gzipped; GitHub Pages gzips the ship GLBs (NEEDLE 458 → 180 KB on the wire); the
  ground JPEGs (2.4 MB) are smaller than WebP at any quality worth using — kept.
- (2026-12-13) The LAN party added 32 KB gz to the main script (692 → 724 KB): 12.6 KB the src/net modules + the menu
  UI, the rest the game-side glue. The Nostr signing library (13 KB gz) is its own chunk, loaded only when party
  discovery starts (2.5 s after the menu). Splitting the net modules out too would save the 12.6 KB — left for now.
- (2026-12-13) A party's puppets: 24 in view cost the host ~0.5 ms GPU (3.05 vs 2.4–3.0 ms, HIGH 1280×720) and ~330
  draws (~14 a ship, LOD'd past CRAFT_LOD.far like the AI).

## 2026-12-13 — space polish (branch space-polish): comet, markers, thrusters, jump drive, moons in relief, flares

Frozen frames (scratchpad sysbench2/3.mjs: the ship placed in an ORBIT scene, real frames run, the loop frozen, then
`g.draw()` batches GPU-synced by a pixel read; builds interleaved by round; same-page toggles alternated off/on 5× and
medians compared). LOW = SwiftShader at 960×540 with `q=low`; HIGH = the M5 at 1280×720, DPR 1. Another agent was
rendering on the machine (load 10–15): cross-build rounds swung ±5–10% and once showed a false +11% everywhere (including
a scene with nothing new in it) — the same-page toggles and a same-session A/B settled it.
- **Comet** (streamers, robust ray-segment distance, 6 dust pieces; LOW 9 streamers / 4 pieces): its own cost, toggled
  off by its bounding sphere in one page, 1.33 ms of a 33.5 ms LOW frame in the old build and 1.33 ms in the new
  (`cometfar`); whole frames 33.49 → 33.63 ms. HIGH ~+0.1 ms with the tail in view. (A first version — 24 streamers, a
  texture read each — was +0.5 ms on HIGH and +6% on LOW: knots made analytic, LOW its own counts.)
- **Thrusters** (shaped tubes, 2 × 3 × 247 vertices; the hull light): LOW, the flames' draws −0.14 ms (noise), the
  hull light 0.76 ms (all of a ship's lit pixels run a second light) → the hull light is off on LOW (`ENG_LIGHT`). The
  whole ship 1.1 → ~1.4 ms on LOW at the start view. HIGH: flames and light within noise (0.0–0.01 ms toggled).
- **Moon relief** (src/moonpatch.ts): LOW, the patch toggled skimming a moon: 49.1 → 34.1 ms — 15 ms, nearly all of it
  its vertex work in software (7.7k vertices, up to 5 crater scales + seas + hills each) → off on LOW (LOW keeps the
  shaded sphere it had). HIGH: +0.26 ms at 2.5 km up, +0.56 ms at 2 km (moonskim), the pass skipping moonFace under it.
- **Jump drive**: its streaks are a variant of the system pass (WARP, no moons), compiled at boot and drawn only in a
  jump and its drop's flash — the other frames don't carry its code.
- **Flares**: inside the star's 3-radii halo branch only (rays that pass near the star).
- Net: a LOW frame in ORBIT within ~1% of before (start view 35.64 → 35.99 ms, comet view 33.49 → 33.63 — before the
  hull light went off on LOW); HIGH within noise except +0.3–0.6 ms skimming a moon (MEDIUM and HIGH draw the relief).
- (2026-12-13, unattended block) First load (production build, before the menu is ready): 4.48 MB → 3.5 MB HIGH,
  2.46 MB LOW. Ground textures AVIF at matched SSIM (2.36 → 1.63 MB; LOW's half-size set 0.56 MB), JPEG fallback;
  ship GLBs quantized int16/int8 (1,189 → 908 KB gz; ≤ 0.08 mm, ≤ 0.37° through the game's parser). JS is ~780 KB
  real (worker scripts are fetched once; repeated rows in a response log are cache hits).
- Weak GPU (SwiftShader LOW 960×540, per-object ablation, A-B-A medians; load ~9, ±20 ms noise):
  CINDER's 4,118 uncull edge posts were 76 ms → windowed like the pylons, 5 ms (frame ~210 → ~149 ms).
  YAKOU's city built every block all round → view-cone block culling: near 80 → 52, skyline 36 → 17, signs 21 → 19 ms
  (frame ~193 → ~131 ms). MONSOON's course/particles: nothing real (their first readings were noise).
- AUTO steps back up one tier once a day when below the GPU's own starting tier (the governor only steps down).
- (2026-12-13) Party races back to back (tools/netlab/mpleak.mjs, host, LOW, 20 races restarted 3 s in): GPU objects
  flat (textures, buffers, programs, VAOs); JS heap 114 → 219 MB by race 8, then flat through race 20 (caches warming,
  not a leak).

## 2026-12-13 — Retina HIGH after the space polish: not the flames, not the engine light

FLASH FLOOD HIGH at DPR 2 read 8.85–8.98 ms in the quietest window against 8.25 earlier in the day. Same-page A-B-A on
the frozen frame (4417): hiding the flames −0.00 … 0.27 ms (×3); zeroing the engine light on the hull −0.03 … 0.01 ms
(×3) — the light only runs on ship pixels within 7 m of the nozzles. A pre-merge build alternated against the current
one was too noisy to call (8.81 vs 9.67, 10.28 vs 11.61, 16.14 vs 13.44) while the environment agent shared the GPU.
Verdict: no measurable cost from the merge; the drift is the machine's load. Re-check on a quiet machine.

## 2026-12-13 — Environment props from Sculta (branch env-sculta)

Props made in Sculta (art/env/sculta/<set>.mjs → .sculta → `sh art/env/sculta/build.sh <set>` → public/env/<set>.glb,
packed to one mesh per prop and material) and read by src/envmodels.ts at boot (fetched while the mountain and course are
set up, awaited before the world is built). `?env=0` boots the old procedural shapes; `__g.scatter.setEnv(on)` swaps the
scatter's on the same page (A/Bs). Measured with same-page toggles on one frozen race frame, alternating, medians
(scratchpad env/envab.mjs: SwiftShader LOW 960×540, and the M5 at HIGH 1280×720); triangles and draws counted per state.

**RED MESA's scrub and tumbleweeds** (scrub → a tussock of stiff stems, bigscrub → an agave rosette whose outer leaves
dry to ochre, giantscrub → an ocotillo's whips, tumble → a round ball of thin twigs). A twig is a three-sided pyramid
(4 triangles) where the old one was a capped three-sided cylinder (12): per instance 152 → 88 / 68 / 76, tumbleweed
452 → 184. Blind A/B, two critics, 29 pairs on SPRINT, CANYON RUN and THE CROSSING (menu, chase slow and fast, telephoto
close-ups): the new look 18–0 on every pair where vegetation shows, ties where it is sub-pixel (chase at speed, menu).
Their fixes taken: warmer olive (the teal was the coldest value in the frame), warm-brown shading at the root, a rounder
tumbleweed (chords across the ball read as planks), olive ocotillo stems (pale ones vanished into the haze).

| SPRINT, frozen at 8 s | old | new |
|---|---|---|
| LOW, SwiftShader (medians of 5) | 198.7 ms | 187.5 ms (−11.2) |
| HIGH, M5 (medians of 7) | 3.87 ms | 3.53 ms (−0.34) |
| triangles a frame, LOW / HIGH | 785k / 2,247k | 678k / 1,912k |
| draws | 126 / 205 | same |

(An earlier round, same page: LOW 195.4 → 179.5, HIGH 3.33 → 3.11. The set is 17.8 KB, 7 KB gzipped.)

**VERDANT's trees** (pines in four variants, broadleaf in three, redwoods in two — art/env/sculta/forest.mjs), each with
hand-made lighter forms: LOW's near form (`_mid`, ~28 triangles a tree) and the far one (`_lo`, 10–16), carried on the
cluster's geometry (`userData.lods`) so src/lod.ts takes them instead of simplifying, and no refined close-up (it was 16×
the triangles: a 7-pine grove 9,408). The groves, giants, clutter and trackside trees stand where they stood with the same
collision (their profiles come from the same tree lists; the same random draws). Full forms: pine 58–68 triangles (old
84), broadleaf 108–122 (old 84 — knobbly lumps on forked limbs), redwood 72–82 (old 70). `__g.world.setEnvShapes(on)`
swaps every landform set's shape on the same page (each form awaited; a held game drains no swaps).

Blind A/B, three rounds of two fresh critics, 21 pairs on GREENWAY, TIMBERLINE and RIVERRUN (telephoto views of groves,
giants and domes; chase slow and fast; menu): round 1 new 10–1 and 6–3; round 2 (redwood as a slim spire, broadleaf lumps
rounder and overlapping, on the critics' word) lost 2–7 and 2–7 — reverted to round 1's shapes, keeping its other fixes
(a limb to every side lump, uneven pine tiers, a fourth pine, dome-top trees a third fuller); round 3 new 10–0 and 9–1.
Ties wherever trees are a few pixels (every chase and menu frame).

| GREENWAY, at rest 650 m off the line (among groves) | old | new |
|---|---|---|
| LOW, SwiftShader (medians of 7) | 153.0 ms | 154.2 ms (noise: pairs split 3–4) |
| HIGH, M5 (medians of 9) | 4.43 ms | 4.30 ms |
| triangles a frame, LOW / HIGH | 369k / 2,037k | 357k / 1,751k (−14% HIGH) |
| draws | 97 / 243 | same |

(At the race's own frames the trees are a small part of LOW's frame: TIMBERLINE at 20 s, 102.3 vs 102.5 ms, 320k → 317k
triangles; HIGH 1.65M → 1.49M.)

**The scatter's bushes** (VERDANT's bush and giantbush, MONSOON's bush, POLAR SHELF's shrub — art/env/sculta/bushes.mjs):
four knobbly lumps, each three spheres remeshed into one mass and decimated, 88 triangles (old: seven icosahedra passing
through one another, 140); LOW 28 (old seven octahedra, 56); the near ring at rest draws them as made (it drew the old
shape refined, ~16×). Scaled and coloured per world as the old ones were. Blind A/B, two critics, 17 pairs (GREENWAY,
MIST RIVER, FROSTLINE: telephoto, chase slow and fast, menu): 7–0 and 7–0 where bushes show; their note on POLAR SHELF —
both looks read as snowy boulders. A first try (13–15-face lumps, warm-shifted shade) read as crumpled crystals and was
not shown to them.

| same page, frozen | old | new |
|---|---|---|
| GREENWAY at rest 200 m off, LOW SwiftShader (7) | 167.4 ms | 166.3 ms |
| FROSTLINE at 8 s, LOW SwiftShader (5) | 163.3 ms | 159.9 ms |
| MIST RIVER at 8 s, LOW SwiftShader (9) | 212.3 ms | 212.9 ms (noise; pairs split) |
| GREENWAY / MIST RIVER, HIGH M5 (9 / 7) | 2.65 / 4.42 ms | 2.63 / 4.37 ms |
| triangles, GREENWAY LOW / HIGH | 409k / 1,835k | 397k / 1,747k |
| draws | equal | equal |

**MONSOON's crowns** (art/env/sculta/jungle.mjs): the round icosahedra (80 triangles) in the canopy trees' crowns — the
stands' and the karst towers' caps — are knobbly Sculta lumps of 40, in the same places and sizes (the same random draws).
Kept as they were: the 20-triangle lumps (undergrowth, ledges, every other crown lump) and the emergents' crown plates.
Round 1 replaced all of them with 24/12-triangle lumps: HIGH 3.85 → 3.21 ms (MIST RIVER), but the critics split 5–8 — the
undergrowth read as slate and an emergent's squashed lump hung under the canopy as a dark plank — so it was cut back.
Round 2, two fresh critics, 18 pairs (MIST RIVER, UNDERSTORY: telephoto, chase slow and fast, menu): 4–2 and 2–3, the
rest ties (every chase and menu frame) — a tie, kept for its cost.

| same page, frozen | old | new |
|---|---|---|
| MIST RIVER at 8 s, LOW SwiftShader (9) | 219.8 ms | 214.8 ms (7 of 9 pairs lower) |
| MIST RIVER / UNDERSTORY, HIGH M5 (9 / 7) | 4.98 / 6.70 ms | 4.67 / 5.97 ms |
| triangles, MIST RIVER LOW / HIGH | 766k / 6,091k | 715k / 5,356k |
| draws | equal | equal |

**ICE CAVE's icicles and crevasses** (the coordinator's weak-GPU profile: two flat-shaded ice sets drawn whole every
frame, 2,390 icicles and 1,337 crevasses, ~49 ms of a ~248 ms LOW frame on SwiftShader). Now each is drawn only within
reach of the camera and inside its view cone (src/canyon.ts CulledSet, asked each frame through Canyon.cullProps; all
within 300 m kept; distance only when the camera is over 150 m up). Reach: icicles 10 km (at 4 km the far ones down a long
hall still showed as specks — 318 pixels differed), crevasses 8 km. Same frozen frame, culling on vs off: 0 pixels differ
by more than 12 (chase slow and fast, two views beside the line).

| ICE CAVE at 8 s, same page | all drawn | culled |
|---|---|---|
| LOW, SwiftShader (7) | 237.4 ms | 207.6 ms (−13%; every pair lower) |
| HIGH, M5 (7) | 3.52 ms | 3.45 ms |
| triangles, LOW / HIGH | 682k / 1,723k | 547k / 1,353k |
| draws | 120 / 166 | same |

**MONSOON's canopy** (the coordinator's profile: 2,000 crowns × 204 vertices drawn every frame on LOW, the ~70% behind
and beside the camera too). World.cullCanopy packs the crowns the camera can see — wrapped place within the field's reach
and inside the view cone, all within 300 m; distance only over 150 m up — to the front each frame, with their placement
texels (an instanced index, aCanI, instead of gl_InstanceID). Not a shadow caster. Same frozen frame, culled vs all drawn:
0 pixels differ by more than 12 on MIST RIVER, THUNDERHEAD, FLASH FLOOD (its water mirror) and LOST CITY (chase slow and
fast, views beside the line).

| at 8 s, same page | all drawn | culled |
|---|---|---|
| THUNDERHEAD, LOW SwiftShader (7) | 233.3 ms | 215.6 ms (every pair lower) |
| FLASH FLOOD, LOW SwiftShader (7) | 347.7 ms | 335.4 ms |
| THUNDERHEAD, HIGH M5 (7) | 5.28 ms | 4.93 ms |
| triangles, THUNDERHEAD LOW / HIGH | 1,027k / 4,229k | 941k / 4,051k |
| draws | equal | equal |

## 2026-12-13 (evening) — Sculta props, second pass (branch env-sculta2)

**MONSOON's canopy crown** (art/env/sculta/canopy.mjs): the same seven lumps as before (the same seeded layout), merged
into one shell by remeshing — no faces buried inside one another — and decimated: 100 triangles (HIGH; the old seven
icosahedra 140) and 40 (LOW; seven octahedra 56). Welded (indexed: each vertex shaded once, ~52 / ~22 vertices where the old
crown ran 420 / 168), each vertex given its own lump's round normal as the old lumps had; the same trunk, welded.
`__g.world.setEnvCanopy(on)` swaps on the same page. Blind A/B, two fresh critics, 15 pairs (MIST RIVER, UNDERSTORY at
HIGH; THUNDERHEAD at LOW: chase slow and fast, menu, views from the ground): 4–1 and 3–3, the rest ties.

| same page, frozen at 8 s | old | new |
|---|---|---|
| MIST RIVER, LOW SwiftShader (7) | 200.2 ms | 199.8 ms |
| THUNDERHEAD, LOW SwiftShader (7) | 209.4 ms | 206.8 ms |
| MIST RIVER, HIGH M5 (7) | 5.00 ms | 4.86 ms |
| triangles, MIST RIVER LOW / HIGH | 1,125k / 5,159k | 1,114k / 5,126k |
| draws | equal | equal |

Equal within noise: since the crowns behind and beside the camera stopped being drawn (World.cullCanopy, the first pass)
the crown's own vertices are no longer what a weak GPU waits on here.

**CINDER's scatter** (art/env/sculta/cinder.mjs): charred → a burnt snag (a tapered trunk, stubs of branches, a fallen stick;
was a sheaf of seven four-sided rods), vent → a rim of crusted lumps round the glow (was a smooth torus), sulphur → a low
crust of blisters, one shell. Per instance 112 → 44, 120 → 70, 80 → 30 triangles. Blind A/B, two fresh critics, 16 pairs
(CALDERA, FAULTLINE: telephoto, chase slow and fast, menu): 12–0 and 11–1. Their note taken after: the snags thicker and
charcoal-black (thin brown poles at range).

| CALDERA at 8 s, same page | old | new |
|---|---|---|
| LOW, SwiftShader (7) | 135.0 ms | 134.7 ms |
| HIGH, M5 (7) | 2.48 ms | 2.41 ms |
| triangles, LOW / HIGH | 502k / 2,341k | 444k / 2,101k |
| draws | 115 / 259 | same |

**POLAR SHELF's snowman** (art/env/sculta/polar.mjs): three rolled balls (decimated, a little lumpy), coal eyes and buttons,
a carrot nose, stick arms and a brimmed hat — 192 triangles (old: three smooth spheres, a cone and a hat, 412, and no
face but a nose). Blind A/B, two fresh critics, 7 pairs (FROSTLINE, WHITEOUT: telephoto with the other props hidden on
both sides — they always stood in front — and the normal scene): 5–0 and 5–0. Their notes taken after: eyes and buttons
set half into the snow (they stood out of the outline in profile), arms out to the sides (rising, one crossed the face),
fewer, larger facets, whiter shade.

| FROSTLINE at 8 s, same page (the snowman alone toggled) | old | new |
|---|---|---|
| LOW, SwiftShader (7) | 154.0 ms | 143.2 ms (noisy; 6 of 7 pairs lower) |
| HIGH, M5 (7) | 3.25 ms | 3.29 ms (noise) |
| triangles, LOW / HIGH | 421k / 2,221k | 412k / 2,204k |
| draws | equal | equal |

## 2026-12-13 19:30 — Retina HIGH across courses (frozen frame, 1512×900 @2, M5; load ~4–6)

After the environment merges (two Sculta passes) and the party work, every course measured is inside 120 fps
(8.33 ms): SPRINT 8.07, FLASH FLOOD 7.94, MIST RIVER 7.28, FROSTLINE 7.14, GREENWAY 6.56, CALDERA 6.48, ICE CAVE 6.48,
YAKOU 5.06, LANTERN 4.97, SKYWAY 4.64 ms. (FLASH FLOOD's 8.9 earlier today was the machine's load: the same build reads
7.94 in a quiet window.) At Retina size the final post pass is the largest single cost (~3.4 ms of FLASH FLOOD's
frame: one read in the calm middle, eight at the blurred edges, a four-read sharpen); the cuts left (dropping the
sharpen at DPR 2) would change the look, so it stays.

## 2026-12-13 (late) — Sculta props, third pass (branch env-sculta3)

**The scatter's decorative stones** (art/env/sculta/rocks.mjs; scatter only — it never collides; no course obstacle,
spire, mesa or butte touched): pebble (RED MESA, CINDER) 20 → 14 triangles, rock (RED MESA) 36 → 24, boulder (a
mountain's) 20 → 28 — each two or three stones remeshed into one, cut flat underneath so it sits on the ground, darker
toward it. Blind A/B, two fresh critics, 15 pairs (SPRINT, CALDERA, AVALANCHE): 5–3 and 4–3, the rest ties. CINDER's pumice
(the same rock shape) lost on both critics' cards — its stones read as cut blocks there — and keeps the old shape.

| same page (pebble + rock toggled alone), frozen | old | new |
|---|---|---|
| SPRINT, LOW SwiftShader (9) | 182.1 ms | 183.7 ms (noise: pairs split 4–5) |
| SPRINT, HIGH M5 (7) | 4.07 ms | 4.09 ms |
| triangles, LOW / HIGH | 684k / 1,858k | 674k / 1,839k |
| draws | equal | equal |

A small change either way: kept for the look (a narrow win), at equal cost.

**CINDER's cinder heaps** (art/env/sculta/cinder.mjs heap_a): a slumped pile of clinker — a main mound and lobes slid off
it, one shell, cut flat underneath — 40 triangles (old: an icosahedron pushed about, 80). Blind A/B, two fresh critics,
8 pairs (CALDERA, FAULTLINE: telephoto, chase slow and fast, menu): 3–1 and 3–1, the rest ties (heaps are invisible at
speed).

| CALDERA at 8 s, same page (heaps toggled alone) | old | new |
|---|---|---|
| LOW, SwiftShader (7) | 140.9 ms | 141.1 ms |
| HIGH, M5 (7) | 2.29 ms | 2.27 ms |
| triangles, LOW / HIGH | 445k / 2,096k | 440k / 2,077k |
| draws | equal | equal |

**POLAR SHELF's snow mounds and drifts** (art/env/sculta/polar.mjs mound_a, mound_flat — the mountain's lower): wind-laid
heaps of four overlapping lobes, one shell, cut flat underneath — 100 triangles (old: a lumpy half-sphere, 132; close up
drawn refined at ~16×, now as made). Blind A/B, two fresh critics, 10 pairs (FROSTLINE, AVALANCHE: telephoto, chase slow
and fast, menu): 5–0 and 2–3 (7–3), the rest ties. A first try at 48 triangles read as ice, not snow, and was not shown;
after the critics the shade is whiter (they read the faceted ones as grey ice).

| same page (mounds + drifts toggled alone), frozen | old | new |
|---|---|---|
| FROSTLINE at 8 s, LOW SwiftShader (7) | 210.5 ms | 208.8 ms |
| FROSTLINE, HIGH M5 (7) | 5.88 ms | 4.94 ms (noisy) |
| triangles, LOW / HIGH | 412k / 2,237k | 403k / 2,203k |
| draws | equal | equal |

## 2026-12-13 (night) — Sculta props, fourth pass (branch env-sculta4)

**POLAR SHELF's and the mountain's ice chips** (art/env/sculta/ice.mjs; scatter only, never collided with): a chunkier
four-sided pyramid, its point leaning off-centre and its base longer one way, flush on the ice — 6 triangles (old: a
regular octahedron half sunk, 8, its widest point and lower facets above the ground). Round 1 (two thin shards a chip,
and two-plate flakes) lost 0–11 and 0–10: paper fins, sharks; dropped, the flakes keep their old shape. Round 2, two fresh
critics, 7 pairs (FROSTLINE, AVALANCHE: telephoto, chase slow and fast): 4–0 and 4–0 — the old ones hovered like gems,
these sit in the ice.

| FROSTLINE at 8 s, same page (chips toggled alone) | old | new |
|---|---|---|
| LOW, SwiftShader (7) | 173.3 ms | 175.5 ms (noise: pairs split) |
| HIGH, M5 (7) | 4.26 ms | 4.10 ms |
| triangles, LOW / HIGH | 397k / 2,198k | 396k / 2,196k |
| draws | equal | equal |

Tried and dropped: the world's pebble field (world.ts pebbles()) as a welded 14-triangle Sculta cobble — 0.01–0.08% of
pixels changed on 12 close views (the field is sparse and small) and the frame cost did not move (SPRINT LOW 149.7 vs
149.8 ms, HIGH 2.48 vs 2.47): nothing to show for it.

## Open (art/perf leads, 2026-12-13 night)
- Speckle on rock and ice-chip faces, the same in old and new props (env critics, passes 3–4): likely shadow acne —
  src/shadow.ts compares with a constant bias (0.35 m near map, 3 m far) and no slope term, so steep faces lit at a
  grazing sun angle self-shadow in texel-sized spots. Fix to try: a slope-scaled bias or a normal offset (callers would
  pass the normal to sunShadow). Needs same-frame on/off shots to confirm before touching it.
  → Checked 2026-12-13 23:15: AVALANCHE boulder and ice-chip close-ups, the same frozen frame with the sun shadow off and
  on, are identical — the mottling is the materials' own noise texture (a style choice), not acne. Nothing to fix.

## 2026-12-13 21:15 — since the last push (aefbb0d), weak GPU: faster on every course

SwiftShader LOW 960×540, frozen frame 8 s in (tools/ablate.mjs ONLY=1 SW=1), the last pushed build (served from a
worktree on :4499) alternated with today's (:4417), two pairs each, means:

| course | last push | today | |
|---|---|---|---|
| THE SPRINT | 141.3 | 133.5 | −6% |
| GREENWAY | 85.6 | 82.6 | −4% |
| MIST RIVER | 175.4 | 156.3 | −11% |
| THUNDERHEAD | 148.2 | 129.5 | −13% |
| FROSTLINE | 94.2 | 90.8 | −4% |
| YAKOU | 154.7 | 127.4 | −18% * |
| ICE CAVE | 171.0 | 153.9 | −10% * |
| CALDERA | 134.3 | 135.8 | ±0 * |

(* today's build timed with party discovery booting — the first sweep — so its numbers there are if anything high.)
The first sweep, without `nonet`, read today's build 6–25% *slower* on most courses: the party's discovery (STUN probe,
broker and relay sockets, from 1 s after load) overlapping the timing window. Closing the finder on a running page
changes nothing (126.2/127.9 → 126.8/127.5 ms), so it is a boot transient, not a running cost — time builds with
`EXTRA=nonet`. On the same frozen frame the space polish's longer plumes cost 0.24 ms (both builds' flames toggled).

## 2026-12-14 — the ground on LOW: where its cost is, the rings culled per camera (merged, 23c897c), and the open world's places compiled out

Where FLASH FLOOD's ground cost goes (SwiftShader LOW 960×540, frozen at 8 s, `nonet`, same page, the ground's shaders
patched in place and re-timed against the original, 5 pairs each):

| change to every ground material | frame Δ |
|---|---|
| fragment shader replaced by a flat colour (all its per-pixel work) | −25 to −27 ms |
| normals without their two extra height samples (2 of 3 height evaluations a vertex) | −5.1 ms |
| the river test's 12 extra land samples a vertex | −1.5 ms |
| LOW's detail branches compiled out (`uDetail > x` → false) | −0.8 ms |
| any one per-pixel feature (sun shadow, cloud shadow, glints, wake, LOST CITY / CLOUD FOREST free-roam code, second sand read, fog's cloud layer) | −0.3 to −2.4 ms each, within noise |
| the world-cut discard removed | +2.0 ms (noise) |

So the ground's per-pixel shading is ~15% of the frame and is spread thin: no LOW fragment path is worth a define on its
own (the detail branches already cost under 1 ms). The vertex side was the lead: every ring was drawn whole round the
camera, and each vertex runs the height function three times.

**Blocks culled per camera** (world.ts ringGeometry / blockCull): the rings' (and the map ground's) cells in blocks, the
triangles of each block together in the index; before each camera draws a ring, its blocks are tested against that
camera's frustum (tall boxes, −6 to +16 km), and only the runs of seen blocks drawn (≤ 8 draws). Same-frame on/off:
pixel-identical.

| same page, cull off → on (7 pairs, all faster) | LOW, SwiftShader | HIGH, M5 |
|---|---|---|
| FLASH FLOOD | 170.7 → 162.2 ms (−8.6, −5.0%) | 3.37 → 3.22 ms (−0.15) |
| THE SPRINT | 135.4 → 127.4 ms (−8.0, −5.9%) | 2.42 → 2.29 ms (−0.13) |
| MIST RIVER | 164.3 → 155.2 ms (−9.1, −5.5%) | |
| FROSTLINE | 97.6 → 89.8 ms (−7.9, −8.0%) | 2.27 → 2.15 ms (−0.12) |
| CALDERA | 107.6 → 100.7 ms (−6.9, −6.4%) | |
| triangles drawn, LOW (SPRINT / FROSTLINE / CALDERA) | 629k / 359k / 376k | 548k / 278k / 299k |
| draws, LOW | 101 / 88 / 88 | 111 / 93 / 93 |

Look: same frozen frame, cull off and on, 4 views (menu, slow, fast, close): pixel-identical on FLASH FLOOD, SPRINT, MIST
RIVER, FROSTLINE and CALDERA at LOW. At HIGH the first pass showed up to 0.1% of pixels changed on a far butte (SPRINT);
the same frame drawn twice with culling *off* showed the same change — the first frame after a view is placed still
settles (the A/B tool now draws two frames first). After it: culling off vs on identical.

**The open world's places compiled out of the ground while none is on** (World.setFreeOff, FREE_OFF): every world's
ground carries its open-world places' code (MONSOON: CLOUD FOREST, LOST CITY, FLASH FLOOD's valley; RED MESA: THE
CROSSING; POLAR: BLACK ICE; CINDER: EJECTA, SULPHUR SPRINGS; VERDANT: DAWN BALLOONS, GIANTS), gated only by their
uniforms — so every race and the menu paid for them, in each vertex's three height samples and in each pixel. With
FREE_OFF the nine uniforms are constants 0 and their code folds away; in MONSOON the sky colour's grey underside (its
weight exactly 1 off CLOUD FOREST's region), the fog's two cloud-layer terms (weight 0) and the moss block are skipped
outright. Same frozen frame, off/on: identical but for 0–3 pixels a view at one level (rounding).

| same page, FREE_OFF off → on (7 pairs) | LOW, SwiftShader | HIGH, M5 |
|---|---|---|
| FLASH FLOOD (CLOUD FOREST, LOST CITY only) | 163.7 → 153.1 ms (−10.7, −6.5%, 7/7) | 3.12 → 2.99 ms |
| MIST RIVER (the same) | 160.1 → 151.4 ms (−8.7, −5.4%, 7/7) | 3.11 → 3.01 ms |
| THE SPRINT (all nine) | 122.3 → 120.5 ms (−1.9, 6/7) | |
| FROSTLINE | 95.9 → 93.4 ms (−2.6, 6/7) | |
| CALDERA | 98.0 → 96.3 ms (−1.7, 6/7) | |
| GREENWAY | 77.3 → 76.3 ms (−1.0, 6/7) | |
| triangles, draws | equal | equal |

Re-timed with the warm-up, rebased on main 8d758c1 (all nine places): FLASH FLOOD 159.8 → 151.6 ms (−8.3, 7/7), MIST
RIVER 163.0 → 152.2 ms (−10.8, 7/7), THE SPRINT 158.1 → 154.8 ms (−3.3, 6/7).

A define, so made cold the first switch into FREE ROAM or HUNT compiled the other build: FLASH FLOOD, one frame, 0.33 s on
the M5 and 5.9 s on SwiftShader (switching back and forth after that took 2–4 ms: three keeps both). So the other build is
now made while the title idles (main.ts warmFreeBuild, 1.5 s after boot): its programs issued for every ground material
in use and linked off the main thread (KHR_parallel_shader_compile), then the title's next two frames drawn with it — the
same picture, the places' uniforms being 0 — so the GL layer finishes it where it is really drawn. (A 4×4 draw, as
compileAll does, or a draw into the scene's own target, left 3.0–3.4 s of SwiftShader's 5.9 at the switch: its pipelines
are built for the real frame's state.) Checked: FREE ROAM clears FREE_OFF and sets its places' uniforms; a race sets it
again; after the warm-up the switch makes no new program (83 before and after).

| the first switch, FLASH FLOOD | before the warm-up | after |
|---|---|---|
| ground alone, frozen frame, SwiftShader LOW (one frame switched vs plain ~145 ms) | 5,908 ms | 152 ms |
| ground alone, same, M5 | 332 ms | 3 ms |
| real FREE ROAM / HUNT switch, M5 HIGH, first frames (main: 39, 16 / 43, 13 ms) | 178, 101 ms | 46, 16 / 44, 17 ms |
| the title on the M5 while it warms (from ready) | — | one 107 ms frame at 1.7 s |

SwiftShader's real switches are dominated by first draws the game already has on main (single runs, main: FREE ROAM
3.5 + 1.4 s, HUNT 2.0 s; this branch 3.3 + 2.1 s, 3.2 + 1.2 s) and vary by seconds run to run; its title already stalls
~35 s in first draws on main, and the warm-up adds ~5 s there (the ground's other build drawn) — moved off the switch.

Not done (measured, not worth a change alone): a LOW `#define` for the detail branches (−0.8 ms, and uDetail also follows
the adaptive quality steps mid-race, where a recompile would stall); fewer normal samples a vertex (−5.1 ms before culling,
but it changes the lighting: needs critics).

MONSOON's sky colour (terrain.ts skyColor, the CLOUD FOREST line) mixed in the grey underside with weight
`1 − smoothstep(…) · cfRegW(camera)` — 1 wherever the camera is outside CLOUD FOREST's region. Fixed on its own branch
(cf-sky): blind critics took the darker sky on MIST RIVER, FLASH FLOOD, UNDERSTORY and LOST CITY 22–7, but not on
THUNDERHEAD (4–12), which keeps the old weight. FREE_OFF's sky line here assumes the old weight (exactly 1 off the
region): with cf-sky merged it becomes the grey underside under STORM only, and nothing otherwise.

Whole build against main (d04b4ff, served from a worktree on :5618), FLASH FLOOD, tools/ablate.mjs ONLY=1 SW=1 LOW
960×540 `nonet`, alternated, two pairs: main 163.9 / 165.6 ms, this branch 153.5 / 154.5 ms — −10.7 ms (−6.5%). (Less
than the two same-page results added up, −17.6 ms from 170.7: separate pages don't freeze the same frame — among other
things the minimap redraws on every other frame, so a frozen page either times it on every draw or never.)

## 2026-12-14 — HUNT on Retina HIGH (M5, frozen frame, 1512×900 @2, `nonet`; tools/ablate.mjs MODE=hunt)
Frame 11.5–12 ms (GPU timer, drifts with the GPU's clock over a run — re-read the "on" column, not the first line).
The final post pass is about half of it: the whole scene off −5.9 ms, the final shader made trivial −5.9 ms. Inside it
(POST=1, same page, A-B-A): sharpen −2.2 to −2.4 ms (a race: −2.2), the motion blur −0.7 to −1.0, everything else
within noise; a no-op recompile (`noop`, one space added) 0.07 — an earlier run where every toggle read −2 to −4 ms was
the GPU clock settling, not the toggles. Not changed: sharpen's four reads are the look (and a user slider); a cheaper
kernel (bilinear corner taps) would change it — critics first if ever. The CPU side with 24 bots at 4× throttle
(mpload.mjs CPUPROF=1) is spread thin: updateMatrixWorld, draw submission, updateHud, world.update each ~0.1–0.15 ms a
frame at 1×. SwiftShader runs today were unusable (load 9–12 from other processes: base frame 115–224 ms).

## 2026-12-14 (night) — big wrecks (7b421da): what a Mach 10 crash costs
The same staged crash (the ship ~4 km short of THE SPRINT's rock 3, burner on), rAF frame times 2 s before the hit and
400 frames after (scratchpad wreckperf.mjs; title idled 4 s first so the warm-ups have run):

| | before the hit | after, median | after, p95 | worst frame |
|---|---|---|---|---|
| M5 Retina HIGH (1512×900 @2) | 6.9–7.0 ms | 8.3–8.5 | 13.4–14.4 | 31–39 ms |
| SwiftShader LOW 960×540, the build before | — | 137 | 296 | 1,960 ms |
| SwiftShader LOW, now | — | 123–140 | 300–317 | 2,850–3,690 ms |

The worst frame on SwiftShader is the first crash's first draws, already ~2 s before; its extra second could not be
pinned (camera off: 3.7 s; effects off: 2.8 s — inside SwiftShader's run-to-run spread). The one new program (the shock
bubble) is drawn unseen on the title (bigWrecks.warm); before that warm-up the first wreck read 4.1 s.

## 2026-12-15 — living-world events, wake streaks, pilots
- Events are meshes (the particle pools fade with distance). Frozen frame, SwiftShader LOW 960×540, the event's
  meshes off/on ×5: sandstorm (4 km) +4.6%, eruption (6 km) +4.0%, aurora +0.9%, lightning and meteors within noise.
  Plume and rain stop drawing within 700 m (faded to nothing there); event programs compile on the title.
- Events' impacts (meteors, lava bombs) are `BigWrecks.blast` (a fireball only) within 6 km and a glow beyond: through
  `add()` a shower filled the 4800-puff smoke pool.
- The soft scatter's wake loop runs only inside the wake's bounding box (`uWakeBox`); WAKE_N 32 (uniform budget).
- Per-frame garbage removed from the pilot and wake loops (pooled candidates, no slice/map/filter).

## 2026-12-15 (later) — the puffs pass
All on SwiftShader LOW 960×540 (the weak-GPU stand-in), frozen frames, things toggled alternately; the M5 for hitches.
- Puff shader (src/puffs.ts): fog per puff, not per pixel (applyFog is affine in the colour: col·A + B from two calls at a
  corner — exact); the noise one lookup of the baked fbm texture (NOISE_TEX) instead of 12 hashes; sun and up in the
  disc's frame per puff (no matrix per pixel); cheap discards first. 300 seeded big puffs drawn alone (`puffBench`),
  old vs new build: 194 → 123 ms (−37%).
- Rain shafts, aurora, the camera veil, smoke trails: fog at the vertices, texture noise.
- Crossing a sandstorm's wall: 14% → 10% of a frame (puffs past the veil not drawn deep in the dust; fewer lens sheets
  on LOW). Under a storm: ~1%. An eruption: within noise.
- Big wreck, 3.5 s in, LOW: 12% → 2% (half the column's puffs, 20% bigger).
- Unchanged and measured: pilots' crafts (within noise), a meteor shower's JS (+0.3 ms a frame), GC 0.1%.
- M5, first appearance of each event and the first Mach 10 crash: no frame over 17 ms (the event programs compile on
  the title; the wreck's smoke shares the puff program).
- Lesson: in-scene ablations on a loaded machine swing ±10–20 ms; for a shader change, a deterministic draw-alone
  microbenchmark built into both builds (old worktree + the same hook) is what settles it.

## 2026-12-15 (evening) — the feel pass: what the new touches cost
- Event draw cost on LOW, old (63f6016, start of the pass) vs new build, SwiftShader 960×540, meshes off/on ×5, medians:
  aurora 4.2 ms (1.8%) → within noise; meteors 4.2 (2.4%) → within noise; lightning 7.0 (1.8%) → 6.4 (1.6%). LOW now
  draws 3/5 aurora curtains, 5/8 rain shafts, ~60% of the meteors.
- Additive particles and the events' glows discard the quad's corners and their invisible pixels (exact, ~a fifth of
  every quad's fill). Not timed alone: the particle pools sit outside the events' draw-alone hook.
- Lens rain under event storms (Rain reused, 400–1000 streaks), pilots' engine voices, chatter, dodges: no frame over
  16.8 ms on first appearance (M5, rAF gaps; the rain's program compiled in the early warm-up).
- A race's JS: 1.8 ms median a frame, p95 2.4; nothing from the batch among the top functions. Free roam with pilots and
  an event: 1.23 style recalcs (0.17 ms) and 0.67 layouts (0.07 ms) a frame. Pilot tags write their distance only when
  the shown figure changes and measure their width only when their words do.
- Trap: `__g.pilotGo` teleports you; in YAKOU that rebuilds the blocks around you (an 80–150 ms frame). Not a pilot
  cost — traced, pilots make 0 blocks in 6 s of normal play.
- Garbage (CDP sampling heap profiler incl. GC'd objects, free roam LOW with pilots out and a storm on, 6 s): 368 MB,
  84% of it in `World.surfaceAt` — a closure (`rad`) declared in its loop over every landform gave each iteration a
  context of its own, boxing the doubles it captured. As a module function (`skirtRad`): 69 MB (−81%), same heights
  (checksum over 77,763 points equal to the old build). Pilots made it worse: 2–3 calls each per frame.

## 2026-12-16 (night) — perf-only pass: program swaps, GC, CPU ×4, the ground on LOW
- Program re-checks (three getParameters + cache key) every frame: the crystal beams (transparent + DoubleSide: three
  draws them twice, flipping needsUpdate each pass) and the gorge walls / LOST CITY ruins (plain meshes on the
  instanced landforms' material: the program swapped at every instanced↔plain switch, interleaved by depth). Beams
  forceSinglePass; walls and ruins on `World.mesaTwin()` (same programs, nothing new compiles: 102 = 102, 105 = 105).
  Re-checks 600 → 0 per 5 s; CPU small (~0.05 ms a frame on LOST CITY). Find them: hook Material.needsUpdate and
  customProgramCacheKey through the vite deps URL (scratchpad needsupd.mjs, progcheck.mjs, passkey.mjs, plainscan.mjs).
- GC (Chrome trace, free roam, M5): ~3 ms per 10 s both before and after the surfaceAt fix; minor GCs 10–11 → 3 per
  10 s; longest pause 2 ms. No leak: +0.4 MB retained over 70 s; heap sawtooth 134–157 → 131–139 MB.
- CPU ×4, LOW race: p50 5.2–5.5 ms, p99 8.1 (= 12-12). Its one 22 ms "sim" frame is the autopilot crashing through a
  spire at t 4.67 (startCrash 21 ms ×4), inside the crash's hitstop — a test artifact.
- V8 never optimizes `frame` or `simStep` (12 s of racing, --trace-opt: no marking at all — too big); their callees get
  Maglev. `frame`'s own body is ~4% of the busy JS and 4–7 MB/s of garbage (27% of a GREENWAY race's). Lead: carve
  self-contained blocks out of `frame` so it and they optimize.
- GPU, FREE ROAM LOW (SwiftShader 960×540, ~147 ms): pilots 0%, wake 0%, crystals 2%. The ground's near (129²) and mid
  (201², 1.5–24 km) rings: 32 + 35 ms, ~49 ms of it per pixel (480×270 split). Ground-shader ablation (runtime source
  edits): a flat ground saves 59.5 ms; fbmT 7.9, vnoise 5.0, applyFog 1.9, skyColor 1.5, sunShadow 1.3; ~40 ms in
  main's own texture reads and math. Lead — any cut changes the look, so it needs side-by-side frames per biome.
- Tried, no gain: the sky drawn after the opaques with its depth at the far plane (early-Z): 139.9 vs 140.7 ms.
- Forcing V8 to optimize `frame` (Chrome --js-flags --max-optimized-bytecode-size / --max-maglev-optimized-bytecode-size
  raised: frame then Maglev-optimized) left frame JS unchanged (CPU ×4: 5.70 vs 5.60 / 6.10 ms) — splitting `frame` is
  not worth it. No deopt loops (production build: no function deoptimized more than once in a race).
- HIGH / MEDIUM: the sun shadow's depth override material swaps its instanced/plain programs ~7× a frame in a race
  (~0.05 ms): inherent to one overrideMaterial for both kinds; left.
- Ground-shader candidate: three per-pixel reads of a texture's 1×1 mean (texture2D(t, vec2(0.5), 20.0) for sand,
  gravel, clay) → uniforms read back from the GPU once: 3.5–9.6 ms in a 136–170 ms frame on a loaded machine (control
  ±3) — re-measure when calm before doing it.
- Done (e9b5698): the ground's three per-pixel 1×1-mean reads → uniforms read back once from the GPU at load (`texMean`
  in world.ts: the same texture2D call into a float target). LOW free roam, SwiftShader 960×540: −6.0 / −7.2 ms of
  ~140 (same-page A/B, old reads restored at runtime, no-op control −0.4). Frames: frostline 0 values differ; sprint
  0.2% of values by ≤5/255 (two of the old reads sat in branches, where derivatives — and so the mip — are undefined).
- GREENWAY free roam, LOW SwiftShader: ~298 ms a frame (2× SPRINT); its ground only 42 ms (14%) — the props/trees
  dominate there, the next pass's place to look in the forest worlds.

## 2026-12-16 — forest worlds on LOW (SwiftShader 960×540)
- The gorge's pines (WHITEWATER's tree line, the arches' trees: 7,908) were drawn every frame wherever they stood: now
  culled to the view (CulledSet, bf69f53): GREENWAY free 290 → 205 ms, WHITEWATER race 258 → 183 ms.
- Then on LOW only, drawn to 7 km, shrunk in over the last fifth (7e66136 — the user chose it from side-by-side frames;
  10 km under the governor's deepest cut): WHITEWATER race 169–193 → 111–125 ms, GREENWAY free 203–206 → 149–154 ms.
- Measured and left by the user's choice: MONSOON's ground cover (spread over 8 kinds; range 0.42 → 0.32 −4%, → 0.25
  −10% with visible thinning); the desert ground's noise (~2%, look-changing). MONSOON's canopy already culled to a
  widened view cone (2,000 → ~700).
- Race survey (LOW, frozen at 6 s): balloons/timberline/greenway 72–78 ms; canyon/frostline/sprint/caldera/magma 88–104;
  thunderhead/lostcity/neon/giants 123–135; mistriver 143, cloudforest 150, WHITEWATER 159 (before 7e66136). One 657 ms
  riverrun reading did not reproduce (87–93 ms).

## 2026-12-16 (later) — the living-world events, and where CLOUD FOREST's LOW frame goes
- Events from inside, LOW SwiftShader 960×540, the events' group on/off ×7 interleaved (evperf): sandstorm and meteor
  shower within noise (±7 ms), aurora ~2%, eruption ~3.6%, lightning ~6% (16.6 ms); updates ≤0.8 ms p95. Eight meteor
  impacts at once: 2.7–4.7 ms of ~150 (≤3%); no program compiles when any event appears or lands.
- Lightning: deep under the storm its puffs and rain shafts past the distance its murk closes (~97% at 2.6 km) are not
  drawn, faded over the last quarter (as the sandstorm's wall): 240 → 28 puffs at its middle, the puffs' cost ~8 ms →
  <1 ms; same-moment frames with the cull off/on match (evCull hook). Per-layer: tools evPart.
- tools/ablate.mjs: REPS=n (each toggle A-B-A n times, median + spread) and ONLYT= — single A-B-A reads swung ±100 ms on
  a loaded machine (a whole scene off "costing" 207 ms); with REPS=5 the spreads are a few ms.
- CLOUD FOREST race, LOW SwiftShader (REPS=5): scene ~207 of ~215 ms; world statics ~91 ms — the ground's rings
  (#6 24 km 17 ms, #11 10 km 27 ms; plus the terrain toggle's 6 ms ≈ 50 ms), the karst towers and mesas ~30 ms
  (~151k triangles, already view-cone culled in Wrapped.update), pebbles ~9 ms; scatter ~25 ms; sky ~10 ms. All pixel
  work with no look-free cut found (the ground's noise is a mipmapped texture read already; MONSOON's scatter density
  was the user's call) — left.
- 2026-12-16 evening — the scorch marks' cost on every ground pixel: lava bombs landing every ~0.45 s by the vent kept
  all eight scorch slots full and every ground pixel ran the full mark loop (a smoothstep and a length per mark before
  rejecting it): the eruption's LOW SwiftShader frame had grown 260 → 412 ms. Bombs no longer scorch; the loop rejects
  a far mark first by a squared distance. Eruption back to 238 ms (no event 218). Lesson: a per-pixel loop in applyFog
  runs on every ground fragment — anything there needs a cheap reject first, and its slots must not fill with things
  nobody sees.

## 2026-12-20 — a 1.75 s mid-race freeze: shaders warmed at 3 s
- tools/stutter.mjs on THUNDERHEAD (LOW, 1920×1080): one frame of 1,751 ms and one of 293 ms ~2 s into the race, 10
  programs linked during it. scratchpad progprobe (program list at GO vs each 250 ms, matched to objects through
  renderer.properties — hook __g.sceneRef) named them: the weather events' meshes (ribbons, glows, puffs, veil, deck,
  shafts), the wake's and the event rain — compiled by the "warm" when the game clock passed 3 s. A world raced straight
  after its boot (NEXT COURSE, a quick start) ran it mid-race, and the wake's first draw waited behind them.
- The boot's compile (compileAll) only compiles what's visible and those meshes were hidden — hence the late warm. Now
  they're shown for the boot's compile and hidden again: mid-race links 10 → 0, worst frame 1,751 → 81 ms (the first);
  none on sprint, greenway, magma; boot unchanged (c-scene ~50 ms either way, totals within noise, 3 interleaved reps).
- Lesson: anything first drawn after the boot needs compiling with it — a time-based warm lands mid-race in a world
  started straight away.
- Same day, the other open hitches. tools/handover.mjs's frame gaps are contaminated by its own screenshots (headless
  Chrome stalls ~100–300 ms per shot); without them (scratchpad handover-noshot, 2 runs): ORBIT → planet switch
  217–250 ms, the planet's background boot before it 67–183 ms stalls over ~4 s, the climb out ≤100 ms. The 0.4–1.25 s
  stall seen once before does not reproduce. ORBIT's START alone: one 83 ms frame, no program links. Left: the remaining
  stalls are the known cost of a world booting behind the one flown (already sliced).
- All 34 other courses: no program links in a race's first 5 s (scratchpad progprobe).
- Hitch probes (tools/stutter.mjs, 30 s, LOW 1920×1080) on ejecta, cloudforest, lostcity, neon, giants, mistriver: no
  mid-race program links; the race's first frame 70–180 ms is the minimap's first draw (in play it lands on the grid's
  first frame — the minimap is on from the grid); one-off 277/309 ms render stalls on lostcity/mistriver at 0.7 s did not
  reproduce in 4 reruns (max 77–93 ms).
- Garbage (V8 heap sampling, CDP, scratchpad allocprof): CLOUD FOREST 41 MB/s, 16 MB/s in the array iterator's next() —
  the course height functions' array destructuring (for (const [a, L, ph] of …)) on every ground read. Indexed: 41 → 22
  MB/s; heights bit-identical, determinism identical. Left: 7–8 MB/s self-allocated in frame() on the jungle/forest worlds
  (closures and boxed numbers; at a real 120 fps a ~1 ms scavenge every few seconds).
