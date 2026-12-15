# The rivals of free roam — design (2026-12-15)

The user, 2026-12-14: rivals "need to be ultra creative … not one, but multiple rivals just going about, existing, not
always there, but you can find them going about randomly, like No Man's Sky or traffic systems". 2026-12-15: build all
of the fun slate (this, the bolder wake, living-world events, style runs) in one big pass with performance passes after,
"so pick any and all". This is the pick.

## The idea in one line
Every world has its own pilots — a few crews and some loners — who live there whether you're around or not. You come
across them by chance, can join in or leave them be, and they remember what you did.

## Who's out there (crews, each with a routine)

| crew | what they do when you're not looking | what you can do |
|---|---|---|
| **Couriers** | flat-out point-to-point runs between the world's landmarks (a place, a spire, a lake), one or two at a time | draft them, race them to their drop, or cut in front |
| **Convoys** | a slow procession of heavy haulers (big, lit, slow) with fast outriders zig-zagging round them, crossing the world on a long route | ride along in formation, slalom through, or bump the haulers (outriders come after you) |
| **Stunt crews** | hang round arches, gaps and canyon walls, threading them, rolling, skimming — over and over | they dare you to beat their best (style runs score it) |
| **Street racers** | gather at a meet (a spire, a frozen lake, a rooftop) at certain times, wait, then go | pull up and flash your lights: a dash to a landmark, a ring of rivals |
| **Scouts** | fly far out to the edges — peaks, caves, the cloud sea — and loiter | follow one and you find the world's quiet corners (and its crystals) |
| **Storm chasers** | appear when a living-world event starts (a sandstorm front, a meteor shower) and race towards it | follow the chasers: they lead you to the show |
| **Scavengers** | converge on big wrecks — anyone's, yours too — circle the site, pick it over | a wreck leaves a gathering behind it |
| **Wardens** (YAKOU) | the neon gang's patrols on their own streets and rooftops | speed through their turf and they chase you out — a pursuit |
| **Wanderers** | lone pilots cruising, sightseeing | wave (quick chat): they wave back, fall in beside you for a while |
| **The Legend** | one golden-trailed pilot per world, seen rarely, impossibly fast | catch it once — a trophy that stays |

