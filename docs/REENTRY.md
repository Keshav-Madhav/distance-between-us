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
