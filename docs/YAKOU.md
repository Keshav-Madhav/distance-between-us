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

| District | Look (from the sketches) | Races |
|---|---|---|
| Downtown | Neon canyon: towers, vertical shop signs, wet mirror road, magenta haze | NEON CANYON (built), more |
| Old town | Lantern ward: wood fronts, tiled roofs, lantern strings across the avenue, giant torii, pagodas | — |
| Bay | Mirror grid: glass floor, cyan grid, PEARL (the moon) low on the horizon | a canal runway |
| Rain quarter | Holo rain: teal rain, holograms (floating signs, rings, koi), giant screens | ring gates |
| Expressway | Elevated decks between towers, across the districts | a ring road |

`districtOf(i, j)` already maps blocks to districts (Voronoi seeds on the 80×80-cell torus); only downtown's look is
built so far.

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

LOW on SwiftShader (960×540, a frozen race frame, 2026-12-06): NEON CANYON 91 ms, THE SPRINT 115 ms, MISTRIVER 157 ms.

## Next

1. The view from high up / orbit: the streets' light washes into colour under space's exposure; the lattice reads
   too regular from hundreds of km.
2. The districts' looks: old town, bay, rain quarter (rain + holograms), then the expressway decks.
3. A course per district; more downtown courses (a junction loop).
4. Hunt tuned for the towers (drones weaving between them).
5. Its own sound (the city's hum, rain in the rain quarter).
