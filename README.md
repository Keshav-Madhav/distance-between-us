<h1 align="center">The Distance Between Us</h1>

<p align="center">A hover racer at Mach speed, in your browser.<br>42 races across six worlds and orbit, dogfights in open sky, LAN parties, and a craft that can climb all the way to orbit.</p>

<p align="center"><a href="https://distance-between-us.keshav-madhav.com"><img src="docs/readme/play.png" width="400" alt="Play free, in your browser, nothing to install"></a></p>

https://github.com/user-attachments/assets/16475d75-f7a2-4b97-b3a0-aeeff7821509

<p align="center"><a href="https://distance-between-us.keshav-madhav.com">distance-between-us.keshav-madhav.com</a> · best on a computer, with a keyboard or a gamepad</p>

<p align="center"><img src="docs/readme/screens.jpg" width="860" alt="The drag pack side by side; a canyon run under a rock arch at Mach 8.5; HUNT over a caldera at dusk; the river in VERDANT; POLAR SHELF under aurora; a world seen from orbit"></p>

Games never feel fast enough, so this one is built around speed: Mach 9 a few metres off the ground, gates whipping
past, canyon walls close enough to touch. Then it opens up. Leave the track and take off, climb until the air runs
out, and keep going: the star system is out there, and you can fly down to any of its six worlds.

## Modes

| Mode | What it is |
|---|---|
| **Race** | 42 races across six worlds and orbit. Race the field, run a **Time Trial** against the ghost of your best, or **Duel** one rival. Rivals go from Easy to Impossible; a Duel at Impossible races ROGUE, the no-rules optimal run. Medals are set against each course's IDEAL time: the fastest run a human could actually input. |
| **Hunt** | Combat in open sky, six waves of it: darts, lancers and interceptors. The craft truly flies: loops, dives, inverted. |
| **Free Roam** | The whole world and nothing to win. Take off at speed, touch down anywhere and drive on, chase trails of crystals across the summits and the sky. Each world has its own pilots going about their day (couriers, convoys, street racers, stunt crews, a rare golden-trailed legend), and things happen while you're there: sandstorm fronts, eruptions, meteor showers, aurora storms, lightning. Climb past the air and you're among the worlds: point the nose at one, cruise there, and come down to its ground. |

Turn on the **racing line** to see the ideal line drawn on the ground, race your **ghost**, or load a run from a file
and watch it back. Press T for an **instant replay** of the last few seconds from cinematic cameras; close finishes go
to a slow-motion photo finish; hit something at Mach 10 and the wreck is as big as that sounds. Every course has its
own soundtrack.

## Party

Play with friends on the same network, with no codes to type: one of you hosts, and everyone else sees the party on
their menu and joins. Race, Duel, Free Roam (on the ground or out among the worlds) and Hunt, where you dogfight each
other. Up to 64 players; the host sets the rules (contact or ghosts, AI rivals to fill the grid, their level). Quick
chat on 1–4.

## Worlds

<p align="center"><img src="docs/readme/worlds.jpg" width="860" alt="RED MESA, POLAR SHELF, CINDER, VERDANT, MONSOON, YAKOU, and ORBIT"></p>

| World | |
|---|---|
| **Red Mesa** | Sandstone, blue sky: the long drag, canyon runs under rock arches, a dry river full of jumps, and THE CROSSING, three ways at every split |
| **Polar Shelf** | Glaciers under aurora: frozen lakes, a lamplit cave inside a glacier, an avalanche to outrun downhill, and BLACK ICE, clear ice under an aurora storm |
| **Cinder** | Lava fields at dusk: basalt canyons, lava rivers, black glass, a volcano erupting round you (EJECTA), acid lakes and sulphur terraces |
| **Verdant** | Meadow and forest: river gorges, granite domes, a redwood grove with a hollow giant to fly through (GIANTS), hot-air balloons at dawn |
| **Monsoon** | Rainforest under mist: karst towers, under the canopy, a night thunderstorm, a flash flood, a lost city, up through the cloud forest |
| **Yakou** | A neon city at night: a canyon of towers, lanterns and a thousand torii, a glass avenue beside a maglev, an expressway 240 m up, a Mach 5.5 bullet train to race, and the last train to outrun |
| **Orbit** | The star and its six worlds: race low orbit through the aurora (AURORA), and come back down from orbit to a runway (RE-ENTRY) |

## Your craft

Six hulls (VANGUARD, BULWARK, LANCE, ARROW, BRUTE, NEEDLE), each painted your way: body and trim colours, your own
race number, seven liveries, five finishes (gloss, matte, metallic, chrome, pearl) and five flame colours.

## Controls

| | Keyboard | Gamepad |
|---|---|---|
| Thrust | W or ↑ | RT |
| Afterburner | Shift | X |
| Steer | A / D or ← / → | left stick |
| Strafe | Q / E | right stick |
| Brake | S or ↓ | LT |
| Back to the last gate | R | |
| Restart | Shift + R | |
| Instant replay | T | |
| Pause and settings | Esc | |

**In the air** (Hunt and Free Roam), the same keys fly the craft: A / D turn, Space pulls up, C pushes down, Q / E
roll, W, S and Shift for thrust, brake and afterburner. In Hunt, J or the mouse fires (A or RB on a gamepad).

## Build it

```
npm install
npm run dev        # http://localhost:5417
npm run build      # type-check, then build into dist/
npm run preview    # the build, on http://localhost:4417
```

three.js and TypeScript on Vite, with no game engine. The terrain, ships, scatter and sound effects are all made in
code, mostly in web workers. Design notes live in `docs/`.

### Regenerating textures (paid: Gemini)

Put `GEMINI_API_KEY=...` in `.env` (gitignored, never bundled). Then run
`node tools/generate-asset.mjs <name> <preset> <aspect> <size> "<request>"` (the prompts are in each
`assets/raw/*.json`), followed by `node tools/process-textures.mjs`.

## Credits

Music: CC0 tracks from OpenGameArt by MintoDog, Zane Little Music and cynicmusic. Sound effects from OpenGameArt by
dklon and Michel Baradari (CC-BY 3.0), SketchMan3 and pyranostudios (CC0); everything else is synthesised in the
browser. Ground textures and key art generated with Google Gemini. Font: Chakra Petch (SIL Open Font License).
Trailer music: "Breaking Rules" by Serat (CC BY 4.0). Full list in [CREDITS.md](CREDITS.md).
