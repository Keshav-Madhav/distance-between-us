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
  topology through the host; clock sync from the fastest of the last 10 pings; lobby = mode, course, rules, members,
  state (lobby → loading → racing → results), race number, goAt (host clock), grid order.
- `src/net/remote.ts` — 64-byte craft states, 30 Hz; puppets carried forward to this machine's race time, corrections
  eased over ~60 ms.
- `src/race.ts` — `Racer.net` (puppet), `gridSlot` (lobby order), `pilot` (a person); `netStep` takes gates/finish from
  the owner; `netGhost` turns off player-player bumps.
- `src/main.ts` (search "LAN party") — `netSync` (menu follows host, loading handshake, start), `netApply` (borrows rival
  slots for players; on a guest the host's AI become puppets too), `netSend`/`netRecv`, frame loop on the party clock.
- `src/partyui.ts` — the menu UI.

## Proven (tools/netlab; ?relay=dev = the dev server's own relay, REAL=1 for the public ones)
- `lab2.mjs` — transport: found 0.3 s after HOST, join 0.8 s, 0.6 ms RTT, direct UDP, 100/100 states.
- `mprace.mjs` (`FINISH=1`, `LEAVE=1`) — two browsers: card → join → rules → START → GO skew 0.000 s → race → identical
  results → host's RACE AGAIN → race 2; the host closing its tab → the guest back on the menu in ~8 s.
- `mpn.mjs` (`N=3`, `DUEL=1`) — three players + AI fill, guest↔guest through the host's batched relay (0–3 m);
  a 2-player duel.
- `mpfree.mjs` — FREE ROAM together: two flying their own ways agree on their distance (620/619 m, 997/998 m).
- `mphunt.mjs` — HUNT = PvP: the guest's rounds judged on the host's machine, the host down, the kill the guest's on
  both boards.
- `bots.html` + `mpload.mjs` (`N=24`) — 24 bot guests in formation in view: all live; host frame 3.05 ms vs 2.4–3.0
  alone (HIGH, 1280×720), ~14 draws a ship.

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

## Open (in order)
1. Spectating a running race (late joiners, finished players' free camera on friends).
2. A slow machine falls behind the party clock (≤ 40 steps a frame): its race runs late (seen once under heavy load).
3. The UI critic's remaining items: the overtake toast wording, race prompts' backing, the countdown screen, the
   course card's RACERS count in a party, auto-closing the controls panel in a party.
4. A 64-bot soak on a weak GPU profile.
5. Polish: a "lost connection" tag on a silent puppet, an invite link for other networks.
