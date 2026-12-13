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

## Proven (tools/netlab)
- `lab2.mjs` — transport: found 0.3 s after HOST, join 0.8 s, 0.6 ms RTT, direct UDP, 100/100 states.
- `mprace.mjs` (`FINISH=1`) — two browsers: card → join → rules → START → GO skew 0.000 s → race (each sees the other
  within 0–36 m at Mach 6) → identical results → host's RACE AGAIN → race 2.

## Open (in order)
1. Players leaving mid-race (puppet removed), the host leaving (guests told, back to menu), stale links (3 s silent).
2. Crash events for puppets (the tear, debris) over `ctl`; respawn/back-to-gate teleports are already snapped.
3. Late joiners: wait in the lobby (or spectate) while a race runs.
4. Duel (2 players, no AI), Free roam together (puppets in free mode), Hunt together (co-op waves; host runs enemies).
5. More players than the course's field (10/20): add racers at runtime (craft pool, LOD), interest management (far
   racers at a lower rate, batched relays), a 32/64-player soak with fake peers.
6. ORBIT/air races (Race.stepAir has no puppet path yet) — party races there are blocked until then.
7. Polish: grid order by last results (winner starts last), a "lost connection" tag, party chat/emotes, host migration.
