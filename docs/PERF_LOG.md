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
