# AVALANCHE — outrun the snow

POLAR SHELF's mountain course: a 150 km downhill sprint from a bench under the headwall to the shelf, with an
avalanche loosed from the cornice above the grid as it forms. Fall behind the snow and you're buried — out of the race; the field
shrinks as it goes. (The player picked it from four new-race ideas, 2026-11-30: "something fun, unique".)

## The mountain (src/mountain.ts)
A course with `mountain` stands on its own massif: one height tile added to the world's ground (`setLand` — the
gorges' mechanism, without their walls or caves), built at boot before the course, so its gates, pads and towers
stand on it. Along the line the floor falls as `mountain.top(z)` says; across it the floor is a shallow trough
`half(z)` wide, then the valley's sides climb `wall(z)` metres in rock-broken slopes to the ridges, and past them
the massif's outer flanks fall to the shelf, so from the summit the plain lies far below.

| section | km | height | what |
|---|---|---|---|
| (the headwall) | −12.5–−1.2 | 5,100 → 3,240 m | behind the grid: the cirque the snow comes down, steepening to a cornice (the intro) |
| THE CORNICE | 0–6 | 3,200 → 2,580 m | the grid just under the summit; at 2 km the first rollover — the ground breaks away, 600 m in 3.5 km |
| THE COULOIR | 6–26 | → 1,950 m | a chute; at 12 km the second rollover (500 m) into it |
| THE TERRACES | 26–70 | → 1,050 m | straight; four serac steps cut into the floor — 170 m over 110 m, the lip curving downhill to the sides, a kicker |
| THE ICEFALL | 70–112 | → 350 m | the third rollover (450 m) into it; ice towers to weave (1.8–3.8 km apart) |
| THE RUNOUT | 112–150 | → the shelf | the fourth rollover (250 m); the crest falls away and the valley opens onto the plain |

The descent is concentrated in the rollovers (steepest at the top, 12–34%: over each, the valley opens below you);
the benches between are nearly level. (Spread as 1–5% grades it read as level ground — the critics, twice.) The
ridges keep a level crest (~4.2 km), so the valley deepens as you descend — walls of ~1 km at the start, over 3.5 km
in the icefall — until the crest falls away past 100 km. (Walls shrinking with the floor read as climbing out.)

The massif round the valley (2026-12-01, sculpted with a landscape critic and a race-course critic, two rounds):
- **The valley's walls**: a U-trough's steep lower wall, its shoulder (a bench 0–1.5 km wide, coming and going), and
  the upper wall steepening to the crest. Each side's crest its own (±20% over ~11 km), the left side's walls a
  quarter wider than the right's (two mirrored sides read as made). Cirques scattered under the crest on both faces
  (2–7 km apart, 0.8–2.5 km round: flat floors, back walls up to the crest — between two the crest is a knife-edge,
  where three meet a horn), hanging side valleys down the upper wall, shallow cols every 8–20 km.
- **The head**: the walls close round the valley's end in an amphitheatre, 1.75 km over the cornice, ~3 km out, its
  rim rising and falling with the angle, teeth on it and a horn behind (the highest point, ~7.9 km).
- **The crest**: nine great summits (pyramids, arêtes on their corners — to ~6.9 km at km 64) and lesser peaks
  scattered 5–13 km apart along both crests; down the tail the range steps down (~4, 3, 2, 1.5, 1 km) instead of
  dying at the runout, rock (nunataks) through the ice field either side.
- **The outer flanks**: concave to an apron, the front lobed in and out; two outlet glaciers from cirques.
- **Erosion**: everything off the floor is eroded by a filter on the slopes' own directions (after Clay John's
  "eroded terrain noise"): valleys and spurs down every slope, branching as they go — 3 octaves, ~4 km / 1.5 km /
  700 m apart, the first ridged (sharp arêtes, rounded hollows), each octave's depth bounded by its spacing — and
  fine gullies (700 / 330 m) in patches. The crests are rounded over a few cells, every cell kept within 14 m of its
  neighbours' mean and the whole smoothed 1-2-1 (a knife-edge one cell wide, across the 60 m mesh's quads, drew as
  a saw on every backlit skyline); the wall's first 180 m, which carries the serac steps out to their ends, is left
  as it is. The race's floor is the tile it was: along the line and at ±40% of its width, 0.00 m.
