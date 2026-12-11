# THUNDERHEAD

MONSOON's third race (approved 2026-12-08 from the new-races pitch): two laps of a 47.7 km loop at night,
under a thunderstorm. It is near-dark between the flashes, with your headlights, the glowing ribbons and gates,
and the rivals' engines to go by. Each strike lights the whole forest for a breath. Lightning fells giant
trees across the line; they burn where they fall, and on lap two you know where they are.

It is built around the place and what happens in it, not a new control. You drive as you always do.

## The course

`THUNDERHEAD` in `src/course.ts`: a loop (`thunderPath`), seed 131, `storm: true`, `runoff: 20000`.

- Two laps, gates every 4.5 km (20 in all), pads every 8 km, two small jumps (0.3 and 0.31 of the race),
  ribbons on.
- **Run-off of 20 km** (`CourseDef.runoff`, 6 km by default). The field finishes at about Mach 6. On 6 km
  everyone, your craft included, flew off the end of the line in 2.5 s, behind the results screen.

## The night: `storm` light and the `STORM` define

- `LIGHTS.storm` (`src/terrain.ts`): near-black green-grey air, the sun well under the horizon, thicker haze
  (rain). `DAYK` is 0 and `NIGHT_SKY` is on.
- `STORM` turns off the moon, the stars and the jungle's sun smear, because the overcast is total.
- The cloud deck is black-green bellies, lit from within by the flash (`src/world.ts` sky).
- **Headlights:** a beam ahead of the craft on the forest floor (YAKOU's pool, longer and narrower). Twice as
  wide, it read as lit sand.

## The lightning: `src/storm.ts`

- **Schedule.** Strikes are keyed to the **race clock**, with the count included, so a replay, a ghost or a
  fixed-step sim sees the same flashes. There is one every 2–6.5 s; about one in three is close.
- **Close strikes** fall 2.5–5 km ahead inside the view, from a 1 km cloud base. The bolt is a jagged channel
  with three forks, built as camera-facing ribbons. It is additive, double-sided (single-sided, half the
  ribbon was culled) and always drawn: dark between strikes, so its program is compiled at boot.
- **Far strikes** are sheet lightning inside the cloud.
- **The flash** is 2–5 pulses over half a second. `MOUND_U.uFlash` and `uFlashDir` reach:
  - the sky, through `skyColor`, and with it the fog, mist and rain haze;
  - the clouds, lit from within, strongest toward the strike;
  - the forest floor, through `flashLight`.

  The world's own hemisphere (fill) light carries it to every lit material: trees, rocks, rivals and your craft
  (`Storm.setLight` adds the flash's sky and ground colours into it — exact, two hemisphere lights sum to one; a second
  light, there at intensity 0 between strikes, cost every lit pixel).
- **Thunder** (`audio.thunder`). Close: a crack, a tearing band and a 70→28 Hz thump. Far: a long low roll.
  It is late by the distance and panned to the strike.

## The rain: `src/rain.ts`

Streaks in a box that travels with the camera, each drawn out along the rain's motion relative to you (capped
at 9 m). They are faint in the dark, with the nearest catching your lights, and in a flash the whole downpour
shows as a texture over the scene. There are 1,400 on HIGH, 900 on MEDIUM and 500 on LOW. The first version
(2,600 streaks, 26 m long, 0.9 in a flash) drew warp-speed lines over the whole frame at Mach 7.

## The storm trees: `src/stormtrees.ts` and `race.ts stepStorm`

Six giant emergents (200–240 m, crowns 46–56 m) stand just off the line on lap one.

- **Placement.** Each tree's spot is searched outward from its share of the lap. It must be:
  - clear of every gate on both laps by 600 m (gates are spaced over the race, not the lap, so lap two's fall
    between lap one's);
  - on a gentle stretch, with the line 2 km on within 150 m of straight;
  - 3 km from the other trees.

  In a hard bend the field cuts 100 m inside its lane and slides to the outside, so a tree down there took
  everyone either way.
- **The strike.** As the leader comes within 9 km (225 points), lightning takes the tree: a bolt to its crown
  (`Storm.strikeAt`), the flash and the crack.
- **The fall.** It topples across its side of the track over 2.4 s, slowly at first and accelerating, leaning
  up to ±25° along the line, and lies there burning for the rest of the race.
- **In the sim.** The strike time per tree is a `Float64Array`, so it rides in the savestate.
- **AI.** Each tree is in `course.rocks` for every pass of it on the line, the run-off's included, from the
  strike onward, because a human sees it go. Its footprint is the fallen length's lateral span plus 45 m. Round
  a tree, the AI steers tight: the near look-ahead and firm pull of LAST TRAIN's field.
- **Collisions.** Once down, the trunk is a row of 5 m circles 10 m high and the crown one wide circle, through
  `World.stormNear` (a hook in `World.near`).
- **Drawn** as the jungle's own emergent (its geometry and the world's landform material) in one instanced
  mesh.
- **The fire:**
  - glows ride the crown from the strike, so the tree falls as a burning arc, and run along the trunk once it
    is down;
  - the glows sit on the side facing you (centred, the crown hid them and the tree read as a black mass);
  - the fire lights the ground round it (`MOUND_U.uFires` → `fireLight`), seen from kilometres off;
  - the nearest fire lights its crown, the trees round it and the craft (`FIRE_U`, src/shaders.ts: three's own
    point-light response, `RE_Direct` with its falloff, on every patched material — but only within its 900 m; a three
    PointLight is worked on every lit pixel at any range);
  - two particle fires each, with the fire pool raised to 18 on this course.

## Checks (2026-12-08)

- **Crashes**, from a full fixed-step race with the autopilot and nine rivals, every crash logged against the
  trees' spans: 23 crashes at trees at first, **0** after the fixes above.
- **Modes:** `C=thunderhead node tools/bughunt.mjs 5417`. Boot, race, TIME TRIAL, DUEL, the easiest and top AI
  levels, DUEL at the top, and ghost plus replay all pass.
- **Frame cost** (frozen frame, `tools/framebench.mjs`, T=20):

  | Tier | THUNDERHEAD | UNDERSTORY |
  |---|---|---|
  | HIGH (M5) | 6.13 ms (CPU 0.82) | 6.47 ms |
  | LOW (SwiftShader) | 169 ms | 164 ms (within noise) |
- **Hitches.** The early-race hitches are shared with UNDERSTORY (start-up work). One 100 ms frame mid-race
  is to look into.
- **IDEAL, ROGUE and AI level:** solved by `tools/optruns/solver` once the course is final.
