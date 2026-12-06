# YAKOU (夜光, "night glow") — the city world

The sixth world: one neon Japanese city over the whole planet, always night. The player's brief (2026-12-05): "a neon
light japanese city… full of neon city", from two pictures — a magenta street canyon of vertical signs over wet asphalt,
and a synthwave mirror-grid canal with a striped disc on the horizon. Five looks were sketched live at the game's scale,
camera and lens; the player chose **all five, as districts of one city, with different races in different areas**, and
asked for buildings "a little less noisy… more sparse", **wider streets and intersections**, room for **free driving**,
and "very many skyscrapers… varying in height, tall and short, for hunt mode".

## Scale

Race floors elsewhere are 1.4–2.6 km wide because Mach 6–12 covers 2–4 km a second, so the city was first built big:
avenues 1.6 km, streets 660 m. Two rounds of the player's playtest brought it down:

- 2026-12-06, "at Mach 0.9 it feels like 50–60 km/h… definitely a scale issue": avenues 1.2 km, streets 220 m, the
  road's own texture near you (motion-blurred along your velocity), gantries overhead.
- 2026-12-06, "a space ship would realistically be 2 lanes wide, let's not go that far, but currently a ship is 1/2 a
  lane… it'll help speed show more": **everything halved**. Blocks are still laid out at their design size (3.6 km a
  side, avenues 1.2 km, lanes 40 m) and built at **K = 0.5** (src/citylayout.ts makeBlock → done()); the shaders draw
  facades, signs and lanterns in design metres (cityview's `DS`), so windows and signs shrink with the buildings. A
  ship now fills about a lane.

Now (world metres):

- **Streets** are a warped lattice (src/citylayout.ts): lines every 1.8 km both ways (160 to the world's 288 km wrap),
  every 4th an **avenue** (600 m of carriageway), the rest **streets** (110 m), walks 30 m. The warp bends them gently;
  its periods divide the wrap, so the city repeats with it and a rebase changes nothing.
- **Junctions** have their corners cut round (380 / 240 / 160 m), so a junction is a sweeping turn.
- **Blocks** are full: cut by alleys 11–22 m wide into lots, each a building nearly edge to edge; tall along the
  avenues (the canyon), lower on the streets, mixed inside.
- **Heights**: podiums 20–100 m, mid-rises 150–400 m, towers 0.5–1.25 km, landmarks 1.5–2.5 km.
- Drawn: whole facades ±5 blocks (9 km), skylines ±12 (22 km); LOW whole blocks ±2, skylines ±8.
- Courses kept their places in metres (junction indices doubled), their corners and gates halved (gates 225 m either
  side; SKYWAY's deck 120 m up, 240 m wide).

## Turn markers

The player (2026-12-06): "big neon obvious turn arrows floating for turns, like in SCRAMBLE". src/cityarrows.ts finds
every bend of a course's line (more than ~30° over ±0.8 km; a loop's laps share their markers) and puts up holograms
(additive, not solid, mirrored in the wet streets): **chevron boards** 160 × 100 m floating along the outside of the
arc (where the line turns tighter than 4 km) every 120 m, three yellow chevrons each; and **bent arrows** 260 × 130 m
hung low over the road 1.2 and 0.55 km before the arc. SKYWAY's at its deck's height. Dot-matrix LED signs (a dot every
4 m, their average past a pixel or two — no moiré), soft and slow (the player: "start too soon… go a little too long,
flicker too much, too bright… try dot matrix").

Gates in a tight bend are wider (CourseDef.bendWide, each checkpoint its own `half`): SCRAMBLE and RAINLINE ×1.7, SKYWAY
×1.4 (its deck) — "make the checkpoints in turns wider to allow a wider turn radius".

**Speed blur, a proof of concept** (the player: "try blurring so that racing maybe a little easier"): in YAKOU the
radial speed blur is 2.2× and starts nearer the middle — the neon either side smeared, the road ahead sharp.
`?cityblur=0` turns it off.

## Trains

The city's first things that move on their own (src/citytrain.ts): trains at **Mach 2.5** on viaducts beside three
avenues (`TRAIN_LINES`), both ways round the whole world (a line along z closes on itself through the wrap). Each line
has its own look (the player: "all 3, different areas have different"):

| Line | Look | Through |
|---|---|---|
| avenue 80 | pearl: white long nose, blue belt line, lit windows, headlights | old town, rain quarter, downtown |
| avenue 120 | maglev: dark chrome, a strip of light, in a glass tube whose rings light as a train comes | bay, old town, rain quarter |
| avenue 144 | night express: black, magenta and cyan neon lines | rain quarter, old town, downtown |

- 22 m tall, 1.3 km long (10 cars), 75 m up; three trains each way per line, one passing a point every ~2 min each way.
- The viaduct takes the first row of lots on its avenue's +u side; steel bridges over the cross streets, catenary
  masts; the +v train on the track nearer the avenue (most races run that way; the far track shows less over the deck).
- **Solid**: their cars are walls (World.near, citylayout `partsNear`, as buildings are).
- **Sound**: a low rumble by distance; a **sonic boom** (an N-wave's double crack, a thud under each, a rolling tail,
  a shake) when a nose's shock cone reaches you — once the nose is √(M²−1)× your distance from its track past you.
- **Built facing out** (2026-12-06): the loft's sides were wound inward until the player saw it ("the face/plane
  rendering order") — every train was drawn inside out, the far wall's inside through the culled near one.

### A race's own train (`CityTrains.race`, main.ts `setRaceTrain`)

A race can run its own train, drawn in place of its line's timetabled ones (the line is cleared for it), placed each
frame from the race (src/race.ts) so it is deterministic and replays: its head at the course's arc `s` turned into a
street v (`streetVAt`), at its own speed, height, size and look.

- **BULLET LINE** (`train.mach` 5.5): the pearl express comes up behind the grid and blows past the start line as the
  count shows 3 (`pacer.s = v · (3 − countdown)`), then runs at Mach 5.5: off the line it pulls away, flat out you run
  it down ~15 s in. (It was the timetable's Mach 2.5 train, 400 m ahead at GO: "way too slow", the player.)
- **MIRROR BAY** (`train.pace` [6, 12]): now 84 km down avenue 120, the bay's whole length, beside the maglev's tube.
  The maglev runs alongside YOU: its nose ~450 m ahead, drifting ±350 m over ~20 s as if racing you, at your speed held
  between Mach 6 and 12 once it's up to 6 (it gains or sheds ~2.6 Mach/s). The player asked for 6–7 "so it roughly
  stays by the player"; flat out a drag runs Mach 9–12, and at 7 it was 20 km behind by the line — the band follows
  the intent.
- **LAST TRAIN** (`chase`, below): the chaser, twice the size, look 3.

### LAST TRAIN (終電)

AVALANCHE's chase on rails (the player: "we are on train tracks and racing to stay ahead of the train while it's high
speed and coming behind us"). Course 'lasttrain': 100 km down **the trunk line** — a nine-track viaduct 360 m wide,
160 m up, down the middle of avenue 12 from cell −8 to 64 (downtown the whole way: no hill, no hologram through it).
Its deck is the ground while you race it (terrain.ts `DECK.trunk`, as SKYWAY's). Parapets, piers, a catenary portal
over all nine tracks every 200 m (the overhead beat). Eight racers.

- **The train** runs `race.aval` (the avalanche's pacing — hangs 7→3 km behind you, lunges in to ~600–900 m, a
  predator not a clock), on the middle track: twice the size (36 m wide, 44 tall, 2.5 km), black with neon lines,
  lit warm windows, big headlights — **glares** visible from 10 km and a **pool of light** 600 m down the rails ahead.
- **Its horn** as it pulls out in the intro, at GO and at each lunge (`ev.lunge`).
- **Run down**: whoever its nose reaches is out — you and rivals alike (no 4.5 s grace: a train is no cloud to hide
  in). So it holds back behind any rival within 2.5 km behind you until the quota (one every 11 s from 26 s) lets it
  take one — on a rival's tail it reads as hunting it. Without that it took all seven rivals in 20 s.
- **Intro**: the snow's shot from the deck looked along the portals' lit beams with the train 11 km off; now first
  low on the deck in front of its nose as it pulls out, then a cut to the grid, a long lens down the line on its lights.
- **HUD**: the avalanche's bar ("LAST TRAIN 1.2 KM"); its headlights at your back flood the screen from below as it
  closes (`#snowveil.train`), white when it reaches you. (The veil now sits outside #hud: when the camera went
  cinematic #hud faded to 0.3 and took the whiteout with it — AVALANCHE's too.)
- **The field** on a 360 m deck at Mach 11–14: they steer by the line 0.1 s ahead with a firmer pull (at 0.45 s,
  1.7 km down the city's 15 km S-bends, they weaved parapet to parapet), light the burner only pointing down the line
  and where its steering holds the bend with room to spare. Bughunt-clean: no crashes in 100 km.

### After the critics (2026-12-06)

Five critics (code, art, rendering bugs, racing feel, UI) over 90 captures; fixed:
- **The grace period**: before 8 s the train drove through a slow starter and "ran him down" at 8 s from 4 km up the
  line. Now it's held 600 m behind the hindmost racer until then (`stepAval`, chase only).
- **Pacing** (chase only, AVALANCHE untouched): `late` by course progress, not the clock (a flat-out run never got
  late); top speed ≥ 1.3× your pace; first lunge at 10 s, then every 5–9 s. 110 km, its last stretch over the bay.
- **Run down**: the flash peaks and is gone in ~0.6 s onto a **trackside shot** (`chaseDeathCam`) of the train
  blasting past your wreck; the word readable (light on the flash, the HUD stepped aside); Esc on the results no
  longer re-pins the whiteout (`caughtSeen`) — AVALANCHE had the same path.
- **The bar**: "LAST TRAIN 1.2 KM BEHIND" on a plate; fill by state (cool → amber → red) over 8 km, steepest near;
  near/close at 3.5/1.2 km; its headlights at your back from 2.5 km. BULLET LINE / MIRROR BAY get it too:
  "EXPRESS ▲ 3.9 KM AHEAD", "EXPRESS PASSED" (and its horn) as you overtake; results say who beat whom, by how much.
- **Looks**: smaller glare, only near its axis and faint up close; a dimmer, warm, soft light pool; a violet rim on the
  black train; the pearl a clear coat (it read lilac); the maglev's tubes oval (they cut each other) with no catenary
  inside them; the trunk's portals in its own concrete-and-line style (a wall of neon on a long lens); its rails and
  sleepers antialiased (waves at a grazing angle); old-town roofs kept off the viaducts (eaves overhung the deck).
- **MIRROR BAY**: the maglev's nose 80 m ahead ±180 m over 12 s — beside you, not ahead — off the line as hard as you.
- **Menu**: the picked course scrolled into view; the card says Chase / Drag / Sprint; "Mach" kept in blurbs.

## Shrine hills

Picked from an inspiration page of night photographs (Fushimi Inari's torii tunnels, stone stairs, lanterns, Kyoto's
lights from Mount Inari). Two round districts over the rest (`HILLS`, citylayout; radius 12 cells, ~22 km), each the
city's only high ground: a ridged hill 320 m high (`hillH`, JS and GLSL — groundH adds it; its ridges fade toward the
summit, where they met and the ground jumped).

- **Woods**: giant cedars (a trunk and a cone, cityview's tree set, drawn within three blocks), dense along the paths,
  sparse inside; the ground between is the canopy (world.ts cityGround, `cityShrine`).
- **Paths**: the streets become granite flags, stone lanterns along both edges every 120 m (design), a light in each.
- **Torii tunnels** down every avenue on a hill: vermilion gates every 30 m, 160 m wide, 80 m tall (world), lit from
  below, their feet black (as Fushimi's are), a lamp hung from every fifth. (110 m wide, the field struck the pillars.)
- **Summit**: a hall under a great roof and a pagoda where a hill's centre is (an avenue junction).
- Parts on a hill stand on its ground: done() adds hillH to their heights.
- Haze dusk violet; no gantries, no signs.
- **After the critics (2026-12-06)** — "an open colonnade standing on a parking lot… doesn't read as a hill": gates
  every 15 m (walls ~60% red, running together at speed), 1.5× taller than wide, kasagi swept up, pillars leaning in with
  inscriptions, lit from below; paper lanterns by both walls with pools on wet flags. The hill heaves up in **knolls**
  (`hillKnoll`, to 260 m) between the avenues, the tunnels left in cuttings at the dome's smooth height (the race can't
  take a steeper one: v²·curvature must stay near g); streets are 24 m footpaths between stone lanterns; cedars crowd the
  tunnels' pillars but are kept out of junctions; the summit's hall on a knoll — vermilion posts, lit screens.
- Lessons: tunnels crossing at a junction put their pillars in each other's racing line (those along v stop short); the
  hill's ridges threw the field into the air at Mach 6–7.
- **SENBON** (course 'senbon'): 36 km up avenue 28 over the first hill through its tunnel, past the summit, down. Six
  racers, gates 62 m either side.

Electric Town (2026-12-06) was tried as a fifth district — three looks of light (signboard floors, poster wraps, arcade
LEDs), then three of form (wires, under the tracks, a circuit board) — and the player turned all down ("too bright and
don't feel distinct like old town did"; then "I don't like these… remove these"). New districts start from an
inspiration page the player approves before any building.

## Districts

| District | Look | Built | Course |
|---|---|---|---|
| Downtown | Neon canyon: towers, vertical shop signs, wet mirror road, violet haze | yes | NEON CANYON (92 km sprint, avenue 0), SCRAMBLE (14.4 km square of avenues, 2 laps) |
| Old town | Low wood fronts with paper screens and tiled roofs, lanterns under the eaves and strung across the avenues every 600 m, a vermilion torii across the avenue every 10.8 km, pagodas, towers behind; warm haze, wet stone | yes | LANTERN ROW (52 km sprint, avenue 24) |
| Bay | LED-dot slabs, few signs, more open blocks; the streets black glass under a cyan grid with a light line down each carriageway; pink haze | yes | MIRROR BAY (40 km drag, avenue −24) |
| Rain quarter | Teal haze, rain, giant screens on most towers, holograms of words hung over the avenues | yes | RAINLINE (14.4 km square, 2 laps) |
| Expressway | Elevated decks between towers, across the districts | not yet | — |

Districts are Voronoi regions round 8 seeds on the 80×80-cell torus (`SEEDS`, src/citylayout.ts), two per district,
placed so NEON CANYON's corridor is all downtown. A block takes its centre's district; the street's look, the haze's
tint (CITY_TINT_U, eased as you cross) and the rain blend over ~1.2 cells at each border (`cityDistricts` in GLSL).
Density: +~30% over the first build (the player: "a little bit denser, slightly not too much").

Loop corners are 1.2 km arcs: at 2 km a racer cutting inside by the gates' 620 m left the carriageway into a corner
building, and the rivals don't see buildings (race.ts knows course rocks only) — the line keeps the whole field on the
road instead.

## How it's built

- **Biome `city`** (src/terrain.ts): flat ground (the course's mounds only), no rivers or lakes, always night (DAYK 0,
  NIGHT_SKY), its star under the horizon (the city is on the night side; ORBIT agrees). LIGHT `yakou`: violet sky,
  magenta horizon glow. Its haze thins with the mean height of the air (looking down from over the towers is clear).
- **Streets** (src/world.ts `cityGround`): drawn analytically on the terrain rings — carriageways, lane dashes on a
  400 m beat (80 m strobed at Mach 8), edge rails, zebra crossings, walks and paving, plaza lamps. Wet: the reflection
  is the sky's glow, and on BALANCED/HIGH/ULTRA the city itself (src/cityreflect.ts: the city's meshes on layer 6, drawn
  from a mirrored camera into a half-size target). From high up the streets become their light (`cityAbove`, shared
  with the planet view).
- **Buildings** (src/cityview.ts): the blocks round the camera, rebuilt only when the camera crosses a block — near
  (±3 cells) with whole facades (floors lit as wholes, three facade kinds, neon trims, screens, crowns), far (±8 cells)
  in a cheap shader; past that, the haze and a painted skyline in the sky.
- **Signs**: words baked into public/tex/signs.png by tools/bake-signs.mjs (Noto Sans JP ExtraBold, OFL, subset by the
  Google Fonts API to the signs' characters). Blade signs stick out over the walks facing along the street; wall
  signs and billboards lie on the street faces. Neon, lightbox or screen; a few flicker.
- **Solid**: World.near gets every building face as a huge tangent circle (as the gorge's walls); topAt and
  standingAround keep flight and the hunt's drones over the roofs; surfaceAt lets you land on a roof.
- **ORBIT**: YAKOU furthest out (13.9 million km), its moon PEARL; from orbit its streets are lines of light.

## Cost

LOW on SwiftShader (960×540, a frozen race frame, 2026-12-06): NEON CANYON 79 ms, RAINLINE 82, LANTERN ROW 94; THE
SPRINT 112, MISTRIVER 157. The old town first measured 218 ms: 10,000 lantern sprites (75 ms — many small quads are
what software rendering pays for, not their pixels) and thousands of low far fronts and roofs. Now the eaves' lanterns
are drawn by the wood fronts' shader, strings are every 600 m, the far set holds only what stands over 250 m, and LOW
draws ±6 cells (not 8), lanterns to 2.5 km and signs to 4.5 km.

## Sound

Its own ambience (src/audio.ts): the city's far roar, the neon's mains hum and buzz; now and then a crossing's
chirps, a train far off, a tube flickering.

## Next

1. The view from high up / orbit: the streets' light washes into colour under space's exposure; the lattice reads
   too regular from hundreds of km.
2. The expressway decks (a ring road between the districts, a course on it).
3. Holograms' koi and rings in the rain quarter; PEARL low over the bay.
4. Hunt tuned for the towers (drones weaving between them).
