# RE-ENTRY (design, 2026-12-08)

ORBIT's second race, from the approved slate: "From orbit down to a runway on the ground: heat, then air, then
landing." The user, on ORBIT: "needs to be very well made — the first orbit race felt a little boring and dragged". So:
~60–70 s (AURORA is ~135), busy, close to things, and every phase its own thing: the vacuum, the burn, the air, the
ground. One page (RED MESA's): FREE ROAM already flies from the ground to orbit and back on a world page — the space
pass, the sky's fade, the cloud deck and the world's fade all follow the camera's height.

## The run: ~285 km, from 160 km up to the runway, a desert dawn

| km | Section | What |
|---|---|---|
| 0–90 | THE ORBIT | The grid 160 km up over the planet's limb, thrown to orbital speed at GO; through a derelict station's wreckage — chunks across and beside the rings. |
| 90–115 | DEORBIT | Nose down: the dive begins, the planet filling the view. |
| 115–200 | THE BURN | Into the top of the air: the plasma sheath, heat building with speed³ — brake before the hot rings, not in them; the speed bleeding off from Mach 25 toward Mach 12. |
| 200–248 | THE DIVE | Steeply down from ~45 km, the desert coming up, through the cloud deck. |
| 248–281 | THE MESAS | Pulled out low over RED MESA — buttes and mesas beside the line, small rings to thread, Mach 8–10 at ~60 m. |
| 281–285 | THE RUNWAY | Down onto the runway: the finish ring over its threshold. |

## How it plays: one craft from vacuum to the ground

- **Flight, as AURORA** (`orbitRules`, src/flight.ts), with the race's own air (`FlightCraft.airModel`, RE-ENTRY only —
  AURORA keeps `orbitAir` and ORBIT_F as they are):
  - *drag:* the orbit's air (ρ = e^-(h−80 km)/7 km, none above 140 km) down to ~72 km, then held at ρ 3 — below the burn
    the air no longer grows (the orbit's formula is ~92,000 at sea level: a wall);
  - *heat:* the same air, but a band — full from 70 km up, gone by 35 km: the burn is a place, not the whole way down;
  - *the throttle's and burner's speeds* fall with height (Mach 30 / 42 in orbit → 9 / 12 near the ground): you can't
    fly Mach 30 between mesas;
  - *the ground and the rocks* below 30 km: the ground (`world.surfaceAt`, the mesas' skirts included), the landforms
    (`World.near`) — meeting either hard is a wreck (as HUNT's lethal hits).
- **Rings** each their own size (`air.ringAt`): 2.5 km across in orbit, 1.5 in the burn, 0.8 in the dive, ~300 m low,
  the finish ~150 m over the runway; the rivals' tube follows the next ring's size; their height wander scaled to their
  height over the ground.
- **The line:** high it is absolute height; low it is height over the ground (`air.alt(u, x, z)`).
- **Rivals:** AURORA's pilot — their heat sense on the race's air, their top speed by height, never under the ground.

## Built on what's there (and what changes)

- **flight.ts:** `airModel` hooks in the orbit rules (drag, heat, the speeds), the ground and rock tests below 30 km.
- **race.ts:** `pilot` (tube by the next ring, height wander by AGL, the throttle by height), `pilotThrottle` (heat on the
  race's air), `gatesAir` (each ring's size), `respawnAir` (speed by height), the wreck's fall stopping on the ground.
- **course.ts:** `air.ringAt`, `air.alt(u, x, z)`, `gatesAt`, the runway's level in `groundH` (terrain.ts).
- **airtrack.ts:** rings and their membranes scaled each; the station's wreckage (AURORA's ice, `iceU`).
- **main.ts:** every craft's ground `world.surfaceAt`; the HUD's height in metres low; the minimap's window by height;
  the runway's lights.

## Measured (first build)

- A fixed-step race: the whole field from orbit to the runway in 69.6–75 s; 0 wrecks (default and hard), no overheats, 2
  rings missed in the field (low down). Getting there:
  - *the heat:* at the orbit's own air the even-heat speed fell from Mach 25 to 12 in 15 km and the whole field overheated
    for 7 s — the heat's scale height gentler (Mach 25 at 100 km, 20 at 90, 15 at 80, ~12 at 70), held at 1.3, gone by
    35 km; and the burn shallow (100 → 60 km over ~85 km: time to shed what the heat asks);
  - *the pilot low down:* aiming 6–18 km ahead it cut the S-bends ~480 m (wider than the arches) — ~1 s ahead there (at
    0.5 s the craft, slower to pitch than to aim, overshot the dive's pull-out into the ground: six wrecks); its wander a
    little over half the ring; the arches 420 m;
  - *the runoff:* past the runway the line climbs away (at 45 m the field flew into the mesas after the finish) — the
    line's height by z, not u (u stops at 1 at the finish).
- Bughunt (race, TRIAL 1 racer, DUEL 2, rival levels, ghost) all pass.
- Frame cost: low over the mesas HIGH 3.37 vs SPRINT 3.28 ms, LOW 0.45 vs 0.56; in orbit HIGH 3.41 vs AURORA 4.05.

## Checks

Every phase flown by the field without wrecks it didn't choose; the AI through every ring; heat — the field brakes in
the burn and none burns up; no one into the ground; bughunt (race, DUEL, trial, ghost); AURORA unchanged (its race and
DUEL); frame cost through the phases (the space pass → the ground); critics on art and on code and play; ROGUE
(tools/airrogue.mjs, generalised) and medals.

## Risks

- **The physics change** must leave AURORA, HUNT and FREE ROAM exactly as they are: everything behind `airModel`.
- **Turning low:** the flight model's turn is ~4 km round at Mach 8 — the low line sweeps; the mesas stand beside it.
- **The minimap and the HUD** were built for 95–250 km.

## Round 1 (critics, 2026-12-08)

Art critic (5/10): the orbit opening and the reveal under the cloud good — but the burn showed no heat (a pale soap-bubble
rim), 10–52 s was one view (the drag the user named in AURORA), the handover from space to the world popped (the cloud
deck a white island with stepped edges on the planet's beige clouds), there was no landing (the field crossed the runway
at 75 m and flew on), and the screen's text was AURORA's (the controls card's curtains, "Orbit, 1 lap", a straight-line
map). What changed:

- **The burn:** the sheath orange → rose → white-violet with a body glow and a long tail streaming past the wings; every
  trail fire-coloured in it, the rivals' heads orange and bigger — a meteor shower ahead; the frame's edges glowing.
- **What falls with you** (src/reentry.ts): 56 of the station's pieces burning down beside the field through the burn,
  slower than you (you overtake them), glowing, trailing fire — by the race clock, not solid, 150 m and more off the line.
- **The handover:** the low cloud deck only as you come down near it (below ~9 km): one cloud look at a time.
- **The landing:** the finish at the runway's threshold (an arch ~170 m half across it, ~25 m up); every finisher rolls
  out on it — the nose level, down to it, braked to a stop short of its end, in a parking lane: the field parked side by
  side behind you. The runway 10 km. The line eased onto it over ~8.5 km and the low S-bends ±300 (blended in 3.5 km, and
  with ±500 bends, the fastest pilot swung ±300 m round the line and came in wide of the arch); the pilots' aim ~1.4 s
  ahead low down, down to 20 m over the ground for the small rings.
- **The text:** the controls card its own (the burn's band, the ground and the mesas solid below 30 km, no curtains); the
  menu card ("Sprint, orbit to ground", "160 km → 0", "The burn ~100–35 km"); the map the descent in profile (a square-root
  height scale, the burn shaded, the cloud deck, the sections named).
- **Measured:** 0 wrecks, no overheats, 1 ring missed in the field; NORMAL's field 66–69 s, every finisher parked on the
  runway; bughunt (race, TRIAL, DUEL, levels −0.7 and 4.5, ghost) all pass; AURORA unchanged (all its modes pass).
- **Still open:** the station's hulk over the deorbit, the chase camera's bias above the velocity in the dive, the planet's
  detail from 40–150 km, the ground's dithered arrival under the planet's clouds, the runway's markings and lights, its own
  low dawn light, the corridor beacons over the desert.

Code critic (round 1): AURORA, HUNT and FREE ROAM unchanged, the field clean at every level, no hitches, determinism exact
— but the burn rewarded ignoring the heat (W+Shift held through it, overheated 13.6 s, 59 s; braking well, 64), the AI
judged the heat at the lowest point ahead (cold, in a band), the RIVALS setting moved the winner 1.5 s, a missed low arch
cost 0.13 s (cut to the Mach 8 floor), a 3° glide into the ground at Mach 9 was fatal, the menu read "3 Rings" from other
pages, the minimap a fixed 380 km window, THE DIVE's banner while the heat still rose. What changed:

- **OVERHEAT** locks the throttle and the burner till it cools to 0.3, and held at full heat 1.5 s more you burn up (a wreck:
  the repair at the last ring) — W or W+Shift held through the burn now burns up at ~148 km; a pilot braking well finishes
  in ~62 s, NORMAL's field 68–72.
- **The floor** Mach 5 low down (8 in orbit): a missed arch costs.
- **The AI** judges the hottest air ahead; the RIVALS level sets how hot it runs (NORMAL's field 68–72 s, IMPOSSIBLE 63–66).
- **The ground** slope-aware and lethal by the angle (~5°), not a fixed 150 m/s.
- **The minimap** closes in as you come down (2 km back, 12 km ahead low); the menu's ring count the course's own; THE
  DIVE's banner at 212 km.

## Round 2 (the art critic's open items and the code critic's small ones, 2026-12-09)

- **Its own dawn:** the sun ~7° up and ~73° right of the run — long mesa shadows across the line, an orange haze (it
  shared CANYON RUN's ~19° dawn: a hazy late morning). Ahead, ~27° off, its glare sat over the runway and bleached the
  craft; at ~50° the S-bends swung it into view and washed out half the frame.
- **An airfield to land on** (src/reentry.ts `Airfield`, world.ts `#ifdef REENTRY`): grey asphalt rubbered through the
  touchdown zone, piano keys, its number (36), the aiming point, the touchdown zone's bars, a yellow-chevron blast pad; its
  lights as sprites never under 3 px — the edges (amber at the end, red across it), the green threshold bar, the approach
  line and crossbar, a rabbit at 2 Hz, PAPI red/white by your height; a tower, three hangars on an apron and a windsock.
- **The final approach:** the line straight onto the runway for its last 5 km, down to ~25 m by 281 km; the last gate on
  the straight final (at 276 km along the line it sat in the bend onto it, cut wide by the field); the pilots' wander
  gone, their look-ahead ~0.6 s, no burner and down to ~Mach 9.5 over it (at IMPOSSIBLE your autopilot came in at Mach
  12.4 and missed the arch). The field crosses the threshold ~5–100 m off the centreline at 30–50 m.
- **Close to things low down:** tall buttes in pairs framing each low arch, two mesas walling the arch at 264 km — solid,
  ~60 m outside the arches.
- **By day:** below ~10 km each rival a team-colour disc with a dark rim (never under 8 px); the corridor's beacons thin
  and fade out below ~5 km (they hung over the desert as pale glass slabs).
- **The camera** looks above the craft's travel by how steep the fall is (up to 20°): the planet's limb in frame through
  the deorbit and the dive.
- **A station, not ice:** its wreckage in orbit — lattice truss, solar wings, gold-banded modules (each solid as a capsule
  along its long axis); its hulk (~2.4 km of spine, modules, wings) beside the tube over the deorbit; the pieces burning
  through the burn charred and white-hot on their leading faces, trailing soft flickering fire (a cone was a flat wedge).
- **The handover:** the blocks were the space pass's acos(n.y) — float32 resolves ~2 km just under the camera (atan
  now); from high up the planet's cloud shell lies over the world too (it arrived as a clear red disc, a hole in the
  clouds), the deck taking over through 8.5–6.5 km; the landforms sunk till the deck is in.
- **The minimap** below ~30 km: a dark backing and the runway, a dark bar edged white.
- **Code critic's small items:** OFF COURSE by the next ring's size (3 km at the least); ROGUE's replay takes the race's
  air; bughunt's DUEL at IMPOSSIBLE waits for and reports the ROGUE (60.13 s here, 118.90 on AURORA). Left: the rivals'
  one-step burner blink at their energy threshold (hysteresis made NORMAL's field 2–4 s faster).
- **Doc fixes:** every craft's ground is `groundH` (not `World.surfaceAt`); the finish arch's half is ~210 m at the
  threshold (RE_RING 420 → 170 over 279–282.5 km).
- **Measured:** 0 wrecks, 0 missed rings, no overheats at levels −0.7, default, 4.5; NORMAL's field 68.0–72.4 s;
  ROGUE 60.13 s (MEDAL_H 70: gold 67.9); bughunt all modes pass; frame cost (HIGH, M5) through every phase at or under
  the round-1 build's, the dive's peak 6.4 ms (was 8.1).

## Round 2b (critics on round 2, 2026-12-09)

Art critic: 6.5/10 (round 1: 5) — the reveal to the landing a real race, the station's wreckage a station, the burn heat;
but the opening lost its sun, the dive still dragged, the 9–4 km handover crude (riverbed lines, floating rocks, a halftone
deck), the sheath a glass capsule, the close pieces torn meshes. Code critic: nothing broken, every level clean — but ROGUE
never landed, the IMPOSSIBLE field parked inside each other, the burn couldn't be survived by reacting to anything on
screen, the 264 km mesas never built, wings killed on empty space. What changed:

- **The opening's sun:** RE-ENTRY's own orbital sun ~25° right and 13° up over the limb (terrain.ts `REENTRY_ORBIT_SUN`),
  swung to the ground's low dawn through the burn, 110–45 km — the space pass's sun now a uniform (`uSpSun`).
- **The sheath:** a burning shock — rim and nose cap only, orange-red to deep red, streaming; outer faces only (nosed down
  the chase camera was inside it: a cream hood).
- **What burns:** the station's modules, charred, hot on their leading faces only as the air at their height heats them;
  ~20 cooled pieces through the dive trailing grey smoke, falling past you.
- **The dive:** the planet's finer octaves held lower; the field's trails white vapour under ~20 km; the pills fade from 28 km.
- **The handover:** riverbeds only under 4 km; the deck continuous (no halftone); the world only inside the white-out.
- **The hulk** 1.4 km off the line, under it, lit, still, solid (capsules in the wreckage; the rivals steer round it).
- **The burn, fair:** burn-up only while not braking; OVERHEAT sheds 1100 m/s²; a HEAT AHEAD · BRAKE cue; the card says it.
  TRIAL: braking ahead 62.2 s, overheat-then-brake 62.8, braking at 30% heat 63.2, W 70.6 (burn-up), W+Shift 76.1 (two).
- **The landing:** ROGUE rolls out; parking by finishing order (≥ 31 m apart at IMPOSSIBLE); the haze lobe toward the low
  sun narrower; the runway's lights brighter with distance, shoulders, a concrete blast pad; at rest a slow orbit round
  your craft; the dust fades as you slow; the next course boots after your roll-out.
- **Solid as drawn:** the station's parts oriented boxes, modules drums (phantom wrecks 3 of 49, were 22 of 57); the
  mesas at 264 km built; buttes upright; the dive's pull-out ring ~950 m (passed ≤ 0.81 of its half at IMPOSSIBLE).
- **The map:** each ring its own size.
- **Measured:** 0 wrecks / misses / overheats at −0.7, default, 4.5 (NORMAL 69.3–72.6 s); ROGUE 60.42 s; bughunt 23/23.

## Round 3 (critics, 2026-12-10)

Art critic: 6.5/10. The orbit opening is now the best minute, the 9–4 km handover is clean and the threshold is a real
airfield moment. But the reveal arrived as a one-frame cut, the dive still dragged (its pieces black specks 5–17 km
ahead), the final's focal point was a white bloom ball, the sheath was a glass capsule under the HUD's Mach digits, and
the rest camera lost your craft. Code critic: nothing crashed and every level was clean. But the HEAT AHEAD cue was on for
17–34 s of every race (obeying it cost 9 s), brake taps defeated the burn-up rule, EASY's field beat NORMAL's, there was no
IDEAL (RACING LINE silently blank), the hulk was solid far beyond what was drawn, and ring 16 was a near miss. What changed:

- **The reveal:** the deck tears open diving at it, in ragged holes that widen evenly with height from 4.5 km down to the
  sheet. The sheet thins near the eye, the world arrives from 5.8 km under full cover, and the far ranges sink by height
  under the space pass's switch. The worst one-frame brightness drop went from 65 levels to 4.
- **The airfield's lights:** max-blended (never summed). Each light is held under the bloom threshold past ~2 km. Only the
  green bar and the rabbit run hot at range.
- **The rest camera:** its slerp was aliased to its own quaternion, so the lookAt was thrown away. It now orbits 44 m out
  and 13 m up, over the parked neighbours, with your craft left of centre and clear of the results card.
- **HEAT AHEAD:** predictive, shown when coasting on for 8 s would overheat you. It shows as a banner once, then BRAKE on
  the gauge, and never above 140 km. A pilot obeying it finishes within 0.35 s of perfect braking, with no overheat.
- **The burn harder to cheat:** braking spends the burn-up count rather than resetting it, and an overheated hull cools at
  0.55×. TRIAL (LOWWS): perfect 62.13 s. Taps at full heat burn up (79.1). Overheat-then-brake is 67.3 (was 62.8; +5 s).
- **The field:** rivals never use the burner in hot air unless well under its safe speed. The level is also a pace on the
  low course (7% per level below NORMAL, 2.5% above, faded over the last 25 km) and bites harder in the burn below NORMAL.
  Winners, band off: −5 83.6, −3.5 75.4, −2 71.6, −0.7 68.5, 0 67.3, 1 66.1, 2.2 64.3, 4.5 63.4. With the band on, EASY
  is +3.1% over NORMAL. No wrecks, misses, overheats or burn-ups at −0.7 to 4.5, band on and off.
- **Parking:** each racer brakes exactly onto its slot (v²/2d, at least 60 m/s²). At "at least 450" slots 0 and 5 parked
  14 m apart.
- **The hulk:** solid as drawn, as oriented boxes round each part (lanes wrecked 20–40 m from anything drawn: 5, all inside
  the truss lattice; it was 127 lanes at 40–160 m). It is turned ~55° across the way, 450 m under it, so it reads as a
  wreck you skim rather than a pylon.
- **Rings:** the pilot aims at each low arch itself within ~1.5 s of it. The big orbit rings are left alone: there, aiming
  at the ring moved the field into the wreckage.
- **The dive:** speed lines by height over the ground (faint in the dive, where they read as warp bars). Its smoking pieces
  are set going as you come within ~6 km, start over the line and fall through your height as you reach them, drifting
  across under your path. They leave dark puffs in the air: their ribbons, seen end-on, were short wide boxes. Bodies under
  ~3 px shrink away, cold ones fade into the beige, and burning ones glow ember on every face.
- **The sheath:** its rim is broken into streaming flame tongues behind the nose. The flight camera keeps its height (even
  1.2 m lower, the sheath's outline was lost). The Mach readout dims while your craft sits on it.
- **The sun:** one disc whose size follows the height. Two cross-faded suns made a flat cream egg at 18–32 s.
- **The HUD:** the standings are shown with hysteresis (POS read 10 → 6 → 3 in a quarter second at Mach 25). The minimap's
  backing is shown at every height, the rivals' burner flame eases on and off (a strobe at ~11 Hz), and the preview says
  280 km.
- **IDEAL and ROGUE:** `tools/airrogue.mjs MODE=ideal` (every ring, no wreck, keys held ≥ 0.1 s) gives IDEAL 60.467 s and
  RACING LINE (`public/lines/reentry.json`, `air: 1`), drawn at its height, turned to the eye, faded within 1 km and shown
  ~28 km ahead. ROGUE re-searched from it: 60.05 s.
- **Waiting on the user:** the AI's ratio to IDEAL, and the medals with it. NORMAL's winner is ~1.12× IDEAL against the
  1.64× rule elsewhere, and the user will decide after timing their own runs (2026-12-10). `IDEAL_T.reentry` is left out
  until then; only the medals read it.
- **Still open:** the planet shows no landforms in the dive (stamp the mesa field from ~20 km), the dive smoke is subtle,
  one rival wrecks on an orbit chunk at z 38.8 km at level −2 (recheck once the level is set), the rivals are still
  beads, and finishers cross the threshold left of centre.

## Round 3b (critics on round 3, 2026-12-10)

Art critic: 7/10 (round 3: 6.5). The reveal is a real tear through the cloud (biggest one-frame step 5.3, was 65). The
sun egg, the warp bars and the hulk-as-pylon are fixed, and the minimap reads at every height. Still weak: the dive, the
final (no runway until ~1.3 km), the sheath (a glass dome) and the payoff hidden under the results card. Four regressions
came from round 3: standings gaps, a horizon line, sand discs and a ribbon behind the parked craft. What changed:

- **Regressions:**
  - Standings gaps are never negative or smaller than the row above, and POS is held 0.6 s.
  - The cloud sheet dissolves at a grazing angle, and its far fade comes in under 5 km.
  - No sand wisps in an air race.
  - The engine's ground glow fades out with speed.
  - A finisher's trail fades as it stops: parked, its 60 m gap left a ribbon from its engines back over the runway.
  - Its engines idle.
- **The dive:** smoke is laid by distance along each piece's path, so a trail is one drifting, billowing plume. Each piece
  has an ember, and the pieces are lit by the sun (unlit, they were black specks round the rings).
- **The sheath:** flame tongues cover everything but the nose cap, with real gaps. Its outline is ragged (vertex noise),
  its rim softer, and it eases in over 0.3 s instead of popping in after a repair.
- **The payoff:** the results card is docked right on RE-ENTRY. The rest camera swings ±46° behind your craft, at 44 m
  out and 13 m up, with the craft in the left third.
- **The final:**
  - A 2.5° glide onto the threshold, eased up from 120 m after ring 16 to ~330 m at 275 km, 25 m over the threshold.
  - Rivals are eased onto the glide line over the last 4 km. They crossed 80–110 m high and up to 320 m off; now
    54–74 m high and within 64 m.
  - The finish diamond is hidden in the last 4 km.
  - The runway lights sit 3.5 m up, at least 5 px, a fuller disc far off, at 0.7 far brightness. Max-blended over the
    bright haze they were invisible from 4 km.
  - The runway is paler with distance.
- **The HUD:** speed lines are half strength by 2.4 km. The Mach readout is lower, smaller and dim under the craft.
- **RACING LINE in the air:** ~5 px on screen, faded within 150–600 m, 12 km ahead low down.
- **IDEAL and ROGUE** re-recorded on the glide line: 60.467 s and 60.050 s.
- **Measured:** no wrecks, misses or overheats from −0.7 to 4.5, band on and off. Winners are unchanged (NORMAL 67.3 band
  off, 69.3 band on). Parking ≥ 31.7 m. bughunt passes.
- **Still open:**
  - The runway's surface doesn't read beyond ~1.5 km, though the lights draw it as an "A" from ~2 km.
  - No landforms on the planet in the dive.
  - The 70 s sun wash on HIGH.
  - The rivals are beads.
  - The AI's ratio and the medals wait on the user's times.
- **The code critic, round 3b** (on 252649c), and what changed after:
  - HEAT AHEAD is no longer gated at 140 km. A pilot obeying the game's own cue on screen, holding W+Shift, now finishes
    62.5–62.8 s with no overheat; it was 68.7 s with 20 s of OVERHEAT, against 62.2 for perfect braking.
  - The low-arch aim works across only, keeping the slope to the far point and 40 m over the ground. It once dipped the
    field to 3 m, and when it took its height whole from the far point every rival missed ring 11.
  - Places come from real distance along the line (they flipped 10 → 1 → 10 at ring passes).
  - Sand wisps are never emitted in any flying mode, and are counted per second. The dive's smoke only comes from pieces
    ahead or within 1.5 km. The hulk's modules collide as drums.
  - The level is steeper below NORMAL. EASY is +3.0% over NORMAL with the band off, and the levels are monotone.
  - A velocity-ray dodge was tried and reverted: it brought two debris wrecks at IMPOSSIBLE in orbit.
  - Measured from −2 to 4.5, band on and off: 0 misses, 0 wrecks, worst ring 0.82, min AGL ≥ 37 m, finish within
    −125..30 m of the centreline. Winners, band off: −5 91.0, −2 72.3, −0.7 68.8, 0 66.8, 1 66.0, 4.5 62.8.
  - Still open: two debris wrecks at level −5 on the orbit chunk at z 38.8 km. This matters if the user's ratio needs
    levels that deep; fix the dodge then. The post-finish boot stutter is also still open.

## The user's playtest (2026-12-11)

The user flew it on 4417: 65.1 s, with a crash, never braking for the heat. Feedback and what changed:

- **"The checkpoints always point up":** every ring stood upright, turned only to the line's heading, while rings 3–12 sit
  on a 30–60° dive. Rings, membrane, flash and rails now face along the line in 3D (Checkpoint.climb, cpDir), and the pass
  test is that plane.
- **"I always burn up":** the heat ×0.7 (the even speed ~13% higher, overspeed heating a third slower). A burn-up comes
  back hot (heat 0.7) after a 5 s repair (1.5 + 3.5, the pieces homing the whole time). Burning up and repairing had been
  6 s faster than braking for the heat; now it is 1.1 s slower, at the autopilot's skill.
- **The heat bar:** thicker, a dark track shading cool to hot, a white tick where the heat is heading (8 s on); its label
  small, on a dark chip, with the key (HEAT AHEAD · HOLD S). A start tip.
- **"The runway should be cut 50/50 by it":** the runway now runs 276.5–286.5 km, centred on the finish. Its centreline,
  the line's approach and the rings are unchanged; the PAPI is at the glide's aiming point.
- **Lines and pace:** IDEAL 57.13 s, ROGUE 57.13 s (airrogue HOLD=1). NORMAL 64.42 s at AI level 0 (the user picked NORMAL
  at their time × 1.04, ~1.12× the IDEAL). Medals provisional: 62.6 / 66.4 / 71.0.
- **Open:** at IMPOSSIBLE skill the player autopilot (which has no landing assist) leaves the last low S-bend at Mach 11,
  swings 400 m wide and misses the 219 m finish ring. Rivals, the IDEAL and the ROGUE finish clean. If humans hit it too:
  end the S-bends sooner (a longer straight final), or widen the finish arch.