- **For races to come**: two pairs of passes, each a "Z" through the valley — west at km 24 and east at km 17
  (on the couloir's level floor, off its rollover), west at 86 and east at 94 — each leaving the valley ~45° down
  it and swinging square across the outer flank, its saddle 420 m over the floor and level across a ~2.6 km lip,
  walls under 35°, mouths ~6 km; a glacier falls from each to the plain at ~8–11° (a 2.5 km floor 250 m under its
  banks, lateral moraines, a lobe with its crown off the line). And THE SHELF: an east ledge along the ~700 m
  contour from km 26 to 96, its floor 2.5 km wide falling 900 → 300 m, a low rim breached three times.

The massif is ~2.8 M cells (60 m, 42 × 204 km). It's built in workers in 12 bands of rows (src/landjob.ts
`startMountain`: every band built whole with five rows either side, so the bands join bit-exactly), ~0.9 s of work
(~0.35 s on 6 workers here), and cached in IndexedDB keyed by its code (a later boot reads it in ~70 ms). The
workers build from src/avashape.ts — AVALANCHE's line and shape, with no imports — not course.ts. Its coarse twins
(for the 400 m ring and beyond) are filtered wider than a gorge's and lean 55% of the way to the highest cell in
reach (averaged, far ridges sank and summits melted: from afar a loaf).

The land holds one tile, so a mountain page skips its world's gorge (BLUE HOLLOW's land, built on every POLAR
SHELF page for FREE ROAM). HUNT and FREE ROAM, which ride the world's 72 km wrap, go to another page of the world.
Nothing solid stands on the massif's floor or steep slopes (mesas, boulders, the near field, the course's trackside
blocks): off the steps the rivals fly kilometres hands-off, and those were most of the field's wrecks — and a block's
flat base set on a slope floated.

## The region (src/region.ts)
The user, 2026-12-01: "its like a line, not bad, but expand it more, think ahead trying to fit in more courses". The
massif is now the western rampart of a mountain region ~178 × 234 km, laid out by a race-course designer around seven
future courses that share junctions (scratchpad layout: CONCORDIA, HIGH ICE, THE COL, CAULDRON, SHELF ROAD, MORAINE,
SERPENT):
- **Ranges**: LINK RANGE (off the east crest at km 6, SENTINEL 5.6 km), SW SPUR, SE RANGE (CROWN ~6.7 km), DIVIDE (from
  the 108-E summit), NORTH ARM (from 128-E), NE SPUR, west foothills — crests 3.5–5 km, each on a broad base, steep
  under the crest, its line bent 5–15 km over 50, ridged summits and saddles along it, lesser peaks. (A kilometre
  lower and straight, they read as rolling snow hills in stamped bars beside the massif.)
- **THE DOME**: an ice cap on a plateau (bedrock ~2 km, ice to ~3.1 km, convex, smooth but for 12 km swells),
  nunataks in clusters near its margin, a few broad outlet notches and five outlet glaciers (lobes on the plain).
- **THE CAULDRON**: a basin cut into a highland (~20 × 34 km, its outline scalloped into cirque arcs, floor 520 → 300 m
  overdeepened ~250 m to its middle, walls ~1.7 km), a lake filling its lowest water at 170 m, a roche moutonnée,
  moraine arcs, hanging valleys down its east wall. (The landscape critic, round 2: as laid out, 29 × 74 km and flat,
  it read as a plain.)
