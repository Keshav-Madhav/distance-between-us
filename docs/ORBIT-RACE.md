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

## AURORA: one lap of the auroral oval (1,423 km, ~2:25)
Aurorae hang in an oval round the pole, so the course is a loop — an ellipse 262 × 188 km round the world's
origin (which keeps every position as close to it as the ground courses are). Sections by lap fraction u:

1. **The grid** — 250 km up: ten craft holding station behind the start ring, rows 700 m apart. At GO they
   are launched along the line at orbital speed (about Mach 22; a perfect start, Mach 24.5).
2. **The curtains** (u 0.03–0.25, 250 → 200 km, a gentle slalom) — four curtains of the aurora hung across
   the course. Each is a wavy sheet 140 km across and 160 km tall; its bright fold, ±6 km off the line
   (above, then below), is the boost: fly through it and it throws you on (+Mach 4).
3. **The dive** (u 0.25–0.48, to 99 km) — altitude into speed.
4. **The skim** (u 0.48–0.72, 95–103 km, rippling) — in the top of the air, heading into the dawn. Its dips
   are the hot spots: about Mach 26 holds even at 95 km, Mach 34 at 103. Full heat burns you up.
5. **The climb** (u 0.72–0.97, back to 250 km) — through a broken station's ice (u 0.80–0.92): ~250 chunks,
   most well off the line (scenery that rushes past), some across it. Meeting one wrecks you.

## How it plays
- **Flight, not hover:** the HUNT / FREE ROAM flight model under `orbitRules` (src/flight.ts `ORBIT_F`).
  W pushes toward Mach 30, Shift toward Mach 42 on energy; past those the thrust tapers. Off the throttle
  you coast (vacuum). S is a retro brake. A/D turn, Space / C nose up / down, Q/E roll.
- **Gravity, full strength** along the path (12 m/s²): diving gains, climbing costs.
- **The air:** density ρ(h) = e^-(h−80 km)/7 km below 140 km. Drag ρv²; heat ρv³ minus cooling. The HUD's
  GRIP gauge is the HEAT gauge (BURNING near full); the plasma sheath glows round the nose; the hiss rises.
- **Rings:** 2.5 km in radius, the next lit. Missing one costs 40% of your speed, as on the ground; only the
  finish must be flown through.
- **Rivals:** nine, each its own flight craft, flown by `Race.pilot`: along the line in its own lane, up or
  down to a curtain's fold (the better pilots), off a chunk in its path, the throttle held to a pace its
  skill sets, the burner while there is energy and nothing hot ahead, the retro when the air ahead would
  burn it at this speed. Deterministic (no Math.random): replays and ghosts hold.
- **Crashes:** burning up or a chunk wrecks you — a fireball, the hull torn — and the wreck carries on along
  its path, falling. The race's repair (R after a look, or by itself) flies you home to the last ring at
  Mach 20 with a moment's grace.

## Built on what's there
- **course.ts:** `CourseDef.air = { alt(u), ringR }`; the polyline is the ground track and `py` its height;
  gates are rings at height (`Checkpoint.y`). No mounds, pads, spires, pylons, towers or wear.
- **race.ts:** `isAir`: `stepAir` (the grid held in the air, flight craft stepped, folds, debris, burning
  up), `gatesAir` (through the ring, across and up), `respawnAir`, `pilot`. Places, gaps, timing and the
  finish are the ground's (progress along the ground track).
- **airtrack.ts:** the rings, the curtains (their data, and the boost test), the debris and its swept
  collision test, the plasma sheath.
- **space.ts:** draws the race's curtains — each met where the view ray crosses its sheet — and dims the
  world's own drifting aurora behind them (`uCurtN…`, `uAurBg`). The space pass is on for an ORBIT race.
- **main.ts:** `airSimStep` (your flight controls, recorded as turn, pitch and buttons: W 1, Shift 2, S 4,
  R 8, E 16, Q 32), the flight camera, every craft drawn with its flight attitude, the HEAT gauge, km/s and
  height in the speed line, the minimap's 50 / 330 km window (no ground image), the controls card, the
  camera's far plane at 2,500 km.
- Medals: `MEDAL_H.aurora` = 150 s, the calibrated field's winner — to re-tune from human runs.
- Tests: tools/bughunt.mjs boots and races AURORA, and races its DUEL.

## Next
More ORBIT races over the other worlds (each its own idea: CINDER's lava-lit night side, RED MESA's dust
storms seen from above…), and re-tuning AURORA's medals and rivals against real runs.
