# LAN party — build ledger

The headline of the next push (with performance), the user's call on 2026-12-13. Friends on the same network race
together with zero setup: no codes, no installs.

## The user's decisions
- Joining: the absolute easiest — same network, discover and join, no codes.
- Modes: Race, Duel, Hunt, Free roam — all four.
- Contact (bump / ghost) is a session rule the host sets; the session has rules (contact, AI fill, AI level, max).
- Players: "as many as needed, 50 or 100 max, until the game lags".
- UI: option B, the starting grid in the side panel; a PARTY button; a pop-up "X is hosting a party — JOIN" card.

## How it works
- `src/net/lanid.ts` — every network key a page can find (public IPv4, IPv6 /64; STUN + Cloudflare's trace page) is
  hashed into a room topic and an AES-GCM key. Two machines on one LAN share at least one key.
- `src/net/finder.ts` — hosts leave sealed notes in their rooms over two MQTT brokers (`mqtt.ts`, retained + will) and
  three Nostr relays (`nostr.ts`, ephemeral events signed with @noble/curves). A "who's hosting?" query on start gets
  instant answers from relays that store nothing. Offers/answers go inbox to inbox; then the brokers are out.
- `src/net/peer.ts` — WebRTC: reliable `ctl` channel (lobby, events), unreliable `st` (craft states).
- `src/net/party.ts` — the session, in the TOP window (worlds are iframes; frames reach it via `window.top`). Star
  topology through the host; clock sync from the fastest of the last 10 pings (a guest's offset glides to each new
  estimate at ≤5%, so its race never hitches a step); lobby = mode, course, rules, members,
  state (lobby → loading → racing → results), race number, goAt (host clock), grid order.
- `src/net/remote.ts` — 64-byte craft states, 30 Hz; puppets carried forward to this machine's race time (velocity +
  acceleration from the last two states, ≤ 0.4 s; heading/bank/pitch by their rates, ≤ 0.15 s), the gap closed on a
  critically damped spring (ω 18/s; angles 1.2× stiffer). Flying (HUNT, FREE ROAM air, ORBIT, the star system) the
  attitude goes out whole (Euler YXZ, byte 49 / 59 flag) and the puppet is drawn from `Player.flyQ`. FREE ROAM / HUNT
  stamp and place by each step's own moment (`netStepTime`), races by the race clock. See "Smoothness" below.
- `src/race.ts` — `Racer.net` (puppet), `gridSlot` (lobby order), `pilot` (a person); `netStep` takes gates/finish from
  the owner; `netGhost` turns off player-player bumps.
