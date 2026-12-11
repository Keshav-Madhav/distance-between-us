# EJECTA (design, 2026-12-08)

CINDER's new race, from the approved slate: "The volcano erupts during the race. Bombs arc across the sky, and glowing
rings mark where each will land a few seconds ahead. Impacts leave craters, fire and debris that stay on the course."
Built like THUNDERHEAD — a place and something happening in it, on the race clock, driven normally.

## The run: two laps round an erupting cone, ~2 × 45 km, CINDER's dusk

| lap | What |
|---|---|
| 1 | The loop circles a great cone (~3 km high, ~25 km across) at 8–14 km from its summit, across ash plains, lava fields and a pass on its flank. From the grid it smokes; a few kilometres in it erupts: a column of ash and fire, the sky darkening, lava fountains on its rim. Bombs start to fall ahead of the field — a glowing ring on the ground 3–4 s before each lands, the bomb arcing in from the summit, a streak of fire. |
| 2 | The course you raced is changed: the craters, burning debris and spatter from lap 1 still there, new bombs falling faster, closer, in salvos. The last kilometres under a full eruption. |

## The bombs

- **On the race clock, from a seeded schedule** (as THUNDERHEAD's strikes): each salvo's time, how many, how spread.
  Where they land is set relative to the course ahead of the leader (or you, racing) at the moment they are thrown —
  1.5–4 km ahead, across the corridor — so they always matter and are always fair.
- **Telegraphed:** the bomb is visible from the moment it leaves the summit (a fireball with a smoke trail on a
  ballistic arc), and its landing point is a glowing ring on the ground, tightening as it comes, 3–4 s ahead (at Mach 8
  that is 8–10 km: you see it from far off).
- **Impact:** a flash, a shockwave ring, debris thrown, the ground shaken (camera kick by distance), the sound.
  Under it: a wreck. It leaves:
  - **a crater** — a real dent in the ground (a course mound with negative height, terrain.ts `MOUNDS`, so the physics
    and the drawn ground agree), scorched black with a glowing rim cooling over a minute; a shallow one — at Mach
    speeds a deep one's rim is a launch ramp (the FLASH FLOOD lesson) — and fun to clip as a hop.
  - **burning debris** — a few blocks of glowing rock around it, solid (the World.near hook, as the storm trees);
  - **fire** — as THUNDERHEAD's burning trees: flames and smoke that last, lighting the ground at dusk.
- **The AI** learns of each landing at the throw (as THUNDERHEAD's trees at the strike): its zone goes into
  `course.rocks` so the field steers round it; the craters and debris stay in.
- **Determinism:** everything — schedule, landing points, craters — is derived from the race clock and the course,
  recomputed at the top of each step (as `syncStormRocks`), so savestates, replays and the solver agree.

## How it looks

- **The cone:** a course term in `groundH` (JS and GLSL from the same constants), its summit crater glowing; the
  eruption column (an animated mesh: billowing ash lit from below by the vent), lava fountains, a glow on the
  undersides of the ash cloud spreading as the race goes; the sky darkening (the light preset's exposure, as FLASH
  FLOOD's downpour).
- **Ash fall:** falling ash particles thickening in lap 2.
- **REDUCE FLASHING** (THUNDERHEAD's setting) tames the impact flashes.

## Checks (as before)

A full fixed-step race with every crash logged against its context (and which were under a bomb); bughunt in every
mode; frozen-frame cost on HIGH and LOW against CALDERA; a shader check on every biome; live captures; critics on art
and on code and play; IDEAL, ROGUE and AI level from the solver (the bombs are on the race clock, so the solver sees
the same race).

## Risks to watch

- **Fairness at Mach 8:** a ring must show long enough ahead; bombs never land where a craft cannot avoid them (not
  inside a gate's width when the field is near it); salvos spread so a gap always exists.
- **The AI:** the THUNDERHEAD lessons — it must know at the throw, not the landing; drift ~200 m in bends; obstacles
  on gentle stretches.
- **Craters:** shallow enough never to wreck by themselves; the MOUNDS list is shared with the course's own mounds
  (32 at most).
- **Performance:** fire lights and smoke pooled and capped (THUNDERHEAD: pinned fires, a cap of 18).

## Round 1 (critics, 2026-12-08)

Art critic: not delivered — the first salvo came down behind the field, a beacon up close was a flat orange slab, the
column a see-through funnel, the bombs in flight invisible, impacts a second sunset, lap 2 the same as lap 1, the cone
no bigger than the cinder cones round it. Code critic: craters stale after a savestate restore, the airborne guard a
no-op, a wreck cancelling every bomb left, particles per frame not per second, lap 1's craters gone by lap 2. What
changed:

- **The bombs (race.ts):** salvos from 13 km; a bomb is thrown only if it can fly its whole warning (closer than that
  when throwing starts, it never is); the reference is you racing or the leading racer still racing, and a bomb is
  cancelled only once every racer still racing is past it (a finished or replayed racer counted, and a wreck rewrote
  the rest of the course); each landing handled once (a flag, not a window on the clock); nobody 40 m up or ghosted
  after a respawn is hit; the craters are in the ground before the landing is told (the fire on the crater's floor).
- **The craters in the ground:** the 32 slots hold the craters nearest ahead of the rearmost racer still racing, lap
  by lap — lap 1's are there in lap 2; laid again whenever that set changes, keyed by its indices in an ES private
  field (not in the savestate: restored, the ground is laid from the bombs, never kept from the abandoned future).
  Their scorch and glow on the ground: the nearest 32 to the camera within 8 km; the rims glow ~90 s, the floors ~35 s;
  scorch rays out to three radii.
- **Warning:** a beacon 1.5 km tall, a white-hot core in an orange glow, soft across its width, gone near the lens,
  fading in from the throw, a steady beat (0.8 ± 0.2); an upright curtain of light round the landing closing from 320
  m to 1.1 × the hit's radius; additive light only dimmed by the fog.
- **In flight:** the fireball ≥ 0.04 × its distance across (a dozen pixels anywhere); its trail laid along the arc by
  the race clock (the same per metre at any frame rate, nothing in a hitstop) with a dark smoke trail lasting ~4.5 s.
- **Impact:** a 0.15 s flash, a fireball turning to smoke inside the second, molten rock in streaks four times the
  size, a dome of ash; an ejecta curtain (an inverted cone of rock and ash, its inner lip glowing) and a dust wall
  ~30 m tall racing out to 1.1 km. Sprites' centres at least half their size off the ground.
- **What stays:** a column of smoke over every crater (gone near the lens), six debris blocks 12–25 m round each,
  glowing in their cracks and cooling over a minute (placed once at the landing), fires 24 at most.
- **The eruption:** the cone 5 km high (its foot, and so the course, unchanged), steeper at the summit; the column a
  solid trunk ~600 m wide spreading above into an umbrella cloud at 8–10 km that grows from 3 to 25 km across through
  the race, its underside lit over the vent; the sky going to a red-brown ash dusk (the light, not the exposure: the
  lava and fire keep their brightness). REDUCE FLASHING tames the flash, the beat and the shake.
- **Still open:** ash fall in lap 2, an INCOMING call for a salvo off screen, fountains in bursts, cinder cones in the
  sightlines to the summit.

## Round 2 (critics, 2026-12-09)

Art critic: 5/10 — the bombs now land ahead and are seen coming, lap 1's damage stays; but the debris read as glowing
lattice "eggs" the field flew through, crater floors as flat yellow planes, the dust wall a tan pane, the umbrella a
floating saucer, the trails strings of beads, the dusk never arrived, and every gate flashed the frame cyan. Code critic:
deterministic, bughunt clean, IDEAL replays — but the glow pool full from ~8 s refused half the bombs' heads (they
blinked), rivals dodged bombs that could never hit them (every crash, spin and contact of the field), NORMAL at 1.56×,
the first salvo landing behind a fast start, a restart keeping the last race's craters. What changed:

- **Debris** dark basalt, glowing in world-space fissures, each its own lump; thrown over 0.7 s from the crater,
  outward, never within ±200 m of the line; dissolved near the camera.
- **Craters** crust over (the floor fainter, τ 20 s), the glow capped and cut into cracks. **Dust wall** torn, ragged,
  ash-dark, gone near the lens. **Ejecta curtain** a dark crown, its glow only at the lip's foot, gone near the lens.
- **Umbrella** on the column's top, faded in with the eruption, lumpy, lit only near the trunk, out to 36 km.
- **Trails** dashes along the arc, white-yellow to red; the smoke pale, uneven, faded near you. **Heads** their own
  sprites (never refused); the glow pool 4,096 here, the fountain 100/s, fires by density.
- **The dusk:** cirrus, moon and cumulus darkened under the ash; uEjDark to 0.6 by 42 s. **Plumes** dense, billowed,
  sun-lit on one side; crater **fires** bigger, seen to 7 km.
- **Warning:** beacons ≥ ~8 px at any range, a white core in a red rim, beating 1 → 4 Hz over the last second; INCOMING
  once a salvo, with which way is clear if one will land on your line.
- **Play:** a bomb's zone an obstacle only to a racer arriving within ±0.4 s of its landing (footprint 60 + 25 m);
  salvos clear of the ~2 km before a gate; lap 1's first from 17 km, none thrown to land under ~0.2 s ahead; a restart
  and a restore lay the ground clean. AI −0.25: NORMAL's winner 48.07 (1.66×). Field: NORMAL, band on 0 incidents.
- **Game-wide:** gates' crossbars and tower lights dimmed within ~600 m of the camera (the cyan flood — cause inferred,
  not yet seen gone in a live run); the Mach barrier on CINDER a warm heat flash.
- **Still open:** the bombs have no stakes (none hits anyone; a design call — LEAD_S 0.7 puts every landing ahead of
  the reference); ash fall in lap 2; impacts' streaks still round; the HUD minimap ring per landing; IMPOSSIBLE's wide
  misses at the far bends; EASY's one contact pile-up.

## Round 3 (art critic, 2026-12-11)

Art critic: 6/10 (round 2: 5) — debris dark basalt, thrown and tumbling, never in the lens; lap 1's craters no longer flood
lap 2; the dust wall, the gate flash and the Mach veil gone; but two white-outs a race from the edge glow, lap 1's plumes
giant orange funnels in lap 2, INCOMING blinking through a third of the race over the HUD, the column a thin pale wisp from
the south.

- **Edge lines and markers** dimmed near the camera and held under the bloom threshold (course.ts nearDim, as the pylon
  tips): the same live window now 51–64, was up to 173. Offset over the ground.
- **INCOMING** only when a bomb lands on your line (WATCH THE BEACONS once), 1.2 s, compact under the gate label; every
  warning's sub-line as wide as its text.
- **Plumes** narrower, puff-billowed, capped, gone by ~500 m. **Column** twice as wide, fogged as if half as far, its trunk
  lit; **umbrella** darker underneath, torn, over the start/finish by 35 s.
- **Lava** crusted near the camera (CINDER-wide). **Debris** dissolved over 60–140 m.
- **Still open:** impacts still round fireballs, smoke trails strings of puffs; the dusk and ash fall; a one-frame bright
  lava patch under the craft at 23.05 s and 24.62 s (also on the round-2 build — a bomb landing's glow?).

## 2026-12-11
- **The other lap's gates:** every loop of more than one lap now shows only your lap's gates, the start/finish, your next
  and the one after (course.ts update: each gate's lap kept, its instances' matrices zeroed or restored when your next
  gate changes). On EJECTA lap 2's gates had stood between lap 1's — a dark beam across the way ahead at 14 s, gone.
- **CINDER's edge markers** dissolve as they come near (nearDim dissolve) instead of dimming: dimmed, they read as flat
  grey-lavender panels over the track at ~40 m (23 s).
- **The "one-frame lava flash" (23.05 s):** a broad lava river sweeping into the frame's edge and out between frames at
  Mach 9 (whole-frame luminance per frame, the frames looked at) — not a fault.