## Not always there — the population
- Each world keeps a cast of ~20 named pilots (crews of 2–6 and loners), with homes, routes, schedules (by world time).
  At any moment most are elsewhere: a director keeps only 4–10 in the 5 km round you, by drawing them along their
  routes — a traffic system, not spawn-on-demand. Far ones advance on a coarse clock (where they'd be), near ones fly
  for real (the same hover and flight as yours: they take off off ridges, skim, crash).
- Signs before sight: long contrails in the sky from kilometres away, the sound of a pass, a radio line ("CONVOY
  CROSSING THE SALT PAN · 12 KM"), a quiet PILOTS NEARBY chip — never a map full of dots.

## They remember
- Each pilot keeps what happened with you (localStorage): races won and lost, bumps, waves, escorts, the times you
  wrecked near them. Beaten twice, a street racer comes looking for a rematch; bumped, a convoy's outriders know your
  paint; wave often and a wanderer starts appearing more.
- A small **PILOTS** card (button + key) lists who you've met, their crew, their mood to you, last seen where.

## Meeting them — the moment of contact
- Close in behind or alongside and their name tag fades up with a one-line state ("COURIER · RUNNING TO THE NEEDLE").
- Their dares come as a card with buttons (and keys): **RACE** · **FOLLOW** · **IGNORE**. A race is a dash: a beam
  rises at the landmark, a timer, the two (or the ring) of you; the finish line is the beam.
- A crew is a little system: convoy outriders protect the haulers; a stunt crew takes turns; street racers line up.

## Living together with the other new things
- **Living-world events**: chasers appear and lead you there; the event's danger catches pilots too.
- **Style runs**: the stunt crews' best is the score to beat; their names on the world's board.
- **The wake**: a hauler's wake flattens a path; couriers' sand sheets you fly through.
- **Big wrecks**: every pilot can wreck — huge, seen from far; scavengers come.
- **Instant replay**: in free roam too (later), so an encounter can be kept.

## How it's built (sketch)
- `src/pilots.ts`: the cast (seeded per world: names, crews, homes, routes on the world's landmarks), the director
  (who's near, who's coarse), memory.
- Near pilots: a pool of crafts (the far-LOD merged ship past a few hundred metres), each a Player on the free-roam
  ground or a FlightCraft in the air, steered by a small pilot brain (seek a point, follow a route, formation offset,
  avoid the ground and rocks) — no racing line in free roam.
- Budget: the pool capped by tier (LOW 4, MEDIUM 6, HIGH 10); far pilots cost nothing but a position; the brain at
  30 Hz; measured on SwiftShader LOW and the M5 like every pass.
- Party: rivals are the host's and sent like AI crafts (later).

## Order
1. The cast + director + near pool, wanderers and couriers flying for real (proves the traffic).
2. Convoys (formation), street racers (dash + dare card), stunt crews (with style runs).
3. Scouts, storm chasers (with events), scavengers (with wrecks), wardens (YAKOU pursuit), the Legend.
4. Memory and the PILOTS card. Then performance passes over the whole batch.

## Built (2026-12-15)
All of the above except replay in free roam and the party's shared pilots. In `src/pilots.ts` (the cast, cells,
routes, schedules, `holding()` for meets, `momentPilot()`) and `src/main.ts` (pilot slots and their modes,
dares, memory, the PILOTS card, storm chasers, scavengers, wardens).
- Slot modes: `route` (on the wall clock), `chase` (outriders bumped, wardens), `escort` (a waved wanderer or scout),
  `run` (the meet's ring racing from where it waited). Chase and escort use a spring with your velocity fed forward,
  speed-capped per crew (wardens ~Mach 5.2, outriders ~3.6), and ease back onto the route. One that ends far from
  its route peels away and isn't taken again for 40 s.
- Dares: `dash` (one pilot to a beam on its own route), `style` (a stunt crew's best chain in 60 s), `meet` (the
  street racers' ring to a beam, your place live). An offered dare holds its pilots and checks them on Y. A dash or
  meet is called off on pause or when the tab hides (pilots run on the wall clock).
- Memory: `dbu-pilots` keyed `<world>:<cell id>` (pilots of the moment are not remembered); `dbu-trophies` for the
  Legend.
- Party: pilots run on the host's clock (`party.at()`), so every machine has the same pilots in the same places (tested
  0 m apart); events are placed from a shared 30 km grid point. Shared since 2026-12-16: a chase, an escort or a meet's
  run started on one machine (a `pilot` event: pilot id, mode, the sender's grid slot; the others aim it at that
  player's craft — `PilotSlot.tgt` — and pick it up when the pilot comes into view, `pRemote`); storm chasers (the host
  sends `chasers` with the event's clock index; every machine makes the same three from a generator seeded by it).
  Tested: tools/netlab mppilots (scratchpad) — same pilot chasing A at 3,806 m from A on both screens; the same three
  chasers by name and number; scavengers at a member's big wreck (`scav`: place + seed) the same three everywhere.
  Events' impacts too: lightning strikes and lava bombs on a schedule hashed from the event's clock slot (events.ts
  `sched`, `strikeGap`, `bombGap` — the same moments and places everywhere, run on to "now" when picked up mid-way); a
  strike for you and every meteor that will land are sent (`evx`) and shown on the others' machines. Tested
  (tools/netlab/mpevents.mjs): strikes 14/14, bombs 6/6, meteor landings 15/15 matched on both. Still per machine: the
  bump itself, dare offers, chatter, dodges, and the look-only parts (puffs, ash, rain, bolt shapes).
- Living with them (later the same day): heard near — their engines take the race's three rival voices in FREE ROAM
  (`rivalVoices`), a whoosh and a small camera nudge when one passes close and fast (`prevD`/`heard` per slot); they
  talk now and then while you ride with them (`PILOT_CHAT`, one line per crew ~once a minute on the tag), react to
  your big crash (`scavengersAt`) and to the result of a dash (`dashEnd`); an event's strike or landing within 600 m
  makes them jink away and shout (`pilotsDodge`, from the events' `impact` hook); waved at, they waggle and toot
  (`sound.toot`); bumped, they jink away. Their tags are kept fully on screen (measured width `tw` on each new label —
  an escort's line ran half off the side) and write their distance only when the shown figure changes.
