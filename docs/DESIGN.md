# The Distance Between Us — design

> Games never feel fast enough, so I'm making this.

## Core fantasy
You aren't driving. You're falling forward at an impossible speed and barely holding on. Speed is
something you feel, not a number on the HUD.

## Modes
- **Race (the main game).** Ten racers, three laps of an 82 km stadium figure-8 with 16 gates: two
  dead-straight 23 km runs that cross in the middle, joined by 5 km-radius sweepers (one right-hand
  loop, one left-hand loop). 33 rock spires stand along the line to weave through at speed. The
  racing line is worn into the sand: packed, darker, with scorched lanes. AI rivals,
  jumps, boost pads, and racing contact. Racing comes first; nobody is shooting.
- **Hunt.** Waves of drones in the open desert. Each wave mixes holders (they sit ahead and shoot
  back), head-on passers and **runners**: gold-tagged drones that flee faster than you and never
  shoot. Runners are worth triple, and you have to chase them down before they get 12 km away.
  Clearing a wave pays a bonus. After wave 3 the 360 m walker arrives and the waves wait for it.
  Enemies show chevrons with distances, and an edge arrow points to the nearest runner.

## The race
- **Grid and countdown:** 3-2-1-GO. Hold boost in the last half second for a perfect start (Mach 1.8
  off the line). Pressing too early bogs you down.
- **Gates:** each is a pair of 140 m towers with a glowing banner 530 m wide. The next gate is lit
  cyan, with a holographic curtain, two light pillars rising 2.4 km into the sky, and an on-screen
  diamond showing its distance. The finish is orange. Missing a gate (passing outside its towers, or skipping it) costs no time; it rips away about 60% of your speed on the spot. A gate chime plays as you pass; a lap gets a third note and a lap-time pop.
- **Track reading:** pylons line both edges every 320 m (orange on one side, white on the other),
  an arrow at the screen edge points to the next gate, and a minimap shows the whole loop.
- **Boost pads:** chevron strips on the line add +Mach 0.75.
- **Jumps:** mounds on and beside the line, plus riverbanks, launch you when taken fast.
- **Rivals:** VEGA, KESTREL, NOMAD, ION and RUSH drive the same physics you do. Each has a name
  tag, a trail in its own colour, and an engine glow visible at range. They hold lanes,
  swing out to pass, slow for bends their speed can't hold, and are rubber-banded mildly.
- **Contact:** racers bump (a capped shove, sparks and a clang). Rock walls deflect you: a glancing
  hit scrapes and keeps your speed, a head-on hit stops you. Wrecked rivals respawn at their last
  gate and pass through others as ghosts for 2.5 s; you get the repair (see Crashes). R takes you back
  to the last gate on demand, and is the repair after a crash.
- Position, lap, time, penalties, live standings with gaps, wrong-way and off-course warnings, and a
  results table at the end.

## Throttle, brake, steering
- **Shift is the afterburner:** +230 m/s² with no top speed, but the steering is mostly locked
  (18% authority, yaw damped). A banner says AFTERBURNER · STEERING LOCKED, and turns red with
  RELEASE SHIFT TO TURN if you steer against it.
