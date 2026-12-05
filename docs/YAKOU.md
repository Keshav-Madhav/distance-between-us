# YAKOU (夜光, "night glow") — the city world

The sixth world: one neon Japanese city over the whole planet, always night. The player's brief (2026-12-05): "a neon
light japanese city… full of neon city", from two pictures — a magenta street canyon of vertical signs over wet asphalt,
and a synthwave mirror-grid canal with a striped disc on the horizon. Five looks were sketched live at the game's scale,
camera and lens; the player chose **all five, as districts of one city, with different races in different areas**, and
asked for buildings "a little less noisy… more sparse", **wider streets and intersections**, room for **free driving**,
and "very many skyscrapers… varying in height, tall and short, for hunt mode".

## Scale (forced by speed)

Race floors elsewhere are 1.4–2.6 km wide because Mach 6–12 covers 2–4 km a second. A real 30 m street is crossed in
a hundredth of a second. So:

- **Streets** are a warped lattice (src/citylayout.ts): lines every 3.6 km both ways, every 4th an **avenue** (1.6 km
  of carriageway), the rest **streets** (660 m). The warp bends them gently (tightest ~20 km); its periods divide the
  world's 288 km wrap, so the city repeats with it and a rebase changes nothing.
- **Junctions** have their corners cut round (760 / 480 / 320 m for avenue×avenue, avenue×street, street×street), so a
  junction is a sweeping turn.
- **Blocks** (~2.4–2.8 km of buildable ground) hold street walls along their sides — tall and close where the side
  is an avenue (the canyon), lower and broken on streets — and one or two buildings inside, 260 m clear of the rest.
  About 8% are open plazas.
- **Heights, mixed on purpose**: podiums 40–200 m, mid-rises 300–800 m, towers 1–2.5 km (stepping back as they rise,
  some with lit crowns), landmarks 3–5 km (rare).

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
