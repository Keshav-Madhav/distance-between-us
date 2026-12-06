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
- **BULLET LINE** (course 'bullet'): 80 km down avenue 80 from the old town into the rain quarter; the pearl express
  is held so its nose is 400 m ahead when the lights go (CourseDef.train, main.ts) — it pulls away while you spool
  up, you run it down near Mach 6.
- **Sound**: a low rumble by distance; a **sonic boom** (an N-wave's double crack, a thud under each, a rolling tail,
  a shake) when a nose's shock cone reaches you — once the nose is ~2.3× your distance from its track past you.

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