- **Troughs**: CONCORDIA (from the cap's NW notch to a lip ~550 m over AVALANCHE's floor at km 119 — its slot cut
  through the massif's east crest), the SERPENT (meandering, radius ~6.6 km), the north and east outlets, the Tongue
  into the basin, side valleys off each (hanging 150–450 m).
- **THE COL**: the third pass — up 1.5 km from the south plain, over a level 1,900 m saddle in the Link Range between
  SENTINEL and WARDEN, down two rollovers into the basin.
- **The apron lane**: a graded bench 2 km wide round the massif's west flank ~13.5 km out, falling 450 → 80 m, 17
  rollers (a 3 km ramp, a 0.2 km lip: 6–9 km hops at Mach 6–7).
- **The passes** (on the massif): E17 and W86 swing up the valley as they go out, W24 and E94 down it, so each pair is
  a true Z through the valley.
- **Lower and broader** (the user, 2026-12-03, after flying it: "less taller more wider and same scale, so the peaks and
  cliffs are less intense"). The tables keep the layout's numbers; `VS` 0.75 scales the ranges' crests and the peaks,
  `WS` 1.35 the ranges' half-widths, the peaks' radii and the troughs' and side valleys' walls; the crest profile is
  rounder ((1 − s)^2.0, was ^2.4), the basin's walls lie back (2.3 km over 6.2, was 2.6 over 4.5), and erosion cuts a
  third of the height to 0.9 km (was two-fifths to 1.2). All of it fades in from 6 to 20 km east of AVALANCHE's line
  (`flat`), so the ranges meeting the massif's east crest are as laid out and the race's floor and walls are unchanged
  (sampled every 100 m to ±1.6 half-widths and 3 km out: 0.00 m, 0.84 m at most 3 km out east). The ice cap's margin
  tapers over its last few kilometres ((1 − ρ^4/3)^0.6; the true ^3/8 fell ~230 m in its last 1%, a cliff of ice), and
  the erosion fades out onto the ice instead of stopping at its edge (that step stood along the margin as a fin).

How it's built: one height field over two grids — the massif's own at 60 m and the region's at 120 m, split by a
weight that's 1 in the fine grid's core and falls to 0 over its last 3 km (`MountainGrid`: the fine grid holds w·H,
the region (1 − w)·H; the shaders and physics add the two). region.ts says what stands where (uplift, then carving);
mountain.ts joins it to the massif before erosion (eroded together), then lays region.ts's smooth things over the
result (CONCORDIA's slot, the lake, lobes, moraines, the apron lane). Nothing of it reaches AVALANCHE's floor: the
floor is the tile it was. The region is ~2.9 M cells (~2.8 s of work), built in the same worker pool as the fine grid,
cached apart; nothing waits for it. In the open world it's added to the free mountain (LAND2); on AVALANCHE's own
page it's LAND2 too (scenery past the race's tile). Cost on LOW (SwiftShader, off/on): noise away from it, +2.5–8%
with it filling the view.

## In the open world (FREE ROAM, HUNT — POLAR SHELF's other pages)
The massif also stands in POLAR SHELF's open world (the player, 2026-11-30: "extend the free world… engineer the heck
of it… on low-end devices the performance changes are none"; 2026-12-01: "make it behave like the gorge… change the
72 km to much bigger… extensive LODs… structure the mountain better to eventually have more races"). Its own land
tile, LAND2 (src/terrain.ts), beside the gorge's: the race's whole massif, as above.
- **Like the gorge**: fixed in the world's frame, so it repeats with the wrap — once in every 288 km now
  (`REBASE` = 4 × `TILE`; `TILE`, 72 km, stays the ground's own pattern). Its frame stands 50–100 km east of the gorge
  (`MTN_AT`). Nothing draws it from orbit (the planet view's lone mountain read wrong from 120 km).
- **LODs**: the 60 m ring to 12 km, the 400 m ring to 24 km, the far land ring (1.2 km vertices) to 60 km, and a new
  ultra ring (3.6 km vertices, the land's ×16 twin) to 150 km, so it's on the horizon from the spawn and from 9–14 km
  up. It stands once it's built (it isn't waited for: you're on the menu, or 50 km off it).
- **Cost** (LOW, SwiftShader, the same frame with it off and on, 7 samples each, medians): from the spawn looking at
  it −1.2%, looking away +1.0% (both noise); 18 km off filling the view +3.8–6.0%, from over it +2.5% — what any land
  on screen costs. The ultra ring: noise.
- **Not in races**: the courses were laid without it (`land2On` in FREE ROAM and HUNT only). Landforms and boulders
  are vetoed where it stands (`LAND_VETO`, per copy, asked again when it turns on or off). AVALANCHE's own page keeps
  sending FREE ROAM and HUNT to another page of the world (its land holds the race's whole massif).

## The look (src/world.ts `MOUNTAIN`)
- Rock on the steep faces (from ~16°): dark granite, warmer bands, snow in the gullies down the fall line; scree
  below; snow where the slope holds it. No polished blue ice nor frozen streams on the massif (they read as lakes —
  flat ground — and on the map as blots in the gates' colour).
- The map (the only orthographic view of the ground) draws the mountain as relief: hill-shaded by the sun, slopes
  greyed, steps dark, faint 100 m contours; its camera sits at 9 km (the ridges stand over 5 km). On it the serac
  lips are dark chevrons across the floor and the snow's front a white band; on the progress strip a white bar.
- The menu's track card is the descent in profile (`drawMountainPreview`): ridges, the snow-filled floor, the
  sections, the steps, the gates, the towers and the avalanche above the start; stats Downhill, Descent, Serac jumps,
  Ice towers.

## Downhill (src/player.ts)
- `slopeG` (800 for AVALANCHE): the slope pulls along the ground, m/s² per unit grade (taken at no more than 7%
  downhill — the pitches run to 26% so you see the descent) — downhill you gain, uphill you pay. The drag above the
  throttle's level sets how fast it carries you; the burner adds on top.
- `dropOff`: a face steeper than 1.4 drops you off its edge (as FREE ROAM's cliffs) instead of riding down it, and
  falling, gravity is 1.8× — the terrace steps are jumps that land on the next terrace.
- The rivals line up for each step (the last ~1.4 s before a lip: no lane change, the nose on the course) and in the
  air keep the nose on their travel (they land straight). Steering for the line in the air they landed crooked and
  spun; hands off, one taking off mid-correction flew 2 km across the valley.

## The intro (src/race.ts `avalOnGrid`, src/main.ts `avalIntroCam`)
The grid is held 10.2 s (`AVAL_GRID`; the first 0.8 under the menu's fade). The snow breaks away under the cornice
11.8 km above the start line as the grid forms, reaches Mach 3 down the headwall in 2.5 s and comes on at that: at GO
it is 2.6 km above the line at Mach 3. (It used to wait, still, 3.2 km up for GO — "have it start a while back… a
tich closer when starting and slightly faster", the player.) The camera, over the chase camera:
- **The shot** (5.6 s): a long lens (16–21°) from 380 m in front of the grid, 70 m up, on the snow breaking away and
  pouring down the headwall; from halfway, down over the field to your ship, nose-on, the lens widening as it comes
  (the snow held large behind). It ends 28 m in front of you and 16 m outside the grid — the rival 45 m ahead in your
  column stood in the picture at 64 m. The HUD and the map are off; the START gate's curtain and the gates' crossbars
  too (seen from in front of the gate, face-on and edge-on, their bloom washed the whole picture out).
- **The swing** (`AVAL_SETTLE`, 1.6 s): round your ship on the outside of the grid to the chase camera, the aim
  turning from the snow to your ship and on to the chase camera's; exactly the chase camera at its end.
- **The count** (3 s): the chase camera, the HUD, the mirror on the snow coming down behind you.

A restart (from a race, not the menu) cuts in late: a 6.2 s grid, 1.6 s of the shot. A replay keeps its grid's length
(`grid` in the file: its inputs count the grid's steps). The snow's place on the grid is a function of the time to GO,
so every grid's length puts it in the same place at GO.

## The avalanche (src/race.ts `stepAval`, src/avalanche.ts)
- It hunts you, and never says so (the user, 2026-12-04: "too easy to outrun… maybe even dynamically without telling
  the user so its always nerve racking with a real possibility of elimination"; then "6km means i dont have a fear… i
  dont want the snow to always hard follow, i want it to chase to try to catch up"). It CHASES: between lunges it hangs
  back — ~7 km early, ~3.2 km late — with its own momentum, so your bursts open the gap and it comes back after you;
  and it lunges — in over ~3 s, close for ~1.5 s, falling back over ~4 s (tiring fast once it's as close as it meant)
  — 7–13 s after the last one ended (how long from where you are on the course: no two races alike, a replay of
  your inputs the same), or at once when you stumble (your speed under ~82% of the pace you've kept). Late, a lunge
  on a clean run comes within ~1–1.5 km (the bar red under 900 m if you falter); never meaning to come closer than
  ~0.25 s at your pace. Metres, not seconds: held in seconds, flat out at Mach 10+ it sat 13–14 km back. It runs at
  the pace you've kept (your speed smoothed over ~3 s), up to Mach 14; RIVALS moves it a few per cent.
- You: buried the moment it reaches you. The rivals: slowest first, a few a race — one about every 11 s from ~26 s
  on — however the field strings out; the others behind its front ride inside the powder (unseen from your seat)
  pulling hard to get out, unless more than ~4.5 s deep (then buried: one that far back still finishing would give the
  game away). (Paced to you and burying everyone it reached, it took the whole ELITE field, "yet the rivals on elite
  all got burried".)
- The field on AVALANCHE drives it as you do: the burner on unless something stands in its own path within ~0.45 s or
  the bend is past the burner's steering (the usual tests had it burning 17–33% of the race, Mach ~8.4 average; now
  61–88%, ~Mach 9.3 — you, flat out, 9.2). Behind you, a rival's pull toward you grows to 1 at 2.5 km and its burner
  to +45%.
- Simulated (autopilot in your seat, one race each): ELITE it stumbled at ~29 s, the snow came within 20 m, it got
  away — 49.2 s, 4 rivals buried, the rest 48.7–49.5 s; HARD it wrecked at 29 s and was buried a second later; NORMAL
  and EASY clean, the snow ~3.1 km back late on average, its lunges to ~1.4 km; 3–5 rivals buried a race.
- A racer it reaches is buried: `finished`, `buried` = the race clock, ranked below every finisher (the later the
  snow took it, the higher). Buried, you get no time, best or medal; the results say how far down it took you.
- The cloud (rebuilt 2026-12-04, the user: "make the avalanche look much better" — it was a 300 m row of cotton balls
  from its face, a thin line from above): 520 billboards round the front (LOW 300), each a clump of billows — five
  spheres melted together, their surface lumped with churning noise, each lump lit on its own (sun on its tops, the
  sky's blue in its shade, a cold blue-grey in its creases and deep in the cloud, a silver edge looking toward the
  sun). The head: billows born at the snow swell as they climb a ~1.3 km face, roll over its top and fall back;
  columns surge up and sink across the valley. Behind it the body, lower and thinner; at its toe a dense grey flow;
  a pale plume lofted high, trailing ~8 km; a faint powder blast thrown out ahead of the face. Each stands on the
  ground under it, fogged, dissolving softly right by the camera, sorted back to front. Loosed under the cornice it
  erupts and grows over 3.5 s. Cost on LOW filling the view (SwiftShader, same page on/off): 7.3 ms (old cloud 9.7).
- Seen: a rear-view mirror at the top centre while the snow is within 6 km — aimed at its front, zoomed in the
  further off it is (a small render of layer 3 — terrain, mesas, the course's solid parts, the sky and its lights,
  the cloud; no ships), drawn on odd frames (the minimap has the even ones), shown every frame; the HUD's
  AVALANCHE bar (how far behind, filling as it closes, red and pulsing under 900 m); a white veil creeping in from
  the edges and the view shaking under 1.4 km; a rumble and a hiss (sound.avalanche) that swell as it comes. Buried:
  the whiteout, BURIED, the results.

## Numbers (NORMAL, the game's pilot in your seat at a strong rival's level)
- The field finishes in ~54–63 s; about three of ten are buried, mostly after a wreck in the icefall.
- Medals: `MEDAL_H.avalanche` = 57 s (gold ~55.3).
- Cost (frozen frame, M5, 1280×720 at DPR 2): WHITEOUT 6.29 ms / 216 draw calls, AVALANCHE 6.85 ms / 189, with its
  mirror drawn 7.55 ms / 205 (drawn every other frame: ~+0.35 ms); the cloud's update 0.22 ms of JS. The banners and
  tips move below the mirror while it shows.
- Tests: tools/bughunt.mjs boots and races AVALANCHE, and runs its time trial.
