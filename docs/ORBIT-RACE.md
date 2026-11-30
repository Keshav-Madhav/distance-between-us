# ORBIT racing — design, and the first course: AURORA

## Why an orbit race is not a ground race in the sky
On the ground, speed is the ground rushing past two metres under you, and the skill is the line through
spires and bends. In orbit there is no ground under you and no air on you. So the race is about the things
only orbit has:

- **Height is speed.** Diving trades altitude for speed; climbing pays it back. The line is a profile as
  much as a path.
- **The edge of the air.** Below ~110 km the air starts to bite: drag, and heat that builds with speed³.
  The skim's rings sit in it. This is orbit's braking zone: you lift off the throttle, or brake, *before*
  the hot dips, not in them.
- **Things to fly through.** The near field makes speed readable up there: the aurora's curtains, the
  rings, the debris — all huge, all passing in a blink at 10 km/s.

## Where: low orbit over POLAR SHELF, the hour before dawn
An orbit race runs in a world's own page, 95–260 km up (those pages draw their planet from orbit — clouds,
the curved limb, the star), and is listed under ORBIT in the menu (`menuWorldOf`). AURORA is POLAR SHELF's,
under its own light (`aurora` in terrain.ts): the sun ~4° under the horizon, so the planet below is night,
the aurora shows over the whole course, and the star stands over the limb when the skim turns toward it.

## AURORA: one lap of the auroral oval (1,423 km, ~2:15)
Aurorae hang in an oval round the pole, so the course is a loop — an ellipse 262 × 188 km round the world's
origin, flown counter-clockwise from its flattest side. Every bend and slope is gentle enough to fly: its
tightest turn is 135 km round, the dive's and the climb's curves ~47 km. (The first version had a ±3% slalom
through the curtains and ±4–6 km ripples in height that needed 50–280 g to follow: no pilot could, the AI
missed rings and the autopilot was told OFF COURSE. "The turns are unnecessary", the player, 2026-11-29.)
Sections by lap fraction u:

1. **The grid** — 250 km up: ten craft holding station behind the start ring, rows 700 m apart. At GO they
   are thrown to orbital speed in 1.2 s, from Mach 8 (about Mach 22; a perfect start, Mach 24.5).
2. **The curtains** (u 0.04–0.25, 250 → 220 km) — four curtains of the aurora hung across the course. Each is a
   wavy sheet 140 km across and 160 km tall; its bright fold runs along the top of the rings' tube or its floor
   (1.7 km off the line, in turn), and is the boost: fly through it and it throws you on (+Mach 4). (It hung 6 km
   off the line at first: the rivals chasing it flew up and down off the course.)
3. **The dive** (u 0.25–0.38, to 100 km in ~15 s, up to ~45°) — altitude into speed: about Mach 2.5.
4. **The skim** (u 0.38–0.52) — one long dip to 95 km in the top of the air, heading into the dawn. About Mach
   26 holds even at its bottom; ride the rings' top edge (2.5 km higher, the air 30% thinner) to carry more.
5. **The climb** (u 0.52–0.66, back to 240 km).
6. **The ice** (u 0.67–0.86) — a broken station's ~350 chunks, most well off the line (scenery that rushes
   past), some across it. Meeting one wrecks you.
7. **The last curtains** (u 0.87–0.98) — two more folds for the run to the finish ring.

## How it plays
- **Flight, not hover:** the HUNT / FREE ROAM flight model under `orbitRules` (src/flight.ts `ORBIT_F`).
  W pushes toward Mach 30, Shift toward Mach 42 on energy; past those the thrust tapers. Off the throttle
  you coast (vacuum). S is a retro brake. A/D turn, Space / C nose up / down, Q/E roll.
- **Gravity** along the path, 70 m/s² — far over real g, so height tells at 10 km/s (at 12 the dive was worth
  Mach 0.3 and the dial fell while it dove).
- **The air:** density ρ(h) = e^-(h−80 km)/7 km below 140 km. Drag ρv²; heat ρv³ minus cooling. The HUD's
  GRIP gauge is the HEAT gauge (HOT, OVERHEAT); the plasma sheath glows with the heating itself (ρv³ against
  the cooling), so it shows the moment you meet the air. Full heat is an OVERHEAT, not a wreck: no burner and
  the speed shed hard (420 m/s²) until it cools to 0.7 ("burnt up shouldn't happen in orbit", the player).
- **Rings:** 2.5 km in radius, the next lit, 64 km apart. Missing one costs 40% of your speed, as on the
  ground; only the finish must be flown through.