- **No top speed, anywhere.** W pulls you to its level, about Mach 6.3, and that level creeps up for as long as
  you hold W there, without end (`creep` in src/config.ts: +0.35 Mach at 30 s, +0.9 at 5 min, +2.7 at an hour).
  The burner's push fades past about Mach 12 but never reaches zero (`burnShape`). Above W's level with the
  burner off, the engine alone can't hold the speed: air drag (∝ v², `dragK`, 0.3 of real air — a gentler slowdown)
  pulls you back toward the level, like a car whose roof rocket has burnt out (Mach 8.5 → 8.0 in 10 s, 7.4 in 30 s).
  So a race's speeds are what they were (autopilot races within a few per cent); only long holds go higher, and
  held forever, speed rises forever. FREE ROAM's flight: each throttle target creeps, a floor speed,
  no ceiling. **HUNT** has no target speeds. Held, the throttle pushes fully (140 m/s², the burner
  210) up to Mach 3.4 (the burner Mach 5), then tapers without ever reaching zero:
  a / (1 + ((M − base)/w)^1.6), with w 0.55 for W and 0.8 for the burner. Held straight, W reaches
  Mach 4.1 at 5 s, 5.3 at 20 s and 6.5 at a minute; the burner 6.3 at 10 s and 7.4 at a minute,
  its energy gone by then. In a full-rate turn the turn's drag wins past about Mach 3.8, so a fight
  stays near the corner speed, and pointed straight you can always run. Off the throttle you settle
  to cruise, Mach 2.4. (Old input replays — the solver's IDEAL runs, a loaded
  run file — drift with any physics change; ROGUE, ghosts and the racing line are recorded poses, unaffected.)
- **W is the throttle.** Off it, you coast down; there's no cruise control. **S brakes hard.** S with
  steer is a trail-brake drift that still scrubs speed. In the air, S dives at +120 m/s².
- **Adaptive steering:** authority grows ×1.75 by Mach 5, faster than grip does. Sharp turns are
  available at speed, but full lock held there slides (12–14° at Mach 5) and half lock is safe.
- **Grip gauge** (above the Mach readout): green within grip, yellow near the limit, orange once
  you're past the line and sliding, flashing red with CATCH IT when a spin is close. Keyboard
  steering ramps in over about 0.4 s, so taps give part-lock you can modulate against it.
- **Spin-outs** are visible: the hull whirls about 1¼ turns, decaying, with a messy shudder, while the
  travel carries on and scrubs. The camera holds your direction of travel, so you watch the ship
  spin, and then the nose eases back into line.

## Handling: slip, drift, losing it
The nose and the direction of travel are separate. Grip pulls the travel back toward the nose. It
rises to a peak at a 9° slip angle and falls to 42% once you're sliding, and the craft's yaw has
momentum.
- **Grip grows with speed, like downforce.** The turn rate grip can hold is gripK + gripQ·v, so the
  start of a race is loose and twitchy and flat-out is planted. Full steer at Mach 5 sits at about 4°
  of slip. Speed makes it easier; the brake and crooked landings are how you lose it.
- **Brake + steer** is a trail-brake: grip halves and the speed mostly stays. That's how you start a
  drift on purpose.
- **A controlled slide (10°–57°) charges a drift boost.** Straighten out to release it: +Mach 0.6 at
  level 1, +Mach 1.1 at level 2 (orange). Hold the slide too long and you lose the charge, then spin.
- **Past 57° of slip at speed you spin out** (plus 20° per unit of assist), and lose control for
  about 1.2 s with heavy scrub. Spin above 1,150 m/s and you **flip**: two rolls, a hop, −22 hull,
  −38% speed. In a race the flip is a crash instead: an edge digs in and the ship goes over.
- **In a race, more spins out** than a trail-brake: clipping rock at speed (survived, over 600 m/s),
  a hard side-swipe on your flank (closing over 120 m/s), and a slightly crooked landing (29° off).
- **A spin at speed can trip (races):** sliding sideways faster than 650 m/s, an edge can catch and
  flip the ship into a crash. The faster the slide, the likelier: a hazard of (v − 650)/1100 per
  second, rolled on the simulation's own dice so replays repeat it. The wreck carries on the way it
  was sliding, at half speed.
- **Air control:** in the air the fins give 40% of ground grip and self-align, so steering bends your
  path as well as the nose. You still have to land roughly straight: more than about 36° off spins you out (Low assist), and more than about 74° at speed flips you (a crash, in a race). An in-air readout
  shows how far off the nose is.
- **Steering assist** (Esc): Off, Low (default, 0.45) or High. Assist adds grip and self-align, plus a
  little automatic countersteer. The AI drives on High.
- **Floatier feel:** soft hover suspension with a slow bob, under-damped bank and pitch, and gravity
  of 34 m/s².