- `src/main.ts` (search "LAN party") — `netSync` (menu follows host, loading handshake, start), `netApply` (borrows rival
  slots for players; on a guest the host's AI become puppets too), `netSend`/`netRecv`, frame loop on the party clock.
- `src/partyui.ts` — the menu UI (button, found / joining / failed cards, finder drawer, grid panel, rules).
- Points: the host banks each race once (`netAward`: players only, finishers by time then the rest by place) into
  `lobby.points`, `raced`, `scored`; the results add the current race until it's banked (`netRacePoints`).
- Watching: `watchList`/`watchTarget` pick the friend the finish camera follows (TAB / pad A). A late joiner's START
  sets `netWatchWanted`; `netWatchRace` lines them up off the grid (`net.mySlot` −1, sends nothing), their own craft
  parked and marked finished, `netWatching` on (chase camera, own HUD and the GL minimap hidden).
- Frames: party code runs only in a world that has been in front (`woken`); a pre-booted one is dormant to the party.
- In a party the rivals are grey (`PARTY_RIVAL`), restored by `netRestore`.

## Proven (tools/netlab; ?relay=dev = the dev server's own relay, REAL=1 for the public ones)
- `lab2.mjs` — transport: found 0.3 s after HOST, join 0.8 s, 0.6 ms RTT, direct UDP, 100/100 states.
- `mprace.mjs` (`FINISH=1`, `LEAVE=1`) — two browsers: card → join → rules → START → GO skew 0.000 s → race → identical
  results → host's RACE AGAIN → race 2; the host closing its tab → the guest back on the menu in ~8 s.
- `mpn.mjs` (`N=3`, `DUEL=1`) — three players + AI fill, guest↔guest through the host's batched relay (0–3 m);
  a 2-player duel.
- `mpfree.mjs` — FREE ROAM together: two flying their own ways agree on their distance (620/619 m, 997/998 m).
- `mphunt.mjs` — HUNT = PvP: the guest's rounds judged on the host's machine, the host down, the kill the guest's on
  both boards. The downed pilot's marker reads DOWN on the other screen.
- `mpwatch.mjs` — a late joiner: the finder shows the race IN PLAY, START reads WATCH THE RACE, the finish camera on the
  host at the right distance, back to the menu with the host, on the grid (slot 0) for race 2.
- `mprace.mjs` extras: `HOLD_A=40 WATCH=1` (the guest finished first watches the host home), `RESETS=1` (logs any race
  reset, swap request and frame), `TAGS=1` (friend tag state), `BASE=https://192.168.31.40:4418 REAL=1` (the HTTPS LAN
  copy on the public relays: card → joined 1.0 s, identical results, race 2).
- `mpshots.mjs <dir>` — the 16 screens of the flow for a UI critic (points seeded, a chat line, GET READY).
- `vmparty.mjs` — TWO REAL MACHINES (2026-12-14): Chrome on the Mac hosts, Edge on the Windows 11 VM (UTM, its own NAT
  10.0.2.15, same public IP, clock 13 h off) joins over the public relays, driven over CDP through an SSH tunnel
  (Edge started on the VM's desktop by ~/VMs/tidewall-vm/desk.sh with --remote-debugging-port=9222). Card 0.2–0.3 s
  after HOST, joined ~1 s later, direct WebRTC over IPv6 (1 ms), GO skew 0.003 s, 0–41 m apart at Mach 6, chat both
  ways. With the VM on SwiftShader at 3.8 frames/s: GO skew 0.078 s, clock ≤ 0.23 s behind, identical results.
  Found and fixed: END PARTY didn't end the party; a guest's LEAVE self-hosted; no-WebGL ran behind a white screen.
- `mpend.mjs` — END PARTY tells guests and nobody hosts on; a guest's LEAVE leaves the host's party as it was.
- `bots.html` + `mpload.mjs` (`N=24`) — 24 bot guests in formation in view: all live; host frame 3.05 ms vs 2.4–3.0
  alone (HIGH, 1280×720), ~14 draws a ship.
- `mpload.mjs` (`N=63`, the full 64) — all 63 bots in within 8 s, all live through the race, 33–34 within 400 m of the
  host; host frame 1.7–2.0 ms at LOW (M5, 1280×720), ~1.6M triangles and ~300 draws a frame. (N=64 is one over the cap:
  the last bot is turned away, as it should be.)
- Course sweep (`mprace.mjs`, 12 s of racing each): AVALANCHE, LAST TRAIN, YAKOU, THE OVAL, THE LONG DRAG, SKYWAY,
  CANYON RUN, DAWN BALLOONS, EJECTA, RE-ENTRY — all in sync (0–8 m; 30–60 m readings are the two pages sampled ~1 frame
  apart at Mach 6–10).

## Smoothness (2026-12-14)
`tools/netlab/mpsmooth.mjs` — two (or `N3=1` three) browsers; every sim step each logs its own place and its puppets;
reports each view's error against where the other really was (median / p95 / max), the puppet's acceleration against
the real craft's (p99, and steps over 1,500 m/s²), heading / bank error and the bank's step-to-step jerk; `MODE=hunt`
flies scripted patterns and adds the attitude error. `?netsim=latency,jitter,loss` (also `NETSIM=` for the tool) holds
back and drops incoming states as a busy Wi-Fi would. `THROTTLE_B=4` slows the guest's CPU; `DUMP=1` prints per-step
traces and how far ahead of the newest state each side is.

| THE CIRCUIT, 40±20 ms 1% | before (2026-12-14 a.m.) | now |
|---|---|---|
| error median (m) | 8.7 / 4.5 | 4.5 / 3.6 |
| puppet accel p99 vs real (m/s²) | 12,000 vs 2,700 | 9,000 vs 2,700 |
| extra snaps over the real craft's | 334 / 229 | ~120 |
| heading off median | ~4.8° | 1.1–1.4° |
| bank step-jerk p99 (real 0.2°) | 8–9° | 0.7° |

HUNT, clean: host's view of the guest error median 1.3 → 0.4 m, p95 90 → 7 m; attitude now sent (was flat), off 2.2°
median on 40±20 ms Wi-Fi. FREE ROAM's two machines agree on their distance apart within 1 m (was 57).
On the ground a friend's height is eased as height over the ground and put over the ground where the puppet is drawn
(`Player.ground`; in FREE ROAM the world's surface at the puppet's height): AVALANCHE at 40±20 ms, the gap between a
friend and the ground under it vs the real craft's, median 2.1–2.6 → 1.3–1.6 m, p95 10.6–12.4 → 4.7–5.9 m.
Dogfight rounds carry the step's party time: on arrival each is moved on by its age and the stretch it flew is swept
against where you were (`mphunt.mjs CROSS=1 NETSIM=60`: unstamped, half a hull and no kill; stamped, the kill).
Tried and dropped: carrying the puppet's velocity across a new state (the spring's speed taking the difference) — no
gain beyond run-to-run noise.
Left: what remains of the position jolt is mostly the real prediction error on new states (a craft at Mach 6 cornering
at 2,700 m/s²) and local bumps against puppets (the owner sees its own version); a friend over 15 km away is relayed
every 8th tick, so its p95 error is large — unseen at that range.

## Done since the first cut
- Crashes and broken spires shared; leavers removed; host lost → guests told (heartbeat: 6 s racing, 75 s lobby).
- Late joiners wait for the next race. FREE ROAM together (absolute world places, friend markers at the screen edge).
- DUEL (two players, no AI). Parties past the course's grid (Race.addRacer, ensureField, pools for +64).
- Batched, distance-rated relay. Grid order: last race reversed. Party-safe RESTART; guests' results wait for the host.
- HUNT together = PvP dogfight (the user's pick): rounds judged by the victim, missiles by the shooter (others see
  them fly), first to 5/10/20, damage scaled (25 rounds / 3 missiles), kill feed + K/D board, line-abreast start,
  REMATCH; drone waves back for solo HUNT after.
- ORBIT races (puppets in Race.stepAir) and FREE ROAM in the star system (float64 places, anchor frame).
- The UI critic's pass (16 screens): party kept in step after a race, the panel on every tab, a dogfight lobby,
  ready state in words, HOST tag, END PARTY, mode-specific RULES, HUD safe area for markers, clearer badge/card.
- Cross-engine: Zen (Firefox) joins and races (zenparty.mjs); Playwright's WebKit build connects no WebRTC at all
  (WebKit↔WebKit neither), so real Safari is untested (needs Safari's own remote automation, a user setting).

- Late afternoon 2026-12-13: host migration (next by slot hosts on, others rejoin), quick chat (1–4), a guest's menu
  follows the host into other worlds, relay runs as states arrive (background-tab safe), faster catch-up for a machine
  behind the clock (≤ 150 steps a frame), 'N ON THE GRID · GET READY', the party's RACERS on the card, Zen as host.

- Evening 2026-12-13:
  - Joining over the public relays 3.5 s → 1.0 s: ICE gathering sends once it has a local and a public candidate
    (or 0.9 s), not at 'complete' — a STUN server that never answers cost 2.5 s a side. Looking starts 1 s after boot.
  - The evening's points (25-18-15-12-10-8-6-4-2-1 among the players): banked by the host once a race, in each grid
    slot and a TONIGHT line; the results show +points per player and everyone's totals.
  - Dogfight starts as a head-on merge (half the pilots 3 km down the cleared run, facing back).
  - The UI critic's second round (16 screens, mpshots.mjs): rules fold the grid (they ran into the ship picker), READY
    chips, no orange player colour, plain rule words, START caption on two lines, GET READY with players + rivals,
    "▲ YOU'RE UP TO P1", chat in the sender's colour and its own bubble on the tag, gap pill in words, friend tags on a
    plate, DOWN markers, the H chip clear of tips, results footers, the finder's "Friends see you as … CHANGE".
  - Fixed: a guest who finished first was put back on the grid — the next course's pre-boot (behind the results) ran
    the party's sync and switched worlds. Party code now runs only in a world that's been in front (`woken`).
    Repro: `HOLD_A=40 RESETS=1 FINISH=1 node tools/netlab/mprace.mjs 5417 sprint`.
  - Not a party bug: the start-line hull loss in tests is the test autopilot hitting a rock near gate 2 of THE
    SPRINT (solo too).

- FREE ROAM's living world shared (2026-12-16): pilots' chases/escorts/meet runs, storm chasers, scavengers, and the
  events' strikes, lava bombs and meteor landings — see docs/RIVALS.md (party). Tests: tools/netlab/mppilots.mjs,
  tools/netlab/mpevents.mjs.

## Open (in order)
1. (Done 2026-12-13 evening: finished first → the finish camera on friends still racing, TAB the next; joined late
   → WATCH THE RACE (`tools/netlab/mpwatch.mjs`), on the grid for the next one.) Left: a free camera, chase-cam view.
2. A slow machine and the party clock: tested 2026-12-13 (`THROTTLE_B=4|8 mprace.mjs`): at 4× CPU the guest's race
   clock trails the party's by 0.02 s, views 1–35 m apart; at 8× it starts 0.21 s behind (views ~180 m apart at Mach 6)
   and is back to 0.03 s / 10–40 m within 4 s. Watch for it only on real very weak machines.
3. The UI critic's round-2 leftovers: fade a friend's ship when it sits between the camera and you (and a plate under
   the bottom-left HUD), lift a friend's tag off your own ship, a guest-status chip for the host on results, the
   course card's "▾ MORE" clip, R's wording in the dogfight.
4. A 64-player soak on a weak GPU profile (done on the M5 at LOW: 1.7–2.0 ms; SwiftShader not yet).
5. Polish: an invite link for other networks (the user dislikes codes: fallback only).