- **Rivals:** nine, each its own flight craft, flown by `Race.pilot`. Its place in the rings' tube: its grid
  slot eased toward the line over the first ~15 s, then a slow wander of its own (±520 m across, ±420 up); the
  rival just ahead within ~1.5 s: into its trail for the slipstream, out past it to its side when closing. Up or
  down to a curtain's fold (the better pilots every one, the others now and then); round the first chunk in its
  path (aimed beside it, the turn ×4); the throttle held to a pace its skill sets, the burner while there is
  energy and nothing hot ahead, the retro when the air ahead would heat it past its limit. Never outside the
  tube. Deterministic (no Math.random): replays and ghosts hold. Each wears a glowing head a few pixels across
  at any range, and a long bright trail. (The first version flew fixed slots — "always the same formations".)
- **Catching up** (the ground has its draft; orbit had nothing — "no way for me to catch up", 2026-11-30):
  - *Slipstream:* in a rival's trail — behind it along its travel, near its path — you're pulled on (160 m/s²),
    the throttle's and burner's speeds rise (+3 Mach) and the burner refills; SLIPSTREAM ▮▮▮ on the HUD. Yours
    is 320 m wide and ~0.9 s of its travel long; theirs 110 m and 0.45 s.
  - *Behind the leader* your throttle's and burner's speeds rise with the gap: +1% each 5 km, up to 6%.
  - *A mild rubber band:* a rival well ahead of you eases (its top speed −2%, the burner less); one behind you
    pushes (+3%).
  With the game's pilot flying you at a strong rival's level the top seven finish within ~2.6 s and the order
  changes ~70 times in a race.
- **Crashes:** a chunk wrecks you — a fireball, the hull torn — and the wreck carries on along its path,
  falling. The race's repair (R after a look, or by itself) flies you home to the last ring at Mach 20 with a
  moment's grace.
- **ROGUE** (`tools/airrogue.mjs`): the no-rules fastest run the search finds — a pilot of a few numbers (how
  far ahead it aims, how high it rides each section's rings, the heat it lets build, how far ahead it judges
  the heat before burning or braking, the folds) tuned by coordinate descent on whole races from savestates.
  ~118 s against the field's ~135. DUEL at IMPOSSIBLE replays it (public/lines/aurora-rogue.json, with its
  attitude); tools/rendrun.mjs INPUTS=tools/optruns/aurora-airrogue-inputs.json renders it.
- **Medals:** `MEDAL_H.aurora` = 140 s: gold ≈ the field's winner on NORMAL.

## The menu
On an ORBIT race's page the title shows the ship gliding the oval at 250 km, the planet's night and the aurora
below. Its map is the oval coloured by height (violet in the vacuum → red in the hot air), the curtains as green
bars, the ice dotted beside it, and under it the height along the lap with the hot air shaded; its stats are
the length, rings, racers, height range and curtains.

## Sound
Vacuum: no wind, the rivals silent, the turbine's whine a third. The engine follows the keys, not the dial (every
pitch tops out by Mach 12: at Mach 30 it screamed at the synth's ceiling) — a low hum on the coast, a rise on W,
the burner deeper. The air comes back as the wind's roar in the skim. AUTO music: the orbit playlist (SPACE
BATTLE first), changing by thirds like the ground's; a track picked in SETTINGS plays everywhere.

## Built on what's there
- **course.ts:** `CourseDef.air = { alt(u), ringR }`; the polyline is the ground track and `py` its height;
  gates are rings at height (`Checkpoint.y`). No mounds, pads, spires, pylons, towers or wear.
- **race.ts:** `isAir`: `stepAir` (the grid held in the air, the launch, flight craft stepped, folds, debris, ROGUE's
  playback), `gatesAir` (through the ring, across and up), `respawnAir`, `pilot`. Places, gaps, timing and the
  finish are the ground's (progress along the ground track).
- **airtrack.ts:** the rings (additive light), the curtains (their data, and the boost test), the debris and
  its swept collision test, the plasma sheath, the rivals' heads. The course's `air.curtainU` / `air.iceU` say
  where the curtains hang and the ice lies.
- **space.ts:** draws the race's curtains — each met where the view ray crosses its sheet — and dims the
  world's own drifting aurora behind them (`uCurtN…`, `uAurBg`). The space pass is on for an ORBIT race.
- **main.ts:** `airSimStep` (your flight controls, recorded as turn, pitch and buttons: W 1, Shift 2, S 4,
  R 8, E 16, Q 32), the flight camera, every craft drawn with its flight attitude, the HEAT gauge, km/s and
  height in the speed line, the minimap's 50 / 330 km window (no ground image), the controls card, the
  camera's far plane at 2,500 km.
- Tests: tools/bughunt.mjs boots and races AURORA, and races its DUEL.

## Next
More ORBIT races over the other worlds (each its own idea: CINDER's lava-lit night side, RED MESA's dust
storms seen from above…), and re-tuning AURORA's medals and rivals against real runs.