## Crashes
A hard hit into rock isn't a deflection, it's a wreck. **In a race, rock spares only a slow touch:**
over 80 m/s into a rock, 110 into a gorge wall or 200 into a trackside block wrecks you. Racer-to-
racer bumps still only shove, unless it's a T-bone (below). Outside races (FREE ROAM, the menu),
only a real hit wrecks: more than 300 m/s into a big rock.
- **Momentum:** the craft keeps its tangential momentum, bounces off weakly, and is thrown low.
- **Tumble:** it cartwheels at rates set by the impact, bounces (each bounce kicks the tumble, and
  throws dust, sparks and fragments), then grinds along the sand to a stop.
- **Through a spire:** a head-on hit into a course spire faster than about Mach 3.5 (severity over 2)
  shatters it. The spire is gone from the scene and from every collision, the rivals' line and the
  minimap until the race restarts, and the wreck carries on through at about half its speed. Air drag
  slows it before it lands. Mesas, buttes and canyon walls are too big to break.
- **Torn apart:** every hull is cut into the same regions by its own size (src/craft.ts): the nose,
  each wing's tip and inner part, the tail, the core. A crash tears whole regions off. The impact
  side's wing, or the nose head-on, goes first; harder hits take the nose, a whole wing, the other
  tip and the tail. A hard bounce can take one more. A torn region collapses out of the hull in the
  vertex shader, so the silhouette changes at no cost. It flies off as a piece of its own
  (src/hullbreak.ts): the same triangles and materials, the wreck's velocity plus a kick outward,
  tumbling, slowed harder by the air than the wreck, bouncing and skidding to rest, smoking. The
  cuts zig-zag. Along them the hull and the piece are torn: a ragged edge, charred back, glowing.
  Pieces are capped at 12, and yours are never the ones dropped. Your ship casts no sun shadow
  while it has pieces off, since the shadow pass would draw the whole hull.
- **Visuals:** it burns and trails thick smoke, and small plates in its paint scheme fly off with
  their own physics. The hull is holed and scorched, more the harder it hit. It stays a wreck at
  rest, lying as it landed, engines dark. The first blast is followed by a few more on the wreck
  over about 1.5 s.
- **Crater (yours):** where you broke a spire, or met the ground hard in FREE ROAM, the ground is
  blown out. It's a radial bowl mesh, 0.3 R deep, with its rim thrown up 0.08 R and rubble out to
  2 R. It is drawn as the ground itself (LAND_MODE 5: the ground's cover and track wear on the
  floor and rim, the land's rock in the steep walls). The terrain is cut away over it, through the
  shader's existing discard (CRATER_U), and the scatter is cleared round it. Soot lies over it,
  and the floor glows molten at first and cools. It opens in about 0.3 s behind the blast. It's
  visual only, one at a time, and lasts until your repair: it sinks back level as the ship
  rebuilds, or after FREE ROAM's respawn, and then draws nothing. Fires die down with the repair
  too.
- **Feel:** slow motion with a muffled mix and a layered crash sound (sub thud, crunch, metal ring,
  debris clatter).
- **Destroyed:** a fireball, and everything still on the hull is torn off. The core lies there
  burning until the respawn. (It used to vanish in the fireball.)
- **Rivals** tear apart the same way within 1.5 km of you. A rival's respawn is instant in the race,
  but within sight it is drawn flying home from its wreck as yours does, its pieces homing, over
  1.2 s (a picture only). Further off, its pieces shrink away. A wreck keeps its detailed model at
  any range, since the far model has no damage.
- **HUNT:** a shot-down enemy doesn't just pop. Its plates fly, and its hulk falls burning,
  tumbling, trailing fire and smoke, and blows up where it hits the ground. Your lost craft is blown
  apart where it was: nose, wings, tail and core, scorched copies that share the same programs,
  scattering with its speed and falling for about 7 s. The crash camera follows its core down. After
  1.5 s, "R · NEXT CRAFT" (Y on a pad): the next craft is yours to call. It used to come by itself
  at once, kilometres off, so you never saw yours go. Nothing flies or can hit you while you wait.
- **HUNT, the ground and rock are real:** more than 150 m/s into the ground (along its slope) or
  500 m/s into a rock face loses the craft, and a dive into the ground leaves a crater that sinks
  with the next craft. Under that, damage grows with the impact: 5–60 from the ground, 15–60 from
  rock. It used to be 20 at most from the ground and 45 from rock.
- **Crash cam:** it holds an offset from the wreck, behind and to one side, and stays on it until
  the repair (RACE) or the respawn (FREE ROAM). Through a spire, it swings out ahead of the wreck,
  higher and wider, and looks back along its path at the blast and the crater. It never goes
  inside rock.
- **After (rivals):** back on the line just ahead, ghosted for 2.5 s. A racer-on-racer T-bone at a
  closing speed of 700 m/s+ wrecks both.
- **After (you), the repair:** for 1.5 s you watch the crash and R does nothing. This runs on real
  time, so the crash slow-mo doesn't stretch it. Then "R · REPAIR" shows. R repairs, even
  mid-tumble; left alone the wreck repairs about 3 s after the crash (2.3 s of
  simulation time: the crash's slow-mo stretches the first second), even mid-tumble.
  The ship goes back on the line by the wreck, or to the last gate if destroyed. Its
  ship flies from where the wreck lay to the line over an arc, righting itself, and its torn pieces
  and plates fly home onto it as it goes. Each piece goes back on the hull as it arrives. All of
  this takes 1.5 s, eased in and out. The camera eases from the crash camera to the chase camera.
  Then the controls are back. Whatever you are
  already holding applies on that step. Everything except the 1.5 s look runs in the 60 Hz
  simulation, and R is recorded as input bit 8, so a run with a crash replays exactly.

## Flight
Ground effect holds the craft over dunes. A crest that would strip more than 45 m/s of climb within
40 m launches you; that's speed-dependent, so the same mound launches at Mach 3 and is just ridden
over at Mach 1.5. In the air:
- Gravity is 34 m/s².
- Yaw keeps 60% authority, and brake turns into a dive.
- The nose follows the flight path and levels itself for the landing.

Landings are always survivable: suspension squash, a dust ring, a thump, and a small speed loss on
hard ones. Jumps last about 2–3 s and reach about 50–60 m at Mach 3.

## Controls
| Action | Keyboard | Gamepad |
|---|---|---|
| Boost | W / Shift / ↑ | RT |
| Steer | A D / ← → | left stick |
| Strafe / dodge | Q E (double-tap dodges) | right stick / LB, B |
| Air brake (in the air: dive) | S / ↓ | LT |
| Back to the last gate; after a crash, the repair (HUNT: the next craft) | R | Y / △ |
| Restart | Shift+R | |
| Fire (Hunt): the cannon / missiles (hold to paint, release) | click or J / F or K | RB / LB |
| The controls card | H | Back / View |
| Settings (quality, FOV, volume, shake) | Esc | |
| Debug overlay / feel GUI | ` / G | |

## Feel
- **Camera:** every part is a critically damped spring. It follows the real direction of travel, so
  drifts show. G-force pulls it back on acceleration and pushes it in on braking. In the air it lifts
  and frames the craft. It never goes inside rock or below the ground, and impacts kick it away from
  the wall.
- **FOV:** goes from 68° up to the FOV setting (98° by default) as speed rises.
- **Impacts:** a big hit gives hitstop, a zoom-in, a camera kick, a chromatic aberration spike, a red
  edge, sparks, rock debris, a sand plume and rumble. Scrapes throw a continuous stream of sparks
  with a grinding sound.
- **The Mach 6 barrier:** half a second of near-silence and white-out, then the sonic boom.

## Out of scope (still)
Canyons, a rear-view mirror, more tracks, career mode or upgrades, online play, touch controls,
mobile tuning, KTX2 texture compression.
